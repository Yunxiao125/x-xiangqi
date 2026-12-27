import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_DIST_DIR = path.join(__dirname, 'dist');
const DEFAULT_ENGINE_DIR = path.join(__dirname, 'engine', 'desktop');
const DEFAULT_JIEQI_DIR = path.join(__dirname, 'engine', 'jieqi');
const DEFAULT_PORT = Number(process.env.PORT || 4173);

function resolvePikafishBinary(engineDir) {
  const candidates =
    process.platform === 'win32'
      ? ['Pikafish-Windows-x86-64-universal.exe']
      : process.platform === 'darwin'
      ? ['Pikafish-MacOS-universal']
      : ['Pikafish-Linux-x86-64-universal'];
  for (const name of candidates) {
    const full = path.join(engineDir, name);
    if (fs.existsSync(full)) return full;
  }
  return null;
}

function resolveJieqiBinary(jieqiDir) {
  const candidates =
    process.platform === 'win32'
      ? ['abjchess-windows-x86-64.exe']
      : process.platform === 'darwin'
      ? ['abjchess-macos']
      : ['abjchess-linux-x86-64'];
  for (const name of candidates) {
    const full = path.join(jieqiDir, name);
    if (fs.existsSync(full)) return full;
  }
  return null;
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.wasm': 'application/wasm',
  '.nnue': 'application/octet-stream',
  '.ttf': 'font/ttf',
  '.woff2': 'font/woff2',
};

// Zero-dependency RFC 6455 WebSocket helper (no npm install required!)
function encodeWsFrame(data, opcode = 0x01) {
  const payload = Buffer.isBuffer(data) ? data : Buffer.from(String(data), 'utf8');
  const len = payload.length;
  let header;
  if (len < 126) {
    header = Buffer.alloc(2);
    header[0] = 0x80 | opcode;
    header[1] = len;
  } else if (len < 65536) {
    header = Buffer.alloc(4);
    header[0] = 0x80 | opcode;
    header[1] = 126;
    header.writeUInt16BE(len, 2);
  } else {
    header = Buffer.alloc(10);
    header[0] = 0x80 | opcode;
    header[1] = 127;
    header.writeBigUInt64BE(BigInt(len), 2);
  }
  return Buffer.concat([header, payload]);
}

function attachWebSocket(socket, onMessage, onClose) {
  let recv = Buffer.alloc(0);
  let closed = false;
  let fragChunks = [];

  const safeSocketWrite = (data, cb) => {
    if (closed || !socket || socket.destroyed || !socket.writable) return false;
    try {
      socket.write(data, (err) => {
        if (err) close();
        else cb?.();
      });
      return true;
    } catch {
      close();
      return false;
    }
  };

  const sendText = (text) => {
    safeSocketWrite(encodeWsFrame(text, 0x01));
  };

  const close = () => {
    if (closed) return;
    closed = true;
    try {
      if (socket && !socket.destroyed && socket.writable) {
        socket.end(encodeWsFrame(Buffer.alloc(0), 0x08), () => {});
      }
    } catch { /* ignore */ }
    onClose?.();
  };

  socket.on('data', (chunk) => {
    recv = Buffer.concat([recv, chunk]);
    while (recv.length >= 2) {
      const b0 = recv[0];
      const b1 = recv[1];
      const fin = (b0 & 0x80) !== 0;
      const opcode = b0 & 0x0f;
      const masked = (b1 & 0x80) !== 0;
      let payloadLen = b1 & 0x7f;
      let offset = 2;

      if (payloadLen === 126) {
        if (recv.length < 4) return;
        payloadLen = recv.readUInt16BE(2);
        offset = 4;
      } else if (payloadLen === 127) {
        if (recv.length < 10) return;
        payloadLen = Number(recv.readBigUInt64BE(2));
        offset = 10;
      }

      const maskLen = masked ? 4 : 0;
      if (recv.length < offset + maskLen + payloadLen) return;

      let payload = recv.subarray(offset + maskLen, offset + maskLen + payloadLen);
      if (masked) {
        const mask = recv.subarray(offset, offset + 4);
        const unmasked = Buffer.allocUnsafe(payloadLen);
        for (let i = 0; i < payloadLen; i++) {
          unmasked[i] = payload[i] ^ mask[i & 3];
        }
        payload = unmasked;
      }
      recv = recv.subarray(offset + maskLen + payloadLen);

      if (opcode === 0x08) {
        close();
        return;
      }
      if (opcode === 0x09) {
        safeSocketWrite(encodeWsFrame(payload, 0x0a));
        continue;
      }
      if (opcode === 0x0a) continue;

      if (opcode === 0x01 || opcode === 0x02 || opcode === 0x00) {
        fragChunks.push(payload);
        if (fin) {
          const full = Buffer.concat(fragChunks);
          fragChunks = [];
          try {
            onMessage?.(full.toString('utf8'));
          } catch { /* ignore */ }
        }
      }
    }
  });

  socket.on('close', close);
  socket.on('error', close);
  socket.on('end', close);

  return { sendText, close };
}

function safeWriteStdin(proc, text, endAfter = false) {
  if (!proc || proc.exitCode !== null || proc.killed) return false;
  const stdin = proc.stdin;
  if (!stdin || stdin.destroyed || !stdin.writable) return false;
  try {
    stdin.write(text, () => {
      if (endAfter && !stdin.destroyed) {
        try { stdin.end(); } catch { /* ignore */ }
      }
    });
    return true;
  } catch {
    return false;
  }
}

function pipeFileSafe(filePath, res) {
  const stream = fs.createReadStream(filePath);
  stream.on('error', () => {
    if (!res.headersSent) {
      try { res.writeHead(404); res.end('Not found'); } catch { /* ignore */ }
    } else {
      try { res.destroy(); } catch { /* ignore */ }
    }
  });
  res.on('error', () => {
    try { stream.destroy(); } catch { /* ignore */ }
  });
  stream.pipe(res);
}

export function startServer({
  port = DEFAULT_PORT,
  host = '0.0.0.0',
  distDir = DEFAULT_DIST_DIR,
  engineDir = DEFAULT_ENGINE_DIR,
  jieqiDir = DEFAULT_JIEQI_DIR,
  silent = false,
} = {}) {
  const activeProcs = new Set();

  const server = http.createServer((req, res) => {
    // Enable cross-origin isolation for SharedArrayBuffer / Pikafish WASM pthreads
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
    res.setHeader('Cross-Origin-Embedder-Policy', 'require-corp');
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');

    const reqPath = decodeURIComponent((req.url || '/').split('?')[0]);

    if (reqPath === '/api/health') {
      const bin = resolvePikafishBinary(engineDir);
      const jBin = resolveJieqiBinary(jieqiDir);
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(
        JSON.stringify({
          ok: true,
          app: 'x象棋',
          nativeEngine: Boolean(bin),
          binary: bin ? path.basename(bin) : null,
          nnue: fs.existsSync(path.join(engineDir, 'pikafish.nnue')),
          jieqiEngine: Boolean(jBin),
          jieqiBinary: jBin ? path.basename(jBin) : null,
          jieqiNnue: fs.existsSync(path.join(jieqiDir, 'abjchess-20261215.nnue')),
        })
      );
      return;
    }

    // Deduplicate pikafish.nnue: serve from engine/desktop if omitted from dist/
    if (reqPath === '/engine/pikafish/pikafish.nnue') {
      const distNnue = path.join(distDir, reqPath);
      const sharedNnue = path.join(engineDir, 'pikafish.nnue');
      const target = fs.existsSync(distNnue) ? distNnue : sharedNnue;
      if (fs.existsSync(target)) {
        res.writeHead(200, { 'Content-Type': 'application/octet-stream' });
        pipeFileSafe(target, res);
        return;
      }
    }

    let filePath = path.join(distDir, reqPath === '/' ? 'index.html' : reqPath);
    if (!filePath.startsWith(distDir)) {
      res.writeHead(403);
      res.end('Forbidden');
      return;
    }
    if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
      filePath = path.join(distDir, 'index.html');
    }
    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
    pipeFileSafe(filePath, res);
  });

  function spawnEngineBridge(socket, bin, cwd, label) {
    let proc = null;
    let killTimer = null;

    const cleanupProc = (sendQuit) => {
      if (!proc) return;
      const p = proc;
      proc = null;
      activeProcs.delete(p);
      if (killTimer) {
        clearTimeout(killTimer);
        killTimer = null;
      }
      if (sendQuit && p.exitCode === null && !p.killed) {
        safeWriteStdin(p, 'quit\n', true);
        killTimer = setTimeout(() => {
          killTimer = null;
          try {
            if (p.exitCode === null && !p.killed) p.kill('SIGKILL');
          } catch { /* ignore */ }
        }, 300);
        killTimer.unref?.();
      } else {
        try { p.stdin?.end(); } catch { /* ignore */ }
        try {
          if (p.exitCode === null && !p.killed) p.kill('SIGKILL');
        } catch { /* ignore */ }
      }
    };

    const ws = attachWebSocket(
      socket,
      (msg) => {
        if (proc) {
          safeWriteStdin(proc, msg.endsWith('\n') ? msg : msg + '\n');
        }
      },
      () => {
        cleanupProc(true);
      }
    );

    if (!bin) {
      ws.sendText(`info string Native ${label} binary not found on server.\n`);
      ws.close();
      return;
    }

    try {
      proc = spawn(bin, [], { cwd, stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true });
      activeProcs.add(proc);
    } catch (err) {
      ws.sendText(`info string Failed to spawn ${label}: ${err.message}\n`);
      ws.close();
      return;
    }

    // Crucial: attach error handlers on all child streams so EPIPE never crashes main process
    proc.stdin?.on('error', () => {});
    proc.stdout?.on('error', () => {});
    proc.stderr?.on('error', () => {});

    proc.on('error', (err) => {
      ws.sendText(`info string ${label} process error: ${err.message}\n`);
      cleanupProc(false);
      ws.close();
    });

    let buffer = '';
    proc.stdout.on('data', (chunk) => {
      buffer += chunk.toString('utf8');
      const lines = buffer.split(/\r?\n/);
      buffer = lines.pop() || '';
      for (const line of lines) {
        if (line) ws.sendText(line + '\n');
      }
    });

    proc.stderr.on('data', (chunk) => {
      const msg = chunk.toString('utf8').trim();
      if (msg) ws.sendText(`info string ${msg}\n`);
    });

    proc.on('exit', () => {
      if (proc) activeProcs.delete(proc);
      proc = null;
      if (killTimer) {
        clearTimeout(killTimer);
        killTimer = null;
      }
      ws.close();
    });
  }

  server.on('upgrade', (req, socket) => {
    socket.on('error', () => {
      try { socket.destroy(); } catch { /* ignore */ }
    });

    const reqPath = (req.url || '').split('?')[0];
    if (reqPath !== '/ws/uci' && reqPath !== '/ws/jieqi-uci') {
      try { socket.destroy(); } catch { /* ignore */ }
      return;
    }

    const key = req.headers['sec-websocket-key'];
    if (!key) {
      try { socket.destroy(); } catch { /* ignore */ }
      return;
    }

    const accept = crypto
      .createHash('sha1')
      .update(`${key}258EAFA5-E914-47DA-95CA-C5AB0DC85B11`)
      .digest('base64');

    try {
      if (socket.destroyed || !socket.writable) return;
      socket.write(
        [
          'HTTP/1.1 101 Switching Protocols',
          'Upgrade: websocket',
          'Connection: Upgrade',
          `Sec-WebSocket-Accept: ${accept}`,
          '\r\n',
        ].join('\r\n'),
        () => {}
      );
    } catch {
      try { socket.destroy(); } catch { /* ignore */ }
      return;
    }

    if (reqPath === '/ws/jieqi-uci') {
      spawnEngineBridge(socket, resolveJieqiBinary(jieqiDir), jieqiDir, 'AB-JChess 2.1');
    } else {
      spawnEngineBridge(socket, resolvePikafishBinary(engineDir), engineDir, 'Pikafish');
    }
  });

  const stopAll = () => {
    for (const p of activeProcs) {
      safeWriteStdin(p, 'quit\n', true);
      try {
        if (p.exitCode === null && !p.killed) p.kill('SIGKILL');
      } catch { /* ignore */ }
    }
    activeProcs.clear();
    try { server.close(); } catch { /* ignore */ }
  };

  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, host, () => {
      const addr = server.address();
      const actualPort = typeof addr === 'object' && addr ? addr.port : port;
      if (!silent) {
        const bin = resolvePikafishBinary(engineDir);
        const jBin = resolveJieqiBinary(jieqiDir);
        console.log(`\n  x象棋 本地服务已启动: http://localhost:${actualPort}/`);
        console.log(`  象棋引擎 (/ws/uci):       ${bin ? path.basename(bin) : '未找到（使用浏览器 WASM / JS）'}`);
        console.log(`  揭棋引擎 (/ws/jieqi-uci): ${jBin ? path.basename(jBin) + ' (AB-JChess 2.1 NNUE)' : '未找到（使用内置 JS）'}`);
        console.log('  （无需 npm install，关闭此窗口即可停止服务）\n');
      }
      resolve({ server, port: actualPort, stopAll });
    });
  });
}

// Auto-start when executed directly via `node server.mjs`
const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  startServer().catch((err) => {
    console.error('Failed to start x象棋 server:', err);
    process.exit(1);
  });
}
