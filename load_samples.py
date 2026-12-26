#!/usr/bin/env python3
"""Mintaadatok betöltése a data/ és a db/ mappába. Meglévő fájlt és gépet nem ír felül.

Futtatás a projekt mappájából: python3 load_samples.py
"""
import json
import shutil
import sqlite3
from pathlib import Path

ROOT = Path(__file__).resolve().parent
SAMPLES = ROOT / "sample-data"



def copy_missing(src: Path, dst: Path) -> int:
    n = 0
    for f in sorted(p for p in src.rglob("*") if p.is_file() and not p.name.startswith(".")):
        target = dst / f.relative_to(src)
        if target.exists():
            continue
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(f, target)
        n += 1
    return n


def load_devices(db: Path) -> int:
    """Mintagépek a RustDesk-táblába, ha az még üres."""
    db.parent.mkdir(exist_ok=True)
    devices = json.loads((SAMPLES / "rustdesk_devices.json").read_text(encoding="utf-8"))
    conn = sqlite3.connect(db)
    with conn:
        conn.execute("""CREATE TABLE IF NOT EXISTS rustdesk_devices (
            id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, rustdesk_id TEXT,
            device_type TEXT DEFAULT 'Egyéb', location TEXT DEFAULT 'Egyéb', ip_address TEXT,
            mac_address TEXT, notes TEXT, is_active INTEGER DEFAULT 1, created_at TEXT, updated_at TEXT)""")
        n = 0
        if not conn.execute("SELECT 1 FROM rustdesk_devices LIMIT 1").fetchone():
            for d in devices:
                conn.execute("INSERT INTO rustdesk_devices (name, rustdesk_id, device_type, location, ip_address,"
                             " mac_address, notes, created_at, updated_at) VALUES (:name, :rustdesk_id, :device_type,"
                             " :location, :ip_address, :mac_address, :notes, datetime('now'), datetime('now'))", d)
                n += 1
    conn.close()
    return n


if __name__ == "__main__":
    print(f"data/: {copy_missing(SAMPLES / 'data', ROOT / 'data')} új fájl")
    print(f"db/: {copy_missing(SAMPLES / 'db', ROOT / 'db')} új fájl, {load_devices(ROOT / 'db' / 'rustdesk.db')} mintagép")
