'use strict';
// Runs app/main.js against a fake Electron: checks the control logic without a display.
const test = require('node:test'), assert = require('node:assert/strict');
const Module = require('node:module'), fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { EventEmitter } = require('node:events');
const settings = require('../app/settings');
const MAC = process.platform === 'darwin';

test('broken or unknown settings fall back to defaults', () => {
  const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'dog-')), 's.json');
  assert.equal(settings.load(f).coat, 'golden');
  fs.writeFileSync(f, '{broken'); assert.equal(settings.load(f).clicks, true);
  fs.writeFileSync(f, '{"coat":"green","size":99,"ball":true,"x":1}');
  assert.deepEqual(settings.load(f), { language: 'en', coat: 'golden', size: 1.12, sound: false, ball: true, clicks: true, remind: 0 });
});

test('window, pointer, display change, menu, language, clicks, lock screen', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dog-')), sent = [];
  let cursor = { x: 100, y: 50 }, win, panel, items;
  const counts = {}, ipc = new EventEmitter();
  const displays = [{ id: 1, bounds: { x: 0, y: 0, width: 1000, height: 800 } }, { id: 2, bounds: { x: 1000, y: 0, width: 1920, height: 1080 } }];
  const app = Object.assign(new EventEmitter(), { requestSingleInstanceLock: () => true, whenReady: () => Promise.resolve(), getLocale: () => 'vi-VN',
    getPath: () => dir, getVersion: () => '0', isPackaged: false, focus() {}, quit() { app.emit('will-quit'); } });
  const screen = Object.assign(new EventEmitter(), { getCursorScreenPoint: () => ({ ...cursor }), getDisplayNearestPoint: p => displays[p.x >= 1000 ? 1 : 0], getDisplayMatching: () => ({ workArea: { x: 0, y: 24, width: 1000, height: 776 } }) });
  class BrowserWindow {
    constructor(o) { if (String(o.webPreferences.preload).includes('panel')) panel = this; else win = this; this.o = o; this.visible = false; this.webContents = Object.assign(new EventEmitter(), { send: (c, ...a) => { if (c === 'dog') sent.push(a); }, setWindowOpenHandler() {} }); }
    setIgnoreMouseEvents(v) { this.through = v; } setAlwaysOnTop() {} setVisibleOnAllWorkspaces() {} loadFile() {} isDestroyed() { return false; }
    showInactive() { this.visible = true; } hide() { this.visible = false; } setBounds(b) { this.b = b; } on() {} isVisible() { return this.visible; } show() { this.visible = true; }
  }
  class Tray extends EventEmitter { setToolTip() {} setContextMenu(m) { items = m; } popUpContextMenu() {} getBounds() { return { x: 900, y: 0, width: 24, height: 24 }; } }
  let idle = 0; const power = Object.assign(new EventEmitter(), { getSystemIdleTime: () => idle }), uIOhook = Object.assign(new EventEmitter(), { start() { this.on_ = true; }, stop() { this.on_ = false; } });
  const fake = { app, BrowserWindow, screen, Tray, powerMonitor: power, Menu: { buildFromTemplate: x => (items = x) }, nativeImage: { createFromPath: x => x }, shell: {}, systemPreferences: { getUserDefault: () => 0, setUserDefault() {} }, dialog: {}, ipcMain: ipc };
  const load = Module._load;
  Module._load = (n, ...r) => (n === 'electron' ? fake : n === 'uiohook-napi' ? { uIOhook } : n === './clicks-win' ? { start: (_w, emit) => { uIOhook.on('mousedown', () => emit('click', 2)); uIOhook.start(); return () => { uIOhook.removeAllListeners(); uIOhook.stop(); }; } } : n === 'koffi' ? { load: () => ({ func: () => (_s, type) => counts[type] || 0 }) } : load(n, ...r));
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const real = setInterval; let every30s;
  global.setInterval = (f, ms, ...r) => (ms === 30000 ? (every30s = f, { unref() {} }) : real(f, ms, ...r));
  try {
    require('../app/main.js'); await wait(5);
    assert.equal(win.through, true); assert.equal(win.o.focusable, false); assert.equal(win.o.webPreferences.sandbox, true);
    assert.equal(win.b.width, 1000); // bounds are set again after creation
    win.webContents.emit('did-finish-load'); await wait(50);
    assert.ok(win.visible); assert.deepEqual(sent.filter(a => a[0] === 'point'), [['point', 100, 50]]); // a still pointer is reported once
    cursor = { x: 1300, y: 60 }; await wait(50);
    assert.deepEqual(sent.at(-1), ['moveTo', 300, 60]); assert.equal(win.b.x, 1000);
    const find = l => items.find(i => i.label === l);
    find('Pet').submenu[1].click(); assert.equal(sent.at(-1)[1].coat, 'black');
    assert.equal(settings.load(path.join(dir, MAC ? 'preferences.json' : 'settings.json')).coat, 'black');
    if (MAC) { counts[3] = 1; await wait(50); } else uIOhook.emit('mousedown', { button: 2 });
    assert.deepEqual(sent.at(-1), ['click', 2]);
    assert.equal(uIOhook.listenerCount('keydown') + uIOhook.listenerCount('keyup') + uIOhook.listenerCount('input'), 0);
    power.emit('lock-screen'); assert.equal(win.visible, false); if (!MAC) assert.equal(uIOhook.on_, false);
    power.emit('unlock-screen'); assert.ok(win.visible); if (!MAC) assert.ok(uIOhook.on_);
    find('Hide the pet').click(); assert.equal(win.visible, false); assert.ok(find('Bring the pet back'));
    app.emit('second-instance');
    if (panel) { // opening the app again opens the panel
      const say = (...a) => ipc.emit('panel', { sender: panel.webContents }, ...a);
      say('height', 400); assert.ok(panel.visible); assert.equal(panel.b.x, 694); assert.equal(panel.b.height, 400);
      say('set', 'coat', 'spotted'); say('set', 'coat', 'pink'); say('set', '__proto__', 1); say('set', 'shown', true);
      ipc.emit('panel', { sender: {} }, 'set', 'coat', 'golden'); // only the panel may change settings
      say('close'); assert.equal(panel.visible, false);
      assert.equal(settings.load(path.join(dir, MAC ? 'preferences.json' : 'settings.json')).coat, 'spotted');
    }
    assert.ok(win.visible); assert.ok(find('Hide the pet'));
    find('Pet').submenu[3].click(); assert.equal(sent.at(-1)[1].coat, 'goose'); assert.equal(sent.at(-1)[1].bark, 'HONK!');
    every30s(); assert.notEqual(sent.at(-1)[0], 'remind'); // off by default
    find('Break reminder').submenu[1].click();
    for (let i = 0; i < 59; i++) every30s(); assert.notEqual(sent.at(-1)[0], 'remind');
    every30s(); assert.deepEqual(sent.at(-1), ['remind', 'Time to stretch!']);
    const before = sent.length; for (let i = 0; i < 59; i++) every30s(); idle = 300; every30s(); idle = 0; every30s(); assert.equal(sent.length, before); // a break in between starts over
    find('Language / Ngôn ngữ').submenu[1].click(); assert.ok(find('Cho thú cưng đi vắng')); assert.equal(sent.at(-1)[1].bark, 'QUÁC!');
  } finally { app.quit(); Module._load = load; global.setInterval = real; }
});

test('macOS click counters turn into dog events', () => {
  const n = { 1: 5, 3: 0, 25: 0, 22: 9 }, out = [];
  const check = require('../app/clicks-mac').watcher((...a) => out.push(a), (_s, type) => n[type]);
  check(); assert.deepEqual(out, []); // earlier clicks do not count
  n[1]++; n[22] += 3; check(); n[3]++; n[25]++; check(); check();
  assert.deepEqual(out, [['click', 0], ['wheel'], ['click', 2], ['click', 1]]);
});

test('Windows raw mouse records turn into dog events', () => {
  const { decode } = require('../app/clicks-win'), rec = (flags, type = 0) => { const b = Buffer.alloc(48); b.writeUInt32LE(type, 0); b.writeUInt16LE(flags, 28); return b; };
  assert.deepEqual(decode(rec(0)), []); // movement only
  assert.deepEqual(decode(rec(0x001)), [['click', 0]]); assert.deepEqual(decode(rec(0x004)), [['click', 2]]); assert.deepEqual(decode(rec(0x010)), [['click', 1]]);
  assert.deepEqual(decode(rec(0x400)), [['wheel']]); assert.deepEqual(decode(rec(0x002)), []); // releasing a button does nothing
  assert.deepEqual(decode(rec(0x001, 1)), []); // anything but a mouse is ignored
});

test('every pet in the settings can be drawn and has a name in both languages', () => {
  const box = { console }; box.window = box; require('node:vm').runInNewContext(fs.readFileSync(path.join(__dirname, '../app/dog-cursor.js'), 'utf8'), box);
  assert.deepEqual(Object.keys(box.DogCursor.coats), settings.CHOICES.coat);
  const main = fs.readFileSync(path.join(__dirname, '../app/main.js'), 'utf8');
  for (const k of settings.CHOICES.coat) assert.equal(main.match(new RegExp(`\\b${k}: '[A-ZĐ][^A-Z]`, 'g')).length, 2, k);
});

test('cats load on the demo page and stay out of the app', () => {
  const box = { console }; box.window = box; const vm = require('node:vm'); vm.createContext(box);
  const at = f => path.join(__dirname, '..', f), demo = fs.readFileSync(at('demo.html'), 'utf8');
  for (const f of ['app/dog-cursor.js', 'black-cat.js', 'cats.js']) vm.runInContext(fs.readFileSync(at(f), 'utf8'), box);
  const cats = Object.keys(box.DogCursor.coats).filter(k => box.DogCursor.coats[k].pet?.endsWith('cat'));
  assert.equal(cats.length, 7);
  for (const k of cats) { assert.ok(!settings.CHOICES.coat.includes(k)); assert.match(demo, new RegExp(`\\b${k}: 'Mèo`)); }
  assert.ok(!fs.existsSync(at('app/cats.js')) && !fs.existsSync(at('app/black-cat.js')));
});
