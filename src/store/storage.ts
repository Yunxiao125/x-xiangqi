import type {
  AppSettings,
  FeedbackEntry,
  Folder,
  MistakeItem,
  PlayStats,
  PuzzleItem,
  PuzzleSet,
  SavedGame,
  UiFont,
  UiFontColor,
  UiTheme,
  UserProfile,
} from '../types/xiangqi';
import { START_FEN } from '../core/board';

const VALID_UI_THEMES: UiTheme[] = ['bombarda', 'patronus', 'obsidian', 'light', 'dark'];
const VALID_UI_FONTS: UiFont[] = ['brush', 'magic', 'xiaowei', 'song', 'system'];
const VALID_UI_FCOLORS: UiFontColor[] = ['auto', 'gold', 'ice', 'silver'];

const KEYS = {
  settings: 'pkf_settings_v1',
  games: 'pkf_games_v1',
  folders: 'pkf_folders_v1',
  recent: 'pkf_recent_v1',
  bookmarks: 'pkf_bookmarks_v1',
  mistakes: 'pkf_mistakes_v1',
  customPuzzles: 'pkf_custom_puzzles_v1',
  puzzleSets: 'pkf_puzzle_sets_v1',
  playStats: 'pkf_play_stats_v1',
  feedback: 'pkf_feedback_v1',
  profile: 'pkf_profile_v1',
  tourDone: 'pkf_tour_done_v1',
  analyzeSession: 'pkf_session_analyze_v1',
  playSession: 'pkf_session_play_v1',
  jieqiSession: 'pkf_session_jieqi_v1',
  jieqiPlaySession: 'pkf_session_jieqi_play_v1',
};

export const DEFAULT_SETTINGS: AppSettings = {
  boardTheme: 'default',
  pieceTheme: 'default',
  pieceSize: 100,
  flipOpponentPieces: false,
  nightBoard: true,
  showCoords: true,
  showTime: false,
  bgAnalysis: 'none',
  bgMinimal: 'ink',
  bgPlay: 'ink',
  animDuration: 0.2,
  animStyle: 'slide',
  lastMoveMarker: 'halo',
  originMark: 'skin',
  haloColor: 'default',
  selectedPieceStyle: 'lift',
  threatHints: false,
  viewMode: 'standard',
  boardDimension: '2d',

  engineBackend: 'auto',
  speedPreset: 'balanced',
  threads: 2,
  hashMb: 128,
  multiPv: 3,
  rulePreset: 'asian',
  aiMoveTimeSec: 1,
  ponder: false,
  lookupCloudDb: true,
  lookupOnlineChessDb: false,
  showThinkingDetails: true,
  showScore: true,
  showDepth: true,
  showElapsed: true,
  showSpeed: true,
  showScoreRate: true,
  scoreRateStyle: 'percent',
  gradingThresholds: [3, 8, 15, 25],
  clearOnStop: false,
  thoroughTimeSec: 2,
  thoroughMaxDepth: 16,
  thoroughNodeLimit: 0,
  thoroughMaxMoves: 2,

  arrowStyle: 'standard',
  showBestArrows: true,
  showVarArrows: true,
  showDrawnArrows: false,
  showMoveMarks: true,
  showEvalBar: true,
  evalBarStyle: '3d',
  showMoveDots: true,

  layout: {
    boardPos: 'center',
    moveList: { visible: true, side: 'left' },
    moveDetail: { visible: true, side: 'left' },
    evalGraph: { visible: true, pos: 'left' },
    engine: { visible: true, side: 'right' },
    cloud: { visible: true, side: 'right' },
    navBarPos: 'under',
    hideVarJump: false,
  },
  cloudTab: 'cloud',
  showJieqiEntry: true,
  tapFlipAction: 'rotate',
  autoPlayIntervalSec: 1.5,
  autoPlayNextGame: false,
  autoPlayOnBranch: 'keep',
  pickVarInNavBar: false,
  showAnalysisInMoveList: true,
  savePrompt: true,
  rotateForBlackGames: true,

  enableShortcuts: true,

  appearance: 'dark',
  accent: 'azure',
  uiTheme: 'bombarda',
  uiFont: 'brush',
  uiFontColor: 'auto',
  textSize: 100,
  textWeight: 'regular',
  language: 'zh-CN',
  keepScreenOn: 'analyzing',

  moveSound: true,
  readMovesAloud: false,
  readComments: false,
  speechRate: 1.05,
};

export const DEFAULT_PROFILE: UserProfile = {
  nickname: '本地棋友',
  avatarColor: '#1677ff',
  bio: '本地完全解锁版 · 所有数据保存在本机浏览器',
  mateRating: 1520,
  puzzlesSolved: 0,
  puzzleStreak: 0,
  gamesAnalyzed: 0,
};

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // quota fallback
  }
}

export const storage = {
  loadSettings(): AppSettings {
    const saved = readJson<Partial<AppSettings>>(KEYS.settings, {});
    let st = '';
    let sf = '';
    let sc = '';
    try {
      st = localStorage.getItem('site_theme') || '';
      sf = localStorage.getItem('site_font') || '';
      sc = localStorage.getItem('site_fcolor') || '';
    } catch {
      // ignore storage errors
    }
    const uiTheme: UiTheme =
      saved.uiTheme && VALID_UI_THEMES.includes(saved.uiTheme)
        ? saved.uiTheme
        : VALID_UI_THEMES.includes(st as UiTheme)
          ? (st as UiTheme)
          : DEFAULT_SETTINGS.uiTheme;
    const uiFont: UiFont =
      saved.uiFont && VALID_UI_FONTS.includes(saved.uiFont)
        ? saved.uiFont
        : VALID_UI_FONTS.includes(sf as UiFont)
          ? (sf as UiFont)
          : DEFAULT_SETTINGS.uiFont;
    const uiFontColor: UiFontColor =
      saved.uiFontColor && VALID_UI_FCOLORS.includes(saved.uiFontColor)
        ? saved.uiFontColor
        : VALID_UI_FCOLORS.includes(sc as UiFontColor)
          ? (sc as UiFontColor)
          : DEFAULT_SETTINGS.uiFontColor;
    return {
      ...DEFAULT_SETTINGS,
      ...saved,
      uiTheme,
      uiFont,
      uiFontColor,
      layout: { ...DEFAULT_SETTINGS.layout, ...(saved.layout || {}) },
    };
  },
  saveSettings(s: AppSettings) {
    writeJson(KEYS.settings, s);
  },

  loadFolders(): Folder[] {
    return readJson<Folder[]>(KEYS.folders, [{ id: 'uncategorized', name: '未分类', createdAt: 1 }]);
  },
  saveFolders(f: Folder[]) {
    writeJson(KEYS.folders, f);
  },

  loadGames(): SavedGame[] {
    return readJson<SavedGame[]>(KEYS.games, []);
  },
  saveGames(g: SavedGame[]) {
    writeJson(KEYS.games, g);
  },
  upsertGame(game: SavedGame) {
    const all = storage.loadGames();
    const idx = all.findIndex((x) => x.meta.id === game.meta.id);
    if (idx !== -1) all[idx] = game;
    else all.unshift(game);
    storage.saveGames(all);
  },
  deleteGame(id: string) {
    storage.saveGames(storage.loadGames().filter((x) => x.meta.id !== id));
  },

  loadRecentIds(): string[] {
    return readJson<string[]>(KEYS.recent, []);
  },
  pushRecent(id: string) {
    const list = [id, ...storage.loadRecentIds().filter((x) => x !== id)].slice(0, 30);
    writeJson(KEYS.recent, list);
  },

  loadBookmarkIds(): string[] {
    return readJson<string[]>(KEYS.bookmarks, []);
  },
  toggleBookmark(id: string): boolean {
    const list = storage.loadBookmarkIds();
    const exists = list.includes(id);
    const next = exists ? list.filter((x) => x !== id) : [id, ...list];
    writeJson(KEYS.bookmarks, next);
    return !exists;
  },

  loadMistakes(): MistakeItem[] {
    return readJson<MistakeItem[]>(KEYS.mistakes, [
      {
        id: 'mk_sample_1',
        title: '例题 · 马后炮绝杀识别',
        fen: '3k5/9/3N5/9/9/9/9/6R2/2C6/4K4 w - - 0 1',
        bestUci: 'c1d1',
        bestZh: '炮七平六',
        note: '遇到马卡将门时优先观察平移成马后炮的杀招。',
        source: 'manual',
        status: 'new',
        reps: 0,
        createdAt: Date.now() - 86400000,
      },
    ]);
  },
  saveMistakes(m: MistakeItem[]) {
    writeJson(KEYS.mistakes, m);
  },
  addMistake(item: Omit<MistakeItem, 'id' | 'createdAt' | 'reps' | 'status'>) {
    const list = storage.loadMistakes();
    list.unshift({
      ...item,
      id: `mk_${Date.now().toString(36)}`,
      status: 'new',
      reps: 0,
      createdAt: Date.now(),
    });
    storage.saveMistakes(list);
  },

  loadPuzzleSets(): PuzzleSet[] {
    return readJson<PuzzleSet[]>(KEYS.puzzleSets, [
      { id: 'set_default', name: '收藏杀局', description: '从分析界面或对弈中保存的杀法题目', createdAt: Date.now() },
    ]);
  },
  savePuzzleSets(s: PuzzleSet[]) {
    writeJson(KEYS.puzzleSets, s);
  },

  loadCustomPuzzles(): PuzzleItem[] {
    return readJson<PuzzleItem[]>(KEYS.customPuzzles, []);
  },
  saveCustomPuzzles(p: PuzzleItem[]) {
    writeJson(KEYS.customPuzzles, p);
  },

  loadPlayStats(): PlayStats {
    return readJson<PlayStats>(KEYS.playStats, { wins: 0, losses: 0, draws: 0 });
  },
  savePlayStats(st: PlayStats) {
    writeJson(KEYS.playStats, st);
  },

  loadFeedback(): FeedbackEntry[] {
    return readJson<FeedbackEntry[]>(KEYS.feedback, []);
  },
  saveFeedback(list: FeedbackEntry[]) {
    writeJson(KEYS.feedback, list);
  },

  loadProfile(): UserProfile {
    return { ...DEFAULT_PROFILE, ...readJson<Partial<UserProfile>>(KEYS.profile, {}) };
  },
  saveProfile(p: UserProfile) {
    writeJson(KEYS.profile, p);
  },

  isTourDone(): boolean {
    return localStorage.getItem(KEYS.tourDone) === '1';
  },
  setTourDone() {
    localStorage.setItem(KEYS.tourDone, '1');
  },

  exportAllBackup(): string {
    const bundle: Record<string, unknown> = { exportedAt: new Date().toISOString(), app: 'xiangqiai-local' };
    for (const [k, storageKey] of Object.entries(KEYS)) {
      const raw = localStorage.getItem(storageKey);
      if (raw) {
        try { bundle[k] = JSON.parse(raw); } catch { bundle[k] = raw; }
      }
    }
    return JSON.stringify(bundle, null, 2);
  },

  importAllBackup(jsonStr: string): boolean {
    try {
      const data = JSON.parse(jsonStr);
      if (!data || typeof data !== 'object') return false;
      for (const [k, storageKey] of Object.entries(KEYS)) {
        if (k in data) {
          if (typeof data[k] === 'string') localStorage.setItem(storageKey, data[k]);
          else writeJson(storageKey, data[k]);
        }
      }
      return true;
    } catch {
      return false;
    }
  },

  clearAllLocalData() {
    Object.values(KEYS).forEach((k) => localStorage.removeItem(k));
  },

  loadSession<T>(key: 'analyzeSession' | 'playSession' | 'jieqiSession' | 'jieqiPlaySession'): T | null {
    return readJson<T | null>(KEYS[key], null);
  },
  saveSession(key: 'analyzeSession' | 'playSession' | 'jieqiSession' | 'jieqiPlaySession', value: unknown) {
    writeJson(KEYS[key], value);
  },
  clearSession(key: 'analyzeSession' | 'playSession' | 'jieqiSession' | 'jieqiPlaySession') {
    try { localStorage.removeItem(KEYS[key]); } catch { /* ignore */ }
  },

  createStarterGame(): SavedGame {
    return {
      meta: {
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
      },
      initialFen: START_FEN,
      movesUci: [],
    };
  },
};
