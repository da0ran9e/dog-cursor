'use strict';
// Runs app/main.js against a fake Electron: checks the control logic without a display.
const test = require('node:test'), assert = require('node:assert/strict');
const Module = require('node:module'), fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { EventEmitter } = require('node:events');
const settings = require('../app/settings');

test('broken or unknown settings fall back to defaults', () => {
  const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'dog-')), 's.json');
  assert.equal(settings.load(f, 'win32').coat, 'golden');
  fs.writeFileSync(f, '{broken'); assert.equal(settings.load(f, 'win32').clicks, true);
  fs.writeFileSync(f, '{"coat":"green","size":99,"ball":true,"x":1}');
  assert.deepEqual(settings.load(f, 'darwin'), { language: 'en', coat: 'golden', size: 1.12, sound: false, ball: true, clicks: false });
});

test('window, pointer, display change, menu, language, clicks, lock screen', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dog-')), sent = [];
  let cursor = { x: 100, y: 50 }, win, items;
  const displays = [{ id: 1, bounds: { x: 0, y: 0, width: 1000, height: 800 } }, { id: 2, bounds: { x: 1000, y: 0, width: 1920, height: 1080 } }];
  const app = Object.assign(new EventEmitter(), { requestSingleInstanceLock: () => true, whenReady: () => Promise.resolve(), getLocale: () => 'vi-VN',
    getPath: () => dir, getVersion: () => '0', isPackaged: false, quit() { app.emit('will-quit'); } });
  const screen = Object.assign(new EventEmitter(), { getCursorScreenPoint: () => ({ ...cursor }), getDisplayNearestPoint: p => displays[p.x >= 1000 ? 1 : 0] });
  class BrowserWindow {
    constructor(o) { win = this; this.o = o; this.visible = false; this.webContents = Object.assign(new EventEmitter(), { send: (_c, ...a) => sent.push(a), setWindowOpenHandler() {} }); }
    setIgnoreMouseEvents(v) { this.through = v; } setAlwaysOnTop() {} setVisibleOnAllWorkspaces() {} loadFile() {} isDestroyed() { return false; }
    showInactive() { this.visible = true; } hide() { this.visible = false; } setBounds(b) { this.b = b; }
  }
  class Tray extends EventEmitter { setToolTip() {} setContextMenu(m) { items = m; } popUpContextMenu() {} }
  const power = new EventEmitter(), uIOhook = Object.assign(new EventEmitter(), { start() { this.on_ = true; }, stop() { this.on_ = false; } });
  const fake = { app, BrowserWindow, screen, Tray, powerMonitor: power, Menu: { buildFromTemplate: x => x }, nativeImage: { createFromPath: x => x }, systemPreferences: { isTrustedAccessibilityClient: () => true } };
  const load = Module._load;
  Module._load = (n, ...r) => (n === 'electron' ? fake : n === 'uiohook-napi' ? { uIOhook } : load(n, ...r));
  const wait = ms => new Promise(r => setTimeout(r, ms));
  try {
    require('../app/main.js'); await wait(5);
    assert.equal(win.through, true); assert.equal(win.o.focusable, false); assert.equal(win.o.webPreferences.sandbox, true);
    assert.equal(win.b.width, 1000); // bounds are set again after creation
    win.webContents.emit('did-finish-load'); await wait(50);
    assert.ok(win.visible); assert.deepEqual(sent.filter(a => a[0] === 'point'), [['point', 100, 50]]); // a still pointer is reported once
    cursor = { x: 1300, y: 60 }; await wait(50);
    assert.deepEqual(sent.at(-1), ['moveTo', 300, 60]); assert.equal(win.b.x, 1000);
    const find = l => items.find(i => i.label === l);
    find('Coat').submenu[1].click(); assert.equal(sent.at(-1)[1].coat, 'black');
    assert.equal(settings.load(path.join(dir, 'settings.json'), process.platform).coat, 'black');
    if (process.platform === 'darwin') find('React to clicks and scrolling').click();
    uIOhook.emit('mousedown', { button: 2 }); assert.deepEqual(sent.at(-1), ['click', 2]);
    assert.equal(uIOhook.listenerCount('keydown') + uIOhook.listenerCount('keyup') + uIOhook.listenerCount('input'), 0);
    power.emit('lock-screen'); assert.equal(win.visible, false); assert.equal(uIOhook.on_, false);
    power.emit('unlock-screen'); assert.ok(win.visible); assert.ok(uIOhook.on_);
    find('Hide the dog').click(); assert.equal(win.visible, false); assert.ok(find('Bring the dog back'));
    find('Language / Ngôn ngữ').submenu[1].click(); assert.ok(find('Gọi cún về'));
  } finally { app.quit(); Module._load = load; }
});
