"""3. fázis: CRUD- és perzisztencia-tesztek a régi modulokra (galéria, read-log, admin, összesítő,
Parancsok, Útvonalak, Telepített programok, Adatok, RustDesk).

A perzisztenciát mindig lemezről újraolvasva ellenőrizzük (mint egy oldalfrissítés után).
A 2026-12-12-én talált 5 hiba tesztjei: útvonal-kilépés (képlista, összesítő),
read-log kategória-határ, hiányzó csoportmappa, ping kapcsoló-injekció.
"""
import io
import json
from pathlib import Path

import pytest

GOOD = {"Origin": "http://localhost:8084"}
PNG = b"\x89PNG\r\n\x1a\n" + b"0" * 16


@pytest.fixture
def env(app, tmp_path, monkeypatch):
    """Minden régi modul tmp-könyvtárra állítva; galéria: Kat/Al/{a,b}.png + Kat/Al/Mely/c.jpg."""
    data, db = tmp_path / "data", tmp_path / "db"
    (data / "Kat" / "Al" / "Mely").mkdir(parents=True)
    (data / "Kat" / "Al" / "a.png").write_bytes(PNG)
    (data / "Kat" / "Al" / "b.png").write_bytes(PNG)
    (data / "Kat" / "Al" / "Mely" / "c.jpg").write_bytes(PNG)
    (data / "Kat" / "Al" / "jegyzet.txt").write_text("nem kép", encoding="utf-8")
    (data / "Kat" / "@eaDir").mkdir()
    (data / "Kat2" / "X").mkdir(parents=True)
    (data / "Kat2" / "X" / "d.png").write_bytes(PNG)
    db.mkdir()
    monkeypatch.setattr(app, "DATA_DIR", data)
    monkeypatch.setattr(app, "DB_DIR", db)
    monkeypatch.setattr(app, "READ_LOG_FILE", db / "read_log.json")
    monkeypatch.setattr(app, "ADMIN_CONFIG_FILE", db / "admin_config.json")
    monkeypatch.setattr(app, "RUSTDESK_DB", db / "rustdesk.db")
    for name, groups in (("Parancsok", app.SCRIPT_GROUPS), ("Utvonalak", app.PATH_GROUPS),
                         ("TelepitettProgramok", app.PROGRAM_GROUPS), ("Adatok", app.ADAT_GROUPS)):
        for g, orig in list(groups.items()):
            monkeypatch.setitem(groups, g, data / name / g / orig.name)
            (data / name / g).mkdir(parents=True, exist_ok=True)   # élesben minden csoportmappa létezik
    return {"data": data, "db": db}


def disk(path):
    return json.loads(Path(path).read_text(encoding="utf-8"))


# ── Galéria: menü, képlista, kép ─────────────────────────────────────────
def test_menu_structure(client, env):
    menu = client.get("/api/menu").get_json()["menu"]
    names = [m["name"] for m in menu]
    assert {"Kat", "Kat2"} <= set(names) and names == sorted(names)   # minden data/ alatti mappa, ábécérendben
    kat = next(m for m in menu if m["name"] == "Kat")
    assert [s["name"] for s in kat["submenus"]] == ["Al"]          # @eaDir kimarad
    al = kat["submenus"][0]
    assert al["image_count"] == 2 and al["read_count"] == 0
    assert al["submenus"] == [{"name": "Mely", "path": "Kat/Al/Mely", "image_count": 1, "read_count": 0}]


def test_images_list_and_read_flag(client, env):
    client.post("/api/read-log", json={"image_path": "Kat/Al/a.png"})
    d = client.get("/api/images/Kat/Al").get_json()
    assert [(i["name"], i["read"]) for i in d["images"]] == [("a.png", True), ("b.png", False)]
    assert client.get("/api/images/Nincs").status_code == 404


def test_image_served(client, env):
    r = client.get("/api/image/Kat/Al/a.png")
    assert r.status_code == 200 and r.data == PNG
    assert client.get("/api/image/Kat/Al/nincs.png").status_code == 404


def test_images_list_rejects_traversal(client, env):
    (env["data"].parent / "kint").mkdir()
    (env["data"].parent / "kint" / "titok.png").write_bytes(PNG)
    assert client.get("/api/images/Kat/../../kint").status_code in (403, 404)


# ── Read-log ─────────────────────────────────────────────────────────────
def test_read_log_cycle_persists(client, env):
    r = client.post("/api/read-log", json={"image_path": "Kat/Al/a.png"})
    assert r.status_code == 201 and r.get_json()["entry"]["category"] == "Kat"
    assert client.post("/api/read-log", json={"image_path": "Kat/Al/a.png"}).get_json()["status"] == "already_read"
    client.post("/api/read-log", json={"image_path": "Kat2/X/d.png"})
    assert [e["image_path"] for e in disk(env["db"] / "read_log.json")["entries"]] == ["Kat/Al/a.png", "Kat2/X/d.png"]
    assert client.get("/api/read-log?category=Kat2").get_json()["total"] == 1
    assert client.delete("/api/read-log/Kat/Al/a.png").status_code == 200
    assert client.delete("/api/read-log/Kat/Al/a.png").status_code == 404
    assert [e["image_path"] for e in disk(env["db"] / "read_log.json")["entries"]] == ["Kat2/X/d.png"]


def test_read_log_validation(client, env):
    assert client.post("/api/read-log", json={}).status_code == 400
    assert client.post("/api/read-log", json={"image_path": "../../etc/passwd"}).status_code == 403


def test_read_log_reset_all(client, env):
    for p in ("Kat/Al/a.png", "Kat/Al/b.png"):
        client.post("/api/read-log", json={"image_path": p})
    assert client.post("/api/read-log/reset", json={}).get_json()["deleted"] == 2
    assert disk(env["db"] / "read_log.json")["entries"] == []


def test_read_log_reset_category_boundary(client, env):
    client.post("/api/read-log", json={"image_path": "Kat/Al/a.png"})
    client.post("/api/read-log", json={"image_path": "Kat2/X/d.png"})
    assert client.get("/api/read-log?category=Kat").get_json()["total"] == 1   # a szűrés is határral
    client.post("/api/read-log/reset", json={"category": "Kat"})
    assert [e["image_path"] for e in disk(env["db"] / "read_log.json")["entries"]] == ["Kat2/X/d.png"]


# ── Admin és összesítő ───────────────────────────────────────────────────
def test_admin_defaults_and_merge_persist(client, env):
    cfg = client.get("/api/admin").get_json()
    assert cfg["images_per_row"] == 4 and cfg["theme"] == "light"
    assert client.post("/api/admin", json={"theme": "dark"}).status_code == 200
    saved = disk(env["db"] / "admin_config.json")
    assert saved["theme"] == "dark" and saved["images_per_row"] == 4 and "updated_at" in saved
    assert client.post("/api/admin", json={}).status_code == 400


def test_summary_cycle(client, env):
    d = client.get("/api/summary/Kat").get_json()
    assert d["notes"] == "" and d["total_images"] == 3
    client.post("/api/read-log", json={"image_path": "Kat/Al/a.png"})
    assert client.post("/api/summary/Kat", json={"notes": "jegyzet"}).status_code == 200
    assert disk(env["data"] / "Kat" / "_summary.json")["notes"] == "jegyzet"
    d = client.get("/api/summary/Kat").get_json()
    assert d["notes"] == "jegyzet" and d["read_count"] == 1
    assert client.post("/api/summary/Nincs", json={}).status_code == 404
    assert client.post("/api/summary/../../kint", json={}).status_code in (403, 404)


def test_summary_get_rejects_traversal(client, env):
    (env["data"].parent / "kint").mkdir()
    (env["data"].parent / "kint" / "x.png").write_bytes(PNG)
    assert client.get("/api/summary/Kat/../../kint").status_code in (403, 404)


# ── Kártyalista-modulok: Parancsok, Útvonalak, Programok, Adatok ─────────
KARTYA = [("scripts", "SCRIPT_GROUPS"), ("paths", "PATH_GROUPS"), ("programok", "PROGRAM_GROUPS"), ("adatok", "ADAT_GROUPS")]


@pytest.mark.parametrize("api,groups", KARTYA)
def test_kartya_crud_persists(client, env, app, api, groups):
    group = next(iter(getattr(app, groups)))
    f = getattr(app, groups)[group]
    assert client.get(f"/api/{api}/{group}").get_json() == []          # nincs még fájl
    r = client.put(f"/api/{api}/{group}/u1", json={"name": "Első", "note": "ű"}, headers=GOOD)
    assert r.status_code == 200 and r.get_json()["uuid"] == "u1" and r.get_json()["dateupdate"]
    client.put(f"/api/{api}/{group}/u2", json={"name": "Második"}, headers=GOOD)
    client.put(f"/api/{api}/{group}/u1", json={"name": "Első v2"}, headers=GOOD)   # módosítás, nem duplikálás
    items = disk(f)["kartyalist"]                                             # lemezről, mint frissítés után
    assert sorted((i["uuid"], i["name"]) for i in items) == [("u1", "Első v2"), ("u2", "Második")]
    assert [i["name"] for i in client.get(f"/api/{api}/{group}").get_json()] == ["Második", "Első v2"]
    assert client.delete(f"/api/{api}/{group}/u2", headers=GOOD).get_json() == {"ok": True}
    assert [i["uuid"] for i in disk(f)["kartyalist"]] == ["u1"]
    assert client.delete(f"/api/{api}/{group}/nincs", headers=GOOD).status_code == 200   # nem létező: no-op
    assert [i["uuid"] for i in disk(f)["kartyalist"]] == ["u1"]


@pytest.mark.parametrize("api,groups", KARTYA)
def test_kartya_unknown_group(client, env, api, groups):
    assert client.get(f"/api/{api}/Nincs").status_code == 404
    assert client.put(f"/api/{api}/Nincs/u1", json={}).status_code == 404
    assert client.delete(f"/api/{api}/Nincs/u1").status_code == 404


def test_kartya_missing_group_dir(client, env, app):
    import shutil
    shutil.rmtree(app.PATH_GROUPS["Windows"].parent)
    assert client.put("/api/paths/Windows/u1", json={"name": "x"}).status_code == 200


def test_kartya_reads_legacy_list_format(client, env, app):
    """A régi, sima listás fájlformátumot is olvassa; mentéskor {kartyalist:[...]} lesz belőle."""
    f = app.PATH_GROUPS["Mac"]
    f.write_text(json.dumps([{"uuid": "r1", "name": "Régi"}]), encoding="utf-8")
    assert client.get("/api/paths/Mac").get_json()[0]["name"] == "Régi"
    client.put("/api/paths/Mac/r2", json={"name": "Új"})
    assert [i["uuid"] for i in disk(f)["kartyalist"]] == ["r1", "r2"]


def test_programok_image_upload_and_delete(client, env, app):
    f = app.PROGRAM_GROUPS["Mac"]
    client.put("/api/programok/Mac/p1", json={"name": "Prog"})
    r = client.post("/api/programok/Mac/p1/image", data={"image": (io.BytesIO(PNG), "ikon.PNG")},
                    content_type="multipart/form-data")
    assert r.status_code == 200 and r.get_json()["image"] == "TelepitettProgramok/Mac/images/p1.png"
    img = env["data"] / "TelepitettProgramok/Mac/images/p1.png"
    assert img.read_bytes() == PNG and disk(f)["kartyalist"][0]["image"].endswith("p1.png")
    assert client.delete("/api/programok/Mac/p1/image").get_json()["image"] == ""
    assert not img.exists() and disk(f)["kartyalist"][0]["image"] == ""


def test_programok_image_validation(client, env):
    client.put("/api/programok/Mac/p1", json={"name": "Prog"})
    up = lambda name: client.post("/api/programok/Mac/p1/image", data={"image": (io.BytesIO(PNG), name)},
                                  content_type="multipart/form-data")
    assert up("x.html").status_code == 400
    assert client.post("/api/programok/Mac/p1/image", data={}, content_type="multipart/form-data").status_code == 400
    assert client.post("/api/programok/Mac/nincs/image", data={"image": (io.BytesIO(PNG), "a.png")},
                       content_type="multipart/form-data").status_code == 404


def test_programok_delete_removes_image(client, env, app):
    client.put("/api/programok/Mac/p1", json={"name": "Prog"})
    client.post("/api/programok/Mac/p1/image", data={"image": (io.BytesIO(PNG), "a.png")},
                content_type="multipart/form-data")
    img = env["data"] / "TelepitettProgramok/Mac/images/p1.png"
    assert img.exists()
    client.delete("/api/programok/Mac/p1")
    assert not img.exists() and disk(app.PROGRAM_GROUPS["Mac"])["kartyalist"] == []


# ── RustDesk ─────────────────────────────────────────────────────────────
DEV = {"name": "Iroda-PC", "rustdesk_id": "123 456 789", "device_type": "Windows", "location": "Munka",
       "ip_address": "192.168.1.50", "mac_address": "AA:BB:CC:DD:EE:FF", "notes": "ű", "is_active": True}


def test_rustdesk_crud_persists(client, env, app):
    r = client.post("/api/rustdesk/devices", json=DEV)
    assert r.status_code == 201
    dev = r.get_json()
    assert dev["name"] == "Iroda-PC" and dev["is_active"] in (True, 1)
    client.post("/api/rustdesk/devices", json={**DEV, "name": "Alfa"})
    assert [d["name"] for d in client.get("/api/rustdesk/devices").get_json()] == ["Alfa", "Iroda-PC"]  # név szerint
    r = client.put(f"/api/rustdesk/devices/{dev['id']}", json={**DEV, "notes": "módosítva", "is_active": False})
    assert r.get_json()["notes"] == "módosítva" and r.get_json()["is_active"] in (False, 0)
    import sqlite3                                                       # lemezről, új kapcsolattal
    with sqlite3.connect(env["db"] / "rustdesk.db") as conn:
        assert conn.execute("SELECT notes, is_active FROM rustdesk_devices WHERE id=?", (dev["id"],)).fetchone() == ("módosítva", 0)
    assert client.delete(f"/api/rustdesk/devices/{dev['id']}").get_json() == {"ok": True}
    assert [d["name"] for d in client.get("/api/rustdesk/devices").get_json()] == ["Alfa"]
    assert client.put("/api/rustdesk/devices/9999", json=DEV).status_code == 404


def test_rustdesk_ping_and_wol(client, env, app, monkeypatch):
    calls = []

    class Done:
        returncode = 0
    monkeypatch.setattr(app.subprocess, "run", lambda cmd, **k: calls.append(cmd) or Done())
    dev = client.post("/api/rustdesk/devices", json=DEV).get_json()
    assert client.post(f"/api/rustdesk/devices/{dev['id']}/ping").get_json() == {"ok": True, "ip": "192.168.1.50"}
    assert calls == [["ping", "-c", "1", "-W", "1", "192.168.1.50"]]
    no_ip = client.post("/api/rustdesk/devices", json={**DEV, "ip_address": "", "mac_address": ""}).get_json()
    assert client.post(f"/api/rustdesk/devices/{no_ip['id']}/ping").status_code == 400
    assert client.post(f"/api/rustdesk/devices/{no_ip['id']}/wol").status_code == 400

    sent = []
    import types
    import sys
    monkeypatch.setitem(sys.modules, "wakeonlan", types.SimpleNamespace(send_magic_packet=lambda m: sent.append(m)))
    assert client.post(f"/api/rustdesk/devices/{dev['id']}/wol").get_json() == {"ok": True, "mac": "AA:BB:CC:DD:EE:FF"}
    assert sent == ["AA:BB:CC:DD:EE:FF"]


def test_rustdesk_ping_rejects_option_like_ip(client, env, app, monkeypatch):
    calls = []
    monkeypatch.setattr(app.subprocess, "run", lambda cmd, **k: calls.append(cmd) or type("R", (), {"returncode": 1})())
    for bad in ("-f", "1.2.3.4 -f", "a;b", "--help"):
        dev = client.post("/api/rustdesk/devices", json={**DEV, "ip_address": bad}).get_json()
        assert client.post(f"/api/rustdesk/devices/{dev['id']}/ping").status_code == 400, bad
    assert calls == []
    for ok in ("192.168.1.50", "fe80::1", "nas.local", "iroda-pc"):
        dev = client.post("/api/rustdesk/devices", json={**DEV, "ip_address": ok}).get_json()
        assert client.post(f"/api/rustdesk/devices/{dev['id']}/ping").status_code == 200, ok
