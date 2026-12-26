#!/bin/bash
# Használat:
#   utvonal.sh "Megjegyzés"   – naplózza az aktuális könyvtárat, és a megjegyzést
#                               a mappához is csatolja (Finder-megjegyzés + címke)
#   utvonal.sh -l             – kiírja az aktuális könyvtár eddigi megjegyzéseit
# Az indítás helyét naplózza, nem a script saját könyvtárát.
set -eu



# Fix kimeneti fájl; szükség esetén ezt a sort módosítsd.
OUT="${UTVONAL_OUT:-$HOME/Documents/utvonal-naplo.txt}"

# Második kimenet: a dashboard naplófájlja (ezt mutatja az Útvonal-napló oldal).
# Ha a dashboard másik gépen fut, add meg a csatolt mappáját az UTVONAL_OUT2 változóban;
# ha az üres, csak az első fájlba ír.
OUT2="${UTVONAL_OUT2-$(cd "$(dirname "$0")/.." && pwd -P)/data/Adatok/txt/utvonal-naplo.txt}"

# A mappára tett Finder-címke neve.
CIMKE="naplózott"

UTVONAL=$(pwd -P)

finder_megjegyzes_olvas() {
    osascript - "$UTVONAL" <<'EOF' 2>/dev/null || true
on run argv
    tell application "Finder" to return comment of (POSIX file (item 1 of argv) as alias)
end run
EOF
}

# A meglévő Finder-megjegyzés végére fűzi az új sort.
finder_megjegyzes_ir() {
    osascript - "$UTVONAL" "$1" <<'EOF' >/dev/null
on run argv
    set p to item 1 of argv
    set uj to item 2 of argv
    tell application "Finder"
        set f to (POSIX file p as alias)
        set regi to comment of f
        if regi is "" then
            set comment of f to uj
        else
            set comment of f to regi & linefeed & uj
        end if
    end tell
end run
EOF
}

# A címkét a meglévő címkék mellé teszi (nem írja felül őket).
cimke_hozzaad() {
    /usr/bin/python3 - "$UTVONAL" "$CIMKE" <<'EOF'
import sys, plistlib, subprocess
p, cimke = sys.argv[1], sys.argv[2]
attr = "com.apple.metadata:_kMDItemUserTags"
r = subprocess.run(["xattr", "-px", attr, p], capture_output=True, text=True)
hexa = r.stdout.replace(" ", "").replace("\n", "")
tags = plistlib.loads(bytes.fromhex(hexa)) if r.returncode == 0 and hexa else []
if not any(t.split("\n")[0] == cimke for t in tags):
    tags.append(cimke)
    data = plistlib.dumps(tags, fmt=plistlib.FMT_BINARY)
    subprocess.run(["xattr", "-wx", attr, data.hex(), p], check=True)
EOF
}

# A mappa címkéi közvetlenül a metaadatból (Spotlight-indextől függetlenül).
cimkek_olvas() {
    /usr/bin/python3 - "$UTVONAL" <<'EOF'
import sys, plistlib, subprocess
r = subprocess.run(["xattr", "-px", "com.apple.metadata:_kMDItemUserTags", sys.argv[1]], capture_output=True, text=True)
hexa = r.stdout.replace(" ", "").replace("\n", "")
tags = plistlib.loads(bytes.fromhex(hexa)) if r.returncode == 0 and hexa else []
print(", ".join(t.split("\n")[0] for t in tags) or "-")
EOF
}

if [ "${1:-}" = "-l" ]; then
    printf '== %s\n' "$UTVONAL"
    printf -- '-- Napló (%s):\n' "$OUT"
    if [ -f "$OUT" ]; then
        awk -v u="$UTVONAL" '
            /^## / { d=$0; getline p; getline m; if (p==u) print substr(d,4) "  " m }
        ' "$OUT"
    fi
    printf -- '-- Finder-megjegyzés:\n%s\n' "$(finder_megjegyzes_olvas | tr '\r' '\n')"
    printf -- '-- Címkék: %s\n' "$(cimkek_olvas)"
    exit 0
fi

if [ "$#" -ne 1 ] || [ -z "$1" ]; then
    printf 'Használat: "%s" "Megjegyzés"   vagy   "%s" -l\n' "$0" "$0" >&2
    exit 1
fi

DATUM=$(date '+%Y-%m-%d %H:%M')
MEGJEGYZES=$1

naplozas() {
    local CEL="$1"
    mkdir -p "$(dirname "$CEL")" || return 1
    printf '## %s\n%s\n%s\n\n' "$DATUM" "$UTVONAL" "$MEGJEGYZES" >> "$CEL" || return 1
    printf 'Bejegyzés hozzáfűzve: %s\n' "$CEL"
}

naplozas "$OUT"
if [ -n "$OUT2" ] && [ "$OUT2" != "$OUT" ]; then
    if ! naplozas "$OUT2"; then
        printf 'HIBA: az első fájlba sikerült írni, a másodikba nem: %s\n' "$OUT2" >&2
        exit 1
    fi
fi

# A mappához csatolás hibája nem rontja el a naplózást, csak figyelmeztet.
if finder_megjegyzes_ir "$DATUM $MEGJEGYZES"; then
    printf 'Finder-megjegyzés hozzáfűzve: %s\n' "$UTVONAL"
else
    printf 'FIGYELEM: a Finder-megjegyzés nem sikerült (Rendszerbeállítások › Adatvédelem › Automatizálás: engedélyezd a Terminálnak a Findert).\n' >&2
fi
if cimke_hozzaad; then
    printf 'Címke a mappán: %s\n' "$CIMKE"
else
    printf 'FIGYELEM: a címke nem került fel a mappára.\n' >&2
fi
