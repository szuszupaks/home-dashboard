"""
Home Dashboard - Flask Backend
Képgaléria alkalmazás könyvtárstruktúra alapú navigációval.
"""

import json
import mimetypes
import os
import re
import sqlite3
import subprocess
import ipaddress
import threading
import uuid
import urllib.error
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

from flask import Flask, abort, g, jsonify, request, send_file
from flask_cors import CORS
from werkzeug.utils import secure_filename

app = Flask(__name__)

# A dashboard saját oldalai (Origin). Csak ezek olvashatják az API-t más originről (CORS),
# és idegen Originű író kérés 403. Bővíthető: DASHBOARD_ORIGINS=a,b
DASHBOARD_ORIGINS = {o.strip() for o in os.environ.get(
    "DASHBOARD_ORIGINS", "http://localhost:8084,http://127.0.0.1:8084").split(",") if o.strip()}
CORS(app, origins=sorted(DASHBOARD_ORIGINS))


@app.before_request
def _origin_guard():
    """Író kérés idegen oldalról (CSRF) tiltva; Origin nélküli kérés (pl. curl) engedett."""
    if request.method in ("GET", "HEAD", "OPTIONS"):
        return None
    origin = request.headers.get("Origin")
    if origin is not None and origin not in DASHBOARD_ORIGINS:
        return jsonify({"error": "forbidden_origin"}), 403
    return None


# Írászár: a módosító kérések (olvasás–módosítás–írás) egymás után futnak, így két egyidejű mentés
# nem írja felül egymást.
_WRITE_LOCK = threading.Lock()


@app.before_request
def _write_lock_acquire():
    if request.method in ("GET", "HEAD", "OPTIONS"):
        return None
    if not _WRITE_LOCK.acquire(timeout=30):  # beragadt kérés ne állítsa meg örökre a mentéseket
        return jsonify({"error": "foglalt, próbáld újra"}), 503
    g.write_lock_held = True
    return None


@app.teardown_request
def _write_lock_release(exc=None):
    if g.pop("write_lock_held", False):
        _WRITE_LOCK.release()

# Útvonalak
BASE_DIR = Path(__file__).parent.parent
DATA_DIR = BASE_DIR / "data"
DB_DIR = BASE_DIR / "db"
READ_LOG_FILE = DB_DIR / "read_log.json"
ADMIN_CONFIG_FILE = DB_DIR / "admin_config.json"
SUMMARY_FILENAME = "_summary.json"
JSONDATA_DIR = DATA_DIR / "WWWData" / "HTML"  # JSON adatbázis fájlok helye
RUSTDESK_DB = DB_DIR / "rustdesk.db"
NAS_DIR = Path("/nas")  # compose: FILES_DIR → /nas (csak olvasható), a fájlböngésző másik gyökere

IMAGE_EXTENSIONS = {".jpg", ".jpeg", ".png", ".gif", ".webp", ".bmp", ".tiff"}

# Synology NAS és egyéb rendszer-könyvtárak kizárása
SKIPPED_DIR_PREFIXES = ("@",)


def is_skipped_dir(path: Path) -> bool:
    """True, ha a könyvtárat ki kell zárni (pl. Synology @eaDir)."""
    return path.is_dir() and path.name.startswith(SKIPPED_DIR_PREFIXES)


def _rustdesk_conn():
    conn = sqlite3.connect(str(RUSTDESK_DB))
    conn.row_factory = sqlite3.Row
    return conn


def init_rustdesk_db():
    with _rustdesk_conn() as conn:
        conn.execute("""
            CREATE TABLE IF NOT EXISTS rustdesk_devices (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL,
                rustdesk_id TEXT,
                device_type TEXT DEFAULT 'Egyéb',
                location TEXT DEFAULT 'Egyéb',
                ip_address TEXT,
                mac_address TEXT,
                notes TEXT,
                is_active INTEGER DEFAULT 1,
                created_at TEXT,
                updated_at TEXT
            )
        """)


def ensure_db():
    """Biztosítja, hogy a DB fájlok léteznek."""
    DB_DIR.mkdir(exist_ok=True)

    if not READ_LOG_FILE.exists():
        _atomic_write_json(READ_LOG_FILE, {"entries": []})

    if not ADMIN_CONFIG_FILE.exists():
        default_config = {
            "font_size_open": 16,
            "font_size_collapsed": 13,
            "zoom_level": 1.0,
            "images_per_row": 4,
            "theme": "light",
            "sidebar_width": 260,
            "show_filename": True,
            "show_read_badge": True,
            "auto_mark_read": True,
        }
        _atomic_write_json(ADMIN_CONFIG_FILE, default_config)


def is_image(path: Path) -> bool:
    return path.suffix.lower() in IMAGE_EXTENSIONS and not path.name.startswith(".")


def load_json(file: Path) -> dict:
    try:
        return json.loads(file.read_text(encoding="utf-8"))
    except Exception:
        return {}


def _atomic_write_text(path: Path, text: str) -> None:
    """Atomikus írás: ideiglenes fájl ugyanabban a mappában, fsync, majd csere egy lépésben.
    Hiba esetén a régi fájl érintetlen marad, ideiglenes fájl nem marad vissza."""
    path = Path(path)
    tmp = path.with_name(f".{path.name}.{os.getpid()}.{threading.get_ident()}.tmp")
    try:
        with open(tmp, "w", encoding="utf-8") as f:
            f.write(text)
            f.flush()
            os.fsync(f.fileno())
        os.replace(tmp, path)
    except BaseException:
        tmp.unlink(missing_ok=True)
        raise


def _atomic_write_json(path: Path, data) -> None:
    _atomic_write_text(path, json.dumps(data, ensure_ascii=False, indent=2))


def save_json(file: Path, data: dict):
    _atomic_write_json(file, data)


# ---------------------------------------------------------------------------
# API: Menü struktúra
# ---------------------------------------------------------------------------


@app.route("/api/menu")
def get_menu():
    """Visszaadja a teljes könyvtárstruktúrát (főmenü + almenük)."""
    ensure_db()
    menu = []

    if not DATA_DIR.exists():
        return jsonify({"menu": []})

    for main_dir in sorted(DATA_DIR.iterdir()):
        if not main_dir.is_dir() or is_skipped_dir(main_dir):
            continue

        summary_path = main_dir / SUMMARY_FILENAME
        summary = load_json(summary_path) if summary_path.exists() else {}

        submenus = []
        for sub_dir in sorted(main_dir.iterdir()):
            if not sub_dir.is_dir() or is_skipped_dir(sub_dir):
                continue

            sub_path = f"{main_dir.name}/{sub_dir.name}"
            images = [
                f.name
                for f in sorted(sub_dir.iterdir())
                if is_image(f) and not is_skipped_dir(f)
            ]
            read_count = _count_read(sub_path)

            # Harmadik szint: al-almenük
            sub_submenus = []
            for ss_dir in sorted(sub_dir.iterdir()):
                if not ss_dir.is_dir() or is_skipped_dir(ss_dir):
                    continue
                ss_path = f"{main_dir.name}/{sub_dir.name}/{ss_dir.name}"
                ss_images = [
                    f for f in ss_dir.iterdir() if is_image(f) and not is_skipped_dir(f)
                ]
                sub_submenus.append(
                    {
                        "name": ss_dir.name,
                        "path": ss_path,
                        "image_count": len(ss_images),
                        "read_count": _count_read(ss_path),
                    }
                )

            submenus.append(
                {
                    "name": sub_dir.name,
                    "path": sub_path,
                    "image_count": len(images),
                    "read_count": read_count,
                    "submenus": sub_submenus,
                }
            )

        # Közvetlen képek a főmappában
        direct_images = [
            f.name for f in main_dir.iterdir() if is_image(f) and not is_skipped_dir(f)
        ]

        menu.append(
            {
                "name": main_dir.name,
                "path": main_dir.name,
                "submenus": submenus,
                "direct_image_count": len(direct_images),
                "summary": summary,
            }
        )

    return jsonify({"menu": menu})


# ---------------------------------------------------------------------------
# API: Képek listája
# ---------------------------------------------------------------------------


def _inside_data(path: Path) -> bool:
    """A (feloldott) útvonal a data/ mappán belül van-e."""
    try:
        path.resolve().relative_to(DATA_DIR.resolve())
        return True
    except ValueError:
        return False


def _in_category(image_path: str, category: str) -> bool:
    """A bejegyzés a kategóriához tartozik-e (mappahatárral: 'Kat' nem egyezik 'Kat2/...'-vel)."""
    category = category.rstrip("/")
    return image_path == category or image_path.startswith(category + "/")


@app.route("/api/images/<path:subpath>")
def get_images(subpath):
    """Visszaadja egy mappa képeinek listáját."""
    ensure_db()
    folder = DATA_DIR / subpath

    if not folder.exists() or not folder.is_dir():
        abort(404)
    if not _inside_data(folder):
        abort(403)

    images = []
    for f in sorted(folder.iterdir()):
        if is_image(f) and not is_skipped_dir(f):
            rel_path = f"{subpath}/{f.name}"
            images.append(
                {
                    "name": f.name,
                    "path": rel_path,
                    "size": f.stat().st_size,
                    "read": _is_read(rel_path),
                }
            )

    return jsonify({"images": images, "path": subpath})


# ---------------------------------------------------------------------------
# API: Kép kiszolgálása
# ---------------------------------------------------------------------------


@app.route("/api/image/<path:subpath>")
def serve_image(subpath):
    """Kiszolgál egy képfájlt."""
    image_path = DATA_DIR / subpath

    if not image_path.exists() or not image_path.is_file():
        abort(404)

    # Biztonsági ellenőrzés: csak a data/ mappán belül
    try:
        image_path.resolve().relative_to(DATA_DIR.resolve())
    except ValueError:
        abort(403)

    # Csak kép: HTML/SVG/JS ne fusson a dashboard originjén
    if image_path.suffix.lower() not in IMAGE_EXTENSIONS:
        abort(404)
    mime_type, _ = mimetypes.guess_type(str(image_path))
    resp = send_file(str(image_path), mimetype=mime_type or "image/jpeg")
    resp.headers["X-Content-Type-Options"] = "nosniff"
    return resp


# ---------------------------------------------------------------------------
# API: Som (összesítő) fájlok
# ---------------------------------------------------------------------------


@app.route("/api/summary/<path:category>", methods=["GET"])
def get_summary(category):
    """Lekéri egy főmenü ág összesítőjét."""
    ensure_db()
    summary_path = DATA_DIR / category / SUMMARY_FILENAME
    if not _inside_data(DATA_DIR / category):
        abort(403)

    if summary_path.exists():
        data = load_json(summary_path)
    else:
        data = {
            "category": category,
            "notes": "",
            "created_at": datetime.now().isoformat(),
            "updated_at": datetime.now().isoformat(),
        }

    # Dinamikus adatok hozzáadása
    folder = DATA_DIR / category
    if folder.exists():
        all_images = list(folder.rglob("*"))
        data["total_images"] = sum(
            1
            for f in all_images
            if is_image(f)
            and not any(p.name.startswith(SKIPPED_DIR_PREFIXES) for p in f.parents)
        )
        data["read_count"] = _count_read(category)

    return jsonify(data)


@app.route("/api/summary/<path:category>", methods=["POST"])
def save_summary(category):
    """Menti egy főmenü ág összesítőjét."""
    ensure_db()
    summary_path = DATA_DIR / category / SUMMARY_FILENAME

    # Biztonsági ellenőrzés
    try:
        summary_path.resolve().relative_to(DATA_DIR.resolve())
    except ValueError:
        abort(403)

    data = request.get_json() or {}
    data["category"] = category
    data["updated_at"] = datetime.now().isoformat()

    if not summary_path.parent.exists():
        abort(404)

    save_json(summary_path, data)
    return jsonify({"status": "ok"})


# ---------------------------------------------------------------------------
# API: Beolvasás napló
# ---------------------------------------------------------------------------


def _load_read_log() -> list:
    ensure_db()
    data = load_json(READ_LOG_FILE)
    return data.get("entries", [])


def _save_read_log(entries: list):
    save_json(READ_LOG_FILE, {"entries": entries})


def _is_read(image_path: str) -> bool:
    """Ellenőrzi, hogy egy képet már beolvastak-e."""
    entries = _load_read_log()
    return any(e["image_path"] == image_path for e in entries)


def _count_read(prefix: str) -> int:
    """Megszámolja egy mappa beolvasott képeit."""
    entries = _load_read_log()
    return sum(
        1
        for e in entries
        if e["image_path"].startswith(prefix + "/") or e["image_path"] == prefix
    )


@app.route("/api/read-log", methods=["GET"])
def get_read_log():
    """Visszaadja a beolvasási naplót."""
    ensure_db()
    entries = _load_read_log()

    # Szűrés opcionális
    category = request.args.get("category")
    if category:
        entries = [e for e in entries if _in_category(e["image_path"], category)]

    return jsonify({"entries": entries, "total": len(entries)})


@app.route("/api/read-log", methods=["POST"])
def add_read_log():
    """Rögzíti egy kép beolvasását. Dupla beolvasást elkerüli."""
    ensure_db()
    data = request.get_json()

    if not data or "image_path" not in data:
        return jsonify({"error": "image_path kötelező"}), 400

    image_path = data["image_path"]

    # Biztonsági ellenőrzés
    full_path = DATA_DIR / image_path
    try:
        full_path.resolve().relative_to(DATA_DIR.resolve())
    except ValueError:
        abort(403)

    entries = _load_read_log()

    # Dupla beolvasás elkerülése
    if any(e["image_path"] == image_path for e in entries):
        return jsonify(
            {"status": "already_read", "message": "Már be lett olvasva"}
        ), 200

    entry = {
        "image_path": image_path,
        "read_at": datetime.now().isoformat(),
        "category": image_path.split("/")[0] if "/" in image_path else image_path,
        "subcategory": image_path.split("/")[1] if image_path.count("/") >= 1 else "",
    }
    entries.append(entry)
    _save_read_log(entries)

    return jsonify({"status": "ok", "entry": entry}), 201


@app.route("/api/read-log/<path:image_path>", methods=["DELETE"])
def delete_read_log(image_path):
    """Törli egy kép beolvasási bejegyzését (visszaállítja olvasatlanra)."""
    ensure_db()
    entries = _load_read_log()
    new_entries = [e for e in entries if e["image_path"] != image_path]

    if len(new_entries) == len(entries):
        return jsonify({"error": "Nem található"}), 404

    _save_read_log(new_entries)
    return jsonify({"status": "ok"})


@app.route("/api/read-log/reset", methods=["POST"])
def reset_read_log():
    """Törli az összes beolvasási bejegyzést (vagy egy kategóriáét)."""
    ensure_db()
    data = request.get_json() or {}
    category = data.get("category")

    entries = _load_read_log()
    if category:
        new_entries = [e for e in entries if not _in_category(e["image_path"], category)]
    else:
        new_entries = []

    _save_read_log(new_entries)
    return jsonify({"status": "ok", "deleted": len(entries) - len(new_entries)})


# ---------------------------------------------------------------------------
# API: Admin beállítások
# ---------------------------------------------------------------------------


@app.route("/api/admin", methods=["GET"])
def get_admin():
    """Lekéri az admin beállításokat."""
    ensure_db()
    return jsonify(load_json(ADMIN_CONFIG_FILE))


@app.route("/api/admin", methods=["POST"])
def save_admin():
    """Menti az admin beállításokat."""
    ensure_db()
    data = request.get_json()
    if not data:
        return jsonify({"error": "Nincs adat"}), 400

    # Meglévő config betöltése és frissítése
    current = load_json(ADMIN_CONFIG_FILE)
    current.update(data)
    current["updated_at"] = datetime.now().isoformat()

    save_json(ADMIN_CONFIG_FILE, current)
    return jsonify({"status": "ok", "config": current})


# ---------------------------------------------------------------------------
# API: JSON Adatszerkesztő  (/api/jsondata)
# ---------------------------------------------------------------------------


def _jsondata_path(filename: str) -> Path:
    """Ellenőrzött útvonal – csak a JSONDATA_DIR-en belüli .json fájlokhoz."""
    if not filename.endswith(".json") or "/" in filename or "\\" in filename:
        abort(403)
    path = (JSONDATA_DIR / filename).resolve()
    try:
        path.relative_to(JSONDATA_DIR.resolve())
    except ValueError:
        abort(403)
    return path


def _load_jsondata(filename: str) -> list:
    """Betölt egy JSON adatfájlt, listát ad vissza."""
    path = _jsondata_path(filename)
    if not path.exists():
        abort(404)
    raw = json.loads(path.read_text(encoding="utf-8"))
    # Mindkét formátum támogatása: lista vagy {data:[…]}
    if isinstance(raw, list):
        return raw
    return raw.get("data", [])


def _save_jsondata(filename: str, data: list):
    """Elmenti a lista adatokat JSON-ba."""
    path = _jsondata_path(filename)
    _atomic_write_json(path, data)


def _next_id(data: list) -> int:
    if not data:
        return 1
    return max((item.get("id", 0) for item in data), default=0) + 1


@app.route("/api/jsondata/files", methods=["GET"])
def jsondata_list_files():
    """Visszaadja az összes JSON adatfájl listáját a JSONDATA_DIR-ből."""
    JSONDATA_DIR.mkdir(parents=True, exist_ok=True)
    files = [
        f.name
        for f in sorted(JSONDATA_DIR.iterdir())
        if f.is_file() and f.suffix == ".json" and not f.name.startswith(".")
    ]
    return jsonify({"files": files})


@app.route("/api/jsondata/<filename>", methods=["GET"])
def jsondata_get(filename):
    """Betölti a teljes JSON adatfájlt."""
    data = _load_jsondata(filename)
    return jsonify({"data": data, "count": len(data)})


@app.route("/api/jsondata/<filename>", methods=["POST"])
def jsondata_save_all(filename):
    """Teljes lista felülírása (Mentés gomb)."""
    body = request.get_json()
    if not isinstance(body, list):
        return jsonify({"error": "Lista szükséges"}), 400
    _save_jsondata(filename, body)
    return jsonify({"status": "ok", "count": len(body)})


@app.route("/api/jsondata/<filename>/item", methods=["POST"])
def jsondata_add_item(filename):
    """Új elem hozzáadása."""
    data = _load_jsondata(filename)
    item = request.get_json() or {}
    item["id"] = _next_id(data)
    data.append(item)
    _save_jsondata(filename, data)
    return jsonify({"status": "ok", "item": item}), 201


@app.route("/api/jsondata/<filename>/item/<int:item_id>", methods=["PUT"])
def jsondata_update_item(filename, item_id):
    """Meglévő elem frissítése."""
    data = _load_jsondata(filename)
    item = request.get_json() or {}
    item["id"] = item_id
    idx = next((i for i, r in enumerate(data) if r.get("id") == item_id), None)
    if idx is None:
        return jsonify({"error": "Nem található"}), 404
    data[idx] = item
    _save_jsondata(filename, data)
    return jsonify({"status": "ok", "item": item})


@app.route("/api/jsondata/<filename>/item/<int:item_id>", methods=["DELETE"])
def jsondata_delete_item(filename, item_id):
    """Elem törlése."""
    data = _load_jsondata(filename)
    new_data = [r for r in data if r.get("id") != item_id]
    if len(new_data) == len(data):
        return jsonify({"error": "Nem található"}), 404
    _save_jsondata(filename, new_data)
    return jsonify({"status": "ok", "deleted": item_id})


@app.route("/api/jsondata/<filename>/export/json", methods=["GET"])
def jsondata_export_json(filename):
    """JSON export letöltés."""
    path = _jsondata_path(filename)
    if not path.exists():
        abort(404)
    return send_file(
        str(path),
        mimetype="application/json",
        as_attachment=True,
        download_name=filename,
    )


@app.route("/api/jsondata/<filename>/export/csv", methods=["GET"])
def jsondata_export_csv(filename):
    """CSV export letöltés."""
    import csv
    import io

    data = _load_jsondata(filename)
    # Fejléc: az alap mezők elöl, utánuk minden elem többi kulcsa első előfordulási sorrendben
    fieldnames = ["id", "title", "url", "category", "categoryA", "categoryB", "showDate", "note"]
    for row in data:
        for key in row:
            if key not in fieldnames:
                fieldnames.append(key)
    output = io.StringIO()
    writer = csv.DictWriter(output, fieldnames=fieldnames)
    writer.writeheader()
    writer.writerows(data)
    csv_bytes = output.getvalue().encode("utf-8-sig")  # BOM Excel kompatibilis
    return app.response_class(
        csv_bytes,
        mimetype="text/csv",
        headers={
            "Content-Disposition": f"attachment; filename={filename.replace('.json', '.csv')}"
        },
    )


# ── KATEGÓRIA API — backend patch ────────────────────────────────────────────
# Beillesztve az app.py végére (az if __name__ == "__main__": sor elé)
# ─────────────────────────────────────────────────────────────────────────────

CATEGORIES_FILE = DB_DIR / "admin_categories.json"


def _load_categories() -> dict:
    """Betölti a kategóriákat a db fájlból."""
    if not CATEGORIES_FILE.exists():
        return {"category": [], "categoryA": [], "categoryB": []}
    try:
        return json.loads(CATEGORIES_FILE.read_text(encoding="utf-8"))
    except Exception:
        return {"category": [], "categoryA": [], "categoryB": []}


def _save_categories(data: dict):
    """Elmenti a kategóriákat."""
    DB_DIR.mkdir(exist_ok=True)
    _atomic_write_json(CATEGORIES_FILE, data)


@app.route("/api/categories", methods=["GET"])
def get_categories():
    """Visszaadja a mentett kategórialistákat."""
    return jsonify(_load_categories())


@app.route("/api/categories", methods=["POST"])
def save_categories():
    """Elmenti a kategórialistákat."""
    data = request.get_json()
    if not isinstance(data, dict):
        return jsonify({"error": "Dict szükséges"}), 400
    # Csak az ismert kulcsokat mentjük
    merged = _load_categories()
    for key in ("category", "categoryA", "categoryB"):
        if key in data and isinstance(data[key], list):
            # Deduplikálás és rendezés
            merged[key] = sorted(set(str(v) for v in data[key] if v))
    _save_categories(merged)
    return jsonify(merged)


@app.route("/api/categories/extract", methods=["POST"])
def extract_categories():
    """
    Végigolvassa az összes JSON adatfájlt és kinyeri az egyedi
    kategória értékeket. Összeolvasztja a meglévő listával.
    """
    existing = _load_categories()
    cats = set(existing.get("category", []))
    catsA = set(existing.get("categoryA", []))
    catsB = set(existing.get("categoryB", []))

    if JSONDATA_DIR.exists():
        for f in JSONDATA_DIR.iterdir():
            if not f.is_file() or f.suffix != ".json":
                continue
            try:
                raw = json.loads(f.read_text(encoding="utf-8"))
                items = raw if isinstance(raw, list) else raw.get("data", [])
                for item in items:
                    if isinstance(item, dict):
                        if item.get("category"):
                            cats.add(str(item["category"]).strip())
                        if item.get("categoryA"):
                            catsA.add(str(item["categoryA"]).strip())
                        if item.get("categoryB"):
                            catsB.add(str(item["categoryB"]).strip())
            except Exception:
                continue

    result = {
        "category": sorted(c for c in cats if c),
        "categoryA": sorted(c for c in catsA if c),
        "categoryB": sorted(c for c in catsB if c),
    }
    _save_categories(result)
    return jsonify(result)


# ---------------------------------------------------------------------------
# API: Parancsok – fájlrendszer-alapú szkript beolvasás
# ---------------------------------------------------------------------------

PARANCSOK_DIR = DATA_DIR / "Parancsok"
SCRIPT_EXTENSIONS = {".sh", ".bat", ".py", ".ps1", ".zsh", ".bash"}


@app.route("/api/parancsok/files", methods=["GET"])
def parancsok_list_files():
    """Visszaadja a Parancsok mappa alkönyvtárainak script fájljait."""
    if not PARANCSOK_DIR.exists():
        return jsonify({"groups": []})

    groups = []
    for group_dir in sorted(PARANCSOK_DIR.iterdir()):
        if not group_dir.is_dir() or is_skipped_dir(group_dir):
            continue
        files = []
        for f in sorted(group_dir.iterdir()):
            if f.is_file() and f.suffix.lower() in SCRIPT_EXTENSIONS and not f.name.startswith("."):
                try:
                    content = f.read_text(encoding="utf-8")
                except Exception:
                    content = ""
                files.append({
                    "name": f.name,
                    "content": content,
                    "modified": f.stat().st_mtime,
                })
        if files:
            groups.append({"group": group_dir.name, "files": files})

    return jsonify({"groups": groups})


# ---------------------------------------------------------------------------
# API: Scripts és Paths – JSON perzisztencia
# ---------------------------------------------------------------------------

SCRIPT_GROUPS = {
    "Mac-Script":   DATA_DIR / "Parancsok" / "Mac-Script"   / "kartyalistMac.json",
    "Win-Script":   DATA_DIR / "Parancsok" / "Win-Script"   / "kartyalistWin.json",
    "Munka-Script": DATA_DIR / "Parancsok" / "Munka-Script" / "kartyalistMunka.json",
}
PATH_GROUPS = {
    "Mac":     DATA_DIR / "Utvonalak" / "Mac"     / "kartyalistMac.json",
    "NAS":     DATA_DIR / "Utvonalak" / "NAS"     / "kartyalistNAS.json",
    "Windows": DATA_DIR / "Utvonalak" / "Windows" / "kartyalistWindows.json",
}
PROGRAM_GROUPS = {
    "Mac":     DATA_DIR / "TelepitettProgramok" / "Mac"     / "kartyalistMac.json",
    "NAS":     DATA_DIR / "TelepitettProgramok" / "NAS"     / "kartyalistNAS.json",
    "Windows": DATA_DIR / "TelepitettProgramok" / "Windows" / "kartyalistWindows.json",
}
ADAT_GROUPS = {
    "txt":      DATA_DIR / "Adatok" / "txt"      / "kartyalistTxt.json",
    "markdown": DATA_DIR / "Adatok" / "markdown" / "kartyalistMd.json",
    "mermaid":  DATA_DIR / "Adatok" / "mermaid"  / "kartyalistMermaid.json",
    "html":     DATA_DIR / "Adatok" / "html"      / "kartyalistHtml.json",
}


def _read_kartyalist(path: Path) -> list:
    if path.exists():
        try:
            data = json.loads(path.read_text(encoding="utf-8"))
            if isinstance(data, dict):
                return data.get("kartyalist", [])
            if isinstance(data, list):
                return data
        except Exception:
            pass
    return []


def _write_kartyalist(path: Path, items: list) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    _atomic_write_json(path, {"kartyalist": items})


def _today() -> str:
    """A mai nap helyi idő szerint (a kártyák datecrate/dateupdate mezőjéhez)."""
    return datetime.now().strftime("%Y-%m-%d")


def _remove_program_image(item) -> None:
    """A kártya képfájljának törlése (csak a data/-n belül)."""
    if not item or not item.get("image"):
        return
    img_path = DATA_DIR / item["image"]
    try:
        img_path.resolve().relative_to(DATA_DIR.resolve())
        if img_path.exists():
            img_path.unlink()
    except (ValueError, OSError):
        pass


def _register_kartya_routes(api: str, groups: dict, on_delete=None) -> None:
    """Kártyalista-modul CRUD-végpontjai: GET /api/<api>/<group>, PUT és DELETE /api/<api>/<group>/<uuid>.
    A Parancsok, Útvonalak, Telepített programok és Adatok ugyanígy működik; az endpoint-nevek a régiek
    (pl. scripts_list, paths_upsert). on_delete(item): törlés előtti teendő (pl. programkép)."""

    def kartya_list(group):
        if group not in groups:
            return jsonify({"error": "ismeretlen csoport"}), 404
        return jsonify(_read_kartyalist(groups[group]))

    def kartya_upsert(group, uuid):
        if group not in groups:
            return jsonify({"error": "ismeretlen csoport"}), 404
        f = groups[group]
        items = _read_kartyalist(f)
        body = request.get_json(force=True) or {}
        body["uuid"] = uuid
        body["dateupdate"] = _today()
        items = [i for i in items if str(i.get("uuid")) != str(uuid)]
        items.append(body)
        _write_kartyalist(f, items)
        return jsonify(body)

    def kartya_delete(group, uuid):
        if group not in groups:
            return jsonify({"error": "ismeretlen csoport"}), 404
        f = groups[group]
        items = _read_kartyalist(f)
        if on_delete:
            on_delete(next((i for i in items if str(i.get("uuid")) == str(uuid)), None))
        _write_kartyalist(f, [i for i in items if str(i.get("uuid")) != str(uuid)])
        return jsonify({"ok": True})

    app.add_url_rule(f"/api/{api}/<group>", f"{api}_list", kartya_list, methods=["GET"])
    app.add_url_rule(f"/api/{api}/<group>/<uuid>", f"{api}_upsert", kartya_upsert, methods=["PUT"])
    app.add_url_rule(f"/api/{api}/<group>/<uuid>", f"{api}_delete", kartya_delete, methods=["DELETE"])


_register_kartya_routes("scripts", SCRIPT_GROUPS)
_register_kartya_routes("paths", PATH_GROUPS)
_register_kartya_routes("programok", PROGRAM_GROUPS, on_delete=_remove_program_image)
_register_kartya_routes("adatok", ADAT_GROUPS)


PROGRAM_IMAGE_EXTENSIONS = {".png", ".jpg", ".jpeg", ".gif", ".webp"}


def _update_program_item(group, uuid, **fields):
    f = PROGRAM_GROUPS[group]
    items = _read_kartyalist(f)
    item = next((i for i in items if str(i.get("uuid")) == str(uuid)), None)
    if item is None:
        return None
    item.update(fields)
    item["dateupdate"] = _today()
    _write_kartyalist(f, items)
    return item


@app.route("/api/programok/<group>/<uuid>/image", methods=["POST"])
def programok_upload_image(group, uuid):
    if group not in PROGRAM_GROUPS:
        return jsonify({"error": "ismeretlen csoport"}), 404
    file = request.files.get("image")
    if not file or not file.filename:
        return jsonify({"error": "nincs kép megadva"}), 400
    ext = Path(secure_filename(file.filename)).suffix.lower()
    if ext not in PROGRAM_IMAGE_EXTENSIONS:
        return jsonify({"error": "nem támogatott képformátum"}), 400

    images_dir = PROGRAM_GROUPS[group].parent / "images"
    images_dir.mkdir(parents=True, exist_ok=True)
    dest = images_dir / f"{uuid}{ext}"
    file.save(str(dest))

    rel_path = str(dest.relative_to(DATA_DIR))
    item = _update_program_item(group, uuid, image=rel_path)
    if item is None:
        return jsonify({"error": "ismeretlen program"}), 404
    return jsonify(item)


@app.route("/api/programok/<group>/<uuid>/image", methods=["DELETE"])
def programok_delete_image(group, uuid):
    if group not in PROGRAM_GROUPS:
        return jsonify({"error": "ismeretlen csoport"}), 404
    items = _read_kartyalist(PROGRAM_GROUPS[group])
    _remove_program_image(next((i for i in items if str(i.get("uuid")) == str(uuid)), None))
    item = _update_program_item(group, uuid, image="")
    if item is None:
        return jsonify({"error": "ismeretlen program"}), 404
    return jsonify(item)


# ---------------------------------------------------------------------------
# API: Adatok (txt / markdown / mermaid / html fájlnéző)
# ---------------------------------------------------------------------------


# ---------------------------------------------------------------------------
# Fájlrendszer böngésző
# ---------------------------------------------------------------------------


def _fs_roots():
    """A fájlböngésző és -olvasó engedélyezett gyökerei."""
    return [DATA_DIR.resolve(), NAS_DIR.resolve()]


def _fs_root_of(target: Path):
    """A (már feloldott) útvonal gyökere, vagy None: gyökéren kívül, illetve rejtett elem (.env, .git) az útban."""
    for root in _fs_roots():
        try:
            rel = target.relative_to(root)
        except ValueError:
            continue
        if any(part.startswith(".") for part in rel.parts):
            return None
        return root
    return None


@app.route("/api/browse", methods=["GET"])
def browse_filesystem():
    """Szerver fájlrendszer böngésző — könyvtár tartalmát listázza."""
    req_path = request.args.get("path", "/")
    try:
        target = Path(req_path).resolve()
    except Exception:
        return jsonify({"error": "Érvénytelen útvonal"}), 400

    root = _fs_root_of(target)
    if root is None or not target.is_dir():
        # A gyökereken kívül csak a gyökerek listája látszik (virtuális „/”)
        return jsonify({"path": "/", "parent": None, "files": [],
                        "dirs": [str(r).lstrip("/") for r in _fs_roots() if r.is_dir()]})

    try:
        entries = list(target.iterdir())
        dirs = sorted(
            [d.name for d in entries if d.is_dir() and not d.name.startswith((".", "@"))],
            key=str.lower,
        )
        files = sorted(
            [f.name for f in entries if f.is_file() and not f.name.startswith(".")],
            key=str.lower,
        )
    except PermissionError:
        return jsonify({"error": "Hozzáférés megtagadva"}), 403

    parent = "/" if target == root else str(target.parent)

    return jsonify({
        "path": str(target),
        "parent": parent,
        "dirs": dirs,
        "files": files,
    })


# ---------------------------------------------------------------------------
# Szövegfájl olvasó (script tartalom betöltéséhez)
# ---------------------------------------------------------------------------

@app.route("/api/readfile", methods=["GET"])
def read_text_file():
    """Szöveges fájl tartalmát adja vissza — script kártyák fájl betöltéséhez."""
    req_path = request.args.get("path", "")
    try:
        target = Path(req_path).resolve()
    except Exception:
        return jsonify({"error": "Érvénytelen útvonal"}), 400
    if _fs_root_of(target) is None:
        return jsonify({"error": "Hozzáférés megtagadva"}), 403
    if not target.exists() or not target.is_file():
        return jsonify({"error": "Fájl nem található"}), 404
    try:
        content = target.read_text(encoding="utf-8", errors="replace")
        return jsonify({"content": content, "path": str(target)})
    except PermissionError:
        return jsonify({"error": "Hozzáférés megtagadva"}), 403


# ---------------------------------------------------------------------------
# API: URL duplikátum kereső — összes JSON fájl
# ---------------------------------------------------------------------------


@app.route("/api/jsondata/duplicates", methods=["GET"])
def jsondata_find_duplicates():
    """URL duplikátumok keresése az összes JSON adatfájlban."""
    url_map = {}
    if JSONDATA_DIR.exists():
        for f in sorted(JSONDATA_DIR.iterdir()):
            if not f.is_file() or f.suffix != ".json":
                continue
            try:
                raw = json.loads(f.read_text(encoding="utf-8"))
                items = raw if isinstance(raw, list) else raw.get("data", [])
                for item in items:
                    if not isinstance(item, dict) or not item.get("url"):
                        continue
                    key = item["url"].strip().lower().rstrip("/")
                    if key not in url_map:
                        url_map[key] = []
                    url_map[key].append({
                        "file": f.name,
                        "id": item.get("id"),
                        "title": item.get("title", ""),
                        "url": item.get("url", ""),
                        "showDate": item.get("showDate", ""),
                    })
            except Exception:
                continue

    duplicates = [
        {"url": url, "count": len(occurrences), "items": occurrences}
        for url, occurrences in url_map.items()
        if len(occurrences) > 1
    ]
    duplicates.sort(key=lambda d: d["count"], reverse=True)

    return jsonify({
        "total_groups": len(duplicates),
        "total_items": sum(d["count"] for d in duplicates),
        "duplicates": duplicates,
    })


# ---------------------------------------------------------------------------
# RustDesk API
# ---------------------------------------------------------------------------

def _device_to_dict(row):
    return {
        "id": row["id"],
        "name": row["name"],
        "rustdesk_id": row["rustdesk_id"] or "",
        "device_type": row["device_type"] or "Egyéb",
        "location": row["location"] or "Egyéb",
        "ip_address": row["ip_address"] or "",
        "mac_address": row["mac_address"] or "",
        "notes": row["notes"] or "",
        "is_active": bool(row["is_active"]),
        "created_at": row["created_at"] or "",
        "updated_at": row["updated_at"] or "",
    }


@app.route("/api/rustdesk/devices", methods=["GET"])
def rustdesk_list():
    init_rustdesk_db()
    with _rustdesk_conn() as conn:
        rows = conn.execute("SELECT * FROM rustdesk_devices ORDER BY name").fetchall()
    return jsonify([_device_to_dict(r) for r in rows])


@app.route("/api/rustdesk/devices", methods=["POST"])
def rustdesk_create():
    init_rustdesk_db()
    d = request.get_json(force=True)
    now = datetime.now(timezone.utc).replace(tzinfo=None).isoformat()  # UTC, a régi formátumban
    with _rustdesk_conn() as conn:
        cur = conn.execute(
            """INSERT INTO rustdesk_devices
               (name, rustdesk_id, device_type, location, ip_address, mac_address, notes, is_active, created_at, updated_at)
               VALUES (?,?,?,?,?,?,?,?,?,?)""",
            (
                d.get("name", ""),
                d.get("rustdesk_id", ""),
                d.get("device_type", "Egyéb"),
                d.get("location", "Egyéb"),
                d.get("ip_address", ""),
                d.get("mac_address", ""),
                d.get("notes", ""),
                1 if d.get("is_active", True) else 0,
                now, now,
            ),
        )
        row = conn.execute("SELECT * FROM rustdesk_devices WHERE id=?", (cur.lastrowid,)).fetchone()
    return jsonify(_device_to_dict(row)), 201


@app.route("/api/rustdesk/devices/<int:dev_id>", methods=["PUT"])
def rustdesk_update(dev_id):
    init_rustdesk_db()
    d = request.get_json(force=True)
    now = datetime.now(timezone.utc).replace(tzinfo=None).isoformat()  # UTC, a régi formátumban
    with _rustdesk_conn() as conn:
        conn.execute(
            """UPDATE rustdesk_devices SET
               name=?, rustdesk_id=?, device_type=?, location=?,
               ip_address=?, mac_address=?, notes=?, is_active=?, updated_at=?
               WHERE id=?""",
            (
                d.get("name", ""),
                d.get("rustdesk_id", ""),
                d.get("device_type", "Egyéb"),
                d.get("location", "Egyéb"),
                d.get("ip_address", ""),
                d.get("mac_address", ""),
                d.get("notes", ""),
                1 if d.get("is_active", True) else 0,
                now, dev_id,
            ),
        )
        row = conn.execute("SELECT * FROM rustdesk_devices WHERE id=?", (dev_id,)).fetchone()
    if not row:
        abort(404)
    return jsonify(_device_to_dict(row))


@app.route("/api/rustdesk/devices/<int:dev_id>", methods=["DELETE"])
def rustdesk_delete(dev_id):
    init_rustdesk_db()
    with _rustdesk_conn() as conn:
        conn.execute("DELETE FROM rustdesk_devices WHERE id=?", (dev_id,))
    return jsonify({"ok": True})


_HOSTNAME_RE = re.compile(r"[A-Za-z0-9](?:[A-Za-z0-9.-]{0,252})")


def _valid_ping_target(v: str) -> bool:
    """IPv4/IPv6 cím vagy egyszerű gépnév (betűvel/számmal kezdődik, szóköz és kapcsoló nélkül)."""
    try:
        ipaddress.ip_address(v)
        return True
    except ValueError:
        return bool(_HOSTNAME_RE.fullmatch(v))


@app.route("/api/rustdesk/devices/<int:dev_id>/ping", methods=["POST"])
def rustdesk_ping(dev_id):
    init_rustdesk_db()
    with _rustdesk_conn() as conn:
        row = conn.execute("SELECT ip_address FROM rustdesk_devices WHERE id=?", (dev_id,)).fetchone()
    if not row or not row["ip_address"]:
        return jsonify({"ok": False, "error": "Nincs IP cím megadva"}), 400
    ip = row["ip_address"].strip()
    if not _valid_ping_target(ip):  # '-' kezdetű érték a ping kapcsolója lenne
        return jsonify({"ok": False, "error": "Érvénytelen IP-cím vagy gépnév"}), 400
    try:
        result = subprocess.run(
            ["ping", "-c", "1", "-W", "1", ip],
            capture_output=True, timeout=5
        )
        alive = result.returncode == 0
    except Exception as e:
        return jsonify({"ok": False, "error": str(e)}), 500
    return jsonify({"ok": alive, "ip": ip})


@app.route("/api/rustdesk/devices/<int:dev_id>/wol", methods=["POST"])
def rustdesk_wol(dev_id):
    init_rustdesk_db()
    with _rustdesk_conn() as conn:
        row = conn.execute("SELECT mac_address FROM rustdesk_devices WHERE id=?", (dev_id,)).fetchone()
    if not row or not row["mac_address"]:
        return jsonify({"ok": False, "error": "Nincs MAC cím megadva"}), 400
    mac = row["mac_address"].strip()
    try:
        import wakeonlan
        wakeonlan.send_magic_packet(mac)
        return jsonify({"ok": True, "mac": mac})
    except ImportError:
        # wakeonlan csomag nélkül: raw socket implementáció
        import socket, struct
        mac_bytes = bytes.fromhex(mac.replace(":", "").replace("-", ""))
        magic = b'\xff' * 6 + mac_bytes * 16
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
            s.setsockopt(socket.SOL_SOCKET, socket.SO_BROADCAST, 1)
            s.sendto(magic, ('<broadcast>', 9))
        return jsonify({"ok": True, "mac": mac})
    except Exception as e:
        return jsonify({"ok": False, "error": str(e)}), 500


# ---------------------------------------------------------------------------
# GitHub verzió-check proxy
# ---------------------------------------------------------------------------

GITHUB_REPO = os.environ.get("GITHUB_REPO", "")  # "tulajdonos/repó"; üresen nincs verziójelzés


@app.route("/api/github/latest-commit", methods=["GET"])
def github_latest_commit():
    """A GitHub main ág legfrissebb commit SHA-ja és dátuma (szerver-oldali, tokennel)."""
    token = os.environ.get("GITHUB_TOKEN")
    if not token or not GITHUB_REPO:
        return jsonify({"error": "GITHUB_TOKEN vagy GITHUB_REPO nincs beállítva"}), 501

    req = urllib.request.Request(
        f"https://api.github.com/repos/{GITHUB_REPO}/commits/main",
        headers={
            "Authorization": f"Bearer {token}",
            "Accept": "application/vnd.github+json",
            "User-Agent": "home-dashboard",
        },
    )
    try:
        with urllib.request.urlopen(req, timeout=5) as resp:
            data = json.loads(resp.read())
    except (urllib.error.URLError, urllib.error.HTTPError):
        return jsonify({"error": "GitHub hívás sikertelen"}), 502

    sha = data.get("sha")
    if not sha:
        return jsonify({"error": "Váratlan GitHub válasz"}), 502
    commit = data.get("commit") or {}
    date = (commit.get("committer") or {}).get("date") or (commit.get("author") or {}).get("date")
    return jsonify({"sha": sha[:7], "date": date})


# ---------------------------------------------------------------------------
# GitHub-kiadásfigyelő: a könyvjelzőkben szereplő repók hivatalos kiadásai
# ---------------------------------------------------------------------------

# GitHub-útvonalak, amelyek nem felhasználó/repó párt jelölnek
_GITHUB_NON_OWNERS = {
    "topics", "orgs", "search", "features", "sponsors", "settings",
    "marketplace", "apps", "collections", "trending", "login",
}
_GITHUB_REPO_RE = re.compile(r"^[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+$")
_GITHUB_PER_PAGE = 100


def _parse_github_repo(url):
    """GitHub URL → 'owner/repo' (kisbetűvel, .git nélkül), vagy None ha nem repó."""
    m = re.match(r"^https?://(?:www\.)?github\.com/([^/?#]+)/([^/?#]+)", url or "")
    if not m:
        return None
    owner, repo = m.group(1).lower(), m.group(2).lower()
    if repo.endswith(".git"):
        repo = repo[:-4]
    if owner in _GITHUB_NON_OWNERS or not repo:
        return None
    return f"{owner}/{repo}"


def _normalize_releases(raw):
    """GitHub releases lista → [{tag, date, url}], draft/prerelease nélkül, dátum szerint csökkenő."""
    out = [
        {"tag": r.get("tag_name") or "", "date": r.get("published_at") or "", "url": r.get("html_url") or ""}
        for r in raw
        if not r.get("draft") and not r.get("prerelease") and r.get("published_at")
    ]
    out.sort(key=lambda r: r["date"], reverse=True)
    return out


def _pick_installed(releases, since):
    """Az időtag napján (since, YYYY-MM-DD) legfrissebb kiadás; ha nincs ilyen: üres.

    Ha a lista tele van (100 elem, nem lapozunk), a legrégebbi kapott kiadás az alap.
    """
    for r in releases:
        if r["date"][:10] <= since:
            return {"tag": r["tag"], "date": r["date"]}
    if len(releases) >= _GITHUB_PER_PAGE:
        return {"tag": releases[-1]["tag"], "date": releases[-1]["date"]}
    return {"tag": "", "date": ""}


@app.route("/api/github/releases", methods=["GET"])
def github_releases():
    """Egy repó hivatalos kiadásai + a since dátumkori kiinduló kiadás (szerver-oldali, tokennel)."""
    repo = request.args.get("repo", "")
    if not _GITHUB_REPO_RE.match(repo):
        return jsonify({"error": "Érvénytelen repo"}), 400
    token = os.environ.get("GITHUB_TOKEN")
    if not token:
        return jsonify({"error": "GITHUB_TOKEN nincs beállítva"}), 501

    req = urllib.request.Request(
        f"https://api.github.com/repos/{repo}/releases?per_page={_GITHUB_PER_PAGE}",
        headers={
            "Authorization": f"Bearer {token}",
            "Accept": "application/vnd.github+json",
            "User-Agent": "home-dashboard",
        },
    )
    try:
        with urllib.request.urlopen(req, timeout=10) as resp:
            raw = json.loads(resp.read())
    except urllib.error.HTTPError as e:
        if e.code == 404:
            return jsonify({"error": "Repó nem található"}), 404
        if e.code in (403, 429):
            return jsonify({"error": "GitHub rate limit"}), 429
        return jsonify({"error": "GitHub hívás sikertelen"}), 502
    except (urllib.error.URLError, TimeoutError, ValueError):
        return jsonify({"error": "GitHub hívás sikertelen"}), 502

    releases = _normalize_releases(raw if isinstance(raw, list) else [])
    since = request.args.get("since")
    return jsonify({
        "latest": releases[0] if releases else None,
        "installed": _pick_installed(releases, since) if since else None,
        "releases": releases,
    })


# ─────────────────────────────────────────────
# Útvonal-napló: TXT → JSON munkapéldány, szerkesztés, visszaírás a TXT-be
# simitas: off  (egyetlen kis fájl olvasása/írása)
# ─────────────────────────────────────────────
UTVONAL_NAPLO_TXT = DATA_DIR / "Adatok" / "txt" / "utvonal-naplo.txt"
UTVONAL_NAPLO_JSON = DATA_DIR / "Adatok" / "txt" / "utvonal-naplo.json"


def _utv_cd(path: str) -> str:
    """cd parancs idézőjel nélkül; szóköz elé \\, hogy terminálban működjön."""
    return "cd " + path.replace(" ", "\\ ")


def _utv_norm_note(note: str) -> str:
    """Megjegyzés a TXT-formátumhoz igazítva: üres sorok nélkül, '##' sorkezdet nélkül."""
    lines = [ln.strip() for ln in str(note).splitlines()]
    return "\n".join(("# " + ln.lstrip("#").strip()) if ln.startswith("##") else ln for ln in lines if ln)


def parse_utvonal_naplo(text: str) -> list:
    """'## dátum' / útvonal / megjegyzés blokkok → bejegyzésenként egy elem
    (azonos útvonalak NEM vonódnak össze, a megjegyzés sortörései megmaradnak), a legutóbbi elöl."""
    items = []
    for block in re.split(r"^## ", text, flags=re.M)[1:]:
        lines = [ln.strip() for ln in block.splitlines()]
        date = lines[0] if lines else ""
        rest = [ln for ln in lines[1:] if ln]
        if not rest:
            continue
        path = rest[0]
        items.append({"date": date, "path": path, "cd": _utv_cd(path), "note": "\n".join(rest[1:])})
    items.sort(key=lambda i: i["date"], reverse=True)
    return items


def _utv_save(state: dict) -> None:
    state["items"].sort(key=lambda i: i["date"], reverse=True)
    state["count"] = len(state["items"])
    _atomic_write_json(UTVONAL_NAPLO_JSON, state)


def _utv_keys(entries: list) -> list:
    """'dátum|útvonal' kulcsok; az azonos kulcs ismétlődései '#2', '#3'… utótagot kapnak
    (a lista sorrendjében számozva), így az egy percen belüli duplák sem vesznek el."""
    seen, keys = {}, []
    for e in entries:
        base = f'{e["date"]}|{e["path"]}'
        seen[base] = seen.get(base, 0) + 1
        keys.append(base if seen[base] == 1 else f"{base}#{seen[base]}")
    return keys


def _utv_load(text: str | None = None) -> dict:
    """A JSON munkapéldány betöltése (ha nincs vagy régi formátumú: üresből indul) és
    összevetése a TXT-vel: a kártyán nem szerkesztett elemeknél a TXT az irányadó
    (frissül, vagy kiesik, ha a TXT-ből eltűnt), a szerkesztettek megmaradnak,
    a TXT új bejegyzései bekerülnek. Mentés után visszaadja az állapotot."""
    state = None
    if UTVONAL_NAPLO_JSON.exists():
        try:
            state = json.loads(UTVONAL_NAPLO_JSON.read_text(encoding="utf-8"))
        except ValueError:
            state = None
    if not (isinstance(state, dict) and isinstance(state.get("items"), list)
            and all(isinstance(i, dict) and i.get("id") and "orig_key" in i for i in state["items"])):
        state = {"items": [], "sync_pending": False, "written_at": None}
    state.setdefault("sync_pending", False)
    state.setdefault("written_at", None)
    state["source"] = UTVONAL_NAPLO_TXT.name
    if text is None:
        text = UTVONAL_NAPLO_TXT.read_text(encoding="utf-8")
    entries = parse_utvonal_naplo(text)
    from_txt = dict(zip(_utv_keys(entries), entries))
    kept = []
    for i in state["items"]:
        if i.get("dirty"):
            kept.append(i)
        elif i["orig_key"] in from_txt:
            kept.append({**i, **from_txt[i["orig_key"]]})
    known = {i["orig_key"] for i in kept}
    for key, e in from_txt.items():
        if key not in known:
            kept.append({**e, "id": uuid.uuid4().hex, "orig_key": key, "dirty": False})
    state["items"] = kept
    _utv_save(state)
    return state


@app.route("/api/utvonal-naplo", methods=["GET"])
def utvonal_naplo_get():
    """A munkapéldány (szerkesztésekkel) + a TXT új bejegyzései."""
    if not UTVONAL_NAPLO_TXT.exists():
        return jsonify({"error": "Nincs utvonal-naplo.txt"}), 404
    return jsonify(_utv_load())


@app.route("/api/utvonal-naplo/<item_id>", methods=["PUT"])
def utvonal_naplo_put(item_id):
    """Egy bejegyzés megjegyzésének és/vagy útvonalának szerkesztése (csak a JSON-ba)."""
    if not UTVONAL_NAPLO_TXT.exists():
        return jsonify({"error": "Nincs utvonal-naplo.txt"}), 404
    state = _utv_load()
    item = next((i for i in state["items"] if i["id"] == item_id), None)
    if item is None:
        return jsonify({"error": "Nincs ilyen bejegyzés"}), 404
    body = request.get_json(silent=True) or {}
    if "path" in body:
        path = str(body["path"]).strip()
        if not path or "\n" in path or "\r" in path or path.startswith("#"):
            return jsonify({"error": "Az útvonal nem lehet üres, többsoros, és nem kezdődhet #-tel"}), 400
        item["path"], item["cd"] = path, _utv_cd(path)
    if "note" in body:
        item["note"] = _utv_norm_note(body["note"])
    item["dirty"] = True
    _utv_save(state)
    return jsonify({"item": item})


def format_utvonal_naplo(items: list) -> str:
    """Elemek → TXT a script formátumában, időrendben (legrégebbi elöl)."""
    blocks = []
    for i in sorted(items, key=lambda i: i["date"]):
        lines = [f'## {i["date"]}', i["path"]] + ([i["note"]] if i["note"] else [])
        blocks.append("\n".join(lines) + "\n")
    return "\n".join(blocks)


@app.route("/api/utvonal-naplo/writeback", methods=["POST"])
def utvonal_naplo_writeback():
    """A teljes munkapéldány visszaírása a TXT-be (előtte .bak másolat), majd szinkronjelzés."""
    if not UTVONAL_NAPLO_TXT.exists():
        return jsonify({"error": "Nincs utvonal-naplo.txt"}), 404
    # A script bármikor hozzáfűzhet: addig olvasunk újra, amíg a TXT nem változik
    # a beolvasás és az írás előkészítése között.
    for _ in range(5):
        text = UTVONAL_NAPLO_TXT.read_text(encoding="utf-8")
        state = _utv_load(text)
        if UTVONAL_NAPLO_TXT.read_text(encoding="utf-8") == text:
            break
    else:
        return jsonify({"error": "A TXT közben folyamatosan változott, próbáld újra"}), 409
    stamp = datetime.now().strftime('%Y%m%d-%H%M%S')
    backup = UTVONAL_NAPLO_TXT.with_name(f"{UTVONAL_NAPLO_TXT.name}.bak-{stamp}")
    backup.write_text(text, encoding="utf-8")  # pontosan az, amit összefésültünk
    tmp = UTVONAL_NAPLO_TXT.with_name(f"{UTVONAL_NAPLO_TXT.name}.tmp-{stamp}")
    tmp.write_text(format_utvonal_naplo(state["items"]), encoding="utf-8")
    os.replace(tmp, UTVONAL_NAPLO_TXT)  # csere egy lépésben, nem csonkítás+írás
    state["items"].sort(key=lambda i: i["date"], reverse=True)  # a kulcsszámozás a TXT-sorrendet követi
    for i, key in zip(state["items"], _utv_keys(state["items"])):
        i["orig_key"], i["dirty"] = key, False
    state["sync_pending"] = True
    state["written_at"] = datetime.now().isoformat(timespec="seconds")
    _utv_save(state)
    return jsonify({"status": "ok", "backup": backup.name, "count": state["count"]})


@app.route("/api/utvonal-naplo/sync-done", methods=["POST"])
def utvonal_naplo_sync_done():
    """A felhasználó jelzi, hogy a Mac-példányt kézzel szinkronizálta."""
    if not UTVONAL_NAPLO_TXT.exists():
        return jsonify({"error": "Nincs utvonal-naplo.txt"}), 404
    state = _utv_load()
    state["sync_pending"] = False
    _utv_save(state)
    return jsonify({"sync_pending": False})


def _debug_enabled():
    """Debug mód (Werkzeug-debugger, kód-újratöltés) csak FLASK_DEBUG=1/true mellett; élesben ki,
    mert a hibaoldal konzoljában a környezeti változók (jelszavak) is láthatók lehetnek."""
    return os.environ.get("FLASK_DEBUG", "").lower() in ("1", "true")


# ---------------------------------------------------------------------------
# Fő belépési pont
# ---------------------------------------------------------------------------

if __name__ == "__main__":
    ensure_db()
    init_rustdesk_db()
    print(f"Data directory: {DATA_DIR}")
    print(f"DB directory: {DB_DIR}")
    app.run(host="0.0.0.0", port=5001, debug=_debug_enabled())
