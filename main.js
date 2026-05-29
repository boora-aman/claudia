const { app, BrowserWindow, ipcMain, dialog, shell, Menu } = require('electron');
const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');
const os = require('os');
const { randomUUID } = require('crypto');

const CLAUDE_BIN = process.env.CLAUDE_BIN || 'claude';
const STATE_DIR = path.join(os.homedir(), '.config', 'claudia');
const SESSIONS_FILE = path.join(STATE_DIR, 'sessions.json');

let mainWindow = null;
const activeProcs = new Map();

function ensureStateDir() {
  if (!fs.existsSync(STATE_DIR)) fs.mkdirSync(STATE_DIR, { recursive: true });
  if (!fs.existsSync(SESSIONS_FILE)) fs.writeFileSync(SESSIONS_FILE, '[]');
}

function loadSessions() {
  try {
    return JSON.parse(fs.readFileSync(SESSIONS_FILE, 'utf8'));
  } catch {
    return [];
  }
}

function saveSessions(sessions) {
  fs.writeFileSync(SESSIONS_FILE, JSON.stringify(sessions, null, 2));
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1100,
    height: 760,
    minWidth: 720,
    minHeight: 480,
    title: 'Claudia',
    backgroundColor: '#1a1a1a',
    icon: path.join(__dirname, 'assets', 'icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  mainWindow.loadFile(path.join(__dirname, 'renderer', 'index.html'));

  mainWindow.webContents.on('new-window', (e, url) => {
    e.preventDefault();
    shell.openExternal(url);
  });
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: 'deny' };
  });

  const template = [
    {
      label: 'File',
      submenu: [
        { label: 'New Chat', accelerator: 'CmdOrCtrl+N', click: () => mainWindow.webContents.send('action:new-chat') },
        { type: 'separator' },
        { role: 'quit' },
      ],
    },
    { role: 'editMenu' },
    {
      label: 'View',
      submenu: [
        { role: 'reload' },
        { role: 'toggleDevTools' },
        { type: 'separator' },
        { role: 'resetZoom' },
        { role: 'zoomIn' },
        { role: 'zoomOut' },
        { type: 'separator' },
        { role: 'togglefullscreen' },
      ],
    },
    {
      label: 'Help',
      submenu: [
        {
          label: 'Open Claude Code docs',
          click: () => shell.openExternal('https://docs.claude.com/en/docs/claude-code/overview'),
        },
        {
          label: 'About',
          click: () => {
            dialog.showMessageBox(mainWindow, {
              type: 'info',
              title: 'About Claudia',
              message: 'Claudia',
              detail: `An open-source Linux desktop client for Claude Code.\n\nVersion: ${app.getVersion()}\nAuthor: Aman Boora\nCLI: ${CLAUDE_BIN}\nState: ${STATE_DIR}\n\nClaudia is an independent project and is not affiliated with Anthropic.`,
            });
          },
        },
      ],
    },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

app.whenReady().then(() => {
  ensureStateDir();
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  for (const proc of activeProcs.values()) {
    try { proc.kill('SIGTERM'); } catch {}
  }
  activeProcs.clear();
  if (process.platform !== 'darwin') app.quit();
});

ipcMain.handle('sessions:list', () => loadSessions());

ipcMain.handle('sessions:save', (_e, sessions) => {
  saveSessions(sessions);
  return true;
});

ipcMain.handle('claude:check', async () => {
  return new Promise((resolve) => {
    const p = spawn(CLAUDE_BIN, ['--version'], { stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '';
    let err = '';
    p.stdout.on('data', (d) => (out += d.toString()));
    p.stderr.on('data', (d) => (err += d.toString()));
    p.on('error', (e) => resolve({ ok: false, error: e.message }));
    p.on('close', (code) => {
      if (code === 0) resolve({ ok: true, version: out.trim() });
      else resolve({ ok: false, error: err.trim() || `exit ${code}` });
    });
  });
});

ipcMain.handle('chat:send', async (e, payload) => {
  const { requestId, message, sessionId, cwd } = payload;
  const args = ['-p', '--output-format', 'stream-json', '--verbose'];
  if (sessionId) args.push('--resume', sessionId);
  args.push(message);

  const proc = spawn(CLAUDE_BIN, args, {
    cwd: cwd && fs.existsSync(cwd) ? cwd : os.homedir(),
    env: { ...process.env },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  activeProcs.set(requestId, proc);

  let stdoutBuffer = '';
  let stderrBuffer = '';
  let receivedSessionId = null;

  proc.stdout.on('data', (chunk) => {
    stdoutBuffer += chunk.toString();
    let idx;
    while ((idx = stdoutBuffer.indexOf('\n')) !== -1) {
      const line = stdoutBuffer.slice(0, idx).trim();
      stdoutBuffer = stdoutBuffer.slice(idx + 1);
      if (!line) continue;
      try {
        const evt = JSON.parse(line);
        if (evt.type === 'system' && evt.subtype === 'init' && evt.session_id) {
          receivedSessionId = evt.session_id;
        }
        e.sender.send('chat:event', { requestId, event: evt });
      } catch (err) {
        e.sender.send('chat:event', {
          requestId,
          event: { type: 'parse_error', raw: line, error: err.message },
        });
      }
    }
  });

  proc.stderr.on('data', (chunk) => {
    stderrBuffer += chunk.toString();
  });

  return new Promise((resolve) => {
    proc.on('error', (err) => {
      activeProcs.delete(requestId);
      e.sender.send('chat:event', {
        requestId,
        event: { type: 'spawn_error', error: err.message },
      });
      resolve({ ok: false, error: err.message, sessionId: receivedSessionId });
    });
    proc.on('close', (code) => {
      activeProcs.delete(requestId);
      e.sender.send('chat:event', {
        requestId,
        event: { type: 'done', exitCode: code, stderr: stderrBuffer },
      });
      resolve({ ok: code === 0, exitCode: code, stderr: stderrBuffer, sessionId: receivedSessionId });
    });
  });
});

ipcMain.handle('chat:cancel', (_e, requestId) => {
  const proc = activeProcs.get(requestId);
  if (proc) {
    try { proc.kill('SIGTERM'); } catch {}
    activeProcs.delete(requestId);
    return true;
  }
  return false;
});

ipcMain.handle('dialog:pickDir', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    title: 'Choose working directory for chat',
    properties: ['openDirectory'],
    defaultPath: os.homedir(),
  });
  if (result.canceled || !result.filePaths[0]) return null;
  return result.filePaths[0];
});

ipcMain.handle('app:newSessionId', () => randomUUID());
ipcMain.handle('app:homedir', () => os.homedir());
