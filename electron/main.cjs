const { app, BrowserWindow, shell, dialog } = require('electron');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

let serverHandle = null;
let mainWindow = null;

// Guard against late async pipe errors when child engines or sockets close
process.on('uncaughtException', (err) => {
  const code = err && err.code;
  if (code === 'EPIPE' || code === 'ECONNRESET' || code === 'ERR_STREAM_DESTROYED') {
    return;
  }
  console.error('[x象棋] uncaughtException:', err);
  try {
    dialog.showErrorBox('x象棋 运行异常', String(err && err.stack ? err.stack : err));
  } catch { /* ignore */ }
});

// Single-instance lock: clicking shortcut focuses existing x象棋 window
const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });
}

async function createWindow() {
  const appRoot = app.getAppPath();
  const isPackaged = app.isPackaged;
  const distDir = path.join(appRoot, 'dist');
  const engineDir = isPackaged
    ? path.join(process.resourcesPath, 'engine', 'desktop')
    : path.join(appRoot, 'engine', 'desktop');
  const jieqiDir = isPackaged
    ? path.join(process.resourcesPath, 'engine', 'jieqi')
    : path.join(appRoot, 'engine', 'jieqi');

  const serverModuleUrl = pathToFileURL(path.join(appRoot, 'server.mjs')).href;
  const { startServer } = await import(serverModuleUrl);

  serverHandle = await startServer({
    port: 0, // guaranteed free port
    host: '127.0.0.1',
    distDir,
    engineDir,
    jieqiDir,
    silent: true,
  });

  const iconPath = isPackaged
    ? path.join(process.resourcesPath, 'icon.png')
    : path.join(appRoot, 'build', 'icon.png');

  mainWindow = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 1024,
    minHeight: 680,
    title: 'x象棋',
    icon: iconPath,
    backgroundColor: '#12161a',
    autoHideMenuBar: true,
    show: false,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  mainWindow.once('ready-to-show', () => {
    mainWindow?.show();
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url) && !url.startsWith(`http://127.0.0.1:${serverHandle.port}`)) {
      shell.openExternal(url);
      return { action: 'deny' };
    }
    return { action: 'allow' };
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  await mainWindow.loadURL(`http://127.0.0.1:${serverHandle.port}/`);
}

app.whenReady().then(() => {
  createWindow().catch((err) => {
    dialog.showErrorBox('x象棋 启动失败', String(err && err.stack ? err.stack : err));
    app.quit();
  });

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow().catch(() => {});
    }
  });
});

app.on('before-quit', () => {
  if (serverHandle) {
    try { serverHandle.stopAll(); } catch { /* ignore */ }
    serverHandle = null;
  }
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
