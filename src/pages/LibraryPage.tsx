import React, { useMemo, useState } from 'react';
import {
  Clock,
  Bookmark,
  FolderOpen,
  Star,
  Search,
  Plus,
  Trash2,
  TrendingUp,
  ChevronRight,
  ChevronDown,
  BookOpen,
  Target,
  X,
} from 'lucide-react';
import type { Folder, SavedGame } from '../types/xiangqi';
import {
  ANCIENT_MANUALS,
  ENDGAME_COLLECTIONS,
  FAMOUS_PLAYERS,
  LATEST_EVENTS,
  PLAYER_RATINGS,
} from '../data/masterGames';
import { ECCO_CATEGORIES, ECCO_SUBGROUPS } from '../data/openings';
import { applyUciToFen, normalizePositionKey } from '../core/board';

interface LibraryPageProps {
  localGames: SavedGame[];
  masterGames: SavedGame[];
  folders: Folder[];
  recentIds: string[];
  bookmarkIds: string[];
  initialSearchFen?: string;
  onClearSearchFen: () => void;
  onOpenGame: (game: SavedGame) => void;
  onDeleteLocalGame: (id: string) => void;
  onToggleBookmark: (id: string) => void;
  onCreateFolder: (name: string) => void;
  onDeleteFolder: (id: string) => void;
  onGoPuzzles?: () => void;
  onToast: (msg: string) => void;
}

type LibView = 'featured' | 'recent' | 'bookmarks' | 'all_local' | 'ratings' | `folder:${string}`;

function gameContainsFen(game: SavedGame, targetFen: string): boolean {
  const key = normalizePositionKey(targetFen);
  let cur = game.initialFen;
  if (normalizePositionKey(cur) === key) return true;
  for (const uci of game.movesUci) {
    const res = applyUciToFen(cur, uci);
    if (!res) break;
    cur = res.fen;
    if (normalizePositionKey(cur) === key) return true;
  }
  return false;
}

export const LibraryPage: React.FC<LibraryPageProps> = ({
  localGames,
  masterGames,
  folders,
  recentIds,
  bookmarkIds,
  initialSearchFen,
  onClearSearchFen,
  onOpenGame,
  onDeleteLocalGame,
  onToggleBookmark,
  onCreateFolder,
  onDeleteFolder,
  onGoPuzzles,
  onToast,
}) => {
  const [view, setView] = useState<LibView>('featured');
  const [query, setQuery] = useState('');
  const [newFolderName, setNewFolderName] = useState('');
  const [showNewFolder, setShowNewFolder] = useState(false);
  const [expandedEcco, setExpandedEcco] = useState<string | null>(null);

  const allGames = useMemo(() => [...localGames, ...masterGames], [localGames, masterGames]);

  const filteredList = useMemo(() => {
    let base: SavedGame[] = allGames;
    if (view === 'recent') {
      base = recentIds.map((id) => allGames.find((g) => g.meta.id === id)).filter(Boolean) as SavedGame[];
    } else if (view === 'bookmarks') {
      base = allGames.filter((g) => bookmarkIds.includes(g.meta.id));
    } else if (view === 'all_local') {
      base = localGames;
    } else if (view.startsWith('folder:')) {
      const fid = view.slice(7);
      base = localGames.filter((g) => (g.meta.folderId || 'uncategorized') === fid);
    }

    if (initialSearchFen) {
      base = base.filter((g) => gameContainsFen(g, initialSearchFen));
    }
    if (query.trim()) {
      const q = query.trim().toLowerCase();
      base = base.filter(
        (g) =>
          g.meta.title.toLowerCase().includes(q) ||
          g.meta.red.toLowerCase().includes(q) ||
          g.meta.black.toLowerCase().includes(q) ||
          g.meta.event.toLowerCase().includes(q) ||
          (g.meta.openingCode || '').toLowerCase().includes(q) ||
          (g.meta.openingName || '').toLowerCase().includes(q) ||
          (g.meta.tags || []).some((tag) => tag.toLowerCase().includes(q))
      );
    }
    return base;
  }, [allGames, localGames, view, recentIds, bookmarkIds, query, initialSearchFen]);

  const showDashboard = view === 'featured' && !query.trim() && !initialSearchFen;

  const renderGameCard = (g: SavedGame) => {
    const isBookmarked = bookmarkIds.includes(g.meta.id);
    const isLocal = localGames.some((x) => x.meta.id === g.meta.id);
    return (
      <div
        key={g.meta.id}
        className="card"
        style={{ padding: '12px 14px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, cursor: 'pointer' }}
        onClick={() => onOpenGame(g)}
      >
        <div style={{ minWidth: 0 }}>
          <div style={{ fontWeight: 600, fontSize: 14, marginBottom: 3, display: 'flex', alignItems: 'center', gap: 6 }}>
            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{g.meta.title}</span>
            {g.meta.openingCode && <span className="badge badge-accent">{g.meta.openingCode}</span>}
          </div>
          <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
            <b style={{ color: 'var(--red)' }}>{g.meta.red}</b> vs <b>{g.meta.black}</b> · {g.meta.event} · {g.meta.date} · {g.movesUci.length} 步 · [{g.meta.result}]
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 4, flexShrink: 0 }} onClick={(e) => e.stopPropagation()}>
          <button className="icon-btn" onClick={() => onToggleBookmark(g.meta.id)} title="书签">
            <Bookmark size={15} fill={isBookmarked ? '#eab308' : 'none'} color={isBookmarked ? '#eab308' : 'currentColor'} />
          </button>
          {isLocal && (
            <button className="icon-btn" onClick={() => onDeleteLocalGame(g.meta.id)} title="删除">
              <Trash2 size={15} color="var(--danger)" />
            </button>
          )}
        </div>
      </div>
    );
  };

  return (
    <div style={{ flex: 1, display: 'flex', minHeight: 0, background: 'transparent' }}>
      {/* Left Sidebar */}
      <aside className="side-pane" style={{ width: 218, background: 'var(--bg-panel)', borderRight: '1px solid var(--border)', padding: '12px 8px', overflowY: 'auto', flexShrink: 0 }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          <button className="ctx-item" style={view === 'recent' ? { background: 'var(--accent-soft)', color: 'var(--accent)', fontWeight: 600 } : {}} onClick={() => setView('recent')}>
            <Clock size={15} /> 最近阅读 ({recentIds.length})
          </button>
          <button className="ctx-item" style={view === 'bookmarks' ? { background: 'var(--accent-soft)', color: 'var(--accent)', fontWeight: 600 } : {}} onClick={() => setView('bookmarks')}>
            <Bookmark size={15} /> 书签 ({bookmarkIds.length})
          </button>
        </div>

        <div style={{ fontSize: 11.5, color: 'var(--text-muted)', padding: '14px 10px 4px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span>我的棋谱</span>
          <button className="icon-btn" style={{ width: 20, height: 20 }} onClick={() => setShowNewFolder((v) => !v)} title="新建文件夹">
            <Plus size={13} />
          </button>
        </div>
        {showNewFolder && (
          <div style={{ display: 'flex', gap: 4, padding: '0 6px 6px' }}>
            <input className="input" style={{ padding: '4px 7px', fontSize: 12 }} value={newFolderName} onChange={(e) => setNewFolderName(e.target.value)} placeholder="文件夹名" />
            <button
              className="btn btn-primary btn-sm"
              onClick={() => {
                if (!newFolderName.trim()) return;
                onCreateFolder(newFolderName.trim());
                setNewFolderName('');
                setShowNewFolder(false);
              }}
            >
              建
            </button>
          </div>
        )}
        <button className="ctx-item" style={view === 'all_local' ? { background: 'var(--accent-soft)', color: 'var(--accent)', fontWeight: 600 } : {}} onClick={() => setView('all_local')}>
          <FolderOpen size={15} /> 全部本地棋谱 ({localGames.length})
        </button>
        {folders.map((f) => {
          const fid: LibView = `folder:${f.id}`;
          return (
            <div key={f.id} style={{ display: 'flex', alignItems: 'center', paddingLeft: 10 }}>
              <button className="ctx-item" style={view === fid ? { background: 'var(--accent-soft)', color: 'var(--accent)', fontWeight: 600 } : {}} onClick={() => setView(fid)}>
                <FolderOpen size={14} /> {f.name}
              </button>
              {f.id !== 'uncategorized' && (
                <button className="icon-btn" style={{ width: 22, height: 22 }} onClick={() => onDeleteFolder(f.id)}>
                  <Trash2 size={12} />
                </button>
              )}
            </div>
          );
        })}

        <div style={{ fontSize: 11.5, color: 'var(--text-muted)', padding: '14px 10px 4px' }}>公共</div>
        <button className="ctx-item" style={view === 'featured' ? { background: 'var(--accent-soft)', color: 'var(--accent)', fontWeight: 600 } : {}} onClick={() => setView('featured')}>
          <Star size={15} /> 官方精选
        </button>
        <button className="ctx-item" style={view === 'ratings' ? { background: 'var(--accent-soft)', color: 'var(--accent)', fontWeight: 600 } : {}} onClick={() => setView('ratings')}>
          <TrendingUp size={15} /> 棋手等级分榜
        </button>
      </aside>

      {/* Main Content */}
      <div style={{ flex: 1, overflowY: 'auto', padding: '14px 20px', display: 'flex', flexDirection: 'column', gap: 18 }}>
        {/* Search Bar */}
        <div className="lib-search-row">
          <div style={{ position: 'relative', flex: 1 }}>
            <Search size={16} style={{ position: 'absolute', left: 11, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
            <input
              className="input"
              style={{ paddingLeft: 34 }}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="搜索棋谱、棋手、赛事、开局、古谱、ECCO 编号…"
            />
          </div>
          {query && <button className="btn btn-sm" onClick={() => setQuery('')}>清除</button>}
        </div>

        {initialSearchFen && (
          <div className="badge badge-accent" style={{ alignSelf: 'flex-start', padding: '5px 10px', fontSize: 12 }}>
            正在按局面筛选匹配棋谱
            <button style={{ border: 'none', background: 'transparent', display: 'inline-flex', marginLeft: 4 }} onClick={onClearSearchFen}>
              <X size={13} />
            </button>
          </div>
        )}

        {view === 'ratings' ? (
          <div className="card">
            <div style={{ fontSize: 16, fontWeight: 700, marginBottom: 12 }}>棋手等级分榜（Glicko-2 非官方）</div>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13.5 }}>
              <thead>
                <tr style={{ color: 'var(--text-muted)', textAlign: 'left' }}>
                  <th style={{ padding: 8 }}>排名</th><th>棋手</th><th>称号</th><th>等级分</th><th />
                </tr>
              </thead>
              <tbody>
                {PLAYER_RATINGS.map((p) => (
                  <tr key={p.rank} style={{ borderTop: '1px solid var(--border)' }}>
                    <td style={{ padding: 10, fontWeight: 700 }}>{p.rank}</td>
                    <td style={{ fontWeight: 600 }}>{p.name}</td>
                    <td><span className="badge">{p.title}</span></td>
                    <td style={{ color: 'var(--accent)', fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>{p.rating.toFixed(1)}</td>
                    <td style={{ textAlign: 'right' }}>
                      <button className="btn btn-sm" onClick={() => { setView('featured'); setQuery(p.name); }}>查看棋谱</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : showDashboard ? (
          <>
            {/* 1. Player Ratings Strip */}
            <div
              className="card"
              style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12, padding: '12px 16px', cursor: 'pointer' }}
              onClick={() => setView('ratings')}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <div style={{ width: 34, height: 34, borderRadius: 8, background: 'var(--accent-soft)', color: 'var(--accent)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <TrendingUp size={18} />
                </div>
                <div>
                  <div style={{ fontWeight: 700, fontSize: 14 }}>棋手等级分榜</div>
                  <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>Glicko-2 非官方</div>
                </div>
              </div>
              <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', fontSize: 13 }}>
                {PLAYER_RATINGS.slice(0, 3).map((p) => (
                  <span key={p.rank}>
                    <span className="badge" style={{ marginRight: 5 }}>{p.rank}</span>
                    <b>{p.name}</b> <span style={{ color: 'var(--text-secondary)' }}>{p.rating.toFixed(1)}</span>
                  </span>
                ))}
              </div>
              <span style={{ color: 'var(--accent)', fontSize: 13, fontWeight: 600, display: 'inline-flex', alignItems: 'center' }}>
                看榜 <ChevronRight size={15} />
              </span>
            </div>

            {/* 2. Latest Events */}
            <section>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                <div style={{ fontWeight: 700, fontSize: 15 }}>最新赛事</div>
                <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>共 3,582 项赛事索引 · 1988–2026</span>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(230px, 1fr))', gap: 10 }}>
                {LATEST_EVENTS.map((ev) => (
                  <div
                    key={ev.id}
                    className="card"
                    style={{ padding: 13, cursor: 'pointer', borderTop: `3px solid ${ev.accent}` }}
                    onClick={() => {
                      if (ev.name.includes('天天')) setQuery('天天');
                      else onToast(`已选中赛事：${ev.name}（本地内置精选演示局）`);
                    }}
                  >
                    <div style={{ fontWeight: 600, fontSize: 13.5, marginBottom: 8, lineHeight: 1.4 }}>{ev.name}</div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11.5, color: 'var(--text-muted)' }}>
                      <span>{ev.dateRange}</span>
                      <span>均分 {ev.avgElo} · {ev.games}局</span>
                    </div>
                  </div>
                ))}
              </div>
            </section>

            {/* 3. Famous Players (12 monograms matching xiangqiai.com) */}
            <section>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                <div style={{ fontWeight: 700, fontSize: 15 }}>棋手</div>
                <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>共 588 位棋手索引</span>
              </div>
              <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap' }}>
                {FAMOUS_PLAYERS.map((p) => (
                  <button
                    key={p.name}
                    style={{ border: 'none', background: 'transparent', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4, width: 62 }}
                    onClick={() => setQuery(p.name)}
                  >
                    <div style={{ width: 50, height: 50, borderRadius: '50%', background: p.bg, color: p.fg, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 21, fontFamily: 'var(--font-piece)', fontWeight: 400 }}>
                      {p.char}
                    </div>
                    <span style={{ fontSize: 12, color: 'var(--text)', fontWeight: 500 }}>{p.name}</span>
                    <span style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>{p.games.toLocaleString()}局</span>
                  </button>
                ))}
              </div>
            </section>

            {/* 4. Openings (ECCO A–E with expandable 34 subgroups) */}
            <section>
              <div style={{ fontWeight: 700, fontSize: 15, marginBottom: 10 }}>开局（ECCO A–E · 点击展开子分类）</div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(195px, 1fr))', gap: 10 }}>
                {ECCO_CATEGORIES.map((c) => {
                  const isOpen = expandedEcco === c.code;
                  return (
                    <button
                      key={c.code}
                      className="card"
                      style={{
                        textAlign: 'left',
                        padding: 12,
                        borderColor: isOpen ? 'var(--accent)' : 'var(--border)',
                        background: isOpen ? 'var(--accent-soft)' : 'var(--bg-panel)',
                      }}
                      onClick={() => setExpandedEcco(isOpen ? null : c.code)}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                        <b style={{ color: 'var(--accent)' }}>{c.code} · {c.name}</b>
                        {isOpen ? <ChevronDown size={14} color="var(--accent)" /> : <ChevronRight size={14} color="var(--text-muted)" />}
                      </div>
                      <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', marginBottom: 4 }}>{c.desc}</div>
                      <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                        {c.groups} 组 · {c.openings} 种 · {c.count.toLocaleString()} 局
                      </div>
                    </button>
                  );
                })}
              </div>

              {expandedEcco && ECCO_SUBGROUPS[expandedEcco] && (
                <div className="card" style={{ marginTop: 10, padding: 12 }}>
                  <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 8 }}>
                    {expandedEcco} 类开局子分类（点击筛选）
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 6 }}>
                    {ECCO_SUBGROUPS[expandedEcco].map((sg) => (
                      <button
                        key={sg.codeRange}
                        className="btn btn-sm"
                        style={{ justifyContent: 'space-between', textAlign: 'left', padding: '7px 10px', background: 'var(--bg-subtle)' }}
                        onClick={() => setQuery(sg.codeRange.slice(0, 2))}
                      >
                        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          <b style={{ color: 'var(--accent)', marginRight: 6 }}>{sg.codeRange}</b>
                          {sg.name}
                        </span>
                        <span style={{ color: 'var(--text-muted)', fontSize: 11, flexShrink: 0, marginLeft: 6 }}>
                          {sg.games.toLocaleString()}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </section>

            {/* 5. Ancient Manuals (10 classic titles) */}
            <section>
              <div style={{ fontWeight: 700, fontSize: 15, marginBottom: 10 }}>古谱</div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(175px, 1fr))', gap: 10 }}>
                {ANCIENT_MANUALS.map((m) => (
                  <button
                    key={m.id}
                    className="card"
                    style={{ textAlign: 'left', padding: 12, display: 'flex', flexDirection: 'column', gap: 4 }}
                    onClick={() => {
                      const has = masterGames.some((g) => g.meta.title.includes(m.query) || g.meta.event.includes(m.query));
                      if (has) setQuery(m.query);
                      else onToast(`已选中古谱《${m.title}》（${m.games} 局索引，可导入 XQF/PGN 扩充）`);
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 700, fontSize: 13.5 }}>
                      <BookOpen size={14} color="#8c6239" /> {m.title}
                    </div>
                    <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                      {m.era} · {m.games} 局
                    </div>
                  </button>
                ))}
              </div>
            </section>

            {/* 6. Endgame Collections (5 titles + Go to Puzzles button) */}
            <section>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                <div style={{ fontWeight: 700, fontSize: 15 }}>排局</div>
                {onGoPuzzles && (
                  <button className="btn btn-sm btn-outline-accent" onClick={onGoPuzzles}>
                    <Target size={13} /> 想练杀法？去题库
                  </button>
                )}
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: 10 }}>
                {ENDGAME_COLLECTIONS.map((ec) => (
                  <button
                    key={ec.id}
                    className="card"
                    style={{ textAlign: 'left', padding: 12, display: 'flex', flexDirection: 'column', gap: 4 }}
                    onClick={() => {
                      const has = masterGames.some((g) => g.meta.event.includes(ec.query) || g.meta.red.includes(ec.query));
                      if (has) setQuery(ec.query);
                      else onToast(`已选中排局集《${ec.title}》（${ec.games} 局索引）`);
                    }}
                  >
                    <div style={{ fontWeight: 700, fontSize: 13.5 }}>{ec.title}</div>
                    <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                      {ec.author} · {ec.games} 局
                    </div>
                  </button>
                ))}
              </div>
            </section>

            {/* Built-in Playable Games */}
            <section>
              <div style={{ fontWeight: 700, fontSize: 15, marginBottom: 10 }}>本地内置可演示棋谱（点击直接打开分析）</div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {masterGames.map(renderGameCard)}
              </div>
            </section>
          </>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
              共找到 <b>{filteredList.length}</b> 盘棋谱
            </div>
            {filteredList.length === 0 ? (
              <div className="card" style={{ textAlign: 'center', color: 'var(--text-muted)', padding: 30 }}>
                暂无匹配棋谱，可在分析页面导入 PGN / XQF / XQG 或保存当前对局
              </div>
            ) : (
              filteredList.map(renderGameCard)
            )}
          </div>
        )}
      </div>
    </div>
  );
};
