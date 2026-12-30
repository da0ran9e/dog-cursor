'use strict';
const { app, BrowserWindow, Menu, Tray, ipcMain, screen, nativeImage, powerMonitor, systemPreferences, dialog, shell } = require('electron');
const fs = require('node:fs'), path = require('node:path');
const settings = require('./settings'), breaks = require('./breaks')();

const MAC = process.platform === 'darwin', WIN = process.platform === 'win32';
const SUPPORT = 'https://da0ran9e.github.io/dog-cursor/support.html';
const PANEL = MAC || WIN; // Linux trays report neither clicks nor their position, so Linux keeps a plain menu
const STORE = !!process.windowsStore; // installed from the Microsoft Store
const TEXT = {
  vi: { coat: 'Thú cưng', golden: 'Cún Vàng', black: 'Cún Mực', spotted: 'Cún Đốm', goose: 'Ngỗng', parrot: 'Vẹt đỏ', blueparrot: 'Vẹt xanh', size: 'Cỡ', s: ['Nhỏ', 'Vừa', 'To'], sound: 'Tiếng', ball: 'Thả bóng',
    clicks: 'Phản ứng khi bấm và cuộn chuột', login: 'Mở cùng máy tính', choose: 'Mở Cài đặt', hide: 'Cho thú cưng đi vắng', show: 'Gọi thú cưng về', quit: 'Thoát', name: 'Cún con trỏ', bark: { dog: 'GÂU!', goose: 'QUÁC!', parrot: 'CHÀO!' },
    remind: 'Nhắc nghỉ', r: ['Tắt', '30 phút', '60 phút'], stretch: 'Đứng dậy vươn vai nào!',
    lang: 'Ngôn ngữ', treat: 'Mời cún cục xương',
    remove: 'Gỡ khỏi máy…', removeAsk: 'Thoát và chuyển Dog Cursor vào Thùng rác?', removeYes: 'Gỡ', cancel: 'Huỷ', removeFail: 'macOS không cho chuyển Dog Cursor vào Thùng rác. Ứng dụng sẽ thoát, sau đó bạn kéo nó từ Applications vào Thùng rác.' },
  en: { coat: 'Pet', golden: 'Golden dog', black: 'Black dog', spotted: 'Spotted dog', goose: 'Goose', parrot: 'Red parrot', blueparrot: 'Blue parrot', size: 'Size', s: ['Small', 'Medium', 'Large'], sound: 'Sound', ball: 'Ball',
    clicks: 'React to clicks and scrolling', login: 'Open at login', choose: 'Open Settings', hide: 'Hide the pet', show: 'Bring the pet back', quit: 'Quit', name: 'Dog Cursor', bark: { dog: 'WOOF!', goose: 'HONK!', parrot: 'HELLO!' },
    remind: 'Break reminder', r: ['Off', '30 min', '60 min'], stretch: 'Time to stretch!',
    lang: 'Language', treat: 'Give the dog a bone',
    remove: 'Remove…', removeAsk: 'Quit Dog Cursor and move it to the Trash?', removeYes: 'Remove', cancel: 'Cancel', removeFail: 'macOS did not allow moving Dog Cursor to the Trash. It will quit now. Then drag it from Applications to the Trash.' },
};

let win = null, panel = null, panelHidden = 0, tray = null, items = null, timer = null, display = null, hook = null, t = TEXT.en;
let cfg = null, file = '', hidden = false, asleep = false, ready = false, last = { x: NaN, y: NaN };

const config = () => ({ ...cfg, bark: t.bark[{ goose: 'goose', parrot: 'parrot', blueparrot: 'parrot' }[cfg.coat] || 'dog'] });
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
  win.webContents.on('did-finish-load', () => { ready = true; send('config', config()); refresh(); });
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
function tick() { if (hook && hook.check) hook.check(); poll(); }
function refresh() {
  const on = ready && !hidden && !asleep;
  clearInterval(timer); timer = null;
  if (on) { win.showInactive(); last = { x: NaN, y: NaN }; timer = setInterval(tick, 16); } else if (win) win.hide();
  send(on ? 'resume' : 'pause');
  listen(on && cfg.clicks);
}

/* The pet speaks up when it is time for a break. A hidden pet stays quiet. */
function checkBreak() {
  if (!cfg.remind) return;
  const idle = asleep ? Infinity : powerMonitor.getSystemIdleTime(); // seconds since any input, nothing more
  if (breaks.tick(0.5, idle, cfg.remind) && !hidden) send('remind', t.stretch);
}

/* Notice clicks and scrolling system-wide. macOS: read counters. Windows: raw mouse input. Linux: a hook, subscribed to mouse events only. */
function listen(on) {
  if (!on) { if (hook) hook.stop(); hook = null; return; }
  if (hook) return;
  try {
    if (MAC) hook = { check: require('./clicks-mac').watcher(send), stop() {} };
    else if (WIN) hook = { stop: require('./clicks-win').start(win, send) };
    else {
      const { uIOhook } = require('uiohook-napi');
      uIOhook.on('mousedown', e => send('click', { 1: 0, 2: 2, 3: 1 }[e.button] ?? 0));
      uIOhook.on('wheel', () => send('wheel'));
      uIOhook.start();
      hook = { stop() { uIOhook.removeAllListeners(); uIOhook.stop(); } };
    }
  } catch (e) { console.warn('Cannot listen for clicks:', e.message); }
}

function set(key, value) {
  cfg[key] = value;
  t = TEXT[cfg.language]; tray.setToolTip(t.name);
  try { settings.save(file, cfg); } catch (e) { console.warn('Cannot save settings:', e.message); }
  if (key === 'remind') breaks.reset();
  if (key === 'clicks') refresh(); else send('config', config());
  menu();
}
function menu() {
  const radio = (key, values, labels) => values.map((v, i) => ({ label: labels[i], type: 'radio', checked: cfg[key] === v, click: () => set(key, v) }));
  const check = key => ({ label: t[key], type: 'checkbox', checked: cfg[key], click: () => set(key, !cfg[key]) });
  const { coat, size } = settings.CHOICES;
  items = Menu.buildFromTemplate([
    { label: hidden ? t.show : t.hide, click: toggleDog },
    { type: 'separator' },
    { label: t.coat, submenu: radio('coat', coat, coat.map(k => t[k])) },
    { label: t.size, submenu: radio('size', size, t.s) },
    check('sound'), check('ball'), check('clicks'),
    { label: t.remind, submenu: radio('remind', settings.CHOICES.remind, t.r) },
    ...(STORE ? [{ label: `${t.login}…`, click: loginSettings }] : canLogin() ? [{ label: t.login, type: 'checkbox', checked: app.getLoginItemSettings().openAtLogin,
      click: i => app.setLoginItemSettings({ openAtLogin: i.checked }) }] : []),
    { label: 'Language / Ngôn ngữ', submenu: radio('language', settings.CHOICES.language, ['English', 'Tiếng Việt']) },
    { type: 'separator' },
    { label: `${t.name} ${app.getVersion()}`, enabled: false },
    ...(app.isPackaged && MAC ? [{ label: t.remove, click: remove }] : []),
    { label: t.quit, click: () => app.quit() },
  ]);
  if (!PANEL) tray.setContextMenu(items);
  if (panel) panel.webContents.send('state', state());
}

/* macOS adds new icons at the left end, where a full menu bar hides them behind the notch.
   So ask for a place at the right end the first time. Moving the icon with Command-drag still works. */
function menuBarIcon() {
  const id = '6b1f2c7e-3d0a-4e58-9a44-d06c0a5e7d01', key = 'NSStatusItem Preferred Position ' + id;
  if (!systemPreferences.getUserDefault(key, 'double')) systemPreferences.setUserDefault(key, 'double', 1);
  return new Tray(nativeImage.createFromPath(path.join(__dirname, 'menubarTemplate.png')), id);
}

/* The panel under the menu bar icon (above the taskbar on Windows). */
const canLogin = () => app.isPackaged && (MAC || WIN) && !STORE;
// The Store version declares a startup task, off by default, that Windows itself lists under Settings > Apps > Startup.
const loginSettings = () => { closePanel(); shell.openExternal('ms-settings:startupapps'); };
const state = () => ({ cfg, text: t, choices: settings.CHOICES, shown: !hidden, version: app.getVersion(),
  login: STORE ? 'system' : canLogin() ? app.getLoginItemSettings().openAtLogin : null, removable: app.isPackaged && MAC });
function openPanel() {
  if (!panel) {
    panel = new BrowserWindow({ width: 300, height: 440, show: false, frame: false, resizable: false, movable: false, minimizable: false, maximizable: false,
      fullscreenable: false, skipTaskbar: true, title: t.name,
      webPreferences: { preload: path.join(__dirname, 'panel-preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false } });
    panel.setAlwaysOnTop(true, 'pop-up-menu');
    panel.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true, skipTransformProcessType: true });
    panel.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    panel.webContents.on('will-navigate', e => e.preventDefault());
    panel.webContents.on('did-finish-load', () => panel.webContents.send('state', state())); // the page answers with its height
    panel.on('blur', closePanel);
    panel.loadFile(path.join(__dirname, 'panel.html'));
  } else panel.webContents.send('state', state());
  panel.wanted = true;
}
function closePanel() { if (panel) { panel.wanted = false; if (panel.isVisible()) { panel.hide(); panelHidden = Date.now(); } } }
function placePanel(height) {
  const icon = tray.getBounds(), d = screen.getDisplayMatching(icon.width ? icon : { ...screen.getCursorScreenPoint(), width: 1, height: 1 });
  const a = d.workArea, h = Math.min(height, a.height - 12), w = 300;
  const x = Math.max(a.x + 6, Math.min(Math.round(icon.width ? icon.x + icon.width / 2 - w / 2 : a.x + a.width), a.x + a.width - w - 6));
  panel.setBounds({ x, y: MAC ? a.y + 6 : a.y + a.height - h - 6, width: w, height: h });
  if (panel.wanted && !panel.isVisible()) { panel.show(); app.focus({ steal: true }); }
}
function onPanel(e, what, a, b) {
  if (!panel || e.sender !== panel.webContents) return;
  if (what === 'height' && a > 0) placePanel(Math.round(a));
  else if (what === 'close') closePanel();
  else if (what === 'quit') app.quit();
  else if (what === 'login' && STORE) loginSettings();
  else if (what === 'treat') { closePanel(); shell.openExternal(`${SUPPORT}#${cfg.language}`); }
  else if (what === 'remove' && app.isPackaged && MAC) remove();
  else if (what === 'set' && a === 'shown') { if (hidden === !!b) toggleDog(); }
  else if (what === 'set' && a === 'login' && canLogin()) { app.setLoginItemSettings({ openAtLogin: !!b }); menu(); }
  else if (what === 'set' && Object.hasOwn(settings.CHOICES, a) && settings.CHOICES[a].includes(b)) set(a, b);
}
function toggleDog() { hidden = !hidden; refresh(); menu(); }
/* Opening the app again opens the panel, because the menu bar icon can be hidden behind the notch. */
function openedAgain() { if (PANEL) openPanel(); else if (hidden) toggleDog(); }
/* macOS refuses to trash an app that is running, so offer to do it from the menu. */
async function remove() {
  app.focus({ steal: true });
  const { response } = await dialog.showMessageBox({ type: 'question', message: t.removeAsk, buttons: [t.removeYes, t.cancel], defaultId: 0, cancelId: 1 });
  if (response) return;
  try {
    app.setLoginItemSettings({ openAtLogin: false });
    await shell.trashItem(path.resolve(process.execPath, '../../..'));
    fs.rmSync(file, { force: true });
  } catch (e) { await dialog.showMessageBox({ type: 'warning', message: t.removeFail }); }
  app.quit();
}

if (!app.requestSingleInstanceLock()) app.quit();
else app.whenReady().then(() => {
  if (MAC && app.dock) app.dock.hide();
  file = path.join(app.getPath('userData'), MAC ? 'preferences.json' : 'settings.json');
  const first = PANEL && !fs.existsSync(file);
  cfg = settings.load(file);
  t = TEXT[cfg.language];
  tray = MAC ? menuBarIcon() : new Tray(nativeImage.createFromPath(path.join(__dirname, 'tray.png')));
  tray.setToolTip(t.name);
  if (PANEL) {
    tray.on('click', () => { if (Date.now() - panelHidden > 250) openPanel(); }); // the click that closes the panel must not open it again
    tray.on('right-click', () => tray.popUpContextMenu(items));
    ipcMain.on('panel', onPanel);
  }
  menu(); createWindow();
  setInterval(checkBreak, 30000).unref();
  app.on('second-instance', openedAgain);
  setTimeout(() => app.on('activate', openedAgain), 3000); // macOS also sends this while the app starts
  if (first) { settings.save(file, cfg); openPanel(); }
  const sleep = v => () => { asleep = v; refresh(); };
  powerMonitor.on('lock-screen', sleep(true)); powerMonitor.on('suspend', sleep(true));
  powerMonitor.on('unlock-screen', sleep(false)); powerMonitor.on('resume', sleep(false));
  const relayout = () => { display = screen.getDisplayNearestPoint(screen.getCursorScreenPoint()); win.setBounds(areaOf(display)); };
  for (const e of ['display-metrics-changed', 'display-added', 'display-removed']) screen.on(e, relayout);
});
app.on('window-all-closed', () => app.quit());
app.on('will-quit', () => { clearInterval(timer); listen(false); });
