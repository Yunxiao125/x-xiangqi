import React, { useState } from 'react';
import { Trash2, RefreshCw, X } from 'lucide-react';
import type { AppSettings, GameTree, MoveNode } from '../types/xiangqi';
import { getMainline } from '../core/tree';
import { t } from '../core/i18n';

interface GameAnalysisCardProps {
  tree: GameTree;
  settings: AppSettings;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onSelectNode: (id: string) => void;
  onClear: () => void;
  onReAnalyze: () => void;
  onClose: () => void;
}

export const GameAnalysisCard: React.FC<GameAnalysisCardProps> = ({
  tree,
  settings,
  onUpdateSettings,
  onSelectNode,
  onClear,
  onReAnalyze,
  onClose,
}) => {
  const [tab, setTab] = useState<'brilliant' | 'mistakes'>('mistakes');
  const [sideFilter, setSideFilter] = useState<'all' | 'w' | 'b'>('all');
  const lang = settings.language;

  const line = getMainline(tree).slice(1);
  const redMoves = line.filter((n) => n.sideJustMoved === 'w' && n.analysis);
  const blackMoves = line.filter((n) => n.sideJustMoved === 'b' && n.analysis);

  const calcStats = (nodes: MoveNode[]) => {
    if (!nodes.length) return { acc: 100, avgLoss: 0 };
    const totalLoss = nodes.reduce((s, n) => s + (n.analysis?.lossPct || 0), 0);
    const avg = totalLoss / nodes.length;
    const acc = Math.max(0, Math.min(100, 100 - avg * 1.15));
    return { acc, avgLoss: avg };
  };

  const redStat = calcStats(redMoves);
  const blackStat = calcStats(blackMoves);
  const ratingText = (acc: number) =>
    acc >= 96 ? t(lang, 'perfect') : acc >= 88 ? t(lang, 'strong') : acc >= 75 ? t(lang, 'good') : t(lang, 'needsWork');

  const filtered = line.filter((n) => {
    if (sideFilter !== 'all' && n.sideJustMoved !== sideFilter) return false;
    const m = n.analysis?.mark;
    if (tab === 'brilliant') return m === 'brilliant' || m === 'great';
    return m === 'inaccuracy' || m === 'mistake' || m === 'blunder';
  });

  const mistakeCount = line.filter((n) => {
    const m = n.analysis?.mark;
    return m === 'inaccuracy' || m === 'mistake' || m === 'blunder';
  }).length;

  return (
    <div className="panel-box" style={{ flex: 1, minHeight: 190 }}>
      <div className="panel-header" style={{ paddingBottom: 4 }}>
        <span>{t(lang, 'gameAnalysis')}</span>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <span style={{ fontSize: 11, color: 'var(--text-muted)', fontWeight: 400 }}>{t(lang, 'moveMarks')}</span>
          <button
            className={`switch ${settings.showMoveMarks ? 'on' : ''}`}
            style={{ transform: 'scale(0.84)' }}
            onClick={() => onUpdateSettings({ showMoveMarks: !settings.showMoveMarks })}
          />
          <button className="icon-btn" style={{ width: 22, height: 22 }} onClick={onClose}>
            <X size={14} />
          </button>
        </div>
      </div>

      <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {/* Red / Black Accuracy cards (matches screenshot!) */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
          <div style={{ padding: '7px 9px', borderRadius: 8, background: 'var(--bg-subtle)', borderLeft: '3px solid var(--red)' }}>
            <div style={{ fontSize: 11.5, color: 'var(--red)', fontWeight: 600 }}>红方</div>
            <div style={{ fontSize: 14, fontWeight: 700 }}>{t(lang, 'accuracy')} {redStat.acc.toFixed(1)}%</div>
            <div style={{ fontSize: 11.5, color: 'var(--green)', fontWeight: 600 }}>{ratingText(redStat.acc)}</div>
            <div style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>{t(lang, 'avgLoss')} {redStat.avgLoss.toFixed(1)}%</div>
          </div>
          <div style={{ padding: '7px 9px', borderRadius: 8, background: 'var(--bg-subtle)', borderLeft: '3px solid #2c3440' }}>
            <div style={{ fontSize: 11.5, fontWeight: 600 }}>黑方</div>
            <div style={{ fontSize: 14, fontWeight: 700 }}>{t(lang, 'accuracy')} {blackStat.acc.toFixed(1)}%</div>
            <div style={{ fontSize: 11.5, color: 'var(--green)', fontWeight: 600 }}>{ratingText(blackStat.acc)}</div>
            <div style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>{t(lang, 'avgLoss')} {blackStat.avgLoss.toFixed(1)}%</div>
          </div>
        </div>

        {/* Tabs & side filter */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 4 }}>
          <div className="seg-tabs">
            <button className={`seg-tab ${tab === 'brilliant' ? 'active' : ''}`} onClick={() => setTab('brilliant')}>
              {t(lang, 'brilliant')}
            </button>
            <button className={`seg-tab ${tab === 'mistakes' ? 'active' : ''}`} onClick={() => setTab('mistakes')}>
              {t(lang, 'mistakes')} {mistakeCount}
            </button>
          </div>
          <div style={{ display: 'flex', gap: 2 }}>
            {(['all', 'w', 'b'] as const).map((s) => (
              <button
                key={s}
                onClick={() => setSideFilter(s)}
                style={{
                  border: 'none',
                  borderRadius: 5,
                  padding: '2px 6px',
                  fontSize: 11.5,
                  background: sideFilter === s ? 'var(--accent-soft)' : 'transparent',
                  color: sideFilter === s ? 'var(--accent)' : 'var(--text-secondary)',
                  fontWeight: sideFilter === s ? 600 : 400,
                }}
              >
                {s === 'all' ? t(lang, 'all') : s === 'w' ? t(lang, 'red') : t(lang, 'black')}
              </button>
            ))}
          </div>
        </div>

        {/* Filtered moves */}
        <div style={{ flex: 1, minHeight: 50, overflowY: 'auto' }}>
          {filtered.length === 0 ? (
            <div style={{ textAlign: 'center', color: 'var(--text-muted)', fontSize: 12, padding: '14px 4px' }}>
              {tab === 'mistakes' ? '没有问题着法' : '暂无亮点标记'}
            </div>
          ) : (
            filtered.map((n) => (
              <button
                key={n.id}
                onClick={() => onSelectNode(n.id)}
                style={{
                  width: '100%',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  border: 'none',
                  background: tree.currentId === n.id ? 'var(--accent-soft)' : 'transparent',
                  padding: '5px 7px',
                  borderRadius: 6,
                  fontSize: 12.5,
                }}
              >
                <span style={{ fontWeight: 600, color: n.sideJustMoved === 'w' ? 'var(--red)' : 'var(--text)' }}>
                  {n.zh}
                </span>
                <span style={{ fontSize: 11, color: n.analysis?.mark === 'blunder' ? 'var(--danger)' : 'var(--amber)' }}>
                  -{(n.analysis?.lossPct || 0).toFixed(1)}%
                </span>
              </button>
            ))
          )}
        </div>

        {/* Bottom actions (matches screenshot!) */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderTop: '1px solid var(--border)', paddingTop: 6 }}>
          <button className="icon-btn" onClick={onClear} title={t(lang, 'clearAnalysis')}>
            <Trash2 size={14} color="var(--danger)" />
          </button>
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12 }}>
            <span>{t(lang, 'recommendedMoves')}</span>
            <button
              className={`switch ${settings.showBestArrows ? 'on' : ''}`}
              style={{ transform: 'scale(0.84)' }}
              onClick={() => onUpdateSettings({ showBestArrows: !settings.showBestArrows })}
            />
          </label>
          <button className="icon-btn" onClick={onReAnalyze} title={t(lang, 'reAnalyze')}>
            <RefreshCw size={14} />
          </button>
        </div>
      </div>
    </div>
  );
};
