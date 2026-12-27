import React, { useMemo, useRef, useState } from 'react';
import { BookOpen } from 'lucide-react';
import type { AppSettings, BoardGrid, Move, Pos } from '../types/xiangqi';
import {
  getThreatSquares,
  isInCheck,
  parseFen,
  PIECE_CHAR_ZH,
} from '../core/board';

export interface BoardArrow {
  from: Pos;
  to: Pos;
  color: string;
  opacity?: number;
  label?: string;
}

interface BoardProps {
  grid: BoardGrid;
  sideToMove: 'w' | 'b';
  settings: AppSettings;
  flipped?: boolean;
  mirrored?: boolean;
  sizePx?: number;
  interactive?: boolean;
  selected?: Pos | null;
  legalMoves?: Move[];
  lastMove?: { from: Pos; to: Pos } | null;
  arrows?: BoardArrow[];
  badgePos?: Pos | null;
  badgeText?: string;
  badgeColor?: string;
  onSquareClick?: (pos: Pos) => void;
  onMoveDrop?: (from: Pos, to: Pos) => void;
  onDragOffBoard?: (from: Pos) => void;
  onContextMenu?: (e: React.MouseEvent, pos: Pos | null) => void;
  onRightClickArrow?: (from: Pos, to: Pos) => void;
  showBookBadge?: boolean;
}

const STAR_COORDS: [number, number][] = [
  [2, 1], [2, 7], [7, 1], [7, 7],
  [3, 0], [3, 2], [3, 4], [3, 6], [3, 8],
  [6, 0], [6, 2], [6, 4], [6, 6], [6, 8],
];

export const Board: React.FC<BoardProps> = ({
  grid,
  sideToMove,
  settings,
  flipped = false,
  mirrored = false,
  sizePx = 540,
  interactive = true,
  selected = null,
  legalMoves = [],
  lastMove = null,
  arrows = [],
  badgePos = null,
  badgeText,
  badgeColor = '#8c6239',
  onSquareClick,
  onMoveDrop,
  onDragOffBoard,
  onContextMenu,
  onRightClickArrow,
  showBookBadge = false,
}) => {
  const boardRef = useRef<HTMLDivElement>(null);
  const suppressClickRef = useRef(false);
  const [dragState, setDragState] = useState<{ from: Pos; x: number; y: number } | null>(null);
  const [rightStart, setRightStart] = useState<Pos | null>(null);

  // Geometry: 9 columns (8 intervals) x 10 rows (9 intervals) + margin
  const padX = sizePx * 0.063;
  const padY = sizePx * 0.056;
  const width = sizePx;
  const height = Math.round(sizePx * 1.11);
  const cellW = (width - padX * 2) / 8;
  const cellH = (height - padY * 2) / 9;
  const pieceDia = Math.min(cellW, cellH) * 0.94 * (settings.pieceSize / 100);

  const mapRC = (r: number, c: number) => {
    let vr = flipped ? 9 - r : r;
    let vc = flipped ? 8 - c : c;
    if (mirrored) vc = 8 - vc;
    return { x: padX + vc * cellW, y: padY + vr * cellH, vr, vc };
  };

  const clientToRC = (clientX: number, clientY: number): Pos | null => {
    const rect = boardRef.current?.getBoundingClientRect();
    if (!rect) return null;
    const lx = ((clientX - rect.left) / rect.width) * width;
    const ly = ((clientY - rect.top) / rect.height) * height;
    const vc = Math.round((lx - padX) / cellW);
    const vr = Math.round((ly - padY) / cellH);
    if (vr < 0 || vr > 9 || vc < 0 || vc > 8) return null;
    const mc = mirrored ? 8 - vc : vc;
    return { r: flipped ? 9 - vr : vr, c: flipped ? 8 - mc : mc };
  };

  const threatKeys = useMemo(() => {
    if (!settings.threatHints) return new Set<string>();
    const list = getThreatSquares(grid, sideToMove);
    return new Set(list.map((p) => `${p.r},${p.c}`));
  }, [grid, sideToMove, settings.threatHints]);

  const redInCheck = useMemo(() => isInCheck(grid, 'w'), [grid]);
  const blackInCheck = useMemo(() => isInCheck(grid, 'b'), [grid]);

  const legalMap = useMemo(() => {
    const m = new Map<string, Move>();
    legalMoves.forEach((mv) => m.set(`${mv.to.r},${mv.to.c}`, mv));
    return m;
  }, [legalMoves]);

  const handlePointerDownPiece = (e: React.PointerEvent, r: number, c: number) => {
    if (!interactive) return;
    if (e.button === 2) {
      setRightStart({ r, c });
      return;
    }
    e.stopPropagation();
    const p = grid[r][c];
    if (!p) return;
    const rect = boardRef.current?.getBoundingClientRect();
    if (rect && onMoveDrop) {
      setDragState({
        from: { r, c },
        x: ((e.clientX - rect.left) / rect.width) * width,
        y: ((e.clientY - rect.top) / rect.height) * height,
      });
    }
    suppressClickRef.current = true;
    onSquareClick?.({ r, c });
  };

  const handleBoardPointerMove = (e: React.PointerEvent) => {
    if (!dragState) return;
    const rect = boardRef.current?.getBoundingClientRect();
    if (!rect) return;
    setDragState({
      ...dragState,
      x: ((e.clientX - rect.left) / rect.width) * width,
      y: ((e.clientY - rect.top) / rect.height) * height,
    });
  };

  const handleBoardPointerUp = (e: React.PointerEvent) => {
    if (e.button === 2) {
      const end = clientToRC(e.clientX, e.clientY);
      if (rightStart && end && (rightStart.r !== end.r || rightStart.c !== end.c)) {
        onRightClickArrow?.(rightStart, end);
        setRightStart(null);
        return;
      }
      setRightStart(null);
      return;
    }
    if (!dragState) return;
    const target = clientToRC(e.clientX, e.clientY);
    const from = dragState.from;
    setDragState(null);
    if (!target) {
      onDragOffBoard?.(from);
      return;
    }
    if (target.r !== from.r || target.c !== from.c) {
      suppressClickRef.current = true;
      onMoveDrop?.(from, target);
    }
  };

  const handleBoardClick = (e: React.MouseEvent) => {
    if (!interactive) return;
    if (suppressClickRef.current) {
      suppressClickRef.current = false;
      return;
    }
    const pos = clientToRC(e.clientX, e.clientY);
    if (pos) onSquareClick?.(pos);
  };

  const handleContextMenu = (e: React.MouseEvent) => {
    if (!onContextMenu) return;
    e.preventDefault();
    const pos = clientToRC(e.clientX, e.clientY);
    onContextMenu(e, pos);
  };

  // Bottom/Top file coordinates
  const redCoords = ['九', '八', '七', '六', '五', '四', '三', '二', '一'];
  const blackCoords = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];
  const topLabels = flipped ? redCoords : blackCoords;
  const botLabels = flipped ? blackCoords : redCoords;
  const finalTop = mirrored ? [...topLabels].reverse() : topLabels;
  const finalBot = mirrored ? [...botLabels].reverse() : botLabels;

  const haloClass =
    settings.haloColor === 'azure'
      ? 'halo-azure'
      : settings.haloColor === 'gold'
      ? 'halo-gold'
      : settings.haloColor === 'jade'
      ? 'halo-jade'
      : '';

  // Render SVG crosshair star mark
  const renderStar = (r: number, c: number) => {
    const { x, y } = mapRC(r, c);
    const d = cellW * 0.08;
    const len = cellW * 0.16;
    const showLeft = mirrored ? c < 8 : c > 0;
    const showRight = mirrored ? c > 0 : c < 8;
    const segs: string[] = [];
    if (showLeft) {
      segs.push(`M${x - d - len},${y - d} L${x - d},${y - d} L${x - d},${y - d - len}`);
      segs.push(`M${x - d - len},${y + d} L${x - d},${y + d} L${x - d},${y + d + len}`);
    }
    if (showRight) {
      segs.push(`M${x + d + len},${y - d} L${x + d},${y - d} L${x + d},${y - d - len}`);
      segs.push(`M${x + d + len},${y + d} L${x + d},${y + d} L${x + d},${y + d + len}`);
    }
    return <path key={`st_${r}_${c}`} d={segs.join(' ')} fill="none" stroke="var(--board-line)" strokeWidth={1.3} opacity={0.75} />;
  };

  // Render directional arrow path
  const renderArrow = (arr: BoardArrow, idx: number) => {
    const a = mapRC(arr.from.r, arr.from.c);
    const b = mapRC(arr.to.r, arr.to.c);
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy);
    if (len < 10) return null;
    const ux = dx / len;
    const uy = dy / len;
    const startOff = pieceDia * 0.25;
    const endOff = pieceDia * 0.26;
    const sx = a.x + ux * startOff;
    const sy = a.y + uy * startOff;
    const ex = b.x - ux * endOff;
    const ey = b.y - uy * endOff;
    const strokeW =
      settings.arrowStyle === 'bold'
        ? cellW * 0.17
        : settings.arrowStyle === 'line'
        ? cellW * 0.08
        : cellW * 0.125;
    const headLen =
      settings.arrowStyle === 'sharp' ? strokeW * 2.7 : settings.arrowStyle === 'dart' ? strokeW * 2.4 : strokeW * 2.1;
    const headW = settings.arrowStyle === 'sharp' ? strokeW * 1.1 : strokeW * 1.45;
    const nx = -uy;
    const ny = ux;
    const lx = ex - ux * headLen;
    const ly = ey - uy * headLen;

    const op = arr.opacity ?? 0.85;
    return (
      <g key={`arr_${idx}`} opacity={op} style={{ pointerEvents: 'none' }}>
        <line x1={sx} y1={sy} x2={lx} y2={ly} stroke={arr.color} strokeWidth={strokeW} strokeLinecap="round" />
        <polygon
          points={`${ex},${ey} ${lx + nx * headW},${ly + ny * headW} ${lx - nx * headW},${ly - ny * headW}`}
          fill={arr.color}
        />
      </g>
    );
  };

  return (
    <div className={`board-outer ${settings.boardDimension === '3d' ? 'is-3d' : ''}`}>
      <div
        ref={boardRef}
        className={`board-surface board-theme-${settings.boardTheme} piece-theme-${settings.pieceTheme} ${settings.nightBoard ? 'night-on' : ''}`}
        style={{ width, height }}
        onPointerMove={handleBoardPointerMove}
        onPointerUp={handleBoardPointerUp}
        onClick={handleBoardClick}
        onContextMenu={handleContextMenu}
      >
        {/* SVG Board Lines, River Text, Coordinates, Reticle & Arrows */}
        <svg width={width} height={height} style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}>
          {/* Outer double border */}
          <rect
            x={padX - 6}
            y={padY - 6}
            width={cellW * 8 + 12}
            height={cellH * 9 + 12}
            fill="none"
            stroke="var(--board-line)"
            strokeWidth={2.4}
            opacity={0.85}
          />
          <rect
            x={padX}
            y={padY}
            width={cellW * 8}
            height={cellH * 9}
            fill="none"
            stroke="var(--board-line)"
            strokeWidth={1.3}
          />

          {/* Horizontal lines */}
          {Array.from({ length: 8 }).map((_, i) => {
            const y = padY + (i + 1) * cellH;
            return (
              <line key={`h_${i}`} x1={padX} y1={y} x2={padX + cellW * 8} y2={y} stroke="var(--board-line)" strokeWidth={1.2} />
            );
          })}

          {/* Vertical lines (broken across river for inner files) */}
          {Array.from({ length: 7 }).map((_, i) => {
            const x = padX + (i + 1) * cellW;
            return (
              <React.Fragment key={`v_${i}`}>
                <line x1={x} y1={padY} x2={x} y2={padY + cellH * 4} stroke="var(--board-line)" strokeWidth={1.2} />
                <line x1={x} y1={padY + cellH * 5} x2={x} y2={padY + cellH * 9} stroke="var(--board-line)" strokeWidth={1.2} />
              </React.Fragment>
            );
          })}

          {/* Palace diagonals */}
          <line x1={padX + cellW * 3} y1={padY} x2={padX + cellW * 5} y2={padY + cellH * 2} stroke="var(--board-line)" strokeWidth={1.2} />
          <line x1={padX + cellW * 5} y1={padY} x2={padX + cellW * 3} y2={padY + cellH * 2} stroke="var(--board-line)" strokeWidth={1.2} />
          <line x1={padX + cellW * 3} y1={padY + cellH * 7} x2={padX + cellW * 5} y2={padY + cellH * 9} stroke="var(--board-line)" strokeWidth={1.2} />
          <line x1={padX + cellW * 5} y1={padY + cellH * 7} x2={padX + cellW * 3} y2={padY + cellH * 9} stroke="var(--board-line)" strokeWidth={1.2} />

          {/* Star marks */}
          {STAR_COORDS.map(([r, c]) => renderStar(r, c))}

          {/* River branding text matching screenshot */}
          <text
            x={width / 2}
            y={padY + cellH * 4.54}
            textAnchor="middle"
            dominantBaseline="central"
            fill="var(--board-river-text)"
            fontSize={cellW * 0.44}
            fontFamily="var(--font-piece)"
            letterSpacing={cellW * 0.36}
          >
            x象棋
          </text>

          {/* Coordinates */}
          {settings.showCoords &&
            Array.from({ length: 9 }).map((_, c) => (
              <React.Fragment key={`coord_${c}`}>
                <text
                  x={padX + c * cellW}
                  y={padY * 0.42}
                  textAnchor="middle"
                  dominantBaseline="central"
                  fill="var(--board-coord)"
                  fontSize={Math.max(10, cellW * 0.21)}
                >
                  {finalTop[c]}
                </text>
                <text
                  x={padX + c * cellW}
                  y={height - padY * 0.42}
                  textAnchor="middle"
                  dominantBaseline="central"
                  fill="var(--board-coord)"
                  fontSize={Math.max(10, cellW * 0.21)}
                >
                  {finalBot[c]}
                </text>
              </React.Fragment>
            ))}

          {/* Last move origin reticle (matches screenshot!) */}
          {lastMove && settings.originMark !== 'none' && (() => {
            const o = mapRC(lastMove.from.r, lastMove.from.c);
            const r = pieceDia * 0.26;
            if (settings.originMark === 'dot') {
              return <circle cx={o.x} cy={o.y} r={r * 0.55} fill="#fff" opacity={0.85} />;
            }
            return (
              <g opacity={0.9}>
                <circle cx={o.x} cy={o.y} r={r} fill="none" stroke="#fff" strokeWidth={2.2} />
                <circle cx={o.x} cy={o.y} r={r * 0.48} fill="none" stroke="#fff" strokeWidth={1.6} />
                <line x1={o.x - r * 1.45} y1={o.y} x2={o.x + r * 1.45} y2={o.y} stroke="#fff" strokeWidth={1.8} />
                <line x1={o.x} y1={o.y - r * 1.45} x2={o.x} y2={o.y + r * 1.45} stroke="#fff" strokeWidth={1.8} />
              </g>
            );
          })()}

          {/* Legal move dots */}
          {settings.showMoveDots &&
            legalMoves.map((mv) => {
              const p = mapRC(mv.to.r, mv.to.c);
              const isCap = Boolean(grid[mv.to.r][mv.to.c]);
              return isCap ? (
                <circle
                  key={`lm_${mv.to.r}_${mv.to.c}`}
                  cx={p.x}
                  cy={p.y}
                  r={pieceDia * 0.52}
                  fill="none"
                  stroke="#1677ff"
                  strokeWidth={3}
                  opacity={0.78}
                />
              ) : (
                <circle
                  key={`lm_${mv.to.r}_${mv.to.c}`}
                  cx={p.x}
                  cy={p.y}
                  r={pieceDia * 0.19}
                  fill="#1677ff"
                  opacity={0.75}
                />
              );
            })}
        </svg>

        {/* Pieces Layer */}
        {grid.map((row, r) =>
          row.map((piece, c) => {
            if (!piece) return null;
            const pos = mapRC(r, c);
            const isSel = selected?.r === r && selected?.c === c;
            const isLastDest = lastMove?.to.r === r && lastMove?.to.c === c;
            const isDragging = dragState?.from.r === r && dragState?.from.c === c;
            const isKingChecked =
              piece.type === 'k' && ((piece.side === 'w' && redInCheck) || (piece.side === 'b' && blackInCheck));
            const isThreat = threatKeys.has(`${r},${c}`);
            const isLegalCap = legalMap.has(`${r},${c}`);
            const showHalo = isLastDest && settings.lastMoveMarker === 'halo';
            const selCls =
              isSel
                ? `selected sel-${settings.selectedPieceStyle}`
                : '';

            const left = isDragging && dragState ? dragState.x : pos.x;
            const top = isDragging && dragState ? dragState.y : pos.y;
            const rot = settings.flipOpponentPieces && piece.side === (flipped ? 'w' : 'b') ? 'rotate(180deg)' : '';

            return (
              <div
                key={`pc_${r}_${c}`}
                className={`xq-piece side-${piece.side} ${piece.hidden ? 'is-hidden' : ''} ${selCls} ${showHalo ? `last-move-halo ${haloClass}` : ''} ${isKingChecked ? 'in-check' : ''}`}
                style={{
                  width: pieceDia,
                  height: pieceDia,
                  left,
                  top,
                  fontSize: pieceDia * 0.64,
                  zIndex: isDragging ? 40 : isSel ? 30 : 10,
                  outline: isLegalCap
                    ? '3px solid rgba(22, 119, 255, 0.78)'
                    : isThreat
                    ? '2.5px dashed rgba(245, 158, 11, 0.92)'
                    : undefined,
                  transition: isDragging
                    ? 'none'
                    : `left ${settings.animDuration}s ease-out, top ${settings.animDuration}s ease-out, transform 0.14s ease`,
                  transform: rot ? `translate(-50%, -50%) ${rot}` : undefined,
                }}
                onPointerDown={(e) => handlePointerDownPiece(e, r, c)}
                onContextMenu={(e) => {
                  if (onContextMenu) {
                    e.preventDefault();
                    e.stopPropagation();
                    onContextMenu(e, { r, c });
                  }
                }}
              >
                <div className="xq-piece-inner">
                  {piece.hidden ? '' : PIECE_CHAR_ZH[piece.side][piece.type]}
                </div>
              </div>
            );
          })
        )}

        {/* Arrows Overlay Layer (on top of pieces for maximum clarity) */}
        <svg width={width} height={height} style={{ position: 'absolute', inset: 0, pointerEvents: 'none', zIndex: 20 }}>
          {arrows.map((a, idx) => renderArrow(a, idx))}
        </svg>

        {/* Book / Analysis badge attached to last move destination piece */}
        {badgePos && (showBookBadge || badgeText) && (() => {
          const p = mapRC(badgePos.r, badgePos.c);
          const bs = Math.max(19, pieceDia * 0.41);
          return (
            <div
              style={{
                position: 'absolute',
                left: p.x + pieceDia * 0.37,
                top: p.y - pieceDia * 0.37,
                width: bs,
                height: bs,
                borderRadius: '50%',
                background: badgeColor,
                color: '#fff',
                border: '2px solid #fff',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: Math.max(10, pieceDia * 0.24),
                fontWeight: 700,
                boxShadow: '0 2px 6px rgba(0,0,0,.32)',
                zIndex: 28,
                pointerEvents: 'none',
                transform: 'translate(-50%, -50%)',
              }}
            >
              {badgeText || <BookOpen size={Math.max(10, Math.round(bs * 0.56))} strokeWidth={2.4} />}
            </div>
          );
        })()}
      </div>
    </div>
  );
};

/** Compact mini-board preview for Puzzles, Daily puzzle, and Library cards */
export const MiniBoard: React.FC<{ fen: string; size?: number; cropTopHalf?: boolean }> = ({
  fen,
  size = 136,
  cropTopHalf = false,
}) => {
  const { grid } = useMemo(() => parseFen(fen), [fen]);
  const pad = size * 0.08;
  const rows = cropTopHalf ? 5 : 10;
  const height = cropTopHalf ? size * 0.62 : size * 1.1;
  const cw = (size - pad * 2) / 8;
  const ch = cropTopHalf ? (height - pad * 2) / 4 : (height - pad * 2) / 9;
  const dia = Math.min(cw, ch) * 0.9;

  return (
    <div
      style={{
        width: size,
        height,
        borderRadius: 6,
        background: 'linear-gradient(155deg, #e7c89b, #d5b27e)',
        border: '1px solid #b89362',
        position: 'relative',
        overflow: 'hidden',
        flexShrink: 0,
      }}
    >
      <svg width={size} height={height} style={{ position: 'absolute', inset: 0 }}>
        {Array.from({ length: rows }).map((_, r) => (
          <line
            key={`mh_${r}`}
            x1={pad}
            y1={pad + r * ch}
            x2={pad + cw * 8}
            y2={pad + r * ch}
            stroke="#5b3b1e"
            strokeWidth={0.7}
            opacity={0.7}
          />
        ))}
        {Array.from({ length: 9 }).map((_, c) => (
          <line
            key={`mv_${c}`}
            x1={pad + c * cw}
            y1={pad}
            x2={pad + c * cw}
            y2={pad + (rows - 1) * ch}
            stroke="#5b3b1e"
            strokeWidth={0.7}
            opacity={0.7}
          />
        ))}
        <line x1={pad + 3 * cw} y1={pad} x2={pad + 5 * cw} y2={pad + 2 * ch} stroke="#5b3b1e" strokeWidth={0.7} opacity={0.7} />
        <line x1={pad + 5 * cw} y1={pad} x2={pad + 3 * cw} y2={pad + 2 * ch} stroke="#5b3b1e" strokeWidth={0.7} opacity={0.7} />
        {!cropTopHalf && (
          <>
            <line x1={pad + 3 * cw} y1={pad + 7 * ch} x2={pad + 5 * cw} y2={pad + 9 * ch} stroke="#5b3b1e" strokeWidth={0.7} opacity={0.7} />
            <line x1={pad + 5 * cw} y1={pad + 7 * ch} x2={pad + 3 * cw} y2={pad + 9 * ch} stroke="#5b3b1e" strokeWidth={0.7} opacity={0.7} />
          </>
        )}
      </svg>
      {grid.slice(0, rows).map((row, r) =>
        row.map((p, c) =>
          p ? (
            <div
              key={`mp_${r}_${c}`}
              style={{
                position: 'absolute',
                left: pad + c * cw,
                top: pad + r * ch,
                width: dia,
                height: dia,
                borderRadius: '50%',
                transform: 'translate(-50%, -50%)',
                background: p.side === 'w' ? '#b8252a' : '#24262b',
                color: '#fff',
                border: '1px solid rgba(255,255,255,0.65)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: dia * 0.62,
                fontFamily: 'var(--font-piece)',
                fontWeight: 700,
                boxShadow: '0 1px 2px rgba(0,0,0,0.3)',
              }}
            >
              {PIECE_CHAR_ZH[p.side][p.type]}
            </div>
          ) : null
        )
      )}
    </div>
  );
};

/** Render a board snapshot to a downloadable PNG data URL */
export function renderBoardToPngDataUrl(grid: BoardGrid, flipped = false): string {
  const w = 640;
  const h = 710;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  const grad = ctx.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0, '#e8ca9e');
  grad.addColorStop(1, '#cfa872');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  const padX = 48;
  const padY = 46;
  const cw = (w - padX * 2) / 8;
  const ch = (h - padY * 2) / 9;

  ctx.strokeStyle = '#5b3b1e';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(padX - 6, padY - 6, cw * 8 + 12, ch * 9 + 12);
  ctx.lineWidth = 1.4;
  for (let r = 0; r < 10; r++) {
    ctx.beginPath();
    ctx.moveTo(padX, padY + r * ch);
    ctx.lineTo(padX + cw * 8, padY + r * ch);
    ctx.stroke();
  }
  for (let c = 0; c < 9; c++) {
    if (c === 0 || c === 8) {
      ctx.beginPath();
      ctx.moveTo(padX + c * cw, padY);
      ctx.lineTo(padX + c * cw, padY + ch * 9);
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.moveTo(padX + c * cw, padY);
      ctx.lineTo(padX + c * cw, padY + ch * 4);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(padX + c * cw, padY + ch * 5);
      ctx.lineTo(padX + c * cw, padY + ch * 9);
      ctx.stroke();
    }
  }
  const diag = (x1: number, y1: number, x2: number, y2: number) => {
    ctx.beginPath();
    ctx.moveTo(padX + x1 * cw, padY + y1 * ch);
    ctx.lineTo(padX + x2 * cw, padY + y2 * ch);
    ctx.stroke();
  };
  diag(3, 0, 5, 2); diag(5, 0, 3, 2);
  diag(3, 7, 5, 9); diag(5, 7, 3, 9);

  ctx.fillStyle = 'rgba(91,59,30,0.72)';
  ctx.font = 'bold 28px "KaiTi", serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('皮 卡 鱼 象 棋', w / 2, padY + ch * 4.5);

  const dia = Math.min(cw, ch) * 0.86;
  for (let r = 0; r < 10; r++) {
    for (let c = 0; c < 9; c++) {
      const p = grid[r][c];
      if (!p) continue;
      const vr = flipped ? 9 - r : r;
      const vc = flipped ? 8 - c : c;
      const x = padX + vc * cw;
      const y = padY + vr * ch;
      ctx.save();
      ctx.shadowColor = 'rgba(0,0,0,0.35)';
      ctx.shadowBlur = 5;
      ctx.shadowOffsetY = 2;
      ctx.beginPath();
      ctx.arc(x, y, dia / 2, 0, Math.PI * 2);
      ctx.fillStyle = p.side === 'w' ? '#b8252a' : '#24262b';
      ctx.fill();
      ctx.restore();

      ctx.strokeStyle = 'rgba(255,255,255,0.68)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(x, y, dia * 0.42, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = '#fff';
      ctx.font = `bold ${Math.round(dia * 0.56)}px "KaiTi", serif`;
      ctx.fillText(PIECE_CHAR_ZH[p.side][p.type], x, y + 1);
    }
  }
  return canvas.toDataURL('image/png');
}
