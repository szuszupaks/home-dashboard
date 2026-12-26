[English](README.md) | **Magyar**

# Home Dashboard

Saját gépen futó kezdőlap: képgaléria, könyvjelzők, parancsok, elérési utak, programok, fájlnéző,
RustDesk-gépek, magyar Mac-billentyűzet és macOS parancs szimulátor.
Python/Flask backend, sima HTML/CSS/JavaScript, Docker.

## Indítás

    cp .env.example .env
    python3 load_samples.py
    docker compose up -d --build

Utána: http://localhost:8084

A `load_samples.py` kitalált mintaadatokat tölt be, elhagyható. A saját adataid a `data/` és a `db/`
mappába kerülnek, ezeket a git figyelmen kívül hagyja.

## Biztonság

**Nincs bejelentkezés:** aki eléri az oldalt, mindent láthat és módosíthat. Alapból csak a saját gépedről
érhető el. Az internetre ne nyisd ki. Hálózati használathoz lásd a `BIND_ADDRESS` és a `DASHBOARD_ORIGINS`
beállítást a `.env.example` fájlban.

## Beállítások

- `.env`: elérhetőség, fájlböngésző mappája, GitHub-token
- `frontend/config.js`: az időjárás helye és az alapnyelv (`auto`, `hu` vagy `en`)

A felület magyar és angol; a jobb felső HU / EN gombbal váltható. A saját adataidat nem fordítja.
A szerver naplóüzenetei és a kód megjegyzései magyarok.

## Mi van benne?

A képeken a kitalált mintaadatok láthatók.

### Kezdőlap

Minden rész a saját kártyájáról nyílik. Az utolsó kártya az aktuális dátumot és időt másolja ki, fájlnevekhez.

![Kezdőlap](docs/screenshots/home-hu.webp)

### Képek

A `data/` mappáit mutatja menüként: egy új, képeket tartalmazó mappa beállítás nélkül megjelenik. Jelöli, melyik
képet láttad már.

![Képek](docs/screenshots/gallery-hu.webp)

### HTML (könyvjelzők)

JSON-fájlokban tárolt könyvjelzőlisták: keresés, kategóriák, ismétlődések keresése, JSON- és CSV-mentés. A GitHubos
könyvjelzőknél az új kiadásokat is meg tudja nézni.

![HTML (könyvjelzők)](docs/screenshots/bookmarks-hu.webp)

### Parancsok

A saját scriptjeid Mac, Windows és Munka csoportban, leírással. Szerkesztheted és másolhatod őket; az oldal nem
futtatja le egyiket sem.

![Parancsok](docs/screenshots/scripts-hu.webp)

### Útvonalak

Gyakran használt mappák a Macen, a NAS-on és a Windowson, megjegyzéssel és címkékkel. Az útvonal egy kattintással
másolható.

![Útvonalak](docs/screenshots/paths-hu.webp)

### Adatok

Txt-, Markdown-, Mermaid-ábra- és HTML-fájlok nézegetője. A kész nézet és a forrás között válthatsz.

![Adatok](docs/screenshots/files-hu.webp)

### RustDesk

A gépeid listája RustDesk-azonosítóval, típussal, hellyel és IP-címmel. Gombok: csatlakozás, ping, Wake-on-LAN,
szerkesztés, törlés.

![RustDesk](docs/screenshots/rustdesk-hu.webp)

### Telepített Programok

Melyik gépen mi van telepítve és hol, megjegyzéssel, címkékkel és választható képpel.

![Telepített Programok](docs/screenshots/programs-hu.webp)

### Billentyűzet

Magyar Mac-billentyűzet a képernyőn. Megmutatja, melyik billentyű mit ír Shift és Option mellett, a beírt szöveg
pedig másolható.

![Billentyűzet](docs/screenshots/keyboard-hu.webp)

### Mac parancs szimulátor

Gyakorlóoldal három ággal; a felső fülekkel válthatsz közöttük. A gépeden semmi nem fut le, az oldal csak megmutatja,
mi történne.

**1. macOS Terminál:** 20 parancs (`mkdir`, `find`, `lsof`, `chmod`, `for`…). Gépelés közben látod a hatást egy
minta-fájlrendszeren, és minden kapcsolóhoz van magyarázat. A lépések futtatható `.command` vagy `.sh` scriptként
letölthetők.

![macOS Terminál ág](docs/screenshots/simulator-hu.webp)

**2. Antigravity IDE:** 25 téma a Google AI-szerkesztőjével végzett fejlesztésről: fejlesztési ciklus, jó prompt,
kódellenőrzés, slash-parancsok, `@` említések, `agy` CLI. Minden témához másolható és letölthető sablon tartozik.

![Antigravity IDE ág](docs/screenshots/simulator-antigravity-hu.webp)

**3. Claude Code:** 11 téma az Anthropic terminálos eszközéről: telepítés, `CLAUDE.md`, Plan Mode, billentyűk,
kontextus, `/diff` és `/rewind`, script mód (`claude -p`), jogosultságok.

![Claude Code ág](docs/screenshots/simulator-claude-hu.webp)

### Útvonal-napló és `utvonal.sh` (macOS)

Arra a kérdésre, hogy „mire is való ez a mappa?”. A [`tools/utvonal.sh`](tools/utvonal.sh) script feljegyzi, melyik
mappában állsz, a megjegyzéseddel együtt, az Útvonal-napló oldal pedig kártyákon mutatja a bejegyzéseket, a `cd`
parancsot kimásoló gombbal.

![Útvonal-napló](docs/screenshots/path-log-hu.webp)

**1. Mappa feljegyzése:** lépj a mappába a Terminálban, és futtasd a scriptet egy megjegyzéssel.

    cd ~/projektek/honlap
    /a/projekt/helye/tools/utvonal.sh "A honlap forráskódja"

A kimenete:

    Bejegyzés hozzáfűzve: /Users/felhasznalo/Documents/utvonal-naplo.txt
    Bejegyzés hozzáfűzve: /a/projekt/helye/data/Adatok/txt/utvonal-naplo.txt
    Finder-megjegyzés hozzáfűzve: /Users/felhasznalo/projektek/honlap
    Címke a mappán: naplózott

A megjegyzés tehát négy helyre kerül: a saját naplódba, a dashboard naplójába, a mappa Finder-megjegyzésébe, és a mappa
kap egy „naplózott” Finder-címkét. Az első használatkor a macOS engedélyt kérhet, hogy a Terminál vezérelje a Findert.

**2. Egy mappa megjegyzéseinek kiírása:**

    /a/projekt/helye/tools/utvonal.sh -l

    == /Users/felhasznalo/projektek/honlap
    -- Napló (/Users/felhasznalo/Documents/utvonal-naplo.txt):
    2026-01-01 09:00  A honlap forráskódja
    -- Finder-megjegyzés:
    2026-01-01 09:00 A honlap forráskódja
    -- Címkék: naplózott

**3. Megnézés a böngészőben:** nyisd meg az Útvonal-napló kártyát. A megjegyzések ott szerkeszthetők, és visszaírhatók
a fájlba.

A naplófájlok helye az `UTVONAL_OUT` (saját napló) és az `UTVONAL_OUT2` (a dashboard naplója) környezeti változóval
módosítható, például ha a dashboard másik gépen fut.

## Tesztek

    pip install -r backend/requirements.txt pytest
    python -m pytest tests
    node --test tests/js/*.test.mjs

## Licenc

MIT, lásd a [LICENSE](LICENSE) fájlt. Szerző: szuszupaks.

A projekt nem áll kapcsolatban az Apple, a Google, az Anthropic és a RustDesk fejlesztőivel; a nevek a
tulajdonosaikéi.
