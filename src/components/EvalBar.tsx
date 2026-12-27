import React from 'react';
import { cpToScoreRate } from '../core/board';

interface EvalBarProps {
  score: number;
  scoreType: 'cp' | 'mate';
  heightPx: number;
  style3d?: boolean;
  flipped?: boolean;
}

export const EvalBar: React.FC<EvalBarProps> = ({
  score,
  scoreType,
  heightPx,
  style3d = true,
  flipped = false,
}) => {
  const redPct = Math.max(4, Math.min(96, cpToScoreRate(score, scoreType)));
  const topPct = flipped ? redPct : 100 - redPct;

  return (
    <div
      className={`eval-bar ${style3d ? 'style-3d' : ''}`}
      style={{ height: heightPx }}
      title={`红方预期得分率 ${redPct.toFixed(1)}%`}
    >
      <div
        className="eval-bar-black"
        style={{
          height: `${topPct}%`,
          background: flipped
            ? 'linear-gradient(90deg, #cf3338, #9c1c21)'
            : 'linear-gradient(90deg, #3c424d, #262a32)',
        }}
      />
      <div
        className="eval-bar-red"
        style={{
          background: flipped
            ? 'linear-gradient(90deg, #3c424d, #262a32)'
            : 'linear-gradient(90deg, #cf3338, #9c1c21)',
        }}
      />
    </div>
  );
};
