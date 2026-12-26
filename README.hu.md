[English](README.md) | **Magyar**

# Home Dashboard

Saját gépen futó kezdőlap: képgaléria, könyvjelzők, parancsok, elérési utak, programok, fájlnéző,
RustDesk-gépek, magyar Mac-billentyűzet és macOS parancs szimulátor.
Python/Flask backend, sima HTML/CSS/JavaScript, Docker.

## Képernyőképek

A képeken a kitalált mintaadatok láthatók.

**Kezdőlap**

![Kezdőlap](docs/screenshots/home-hu.webp)

**macOS parancs szimulátor**

![macOS parancs szimulátor](docs/screenshots/simulator-hu.webp)

**Parancsok**

![Parancsok](docs/screenshots/scripts-hu.webp)

**Képgaléria**

![Képgaléria](docs/screenshots/gallery-hu.webp)

**RustDesk-gépek**

![RustDesk-gépek](docs/screenshots/rustdesk-hu.webp)

**Magyar Mac-billentyűzet**

![Magyar Mac-billentyűzet](docs/screenshots/keyboard-hu.webp)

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

## Útvonal-napló (macOS)

A `tools/utvonal.sh` feljegyzi, melyik mappában állsz, a megjegyzéseddel együtt. Futtasd abban a mappában,
amelyet fel akarsz jegyezni:

    /a/projekt/helye/tools/utvonal.sh "Megjegyzés"
    /a/projekt/helye/tools/utvonal.sh -l

Az első parancs a `~/Documents/utvonal-naplo.txt` fájlba és a dashboard naplójába ír, a mappára pedig
Finder-megjegyzést és „naplózott” címkét tesz. A második kiírja a mappa eddigi megjegyzéseit.
A naplófájlok helye az `UTVONAL_OUT` és az `UTVONAL_OUT2` környezeti változóval módosítható.

## Tesztek

    pip install -r backend/requirements.txt pytest
    python -m pytest tests
    node --test tests/js/*.test.mjs

## Licenc

MIT, lásd a [LICENSE](LICENSE) fájlt. Szerző: szuszupaks.

A projekt nem áll kapcsolatban az Apple, a Google, az Anthropic és a RustDesk fejlesztőivel; a nevek a
tulajdonosaikéi.
