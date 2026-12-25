'use strict';
const { app, BrowserWindow, Menu, Tray, screen, nativeImage, powerMonitor, systemPreferences } = require('electron');
const path = require('node:path');
const settings = require('./settings');

const MAC = process.platform === 'darwin', WIN = process.platform === 'win32';
const TEXT = {
  vi: { coat: 'Màu lông', golden: 'Vàng', black: 'Mực', spotted: 'Đốm', size: 'Cỡ', s: ['Nhỏ', 'Vừa', 'To'], sound: 'Tiếng', ball: 'Thả bóng',
    clicks: 'Phản ứng khi bấm và cuộn chuột', login: 'Mở cùng máy tính', hide: 'Cho cún đi vắng', show: 'Gọi cún về', quit: 'Thoát', name: 'Cún con trỏ', bark: 'GÂU!' },
  en: { coat: 'Coat', golden: 'Golden', black: 'Black and tan', spotted: 'Spotted', size: 'Size', s: ['Small', 'Medium', 'Large'], sound: 'Sound', ball: 'Ball',
    clicks: 'React to clicks and scrolling', login: 'Open at login', hide: 'Hide the dog', show: 'Bring the dog back', quit: 'Quit', name: 'Dog Cursor', bark: 'WOOF!' },
};

let win = null, tray = null, timer = null, display = null, hook = null, t = TEXT.en;
let cfg = null, file = '', hidden = false, asleep = false, ready = false, last = { x: NaN, y: NaN };

const send = (...a) => { if (ready && win && !win.isDestroyed()) win.webContents.send('dog', ...a); };

/* A transparent window over the display the mouse is on. Every click passes through it. */
function areaOf(d) {
  const b = d.bounds;
  // On Windows a window that exactly fills the display counts as full screen and silences notifications.
  return { x: b.x, y: b.y, width: b.width, height: WIN ? b.height - 1 : b.height };
}
function createWindow() {
  display = screen.getDisplayNearestPoint(screen.getCursorScreenPoint());
  win = new BrowserWindow({
    ...areaOf(display), show: false, transparent: true, frame: false, hasShadow: false, resizable: false, movable: false,
    focusable: false, skipTaskbar: true, fullscreenable: false, enableLargerThanScreen: true, title: t.name,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false,
      backgroundThrottling: false, autoplayPolicy: 'no-user-gesture-required' },
  });
  win.setBounds(areaOf(display)); // Windows shrinks a new window to the work area, which cuts the dog off above the taskbar
  win.setIgnoreMouseEvents(true);
  win.setAlwaysOnTop(true, 'screen-saver');
  win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true, skipTransformProcessType: true });
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', e => e.preventDefault());
  win.webContents.on('did-finish-load', () => { ready = true; send('config', { ...cfg, bark: t.bark }); refresh(); });
  win.webContents.on('render-process-gone', () => { ready = false; if (!win.isDestroyed()) win.reload(); });
  win.loadFile(path.join(__dirname, 'overlay.html'));
}

/* Read the pointer 60 times a second and tell the dog only when it has moved. */
function poll() {
  const p = screen.getCursorScreenPoint();
  if (p.x === last.x && p.y === last.y) return;
  last = p;
  const d = screen.getDisplayNearestPoint(p);
  const jumped = d.id !== display.id;
  if (jumped) { display = d; win.setBounds(areaOf(d)); }
  send(jumped ? 'moveTo' : 'point', p.x - display.bounds.x, p.y - display.bounds.y);
}
function refresh() {
  const on = ready && !hidden && !asleep;
  clearInterval(timer); timer = null;
  if (on) { win.showInactive(); last = { x: NaN, y: NaN }; timer = setInterval(poll, 16); } else if (win) win.hide();
  send(on ? 'resume' : 'pause');
  listen(on && cfg.clicks);
}

/* Listen for clicks and scrolling system-wide. Subscribes to mouse events only, never the keyboard. */
function listen(on) {
  if (!on) { if (hook) { hook.removeAllListeners(); hook.stop(); hook = null; } return; }
  if (hook || (MAC && !systemPreferences.isTrustedAccessibilityClient(false))) return;
  try {
    const { uIOhook } = require('uiohook-napi');
    uIOhook.on('mousedown', e => send('click', { 1: 0, 2: 2, 3: 1 }[e.button] ?? 0));
    uIOhook.on('wheel', () => send('wheel'));
    uIOhook.start(); hook = uIOhook;
  } catch (e) { console.warn('Cannot listen for clicks:', e.message); }
}

function set(key, value) {
  cfg[key] = value;
  t = TEXT[cfg.language]; tray.setToolTip(t.name);
  try { settings.save(file, cfg); } catch (e) { console.warn('Cannot save settings:', e.message); }
  if (key === 'clicks') {
    if (value && MAC) systemPreferences.isTrustedAccessibilityClient(true); // opens the macOS permission prompt
    refresh();
  } else send('config', { ...cfg, bark: t.bark });
  menu();
}
function menu() {
  const radio = (key, values, labels) => values.map((v, i) => ({ label: labels[i], type: 'radio', checked: cfg[key] === v, click: () => set(key, v) }));
  const check = key => ({ label: t[key], type: 'checkbox', checked: cfg[key], click: () => set(key, !cfg[key]) });
  const { coat, size } = settings.CHOICES;
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: hidden ? t.show : t.hide, click: () => { hidden = !hidden; refresh(); menu(); } },
    { type: 'separator' },
    { label: t.coat, submenu: radio('coat', coat, coat.map(k => t[k])) },
    { label: t.size, submenu: radio('size', size, t.s) },
    check('sound'), check('ball'), check('clicks'),
    ...(app.isPackaged && (MAC || WIN) ? [{ label: t.login, type: 'checkbox', checked: app.getLoginItemSettings().openAtLogin,
      click: i => app.setLoginItemSettings({ openAtLogin: i.checked }) }] : []),
    { label: 'Language / Ngôn ngữ', submenu: radio('language', settings.CHOICES.language, ['English', 'Tiếng Việt']) },
    { type: 'separator' },
    { label: `${t.name} ${app.getVersion()}`, enabled: false },
    { label: t.quit, click: () => app.quit() },
  ]));
}

if (!app.requestSingleInstanceLock()) app.quit();
else app.whenReady().then(() => {
  if (MAC && app.dock) app.dock.hide();
  file = path.join(app.getPath('userData'), 'settings.json');
  cfg = settings.load(file, process.platform);
  t = TEXT[cfg.language];
  tray = new Tray(nativeImage.createFromPath(path.join(__dirname, 'tray.png')));
  tray.setToolTip(t.name);
  if (!MAC) tray.on('click', () => tray.popUpContextMenu());
  menu(); createWindow();
  const sleep = v => () => { asleep = v; refresh(); };
  powerMonitor.on('lock-screen', sleep(true)); powerMonitor.on('suspend', sleep(true));
  powerMonitor.on('unlock-screen', sleep(false)); powerMonitor.on('resume', sleep(false));
  const relayout = () => { display = screen.getDisplayNearestPoint(screen.getCursorScreenPoint()); win.setBounds(areaOf(display)); };
  for (const e of ['display-metrics-changed', 'display-added', 'display-removed']) screen.on(e, relayout);
});
app.on('window-all-closed', () => app.quit());
app.on('will-quit', () => { clearInterval(timer); listen(false); });
