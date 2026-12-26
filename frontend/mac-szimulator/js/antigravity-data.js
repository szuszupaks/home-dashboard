(function (global) {
  'use strict';

  const MacSim = (global.MacSim = global.MacSim || {});

  /**
   * Antigravity IDE, App & CLI oktató katalógus (magyar nyelven).
   * A hivatalos Antigravity dokumentáció és testreszabási rendszer alapján.
   */
  MacSim.AGY_TOPICS = [
    {
      id: 'dev-lifecycle',
      name: '1. Fejlesztési ciklus',
      displayBadge: 'Ötlet → Kész kód',
      category: 'Fejlesztés alapjai',
      origin: 'Alapok (5 lépés)',
      shortDesc: 'Hogyan épül fel egy feladat elejétől a végéig Antigravity IDE-vel?',
      summary:
        'A sikeres szoftverfejlesztés nem egyetlen óriási kérésből áll, hanem 5 tiszta, ismételhető lépésből: (1) Ötlet tisztázása → (2) Tervezés → (3) Kis lépéses megvalósítás → (4) Tesztelés & ellenőrzés → (5) Git mentés (commit). Kattints bármelyik fázisra lent, és nézd meg a jobb oldalon, pontosan mi történik benne!',
      syntax: '1. /grill-me → 2. /plan → 3. Agent / ⌘+I → 4. Teszt & /browser → 5. git commit',
      defaultTemplate: 'fázis: 1. Ötlet → 2. Terv (/plan) → 3. Kód → 4. Teszt → 5. Git mentés',
      modifiers: [
        {
          code: '1. Tisztázás',
          title: 'Mit és miért építünk? (/grill-me)',
          desc: 'Mielőtt kódot írnál, tisztázd a célt, bemenetet, kimenetet és a kivételeket.',
          insertTemplate: 'fázis: 1. Tisztázás — /grill-me a követelmények és peremesetek megbeszéléséhez',
        },
        {
          code: '2. Tervezés',
          title: 'Mely fájlok változnak? (/plan)',
          desc: 'Átlátható terv készül fájlokkal és lépésekkel — még egyetlen fájl sem módosult.',
          insertTemplate: 'fázis: 2. Tervezés — /plan jóváhagyható terv készítése kódolás előtt',
        },
        {
          code: '3. Kódolás',
          title: 'Kis, átlátható lépésekben (Agent / ⌘+I / Tab)',
          desc: 'Egyszerre egy jól körülhatárolt funkciót készíts, majd nézd meg a diffet!',
          insertTemplate: 'fázis: 3. Kódolás — kis lépésekben történő implementáció Visual Diff ellenőrzéssel',
        },
        {
          code: '4. Tesztelés',
          title: 'Valóban működik? (Tesztek + /browser)',
          desc: 'Automatikus teszt (node/pytest) + élő próba a böngészőben vagy terminálban.',
          insertTemplate: 'fázis: 4. Tesztelés — automatikus teszt + /browser vizuális ellenőrzés',
        },
        {
          code: '5. Git mentés',
          title: 'Stabil állapot rögzítése (git commit)',
          desc: 'Ha minden zöld, mentsd el Git-ben! Így a következő funkciónál bármikor visszatérhetsz ide.',
          insertTemplate: 'fázis: 5. Git mentés — git status, git diff, git commit tiszta mérföldkőhöz',
        },
      ],
      examples: [
        'fázis: 1. Ötlet → 2. Terv (/plan) → 3. Kód → 4. Teszt → 5. Git mentés',
        'fázis: 2. Tervezés — /plan jóváhagyható terv készítése kódolás előtt',
        'fázis: 4. Tesztelés — automatikus teszt + /browser vizuális ellenőrzés',
        'fázis: 5. Git mentés — git status, git diff, git commit tiszta mérföldkőhöz',
      ],
      tips: [
        'Aranyszabály: Soha ne kérj egyszerre 10 nagy funkciót egy üzenetben! 1 funkció → teszt → git commit → következő funkció.',
        'Ha egy módosítás közben valami félremegy, a tiszta Git állapotból 1 másodperc alatt vissza tudsz lépni.',
      ],
      simType: 'dev-lifecycle',
      exportFilename: 'fejlesztesi-ciklus-checklist.md',
    },
    {
      id: 'dev-architecture',
      name: '2. Projekt architektúra',
      displayBadge: 'Adat / Logika / UI',
      category: 'Fejlesztés alapjai',
      origin: 'Alapok (Rétegek)',
      shortDesc: 'Miért van több fájlra bontva egy program? (Saját projektünk példáján!)',
      summary:
        'A jó szoftver "felelősségi körökre" (Separation of Concerns) van bontva: külön fájlban van a szerkezet (HTML), a kinézet (CSS), az adat (katalógus), az üzleti logika (szimulátor motor) és a felület-vezérlés (UI). Így egy réteg módosítása nem töri el a többit, és a logika önmagában is tesztelhető!',
      syntax: 'Szerkezet (HTML) + Kinézet (CSS) + Adat (JSON/JS) + Logika (Motor) + Vezérlés (UI)',
      defaultTemplate: 'arch: Adat (commands.js) → Logika (simulator.js) → Felület (app.js + HTML/CSS)',
      modifiers: [
        {
          code: 'Szerkezet (HTML)',
          title: 'index.html — Csak a váz és a tartalom',
          desc: 'Szemantikus elemek (header, main, section, button, form), logika és stílus nélkül.',
          insertTemplate: 'arch: Szerkezet réteg (index.html) — szemantikus váz és akadálymentesség',
        },
        {
          code: 'Kinézet (CSS)',
          title: 'styles.css — Design tokenek, témák, elrendezés',
          desc: 'Színek (--bg-surface, --accent), sötét/világos mód és reszponzív grid elrendezés.',
          insertTemplate: 'arch: Kinézet réteg (styles.css) — CSS változók és 3 oszlopos grid',
        },
        {
          code: 'Adat réteg',
          title: 'commands.js / antigravity-data.js — Tiszta adatleírás',
          desc: 'Új parancs vagy lecke hozzáadásához elég adatot felvenni, nem kell a UI kódot átírni!',
          insertTemplate: 'arch: Adat réteg (commands.js) — bővíthető parancs- és lecke-katalógus',
        },
        {
          code: 'Üzleti logika',
          title: 'simulator.js — Tiszta, DOM nélküli motor',
          desc: 'Bemenetből kimenetet számol böngésző nélkül is → ezért tudjuk Node-dal 1 másodperc alatt tesztelni!',
          insertTemplate: 'arch: Logika réteg (simulator.js) — tiszta, automatikusan tesztelhető motor',
        },
        {
          code: 'UI vezérlés',
          title: 'app.js — Összeköti a felhasználót a motorral',
          desc: 'Figyeli a gépelést/kattintást, meghívja a motort, és kirajzolja az eredményt a képernyőre.',
          insertTemplate: 'arch: UI vezérlés (app.js) — eseménykezelés, állapot és DOM frissítés',
        },
      ],
      examples: [
        'arch: Adat (commands.js) → Logika (simulator.js) → Felület (app.js + HTML/CSS)',
        'arch: Logika réteg (simulator.js) — tiszta, automatikusan tesztelhető motor',
        'arch: Adat réteg (commands.js) — bővíthető parancs- és lecke-katalógus',
      ],
      tips: [
        'Ha a logikát (pl. számítások, fájlrendszer szimuláció) külön fájlban tartod a gomboktól és HTML-től, akkor az AI sokkal könnyebben és hibamentesebben tudja tesztelni!',
        'Kérj nyugodtan új funkciónál is tiszta szétválasztást: "A számítási logikát külön, tesztelhető modulba tedd!"',
      ],
      simType: 'dev-architecture',
      exportFilename: 'architektura-alapok.md',
    },
    {
      id: 'dev-context',
      name: '3. Kontextus & Memória',
      displayBadge: 'Mit lát az AI?',
      category: 'Fejlesztés alapjai',
      origin: 'Alapok (AI működése)',
      shortDesc: 'Hogyan "látja" az AI a kódbázisodat, mi a kontextusablak és miért fontos?',
      summary:
        'Az AI nem "emlékszik" varázsütésre minden fájlra a gépeden: minden válaszát az aktuális kontextusablak (szabályok + nyitott/@említett fájlok + eddigi beszélgetés + eszköz-kimenetek) alapján számítja ki. Ha túl sok felesleges zaj kerül bele, lassul és pontatlanabb lesz — ekkor segít a @fájl, a /compact vagy egy új beszélgetés!',
      syntax: 'Kontextus = Szabályok (GEMINI.md) + @fájlok + Beszélgetés + Eszköz kimenetek',
      defaultTemplate: 'kontextus: Mit lát az AI egy válasz generálásakor?',
      modifiers: [
        {
          code: 'Pontos fókusz (@)',
          title: 'Csatolj konkrét fájlokat @fájl említéssel',
          desc: 'Így nem kell 20 fájlt feleslegesen végigolvasnia — pontosan a lényeget látja.',
          insertTemplate: 'kontextus: Pontos fókusz @js/simulator.js csatolásával (alacsony zaj)',
        },
        {
          code: 'Tömörítés (/compact)',
          title: 'Hosszú beszélgetés tisztítása',
          desc: 'Ha már 30+ üzenetnél tartotok és a téma lezárult, a /compact összefoglalja a lényeget.',
          insertTemplate: 'kontextus: /compact futtatása — 82% → 20% kontextus felszabadítás',
        },
        {
          code: 'Új beszélgetés',
          title: 'Tiszta lap teljesen új feladathoz',
          desc: 'Ha új funkcióba kezdesz, egy új chat sokkal tisztább (a GEMINI.md szabályaid ettől még megmaradnak!).',
          insertTemplate: 'kontextus: Új beszélgetés indítása — tiszta kontextus + GEMINI.md szabályok',
        },
        {
          code: 'Tartós memória',
          title: 'GEMINI.md & /learn — ami minden chatben megmarad',
          desc: 'A csevegés lezárulhat, de a szabályfájlok és skillek minden új beszélgetésben betöltődnek.',
          insertTemplate: 'kontextus: Tartós projekt-tudás GEMINI.md és .agents/skills/ fájlokban',
        },
      ],
      examples: [
        'kontextus: Mit lát az AI egy válasz generálásakor?',
        'kontextus: Pontos fókusz @js/simulator.js csatolásával (alacsony zaj)',
        'kontextus: /compact futtatása — 82% → 20% kontextus felszabadítás',
        'kontextus: Tartós projekt-tudás GEMINI.md és .agents/skills/ fájlokban',
      ],
      tips: [
        'Ha azt veszed észre, hogy egy nagyon hosszú chatben az AI elfelejt egy korábbi részletet, használj /compact-ot vagy nyiss új beszélgetést!',
        'Ami minden egyes feladatnál fontos (pl. nyelv, keretrendszer, macOS BSD), azt tedd GEMINI.md-be vagy /learn-nel mentsd el.',
      ],
      simType: 'dev-context',
      exportFilename: 'kontextus-es-memoria.md',
    },
    {
      id: 'dev-prompting',
      name: '4. Jó prompt írás',
      displayBadge: 'Rossz vs. Jó kérés',
      category: 'Fejlesztés alapjai',
      origin: 'Alapok (Kommunikáció)',
      shortDesc: 'A 4 elemű fejlesztői prompt képlet, amivel elsőre pontos kódot kapsz',
      summary:
        'A homályos kérés ("csináld meg jobbra") találgatáshoz vezet. Egy erős fejlesztői prompt 4 rövid elemből áll: (1) Mit szeretnél (Cél), (2) Hol (@fájl), (3) Milyen korlátokkal (pl. offline, macOS BSD), (4) Honnan tudjuk, hogy kész (Elfogadási feltétel / teszt).',
      syntax: '[Cél] + [Hol: @fájl] + [Korlátok] + [Ellenőrzés / Elvárt eredmény]',
      defaultTemplate: 'prompt: Rossz vs. Jó fejlesztői kérés összehasonlítása',
      modifiers: [
        {
          code: 'Új funkció',
          title: 'Pontos funkció-kérés minta',
          desc: 'Megmondja hol, mit csináljon, milyen korlátokkal és hogyan ellenőrizze.',
          insertTemplate: 'prompt: @js/app.js Adj hozzá egy Export JSON gombot a fejlécbe. Külső könyvtár nélkül működjön offline is, és teszteld az import/export kört.',
        },
        {
          code: 'Hibajelentés',
          title: 'Jó bug-riport minta (Mit vártam vs. Mit kaptam)',
          desc: 'Pontos reprodukciós lépések + hibaüzenet = 5× gyorsabb javítás.',
          insertTemplate: 'prompt: @js/simulator.js Hiba: "mkdir -m 700 a/b" esetén a közbenső "a" mappa is 700 lett. Elvárt: "a" legyen 755, csak "b" legyen 700.',
        },
        {
          code: 'Magyarázat kérés',
          title: 'Kód megértése lépésről lépésre',
          desc: 'Kérhetsz vizuális példát, folyamatleírást vagy "miért így van megírva?" magyarázatot.',
          insertTemplate: 'prompt: @js/simulator.js Magyarázd el magyarul, soronkénti példával, hogyan működik a previewCommand függvény.',
        },
      ],
      examples: [
        'prompt: Rossz vs. Jó fejlesztői kérés összehasonlítása',
        'prompt: @js/app.js Adj hozzá egy Export JSON gombot külső könyvtár nélkül',
        'prompt: @js/simulator.js Hiba: mit vártam vs. mit kaptam + elvárt viselkedés',
      ],
      tips: [
        'Mindig mondd meg, mit NE csináljon (pl. "ne írd át a stílusokat", "ne telepíts külső csomagot") — ez megelőzi a nem kívánt mellékhatásokat!',
        'Kérhetsz az ügynöktől előbb 2-3 opciót is: "Mielőtt kódolsz, írj 2 megoldási javaslatot előnyökkel/hátrányokkal!"',
      ],
      simType: 'dev-prompting',
      exportFilename: 'jo-prompt-sablonok.md',
    },
    {
      id: 'dev-diff',
      name: '5. Diff & Kódellenőrzés',
      displayBadge: 'Code Review alapok',
      category: 'Fejlesztés alapjai',
      origin: 'Alapok (Minőség)',
      shortDesc: 'Hogyan olvasd a piros/zöld változtatásokat és mit ellenőrizz elfogadás előtt?',
      summary:
        'Amikor az AI (vagy te) módosít egy fájlt, a diff pontosan megmutatja, mi törlődött (piros "-") és mi került be (zöld "+"). Nem kell minden karaktert fejből tudnod ahhoz, hogy jó review-t csinálj — elég 4 kulcsdologra figyelned!',
      syntax: 'Piros (-) = törölt sor  |  Zöld (+) = új sor  |  Fehér = változatlan környezet',
      defaultTemplate: 'diff: Hogyan ellenőrizz egy AI kódmódosítást 4 lépésben?',
      modifiers: [
        {
          code: '1. Hatáskör',
          title: 'Csak ahhoz nyúlt, amit kértél?',
          desc: 'Ha egy kis javítás közben 50 másik sor is piros lett, kérdezz rá vagy utasítsd el!',
          insertTemplate: 'diff: 1. Hatáskör ellenőrzése — csak a kért fájl és függvény változott?',
        },
        {
          code: '2. Peremesetek',
          title: 'Üres bemenet, szóköz, hibás adat',
          desc: 'Mi történik, ha a mező üres, szóköz van a fájlnévben, vagy a fájl nem létezik?',
          insertTemplate: 'diff: 2. Peremesetek ellenőrzése — üres string, szóköz, hiányzó fájl',
        },
        {
          code: '3. Biztonság',
          title: 'Titkos kulcsok, HTML escape, veszélyes parancs',
          desc: 'Soha ne kerüljön jelszó/API kulcs a kódba, és a felhasználói szöveget mindig escape-eld!',
          insertTemplate: 'diff: 3. Biztonság ellenőrzése — nincs API kulcs, van escapeHtml()',
        },
        {
          code: '4. Olvashatóság',
          title: 'Érted, mit csinál a függvény?',
          desc: 'Ha valami túl bonyolult, kérj tőle egyszerűsítést vagy magyarázatot!',
          insertTemplate: 'diff: 4. Olvashatóság — tiszta nevek, rövid függvények, érthető logika',
        },
      ],
      examples: [
        'diff: Hogyan ellenőrizz egy AI kódmódosítást 4 lépésben?',
        'diff: 2. Peremesetek ellenőrzése — üres string, szóköz, hiányzó fájl',
        'diff: 3. Biztonság ellenőrzése — nincs API kulcs, van escapeHtml()',
      ],
      tips: [
        'Ha egy diffben nem értesz egy zöld sort, jelöld ki és nyomj ⌘+I-t: "Magyarázd el ezt a 3 sort magyarul!"',
        'Terminálban a "git diff" bármikor megmutatja az összes még nem commitolt módosításodat.',
      ],
      simType: 'dev-diff',
      exportFilename: 'code-review-checklist.md',
    },
    {
      id: 'dev-debugging',
      name: '6. Hibakeresés (Debug)',
      displayBadge: 'Gyökérok keresés',
      category: 'Fejlesztés alapjai',
      origin: 'Alapok (Hibaelhárítás)',
      shortDesc: 'Hogyan találd meg és javítsd ki szisztematikusan a hibákat pánik nélkül?',
      summary:
        'A hibakeresés tudomány, nem találgatás. Mindig 5 lépésben haladj: (1) Pontos reprodukálás → (2) Hibaüzenet & sor elolvasása (pl. @terminal vagy Böngésző Konzol) → (3) Gyökérok (root cause) megkeresése → (4) Minimális javítás → (5) Teszt írása, hogy soha többé ne jöjjön vissza!',
      syntax: 'Reprodukálás → Hibaüzenet (@terminal / Console) → Gyökérok → Javítás → Teszt',
      defaultTemplate: 'debug: 5 lépéses hibakeresési módszer hibaüzenettől a javításig',
      modifiers: [
        {
          code: '1. Hibaüzenet',
          title: 'Olvasd el az ELSŐ piros sort és a fájlnév:sorszám adatot!',
          desc: 'Pl. TypeError: Cannot read properties of null (app.js:42) — pontosan megmondja, hol tört el.',
          insertTemplate: 'debug: 1. Hibaüzenet elemzése — TypeError / ReferenceError + fájlnév és sorszám',
        },
        {
          code: '2. Reprodukálás',
          title: 'Melyik pontos kattintás vagy parancs váltja ki?',
          desc: 'Amíg nem tudod megismételni a hibát, nem tudod biztosan ellenőrizni a javítást sem.',
          insertTemplate: 'debug: 2. Reprodukálás — minimális lépéssor a hiba előidézéséhez',
        },
        {
          code: '3. Gyökérok',
          title: 'Ne a tünetet fedd el, az okot javítsd!',
          desc: 'Pl. ne csak try/catch-csel nyeld el a hibát, hanem derítsd ki, miért lett null az elem.',
          insertTemplate: 'debug: 3. Gyökérok feltárása — miért lett null / undefined az érték?',
        },
        {
          code: '4. Regressziós teszt',
          title: 'Írj 1 tesztet kifejezetten erre a hibára',
          desc: 'Így a jövőben egyetlen módosítás sem hozza vissza észrevétlenül ugyanazt a bugot.',
          insertTemplate: 'debug: 4. Regressziós teszt hozzáadása a javítás mellé',
        },
      ],
      examples: [
        'debug: 5 lépéses hibakeresési módszer hibaüzenettől a javításig',
        'debug: 1. Hibaüzenet elemzése — TypeError / ReferenceError + fájlnév és sorszám',
        'debug: 3. Gyökérok feltárása — miért lett null / undefined az érték?',
      ],
      tips: [
        'Böngészős webes projektnél macOS-en nyomj ⌥ + ⌘ + I (Option+Cmd+I) kombinációt a Chrome/Safari DevTools Konzol megnyitásához!',
        'Antigravity-ben egyszerűen írd be: "@terminal Elemezd ezt a hibát és mutasd meg a gyökérokát javítás előtt!"',
      ],
      simType: 'dev-debugging',
      exportFilename: 'debugging-utmutato.md',
    },
    {
      id: 'dev-testing-git',
      name: '7. Tesztelés & Git háló',
      displayBadge: 'pytest / node / git',
      category: 'Fejlesztés alapjai',
      origin: 'Alapok (Biztonsági háló)',
      shortDesc: 'A két legfontosabb védőháló AI-fejlesztésnél: automatikus tesztek + Git verziókezelés',
      summary:
        'A tesztek megvédik a kódot attól, hogy egy új funkció elrontson egy korábbit (regresszió). A Git pedig "időgépet" ad a projektedhez: minden stabil állapotot elmenthetsz (commit), összehasonlíthatsz (diff), kísérletezhetsz külön ágon (branch), és bármikor visszaléphetsz!',
      syntax: 'Teszt: pytest / node --check  |  Git: git status / git diff / git commit / git restore',
      defaultTemplate: 'git+teszt: Mindennapi biztonságos munkafolyamat (Git + Tesztek)',
      modifiers: [
        {
          code: 'Unit teszt',
          title: 'Gyors, automatikus logika-ellenőrzés (pytest / node)',
          desc: '1 másodperc alatt lefuttat 10-100 ellenőrzést — rögtön szól, ha valami eltört.',
          insertTemplate: 'git+teszt: Unit tesztek futtatása (pytest / node assert) minden módosítás után',
        },
        {
          code: 'git status & diff',
          title: 'Mit módosítottam eddig?',
          desc: 'Commit előtt mindig nézd meg, mely fájlok változtak és pontosan mi került beléjük.',
          insertTemplate: 'git+teszt: git status && git diff — változások áttekintése mentés előtt',
        },
        {
          code: 'git commit',
          title: 'Mérföldkő mentése érthető üzenettel',
          desc: 'Pl. git add . && git commit -m "find parancs hozzáadva" — bármikor visszatérhetsz ide.',
          insertTemplate: 'git+teszt: git add . && git commit -m "Új funkció tesztelve" — biztos mentési pont',
        },
        {
          code: 'Branch & Restore',
          title: 'Kísérletezés külön ágon és gyors visszaállítás',
          desc: 'git checkout -b kiserlet → nyugodtan próbálkozhatsz; git restore fajl → visszaállítja a fájlt.',
          insertTemplate: 'git+teszt: git checkout -b uj-funkcio — biztonságos kísérleti ág létrehozása',
        },
      ],
      examples: [
        'git+teszt: Mindennapi biztonságos munkafolyamat (Git + Tesztek)',
        'git+teszt: git status && git diff — változások áttekintése mentés előtt',
        'git+teszt: git checkout -b uj-funkcio — biztonságos kísérleti ág létrehozása',
      ],
      tips: [
        'Nagyobb AI átalakítás előtt mindig csinálj egy "git commit"-ot — ha nem tetszik az irány, 1 paranccsal visszaugrasz a tiszta állapotba!',
        'Kérheted az Antigravity ügynököt is: "Írj unit tesztet az új funkcióhoz és futtasd le!"',
      ],
      simType: 'dev-testing-git',
      exportFilename: 'git-es-teszt-puska.sh',
    },
    {
      id: 'tab',
      name: 'Tab',
      displayBadge: 'Tab / ⌘→',
      category: 'IDE & Billentyűk',
      origin: 'Antigravity IDE (Passzív AI)',
      shortDesc: 'Kontextus-tudatos kódkiegészítés, Supercomplete, Tab to Jump & Import',
      summary:
        'Egyetlen billentyűvel működő, környezetfüggő kiegészítés az editorban. Figyeli a nyitott füleket, a környező kódot és a terminál kimenetét is. A Supercomplete nagyobb diff-eket (törlésekkel együtt) is ajánl, a Tab to Jump pedig a következő szerkesztési pontra ugrat.',
      syntax: 'Tab (elfogadás) | ⌘ + → (szavanként) | Esc (elvetés)',
      defaultTemplate: 'Tab # Supercomplete + Tab to Import elfogadása',
      shortcuts: [
        { keys: 'Tab', label: 'Teljes javaslat elfogadása / ugrás (Tab to Jump)' },
        { keys: '⌘ + →', label: 'Szavankénti elfogadás (macOS)' },
        { keys: 'Esc', label: 'Javaslat elvetése' },
      ],
      modifiers: [
        {
          code: 'Autocomplete',
          title: 'Sorvégi kódkiegészítés a kurzornál',
          desc: 'Halvány szellemszövegként (ghost text) mutatja a következő sort vagy blokkot.',
          insertTemplate: 'Tab # Autocomplete elfogadása a kurzornál',
        },
        {
          code: 'Supercomplete',
          title: 'Többsoros diff javaslat lebegő ablakban',
          desc: 'Akár meglévő sorok átírását és törlését is egy lépésben felajánlja.',
          insertTemplate: 'Tab # Supercomplete diff alkalmazása',
        },
        {
          code: 'Tab to Jump',
          title: 'Ugrás a következő logikai szerkesztési pontra',
          desc: 'Ha átneveztél egy mezőt, a Tab odaugrik a következő helyre, ahol frissíteni kell.',
          insertTemplate: 'Tab # Ugrás a következő hivatkozáshoz (Tab to Jump)',
        },
        {
          code: 'Tab to Import',
          title: 'Automatikus import beszúrása',
          desc: 'Új modul használatakor automatikusan felteszi a hiányzó import sort a fájl tetejére.',
          insertTemplate: 'Tab # Hiányzó import automatikus hozzáadása',
        },
      ],
      examples: [
        'Tab # Autocomplete elfogadása a kurzornál',
        'Tab # Supercomplete diff alkalmazása',
        '⌘+→ # Csak a következő szó elfogadása',
        'Tab # Hiányzó import automatikus hozzáadása',
      ],
      tips: [
        'Ha csak a javaslat eleje jó, macOS-en használd a ⌘ + → kombinációt — így szavanként fogadod el a kódot.',
        'A Tab to Import megspórolja, hogy felgörgesd a fájlt az import blokkhoz.',
        'Nagyobb, több fájlt érintő átírásoknál válts inkább Sidebar Agent módra vagy ⌘+I parancsra.',
      ],
      simType: 'editor-tab',
      exportFilename: 'antigravity-tab-puska.md',
    },
    {
      id: 'inline-cmd',
      name: '⌘+I',
      displayBadge: 'Inline Command',
      category: 'IDE & Billentyűk',
      origin: 'Antigravity IDE (Célzott szerkesztés)',
      shortDesc: 'Kijelölt kódrészlet gyors átírása, refaktorálása vagy generálása helyben',
      summary:
        'A leggyorsabb módja egyetlen függvény vagy kijelölt kódblokk módosításának anélkül, hogy elhagynád az editort. Kijelöléssel csak a kijelölt részt módosítja; kijelölés nélkül új kódot generál a kurzornál. Piros/zöld inline diff-ben hagyhatod jóvá.',
      syntax: '⌘+I <utasítás a kijelölt kódra vagy kurzorra>',
      defaultTemplate: '⌘+I Írd át async/await formára és adj hozzá hibakezelést',
      shortcuts: [
        { keys: '⌘ + I', label: 'Inline parancs megnyitása (macOS)' },
        { keys: 'Enter', label: 'Kódmódosítás generálása' },
        { keys: 'Esc', label: 'Elvetés' },
      ],
      modifiers: [
        {
          code: 'Refaktor',
          title: 'Kijelölt blokk tisztítása / modernizálása',
          desc: 'Csak a kijelölt függvényt alakítja át, a fájl többi részét érintetlenül hagyja.',
          insertTemplate: '⌘+I Írd át async/await formára és adj hozzá hibakezelést',
        },
        {
          code: 'Dokumentálás',
          title: 'JSDoc / docstring és kommentek készítése',
          desc: 'Kijelölt függvény fölé pontos paraméter- és visszatérési leírást ír.',
          insertTemplate: '⌘+I Adj hozzá magyar nyelvű JSDoc dokumentációt',
        },
        {
          code: 'Új kód',
          title: 'Generálás kijelölés nélkül a kurzornál',
          desc: 'Üres soron nyomd meg a ⌘+I-t, és írd le mit generáljon oda.',
          insertTemplate: '⌘+I Készíts egy e-mail validáló függvényt regexszel',
        },
        {
          code: 'Code Lens',
          title: 'Függvény feletti akció gombok',
          desc: 'A függvények fölött megjelenő Refactor / Write Tests / Explain Code gombok is ezt indítják.',
          insertTemplate: '⌘+I Írj egységteszteket ehhez a függvényhez',
        },
      ],
      examples: [
        '⌘+I Írd át async/await formára és adj hozzá hibakezelést',
        '⌘+I Adj hozzá magyar nyelvű JSDoc dokumentációt',
        '⌘+I Magyarázd el röviden, mit csinál ez a ciklus',
        '⌘+I Készíts egy dátumformázó segédfüggvényt',
      ],
      tips: [
        'Mindig jelöld ki pontosan a módosítandó blokkot, mielőtt megnyomod a ⌘+I-t — így az AI nem nyúl más sorokhoz.',
        'Hiba vagy linter figyelmeztetés esetén a Problems panelből is indítható automatikus javítás (Diagnostic Auto-Fix).',
        'Több fájlon átívelő módosításhoz használd inkább a Sidebar Agent-et!',
      ],
      simType: 'editor-inline',
      exportFilename: 'antigravity-inline-pelda.md',
    },
    {
      id: 'slash-plan',
      name: '/plan',
      displayBadge: 'Tervezés',
      category: 'Slash / parancsok',
      origin: 'Antigravity Chat / IDE',
      shortDesc: 'Lépésről lépésre terv készítése jóváhagyással a végrehajtás előtt',
      summary:
        'Komplex feladatoknál előbb megvizsgálja a kódbázist, majd készít egy átlátható, szerkeszthető terv dokumentumot (Artifact). Nem módosít fájlokat addig, amíg át nem nézed és rá nem kattintasz a Proceed (Végrehajtás) gombra!',
      syntax: '/plan [@fájl] <feladat leírása>',
      defaultTemplate: '/plan @index.html @js/app.js Adj hozzá export/import JSON funkciót',
      modifiers: [
        {
          code: '@fájl',
          title: 'Fájl csatolása a tervezéshez',
          desc: 'Pontos fájlokat jelöl ki, amiket a tervezésnél elsőként olvasson be.',
          insertTemplate: '/plan @index.html @js/app.js Adj hozzá export/import JSON funkciót',
        },
        {
          code: 'Architektúra',
          title: 'Új modul vagy funkció megtervezése',
          desc: 'Módosítandó fájlok listáját, adatstruktúrát és ellenőrzési tervet készít.',
          insertTemplate: '/plan Tervezz egy felhasználói beállítások oldalt sötét/világos témával',
        },
        {
          code: 'Refaktor terv',
          title: 'Nagyobb átalakítás biztonságos előkészítése',
          desc: 'Fázisokra bontja a módosításokat, hogy lépésenként ellenőrizhesd.',
          insertTemplate: '/plan Refaktoráld a simulator.js fájlt kisebb modulokra törés nélkül',
        },
      ],
      examples: [
        '/plan @index.html @js/app.js Adj hozzá export/import JSON funkciót',
        '/plan Tervezz egy felhasználói beállítások oldalt',
        '/plan Készíts migrációs tervet a régi API-ról az újra',
      ],
      tips: [
        'Összetett, 3+ fájlt érintő kéréseknél mindig érdemes /plan paranccsal kezdeni — így elkerülöd a félreértéseket.',
        'A terv Artifact-ba közvetlenül is bele tudsz szólni, mielőtt jóváhagyod.',
        'Ha még magad sem döntöttél el minden részletet, kezdd a /grill-me paranccsal!',
      ],
      simType: 'chat-plan',
      exportFilename: 'antigravity-plan-prompt.md',
    },
    {
      id: 'slash-grill',
      name: '/grill-me',
      displayBadge: 'Interjú',
      category: 'Slash / parancsok',
      origin: 'Antigravity Chat / IDE',
      shortDesc: 'Interaktív kikérdezés a tervezési döntések és peremesetek tisztázásához',
      summary:
        'Az ügynök célzott, többválasztós vagy rövid kérdésekkel végigkérdez a követelményekről, peremesetekről és kompromisszumokról, mielőtt egyetlen sor kódot is írna.',
      syntax: '/grill-me <ötlet vagy tervezendő funkció>',
      defaultTemplate: '/grill-me Szeretnék egy macOS backup script generátort készíteni',
      modifiers: [
        {
          code: 'Új projekt',
          title: 'Projektötlet pontosítása indulás előtt',
          desc: 'Segít megtalálni a hiányzó követelményeket és rejtett buktatókat.',
          insertTemplate: '/grill-me Szeretnék egy macOS backup script generátort készíteni',
        },
        {
          code: 'Specifikáció',
          title: 'Meglévő funkció továbbgondolása',
          desc: 'Rákérdez a hibakezelésre, jogosultságokra és UI viselkedésre.',
          insertTemplate: '/grill-me @js/app.js Hogyan bővítsük felhős szinkronizálással?',
        },
      ],
      examples: [
        '/grill-me Szeretnék egy macOS backup script generátort készíteni',
        '/grill-me @js/app.js Hogyan bővítsük felhős szinkronizálással?',
      ],
      tips: [
        'Ideális akkor, amikor tudod a célt, de még több lehetséges megvalósítás közül kell választani.',
        'A kikérdezés végén az ügynök tiszta, közösen elfogadott specifikációt ad.',
      ],
      simType: 'chat-grill',
      exportFilename: 'antigravity-grill-prompt.md',
    },
    {
      id: 'slash-goal',
      name: '/goal',
      displayBadge: 'Hosszú cél',
      category: 'Slash / parancsok',
      origin: 'Antigravity Chat / App',
      shortDesc: 'Extra alapos, kitartó végrehajtás, amíg a cél 100%-ban el nincs érve',
      summary:
        'Hosszabb, összetett (akár éjszakai vagy több iterációs) feladatokhoz ajánlott: az ügynök nem áll meg az első próbálkozásnál, hanem tesztel, javít és addig dolgozik, amíg a kitűzött cél teljes mértékben teljesül.',
      syntax: '/goal <mérhető végcél és elfogadási feltételek>',
      defaultTemplate: '/goal Írj pytest teszteket az összes végponthoz és javíts ki minden hibát, amíg 100%-ban zöldek',
      modifiers: [
        {
          code: 'Teszt-vezérelt',
          title: 'Zöld tesztsorig futó javítás',
          desc: 'Addig iterál, amíg minden automatikus teszt át nem megy.',
          insertTemplate: '/goal Írj pytest teszteket az összes végponthoz és javíts ki minden hibát, amíg 100%-ban zöldek',
        },
        {
          code: 'Migráció',
          title: 'Teljes kódbázis átalakítása ellenőrzéssel',
          desc: 'Végigmegy minden fájlon, buildel és ellenőrzi az eredményt.',
          insertTemplate: '/goal Frissítsd az összes komponenst és ellenőrizd, hogy a build hibamentes',
        },
      ],
      examples: [
        '/goal Írj pytest teszteket az összes végponthoz és javíts ki minden hibát, amíg 100%-ban zöldek',
        '/goal Készíts teljes hibakezelést és verifikáld minden parancs működését',
      ],
      tips: [
        'Mindig adj meg egyértelmű, ellenőrizhető befejezési feltételt (pl. "minden teszt zöld", "0 linter hiba").',
      ],
      simType: 'chat-goal',
      exportFilename: 'antigravity-goal-prompt.md',
    },
    {
      id: 'slash-boost',
      name: '/boost',
      displayBadge: 'Mély elemzés',
      category: 'Slash / parancsok',
      origin: 'Antigravity Chat / IDE',
      shortDesc: 'Mély gondolkodás, több nézőpont és szigorú ellenőrzés nehéz feladatokra',
      summary:
        'Nehéz hibakereséshez, teljesítmény-optimalizáláshoz vagy kritikus refaktorhoz: több szempontból elemzi a problémát, stratégiai tervet készít és szigorúan ellenőrzi a végeredményt.',
      syntax: '/boost <komplex hiba vagy kutatási feladat>',
      defaultTemplate: '/boost @js/simulator.js Auditáld a shell parancs-elemzőt peremesetekre és biztonsági hibákra',
      modifiers: [
        {
          code: 'Audit',
          title: 'Mély kód- és biztonsági vizsgálat',
          desc: 'Peremeseteket, rejtett hibákat és architektúra-gyengeségeket tár fel.',
          insertTemplate: '/boost @js/simulator.js Auditáld a shell parancs-elemzőt peremesetekre és biztonsági hibákra',
        },
        {
          code: 'Debug',
          title: 'Nehezen reprodukálható hiba feltárása',
          desc: 'Több hipotézist állít fel és szisztematikusan kizárja őket.',
          insertTemplate: '/boost Nyomozd ki, miért lassul be a lista 10 000 elem felett',
        },
      ],
      examples: [
        '/boost @js/simulator.js Auditáld a shell parancs-elemzőt peremesetekre és biztonsági hibákra',
        '/boost Tervezd át a szinkronizálást versenyhelyzetek (race condition) nélkül',
      ],
      tips: [
        'Kiválóan működik Gemini 4 Neon (High/Extra) modellel összetett kód-auditokhoz.',
      ],
      simType: 'chat-boost',
      exportFilename: 'antigravity-boost-prompt.md',
    },
    {
      id: 'slash-browser',
      name: '/browser',
      displayBadge: 'Böngésző',
      category: 'Slash / parancsok',
      origin: 'Antigravity Browser Agent',
      shortDesc: 'Élő weboldalak megnyitása, kattintás, űrlapkitöltés és vizuális UI tesztelés',
      summary:
        'Elindítja a dedikált böngésző ügynököt (Chrome DevTools-on keresztül), amely megnyitja a helyi (localhost) vagy külső weboldalt, kattint, görget, űrlapot tölt ki és vizuálisan ellenőrzi az oldalt.',
      syntax: '/browser <URL vagy webes művelet>',
      defaultTemplate: '/browser Nyisd meg a http://localhost:8000 oldalt és teszteld a mkdir -p most előnézetet',
      modifiers: [
        {
          code: 'Localhost teszt',
          title: 'Helyi webalkalmazás élő kipróbálása',
          desc: 'Megnyitja a fejlesztői szerveredet és végigkattintja a fő funkciókat.',
          insertTemplate: '/browser Nyisd meg a http://localhost:8000 oldalt és teszteld a mkdir -p most előnézetet',
        },
        {
          code: 'UI ellenőrzés',
          title: 'Képernyőkép és elrendezés vizsgálata',
          desc: 'Ellenőrzi a sötét/világos témát, reszponzivitást és konzolhibákat.',
          insertTemplate: '/browser Ellenőrizd a weboldalon, hogy van-e konzolhiba vagy elcsúszott gomb',
        },
      ],
      examples: [
        '/browser Nyisd meg a http://localhost:8000 oldalt és teszteld a mkdir -p most előnézetet',
        '/browser Nézd meg mobilos nézetben a felületet és jelezd a hibákat',
      ],
      tips: [
        'Beállításokban (Browser Allowlist) szabályozhatod, mely domaineket érheti el a böngésző ügynök.',
        'CAPTCHA vagy belépési fal esetén az ügynök megáll és átadja neked az irányítást.',
      ],
      simType: 'browser-agent',
      exportFilename: 'antigravity-browser-prompt.md',
    },
    {
      id: 'slash-learn',
      name: '/learn',
      displayBadge: 'Megjegyzés',
      category: 'Slash / parancsok',
      origin: 'Antigravity Memória & Szabályok',
      shortDesc: 'Tanult szabály, nyelv vagy projekt-szokás tartós elmentése',
      summary:
        'Ha kijavítottad az ügynököt, vagy szeretnéd, hogy a jövőbeli beszélgetésekben is automatikusan kövessen egy szokást (pl. mindig magyarul válaszoljon, mindig BSD macOS kapcsolókat használjon), a /learn elmenti ezt tartósan.',
      syntax: '/learn <megjegyzendő szabály vagy munkafolyamat>',
      defaultTemplate: '/learn Mindig magyarul válaszolj, és macOS BSD parancsokat (pl. mkdir -p, find .) használj Linuxos GNU kapcsolók helyett',
      modifiers: [
        {
          code: 'Nyelv & stílus',
          title: 'Kommunikációs preferencia rögzítése',
          desc: 'Minden jövőbeli beszélgetésben érvényes lesz.',
          insertTemplate: '/learn Mindig magyarul válaszolj, és macOS BSD parancsokat használj',
        },
        {
          code: 'Projekt szokás',
          title: 'Kódolási vagy build szabály mentése',
          desc: 'Pl. tesztelés parancsa, tilos fájlok vagy elnevezési konvenciók.',
          insertTemplate: '/learn Futtasd mindig a node --check ellenőrzést minden JS módosítás után',
        },
      ],
      examples: [
        '/learn Mindig magyarul válaszolj, és macOS BSD parancsokat használj',
        '/learn Soha ne használj külső CDN-t, az alkalmazás működjön 100%-ban offline',
      ],
      tips: [
        'Kiváló módja annak, hogy ne kelljen minden új beszélgetés elején elismételni ugyanazokat az alapelveket!',
      ],
      simType: 'chat-learn',
      exportFilename: 'antigravity-learn-szabaly.md',
    },
    {
      id: 'slash-schedule',
      name: '/schedule',
      displayBadge: 'Időzítő / Cron',
      category: 'Slash / parancsok',
      origin: 'Antigravity Scheduled Tasks',
      shortDesc: 'Ismétlődő háttérfeladat (cron) vagy egyszeri időzítő beállítása',
      summary:
        'Beállíthatsz az Antigravity Appban egyszeri időzítőt (pl. 30 perc múlva ellenőrizd a buildet) vagy rendszeres cron automatizmust (pl. minden hétfő reggel készíts összefoglalót).',
      syntax: '/schedule <mikor / gyakoriság> <feladat>',
      defaultTemplate: '/schedule Minden hétfőn reggel 9-kor ellenőrizd a projekt függőségeit és készíts összefoglalót',
      modifiers: [
        {
          code: 'Heti riport',
          title: 'Ismétlődő cron automatizmus',
          desc: 'A bal oldali Scheduled Tasks menüben bármikor megtekinthető vagy törölhető.',
          insertTemplate: '/schedule Minden hétfőn reggel 9-kor ellenőrizd a projekt függőségeit és készíts összefoglalót',
        },
        {
          code: 'Egyszeri timer',
          title: 'Késleltetett emlékeztető / ellenőrzés',
          desc: 'Egyszer fut le a megadott idő múlva, majd leáll.',
          insertTemplate: '/schedule 15 perc múlva ellenőrizd a háttérben futó tesztek eredményét',
        },
      ],
      examples: [
        '/schedule Minden hétfőn reggel 9-kor ellenőrizd a projekt függőségeit',
        '/schedule 15 perc múlva ellenőrizd a háttérben futó tesztek eredményét',
      ],
      tips: [
        'Az Antigravity App bal oldali Scheduled Tasks paneljén láthatod az összes aktív időzítést és futási naplót.',
      ],
      simType: 'chat-schedule',
      exportFilename: 'antigravity-schedule-prompt.md',
    },
    {
      id: 'slash-compact',
      name: '/compact',
      displayBadge: 'Tömörítés',
      category: 'Slash / parancsok',
      origin: 'Antigravity Chat / CLI',
      shortDesc: 'Hosszú beszélgetés tömörítése a kontextusablak felszabadításához',
      summary:
        'Amikor egy munkamenet nagyon hosszúra nyúlik, a /compact összefoglalja az eddigi döntéseket és eredményeket egy tömör kontextusba — gyorsabb, olcsóbb és pontosabb marad tőle a folytatás.',
      syntax: '/compact [opcionális fókusz: mire emlékezzen mindenképp]',
      defaultTemplate: '/compact Tartsd meg a fájlstruktúrát és a macOS BSD szabályokat',
      modifiers: [
        {
          code: 'Alap tömörítés',
          title: 'Automatikus összefoglalás',
          desc: 'Összevonja a régebbi üzeneteket a fő döntések megtartásával.',
          insertTemplate: '/compact',
        },
        {
          code: 'Fókuszált',
          title: 'Megadott szempontok kiemelt megőrzése',
          desc: 'Megmondhatod, mely technikai részleteket ne hagyjon ki az összefoglalóból.',
          insertTemplate: '/compact Tartsd meg a fájlstruktúrát és a macOS BSD szabályokat',
        },
      ],
      examples: [
        '/compact',
        '/compact Tartsd meg a fájlstruktúrát és a macOS BSD szabályokat',
      ],
      tips: [
        'Egy nagy funkció befejezése után, mielőtt a következőbe kezdesz, egy /compact frissen tartja a modellt.',
      ],
      simType: 'chat-compact',
      exportFilename: 'antigravity-compact-prompt.md',
    },
    {
      id: 'slash-teamwork',
      name: '/teamwork',
      displayBadge: 'Ügynökcsapat',
      category: 'Slash / parancsok',
      origin: 'Antigravity Multi-Agent',
      shortDesc: 'Nagy feladat felosztása több együttműködő, párhuzamos ügynök között',
      summary:
        'Nagy, egymástól független részfeladatokra bontható projekteknél elindít egy összehangolt ügynökcsapatot (pl. külön kutató, implementáló és tesztelő szerepekkel).',
      syntax: '/teamwork <nagy projekt vagy több párhuzamos feladat>',
      defaultTemplate: '/teamwork Készíts egy új modult: egyik ügynök írja a kódot, másik az egységteszteket, harmadik a dokumentációt',
      modifiers: [
        {
          code: 'Párhuzamosítás',
          title: 'Több független komponens egyidejű fejlesztése',
          desc: 'Felosztja a munkát szerepek szerint és a végén összefésüli az eredményt.',
          insertTemplate: '/teamwork Készíts egy új modult: egyik ügynök írja a kódot, másik az egységteszteket, harmadik a dokumentációt',
        },
      ],
      examples: [
        '/teamwork Készíts egy új modult: kód + tesztek + dokumentáció párhuzamosan',
        '/teamwork Auditáld a kódbázist egyszerre biztonsági, teljesítmény- és akadálymentességi szempontból',
      ],
      tips: [
        'Kisebb, 1-2 fájlos módosításoknál gyorsabb a normál chat; nagy, több modulra osztható projekteknél ragyog a /teamwork.',
      ],
      simType: 'chat-teamwork',
      exportFilename: 'antigravity-teamwork-prompt.md',
    },
    {
      id: 'mentions',
      name: '@ említések',
      displayBadge: '@file @folder @mcp',
      category: '@ Említések',
      origin: 'Antigravity Kontextus',
      shortDesc: 'Fájlok, mappák, terminálok, szabályok és MCP eszközök pontos csatolása',
      summary:
        'A chatben a "@" karakter begépelésével megnyílik az említés menü: pontosan megmutathatod az ügynöknek, melyik fájlt, mappát, korábbi beszélgetést, terminálkimenetet, szabályt vagy MCP szervert vegye figyelembe!',
      syntax: '@fájlnév | @mappa/ | @terminal | @rules | @mcp <kérésed>',
      defaultTemplate: '@js/simulator.js @js/commands.js Magyarázd el, hogyan adhatok hozzá új parancsot',
      modifiers: [
        {
          code: '@fájl',
          title: 'Konkrét fájl csatolása kontextusként',
          desc: 'Nem kell találgatnia az ügynöknek, melyik fájlról beszélsz.',
          insertTemplate: '@js/simulator.js Ellenőrizd a hibakezelést ebben a fájlban',
        },
        {
          code: '@mappa/',
          title: 'Teljes könyvtár megjelölése',
          desc: 'Egy egész modul vagy könyvtár áttekintéséhez.',
          insertTemplate: '@js/ Készíts architektúra áttekintést a mappa fájljairól',
        },
        {
          code: '@terminal',
          title: 'Terminál kimenet / hibaüzenet becsatolása',
          desc: 'Közvetlenül látja a legutóbbi build- vagy futási hibát copy-paste nélkül.',
          insertTemplate: '@terminal Elemezd a legutóbbi hibaüzenetet és javítsd ki',
        },
        {
          code: '@mcp',
          title: 'Külső MCP szerver / eszköz meghívása',
          desc: 'Pl. adatbázis, böngésző DevTools vagy kód-gráf MCP eszköz célzott használata.',
          insertTemplate: '@mcp Ellenőrizd az aktuális oldal DOM struktúráját',
        },
      ],
      examples: [
        '@js/simulator.js @js/commands.js Magyarázd el, hogyan adhatok hozzá új parancsot',
        '@terminal Elemezd a legutóbbi hibaüzenetet és javítsd ki',
        '@index.html @styles.css Javítsd a mobilos elrendezést',
      ],
      tips: [
        'Képeket, képernyőképeket és fájlokat egyszerűen be is húzhatsz (drag-and-drop) vagy beilleszthetsz (⌘+V) a chatbe!',
        'Minél pontosabb a @ említés, annál kevesebb felesleges keresést végez az ügynök és annál gyorsabban válaszol.',
      ],
      simType: 'chat-mentions',
      exportFilename: 'antigravity-mentions-prompt.md',
    },
    {
      id: 'rules',
      name: 'Rules (GEMINI.md)',
      displayBadge: 'GEMINI.md / AGENTS.md',
      category: 'Testreszabás',
      origin: 'Antigravity Customizations',
      shortDesc: 'Projekt- és globális szabályok: kódstílus, nyelv, tiltott API-k',
      summary:
        'A GEMINI.md, AGENTS.md vagy .agents/rules/*.md fájlokkal állandó szabályokat adhatsz a projektednek (csapatban Git-be is feltölthető!). Az ügynök a jelenlegi mappától felfelé haladva a repo gyökeréig automatikusan felderíti őket.',
      syntax: '<projekt>/GEMINI.md  vagy  <projekt>/.agents/rules/*.md  vagy  ~/.gemini/config/',
      defaultTemplate: 'rules: GEMINI.md létrehozása magyar nyelvű és macOS BSD szabályokkal',
      modifiers: [
        {
          code: 'GEMINI.md',
          title: 'Projekt gyökér szabályfájl (csapattal megosztható)',
          desc: 'Git-be commitolva minden csapattagnál automatikusan érvényesül.',
          insertTemplate: 'rules: GEMINI.md létrehozása magyar nyelvű és macOS BSD szabályokkal',
        },
        {
          code: '.agents/rules/',
          title: 'Több tematikus szabályfájl mappában',
          desc: 'Elkülönítheted a frontend, backend és tesztelési szabályokat (always_on vagy model_decision).',
          insertTemplate: 'rules: .agents/rules/macos-style.md létrehozása',
        },
        {
          code: '~/.gemini/config/',
          title: 'Globális szabály (minden projektedre)',
          desc: 'Saját gépeden minden workspace-re automatikusan betöltődik.',
          insertTemplate: 'rules: Globális szabály (~/.gemini/config/) minden projektre',
        },
      ],
      examples: [
        'rules: GEMINI.md létrehozása magyar nyelvű és macOS BSD szabályokkal',
        'rules: .agents/rules/macos-style.md létrehozása',
        'rules: Globális szabály (~/.gemini/config/) minden projektre',
      ],
      tips: [
        'Betöltési sorrend (legerősebbtől): 1. Workspace projekt (.agents/, GEMINI.md) → 2. Deklarált JSON → 3. Globális (~/.gemini/config/) → 4. Beépített.',
        'Tartsd tömören a szabályokat! Ha valami hosszú, többlépéses eljárás, tegyed inkább Skill-be (SKILL.md).',
      ],
      simType: 'custom-rules',
      exportFilename: 'GEMINI.md',
    },
    {
      id: 'skills',
      name: 'Skills (SKILL.md)',
      displayBadge: '.agents/skills/',
      category: 'Testreszabás',
      origin: 'Antigravity Customizations',
      shortDesc: 'Újrahasznosítható munkafolyamatok igény szerinti betöltéssel (Progressive Disclosure)',
      summary:
        'A Skill-ek többlépéses eljárásokat, runbookokat és eszköz-munkafolyamatokat tanítanak meg az ügynöknek. Alapból csak a nevük és leírásuk töltődik be (Progressive Disclosure), a teljes SKILL.md csak akkor, ha a feladat valóban igényli — így nem pazarolja a kontextust!',
      syntax: '.agents/skills/<skill-neve>/SKILL.md',
      defaultTemplate: 'skill: .agents/skills/macos-script-keszito/SKILL.md létrehozása',
      modifiers: [
        {
          code: 'SKILL.md',
          title: 'Új projekt Skill váz generálása',
          desc: 'YAML frontmatter (name + description) + lépésről lépésre instrukciók.',
          insertTemplate: 'skill: .agents/skills/macos-script-keszito/SKILL.md létrehozása',
        },
        {
          code: 'Kiadás / Deploy',
          title: 'Release ellenőrzőlista Skill példa',
          desc: 'Egységes build, teszt és changelog ellenőrzési eljárás.',
          insertTemplate: 'skill: .agents/skills/release-check/SKILL.md létrehozása',
        },
      ],
      examples: [
        'skill: .agents/skills/macos-script-keszito/SKILL.md létrehozása',
        'skill: .agents/skills/release-check/SKILL.md létrehozása',
      ],
      tips: [
        'A SKILL.md elején lévő "description" mező a legfontosabb: ez alapján dönti el az ügynök, mikor aktiválja a skillt!',
        'Nagyobb, több elemből álló csomagot (skill + rule + MCP) érdemes Plugin-ként (plugin.json) összecsomagolni.',
      ],
      simType: 'custom-skills',
      exportFilename: 'SKILL.md',
    },
    {
      id: 'plugins-mcp',
      name: 'Plugins, Hooks & MCP',
      displayBadge: 'plugin.json / mcp_config.json',
      category: 'Testreszabás',
      origin: 'Antigravity Bővíthetőség',
      shortDesc: 'Bővítménycsomagok, életciklus hookok és külső MCP szerverek bekötése',
      summary:
        'A Plugins egyetlen ki-/bekapcsolható egységbe csomagolják a skilleket, szabályokat, hookokat és MCP szervereket. A Hooks automatikus scripteket futtatnak ügynök-eseményeknél (pl. eszközfuttatás előtt), az MCP pedig külső rendszereket (adatbázis, böngésző, Jira, GitHub) köt be.',
      syntax: 'plugins/<nev>/plugin.json | hooks.json | mcp_config.json',
      defaultTemplate: 'mcp: mcp_config.json minta helyi eszközszerver bekötéséhez',
      modifiers: [
        {
          code: 'mcp_config.json',
          title: 'Külső MCP szerver bekötése',
          desc: 'Saját vagy partner MCP eszközök (pl. adatbázis, böngésző, API) hozzáadása.',
          insertTemplate: 'mcp: mcp_config.json minta helyi eszközszerver bekötéséhez',
        },
        {
          code: 'hooks.json',
          title: 'Életciklus hook (pl. formázás / ellenőrzés)',
          desc: 'Automatikus parancsfuttatás eszközhasználat előtt vagy után.',
          insertTemplate: 'hooks: hooks.json minta automatikus ellenőrzéshez',
        },
        {
          code: 'plugin.json',
          title: 'Plugin csomag manifest',
          desc: 'Összefogja egy névtér alá a skilleket, szabályokat és MCP konfigurációt.',
          insertTemplate: 'plugin: plugin.json csomag váz létrehozása',
        },
      ],
      examples: [
        'mcp: mcp_config.json minta helyi eszközszerver bekötéséhez',
        'hooks: hooks.json minta automatikus ellenőrzéshez',
        'plugin: plugin.json csomag váz létrehozása',
      ],
      tips: [
        'Az Antigravity App bal oldali Plugins (Marketplace / Installed) fülén egy kattintással böngészhetsz és kezelhetsz kész pluginokat.',
        'Ha egy plugin vagy távoli MCP bejelentkezést igényel, frissítsd a UI-t vagy indítsd újra az Appot bekötés után.',
      ],
      simType: 'custom-mcp',
      exportFilename: 'mcp_config.json',
    },
    {
      id: 'agy-cli',
      name: 'agy CLI',
      displayBadge: 'Terminál TUI',
      category: 'CLI (agy)',
      origin: 'Antigravity CLI (macOS Terminál)',
      shortDesc: 'Gyors terminálos Antigravity felület: agy, /help, /usage, /exit',
      summary:
        'A pehelysúlyú terminálos Antigravity interfész (agy), amellyel közvetlenül macOS Terminálból indíthatsz ügynököt, ellenőrizheted a kvótádat (/usage) és testreszabhatod a ~/.gemini/antigravity-cli/settings.json fájlt.',
      syntax: 'agy [opciók]  |  TUI-n belül: /help, /usage, /credits, /exit',
      defaultTemplate: 'agy --help',
      shortcuts: [
        { keys: 'agy', label: 'Antigravity CLI indítása az aktuális mappában' },
        { keys: 'Ctrl+D Ctrl+D', label: 'Kilépés a CLI-ből (vagy /exit, /quit)' },
      ],
      modifiers: [
        {
          code: 'agy',
          title: 'Interaktív CLI munkamenet indítása',
          desc: 'Az aktuális mappában indítja az ügynököt (első indításkor Google belépéssel).',
          insertTemplate: 'agy',
        },
        {
          code: 'agy --help',
          title: 'Összes CLI flag és alparancs listázása',
          desc: 'Kiírja a telepített agy verzió összes opcióját.',
          insertTemplate: 'agy --help',
        },
        {
          code: '/help',
          title: 'TUI slash parancsok súgója',
          desc: 'A futó agy felületen belül megmutatja az összes elérhető / parancsot.',
          insertTemplate: '/help',
        },
        {
          code: '/usage',
          title: 'Csomag és kvóta állapot lekérdezése',
          desc: 'Megmutatja az aktuális felhasználási keretedet (személyes vagy Workspace csomag).',
          insertTemplate: '/usage',
        },
        {
          code: '/exit',
          title: 'Kilépés a CLI munkamenetből',
          desc: 'Bezárja az agy terminál felületét (ekvivalens a /quit vagy 2× Ctrl+D-vel).',
          insertTemplate: '/exit',
        },
      ],
      examples: [
        'agy',
        'agy --help',
        '/help',
        '/usage',
        '/exit',
      ],
      tips: [
        'A CLI beállításai itt találhatók macOS-en: ~/.gemini/antigravity-cli/settings.json.',
        'Google Workspace, Team (Gemini for business), PAYG és Gemini Enterprise fiókoknál használd az Antigravity App-ot, az agy CLI-t vagy a hivatalos IDE bővítményeket!',
      ],
      simType: 'cli-agy',
      exportFilename: 'agy-cli-parancsok.sh',
    },
    {
      id: 'models',
      name: 'Modellek',
      displayBadge: 'Neon / Carbon / Hydrogen',
      category: 'Modellek & Biztonság',
      origin: 'Antigravity Modellválasztó',
      shortDesc: 'Mikor válaszd a Gemini 4 Neon, Carbon, Hydrogen vagy Orchestrator módot?',
      summary:
        'A Settings → Model Selection (vagy a chat modellválasztó) menüben a feladat nehézségéhez igazíthatod a modellt és a gondolkodási mélységet (Low / Medium / High / Extra).',
      syntax: 'Modell: Gemini 4 Neon | Gemini 4 Carbon | Gemini 4 Hydrogen | Orchestrator',
      defaultTemplate: 'model: Gemini 4 Neon (High) — összetett tervezéshez és hibakereséshez',
      modifiers: [
        {
          code: 'Gemini 4 Neon',
          title: 'Csúcs gondolkodó modell (Low / Medium / High / Extra)',
          desc: 'Nehéz architektúra, mély hibakeresés, komplex több fájlos refaktorálás (fizetős Pro/Ultra/Team/PAYG/Enterprise).',
          insertTemplate: 'model: Gemini 4 Neon (High) — összetett tervezéshez és hibakereséshez',
        },
        {
          code: 'Gemini 4 Carbon',
          title: 'Frontier modell mindennapi komoly fejlesztéshez',
          desc: 'Erős egyensúly kódminőség és sebesség között (fizetős Pro/Ultra/Team/PAYG/Enterprise).',
          insertTemplate: 'model: Gemini 4 Carbon — gyors, erős mindennapi kódoláshoz',
        },
        {
          code: 'Gemini 4 Hydrogen',
          title: 'Villámgyors modell minden csomagban (Free-ben is)',
          desc: 'Gyors kérdések, egyszerű szerkesztések, rutinfeladatok — minden csomagban elérhető.',
          insertTemplate: 'model: Gemini 4 Hydrogen — gyors rutinfeladatokhoz (minden csomagban)',
        },
        {
          code: 'Orchestrator',
          title: 'Tervező + gyors végrehajtó párosítás',
          desc: 'Egy nagy tervező modellt (pl. Neon/Carbon) kombinál egy gyors végrehajtóval (Hydrogen) a nagy feladatokhoz.',
          insertTemplate: 'model: Orchestrator — tervező (Neon/Carbon) + gyors végrehajtó (Hydrogen)',
        },
      ],
      examples: [
        'model: Gemini 4 Neon (High) — összetett tervezéshez és hibakereséshez',
        'model: Gemini 4 Carbon — gyors, erős mindennapi kódoláshoz',
        'model: Gemini 4 Hydrogen — gyors rutinfeladatokhoz (minden csomagban)',
        'model: Orchestrator — tervező (Neon/Carbon) + gyors végrehajtó (Hydrogen)',
      ],
      tips: [
        'Az aktív kvótádat és csomagodat a Settings → Models & Usage menüben (vagy CLI-ben a /usage paranccsal) tudod megnézni.',
        'Egyszerű szöveg- vagy kis módosításoknál a Hydrogen gyorsabb és kíméli a kvótát; bonyolult hibáknál válts Neon-ra!',
      ],
      simType: 'settings-models',
      exportFilename: 'antigravity-modellek-puska.md',
    },
    {
      id: 'permissions',
      name: 'Sandbox & Jogosultság',
      displayBadge: 'Biztonsági beállítások',
      category: 'Modellek & Biztonság',
      origin: 'Antigravity Settings',
      shortDesc: 'Terminál sandbox, automatikus jóváhagyás, Allowlist / Denylist és projekt szabályok',
      summary:
        'Teljes kontrollod van afölött, mit futtathat az ügynök: a Terminál Sandbox elszigeteli a parancsokat (csak a workspace és /tmp írható, hálózat nélkül), így biztonságosan engedheted az automatikus futtatást jóváhagyási ablakok nélkül.',
      syntax: 'Policy: proceed-in-sandbox | request-review | always-proceed | strict',
      defaultTemplate: 'policy: proceed-in-sandbox (ajánlott biztonságos egyensúly)',
      modifiers: [
        {
          code: 'proceed-in-sandbox',
          title: 'Automatikus futtatás sandboxon belül (Ajánlott)',
          desc: 'A biztonságos, hálózat nélküli parancsok rögtön lefutnak; ami hálózatot vagy külső fájlt kér, rákérdez.',
          insertTemplate: 'policy: proceed-in-sandbox (ajánlott biztonságos egyensúly)',
        },
        {
          code: 'request-review',
          title: 'Minden terminál parancs előtt jóváhagyást kér',
          desc: 'Maximális kontroll: láthatod és elfogadhatod minden parancs pontos szövegét futtatás előtt.',
          insertTemplate: 'policy: request-review (minden parancsnál rákérdez)',
        },
        {
          code: 'Allowlist / Denylist',
          title: 'Mindig engedélyezett és mindig tiltott parancsok',
          desc: 'Pl. git diff és pytest mindig mehet; rm -rf / vagy push mindig tiltva.',
          insertTemplate: 'policy: Command Allowlist (git diff, pytest) és Denylist (git push --force)',
        },
        {
          code: 'Projekt felülírás',
          title: 'Projekt-szintű biztonsági beállítások',
          desc: 'Egy adott projektre külön állíthatod a Sandbox, Internet és Fájlhozzáférés szabályokat.',
          insertTemplate: 'policy: Projekt-szintű felülírás (felülírja a globális beállítást)',
        },
      ],
      examples: [
        'policy: proceed-in-sandbox (ajánlott biztonságos egyensúly)',
        'policy: request-review (minden parancsnál rákérdez)',
        'policy: Command Allowlist (git diff, pytest) és Denylist (git push --force)',
      ],
      tips: [
        'Projekt-szintű beállítások mindig felülírják a globális beállításokat, amikor az adott projekt aktív.',
        'A Non-Workspace File Access (allow / ask / deny) megvédi a projekten kívüli mappáidat a véletlen módosítástól.',
      ],
      simType: 'settings-security',
      exportFilename: 'antigravity-biztonsag-puska.md',
    },
  ];

  MacSim.getAgyTopic = function (idOrName) {
    return (
      MacSim.AGY_TOPICS.find(
        (t) =>
          t.id === idOrName ||
          t.name.toLowerCase() === String(idOrName || '').toLowerCase()
      ) || null
    );
  };
})(window);
