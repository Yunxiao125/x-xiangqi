import React, { useMemo, useState } from 'react';
import { RotateCcw, Eraser, RotateCw, FlipHorizontal2, Lightbulb } from 'lucide-react';
import type { AppSettings, BoardGrid, Piece, PieceType, Pos, Side } from '../types/xiangqi';
import {
  cloneGrid,
  emptyGrid,
  mirrorGrid,
  PIECE_CHAR_ZH,
  PIECE_COUNT_LIMIT,
  rotateGrid,
} from '../core/board';
import {
  cloneJieqiPool,
  countHiddenOnBoard,
  createInitialJieqiGrid,
  createInitialJieqiPool,
  totalRemainingInPool,
  validateJieqiSetup,
  type JieqiPool,
} from '../core/jieqi';
import { Board } from './Board';

interface JieqiEditModeProps {
  initialGrid: BoardGrid;
  initialPool: JieqiPool;
  initialSide: Side;
  settings: AppSettings;
  onCancel: () => void;
  onDone: (grid: BoardGrid, pool: JieqiPool, side: Side) => void;
  onToast: (msg: string) => void;
}

const SLOT_BY_POS = (r: number, c: number): PieceType => {
  if (r === 0 || r === 9) {
    const row: PieceType[] = ['r', 'n', 'b', 'a', 'k', 'a', 'b', 'n', 'r'];
    return row[c] || 'p';
  }
  if ((r === 2 || r === 7) && (c === 1 || c === 7)) return 'c';
  return 'p';
};

const TRAY_TYPES: ('hidden' | PieceType)[] = ['hidden', 'r', 'n', 'b', 'a', 'k', 'c', 'p'];
const POOL_TYPES: PieceType[] = ['r', 'n', 'b', 'a', 'c', 'p'];

export const JieqiEditMode: React.FC<JieqiEditModeProps> = ({
  initialGrid,
  initialPool,
  initialSide,
  settings,
  onCancel,
  onDone,
  onToast,
}) => {
  const [grid, setGrid] = useState<BoardGrid>(() => cloneGrid(initialGrid));
  const [pool, setPool] = useState<JieqiPool>(() => cloneJieqiPool(initialPool));
  const [side, setSide] = useState<Side>(initialSide);
  const [picked, setPicked] = useState<{ side: Side; kind: 'hidden' | PieceType } | null>(null);
  const [selectedSq, setSelectedSq] = useState<Pos | null>(null);

  const placedKings = useMemo(() => {
    const c = { w: 0, b: 0 };
    grid.forEach((row) =>
      row.forEach((p) => {
        if (p && p.type === 'k') c[p.side]++;
      })
    );
    return c;
  }, [grid]);

  const hiddenRed = useMemo(() => countHiddenOnBoard(grid, 'w'), [grid]);
  const hiddenBlack = useMemo(() => countHiddenOnBoard(grid, 'b'), [grid]);
  const poolRed = useMemo(() => totalRemainingInPool(pool, 'w'), [pool]);
  const poolBlack = useMemo(() => totalRemainingInPool(pool, 'b'), [pool]);

  const handleSquareClick = (pos: Pos) => {
    const existing = grid[pos.r][pos.c];
    if (picked) {
      const next = cloneGrid(grid);
      if (picked.kind === 'hidden') {
        const same = existing && existing.hidden && existing.side === picked.side;
        if (same) {
          next[pos.r][pos.c] = null;
        } else {
          next[pos.r][pos.c] = {
            side: picked.side,
            type: SLOT_BY_POS(pos.r, pos.c),
            hidden: true,
            slotType: SLOT_BY_POS(pos.r, pos.c),
          };
        }
      } else {
        const same = existing && !existing.hidden && existing.side === picked.side && existing.type === picked.kind;
        if (same) {
          next[pos.r][pos.c] = null;
        } else {
          if (picked.kind === 'k' && placedKings[picked.side] >= 1 && (!existing || existing.type !== 'k' || existing.side !== picked.side)) {
            onToast('每方最多只能放置一个将/帅');
            return;
          }
          next[pos.r][pos.c] = {
            side: picked.side,
            type: picked.kind,
            hidden: false,
            slotType: picked.kind,
          };
        }
      }
      setGrid(next);
      return;
    }

    if (selectedSq) {
      if (selectedSq.r === pos.r && selectedSq.c === pos.c) {
        setSelectedSq(null);
        return;
      }
      const next = cloneGrid(grid);
      next[pos.r][pos.c] = next[selectedSq.r][selectedSq.c];
      next[selectedSq.r][selectedSq.c] = null;
      setGrid(next);
      setSelectedSq(null);
      return;
    }

    if (existing) setSelectedSq(pos);
  };

  const handleMoveDrop = (from: Pos, to: Pos) => {
    const next = cloneGrid(grid);
    next[to.r][to.c] = next[from.r][from.c];
    next[from.r][from.c] = null;
    setGrid(next);
    setSelectedSq(null);
  };

  const handleDragOff = (from: Pos) => {
    const next = cloneGrid(grid);
    next[from.r][from.c] = null;
    setGrid(next);
    setSelectedSq(null);
  };

  const adjustPool = (s: Side, t: PieceType, delta: number) => {
    setPool((prev) => {
      const next = cloneJieqiPool(prev);
      const val = Math.max(0, Math.min(PIECE_COUNT_LIMIT[t], next[s][t] + delta));
      next[s][t] = val;
      return next;
    });
  };

  const handleDone = () => {
    const v = validateJieqiSetup(grid, pool, side);
    if (!v.ok) {
      onToast(v.error || '揭棋局面不合法');
      return;
    }
    if (v.warning) onToast(v.warning);
    onDone(grid, pool, side);
  };

  const renderTrayRow = (s: Side) => (
    <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
      {TRAY_TYPES.map((k) => {
        const isHidden = k === 'hidden';
        const active = picked?.side === s && picked?.kind === k;
        const dimmed = k === 'k' && placedKings[s] >= 1 && !active;
        const sample: Piece | null = isHidden ? null : { side: s, type: k };
        return (
          <button
            key={`${s}_${k}`}
            onClick={() => {
              if (selectedSq) {
                const next = cloneGrid(grid);
                next[selectedSq.r][selectedSq.c] = null;
                setGrid(next);
                setSelectedSq(null);
                return;
              }
              setPicked(active ? null : { side: s, kind: k });
            }}
            title={isHidden ? `${s === 'w' ? '红' : '黑'}方暗子` : `${s === 'w' ? '红' : '黑'}${PIECE_CHAR_ZH[s][k]}`}
            style={{
              width: 42,
              height: 42,
              borderRadius: '50%',
              border: active ? '3px solid var(--accent)' : '1.5px solid rgba(255,255,255,0.68)',
              background:
                s === 'w'
                  ? 'radial-gradient(circle at 36% 26%, #d93136 0%, #b51b21 44%, #8d1116 78%, #63080c 100%)'
                  : 'radial-gradient(circle at 36% 26%, #565860 0%, #2c2e34 42%, #17181c 76%, #090a0c 100%)',
              color: '#fff',
              fontFamily: 'var(--font-piece)',
              fontSize: 21,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              opacity: dimmed ? 0.38 : 1,
              boxShadow: active
                ? '0 0 0 2px var(--accent-soft), 0 4px 10px rgba(0,0,0,0.35)'
                : '0 2px 5px rgba(0,0,0,0.36), inset 0 -2px 4px rgba(0,0,0,0.35)',
              position: 'relative',
            }}
          >
            {isHidden ? (
              <span
                style={{
                  width: 30,
                  height: 30,
                  borderRadius: '50%',
                  border: '1.25px solid rgba(255,255,255,0.58)',
                  display: 'block',
                }}
              />
            ) : (
              sample && PIECE_CHAR_ZH[sample.side][sample.type]
            )}
          </button>
        );
      })}
    </div>
  );

  const renderPoolSteppers = (s: Side) => (
    <div style={{ marginBottom: 8 }}>
      <div style={{ fontSize: 12, fontWeight: 600, color: s === 'w' ? 'var(--red)' : 'var(--text)', marginBottom: 5 }}>
        {s === 'w' ? `红方 盘上暗子 ${hiddenRed} · 池 ${poolRed}` : `黑方 盘上暗子 ${hiddenBlack} · 池 ${poolBlack}`}
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 5 }}>
        {POOL_TYPES.map((t) => (
          <div
            key={`${s}_${t}`}
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              background: 'var(--bg-subtle)',
              borderRadius: 6,
              padding: '3px 5px',
              fontSize: 12,
            }}
          >
            <span
              style={{
                width: 20,
                height: 20,
                borderRadius: '50%',
                background: s === 'w' ? '#b51b21' : '#2c2e34',
                color: '#fff',
                fontFamily: 'var(--font-piece)',
                fontSize: 12,
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              {PIECE_CHAR_ZH[s][t]}
            </span>
            <button
              style={{ border: 'none', background: 'transparent', padding: '0 3px', fontWeight: 700, color: 'var(--text-secondary)' }}
              onClick={() => adjustPool(s, t, -1)}
            >
              -
            </button>
            <span style={{ fontWeight: 700, minWidth: 12, textAlign: 'center' }}>{pool[s][t]}</span>
            <button
              style={{ border: 'none', background: 'transparent', padding: '0 3px', fontWeight: 700, color: 'var(--text-secondary)' }}
              onClick={() => adjustPool(s, t, 1)}
            >
              +
            </button>
          </div>
        ))}
      </div>
    </div>
  );

  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', background: 'var(--bg-panel)', minHeight: 0 }}>
      <div
        style={{
          height: 52,
          padding: '0 20px',
          borderBottom: '1px solid var(--border)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexShrink: 0,
        }}
      >
        <button className="btn" onClick={onCancel}>取消</button>
        <div style={{ fontSize: 16, fontWeight: 700 }}>编辑局面</div>
        <button className="btn btn-primary" onClick={handleDone}>完成</button>
      </div>

      <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 26, padding: 14, overflow: 'auto', flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 }}>
          <Board
            grid={grid}
            sideToMove={side}
            settings={{ ...settings, showMoveDots: false, threatHints: false }}
            sizePx={448}
            selected={selectedSq}
            onSquareClick={handleSquareClick}
            onMoveDrop={handleMoveDrop}
            onDragOffBoard={handleDragOff}
            onContextMenu={(_e, pos) => {
              if (pos && grid[pos.r][pos.c]) {
                const next = cloneGrid(grid);
                next[pos.r][pos.c] = null;
                setGrid(next);
              }
            }}
          />

          {/* Bottom Piece Tray matching xiangqiai.com/#/jieqi Edit Position */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 12,
              background: '#d8b787',
              padding: '9px 12px',
              borderRadius: 10,
              boxShadow: 'inset 0 1px 4px rgba(0,0,0,0.12)',
              flexWrap: 'wrap',
              justifyContent: 'center',
            }}
          >
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {renderTrayRow('w')}
              {renderTrayRow('b')}
            </div>

            <div
              style={{
                background: 'rgba(255,255,255,0.52)',
                padding: '7px 10px',
                borderRadius: 8,
                display: 'flex',
                flexDirection: 'column',
                gap: 6,
                minWidth: 82,
                color: '#2c1e0e',
              }}
            >
              <button
                onClick={() => setSide('w')}
                style={{
                  border: 'none',
                  borderRadius: 6,
                  padding: '5px 8px',
                  fontSize: 13,
                  fontWeight: side === 'w' ? 700 : 500,
                  background: side === 'w' ? '#fff' : 'transparent',
                  color: '#b8252a',
                  boxShadow: side === 'w' ? '0 1px 4px rgba(0,0,0,0.15)' : 'none',
                }}
              >
                {side === 'w' ? '● ' : '○ '}红先
              </button>
              <button
                onClick={() => setSide('b')}
                style={{
                  border: 'none',
                  borderRadius: 6,
                  padding: '5px 8px',
                  fontSize: 13,
                  fontWeight: side === 'b' ? 700 : 500,
                  background: side === 'b' ? '#fff' : 'transparent',
                  color: '#1f2329',
                  boxShadow: side === 'b' ? '0 1px 4px rgba(0,0,0,0.15)' : 'none',
                }}
              >
                {side === 'b' ? '● ' : '○ '}黑先
              </button>
            </div>
          </div>
        </div>

        {/* Right Controls */}
        <div style={{ width: 288, display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div>
            <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', marginBottom: 6, fontWeight: 600 }}>局面</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <button className="btn" style={{ justifyContent: 'flex-start' }} onClick={() => { setGrid(createInitialJieqiGrid()); setPool(createInitialJieqiPool()); setSide('w'); }}>
                <RotateCcw size={15} /> 初始局面
              </button>
              <button
                className="btn"
                style={{ justifyContent: 'flex-start' }}
                onClick={() => {
                  const g = emptyGrid();
                  g[9][4] = { side: 'w', type: 'k', hidden: false, slotType: 'k' };
                  g[0][4] = { side: 'b', type: 'k', hidden: false, slotType: 'k' };
                  setGrid(g);
                  setPool({ w: { k: 0, r: 0, n: 0, b: 0, a: 0, c: 0, p: 0 }, b: { k: 0, r: 0, n: 0, b: 0, a: 0, c: 0, p: 0 } });
                }}
              >
                <Eraser size={15} /> 清空
              </button>
            </div>
          </div>

          <div>
            <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', marginBottom: 6, fontWeight: 600 }}>视角</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <button className="btn" style={{ justifyContent: 'flex-start' }} onClick={() => setGrid(rotateGrid(grid))}>
                <RotateCw size={15} /> 旋转棋盘
              </button>
              <button className="btn" style={{ justifyContent: 'flex-start' }} onClick={() => setGrid(mirrorGrid(grid))}>
                <FlipHorizontal2 size={15} /> 左右翻转
              </button>
            </div>
          </div>

          <div>
            <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', marginBottom: 6, fontWeight: 600 }}>暗子池</div>
            {renderPoolSteppers('w')}
            {renderPoolSteppers('b')}
          </div>

          <div style={{ background: 'var(--bg-subtle)', borderRadius: 10, padding: '10px 13px', fontSize: 12, color: 'var(--text-secondary)', lineHeight: 1.65 }}>
            <div style={{ fontWeight: 700, color: 'var(--text)', marginBottom: 4, display: 'flex', alignItems: 'center', gap: 5 }}>
              <Lightbulb size={14} color="#eab308" /> 怎么摆
            </div>
            <ul style={{ margin: 0, paddingLeft: 16 }}>
              <li>点棋子盒里的子，再点棋盘放上去</li>
              <li>点棋盘上的子，再点棋子盒拿走</li>
              <li>也可以直接拖，拖出棋盘就是拿走</li>
              <li>鼠标右键点棋子也能拿走</li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
};
