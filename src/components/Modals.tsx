import React, { useRef, useState } from 'react';
import {
  X,
  Camera,
  Image as ImageIcon,
  Video,
  FileText,
  FolderOpen,
  ClipboardPaste,
  Save,
  BookmarkPlus,
  Link2,
  MapPin,
  Film,
  Copy,
  Download,
  Globe,
  BookOpen,
} from 'lucide-react';
import type { AppSettings, GameMeta, GameTree } from '../types/xiangqi';
import {
  exportToDhtmlXq,
  exportToFenPlusMoves,
  exportToMoveText,
  exportToPgn,
  exportToStandaloneHtml,
  exportToXqfBytes,
  exportToXqg,
  parseAnyGameText,
  parseXqfBytes,
  type ParsedGameResult,
} from '../core/formats';
import { getMainline } from '../core/tree';
import { parseFen } from '../core/board';
import { renderBoardToPngDataUrl } from './Board';

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/* ==================== IMPORT MODAL ==================== */
export const ImportModal: React.FC<{
  onClose: () => void;
  onImport: (parsed: ParsedGameResult) => void;
  onBatchImport?: (games: ParsedGameResult[]) => void;
  onToast: (msg: string) => void;
}> = ({ onClose, onImport, onBatchImport, onToast }) => {
  const [text, setText] = useState('');
  const [previewImg, setPreviewImg] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const folderInputRef = useRef<HTMLInputElement>(null);
  const imgInputRef = useRef<HTMLInputElement>(null);

  const handleFiles = async (files: FileList | null) => {
    if (!files || !files.length) return;
    const results: ParsedGameResult[] = [];
    for (const file of Array.from(files)) {
      const ext = file.name.toLowerCase().split('.').pop();
      if (ext === 'xqf') {
        const buf = new Uint8Array(await file.arrayBuffer());
        const parsed = parseXqfBytes(buf);
        if (parsed) results.push(parsed);
      } else {
        const content = await file.text();
        const parsed = parseAnyGameText(content);
        if (!parsed.title) parsed.title = file.name.replace(/\.[^.]+$/, '');
        results.push(parsed);
      }
    }
    if (results.length === 1) {
      onImport(results[0]);
      onToast(`成功导入：${results[0].title || '棋谱'}`);
      onClose();
    } else if (results.length > 1) {
      onBatchImport?.(results);
      onImport(results[0]);
      onToast(`已批量导入 ${results.length} 盘棋谱至本地棋谱库`);
      onClose();
    } else {
      onToast('未能识别文件内容');
    }
  };

  const handleImageFile = (file: File | null) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      setPreviewImg(String(reader.result));
      onToast('已载入图片预览（离线模式下请配合“编辑局面”摆盘）');
    };
    reader.readAsDataURL(file);
  };

  const handlePaste = async () => {
    try {
      const clip = await navigator.clipboard.readText();
      if (clip) {
        setText(clip);
        onToast('已从剪贴板粘贴');
      }
    } catch {
      onToast('请按 Ctrl+V 直接粘贴');
    }
  };

  const doImportText = () => {
    if (!text.trim()) {
      onToast('请先输入 FEN、着法文本或棋谱内容');
      return;
    }
    const parsed = parseAnyGameText(text);
    onImport(parsed);
    onToast(`导入成功：${parsed.moves.length} 步着法`);
    onClose();
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <span>导入棋谱</span>
          <button className="icon-btn" onClick={onClose}><X size={18} /></button>
        </div>
        <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {/* 5 quick media/file buttons */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 8 }}>
            <button className="btn" style={{ flexDirection: 'column', padding: '10px 4px', gap: 4, fontSize: 11.5 }} onClick={() => imgInputRef.current?.click()}>
              <Camera size={18} /> <span>拍照</span>
            </button>
            <button className="btn" style={{ flexDirection: 'column', padding: '10px 4px', gap: 4, fontSize: 11.5 }} onClick={() => imgInputRef.current?.click()}>
              <ImageIcon size={18} /> <span>图片</span>
            </button>
            <button className="btn" style={{ flexDirection: 'column', padding: '10px 4px', gap: 4, fontSize: 11.5 }} onClick={() => onToast('离线版请直接粘贴着法/FEN，或导入 PGN/XQF/XQG 文件')}>
              <Video size={18} /> <span>视频</span>
            </button>
            <button className="btn" style={{ flexDirection: 'column', padding: '10px 4px', gap: 4, fontSize: 11.5 }} onClick={() => fileInputRef.current?.click()}>
              <FileText size={18} /> <span>棋谱文件</span>
            </button>
            <button className="btn" style={{ flexDirection: 'column', padding: '10px 4px', gap: 4, fontSize: 11.5 }} onClick={() => folderInputRef.current?.click()}>
              <FolderOpen size={18} /> <span>文件夹</span>
            </button>
          </div>

          <input ref={imgInputRef} type="file" accept="image/*" style={{ display: 'none' }} onChange={(e) => handleImageFile(e.target.files?.[0] || null)} />
          <input ref={fileInputRef} type="file" accept=".pgn,.xqf,.xqg,.fen,.txt,.json,.cbr" multiple style={{ display: 'none' }} onChange={(e) => handleFiles(e.target.files)} />
          <input
            ref={folderInputRef}
            type="file"
            multiple
            style={{ display: 'none' }}
            onChange={(e) => handleFiles(e.target.files)}
            {...({ webkitdirectory: '' } as React.InputHTMLAttributes<HTMLInputElement>)}
          />

          {previewImg && (
            <div style={{ display: 'flex', gap: 10, alignItems: 'center', background: 'var(--bg-subtle)', padding: 8, borderRadius: 8 }}>
              <img src={previewImg} alt="参考棋局图" style={{ width: 72, height: 72, objectFit: 'cover', borderRadius: 6 }} />
              <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                已载入参考棋盘截图。纯离线环境不支持云端 OCR，可点击顶部「编辑」快速还原盘面，或直接粘贴 FEN/着法文本。
              </div>
            </div>
          )}

          <textarea
            className="textarea"
            rows={6}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              handleFiles(e.dataTransfer.files);
            }}
            placeholder="粘贴着法文本（如 1. 炮八平五 马2进3）、PGN、DhtmlXQ、XQG、UCCI 或 FEN 局面…&#10;也支持直接拖放棋谱文件至此区域。"
          />

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <button className="btn" onClick={handlePaste}>
              <ClipboardPaste size={15} /> 从剪贴板粘贴
            </button>
            <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>支持格式：PGN / XQF / XQG / DhtmlXQ / FEN / 中文着法</span>
          </div>
        </div>
        <div className="modal-footer">
          <button className="btn" onClick={onClose}>取消</button>
          <button className="btn btn-primary" onClick={doImportText}>导入</button>
        </div>
      </div>
    </div>
  );
};

/* ==================== SAVE / SHARE MODAL ==================== */
export const SaveShareModal: React.FC<{
  tree: GameTree;
  meta: GameMeta;
  flipped: boolean;
  onClose: () => void;
  onSaveToMyGames: (title: string, red: string, black: string, event: string) => void;
  onSaveToPuzzles: () => void;
  onToast: (msg: string) => void;
}> = ({ tree, meta, flipped, onClose, onSaveToMyGames, onSaveToPuzzles, onToast }) => {
  const [title, setTitle] = useState(meta.title || '未命名棋谱');
  const [red, setRed] = useState(meta.red || '红方');
  const [black, setBlack] = useState(meta.black || '黑方');
  const [event, setEvent] = useState(meta.event || '本地对局');

  const line = getMainline(tree);
  const movesCount = Math.max(0, line.length - 1);
  const curNode = tree.nodes[tree.currentId];

  const copyText = async (txt: string, label: string) => {
    try {
      await navigator.clipboard.writeText(txt);
      onToast(`已复制${label}`);
    } catch {
      window.prompt(`复制${label}:`, txt);
    }
  };

  const makeGameLink = () => {
    const moves = line.slice(1).map((n) => n.uci).join(',');
    const params = new URLSearchParams({ fen: line[0]?.fen || '', moves, title });
    return `${window.location.origin}${window.location.pathname}#/?${params.toString()}`;
  };

  const makePosLink = () => {
    const params = new URLSearchParams({ fen: curNode?.fen || '' });
    return `${window.location.origin}${window.location.pathname}#/?${params.toString()}`;
  };

  const exportPng = () => {
    const url = renderBoardToPngDataUrl(parseFen(curNode.fen).grid, flipped);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${title || 'xiangqi'}.png`;
    a.click();
    onToast('已导出当前局面 PNG 图片');
  };

  const safeName = (title || 'xiangqi_game').replace(/[\\/:*?"<>|]/g, '_');

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card wide" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <span>保存 / 分享</span>
          <button className="icon-btn" onClick={onClose}><X size={18} /></button>
        </div>
        <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {/* Meta editor */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, background: 'var(--bg-subtle)', padding: 12, borderRadius: 10 }}>
            <div style={{ gridColumn: '1 / -1' }}>
              <input className="input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="棋谱标题" />
            </div>
            <input className="input" value={red} onChange={(e) => setRed(e.target.value)} placeholder="红方棋手" />
            <input className="input" value={black} onChange={(e) => setBlack(e.target.value)} placeholder="黑方棋手" />
            <input className="input" style={{ gridColumn: '1 / -1' }} value={event} onChange={(e) => setEvent(e.target.value)} placeholder="赛事 / 备注" />
            <div style={{ gridColumn: '1 / -1', fontSize: 12, color: 'var(--text-muted)' }}>
              共 {movesCount} 步着法 · 保存后可在「棋谱库 → 我的」中随时打开
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
            <button
              className="btn btn-primary"
              onClick={() => { onSaveToMyGames(title, red, black, event); onClose(); }}
            >
              <Save size={15} /> 保存到我的棋谱
            </button>
            <button className="btn" onClick={() => { onSaveToPuzzles(); onClose(); }}>
              <BookmarkPlus size={15} /> 保存到题库 / 背谱
            </button>
          </div>

          <div>
            <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 6 }}>分享</div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 8 }}>
              <button className="btn btn-sm" onClick={() => copyText(makeGameLink(), '棋谱链接')}><Link2 size={13} /> 棋谱链接</button>
              <button className="btn btn-sm" onClick={() => copyText(makePosLink(), '局面链接')}><MapPin size={13} /> 局面链接</button>
              <button className="btn btn-sm" onClick={exportPng}><ImageIcon size={13} /> 局面图片</button>
              <button
                className="btn btn-sm"
                onClick={() => {
                  const html = exportToStandaloneHtml(tree, { ...meta, title, red, black, event });
                  downloadBlob(new Blob([html], { type: 'text/html;charset=utf-8' }), `${safeName}_player.html`);
                  onToast('已导出可离线播放的 HTML 动画棋谱');
                }}
              >
                <Film size={13} /> 动画棋谱
              </button>
            </div>
          </div>

          <div>
            <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 6 }}>复制</div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 6 }}>
              <button className="btn btn-sm" onClick={() => copyText(exportToMoveText(tree), '着法文本')}><Copy size={12} /> 着法</button>
              <button className="btn btn-sm" onClick={() => copyText(curNode.fen, 'FEN')}><Copy size={12} /> FEN</button>
              <button className="btn btn-sm" onClick={() => copyText(exportToFenPlusMoves(tree), 'FEN+着法')}><Copy size={12} /> FEN+着法</button>
              <button className="btn btn-sm" onClick={() => copyText(exportToDhtmlXq(tree, { ...meta, title, red, black, event }), 'DhtmlXQ')}><Copy size={12} /> DhtmlXQ</button>
              <button className="btn btn-sm" onClick={exportPng}><ImageIcon size={12} /> 图片</button>
            </div>
          </div>

          <div>
            <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 6 }}>保存为文件</div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
              <button
                className="btn btn-outline-accent btn-sm"
                onClick={() => {
                  downloadBlob(new Blob([exportToXqg(tree, { ...meta, title, red, black, event })], { type: 'application/json' }), `${safeName}.xqg`);
                  onToast('已导出 XQG（完整保留变着与分析）');
                }}
              >
                <Download size={13} /> XQG 棋谱（推荐）
              </button>
              <button
                className="btn btn-sm"
                onClick={() => {
                  downloadBlob(new Blob([exportToPgn(tree, { ...meta, title, red, black, event })], { type: 'text/plain;charset=utf-8' }), `${safeName}.pgn`);
                  onToast('已导出 PGN');
                }}
              >
                <Download size={13} /> PGN
              </button>
              <button
                className="btn btn-sm"
                onClick={() => {
                  const bytes = exportToXqfBytes(tree, { ...meta, title, red, black, event });
                  downloadBlob(new Blob([bytes.buffer as ArrayBuffer], { type: 'application/octet-stream' }), `${safeName}.xqf`);
                  onToast('已导出 XQF');
                }}
              >
                <Download size={13} /> XQF
              </button>
              <button
                className="btn btn-sm"
                onClick={() => {
                  downloadBlob(new Blob([exportToDhtmlXq(tree, { ...meta, title, red, black, event })], { type: 'text/plain;charset=utf-8' }), `${safeName}.cbr.txt`);
                  onToast('已导出 CBR / DhtmlXQ 文本');
                }}
              >
                <Download size={13} /> CBR 文本
              </button>
              <button
                className="btn btn-sm"
                onClick={() => {
                  const html = exportToStandaloneHtml(tree, { ...meta, title, red, black, event });
                  downloadBlob(new Blob([html], { type: 'text/html;charset=utf-8' }), `${safeName}.html`);
                  onToast('已导出独立网页播放器');
                }}
              >
                <Globe size={13} /> 网页播放器
              </button>
              <button
                className="btn btn-sm"
                onClick={() => {
                  const book = JSON.stringify({ title, moves: line.slice(1).map((n) => ({ uci: n.uci, zh: n.zh, fen: n.fen })) }, null, 2);
                  downloadBlob(new Blob([book], { type: 'application/json' }), `${safeName}_book.json`);
                  onToast('已导出开局库 JSON');
                }}
              >
                <BookOpen size={13} /> 开局库 JSON
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

/* ==================== LAYOUT POPOVER ==================== */
export const LayoutPopover: React.FC<{
  settings: AppSettings;
  anchor: DOMRect;
  onUpdate: (patch: Partial<AppSettings>) => void;
  onClose: () => void;
}> = ({ settings, anchor, onUpdate, onClose }) => {
  const layout = settings.layout;
  const setLayout = (patch: Partial<typeof layout>) => onUpdate({ layout: { ...layout, ...patch } });

  const reset = () =>
    onUpdate({
      layout: {
        boardPos: 'center',
        moveList: { visible: true, side: 'left' },
        moveDetail: { visible: true, side: 'left' },
        evalGraph: { visible: true, pos: 'left' },
        engine: { visible: true, side: 'right' },
        cloud: { visible: true, side: 'right' },
        navBarPos: 'under',
        hideVarJump: false,
      },
    });

  return (
    <>
      <div style={{ position: 'fixed', inset: 0, zIndex: 170 }} onClick={onClose} />
      <div
        className="popover-card"
        style={{
          top: Math.min(window.innerHeight - 380, anchor.bottom + 6),
          left: Math.min(window.innerWidth - 290, Math.max(8, anchor.right - 280)),
          width: 280,
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
          <span style={{ fontWeight: 700, fontSize: 13.5 }}>界面布局</span>
          <button className="btn btn-sm" onClick={reset}>恢复默认</button>
        </div>

        <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginBottom: 4 }}>棋盘位置</div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 4, marginBottom: 10 }}>
          {([['left', '左侧'], ['center', '居中'], ['right', '右侧']] as const).map(([v, l]) => (
            <button key={v} className={`btn btn-sm ${layout.boardPos === v ? 'btn-primary' : ''}`} onClick={() => setLayout({ boardPos: v })}>
              {l}
            </button>
          ))}
        </div>

        <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginBottom: 6 }}>面板开关</div>
        {([
          ['moveList', '着法列表'],
          ['moveDetail', '本步详情'],
          ['engine', 'AI 引擎'],
          ['cloud', '云库 / 大师谱'],
        ] as const).map(([key, label]) => {
          const item = layout[key];
          return (
            <div key={key} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6, fontSize: 12.5 }}>
              <span>{label}</span>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <button
                  className="btn btn-sm"
                  style={{ padding: '1px 6px', fontSize: 11 }}
                  onClick={() => setLayout({ [key]: { ...item, side: item.side === 'left' ? 'right' : 'left' } })}
                >
                  {item.side === 'left' ? '左栏' : '右栏'}
                </button>
                <button
                  className={`switch ${item.visible ? 'on' : ''}`}
                  style={{ transform: 'scale(0.82)' }}
                  onClick={() => setLayout({ [key]: { ...item, visible: !item.visible } })}
                />
              </div>
            </div>
          );
        })}

        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10, fontSize: 12.5 }}>
          <span>局势曲线</span>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <button
              className={`switch ${layout.evalGraph.visible ? 'on' : ''}`}
              style={{ transform: 'scale(0.82)' }}
              onClick={() => setLayout({ evalGraph: { ...layout.evalGraph, visible: !layout.evalGraph.visible } })}
            />
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 12.5 }}>
          <span>隐藏变着跳转按钮</span>
          <button
            className={`switch ${layout.hideVarJump ? 'on' : ''}`}
            style={{ transform: 'scale(0.82)' }}
            onClick={() => setLayout({ hideVarJump: !layout.hideVarJump })}
          />
        </div>
      </div>
    </>
  );
};

/* ==================== GAME ANALYSIS MODAL ==================== */
export const GameAnalysisModal: React.FC<{
  settings: AppSettings;
  progress: { running: boolean; current: number; total: number } | null;
  onStart: (tier: 'fast' | 'standard' | 'thorough', skipAnalyzed: boolean) => void;
  onCancelRun: () => void;
  onClose: () => void;
}> = ({ progress, onStart, onCancelRun, onClose }) => {
  const [tier, setTier] = useState<'fast' | 'standard' | 'thorough'>('standard');
  const [skip, setSkip] = useState(true);

  return (
    <div className="modal-backdrop" onClick={() => !progress?.running && onClose()}>
      <div className="modal-card" style={{ width: 440 }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <span>全盘分析</span>
          {!progress?.running && <button className="icon-btn" onClick={onClose}><X size={18} /></button>}
        </div>
        <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {progress?.running ? (
            <div style={{ padding: '16px 6px', textAlign: 'center' }}>
              <div style={{ fontSize: 15, fontWeight: 600, marginBottom: 10 }}>
                正在分析第 {progress.current} / {progress.total} 步…
              </div>
              <div style={{ height: 8, background: 'var(--bg-subtle)', borderRadius: 99, overflow: 'hidden', marginBottom: 14 }}>
                <div
                  style={{
                    height: '100%',
                    width: `${Math.round((progress.current / Math.max(1, progress.total)) * 100)}%`,
                    background: 'var(--accent)',
                    transition: 'width 0.25s',
                  }}
                />
              </div>
              <button className="btn btn-danger" onClick={onCancelRun}>停止分析</button>
            </div>
          ) : (
            <>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
                {([
                  ['fast', '快速', '每步 ~0.4s'],
                  ['standard', '标准', '每步 ~0.8s'],
                  ['thorough', '彻底', '每步 ~1.5s'],
                ] as const).map(([k, title, desc]) => (
                  <button
                    key={k}
                    className="btn"
                    style={{
                      flexDirection: 'column',
                      padding: '12px 6px',
                      borderColor: tier === k ? 'var(--accent)' : 'var(--border)',
                      background: tier === k ? 'var(--accent-soft)' : 'var(--bg-panel)',
                      color: tier === k ? 'var(--accent)' : 'var(--text)',
                    }}
                    onClick={() => setTier(k)}
                  >
                    <span style={{ fontWeight: 700, fontSize: 14 }}>{title}</span>
                    <span style={{ fontSize: 11, opacity: 0.75 }}>{desc}</span>
                  </button>
                ))}
              </div>
              <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 13 }}>
                <span>跳过已有分析结果的局面</span>
                <button className={`switch ${skip ? 'on' : ''}`} onClick={() => setSkip((v) => !v)} />
              </label>
            </>
          )}
        </div>
        {!progress?.running && (
          <div className="modal-footer">
            <button className="btn" onClick={onClose}>取消</button>
            <button className="btn btn-primary" onClick={() => onStart(tier, skip)}>开始分析</button>
          </div>
        )}
      </div>
    </div>
  );
};

/* ==================== THOROUGH CONFIG MODAL ==================== */
export const ThoroughConfigModal: React.FC<{
  settings: AppSettings;
  onUpdate: (patch: Partial<AppSettings>) => void;
  onClose: () => void;
}> = ({ settings, onUpdate, onClose }) => (
  <div className="modal-backdrop" onClick={onClose}>
    <div className="modal-card" style={{ width: 380 }} onClick={(e) => e.stopPropagation()}>
      <div className="modal-header">
        <span>彻底分析设置</span>
        <button className="icon-btn" onClick={onClose}><X size={18} /></button>
      </div>
      <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <label style={{ fontSize: 13 }}>
          每步时间 (秒)
          <input
            type="number"
            step="0.5"
            min="0.5"
            max="30"
            className="input"
            style={{ marginTop: 4 }}
            value={settings.thoroughTimeSec}
            onChange={(e) => onUpdate({ thoroughTimeSec: Number(e.target.value) || 2 })}
          />
        </label>
        <label style={{ fontSize: 13 }}>
          最大深度
          <input
            type="number"
            min="4"
            max="40"
            className="input"
            style={{ marginTop: 4 }}
            value={settings.thoroughMaxDepth}
            onChange={(e) => onUpdate({ thoroughMaxDepth: Number(e.target.value) || 16 })}
          />
        </label>
        <label style={{ fontSize: 13 }}>
          节点限制（0 表示不限）
          <input
            type="number"
            min="0"
            step="100000"
            className="input"
            style={{ marginTop: 4 }}
            value={settings.thoroughNodeLimit}
            onChange={(e) => onUpdate({ thoroughNodeLimit: Number(e.target.value) || 0 })}
          />
        </label>
        <label style={{ fontSize: 13 }}>
          最大候选着数
          <input
            type="number"
            min="1"
            max="6"
            className="input"
            style={{ marginTop: 4 }}
            value={settings.thoroughMaxMoves}
            onChange={(e) => onUpdate({ thoroughMaxMoves: Number(e.target.value) || 2 })}
          />
        </label>
      </div>
      <div className="modal-footer">
        <button className="btn btn-primary" onClick={onClose}>确定</button>
      </div>
    </div>
  </div>
);

/* ==================== ONBOARDING TOUR ==================== */
export const OnboardingTour: React.FC<{ onFinish: () => void }> = ({ onFinish }) => {
  const [step, setStep] = useState(0);
  const steps = [
    { title: '1 / 4 · 一键开启皮卡鱼 AI 分析', desc: '点击顶部「分析模式」(快捷键 A) 即可启动本地皮卡鱼引擎，支持原生桌面加速与浏览器 WASM 双模式，完全无需联网。' },
    { title: '2 / 4 · 直观评分与棋盘箭头', desc: '“红分 7”表示红方微优，“红杀 X”表示 X 步杀棋。棋盘左侧配备实时局势条，蓝色箭头为推荐着法，珊瑚红箭头为对手预期应着。' },
    { title: '3 / 4 · 全能分析工作台', desc: '右侧同时提供多路线引擎分析与「云库 / 大师谱」；左侧包含着法列表、本步变着/注释与可交互局势曲线，分栏均可自由拖拽调整宽度。' },
    { title: '4 / 4 · 所有功能本地完全解锁', desc: '对弈、棋谱库、杀法题库、错题本、揭棋、全盘分析、比赛编排与双人棋钟全部本地可用，所有数据保存在本机并支持 JSON 一键备份恢复。' },
  ];
  const s = steps[step];

  return (
    <div className="modal-backdrop" onClick={onFinish}>
      <div className="modal-card" style={{ width: 430 }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <span>{s.title}</span>
          <button className="icon-btn" onClick={onFinish}><X size={18} /></button>
        </div>
        <div className="modal-body" style={{ fontSize: 14, lineHeight: 1.7, color: 'var(--text-secondary)' }}>
          {s.desc}
        </div>
        <div className="modal-footer">
          <button className="btn" onClick={onFinish}>跳过</button>
          {step < steps.length - 1 ? (
            <button className="btn btn-primary" onClick={() => setStep(step + 1)}>下一步</button>
          ) : (
            <button className="btn btn-primary" onClick={onFinish}>开始使用</button>
          )}
        </div>
      </div>
    </div>
  );
};
