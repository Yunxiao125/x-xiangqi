import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  FilePlus2,
  Monitor,
  Search,
  Zap,
  Ban,
  FlipVertical2,
  ClipboardList,
  Save,
  Pencil,
  Shuffle,
  ChevronsLeft,
  ChevronLeft,
  Play,
  Pause,
  ChevronRight,
  ChevronsRight,
  Settings,
  Trash2,
  X,
  Download,
  Copy,
  RotateCw,
  FlipHorizontal2,
  FileText,
  ClipboardPaste,
  Menu,
  Maximize2,
  Minimize2,
} from 'lucide-react';
import type { AppSettings, BoardGrid, EngineLine, PieceType, Pos, Side } from '../types/xiangqi';
import {
  generateLegalMoves,
  generateLegalMovesFrom,
  oppSide,
  parseUci,
  PIECE_CHAR_ZH,
  uciFromMove,
} from '../core/board';
import {
  analyzeJieqiPosition,
  applyJieqiMove,
  canUseNativeJieqiFen,
  cloneJieqiPool,
  createRootJieqiNode,
  formatJieqiMoveZh,
  formatJieqiPvZh,
  jieqiToFen,
  parseJieqiGame,
  serializeJieqiGame,
  type JieqiCapturedEntry,
  type JieqiGameNode,
  type JieqiPool,
} from '../core/jieqi';
import { jieqiEngineClient, type JieqiEngineState } from '../core/jieqiEngineClient';
import { playSound } from '../core/audio';
import { storage } from '../store/storage';
import { Board, type BoardArrow } from '../components/Board';
import { EvalBar } from '../components/EvalBar';
import { EvalGraph } from '../components/EvalGraph';
import { JieqiEditMode } from '../components/JieqiEditMode';

const POOL_TYPES: PieceType[] = ['r', 'n', 'b', 'a', 'c', 'p'];

function downloadText(content: string, filename: string, mime = 'text/plain;charset=utf-8') {
  const url = URL.createObjectURL(new Blob([content], { type: mime }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

interface JieqiTreeState {
  rootId: string;
  nodes: Record<string, JieqiGameNode>;
  currentId: string;
}

function getActiveLine(tree: JieqiTreeState): JieqiGameNode[] {
  const path: JieqiGameNode[] = [];
  let cur: JieqiGameNode | undefined = tree.nodes[tree.currentId];
  while (cur) {
    path.unshift(cur);
    cur = cur.parentId ? tree.nodes[cur.parentId] : undefined;
  }
  let tail = tree.nodes[tree.currentId];
  while (tail && tail.childrenIds.length > 0) {
    const nxt = tree.nodes[tail.childrenIds[0]];
    if (!nxt) break;
    path.push(nxt);
    tail = nxt;
  }
  return path;
}

export const JieqiPage: React.FC<{
  settings: AppSettings;
  onUpdateSettings?: (patch: Partial<AppSettings>) => void;
  onOpenMobileMenu?: () => void;
  onToast: (msg: string) => void;
}> = ({ settings, onUpdateSettings, onOpenMobileMenu, onToast }) => {
  const isMinimal = settings.viewMode === 'minimal';
  const savedJieqi = useMemo(
    () =>
      storage.loadSession<{
        tree?: JieqiTreeState;
        revealMode?: 'random' | 'manual';
        flipped?: boolean;
        mirrored?: boolean;
      }>('jieqiSession'),
    []
  );

  const [tree, setTree] = useState<JieqiTreeState>(() => {
    if (
      savedJieqi?.tree &&
      savedJieqi.tree.rootId &&
      savedJieqi.tree.nodes &&
      savedJieqi.tree.nodes[savedJieqi.tree.currentId]
    ) {
      return savedJieqi.tree;
    }
    const root = createRootJieqiNode();
    return { rootId: root.id, nodes: { [root.id]: root }, currentId: root.id };
  });
  const [revealMode, setRevealMode] = useState<'random' | 'manual'>(
    savedJieqi?.revealMode === 'manual' ? 'manual' : 'random'
  );
  const [leftTab, setLeftTab] = useState<'move' | 'pieces'>('move');
  const [leftW, setLeftW] = useState(268);
  const [rightW, setRightW] = useState(282);
  const [flipped, setFlipped] = useState(savedJieqi?.flipped ?? false);
  const [mirrored, setMirrored] = useState(savedJieqi?.mirrored ?? false);

  // Auto-save Jieqi game tree & view orientation synchronously so switching pages never loses the game
  useEffect(() => {
    storage.saveSession('jieqiSession', { tree, revealMode, flipped, mirrored });
  }, [tree, revealMode, flipped, mirrored]);
  const [selected, setSelected] = useState<Pos | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [aiRed, setAiRed] = useState(false);
  const [aiBlack, setAiBlack] = useState(false);
  const [autoPlaying, setAutoPlaying] = useState(false);
  const [lines, setLines] = useState<EngineLine[]>([]);
  const [pendingReveal, setPendingReveal] = useState<{ from: Pos; to: Pos; side: Side } | null>(null);

  // Jieqi engine settings popover
  const [showEngineCfg, setShowEngineCfg] = useState(false);
  const [arrowMode, setArrowMode] = useState<'best' | 'both'>('both');
  const [showThinking, setShowThinking] = useState(true);
  const [clearOnStop, setClearOnStop] = useState(false);
  const [pickerPos, setPickerPos] = useState<'board' | 'outside'>('board');
  const [aiMoveSec, setAiMoveSec] = useState(2);
  const [jqEngine, setJqEngine] = useState<JieqiEngineState>(() => jieqiEngineClient.getState());
  const [aiThinking, setAiThinking] = useState(false);

  // Modals / Popovers
  const [editMode, setEditMode] = useState(false);
  const [showImport, setShowImport] = useState(false);
  const [importText, setImportText] = useState('');
  const [showSave, setShowSave] = useState(false);
  const [saveTitle, setSaveTitle] = useState('未命名揭棋谱');
  const [flipMenu, setFlipMenu] = useState<{ x: number; y: number } | null>(null);
  const [boardSize, setBoardSize] = useState(496);
  const centerRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const treeRef = useRef(tree);
  treeRef.current = tree;

  const cur = tree.nodes[tree.currentId] || tree.nodes[tree.rootId];
  const parent = cur.parentId ? tree.nodes[cur.parentId] : null;
  const activeLine = useMemo(() => getActiveLine(tree), [tree]);
  const movesCount = Math.max(0, activeLine.length - 1);

  // Connect to native AB-JChess 2.1 NNUE engine on mount
  useEffect(() => {
    const unsub = jieqiEngineClient.onState(setJqEngine);
    jieqiEngineClient.init(Math.max(2, settings.threads), Math.max(64, settings.hashMb));
    return () => {
      jieqiEngineClient.stop();
      unsub();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const legalMoves = useMemo(() => {
    if (!selected) return [];
    const p = cur.grid[selected.r][selected.c];
    if (!p || p.side !== cur.side) return [];
    return generateLegalMovesFrom(cur.grid, selected.r, selected.c, true);
  }, [selected, cur]);

  // Responsive board sizing (edge-to-edge on mobile!)
  useEffect(() => {
    if (editMode) return;
    const el = centerRef.current;
    if (!el) return;
    const minimalNow = settings.viewMode === 'minimal';
    const measure = (w: number, h: number) => {
      const mobile = window.innerWidth <= 900;
      if (mobile) {
        const evalReserve = !minimalNow && settings.showEvalBar ? 8 : 0;
        const maxW = Math.max(240, w - evalReserve);
        setBoardSize(Math.floor(Math.min(maxW, 640)));
      } else {
        const maxW = Math.max(240, w - (minimalNow ? 12 : 36));
        const maxH = Math.max(260, (h - (minimalNow ? 12 : 62)) / 1.11);
        setBoardSize(Math.floor(Math.min(maxW, maxH, 680)));
      }
    };
    const initRect = el.getBoundingClientRect();
    if (initRect.width > 0 && initRect.height > 0) measure(initRect.width, initRect.height);
    const ro = new ResizeObserver((entries) => {
      const r = entries[0].contentRect;
      measure(r.width, r.height);
    });
    ro.observe(el);
    const onWinResize = () => {
      const r = el.getBoundingClientRect();
      if (r.width > 0) measure(r.width, r.height);
    };
    window.addEventListener('resize', onWinResize);
    return () => {
      window.removeEventListener('resize', onWinResize);
      ro.disconnect();
    };
  }, [editMode, settings.viewMode, settings.showEvalBar]);

  // Live streaming analysis using AB-JChess 2.1 NNUE (falls back to JS if unavailable / non-standard FEN)
  useEffect(() => {
    const aiTurn = (cur.side === 'w' && aiRed) || (cur.side === 'b' && aiBlack);
    if (editMode) {
      jieqiEngineClient.stop();
      return;
    }
    if (!analyzing) {
      if (!aiTurn) jieqiEngineClient.stop();
      if (clearOnStop) setLines([]);
      return;
    }
    if (aiTurn) return; // AI move effect owns the engine during AI turn

    const nodeId = cur.id;
    const useNative = jqEngine.backend === 'native-abj' && canUseNativeJieqiFen(cur.grid, cur.pool);
    if (useNative) {
      const fen = jieqiToFen(cur.grid, cur.side, cur.pool, 0, Math.floor(movesCount / 2) + 1);
      const ok = jieqiEngineClient.startAnalysis(fen, cur.side, (rawLines) => {
        if (treeRef.current.currentId !== nodeId) return;
        const withZh = rawLines.map((l) => ({
          ...l,
          pvZh: formatJieqiPvZh(cur.grid, cur.side, l.pv),
        }));
        setLines(withZh);
        if (withZh[0]) {
          setTree((prev) => {
            const n = prev.nodes[prev.currentId];
            if (!n || n.id !== nodeId || n.score === withZh[0].score) return prev;
            return { ...prev, nodes: { ...prev.nodes, [n.id]: { ...n, score: withZh[0].score } } };
          });
        }
      });
      if (ok) return () => jieqiEngineClient.stop();
    }

    // JS fallback when native AB-JChess is unavailable or custom inconsistent pool
    const res = analyzeJieqiPosition(cur.grid, cur.side, cur.pool, 5, 2);
    setLines(res);
    if (res[0] && cur.score !== res[0].score) {
      setTree((prev) => {
        const n = prev.nodes[prev.currentId];
        if (!n || n.id !== nodeId) return prev;
        return { ...prev, nodes: { ...prev.nodes, [n.id]: { ...n, score: res[0].score } } };
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cur.id, analyzing, clearOnStop, jqEngine.backend, editMode, aiRed, aiBlack]);

  const commitMove = useCallback(
    (from: Pos, to: Pos, manualType?: PieceType) => {
      const base = treeRef.current;
      const cNode = base.nodes[base.currentId];
      if (!cNode) return;
      const p = cNode.grid[from.r][from.c];
      if (!p || p.side !== cNode.side) return;
      const leg = generateLegalMovesFrom(cNode.grid, from.r, from.c, true);
      const mv = leg.find((m) => m.to.r === to.r && m.to.c === to.c);
      if (!mv) return;

      if (p.hidden && revealMode === 'manual' && !manualType) {
        setPendingReveal({ from, to, side: p.side });
        return;
      }

      const uci = uciFromMove(from, to);
      const res = applyJieqiMove(
        cNode.grid,
        cNode.pool,
        mv,
        revealMode,
        manualType,
        cNode.capturedByRed,
        cNode.capturedByBlack
      );
      const nextSide = oppSide(cNode.side);
      const zh = formatJieqiMoveZh(cNode.grid, mv, res.revealed?.type);
      const nodeId = `jq_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`;

      const nextNode: JieqiGameNode = {
        id: nodeId,
        parentId: cNode.id,
        childrenIds: [],
        uci,
        grid: res.nextGrid,
        side: nextSide,
        pool: res.nextPool,
        capturedByRed: res.capturedByRed,
        capturedByBlack: res.capturedByBlack,
        zh,
        revealedType: res.revealed?.type,
        lastMove: { from, to },
        score: cNode.score,
        note: '',
      };

      const nextTree: JieqiTreeState = {
        ...base,
        nodes: {
          ...base.nodes,
          [cNode.id]: { ...cNode, childrenIds: [...cNode.childrenIds, nodeId] },
          [nodeId]: nextNode,
        },
        currentId: nodeId,
      };
      setTree(nextTree);
      setSelected(null);
      setPendingReveal(null);
      if (settings.moveSound) playSound(p.hidden ? 'flip' : mv.captured ? 'capture' : 'move');
    },
    [revealMode, settings.moveSound]
  );

  // Auto AI move for Red/Black using AB-JChess 2.1 NNUE
  useEffect(() => {
    const shouldMove = (cur.side === 'w' && aiRed) || (cur.side === 'b' && aiBlack);
    if (!shouldMove || pendingReveal || editMode) {
      setAiThinking(false);
      return;
    }
    let cancelled = false;
    const nodeId = cur.id;
    const useNative = jqEngine.backend === 'native-abj' && canUseNativeJieqiFen(cur.grid, cur.pool);

    if (useNative) {
      setAiThinking(true);
      const fen = jieqiToFen(cur.grid, cur.side, cur.pool, 0, Math.floor(movesCount / 2) + 1);
      const thinkMs = Math.max(500, Math.round(aiMoveSec * 1000));
      jieqiEngineClient.searchBestMove(fen, cur.side, thinkMs).then(({ bestMove, line }) => {
        if (cancelled || treeRef.current.currentId !== nodeId) return;
        setAiThinking(false);
        if (line) {
          setLines([{ ...line, pvZh: formatJieqiPvZh(cur.grid, cur.side, line.pv) }]);
        }
        if (!bestMove) {
          setAiRed(false);
          setAiBlack(false);
          return;
        }
        const m = parseUci(bestMove);
        if (m) commitMove(m.from, m.to);
      });
      return () => {
        cancelled = true;
        setAiThinking(false);
        jieqiEngineClient.stop();
      };
    }

    const timer = window.setTimeout(() => {
      if (cancelled) return;
      const best = analyzeJieqiPosition(cur.grid, cur.side, cur.pool, 3, 2)[0];
      if (!best?.pv[0]) {
        setAiRed(false);
        setAiBlack(false);
        return;
      }
      const m = parseUci(best.pv[0]);
      if (m) commitMove(m.from, m.to);
    }, Math.max(250, aiMoveSec * 650));
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [cur.id, cur.side, aiRed, aiBlack, pendingReveal, editMode, aiMoveSec, cur.grid, cur.pool, jqEngine.backend, movesCount, commitMove]);

  // Auto-play game timer
  useEffect(() => {
    if (!autoPlaying) return;
    const id = window.setInterval(() => {
      const c = treeRef.current.nodes[treeRef.current.currentId];
      if (!c || !c.childrenIds.length) { setAutoPlaying(false); return; }
      setTree((prev) => ({ ...prev, currentId: c.childrenIds[0] }));
    }, settings.autoPlayIntervalSec * 1000);
    return () => window.clearInterval(id);
  }, [autoPlaying, settings.autoPlayIntervalSec]);

  const handleMoveNow = useCallback(async () => {
    if (lines[0]?.pv[0]) {
      const m = parseUci(lines[0].pv[0]);
      if (m) { commitMove(m.from, m.to); return; }
    }
    const useNative = jqEngine.backend === 'native-abj' && canUseNativeJieqiFen(cur.grid, cur.pool);
    if (useNative) {
      setAiThinking(true);
      const fen = jieqiToFen(cur.grid, cur.side, cur.pool, 0, Math.floor(movesCount / 2) + 1);
      const { bestMove, line } = await jieqiEngineClient.searchBestMove(fen, cur.side, 600);
      setAiThinking(false);
      if (line) setLines([{ ...line, pvZh: formatJieqiPvZh(cur.grid, cur.side, line.pv) }]);
      if (bestMove) {
        const m = parseUci(bestMove);
        if (m) { commitMove(m.from, m.to); return; }
      }
    }
    const res = analyzeJieqiPosition(cur.grid, cur.side, cur.pool, 3, 2);
    const bm = res[0]?.pv[0];
    if (!bm) { onToast('当前无合法着法'); return; }
    const m = parseUci(bm);
    if (m) commitMove(m.from, m.to);
  }, [lines, cur, jqEngine.backend, movesCount, commitMove, onToast]);

  const handleVary = useCallback(async () => {
    const targetNode = parent || cur;
    const excludeUci = parent ? cur.uci : lines[0]?.pv[0];
    const useNative = jqEngine.backend === 'native-abj' && canUseNativeJieqiFen(targetNode.grid, targetNode.pool);
    if (useNative) {
      const legal = generateLegalMoves(targetNode.grid, targetNode.side, true).map((m) => uciFromMove(m.from, m.to));
      const allowed = excludeUci ? legal.filter((u) => u !== excludeUci) : legal;
      if (allowed.length === 0) { onToast('暂无其他可换着法'); return; }
      setAiThinking(true);
      const fen = jieqiToFen(targetNode.grid, targetNode.side, targetNode.pool, 0, Math.max(1, Math.floor(movesCount / 2)));
      const { bestMove, line } = await jieqiEngineClient.searchBestMove(fen, targetNode.side, 700, allowed);
      setAiThinking(false);
      if (bestMove) {
        const m = parseUci(bestMove);
        if (m) {
          if (line) setLines([{ ...line, pvZh: formatJieqiPvZh(targetNode.grid, targetNode.side, line.pv) }]);
          if (parent) {
            setTree((prev) => ({ ...prev, currentId: parent.id }));
            window.setTimeout(() => commitMove(m.from, m.to), 20);
          } else {
            commitMove(m.from, m.to);
          }
          return;
        }
      }
    }

    if (!parent) {
      const res = analyzeJieqiPosition(cur.grid, cur.side, cur.pool, 3, 2);
      const alt = res[1]?.pv[0] || res[0]?.pv[0];
      if (alt) { const m = parseUci(alt); if (m) commitMove(m.from, m.to); }
      return;
    }
    const res = analyzeJieqiPosition(parent.grid, parent.side, parent.pool, 5, 2);
    const altLine = res.find((l) => l.pv[0] && l.pv[0] !== cur.uci);
    if (!altLine?.pv[0]) { onToast('暂无其他可换着法'); return; }
    const m = parseUci(altLine.pv[0]);
    if (!m) return;
    setTree((prev) => ({ ...prev, currentId: parent.id }));
    window.setTimeout(() => commitMove(m.from, m.to), 20);
  }, [parent, cur, lines, jqEngine.backend, movesCount, commitMove, onToast]);

  const handleNewGame = useCallback(() => {
    jieqiEngineClient.stop();
    const root = createRootJieqiNode();
    setTree({ rootId: root.id, nodes: { [root.id]: root }, currentId: root.id });
    setSelected(null);
    setPendingReveal(null);
    setLines([]);
    setAnalyzing(false);
    setAiRed(false);
    setAiBlack(false);
    setAiThinking(false);
    onToast('已开启新揭棋局');
  }, [onToast]);

  const goFirst = useCallback(() => setTree((prev) => ({ ...prev, currentId: prev.rootId })), []);
  const goPrev = useCallback(() => {
    const p = treeRef.current.nodes[treeRef.current.currentId]?.parentId;
    if (p) setTree((prev) => ({ ...prev, currentId: p }));
  }, []);
  const goNext = useCallback(() => {
    const cs = treeRef.current.nodes[treeRef.current.currentId]?.childrenIds;
    if (cs?.length) setTree((prev) => ({ ...prev, currentId: cs[0] }));
  }, []);
  const goLast = useCallback(() => {
    let id = treeRef.current.currentId;
    while (treeRef.current.nodes[id]?.childrenIds.length) id = treeRef.current.nodes[id].childrenIds[0];
    setTree((prev) => ({ ...prev, currentId: id }));
  }, []);

  // Keyboard shortcuts
  useEffect(() => {
    if (!settings.enableShortcuts || editMode) return;
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.ctrlKey || e.metaKey) {
        if (e.key.toLowerCase() === 's') { e.preventDefault(); setShowSave(true); }
        return;
      }
      const k = e.key.toLowerCase();
      if (e.key === 'ArrowLeft') goPrev();
      else if (e.key === 'ArrowRight') goNext();
      else if (e.key === 'ArrowUp') goFirst();
      else if (e.key === 'ArrowDown') goLast();
      else if (e.key === ' ') { e.preventDefault(); setAutoPlaying((v) => !v); }
      else if (k === 'n') handleNewGame();
      else if (k === 'r') setAiRed((v) => !v);
      else if (k === 'b') setAiBlack((v) => !v);
      else if (k === 'a') setAnalyzing((v) => !v);
      else if (k === 'g') handleMoveNow();
      else if (k === 'x') handleVary();
      else if (k === 'f') setFlipped((v) => !v);
      else if (k === 'i') setShowImport(true);
      else if (k === 'e') setEditMode(true);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [settings.enableShortcuts, editMode, goPrev, goNext, goFirst, goLast, handleNewGame, handleMoveNow, handleVary]);

  const handleSquareClick = (pos: Pos) => {
    if (pendingReveal) return;
    const p = cur.grid[pos.r][pos.c];
    if (selected) {
      if (selected.r === pos.r && selected.c === pos.c) { setSelected(null); return; }
      if (p && p.side === cur.side) { setSelected(pos); return; }
      const leg = generateLegalMovesFrom(cur.grid, selected.r, selected.c, true);
      if (leg.some((m) => m.to.r === pos.r && m.to.c === pos.c)) commitMove(selected, pos);
      return;
    }
    if (p && p.side === cur.side) setSelected(pos);
  };

  // Board recommendation arrows
  const boardArrows = useMemo<BoardArrow[]>(() => {
    if (!lines[0]?.pv[0]) return [];
    const out: BoardArrow[] = [];
    const m0 = parseUci(lines[0].pv[0]);
    if (m0) out.push({ from: m0.from, to: m0.to, color: '#1677ff', opacity: 0.85 });
    if (arrowMode === 'both' && lines[0].pv[1]) {
      const m1 = parseUci(lines[0].pv[1]);
      if (m1) out.push({ from: m1.from, to: m1.to, color: '#e05263', opacity: 0.8 });
    }
    return out;
  }, [lines, arrowMode]);

  const startResize = (which: 'left' | 'right', startX: number) => {
    const orig = which === 'left' ? leftW : rightW;
    const onMove = (e: MouseEvent) => {
      const dx = e.clientX - startX;
      if (which === 'left') setLeftW(Math.max(200, Math.min(420, orig + dx)));
      else setRightW(Math.max(210, Math.min(440, orig - dx)));
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  if (editMode) {
    return (
      <JieqiEditMode
        initialGrid={cur.grid}
        initialPool={cur.pool}
        initialSide={cur.side}
        settings={settings}
        onCancel={() => setEditMode(false)}
        onDone={(g: BoardGrid, p: JieqiPool, s: Side) => {
          const root = createRootJieqiNode(g, p, s);
          setTree({ rootId: root.id, nodes: { [root.id]: root }, currentId: root.id });
          setEditMode(false);
          setLines([]);
          onToast('已应用编辑后的揭棋局面');
        }}
        onToast={onToast}
      />
    );
  }

  const renderPieceBadgeGrid = (
    items: { side: Side; type: PieceType; count: number }[],
    badgeBg = '#1f2329'
  ) => (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
      {items.map((it) => (
        <div
          key={`${it.side}_${it.type}`}
          style={{
            position: 'relative',
            width: 30,
            height: 30,
            borderRadius: '50%',
            background:
              it.side === 'w'
                ? 'radial-gradient(circle at 36% 26%, #d93136, #7a0d12)'
                : 'radial-gradient(circle at 36% 26%, #565860, #121316)',
            color: '#fff',
            fontFamily: 'var(--font-piece)',
            fontSize: 16,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            border: '1px solid rgba(255,255,255,0.6)',
            opacity: it.count === 0 ? 0.28 : 1,
            boxShadow: '0 2px 4px rgba(0,0,0,0.28)',
          }}
        >
          {PIECE_CHAR_ZH[it.side][it.type]}
          <span
            style={{
              position: 'absolute',
              right: -4,
              bottom: -3,
              minWidth: 15,
              height: 15,
              padding: '0 3px',
              borderRadius: '50%',
              background: badgeBg,
              color: '#fff',
              fontFamily: 'var(--font-ui)',
              fontSize: 10,
              fontWeight: 700,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              border: '1.5px solid var(--bg-panel)',
            }}
          >
            {it.count}
          </span>
        </div>
      ))}
    </div>
  );

  const countCaptured = (entries: JieqiCapturedEntry[]) => {
    const map = new Map<string, { side: Side; type: PieceType; count: number }>();
    for (const e of entries) {
      const k = `${e.side}_${e.type}`;
      const prev = map.get(k);
      if (prev) prev.count++;
      else map.set(k, { side: e.side, type: e.type, count: 1 });
    }
    return Array.from(map.values());
  };

  const renderSidePiecesSection = (side: Side) => {
    const poolItems = POOL_TYPES.map((t) => ({ side, type: t, count: cur.pool[side][t] }));
    const capturedList = side === 'w' ? cur.capturedByRed : cur.capturedByBlack;
    const capItems = countCaptured(capturedList);
    return (
      <div style={{ marginBottom: 12 }}>
        <div style={{ fontSize: 12.5, fontWeight: 700, color: side === 'w' ? 'var(--red)' : 'var(--text)', marginBottom: 6 }}>
          {side === 'w' ? '红方' : '黑方'}
        </div>
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: 8, marginBottom: 8 }}>
          <span style={{ fontSize: 11.5, color: 'var(--text-muted)', width: 28, paddingTop: 6, flexShrink: 0 }}>未知</span>
          {renderPieceBadgeGrid(poolItems, '#1f2329')}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span style={{ fontSize: 11.5, color: 'var(--text-muted)', width: 28, flexShrink: 0 }}>吃子</span>
          {capItems.length === 0 ? (
            <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>无</span>
          ) : (
            renderPieceBadgeGrid(capItems, '#b45309')
          )}
        </div>
      </div>
    );
  };

  const renderRevealPicker = () => {
    if (!pendingReveal) return null;
    const remainPool = cloneJieqiPool(cur.pool)[pendingReveal.side];
    return (
      <div
        className="card"
        style={{
          position: pickerPos === 'board' ? 'absolute' : 'fixed',
          top: pickerPos === 'board' ? '34%' : 'auto',
          bottom: pickerPos === 'outside' ? 56 : 'auto',
          left: '50%',
          transform: 'translateX(-50%)',
          zIndex: 140,
          padding: '12px 14px',
          boxShadow: 'var(--shadow-lg)',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: 10,
          borderRadius: 12,
        }}
      >
        <div style={{ fontSize: 13, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 8 }}>
          <span>揭开的是？</span>
          <button className="icon-btn" style={{ width: 20, height: 20 }} onClick={() => setPendingReveal(null)}>
            <X size={13} />
          </button>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          {POOL_TYPES.map((t) => {
            const count = remainPool[t];
            return (
              <button
                key={t}
                disabled={count <= 0}
                onClick={() => commitMove(pendingReveal.from, pendingReveal.to, t)}
                style={{
                  position: 'relative',
                  width: 38,
                  height: 38,
                  borderRadius: '50%',
                  border: '1.5px solid rgba(255,255,255,0.75)',
                  background:
                    pendingReveal.side === 'w'
                      ? 'radial-gradient(circle at 36% 26%, #d93136, #7a0d12)'
                      : 'radial-gradient(circle at 36% 26%, #565860, #121316)',
                  color: '#fff',
                  fontFamily: 'var(--font-piece)',
                  fontSize: 20,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  opacity: count <= 0 ? 0.3 : 1,
                  boxShadow: '0 2px 6px rgba(0,0,0,0.32)',
                }}
              >
                {PIECE_CHAR_ZH[pendingReveal.side][t]}
                <span
                  style={{
                    position: 'absolute',
                    right: -4,
                    bottom: -3,
                    minWidth: 16,
                    height: 16,
                    borderRadius: '50%',
                    background: '#1677ff',
                    color: '#fff',
                    fontFamily: 'var(--font-ui)',
                    fontSize: 10,
                    fontWeight: 700,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    border: '1.5px solid #fff',
                  }}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    );
  };

  const evalGraphNodes = activeLine.map((h) => ({
    id: h.id,
    parentId: null,
    childrenIds: [],
    uci: h.uci,
    zh: h.zh,
    iccs: '',
    fen: '',
    sideJustMoved: null,
    comment: h.note,
    analysis: { scoreType: 'cp' as const, score: h.score, depth: 2 },
  }));

  const alternatives = parent ? parent.childrenIds.map((id) => tree.nodes[id]).filter(Boolean) : [];
  const evalScore = lines[0]?.score ?? cur.score ?? 0;

  return (
    <div className="main-stage">
      {/* Full Jieqi Toolbar matching xiangqiai.com/#/jieqi + mobile menu & minimal toggle */}
      <header className="top-toolbar">
        {onOpenMobileMenu && (
          <button className="mobile-menu-btn" onClick={onOpenMobileMenu} aria-label="菜单">
            <Menu size={20} />
          </button>
        )}
        {onUpdateSettings && (
          <button
            className={`tb-btn ${isMinimal ? 'active' : ''}`}
            onClick={() => onUpdateSettings({ viewMode: isMinimal ? 'standard' : 'minimal' })}
            title="极简模式：只显示棋盘和分析着法"
            aria-label="极简模式"
          >
            {isMinimal ? <Minimize2 size={16} /> : <Maximize2 size={16} />} <span>极简</span>
          </button>
        )}
        <button className="tb-btn" onClick={handleNewGame} title="新局 (N)">
          <FilePlus2 size={16} /> <span>新局</span>
        </button>
        <button className={`tb-btn ${aiRed ? 'active-red' : ''}`} onClick={() => setAiRed((v) => !v)} title="引擎执红 (R)">
          <Monitor size={16} color={aiRed ? 'var(--red)' : 'currentColor'} /> <span>引擎执红</span>
        </button>
        <button className={`tb-btn ${aiBlack ? 'active' : ''}`} onClick={() => setAiBlack((v) => !v)} title="引擎执黑 (B)">
          <Monitor size={16} /> <span>引擎执黑</span>
        </button>
        <button className={`tb-btn ${analyzing ? 'active' : ''}`} onClick={() => setAnalyzing((v) => !v)} title="分析模式 (A)">
          <Search size={16} /> <span>分析模式</span>
        </button>
        <button className="tb-btn" onClick={handleMoveNow} title="立即出着 (G)">
          <Zap size={16} /> <span>立即出着</span>
        </button>
        <button className="tb-btn" onClick={handleVary} title="换着 (X)">
          <Ban size={16} /> <span>换着</span>
        </button>
        <button
          className="tb-btn"
          onClick={() => setFlipped((v) => !v)}
          onContextMenu={(e) => {
            e.preventDefault();
            setFlipMenu({ x: e.clientX, y: e.clientY });
          }}
          title="翻转 (F) / 右键更多翻转方式"
        >
          <FlipVertical2 size={16} /> <span>翻转</span>
        </button>
        <button className="tb-btn" onClick={() => setShowImport(true)} title="导入 (I)">
          <ClipboardList size={16} /> <span>导入</span>
        </button>
        <button className="tb-btn" onClick={() => setShowSave(true)} title="保存 / 分享 (Ctrl+S)">
          <Save size={16} /> <span>保存 / 分享</span>
        </button>
        <button className="tb-btn" onClick={() => setEditMode(true)} title="编辑 (E)">
          <Pencil size={16} /> <span>编辑</span>
        </button>
      </header>

      <div className="workspace">
        {/* Left Column */}
        {!isMinimal && (
        <div className="ws-col" style={{ width: leftW }}>
          <div className="panel-box" style={{ flex: 1 }}>
            <div className="panel-body">
              <div
                className={`move-list-start ${cur.id === tree.rootId ? 'active' : ''}`}
                onClick={() => setTree((prev) => ({ ...prev, currentId: prev.rootId }))}
              >
                开始
              </div>
              {activeLine.length <= 1 ? (
                <div style={{ textAlign: 'center', color: 'var(--text-muted)', fontSize: 12, padding: '16px 8px' }}>
                  点击或拖动棋子开始揭棋推演
                </div>
              ) : (
                <div style={{ display: 'grid', gridTemplateColumns: '24px 1fr 1fr', gap: 3, fontSize: 12.5 }}>
                  {Array.from({ length: Math.ceil((activeLine.length - 1) / 2) }).map((_, r) => {
                    const rn = activeLine[r * 2 + 1];
                    const bn = activeLine[r * 2 + 2];
                    return (
                      <React.Fragment key={r}>
                        <span className="move-num">{r + 1}.</span>
                        <button
                          className={`move-chip red ${cur.id === rn?.id ? 'active' : ''}`}
                          style={{ padding: '4px 5px', fontSize: 12 }}
                          onClick={() => rn && setTree((prev) => ({ ...prev, currentId: rn.id }))}
                        >
                          {rn?.zh}
                        </button>
                        {bn ? (
                          <button
                            className={`move-chip black ${cur.id === bn.id ? 'active' : ''}`}
                            style={{ padding: '4px 5px', fontSize: 12 }}
                            onClick={() => setTree((prev) => ({ ...prev, currentId: bn.id }))}
                          >
                            {bn.zh}
                          </button>
                        ) : <div />}
                      </React.Fragment>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          <div className="splitter-h" />

          <div className="panel-box" style={{ height: 292, flexShrink: 0 }}>
            <div style={{ display: 'flex', borderBottom: '1px solid var(--border)', padding: '0 10px' }}>
              <button
                className={`seg-tab ${leftTab === 'move' ? 'active' : ''}`}
                style={{ borderRadius: 0, borderBottom: leftTab === 'move' ? '2px solid var(--accent)' : 'none', padding: '8px 14px' }}
                onClick={() => setLeftTab('move')}
              >
                着法
              </button>
              <button
                className={`seg-tab ${leftTab === 'pieces' ? 'active' : ''}`}
                style={{ borderRadius: 0, borderBottom: leftTab === 'pieces' ? '2px solid var(--accent)' : 'none', padding: '8px 14px' }}
                onClick={() => setLeftTab('pieces')}
              >
                棋子
              </button>
            </div>
            <div className="panel-body" style={{ paddingTop: 10 }}>
              {leftTab === 'move' ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 9, fontSize: 13 }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <b>{cur.zh}</b>
                    <div style={{ display: 'flex', gap: 2 }}>
                      <button className="icon-btn" style={{ width: 24, height: 24 }} onClick={goPrev} disabled={!parent}><ChevronLeft size={14} /></button>
                      <button className="icon-btn" style={{ width: 24, height: 24 }} onClick={goNext} disabled={!cur.childrenIds.length}><ChevronRight size={14} /></button>
                    </div>
                  </div>
                  <textarea
                    className="textarea"
                    rows={3}
                    placeholder="+ 添加注释"
                    value={cur.note}
                    onChange={(e) => {
                      const val = e.target.value;
                      setTree((prev) => ({
                        ...prev,
                        nodes: { ...prev.nodes, [cur.id]: { ...cur, note: val } },
                      }));
                    }}
                  />
                  <div>
                    <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginBottom: 4 }}>本步变着</div>
                    {alternatives.length === 0 ? (
                      <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>暂无其他变着</div>
                    ) : (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                        {alternatives.map((alt, i) => (
                          <div
                            key={alt.id}
                            style={{
                              display: 'flex',
                              justifyContent: 'space-between',
                              alignItems: 'center',
                              padding: '4px 7px',
                              borderRadius: 6,
                              background: alt.id === cur.id ? 'var(--accent-soft)' : 'var(--bg-subtle)',
                              fontSize: 12,
                            }}
                          >
                            <button
                              style={{ border: 'none', background: 'transparent', fontWeight: 600 }}
                              onClick={() => setTree((prev) => ({ ...prev, currentId: alt.id }))}
                            >
                              {i + 1}. {alt.zh}
                            </button>
                            <button
                              className="icon-btn"
                              style={{ width: 22, height: 22 }}
                              onClick={() => {
                                if (!parent || alt.id === parent.id) return;
                                setTree((prev) => {
                                  const pNode = prev.nodes[parent.id];
                                  if (!pNode) return prev;
                                  const nextKids = pNode.childrenIds.filter((x) => x !== alt.id);
                                  const nextNodes = { ...prev.nodes, [parent.id]: { ...pNode, childrenIds: nextKids } };
                                  delete nextNodes[alt.id];
                                  return {
                                    ...prev,
                                    nodes: nextNodes,
                                    currentId: prev.currentId === alt.id ? parent.id : prev.currentId,
                                  };
                                });
                              }}
                            >
                              <Trash2 size={12} />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                <>
                  {renderSidePiecesSection('b')}
                  {renderSidePiecesSection('w')}
                </>
              )}
            </div>
          </div>
        </div>
        )}

        <div className="splitter-v" onMouseDown={(e) => startResize('left', e.clientX)} />

        {/* Center Board */}
        <div className="ws-col-center" ref={centerRef}>
          <div className="board-stage" style={{ position: 'relative' }}>
            {settings.showEvalBar && (
              <EvalBar
                score={evalScore}
                scoreType="cp"
                heightPx={Math.round(boardSize * 1.11)}
                style3d={settings.evalBarStyle === '3d'}
                flipped={flipped}
              />
            )}
            <Board
              grid={cur.grid}
              sideToMove={cur.side}
              settings={settings}
              flipped={flipped}
              mirrored={mirrored}
              sizePx={boardSize}
              selected={selected}
              legalMoves={legalMoves}
              lastMove={cur.lastMove}
              arrows={boardArrows}
              onSquareClick={handleSquareClick}
              onMoveDrop={(from, to) => commitMove(from, to)}
            />
            {renderRevealPicker()}
          </div>
          <div className="playback-bar" style={{ gap: 10 }}>
            <button
              className="btn btn-sm"
              onClick={() => {
                const next = revealMode === 'random' ? 'manual' : 'random';
                setRevealMode(next);
                onToast(next === 'manual' ? '已切换：揭子手动（翻子时弹出选择）' : '已切换：揭子随机');
              }}
              title="点一下在随机和手动之间切换"
            >
              <Shuffle size={13} /> 揭子：{revealMode === 'random' ? '随机' : '手动'}
            </button>
            <button className="pb-btn" onClick={goFirst} disabled={cur.id === tree.rootId}><ChevronsLeft size={18} /></button>
            <button className="pb-btn" onClick={goPrev} disabled={!parent}><ChevronLeft size={18} /></button>
            <button className="pb-btn" onClick={() => setAutoPlaying((v) => !v)} title="自动播放">
              {autoPlaying ? <Pause size={17} fill="currentColor" /> : <Play size={17} fill="currentColor" />}
            </button>
            <button className="pb-btn" onClick={goNext} disabled={!cur.childrenIds.length}><ChevronRight size={18} /></button>
            <button className="pb-btn" onClick={goLast} disabled={!cur.childrenIds.length}><ChevronsRight size={18} /></button>
          </div>
        </div>

        <div className="splitter-v" onMouseDown={(e) => startResize('right', e.clientX)} />

        {/* Right Engine + Evaluation (hidden in minimal mode) */}
        {!isMinimal && (
        <div className="ws-col" style={{ width: rightW, position: 'relative' }}>
          <div className="panel-box" style={{ flex: 1 }}>
            <div className="panel-header">
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
                <span>引擎</span>
                <span
                  className={`badge ${jqEngine.backend === 'native-abj' ? 'badge-green' : 'badge-amber'}`}
                  style={{ fontSize: 10.5, padding: '1px 6px', whiteSpace: 'nowrap' }}
                  title={jqEngine.engineName}
                >
                  {jqEngine.backend === 'native-abj' ? 'AB-JChess 2.1' : jqEngine.backend === 'connecting' ? '连接中…' : 'JS 备选'}
                </span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <button
                  className="btn btn-sm"
                  style={{ border: 'none', background: 'transparent', color: 'var(--text-muted)', padding: '2px 5px', fontSize: 11.5 }}
                  onClick={() => { setLeftW(268); setRightW(282); onToast('已重置布局'); }}
                >
                  重置布局
                </button>
                <button className={`icon-btn ${showEngineCfg ? 'active' : ''}`} onClick={() => setShowEngineCfg((v) => !v)} title="揭棋引擎设置">
                  <Settings size={15} />
                </button>
              </div>
            </div>

            {showEngineCfg && (
              <div className="popover-card" style={{ position: 'absolute', top: 38, right: 8, width: 256, zIndex: 55 }}>
                <div style={{ fontSize: 12.5, fontWeight: 700, marginBottom: 4 }}>AB-JChess 2.1 · 揭棋 NNUE</div>
                <div style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 8 }}>
                  {jqEngine.backend === 'native-abj'
                    ? `原生加速已连接 · ${jqEngine.isaTier || 'AVX2'}`
                    : '未连接原生揭棋引擎，当前使用 JS 备选分析'}
                </div>
                <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginBottom: 4 }}>推荐箭头</div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 5, marginBottom: 10 }}>
                  <button className={`btn btn-sm ${arrowMode === 'best' ? 'btn-primary' : ''}`} onClick={() => setArrowMode('best')}>这一步</button>
                  <button className={`btn btn-sm ${arrowMode === 'both' ? 'btn-primary' : ''}`} onClick={() => setArrowMode('both')}>这一步+应着</button>
                </div>
                <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginBottom: 4 }}>揭子选择框位置</div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 5, marginBottom: 10 }}>
                  <button className={`btn btn-sm ${pickerPos === 'board' ? 'btn-primary' : ''}`} onClick={() => setPickerPos('board')}>棋盘上</button>
                  <button className={`btn btn-sm ${pickerPos === 'outside' ? 'btn-primary' : ''}`} onClick={() => setPickerPos('outside')}>棋盘外</button>
                </div>
                <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginBottom: 4 }}>引擎走棋每步思考时间</div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 3, marginBottom: 10 }}>
                  {[0.5, 1, 2, 3, 5].map((s) => (
                    <button key={s} className={`btn btn-sm ${aiMoveSec === s ? 'btn-primary' : ''}`} style={{ padding: '4px 2px', fontSize: 11 }} onClick={() => setAiMoveSec(s)}>
                      {s}s
                    </button>
                  ))}
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12, marginBottom: 8 }}>
                  <span>显示思考细节</span>
                  <button className={`switch ${showThinking ? 'on' : ''}`} style={{ transform: 'scale(0.82)' }} onClick={() => setShowThinking((v) => !v)} />
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12 }}>
                  <span>停止分析后清空结果</span>
                  <button className={`switch ${clearOnStop ? 'on' : ''}`} style={{ transform: 'scale(0.82)' }} onClick={() => setClearOnStop((v) => !v)} />
                </div>
              </div>
            )}

            <div className="panel-body">
              {aiThinking && (
                <div style={{ fontSize: 11.5, color: 'var(--accent)', padding: '2px 4px 6px', fontWeight: 600 }}>
                  AB-JChess 2.1 正在深度计算中…
                </div>
              )}
              {lines.length === 0 ? (
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '100%', gap: 10, color: 'var(--text-muted)', fontSize: 12.5 }}>
                  <button
                    className="btn btn-outline-accent"
                    style={{ borderRadius: 99, padding: '7px 18px' }}
                    onClick={() => setAnalyzing(true)}
                  >
                    <Search size={14} /> 开始分析
                  </button>
                  <div>或点工具栏上的 🔍 按钮</div>
                  <div style={{ fontSize: 11, opacity: 0.78 }}>{jqEngine.engineName}</div>
                </div>
              ) : (
                lines.map((l) => (
                  <div key={l.multipv} className="engine-card">
                    <div className="engine-card-meta">
                      <span className={`score-pill ${l.score >= 0 ? 'red' : 'black'}`}>
                        {l.score >= 0 ? `红分 ${l.score}` : `黑分 ${Math.abs(l.score)}`}
                      </span>
                      <span>深度 {l.depth}</span>
                      <span>{(l.timeMs / 1000).toFixed(2)}s</span>
                      <span>{l.nps > 1000 ? `${(l.nps / 1000).toFixed(1)}K` : l.nps}</span>
                    </div>
                    {showThinking && (
                      <div className="pv-text">
                        {(l.pvZh || l.pv).map((mv, i) => {
                          const mvSide = i % 2 === 0 ? cur.side : oppSide(cur.side);
                          return (
                            <span
                              key={i}
                              className={`pv-move ${mvSide}`}
                              onClick={() => {
                                const first = l.pv[0];
                                if (first) {
                                  const parsed = parseUci(first);
                                  if (parsed) commitMove(parsed.from, parsed.to);
                                }
                              }}
                            >
                              {mv}
                            </span>
                          );
                        })}
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="splitter-h" />

          <div style={{ height: 152, padding: '4px 8px', background: 'var(--bg-panel)' }}>
            <div style={{ fontSize: 13, fontWeight: 600, padding: '4px 4px 0' }}>局势</div>
            {activeLine.length < 2 ? (
              <div style={{ fontSize: 12, color: 'var(--text-muted)', textAlign: 'center', padding: '28px 10px' }}>
                走几步棋后，这里将显示评估曲线
              </div>
            ) : (
              <EvalGraph
                line={evalGraphNodes}
                currentId={cur.id}
                onSelectNode={(id) => setTree((prev) => ({ ...prev, currentId: id }))}
                height={110}
              />
            )}
          </div>
        </div>
        )}

        {/* Mobile / Minimal Engine Moves Pane */}
        <div className={isMinimal ? 'minimal-engine-pane' : 'mobile-tabs-area'}>
          <div className="minimal-engine-bar">
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <button
                className={`btn btn-sm ${analyzing ? 'btn-primary' : 'btn-outline-accent'}`}
                onClick={() => setAnalyzing((v) => !v)}
              >
                <Search size={13} /> {analyzing ? '停止分析' : '开始分析'}
              </button>
              <span
                className={`badge ${jqEngine.backend === 'native-abj' ? 'badge-green' : 'badge-amber'}`}
                style={{ fontSize: 10.5, padding: '1px 6px', whiteSpace: 'nowrap' }}
              >
                {jqEngine.backend === 'native-abj' ? 'AB-JChess 2.1' : 'JS 引擎'}
              </span>
            </div>
            {isMinimal && onUpdateSettings && (
              <button
                className="btn btn-sm"
                onClick={() => onUpdateSettings({ viewMode: 'standard' })}
                title="退出极简模式"
              >
                <Minimize2 size={13} /> 退出极简
              </button>
            )}
          </div>
          <div className="panel-body" style={{ flex: 1, minHeight: 0, overflow: 'auto' }}>
            {lines.length === 0 ? (
              <div style={{ textAlign: 'center', color: 'var(--text-muted)', fontSize: 12.5, padding: '24px 12px' }}>
                点击「开始分析」查看揭棋推荐着法
              </div>
            ) : (
              lines.map((l) => (
                <div key={l.multipv} className="engine-card">
                  <div className="engine-card-meta">
                    <span className={`score-pill ${l.score >= 0 ? 'red' : 'black'}`}>
                      {l.score >= 0 ? `红分 ${l.score}` : `黑分 ${Math.abs(l.score)}`}
                    </span>
                    <span>深度 {l.depth}</span>
                    <span>{(l.timeMs / 1000).toFixed(2)}s</span>
                  </div>
                  <div className="pv-text">
                    {(l.pvZh || l.pv).map((mv, i) => {
                      const mvSide = i % 2 === 0 ? cur.side : oppSide(cur.side);
                      return (
                        <span
                          key={i}
                          className={`pv-move ${mvSide}`}
                          onClick={() => {
                            const first = l.pv[0];
                            if (first) {
                              const parsed = parseUci(first);
                              if (parsed) commitMove(parsed.from, parsed.to);
                            }
                          }}
                        >
                          {mv}
                        </span>
                      );
                    })}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Flip right-click menu */}
      {flipMenu && (
        <>
          <div style={{ position: 'fixed', inset: 0, zIndex: 210 }} onClick={() => setFlipMenu(null)} />
          <div className="context-menu" style={{ left: flipMenu.x, top: flipMenu.y, minWidth: 140 }}>
            <button className="ctx-item" onClick={() => { setFlipped((v) => !v); setFlipMenu(null); }}>
              <RotateCw size={14} /> 旋转棋盘
            </button>
            <button className="ctx-item" onClick={() => { setMirrored((v) => !v); setFlipMenu(null); }}>
              <FlipHorizontal2 size={14} /> 左右翻转
            </button>
          </div>
        </>
      )}

      {/* Import Modal */}
      {showImport && (
        <div className="modal-backdrop" onClick={() => setShowImport(false)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <span>导入揭棋棋谱</span>
              <button className="icon-btn" onClick={() => setShowImport(false)}><X size={18} /></button>
            </div>
            <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <button className="btn" onClick={() => fileRef.current?.click()}>
                <FileText size={15} /> 选择棋谱文件（支持 XQG / JSON / 东萍）
              </button>
              <input
                ref={fileRef}
                type="file"
                accept=".xqg,.json,.txt"
                style={{ display: 'none' }}
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  if (!f) return;
                  const parsed = parseJieqiGame(await f.text());
                  if (parsed) {
                    setTree(parsed);
                    setShowImport(false);
                    onToast(`已导入揭棋棋谱：${f.name}`);
                  } else {
                    onToast('未能识别揭棋棋谱格式');
                  }
                }}
              />
              <textarea
                className="textarea"
                rows={6}
                placeholder="粘贴导出的揭棋 XQG JSON 或东萍 DhtmlXQ 格式…"
                value={importText}
                onChange={(e) => setImportText(e.target.value)}
              />
              <button
                className="btn btn-sm"
                style={{ alignSelf: 'flex-start' }}
                onClick={async () => {
                  try {
                    const clip = await navigator.clipboard.readText();
                    setImportText(clip);
                  } catch {
                    onToast('请按 Ctrl+V 粘贴');
                  }
                }}
              >
                <ClipboardPaste size={14} /> 从剪贴板粘贴
              </button>
            </div>
            <div className="modal-footer">
              <button className="btn" onClick={() => setShowImport(false)}>取消</button>
              <button
                className="btn btn-primary"
                onClick={() => {
                  const parsed = parseJieqiGame(importText);
                  if (parsed) {
                    setTree(parsed);
                    setShowImport(false);
                    onToast('揭棋棋谱导入成功');
                  } else {
                    onToast('未能识别内容，请检查格式');
                  }
                }}
              >
                导入
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Save / Share Modal */}
      {showSave && (
        <div className="modal-backdrop" onClick={() => setShowSave(false)}>
          <div className="modal-card" style={{ width: 460 }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <span>保存 / 分享揭棋谱</span>
              <button className="icon-btn" onClick={() => setShowSave(false)}><X size={18} /></button>
            </div>
            <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <input className="input" value={saveTitle} onChange={(e) => setSaveTitle(e.target.value)} placeholder="棋谱标题" />
              <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>共 {movesCount} 步</div>
              <div>
                <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 6 }}>复制</div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                  <button
                    className="btn btn-sm"
                    onClick={() => {
                      navigator.clipboard?.writeText(serializeJieqiGame(tree.nodes, tree.rootId, 'dongping', saveTitle));
                      onToast('已复制东萍格式揭棋谱');
                    }}
                  >
                    <Copy size={13} /> 东萍格式
                  </button>
                  <button
                    className="btn btn-sm"
                    onClick={() => {
                      navigator.clipboard?.writeText(serializeJieqiGame(tree.nodes, tree.rootId, 'pgn', saveTitle));
                      onToast('已复制揭棋棋谱文本');
                    }}
                  >
                    <Copy size={13} /> 复制棋谱
                  </button>
                </div>
              </div>
              <div>
                <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 6 }}>存成文件</div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 8 }}>
                  <button
                    className="btn btn-outline-accent btn-sm"
                    onClick={() => {
                      downloadText(serializeJieqiGame(tree.nodes, tree.rootId, 'xqg', saveTitle), `${saveTitle}.xqg`, 'application/json');
                      onToast('已导出 XQG 揭棋谱');
                    }}
                  >
                    <Download size={13} /> XQG（完整保留暗子）
                  </button>
                  <button
                    className="btn btn-sm"
                    onClick={() => {
                      downloadText(serializeJieqiGame(tree.nodes, tree.rootId, 'pgn', saveTitle), `${saveTitle}.pgn`);
                      onToast('已导出 PGN 揭棋谱');
                    }}
                  >
                    <Download size={13} /> PGN
                  </button>
                  <button
                    className="btn btn-sm"
                    onClick={() => {
                      downloadText(serializeJieqiGame(tree.nodes, tree.rootId, 'dongping', saveTitle), `${saveTitle}.cbr.txt`);
                      onToast('已导出 CBR / 东萍格式');
                    }}
                  >
                    <Download size={13} /> CBR 文本
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
