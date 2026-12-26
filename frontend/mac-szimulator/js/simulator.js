(function (global) {
  'use strict';

  const MacSim = (global.MacSim = global.MacSim || {});

  const DEFAULT_HOME = '/Users/felhasznalo';
  const DEFAULT_START_DIR = '/Users/felhasznalo/inditasi_mappa';
  const DEFAULT_UMASK = 0o022;

  /* -------------------------------------------------------------
   * Jogosultság (mode) segédfüggvények
   * ----------------------------------------------------------- */

  function modeToOctal(mode) {
    return (mode & 0o777).toString(8).padStart(3, '0');
  }

  function modeToSymbolic(mode, type) {
    const prefix = type === 'dir' ? 'd' : type === 'symlink' ? 'l' : '-';
    const bits = [
      (mode & 0o400) ? 'r' : '-',
      (mode & 0o200) ? 'w' : '-',
      (mode & 0o100) ? 'x' : '-',
      (mode & 0o040) ? 'r' : '-',
      (mode & 0o020) ? 'w' : '-',
      (mode & 0o010) ? 'x' : '-',
      (mode & 0o004) ? 'r' : '-',
      (mode & 0o002) ? 'w' : '-',
      (mode & 0o001) ? 'x' : '-',
    ];
    return prefix + bits.join('');
  }

  /**
   * Oktális (pl. 755, 0700) vagy szimbolikus (pl. u=rwx,go=rx, +x, g-w) mód értelmezése.
   * baseMode: kezdő jogosultság (mkdir -m esetén a=rwx azaz 0777 a BSD man szerint).
   */
  function parseMode(modeStr, baseMode) {
    if (!modeStr || typeof modeStr !== 'string') {
      return { error: `Érvénytelen jogosultsági mód: "${modeStr || ''}"` };
    }

    if (/^[0-7]{3,4}$/.test(modeStr)) {
      return { mode: parseInt(modeStr, 8) & 0o777 };
    }

    let current = baseMode & 0o777;
    const clauses = modeStr.split(',');
    for (const clause of clauses) {
      const m = clause.match(/^([ugoa]*)([+\-=])([rwx]*)$/);
      if (!m) {
        return { error: `Érvénytelen jogosultsági mód: "${modeStr}" (példa: 755, 700, u=rwx,go=rx, +x)` };
      }
      const whoStr = m[1] || 'a';
      const op = m[2];
      const permStr = m[3];

      let permBits = 0;
      if (permStr.includes('r')) permBits |= 4;
      if (permStr.includes('w')) permBits |= 2;
      if (permStr.includes('x')) permBits |= 1;

      const targets = new Set();
      for (const ch of whoStr) {
        if (ch === 'a') {
          targets.add('u');
          targets.add('g');
          targets.add('o');
        } else {
          targets.add(ch);
        }
      }

      const shifts = { u: 6, g: 3, o: 0 };
      for (const t of targets) {
        const shift = shifts[t];
        const shifted = permBits << shift;
        const mask = 7 << shift;
        if (op === '=') {
          current = (current & ~mask) | shifted;
        } else if (op === '+') {
          current |= shifted;
        } else if (op === '-') {
          current &= ~shifted;
        }
      }
    }

    return { mode: current & 0o777 };
  }

  /* -------------------------------------------------------------
   * Shell parancs tokenizáló & brace expansion ({a,b,c})
   * ----------------------------------------------------------- */

  function tokenizeShell(input) {
    const tokens = [];
    let current = '';
    let inSingle = false;
    let inDouble = false;
    let quoted = false;
    let hasToken = false;

    for (let i = 0; i < input.length; i++) {
      const ch = input[i];

      if (inSingle) {
        if (ch === "'") {
          inSingle = false;
        } else {
          current += ch;
        }
        hasToken = true;
        continue;
      }

      if (inDouble) {
        if (ch === '"') {
          inDouble = false;
        } else if (ch === '\\' && i + 1 < input.length && ['"', '\\', '$', '`'].includes(input[i + 1])) {
          current += input[++i];
        } else {
          current += ch;
        }
        hasToken = true;
        continue;
      }

      // Normál állapot
      if (ch === '\\' && i + 1 < input.length) {
        current += input[++i];
        hasToken = true;
        quoted = true;
        continue;
      }

      if (ch === "'") {
        inSingle = true;
        hasToken = true;
        quoted = true;
        continue;
      }

      if (ch === '"') {
        inDouble = true;
        hasToken = true;
        quoted = true;
        continue;
      }

      if (ch === '#') {
        if (!hasToken) {
          // A sor többi része komment
          break;
        }
        current += ch;
        continue;
      }

      if (ch === '>' && !inSingle && !inDouble) {
        if (hasToken) {
          tokens.push({ value: current, quoted });
          current = '';
          hasToken = false;
          quoted = false;
        }
        if (input[i + 1] === '>') {
          tokens.push({ value: '>>', operator: true });
          i++;
        } else {
          tokens.push({ value: '>', operator: true });
        }
        continue;
      }

      if (/\s/.test(ch)) {
        if (hasToken) {
          tokens.push({ value: current, quoted });
          current = '';
          hasToken = false;
          quoted = false;
        }
        continue;
      }

      current += ch;
      hasToken = true;
    }

    if (inSingle || inDouble) {
      return { error: 'Lezáratlan idézőjel a parancsban!' };
    }

    if (hasToken) {
      tokens.push({ value: current, quoted });
    }

    return { tokens };
  }

  /**
   * Shell brace expansion:
   * - Lista: web/{css,js,img} -> ['web/css', 'web/js', 'web/img']
   * - Számtartomány: {1..4} vagy {01..04} -> ['01', '02', '03', '04']
   * - Betűtartomány: {a..d} -> ['a', 'b', 'c', 'd']
   */
  function expandBraces(str) {
    const start = str.indexOf('{');
    if (start === -1) return [str];

    // Megkeressük a hozzá tartozó záró '}' karaktert
    let depth = 0;
    let end = -1;
    const commas = [];
    for (let i = start; i < str.length; i++) {
      if (str[i] === '{') {
        depth++;
      } else if (str[i] === '}') {
        depth--;
        if (depth === 0) {
          end = i;
          break;
        }
      } else if (str[i] === ',' && depth === 1) {
        commas.push(i);
      }
    }

    if (end === -1) {
      return [str];
    }

    const prefix = str.slice(0, start);
    const suffix = str.slice(end + 1);
    const inner = str.slice(start + 1, end);

    // Tartomány ellenőrzése: {1..5}, {01..05}, {a..d}
    if (commas.length === 0) {
      const numRange = inner.match(/^(-?\d+)\.\.(-?\d+)$/);
      if (numRange) {
        const aStr = numRange[1];
        const bStr = numRange[2];
        const a = parseInt(aStr, 10);
        const b = parseInt(bStr, 10);
        const step = a <= b ? 1 : -1;
        const padLen =
          (aStr.startsWith('0') && aStr.length > 1) || (bStr.startsWith('0') && bStr.length > 1)
            ? Math.max(aStr.length, bStr.length)
            : 0;
        const limit = Math.min(Math.abs(b - a) + 1, 200);
        const results = [];
        for (let idx = 0; idx < limit; idx++) {
          const val = a + idx * step;
          const formatted = padLen > 0 ? String(val).padStart(padLen, '0') : String(val);
          for (const exp of expandBraces(prefix + formatted + suffix)) {
            results.push(exp);
          }
        }
        return results;
      }

      const charRange = inner.match(/^([a-zA-Z])\.\.([a-zA-Z])$/);
      if (charRange) {
        const a = charRange[1].charCodeAt(0);
        const b = charRange[2].charCodeAt(0);
        const step = a <= b ? 1 : -1;
        const results = [];
        for (let c = a; step > 0 ? c <= b : c >= b; c += step) {
          for (const exp of expandBraces(prefix + String.fromCharCode(c) + suffix)) {
            results.push(exp);
          }
        }
        return results;
      }

      return [str];
    }

    const parts = [];
    let lastIdx = start + 1;
    for (const cIdx of commas) {
      parts.push(str.slice(lastIdx, cIdx));
      lastIdx = cIdx + 1;
    }
    parts.push(str.slice(lastIdx, end));

    const results = [];
    for (const part of parts) {
      for (const expanded of expandBraces(prefix + part + suffix)) {
        results.push(expanded);
      }
    }
    return results;
  }

  /* -------------------------------------------------------------
   * Virtuális Fájlrendszer (VFS)
   * ----------------------------------------------------------- */

  function createDirNode(name, mode = 0o755, system = false) {
    return {
      type: 'dir',
      name,
      mode,
      system,
      children: {},
    };
  }

  function createFileNode(name, content = '', mode = 0o644) {
    return {
      type: 'file',
      name,
      mode,
      content,
    };
  }

  function createSymlinkNode(name, target) {
    return {
      type: 'symlink',
      name,
      mode: 0o777,
      target,
    };
  }

  function createDefaultPorts() {
    return [
      {
        id: 'p-3000',
        command: 'node',
        pid: 4821,
        user: 'felhasznalo',
        fd: '23u',
        ipVersion: 'IPv4',
        proto: 'TCP',
        hostIp: '127.0.0.1',
        hostName: 'localhost',
        port: 3000,
        serviceName: 'hbci',
        state: 'LISTEN',
        desc: 'Vite / Next.js dev szerver',
      },
      {
        id: 'p-8000',
        command: 'python3',
        pid: 5104,
        user: 'felhasznalo',
        fd: '5u',
        ipVersion: 'IPv4',
        proto: 'TCP',
        hostIp: '*',
        hostName: '*',
        port: 8000,
        serviceName: 'irdmi',
        state: 'LISTEN',
        desc: 'Python HTTP web szerver',
      },
      {
        id: 'p-8080',
        command: 'nginx',
        pid: 1902,
        user: 'root',
        fd: '8u',
        ipVersion: 'IPv4',
        proto: 'TCP',
        hostIp: '*',
        hostName: '*',
        port: 8080,
        serviceName: 'http-alt',
        state: 'LISTEN',
        desc: 'Nginx lokális web proxy',
      },
      {
        id: 'p-5432',
        command: 'postgres',
        pid: 2310,
        user: 'felhasznalo',
        fd: '7u',
        ipVersion: 'IPv4',
        proto: 'TCP',
        hostIp: '127.0.0.1',
        hostName: 'localhost',
        port: 5432,
        serviceName: 'postgresql',
        state: 'LISTEN',
        desc: 'PostgreSQL adatbázis',
      },
      {
        id: 'p-3306',
        command: 'mysqld',
        pid: 2488,
        user: '_mysql',
        fd: '19u',
        ipVersion: 'IPv6',
        proto: 'TCP',
        hostIp: '*',
        hostName: '*',
        port: 3306,
        serviceName: 'mysql',
        state: 'LISTEN',
        desc: 'MariaDB / MySQL adatbázis',
      },
      {
        id: 'p-6379',
        command: 'redis-ser',
        pid: 2715,
        user: 'felhasznalo',
        fd: '6u',
        ipVersion: 'IPv4',
        proto: 'TCP',
        hostIp: '127.0.0.1',
        hostName: 'localhost',
        port: 6379,
        serviceName: '6379',
        state: 'LISTEN',
        desc: 'Redis cache szerver',
      },
      {
        id: 'p-chrome-3000',
        command: 'Google',
        pid: 6120,
        user: 'felhasznalo',
        fd: '41u',
        ipVersion: 'IPv4',
        proto: 'TCP',
        hostIp: '127.0.0.1',
        hostName: 'localhost',
        port: 3000,
        localPort: 52140,
        serviceName: 'hbci',
        state: 'ESTABLISHED',
        desc: 'Chrome böngésző → :3000',
      },
      {
        id: 'p-5353',
        command: 'mDNSResp',
        pid: 312,
        user: '_mdnsresponder',
        fd: '12u',
        ipVersion: 'IPv4',
        proto: 'UDP',
        hostIp: '*',
        hostName: '*',
        port: 5353,
        serviceName: 'mdns',
        state: '',
        desc: 'macOS Bonjour hálózat (UDP)',
      },
    ];
  }

  function createInitialState() {
    const root = createDirNode('/', 0o755, true);
    const users = createDirNode('Users', 0o755, true);
    const home = createDirNode('felhasznalo', 0o755, true);
    const startDir = createDirNode('inditasi_mappa', 0o755, true);
    const desktop = createDirNode('Desktop', 0o755, true);
    const tmp = createDirNode('tmp', 0o777, true);

    home.children['inditasi_mappa'] = startDir;
    home.children['Desktop'] = desktop;
    users.children['felhasznalo'] = home;
    root.children['Users'] = users;
    root.children['tmp'] = tmp;

    return {
      root,
      cwd: DEFAULT_START_DIR,
      prevCwd: DEFAULT_START_DIR,
      home: DEFAULT_HOME,
      startDir: DEFAULT_START_DIR,
      umask: DEFAULT_UMASK,
      ports: createDefaultPorts(),
    };
  }

  function cloneState(state) {
    return JSON.parse(JSON.stringify(state));
  }

  function normalizePath(rawPath, cwd, home) {
    if (!rawPath) return cwd;
    let p = rawPath;
    if (p === '~') {
      p = home;
    } else if (p.startsWith('~/')) {
      p = home + p.slice(1);
    }

    const isAbs = p.startsWith('/');
    const baseParts = isAbs ? [] : cwd.split('/').filter(Boolean);
    const relParts = p.split('/').filter(Boolean);

    for (const part of relParts) {
      if (part === '.') continue;
      if (part === '..') {
        baseParts.pop();
      } else {
        baseParts.push(part);
      }
    }

    return '/' + baseParts.join('/');
  }

  function getPathParts(absPath) {
    return absPath.split('/').filter(Boolean);
  }

  function getNode(state, absPath) {
    if (absPath === '/') return state.root;
    const parts = getPathParts(absPath);
    let curr = state.root;
    for (const part of parts) {
      if (!curr || curr.type !== 'dir' || !curr.children[part]) {
        return null;
      }
      curr = curr.children[part];
    }
    return curr;
  }

  function getParentPath(absPath) {
    if (absPath === '/') return '/';
    const parts = getPathParts(absPath);
    parts.pop();
    return '/' + parts.join('/');
  }

  function getBaseName(absPath) {
    if (absPath === '/') return '/';
    const parts = getPathParts(absPath);
    return parts[parts.length - 1] || '/';
  }

  function formatDisplayPath(absPath, startDir, home) {
    if (absPath === startDir) return '.';
    if (absPath.startsWith(startDir + '/')) {
      return './' + absPath.slice(startDir.length + 1);
    }
    if (absPath === home) return '~';
    if (absPath.startsWith(home + '/')) {
      return '~/' + absPath.slice(home.length + 1);
    }
    return absPath;
  }

  /* -------------------------------------------------------------
   * Parancs-végrehajtók (macOS BSD szemantika)
   * ----------------------------------------------------------- */

  function execMkdir(state, args) {
    let flagP = false;
    let flagV = false;
    let modeArg = null;
    const operands = [];
    let endOfOptions = false;

    for (let i = 0; i < args.length; i++) {
      const arg = args[i];
      if (!endOfOptions && arg === '--') {
        endOfOptions = true;
        continue;
      }
      if (!endOfOptions && arg.startsWith('--') && arg.length > 2) {
        const gnuHint =
          arg === '--parents'
            ? 'macOS-en a BSD mkdir nem ismeri a --parents kapcsolót — használd a -p kapcsolót!'
            : arg === '--verbose'
            ? 'macOS-en a BSD mkdir nem ismeri a --verbose kapcsolót — használd a -v kapcsolót!'
            : arg.startsWith('--mode')
            ? 'macOS-en a BSD mkdir nem ismeri a --mode kapcsolót — használd a -m <mód> kapcsolót!'
            : `macOS-en a BSD mkdir csak a -p, -v és -m rövid kapcsolókat támogatja.`;
        return {
          exitCode: 1,
          stdout: [],
          stderr: [`mkdir: illegal option -- -`, `usage: mkdir [-pv] [-m mode] directory_name ...`],
          hint: gnuHint,
          quickFix:
            arg === '--parents'
              ? { label: 'Javítás: -p használata', replace: ['--parents', '-p'] }
              : arg === '--verbose'
              ? { label: 'Javítás: -v használata', replace: ['--verbose', '-v'] }
              : null,
        };
      }
      if (!endOfOptions && arg.startsWith('-') && arg.length > 1) {
        const chars = arg.slice(1);
        for (let j = 0; j < chars.length; j++) {
          const ch = chars[j];
          if (ch === 'p') {
            flagP = true;
          } else if (ch === 'v') {
            flagV = true;
          } else if (ch === 'm') {
            if (j + 1 < chars.length) {
              modeArg = chars.slice(j + 1);
              j = chars.length;
            } else if (i + 1 < args.length) {
              modeArg = args[++i];
            } else {
              return {
                exitCode: 1,
                stderr: ['mkdir: option requires an argument -- m'],
                stdout: [],
                hint: 'A -m kapcsoló után adj meg egy jogosultságot, pl. mkdir -m 755 most',
              };
            }
          } else {
            return {
              exitCode: 1,
              stdout: [],
              stderr: [`mkdir: illegal option -- ${ch}`, `usage: mkdir [-pv] [-m mode] directory_name ...`],
              hint: `A "-${ch}" nem létező kapcsoló macOS mkdir alatt. Elérhető kapcsolók: -p, -v, -m.`,
            };
          }
        }
        continue;
      }
      operands.push(arg);
    }

    if (operands.length === 0) {
      return {
        exitCode: 1,
        stdout: [],
        stderr: ['usage: mkdir [-pv] [-m mode] directory_name ...'],
        hint: 'Adj meg legalább egy mappanevet, pl. mkdir -p most',
      };
    }

    const defaultDirMode = 0o777 & ~state.umask; // 0755
    let finalMode = defaultDirMode;
    if (modeArg !== null) {
      const parsed = parseMode(modeArg, 0o777); // BSD man mkdir: symbolic relative to a=rwx
      if (parsed.error) {
        return {
          exitCode: 1,
          stdout: [],
          stderr: [`mkdir: invalid file mode: ${modeArg}`],
          hint: parsed.error,
        };
      }
      finalMode = parsed.mode;
    }

    const stdout = [];
    const stderr = [];
    let exitCode = 0;
    let hint = null;
    let quickFix = null;
    const touchedExisting = [];
    const createdPaths = [];

    for (const rawTarget of operands) {
      const cleanRaw = rawTarget.length > 1 ? rawTarget.replace(/\/+$/, '') : rawTarget;
      const absTarget = normalizePath(cleanRaw, state.cwd, state.home);

      if (absTarget === '/') {
        if (!flagP) {
          exitCode = 1;
          stderr.push(`mkdir: /: File exists`);
        }
        continue;
      }

      const parts = getPathParts(absTarget);

      if (flagP) {
        let curr = state.root;
        let currPath = '';
        let failed = false;

        for (let idx = 0; idx < parts.length; idx++) {
          const part = parts[idx];
          currPath += '/' + part;
          const isLast = idx === parts.length - 1;

          if (curr.children[part]) {
            const existing = curr.children[part];
            if (existing.type !== 'dir') {
              exitCode = 1;
              stderr.push(`mkdir: ${rawTarget}: ${isLast ? 'File exists' : 'Not a directory'}`);
              hint = `A(z) "${part}" már létezik fájlként, ezért nem hozható létre alatta vagy helyette mappa.`;
              failed = true;
              break;
            }
            if (isLast) {
              touchedExisting.push(currPath);
            }
            curr = existing;
          } else {
            const modeToUse = isLast ? finalMode : defaultDirMode;
            const newDir = createDirNode(part, modeToUse, false);
            curr.children[part] = newDir;
            createdPaths.push(currPath);
            if (flagV) {
              stdout.push(formatDisplayPath(currPath, state.cwd, state.home).replace(/^\.\//, ''));
            }
            curr = newDir;
          }
        }
        if (failed) continue;
      } else {
        const parentPath = getParentPath(absTarget);
        const dirName = getBaseName(absTarget);
        const parentNode = getNode(state, parentPath);

        if (!parentNode) {
          exitCode = 1;
          stderr.push(`mkdir: ${rawTarget}: No such file or directory`);
          hint = `A szülő mappa nem létezik! Használd a -p kapcsolót, hogy a közbenső mappák is automatikusan elkészüljenek.`;
          quickFix = { label: 'Javítás: -p hozzáadása', addFlag: '-p' };
          continue;
        }
        if (parentNode.type !== 'dir') {
          exitCode = 1;
          stderr.push(`mkdir: ${rawTarget}: Not a directory`);
          hint = `A szülő útvonal nem mappa, hanem fájl.`;
          continue;
        }
        if (parentNode.children[dirName]) {
          exitCode = 1;
          stderr.push(`mkdir: ${rawTarget}: File exists`);
          hint = `A(z) "${dirName}" már létezik! Ha nem akarsz hibát kapni újrafuttatáskor, add hozzá a -p kapcsolót.`;
          quickFix = { label: 'Javítás: -p hozzáadása', addFlag: '-p' };
          continue;
        }

        parentNode.children[dirName] = createDirNode(dirName, finalMode, false);
        createdPaths.push(absTarget);
        if (flagV) {
          stdout.push(rawTarget);
        }
      }
    }

    let summaryMsg = null;
    if (exitCode === 0) {
      if (createdPaths.length > 0) {
        const shown = createdPaths
          .map((p) => formatDisplayPath(p, state.startDir, state.home))
          .join(', ');
        summaryMsg = `Létrehoz ${createdPaths.length} mappát (${modeToOctal(finalMode)}): ${shown}`;
      } else if (touchedExisting.length > 0) {
        summaryMsg = `A célmappa már létezik — a -p kapcsoló miatt hiba nélkül továbbmegy (idempotens).`;
      }
    }

    return {
      exitCode,
      stdout,
      stderr,
      hint,
      quickFix,
      summaryMsg,
      createdPaths,
      touchedExisting,
    };
  }

  function execCd(state, args) {
    const filtered = args.filter((a) => a !== '-L' && a !== '-P' && a !== '--');
    const target = filtered[0];

    let destPath;
    if (!target) {
      destPath = state.home;
    } else if (target === '-') {
      destPath = state.prevCwd;
    } else {
      destPath = normalizePath(target, state.cwd, state.home);
    }

    const node = getNode(state, destPath);
    if (!node) {
      return {
        exitCode: 1,
        stdout: [],
        stderr: [`cd: no such file or directory: ${target}`],
        hint: `A(z) "${target}" mappa még nem létezik. Előbb hozd létre pl. mkdir -p ${target} paranccsal!`,
      };
    }
    if (node.type !== 'dir') {
      return {
        exitCode: 1,
        stdout: [],
        stderr: [`cd: not a directory: ${target}`],
        hint: `"${target}" egy fájl, nem mappa — nem lehet belépni bele.`,
      };
    }

    state.prevCwd = state.cwd;
    state.cwd = destPath;
    return {
      exitCode: 0,
      stdout: target === '-' ? [destPath] : [],
      stderr: [],
      summaryMsg: `Aktuális mappa váltása ide: ${formatDisplayPath(destPath, state.startDir, state.home)}`,
    };
  }

  function execTouch(state, args) {
    let flagC = false;
    const operands = [];
    for (const arg of args) {
      if (arg.startsWith('-') && arg.length > 1) {
        for (const ch of arg.slice(1)) {
          if (ch === 'c') flagC = true;
          else if (ch === 'a' || ch === 'm') {
            // szimulált időbélyeg
          } else {
            return {
              exitCode: 1,
              stdout: [],
              stderr: [`touch: illegal option -- ${ch}`],
              hint: `Ismeretlen kapcsoló: -${ch}. Használható: -c, -a, -m.`,
            };
          }
        }
      } else {
        operands.push(arg);
      }
    }

    if (operands.length === 0) {
      return {
        exitCode: 1,
        stdout: [],
        stderr: ['usage: touch [-acm] file ...'],
        hint: 'Adj meg legalább egy fájlnevet, pl. touch README.md',
      };
    }

    const stderr = [];
    const createdPaths = [];
    const touchedExisting = [];
    let exitCode = 0;

    for (const raw of operands) {
      const abs = normalizePath(raw, state.cwd, state.home);
      const parentPath = getParentPath(abs);
      const name = getBaseName(abs);
      const parent = getNode(state, parentPath);

      if (!parent || parent.type !== 'dir') {
        exitCode = 1;
        stderr.push(`touch: ${raw}: No such file or directory`);
        continue;
      }

      if (parent.children[name]) {
        touchedExisting.push(abs);
      } else if (!flagC) {
        parent.children[name] = createFileNode(name, '', 0o666 & ~state.umask);
        createdPaths.push(abs);
      }
    }

    return {
      exitCode,
      stdout: [],
      stderr,
      createdPaths,
      touchedExisting,
      summaryMsg:
        exitCode === 0
          ? createdPaths.length > 0
            ? `Létrehoz ${createdPaths.length} üres fájlt: ${createdPaths
                .map((p) => formatDisplayPath(p, state.startDir, state.home))
                .join(', ')}`
            : flagC
            ? 'A -c kapcsoló miatt nem hozott létre új fájlt.'
            : 'Létező fájl(ok) időbélyege frissítve.'
          : null,
      hint: exitCode !== 0 ? 'A célmappa nem létezik. Hozd létre előbb mkdir -p paranccsal!' : null,
    };
  }

  function execEcho(state, args, redirect) {
    let noNewline = false;
    let startIdx = 0;
    if (args[0] === '-n') {
      noNewline = true;
      startIdx = 1;
    }
    const text = args.slice(startIdx).join(' ');

    if (redirect) {
      const abs = normalizePath(redirect.target, state.cwd, state.home);
      const parent = getNode(state, getParentPath(abs));
      const name = getBaseName(abs);
      if (!parent || parent.type !== 'dir') {
        return {
          exitCode: 1,
          stdout: [],
          stderr: [`zsh: no such file or directory: ${redirect.target}`],
          hint: 'A célfájl mappája még nem létezik! Hozd létre előbb mkdir -p paranccsal.',
        };
      }
      const existing = parent.children[name];
      if (existing && existing.type === 'dir') {
        return {
          exitCode: 1,
          stdout: [],
          stderr: [`zsh: is a directory: ${redirect.target}`],
        };
      }
      const line = noNewline ? text : text + '\n';
      if (existing && redirect.mode === '>>') {
        existing.content += line;
      } else {
        parent.children[name] = createFileNode(name, line, 0o644);
      }
      return {
        exitCode: 0,
        stdout: [],
        stderr: [],
        summaryMsg:
          redirect.mode === '>>'
            ? `Szöveg hozzáfűzése a(z) ${formatDisplayPath(abs, state.startDir, state.home)} fájlhoz`
            : `Szöveg írása a(z) ${formatDisplayPath(abs, state.startDir, state.home)} fájlba`,
      };
    }

    return {
      exitCode: 0,
      stdout: [text],
      stderr: [],
      summaryMsg: `Kiírja a terminálra: "${text}"`,
    };
  }

  function execLs(state, args) {
    let flagL = false;
    let flagA = false;
    let flagCapA = false;
    let flagR = false;
    let flagF = false;
    const operands = [];

    for (const arg of args) {
      if (arg.startsWith('-') && arg.length > 1) {
        for (const ch of arg.slice(1)) {
          if (ch === 'l') flagL = true;
          else if (ch === 'a') flagA = true;
          else if (ch === 'A') flagCapA = true;
          else if (ch === 'h' || ch === '1' || ch === 'G') {
            // elfogadott megjelenítési kapcsoló
          } else if (ch === 'R') flagR = true;
          else if (ch === 'F') flagF = true;
          else {
            return {
              exitCode: 1,
              stdout: [],
              stderr: [`ls: illegal option -- ${ch}`],
              hint: `Ismeretlen ls kapcsoló: -${ch}.`,
            };
          }
        }
      } else {
        operands.push(arg);
      }
    }

    const targets = operands.length > 0 ? operands : ['.'];
    const stdout = [];
    const stderr = [];
    let exitCode = 0;

    function listDir(absPath, label, showHeader) {
      const node = getNode(state, absPath);
      if (!node) {
        exitCode = 1;
        stderr.push(`ls: ${label}: No such file or directory`);
        return;
      }
      if (node.type !== 'dir') {
        stdout.push(
          flagL
            ? `${modeToSymbolic(node.mode, node.type)}  1 felhasznalo  staff  ${(node.content || '').length
                .toString()
                .padStart(5)}  ${label}`
            : label
        );
        return;
      }

      if (showHeader) stdout.push(`${label}:`);
      const names = Object.keys(node.children).sort();
      const visible = names.filter((n) => flagA || flagCapA || !n.startsWith('.'));

      if (flagA) {
        visible.unshift('..');
        visible.unshift('.');
      }

      if (flagL) {
        for (const name of visible) {
          if (name === '.' || name === '..') {
            stdout.push(`drwxr-xr-x  2 felhasznalo  staff     64  ${name}${flagF ? '/' : ''}`);
          } else {
            const child = node.children[name];
            const size = child.type === 'dir' ? 64 : (child.content || '').length;
            const suffix = flagF ? (child.type === 'dir' ? '/' : child.type === 'symlink' ? '@' : '') : '';
            const extra = child.type === 'symlink' ? ` -> ${child.target}` : '';
            stdout.push(
              `${modeToSymbolic(child.mode, child.type)}  1 felhasznalo  staff  ${size
                .toString()
                .padStart(5)}  ${name}${suffix}${extra}`
            );
          }
        }
      } else if (visible.length > 0) {
        const formatted = visible.map((name) => {
          if (name === '.' || name === '..') return name + (flagF ? '/' : '');
          const child = node.children[name];
          const suffix = flagF ? (child.type === 'dir' ? '/' : child.type === 'symlink' ? '@' : '') : '';
          return name + suffix;
        });
        stdout.push(formatted.join('  '));
      }

      if (flagR) {
        for (const name of names) {
          if (!flagA && !flagCapA && name.startsWith('.')) continue;
          const child = node.children[name];
          if (child.type === 'dir') {
            stdout.push('');
            const subPath = absPath === '/' ? '/' + name : absPath + '/' + name;
            const subLabel = label === '.' ? `./${name}` : `${label}/${name}`;
            listDir(subPath, subLabel, true);
          }
        }
      }
    }

    targets.forEach((t, idx) => {
      if (idx > 0) stdout.push('');
      listDir(normalizePath(t, state.cwd, state.home), t, targets.length > 1 || flagR);
    });

    return {
      exitCode,
      stdout,
      stderr,
      summaryMsg: `Kilistázza a(z) ${targets.join(', ')} tartalmát (fájlrendszert nem módosít).`,
    };
  }

  function execCp(state, args) {
    let flagR = false;
    let flagV = false;
    let flagN = false;
    const operands = [];

    for (const arg of args) {
      if (arg.startsWith('-') && arg.length > 1) {
        for (const ch of arg.slice(1)) {
          if (ch === 'R' || ch === 'r') flagR = true;
          else if (ch === 'v') flagV = true;
          else if (ch === 'n') flagN = true;
          else if (ch === 'f' || ch === 'p') {
            // támogatott
          } else {
            return {
              exitCode: 1,
              stdout: [],
              stderr: [`cp: illegal option -- ${ch}`],
            };
          }
        }
      } else {
        operands.push(arg);
      }
    }

    if (operands.length < 2) {
      return {
        exitCode: 1,
        stdout: [],
        stderr: ['usage: cp [-Rfnvp] source_file target_file'],
        hint: 'Adj meg forrást és célt, pl. cp -Rv forras cel',
      };
    }

    const destRaw = operands[operands.length - 1];
    const sources = operands.slice(0, -1);
    const destAbs = normalizePath(destRaw, state.cwd, state.home);
    const destNode = getNode(state, destAbs);
    const destIsDir = destNode && destNode.type === 'dir';

    if (sources.length > 1 && !destIsDir) {
      return {
        exitCode: 1,
        stdout: [],
        stderr: [`cp: ${destRaw} is not a directory`],
      };
    }

    const stdout = [];
    const stderr = [];
    let exitCode = 0;

    for (const srcRaw of sources) {
      const srcAbs = normalizePath(srcRaw, state.cwd, state.home);
      const srcNode = getNode(state, srcAbs);
      if (!srcNode) {
        exitCode = 1;
        stderr.push(`cp: ${srcRaw}: No such file or directory`);
        continue;
      }
      if (srcNode.type === 'dir' && !flagR) {
        exitCode = 1;
        stderr.push(`cp: ${srcRaw} is a directory (not copied).`);
        return {
          exitCode,
          stdout,
          stderr,
          hint: 'Mappa másolásához add meg a -R (rekurzív) kapcsolót!',
          quickFix: { label: 'Javítás: -R hozzáadása', addFlag: '-R' },
        };
      }

      const targetParentPath = destIsDir ? destAbs : getParentPath(destAbs);
      const targetName = destIsDir ? getBaseName(srcAbs) : getBaseName(destAbs);
      const targetParent = getNode(state, targetParentPath);

      if (!targetParent || targetParent.type !== 'dir') {
        exitCode = 1;
        stderr.push(`cp: ${destRaw}: No such file or directory`);
        continue;
      }

      if (flagN && targetParent.children[targetName]) {
        continue;
      }

      const cloned = JSON.parse(JSON.stringify(srcNode));
      cloned.name = targetName;
      cloned.system = false;
      targetParent.children[targetName] = cloned;

      if (flagV) {
        stdout.push(`${srcRaw} -> ${destIsDir ? destRaw.replace(/\/$/, '') + '/' + targetName : destRaw}`);
      }
    }

    return {
      exitCode,
      stdout,
      stderr,
      summaryMsg: exitCode === 0 ? `Másolás kész: ${sources.join(', ')} → ${destRaw}` : null,
    };
  }

  function execMv(state, args) {
    let flagV = false;
    let flagN = false;
    const operands = [];

    for (const arg of args) {
      if (arg.startsWith('-') && arg.length > 1) {
        for (const ch of arg.slice(1)) {
          if (ch === 'v') flagV = true;
          else if (ch === 'n') flagN = true;
          else if (ch === 'f') {
            // elfogadott
          } else {
            return {
              exitCode: 1,
              stdout: [],
              stderr: [`mv: illegal option -- ${ch}`],
            };
          }
        }
      } else {
        operands.push(arg);
      }
    }

    if (operands.length < 2) {
      return {
        exitCode: 1,
        stdout: [],
        stderr: ['usage: mv [-fnv] source target'],
        hint: 'Adj meg forrást és új nevet/célmappát, pl. mv regi uj',
      };
    }

    const destRaw = operands[operands.length - 1];
    const sources = operands.slice(0, -1);
    const destAbs = normalizePath(destRaw, state.cwd, state.home);
    const destNode = getNode(state, destAbs);
    const destIsDir = destNode && destNode.type === 'dir';

    const stdout = [];
    const stderr = [];
    let exitCode = 0;

    for (const srcRaw of sources) {
      const srcAbs = normalizePath(srcRaw, state.cwd, state.home);
      const srcNode = getNode(state, srcAbs);
      if (!srcNode) {
        exitCode = 1;
        stderr.push(`mv: rename ${srcRaw} to ${destRaw}: No such file or directory`);
        continue;
      }
      if (srcNode.system) {
        exitCode = 1;
        stderr.push(`mv: ${srcRaw}: Operation not permitted (védett kiinduló mappa)`);
        continue;
      }

      const targetParentPath = destIsDir ? destAbs : getParentPath(destAbs);
      const targetName = destIsDir ? getBaseName(srcAbs) : getBaseName(destAbs);
      const targetParent = getNode(state, targetParentPath);

      if (!targetParent || targetParent.type !== 'dir') {
        exitCode = 1;
        stderr.push(`mv: rename ${srcRaw} to ${destRaw}: No such file or directory`);
        continue;
      }

      if (flagN && targetParent.children[targetName]) {
        continue;
      }

      const srcParent = getNode(state, getParentPath(srcAbs));
      delete srcParent.children[getBaseName(srcAbs)];
      srcNode.name = targetName;
      targetParent.children[targetName] = srcNode;

      if (flagV) {
        stdout.push(`${srcRaw} -> ${destIsDir ? destRaw.replace(/\/$/, '') + '/' + targetName : destRaw}`);
      }
    }

    return {
      exitCode,
      stdout,
      stderr,
      summaryMsg: exitCode === 0 ? `Áthelyezve / átnevezve: ${sources.join(', ')} → ${destRaw}` : null,
    };
  }

  function execRm(state, args) {
    let flagR = false;
    let flagF = false;
    let flagV = false;
    let flagD = false;
    const operands = [];

    for (const arg of args) {
      if (arg.startsWith('-') && arg.length > 1) {
        for (const ch of arg.slice(1)) {
          if (ch === 'r' || ch === 'R') flagR = true;
          else if (ch === 'f') flagF = true;
          else if (ch === 'v') flagV = true;
          else if (ch === 'd') flagD = true;
          else {
            return {
              exitCode: 1,
              stdout: [],
              stderr: [`rm: illegal option -- ${ch}`],
            };
          }
        }
      } else {
        operands.push(arg);
      }
    }

    if (operands.length === 0) {
      return {
        exitCode: 1,
        stdout: [],
        stderr: ['usage: rm [-f | -i] [-dPRrvW] file ...'],
        hint: 'Adj meg legalább egy törlendő fájlt vagy mappát.',
      };
    }

    const stdout = [];
    const stderr = [];
    let exitCode = 0;
    let hint = null;
    let quickFix = null;

    for (const raw of operands) {
      const abs = normalizePath(raw, state.cwd, state.home);
      const node = getNode(state, abs);
      if (!node) {
        if (!flagF) {
          exitCode = 1;
          stderr.push(`rm: ${raw}: No such file or directory`);
        }
        continue;
      }
      if (node.system || abs === state.cwd) {
        exitCode = 1;
        stderr.push(`rm: ${raw}: védett rendszer-/indítási mappa nem törölhető`);
        continue;
      }
      if (node.type === 'dir') {
        const isEmpty = Object.keys(node.children).length === 0;
        if (!flagR && !(flagD && isEmpty)) {
          exitCode = 1;
          stderr.push(`rm: ${raw}: is a directory`);
          hint = 'Mappa törléséhez add meg a -r (vagy -rf) kapcsolót!';
          quickFix = { label: 'Javítás: -rf hozzáadása', addFlag: '-rf' };
          continue;
        }
      }
      const parent = getNode(state, getParentPath(abs));
      delete parent.children[getBaseName(abs)];
      if (flagV) stdout.push(raw);
    }

    return {
      exitCode,
      stdout,
      stderr,
      hint,
      quickFix,
      summaryMsg: exitCode === 0 ? `Törölve: ${operands.join(', ')}` : null,
    };
  }

  function execRmdir(state, args) {
    let flagP = false;
    let flagV = false;
    const operands = [];

    for (const arg of args) {
      if (arg.startsWith('-') && arg.length > 1) {
        for (const ch of arg.slice(1)) {
          if (ch === 'p') flagP = true;
          else if (ch === 'v') flagV = true;
          else {
            return { exitCode: 1, stdout: [], stderr: [`rmdir: illegal option -- ${ch}`] };
          }
        }
      } else {
        operands.push(arg);
      }
    }

    if (operands.length === 0) {
      return { exitCode: 1, stdout: [], stderr: ['usage: rmdir [-pv] directory ...'] };
    }

    const stdout = [];
    const stderr = [];
    let exitCode = 0;

    for (const raw of operands) {
      let currAbs = normalizePath(raw, state.cwd, state.home);
      let first = true;
      while (currAbs !== '/' && currAbs !== state.startDir) {
        const node = getNode(state, currAbs);
        if (!node) {
          if (first) {
            exitCode = 1;
            stderr.push(`rmdir: ${raw}: No such file or directory`);
          }
          break;
        }
        if (node.type !== 'dir') {
          exitCode = 1;
          stderr.push(`rmdir: ${raw}: Not a directory`);
          break;
        }
        if (node.system) break;
        if (Object.keys(node.children).length > 0) {
          if (first) {
            exitCode = 1;
            stderr.push(`rmdir: ${raw}: Directory not empty`);
          }
          break;
        }
        const parent = getNode(state, getParentPath(currAbs));
        delete parent.children[getBaseName(currAbs)];
        if (flagV) stdout.push(formatDisplayPath(currAbs, state.cwd, state.home));
        if (!flagP) break;
        currAbs = getParentPath(currAbs);
        first = false;
      }
    }

    return {
      exitCode,
      stdout,
      stderr,
      summaryMsg: exitCode === 0 ? `Üres mappa eltávolítva: ${operands.join(', ')}` : null,
      hint: exitCode !== 0 ? 'Az rmdir csak teljesen üres mappát töröl.' : null,
    };
  }

  function execChmod(state, args) {
    let flagR = false;
    let flagV = false;
    const rest = [];

    for (const arg of args) {
      if (rest.length === 0 && arg.startsWith('-') && arg.length > 1 && !/^-[rwx]+$/.test(arg)) {
        for (const ch of arg.slice(1)) {
          if (ch === 'R') flagR = true;
          else if (ch === 'v') flagV = true;
          else {
            return { exitCode: 1, stdout: [], stderr: [`chmod: illegal option -- ${ch}`] };
          }
        }
      } else {
        rest.push(arg);
      }
    }

    if (rest.length < 2) {
      return {
        exitCode: 1,
        stdout: [],
        stderr: ['usage: chmod [-Rv] mode file ...'],
        hint: 'Példa: chmod +x parancsok.sh vagy chmod 700 most',
      };
    }

    const modeStr = rest[0];
    const targets = rest.slice(1);
    const stdout = [];
    const stderr = [];
    let exitCode = 0;

    function applyRecursive(node, pathLabel) {
      const parsed = parseMode(modeStr, node.mode);
      if (parsed.error) {
        exitCode = 1;
        stderr.push(`chmod: Invalid file mode: ${modeStr}`);
        return false;
      }
      const oldOct = modeToOctal(node.mode);
      node.mode = parsed.mode;
      if (flagV) {
        stdout.push(`${pathLabel}: ${oldOct} -> ${modeToOctal(node.mode)}`);
      }
      if (flagR && node.type === 'dir') {
        for (const childName of Object.keys(node.children)) {
          if (!applyRecursive(node.children[childName], `${pathLabel}/${childName}`)) return false;
        }
      }
      return true;
    }

    for (const raw of targets) {
      const abs = normalizePath(raw, state.cwd, state.home);
      const node = getNode(state, abs);
      if (!node) {
        exitCode = 1;
        stderr.push(`chmod: ${raw}: No such file or directory`);
        continue;
      }
      applyRecursive(node, raw);
    }

    return {
      exitCode,
      stdout,
      stderr,
      summaryMsg: exitCode === 0 ? `Jogosultság (${modeStr}) beállítva: ${targets.join(', ')}` : null,
    };
  }

  function execLn(state, args) {
    let flagS = false;
    let flagF = false;
    let flagV = false;
    const operands = [];

    for (const arg of args) {
      if (arg.startsWith('-') && arg.length > 1) {
        for (const ch of arg.slice(1)) {
          if (ch === 's') flagS = true;
          else if (ch === 'f') flagF = true;
          else if (ch === 'v') flagV = true;
          else if (ch === 'n') {
            // támogatott
          } else {
            return { exitCode: 1, stdout: [], stderr: [`ln: illegal option -- ${ch}`] };
          }
        }
      } else {
        operands.push(arg);
      }
    }

    if (operands.length < 2) {
      return {
        exitCode: 1,
        stdout: [],
        stderr: ['usage: ln [-sfv] source_file [target_file]'],
        hint: 'Példa: ln -sv most link_most',
      };
    }

    const [targetRaw, linkRaw] = operands;
    const linkAbs = normalizePath(linkRaw, state.cwd, state.home);
    const parent = getNode(state, getParentPath(linkAbs));
    const linkName = getBaseName(linkAbs);

    if (!parent || parent.type !== 'dir') {
      return { exitCode: 1, stdout: [], stderr: [`ln: ${linkRaw}: No such file or directory`] };
    }

    if (parent.children[linkName]) {
      if (!flagF) {
        return {
          exitCode: 1,
          stdout: [],
          stderr: [`ln: ${linkRaw}: File exists`],
          hint: 'A link neve már foglalt — használd a -f kapcsolót a felülíráshoz.',
          quickFix: { label: 'Javítás: -f hozzáadása', addFlag: '-f' },
        };
      }
      delete parent.children[linkName];
    }

    if (flagS) {
      parent.children[linkName] = createSymlinkNode(linkName, targetRaw);
    } else {
      const srcNode = getNode(state, normalizePath(targetRaw, state.cwd, state.home));
      if (!srcNode) {
        return { exitCode: 1, stdout: [], stderr: [`ln: ${targetRaw}: No such file or directory`] };
      }
      if (srcNode.type === 'dir') {
        return {
          exitCode: 1,
          stdout: [],
          stderr: [`ln: ${targetRaw}: Is a directory`],
          hint: 'Mappára csak szimbolikus linket (-s) lehet létrehozni!',
          quickFix: { label: 'Javítás: -s hozzáadása', addFlag: '-s' },
        };
      }
      parent.children[linkName] = JSON.parse(JSON.stringify(srcNode));
      parent.children[linkName].name = linkName;
    }

    return {
      exitCode: 0,
      stdout: flagV ? [`${linkRaw} -> ${targetRaw}`] : [],
      stderr: [],
      summaryMsg: `${flagS ? 'Szimbolikus' : 'Kemény'} link létrehozva: ${linkRaw} → ${targetRaw}`,
    };
  }

  function execPwd(state) {
    return {
      exitCode: 0,
      stdout: [state.cwd],
      stderr: [],
      summaryMsg: `Aktuális munkakönyvtár: ${state.cwd}`,
    };
  }

  /* -------------------------------------------------------------
   * macOS BSD find szimuláció
   * ----------------------------------------------------------- */

  function globToRegExp(pattern, caseInsensitive) {
    let re = '^';
    for (let i = 0; i < pattern.length; i++) {
      const ch = pattern[i];
      if (ch === '*') {
        re += '.*';
      } else if (ch === '?') {
        re += '.';
      } else if (ch === '[') {
        const close = pattern.indexOf(']', i + 1);
        if (close > i + 1) {
          let cls = pattern.slice(i + 1, close);
          if (cls.startsWith('!')) cls = '^' + cls.slice(1);
          re += '[' + cls + ']';
          i = close;
        } else {
          re += '\\[';
        }
      } else if (/[.+^${}()|\\]/.test(ch)) {
        re += '\\' + ch;
      } else {
        re += ch;
      }
    }
    re += '$';
    return new RegExp(re, caseInsensitive ? 'i' : '');
  }

  function matchSize(sizeBytes, spec) {
    const m = String(spec).match(/^([+-]?)(\d+)([ckMb]?)$/);
    if (!m) return { error: `find: -size: ${spec}: illegal value` };
    const cmp = m[1];
    const num = parseInt(m[2], 10);
    const unit = m[3] || 'b';

    let fileUnits;
    if (unit === 'c') {
      fileUnits = sizeBytes;
    } else if (unit === 'k') {
      fileUnits = Math.ceil(sizeBytes / 1024);
    } else if (unit === 'M') {
      fileUnits = Math.ceil(sizeBytes / (1024 * 1024));
    } else {
      // 512-byte blocks
      fileUnits = Math.ceil(sizeBytes / 512);
    }

    if (cmp === '+') return { match: fileUnits > num };
    if (cmp === '-') return { match: fileUnits < num };
    return { match: fileUnits === num };
  }

  function matchPerm(nodeMode, spec) {
    let mode = spec;
    let kind = 'exact';
    if (mode.startsWith('/')) {
      kind = 'any';
      mode = mode.slice(1);
    } else if (mode.startsWith('-')) {
      kind = 'all';
      mode = mode.slice(1);
    }
    if (!/^[0-7]{3,4}$/.test(mode)) {
      return { error: `find: -perm: ${spec}: invalid mode` };
    }
    const want = parseInt(mode, 8) & 0o777;
    const have = nodeMode & 0o777;
    if (kind === 'exact') return { match: have === want };
    if (kind === 'all') return { match: (have & want) === want };
    return { match: want === 0 ? true : (have & want) !== 0 };
  }

  function execFind(state, args) {
    if (args.length === 0) {
      return {
        exitCode: 1,
        stdout: [],
        stderr: ['usage: find [-H | -L | -P] [-EXdsx] [-f path] path ... [expression]'],
        hint: 'macOS-en a BSD find mindig kér egy indulási útvonalat (pl. "." az aktuális mappához)!',
        quickFix: { label: 'Javítás: "." útvonal hozzáadása', insertAfterCmd: '.' },
      };
    }

    // 1. Pre-path BSD opciók (-H, -L, -P, -E, -X, -d, -s, -x, -f path)
    let optSort = false;
    let optDepth = false;
    const startPaths = [];
    let idx = 0;

    const KNOWN_PRIMARIES = new Set([
      '-name', '-iname', '-path', '-ipath', '-type', '-maxdepth', '-mindepth',
      '-empty', '-perm', '-size', '-not', '-o', '-or', '-a', '-and',
      '-print', '-print0', '-delete', '-exec', '-depth',
    ]);

    while (idx < args.length) {
      const a = args[idx];
      if (a === '--') {
        idx++;
        break;
      }
      if (a === '-f') {
        if (idx + 1 >= args.length) {
          return {
            exitCode: 1,
            stdout: [],
            stderr: ['find: option requires an argument -- f'],
            hint: 'A -f kapcsoló után adj meg egy útvonalat.',
          };
        }
        startPaths.push(args[idx + 1]);
        idx += 2;
        continue;
      }
      // Ha rögtön egy szűrővel (pl. -name, -type) indul útvonal nélkül -> klasszikus macOS BSD hiba!
      if (KNOWN_PRIMARIES.has(a) || a === '!' || a === '(') {
        if (startPaths.length === 0) {
          const badChar = a.startsWith('-') && a.length > 1 ? a[1] : a;
          return {
            exitCode: 1,
            stdout: [],
            stderr: [`find: illegal option -- ${badChar}`, 'usage: find [-H | -L | -P] [-EXdsx] [-f path] path ... [expression]'],
            hint: `macOS-en (BSD find) a szűrők (${a}) ELŐTT kötelező megadni az indulási mappát (pl. "." az aktuális indítási mappához)!`,
            quickFix: { label: 'Javítás: "." útvonal hozzáadása', insertAfterCmd: '.' },
          };
        }
        break;
      }
      if (a.startsWith('-') && a.length > 1) {
        const chars = a.slice(1);
        let allValidPre = true;
        for (const ch of chars) {
          if (!'HLPEXdsx'.includes(ch)) {
            allValidPre = false;
            break;
          }
        }
        if (allValidPre) {
          for (const ch of chars) {
            if (ch === 's') optSort = true;
            if (ch === 'd') optDepth = true;
          }
          idx++;
          continue;
        }
        return {
          exitCode: 1,
          stdout: [],
          stderr: [`find: illegal option -- ${chars[0]}`],
          hint: `Ismeretlen opció vagy hiányzó indulási útvonal (pl. find . ${a}).`,
          quickFix: startPaths.length === 0 ? { label: 'Javítás: "." útvonal hozzáadása', insertAfterCmd: '.' } : null,
        };
      }
      break;
    }

    // 2. Indulási útvonalak gyűjtése az első kifejezésig
    while (idx < args.length) {
      const a = args[idx];
      if (a.startsWith('-') || a === '!' || a === '(') break;
      startPaths.push(a);
      idx++;
    }

    if (startPaths.length === 0) {
      return {
        exitCode: 1,
        stdout: [],
        stderr: ['usage: find [-H | -L | -P] [-EXdsx] [-f path] path ... [expression]'],
        hint: 'Adj meg egy indulási útvonalat, pl. find . -type d',
        quickFix: { label: 'Javítás: "." útvonal hozzáadása', insertAfterCmd: '.' },
      };
    }

    // 3. Kifejezések (primaries) feldolgozása
    let maxDepth = Infinity;
    let minDepth = 0;
    let hasExplicitAction = false;
    let usePrint0 = false;
    let hasDelete = false;
    const exprTokens = [];

    while (idx < args.length) {
      const tok = args[idx++];
      if (tok === '-maxdepth' || tok === '-mindepth') {
        if (idx >= args.length || !/^\d+$/.test(args[idx])) {
          return {
            exitCode: 1,
            stdout: [],
            stderr: [`find: ${tok}: ${args[idx] || 'missing argument'}: illegal value`],
            hint: `A ${tok} után adj meg egy számot (pl. ${tok} 2).`,
          };
        }
        const n = parseInt(args[idx++], 10);
        if (tok === '-maxdepth') maxDepth = Math.min(maxDepth, n);
        else minDepth = Math.max(minDepth, n);
      } else if (tok === '-depth') {
        optDepth = true;
      } else if (tok === '-name' || tok === '-iname' || tok === '-path' || tok === '-ipath') {
        if (idx >= args.length) {
          return {
            exitCode: 1,
            stdout: [],
            stderr: [`find: ${tok}: requires additional arguments`],
            hint: `A ${tok} után adj meg egy mintát idézőjelben, pl. ${tok} "*.txt"`,
          };
        }
        const pattern = args[idx++];
        exprTokens.push({
          kind: 'test',
          op: tok,
          regex: globToRegExp(pattern, tok === '-iname' || tok === '-ipath'),
          pattern,
        });
      } else if (tok === '-type') {
        if (idx >= args.length) {
          return {
            exitCode: 1,
            stdout: [],
            stderr: ['find: -type: requires additional arguments'],
            hint: 'A -type után add meg: f (fájl), d (mappa) vagy l (link).',
          };
        }
        const tVal = args[idx++];
        if (!['f', 'd', 'l'].includes(tVal)) {
          return {
            exitCode: 1,
            stdout: [],
            stderr: [`find: -type: ${tVal}: unknown type`],
            hint: 'Támogatott -type értékek: f (fájl), d (mappa), l (szimbolikus link).',
          };
        }
        exprTokens.push({ kind: 'test', op: '-type', value: tVal });
      } else if (tok === '-empty') {
        exprTokens.push({ kind: 'test', op: '-empty' });
      } else if (tok === '-perm') {
        if (idx >= args.length) {
          return {
            exitCode: 1,
            stdout: [],
            stderr: ['find: -perm: requires additional arguments'],
            hint: 'Példa: -perm 755 vagy -perm /111',
          };
        }
        const permSpec = args[idx++];
        const check = matchPerm(0o755, permSpec);
        if (check.error) {
          return { exitCode: 1, stdout: [], stderr: [check.error], hint: 'Adj meg érvényes oktális jogosultságot, pl. 755, 644, /111.' };
        }
        exprTokens.push({ kind: 'test', op: '-perm', value: permSpec });
      } else if (tok === '-size') {
        if (idx >= args.length) {
          return {
            exitCode: 1,
            stdout: [],
            stderr: ['find: -size: requires additional arguments'],
            hint: 'Példa: -size +0c, -size 0c, -size +1k',
          };
        }
        const sizeSpec = args[idx++];
        const check = matchSize(0, sizeSpec);
        if (check.error) {
          return { exitCode: 1, stdout: [], stderr: [check.error], hint: 'Példa: -size +0c, -size 0c, -size +1k, -size -1M' };
        }
        exprTokens.push({ kind: 'test', op: '-size', value: sizeSpec });
      } else if (tok === '-not' || tok === '!') {
        exprTokens.push({ kind: 'not' });
      } else if (tok === '-o' || tok === '-or') {
        exprTokens.push({ kind: 'or' });
      } else if (tok === '-a' || tok === '-and') {
        exprTokens.push({ kind: 'and' });
      } else if (tok === '(' || tok === ')') {
        exprTokens.push({ kind: tok === '(' ? 'lparen' : 'rparen' });
      } else if (tok === '-print') {
        hasExplicitAction = true;
        exprTokens.push({ kind: 'action', op: '-print' });
      } else if (tok === '-print0') {
        hasExplicitAction = true;
        usePrint0 = true;
        exprTokens.push({ kind: 'action', op: '-print0' });
      } else if (tok === '-delete') {
        hasExplicitAction = true;
        hasDelete = true;
        optDepth = true; // BSD find: -delete implies -depth
        exprTokens.push({ kind: 'action', op: '-delete' });
      } else if (tok === '-exec') {
        hasExplicitAction = true;
        const execCmd = [];
        let terminated = false;
        while (idx < args.length) {
          const et = args[idx++];
          if (et === ';' || et === '+') {
            terminated = true;
            break;
          }
          execCmd.push(et);
        }
        if (!terminated || execCmd.length === 0) {
          return {
            exitCode: 1,
            stdout: [],
            stderr: ['find: -exec: no terminating ";" or "+"'],
            hint: 'Az -exec végét le kell zárni \\; vagy + jellel, pl.: find . -type f -exec chmod 644 {} \\;',
          };
        }
        exprTokens.push({ kind: 'action', op: '-exec', cmdParts: execCmd });
      } else {
        return {
          exitCode: 1,
          stdout: [],
          stderr: [`find: ${tok}: unknown primary or operator`],
          hint: `Ismeretlen find kifejezés: "${tok}". Használható pl.: -name, -iname, -type, -maxdepth, -mindepth, -empty, -perm, -size, -not, -delete, -exec.`,
        };
      }
    }

    // Rekurzív kifejezés-kiértékelő (precedencia: () > NOT > AND > OR)
    const stdout = [];
    const stderr = [];
    let exitCode = 0;
    const matchedPaths = [];
    const deletedPaths = [];
    let execCount = 0;

    function runItemAction(action, item) {
      if (action.op === '-print') {
        stdout.push(item.displayPath);
        return true;
      }
      if (action.op === '-print0') {
        stdout.push(item.displayPath + '\\0');
        return true;
      }
      if (action.op === '-delete') {
        const curNode = getNode(state, item.absPath);
        if (!curNode) return true;
        if (curNode.system || item.absPath === state.cwd || item.absPath === state.startDir) {
          // A kiinduló védett mappát nem törli
          return true;
        }
        if (curNode.type === 'dir' && Object.keys(curNode.children).length > 0) {
          exitCode = 1;
          stderr.push(`find: -delete: ${item.displayPath}: Directory not empty`);
          return false;
        }
        const parent = getNode(state, getParentPath(item.absPath));
        if (parent && parent.type === 'dir') {
          delete parent.children[getBaseName(item.absPath)];
          deletedPaths.push(item.absPath);
        }
        return true;
      }
      if (action.op === '-exec') {
        const replaced = action.cmdParts.map((part) => {
          const sub = part.replace(/\{\}/g, item.displayPath);
          return /\s/.test(sub) ? `"${sub}"` : sub;
        });
        const subRes = executeCommand(state, replaced.join(' '));
        execCount++;
        stdout.push(...subRes.stdout);
        stderr.push(...subRes.stderr);
        if (subRes.exitCode !== 0) exitCode = 1;
        return subRes.exitCode === 0;
      }
      return true;
    }

    function evalTest(tok, item) {
      const { node, displayPath } = item;
      switch (tok.op) {
        case '-name':
        case '-iname': {
          const base = item.depth === 0 && displayPath === '.' ? '.' : node.name;
          return tok.regex.test(base);
        }
        case '-path':
        case '-ipath':
          return tok.regex.test(displayPath);
        case '-type':
          if (tok.value === 'f') return node.type === 'file';
          if (tok.value === 'd') return node.type === 'dir';
          if (tok.value === 'l') return node.type === 'symlink';
          return false;
        case '-empty':
          if (node.type === 'dir') return Object.keys(node.children).length === 0;
          if (node.type === 'file') return (node.content || '').length === 0;
          return false;
        case '-perm':
          return matchPerm(node.mode, tok.value).match;
        case '-size': {
          const sz = node.type === 'file' ? (node.content || '').length : 64;
          return matchSize(sz, tok.value).match;
        }
        default:
          return true;
      }
    }

    function evaluateExpression(item) {
      if (exprTokens.length === 0) return true;
      let pos = 0;

      function parseOr() {
        let left = parseAnd();
        while (pos < exprTokens.length && exprTokens[pos].kind === 'or') {
          pos++;
          if (left) {
            // rövidzár: átugorjuk a jobb oldalt
            parseAnd(true);
          } else {
            left = parseAnd(false);
          }
        }
        return left;
      }

      function parseAnd(skip = false) {
        let left = parseUnary(skip);
        while (pos < exprTokens.length) {
          const k = exprTokens[pos].kind;
          if (k === 'or' || k === 'rparen') break;
          if (k === 'and') pos++;
          const shouldSkipRight = skip || !left;
          const right = parseUnary(shouldSkipRight);
          left = left && right;
        }
        return left;
      }

      function parseUnary(skip = false) {
        if (pos < exprTokens.length && exprTokens[pos].kind === 'not') {
          pos++;
          return !parseUnary(skip);
        }
        if (pos < exprTokens.length && exprTokens[pos].kind === 'lparen') {
          pos++;
          const val = parseOrInSkip(skip);
          if (pos < exprTokens.length && exprTokens[pos].kind === 'rparen') pos++;
          return val;
        }
        if (pos >= exprTokens.length) return true;
        const tok = exprTokens[pos++];
        if (skip) return false;
        if (tok.kind === 'test') return evalTest(tok, item);
        if (tok.kind === 'action') return runItemAction(tok, item);
        return true;
      }

      function parseOrInSkip(skip) {
        let left = parseAnd(skip);
        while (pos < exprTokens.length && exprTokens[pos].kind === 'or') {
          pos++;
          const right = parseAnd(skip || left);
          left = left || right;
        }
        return left;
      }

      return parseOr();
    }

    // 4. Fa bejárása az indulási útvonalaktól
    const visited = [];

    function walk(absPath, displayPath, depth) {
      const node = getNode(state, absPath);
      if (!node) return;

      const entry = { absPath, displayPath, depth, node };

      if (!optDepth) {
        visited.push(entry);
      }

      if (node.type === 'dir' && depth < maxDepth) {
        let childNames = Object.keys(node.children);
        if (optSort) {
          childNames = childNames.sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
        } else {
          childNames = childNames.sort();
        }
        for (const name of childNames) {
          const childAbs = absPath === '/' ? '/' + name : absPath + '/' + name;
          const childDisp = displayPath.endsWith('/')
            ? displayPath + name
            : displayPath + '/' + name;
          walk(childAbs, childDisp, depth + 1);
        }
      }

      if (optDepth) {
        visited.push(entry);
      }
    }

    for (const rawStart of startPaths) {
      const absStart = normalizePath(rawStart, state.cwd, state.home);
      const startNode = getNode(state, absStart);
      if (!startNode) {
        exitCode = 1;
        stderr.push(`find: ${rawStart}: No such file or directory`);
        continue;
      }
      const cleanStart = rawStart.length > 1 ? rawStart.replace(/\/+$/, '') : rawStart;
      walk(absStart, cleanStart, 0);
    }

    for (const item of visited) {
      if (item.depth < minDepth || item.depth > maxDepth) continue;
      // Ellenőrizzük, hogy a node még létezik-e (ha korábbi művelet nem törölte)
      const liveNode = getNode(state, item.absPath);
      if (!liveNode) continue;
      item.node = liveNode;

      const matched = evaluateExpression(item);
      if (matched) {
        matchedPaths.push(item.absPath);
        if (!hasExplicitAction) {
          stdout.push(item.displayPath);
        }
      }
    }

    if (usePrint0 && stdout.length > 0) {
      const joined = stdout.join(' ');
      stdout.length = 0;
      stdout.push(joined);
    }

    let summaryMsg = null;
    if (exitCode === 0) {
      if (hasDelete) {
        summaryMsg =
          deletedPaths.length > 0
            ? `${deletedPaths.length} találat törölve (-delete) a(z) ${startPaths.join(', ')} útvonalon.`
            : `Nincs törölhető találat a(z) ${startPaths.join(', ')} útvonalon.`;
      } else if (execCount > 0) {
        summaryMsg = `${matchedPaths.length} találat, -exec végrehajtva ${execCount} elemen.`;
      } else {
        summaryMsg =
          matchedPaths.length > 0
            ? `${matchedPaths.length} találat a(z) ${startPaths.join(', ')} útvonalon (lila "Találat" jelöléssel a fájlfában).`
            : `0 találat a(z) ${startPaths.join(', ')} útvonalon.`;
      }
    }

    return {
      exitCode,
      stdout,
      stderr,
      matchedPaths,
      summaryMsg,
    };
  }

  /* -------------------------------------------------------------
   * printf & cat (többsoros listafájlok kezeléséhez)
   * ----------------------------------------------------------- */

  function unescapePrintf(str) {
    let out = '';
    for (let i = 0; i < str.length; i++) {
      if (str[i] === '\\' && i + 1 < str.length) {
        const next = str[++i];
        if (next === 'n') out += '\n';
        else if (next === 't') out += '\t';
        else if (next === 'r') out += '\r';
        else if (next === '\\') out += '\\';
        else out += '\\' + next;
      } else {
        out += str[i];
      }
    }
    return out;
  }

  function execPrintf(state, args, redirect) {
    if (args.length === 0) {
      return {
        exitCode: 1,
        stdout: [],
        stderr: ['usage: printf format [arguments]'],
        hint: 'Példa: printf "kepek\\ndokumentumok\\nUj projekt\\n" > lista.txt',
      };
    }

    let fmt = args[0];
    let argIdx = 1;
    fmt = fmt.replace(/%s/g, () => (argIdx < args.length ? args[argIdx++] : ''));
    const rendered = unescapePrintf(fmt);

    if (redirect) {
      const abs = normalizePath(redirect.target, state.cwd, state.home);
      const parent = getNode(state, getParentPath(abs));
      const name = getBaseName(abs);
      if (!parent || parent.type !== 'dir') {
        return {
          exitCode: 1,
          stdout: [],
          stderr: [`zsh: no such file or directory: ${redirect.target}`],
          hint: 'A célfájl mappája még nem létezik!',
        };
      }
      const existing = parent.children[name];
      if (existing && existing.type === 'dir') {
        return { exitCode: 1, stdout: [], stderr: [`zsh: is a directory: ${redirect.target}`] };
      }
      if (existing && redirect.mode === '>>') {
        existing.content += rendered;
      } else {
        parent.children[name] = createFileNode(name, rendered, 0o644);
      }
      const lineCount = rendered.split('\n').filter((l, i, arr) => !(i === arr.length - 1 && l === '')).length;
      return {
        exitCode: 0,
        stdout: [],
        stderr: [],
        summaryMsg: `${lineCount} sor ${redirect.mode === '>>' ? 'hozzáfűzve' : 'írva'} a(z) ${formatDisplayPath(
          abs,
          state.startDir,
          state.home
        )} fájlba.`,
      };
    }

    const lines = rendered.endsWith('\n') ? rendered.slice(0, -1).split('\n') : rendered.split('\n');
    return {
      exitCode: 0,
      stdout: lines,
      stderr: [],
      summaryMsg: `Kiír ${lines.length} sort a terminálra.`,
    };
  }

  function execCat(state, args) {
    let flagN = false;
    let flagB = false;
    const operands = [];

    for (const arg of args) {
      if (arg.startsWith('-') && arg.length > 1) {
        for (const ch of arg.slice(1)) {
          if (ch === 'n') flagN = true;
          else if (ch === 'b') flagB = true;
          else {
            return { exitCode: 1, stdout: [], stderr: [`cat: illegal option -- ${ch}`] };
          }
        }
      } else {
        operands.push(arg);
      }
    }

    if (operands.length === 0) {
      return {
        exitCode: 1,
        stdout: [],
        stderr: ['usage: cat [-nb] file ...'],
        hint: 'Adj meg legalább egy megtekintendő fájlt, pl. cat lista.txt',
      };
    }

    const stdout = [];
    const stderr = [];
    let exitCode = 0;
    let lineNo = 1;

    for (const raw of operands) {
      const abs = normalizePath(raw, state.cwd, state.home);
      const node = getNode(state, abs);
      if (!node) {
        exitCode = 1;
        stderr.push(`cat: ${raw}: No such file or directory`);
        continue;
      }
      if (node.type === 'dir') {
        exitCode = 1;
        stderr.push(`cat: ${raw}: Is a directory`);
        continue;
      }
      const content = node.content || '';
      const lines = content === '' ? [] : content.endsWith('\n') ? content.slice(0, -1).split('\n') : content.split('\n');
      for (const line of lines) {
        if (flagB) {
          if (line.length > 0) {
            stdout.push(`${String(lineNo++).padStart(6)}  ${line}`);
          } else {
            stdout.push('');
          }
        } else if (flagN) {
          stdout.push(`${String(lineNo++).padStart(6)}  ${line}`);
        } else {
          stdout.push(line);
        }
      }
    }

    return {
      exitCode,
      stdout,
      stderr,
      summaryMsg: exitCode === 0 ? `Fájl tartalma megjelenítve (${stdout.length} sor).` : null,
    };
  }

  /* -------------------------------------------------------------
   * Shell ciklusok: for & while read (külső lista feldolgozása)
   * ----------------------------------------------------------- */

  function splitShellStatements(bodyStr) {
    const stmts = [];
    let curr = '';
    let inSingle = false;
    let inDouble = false;

    for (let i = 0; i < bodyStr.length; i++) {
      const ch = bodyStr[i];
      if (inSingle) {
        if (ch === "'") inSingle = false;
        curr += ch;
        continue;
      }
      if (inDouble) {
        if (ch === '\\' && i + 1 < bodyStr.length) {
          curr += ch + bodyStr[++i];
          continue;
        }
        if (ch === '"') inDouble = false;
        curr += ch;
        continue;
      }
      if (ch === '\\' && i + 1 < bodyStr.length) {
        curr += ch + bodyStr[++i];
        continue;
      }
      if (ch === "'") {
        inSingle = true;
        curr += ch;
        continue;
      }
      if (ch === '"') {
        inDouble = true;
        curr += ch;
        continue;
      }
      if (ch === ';') {
        if (curr.trim()) stmts.push(curr.trim());
        curr = '';
        continue;
      }
      curr += ch;
    }
    if (curr.trim()) stmts.push(curr.trim());
    return stmts;
  }

  function substituteVars(cmdStr, vars) {
    let out = '';
    let inSingle = false;

    for (let i = 0; i < cmdStr.length; i++) {
      const ch = cmdStr[i];
      if (ch === "'" && !inSingle) {
        inSingle = true;
        out += ch;
        continue;
      }
      if (ch === "'" && inSingle) {
        inSingle = false;
        out += ch;
        continue;
      }
      if (inSingle) {
        out += ch;
        continue;
      }
      if (ch === '\\' && i + 1 < cmdStr.length && cmdStr[i + 1] === '$') {
        out += '$';
        i++;
        continue;
      }
      if (ch === '$') {
        // ${var...} forma
        if (cmdStr[i + 1] === '{') {
          const close = cmdStr.indexOf('}', i + 2);
          if (close !== -1) {
            const expr = cmdStr.slice(i + 2, close);
            // ${var%.*} -> kiterjesztés levágása
            const pctMatch = expr.match(/^([A-Za-z_]\w*)%(.+)$/);
            if (pctMatch && Object.prototype.hasOwnProperty.call(vars, pctMatch[1])) {
              const val = vars[pctMatch[1]];
              const suffixPat = pctMatch[2];
              if (suffixPat === '.*') {
                const dot = val.lastIndexOf('.');
                out += dot > 0 ? val.slice(0, dot) : val;
              } else {
                const re = new RegExp(globToRegExp(suffixPat, false).source.slice(1));
                out += val.replace(re, '');
              }
              i = close;
              continue;
            }
            // ${var##*/} -> fájlnév (basename)
            const baseMatch = expr.match(/^([A-Za-z_]\w*)##\*\/$/);
            if (baseMatch && Object.prototype.hasOwnProperty.call(vars, baseMatch[1])) {
              const val = vars[baseMatch[1]];
              const slash = val.lastIndexOf('/');
              out += slash >= 0 ? val.slice(slash + 1) : val;
              i = close;
              continue;
            }
            if (Object.prototype.hasOwnProperty.call(vars, expr)) {
              out += vars[expr];
              i = close;
              continue;
            }
          }
        }
        // $var forma
        const varMatch = cmdStr.slice(i + 1).match(/^([A-Za-z_]\w*)/);
        if (varMatch && Object.prototype.hasOwnProperty.call(vars, varMatch[1])) {
          out += vars[varMatch[1]];
          i += varMatch[1].length;
          continue;
        }
      }
      out += ch;
    }
    return out;
  }

  function expandGlobInDir(state, pattern) {
    if (!/[*?]/.test(pattern)) return [pattern];

    const lastSlash = pattern.lastIndexOf('/');
    const dirPart = lastSlash >= 0 ? pattern.slice(0, lastSlash) : '';
    const filePat = lastSlash >= 0 ? pattern.slice(lastSlash + 1) : pattern;
    const searchDirAbs = dirPart
      ? normalizePath(dirPart, state.cwd, state.home)
      : state.cwd;
    const dirNode = getNode(state, searchDirAbs);
    if (!dirNode || dirNode.type !== 'dir') return [];

    const re = globToRegExp(filePat, false);
    const includeDot = filePat.startsWith('.');
    const matches = Object.keys(dirNode.children)
      .filter((name) => (includeDot || !name.startsWith('.')) && re.test(name))
      .sort()
      .map((name) => (dirPart ? `${dirPart}/${name}` : name));

    return matches;
  }

  function runLoopBody(state, bodyStr, varName, items, loopLabel) {
    const statements = splitShellStatements(bodyStr);
    if (statements.length === 0) {
      return {
        exitCode: 1,
        stdout: [],
        stderr: [`${loopLabel}: üres ciklustörzs (do ... done között nincs parancs)`],
        hint: 'Írj legalább egy parancsot a "do" és "done" közé, pl. mkdir -p "$m"',
      };
    }

    const stdout = [];
    const stderr = [];
    const matchedPaths = [];
    let exitCode = 0;
    let executedOps = 0;

    for (const item of items) {
      const vars = { [varName]: item };
      for (const stmt of statements) {
        // Egyszerű üres/komment sor átugrása: [ -z "$sor" ] && continue
        if (/^(\[|\[\[)\s+-z\s+["']?\$/.test(stmt) && /&&\s*continue$/.test(stmt)) {
          if (item.trim() === '') break;
          continue;
        }
        const resolved = substituteVars(stmt, vars);
        const subRes = executeCommand(state, resolved);
        executedOps++;
        if (subRes.stdout) stdout.push(...subRes.stdout);
        if (subRes.stderr) stderr.push(...subRes.stderr);
        if (subRes.matchedPaths) matchedPaths.push(...subRes.matchedPaths);
        if (subRes.exitCode !== 0) exitCode = subRes.exitCode;
      }
    }

    return { exitCode, stdout, stderr, matchedPaths, executedOps };
  }

  function execForLoop(state, trimmed) {
    const m = trimmed.match(
      /^for\s+([A-Za-z_]\w*)\s+in\s+([\s\S]+?)(?:;\s*|\s+)do\s+([\s\S]+?)(?:;\s*|\s+)done$/
    );
    if (!m) {
      return {
        exitCode: 1,
        stdout: [],
        stderr: ['zsh: parse error in for loop'],
        hint: 'Helyes szintaxis: for m in kepek dokumentumok zene; do mkdir -p "$m"; done',
      };
    }

    const varName = m[1];
    const listStr = m[2].trim();
    const bodyStr = m[3].trim();

    const listTok = tokenizeShell(listStr);
    if (listTok.error) {
      return {
        exitCode: 1,
        stdout: [],
        stderr: [`zsh: parse error: ${listTok.error}`],
        hint: listTok.error,
      };
    }

    const items = [];
    let globMissed = null;

    for (const tok of listTok.tokens) {
      if (tok.quoted) {
        items.push(tok.value);
      } else {
        for (const braceExp of expandBraces(tok.value)) {
          if (/[*?]/.test(braceExp)) {
            const matched = expandGlobInDir(state, braceExp);
            if (matched.length === 0) {
              globMissed = braceExp;
            } else {
              items.push(...matched);
            }
          } else {
            items.push(braceExp);
          }
        }
      }
    }

    if (items.length === 0 && globMissed) {
      return {
        exitCode: 1,
        stdout: [],
        stderr: [`zsh: no matches found: ${globMissed}`],
        hint: `Jelenleg nincs "${globMissed}" mintára illeszkedő fájl az aktuális mappában! Hozz létre előbb egyet (pl. touch a.txt), vagy próbálj listás for ciklust.`,
      };
    }

    const run = runLoopBody(state, bodyStr, varName, items, 'for');
    const previewList = items.slice(0, 5).join(', ') + (items.length > 5 ? ', ...' : '');
    return {
      exitCode: run.exitCode,
      stdout: run.stdout,
      stderr: run.stderr,
      matchedPaths: run.matchedPaths,
      summaryMsg:
        run.exitCode === 0
          ? `for ciklus: ${items.length} elem (${previewList}) feldolgozva (${run.executedOps} művelet).`
          : null,
      hint: run.exitCode !== 0 ? run.stderr[0] : null,
    };
  }

  function execWhileReadLoop(state, trimmed) {
    const m = trimmed.match(
      /^while\s+(?:(IFS=[^\s]*)\s+)?read\s+(?:(-r)\s+)?([A-Za-z_]\w*)(?:\s*\|\|\s*(?:\[\s+-n\s+["']?\$\3["']?\s+\]|\[\[\s+-n\s+["']?\$\3["']?\s+\]\]))?(?:;\s*|\s+)do\s+([\s\S]+?)(?:;\s*|\s+)done(?:\s*<\s*(.+))?$/
    );

    if (!m) {
      return {
        exitCode: 1,
        stdout: [],
        stderr: ['zsh: parse error in while read loop'],
        hint: 'Helyes szintaxis: while IFS= read -r sor || [ -n "$sor" ]; do mkdir -p "$sor"; done < lista.txt',
      };
    }

    const hasIFS = Boolean(m[1]);
    const hasRaw = Boolean(m[2]);
    const varName = m[3];
    const bodyStr = m[4].trim();
    const inputFileRaw = m[5] ? m[5].trim() : null;
    const includeLastWithoutNewline = /\|\|\s*\[/.test(trimmed);

    if (!inputFileRaw) {
      return {
        exitCode: 1,
        stdout: [],
        stderr: ['while read: hiányzik a bemeneti lista fájl (< lista.txt)'],
        hint: 'Add meg a "done" után, melyik fájlból olvasson soronként: ... done < lista.txt',
      };
    }

    const cleanFile = inputFileRaw.replace(/^["']|["']$/g, '');
    const fileAbs = normalizePath(cleanFile, state.cwd, state.home);
    const fileNode = getNode(state, fileAbs);

    if (!fileNode) {
      return {
        exitCode: 1,
        stdout: [],
        stderr: [`zsh: no such file or directory: ${cleanFile}`],
        hint: `A(z) "${cleanFile}" külső lista még nem létezik! Kattints a gombra egy 3 soros mintafájl létrehozásához, és azonnal látod a ciklus hatását.`,
        quickFix: {
          label: `Minta ${cleanFile} létrehozása`,
          prependStep: `printf "kepek\\ndokumentumok\\nUj projekt\\n" > ${cleanFile}`,
        },
      };
    }

    if (fileNode.type === 'dir') {
      return {
        exitCode: 1,
        stdout: [],
        stderr: [`zsh: is a directory: ${cleanFile}`],
        hint: `"${cleanFile}" egy mappa, nem szövegfájl.`,
      };
    }

    const content = fileNode.content || '';
    let lines = [];
    if (content.length > 0) {
      const endsWithNewline = content.endsWith('\n');
      const rawLines = (endsWithNewline ? content.slice(0, -1) : content).split('\n');
      if (!endsWithNewline && !includeLastWithoutNewline && rawLines.length > 0) {
        // Real shell behavior: without || [ -n "$sor" ], the final unterminated line is skipped!
        rawLines.pop();
      }
      lines = rawLines.map((line) => {
        let l = line.replace(/\r$/, '');
        if (!hasIFS) l = l.trim();
        if (!hasRaw) l = l.replace(/\\(.)/g, '$1');
        return l;
      });
    }

    const nonEmptyLines = lines.filter((l) => l.length > 0 && !l.startsWith('#'));
    if (lines.length === 0) {
      return {
        exitCode: 0,
        stdout: [],
        stderr: [],
        summaryMsg: `A(z) "${cleanFile}" üres (0 sor), a while ciklus nem futott le.`,
      };
    }

    const run = runLoopBody(state, bodyStr, varName, nonEmptyLines, 'while');
    const previewList =
      nonEmptyLines.slice(0, 5).join(', ') + (nonEmptyLines.length > 5 ? ', ...' : '');
    const rawWarn = !hasRaw ? ' (Tipp: használd a -r kapcsolót a biztonságos beolvasáshoz!)' : '';
    return {
      exitCode: run.exitCode,
      stdout: run.stdout,
      stderr: run.stderr,
      matchedPaths: run.matchedPaths,
      summaryMsg:
        run.exitCode === 0
          ? `Külső listából (${cleanFile}) ${nonEmptyLines.length} sor feldolgozva: ${previewList}${rawWarn}`
          : null,
      hint: run.exitCode !== 0 ? run.stderr[0] : null,
    };
  }

  /* -------------------------------------------------------------
   * macOS BSD mktemp szimuláció
   * ----------------------------------------------------------- */

  function deterministicRandomSuffix(seedStr, length, attempt) {
    const alphabet = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
    let h = 2166136261 ^ attempt;
    for (let i = 0; i < seedStr.length; i++) {
      h ^= seedStr.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    let out = '';
    for (let i = 0; i < length; i++) {
      h = Math.imul(h ^ (h >>> 15), 2246822507) + 1013904223;
      const idx = (h >>> 0) % alphabet.length;
      out += alphabet[idx];
    }
    return out;
  }

  function execMktemp(state, args) {
    let flagD = false;
    let flagQ = false;
    let flagU = false;
    let optTmpDir = null;
    let optPrefix = null;
    const templates = [];
    let endOfOptions = false;

    for (let i = 0; i < args.length; i++) {
      const arg = args[i];
      if (!endOfOptions && arg === '--') {
        endOfOptions = true;
        continue;
      }
      if (!endOfOptions && arg.startsWith('--') && arg.length > 2) {
        if (arg === '--directory') {
          flagD = true;
        } else if (arg === '--quiet') {
          flagQ = true;
        } else if (arg === '--dry-run') {
          flagU = true;
        } else if (arg === '--tmpdir') {
          optTmpDir = '/tmp';
        } else if (arg.startsWith('--tmpdir=')) {
          optTmpDir = arg.slice('--tmpdir='.length) || '/tmp';
        } else {
          return {
            exitCode: 1,
            stdout: [],
            stderr: flagQ ? [] : [`mktemp: illegal option -- ${arg}`],
            hint: 'Használható macOS mktemp kapcsolók: -d, -p <mappa>, -t <előtag>, -q, -u.',
          };
        }
        continue;
      }
      if (!endOfOptions && arg.startsWith('-') && arg.length > 1) {
        const chars = arg.slice(1);
        for (let j = 0; j < chars.length; j++) {
          const ch = chars[j];
          if (ch === 'd') flagD = true;
          else if (ch === 'q') flagQ = true;
          else if (ch === 'u') flagU = true;
          else if (ch === 'p') {
            if (j + 1 < chars.length) {
              optTmpDir = chars.slice(j + 1);
              j = chars.length;
            } else if (i + 1 < args.length) {
              optTmpDir = args[++i];
            } else {
              return {
                exitCode: 1,
                stdout: [],
                stderr: flagQ ? [] : ['mktemp: option requires an argument -- p'],
                hint: 'A -p után adj meg egy célmappát, pl. mktemp -d -p . munka.XXXXXX',
              };
            }
          } else if (ch === 't') {
            if (j + 1 < chars.length) {
              optPrefix = chars.slice(j + 1);
              j = chars.length;
            } else if (i + 1 < args.length) {
              optPrefix = args[++i];
            } else {
              return {
                exitCode: 1,
                stdout: [],
                stderr: flagQ ? [] : ['mktemp: option requires an argument -- t'],
                hint: 'A -t után adj meg egy előtagot, pl. mktemp -t mentes',
              };
            }
          } else {
            return {
              exitCode: 1,
              stdout: [],
              stderr: flagQ ? [] : [`mktemp: illegal option -- ${ch}`, 'usage: mktemp [-d] [-p tmpdir] [-q] [-t prefix] [-u] template ...'],
              hint: `Ismeretlen kapcsoló: -${ch}. Használható: -d, -p, -t, -q, -u.`,
            };
          }
        }
        continue;
      }
      templates.push(arg);
    }

    // Ha nincs sablon megadva: -t prefix vagy alapértelmezett "tmp" a /tmp (vagy -p tmpdir) alatt
    const effectiveTargets = [];
    const baseDirForPrefix = optTmpDir || '/tmp';

    if (optPrefix !== null) {
      effectiveTargets.push({
        raw: `${baseDirForPrefix.replace(/\/$/, '')}/${optPrefix}.XXXXXXXX`,
        isPrefixGen: true,
      });
    }

    for (const tpl of templates) {
      if (optTmpDir && !tpl.startsWith('/') && !tpl.startsWith('~/') && !tpl.startsWith('./')) {
        effectiveTargets.push({
          raw: `${optTmpDir.replace(/\/$/, '')}/${tpl}`,
          isPrefixGen: false,
        });
      } else if (optTmpDir && tpl.startsWith('./')) {
        effectiveTargets.push({
          raw: `${optTmpDir.replace(/\/$/, '')}/${tpl.slice(2)}`,
          isPrefixGen: false,
        });
      } else {
        effectiveTargets.push({ raw: tpl, isPrefixGen: false });
      }
    }

    if (effectiveTargets.length === 0) {
      effectiveTargets.push({
        raw: `${baseDirForPrefix.replace(/\/$/, '')}/tmp.XXXXXXXX`,
        isPrefixGen: true,
      });
    }

    const stdout = [];
    const stderr = [];
    const createdPaths = [];
    let exitCode = 0;

    for (const target of effectiveTargets) {
      const absTpl = normalizePath(target.raw, state.cwd, state.home);
      const parentAbs = getParentPath(absTpl);
      const baseTpl = getBaseName(absTpl);
      const parentNode = getNode(state, parentAbs);

      if (!parentNode || parentNode.type !== 'dir') {
        exitCode = 1;
        if (!flagQ) {
          stderr.push(`mktemp: mkstemp failed on ${target.raw}: No such file or directory`);
        }
        continue;
      }

      // A sablon végén (vagy közepén) lévő X-sorozat cseréje
      const xMatch = baseTpl.match(/(X+)$/);
      let uniqueName = baseTpl;
      if (xMatch) {
        const xLen = xMatch[1].length;
        const head = baseTpl.slice(0, baseTpl.length - xLen);
        let attempt = 0;
        do {
          const suffix = deterministicRandomSuffix(absTpl, xLen, attempt++);
          uniqueName = head + suffix;
        } while (parentNode.children[uniqueName] && attempt < 50);
      } else if (parentNode.children[uniqueName]) {
        // Ha nem tartalmaz X-et és már létezik, egyedi kiterjesztés nélkül hibát ad
        exitCode = 1;
        if (!flagQ) {
          stderr.push(`mktemp: mkstemp failed on ${target.raw}: File exists`);
        }
        continue;
      }

      const finalAbs = parentAbs === '/' ? '/' + uniqueName : parentAbs + '/' + uniqueName;
      const lastSlash = target.raw.lastIndexOf('/');
      const displayOut =
        lastSlash >= 0 ? target.raw.slice(0, lastSlash + 1) + uniqueName : uniqueName;

      if (!flagU) {
        if (flagD) {
          parentNode.children[uniqueName] = createDirNode(uniqueName, 0o700, false);
        } else {
          parentNode.children[uniqueName] = createFileNode(uniqueName, '', 0o600);
        }
        createdPaths.push(finalAbs);
      }

      stdout.push(displayOut);
    }

    let summaryMsg = null;
    if (exitCode === 0) {
      if (flagU) {
        summaryMsg = `Dry-run (-u): csak nevet generált (nem hozta létre lemezen): ${stdout.join(', ')}`;
      } else if (flagD) {
        summaryMsg = `Ideiglenes privát mappa (0700) létrehozva: ${stdout.join(', ')}`;
      } else {
        summaryMsg = `Ideiglenes privát fájl (0600) létrehozva: ${stdout.join(', ')}`;
      }
    }

    return {
      exitCode,
      stdout,
      stderr,
      createdPaths,
      summaryMsg,
      hint: exitCode !== 0 ? 'A megadott célmappa nem létezik — hozd létre előbb mkdir -p paranccsal, vagy használj /tmp vagy . mappát!' : null,
    };
  }

  /* -------------------------------------------------------------
   * macOS BSD lsof & kill (nyitott portok és folyamatok)
   * ----------------------------------------------------------- */

  function parseLsofISpec(spec) {
    // Támogatott: "", ":3000", ":3000-8080", "TCP", "UDP", "TCP:3000", "4", "6", "4TCP:3000"
    if (!spec) return { any: true };
    const m = spec.match(/^([46])?(TCP|UDP|tcp|udp)?(?::(\d+)(?:-(\d+))?)?$/);
    if (!m) {
      return { error: `Érvénytelen -i szűrő: "${spec}" (példa: :3000, :3000-8080, TCP, UDP, TCP:8080)` };
    }
    return {
      ipVer: m[1] ? 'IPv' + m[1] : null,
      proto: m[2] ? m[2].toUpperCase() : null,
      portMin: m[3] ? parseInt(m[3], 10) : null,
      portMax: m[4] ? parseInt(m[4], 10) : m[3] ? parseInt(m[3], 10) : null,
    };
  }

  function formatLsofNameCol(p, numericPorts, numericHosts) {
    const host = numericHosts ? p.hostIp : p.hostName;
    const portStr = numericPorts ? String(p.port) : p.serviceName;
    if (p.state === 'ESTABLISHED' && p.localPort) {
      return `${host}:${p.localPort}->${host}:${portStr} (${p.state})`;
    }
    return p.state ? `${host}:${portStr} (${p.state})` : `${host}:${portStr}`;
  }

  function execLsof(state, args) {
    let flagP = false;
    let flagN = false;
    let flagT = false;
    let iSpecs = [];
    let stateFilter = null; // { proto: 'TCP', state: 'LISTEN' }
    let cmdFilter = null;
    let pidFilter = null;
    let userFilter = null;

    for (let i = 0; i < args.length; i++) {
      const arg = args[i];
      if (!arg.startsWith('-') || arg === '-') {
        return {
          exitCode: 1,
          stdout: [],
          stderr: [`lsof: status error on ${arg}: No such file or directory`],
          hint: 'Portok megtekintéséhez használd a -i kapcsolót, pl.: lsof -i TCP -s TCP:LISTEN -P -n',
        };
      }

      const chars = arg.slice(1);
      for (let j = 0; j < chars.length; j++) {
        const ch = chars[j];
        if (ch === 'P') {
          flagP = true;
        } else if (ch === 'n') {
          flagN = true;
        } else if (ch === 't') {
          flagT = true;
        } else if (ch === 'a') {
          // AND mód (alapból is szigorúan szűrünk)
        } else if (ch === 'i') {
          let val = '';
          if (j + 1 < chars.length) {
            val = chars.slice(j + 1);
            j = chars.length;
          } else if (i + 1 < args.length && !args[i + 1].startsWith('-')) {
            val = args[++i];
          }
          const parsed = parseLsofISpec(val);
          if (parsed.error) {
            return { exitCode: 1, stdout: [], stderr: [`lsof: ${parsed.error}`], hint: parsed.error };
          }
          iSpecs.push(parsed);
        } else if (ch === 's') {
          let val = '';
          if (j + 1 < chars.length) {
            val = chars.slice(j + 1);
            j = chars.length;
          } else if (i + 1 < args.length) {
            val = args[++i];
          } else {
            return {
              exitCode: 1,
              stdout: [],
              stderr: ['lsof: -s requires an argument (e.g. TCP:LISTEN)'],
              hint: 'Példa: lsof -i TCP -s TCP:LISTEN -P -n',
            };
          }
          const sm = val.match(/^(TCP|UDP):([A-Za-z_]+)$/i);
          if (!sm) {
            return {
              exitCode: 1,
              stdout: [],
              stderr: [`lsof: invalid protocol:state "${val}"`],
              hint: 'Használj TCP:LISTEN vagy TCP:ESTABLISHED értéket!',
            };
          }
          stateFilter = { proto: sm[1].toUpperCase(), state: sm[2].toUpperCase() };
        } else if (ch === 'c') {
          if (j + 1 < chars.length) {
            cmdFilter = chars.slice(j + 1);
            j = chars.length;
          } else if (i + 1 < args.length) {
            cmdFilter = args[++i];
          } else {
            return { exitCode: 1, stdout: [], stderr: ['lsof: -c requires a command prefix'] };
          }
        } else if (ch === 'p') {
          let val = '';
          if (j + 1 < chars.length) {
            val = chars.slice(j + 1);
            j = chars.length;
          } else if (i + 1 < args.length) {
            val = args[++i];
          }
          if (!/^\d+(,\d+)*$/.test(val)) {
            return {
              exitCode: 1,
              stdout: [],
              stderr: [`lsof: illegal process ID: ${val}`],
              hint: 'Adj meg érvényes PID számot, pl. lsof -p 4821 -i -P -n',
            };
          }
          pidFilter = new Set(val.split(',').map((n) => parseInt(n, 10)));
        } else if (ch === 'u') {
          if (j + 1 < chars.length) {
            userFilter = chars.slice(j + 1);
            j = chars.length;
          } else if (i + 1 < args.length) {
            userFilter = args[++i];
          } else {
            return { exitCode: 1, stdout: [], stderr: ['lsof: -u requires a user name'] };
          }
        } else {
          return {
            exitCode: 1,
            stdout: [],
            stderr: [`lsof: illegal option character: ${ch}`],
            hint: 'Gyakori macOS lsof kapcsolók portokhoz: -i, -P, -n, -s TCP:LISTEN, -t, -c, -p, -u.',
          };
        }
      }
    }

    const ports = state.ports || [];
    const matched = ports.filter((p) => {
      if (iSpecs.length > 0) {
        const okAnyI = iSpecs.some((spec) => {
          if (spec.any) return true;
          if (spec.ipVer && p.ipVersion !== spec.ipVer) return false;
          if (spec.proto && p.proto !== spec.proto) return false;
          if (spec.portMin !== null) {
            if (p.port < spec.portMin || p.port > spec.portMax) return false;
          }
          return true;
        });
        if (!okAnyI) return false;
      }
      if (stateFilter) {
        if (p.proto !== stateFilter.proto || p.state !== stateFilter.state) return false;
      }
      if (cmdFilter && !p.command.toLowerCase().startsWith(cmdFilter.toLowerCase())) {
        return false;
      }
      if (pidFilter && !pidFilter.has(p.pid)) {
        return false;
      }
      if (userFilter && p.user !== userFilter) {
        return false;
      }
      return true;
    });

    const stdout = [];
    if (flagT) {
      const uniquePids = [...new Set(matched.map((p) => p.pid))];
      for (const pid of uniquePids) stdout.push(String(pid));
    } else if (matched.length > 0) {
      stdout.push(
        `${'COMMAND'.padEnd(10)} ${'PID'.padStart(5)} ${'USER'.padEnd(14)} ${'FD'.padEnd(4)} ${'TYPE'.padEnd(4)} ${'NODE'.padEnd(4)} NAME`
      );
      for (const p of matched) {
        stdout.push(
          `${p.command.padEnd(10)} ${String(p.pid).padStart(5)} ${p.user.padEnd(14)} ${p.fd.padEnd(
            4
          )} ${p.ipVersion.padEnd(4)} ${p.proto.padEnd(4)} ${formatLsofNameCol(p, flagP, flagN)}`
        );
      }
    }

    const summaryMsg =
      matched.length > 0
        ? flagT
          ? `${matched.length} nyitott port találat → csak a PID-ek kiírva (-t): ${stdout.join(', ')}`
          : `${matched.length} nyitott port / kapcsolat találat (lila kiemeléssel a jobb oldali port-táblázatban).`
        : '0 találat a megadott szűrőkre (egyik futó folyamat sem illeszkedik).';

    return {
      exitCode: matched.length > 0 ? 0 : 1,
      stdout,
      stderr: [],
      summaryMsg,
      hint: matched.length === 0 ? 'Próbáld tágabb szűrővel, pl. lsof -i TCP -s TCP:LISTEN -P -n' : null,
      portView: {
        mode: 'lsof',
        matchedIds: matched.map((p) => p.id),
        numericPorts: flagP,
        numericHosts: flagN,
      },
    };
  }

  function execKill(state, args) {
    let signal = 'SIGTERM';
    const pids = [];

    for (const arg of args) {
      if (arg === '-9' || arg === '-KILL' || arg === '-SIGKILL') {
        signal = 'SIGKILL (-9)';
      } else if (arg === '-15' || arg === '-TERM' || arg === '-SIGTERM') {
        signal = 'SIGTERM (-15)';
      } else if (/^\d+$/.test(arg)) {
        pids.push(parseInt(arg, 10));
      } else {
        return {
          exitCode: 1,
          stdout: [],
          stderr: [`kill: illegal process id: ${arg}`],
          hint: 'Adj meg érvényes PID számot (pl. kill -9 4821) vagy használd: kill -9 $(lsof -ti :3000)',
        };
      }
    }

    if (pids.length === 0) {
      return {
        exitCode: 1,
        stdout: [],
        stderr: ['kill: not enough arguments'],
        hint: 'Nincs leállítható PID (lehet, hogy az adott port már szabad, vagy adj meg PID-et pl. kill -9 4821).',
      };
    }

    const ports = state.ports || [];
    const killedIds = [];
    const killedLabels = [];
    const stderr = [];
    let exitCode = 0;

    for (const pid of pids) {
      const matching = ports.filter((p) => p.pid === pid);
      if (matching.length === 0) {
        exitCode = 1;
        stderr.push(`kill: kill ${pid} failed: no such process`);
      } else {
        for (const p of matching) {
          killedIds.push(p.id);
          killedLabels.push(`${p.command} (PID ${p.pid}, :${p.port})`);
        }
      }
    }

    if (killedIds.length > 0) {
      const killedSet = new Set(killedIds);
      state.ports = ports.filter((p) => !killedSet.has(p.id));
    }

    return {
      exitCode,
      stdout: [],
      stderr,
      summaryMsg:
        killedIds.length > 0
          ? `${signal} elküldve → leállítva és port felszabadítva: ${killedLabels.join(', ')}`
          : null,
      portView: {
        mode: 'kill',
        killedIds,
      },
    };
  }

  /* -------------------------------------------------------------
   * Fő parancs-futtató & VFS diff (élő előnézethez)
   * ----------------------------------------------------------- */

  function executeCommand(state, rawCommand) {
    let trimmed = (rawCommand || '').trim();
    if (!trimmed || trimmed.startsWith('#')) {
      return {
        exitCode: 0,
        stdout: [],
        stderr: [],
        isComment: true,
        commandName: null,
        summaryMsg: trimmed.startsWith('#') ? 'Megjegyzés (komment) sor — a script nem hajtja végre.' : '',
      };
    }

    // Egyszerű parancs-behelyettesítés: $(...) pl. kill -9 $(lsof -ti :3000)
    if (trimmed.includes('$(')) {
      let subErr = null;
      trimmed = trimmed.replace(/\$\(([^()]+)\)/g, (_, innerCmd) => {
        const subClone = cloneState(state);
        const subRes = executeCommand(subClone, innerCmd.trim());
        if (subRes.stderr && subRes.stderr.length > 0) {
          subErr = subRes.stderr[0];
        }
        return (subRes.stdout || []).join(' ');
      });
      if (subErr) {
        return {
          exitCode: 1,
          stdout: [],
          stderr: [subErr],
          hint: 'Hiba a $(...) belső parancsban!',
          commandName: null,
        };
      }
    }

    // Shell ciklusok közvetlen kezelése
    if (/^for\s+/.test(trimmed) || trimmed === 'for') {
      const res = execForLoop(state, trimmed);
      res.commandName = 'for';
      return res;
    }
    if (/^while\s+/.test(trimmed) || trimmed === 'while') {
      const res = execWhileReadLoop(state, trimmed);
      res.commandName = 'while';
      return res;
    }

    const tokResult = tokenizeShell(trimmed);
    if (tokResult.error) {
      return {
        exitCode: 1,
        stdout: [],
        stderr: [`zsh: parse error: ${tokResult.error}`],
        hint: tokResult.error,
        commandName: null,
      };
    }

    const tokens = tokResult.tokens;
    if (tokens.length === 0) {
      return { exitCode: 0, stdout: [], stderr: [], commandName: null };
    }

    // Átirányítás (> / >>) kinyerése
    let redirect = null;
    const expandedArgs = [];
    for (let i = 0; i < tokens.length; i++) {
      const t = tokens[i];
      if (t.operator && (t.value === '>' || t.value === '>>')) {
        const nextTok = tokens[++i];
        if (!nextTok) {
          return {
            exitCode: 1,
            stdout: [],
            stderr: ['zsh: parse error near newline'],
            hint: `A "${t.value}" jel után adj meg egy fájlnevet!`,
          };
        }
        redirect = { mode: t.value, target: nextTok.value };
      } else if (i === 0) {
        expandedArgs.push(t.value);
      } else if (t.quoted) {
        expandedArgs.push(t.value);
      } else {
        for (const exp of expandBraces(t.value)) {
          expandedArgs.push(exp);
        }
      }
    }

    const cmdName = expandedArgs[0];
    const cmdArgs = expandedArgs.slice(1);

    let res;
    switch (cmdName) {
      case 'mkdir':
        res = execMkdir(state, cmdArgs);
        break;
      case 'mktemp':
        res = execMktemp(state, cmdArgs);
        break;
      case 'find':
        res = execFind(state, cmdArgs);
        break;
      case 'lsof':
        res = execLsof(state, cmdArgs);
        break;
      case 'kill':
        res = execKill(state, cmdArgs);
        break;
      case 'cd':
        res = execCd(state, cmdArgs);
        break;
      case 'touch':
        res = execTouch(state, cmdArgs);
        break;
      case 'echo':
        res = execEcho(state, cmdArgs, redirect);
        break;
      case 'printf':
        res = execPrintf(state, cmdArgs, redirect);
        break;
      case 'cat':
        res = execCat(state, cmdArgs);
        break;
      case 'ls':
        res = execLs(state, cmdArgs);
        break;
      case 'cp':
        res = execCp(state, cmdArgs);
        break;
      case 'mv':
        res = execMv(state, cmdArgs);
        break;
      case 'rm':
        res = execRm(state, cmdArgs);
        break;
      case 'rmdir':
        res = execRmdir(state, cmdArgs);
        break;
      case 'chmod':
        res = execChmod(state, cmdArgs);
        break;
      case 'ln':
        res = execLn(state, cmdArgs);
        break;
      case 'pwd':
        res = execPwd(state);
        break;
      default:
        res = {
          exitCode: 127,
          stdout: [],
          stderr: [`zsh: command not found (a szimulátorban): ${cmdName}`],
          hint: `A(z) "${cmdName}" parancs még nincs a szimulátorban, de .sh scriptbe bármikor beírható. Válassz a bal oldali listából!`,
        };
    }

    res.commandName = cmdName;
    return res;
  }

  /**
   * Végigfuttat egy parancslistát tiszta kiindulási állapotból.
   */
  function replaySteps(steps) {
    const state = createInitialState();
    const stepResults = [];
    const createdByScript = new Set();

    for (const cmd of steps) {
      const beforeMap = flattenTree(state.root, '/');
      const result = executeCommand(state, cmd);
      const afterMap = flattenTree(state.root, '/');

      for (const path of Object.keys(afterMap)) {
        if (!beforeMap[path]) {
          createdByScript.add(path);
        }
      }
      for (const path of Object.keys(beforeMap)) {
        if (!afterMap[path]) {
          createdByScript.delete(path);
        }
      }

      stepResults.push({
        command: cmd,
        result,
        cwdAfter: state.cwd,
      });
    }

    return { state, stepResults, createdByScript };
  }

  function flattenTree(node, currentPath, out = {}) {
    out[currentPath] = node;
    if (node.type === 'dir') {
      for (const name of Object.keys(node.children)) {
        const childPath = currentPath === '/' ? '/' + name : currentPath + '/' + name;
        flattenTree(node.children[name], childPath, out);
      }
    }
    return out;
  }

  /**
   * Élő előnézet: klónozza a jelenlegi állapotot, lefuttatja a gépelés alatt álló parancsot,
   * és visszaadja a diff státuszokat minden útvonalra.
   */
  function previewCommand(committedState, rawCommand) {
    const previewState = cloneState(committedState);
    const beforeMap = flattenTree(committedState.root, '/');
    const result = executeCommand(previewState, rawCommand);
    const afterMap = flattenTree(previewState.root, '/');

    const diffMap = {}; // absPath -> 'preview-new' | 'preview-mod' | 'preview-del' | 'preview-exists'

    for (const path of Object.keys(afterMap)) {
      if (!beforeMap[path]) {
        diffMap[path] = 'preview-new';
      } else {
        const b = beforeMap[path];
        const a = afterMap[path];
        if (b.mode !== a.mode || b.content !== a.content || b.target !== a.target) {
          diffMap[path] = 'preview-mod';
        }
      }
    }

    for (const path of Object.keys(beforeMap)) {
      if (!afterMap[path]) {
        diffMap[path] = 'preview-del';
      }
    }

    if (result.touchedExisting) {
      for (const p of result.touchedExisting) {
        if (!diffMap[p]) diffMap[p] = 'preview-exists';
      }
    }

    if (result.matchedPaths) {
      for (const p of result.matchedPaths) {
        if (!diffMap[p]) diffMap[p] = 'preview-match';
      }
    }

    return {
      previewState,
      result,
      diffMap,
      beforeMap,
      afterMap,
    };
  }

  MacSim.Simulator = {
    DEFAULT_HOME,
    DEFAULT_START_DIR,
    createInitialState,
    cloneState,
    normalizePath,
    getNode,
    formatDisplayPath,
    modeToOctal,
    modeToSymbolic,
    parseMode,
    tokenizeShell,
    expandBraces,
    executeCommand,
    replaySteps,
    previewCommand,
    flattenTree,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = MacSim.Simulator;
  }
})(typeof window !== 'undefined' ? window : globalThis);
