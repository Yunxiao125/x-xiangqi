import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { WebSocketServer } from 'ws';

const ENGINE_DIR = path.resolve(__dirname, 'engine', 'desktop');

function resolveBin() {
  const name =
    process.platform === 'win32'
      ? 'Pikafish-Windows-x86-64-universal.exe'
      : process.platform === 'darwin'
      ? 'Pikafish-MacOS-universal'
      : 'Pikafish-Linux-x86-64-universal';
  const full = path.join(ENGINE_DIR, name);
  return fs.existsSync(full) ? full : null;
}

function pikafishBridgePlugin() {
  return {
    name: 'pikafish-uci-bridge',
    configureServer(server: import('vite').ViteDevServer) {
      server.middlewares.use((_req, res, next) => {
        res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
        res.setHeader('Cross-Origin-Embedder-Policy', 'require-corp');
        res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
        next();
      });

      const httpServer = server.httpServer;
      if (!httpServer) return;
      const wss = new WebSocketServer({ noServer: true });

      httpServer.on('upgrade', (req, socket, head) => {
        if ((req.url || '').split('?')[0] === '/ws/uci') {
          wss.handleUpgrade(req, socket, head, (ws) => {
            wss.emit('connection', ws, req);
          });
        }
      });

      wss.on('connection', (ws) => {
        const bin = resolveBin();
        if (!bin) {
          ws.close(1011, 'No native binary');
          return;
        }
        const proc = spawn(bin, [], { cwd: ENGINE_DIR, stdio: ['pipe', 'pipe', 'pipe'] });
        let buf = '';
        proc.stdout.on('data', (chunk) => {
          buf += chunk.toString('utf8');
          const lines = buf.split(/\r?\n/);
          buf = lines.pop() || '';
          for (const line of lines) {
            if (line && ws.readyState === ws.OPEN) ws.send(line + '\n');
          }
        });
        ws.on('message', (data) => {
          const cmd = data.toString('utf8');
          if (proc.stdin.writable) proc.stdin.write(cmd.endsWith('\n') ? cmd : cmd + '\n');
        });
        ws.on('close', () => {
          try { proc.stdin.write('quit\n'); } catch { /* ignore */ }
          setTimeout(() => { try { proc.kill('SIGKILL'); } catch { /* ignore */ } }, 250);
        });
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), pikafishBridgePlugin()],
  server: {
    headers: {
      'Cross-Origin-Opener-Policy': 'same-origin',
      'Cross-Origin-Embedder-Policy': 'require-corp',
    },
  },
});
