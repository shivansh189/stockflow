# Changelog

All notable changes to **StockFlow** are documented here.

## [2.3.0] — 2026-12-31 (PWA v50 — Universal Any-Shop Edition & 22-Suite Mega Audit)

### Added
- **Universal Any-Shop Adaptability (Kirana · Hardware · Cotton/Textile · Pharmacy · Electronics · Auto Spares · General Retail)**:
  - **First-Class Unit of Measure (`unit`) & Fractional Quantities**: Full support for decimal stock across Add Stock, Deduct Stock, Bill Scanning, Invoices, Purchases, Returns, Undo, and CSV/Excel exports (`0.5 kg`, `2.75 mtr`, `1.25 ltr`, `3 bale`, `5 thaan`, `45 strip`) with IEEE-754 floating-point drift protection (`roundQty`).
  - **Universal Trade Units & Spec Guards**: Recognizes Cotton/Textile (`mtr`, `thaan`, `bale`, `gaj`, `yard`, `cone`, `spool`, `saree`, `suit`), Kirana/Grocery (`kg`, `gm`, `ltr`, `pkt`, `pouch`, `sachet`, `quintal`, `bag`), Pharmacy (`strip`, `bottle`, `tube`, `vial`, `tab`, `cap`), and Hardware units — plus strict spec guards separating `1kg` vs `5kg`, `40s` vs `60s` yarn count, `120gsm` vs `180gsm`, `500mg` vs `650mg`, `16A` vs `32A`, and `1in` vs `2in`.
  - **Shop Type Profiles & 1-Click Industry Demo Stores**: Switch shop profiles in Settings (adapts sidebar subtitle, default units, and sample bill generator) or load realistic 1-click starter stores for **Kirana / Grocery**, **Hardware & Tools**, or **Cotton & Textile** right from the Overview screen or Settings.
- **Refined Swiss-Precision UI Polish**: Active sidebar accent rail, subtle hover elevation on metric cards, crisp shop profile badge in Dashboard header, inline unit badges in Inventory steppers, smooth modal pop-in animations, and accessible keyboard focus rings.
- **22/22 Mega Multi-Industry & Full-App Verification Suite (`tests/stress-test.mjs`)**: End-to-end stress coverage of Kirana, Hardware, Cotton/Textile, Pharmacy, complete Commerce (Weighted-Avg Cost, GST Invoices, Khata, Payments, Returns, Profit), Smart Reorder Forecasts, Batch Undo, Security Core, all 14 screen renders, and SHA-256 audit integrity.

### Fixed
- **Sales Return Refund Math & Audit Signing**: Fixed `handleReturnSave` forgetting to multiply `qty × per-unit refund` when saving `totalRefund` to Khata/Profit, and added SHA-256 transaction signing + `roundQty` on all return lines.
- **PDF `Unit` Column Classification**: Fixed `HEADER_ROLES.qty` (`units?`) intercepting singular `"Unit"` headers on Tally/Surat Textile/Kirana PDFs.
- **SVG/HTML/JS Upload XSS Hardening**: Hardened `SF.validateUpload` in `core.js` to explicitly block `image/svg+xml`, HTML, JS, and executable files.
- **Invoice Line Duplicate Event Listener**: Fixed `renderInvoiceLines()` attaching duplicate `input`/`change` listeners on line edits.

## [2.2.0] — 2026-12-31 (PWA v49 — Maximum Scan & Match Accuracy Across Every Feature)

### Added
- **Projection-Profile Auto-Deskew + Score-Based Dual-Pass OCR (`bill-engine.js`)**: Automatically straightens tilted phone photos (`-8°` to `+8°`), configures Tesseract.js (`PSM 4` + `preserve_interword_spaces`), scores candidate passes objectively (math verification + catalog hits + price coverage), and always picks the higher-accuracy pass.
- **OCR Digit-Confusion Repair, Discount+GST Math & Multi-Locale Decimals**: Repairs OCR misreads inside numeric columns (`45O.OO → 450.00`, `l2 → 12`, `I.250,50 → 1250.50`), handles Indian lakh & European decimal commas, Devanagari numerals (`०–९`), Hinglish trade units (`nag`, `peti`, `katta`, `bori`, `darjan`), verifies `Qty × Rate × (1 - Disc%) × (1 + GST%) ≈ Amount`, and deduces missing quantities automatically.
- **Spec-Guarded OCR-Fuzzy Product Matcher**: Matches noisy OCR typos (`B0sch GWS 600 Ang1e Grlnder` → `Bosch GWS 600 Angle Grinder`) using OCR character folding + bounded Levenshtein, while strictly blocking mismatched dimensions/ratings (`2-inch` never matches `1-inch`, `16A` never matches `32A`).
- **Universal 7-Feature QR & Barcode Scanner**:
  - Added **Scan Item** to **Purchase Entry** (`#modal-purchase`) and **Scan QR** quick-lookup to **Inventory** (now covers Add Stock, Deduct Stock, Invoices, Purchases, Sales Returns, Inventory, and Barcode Assignment).
  - 4-stage photo decoder (raw `BarcodeDetector` → shadow-removed binarized `BarcodeDetector` → multi-scale normal+inverted `jsQR` → `@zxing/library` 1D barcode fallback), 720p autofocus camera with 1200ms duplicate-scan guard.
  - Added **GS1-128 / GS1 QR Application Identifiers** (`(01)...(30)...`), **UPC-A ↔ EAN-13 leading-zero equivalence**, multi-line KV QR codes, JSON name fallback, and automatic `qty` pre-filling across all workflows.
- **Multi-Sheet 40-Row-Banner Excel Import**: Scans all sheets in a workbook and handles Tally/Busy Excel exports with up to 40 banner rows + 2-line wrapped column headers.
- **Resilient AI Vision (`api/vision.js` & `bill-engine.js`)**: Auto-compresses 4K phone photos to crisp 2048px JPEG for 5x faster uploads, adds automatic Gemini model fallback (`gemini-2.5-flash` → `gemini-2.0-flash`), and math post-verifies unit price vs line total.
- **15/15 Automated Real-World Accuracy Stress Suites (`tests/stress-test.mjs`)**.

### Fixed
- Eliminated false-positive filtering that previously dropped valid products whose names contained `GST`, `Total`, `Round`, `Packing`, `Balance`, `Mobile`, or `Online` (e.g., `Bosch GST 650 Jigsaw`, `Round Head Screw`, `Packing Tape`, `Total Quartz Engine Oil`).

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
