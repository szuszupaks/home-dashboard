(function () {
  'use strict';

  const { AGY_TOPICS, getAgyTopic } = window.MacSim;
  const AGY_STORAGE_KEY = 'antigravity-ide-guide-v1';

  const agyState = {
    selectedId: 'dev-lifecycle',
    activeCategory: 'Összes',
    searchQuery: '',
    savedItems: [],
  };

  let initialized = false;
  let el = {};

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function showToast(msg) {
    const toast = document.getElementById('toast');
    if (!toast) return;
    toast.textContent = msg;
    toast.classList.add('show');
    clearTimeout(window.__agyToastTimer);
    window.__agyToastTimer = setTimeout(() => {
      toast.classList.remove('show');
    }, 2400);
  }

  function saveAgyState() {
    try {
      localStorage.setItem(
        AGY_STORAGE_KEY,
        JSON.stringify({
          selectedId: agyState.selectedId,
          savedItems: agyState.savedItems,
        })
      );
    } catch (_) {
      // ignore
    }
  }

  function loadAgyState() {
    try {
      const raw = localStorage.getItem(AGY_STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (parsed.selectedId && getAgyTopic(parsed.selectedId)) {
        agyState.selectedId = parsed.selectedId;
      }
      if (Array.isArray(parsed.savedItems)) {
        agyState.savedItems = parsed.savedItems;
      }
    } catch (_) {
      // ignore
    }
  }

  /* -------------------------------------------------------------
   * Élő parancs/prompt elemző Antigravity módhoz
   * ----------------------------------------------------------- */

  function analyzeAgyInput(raw) {
    const text = (raw || '').trim();
    const mentions = [];
    const mentionRe = /(^|\s)(@[^\s,;]+)/g;
    let m;
    while ((m = mentionRe.exec(text)) !== null) {
      mentions.push(m[2]);
    }

    let detectedTopicId = null;
    const lower = text.toLowerCase();

    if (lower.startsWith('fázis:') || lower.startsWith('fazis:') || lower.startsWith('phase:')) detectedTopicId = 'dev-lifecycle';
    else if (lower.startsWith('arch:')) detectedTopicId = 'dev-architecture';
    else if (lower.startsWith('kontextus:') || lower.startsWith('context:')) detectedTopicId = 'dev-context';
    else if (lower.startsWith('prompt:')) detectedTopicId = 'dev-prompting';
    else if (lower.startsWith('diff:')) detectedTopicId = 'dev-diff';
    else if (lower.startsWith('debug:')) detectedTopicId = 'dev-debugging';
    else if (lower.startsWith('git+teszt:') || lower.startsWith('git+test:')) detectedTopicId = 'dev-testing-git';
    else if (lower.startsWith('/plan')) detectedTopicId = 'slash-plan';
    else if (lower.startsWith('/grill-me')) detectedTopicId = 'slash-grill';
    else if (lower.startsWith('/goal')) detectedTopicId = 'slash-goal';
    else if (lower.startsWith('/boost')) detectedTopicId = 'slash-boost';
    else if (lower.startsWith('/browser')) detectedTopicId = 'slash-browser';
    else if (lower.startsWith('/learn')) detectedTopicId = 'slash-learn';
    else if (lower.startsWith('/schedule')) detectedTopicId = 'slash-schedule';
    else if (lower.startsWith('/compact')) detectedTopicId = 'slash-compact';
    else if (lower.startsWith('/teamwork')) detectedTopicId = 'slash-teamwork';
    else if (lower.startsWith('/help') || lower.startsWith('/usage') || lower.startsWith('/credits') || lower.startsWith('/exit') || lower.startsWith('/quit') || /^agy(\s|$)/.test(lower)) {
      detectedTopicId = 'agy-cli';
    } else if (text.startsWith('⌘+I') || lower.startsWith('cmd+i') || lower.startsWith('inline')) {
      detectedTopicId = 'inline-cmd';
    } else if (/^(tab|⌘\+→)/i.test(text)) {
      detectedTopicId = 'tab';
    } else if (lower.startsWith('rules:')) {
      detectedTopicId = 'rules';
    } else if (lower.startsWith('skill:')) {
      detectedTopicId = 'skills';
    } else if (lower.startsWith('mcp:') || lower.startsWith('hooks:') || lower.startsWith('plugin:')) {
      detectedTopicId = 'plugins-mcp';
    } else if (lower.startsWith('model:')) {
      detectedTopicId = 'models';
    } else if (lower.startsWith('policy:')) {
      detectedTopicId = 'permissions';
    } else if (text.startsWith('@')) {
      detectedTopicId = 'mentions';
    }

    const slashMatch = text.match(/^(\/[a-z-]+)/i);
    const slashCmd = slashMatch ? slashMatch[1].toLowerCase() : null;
    const knownSlashes = new Set([
      '/plan', '/grill-me', '/goal', '/boost', '/browser',
      '/learn', '/schedule', '/compact', '/teamwork',
      '/help', '/usage', '/credits', '/exit', '/quit',
    ]);
    const unknownSlash = slashCmd && !knownSlashes.has(slashCmd);

    return {
      text,
      mentions,
      slashCmd,
      unknownSlash,
      detectedTopicId,
    };
  }

  /* -------------------------------------------------------------
   * Bal oldal: Kategóriák & Antigravity témakörök
   * ----------------------------------------------------------- */

  function renderCategories() {
    const cats = ['Összes', ...new Set(AGY_TOPICS.map((t) => t.category))];
    el.categoryFilters.innerHTML = '';
    for (const cat of cats) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'cat-chip' + (agyState.activeCategory === cat ? ' active' : '');
      btn.textContent = cat;
      btn.addEventListener('click', () => {
        agyState.activeCategory = cat;
        renderCategories();
        renderTopicList();
      });
      el.categoryFilters.appendChild(btn);
    }
  }

  function renderTopicList() {
    const q = agyState.searchQuery.trim().toLowerCase();
    const filtered = AGY_TOPICS.filter((t) => {
      const catOk = agyState.activeCategory === 'Összes' || t.category === agyState.activeCategory;
      if (!catOk) return false;
      if (!q) return true;
      return (
        t.name.toLowerCase().includes(q) ||
        t.shortDesc.toLowerCase().includes(q) ||
        t.category.toLowerCase().includes(q) ||
        t.displayBadge.toLowerCase().includes(q) ||
        t.summary.toLowerCase().includes(q)
      );
    });

    el.topicCount.textContent = String(filtered.length);
    el.topicList.innerHTML = '';

    if (filtered.length === 0) {
      const li = document.createElement('li');
      li.className = 'hint-text';
      li.style.padding = '12px';
      li.textContent = 'Nincs találat a keresésre.';
      el.topicList.appendChild(li);
      return;
    }

    for (const topic of filtered) {
      const li = document.createElement('li');
      li.className = 'command-item' + (topic.id === agyState.selectedId ? ' active' : '');
      li.setAttribute('role', 'option');
      li.setAttribute('aria-selected', topic.id === agyState.selectedId ? 'true' : 'false');
      li.tabIndex = 0;

      li.innerHTML = `
        <div class="command-item-top">
          <span class="command-item-name">${escapeHtml(topic.name)}</span>
          <span class="command-item-flags">${escapeHtml(topic.displayBadge)}</span>
        </div>
        <span class="command-item-desc">${escapeHtml(topic.shortDesc)}</span>
      `;

      const selectThis = () => {
        agyState.selectedId = topic.id;
        el.input.value = topic.defaultTemplate;
        saveAgyState();
        renderTopicList();
        renderTopicDetails();
        refreshPreview();
        el.input.focus();
      };

      li.addEventListener('click', selectThis);
      li.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          selectThis();
        }
      });

      el.topicList.appendChild(li);
    }
  }

  /* -------------------------------------------------------------
   * Középső panel: Részletek, billentyűparancsok, minták, mentett lista
   * ----------------------------------------------------------- */

  function renderTopicDetails() {
    const topic = getAgyTopic(agyState.selectedId) || AGY_TOPICS[0];
    if (!topic) return;

    el.detailName.textContent = topic.name;
    el.detailOrigin.textContent = topic.origin;
    el.detailSummary.textContent = topic.summary;
    el.detailSyntax.textContent = topic.syntax;
    el.detailModCount.textContent = String((topic.modifiers || []).length);

    // Gyors példák
    el.examplesContainer.innerHTML = '';
    for (const ex of topic.examples || []) {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'example-chip';
      chip.textContent = ex;
      chip.title = 'Kattints a beillesztéshez';
      chip.addEventListener('click', () => {
        el.input.value = ex;
        onInputChange();
        el.input.focus();
      });
      el.examplesContainer.appendChild(chip);
    }

    // Billentyűparancs sáv (ha van)
    if (topic.shortcuts && topic.shortcuts.length > 0) {
      el.shortcutsBox.style.display = 'flex';
      el.shortcutsBox.innerHTML = topic.shortcuts
        .map(
          (s) =>
            `<span class="shortcut-pill"><kbd>${escapeHtml(s.keys)}</kbd> <span>${escapeHtml(s.label)}</span></span>`
        )
        .join('');
    } else {
      el.shortcutsBox.style.display = 'none';
      el.shortcutsBox.innerHTML = '';
    }

    // Kattintható opciók / minták
    const currentVal = el.input.value.trim();
    el.modifiersList.innerHTML = '';
    for (const mod of topic.modifiers || []) {
      const isActive = mod.insertTemplate && currentVal === mod.insertTemplate;
      const row = document.createElement('div');
      row.className = 'flag-row' + (isActive ? ' active' : '');
      row.innerHTML = `
        <div class="flag-body">
          <div class="flag-head">
            <span class="flag-code">${escapeHtml(mod.code)}</span>
            <span class="flag-title">${escapeHtml(mod.title)}</span>
          </div>
          <p class="flag-desc">${escapeHtml(mod.desc)}</p>
          ${
            mod.insertTemplate
              ? `<div class="flag-param-wrap"><code style="font-size:0.72rem; color: var(--cyan);">${escapeHtml(
                  mod.insertTemplate
                )}</code></div>`
              : ''
          }
        </div>
      `;
      row.addEventListener('click', () => {
        if (mod.insertTemplate) {
          el.input.value = mod.insertTemplate;
          onInputChange();
          el.input.focus();
        }
      });
      el.modifiersList.appendChild(row);
    }

    // Tippek
    if (topic.tips && topic.tips.length > 0) {
      el.tipsBox.style.display = 'block';
      el.tipsBox.innerHTML = `
        <strong>Antigravity tippek (${escapeHtml(topic.name)}):</strong>
        <ul>${topic.tips.map((t) => `<li>${escapeHtml(t)}</li>`).join('')}</ul>
      `;
    } else {
      el.tipsBox.style.display = 'none';
    }
  }

  function renderSavedList() {
    el.savedCount.textContent = String(agyState.savedItems.length);
    el.btnUndo.disabled = agyState.savedItems.length === 0;
    el.btnClear.disabled = agyState.savedItems.length === 0;
    el.savedEmptyHint.style.display = agyState.savedItems.length === 0 ? 'block' : 'none';

    el.savedList.innerHTML = '';
    agyState.savedItems.forEach((cmd, idx) => {
      const li = document.createElement('li');
      li.className = 'step-item';

      const num = document.createElement('span');
      num.className = 'step-num';
      num.textContent = String(idx + 1);

      const code = document.createElement('span');
      code.className = 'step-cmd';
      code.textContent = cmd;
      code.title = 'Kattints a betöltéshez a szerkesztőbe';
      code.addEventListener('click', () => {
        el.input.value = cmd;
        onInputChange();
        el.input.focus();
      });

      const controls = document.createElement('div');
      controls.className = 'step-controls';

      const btnUp = document.createElement('button');
      btnUp.type = 'button';
      btnUp.className = 'icon-btn';
      btnUp.textContent = '↑';
      btnUp.disabled = idx === 0;
      btnUp.addEventListener('click', () => {
        const tmp = agyState.savedItems[idx - 1];
        agyState.savedItems[idx - 1] = agyState.savedItems[idx];
        agyState.savedItems[idx] = tmp;
        saveAgyState();
        renderSavedList();
        renderExportPanel();
      });

      const btnDown = document.createElement('button');
      btnDown.type = 'button';
      btnDown.className = 'icon-btn';
      btnDown.textContent = '↓';
      btnDown.disabled = idx === agyState.savedItems.length - 1;
      btnDown.addEventListener('click', () => {
        const tmp = agyState.savedItems[idx + 1];
        agyState.savedItems[idx + 1] = agyState.savedItems[idx];
        agyState.savedItems[idx] = tmp;
        saveAgyState();
        renderSavedList();
        renderExportPanel();
      });

      const btnDel = document.createElement('button');
      btnDel.type = 'button';
      btnDel.className = 'icon-btn danger';
      btnDel.textContent = '✕';
      btnDel.addEventListener('click', () => {
        agyState.savedItems.splice(idx, 1);
        saveAgyState();
        renderSavedList();
        renderExportPanel();
      });

      controls.append(btnUp, btnDown, btnDel);
      li.append(num, code, controls);
      el.savedList.appendChild(li);
    });
  }

  /* -------------------------------------------------------------
   * Jobb felső panel: Szimulált Antigravity IDE / App / CLI nézet
   * ----------------------------------------------------------- */

  function renderSimulatedIde(topic, analysis) {
    const raw = analysis.text || topic.defaultTemplate;
    const mentionPills = analysis.mentions.length
      ? `<div class="ide-mentions">${analysis.mentions
          .map((m) => `<span class="ide-mention-pill">${escapeHtml(m)}</span>`)
          .join('')}</div>`
      : '';

    let surfaceLabel = 'Antigravity IDE';
    let bodyHtml = '';
    let logLines = [];

    switch (topic.simType) {
      case 'editor-tab': {
        surfaceLabel = 'Editor — Antigravity Tab';
        const isImport = /import/i.test(raw);
        const isSuper = /supercomplete/i.test(raw);
        bodyHtml = `
          <div class="ide-mock-window">
            <div class="ide-mock-tabbar">
              <span class="ide-tab active">📄 utils.js</span>
              <span class="ide-tab-badge">Tab aktív</span>
            </div>
            <div class="ide-code-area">
              ${
                isImport
                  ? `<div class="ide-line diff-add"><span class="ln">1</span>+ import { formatDate } from './date.js';  <span class="ide-inline-badge">Tab to Import</span></div>`
                  : `<div class="ide-line"><span class="ln">1</span>import { parseArgs } from './parser.js';</div>`
              }
              <div class="ide-line"><span class="ln">2</span></div>
              <div class="ide-line"><span class="ln">3</span>export function createFolder(name) {</div>
              ${
                isSuper
                  ? `<div class="ide-line diff-del"><span class="ln">4</span>-   const target = './' + name;</div>
                     <div class="ide-line diff-add"><span class="ln">4</span>+   const clean = name.trim();</div>
                     <div class="ide-line diff-add"><span class="ln">5</span>+   const target = \`./\${clean}\`;</div>`
                  : `<div class="ide-line"><span class="ln">4</span>  const target = <span class="ghost-text">'./' + name.trim(); // ⇥ Tab az elfogadáshoz</span></div>`
              }
              <div class="ide-line"><span class="ln">6</span>}</div>
            </div>
            <div class="ide-mock-footer">
              <span><kbd>Tab</kbd> Elfogadás</span>
              <span><kbd>⌘+→</kbd> +1 szó</span>
              <span><kbd>Esc</kbd> Mégse</span>
            </div>
          </div>
        `;
        logLines = [
          '1. Kontextus olvasása: nyitott fülek + kurzor környezet + terminál',
          isImport
            ? '2. Hiányzó import észlelve → Tab to Import sor beszúrva a fájl tetejére'
            : isSuper
            ? '2. Supercomplete többsoros diff elkészült (1 törlés, 2 új sor)'
            : '2. Szellemszöveg (Autocomplete) megjelenítve a kurzornál',
          '3. Billentyűre vár: Tab (teljes), ⌘+→ (szavanként), Esc (elvetés)',
        ];
        break;
      }

      case 'editor-inline': {
        surfaceLabel = 'Editor — ⌘+I Inline Command';
        const promptOnly = raw.replace(/^⌘\+I\s*/i, '').trim() || 'Refaktoráld a kijelölt blokkot';
        bodyHtml = `
          <div class="ide-mock-window">
            <div class="ide-mock-tabbar">
              <span class="ide-tab active">📄 loader.js (12–19. sor kijelölve)</span>
              <span class="ide-tab-badge">⌘+I</span>
            </div>
            <div class="ide-inline-prompt">
              <span class="ide-prompt-chip">⌘+I</span>
              <span>${escapeHtml(promptOnly)}</span>
            </div>
            <div class="ide-code-area">
              <div class="ide-line diff-del"><span class="ln">12</span>- function loadConfig(url) {</div>
              <div class="ide-line diff-del"><span class="ln">13</span>-   return fetch(url).then(r =&gt; r.json());</div>
              <div class="ide-line diff-add"><span class="ln">12</span>+ async function loadConfig(url) {</div>
              <div class="ide-line diff-add"><span class="ln">13</span>+   try {</div>
              <div class="ide-line diff-add"><span class="ln">14</span>+     const res = await fetch(url);</div>
              <div class="ide-line diff-add"><span class="ln">15</span>+     if (!res.ok) throw new Error(\`HTTP \${res.status}\`);</div>
              <div class="ide-line diff-add"><span class="ln">16</span>+     return await res.json();</div>
              <div class="ide-line diff-add"><span class="ln">17</span>+   } catch (err) { console.error(err); return null; }</div>
              <div class="ide-line"><span class="ln">18</span>  }</div>
            </div>
            <div class="ide-mock-footer">
              <span class="ide-btn-fake ok">✓ Accept (⌘+Enter)</span>
              <span class="ide-btn-fake err">✕ Reject (Esc)</span>
            </div>
          </div>
        `;
        logLines = [
          '1. Kijelölt blokk zárolva (12–18. sor) — a fájl többi része érintetlen marad',
          `2. Utasítás feldolgozva: "${promptOnly}"`,
          '3. Inline Visual Diff (piros/zöld) készen áll elfogadásra',
        ];
        break;
      }

      case 'chat-plan': {
        surfaceLabel = 'Sidebar Agent — /plan Mód';
        const taskText = raw.replace(/^\/plan\s*/i, '').trim() || 'Új funkció megtervezése';
        bodyHtml = `
          <div class="ide-mock-window">
            <div class="ide-mock-tabbar">
              <span class="ide-tab active">📋 implementation_plan.md (Artifact)</span>
              <span class="ide-tab-badge">Jóváhagyásra vár</span>
            </div>
            ${mentionPills}
            <div class="ide-card-body">
              <div class="ide-artifact-title">Terv: ${escapeHtml(taskText)}</div>
              <ul class="ide-checklist">
                <li><span class="chk done">✓</span> Kódbázis és csatolt fájlok feltérképezése</li>
                <li><span class="chk pending">1</span> Adatstruktúra és UI elemek megtervezése</li>
                <li><span class="chk pending">2</span> Módosítandó fájlok szerkesztése</li>
                <li><span class="chk pending">3</span> Ellenőrzés és tesztek futtatása</li>
              </ul>
            </div>
            <div class="ide-mock-footer">
              <span class="ide-btn-fake ok">▶ Proceed (Végrehajtás indítása)</span>
              <span class="ide-btn-fake">✎ Megjegyzés a tervhez</span>
            </div>
          </div>
        `;
        logLines = [
          '1. /plan aktiválva → az ügynök NEM módosít fájlokat jóváhagyás előtt',
          analysis.mentions.length
            ? `2. Csatolt kontextus beolvasva: ${analysis.mentions.join(', ')}`
            : '2. Projekt struktúra átvizsgálva (read-only mód)',
          '3. Szerkeszthető Artifact terv létrehozva — kattints a Proceed gombra a végrehajtáshoz',
        ];
        break;
      }

      case 'chat-grill': {
        surfaceLabel = 'Sidebar Agent — /grill-me Interjú';
        bodyHtml = `
          <div class="ide-mock-window">
            <div class="ide-mock-tabbar">
              <span class="ide-tab active">🎤 Tervezési interjú</span>
              <span class="ide-tab-badge">1 / 3 kérdés</span>
            </div>
            <div class="ide-card-body">
              <div class="ide-artifact-title">Mielőtt kódot írunk, tisztázzuk a fő döntéseket:</div>
              <p class="ide-q">Hová mentse a script a biztonsági másolatokat?</p>
              <div class="ide-choices">
                <span class="ide-choice rec">1. (Ajánlott) Külső meghajtó vagy megadott mappa</span>
                <span class="ide-choice">2. Mindig az aktuális mappa mellé (./backup_dátum)</span>
                <span class="ide-choice">3. Tömörített .tar.gz archívumba</span>
              </div>
            </div>
          </div>
        `;
        logLines = [
          '1. /grill-me aktiválva → az ügynök megvizsgálta a kérés nyitott kérdéseit',
          '2. Célzott többválasztós kérdések összeállítva a félreértések elkerülésére',
          '3. A válaszaid után pontos, egyeztetett terv készül',
        ];
        break;
      }

      case 'chat-goal':
      case 'chat-boost':
      case 'chat-teamwork':
      case 'chat-compact':
      case 'chat-schedule':
      case 'chat-learn': {
        const titles = {
          'chat-goal': ['🎯 /goal — Autonóm célkövetés', 'Aktív iteráció'],
          'chat-boost': ['⚡ /boost — Mély elemzés & audit', 'High Thinking'],
          'chat-teamwork': ['👥 /teamwork — Párhuzamos ügynökcsapat', '3 aktív ügynök'],
          'chat-compact': ['🗜️ /compact — Kontextus tömörítése', 'Kontextus felszabadítva'],
          'chat-schedule': ['⏰ /schedule — Időzített feladat', 'Scheduled Tasks'],
          'chat-learn': ['🧠 /learn — Tartós szabály mentése', 'Mentve a memóriába'],
        };
        const [tabTitle, badge] = titles[topic.simType];
        surfaceLabel = `Antigravity Agent — ${topic.name}`;

        const extraRows = {
          'chat-goal': [
            '1. Kiinduló tesztek futtatása → 3 hiba észlelve',
            '2. Hibák javítása iteratívan → 1. és 2. javítva',
            '3. Végső tesztfutás → 100% zöld (cél teljesítve!)',
          ],
          'chat-boost': [
            '1. Peremesetek elemzése (idézőjelek, szóközök, BSD vs GNU)',
            '2. Több megoldási alternatíva összevetése',
            '3. Szigorú verifikáció és regressziós teszt',
          ],
          'chat-teamwork': [
            '🤖 Ügynök #1 (Implementáló): új modul kódolása',
            '🤖 Ügynök #2 (Tesztelő): pytest / node tesztek írása',
            '🤖 Ügynök #3 (Dokumentáló): magyar útmutató frissítése',
          ],
          'chat-compact': [
            'Előtte: 84% kontextusablak telítettség (42 üzenet)',
            'Összefoglaló elkészült: kulcsfájlok + döntések megőrizve',
            'Utána: 18% telítettség — gyors, tiszta folytatás!',
          ],
          'chat-schedule': [
            'Ütemezés felismerve: Cron / Timer bejegyzés létrehozva',
            'Megjelenik: Bal sáv → Scheduled Tasks panel',
            'Értesítés küldése futás befejezésekor',
          ],
          'chat-learn': [
            'Szabály kiemelve a kérésedből',
            'Elmentve: jövőbeli beszélgetésekben automatikusan betöltődik',
            'Bármikor szerkeszthető a Globális / Projekt szabályok között',
          ],
        }[topic.simType];

        bodyHtml = `
          <div class="ide-mock-window">
            <div class="ide-mock-tabbar">
              <span class="ide-tab active">${escapeHtml(tabTitle)}</span>
              <span class="ide-tab-badge">${escapeHtml(badge)}</span>
            </div>
            ${mentionPills}
            <div class="ide-card-body">
              <div class="ide-artifact-title">${escapeHtml(raw)}</div>
              <ul class="ide-checklist">
                ${extraRows
                  .map((r) => `<li><span class="chk done">✓</span> ${escapeHtml(r)}</li>`)
                  .join('')}
              </ul>
            </div>
          </div>
        `;
        logLines = extraRows;
        break;
      }

      case 'browser-agent': {
        surfaceLabel = 'Browser Subagent (Chrome DevTools)';
        const urlMatch = raw.match(/https?:\/\/[^\s]+/);
        const url = urlMatch ? urlMatch[0] : 'http://localhost:8000';
        bodyHtml = `
          <div class="ide-mock-window">
            <div class="ide-mock-tabbar">
              <span class="ide-tab active">🌐 Chrome — ${escapeHtml(url)}</span>
              <span class="ide-tab-badge">DevTools Aktív</span>
            </div>
            <div class="ide-card-body">
              <ul class="ide-checklist">
                <li><span class="chk done">1</span> Oldal megnyitása: <code>${escapeHtml(url)}</code></li>
                <li><span class="chk done">2</span> DOM snapshot &amp; elemek vizsgálata</li>
                <li><span class="chk done">3</span> Interakció (kattintás / gépelés) és konzolhibák ellenőrzése</li>
                <li><span class="chk done">4</span> Képernyőkép &amp; riport visszaküldése a chatbe</li>
              </ul>
            </div>
          </div>
        `;
        logLines = [
          `1. Browser subagent elindítva: ${url}`,
          '2. Console errors: 0 | Network errors: 0',
          '3. Vizuális állapot ellenőrizve és jelentve',
        ];
        break;
      }

      case 'chat-mentions': {
        surfaceLabel = 'Chat Canvas — @ Kontextus Csatolás';
        const items = analysis.mentions.length ? analysis.mentions : ['@js/simulator.js', '@js/commands.js'];
        bodyHtml = `
          <div class="ide-mock-window">
            <div class="ide-mock-tabbar">
              <span class="ide-tab active">📎 Becsatolt kontextus (${items.length})</span>
              <span class="ide-tab-badge">@ Mention</span>
            </div>
            <div class="ide-card-body">
              <div class="ide-mentions" style="margin-bottom:8px;">
                ${items.map((m) => `<span class="ide-mention-pill">${escapeHtml(m)}</span>`).join('')}
              </div>
              <ul class="ide-checklist">
                ${items
                  .map((m) => {
                    const kind = m.includes('terminal')
                      ? 'Terminál napló csatolva'
                      : m.includes('mcp')
                      ? 'MCP eszköz bekötve'
                      : m.endsWith('/')
                      ? 'Mappa tartalma indexelve'
                      : 'Fájl tartalma közvetlenül beolvasva';
                    return `<li><span class="chk done">✓</span> <code>${escapeHtml(m)}</code> — ${kind}</li>`;
                  })
                  .join('')}
              </ul>
            </div>
          </div>
        `;
        logLines = items.map((m, i) => `${i + 1}. Kontextus becsatolva: ${m}`);
        break;
      }

      case 'custom-rules':
      case 'custom-skills':
      case 'custom-mcp': {
        surfaceLabel = 'Workspace Customizations (.agents/)';
        const highlight =
          topic.simType === 'custom-rules'
            ? 'GEMINI.md'
            : topic.simType === 'custom-skills'
            ? 'SKILL.md'
            : /hooks/i.test(raw)
            ? 'hooks.json'
            : /plugin/i.test(raw)
            ? 'plugin.json'
            : 'mcp_config.json';

        const treeRows = [
          { path: 'projekt/', icon: '📂', tag: 'Workspace (1. prioritás)', active: false },
          { path: '├── GEMINI.md', icon: '📜', tag: 'Projekt szabályok', active: highlight === 'GEMINI.md' },
          { path: '└── .agents/', icon: '📁', tag: 'Csapat testreszabások', active: false },
          { path: '    ├── rules/macos-style.md', icon: '📜', tag: 'Tematikus szabály', active: /macos-style/.test(raw) },
          { path: '    ├── skills/macos-script-keszito/SKILL.md', icon: '🧩', tag: 'Progressive Disclosure', active: highlight === 'SKILL.md' },
          { path: '    ├── plugins/sajat-csomag/plugin.json', icon: '📦', tag: 'Plugin csomag', active: highlight === 'plugin.json' },
          { path: '    ├── hooks.json', icon: '🪝', tag: 'Életciklus hook', active: highlight === 'hooks.json' },
          { path: '    └── mcp_config.json', icon: '🔌', tag: 'MCP szerverek', active: highlight === 'mcp_config.json' },
          { path: '~/.gemini/config/', icon: '🌐', tag: 'Globális (3. prioritás)', active: /globális|global|~\/\.gemini/i.test(raw) },
        ];

        bodyHtml = `
          <div class="ide-mock-window">
            <div class="ide-mock-tabbar">
              <span class="ide-tab active">🗂️ Betöltési hierarchia</span>
              <span class="ide-tab-badge">Aktív: ${escapeHtml(highlight)}</span>
            </div>
            <div class="ide-tree-box">
              ${treeRows
                .map(
                  (r) =>
                    `<div class="ide-tree-row${r.active ? ' highlight' : ''}"><span>${r.icon} <code>${escapeHtml(
                      r.path
                    )}</code></span><span class="ide-tree-tag">${escapeHtml(r.tag)}</span></div>`
                )
                .join('')}
            </div>
          </div>
        `;
        logLines = [
          '1. Prioritás: Workspace projekt (.agents/, GEMINI.md) felülírja a globálist',
          topic.simType === 'custom-skills'
            ? '2. Progressive Disclosure: alapból csak a Skill neve + description-je töltődik be!'
            : topic.simType === 'custom-rules'
            ? '2. Deduplikáció: minden szabályfájl legfeljebb egyszer töltődik be körönként'
            : '2. Bővítmény / MCP szerver regisztrálva az Antigravity eszközlistában',
          `3. Jobb alul másolható / letölthető kész "${highlight}" sablon generálva!`,
        ];
        break;
      }

      case 'cli-agy': {
        surfaceLabel = 'macOS Terminál — agy CLI';
        let cliOut = '';
        if (raw.startsWith('/usage')) {
          cliOut = `Antigravity CLI — Kvóta áttekintés\n──────────────────────────────────\nAktív modell : Gemini 4 Neon (High)\nFiók         : Bejelentkezve\nÁllapot      : Aktív kvóta elérhető\nKonfig fájl  : ~/.gemini/antigravity-cli/settings.json`;
        } else if (raw.startsWith('/help')) {
          cliOut = `Elérhető TUI slash parancsok:\n  /help      Összes slash parancs listázása\n  /usage     Aktuális csomag és kvóta állapot\n  /credits   Személyes Google One AI kreditek\n  /compact   Beszélgetés tömörítése\n  /exit      Kilépés (vagy /quit, 2× Ctrl+D)`;
        } else if (raw.startsWith('/exit') || raw.startsWith('/quit')) {
          cliOut = `Munkamenet lezárva. Viszlát!`;
        } else if (raw.includes('--help')) {
          cliOut = `Usage: agy [options] [prompt]\n\nAntigravity CLI — Terminálos AI fejlesztői ügynök\n\nGyakori használat:\n  agy             Interaktív TUI indítása az aktuális mappában\n  agy --help      Összes CLI kapcsoló megjelenítése\n\nKonfiguráció: ~/.gemini/antigravity-cli/settings.json`;
        } else {
          cliOut = `🚀 Antigravity CLI elindítva (./)\nHitelesítés rendben. Írj üzenetet vagy /help parancsot!\nKilépés: Ctrl+D kétszer vagy /exit`;
        }

        bodyHtml = `
          <div class="ide-mock-window">
            <div class="ide-mock-tabbar">
              <span class="ide-tab active">⬛ zsh — agy CLI</span>
              <span class="ide-tab-badge">Terminál</span>
            </div>
            <pre class="ide-cli-pre"><span class="term-line-cmd">$ ${escapeHtml(raw)}</span>\n${escapeHtml(cliOut)}</pre>
          </div>
        `;
        logLines = [
          '1. Parancs: ' + raw,
          '2. Konfig útvonal: ~/.gemini/antigravity-cli/settings.json',
          '3. Kilépés bármikor: Ctrl+D kétszer vagy /exit',
        ];
        break;
      }

      case 'settings-models': {
        surfaceLabel = 'Settings → Models & Usage';
        const cards = [
          { name: 'Gemini 4 Neon', desc: 'Csúcs gondolkodás (Low / Med / High / Extra)', match: /neon/i.test(raw) },
          { name: 'Gemini 4 Carbon', desc: 'Frontier modell mindennapi fejlesztéshez', match: /carbon/i.test(raw) },
          { name: 'Gemini 4 Hydrogen', desc: 'Gyors modell minden csomagban (Free is)', match: /hydrogen/i.test(raw) },
          { name: 'Orchestrator', desc: 'Tervező (Neon/Carbon) + Végrehajtó (Hydrogen)', match: /orchestrator/i.test(raw) },
        ];
        bodyHtml = `
          <div class="ide-mock-window">
            <div class="ide-mock-tabbar">
              <span class="ide-tab active">🧠 Model Selection</span>
              <span class="ide-tab-badge">Antigravity</span>
            </div>
            <div class="ide-tree-box">
              ${cards
                .map(
                  (c) =>
                    `<div class="ide-tree-row${c.match ? ' highlight' : ''}"><span><strong>${escapeHtml(
                      c.name
                    )}</strong></span><span class="ide-tree-tag">${escapeHtml(c.desc)}</span></div>`
                )
                .join('')}
            </div>
          </div>
        `;
        logLines = [
          '1. Válassz a feladat bonyolultsága alapján: gyors rutin → Hydrogen, nehéz tervezés/debug → Neon',
          '2. Gondolkodási szint (Neon): Low / Medium / High / Extra',
          '3. Kvóta megtekintése: Settings → Models & Usage (vagy CLI-ben /usage)',
        ];
        break;
      }

      case 'settings-security': {
        surfaceLabel = 'Settings → Sandbox & Permissions';
        bodyHtml = `
          <div class="ide-mock-window">
            <div class="ide-mock-tabbar">
              <span class="ide-tab active">🛡️ Terminál Sandbox &amp; Policy</span>
              <span class="ide-tab-badge">Védett mód</span>
            </div>
            <div class="ide-tree-box">
              <div class="ide-tree-row highlight"><span>📂 Workspace mappa</span><span class="ide-tree-tag">Írás + Olvasás (Engedélyezve)</span></div>
              <div class="ide-tree-row"><span>📁 /tmp ideiglenes</span><span class="ide-tree-tag">Írás + Olvasás (Engedélyezve)</span></div>
              <div class="ide-tree-row"><span>🔒 Workspace-en kívüli fájlok</span><span class="ide-tree-tag">Ask / Deny (Védett)</span></div>
              <div class="ide-tree-row"><span>🌐 Hálózati elérés (Sandboxban)</span><span class="ide-tree-tag">Blokkolva → Jóváhagyást kér</span></div>
            </div>
          </div>
        `;
        logLines = [
          '1. Standard Sandbox: automatikus futtatás jóváhagyási ablakok nélkül a munkamappán belül',
          '2. Külső hálózat vagy workspace-en kívüli művelet külön jóváhagyást kér',
          '3. Projekt-szintű beállítások mindig felülírják a globális beállítást',
        ];
        break;
      }

      case 'dev-lifecycle': {
        surfaceLabel = 'Fejlesztési életciklus (5 lépés)';
        const steps = [
          { n: '1', label: 'Tisztázás (/grill-me)', desc: 'Cél, bemenet, kimenet, peremesetek', match: /1\.|tisztázás|grill/i.test(raw) },
          { n: '2', label: 'Tervezés (/plan)', desc: 'Fájlok listája + lépések jóváhagyással', match: /2\.|tervezés|plan/i.test(raw) },
          { n: '3', label: 'Kódolás (Agent / ⌘+I)', desc: 'Kis lépések, Visual Diff ellenőrzés', match: /3\.|kódolás|implement/i.test(raw) },
          { n: '4', label: 'Tesztelés (node / pytest / /browser)', desc: 'Automatikus teszt + élő kipróbálás', match: /4\.|teszt/i.test(raw) },
          { n: '5', label: 'Git mentés (git commit)', desc: 'Stabil mérföldkő rögzítése', match: /5\.|git/i.test(raw) },
        ];
        const anySpecific = steps.filter((s) => s.match).length === 1;
        bodyHtml = `
          <div class="ide-mock-window">
            <div class="ide-mock-tabbar">
              <span class="ide-tab active">🔄 Modern AI-fejlesztési folyamat</span>
              <span class="ide-tab-badge">5 fázis</span>
            </div>
            <div class="ide-tree-box">
              ${steps
                .map(
                  (s) =>
                    `<div class="ide-tree-row${anySpecific ? (s.match ? ' highlight' : '') : s.n === '1' ? ' highlight' : ''}">
                      <span><span class="chk done" style="margin-right:6px;">${s.n}</span><strong>${escapeHtml(s.label)}</strong></span>
                      <span class="ide-tree-tag">${escapeHtml(s.desc)}</span>
                    </div>`
                )
                .join('')}
            </div>
          </div>
        `;
        logLines = [
          '1. Minden új funkciót kis, önállóan tesztelhető körökben építs fel!',
          '2. Tervezés (/plan) → Kód → Teszt → Git Commit ciklus tartja stabilan a projektet.',
          '3. Ha bármi elromlik a 3. lépésben, az 5. lépésben mentett Git pontra 1 másodperc alatt visszaléphetsz.',
        ];
        break;
      }

      case 'dev-architecture': {
        surfaceLabel = 'Szoftver rétegek (saját projektünk)';
        const layers = [
          { icon: '🧱', name: 'Szerkezet (index.html)', desc: 'HTML váz, gombok, akadálymentesség', match: /html|szerkezet/i.test(raw) },
          { icon: '🎨', name: 'Kinézet (styles.css)', desc: 'Témák, színek, 3 oszlopos grid', match: /css|kinézet|stílus/i.test(raw) },
          { icon: '📚', name: 'Adat (commands.js / antigravity-data.js)', desc: 'Katalógusok — könnyen bővíthető', match: /adat|commands/i.test(raw) },
          { icon: '⚙️', name: 'Logika (simulator.js)', desc: 'Tiszta motor DOM nélkül → Node-dal tesztelhető!', match: /logika|simulator|motor/i.test(raw) },
          { icon: '🎛️', name: 'UI vezérlés (app.js / antigravity-mode.js)', desc: 'Események, állapot és képernyő frissítés', match: /ui|vezérlés|app\.js/i.test(raw) },
        ];
        bodyHtml = `
          <div class="ide-mock-window">
            <div class="ide-mock-tabbar">
              <span class="ide-tab active">🏗️ Felelősségi körök szétválasztása</span>
              <span class="ide-tab-badge">5 réteg</span>
            </div>
            <div class="ide-tree-box">
              ${layers
                .map(
                  (l) =>
                    `<div class="ide-tree-row${l.match ? ' highlight' : ''}">
                      <span>${l.icon} <strong>${escapeHtml(l.name)}</strong></span>
                      <span class="ide-tree-tag">${escapeHtml(l.desc)}</span>
                    </div>`
                )
                .join('')}
            </div>
          </div>
        `;
        logLines = [
          'Adat → Logika → UI irányú adatáramlás: a logika nem függ a gomboktól!',
          'Ezért tudunk új parancsot (pl. mktemp, find) úgy hozzáadni, hogy a meglévő UI nem törik el.',
          'És ezért futtatható 30+ automatikus teszt böngésző nélkül, 1 másodperc alatt!',
        ];
        break;
      }

      case 'dev-context': {
        surfaceLabel = 'AI Kontextusablak & Memória';
        const isCompact = /compact/i.test(raw);
        const isFresh = /új beszélgetés|tiszta lap/i.test(raw);
        const usedPct = isFresh ? 12 : isCompact ? 20 : 68;
        const barColor = usedPct > 60 ? 'var(--amber)' : 'var(--green)';
        bodyHtml = `
          <div class="ide-mock-window">
            <div class="ide-mock-tabbar">
              <span class="ide-tab active">🧠 Kontextusablak telítettség</span>
              <span class="ide-tab-badge">${usedPct}% használatban</span>
            </div>
            <div class="ide-card-body">
              <div class="ctx-meter-track">
                <div class="ctx-meter-fill" style="width:${usedPct}%; background:${barColor};"></div>
              </div>
              <div class="ide-tree-box" style="padding:8px 0 0;">
                <div class="ide-tree-row highlight"><span>📜 Szabályok (GEMINI.md + /learn)</span><span class="ide-tree-tag">Mindig betöltve (~6%)</span></div>
                <div class="ide-tree-row"><span>📎 Csatolt fájlok (@fájl)</span><span class="ide-tree-tag">${isFresh ? '0 fájl (0%)' : 'Pontos fókusz (~10%)'}</span></div>
                <div class="ide-tree-row"><span>💬 Beszélgetés előzménye</span><span class="ide-tree-tag">${isFresh ? 'Új chat (4%)' : isCompact ? 'Tömörítve /compact-tal (~4%)' : 'Sok régebbi üzenet (~52%)'}</span></div>
              </div>
            </div>
          </div>
        `;
        logLines = [
          `Aktuális telítettség: ${usedPct}% (${usedPct > 60 ? 'Érdemes /compact-ot futtatni!' : 'Tiszta, gyors, pontos válaszok!'})`,
          'Tipp: Ami minden chatben kell (nyelv, macOS BSD, kódstílus), az GEMINI.md-be való, nem a chat előzménybe.',
          'Tipp: Teljesen új funkciónál nyiss új beszélgetést — tiszta fókusszal dolgozik az ügynök!',
        ];
        break;
      }

      case 'dev-prompting': {
        surfaceLabel = 'Prompt Összehasonlító (Rossz vs. Jó)';
        bodyHtml = `
          <div class="ide-mock-window">
            <div class="ide-mock-tabbar">
              <span class="ide-tab active">✍️ 4 elemű fejlesztői prompt képlet</span>
              <span class="ide-tab-badge">Best Practice</span>
            </div>
            <div class="ide-card-body">
              <div class="compare-box bad">
                <strong>❌ Gyenge kérés (túl homályos):</strong>
                <div>"Csinálj bele mentést, meg legyen szebb."</div>
              </div>
              <div class="compare-box good">
                <strong>✅ Profi fejlesztői prompt (4 elem):</strong>
                <div><code>@js/app.js</code> <b>[Hol]</b> Adj hozzá JSON export/import gombot a fejlécbe <b>[Cél]</b>. Külső könyvtár nélkül, offline működjön <b>[Korlát]</b>, és teszteld a visszatöltést <b>[Ellenőrzés]</b>!</div>
              </div>
            </div>
          </div>
        `;
        logLines = [
          '1. HOL? → @fájlnév csatolása (nincs felesleges találgatás)',
          '2. MIT? → Konkrét elvárt viselkedés vagy bemenet → kimenet példa',
          '3. KORLÁT → Mit NE tegyen (pl. nincs külső CDN, maradjon BSD kompatibilis)',
          '4. ELLENŐRZÉS → Honnan tudjuk biztosan, hogy kész (teszt / élő próba)',
        ];
        break;
      }

      case 'dev-diff': {
        surfaceLabel = 'Visual Diff & Code Review';
        bodyHtml = `
          <div class="ide-mock-window">
            <div class="ide-mock-tabbar">
              <span class="ide-tab active">🔍 Diff ellenőrzés — js/app.js</span>
              <span class="ide-tab-badge">Code Review</span>
            </div>
            <div class="ide-code-area">
              <div class="ide-line"><span class="ln">41</span>  function showLabel(userText) {</div>
              <div class="ide-line diff-del"><span class="ln">42</span>-   el.title.innerHTML = userText;        // ⚠️ XSS veszély!</div>
              <div class="ide-line diff-add"><span class="ln">42</span>+   el.title.textContent = userText || ''; // ✅ Biztonságos + üres eset!</div>
              <div class="ide-line"><span class="ln">43</span>  }</div>
            </div>
            <div class="ide-mock-footer">
              <span>✓ Hatáskör tiszta (1 sor)</span>
              <span>✓ Üres érték kezelve</span>
              <span>✓ Biztonságos</span>
            </div>
          </div>
        `;
        logLines = [
          '1. Piros (-) sor: mi törlődött → ellenőrizd, nem tűnt-e el fontos logika!',
          '2. Zöld (+) sor: mi került be → kezeli az üres bemenetet és biztonságos?',
          '3. Ha egy sort nem értesz, jelöld ki és ⌘+I: "Magyarázd el ezt magyarul!"',
        ];
        break;
      }

      case 'dev-debugging': {
        surfaceLabel = 'Hibakeresés (Root Cause Analysis)';
        bodyHtml = `
          <div class="ide-mock-window">
            <div class="ide-mock-tabbar">
              <span class="ide-tab active">🐞 Konzol / Terminál hiba elemzése</span>
              <span class="ide-tab-badge">5 lépés</span>
            </div>
            <pre class="ide-cli-pre"><span class="term-line-err">TypeError: Cannot read properties of null (reading 'value')</span>
<span class="term-line-muted">    at onInputChange (js/app.js:42:18)</span>

<span class="term-line-cmd">→ Gyökérok:</span> Az HTML-ben elírták az id-t ("cmd-inpt" vs "cmd-input").
<span class="term-line-out">→ Helyes javítás:</span> Az id egységesítése (NEM csak "if (el)" elnyelés!).</pre>
          </div>
        `;
        logLines = [
          '1. Mindig az ELSŐ piros sorban lévő hibatípust és fájlnév:sorszám adatot nézd meg!',
          '2. Ne csak "elromlott"-ot írj az AI-nak: csatold a @terminal kimenetet vagy másold be a pontos hibát!',
          '3. A javítás után írj 1 tesztet, hogy a hiba soha ne térhessen vissza.',
        ];
        break;
      }

      case 'dev-testing-git': {
        surfaceLabel = 'Tesztek + Git Biztonsági Háló';
        bodyHtml = `
          <div class="ide-mock-window">
            <div class="ide-mock-tabbar">
              <span class="ide-tab active">🛡️ Git &amp; Teszt munkafolyamat</span>
              <span class="ide-tab-badge">Időgép + Védelem</span>
            </div>
            <pre class="ide-cli-pre"><span class="term-line-cmd">$ git status</span>
On branch main — working tree clean  ✅ (biztos kiindulópont)

<span class="term-line-cmd">$ git checkout -b uj-funkcio</span>
Switched to a new branch 'uj-funkcio'

<span class="term-line-cmd">$ node --check js/*.js &amp;&amp; pytest</span>
ALL TESTS PASSED!  ✅

<span class="term-line-cmd">$ git add . &amp;&amp; git commit -m "Új funkció tesztelve"</span>
[uj-funkcio 7f3a1b2] Új funkció tesztelve  ✅</pre>
          </div>
        `;
        logLines = [
          '1. Git = időgép: minden stabil lépésnél egy git commit → sosem veszítesz el működő kódot!',
          '2. Teszt = riasztórendszer: azonnal szól, ha egy új módosítás elrontott egy régit.',
          '3. Ha egy kísérlet nem vált be: "git restore ." 1 másodperc alatt visszaállít mindent!',
        ];
        break;
      }
    }

    el.simSurfaceBadge.textContent = surfaceLabel;
    el.simStage.innerHTML = bodyHtml;
    el.logOutput.innerHTML = logLines
      .map((l) => `<span class="term-line-out">${escapeHtml(l)}</span>`)
      .join('\n');
  }

  /* -------------------------------------------------------------
   * Élő visszajelzés sáv (középen a fix mező alatt)
   * ----------------------------------------------------------- */

  function renderFeedback(topic, analysis) {
    if (!analysis.text) {
      el.feedback.className = 'live-feedback empty';
      el.feedback.innerHTML = '';
      return;
    }

    el.feedback.innerHTML = '';
    const main = document.createElement('div');
    main.className = 'feedback-main';

    if (analysis.unknownSlash) {
      el.feedback.className = 'live-feedback warn';
      main.innerHTML = `<strong>Ismeretlen slash parancs (${escapeHtml(
        analysis.slashCmd
      )}):</strong> A beépített parancsok: <code>/plan</code>, <code>/grill-me</code>, <code>/goal</code>, <code>/boost</code>, <code>/browser</code>, <code>/learn</code>, <code>/schedule</code>, <code>/compact</code>, <code>/teamwork</code> (CLI-ben: <code>/help</code>, <code>/usage</code>, <code>/exit</code>).`;
      el.feedback.appendChild(main);
      return;
    }

    el.feedback.className = 'live-feedback ok';
    const mentionNote =
      analysis.mentions.length > 0
        ? ` • Csatolt kontextus: ${analysis.mentions.join(', ')}`
        : '';
    main.innerHTML = `<strong>Aktív mód:</strong> ${escapeHtml(topic.name)} (${escapeHtml(
      topic.origin
    )})${escapeHtml(mentionNote)}`;
    el.feedback.appendChild(main);
  }

  /* -------------------------------------------------------------
   * Jobb alsó panel: Kész, másolható / letölthető konfig vagy puska
   * ----------------------------------------------------------- */

  function generateExportContent(topic) {
    const raw = el.input.value.trim();

    if (agyState.savedItems.length > 0 && !['custom-rules', 'custom-skills', 'custom-mcp'].includes(topic.simType)) {
      const lines = [
        '# Saját Antigravity IDE Munkafolyamat & Parancsok',
        '',
        ...agyState.savedItems.map((item, i) => `${i + 1}. \`${item}\``),
        '',
      ];
      return {
        filename: 'antigravity-munkafolyamat.md',
        content: lines.join('\n'),
        tip: 'Másold be bármelyik sort az Antigravity chatbe vagy CLI-be!',
      };
    }

    if (topic.simType === 'custom-rules') {
      return {
        filename: 'GEMINI.md',
        content: `# Projekt Szabályok (Antigravity Rules)\n\n- Mindig magyarul kommunikálj és magyar kommenteket írj.\n- macOS környezetre fejlesztünk: használj BSD parancsokat (pl. \`mkdir -p\`, \`find .\`), ne Linux-specifikus GNU kapcsolókat.\n- Külső CDN-ek helyett önálló, offline is működő megoldásokat készíts.\n- Minden kódmódosítás után futtass szintaxis- és egységteszt ellenőrzést.\n`,
        tip: 'Mentsd el a projekt gyökerébe GEMINI.md néven (vagy .agents/rules/ alá)!',
      };
    }

    if (topic.simType === 'custom-skills') {
      return {
        filename: 'SKILL.md',
        content: `---\nname: macos-script-keszito\ndescription: Biztonságos, macOS BSD kompatibilis .sh scriptek készítése és ellenőrzése.\n---\n\n# macOS Script Készítő Skill\n\n## Lépések\n1. Használj \`#!/bin/zsh\` fejlécet és \`set -e\` hibamegállítást.\n2. Relatív útvonalakhoz kérdezd meg, hogy \`$PWD\` vagy \`cd "$(dirname "$0")"\` legyen-e az alap.\n3. Csak macOS BSD-kompatibilis kapcsolókat használj (\`mkdir -pv\`, \`find . ...\`, \`mktemp -d\`).\n4. Külső lista beolvasásához mindig \`while IFS= read -r sor || [ -n "$sor" ]\` ciklust használj.\n`,
        tip: 'Helyezd el ide: .agents/skills/macos-script-keszito/SKILL.md',
      };
    }

    if (topic.simType === 'custom-mcp') {
      if (/hooks/i.test(raw)) {
        return {
          filename: 'hooks.json',
          content: JSON.stringify(
            {
              hooks: {
                postToolUse: [
                  {
                    matcher: 'edit_file|write_file',
                    command: 'node --check js/app.js',
                  },
                ],
              },
            },
            null,
            2
          ) + '\n',
          tip: 'Helyezd el a .agents/hooks.json fájlban!',
        };
      }
      if (/plugin/i.test(raw)) {
        return {
          filename: 'plugin.json',
          content: JSON.stringify(
            {
              name: 'sajat-macos-csomag',
              version: '1.0.0',
              description: 'Saját macOS szabályok és skillek Antigravity-hez',
              skills: ['./skills'],
              rules: ['./rules'],
            },
            null,
            2
          ) + '\n',
          tip: 'Helyezd el ide: .agents/plugins/sajat-macos-csomag/plugin.json',
        };
      }
      return {
        filename: 'mcp_config.json',
        content: JSON.stringify(
          {
            mcpServers: {
              'sajat-eszkoz': {
                command: 'npx',
                args: ['-y', '@modelcontextprotocol/server-filesystem', '.'],
              },
            },
          },
          null,
          2
        ) + '\n',
        tip: 'Mentsd el a .agents/mcp_config.json vagy ~/.gemini/config/mcp_config.json fájlba!',
      };
    }

    if (topic.simType === 'cli-agy') {
      return {
        filename: 'agy-cli-parancsok.sh',
        content: `#!/bin/zsh\n# Antigravity CLI (agy) gyorsparancsok macOS Terminálhoz\n\n# 1) CLI súgó megtekintése\nagy --help\n\n# 2) Interaktív ügynök indítása az aktuális mappában\n# agy\n\n# TUI-n belüli slash parancsok: /help, /usage, /compact, /exit\n`,
        tip: 'Futtatás macOS Terminálban: agy (vagy agy --help)',
      };
    }

    if (topic.simType === 'dev-testing-git') {
      return {
        filename: 'git-es-teszt-puska.sh',
        content: `#!/bin/zsh\n# Mindennapi Git + Teszt biztonsági háló AI-fejlesztéshez\n\n# 1) Kiinduló állapot ellenőrzése\ngit status\n\n# 2) Külön kísérleti ág létrehozása új funkcióhoz\ngit checkout -b uj-funkcio\n\n# 3) Módosítások átnézése (diff) és tesztek futtatása\ngit diff\n# pytest  (Python projektnél)  vagy  node --check js/*.js\n\n# 4) Ha minden zöld -> mentési pont rögzítése\ngit add .\ngit commit -m "Új funkció implementálva és tesztelve"\n\n# 5) Vészhelyzeti visszaállítás (utolsó commit állapotára)\n# git restore .\n`,
        tip: 'Mentsd el puskának, vagy futtasd lépésenként macOS Terminálban!',
      };
    }

    if (topic.simType === 'dev-prompting') {
      return {
        filename: 'jo-prompt-sablonok.md',
        content: `# 4 elemű fejlesztői prompt sablonok (Antigravity IDE)\n\n## 1) Új funkció kérése\n\`\`\`\n/plan @fájl1 @fájl2\nCél: [mit építsünk]\nKorlátok: [pl. nincs külső könyvtár, macOS BSD kompatibilis, ne nyúlj a stílushoz]\nEllenőrzés: [milyen teszttel / próbával bizonyítjuk, hogy kész]\n\`\`\`\n\n## 2) Hibajelentés (Bug report)\n\`\`\`\n@fájl @terminal\nHiba: [pontos hibaüzenet]\nLépések: [mit kattintottam / futtattam]\nElvárt: [minek kellett volna történnie]\nTényleges: [mi történt helyette]\nKérés: Előbb keresd meg a gyökérokot, majd javítsd és írj rá tesztet!\n\`\`\`\n\n## 3) Kód megértése\n\`\`\`\n@fájl Magyarázd el magyarul, egy konkrét példán végigkövetve, hogyan működik a [függvény_neve]!\n\`\`\`\n`,
        tip: 'Töltsd le vagy másold ki — bármelyik feladatnál azonnal behelyettesíthető!',
      };
    }

    if (topic.simType === 'dev-lifecycle') {
      return {
        filename: 'fejlesztesi-ciklus-checklist.md',
        content: `# 5 lépéses AI-fejlesztési ellenőrzőlista\n\n- [ ] **1. Tisztázás** (\`/grill-me\`): Pontosan tudom a célt, bemenetet, kimenetet és a kivételeket.\n- [ ] **2. Tervezés** (\`/plan\`): Átnéztem és jóváhagytam, mely fájlok fognak változni.\n- [ ] **3. Kódolás** (Agent / \`⌘+I\` / \`Tab\`): Kis lépésekben haladtunk, átnéztem a piros/zöld Diffet.\n- [ ] **4. Tesztelés**: Lefutottak az automatikus tesztek és élőben is kipróbáltam (\`/browser\` / Terminál).\n- [ ] **5. Git mentés**: \`git status\` → \`git diff\` → \`git commit -m "..."\` rögzítve.\n`,
        tip: 'Használd minden új funkciónál — ezzel marad mindig stabil és átlátható a projekted!',
      };
    }

    return {
      filename: topic.exportFilename || 'antigravity-prompt.md',
      content: `# Antigravity — ${topic.name}\n\n## Aktív parancs / prompt\n\`\`\`\n${raw || topic.defaultTemplate}\n\`\`\`\n\n## Használat\n${topic.summary}\n\n## Példák\n${(topic.examples || [])
        .map((e) => `- \`${e}\``)
        .join('\n')}\n`,
      tip: 'Másold ki a promptot és illeszd be közvetlenül az Antigravity IDE / App chat mezőjébe!',
    };
  }

  // Angol módban a letöltött és másolt sablon is angol (../i18n.js)
  function translatedExport(topic) {
    const exp = generateExportContent(topic);
    if (window.I18N && window.I18N.tr) exp.content = window.I18N.tr(exp.content);
    return exp;
  }

  function renderExportPanel() {
    const topic = getAgyTopic(agyState.selectedId) || AGY_TOPICS[0];
    const exp = translatedExport(topic);
    el.exportFilename.textContent = exp.filename;
    el.exportCode.textContent = exp.content;
    el.exportTip.textContent = exp.tip;
  }

  async function copyExport() {
    const topic = getAgyTopic(agyState.selectedId) || AGY_TOPICS[0];
    const exp = translatedExport(topic);
    try {
      await navigator.clipboard.writeText(exp.content);
      showToast(`Vágólapra másolva (${exp.filename})!`);
    } catch (_) {
      const ta = document.createElement('textarea');
      ta.value = exp.content;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      showToast(`Vágólapra másolva (${exp.filename})!`);
    }
  }

  function downloadExport() {
    const topic = getAgyTopic(agyState.selectedId) || AGY_TOPICS[0];
    const exp = translatedExport(topic);
    const blob = new Blob([exp.content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = exp.filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast(`Letöltve: ${exp.filename}`);
  }

  /* -------------------------------------------------------------
   * Frissítés & Események
   * ----------------------------------------------------------- */

  function refreshPreview() {
    const analysis = analyzeAgyInput(el.input.value);
    const topic = getAgyTopic(agyState.selectedId) || AGY_TOPICS[0];
    renderFeedback(topic, analysis);
    renderSimulatedIde(topic, analysis);
    renderExportPanel();
  }

  function onInputChange() {
    const analysis = analyzeAgyInput(el.input.value);
    if (analysis.detectedTopicId && analysis.detectedTopicId !== agyState.selectedId) {
      agyState.selectedId = analysis.detectedTopicId;
      renderTopicList();
      renderTopicDetails();
    } else {
      // Kiemelés frissítése a mintákon
      renderTopicDetails();
    }
    refreshPreview();
  }

  function initAgyMode() {
    if (initialized) return;
    initialized = true;

    el = {
      topicCount: document.getElementById('agy-topic-count'),
      search: document.getElementById('agy-search'),
      categoryFilters: document.getElementById('agy-category-filters'),
      topicList: document.getElementById('agy-topic-list'),

      form: document.getElementById('agy-command-form'),
      input: document.getElementById('agy-command-input'),
      feedback: document.getElementById('agy-live-feedback'),
      examplesContainer: document.getElementById('agy-examples-container'),

      detailName: document.getElementById('agy-detail-name'),
      detailOrigin: document.getElementById('agy-detail-origin'),
      detailSummary: document.getElementById('agy-detail-summary'),
      detailSyntax: document.getElementById('agy-detail-syntax'),
      shortcutsBox: document.getElementById('agy-shortcuts-box'),
      detailModCount: document.getElementById('agy-mod-count'),
      modifiersList: document.getElementById('agy-modifiers-list'),
      tipsBox: document.getElementById('agy-tips-box'),

      savedCount: document.getElementById('agy-saved-count'),
      savedEmptyHint: document.getElementById('agy-saved-empty-hint'),
      savedList: document.getElementById('agy-saved-list'),
      btnUndo: document.getElementById('agy-btn-undo'),
      btnClear: document.getElementById('agy-btn-clear'),

      simSurfaceBadge: document.getElementById('agy-sim-surface'),
      simStage: document.getElementById('agy-sim-stage'),
      logOutput: document.getElementById('agy-log-output'),

      exportFilename: document.getElementById('agy-export-filename'),
      exportCode: document.getElementById('agy-export-code'),
      exportTip: document.getElementById('agy-export-tip'),
      btnCopy: document.getElementById('agy-btn-copy'),
      btnDownload: document.getElementById('agy-btn-download'),
    };

    loadAgyState();

    const startTopic = getAgyTopic(agyState.selectedId) || AGY_TOPICS[0];
    el.input.value = startTopic.defaultTemplate;

    el.search.addEventListener('input', () => {
      agyState.searchQuery = el.search.value;
      renderTopicList();
    });

    el.input.addEventListener('input', onInputChange);

    el.form.addEventListener('submit', (e) => {
      e.preventDefault();
      const val = el.input.value.trim();
      if (!val) return;
      agyState.savedItems.push(val);
      saveAgyState();
      renderSavedList();
      renderExportPanel();
      showToast('Mentve az Antigravity puskádba!');
    });

    el.btnUndo.addEventListener('click', () => {
      if (agyState.savedItems.length === 0) return;
      const popped = agyState.savedItems.pop();
      el.input.value = popped;
      saveAgyState();
      renderSavedList();
      onInputChange();
    });

    el.btnClear.addEventListener('click', () => {
      agyState.savedItems = [];
      saveAgyState();
      renderSavedList();
      renderExportPanel();
      showToast('Mentett lista törölve');
    });

    el.btnCopy.addEventListener('click', copyExport);
    el.btnDownload.addEventListener('click', downloadExport);

    renderCategories();
    renderTopicList();
    renderTopicDetails();
    renderSavedList();
    refreshPreview();
  }

  /* -------------------------------------------------------------
   * Felső ág-váltó (macOS Terminál <-> Antigravity IDE <-> Claude Code)
   * ----------------------------------------------------------- */

  const MODE_STORAGE_KEY = 'sim-active-branch-v1';

  function setActiveBranch(branch) {
    const macWs = document.getElementById('workspace-macos');
    const agyWs = document.getElementById('workspace-agy');
    const ccWs = document.getElementById('workspace-claude');
    const btnMac = document.getElementById('branch-macos');
    const btnAgy = document.getElementById('branch-agy');
    const btnCc = document.getElementById('branch-claude');
    const cwdPill = document.querySelector('.cwd-pill');
    const titleEl = document.getElementById('brand-title');
    const subEl = document.getElementById('brand-subtitle');

    const active = branch === 'agy' || branch === 'claude' ? branch : 'macos';
    if (macWs) macWs.hidden = active !== 'macos';
    if (agyWs) agyWs.hidden = active !== 'agy';
    if (ccWs) ccWs.hidden = active !== 'claude';

    if (btnMac) {
      btnMac.classList.toggle('active', active === 'macos');
      btnMac.setAttribute('aria-selected', String(active === 'macos'));
    }
    if (btnAgy) {
      btnAgy.classList.toggle('active', active === 'agy');
      btnAgy.setAttribute('aria-selected', String(active === 'agy'));
    }
    if (btnCc) {
      btnCc.classList.toggle('active', active === 'claude');
      btnCc.setAttribute('aria-selected', String(active === 'claude'));
    }

    if (cwdPill) cwdPill.style.display = active === 'macos' ? 'flex' : 'none';

    if (titleEl) {
      titleEl.textContent =
        active === 'agy'
          ? 'Antigravity IDE Oktató'
          : active === 'claude'
          ? 'Claude Code Oktató'
          : 'macOS Parancs Szimulátor';
    }
    if (subEl) {
      subEl.innerHTML =
        active === 'agy'
          ? 'Fejlesztés alapjai, <code>/slash</code> módok, <code>@</code> említések &amp; <code>.agents/</code> sablonok'
          : active === 'claude'
          ? 'Indítása, tervezése (<code>/plan</code>, <code>CLAUDE.md</code>), működtetése &amp; <code>claude -p</code>'
          : 'Élő hatás-előnézet &amp; futtatható <code>.sh</code> script készítő';
    }

    if (active === 'agy') {
      initAgyMode();
    } else if (active === 'claude' && typeof window.MacSim.initClaudeMode === 'function') {
      window.MacSim.initClaudeMode();
    }

    try {
      localStorage.setItem(MODE_STORAGE_KEY, active);
    } catch (_) {
      // ignore
    }
  }

  document.addEventListener('DOMContentLoaded', () => {
    const btnMac = document.getElementById('branch-macos');
    const btnAgy = document.getElementById('branch-agy');
    const btnCc = document.getElementById('branch-claude');
    if (!btnMac || !btnAgy) return;

    btnMac.addEventListener('click', () => setActiveBranch('macos'));
    btnAgy.addEventListener('click', () => setActiveBranch('agy'));
    if (btnCc) btnCc.addEventListener('click', () => setActiveBranch('claude'));

    let initial = 'macos';
    try {
      if (window.location.hash === '#antigravity') initial = 'agy';
      else if (window.location.hash === '#claude') initial = 'claude';
      else {
        const saved = localStorage.getItem(MODE_STORAGE_KEY);
        if (saved === 'agy' || saved === 'macos' || saved === 'claude') initial = saved;
      }
    } catch (_) {
      // ignore
    }
    setActiveBranch(initial);
  });

  window.MacSim.setActiveBranch = setActiveBranch;
})();
