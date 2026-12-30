'use strict';
// The panel that drops down from the menu bar or tray icon. It shows the state the app sends and reports choices back.
const $ = id => document.getElementById(id);
const el = (tag, props, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
let built = false;

function toggle(id) {
  const b = el('button', { className: 'switch', id, role: 'switch' }, el('i'));
  return el('div', { className: 'row' }, el('span', { id: id + '-label' }), b);
}
function segments(id, values) {
  const seg = el('div', { className: 'seg', id, role: 'radiogroup' });
  values.forEach(v => { const b = el('button', { role: 'radio', onclick: () => panel.set(id, v) }); b.value_ = v; seg.append(b); });
  return el('div', { className: 'row' }, el('span', { id: id + '-label' }), seg);
}
/* In the Microsoft Store version Windows keeps this setting, so the row leads there. */
function loginLink() {
  return el('div', { className: 'row' }, el('span', { id: 'login-label' }), el('button', { className: 'link', id: 'choose', onclick: () => panel.act('login') }));
}
function build(s) {
  for (const k of s.choices.coat) {
    const c = el('canvas', { width: 128, height: 128 });
    const b = el('button', { role: 'radio', onclick: () => panel.set('coat', k) }, c, el('span'));
    b.value_ = k; $('coat').append(b);
    DogCursor.portrait(c, { coat: k, move: 'sit', t: 0.6, zoom: k === 'goose' ? 1.2 : 1.35 });
  }
  $('rows').append(segments('size', s.choices.size), ...['sound', 'ball', 'clicks'].map(toggle), segments('remind', s.choices.remind), ...(s.login === null ? [] : [s.login === 'system' ? loginLink() : toggle('login')]), segments('language', s.choices.language));
  for (const k of ['sound', 'ball', 'clicks', 'login', 'shown']) if ($(k)) $(k).onclick = e => panel.set(k, e.currentTarget.getAttribute('aria-checked') !== 'true');
  $('treat').onclick = () => panel.act('treat');
  $('quit').onclick = () => panel.act('quit'); $('remove').onclick = () => panel.act('remove');
  $('remove').hidden = !s.removable;
  built = true;
}
const pick = (id, value, labels) => [...$(id).children].forEach((b, i) => {
  b.setAttribute('aria-checked', b.value_ === value); (b.querySelector('span') || b).textContent = labels[i];
});
panel.on(s => {
  if (!built) build(s);
  const t = s.text;
  document.documentElement.lang = s.cfg.language;
  $('name').textContent = t.name; $('version').textContent = s.version; $('quit').textContent = t.quit; $('remove').textContent = t.remove;
  $('treat').querySelector('span').textContent = t.treat;
  if ($('choose')) { $('choose').textContent = t.choose; $('login-label').textContent = t.login; }
  pick('coat', s.cfg.coat, s.choices.coat.map(k => t[k])); pick('size', s.cfg.size, t.s); pick('remind', s.cfg.remind, t.r); pick('language', s.cfg.language, ['EN', 'VI']);
  for (const [k, v] of Object.entries({ sound: s.cfg.sound, ball: s.cfg.ball, clicks: s.cfg.clicks, login: s.login, shown: s.shown })) {
    if (!$(k)) continue;
    $(k).setAttribute('aria-checked', !!v);
    if ($(k + '-label')) $(k + '-label').textContent = t[k]; $(k).setAttribute('aria-label', k === 'shown' ? t.name : t[k]);
  }
  for (const [k, v] of [['size', t.size], ['remind', t.remind], ['language', t.lang]]) { $(k + '-label').textContent = v; $(k).setAttribute('aria-label', v); }
  $('coat').setAttribute('aria-label', t.coat);
  panel.act('height', Math.ceil(document.querySelector('main').getBoundingClientRect().height));
});
addEventListener('keydown', e => { if (e.key === 'Escape') panel.act('close'); });
