import type { BoardGrid, Move, ParsedFen, Piece, PieceType, Pos, Side } from '../types/xiangqi';

export const START_FEN = 'rnbakabnr/9/1c5c1/p1p1p1p1p/9/9/P1P1P1P1P/1C5C1/9/RNBAKABNR w - - 0 1';

export const PIECE_CHAR_ZH: Record<Side, Record<PieceType, string>> = {
  w: { k: '帅', a: '仕', b: '相', n: '马', r: '车', c: '炮', p: '兵' },
  b: { k: '将', a: '士', b: '象', n: '马', r: '车', c: '炮', p: '卒' },
};

export const PIECE_CHAR_SIMPLE: Record<Side, Record<PieceType, string>> = {
  w: { k: '帅', a: '仕', b: '相', n: '马', r: '车', c: '炮', p: '兵' },
  b: { k: '将', a: '士', b: '象', n: '马', r: '车', c: '炮', p: '卒' },
};

export const PIECE_COUNT_LIMIT: Record<PieceType, number> = {
  k: 1, a: 2, b: 2, n: 2, r: 2, c: 2, p: 5,
};

export const PIECE_VALUE: Record<PieceType, number> = {
  k: 10000, r: 900, c: 450, n: 400, b: 200, a: 200, p: 100,
};

const RED_NUM_ZH = ['一', '二', '三', '四', '五', '六', '七', '八', '九'];
const FILE_LETTERS = 'abcdefghi';

export function cloneGrid(grid: BoardGrid): BoardGrid {
  return grid.map((row) => row.map((cell) => (cell ? { ...cell } : null)));
}

export function emptyGrid(): BoardGrid {
  return Array.from({ length: 10 }, () => Array.from({ length: 9 }, () => null));
}

export function oppSide(side: Side): Side {
  return side === 'w' ? 'b' : 'w';
}

export function parseFen(fen: string): ParsedFen {
  const parts = fen.trim().split(/\s+/);
  const rows = (parts[0] || START_FEN.split(' ')[0]).split('/');
  const grid = emptyGrid();

  for (let r = 0; r < 10; r++) {
    const rowStr = rows[r] || '';
    let c = 0;
    for (let i = 0; i < rowStr.length && c < 9; i++) {
      const ch = rowStr[i];
      if (ch >= '1' && ch <= '9') {
        c += Number(ch);
      } else {
        const lower = ch.toLowerCase() as PieceType;
        if ('kabnrcp'.includes(lower)) {
          grid[r][c] = {
            side: ch === ch.toUpperCase() ? 'w' : 'b',
            type: lower,
          };
          c++;
        }
      }
    }
  }

  const side: Side = parts[1] === 'b' ? 'b' : 'w';
  const halfmove = Number(parts[4]) || 0;
  const fullmove = Number(parts[5]) || 1;
  return { grid, side, halfmove, fullmove };
}

export function toFen(grid: BoardGrid, side: Side, halfmove = 0, fullmove = 1): string {
  const rows: string[] = [];
  for (let r = 0; r < 10; r++) {
    let rowStr = '';
    let empty = 0;
    for (let c = 0; c < 9; c++) {
      const p = grid[r][c];
      if (!p) {
        empty++;
      } else {
        if (empty > 0) {
          rowStr += String(empty);
          empty = 0;
        }
        rowStr += p.side === 'w' ? p.type.toUpperCase() : p.type;
      }
    }
    if (empty > 0) rowStr += String(empty);
    rows.push(rowStr);
  }
  return `${rows.join('/')} ${side} - - ${halfmove} ${fullmove}`;
}

export function normalizePositionKey(fen: string): string {
  const parts = fen.trim().split(/\s+/);
  return `${parts[0]} ${parts[1] === 'b' ? 'b' : 'w'}`;
}

export function uciFromMove(from: Pos, to: Pos): string {
  return `${FILE_LETTERS[from.c]}${9 - from.r}${FILE_LETTERS[to.c]}${9 - to.r}`;
}

export function parseUci(uci: string): { from: Pos; to: Pos } | null {
  const clean = uci.trim().toLowerCase();
  if (!/^[a-i][0-9][a-i][0-9]$/.test(clean)) return null;
  const fc = FILE_LETTERS.indexOf(clean[0]);
  const fr = 9 - Number(clean[1]);
  const tc = FILE_LETTERS.indexOf(clean[2]);
  const tr = 9 - Number(clean[3]);
  return { from: { r: fr, c: fc }, to: { r: tr, c: tc } };
}

export function inBounds(r: number, c: number): boolean {
  return r >= 0 && r < 10 && c >= 0 && c < 9;
}

export function inPalace(r: number, c: number, side: Side): boolean {
  if (c < 3 || c > 5) return false;
  return side === 'w' ? r >= 7 && r <= 9 : r >= 0 && r <= 2;
}

export function hasCrossedRiver(r: number, side: Side): boolean {
  return side === 'w' ? r <= 4 : r >= 5;
}

export function findKing(grid: BoardGrid, side: Side): Pos | null {
  for (let r = 0; r < 10; r++) {
    for (let c = 0; c < 9; c++) {
      const p = grid[r][c];
      if (p && p.side === side && p.type === 'k') return { r, c };
    }
  }
  return null;
}

export function kingsFacing(grid: BoardGrid): boolean {
  const wk = findKing(grid, 'w');
  const bk = findKing(grid, 'b');
  if (!wk || !bk || wk.c !== bk.c) return false;
  for (let r = bk.r + 1; r < wk.r; r++) {
    if (grid[r][wk.c]) return false;
  }
  return true;
}

export function isAttacked(grid: BoardGrid, tr: number, tc: number, bySide: Side, jieqi = false): boolean {
  const effType = (p: Piece): PieceType => (p.hidden && p.slotType ? p.slotType : p.type);

  // Check straight lines (rook, cannon, facing king)
  const dirs = [
    [-1, 0], [1, 0], [0, -1], [0, 1],
  ];
  for (const [dr, dc] of dirs) {
    let r = tr + dr;
    let c = tc + dc;
    let jumped = false;
    while (inBounds(r, c)) {
      const p = grid[r][c];
      if (p) {
        const pt = effType(p);
        if (!jumped) {
          if (p.side === bySide && (pt === 'r' || (pt === 'k' && dr !== 0))) {
            return true;
          }
          jumped = true;
        } else {
          if (p.side === bySide && pt === 'c') {
            return true;
          }
          break;
        }
      }
      r += dr;
      c += dc;
    }
  }

  // Knights
  const knightOffsets: [number, number, number, number][] = [
    [-2, -1, -1, -1], [-2, 1, -1, 1],
    [2, -1, 1, -1], [2, 1, 1, 1],
    [-1, -2, -1, -1], [1, -2, 1, -1],
    [-1, 2, -1, 1], [1, 2, 1, 1],
  ];
  for (const [dr, dc, br, bc] of knightOffsets) {
    const nr = tr + dr;
    const nc = tc + dc;
    const legR = tr + br;
    const legC = tc + bc;
    if (inBounds(nr, nc) && !grid[legR][legC]) {
      const p = grid[nr][nc];
      if (p && p.side === bySide && effType(p) === 'n') return true;
    }
  }

  // Revealed Jieqi Advisors (1 diagonal step anywhere) & Elephants (2 diagonal steps, eye clear, cross river)
  for (const [dr, dc] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) {
    const ar = tr + dr;
    const ac = tc + dc;
    if (inBounds(ar, ac)) {
      const p = grid[ar][ac];
      if (p && p.side === bySide && !p.hidden && p.type === 'a' && (jieqi || p.slotType !== undefined)) {
        return true;
      }
    }
    const br = tr + dr * 2;
    const bc = tc + dc * 2;
    if (inBounds(br, bc) && !grid[ar][ac]) {
      const p = grid[br][bc];
      if (p && p.side === bySide && !p.hidden && p.type === 'b' && (jieqi || p.slotType !== undefined)) {
        return true;
      }
    }
  }

  // Pawns
  const pawnDir = bySide === 'w' ? 1 : -1; // attacking pawn sits behind target
  const pForward = tr + pawnDir;
  if (inBounds(pForward, tc)) {
    const p = grid[pForward][tc];
    if (p && p.side === bySide && effType(p) === 'p') return true;
  }
  // Sideways pawn attack (only if pawn has crossed river)
  for (const dc of [-1, 1]) {
    const nc = tc + dc;
    if (inBounds(tr, nc)) {
      const p = grid[tr][nc];
      if (p && p.side === bySide && effType(p) === 'p' && hasCrossedRiver(tr, bySide)) {
        return true;
      }
    }
  }

  return false;
}

export function isInCheck(grid: BoardGrid, side: Side, jieqi = false): boolean {
  const k = findKing(grid, side);
  if (!k) return true;
  return isAttacked(grid, k.r, k.c, oppSide(side), jieqi);
}

export function generatePseudoMovesFrom(grid: BoardGrid, r: number, c: number, jieqi = false): Move[] {
  const p = grid[r][c];
  if (!p) return [];
  const moves: Move[] = [];
  const tryPush = (tr: number, tc: number) => {
    if (!inBounds(tr, tc)) return;
    const target = grid[tr][tc];
    if (target && target.side === p.side) return;
    moves.push({ from: { r, c }, to: { r: tr, c: tc }, captured: target });
  };

  const t = p.hidden && p.slotType ? p.slotType : p.type;
  const isJieqiRevealed = !p.hidden && (jieqi || p.slotType !== undefined);

  if (t === 'k') {
    for (const [dr, dc] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
      const tr = r + dr;
      const tc = c + dc;
      if (inPalace(tr, tc, p.side)) tryPush(tr, tc);
    }
  } else if (t === 'a') {
    for (const [dr, dc] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) {
      const tr = r + dr;
      const tc = c + dc;
      if (isJieqiRevealed) {
        // In Jieqi, revealed Advisors can leave the palace and cross the river
        if (inBounds(tr, tc)) tryPush(tr, tc);
      } else if (inPalace(tr, tc, p.side)) {
        tryPush(tr, tc);
      }
    }
  } else if (t === 'b') {
    for (const [dr, dc] of [[-2, -2], [-2, 2], [2, -2], [2, 2]]) {
      const tr = r + dr;
      const tc = c + dc;
      const er = r + dr / 2;
      const ec = c + dc / 2;
      if (!inBounds(tr, tc) || grid[er][ec]) continue;
      // In Jieqi, revealed Elephants can cross the river (still blocked by the elephant eye)
      if (isJieqiRevealed || (p.side === 'w' ? tr >= 5 : tr <= 4)) {
        tryPush(tr, tc);
      }
    }
  } else if (t === 'n') {
    const jumps: [number, number, number, number][] = [
      [-2, -1, -1, 0], [-2, 1, -1, 0],
      [2, -1, 1, 0], [2, 1, 1, 0],
      [-1, -2, 0, -1], [1, -2, 0, -1],
      [-1, 2, 0, 1], [1, 2, 0, 1],
    ];
    for (const [dr, dc, lr, lc] of jumps) {
      const tr = r + dr;
      const tc = c + dc;
      if (inBounds(tr, tc) && !grid[r + lr][c + lc]) tryPush(tr, tc);
    }
  } else if (t === 'r') {
    for (const [dr, dc] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
      let tr = r + dr;
      let tc = c + dc;
      while (inBounds(tr, tc)) {
        const target = grid[tr][tc];
        if (!target) {
          moves.push({ from: { r, c }, to: { r: tr, c: tc }, captured: null });
        } else {
          if (target.side !== p.side) {
            moves.push({ from: { r, c }, to: { r: tr, c: tc }, captured: target });
          }
          break;
        }
        tr += dr;
        tc += dc;
      }
    }
  } else if (t === 'c') {
    for (const [dr, dc] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
      let tr = r + dr;
      let tc = c + dc;
      let jumped = false;
      while (inBounds(tr, tc)) {
        const target = grid[tr][tc];
        if (!jumped) {
          if (!target) {
            moves.push({ from: { r, c }, to: { r: tr, c: tc }, captured: null });
          } else {
            jumped = true;
          }
        } else if (target) {
          if (target.side !== p.side) {
            moves.push({ from: { r, c }, to: { r: tr, c: tc }, captured: target });
          }
          break;
        }
        tr += dr;
        tc += dc;
      }
    }
  } else if (t === 'p') {
    const dir = p.side === 'w' ? -1 : 1;
    tryPush(r + dir, c);
    if (hasCrossedRiver(r, p.side)) {
      tryPush(r, c - 1);
      tryPush(r, c + 1);
    }
  }
  return moves;
}

export function applyMove(grid: BoardGrid, move: Move): BoardGrid {
  const next = cloneGrid(grid);
  const p = next[move.from.r][move.from.c];
  next[move.from.r][move.from.c] = null;
  if (p) {
    next[move.to.r][move.to.c] = move.revealedType
      ? { side: p.side, type: move.revealedType, hidden: false, slotType: move.revealedType }
      : { ...p };
  }
  return next;
}

export function generateLegalMoves(grid: BoardGrid, side: Side, jieqi = false): Move[] {
  const res: Move[] = [];
  for (let r = 0; r < 10; r++) {
    for (let c = 0; c < 9; c++) {
      const p = grid[r][c];
      if (!p || p.side !== side) continue;
      const pseudo = generatePseudoMovesFrom(grid, r, c, jieqi);
      for (const m of pseudo) {
        const next = applyMove(grid, m);
        if (!kingsFacing(next) && !isInCheck(next, side, jieqi)) {
          res.push(m);
        }
      }
    }
  }
  return res;
}

export function generateLegalMovesFrom(grid: BoardGrid, r: number, c: number, jieqi = false): Move[] {
  const p = grid[r][c];
  if (!p) return [];
  const pseudo = generatePseudoMovesFrom(grid, r, c, jieqi);
  return pseudo.filter((m) => {
    const next = applyMove(grid, m);
    return !kingsFacing(next) && !isInCheck(next, p.side, jieqi);
  });
}

export function isLegalMoveUci(fen: string, uci: string): boolean {
  const parsed = parseFen(fen);
  const m = parseUci(uci);
  if (!m) return false;
  const p = parsed.grid[m.from.r][m.from.c];
  if (!p || p.side !== parsed.side) return false;
  const legal = generateLegalMovesFrom(parsed.grid, m.from.r, m.from.c);
  return legal.some((lm) => lm.to.r === m.to.r && lm.to.c === m.to.c);
}

export function applyUciToFen(fen: string, uci: string): { fen: string; captured: Piece | null } | null {
  const parsed = parseFen(fen);
  const m = parseUci(uci);
  if (!m) return null;
  const p = parsed.grid[m.from.r][m.from.c];
  if (!p) return null;
  const captured = parsed.grid[m.to.r][m.to.c];
  const nextGrid = applyMove(parsed.grid, m);
  const half = captured || p.type === 'p' ? 0 : parsed.halfmove + 1;
  const full = parsed.side === 'b' ? parsed.fullmove + 1 : parsed.fullmove;
  return { fen: toFen(nextGrid, oppSide(parsed.side), half, full), captured };
}

export function moveToZh(grid: BoardGrid, move: Move): string {
  const p = grid[move.from.r][move.from.c];
  if (!p) return '';
  const side = p.side;
  const pieceName = PIECE_CHAR_SIMPLE[side][p.type];
  const fileNum = (c: number) => (side === 'w' ? 9 - c : c + 1);
  const fmtNum = (n: number) => (side === 'w' ? RED_NUM_ZH[n - 1] : String(n));

  // Check for duplicate piece of same type & side on same file
  const sameFile: number[] = [];
  for (let r = 0; r < 10; r++) {
    const q = grid[r][move.from.c];
    if (q && q.side === side && q.type === p.type) sameFile.push(r);
  }

  let prefix = '';
  if (sameFile.length === 1 || p.type === 'a' || p.type === 'b' || p.type === 'k') {
    prefix = `${pieceName}${fmtNum(fileNum(move.from.c))}`;
  } else {
    // Sort from front to back relative to side
    const ordered = side === 'w' ? [...sameFile].sort((a, b) => a - b) : [...sameFile].sort((a, b) => b - a);
    const idx = ordered.indexOf(move.from.r);
    if (sameFile.length === 2) {
      prefix = `${idx === 0 ? '前' : '后'}${pieceName}`;
    } else if (sameFile.length === 3) {
      prefix = `${idx === 0 ? '前' : idx === 1 ? '中' : '后'}${pieceName}`;
    } else {
      const rankLabels = ['一', '二', '三', '四', '五'];
      prefix = `${side === 'w' ? rankLabels[idx] : String(idx + 1)}${pieceName}`;
    }
  }

  const fromF = fileNum(move.from.c);
  const toF = fileNum(move.to.c);
  if (move.from.r === move.to.r) {
    return `${prefix}平${fmtNum(toF)}`;
  }

  const forward = side === 'w' ? move.to.r < move.from.r : move.to.r > move.from.r;
  const action = forward ? '进' : '退';
  const dist = Math.abs(move.to.r - move.from.r);

  if (p.type === 'n' || p.type === 'b' || p.type === 'a') {
    return `${prefix}${action}${fmtNum(toF)}`;
  }
  if (fromF === toF) {
    return `${prefix}${action}${fmtNum(dist)}`;
  }
  return `${prefix}${action}${fmtNum(dist)}`;
}

export function moveToIccs(grid: BoardGrid, move: Move): string {
  const p = grid[move.from.r][move.from.c];
  if (!p) return uciFromMove(move.from, move.to);
  const side = p.side;
  const code = side === 'w' ? p.type.toUpperCase() : p.type;
  const fileNum = (c: number) => (side === 'w' ? 9 - c : c + 1);
  const fromF = fileNum(move.from.c);
  const toF = fileNum(move.to.c);
  if (move.from.r === move.to.r) return `${code}${fromF}=${toF}`;
  const forward = side === 'w' ? move.to.r < move.from.r : move.to.r > move.from.r;
  const sign = forward ? '+' : '-';
  const dist = Math.abs(move.to.r - move.from.r);
  if (p.type === 'n' || p.type === 'b' || p.type === 'a') return `${code}${fromF}${sign}${toF}`;
  return `${code}${fromF}${sign}${dist}`;
}

export function uciToZh(fen: string, uci: string): string {
  const parsed = parseFen(fen);
  const m = parseUci(uci);
  if (!m) return uci;
  return moveToZh(parsed.grid, m) || uci;
}

export function uciToIccs(fen: string, uci: string): string {
  const parsed = parseFen(fen);
  const m = parseUci(uci);
  if (!m) return uci;
  return moveToIccs(parsed.grid, m) || uci;
}

export function pvToZhList(fen: string, pv: string[], maxLen = 10): string[] {
  let cur = fen;
  const out: string[] = [];
  for (let i = 0; i < Math.min(pv.length, maxLen); i++) {
    const uci = pv[i];
    const parsed = parseFen(cur);
    const m = parseUci(uci);
    if (!m || !parsed.grid[m.from.r][m.from.c]) break;
    out.push(moveToZh(parsed.grid, m));
    const applied = applyUciToFen(cur, uci);
    if (!applied) break;
    cur = applied.fen;
  }
  return out;
}

export function pvToIccsList(fen: string, pv: string[], maxLen = 10): string[] {
  let cur = fen;
  const out: string[] = [];
  for (let i = 0; i < Math.min(pv.length, maxLen); i++) {
    const uci = pv[i];
    const parsed = parseFen(cur);
    const m = parseUci(uci);
    if (!m || !parsed.grid[m.from.r][m.from.c]) break;
    out.push(moveToIccs(parsed.grid, m));
    const applied = applyUciToFen(cur, uci);
    if (!applied) break;
    cur = applied.fen;
  }
  return out;
}

const ZH_DIGIT_MAP: Record<string, number> = {
  '一': 1, '二': 2, '三': 3, '四': 4, '五': 5, '六': 6, '七': 7, '八': 8, '九': 9,
  '1': 1, '2': 2, '3': 3, '4': 4, '5': 5, '6': 6, '7': 7, '8': 8, '9': 9,
  '１': 1, '２': 2, '３': 3, '４': 4, '５': 5, '６': 6, '７': 7, '８': 8, '９': 9,
};

const ZH_PIECE_MAP: Record<string, PieceType> = {
  '帅': 'k', '帥': 'k', '将': 'k', '將': 'k',
  '仕': 'a', '士': 'a',
  '相': 'b', '象': 'b',
  '马': 'n', '馬': 'n', '傌': 'n',
  '车': 'r', '車': 'r', '俥': 'r',
  '炮': 'c', '砲': 'c', '包': 'c',
  '兵': 'p', '卒': 'p',
};

/** Parse a single Chinese move string (e.g. '炮八平五', '马2进3', '前车进一') into UCI */
export function parseZhMove(fen: string, token: string): string | null {
  const clean = token.trim().replace(/[().,;，。；!?！？]/g, '');
  if (/^[a-i][0-9][a-i][0-9]$/i.test(clean)) {
    return isLegalMoveUci(fen, clean.toLowerCase()) ? clean.toLowerCase() : null;
  }
  const parsed = parseFen(fen);
  const legal = generateLegalMoves(parsed.grid, parsed.side);

  // Exact match against generated Chinese/ICCS notation
  const norm = (s: string) =>
    s
      .replace(/帥/g, '帅')
      .replace(/將/g, '将')
      .replace(/馬/g, '马')
      .replace(/傌/g, '马')
      .replace(/車/g, '车')
      .replace(/俥/g, '车')
      .replace(/砲|包/g, '炮')
      .replace(/[１-９]/g, (d) => String(d.charCodeAt(0) - 0xff10));

  const target = norm(clean);
  for (const m of legal) {
    if (norm(moveToZh(parsed.grid, m)) === target) {
      return uciFromMove(m.from, m.to);
    }
    if (moveToIccs(parsed.grid, m).toLowerCase() === clean.toLowerCase()) {
      return uciFromMove(m.from, m.to);
    }
  }

  // Fuzzy match supporting both Arabic/Chinese numerals on either side
  if (clean.length === 4) {
    const ch0 = clean[0];
    const ch1 = clean[1];
    const ch2 = clean[2];
    const ch3 = clean[3];
    const num1 = ZH_DIGIT_MAP[ch1];
    const num3 = ZH_DIGIT_MAP[ch3];
    const pType = ZH_PIECE_MAP[ch0];
    if (pType && num1 && num3 && '平进退進'.includes(ch2)) {
      const action = ch2 === '進' ? '进' : ch2;
      const fileNum = (c: number) => (parsed.side === 'w' ? 9 - c : c + 1);
      for (const m of legal) {
        const p = parsed.grid[m.from.r][m.from.c];
        if (!p || p.type !== pType || fileNum(m.from.c) !== num1) continue;
        if (action === '平' && m.from.r === m.to.r && fileNum(m.to.c) === num3) {
          return uciFromMove(m.from, m.to);
        }
        if (action === '进' || action === '退') {
          const isFwd = parsed.side === 'w' ? m.to.r < m.from.r : m.to.r > m.from.r;
          if ((action === '进') !== isFwd) continue;
          const dist = Math.abs(m.to.r - m.from.r);
          if (pType === 'n' || pType === 'b' || pType === 'a') {
            if (fileNum(m.to.c) === num3) return uciFromMove(m.from, m.to);
          } else if (dist === num3) {
            return uciFromMove(m.from, m.to);
          }
        }
      }
    }
  }
  return null;
}

export function getGameStatus(grid: BoardGrid, side: Side): {
  status: 'playing' | 'check' | 'checkmate' | 'stalemate';
  winner?: Side;
} {
  const legal = generateLegalMoves(grid, side);
  const inCheck = isInCheck(grid, side);
  if (legal.length === 0) {
    return inCheck
      ? { status: 'checkmate', winner: oppSide(side) }
      : { status: 'stalemate', winner: oppSide(side) }; // In Xiangqi stalemate = loss!
  }
  return inCheck ? { status: 'check' } : { status: 'playing' };
}

export function validateSetupGrid(grid: BoardGrid, side: Side): { ok: boolean; error?: string } {
  const wk = findKing(grid, 'w');
  const bk = findKing(grid, 'b');
  if (!wk) return { ok: false, error: '棋盘上缺少红方【帅】' };
  if (!bk) return { ok: false, error: '棋盘上缺少黑方【将】' };
  if (!inPalace(wk.r, wk.c, 'w')) return { ok: false, error: '红方【帅】必须在九宫内' };
  if (!inPalace(bk.r, bk.c, 'b')) return { ok: false, error: '黑方【将】必须在九宫内' };
  if (kingsFacing(grid)) return { ok: false, error: '红黑双方将帅不能照面' };
  if (isInCheck(grid, oppSide(side))) return { ok: false, error: '非走棋方不能处于被将军状态' };
  return { ok: true };
}

export function swapSidesGrid(grid: BoardGrid): BoardGrid {
  const next = emptyGrid();
  for (let r = 0; r < 10; r++) {
    for (let c = 0; c < 9; c++) {
      const p = grid[r][c];
      if (p) {
        next[9 - r][c] = { side: oppSide(p.side), type: p.type };
      }
    }
  }
  return next;
}

export function mirrorGrid(grid: BoardGrid): BoardGrid {
  return grid.map((row) => [...row].reverse().map((p) => (p ? { ...p } : null)));
}

export function rotateGrid(grid: BoardGrid): BoardGrid {
  const next = emptyGrid();
  for (let r = 0; r < 10; r++) {
    for (let c = 0; c < 9; c++) {
      const p = grid[r][c];
      if (p) next[9 - r][8 - c] = { ...p };
    }
  }
  return next;
}

/** Convert centipawn score (Red perspective) to Red win/score probability 0..100 */
export function cpToScoreRate(cp: number, scoreType: 'cp' | 'mate' = 'cp'): number {
  if (scoreType === 'mate') {
    return cp > 0 ? 100 : 0;
  }
  return 100 / (1 + Math.exp(-cp / 350));
}

export function cpToWdl(cp: number, scoreType: 'cp' | 'mate' = 'cp'): [number, number, number] {
  if (scoreType === 'mate') {
    return cp > 0 ? [1000, 0, 0] : [0, 0, 1000];
  }
  // Smooth W/D/L model calibrated for Xiangqi
  const scoreRate = cpToScoreRate(cp, 'cp') / 100;
  const closeness = Math.exp(-(cp * cp) / (2 * 380 * 380));
  const draw = Math.round(closeness * 380 * (1 - Math.abs(scoreRate - 0.5)));
  const redWin = Math.max(0, Math.min(1000 - draw, Math.round(scoreRate * 1000 - draw / 2)));
  const blackWin = Math.max(0, 1000 - redWin - draw);
  return [redWin, draw, blackWin];
}

export function formatScoreZh(score: number, scoreType: 'cp' | 'mate', lang = 'zh-CN'): string {
  if (scoreType === 'mate') {
    const plies = Math.abs(score);
    if (lang === 'en') {
      return score > 0 ? `Red M${plies}` : `Black M${plies}`;
    }
    return score > 0 ? `红杀 ${plies}` : `黑杀 ${plies}`;
  }
  if (lang === 'en') {
    if (score > 0) return `Red +${score}`;
    if (score < 0) return `Black ${Math.abs(score)}`;
    return 'Even 0';
  }
  if (score > 0) return `红分 ${score}`;
  if (score < 0) return `黑分 ${Math.abs(score)}`;
  return '均势 0';
}

export function getThreatSquares(grid: BoardGrid, side: Side): Pos[] {
  // Returns opponent pieces currently attacked by side and undefended (or higher value)
  const threatened: Pos[] = [];
  const enemy = oppSide(side);
  for (let r = 0; r < 10; r++) {
    for (let c = 0; c < 9; c++) {
      const p = grid[r][c];
      if (!p || p.side !== enemy) continue;
      if (isAttacked(grid, r, c, side)) {
        const defended = isAttacked(grid, r, c, enemy);
        if (!defended || p.type === 'k' || p.type === 'r') {
          threatened.push({ r, c });
        }
      }
    }
  }
  return threatened;
}
