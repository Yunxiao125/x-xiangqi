import type { BoardGrid, EngineLine, Move, PieceType, Side } from '../types/xiangqi';
import {
  applyMove,
  cloneGrid,
  cpToWdl,
  emptyGrid,
  findKing,
  generateLegalMoves,
  inPalace,
  kingsFacing,
  moveToZh,
  oppSide,
  PIECE_CHAR_ZH,
  uciFromMove,
} from './board';

export type JieqiPool = Record<Side, Record<PieceType, number>>;

export interface JieqiCapturedEntry {
  side: Side; // owner of the captured piece
  type: PieceType;
  wasHidden: boolean;
}

export interface JieqiGameNode {
  id: string;
  parentId: string | null;
  childrenIds: string[];
  uci: string;
  grid: BoardGrid;
  side: Side;
  pool: JieqiPool;
  capturedByRed: JieqiCapturedEntry[];
  capturedByBlack: JieqiCapturedEntry[];
  zh: string;
  revealedType?: PieceType;
  lastMove: { from: { r: number; c: number }; to: { r: number; c: number } } | null;
  score: number;
  note: string;
}

export function createInitialJieqiPool(): JieqiPool {
  return {
    w: { k: 0, r: 2, n: 2, b: 2, a: 2, c: 2, p: 5 },
    b: { k: 0, r: 2, n: 2, b: 2, a: 2, c: 2, p: 5 },
  };
}

export function cloneJieqiPool(pool: JieqiPool): JieqiPool {
  return { w: { ...pool.w }, b: { ...pool.b } };
}

export function createInitialJieqiGrid(): BoardGrid {
  const g = emptyGrid();
  const backRow: PieceType[] = ['r', 'n', 'b', 'a', 'k', 'a', 'b', 'n', 'r'];
  for (let c = 0; c < 9; c++) {
    const t = backRow[c];
    g[0][c] = t === 'k'
      ? { side: 'b', type: 'k', hidden: false, slotType: 'k' }
      : { side: 'b', type: t, hidden: true, slotType: t };
    g[9][c] = t === 'k'
      ? { side: 'w', type: 'k', hidden: false, slotType: 'k' }
      : { side: 'w', type: t, hidden: true, slotType: t };
  }
  g[2][1] = { side: 'b', type: 'c', hidden: true, slotType: 'c' };
  g[2][7] = { side: 'b', type: 'c', hidden: true, slotType: 'c' };
  g[7][1] = { side: 'w', type: 'c', hidden: true, slotType: 'c' };
  g[7][7] = { side: 'w', type: 'c', hidden: true, slotType: 'c' };
  for (const c of [0, 2, 4, 6, 8]) {
    g[3][c] = { side: 'b', type: 'p', hidden: true, slotType: 'p' };
    g[6][c] = { side: 'w', type: 'p', hidden: true, slotType: 'p' };
  }
  return g;
}

export function createRootJieqiNode(grid?: BoardGrid, pool?: JieqiPool, side: Side = 'w'): JieqiGameNode {
  return {
    id: `jq_root_${Date.now().toString(36)}`,
    parentId: null,
    childrenIds: [],
    uci: '',
    grid: grid ? cloneGrid(grid) : createInitialJieqiGrid(),
    side,
    pool: pool ? cloneJieqiPool(pool) : createInitialJieqiPool(),
    capturedByRed: [],
    capturedByBlack: [],
    zh: '开始',
    lastMove: null,
    score: 0,
    note: '',
  };
}

export function drawRandomFromPool(pool: JieqiPool, side: Side): PieceType {
  const counts = pool[side];
  const bag: PieceType[] = [];
  (['r', 'n', 'c', 'b', 'a', 'p'] as PieceType[]).forEach((t) => {
    for (let i = 0; i < (counts[t] || 0); i++) bag.push(t);
  });
  if (bag.length === 0) return 'p';
  return bag[Math.floor(Math.random() * bag.length)];
}

export function expectedHiddenValue(pool: JieqiPool, side: Side): number {
  const valMap: Record<PieceType, number> = { k: 10000, r: 900, c: 450, n: 400, b: 240, a: 230, p: 110 };
  let total = 0;
  let count = 0;
  (['r', 'n', 'c', 'b', 'a', 'p'] as PieceType[]).forEach((t) => {
    const c = pool[side][t] || 0;
    total += c * valMap[t];
    count += c;
  });
  return count > 0 ? total / count : 110;
}

export function countHiddenOnBoard(grid: BoardGrid, side: Side): number {
  let n = 0;
  for (let r = 0; r < 10; r++) {
    for (let c = 0; c < 9; c++) {
      const p = grid[r][c];
      if (p && p.side === side && p.hidden) n++;
    }
  }
  return n;
}

export function validateJieqiSetup(
  grid: BoardGrid,
  pool: JieqiPool,
  side: Side
): { ok: boolean; error?: string; warning?: string } {
  const wk = findKing(grid, 'w');
  const bk = findKing(grid, 'b');
  if (!wk) return { ok: false, error: '棋盘上缺少红方【帅】' };
  if (!bk) return { ok: false, error: '棋盘上缺少黑方【将】' };
  if (!inPalace(wk.r, wk.c, 'w')) return { ok: false, error: '红方【帅】必须在九宫内' };
  if (!inPalace(bk.r, bk.c, 'b')) return { ok: false, error: '黑方【将】必须在九宫内' };
  if (kingsFacing(grid)) return { ok: false, error: '红黑双方将帅不能照面' };
  void side;
  const hw = countHiddenOnBoard(grid, 'w');
  const hb = countHiddenOnBoard(grid, 'b');
  const pw = totalRemainingInPool(pool, 'w');
  const pb = totalRemainingInPool(pool, 'b');
  if (hw !== pw || hb !== pb) {
    return {
      ok: true,
      warning: `提示：盘上暗子与池中数量不一致（红 ${hw}/${pw}，黑 ${hb}/${pb}）`,
    };
  }
  return { ok: true };
}

function evalJieqiGrid(grid: BoardGrid, pool: JieqiPool): number {
  const valMap: Record<PieceType, number> = { k: 10000, r: 900, c: 450, n: 400, b: 240, a: 230, p: 110 };
  const expW = expectedHiddenValue(pool, 'w');
  const expB = expectedHiddenValue(pool, 'b');
  let score = 0;
  for (let r = 0; r < 10; r++) {
    for (let c = 0; c < 9; c++) {
      const p = grid[r][c];
      if (!p) continue;
      let v = p.hidden ? (p.side === 'w' ? expW : expB) : valMap[p.type];
      if (!p.hidden && p.type === 'p') {
        const crossed = p.side === 'w' ? r <= 4 : r >= 5;
        if (crossed) v += 95;
      }
      if (!p.hidden && p.type !== 'k') v += 20;
      if (p.hidden && p.slotType === 'r') v += 22;
      if (p.hidden && p.slotType === 'c') v += 16;
      if (p.hidden && p.slotType === 'p') v += 12;
      // Positional advancement bonus
      const adv = p.side === 'w' ? 9 - r : r;
      if (!p.hidden && (p.type === 'r' || p.type === 'n')) v += adv * 4;
      score += p.side === 'w' ? v : -v;
    }
  }
  return score;
}

/** Analyze a Jieqi position returning MultiPV lines with belief-state expected-value minimax + 2-ply PV */
export function analyzeJieqiPosition(
  grid: BoardGrid,
  side: Side,
  pool: JieqiPool,
  multiPv = 5,
  depthHint = 2
): EngineLine[] {
  const start = Date.now();
  const legal = generateLegalMoves(grid, side, true);
  if (!legal.length) return [];

  let nodes = 0;
  const search = (
    g: BoardGrid,
    s: Side,
    depth: number,
    alpha: number,
    beta: number
  ): { score: number; pv: string[]; pvZh: string[] } => {
    nodes++;
    if (depth === 0) {
      const e = evalJieqiGrid(g, pool);
      return { score: s === 'w' ? e : -e, pv: [], pvZh: [] };
    }
    const ms = generateLegalMoves(g, s, true);
    if (!ms.length) return { score: -9900, pv: [], pvZh: [] };
    ms.sort((a, b) => (b.captured ? 100 : 0) - (a.captured ? 100 : 0));
    let best = -Infinity;
    let bestPv: string[] = [];
    let bestZh: string[] = [];
    for (const m of ms.slice(0, 36)) {
      const next = applyMove(g, m);
      const sub = search(next, oppSide(s), depth - 1, -beta, -alpha);
      const val = -sub.score;
      if (val > best) {
        best = val;
        bestPv = [uciFromMove(m.from, m.to), ...sub.pv];
        bestZh = [moveToZh(g, m), ...sub.pvZh];
      }
      if (val > alpha) alpha = val;
      if (alpha >= beta) break;
    }
    return { score: best, pv: bestPv, pvZh: bestZh };
  };

  const d = Math.max(1, Math.min(2, depthHint));
  const scored = legal.map((m) => {
    const p = grid[m.from.r][m.from.c]!;
    const next = applyMove(grid, m);
    const revealBonus = p.hidden ? 26 : 0;
    const sub = search(next, oppSide(side), d - 1, -12000, 12000);
    const raw = -sub.score + revealBonus;
    const scoreRed = side === 'w' ? raw : -raw;
    return {
      m,
      scoreRed,
      pv: [uciFromMove(m.from, m.to), ...sub.pv],
      pvZh: [moveToZh(grid, m), ...sub.pvZh],
    };
  });

  scored.sort((a, b) => (side === 'w' ? b.scoreRed - a.scoreRed : a.scoreRed - b.scoreRed));
  const elapsed = Math.max(1, Date.now() - start);
  const nps = Math.round((nodes / elapsed) * 1000);

  return scored.slice(0, Math.max(1, multiPv)).map((item, i) => ({
    multipv: i + 1,
    depth: d,
    scoreType: 'cp',
    score: Math.round(item.scoreRed),
    timeMs: elapsed,
    nodes,
    nps,
    wdl: cpToWdl(item.scoreRed, 'cp'),
    pv: item.pv,
    pvZh: item.pvZh,
  }));
}

export function applyJieqiMove(
  grid: BoardGrid,
  pool: JieqiPool,
  move: Move,
  revealMode: 'random' | 'manual',
  manualRevealType?: PieceType,
  prevCapturedByRed: JieqiCapturedEntry[] = [],
  prevCapturedByBlack: JieqiCapturedEntry[] = []
): {
  nextGrid: BoardGrid;
  nextPool: JieqiPool;
  revealed?: { r: number; c: number; type: PieceType };
  capturedHidden?: boolean;
  capturedEntry?: JieqiCapturedEntry;
  capturedByRed: JieqiCapturedEntry[];
  capturedByBlack: JieqiCapturedEntry[];
} {
  const nextGrid = cloneGrid(grid);
  const nextPool = cloneJieqiPool(pool);
  const capturedByRed = [...prevCapturedByRed];
  const capturedByBlack = [...prevCapturedByBlack];
  const moving = nextGrid[move.from.r][move.from.c];
  const captured = nextGrid[move.to.r][move.to.c];
  if (!moving) return { nextGrid, nextPool, capturedByRed, capturedByBlack };

  let revealed: { r: number; c: number; type: PieceType } | undefined;
  let capturedHidden = false;
  let capturedEntry: JieqiCapturedEntry | undefined;

  if (captured) {
    if (captured.hidden) {
      capturedHidden = true;
      const lostType = drawRandomFromPool(nextPool, captured.side);
      if (nextPool[captured.side][lostType] > 0) nextPool[captured.side][lostType]--;
      capturedEntry = { side: captured.side, type: lostType, wasHidden: true };
    } else {
      capturedEntry = { side: captured.side, type: captured.type, wasHidden: false };
    }
    if (moving.side === 'w') capturedByRed.push(capturedEntry);
    else capturedByBlack.push(capturedEntry);
  }

  let placed = { ...moving };
  if (moving.hidden) {
    const revType =
      revealMode === 'manual' && manualRevealType && nextPool[moving.side][manualRevealType] > 0
        ? manualRevealType
        : drawRandomFromPool(nextPool, moving.side);
    if (nextPool[moving.side][revType] > 0) nextPool[moving.side][revType]--;
    placed = { side: moving.side, type: revType, hidden: false, slotType: moving.slotType };
    revealed = { r: move.to.r, c: move.to.c, type: revType };
  }

  nextGrid[move.from.r][move.from.c] = null;
  nextGrid[move.to.r][move.to.c] = placed;
  return {
    nextGrid,
    nextPool,
    revealed,
    capturedHidden,
    capturedEntry,
    capturedByRed,
    capturedByBlack,
  };
}

export function totalRemainingInPool(pool: JieqiPool, side: Side): number {
  return (['r', 'n', 'c', 'b', 'a', 'p'] as PieceType[]).reduce((sum, t) => sum + (pool[side][t] || 0), 0);
}

/** Format Jieqi move text with revealed piece suffix matching xiangqiai.com (e.g. `兵三进一 兵`) */
export function formatJieqiMoveZh(grid: BoardGrid, move: Move, revealedType?: PieceType): string {
  const moving = grid[move.from.r][move.from.c];
  if (!moving) return uciFromMove(move.from, move.to);
  const base = moveToZh(grid, move);
  if (moving.hidden && revealedType) {
    return `${base} ${PIECE_CHAR_ZH[moving.side][revealedType]}`;
  }
  return base;
}

/** Serialize Jieqi game tree to JSON/XQG or Dongping text format */
export function serializeJieqiGame(
  nodes: Record<string, JieqiGameNode>,
  rootId: string,
  format: 'xqg' | 'pgn' | 'dongping' = 'xqg',
  title = '未命名揭棋谱'
): string {
  const line: JieqiGameNode[] = [];
  let cur: JieqiGameNode | undefined = nodes[rootId];
  while (cur) {
    line.push(cur);
    const nextId: string | undefined = cur.childrenIds[0];
    cur = nextId ? nodes[nextId] : undefined;
  }

  if (format === 'xqg') {
    return JSON.stringify({ format: 'JIEQI_XQG', version: 1, title, rootId, nodes }, null, 2);
  }

  if (format === 'dongping') {
    const moveStr = line
      .slice(1)
      .map((n) => {
        if (!n.lastMove) return '';
        return `${n.lastMove.from.c}${n.lastMove.from.r}${n.lastMove.to.c}${n.lastMove.to.r}${n.revealedType || ''}`;
      })
      .join('');
    return `[DhtmlXQ_title]${title}[/DhtmlXQ_title]\n[DhtmlXQ_game]Jieqi[/DhtmlXQ_game]\n[DhtmlXQ_movelist]${moveStr}[/DhtmlXQ_movelist]\n`;
  }

  // PGN text
  const parts: string[] = [
    `[Game "Chinese Chess Jieqi"]`,
    `[Title "${title}"]`,
    `[Date "${new Date().toISOString().slice(0, 10)}"]`,
    '',
  ];
  const moves: string[] = [];
  for (let i = 1; i < line.length; i++) {
    if (i % 2 === 1) moves.push(`${Math.ceil(i / 2)}.`);
    moves.push(line[i].zh);
    if (line[i].note) moves.push(`{${line[i].note}}`);
  }
  parts.push(moves.join(' '));
  return parts.join('\n');
}

/** Parse Jieqi JSON/XQG or pasted move list text back into a tree */
export function parseJieqiGame(raw: string): { rootId: string; nodes: Record<string, JieqiGameNode>; currentId: string } | null {
  const text = raw.trim();
  if (!text) return null;

  // JSON/XQG format
  if (text.startsWith('{')) {
    try {
      const data = JSON.parse(text);
      if (data.format === 'JIEQI_XQG' && data.rootId && data.nodes && data.nodes[data.rootId]) {
        return { rootId: data.rootId, nodes: data.nodes, currentId: data.rootId };
      }
    } catch {
      return null;
    }
  }

  // Dongping movelist
  const dm = text.match(/\[DhtmlXQ_movelist\]([a-i0-9a-z]+)\[\/DhtmlXQ_movelist\]/i);
  if (dm) {
    const seq = dm[1];
    const root = createRootJieqiNode();
    const nodes: Record<string, JieqiGameNode> = { [root.id]: root };
    let curId = root.id;
    let i = 0;
    while (i + 4 <= seq.length) {
      const fc = Number(seq[i]);
      const fr = Number(seq[i + 1]);
      const tc = Number(seq[i + 2]);
      const tr = Number(seq[i + 3]);
      i += 4;
      let rev: PieceType | undefined;
      if (i < seq.length && 'rnbacp'.includes(seq[i].toLowerCase())) {
        rev = seq[i].toLowerCase() as PieceType;
        i++;
      }
      if ([fc, fr, tc, tr].some((n) => Number.isNaN(n))) break;
      const prev = nodes[curId];
      const moving = prev.grid[fr]?.[fc];
      if (!moving) break;
      const mv: Move = { from: { r: fr, c: fc }, to: { r: tr, c: tc }, captured: prev.grid[tr][tc] };
      const res = applyJieqiMove(prev.grid, prev.pool, mv, rev ? 'manual' : 'random', rev, prev.capturedByRed, prev.capturedByBlack);
      const id = `jq_imp_${i}`;
      const node: JieqiGameNode = {
        id,
        parentId: prev.id,
        childrenIds: [],
        uci: uciFromMove(mv.from, mv.to),
        grid: res.nextGrid,
        side: oppSide(prev.side),
        pool: res.nextPool,
        capturedByRed: res.capturedByRed,
        capturedByBlack: res.capturedByBlack,
        zh: formatJieqiMoveZh(prev.grid, mv, res.revealed?.type),
        revealedType: res.revealed?.type,
        lastMove: { from: mv.from, to: mv.to },
        score: 0,
        note: '',
      };
      nodes[prev.id] = { ...prev, childrenIds: [id] };
      nodes[id] = node;
      curId = id;
    }
    return { rootId: root.id, nodes, currentId: curId };
  }

  return null;
}

const VALID_DARK_SLOTS: Record<Side, Set<string>> = {
  w: new Set([
    '9,0', '9,1', '9,2', '9,3', '9,5', '9,6', '9,7', '9,8',
    '7,1', '7,7',
    '6,0', '6,2', '6,4', '6,6', '6,8',
  ]),
  b: new Set([
    '0,0', '0,1', '0,2', '0,3', '0,5', '0,6', '0,7', '0,8',
    '2,1', '2,7',
    '3,0', '3,2', '3,4', '3,6', '3,8',
  ]),
};

/** Check whether a Jieqi position satisfies AB-JChess / Pikafish Jieqi FEN constraints */
export function canUseNativeJieqiFen(grid: BoardGrid, pool: JieqiPool): boolean {
  const wk = findKing(grid, 'w');
  const bk = findKing(grid, 'b');
  if (!wk || !bk || !inPalace(wk.r, wk.c, 'w') || !inPalace(bk.r, bk.c, 'b') || kingsFacing(grid)) {
    return false;
  }
  let hw = 0;
  let hb = 0;
  for (let r = 0; r < 10; r++) {
    for (let c = 0; c < 9; c++) {
      const p = grid[r][c];
      if (!p || !p.hidden) continue;
      if (p.type === 'k') return false;
      if (!VALID_DARK_SLOTS[p.side].has(`${r},${c}`)) return false;
      if (p.side === 'w') hw++;
      else hb++;
    }
  }
  if (totalRemainingInPool(pool, 'w') < hw) return false;
  if (totalRemainingInPool(pool, 'b') < hb) return false;
  return true;
}

/** Encode a Jieqi position into AB-JChess / Pikafish Jieqi FEN (5 fields) */
export function jieqiToFen(
  grid: BoardGrid,
  side: Side,
  pool: JieqiPool,
  halfmove = 0,
  fullmove = 1
): string {
  const rows: string[] = [];
  for (let r = 0; r < 10; r++) {
    let empty = 0;
    let row = '';
    for (let c = 0; c < 9; c++) {
      const p = grid[r][c];
      if (!p) {
        empty++;
      } else {
        if (empty > 0) {
          row += String(empty);
          empty = 0;
        }
        const ch = p.hidden ? 'x' : p.type;
        row += p.side === 'w' ? ch.toUpperCase() : ch.toLowerCase();
      }
    }
    if (empty > 0) row += String(empty);
    rows.push(row);
  }
  const order: PieceType[] = ['r', 'a', 'c', 'p', 'n', 'b'];
  let poolStr = '';
  for (const t of order) {
    const n = pool.w[t] || 0;
    if (n > 0) poolStr += `${t.toUpperCase()}${n}`;
  }
  for (const t of order) {
    const n = pool.b[t] || 0;
    if (n > 0) poolStr += `${t.toLowerCase()}${n}`;
  }
  if (!poolStr) poolStr = '-';
  return `${rows.join('/')} ${side} ${poolStr} ${Math.max(0, halfmove)} ${Math.max(1, fullmove)}`;
}

/** Convert a PV of UCI moves into readable Chinese notation for the Jieqi engine panel */
export function formatJieqiPvZh(grid: BoardGrid, _side: Side, pv: string[]): string[] {
  const out: string[] = [];
  let simGrid = cloneGrid(grid);
  for (let i = 0; i < Math.min(pv.length, 8); i++) {
    const uci = pv[i];
    if (!/^[a-i][0-9][a-i][0-9]/i.test(uci)) break;
    const fc = uci.charCodeAt(0) - 97;
    const fr = 9 - Number(uci[1]);
    const tc = uci.charCodeAt(2) - 97;
    const tr = 9 - Number(uci[3]);
    if ([fc, fr, tc, tr].some((v) => Number.isNaN(v) || v < 0 || v > 9)) break;
    const moving = simGrid[fr]?.[fc];
    if (!moving) {
      out.push(uci.slice(0, 4));
      break;
    }
    const mv: Move = { from: { r: fr, c: fc }, to: { r: tr, c: tc }, captured: simGrid[tr]?.[tc] };
    const revCh = uci[4];
    const revType = revCh && 'rnbacp'.includes(revCh.toLowerCase()) ? (revCh.toLowerCase() as PieceType) : undefined;
    out.push(formatJieqiMoveZh(simGrid, mv, revType));
    // Advance simulated board (best effort)
    const next = cloneGrid(simGrid);
    next[fr][fc] = null;
    next[tr][tc] = moving.hidden && revType ? { ...moving, type: revType, hidden: false } : moving;
    simGrid = next;
  }
  return out;
}

