// HU/EN fordító (i18n.js) és szótár (i18n-en.js). Futtatás: node --test tests/js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const read = f => readFileSync(new URL('../../frontend/' + f, import.meta.url), 'utf8');

function load({ saved = null, config, language = 'hu-HU' } = {}) {
  const ctx = vm.createContext({ localStorage: { getItem: () => saved }, navigator: { language } });
  vm.runInContext('var window = globalThis;', ctx);
  if (config) ctx.DASHBOARD_CONFIG = config;
  vm.runInContext(read('i18n-en.js'), ctx);
  vm.runInContext(read('i18n.js'), ctx);
  return ctx;
}
const ctx = load();
const tr = ctx.I18N.makeTranslator(ctx.I18N_EN);

test('ikonok, írásjelek és szélső szóközök megmaradnak', () => {
  assert.equal(tr('Törlés'), 'Delete');
  assert.equal(tr(' 🗑 Törlés\n'), ' 🗑 Delete\n');
  assert.equal(tr('✅ Frissítve!'), '✅ Updated!');
  assert.equal(tr('Megnyitás →'), 'Open →');
});

test('behelyettesített szövegek', () => {
  assert.equal(tr('✅ Betöltve: 5 elem'), '✅ Loaded: 5 items');
  assert.equal(tr('3 elem / 10 összesen'), '3 items / 10 total');
  assert.equal(tr('Törlöd: "Képek"?'), 'Delete "Képek"?');              // a saját adat nem fordul
  assert.equal(tr('Ping hiba: Nincs IP cím megadva'), 'Ping error: No IP address is set');  // a hibaüzenet igen
  assert.equal(tr('Mód: Alap'), 'Mode: Base');
  assert.equal(tr('Derült — 47.4979, 19.0402'), 'Clear — 47.4979, 19.0402');
});

test('ismeretlen szöveg változatlan', () => {
  for (const s of ['Saját könyvjelzőm', 'https://example.com', '12', '', '📋']) assert.equal(tr(s), s);
});

test('alapnyelv: magyar; auto a böngészőhöz igazodik; a mentett választás az erősebb', () => {
  assert.equal(load({ language: 'en-US' }).I18N.currentLang(), 'hu');
  assert.equal(load({ config: { lang: 'auto' }, language: 'en-US' }).I18N.currentLang(), 'en');
  assert.equal(load({ config: { lang: 'auto' }, language: 'hu' }).I18N.currentLang(), 'hu');
  assert.equal(load({ config: { lang: 'auto' }, language: 'en-US', saved: 'hu' }).I18N.currentLang(), 'hu');
  assert.equal(load({ saved: 'en' }).I18N.currentLang(), 'en');
});

test('a fordítások behelyettesítései megegyeznek a magyaréval', () => {
  const ph = s => (s.match(/\{n?\}/g) || []).join();
  for (const [hu, en] of Object.entries(ctx.I18N_EN)) assert.equal(ph(en), ph(hu), hu);
});

// ── Mac parancs szimulátor (saját szótár: mac-szimulator/js/szotar-en.js) ──
const SZIM = 'mac-szimulator/js/';
function loadSzim(lang) {
  const c = vm.createContext({ localStorage: { getItem: () => lang }, navigator: { language: 'hu' } });
  vm.runInContext('var window = globalThis;', c);
  for (const f of ['szotar-en.js', '../../i18n.js']) vm.runInContext(read(SZIM + f), c);
  c.I18N.tr = lang === 'en' ? c.I18N.makeTranslator(c.I18N_EN) : c.I18N.tr;
  for (const f of ['commands.js', 'antigravity-data.js', 'claude-data.js', 'forditas.js']) vm.runInContext(read(SZIM + f), c);
  return c;
}
const katalogus = c => JSON.stringify([c.MacSim.COMMANDS, c.MacSim.AGY_TOPICS, c.MacSim.CLAUDE_TOPICS]);

test('szimulátor: a szótár behelyettesítései megegyeznek', () => {
  const ph = s => (s.match(/\{n?\}/g) || []).length;
  for (const [hu, en] of Object.entries(loadSzim('en').I18N_EN)) assert.equal(ph(en), ph(hu), hu);
});

test('szimulátor: angol módban a katalógusban nem marad magyar szöveg', () => {
  // a 'flag' belső azonosító, azt csak a megjelenítéskor fordítjuk
  const m = katalogus(loadSzim('en')).replace(/"flag":"[^"]*"/g, '').match(/"[^"]*[áéíóöőúüű][^"]*"/gi) || [];
  assert.deepEqual(m, []);
});

test('szimulátor: magyar módban a katalógus változatlan', () => {
  assert.match(katalogus(loadSzim('hu')), /Új mappa \(vagy mappaszerkezet\) létrehozása/);
});

test('szimulátor: a generált script kilépő sora fordítás után is érvényes', () => {
  const src = read(SZIM + 'app.js').match(/`(trap 'kod[^`]*EXIT)`/)[1];
  assert.match(loadSzim('en').I18N.tr(src), /^trap 'kod=\$\?; echo; if \[ \$kod -eq 0 \].*fi' EXIT$/);
});
