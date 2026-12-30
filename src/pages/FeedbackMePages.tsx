import React, { useRef, useState } from 'react';
import {
  ChevronLeft,
  Download,
  Upload,
  Trash2,
  ImagePlus,
  Send,
  Cpu,
  CheckCircle2,
} from 'lucide-react';
import type {
  AccentTheme,
  AppSettings,
  ArrowStyle,
  BoardTheme,
  FeedbackEntry,
  Language,
  PieceTheme,
  RulePreset,
  UserProfile,
} from '../types/xiangqi';
import type { EngineStateEvent } from '../core/engineClient';
import { storage } from '../store/storage';

/* ==================== FEEDBACK PAGE ==================== */
export const FeedbackPage: React.FC<{
  entries: FeedbackEntry[];
  onSubmit: (entry: FeedbackEntry) => void;
  onDelete: (id: string) => void;
  onBack: () => void;
  onToast: (msg: string) => void;
}> = ({ entries, onSubmit, onDelete, onBack, onToast }) => {
  const [text, setText] = useState('');
  const [contact, setContact] = useState('');
  const [includeInfo, setIncludeInfo] = useState(true);
  const [images, setImages] = useState<string[]>([]);
  const fileRef = useRef<HTMLInputElement>(null);

  const handleImg = (files: FileList | null) => {
    if (!files) return;
    Array.from(files).slice(0, 3 - images.length).forEach((file) => {
      const r = new FileReader();
      r.onload = () => setImages((prev) => [...prev, String(r.result)]);
      r.readAsDataURL(file);
    });
  };

  const submit = () => {
    if (!text.trim()) { onToast('请填写反馈内容'); return; }
    onSubmit({
      id: `fb_${Date.now()}`,
      text: text.trim().slice(0, 2000),
      contact: contact.trim(),
      includeDeviceInfo: includeInfo,
      deviceInfo: includeInfo ? `${navigator.userAgent.slice(0, 90)} | 本地版 Build 3279` : undefined,
      images,
      createdAt: Date.now(),
    });
    setText('');
    setImages([]);
    onToast('反馈已保存到本地日志');
  };

  return (
    <div className="subpage">
      <div className="subpage-header">
        <button className="icon-btn" onClick={onBack}><ChevronLeft size={20} /></button>
        <span style={{ fontWeight: 700, fontSize: 16 }}>反馈与建议</span>
        <div style={{ width: 28 }} />
      </div>
      <div style={{ maxWidth: 680, margin: '0 auto', padding: 20, display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <textarea className="textarea" rows={5} maxLength={2000} placeholder="请描述遇到的问题或功能建议（最多 2000 字）…" value={text} onChange={(e) => setText(e.target.value)} />
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            <button className="btn btn-sm" onClick={() => fileRef.current?.click()} disabled={images.length >= 3}>
              <ImagePlus size={14} /> 添加截图 ({images.length}/3)
            </button>
            <input ref={fileRef} type="file" accept="image/*" multiple style={{ display: 'none' }} onChange={(e) => handleImg(e.target.files)} />
            {images.map((src, i) => (
              <img key={i} src={src} alt="截图" style={{ width: 52, height: 52, objectFit: 'cover', borderRadius: 6, border: '1px solid var(--border)' }} />
            ))}
          </div>
          <input className="input" placeholder="联系方式（邮箱 / QQ / 微信，选填）" value={contact} onChange={(e) => setContact(e.target.value)} />
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13 }}>
            <input type="checkbox" checked={includeInfo} onChange={(e) => setIncludeInfo(e.target.checked)} />
            附带设备与版本信息
          </label>
          <button className="btn btn-primary" onClick={submit}><Send size={15} /> 提交反馈（保存在本地）</button>
        </div>

        {entries.length > 0 && (
          <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ fontWeight: 700 }}>历史反馈记录 ({entries.length})</div>
            {entries.map((e) => (
              <div key={e.id} style={{ padding: 10, borderRadius: 8, background: 'var(--bg-subtle)', fontSize: 13 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                  <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>{new Date(e.createdAt).toLocaleString()}</span>
                  <button className="icon-btn" style={{ width: 22, height: 22 }} onClick={() => onDelete(e.id)}><Trash2 size={12} /></button>
                </div>
                <div style={{ whiteSpace: 'pre-wrap' }}>{e.text}</div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

/* ==================== ME PAGE (LOCAL UNLOCKED PROFILE) ==================== */
export const MePage: React.FC<{
  profile: UserProfile;
  localGamesCount: number;
  mistakesCount: number;
  playStats: { wins: number; losses: number; draws: number };
  onUpdateProfile: (p: UserProfile) => void;
  onDataChanged: () => void;
  onBack: () => void;
  onToast: (msg: string) => void;
}> = ({ profile, localGamesCount, mistakesCount, playStats, onUpdateProfile, onDataChanged, onBack, onToast }) => {
  const importRef = useRef<HTMLInputElement>(null);

  const exportBackup = () => {
    const json = storage.exportAllBackup();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `pikafish_local_backup_${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    onToast('已导出全部本地数据备份 (.json)');
  };

  const handleImport = async (file: File | null) => {
    if (!file) return;
    const text = await file.text();
    if (storage.importAllBackup(text)) {
      onDataChanged();
      onToast('已恢复备份数据！');
    } else {
      onToast('备份文件格式无效');
    }
  };

  return (
    <div className="subpage">
      <div className="subpage-header">
        <button className="icon-btn" onClick={onBack}><ChevronLeft size={20} /></button>
        <span style={{ fontWeight: 700, fontSize: 16 }}>我的 · 本地账号（已全部解锁）</span>
        <div style={{ width: 28 }} />
      </div>
      <div style={{ maxWidth: 760, margin: '0 auto', padding: 20, display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div className="card" style={{ display: 'flex', gap: 18, alignItems: 'center', flexWrap: 'wrap' }}>
          <div style={{ width: 72, height: 72, borderRadius: '50%', background: profile.avatarColor, color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 30, fontWeight: 700 }}>
            {profile.nickname.slice(0, 1)}
          </div>
          <div style={{ flex: 1, minWidth: 200, display: 'flex', flexDirection: 'column', gap: 6 }}>
            <input className="input" style={{ fontWeight: 700, fontSize: 16 }} value={profile.nickname} onChange={(e) => onUpdateProfile({ ...profile, nickname: e.target.value })} />
            <input className="input" style={{ fontSize: 12.5 }} value={profile.bio} onChange={(e) => onUpdateProfile({ ...profile, bio: e.target.value })} />
          </div>
          <span className="badge badge-green" style={{ padding: '5px 10px' }}>
            <CheckCircle2 size={14} /> 本地永久全功能
          </span>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 12 }}>
          <div className="card" style={{ textAlign: 'center' }}><div style={{ fontSize: 24, fontWeight: 800, color: 'var(--accent)' }}>{profile.mateRating}</div><div style={{ fontSize: 12, color: 'var(--text-muted)' }}>杀法等级分</div></div>
          <div className="card" style={{ textAlign: 'center' }}><div style={{ fontSize: 24, fontWeight: 800 }}>{profile.gamesAnalyzed}</div><div style={{ fontSize: 12, color: 'var(--text-muted)' }}>已分析对局</div></div>
          <div className="card" style={{ textAlign: 'center' }}><div style={{ fontSize: 24, fontWeight: 800 }}>{localGamesCount}</div><div style={{ fontSize: 12, color: 'var(--text-muted)' }}>本地棋谱</div></div>
          <div className="card" style={{ textAlign: 'center' }}><div style={{ fontSize: 24, fontWeight: 800 }}>{mistakesCount}</div><div style={{ fontSize: 12, color: 'var(--text-muted)' }}>错题收藏</div></div>
          <div className="card" style={{ textAlign: 'center' }}><div style={{ fontSize: 24, fontWeight: 800 }}>{playStats.wins}/{playStats.draws}/{playStats.losses}</div><div style={{ fontSize: 12, color: 'var(--text-muted)' }}>对弈 胜/和/负</div></div>
        </div>

        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ fontWeight: 700 }}>本地数据备份与迁移</div>
          <div style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>所有设置、棋谱、文件夹、书签、错题本、自定义题集与战绩均保存在浏览器本地。</div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button className="btn btn-primary" onClick={exportBackup}><Download size={15} /> 导出备份 JSON</button>
            <button className="btn" onClick={() => importRef.current?.click()}><Upload size={15} /> 导入恢复备份</button>
            <input ref={importRef} type="file" accept=".json" style={{ display: 'none' }} onChange={(e) => handleImport(e.target.files?.[0] || null)} />
            <button
              className="btn btn-danger"
              onClick={() => {
                if (window.confirm('确定清空全部本地数据吗？建议先导出备份。')) {
                  storage.clearAllLocalData();
                  onDataChanged();
                  onToast('已清空本地数据');
                }
              }}
            >
              <Trash2 size={15} /> 清空全部数据
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

/* ==================== SETTINGS PAGE (ALL 9 SECTIONS) ==================== */
type SettingsSec = 'board' | 'engine' | 'arrows' | 'interface' | 'shortcuts' | 'display' | 'sound' | 'storage' | 'about';

export const SettingsPage: React.FC<{
  settings: AppSettings;
  engineState: EngineStateEvent;
  onUpdate: (patch: Partial<AppSettings>) => void;
  onSwitchEngineBackend: (b: 'auto' | 'native' | 'wasm' | 'js') => void;
  onBack: () => void;
  onToast: (msg: string) => void;
}> = ({ settings, engineState, onUpdate, onSwitchEngineBackend, onBack, onToast }) => {
  const [sec, setSec] = useState<SettingsSec>('board');

  const navItems: { id: SettingsSec; label: string }[] = [
    { id: 'board', label: '棋盘、棋子与背景' },
    { id: 'engine', label: 'AI 分析与着法' },
    { id: 'arrows', label: '箭头与标记' },
    { id: 'interface', label: '界面交互' },
    { id: 'shortcuts', label: '键盘快捷键' },
    { id: 'display', label: '显示与语言' },
    { id: 'sound', label: '声音与朗读' },
    { id: 'storage', label: '存储与备份' },
    { id: 'about', label: '关于' },
  ];

  const row = (label: string, right: React.ReactNode, desc?: string) => (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '12px 0', borderBottom: '1px solid var(--border)', gap: 16 }}>
      <div>
        <div style={{ fontSize: 13.5, fontWeight: 500 }}>{label}</div>
        {desc && <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 2 }}>{desc}</div>}
      </div>
      <div style={{ flexShrink: 0 }}>{right}</div>
    </div>
  );

  const toggle = (val: boolean, fn: () => void) => (
    <button className={`switch ${val ? 'on' : ''}`} onClick={fn} />
  );

  return (
    <div style={{ flex: 1, display: 'flex', minHeight: 0, background: 'transparent' }}>
      <aside className="side-pane" style={{ width: 210, background: 'var(--bg-panel)', borderRight: '1px solid var(--border)', padding: '12px 8px', overflowY: 'auto', flexShrink: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '0 6px 10px' }}>
          <button className="icon-btn" onClick={onBack}><ChevronLeft size={18} /></button>
          <span style={{ fontWeight: 700, fontSize: 15 }}>设置</span>
        </div>
        {navItems.map((it) => (
          <button
            key={it.id}
            className="ctx-item"
            style={sec === it.id ? { background: 'var(--accent-soft)', color: 'var(--accent)', fontWeight: 600 } : {}}
            onClick={() => setSec(it.id)}
          >
            {it.label}
          </button>
        ))}
      </aside>

      <div className="settings-main" style={{ flex: 1, overflowY: 'auto' }}>
        <div className="card" style={{ maxWidth: 740, margin: '0 auto', padding: '8px 22px 18px' }}>
          <h2 style={{ fontSize: 17, margin: '10px 0 6px' }}>{navItems.find((n) => n.id === sec)?.label}</h2>

          {sec === 'board' && (
            <>
              {row('棋盘样式', (
                <select className="select" style={{ width: 165 }} value={settings.boardTheme} onChange={(e) => onUpdate({ boardTheme: e.target.value as BoardTheme })}>
                  <option value="default">默认棋盘（木纹）</option>
                  <option value="plain">朴素棋盘</option>
                  <option value="birch">桦木棋盘</option>
                  <option value="kraft">牛皮纸</option>
                  <option value="green">绿色细腻</option>
                  <option value="taichi">黑色太极</option>
                  <option value="rosewood">红木立体</option>
                  <option value="metal">金属拉丝质感</option>
                  <option value="jade">玉石青韵</option>
                  <option value="bamboo">竹简清风</option>
                  <option value="paper">宣纸古韵</option>
                  <option value="midnight">深夜蓝板</option>
                </select>
              ))}
              {row('棋子样式', (
                <select className="select" style={{ width: 165 }} value={settings.pieceTheme} onChange={(e) => onUpdate({ pieceTheme: e.target.value as PieceTheme })}>
                  <option value="default">默认棋子（光泽）</option>
                  <option value="jade">玉石棋子</option>
                  <option value="ivory">象牙白</option>
                  <option value="agate">玛瑙立体</option>
                  <option value="redblue">红蓝棋子</option>
                  <option value="bronze">精致铜圆</option>
                  <option value="celadon">水墨青瓷</option>
                  <option value="minimal">极简扁平</option>
                </select>
              ))}
              {row(`棋子大小 (${settings.pieceSize}%)`, (
                <input type="range" min={80} max={112} value={settings.pieceSize} onChange={(e) => onUpdate({ pieceSize: Number(e.target.value) })} />
              ))}
              {row('立体视角 (3D 棋盘)', toggle(settings.boardDimension === '3d', () => onUpdate({ boardDimension: settings.boardDimension === '3d' ? '2d' : '3d' })))}
              {row('深色模式自动压暗棋盘', toggle(settings.nightBoard, () => onUpdate({ nightBoard: !settings.nightBoard })))}
              {row('显示坐标（九–一 / 1–9）', toggle(settings.showCoords, () => onUpdate({ showCoords: !settings.showCoords })))}
              {row('翻转对方棋子文字', toggle(settings.flipOpponentPieces, () => onUpdate({ flipOpponentPieces: !settings.flipOpponentPieces })))}
              {row('威胁提示高亮', toggle(settings.threatHints, () => onUpdate({ threatHints: !settings.threatHints })))}
              {row(`走子动画时长 (${settings.animDuration.toFixed(2)}s)`, (
                <input type="range" min={0} max={0.6} step={0.05} value={settings.animDuration} onChange={(e) => onUpdate({ animDuration: Number(e.target.value) })} />
              ))}
              {row('上一步高亮样式', (
                <select className="select" style={{ width: 140 }} value={settings.lastMoveMarker} onChange={(e) => onUpdate({ lastMoveMarker: e.target.value as AppSettings['lastMoveMarker'] })}>
                  <option value="halo">白色光晕</option>
                  <option value="none">无</option>
                </select>
              ))}
              {row('光晕颜色', (
                <select className="select" style={{ width: 140 }} value={settings.haloColor} onChange={(e) => onUpdate({ haloColor: e.target.value as AppSettings['haloColor'] })}>
                  <option value="default">纯白（默认）</option>
                  <option value="azure">蔚蓝</option>
                  <option value="gold">流金</option>
                  <option value="jade">翡翠</option>
                </select>
              ))}
            </>
          )}

          {sec === 'engine' && (
            <>
              <div style={{ background: 'var(--bg-subtle)', borderRadius: 10, padding: 12, margin: '8px 0', fontSize: 12.5, display: 'flex', flexDirection: 'column', gap: 4 }}>
                <div style={{ fontWeight: 700, display: 'flex', alignItems: 'center', gap: 6 }}>
                  <Cpu size={15} color="var(--accent)" /> 当前运行引擎：{engineState.engineName}
                </div>
                <div style={{ color: 'var(--text-secondary)' }}>
                  多线程 (SharedArrayBuffer)：{engineState.multithreadSupported ? '✓ 支持' : '未开启'} · SIMD 加速：{engineState.simdSupported ? '✓ 支持' : '不支持'} · 可用核心上限：{engineState.maxThreads} 线程
                </div>
              </div>
              {row('引擎后端', (
                <select className="select" style={{ width: 190 }} value={settings.engineBackend} onChange={(e) => onSwitchEngineBackend(e.target.value as AppSettings['engineBackend'])}>
                  <option value="auto">自动（优先原生桌面）</option>
                  <option value="native">原生桌面 Pikafish 2026-09-06</option>
                  <option value="wasm">浏览器 WASM + NNUE</option>
                  <option value="js">内置 JS 引擎（极速）</option>
                </select>
              ))}
              {row(`搜索线程数 (${settings.threads})`, (
                <input type="range" min={1} max={Math.max(4, engineState.maxThreads)} value={settings.threads} onChange={(e) => onUpdate({ threads: Number(e.target.value) })} />
              ))}
              {row('哈希表大小 (MB)', (
                <select className="select" style={{ width: 140 }} value={settings.hashMb} onChange={(e) => onUpdate({ hashMb: Number(e.target.value) })}>
                  {[32, 64, 128, 256, 512, 1024].map((n) => <option key={n} value={n}>{n} MB</option>)}
                </select>
              ))}
              {row('默认路线数 (MultiPV)', (
                <select className="select" style={{ width: 120 }} value={settings.multiPv} onChange={(e) => onUpdate({ multiPv: Number(e.target.value) })}>
                  {[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n} 条</option>)}
                </select>
              ))}
              {row('比赛规则', (
                <select className="select" style={{ width: 160 }} value={settings.rulePreset} onChange={(e) => onUpdate({ rulePreset: e.target.value as RulePreset })}>
                  <option value="asian">亚洲规则</option>
                  <option value="chinese">中国基础规则</option>
                  <option value="tiantian">天天象棋规则</option>
                  <option value="allow-chase">允许长捉</option>
                  <option value="allow-all">允许所有重复</option>
                </select>
              ))}
              {row('AI 思考时间 (秒)', (
                <input type="number" className="input" style={{ width: 90 }} min={0.5} max={30} step={0.5} value={settings.aiMoveTimeSec} onChange={(e) => onUpdate({ aiMoveTimeSec: Number(e.target.value) || 1 })} />
              ))}
              {row('启用本地云库查询', toggle(settings.lookupCloudDb, () => onUpdate({ lookupCloudDb: !settings.lookupCloudDb })))}
              {row('显示得分率', toggle(settings.showScoreRate, () => onUpdate({ showScoreRate: !settings.showScoreRate })))}
              {row('显示速度 (NPS)', toggle(settings.showSpeed, () => onUpdate({ showSpeed: !settings.showSpeed })))}
              {row('停止分析时清空结果', toggle(settings.clearOnStop, () => onUpdate({ clearOnStop: !settings.clearOnStop })))}
            </>
          )}

          {sec === 'arrows' && (
            <>
              {row('箭头样式', (
                <select className="select" style={{ width: 140 }} value={settings.arrowStyle} onChange={(e) => onUpdate({ arrowStyle: e.target.value as ArrowStyle })}>
                  <option value="standard">标准</option>
                  <option value="sharp">锐利</option>
                  <option value="dart">飞镖</option>
                  <option value="line">线条</option>
                  <option value="bold">粗体</option>
                </select>
              ))}
              {row('最佳着法箭头', toggle(settings.showBestArrows, () => onUpdate({ showBestArrows: !settings.showBestArrows })))}
              {row('变着提示箭头', toggle(settings.showVarArrows, () => onUpdate({ showVarArrows: !settings.showVarArrows })))}
              {row('着法好坏标记 (!!/?/??)', toggle(settings.showMoveMarks, () => onUpdate({ showMoveMarks: !settings.showMoveMarks })))}
              {row('棋盘左侧局势条', toggle(settings.showEvalBar, () => onUpdate({ showEvalBar: !settings.showEvalBar })))}
              {row('可走位置圆点提示', toggle(settings.showMoveDots, () => onUpdate({ showMoveDots: !settings.showMoveDots })))}
            </>
          )}

          {sec === 'interface' && (
            <>
              {row('左侧栏显示「揭棋」入口', toggle(settings.showJieqiEntry, () => onUpdate({ showJieqiEntry: !settings.showJieqiEntry })))}
              {row('点击翻转按钮动作', (
                <select className="select" style={{ width: 140 }} value={settings.tapFlipAction} onChange={(e) => onUpdate({ tapFlipAction: e.target.value as 'rotate' | 'mirror' })}>
                  <option value="rotate">旋转棋盘</option>
                  <option value="mirror">镜像棋盘</option>
                </select>
              ))}
              {row(`自动播放间隔 (${settings.autoPlayIntervalSec}s)`, (
                <input type="range" min={0.5} max={5} step={0.5} value={settings.autoPlayIntervalSec} onChange={(e) => onUpdate({ autoPlayIntervalSec: Number(e.target.value) })} />
              ))}
              {row('自动播放遇变着时', (
                <select className="select" style={{ width: 140 }} value={settings.autoPlayOnBranch} onChange={(e) => onUpdate({ autoPlayOnBranch: e.target.value as 'keep' | 'pause' })}>
                  <option value="keep">继续按主变播放</option>
                  <option value="pause">自动暂停</option>
                </select>
              ))}
              {row('在着法列表中显示分析标记', toggle(settings.showAnalysisInMoveList, () => onUpdate({ showAnalysisInMoveList: !settings.showAnalysisInMoveList })))}
            </>
          )}

          {sec === 'shortcuts' && (
            <>
              {row('启用键盘快捷键', toggle(settings.enableShortcuts, () => onUpdate({ enableShortcuts: !settings.enableShortcuts })))}
              <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', paddingTop: 10, lineHeight: 1.9 }}>
                <b>←/→</b> 上一步/下一步 · <b>↑/↓</b> 开局/终局 · <b>Space</b> 自动播放 · <b>A</b> 分析开关 · <b>R/B</b> 引擎执红/黑 · <b>G</b> 立即出着 · <b>X</b> 换着 · <b>N</b> 新局 · <b>I</b> 导入 · <b>Ctrl+S</b> 保存/分享 · <b>E</b> 编辑 · <b>F/M</b> 翻转/镜像 · <b>3</b> 平面/3D · <b>P</b> 标准/极简
              </div>
            </>
          )}

          {sec === 'display' && (
            <>
              {row('界面主题模版', (
                <select
                  className="select"
                  style={{ width: 190 }}
                  value={settings.uiTheme}
                  onChange={(e) => {
                    const uiTheme = e.target.value as AppSettings['uiTheme'];
                    onUpdate({ uiTheme, appearance: uiTheme === 'light' ? 'light' : 'dark' });
                  }}
                >
                  <option value="bombarda">爆破圣银（默认）</option>
                  <option value="patronus">守护神 · 冰蓝</option>
                  <option value="obsidian">暗夜墨黑 · 羊皮纸金</option>
                  <option value="light">经典浅色</option>
                  <option value="dark">经典深色</option>
                </select>
              ))}
              {row('显示字体', (
                <select
                  className="select"
                  style={{ width: 160 }}
                  value={settings.uiFont}
                  onChange={(e) => onUpdate({ uiFont: e.target.value as AppSettings['uiFont'] })}
                >
                  <option value="brush">狂舞毛笔（默认）</option>
                  <option value="magic">魔法宋</option>
                  <option value="xiaowei">小魏体</option>
                  <option value="song">宋体</option>
                  <option value="system">系统默认</option>
                </select>
              ))}
              {row('标题发光字色', (
                <select
                  className="select"
                  style={{ width: 180 }}
                  value={settings.uiFontColor}
                  onChange={(e) => onUpdate({ uiFontColor: e.target.value as AppSettings['uiFontColor'] })}
                >
                  <option value="auto">跟随主题</option>
                  <option value="gold">暗夜墨黑金晕</option>
                  <option value="ice">守护神暗黑冰蓝</option>
                  <option value="silver">爆破圣银星尘</option>
                </select>
              ))}
              {row('外观模式（经典快捷）', (
                <select
                  className="select"
                  style={{ width: 140 }}
                  value={settings.appearance}
                  onChange={(e) => {
                    const appearance = e.target.value as AppSettings['appearance'];
                    const isDark =
                      appearance === 'dark' ||
                      (appearance === 'system' && window.matchMedia?.('(prefers-color-scheme: dark)').matches);
                    onUpdate({ appearance, uiTheme: isDark ? 'dark' : 'light' });
                  }}
                >
                  <option value="system">跟随系统</option>
                  <option value="light">浅色</option>
                  <option value="dark">深色</option>
                </select>
              ))}
              {row('经典主题强调色', (
                <select className="select" style={{ width: 140 }} value={settings.accent} onChange={(e) => onUpdate({ accent: e.target.value as AccentTheme })}>
                  <option value="azure">蔚蓝 (Azure)</option>
                  <option value="jade">翡翠 (Jade)</option>
                  <option value="maple">枫红 (Maple)</option>
                  <option value="sandalwood">檀木 (Sandalwood)</option>
                  <option value="ink">水墨 (Ink)</option>
                </select>
              ))}
              {row('界面语言', (
                <select className="select" style={{ width: 150 }} value={settings.language} onChange={(e) => onUpdate({ language: e.target.value as Language })}>
                  <option value="zh-CN">简体中文</option>
                  <option value="zh-TW">繁體中文</option>
                  <option value="en">English</option>
                  <option value="vi">Tiếng Việt</option>
                </select>
              ))}
            </>
          )}

          {sec === 'sound' && (
            <>
              {row('落子与吃子音效', toggle(settings.moveSound, () => onUpdate({ moveSound: !settings.moveSound })))}
              {row('语音朗读着法', toggle(settings.readMovesAloud, () => onUpdate({ readMovesAloud: !settings.readMovesAloud })))}
              {row('朗读棋评注释', toggle(settings.readComments, () => onUpdate({ readComments: !settings.readComments })))}
              {row(`朗读语速 (${settings.speechRate.toFixed(1)}x)`, (
                <input type="range" min={0.7} max={1.6} step={0.1} value={settings.speechRate} onChange={(e) => onUpdate({ speechRate: Number(e.target.value) })} />
              ))}
            </>
          )}

          {sec === 'storage' && (
            <>
              {row('本地存储状态', <span className="badge badge-green">完全离线可用</span>)}
              {row('导出全部备份', <button className="btn btn-sm" onClick={() => {
                const json = storage.exportAllBackup();
                const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
                const a = document.createElement('a'); a.href = url; a.download = 'x-xiangqi_backup.json'; a.click();
                setTimeout(() => URL.revokeObjectURL(url), 1000);
                onToast('已导出备份文件');
              }}>导出 JSON</button>)}
            </>
          )}

          {sec === 'about' && (
            <div style={{ paddingTop: 10, fontSize: 13.5, lineHeight: 1.9 }}>
              <div><b>x象棋（桌面完全解锁版）</b></div>
              <div>版本：v1.0.5 · 本地解锁全部功能</div>
              <div>内置象棋原生引擎：<b>Pikafish 2026-09-06</b>（NNUE 通用版）</div>
              <div>内置揭棋原生引擎：<b>AB-JChess 2.1（2026-12-15 大网络 NNUE）</b></div>
              <div>内置浏览器备选引擎：<b>Pikafish WASM + NNUE（SIMD128 + Pthreads）</b></div>
              <div style={{ marginTop: 8, color: 'var(--text-muted)', fontSize: 12 }}>
                所有棋谱、开局库、题库、错题本与设置均存储在本地，无需账号登录与远程服务依赖。
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
