"""Flurakio Buchhaltung, freie Fassung (MIT-Lizenz).

Lokale Seite, nur auf diesem Mac (127.0.0.1). Start: python3 server.py [--daten ORDNER] [--port 8195]
"""
import argparse
import json
import mimetypes
import os
import shutil
import subprocess
import threading
import urllib.parse
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

import datev
import kategorien
import export
import leser
import rechnungen
from ablage import ENDUNGEN, Ablage

HIER = Path(__file__).parent
WEB = HIER / "web"
A = None  # Ablage
R = None  # Rechnungen schreiben (seit 06.12.2026, aus der Kundenversion übernommen)
SPERRE = threading.Lock()  # Schreiben und Journal-Lesen nacheinander, Seiten parallel


def env_daten():
    datei = HIER.parent / ".env"
    if datei.exists():
        for z in datei.read_text("utf-8").splitlines():
            if z.startswith("BUCHHALTUNG_DATEN="):
                return z.split("=", 1)[1].strip().strip('"')
    return "~/Flurakio Buchhaltung"


def baum(pfad, rel=Path()):
    knoten = {"name": pfad.name, "pfad": str(rel), "ordner": [], "dateien": []}
    for p in sorted(pfad.iterdir(), key=lambda p: p.name):
        if p.name.startswith(".") or p.name == "_System":
            continue
        if p.is_dir():
            knoten["ordner"].append(baum(p, rel / p.name))
        elif p.suffix.lower() in ENDUNGEN or p.suffix.lower() in (".csv", ".md"):
            knoten["dateien"].append({"name": p.name, "pfad": str(rel / p.name), "groesse": p.stat().st_size})
    return knoten


class Handler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"  # Verbindung offen halten, Safari baut sonst ständig neue auf
    timeout = 30

    def log_message(self, *a):
        pass

    def _senden(self, code, inhalt, typ="application/json; charset=utf-8", extra=None):
        if isinstance(inhalt, (dict, list)):
            inhalt = json.dumps(inhalt, ensure_ascii=False).encode()
        self.send_response(code)
        self.send_header("Content-Type", typ)
        self.send_header("Content-Length", str(len(inhalt)))
        self.send_header("Cache-Control", "no-store, no-transform")   # E-Rechnungen bleiben Byte für Byte gleich
        for k, v in (extra or []):
            self.send_header(k, v)
        self.end_headers()
        self.wfile.write(inhalt)

    def _datei(self, basis, rel, herunterladen=False):
        p = (basis / urllib.parse.unquote(rel)).resolve()
        if basis.resolve() not in p.parents or not p.is_file() or "_System" in p.parts:
            return self._senden(404, {"fehler": "Nicht gefunden"})
        typ = mimetypes.guess_type(p.name)[0] or "application/octet-stream"
        if p.suffix.lower() in (".csv", ".md", ".xml"):
            typ = "application/xml" if herunterladen and p.suffix.lower() == ".xml" else "text/plain; charset=utf-8"
        self._senden(200, p.read_bytes(), typ, self._anhang(p.name) if herunterladen else None)

    @staticmethod
    def _anhang(name):
        """Herunterladen als Datei, Byte für Byte wie gespeichert (Dateiname auch mit Umlauten)."""
        return [("Content-Disposition", f"attachment; filename=\"{name.encode('ascii', 'replace').decode().replace('?', '_')}\"; filename*=UTF-8''{urllib.parse.quote(name)}")]

    def do_GET(self):
        url = urllib.parse.urlparse(self.path)
        q = dict(urllib.parse.parse_qsl(url.query))
        try:
            if url.path == "/":
                return self._datei(WEB, "index.html")
            if url.path.startswith("/web/"):
                return self._datei(WEB, url.path[5:])
            if url.path.startswith("/datei/"):
                return self._datei(A.w, url.path[7:], q.get("download") == "1")
            if url.path == "/api/lesen":  # dauert bei Scans einige Sekunden, braucht keine Sperre
                return self._senden(200, leser.lesen(A._eingang_datei(q["name"])))
            with SPERRE:
                return self._api_get(url, q)
        except (ValueError, KeyError) as e:
            self._senden(400, {"fehler": str(e)})

    def _api_get(self, url, q):
        try:
            if url.path == "/api/stand":
                return self._senden(200, {"belege": A.belege(), "anwendungen": A.einstellungen()["anwendungen"],
                                          "eingang": A.eingang(), "kategorien": kategorien.alle(A), "kategorien_eigen": kategorien.eigene(A), "daten": str(A.w)})
            if url.path == "/api/ordner":
                return self._senden(200, baum(A.w))
            if url.path == "/api/pruefen":
                return self._senden(200, {"fehler": A.pruefen() + R.pruefen()})
            if url.path == "/api/rechnungen":
                return self._senden(200, {"firma": R.firma(), "firma_fehlt": R.firma_fehlt(), "warnungen": R.warnungen(), "kunden": R.kunden(), "entwuerfe": list(R.entwuerfe().values()),
                                          "liste": R.liste(), "formate": rechnungen.FORMATE, "bereiche": A.einstellungen()["anwendungen"]})
            if url.path == "/api/rechnung/fehlt":
                return self._senden(200, {"fehlt": R.pflicht_fehlt(R.entwuerfe()[q["id"]])})
            if url.path == "/api/rechnung/vorschau":
                return self._senden(200, R.vorschau(q["id"]), "application/pdf", [("Content-Disposition", "inline; filename=\"Entwurf_Vorschau.pdf\"")])
            if url.path == "/api/rechnung/lesefassung":
                daten, name = R.lesefassung(q["nr"])
                return self._senden(200, daten, "application/pdf", self._anhang(name) if q.get("download") == "1" else [("Content-Disposition", f"inline; filename=\"{name}\"")])
            if url.path == "/api/datev":
                return self._senden(200, datev.einstellungen(A.einstellungen().get("datev"), kategorien.eigene(A)))
            if url.path == "/api/journal":
                return self._senden(200, {"zeilen": kategorien.liste(A), "fehler": A.pruefen()})
            self._senden(404, {"fehler": "Unbekannt"})
        except (ValueError, KeyError) as e:
            self._senden(400, {"fehler": str(e)})

    def do_POST(self):
        laenge = int(self.headers.get("Content-Length") or 0)
        roh = self.rfile.read(laenge)  # immer ganz lesen, sonst stört der Rest die nächste Anfrage
        p = self.server.server_port
        if self.headers.get("Origin") not in (None, f"http://127.0.0.1:{p}", f"http://localhost:{p}"):
            return self._senden(403, {"fehler": "Nur von dieser Seite"})
        url = urllib.parse.urlparse(self.path)
        q = dict(urllib.parse.parse_qsl(url.query))
        with SPERRE:
            self._api_post(url, q, roh)

    def _api_post(self, url, q, roh):
        try:
            if url.path == "/api/hochladen":
                return self._senden(200, {"name": A.hochladen(q["name"], roh)})
            d = json.loads(roh or b"{}")
            if url.path == "/api/erfassen":
                return self._senden(200, A.erfassen(d))
            if url.path == "/api/eingang_loeschen":   # TF04 wie in der Kundenversion (09.12.2026)
                return self._senden(200, {"name": A.eingang_loeschen(d["name"])})
            if url.path == "/api/bezahlt":
                A.bezahlt(d["nr"], d["zahldatum"])
            elif url.path == "/api/storno":
                A.storno(d["nr"], d.get("grund", ""))
            elif url.path == "/api/anwendung":
                return self._senden(200, {"name": A.anwendung_neu(d["name"])})
            elif url.path == "/api/export":
                return self._senden(200, {"dateien": export.jahr_export(A, d["jahr"])})
            elif url.path == "/api/datev":
                return self._senden(200, datev.speichern(A, d))
            elif url.path == "/api/datev_export":
                return self._senden(200, datev.export(A, A.einstellungen().get("datev"), d["jahr"]))
            elif url.path == "/api/kategorie":
                f = kategorien.neu if d.get("aktion") == "neu" else kategorien.entfernen
                return self._senden(200, {"kategorien": f(A, d.get("name"), d["konto"]) if f is kategorien.neu else f(A, d.get("name"))})
            elif url.path == "/api/journal_export":
                return self._senden(200, {"dateien": kategorien.export(A)})
            elif url.path == "/api/sicherung":
                return self._senden(200, {"datei": export.sicherung(A)})
            elif url.path == "/api/rechnung/firma":
                return self._senden(200, {"firma": R.firma_speichern(d), "firma_fehlt": R.firma_fehlt()})
            elif url.path == "/api/rechnung/kunde":
                return self._senden(200, R.kunde_speichern(d))
            elif url.path == "/api/rechnung/entwurf":
                e = R.entwurf_speichern(d); return self._senden(200, dict(e, fehlt=R.pflicht_fehlt(e)))
            elif url.path == "/api/rechnung/entwurf_loeschen":
                R.entwurf_loeschen(d["id"])
            elif url.path == "/api/rechnung/festschreiben":
                return self._senden(200, R.festschreiben(d["id"]))
            elif url.path == "/api/rechnung/storno":
                return self._senden(200, R.stornorechnung(d["rechnungsnr"]))
            elif url.path == "/api/finder":
                ziel = (A.w / d.get("pfad", "Eingang")).resolve()
                if A.w.resolve() in ziel.parents or ziel == A.w.resolve():
                    subprocess.Popen(["open", str(ziel)])
            else:
                return self._senden(404, {"fehler": "Unbekannt"})
            self._senden(200, {"ok": True})
        except (ValueError, KeyError, json.JSONDecodeError) as e:
            self._senden(400, {"fehler": str(e)})


def main():
    global A, R
    ap = argparse.ArgumentParser()
    ap.add_argument("--daten", default=env_daten())
    ap.add_argument("--port", type=int, default=int(os.environ.get("PORT", 8195)))
    ap.add_argument("--kein-browser", action="store_true")
    args = ap.parse_args()
    A = Ablage(args.daten)
    R = rechnungen.Rechnungen(A)
    doku = A.w / "Verfahrensdokumentation.md"
    if not doku.exists():
        shutil.copy(HIER.parent / "Verfahrensdokumentation.md", doku)
    ThreadingHTTPServer.request_queue_size = 64
    server = ThreadingHTTPServer(("127.0.0.1", args.port), Handler)
    server.daemon_threads = True
    adresse = f"http://127.0.0.1:{args.port}/"
    print(f"Flurakio Buchhaltung läuft: {adresse}\nDaten: {A.w}\nBeenden: dieses Fenster schließen (ctrl+C).")
    if not args.kein_browser:
        subprocess.Popen(["open", adresse])
    eltern = os.environ.get("FLURAKIO_ELTERN")
    if eltern:
        def waechter():
            import time
            while os.getppid() == int(eltern):
                time.sleep(2)
            os._exit(0)
        threading.Thread(target=waechter, daemon=True).start()
    server.serve_forever()


if __name__ == "__main__":
    main()
