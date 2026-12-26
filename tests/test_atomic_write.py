"""2. fázis adatbiztonság: atomikus JSON-írás és írászár az egyidejű módosító kérésekre."""
import json
import threading
import time

import pytest


def test_atomic_write_json_roundtrip_utf8(app, tmp_path):
    f = tmp_path / "a.json"
    app._atomic_write_json(f, {"név": "Árvíztűrő tükörfúrógép"})
    assert json.loads(f.read_text(encoding="utf-8")) == {"név": "Árvíztűrő tükörfúrógép"}
    assert [p.name for p in tmp_path.iterdir()] == ["a.json"]  # nem marad ideiglenes fájl


def test_atomic_write_failure_keeps_original(app, tmp_path, monkeypatch):
    f = tmp_path / "a.json"
    f.write_text('{"régi": 1}', encoding="utf-8")

    def boom(*a, **k):
        raise OSError("lemez megtelt")
    monkeypatch.setattr(app.os, "replace", boom)
    with pytest.raises(OSError):
        app._atomic_write_json(f, {"új": 2})
    assert json.loads(f.read_text(encoding="utf-8")) == {"régi": 1}
    assert [p.name for p in tmp_path.iterdir()] == ["a.json"]


def test_atomic_write_unserializable_keeps_original(app, tmp_path):
    f = tmp_path / "a.json"
    f.write_text('{"régi": 1}', encoding="utf-8")
    with pytest.raises(TypeError):
        app._atomic_write_json(f, {"x": object()})
    assert json.loads(f.read_text(encoding="utf-8")) == {"régi": 1}


@pytest.mark.parametrize("writer", ["save_json", "_write_kartyalist", "_save_categories", "_save_jsondata"])
def test_writers_use_atomic_helper(app, tmp_path, monkeypatch, writer):
    """Minden JSON-író a közös atomikus segédfüggvényen megy át."""
    calls = []
    monkeypatch.setattr(app, "_atomic_write_text", lambda p, text: calls.append(p))
    monkeypatch.setattr(app, "CATEGORIES_FILE", tmp_path / "c.json")
    monkeypatch.setattr(app, "JSONDATA_DIR", tmp_path)
    arg = {"save_json": (tmp_path / "s.json", {}), "_write_kartyalist": (tmp_path / "k.json", []),
           "_save_categories": ({},), "_save_jsondata": ("x.json", [])}[writer]
    getattr(app, writer)(*arg)
    assert len(calls) == 1


def test_concurrent_writes_not_lost(app, tmp_path, monkeypatch):
    """20 párhuzamos kártya-mentés: mind megmarad (olvasás–módosítás–írás zár alatt)."""
    f = tmp_path / "kartyalistMac.json"
    monkeypatch.setitem(app.PROGRAM_GROUPS, "Mac", f)
    orig_read = app._read_kartyalist

    def slow_read(path):  # tágítja a versenyablakot: zár nélkül elveszne mentés
        items = orig_read(path)
        time.sleep(0.02)
        return items
    monkeypatch.setattr(app, "_read_kartyalist", slow_read)
    app.app.config["TESTING"] = True
    errors = []

    def put(i):
        r = app.app.test_client().put(f"/api/programok/Mac/u{i}", json={"name": f"p{i}"})
        if r.status_code != 200:
            errors.append(r.status_code)
    threads = [threading.Thread(target=put, args=(i,)) for i in range(20)]
    for t in threads:
        t.start()
    for t in threads:
        t.join()
    assert errors == []
    items = json.loads(f.read_text(encoding="utf-8"))["kartyalist"]
    assert sorted(i["uuid"] for i in items) == sorted(f"u{i}" for i in range(20))


def test_lock_released_after_forbidden_origin(client, tmp_path, monkeypatch, app):
    """A 403-as (idegen Origin) kérés után sem marad beragadt zár."""
    f = tmp_path / "kartyalistMac.json"
    monkeypatch.setitem(app.PROGRAM_GROUPS, "Mac", f)
    assert client.put("/api/programok/Mac/x", json={}, headers={"Origin": "https://evil.example"}).status_code == 403
    assert client.put("/api/programok/Mac/x", json={"name": "ok"}).status_code == 200


def test_lock_released_after_exception(app, tmp_path, monkeypatch):
    f = tmp_path / "kartyalistMac.json"
    monkeypatch.setitem(app.PROGRAM_GROUPS, "Mac", f)
    app.app.config["TESTING"] = False  # kivétel → 500 válasz, ne dobja tovább

    def boom(*a):
        raise RuntimeError("hiba")
    monkeypatch.setattr(app, "_write_kartyalist", boom)
    c = app.app.test_client()
    assert c.put("/api/programok/Mac/x", json={}).status_code == 500
    monkeypatch.undo()
    monkeypatch.setitem(app.PROGRAM_GROUPS, "Mac", f)
    assert c.put("/api/programok/Mac/y", json={"name": "ok"}).status_code == 200


def test_lock_timeout_returns_503(app, tmp_path, monkeypatch):
    monkeypatch.setitem(app.PROGRAM_GROUPS, "Mac", tmp_path / "k.json")

    class Busy:
        def acquire(self, timeout=None):
            return False
    monkeypatch.setattr(app, "_WRITE_LOCK", Busy())
    r = app.app.test_client().put("/api/programok/Mac/x", json={})
    assert r.status_code == 503
    assert not (tmp_path / "k.json").exists()
