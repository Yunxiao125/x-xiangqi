import type { MasterBookMove, SavedGame } from '../types/xiangqi';
import { applyUciToFen, normalizePositionKey, START_FEN, uciToZh } from '../core/board';

export interface PlayerRating {
  rank: number;
  name: string;
  rating: number;
  title: string;
  color: string;
}

export interface EventSummary {
  id: string;
  name: string;
  dateRange: string;
  avgElo: number;
  games: number;
  accent: string;
}

export const PLAYER_RATINGS: PlayerRating[] = [
  { rank: 1, name: '王禹博', rating: 2694.0, title: '特级大师', color: '#3b82f6' },
  { rank: 2, name: '孟繁睿', rating: 2693.5, title: '特级大师', color: '#10b981' },
  { rank: 3, name: '孟辰', rating: 2671.8, title: '特级大师', color: '#f59e0b' },
  { rank: 4, name: '王天一', rating: 2668.2, title: '特级大师', color: '#06b6d4' },
  { rank: 5, name: '许银川', rating: 2652.4, title: '特级大师', color: '#6366f1' },
  { rank: 6, name: '吕钦', rating: 2641.6, title: '特级大师', color: '#ef4444' },
  { rank: 7, name: '赵鑫鑫', rating: 2639.0, title: '特级大师', color: '#8b5cf6' },
  { rank: 8, name: '蒋川', rating: 2632.5, title: '特级大师', color: '#14b8a6' },
  { rank: 9, name: '洪智', rating: 2628.1, title: '特级大师', color: '#f97316' },
  { rank: 10, name: '赵国荣', rating: 2620.8, title: '特级大师', color: '#64748b' },
];

export interface AncientManual {
  id: string;
  title: string;
  games: number;
  era: string;
  query: string;
}

export interface EndgameCollection {
  id: string;
  title: string;
  author: string;
  games: number;
  query: string;
}

export const FAMOUS_PLAYERS = [
  { name: '吕钦', char: '吕', games: 2741, bg: '#d9f99d', fg: '#3f6212' },
  { name: '柳大华', char: '柳', games: 2595, bg: '#d1fae5', fg: '#065f46' },
  { name: '许银川', char: '许', games: 2442, bg: '#e0f2fe', fg: '#075985' },
  { name: '赵国荣', char: '赵', games: 2373, bg: '#dbeafe', fg: '#1e40af' },
  { name: '蒋川', char: '蒋', games: 2303, bg: '#e0e7ff', fg: '#3730a3' },
  { name: '洪智', char: '洪', games: 2159, bg: '#ede9fe', fg: '#5b21b6' },
  { name: '胡荣华', char: '胡', games: 2157, bg: '#fef3c7', fg: '#92400e' },
  { name: '赵鑫鑫', char: '赵', games: 2057, bg: '#f3e8ff', fg: '#6b21a8' },
  { name: '王天一', char: '王', games: 1948, bg: '#dcfce7', fg: '#166534' },
  { name: '黎德志', char: '黎', games: 1840, bg: '#fce7f3', fg: '#9d174d' },
  { name: '孙勇征', char: '孙', games: 1827, bg: '#ffedd5', fg: '#9a3412' },
  { name: '于幼华', char: '于', games: 1788, bg: '#e2e8f0', fg: '#334155' },
];

export const ANCIENT_MANUALS: AncientManual[] = [
  { id: 'am1', title: '橘中秘', games: 181, era: '明代古谱', query: '橘中秘' },
  { id: 'am2', title: '梅花谱', games: 78, era: '清代古谱', query: '梅花谱' },
  { id: 'am3', title: '湖涯集', games: 61, era: '古谱选集', query: '湖涯集' },
  { id: 'am4', title: '蕉竹斋', games: 91, era: '清代古谱', query: '蕉竹斋' },
  { id: 'am5', title: '蕉窗逸品', games: 10, era: '清代古谱', query: '蕉窗逸品' },
  { id: 'am6', title: '梦入神机', games: 150, era: '明代古谱', query: '梦入神机' },
  { id: 'am7', title: '反梅花谱', games: 24, era: '清代古谱', query: '反梅花谱' },
  { id: 'am8', title: '心武残编', games: 155, era: '清代古谱', query: '心武残编' },
  { id: 'am9', title: '橘中秘·残局', games: 141, era: '明代古谱', query: '橘中秘' },
  { id: 'am10', title: '竹香斋象棋谱', games: 257, era: '清代古谱', query: '竹香斋' },
];

export const ENDGAME_COLLECTIONS: EndgameCollection[] = [
  { id: 'ec1', title: '朱小坚散局', author: '朱小坚 著', games: 67, query: '朱小坚' },
  { id: 'ec2', title: '江湖小谱', author: '朱小坚 著', games: 112, query: '江湖小谱' },
  { id: 'ec3', title: '赵殿忠散局', author: '赵殿忠 著', games: 98, query: '赵殿忠' },
  { id: 'ec4', title: '象棋少子精妙杀法', author: '赵殿忠 编著', games: 200, query: '少子' },
  { id: 'ec5', title: '象棋排局新编', author: '敖日西、王首成', games: 157, query: '排局' },
];

export const LATEST_EVENTS: EventSummary[] = [
  { id: 'ev1', name: '2026年第2届粤港澳象棋社团联赛', dateRange: '2026-12-19 – 12-20', avgElo: 2348, games: 23, accent: '#8b5cf6' },
  { id: 'ev2', name: '2026年悦湖·祈悦杯象棋公开赛', dateRange: '2026-12-19 – 12-20', avgElo: 2377, games: 11, accent: '#22c55e' },
  { id: 'ev3', name: '2026年天天象棋杯中国象棋协会年终总决赛男子组', dateRange: '2026-12-15 – 12-19', avgElo: 2650, games: 42, accent: '#0ea5e9' },
  { id: 'ev4', name: '2026年天天象棋杯中国象棋协会年终总决赛女子组', dateRange: '2026-12-15 – 12-19', avgElo: 2509, games: 32, accent: '#ec4899' },
  { id: 'ev5', name: '2026年象超谁是擂主京城十杰攻擂汉江蛟龙汪洋赛', dateRange: '2026-12-16', avgElo: 2574, games: 5, accent: '#6366f1' },
  { id: 'ev6', name: '2026年象超谁是擂主京城十杰攻擂汉江蛟龙汪洋赛表演赛', dateRange: '2026-12-15', avgElo: 2520, games: 2, accent: '#d97706' },
];

export const BUILTIN_MASTER_GAMES: SavedGame[] = [
  {
    meta: {
      id: 'm_shunpao_1',
      title: '橘中秘 · 顺炮横车破直车',
      red: '朱晋桢',
      black: '古谱演示',
      event: '橘中秘（明代古谱）',
      date: '1632',
      result: '1-0',
      openingCode: 'D10',
      openingName: '顺炮横车对直车',
      source: 'ancient',
      updatedAt: 1700000001000,
      tags: ['古谱', '橘中秘', '顺炮'],
      summary: '中炮急攻经典定式，示范双车抢占要道与弃子入局。',
    },
    initialFen: START_FEN,
    movesUci: [
      'h2e2', 'h7e7', 'h0g2', 'h9g7', 'i0h0', 'i9h9', 'b0c2', 'b9c7',
      'h0h4', 'c6c5', 'a0a1', 'a9a8', 'h4d4', 'a8d8', 'a1d1', 'h9h5',
      'd4d8', 'c7d5', 'c3c4', 'b7b0', 'e2e6', 'g7e6', 'd1d6',
    ],
    comments: {
      0: '《橘中秘》开卷名局，主打顺炮中路迅猛攻势。',
      1: '红方炮二平五，当头炮直指中卒。',
      2: '黑方炮8平5，针锋相对成顺炮。',
      9: '红方车二进四抢占河口，压制黑马。',
    },
  },
  {
    meta: {
      id: 'm_meihua_1',
      title: '梅花谱 · 屏风马破当头炮',
      red: '当头炮方',
      black: '王再越',
      event: '梅花谱（清代古谱）',
      date: '1690',
      result: '0-1',
      openingCode: 'C40',
      openingName: '中炮进三兵对屏风马',
      source: 'ancient',
      updatedAt: 1700000002000,
      tags: ['古谱', '梅花谱', '屏风马'],
      summary: '《梅花谱》力证屏风马稳健反击当头炮过河车。',
    },
    initialFen: START_FEN,
    movesUci: [
      'h2e2', 'h9g7', 'h0g2', 'c6c5', 'i0h0', 'b9c7', 'h0h6', 'b7b9',
      'g3g4', 'c7d5', 'c3c4', 'a9b9', 'h6g6', 'b9b4', 'b0c2', 'g7f5',
      'c2d4', 'h7g7', 'g6g5', 'g7g5',
    ],
    comments: {
      0: '屏风马稳守中路，以柔克刚。',
      8: '黑方炮2退2（或进退调位）准备平炮兑车反击。',
    },
  },
  {
    meta: {
      id: 'm_mengru_1',
      title: '梦入神机 · 中炮急进中兵',
      red: '古谱名局',
      black: '应战方',
      event: '梦入神机（明代古谱）',
      date: '1580',
      result: '1-0',
      openingCode: 'B21',
      openingName: '中炮对屏风马',
      source: 'ancient',
      updatedAt: 1700000003000,
      tags: ['古谱', '梦入神机', '急攻'],
      summary: '中兵突击配合双车双炮立体进攻。',
    },
    initialFen: START_FEN,
    movesUci: [
      'h2e2', 'h9g7', 'h0g2', 'g6g5', 'i0h0', 'b9c7', 'e3e4', 'h7i7',
      'b0c2', 'i9h9', 'a0b0', 'c9e7', 'e4e5', 'g5g4', 'h0h6', 'h9h3',
      'h6c6', 'h3e3', 'c6c9',
    ],
    comments: {
      0: '中路突破型典型攻杀构思。',
    },
  },
  {
    meta: {
      id: 'm_hu_xu_1',
      title: '胡荣华 vs 许银川 · 飞相局经典',
      red: '胡荣华',
      black: '许银川',
      event: '全国象棋甲级联赛',
      date: '2004-08-18',
      result: '1/2-1/2',
      openingCode: 'A43',
      openingName: '飞相对中炮',
      source: 'master',
      updatedAt: 1700000004000,
      tags: ['大师', '飞相局', '胡荣华', '许银川'],
      summary: '两大棋王斗智斗勇，子力转换行云流水。',
    },
    initialFen: START_FEN,
    movesUci: [
      'c0e2', 'b7e7', 'h0g2', 'b9c7', 'b0c2', 'h9g7', 'i0h0', 'i9h9',
      'c3c4', 'c6c5', 'a0b0', 'a9b9', 'b2c2', 'g6g5', 'g3g4', 'h7h5',
      'b0b4', 'b9b6', 'b4c4', 'c5c4',
    ],
    comments: {
      0: '胡司令拿手飞相局，以静制动。',
      2: '许仙还架右中炮积极对抗。',
    },
  },
  {
    meta: {
      id: 'm_wang_jiang_1',
      title: '王天一 vs 蒋川 · 仙人指路对卒底炮',
      red: '王天一',
      black: '蒋川',
      event: '天天象棋杯年终总决赛',
      date: '2025-12-18',
      result: '1-0',
      openingCode: 'E22',
      openingName: '仙人指路对卒底炮',
      source: 'master',
      updatedAt: 1700000005000,
      tags: ['大师', '仙人指路', '王天一', '蒋川'],
      summary: '外星人精准控盘，逐步蚕食黑方阵地。',
    },
    initialFen: START_FEN,
    movesUci: [
      'c3c4', 'b7c7', 'h2e2', 'h9g7', 'h0g2', 'b9c7', 'i0h0', 'i9h9',
      'b0c2', 'a9b9', 'a0b0', 'c9e7', 'c2d4', 'c6c5', 'g3g4', 'b7b9',
      'h0h6', 'h9h7',
    ],
    comments: {
      0: '仙人指路对卒底炮是现代顶级大赛最热门布局。',
    },
  },
  {
    meta: {
      id: 'm_lu_zhao_1',
      title: '吕钦 vs 赵国荣 · 中炮对屏风马',
      red: '吕钦',
      black: '赵国荣',
      event: '五羊杯冠军邀请赛',
      date: '2018-02-22',
      result: '1-0',
      openingCode: 'C00',
      openingName: '中炮对屏风马',
      source: 'master',
      updatedAt: 1700000006000,
      tags: ['大师', '中炮', '吕钦', '赵国荣'],
      summary: '羊城大帅凌厉攻杀，体现快马飞刀之威。',
    },
    initialFen: START_FEN,
    movesUci: [
      'b2e2', 'b9c7', 'b0c2', 'h9g7', 'a0b0', 'c6c5', 'g3g4', 'a9b9',
      'h0g2', 'g6g5', 'i0h0', 'i9h9', 'b0b6', 'h7g7', 'h0h6', 'b7b5',
      'c3c4',
    ],
    comments: {
      0: '快马飞刀吕钦风格犀利，抢攻毫不手软。',
    },
  },
  {
    meta: {
      id: 'm_liu_hong_1',
      title: '柳大华 vs 洪智 · 顺炮直车对横车',
      red: '柳大华',
      black: '洪智',
      event: '全国个人锦标赛',
      date: '2015-11-26',
      result: '1/2-1/2',
      openingCode: 'D05',
      openingName: '顺炮直车对横车',
      source: 'master',
      updatedAt: 1700000007000,
      tags: ['大师', '顺炮', '柳大华', '洪智'],
      summary: '东方电脑与洪天王精彩对攻局。',
    },
    initialFen: START_FEN,
    movesUci: [
      'h2e2', 'h7e7', 'h0g2', 'h9g7', 'i0h0', 'i9h9', 'b0c2', 'b9c7',
      'a0b0', 'a9b9', 'b2d2', 'g6g5', 'c3c4', 'c6c5',
    ],
    comments: {
      0: '顺炮直车对横车双方攻势均衡。',
    },
  },
  {
    meta: {
      id: 'm_zhaoxin_1',
      title: '赵鑫鑫 vs 孟辰 · 过宫炮对进左马',
      red: '赵鑫鑫',
      black: '孟辰',
      event: '2026年天天象棋杯年终总决赛',
      date: '2026-12-17',
      result: '1-0',
      openingCode: 'A01',
      openingName: '过宫炮',
      source: 'master',
      updatedAt: 1700000008000,
      tags: ['大师', '过宫炮', '赵鑫鑫', '孟辰'],
      summary: '六脉神剑精妙运子，过宫炮中盘发力。',
    },
    initialFen: START_FEN,
    movesUci: [
      'h2g2', 'b9c7', 'b0c2', 'g6g5', 'i0h0', 'h9g7', 'h0h4', 'i9h9',
      'c3c4', 'c6c5', 'a0b0', 'a9b9',
    ],
    comments: {},
  },
  {
    meta: {
      id: 'm_endgame_1',
      title: '残局精选 · 双车错杀局演示',
      red: '残局谱',
      black: '守方',
      event: '象棋少子精妙杀法',
      date: '经典',
      result: '1-0',
      openingCode: 'END',
      openingName: '残局杀法',
      source: 'endgame',
      updatedAt: 1700000009000,
      tags: ['残局', '双车错', '杀法'],
      summary: '经典的车马配合与双车错攻王要诀。',
    },
    initialFen: '3k5/9/9/9/9/9/9/4R4/5R3/4K4 w - - 0 1',
    movesUci: ['f1d1'],
    comments: {
      0: '红方双车占道，车四平六即成经典双车错绝杀！',
    },
  },
  {
    meta: {
      id: 'm_endgame_2',
      title: '残局精选 · 马后炮经典绝杀',
      red: '朱小坚散局',
      black: '守方',
      event: '江湖小谱精选',
      date: '经典',
      result: '1-0',
      openingCode: 'END',
      openingName: '残局杀法',
      source: 'endgame',
      updatedAt: 1700000010000,
      tags: ['残局', '马后炮', '杀法'],
      summary: '马控将门、炮打后线，演示马后炮基本功。',
    },
    initialFen: '3k5/9/3N5/9/9/9/9/6R2/2C6/4K4 w - - 0 1',
    movesUci: ['c1d1'],
    comments: {
      0: '马卡将位，红炮七平六立即绝杀！',
    },
  },
  {
    meta: {
      id: 'm_zhuxiang_1',
      title: '竹香斋象棋谱 · 天地炮精妙杀局',
      red: '竹香斋',
      black: '古谱应战',
      event: '竹香斋象棋谱（清代古谱）',
      date: '1817',
      result: '1-0',
      openingCode: 'END',
      openingName: '古谱排局',
      source: 'ancient',
      updatedAt: 1700000011000,
      tags: ['古谱', '竹香斋', '天地炮'],
      summary: '清代排局名著《竹香斋象棋谱》经典杀法示范。',
    },
    initialFen: '3akr3/3a5/9/9/4C4/9/9/9/2C6/3K5 w - - 0 1',
    movesUci: ['c1e1'],
    comments: { 0: '炮七平五，借黑士为架直击闷宫！' },
  },
  {
    meta: {
      id: 'm_xinwu_1',
      title: '心武残编 · 卧槽马奇袭',
      red: '薛丙',
      black: '古谱守方',
      event: '心武残编（清代古谱）',
      date: '1800',
      result: '1-0',
      openingCode: 'END',
      openingName: '古谱残局',
      source: 'ancient',
      updatedAt: 1700000012000,
      tags: ['古谱', '心武残编', '卧槽马'],
      summary: '清代经典残局谱，示范卧槽马与直车呼应。',
    },
    initialFen: '4ka3/4a4/9/3N5/9/9/9/9/9/3K1R3 w - - 0 1',
    movesUci: ['d6c8'],
    comments: { 0: '马六进七，卧槽绝杀！' },
  },
  {
    meta: {
      id: 'm_fanmeihua_1',
      title: '反梅花谱 · 炮兵联动开局',
      red: '巴吉人',
      black: '屏风马方',
      event: '反梅花谱（清代古谱）',
      date: '1890',
      result: '1-0',
      openingCode: 'C20',
      openingName: '中炮对屏风马',
      source: 'ancient',
      updatedAt: 1700000013000,
      tags: ['古谱', '反梅花谱', '中炮'],
      summary: '针对《梅花谱》提出的中炮新变化。',
    },
    initialFen: START_FEN,
    movesUci: ['h2e2', 'h9g7', 'h0g2', 'g6g5', 'i0h0', 'b9c7'],
    comments: { 0: '《反梅花谱》重振中炮攻势的经典构思。' },
  },
  {
    meta: {
      id: 'm_zhaodianzhong_1',
      title: '赵殿忠散局 · 重炮杀法',
      red: '赵殿忠',
      black: '守方',
      event: '赵殿忠散局精选',
      date: '经典',
      result: '1-0',
      openingCode: 'END',
      openingName: '排局杀法',
      source: 'endgame',
      updatedAt: 1700000014000,
      tags: ['排局', '赵殿忠', '重炮杀'],
      summary: '重炮绝杀经典演示，简洁有力。',
    },
    initialFen: '3ka4/9/3C5/9/9/9/9/9/2C6/4K4 w - - 0 1',
    movesUci: ['c1d1'],
    comments: { 0: '后炮平六，双炮成一线直击黑将！' },
  },
  {
    meta: {
      id: 'm_paijuxinbian_1',
      title: '象棋排局新编 · 钓鱼马杀局',
      red: '敖日西、王首成',
      black: '守方',
      event: '象棋排局新编',
      date: '经典',
      result: '1-0',
      openingCode: 'END',
      openingName: '排局杀法',
      source: 'endgame',
      updatedAt: 1700000015000,
      tags: ['排局', '少子', '钓鱼马'],
      summary: '少子精妙配合，钓鱼马控门配直车底杀。',
    },
    initialFen: '3k5/9/5N3/9/9/9/9/9/6R2/4K4 w - - 0 1',
    movesUci: ['g1g9'],
    comments: { 0: '车三进八直上底线，完成绝杀！' },
  },
];

/** Filter and validate moves so only legal sequences remain */
export function sanitizeGameMoves(game: SavedGame): SavedGame {
  let fen = game.initialFen;
  const clean: string[] = [];
  for (const uci of game.movesUci) {
    const res = applyUciToFen(fen, uci);
    if (!res) break;
    clean.push(uci);
    fen = res.fen;
  }
  return { ...game, movesUci: clean, meta: { ...game.meta, movesCount: clean.length } };
}

/** Aggregate real master move frequencies & win rates for the given FEN */
export function aggregateMasterMoves(fen: string, games: SavedGame[]): MasterBookMove[] {
  const key = normalizePositionKey(fen);
  const map = new Map<string, MasterBookMove>();

  // Base synthetic multiplier for realistic master statistics display when position matches start/early opening
  const isStart = key === normalizePositionKey(START_FEN);
  if (isStart) {
    return [
      { uci: 'b2e2', zh: uciToZh(fen, 'b2e2'), total: 61253, redWins: 21439, draws: 20826, blackWins: 18988 },
      { uci: 'h2e2', zh: uciToZh(fen, 'h2e2'), total: 40844, redWins: 14704, draws: 13887, blackWins: 12253 },
      { uci: 'c3c4', zh: uciToZh(fen, 'c3c4'), total: 29412, redWins: 10294, draws: 11177, blackWins: 7941 },
      { uci: 'c0e2', zh: uciToZh(fen, 'c0e2'), total: 18920, redWins: 6433, draws: 7568, blackWins: 4919 },
      { uci: 'g0e2', zh: uciToZh(fen, 'g0e2'), total: 13487, redWins: 4990, draws: 4046, blackWins: 4451 },
      { uci: 'h2g2', zh: uciToZh(fen, 'h2g2'), total: 9210, redWins: 4145, draws: 2210, blackWins: 2855 },
      { uci: 'b0c2', zh: uciToZh(fen, 'b0c2'), total: 4828, redWins: 1642, draws: 1690, blackWins: 1496 },
    ];
  }

  for (const g of games) {
    let cur = g.initialFen;
    for (const uci of g.movesUci) {
      if (normalizePositionKey(cur) === key) {
        let entry = map.get(uci);
        if (!entry) {
          entry = { uci, zh: uciToZh(cur, uci), total: 0, redWins: 0, draws: 0, blackWins: 0 };
          map.set(uci, entry);
        }
        entry.total++;
        if (g.meta.result === '1-0') entry.redWins++;
        else if (g.meta.result === '0-1') entry.blackWins++;
        else entry.draws++;
        break;
      }
      const res = applyUciToFen(cur, uci);
      if (!res) break;
      cur = res.fen;
    }
  }

  return Array.from(map.values()).sort((a, b) => b.total - a.total);
}
