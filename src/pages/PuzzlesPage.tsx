import React, { useMemo, useState } from 'react';
import { ChevronLeft, Play, Lightbulb, RotateCcw, Plus, Trash2, CheckCircle2, Search } from 'lucide-react';
import type { AppSettings, Pos, PuzzleItem, PuzzleSet, UserProfile } from '../types/xiangqi';
import { BUILTIN_PUZZLES, getDailyPuzzle, PUZZLE_THEMES } from '../data/puzzles';
import { applyUciToFen, generateLegalMovesFrom, parseFen, parseUci, uciFromMove } from '../core/board';
import { playSound } from '../core/audio';
import { Board, MiniBoard } from '../components/Board';

interface PuzzlesPageProps {
  customPuzzles: PuzzleItem[];
  puzzleSets: PuzzleSet[];
  profile: UserProfile;
  settings: AppSettings;
  onUpdateProfile: (p: UserProfile) => void;
  onCreateSet: (name: string) => void;
  onDeleteCustomPuzzle: (id: string) => void;
  onAddMistake: (item: { title: string; fen: string; bestUci: string; bestZh: string; note: string; source: 'puzzle' }) => void;
  onAnalyzeFen: (fen: string) => void;
  onBack: () => void;
  onToast: (msg: string) => void;
}

export const PuzzlesPage: React.FC<PuzzlesPageProps> = ({
  customPuzzles,
  puzzleSets,
  profile,
  settings,
  onUpdateProfile,
  onCreateSet,
  onDeleteCustomPuzzle,
  onAddMistake,
  onAnalyzeFen,
  onBack,
  onToast,
}) => {
  const [tab, setTab] = useState<'mate' | 'tactic' | 'sets'>('mate');
  const [pieceFilter, setPieceFilter] = useState<'all' | 'horse' | 'cannon' | 'rook' | 'pawn' | 'other'>('all');
  const [difficulty, setDifficulty] = useState<'easy' | 'normal' | 'hard'>('normal');
  const [activePuzzle, setActivePuzzle] = useState<PuzzleItem | null>(null);
  const [solveFen, setSolveFen] = useState('');
  const [stepIdx, setStepIdx] = useState(0);
  const [selected, setSelected] = useState<Pos | null>(null);
  const [solveStatus, setSolveStatus] = useState<'playing' | 'solved' | 'wrong'>('playing');
  const [showHint, setShowHint] = useState(false);
  const [newSetName, setNewSetName] = useState('');

  const daily = useMemo(() => getDailyPuzzle(), []);
  const allPuzzles = useMemo(() => [...BUILTIN_PUZZLES, ...customPuzzles], [customPuzzles]);

  const startSolve = (pz: PuzzleItem) => {
    setActivePuzzle(pz);
    setSolveFen(pz.fen);
    setStepIdx(0);
    setSelected(null);
    setSolveStatus('playing');
    setShowHint(false);
  };

  const filteredThemes = PUZZLE_THEMES.filter((t) => pieceFilter === 'all' || t.pieceTag === pieceFilter);
  const visiblePuzzles = allPuzzles.filter((p) => {
    if (tab === 'sets') return p.category === 'custom';
    if (tab === 'tactic') return p.category === 'tactic';
    return p.category === 'mate' && (pieceFilter === 'all' || p.pieceTag === pieceFilter);
  });

  if (activePuzzle) {
    const parsed = parseFen(solveFen);
    const legalMoves = selected ? generateLegalMovesFrom(parsed.grid, selected.r, selected.c) : [];
    const expectedUci = activePuzzle.solution[stepIdx];
    const hintArrow = showHint && expectedUci ? (() => {
      const m = parseUci(expectedUci);
      return m ? [{ from: m.from, to: m.to, color: '#1677ff', opacity: 0.9 }] : [];
    })() : [];

    const handleMove = (uci: string) => {
      if (solveStatus !== 'playing') return;
      if (!expectedUci || uci === expectedUci) {
        const res = applyUciToFen(solveFen, uci);
        if (!res) return;
        setSolveFen(res.fen);
        setSelected(null);
        setShowHint(false);
        const nextIdx = stepIdx + 1;
        if (nextIdx >= activePuzzle.solution.length) {
          setSolveStatus('solved');
          playSound('win');
          onUpdateProfile({
            ...profile,
            puzzlesSolved: profile.puzzlesSolved + 1,
            puzzleStreak: profile.puzzleStreak + 1,
            mateRating: profile.mateRating + 12,
          });
          onToast('恭喜！答对本题，等级分 +12');
        } else {
          playSound('move');
          // Auto-play opponent's forced reply
          window.setTimeout(() => {
            const reply = activePuzzle.solution[nextIdx];
            const repRes = reply && applyUciToFen(res.fen, reply);
            if (repRes) {
              setSolveFen(repRes.fen);
              setStepIdx(nextIdx + 1);
            }
          }, 420);
        }
      } else {
        setSolveStatus('wrong');
        playSound('error');
        onUpdateProfile({ ...profile, puzzleStreak: 0, mateRating: Math.max(800, profile.mateRating - 6) });
        onAddMistake({
          title: activePuzzle.title,
          fen: activePuzzle.fen,
          bestUci: activePuzzle.solution[0] || '',
          bestZh: activePuzzle.hint,
          note: activePuzzle.description,
          source: 'puzzle',
        });
        onToast('走法不正确，已自动收录到错题本');
      }
    };

    return (
      <div className="subpage" style={{ display: 'flex', flexDirection: 'column' }}>
        <div className="subpage-header">
          <button className="btn btn-sm" onClick={() => setActivePuzzle(null)}><ChevronLeft size={16} /> 返回题库</button>
          <span style={{ fontWeight: 700 }}>{activePuzzle.title}</span>
          <div style={{ display: 'flex', gap: 6 }}>
            <button className="btn btn-sm" onClick={() => onAnalyzeFen(solveFen)}><Search size={13} /> 引擎分析</button>
            <button className="btn btn-sm" onClick={() => startSolve(activePuzzle)}><RotateCcw size={13} /> 重试</button>
          </div>
        </div>

        <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 24, padding: 20, flexWrap: 'wrap' }}>
          <Board
            grid={parsed.grid}
            sideToMove={parsed.side}
            settings={settings}
            sizePx={480}
            selected={selected}
            legalMoves={legalMoves}
            arrows={hintArrow}
            onSquareClick={(pos) => {
              const p = parsed.grid[pos.r][pos.c];
              if (selected) {
                if (selected.r === pos.r && selected.c === pos.c) { setSelected(null); return; }
                if (p && p.side === parsed.side) { setSelected(pos); return; }
                handleMove(uciFromMove(selected, pos));
                return;
              }
              if (p && p.side === parsed.side) setSelected(pos);
            }}
            onMoveDrop={(from, to) => handleMove(uciFromMove(from, to))}
          />

          <div className="card" style={{ width: 290, display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div>
              <span className="badge badge-accent">{activePuzzle.pattern}</span>
              <span className="badge" style={{ marginLeft: 6 }}>{activePuzzle.length} 步杀</span>
            </div>
            <div style={{ fontWeight: 700, fontSize: 15 }}>{activePuzzle.title}</div>
            <div style={{ fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.6 }}>{activePuzzle.description}</div>
            <div style={{ fontSize: 12.5, fontWeight: 600, color: solveStatus === 'solved' ? 'var(--green)' : parsed.side === 'w' ? 'var(--red)' : 'var(--text)' }}>
              {solveStatus === 'solved' ? '已完成绝杀' : parsed.side === 'w' ? '红方先走' : '黑方先走'}
            </div>

            {solveStatus === 'solved' && (
              <div style={{ padding: 10, borderRadius: 8, background: '#dcfce7', color: '#166534', fontWeight: 600, display: 'flex', alignItems: 'center', gap: 6 }}>
                <CheckCircle2 size={18} /> 解题成功！连胜 {profile.puzzleStreak} 题
              </div>
            )}
            {solveStatus === 'wrong' && (
              <div style={{ padding: 10, borderRadius: 8, background: '#fee2e2', color: '#991b1b', fontSize: 13 }}>
                再想想看！点击“重试”或查看提示。
              </div>
            )}
            {showHint && (
              <div style={{ padding: 10, borderRadius: 8, background: 'var(--accent-soft)', color: 'var(--accent)', fontSize: 12.5 }}>
                提示：{activePuzzle.hint}
              </div>
            )}

            <div style={{ display: 'flex', gap: 8 }}>
              <button className="btn" style={{ flex: 1 }} onClick={() => setShowHint(true)}><Lightbulb size={14} /> 提示</button>
              <button
                className="btn btn-primary"
                style={{ flex: 1 }}
                onClick={() => {
                  const idx = allPuzzles.findIndex((p) => p.id === activePuzzle.id);
                  startSolve(allPuzzles[(idx + 1) % allPuzzles.length]);
                }}
              >
                下一题
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="subpage">
      <div className="subpage-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <button className="icon-btn" onClick={onBack}><ChevronLeft size={20} /></button>
          <span style={{ fontWeight: 700, fontSize: 16 }}>题库</span>
          <div className="seg-tabs">
            <button className={`seg-tab ${tab === 'mate' ? 'active' : ''}`} onClick={() => setTab('mate')}>杀法</button>
            <button className={`seg-tab ${tab === 'tactic' ? 'active' : ''}`} onClick={() => setTab('tactic')}>战术</button>
            <button className={`seg-tab ${tab === 'sets' ? 'active' : ''}`} onClick={() => setTab('sets')}>我的题集</button>
          </div>
        </div>
      </div>

      <div style={{ maxWidth: 1120, margin: '0 auto', padding: 18, display: 'flex', flexDirection: 'column', gap: 18 }}>
        {/* Hero row: Rating + Daily Puzzle (matches step_50.png, unlocked locally!) */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 310px', gap: 14 }}>
          <div className="card" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 16 }}>
            <div>
              <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', marginBottom: 4 }}>杀法等级分（本地已解锁）</div>
              <div style={{ fontSize: 28, fontWeight: 800, color: 'var(--accent)' }}>{profile.mateRating}</div>
              <div style={{ fontSize: 12.5, color: 'var(--text-muted)', marginTop: 4 }}>
                累计解出 {profile.puzzlesSolved} 题 · 当前连胜 {profile.puzzleStreak} 题
              </div>
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <button
                className="btn btn-primary"
                style={{ flex: 1, padding: '11px 0', fontSize: 15, fontWeight: 700 }}
                onClick={() => {
                  const pool = allPuzzles.filter((p) => p.difficulty === difficulty);
                  startSolve((pool.length ? pool : allPuzzles)[Math.floor(Math.random() * (pool.length || allPuzzles.length))]);
                }}
              >
                <Play size={16} fill="currentColor" /> 开始刷题
              </button>
              <select className="select" style={{ width: 110 }} value={difficulty} onChange={(e) => setDifficulty(e.target.value as typeof difficulty)}>
                <option value="easy">入门</option>
                <option value="normal">标准</option>
                <option value="hard">高手</option>
              </select>
            </div>
          </div>

          <div className="card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, cursor: 'pointer' }} onClick={() => startSolve(daily)}>
            <div>
              <div style={{ fontWeight: 700, fontSize: 14.5, marginBottom: 4 }}>每日一题</div>
              <div style={{ fontSize: 12, color: 'var(--red)', fontWeight: 600, marginBottom: 6 }}>● 红方先走</div>
              <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{daily.title}</div>
              <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 6 }}>今日精选杀法</div>
            </div>
            <MiniBoard fen={daily.fen} size={108} />
          </div>
        </div>

        {tab === 'sets' ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div className="card" style={{ display: 'flex', gap: 8 }}>
              <input className="input" placeholder="新建题集名称…" value={newSetName} onChange={(e) => setNewSetName(e.target.value)} />
              <button className="btn btn-primary" onClick={() => { if (newSetName.trim()) { onCreateSet(newSetName.trim()); setNewSetName(''); } }}>
                <Plus size={15} /> 创建题集
              </button>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 10 }}>
              {puzzleSets.map((s) => (
                <div key={s.id} className="card">
                  <div style={{ fontWeight: 700 }}>{s.name}</div>
                  <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 4 }}>{s.description}</div>
                </div>
              ))}
            </div>
            {visiblePuzzles.length === 0 ? (
              <div className="card" style={{ textAlign: 'center', color: 'var(--text-muted)', padding: 28 }}>
                暂无自定义题目，可在分析界面点击「保存 / 分享 → 保存到题库」添加
              </div>
            ) : (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 10 }}>
                {visiblePuzzles.map((p) => (
                  <div key={p.id} className="card" style={{ display: 'flex', flexDirection: 'column', gap: 8, cursor: 'pointer' }} onClick={() => startSolve(p)}>
                    <MiniBoard fen={p.fen} size={180} />
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <b>{p.title}</b>
                      <button className="icon-btn" onClick={(e) => { e.stopPropagation(); onDeleteCustomPuzzle(p.id); }}>
                        <Trash2 size={14} color="var(--danger)" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : (
          <>
            {/* Theme Filter Pills */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                <span style={{ fontWeight: 700, fontSize: 15 }}>专题阵型</span>
                {([
                  ['all', '全部'], ['horse', '马'], ['cannon', '炮'], ['rook', '车'], ['pawn', '兵'], ['other', '其他'],
                ] as const).map(([k, l]) => (
                  <button
                    key={k}
                    className={`btn btn-sm ${pieceFilter === k ? 'btn-outline-accent' : ''}`}
                    style={{ borderRadius: 99, padding: '4px 12px', background: pieceFilter === k ? 'var(--accent-soft)' : 'var(--bg-panel)' }}
                    onClick={() => setPieceFilter(k)}
                  >
                    {l}
                  </button>
                ))}
              </div>
            </div>

            {/* Theme mini-board grid (matches step_50.png!) */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 12 }}>
              {filteredThemes.map((th) => {
                const match = allPuzzles.find((p) => p.pattern === th.name);
                return (
                  <div
                    key={th.name}
                    className="card"
                    style={{ padding: 10, cursor: 'pointer', display: 'flex', flexDirection: 'column', gap: 8 }}
                    onClick={() => (match ? startSolve(match) : startSolve(allPuzzles[0]))}
                  >
                    <div style={{ display: 'flex', justifyContent: 'center' }}>
                      <MiniBoard fen={th.previewFen} size={132} />
                    </div>
                    <div>
                      <div style={{ fontWeight: 700, fontSize: 14 }}>{th.name}</div>
                      <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>{th.countDisplay.toLocaleString()} 道题库索引 · 点击练习</div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Direct runnable puzzle cards */}
            <div>
              <div style={{ fontWeight: 700, fontSize: 15, marginBottom: 10 }}>精选可解题目（共 {visiblePuzzles.length} 题）</div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))', gap: 10 }}>
                {visiblePuzzles.map((p) => (
                  <div key={p.id} className="card" style={{ display: 'flex', alignItems: 'center', gap: 12, padding: 12, cursor: 'pointer' }} onClick={() => startSolve(p)}>
                    <MiniBoard fen={p.fen} size={68} />
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontWeight: 600, fontSize: 13.5, marginBottom: 3 }}>{p.title}</div>
                      <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>{p.pattern} · {p.length} 步</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
