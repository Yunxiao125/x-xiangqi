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
  LayoutPanelTop,
  ChevronsLeft,
  ChevronLeft,
  Play,
  Pause,
  ChevronRight,
  ChevronsRight,
  Menu,
  ChevronDown,
  Maximize2,
  Minimize2,
} from 'lucide-react';
import type {
  AppSettings,
  EngineLine,
  GameMeta,
  GameTree,
  MoveMark,
  Pos,
  SavedGame,
} from '../types/xiangqi';
import {
  cpToScoreRate,
  generateLegalMovesFrom,
  getGameStatus,
  parseFen,
  parseUci,
  START_FEN,
  uciFromMove,
  uciToZh,
} from '../core/board';
import {
  addMoveToTree,
  buildTreeFromMoves,
  clearAllAnalysis,
  createRootTree,
  deleteNodeSubtree,
  getActiveLine,
  getMainline,
  getNextBranchNodeId,
  getPrevBranchNodeId,
  reorderChild,
  updateNodeAnalysis,
  updateNodeComment,
} from '../core/tree';
import { isBookPosition, lookupOpeningByMoves } from '../data/openings';
import { engineClient, type EngineStateEvent } from '../core/engineClient';
import { playSound, speakText } from '../core/audio';
import { t } from '../core/i18n';
import { Board, type BoardArrow } from '../components/Board';
import { EvalBar } from '../components/EvalBar';
import { EvalGraph } from '../components/EvalGraph';
import { EnginePanel } from '../components/EnginePanel';
import { CloudMasterPanel } from '../components/CloudMasterPanel';
import { MoveListPanel } from '../components/MoveListPanel';
import { MoveDetailPanel } from '../components/MoveDetailPanel';
import { GameAnalysisCard } from '../components/GameAnalysisCard';
import { EditBoardMode } from '../components/EditBoardMode';
import {
  GameAnalysisModal,
  ImportModal,
  LayoutPopover,
  SaveShareModal,
  ThoroughConfigModal,
} from '../components/Modals';
import type { ParsedGameResult } from '../core/formats';

interface AnalyzePageProps {
  tree: GameTree;
  meta: GameMeta;
  onTreeChange: (next: GameTree) => void;
  onMetaChange: (next: GameMeta) => void;
  allGames: SavedGame[];
  settings: AppSettings;
  engineState: EngineStateEvent;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onSaveGame: (game: SavedGame) => void;
  onBatchSaveGames: (games: SavedGame[]) => void;
  onSaveMistake: (item: { title: string; fen: string; bestUci: string; bestZh: string; playedUci?: string; playedZh?: string; note: string; source: 'analysis' | 'manual' }) => void;
  onSavePuzzle: (fen: string, title: string, bestUci: string) => void;
  onToggleBookmark: () => void;
  onOpenLibrary: (searchFen?: string) => void;
  onPlayFromHere: (fen: string) => void;
  onOpenMobileMenu: () => void;
  onToast: (msg: string) => void;
  onGameAnalyzed: () => void;
}

export const AnalyzePage: React.FC<AnalyzePageProps> = ({
  tree,
  meta,
  onTreeChange,
  onMetaChange,
  allGames,
  settings,
  engineState,
  onUpdateSettings,
  onSaveGame,
  onBatchSaveGames,
  onSaveMistake,
  onSavePuzzle,
  onToggleBookmark,
  onOpenLibrary,
  onPlayFromHere,
  onOpenMobileMenu,
  onToast,
  onGameAnalyzed,
}) => {
  const lang = settings.language;
  const [leftW, setLeftW] = useState(268);
  const [rightW, setRightW] = useState(282);
  const [flipped, setFlipped] = useState(false);
  const [mirrored, setMirrored] = useState(false);
  const [selectedSq, setSelectedSq] = useState<Pos | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [aiRed, setAiRed] = useState(false);
  const [aiBlack, setAiBlack] = useState(false);
  const [autoPlaying, setAutoPlaying] = useState(false);
  const [engineLines, setEngineLines] = useState<EngineLine[]>([]);
  const [drawnArrows, setDrawnArrows] = useState<BoardArrow[]>([]);
  const [editMode, setEditMode] = useState(false);
  const [showImport, setShowImport] = useState(false);
  const [showSave, setShowSave] = useState(false);
  const [layoutAnchor, setLayoutAnchor] = useState<DOMRect | null>(null);
  const [showAnalysisModal, setShowAnalysisModal] = useState(false);
  const [showAnalysisCard, setShowAnalysisCard] = useState(false);
  const [showThoroughCfg, setShowThoroughCfg] = useState(false);
  const [analysisProg, setAnalysisProg] = useState<{ running: boolean; current: number; total: number } | null>(null);
  const [ctxMenu, setCtxMenu] = useState<{ x: number; y: number } | null>(null);
  const [mobileTab, setMobileTab] = useState<'engine' | 'eval' | 'detail' | 'moves'>('engine');
  const [boardSize, setBoardSize] = useState(500);
  const centerRef = useRef<HTMLDivElement>(null);
  const cancelBatchRef = useRef(false);
  const treeRef = useRef(tree);
  treeRef.current = tree;

  const curNode = tree.nodes[tree.currentId] || tree.nodes[tree.rootId];
  const parsedBoard = useMemo(() => parseFen(curNode.fen), [curNode.fen]);
  const activeLine = useMemo(() => getActiveLine(tree), [tree]);
  const hasAnalysisResult = useMemo(() => getMainline(tree).some((n) => Boolean(n.analysis)), [tree]);

  const legalMoves = useMemo(() => {
    if (!selectedSq) return [];
    const p = parsedBoard.grid[selectedSq.r][selectedSq.c];
    if (!p || p.side !== parsedBoard.side) return [];
    return generateLegalMovesFrom(parsedBoard.grid, selectedSq.r, selectedSq.c);
  }, [selectedSq, parsedBoard]);

  const lastMove = useMemo(() => {
    if (!curNode.uci) return null;
    return parseUci(curNode.uci);
  }, [curNode.uci]);

  // Dynamically size board to fit center pane cleanly (flush edge-to-edge on mobile!)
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

  // Subscribe to live engine lines
  useEffect(() => {
    const unsub = engineClient.onLines((lines, fen) => {
      if (fen === treeRef.current.nodes[treeRef.current.currentId]?.fen) {
        setEngineLines(lines);
        if (lines[0]) {
          const curId = treeRef.current.currentId;
          const prev = treeRef.current.nodes[curId];
          if (prev && (!prev.analysis || lines[0].depth >= prev.analysis.depth)) {
            onTreeChange(
              updateNodeAnalysis(treeRef.current, curId, {
                bestMove: lines[0].pv[0],
                scoreType: lines[0].scoreType,
                score: lines[0].score,
                wdl: lines[0].wdl,
                depth: lines[0].depth,
                topLines: lines,
              })
            );
          }
        }
      }
    });
    return unsub;
  }, [onTreeChange]);

  // Restart analysis when position changes and analyzing is ON
  useEffect(() => {
    setDrawnArrows([]);
    setSelectedSq(null);
    if (analyzing) {
      engineClient.startAnalyze({
        fen: curNode.fen,
        multiPv: settings.multiPv,
        threads: settings.threads,
        hashMb: settings.hashMb,
        rulePreset: settings.rulePreset,
        infinite: true,
      });
    } else if (settings.clearOnStop) {
      setEngineLines([]);
    }
  }, [curNode.fen, analyzing, settings.multiPv, settings.threads, settings.hashMb, settings.rulePreset, settings.clearOnStop]);

  // Apply a move helper
  const makeMove = useCallback(
    (uci: string, sourceTree?: GameTree) => {
      const base = sourceTree || treeRef.current;
      const cur = base.nodes[base.currentId];
      if (!cur) return;
      const parsed = parseFen(cur.fen);
      const mv = parseUci(uci);
      if (!mv) return;
      const piece = parsed.grid[mv.from.r][mv.from.c];
      if (!piece || piece.side !== parsed.side) return;
      const legal = generateLegalMovesFrom(parsed.grid, mv.from.r, mv.from.c);
      if (!legal.some((l) => l.to.r === mv.to.r && l.to.c === mv.to.c)) return;

      const res = addMoveToTree(base, uci);
      const pathUcis = getActiveLine(res.tree).slice(1, getActiveLine(res.tree).findIndex((n) => n.id === res.nodeId) + 1).map((n) => n.uci);
      const opening = lookupOpeningByMoves(pathUcis);
      const book = isBookPosition(cur.fen);
      const nextNode = res.tree.nodes[res.nodeId];
      const nextTree: GameTree = {
        ...res.tree,
        nodes: {
          ...res.tree.nodes,
          [res.nodeId]: {
            ...nextNode,
            isBook: book || Boolean(opening && pathUcis.length <= 4),
            openingCode: opening?.code,
            openingName: opening?.name,
          },
        },
      };
      onTreeChange(nextTree);
      setSelectedSq(null);

      // Sound & TTS
      const nextParsed = parseFen(nextNode.fen);
      const status = getGameStatus(nextParsed.grid, nextParsed.side);
      if (settings.moveSound) {
        if (status.status === 'checkmate' || status.status === 'stalemate') playSound('win');
        else if (status.status === 'check') playSound('check');
        else if (nextNode.captured) playSound('capture');
        else playSound('move');
      }
      if (settings.readMovesAloud) {
        speakText(nextNode.zh, settings.speechRate);
      }
      if (status.status === 'checkmate') {
        onToast(`${parsed.side === 'w' ? '红方' : '黑方'}将死获胜！`);
        setAiRed(false);
        setAiBlack(false);
      }
    },
    [onTreeChange, settings.moveSound, settings.readMovesAloud, settings.speechRate, onToast]
  );

  // Auto-play AI as Red / Black
  useEffect(() => {
    const turn = parsedBoard.side;
    const shouldAiMove = (turn === 'w' && aiRed) || (turn === 'b' && aiBlack);
    if (!shouldAiMove) return;
    const st = getGameStatus(parsedBoard.grid, turn);
    if (st.status === 'checkmate' || st.status === 'stalemate') return;

    let cancelled = false;
    const timer = window.setTimeout(async () => {
      const res = await engineClient.evaluateOnce({
        fen: curNode.fen,
        multiPv: 1,
        threads: settings.threads,
        hashMb: settings.hashMb,
        rulePreset: settings.rulePreset,
        moveTimeMs: settings.aiMoveTimeSec * 1000,
      });
      if (!cancelled && res.bestMove) {
        makeMove(res.bestMove);
      }
    }, 260);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [curNode.fen, parsedBoard.side, aiRed, aiBlack, settings.aiMoveTimeSec, settings.threads, settings.hashMb, settings.rulePreset, makeMove]);

  // Auto-play game timer
  useEffect(() => {
    if (!autoPlaying) return;
    const id = window.setInterval(() => {
      const cur = treeRef.current.nodes[treeRef.current.currentId];
      if (!cur || !cur.childrenIds.length) {
        setAutoPlaying(false);
        return;
      }
      if (settings.autoPlayOnBranch === 'pause' && cur.childrenIds.length > 1) {
        setAutoPlaying(false);
        onToast('遇到变着分支，已自动暂停');
        return;
      }
      onTreeChange({ ...treeRef.current, currentId: cur.childrenIds[0] });
    }, settings.autoPlayIntervalSec * 1000);
    return () => window.clearInterval(id);
  }, [autoPlaying, settings.autoPlayIntervalSec, settings.autoPlayOnBranch, onTreeChange, onToast]);

  // Navigation helpers
  const goFirst = useCallback(() => { onTreeChange({ ...treeRef.current, currentId: treeRef.current.rootId }); }, [onTreeChange]);
  const goPrev = useCallback(() => {
    const p = treeRef.current.nodes[treeRef.current.currentId]?.parentId;
    if (p) onTreeChange({ ...treeRef.current, currentId: p });
  }, [onTreeChange]);
  const goNext = useCallback(() => {
    const cs = treeRef.current.nodes[treeRef.current.currentId]?.childrenIds;
    if (cs?.length) onTreeChange({ ...treeRef.current, currentId: cs[0] });
  }, [onTreeChange]);
  const goLast = useCallback(() => {
    let id = treeRef.current.currentId;
    while (treeRef.current.nodes[id]?.childrenIds.length) {
      id = treeRef.current.nodes[id].childrenIds[0];
    }
    onTreeChange({ ...treeRef.current, currentId: id });
  }, [onTreeChange]);

  const handleMoveNow = useCallback(async () => {
    if (engineLines[0]?.pv[0]) {
      makeMove(engineLines[0].pv[0]);
      return;
    }
    onToast('正在计算最佳着法…');
    const res = await engineClient.evaluateOnce({
      fen: curNode.fen,
      multiPv: 2,
      threads: settings.threads,
      hashMb: settings.hashMb,
      rulePreset: settings.rulePreset,
      moveTimeMs: settings.aiMoveTimeSec * 1000,
    });
    if (res.bestMove) makeMove(res.bestMove);
  }, [engineLines, curNode.fen, settings, makeMove, onToast]);

  const handleVary = useCallback(async () => {
    const altLine = engineLines[1];
    if (altLine?.pv[0]) {
      makeMove(altLine.pv[0]);
      return;
    }
    const res = await engineClient.evaluateOnce({
      fen: curNode.fen,
      multiPv: 3,
      threads: settings.threads,
      hashMb: settings.hashMb,
      rulePreset: settings.rulePreset,
      moveTimeMs: 700,
    });
    const mv = res.lines[1]?.pv[0] || res.lines[0]?.pv[0];
    if (mv) makeMove(mv);
  }, [engineLines, curNode.fen, settings, makeMove]);

  const handleNewGame = useCallback(() => {
    engineClient.stop();
    setAnalyzing(false);
    setAiRed(false);
    setAiBlack(false);
    setEngineLines([]);
    setShowAnalysisCard(false);
    onTreeChange(createRootTree(START_FEN));
    onMetaChange({
      id: `local_${Date.now().toString(36)}`,
      title: '未命名棋谱',
      red: '红方',
      black: '黑方',
      event: '本地对局',
      date: new Date().toISOString().slice(0, 10),
      result: '*',
      source: 'local',
      updatedAt: Date.now(),
      folderId: 'uncategorized',
    });
    onToast('已新建空白对局');
  }, [onTreeChange, onMetaChange, onToast]);

  // Keyboard shortcuts
  useEffect(() => {
    if (!settings.enableShortcuts) return;
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.ctrlKey || e.metaKey) {
        if (e.key.toLowerCase() === 's') {
          e.preventDefault();
          setShowSave(true);
        }
        return;
      }
      const k = e.key.toLowerCase();
      if (e.key === 'ArrowLeft') goPrev();
      else if (e.key === 'ArrowRight') goNext();
      else if (e.key === 'ArrowUp') goFirst();
      else if (e.key === 'ArrowDown') goLast();
      else if (e.key === ' ') { e.preventDefault(); setAutoPlaying((v) => !v); }
      else if (e.key === '[') { const id = getPrevBranchNodeId(treeRef.current); if (id) onTreeChange({ ...treeRef.current, currentId: id }); }
      else if (e.key === ']') { const id = getNextBranchNodeId(treeRef.current); if (id) onTreeChange({ ...treeRef.current, currentId: id }); }
      else if (k === 'a') setAnalyzing((v) => !v);
      else if (k === 'r') setAiRed((v) => !v);
      else if (k === 'b') setAiBlack((v) => !v);
      else if (k === 'g') handleMoveNow();
      else if (k === 'x') handleVary();
      else if (k === 'n') handleNewGame();
      else if (k === 'i') setShowImport(true);
      else if (k === 'e') setEditMode(true);
      else if (k === 'f') setFlipped((v) => !v);
      else if (k === 'm') setMirrored((v) => !v);
      else if (k === '3') onUpdateSettings({ boardDimension: settings.boardDimension === '2d' ? '3d' : '2d' });
      else if (k === 'p') onUpdateSettings({ viewMode: settings.viewMode === 'standard' ? 'minimal' : 'standard' });
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [settings.enableShortcuts, settings.boardDimension, settings.viewMode, goPrev, goNext, goFirst, goLast, handleMoveNow, handleVary, handleNewGame, onTreeChange, onUpdateSettings]);

  // Run batch full-game analysis
  const runFullAnalysis = async (tier: 'fast' | 'standard' | 'thorough', skipAnalyzed: boolean) => {
    const prevAnalyzing = analyzing;
    setAnalyzing(false);
    engineClient.stop();
    cancelBatchRef.current = false;

    const line = getMainline(treeRef.current);
    const timeMs = tier === 'fast' ? 350 : tier === 'standard' ? 750 : 1400;
    const [tInacc, tMist, tBlund] = settings.gradingThresholds;
    setAnalysisProg({ running: true, current: 0, total: line.length });

    let nextTree = { ...treeRef.current };
    for (let i = 0; i < line.length; i++) {
      if (cancelBatchRef.current) break;
      const node = line[i];
      if (skipAnalyzed && node.analysis && i > 0) {
        setAnalysisProg({ running: true, current: i + 1, total: line.length });
        continue;
      }
      const res = await engineClient.evaluateOnce({
        fen: node.fen,
        multiPv: 2,
        threads: settings.threads,
        hashMb: settings.hashMb,
        rulePreset: settings.rulePreset,
        moveTimeMs: timeMs,
      });
      const top = res.lines[0];
      if (top) {
        let lossPct = 0;
        let mark: MoveMark = 'good';
        if (i > 0) {
          const prevNode = nextTree.nodes[line[i - 1].id];
          if (prevNode?.analysis) {
            const before = cpToScoreRate(prevNode.analysis.score, prevNode.analysis.scoreType);
            const after = cpToScoreRate(top.score, top.scoreType);
            lossPct = Math.max(0, node.sideJustMoved === 'w' ? before - after : after - before);
            if (node.isBook) mark = 'book';
            else if (lossPct >= tBlund) mark = 'blunder';
            else if (lossPct >= tMist) mark = 'mistake';
            else if (lossPct >= tInacc) mark = 'inaccuracy';
            else if (node.uci === prevNode.analysis.bestMove && lossPct < 0.5) mark = 'great';
          }
        }
        nextTree = updateNodeAnalysis(nextTree, node.id, {
          bestMove: top.pv[0],
          scoreType: top.scoreType,
          score: top.score,
          wdl: top.wdl,
          depth: top.depth,
          lossPct,
          mark,
          topLines: res.lines,
        });
        onTreeChange(nextTree);
      }
      setAnalysisProg({ running: true, current: i + 1, total: line.length });
    }

    setAnalysisProg(null);
    setShowAnalysisModal(false);
    setShowAnalysisCard(true);
    onGameAnalyzed();
    onToast('全盘分析完成！');
    if (prevAnalyzing) setAnalyzing(true);
  };

  // Board arrows (best move blue + opponent expected coral pink + user drawn arrows)
  const boardArrows = useMemo<BoardArrow[]>(() => {
    const out: BoardArrow[] = [];
    if (settings.showBestArrows && engineLines[0]?.pv[0]) {
      const m0 = parseUci(engineLines[0].pv[0]);
      if (m0) out.push({ from: m0.from, to: m0.to, color: '#1677ff', opacity: 0.86 });
      if (engineLines[0].pv[1]) {
        const m1 = parseUci(engineLines[0].pv[1]);
        if (m1) out.push({ from: m1.from, to: m1.to, color: '#e05263', opacity: 0.8 });
      }
    }
    if (settings.showVarArrows && curNode.childrenIds.length > 1) {
      curNode.childrenIds.slice(0, 3).forEach((cid, i) => {
        const ch = tree.nodes[cid];
        const m = ch && parseUci(ch.uci);
        if (m) out.push({ from: m.from, to: m.to, color: i === 0 ? '#16a34a' : '#f59e0b', opacity: 0.65 });
      });
    }
    if (settings.showDrawnArrows || drawnArrows.length > 0) {
      out.push(...drawnArrows);
    }
    return out;
  }, [engineLines, settings.showBestArrows, settings.showVarArrows, settings.showDrawnArrows, curNode, tree.nodes, drawnArrows]);

  const handleSquareClick = (pos: Pos) => {
    const clickedPiece = parsedBoard.grid[pos.r][pos.c];
    if (selectedSq) {
      if (selectedSq.r === pos.r && selectedSq.c === pos.c) {
        setSelectedSq(null);
        return;
      }
      if (clickedPiece && clickedPiece.side === parsedBoard.side) {
        setSelectedSq(pos);
        if (settings.moveSound) playSound('select');
        return;
      }
      makeMove(uciFromMove(selectedSq, pos));
      return;
    }
    if (clickedPiece && clickedPiece.side === parsedBoard.side) {
      setSelectedSq(pos);
      if (settings.moveSound) playSound('select');
    }
  };

  const handleImportParsed = (parsed: ParsedGameResult) => {
    setAnalyzing(false);
    engineClient.stop();
    const nextTree = parsed.tree || buildTreeFromMoves(parsed.fen, parsed.moves, parsed.comments);
    onTreeChange(nextTree);
    onMetaChange({
      id: `imp_${Date.now().toString(36)}`,
      title: parsed.title || '导入棋谱',
      red: parsed.red || '红方',
      black: parsed.black || '黑方',
      event: parsed.event || '导入',
      date: parsed.date || new Date().toISOString().slice(0, 10),
      result: parsed.result || '*',
      source: 'import',
      updatedAt: Date.now(),
      folderId: 'uncategorized',
      movesCount: parsed.moves.length,
    });
  };

  // Drag resize splitters
  const startResize = (which: 'left' | 'right', startX: number) => {
    const orig = which === 'left' ? leftW : rightW;
    const onMove = (e: MouseEvent) => {
      const dx = e.clientX - startX;
      if (which === 'left') setLeftW(Math.max(200, Math.min(440, orig + dx)));
      else setRightW(Math.max(210, Math.min(460, orig - dx)));
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const currentScore = curNode.analysis?.score ?? engineLines[0]?.score ?? 0;
  const currentScoreType = curNode.analysis?.scoreType ?? engineLines[0]?.scoreType ?? 'cp';

  if (editMode) {
    return (
      <EditBoardMode
        initialFen={curNode.fen}
        settings={settings}
        onCancel={() => setEditMode(false)}
        onDone={(fen) => {
          setEditMode(false);
          setEngineLines([]);
          onTreeChange(createRootTree(fen));
          onToast('已应用编辑后的局面');
        }}
        onToast={onToast}
      />
    );
  }

  const isMinimal = settings.viewMode === 'minimal';
  const bgCls = isMinimal ? (settings.bgMinimal !== 'none' ? `bg-${settings.bgMinimal}` : '') : settings.bgAnalysis !== 'none' ? `bg-${settings.bgAnalysis}` : '';

  const leftColContent = (
    <div className="ws-col" style={{ width: leftW }}>
      {settings.layout.moveList.visible && (
        <MoveListPanel
          tree={tree}
          settings={settings}
          hasAnalysisResult={hasAnalysisResult}
          onSelectNode={(id) => onTreeChange({ ...tree, currentId: id })}
          onOpenGameAnalysis={() => {
            if (hasAnalysisResult) setShowAnalysisCard(true);
            else setShowAnalysisModal(true);
          }}
        />
      )}
      {settings.layout.moveDetail.visible && (
        <>
          <div className="splitter-h" />
          {showAnalysisCard ? (
            <GameAnalysisCard
              tree={tree}
              settings={settings}
              onUpdateSettings={onUpdateSettings}
              onSelectNode={(id) => onTreeChange({ ...tree, currentId: id })}
              onClear={() => {
                onTreeChange(clearAllAnalysis(tree));
                setShowAnalysisCard(false);
                onToast('已清除全盘分析结果');
              }}
              onReAnalyze={() => setShowAnalysisModal(true)}
              onClose={() => setShowAnalysisCard(false)}
            />
          ) : (
            <MoveDetailPanel
              tree={tree}
              settings={settings}
              onUpdateSettings={onUpdateSettings}
              onStepPrev={goPrev}
              onStepNext={goNext}
              onSelectNode={(id) => onTreeChange({ ...tree, currentId: id })}
              onUpdateComment={(id, comment) => onTreeChange(updateNodeComment(tree, id, comment))}
              onDeleteNode={(id) => onTreeChange(deleteNodeSubtree(tree, id))}
              onReorderChild={(pid, cid, dir) => onTreeChange(reorderChild(tree, pid, cid, dir))}
              onSaveMistake={() => {
                const parent = curNode.parentId ? tree.nodes[curNode.parentId] : null;
                if (!parent) return;
                onSaveMistake({
                  title: `${meta.title || '对局'} · ${curNode.zh}`,
                  fen: parent.fen,
                  bestUci: parent.analysis?.bestMove || curNode.uci,
                  bestZh: parent.analysis?.bestMove ? uciToZh(parent.fen, parent.analysis.bestMove) : curNode.zh,
                  playedUci: curNode.uci,
                  playedZh: curNode.zh,
                  note: curNode.comment || '',
                  source: 'analysis',
                });
                onToast('已保存到错题本！');
              }}
              onThoroughAnalyze={async () => {
                onToast('正在彻底分析当前局面候选着法…');
                const res = await engineClient.evaluateOnce({
                  fen: curNode.fen,
                  multiPv: settings.thoroughMaxMoves,
                  threads: settings.threads,
                  hashMb: settings.hashMb,
                  rulePreset: settings.rulePreset,
                  moveTimeMs: settings.thoroughTimeSec * 1000,
                });
                setEngineLines(res.lines);
                onToast(`彻底分析完成，共返回 ${res.lines.length} 条主变`);
              }}
              onOpenThoroughCfg={() => setShowThoroughCfg(true)}
            />
          )}
        </>
      )}
      {settings.layout.evalGraph.visible && (
        <>
          <div className="splitter-h" />
          <div style={{ height: 122, flexShrink: 0, background: 'var(--bg-panel)' }}>
            <EvalGraph
              line={activeLine}
              currentId={tree.currentId}
              onSelectNode={(id) => onTreeChange({ ...tree, currentId: id })}
              lang={lang}
            />
          </div>
        </>
      )}
    </div>
  );

  const rightColContent = (
    <div className="ws-col" style={{ width: rightW }}>
      {settings.layout.engine.visible && (
        <EnginePanel
          lines={engineLines}
          fen={curNode.fen}
          analyzing={analyzing}
          engineState={engineState}
          settings={settings}
          onUpdateSettings={onUpdateSettings}
          onToggleAnalyze={() => setAnalyzing((v) => !v)}
          onPlayPvMove={(uci) => makeMove(uci)}
        />
      )}
      {settings.layout.cloud.visible && (
        <>
          <div className="splitter-h" />
          <CloudMasterPanel
            fen={curNode.fen}
            allGames={allGames}
            settings={settings}
            onUpdateSettings={onUpdateSettings}
            onPlayMove={(uci) => makeMove(uci)}
            onOpenAllGames={() => onOpenLibrary()}
          />
        </>
      )}
    </div>
  );

  return (
    <div className="main-stage">
      {/* Top Horizontal Toolbar */}
      <header className="top-toolbar">
        <button className="mobile-menu-btn" onClick={onOpenMobileMenu} aria-label="菜单">
          <Menu size={20} />
        </button>
        <button
          className={`tb-btn ${isMinimal ? 'active' : ''}`}
          onClick={() => onUpdateSettings({ viewMode: isMinimal ? 'standard' : 'minimal' })}
          title="极简模式 (P)：只显示棋盘和分析着法"
          aria-label="极简模式"
        >
          {isMinimal ? <Minimize2 size={16} /> : <Maximize2 size={16} />} <span>极简</span>
        </button>
        <button className="tb-btn" onClick={handleNewGame} title="新局 (N)">
          <FilePlus2 size={16} /> <span>{t(lang, 'tbNew')}</span>
        </button>
        <button className={`tb-btn ${aiRed ? 'active-red' : ''}`} onClick={() => setAiRed((v) => !v)} title="引擎执红 (R)">
          <Monitor size={16} color={aiRed ? 'var(--red)' : 'currentColor'} /> <span>{t(lang, 'tbAiRed')}</span>
        </button>
        <button className={`tb-btn ${aiBlack ? 'active' : ''}`} onClick={() => setAiBlack((v) => !v)} title="引擎执黑 (B)">
          <Monitor size={16} /> <span>{t(lang, 'tbAiBlack')}</span>
        </button>
        <button className={`tb-btn ${analyzing ? 'active' : ''}`} onClick={() => setAnalyzing((v) => !v)} title="分析模式 (A)">
          <Search size={16} /> <span>{t(lang, 'tbAnalyze')}</span>
        </button>
        <button className="tb-btn" onClick={handleMoveNow} title="立即出着 (G)">
          <Zap size={16} /> <span>{t(lang, 'tbMoveNow')}</span>
        </button>
        <button className="tb-btn" onClick={handleVary} title="换着 (X)">
          <Ban size={16} /> <span>{t(lang, 'tbVary')}</span>
        </button>
        <button
          className="tb-btn"
          onClick={() => (settings.tapFlipAction === 'mirror' ? setMirrored((v) => !v) : setFlipped((v) => !v))}
          onContextMenu={(e) => {
            e.preventDefault();
            setMirrored((v) => !v);
            onToast('已镜像棋盘');
          }}
          title="翻转 (F) / 右键镜像 (M)"
        >
          <FlipVertical2 size={16} /> <span>{t(lang, 'tbFlip')}</span>
        </button>
        <button className="tb-btn" onClick={() => setShowImport(true)} title="导入 (I)">
          <ClipboardList size={16} /> <span>{t(lang, 'tbImport')}</span>
        </button>
        <button className="tb-btn" onClick={() => setShowSave(true)} title="保存 / 分享 (Ctrl+S)">
          <Save size={16} /> <span>{t(lang, 'tbSave')}</span> <ChevronDown size={12} opacity={0.6} />
        </button>
        <button className="tb-btn" onClick={() => setEditMode(true)} title="编辑 (E)">
          <Pencil size={16} /> <span>{t(lang, 'tbEdit')}</span>
        </button>
        <button
          className="tb-btn"
          onClick={(e) => setLayoutAnchor(e.currentTarget.getBoundingClientRect())}
          title="布局"
        >
          <LayoutPanelTop size={16} /> <span>{t(lang, 'tbLayout')}</span> <ChevronDown size={12} opacity={0.6} />
        </button>
      </header>

      {/* Main Workspace */}
      <div className={`workspace ${bgCls}`}>
        {!isMinimal && settings.layout.boardPos !== 'left' && (
          <>
            {leftColContent}
            <div className="splitter-v" onMouseDown={(e) => startResize('left', e.clientX)} />
          </>
        )}

        {/* Center Board Column */}
        <div className="ws-col-center" ref={centerRef}>
          <div className="board-stage">
            {settings.showEvalBar && (
              <EvalBar
                score={currentScore}
                scoreType={currentScoreType}
                heightPx={Math.round(boardSize * 1.11)}
                style3d={settings.evalBarStyle === '3d'}
                flipped={flipped}
              />
            )}
            <Board
              grid={parsedBoard.grid}
              sideToMove={parsedBoard.side}
              settings={settings}
              flipped={flipped}
              mirrored={mirrored}
              sizePx={boardSize}
              selected={selectedSq}
              legalMoves={legalMoves}
              lastMove={lastMove}
              arrows={boardArrows}
              badgePos={lastMove?.to || null}
              showBookBadge={Boolean(curNode.isBook)}
              badgeText={
                !curNode.isBook && settings.showMoveMarks && curNode.analysis?.mark && curNode.analysis.mark !== 'good'
                  ? curNode.analysis.mark === 'blunder'
                    ? '??'
                    : curNode.analysis.mark === 'mistake'
                    ? '?'
                    : curNode.analysis.mark === 'inaccuracy'
                    ? '?!'
                    : curNode.analysis.mark === 'great'
                    ? '!'
                    : undefined
                  : undefined
              }
              badgeColor={
                curNode.isBook
                  ? '#8c6239'
                  : curNode.analysis?.mark === 'blunder'
                  ? '#dc2626'
                  : curNode.analysis?.mark === 'mistake'
                  ? '#ea580c'
                  : curNode.analysis?.mark === 'inaccuracy'
                  ? '#d97706'
                  : '#2563eb'
              }
              onSquareClick={handleSquareClick}
              onMoveDrop={(from, to) => makeMove(uciFromMove(from, to))}
              onRightClickArrow={(from, to) => {
                setDrawnArrows((prev) => [...prev, { from, to, color: '#16a34a', opacity: 0.78 }]);
              }}
              onContextMenu={(e) => setCtxMenu({ x: e.clientX, y: e.clientY })}
            />
          </div>

          <div className="playback-bar">
            <button className="pb-btn" onClick={goFirst} disabled={tree.currentId === tree.rootId} title="开局 (↑)">
              <ChevronsLeft size={18} />
            </button>
            <button className="pb-btn" onClick={goPrev} disabled={!curNode.parentId} title="上一步 (←)">
              <ChevronLeft size={18} />
            </button>
            <button className="pb-btn" onClick={() => setAutoPlaying((v) => !v)} title="自动播放 (Space)">
              {autoPlaying ? <Pause size={17} fill="currentColor" /> : <Play size={17} fill="currentColor" />}
            </button>
            <button className="pb-btn" onClick={goNext} disabled={!curNode.childrenIds.length} title="下一步 (→)">
              <ChevronRight size={18} />
            </button>
            <button className="pb-btn" onClick={goLast} disabled={!curNode.childrenIds.length} title="终局 (↓)">
              <ChevronsRight size={18} />
            </button>
          </div>
          <div className="footer-bar">
            x象棋 · {engineState.engineName}
          </div>
        </div>

        {!isMinimal && settings.layout.boardPos !== 'right' && (
          <>
            <div className="splitter-v" onMouseDown={(e) => startResize('right', e.clientX)} />
            {rightColContent}
          </>
        )}

        {isMinimal && (
          <div className="minimal-engine-pane">
            <div className="minimal-engine-bar">
              <button
                className={`btn btn-sm ${analyzing ? 'btn-primary' : 'btn-outline-accent'}`}
                onClick={() => setAnalyzing((v) => !v)}
              >
                <Search size={13} /> {analyzing ? '停止分析' : '开始分析'}
              </button>
              <button
                className="btn btn-sm"
                onClick={() => onUpdateSettings({ viewMode: 'standard' })}
                title="退出极简模式 (P)"
              >
                <Minimize2 size={13} /> 退出极简
              </button>
            </div>
            <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', overflow: 'auto' }}>
              <EnginePanel
                lines={engineLines}
                fen={curNode.fen}
                analyzing={analyzing}
                engineState={engineState}
                settings={settings}
                onUpdateSettings={onUpdateSettings}
                onToggleAnalyze={() => setAnalyzing((v) => !v)}
                onPlayPvMove={(uci) => makeMove(uci)}
              />
            </div>
          </div>
        )}

        {/* Mobile Tabs Area (hidden in minimal mode) */}
        {!isMinimal && (
          <div className="mobile-tabs-area">
            <div className="mobile-tab-bar" style={{ display: 'flex', borderBottom: '1px solid var(--border)', padding: '4px 8px', gap: 6 }}>
              {([
                ['engine', '引擎'],
                ['moves', '着法'],
                ['detail', '本步'],
                ['eval', '局势'],
              ] as const).map(([k, l]) => (
                <button
                  key={k}
                  className={`btn btn-sm ${mobileTab === k ? 'btn-primary' : ''}`}
                  style={{ flex: 1 }}
                  onClick={() => setMobileTab(k)}
                >
                  {l}
                </button>
              ))}
            </div>
            <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', overflow: 'auto' }}>
              {mobileTab === 'engine' && (
                <EnginePanel
                  lines={engineLines}
                  fen={curNode.fen}
                  analyzing={analyzing}
                  engineState={engineState}
                  settings={settings}
                  onUpdateSettings={onUpdateSettings}
                  onToggleAnalyze={() => setAnalyzing((v) => !v)}
                  onPlayPvMove={(uci) => makeMove(uci)}
                />
              )}
              {mobileTab === 'moves' && (
                <MoveListPanel
                  tree={tree}
                  settings={settings}
                  hasAnalysisResult={hasAnalysisResult}
                  onSelectNode={(id) => onTreeChange({ ...tree, currentId: id })}
                  onOpenGameAnalysis={() => setShowAnalysisModal(true)}
                />
              )}
              {mobileTab === 'detail' && (
                <MoveDetailPanel
                  tree={tree}
                  settings={settings}
                  onUpdateSettings={onUpdateSettings}
                  onStepPrev={goPrev}
                  onStepNext={goNext}
                  onSelectNode={(id) => onTreeChange({ ...tree, currentId: id })}
                  onUpdateComment={(id, comment) => onTreeChange(updateNodeComment(tree, id, comment))}
                  onDeleteNode={(id) => onTreeChange(deleteNodeSubtree(tree, id))}
                  onReorderChild={(pid, cid, dir) => onTreeChange(reorderChild(tree, pid, cid, dir))}
                  onSaveMistake={() => onToast('已保存到错题本')}
                  onThoroughAnalyze={handleMoveNow}
                  onOpenThoroughCfg={() => setShowThoroughCfg(true)}
                />
              )}
              {mobileTab === 'eval' && (
                <EvalGraph line={activeLine} currentId={tree.currentId} onSelectNode={(id) => onTreeChange({ ...tree, currentId: id })} lang={lang} />
              )}
            </div>
          </div>
        )}
      </div>

      {/* Board Right-Click Context Menu (all 10 actions!) */}
      {ctxMenu && (
        <>
          <div style={{ position: 'fixed', inset: 0, zIndex: 210 }} onClick={() => setCtxMenu(null)} />
          <div
            className="context-menu"
            style={{
              left: Math.min(window.innerWidth - 205, ctxMenu.x),
              top: Math.min(window.innerHeight - 340, ctxMenu.y),
            }}
          >
            <button className="ctx-item" onClick={() => { navigator.clipboard?.writeText(curNode.fen); onToast('已复制当前局面 FEN'); setCtxMenu(null); }}>复制局面 (FEN)</button>
            <button className="ctx-item" onClick={async () => {
              try {
                const clip = await navigator.clipboard.readText();
                if (clip) { const p = parseFen(clip); onTreeChange(createRootTree(clip)); onToast(`已粘贴局面 (${p.side === 'w' ? '红' : '黑'}走)`); }
              } catch { onToast('请使用导入弹窗粘贴'); }
              setCtxMenu(null);
            }}>从剪贴板粘贴</button>
            <button className="ctx-item" onClick={() => { onOpenLibrary(curNode.fen); setCtxMenu(null); }}>搜索此局面棋谱</button>
            <button className="ctx-item" onClick={() => { onPlayFromHere(curNode.fen); setCtxMenu(null); }}>从此局面人机对弈</button>
            <div className="ctx-sep" />
            <button className="ctx-item" onClick={() => {
              onSaveGame({ meta: { ...meta, updatedAt: Date.now() }, initialFen: tree.nodes[tree.rootId].fen, movesUci: getMainline(tree).slice(1).map((n) => n.uci), tree });
              onToast('已保存到我的棋谱'); setCtxMenu(null);
            }}>保存到我的棋谱</button>
            <button className="ctx-item" onClick={() => {
              onSavePuzzle(curNode.fen, meta.title || '收藏局面', engineLines[0]?.pv[0] || '');
              onToast('已保存到题库 / 背谱'); setCtxMenu(null);
            }}>保存到题库 / 背谱</button>
            <button className="ctx-item" onClick={() => { setShowImport(true); setCtxMenu(null); }}>导入棋谱…</button>
            <button className="ctx-item" onClick={() => { setShowSave(true); setCtxMenu(null); }}>保存 / 分享…</button>
            <div className="ctx-sep" />
            <button className="ctx-item" onClick={() => { onToggleBookmark(); onToast('已切换书签状态'); setCtxMenu(null); }}>添加 / 取消书签</button>
            <button className="ctx-item" onClick={() => { handleNewGame(); setCtxMenu(null); }}>关闭当前棋谱</button>
          </div>
        </>
      )}

      {/* Modals & Popovers */}
      {showImport && (
        <ImportModal
          onClose={() => setShowImport(false)}
          onImport={handleImportParsed}
          onBatchImport={(items) => {
            onBatchSaveGames(
              items.map((parsed, i) => ({
                meta: {
                  id: `batch_${Date.now().toString(36)}_${i}`,
                  title: parsed.title || `批量导入 #${i + 1}`,
                  red: parsed.red || '红方',
                  black: parsed.black || '黑方',
                  event: parsed.event || '批量导入',
                  date: parsed.date || new Date().toISOString().slice(0, 10),
                  result: parsed.result || '*',
                  source: 'local',
                  folderId: 'uncategorized',
                  updatedAt: Date.now(),
                  movesCount: parsed.moves.length,
                },
                initialFen: parsed.fen,
                movesUci: parsed.moves,
              }))
            );
          }}
          onToast={onToast}
        />
      )}

      {showSave && (
        <SaveShareModal
          tree={tree}
          meta={meta}
          flipped={flipped}
          onClose={() => setShowSave(false)}
          onSaveToMyGames={(title, red, black, event) => {
            const nextMeta: GameMeta = { ...meta, title, red, black, event, updatedAt: Date.now(), source: 'local', folderId: meta.folderId || 'uncategorized' };
            onMetaChange(nextMeta);
            onSaveGame({ meta: nextMeta, initialFen: tree.nodes[tree.rootId].fen, movesUci: getMainline(tree).slice(1).map((n) => n.uci), tree });
            onToast('已保存到「棋谱库 → 我的」');
          }}
          onSaveToPuzzles={() => {
            onSavePuzzle(curNode.fen, meta.title || '自定义局面', engineLines[0]?.pv[0] || '');
            onToast('已保存到「题库 → 我的题集」');
          }}
          onToast={onToast}
        />
      )}

      {layoutAnchor && (
        <LayoutPopover settings={settings} anchor={layoutAnchor} onUpdate={onUpdateSettings} onClose={() => setLayoutAnchor(null)} />
      )}

      {showAnalysisModal && (
        <GameAnalysisModal
          settings={settings}
          progress={analysisProg}
          onStart={runFullAnalysis}
          onCancelRun={() => { cancelBatchRef.current = true; }}
          onClose={() => setShowAnalysisModal(false)}
        />
      )}

      {showThoroughCfg && (
        <ThoroughConfigModal settings={settings} onUpdate={onUpdateSettings} onClose={() => setShowThoroughCfg(false)} />
      )}
    </div>
  );
};
