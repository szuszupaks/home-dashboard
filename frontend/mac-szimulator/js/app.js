(function () {
  'use strict';

  const { COMMANDS, getCommandDef, Simulator } = window.MacSim;

  const STORAGE_KEY = 'macos-cmd-sim-v1';

  /* -------------------------------------------------------------
   * Alkalmazás állapot
   * ----------------------------------------------------------- */
  const appState = {
    selectedCommand: 'mkdir',
    activeCategory: 'Összes',
    searchQuery: '',
    steps: [], // rögzített parancssorok a .sh scripthez
    showHidden: true,
    showPerms: true,
    scriptOptions: {
      shell: '/bin/zsh',
      setE: true,
      scriptDir: false,
      comments: true,
      format: 'command', // 'command' (Finderből dupla kattintással indul) vagy 'sh'
      filename: 'parancsok.command',
    },
    theme: 'dark',
    fontScale: 100,
  };

  /* -------------------------------------------------------------
   * DOM elemek
   * ----------------------------------------------------------- */
  const el = {
    topbarCwd: document.getElementById('topbar-cwd'),
    fontSlider: document.getElementById('font-size-slider'),
    btnFontDec: document.getElementById('btn-font-dec'),
    btnFontInc: document.getElementById('btn-font-inc'),
    btnFontReset: document.getElementById('btn-font-reset'),
    btnTheme: document.getElementById('btn-theme'),
    themeIcon: document.getElementById('theme-icon'),
    btnResetAll: document.getElementById('btn-reset-all'),

    cmdCount: document.getElementById('cmd-count'),
    cmdSearch: document.getElementById('cmd-search'),
    categoryFilters: document.getElementById('category-filters'),
    commandList: document.getElementById('command-list'),

    commandForm: document.getElementById('command-form'),
    commandInput: document.getElementById('command-input'),
    promptPrefix: document.getElementById('prompt-prefix'),
    pathHint: document.getElementById('path-hint'),
    liveFeedback: document.getElementById('live-feedback'),
    examplesContainer: document.getElementById('examples-container'),

    detailName: document.getElementById('detail-name'),
    detailOrigin: document.getElementById('detail-origin'),
    detailSummary: document.getElementById('detail-summary'),
    detailSyntax: document.getElementById('detail-syntax'),
    detailFlagCount: document.getElementById('detail-flag-count'),
    flagsList: document.getElementById('flags-list'),
    macosNotes: document.getElementById('macos-notes'),

    stepsCount: document.getElementById('steps-count'),
    stepsEmptyHint: document.getElementById('steps-empty-hint'),
    stepsList: document.getElementById('steps-list'),
    btnUndoStep: document.getElementById('btn-undo-step'),
    btnClearSteps: document.getElementById('btn-clear-steps'),

    toggleHidden: document.getElementById('toggle-hidden'),
    togglePerms: document.getElementById('toggle-perms'),
    fsCurrentPath: document.getElementById('fs-current-path'),
    fsRelativeBadge: document.getElementById('fs-relative-badge'),
    fsTree: document.getElementById('fs-tree'),

    terminalExit: document.getElementById('terminal-exit'),
    terminalOutput: document.getElementById('terminal-output'),

    scriptFilename: document.getElementById('script-filename'),
    optFormat: document.getElementById('opt-format'),
    btnTestCommand: document.getElementById('btn-test-command'),
    optShell: document.getElementById('opt-shell'),
    optSetE: document.getElementById('opt-set-e'),
    optScriptDir: document.getElementById('opt-script-dir'),
    optComments: document.getElementById('opt-comments'),
    scriptCode: document.getElementById('script-code'),
    runTipCmd: document.getElementById('run-tip-cmd'),
    btnCopyScript: document.getElementById('btn-copy-script'),
    btnDownloadSh: document.getElementById('btn-download-sh'),

    toast: document.getElementById('toast'),
  };

  /* -------------------------------------------------------------
   * Segédfüggvények
   * ----------------------------------------------------------- */

  let toastTimer = null;
  function showToast(msg) {
    el.toast.textContent = msg;
    el.toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      el.toast.classList.remove('show');
    }, 2400);
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function saveState() {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          steps: appState.steps,
          scriptOptions: appState.scriptOptions,
          theme: appState.theme,
          fontScale: appState.fontScale,
        })
      );
    } catch (_) {
      // ignore storage errors
    }
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const saved = JSON.parse(raw);
      if (Array.isArray(saved.steps)) appState.steps = saved.steps;
      if (saved.scriptOptions) {
        Object.assign(appState.scriptOptions, saved.scriptOptions);
      }
      if (saved.theme === 'light' || saved.theme === 'dark') {
        appState.theme = saved.theme;
      }
      if (typeof saved.fontScale === 'number' && saved.fontScale >= 85 && saved.fontScale <= 150) {
        appState.fontScale = saved.fontScale;
      }
    } catch (_) {
      // ignore
    }
  }

  function applyTheme() {
    document.documentElement.setAttribute('data-theme', appState.theme);
    el.themeIcon.textContent = appState.theme === 'dark' ? '☀️' : '🌙';
  }

  function applyFontScale() {
    const pct = Math.min(150, Math.max(85, Math.round(appState.fontScale / 5) * 5));
    appState.fontScale = pct;
    document.documentElement.style.setProperty('--font-scale', String(pct / 100));
    if (el.fontSlider) el.fontSlider.value = String(pct);
    if (el.btnFontReset) el.btnFontReset.textContent = `${pct}%`;
  }

  /* -------------------------------------------------------------
   * Parancssor elemzése a kapcsoló-checkboxok szinkronizálásához
   * ----------------------------------------------------------- */

  function parseCommandFlagsState(rawInput, cmdDef) {
    const activeFlags = new Set();
    const flagValues = {};
    if (!cmdDef) return { activeFlags, flagValues };

    const tok = Simulator.tokenizeShell(rawInput.trim());
    if (tok.error || !tok.tokens || tok.tokens.length === 0) {
      return { activeFlags, flagValues };
    }

    const words = tok.tokens.map((t) => t.value);
    if (words[0] !== cmdDef.name) {
      return { activeFlags, flagValues };
    }

    // while read speciális kapcsolók (IFS=, -r, || [ -n "$sor" ])
    if (cmdDef.flagStyle === 'while') {
      const trimmed = rawInput.trim();
      if (/^while\s+IFS=/.test(trimmed)) activeFlags.add('IFS=');
      if (/read\s+-r\b/.test(trimmed)) activeFlags.add('-r');
      if (/\|\|\s*\[/.test(trimmed)) activeFlags.add('|| [ -n "$sor" ]');
      return { activeFlags, flagValues };
    }

    // for sablonok (nem checkbox, csak aktív minta kiemelése)
    if (cmdDef.flagStyle === 'templates') {
      const trimmed = rawInput.trim();
      for (const f of cmdDef.flags) {
        if (f.insertTemplate && trimmed === f.insertTemplate) {
          activeFlags.add(f.flag);
        }
      }
      return { activeFlags, flagValues };
    }

    // Szavas / primary kapcsolók (pl. find: -name, -type, -maxdepth, -empty, -delete, -s)
    if (cmdDef.flagStyle === 'primary') {
      const defMap = new Map(cmdDef.flags.map((f) => [f.flag, f]));
      for (let i = 1; i < words.length; i++) {
        const w = words[i];
        const def = defMap.get(w);
        if (def) {
          activeFlags.add(w);
          if (def.takesValue && i + 1 < words.length) {
            flagValues[w] = words[++i];
          }
        }
      }
      return { activeFlags, flagValues };
    }

    const valueFlags = new Set(
      cmdDef.flags.filter((f) => f.takesValue).map((f) => f.flag.slice(1))
    );

    for (let i = 1; i < words.length; i++) {
      const w = words[i];
      if (w === '--') break;
      if (!w.startsWith('-') || w.length < 2 || w.startsWith('--')) continue;

      const chars = w.slice(1);
      for (let j = 0; j < chars.length; j++) {
        const ch = chars[j];
        const flagKey = '-' + ch;
        activeFlags.add(flagKey);
        if (valueFlags.has(ch)) {
          if (j + 1 < chars.length) {
            flagValues[flagKey] = chars.slice(j + 1);
            break;
          } else if (i + 1 < words.length) {
            flagValues[flagKey] = words[++i];
          }
        }
      }
    }

    return { activeFlags, flagValues };
  }

  /**
   * Kapcsoló be/ki kapcsolása vagy értékének módosítása a középső parancssorban
   * úgy, hogy a felhasználó argumentumai (pl. "most") megmaradjanak!
   */
  function toggleFlagInInput(flagDef, enable, newValue, options = {}) {
    const { preserveParamFocus = false } = options;
    const cmdDef = getCommandDef(appState.selectedCommand);
    if (!cmdDef) return;

    const current = el.commandInput.value.trim();
    const tok = Simulator.tokenizeShell(current);
    const words = !tok.error && tok.tokens ? tok.tokens : [];

    // Ha jelenleg másik parancs van a mezőben, induljunk a kiválasztott parancs sablonjából
    if (words.length === 0 || words[0].value !== cmdDef.name) {
      const base = cmdDef.defaultTemplate;
      el.commandInput.value = base;
      toggleFlagInInput(flagDef, enable, newValue, options);
      return;
    }

    // while read opciók kapcsolgatása (IFS=, -r, || [ -n "$var" ])
    if (cmdDef.flagStyle === 'while') {
      const m = current.match(
        /^while\s+(?:(IFS=[^\s]*)\s+)?read\s+(?:(-r)\s+)?([A-Za-z_]\w*)(?:\s*\|\|\s*(?:\[\s+-n\s+["']?\$\3["']?\s+\]|\[\[\s+-n\s+["']?\$\3["']?\s+\]\]))?(?:;\s*|\s+)do\s+([\s\S]+?)(?:;\s*|\s+)done(?:\s*<\s*(.+))?$/
      );
      if (!m) {
        el.commandInput.value = cmdDef.defaultTemplate;
        onInputChange();
        el.commandInput.focus();
        return;
      }
      let hasIFS = Boolean(m[1]);
      let hasR = Boolean(m[2]);
      const varName = m[3];
      let hasTail = /\|\|\s*\[/.test(current);
      const bodyStr = m[4].trim();
      const inputFile = m[5] ? m[5].trim() : 'lista.txt';

      if (flagDef.flag === 'IFS=') hasIFS = enable;
      if (flagDef.flag === '-r') hasR = enable;
      if (flagDef.flag.startsWith('||')) hasTail = enable;

      const head =
        'while ' +
        (hasIFS ? 'IFS= ' : '') +
        'read ' +
        (hasR ? '-r ' : '') +
        varName +
        (hasTail ? ` || [ -n "$${varName}" ]` : '');
      el.commandInput.value = `${head}; do ${bodyStr}; done < ${inputFile}`;
      onInputChange();
      el.commandInput.focus();
      return;
    }

    // Szavas / primary kapcsolók (pl. find)
    if (cmdDef.flagStyle === 'primary') {
      const defMap = new Map(cmdDef.flags.map((f) => [f.flag, f]));
      const preFlags = [];
      const paths = [];
      const exprEntries = []; // { flag, value, rawTokens }
      let inExpr = false;

      const formatVal = (val, def) => {
        if (!val) return '';
        if (def && def.quoteValue) return `"${val}"`;
        if (/[\s*?[\]]/.test(val)) return `"${val}"`;
        return val;
      };

      for (let i = 1; i < words.length; i++) {
        const t = words[i];
        const w = t.value;
        const def = defMap.get(w);

        if (!inExpr && def && def.prePath) {
          preFlags.push(w);
          continue;
        }
        if (!inExpr && !w.startsWith('-') && w !== '!' && w !== '(') {
          paths.push(t.quoted || /\s/.test(w) ? `"${w}"` : w);
          continue;
        }
        inExpr = true;

        if (w === '-exec') {
          const execTokens = [w];
          while (i + 1 < words.length) {
            const nt = words[++i];
            const nv = nt.value;
            execTokens.push(nv === ';' ? '\\;' : nt.quoted || /\s/.test(nv) ? `"${nv}"` : nv);
            if (nv === ';' || nv === '+') break;
          }
          exprEntries.push({ flag: '-exec', rawTokens: execTokens });
        } else if (def && def.takesValue) {
          const valTok = i + 1 < words.length ? words[++i] : null;
          exprEntries.push({ flag: w, value: valTok ? valTok.value : def.defaultValue || '', def });
        } else {
          exprEntries.push({ flag: w, rawTokens: [t.quoted || /\s/.test(w) ? `"${w}"` : w] });
        }
      }

      if (paths.length === 0) paths.push('.');

      if (flagDef.prePath) {
        const idx = preFlags.indexOf(flagDef.flag);
        if (enable && idx === -1) preFlags.push(flagDef.flag);
        else if (!enable && idx >= 0) preFlags.splice(idx, 1);
      } else {
        const existingIdx = exprEntries.findIndex((e) => e.flag === flagDef.flag);
        if (enable) {
          const val = newValue !== undefined ? newValue : flagDef.defaultValue || '';
          const entry = flagDef.takesValue
            ? { flag: flagDef.flag, value: val, def: flagDef }
            : { flag: flagDef.flag, rawTokens: [flagDef.flag] };
          if (existingIdx >= 0) {
            exprEntries[existingIdx] = entry;
          } else {
            // Az -exec vagy -delete maradjon a végén
            const tailIdx = exprEntries.findIndex((e) => e.flag === '-exec' || e.flag === '-delete');
            if (flagDef.flag === '-delete' || tailIdx === -1) {
              exprEntries.push(entry);
            } else {
              exprEntries.splice(tailIdx, 0, entry);
            }
          }
        } else if (existingIdx >= 0) {
          exprEntries.splice(existingIdx, 1);
        }
      }

      const parts = [cmdDef.name, ...preFlags, ...paths];
      for (const e of exprEntries) {
        if (e.rawTokens) {
          parts.push(...e.rawTokens);
        } else {
          parts.push(e.flag, formatVal(e.value, e.def));
        }
      }

      el.commandInput.value = parts.join(' ');
      if (preserveParamFocus) {
        refreshSimulationViews();
      } else {
        onInputChange();
        el.commandInput.focus();
      }
      return;
    }

    const flagChar = flagDef.flag.slice(1);
    const valueFlagChars = new Set(
      cmdDef.flags.filter((f) => f.takesValue).map((f) => f.flag.slice(1))
    );

    // Szétválogatjuk a meglévő kapcsolókat és argumentumokat
    const boolFlags = [];
    const valFlags = []; // { flag: '-m', value: '755' }
    const operands = [];
    let afterDoubleDash = false;

    for (let i = 1; i < words.length; i++) {
      const t = words[i];
      const w = t.value;

      if (t.operator) {
        operands.push(w);
        continue;
      }

      if (!afterDoubleDash && w === '--') {
        afterDoubleDash = true;
        operands.push(w);
        continue;
      }

      if (!afterDoubleDash && !t.quoted && w.startsWith('-') && w.length > 1 && !w.startsWith('--')) {
        const chars = w.slice(1);
        for (let j = 0; j < chars.length; j++) {
          const ch = chars[j];
          if (valueFlagChars.has(ch)) {
            let val = '';
            if (j + 1 < chars.length) {
              val = chars.slice(j + 1);
              j = chars.length;
            } else if (i + 1 < words.length) {
              val = words[++i].value;
            }
            valFlags.push({ flag: '-' + ch, value: val });
          } else {
            if (!boolFlags.includes(ch)) boolFlags.push(ch);
          }
        }
      } else {
        // Idézőjel visszaállítása, ha szóköz van benne
        const formatted = t.quoted || /\s/.test(w) ? `"${w}"` : w;
        operands.push(formatted);
      }
    }

    if (flagDef.takesValue) {
      const existingIdx = valFlags.findIndex((vf) => vf.flag === flagDef.flag);
      if (enable) {
        const val = newValue !== undefined ? newValue : flagDef.defaultValue || '755';
        if (existingIdx >= 0) {
          valFlags[existingIdx].value = val;
        } else {
          valFlags.push({ flag: flagDef.flag, value: val });
        }
      } else if (existingIdx >= 0) {
        valFlags.splice(existingIdx, 1);
      }
    } else {
      const idx = boolFlags.indexOf(flagChar);
      if (enable && idx === -1) {
        boolFlags.push(flagChar);
      } else if (!enable && idx >= 0) {
        boolFlags.splice(idx, 1);
      }
    }

    const parts = [cmdDef.name];
    if (boolFlags.length > 0) {
      parts.push('-' + boolFlags.join(''));
    }
    for (const vf of valFlags) {
      parts.push(vf.flag, vf.value || flagDef.defaultValue || '755');
    }
    if (operands.length > 0) {
      parts.push(...operands);
    } else if (cmdDef.name === 'mkdir') {
      parts.push('most');
    }

    el.commandInput.value = parts.join(' ');
    if (preserveParamFocus) {
      refreshSimulationViews();
    } else {
      onInputChange();
      el.commandInput.focus();
    }
  }

  /* -------------------------------------------------------------
   * Bal oszlop renderelése: Kategóriák + Parancslista
   * ----------------------------------------------------------- */

  function renderCategories() {
    const cats = ['Összes', ...new Set(COMMANDS.map((c) => c.category))];
    el.categoryFilters.innerHTML = '';
    for (const cat of cats) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'cat-chip' + (appState.activeCategory === cat ? ' active' : '');
      btn.textContent = cat;
      btn.addEventListener('click', () => {
        appState.activeCategory = cat;
        renderCategories();
        renderCommandList();
      });
      el.categoryFilters.appendChild(btn);
    }
  }

  function renderCommandList() {
    const q = appState.searchQuery.trim().toLowerCase();
    const filtered = COMMANDS.filter((c) => {
      const catOk = appState.activeCategory === 'Összes' || c.category === appState.activeCategory;
      if (!catOk) return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.shortDesc.toLowerCase().includes(q) ||
        c.category.toLowerCase().includes(q) ||
        c.flags.some((f) => f.flag.toLowerCase().includes(q) || f.title.toLowerCase().includes(q))
      );
    });

    el.cmdCount.textContent = String(filtered.length);
    el.commandList.innerHTML = '';

    if (filtered.length === 0) {
      const li = document.createElement('li');
      li.className = 'hint-text';
      li.style.padding = '12px';
      li.textContent = 'Nincs találat a keresésre.';
      el.commandList.appendChild(li);
      return;
    }

    for (const cmd of filtered) {
      const li = document.createElement('li');
      li.className = 'command-item' + (cmd.name === appState.selectedCommand ? ' active' : '');
      li.setAttribute('role', 'option');
      li.setAttribute('aria-selected', cmd.name === appState.selectedCommand ? 'true' : 'false');
      li.tabIndex = 0;

      const flagsPreview = cmd.flags.map((f) => f.flag).join(' ');
      li.innerHTML = `
        <div class="command-item-top">
          <span class="command-item-name">${escapeHtml(cmd.name)}</span>
          <span class="command-item-flags">${escapeHtml(flagsPreview)}</span>
        </div>
        <span class="command-item-desc">${escapeHtml(cmd.shortDesc)}</span>
      `;

      const selectThis = () => {
        appState.selectedCommand = cmd.name;
        el.commandInput.value = cmd.defaultTemplate;
        renderCommandList();
        renderCommandDetails();
        onInputChange();
        el.commandInput.focus();
      };

      li.addEventListener('click', selectThis);
      li.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          selectThis();
        }
      });

      el.commandList.appendChild(li);
    }
  }

  /* -------------------------------------------------------------
   * Középső oszlop: Kiválasztott parancs részletei & kapcsolók
   * ----------------------------------------------------------- */

  function renderCommandDetails() {
    const cmdDef = getCommandDef(appState.selectedCommand);
    if (!cmdDef) return;

    el.detailName.textContent = cmdDef.name;
    el.detailOrigin.textContent = cmdDef.origin;
    el.detailSummary.textContent = cmdDef.summary;
    el.detailSyntax.textContent = cmdDef.syntax;
    el.detailFlagCount.textContent = String(cmdDef.flags.length);

    // Gyors példák
    el.examplesContainer.innerHTML = '';
    for (const ex of cmdDef.examples) {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'example-chip';
      chip.textContent = ex;
      chip.title = 'Kattints a beillesztéshez a parancssorba';
      chip.addEventListener('click', () => {
        el.commandInput.value = ex;
        onInputChange();
        el.commandInput.focus();
      });
      el.examplesContainer.appendChild(chip);
    }

    // Kapcsolók
    const { activeFlags, flagValues } = parseCommandFlagsState(el.commandInput.value, cmdDef);
    el.flagsList.innerHTML = '';

    for (const f of cmdDef.flags) {
      const isChecked = activeFlags.has(f.flag);
      const row = document.createElement('div');
      row.className = 'flag-row' + (isChecked ? ' active' : '');

      // Sablon-kártya (pl. for ciklus minták) checkbox helyett kattintható betöltéssel
      if (f.insertTemplate) {
        const body = document.createElement('div');
        body.className = 'flag-body';
        body.innerHTML = `
          <div class="flag-head">
            <span class="flag-code">${escapeHtml(f.flag)}</span>
            <span class="flag-title">${escapeHtml(f.title)}</span>
          </div>
          <p class="flag-desc">${escapeHtml(f.desc)}</p>
          <div class="flag-param-wrap">
            <code style="font-size:0.72rem; color: var(--cyan);">${escapeHtml(f.insertTemplate)}</code>
          </div>
        `;
        row.appendChild(body);
        row.addEventListener('click', () => {
          el.commandInput.value = f.insertTemplate;
          onInputChange();
          el.commandInput.focus();
        });
        el.flagsList.appendChild(row);
        continue;
      }

      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.className = 'flag-checkbox';
      cb.checked = isChecked;
      cb.id = `flag-cb-${cmdDef.name}-${f.flag.slice(1)}`;
      cb.addEventListener('change', (e) => {
        e.stopPropagation();
        toggleFlagInInput(f, cb.checked, flagValues[f.flag] || f.defaultValue);
      });

      const body = document.createElement('div');
      body.className = 'flag-body';

      const head = document.createElement('div');
      head.className = 'flag-head';
      head.innerHTML = `
        <span class="flag-code">${escapeHtml(f.flag)}${f.takesValue ? ' &lt;' + escapeHtml(f.valueName) + '&gt;' : ''}</span>
        <span class="flag-title">${escapeHtml(f.title)}</span>
      `;

      const desc = document.createElement('p');
      desc.className = 'flag-desc';
      desc.textContent = f.desc;

      body.appendChild(head);
      body.appendChild(desc);

      if (f.takesValue) {
        const paramWrap = document.createElement('div');
        paramWrap.className = 'flag-param-wrap';
        paramWrap.addEventListener('click', (e) => e.stopPropagation());

        const paramInput = document.createElement('input');
        paramInput.type = 'text';
        paramInput.className = 'flag-param-input';
        paramInput.value = flagValues[f.flag] || f.defaultValue || '';
        paramInput.placeholder = f.defaultValue || '';
        paramInput.setAttribute('aria-label', `${f.flag} értéke`);
        paramInput.addEventListener('input', () => {
          cb.checked = true;
          row.classList.add('active');
          toggleFlagInInput(f, true, paramInput.value.trim() || f.defaultValue, {
            preserveParamFocus: true,
          });
        });
        paramWrap.appendChild(paramInput);

        if (Array.isArray(f.presets)) {
          for (const preset of f.presets) {
            const pBtn = document.createElement('button');
            pBtn.type = 'button';
            pBtn.className = 'mode-preset';
            pBtn.textContent = preset;
            pBtn.title = `${f.flag} ${preset} alkalmazása`;
            pBtn.addEventListener('click', () => {
              toggleFlagInInput(f, true, preset);
            });
            paramWrap.appendChild(pBtn);
          }
        }
        body.appendChild(paramWrap);
      }

      row.appendChild(cb);
      row.appendChild(body);

      row.addEventListener('click', (e) => {
        if (e.target === cb) return;
        toggleFlagInInput(f, !isChecked, flagValues[f.flag] || f.defaultValue);
      });

      el.flagsList.appendChild(row);
    }

    // macOS tudnivalók
    if (cmdDef.macNotes && cmdDef.macNotes.length > 0) {
      el.macosNotes.style.display = 'block';
      el.macosNotes.innerHTML = `
        <strong>macOS tudnivalók (${escapeHtml(cmdDef.name)}):</strong>
        <ul>${cmdDef.macNotes.map((n) => `<li>${escapeHtml(n)}</li>`).join('')}</ul>
      `;
    } else {
      el.macosNotes.style.display = 'none';
    }
  }

  /* -------------------------------------------------------------
   * Középső oszlop: Rögzített script lépések listája
   * ----------------------------------------------------------- */

  function renderStepsList(stepResults) {
    el.stepsCount.textContent = String(appState.steps.length);
    el.btnUndoStep.disabled = appState.steps.length === 0;
    el.btnClearSteps.disabled = appState.steps.length === 0;
    el.stepsEmptyHint.style.display = appState.steps.length === 0 ? 'block' : 'none';

    el.stepsList.innerHTML = '';

    appState.steps.forEach((cmd, idx) => {
      const res = stepResults[idx] && stepResults[idx].result;
      const isErr = res && res.exitCode !== 0;

      const li = document.createElement('li');
      li.className = 'step-item' + (isErr ? ' step-error' : '');

      const num = document.createElement('span');
      num.className = 'step-num';
      num.textContent = String(idx + 1);

      const code = document.createElement('span');
      code.className = 'step-cmd';
      code.textContent = cmd;
      code.title = 'Kattints a betöltéshez a szerkesztőbe';
      code.addEventListener('click', () => {
        el.commandInput.value = cmd;
        onInputChange();
        el.commandInput.focus();
      });

      const controls = document.createElement('div');
      controls.className = 'step-controls';

      const btnUp = document.createElement('button');
      btnUp.type = 'button';
      btnUp.className = 'icon-btn';
      btnUp.textContent = '↑';
      btnUp.title = 'Feljebb mozgatás';
      btnUp.disabled = idx === 0;
      btnUp.addEventListener('click', () => {
        const tmp = appState.steps[idx - 1];
        appState.steps[idx - 1] = appState.steps[idx];
        appState.steps[idx] = tmp;
        saveState();
        refreshAll();
      });

      const btnDown = document.createElement('button');
      btnDown.type = 'button';
      btnDown.className = 'icon-btn';
      btnDown.textContent = '↓';
      btnDown.title = 'Lejjebb mozgatás';
      btnDown.disabled = idx === appState.steps.length - 1;
      btnDown.addEventListener('click', () => {
        const tmp = appState.steps[idx + 1];
        appState.steps[idx + 1] = appState.steps[idx];
        appState.steps[idx] = tmp;
        saveState();
        refreshAll();
      });

      const btnDel = document.createElement('button');
      btnDel.type = 'button';
      btnDel.className = 'icon-btn danger';
      btnDel.textContent = '✕';
      btnDel.title = 'Lépés törlése';
      btnDel.addEventListener('click', () => {
        appState.steps.splice(idx, 1);
        saveState();
        refreshAll();
      });

      controls.append(btnUp, btnDown, btnDel);
      li.append(num, code, controls);
      el.stepsList.appendChild(li);
    });
  }

  /* -------------------------------------------------------------
   * Jobb oszlop: Szimulált fájlrendszer fa (élő diff-fel!)
   * ----------------------------------------------------------- */

  function renderFilesystemTree(committedState, previewInfo, createdByScript) {
    const { previewState, diffMap, beforeMap, afterMap } = previewInfo;
    const activeCwd = previewState.cwd;
    const displayCwd = Simulator.formatDisplayPath(
      activeCwd,
      committedState.startDir,
      committedState.home
    );

    el.topbarCwd.textContent = displayCwd;
    el.promptPrefix.textContent = `${displayCwd} $`;
    el.fsCurrentPath.textContent = activeCwd;
    el.fsRelativeBadge.textContent =
      activeCwd === committedState.startDir
        ? './ (ahol elindítod)'
        : `${displayCwd} (aktív mappa)`;

    el.fsTree.innerHTML = '';

    // Ha lsof vagy kill parancs aktív (vagy port-művelet történt), mutatjuk az élő macOS Portok táblát!
    const portView = previewInfo.result && previewInfo.result.portView;
    const isPortCommand =
      portView || appState.selectedCommand === 'lsof' || appState.selectedCommand === 'kill';
    if (isPortCommand && Array.isArray(committedState.ports)) {
      const matchedSet = new Set((portView && portView.matchedIds) || []);
      const killedSet = new Set((portView && portView.killedIds) || []);
      const numericPorts = portView ? portView.numericPorts !== false : true;
      const numericHosts = portView ? portView.numericHosts !== false : true;

      const panel = document.createElement('div');
      panel.className = 'ports-panel';

      const header = document.createElement('div');
      header.className = 'ports-panel-header';
      header.innerHTML = `
        <span>🌐 Szimulált macOS Portok &amp; Folyamatok</span>
        <span class="badge">${committedState.ports.length} aktív</span>
      `;
      panel.appendChild(header);

      if (committedState.ports.length === 0) {
        const emptyPorts = document.createElement('div');
        emptyPorts.className = 'tree-empty-hint';
        emptyPorts.style.padding = '8px 10px';
        emptyPorts.textContent = 'Minden szimulált folyamat leállt — nincs nyitott port.';
        panel.appendChild(emptyPorts);
      } else {
        for (const p of committedState.ports) {
          const isMatched = portView && portView.mode === 'lsof' && matchedSet.has(p.id);
          const isDimmed =
            portView && portView.mode === 'lsof' && matchedSet.size > 0 && !isMatched;
          const isKilled = portView && portView.mode === 'kill' && killedSet.has(p.id);

          const row = document.createElement('div');
          row.className =
            'port-row' +
            (isMatched ? ' state-preview-match' : '') +
            (isKilled ? ' state-preview-del' : '') +
            (isDimmed ? ' is-dimmed' : '');
          row.title = `Kattints a :${p.port} port szűréséhez (lsof -i :${p.port} -P -n)`;

          const hostDisp = numericHosts ? p.hostIp : p.hostName;
          const portDisp = numericPorts ? `:${p.port}` : `:${p.serviceName}`;
          const statusTag = isKilled
            ? '<span class="status-tag preview-del">Leáll (kill)</span>'
            : isMatched
            ? '<span class="status-tag preview-match">Találat</span>'
            : '';

          row.innerHTML = `
            <span class="port-num">${escapeHtml(hostDisp + portDisp)}</span>
            <span class="port-proto">${escapeHtml(p.proto)}${p.state ? ' ' + escapeHtml(p.state) : ''}</span>
            <span class="port-proc"><strong>${escapeHtml(p.command)}</strong> <span class="port-desc">${escapeHtml(p.desc)}</span></span>
            <span class="port-meta">
              <span class="perm-pill">PID ${p.pid}</span>
              ${statusTag}
            </span>
          `;

          row.addEventListener('click', () => {
            el.commandInput.value = `lsof -i :${p.port} -P -n`;
            onInputChange();
            el.commandInput.focus();
          });

          panel.appendChild(row);
        }
      }

      el.fsTree.appendChild(panel);
    }

    // Megnézzük, van-e bármilyen új/módosított elem az indítási mappán kívül (pl. ~/Desktop vagy /tmp)
    const outsidePaths = new Set();
    const checkOutside = (paths) => {
      for (const p of paths) {
        if (
          p !== '/' &&
          p !== '/Users' &&
          p !== committedState.home &&
          p !== committedState.startDir &&
          !p.startsWith(committedState.startDir + '/')
        ) {
          outsidePaths.add(p);
        }
      }
    };
    checkOutside(createdByScript);
    checkOutside(Object.keys(diffMap));
    if (
      activeCwd !== committedState.startDir &&
      !activeCwd.startsWith(committedState.startDir + '/')
    ) {
      outsidePaths.add(activeCwd);
    }

    // Rekurzív fa-összefésülő (committed + preview)
    function renderNode(absPath, labelOverride, depth, isLast, prefixStr) {
      const afterNode = afterMap[absPath];
      const beforeNode = beforeMap[absPath];
      const node = afterNode || beforeNode;
      if (!node) return;

      const diffState = diffMap[absPath]; // preview-new | preview-mod | preview-del | preview-exists
      const isCreated = createdByScript.has(absPath) && !diffState;

      // Rejtett fájlok szűrése (ha ki van kapcsolva)
      if (!appState.showHidden && depth > 0 && node.name.startsWith('.')) {
        return;
      }

      const row = document.createElement('div');
      let stateClass = '';
      if (diffState === 'preview-new') stateClass = ' state-preview-new';
      else if (diffState === 'preview-mod') stateClass = ' state-preview-mod';
      else if (diffState === 'preview-del') stateClass = ' state-preview-del';
      else if (diffState === 'preview-exists') stateClass = ' state-preview-exists';
      else if (diffState === 'preview-match') stateClass = ' state-preview-match';
      else if (isCreated) stateClass = ' state-created';

      const isCwd = absPath === activeCwd;
      row.className = 'tree-node' + stateClass + (isCwd ? ' is-cwd' : '');
      row.setAttribute('role', 'treeitem');

      const branchStr = depth === 0 ? '' : prefixStr + (isLast ? '└── ' : '├── ');
      const icon =
        node.type === 'dir' ? (isCwd ? '📂' : '📁') : node.type === 'symlink' ? '🔗' : '📄';

      const displayName = labelOverride || node.name;
      const symlinkSuffix = node.type === 'symlink' ? ` → ${node.target}` : '';

      let statusHtml = '';
      if (diffState === 'preview-new') {
        statusHtml = '<span class="status-tag preview-new">+ Előnézet</span>';
      } else if (diffState === 'preview-mod') {
        statusHtml = '<span class="status-tag preview-mod">Módosul</span>';
      } else if (diffState === 'preview-del') {
        statusHtml = '<span class="status-tag preview-del">Törlődik</span>';
      } else if (diffState === 'preview-exists') {
        statusHtml = '<span class="status-tag preview-exists">Már létezik</span>';
      } else if (diffState === 'preview-match') {
        statusHtml = '<span class="status-tag preview-match">Találat</span>';
      } else if (isCreated) {
        statusHtml = '<span class="status-tag created">Kész</span>';
      }

      const permHtml = appState.showPerms
        ? `<span class="perm-pill" title="${escapeHtml(
            Simulator.modeToSymbolic(node.mode, node.type)
          )}">${Simulator.modeToOctal(node.mode)}</span>`
        : '';

      const sizeHtml =
        node.type === 'file' && node.content
          ? `<span class="perm-pill">${node.content.length} B</span>`
          : '';

      row.innerHTML = `
        ${branchStr ? `<span class="tree-indent">${escapeHtml(branchStr)}</span>` : ''}
        <span class="tree-icon" aria-hidden="true">${icon}</span>
        <span class="tree-name ${node.type}">${escapeHtml(displayName)}${escapeHtml(symlinkSuffix)}</span>
        <span class="tree-meta">${sizeHtml}${permHtml}${statusHtml}</span>
      `;

      el.fsTree.appendChild(row);

      if (node.type === 'dir') {
        const childNamesSet = new Set();
        if (afterNode && afterNode.type === 'dir') {
          Object.keys(afterNode.children).forEach((k) => childNamesSet.add(k));
        }
        if (beforeNode && beforeNode.type === 'dir') {
          Object.keys(beforeNode.children).forEach((k) => childNamesSet.add(k));
        }

        const childNames = Array.from(childNamesSet)
          .filter((name) => appState.showHidden || !name.startsWith('.'))
          .sort((a, b) => {
            const nodeA =
              (afterNode && afterNode.children[a]) || (beforeNode && beforeNode.children[a]);
            const nodeB =
              (afterNode && afterNode.children[b]) || (beforeNode && beforeNode.children[b]);
            if (nodeA.type !== nodeB.type) {
              return nodeA.type === 'dir' ? -1 : 1;
            }
            return a.localeCompare(b);
          });

        if (depth === 0 && childNames.length === 0) {
          const empty = document.createElement('div');
          empty.className = 'tree-empty-hint';
          empty.textContent =
            'Üres indítási mappa — írj be egy parancsot középen (pl. mkdir -p most), és itt azonnal látod a hatást!';
          el.fsTree.appendChild(empty);
        } else {
          const nextPrefix = depth === 0 ? '' : prefixStr + (isLast ? '    ' : '│   ');
          childNames.forEach((name, idx) => {
            const childAbs = absPath === '/' ? '/' + name : absPath + '/' + name;
            renderNode(childAbs, null, depth + 1, idx === childNames.length - 1, nextPrefix);
          });
        }
      }
    }

    // Alapértelmezett fő fa: az indítási mappa (./)
    renderNode(committedState.startDir, './ (indítási mappa)', 0, true, '');

    // Ha a felhasználó ~/, /tmp stb. alá is létrehozott valamit, azt külön ágként megmutatjuk
    if (outsidePaths.size > 0) {
      const divider = document.createElement('div');
      divider.className = 'tree-empty-hint';
      divider.style.paddingLeft = '6px';
      divider.style.marginTop = '10px';
      divider.textContent = 'Más helyek (indítási mappán kívül):';
      el.fsTree.appendChild(divider);

      const extraRoots = [];
      if (
        Array.from(outsidePaths).some(
          (p) => p === committedState.home + '/Desktop' || p.startsWith(committedState.home + '/Desktop/')
        )
      ) {
        extraRoots.push({ path: committedState.home + '/Desktop', label: '~/Desktop' });
      }
      if (Array.from(outsidePaths).some((p) => p === '/tmp' || p.startsWith('/tmp/'))) {
        extraRoots.push({ path: '/tmp', label: '/tmp' });
      }
      // Egyéb ~ alatti egyedi mappák
      const homeNode = afterMap[committedState.home] || beforeMap[committedState.home];
      if (homeNode && homeNode.children) {
        for (const k of Object.keys(homeNode.children)) {
          if (k === 'inditasi_mappa' || k === 'Desktop') continue;
          extraRoots.push({ path: committedState.home + '/' + k, label: '~/' + k });
        }
      }
      if (extraRoots.length === 0) {
        extraRoots.push({ path: committedState.home, label: '~ (saját mappa)' });
      }

      for (const er of extraRoots) {
        renderNode(er.path, er.label, 0, true, '');
      }
    }
  }

  /* -------------------------------------------------------------
   * Élő visszajelző sáv & útvonal tipp a középső mező alatt
   * ----------------------------------------------------------- */

  function renderLiveFeedback(committedState, previewInfo) {
    const raw = el.commandInput.value.trim();
    const { result } = previewInfo;

    // Útvonal-magyarázat frissítése
    if (raw.includes(' ~/') || raw.endsWith(' ~')) {
      el.pathHint.innerHTML = 'A <code>~</code> a felhasználó saját mappájára (<code>/Users/felhasznalo</code>) mutat';
    } else if (/\s\/[^\s]/.test(raw)) {
      el.pathHint.innerHTML = 'Abszolút út (<code>/</code> kezdetű) &rarr; pontosan a megadott helyen jön létre';
    } else {
      const disp = Simulator.formatDisplayPath(
        committedState.cwd,
        committedState.startDir,
        committedState.home
      );
      el.pathHint.innerHTML = `Relatív út &rarr; ott jön létre, ahol elindítod (<code>${escapeHtml(disp)}/</code>)`;
    }

    if (!raw) {
      el.liveFeedback.className = 'live-feedback empty';
      el.liveFeedback.innerHTML = '';
      return;
    }

    el.liveFeedback.innerHTML = '';
    const main = document.createElement('div');
    main.className = 'feedback-main';

    if (result.exitCode !== 0) {
      el.liveFeedback.className = 'live-feedback error';
      const errLine = document.createElement('div');
      errLine.className = 'feedback-err-code';
      errLine.textContent = result.stderr[0] || 'Hiba a parancsban';
      main.appendChild(errLine);

      if (result.hint) {
        const hintDiv = document.createElement('div');
        hintDiv.textContent = result.hint;
        main.appendChild(hintDiv);
      }
      el.liveFeedback.appendChild(main);

      if (result.quickFix) {
        const fixBtn = document.createElement('button');
        fixBtn.type = 'button';
        fixBtn.className = 'btn btn-small btn-primary';
        fixBtn.textContent = result.quickFix.label;
        fixBtn.addEventListener('click', () => {
          applyQuickFix(result.quickFix);
        });
        el.liveFeedback.appendChild(fixBtn);
      }
    } else if (result.summaryMsg) {
      const hasChanges = Object.keys(previewInfo.diffMap).length > 0;
      el.liveFeedback.className = 'live-feedback ' + (hasChanges ? 'ok' : 'info');
      main.innerHTML = `<strong>Előnézet:</strong> ${escapeHtml(result.summaryMsg)}`;
      el.liveFeedback.appendChild(main);
    } else {
      el.liveFeedback.className = 'live-feedback empty';
    }
  }

  function applyQuickFix(quickFix) {
    if (quickFix.prependStep) {
      appState.steps.push(quickFix.prependStep);
      saveState();
      showToast(`Hozzáadva: ${quickFix.prependStep}`);
      refreshAll();
      el.commandInput.focus();
      return;
    }

    const val = el.commandInput.value;
    if (quickFix.replace) {
      const [from, to] = quickFix.replace;
      el.commandInput.value = val.replace(from, to);
    } else if (quickFix.addFlag || quickFix.insertAfterCmd) {
      const insert = quickFix.addFlag || quickFix.insertAfterCmd;
      const trimmed = val.trim();
      const firstSpace = trimmed.indexOf(' ');
      if (firstSpace === -1) {
        el.commandInput.value = `${trimmed} ${insert}`;
      } else {
        el.commandInput.value = `${trimmed.slice(0, firstSpace)} ${insert} ${trimmed.slice(
          firstSpace + 1
        )}`;
      }
    }
    onInputChange();
    el.commandInput.focus();
  }

  /* -------------------------------------------------------------
   * Terminál kimenet renderelése
   * ----------------------------------------------------------- */

  function renderTerminal(stepResults, previewInfo, committedState) {
    const lines = [];
    let lastExit = 0;

    if (stepResults.length === 0) {
      lines.push(
        `<span class="term-line-muted"># A szimulált macOS terminál készen áll (${escapeHtml(
          committedState.startDir
        )})</span>`
      );
    }

    for (const item of stepResults) {
      lines.push(`<span class="term-line-cmd">$ ${escapeHtml(item.command)}</span>`);
      for (const out of item.result.stdout) {
        lines.push(`<span class="term-line-out">${escapeHtml(out)}</span>`);
      }
      for (const err of item.result.stderr) {
        lines.push(`<span class="term-line-err">${escapeHtml(err)}</span>`);
      }
      lastExit = item.result.exitCode;
    }

    const liveCmd = el.commandInput.value.trim();
    if (liveCmd) {
      lines.push(`<span class="term-line-preview">[előnézet] $ ${escapeHtml(liveCmd)}</span>`);
      for (const out of previewInfo.result.stdout) {
        lines.push(`<span class="term-line-preview">  ${escapeHtml(out)}</span>`);
      }
      for (const err of previewInfo.result.stderr) {
        lines.push(`<span class="term-line-err">  ${escapeHtml(err)}</span>`);
      }
      lastExit = previewInfo.result.exitCode;
    }

    el.terminalOutput.innerHTML = lines.join('\n');
    el.terminalOutput.scrollTop = el.terminalOutput.scrollHeight;

    el.terminalExit.textContent = `exit: ${lastExit}`;
    el.terminalExit.className = 'exit-badge' + (lastExit !== 0 ? ' err' : '');
  }

  /* -------------------------------------------------------------
   * .sh script generálása és exportálása
   * ----------------------------------------------------------- */

  function getScriptFilename() {
    const opts = appState.scriptOptions;
    const base = (opts.filename || '').trim().replace(/\.(sh|command)$/i, '').replace(/[/:]/g, '-');
    return `${base || 'parancsok'}.${opts.format}`;
  }

  // A .command dupla kattintásnál a saját mappából (~) indulna, ezért mindig a fájl mappájába lép
  function usesScriptDir() {
    return appState.scriptOptions.scriptDir || appState.scriptOptions.format === 'command';
  }

  function shellQuote(text) {
    return `'${text.replace(/'/g, "'\\''")}'`;
  }

  // A script parancsainak neve a fájlnévhez, pl. "mkdir" vagy "mkdir-touch" (legfeljebb három)
  function getCommandNames() {
    const lines = appState.steps.length ? appState.steps : [el.commandInput.value];
    const names = lines
      .map((line) => line.trim().replace(/^sudo\s+/, '').split(/\s+/)[0].replace(/[^\w.-]/g, ''))
      .filter(Boolean);
    return [...new Set(names)].slice(0, 3).join('-');
  }

  // Egyedi név minden teszthez, hogy a korábbi fájlt ne írja felül: mkdir_20261226-0655.command
  // A saját fájlnév megmarad, csak a dátum kerül mögé.
  let lastTestName = '';
  let lastTestCount = 1;
  function getTestFilename() {
    const base = getScriptFilename().replace(/\.(sh|command)$/, '');
    const d = new Date();
    const p2 = (n) => String(n).padStart(2, '0');
    const stamp = `${d.getFullYear()}${p2(d.getMonth() + 1)}${p2(d.getDate())}-${p2(d.getHours())}${p2(d.getMinutes())}`;
    const name = `${(base === 'parancsok' && getCommandNames()) || base}_${stamp}`;
    lastTestCount = name === lastTestName ? lastTestCount + 1 : 1;
    lastTestName = name;
    return `${name}${lastTestCount > 1 ? `-${lastTestCount}` : ''}.command`;
  }

  // Terminálba illeszthető parancs: külön tesztmappában, futtathatóan hozza létre a .command fájlt.
  // (A böngészőből letöltött fájl nem futtatható, ezért dupla kattintásra nem indulna el.)
  function generateTestCommand(fname) {
    const target = `~/Desktop/parancs-teszt/${shellQuote(fname)}`;
    return (
      `mkdir -p ~/Desktop/parancs-teszt && printf %s ${shellQuote(generateScriptText())} > ${target}` +
      ` && chmod +x ${target} && open -R ${target}\n`
    );
  }

  function generateScriptText() {
    const opts = appState.scriptOptions;
    const tr = (window.I18N && window.I18N.tr) || ((s) => s); // angol módban fordít (../i18n.js)
    const lines = [`#!${opts.shell}`];

    if (opts.comments) {
      lines.push(tr('# Készült: macOS Parancs Szimulátorral'));
      lines.push(
        tr(usesScriptDir()
          ? '# A relatív parancsok a script saját mappájában futnak'
          : '# A relatív parancsok ott futnak, ahonnan a scriptet elindítod ($PWD)')
      );
    }

    if (opts.setE) {
      lines.push('set -e');
    }

    if (opts.format === 'command') {
      lines.push('');
      if (opts.comments) {
        lines.push(tr('# A végén kiírja az eredményt, hogy az ablakban látszódjon'));
      }
      lines.push(
        tr(`trap 'kod=$?; echo; if [ $kod -eq 0 ]; then echo "✅ Kész, hiba nélkül."; else echo "❌ Hiba, kilépési kód: $kod"; fi' EXIT`)
      );
    }

    if (usesScriptDir()) {
      lines.push('');
      if (opts.comments) {
        lines.push(tr('# Belépés a script saját mappájába (Finder dupla kattintásnál is biztos)'));
      }
      lines.push('cd "$(dirname "$0")"');
    }

    lines.push('');

    if (appState.steps.length === 0) {
      const liveCmd = el.commandInput.value.trim();
      if (liveCmd) {
        if (opts.comments) {
          lines.push(tr('# (Előnézet — nyomj Entert a véglegesítéshez!)'));
        }
        lines.push(liveCmd);
      } else {
        lines.push(tr('# Adj hozzá parancsokat a középső mezőben!'));
      }
    } else {
      for (const step of appState.steps) {
        lines.push(step);
      }
    }

    return lines.join('\n') + '\n';
  }

  function renderScriptPanel() {
    const scriptText = generateScriptText();
    el.scriptCode.textContent = scriptText;

    const isCommand = appState.scriptOptions.format === 'command';
    const fname = getScriptFilename();
    const quoted = /^[\w.-]+$/.test(fname) ? fname : shellQuote(fname);
    el.runTipCmd.textContent = isCommand
      ? `${appState.scriptOptions.shell} ~/Downloads/${quoted}`
      : `chmod +x ${quoted} && ./${quoted}`;
    // Egyszerre csak egy másoló gomb látszik: a script nyers szövege a Terminálba illesztve hibát adna
    el.btnTestCommand.hidden = !isCommand;
    el.btnCopyScript.hidden = isCommand;
    el.optFormat.value = appState.scriptOptions.format;
    el.optScriptDir.checked = usesScriptDir();
    el.optScriptDir.disabled = isCommand;
  }

  function downloadScript() {
    const content = generateScriptText();
    const fname = getScriptFilename();

    const blob = new Blob([content], { type: 'text/x-shellscript;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fname;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);

    showToast(`Letöltve: ${fname}`);
  }

  function copyScript() {
    return copyText(generateScriptText(), 'A script a vágólapra másolva!');
  }

  function copyTestCommand() {
    const fname = getTestFilename();
    return copyText(
      generateTestCommand(fname),
      `Másolva! Illeszd be a Terminálba (⌘V, Enter), majd kattints duplán erre: ${fname}`
    );
  }

  async function copyText(content, message) {
    try {
      await navigator.clipboard.writeText(content);
      showToast(message);
    } catch (_) {
      // Fallback file:// vagy régebbi böngészőhöz
      const ta = document.createElement('textarea');
      ta.value = content;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      showToast(message);
    }
  }

  /* -------------------------------------------------------------
   * Fő frissítő ciklus
   * ----------------------------------------------------------- */

  let lastCommittedState = null;

  function onInputChange() {
    // Ha a felhasználó más ismert parancsot gépelt be a középső mezőbe, szinkronizáljuk a bal oldalt
    const trimmed = el.commandInput.value.trim();
    const firstWord = trimmed.split(/\s+/)[0];
    if (firstWord && getCommandDef(firstWord) && firstWord !== appState.selectedCommand) {
      appState.selectedCommand = firstWord;
      renderCommandList();
    }

    renderCommandDetails();
    refreshSimulationViews();
  }

  function refreshSimulationViews() {
    const replay = Simulator.replaySteps(appState.steps);
    lastCommittedState = replay.state;

    const previewInfo = Simulator.previewCommand(replay.state, el.commandInput.value);

    renderLiveFeedback(replay.state, previewInfo);
    renderStepsList(replay.stepResults);
    renderFilesystemTree(replay.state, previewInfo, replay.createdByScript);
    renderTerminal(replay.stepResults, previewInfo, replay.state);
    renderScriptPanel();
  }

  function refreshAll() {
    renderCategories();
    renderCommandList();
    renderCommandDetails();
    refreshSimulationViews();
  }

  /* -------------------------------------------------------------
   * Eseménykezelők bekötése
   * ----------------------------------------------------------- */

  function bindEvents() {
    el.cmdSearch.addEventListener('input', () => {
      appState.searchQuery = el.cmdSearch.value;
      renderCommandList();
    });

    el.commandInput.addEventListener('input', onInputChange);

    el.commandForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const cmd = el.commandInput.value.trim();
      if (!cmd) return;

      const preview = Simulator.previewCommand(
        lastCommittedState || Simulator.createInitialState(),
        cmd
      );
      if (preview.result.exitCode !== 0) {
        showToast('Hibás parancs — javítsd a piros üzenet alapján, mielőtt hozzáadod!');
        el.commandInput.focus();
        return;
      }

      appState.steps.push(cmd);
      saveState();
      showToast(`Hozzáadva a scripthez: ${cmd}`);
      el.commandInput.value = '';
      refreshAll();
      el.commandInput.focus();
    });

    el.btnUndoStep.addEventListener('click', () => {
      if (appState.steps.length === 0) return;
      const popped = appState.steps.pop();
      el.commandInput.value = popped;
      saveState();
      refreshAll();
      showToast('Utolsó lépés visszavonva');
    });

    el.btnClearSteps.addEventListener('click', () => {
      if (appState.steps.length === 0) return;
      appState.steps = [];
      saveState();
      refreshAll();
      showToast('Script lépései törölve');
    });

    el.btnResetAll.addEventListener('click', () => {
      appState.steps = [];
      appState.selectedCommand = 'mkdir';
      appState.activeCategory = 'Összes';
      appState.searchQuery = '';
      el.cmdSearch.value = '';
      el.commandInput.value = 'mkdir -p most';
      saveState();
      refreshAll();
      showToast('Szimulátor alaphelyzetbe állítva');
    });

    el.btnTheme.addEventListener('click', () => {
      appState.theme = appState.theme === 'dark' ? 'light' : 'dark';
      applyTheme();
      saveState();
    });

    if (el.fontSlider) {
      el.fontSlider.addEventListener('input', () => {
        appState.fontScale = Number(el.fontSlider.value);
        applyFontScale();
        saveState();
      });
    }
    if (el.btnFontDec) {
      el.btnFontDec.addEventListener('click', () => {
        appState.fontScale = Math.max(85, appState.fontScale - 5);
        applyFontScale();
        saveState();
      });
    }
    if (el.btnFontInc) {
      el.btnFontInc.addEventListener('click', () => {
        appState.fontScale = Math.min(150, appState.fontScale + 5);
        applyFontScale();
        saveState();
      });
    }
    if (el.btnFontReset) {
      el.btnFontReset.addEventListener('click', () => {
        appState.fontScale = 100;
        applyFontScale();
        saveState();
        showToast('Betűméret visszaállítva: 100%');
      });
    }

    el.toggleHidden.addEventListener('change', () => {
      appState.showHidden = el.toggleHidden.checked;
      refreshSimulationViews();
    });

    el.togglePerms.addEventListener('change', () => {
      appState.showPerms = el.togglePerms.checked;
      refreshSimulationViews();
    });

    el.scriptFilename.addEventListener('input', () => {
      appState.scriptOptions.filename = el.scriptFilename.value;
      const ext = el.scriptFilename.value.trim().match(/\.(sh|command)$/i);
      if (ext) appState.scriptOptions.format = ext[1].toLowerCase();
      saveState();
      renderScriptPanel();
    });

    el.optFormat.addEventListener('change', () => {
      appState.scriptOptions.format = el.optFormat.value;
      appState.scriptOptions.filename = getScriptFilename();
      el.scriptFilename.value = appState.scriptOptions.filename;
      saveState();
      renderScriptPanel();
    });

    el.optShell.addEventListener('change', () => {
      appState.scriptOptions.shell = el.optShell.value;
      saveState();
      renderScriptPanel();
    });

    el.optSetE.addEventListener('change', () => {
      appState.scriptOptions.setE = el.optSetE.checked;
      saveState();
      renderScriptPanel();
    });

    el.optScriptDir.addEventListener('change', () => {
      appState.scriptOptions.scriptDir = el.optScriptDir.checked;
      saveState();
      renderScriptPanel();
    });

    el.optComments.addEventListener('change', () => {
      appState.scriptOptions.comments = el.optComments.checked;
      saveState();
      renderScriptPanel();
    });

    el.btnCopyScript.addEventListener('click', copyScript);
    el.btnDownloadSh.addEventListener('click', downloadScript);
    el.btnTestCommand.addEventListener('click', copyTestCommand);
  }

  /* -------------------------------------------------------------
   * Indítás
   * ----------------------------------------------------------- */
  function init() {
    loadState();
    applyTheme();
    applyFontScale();

    // Mentett script opciók szinkronizálása az űrlappal
    appState.scriptOptions.filename = getScriptFilename(); // régi mentésben még .sh végű név lehet
    el.scriptFilename.value = appState.scriptOptions.filename;
    el.optShell.value = appState.scriptOptions.shell;
    el.optSetE.checked = appState.scriptOptions.setE;
    el.optScriptDir.checked = appState.scriptOptions.scriptDir;
    el.optComments.checked = appState.scriptOptions.comments;

    bindEvents();
    refreshAll();
  }

  init();
})();
