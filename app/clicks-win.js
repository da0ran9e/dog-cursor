'use strict';
// Windows "raw input", registered for the mouse only: the system tells our window about clicks and scrolling.
// There is no hook, and nothing here can see the keyboard.
const WM_INPUT = 0x00FF, RID_INPUT = 0x10000003, INPUTSINK = 0x100, REMOVE = 0x1, HEADER = 24, MOUSE = 0;

/* The button field of one RAWINPUT record (64-bit layout). */
function decode(b) {
  if (b.length < 32 || b.readUInt32LE(0) !== MOUSE) return [];
  const flags = b.readUInt16LE(28), out = [];
  if (flags & 0x001) out.push(['click', 0]); // left
  if (flags & 0x004) out.push(['click', 2]); // right
  if (flags & 0x010) out.push(['click', 1]); // middle
  if (flags & 0xC00) out.push(['wheel']);    // vertical or horizontal
  return out;
}
let api = null;
function load() {
  const koffi = require('koffi'), user32 = koffi.load('user32.dll');
  koffi.struct('RAWINPUTDEVICE', { page: 'uint16_t', usage: 'uint16_t', flags: 'uint32_t', window: 'uintptr_t' });
  return {
    register: user32.func('int __stdcall RegisterRawInputDevices(const RAWINPUTDEVICE *devices, uint32_t count, uint32_t size)'),
    read: user32.func('uint32_t __stdcall GetRawInputData(uintptr_t input, uint32_t command, _Out_ uint8_t *data, _Inout_ uint32_t *size, uint32_t header)'),
    size: koffi.sizeof('RAWINPUTDEVICE'),
  };
}
const register = (flags, window) => api.register([{ page: 1, usage: 2, flags, window }], 1, api.size); // generic desktop, mouse

/* Starts listening through the given window. Returns a function that stops it. */
function start(win, emit) {
  api = api || load();
  const buf = Buffer.alloc(64);
  if (!register(INPUTSINK, win.getNativeWindowHandle().readBigUInt64LE())) throw new Error('RegisterRawInputDevices failed');
  win.hookWindowMessage(WM_INPUT, (_w, l) => {
    const n = api.read(l.readBigUInt64LE(), RID_INPUT, buf, [buf.length], HEADER);
    if (n > 0 && n <= buf.length) for (const e of decode(buf.subarray(0, n))) emit(...e);
  });
  return () => { register(REMOVE, 0); if (!win.isDestroyed()) win.unhookWindowMessage(WM_INPUT); };
}
module.exports = { decode, start };
