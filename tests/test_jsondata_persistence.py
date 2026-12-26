"""JSON könyvjelző-fájlok: új mezők megőrzése mentéskor és CSV export vegyes mezőkkel."""
import json

BASE_KEYS = ["id", "title", "url", "category", "categoryA", "categoryB", "showDate", "note"]
ITEMS = [
    {"id": 1, "title": "a", "url": "https://x", "category": "", "categoryA": "", "categoryB": "",
     "showDate": "", "note": ""},
    {"id": 2, "title": "b", "url": "https://github.com/a/b", "category": "", "categoryA": "", "categoryB": "",
     "showDate": "", "note": "", "installedDate": "2024-10-09", "installedRelease": "v1", "releaseStatus": "newer"},
]


def test_csv_export_mixed_keys(client, jsondir):
    (jsondir / "t.json").write_text(json.dumps(ITEMS))
    r = client.get("/api/jsondata/t.json/export/csv")
    assert r.status_code == 200
    header = r.data.decode("utf-8-sig").splitlines()[0].split(",")
    assert header[:8] == BASE_KEYS
    assert "installedRelease" in header and "releaseStatus" in header


def test_save_all_roundtrip_keeps_new_fields(client, jsondir):
    client.post("/api/jsondata/t.json", json=ITEMS)
    assert json.loads((jsondir / "t.json").read_text())[1]["installedRelease"] == "v1"
    assert client.get("/api/jsondata/t.json").get_json()["data"][1]["releaseStatus"] == "newer"


def test_put_item_keeps_sent_fields(client, jsondir):
    client.post("/api/jsondata/t.json", json=ITEMS)
    client.put("/api/jsondata/t.json/item/2", json={**ITEMS[1], "note": "x"})
    saved = json.loads((jsondir / "t.json").read_text())[1]
    assert saved["note"] == "x" and saved["installedDate"] == "2024-10-09"
