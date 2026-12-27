import React, { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, Eye, EyeOff, RotateCcw, Flag, Undo2, HelpCircle } from 'lucide-react';
import type { AppSettings, BoardGrid, Pos, Side } from '../types/xiangqi';
import {
  generateLegalMovesFrom,
  oppSide,
  PIECE_CHAR_ZH,
  uciFromMove,
} from '../core/board';
import {
  applyJieqiMove,
  createInitialJieqiGrid,
  createInitialJieqiPool,
  type JieqiCapturedEntry,
  type JieqiPool,
} from '../core/jieqi';
import { playSound } from '../core/audio';
import { storage } from '../store/storage';
import { Board } from '../components/Board';

interface JieqiPlayPageProps {
  settings: AppSettings;
  onBack: () => void;
  onToast: (msg: string) => void;
}

type CapturedVisibility = 'capturer' | 'captured' | 'none' | 'both';

interface PlaySnapshot {
  grid: BoardGrid;
  pool: JieqiPool;
  side: Side;
  capturedByRed: JieqiCapturedEntry[];
  capturedByBlack: JieqiCapturedEntry[];
  lastMove: { from: Pos; to: Pos } | null;
  halfMovesNoCapture: number;
}

interface JieqiPlaySession {
  phase: 'setup' | 'playing';
  clockId: string;
  diffTimes: boolean;
  redMin: number;
  blackMin: number;
  incSec: number;
  visibility: CapturedVisibility;
  threatHint: boolean;
  naturalLimitHint: boolean;
  history: PlaySnapshot[];
  redSec: number;
  blackSec: number;
  gameOver: string | null;
}

const CLOCK_PRESETS: { id: string; label: string; baseMin: number; inc: number }[] = [
  { id: 'none', label: '无限制', baseMin: 0, inc: 0 },
  { id: '10+5', label: '10+5', baseMin: 10, inc: 5 },
  { id: '20+3', label: '20+3', baseMin: 20, inc: 3 },
  { id: '30+10', label: '30+10', baseMin: 30, inc: 10 },
  { id: 'custom', label: '自定义', baseMin: 15, inc: 5 },
];

export const JieqiPlayPage: React.FC<JieqiPlayPageProps> = ({ settings, onBack, onToast }) => {
  const saved = useMemo(() => storage.loadSession<JieqiPlaySession>('jieqiPlaySession'), []);

  const [phase, setPhase] = useState<'setup' | 'playing'>(
    saved?.phase === 'playing' && saved.history?.length ? 'playing' : 'setup'
  );
  const [clockId, setClockId] = useState(saved?.clockId || 'none');
  const [diffTimes, setDiffTimes] = useState(saved?.diffTimes ?? false);
  const [redMin, setRedMin] = useState(saved?.redMin ?? 10);
  const [blackMin, setBlackMin] = useState(saved?.blackMin ?? 10);
  const [incSec, setIncSec] = useState(saved?.incSec ?? 5);
  const [visibility, setVisibility] = useState<CapturedVisibility>(saved?.visibility || 'capturer');
  const [threatHint, setThreatHint] = useState(saved?.threatHint ?? false);
  const [naturalLimitHint, setNaturalLimitHint] = useState(saved?.naturalLimitHint ?? true);

  const [history, setHistory] = useState<PlaySnapshot[]>(saved?.history || []);
  const [redSec, setRedSec] = useState(saved?.redSec ?? 0);
  const [blackSec, setBlackSec] = useState(saved?.blackSec ?? 0);
  const [selected, setSelected] = useState<Pos | null>(null);
  const [peekRed, setPeekRed] = useState(false);
  const [peekBlack, setPeekBlack] = useState(false);
  const [gameOver, setGameOver] = useState<string | null>(saved?.gameOver ?? null);

  // Auto-save Jieqi play session so switching pages keeps the game intact
  useEffect(() => {
    const payload: JieqiPlaySession = {
      phase,
      clockId,
      diffTimes,
      redMin,
      blackMin,
      incSec,
      visibility,
      threatHint,
      naturalLimitHint,
      history,
      redSec,
      blackSec,
      gameOver,
    };
    storage.saveSession('jieqiPlaySession', payload);
  }, [phase, clockId, diffTimes, redMin, blackMin, incSec, visibility, threatHint, naturalLimitHint, history, redSec, blackSec, gameOver]);

  const cur = history[history.length - 1];
  const hasClock = clockId !== 'none';

  const startPlay = () => {
    const preset = CLOCK_PRESETS.find((c) => c.id === clockId) || CLOCK_PRESETS[0];
    const rM = clockId === 'custom' || diffTimes ? redMin : preset.baseMin;
    const bM = clockId === 'custom' || diffTimes ? blackMin : preset.baseMin;
    const inc = clockId === 'custom' ? incSec : preset.inc;
    setRedSec(rM * 60);
    setBlackSec(bM * 60);
    setIncSec(inc);
    setHistory([
      {
        grid: createInitialJieqiGrid(),
        pool: createInitialJieqiPool(),
        side: 'w',
        capturedByRed: [],
        capturedByBlack: [],
        lastMove: null,
        halfMovesNoCapture: 0,
      },
    ]);
    setSelected(null);
    setPeekRed(false);
    setPeekBlack(false);
    setGameOver(null);
    setPhase('playing');
    onToast('开局！红方先走');
  };

  useEffect(() => {
    if (phase !== 'playing' || !hasClock || !cur || gameOver) return;
    const id = window.setInterval(() => {
      if (cur.side === 'w') {
        setRedSec((s) => {
          if (s <= 1) { setGameOver('红方超时，黑方胜！'); return 0; }
          return s - 1;
        });
      } else {
        setBlackSec((s) => {
          if (s <= 1) { setGameOver('黑方超时，红方胜！'); return 0; }
          return s - 1;
        });
      }
    }, 1000);
    return () => window.clearInterval(id);
  }, [phase, hasClock, cur, gameOver]);

  const legalMoves = useMemo(() => {
    if (!cur || !selected) return [];
    const p = cur.grid[selected.r][selected.c];
    if (!p || p.side !== cur.side) return [];
    return generateLegalMovesFrom(cur.grid, selected.r, selected.c, true);
  }, [cur, selected]);

  const makeMove = (from: Pos, to: Pos) => {
    if (!cur || gameOver) return;
    const p = cur.grid[from.r][from.c];
    if (!p || p.side !== cur.side) return;
    const legal = generateLegalMovesFrom(cur.grid, from.r, from.c, true);
    const mv = legal.find((m) => m.to.r === to.r && m.to.c === to.c);
    if (!mv) return;

    const res = applyJieqiMove(
      cur.grid,
      cur.pool,
      mv,
      'random',
      undefined,
      cur.capturedByRed,
      cur.capturedByBlack
    );
    const nextSnap: PlaySnapshot = {
      grid: res.nextGrid,
      pool: res.nextPool,
      side: oppSide(cur.side),
      capturedByRed: res.capturedByRed,
      capturedByBlack: res.capturedByBlack,
      lastMove: { from, to },
      halfMovesNoCapture: mv.captured ? 0 : cur.halfMovesNoCapture + 1,
    };

    if (hasClock && incSec > 0) {
      if (cur.side === 'w') setRedSec((s) => s + incSec);
      else setBlackSec((s) => s + incSec);
    }

    setHistory((h) => [...h, nextSnap]);
    setSelected(null);
    if (settings.moveSound) playSound(p.hidden ? 'flip' : mv.captured ? 'capture' : 'move');

    const kingAlive = (s: Side) =>
      res.nextGrid.some((row) => row.some((c) => c && c.side === s && c.type === 'k'));
    if (!kingAlive('b')) setGameOver('红方吃将获胜！');
    else if (!kingAlive('w')) setGameOver('黑方吃帅获胜！');
    else if (naturalLimitHint && nextSnap.halfMovesNoCapture >= 100 && nextSnap.halfMovesNoCapture < 120) {
      const rem = Math.ceil((120 - nextSnap.halfMovesNoCapture) / 2);
      onToast(`自然限着提醒：还剩 ${rem} 回合判和`);
    } else if (nextSnap.halfMovesNoCapture >= 120) {
      setGameOver('已达自然限着 60 回合，双方和棋！');
    }
    void uciFromMove;
  };

  const handleSquareClick = (pos: Pos) => {
    if (!cur || gameOver) return;
    const p = cur.grid[pos.r][pos.c];
    if (selected) {
      if (selected.r === pos.r && selected.c === pos.c) { setSelected(null); return; }
      if (p && p.side === cur.side) { setSelected(pos); return; }
      makeMove(selected, pos);
      return;
    }
    if (p && p.side === cur.side) setSelected(pos);
  };

  const fmtClock = (s: number) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;

  const renderCapturedList = (entries: JieqiCapturedEntry[], allowed: boolean, peeking: boolean) => {
    if (!entries.length) return <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>无</span>;
    return (
      <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', alignItems: 'center' }}>
        {entries.map((e, i) => {
          const reveal = !e.wasHidden || (allowed && peeking);
          return (
            <span
              key={i}
              style={{
                width: 22,
                height: 22,
                borderRadius: '50%',
                background: e.side === 'w' ? '#b51b21' : '#2c2e34',
                color: '#fff',
                fontFamily: 'var(--font-piece)',
                fontSize: 12,
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                border: '1px solid rgba(255,255,255,0.6)',
              }}
              title={reveal ? PIECE_CHAR_ZH[e.side][e.type] : '暗子（未查看）'}
            >
              {reveal ? PIECE_CHAR_ZH[e.side][e.type] : ''}
            </span>
          );
        })}
      </div>
    );
  };

  if (phase === 'setup') {
    const visOptions: { id: CapturedVisibility; label: string; desc: string }[] = [
      { id: 'capturer', label: '吃子方知道', desc: '主流规则，点名字旁眼睛查看' },
      { id: 'captured', label: '被吃方知道', desc: '仅被吃子方可以查看暗子内容' },
      { id: 'none', label: '都不知道', desc: '双方均无法查看被吃的暗子' },
      { id: 'both', label: '都知道', desc: '吃下的暗子对双方完全公开' },
    ];
    const activeVis = visOptions.find((v) => v.id === visibility)!;

    return (
      <div className="subpage bg-ink" style={{ display: 'flex', flexDirection: 'column' }}>
        <div className="subpage-header">
          <button className="icon-btn" onClick={onBack}><ChevronLeft size={20} /></button>
          <span style={{ fontWeight: 700, fontSize: 16 }}>揭棋 · 面对面下棋</span>
          <button className="icon-btn" onClick={() => onToast('面对面对弈模式：黑方棋子自动倒置方便对面落子')}><HelpCircle size={18} /></button>
        </div>

        <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
          <div className="card" style={{ width: 'min(520px, 100%)', padding: 24, display: 'flex', flexDirection: 'column', gap: 18 }}>
            <div>
              <div style={{ fontSize: 13, color: 'var(--text-secondary)', marginBottom: 8 }}>棋钟</div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 6, marginBottom: 10 }}>
                {CLOCK_PRESETS.map((c) => (
                  <button
                    key={c.id}
                    className={`btn btn-sm ${clockId === c.id ? 'btn-outline-accent' : ''}`}
                    style={{
                      background: clockId === c.id ? 'var(--accent-soft)' : 'var(--bg-subtle)',
                      padding: '8px 4px',
                    }}
                    onClick={() => {
                      setClockId(c.id);
                      if (c.baseMin > 0) {
                        setRedMin(c.baseMin);
                        setBlackMin(c.baseMin);
                        setIncSec(c.inc);
                      }
                    }}
                  >
                    {c.label}
                  </button>
                ))}
              </div>
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 7, fontSize: 13, cursor: 'pointer' }}>
                <input type="checkbox" checked={diffTimes} onChange={(e) => setDiffTimes(e.target.checked)} />
                <span>双方不同用时</span>
              </label>
              {(clockId === 'custom' || diffTimes) && (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8, marginTop: 10 }}>
                  <label style={{ fontSize: 12 }}>
                    红方(分)
                    <input type="number" className="input" min={1} max={180} value={redMin} onChange={(e) => setRedMin(Number(e.target.value) || 10)} style={{ marginTop: 4 }} />
                  </label>
                  <label style={{ fontSize: 12 }}>
                    黑方(分)
                    <input type="number" className="input" min={1} max={180} value={blackMin} onChange={(e) => setBlackMin(Number(e.target.value) || 10)} style={{ marginTop: 4 }} />
                  </label>
                  <label style={{ fontSize: 12 }}>
                    加秒
                    <input type="number" className="input" min={0} max={60} value={incSec} onChange={(e) => setIncSec(Number(e.target.value) || 0)} style={{ marginTop: 4 }} />
                  </label>
                </div>
              )}
            </div>

            <div>
              <div style={{ fontSize: 13, color: 'var(--text-secondary)', marginBottom: 8 }}>吃到的暗子</div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 6, marginBottom: 6 }}>
                {visOptions.map((v) => (
                  <button
                    key={v.id}
                    className={`btn btn-sm ${visibility === v.id ? 'btn-outline-accent' : ''}`}
                    style={{
                      background: visibility === v.id ? 'var(--accent-soft)' : 'var(--bg-subtle)',
                      padding: '8px 4px',
                    }}
                    onClick={() => setVisibility(v.id)}
                  >
                    {v.label}
                  </button>
                ))}
              </div>
              <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{activeVis.desc}</div>
            </div>

            <div>
              <div style={{ fontSize: 13, color: 'var(--text-secondary)', marginBottom: 8 }}>辅助</div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                <div>
                  <div style={{ fontSize: 13.5, fontWeight: 500 }}>威胁提示</div>
                  <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>标出被威胁的棋子</div>
                </div>
                <button className={`switch ${threatHint ? 'on' : ''}`} onClick={() => setThreatHint((v) => !v)} />
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <div style={{ fontSize: 13.5, fontWeight: 500 }}>提示自然限着</div>
                  <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>快到自然限着判和时，提醒还剩几回合</div>
                </div>
                <button className={`switch ${naturalLimitHint ? 'on' : ''}`} onClick={() => setNaturalLimitHint((v) => !v)} />
              </div>
            </div>

            <button
              className="btn btn-primary"
              style={{ width: '100%', padding: '12px 0', fontSize: 16, fontWeight: 700, letterSpacing: 4 }}
              onClick={startPlay}
            >
              下棋
            </button>
          </div>
        </div>
      </div>
    );
  }

  const canRedPeekCaptured = visibility === 'capturer' || visibility === 'both';
  const canBlackPeekRedCaptured = visibility === 'captured' || visibility === 'both';
  const canBlackPeekOwn = visibility === 'capturer' || visibility === 'both';
  const canRedPeekBlackCaptured = visibility === 'captured' || visibility === 'both';

  return (
    <div className="subpage bg-ink" style={{ display: 'flex', flexDirection: 'column' }}>
      <div className="subpage-header">
        <button className="btn btn-sm" onClick={() => setPhase('setup')}><ChevronLeft size={15} /> 选项</button>
        <div style={{ fontWeight: 700, fontSize: 15 }}>揭棋 · 面对面下棋</div>
        <div style={{ display: 'flex', gap: 6 }}>
          <button
            className="btn btn-sm"
            disabled={history.length <= 1}
            onClick={() => { setHistory((h) => h.slice(0, -1)); setGameOver(null); }}
          >
            <Undo2 size={14} /> 悔棋
          </button>
          <button className="btn btn-sm" onClick={startPlay}><RotateCcw size={14} /> 重开</button>
          <button
            className="btn btn-sm btn-danger"
            onClick={() => setGameOver(`${cur.side === 'w' ? '红方' : '黑方'}认输`)}
          >
            <Flag size={14} /> 认输
          </button>
        </div>
      </div>

      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 10, padding: 14 }}>
        {/* Black player bar (rotated feel) */}
        <div
          className="card"
          style={{
            width: 'min(520px, 100%)',
            padding: '8px 14px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            borderColor: cur.side === 'b' ? 'var(--text)' : 'var(--border)',
            gap: 10,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
            <span style={{ width: 28, height: 28, borderRadius: '50%', background: '#2c2e34', color: '#fff', fontFamily: 'var(--font-piece)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', transform: 'rotate(180deg)' }}>将</span>
            <div>
              <div style={{ fontWeight: 700, fontSize: 13 }}>黑方 {cur.side === 'b' ? '· 轮到你走' : ''}</div>
              {renderCapturedList(cur.capturedByBlack, canBlackPeekOwn || canRedPeekBlackCaptured, visibility === 'both' ? true : peekBlack)}
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <button
              className="icon-btn"
              title="查看吃到的暗子"
              onClick={() => setPeekBlack((v) => !v)}
              disabled={!(canBlackPeekOwn || canRedPeekBlackCaptured)}
            >
              {peekBlack ? <EyeOff size={15} /> : <Eye size={15} />}
            </button>
            {hasClock && <span style={{ fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>{fmtClock(blackSec)}</span>}
          </div>
        </div>

        <Board
          grid={cur.grid}
          sideToMove={cur.side}
          settings={{ ...settings, flipOpponentPieces: true, threatHints: threatHint }}
          sizePx={480}
          selected={selected}
          legalMoves={legalMoves}
          lastMove={cur.lastMove}
          onSquareClick={handleSquareClick}
          onMoveDrop={makeMove}
        />

        {/* Red player bar */}
        <div
          className="card"
          style={{
            width: 'min(520px, 100%)',
            padding: '8px 14px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            borderColor: cur.side === 'w' ? 'var(--red)' : 'var(--border)',
            gap: 10,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
            <span style={{ width: 28, height: 28, borderRadius: '50%', background: '#b51b21', color: '#fff', fontFamily: 'var(--font-piece)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>帅</span>
            <div>
              <div style={{ fontWeight: 700, fontSize: 13, color: 'var(--red)' }}>红方 {cur.side === 'w' ? '· 轮到你走' : ''}</div>
              {renderCapturedList(cur.capturedByRed, canRedPeekCaptured || canBlackPeekRedCaptured, visibility === 'both' ? true : peekRed)}
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <button
              className="icon-btn"
              title="查看吃到的暗子"
              onClick={() => setPeekRed((v) => !v)}
              disabled={!(canRedPeekCaptured || canBlackPeekRedCaptured)}
            >
              {peekRed ? <EyeOff size={15} /> : <Eye size={15} />}
            </button>
            {hasClock && <span style={{ fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>{fmtClock(redSec)}</span>}
          </div>
        </div>

        {gameOver && (
          <div className="card" style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 18px', borderColor: 'var(--accent)' }}>
            <b>{gameOver}</b>
            <button className="btn btn-primary btn-sm" onClick={startPlay}>再来一局</button>
          </div>
        )}
      </div>
    </div>
  );
};
