'use strict';
// Settings live in one JSON file. Unknown values or a broken file fall back to the defaults.
const fs = require('node:fs');

const CHOICES = {
  language: ['en', 'vi'],
  coat: ['golden', 'black', 'spotted', 'goose', 'parrot', 'blueparrot'], // the first three are dogs
  size: [0.8, 1.12, 1.6],
  sound: [true, false],
  ball: [true, false],
  clicks: [true, false],
  remind: [0, 30, 60], // minutes between break reminders, 0 is off
};
const defaults = () => ({ language: 'en', coat: 'golden', size: 1.12, sound: false, ball: false, clicks: true, remind: 0 });

function clean(raw) {
  const out = defaults();
  for (const k of Object.keys(CHOICES)) if (raw && CHOICES[k].includes(raw[k])) out[k] = raw[k];
  return out;
}
function load(file) {
  try { return clean(JSON.parse(fs.readFileSync(file, 'utf8'))); } catch { return clean(null); }
}
const save = (file, s) => fs.writeFileSync(file, JSON.stringify(s, null, 2));

module.exports = { CHOICES, clean, load, save };
