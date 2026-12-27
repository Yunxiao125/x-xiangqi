package com.xxiangqi.app;

import android.content.res.AssetManager;
import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.*;
import java.util.concurrent.CopyOnWriteArraySet;

/**
 * Lightweight zero-dependency loopback HTTP + RFC 6455 WebSocket server for x象棋 Android.
 * Serves dist/ assets with COOP/COEP headers and bridges /ws/uci to native ARM64 Pikafish.
 */
public class LocalServer {
    private static final String WS_GUID = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11";
    private final AssetManager assets;
    private final File engineDir;
    private final File pikafishBin;
    private ServerSocket serverSocket;
    private int port;
    private volatile boolean running;
    private final Set<Process> activeProcs = new CopyOnWriteArraySet<>();
    private final Set<Socket> activeSockets = new CopyOnWriteArraySet<>();

    public LocalServer(AssetManager assets, File engineDir, File pikafishBin) {
        this.assets = assets;
        this.engineDir = engineDir;
        this.pikafishBin = pikafishBin;
    }

    public int start() throws IOException {
        serverSocket = new ServerSocket();
        serverSocket.bind(new InetSocketAddress(InetAddress.getByName("127.0.0.1"), 0));
        port = serverSocket.getLocalPort();
        running = true;

        Thread acceptThread = new Thread(() -> {
            while (running) {
                try {
                    Socket sock = serverSocket.accept();
                    sock.setTcpNoDelay(true);
                    activeSockets.add(sock);
                    Thread t = new Thread(() -> handleClient(sock), "xxq-conn");
                    t.setDaemon(true);
                    t.start();
                } catch (IOException e) {
                    if (!running) break;
                }
            }
        }, "xxq-server");
        acceptThread.setDaemon(true);
        acceptThread.start();
        return port;
    }

    public int getPort() {
        return port;
    }

    public void stopAll() {
        running = false;
        for (Process p : activeProcs) {
            safeWriteProc(p, "quit\n");
            try { p.destroyForcibly(); } catch (Throwable ignored) {}
        }
        activeProcs.clear();
        for (Socket s : activeSockets) {
            try { s.close(); } catch (Throwable ignored) {}
        }
        activeSockets.clear();
        if (serverSocket != null) {
            try { serverSocket.close(); } catch (Throwable ignored) {}
        }
    }

    private void handleClient(Socket sock) {
        try {
            InputStream in = new BufferedInputStream(sock.getInputStream());
            OutputStream out = sock.getOutputStream();

            String reqLine = readLineAscii(in);
            if (reqLine == null || reqLine.isEmpty()) return;
            String[] parts = reqLine.split(" ");
            if (parts.length < 2) return;
            String rawTarget = parts[1];

            Map<String, String> headers = new HashMap<>();
            String line;
            while ((line = readLineAscii(in)) != null && !line.isEmpty()) {
                int colon = line.indexOf(':');
                if (colon > 0) {
                    headers.put(
                        line.substring(0, colon).trim().toLowerCase(Locale.US),
                        line.substring(colon + 1).trim()
                    );
                }
            }

            int qIdx = rawTarget.indexOf('?');
            String path = qIdx >= 0 ? rawTarget.substring(0, qIdx) : rawTarget;
            try { path = URLDecoder.decode(path, "UTF-8"); } catch (Exception ignored) {}

            String upgrade = headers.get("upgrade");
            if (upgrade != null && upgrade.equalsIgnoreCase("websocket") && path.equals("/ws/uci")) {
                handleWebSocketUci(sock, in, out, headers.get("sec-websocket-key"));
                return;
            }

            if (path.equals("/api/health")) {
                boolean hasBin = pikafishBin != null && pikafishBin.exists();
                boolean hasNnue = new File(engineDir, "pikafish.nnue").exists();
                String json = "{\"ok\":true,\"app\":\"x象棋\",\"platform\":\"android\","
                    + "\"nativeEngine\":" + (hasBin && hasNnue) + ","
                    + "\"binary\":" + (hasBin ? "\"Pikafish-Android-arm64-universal\"" : "null") + ","
                    + "\"nnue\":" + hasNnue + ","
                    + "\"jieqiEngine\":false,\"jieqiBinary\":null,\"jieqiNnue\":false}";
                byte[] body = json.getBytes(StandardCharsets.UTF_8);
                writeHttpResponse(out, 200, "OK", "application/json; charset=utf-8", body);
                return;
            }

            if (path.equals("/engine/pikafish/pikafish.nnue")) {
                File nnue = new File(engineDir, "pikafish.nnue");
                if (nnue.exists()) {
                    writeHttpFile(out, nnue, "application/octet-stream");
                    return;
                }
            }

            if (path.equals("/") || path.isEmpty()) path = "/index.html";
            if (path.contains("..")) {
                writeHttpResponse(out, 403, "Forbidden", "text/plain", "Forbidden".getBytes(StandardCharsets.UTF_8));
                return;
            }

            String assetPath = "public" + path;
            if (!assetExists(assetPath)) {
                // SPA fallback only for extension-less routes
                String last = path.substring(path.lastIndexOf('/') + 1);
                if (!last.contains(".")) {
                    assetPath = "public/index.html";
                } else {
                    writeHttpResponse(out, 404, "Not Found", "text/plain", "Not Found".getBytes(StandardCharsets.UTF_8));
                    return;
                }
            }

            String mime = guessMime(assetPath);
            try (InputStream ais = assets.open(assetPath)) {
                ByteArrayOutputStream buf = new ByteArrayOutputStream();
                byte[] tmp = new byte[16384];
                int n;
                while ((n = ais.read(tmp)) != -1) {
                    buf.write(tmp, 0, n);
                }
                writeHttpResponse(out, 200, "OK", mime, buf.toByteArray());
            }
        } catch (Throwable ignored) {
            // Client closed early or pipe broke; never crash the app
        } finally {
            activeSockets.remove(sock);
            try { sock.close(); } catch (Throwable ignored) {}
        }
    }

    private boolean assetExists(String path) {
        try (InputStream ignored = assets.open(path)) {
            return true;
        } catch (IOException e) {
            return false;
        }
    }

    private void writeHttpResponse(OutputStream out, int code, String status, String mime, byte[] body) throws IOException {
        StringBuilder sb = new StringBuilder();
        sb.append("HTTP/1.1 ").append(code).append(' ').append(status).append("\r\n");
        sb.append("Content-Type: ").append(mime).append("\r\n");
        sb.append("Content-Length: ").append(body.length).append("\r\n");
        sb.append("Cross-Origin-Opener-Policy: same-origin\r\n");
        sb.append("Cross-Origin-Embedder-Policy: require-corp\r\n");
        sb.append("Cross-Origin-Resource-Policy: cross-origin\r\n");
        sb.append("Cache-Control: no-cache\r\n");
        sb.append("Connection: close\r\n\r\n");
        out.write(sb.toString().getBytes(StandardCharsets.US_ASCII));
        out.write(body);
        out.flush();
    }

    private void writeHttpFile(OutputStream out, File file, String mime) throws IOException {
        StringBuilder sb = new StringBuilder();
        sb.append("HTTP/1.1 200 OK\r\n");
        sb.append("Content-Type: ").append(mime).append("\r\n");
        sb.append("Content-Length: ").append(file.length()).append("\r\n");
        sb.append("Cross-Origin-Opener-Policy: same-origin\r\n");
        sb.append("Cross-Origin-Embedder-Policy: require-corp\r\n");
        sb.append("Cross-Origin-Resource-Policy: cross-origin\r\n");
        sb.append("Connection: close\r\n\r\n");
        out.write(sb.toString().getBytes(StandardCharsets.US_ASCII));
        try (FileInputStream fis = new FileInputStream(file)) {
            byte[] buf = new byte[65536];
            int n;
            while ((n = fis.read(buf)) != -1) {
                out.write(buf, 0, n);
            }
        }
        out.flush();
    }

    private void handleWebSocketUci(Socket sock, InputStream in, OutputStream out, String wsKey) throws Exception {
        if (wsKey == null || wsKey.isEmpty()) return;
        MessageDigest sha1 = MessageDigest.getInstance("SHA-1");
        byte[] digest = sha1.digest((wsKey + WS_GUID).getBytes(StandardCharsets.US_ASCII));
        String accept = android.util.Base64.encodeToString(digest, android.util.Base64.NO_WRAP);

        String resp = "HTTP/1.1 101 Switching Protocols\r\n"
            + "Upgrade: websocket\r\n"
            + "Connection: Upgrade\r\n"
            + "Sec-WebSocket-Accept: " + accept + "\r\n\r\n";
        out.write(resp.getBytes(StandardCharsets.US_ASCII));
        out.flush();

        final Object writeLock = new Object();
        File nnueFile = new File(engineDir, "pikafish.nnue");
        // Wait briefly if background copy of pikafish.nnue is still finishing on very first launch
        for (int i = 0; i < 40 && !nnueFile.exists(); i++) {
            try { Thread.sleep(100); } catch (InterruptedException ignored) { break; }
        }

        if (pikafishBin == null || !pikafishBin.exists() || !nnueFile.exists()) {
            sendWsText(out, writeLock, "info string Native Android Pikafish unavailable\n");
            sendWsClose(out, writeLock);
            return;
        }

        ProcessBuilder pb = new ProcessBuilder(pikafishBin.getAbsolutePath());
        pb.directory(engineDir);
        pb.redirectErrorStream(true);
        final Process proc;
        try {
            proc = pb.start();
            activeProcs.add(proc);
        } catch (Throwable err) {
            sendWsText(out, writeLock, "info string Failed to spawn Pikafish: " + err.getMessage() + "\n");
            sendWsClose(out, writeLock);
            return;
        }

        Thread reader = new Thread(() -> {
            try (BufferedReader br = new BufferedReader(new InputStreamReader(proc.getInputStream(), StandardCharsets.UTF_8))) {
                String outLine;
                while ((outLine = br.readLine()) != null) {
                    if (!sendWsText(out, writeLock, outLine + "\n")) break;
                }
            } catch (Throwable ignored) {
            } finally {
                sendWsClose(out, writeLock);
                try { sock.close(); } catch (Throwable ignored) {}
            }
        }, "xxq-uci-out");
        reader.setDaemon(true);
        reader.start();

        try {
            ByteArrayOutputStream frag = new ByteArrayOutputStream();
            while (running && !sock.isClosed()) {
                int b0 = in.read();
                int b1 = in.read();
                if (b0 < 0 || b1 < 0) break;
                boolean fin = (b0 & 0x80) != 0;
                int opcode = b0 & 0x0F;
                boolean masked = (b1 & 0x80) != 0;
                long len = b1 & 0x7F;
                if (len == 126) {
                    int h = in.read(), l = in.read();
                    if (h < 0 || l < 0) break;
                    len = ((h & 0xFF) << 8) | (l & 0xFF);
                } else if (len == 127) {
                    len = 0;
                    for (int i = 0; i < 8; i++) {
                        int v = in.read();
                        if (v < 0) return;
                        len = (len << 8) | (v & 0xFF);
                    }
                }
                if (len < 0 || len > 4 * 1024 * 1024) break;

                byte[] mask = new byte[4];
                if (masked && !readFully(in, mask)) break;
                byte[] payload = new byte[(int) len];
                if (len > 0 && !readFully(in, payload)) break;
                if (masked) {
                    for (int i = 0; i < payload.length; i++) {
                        payload[i] ^= mask[i & 3];
                    }
                }

                if (opcode == 0x08) break;
                if (opcode == 0x09) {
                    sendWsFrame(out, writeLock, 0x0A, payload);
                    continue;
                }
                if (opcode == 0x0A) continue;
                if (opcode == 0x01 || opcode == 0x02 || opcode == 0x00) {
                    frag.write(payload);
                    if (fin) {
                        String msg = new String(frag.toByteArray(), StandardCharsets.UTF_8);
                        frag.reset();
                        if (!msg.endsWith("\n")) msg += "\n";
                        safeWriteProc(proc, msg);
                    }
                }
            }
        } finally {
            activeProcs.remove(proc);
            safeWriteProc(proc, "quit\n");
            try { proc.getOutputStream().close(); } catch (Throwable ignored) {}
            new Thread(() -> {
                try { Thread.sleep(250); } catch (InterruptedException ignored) {}
                try { proc.destroyForcibly(); } catch (Throwable ignored) {}
            }, "xxq-uci-kill").start();
        }
    }

    private void safeWriteProc(Process p, String text) {
        if (p == null) return;
        try {
            OutputStream pos = p.getOutputStream();
            pos.write(text.getBytes(StandardCharsets.UTF_8));
            pos.flush();
        } catch (Throwable ignored) {}
    }

    private boolean sendWsText(OutputStream out, Object lock, String text) {
        return sendWsFrame(out, lock, 0x01, text.getBytes(StandardCharsets.UTF_8));
    }

    private void sendWsClose(OutputStream out, Object lock) {
        sendWsFrame(out, lock, 0x08, new byte[0]);
    }

    private boolean sendWsFrame(OutputStream out, Object lock, int opcode, byte[] payload) {
        synchronized (lock) {
            try {
                int len = payload.length;
                if (len < 126) {
                    out.write(0x80 | opcode);
                    out.write(len);
                } else if (len < 65536) {
                    out.write(0x80 | opcode);
                    out.write(126);
                    out.write((len >> 8) & 0xFF);
                    out.write(len & 0xFF);
                } else {
                    out.write(0x80 | opcode);
                    out.write(127);
                    long l = len;
                    for (int i = 7; i >= 0; i--) {
                        out.write((int) ((l >> (8 * i)) & 0xFF));
                    }
                }
                if (len > 0) out.write(payload);
                out.flush();
                return true;
            } catch (Throwable ignored) {
                return false;
            }
        }
    }

    private boolean readFully(InputStream in, byte[] buf) throws IOException {
        int off = 0;
        while (off < buf.length) {
            int n = in.read(buf, off, buf.length - off);
            if (n < 0) return false;
            off += n;
        }
        return true;
    }

    private String readLineAscii(InputStream in) throws IOException {
        ByteArrayOutputStream buf = new ByteArrayOutputStream();
        int prev = -1, c;
        while ((c = in.read()) != -1) {
            if (c == '\n') {
                byte[] b = buf.toByteArray();
                int end = b.length;
                if (end > 0 && b[end - 1] == '\r') end--;
                return new String(b, 0, end, StandardCharsets.US_ASCII);
            }
            buf.write(c);
            prev = c;
            if (buf.size() > 16384) break;
        }
        return buf.size() == 0 && prev == -1 ? null : buf.toString("US-ASCII");
    }

    private String guessMime(String path) {
        String p = path.toLowerCase(Locale.US);
        if (p.endsWith(".html")) return "text/html; charset=utf-8";
        if (p.endsWith(".js") || p.endsWith(".mjs")) return "application/javascript; charset=utf-8";
        if (p.endsWith(".css")) return "text/css; charset=utf-8";
        if (p.endsWith(".json")) return "application/json; charset=utf-8";
        if (p.endsWith(".svg")) return "image/svg+xml";
        if (p.endsWith(".png")) return "image/png";
        if (p.endsWith(".jpg") || p.endsWith(".jpeg")) return "image/jpeg";
        if (p.endsWith(".ico")) return "image/x-icon";
        if (p.endsWith(".wasm")) return "application/wasm";
        if (p.endsWith(".nnue")) return "application/octet-stream";
        if (p.endsWith(".ttf")) return "font/ttf";
        if (p.endsWith(".woff2")) return "font/woff2";
        return "application/octet-stream";
    }
}
