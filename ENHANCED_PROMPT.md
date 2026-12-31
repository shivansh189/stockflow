# Enhanced Prompt & Upgrade Specification — StockFlow v40

## Enhanced Prompt

> **Upgrade and redeploy the existing `shivansh189/stockflow` repository (GitHub Pages + Vercel) into a rock-solid, universally usable Stock & Smart Bill Manager that never locks users out, organizes inventory by quantity and serial number, accurately reads *any* real-world bill (printed invoices, thermal receipts, phone photos, PDFs, CSV, Excel) in BOTH Add Stock and Deduct Stock modes, and preserves every existing business feature (GST/Non-GST billing, Bill Formats, Purchases, Khata, Parties, Payments, Sales Returns, Barcode Scanner, Profit Estimate, Serial Numbers, PWA, and optional Cloud Sync).**
>
> ### Root Issues Diagnosed & Fixed
> 1. **Fatal Login Lockout on Deployment**: The live site booted into an undismissible fullscreen Supabase login screen (`showLoginGate()`). Because the free Supabase backend paused after inactivity, users could not sign in OR dismiss the screen, making the deployed site appear broken/removed.
>    - **Fix**: Boot directly into full-featured **Local Mode** (instant offline persistence in `localStorage`) with a non-blocking **☁ Cloud Save / Sign In** badge in the topbar, a 5s session timeout guard, and an explicit **"Continue Offline (No Sign-in)"** option.
> 2. **Missing Bill Upload in Deduct Stock**: Previously, only *Add Stock* allowed bill upload; *Deduct Stock* only had a manual single-item form.
>    - **Fix**: Add full **`📄 Bill / Sheet Upload (AI)`** inside **Deduct Stock** AND make the **Bill Analysis Modal dual-mode (`➕ Add Stock` / `➖ Deduct Stock`)** with live image thumbnail preview, `Current → After` quantity impact per row, shortage warnings, optional reason & "Count in Today's Sales" toggle, and atomic validation.
> 3. **Duplicate DOM IDs Breaking OCR Progress**: `#modal-bill` and the Add Stock page shared duplicate IDs (`bill-progress-wrap`, `bill-status`), breaking progress and status feedback.
>    - **Fix**: Dedicated unique modal IDs (`modal-bill-status`, `modal-bill-progress-*`) + clean inline status updates.
> 4. **Missing Quantity-Based Stock Organization**: Stock table showed items in raw insertion order with no sort/filter/export.
>    - **Fix**: Sort by **Quantity (Low→High default, High→Low)**, **SKU/Serial**, **Name**, or **Stock Value**; filter by **Status** (`Low`, `Out`, `In Stock`) & **Category**; inline **`−` / `+`** quick steppers; **Export CSV / Excel** + downloadable CSV template.
> 5. **Bill OCR & Parser Edge Cases**: Leading `2 x Item`, `5 pcs Item`, 2-line `3 bag @ 390` receipts, embedded product specs (`12mm`, `50kg`), SKU/barcode matching, and fuzzy matching against typos.
>    - **Fix**: Enhanced multi-pattern parser + SKU/part-number/token-fuzzy matcher + optional **AI Vision Boost** (Google Gemini / OpenAI API key configurable in *Settings*) + 1-click **Sample Purchase & Sales Bill** testers.
> 6. **Productivity & Safety Upgrades**: One-click **↩️ Undo** on Transactions (reverses individual or entire bill batches), customizable **Currency** (`₹`, `$`, `€`, `£`) & **Low-Stock Default**, JSON backup/restore, and `vercel.json` + service worker v40 cache busting so deploys update immediately.
