# Enhanced Production Optimization Prompt — StockFlow (v44)

## Enhanced Prompt

> **Audit the full Performance, Security, Reliability, Scalability, and Premium UI checklist against StockFlow's real architecture (Vercel Edge CDN + Static PWA + Serverless API + Optional Supabase Sync), implement every applicable production-grade optimization cleanly without bloat or fake abstractions, and verify everything end-to-end on the live deployment.**
>
> ### What Applies & Is Implemented
>
> #### 1. Performance & Optimization (Fast)
> - **Vercel Edge CDN + Brotli Compression + Browser Caching**: Configured immutable long-term caching on static icons and network-first/stale-while-revalidate caching in `sw.js` (`v44`), with automatic Brotli/Gzip & global CDN via Vercel.
> - **Debounced Search (`160ms`)**: Eliminates redundant DOM re-renders during fast typing in Inventory and Transactions.
> - **Smart Pagination (`50 items/page`)**: Keeps table rendering instantaneous even with 1,000+ products or transactions.
> - **Duplicate Request Prevention & Idempotency Keys**: In-flight locks + submission idempotency tokens guarantee double-clicks can never duplicate bill additions, deductions, or cloud pushes.
> - **Lazy-Loaded Images & Zero Layout Shift**: Explicit image sizing, `loading="lazy"`, `decoding="async"`, and WebP/Canvas compression for uploaded bill templates.
> - **Scroll Position Preservation**: Remembers and restores scroll position per view during navigation.
>
> #### 2. Security (Secure)
> - **Strict Security & CSP Headers (`vercel.json`)**: `Content-Security-Policy`, `Strict-Transport-Security` (Force HTTPS), `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, and `Permissions-Policy`.
> - **Server-Side AI Vision Proxy (`api/vision.js`)**: Keeps `GEMINI_API_KEY` / `OPENAI_API_KEY` on the server (Vercel Env Vars) with server-side input validation, strict payload size limits, per-IP rate limiting, 25s timeout, and structured JSON logging (gracefully falling back to client key or offline OCR when unconfigured).
> - **Strict Upload Validation**: Enforces allowed MIME types/extensions and file size caps (`15 MB` bills, `5 MB` templates/backups) before reading.
> - **Tamper-Evident Hash-Chained Audit Log**: Every stock movement is chained with a SHA-256 hash (`prevHash` → `hash` via Web Crypto API) with a one-click **Verify Integrity** check in Transactions & Diagnostics.
> - **Unified Auth Error Text**: Login errors normalize to a single safe message so account existence is never leaked.
>
> #### 3. Reliability & Observability (Reliable)
> - **Health Check Endpoint (`api/health.js`)** + **System Diagnostics Panel** in Settings (live p95 OCR/render latency, storage quota monitor, error log viewer, audit verification).
> - **Circuit Breaker & API Timeouts**: Automatically pauses cloud sync retries for 60s after 3 consecutive network failures instead of hammering an unreachable backend.
> - **Global Error Boundary & Structured Error Log**: Catches uncaught runtime/promise errors and displays a clean Error State with Retry if a page render fails.
> - **Automated Rolling Local Backups**: Automatically snapshots daily restore points in `localStorage` with one-click Restore & Rollback.
> - **Feature Flags**: Clean runtime toggles in Settings (Onboarding Tips, Audit Chain Hashing, Compact Density, Keyboard Shortcuts).
>
> #### 4. Premium UI & Accessibility (Looks Good & Premium UI)
> - **`Ctrl+K` / `⌘K` Command Palette**: Instant keyboard-driven navigation, product lookup, and quick actions (`ArrowUp`/`ArrowDown`/`Enter`/`Escape`).
> - **Deep Links (`#dashboard`, `#stock`, `#add`, `#deduct`, `#billing`, `#transactions`, `#settings`, etc.)** with native browser Back/Forward support.
> - **Inventory Bulk Actions**: Multi-select checkboxes with floating Bulk Action Bar (Bulk +/− Qty, Bulk Category Change, Export Selected CSV, Bulk Delete).
> - **Country & Locale-Aware Currency & Dates**: `Intl.NumberFormat` & `Intl.DateTimeFormat` presets (India `en-IN / ₹`, US `en-US / $`, UK `en-GB / £`, EU `de-DE / €`, UAE `en-AE / AED`, Japan `ja-JP / ¥`).
> - **Form Draft Autosave & Restore**: Automatically preserves unsaved Product, Invoice, and Purchase form drafts across accidental closes/refreshes.
> - **Skippable Interactive Onboarding Tour**, **Skeleton Loaders**, **Reduced Motion (`prefers-reduced-motion`)**, **Tooltips**, and **WCAG AA Contrast**.
>
> ### Infrastructure Items Handled by Platform / Out of Scope for Static PWA
> - *Handled automatically by Vercel Edge & Supabase*: Global CDN, Brotli compression, HTTPS/TLS, Edge DDoS protection, Supabase Postgres RLS & OAuth/OTP token rotation.
> - *Not applicable to a client-first PWA (would require dedicated multi-service backend)*: Redis cluster, Argon2id custom password server, SQL N+1 / DB connection pooling, multi-region Kubernetes load balancing, mTLS between microservices, Kafka event streaming, service discovery, and materialized DB views.
