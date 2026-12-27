export type Side = 'w' | 'b'; // 'w' = Red (红), 'b' = Black (黑)
export type PieceType = 'k' | 'a' | 'b' | 'n' | 'r' | 'c' | 'p';

export interface Piece {
  side: Side;
  type: PieceType;
  /** Used in Jieqi mode: true means hidden face-down */
  hidden?: boolean;
  /** Original starting slot type for unrevealed Jieqi pieces */
  slotType?: PieceType;
}

export type BoardGrid = (Piece | null)[][]; // [10][9], row 0 = Black back rank, row 9 = Red back rank

export interface Pos {
  r: number;
  c: number;
}

export interface Move {
  from: Pos;
  to: Pos;
  captured?: Piece | null;
  /** For Jieqi reveals */
  revealedType?: PieceType;
}

export interface ParsedFen {
  grid: BoardGrid;
  side: Side;
  halfmove: number;
  fullmove: number;
}

export type MoveMark = 'brilliant' | 'great' | 'good' | 'book' | 'inaccuracy' | 'mistake' | 'blunder';

export interface EngineLine {
  multipv: number;
  depth: number;
  seldepth?: number;
  scoreType: 'cp' | 'mate';
  /** Score from Red's perspective (+ = Red better, - = Black better) */
  score: number;
  timeMs: number;
  nodes: number;
  nps: number;
  wdl?: [number, number, number]; // [redWin, draw, blackWin] per mille (0..1000)
  pv: string[]; // UCI moves e.g. ['b2e2', 'b9c7']
  pvZh?: string[];
}

export interface NodeAnalysis {
  bestMove?: string;
  scoreType: 'cp' | 'mate';
  score: number; // from Red's perspective
  wdl?: [number, number, number];
  depth: number;
  lossPct?: number; // win-rate loss for side that moved
  mark?: MoveMark;
  topLines?: EngineLine[];
}

export interface MoveNode {
  id: string;
  parentId: string | null;
  childrenIds: string[];
  uci: string; // '' for root
  zh: string; // e.g. '炮八平五'
  iccs: string; // e.g. 'C8=5'
  fen: string;
  sideJustMoved: Side | null;
  comment: string;
  openingCode?: string;
  openingName?: string;
  isBook?: boolean;
  analysis?: NodeAnalysis;
  captured?: Piece | null;
  /** Jieqi snapshot (hidden states) */
  jieqiReveal?: { r: number; c: number; type: PieceType };
  jieqiPoolAfter?: { w: Record<PieceType, number>; b: Record<PieceType, number> };
}

export interface GameTree {
  rootId: string;
  nodes: Record<string, MoveNode>;
  currentId: string;
}

export interface GameMeta {
  id: string;
  title: string;
  red: string;
  black: string;
  event: string;
  date: string;
  result: '1-0' | '0-1' | '1/2-1/2' | '*';
  openingCode?: string;
  openingName?: string;
  folderId?: string;
  source?: 'local' | 'master' | 'ancient' | 'endgame' | 'import';
  updatedAt: number;
  isBookmarked?: boolean;
  movesCount?: number;
  initialFen?: string;
  tags?: string[];
  summary?: string;
}

export interface SavedGame {
  meta: GameMeta;
  initialFen: string;
  movesUci: string[];
  comments?: Record<number, string>;
  tree?: GameTree;
}

export interface Folder {
  id: string;
  name: string;
  createdAt: number;
}

export interface PuzzleItem {
  id: string;
  title: string;
  category: 'mate' | 'tactic' | 'custom';
  pattern: string; // e.g. '卧槽马'
  pieceTag: 'horse' | 'cannon' | 'rook' | 'pawn' | 'other';
  difficulty: 'easy' | 'normal' | 'hard';
  length: number; // moves to mate / solve
  fen: string;
  solution: string[]; // alternating UCI moves starting with side to move
  hint: string;
  description: string;
  setId?: string;
}

export interface PuzzleSet {
  id: string;
  name: string;
  description: string;
  createdAt: number;
}

export interface MistakeItem {
  id: string;
  title: string;
  fen: string;
  bestUci: string;
  bestZh: string;
  playedUci?: string;
  playedZh?: string;
  note: string;
  source: 'analysis' | 'puzzle' | 'manual';
  status: 'new' | 'learning' | 'mastered';
  reps: number;
  lastReviewAt?: number;
  createdAt: number;
}

export interface FeedbackEntry {
  id: string;
  text: string;
  contact: string;
  includeDeviceInfo: boolean;
  deviceInfo?: string;
  images: string[]; // data URLs
  createdAt: number;
}

export type RulePreset = 'asian' | 'chinese' | 'tiantian' | 'allow-chase' | 'allow-all';
export type SpeedPreset = 'eco' | 'balanced' | 'fastest' | 'custom';
export type BoardTheme =
  | 'default'
  | 'plain'
  | 'birch'
  | 'kraft'
  | 'green'
  | 'taichi'
  | 'rosewood'
  | 'metal'
  | 'jade'
  | 'bamboo'
  | 'paper'
  | 'midnight';
export type PieceTheme =
  | 'default'
  | 'jade'
  | 'ivory'
  | 'agate'
  | 'redblue'
  | 'bronze'
  | 'celadon'
  | 'minimal';
export type BgTheme = 'none' | 'ink' | 'wood' | 'paper' | 'slate';
export type ArrowStyle = 'standard' | 'sharp' | 'dart' | 'line' | 'bold';
export type AccentTheme = 'azure' | 'jade' | 'maple' | 'sandalwood' | 'ink';
export type UiTheme = 'bombarda' | 'patronus' | 'obsidian' | 'light' | 'dark';
export type UiFont = 'brush' | 'magic' | 'xiaowei' | 'song' | 'system';
export type UiFontColor = 'auto' | 'gold' | 'ice' | 'silver';
export type Language = 'zh-CN' | 'zh-TW' | 'en' | 'vi';

export interface PanelLayout {
  boardPos: 'center' | 'left' | 'right';
  moveList: { visible: boolean; side: 'left' | 'right' };
  moveDetail: { visible: boolean; side: 'left' | 'right' };
  evalGraph: { visible: boolean; pos: 'left' | 'right' | 'under' };
  engine: { visible: boolean; side: 'left' | 'right' };
  cloud: { visible: boolean; side: 'left' | 'right' };
  navBarPos: 'under' | 'right' | 'movelist';
  hideVarJump: boolean;
}

export interface AppSettings {
  // Board, pieces & background
  boardTheme: BoardTheme;
  pieceTheme: PieceTheme;
  pieceSize: number; // 80..115
  flipOpponentPieces: boolean;
  nightBoard: boolean;
  showCoords: boolean;
  showTime: boolean;
  bgAnalysis: BgTheme;
  bgMinimal: BgTheme;
  bgPlay: BgTheme;
  animDuration: number; // 0..0.6 s
  animStyle: 'slide' | 'snap' | 'arc';
  lastMoveMarker: 'halo' | 'border' | 'dot' | 'none';
  originMark: 'skin' | 'reticle' | 'dot' | 'none';
  haloColor: 'default' | 'azure' | 'gold' | 'jade';
  selectedPieceStyle: 'lift' | 'glow' | 'ring';
  threatHints: boolean;
  viewMode: 'standard' | 'minimal';
  boardDimension: '2d' | '3d';

  // AI analysis & moves
  engineBackend: 'auto' | 'native' | 'wasm' | 'js';
  speedPreset: SpeedPreset;
  threads: number;
  hashMb: number;
  multiPv: number;
  rulePreset: RulePreset;
  aiMoveTimeSec: number;
  ponder: boolean;
  lookupCloudDb: boolean;
  lookupOnlineChessDb: boolean;
  showThinkingDetails: boolean;
  showScore: boolean;
  showDepth: boolean;
  showElapsed: boolean;
  showSpeed: boolean;
  showScoreRate: boolean;
  scoreRateStyle: 'percent' | 'wdl';
  gradingThresholds: [number, number, number, number]; // inaccuracy, mistake, blunder, severe
  clearOnStop: boolean;
  thoroughTimeSec: number;
  thoroughMaxDepth: number;
  thoroughNodeLimit: number;
  thoroughMaxMoves: number;

  // Arrows & marks
  arrowStyle: ArrowStyle;
  showBestArrows: boolean;
  showVarArrows: boolean;
  showDrawnArrows: boolean;
  showMoveMarks: boolean;
  showEvalBar: boolean;
  evalBarStyle: '3d' | 'flat';
  showMoveDots: boolean;

  // Interface
  layout: PanelLayout;
  cloudTab: 'cloud' | 'masters';
  showJieqiEntry: boolean;
  tapFlipAction: 'rotate' | 'mirror';
  autoPlayIntervalSec: number;
  autoPlayNextGame: boolean;
  autoPlayOnBranch: 'keep' | 'pause';
  pickVarInNavBar: boolean;
  showAnalysisInMoveList: boolean;
  savePrompt: boolean;
  rotateForBlackGames: boolean;

  // Shortcuts
  enableShortcuts: boolean;

  // Display & language
  appearance: 'system' | 'light' | 'dark';
  accent: AccentTheme;
  uiTheme: UiTheme;
  uiFont: UiFont;
  uiFontColor: UiFontColor;
  textSize: number; // 85..120
  textWeight: 'regular' | 'medium';
  language: Language;
  keepScreenOn: 'analyzing' | 'always' | 'off';

  // Sound & vibration
  moveSound: boolean;
  readMovesAloud: boolean;
  readComments: boolean;
  speechRate: number;
}

export interface PlayStats {
  wins: number;
  losses: number;
  draws: number;
}

export interface UserProfile {
  nickname: string;
  avatarColor: string;
  bio: string;
  mateRating: number;
  puzzlesSolved: number;
  puzzleStreak: number;
  gamesAnalyzed: number;
  dailySolvedDate?: string;
}

export interface CloudBookMove {
  uci: string;
  zh: string;
  score: number; // Red perspective cp
  rank: number;
  source: 'book' | 'engine' | 'online';
  note?: string;
}

export interface MasterBookMove {
  uci: string;
  zh: string;
  total: number;
  redWins: number;
  draws: number;
  blackWins: number;
}
