(function (global) {
  'use strict';

  const MacSim = (global.MacSim = global.MacSim || {});

  /**
   * Claude Code oktató katalógus (magyar nyelven):
   * Indítása, tervezése (Plan Mode & CLAUDE.md), napi működtetése és automatizálása macOS-en.
   */
  MacSim.CLAUDE_TOPICS = [
    {
      id: 'cc-install',
      name: '1. Telepítés & Belépés',
      displayBadge: 'macOS setup',
      category: 'Indítás',
      origin: 'Claude Code CLI (macOS)',
      shortDesc: 'Telepítés macOS Terminálból, verzió ellenőrzése és bejelentkezés',
      summary:
        'A Claude Code az Anthropic hivatalos, terminálban futó ágens fejlesztőeszköze. macOS-en egyetlen parancssoros telepítővel felrakható, majd a saját Claude előfizetéseddel vagy Anthropic Console fiókoddal tudsz belépni.',
      syntax: 'curl -fsSL https://claude.ai/install.sh | bash  &&  claude auth login',
      defaultTemplate: 'curl -fsSL https://claude.ai/install.sh | bash',
      shortcuts: [
        { keys: 'claude --version', label: 'Telepítés ellenőrzése' },
        { keys: 'claude auth login', label: 'Bejelentkezés' },
        { keys: 'claude update', label: 'Frissítés legújabb verzióra' },
      ],
      modifiers: [
        {
          code: 'Telepítés',
          title: 'Natív telepítő futtatása macOS Terminálban',
          desc: 'Letölti és telepíti a Claude Code binárist, nincs szükség bonyolult előkészítésre.',
          insertTemplate: 'curl -fsSL https://claude.ai/install.sh | bash',
        },
        {
          code: 'Ellenőrzés',
          title: 'Telepített verzió lekérdezése',
          desc: 'Ellenőrzi, hogy a "claude" parancs elérhető-e a PATH-ban.',
          insertTemplate: 'claude --version',
        },
        {
          code: 'Bejelentkezés',
          title: 'Fiók összekötése (böngészős OAuth)',
          desc: 'Megnyitja a böngészőt a Claude előfizetésedhez vagy Anthropic API fiókodhoz.',
          insertTemplate: 'claude auth login',
        },
        {
          code: 'Frissítés',
          title: 'Claude Code naprakészen tartása',
          desc: 'Egy paranccsal frissíti a legfrissebb kiadásra.',
          insertTemplate: 'claude update',
        },
      ],
      examples: [
        'curl -fsSL https://claude.ai/install.sh | bash',
        'claude --version',
        'claude auth login',
        'claude update',
      ],
      tips: [
        'Mindig a projekted gyökérmappájában lépj be előbb (pl. cd ~/projektek/sajat-projekt), és ONNAN indítsd a "claude" parancsot!',
        'Ha telepítés után a terminál még nem találja a "claude" parancsot, nyiss egy új Terminál ablakot (vagy futtasd: source ~/.zshrc).',
      ],
      simType: 'cc-install',
      exportFilename: 'claude-telepites.sh',
    },
    {
      id: 'cc-launch',
      name: '2. Indítás & Folytatás',
      displayBadge: 'claude / -c / /resume',
      category: 'Indítás',
      origin: 'Claude Code indítási módok',
      shortDesc: 'Interaktív munkamenet indítása, kezdő kérés átadása, előző folytatása',
      summary:
        'A "claude" parancs mindig abban a mappában látja a projektet, ahol elindítottad. Folytathatod a legutóbbi munkamenetet (-c), visszatölthetsz egy régebbit (/resume), vagy rögtön kezdő prompttal is indíthatod.',
      syntax: 'claude [opciók] ["kezdő kérés"]',
      defaultTemplate: 'claude',
      shortcuts: [
        { keys: 'claude', label: 'Interaktív indítás az aktuális mappában' },
        { keys: 'claude -c', label: 'Legutóbbi beszélgetés folytatása' },
        { keys: 'Ctrl + C (2×)', label: 'Kilépés a munkamenetből (vagy /exit)' },
      ],
      modifiers: [
        {
          code: 'claude',
          title: 'Normál interaktív munkamenet indítása',
          desc: 'Megnyitja a Claude Code TUI-t az aktuális projektmappában és beolvassa a CLAUDE.md-t.',
          insertTemplate: 'claude',
        },
        {
          code: 'claude "..."',
          title: 'Indítás azonnali első feladattal',
          desc: 'Rögtön elkezdi feldolgozni az átadott kérést, majd interaktívan folytathatod.',
          insertTemplate: 'claude "Elemezd a projekt felépítését és foglald össze magyarul"',
        },
        {
          code: 'claude -c',
          title: 'Legutóbbi munkamenet folytatása (continue)',
          desc: 'Pontosan onnan folytatja ebben a mappában, ahol legutóbb abbahagytad!',
          insertTemplate: 'claude -c',
        },
        {
          code: '/resume',
          title: 'Korábbi munkamenetek listázása és kiválasztása',
          desc: 'Kiválaszthatsz bármelyik korábbi beszélgetést a projekt történetéből.',
          insertTemplate: '/resume',
        },
      ],
      examples: [
        'claude',
        'claude "Elemezd a projekt felépítését és foglald össze magyarul"',
        'claude -c',
        '/resume',
      ],
      tips: [
        'Soha ne indítsd a "claude" parancsot a teljes saját mappádból (~), mert ott túl sok felesleges fájl van — mindig lépj be a konkrét projekt mappájába!',
        'Ha bezártad a terminált, a "claude -c" azonnal visszahozza az előző beszélgetésedet.',
      ],
      simType: 'cc-launch',
      exportFilename: 'claude-inditas.sh',
    },
    {
      id: 'cc-init',
      name: '3. /init & CLAUDE.md',
      displayBadge: 'Projekt memória',
      category: 'Tervezés',
      origin: 'Projekt beállítás (CLAUDE.md)',
      shortDesc: 'Automatikus projekt-feltérképezés és tartós CLAUDE.md szabályfájl készítése',
      summary:
        'Új projektnél az ELSŐ parancs, amit érdemes futtatni, a "/init". Átvizsgálja a kódbázist és létrehoz egy CLAUDE.md fájlt a projekt gyökerében, amelyet a Claude Code minden egyes indításkor automatikusan beolvas (build/teszt parancsok, kódstílus, architektúra).',
      syntax: '/init   (vagy kézi szerkesztés: /memory → CLAUDE.md)',
      defaultTemplate: '/init',
      modifiers: [
        {
          code: '/init',
          title: 'Kezdő CLAUDE.md automatikus legenerálása',
          desc: 'Feltérképezi a fájlokat, függőségeket és parancsokat, majd megírja a CLAUDE.md-t.',
          insertTemplate: '/init',
        },
        {
          code: '/memory',
          title: 'CLAUDE.md projekt-szabályok szerkesztése',
          desc: 'Munkamenet közben is gyorsan megnyithatod és bővítheted a projekt memóriáját.',
          insertTemplate: '/memory',
        },
      ],
      examples: [
        '/init',
        '/memory',
      ],
      tips: [
        'A CLAUDE.md-t érdemes Git-be is betenni, így a csapat minden tagjánál ugyanazokat a szabályokat követi a Claude Code!',
        'Tartsd rövidnek és tömörnek: build parancs, teszt parancs, fő mappák szerepe, nyelv ("Mindig magyarul válaszolj"), tiltott műveletek.',
        'Személyes, csak a te gépedre vonatkozó szabályokhoz használhatsz ~/.claude/CLAUDE.md fájlt is.',
      ],
      simType: 'cc-init',
      exportFilename: 'CLAUDE.md',
    },
    {
      id: 'cc-plan',
      name: '4. Plan Mode (/plan)',
      displayBadge: 'Shift+Tab / /plan',
      category: 'Tervezés',
      origin: 'Csak olvasható tervezési mód',
      shortDesc: 'Kódbázis elemzése és részletes terv készítése FÁJLMÓDOSÍTÁS NÉLKÜL',
      summary:
        'A Plan Mode a Claude Code egyik legfontosabb funkciója: ebben az üzemmódban csak olvasni és elemezni tud, NEM módosít fájlt és NEM futtat változtató terminálparancsot! Előbb közösen véglegesítitek a tervet, és csak utána kapcsolsz végrehajtásra.',
      syntax: '/plan <feladat leírása>   vagy   Shift + Tab (módváltás)',
      defaultTemplate: '/plan @js/app.js Tervezd meg a JSON export/import funkciót lépésről lépésre',
      shortcuts: [
        { keys: 'Shift + Tab', label: 'Üzemmód váltás: Normal → Auto-Accept → Plan Mode' },
        { keys: '/plan', label: 'Belépés Plan Mode-ba parancssorból' },
      ],
      modifiers: [
        {
          code: '/plan',
          title: 'Terv készítése konkrét feladathoz',
          desc: 'Átolvassa az érintett fájlokat, javasol egy tiszta tervet és megvárja a jóváhagyásod.',
          insertTemplate: '/plan @js/app.js Tervezd meg a JSON export/import funkciót lépésről lépésre',
        },
        {
          code: 'Shift+Tab',
          title: 'Módok közötti gyors ciklus',
          desc: 'A prompt mező alatt látod az aktuális módot (Plan Mode / Auto-Accept / Normal).',
          insertTemplate: 'Shift+Tab # Átváltás Plan Mode-ba (csak olvasás)',
        },
        {
          code: 'Architektúra terv',
          title: 'Nagyobb átalakítás kockázatainak felmérése',
          desc: 'Mielőtt 5+ fájlt átírna, kérj tervet alternatívákkal és tesztelési lépésekkel!',
          insertTemplate: '/plan Vizsgáld meg, hogyan bontható több modulra a projekt törés nélkül',
        },
      ],
      examples: [
        '/plan @js/app.js Tervezd meg a JSON export/import funkciót lépésről lépésre',
        'Shift+Tab # Átváltás Plan Mode-ba (csak olvasás)',
        '/plan Vizsgáld meg, hogyan bontható több modulra a projekt törés nélkül',
      ],
      tips: [
        'Minden 2-nél több fájlt érintő vagy bizonytalan feladatot mindig Plan Mode-ban kezdj — rengeteg visszacsinálást spórol meg!',
        'Ha a tervben egy lépés nem tetszik, pontosítsd még Plan Mode-ban, és csak a végső terv után engedd kódot írni.',
      ],
      simType: 'cc-plan',
      exportFilename: 'claude-plan-prompt.md',
    },
    {
      id: 'cc-workflow',
      name: '5. Tervezési folyamat',
      displayBadge: '4 lépéses rutin',
      category: 'Tervezés',
      origin: 'Bevált Claude Code munkamenet',
      shortDesc: 'Hogyan dolgozz hatékonyan nap mint nap: Előkészítés → Plan → Kód & Diff → Teszt',
      summary:
        'A sikeres Claude Code fejlesztés ritmusa: (1) Projekt memória (/init), (2) Tervezés (Shift+Tab → Plan Mode), (3) Végrehajtás és ellenőrzés (/diff), (4) Teszt (!parancs) és tiszta kontextus (/clear) a következő feladathoz.',
      syntax: '1. /init → 2. /plan (Shift+Tab) → 3. Kódolás + /diff → 4. !teszt + git commit + /clear',
      defaultTemplate: 'rutin: 1. /init → 2. /plan → 3. Kód & /diff → 4. !teszt & /clear',
      modifiers: [
        {
          code: '1. Alapozás',
          title: 'CLAUDE.md elkészítése (/init)',
          desc: 'Egyszer készíted el a projekt elején, utána minden munkamenet okosabban indul.',
          insertTemplate: 'rutin: 1. Alapozás — /init futtatása a projekt szabályainak rögzítésére',
        },
        {
          code: '2. Tervezés',
          title: 'Plan Mode (Shift+Tab) + @fájl csatolása',
          desc: 'Csak olvasás: feltárja a kódot, tervet ír, kérdez ha valami nem egyértelmű.',
          insertTemplate: 'rutin: 2. Tervezés — Shift+Tab Plan Mode + @fájl megjelölése',
        },
        {
          code: '3. Működtetés',
          title: 'Jóváhagyás → szerkesztés → /diff ellenőrzés',
          desc: 'Visszaváltasz normál/auto-accept módba, átnézed a /diff kimenetet.',
          insertTemplate: 'rutin: 3. Működtetés — módosítások futtatása és /diff átnézése',
        },
        {
          code: '4. Lezárás',
          title: 'Teszt (!parancs) → Git commit → /clear',
          desc: 'Ha minden zöld, commitolsz, majd /clear paranccsal tiszta lappal kezded a következő feladatot.',
          insertTemplate: 'rutin: 4. Lezárás — !teszt futtatása, git commit, majd /clear új feladathoz',
        },
      ],
      examples: [
        'rutin: 1. /init → 2. /plan → 3. Kód & /diff → 4. !teszt & /clear',
        'rutin: 2. Tervezés — Shift+Tab Plan Mode + @fájl megjelölése',
        'rutin: 4. Lezárás — !teszt futtatása, git commit, majd /clear új feladathoz',
      ],
      tips: [
        'Két egymástól független feladat között mindig futtass /clear-t — így az előző feladat fájljai nem zavarják meg a következőt!',
      ],
      simType: 'cc-workflow',
      exportFilename: 'claude-munkamenet-checklist.md',
    },
    {
      id: 'cc-shortcuts',
      name: '6. Billentyűk, ! és @',
      displayBadge: 'Shift+Tab / ! / @ / Esc',
      category: 'Működtetés',
      origin: 'Interaktív TUI vezérlés',
      shortDesc: 'Gyorsbillentyűk, közvetlen Bash futtatás (!), fájl említés (@) és megszakítás',
      summary:
        'A Claude Code terminálfelülete tele van időspóroló gyorsbillentyűkkel: a "!" előtaggal közvetlenül futtathatsz macOS shell parancsot úgy, hogy a kimenete azonnal bekerül Claude kontextusába; az "@" fájlt csatol; az Esc azonnal megállítja.',
      syntax: '!bash_parancs  |  @fájl  |  Shift+Tab  |  Esc  |  Esc Esc  |  Ctrl+O',
      defaultTemplate: '!node --check js/app.js',
      shortcuts: [
        { keys: 'Shift + Tab', label: 'Plan Mode / Auto-Accept / Normal váltás' },
        { keys: 'Esc', label: 'Aktuális futás / gondolkodás azonnali megállítása' },
        { keys: 'Esc Esc', label: 'Gyors visszalépés (Rewind) előző checkpointra' },
        { keys: 'Ctrl + O', label: 'Részletes tool-hívás napló ki/be' },
        { keys: 'Ctrl + R', label: 'Keresés korábbi promptjaid között' },
        { keys: 'Ctrl + G', label: 'Hosszú prompt szerkesztése külső editorban' },
      ],
      modifiers: [
        {
          code: '!parancs',
          title: 'Közvetlen Bash mód — kimenet beadása a kontextusba',
          desc: 'Pl. !git status vagy !pytest — rögtön lefut a gépeden, és Claude is látja az eredményt!',
          insertTemplate: '!node --check js/app.js',
        },
        {
          code: '@fájl',
          title: 'Fájl vagy mappa közvetlen megjelölése',
          desc: 'Tab-bal automatikusan kiegészíti a projekt fájlútvonalait.',
          insertTemplate: '@js/simulator.js Magyarázd el a previewCommand függvényt',
        },
        {
          code: 'Ctrl+O',
          title: 'Részletes transcript / tool napló megnyitása',
          desc: 'Láthatod pontosan, milyen fájlolvasásokat, grep-eket és MCP hívásokat végzett.',
          insertTemplate: 'Ctrl+O # Részletes tool-napló megjelenítése',
        },
        {
          code: 'Esc',
          title: 'Azonnali megállítás és iránykorrekció',
          desc: 'Ha látod, hogy rossz irányba indult el, nyomj Esc-et és pontosítsd a kérést!',
          insertTemplate: 'Esc # Futás megszakítása és új instrukció megadása',
        },
      ],
      examples: [
        '!node --check js/app.js',
        '!git status',
        '@js/simulator.js Magyarázd el a previewCommand függvényt',
        'Ctrl+O # Részletes tool-napló megjelenítése',
      ],
      tips: [
        'A "!parancs" szuper hasznos: ha magad lefuttatsz egy tesztet (!pytest), Claude azonnal látja a hibaüzenetet anélkül, hogy másolgatnod kellene!',
        'Ha hosszú, többsoros specifikációt akarsz írni, a Ctrl+G megnyitja a szöveget az alapértelmezett szerkesztődben.',
      ],
      simType: 'cc-shortcuts',
      exportFilename: 'claude-billentyuk-puska.md',
    },
    {
      id: 'cc-context',
      name: '7. Kontextus (/compact)',
      displayBadge: '/context /compact /clear /btw',
      category: 'Működtetés',
      origin: 'Kontextusablak kezelés',
      shortDesc: 'Token-figyelés, tömörítés, tiszta lap és mellékkérdések (/btw)',
      summary:
        'A hosszú beszélgetések megtöltik a kontextusablakot. A /context megmutatja mi foglalja a helyet, a /compact összefoglalja a szálat, a /clear teljesen kiüríti új feladathoz, a /btw pedig gyors mellékkérdést enged a fő szál teleszemetelése nélkül.',
      syntax: '/context  |  /compact [fókusz]  |  /clear  |  /btw <gyors kérdés>',
      defaultTemplate: '/context',
      modifiers: [
        {
          code: '/context',
          title: 'Kontextusablak állapotának megtekintése',
          desc: 'Megmutatja, hány százalék telt meg (rendszer, CLAUDE.md, fájlok, üzenetek).',
          insertTemplate: '/context',
        },
        {
          code: '/compact',
          title: 'Beszélgetés tömörítése (fő szál megőrzésével)',
          desc: 'Összefoglalja az eddigi munkát, így több hely marad a folytatáshoz.',
          insertTemplate: '/compact Tartsd meg a módosított fájlok listáját és a tesztparancsot',
        },
        {
          code: '/clear',
          title: 'Teljes nullázás új feladathoz',
          desc: 'Kiüríti a chat előzményt (a CLAUDE.md megmarad!) — tiszta fókusz és kisebb költség.',
          insertTemplate: '/clear',
        },
        {
          code: '/btw',
          title: 'Gyors mellékkérdés a fő szál megzavarása nélkül',
          desc: 'Rövid kérdés (pl. egy git flag jelentése), ami nem terheli a fő munkamenetet.',
          insertTemplate: '/btw Mi a különbség a git reset és git restore között?',
        },
      ],
      examples: [
        '/context',
        '/compact Tartsd meg a módosított fájlok listáját és a tesztparancsot',
        '/clear',
        '/btw Mi a különbség a git reset és git restore között?',
      ],
      tips: [
        'Profi szokás: nagy feladat közben /compact, új feladat kezdetekor /clear!',
        'Ha /compact-nak adsz fókuszt (pl. "tartsd meg az API séma döntéseket"), biztosan nem marad ki a lényeg.',
      ],
      simType: 'cc-context',
      exportFilename: 'claude-kontextus-puska.md',
    },
    {
      id: 'cc-rewind',
      name: '8. /diff & /rewind',
      displayBadge: 'Ellenőrzés & Visszalépés',
      category: 'Működtetés',
      origin: 'Checkpoint & Biztonság',
      shortDesc: 'Változtatások átnézése (/diff) és azonnali visszagörgetés (/rewind, Esc Esc)',
      summary:
        'A Claude Code minden szerkesztési lépés előtt automatikus checkpointot készít. A "/diff" interaktívan megmutatja az összes még nem commitolt módosítást; ha pedig valami rossz irányba ment, a "/rewind" (vagy kétszer Esc) visszagörgeti a fájlokat ÉS a beszélgetést is!',
      syntax: '/diff   |   /rewind   vagy   Esc Esc',
      defaultTemplate: '/diff',
      shortcuts: [
        { keys: 'Esc Esc', label: 'Checkpoint visszalépés menü megnyitása' },
        { keys: '/diff', label: 'Nem commitolt változások megtekintése' },
      ],
      modifiers: [
        {
          code: '/diff',
          title: 'Összes aktuális kódmódosítás áttekintése',
          desc: 'Piros/zöld nézetben mutatja meg, pontosan mit változtatott a munkamenet során.',
          insertTemplate: '/diff',
        },
        {
          code: '/rewind',
          title: 'Visszagörgetés egy korábbi checkpointra',
          desc: 'Választhatsz: csak a kódot, csak a beszélgetést, vagy mindkettőt állítsa vissza!',
          insertTemplate: '/rewind',
        },
      ],
      examples: [
        '/diff',
        '/rewind',
      ],
      tips: [
        'A /rewind szuper kiegészítése a Git-nek: gyors kísérleteknél egy pillanat alatt visszaléphetsz anélkül, hogy kézzel javítgatnád a fájlokat.',
        'Nagyobb mérföldköveknél ettől még mindig csinálj valódi "git commit"-ot is!',
      ],
      simType: 'cc-rewind',
      exportFilename: 'claude-diff-rewind.md',
    },
    {
      id: 'cc-model-memory',
      name: '9. /model & /memory',
      displayBadge: 'Modell & Szabályok',
      category: 'Működtetés',
      origin: 'Finomhangolás',
      shortDesc: 'Aktív Claude modell és gondolkodási mélység váltása, projekt memória frissítése',
      summary:
        'Munkamenet közben bármikor válthatsz modellt vagy gondolkodási mélységet a "/model" paranccsal (pl. gyorsabb modell rutinfeladathoz, erősebb modell komplex tervezéshez), és a "/memory" paranccsal frissítheted a CLAUDE.md szabályaidat.',
      syntax: '/model   |   /memory',
      defaultTemplate: '/model',
      modifiers: [
        {
          code: '/model',
          title: 'Modell és gondolkodási erősség kiválasztása',
          desc: 'Feladathoz igazíthatod a sebességet és a mély elemzést.',
          insertTemplate: '/model',
        },
        {
          code: '/memory',
          title: 'CLAUDE.md szabályfájlok listázása és szerkesztése',
          desc: 'Látod az összes aktívan betöltött (projekt + globális) CLAUDE.md fájlt.',
          insertTemplate: '/memory',
        },
      ],
      examples: [
        '/model',
        '/memory',
      ],
      tips: [
        'Tervezésnél (Plan Mode) érdemes erősebb gondolkodású modellt használni, egyszerű átnevezésnél / dokumentálásnál gyorsabbat.',
      ],
      simType: 'cc-model',
      exportFilename: 'claude-model-memory.md',
    },
    {
      id: 'cc-headless',
      name: '10. Script mód (claude -p)',
      displayBadge: 'Headless / Pipe',
      category: 'Automatizálás',
      origin: 'Nem-interaktív CLI & .sh',
      shortDesc: 'Claude Code futtatása .sh scriptből, pipe-pal vagy CI/CD folyamatból',
      summary:
        'A "-p" (print / headless) kapcsolóval a Claude Code nem nyit interaktív felületet: feldolgozza a bemenetet (akár pipe-ból, pl. git diff), kiírja a választ a stdout-ra és kilép! Így saját macOS .sh scriptjeidbe is beépítheted.',
      syntax: 'claude -p "kérés"   vagy   parancs | claude -p "kérés"',
      defaultTemplate: 'git diff | claude -p "Írj rövid, magyar nyelvű git commit üzenetet ehhez a diffhez"',
      modifiers: [
        {
          code: 'claude -p',
          title: 'Egyszeri kérdés scriptből',
          desc: 'Lefut, kiírja a választ és kilép — tökéletes automatizáláshoz.',
          insertTemplate: 'claude -p "Ellenőrizd a js/simulator.js fájlt hibákra és írj rövid összefoglalót"',
        },
        {
          code: 'Pipe (|)',
          title: 'Más parancs kimenetének elemzése',
          desc: 'Pl. git diff, hibanapló vagy teszt kimenet átadása közvetlenül Claude-nak.',
          insertTemplate: 'git diff | claude -p "Írj rövid, magyar nyelvű git commit üzenetet ehhez a diffhez"',
        },
        {
          code: 'JSON kimenet',
          title: 'Géppel feldolgozható válasz (--output-format json)',
          desc: 'Automatizált scriptekhez vagy CI pipeline-okhoz strukturált JSON kimenet.',
          insertTemplate: 'claude -p "Listázd a TODO kommenteket" --output-format json',
        },
      ],
      examples: [
        'git diff | claude -p "Írj rövid, magyar nyelvű git commit üzenetet ehhez a diffhez"',
        'claude -p "Ellenőrizd a js/simulator.js fájlt hibákra"',
        'claude -p "Listázd a TODO kommenteket" --output-format json',
      ],
      tips: [
        'Szuper kapcsolat a macOS Terminál ággal: bármilyen macOS parancs (pl. find, git diff, cat) kimenetét rá tudod kötni pipe-pal a "claude -p"-re!',
      ],
      simType: 'cc-headless',
      exportFilename: 'claude-headless.sh',
    },
    {
      id: 'cc-settings',
      name: '11. Jogosultság & .claude/',
      displayBadge: 'settings.json / MCP / Hooks',
      category: 'Automatizálás',
      origin: 'Konfiguráció & Biztonság',
      shortDesc: 'Engedélyezési szabályok (.claude/settings.json), egyéni parancsok, Hooks és MCP',
      summary:
        'A projekt gyökerében lévő ".claude/" mappában állíthatod be a csapatra érvényes jogosultságokat (allow/deny listák), egyéni slash parancsokat (.claude/commands/*.md), életciklus hookokat és MCP szervereket.',
      syntax: '.claude/settings.json  |  .claude/commands/*.md  |  ~/.claude/settings.json',
      defaultTemplate: 'config: .claude/settings.json jogosultságok és allow/deny lista',
      modifiers: [
        {
          code: 'settings.json',
          title: 'Engedélyezett és tiltott parancsok (allow / deny)',
          desc: 'Beállíthatod, hogy pl. git diff és pytest kérdés nélkül fusson, míg rm -rf tiltott legyen.',
          insertTemplate: 'config: .claude/settings.json jogosultságok és allow/deny lista',
        },
        {
          code: 'Egyéni /parancs',
          title: 'Saját slash parancs létrehozása (.claude/commands/)',
          desc: 'Egy Markdown fájl a .claude/commands/review.md helyen azonnal "/review" paranccsá válik!',
          insertTemplate: 'config: .claude/commands/review.md egyéni /review parancs létrehozása',
        },
        {
          code: 'MCP szerver',
          title: 'Külső eszközök bekötése (claude mcp add)',
          desc: 'Adatbázisok, GitHub, Jira vagy böngésző eszközök csatlakoztatása.',
          insertTemplate: 'claude mcp add sajat-eszkoz -- npx -y @modelcontextprotocol/server-filesystem .',
        },
      ],
      examples: [
        'config: .claude/settings.json jogosultságok és allow/deny lista',
        'config: .claude/commands/review.md egyéni /review parancs létrehozása',
        'claude mcp add sajat-eszkoz -- npx -y @modelcontextprotocol/server-filesystem .',
      ],
      tips: [
        'A ".claude/settings.local.json" a csak saját gépedre vonatkozó beállításoknak való (tedd .gitignore-ba!).',
        'A ".claude/settings.json" viszont mehet Git-be, hogy az egész csapat azonos biztonsági szabályokkal dolgozzon.',
      ],
      simType: 'cc-settings',
      exportFilename: 'settings.json',
    },
  ];

  MacSim.getClaudeTopic = function (idOrName) {
    return (
      MacSim.CLAUDE_TOPICS.find(
        (t) =>
          t.id === idOrName ||
          t.name.toLowerCase() === String(idOrName || '').toLowerCase()
      ) || null
    );
  };
})(window);
