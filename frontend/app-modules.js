/**
 * app-modules.js — Parancsok + Útvonalak modulok
 * Kiegészíti az app.js-t, azt nem módosítja.
 * Adattárolás: data/Parancsok/<csoport>/kartyalist*.json, data/Utvonalak/<csoport>/kartyalist*.json
 */

const API_BASE = location.hostname === 'localhost' ? 'http://localhost:5001/api' : '/api';

// ── Felület váltás ────────────────────────────────────────────────────────────
let currentSurface = 'gallery';

function showSurface(surface) {
  currentSurface = surface;
  const home      = document.getElementById('home-view');
  const gallery   = document.getElementById('app-layout');
  const scripts   = document.getElementById('parancsok-view');
  const paths     = document.getElementById('utvonalak-view');
  const adatok    = document.getElementById('adatok-view');
  const rustdesk  = document.getElementById('rustdesk-view');
  const programok = document.getElementById('programok-view');

  home.classList.toggle('hidden',       surface !== 'home');
  gallery.classList.toggle('hidden',    surface !== 'gallery');
  scripts.classList.toggle('hidden',    surface !== 'scripts');
  paths.classList.toggle('hidden',      surface !== 'paths');
  adatok?.classList.toggle('hidden',    surface !== 'adatok');
  rustdesk?.classList.toggle('hidden',  surface !== 'rustdesk');
  programok?.classList.toggle('hidden', surface !== 'programok');

  // Tab kiemelés
  document.querySelectorAll('.nav-tab').forEach(t => t.classList.remove('active'));
  const tabMap = { gallery: 'sidebar-toggle', scripts: 'btn-parancsok', paths: 'btn-utvonalak', adatok: 'btn-adatok', rustdesk: 'btn-rustdesk', programok: 'btn-programok' };
  if (tabMap[surface]) document.getElementById(tabMap[surface])?.classList.add('active');

  // Modul nézetben a másik modul nav gombjait elrejtjük
  document.getElementById('btn-utvonalak')?.classList.toggle('hidden', surface === 'scripts');
  document.getElementById('btn-parancsok')?.classList.toggle('hidden', surface === 'paths');

  if (surface === 'scripts')   _loadScripts().then(() => renderScriptsList());
  if (surface === 'paths')     _loadPaths().then(() => renderPathsList());
  if (surface === 'adatok')    _loadAdatok().then(() => renderAdatokList());
  if (surface === 'rustdesk')  rdLoad();
  if (surface === 'programok') _loadPrograms().then(() => renderProgramsList());
}

// Képek tab: ha más felületen vagyunk, visszavált galériára
document.getElementById('sidebar-toggle').addEventListener('click', () => {
  if (currentSurface !== 'gallery') {
    showSurface('gallery');
    const sidebar = document.getElementById('sidebar');
    if (sidebar) sidebar.classList.remove('collapsed');
  }
});

// ── Segédfüggvények ───────────────────────────────────────────────────────────
function _esc(s) {
  return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
}

function _fmtDate(iso) {
  if (!iso) return '—';
  try {
    const d = new Date(iso);
    return d.toLocaleDateString('hu-HU') + ' ' + d.toLocaleTimeString('hu-HU', {hour:'2-digit',minute:'2-digit'});
  } catch { return iso; }
}

function modToast(msg, type = 'ok') {
  const el = document.getElementById('mod-toast');
  if (!el) return;
  el.textContent = msg;
  el.className = `mod-toast-show mod-toast-${type}`;
  clearTimeout(el._t);
  el._t = setTimeout(() => { el.className = ''; }, 2500);
}

function _copyToClipboard(text, onSuccess) {
  if (navigator.clipboard && window.isSecureContext !== false) {
    navigator.clipboard.writeText(text).then(onSuccess).catch(() => _fallbackCopy(text, onSuccess));
  } else {
    _fallbackCopy(text, onSuccess);
  }
}

function _fallbackCopy(text, onSuccess) {
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.style.position = 'fixed';
  ta.style.opacity = '0';
  document.body.appendChild(ta);
  ta.focus();
  ta.select();
  try {
    document.execCommand('copy');
    if (onSuccess) onSuccess();
  } catch (e) {
    console.error('Clipboard fallback failed', e);
  }
  document.body.removeChild(ta);
}

// ── API segéd ─────────────────────────────────────────────────────────────────
async function _apiGet(path) {
  const r = await fetch(API_BASE + path);
  if (!r.ok) throw new Error(r.status);
  return r.json();
}

async function _apiPut(path, body) {
  const r = await fetch(API_BASE + path, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!r.ok) throw new Error(r.status);
  return r.json();
}

async function _apiDelete(path) {
  const r = await fetch(API_BASE + path, { method: 'DELETE' });
  if (!r.ok) throw new Error(r.status);
  return r.json();
}

// ══════════════════════════════════════════════════════════════════════════════
// PARANCSOK MODUL
// ══════════════════════════════════════════════════════════════════════════════
const SCRIPT_GROUP_META = {
  'Mac-Script':   { icon: '🍎', badge: 'badge-mac',  label: 'Mac' },
  'Win-Script':   { icon: '🪟', badge: 'badge-win',  label: 'Win' },
  'Munka-Script': { icon: '💼', badge: 'badge-work', label: 'Munka' },
};

let scripts = [];
let currentScriptId = null;  // uuid értéke

async function _loadScripts() {
  try {
    const groups = ['Mac-Script', 'Win-Script', 'Munka-Script'];
    const results = await Promise.all(groups.map(g => _apiGet(`/scripts/${g}`)));
    scripts = groups.flatMap((g, i) => results[i].map(s => ({ ...s, group: g })));
  } catch { scripts = []; modToast('Scriptek betöltési hiba!', 'err'); }
}

async function _apiSaveScript(s) {
  try { return await _apiPut(`/scripts/${s.group}/${s.uuid}`, s); }
  catch { modToast('Mentési hiba!', 'err'); throw new Error('save failed'); }
}

async function _apiDeleteScript(s) {
  try { await _apiDelete(`/scripts/${s.group}/${s.uuid}`); }
  catch { modToast('Törlési hiba!', 'err'); throw new Error('delete failed'); }
}

function renderScriptsList(filterQ = '') {
  const listEl = document.getElementById('scripts-list');
  if (!listEl) return;
  const q = filterQ.toLowerCase();
  const groups = ['Mac-Script', 'Win-Script', 'Munka-Script'];

  listEl.innerHTML = groups.map(group => {
    const meta = SCRIPT_GROUP_META[group];
    const items = scripts.filter(s =>
      s.group === group &&
      (!q || (s.name||'').toLowerCase().includes(q) || (s.description||'').toLowerCase().includes(q))
    );
    const isOpen = !q
      ? (group === _currentScriptGroup() || group === 'Mac-Script')
      : items.length > 0;

    return `<div class="mod-group ${isOpen?'open':''}" id="sg-${group.replace(/-/g,'_')}">
      <div class="mod-group-header ${isOpen?'open':''}" onclick="toggleScriptGroup('${group}')">
        <span class="mod-group-icon">${meta.icon}</span>
        <span class="mod-group-name">${group}</span>
        <span class="mod-group-count">${items.length}</span>
        <span class="mod-group-arrow">▶</span>
      </div>
      <div class="mod-group-items">
        ${items.map(s => `
          <div class="mod-item ${s.uuid===currentScriptId?'active':''}" onclick="selectScript('${s.uuid}')">
            <span class="mod-item-name">${_esc(s.name||s.uuid)}</span>
            <span class="mod-item-type ${meta.badge}">${meta.label}</span>
          </div>`).join('')}
        ${items.length===0 ? `<div class="mod-empty">${q?'Nincs találat.':'Nincs script.'}</div>` : ''}
      </div>
    </div>`;
  }).join('');
}

function _currentScriptGroup() {
  const s = scripts.find(s => s.uuid === currentScriptId);
  return s ? s.group : 'Mac-Script';
}

function toggleScriptGroup(group) {
  const el = document.getElementById(`sg-${group.replace(/-/g,'_')}`);
  if (!el) return;
  el.classList.toggle('open');
  el.querySelector('.mod-group-header')?.classList.toggle('open');
}

function selectScript(uuid) {
  currentScriptId = uuid;
  const s = scripts.find(s => s.uuid === uuid);
  if (!s) return;
  renderScriptsList(document.getElementById('script-search-input')?.value || '');

  const meta = SCRIPT_GROUP_META[s.group];
  const badge = document.getElementById('script-badge');
  if (badge) { badge.className = `script-badge ${meta.badge}`; badge.textContent = meta.label; }
  document.getElementById('script-name-input').value = s.name || '';
  document.getElementById('script-meta').textContent = 'Módosítva: ' + _fmtDate(s.dateupdate);
  document.getElementById('script-id-display').textContent = '#' + s.uuid;
  document.getElementById('desc-textarea').value = s.description || '';
  setDescMode('edit');
  document.getElementById('lang-select').value = s.lang || 'bash';
  if (s.code) {
    document.getElementById('code-textarea').value = s.code;
    setCodeMode('edit');
  } else if (s.files?.[0]?.filePath) {
    document.getElementById('code-textarea').value = '';
    setCodeMode('edit');
    _apiGet('/readfile?path=' + encodeURIComponent(s.files[0].filePath))
      .then(fd => { document.getElementById('code-textarea').value = fd.content || ''; })
      .catch(() => {});
  } else {
    document.getElementById('code-textarea').value = '';
    setCodeMode('edit');
  }

  // Fájl mezők feltöltése
  for (let i = 1; i <= 3; i++) {
    const f = s.files?.[i - 1] || {};
    const nameEl = document.getElementById(`edit-file${i}-name`);
    const pathEl = document.getElementById(`edit-file${i}-path`);
    if (nameEl) nameEl.value = f.fileName || '';
    if (pathEl) pathEl.value = f.filePath || '';
  }

  _renderFileTabs(s);

  document.getElementById('script-welcome').classList.add('hidden');
  document.getElementById('script-editor-view').classList.remove('hidden');
  document.getElementById('script-saved-indicator').classList.remove('show');
}

function setDescMode(mode) {
  const ta      = document.getElementById('desc-textarea');
  const display = document.getElementById('desc-display');
  const editBtn = document.getElementById('desc-edit-btn');
  if (!ta || !display) return;
  if (mode === 'edit') {
    ta.classList.remove('hidden'); display.classList.add('hidden');
    editBtn?.classList.add('active');
  } else {
    display.innerHTML = (ta.value||'').split('\n').map(l => l.trim() ? `<p>${_esc(l)}</p>` : '').join('');
    ta.classList.add('hidden'); display.classList.remove('hidden');
    editBtn?.classList.remove('active');
  }
}

function setCodeMode(mode) {
  const ta      = document.getElementById('code-textarea');
  const display = document.getElementById('code-display');
  const editBtn = document.getElementById('code-edit-btn');
  const viewBtn = document.getElementById('code-view-btn');
  if (!ta || !display) return;
  if (mode === 'edit') {
    ta.classList.remove('hidden'); display.classList.add('hidden');
    editBtn?.classList.add('active'); viewBtn?.classList.remove('active');
  } else {
    const lang = document.getElementById('lang-select')?.value || 'bash';
    const hl = window.hljs
      ? hljs.highlight(ta.value, { language: lang, ignoreIllegals: true }).value
      : _esc(ta.value);
    document.getElementById('code-highlighted').innerHTML = hl;
    ta.classList.add('hidden'); display.classList.remove('hidden');
    editBtn?.classList.remove('active'); viewBtn?.classList.add('active');
  }
}

async function saveScript() {
  if (!currentScriptId) return;
  const idx = scripts.findIndex(s => s.uuid === currentScriptId);
  if (idx < 0) return;
  scripts[idx].name        = document.getElementById('script-name-input').value.trim() || scripts[idx].name;
  scripts[idx].description = document.getElementById('desc-textarea').value;
  scripts[idx].code        = document.getElementById('code-textarea').value;
  scripts[idx].lang        = document.getElementById('lang-select').value;
  scripts[idx].files = [1, 2, 3].map(i => ({
    fileName: document.getElementById(`edit-file${i}-name`)?.value.trim() || '',
    filePath: document.getElementById(`edit-file${i}-path`)?.value.trim() || '',
    datefile: scripts[idx].files?.[i - 1]?.datefile || '',
  }));
  try {
    const saved = await _apiSaveScript(scripts[idx]);
    scripts[idx].dateupdate = saved.dateupdate || scripts[idx].dateupdate;
  } catch { return; }
  document.getElementById('script-meta').textContent = 'Módosítva: ' + _fmtDate(scripts[idx].dateupdate);
  renderScriptsList(document.getElementById('script-search-input')?.value || '');
  const ind = document.getElementById('script-saved-indicator');
  ind.classList.add('show');
  setTimeout(() => ind.classList.remove('show'), 2000);
  modToast('💾 Mentve!', 'ok');
}

function copyScript() {
  _copyToClipboard(document.getElementById('code-textarea').value, () => modToast('📋 Vágólapra másolva!', 'ok'));
}

async function deleteScript() {
  if (!currentScriptId) return;
  const s = scripts.find(s => s.uuid === currentScriptId);
  if (!confirm(`Törlöd: "${s?.name}"?`)) return;
  try { await _apiDeleteScript(s); } catch { return; }
  scripts = scripts.filter(s => s.uuid !== currentScriptId);
  currentScriptId = null;
  document.getElementById('script-editor-view').classList.add('hidden');
  document.getElementById('script-welcome').classList.remove('hidden');
  renderScriptsList();
  modToast('🗑 Törölve!', 'ok');
}

function openNewScriptModal() {
  document.getElementById('new-script-modal').classList.add('open');
  document.getElementById('ns-name').focus();
}
function closeNewScriptModal() { document.getElementById('new-script-modal').classList.remove('open'); }

async function createScript() {
  const name = document.getElementById('ns-name').value.trim();
  if (!name) { modToast('Add meg a kártya nevét!', 'warn'); return; }
  const dateStr = new Date().toISOString().split('T')[0];
  const group = document.getElementById('ns-group').value;
  const kartya = SCRIPT_GROUP_META[group]?.label || group;
  const uuid = String(Date.now());
  const s = {
    uuid,
    group,
    kartya,
    name,
    lang: document.getElementById('ns-lang').value,
    description: document.getElementById('ns-desc').value.trim(),
    code: '',
    tipus: [
      { uid: '1', tipustype: document.getElementById('ns-tipus1').value.trim() },
      { uid: '2', tipustype: document.getElementById('ns-tipus2').value.trim() },
      { uid: '3', tipustype: document.getElementById('ns-tipus3').value.trim() },
    ],
    files: [
      { fileName: document.getElementById('ns-file1-name').value.trim(), filePath: document.getElementById('ns-file1-path').value.trim(), datefile: '' },
      { fileName: document.getElementById('ns-file2-name').value.trim(), filePath: document.getElementById('ns-file2-path').value.trim(), datefile: '' },
      { fileName: document.getElementById('ns-file3-name').value.trim(), filePath: document.getElementById('ns-file3-path').value.trim(), datefile: '' },
    ],
    comment: document.getElementById('ns-desc').value.trim(),
    datecrate: dateStr,
    dateupdate: dateStr,
  };
  try {
    const saved = await _apiSaveScript(s);
    s.dateupdate = saved.dateupdate || s.dateupdate;
    scripts.push(s);
  } catch { return; }
  closeNewScriptModal();
  ['ns-name','ns-desc','ns-tipus1','ns-tipus2','ns-tipus3',
   'ns-file1-name','ns-file1-path','ns-file2-name','ns-file2-path',
   'ns-file3-name','ns-file3-path'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.value = '';
  });
  renderScriptsList();
  selectScript(s.uuid);
  modToast('✅ Kártya létrehozva!', 'ok');
}

// ══════════════════════════════════════════════════════════════════════════════
// ÚTVONALAK MODUL
// ══════════════════════════════════════════════════════════════════════════════
const PATH_GROUP_META = {
  'Mac':     { icon: '🍎', badge: 'badge-mac2', label: 'Mac' },
  'NAS':     { icon: '🏠', badge: 'badge-nas',  label: 'NAS' },
  'Windows': { icon: '🪟', badge: 'badge-win2', label: 'Win' },
};

let paths = [];
let currentPathId = null;  // uuid értéke
let currentPathTags = [];

async function _loadPaths() {
  try {
    const groups = ['Mac', 'NAS', 'Windows'];
    const results = await Promise.all(groups.map(g => _apiGet(`/paths/${g}`)));
    paths = groups.flatMap((g, i) => results[i].map(p => ({ ...p, group: g })));
  } catch { paths = []; modToast('Útvonalak betöltési hiba!', 'err'); }
}

async function _apiSavePath(p) {
  try { return await _apiPut(`/paths/${p.group}/${p.uuid}`, p); }
  catch { modToast('Mentési hiba!', 'err'); throw new Error('save failed'); }
}

async function _apiDeletePath(p) {
  try { await _apiDelete(`/paths/${p.group}/${p.uuid}`); }
  catch { modToast('Törlési hiba!', 'err'); throw new Error('delete failed'); }
}

function renderPathsList(filterQ = '') {
  const listEl = document.getElementById('paths-list');
  if (!listEl) return;
  const q = filterQ.toLowerCase();
  const groups = ['Mac', 'NAS', 'Windows'];

  listEl.innerHTML = groups.map(group => {
    const meta = PATH_GROUP_META[group];
    const items = paths.filter(p =>
      p.group === group &&
      (!q || (p.name||'').toLowerCase().includes(q) ||
             (p.path||'').toLowerCase().includes(q) ||
             (p.note||'').toLowerCase().includes(q) ||
             (p.tags||[]).some(t => t.toLowerCase().includes(q)))
    );
    const isOpen = !q || items.length > 0;

    return `<div class="mod-group ${isOpen?'open':''}" id="pg-${group}">
      <div class="mod-group-header ${isOpen?'open':''}" onclick="togglePathGroup('${group}')">
        <span class="mod-group-icon">${meta.icon}</span>
        <span class="mod-group-name">${group}</span>
        <span class="mod-group-count">${items.length}</span>
        <span class="mod-group-arrow">▶</span>
      </div>
      <div class="mod-group-items">
        ${items.map(p => `
          <div class="mod-item ${p.uuid===currentPathId?'active':''}" onclick="selectPath('${p.uuid}')">
            <span class="mod-item-name">${_esc(p.name||p.uuid)}</span>
            <span class="mod-item-type ${meta.badge}">${meta.label}</span>
          </div>`).join('')}
        ${items.length===0 ? `<div class="mod-empty">${q?'Nincs találat.':'Nincs útvonal.'}</div>` : ''}
      </div>
    </div>`;
  }).join('');
}

function togglePathGroup(group) {
  const el = document.getElementById(`pg-${group}`);
  if (!el) return;
  el.classList.toggle('open');
  el.querySelector('.mod-group-header')?.classList.toggle('open');
}

function selectPath(uuid) {
  currentPathId = uuid;
  const p = paths.find(p => p.uuid === uuid);
  if (!p) return;
  renderPathsList(document.getElementById('path-search-input')?.value || '');

  const meta = PATH_GROUP_META[p.group];
  const badge = document.getElementById('path-system-badge');
  if (badge) { badge.className = `path-system-badge ${meta.badge}`; badge.textContent = meta.label; }

  document.getElementById('path-name-input').value = p.name || '';
  document.getElementById('path-id-display').textContent = '#' + p.uuid;
  document.getElementById('path-meta').textContent = 'Módosítva: ' + _fmtDate(p.dateupdate);
  document.getElementById('path-value-input').value = p.path || '';
  document.getElementById('path-note-input').value = p.note || '';

  const finderBtn = document.getElementById('finder-btn');
  if (finderBtn) finderBtn.style.display = p.group === 'Windows' ? 'none' : '';

  currentPathTags = [...(p.tags || [])];
  _renderTags();

  document.getElementById('path-welcome').classList.add('hidden');
  document.getElementById('path-editor-view').classList.remove('hidden');
  document.getElementById('path-saved-indicator').classList.remove('show');
}

function _renderTags() {
  const wrap     = document.getElementById('path-tags-wrap');
  const addInput = document.getElementById('tag-add-input');
  if (!wrap || !addInput) return;
  wrap.innerHTML = '';
  currentPathTags.forEach((tag, idx) => {
    const span = document.createElement('span');
    span.className = 'path-tag';
    span.innerHTML = `${_esc(tag)} <button class="tag-del" onclick="removeTag(${idx})">×</button>`;
    wrap.appendChild(span);
  });
  wrap.appendChild(addInput);
}

function removeTag(idx) {
  currentPathTags.splice(idx, 1);
  _renderTags();
}

async function savePath() {
  if (!currentPathId) return;
  const idx = paths.findIndex(p => p.uuid === currentPathId);
  if (idx < 0) return;
  paths[idx].name = document.getElementById('path-name-input').value.trim() || paths[idx].name;
  paths[idx].path = document.getElementById('path-value-input').value.trim();
  paths[idx].note = document.getElementById('path-note-input').value;
  paths[idx].tags = [...currentPathTags];
  try {
    const saved = await _apiSavePath(paths[idx]);
    paths[idx].dateupdate = saved.dateupdate || paths[idx].dateupdate;
  } catch { return; }
  document.getElementById('path-meta').textContent = 'Módosítva: ' + _fmtDate(paths[idx].dateupdate);
  renderPathsList(document.getElementById('path-search-input')?.value || '');
  const ind = document.getElementById('path-saved-indicator');
  ind.classList.add('show');
  setTimeout(() => ind.classList.remove('show'), 2000);
  modToast('💾 Mentve!', 'ok');
}

function copyPathValue() {
  const val = document.getElementById('path-value-input').value;
  if (!val) { modToast('Nincs útvonal!', 'warn'); return; }
  _copyToClipboard(val, () => modToast('📋 Útvonal másolva!', 'ok'));
}

function openInFinder() {
  const val = document.getElementById('path-value-input').value;
  if (!val) { modToast('Nincs útvonal!', 'warn'); return; }
  modToast('🔍 ' + val, 'ok');
}

async function deletePath() {
  if (!currentPathId) return;
  const p = paths.find(p => p.uuid === currentPathId);
  if (!confirm(`Törlöd: "${p?.name}"?`)) return;
  try { await _apiDeletePath(p); } catch { return; }
  paths = paths.filter(p => p.uuid !== currentPathId);
  currentPathId = null;
  document.getElementById('path-editor-view').classList.add('hidden');
  document.getElementById('path-welcome').classList.remove('hidden');
  renderPathsList();
  modToast('🗑 Törölve!', 'ok');
}

function openNewPathModal() {
  document.getElementById('new-path-modal').classList.add('open');
  document.getElementById('np-name').focus();
}
function closeNewPathModal() { document.getElementById('new-path-modal').classList.remove('open'); }

async function createPath() {
  const name = document.getElementById('np-name').value.trim();
  if (!name) { modToast('Add meg az útvonal nevét!', 'warn'); return; }
  const dateStr = new Date().toISOString().split('T')[0];
  const group = document.getElementById('np-group').value;
  const uuid = String(Date.now());
  const p = {
    uuid,
    group,
    kartya: group,
    name,
    path: document.getElementById('np-path').value.trim(),
    note: document.getElementById('np-note').value.trim(),
    tags: [],
    datecrate: dateStr,
    dateupdate: dateStr,
  };
  try {
    const saved = await _apiSavePath(p);
    p.dateupdate = saved.dateupdate || p.dateupdate;
    paths.push(p);
  } catch { return; }
  closeNewPathModal();
  document.getElementById('np-name').value = '';
  document.getElementById('np-path').value = '';
  document.getElementById('np-note').value = '';
  renderPathsList();
  selectPath(p.uuid);
  modToast('✅ Útvonal létrehozva!', 'ok');
}

// ══════════════════════════════════════════════════════════════════════════════
// TELEPÍTETT PROGRAMOK MODUL
// ══════════════════════════════════════════════════════════════════════════════
const PROGRAM_GROUP_META = {
  'Mac':     { icon: '🍎', badge: 'badge-mac2', label: 'Mac' },
  'NAS':     { icon: '🏠', badge: 'badge-nas',  label: 'NAS' },
  'Windows': { icon: '🪟', badge: 'badge-win2', label: 'Win' },
};

let programs = [];
let currentProgramId = null;  // uuid értéke
let currentProgramTags = [];
let newProgramImageFile = null;

function _programImageUrl(p) {
  return p?.image ? `${API_BASE}/image/${p.image}` : '';
}

async function _loadPrograms() {
  try {
    const groups = ['Mac', 'NAS', 'Windows'];
    const results = await Promise.all(groups.map(g => _apiGet(`/programok/${g}`)));
    programs = groups.flatMap((g, i) => results[i].map(p => ({ ...p, group: g })));
  } catch { programs = []; modToast('Programok betöltési hiba!', 'err'); }
}

async function _apiSaveProgram(p) {
  try { return await _apiPut(`/programok/${p.group}/${p.uuid}`, p); }
  catch { modToast('Mentési hiba!', 'err'); throw new Error('save failed'); }
}

async function _apiDeleteProgram(p) {
  try { await _apiDelete(`/programok/${p.group}/${p.uuid}`); }
  catch { modToast('Törlési hiba!', 'err'); throw new Error('delete failed'); }
}

function renderProgramsList(filterQ = '') {
  const listEl = document.getElementById('programs-list');
  if (!listEl) return;
  const q = filterQ.toLowerCase();
  const groups = ['Mac', 'NAS', 'Windows'];

  listEl.innerHTML = groups.map(group => {
    const meta = PROGRAM_GROUP_META[group];
    const items = programs.filter(p =>
      p.group === group &&
      (!q || (p.name||'').toLowerCase().includes(q) ||
             (p.path||'').toLowerCase().includes(q) ||
             (p.note||'').toLowerCase().includes(q) ||
             (p.tags||[]).some(t => t.toLowerCase().includes(q)))
    );
    const isOpen = !q || items.length > 0;

    return `<div class="mod-group ${isOpen?'open':''}" id="prg-${group}">
      <div class="mod-group-header ${isOpen?'open':''}" onclick="toggleProgramGroup('${group}')">
        <span class="mod-group-icon">${meta.icon}</span>
        <span class="mod-group-name">${group}</span>
        <span class="mod-group-count">${items.length}</span>
        <span class="mod-group-arrow">▶</span>
      </div>
      <div class="mod-group-items">
        ${items.map(p => `
          <div class="mod-item ${p.uuid===currentProgramId?'active':''}" onclick="selectProgram('${p.uuid}')">
            ${p.image ? `<img src="${_programImageUrl(p)}" alt="" style="width:18px;height:18px;border-radius:4px;object-fit:cover;margin-right:6px;vertical-align:middle;" />` : ''}
            <span class="mod-item-name">${_esc(p.name||p.uuid)}</span>
            <span class="mod-item-type ${meta.badge}">${meta.label}</span>
          </div>`).join('')}
        ${items.length===0 ? `<div class="mod-empty">${q?'Nincs találat.':'Nincs program.'}</div>` : ''}
      </div>
    </div>`;
  }).join('');
}

function toggleProgramGroup(group) {
  const el = document.getElementById(`prg-${group}`);
  if (!el) return;
  el.classList.toggle('open');
  el.querySelector('.mod-group-header')?.classList.toggle('open');
}

function selectProgram(uuid) {
  currentProgramId = uuid;
  const p = programs.find(p => p.uuid === uuid);
  if (!p) return;
  renderProgramsList(document.getElementById('program-search-input')?.value || '');

  const meta = PROGRAM_GROUP_META[p.group];
  const badge = document.getElementById('program-system-badge');
  if (badge) { badge.className = `path-system-badge ${meta.badge}`; badge.textContent = meta.label; }

  document.getElementById('program-name-input').value = p.name || '';
  document.getElementById('program-id-display').textContent = '#' + p.uuid;
  document.getElementById('program-meta').textContent = 'Módosítva: ' + _fmtDate(p.dateupdate);
  document.getElementById('program-value-input').value = p.path || '';
  document.getElementById('program-note-input').value = p.note || '';
  _renderProgramImage(p);

  currentProgramTags = [...(p.tags || [])];
  _renderProgramTags();

  document.getElementById('program-welcome').classList.add('hidden');
  document.getElementById('program-editor-view').classList.remove('hidden');
  document.getElementById('program-saved-indicator').classList.remove('show');
}

function _renderProgramImage(p) {
  const preview = document.getElementById('program-image-preview');
  const removeBtn = document.getElementById('program-image-remove-btn');
  if (!preview) return;
  if (p.image) {
    preview.src = _programImageUrl(p);
    preview.classList.remove('hidden');
    removeBtn?.classList.remove('hidden');
  } else {
    preview.src = '';
    preview.classList.add('hidden');
    removeBtn?.classList.add('hidden');
  }
}

async function uploadProgramImage(file) {
  if (!currentProgramId || !file) return;
  const idx = programs.findIndex(p => p.uuid === currentProgramId);
  if (idx < 0) return;
  const fd = new FormData();
  fd.append('image', file);
  try {
    const r = await fetch(`${API_BASE}/programok/${programs[idx].group}/${programs[idx].uuid}/image`, { method: 'POST', body: fd });
    if (!r.ok) throw new Error('upload failed');
    const saved = await r.json();
    programs[idx] = { ...programs[idx], ...saved };
  } catch { modToast('Kép feltöltési hiba!', 'err'); return; }
  _renderProgramImage(programs[idx]);
  renderProgramsList(document.getElementById('program-search-input')?.value || '');
  modToast('🖼 Kép feltöltve!', 'ok');
}

async function removeProgramImage() {
  if (!currentProgramId) return;
  const idx = programs.findIndex(p => p.uuid === currentProgramId);
  if (idx < 0) return;
  try {
    const r = await fetch(`${API_BASE}/programok/${programs[idx].group}/${programs[idx].uuid}/image`, { method: 'DELETE' });
    if (!r.ok) throw new Error('delete failed');
    const saved = await r.json();
    programs[idx] = { ...programs[idx], ...saved };
  } catch { modToast('Kép törlési hiba!', 'err'); return; }
  _renderProgramImage(programs[idx]);
  renderProgramsList(document.getElementById('program-search-input')?.value || '');
  modToast('🗑 Kép törölve!', 'ok');
}

function _renderProgramTags() {
  const wrap     = document.getElementById('program-tags-wrap');
  const addInput = document.getElementById('program-tag-add-input');
  if (!wrap || !addInput) return;
  wrap.innerHTML = '';
  currentProgramTags.forEach((tag, idx) => {
    const span = document.createElement('span');
    span.className = 'path-tag';
    span.innerHTML = `${_esc(tag)} <button class="tag-del" onclick="removeProgramTag(${idx})">×</button>`;
    wrap.appendChild(span);
  });
  wrap.appendChild(addInput);
}

function removeProgramTag(idx) {
  currentProgramTags.splice(idx, 1);
  _renderProgramTags();
}

async function saveProgram() {
  if (!currentProgramId) return;
  const idx = programs.findIndex(p => p.uuid === currentProgramId);
  if (idx < 0) return;
  programs[idx].name = document.getElementById('program-name-input').value.trim() || programs[idx].name;
  programs[idx].path = document.getElementById('program-value-input').value.trim();
  programs[idx].note = document.getElementById('program-note-input').value;
  programs[idx].tags = [...currentProgramTags];
  try {
    const saved = await _apiSaveProgram(programs[idx]);
    programs[idx].dateupdate = saved.dateupdate || programs[idx].dateupdate;
  } catch { return; }
  document.getElementById('program-meta').textContent = 'Módosítva: ' + _fmtDate(programs[idx].dateupdate);
  renderProgramsList(document.getElementById('program-search-input')?.value || '');
  const ind = document.getElementById('program-saved-indicator');
  ind.classList.add('show');
  setTimeout(() => ind.classList.remove('show'), 2000);
  modToast('💾 Mentve!', 'ok');
}

function copyProgramValue() {
  const val = document.getElementById('program-value-input').value;
  if (!val) { modToast('Nincs útvonal!', 'warn'); return; }
  _copyToClipboard(val, () => modToast('📋 Útvonal másolva!', 'ok'));
}

async function deleteProgram() {
  if (!currentProgramId) return;
  const p = programs.find(p => p.uuid === currentProgramId);
  if (!confirm(`Törlöd: "${p?.name}"?`)) return;
  try { await _apiDeleteProgram(p); } catch { return; }
  programs = programs.filter(p => p.uuid !== currentProgramId);
  currentProgramId = null;
  document.getElementById('program-editor-view').classList.add('hidden');
  document.getElementById('program-welcome').classList.remove('hidden');
  renderProgramsList();
  modToast('🗑 Törölve!', 'ok');
}

function openNewProgramModal() {
  document.getElementById('new-program-modal').classList.add('open');
  document.getElementById('npr-name').focus();
}
function closeNewProgramModal() {
  document.getElementById('new-program-modal').classList.remove('open');
  newProgramImageFile = null;
  const imgInput = document.getElementById('npr-image');
  if (imgInput) imgInput.value = '';
  document.getElementById('npr-image-preview')?.classList.add('hidden');
}

async function createProgram() {
  const name = document.getElementById('npr-name').value.trim();
  if (!name) { modToast('Add meg a program nevét!', 'warn'); return; }
  const dateStr = new Date().toISOString().split('T')[0];
  const group = document.getElementById('npr-group').value;
  const uuid = String(Date.now());
  const p = {
    uuid,
    group,
    kartya: group,
    name,
    path: document.getElementById('npr-path').value.trim(),
    note: document.getElementById('npr-note').value.trim(),
    tags: [],
    datecrate: dateStr,
    dateupdate: dateStr,
  };
  try {
    const saved = await _apiSaveProgram(p);
    p.dateupdate = saved.dateupdate || p.dateupdate;
    programs.push(p);
  } catch { return; }
  const imageFile = newProgramImageFile;
  closeNewProgramModal();
  document.getElementById('npr-name').value = '';
  document.getElementById('npr-path').value = '';
  document.getElementById('npr-note').value = '';
  renderProgramsList();
  selectProgram(p.uuid);
  if (imageFile) await uploadProgramImage(imageFile);
  modToast('✅ Program létrehozva!', 'ok');
}

// ── Esemény kötések ───────────────────────────────────────────────────────────
document.getElementById('new-script-btn')?.addEventListener('click', openNewScriptModal);
document.getElementById('cancel-new-script')?.addEventListener('click', closeNewScriptModal);
document.getElementById('new-script-modal')?.addEventListener('click', e => { if (e.target.id==='new-script-modal') closeNewScriptModal(); });
document.getElementById('create-script-btn')?.addEventListener('click', createScript);
document.getElementById('save-script-btn')?.addEventListener('click', saveScript);
document.getElementById('copy-script-btn')?.addEventListener('click', copyScript);
document.getElementById('delete-script-btn')?.addEventListener('click', deleteScript);
document.getElementById('desc-edit-btn')?.addEventListener('click', () => setDescMode('edit'));
document.getElementById('code-edit-btn')?.addEventListener('click', () => setCodeMode('edit'));
document.getElementById('code-view-btn')?.addEventListener('click', () => setCodeMode('view'));
document.getElementById('lang-select')?.addEventListener('change', () => {
  if (!document.getElementById('code-display')?.classList.contains('hidden')) setCodeMode('view');
});
document.getElementById('script-search-input')?.addEventListener('input', e => renderScriptsList(e.target.value));

document.getElementById('new-path-btn')?.addEventListener('click', openNewPathModal);
document.getElementById('cancel-new-path')?.addEventListener('click', closeNewPathModal);
document.getElementById('new-path-modal')?.addEventListener('click', e => { if (e.target.id==='new-path-modal') closeNewPathModal(); });
document.getElementById('create-path-btn')?.addEventListener('click', createPath);
document.getElementById('save-path-btn')?.addEventListener('click', savePath);
document.getElementById('copy-path-val-btn')?.addEventListener('click', copyPathValue);
document.getElementById('copy-path-btn')?.addEventListener('click', copyPathValue);
document.getElementById('finder-btn')?.addEventListener('click', openInFinder);
document.getElementById('delete-path-btn')?.addEventListener('click', deletePath);
document.getElementById('path-search-input')?.addEventListener('input', e => renderPathsList(e.target.value));

document.getElementById('new-program-btn')?.addEventListener('click', openNewProgramModal);
document.getElementById('cancel-new-program')?.addEventListener('click', closeNewProgramModal);
document.getElementById('new-program-modal')?.addEventListener('click', e => { if (e.target.id==='new-program-modal') closeNewProgramModal(); });
document.getElementById('create-program-btn')?.addEventListener('click', createProgram);
document.getElementById('save-program-btn')?.addEventListener('click', saveProgram);
document.getElementById('copy-program-val-btn')?.addEventListener('click', copyProgramValue);
document.getElementById('copy-program-btn')?.addEventListener('click', copyProgramValue);
document.getElementById('delete-program-btn')?.addEventListener('click', deleteProgram);
document.getElementById('program-search-input')?.addEventListener('input', e => renderProgramsList(e.target.value));
document.getElementById('npr-image')?.addEventListener('change', e => {
  const file = e.target.files?.[0] || null;
  newProgramImageFile = file;
  const preview = document.getElementById('npr-image-preview');
  if (preview && file) {
    preview.src = URL.createObjectURL(file);
    preview.classList.remove('hidden');
  } else if (preview) {
    preview.classList.add('hidden');
  }
});
document.getElementById('program-image-input')?.addEventListener('change', e => {
  const file = e.target.files?.[0];
  if (file) uploadProgramImage(file);
  e.target.value = '';
});
document.getElementById('program-image-remove-btn')?.addEventListener('click', removeProgramImage);
document.getElementById('program-tag-add-input')?.addEventListener('keydown', e => {
  if (e.key !== 'Enter' && e.key !== ',') return;
  e.preventDefault();
  const val = e.target.value.trim().replace(/,/g, '');
  if (!val || currentProgramTags.includes(val)) { e.target.value = ''; return; }
  currentProgramTags.push(val);
  e.target.value = '';
  _renderProgramTags();
});
document.getElementById('tag-add-input')?.addEventListener('keydown', e => {
  if (e.key !== 'Enter' && e.key !== ',') return;
  e.preventDefault();
  const val = e.target.value.trim().replace(/,/g, '');
  if (!val || currentPathTags.includes(val)) { e.target.value = ''; return; }
  currentPathTags.push(val);
  e.target.value = '';
  _renderTags();
});

// Billentyűzet rövidítések
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') {
    closeNewScriptModal();
    closeNewPathModal();
    closeNewProgramModal();
  }
  if ((e.ctrlKey || e.metaKey) && e.key === 's') {
    if (currentSurface === 'scripts' && currentScriptId) { e.preventDefault(); saveScript(); }
    else if (currentSurface === 'paths' && currentPathId) { e.preventDefault(); savePath(); }
    else if (currentSurface === 'programok' && currentProgramId) { e.preventDefault(); saveProgram(); }
  }
});

// ── Fájl tab megjelenítés ─────────────────────────────────────────────────────
function _renderFileTabs(s) {
  const tabsEl = document.getElementById('script-file-tabs');
  if (!tabsEl) return;
  const files = (s.files || []).filter(f => f.filePath || f.fileName);
  if (files.length === 0) {
    tabsEl.classList.add('hidden');
    tabsEl.innerHTML = '';
    return;
  }
  tabsEl.classList.remove('hidden');
  tabsEl.innerHTML = files.map((f, i) => {
    const label = f.fileName || f.filePath.split('/').pop();
    const safePath = f.filePath.replace(/'/g, "\\'");
    return `<button class="file-tab-btn${i===0?' active':''}" onclick="loadFileTab('${safePath}', this)">${_esc(label)}</button>`;
  }).join('');
  if (files[0]?.filePath) loadFileTab(files[0].filePath, tabsEl.querySelector('.file-tab-btn'));
}

async function loadFileTab(filePath, btnEl) {
  if (!filePath) return;
  document.querySelectorAll('#script-file-tabs .file-tab-btn').forEach(b => b.classList.remove('active'));
  if (btnEl) btnEl.classList.add('active');
  const ta = document.getElementById('code-textarea');
  try {
    const fd = await _apiGet('/readfile?path=' + encodeURIComponent(filePath));
    if (ta) { ta.value = fd.content || ''; setCodeMode('edit'); }
  } catch { modToast('Fájl olvasási hiba: ' + filePath, 'err'); }
}

// ── Fájlrendszer-alapú szkript import ─────────────────────────────────────────
function _langFromFilename(name) {
  const ext = (name.split('.').pop() || '').toLowerCase();
  return { sh: 'bash', bash: 'bash', zsh: 'bash', bat: 'dos', ps1: 'powershell', py: 'python' }[ext] || 'bash';
}

async function _importScriptsFromFS() {
  try {
    const { groups } = await _apiGet('/parancsok/files');
    for (const g of groups) {
      if (!SCRIPT_GROUP_META[g.group]) continue;
      for (const f of g.files) {
        const uuid = 'fs_' + g.group.replace(/[^a-zA-Z0-9]/g, '_') + '_' + f.name.replace(/[^a-zA-Z0-9]/g, '_');
        if (scripts.find(s => s.uuid === uuid)) continue;
        const group = g.group;
        const kartya = SCRIPT_GROUP_META[group]?.label || group;
        const dateStr = new Date(f.modified * 1000).toISOString().split('T')[0];
        const s = {
          uuid, group, kartya,
          name: f.name,
          lang: _langFromFilename(f.name),
          description: '',
          code: f.content,
          datecrate: dateStr,
          dateupdate: dateStr,
        };
        await _apiSaveScript(s);
        scripts.push(s);
      }
    }
    renderScriptsList();
  } catch (e) {}
}

// ── Indítás ───────────────────────────────────────────────────────────────────
_loadScripts().then(() => {
  if (scripts.length === 0) _importScriptsFromFS();
});
_loadPaths();

// ── Fájlrendszer böngésző modál ───────────────────────────────────────────────
let _browseTargetPathId = null;
let _browseTargetNameId = null;
let _browseCurrent = '/';

function openBrowseModal(pathInputId, nameInputId) {
  _browseTargetPathId = pathInputId;
  _browseTargetNameId = nameInputId;
  const existing = document.getElementById(pathInputId)?.value?.trim();
  _browseCurrent = existing || '/';
  document.getElementById('file-browse-modal').classList.add('open');
  _loadBrowseDir(_browseCurrent);
}

function closeBrowseModal() {
  document.getElementById('file-browse-modal').classList.remove('open');
}

async function _loadBrowseDir(path) {
  const listEl = document.getElementById('browse-list');
  const pathEl = document.getElementById('browse-path-bar');
  listEl.innerHTML = '<div class="browse-loading">Betöltés...</div>';
  try {
    const data = await _apiGet('/browse?path=' + encodeURIComponent(path));
    _browseCurrent = data.path;
    pathEl.textContent = data.path;
    let html = '';
    if (data.parent) {
      html += `<div class="browse-item browse-dir" onclick="_loadBrowseDir('${data.parent}')">⬆️ &nbsp;..</div>`;
    }
    for (const d of data.dirs) {
      const fp = data.path.replace(/\/$/, '') + '/' + d;
      html += `<div class="browse-item browse-dir" onclick="selectBrowseDirItem(this,'${fp}')" ondblclick="_loadBrowseDir('${fp}')">📁 ${d}</div>`;
    }
    for (const f of data.files) {
      const fp = data.path.replace(/\/$/, '') + '/' + f;
      html += `<div class="browse-item browse-file" onclick="selectBrowseFile('${fp}','${f}')">📄 ${f}</div>`;
    }
    if (!html) html = '<div class="browse-empty">Üres mappa</div>';
    listEl.innerHTML = html;
  } catch (e) {
    listEl.innerHTML = `<div class="browse-error">Hiba: ${e.message}</div>`;
  }
}

function selectCurrentBrowseDir() {
  if (_browseTargetPathId) {
    document.getElementById(_browseTargetPathId).value = _browseCurrent;
  }
  closeBrowseModal();
}

function selectBrowseDirItem(el, fp) {
  _browseCurrent = fp;
  document.getElementById('browse-path-bar').textContent = fp;
  document.querySelectorAll('#browse-list .browse-item.selected').forEach(x => x.classList.remove('selected'));
  el.classList.add('selected');
}

function selectBrowseFile(fullPath, fileName) {
  if (_browseTargetPathId) document.getElementById(_browseTargetPathId).value = fullPath;
  if (_browseTargetNameId) {
    const el = document.getElementById(_browseTargetNameId);
    if (el && !el.value.trim()) el.value = fileName;
  }
  closeBrowseModal();
}

document.getElementById('file-browse-modal')?.addEventListener('click', e => {
  if (e.target.id === 'file-browse-modal') closeBrowseModal();
});

// ── Dátum/Idő kártya ──────────────────────────────────────────
(function() {
  function _padZ(n) { return String(n).padStart(2, '0'); }

  function _getDatetimeStr() {
    const d = new Date();
    const Y = d.getFullYear();
    const M = _padZ(d.getMonth() + 1);
    const D = _padZ(d.getDate());
    const HH = _padZ(d.getHours());
    const SS = _padZ(d.getSeconds());
    return `${Y}${M}${D}-${HH}${SS}`;
  }

  function _updateDisplay() {
    const el = document.getElementById('datetime-display');
    if (el) el.textContent = _getDatetimeStr();
  }

  window.copyDatetime = function() {
    const text = _getDatetimeStr();
    _copyToClipboard(text, () => {
      const btn = document.getElementById('datetime-copy-btn');
      if (!btn) return;
      const prev = btn.textContent;
      btn.textContent = '✓ Másolva!';
      setTimeout(() => { btn.textContent = prev; }, 1500);
    });
  };

  _updateDisplay();
  setInterval(_updateDisplay, 1000);
})();

// ══════════════════════════════════════════════════════════════════════════════
// ADATOK MODUL — txt / markdown / mermaid / html fájlnéző
// ══════════════════════════════════════════════════════════════════════════════

const ADAT_GROUP_META = {
  'txt':      { icon: '📝', badge: 'badge-adattxt',      label: 'txt',      hlLang: 'plaintext' },
  'markdown': { icon: '📘', badge: 'badge-adatmarkdown',  label: 'md',       hlLang: 'markdown'  },
  'mermaid':  { icon: '🔷', badge: 'badge-adatmermaid',   label: 'mermaid',  hlLang: 'plaintext' },
  'html':     { icon: '🌐', badge: 'badge-adathtml',      label: 'html',     hlLang: 'xml'       },
};
const ADAT_GROUPS_ORDER = ['txt', 'markdown', 'mermaid', 'html'];

let adatok = [];
let currentAdatId = null;
let _adatViewMode = 'render'; // 'render' | 'source'

// Mermaid init (egyszer)
let _mermaidReady = false;
function _initMermaid() {
  if (_mermaidReady || typeof mermaid === 'undefined') return;
  mermaid.initialize({ startOnLoad: false, theme: 'dark' });
  _mermaidReady = true;
}

async function _loadAdatok() {
  try {
    const results = await Promise.all(ADAT_GROUPS_ORDER.map(g => _apiGet(`/adatok/${g}`)));
    adatok = ADAT_GROUPS_ORDER.flatMap((g, i) => results[i].map(a => ({ ...a, group: g })));
  } catch { adatok = []; modToast('Adatok betöltési hiba!', 'err'); }
}

async function _apiSaveAdat(a) {
  try { return await _apiPut(`/adatok/${a.group}/${a.uuid}`, a); }
  catch { modToast('Mentési hiba!', 'err'); throw new Error('save failed'); }
}

async function _apiDeleteAdat(a) {
  try { await _apiDelete(`/adatok/${a.group}/${a.uuid}`); }
  catch { modToast('Törlési hiba!', 'err'); throw new Error('delete failed'); }
}

function renderAdatokList(filterQ = '') {
  const listEl = document.getElementById('adatok-list');
  if (!listEl) return;
  const q = filterQ.toLowerCase();

  listEl.innerHTML = ADAT_GROUPS_ORDER.map(group => {
    const meta = ADAT_GROUP_META[group];
    const items = adatok.filter(a =>
      a.group === group &&
      (!q || (a.name||'').toLowerCase().includes(q) ||
             (a.path||'').toLowerCase().includes(q) ||
             (a.note||'').toLowerCase().includes(q))
    );
    const isOpen = !q || items.length > 0;

    return `<div class="mod-group ${isOpen?'open':''}" id="ag-${group}">
      <div class="mod-group-header ${isOpen?'open':''}" onclick="toggleAdatGroup('${group}')">
        <span class="mod-group-icon">${meta.icon}</span>
        <span class="mod-group-name">${group}</span>
        <span class="mod-group-count">${items.length}</span>
        <span class="mod-group-arrow">▶</span>
      </div>
      <div class="mod-group-items">
        ${items.map(a => `
          <div class="mod-item ${a.uuid===currentAdatId?'active':''}" onclick="selectAdat('${a.uuid}')">
            <span class="mod-item-name">${_esc(a.name||a.uuid)}</span>
            <span class="mod-item-type ${meta.badge}">${meta.label}</span>
          </div>`).join('')}
        ${items.length===0 ? `<div class="mod-empty">${q?'Nincs találat.':'Nincs fájl.'}</div>` : ''}
      </div>
    </div>`;
  }).join('');
}

function toggleAdatGroup(group) {
  const el = document.getElementById(`ag-${group}`);
  if (!el) return;
  el.classList.toggle('open');
  el.querySelector('.mod-group-header')?.classList.toggle('open');
}

function selectAdat(uuid) {
  currentAdatId = uuid;
  const a = adatok.find(a => a.uuid === uuid);
  if (!a) return;
  renderAdatokList(document.getElementById('adat-search-input')?.value || '');

  const meta = ADAT_GROUP_META[a.group];
  const badge = document.getElementById('adat-type-badge');
  if (badge) { badge.className = `adat-type-badge ${meta.badge}`; badge.textContent = meta.label; }
  document.getElementById('adat-viewer-name').textContent = a.name || a.uuid;
  document.getElementById('adat-path-bar').textContent = a.path || '—';
  const noteBar = document.getElementById('adat-note-bar');
  if (noteBar) noteBar.textContent = a.note || '';

  document.getElementById('adat-welcome').classList.add('hidden');
  document.getElementById('adat-viewer').classList.remove('hidden');

  _setAdatViewMode('render');
  _loadAdatContent(a);
}

async function _loadAdatContent(a) {
  if (!a.path) {
    _showAdatEmpty('Nincs fájl útvonal megadva.');
    return;
  }
  try {
    const fd = await _apiGet('/readfile?path=' + encodeURIComponent(a.path));
    const content = fd.content || '';
    _renderAdatContent(a.group, content);
  } catch (e) {
    _showAdatEmpty('Fájl betöltési hiba: ' + (e.message || ''));
  }
}

function _renderAdatContent(group, content) {
  // Forrás kód kiemelés
  const lang = ADAT_GROUP_META[group]?.hlLang || 'plaintext';
  const hl = window.hljs
    ? hljs.highlight(content, { language: lang, ignoreIllegals: true }).value
    : _esc(content);
  document.getElementById('adat-source-code').innerHTML = hl;

  // Renderelt nézet
  const mdOut      = document.getElementById('adat-markdown-out');
  const mmOut      = document.getElementById('adat-mermaid-out');
  const htmlWrap   = document.getElementById('adat-html-frame-wrap');
  const txtOut     = document.getElementById('adat-txt-out');
  [mdOut, mmOut, htmlWrap, txtOut].forEach(el => el?.classList.add('hidden'));

  if (group === 'markdown') {
    mdOut.classList.remove('hidden');
    mdOut.innerHTML = (typeof marked !== 'undefined')
      ? marked.parse(content)
      : `<pre>${_esc(content)}</pre>`;
  } else if (group === 'mermaid') {
    mmOut.classList.remove('hidden');
    _initMermaid();
    const id = 'mermaid-' + Date.now();
    mmOut.innerHTML = `<div class="mermaid" id="${id}">${_esc(content)}</div>`;
    if (typeof mermaid !== 'undefined') {
      try { mermaid.run({ nodes: [document.getElementById(id)] }); } catch {}
    }
  } else if (group === 'html') {
    htmlWrap.classList.remove('hidden');
    const frame = document.getElementById('adat-html-frame');
    frame.srcdoc = content;
  } else {
    txtOut.classList.remove('hidden');
    txtOut.textContent = content;
  }
}

function _showAdatEmpty(msg) {
  const mdOut    = document.getElementById('adat-markdown-out');
  const mmOut    = document.getElementById('adat-mermaid-out');
  const htmlWrap = document.getElementById('adat-html-frame-wrap');
  const txtOut   = document.getElementById('adat-txt-out');
  [mdOut, mmOut, htmlWrap].forEach(el => el?.classList.add('hidden'));
  txtOut.classList.remove('hidden');
  txtOut.textContent = msg;
  document.getElementById('adat-source-code').textContent = '';
}

function _setAdatViewMode(mode) {
  _adatViewMode = mode;
  const renderView = document.getElementById('adat-render-view');
  const sourceView = document.getElementById('adat-source-view');
  const renderBtn  = document.getElementById('adat-render-btn');
  const sourceBtn  = document.getElementById('adat-source-btn');
  if (mode === 'render') {
    renderView?.classList.remove('hidden');
    sourceView?.classList.add('hidden');
    renderBtn?.classList.add('active');
    sourceBtn?.classList.remove('active');
  } else {
    renderView?.classList.add('hidden');
    sourceView?.classList.remove('hidden');
    renderBtn?.classList.remove('active');
    sourceBtn?.classList.add('active');
  }
}

function openNewAdatModal() {
  document.getElementById('new-adat-modal').classList.add('open');
  document.getElementById('na-name').focus();
}
function closeNewAdatModal() { document.getElementById('new-adat-modal').classList.remove('open'); }

async function createAdat() {
  const name = document.getElementById('na-name').value.trim();
  if (!name) { modToast('Add meg a fájl nevét!', 'warn'); return; }
  const dateStr = new Date().toISOString().split('T')[0];
  const group = document.getElementById('na-group').value;
  const uuid = String(Date.now());
  const a = {
    uuid, group, name,
    path: document.getElementById('na-path').value.trim(),
    note: document.getElementById('na-note').value.trim(),
    datecrate: dateStr, dateupdate: dateStr,
  };
  try {
    const saved = await _apiSaveAdat(a);
    a.dateupdate = saved.dateupdate || a.dateupdate;
    adatok.push(a);
  } catch { return; }
  closeNewAdatModal();
  ['na-name','na-path','na-note'].forEach(id => { const el = document.getElementById(id); if (el) el.value = ''; });
  renderAdatokList();
  selectAdat(a.uuid);
  modToast('✅ Fájl hozzáadva!', 'ok');
}

function openEditAdatModal() {
  const a = adatok.find(a => a.uuid === currentAdatId);
  if (!a) return;
  document.getElementById('ea-name').value  = a.name  || '';
  document.getElementById('ea-group').value = a.group || 'txt';
  document.getElementById('ea-path').value  = a.path  || '';
  document.getElementById('ea-note').value  = a.note  || '';
  document.getElementById('edit-adat-modal').classList.add('open');
}
function closeEditAdatModal() { document.getElementById('edit-adat-modal').classList.remove('open'); }

async function saveEditAdat() {
  if (!currentAdatId) return;
  const idx = adatok.findIndex(a => a.uuid === currentAdatId);
  if (idx < 0) return;
  const oldGroup = adatok[idx].group;
  const newGroup = document.getElementById('ea-group').value;

  // Ha a csoport változott, töröljük a régi helyről
  if (oldGroup !== newGroup) {
    try { await _apiDelete(`/adatok/${oldGroup}/${currentAdatId}`); } catch {}
  }

  adatok[idx].name  = document.getElementById('ea-name').value.trim() || adatok[idx].name;
  adatok[idx].group = newGroup;
  adatok[idx].path  = document.getElementById('ea-path').value.trim();
  adatok[idx].note  = document.getElementById('ea-note').value;
  try {
    const saved = await _apiSaveAdat(adatok[idx]);
    adatok[idx].dateupdate = saved.dateupdate || adatok[idx].dateupdate;
  } catch { return; }
  closeEditAdatModal();
  renderAdatokList();
  selectAdat(currentAdatId);
  modToast('💾 Mentve!', 'ok');
}

async function deleteAdat() {
  if (!currentAdatId) return;
  const a = adatok.find(a => a.uuid === currentAdatId);
  if (!confirm(`Törlöd: "${a?.name}"?`)) return;
  try { await _apiDeleteAdat(a); } catch { return; }
  adatok = adatok.filter(a => a.uuid !== currentAdatId);
  currentAdatId = null;
  document.getElementById('adat-viewer').classList.add('hidden');
  document.getElementById('adat-welcome').classList.remove('hidden');
  renderAdatokList();
  modToast('🗑 Törölve!', 'ok');
}

// Esemény kötések
document.getElementById('new-adat-btn')?.addEventListener('click', openNewAdatModal);
document.getElementById('cancel-new-adat')?.addEventListener('click', closeNewAdatModal);
document.getElementById('new-adat-modal')?.addEventListener('click', e => { if (e.target.id==='new-adat-modal') closeNewAdatModal(); });
document.getElementById('create-adat-btn')?.addEventListener('click', createAdat);
document.getElementById('adat-render-btn')?.addEventListener('click', () => _setAdatViewMode('render'));
document.getElementById('adat-source-btn')?.addEventListener('click', () => _setAdatViewMode('source'));
document.getElementById('adat-reload-btn')?.addEventListener('click', () => {
  const a = adatok.find(a => a.uuid === currentAdatId);
  if (a) _loadAdatContent(a);
});
document.getElementById('adat-copy-btn')?.addEventListener('click', () => {
  const code = document.getElementById('adat-source-code')?.textContent || '';
  _copyToClipboard(code, () => modToast('📋 Tartalom másolva!', 'ok'));
});
document.getElementById('adat-edit-entry-btn')?.addEventListener('click', openEditAdatModal);
document.getElementById('adat-delete-btn')?.addEventListener('click', deleteAdat);
document.getElementById('cancel-edit-adat')?.addEventListener('click', closeEditAdatModal);
document.getElementById('edit-adat-modal')?.addEventListener('click', e => { if (e.target.id==='edit-adat-modal') closeEditAdatModal(); });
document.getElementById('save-edit-adat-btn')?.addEventListener('click', saveEditAdat);
document.getElementById('adat-search-input')?.addEventListener('input', e => renderAdatokList(e.target.value));

// Keyboard: Escape zárja a modálokat
const _origKeydown = document.onkeydown;
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') {
    closeNewAdatModal();
    closeEditAdatModal();
  }
});

// Adatok előtöltés
_loadAdatok();

// ── RustDesk modul ───────────────────────────────────────────────────────────

let _rdDevices = [];
let _rdFilter  = '';

async function rdLoad() {
  try {
    const data = await _apiGet('/rustdesk/devices');
    _rdDevices = data;
    rdRender();
  } catch (e) {
    console.error('RustDesk betöltési hiba:', e);
  }
}

function rdRender() {
  const q = _rdFilter.toLowerCase();
  const list = q
    ? _rdDevices.filter(d =>
        d.name.toLowerCase().includes(q) ||
        (d.rustdesk_id || '').toLowerCase().includes(q) ||
        (d.location || '').toLowerCase().includes(q) ||
        (d.device_type || '').toLowerCase().includes(q)
      )
    : _rdDevices;

  const tbody = document.getElementById('rd-tbody');
  const empty = document.getElementById('rd-empty');
  const wrap  = document.getElementById('rd-table-wrap');

  if (!list.length) {
    empty.classList.remove('hidden');
    wrap.classList.add('hidden');
    return;
  }
  empty.classList.add('hidden');
  wrap.classList.remove('hidden');

  const typeIcon = { Windows: '🪟', Mac: '🍎', Linux: '🐧', NAS: '🗄', Egyéb: '💻' };

  tbody.innerHTML = list.map(d => `
    <tr class="${d.is_active ? '' : 'rd-row-inactive'}">
      <td class="rd-name">${_esc(d.name)}</td>
      <td class="rd-id-cell">
        <span class="rd-id-val">${_esc(d.rustdesk_id) || '—'}</span>
        ${d.rustdesk_id ? `<button class="rd-action-btn rd-copy-btn" title="ID másolása" onclick="rdCopyId(${d.id})">📋</button>` : ''}
      </td>
      <td>${typeIcon[d.device_type] || '💻'} ${_esc(d.device_type)}</td>
      <td>${_esc(d.location)}</td>
      <td class="rd-ip">${_esc(d.ip_address) || '—'}</td>
      <td><span class="rd-status-badge ${d.is_active ? 'rd-active' : 'rd-inactive'}">${d.is_active ? 'Aktív' : 'Inaktív'}</span></td>
      <td class="rd-actions">
        ${d.rustdesk_id ? `<button class="rd-action-btn" title="Kapcsolódás" onclick="rdConnect(${d.id})">🔗</button>` : ''}
        ${d.ip_address  ? `<button class="rd-action-btn" title="Ping" onclick="rdPing(${d.id}, this)">📡</button>` : ''}
        ${d.mac_address ? `<button class="rd-action-btn" title="Wake-on-LAN" onclick="rdWol(${d.id}, this)">⚡</button>` : ''}
        <button class="rd-action-btn" title="Szerkesztés" onclick="rdEdit(${d.id})">✏</button>
        <button class="rd-action-btn rd-delete-btn" title="Törlés" onclick="rdDelete(${d.id})">🗑</button>
      </td>
    </tr>
  `).join('');
}

function rdCopyId(id) {
  const d = _rdDevices.find(x => x.id === id);
  if (!d || !d.rustdesk_id) return;
  _copyToClipboard(d.rustdesk_id, () => modToast('RustDesk ID másolva: ' + d.rustdesk_id));
}

function rdConnect(id) {
  const d = _rdDevices.find(x => x.id === id);
  if (!d || !d.rustdesk_id) return;
  window.open('rustdesk://' + d.rustdesk_id, '_blank');
}

async function rdPing(id, btn) {
  btn.textContent = '⏳';
  btn.disabled = true;
  try {
    const r = await fetch(`${API_BASE}/rustdesk/devices/${id}/ping`, { method: 'POST' });
    const data = await r.json();
    if (data.ok) {
      modToast('✅ Ping sikeres: ' + data.ip);
      btn.textContent = '✅';
    } else {
      modToast('❌ Ping sikertelen: ' + (data.error || data.ip), 'err');
      btn.textContent = '❌';
    }
  } catch (e) {
    modToast('Ping hiba: ' + e.message, 'err');
    btn.textContent = '❌';
  } finally {
    setTimeout(() => { btn.textContent = '📡'; btn.disabled = false; }, 2000);
  }
}

async function rdWol(id, btn) {
  btn.textContent = '⏳';
  btn.disabled = true;
  try {
    const r = await fetch(`${API_BASE}/rustdesk/devices/${id}/wol`, { method: 'POST' });
    const data = await r.json();
    if (data.ok) {
      modToast('⚡ WOL csomag elküldve: ' + data.mac);
      btn.textContent = '⚡';
    } else {
      modToast('❌ WOL hiba: ' + (data.error || ''), 'err');
      btn.textContent = '❌';
    }
  } catch (e) {
    modToast('WOL hiba: ' + e.message, 'err');
    btn.textContent = '❌';
  } finally {
    setTimeout(() => { btn.textContent = '⚡'; btn.disabled = false; }, 2000);
  }
}

function rdOpenModal(device = null) {
  document.getElementById('rd-modal-title').textContent = device ? '✏ Gép szerkesztése' : '🖥 Új gép';
  document.getElementById('rd-edit-id').value  = device ? device.id : '';
  document.getElementById('rd-name').value     = device ? device.name : '';
  document.getElementById('rd-rdid').value     = device ? device.rustdesk_id : '';
  document.getElementById('rd-type').value     = device ? device.device_type : 'Windows';
  document.getElementById('rd-location').value = device ? device.location : 'Otthon';
  document.getElementById('rd-ip').value       = device ? device.ip_address : '';
  document.getElementById('rd-mac').value      = device ? device.mac_address : '';
  document.getElementById('rd-notes').value    = device ? device.notes : '';
  document.getElementById('rd-active').checked = device ? device.is_active : true;
  document.getElementById('rd-modal').classList.add('open');
}

function rdCloseModal() {
  document.getElementById('rd-modal').classList.remove('open');
}

function rdEdit(id) {
  const d = _rdDevices.find(x => x.id === id);
  if (d) rdOpenModal(d);
}

async function rdDelete(id) {
  const d = _rdDevices.find(x => x.id === id);
  if (!d) return;
  if (!confirm(`Törlöd ezt a gépet?\n${d.name}`)) return;
  await fetch(`${API_BASE}/rustdesk/devices/${id}`, { method: 'DELETE' });
  await rdLoad();
  modToast('Gép törölve.');
}

async function rdSave() {
  const id   = document.getElementById('rd-edit-id').value;
  const body = {
    name:        document.getElementById('rd-name').value.trim(),
    rustdesk_id: document.getElementById('rd-rdid').value.trim(),
    device_type: document.getElementById('rd-type').value,
    location:    document.getElementById('rd-location').value,
    ip_address:  document.getElementById('rd-ip').value.trim(),
    mac_address: document.getElementById('rd-mac').value.trim(),
    notes:       document.getElementById('rd-notes').value.trim(),
    is_active:   document.getElementById('rd-active').checked,
  };
  if (!body.name) { modToast('Adj meg egy nevet!', 'err'); return; }
  const url    = id ? `${API_BASE}/rustdesk/devices/${id}` : `${API_BASE}/rustdesk/devices`;
  const method = id ? 'PUT' : 'POST';
  await fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  rdCloseModal();
  await rdLoad();
  modToast(id ? 'Gép frissítve.' : 'Gép hozzáadva.');
}

// Esemény kötések — RustDesk
document.getElementById('rd-add-btn')?.addEventListener('click', () => rdOpenModal());
document.getElementById('rd-save-btn')?.addEventListener('click', rdSave);
document.getElementById('rd-cancel-btn')?.addEventListener('click', rdCloseModal);
document.getElementById('rd-modal')?.addEventListener('click', e => {
  if (e.target === document.getElementById('rd-modal')) rdCloseModal();
});
document.getElementById('rd-search')?.addEventListener('input', e => {
  _rdFilter = e.target.value;
  rdRender();
});
