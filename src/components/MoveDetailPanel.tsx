import React, { useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  BookmarkPlus,
  MessageSquarePlus,
  Play,
  ArrowUp,
  ArrowDown,
  Trash2,
  Settings,
  Microscope,
} from 'lucide-react';
import type { AppSettings, GameTree } from '../types/xiangqi';
import { cpToScoreRate, cpToWdl } from '../core/board';
import { t } from '../core/i18n';

interface MoveDetailPanelProps {
  tree: GameTree;
  settings: AppSettings;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onStepPrev: () => void;
  onStepNext: () => void;
  onSelectNode: (id: string) => void;
  onUpdateComment: (id: string, comment: string) => void;
  onDeleteNode: (id: string) => void;
  onReorderChild: (parentId: string, childId: string, dir: -1 | 1) => void;
  onSaveMistake: () => void;
  onThoroughAnalyze: () => void;
  onOpenThoroughCfg: () => void;
}

export const MoveDetailPanel: React.FC<MoveDetailPanelProps> = ({
  tree,
  settings,
  onUpdateSettings,
  onStepPrev,
  onStepNext,
  onSelectNode,
  onUpdateComment,
  onDeleteNode,
  onReorderChild,
  onSaveMistake,
  onThoroughAnalyze,
  onOpenThoroughCfg,
}) => {
  const [editingNote, setEditingNote] = useState(false);
  const lang = settings.language;
  const node = tree.nodes[tree.currentId];
  const parent = node?.parentId ? tree.nodes[node.parentId] : null;
  const alternatives = parent ? parent.childrenIds.map((id) => tree.nodes[id]).filter(Boolean) : [];

  const curRate = node?.analysis ? cpToScoreRate(node.analysis.score, node.analysis.scoreType) : 55.2;
  const prevRate = parent?.analysis ? cpToScoreRate(parent.analysis.score, parent.analysis.scoreType) : curRate;
  const [rw, dw, bw] = node?.analysis?.wdl || cpToWdl(node?.analysis?.score || 0, node?.analysis?.scoreType || 'cp');

  return (
    <div className="panel-box" style={{ flex: 1, minHeight: 165 }}>
      <div className="panel-header" style={{ paddingBottom: 4 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
          <span style={{ fontSize: 13, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {node?.isBook ? `谱着 · ${node.openingName || '定式'}` : node?.openingName || t(lang, 'thisMove')}
          </span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 2 }}>
          {node && node.id !== tree.rootId && (
            <button className="btn btn-sm" style={{ padding: '2px 7px', fontSize: 11 }} onClick={onSaveMistake}>
              <BookmarkPlus size={12} /> {t(lang, 'saveToMistakes')}
            </button>
          )}
          <button className="icon-btn" style={{ width: 24, height: 24 }} onClick={onStepPrev} disabled={!parent}>
            <ChevronLeft size={14} />
          </button>
          <button className="icon-btn" style={{ width: 24, height: 24 }} onClick={onStepNext} disabled={!node?.childrenIds.length}>
            <ChevronRight size={14} />
          </button>
        </div>
      </div>

      <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {/* Score rate delta & WDL bar */}
        {node && node.id !== tree.rootId && node.analysis && (
          <div style={{ background: 'var(--bg-subtle)', borderRadius: 8, padding: '7px 9px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11.5, marginBottom: 4 }}>
              <span>{t(lang, 'scoreRate')} {prevRate.toFixed(1)}% → <b>{curRate.toFixed(1)}%</b></span>
              {node.analysis.lossPct !== undefined && node.analysis.lossPct > 0.2 && (
                <span style={{ color: node.analysis.lossPct >= 15 ? 'var(--danger)' : 'var(--amber)' }}>
                  -{node.analysis.lossPct.toFixed(1)}%
                </span>
              )}
            </div>
            <div className="wdl-bar">
              <div className="wdl-r" style={{ width: `${rw / 10}%` }} />
              <div className="wdl-d" style={{ width: `${dw / 10}%` }} />
              <div className="wdl-b" style={{ width: `${bw / 10}%` }} />
            </div>
          </div>
        )}

        {/* Comment editor */}
        {editingNote || node?.comment ? (
          <div>
            <textarea
              className="textarea"
              rows={2}
              placeholder="输入本步棋评或注释…"
              value={node?.comment || ''}
              onChange={(e) => node && onUpdateComment(node.id, e.target.value)}
              onBlur={() => { if (!node?.comment) setEditingNote(false); }}
              style={{ fontSize: 12.5, padding: '6px 8px', resize: 'vertical' }}
            />
          </div>
        ) : (
          <button
            className="btn btn-sm"
            style={{ justifyContent: 'flex-start', borderStyle: 'dashed', color: 'var(--text-secondary)' }}
            onClick={() => setEditingNote(true)}
          >
            <MessageSquarePlus size={13} />
            <span>{t(lang, 'addNote')}</span>
          </button>
        )}

        {/* Alternatives / Variations */}
        <div>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4, fontSize: 12, color: 'var(--text-secondary)' }}>
            <span>{t(lang, 'alternatives')}</span>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 11.5 }}>
              <span>{t(lang, 'boardArrows')}</span>
              <button
                className={`switch ${settings.showVarArrows ? 'on' : ''}`}
                style={{ transform: 'scale(0.82)' }}
                onClick={() => onUpdateSettings({ showVarArrows: !settings.showVarArrows })}
              />
            </label>
          </div>

          {alternatives.length === 0 ? (
            <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>暂无其他变着，走不同着法会自动保存分支</div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
              {alternatives.map((alt, idx) => (
                <div
                  key={alt.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '4px 7px',
                    borderRadius: 6,
                    background: alt.id === node.id ? 'var(--accent-soft)' : 'var(--bg-subtle)',
                    fontSize: 12.5,
                  }}
                >
                  <button
                    onClick={() => onSelectNode(alt.id)}
                    style={{ border: 'none', background: 'transparent', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: 4 }}
                  >
                    <Play size={11} /> {alt.zh}
                  </button>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 2 }}>
                    {parent && idx > 0 && (
                      <button className="icon-btn" style={{ width: 22, height: 22 }} onClick={() => onReorderChild(parent.id, alt.id, -1)} title="上移">
                        <ArrowUp size={12} />
                      </button>
                    )}
                    {parent && idx < alternatives.length - 1 && (
                      <button className="icon-btn" style={{ width: 22, height: 22 }} onClick={() => onReorderChild(parent.id, alt.id, 1)} title="下移">
                        <ArrowDown size={12} />
                      </button>
                    )}
                    <button className="icon-btn" style={{ width: 22, height: 22 }} onClick={() => onDeleteNode(alt.id)} title="删除分支">
                      <Trash2 size={12} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Thorough analysis */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 4, marginTop: 'auto' }}>
          <button className="btn btn-sm" style={{ flex: 1, fontSize: 12 }} onClick={onThoroughAnalyze}>
            <Microscope size={13} />
            <span>{t(lang, 'thoroughAnalyze')}</span>
          </button>
          <button className="icon-btn" onClick={onOpenThoroughCfg} title="彻底分析设置">
            <Settings size={14} />
          </button>
        </div>
      </div>
    </div>
  );
};
