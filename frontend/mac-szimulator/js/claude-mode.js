(function () {
  'use strict';

  const { CLAUDE_TOPICS, getClaudeTopic } = window.MacSim;
  const CC_STORAGE_KEY = 'claude-code-guide-v1';

  const ccState = {
    selectedId: 'cc-install',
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
    clearTimeout(window.__ccToastTimer);
    window.__ccToastTimer = setTimeout(() => {
      toast.classList.remove('show');
    }, 2400);
  }

  function saveCcState() {
    try {
      localStorage.setItem(
        CC_STORAGE_KEY,
        JSON.stringify({
          selectedId: ccState.selectedId,
          savedItems: ccState.savedItems,
        })
      );
    } catch (_) {
      // ignore
    }
  }

  function loadCcState() {
    try {
      const raw = localStorage.getItem(CC_STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (parsed.selectedId && getClaudeTopic(parsed.selectedId)) {
        ccState.selectedId = parsed.selectedId;
      }
      if (Array.isArray(parsed.savedItems)) {
        ccState.savedItems = parsed.savedItems;
      }
    } catch (_) {
      // ignore
    }
  }

  /* -------------------------------------------------------------
   * Élő bemenet-elemző Claude Code parancsokhoz
   * ----------------------------------------------------------- */

  function analyzeCcInput(raw) {
    const text = (raw || '').trim();
    const mentions = [];
    const mentionRe = /(^|\s)(@[^\s,;]+)/g;
    let m;
    while ((m = mentionRe.exec(text)) !== null) {
      mentions.push(m[2]);
    }

    const lower = text.toLowerCase();
    let detectedId = null;

    if (lower.startsWith('curl ') || lower.startsWith('claude --version') || lower.startsWith('claude auth') || lower.startsWith('claude update')) {
      detectedId = 'cc-install';
    } else if (lower.includes('| claude -p') || lower.startsWith('claude -p')) {
      detectedId = 'cc-headless';
    } else if (lower.startsWith('claude mcp') || lower.startsWith('config:')) {
      detectedId = 'cc-settings';
    } else if (/^claude(\s|$)/.test(lower) || lower.startsWith('/resume')) {
      detectedId = 'cc-launch';
    } else if (lower.startsWith('/init')) {
      detectedId = 'cc-init';
    } else if (lower.startsWith('/plan') || lower.startsWith('shift+tab')) {
      detectedId = 'cc-plan';
    } else if (lower.startsWith('rutin:') || lower.startsWith('routine:')) {
      detectedId = 'cc-workflow';
    } else if (text.startsWith('!') || lower.startsWith('ctrl+') || lower.startsWith('esc') || text.startsWith('@')) {
      detectedId = 'cc-shortcuts';
    } else if (lower.startsWith('/context') || lower.startsWith('/compact') || lower.startsWith('/clear') || lower.startsWith('/btw')) {
      detectedId = 'cc-context';
    } else if (lower.startsWith('/diff') || lower.startsWith('/rewind')) {
      detectedId = 'cc-rewind';
    } else if (lower.startsWith('/model') || lower.startsWith('/memory')) {
      detectedId = 'cc-model-memory';
    }

    const slashMatch = text.match(/^(\/[a-z-]+)/i);
    const slashCmd = slashMatch ? slashMatch[1].toLowerCase() : null;
    const knownSlashes = new Set([
      '/init', '/plan', '/memory', '/context', '/compact', '/clear',
      '/btw', '/diff', '/rewind', '/resume', '/model', '/help', '/exit', '/quit',
    ]);
    const unknownSlash = slashCmd && !knownSlashes.has(slashCmd);

    return {
      text,
      mentions,
      slashCmd,
      unknownSlash,
      detectedId,
      isBashMode: text.startsWith('!'),
    };
  }

  /* -------------------------------------------------------------
   * Bal oszlop: Kategóriák & Témakörök
   * ----------------------------------------------------------- */

  function renderCategories() {
    const cats = ['Összes', ...new Set(CLAUDE_TOPICS.map((t) => t.category))];
    el.categoryFilters.innerHTML = '';
    for (const cat of cats) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'cat-chip' + (ccState.activeCategory === cat ? ' active' : '');
      btn.textContent = cat;
      btn.addEventListener('click', () => {
        ccState.activeCategory = cat;
        renderCategories();
        renderTopicList();
      });
      el.categoryFilters.appendChild(btn);
    }
  }

  function renderTopicList() {
    const q = ccState.searchQuery.trim().toLowerCase();
    const filtered = CLAUDE_TOPICS.filter((t) => {
      const catOk = ccState.activeCategory === 'Összes' || t.category === ccState.activeCategory;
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
      li.className = 'command-item' + (topic.id === ccState.selectedId ? ' active' : '');
      li.setAttribute('role', 'option');
      li.setAttribute('aria-selected', topic.id === ccState.selectedId ? 'true' : 'false');
      li.tabIndex = 0;

      li.innerHTML = `
        <div class="command-item-top">
          <span class="command-item-name">${escapeHtml(topic.name)}</span>
          <span class="command-item-flags">${escapeHtml(topic.displayBadge)}</span>
        </div>
        <span class="command-item-desc">${escapeHtml(topic.shortDesc)}</span>
      `;

      const selectThis = () => {
        ccState.selectedId = topic.id;
        el.input.value = topic.defaultTemplate;
        saveCcState();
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
   * Középső oszlop: Részletek, billentyűk, minták, mentett lista
   * ----------------------------------------------------------- */

  function renderTopicDetails() {
    const topic = getClaudeTopic(ccState.selectedId) || CLAUDE_TOPICS[0];
    if (!topic) return;

    el.detailName.textContent = topic.name;
    el.detailOrigin.textContent = topic.origin;
    el.detailSummary.textContent = topic.summary;
    el.detailSyntax.textContent = topic.syntax;
    el.detailModCount.textContent = String((topic.modifiers || []).length);

    el.examplesContainer.innerHTML = '';
    for (const ex of topic.examples || []) {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'example-chip';
      chip.textContent = ex;
      chip.title = 'Kattints a kipróbáláshoz';
      chip.addEventListener('click', () => {
        el.input.value = ex;
        onInputChange();
        el.input.focus();
      });
      el.examplesContainer.appendChild(chip);
    }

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

    if (topic.tips && topic.tips.length > 0) {
      el.tipsBox.style.display = 'block';
      el.tipsBox.innerHTML = `
        <strong>Claude Code tippek (${escapeHtml(topic.name)}):</strong>
        <ul>${topic.tips.map((t) => `<li>${escapeHtml(t)}</li>`).join('')}</ul>
      `;
    } else {
      el.tipsBox.style.display = 'none';
    }
  }

  function renderSavedList() {
    el.savedCount.textContent = String(ccState.savedItems.length);
    el.btnUndo.disabled = ccState.savedItems.length === 0;
    el.btnClear.disabled = ccState.savedItems.length === 0;
    el.savedEmptyHint.style.display = ccState.savedItems.length === 0 ? 'block' : 'none';

    el.savedList.innerHTML = '';
    ccState.savedItems.forEach((cmd, idx) => {
      const li = document.createElement('li');
      li.className = 'step-item';

      const num = document.createElement('span');
      num.className = 'step-num';
      num.textContent = String(idx + 1);

      const code = document.createElement('span');
      code.className = 'step-cmd';
      code.textContent = cmd;
      code.title = 'Kattints a betöltéshez';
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
        const tmp = ccState.savedItems[idx - 1];
        ccState.savedItems[idx - 1] = ccState.savedItems[idx];
        ccState.savedItems[idx] = tmp;
        saveCcState();
        renderSavedList();
        renderExportPanel();
      });

      const btnDown = document.createElement('button');
      btnDown.type = 'button';
      btnDown.className = 'icon-btn';
      btnDown.textContent = '↓';
      btnDown.disabled = idx === ccState.savedItems.length - 1;
      btnDown.addEventListener('click', () => {
        const tmp = ccState.savedItems[idx + 1];
        ccState.savedItems[idx + 1] = ccState.savedItems[idx];
        ccState.savedItems[idx] = tmp;
        saveCcState();
        renderSavedList();
        renderExportPanel();
      });

      const btnDel = document.createElement('button');
      btnDel.type = 'button';
      btnDel.className = 'icon-btn danger';
      btnDel.textContent = '✕';
      btnDel.addEventListener('click', () => {
        ccState.savedItems.splice(idx, 1);
        saveCcState();
        renderSavedList();
        renderExportPanel();
      });

      controls.append(btnUp, btnDown, btnDel);
      li.append(num, code, controls);
      el.savedList.appendChild(li);
    });
  }

  /* -------------------------------------------------------------
   * Jobb felső panel: Szimulált Claude Code TUI / Terminál nézet
   * ----------------------------------------------------------- */

  function renderSimulatedClaude(topic, analysis) {
    const raw = analysis.text || topic.defaultTemplate;
    const mentionPills = analysis.mentions.length
      ? `<div class="ide-mentions">${analysis.mentions
          .map((m) => `<span class="ide-mention-pill">${escapeHtml(m)}</span>`)
          .join('')}</div>`
      : '';

    let surfaceLabel = 'Claude Code TUI';
    let bodyHtml = '';
    let logLines = [];

    switch (topic.simType) {
      case 'cc-install': {
        surfaceLabel = 'macOS Terminál — Telepítés';
        let out = '';
        if (raw.includes('--version')) {
          out = 'Claude Code telepítve és elérhető a PATH-ban ✅';
        } else if (raw.includes('auth login')) {
          out = 'Böngésző megnyitása hitelesítéshez...\n✓ Sikeres bejelentkezés (Claude fiók összekötve)!';
        } else if (raw.includes('update')) {
          out = 'Frissítések keresése...\n✓ Claude Code naprakész!';
        } else {
          out = 'Claude Code telepítése macOS-re...\n✓ Bináris telepítve: ~/.local/bin/claude\nKövetkező lépés: claude auth login';
        }
        bodyHtml = `
          <div class="ide-mock-window">
            <div class="ide-mock-tabbar">
              <span class="ide-tab active">⬛ zsh — macOS Terminál</span>
              <span class="cc-mode-pill">Telepítés</span>
            </div>
            <pre class="ide-cli-pre"><span class="term-line-cmd">$ ${escapeHtml(raw)}</span>\n${escapeHtml(out)}</pre>
          </div>
        `;
        logLines = [
          '1. Telepítés: curl -fsSL https://claude.ai/install.sh | bash',
          '2. Belépés: claude auth login (böngészős bejelentkezés)',
          '3. Indítás: cd <projekt_mappa> && claude',
        ];
        break;
      }

      case 'cc-launch': {
        surfaceLabel = 'Claude Code TUI — Indítás';
        let out = '';
        if (raw.includes(' -c')) {
          out = '↻ Utolsó munkamenet visszatöltve ebből a mappából...\n   Előző téma: szimulátor parancsok bővítése (14 üzenet)\n> Folytathatjuk, ahol abbahagytuk!';
        } else if (raw.startsWith('/resume')) {
          out = 'Korábbi munkamenetek ebben a projektben:\n  [1] Ma 06:10 — find és mktemp szimuláció\n  [2] Tegnap  — index.html 3 oszlopos felület\nNyilakkal válassz, Enterrel betölti!';
        } else {
          out = '🟠 Üdv a Claude Code-ban!\n   Munkamappa : ./ (aktuális projekt)\n   Memória    : CLAUDE.md betöltve ✓\n   Mód        : Normal (Shift+Tab: Plan Mode / Auto-Accept)';
        }
        bodyHtml = `
          <div class="ide-mock-window">
            <div class="ide-mock-tabbar">
              <span class="ide-tab active">🟠 Claude Code — ./projekt</span>
              <span class="cc-mode-pill">Aktív TUI</span>
            </div>
            <pre class="ide-cli-pre"><span class="term-line-cmd">$ ${escapeHtml(raw)}</span>\n${escapeHtml(out)}</pre>
          </div>
        `;
        logLines = [
          '1. Mindig a projekted mappájából indítsd a "claude" parancsot!',
          '2. Indításkor automatikusan beolvassa a CLAUDE.md fájlt és a .claude/ beállításokat.',
          '3. Ha bezártad a terminált: "claude -c" azonnal folytatja a legutóbbi beszélgetést.',
        ];
        break;
      }

      case 'cc-init': {
        surfaceLabel = '/init — CLAUDE.md létrehozása';
        bodyHtml = `
          <div class="ide-mock-window">
            <div class="ide-mock-tabbar">
              <span class="ide-tab active">📜 CLAUDE.md (Projekt memória)</span>
              <span class="cc-mode-pill">/init kész</span>
            </div>
            <div class="ide-tree-box">
              <div class="ide-tree-row"><span>📂 projekt/</span><span class="ide-tree-tag">Projekt gyökér</span></div>
              <div class="ide-tree-row highlight"><span>├── 📜 CLAUDE.md</span><span class="ide-tree-tag">Minden indításkor betöltve!</span></div>
              <div class="ide-tree-row"><span>├── 📁 .claude/settings.json</span><span class="ide-tree-tag">Csapat jogosultságok</span></div>
              <div class="ide-tree-row"><span>└── 📄 index.html, js/*</span><span class="ide-tree-tag">Feltérképezett forráskód</span></div>
            </div>
          </div>
        `;
        logLines = [
          '1. /init átvizsgálta a projekt mappáit, build- és tesztparancsait',
          '2. Létrehozta a CLAUDE.md fájlt — ezt minden jövőbeli munkamenet elején elolvassa',
          '3. Jobb alul azonnal letölthetsz egy kész, magyar nyelvű CLAUDE.md sablont!',
        ];
        break;
      }

      case 'cc-plan': {
        surfaceLabel = '⏸ PLAN MODE (Csak olvasás)';
        const task = raw.replace(/^(\/plan|Shift\+Tab)\s*/i, '').replace(/^#\s*/, '').trim() || 'Feladat megtervezése';
        bodyHtml = `
          <div class="ide-mock-window">
            <div class="ide-mock-tabbar">
              <span class="ide-tab active">⏸ Plan Mode — Csak olvasás &amp; Tervezés</span>
              <span class="cc-mode-pill plan">NO EDITS</span>
            </div>
            ${mentionPills}
            <div class="ide-card-body">
              <div class="ide-artifact-title">Terv: ${escapeHtml(task)}</div>
              <ul class="ide-checklist">
                <li><span class="chk done">✓</span> Fájlok beolvasása és függőségek feltérképezése (csak olvasás)</li>
                <li><span class="chk pending">1</span> Érintett fájlok és módosítások pontos listája</li>
                <li><span class="chk pending">2</span> Kockázatok és peremesetek összefoglalása</li>
                <li><span class="chk pending">3</span> Jóváhagyásod után váltás szerkesztésre!</li>
              </ul>
            </div>
            <div class="ide-mock-footer">
              <span><kbd>Shift+Tab</kbd> Módváltás</span>
              <span class="ide-btn-fake ok">✓ Terv elfogadása &amp; végrehajtás</span>
              <span class="ide-btn-fake">✎ Finomítás</span>
            </div>
          </div>
        `;
        logLines = [
          '1. Plan Mode aktív → fájlírás és módosító bash parancs BLOKKOLVA!',
          '2. Claude átolvassa a kódbázist és strukturált tervet készít eléd.',
          '3. Ha jóváhagyod, átvált végrehajtásra — ha változtatnál, még írás előtt pontosíthatod!',
        ];
        break;
      }

      case 'cc-workflow': {
        surfaceLabel = '4 lépéses Claude Code rutin';
        const rows = [
          { n: '1', t: 'Alapozás (/init)', d: 'CLAUDE.md projekt-memória létrehozása', m: /1\.|init|alap/i.test(raw) },
          { n: '2', t: 'Tervezés (Shift+Tab → Plan)', d: 'Csak olvasás, @fájl csatolás, terv jóváhagyás', m: /2\.|plan|terv/i.test(raw) },
          { n: '3', t: 'Kódolás & /diff', d: 'Végrehajtás + változások átnézése (vagy /rewind)', m: /3\.|diff|működ/i.test(raw) },
          { n: '4', t: 'Teszt (!parancs) & /clear', d: 'Ellenőrzés, git commit, majd tiszta lap új feladathoz', m: /4\.|clear|lezár|teszt/i.test(raw) },
        ];
        const single = rows.filter((r) => r.m).length === 1;
        bodyHtml = `
          <div class="ide-mock-window">
            <div class="ide-mock-tabbar">
              <span class="ide-tab active">🔄 Profi Claude Code munkamenet</span>
              <span class="cc-mode-pill">4 lépés</span>
            </div>
            <div class="ide-tree-box">
              ${rows
                .map(
                  (r) =>
                    `<div class="ide-tree-row${single ? (r.m ? ' highlight' : '') : r.n === '2' ? ' highlight' : ''}">
                      <span><span class="chk done" style="margin-right:6px;">${r.n}</span><strong>${escapeHtml(r.t)}</strong></span>
                      <span class="ide-tree-tag">${escapeHtml(r.d)}</span>
                    </div>`
                )
                .join('')}
            </div>
          </div>
        `;
        logLines = [
          '1. /init: egyszer az elején beállítja a projekt kontextust.',
          '2. Shift+Tab (Plan Mode): gondolkodás kódírás előtt.',
          '3. /diff + !teszt + git commit + /clear: tiszta, ellenőrzött lezárás!',
        ];
        break;
      }

      case 'cc-shortcuts': {
        surfaceLabel = analysis.isBashMode ? '⚡ Bash mód (!parancs)' : 'Interaktív TUI vezérlés';
        if (analysis.isBashMode) {
          const bashCmd = raw.slice(1).trim() || 'git status';
          bodyHtml = `
            <div class="ide-mock-window">
              <div class="ide-mock-tabbar">
                <span class="ide-tab active">⚡ Közvetlen Bash mód (!)</span>
                <span class="cc-mode-pill">Kimenet → Kontextus</span>
              </div>
              <pre class="ide-cli-pre"><span class="term-line-cmd">! ${escapeHtml(bashCmd)}</span>
<span class="term-line-out">✓ Parancs lefutott helyben (exit 0)</span>
<span class="term-line-preview">📎 A kimenet automatikusan bekerült Claude kontextusába!</span></pre>
            </div>
          `;
          logLines = [
            `1. Helyi parancs futtatva közvetlenül a gépeden: ${bashCmd}`,
            '2. Nem kell másolgatni — Claude rögtön látja a terminál kimenetét a következő válaszához!',
          ];
        } else {
          bodyHtml = `
            <div class="ide-mock-window">
              <div class="ide-mock-tabbar">
                <span class="ide-tab active">⌨️ Legfontosabb Claude Code vezérlők</span>
                <span class="cc-mode-pill">macOS TUI</span>
              </div>
              ${mentionPills}
              <div class="ide-tree-box">
                <div class="ide-tree-row highlight"><span><kbd>Shift+Tab</kbd></span><span class="ide-tree-tag">Normal ↔ Auto-Accept ↔ Plan Mode</span></div>
                <div class="ide-tree-row"><span><kbd>!parancs</kbd></span><span class="ide-tree-tag">Bash futtatás → kimenet a kontextusba</span></div>
                <div class="ide-tree-row"><span><kbd>@fájl</kbd></span><span class="ide-tree-tag">Pontos fájl csatolása Tab kiegészítéssel</span></div>
                <div class="ide-tree-row"><span><kbd>Esc</kbd> / <kbd>Esc Esc</kbd></span><span class="ide-tree-tag">Megállítás / Checkpoint visszalépés</span></div>
                <div class="ide-tree-row"><span><kbd>Ctrl+O</kbd> / <kbd>Ctrl+G</kbd></span><span class="ide-tree-tag">Tool napló / Szerkesztés külső editorban</span></div>
              </div>
            </div>
          `;
          logLines = [
            '1. Shift+Tab: a leggyakrabban használt billentyű (módváltás).',
            '2. Esc: bármikor leállítja, ha rossz irányba indult; Esc Esc: visszagörgetés!',
            '3. !parancs és @fájl: gyors kontextus-beadás másolgatás nélkül.',
          ];
        }
        break;
      }

      case 'cc-context': {
        surfaceLabel = 'Kontextusablak felügyelet';
        const isClear = raw.startsWith('/clear');
        const isCompact = raw.startsWith('/compact');
        const isBtw = raw.startsWith('/btw');
        const pct = isClear ? 8 : isCompact ? 22 : isBtw ? 64 : 64;
        const barColor = pct > 55 ? 'var(--amber)' : 'var(--green)';
        bodyHtml = `
          <div class="ide-mock-window">
            <div class="ide-mock-tabbar">
              <span class="ide-tab active">📊 /context — Token használat</span>
              <span class="cc-mode-pill">${pct}% tele</span>
            </div>
            <div class="ide-card-body">
              <div class="ctx-meter-track">
                <div class="ctx-meter-fill" style="width:${pct}%; background:${barColor};"></div>
              </div>
              <div class="ide-tree-box" style="padding:8px 0 0;">
                <div class="ide-tree-row highlight"><span>📜 CLAUDE.md + Rendszer</span><span class="ide-tree-tag">Mindig megmarad (8%)</span></div>
                <div class="ide-tree-row"><span>💬 Beszélgetés + Eszközök</span><span class="ide-tree-tag">${
                  isClear
                    ? '0% — Teljesen kiürítve (/clear)!'
                    : isCompact
                    ? '14% — Tömörítve (/compact)!'
                    : isBtw
                    ? '56% — /btw nem növelte a fő szálat!'
                    : '56% — Sok beolvasott fájl'
                }</span></div>
              </div>
            </div>
          </div>
        `;
        logLines = [
          isClear
            ? '1. /clear kiürítette a beszélgetést — a CLAUDE.md megmaradt, indulhat az új feladat!'
            : isCompact
            ? '1. /compact összefoglalta az eddigi munkát (64% → 22%)!'
            : isBtw
            ? '1. /btw megválaszolta a mellékkérdést anélkül, hogy terhelte volna a fő kontextust!'
            : '1. /context megmutatta, mi foglalja a kontextusablakot (64%).',
          '2. Ha 70% fölé megy: /compact (ugyanaz a feladat) vagy /clear (új feladat).',
        ];
        break;
      }

      case 'cc-rewind': {
        surfaceLabel = raw.startsWith('/rewind') ? '⏪ /rewind — Checkpointok' : '🔍 /diff — Változások';
        if (raw.startsWith('/rewind')) {
          bodyHtml = `
            <div class="ide-mock-window">
              <div class="ide-mock-tabbar">
                <span class="ide-tab active">⏪ Visszalépés (Esc Esc / /rewind)</span>
                <span class="cc-mode-pill">Checkpoints</span>
              </div>
              <div class="ide-tree-box">
                <div class="ide-tree-row"><span>#3 (Most) — Refaktorálás próba</span><span class="ide-tree-tag">3 fájl módosítva</span></div>
                <div class="ide-tree-row highlight"><span>#2 (Ajánlott) — Működő tesztek előtt</span><span class="ide-tree-tag">← Visszaállítás ide</span></div>
                <div class="ide-tree-row"><span>#1 — Munkamenet eleje</span><span class="ide-tree-tag">Tiszta állapot</span></div>
              </div>
              <div class="ide-mock-footer">
                <span class="ide-btn-fake ok">Kód + Chat visszaállítása</span>
                <span class="ide-btn-fake">Csak a kód visszaállítása</span>
              </div>
            </div>
          `;
          logLines = [
            '1. Minden fájlmódosítás előtt automatikus checkpoint készül.',
            '2. Választhatsz, hogy csak a fájlokat, csak a chatet vagy mindkettőt állítsa vissza.',
          ];
        } else {
          bodyHtml = `
            <div class="ide-mock-window">
              <div class="ide-mock-tabbar">
                <span class="ide-tab active">🔍 /diff — Nem commitolt módosítások</span>
                <span class="cc-mode-pill">1 fájl</span>
              </div>
              <div class="ide-code-area">
                <div class="ide-line"><span class="ln">18</span>  function formatName(s) {</div>
                <div class="ide-line diff-del"><span class="ln">19</span>-   return s.toLowerCase();</div>
                <div class="ide-line diff-add"><span class="ln">19</span>+   return (s || '').trim().toLowerCase();</div>
                <div class="ide-line"><span class="ln">20</span>  }</div>
              </div>
            </div>
          `;
          logLines = [
            '1. /diff összegyűjti az összes még nem commitolt módosítást áttekinthető nézetben.',
            '2. Ha valami nem tetszik: Esc Esc (/rewind) azonnal visszagörgeti!',
          ];
        }
        break;
      }

      case 'cc-model': {
        surfaceLabel = '/model & /memory';
        bodyHtml = `
          <div class="ide-mock-window">
            <div class="ide-mock-tabbar">
              <span class="ide-tab active">⚙️ ${raw.startsWith('/memory') ? '/memory — CLAUDE.md' : '/model — Modellválasztó'}</span>
              <span class="cc-mode-pill">Beállítás</span>
            </div>
            <div class="ide-tree-box">
              ${
                raw.startsWith('/memory')
                  ? `<div class="ide-tree-row highlight"><span>📜 ./CLAUDE.md</span><span class="ide-tree-tag">Projekt szabályok (aktív)</span></div>
                     <div class="ide-tree-row"><span>🌐 ~/.claude/CLAUDE.md</span><span class="ide-tree-tag">Személyes globális szabályok</span></div>`
                  : `<div class="ide-tree-row highlight"><span>🧠 Erősebb gondolkodó modell (Opus)</span><span class="ide-tree-tag">Komplex tervezés / Plan Mode</span></div>
                     <div class="ide-tree-row"><span>⚡ Kiegyensúlyozott modell (Sonnet)</span><span class="ide-tree-tag">Mindennapi fejlesztés</span></div>
                     <div class="ide-tree-row"><span>🚀 Gyors modell (Haiku)</span><span class="ide-tree-tag">Gyors kérdések, egyszerű szerkesztés</span></div>`
              }
            </div>
          </div>
        `;
        logLines = [
          '1. /model: menet közben válthatsz gyors és mély gondolkodású modell között.',
          '2. /memory: megmutatja és szerkeszti az aktív CLAUDE.md fájlokat.',
        ];
        break;
      }

      case 'cc-headless': {
        surfaceLabel = 'Headless / Script mód (-p)';
        bodyHtml = `
          <div class="ide-mock-window">
            <div class="ide-mock-tabbar">
              <span class="ide-tab active">🤖 Nem-interaktív futtatás (claude -p)</span>
              <span class="cc-mode-pill">stdout → exit 0</span>
            </div>
            <pre class="ide-cli-pre"><span class="term-line-cmd">$ ${escapeHtml(raw)}</span>
<span class="term-line-out">${
          raw.includes('--output-format json')
            ? '{\n  "result": "Nincs függő TODO komment a projektben.",\n  "is_error": false\n}'
            : 'feat: Claude Code oktató ág hozzáadása interaktív példákkal'
        }</span>
<span class="term-line-muted">[Folyamat befejeződött — exit: 0]</span></pre>
          </div>
        `;
        logLines = [
          '1. A -p kapcsolóval nem nyit TUI-t: kiírja az eredményt és azonnal kilép.',
          '2. Bármilyen macOS .sh scriptbe, cron feladatba vagy pipe-ba (git diff | claude -p ...) beépíthető!',
        ];
        break;
      }

      case 'cc-settings': {
        surfaceLabel = '.claude/ Konfiguráció & Jogosultságok';
        const isCmd = /commands\/review/i.test(raw);
        const isMcp = /mcp add/i.test(raw);
        bodyHtml = `
          <div class="ide-mock-window">
            <div class="ide-mock-tabbar">
              <span class="ide-tab active">🔐 .claude/ mappa struktúra</span>
              <span class="cc-mode-pill">Projekt konfig</span>
            </div>
            <div class="ide-tree-box">
              <div class="ide-tree-row"><span>📜 CLAUDE.md</span><span class="ide-tree-tag">Projekt memória &amp; szabályok</span></div>
              <div class="ide-tree-row${!isCmd && !isMcp ? ' highlight' : ''}"><span>🔐 .claude/settings.json</span><span class="ide-tree-tag">Allow/Deny lista + Hooks</span></div>
              <div class="ide-tree-row"><span>🔒 .claude/settings.local.json</span><span class="ide-tree-tag">Csak saját gép (.gitignore)</span></div>
              <div class="ide-tree-row${isCmd ? ' highlight' : ''}"><span>⚡ .claude/commands/review.md</span><span class="ide-tree-tag">Egyéni /review slash parancs</span></div>
              <div class="ide-tree-row${isMcp ? ' highlight' : ''}"><span>🔌 MCP szerverek (claude mcp add)</span><span class="ide-tree-tag">Külső eszközök (DB, GitHub, stb.)</span></div>
            </div>
          </div>
        `;
        logLines = [
          '1. .claude/settings.json: meghatározza, mely parancsok futhatnak automatikusan és melyek tiltottak.',
          '2. .claude/commands/<nev>.md: saját, újrahasznosítható /<nev> parancsokat készíthetsz a csapatnak!',
          '3. Jobb alul letöltheted a kész konfigurációs fájlt!',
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
   * Élő visszajelzés sáv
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
      )}):</strong> Gyakori Claude Code parancsok: <code>/init</code>, <code>/plan</code>, <code>/memory</code>, <code>/context</code>, <code>/compact</code>, <code>/clear</code>, <code>/btw</code>, <code>/diff</code>, <code>/rewind</code>, <code>/resume</code>, <code>/model</code>.`;
      el.feedback.appendChild(main);
      return;
    }

    el.feedback.className = 'live-feedback ok';
    const extra = analysis.isBashMode
      ? ' • Közvetlen macOS Bash futtatás (kimenet a kontextusba kerül)'
      : analysis.mentions.length > 0
      ? ` • Csatolt fájlok: ${analysis.mentions.join(', ')}`
      : '';
    main.innerHTML = `<strong>Aktív téma:</strong> ${escapeHtml(topic.name)} (${escapeHtml(
      topic.origin
    )})${escapeHtml(extra)}`;
    el.feedback.appendChild(main);
  }

  /* -------------------------------------------------------------
   * Jobb alsó panel: Kész sablon / Export (CLAUDE.md, settings.json, .sh)
   * ----------------------------------------------------------- */

  function generateExportContent(topic) {
    const raw = el.input.value.trim();

    if (ccState.savedItems.length > 0 && !['cc-init', 'cc-settings'].includes(topic.simType)) {
      return {
        filename: 'claude-code-puskam.md',
        content:
          '# Saját Claude Code parancsaim\n\n' +
          ccState.savedItems.map((item, i) => `${i + 1}. \`${item}\``).join('\n') +
          '\n',
        tip: 'Másold be bármelyik sort macOS Terminálba vagy a futó Claude Code munkamenetbe!',
      };
    }

    if (topic.simType === 'cc-install') {
      return {
        filename: 'claude-telepites.sh',
        content: `#!/bin/zsh\n# Claude Code telepítése és első indítása macOS-en\nset -e\n\n# 1) Natív telepítés\ncurl -fsSL https://claude.ai/install.sh | bash\n\n# 2) Ellenőrzés\nclaude --version\n\n# 3) Bejelentkezés böngészőben\nclaude auth login\n\n# 4) Indítás a projekt mappájában:\n# cd /utvonal/a/projektedhez && claude\n`,
        tip: 'Futtatás macOS Terminálban: chmod +x claude-telepites.sh && ./claude-telepites.sh',
      };
    }

    if (topic.simType === 'cc-init') {
      return {
        filename: 'CLAUDE.md',
        content: `# Projekt Memória (CLAUDE.md)\n\n## Nyelv és stílus\n- Mindig magyarul kommunikálj és magyar kommenteket írj.\n- macOS környezetre fejlesztünk (BSD parancsok: \`mkdir -p\`, \`find .\`, \`mktemp -d\`).\n\n## Projekt felépítés\n- \`index.html\` – 3 oszlopos felület\n- \`styles.css\` – sötét/világos téma\n- \`js/simulator.js\` – tiszta logikai motor (DOM nélkül)\n- \`js/app.js\` – felületi vezérlés\n\n## Parancsok\n- Szintaxis ellenőrzés: \`node --check js/*.js\`\n- Python tesztek (ha vannak): \`pytest\`\n\n## Munkafolyamat szabályok\n- Nagyobb módosítás előtt készíts tervet Plan Mode-ban.\n- Ne telepíts külső függőséget engedély nélkül.\n`,
        tip: 'Mentsd el a projekt gyökerébe CLAUDE.md néven — a Claude Code minden indításkor beolvassa!',
      };
    }

    if (topic.simType === 'cc-headless') {
      return {
        filename: 'claude-headless.sh',
        content: `#!/bin/zsh\n# Claude Code automatizálás .sh scriptből (-p headless mód)\nset -e\n\n# 1) Git diff összefoglalása magyar commit üzenetté\ngit diff | claude -p "Írj egyetlen tömör, magyar nyelvű git commit üzenetet ehhez a diffhez"\n\n# 2) Fájl gyors ellenőrzése scriptből\n# claude -p "Ellenőrizd a js/simulator.js fájlt hibákra és listázd röviden"\n`,
        tip: 'Futtatható macOS Terminálból: chmod +x claude-headless.sh && ./claude-headless.sh',
      };
    }

    if (topic.simType === 'cc-settings') {
      if (/commands\/review/i.test(raw)) {
        return {
          filename: 'review.md',
          content: `# Kódellenőrzés (/review egyéni parancs)\n\nNézd át az aktuális \`git diff\` módosításokat az alábbi szempontok szerint:\n1. Van-e rejtett hiba vagy nem kezelt üres érték?\n2. Biztonságos-e (nincs-e API kulcs vagy escape-eletlen HTML)?\n3. macOS BSD kompatibilis-e minden shell parancs?\n4. Adj rövid, magyar nyelvű összefoglalót javítási javaslatokkal!\n`,
          tip: 'Mentsd ide: .claude/commands/review.md → ezután használható a /review parancs!',
        };
      }
      return {
        filename: 'settings.json',
        content:
          JSON.stringify(
            {
              permissions: {
                allow: [
                  'Bash(git status)',
                  'Bash(git diff*)',
                  'Bash(node --check*)',
                  'Bash(pytest*)',
                ],
                deny: ['Bash(rm -rf /*)', 'Bash(git push --force*)'],
              },
            },
            null,
            2
          ) + '\n',
        tip: 'Mentsd ide: .claude/settings.json (csapatnak) vagy .claude/settings.local.json (csak magadnak)!',
      };
    }

    return {
      filename: topic.exportFilename || 'claude-code-puska.md',
      content: `# Claude Code — ${topic.name}\n\n## Aktív parancs\n\`\`\`\n${raw || topic.defaultTemplate}\n\`\`\`\n\n## Lényeg\n${topic.summary}\n\n## Példák\n${(topic.examples || [])
        .map((e) => `- \`${e}\``)
        .join('\n')}\n`,
      tip: 'Másold ki és használd közvetlenül a Claude Code terminálban!',
    };
  }

  // Angol módban a letöltött és másolt sablon is angol (../i18n.js)
  function translatedExport(topic) {
    const exp = generateExportContent(topic);
    if (window.I18N && window.I18N.tr) exp.content = window.I18N.tr(exp.content);
    return exp;
  }

  function renderExportPanel() {
    const topic = getClaudeTopic(ccState.selectedId) || CLAUDE_TOPICS[0];
    const exp = translatedExport(topic);
    el.exportFilename.textContent = exp.filename;
    el.exportCode.textContent = exp.content;
    el.exportTip.textContent = exp.tip;
  }

  async function copyExport() {
    const topic = getClaudeTopic(ccState.selectedId) || CLAUDE_TOPICS[0];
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
    const topic = getClaudeTopic(ccState.selectedId) || CLAUDE_TOPICS[0];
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
   * Frissítés & Inicializálás
   * ----------------------------------------------------------- */

  function refreshPreview() {
    const analysis = analyzeCcInput(el.input.value);
    const topic = getClaudeTopic(ccState.selectedId) || CLAUDE_TOPICS[0];
    renderFeedback(topic, analysis);
    renderSimulatedClaude(topic, analysis);
    renderExportPanel();
  }

  function onInputChange() {
    const analysis = analyzeCcInput(el.input.value);
    if (analysis.detectedId && analysis.detectedId !== ccState.selectedId) {
      ccState.selectedId = analysis.detectedId;
      renderTopicList();
      renderTopicDetails();
    } else {
      renderTopicDetails();
    }
    refreshPreview();
  }

  function initClaudeMode() {
    if (initialized) return;
    initialized = true;

    el = {
      topicCount: document.getElementById('cc-topic-count'),
      search: document.getElementById('cc-search'),
      categoryFilters: document.getElementById('cc-category-filters'),
      topicList: document.getElementById('cc-topic-list'),

      form: document.getElementById('cc-command-form'),
      input: document.getElementById('cc-command-input'),
      feedback: document.getElementById('cc-live-feedback'),
      examplesContainer: document.getElementById('cc-examples-container'),

      detailName: document.getElementById('cc-detail-name'),
      detailOrigin: document.getElementById('cc-detail-origin'),
      detailSummary: document.getElementById('cc-detail-summary'),
      detailSyntax: document.getElementById('cc-detail-syntax'),
      shortcutsBox: document.getElementById('cc-shortcuts-box'),
      detailModCount: document.getElementById('cc-mod-count'),
      modifiersList: document.getElementById('cc-modifiers-list'),
      tipsBox: document.getElementById('cc-tips-box'),

      savedCount: document.getElementById('cc-saved-count'),
      savedEmptyHint: document.getElementById('cc-saved-empty-hint'),
      savedList: document.getElementById('cc-saved-list'),
      btnUndo: document.getElementById('cc-btn-undo'),
      btnClear: document.getElementById('cc-btn-clear'),

      simSurfaceBadge: document.getElementById('cc-sim-surface'),
      simStage: document.getElementById('cc-sim-stage'),
      logOutput: document.getElementById('cc-log-output'),

      exportFilename: document.getElementById('cc-export-filename'),
      exportCode: document.getElementById('cc-export-code'),
      exportTip: document.getElementById('cc-export-tip'),
      btnCopy: document.getElementById('cc-btn-copy'),
      btnDownload: document.getElementById('cc-btn-download'),
    };

    loadCcState();

    const startTopic = getClaudeTopic(ccState.selectedId) || CLAUDE_TOPICS[0];
    el.input.value = startTopic.defaultTemplate;

    el.search.addEventListener('input', () => {
      ccState.searchQuery = el.search.value;
      renderTopicList();
    });

    el.input.addEventListener('input', onInputChange);

    el.form.addEventListener('submit', (e) => {
      e.preventDefault();
      const val = el.input.value.trim();
      if (!val) return;
      ccState.savedItems.push(val);
      saveCcState();
      renderSavedList();
      renderExportPanel();
      showToast('Mentve a Claude Code puskádba!');
    });

    el.btnUndo.addEventListener('click', () => {
      if (ccState.savedItems.length === 0) return;
      const popped = ccState.savedItems.pop();
      el.input.value = popped;
      saveCcState();
      renderSavedList();
      onInputChange();
    });

    el.btnClear.addEventListener('click', () => {
      ccState.savedItems = [];
      saveCcState();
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

  window.MacSim.initClaudeMode = initClaudeMode;
})();
