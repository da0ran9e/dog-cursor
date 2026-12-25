'use strict';
// Settings live in one JSON file. Unknown values or a broken file fall back to the defaults.
const fs = require('node:fs');

const CHOICES = {
  language: ['en', 'vi'],
  coat: ['golden', 'black', 'spotted'],
  size: [0.8, 1.12, 1.6],
  sound: [true, false],
  ball: [true, false],
  clicks: [true, false],
};
// macOS needs Accessibility permission to hear clicks, so there it is opt-in.
const defaults = platform => ({ language: 'en', coat: 'golden', size: 1.12, sound: false, ball: false, clicks: platform !== 'darwin' });

function clean(raw, platform) {
  const out = defaults(platform);
  for (const k of Object.keys(CHOICES)) if (raw && CHOICES[k].includes(raw[k])) out[k] = raw[k];
  return out;
}
function load(file, platform) {
  try { return clean(JSON.parse(fs.readFileSync(file, 'utf8')), platform); } catch { return clean(null, platform); }
}
const save = (file, s) => fs.writeFileSync(file, JSON.stringify(s, null, 2));

module.exports = { CHOICES, clean, load, save };
