import type { EngineLine, Side } from '../types/xiangqi';
import { cpToWdl } from './board';

export type JieqiEngineBackend = 'native-abj' | 'js' | 'connecting';

export interface JieqiEngineState {
  ready: boolean;
  backend: JieqiEngineBackend;
  engineName: string;
  netLoaded: boolean;
  isaTier?: string;
}

type StateListener = (s: JieqiEngineState) => void;

class JieqiEngineClient {
  private ws: WebSocket | null = null;
  private state: JieqiEngineState = {
    ready: false,
    backend: 'js',
    engineName: '内置 JS 揭棋分析',
    netLoaded: false,
  };
  private listeners = new Set<StateListener>();
  private initPromise: Promise<JieqiEngineState> | null = null;
  private threads = 2;
  private hashMb = 128;

  // Search tracking & stale info suppression
  private activeSearchCount = 0;
  private ignoreUntilBestMoves = 0;
  private currentSide: Side = 'w';
  private analysisLines: Map<number, EngineLine> = new Map();
  private onAnalysisLines: ((lines: EngineLine[]) => void) | null = null;
  private onAnalysisBestMove: ((bm: string | null) => void) | null = null;
  private pendingSearchResolve: ((res: { bestMove: string | null; line?: EngineLine }) => void) | null = null;
  private pendingSearchBestLine: EngineLine | undefined = undefined;
  private readyWaiters: (() => void)[] = [];
  private disposed = false;

  getState(): JieqiEngineState {
    return this.state;
  }

  onState(cb: StateListener): () => void {
    this.listeners.add(cb);
    cb(this.state);
    return () => this.listeners.delete(cb);
  }

  private emit(patch: Partial<JieqiEngineState>) {
    this.state = { ...this.state, ...patch };
    for (const cb of this.listeners) cb(this.state);
  }

  private send(cmd: string) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(cmd + '\n');
    }
  }

  init(threads = 2, hashMb = 128): Promise<JieqiEngineState> {
    this.threads = Math.max(1, Math.min(16, Math.round(threads)));
    this.hashMb = Math.max(32, Math.min(1024, Math.round(hashMb)));
    if (this.state.ready && this.state.backend === 'native-abj' && this.ws?.readyState === WebSocket.OPEN) {
      this.updateOptions(this.threads, this.hashMb);
      return Promise.resolve(this.state);
    }
    if (this.initPromise) return this.initPromise;

    this.disposed = false;
    this.emit({ backend: 'connecting', engineName: '正在连接 AB-JChess 2.1…', ready: false });

    this.initPromise = new Promise<JieqiEngineState>((resolve) => {
      let settled = false;
      const done = (st: JieqiEngineState) => {
        if (settled) return;
        settled = true;
        this.initPromise = null;
        resolve(st);
      };

      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const url = `${proto}//${window.location.host}/ws/jieqi-uci`;

      let timer = window.setTimeout(() => {
        this.emit({ backend: 'js', ready: true, netLoaded: false, engineName: '内置 JS 揭棋分析（原生引擎超时）' });
        done(this.state);
      }, 9000);

      try {
        const ws = new WebSocket(url);
        this.ws = ws;

        ws.onopen = () => {
          this.send('uci');
        };

        ws.onmessage = (ev) => {
          const text = String(ev.data || '');
          const lines = text.split(/\r?\n/);
          for (const raw of lines) {
            const line = raw.trim();
            if (!line) continue;
            this.handleLine(line, () => {
              window.clearTimeout(timer);
              done(this.state);
            });
          }
        };

        ws.onerror = () => {
          window.clearTimeout(timer);
          if (this.ws === ws) this.ws = null;
          this.emit({ backend: 'js', ready: true, netLoaded: false, engineName: '内置 JS 揭棋分析' });
          done(this.state);
        };

        ws.onclose = () => {
          window.clearTimeout(timer);
          if (this.ws === ws) this.ws = null;
          this.activeSearchCount = 0;
          this.ignoreUntilBestMoves = 0;
          if (this.pendingSearchResolve) {
            const r = this.pendingSearchResolve;
            this.pendingSearchResolve = null;
            r({ bestMove: null, line: this.pendingSearchBestLine });
          }
          if (!this.disposed) {
            this.emit({ backend: 'js', ready: true, netLoaded: false, engineName: '内置 JS 揭棋分析' });
            done(this.state);
          }
        };
      } catch {
        window.clearTimeout(timer);
        this.emit({ backend: 'js', ready: true, netLoaded: false, engineName: '内置 JS 揭棋分析' });
        done(this.state);
      }
    });

    return this.initPromise;
  }

  private handleLine(line: string, onInitialReady?: () => void) {
    if (line.startsWith('id name ')) {
      const name = line.slice('id name '.length).trim();
      this.emit({ engineName: `${name} (NNUE)` });
      return;
    }
    if (line === 'uciok') {
      this.send('setoption name EvalFile value abjchess-20261215.nnue');
      this.send(`setoption name Threads value ${this.threads}`);
      this.send(`setoption name Hash value ${this.hashMb}`);
      this.send('isready');
      return;
    }
    if (line.startsWith('info string ISA tier ')) {
      this.emit({ isaTier: line.slice('info string ISA tier '.length).trim() });
      return;
    }
    if (line.includes('EvalFile loaded') || line.includes('net type big') || line.includes('net type small')) {
      this.emit({ netLoaded: true });
      return;
    }
    if (line.includes('ERROR EvalFile') || line.includes('ERROR no evaluation net')) {
      this.emit({ netLoaded: false, backend: 'js', engineName: '内置 JS 揭棋分析（缺少 NNUE）' });
      onInitialReady?.();
      return;
    }
    if (line === 'readyok') {
      if (!this.state.ready || this.state.backend !== 'native-abj') {
        this.emit({
          ready: true,
          backend: this.state.netLoaded ? 'native-abj' : 'js',
          engineName: this.state.netLoaded ? 'AB-JChess 2.1 (2026-12-15 NNUE)' : '内置 JS 揭棋分析',
        });
      }
      const ws = this.readyWaiters.splice(0);
      ws.forEach((fn) => fn());
      onInitialReady?.();
      return;
    }

    if (line.startsWith('info ') && !line.startsWith('info string')) {
      if (this.ignoreUntilBestMoves > 0) return;
      const parsed = this.parseInfoLine(line, this.currentSide);
      if (!parsed) return;
      this.analysisLines.set(parsed.multipv, parsed);
      if (this.pendingSearchResolve) {
        if (!this.pendingSearchBestLine || parsed.depth >= this.pendingSearchBestLine.depth) {
          this.pendingSearchBestLine = parsed;
        }
      }
      if (this.onAnalysisLines) {
        const sorted = Array.from(this.analysisLines.values()).sort((a, b) => a.multipv - b.multipv);
        this.onAnalysisLines(sorted);
      }
      return;
    }

    if (line.startsWith('bestmove ')) {
      if (this.ignoreUntilBestMoves > 0) {
        this.ignoreUntilBestMoves--;
        return;
      }
      if (this.activeSearchCount > 0) this.activeSearchCount--;
      const tok = line.split(/\s+/)[1] || '';
      const bm = tok && tok !== '(none)' && tok !== '0000' ? tok : null;
      if (this.pendingSearchResolve) {
        const r = this.pendingSearchResolve;
        const bestLine = this.pendingSearchBestLine;
        this.pendingSearchResolve = null;
        this.pendingSearchBestLine = undefined;
        r({ bestMove: bm, line: bestLine });
        return;
      }
      if (this.onAnalysisBestMove) {
        this.onAnalysisBestMove(bm);
      }
    }
  }

  private parseInfoLine(line: string, sideToMove: Side): EngineLine | null {
    const tokens = line.split(/\s+/);
    let depth = 0;
    let seldepth = 0;
    let multipv = 1;
    let scoreType: 'cp' | 'mate' = 'cp';
    let scoreRaw = 0;
    let hasScore = false;
    let timeMs = 0;
    let nodes = 0;
    let nps = 0;
    let pv: string[] = [];

    for (let i = 1; i < tokens.length; i++) {
      const t = tokens[i];
      if (t === 'depth') depth = Number(tokens[++i] || 0);
      else if (t === 'seldepth') seldepth = Number(tokens[++i] || 0);
      else if (t === 'multipv') multipv = Number(tokens[++i] || 1);
      else if (t === 'time') timeMs = Number(tokens[++i] || 0);
      else if (t === 'nodes') nodes = Number(tokens[++i] || 0);
      else if (t === 'nps') nps = Number(tokens[++i] || 0);
      else if (t === 'score') {
        const kind = tokens[++i];
        if (kind === 'cp' || kind === 'mate') {
          scoreType = kind;
          scoreRaw = Number(tokens[++i] || 0);
          hasScore = true;
        }
      } else if (t === 'pv') {
        pv = tokens.slice(i + 1).filter((m) => /^[a-i][0-9][a-i][0-9]/i.test(m));
        break;
      }
    }
    if (!hasScore || pv.length === 0) return null;
    // Convert from side-to-move perspective to Red's perspective (+ = Red better)
    const score = sideToMove === 'b' ? -scoreRaw : scoreRaw;
    return {
      multipv,
      depth,
      seldepth,
      scoreType,
      score,
      timeMs,
      nodes,
      nps,
      wdl: cpToWdl(score, scoreType),
      pv,
    };
  }

  updateOptions(threads: number, hashMb: number) {
    this.threads = Math.max(1, Math.min(16, Math.round(threads)));
    this.hashMb = Math.max(32, Math.min(1024, Math.round(hashMb)));
    if (this.state.backend === 'native-abj' && this.ws?.readyState === WebSocket.OPEN) {
      this.send(`setoption name Threads value ${this.threads}`);
      this.send(`setoption name Hash value ${this.hashMb}`);
    }
  }

  stop() {
    this.onAnalysisLines = null;
    this.onAnalysisBestMove = null;
    if (this.pendingSearchResolve) {
      const r = this.pendingSearchResolve;
      this.pendingSearchResolve = null;
      this.pendingSearchBestLine = undefined;
      r({ bestMove: null });
    }
    if (this.ws?.readyState === WebSocket.OPEN && this.activeSearchCount > 0) {
      this.ignoreUntilBestMoves += this.activeSearchCount;
      this.activeSearchCount = 0;
      this.send('stop');
    }
  }

  startAnalysis(
    fen: string,
    sideToMove: Side,
    onLines: (lines: EngineLine[]) => void,
    onBestMove?: (bm: string | null) => void
  ): boolean {
    if (this.state.backend !== 'native-abj' || this.ws?.readyState !== WebSocket.OPEN) return false;
    this.stop();
    this.analysisLines.clear();
    this.currentSide = sideToMove;
    this.onAnalysisLines = onLines;
    this.onAnalysisBestMove = onBestMove || null;
    this.send(`position fen ${fen}`);
    this.activeSearchCount++;
    this.send('go infinite');
    return true;
  }

  searchBestMove(
    fen: string,
    sideToMove: Side,
    movetimeMs = 2000,
    searchMoves?: string[]
  ): Promise<{ bestMove: string | null; line?: EngineLine }> {
    if (this.state.backend !== 'native-abj' || this.ws?.readyState !== WebSocket.OPEN) {
      return Promise.resolve({ bestMove: null });
    }
    this.stop();
    this.analysisLines.clear();
    this.currentSide = sideToMove;
    this.pendingSearchBestLine = undefined;

    return new Promise((resolve) => {
      const safeMs = Math.max(250, Math.min(30000, Math.round(movetimeMs)));
      const timeout = window.setTimeout(() => {
        if (this.pendingSearchResolve) {
          this.send('stop');
          const r = this.pendingSearchResolve;
          const bestLine = this.pendingSearchBestLine;
          this.pendingSearchResolve = null;
          this.pendingSearchBestLine = undefined;
          r({ bestMove: bestLine?.pv[0] || null, line: bestLine });
        }
      }, safeMs + 4500);

      this.pendingSearchResolve = (res) => {
        window.clearTimeout(timeout);
        resolve(res);
      };

      this.send(`position fen ${fen}`);
      this.activeSearchCount++;
      const cleanMoves = searchMoves?.filter((m) => /^[a-i][0-9][a-i][0-9]$/i.test(m)) || [];
      if (cleanMoves.length > 0) {
        this.send(`go movetime ${safeMs} searchmoves ${cleanMoves.join(' ')}`);
      } else {
        this.send(`go movetime ${safeMs}`);
      }
    });
  }

  dispose() {
    this.disposed = true;
    this.stop();
    if (this.ws) {
      try { this.send('quit'); } catch { /* ignore */ }
      try { this.ws.close(); } catch { /* ignore */ }
      this.ws = null;
    }
  }
}

export const jieqiEngineClient = new JieqiEngineClient();
