import React, { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, Clock, HelpCircle, RotateCcw, Flag, Undo2, Search } from 'lucide-react';
import type { AppSettings, PlayStats, Pos, Side } from '../types/xiangqi';
import {
  applyUciToFen,
  generateLegalMovesFrom,
  getGameStatus,
  parseFen,
  parseUci,
  START_FEN,
  uciFromMove,
  uciToZh,
} from '../core/board';
import { engineClient } from '../core/engineClient';
import { playSound } from '../core/audio';
import { storage } from '../store/storage';
import { Board } from '../components/Board';

interface PlaySession {
  phase: 'setup' | 'playing';
  mode: 'ai' | 'local';
  style: 'balanced' | 'attack' | 'greedy';
  level: number;
  playAs: 'w' | 'random' | 'b';
  handicapId: string;
  timeMin: number;
  startFen: string;
  fenHistory: string[];
  moveHistory: string[];
  playerSide: Side;
  gameOverMsg: string | null;
  redSec: number;
  blackSec: number;
}

interface PlayPageProps {
  initialFen?: string;
  settings: AppSettings;
  stats: PlayStats;
  onUpdateStats: (s: PlayStats) => void;
  onBack: () => void;
  onAnalyzeGame: (fen: string, moves: string[]) => void;
  onToast: (msg: string) => void;
}

const STYLES = [
  { id: 'balanced', label: '均衡', char: '普通老头', quote: '棋盘热闹未必是好棋，稳中求进方为上策。', color: '#0d9488' },
  { id: 'attack', label: '进攻', char: '烈火先锋', quote: '进攻是最好的防守，看招！', color: '#b45309' },
  { id: 'greedy', label: '贪吃', char: '守财算盘', quote: '每一兵每一卒我都不会轻易放过。', color: '#92400e' },
] as const;

const HANDICAPS: { id: string; label: string; fen: string }[] = [
  { id: 'even', label: '分先（无让子）', fen: START_FEN },
  { id: 'ma', label: 'AI 让左马', fen: 'rnbakab1r/9/1c5c1/p1p1p1p1p/9/9/P1P1P1P1P/1C5C1/9/RNBAKABNR w - - 0 1' },
  { id: 'pao', label: 'AI 让右炮', fen: 'rnbakabnr/9/1c7/p1p1p1p1p/9/9/P1P1P1P1P/1C5C1/9/RNBAKABNR w - - 0 1' },
  { id: 'che', label: 'AI 让单车', fen: 'rnbakabn1/9/1c5c1/p1p1p1p1p/9/9/P1P1P1P1P/1C5C1/9/RNBAKABNR w - - 0 1' },
];

export const PlayPage: React.FC<PlayPageProps> = ({
  initialFen,
  settings,
  stats,
  onUpdateStats,
  onBack,
  onAnalyzeGame,
  onToast,
}) => {
  const saved = useMemo(
    () => (initialFen ? null : storage.loadSession<PlaySession>('playSession')),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  const [phase, setPhase] = useState<'setup' | 'playing'>(
    initialFen ? 'playing' : saved?.phase || 'setup'
  );
  const [mode, setMode] = useState<'ai' | 'local'>(saved?.mode || 'ai');
  const [style, setStyle] = useState<'balanced' | 'attack' | 'greedy'>(saved?.style || 'balanced');
  const [level, setLevel] = useState(saved?.level ?? 5);
  const [playAs, setPlayAs] = useState<'w' | 'random' | 'b'>(saved?.playAs || 'w');
  const [handicapId, setHandicapId] = useState(saved?.handicapId || 'even');
  const [timeMin, setTimeMin] = useState(saved?.timeMin ?? 0); // 0 = unlimited
  const [showOptions, setShowOptions] = useState(false);

  // Active game state
  const [startFen, setStartFen] = useState(initialFen || saved?.startFen || START_FEN);
  const [fenHistory, setFenHistory] = useState<string[]>(
    initialFen
      ? [initialFen]
      : saved?.fenHistory && saved.fenHistory.length > 0
        ? saved.fenHistory
        : [START_FEN]
  );
  const [moveHistory, setMoveHistory] = useState<string[]>(
    initialFen ? [] : saved?.moveHistory || []
  );
  const [playerSide, setPlayerSide] = useState<Side>(saved?.playerSide || 'w');
  const [selected, setSelected] = useState<Pos | null>(null);
  const [thinking, setThinking] = useState(false);
  const [gameOverMsg, setGameOverMsg] = useState<string | null>(
    initialFen ? null : saved?.gameOverMsg ?? null
  );
  const [redSec, setRedSec] = useState(saved?.redSec ?? 0);
  const [blackSec, setBlackSec] = useState(saved?.blackSec ?? 0);

  // Auto-save active play session so navigating away and returning keeps the game
  useEffect(() => {
    const payload: PlaySession = {
      phase,
      mode,
      style,
      level,
      playAs,
      handicapId,
      timeMin,
      startFen,
      fenHistory,
      moveHistory,
      playerSide,
      gameOverMsg,
      redSec,
      blackSec,
    };
    storage.saveSession('playSession', payload);
  }, [phase, mode, style, level, playAs, handicapId, timeMin, startFen, fenHistory, moveHistory, playerSide, gameOverMsg, redSec, blackSec]);

  const curFen = fenHistory[fenHistory.length - 1];
  const parsed = useMemo(() => parseFen(curFen), [curFen]);
  const lastMove = moveHistory.length ? parseUci(moveHistory[moveHistory.length - 1]) : null;
  const legalMoves = useMemo(() => {
    if (!selected) return [];
    const p = parsed.grid[selected.r][selected.c];
    if (!p || p.side !== parsed.side) return [];
    return generateLegalMovesFrom(parsed.grid, selected.r, selected.c);
  }, [selected, parsed]);

  const startGame = () => {
    const chosenSide: Side = playAs === 'random' ? (Math.random() < 0.5 ? 'w' : 'b') : playAs;
    const hFen = initialFen || HANDICAPS.find((h) => h.id === handicapId)?.fen || START_FEN;
    setPlayerSide(chosenSide);
    setStartFen(hFen);
    setFenHistory([hFen]);
    setMoveHistory([]);
    setSelected(null);
    setGameOverMsg(null);
    setRedSec(timeMin * 60);
    setBlackSec(timeMin * 60);
    setPhase('playing');
  };

  // Timer countdown
  useEffect(() => {
    if (phase !== 'playing' || timeMin === 0 || gameOverMsg) return;
    const id = window.setInterval(() => {
      if (parsed.side === 'w') setRedSec((s) => Math.max(0, s - 1));
      else setBlackSec((s) => Math.max(0, s - 1));
    }, 1000);
    return () => window.clearInterval(id);
  }, [phase, timeMin, parsed.side, gameOverMsg]);

  const finishGame = (winner: Side | 'draw', reason: string) => {
    if (gameOverMsg) return;
    setGameOverMsg(reason);
    if (mode === 'ai') {
      const next = { ...stats };
      if (winner === 'draw') next.draws++;
      else if (winner === playerSide) { next.wins++; playSound('win'); }
      else { next.losses++; playSound('lose'); }
      onUpdateStats(next);
    }
  };

  const applyPlayMove = (uci: string) => {
    const res = applyUciToFen(curFen, uci);
    if (!res) return;
    setFenHistory((h) => [...h, res.fen]);
    setMoveHistory((m) => [...m, uci]);
    setSelected(null);
    const nextP = parseFen(res.fen);
    const st = getGameStatus(nextP.grid, nextP.side);
    if (settings.moveSound) {
      if (st.status === 'checkmate' || st.status === 'stalemate') playSound('win');
      else if (st.status === 'check') playSound('check');
      else if (res.captured) playSound('capture');
      else playSound('move');
    }
    if (st.status === 'checkmate' || st.status === 'stalemate') {
      const w = st.winner || 'w';
      finishGame(w, `${w === 'w' ? '红方' : '黑方'}${st.status === 'checkmate' ? '将死' : '困毙'}获胜！`);
    }
  };

  // Trigger AI move when it's AI's turn
  useEffect(() => {
    if (phase !== 'playing' || mode !== 'ai' || gameOverMsg) return;
    if (parsed.side === playerSide) return;
    let cancelled = false;
    setThinking(true);
    const timeMs = Math.max(250, Math.round(level * 220));
    const depth = level <= 2 ? 1 : level <= 4 ? 2 : level <= 6 ? 4 : level <= 8 ? 8 : 14;
    window.setTimeout(async () => {
      const res = await engineClient.evaluateOnce({
        fen: curFen,
        multiPv: level <= 3 ? 3 : 1,
        threads: settings.threads,
        hashMb: settings.hashMb,
        rulePreset: settings.rulePreset,
        moveTimeMs: timeMs,
        depth: engineClient.getState().backend === 'js' ? Math.min(depth, 3) : depth,
        style,
      });
      if (!cancelled) {
        setThinking(false);
        const pick =
          level <= 2 && res.lines.length > 1 && Math.random() < 0.4
            ? res.lines[1].pv[0]
            : res.bestMove;
        if (pick) applyPlayMove(pick);
      }
    }, 300);
    return () => { cancelled = true; };
  }, [phase, mode, curFen, parsed.side, playerSide, level, style, gameOverMsg]);

  const handleSquareClick = (pos: Pos) => {
    if (gameOverMsg || thinking) return;
    if (mode === 'ai' && parsed.side !== playerSide) return;
    const p = parsed.grid[pos.r][pos.c];
    if (selected) {
      if (selected.r === pos.r && selected.c === pos.c) { setSelected(null); return; }
      if (p && p.side === parsed.side) { setSelected(pos); return; }
      const leg = generateLegalMovesFrom(parsed.grid, selected.r, selected.c);
      if (leg.some((m) => m.to.r === pos.r && m.to.c === pos.c)) {
        applyPlayMove(uciFromMove(selected, pos));
      }
      return;
    }
    if (p && p.side === parsed.side) setSelected(pos);
  };

  const activeStyle = STYLES.find((s) => s.id === style)!;

  if (phase === 'setup') {
    return (
      <div className="subpage" style={{ display: 'flex', flexDirection: 'column' }}>
        <div className="subpage-header">
          <button className="icon-btn" onClick={onBack}><ChevronLeft size={20} /></button>
          <span style={{ fontWeight: 700, fontSize: 16 }}>人机对弈</span>
          <button className="icon-btn" onClick={() => onToast('选择难度 1–10 级与 AI 风格后点击开始')}><HelpCircle size={18} /></button>
        </div>

        <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
          <div className="card" style={{ width: 'min(820px, 100%)', display: 'grid', gridTemplateColumns: 'minmax(200px, 240px) 1fr', gap: 24, padding: 24 }}>
            {/* Left AI Avatar card (matches step_44.png!) */}
            <div style={{ background: 'var(--bg-subtle)', borderRadius: 14, padding: 20, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 14, textAlign: 'center' }}>
              <div
                style={{
                  width: 98,
                  height: 98,
                  borderRadius: '50%',
                  background: activeStyle.color,
                  border: '4px solid #fff',
                  boxShadow: '0 6px 18px rgba(0,0,0,0.16)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: '#fff',
                  fontSize: 40,
                  fontFamily: 'var(--font-piece)',
                }}
              >
                {style === 'balanced' ? '翁' : style === 'attack' ? '攻' : '算'}
              </div>
              <div style={{ background: 'var(--bg-panel)', padding: '10px 12px', borderRadius: 10, fontSize: 12.5, lineHeight: 1.5, boxShadow: 'var(--shadow-sm)' }}>
                {activeStyle.quote}
              </div>
              <div style={{ fontWeight: 700, fontSize: 14 }}>
                {activeStyle.char} · <span style={{ color: 'var(--text-secondary)', fontWeight: 500 }}>{level === 10 ? '全力以赴' : `${level * 10}% 实力`}</span>
              </div>
            </div>

            {/* Right Controls */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              <div className="seg-tabs" style={{ width: '100%' }}>
                <button className={`seg-tab ${mode === 'ai' ? 'active' : ''}`} style={{ flex: 1, padding: '8px 0' }} onClick={() => setMode('ai')}>
                  人机对弈
                </button>
                <button className={`seg-tab ${mode === 'local' ? 'active' : ''}`} style={{ flex: 1, padding: '8px 0' }} onClick={() => setMode('local')}>
                  本地双人
                </button>
              </div>

              {mode === 'ai' && (
                <>
                  <div>
                    <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', marginBottom: 6 }}>AI 风格</div>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
                      {STYLES.map((s) => (
                        <button
                          key={s.id}
                          className="btn"
                          style={{
                            flexDirection: 'column',
                            padding: '10px 6px',
                            borderColor: style === s.id ? 'var(--accent)' : 'var(--border)',
                            background: style === s.id ? 'var(--accent-soft)' : 'var(--bg-panel)',
                          }}
                          onClick={() => setStyle(s.id)}
                        >
                          <div style={{ width: 26, height: 26, borderRadius: '50%', background: s.color }} />
                          <span style={{ fontWeight: 600 }}>{s.label}</span>
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5, color: 'var(--text-secondary)', marginBottom: 6 }}>
                      <span>难度等级</span>
                      <span>
                        {stats.wins} 胜 {stats.losses} 负 {stats.draws} 和
                        <button
                          style={{ border: 'none', background: 'transparent', color: 'var(--accent)', marginLeft: 8, fontSize: 12 }}
                          onClick={() => onUpdateStats({ wins: 0, losses: 0, draws: 0 })}
                        >
                          清空
                        </button>
                      </span>
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(10, 1fr)', gap: 4 }}>
                      {Array.from({ length: 10 }, (_, i) => i + 1).map((lv) => (
                        <button
                          key={lv}
                          className={`btn btn-sm ${level === lv ? 'btn-primary' : ''}`}
                          style={{ padding: '7px 0', fontWeight: 700 }}
                          onClick={() => setLevel(lv)}
                        >
                          {lv}
                        </button>
                      ))}
                    </div>
                    <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 4 }}>战绩保存在本机设备</div>
                  </div>
                </>
              )}

              <div>
                <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', marginBottom: 6 }}>执棋方</div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
                  {([['w', '帅 红方'], ['random', '? 随机'], ['b', '将 黑方']] as const).map(([v, l]) => (
                    <button
                      key={v}
                      className="btn"
                      style={{
                        borderColor: playAs === v ? 'var(--accent)' : 'var(--border)',
                        background: playAs === v ? 'var(--accent-soft)' : 'var(--bg-panel)',
                        color: v === 'w' ? 'var(--red)' : 'var(--text)',
                        fontWeight: 600,
                      }}
                      onClick={() => setPlayAs(v)}
                    >
                      {l}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <button
                  className="btn"
                  style={{ width: '100%', justifyContent: 'space-between', background: 'var(--bg-subtle)' }}
                  onClick={() => setShowOptions((v) => !v)}
                >
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}><Clock size={15} /> 对局选项</span>
                  <span style={{ color: 'var(--text-secondary)', fontSize: 12 }}>
                    {timeMin === 0 ? '不限时' : `${timeMin}分钟`} · {HANDICAPS.find((h) => h.id === handicapId)?.label}
                  </span>
                </button>
                {showOptions && (
                  <div style={{ marginTop: 8, padding: 12, borderRadius: 10, background: 'var(--bg-subtle)', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                    <label style={{ fontSize: 12 }}>
                      用时限制
                      <select className="select" style={{ marginTop: 4 }} value={timeMin} onChange={(e) => setTimeMin(Number(e.target.value))}>
                        <option value={0}>不限时</option>
                        <option value={5}>5 分钟</option>
                        <option value={10}>10 分钟</option>
                        <option value={20}>20 分钟</option>
                      </select>
                    </label>
                    <label style={{ fontSize: 12 }}>
                      让子设置
                      <select className="select" style={{ marginTop: 4 }} value={handicapId} onChange={(e) => setHandicapId(e.target.value)}>
                        {HANDICAPS.map((h) => <option key={h.id} value={h.id}>{h.label}</option>)}
                      </select>
                    </label>
                  </div>
                )}
              </div>

              <button className="btn btn-primary" style={{ width: '100%', padding: '12px 0', fontSize: 16, fontWeight: 700, letterSpacing: 4 }} onClick={startGame}>
                开始对弈
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const fmtClock = (s: number) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;

  return (
    <div className="subpage" style={{ display: 'flex', flexDirection: 'column' }}>
      <div className="subpage-header">
        <button className="btn btn-sm" onClick={() => setPhase('setup')}><ChevronLeft size={16} /> 返回设置</button>
        <div style={{ fontWeight: 700 }}>
          {mode === 'ai' ? `${activeStyle.char} Lv.${level}` : '本地双人对弈'}
          {thinking && <span style={{ marginLeft: 8, fontSize: 12, color: 'var(--accent)' }}>AI 思考中…</span>}
        </div>
        <div style={{ display: 'flex', gap: 6 }}>
          <button
            className="btn btn-sm"
            disabled={moveHistory.length === 0}
            onClick={() => {
              const steps = mode === 'ai' && moveHistory.length >= 2 ? 2 : 1;
              setFenHistory((h) => h.slice(0, Math.max(1, h.length - steps)));
              setMoveHistory((m) => m.slice(0, Math.max(0, m.length - steps)));
              setGameOverMsg(null);
            }}
          >
            <Undo2 size={14} /> 悔棋
          </button>
          <button className="btn btn-sm" onClick={startGame}><RotateCcw size={14} /> 重开</button>
          <button className="btn btn-sm btn-danger" onClick={() => finishGame(parsed.side === 'w' ? 'b' : 'w', `${parsed.side === 'w' ? '红方' : '黑方'}认输`)}>
            <Flag size={14} /> 认输
          </button>
        </div>
      </div>

      <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 24, padding: 16, flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 }}>
          {timeMin > 0 && (
            <div style={{ fontSize: 13, fontWeight: 700 }}>
              黑方 {fmtClock(blackSec)} &nbsp;|&nbsp; 红方 {fmtClock(redSec)}
            </div>
          )}
          <Board
            grid={parsed.grid}
            sideToMove={parsed.side}
            settings={settings}
            flipped={playerSide === 'b'}
            sizePx={500}
            selected={selected}
            legalMoves={legalMoves}
            lastMove={lastMove}
            onSquareClick={handleSquareClick}
            onMoveDrop={(from, to) => {
              if (gameOverMsg || thinking) return;
              if (mode === 'ai' && parsed.side !== playerSide) return;
              const p = parsed.grid[from.r][from.c];
              if (!p || p.side !== parsed.side) return;
              const leg = generateLegalMovesFrom(parsed.grid, from.r, from.c);
              if (leg.some((m) => m.to.r === to.r && m.to.c === to.c)) applyPlayMove(uciFromMove(from, to));
            }}
          />
          {gameOverMsg && (
            <div className="card" style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 18px', borderColor: 'var(--accent)' }}>
              <b>{gameOverMsg}</b>
              <button className="btn btn-primary btn-sm" onClick={() => onAnalyzeGame(startFen, moveHistory)}>
                <Search size={13} /> 复盘分析
              </button>
              <button className="btn btn-sm" onClick={startGame}>再来一局</button>
            </div>
          )}
        </div>

        <div className="card" style={{ width: 250, maxHeight: 540, display: 'flex', flexDirection: 'column', padding: 12 }}>
          <div style={{ fontWeight: 700, marginBottom: 8, display: 'flex', justifyContent: 'space-between' }}>
            <span>着法记录</span>
            <span className="badge">{parsed.side === 'w' ? '红方走' : '黑方走'}</span>
          </div>
          <div style={{ flex: 1, overflowY: 'auto', fontSize: 13, display: 'grid', gridTemplateColumns: '28px 1fr 1fr', gap: '4px 6px', alignContent: 'start' }}>
            {Array.from({ length: Math.ceil(moveHistory.length / 2) }).map((_, idx) => {
              const rIdx = idx * 2;
              const bIdx = idx * 2 + 1;
              return (
                <React.Fragment key={idx}>
                  <span style={{ color: 'var(--text-muted)' }}>{idx + 1}.</span>
                  <span style={{ color: 'var(--red)', fontWeight: 600 }}>{uciToZh(fenHistory[rIdx], moveHistory[rIdx])}</span>
                  <span>{moveHistory[bIdx] ? uciToZh(fenHistory[bIdx], moveHistory[bIdx]) : ''}</span>
                </React.Fragment>
              );
            })}
          </div>
          <button
            className="btn btn-outline-accent btn-sm"
            style={{ marginTop: 10 }}
            onClick={() => onAnalyzeGame(startFen, moveHistory)}
          >
            <Search size={13} /> 转为分析模式
          </button>
        </div>
      </div>
    </div>
  );
};
