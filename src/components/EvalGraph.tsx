import React, { useState } from 'react';
import type { MoveNode } from '../types/xiangqi';
import { formatScoreZh } from '../core/board';

interface EvalGraphProps {
  line: MoveNode[];
  currentId: string;
  onSelectNode: (id: string) => void;
  height?: number;
  lang?: string;
}

export const EvalGraph: React.FC<EvalGraphProps> = ({
  line,
  currentId,
  onSelectNode,
  height = 128,
  lang = 'zh-CN',
}) => {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const w = 260;
  const h = height;
  const padL = 8;
  const padR = 8;
  const padT = 14;
  const padB = 18;
  const plotW = w - padL - padR;
  const plotH = h - padT - padB;

  const points = line.map((node, i) => {
    const raw = node.analysis
      ? node.analysis.scoreType === 'mate'
        ? node.analysis.score > 0 ? 500 : -500
        : node.analysis.score
      : 0;
    const clamped = Math.max(-500, Math.min(500, raw));
    const x = line.length <= 1 ? padL : padL + (i / (line.length - 1)) * plotW;
    const y = padT + (1 - (clamped + 500) / 1000) * plotH;
    return { i, node, x, y, hasData: Boolean(node.analysis), raw };
  });

  const curIdx = Math.max(0, line.findIndex((n) => n.id === currentId));
  const curPt = points[curIdx] || points[0];
  const polyLine = points.map((p) => `${p.x},${p.y}`).join(' ');
  const midY = padT + plotH / 2;

  const activeTipIdx = hoverIdx ?? curIdx;
  const tipPt = points[activeTipIdx];

  return (
    <div style={{ width: '100%', height: '100%', position: 'relative', padding: '2px 6px 4px', display: 'flex', flexDirection: 'column' }}>
      <svg
        viewBox={`0 0 ${w} ${h}`}
        style={{ width: '100%', height: '100%', minHeight: 84, cursor: 'pointer', display: 'block' }}
        onMouseLeave={() => setHoverIdx(null)}
        onMouseMove={(e) => {
          if (points.length <= 1) return;
          const rect = e.currentTarget.getBoundingClientRect();
          const lx = ((e.clientX - rect.left) / rect.width) * w;
          const ratio = Math.max(0, Math.min(1, (lx - padL) / plotW));
          setHoverIdx(Math.round(ratio * (points.length - 1)));
        }}
        onClick={() => {
          if (hoverIdx !== null && points[hoverIdx]) {
            onSelectNode(points[hoverIdx].node.id);
          }
        }}
      >
        {/* Reference horizontal lines */}
        <line x1={padL} y1={padT + plotH * 0.25} x2={w - padR} y2={padT + plotH * 0.25} stroke="var(--border)" strokeDasharray="3 3" />
        <line x1={padL} y1={midY} x2={w - padR} y2={midY} stroke="var(--border-strong)" strokeWidth={1} />
        <line x1={padL} y1={padT + plotH * 0.75} x2={w - padR} y2={padT + plotH * 0.75} stroke="var(--border)" strokeDasharray="3 3" />

        {/* Labels */}
        <text x={padL + 1} y={padT - 2} fontSize="10" fill="var(--red)">{lang === 'en' ? 'R' : '红'}</text>
        <text x={padL + 1} y={padT + plotH * 0.25 + 3} fontSize="9.5" fill="var(--text-muted)">+250</text>
        <text x={padL + 1} y={midY - 2} fontSize="9.5" fill="var(--text-muted)">0</text>
        <text x={padL + 1} y={padT + plotH * 0.75 + 3} fontSize="9.5" fill="var(--text-muted)">-250</text>
        <text x={padL + 1} y={h - 4} fontSize="10" fill="var(--text)">{lang === 'en' ? 'B' : '黑'}</text>
        <text x={w - padR} y={h - 4} fontSize="9.5" textAnchor="end" fill="var(--text-muted)">
          {Math.max(0, line.length - 1)}
        </text>

        {/* Active cursor vertical line */}
        {curPt && (
          <line x1={curPt.x} y1={padT} x2={curPt.x} y2={padT + plotH} stroke="var(--accent)" strokeWidth={1.3} strokeDasharray="3 2" opacity={0.7} />
        )}

        {/* Evaluation curve */}
        {points.length > 1 && (
          <polyline fill="none" stroke="var(--text)" strokeWidth={1.6} points={polyLine} opacity={0.8} />
        )}

        {/* Nodes */}
        {points.map((p) => {
          const isCur = p.i === curIdx;
          const m = p.node.analysis?.mark;
          const fill = isCur
            ? '#dc2626'
            : m === 'blunder'
            ? '#ef4444'
            : m === 'mistake'
            ? '#f97316'
            : m === 'brilliant'
            ? '#0d9488'
            : p.raw >= 0
            ? 'var(--red)'
            : '#374151';
          if (!isCur && !p.hasData && p.i !== hoverIdx && p.i !== 0) return null;
          return (
            <circle key={p.node.id} cx={p.x} cy={p.y} r={isCur ? 3.5 : 2.3} fill={fill} />
          );
        })}
      </svg>

      {tipPt && (
        <div
          style={{
            position: 'absolute',
            left: 10,
            bottom: 18,
            fontSize: 11,
            fontWeight: 600,
            padding: '1px 7px',
            borderRadius: 5,
            background: 'var(--bg-panel)',
            border: '1px solid var(--border)',
            boxShadow: 'var(--shadow-sm)',
            pointerEvents: 'none',
          }}
        >
          {tipPt.node.analysis
            ? formatScoreZh(tipPt.node.analysis.score, tipPt.node.analysis.scoreType, lang)
            : `${tipPt.node.zh} · 待分析`}
        </div>
      )}
    </div>
  );
};
