import type { EngineLine, RulePreset } from '../types/xiangqi';
import { cpToWdl, oppSide, parseFen, pvToZhList } from './board';
import { runJsSearch } from './jsEngine';

export type EngineBackend = 'native' | 'wasm' | 'js';
export type EngineStatus = 'idle' | 'loading' | 'ready' | 'searching' | 'error';

export interface EngineStateEvent {
  backend: EngineBackend;
  engineName: string;
  status: EngineStatus;
  progress: number; // 0..100
  message: string;
  multithreadSupported: boolean;
  simdSupported: boolean;
  maxThreads: number;
}

export interface AnalyzeParams {
  fen: string;
  moves?: string[];
  multiPv: number;
  threads: number;
  hashMb: number;
  rulePreset: RulePreset;
  depth?: number;
  moveTimeMs?: number;
  nodes?: number;
  infinite?: boolean;
  style?: 'balanced' | 'attack' | 'greedy';
}

type LineListener = (lines: EngineLine[], fen: string) => void;
type BestMoveListener = (bestMove: string, ponder?: string, fen?: string) => void;
type StateListener = (state: EngineStateEvent) => void;

const RULE_MAP: Record<RulePreset, string> = {
  asian: 'AsianRule',
  chinese: 'ChineseRule',
  tiantian: 'SkyRule',
  'allow-chase': 'CasualRule',
  'allow-all': 'CasualRule',
};

function parseUciInfo(line: string, fen: string): Partial<EngineLine> | null {
  if (!line.startsWith('info ') || line.includes(' currmove ') || line.includes(' string ')) return null;
  const tokens = line.split(/\s+/);
  const getVal = (key: string) => {
    const idx = tokens.indexOf(key);
    return idx !== -1 && idx + 1 < tokens.length ? tokens[idx + 1] : undefined;
  };
  const depth = Number(getVal('depth')) || 0;
  if (depth === 0) return null;
  const pvIdx = tokens.indexOf('pv');
  if (pvIdx === -1) return null;

  const side = parseFen(fen).side;
  const multipv = Number(getVal('multipv')) || 1;
  const seldepth = Number(getVal('seldepth')) || undefined;
  const timeMs = Number(getVal('time')) || 0;
  const nodes = Number(getVal('nodes')) || 0;
  const nps = Number(getVal('nps')) || 0;

  let scoreType: 'cp' | 'mate' = 'cp';
  let rawScore = 0;
  const scoreIdx = tokens.indexOf('score');
  if (scoreIdx !== -1 && scoreIdx + 2 < tokens.length) {
    if (tokens[scoreIdx + 1] === 'mate') {
      scoreType = 'mate';
      rawScore = Number(tokens[scoreIdx + 2]) || 0;
    } else if (tokens[scoreIdx + 1] === 'cp') {
      scoreType = 'cp';
      rawScore = Number(tokens[scoreIdx + 2]) || 0;
    }
  }
  // Convert side-to-move score to Red perspective
  const score = side === 'w' ? rawScore : -rawScore;

  let wdl: [number, number, number] | undefined;
  const wdlIdx = tokens.indexOf('wdl');
  if (wdlIdx !== -1 && wdlIdx + 3 < tokens.length) {
    const w = Number(tokens[wdlIdx + 1]) || 0;
    const d = Number(tokens[wdlIdx + 2]) || 0;
    const l = Number(tokens[wdlIdx + 3]) || 0;
    wdl = side === 'w' ? [w, d, l] : [l, d, w];
  } else {
    wdl = cpToWdl(score, scoreType);
  }

  const pv = tokens.slice(pvIdx + 1).filter((t) => /^[a-i][0-9][a-i][0-9]$/.test(t));
  if (!pv.length) return null;

  return {
    multipv,
    depth,
    seldepth,
    scoreType,
    score,
    timeMs,
    nodes,
    nps,
    wdl,
    pv,
    pvZh: pvToZhList(fen, pv, 10),
  };
}

class UnifiedEngineClient {
  private ws: WebSocket | null = null;
  private worker: Worker | null = null;
  private backend: EngineBackend = 'js';
  private preferred: 'auto' | EngineBackend = 'auto';
  private status: EngineStatus = 'idle';
  private engineName = 'Built-in JS Engine';
  private progress = 0;
  private message = '准备就绪';
  private currentFen = '';
  private linesMap = new Map<number, EngineLine>();
  private lineListeners = new Set<LineListener>();
  private bestMoveListeners = new Set<BestMoveListener>();
  private stateListeners = new Set<StateListener>();
  private initialized = false;
  private initPromise: Promise<void> | null = null;
  private jsTimer: number | null = null;
  private pendingResolveBest: ((bm: string) => void) | null = null;
  private pendingBestLines: EngineLine[] = [];
  private searchGen = 0;
  private activeBestFen = '';
  private activeSearchCount = 0;
  private ignoreUntilBestMoves = 0;

  public onLines(fn: LineListener) {
    this.lineListeners.add(fn);
    return () => { this.lineListeners.delete(fn); };
  }

  public onBestMove(fn: BestMoveListener) {
    this.bestMoveListeners.add(fn);
    return () => { this.bestMoveListeners.delete(fn); };
  }

  public onState(fn: StateListener) {
    this.stateListeners.add(fn);
    fn(this.getState());
    return () => { this.stateListeners.delete(fn); };
  }

  public getState(): EngineStateEvent {
    const multithreadSupported = typeof SharedArrayBuffer !== 'undefined' && typeof crossOriginIsolated !== 'undefined' && crossOriginIsolated;
    const simdSupported = typeof WebAssembly !== 'undefined';
    const maxThreads = Math.min(8, navigator.hardwareConcurrency || 4);
    return {
      backend: this.backend,
      engineName: this.engineName,
      status: this.status,
      progress: this.progress,
      message: this.message,
      multithreadSupported,
      simdSupported,
      maxThreads,
    };
  }

  private emitState() {
    const st = this.getState();
    this.stateListeners.forEach((fn) => fn(st));
  }

  private setState(partial: Partial<EngineStateEvent>) {
    if (partial.backend !== undefined) this.backend = partial.backend;
    if (partial.engineName !== undefined) this.engineName = partial.engineName;
    if (partial.status !== undefined) this.status = partial.status;
    if (partial.progress !== undefined) this.progress = partial.progress;
    if (partial.message !== undefined) this.message = partial.message;
    this.emitState();
  }

  public async init(preferred: 'auto' | EngineBackend = 'auto'): Promise<void> {
    if (this.initialized && this.preferred === preferred) return;
    if (this.initPromise && this.preferred === preferred) return this.initPromise;
    this.preferred = preferred;
    this.disposeTransports();
    this.initialized = false;

    this.initPromise = (async () => {
      if (preferred === 'js') {
        this.setState({ backend: 'js', engineName: '内置 JS 引擎', status: 'ready', progress: 100, message: '就绪（纯JS极速模式）' });
        this.initialized = true;
        return;
      }

      if (preferred === 'auto' || preferred === 'native') {
        this.setState({ status: 'loading', progress: 10, message: '正在连接本地原生皮卡鱼引擎…' });
        const ok = await this.tryConnectNativeWs();
        if (ok) {
          this.initialized = true;
          return;
        }
        if (preferred === 'native') {
          this.setState({ backend: 'js', engineName: '内置 JS 引擎', status: 'ready', progress: 100, message: '未检测到本地桌面引擎服务，已切换内置引擎' });
          this.initialized = true;
          return;
        }
      }

      if (preferred === 'auto' || preferred === 'wasm') {
        const canWasm = typeof Worker !== 'undefined' && typeof WebAssembly !== 'undefined';
        if (canWasm && typeof crossOriginIsolated !== 'undefined' && crossOriginIsolated) {
          this.setState({ status: 'loading', progress: 15, message: '正在加载浏览器皮卡鱼 WASM + NNUE 权重…' });
          const ok = await this.tryInitWasm();
          if (ok) {
            this.initialized = true;
            return;
          }
        }
      }

      this.setState({ backend: 'js', engineName: '内置 JS 引擎', status: 'ready', progress: 100, message: '就绪（内置 JS 引擎）' });
      this.initialized = true;
    })();

    return this.initPromise;
  }

  private disposeTransports() {
    this.stop();
    if (this.ws) {
      try { this.ws.close(); } catch { /* ignore */ }
      this.ws = null;
    }
    if (this.worker) {
      try { this.worker.terminate(); } catch { /* ignore */ }
      this.worker = null;
    }
  }

  private tryConnectNativeWs(): Promise<boolean> {
    return new Promise((resolve) => {
      if (typeof window === 'undefined') { resolve(false); return; }
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const url = `${proto}//${window.location.host}/ws/uci`;
      let settled = false;
      const done = (ok: boolean) => {
        if (settled) return;
        settled = true;
        resolve(ok);
      };

      const timeout = window.setTimeout(() => {
        try { ws.close(); } catch { /* ignore */ }
        done(false);
      }, 2600);

      let ws: WebSocket;
      try {
        ws = new WebSocket(url);
      } catch {
        window.clearTimeout(timeout);
        done(false);
        return;
      }

      ws.onopen = () => {
        this.ws = ws;
        ws.send('uci\n');
      };

      ws.onmessage = (ev) => {
        const text = String(ev.data || '');
        for (const rawLine of text.split(/\r?\n/)) {
          const line = rawLine.trim();
          if (!line) continue;
          if (line.startsWith('id name ')) {
            this.engineName = line.slice(8).trim() + '（原生引擎）';
          }
          if (line === 'uciok') {
            window.clearTimeout(timeout);
            this.sendRaw('setoption name UCI_ShowWDL value true');
            this.sendRaw('isready');
            this.setState({ backend: 'native', status: 'ready', progress: 100, message: `已连接 ${this.engineName}` });
            done(true);
            continue;
          }
          this.handleUciLine(line);
        }
      };

      ws.onerror = () => {
        window.clearTimeout(timeout);
        done(false);
      };
      ws.onclose = () => {
        window.clearTimeout(timeout);
        if (!settled) done(false);
        else if (this.ws === ws) {
          this.ws = null;
          this.setState({ backend: 'js', engineName: '内置 JS 引擎', status: 'ready', message: '原生引擎连接已断开，已回退内置引擎' });
        }
      };
    });
  }

  private tryInitWasm(): Promise<boolean> {
    return new Promise((resolve) => {
      let settled = false;
      const done = (ok: boolean) => {
        if (settled) return;
        settled = true;
        resolve(ok);
      };

      let worker: Worker;
      try {
        worker = new Worker('/engine/pikafish/worker.js');
      } catch {
        done(false);
        return;
      }
      this.worker = worker;

      const timeout = window.setTimeout(() => {
        if (!settled) {
          try { worker.terminate(); } catch { /* ignore */ }
          this.worker = null;
          done(false);
        }
      }, 60000);

      worker.onmessage = ({ data }) => {
        if (data?.type === 'net-progress') {
          const pct = data.total > 0 ? Math.min(95, Math.round((data.loaded / data.total) * 85) + 10) : 50;
          this.setState({ status: 'loading', progress: pct, message: `正在加载皮卡鱼 NNUE 权重 ${pct}%` });
          return;
        }
        if (data?.type === 'net-written') {
          this.setState({ status: 'loading', progress: 97, message: '正在启动皮卡鱼 WASM 引擎…' });
          return;
        }
        if (data?.type === 'ready') {
          worker.postMessage({ type: 'command', command: 'uci' });
          return;
        }
        if (data?.type === 'line') {
          const line = String(data.line || '').trim();
          if (line.startsWith('id name ')) {
            this.engineName = line.slice(8).trim() + '（WASM）';
          }
          if (line === 'uciok') {
            window.clearTimeout(timeout);
            worker.postMessage({ type: 'command', command: 'setoption name UCI_ShowWDL value true' });
            worker.postMessage({ type: 'command', command: 'isready' });
            this.setState({ backend: 'wasm', status: 'ready', progress: 100, message: `已就绪 ${this.engineName}` });
            done(true);
            return;
          }
          this.handleUciLine(line);
          return;
        }
        if (data?.type === 'error') {
          window.clearTimeout(timeout);
          try { worker.terminate(); } catch { /* ignore */ }
          this.worker = null;
          done(false);
        }
      };

      worker.onerror = () => {
        window.clearTimeout(timeout);
        try { worker.terminate(); } catch { /* ignore */ }
        this.worker = null;
        done(false);
      };

      worker.postMessage({
        type: 'init',
        jsUrl: `${window.location.origin}/engine/pikafish/pikafish.js`,
        wasmUrl: `${window.location.origin}/engine/pikafish/pikafish.wasm`,
        netUrl: `${window.location.origin}/engine/pikafish/pikafish.nnue`,
      });
    });
  }

  private sendRaw(cmd: string) {
    if (this.backend === 'native' && this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(cmd + '\n');
    } else if (this.backend === 'wasm' && this.worker) {
      this.worker.postMessage({ type: 'command', command: cmd });
    }
  }

  private handleUciLine(line: string) {
    if (line.startsWith('info ')) {
      if (this.ignoreUntilBestMoves > 0) return;
      const parsed = parseUciInfo(line, this.currentFen);
      if (parsed && parsed.multipv && parsed.pv) {
        this.linesMap.set(parsed.multipv, parsed as EngineLine);
        const sorted = Array.from(this.linesMap.values()).sort((a, b) => a.multipv - b.multipv);
        this.pendingBestLines = sorted;
        this.lineListeners.forEach((fn) => fn(sorted, this.currentFen));
      }
      return;
    }
    if (line.startsWith('bestmove ')) {
      if (this.activeSearchCount > 0) this.activeSearchCount--;
      if (this.ignoreUntilBestMoves > 0) {
        this.ignoreUntilBestMoves--;
        return;
      }
      const parts = line.split(/\s+/);
      const best = parts[1];
      const ponder = parts[3];
      this.setState({ status: 'ready' });
      if (best && best !== '(none)' && best !== '0000') {
        this.bestMoveListeners.forEach((fn) => fn(best, ponder, this.activeBestFen));
        if (this.pendingResolveBest) {
          const r = this.pendingResolveBest;
          this.pendingResolveBest = null;
          r(best);
        }
      } else if (this.pendingResolveBest) {
        const r = this.pendingResolveBest;
        this.pendingResolveBest = null;
        r('');
      }
    }
  }

  public startAnalyze(params: AnalyzeParams): void {
    const gen = ++this.searchGen;
    this.stop();
    this.searchGen = gen;
    this.currentFen = params.fen;
    this.activeBestFen = params.fen;
    this.linesMap.clear();
    this.pendingBestLines = [];
    this.setState({ status: 'searching' });

    if (this.backend === 'native' || this.backend === 'wasm') {
      this.activeSearchCount++;
      const safeThreads = Math.max(1, Math.min(params.threads || 2, this.backend === 'wasm' ? 8 : 32));
      const safeHash = Math.max(16, Math.min(params.hashMb || 128, this.backend === 'wasm' ? 512 : 4096));
      this.sendRaw(`setoption name Threads value ${safeThreads}`);
      this.sendRaw(`setoption name Hash value ${safeHash}`);
      this.sendRaw(`setoption name MultiPV value ${Math.max(1, params.multiPv)}`);
      this.sendRaw(`setoption name Repetition Rule value ${RULE_MAP[params.rulePreset] || 'AsianRule'}`);
      const movesPart = params.moves && params.moves.length > 0 ? ` moves ${params.moves.join(' ')}` : '';
      this.sendRaw(`position fen ${params.fen}${movesPart}`);
      if (params.infinite) {
        this.sendRaw('go infinite');
      } else if (params.nodes && params.nodes > 0) {
        this.sendRaw(`go nodes ${params.nodes}`);
      } else if (params.depth && params.depth > 0 && params.moveTimeMs && params.moveTimeMs > 0) {
        this.sendRaw(`go depth ${params.depth} movetime ${params.moveTimeMs}`);
      } else if (params.depth && params.depth > 0) {
        this.sendRaw(`go depth ${params.depth}`);
      } else if (params.moveTimeMs && params.moveTimeMs > 0) {
        this.sendRaw(`go movetime ${params.moveTimeMs}`);
      } else {
        this.sendRaw('go infinite');
      }
      return;
    }

    // JS Fallback iterative deepening
    let depth = 1;
    const maxD = params.depth || (params.infinite ? 4 : 3);
    const step = () => {
      if (gen !== this.searchGen) return;
      const lines = runJsSearch(params.fen, {
        maxDepth: depth,
        timeMs: Math.min(params.moveTimeMs || 650, 900),
        multiPv: params.multiPv,
        style: params.style,
      });
      if (gen !== this.searchGen) return;
      this.pendingBestLines = lines;
      this.lineListeners.forEach((fn) => fn(lines, params.fen));
      if (depth < maxD) {
        depth++;
        this.jsTimer = window.setTimeout(step, 80);
      } else if (!params.infinite) {
        this.setState({ status: 'ready' });
        const bm = lines[0]?.pv[0] || '';
        this.bestMoveListeners.forEach((fn) => fn(bm, lines[0]?.pv[1], params.fen));
      } else {
        this.setState({ status: 'ready' });
      }
    };
    this.jsTimer = window.setTimeout(step, 10);
  }

  public stop(): void {
    this.searchGen++;
    if (this.jsTimer !== null) {
      window.clearTimeout(this.jsTimer);
      this.jsTimer = null;
    }
    if (this.backend === 'native' || this.backend === 'wasm') {
      if (this.activeSearchCount > this.ignoreUntilBestMoves) {
        this.ignoreUntilBestMoves = this.activeSearchCount;
        this.sendRaw('stop');
      }
    }
    if (this.status === 'searching') {
      this.setState({ status: 'ready' });
    }
  }

  /** One-shot evaluation returning best lines for batch Game Analysis or AI moves */
  public async evaluateOnce(params: AnalyzeParams): Promise<{ bestMove: string; lines: EngineLine[] }> {
    await this.init(this.preferred);
    const timeoutMs = Math.max(800, (params.moveTimeMs || 1000) + 2500);
    if (this.backend === 'js') {
      const lines = runJsSearch(params.fen, {
        maxDepth: params.depth || 3,
        timeMs: params.moveTimeMs || 600,
        multiPv: params.multiPv,
        style: params.style,
      });
      return { bestMove: lines[0]?.pv[0] || '', lines };
    }

    return new Promise((resolve) => {
      let settled = false;
      const timer = window.setTimeout(() => {
        if (!settled) {
          settled = true;
          this.stop();
          const lines = [...this.pendingBestLines];
          resolve({ bestMove: lines[0]?.pv[0] || '', lines });
        }
      }, timeoutMs);

      this.pendingResolveBest = (bm) => {
        if (!settled) {
          settled = true;
          window.clearTimeout(timer);
          resolve({ bestMove: bm || this.pendingBestLines[0]?.pv[0] || '', lines: [...this.pendingBestLines] });
        }
      };

      this.startAnalyze({ ...params, infinite: false });
    });
  }
}

export const engineClient = new UnifiedEngineClient();

/** Helper to check repetition / chase status (unused stub helper for future extensions) */
export function _dummySide(s: 'w' | 'b') {
  return oppSide(s);
}
