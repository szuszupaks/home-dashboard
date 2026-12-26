/**
 * i18n.js — HU / EN nyelvváltó.
 * A felület forrásnyelve a magyar: magyar módban ez a fájl csak a kapcsolót teszi ki.
 * Angol módban a megjelenő szövegeket az i18n-en.js szótárából cseréli, a dinamikusakat is
 * (MutationObserver). A felhasználó saját adatait (SKIP) nem fordítja.
 * A <head>-ben, az i18n-en.js után töltendő be. Alapnyelv: DASHBOARD_CONFIG.lang ('hu' | 'en' | 'auto').
 */
(function (global) {
  'use strict';

  const KEY = 'dashboard_lang';
  const ATTRS = ['title', 'placeholder', 'aria-label', 'alt'];
  // Itt a felhasználó adata látszik, ezért nem fordítjuk
  const SKIP = global.I18N_SKIP || 'script,style,textarea,pre,code,[data-no-i18n],.mod-item-name,.menu-name,.sub-name,' +
    '.img-filename,.cat-name,.cat-pill,.cd,.entry .n,#gallery-title,#lightbox-filename,#adat-viewer-name,' +
    '#adat-render-view,#desc-display,#desc-disp,#current-file-title,#tableBody td:not(.td-actions)';
  // Kivétel a kihagyott részeken belül: a felület saját súgószövegei
  const ALLOW = '.ver-badge,.rel-badge,.rel-err,.mac-badge';

  // ── Fordítás ──────────────────────────────────────────────────────────────
  const norm = s => s.replace(/\s+/g, ' ').trim();
  // Szélső ikonok és írásjelek nélkül: egy szótárbejegyzés több gombhoz is jó
  const split = s => {
    const m = /^([^\p{L}\d{]*)(.*?)([^\p{L}\d)}]*)$/u.exec(s);
    return m ? [m[1], m[2], m[3]] : ['', s, ''];
  };

  function makeTranslator(dict) {
    const exact = new Map(), core = new Map(), patterns = [];
    for (const [hu, en] of Object.entries(dict)) {
      const k = split(norm(hu))[1], v = split(norm(en))[1];
      if (/\{n?\}/.test(hu)) {
        const src = k.replace(/[.*+?^$()|[\]\\]/g, '\\$&').replace(/\{n\}/g, '(\\d+)').replace(/\{\}/g, '(.*?)');
        // Hibaüzenetnél, módnál és időjárásnál a behelyettesített rész is felületi szöveg
        patterns.push({ re: new RegExp('^' + src + '$', 'u'), v, deep: /hiba|sikertelen|^Mód|^\{\} — /i.test(k), len: k.length });
      } else {
        exact.set(norm(hu), en);
        core.set(k, v);
      }
    }
    patterns.sort((a, b) => b.len - a.len);

    return function tr(text) {
      const t = norm(String(text));
      if (!/\p{L}/u.test(t)) return text;
      const lead = /^\s*/.exec(text)[0], tail = /\s*$/.exec(text)[0];
      if (exact.has(t)) return lead + exact.get(t) + tail;
      const [a, c, z] = split(t);
      if (core.has(c)) return lead + a + core.get(c) + z + tail;
      for (const p of patterns) {
        const m = p.re.exec(c);
        if (!m) continue;
        let i = 1;
        return lead + a + p.v.replace(/\{n?\}/g, () => { const x = m[i++]; return p.deep ? tr(x) : x; }) + z + tail;
      }
      if (/\n/.test(String(text).trim())) return String(text).split('\n').map(tr).join('\n');
      return text;
    };
  }

  function currentLang() {
    let saved = null;
    try { saved = localStorage.getItem(KEY); } catch { /* tiltott tároló: alapnyelv */ }
    if (saved === 'hu' || saved === 'en') return saved;
    const def = (global.DASHBOARD_CONFIG || {}).lang || 'hu';
    if (def === 'auto') return /^hu\b/i.test(navigator.language || '') ? 'hu' : 'en';
    return def === 'en' ? 'en' : 'hu';
  }

  // tr: a kódban előállított (letöltött, másolt) szövegekhez; magyar módban változatlanul visszaadja
  global.I18N = { makeTranslator, currentLang, tr: s => s };
  if (typeof document === 'undefined') return;

  const lang = currentLang();
  document.documentElement.lang = lang;

  // ── A DOM fordítása ───────────────────────────────────────────────────────
  if (lang === 'en') {
    const tr = global.I18N.tr = makeTranslator(global.I18N_EN || {});
    const done = new WeakMap();  // szövegcsomópont → az általunk beírt szöveg
    const skipped = el => !el || !!el.closest(SKIP);

    const doText = n => {
      if (done.get(n) === n.data || skipped(n.parentElement)) return;
      const out = tr(n.data);
      done.set(n, out);
      if (out !== n.data) n.data = out;
    };
    const doAttrs = el => {
      // A textarea tartalma a felhasználóé, a súgószövege a felületé
      if (!el.matches(ALLOW) && !el.matches('textarea') && skipped(el)) return;
      for (const a of ATTRS) {
        const v = el.getAttribute(a);
        if (!v) continue;
        const out = tr(v);
        if (out !== v) el.setAttribute(a, out);
      }
    };
    const walk = root => {
      if (root.nodeType === 3) return doText(root);
      if (root.nodeType !== 1) return;
      const els = [root, ...root.querySelectorAll('*')];
      for (const el of els) {
        // value nélküli <option>: az értéke a szövege, ezért fordítás előtt rögzítjük
        if (el.tagName === 'OPTION' && !el.hasAttribute('value')) el.setAttribute('value', el.text);
        doAttrs(el);
        for (const c of el.childNodes) if (c.nodeType === 3) doText(c);
      }
    };

    new MutationObserver(list => {
      for (const m of list) {
        if (m.type === 'childList') m.addedNodes.forEach(walk);
        else if (m.type === 'characterData') doText(m.target);
        else doAttrs(m.target);
      }
    }).observe(document.documentElement,
      { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS });
    walk(document.documentElement);

    for (const fn of ['alert', 'confirm', 'prompt']) {
      const orig = global[fn].bind(global);
      global[fn] = (msg, ...rest) => orig(msg === undefined ? msg : tr(String(msg)), ...rest);
    }
  }

  // ── Kapcsoló a fejlécben ──────────────────────────────────────────────────
  document.addEventListener('DOMContentLoaded', () => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.id = 'lang-toggle';
    btn.setAttribute('data-no-i18n', '');
    btn.title = lang === 'hu' ? 'Switch to English' : 'Váltás magyarra';
    btn.innerHTML = lang === 'hu' ? '<b>HU</b> / EN' : 'HU / <b>EN</b>';
    btn.style.cssText = 'background:transparent;border:1px solid currentColor;border-radius:6px;color:inherit;' +
      'cursor:pointer;font:inherit;font-size:.75rem;padding:3px 8px;opacity:.75;white-space:nowrap;flex-shrink:0;';
    btn.addEventListener('click', () => {
      try { localStorage.setItem(KEY, lang === 'hu' ? 'en' : 'hu'); } catch { /* nem menthető */ }
      location.reload();
    });
    (document.querySelector('.header-right') || document.querySelector('header') ||
      document.querySelector('.top-bar') || document.body).appendChild(btn);
  });
})(typeof window !== 'undefined' ? window : globalThis);
