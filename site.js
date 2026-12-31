'use strict';
// Language and download links, shared by the pages. English is in the HTML; data-vi holds the Vietnamese.
const site = (() => {
  const store = { get(k) { try { return localStorage.getItem(k); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch {} } };
  const asked = location.hash === '#vi' || location.hash === '#en' ? location.hash.slice(1) : null;
  let lang = asked || store.get('lang') || (navigator.language.startsWith('vi') ? 'vi' : 'en');
  const after = [];
  function show() {
    document.documentElement.lang = lang;
    for (const e of document.querySelectorAll('[data-vi]')) { if (e.dataset.en === undefined) e.dataset.en = e.textContent; e.textContent = e.dataset[lang]; }
    for (const e of document.querySelectorAll('[data-lang]')) e.textContent = lang === 'vi' ? 'English' : 'Tiếng Việt';
    after.forEach(f => f(lang));
  }
  document.addEventListener('click', e => { if (e.target.closest('[data-lang]')) { lang = lang === 'vi' ? 'en' : 'vi'; store.set('lang', lang); show(); } });
  if (asked) store.set('lang', asked);

  /* Links marked data-get="win" or "mac" lead to the releases page. When GitHub answers, they point at the newest file instead. */
  async function downloads() {
    const links = document.querySelectorAll('[data-get]');
    if (!links.length) return;
    try {
      const list = await (await fetch('https://api.github.com/repos/da0ran9e/dog-cursor/releases?per_page=20')).json();
      const find = test => { for (const r of list) for (const a of r.assets) if (!r.draft && !r.prerelease && test.test(a.name)) return a.browser_download_url; };
      const file = { win: find(/\.exe$/), mac: find(/mac.*\.(zip|dmg)$/) };
      for (const a of links) if (file[a.dataset.get]) { a.href = file[a.dataset.get]; a.dataset.direct = ''; }
    } catch {}
  }
  const VOICE = { goose: ['HONK!', 'QUÁC!'], parrot: ['HELLO!', 'CHÀO!'], cat: ['MEOW!', 'MEO!'], blackcat: ['MEOW!', 'MEO!'] };
  const voice = coat => ((VOICE[(DogCursor.coats[coat] || {}).pet] || ['WOOF!', 'GÂU!'])[lang === 'vi' ? 1 : 0]); // what the chosen pet says
  return { voice, show, downloads, store, on: f => after.push(f), get lang() { return lang; }, KOFI: 'https://ko-fi.com/0ran9e' };
})();
