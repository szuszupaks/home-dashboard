**English** | [Magyar](README.hu.md)

# Home Dashboard

A self-hosted start page: image gallery, bookmarks, commands, paths, installed programs, file viewer,
RustDesk devices, Hungarian Mac keyboard and a macOS command simulator.
Python/Flask backend, plain HTML/CSS/JavaScript, Docker.

The interface is available in English and Hungarian.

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

## What's inside

The pictures show the made-up sample data.

### Home page

Every part opens from its own card. The last card copies the current date and time, ready for file names.

![Home page](docs/screenshots/home-en.webp)

### Images

Shows the folders in `data/` as a menu: a new folder with pictures appears without any setting. It marks which
pictures you have already seen.

![Images](docs/screenshots/gallery-en.webp)

### HTML (bookmarks)

Bookmark lists stored in JSON files: search, categories, duplicate search, JSON and CSV export. It can also check
your GitHub bookmarks for new releases.

![HTML (bookmarks)](docs/screenshots/bookmarks-en.webp)

### Commands

Your own scripts in Mac, Windows and Work groups, with a description. You can edit and copy them; the page does not
run them.

![Commands](docs/screenshots/scripts-en.webp)

### Paths

Folders you often need on your Mac, NAS and Windows machine, with a note and tags. The path can be copied with one
click.

![Paths](docs/screenshots/paths-en.webp)

### Files

A viewer for txt, Markdown, Mermaid diagram and HTML files. You can switch between the rendered view and the source.

![Files](docs/screenshots/files-en.webp)

### RustDesk

A list of your machines with RustDesk ID, type, location and IP address. Buttons: connect, ping, Wake-on-LAN, edit,
delete.

![RustDesk](docs/screenshots/rustdesk-en.webp)

### Installed Programs

What is installed on which machine, where, with a note, tags and an optional picture.

![Installed Programs](docs/screenshots/programs-en.webp)

### Keyboard

A Hungarian Mac keyboard on the screen. It shows what each key types with Shift and Option, and the text can be
copied.

![Keyboard](docs/screenshots/keyboard-en.webp)

### Mac command simulator

A practice page with three branches; switch between them with the tabs at the top. Nothing runs on your machine,
the page only shows what would happen.

**1. macOS Terminal:** 20 commands (`mkdir`, `find`, `lsof`, `chmod`, `for`…). While you type, you see the effect on a
sample file system and an explanation of every option. The steps can be downloaded as a runnable `.command` or `.sh`
script.

![macOS Terminal branch](docs/screenshots/simulator-en.webp)

**2. Antigravity IDE:** 25 topics about developing with Google's AI editor: development cycle, good prompts, code
review, slash commands, `@` mentions, `agy` CLI. Every topic has a template you can copy or download.

![Antigravity IDE branch](docs/screenshots/simulator-antigravity-en.webp)

**3. Claude Code:** 11 topics about Anthropic's terminal tool: installation, `CLAUDE.md`, Plan Mode, shortcuts, context,
`/diff` and `/rewind`, scripting with `claude -p`, permissions.

![Claude Code branch](docs/screenshots/simulator-claude-en.webp)

### Path log and `utvonal.sh` (macOS)

For the question "what was this folder for?". The [`tools/utvonal.sh`](tools/utvonal.sh) script records the folder you
are in together with your note, and the Path log page shows the records as cards, with a button that copies the `cd`
command.

![Path log](docs/screenshots/path-log-en.webp)

**1. Record a folder:** go to the folder in Terminal and run the script with a note.

    cd ~/projektek/honlap
    /path/to/project/tools/utvonal.sh "A honlap forráskódja"

Its output (the messages are in Hungarian):

    Bejegyzés hozzáfűzve: /Users/felhasznalo/Documents/utvonal-naplo.txt
    Bejegyzés hozzáfűzve: /a/projekt/helye/data/Adatok/txt/utvonal-naplo.txt
    Finder-megjegyzés hozzáfűzve: /Users/felhasznalo/projektek/honlap
    Címke a mappán: naplózott

So the note goes to four places: your own log, the dashboard's log, the Finder comment of the folder, and a
"naplózott" (logged) Finder tag. On first use macOS may ask you to let Terminal control Finder.

**2. Read the notes of a folder:**

    /path/to/project/tools/utvonal.sh -l

    == /Users/felhasznalo/projektek/honlap
    -- Napló (/Users/felhasznalo/Documents/utvonal-naplo.txt):
    2026-01-01 09:00  A honlap forráskódja
    -- Finder-megjegyzés:
    2026-01-01 09:00 A honlap forráskódja
    -- Címkék: naplózott

**3. See them in the browser:** open the Path log card. Notes can be edited there and written back to the file.

The log file locations can be changed with the `UTVONAL_OUT` (own log) and `UTVONAL_OUT2` (dashboard's log) environment
variables, for example when the dashboard runs on another machine.

## Tests

    pip install -r backend/requirements.txt pytest
    python -m pytest tests
    node --test tests/js/*.test.mjs

## License

MIT, see [LICENSE](LICENSE). Author: szuszupaks.

This project is not affiliated with Apple, Google, Anthropic or the developers of RustDesk; the names
belong to their owners.
