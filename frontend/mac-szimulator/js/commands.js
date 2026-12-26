(function (global) {
  'use strict';

  const MacSim = (global.MacSim = global.MacSim || {});

  /**
   * macOS (BSD) parancs-katalógus magyar nyelvű leírásokkal és kapcsolókkal.
   * Minden kapcsoló a macOS `man` oldalai alapján készült (BSD / POSIX viselkedés).
   */
  MacSim.COMMANDS = [
    {
      name: 'mkdir',
      category: 'Mappák',
      origin: 'macOS BSD (3 kapcsoló)',
      shortDesc: 'Új mappa (vagy mappaszerkezet) létrehozása',
      summary:
        'Könyvtárak létrehozása az aktuális (indítási) mappában vagy megadott útvonalon. macOS-en a BSD változat fut, amely pontosan 3 kapcsolót ismer: -p, -v és -m.',
      syntax: 'mkdir [-pv] [-m mód] mappa_neve ...',
      defaultTemplate: 'mkdir -p most',
      flags: [
        {
          flag: '-p',
          title: 'Szülő mappák létrehozása + létezőnél nincs hiba',
          desc: 'Automatikusan létrehozza a hiányzó közbenső mappákat is (pl. a/b/c). Ha a célmappa már létezik, nem ad hibát — ezért .sh scriptekben szinte mindig ajánlott!',
          takesValue: false,
        },
        {
          flag: '-v',
          title: 'Részletes kimenet (verbose)',
          desc: 'Kiírja a terminálba minden egyes létrehozott mappa nevét, ahogy elkészül. (macOS BSD-n működik, de nem POSIX-szabványos.)',
          takesValue: false,
        },
        {
          flag: '-m',
          title: 'Jogosultság beállítása (mode)',
          desc: 'Beállítja a létrehozott (végső) mappa jogosultságait oktális (pl. 755, 700) vagy szimbolikus (pl. u=rwx,go=rx) formában. Alapértelmezés macOS-en: 755 (0777 - umask 022).',
          takesValue: true,
          valueName: 'mód',
          defaultValue: '755',
          presets: ['755', '700', '750', '775', '777', 'u=rwx,go=rx'],
        },
      ],
      examples: [
        'mkdir -p most',
        'mkdir -pv projekt/src/assets',
        'mkdir -m 700 titkos_mappa',
        'mkdir -p web/{css,js,img}',
        'mkdir -pv -m 750 "Új projekt"',
      ],
      macNotes: [
        'macOS-en a BSD mkdir csak 3 kapcsolót ismer (-p, -v, -m). A Linuxos (GNU) hosszú kapcsolók (pl. --parents, --verbose, --mode) macOS-en hibát adnak!',
        'Relatív névnél (pl. mkdir -p most) a mappa mindig ott jön létre, ahol a scriptet elindítod (./most).',
        'A -p és -m együttes használatakor a -m csak a végső mappára hat, a közbenső mappák az alap umask (755) jogot kapják.',
        'Kapcsos zárójellel egyszerre több almappa is kérhető zsh/bash alatt: mkdir -p projekt/{src,docs,tests}.',
      ],
    },
    {
      name: 'mktemp',
      category: 'Fájlok',
      origin: 'macOS BSD (5 kapcsoló)',
      shortDesc: 'Egyedi, biztonságos ideiglenes fájl vagy mappa létrehozása',
      summary:
        'Ütközésmentes, véletlen nevű ideiglenes fájlt (0600 jog) vagy -d kapcsolóval ideiglenes mappát (0700 jog) hoz létre, majd kiírja a pontos útvonalát a terminálra. Scriptekben ideális átmeneti munkafájlokhoz!',
      syntax: 'mktemp [-dqu] [-p mappa] [-t előtag] [sablon.XXXXXX ...]',
      defaultTemplate: 'mktemp -d ./munka.XXXXXX',
      flags: [
        {
          flag: '-d',
          title: 'Ideiglenes mappa létrehozása (fájl helyett)',
          desc: 'Fájl (0600) helyett privát ideiglenes könyvtárat (0700 / rwx------) hoz létre.',
          takesValue: false,
        },
        {
          flag: '-p',
          title: 'Célmappa megadása (pl. . az indítási mappához)',
          desc: 'A megadott mappán belül hozza létre az ideiglenes elemet (pl. -p . vagy -p /tmp).',
          takesValue: true,
          valueName: 'mappa',
          defaultValue: '.',
          presets: ['.', '/tmp', 'most'],
        },
        {
          flag: '-t',
          title: 'Előtag megadása (alapból /tmp alá)',
          desc: 'Előtagból automatikusan generál egyedi nevet (pl. -t mentes -> /tmp/mentes.XXXXXXXX).',
          takesValue: true,
          valueName: 'előtag',
          defaultValue: 'mentes',
          presets: ['mentes', 'script', 'teszt'],
        },
        {
          flag: '-q',
          title: 'Csendes hiba (quiet)',
          desc: 'Hiba esetén nem ír ki hibaüzenetet a stderr-re, csak nem-nulla exit kóddal lép ki.',
          takesValue: false,
        },
        {
          flag: '-u',
          title: 'Csak névgenerálás (dry-run / nem hozza létre)',
          desc: 'Csak kiírja a generált egyedi nevet, de nem hagyja meg a lemezen. (Versenyhelyzet miatt nem ajánlott élesben.)',
          takesValue: false,
        },
      ],
      examples: [
        'mktemp -d ./munka.XXXXXX',
        'mktemp ./ideiglenes.XXXXXX',
        'mktemp -d',
        'mktemp -t mentes',
        'mktemp -d -p . feldolgozas.XXXXXX',
        'mktemp -u ./proba.XXXXXX',
      ],
      macNotes: [
        'Alapból a létrehozott fájl jogosultsága 0600 (csak te olvashatod/írhatod), -d esetén a mappa 0700 — biztonságosabb, mint saját /tmp/teszt nevet kitalálni.',
        'A sablon végén lévő X karaktereket (pl. XXXXXX) véletlen betűkre és számokra cseréli, így garantáltan egyedi nevet kapsz.',
        'Scriptben szinte mindig változóba mentjük, és trap-pel automatikusan kitakarítjuk a végén: TMP=$(mktemp -d) && trap \'rm -rf "$TMP"\' EXIT',
        'Argumentum nélkül (mktemp vagy mktemp -d) a rendszer ideiglenes mappájában (/tmp vagy $TMPDIR) hozza létre.',
      ],
    },
    {
      name: 'find',
      category: 'Keresés',
      origin: 'macOS BSD (útvonal kötelező!)',
      flagStyle: 'primary',
      shortDesc: 'Fájlok és mappák rekurzív keresése szűrőkkel és műveletekkel',
      summary:
        'Végigjárja a megadott mappát és almappáit, kiszűri a feltételeknek megfelelő elemeket (név, típus, mélység, jogosultság, üresség, méret), és opcionálisan műveletet is végrehajt rajtuk (-delete, -exec). A jobb oldali fájlfában lila "Találat" jelöléssel emeli ki az eredményeket!',
      syntax: 'find [-sLdP] útvonal [szűrők: -name, -type, -maxdepth ...] [művelet: -print | -delete | -exec ...]',
      defaultTemplate: 'find . -type d',
      flags: [
        {
          flag: '-type',
          title: 'Elem típusa (fájl / mappa / link)',
          desc: 'f = sima fájl, d = mappa (directory), l = szimbolikus link.',
          takesValue: true,
          valueName: 'f|d|l',
          defaultValue: 'f',
          presets: ['f', 'd', 'l'],
        },
        {
          flag: '-name',
          title: 'Név minta (kis/nagybetű érzékeny)',
          desc: 'Wildcard mintával (* és ?) szűr fájlnévre. macOS zsh-ban mindig tedd idézőjelbe, pl. "*.txt"!',
          takesValue: true,
          valueName: 'minta',
          defaultValue: '*.txt',
          presets: ['*.txt', '*.sh', '*.md', 'most*', '.*'],
          quoteValue: true,
        },
        {
          flag: '-iname',
          title: 'Név minta (kis/nagybetű érzéketlen)',
          desc: 'Ugyanaz mint a -name, de nem tesz különbséget kis- és nagybetű között (pl. README.md és readme.md).',
          takesValue: true,
          valueName: 'minta',
          defaultValue: '*readme*',
          presets: ['*readme*', '*.txt', '*most*'],
          quoteValue: true,
        },
        {
          flag: '-maxdepth',
          title: 'Maximális keresési mélység',
          desc: 'Korlátozza, hány almappa-szintig menjen le (1 = csak közvetlen gyerekek, 2 = 2 szint mélyen).',
          takesValue: true,
          valueName: 'szint',
          defaultValue: '2',
          presets: ['1', '2', '3'],
        },
        {
          flag: '-mindepth',
          title: 'Minimális keresési mélység',
          desc: 'Kihagyja a felsőbb szinteket (pl. -mindepth 1 kihagyja magát a kiinduló "." mappát).',
          takesValue: true,
          valueName: 'szint',
          defaultValue: '1',
          presets: ['1', '2'],
        },
        {
          flag: '-empty',
          title: 'Csak üres fájlok vagy üres mappák',
          desc: 'Megtalálja a 0 bájtos fájlokat és az üres könyvtárakat.',
          takesValue: false,
        },
        {
          flag: '-perm',
          title: 'Jogosultság szerinti szűrés',
          desc: 'Pontos oktális jog (pl. 755), vagy /111 (bármelyik futtatási bit), -700 (legalább tulajdonosi rwx).',
          takesValue: true,
          valueName: 'mód',
          defaultValue: '755',
          presets: ['755', '700', '644', '/111'],
        },
        {
          flag: '-size',
          title: 'Fájlméret szerinti szűrés',
          desc: 'Szűrés méret alapján: +0c (0 bájtnál nagyobb), 0c (0 bájt), +1k (1 KB felett), -1M (1 MB alatt).',
          takesValue: true,
          valueName: 'méret',
          defaultValue: '+0c',
          presets: ['0c', '+0c', '+1k', '-1M'],
        },
        {
          flag: '-not',
          title: 'Következő feltétel tagadása (!)',
          desc: 'Megfordítja az utána álló szűrőt (pl. find . -not -name "*.tmp").',
          takesValue: false,
        },
        {
          flag: '-delete',
          title: 'Találatok törlése (óvatosan!)',
          desc: 'Véglegesen törli a talált fájlokat és üres mappákat! Előnézetben piros áthúzással mutatja, mit törölne.',
          takesValue: false,
        },
        {
          flag: '-print0',
          title: 'Null-karakterrel elválasztott kimenet',
          desc: 'Szóközös fájlnevekhez biztonságos kimenet (xargs -0 parancshoz).',
          takesValue: false,
        },
        {
          flag: '-s',
          title: 'ABC-rendű bejárás (macOS BSD opció)',
          desc: 'Az útvonal ELÉ kerül (find -s . ...): ábécé sorrendben járja be a mappákat.',
          takesValue: false,
          prePath: true,
        },
      ],
      examples: [
        'find . -type d',
        'find . -type f -name "*.txt"',
        'find . -maxdepth 2 -mindepth 1',
        'find . -empty',
        'find . -type f -perm 755',
        'find . -name "*.tmp" -delete',
        'find . -type f -exec chmod 644 {} \\;',
      ],
      macNotes: [
        'FONTOS macOS különbség: BSD find-nál az indulási útvonal KÖTELEZŐ (pl. "." az aktuális mappához)! A "find -name ..." Linuxon működik, macOS-en viszont hibát ad ("illegal option -- n").',
        'macOS zsh-ban a *-ot tartalmazó mintákat mindig tedd idézőjelbe: find . -name "*.txt" — különben a zsh hibát dobhat.',
        'A -delete kapcsolót mindig csak azután add hozzá, hogy nélküle már ellenőrizted a találati listát!',
        'Az -exec segítségével bármilyen parancs futtatható a találatokon: find . -type f -name "*.sh" -exec chmod +x {} \\;',
      ],
    },
    {
      name: 'lsof',
      category: 'Hálózat & Portok',
      origin: 'macOS BSD (Nyitott portok)',
      shortDesc: 'Nyitott hálózati portok és rajtuk futó programok (PID) megtekintése',
      summary:
        'A "list open files" parancs macOS-en a legfontosabb eszköz arra, hogy lásd, melyik program melyik portot foglalja (pl. :3000, :8000, :5432). A jobb oldali panelen élő port-táblázatban kiemeli a találatokat!',
      syntax: 'lsof [-Pn] [-t] [-i [TCP|UDP][:port]] [-s TCP:LISTEN] [-c parancs] [-p PID]',
      defaultTemplate: 'lsof -i TCP -s TCP:LISTEN -P -n',
      flags: [
        {
          flag: '-i',
          title: 'Hálózati port / protokoll szűrő',
          desc: 'Portra (:3000), tartományra (:3000-8080), protokollra (TCP, UDP) vagy kombinációra (TCP:3000) szűr. Érték nélkül minden hálózati portot mutat.',
          takesValue: true,
          valueName: 'port/proto',
          defaultValue: ':3000',
          presets: [':3000', ':8000', ':8080', ':5432', 'TCP', 'UDP', ':3000-8080'],
        },
        {
          flag: '-P',
          title: 'Portok számként (ne szolgáltatásnévként)',
          desc: 'Kiírja pl. a :5432 és :8080 számokat a "postgresql" / "http-alt" nevek helyett — sokkal olvashatóbb!',
          takesValue: false,
        },
        {
          flag: '-n',
          title: 'IP-címek számként (nincs lassú DNS-lekérés)',
          desc: 'Nem próbálja feloldani a hostneveket (127.0.0.1 marad localhost helyett), így azonnal lefut macOS-en.',
          takesValue: false,
        },
        {
          flag: '-s',
          title: 'Kapcsolat állapota (pl. csak figyelő szerverek)',
          desc: 'TCP:LISTEN = csak a porton figyelő szerverek; TCP:ESTABLISHED = aktív böngésző/kliens kapcsolatok.',
          takesValue: true,
          valueName: 'állapot',
          defaultValue: 'TCP:LISTEN',
          presets: ['TCP:LISTEN', 'TCP:ESTABLISHED'],
        },
        {
          flag: '-t',
          title: 'Csak PID számok (terse — scriptekhez!)',
          desc: 'Fejléc nélkül csak a folyamatok PID azonosítóját írja ki, pl. kill -9 $(lsof -ti :3000) parancshoz!',
          takesValue: false,
        },
        {
          flag: '-c',
          title: 'Szűrés programnévre (command)',
          desc: 'Csak a megadott névvel kezdődő folyamatokat mutatja (pl. node, python3, postgres, nginx).',
          takesValue: true,
          valueName: 'program',
          defaultValue: 'node',
          presets: ['node', 'python3', 'postgres', 'nginx', 'mysqld'],
        },
        {
          flag: '-p',
          title: 'Szűrés folyamat azonosítóra (PID)',
          desc: 'Egy konkrét PID által nyitott portokat listázza (pl. 4821).',
          takesValue: true,
          valueName: 'PID',
          defaultValue: '4821',
          presets: ['4821', '5104', '2310', '1902'],
        },
        {
          flag: '-u',
          title: 'Szűrés felhasználónévre',
          desc: 'Csak az adott felhasználó folyamatait mutatja (pl. felhasznalo, root).',
          takesValue: true,
          valueName: 'user',
          defaultValue: 'felhasznalo',
          presets: ['felhasznalo', 'root'],
        },
      ],
      examples: [
        'lsof -i TCP -s TCP:LISTEN -P -n',
        'lsof -i :3000 -P -n',
        'lsof -i :3000-8080 -P -n',
        'lsof -ti :3000',
        'lsof -i UDP -P -n',
        'lsof -c node -i -P -n',
      ],
      macNotes: [
        'macOS-en a legnépszerűbb "minden nyitott szerverport" parancs: lsof -iTCP -sTCP:LISTEN -P -n (a -P és -n miatt gyors és portszámot mutat!).',
        'Más felhasználók (pl. root / _mysql) portjainak látásához valós macOS Terminálban tedd elé: sudo lsof -iTCP -sTCP:LISTEN -P -n',
        'Beragadt dev szerver leállítása egy sorban: kill -9 $(lsof -ti :3000) — ezt is ki tudod próbálni a szimulátorban!',
        'Alternatíva macOS-en: "netstat -anv -p tcp | grep LISTEN" (de az lsof szebb és pontos programnevet ad!).',
      ],
    },
    {
      name: 'kill',
      category: 'Hálózat & Portok',
      origin: 'macOS BSD / Shell',
      shortDesc: 'Futó folyamat (és foglalt port) leállítása PID alapján',
      summary:
        'Jelzést küld egy futó folyamatnak a PID azonosítója alapján, hogy leálljon és felszabadítsa a foglalt portot. Kiválóan kombinálható a "lsof -ti :port" paranccsal!',
      syntax: 'kill [-9 | -15] <PID ...>   vagy   kill -9 $(lsof -ti :3000)',
      defaultTemplate: 'kill -9 $(lsof -ti :3000)',
      flags: [
        {
          flag: '-9',
          title: 'Azonnali, kényszerített leállítás (SIGKILL)',
          desc: 'Nem kérdez, rögtön lelövi a beragadt szervert és felszabadítja a portot.',
          takesValue: false,
        },
        {
          flag: '-15',
          title: 'Szabályos leállítási kérés (SIGTERM — alapért.)',
          desc: 'Megkéri a programot, hogy mentse az állapotát és szépen álljon le.',
          takesValue: false,
        },
      ],
      examples: [
        'kill -9 $(lsof -ti :3000)',
        'kill 4821',
        'kill -9 5104',
      ],
      macNotes: [
        'Mindig ellenőrizd előbb "lsof -i :3000 -P -n" paranccsal, melyik programot állítod le!',
        'A $(lsof -ti :3000) behelyettesítés macOS zsh-ban és bash-ban is működik.',
      ],
    },
    {
      name: 'for',
      category: 'Ciklusok',
      origin: 'Shell ciklus (zsh/bash)',
      flagStyle: 'templates',
      shortDesc: 'For ciklus: végigmegy egy listán, számtartományon vagy fájlokon',
      summary:
        'Ugyanazt a parancsot (vagy pontosvesszővel elválasztott parancsokat) ismétli meg minden elemen. Kattints az alábbi mintákra a kipróbáláshoz — a jobb oldalon azonnal látod az összes cikluslépés hatását!',
      syntax: 'for változó in elem1 elem2 ...; do parancs "$változó"; done',
      defaultTemplate: 'for m in kepek dokumentumok zene; do mkdir -p "$m"; done',
      flags: [
        {
          flag: 'lista',
          title: 'Felsorolt szavak / mappanevek bejárása',
          desc: 'Végigmegy a megadott neveken és mindegyikhez végrehajtja a do ... done közötti parancso(ka)t.',
          insertTemplate: 'for m in kepek dokumentumok zene; do mkdir -p "$m"; done',
        },
        {
          flag: '{1..N}',
          title: 'Számtartomány generálás (pl. 1-től 4-ig vagy 01..05)',
          desc: 'Sorszámozott mappák vagy fájlok gyors létrehozása — vezető nullával (pl. {01..05}) is működik!',
          insertTemplate: 'for i in {01..04}; do mkdir -p "het_$i"; done',
        },
        {
          flag: 'több parancs',
          title: 'Több parancs egy cikluson belül (; elválasztással)',
          desc: 'A do és done között pontosvesszővel több parancsot is egymás után fűzhetsz.',
          insertTemplate: 'for m in web api docs; do mkdir -p "$m"; touch "$m/README.md"; done',
        },
        {
          flag: '*.txt',
          title: 'Fájlok feldolgozása mintával (glob)',
          desc: 'Végigmegy az aktuális mappa összes illeszkedő fájlján (pl. biztonsági másolat készítéséhez vagy jogosultság adásához).',
          insertTemplate: 'for f in *.txt; do cp -v "$f" "mentes_$f"; done',
        },
      ],
      examples: [
        'for m in kepek dokumentumok zene; do mkdir -p "$m"; done',
        'for i in {01..04}; do mkdir -p "het_$i"; done',
        'for m in web api docs; do mkdir -p "$m"; touch "$m/README.md"; done',
        'for f in *.txt; do cp -v "$f" "mentes_$f"; done',
        'for f in *.sh; do chmod +x "$f"; done',
      ],
      macNotes: [
        'Mindig tedd idézőjelbe a változót ("$m", "$f"), hogy a szóközös fájl- és mappanevek se törjenek ketté!',
        'Sorszámozott mappáknál a {01..10} formátum vezető nullával tartja szép sorrendben a neveket macOS Finderben.',
        'Külső fájlból való soronkénti beolvasáshoz NE "for sor in $(cat lista.txt)"-t használj (az szétvágja a szóközöknél!), hanem a "while" (while read) parancsot!',
      ],
    },
    {
      name: 'while',
      category: 'Ciklusok',
      origin: 'Külső lista feldolgozása (zsh/bash)',
      flagStyle: 'while',
      shortDesc: 'Külső fájlból soronként olvas és feldolgoz minden sort',
      summary:
        'A legbiztonságosabb macOS/POSIX módszer külső szövegfájl (pl. lista.txt) soronkénti feldolgozására. Ha még nincs lista.txt a szimulátorban, a piros sávban egy kattintással létrehozhatsz egy mintafájlt!',
      syntax: 'while IFS= read -r sor || [ -n "$sor" ]; do parancs "$sor"; done < lista.txt',
      defaultTemplate: 'while IFS= read -r sor || [ -n "$sor" ]; do mkdir -p "$sor"; done < lista.txt',
      flags: [
        {
          flag: 'IFS=',
          title: 'Szóközök megőrzése a sor elején és végén',
          desc: 'Üres elválasztóval olvassa be a sort, így a sorban lévő szóközök és tabulátorok pontosan megmaradnak.',
          takesValue: false,
        },
        {
          flag: '-r',
          title: 'Nyers (raw) beolvasás — kötelező best practice!',
          desc: 'Megakadályozza, hogy a backslash (\\) karaktereket a shell elnyelje vagy escape-ként értelmezze.',
          takesValue: false,
        },
        {
          flag: '|| [ -n "$sor" ]',
          title: 'Utolsó sor feldolgozása sortörés nélkül is',
          desc: 'Ha a külső lista utolsó sora végén nincs Enter (újsor), enélkül a shell kihagyná az utolsó sort!',
          takesValue: false,
        },
      ],
      examples: [
        'while IFS= read -r sor || [ -n "$sor" ]; do mkdir -p "$sor"; done < lista.txt',
        'while IFS= read -r sor || [ -n "$sor" ]; do mkdir -p "projekt/$sor"; done < lista.txt',
        'while IFS= read -r sor || [ -n "$sor" ]; do mkdir -p "$sor"; touch "$sor/jegyzet.txt"; done < lista.txt',
        'while IFS= read -r sor || [ -n "$sor" ]; do echo "Feldolgozva: $sor"; done < lista.txt',
      ],
      macNotes: [
        'Miért jobb a "while IFS= read -r sor ... < lista.txt", mint a "for sor in $(cat lista.txt)"? Mert ha egy sorban szóköz van (pl. "Uj projekt"), a while read egyben tartja, míg a for két külön mappát hozna létre ("Uj" és "projekt")!',
        'Többsoros külső lista gyors létrehozása a szimulátorban: printf "kepek\\ndokumentumok\\nUj projekt\\n" > lista.txt',
        'Üres sorok és # kommentek átugrásához a ciklus elején használhatod: [ -z "$sor" ] && continue',
      ],
    },
    {
      name: 'cd',
      category: 'Navigáció',
      origin: 'Shell beépített (zsh/bash)',
      shortDesc: 'Munkakönyvtár (aktuális mappa) váltása',
      summary:
        'Átlép egy másik mappába. Ezután minden relatív parancs (pl. mkdir, touch) már ebben az új mappában fog dolgozni.',
      syntax: 'cd [mappa | .. | ~ | -]',
      defaultTemplate: 'cd most',
      flags: [
        {
          flag: '-P',
          title: 'Fizikai útvonal követése',
          desc: 'A szimbolikus linkeket feloldja a valódi fizikai mappára.',
          takesValue: false,
        },
        {
          flag: '-L',
          title: 'Logikai útvonal megtartása (alapért.)',
          desc: 'Megtartja a szimbolikus link nevét az útvonalban.',
          takesValue: false,
        },
      ],
      examples: ['cd most', 'cd ..', 'cd ~', 'cd -'],
      macNotes: [
        'Argumentum nélkül (cd) a felhasználó saját mappájába (~) ugrik.',
        'A "cd .." egy szinttel feljebb lép, a "cd -" visszaugrik az előző mappába.',
      ],
    },
    {
      name: 'touch',
      category: 'Fájlok',
      origin: 'macOS BSD',
      shortDesc: 'Üres fájl létrehozása vagy időbélyeg frissítése',
      summary:
        'Létrehoz egy vagy több üres fájlt, ha még nem létezik; ha már létezik, frissíti a módosítási idejét.',
      syntax: 'touch [-acm] fájl_neve ...',
      defaultTemplate: 'touch README.md',
      flags: [
        {
          flag: '-c',
          title: 'Ne hozzon létre új fájlt',
          desc: 'Csak létező fájl időbélyegét frissíti; ha nem létezik, nem hozza létre és nem ad hibát.',
          takesValue: false,
        },
        {
          flag: '-a',
          title: 'Csak hozzáférési idő (atime)',
          desc: 'Csak az utolsó hozzáférés időbélyegét módosítja.',
          takesValue: false,
        },
        {
          flag: '-m',
          title: 'Csak módosítási idő (mtime)',
          desc: 'Csak a tartalom módosításának időbélyegét frissíti.',
          takesValue: false,
        },
      ],
      examples: [
        'touch README.md',
        'touch most/index.html most/style.css',
        'touch .env',
        'touch -c nemletezik.txt',
      ],
      macNotes: [
        'A ponttal kezdődő fájlok (pl. .env, .gitignore) macOS Finderben alapból rejtettek (Cmd+Shift+. mutatja őket).',
        'A touch nem hoz létre hiányzó szülő mappát — előtte futtass mkdir -p parancsot!',
      ],
    },
    {
      name: 'echo',
      category: 'Fájlok',
      origin: 'Shell beépített',
      shortDesc: 'Szöveg kiírása vagy fájlba írása (> / >>)',
      summary:
        'Szöveget ír a terminálra, vagy átirányítással (> felülír, >> hozzáfűz) közvetlenül fájlba ment tartalmat.',
      syntax: 'echo [-n] "szöveg" [> fájl | >> fájl]',
      defaultTemplate: 'echo "Helló macOS" > jegyzet.txt',
      flags: [
        {
          flag: '-n',
          title: 'Sortörés elhagyása',
          desc: 'Nem tesz újsor karaktert a kiírt szöveg végére.',
          takesValue: false,
        },
      ],
      examples: [
        'echo "Helló macOS" > jegyzet.txt',
        'echo "Második sor" >> jegyzet.txt',
        'echo "Kész a telepítés!"',
      ],
      macNotes: [
        'A ">" jel létrehozza vagy felülírja a fájlt; a ">>" a fájl végéhez fűzi az új sort.',
      ],
    },
    {
      name: 'printf',
      category: 'Fájlok',
      origin: 'Shell beépített / BSD',
      shortDesc: 'Formázott (többsoros) szöveg írása terminálra vagy fájlba',
      summary:
        'Megbízható, több sort (\\n) is kezelő szövegkiírás — ideális külső listafájlok (pl. lista.txt) létrehozásához egyetlen parancsban.',
      syntax: 'printf "sor1\\nsor2\\n" [> fájl | >> fájl]',
      defaultTemplate: 'printf "kepek\\ndokumentumok\\nUj projekt\\n" > lista.txt',
      flags: [],
      examples: [
        'printf "kepek\\ndokumentumok\\nUj projekt\\n" > lista.txt',
        'printf "alpha\\nbeta\\ngamma\\n" > projektek.txt',
        'printf "Új sor\\n" >> lista.txt',
      ],
      macNotes: [
        'macOS-en a printf megbízhatóbb a \\n sortörésekhez, mint az echo -e, mert minden shellben (zsh, bash, sh) azonosan működik.',
      ],
    },
    {
      name: 'cat',
      category: 'Fájlok',
      origin: 'macOS BSD',
      shortDesc: 'Fájl(ok) tartalmának kiírása a terminálra',
      summary:
        'Megjeleníti egy vagy több szövegfájl tartalmát (pl. egy külső lista.txt ellenőrzéséhez).',
      syntax: 'cat [-nb] fájl ...',
      defaultTemplate: 'cat -n lista.txt',
      flags: [
        {
          flag: '-n',
          title: 'Sorok sorszámozása',
          desc: 'Minden sor elé kiírja a sorszámát.',
          takesValue: false,
        },
        {
          flag: '-b',
          title: 'Csak nem üres sorok sorszámozása',
          desc: 'Az üres sorokat kihagyja a számozásból.',
          takesValue: false,
        },
      ],
      examples: ['cat lista.txt', 'cat -n lista.txt'],
      macNotes: [
        'A cat kiváló gyors ellenőrzésre, hogy biztosan jó sorok vannak-e a lista.txt fájlban a while read ciklus előtt.',
      ],
    },
    {
      name: 'ls',
      category: 'Listázás',
      origin: 'macOS BSD',
      shortDesc: 'Mappa tartalmának listázása',
      summary:
        'Kilistázza az aktuális vagy megadott mappa fájljait és almappáit részletekkel vagy anélkül.',
      syntax: 'ls [-laAhRF1] [útvonal ...]',
      defaultTemplate: 'ls -la',
      flags: [
        {
          flag: '-l',
          title: 'Részletes lista (long)',
          desc: 'Mutatja a jogosultságokat, típust és méretet minden elemhez.',
          takesValue: false,
        },
        {
          flag: '-a',
          title: 'Minden elem, rejtettekkel együtt',
          desc: 'Megjeleníti a "." és ".." bejegyzéseket, valamint a ponttal kezdődő rejtett fájlokat.',
          takesValue: false,
        },
        {
          flag: '-A',
          title: 'Rejtett fájlok (. és .. nélkül)',
          desc: 'Minden rejtett elemet mutat, de kihagyja a "." és ".." hivatkozásokat.',
          takesValue: false,
        },
        {
          flag: '-h',
          title: 'Olvasható méretek (human)',
          desc: 'A -l kapcsolóval együtt B/K/M formátumban írja ki a méreteket.',
          takesValue: false,
        },
        {
          flag: '-R',
          title: 'Rekurzív listázás',
          desc: 'Az összes almappa tartalmát is kilistázza.',
          takesValue: false,
        },
        {
          flag: '-F',
          title: 'Típusjelző karakterek',
          desc: 'A mappák végére "/", a linkek végére "@" jelet tesz.',
          takesValue: false,
        },
      ],
      examples: ['ls -la', 'ls -lh', 'ls -R', 'ls -AF'],
      macNotes: [
        'macOS-en a BSD ls színes kimenetéhez a -G kapcsoló tartozik (Linuxon --color=auto).',
      ],
    },
    {
      name: 'cp',
      category: 'Fájlok',
      origin: 'macOS BSD',
      shortDesc: 'Fájlok vagy mappák másolása',
      summary:
        'Lemásol egy vagy több fájlt, illetve -R kapcsolóval teljes mappaszerkezetet egy új helyre.',
      syntax: 'cp [-Rfnvp] forrás cél',
      defaultTemplate: 'cp -Rv forras cel',
      flags: [
        {
          flag: '-R',
          title: 'Rekurzív (mappák másolása)',
          desc: 'Teljes mappát és annak minden almappáját, fájlját lemásolja.',
          takesValue: false,
        },
        {
          flag: '-v',
          title: 'Részletes kimenet (verbose)',
          desc: 'Kiírja minden másolt elem forrását és célját.',
          takesValue: false,
        },
        {
          flag: '-n',
          title: 'Ne írja felül a létezőt (no-clobber)',
          desc: 'Kihagyja a másolást, ha a célfájl már létezik.',
          takesValue: false,
        },
        {
          flag: '-f',
          title: 'Kényszerített felülírás (force)',
          desc: 'Felülírja a célfájlt akkor is, ha az nem írható.',
          takesValue: false,
        },
        {
          flag: '-p',
          title: 'Jogosultságok megőrzése (preserve)',
          desc: 'Megtartja az eredeti fájl jogosultságait és időbélyegeit.',
          takesValue: false,
        },
      ],
      examples: [
        'cp jegyzet.txt jegyzet_mentes.txt',
        'cp -Rv most most_masolat',
        'cp -np README.md most/',
      ],
      macNotes: [
        'macOS BSD cp-nél a -R (nagy R) az ajánlott rekurzív kapcsoló (-r elavult szimbolikus linkeknél).',
      ],
    },
    {
      name: 'mv',
      category: 'Fájlok',
      origin: 'macOS BSD',
      shortDesc: 'Fájlok/mappák áthelyezése vagy átnevezése',
      summary:
        'Átnevez egy fájlt vagy mappát, illetve áthelyezi egy másik könyvtárba.',
      syntax: 'mv [-fnv] forrás cél',
      defaultTemplate: 'mv -v regi_nev uj_nev',
      flags: [
        {
          flag: '-v',
          title: 'Részletes kimenet (verbose)',
          desc: 'Kiírja, mit hová helyezett át vagy nevezett át.',
          takesValue: false,
        },
        {
          flag: '-n',
          title: 'Ne írja felül a létezőt',
          desc: 'Nem ír felül már létező célfájlt.',
          takesValue: false,
        },
        {
          flag: '-f',
          title: 'Kényszerített felülírás',
          desc: 'Kérdés nélkül felülírja a létező célfájlt.',
          takesValue: false,
        },
      ],
      examples: [
        'mv -v jegyzet.txt most/',
        'mv -v most kesz_mappa',
        'mv -nv a.txt b.txt',
      ],
      macNotes: [
        'A mv ugyanazon a meghajtón azonnali átnevezés/áthelyezés, nem másol adatot.',
      ],
    },
    {
      name: 'rm',
      category: 'Törlés',
      origin: 'macOS BSD',
      shortDesc: 'Fájlok vagy mappák végleges törlése',
      summary:
        'Véglegesen eltávolít fájlokat (vagy -r kapcsolóval mappákat is). A terminálos törlés NEM a Kukába kerül!',
      syntax: 'rm [-rfvd] elem ...',
      defaultTemplate: 'rm -rf ideiglenes',
      flags: [
        {
          flag: '-r',
          title: 'Rekurzív (mappák tartalmával együtt)',
          desc: 'Könyvtárakat és a bennük lévő összes fájlt, almappát is törli.',
          takesValue: false,
        },
        {
          flag: '-f',
          title: 'Kényszerített (force), hiba nélkül',
          desc: 'Nem kérdez vissza, és nem ad hibát, ha a megadott fájl nem létezik.',
          takesValue: false,
        },
        {
          flag: '-v',
          title: 'Részletes kimenet (verbose)',
          desc: 'Kilistázza a törölt fájlokat és mappákat.',
          takesValue: false,
        },
        {
          flag: '-d',
          title: 'Üres mappák törlése',
          desc: 'Engedélyezi üres mappák törlését -r nélkül is.',
          takesValue: false,
        },
      ],
      examples: [
        'rm jegyzet.txt',
        'rm -rf ideiglenes',
        'rm -rv most',
      ],
      macNotes: [
        'Vigyázat: az rm véglegesen töröl (nem kerül a macOS Kukába). Scriptekben mindig ellenőrizd az útvonalat!',
      ],
    },
    {
      name: 'rmdir',
      category: 'Törlés',
      origin: 'macOS BSD',
      shortDesc: 'Csak üres mappák biztonságos törlése',
      summary:
        'Csak akkor törli a mappát, ha teljesen üres — biztonságosabb, mint az rm -rf.',
      syntax: 'rmdir [-pv] mappa ...',
      defaultTemplate: 'rmdir -v ures_mappa',
      flags: [
        {
          flag: '-p',
          title: 'Üres szülő mappák törlése is',
          desc: 'Az útvonal minden kiürült szülő mappáját is eltávolítja.',
          takesValue: false,
        },
        {
          flag: '-v',
          title: 'Részletes kimenet',
          desc: 'Kiírja a törölt mappák nevét.',
          takesValue: false,
        },
      ],
      examples: ['rmdir most', 'rmdir -pv a/b/c'],
      macNotes: [
        'Ha a mappában van rejtett .DS_Store fájl macOS-en, az rmdir "Directory not empty" hibát ad!',
      ],
    },
    {
      name: 'chmod',
      category: 'Jogosultság',
      origin: 'macOS BSD',
      shortDesc: 'Fájlok és mappák jogosultságának módosítása',
      summary:
        'Módosítja egy fájl vagy mappa olvasási (r), írási (w) és futtatási (x) jogait — például .sh scriptek futtathatóvá tételéhez (+x).',
      syntax: 'chmod [-Rv] mód útvonal ...',
      defaultTemplate: 'chmod +x script.sh',
      flags: [
        {
          flag: '-R',
          title: 'Rekurzív alkalmazás',
          desc: 'A mappán belüli összes fájlra és almappára is beállítja a jogot.',
          takesValue: false,
        },
        {
          flag: '-v',
          title: 'Részletes kimenet',
          desc: 'Kiírja minden módosított elem új jogosultságát.',
          takesValue: false,
        },
      ],
      examples: [
        'chmod +x script.sh',
        'chmod 755 most',
        'chmod -Rv 700 titkos_mappa',
      ],
      macNotes: [
        'Egy letöltött .sh script futtatásához macOS-en először add ki: chmod +x fajlnev.sh.',
      ],
    },
    {
      name: 'ln',
      category: 'Fájlok',
      origin: 'macOS BSD',
      shortDesc: 'Szimbolikus link (parancsikon / symlink) létrehozása',
      summary:
        'Hivatkozást (linket) hoz létre egy meglévő fájlra vagy mappára. Scriptekben szinte mindig a -s (szimbolikus) kapcsolót használjuk.',
      syntax: 'ln [-sfv] cél_útvonal link_neve',
      defaultTemplate: 'ln -sv most aktualis_link',
      flags: [
        {
          flag: '-s',
          title: 'Szimbolikus link (symlink)',
          desc: 'Lágy hivatkozást hoz létre, amely mappákra és más meghajtókra is mutathat.',
          takesValue: false,
        },
        {
          flag: '-f',
          title: 'Létező link felülírása',
          desc: 'Törli a már létező azonos nevű linket/fájlt létrehozás előtt.',
          takesValue: false,
        },
        {
          flag: '-v',
          title: 'Részletes kimenet',
          desc: 'Kiírja a létrehozott linket.',
          takesValue: false,
        },
      ],
      examples: ['ln -sv most link_most', 'ln -sf README.md info.md'],
      macNotes: [
        'macOS-en mappára symlink frissítéséhez ha a cél már egy symlink, a -sfn kombináció ajánlott.',
      ],
    },
    {
      name: 'pwd',
      category: 'Navigáció',
      origin: 'Shell beépített / BSD',
      shortDesc: 'Aktuális munkakönyvtár útvonalának kiírása',
      summary:
        'Kiírja a teljes útvonalat, ahol jelenleg állsz (ahonnan a relatív parancsok indulnak).',
      syntax: 'pwd [-LP]',
      defaultTemplate: 'pwd',
      flags: [
        {
          flag: '-L',
          title: 'Logikai útvonal (alapért.)',
          desc: 'Megjeleníti a jelenlegi útvonalat a szimbolikus linkek neveivel.',
          takesValue: false,
        },
        {
          flag: '-P',
          title: 'Fizikai útvonal',
          desc: 'Felold minden szimbolikus linket a tényleges lemezútvonalra.',
          takesValue: false,
        },
      ],
      examples: ['pwd', 'pwd -P'],
      macNotes: [
        'Ha relatív útvonallal dolgozol (pl. mkdir -p most), a pwd megmutatja, pontosan melyik mappán belül jön létre.',
      ],
    },
  ];

  MacSim.getCommandDef = function (name) {
    return MacSim.COMMANDS.find((c) => c.name === name) || null;
  };
})(window);
