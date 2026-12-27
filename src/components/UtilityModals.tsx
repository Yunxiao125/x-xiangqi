import React, { useEffect, useState } from 'react';
import { X, Plus, Trash2, Play, Pause, RotateCcw, Trophy } from 'lucide-react';
import type { AccentTheme, AppSettings } from '../types/xiangqi';
import { playSound } from '../core/audio';
import { UI_FCOLORS, UI_FONTS, UI_THEMES } from '../core/inkTheme';

/* ==================== CHESS CLOCK MODAL ==================== */
export const ChessClockModal: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const [baseMin, setBaseMin] = useState(10);
  const [incSec, setIncSec] = useState(5);
  const [redSec, setRedSec] = useState(600);
  const [blackSec, setBlackSec] = useState(600);
  const [active, setActive] = useState<'w' | 'b' | null>(null);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (!active || paused) return;
    const id = window.setInterval(() => {
      if (active === 'w') setRedSec((s) => Math.max(0, s - 1));
      else setBlackSec((s) => Math.max(0, s - 1));
    }, 1000);
    return () => window.clearInterval(id);
  }, [active, paused]);

  const applyPreset = (m: number, inc: number) => {
    setBaseMin(m);
    setIncSec(inc);
    setRedSec(m * 60);
    setBlackSec(m * 60);
    setActive(null);
    setPaused(false);
  };

  const tapSide = (side: 'w' | 'b') => {
    if (active === side) {
      if (side === 'w') setRedSec((s) => s + incSec);
      else setBlackSec((s) => s + incSec);
      setActive(side === 'w' ? 'b' : 'w');
      playSound('move');
    } else if (active === null) {
      setActive(side === 'w' ? 'b' : 'w');
      playSound('select');
    }
  };

  const fmt = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" style={{ width: 460 }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <span>双人棋钟</span>
          <button className="icon-btn" onClick={onClose}><X size={18} /></button>
        </div>
        <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {[[3, 2], [5, 0], [10, 5], [15, 10], [25, 5]].map(([m, inc]) => (
              <button
                key={`${m}_${inc}`}
                className={`btn btn-sm ${baseMin === m && incSec === inc ? 'btn-primary' : ''}`}
                onClick={() => applyPreset(m, inc)}
              >
                {m}+{inc}
              </button>
            ))}
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            <button
              onClick={() => tapSide('w')}
              style={{
                height: 150,
                borderRadius: 12,
                border: active === 'w' ? '3px solid #dc2626' : '1px solid var(--border)',
                background: active === 'w' ? '#fee2e2' : 'var(--bg-subtle)',
                color: '#b8252a',
                fontSize: 38,
                fontWeight: 700,
                fontVariantNumeric: 'tabular-nums',
              }}
            >
              <div style={{ fontSize: 13, marginBottom: 6 }}>红方 {active === 'w' ? '走棋中' : ''}</div>
              {fmt(redSec)}
            </button>
            <button
              onClick={() => tapSide('b')}
              style={{
                height: 150,
                borderRadius: 12,
                border: active === 'b' ? '3px solid #1f2329' : '1px solid var(--border)',
                background: active === 'b' ? '#e2e8f0' : 'var(--bg-subtle)',
                color: '#1f2329',
                fontSize: 38,
                fontWeight: 700,
                fontVariantNumeric: 'tabular-nums',
              }}
            >
              <div style={{ fontSize: 13, marginBottom: 6 }}>黑方 {active === 'b' ? '走棋中' : ''}</div>
              {fmt(blackSec)}
            </button>
          </div>

          <div style={{ display: 'flex', justifyContent: 'center', gap: 10 }}>
            <button className="btn" onClick={() => setPaused((p) => !p)} disabled={!active}>
              {paused ? <Play size={15} /> : <Pause size={15} />} {paused ? '继续' : '暂停'}
            </button>
            <button className="btn" onClick={() => applyPreset(baseMin, incSec)}>
              <RotateCcw size={15} /> 重置
            </button>
          </div>
          <div style={{ textAlign: 'center', fontSize: 12, color: 'var(--text-muted)' }}>
            点击自己的一方即可开始或换表走棋（每步自动加 {incSec} 秒）
          </div>
        </div>
      </div>
    </div>
  );
};

/* ==================== TOURNAMENT ORGANIZER MODAL ==================== */
interface TPlayer { id: string; name: string; score: number; wins: number; draws: number; losses: number }
interface TMatch { round: number; red: string; black: string; result?: '1-0' | '1/2-1/2' | '0-1' }

export const TournamentModal: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const [name, setName] = useState('周末本地友谊赛');
  const [newPlayer, setNewPlayer] = useState('');
  const [players, setPlayers] = useState<TPlayer[]>([
    { id: 'p1', name: '棋手甲', score: 0, wins: 0, draws: 0, losses: 0 },
    { id: 'p2', name: '棋手乙', score: 0, wins: 0, draws: 0, losses: 0 },
    { id: 'p3', name: '棋手丙', score: 0, wins: 0, draws: 0, losses: 0 },
    { id: 'p4', name: '棋手丁', score: 0, wins: 0, draws: 0, losses: 0 },
  ]);
  const [matches, setMatches] = useState<TMatch[]>([]);
  const [round, setRound] = useState(0);

  const addPlayer = () => {
    const trimmed = newPlayer.trim();
    if (!trimmed) return;
    setPlayers([...players, { id: `p_${Date.now()}`, name: trimmed, score: 0, wins: 0, draws: 0, losses: 0 }]);
    setNewPlayer('');
  };

  const generateRound = () => {
    const sorted = [...players].sort((a, b) => b.score - a.score);
    const nextRound = round + 1;
    const newMatches: TMatch[] = [];
    for (let i = 0; i + 1 < sorted.length; i += 2) {
      newMatches.push({ round: nextRound, red: sorted[i].id, black: sorted[i + 1].id });
    }
    setMatches([...newMatches, ...matches]);
    setRound(nextRound);
  };

  const setResult = (matchIdx: number, res: '1-0' | '1/2-1/2' | '0-1') => {
    const next = [...matches];
    next[matchIdx] = { ...next[matchIdx], result: res };
    setMatches(next);
    // Recompute standings
    const base = new Map(players.map((p) => [p.id, { ...p, score: 0, wins: 0, draws: 0, losses: 0 }]));
    next.forEach((m) => {
      const r = base.get(m.red);
      const b = base.get(m.black);
      if (!r || !b || !m.result) return;
      if (m.result === '1-0') { r.score += 2; r.wins++; b.losses++; }
      else if (m.result === '0-1') { b.score += 2; b.wins++; r.losses++; }
      else { r.score += 1; b.score += 1; r.draws++; b.draws++; }
    });
    setPlayers(Array.from(base.values()));
  };

  const getName = (id: string) => players.find((p) => p.id === id)?.name || id;
  const standings = [...players].sort((a, b) => b.score - a.score || b.wins - a.wins);

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card wide" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}><Trophy size={17} color="#d97706" /> 比赛编排（瑞士制）</span>
          <button className="icon-btn" onClick={onClose}><X size={18} /></button>
        </div>
        <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="赛事名称" />
          <div style={{ display: 'flex', gap: 8 }}>
            <input
              className="input"
              placeholder="输入新棋手姓名…"
              value={newPlayer}
              onChange={(e) => setNewPlayer(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && addPlayer()}
            />
            <button className="btn" onClick={addPlayer}><Plus size={14} /> 添加</button>
            <button className="btn btn-primary" onClick={generateRound} disabled={players.length < 2}>
              编排第 {round + 1} 轮
            </button>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <div className="card" style={{ padding: 12 }}>
              <div style={{ fontWeight: 700, fontSize: 13.5, marginBottom: 8 }}>实时积分榜（胜2/和1/负0）</div>
              <table style={{ width: '100%', fontSize: 12.5, borderCollapse: 'collapse' }}>
                <thead>
                  <tr style={{ color: 'var(--text-muted)', textAlign: 'left' }}>
                    <th>#</th><th>姓名</th><th>胜/和/负</th><th>积分</th><th />
                  </tr>
                </thead>
                <tbody>
                  {standings.map((p, i) => (
                    <tr key={p.id} style={{ borderTop: '1px solid var(--border)' }}>
                      <td style={{ padding: '6px 2px' }}>{i + 1}</td>
                      <td>{p.name}</td>
                      <td>{p.wins}/{p.draws}/{p.losses}</td>
                      <td style={{ fontWeight: 700, color: 'var(--accent)' }}>{p.score}</td>
                      <td style={{ textAlign: 'right' }}>
                        {matches.length === 0 && (
                          <button className="icon-btn" style={{ width: 22, height: 22 }} onClick={() => setPlayers(players.filter((x) => x.id !== p.id))}>
                            <Trash2 size={12} />
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="card" style={{ padding: 12, maxHeight: 280, overflowY: 'auto' }}>
              <div style={{ fontWeight: 700, fontSize: 13.5, marginBottom: 8 }}>对阵与录入</div>
              {matches.length === 0 ? (
                <div style={{ fontSize: 12.5, color: 'var(--text-muted)', padding: '18px 0', textAlign: 'center' }}>
                  点击上方“编排第 1 轮”自动生成对阵
                </div>
              ) : (
                matches.map((m, idx) => (
                  <div key={`${m.round}_${idx}`} style={{ padding: '6px 0', borderTop: idx > 0 ? '1px solid var(--border)' : 'none', fontSize: 12.5 }}>
                    <div style={{ marginBottom: 4 }}>
                      <span className="badge" style={{ marginRight: 6 }}>R{m.round}</span>
                      <b style={{ color: 'var(--red)' }}>{getName(m.red)}</b> vs <b>{getName(m.black)}</b>
                    </div>
                    <div style={{ display: 'flex', gap: 4 }}>
                      {(['1-0', '1/2-1/2', '0-1'] as const).map((r) => (
                        <button
                          key={r}
                          className={`btn btn-sm ${m.result === r ? 'btn-primary' : ''}`}
                          style={{ padding: '2px 8px', fontSize: 11 }}
                          onClick={() => setResult(idx, r)}
                        >
                          {r === '1-0' ? '红胜' : r === '0-1' ? '黑胜' : '和棋'}
                        </button>
                      ))}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

/* ==================== SHORTCUTS MODAL ==================== */
export const ShortcutsModal: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const groups = [
    {
      title: '走棋与导航',
      items: [['← / →', '上一步 / 下一步'], ['↑ / ↓', '跳到开局 / 终局'], ['Space', '自动播放 / 暂停'], ['[ / ]', '上一 / 下一分支点']],
    },
    {
      title: '引擎控制',
      items: [['A', '开启 / 停止分析'], ['R', '切换引擎执红'], ['B', '切换引擎执黑'], ['G', '立即出着'], ['X', '换着']],
    },
    {
      title: '棋谱与视图',
      items: [['N', '新建对局'], ['I', '导入棋谱'], ['Ctrl+S', '保存 / 分享'], ['E', '编辑局面'], ['F / M', '翻转 / 镜像棋盘'], ['3', '切换平面 / 3D'], ['P', '标准 / 极简视图']],
    },
  ];
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <span>键盘快捷键</span>
          <button className="icon-btn" onClick={onClose}><X size={18} /></button>
        </div>
        <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {groups.map((g) => (
            <div key={g.title}>
              <div style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--text-secondary)', marginBottom: 6 }}>{g.title}</div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
                {g.items.map(([k, d]) => (
                  <div key={k} style={{ display: 'flex', justifyContent: 'space-between', padding: '5px 8px', background: 'var(--bg-subtle)', borderRadius: 6, fontSize: 12.5 }}>
                    <kbd style={{ fontWeight: 700, color: 'var(--accent)' }}>{k}</kbd>
                    <span>{d}</span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

/* ==================== APPEARANCE POPOVER ==================== */
export const AppearancePopover: React.FC<{
  settings: AppSettings;
  anchor: DOMRect;
  onUpdate: (patch: Partial<AppSettings>) => void;
  onClose: () => void;
}> = ({ settings, anchor, onUpdate, onClose }) => {
  const accents: { id: AccentTheme; label: string; color: string }[] = [
    { id: 'azure', label: '蔚蓝', color: '#1677ff' },
    { id: 'jade', label: '翡翠', color: '#0d9488' },
    { id: 'maple', label: '枫红', color: '#c93b2b' },
    { id: 'sandalwood', label: '檀木', color: '#9a6324' },
    { id: 'ink', label: '水墨', color: '#2c3440' },
  ];

  const inkThemes = UI_THEMES.filter((t) => t.group === 'ink');
  const classicThemes = UI_THEMES.filter((t) => t.group === 'classic');
  const isClassic = settings.uiTheme === 'light' || settings.uiTheme === 'dark';

  const pickTheme = (id: AppSettings['uiTheme']) => {
    onUpdate({
      uiTheme: id,
      appearance: id === 'light' ? 'light' : 'dark',
    });
  };

  return (
    <>
      <div style={{ position: 'fixed', inset: 0, zIndex: 170 }} onClick={onClose} />
      <div
        className="popover-card"
        style={{
          bottom: Math.max(12, window.innerHeight - anchor.bottom),
          left: anchor.right + 8,
          width: 280,
          padding: 12,
        }}
      >
        <div className="ts-section-title">主题模版（Ink Studio）</div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 5, marginBottom: 8 }}>
          {inkThemes.map((t) => (
            <button
              key={t.id}
              type="button"
              className={`ts-chip ${settings.uiTheme === t.id ? 'active' : ''}`}
              style={{ justifyContent: 'flex-start', padding: '6px 10px' }}
              onClick={() => pickTheme(t.id)}
            >
              <span className="ts-chip-dot" style={{ background: t.color }} />
              <span>{t.label}</span>
            </button>
          ))}
        </div>

        <div className="ts-section-title">经典模式</div>
        <div className="ts-grid-2" style={{ marginBottom: 8 }}>
          {classicThemes.map((t) => (
            <button
              key={t.id}
              type="button"
              className={`ts-chip ${settings.uiTheme === t.id ? 'active' : ''}`}
              onClick={() => pickTheme(t.id)}
            >
              <span className="ts-chip-dot" style={{ background: t.color }} />
              <span>{t.label}</span>
            </button>
          ))}
        </div>

        <div className="ts-section-title">显示字体</div>
        <div className="ts-grid-2" style={{ marginBottom: 8 }}>
          {UI_FONTS.map((f) => (
            <button
              key={f.id}
              type="button"
              className={`ts-chip ${settings.uiFont === f.id ? 'active' : ''}`}
              onClick={() => onUpdate({ uiFont: f.id })}
            >
              <span>{f.icon}</span>
              <span>{f.label}</span>
            </button>
          ))}
        </div>

        <div className="ts-section-title">标题发光字色</div>
        <div className="ts-grid-2" style={{ marginBottom: isClassic ? 8 : 0 }}>
          {UI_FCOLORS.map((c) => (
            <button
              key={c.id}
              type="button"
              className={`ts-chip ${settings.uiFontColor === c.id ? 'active' : ''}`}
              style={{ justifyContent: 'flex-start' }}
              onClick={() => onUpdate({ uiFontColor: c.id })}
            >
              <span className="ts-chip-dot" style={{ background: c.color }} />
              <span>{c.id === 'auto' ? '跟随主题' : c.id === 'gold' ? '墨黑金晕' : c.id === 'ice' ? '暗黑冰蓝' : '圣银星尘'}</span>
            </button>
          ))}
        </div>

        {isClassic && (
          <>
            <div className="ts-section-title">经典模式强调色</div>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 6 }}>
              {accents.map((a) => (
                <button
                  key={a.id}
                  type="button"
                  onClick={() => onUpdate({ accent: a.id })}
                  title={a.label}
                  style={{
                    width: 32,
                    height: 32,
                    borderRadius: '50%',
                    border: settings.accent === a.id ? '3px solid var(--text)' : '2px solid transparent',
                    background: a.color,
                    boxShadow: '0 2px 5px rgba(0,0,0,0.2)',
                  }}
                />
              ))}
            </div>
          </>
        )}
      </div>
    </>
  );
};
