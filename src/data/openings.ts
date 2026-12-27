import type { CloudBookMove } from '../types/xiangqi';
import { applyUciToFen, normalizePositionKey, START_FEN, uciToZh } from '../core/board';

export interface OpeningInfo {
  code: string;
  name: string;
}

export interface BookEntry {
  moves: { uci: string; score: number; note?: string }[];
  opening?: OpeningInfo;
}

/** Curated ECCO opening dictionary keyed by move-sequence prefix (UCI space-separated) */
const OPENING_BY_PREFIX: Record<string, OpeningInfo> = {
  '': { code: 'A00', name: '初始局面' },
  'b2e2': { code: 'B00', name: '中炮局' },
  'h2e2': { code: 'B00', name: '中炮局' },
  'c3c4': { code: 'E00', name: '仙人指路' },
  'g3g4': { code: 'E00', name: '仙人指路' },
  'c0e2': { code: 'A40', name: '飞相局' },
  'g0e2': { code: 'A40', name: '飞相局' },
  'b0c2': { code: 'A10', name: '起马局' },
  'h0g2': { code: 'A10', name: '起马局' },
  'h2g2': { code: 'A01', name: '过宫炮' },
  'b2c2': { code: 'A01', name: '过宫炮' },
  'h2f2': { code: 'A04', name: '士角炮' },
  'b2d2': { code: 'A04', name: '士角炮' },
  'b2e2 b7e7': { code: 'D00', name: '顺炮局' },
  'h2e2 h7e7': { code: 'D00', name: '顺炮局' },
  'h2e2 b7e7': { code: 'D30', name: '列炮局' },
  'b2e2 h7e7': { code: 'D30', name: '列炮局' },
  'b2e2 b9c7': { code: 'B20', name: '中炮对反宫马/屏风马' },
  'h2e2 h9g7': { code: 'B20', name: '中炮对屏风马/单提马' },
  'b2e2 h9g7': { code: 'B21', name: '中炮对屏风马' },
  'h2e2 b9c7': { code: 'B21', name: '中炮对屏风马' },
  'h2e2 b9c7 h0g2 h9g7': { code: 'C00', name: '中炮对屏风马' },
  'b2e2 h9g7 b0c2 b9c7': { code: 'C00', name: '中炮对屏风马' },
  'h2e2 h9g7 h0g2 g6g5': { code: 'B30', name: '中炮对屏风马挺7卒' },
  'h2e2 h9g7 h0g2 b9c7 i0h0 c6c5': { code: 'C40', name: '中炮进三兵对屏风马' },
  'h2e2 h7e7 h0g2 h9g7': { code: 'D05', name: '顺炮直车对横车' },
  'h2e2 h7e7 h0g2 h9g7 i0h0 i9h9': { code: 'D10', name: '顺炮横车对直车' },
  'c3c4 c6c5': { code: 'E10', name: '对兵局' },
  'c3c4 g6g5': { code: 'E10', name: '对兵局' },
  'c3c4 h7e7': { code: 'E20', name: '仙人指路对卒底炮' },
  'g3g4 b7e7': { code: 'E20', name: '仙人指路对卒底炮' },
  'c3c4 c7e7': { code: 'E21', name: '仙人指路对卒底炮' },
  'c3c4 b7c7': { code: 'E22', name: '仙人指路对卒底炮' },
  'c3c4 b7e7': { code: 'E23', name: '仙人指路对中炮' },
  'c0e2 b7e7': { code: 'A43', name: '飞相对中炮' },
  'c0e2 h7e7': { code: 'A44', name: '飞相对左中炮' },
  'c0e2 c6c5': { code: 'A41', name: '飞相对挺卒' },
  'c0e2 g6g5': { code: 'A41', name: '飞相对挺卒' },
  'g0e2 h7e7': { code: 'A43', name: '飞相对中炮' },
  'b0c2 c6c5': { code: 'A12', name: '起马对挺卒' },
  'h2e2 b9c7 h0g2 a9b9': { code: 'B23', name: '中炮对单提马' },
  'h2e2 h9g7 b0c2 h7g7': { code: 'B40', name: '中炮对反宫马' },
  'h2e2 b9c7 b0c2 b7c7': { code: 'B40', name: '中炮对反宫马' },
};

/** Built-in opening theory moves keyed by normalized FEN */
const BOOK_BY_FEN: Map<string, { uci: string; score: number; note?: string }[]> = new Map();

function registerBookMoves(movesPrefix: string[], candidates: { uci: string; score: number; note?: string }[]) {
  let fen = START_FEN;
  for (const m of movesPrefix) {
    const res = applyUciToFen(fen, m);
    if (!res) return;
    fen = res.fen;
  }
  BOOK_BY_FEN.set(normalizePositionKey(fen), candidates);
}

// Start position — all classic top choices
registerBookMoves([], [
  { uci: 'b2e2', score: 24, note: '当头炮，最强攻势' },
  { uci: 'h2e2', score: 24, note: '当头炮，进攻主流' },
  { uci: 'c3c4', score: 18, note: '仙人指路，弹性十足' },
  { uci: 'g3g4', score: 18, note: '仙人指路，稳中求变' },
  { uci: 'c0e2', score: 15, note: '飞相局，稳健先手' },
  { uci: 'g0e2', score: 15, note: '飞相局，以柔克刚' },
  { uci: 'b0c2', score: 12, note: '起马局，灵活多变' },
  { uci: 'h0g2', score: 12, note: '起马局，稳健过渡' },
  { uci: 'h2g2', score: 10, note: '过宫炮，集中子力' },
  { uci: 'b2c2', score: 10, note: '过宫炮，冷门好手' },
  { uci: 'h2f2', score: 6, note: '士角炮，后发制人' },
  { uci: 'b2d2', score: 6, note: '士角炮，巩固中路' },
]);

// After 1. 炮二平五 (h2e2)
registerBookMoves(['h2e2'], [
  { uci: 'h9g7', score: 18, note: '正马，屏风马主流' },
  { uci: 'b9c7', score: 20, note: '跳马，稳健应着' },
  { uci: 'h7e7', score: 26, note: '顺炮，针锋相对' },
  { uci: 'b7e7', score: 28, note: '列炮，激烈对攻' },
  { uci: 'g9e7', score: 32, note: '飞象，阵型厚实' },
  { uci: 'c9e7', score: 34, note: '飞象，防备过河' },
]);

// After 1. 炮八平五 (b2e2)
registerBookMoves(['b2e2'], [
  { uci: 'b9c7', score: 18, note: '跳马，最常见应着' },
  { uci: 'h9g7', score: 20, note: '屏风马/反宫马基础' },
  { uci: 'b7e7', score: 26, note: '顺炮，互攻激烈' },
  { uci: 'h7e7', score: 28, note: '列炮，先弃后取' },
  { uci: 'c9e7', score: 30, note: '飞象，守稳中卒' },
]);

// After 1. 兵七进一 (c3c4) 仙人指路
registerBookMoves(['c3c4'], [
  { uci: 'b7c7', score: 14, note: '卒底炮，最流行对抗' },
  { uci: 'c6c5', score: 16, note: '对兵局，稳健对应' },
  { uci: 'g6g5', score: 18, note: '挺7卒，反制马路' },
  { uci: 'g9e7', score: 15, note: '飞象，稳守中路' },
  { uci: 'h9g7', score: 20, note: '跳正马，蓄势待发' },
  { uci: 'b7e7', score: 22, note: '还中炮，抢夺先手' },
]);

// After 1. 相三进五 (g0e2) 飞相局
registerBookMoves(['g0e2'], [
  { uci: 'h7e7', score: 12, note: '左中炮，积极争夺' },
  { uci: 'b7e7', score: 14, note: '右中炮，刚柔相济' },
  { uci: 'g6g5', score: 15, note: '挺7卒，活马出车' },
  { uci: 'h9g7', score: 16, note: '正马，稳健布局' },
  { uci: 'g9e7', score: 14, note: '对飞象，平稳过渡' },
]);

// After 1. 相七进五 (c0e2)
registerBookMoves(['c0e2'], [
  { uci: 'b7e7', score: 12, note: '右中炮，积极抗衡' },
  { uci: 'c6c5', score: 14, note: '挺3卒，灵活开局' },
  { uci: 'g6g5', score: 15, note: '挺7卒，稳健应对' },
  { uci: 'h9g7', score: 16, note: '跳马，稳固防守' },
]);

// After 1. 炮二平五 马8进7
registerBookMoves(['h2e2', 'h9g7'], [
  { uci: 'h0g2', score: 22, note: '跳正马，标准下法' },
  { uci: 'b0c2', score: 20, note: '跳左马，灵活变通' },
  { uci: 'c3c4', score: 18, note: '进七兵，稳中带攻' },
  { uci: 'g3g4', score: 20, note: '进三兵，中炮过河车准备' },
]);

// After 1. 炮八平五 马2进3
registerBookMoves(['b2e2', 'b9c7'], [
  { uci: 'b0c2', score: 22, note: '跳正马，标准定式' },
  { uci: 'h0g2', score: 20, note: '跳右马，屏风马对攻' },
  { uci: 'g3g4', score: 18, note: '进三兵，活马出车' },
  { uci: 'c3c4', score: 18, note: '进七兵，抢占通道' },
]);

// After 1. 炮二平五 马8进7 2. 马二进三
registerBookMoves(['h2e2', 'h9g7', 'h0g2'], [
  { uci: 'i9h9', score: 18, note: '平车，屏风马准备' },
  { uci: 'b9c7', score: 16, note: '屏风马，最经典阵型' },
  { uci: 'g6g5', score: 16, note: '挺7卒，先开马路' },
  { uci: 'c6c5', score: 20, note: '挺3卒，变化丰富' },
]);

// After 1. 炮二平五 炮8平5 (顺炮)
registerBookMoves(['h2e2', 'h7e7'], [
  { uci: 'h0g2', score: 24, note: '跳正马，直车顺炮' },
  { uci: 'b0c2', score: 22, note: '跳左马，灵活攻防' },
  { uci: 'i0h0', score: 28, note: '直车抢道' },
]);

export function lookupOpeningByMoves(uciMoves: string[]): OpeningInfo | null {
  for (let len = Math.min(uciMoves.length, 6); len >= 0; len--) {
    const key = uciMoves.slice(0, len).join(' ');
    if (OPENING_BY_PREFIX[key]) return OPENING_BY_PREFIX[key];
  }
  return null;
}

export function isBookPosition(fen: string): boolean {
  return BOOK_BY_FEN.has(normalizePositionKey(fen));
}

export function lookupLocalCloudMoves(fen: string): CloudBookMove[] {
  const entries = BOOK_BY_FEN.get(normalizePositionKey(fen));
  if (!entries) return [];
  return entries.map((e, i) => ({
    uci: e.uci,
    zh: uciToZh(fen, e.uci),
    score: e.score,
    rank: i + 1,
    source: 'book',
    note: e.note,
  }));
}

export interface EccoSubgroup {
  codeRange: string;
  name: string;
  openings: number;
  games: number;
}

export const ECCO_CATEGORIES = [
  { code: 'A', name: '非中炮类', count: 42956, groups: 7, openings: 53, desc: '飞相局、起马局、过宫炮、士角炮等' },
  { code: 'B', name: '中炮对非屏风马', count: 20699, groups: 6, openings: 39, desc: '反宫马、单提马、左三步虎等' },
  { code: 'C', name: '中炮对屏风马', count: 50090, groups: 10, openings: 85, desc: '五七炮、五六炮、中炮过河车等' },
  { code: 'D', name: '顺炮与列炮', count: 15040, groups: 6, openings: 39, desc: '顺炮直车对横车、列手炮对攻' },
  { code: 'E', name: '仙人指路', count: 45902, groups: 5, openings: 44, desc: '仙人指路对卒底炮、对兵局等' },
];

export const ECCO_SUBGROUPS: Record<string, EccoSubgroup[]> = {
  A: [
    { codeRange: 'A00–A09', name: '少见开局', openings: 9, games: 1275 },
    { codeRange: 'A10–A19', name: '飞相局', openings: 7, games: 4458 },
    { codeRange: 'A20–A29', name: '飞相对士角炮', openings: 10, games: 8584 },
    { codeRange: 'A30–A39', name: '飞相对过宫炮', openings: 10, games: 7959 },
    { codeRange: 'A40–A49', name: '起马局', openings: 6, games: 10381 },
    { codeRange: 'A50–A59', name: '仕角炮局', openings: 5, games: 4031 },
    { codeRange: 'A60–A69', name: '过宫炮局', openings: 6, games: 6268 },
  ],
  B: [
    { codeRange: 'B00–B09', name: '中炮局', openings: 8, games: 5633 },
    { codeRange: 'B10–B19', name: '中炮对单提马', openings: 5, games: 1756 },
    { codeRange: 'B20–B29', name: '中炮对左三步虎', openings: 6, games: 5152 },
    { codeRange: 'B30–B39', name: '中炮对反宫马', openings: 7, games: 4115 },
    { codeRange: 'B40–B49', name: '五六炮对反宫马', openings: 6, games: 2287 },
    { codeRange: 'B50–B59', name: '五七炮对反宫马', openings: 7, games: 1756 },
  ],
  C: [
    { codeRange: 'C00–C09', name: '中炮对屏风马', openings: 7, games: 5507 },
    { codeRange: 'C10–C19', name: '中炮右横车对屏风马', openings: 10, games: 8923 },
    { codeRange: 'C20–C29', name: '中炮过河车对屏风马', openings: 6, games: 2822 },
    { codeRange: 'C30–C39', name: '中炮过河车对屏风马', openings: 10, games: 5336 },
    { codeRange: 'C40–C49', name: '中炮过河车对屏风马', openings: 10, games: 7537 },
    { codeRange: 'C50–C59', name: '五六炮对屏风马', openings: 7, games: 2497 },
    { codeRange: 'C60–C69', name: '五七炮对屏风马', openings: 9, games: 2703 },
    { codeRange: 'C70–C79', name: '五七炮对屏风马', openings: 9, games: 7953 },
    { codeRange: 'C80–C89', name: '中炮巡河炮对屏风马', openings: 9, games: 3910 },
    { codeRange: 'C90–C99', name: '五八炮对屏风马', openings: 8, games: 2902 },
  ],
  D: [
    { codeRange: 'D00–D09', name: '顺炮缓开车', openings: 6, games: 2570 },
    { codeRange: 'D10–D19', name: '顺炮直车对缓开车', openings: 6, games: 2378 },
    { codeRange: 'D20–D29', name: '顺炮直车对横车', openings: 10, games: 4281 },
    { codeRange: 'D30–D39', name: '左炮封车转列炮', openings: 7, games: 2147 },
    { codeRange: 'D40–D49', name: '三步虎转列炮', openings: 4, games: 1009 },
    { codeRange: 'D50–D59', name: '列炮', openings: 6, games: 2655 },
  ],
  E: [
    { codeRange: 'E00–E09', name: '仙人指路', openings: 10, games: 10768 },
    { codeRange: 'E10–E19', name: '仙人指路对卒底炮', openings: 8, games: 9960 },
    { codeRange: 'E20–E29', name: '仙人指路转左中炮对卒底炮', openings: 8, games: 3774 },
    { codeRange: 'E30–E39', name: '仙人指路转左中炮对卒底炮', openings: 9, games: 4942 },
    { codeRange: 'E40–E49', name: '对兵局', openings: 9, games: 16458 },
  ],
};
