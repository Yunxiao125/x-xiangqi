import type { GameMeta, GameTree } from '../types/xiangqi';
import {
  applyUciToFen,
  parseFen,
  parseZhMove,
  START_FEN,
  toFen,
  uciFromMove,
} from './board';
import { buildTreeFromMoves, createRootTree, getMainline, getUciMovesFromRoot } from './tree';

export interface ParsedGameResult {
  title?: string;
  red?: string;
  black?: string;
  event?: string;
  date?: string;
  result?: '1-0' | '0-1' | '1/2-1/2' | '*';
  fen: string;
  moves: string[];
  comments: Record<number, string>;
  tree?: GameTree;
}

/** Smart auto-parser supporting FEN, PGN, DhtmlXQ, UCCI, ICCS, Chinese moves, URL hash, and XQG JSON */
export function parseAnyGameText(raw: string): ParsedGameResult {
  const text = raw.trim();
  if (!text) return { fen: START_FEN, moves: [], comments: {} };

  // 1) Shared hash URL format: #/?fen=...&moves=...
  if (text.includes('fen=') || text.includes('moves=')) {
    try {
      const qIdx = text.indexOf('?');
      if (qIdx !== -1) {
        const params = new URLSearchParams(text.slice(qIdx + 1));
        const fen = params.get('fen') || START_FEN;
        const movesRaw = params.get('moves') || '';
        const moves = movesRaw ? movesRaw.split(',').filter((m) => /^[a-i][0-9][a-i][0-9]$/i.test(m)) : [];
        return {
          title: params.get('title') || undefined,
          fen,
          moves,
          comments: {},
        };
      }
    } catch {
      // fall through
    }
  }

  // 2) XQG JSON format
  if (text.startsWith('{') && text.endsWith('}')) {
    try {
      const data = JSON.parse(text);
      if (data.tree && data.tree.rootId && data.tree.nodes) {
        const root = data.tree.nodes[data.tree.rootId];
        const moves = getMainline(data.tree).slice(1).map((n) => n.uci);
        return {
          title: data.meta?.title,
          red: data.meta?.red,
          black: data.meta?.black,
          event: data.meta?.event,
          date: data.meta?.date,
          result: data.meta?.result,
          fen: root?.fen || data.initialFen || START_FEN,
          moves,
          comments: {},
          tree: data.tree,
        };
      }
      if (data.initialFen || data.fen) {
        return {
          title: data.meta?.title || data.title,
          red: data.meta?.red || data.red,
          black: data.meta?.black || data.black,
          event: data.meta?.event || data.event,
          date: data.meta?.date || data.date,
          result: data.meta?.result || data.result,
          fen: data.initialFen || data.fen,
          moves: Array.isArray(data.movesUci) ? data.movesUci : Array.isArray(data.moves) ? data.moves : [],
          comments: data.comments || {},
        };
      }
    } catch {
      // fall through
    }
  }

  // 3) DhtmlXQ format
  if (text.includes('[DhtmlXQ') || text.includes('[dhtmlxq')) {
    const getTag = (name: string) => {
      const m = text.match(new RegExp(`\\[DhtmlXQ_${name}\\]([\\s\\S]*?)\\[\\/DhtmlXQ_${name}\\]`, 'i'));
      return m ? m[1].trim() : '';
    };
    const binit = getTag('binit');
    let fen = START_FEN;
    if (binit && binit.length >= 64) {
      // DhtmlXQ binit: 32 pieces * 2 digits (col, row from top), order RNBABNR...
      const order: [string, string][] = [
        ['R', ''], ['N', ''], ['B', ''], ['A', ''], ['K', ''], ['A', ''], ['B', ''], ['N', ''], ['R', ''],
        ['C', ''], ['C', ''], ['P', ''], ['P', ''], ['P', ''], ['P', ''], ['P', ''],
        ['r', ''], ['n', ''], ['b', ''], ['a', ''], ['k', ''], ['a', ''], ['b', ''], ['n', ''], ['r', ''],
        ['c', ''], ['c', ''], ['p', ''], ['p', ''], ['p', ''], ['p', ''], ['p', ''],
      ];
      const grid: (null | { side: 'w' | 'b'; type: 'k' | 'a' | 'b' | 'n' | 'r' | 'c' | 'p' })[][] =
        Array.from({ length: 10 }, () => Array.from({ length: 9 }, () => null));
      for (let i = 0; i < 32; i++) {
        const pair = binit.slice(i * 2, i * 2 + 2);
        if (pair === '99' || pair.length < 2) continue;
        const c = Number(pair[0]);
        const r = Number(pair[1]);
        if (r >= 0 && r < 10 && c >= 0 && c < 9) {
          const ch = order[i][0];
          grid[r][c] = {
            side: ch === ch.toUpperCase() ? 'w' : 'b',
            type: ch.toLowerCase() as 'k' | 'a' | 'b' | 'n' | 'r' | 'c' | 'p',
          };
        }
      }
      fen = toFen(grid, 'w');
    }
    const movelist = getTag('movelist');
    const moves: string[] = [];
    let cur = fen;
    for (let i = 0; i + 4 <= movelist.length; i += 4) {
      const seg = movelist.slice(i, i + 4);
      if (!/^\d{4}$/.test(seg)) break;
      const fc = Number(seg[0]);
      const fr = Number(seg[1]);
      const tc = Number(seg[2]);
      const tr = Number(seg[3]);
      const uci = uciFromMove({ r: fr, c: fc }, { r: tr, c: tc });
      const applied = applyUciToFen(cur, uci);
      if (!applied) break;
      moves.push(uci);
      cur = applied.fen;
    }
    const resultStr = getTag('result');
    const result = resultStr.includes('红胜') ? '1-0' : resultStr.includes('黑胜') ? '0-1' : resultStr.includes('和') ? '1/2-1/2' : '*';
    return {
      title: getTag('title') || undefined,
      red: getTag('red') || undefined,
      black: getTag('black') || undefined,
      event: getTag('event') || undefined,
      date: getTag('date') || undefined,
      result,
      fen,
      moves,
      comments: {},
    };
  }

  // 4) Extract PGN headers if any
  const headers: Record<string, string> = {};
  const bodyLines: string[] = [];
  for (const line of text.split(/\r?\n/)) {
    const hm = line.match(/^\s*\[(\w+)\s+"([^"]*)"\]\s*$/);
    if (hm) {
      headers[hm[1].toLowerCase()] = hm[2];
    } else {
      bodyLines.push(line);
    }
  }

  let fen = headers['fen'] || START_FEN;
  let body = bodyLines.join(' ').trim();

  // Check if the body itself starts with a pure FEN string (10 rows separated by '/')
  const fenRegex = /([rnbakcpRNBAKCP1-9]{1,9}(?:\/[rnbakcpRNBAKCP1-9]{1,9}){9}(?:\s+[wb](?:\s+-\s+-\s+\d+\s+\d+)?)?)/;
  const fm = text.match(fenRegex);
  if (fm && !headers['fen']) {
    const rawFen = fm[1].trim();
    const parts = rawFen.split(/\s+/);
    fen = parts.length >= 2 ? (parts.length >= 6 ? rawFen : `${parts[0]} ${parts[1]} - - 0 1`) : `${parts[0]} w - - 0 1`;
    body = body.replace(fm[0], ' ').replace(/\bmoves\b/i, ' ').trim();
  }

  // Extract inline comments `{ ... }` and tokenize moves
  const moves: string[] = [];
  const comments: Record<number, string> = {};
  let curFen = fen;

  const tokenRegex = /\{([^}]*)\}|([a-i][0-9][a-i][0-9]|[A-Za-z][1-9][=+\-][1-9]|[前中后一二三四五]?[帅帥将將仕士相象马馬傌车車俥炮砲包兵卒][一二三四五六七八九1-9１-９]?[平进退進][一二三四五六七八九1-9１-９])/g;
  let m: RegExpExecArray | null;
  while ((m = tokenRegex.exec(body)) !== null) {
    if (m[1] !== undefined) {
      comments[moves.length] = m[1].trim();
    } else if (m[2]) {
      const uci = parseZhMove(curFen, m[2]);
      if (uci) {
        const applied = applyUciToFen(curFen, uci);
        if (applied) {
          moves.push(uci);
          curFen = applied.fen;
        }
      }
    }
  }

  // Map result
  let result: '1-0' | '0-1' | '1/2-1/2' | '*' = '*';
  const rRaw = headers['result'] || '';
  if (rRaw === '1-0' || rRaw.includes('红胜')) result = '1-0';
  else if (rRaw === '0-1' || rRaw.includes('黑胜')) result = '0-1';
  else if (rRaw === '1/2-1/2' || rRaw.includes('和')) result = '1/2-1/2';

  return {
    title: headers['title'] || (headers['red'] && headers['black'] ? `${headers['red']} 对 ${headers['black']}` : undefined),
    red: headers['red'],
    black: headers['black'],
    event: headers['event'],
    date: headers['date'],
    result,
    fen,
    moves,
    comments,
  };
}

/** Export mainline to Chinese PGN format */
export function exportToPgn(tree: GameTree, meta: Partial<GameMeta>): string {
  const line = getMainline(tree);
  const rootFen = line[0]?.fen || START_FEN;
  const headerLines = [
    `[Game "Chinese Chess"]`,
    `[Event "${meta.event || '本地对局'}"]`,
    `[Date "${meta.date || new Date().toISOString().slice(0, 10)}"]`,
    `[Red "${meta.red || '红方'}"]`,
    `[Black "${meta.black || '黑方'}"]`,
    `[Result "${meta.result || '*'}"]`,
  ];
  if (rootFen !== START_FEN) {
    headerLines.push(`[FEN "${rootFen}"]`);
    headerLines.push(`[Format "Chinese"]`);
  }
  const moveTokens: string[] = [];
  if (line[0]?.comment) moveTokens.push(`{${line[0].comment}}`);
  for (let i = 1; i < line.length; i++) {
    const node = line[i];
    if (i % 2 === 1) {
      moveTokens.push(`${Math.ceil(i / 2)}.`);
    }
    moveTokens.push(node.zh);
    if (node.comment) moveTokens.push(`{${node.comment}}`);
  }
  moveTokens.push(meta.result || '*');
  return `${headerLines.join('\n')}\n\n${moveTokens.join(' ')}\n`;
}

/** Export mainline to move text (paired Chinese lines) */
export function exportToMoveText(tree: GameTree): string {
  const line = getMainline(tree);
  const rows: string[] = [];
  for (let i = 1; i < line.length; i += 2) {
    const red = line[i]?.zh || '';
    const black = line[i + 1]?.zh || '';
    rows.push(`${Math.ceil(i / 2)}. ${red}${black ? '  ' + black : ''}`);
  }
  return rows.join('\n');
}

/** Export mainline to FEN + moves UCI format */
export function exportToFenPlusMoves(tree: GameTree): string {
  const rootFen = tree.nodes[tree.rootId]?.fen || START_FEN;
  const moves = getUciMovesFromRoot(tree, getMainline(tree).at(-1)?.id || tree.rootId);
  return moves.length > 0 ? `${rootFen} moves ${moves.join(' ')}` : rootFen;
}

/** Export to DhtmlXQ markup */
export function exportToDhtmlXq(tree: GameTree, meta: Partial<GameMeta>): string {
  const line = getMainline(tree);
  const root = line[0];
  const parsed = parseFen(root?.fen || START_FEN);
  let moveStr = '';
  for (let i = 1; i < line.length; i++) {
    const uci = line[i].uci;
    const fc = 'abcdefghi'.indexOf(uci[0]);
    const fr = 9 - Number(uci[1]);
    const tc = 'abcdefghi'.indexOf(uci[2]);
    const tr = 9 - Number(uci[3]);
    moveStr += `${fc}${fr}${tc}${tr}`;
  }
  const hasStart = parsed && root?.fen === START_FEN;
  return `[DhtmlXQ]
[DhtmlXQ_title]${meta.title || '未命名棋谱'}[/DhtmlXQ_title]
[DhtmlXQ_event]${meta.event || '本地对局'}[/DhtmlXQ_event]
[DhtmlXQ_red]${meta.red || '红方'}[/DhtmlXQ_red]
[DhtmlXQ_black]${meta.black || '黑方'}[/DhtmlXQ_black]
[DhtmlXQ_result]${meta.result === '1-0' ? '红胜' : meta.result === '0-1' ? '黑胜' : meta.result === '1/2-1/2' ? '和棋' : '未知'}[/DhtmlXQ_result]
${hasStart ? '' : `[DhtmlXQ_fen]${root?.fen}[/DhtmlXQ_fen]\n`}[DhtmlXQ_movelist]${moveStr}[/DhtmlXQ_movelist]
[/DhtmlXQ]`;
}

/** Export to XQG (full native JSON preserving tree, analysis & comments) */
export function exportToXqg(tree: GameTree, meta: Partial<GameMeta>): string {
  return JSON.stringify(
    {
      format: 'XQG',
      version: 1,
      meta: {
        title: meta.title || '未命名棋谱',
        red: meta.red || '红方',
        black: meta.black || '黑方',
        event: meta.event || '本地对局',
        date: meta.date || new Date().toISOString().slice(0, 10),
        result: meta.result || '*',
        openingCode: meta.openingCode,
        openingName: meta.openingName,
      },
      initialFen: tree.nodes[tree.rootId]?.fen || START_FEN,
      tree,
    },
    null,
    2
  );
}

/** Export to minimal binary XQF file (unencrypted v1.0 standard format) */
export function exportToXqfBytes(tree: GameTree, meta: Partial<GameMeta>): Uint8Array {
  const line = getMainline(tree);
  const rootFen = line[0]?.fen || START_FEN;
  const parsed = parseFen(rootFen);

  const headerSize = 1024;
  const moveNodeSize = 8; // src, dst, tag, res, commentLen(4)
  let totalComments = 0;
  const enc = new TextEncoder();
  const commentBytes = line.map((n) => {
    const b = enc.encode(n.comment || '');
    totalComments += b.length;
    return b;
  });

  const buf = new Uint8Array(headerSize + line.length * moveNodeSize + totalComments);
  // Signature 'XQ'
  buf[0] = 0x58;
  buf[1] = 0x51;
  buf[2] = 10; // version 1.0 (unencrypted)

  // Initial piece positions: 32 bytes at offset 16..47 (col*10 + (9-row))
  buf.fill(0xff, 16, 48);
  const putPos = (idx: number, r: number, c: number) => {
    buf[16 + idx] = c * 10 + (9 - r);
  };
  const slots: Record<string, number[]> = {
    R: [0, 8], N: [1, 7], B: [2, 6], A: [3, 5], K: [4], C: [9, 10], P: [11, 12, 13, 14, 15],
    r: [16, 24], n: [17, 23], b: [18, 22], a: [19, 21], k: [20], c: [25, 26], p: [27, 28, 29, 30, 31],
  };
  const used: Record<string, number> = {};
  for (let r = 0; r < 10; r++) {
    for (let c = 0; c < 9; c++) {
      const p = parsed.grid[r][c];
      if (!p) continue;
      const ch = p.side === 'w' ? p.type.toUpperCase() : p.type;
      const i = used[ch] || 0;
      const list = slots[ch];
      if (list && i < list.length) {
        putPos(list[i], r, c);
        used[ch] = i + 1;
      }
    }
  }

  // Result byte at 51
  buf[51] = meta.result === '1-0' ? 1 : meta.result === '0-1' ? 2 : meta.result === '1/2-1/2' ? 3 : 0;

  // Write title/red/black bytes into Pascal-like header fields
  const writeStr = (offset: number, maxLen: number, str: string) => {
    const b = enc.encode(str || '').slice(0, maxLen - 1);
    buf[offset] = b.length;
    buf.set(b, offset + 1);
  };
  writeStr(80, 64, meta.title || '未命名棋谱');
  writeStr(144, 64, meta.event || '本地对局');
  writeStr(208, 16, meta.date || '');
  writeStr(240, 16, meta.red || '红方');
  writeStr(256, 16, meta.black || '黑方');

  // Move tree records
  let offset = headerSize;
  const view = new DataView(buf.buffer);
  for (let i = 0; i < line.length; i++) {
    const n = line[i];
    if (i === 0) {
      buf[offset] = 0;
      buf[offset + 1] = 0;
    } else {
      const fc = 'abcdefghi'.indexOf(n.uci[0]);
      const fr = Number(n.uci[1]);
      const tc = 'abcdefghi'.indexOf(n.uci[2]);
      const tr = Number(n.uci[3]);
      buf[offset] = fc * 10 + fr + 24;
      buf[offset + 1] = tc * 10 + tr + 32;
    }
    const hasChild = i < line.length - 1;
    buf[offset + 2] = hasChild ? 0xf0 : 0x00;
    buf[offset + 3] = 0;
    view.setInt32(offset + 4, commentBytes[i].length, true);
    offset += 8;
    if (commentBytes[i].length > 0) {
      buf.set(commentBytes[i], offset);
      offset += commentBytes[i].length;
    }
  }
  return buf;
}

/** Parse simple XQF binary file (supports both standard unencrypted & our exporter) */
export function parseXqfBytes(bytes: Uint8Array): ParsedGameResult | null {
  if (bytes.length < 1024 || bytes[0] !== 0x58 || bytes[1] !== 0x51) {
    return null;
  }
  const dec = new TextDecoder('utf-8');
  const readStr = (offset: number, maxLen: number) => {
    const len = Math.min(bytes[offset], maxLen - 1);
    return dec.decode(bytes.slice(offset + 1, offset + 1 + len)).trim();
  };
  const title = readStr(80, 64) || 'XQF导入棋谱';
  const event = readStr(144, 64);
  const date = readStr(208, 16);
  const red = readStr(240, 16);
  const black = readStr(256, 16);
  const resByte = bytes[51];
  const result = resByte === 1 ? '1-0' : resByte === 2 ? '0-1' : resByte === 3 ? '1/2-1/2' : '*';

  // Version <= 10 (unencrypted)
  const key = bytes[2] <= 10 ? 0 : 0;
  const slots = 'RNBAKABNRCCPPPPPrnbakabnrccppppp';
  const grid: (null | { side: 'w' | 'b'; type: 'k' | 'a' | 'b' | 'n' | 'r' | 'c' | 'p' })[][] =
    Array.from({ length: 10 }, () => Array.from({ length: 9 }, () => null));
  for (let i = 0; i < 32; i++) {
    const pos = bytes[16 + i] - key;
    if (pos >= 0 && pos < 90) {
      const c = Math.floor(pos / 10);
      const r = 9 - (pos % 10);
      const ch = slots[i];
      grid[r][c] = {
        side: ch === ch.toUpperCase() ? 'w' : 'b',
        type: ch.toLowerCase() as 'k' | 'a' | 'b' | 'n' | 'r' | 'c' | 'p',
      };
    }
  }
  const fen = toFen(grid, 'w');
  const moves: string[] = [];
  const comments: Record<number, string> = {};
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

  let offset = 1024;
  let curFen = fen;
  let idx = 0;
  while (offset + 8 <= bytes.length) {
    const b0 = bytes[offset];
    const b1 = bytes[offset + 1];
    const tag = bytes[offset + 2];
    const clen = view.getInt32(offset + 4, true);
    offset += 8;
    if (clen > 0 && offset + clen <= bytes.length) {
      comments[idx] = dec.decode(bytes.slice(offset, offset + clen));
      offset += clen;
    } else if (clen < 0 || clen > 100000) {
      break;
    }
    if (idx > 0 && b0 >= 24 && b1 >= 32) {
      const from = b0 - 24;
      const to = b1 - 32;
      const fc = Math.floor(from / 10);
      const fr = 9 - (from % 10);
      const tc = Math.floor(to / 10);
      const tr = 9 - (to % 10);
      if (fc >= 0 && fc < 9 && tc >= 0 && tc < 9 && fr >= 0 && fr < 10 && tr >= 0 && tr < 10) {
        const uci = uciFromMove({ r: fr, c: fc }, { r: tr, c: tc });
        const applied = applyUciToFen(curFen, uci);
        if (applied) {
          moves.push(uci);
          curFen = applied.fen;
        }
      }
    }
    idx++;
    if ((tag & 0xf0) === 0) break;
  }

  return { title, event, date, red, black, result, fen, moves, comments };
}

/** Generate a standalone offline HTML viewer for sharing/archiving */
export function exportToStandaloneHtml(tree: GameTree, meta: Partial<GameMeta>): string {
  const line = getMainline(tree);
  const payload = JSON.stringify({
    title: meta.title || '象棋棋谱演示',
    red: meta.red || '红方',
    black: meta.black || '黑方',
    event: meta.event || '',
    date: meta.date || '',
    result: meta.result || '*',
    frames: line.map((n) => ({ fen: n.fen, zh: n.zh, comment: n.comment || '' })),
  }).replace(/</g, '\\u003c');

  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>${meta.title || '象棋棋谱演示'} - x象棋</title>
<style>
  body { font-family: system-ui,-apple-system,sans-serif; background:#f5f6f8; color:#1f2329; margin:0; padding:24px; display:flex; flex-direction:column; align-items:center; gap:16px; }
  h1 { margin:0; font-size:20px; }
  .meta { color:#646a73; font-size:13px; }
  .board { display:grid; grid-template-columns:repeat(9,48px); grid-template-rows:repeat(10,48px); background:#dfc197; border:4px solid #7d562d; border-radius:6px; box-shadow:0 8px 24px rgba(0,0,0,.15); padding:10px; }
  .cell { display:flex; align-items:center; justify-content:center; border:0.5px solid rgba(90,60,25,.35); }
  .piece { width:40px; height:40px; border-radius:50%; display:flex; align-items:center; justify-content:center; color:#fff; font-weight:700; font-size:20px; font-family:"KaiTi","STKaiti",serif; box-shadow:0 2px 4px rgba(0,0,0,.35); border:2px solid rgba(255,255,255,.55); }
  .w { background:radial-gradient(circle at 30% 30%, #d4383d, #8d1519); }
  .b { background:radial-gradient(circle at 30% 30%, #444, #18181b); }
  .ctrl { display:flex; gap:8px; align-items:center; }
  button { padding:8px 16px; border:1px solid #d0d5dd; background:#fff; border-radius:8px; cursor:pointer; font-size:14px; }
  button:hover { background:#eef4ff; border-color:#1677ff; }
  .comment { max-width:480px; background:#fff; padding:12px 16px; border-radius:10px; font-size:14px; box-shadow:0 2px 8px rgba(0,0,0,.06); min-height:20px; }
</style>
</head>
<body>
<h1 id="title"></h1>
<div class="meta" id="meta"></div>
<div class="board" id="board"></div>
<div class="ctrl">
  <button onclick="go(0)">|&lt;</button>
  <button onclick="go(idx-1)">&lt; 上一步</button>
  <span id="step" style="min-width:110px;text-align:center;font-weight:600;"></span>
  <button onclick="go(idx+1)">下一步 &gt;</button>
  <button onclick="go(DATA.frames.length-1)">&gt;|</button>
</div>
<div class="comment" id="comment"></div>
<script>
const DATA = ${payload};
const MAP = {K:'帅',A:'仕',B:'相',N:'马',R:'车',C:'炮',P:'兵',k:'将',a:'士',b:'象',n:'马',r:'车',c:'炮',p:'卒'};
let idx = 0;
document.getElementById('title').textContent = DATA.title;
document.getElementById('meta').textContent = DATA.red + ' vs ' + DATA.black + '  ' + DATA.event + '  ' + DATA.date + '  [' + DATA.result + ']';
function go(i) {
  idx = Math.max(0, Math.min(DATA.frames.length - 1, i));
  const f = DATA.frames[idx];
  const board = document.getElementById('board');
  board.innerHTML = '';
  const rows = f.fen.split(' ')[0].split('/');
  rows.forEach(row => {
    for (const ch of row) {
      if (ch >= '1' && ch <= '9') {
        for (let k=0;k<+ch;k++){const d=document.createElement('div');d.className='cell';board.appendChild(d);}
      } else {
        const d=document.createElement('div');d.className='cell';
        const p=document.createElement('div');p.className='piece '+(ch===ch.toUpperCase()?'w':'b');
        p.textContent=MAP[ch]||ch;d.appendChild(p);board.appendChild(d);
      }
    }
  });
  document.getElementById('step').textContent = idx + '/' + (DATA.frames.length-1) + ' ' + f.zh;
  document.getElementById('comment').textContent = f.comment || '（无注释）';
}
document.addEventListener('keydown', e => {
  if (e.key === 'ArrowLeft') go(idx-1);
  if (e.key === 'ArrowRight') go(idx+1);
});
go(0);
</script>
</body>
</html>`;
}

export function buildTreeFromParsed(p: ParsedGameResult): GameTree {
  if (p.tree) return p.tree;
  if (!p.moves.length) return createRootTree(p.fen || START_FEN);
  return buildTreeFromMoves(p.fen || START_FEN, p.moves, p.comments);
}
