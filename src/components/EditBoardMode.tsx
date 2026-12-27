import React, { useMemo, useState } from 'react';
import { RotateCcw, Eraser, ArrowLeftRight, ScanLine, RotateCw, FlipHorizontal2, Lightbulb } from 'lucide-react';
import type { AppSettings, BoardGrid, Piece, PieceType, Pos, Side } from '../types/xiangqi';
import {
  cloneGrid,
  emptyGrid,
  mirrorGrid,
  parseFen,
  PIECE_CHAR_ZH,
  PIECE_COUNT_LIMIT,
  rotateGrid,
  START_FEN,
  swapSidesGrid,
  toFen,
  validateSetupGrid,
} from '../core/board';
import { Board } from './Board';

interface EditBoardModeProps {
  initialFen: string;
  settings: AppSettings;
  onCancel: () => void;
  onDone: (fen: string) => void;
  onToast: (msg: string) => void;
}

const TRAY_ORDER: PieceType[] = ['r', 'n', 'b', 'a', 'k', 'c', 'p'];

export const EditBoardMode: React.FC<EditBoardModeProps> = ({
  initialFen,
  settings,
  onCancel,
  onDone,
  onToast,
}) => {
  const init = useMemo(() => parseFen(initialFen), [initialFen]);
  const [grid, setGrid] = useState<BoardGrid>(() => cloneGrid(init.grid));
  const [side, setSide] = useState<Side>(init.side);
  const [pickedTray, setPickedTray] = useState<{ side: Side; type: PieceType } | null>(null);
  const [selectedSq, setSelectedSq] = useState<Pos | null>(null);

  const counts = useMemo(() => {
    const c: Record<Side, Record<PieceType, number>> = {
      w: { k: 0, a: 0, b: 0, n: 0, r: 0, c: 0, p: 0 },
      b: { k: 0, a: 0, b: 0, n: 0, r: 0, c: 0, p: 0 },
    };
    grid.forEach((row) =>
      row.forEach((p) => {
        if (p) c[p.side][p.type]++;
      })
    );
    return c;
  }, [grid]);

  const handleSquareClick = (pos: Pos) => {
    const existing = grid[pos.r][pos.c];
    if (pickedTray) {
      const next = cloneGrid(grid);
      const isSame = existing && existing.side === pickedTray.side && existing.type === pickedTray.type;
      if (isSame) {
        next[pos.r][pos.c] = null;
      } else {
        if (counts[pickedTray.side][pickedTray.type] >= PIECE_COUNT_LIMIT[pickedTray.type]) {
          onToast(`该棋子数量已达上限 (${PIECE_COUNT_LIMIT[pickedTray.type]})`);
          return;
        }
        next[pos.r][pos.c] = { side: pickedTray.side, type: pickedTray.type };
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

    if (existing) {
      setSelectedSq(pos);
    }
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

  const handleTrayClick = (s: Side, t: PieceType) => {
    if (selectedSq) {
      const next = cloneGrid(grid);
      next[selectedSq.r][selectedSq.c] = null;
      setGrid(next);
      setSelectedSq(null);
      return;
    }
    if (pickedTray && pickedTray.side === s && pickedTray.type === t) {
      setPickedTray(null);
    } else {
      setPickedTray({ side: s, type: t });
    }
  };

  const handleDone = () => {
    const res = validateSetupGrid(grid, side);
    if (!res.ok) {
      onToast(res.error || '局面不合法');
      return;
    }
    onDone(toFen(grid, side));
  };

  const handleScanPrompt = async () => {
    const fenStr = window.prompt('请输入或粘贴局面 FEN：', toFen(grid, side));
    if (!fenStr) return;
    const p = parseFen(fenStr);
    setGrid(p.grid);
    setSide(p.side);
    onToast('已载入 FEN 局面');
  };

  const renderTrayRow = (s: Side) => (
    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
      {TRAY_ORDER.map((t) => {
        const maxed = counts[s][t] >= PIECE_COUNT_LIMIT[t];
        const active = pickedTray?.side === s && pickedTray?.type === t;
        const sample: Piece = { side: s, type: t };
        return (
          <button
            key={`${s}_${t}`}
            onClick={() => handleTrayClick(s, t)}
            title={`${s === 'w' ? '红' : '黑'}${PIECE_CHAR_ZH[s][t]} (${counts[s][t]}/${PIECE_COUNT_LIMIT[t]})`}
            style={{
              width: 44,
              height: 44,
              borderRadius: '50%',
              border: active ? '3px solid var(--accent)' : '2px solid rgba(255,255,255,0.65)',
              background:
                s === 'w'
                  ? 'radial-gradient(circle at 32% 28%, #d6353a, #8b1317)'
                  : 'radial-gradient(circle at 32% 28%, #4b4e56, #181a1e)',
              color: '#fff',
              fontFamily: 'var(--font-piece)',
              fontSize: 22,
              fontWeight: 700,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              opacity: maxed && !active ? 0.36 : 1,
              boxShadow: active ? '0 0 0 2px var(--accent-soft), 0 4px 10px rgba(0,0,0,0.3)' : '0 2px 5px rgba(0,0,0,0.3)',
            }}
          >
            {PIECE_CHAR_ZH[sample.side][sample.type]}
          </button>
        );
      })}
    </div>
  );

  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', background: 'var(--bg-panel)', minHeight: 0 }}>
      {/* Top Bar */}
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

      {/* Main content */}
      <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 28, padding: 16, overflow: 'auto', flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
          <Board
            grid={grid}
            sideToMove={side}
            settings={{ ...settings, showMoveDots: false, threatHints: false }}
            sizePx={460}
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

          {/* Bottom piece tray + To move box (matches step_40.png!) */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 14,
              background: '#d8b787',
              padding: '10px 14px',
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
                background: 'rgba(255,255,255,0.45)',
                padding: '8px 12px',
                borderRadius: 8,
                display: 'flex',
                flexDirection: 'column',
                gap: 6,
                minWidth: 92,
                color: '#2c1e0e',
              }}
            >
              <div style={{ fontSize: 12, fontWeight: 700, textAlign: 'center' }}>先走方</div>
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
                {side === 'w' ? '● ' : '○ '}红方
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
                {side === 'b' ? '● ' : '○ '}黑方
              </button>
            </div>
          </div>
        </div>

        {/* Right Controls */}
        <div style={{ width: 240, display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div>
            <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', marginBottom: 6, fontWeight: 600 }}>局面</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <button className="btn" style={{ justifyContent: 'flex-start' }} onClick={() => { setGrid(parseFen(START_FEN).grid); setSide('w'); }}>
                <RotateCcw size={15} /> 复位初始局面
              </button>
              <button className="btn" style={{ justifyContent: 'flex-start' }} onClick={() => { const g = emptyGrid(); g[9][4] = { side: 'w', type: 'k' }; g[0][4] = { side: 'b', type: 'k' }; setGrid(g); }}>
                <Eraser size={15} /> 清空（仅留将帅）
              </button>
              <button className="btn" style={{ justifyContent: 'flex-start' }} onClick={() => { setGrid(swapSidesGrid(grid)); setSide(side === 'w' ? 'b' : 'w'); }}>
                <ArrowLeftRight size={15} /> 红黑互换
              </button>
              <button className="btn" style={{ justifyContent: 'flex-start' }} onClick={handleScanPrompt}>
                <ScanLine size={15} /> 粘贴 FEN 识别
              </button>
            </div>
          </div>

          <div>
            <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', marginBottom: 6, fontWeight: 600 }}>视图</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <button className="btn" style={{ justifyContent: 'flex-start' }} onClick={() => setGrid(rotateGrid(grid))}>
                <RotateCw size={15} /> 旋转 180°
              </button>
              <button className="btn" style={{ justifyContent: 'flex-start' }} onClick={() => setGrid(mirrorGrid(grid))}>
                <FlipHorizontal2 size={15} /> 左右镜像
              </button>
            </div>
          </div>

          <div style={{ background: 'var(--bg-subtle)', borderRadius: 10, padding: '12px 14px', fontSize: 12, color: 'var(--text-secondary)', lineHeight: 1.65 }}>
            <div style={{ fontWeight: 700, color: 'var(--text)', marginBottom: 4, display: 'flex', alignItems: 'center', gap: 5 }}>
              <Lightbulb size={14} color="#eab308" /> 摆棋操作说明
            </div>
            <ul style={{ margin: 0, paddingLeft: 16 }}>
              <li>点击下方棋子盒选中棋子，再点击棋盘放置</li>
              <li>点击棋盘上的棋子，再点击下方棋盘或棋子盒可移动/删除</li>
              <li>直接拖拽棋子到目标位置；拖出棋盘即可删除</li>
              <li>右键点击棋盘上的棋子可快速删除</li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
};
