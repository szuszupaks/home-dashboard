"""1. fázis biztonság: fájlolvasás/böngészés szűkítése, CORS, Origin-védelem az író kérésekre, képkiszolgálás."""
import os

import pytest

GOOD = "http://localhost:8084"


@pytest.fixture
def roots(app, tmp_path, monkeypatch):
    data = tmp_path / "data"
    nas = tmp_path / "nas"
    (data / "Adatok" / "txt").mkdir(parents=True)
    (data / "Adatok" / "txt" / "a.txt").write_text("hello", encoding="utf-8")
    (nas / "docker" / "proj").mkdir(parents=True)
    (nas / "docker" / "proj" / "script.sh").write_text("echo hi", encoding="utf-8")
    (nas / "docker" / "proj" / ".env").write_text("TITOK=1", encoding="utf-8")
    secret = tmp_path / "titok.txt"
    secret.write_text("titkos", encoding="utf-8")
    os.symlink(secret, data / "link.txt")
    monkeypatch.setattr(app, "DATA_DIR", data)
    monkeypatch.setattr(app, "NAS_DIR", nas)
    return {"data": data, "nas": nas, "secret": secret}


# ── /api/readfile ─────────────────────────────────────────────────────────
def test_readfile_inside_roots(client, roots):
    for p, want in ((roots["data"] / "Adatok/txt/a.txt", "hello"), (roots["nas"] / "docker/proj/script.sh", "echo hi")):
        r = client.get("/api/readfile", query_string={"path": str(p)})
        assert r.status_code == 200 and r.get_json()["content"] == want


@pytest.mark.parametrize("rel", ["/etc/hostname", "/proc/self/environ", "{secret}", "{data}/../titok.txt",
                                 "{data}/link.txt", "{nas}/docker/proj/.env"])
def test_readfile_outside_roots_forbidden(client, roots, rel):
    path = rel.format(secret=roots["secret"], data=roots["data"], nas=roots["nas"])
    r = client.get("/api/readfile", query_string={"path": path})
    assert r.status_code == 403
    assert "titkos" not in r.get_data(as_text=True) and "TITOK" not in r.get_data(as_text=True)


# ── /api/browse ───────────────────────────────────────────────────────────
def test_browse_inside_root(client, roots):
    d = client.get("/api/browse", query_string={"path": str(roots["nas"] / "docker/proj")}).get_json()
    assert d["files"] == ["script.sh"]          # rejtett fájl nem látszik
    assert d["parent"] == str(roots["nas"] / "docker")


@pytest.mark.parametrize("path", ["/", "/etc", "/proc", "/nincs/ilyen", "{secret}/.."])
def test_browse_outside_roots_shows_only_roots(client, roots, path):
    d = client.get("/api/browse", query_string={"path": path.format(secret=roots["secret"])}).get_json()
    assert d["path"] == "/" and d["parent"] is None and d["files"] == []
    assert sorted("/" + x for x in d["dirs"]) == sorted([str(roots["data"]), str(roots["nas"])])


def test_browse_root_parent_is_virtual_root(client, roots):
    d = client.get("/api/browse", query_string={"path": str(roots["data"])}).get_json()
    assert d["parent"] == "/"


# ── CORS ──────────────────────────────────────────────────────────────────
def test_cors_foreign_origin_not_allowed(client):
    r = client.get("/api/menu", headers={"Origin": "https://evil.example"})
    assert "Access-Control-Allow-Origin" not in r.headers


@pytest.mark.parametrize("origin", [GOOD, "http://localhost:8084"])
def test_cors_own_origin_allowed(client, origin):
    r = client.get("/api/menu", headers={"Origin": origin})
    assert r.headers.get("Access-Control-Allow-Origin") == origin


# ── Origin-védelem az író kérésekre ───────────────────────────────────────
@pytest.fixture
def scripts_tmp(app, tmp_path, monkeypatch):
    f = tmp_path / "kartyalistMac.json"
    monkeypatch.setitem(app.SCRIPT_GROUPS, "Mac-Script", f)
    return f


@pytest.mark.parametrize("origin", ["https://evil.example", "null", GOOD + ".evil", "http://localhost:5000"])
@pytest.mark.parametrize("method", ["put", "delete", "post"])
def test_write_foreign_origin_forbidden(client, scripts_tmp, origin, method):
    r = getattr(client, method)("/api/scripts/Mac-Script/1", json={"name": "x"}, headers={"Origin": origin})
    assert r.status_code == 403 and r.get_json()["error"] == "forbidden_origin"
    assert not scripts_tmp.exists()


@pytest.mark.parametrize("headers", [{}, {"Origin": GOOD}])
def test_write_own_origin_or_no_origin_allowed(client, scripts_tmp, headers):
    r = client.put("/api/scripts/Mac-Script/1", json={"name": "x"}, headers=headers)
    assert r.status_code == 200 and scripts_tmp.exists()


def test_get_not_blocked_by_origin(client):
    assert client.get("/api/menu", headers={"Origin": "https://evil.example"}).status_code == 200


# ── /api/image: csak kép ──────────────────────────────────────────────────
def test_image_serves_only_images(client, roots):
    (roots["data"] / "x.html").write_text("<script>alert(1)</script>", encoding="utf-8")
    (roots["data"] / "x.png").write_bytes(b"\x89PNG\r\n")
    assert client.get("/api/image/x.html").status_code == 404
    r = client.get("/api/image/x.png")
    assert r.status_code == 200 and r.mimetype == "image/png"
    assert r.headers.get("X-Content-Type-Options") == "nosniff"
