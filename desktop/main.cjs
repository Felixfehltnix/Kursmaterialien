// Swift-Tuttle als Desktop-Programm: ein Fenster ohne Browser-Leisten, das das Online-Spiel von
// game.torpedo-dc.de lädt. So ist das Programm immer auf dem Stand des Servers; ein Update der
// .exe braucht es nur, wenn sich die Hülle selbst ändert. Ist der Server nicht erreichbar, zeigt
// es eine kleine Seite mit „Erneut versuchen“.

const { app, BrowserWindow, Menu, shell, session } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const GAME_URL = process.env.SWIFT_TUTTLE_URL || 'https://game.torpedo-dc.de/';
const GAME_ORIGIN = new URL(GAME_URL).origin;
const OFFLINE_PAGE = path.join(__dirname, 'offline.html');
const OFFLINE_URL = pathToFileURL(OFFLINE_PAGE).href;

// Nur ein Fenster: ein zweiter Start holt das erste nach vorn
if (!app.requestSingleInstanceLock()) app.quit();

/** Fenstergröße und -lage merken */
const stateFile = () => path.join(app.getPath('userData'), 'fenster.json');
function loadState() {
  try {
    return JSON.parse(fs.readFileSync(stateFile(), 'utf8'));
  } catch {
    return { width: 1280, height: 800, maximized: false, fullscreen: false };
  }
}
function saveState(win) {
  try {
    const b = win.getNormalBounds();
    fs.writeFileSync(stateFile(), JSON.stringify({ ...b, maximized: win.isMaximized(), fullscreen: win.isFullScreen() }));
  } catch {
    // nicht schlimm, dann eben beim nächsten Mal die Standardgröße
  }
}

const isGame = (url) => {
  try {
    return new URL(url).origin === GAME_ORIGIN;
  } catch {
    return false;
  }
};

let win = null;

function showOffline(reason) {
  win.loadFile(OFFLINE_PAGE, { query: { url: GAME_URL, grund: String(reason || '') } });
}

function createWindow() {
  const st = loadState();
  win = new BrowserWindow({
    width: st.width || 1280,
    height: st.height || 800,
    x: st.x,
    y: st.y,
    minWidth: 960,
    minHeight: 600,
    title: 'Swift-Tuttle',
    backgroundColor: '#1d201c',
    autoHideMenuBar: true,
    show: false,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      // im Hintergrund nicht drosseln: Musik und Verbindung sollen weiterlaufen
      backgroundThrottling: false,
    },
  });
  if (st.maximized) win.maximize();
  if (st.fullscreen) win.setFullScreen(true);
  win.once('ready-to-show', () => win.show());
  win.on('close', () => saveState(win));

  // Navigation nur innerhalb des Spiels (und zur eigenen Fehlerseite); Links nach draußen im Browser
  win.webContents.on('will-navigate', (e, url) => {
    if (isGame(url) || url.split('?')[0] === OFFLINE_URL) return;
    e.preventDefault();
    if (/^https?:/.test(url)) shell.openExternal(url);
  });
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('did-fail-load', (_e, code, desc, url, isMainFrame) => {
    if (isMainFrame && isGame(url) && code !== -3) showOffline(desc);
  });
  // Tastenkürzel: F11 Vollbild, Strg+R neu laden, F12 Entwicklerwerkzeuge nur ohne Paket
  win.webContents.on('before-input-event', (e, input) => {
    if (input.type !== 'keyDown') return;
    if (input.key === 'F11') {
      win.setFullScreen(!win.isFullScreen());
      e.preventDefault();
    } else if (input.key === 'r' && input.control && !input.alt) {
      win.loadURL(GAME_URL);
      e.preventDefault();
    } else if (input.key === 'F12' && !app.isPackaged) {
      win.webContents.toggleDevTools();
      e.preventDefault();
    }
  });
  win.loadURL(GAME_URL);
}

app.on('second-instance', () => {
  if (!win) return;
  if (win.isMinimized()) win.restore();
  win.focus();
});

app.whenReady().then(() => {
  Menu.setApplicationMenu(null);
  // Das Spiel braucht keine Kamera, kein Mikrofon, keinen Standort: alles ablehnen außer Vollbild
  // und Mauszeiger-Sperre
  session.defaultSession.setPermissionRequestHandler((wc, perm, cb) => cb(isGame(wc.getURL()) && (perm === 'fullscreen' || perm === 'pointerLock')));
  createWindow();
});
app.on('window-all-closed', () => app.quit());
