# StockFlow — Smart Inventory, Bill OCR & GST Billing PWA

[![Live Demo](https://img.shields.io/badge/Live%20Demo-Vercel-111317?style=flat-square&logo=vercel)](https://stockflow-eight-puce.vercel.app)
[![GitHub Pages](https://img.shields.io/badge/Mirror-GitHub%20Pages-0f766e?style=flat-square&logo=github)](https://shivansh189.github.io/stockflow/)
[![CI](https://github.com/shivansh189/stockflow/actions/workflows/ci.yml/badge.svg)](https://github.com/shivansh189/stockflow/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/shivansh189/stockflow?style=flat-square&color=1d4ed8)](https://github.com/shivansh189/stockflow/releases)
[![License: MIT](https://img.shields.io/badge/License-MIT-059669?style=flat-square)](LICENSE)

**StockFlow** is an offline-first, zero-setup Inventory, Universal Bill Intelligence, QR/Barcode Scanner, GST Billing, Khata & Reorder Forecasting Progressive Web App built for **any shop** — Kirana & Grocery, Hardware & Tools, Cotton & Textile Mills, Pharmacy, Electronics, Auto Spares, or Wholesale — working seamlessly on both desktop and mobile browsers with full fractional unit support (`kg`, `mtr`, `ltr`, `bale`, `thaan`, `strip`, `pcs`).

---

## Live Links

| Environment | URL |
|---|---|
| **Production (Vercel Edge + Serverless API)** | https://stockflow-eight-puce.vercel.app |
| **Static Mirror (GitHub Pages)** | https://shivansh189.github.io/stockflow/ |
| **Health Check API** | https://stockflow-eight-puce.vercel.app/api/health |

---

## Core Capabilities

### 1. Quantity-Organized Inventory & Bulk Operations
- Sort by **Quantity (Low → High / High → Low)**, **SKU / Serial**, **Name**, or **Highest Value**.
- Segmented status filter pills (`All`, `Low`, `Out`, `In Stock`) with live counts, category filtering, debounced search (`/` shortcut), pagination (`50/page`), and inline **`−` / `+`** steppers with stock-level fill bars.
- **Bulk Action Bar**: Multi-select rows for `+5 Qty`, `Set Category`, **Offline Printable Code-39 Barcode Labels**, `Export Selected CSV`, or `Delete`.
- Full **CSV & Excel (`.xlsx`) Export** + downloadable CSV template.

### 2. Dual-Mode Universal Bill Scanner (Add Stock & Deduct Stock — `bill-engine.js`)
- **Add Stock (Bill In)** & **Deduct Stock (Bill Out)** both support uploading:
  - **Multi-Page Digital & Scanned PDFs** (Tally / Busy / Zoho / Marg GST invoices with 20+ header rows, 2-line wrapped column headers, wrapped descriptions, Page 2 header inheritance, and HSN tax summary cutoff — zero element scrambling!).
  - **Shadowed Phone Photos & Thermal Receipts** (automatic local illumination shadow removal + dual-pass High-Contrast OCR + 1-click **Re-scan High Contrast**).
  - **Handwritten Bills** (via catalog-aware Multimodal AI Vision — supports both Images & PDFs natively via free Gemini 2.5 Flash or OpenAI, configurable in 10 seconds directly on the scanner or server-wide via `/api/vision`).
  - **Excel (`.xlsx` / `.xls`), CSV, WhatsApp / Quick Text Orders, and `Ctrl+V` Clipboard Screenshots**.
- **Bill Thumbnail Preview + Editable Review Modal**: Shows the active extraction engine pill, matches existing SKUs/barcodes/names (including fuzzy OCR typo matching), previews live **`Before → After`** balances, blocks accidental negative stock on Deduct, and guards against double-clicks with idempotency keys.

### 3. Universal QR & Barcode Scanner
- Works via live camera (`BarcodeDetector` + `jsQR` fallback), **QR/Barcode Photo Upload** (works on any laptop without a webcam), or manual entry.
- Parses plain SKUs, EAN-13/UPC barcodes, hyphen-insensitive SKUs, **JSON QR payloads** (`{"sku":"6205-2RS1","qty":3}`), **URL QR codes**, `SKU:/PART:` labels, and individual unit **Serial Numbers**.

### 4. Smart Reorder Intelligence & Business Analytics
- **Smart Reorder Forecast**: Calculates real daily burn rate, runway days until stockout, and optimal 21-day reorder quantities — with **1-Click Auto PO** (pre-fills a Purchase Entry) and **WhatsApp Supplier Order** copy.
- **7-Day Stock Flow SVG Chart**, **Stock Health & Category Value Bars**, and **Monthly Profit & Margin Report** (weighted-average cost from purchases vs invoice sales minus returns).

### 5. Complete Commerce Toolkit + Production Hardening
- **GST & Non-GST Billing**, custom **Bill Print Formats** (with WebP-compressed blank bill templates), **Purchases**, **Parties & Khata** (customer/supplier dues + UPI/Cash/Card payments), **Sales Returns**, and **Serial Number Tracking**.
- **Tamper-Evident SHA-256 Audit Chain** (`core.js`) + **1-Click Batch Undo** on Transactions.
- **`Ctrl+K` Command Palette**, **Deep Links (`#stock`, `#add`, `#deduct`, `#billing`, `#settings`)**, **Light / Dark Theme**, **Country/Locale Formatting** (`en-IN / ₹`, `en-US / $`, `en-GB / £`, `de-DE / €`, `en-AE / AED`, etc.), **Form Draft Autosave**, **Automated Rolling Daily Backups**, and **Optional Supabase Cloud Sync** (never locks users out offline).
- **Security Headers (`vercel.json`)**: Strict `Content-Security-Policy`, `Strict-Transport-Security`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, and `Permissions-Policy`.

---

## Quick Start & Testing

```bash
# Clone & run locally
git clone https://github.com/shivansh189/stockflow.git
cd stockflow
npm run dev

# Run syntax checks + 25-SKU real-world hardware stress suite
npm test
```

## Project Structure

```text
stockflow/
├── index.html                   # Adaptive desktop sidebar + mobile PWA shell & modals
├── styles.css                   # Swiss-precision Light & Dark theme design system
├── core.js                      # Security validation, SHA-256 audit chain, locales, circuit breaker, backups
├── bill-engine.js               # Universal Bill Engine: 2D overlap clustering, multi-page PDF spans, shadow removal & AI Vision
├── app.js                       # Inventory, OCR/PDF/Excel parser, QR scanner, GST billing, khata & charts
├── cloud.js                     # Optional Supabase Auth & real-time multi-device sync
├── config.js                    # Default cloud sync config
├── sw.js                        # Offline-first PWA Service Worker
├── manifest.json                # Installable PWA manifest
├── vercel.json                  # Strict CSP, HSTS, security & CDN caching headers
├── api/
│   ├── health.js                # Serverless health check endpoint (/api/health)
│   └── vision.js                # Rate-limited server-side AI Vision proxy (/api/vision)
├── tests/
│   └── stress-test.mjs          # 25-SKU real-world hardware catalog, bill & QR stress test
├── .github/workflows/ci.yml     # Automated GitHub Actions CI
├── package.json                 # Project metadata & npm scripts
├── CHANGELOG.md                 # Version history
└── LICENSE                      # MIT License
```

## License

Licensed under the [MIT License](LICENSE).
