"""Ordnung in der Ablage (04.12.2026): Stornierte Belege kommen nach Storniert/<Jahr>, damit in Offen, Ausgaben und
Einnahmen nur gültige Belege liegen. Dateien, die schon als Beleg erfasst sind, werden nicht ein zweites Mal
angenommen; doppelt hochgeladene Dateien wandern aus dem Eingang nach _System/Eingang_doppelt.
Nichts wird gelöscht: Der stornierte Beleg bleibt aufbewahrt, jede Verschiebung steht im Journal, die Prüfsumme bleibt gleich."""
import hashlib
import shutil
from pathlib import Path


def _sha(pfad):
    h = hashlib.sha256()
    with open(pfad, "rb") as f:
        for teil in iter(lambda: f.read(1 << 20), b""):
            h.update(teil)
    return h.hexdigest()


def _frei(ziel):
    i = 2
    while ziel.exists():
        ziel, i = ziel.with_name(f"{ziel.stem.rsplit('__', 1)[0]}__{i}{ziel.suffix}"), i + 1
    return ziel


def nach_storniert(A, b):
    """Verschiebt die Datei eines stornierten Belegs nach Storniert/<Jahr>/. Gibt den neuen Pfad zurück oder ""."""
    quelle = A.w / b["datei"]
    if not quelle.is_file() or b["datei"].startswith("Storniert"):
        return ""
    ziel = _frei(A.w / "Storniert" / b["rechnungsdatum"][:4] / quelle.name)
    ziel.parent.mkdir(parents=True, exist_ok=True)
    shutil.move(str(quelle), str(ziel))
    return str(ziel.relative_to(A.w))


def schon_da(A, inhalt):
    """Fehler, wenn genau diese Datei schon als gültiger Beleg erfasst ist oder schon im Eingang liegt."""
    pruef = hashlib.sha256(inhalt).hexdigest()
    for b in A.belege():
        if b["sha256"] == pruef and not b["storniert"]:
            raise ValueError(f"Diese Datei ist schon erfasst als {b['nr']}")
    for name in A.eingang():
        if _sha(A.w / "Eingang" / name) == pruef:
            raise ValueError(f"Diese Datei liegt schon im Eingang ({name})")


def aufraeumen(A):
    """Beim Start: alte stornierte Belege nach Storniert, doppelte Eingangsdateien nach _System/Eingang_doppelt."""
    alle = A.belege()
    for b in alle:
        if b["storniert"]:
            neu = nach_storniert(A, b)
            if neu:
                A._anhaengen("verschoben", {"nr": b["nr"], "datei": neu, "grund": "storniert"})
    erfasst = {b["sha256"] for b in alle if not b["storniert"]}
    for name in A.eingang():
        p = A.w / "Eingang" / name
        if _sha(p) in erfasst:
            ziel = _frei(A.w / "_System" / "Eingang_doppelt" / name)
            ziel.parent.mkdir(parents=True, exist_ok=True)
            shutil.move(str(p), str(ziel))
