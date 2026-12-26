"""/api/utvonal-naplo: TXT-napló → JSON munkapéldány, szerkesztés, visszaírás, szinkronjelzés."""
# simitas: off  (egyetlen kis fájl a tmp-ben)
import json

import pytest

TXT = """## 2026-09-04 18:58
/Users/x/Zed/parancsok
Ez a parancs utvonal

## 2026-09-04 19:02
/Volumes/kozos/projektek/Mintapad
Itt van a Mintapad.App forrása

## 2026-09-07 18:27
/Users/x/Zed/parancsok
 Alvas.sh az amivel alvas kér.

## 2026-10-11 15:47
/Volumes/kozos/projektek/ProbaMappa 2
"""

UJ_BLOKK = "\n## 2026-11-25 08:00\n/Users/x/uj\nUj bejegyzes a scriptbol\n"


@pytest.fixture
def naplo(app, tmp_path, monkeypatch):
    txt = tmp_path / "utvonal-naplo.txt"
    txt.write_text(TXT, encoding="utf-8")
    js = tmp_path / "utvonal-naplo.json"
    monkeypatch.setattr(app, "UTVONAL_NAPLO_TXT", txt)
    monkeypatch.setattr(app, "UTVONAL_NAPLO_JSON", js)
    return txt, js


def _items(client):
    return client.get("/api/utvonal-naplo").get_json()["items"]


def _by_date(items, date):
    return next(i for i in items if i["date"] == date)


# ── Feldolgozás ──────────────────────────────────────────────────────────
def test_parse_one_item_per_entry_no_merge(app):
    items = app.parse_utvonal_naplo(TXT)
    assert items == [  # minden bejegyzés külön, a legutóbbi elöl
        {"date": "2026-10-11 15:47", "path": "/Volumes/kozos/projektek/ProbaMappa 2",
         "cd": r'cd /Volumes/kozos/projektek/ProbaMappa\ 2', "note": ""},
        {"date": "2026-09-07 18:27", "path": "/Users/x/Zed/parancsok",
         "cd": 'cd /Users/x/Zed/parancsok', "note": "Alvas.sh az amivel alvas kér."},
        {"date": "2026-09-04 19:02", "path": "/Volumes/kozos/projektek/Mintapad",
         "cd": 'cd /Volumes/kozos/projektek/Mintapad', "note": "Itt van a Mintapad.App forrása"},
        {"date": "2026-09-04 18:58", "path": "/Users/x/Zed/parancsok",
         "cd": 'cd /Users/x/Zed/parancsok', "note": "Ez a parancs utvonal"},
    ]


def test_parse_keeps_multiline_note(app):
    items = app.parse_utvonal_naplo("## 2026-01-01 10:00\n/a\nelso sor\n masodik sor\n")
    assert items[0]["note"] == "elso sor\nmasodik sor"


# ── Munkapéldány és szerkesztés ──────────────────────────────────────────
def test_get_writes_json_and_survives_reread(client, naplo):
    _, js = naplo
    r = client.get("/api/utvonal-naplo")
    assert r.status_code == 200
    body = r.get_json()
    assert body["count"] == 4 and len(body["items"]) == 4
    assert body["sync_pending"] is False
    assert all(i["id"] and i["dirty"] is False for i in body["items"])
    assert json.loads(js.read_text(encoding="utf-8")) == body  # lemezről újraolvasva azonos


def test_get_404_when_txt_missing(client, app, tmp_path, monkeypatch):
    monkeypatch.setattr(app, "UTVONAL_NAPLO_TXT", tmp_path / "nincs.txt")
    monkeypatch.setattr(app, "UTVONAL_NAPLO_JSON", tmp_path / "x.json")
    assert client.get("/api/utvonal-naplo").status_code == 404


def test_get_keeps_edits_and_imports_new(client, naplo):
    txt, _ = naplo
    it = _by_date(_items(client), "2026-09-04 18:58")
    r = client.put(f"/api/utvonal-naplo/{it['id']}", json={"note": "Bővebb\nleírás"})
    assert r.status_code == 200 and r.get_json()["item"]["dirty"] is True
    with open(txt, "a", encoding="utf-8") as f:
        f.write(UJ_BLOKK)
    items = _items(client)  # „frissítés”
    assert len(items) == 5
    edited = _by_date(items, "2026-09-04 18:58")
    assert edited["note"] == "Bővebb\nleírás" and edited["dirty"] is True
    assert _by_date(items, "2026-11-25 08:00")["note"] == "Uj bejegyzes a scriptbol"


def test_put_path_no_reimport(client, naplo):
    it = _by_date(_items(client), "2026-09-04 19:02")
    r = client.put(f"/api/utvonal-naplo/{it['id']}", json={"path": "/Volumes/kozos/projektek/Minta pad"})
    assert r.status_code == 200
    items = _items(client)
    assert len(items) == 4  # az eredeti útvonal nem jön vissza új kártyaként
    assert _by_date(items, "2026-09-04 19:02")["cd"] == r"cd /Volumes/kozos/projektek/Minta\ pad"


def test_put_404_and_400(client, naplo):
    it = _items(client)[0]
    assert client.put("/api/utvonal-naplo/nincs", json={"note": "x"}).status_code == 404
    assert client.put(f"/api/utvonal-naplo/{it['id']}", json={"path": "  "}).status_code == 400


def test_old_json_rebuilt(client, naplo):
    _, js = naplo
    js.write_text(json.dumps({"items": [{"date": "2026-09-04 18:58", "path": "/x", "cd": "cd /x", "note": ""}]}),
                  encoding="utf-8")
    r = client.get("/api/utvonal-naplo")
    assert r.status_code == 200
    items = r.get_json()["items"]
    assert len(items) == 4 and all(i.get("id") for i in items)


# ── Visszaírás és szinkronjelzés ─────────────────────────────────────────
def test_format_roundtrip(app):
    items = app.parse_utvonal_naplo(TXT + "\n## 2026-11-01 09:00\n/b\nsor1\nsor2\n")
    text = app.format_utvonal_naplo(items)
    assert text.index("2026-09-04 18:58") < text.index("2026-11-01 09:00")  # időrendben
    assert app.parse_utvonal_naplo(text) == items


def test_writeback_writes_txt_backup_and_flag(client, naplo):
    txt, _ = naplo
    eredeti = txt.read_text(encoding="utf-8")
    it = _by_date(_items(client), "2026-09-04 18:58")
    client.put(f"/api/utvonal-naplo/{it['id']}", json={"note": "Bővebb\nleírás", "path": "/Users/x/Zed/uj hely"})
    r = client.post("/api/utvonal-naplo/writeback")
    assert r.status_code == 200
    body = r.get_json()
    assert body["status"] == "ok" and body["count"] == 4
    bak = txt.parent / body["backup"]
    assert bak.name.startswith("utvonal-naplo.txt.bak-") and bak.read_text(encoding="utf-8") == eredeti
    assert "## 2026-09-04 18:58\n/Users/x/Zed/uj hely\nBővebb\nleírás\n" in txt.read_text(encoding="utf-8")
    state = client.get("/api/utvonal-naplo").get_json()
    assert state["count"] == 4  # a régi útvonal nem jön vissza
    assert state["sync_pending"] is True and state["written_at"]
    assert all(i["dirty"] is False and i["orig_key"] == f'{i["date"]}|{i["path"]}' for i in state["items"])


def test_writeback_keeps_script_appended_entry(client, naplo):
    txt, _ = naplo
    _items(client)
    with open(txt, "a", encoding="utf-8") as f:
        f.write(UJ_BLOKK)
    assert client.post("/api/utvonal-naplo/writeback").get_json()["count"] == 5
    assert "## 2026-11-25 08:00\n/Users/x/uj\nUj bejegyzes a scriptbol\n" in txt.read_text(encoding="utf-8")


def test_sync_done_clears_flag(client, naplo):
    client.post("/api/utvonal-naplo/writeback")
    r = client.post("/api/utvonal-naplo/sync-done")
    assert r.status_code == 200 and r.get_json() == {"sync_pending": False}
    assert client.get("/api/utvonal-naplo").get_json()["sync_pending"] is False


# ── Záró review javításai ────────────────────────────────────────────────
DUP = "## 2026-01-01 10:00\n/a\nelso\n\n## 2026-01-01 10:00\n/a\nmasodik\n"


def test_duplicate_key_entries_kept_and_written_back(client, naplo):
    txt, _ = naplo
    txt.write_text(DUP, encoding="utf-8")
    assert client.get("/api/utvonal-naplo").get_json()["count"] == 2
    client.post("/api/utvonal-naplo/writeback")
    t = txt.read_text(encoding="utf-8")
    assert "elso" in t and "masodik" in t
    assert client.get("/api/utvonal-naplo").get_json()["count"] == 2  # visszaírás után sem duplázódik


def test_writeback_includes_entry_appended_during_writeback(client, app, naplo, monkeypatch):
    txt, _ = naplo
    _items(client)
    eredeti_load = app._utv_load
    hivas = {"n": 0}

    def load_majd_script_ir(*a, **kw):  # a beolvasás UTÁN fűz hozzá a „script”
        st = eredeti_load(*a, **kw)
        hivas["n"] += 1
        if hivas["n"] == 1:
            with open(txt, "a", encoding="utf-8") as f:
                f.write(UJ_BLOKK)
        return st
    monkeypatch.setattr(app, "_utv_load", load_majd_script_ir)
    client.post("/api/utvonal-naplo/writeback")
    assert "Uj bejegyzes a scriptbol" in txt.read_text(encoding="utf-8")


def test_direct_txt_edit_wins_for_unedited_items(client, naplo):
    txt, _ = naplo
    _items(client)
    txt.write_text(TXT.replace("Ez a parancs utvonal", "Kezzel javitva a TXT-ben")
                      .replace("/Volumes/kozos/projektek/Mintapad", "/Volumes/kozos/projektek/Mintapad2"),
                   encoding="utf-8")
    items = _items(client)
    assert len(items) == 4  # az átírt útvonal nem duplázódik
    assert _by_date(items, "2026-09-04 18:58")["note"] == "Kezzel javitva a TXT-ben"
    assert _by_date(items, "2026-09-04 19:02")["path"] == "/Volumes/kozos/projektek/Mintapad2"


def test_direct_txt_edit_does_not_override_card_edit(client, naplo):
    txt, _ = naplo
    it = _by_date(_items(client), "2026-09-04 18:58")
    client.put(f"/api/utvonal-naplo/{it['id']}", json={"note": "Kartyan szerkesztve"})
    txt.write_text(TXT.replace("Ez a parancs utvonal", "TXT-ben is"), encoding="utf-8")
    assert _by_date(_items(client), "2026-09-04 18:58")["note"] == "Kartyan szerkesztve"


def test_put_rejects_header_like_path(client, naplo):
    it = _items(client)[0]
    for bad in ["## x", "#x", "/a\r/b"]:
        assert client.put(f"/api/utvonal-naplo/{it['id']}", json={"path": bad}).status_code == 400
