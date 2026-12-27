import React, { useState } from 'react';
import { Settings, Search, Square, Cpu, Clock, Zap, GitBranch } from 'lucide-react';
import type { AppSettings, EngineLine, RulePreset, SpeedPreset } from '../types/xiangqi';
import type { EngineStateEvent } from '../core/engineClient';
import { cpToScoreRate, formatScoreZh, parseFen } from '../core/board';
import { t } from '../core/i18n';

interface EnginePanelProps {
  lines: EngineLine[];
  fen: string;
  analyzing: boolean;
  engineState: EngineStateEvent;
  settings: AppSettings;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onToggleAnalyze: () => void;
  onPlayPvMove: (uci: string) => void;
}

function formatNps(nps: number): string {
  if (nps >= 1_000_000) return `${(nps / 1_000_000).toFixed(1)} M`;
  if (nps >= 1_000) return `${(nps / 1_000).toFixed(1)} K`;
  return String(nps);
}

export const EnginePanel: React.FC<EnginePanelProps> = ({
  lines,
  fen,
  analyzing,
  engineState,
  settings,
  onUpdateSettings,
  onToggleAnalyze,
  onPlayPvMove,
}) => {
  const [showQuickCfg, setShowQuickCfg] = useState(false);
  const lang = settings.language;
  const sideToMove = parseFen(fen).side;

  const setSpeed = (preset: SpeedPreset) => {
    if (preset === 'eco') onUpdateSettings({ speedPreset: 'eco', threads: 1, hashMb: 64 });
    else if (preset === 'balanced') onUpdateSettings({ speedPreset: 'balanced', threads: 2, hashMb: 128 });
    else if (preset === 'fastest') onUpdateSettings({ speedPreset: 'fastest', threads: Math.min(4, engineState.maxThreads), hashMb: 256 });
    else onUpdateSettings({ speedPreset: 'custom' });
  };

  return (
    <div className="panel-box" style={{ flex: 1, minHeight: 160, position: 'relative' }}>
      <div className="panel-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <span>{t(lang, 'engine')}</span>
          <span
            className={`badge ${engineState.backend === 'native' ? 'badge-green' : engineState.backend === 'wasm' ? 'badge-accent' : 'badge-amber'}`}
            style={{ fontSize: 10, padding: '1px 6px' }}
            title={engineState.message}
          >
            {engineState.backend === 'native' ? '原生桌面' : engineState.backend === 'wasm' ? 'WASM' : '内置JS'}
          </span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 2 }}>
          <button
            className="icon-btn"
            onClick={onToggleAnalyze}
            title={analyzing ? t(lang, 'stopAnalysis') : t(lang, 'startAnalysis')}
          >
            {analyzing ? <Square size={14} fill="currentColor" /> : <Search size={15} />}
          </button>
          <button
            className={`icon-btn ${showQuickCfg ? 'active' : ''}`}
            onClick={() => setShowQuickCfg((v) => !v)}
            title="引擎设置"
          >
            <Settings size={15} />
          </button>
        </div>
      </div>

      {showQuickCfg && (
        <div
          className="popover-card"
          style={{ position: 'absolute', top: 38, right: 8, width: 258, zIndex: 50 }}
        >
          <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 6 }}>分析速度</div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 4, marginBottom: 10 }}>
            {([
              ['eco', '省电'],
              ['balanced', '均衡'],
              ['fastest', '极速'],
              ['custom', '自定义'],
            ] as [SpeedPreset, string][]).map(([k, lbl]) => (
              <button
                key={k}
                className={`btn btn-sm ${settings.speedPreset === k ? 'btn-primary' : ''}`}
                style={{ padding: '4px 2px', fontSize: 11.5 }}
                onClick={() => setSpeed(k)}
              >
                {lbl}
              </button>
            ))}
          </div>

          <div style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 8 }}>
            {settings.threads} 线程 · {settings.hashMb} MB 哈希表
          </div>

          <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 6 }}>同时显示路线数 (MultiPV)</div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 4, marginBottom: 10 }}>
            {[1, 2, 3, 5].map((n) => (
              <button
                key={n}
                className={`btn btn-sm ${settings.multiPv === n ? 'btn-primary' : ''}`}
                onClick={() => onUpdateSettings({ multiPv: n })}
              >
                {n} 条
              </button>
            ))}
          </div>

          <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 6 }}>比赛规则</div>
          <select
            className="select"
            style={{ fontSize: 12, padding: '5px 8px', marginBottom: 10 }}
            value={settings.rulePreset}
            onChange={(e) => onUpdateSettings({ rulePreset: e.target.value as RulePreset })}
          >
            <option value="asian">亚洲规则</option>
            <option value="chinese">中国基础规则</option>
            <option value="tiantian">天天象棋规则</option>
            <option value="allow-chase">允许长捉</option>
            <option value="allow-all">允许所有重复</option>
          </select>

          <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 6 }}>AI 出着时间（不影响分析）</div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 4, marginBottom: 10 }}>
            {[1, 3, 10].map((sec) => (
              <button
                key={sec}
                className={`btn btn-sm ${settings.aiMoveTimeSec === sec ? 'btn-primary' : ''}`}
                onClick={() => onUpdateSettings({ aiMoveTimeSec: sec })}
              >
                {sec} 秒
              </button>
            ))}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 12 }}>
            <span>后台思考 (Ponder)</span>
            <button
              className={`switch ${settings.ponder ? 'on' : ''}`}
              onClick={() => onUpdateSettings({ ponder: !settings.ponder })}
            />
          </div>
        </div>
      )}

      <div className="panel-body">
        {engineState.status === 'loading' && (
          <div style={{ marginBottom: 8, padding: '8px 10px', borderRadius: 8, background: 'var(--bg-subtle)', fontSize: 12 }}>
            <div style={{ marginBottom: 4 }}>{engineState.message}</div>
            <div style={{ height: 4, borderRadius: 99, background: 'var(--border)', overflow: 'hidden' }}>
              <div style={{ height: '100%', width: `${engineState.progress}%`, background: 'var(--accent)', transition: 'width 0.25s' }} />
            </div>
          </div>
        )}

        {lines.length === 0 ? (
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '100%', minHeight: 120, gap: 10, color: 'var(--text-muted)', fontSize: 12.5, textAlign: 'center' }}>
            <button className="btn btn-outline-accent" style={{ borderRadius: 99, padding: '7px 18px' }} onClick={onToggleAnalyze}>
              <Search size={15} />
              <span>{t(lang, 'startAnalysis')}</span>
            </button>
            <div>或点击顶部工具栏「分析模式」(A)</div>
            <div style={{ fontSize: 11.5, opacity: 0.85, display: 'flex', alignItems: 'center', gap: 4 }}>
              <Cpu size={12} /> {engineState.engineName}
            </div>
          </div>
        ) : (
          lines.map((line) => {
            const isRedBetter = line.score >= 0;
            const redRate = cpToScoreRate(line.score, line.scoreType);
            const [rw, dw, bw] = line.wdl || [500, 300, 200];
            const tip = `红胜 ${Math.round(rw / 10)} · 和 ${Math.round(dw / 10)} · 黑胜 ${Math.round(bw / 10)}`;

            return (
              <div key={line.multipv} className="engine-card">
                <div className="engine-card-meta">
                  {settings.showScore && (
                    <span className={`score-pill ${isRedBetter ? 'red' : 'black'}`}>
                      {formatScoreZh(line.score, line.scoreType, lang)}
                    </span>
                  )}
                  {settings.showDepth && (
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 2 }}>
                      <GitBranch size={11} /> {line.depth}
                    </span>
                  )}
                  {settings.showElapsed && (
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 2 }}>
                      <Clock size={11} /> {(line.timeMs / 1000).toFixed(1)}s
                    </span>
                  )}
                  {settings.showSpeed && line.nps > 0 && (
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 2 }}>
                      <Zap size={11} /> {formatNps(line.nps)}
                    </span>
                  )}
                  {settings.showScoreRate && (
                    <span title={tip} style={{ color: 'var(--red)', fontWeight: 600 }}>
                      ● {redRate.toFixed(1)}%
                    </span>
                  )}
                </div>

                {settings.showThinkingDetails && (
                  <div className="pv-text">
                    {(line.pvZh || line.pv).map((label, i) => {
                      const mvSide = i % 2 === 0 ? sideToMove : sideToMove === 'w' ? 'b' : 'w';
                      return (
                        <span
                          key={`${line.multipv}_${i}`}
                          className={`pv-move ${mvSide}`}
                          onClick={() => onPlayPvMove(line.pv[i])}
                          title={`点击走棋: ${line.pv[i]}`}
                        >
                          {label}
                        </span>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
