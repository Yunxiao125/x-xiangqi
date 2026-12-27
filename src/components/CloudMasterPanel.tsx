import React, { useMemo, useState } from 'react';
import { Filter, ChevronRight } from 'lucide-react';
import type { AppSettings, CloudBookMove, SavedGame } from '../types/xiangqi';
import { lookupLocalCloudMoves } from '../data/openings';
import { aggregateMasterMoves } from '../data/masterGames';
import { generateLegalMoves, parseFen, uciFromMove, uciToZh } from '../core/board';
import { evaluateGrid, } from '../core/jsEngine';
import { applyMove } from '../core/board';
import { t } from '../core/i18n';

interface CloudMasterPanelProps {
  fen: string;
  allGames: SavedGame[];
  settings: AppSettings;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onPlayMove: (uci: string) => void;
  onOpenAllGames: () => void;
}

export const CloudMasterPanel: React.FC<CloudMasterPanelProps> = ({
  fen,
  allGames,
  settings,
  onUpdateSettings,
  onPlayMove,
  onOpenAllGames,
}) => {
  const [showFilter, setShowFilter] = useState(false);
  const [minGames, setMinGames] = useState(1);
  const [sourceFilter, setSourceFilter] = useState<'all' | 'master' | 'ancient' | 'local'>('all');
  const lang = settings.language;

  const cloudMoves = useMemo<CloudBookMove[]>(() => {
    if (!settings.lookupCloudDb) return [];
    const book = lookupLocalCloudMoves(fen);
    if (book.length > 0) return book;
    // Generate ranked local instant evaluations for every legal move so CloudDB is NEVER empty!
    const parsed = parseFen(fen);
    const legal = generateLegalMoves(parsed.grid, parsed.side);
    const scored = legal.map((m) => {
      const next = applyMove(parsed.grid, m);
      const val = Math.round(evaluateGrid(next));
      const uci = uciFromMove(m.from, m.to);
      return { uci, zh: uciToZh(fen, uci), score: val, source: 'engine' as const };
    });
    scored.sort((a, b) => (parsed.side === 'w' ? b.score - a.score : a.score - b.score));
    return scored.slice(0, 18).map((x, idx) => ({ ...x, rank: idx + 1 }));
  }, [fen, settings.lookupCloudDb]);

  const masterMoves = useMemo(() => {
    const filteredGames =
      sourceFilter === 'all' ? allGames : allGames.filter((g) => g.meta.source === sourceFilter);
    return aggregateMasterMoves(fen, filteredGames).filter((m) => m.total >= minGames);
  }, [fen, allGames, sourceFilter, minGames]);

  return (
    <div className="panel-box" style={{ flex: 1, minHeight: 170, position: 'relative' }}>
      <div className="panel-header" style={{ paddingBottom: 4 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span>{settings.cloudTab === 'cloud' ? t(lang, 'cloudDb') : t(lang, 'masters')}</span>
        </div>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 10px 6px' }}>
        <div className="seg-tabs">
          <button
            className={`seg-tab ${settings.cloudTab === 'cloud' ? 'active' : ''}`}
            onClick={() => onUpdateSettings({ cloudTab: 'cloud' })}
          >
            {t(lang, 'cloudDb')}
          </button>
          <button
            className={`seg-tab ${settings.cloudTab === 'masters' ? 'active' : ''}`}
            onClick={() => onUpdateSettings({ cloudTab: 'masters' })}
          >
            {t(lang, 'masters')}
          </button>
        </div>

        <button
          className={`icon-btn ${showFilter ? 'active' : ''}`}
          onClick={() => setShowFilter((v) => !v)}
          title="筛选"
        >
          <Filter size={14} />
        </button>
      </div>

      {showFilter && (
        <div className="popover-card" style={{ position: 'absolute', top: 68, right: 10, width: 220, zIndex: 50 }}>
          <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 6 }}>棋谱来源筛选</div>
          <select
            className="select"
            style={{ fontSize: 12, padding: '4px 8px', marginBottom: 8 }}
            value={sourceFilter}
            onChange={(e) => setSourceFilter(e.target.value as typeof sourceFilter)}
          >
            <option value="all">全部棋谱</option>
            <option value="master">大师名局</option>
            <option value="ancient">古代经典谱</option>
            <option value="local">我的本地棋谱</option>
          </select>
          <div style={{ fontSize: 12, marginBottom: 4 }}>最少对局数：{minGames}</div>
          <input
            type="range"
            min={1}
            max={10}
            value={minGames}
            onChange={(e) => setMinGames(Number(e.target.value))}
            style={{ width: '100%' }}
          />
        </div>
      )}

      <div className="panel-body">
        {settings.cloudTab === 'cloud' ? (
          !settings.lookupCloudDb ? (
            <div style={{ padding: 16, textAlign: 'center', color: 'var(--text-muted)', fontSize: 12.5 }}>
              已在设置中关闭云库查询
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: 'var(--text-muted)', padding: '0 6px 4px' }}>
                <span>排名 / 着法</span>
                <span>红方评分</span>
              </div>
              {cloudMoves.map((mv) => (
                <button
                  key={mv.uci}
                  onClick={() => onPlayMove(mv.uci)}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    width: '100%',
                    border: 'none',
                    borderRadius: 6,
                    background: 'transparent',
                    padding: '6px 8px',
                    fontSize: 13,
                    textAlign: 'left',
                  }}
                  onMouseEnter={(e) => (e.currentTarget.style.background = 'var(--bg-hover)')}
                  onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span style={{ color: 'var(--text-muted)', fontSize: 11.5, width: 18 }}>{mv.rank}</span>
                    <span style={{ fontWeight: 600 }}>{mv.zh}</span>
                    {mv.source === 'book' && <span className="book-badge" title={mv.note || '开局定式'}>谱</span>}
                    {mv.note && <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>{mv.note}</span>}
                  </div>
                  <span style={{ fontWeight: 600, color: mv.score >= 0 ? 'var(--red)' : 'var(--text)', fontVariantNumeric: 'tabular-nums' }}>
                    {mv.score > 0 ? `+${mv.score}` : mv.score}
                  </span>
                </button>
              ))}
            </div>
          )
        ) : masterMoves.length === 0 ? (
          <div style={{ padding: 18, textAlign: 'center', color: 'var(--text-muted)', fontSize: 12.5 }}>
            当前局面暂无本地大师谱匹配
            <div style={{ marginTop: 8 }}>
              <button className="btn btn-sm" onClick={onOpenAllGames}>浏览棋谱库</button>
            </div>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {masterMoves.map((mv) => {
              const rPct = Math.round((mv.redWins / mv.total) * 100);
              const dPct = Math.round((mv.draws / mv.total) * 100);
              const bPct = Math.max(0, 100 - rPct - dPct);
              return (
                <button
                  key={mv.uci}
                  onClick={() => onPlayMove(mv.uci)}
                  style={{
                    border: 'none',
                    background: 'transparent',
                    padding: '4px 6px',
                    borderRadius: 8,
                    textAlign: 'left',
                    width: '100%',
                  }}
                  onMouseEnter={(e) => (e.currentTarget.style.background = 'var(--bg-hover)')}
                  onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 3 }}>
                    <span style={{ fontWeight: 600, fontSize: 13.5 }}>{mv.zh}</span>
                    <span style={{ fontSize: 12, color: 'var(--accent)', fontWeight: 600, display: 'inline-flex', alignItems: 'center' }}>
                      {mv.total.toLocaleString()} <ChevronRight size={13} />
                    </span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: 'var(--text-muted)', marginBottom: 3 }}>
                    <span style={{ color: 'var(--red)' }}>{t(lang, 'redWin')} {rPct}%</span>
                    <span>{t(lang, 'draw')} {dPct}%</span>
                    <span style={{ color: 'var(--text)' }}>{t(lang, 'blackWin')} {bPct}%</span>
                  </div>
                  <div className="wdl-bar">
                    <div className="wdl-r" style={{ width: `${rPct}%` }} />
                    <div className="wdl-d" style={{ width: `${dPct}%` }} />
                    <div className="wdl-b" style={{ width: `${bPct}%` }} />
                  </div>
                </button>
              );
            })}
            <button
              onClick={onOpenAllGames}
              className="btn btn-sm"
              style={{ width: '100%', justifyContent: 'center', marginTop: 4 }}
            >
              {t(lang, 'allGames')} <ChevronRight size={14} />
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
