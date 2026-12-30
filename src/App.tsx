import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Box,
  Keyboard,
  Trophy,
  Clock,
  Lightbulb,
  Maximize2,
  Minimize2,
} from 'lucide-react';
import type {
  AppSettings,
  FeedbackEntry,
  Folder,
  GameMeta,
  GameTree,
  MistakeItem,
  PlayStats,
  PuzzleItem,
  PuzzleSet,
  SavedGame,
  UserProfile,
} from './types/xiangqi';
import { START_FEN } from './core/board';
import { buildTreeFromMoves, createRootTree } from './core/tree';
import { parseAnyGameText } from './core/formats';
import { engineClient, type EngineStateEvent } from './core/engineClient';
import { applyInkTheme, registerInkThemeBridge } from './core/inkTheme';
import { BUILTIN_MASTER_GAMES, sanitizeGameMoves } from './data/masterGames';
import { storage } from './store/storage';
import { NavRail, type RouteId } from './components/NavRail';
import { ThemeSwitcher } from './components/ThemeSwitcher';
import { AnalyzePage } from './pages/AnalyzePage';
import { PlayPage } from './pages/PlayPage';
import { LibraryPage } from './pages/LibraryPage';
import { PuzzlesPage } from './pages/PuzzlesPage';
import { MistakesPage } from './pages/MistakesPage';
import { JieqiPage } from './pages/JieqiPage';
import { JieqiPlayPage } from './pages/JieqiPlayPage';
import { FeedbackPage, MePage, SettingsPage } from './pages/FeedbackMePages';
import {
  AppearancePopover,
  ChessClockModal,
  ShortcutsModal,
  TournamentModal,
} from './components/UtilityModals';
import { OnboardingTour } from './components/Modals';

function parseHashRoute(): { route: RouteId; searchParams: URLSearchParams } {
  const hash = window.location.hash || '#/';
  const clean = hash.startsWith('#') ? hash.slice(1) : hash;
  const [pathPart, qPart] = clean.split('?');
  const p = (pathPart || '/').toLowerCase();
  const params = new URLSearchParams(qPart || '');
  if (p.startsWith('/play')) return { route: 'play', searchParams: params };
  if (p.startsWith('/records')) return { route: 'records', searchParams: params };
  if (p.startsWith('/puzzles')) return { route: 'puzzles', searchParams: params };
  if (p.startsWith('/study')) return { route: 'study', searchParams: params };
  if (p.startsWith('/jieqi/play')) return { route: 'jieqi-play', searchParams: params };
  if (p.startsWith('/jieqi')) return { route: 'jieqi', searchParams: params };
  if (p.startsWith('/feedback')) return { route: 'feedback', searchParams: params };
  if (p.startsWith('/me')) return { route: 'me', searchParams: params };
  if (p.startsWith('/settings')) return { route: 'settings', searchParams: params };
  return { route: 'analyze', searchParams: params };
}

export function App() {
  const [route, setRoute] = useState<RouteId>(() => parseHashRoute().route);
  const [settings, setSettings] = useState<AppSettings>(() => storage.loadSettings());
  const [localGames, setLocalGames] = useState<SavedGame[]>(() => storage.loadGames());
  const [folders, setFolders] = useState<Folder[]>(() => storage.loadFolders());
  const [recentIds, setRecentIds] = useState<string[]>(() => storage.loadRecentIds());
  const [bookmarkIds, setBookmarkIds] = useState<string[]>(() => storage.loadBookmarkIds());
  const [mistakes, setMistakes] = useState<MistakeItem[]>(() => storage.loadMistakes());
  const [customPuzzles, setCustomPuzzles] = useState<PuzzleItem[]>(() => storage.loadCustomPuzzles());
  const [puzzleSets, setPuzzleSets] = useState<PuzzleSet[]>(() => storage.loadPuzzleSets());
  const [playStats, setPlayStats] = useState<PlayStats>(() => storage.loadPlayStats());
  const [feedbackList, setFeedbackList] = useState<FeedbackEntry[]>(() => storage.loadFeedback());
  const [profile, setProfile] = useState<UserProfile>(() => storage.loadProfile());

  const [tree, setTree] = useState<GameTree>(() => {
    const { searchParams } = parseHashRoute();
    const fen = searchParams.get('fen');
    const moves = searchParams.get('moves');
    if (fen || moves) {
      const parsed = parseAnyGameText(window.location.hash);
      return buildTreeFromMoves(parsed.fen || START_FEN, parsed.moves);
    }
    const saved = storage.loadSession<{ tree?: GameTree; meta?: GameMeta }>('analyzeSession');
    if (saved?.tree && saved.tree.rootId && saved.tree.nodes && saved.tree.nodes[saved.tree.currentId]) {
      return saved.tree;
    }
    return createRootTree(START_FEN);
  });

  const [meta, setMeta] = useState<GameMeta>(() => {
    const { searchParams } = parseHashRoute();
    if (!searchParams.get('fen') && !searchParams.get('moves')) {
      const saved = storage.loadSession<{ tree?: GameTree; meta?: GameMeta }>('analyzeSession');
      if (saved?.meta?.id) return saved.meta;
    }
    return {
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
    };
  });

  const [engineState, setEngineState] = useState<EngineStateEvent>(() => engineClient.getState());
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [popover, setPopover] = useState<{ kind: 'view' | 'help' | 'appearance'; anchor: DOMRect } | null>(null);
  const [showClock, setShowClock] = useState(false);
  const [showTournament, setShowTournament] = useState(false);
  const [showShortcuts, setShowShortcuts] = useState(false);
  const [showTour, setShowTour] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [libSearchFen, setLibSearchFen] = useState<string | undefined>(undefined);
  const [playStartFen, setPlayStartFen] = useState<string | undefined>(undefined);

  const masterGames = useMemo(() => BUILTIN_MASTER_GAMES.map(sanitizeGameMoves), []);
  const allGames = useMemo(() => [...localGames, ...masterGames], [localGames, masterGames]);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((cur) => (cur === msg ? null : cur));
    }, 2600);
  }, []);

  // Init AI engine on mount
  useEffect(() => {
    const unsub = engineClient.onState(setEngineState);
    engineClient.init(settings.engineBackend);
    return unsub;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const themeStateRef = useRef({
    theme: settings.uiTheme,
    font: settings.uiFont,
    fcolor: settings.uiFontColor,
  });

  // Apply Ink Studio / Classic theme, font, glow color & accent
  useEffect(() => {
    themeStateRef.current = {
      theme: settings.uiTheme,
      font: settings.uiFont,
      fcolor: settings.uiFontColor,
    };
    applyInkTheme(settings.uiTheme, settings.uiFont, settings.uiFontColor);
    document.documentElement.setAttribute('data-accent', settings.accent);
    const minimalActive = settings.viewMode === 'minimal' && (route === 'analyze' || route === 'jieqi');
    document.documentElement.setAttribute('data-minimal', minimalActive ? 'true' : 'false');
  }, [settings.uiTheme, settings.uiFont, settings.uiFontColor, settings.accent, settings.viewMode, route]);

  // Register global window.InkTheme API bridge
  useEffect(() => {
    registerInkThemeBridge(themeStateRef, (patch) => {
      setSettings((prev) => {
        const next = { ...prev, ...patch };
        storage.saveSettings(next);
        return next;
      });
    });
  }, []);

  // Persist current Xiangqi analysis tree & meta synchronously so switching or refreshing never loses moves
  useEffect(() => {
    storage.saveSession('analyzeSession', { tree, meta });
  }, [tree, meta]);

  // Show onboarding tour on first load if desired (non-blocking)
  useEffect(() => {
    if (!storage.isTourDone()) {
      setShowTour(true);
    }
  }, []);

  // Hash navigation sync
  useEffect(() => {
    const onHash = () => setRoute(parseHashRoute().route);
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  const navigate = useCallback((r: RouteId) => {
    const map: Record<RouteId, string> = {
      analyze: '#/',
      play: '#/play',
      records: '#/records',
      puzzles: '#/puzzles',
      study: '#/study',
      jieqi: '#/jieqi',
      'jieqi-play': '#/jieqi/play',
      feedback: '#/feedback',
      me: '#/me',
      settings: '#/settings',
    };
    window.location.hash = map[r];
    setRoute(r);
  }, []);

  const updateSettings = useCallback((patch: Partial<AppSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      storage.saveSettings(next);
      return next;
    });
  }, []);

  const reloadLocalData = useCallback(() => {
    setSettings(storage.loadSettings());
    setLocalGames(storage.loadGames());
    setFolders(storage.loadFolders());
    setRecentIds(storage.loadRecentIds());
    setBookmarkIds(storage.loadBookmarkIds());
    setMistakes(storage.loadMistakes());
    setCustomPuzzles(storage.loadCustomPuzzles());
    setPuzzleSets(storage.loadPuzzleSets());
    setPlayStats(storage.loadPlayStats());
    setFeedbackList(storage.loadFeedback());
    setProfile(storage.loadProfile());
  }, []);

  const handleOpenGame = (g: SavedGame) => {
    const built = g.tree || buildTreeFromMoves(g.initialFen, g.movesUci, g.comments);
    setTree(built);
    setMeta(g.meta);
    storage.pushRecent(g.meta.id);
    setRecentIds(storage.loadRecentIds());
    navigate('analyze');
    showToast(`已打开：${g.meta.title}`);
  };

  return (
    <div className="app-shell">
      <NavRail
        route={route}
        onNavigate={(r) => {
          if (r === 'play') setPlayStartFen(undefined);
          navigate(r);
        }}
        settings={settings}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        onOpenPopover={(kind, anchor) => setPopover({ kind, anchor })}
      />

      <ThemeSwitcher settings={settings} onUpdate={updateSettings} />

      {route === 'analyze' && (
        <AnalyzePage
          tree={tree}
          meta={meta}
          onTreeChange={setTree}
          onMetaChange={setMeta}
          allGames={allGames}
          settings={settings}
          engineState={engineState}
          onUpdateSettings={updateSettings}
          onSaveGame={(g) => {
            storage.upsertGame(g);
            setLocalGames(storage.loadGames());
          }}
          onBatchSaveGames={(gs) => {
            const cur = storage.loadGames();
            const merged = [...gs, ...cur];
            storage.saveGames(merged);
            setLocalGames(merged);
          }}
          onSaveMistake={(item) => {
            storage.addMistake(item);
            setMistakes(storage.loadMistakes());
          }}
          onSavePuzzle={(fen, title, bestUci) => {
            const pz: PuzzleItem = {
              id: `cpz_${Date.now().toString(36)}`,
              title,
              category: 'custom',
              pattern: '自定义',
              pieceTag: 'other',
              difficulty: 'normal',
              length: 1,
              fen,
              solution: bestUci ? [bestUci] : [],
              hint: bestUci || '开启引擎分析查看最佳着法',
              description: '从分析界面保存的局面',
              setId: 'set_default',
            };
            const next = [pz, ...customPuzzles];
            storage.saveCustomPuzzles(next);
            setCustomPuzzles(next);
          }}
          onToggleBookmark={() => {
            storage.toggleBookmark(meta.id);
            setBookmarkIds(storage.loadBookmarkIds());
          }}
          onOpenLibrary={(fen) => {
            setLibSearchFen(fen);
            navigate('records');
          }}
          onPlayFromHere={(fen) => {
            setPlayStartFen(fen);
            navigate('play');
          }}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
          onToast={showToast}
          onGameAnalyzed={() => {
            const nextP = { ...profile, gamesAnalyzed: profile.gamesAnalyzed + 1 };
            storage.saveProfile(nextP);
            setProfile(nextP);
          }}
        />
      )}

      {route === 'play' && (
        <PlayPage
          initialFen={playStartFen}
          settings={settings}
          stats={playStats}
          onUpdateStats={(st) => {
            storage.savePlayStats(st);
            setPlayStats(st);
          }}
          onBack={() => navigate('analyze')}
          onAnalyzeGame={(fen, moves) => {
            setTree(buildTreeFromMoves(fen, moves));
            navigate('analyze');
          }}
          onToast={showToast}
        />
      )}

      {route === 'records' && (
        <LibraryPage
          localGames={localGames}
          masterGames={masterGames}
          folders={folders}
          recentIds={recentIds}
          bookmarkIds={bookmarkIds}
          initialSearchFen={libSearchFen}
          onClearSearchFen={() => setLibSearchFen(undefined)}
          onOpenGame={handleOpenGame}
          onDeleteLocalGame={(id) => {
            storage.deleteGame(id);
            setLocalGames(storage.loadGames());
            showToast('已删除本地棋谱');
          }}
          onToggleBookmark={(id) => {
            storage.toggleBookmark(id);
            setBookmarkIds(storage.loadBookmarkIds());
          }}
          onCreateFolder={(name) => {
            const next = [...folders, { id: `fld_${Date.now().toString(36)}`, name, createdAt: Date.now() }];
            storage.saveFolders(next);
            setFolders(next);
            showToast(`已创建文件夹「${name}」`);
          }}
          onDeleteFolder={(id) => {
            const next = folders.filter((f) => f.id !== id);
            storage.saveFolders(next);
            setFolders(next);
          }}
          onGoPuzzles={() => navigate('puzzles')}
          onToast={showToast}
        />
      )}

      {route === 'puzzles' && (
        <PuzzlesPage
          customPuzzles={customPuzzles}
          puzzleSets={puzzleSets}
          profile={profile}
          settings={settings}
          onUpdateProfile={(p) => {
            storage.saveProfile(p);
            setProfile(p);
          }}
          onCreateSet={(name) => {
            const next = [...puzzleSets, { id: `set_${Date.now()}`, name, description: '自定义题集', createdAt: Date.now() }];
            storage.savePuzzleSets(next);
            setPuzzleSets(next);
            showToast(`已创建题集「${name}」`);
          }}
          onDeleteCustomPuzzle={(id) => {
            const next = customPuzzles.filter((p) => p.id !== id);
            storage.saveCustomPuzzles(next);
            setCustomPuzzles(next);
          }}
          onAddMistake={(item) => {
            storage.addMistake(item);
            setMistakes(storage.loadMistakes());
          }}
          onAnalyzeFen={(fen) => {
            setTree(createRootTree(fen));
            navigate('analyze');
          }}
          onBack={() => navigate('analyze')}
          onToast={showToast}
        />
      )}

      {route === 'study' && (
        <MistakesPage
          mistakes={mistakes}
          onUpdateMistakes={(next) => {
            storage.saveMistakes(next);
            setMistakes(next);
          }}
          onAnalyzeFen={(fen) => {
            setTree(createRootTree(fen));
            navigate('analyze');
          }}
          onBack={() => navigate('analyze')}
        />
      )}

      {route === 'jieqi' && (
        <JieqiPage
          settings={settings}
          onUpdateSettings={updateSettings}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
          onToast={showToast}
        />
      )}

      {route === 'jieqi-play' && (
        <JieqiPlayPage
          settings={settings}
          onBack={() => navigate('jieqi')}
          onToast={showToast}
        />
      )}

      {route === 'feedback' && (
        <FeedbackPage
          entries={feedbackList}
          onSubmit={(entry) => {
            const next = [entry, ...feedbackList];
            storage.saveFeedback(next);
            setFeedbackList(next);
          }}
          onDelete={(id) => {
            const next = feedbackList.filter((x) => x.id !== id);
            storage.saveFeedback(next);
            setFeedbackList(next);
          }}
          onBack={() => navigate('analyze')}
          onToast={showToast}
        />
      )}

      {route === 'me' && (
        <MePage
          profile={profile}
          localGamesCount={localGames.length}
          mistakesCount={mistakes.length}
          playStats={playStats}
          onUpdateProfile={(p) => {
            storage.saveProfile(p);
            setProfile(p);
          }}
          onDataChanged={reloadLocalData}
          onBack={() => navigate('analyze')}
          onToast={showToast}
        />
      )}

      {route === 'settings' && (
        <SettingsPage
          settings={settings}
          engineState={engineState}
          onUpdate={updateSettings}
          onSwitchEngineBackend={(b) => {
            updateSettings({ engineBackend: b });
            engineClient.init(b);
            showToast(`正在切换引擎模式：${b}`);
          }}
          onBack={() => navigate('analyze')}
          onToast={showToast}
        />
      )}

      {/* View Popover */}
      {popover?.kind === 'view' && (
        <>
          <div style={{ position: 'fixed', inset: 0, zIndex: 170 }} onClick={() => setPopover(null)} />
          <div className="popover-card" style={{ top: Math.min(window.innerHeight - 200, popover.anchor.top), left: popover.anchor.right + 8, width: 210 }}>
            <div style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 6 }}>视图模式</div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6, marginBottom: 10 }}>
              <button className={`btn btn-sm ${settings.viewMode === 'standard' ? 'btn-primary' : ''}`} onClick={() => updateSettings({ viewMode: 'standard' })}>
                <Minimize2 size={13} /> 标准
              </button>
              <button className={`btn btn-sm ${settings.viewMode === 'minimal' ? 'btn-primary' : ''}`} onClick={() => updateSettings({ viewMode: 'minimal' })}>
                <Maximize2 size={13} /> 极简
              </button>
            </div>
            <div style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 6 }}>棋盘维度</div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
              <button className={`btn btn-sm ${settings.boardDimension === '2d' ? 'btn-primary' : ''}`} onClick={() => updateSettings({ boardDimension: '2d' })}>
                平面 2D
              </button>
              <button className={`btn btn-sm ${settings.boardDimension === '3d' ? 'btn-primary' : ''}`} onClick={() => updateSettings({ boardDimension: '3d' })}>
                <Box size={13} /> 立体 3D
              </button>
            </div>
          </div>
        </>
      )}

      {/* Help Popover */}
      {popover?.kind === 'help' && (
        <>
          <div style={{ position: 'fixed', inset: 0, zIndex: 170 }} onClick={() => setPopover(null)} />
          <div className="popover-card" style={{ bottom: Math.max(12, window.innerHeight - popover.anchor.bottom), left: popover.anchor.right + 8, width: 210 }}>
            <button className="ctx-item" onClick={() => { setPopover(null); showToast('在「视图」中切换 3D 棋盘（快捷键 3）'); }}>
              <Box size={15} /> 3D 棋盘说明
            </button>
            <button className="ctx-item" onClick={() => { setPopover(null); setShowShortcuts(true); }}>
              <Keyboard size={15} /> 键盘快捷键
            </button>
            <div className="ctx-sep" />
            <button className="ctx-item" onClick={() => { setPopover(null); setShowTournament(true); }}>
              <Trophy size={15} /> 比赛编排（瑞士制）
            </button>
            <button className="ctx-item" onClick={() => { setPopover(null); setShowClock(true); }}>
              <Clock size={15} /> 双人棋钟
            </button>
            <div className="ctx-sep" />
            <button className="ctx-item" onClick={() => { setPopover(null); setShowTour(true); }}>
              <Lightbulb size={15} /> 新手引导 / AI 技巧
            </button>
          </div>
        </>
      )}

      {/* Appearance Popover */}
      {popover?.kind === 'appearance' && (
        <AppearancePopover
          settings={settings}
          anchor={popover.anchor}
          onUpdate={updateSettings}
          onClose={() => setPopover(null)}
        />
      )}

      {showClock && <ChessClockModal onClose={() => setShowClock(false)} />}
      {showTournament && <TournamentModal onClose={() => setShowTournament(false)} />}
      {showShortcuts && <ShortcutsModal onClose={() => setShowShortcuts(false)} />}
      {showTour && (
        <OnboardingTour
          onFinish={() => {
            storage.setTourDone();
            setShowTour(false);
          }}
        />
      )}

      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}

export default App;
