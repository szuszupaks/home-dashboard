"""GitHub-kiadásfigyelő: repó-felismerés, kiinduló kiadás, /api/github/releases."""
import pytest


@pytest.mark.parametrize("url,expected", [
    ("https://github.com/steipete/CodexBar", "steipete/codexbar"),
    ("https://github.com/a/b.git", "a/b"),
    ("https://github.com/a/b/blob/main/x.md?ref=y", "a/b"),
    ("https://gist.github.com/u/123", None),
    ("https://github.com/topics/swift", None),
    ("https://github.com/orgs/x/repositories", None),
    ("https://github.com/onlyowner", None),
    ("https://example.com/a/b", None),
])
def test_parse_github_repo(app, url, expected):
    assert app._parse_github_repo(url) == expected


RAW = [  # published_at csökkenő
    {"tag_name": "v3", "published_at": "2026-10-01T00:00:00Z", "html_url": "u3", "draft": False, "prerelease": False},
    {"tag_name": "v3-rc", "published_at": "2026-09-01T00:00:00Z", "html_url": "urc", "draft": False, "prerelease": True},
    {"tag_name": "v2", "published_at": "2025-01-10T12:00:00Z", "html_url": "u2", "draft": False, "prerelease": False},
    {"tag_name": "v1", "published_at": "2024-05-01T00:00:00Z", "html_url": "u1", "draft": False, "prerelease": False},
    {"tag_name": "vdraft", "published_at": None, "html_url": "ud", "draft": True, "prerelease": False},
]


def test_normalize_skips_prerelease_and_draft(app):
    assert [r["tag"] for r in app._normalize_releases(RAW)] == ["v3", "v2", "v1"]


def test_pick_installed_same_day_counts(app):
    assert app._pick_installed(app._normalize_releases(RAW), "2025-01-10")["tag"] == "v2"


def test_pick_installed_two_dates_differ(app):
    rel = app._normalize_releases(RAW)
    assert app._pick_installed(rel, "2024-10-09")["tag"] == "v1"
    assert app._pick_installed(rel, "2026-11-04")["tag"] == "v3"


def test_pick_installed_before_first_release(app):
    assert app._pick_installed(app._normalize_releases(RAW), "2023-01-01") == {"tag": "", "date": ""}


def test_pick_installed_full_page_falls_back_to_oldest(app):
    rel = [{"tag": f"v{i}", "date": f"2026-01-{i:02d}T00:00:00Z", "url": ""} for i in range(28, 0, -1)]
    rel = (rel * 4)[:100]
    assert app._pick_installed(rel, "2020-01-01")["tag"] == rel[-1]["tag"]


def test_endpoint_ok(client, fake_github):
    fake_github.payload = RAW
    j = client.get("/api/github/releases?repo=a/b&since=2024-10-09").get_json()
    assert j["latest"] == {"tag": "v3", "date": "2026-10-01T00:00:00Z", "url": "u3"}
    assert j["installed"]["tag"] == "v1"
    assert len(j["releases"]) == 3
    assert fake_github.calls == ["https://api.github.com/repos/a/b/releases?per_page=100"]


def test_endpoint_without_since(client, fake_github):
    fake_github.payload = RAW
    assert client.get("/api/github/releases?repo=a/b").get_json()["installed"] is None


def test_endpoint_only_prerelease(client, fake_github):
    fake_github.payload = [RAW[1]]
    j = client.get("/api/github/releases?repo=a/b").get_json()
    assert j["latest"] is None and j["releases"] == []


def test_endpoint_bad_repo(client, fake_github):
    assert client.get("/api/github/releases?repo=a/b/c").status_code == 400
    assert client.get("/api/github/releases").status_code == 400


def test_endpoint_no_token(client, monkeypatch):
    monkeypatch.delenv("GITHUB_TOKEN", raising=False)
    assert client.get("/api/github/releases?repo=a/b").status_code == 501


@pytest.mark.parametrize("gh_status,expected", [(404, 404), (403, 429), (429, 429), (500, 502)])
def test_endpoint_error_mapping(client, fake_github, gh_status, expected):
    fake_github.http_error(gh_status)
    assert client.get("/api/github/releases?repo=a/b").status_code == expected


def test_endpoint_network_error(client, fake_github):
    fake_github.url_error()
    assert client.get("/api/github/releases?repo=a/b").status_code == 502
