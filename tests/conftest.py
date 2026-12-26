"""Közös pytest fixture-ök a backend tesztekhez."""
import io
import json
import sys
import urllib.error
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "backend"))
import app as backend_app  # noqa: E402


@pytest.fixture
def app():
    return backend_app


@pytest.fixture
def client():
    backend_app.app.config["TESTING"] = True
    return backend_app.app.test_client()


@pytest.fixture
def jsondir(tmp_path, monkeypatch):
    monkeypatch.setattr(backend_app, "JSONDATA_DIR", tmp_path)
    return tmp_path


class FakeGithub:
    """A urllib.request.urlopen helyettesítője: beállítható JSON válasz vagy kivétel."""

    def __init__(self):
        self.payload = []
        self.error = None
        self.calls = []

    def __call__(self, req, timeout=None):
        self.calls.append(req.full_url)
        if self.error is not None:
            raise self.error
        return io.BytesIO(json.dumps(self.payload).encode())

    def http_error(self, status):
        self.error = urllib.error.HTTPError("u", status, "err", {}, None)

    def url_error(self):
        self.error = urllib.error.URLError("down")


@pytest.fixture
def fake_github(monkeypatch):
    fake = FakeGithub()
    monkeypatch.setenv("GITHUB_TOKEN", "test")
    monkeypatch.setattr(backend_app.urllib.request, "urlopen", fake)
    return fake
