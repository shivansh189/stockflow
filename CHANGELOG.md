# Changelog

All notable changes to **StockFlow** are documented here.

## [2.1.0] — 2026-12-31 (PWA v48 — Universal Bill Intelligence Engine)

### Added
- **Dedicated Universal Bill Intelligence Engine (`bill-engine.js`)**:
  - **Adaptive Bounding-Box Vertical-Overlap Row Clustering**: Eliminates PDF and phone-photo element scrambling caused by mixed font heights, kerning fragments, and slight page tilt.
  - **Full-Page Span-Based Table Parser**: Scans up to 48 rows (fixes Tally/Busy/Zoho GST PDFs with 20+ seller/buyer metadata rows), merges 2-line wrapped column headers, preserves full horizontal column spans (so long product names never leak into HSN), merges wrapped multi-line descriptions, and cross-verifies `Qty × Rate ≈ Amount` (including 5%/12%/18%/28% GST).
  - **Independent Multi-Page PDF Processing**: Isolates page coordinates and inherits Page 1's table column spans onto Page 2+ without repeating headers.
  - **Local Illumination Shadow Removal + Dual-Pass OCR**: Flattens uneven phone camera shadows and yellowed paper (`soft` pass + automatic `binarize` high-contrast Pass 2 retry), plus a 1-click **Re-scan (High Contrast)** button inside the Bill Review modal.
  - **Native PDF + Handwritten Bill AI Vision**: Upgraded `/api/vision` and browser AI Vision to natively analyze **both Images AND PDFs** (with up to 120 catalog items as context to decipher cursive handwriting & shop abbreviations), plus an inline **Enable AI Vision** bar with **Test & Save Key** right on the Bill Scanner card.
  - **Paste Text / WhatsApp Orders & `Ctrl+V` Image Paste**: Paste casual orders (`"5 cement bag @ 380, 2x bosch grinder"`) or clipboard bill screenshots directly into Add Stock or Deduct Stock.
- **Expanded Automated Stress Suite (`10/10` Suites)**: Added Suite 9 (2-page 20-row-header Tally GST PDF with wrapped headers, baseline drift, Page 2 inheritance & HSN footer cutoff) and Suite 10 (WhatsApp/Quick Text Order parsing & catalog matching).

## [2.0.0] — 2026-12-31 (PWA v47 — Hackathon & Production Edition)

### Added
- **Dual-Mode Universal Bill Scanner (Add Stock & Deduct Stock)**: Upload printed GST invoices, thermal receipts, phone photos, PDFs, Excel (`.xlsx`), or CSV sheets in *both* Add Stock and Deduct Stock modes with bill thumbnail preview, fuzzy SKU/name matching, and live `Before → After` quantity balances.
- **Upgraded QR & Barcode Scanner**: Supports webcam + **QR/Barcode photo upload** (native `BarcodeDetector` + pure-JS `jsQR` fallback) and smart extraction from plain SKUs, EAN-13/UPC barcodes, JSON QR payloads (`{"sku":"...","qty":2}`), URLs, `SKU:/PART:` labels, and individual unit serial numbers.
- **Smart Reorder Forecasting & 1-Click Auto-PO**: Computes daily sales burn velocity and runway days per item, with 1-click **Auto PO** (pre-fills Purchase Entry) and **WhatsApp Supplier Order** copy.
- **7-Day Stock Flow SVG Chart & Offline Printable Code-39 Barcode Labels**.
- **Swiss-Precision Adaptive UI**: Desktop fixed sidebar (`>= 920px`) + mobile bottom nav, inline SVG icon set, Light & Dark appearance themes, `Ctrl+K` Command Palette, Deep Links (`#stock`, `#add`, `#deduct`, `#billing`, etc.), Inventory Bulk Actions, Pagination, Debounced Search, Country/Locale formatting, Onboarding Tour, and 1-Click Hackathon Demo Showcase.
- **Production Security & Reliability**: Strict CSP/HSTS headers (`vercel.json`), serverless `/api/health` and rate-limited `/api/vision` AI Vision proxy, strict upload type/size checks, WebP template compression, idempotent bill commits, cloud sync circuit breaker, daily rolling auto-backups, and a serialized **SHA-256 tamper-evident audit chain**.
- **Automated Real-World Stress Suite & CI**: 25-SKU industrial hardware stress suite (`tests/stress-test.mjs`), `package.json`, `LICENSE` (MIT), and GitHub Actions CI.

### Fixed
- Eliminated startup login lockout when free Supabase pauses — opens immediately in Local Mode with optional Cloud Sync.
- Filtered standalone `GST (18%)`, `CGST/SGST`, `Subtotal`, HSN tax breakdowns, bank details, and store branch headers (`#4109`) from bill OCR results.
- Fixed duplicate auto-generated SKUs for products created in the same millisecond.
- Fixed barcode assignment Catch-22 bug when scanning a new barcode onto a product.
- Fixed invoice negative-stock clamping, `0`-qty product creation rendering, duplicate purchase-line event listeners, and async SHA-256 batch signing order.

## [1.0.0] — 2026-11-12 (PWA v39)
- Initial release with Stock management, Add Stock OCR, GST/Non-GST billing, Purchases, Parties & Khata, Sales Returns, Profit Estimate, Serial Numbers, and Supabase Cloud Sync.
