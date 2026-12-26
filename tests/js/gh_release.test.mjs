// GitHub-kiadásfigyelő frontend logika (jsoneditor.html „GitHub-kiadásfigyelő” szakasza).
// Futtatás: node --test tests/js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const html = readFileSync(new URL('../../frontend/jsoneditor.html', import.meta.url), 'utf8');
const start = html.indexOf('// ── GitHub-kiadásfigyelő');
const end = html.indexOf('// ── Init', start);
const SECTION = html.slice(start, end);

function load(fetchImpl) {
  const ctx = { API: '/api', fetch: fetchImpl || (async () => { throw new Error('no fetch'); }), console };
  vm.createContext(ctx);
  vm.runInContext(SECTION + '\n;globalThis.ghApplyResult = ghApplyResult; globalThis.ghSaveChecked = ghSaveChecked; globalThis.ghVersionCompare = ghVersionCompare; globalThis.ghApplyMac = ghApplyMac; globalThis.ghClearMac = ghClearMac; globalThis.ghLoadMac = ghLoadMac; globalThis.ghMacState = () => ({ ok: ghMacOk, size: ghMacByRepo.size }); globalThis.ghMacStep = ghMacStep;', ctx);
  return ctx;
}

const RESP = {
  latest: { tag: 'v3', date: '2026-10-01T00:00:00Z', url: 'u3' },
  releases: [
    { tag: 'v3', date: '2026-10-01T00:00:00Z', url: 'u3' },
    { tag: 'v2', date: '2025-01-10T00:00:00Z', url: 'u2' },
  ],
};

test('hiba utáni mentésből maradt elem (installedDate van, installedRelease nincs) a következő ellenőrzéskor kiinduló kiadást kap', () => {
  const { ghApplyResult } = load();
  const item = { url: 'https://github.com/a/b', installedDate: '2026-11-04' };
  ghApplyResult(item, RESP, '2020-01-01');
  assert.equal(item.installedDate, '2026-11-04');
  assert.equal(item.installedRelease, 'v3');
  assert.equal(item.releaseStatus, 'current');
});

function fakeServer(files) {
  const posted = {};
  const fetch = async (url, opts = {}) => {
    const f = decodeURIComponent(url.split('/jsondata/')[1]);
    if (opts.method === 'POST') {
      if (files[f] === 'FAIL') return { ok: false, status: 500, json: async () => ({}) };
      posted[f] = JSON.parse(opts.body);
      return { ok: true, status: 200, json: async () => ({ status: 'ok' }) };
    }
    return { ok: true, status: 200, json: async () => ({ data: structuredClone(files[f]) }) };
  };
  return { fetch, posted };
}

test('mentéskor a közben törölt elem nem kerül vissza, a közben írt showDate megmarad', async () => {
  // A futás elején betöltött másolat: 1, 2, 3 — közben a 2-t törölték, az 1 showDate-je változott
  const checked = [
    { id: 1, url: 'https://github.com/a/b', showDate: '', releaseStatus: 'newer', latestRelease: 'v3', releaseCheckedAt: 'T' },
    { id: 2, url: 'https://github.com/c/d', releaseStatus: 'current', releaseCheckedAt: 'T' },
    { id: 3, url: 'https://x' },
  ];
  const fresh = [{ id: 1, url: 'https://github.com/a/b', showDate: '2026-11-04' }, { id: 3, url: 'https://x' }];
  const srv = fakeServer({ 'w.json': fresh });
  const { ghSaveChecked } = load(srv.fetch);
  const res = await ghSaveChecked({ 'w.json': checked }, new Set(['w.json']));
  assert.deepEqual([...res.failed], []);  // vm-kontextus tömbje: másolat a realm-független összevetéshez
  assert.deepEqual(srv.posted['w.json'].map(i => i.id), [1, 3]);
  assert.equal(srv.posted['w.json'][0].showDate, '2026-11-04');
  assert.equal(srv.posted['w.json'][0].releaseStatus, 'newer');
  assert.equal(srv.posted['w.json'][0].latestRelease, 'v3');
});

test('sikertelen mentés a failed listába kerül, a többi fájl mentése folytatódik', async () => {
  const srv = fakeServer({ 'bad.json': 'FAIL', 'ok.json': [{ id: 1 }] });
  const { ghSaveChecked } = load(srv.fetch);
  // a FAIL fájl GET-je is kell: adjunk neki adatot
  const fetch = async (url, opts = {}) => {
    if (!opts.method && url.includes('bad.json')) return { ok: true, status: 200, json: async () => ({ data: [{ id: 1 }] }) };
    return srv.fetch(url, opts);
  };
  const ctx = load(fetch);
  const res = await ctx.ghSaveChecked(
    { 'bad.json': [{ id: 1, releaseStatus: 'newer', releaseCheckedAt: 'T' }], 'ok.json': [{ id: 1, releaseStatus: 'current', releaseCheckedAt: 'T' }] },
    new Set(['bad.json', 'ok.json']),
  );
  assert.deepEqual([...res.failed], ['bad.json']);
  assert.deepEqual([...res.saved], ['ok.json']);
  assert.equal(srv.posted['ok.json'][0].releaseStatus, 'current');
});


// ── Mac-leltár: telepített verzió mint kiinduló kiadás ─────────────────────

test('ghVersionCompare: v-előtag, kiegészítés nullával, nem összevethető', () => {
  const { ghVersionCompare } = load();
  assert.equal(ghVersionCompare('v1.2', '1.2.0'), 0);
  assert.equal(ghVersionCompare('1.10', '1.9'), 1);
  assert.equal(ghVersionCompare('0.41.0', 'v0.42.0'), -1);
  assert.equal(ghVersionCompare('2024-10', '1.0'), null);
});

test('ghApplyMac: a Mac-verzióhoz hasonlít', () => {
  const { ghApplyMac } = load();
  const base = { url: 'https://github.com/storytold/artcraft', latestRelease: 'v0.42.0', releaseStatus: 'current' };
  const a = { ...base };
  ghApplyMac(a, { version: '0.41.0', source: 'app' });
  assert.equal(a.installedRelease, '0.41.0');
  assert.equal(a.installedSource, 'mac');
  assert.equal(a.installedReleaseDate, '');
  assert.equal(a.releaseStatus, 'newer');
  const b = { ...base };
  ghApplyMac(b, { version: '0.42.0' });
  assert.equal(b.releaseStatus, 'current');
  const c = { ...base };
  ghApplyMac(c, { version: '0.43.0' });
  assert.equal(c.releaseStatus, 'current');
  const d = { ...base, latestRelease: 'nightly-2026' };
  ghApplyMac(d, { version: '0.41.0' });
  assert.equal(d.releaseStatus, 'newer');
  const e = { ...base, latestRelease: '', releaseStatus: 'no-release' };
  ghApplyMac(e, { version: '0.41.0' });
  assert.equal(e.releaseStatus, 'no-release');
});

test('ghClearMac után a dátumos kiinduló kiadás tér vissza; nem Mac-forrású elemet nem bánt', () => {
  const { ghClearMac, ghApplyResult } = load();
  const item = { url: 'https://github.com/a/b', installedDate: '2025-06-01', installedRelease: '9.9.9',
    installedReleaseDate: '', installedSource: 'mac' };
  ghClearMac(item);
  assert.equal(item.installedSource, undefined);
  ghApplyResult(item, RESP, '2025-06-01');
  assert.equal(item.installedRelease, 'v2');
  assert.equal(item.releaseStatus, 'newer');
  const other = { installedRelease: 'v2', installedReleaseDate: 'x' };
  ghClearMac(other);
  assert.equal(other.installedRelease, 'v2');
});

test('ghSaveChecked: a Mac-forrás törlése a fájlba is átmegy', async () => {
  const onDisk = [{ id: 1, url: 'https://github.com/a/b', installedRelease: '9.9.9', installedSource: 'mac',
    installedReleaseDate: '', releaseStatus: 'current' }];
  const srv = fakeServer({ 'w.json': onDisk });
  const ctx = load(srv.fetch);
  const checked = [{ id: 1, url: 'https://github.com/a/b', installedRelease: 'v2', installedReleaseDate: '2025-01-10T00:00:00Z',
    releaseStatus: 'newer', releaseCheckedAt: '2026-11-04T10:00:00Z' }];
  await ctx.ghSaveChecked({ 'w.json': checked }, new Set(['w.json']));
  const saved = srv.posted['w.json'][0];
  assert.equal(saved.installedRelease, 'v2');
  assert.equal('installedSource' in saved, false);
});


test('ghMacStep: hibás leltárnál a Mac-alap marad; verzió nélküli program nem lesz alap', () => {
  const { ghMacStep } = load();
  const item = { url: 'https://github.com/a/b', installedRelease: '1.0', installedSource: 'mac', installedReleaseDate: '' };
  ghMacStep(item, RESP, '2020-01-01', null, false);
  assert.equal(item.installedRelease, '1.0');
  assert.equal(item.installedSource, 'mac');
  assert.equal(item.latestRelease, 'v3');
  assert.equal(item.releaseStatus, 'newer');
  const item2 = { url: 'https://github.com/a/b', installedDate: '2025-06-01' };
  ghMacStep(item2, RESP, '2025-06-01', { version: null }, true);
  assert.equal(item2.installedSource, undefined);
  assert.equal(item2.installedRelease, 'v2');
});

