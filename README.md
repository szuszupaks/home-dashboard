**English** | [Magyar](README.hu.md)

# Home Dashboard

A self-hosted start page: image gallery, bookmarks, commands, paths, installed programs, file viewer,
RustDesk devices, Hungarian Mac keyboard and a macOS command simulator.
Python/Flask backend, plain HTML/CSS/JavaScript, Docker.

The interface is available in English and Hungarian.

## Screenshots

The pictures show the made-up sample data.

**Home page**

![Home page](docs/screenshots/home-en.webp)

**macOS command simulator**

![macOS command simulator](docs/screenshots/simulator-en.webp)

**Commands**

![Commands](docs/screenshots/scripts-en.webp)

**Image gallery**

![Image gallery](docs/screenshots/gallery-en.webp)

**RustDesk devices**

![RustDesk devices](docs/screenshots/rustdesk-en.webp)

**Hungarian Mac keyboard**

![Hungarian Mac keyboard](docs/screenshots/keyboard-en.webp)

## Getting started

    cp .env.example .env
    python3 load_samples.py
    docker compose up -d --build

Then open http://localhost:8084

`load_samples.py` loads made-up sample data (in Hungarian); you can skip it. Your own data goes into the
`data/` and `db/` folders, which git ignores.

## Security

**There is no login:** anyone who can reach the page can see and change everything. By default it is
reachable only from your own machine. Do not expose it to the internet. To use it on your local network,
see `BIND_ADDRESS` and `DASHBOARD_ORIGINS` in `.env.example`.

## Settings

- `.env`: network address, file browser folder, GitHub token
- `frontend/config.js`: weather location and default language (`auto`, `hu` or `en`)

Switch the language with the HU / EN button in the top right corner. Your own data is not translated.
Server log messages and code comments are in Hungarian.

## Path log (macOS)

`tools/utvonal.sh` records which folder you are in, together with your note. Run it in the folder you want
to record:

    /path/to/project/tools/utvonal.sh "My note"
    /path/to/project/tools/utvonal.sh -l

The first command writes to `~/Documents/utvonal-naplo.txt` and to the dashboard's log, and adds a Finder
comment and a "naplózott" (logged) tag to the folder. The second one prints the earlier notes of the folder.
Change the log file locations with the `UTVONAL_OUT` and `UTVONAL_OUT2` environment variables.
The script's messages are in Hungarian.

## Tests

    pip install -r backend/requirements.txt pytest
    python -m pytest tests
    node --test tests/js/*.test.mjs

## License

MIT, see [LICENSE](LICENSE). Author: szuszupaks.

This project is not affiliated with Apple, Google, Anthropic or the developers of RustDesk; the names
belong to their owners.
