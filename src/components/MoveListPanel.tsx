import React from 'react';
import { BarChart2, BookOpen } from 'lucide-react';
import type { AppSettings, GameTree, MoveMark, MoveNode } from '../types/xiangqi';
import { getActiveLine } from '../core/tree';
import { t } from '../core/i18n';

interface MoveListPanelProps {
  tree: GameTree;
  settings: AppSettings;
  hasAnalysisResult: boolean;
  onSelectNode: (id: string) => void;
  onOpenGameAnalysis: () => void;
}

function renderMark(mark?: MoveMark) {
  if (!mark || mark === 'good' || mark === 'book') return null;
  const label =
    mark === 'brilliant' ? '!!' : mark === 'great' ? '!' : mark === 'inaccuracy' ? '?!' : mark === 'mistake' ? '?' : '??';
  return <span className={`mark-badge mark-${mark}`}>{label}</span>;
}

export const MoveListPanel: React.FC<MoveListPanelProps> = ({
  tree,
  settings,
  hasAnalysisResult,
  onSelectNode,
  onOpenGameAnalysis,
}) => {
  const lang = settings.language;
  const line = getActiveLine(tree);
  const moves = line.slice(1); // skip root

  const pairs: { round: number; red: MoveNode; black?: MoveNode }[] = [];
  for (let i = 0; i < moves.length; i += 2) {
    pairs.push({ round: Math.floor(i / 2) + 1, red: moves[i], black: moves[i + 1] });
  }

  const renderChip = (node: MoveNode | undefined, color: 'red' | 'black') => {
    if (!node) return <div />;
    const isAct = tree.currentId === node.id;
    const parent = node.parentId ? tree.nodes[node.parentId] : null;
    const hasBranch = Boolean(parent && parent.childrenIds.length > 1);
    return (
      <button
        className={`move-chip ${color} ${isAct ? 'active' : ''}`}
        onClick={() => onSelectNode(node.id)}
      >
        <span>{node.zh}</span>
        {node.isBook && (
          <span className="book-badge" title={node.openingName || '开局谱着'}>
            <BookOpen size={9} />
          </span>
        )}
        {settings.showAnalysisInMoveList && settings.showMoveMarks && renderMark(node.analysis?.mark)}
        {hasBranch && <span style={{ width: 5, height: 5, borderRadius: '50%', background: 'var(--accent)' }} title="含变着" />}
      </button>
    );
  };

  return (
    <div className="panel-box" style={{ flex: 1, minHeight: 150 }}>
      <div className="panel-body" style={{ paddingTop: 6 }}>
        <div
          className={`move-list-start ${tree.currentId === tree.rootId ? 'active' : ''}`}
          onClick={() => onSelectNode(tree.rootId)}
        >
          {t(lang, 'start')}
        </div>

        {pairs.length === 0 ? (
          <div style={{ textAlign: 'center', color: 'var(--text-muted)', fontSize: 12, padding: '16px 8px' }}>
            点击或拖动棋子开始走棋
          </div>
        ) : (
          pairs.map((p) => (
            <div key={p.round} className="move-row">
              <div className="move-num">{p.round}.</div>
              {renderChip(p.red, 'red')}
              {renderChip(p.black, 'black')}
            </div>
          ))
        )}
      </div>

      <div style={{ padding: '6px 10px 8px', borderTop: '1px solid var(--border)', flexShrink: 0 }}>
        <button
          className="btn"
          style={{
            width: '100%',
            color: 'var(--accent)',
            borderColor: 'var(--border)',
            background: 'var(--bg-subtle)',
            fontSize: 12.5,
            padding: '6px 10px',
          }}
          onClick={onOpenGameAnalysis}
        >
          <BarChart2 size={14} />
          <span>{hasAnalysisResult ? t(lang, 'gameAnalysis') : t(lang, 'analyzeGame')}</span>
        </button>
      </div>
    </div>
  );
};
