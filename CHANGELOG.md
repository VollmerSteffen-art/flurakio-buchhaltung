# Changelog

## 1.0.1 – 2026-12-20

- Fix: whole-number quantities of 10 or more (10, 20, 100 …) were printed as "1E+1", "2E+1", "1E+2" on offers and invoices

## 1.0.0 – 2026-12-20

First free version.

- Receipts: scan with iPhone, PDF, e-invoice (XML) or photo; fields are read and checked by the user
- Open / paid, cancellation with reason, nothing is ever deleted
- Own invoices as PDF/A-3 with embedded e-invoice (ZUGFeRD, EN 16931), XRechnung for public authorities
- Export for the tax advisor: CSV and DATEV format, ZIP backup, integrity check
- Runs only on the user's Mac, no account, no PIN, no internet
- Bundled Python 3.13.18 (Apple Silicon + Intel)
