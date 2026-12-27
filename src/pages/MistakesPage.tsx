import React, { useState } from 'react';
import { ChevronLeft, Trash2, CheckCircle2, Search, RefreshCw } from 'lucide-react';
import type { MistakeItem } from '../types/xiangqi';
import { MiniBoard } from '../components/Board';

interface MistakesPageProps {
  mistakes: MistakeItem[];
  onUpdateMistakes: (list: MistakeItem[]) => void;
  onAnalyzeFen: (fen: string) => void;
  onBack: () => void;
}

export const MistakesPage: React.FC<MistakesPageProps> = ({
  mistakes,
  onUpdateMistakes,
  onAnalyzeFen,
  onBack,
}) => {
  const [filter, setFilter] = useState<'all' | 'new' | 'learning' | 'mastered'>('all');
  const shown = mistakes.filter((m) => filter === 'all' || m.status === filter);

  const cycleStatus = (id: string) => {
    onUpdateMistakes(
      mistakes.map((m) =>
        m.id !== id
          ? m
          : {
              ...m,
              reps: m.reps + 1,
              lastReviewAt: Date.now(),
              status: m.status === 'new' ? 'learning' : m.status === 'learning' ? 'mastered' : 'new',
            }
      )
    );
  };

  return (
    <div className="subpage">
      <div className="subpage-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <button className="icon-btn" onClick={onBack}><ChevronLeft size={20} /></button>
          <span style={{ fontWeight: 700, fontSize: 16 }}>错题本（本地已解锁）</span>
        </div>
        <div className="seg-tabs">
          {([['all', '全部'], ['new', '待复习'], ['learning', '复习中'], ['mastered', '已掌握']] as const).map(([k, l]) => (
            <button key={k} className={`seg-tab ${filter === k ? 'active' : ''}`} onClick={() => setFilter(k)}>{l}</button>
          ))}
        </div>
      </div>

      <div style={{ maxWidth: 960, margin: '0 auto', padding: 18, display: 'flex', flexDirection: 'column', gap: 12 }}>
        {shown.length === 0 ? (
          <div className="card" style={{ textAlign: 'center', padding: 40, color: 'var(--text-muted)' }}>
            暂无错题记录。在分析界面点击「存错题本」或在题库答错时会自动加入此处。
          </div>
        ) : (
          shown.map((m) => (
            <div key={m.id} className="card" style={{ display: 'flex', gap: 16, alignItems: 'center' }}>
              <MiniBoard fen={m.fen} size={88} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                  <b style={{ fontSize: 15 }}>{m.title}</b>
                  <span className={`badge ${m.status === 'mastered' ? 'badge-green' : m.status === 'learning' ? 'badge-amber' : 'badge-accent'}`}>
                    {m.status === 'mastered' ? '已掌握' : m.status === 'learning' ? '复习中' : '待复习'}
                  </span>
                  <span className="badge">复习 {m.reps} 次</span>
                </div>
                <div style={{ fontSize: 13, color: 'var(--text-secondary)', marginBottom: 4 }}>
                  推荐着法：<b style={{ color: 'var(--accent)' }}>{m.bestZh}</b>
                  {m.playedZh && <span style={{ marginLeft: 12 }}>原走法：<span style={{ color: 'var(--danger)' }}>{m.playedZh}</span></span>}
                </div>
                {m.note && <div style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>{m.note}</div>}
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6, flexShrink: 0 }}>
                <button className="btn btn-primary btn-sm" onClick={() => onAnalyzeFen(m.fen)}><Search size={13} /> 重练分析</button>
                <button className="btn btn-sm" onClick={() => cycleStatus(m.id)}>
                  {m.status === 'mastered' ? <RefreshCw size={13} /> : <CheckCircle2 size={13} />} 切换状态
                </button>
                <button className="btn btn-sm btn-danger" onClick={() => onUpdateMistakes(mistakes.filter((x) => x.id !== m.id))}>
                  <Trash2 size={13} /> 删除
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
};
