# StockFlow — Smart Inventory, Bill OCR & GST Billing PWA

[![Live Demo](https://img.shields.io/badge/Live%20Demo-Vercel-111317?style=flat-square&logo=vercel)](https://stockflow-eight-puce.vercel.app)
[![GitHub Pages](https://img.shields.io/badge/Mirror-GitHub%20Pages-0f766e?style=flat-square&logo=github)](https://shivansh189.github.io/stockflow/)
[![CI](https://github.com/shivansh189/stockflow/actions/workflows/ci.yml/badge.svg)](https://github.com/shivansh189/stockflow/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/shivansh189/stockflow?style=flat-square&color=1d4ed8)](https://github.com/shivansh189/stockflow/releases)
[![License: MIT](https://img.shields.io/badge/License-MIT-059669?style=flat-square)](LICENSE)

**StockFlow** is an offline-first, zero-setup Inventory, Universal Bill OCR, QR/Barcode Scanner, GST Billing, Khata & Reorder Forecasting Progressive Web App built for real-world hardware stores, electrical suppliers, warehouses, and retail businesses — working seamlessly on both desktop and mobile browsers.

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

### 2. Dual-Mode Universal Bill Scanner (Add Stock & Deduct Stock)
- **Add Stock (Bill In)** & **Deduct Stock (Bill Out)** both support uploading:
  - Printed **Indian GST Tax Invoices** (4/8-digit HSN codes, CGST/SGST/IGST, subtotals, HSN tax summaries & bank footers cleanly ignored).
  - **Thermal / Retail Receipts** (`2 x Item`, `3 pcs Item`, 2-line `4 bottle @ 680.00`, store headers `#4109` ignored).
  - **Headerless Wholesale Stock / Price Sheets** (2D X/Y column discovery).
  - **Digital & Scanned PDFs** (`pdf.js` text layer + automatic OCR page rendering fallback).
  - **Excel (`.xlsx` / `.xls`) & CSV** spreadsheets (handles title banner rows, blank rows, `"10 NOS"`, and `₹` Indian commas).
- **Bill Thumbnail Preview + Editable Review Modal**: Matches existing SKUs/barcodes/names (including fuzzy OCR typo matching), previews live **`Before → After`** balances, blocks accidental negative stock on Deduct, and guards against double-clicks with idempotency keys.
- **Optional AI Vision Boost**: Works 100% free offline via Tesseract.js, or enable the server-side **`/api/vision`** proxy (keeps `GEMINI_API_KEY` / `OPENAI_API_KEY` safely in Vercel Env Vars with rate limiting & payload validation).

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
