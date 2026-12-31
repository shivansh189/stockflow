/* StockFlow Core Engine (v44)
 * Production reliability, security validation, audit integrity, locales,
 * telemetry (p95 latency + error ring buffer), auto-backups, drafts & flags.
 */
'use strict';

(function () {
  const ERR_KEY = 'stockflow_error_log_v1';
  const BACKUP_KEY = 'stockflow_auto_backups_v1';
  const FLAGS_KEY = 'stockflow_flags_v1';
  const DRAFT_PREFIX = 'stockflow_draft_';
  const TOUR_KEY = 'stockflow_tour_done_v1';

  const DEFAULT_FLAGS = {
    auditHashing: true,
    autoBackup: true,
    onboardingTour: true,
    compactTables: false,
    keyboardShortcuts: true,
  };

  const LOCALES = [
    { id: 'en-IN', label: 'India (₹ · INR)', currency: '₹', code: 'INR' },
    { id: 'en-US', label: 'United States ($ · USD)', currency: '$', code: 'USD' },
    { id: 'en-GB', label: 'United Kingdom (£ · GBP)', currency: '£', code: 'GBP' },
    { id: 'de-DE', label: 'Europe (€ · EUR)', currency: '€', code: 'EUR' },
    { id: 'en-AE', label: 'UAE (AED)', currency: 'AED ', code: 'AED' },
    { id: 'en-AU', label: 'Australia (A$ · AUD)', currency: 'A$', code: 'AUD' },
    { id: 'en-CA', label: 'Canada (CA$ · CAD)', currency: 'CA$', code: 'CAD' },
    { id: 'ja-JP', label: 'Japan (¥ · JPY)', currency: '¥', code: 'JPY' },
  ];

  /* -------- Feature Flags -------- */
  function getFlags() {
    try {
      const saved = JSON.parse(localStorage.getItem(FLAGS_KEY) || 'null');
      return Object.assign({}, DEFAULT_FLAGS, saved || {});
    } catch (e) {
      return Object.assign({}, DEFAULT_FLAGS);
    }
  }
  function setFlag(key, val) {
    const flags = getFlags();
    flags[key] = Boolean(val);
    try { localStorage.setItem(FLAGS_KEY, JSON.stringify(flags)); } catch (e) {}
    return flags;
  }

  /* -------- Debounce -------- */
  function debounce(fn, ms) {
    let t = null;
    return function () {
      const args = arguments;
      const ctx = this;
      if (t) clearTimeout(t);
      t = setTimeout(function () { t = null; fn.apply(ctx, args); }, ms || 160);
    };
  }

  /* -------- Idempotency & In-Flight Request Guard -------- */
  const inFlight = new Set();
  const committedKeys = new Set();

  function beginIdempotent(key) {
    if (!key) return true;
    if (inFlight.has(key) || committedKeys.has(key)) return false;
    inFlight.add(key);
    return true;
  }
  function finishIdempotent(key, committed) {
    if (!key) return;
    inFlight.delete(key);
    if (committed) {
      committedKeys.add(key);
      if (committedKeys.size > 200) committedKeys.delete(committedKeys.values().next().value);
    }
  }

  /* -------- Circuit Breaker (for Cloud Sync / Remote Calls) -------- */
  const circuit = {
    failures: 0,
    openUntil: 0,
    canRequest: function () {
      if (Date.now() < this.openUntil) return false;
      return true;
    },
    recordSuccess: function () {
      this.failures = 0;
      this.openUntil = 0;
    },
    recordFailure: function () {
      this.failures += 1;
      if (this.failures >= 3) {
        this.openUntil = Date.now() + 60000; // pause remote calls for 60s
      }
    },
    status: function () {
      if (Date.now() < this.openUntil) {
        return { open: true, retryInSec: Math.ceil((this.openUntil - Date.now()) / 1000), failures: this.failures };
      }
      return { open: false, retryInSec: 0, failures: this.failures };
    },
  };

  /* -------- Strict Upload Validation (Type + Size) -------- */
  function validateUpload(file, kind) {
    if (!file) return { ok: false, error: 'No file selected.' };
    const ext = (String(file.name || '').split('.').pop() || '').toLowerCase();
    const mime = String(file.type || '').toLowerCase();
    const size = Number(file.size || 0);
    if (size <= 0) return { ok: false, error: 'Uploaded file is empty.' };
    // Explicitly reject executable/scriptable types (SVG XSS, HTML, JS, EXE)
    if (ext === 'svg' || ext === 'html' || ext === 'htm' || ext === 'js' || ext === 'exe' || mime.includes('svg') || mime.includes('html') || mime.includes('javascript')) {
      return { ok: false, error: 'Blocked unsafe file type (SVG / HTML / executable files are not allowed).' };
    }

    if (kind === 'backup') {
      if (ext !== 'json' && mime !== 'application/json') return { ok: false, error: 'Backup must be a .json file.' };
      if (size > 5 * 1024 * 1024) return { ok: false, error: 'Backup file exceeds 5 MB limit.' };
      return { ok: true };
    }
    if (kind === 'template') {
      const okExt = ['png', 'jpg', 'jpeg', 'webp', 'pdf'].includes(ext);
      if (!okExt && !mime.startsWith('image/') && mime !== 'application/pdf') {
        return { ok: false, error: 'Template must be a PNG, JPG, WebP, or PDF file.' };
      }
      if (size > 6 * 1024 * 1024) return { ok: false, error: 'Template file exceeds 6 MB limit.' };
      return { ok: true };
    }
    // Default: bill / spreadsheet upload
    const allowedExts = ['png', 'jpg', 'jpeg', 'webp', 'bmp', 'gif', 'tif', 'tiff', 'pdf', 'csv', 'tsv', 'txt', 'xlsx', 'xls'];
    if (!allowedExts.includes(ext) && !mime.startsWith('image/') && mime !== 'application/pdf') {
      return { ok: false, error: 'Unsupported file type. Use an image (JPG/PNG/WebP), PDF, Excel, or CSV.' };
    }
    if (size > 15 * 1024 * 1024) {
      return { ok: false, error: 'File is too large (max 15 MB). Please crop or compress the image.' };
    }
    return { ok: true };
  }

  /* -------- Convert Uploaded Images to Compact WebP -------- */
  async function compressImageToWebp(file, maxWidth) {
    maxWidth = maxWidth || 1400;
    return new Promise(function (resolve, reject) {
      const img = new Image();
      const url = URL.createObjectURL(file);
      img.onload = function () {
        try {
          let w = img.width || 1, h = img.height || 1;
          if (w > maxWidth) { h = Math.round(h * (maxWidth / w)); w = maxWidth; }
          const c = document.createElement('canvas');
          c.width = w; c.height = h;
          c.getContext('2d').drawImage(img, 0, 0, w, h);
          let dataUrl = c.toDataURL('image/webp', 0.82);
          if (!dataUrl || !dataUrl.startsWith('data:image/webp')) {
            dataUrl = c.toDataURL('image/jpeg', 0.84);
          }
          URL.revokeObjectURL(url);
          resolve(dataUrl);
        } catch (e) {
          URL.revokeObjectURL(url);
          reject(e);
        }
      };
      img.onerror = function (e) { URL.revokeObjectURL(url); reject(e); };
      img.src = url;
    });
  }

  /* -------- Locale-Aware Money & Date Formatting -------- */
  function formatMoney(amount, localeId, currencySymbol) {
    const val = isFinite(Number(amount)) ? Number(amount) : 0;
    const loc = localeId || 'en-IN';
    const cur = currencySymbol || '₹';
    try {
      const formatted = new Intl.NumberFormat(loc, { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Math.abs(val));
      return (val < 0 ? '-' : '') + cur + formatted;
    } catch (e) {
      return (val < 0 ? '-' : '') + cur + Math.abs(val).toFixed(2);
    }
  }

  function formatDate(iso, localeId) {
    if (!iso) return '—';
    const d = new Date(iso);
    if (isNaN(d.getTime())) return String(iso);
    const loc = localeId || 'en-IN';
    try {
      return new Intl.DateTimeFormat(loc, {
        month: 'short', day: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit',
      }).format(d);
    } catch (e) {
      return d.toLocaleDateString() + ' ' + d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    }
  }

  /* -------- Tamper-Evident SHA-256 Hash-Chained Audit Log -------- */
  function fnvFallback(str) {
    let h = 2166136261 >>> 0;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619) >>> 0;
    }
    return ('00000000' + h.toString(16)).slice(-8);
  }

  async function sha256Hex(str) {
    try {
      if (typeof crypto !== 'undefined' && crypto.subtle && typeof TextEncoder !== 'undefined') {
        const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(str));
        return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('').slice(0, 24);
      }
    } catch (e) {}
    return 'fnv-' + fnvFallback(str);
  }

  function txCanonicalPayload(tx, prevHash) {
    return [
      prevHash || 'GENESIS',
      tx.id || '',
      tx.type || '',
      tx.productId || '',
      String(tx.quantity || 0),
      tx.source || '',
      tx.date || '',
    ].join('|');
  }

  let signQueue = Promise.resolve();

  function signTransaction(tx, prevTx) {
    if (!getFlags().auditHashing) return Promise.resolve(tx);
    signQueue = signQueue.then(async function () {
      const prevHash = (prevTx && prevTx.auditHash) ? prevTx.auditHash : 'GENESIS';
      tx.prevHash = prevHash;
      tx.auditHash = await sha256Hex(txCanonicalPayload(tx, prevHash));
      return tx;
    }).catch(function () { return tx; });
    return signQueue;
  }

  async function verifyAuditChain(transactions) {
    await signQueue;
    const signed = (transactions || []).filter(t => t && t.auditHash).slice().reverse(); // oldest -> newest
    if (!signed.length) return { ok: true, checked: 0, message: 'No hash-signed entries yet (new entries will be signed automatically).' };
    let prev = 'GENESIS';
    for (let i = 0; i < signed.length; i++) {
      const tx = signed[i];
      const expectedPrev = i === 0 ? (tx.prevHash || 'GENESIS') : prev;
      const expectedHash = await sha256Hex(txCanonicalPayload(tx, expectedPrev));
      if (tx.auditHash !== expectedHash) {
        return { ok: false, checked: i + 1, brokenId: tx.id, message: 'Tamper or mismatch detected at transaction ' + tx.id };
      }
      prev = tx.auditHash;
    }
    return { ok: true, checked: signed.length, message: `All ${signed.length} signed audit entries verified intact.` };
  }

  /* -------- Structured Logging, p95 Latency & Global Error Tracking -------- */
  const latencies = { ocr: [], render: [] };

  function recordLatency(bucket, ms) {
    if (!latencies[bucket]) latencies[bucket] = [];
    latencies[bucket].push(Math.round(ms));
    if (latencies[bucket].length > 50) latencies[bucket].shift();
  }

  function getP95(bucket) {
    const arr = (latencies[bucket] || []).slice().sort((a, b) => a - b);
    if (!arr.length) return 0;
    const idx = Math.min(arr.length - 1, Math.floor(arr.length * 0.95));
    return arr[idx];
  }

  function logEvent(level, event, meta) {
    const entry = { ts: new Date().toISOString(), level, event, meta: meta || {} };
    if (level === 'error') {
      try {
        const list = JSON.parse(localStorage.getItem(ERR_KEY) || '[]');
        list.unshift(entry);
        localStorage.setItem(ERR_KEY, JSON.stringify(list.slice(0, 25)));
      } catch (e) {}
    }
    return entry;
  }

  function getErrorLog() {
    try { return JSON.parse(localStorage.getItem(ERR_KEY) || '[]'); } catch (e) { return []; }
  }
  function clearErrorLog() {
    try { localStorage.removeItem(ERR_KEY); } catch (e) {}
  }

  /* -------- Automated Rolling Daily Backups -------- */
  function maybeAutoBackup(stateObj) {
    if (!getFlags().autoBackup) return;
    try {
      const today = new Date().toISOString().slice(0, 10);
      const list = JSON.parse(localStorage.getItem(BACKUP_KEY) || '[]');
      if (list.length && list[0].day === today) return;
      const snap = {
        id: 'snap-' + Date.now().toString(36),
        day: today,
        createdAt: new Date().toISOString(),
        productCount: (stateObj.products || []).length,
        txCount: (stateObj.transactions || []).length,
        data: JSON.stringify(stateObj),
      };
      list.unshift(snap);
      // Keep last 4 daily snapshots to stay well within localStorage quota
      while (list.length > 4) list.pop();
      localStorage.setItem(BACKUP_KEY, JSON.stringify(list));
    } catch (e) { /* ignore quota errors gracefully */ }
  }

  function listAutoBackups() {
    try { return JSON.parse(localStorage.getItem(BACKUP_KEY) || '[]'); } catch (e) { return []; }
  }

  function getStorageUsage() {
    let bytes = 0;
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k) bytes += (k.length + (localStorage.getItem(k) || '').length) * 2;
      }
    } catch (e) {}
    return { kb: +(bytes / 1024).toFixed(1), pct: Math.min(100, Math.round((bytes / (5 * 1024 * 1024)) * 100)) };
  }

  /* -------- Form Draft Autosave -------- */
  function saveDraft(name, obj) {
    try { localStorage.setItem(DRAFT_PREFIX + name, JSON.stringify({ savedAt: Date.now(), data: obj })); } catch (e) {}
  }
  function loadDraft(name) {
    try {
      const raw = JSON.parse(localStorage.getItem(DRAFT_PREFIX + name) || 'null');
      if (!raw || !raw.data) return null;
      if (Date.now() - raw.savedAt > 7 * 86400000) { clearDraft(name); return null; }
      return raw.data;
    } catch (e) { return null; }
  }
  function clearDraft(name) {
    try { localStorage.removeItem(DRAFT_PREFIX + name); } catch (e) {}
  }

  /* -------- Onboarding Tour State -------- */
  function isTourDone() {
    try { return localStorage.getItem(TOUR_KEY) === '1'; } catch (e) { return true; }
  }
  function setTourDone(done) {
    try {
      if (done) localStorage.setItem(TOUR_KEY, '1');
      else localStorage.removeItem(TOUR_KEY);
    } catch (e) {}
  }

  /* -------- Global Error Capture -------- */
  if (typeof window !== 'undefined' && window.addEventListener) {
    window.addEventListener('error', function (ev) {
      logEvent('error', 'uncaught_error', { msg: String(ev.message || ''), src: String(ev.filename || ''), line: ev.lineno || 0 });
    });
    window.addEventListener('unhandledrejection', function (ev) {
      logEvent('error', 'unhandled_rejection', { msg: String(ev.reason && ev.reason.message ? ev.reason.message : ev.reason || '') });
    });
  }

  window.SF = {
    LOCALES,
    getFlags,
    setFlag,
    debounce,
    beginIdempotent,
    finishIdempotent,
    circuit,
    validateUpload,
    compressImageToWebp,
    formatMoney,
    formatDate,
    signTransaction,
    verifyAuditChain,
    recordLatency,
    getP95,
    logEvent,
    getErrorLog,
    clearErrorLog,
    maybeAutoBackup,
    listAutoBackups,
    getStorageUsage,
    saveDraft,
    loadDraft,
    clearDraft,
    isTourDone,
    setTourDone,
  };
})();
