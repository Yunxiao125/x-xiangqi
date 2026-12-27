import type { BoardGrid, EngineLine, Move, PieceType, Side } from '../types/xiangqi';
import {
  applyMove,
  cpToWdl,
  generateLegalMoves,
  isInCheck,
  oppSide,
  parseFen,
  pvToZhList,
  uciFromMove,
} from './board';

const BASE_VAL: Record<PieceType, number> = {
  k: 10000, r: 900, c: 455, n: 415, b: 190, a: 190, p: 95,
};

// Piece-square tables from Red's perspective (row 0 = top enemy back rank, row 9 = Red back rank)
const PST_PAWN: number[][] = [
  [9, 9, 9, 11, 13, 11, 9, 9, 9],
  [19, 24, 34, 42, 44, 42, 34, 24, 19],
  [19, 24, 32, 37, 37, 37, 32, 24, 19],
  [19, 23, 27, 29, 30, 29, 27, 23, 19],
  [14, 18, 20, 27, 29, 27, 20, 18, 14],
  [7, 0, 13, 0, 16, 0, 13, 0, 7],
  [7, 0, 7, 0, 15, 0, 7, 0, 7],
  [0, 0, 0, 0, 0, 0, 0, 0, 0],
  [0, 0, 0, 0, 0, 0, 0, 0, 0],
  [0, 0, 0, 0, 0, 0, 0, 0, 0],
];

const PST_ROOK: number[][] = [
  [14, 14, 12, 18, 16, 18, 12, 14, 14],
  [16, 20, 18, 24, 26, 24, 18, 20, 16],
  [12, 12, 12, 18, 18, 18, 12, 12, 12],
  [12, 18, 16, 22, 22, 22, 16, 18, 12],
  [12, 14, 12, 18, 18, 18, 12, 14, 12],
  [12, 16, 14, 20, 20, 20, 14, 16, 12],
  [6, 10, 8, 14, 14, 14, 8, 10, 6],
  [4, 8, 6, 14, 12, 14, 6, 8, 4],
  [8, 4, 8, 16, 8, 16, 8, 4, 8],
  [-2, 10, 6, 14, 12, 14, 6, 10, -2],
];

const PST_KNIGHT: number[][] = [
  [4, 8, 16, 12, 4, 12, 16, 8, 4],
  [4, 10, 28, 16, 8, 16, 28, 10, 4],
  [12, 14, 16, 20, 18, 20, 16, 14, 12],
  [8, 24, 18, 24, 20, 24, 18, 24, 8],
  [6, 16, 14, 18, 16, 18, 14, 16, 6],
  [4, 12, 16, 14, 12, 14, 16, 12, 4],
  [2, 6, 8, 6, 10, 6, 8, 6, 2],
  [4, 2, 8, 8, 4, 8, 8, 2, 4],
  [0, 2, 4, 4, -2, 4, 4, 2, 0],
  [0, -4, 0, 0, 0, 0, 0, -4, 0],
];

const PST_CANNON: number[][] = [
  [6, 4, 0, -10, -12, -10, 0, 4, 6],
  [2, 2, 0, -4, -14, -4, 0, 2, 2],
  [2, 2, 0, -10, -8, -10, 0, 2, 2],
  [0, 0, -2, 4, 10, 4, -2, 0, 0],
  [0, 0, 0, 2, 8, 2, 0, 0, 0],
  [-2, 0, 4, 2, 6, 2, 4, 0, -2],
  [0, 0, 0, 2, 4, 2, 0, 0, 0],
  [4, 0, 8, 6, 10, 6, 8, 0, 4],
  [0, 2, 4, 6, 6, 6, 4, 2, 0],
  [0, 0, 2, 6, 6, 6, 2, 0, 0],
];

export function evaluateGrid(grid: BoardGrid, style: 'balanced' | 'attack' | 'greedy' = 'balanced'): number {
  let score = 0;
  let redPawns = 0;
  let blackPawns = 0;
  for (let r = 0; r < 10; r++) {
    for (let c = 0; c < 9; c++) {
      const p = grid[r][c];
      if (!p) continue;
      const tr = p.side === 'w' ? r : 9 - r;
      let val = BASE_VAL[p.type];
      if (p.type === 'p') {
        val += PST_PAWN[tr][c] * (style === 'attack' ? 1.3 : 1);
        if (tr <= 4) val += 85;
        if (p.side === 'w') redPawns++; else blackPawns++;
      } else if (p.type === 'r') {
        val += PST_ROOK[tr][c];
        if (style === 'greedy') val += 15;
      } else if (p.type === 'n') {
        val += PST_KNIGHT[tr][c] * (style === 'attack' ? 1.15 : 1);
      } else if (p.type === 'c') {
        val += PST_CANNON[tr][c];
      } else if (p.type === 'a' || p.type === 'b') {
        if (tr === 8 && c === 4) val += 10;
      }
      score += p.side === 'w' ? val : -val;
    }
  }
  if (redPawns === 0) score -= 25;
  if (blackPawns === 0) score += 25;
  return score;
}

function mvvLva(m: Move): number {
  if (!m.captured) return 0;
  return BASE_VAL[m.captured.type] * 10;
}

interface SearchStats {
  nodes: number;
  deadline: number;
  aborted: boolean;
}

function quiescence(
  grid: BoardGrid,
  side: Side,
  alpha: number,
  beta: number,
  depth: number,
  stats: SearchStats
): number {
  stats.nodes++;
  if ((stats.nodes & 511) === 0 && Date.now() > stats.deadline) {
    stats.aborted = true;
    return 0;
  }
  const raw = evaluateGrid(grid);
  const standPat = side === 'w' ? raw : -raw;
  if (depth <= 0) return standPat;
  if (standPat >= beta) return beta;
  if (standPat > alpha) alpha = standPat;

  const captures = generateLegalMoves(grid, side)
    .filter((m) => m.captured)
    .sort((a, b) => mvvLva(b) - mvvLva(a));

  for (const m of captures) {
    const next = applyMove(grid, m);
    const val = -quiescence(next, oppSide(side), -beta, -alpha, depth - 1, stats);
    if (stats.aborted) return 0;
    if (val >= beta) return beta;
    if (val > alpha) alpha = val;
  }
  return alpha;
}

function negamax(
  grid: BoardGrid,
  side: Side,
  depth: number,
  alpha: number,
  beta: number,
  ply: number,
  stats: SearchStats
): { score: number; pv: string[] } {
  stats.nodes++;
  if ((stats.nodes & 511) === 0 && Date.now() > stats.deadline) {
    stats.aborted = true;
    return { score: 0, pv: [] };
  }
  const moves = generateLegalMoves(grid, side);
  if (moves.length === 0) {
    return { score: -9900 + ply, pv: [] };
  }
  if (depth <= 0) {
    return { score: quiescence(grid, side, alpha, beta, 2, stats), pv: [] };
  }

  moves.sort((a, b) => mvvLva(b) - mvvLva(a));
  let bestScore = -Infinity;
  let bestPv: string[] = [];

  for (const m of moves) {
    const next = applyMove(grid, m);
    const checkBonus = isInCheck(next, oppSide(side)) && depth === 1 ? 1 : 0;
    const res = negamax(next, oppSide(side), depth - 1 + checkBonus, -beta, -alpha, ply + 1, stats);
    if (stats.aborted) return { score: 0, pv: [] };
    const val = -res.score;
    if (val > bestScore) {
      bestScore = val;
      bestPv = [uciFromMove(m.from, m.to), ...res.pv];
    }
    if (val > alpha) alpha = val;
    if (alpha >= beta) break;
  }
  return { score: bestScore, pv: bestPv };
}

/** Fast built-in JS fallback engine supporting MultiPV & iterative deepening */
export function runJsSearch(
  fen: string,
  options: { maxDepth?: number; timeMs?: number; multiPv?: number; style?: 'balanced' | 'attack' | 'greedy' } = {}
): EngineLine[] {
  const maxDepth = options.maxDepth ?? 3;
  const timeMs = options.timeMs ?? 450;
  const multiPv = Math.max(1, options.multiPv ?? 3);
  const start = Date.now();
  const parsed = parseFen(fen);
  const legal = generateLegalMoves(parsed.grid, parsed.side);
  if (!legal.length) return [];

  const stats: SearchStats = { nodes: 0, deadline: start + timeMs, aborted: false };
  let results: { move: Move; scoreRed: number; pv: string[] }[] = legal.map((m) => {
    const next = applyMove(parsed.grid, m);
    const raw = evaluateGrid(next, options.style || 'balanced');
    return { move: m, scoreRed: raw, pv: [uciFromMove(m.from, m.to)] };
  });

  // Sort initially
  results.sort((a, b) => (parsed.side === 'w' ? b.scoreRed - a.scoreRed : a.scoreRed - b.scoreRed));

  let completedDepth = 1;
  for (let d = 1; d <= maxDepth; d++) {
    const round: { move: Move; scoreRed: number; pv: string[] }[] = [];
    for (const item of results) {
      const next = applyMove(parsed.grid, item.move);
      const sub = negamax(next, oppSide(parsed.side), d - 1, -12000, 12000, 1, stats);
      if (stats.aborted) break;
      const sideScore = -sub.score;
      const scoreRed = parsed.side === 'w' ? sideScore : -sideScore;
      round.push({ move: item.move, scoreRed, pv: [uciFromMove(item.move.from, item.move.to), ...sub.pv] });
    }
    if (!stats.aborted) {
      round.sort((a, b) => (parsed.side === 'w' ? b.scoreRed - a.scoreRed : a.scoreRed - b.scoreRed));
      results = round;
      completedDepth = d;
    } else {
      break;
    }
  }

  const elapsed = Math.max(1, Date.now() - start);
  const nps = Math.round((stats.nodes / elapsed) * 1000);
  return results.slice(0, multiPv).map((r, i) => {
    const isMate = Math.abs(r.scoreRed) > 9000;
    const score = isMate
      ? (r.scoreRed > 0 ? Math.max(1, Math.round((9900 - r.scoreRed) / 2) || 1) : -Math.max(1, Math.round((9900 + r.scoreRed) / 2) || 1))
      : Math.round(r.scoreRed);
    const scoreType = isMate ? 'mate' : 'cp';
    return {
      multipv: i + 1,
      depth: completedDepth,
      scoreType,
      score,
      timeMs: elapsed,
      nodes: stats.nodes,
      nps,
      wdl: cpToWdl(score, scoreType),
      pv: r.pv,
      pvZh: pvToZhList(fen, r.pv, 8),
    };
  });
}
