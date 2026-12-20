# How Flurakio Buchhaltung is built

A small local web app in a Mac window. No database server, no framework, Python standard library only.

```
flurakio-buchhaltung/
├── mac/main.swift            Mac window: picks a free port, starts the bundled Python, shows the page (WebKit)
├── App/                      the program itself
│   ├── server.py             local HTTP server on 127.0.0.1, all /api/... routes
│   ├── ablage.py             folders, receipt numbers, journal with hash chain, settings
│   ├── leser.py              reads receipts: e-invoice XML first, otherwise text / OCR
│   ├── textleser.swift       PDF text and OCR via Apple PDFKit + Vision (built into the app as _bin/textleser)
│   ├── dateiart.py           detects file types, extracts XML embedded in PDFs
│   ├── rechnungen.py         own invoices: company data, customers, drafts, numbering, cancellation
│   ├── beleg_bauen.py        letterhead PDF (PDF/A-3) for invoices and offers
│   ├── rechnung_pdf.py       invoice PDF wrapper, e_pdfa.py / e_zugferd.py / e_erechnung.py: PDF/A, ZUGFeRD, XRechnung
│   ├── export.py, datev.py   CSV export, ZIP backup, DATEV booking batch
│   ├── kategorien.py, ordnung.py, pdf_liste.py, bericht.py, pdf_breiten.py   helpers
│   ├── konten_skr.json       SKR03 / SKR04 accounts used for DATEV
│   ├── schriften/            Bitstream Vera font (free license) embedded in PDFs
│   └── web/                  user interface (plain HTML, CSS, JavaScript)
├── Verfahrensdokumentation.md   template, copied into the data folder on first start
├── Resources/                Info.plist, app icon
└── scripts/                  fetch_python.sh, build_app.sh, build_dmg.sh
```

## Flow

1. `mac/main.swift` starts `Resources/python/<arch>/bin/python3 -E -s -B server.py --port <free port>`.
2. `server.py` serves `web/` and the API on 127.0.0.1 only. Data folder: `~/Flurakio Buchhaltung`
   (another folder via `--daten` or a `.env` file with `BUCHHALTUNG_DATEN=...`).
3. Every change is appended to `_System/journal.jsonl`; each line contains the hash of the previous line.
4. Quitting the app stops the server.

## Design decisions

- **Local only.** The server binds to 127.0.0.1; nothing is sent anywhere.
- **Files stay files.** Receipts are moved, never modified or deleted; checksums prove it.
- **Bundled Python.** macOS has no Python without Xcode tools, so the app carries its own (python-build-standalone).
- **Code comments partly German.** The program grew from a German original; new code is English.
