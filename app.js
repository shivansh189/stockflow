'use strict';

const DB_KEY = 'stockflow_db_v1';
const AI_CFG_KEY = 'stockflow_ai_cfg_v1';
const LOW_STOCK_DEFAULT = 5;

const state = { products: [], serials: [], transactions: [], invoices: [], parties: [], payments: [], purchases: [], returns: [], billFormats: [], settings: { currency: '₹', lowStockDefault: 5 } };
let currentPage = 'dashboard';
let cloudLastSync = null;
let cloudPushTimer = null;
let cloudSessionEmail = null;
let cloudAuthEmail = '';
let cloudAuthStage = 'email';
const bill = { file: null, lastFile: null, progress: 0, busy: false, parsed: null, mode: 'add', previewUrl: '', engine: '' };
let serverAiAvailable = false;
let serverAiProvider = '';
let billAiDrawerOpen = false;
let billTextDrawerOpen = false;

const tesseractLib = window.Tesseract || null;
const createWorker = tesseractLib ? tesseractLib.createWorker.bind(tesseractLib) : null;

let deductProductId = '';
let deductTab = 'manual';
let serialProductId = '';
let manualProductId = '';
let editingProductId = null;
let stockSort = 'qty_asc';
let stockStatusFilter = 'all';
let stockCategoryFilter = 'all';
let stockPage = 1;
const STOCK_PAGE_SIZE = 50;
let txPage = 1;
const TX_PAGE_SIZE = 50;
const selectedProductIds = new Set();
const pageScrollPos = {};
let cmdSelectedIdx = 0;
let cmdItemsCache = [];
let tourStep = 0;
const PAGE_TITLES = {
  dashboard: ['Overview', 'Inventory, sales & stock health at a glance'],
  stock: ['Inventory', 'Organized by quantity, serial number & stock status'],
  add: ['Add Stock', 'Upload a purchase bill or record incoming stock'],
  deduct: ['Deduct Stock', 'Upload a sales/dispatch bill or deduct stock safely'],
  purchases: ['Purchases', 'Supplier bills & purchase cost tracking'],
  billing: ['Bills & GST', 'GST invoices, Non-GST bills & print formats'],
  returns: ['Sales Returns', 'Customer returns, refunds & automatic restock'],
  profit: ['Profit Report', 'Estimated margin from cost vs selling price'],
  serials: ['Serial Numbers', 'Track individual unit serial numbers'],
  parties: ['Parties & Khata', 'Customers, suppliers, balances & payments'],
  transactions: ['Transactions', 'Complete audit log with one-click Undo'],
  sync: ['Cloud Sync', 'Optional multi-device account synchronization'],
  settings: ['Settings & AI OCR', 'Currency, alert thresholds, AI Vision & backups'],
  more: ['All Tools', 'Shortcuts to every workspace module'],
};

const IC = {
  search: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>',
  plus: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M12 5v14"/><path d="M5 12h14"/></svg>',
  minus: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M5 12h14"/></svg>',
  upload: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" x2="12" y1="3" y2="15"/></svg>',
  scan: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M3 7V5a2 2 0 0 1 2-2h2"/><path d="M17 3h2a2 2 0 0 1 2 2v2"/><path d="M21 17v2a2 2 0 0 1-2 2h-2"/><path d="M7 21H5a2 2 0 0 1-2-2v-2"/><path d="M7 12h10"/></svg>',
  camera: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z"/><circle cx="12" cy="13" r="3"/></svg>',
  download: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" x2="12" y1="15" y2="3"/></svg>',
  edit: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/></svg>',
  trash: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/></svg>',
  hash: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><line x1="4" x2="20" y1="9" y2="9"/><line x1="4" x2="20" y1="15" y2="15"/><line x1="10" x2="8" y1="3" y2="21"/><line x1="16" x2="14" y1="3" y2="21"/></svg>',
  undo: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7v6h6"/><path d="M21 17a9 9 0 0 0-9-9 9 9 0 0 0-6 2.3L3 13"/></svg>',
  alert: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z"/><path d="M12 9v4"/><path d="M12 17h.01"/></svg>',
  box: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z"/><path d="m3.3 7 8.7 5 8.7-5"/><path d="M12 22V12"/></svg>',
  trend: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><polyline points="22 7 13.5 15.5 8.5 10.5 2 17"/><polyline points="16 7 22 7 22 13"/></svg>',
  receipt: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1 2-1 2 1V2l-2 1-2-1-2 1-2-1-2 1-2-1-2 1Z"/><path d="M8 7h8"/><path d="M8 11h8"/></svg>',
  sliders: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><line x1="21" x2="14" y1="4" y2="4"/><line x1="10" x2="3" y1="4" y2="4"/><line x1="21" x2="12" y1="12" y2="12"/><line x1="8" x2="3" y1="12" y2="12"/><line x1="21" x2="16" y1="20" y2="20"/><line x1="12" x2="3" y1="20" y2="20"/><circle cx="12" cy="4" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="14" cy="20" r="2"/></svg>',
  cloud: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z"/></svg>',
  sparkles: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M9.937 15.5A2 2 0 0 0 8.5 14.063l-6.135-1.582a.5.5 0 0 1 0-.962L8.5 9.936A2 2 0 0 0 9.937 8.5l1.582-6.135a.5.5 0 0 1 .963 0L14.063 8.5A2 2 0 0 0 15.5 9.937l6.135 1.581a.5.5 0 0 1 0 .964L15.5 14.063a2 2 0 0 0-1.437 1.437l-1.582 6.135a.5.5 0 0 1-.963 0z"/></svg>',
  moon: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/></svg>',
  sun: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/></svg>',
  users: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>',
  ret: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 5.5 5.5a5.5 5.5 0 0 1-5.5 5.5H11"/></svg>',
  history: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l4 2"/></svg>',
};

function applyTheme(t) {
  const mode = t === 'dark' ? 'dark' : 'light';
  try {
    if (document.documentElement) document.documentElement.setAttribute('data-theme', mode);
    localStorage.setItem('stockflow_theme', mode);
  } catch (e) {}
  const lbl = document.getElementById('theme-label');
  const ic = document.getElementById('theme-ic');
  if (lbl) lbl.textContent = mode === 'dark' ? 'Light appearance' : 'Dark appearance';
  if (ic) ic.innerHTML = mode === 'dark' ? IC.sun : IC.moon;
}
function toggleTheme() {
  const cur = (document.documentElement && document.documentElement.getAttribute('data-theme')) === 'dark' ? 'dark' : 'light';
  applyTheme(cur === 'dark' ? 'light' : 'dark');
}
function updateSidebarBadges() {
  const pill = document.getElementById('nav-low-pill');
  if (!pill) return;
  const lowCount = state.products.filter(p => (p.quantity || 0) <= (p.lowStockThreshold || 0)).length;
  pill.textContent = String(lowCount);
  pill.hidden = lowCount === 0;
}

const SHOP_PROFILES = {
  general:     { label: 'General Retail',      sub: 'Any Shop · Inventory & Bills', defaultUnit: 'pcs',   sampleTitle: 'RETAIL STORE INVOICE' },
  kirana:      { label: 'Kirana / Grocery',    sub: 'Kirana & Grocery Store',       defaultUnit: 'kg',    sampleTitle: 'KIRANA & GROCERY WHOLESALE BILL' },
  hardware:    { label: 'Hardware & Tools',    sub: 'Hardware, Plumbing & Tools',   defaultUnit: 'pcs',   sampleTitle: 'HARDWARE & INDUSTRIAL TAX INVOICE' },
  cotton:      { label: 'Cotton & Textile',    sub: 'Cotton, Fabric & Textile',     defaultUnit: 'mtr',   sampleTitle: 'COTTON & TEXTILE MILL INVOICE' },
  pharmacy:    { label: 'Pharmacy & Medical',  sub: 'Pharmacy & Chemist',           defaultUnit: 'strip', sampleTitle: 'PHARMA DISTRIBUTOR INVOICE' },
  electronics: { label: 'Electronics & Mobile',sub: 'Electronics & Accessories',    defaultUnit: 'pcs',   sampleTitle: 'ELECTRONICS WHOLESALE INVOICE' },
  auto:        { label: 'Auto Spares',         sub: 'Auto Parts & Garage',          defaultUnit: 'pcs',   sampleTitle: 'AUTO SPARES TAX INVOICE' },
};
function getShopType() { return (state.settings && SHOP_PROFILES[state.settings.shopType]) ? state.settings.shopType : 'general'; }
function getShopProfile() { return SHOP_PROFILES[getShopType()] || SHOP_PROFILES.general; }
function getCurrency() { return (state.settings && state.settings.currency) ? state.settings.currency : '₹'; }
function getLocale() { return (state.settings && state.settings.locale) ? state.settings.locale : 'en-IN'; }
function getLowStockDefault() { const v = state.settings ? num(state.settings.lowStockDefault) : LOW_STOCK_DEFAULT; return v > 0 ? v : LOW_STOCK_DEFAULT; }
function roundQty(n) { const v = num(n); return Math.round(v * 1000) / 1000; }
function fmtQty(q, unit) { const r = roundQty(q); return unit ? `${r} ${unit}` : String(r); }
function updateBrandProfile() {
  const el = document.getElementById('brand-shop-sub');
  if (el) el.textContent = getShopProfile().sub;
}
function applyCompactFlag() {
  try {
    const compact = window.SF && SF.getFlags().compactTables;
    if (document.documentElement) document.documentElement.setAttribute('data-compact', compact ? 'true' : 'false');
  } catch (e) {}
}
function loadAiConfig() {
  try {
    const raw = JSON.parse(localStorage.getItem(AI_CFG_KEY) || 'null');
    if (raw && typeof raw === 'object') return { provider: raw.provider || 'none', apiKey: raw.apiKey || '', model: raw.model || '' };
  } catch (e) {}
  return { provider: 'none', apiKey: '', model: '' };
}
function saveAiConfig(cfg) {
  try { localStorage.setItem(AI_CFG_KEY, JSON.stringify({ provider: cfg.provider || 'none', apiKey: cfg.apiKey || '', model: cfg.model || '' })); } catch (e) {}
}
function isAiVisionReady() {
  const cfg = loadAiConfig();
  return !!(serverAiAvailable || cfg.provider === 'server' || (cfg.apiKey && (cfg.provider === 'gemini' || cfg.provider === 'openai')));
}
async function probeServerAiVision() {
  try {
    if (typeof fetch !== 'function' || (typeof location !== 'undefined' && location.protocol === 'file:')) return;
    const r = await withTimeout(fetch('/api/health', { cache: 'no-store' }), 4000);
    if (!r || !r.ok) return;
    const j = await r.json();
    if (j && j.serverAiVision && j.serverAiVision.enabled) {
      serverAiAvailable = true;
      serverAiProvider = (j.serverAiVision.providers && j.serverAiVision.providers[0]) || j.serverAiVision.provider || 'gemini';
      if ((currentPage === 'add' && addTab === 'bill') || (currentPage === 'deduct' && deductTab === 'bill')) render();
    }
  } catch (e) {}
}

/* ---------------- utils ---------------- */
function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }
function generateUniqueSku(name) {
  const words = String(name || '').toUpperCase().replace(/[^A-Z0-9 ]+/g, ' ').trim().split(/\s+/).filter(Boolean);
  const prefix = (words.length >= 2 ? (words[0].slice(0, 2) + words[1].slice(0, 2)) : (words[0] || 'ITEM').slice(0, 4)).slice(0, 4) || 'ITEM';
  const taken = new Set(state.products.map(p => String(p.sku || '').toUpperCase()));
  for (let n = 1; n < 10000; n++) {
    const cand = prefix + '-' + String(n).padStart(3, '0');
    if (!taken.has(cand)) return cand;
  }
  return 'SKU-' + uid().slice(-6).toUpperCase();
}
const $ = (id) => document.getElementById(id);
function num(v) { const n = parseFloat(v); return isFinite(n) ? n : 0; }
function esc(v) { return String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
function fmtMoney(n) { return (window.SF && SF.formatMoney) ? SF.formatMoney(n, getLocale(), getCurrency()) : (getCurrency() + num(n).toFixed(2)); }
function confirmDialog(msg, onYes) { if (window.confirm(msg)) onYes(); }
function fmtDate(iso) { return (window.SF && SF.formatDate) ? SF.formatDate(iso, getLocale()) : (new Date(iso).toLocaleDateString() + ' ' + new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })); }

function toast(msg, type) {
  type = type || 'info';
  const c = document.getElementById('toast-container');
  const t = document.createElement('div');
  t.className = 'toast ' + type;
  t.textContent = msg;
  c.appendChild(t);
  setTimeout(() => t.remove(), 3200);
}

function stockStatus(p) {
  const q = p.quantity || 0;
  if (q <= 0) return { label: 'Out of Stock', cls: 'badge-out' };
  if (q <= (p.lowStockThreshold || 0)) return { label: 'Low Stock', cls: 'badge-low' };
  return { label: 'In Stock', cls: 'badge-ok' };
}

function loadState() {
  try {
    const raw = localStorage.getItem(DB_KEY);
    if (raw) {
      const d = JSON.parse(raw);
      state.products = d.products || [];
      state.serials = d.serials || [];
      state.transactions = d.transactions || [];
      state.invoices = d.invoices || [];
      state.parties = d.parties || [];
      state.payments = d.payments || [];
      state.purchases = d.purchases || [];
      state.returns = d.returns || [];
      state.billFormats = d.billFormats || [];
      state.manualSales = d.manualSales || [];
      state.settings = Object.assign({ currency: '₹', locale: 'en-IN', lowStockDefault: 5 }, d.settings || {});
      migrateState();
      return;
    }
  } catch (e) { /* fall through to seed */ }
  seedState();
  saveState();
}
function saveState() {
  try { localStorage.setItem(DB_KEY, JSON.stringify(state)); } catch (e) {}
  if (window.SF && SF.maybeAutoBackup) SF.maybeAutoBackup(state);
  if (window.CloudSync && cloudSessionEmail && (!window.SF || SF.circuit.canRequest())) {
    if (cloudPushTimer) clearTimeout(cloudPushTimer);
    cloudPushTimer = setTimeout(function () { cloudPushTimer = null; doCloudPush(true); }, 1200);
  }
}

function migrateState() {
  // older bills had no type — they were all GST invoices
  state.invoices.forEach(inv => { if (!inv.mode) inv.mode = 'gst'; });
  if (!state.manualSales) state.manualSales = [];
  // keep exactly one default per bill type
  const g = state.billFormats.filter(f => f.isDefaultGst);
  const n = state.billFormats.filter(f => f.isDefaultNg);
  if (g.length > 1) g.slice(1).forEach(f => { delete f.isDefaultGst; });
  if (n.length > 1) n.slice(1).forEach(f => { delete f.isDefaultNg; });
}

function billFormatFor(mode) {
  const fmts = state.billFormats || [];
  if (mode === 'nongst') return fmts.find(f => f.isDefaultNg && f.mode !== 'gst') || fmts.find(f => f.mode !== 'gst') || null;
  return fmts.find(f => f.isDefaultGst && f.mode !== 'nongst') || fmts.find(f => f.mode !== 'nongst') || null;
}

function billFormatById(id) {
  return (state.billFormats || []).find(f => f.id === id) || null;
}

function seedState() {
  state.products = [
    { id: 'p-steel', name: 'Steel Rod 12mm', sku: 'STL-0001', category: 'Raw Material', unitPrice: 85, quantity: 42, lowStockThreshold: 10, createdAt: new Date().toISOString() },
    { id: 'p-copper', name: 'Copper Wire 1.5mm', sku: 'CUW-0002', category: 'Raw Material', unitPrice: 220, quantity: 18, lowStockThreshold: 8, createdAt: new Date().toISOString() },
    { id: 'p-brass', name: 'Brass Nut M8', sku: 'BRN-0044', category: 'Hardware', unitPrice: 12, quantity: 5, lowStockThreshold: 20, createdAt: new Date().toISOString() },
    { id: 'p-pvc', name: 'PVC Pipe 40mm', sku: 'PLS-0099', category: 'Raw Material', unitPrice: 45, quantity: 27, lowStockThreshold: 10, createdAt: new Date().toISOString() },
    { id: 'p-oil', name: 'Engine Oil 15W-40', sku: 'OIL-0007', category: 'Automotive Fluids', unitPrice: 320, quantity: 12, lowStockThreshold: 6, partNumber: 'OEM-OIL-15W40', brand: 'Castrol', vehicleCompatibility: '2 Wheeler / 4 Wheeler', createdAt: new Date().toISOString() },
    { id: 'p-batt', name: 'Bike Battery 12V', sku: 'BAT-0011', category: 'Automotive Electrical', unitPrice: 1450, quantity: 6, lowStockThreshold: 3, partNumber: 'AC-BAT-12V', brand: 'Exide', vehicleCompatibility: '2 Wheeler', createdAt: new Date().toISOString() },
  ];
  state.serials = [
    { id: 's1', productId: 'p-steel', serialNumber: 'SN-2401', status: 'in_stock' },
    { id: 's2', productId: 'p-steel', serialNumber: 'SN-2402', status: 'in_stock' },
    { id: 's3', productId: 'p-steel', serialNumber: 'SN-2403', status: 'sold' },
    { id: 's4', productId: 'p-copper', serialNumber: 'SN-5510', status: 'in_stock' },
    { id: 's5', productId: 'p-copper', serialNumber: 'SN-5511', status: 'in_stock' },
    { id: 's6', productId: 'p-copper', serialNumber: 'SN-5512', status: 'damaged' },
  ];
  state.transactions = [
    { id: 't1', type: 'add', productId: 'p-steel', productName: 'Steel Rod 12mm', quantity: 20, serialNumbers: [], source: 'manual', note: '', date: new Date(Date.now() - 86400000 * 2).toISOString() },
    { id: 't2', type: 'add', productId: 'p-steel', productName: 'Steel Rod 12mm', quantity: 22, serialNumbers: ['SN-2401', 'SN-2402'], source: 'bill', note: 'Bill #INV-1042', date: new Date(Date.now() - 86400000).toISOString() },
    { id: 't3', type: 'deduct', productId: 'p-steel', productName: 'Steel Rod 12mm', quantity: 1, serialNumbers: ['SN-2403'], source: 'manual', note: 'Sale', date: new Date(Date.now() - 3600000 * 5).toISOString() },
  ];
  state.parties = [
    { id: 'c1', type: 'customer', name: 'Ramesh Auto Works', phone: '98765 43210', gst: '27ABCA1234C1Z5', vehicleReg: 'MH12AB1234', vehicleModel: 'Maruti Swift Dzire', address: '12, Industrial Estate, Pune' },
    { id: 's1', type: 'supplier', name: 'ABC Spares Pvt Ltd', phone: '91234 56789', gst: '27AABCU9603R1ZM', address: '45, Warehouse Road, Mumbai' },
  ];
  state.invoices = [
    { id: 'inv1', invoiceNo: 'INV-0001', customerId: 'c1', customerName: 'Ramesh Auto Works', date: new Date(Date.now() - 86400000 * 3).toISOString(), items: [{ productId: 'p-steel', name: 'Steel Rod 12mm', qty: 2, unitPrice: 85, gstRate: 18, discount: 0 }], subtotal: 170, gst: 30.6, discountTotal: 0, total: 200.6, status: 'paid', paymentId: 'pay1' },
  ];
  state.payments = [
    { id: 'pay1', partyType: 'customer', partyId: 'c1', invoiceId: 'inv1', amount: 200.6, method: 'UPI', date: new Date(Date.now() - 86400000 * 2).toISOString(), note: 'Invoice INV-0001' },
  ];
  state.purchases = [
    { id: 'pur1', purchaseNo: 'PUR-0001', supplierId: 's1', supplierName: 'ABC Spares Pvt Ltd', date: new Date(Date.now() - 86400000 * 4).toISOString(), items: [{ productId: 'p-oil', name: 'Engine Oil 15W-40', qty: 4, unitCost: 240 }, { productId: 'p-batt', name: 'Bike Battery 12V', qty: 3, unitCost: 1100 }], total: 4260, note: 'First purchase' },
  ];
  state.billFormats = [];
}
loadState();

/* ---------------- navigation, deep links & error-bounded render ---------------- */
function setPage(page, fromHash) {
  if (!PAGE_TITLES[page]) page = 'dashboard';
  // Preserve scroll position of page we're leaving
  try { pageScrollPos[currentPage] = window.scrollY || 0; } catch (e) {}
  currentPage = page;
  if (!fromHash && typeof window !== 'undefined' && window.location) {
    const targetHash = '#' + page;
    if (window.location.hash !== targetHash) {
      try { history.pushState(null, '', targetHash); } catch (e) { window.location.hash = targetHash; }
    }
  }
  const SIDE_ACT = 'nav-' + page;
  document.querySelectorAll('.sidebar .nav-item').forEach(b => b.classList.toggle('active', b.dataset.action === SIDE_ACT));
  const MOBILE_ACTIVE = { dashboard: 'nav-dashboard', stock: 'nav-stock', add: 'goto-add-bill', deduct: 'goto-add-bill', billing: 'nav-billing', more: 'nav-more' };
  const target = MOBILE_ACTIVE[page] || 'nav-more';
  document.querySelectorAll('.bn-item').forEach(b => b.classList.toggle('active', b.dataset.action === target));
  const [title, sub] = PAGE_TITLES[page] || PAGE_TITLES.dashboard;
  document.getElementById('page-title').textContent = title;
  document.getElementById('page-sub').textContent = sub;
  render();
  // Restore scroll position cleanly
  try { window.scrollTo({ top: pageScrollPos[page] || 0 }); } catch (e) {}
}

function render() {
  const t0 = Date.now();
  closeQuickSheet();
  updateSidebarBadges();
  applyCompactFlag();
  const host = document.getElementById('page');
  let html = '';
  try {
    switch (currentPage) {
      case 'dashboard': html = renderDashboard(); break;
      case 'stock': html = renderStock(); break;
      case 'add': html = renderAddStock(); break;
      case 'deduct': html = renderDeduct(); break;
      case 'purchases': html = renderPurchases(); break;
      case 'billing': html = renderBilling(); break;
      case 'returns': html = renderReturns(); break;
      case 'profit': html = renderProfit(); break;
      case 'serials': html = renderSerials(); break;
      case 'parties': html = renderParties(); break;
      case 'transactions': html = renderTransactions(); break;
      case 'sync': html = renderSync(); break;
      case 'settings': html = renderSettings(); break;
      case 'more': html = renderMore(); break;
    }
    host.innerHTML = html;
    if (window.SF && SF.recordLatency) SF.recordLatency('render', Date.now() - t0);
  } catch (err) {
    if (window.SF && SF.logEvent) SF.logEvent('error', 'render_exception', { page: currentPage, msg: String(err && err.message ? err.message : err) });
    host.innerHTML = `<div class="error-card">
      <h3 style="margin:0 0 6px;justify-content:center">Something went wrong rendering this screen</h3>
      <p style="margin:0 0 14px;font-size:13px">${esc(err && err.message ? err.message : 'Unexpected UI error')}</p>
      <div style="display:flex;gap:8px;justify-content:center">
        <button class="btn btn-primary btn-sm" data-action="retry-render">Retry</button>
        <button class="btn btn-sm" data-action="nav-dashboard">Go to Overview</button>
      </div>
    </div>`;
  }
}

/* ---------------- quick-create sheet ---------------- */
function openQuickSheet() { document.getElementById('quick-sheet').removeAttribute('hidden'); }
function closeQuickSheet() { const s = document.getElementById('quick-sheet'); if (s) s.setAttribute('hidden', ''); }

/* ---------------- success popup ---------------- */
let successTimer = null;
function showSuccess(title, sub, viewAction) {
  let ov = document.getElementById('success-pop');
  if (!ov) {
    ov = document.createElement('div');
    ov.id = 'success-pop';
    ov.className = 'success-overlay';
    document.body.appendChild(ov);
  }
  const viewBtn = viewAction ? `<button type="button" class="btn" data-action="success-view" data-view="${viewAction}">See it →</button>` : '';
  ov.innerHTML = `<div class="success-card">
    <div class="success-check">✓</div>
    <h3>${esc(title)}</h3>
    <p>${esc(sub || '')}</p>
    <div class="row-actions">
      ${viewBtn}
      <button type="button" class="btn btn-primary" data-action="success-close">Nice!</button>
    </div>
  </div>`;
  ov.removeAttribute('hidden');
  if (successTimer) clearTimeout(successTimer);
  successTimer = setTimeout(function () { closeSuccess(); }, 3200);
}
function closeSuccess() {
  const ov = document.getElementById('success-pop');
  if (ov) ov.setAttribute('hidden', '');
  if (successTimer) { clearTimeout(successTimer); successTimer = null; }
}

/* ---------------- "just added" tracking ---------------- */
const justAddedIds = new Set();
function markJustAdded(txId) { justAddedIds.add(txId); if (justAddedIds.size > 8) justAddedIds.delete(justAddedIds.values().next().value); }

function topbarActions(page) {
  let btn = '';
  if (page === 'stock') btn = `<button class="btn btn-primary" data-action="product-new">✚ New Product</button>`;
  if (page === 'billing') btn = pageBtnBilling();
  if (page === 'purchases') btn = `<button class="btn btn-primary" data-action="goto-purchase">📥 New Purchase</button>`;
  return btn;
}
function setTopbarActions(html) { document.getElementById('topbar-actions').innerHTML = html; }

/* ---------------- dashboard ---------------- */
function quickActionsHtml() {
  return `<div class="qa-grid">
    <button class="qa-tile" data-action="goto-invoice"><span class="qa-ic">🧾</span><span>New Invoice</span></button>
    <button class="qa-tile" data-action="goto-purchase"><span class="qa-ic">📥</span><span>New Purchase</span></button>
    <button class="qa-tile" data-action="nav-add"><span class="qa-ic">➕</span><span>Add Stock</span></button>
    <button class="qa-tile" data-action="nav-deduct"><span class="qa-ic">➖</span><span>Deduct Stock</span></button>
    <button class="qa-tile" data-action="party-add"><span class="qa-ic">👥</span><span>Add Party</span></button>
    <button class="qa-tile" data-action="pay-quick"><span class="qa-ic">💳</span><span>Payment</span></button>
    <button class="qa-tile" data-action="nav-returns"><span class="qa-ic">↩️</span><span>Sales Return</span></button>
    <button class="qa-tile" data-action="nav-profit"><span class="qa-ic">📈</span><span>Profit</span></button>
  </div>`;
}

/* ---------------- Hackathon Analytics: 7-Day Movement SVG + Smart Reorder Forecast + Barcode Labels ---------------- */
function computeReorderForecasts() {
  const now = Date.now();
  const windowDays = 14;
  const cutoff = now - windowDays * 86400000;
  const outByProd = {};
  (state.transactions || []).forEach(t => {
    if (!t || t.undone || t.type !== 'deduct') return;
    const ts = new Date(t.date).getTime();
    if (isFinite(ts) && ts >= cutoff) {
      outByProd[t.productId] = (outByProd[t.productId] || 0) + num(t.quantity);
    }
  });
  return state.products
    .map(p => {
      const qty = Math.max(0, num(p.quantity));
      const th = Math.max(1, num(p.lowStockThreshold) || getLowStockDefault());
      const sold14 = outByProd[p.id] || 0;
      const dailyBurn = sold14 > 0 ? +(sold14 / windowDays).toFixed(2) : 0;
      const daysLeft = dailyBurn > 0 ? Math.floor(qty / dailyBurn) : (qty <= 0 ? 0 : (qty <= th ? 7 : 999));
      const targetQty = Math.max(Math.ceil(dailyBurn * 21), Math.ceil(th * 2.5));
      const reorderQty = Math.max(0, targetQty - qty);
      const urgent = qty <= th || (dailyBurn > 0 && daysLeft <= 10);
      return { product: p, qty, th, sold14, dailyBurn, daysLeft, reorderQty, urgent };
    })
    .filter(x => x.urgent && x.reorderQty > 0)
    .sort((a, b) => a.daysLeft - b.daysLeft || a.qty - b.qty);
}

function renderMovementChartSvg() {
  const days = [];
  const today = new Date();
  for (let i = 6; i >= 0; i--) {
    const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - i);
    const key = d.toISOString().slice(0, 10);
    const label = d.toLocaleDateString(getLocale(), { weekday: 'short' });
    days.push({ key, label, add: 0, deduct: 0 });
  }
  const byKey = {};
  days.forEach(d => { byKey[d.key] = d; });
  (state.transactions || []).forEach(t => {
    if (!t || t.undone) return;
    const k = String(t.date || '').slice(0, 10);
    if (!byKey[k]) return;
    if (t.type === 'add' || t.type === 'return') byKey[k].add += num(t.quantity);
    else if (t.type === 'deduct') byKey[k].deduct += num(t.quantity);
  });
  const maxVal = Math.max(5, ...days.map(d => Math.max(d.add, d.deduct)));
  const W = 520, H = 148, padB = 24, padT = 14, chartH = H - padB - padT;
  const groupW = W / 7;
  const bars = days.map((d, idx) => {
    const cx = idx * groupW + groupW / 2;
    const hAdd = Math.max(d.add > 0 ? 4 : 0, Math.round((d.add / maxVal) * chartH));
    const hDed = Math.max(d.deduct > 0 ? 4 : 0, Math.round((d.deduct / maxVal) * chartH));
    const yAdd = padT + chartH - hAdd;
    const yDed = padT + chartH - hDed;
    return `<g>
      <rect x="${(cx - 14).toFixed(1)}" y="${yAdd}" width="12" height="${hAdd}" rx="3" fill="var(--success)"><title>${d.label}: +${d.add} Stock In</title></rect>
      <rect x="${(cx + 2).toFixed(1)}" y="${yDed}" width="12" height="${hDed}" rx="3" fill="var(--danger)" opacity="0.85"><title>${d.label}: -${d.deduct} Stock Out</title></rect>
      <text x="${cx.toFixed(1)}" y="${H - 6}" text-anchor="middle" font-size="11" fill="var(--muted)" font-family="inherit">${esc(d.label)}</text>
    </g>`;
  }).join('');
  return `<svg viewBox="0 0 ${W} ${H}" class="move-svg" role="img" aria-label="7-day stock movement chart">
    <line x1="0" y1="${padT + chartH}" x2="${W}" y2="${padT + chartH}" stroke="var(--border)" stroke-width="1"/>
    <line x1="0" y1="${padT + chartH / 2}" x2="${W}" y2="${padT + chartH / 2}" stroke="var(--border)" stroke-dasharray="3 3" stroke-width="1"/>
    ${bars}
  </svg>`;
}

function openAutoPurchaseOrder() {
  const recs = computeReorderForecasts();
  if (!recs.length) { toast('All products are well-stocked — nothing urgent to reorder', 'info'); return; }
  openPurchaseModal();
  purchaseLines = recs.slice(0, 12).map(r => ({
    productId: r.product.id,
    qty: r.reorderQty,
    unitCost: num(r.product.costPrice) || num(r.product.unitPrice) || 0,
  }));
  const noteEl = document.getElementById('pur-note');
  if (noteEl) noteEl.value = 'Auto-generated from Smart Reorder Forecast';
  renderPurchaseLines();
  computePurchaseTotals();
  toast(`Pre-filled Purchase Order for ${purchaseLines.length} urgent item(s) — pick a supplier & save`, 'success');
}

function copyWhatsAppReorder() {
  const recs = computeReorderForecasts();
  if (!recs.length) { toast('No urgent items to reorder right now', 'info'); return; }
  const lines = [
    '*StockFlow Purchase Order Request*',
    'Date: ' + new Date().toLocaleDateString(getLocale()),
    '',
  ].concat(recs.map((r, i) => `${i + 1}. ${r.product.name} (${r.product.sku || 'N/A'}) — Order *${r.reorderQty} units* (current stock: ${r.qty})`));
  const text = lines.join('\n');
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text).then(() => toast('Supplier WhatsApp order copied to clipboard', 'success')).catch(() => toast('Could not copy automatically', 'error'));
  } else {
    toast('Order list ready (' + recs.length + ' items)', 'info');
  }
}

/* Pure-JS Code-39 SVG Barcode Generator (works 100% offline, printable) */
const CODE39 = {
  '0':'nnnwwnwnn','1':'wnnwnnnnw','2':'nnwwnnnnw','3':'wnwwnnnnn','4':'nnnwwnnnw','5':'wnnwwnnnn','6':'nnwwwnnnn','7':'nnnwnnwnw','8':'wnnwnnwnn','9':'nnwwnnwnn',
  'A':'wnnnnwnnw','B':'nnwnnwnnw','C':'wnwnnwnnn','D':'nnnnwwnnw','E':'wnnnwwnnn','F':'nnwnwwnnn','G':'nnnnnwwnw','H':'wnnnnwwnn','I':'nnwnnwwnn','J':'nnnnwwwnn',
  'K':'wnnnnnnww','L':'nnwnnnnww','M':'wnwnnnnwn','N':'nnnnwnnww','O':'wnnnwnnwn','P':'nnwnwnnwn','Q':'nnnnnnwww','R':'wnnnnnwwn','S':'nnwnnnwwn','T':'nnnnwnwwn',
  'U':'wwnnnnnnw','V':'nwwnnnnnw','W':'wwwnnnnnn','X':'nwnnwnnnw','Y':'wwnnwnnnn','Z':'nwwnwnnnn','-':'nwnnnnwnw','.':'wwnnnnwnn',' ':'nwwnnnwnn','*':'nwnnwnwnn',
};
function barcodeSvg(code) {
  const clean = ('*' + String(code || 'SKU001').toUpperCase().replace(/[^A-Z0-9\-. ]/g, '').slice(0, 18) + '*');
  let x = 4;
  const rects = [];
  for (let c = 0; c < clean.length; c++) {
    const pat = CODE39[clean[c]] || CODE39[' '];
    for (let i = 0; i < 9; i++) {
      const w = pat[i] === 'w' ? 3 : 1;
      if (i % 2 === 0) rects.push(`<rect x="${x}" y="2" width="${w}" height="38" fill="#111"/>`);
      x += w;
    }
    x += 2;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${x + 4} 42" style="width:100%;max-width:210px;height:42px">${rects.join('')}</svg>`;
}

function printBarcodeLabels(products) {
  if (!products || !products.length) { toast('No products selected for labels', 'error'); return; }
  const pa = document.getElementById('print-area');
  if (!pa) return;
  pa.innerHTML = `<div style="font-family:Inter,Arial,sans-serif;padding:16px">
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px;border-bottom:1px solid #ddd;padding-bottom:8px">
      <strong>StockFlow Printable Shelf &amp; Barcode Labels (${products.length})</strong>
      <span style="font-size:12px;color:#555">${new Date().toLocaleDateString(getLocale())}</span>
    </div>
    <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:12px">
      ${products.map(p => `<div style="border:1.5px solid #222;border-radius:8px;padding:10px;text-align:center;break-inside:avoid">
        <div style="font-weight:700;font-size:13px;margin-bottom:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(p.name)}</div>
        <div style="font-size:11px;color:#555;margin-bottom:6px">${esc(p.category || 'General')} · <strong>${fmtMoney(p.unitPrice)}</strong></div>
        ${barcodeSvg(p.barcode || p.sku || p.id)}
        <div style="font-family:monospace;font-size:11px;font-weight:700;margin-top:3px">${esc(p.barcode || p.sku || p.id)}</div>
      </div>`).join('')}
    </div>
  </div>`;
  pa.classList.remove('hidden');
  window.print();
  setTimeout(() => { pa.classList.add('hidden'); pa.innerHTML = ''; }, 1000);
}

/* 1-Click Realistic Demo Store Loader for ANY Shop Type (Kirana, Hardware, Cotton & Textile) */
function loadShopDemo(shopType, skipConfirm) {
  const type = SHOP_PROFILES[shopType] ? shopType : 'hardware';
  const prof = SHOP_PROFILES[type];
  const run = function () {
    const dayAgo = d => new Date(Date.now() - d * 86400000).toISOString();
    state.settings = Object.assign({}, state.settings || {}, { shopType: type });
    if (type === 'kirana') {
      state.products = [
        { id: 'k-1', name: 'Tata Sampann Toor Dal 1kg', sku: 'KR-DAL01', category: 'Pulses & Grains', unit: 'kg', unitPrice: 175, costPrice: 142, quantity: 34.5, lowStockThreshold: 10, brand: 'Tata Sampann', barcode: '8904043901015', createdAt: dayAgo(25) },
        { id: 'k-2', name: 'Aashirvaad Shudh Chakki Atta 10kg', sku: 'KR-ATT10', category: 'Flour & Atta', unit: 'bag', unitPrice: 445, costPrice: 385, quantity: 18, lowStockThreshold: 8, brand: 'ITC', barcode: '8901725121013', createdAt: dayAgo(25) },
        { id: 'k-3', name: 'Fortune Kachi Ghani Mustard Oil 1L', sku: 'KR-OIL01', category: 'Edible Oils', unit: 'ltr', unitPrice: 168, costPrice: 142, quantity: 42, lowStockThreshold: 12, brand: 'Fortune', barcode: '8906007280121', createdAt: dayAgo(22) },
        { id: 'k-4', name: 'India Gate Basmati Rice Classic', sku: 'KR-RIC05', category: 'Pulses & Grains', unit: 'kg', unitPrice: 138, costPrice: 112, quantity: 62.5, lowStockThreshold: 15, brand: 'India Gate', barcode: '8901512910052', createdAt: dayAgo(20) },
        { id: 'k-5', name: 'Loose Refined Sugar (Cheeni)', sku: 'KR-SUG01', category: 'Essentials', unit: 'kg', unitPrice: 46, costPrice: 39, quantity: 8.5, lowStockThreshold: 15, brand: 'Local Mill', barcode: 'KR-SUG01', createdAt: dayAgo(18) },
        { id: 'k-6', name: 'Amul Pasteurised Butter 500g', sku: 'KR-BUT05', category: 'Dairy', unit: 'pkt', unitPrice: 285, costPrice: 252, quantity: 4, lowStockThreshold: 6, brand: 'Amul', barcode: '8901262010023', createdAt: dayAgo(15) },
        { id: 'k-7', name: 'Tata Tea Gold 500g Pack', sku: 'KR-TEA05', category: 'Beverages', unit: 'pkt', unitPrice: 310, costPrice: 262, quantity: 22, lowStockThreshold: 8, brand: 'Tata Tea', barcode: '8901052002504', createdAt: dayAgo(14) },
        { id: 'k-8', name: 'Surf Excel Easy Wash 1kg', sku: 'KR-DET01', category: 'Home Care', unit: 'pkt', unitPrice: 142, costPrice: 118, quantity: 0, lowStockThreshold: 10, brand: 'HUL', barcode: '8901030865015', createdAt: dayAgo(12) },
      ];
      state.parties = [
        { id: 'c-1', type: 'customer', name: 'Verma Family Provision Account', phone: '98101 22334', gst: '', address: 'Sector 14, Main Market' },
        { id: 's-1', type: 'supplier', name: 'Bansal FMCG & Grain Mandi', phone: '98220 11223', gst: '07AABCB4412D1Z2', address: 'Naya Bazar Wholesale Yard' },
      ];
      state.invoices = [
        { id: 'inv-k1', mode: 'nongst', invoiceNo: 'NG-2001', customerId: 'c-1', customerName: 'Verma Family Provision Account', date: dayAgo(1), items: [{ productId: 'k-1', name: 'Tata Sampann Toor Dal 1kg', qty: 2.5, unitPrice: 175, gstRate: 0, discount: 0 }, { productId: 'k-5', name: 'Loose Refined Sugar (Cheeni)', qty: 5, unitPrice: 46, gstRate: 0, discount: 0 }], subtotal: 667.5, gst: 0, discountTotal: 0, total: 667.5, status: 'paid' },
      ];
      state.purchases = [
        { id: 'pur-k1', purchaseNo: 'PUR-101', supplierId: 's-1', supplierName: 'Bansal FMCG & Grain Mandi', date: dayAgo(3), items: [{ productId: 'k-1', name: 'Tata Sampann Toor Dal 1kg', qty: 40, unitCost: 142 }, { productId: 'k-4', name: 'India Gate Basmati Rice Classic', qty: 75, unitCost: 112 }], total: 14080, note: 'Weekly Mandi Restock' },
      ];
      state.payments = [{ id: 'pay-k1', partyType: 'customer', partyId: 'c-1', invoiceId: 'inv-k1', amount: 667.5, method: 'UPI', date: dayAgo(1), note: 'Bill NG-2001' }];
      state.serials = []; state.returns = []; state.manualSales = [];
      state.transactions = [
        { id: 'tx-k1', batchId: 'b-k1', type: 'deduct', productId: 'k-1', productName: 'Tata Sampann Toor Dal 1kg', quantity: 2.5, serialNumbers: [], source: 'invoice', note: 'Sale · NG-2001', date: dayAgo(1) },
        { id: 'tx-k2', batchId: 'b-k1', type: 'deduct', productId: 'k-5', productName: 'Loose Refined Sugar (Cheeni)', quantity: 5, serialNumbers: [], source: 'invoice', note: 'Sale · NG-2001', date: dayAgo(1) },
        { id: 'tx-k3', batchId: 'b-k2', type: 'add', productId: 'k-1', productName: 'Tata Sampann Toor Dal 1kg', quantity: 40, serialNumbers: [], source: 'purchase', note: 'Purchase · PUR-101', date: dayAgo(3) },
        { id: 'tx-k4', batchId: 'b-k2', type: 'add', productId: 'k-4', productName: 'India Gate Basmati Rice Classic', quantity: 75, serialNumbers: [], source: 'purchase', note: 'Purchase · PUR-101', date: dayAgo(3) },
      ];
    } else if (type === 'cotton') {
      state.products = [
        { id: 'ct-1', name: 'Pure Cotton Poplin White 60x60 120gsm', sku: 'CT-POP60', category: 'Cotton Fabrics', unit: 'mtr', unitPrice: 145, costPrice: 108, quantity: 245.5, lowStockThreshold: 50, brand: 'Arvind Mills', barcode: 'CTPOP60W', createdAt: dayAgo(28) },
        { id: 'ct-2', name: 'Cambric Cotton Printed 44in 110gsm', sku: 'CT-CAM44', category: 'Cotton Fabrics', unit: 'mtr', unitPrice: 165, costPrice: 122, quantity: 118.25, lowStockThreshold: 40, brand: 'Raymond Textile', barcode: 'CTCAM44P', createdAt: dayAgo(25) },
        { id: 'ct-3', name: 'Raw Cotton Shankar-6 Grade A', sku: 'CT-RAW06', category: 'Raw Cotton', unit: 'bale', unitPrice: 28500, costPrice: 25200, quantity: 6, lowStockThreshold: 4, brand: 'Gujarat Ginning', barcode: 'CTRAW06A', createdAt: dayAgo(24) },
        { id: 'ct-4', name: 'Combed Cotton Yarn 40s Count', sku: 'CT-YRN40', category: 'Cotton Yarn', unit: 'kg', unitPrice: 315, costPrice: 268, quantity: 84.5, lowStockThreshold: 25, brand: 'Vardhman', barcode: 'CTYRN40S', createdAt: dayAgo(20) },
        { id: 'ct-5', name: 'Combed Cotton Yarn 60s Count', sku: 'CT-YRN60', category: 'Cotton Yarn', unit: 'kg', unitPrice: 395, costPrice: 340, quantity: 12, lowStockThreshold: 20, brand: 'Vardhman', barcode: 'CTYRN60S', createdAt: dayAgo(18) },
        { id: 'ct-6', name: 'Muslin Malmal Bleach Thaan (20m)', sku: 'CT-MAL20', category: 'Thaan & Rolls', unit: 'thaan', unitPrice: 1950, costPrice: 1520, quantity: 14, lowStockThreshold: 5, brand: 'Surat Looms', barcode: 'CTMAL20T', createdAt: dayAgo(16) },
        { id: 'ct-7', name: 'Handloom Khadi Natural 150gsm', sku: 'CT-KHD15', category: 'Khadi & Linen', unit: 'mtr', unitPrice: 230, costPrice: 175, quantity: 36.75, lowStockThreshold: 20, brand: 'Khadi Gramodyog', barcode: 'CTKHD150', createdAt: dayAgo(14) },
        { id: 'ct-8', name: 'Mercerized Sewing Thread Cone 5000m', sku: 'CT-THR05', category: 'Accessories', unit: 'cone', unitPrice: 95, costPrice: 68, quantity: 0, lowStockThreshold: 15, brand: 'Coats', barcode: 'CTTHR500', createdAt: dayAgo(12) },
      ];
      state.parties = [
        { id: 'c-1', type: 'customer', name: 'Mehta Garments & Boutique', phone: '98250 66771', gst: '24AABCM7721E1Z4', address: 'Ring Road Textile Market, Surat' },
        { id: 's-1', type: 'supplier', name: 'Ahmedabad Cotton Spinning Mills', phone: '98980 44112', gst: '24AAACA9012B1Z9', address: 'Naroda GIDC, Ahmedabad' },
      ];
      state.invoices = [
        { id: 'inv-ct1', mode: 'gst', invoiceNo: 'GST-3001', customerId: 'c-1', customerName: 'Mehta Garments & Boutique', date: dayAgo(1), items: [{ productId: 'ct-1', name: 'Pure Cotton Poplin White 60x60 120gsm', qty: 42.5, unitPrice: 145, gstRate: 5, discount: 0 }, { productId: 'ct-4', name: 'Combed Cotton Yarn 40s Count', qty: 15.5, unitPrice: 315, gstRate: 5, discount: 0 }], subtotal: 11045, gst: 552.25, discountTotal: 0, total: 11597.25, status: 'paid' },
      ];
      state.purchases = [
        { id: 'pur-ct1', purchaseNo: 'PUR-301', supplierId: 's-1', supplierName: 'Ahmedabad Cotton Spinning Mills', date: dayAgo(4), items: [{ productId: 'ct-1', name: 'Pure Cotton Poplin White 60x60 120gsm', qty: 300, unitCost: 108 }, { productId: 'ct-3', name: 'Raw Cotton Shankar-6 Grade A', qty: 8, unitCost: 25200 }], total: 234000, note: 'Mill Lot Dispatch #88' },
      ];
      state.payments = [{ id: 'pay-ct1', partyType: 'customer', partyId: 'c-1', invoiceId: 'inv-ct1', amount: 11597.25, method: 'Bank Transfer', date: dayAgo(1), note: 'GST-3001' }];
      state.serials = []; state.returns = []; state.manualSales = [];
      state.transactions = [
        { id: 'tx-ct1', batchId: 'b-ct1', type: 'deduct', productId: 'ct-1', productName: 'Pure Cotton Poplin White 60x60 120gsm', quantity: 42.5, serialNumbers: [], source: 'invoice', note: 'Sale · GST-3001', date: dayAgo(1) },
        { id: 'tx-ct2', batchId: 'b-ct1', type: 'deduct', productId: 'ct-4', productName: 'Combed Cotton Yarn 40s Count', quantity: 15.5, serialNumbers: [], source: 'invoice', note: 'Sale · GST-3001', date: dayAgo(1) },
        { id: 'tx-ct3', batchId: 'b-ct2', type: 'add', productId: 'ct-1', productName: 'Pure Cotton Poplin White 60x60 120gsm', quantity: 300, serialNumbers: [], source: 'purchase', note: 'Purchase · PUR-301', date: dayAgo(4) },
      ];
    } else {
      state.products = [
        { id: 'p-1', name: 'Solar Floodlight 50W IP66', sku: 'LT-5010', category: 'Lighting', unit: 'pcs', unitPrice: 1250, costPrice: 890, quantity: 6, lowStockThreshold: 10, brand: 'Syska', barcode: 'LT5010', createdAt: dayAgo(30) },
        { id: 'p-2', name: 'LED Panel Light 18W Cool White', sku: 'LT-1804', category: 'Lighting', unit: 'pcs', unitPrice: 380, costPrice: 245, quantity: 44, lowStockThreshold: 15, brand: 'Philips', barcode: 'LT1804', createdAt: dayAgo(30) },
        { id: 'p-3', name: 'Copper Wire 2.5mm FR (90m)', sku: 'EL-2501', category: 'Electrical', unit: 'coil', unitPrice: 1850, costPrice: 1420, quantity: 4, lowStockThreshold: 8, brand: 'Havells', barcode: 'EL2501', createdAt: dayAgo(28) },
        { id: 'p-4', name: 'Modular Switch 16A Heavy Duty', sku: 'EL-1612', category: 'Electrical', unit: 'pcs', unitPrice: 95, costPrice: 58, quantity: 128, lowStockThreshold: 30, brand: 'Anchor', barcode: 'EL1612', createdAt: dayAgo(25) },
        { id: 'p-5', name: 'Hydraulic Floor Jack 2 Ton', sku: 'TL-2002', category: 'Tools', unit: 'pcs', unitPrice: 2450, costPrice: 1780, quantity: 3, lowStockThreshold: 5, brand: 'Bosch', barcode: 'TL2002', createdAt: dayAgo(22) },
        { id: 'p-6', name: 'Digital Clamp Multimeter', sku: 'TL-4409', category: 'Tools', unit: 'pcs', unitPrice: 1650, costPrice: 1120, quantity: 11, lowStockThreshold: 5, brand: 'Fluke', barcode: 'TL4409', createdAt: dayAgo(20) },
        { id: 'p-7', name: 'Portland Cement 50kg OPC', sku: 'HW-5050', category: 'Hardware', unit: 'bag', unitPrice: 410, costPrice: 345, quantity: 26, lowStockThreshold: 15, brand: 'UltraTech', barcode: 'HW5050', createdAt: dayAgo(18) },
        { id: 'p-8', name: 'Silicone Sealant Clear 300ml', sku: 'HW-3008', category: 'Hardware', unit: 'tube', unitPrice: 280, costPrice: 185, quantity: 19, lowStockThreshold: 10, brand: 'Dow', barcode: 'HW3008', createdAt: dayAgo(16) },
        { id: 'p-9', name: 'PVC Pressure Pipe 2in (10ft)', sku: 'PL-2010', category: 'Plumbing', unit: 'pcs', unitPrice: 260, costPrice: 175, quantity: 0, lowStockThreshold: 10, brand: 'Astral', barcode: 'PL2010', createdAt: dayAgo(15) },
        { id: 'p-10', name: 'Brass Gate Valve 1 Inch', sku: 'PL-1007', category: 'Plumbing', unit: 'pcs', unitPrice: 460, costPrice: 310, quantity: 16, lowStockThreshold: 6, brand: 'Jaquar', barcode: 'PL1007', createdAt: dayAgo(14) },
        { id: 'p-11', name: 'Ethernet Cable Cat6 10m', sku: 'NT-6010', category: 'Networking', unit: 'roll', unitPrice: 350, costPrice: 210, quantity: 22, lowStockThreshold: 8, brand: 'D-Link', barcode: 'NT6010', createdAt: dayAgo(12) },
        { id: 'p-12', name: 'Thermal Receipt Roll 80mm', sku: 'OF-8080', category: 'Office', unit: 'roll', unitPrice: 65, costPrice: 38, quantity: 55, lowStockThreshold: 20, brand: 'Epson', barcode: 'OF8080', createdAt: dayAgo(10) },
      ];
      state.parties = [
        { id: 'c-1', type: 'customer', name: 'Sharma Electricals & Contractors', phone: '98201 44510', gst: '27AABCS1429B1ZB', address: '18 Industrial Estate, Pune' },
        { id: 'c-2', type: 'customer', name: 'Metro Builders Pvt Ltd', phone: '98112 77890', gst: '27AAECM8821K1Z9', address: '42 Ring Road, Mumbai' },
        { id: 's-1', type: 'supplier', name: 'Apex Industrial Distributors', phone: '91234 56789', gst: '27AABCA9603R1ZM', address: '104 MIDC Warehouse, Thane' },
        { id: 's-2', type: 'supplier', name: 'National Hardware Wholesale', phone: '93456 78120', gst: '27AAACN4412P1Z4', address: '77 Loha Mandi, Nashik' },
      ];
      state.serials = [
        { id: 'sr-1', productId: 'p-5', serialNumber: 'BSH-2T-0091', status: 'in_stock' },
        { id: 'sr-2', productId: 'p-5', serialNumber: 'BSH-2T-0092', status: 'in_stock' },
        { id: 'sr-3', productId: 'p-5', serialNumber: 'BSH-2T-0093', status: 'sold' },
        { id: 'sr-4', productId: 'p-6', serialNumber: 'FLK-CM-441', status: 'in_stock' },
      ];
      state.invoices = [
        { id: 'inv-d1', mode: 'gst', invoiceNo: 'GST-1001', customerId: 'c-1', customerName: 'Sharma Electricals & Contractors', date: dayAgo(4), items: [{ productId: 'p-1', name: 'Solar Floodlight 50W IP66', qty: 6, unitPrice: 1250, gstRate: 18, discount: 0 }, { productId: 'p-3', name: 'Copper Wire 2.5mm FR (90m)', qty: 4, unitPrice: 1850, gstRate: 18, discount: 0 }], subtotal: 14900, gst: 2682, discountTotal: 0, total: 17582, status: 'paid' },
        { id: 'inv-d2', mode: 'gst', invoiceNo: 'GST-1002', customerId: 'c-2', customerName: 'Metro Builders Pvt Ltd', date: dayAgo(1), items: [{ productId: 'p-7', name: 'Portland Cement 50kg OPC', qty: 14, unitPrice: 410, gstRate: 18, discount: 0 }, { productId: 'p-9', name: 'PVC Pressure Pipe 2in (10ft)', qty: 10, unitPrice: 260, gstRate: 18, discount: 0 }], subtotal: 8340, gst: 1501.2, discountTotal: 0, total: 9841.2, status: 'unpaid' },
        { id: 'inv-d3', mode: 'gst', invoiceNo: 'GST-1003', customerId: 'c-1', customerName: 'Sharma Electricals & Contractors', date: dayAgo(0), items: [{ productId: 'p-2', name: 'LED Panel Light 18W Cool White', qty: 8, unitPrice: 380, gstRate: 18, discount: 0 }, { productId: 'p-5', name: 'Hydraulic Floor Jack 2 Ton', qty: 2, unitPrice: 2450, gstRate: 18, discount: 0 }], subtotal: 7940, gst: 1429.2, discountTotal: 0, total: 9369.2, status: 'paid' },
      ];
      state.purchases = [
        { id: 'pur-d1', purchaseNo: 'PUR-401', supplierId: 's-1', supplierName: 'Apex Industrial Distributors', date: dayAgo(5), items: [{ productId: 'p-1', name: 'Solar Floodlight 50W IP66', qty: 12, unitCost: 890 }, { productId: 'p-3', name: 'Copper Wire 2.5mm FR (90m)', qty: 8, unitCost: 1420 }], total: 22040, note: 'Supplier stock-in' },
        { id: 'pur-d2', purchaseNo: 'PUR-402', supplierId: 's-2', supplierName: 'National Hardware Wholesale', date: dayAgo(2), items: [{ productId: 'p-7', name: 'Portland Cement 50kg OPC', qty: 40, unitCost: 345 }, { productId: 'p-8', name: 'Silicone Sealant Clear 300ml', qty: 25, unitCost: 185 }], total: 18425, note: 'Monthly replenishment' },
      ];
      state.payments = [
        { id: 'pay-d1', partyType: 'customer', partyId: 'c-1', invoiceId: 'inv-d1', amount: 17582, method: 'UPI', date: dayAgo(3), note: 'Invoice GST-1001' },
        { id: 'pay-d2', partyType: 'supplier', partyId: 's-1', invoiceId: null, amount: 15000, method: 'Bank Transfer', date: dayAgo(2), note: 'Part payment PUR-401' },
      ];
      state.returns = []; state.manualSales = [];
      state.transactions = [
        { id: 'tx-d1', batchId: 'b-d1', type: 'deduct', productId: 'p-2', productName: 'LED Panel Light 18W Cool White', quantity: 8, serialNumbers: [], source: 'invoice', note: 'Sale · GST-1003', date: dayAgo(0) },
        { id: 'tx-d2', batchId: 'b-d1', type: 'deduct', productId: 'p-5', productName: 'Hydraulic Floor Jack 2 Ton', quantity: 2, serialNumbers: ['BSH-2T-0093'], source: 'invoice', note: 'Sale · GST-1003', date: dayAgo(0) },
        { id: 'tx-d3', batchId: 'b-d2', type: 'deduct', productId: 'p-7', productName: 'Portland Cement 50kg OPC', quantity: 14, serialNumbers: [], source: 'invoice', note: 'Sale · GST-1002', date: dayAgo(1) },
        { id: 'tx-d4', batchId: 'b-d2', type: 'deduct', productId: 'p-9', productName: 'PVC Pressure Pipe 2in (10ft)', quantity: 10, serialNumbers: [], source: 'invoice', note: 'Sale · GST-1002', date: dayAgo(1) },
        { id: 'tx-d5', batchId: 'b-d3', type: 'add', productId: 'p-7', productName: 'Portland Cement 50kg OPC', quantity: 40, serialNumbers: [], source: 'purchase', note: 'Purchase · PUR-402', date: dayAgo(2) },
        { id: 'tx-d6', batchId: 'b-d3', type: 'add', productId: 'p-8', productName: 'Silicone Sealant Clear 300ml', quantity: 25, serialNumbers: [], source: 'purchase', note: 'Purchase · PUR-402', date: dayAgo(2) },
        { id: 'tx-d7', batchId: 'b-d4', type: 'deduct', productId: 'p-1', productName: 'Solar Floodlight 50W IP66', quantity: 6, serialNumbers: [], source: 'bill', note: 'Counter dispatch bill', date: dayAgo(3) },
        { id: 'tx-d8', batchId: 'b-d5', type: 'deduct', productId: 'p-3', productName: 'Copper Wire 2.5mm FR (90m)', quantity: 4, serialNumbers: [], source: 'invoice', note: 'Sale · GST-1001', date: dayAgo(4) },
        { id: 'tx-d9', batchId: 'b-d6', type: 'add', productId: 'p-1', productName: 'Solar Floodlight 50W IP66', quantity: 12, serialNumbers: [], source: 'bill', note: 'Purchase · PUR-401', date: dayAgo(5) },
        { id: 'tx-d10', batchId: 'b-d6', type: 'add', productId: 'p-3', productName: 'Copper Wire 2.5mm FR (90m)', quantity: 8, serialNumbers: [], source: 'bill', note: 'Purchase · PUR-401', date: dayAgo(5) },
      ];
    }
    (async function () {
      if (window.SF && SF.signTransaction) {
        const rev = state.transactions.slice().reverse();
        for (let i = 0; i < rev.length; i++) await SF.signTransaction(rev[i], i > 0 ? rev[i - 1] : null);
      }
      updateBrandProfile();
      saveState();
      setPage('dashboard');
      toast(`${prof.label} Demo loaded (${state.products.length} products, sales & SHA-256 audit ready)`, 'success');
    })();
  };
  if (skipConfirm || state.products.length === 0) run();
  else confirmDialog(`Load realistic ${prof.label} demo dataset? This replaces current local items.`, run);
}
function loadHackathonDemo() { loadShopDemo('hardware'); }

function renderDashboard() {
  const totalSkus = state.products.length;
  const totalUnits = state.products.reduce((s, p) => s + (p.quantity || 0), 0);
  const stockValue = state.products.reduce((s, p) => s + (p.quantity || 0) * (p.unitPrice || 0), 0);
  const outStock = state.products.filter(p => (p.quantity || 0) <= 0);
  const lowOnly = state.products.filter(p => (p.quantity || 0) > 0 && (p.quantity || 0) <= (p.lowStockThreshold || 0));
  const lowStock = state.products
    .filter(p => (p.quantity || 0) <= (p.lowStockThreshold || 0))
    .sort((a, b) => (a.quantity || 0) - (b.quantity || 0));
  const healthyCount = Math.max(0, totalSkus - outStock.length - lowOnly.length);

  const todayStr = new Date().toISOString().slice(0, 10);
  const monthStr = new Date().toISOString().slice(0, 7);
  const validInvoices = state.invoices.filter(i => i.status !== 'cancelled');
  const unpaid = validInvoices.filter(i => i.status === 'unpaid');
  const manualSales = state.manualSales || [];
  const manualToday = manualSales.filter(s => (s.date || '').slice(0, 10) === todayStr).reduce((s, x) => s + (x.amount || 0), 0);
  const manualMonth = manualSales.filter(s => (s.date || '').slice(0, 7) === monthStr).reduce((s, x) => s + (x.amount || 0), 0);
  const todaySales = validInvoices.filter(i => (i.date || '').slice(0, 10) === todayStr).reduce((s, i) => s + i.total, 0) + manualToday;
  const monthSales = validInvoices.filter(i => (i.date || '').slice(0, 7) === monthStr).reduce((s, i) => s + i.total, 0) + manualMonth;
  const monthProfit = monthlyProfitEstimate(monthStr);

  const h = new Date().getHours();
  const greet = h < 5 ? 'Working late' : h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
  const uname = cloudSessionEmail ? ', ' + esc(cloudSessionEmail.split('@')[0].replace(/[._]/g, ' ')) : '';
  const todayPretty = new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' });

  // Category value breakdown
  const catMap = {};
  state.products.forEach(p => {
    const c = p.category || 'General';
    if (!catMap[c]) catMap[c] = { name: c, units: 0, value: 0 };
    catMap[c].units += (p.quantity || 0);
    catMap[c].value += (p.quantity || 0) * (p.unitPrice || 0);
  });
  const topCats = Object.values(catMap).sort((a, b) => b.value - a.value).slice(0, 5);
  const maxCatVal = topCats.length ? Math.max(topCats[0].value, 1) : 1;

  updateBrandProfile();
  const shopProf = getShopProfile();
  let html = `<div class="dash-hero">
    <div>
      <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
        <h2>${greet}${uname}</h2>
        <button type="button" class="shop-pill" data-action="nav-settings" title="Switch shop type (Kirana, Hardware, Cotton, Pharmacy...)">${esc(shopProf.label)}</button>
      </div>
      <p>${todayPretty} · ${totalSkus} products · ${roundQty(totalUnits).toLocaleString()} total stock</p>
    </div>
    <div class="dash-hero-actions">
      <button class="btn btn-soft-success" data-action="goto-add-bill"><span class="ic">${IC.plus}</span> Bill In (Add)</button>
      <button class="btn btn-soft-danger" data-action="goto-deduct-bill"><span class="ic">${IC.minus}</span> Bill Out (Deduct)</button>
      <button class="btn btn-primary" data-action="goto-invoice"><span class="ic">${IC.receipt}</span> New Invoice</button>
    </div>
  </div>`;

  if (totalSkus === 0) {
    html += `<div class="card" style="margin-bottom:16px">
      <h3><span>Built for Any Shop — Start in 1 Click</span><button type="button" class="btn btn-sm btn-primary" data-action="goto-add-bill"><span class="ic">${IC.scan}</span> Upload Your First Bill</button></h3>
      <p class="hint" style="margin:-4px 0 12px">Works for Kirana, Hardware, Cotton &amp; Textile, Pharmacy, Electronics, or Wholesale — supports fractional kg/mtr/ltr units, GST &amp; Non-GST bills, and universal bill scanning.</p>
      <div class="starter-grid">
        <button type="button" class="starter-card" data-action="load-shop-demo" data-shop="kirana">
          <strong>Kirana / Grocery Shop</strong>
          <span>Dal, Atta, Oil, Sugar with fractional kg/ltr/pkt tracking</span>
        </button>
        <button type="button" class="starter-card" data-action="load-shop-demo" data-shop="hardware">
          <strong>Hardware &amp; Tools Shop</strong>
          <span>Tools, Wire, Pipes, Cement with serials &amp; GST invoices</span>
        </button>
        <button type="button" class="starter-card" data-action="load-shop-demo" data-shop="cotton">
          <strong>Cotton &amp; Textile Store</strong>
          <span>Poplin, Yarn, Bales &amp; Thaans with mtr/kg/bale/thaan units</span>
        </button>
      </div>
    </div>`;
  }

  html += `<div class="stat-mini">
    <div class="card stat-card clickable" data-action="nav-stock">
      <div class="stat-top"><span class="stat-label">Inventory Value</span><span class="stat-ic">${IC.box}</span></div>
      <span class="stat-value">${fmtMoney(stockValue)}</span>
      <span class="stat-foot">${totalSkus} SKUs · ${totalUnits.toLocaleString()} units</span>
    </div>
    <div class="card stat-card clickable" data-action="nav-billing">
      <div class="stat-top"><span class="stat-label">Today's Sales</span><span class="stat-ic">${IC.receipt}</span></div>
      <span class="stat-value">${fmtMoney(todaySales)}</span>
      <span class="stat-foot">This month: ${fmtMoney(monthSales)}</span>
    </div>
    <div class="card stat-card clickable" data-action="nav-profit">
      <div class="stat-top"><span class="stat-label">Monthly Profit</span><span class="stat-ic">${IC.trend}</span></div>
      <span class="stat-value ${monthProfit < 0 ? 'neg' : ''}">${fmtMoney(monthProfit)}</span>
      <span class="stat-foot">Estimated margin · View report →</span>
    </div>
    <div class="card stat-card clickable ${outStock.length ? 'danger' : (lowStock.length ? 'warn' : '')}" data-action="goto-low-stock">
      <div class="stat-top"><span class="stat-label">Needs Attention</span><span class="stat-ic">${IC.alert}</span></div>
      <span class="stat-value">${lowStock.length}</span>
      <span class="stat-foot">${lowOnly.length} low · ${outStock.length} out · ${unpaid.length} unpaid bills</span>
    </div>
  </div>`;

  // 7-Day Stock Movement Chart + Smart Reorder Forecast
  const forecasts = computeReorderForecasts();
  html += `<div class="grid-2" style="margin-bottom:14px">
    <div class="card">
      <h3><span>7-Day Stock Flow</span><span class="health-legend" style="font-size:11.5px"><span class="legend-item"><span class="dot dot-ok"></span>In</span><span class="legend-item"><span class="dot dot-out"></span>Out</span></span></h3>
      ${renderMovementChartSvg()}
    </div>
    <div class="card">
      <h3><span>Smart Reorder Forecast</span><div style="display:flex;gap:6px">${forecasts.length ? `<button class="btn btn-sm btn-primary" data-action="auto-po">Auto PO</button><button class="btn btn-sm" data-action="copy-wa-order" title="Copy formatted supplier WhatsApp order">WhatsApp</button>` : ''}</div></h3>
      ${forecasts.length === 0
        ? `<div class="empty" style="padding:20px 10px">No urgent reorders predicted right now.</div>`
        : forecasts.slice(0, 4).map(r => `<div class="list-row">
            <div class="grow">
              <div class="strong">${esc(r.product.name)}</div>
              <div class="muted" style="font-size:11.5px">${r.dailyBurn > 0 ? `Burn ${r.dailyBurn}/day · ` : ''}Order <strong>+${r.reorderQty}</strong> units</div>
            </div>
            <span class="badge ${r.daysLeft <= 3 ? 'badge-out' : 'badge-low'}">${r.qty <= 0 ? 'Out now' : (r.dailyBurn > 0 ? `~${r.daysLeft}d left` : 'Low stock')}</span>
          </div>`).join('')}
    </div>
  </div>`;

  // Stock Health + Category Breakdown
  const pctOk = totalSkus ? Math.round((healthyCount / totalSkus) * 100) : 100;
  const pctLow = totalSkus ? Math.round((lowOnly.length / totalSkus) * 100) : 0;
  const pctOut = totalSkus ? Math.max(0, 100 - pctOk - pctLow) : 0;

  html += `<div class="card" style="margin-bottom:14px">
    <h3><span>Stock Health &amp; Categories</span><a class="see-all" data-action="nav-stock">Open inventory →</a></h3>
    <div class="health-bar">
      ${pctOk > 0 ? `<div class="hb-ok" style="width:${pctOk}%"></div>` : ''}
      ${pctLow > 0 ? `<div class="hb-low" style="width:${pctLow}%"></div>` : ''}
      ${pctOut > 0 ? `<div class="hb-out" style="width:${pctOut}%"></div>` : ''}
    </div>
    <div class="health-legend" style="margin-bottom:${topCats.length ? '14px' : '0'}">
      <span class="legend-item"><span class="dot dot-ok"></span> In Stock (${healthyCount})</span>
      <span class="legend-item"><span class="dot dot-low"></span> Low Stock (${lowOnly.length})</span>
      <span class="legend-item"><span class="dot dot-out"></span> Out of Stock (${outStock.length})</span>
    </div>
    ${topCats.map(c => `<div class="cat-row">
      <span class="strong" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(c.name)}</span>
      <div class="cat-bar-bg"><div class="cat-bar-fill" style="width:${Math.max(4, Math.round((c.value / maxCatVal) * 100))}%"></div></div>
      <span class="num muted" style="text-align:right">${fmtMoney(c.value)}</span>
    </div>`).join('')}
  </div>`;

  html += `<div class="grid-2">`;

  // Needs Restocking
  html += `<div class="card">
    <h3><span>Needs Restocking</span><a class="see-all" data-action="goto-low-stock">View all →</a></h3>`;
  if (lowStock.length === 0) {
    html += `<div class="empty">All products are above their low-stock thresholds.</div>`;
  } else {
    lowStock.slice(0, 6).forEach(p => {
      const st = stockStatus(p);
      html += `<div class="list-row">
        <div class="grow">
          <div class="strong">${esc(p.name)}</div>
          <div class="mono muted" style="font-size:11.5px">${esc(p.sku || '—')} · ${fmtQty(p.quantity, p.unit)} / ${p.lowStockThreshold}</div>
        </div>
        <div style="display:flex;align-items:center;gap:8px">
          <span class="badge ${st.cls}"><span class="dot ${p.quantity <= 0 ? 'dot-out' : 'dot-low'}"></span>${st.label}</span>
          <button class="btn btn-sm" data-action="stock-step" data-id="${p.id}" data-delta="5" title="Quick add 5">+5</button>
        </div>
      </div>`;
    });
  }
  html += `</div>`;

  // Recent Activity
  html += `<div class="card">
    <h3><span>Recent Activity</span><a class="see-all" data-action="nav-transactions">Full ledger →</a></h3>`;
  if (state.transactions.length === 0) {
    html += `<div class="empty">No stock activity recorded yet.</div>`;
  } else {
    state.transactions.slice(0, 6).forEach(t => {
      html += `<div class="list-row">
        <div class="grow">
          <span class="badge ${t.type === 'add' ? 'badge-add' : 'badge-deduct'} num">${t.type === 'add' ? '+' : '−'}${t.quantity}</span>
          <span class="strong" style="margin-left:6px">${esc(t.productName)}</span>
          <span class="muted" style="font-size:11.5px;margin-left:4px">· ${esc(t.source)}</span>
        </div>
        <div class="muted num" style="font-size:11.5px;white-space:nowrap">${fmtDate(t.date)}</div>
      </div>`;
    });
  }
  html += `</div></div>`;

  setTopbarActions('');
  return html;
}

/* ---------------- more ---------------- */
function renderMore() {
  const tiles = [
    [IC.scan, 'Add Stock (Bill In)', 'Scan purchase bill or enter manually', 'nav-add'],
    [IC.minus, 'Deduct Stock (Bill Out)', 'Scan sales bill or deduct units', 'nav-deduct'],
    [IC.receipt, 'Bills & GST', 'GST/Non-GST invoices & print templates', 'nav-billing'],
    [IC.download, 'Purchases', 'Supplier purchase entries & cost price', 'nav-purchases'],
    [IC.users, 'Parties & Khata', 'Customers, suppliers & payment ledger', 'nav-parties'],
    [IC.ret, 'Sales Returns', 'Process returns & restock resellable items', 'nav-returns'],
    [IC.trend, 'Profit Report', 'Estimated margin across items & months', 'nav-profit'],
    [IC.hash, 'Serial Numbers', 'Track individual serial numbers', 'nav-serials'],
    [IC.history, 'Transactions', 'Full movement history & 1-click Undo', 'nav-transactions'],
    [IC.sliders, 'Settings & AI OCR', 'Currency, AI Vision boost & JSON backups', 'nav-settings'],
    [IC.cloud, 'Cloud Sync', 'Optional multi-device cloud account', 'nav-sync'],
  ];
  let html = `<div class="tile-grid">`;
  tiles.forEach(([ic, t, d, act]) => {
    html += `<button class="tile" data-action="${act}"><span class="tile-ic">${ic}</span><span class="tile-t">${t}</span><span class="tile-d">${d}</span></button>`;
  });
  html += `</div>`;
  setTopbarActions('');
  return html;
}

/* ---------------- stock (quantity-organized) ---------------- */
function getFilteredSortedStock(qOverride) {
  const q = (qOverride !== undefined ? qOverride : (stockQuery || '')).toLowerCase().trim();
  let rows = state.products.filter(p => {
    if (q && !(
      (p.name || '').toLowerCase().includes(q) ||
      (p.sku || '').toLowerCase().includes(q) ||
      (p.barcode || '').toLowerCase().includes(q) ||
      (p.category || '').toLowerCase().includes(q) ||
      (p.partNumber || '').toLowerCase().includes(q) ||
      (p.brand || '').toLowerCase().includes(q) ||
      (p.vehicleCompatibility || '').toLowerCase().includes(q)
    )) return false;
    if (stockCategoryFilter && stockCategoryFilter !== 'all' && (p.category || 'General') !== stockCategoryFilter) return false;
    if (stockStatusFilter && stockStatusFilter !== 'all') {
      const qty = p.quantity || 0;
      const th = p.lowStockThreshold || 0;
      if (stockStatusFilter === 'out' && qty > 0) return false;
      if (stockStatusFilter === 'low' && !(qty > 0 && qty <= th)) return false;
      if (stockStatusFilter === 'ok' && qty <= th) return false;
    }
    return true;
  });
  rows = rows.slice();
  if (stockSort === 'qty_asc') rows.sort((a, b) => (a.quantity || 0) - (b.quantity || 0) || (a.name || '').localeCompare(b.name || ''));
  else if (stockSort === 'qty_desc') rows.sort((a, b) => (b.quantity || 0) - (a.quantity || 0) || (a.name || '').localeCompare(b.name || ''));
  else if (stockSort === 'sku') rows.sort((a, b) => (a.sku || '').localeCompare(b.sku || '', undefined, { numeric: true }));
  else if (stockSort === 'name') rows.sort((a, b) => (a.name || '').localeCompare(b.name || ''));
  else if (stockSort === 'value_desc') rows.sort((a, b) => ((b.quantity || 0) * (b.unitPrice || 0)) - ((a.quantity || 0) * (a.unitPrice || 0)));
  return rows;
}

function renderStock() {
  const allRows = getFilteredSortedStock();
  const totalPages = Math.max(1, Math.ceil(allRows.length / STOCK_PAGE_SIZE));
  if (stockPage > totalPages) stockPage = totalPages;
  if (stockPage < 1) stockPage = 1;
  const startIdx = (stockPage - 1) * STOCK_PAGE_SIZE;
  const pageRows = allRows.slice(startIdx, startIdx + STOCK_PAGE_SIZE);
  // Prune any deleted product IDs from selection
  const existingSet = new Set(state.products.map(p => p.id));
  Array.from(selectedProductIds).forEach(id => { if (!existingSet.has(id)) selectedProductIds.delete(id); });
  const allPageChecked = pageRows.length > 0 && pageRows.every(p => selectedProductIds.has(p.id));

  const cats = Array.from(new Set(state.products.map(p => p.category || 'General'))).sort();
  const cntAll = state.products.length;
  const cntOut = state.products.filter(p => (p.quantity || 0) <= 0).length;
  const cntLow = state.products.filter(p => (p.quantity || 0) > 0 && (p.quantity || 0) <= (p.lowStockThreshold || 0)).length;
  const cntOk = Math.max(0, cntAll - cntOut - cntLow);

  let html = `<div class="toolbar">
    <div class="search-box">
      <span class="ic">${IC.search}</span>
      <input class="search-input" id="stock-search" placeholder="Search product, SKU, serial, brand..." value="${esc(stockQuery || '')}" oninput="stockSearchInput(this.value)" enterkeyhint="search">
      <span class="kbd-hint">/</span>
    </div>
    <div class="toolbar-right">
      <button class="btn btn-sm" data-action="scan-open" data-context="stock" title="Find product by scanning QR or barcode"><span class="ic">${IC.scan}</span> Scan QR</button>
      <button class="btn btn-sm btn-soft-success" data-action="goto-add-bill"><span class="ic">${IC.plus}</span> Bill In</button>
      <button class="btn btn-sm btn-soft-danger" data-action="goto-deduct-bill"><span class="ic">${IC.minus}</span> Bill Out</button>
      <button class="btn btn-sm" data-action="stock-export-csv" title="Export inventory to CSV"><span class="ic">${IC.download}</span> CSV</button>
      <button class="btn btn-sm" data-action="stock-export-xlsx" title="Export inventory to Excel">Excel</button>
      <button class="btn btn-sm" data-action="stock-template" title="Download sample CSV template">Template</button>
    </div>
  </div>
  <div class="stock-controls">
    <div class="seg-pills" role="group" aria-label="Filter by stock status">
      <button type="button" class="seg-pill ${stockStatusFilter === 'all' ? 'active' : ''}" data-action="stock-status-pill" data-status="all">All <span class="seg-count">${cntAll}</span></button>
      <button type="button" class="seg-pill ${stockStatusFilter === 'low' ? 'active' : ''}" data-action="stock-status-pill" data-status="low"><span class="dot dot-low"></span> Low <span class="seg-count">${cntLow}</span></button>
      <button type="button" class="seg-pill ${stockStatusFilter === 'out' ? 'active' : ''}" data-action="stock-status-pill" data-status="out"><span class="dot dot-out"></span> Out <span class="seg-count">${cntOut}</span></button>
      <button type="button" class="seg-pill ${stockStatusFilter === 'ok' ? 'active' : ''}" data-action="stock-status-pill" data-status="ok"><span class="dot dot-ok"></span> In Stock <span class="seg-count">${cntOk}</span></button>
    </div>
    <div style="display:flex;gap:8px;flex-wrap:wrap">
      <select id="stock-sort" onchange="stockSort=this.value; stockPage=1; renderStock()">
        <option value="qty_asc" ${stockSort === 'qty_asc' ? 'selected' : ''}>Sort: Quantity (Low → High)</option>
        <option value="qty_desc" ${stockSort === 'qty_desc' ? 'selected' : ''}>Sort: Quantity (High → Low)</option>
        <option value="sku" ${stockSort === 'sku' ? 'selected' : ''}>Sort: Serial / SKU (A–Z)</option>
        <option value="name" ${stockSort === 'name' ? 'selected' : ''}>Sort: Name (A–Z)</option>
        <option value="value_desc" ${stockSort === 'value_desc' ? 'selected' : ''}>Sort: Highest Value</option>
      </select>
      <select id="stock-cat-filter" onchange="stockCategoryFilter=this.value; stockPage=1; renderStock()">
        <option value="all" ${stockCategoryFilter === 'all' ? 'selected' : ''}>All Categories</option>
        ${cats.map(c => `<option value="${esc(c)}" ${stockCategoryFilter === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}
      </select>
    </div>
  </div>`;

  if (selectedProductIds.size > 0) {
    html += `<div class="bulk-bar">
      <span>${selectedProductIds.size} product${selectedProductIds.size > 1 ? 's' : ''} selected</span>
      <div style="display:flex;gap:6px;flex-wrap:wrap">
        <button type="button" class="btn btn-sm" data-action="bulk-add-qty">+5 Qty</button>
        <button type="button" class="btn btn-sm" data-action="bulk-set-cat">Set Category</button>
        <button type="button" class="btn btn-sm" data-action="bulk-print-labels">Print Labels</button>
        <button type="button" class="btn btn-sm" data-action="bulk-export-csv">Export Selected</button>
        <button type="button" class="btn btn-sm" data-action="bulk-delete">Delete</button>
        <button type="button" class="btn btn-sm" data-action="bulk-clear">Clear</button>
      </div>
    </div>`;
  }

  html += `<div class="card table-card"><div class="table-wrap"><table class="data">`;
  html += `<thead><tr><th style="width:36px"><input type="checkbox" ${allPageChecked ? 'checked' : ''} onchange="toggleSelectAllStock(this.checked)" aria-label="Select all products on page"></th><th>Product</th><th>SKU / Serial</th><th>Category</th><th>Unit Price</th><th>Quantity</th><th>Status</th><th style="text-align:right">Actions</th></tr></thead><tbody id="stock-tbody">`;
  html += stockRowsHtml(pageRows);
  html += `</tbody></table></div>`;
  if (allRows.length > STOCK_PAGE_SIZE) {
    html += `<div class="pager-bar">
      <span>Showing ${startIdx + 1}–${Math.min(startIdx + STOCK_PAGE_SIZE, allRows.length)} of ${allRows.length} products</span>
      <div style="display:flex;gap:6px">
        <button type="button" class="btn btn-sm" data-action="stock-page" data-page="${stockPage - 1}" ${stockPage <= 1 ? 'disabled' : ''}>Prev</button>
        <button type="button" class="btn btn-sm" data-action="stock-page" data-page="${stockPage + 1}" ${stockPage >= totalPages ? 'disabled' : ''}>Next</button>
      </div>
    </div>`;
  }
  html += `</div>`;
  $('page').innerHTML = html;
  setTopbarActions(`<button class="btn btn-sm btn-primary" data-action="product-new"><span class="ic">${IC.plus}</span> New Product</button>`);
  return html;
}

function stockRowsHtml(rows) {
  let html = '';
  if (rows.length === 0) {
    html += `<tr><td colspan="8"><div class="empty">No matching products. Add one manually or upload a bill / spreadsheet.</div></td></tr>`;
  }
  rows.forEach(p => {
    const st = stockStatus(p);
    const q = p.quantity || 0;
    const th = Math.max(p.lowStockThreshold || 5, 1);
    const fillPct = q <= 0 ? 0 : Math.min(100, Math.round((q / (th * 3)) * 100));
    const fillCol = q <= 0 ? 'var(--danger)' : (q <= th ? 'var(--warning)' : 'var(--success)');
    const dotCls = q <= 0 ? 'dot-out' : (q <= th ? 'dot-low' : 'dot-ok');
    const checked = selectedProductIds.has(p.id) ? 'checked' : '';
    html += `<tr>
      <td><input type="checkbox" ${checked} onchange="toggleSelectProduct('${p.id}', this.checked)" aria-label="Select ${esc(p.name)}"></td>
      <td>
        <div class="strong">${esc(p.name)}</div>
        ${(p.brand || p.partNumber) ? `<div class="muted" style="font-size:11.5px">${esc([p.brand, p.partNumber].filter(Boolean).join(' · '))}</div>` : ''}
      </td>
      <td><span class="sku-chip">${esc(p.sku || '—')}</span></td>
      <td><span class="muted" style="font-size:12.5px">${esc(p.category || 'General')}</span></td>
      <td class="num">${fmtMoney(p.unitPrice)}</td>
      <td>
        <div class="qty-cell">
          <div class="qty-stepper">
            <button type="button" class="qty-step-btn" data-action="stock-step" data-id="${p.id}" data-delta="-1" title="Deduct 1">−</button>
            <span class="qty-step-val">${roundQty(q)}${p.unit ? `<span class="qty-unit">${esc(p.unit)}</span>` : ''}</span>
            <button type="button" class="qty-step-btn" data-action="stock-step" data-id="${p.id}" data-delta="1" title="Add 1">+</button>
          </div>
          <div class="qty-meter"><div class="qty-meter-fill" style="width:${fillPct}%;background:${fillCol}"></div></div>
        </div>
      </td>
      <td><span class="badge ${st.cls}"><span class="dot ${dotCls}"></span>${st.label}</span></td>
      <td><div class="row-actions" style="justify-content:flex-end">
        <button class="btn btn-icon" data-action="product-edit" data-id="${p.id}" title="Edit product">${IC.edit}</button>
        <button class="btn btn-icon" data-action="goto-deduct" data-id="${p.id}" title="Deduct stock">${IC.minus}</button>
        <button class="btn btn-icon" data-action="goto-serials" data-id="${p.id}" title="Serial numbers">${IC.hash}</button>
        <button class="btn btn-icon danger" data-action="product-delete" data-id="${p.id}" title="Delete product">${IC.trash}</button>
      </div></td>
    </tr>`;
  });
  return html;
}

function toggleSelectProduct(id, on) {
  if (on) selectedProductIds.add(id);
  else selectedProductIds.delete(id);
  renderStock();
}
function toggleSelectAllStock(on) {
  const rows = getFilteredSortedStock().slice((stockPage - 1) * STOCK_PAGE_SIZE, stockPage * STOCK_PAGE_SIZE);
  rows.forEach(p => { if (on) selectedProductIds.add(p.id); else selectedProductIds.delete(p.id); });
  renderStock();
}
function runBulkAction(kind) {
  const ids = Array.from(selectedProductIds);
  if (!ids.length) return;
  if (kind === 'clear') { selectedProductIds.clear(); renderStock(); return; }
  if (kind === 'add5') {
    const batchId = 'b-' + uid();
    ids.forEach(id => {
      const p = state.products.find(x => x.id === id);
      if (p) addStockEntry({ productId: p.id, name: p.name, quantity: 5, source: 'manual', note: 'Bulk +5', batchId });
    });
    selectedProductIds.clear();
    toast(`Added +5 units to ${ids.length} products`, 'success');
    renderStock();
    return;
  }
  if (kind === 'category') {
    const cat = window.prompt('Enter new category name for selected products:', '');
    if (cat === null) return;
    ids.forEach(id => {
      const p = state.products.find(x => x.id === id);
      if (p) p.category = cat.trim() || 'General';
    });
    selectedProductIds.clear();
    saveState();
    renderStock();
    toast(`Updated category for ${ids.length} products`, 'success');
    return;
  }
  if (kind === 'labels') {
    const rows = state.products.filter(p => selectedProductIds.has(p.id));
    printBarcodeLabels(rows);
    return;
  }
  if (kind === 'export') {
    const rows = state.products.filter(p => selectedProductIds.has(p.id));
    const hdr = ['SKU', 'Product Name', 'Category', 'Quantity', 'Unit Price', 'Stock Value'];
    const escCsv = v => '"' + String(v ?? '').replace(/"/g, '""') + '"';
    const lines = [hdr.map(escCsv).join(',')].concat(rows.map(p => [p.sku || '', p.name || '', p.category || 'General', p.quantity || 0, num(p.unitPrice).toFixed(2), (num(p.quantity) * num(p.unitPrice)).toFixed(2)].map(escCsv).join(',')));
    downloadBlob(lines.join('\r\n'), 'stockflow_selected.csv', 'text/csv;charset=utf-8');
    toast(`Exported ${rows.length} selected products`, 'success');
    return;
  }
  if (kind === 'delete') {
    confirmDialog(`Delete ${ids.length} selected product(s)? This cannot be undone.`, function () {
      const drop = new Set(ids);
      state.products = state.products.filter(p => !drop.has(p.id));
      selectedProductIds.clear();
      saveState();
      renderStock();
      toast(`Deleted ${ids.length} products`, 'info');
    });
  }
}

function quickStepStock(productId, delta) {
  const p = state.products.find(x => x.id === productId);
  if (!p) return;
  if (delta < 0 && (p.quantity || 0) + delta < 0) { toast('❌ Stock is already 0', 'error'); return; }
  if (delta > 0) addStockEntry({ productId: p.id, name: p.name, quantity: delta, source: 'manual', note: 'Quick +1' });
  else deductStockEntry({ productId: p.id, quantity: Math.abs(delta), serialNumbers: [], reason: 'Quick −1', source: 'manual' });
}

function downloadBlob(content, filename, mime) {
  const blob = content instanceof Blob ? content : new Blob([content], { type: mime });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
}

function exportStockCsv() {
  const rows = getFilteredSortedStock('');
  const hdr = ['SKU', 'Product Name', 'Category', 'Quantity', 'Unit', 'Low Stock Alert', 'Status', 'Unit Price', 'Cost Price', 'Stock Value', 'Part / Lot No', 'Brand', 'Barcode'];
  const escCsv = v => '"' + String(v ?? '').replace(/"/g, '""') + '"';
  const lines = [hdr.map(escCsv).join(',')].concat(rows.map(p => [
    p.sku || '', p.name || '', p.category || 'General', roundQty(p.quantity || 0), p.unit || getShopProfile().defaultUnit, p.lowStockThreshold || 0,
    stockStatus(p).label, num(p.unitPrice).toFixed(2), num(p.costPrice).toFixed(2),
    (num(p.quantity) * num(p.unitPrice)).toFixed(2), p.partNumber || '', p.brand || '', p.barcode || ''
  ].map(escCsv).join(',')));
  downloadBlob(lines.join('\r\n'), 'stockflow_inventory.csv', 'text/csv;charset=utf-8');
  toast('✅ Exported ' + rows.length + ' products to CSV', 'success');
}

async function exportStockExcel() {
  try {
    await loadScriptOnce('https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js', 'XLSX', 'https://unpkg.com/xlsx@0.18.5/dist/xlsx.full.min.js');
    const rows = getFilteredSortedStock('').map(p => ({
      SKU: p.sku || '',
      'Product Name': p.name || '',
      Category: p.category || 'General',
      Quantity: roundQty(p.quantity || 0),
      Unit: p.unit || getShopProfile().defaultUnit,
      'Low Stock Alert': p.lowStockThreshold || 0,
      Status: stockStatus(p).label,
      'Unit Price': num(p.unitPrice),
      'Cost Price': num(p.costPrice),
      'Stock Value': +(num(p.quantity) * num(p.unitPrice)).toFixed(2),
      'Part / Lot No': p.partNumber || '',
      Brand: p.brand || '',
      Barcode: p.barcode || '',
    }));
    const ws = window.XLSX.utils.json_to_sheet(rows);
    const wb = window.XLSX.utils.book_new();
    window.XLSX.utils.book_append_sheet(wb, ws, 'Inventory');
    window.XLSX.writeFile(wb, 'stockflow_inventory.xlsx');
    toast('✅ Exported ' + rows.length + ' products to Excel', 'success');
  } catch (e) {
    toast('Excel library offline — downloading CSV instead', 'info');
    exportStockCsv();
  }
}

function downloadCsvTemplate() {
  const sample = [
    'SKU,Product Name,Category,Quantity,Unit,Unit Price,Cost Price,Brand',
    'KR-DAL01,Tata Sampann Toor Dal 1kg,Kirana,25.5,kg,175,142,Tata',
    'CT-POP60,Pure Cotton Poplin White 60x60,Textile,120.5,mtr,145,108,Arvind',
    'HW-12MM,Steel Rod 12mm,Hardware,40,pcs,85,68,Tata',
  ].join('\r\n');
  downloadBlob(sample, 'stockflow_template.csv', 'text/csv;charset=utf-8');
  toast('📄 Universal Template downloaded — works for Kirana, Cotton, Hardware & any shop!', 'success');
}

/* debounced live stock search — updates only the table (input keeps focus) */
const _debouncedStockFilter = (window.SF && SF.debounce)
  ? SF.debounce(function (q) {
      stockPage = 1;
      const tbody = document.getElementById('stock-tbody');
      if (!tbody) return;
      tbody.innerHTML = stockRowsHtml(getFilteredSortedStock(q).slice(0, STOCK_PAGE_SIZE));
    }, 150)
  : function (q) {
      stockPage = 1;
      const tbody = document.getElementById('stock-tbody');
      if (!tbody) return;
      tbody.innerHTML = stockRowsHtml(getFilteredSortedStock(q).slice(0, STOCK_PAGE_SIZE));
    };

function stockSearchInput(q) {
  stockQuery = q;
  _debouncedStockFilter(q);
}

function renderBillUploadCard(mode) {
  const isDeduct = mode === 'deduct';
  const fileId = isDeduct ? 'deduct-bill-file' : 'bill-file';
  const camId = isDeduct ? 'deduct-bill-camera' : 'bill-camera';
  const dzId = isDeduct ? 'deduct-bill-dropzone' : 'bill-dropzone';
  const aiCfg = loadAiConfig();
  const aiReady = isAiVisionReady();
  const aiLabel = serverAiAvailable
    ? `AI Vision Active (${esc(serverAiProvider || 'server')}) — Handwritten, PDFs & Photos`
    : (aiReady ? `AI Vision Active (${esc(aiCfg.provider === 'openai' ? 'OpenAI' : 'Gemini')}) — Handwritten, PDFs & Photos` : '');

  const aiBanner = aiReady
    ? `<div class="ai-status-bar active">
        <span><strong>${aiLabel}</strong></span>
        <button type="button" class="btn btn-sm" data-action="bill-ai-toggle">${billAiDrawerOpen ? 'Hide' : 'Configure'}</button>
      </div>`
    : `<div class="ai-status-bar">
        <span>Printed PDFs, photos &amp; Excel work offline. <strong>Handwritten bill?</strong> Enable free Gemini Vision.</span>
        <button type="button" class="btn btn-sm" data-action="bill-ai-toggle">${billAiDrawerOpen ? 'Close' : 'Enable AI Vision'}</button>
      </div>`;

  const aiDrawer = billAiDrawerOpen ? `<div class="bill-inline-drawer" id="bill-ai-drawer">
    <div class="form-grid">
      <div class="field" style="margin-bottom:6px">
        <label>AI Vision Provider (Reads Cursive Handwriting &amp; Any PDF)</label>
        <select id="qai-provider">
          <option value="gemini" ${aiCfg.provider === 'gemini' || aiCfg.provider === 'none' ? 'selected' : ''}>Google Gemini 2.5 Flash — Free Tier (Recommended)</option>
          <option value="openai" ${aiCfg.provider === 'openai' ? 'selected' : ''}>OpenAI GPT-4o-mini</option>
          <option value="server" ${aiCfg.provider === 'server' ? 'selected' : ''}>Server Proxy (/api/vision)</option>
          <option value="none" ${aiCfg.provider === 'none' ? '' : ''}>Off (Local PDF &amp; OCR Engine Only)</option>
        </select>
      </div>
      <div class="field" style="margin-bottom:6px">
        <label>API Key (saved only in your browser)</label>
        <input id="qai-key" type="password" value="${esc(aiCfg.apiKey || '')}" placeholder="Paste AIza... or sk-... key">
      </div>
    </div>
    <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;margin-top:4px">
      <a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener" class="muted" style="font-size:12px;text-decoration:underline">Get a free Gemini API key in 30s &rarr;</a>
      <button type="button" class="btn btn-sm btn-primary" data-action="bill-ai-save" data-mode="${mode}">Test &amp; Save Key</button>
    </div>
  </div>` : '';

  const textDrawer = billTextDrawerOpen ? `<div class="bill-inline-drawer" id="bill-text-drawer">
    <div class="field" style="margin-bottom:8px">
      <label>Paste WhatsApp Order, Cash Memo, or Bill Text</label>
      <textarea id="bill-paste-text" rows="4" placeholder="Examples:&#10;5 Cement Bag 50kg @ 380&#10;10 PVC Pipe 2in @ 145&#10;Bosch Grinder - 2 pcs&#10;or single line: 5 cement bag, 10 pvc pipe, 2x grinder"></textarea>
    </div>
    <div style="display:flex;justify-content:flex-end;gap:8px">
      <button type="button" class="btn btn-sm" data-action="bill-text-toggle">Cancel</button>
      <button type="button" class="btn btn-sm btn-primary" data-action="bill-parse-text" data-mode="${mode}">Analyze Text &amp; Review</button>
    </div>
  </div>` : '';

  return `<div class="card" style="max-width:740px">
    <h3>${isDeduct ? 'Deduct Stock from Sales or Dispatch Bill' : 'Add Stock from Bill or Spreadsheet'}</h3>
    <div class="step-strip">
      <div class="step-pill"><strong>1. Upload / Paste</strong>Photo, PDF, Handwritten, Excel, or Ctrl+V</div>
      <div class="step-pill"><strong>2. Smart Extraction</strong>2D Table + Math Check + AI Vision</div>
      <div class="step-pill"><strong>3. Review &amp; Confirm</strong>${isDeduct ? 'Live before &rarr; after &amp; shortage check' : 'Edit any quantity, then add all'}</div>
    </div>
    ${aiBanner}
    ${aiDrawer}
    <div class="dropzone ${isDeduct ? 'deduct-zone' : ''}" id="${dzId}" data-action="bill-dropzone" data-mode="${mode}">
      <div class="dz-icon-wrap">${IC.upload}</div>
      <div class="strong" style="font-size:14.5px">${isDeduct ? 'Drop sales / dispatch bill here, click to browse, or press Ctrl+V' : 'Drop purchase bill here, click to browse, or press Ctrl+V'}</div>
      <div class="muted" style="font-size:12.5px;margin-top:4px">${isDeduct ? 'Handles Tally/GST PDFs, phone photos, handwritten bills &amp; spreadsheets' : 'Extracts line items, quantities &amp; rates cleanly without scrambling'}</div>
      <div class="format-tags">
        <span class="format-tag">JPG / PNG</span>
        <span class="format-tag">PDF (Multi-Page)</span>
        <span class="format-tag">Handwritten</span>
        <span class="format-tag">XLSX / CSV</span>
        <span class="format-tag">Ctrl+V Paste</span>
      </div>
    </div>
    <input type="file" id="${fileId}" accept="image/*,.pdf,.csv,.xlsx,.xls,.tsv,.txt" style="display:none" onchange="billFileSelected(this, '${mode}')">
    <input type="file" id="${camId}" accept="image/*" capture="environment" style="display:none" onchange="billFileSelected(this, '${mode}')">
    <div class="bill-sample-bar">
      <button type="button" class="btn btn-sm" data-action="bill-camera" data-mode="${mode}"><span class="ic">${IC.camera}</span> Take Photo</button>
      <button type="button" class="btn btn-sm" data-action="bill-text-toggle"><span class="ic">${IC.edit}</span> Paste Text / WhatsApp</button>
      <button type="button" class="btn btn-sm" data-action="bill-sample" data-mode="${mode}"><span class="ic">${IC.sparkles}</span> Try Sample ${isDeduct ? 'Sales' : 'Purchase'} Bill</button>
    </div>
    ${textDrawer}
  </div>`;
}

/* ---------------- add stock ---------------- */
function renderAddStock() {
  let html = `<div class="tabs">
    <button class="tab ${addTab === 'manual' ? 'active' : ''}" data-action="add-tab" data-tab="manual"><span class="ic">${IC.edit}</span> Manual Entry</button>
    <button class="tab ${addTab === 'bill' ? 'active' : ''}" data-action="add-tab" data-tab="bill"><span class="ic">${IC.scan}</span> Bill / Sheet Upload</button>
  </div>`;

  if (addTab === 'manual') {
    html += `<form id="manual-add-form" class="card" style="max-width:560px" novalidate>
      <h3>➕ Received stock? Add it here</h3>
      <p class="hint" style="margin:-6px 0 12px">Step 1: pick the item (or create a new one) · Step 2: enter how many units · done</p>
      <div class="field">
        <label>Step 1 · Product *</label>
        <div style="display:flex;gap:8px">
          <input id="manual-product" class="search-input" style="flex:1" list="product-datalist" value="${(() => { const mp = state.products.find(p => p.id === manualProductId); return mp ? esc(mp.name) : ''; })()}" placeholder="🔍 Type to search product…" autocomplete="off" oninput="onManualProductInput(this)" onchange="onManualProductChange(this)">
          <button type="button" class="btn btn-sm" data-action="scan-open" data-context="add">📷</button>
        </div>
        <label style="display:flex;gap:8px;align-items:center;margin-top:8px"><input id="manual-new-toggle" type="checkbox" onchange="toggleManualNew(this.checked)"> ✚ Naya product create karna hai (stock me nahi hai)</label>
        <p class="hint">Type karke existing item dhundo, ya tick karke naya banao · 📷 scan bhi hai</p>
      </div>
      <div id="manual-new-fields" class="hidden">
        <div class="form-grid">
          <div class="field"><label>New Product Name *</label><input id="manual-new-name" type="text" placeholder="e.g. Brake Pad Set"></div>
          <div class="field"><label>SKU / Code</label><input id="manual-new-sku" type="text" placeholder="Auto if empty"></div>
          <div class="field"><label>Category</label><input id="manual-new-category" type="text" placeholder="e.g. Brakes"></div>
          <div class="field"><label>Selling Price ₹</label><input id="manual-new-price" type="number" min="0" step="0.01" placeholder="e.g. 450"></div>
        </div>
      </div>
      <div class="field">
        <label>Step 2 · How much stock arrived? *</label>
        <input id="manual-qty" type="number" min="0.01" step="any" value="1" required inputmode="decimal">
        <p class="hint">Supports whole or decimal units (e.g. 10 pcs, 2.5 kg, 12.75 mtr)</p>
      </div>
      <div class="field">
        <label>Note (optional)</label>
        <input id="manual-note" type="text" placeholder="e.g. From ABC Spares, Bill #42">
      </div>
      <button type="submit" class="btn btn-primary btn-lg">➕ Add to Stock</button>
    </form>`;
  } else {
    html += renderBillUploadCard('add');
  }

  $('page').innerHTML = html;
  setTopbarActions('');
  if (addTab === 'manual') ensureProductDatalist();
  return html;
}

function renderBillModal() {
  applyBillModeUi();
  renderBillItems();
  document.getElementById('modal-bill').removeAttribute('hidden');
}

function closeBillModal() {
  document.getElementById('modal-bill').setAttribute('hidden', '');
  bill.busy = false;
  bill.progress = 0;
  if (bill.previewUrl) { try { URL.revokeObjectURL(bill.previewUrl); } catch (e) {} bill.previewUrl = ''; }
  const pw = document.getElementById('bill-preview-wrap');
  if (pw) pw.classList.add('hidden');
  billItems = [];
  billMeta = { hasGst: false, gstin: '', rawText: '', kind: '' };
}

function applyBillModeUi() {
  const isDeduct = bill.mode === 'deduct';
  const title = document.getElementById('modal-bill-title');
  if (title) title.textContent = isDeduct ? 'Bill Analysis — Deduct Stock' : 'Bill Analysis — Add Stock';
  const bmAdd = document.getElementById('bm-add');
  const bmDed = document.getElementById('bm-deduct');
  if (bmAdd) bmAdd.className = 'bill-mode-btn' + (isDeduct ? '' : ' active-add');
  if (bmDed) bmDed.className = 'bill-mode-btn' + (isDeduct ? ' active-deduct' : '');
  const dedOpts = document.getElementById('bill-deduct-opts');
  if (dedOpts) dedOpts.classList.toggle('hidden', !isDeduct);
  const confirmBtn = document.getElementById('bill-add');
  if (confirmBtn) {
    confirmBtn.textContent = isDeduct ? 'Deduct All from Stock' : 'Add All to Stock';
    confirmBtn.className = 'btn ' + (isDeduct ? 'btn-danger' : 'btn-success');
  }
}

function setBillMode(mode) {
  bill.mode = mode === 'deduct' ? 'deduct' : 'add';
  applyBillModeUi();
  renderBillItems();
}

function billFileSelected(input, mode) {
  if (input.files && input.files[0]) {
    const f = input.files[0];
    input.value = '';
    runBillAnalysis(f, mode || bill.mode || 'add');
  }
}

/* lazy CDN loaders — only fetched when the user actually uploads that file type.
   altUrl is a second CDN in case the first one is blocked/slow on the user's network. */
function loadScriptOnce(url, globalKey, altUrl) {
  if (window[globalKey]) return Promise.resolve(window[globalKey]);
  const tryLoad = function (src) {
    return new Promise(function (resolve, reject) {
      const s = document.createElement('script');
      s.src = src;
      s.onload = function () { window[globalKey] ? resolve(window[globalKey]) : reject(new Error(globalKey + ' failed to load')); };
      s.onerror = function () { reject(new Error('Could not load library (check internet) ' + globalKey)); };
      document.head.appendChild(s);
    });
  };
  return tryLoad(url).catch(function (e) {
    if (!altUrl) throw e;
    return tryLoad(altUrl);
  });
}

function setBillStatus(html) { const el = document.getElementById('modal-bill-status'); if (el) el.innerHTML = html; }

function setBillProgress(pct, label) {
  const wrap = document.getElementById('modal-bill-progress-wrap');
  if (!wrap) return;
  wrap.classList.remove('hidden');
  document.getElementById('modal-bill-progress-bar').style.width = Math.max(0, Math.min(100, pct)) + '%';
  document.getElementById('modal-bill-progress-text').textContent = label || (Math.round(pct) + '%');
}

/* Universal AI Vision extractor (Images + PDFs + Handwritten Bills) via BillEngine */
async function extractBillWithAI(file, mimeOverride) {
  const cfg = loadAiConfig();
  const mime = mimeOverride || file.type || (/\.pdf$/i.test(file.name || '') ? 'application/pdf' : 'image/png');
  const fullCfg = Object.assign({}, cfg, { serverAvailable: serverAiAvailable });

  if (window.BillEngine && BillEngine.extractWithAiVision) {
    // OpenAI Chat Completions only accepts images — if user has OpenAI key & uploads PDF, render pages to PNGs first!
    if (mime === 'application/pdf' && cfg.provider === 'openai' && cfg.apiKey && !serverAiAvailable) {
      try {
        const pdfjs = await loadScriptOnce('https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js', 'pdfjsLib', 'https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.min.js');
        pdfjs.GlobalWorkerOptions.workerSrc = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.worker.min.js';
        const pdf = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
        const all = [];
        for (let p = 1; p <= Math.min(pdf.numPages, 3); p++) {
          const page = await pdf.getPage(p);
          const vp = page.getViewport({ scale: 1.7 });
          const c = document.createElement('canvas');
          c.width = Math.round(vp.width); c.height = Math.round(vp.height);
          const ok = await renderPdfPage(page, vp, c, 30000);
          if (!ok) continue;
          const blob = await new Promise(res => c.toBlob(res, 'image/png'));
          if (blob) {
            const out = await BillEngine.extractWithAiVision(blob, 'image/png', state.products, fullCfg);
            if (out && out.items && out.items.length) all.push.apply(all, out.items);
          }
        }
        return all.length ? { items: all, engine: 'AI Vision (OpenAI PDF)' } : null;
      } catch (e) { return null; }
    }
    return await BillEngine.extractWithAiVision(file, mime, state.products, fullCfg);
  }
  return null;
}

async function saveAndTestQuickAi() {
  const provider = (document.getElementById('qai-provider') || {}).value || 'none';
  const apiKey = ((document.getElementById('qai-key') || {}).value || '').trim();
  const prev = loadAiConfig();
  if (provider === 'none' || provider === 'server') {
    saveAiConfig({ provider, apiKey: provider === 'none' ? '' : apiKey, model: prev.model || '' });
    billAiDrawerOpen = false;
    toast(provider === 'server' ? 'Switched to Server AI Vision proxy' : 'Switched to Local PDF & OCR Engine', 'success');
    render();
    return;
  }
  if (!apiKey) {
    toast('Paste your Gemini or OpenAI API key first', 'error');
    return;
  }
  toast('Testing API key…', 'info');
  try {
    let ok = false;
    if (provider === 'gemini') {
      const r = await withTimeout(fetch('https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=' + encodeURIComponent(apiKey), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ contents: [{ parts: [{ text: 'Reply with OK' }] }], generationConfig: { maxOutputTokens: 4 } }),
      }), 10000);
      ok = !!(r && r.ok);
    } else if (provider === 'openai') {
      const r = await withTimeout(fetch('https://api.openai.com/v1/models', {
        headers: { Authorization: 'Bearer ' + apiKey },
      }), 10000);
      ok = !!(r && r.ok);
    }
    if (!ok) {
      toast('API key test failed — check the key and try again', 'error');
      return;
    }
    saveAiConfig({ provider, apiKey, model: provider === 'gemini' ? 'gemini-2.5-flash' : 'gpt-4o-mini' });
    billAiDrawerOpen = false;
    toast('AI Vision verified & active! Upload any handwritten bill or PDF.', 'success');
    render();
  } catch (e) {
    toast('Could not reach AI provider (check internet)', 'error');
  }
}

function runBillTextAnalysis(mode) {
  const el = document.getElementById('bill-paste-text');
  const raw = el ? el.value.trim() : '';
  if (!raw) { toast('Paste some items or bill text first', 'error'); return; }
  bill.mode = mode === 'deduct' ? 'deduct' : 'add';
  bill.lastFile = null;
  bill.commitKey = 'commit-' + uid();
  billItems = [];
  billMeta = { hasGst: false, gstin: '', rawText: raw, kind: 'text' };
  const rescanBtn = document.getElementById('bill-rescan-hc');
  if (rescanBtn) rescanBtn.classList.add('hidden');
  let items = (window.BillEngine && BillEngine.parseQuickTextOrder) ? BillEngine.parseQuickTextOrder(raw) : [];
  if (!items.length) items = parseBillItems(raw);
  billTextDrawerOpen = false;
  finishBillAnalysis(items, 'Quick Text Order');
}

/* Generate a realistic printed invoice PNG on Canvas so anyone can test Add/Deduct OCR in 1 click */
function runSampleBillTest(mode) {
  const isDeduct = mode === 'deduct';
  const c = document.createElement('canvas');
  c.width = 1040;
  c.height = 680;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, c.width, c.height);

  ctx.fillStyle = '#f1f5f9';
  ctx.fillRect(36, 28, 968, 86);
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 2;
  ctx.strokeRect(36, 28, 968, 86);

  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 28px Arial, sans-serif';
  ctx.fillText(isDeduct ? 'RETAIL SALES / DISPATCH BILL' : 'SUPPLIER TAX INVOICE', 56, 66);
  ctx.fillStyle = '#475569';
  ctx.font = '16px Arial, sans-serif';
  ctx.fillText((isDeduct ? 'Bill No: SALE-1190' : 'Invoice No: INV-0842') + '   |   Date: 31/12/2026   |   GSTIN: 27AABCA1234F1Z5', 56, 98);

  const y0 = 148;
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(36, y0, 968, 42);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 18px Arial, sans-serif';
  ctx.fillText('Sr', 52, y0 + 27);
  ctx.fillText('Item Description', 120, y0 + 27);
  ctx.fillText('Qty', 580, y0 + 27);
  ctx.fillText('MRP', 710, y0 + 27);
  ctx.fillText('Amount', 860, y0 + 27);

  const shopType = getShopType();
  const defaults = shopType === 'kirana'
    ? [['1', 'Tata Sampann Toor Dal 1kg', '12', '175.00'], ['2', 'Fortune Mustard Oil 1L', '8', '168.00'], ['3', 'Aashirvaad Atta 10kg', '5', '445.00']]
    : shopType === 'cotton'
      ? [['1', 'Pure Cotton Poplin White 60x60', '25', '145.00'], ['2', 'Combed Cotton Yarn 40s Count', '10', '315.00'], ['3', 'Muslin Malmal Bleach Thaan', '4', '1950.00']]
      : [['1', 'Steel Rod 12mm', '15', '85.00'], ['2', 'Copper Wire 1.5mm', '8', '220.00'], ['3', 'LED Bulb 9W Cool White', '20', '120.00']];
  const sampleProds = state.products.slice(0, 3);
  const rows = isDeduct
    ? (sampleProds.length ? sampleProds.map((p, idx) => [String(idx + 1), p.name, String(Math.max(1, Math.min(3, Math.floor((p.quantity || 2) / 2) || 1))), num(p.unitPrice || 100).toFixed(2)]) : defaults.map(r => [r[0], r[1], '2', r[3]]))
    : (sampleProds.length ? [
        ['1', sampleProds[0].name, '15', num(sampleProds[0].unitPrice || 85).toFixed(2)],
        ['2', sampleProds[1] ? sampleProds[1].name : defaults[1][1], '8', num(sampleProds[1]?.unitPrice || defaults[1][3]).toFixed(2)],
        defaults[2],
      ] : defaults);

  let y = y0 + 42;
  let sub = 0;
  ctx.font = '19px Arial, sans-serif';
  rows.forEach((r, idx) => {
    const amt = num(r[2]) * num(r[3]);
    sub += amt;
    ctx.fillStyle = idx % 2 === 0 ? '#ffffff' : '#f8fafc';
    ctx.fillRect(36, y, 968, 52);
    ctx.strokeStyle = '#e2e8f0';
    ctx.strokeRect(36, y, 968, 52);
    ctx.fillStyle = '#0f172a';
    ctx.fillText(r[0], 52, y + 32);
    ctx.fillText(r[1], 120, y + 32);
    ctx.fillText(r[2], 580, y + 32);
    ctx.fillText(r[3], 710, y + 32);
    ctx.fillText(amt.toFixed(2), 860, y + 32);
    y += 52;
  });

  y += 30;
  const gst = sub * 0.18;
  ctx.fillStyle = '#334155';
  ctx.fillText('Subtotal:    ' + sub.toFixed(2), 680, y);
  ctx.fillText('GST (18%):   ' + gst.toFixed(2), 680, y + 32);
  ctx.font = 'bold 20px Arial, sans-serif';
  ctx.fillStyle = '#0f172a';
  ctx.fillText('Grand Total: ' + (sub + gst).toFixed(2), 680, y + 70);

  c.toBlob(function (blob) {
    if (!blob) return;
    const f = new File([blob], isDeduct ? 'sample_sales_bill.png' : 'sample_purchase_bill.png', { type: 'image/png' });
    runBillAnalysis(f, mode);
  }, 'image/png');
}

/* route the uploaded file by type: image / pdf / csv / excel with Universal BillEngine v48 */
async function runBillAnalysis(file, mode, opts) {
  if (!file) return;
  opts = opts || {};
  if (bill.busy) { toast('A bill is already being analyzed — please wait', 'info'); return; }
  if (window.SF && SF.validateUpload) {
    const v = SF.validateUpload(file, 'bill');
    if (!v.ok) { toast(v.error, 'error'); return; }
  }
  const ocrStarted = Date.now();
  bill.busy = true;
  bill.lastFile = file;
  bill.mode = mode === 'deduct' ? 'deduct' : 'add';
  bill.commitKey = 'commit-' + uid();
  billItems = [];
  billMeta = { hasGst: false, gstin: '', rawText: '', kind: '' };
  if (bill.previewUrl) { try { URL.revokeObjectURL(bill.previewUrl); } catch (e) {} bill.previewUrl = ''; }
  const pw = document.getElementById('bill-preview-wrap');
  const pi = document.getElementById('bill-preview-img');
  const isImage = !!(file.type && file.type.indexOf('image/') === 0);
  const ext = (file.name.split('.').pop() || '').toLowerCase();
  const isPdf = ext === 'pdf' || file.type === 'application/pdf';
  const rescanBtn = document.getElementById('bill-rescan-hc');
  if (rescanBtn) rescanBtn.classList.toggle('hidden', !(isImage || isPdf));

  if (isImage && pw && pi) {
    bill.previewUrl = URL.createObjectURL(file);
    pi.src = bill.previewUrl;
    pw.classList.remove('hidden');
  } else if (pw) {
    pw.classList.add('hidden');
  }
  applyBillModeUi();
  document.getElementById('modal-bill').removeAttribute('hidden');
  setBillProgress(2, 'Starting…');
  const runId = (bill.runId = (bill.runId || 0) + 1);
  const watchdog = setTimeout(function () {
    if (!bill.busy || bill.runId !== runId) return;
    bill.busy = false;
    setBillProgress(0);
    setBillStatus('⚠️ This bill is taking too long to read.<br><span style="font-size:12px">Keep this app open in the foreground and try again, or try High-Contrast Re-scan. You can also add items with ＋ Add Row.</span>');
  }, 180000);
  try {
    let text = '';
    let rows = null;
    let rowsBox = null;
    let engineItems = [];
    let engineTag = '';

    // 1. Try Multimodal AI Vision FIRST for BOTH Images AND PDFs (handles handwriting, complex tables & scans!)
    if (!opts.skipAi && (isImage || isPdf) && isAiVisionReady()) {
      setBillStatus('Analyzing with AI Vision (supports handwritten bills, PDFs & photos)…');
      setBillProgress(35, 'AI Vision reading line items…');
      const aiRes = await extractBillWithAI(file, isPdf ? 'application/pdf' : (file.type || 'image/png'));
      if (aiRes && aiRes.items && aiRes.items.length) {
        billMeta.rawText = 'Extracted via ' + (aiRes.engine || 'AI Vision');
        if (window.SF && SF.recordLatency) SF.recordLatency('ocr', Date.now() - ocrStarted);
        finishBillAnalysis(aiRes.items, aiRes.engine || 'AI Vision');
        clearTimeout(watchdog);
        bill.busy = false;
        return;
      }
    }

    if (isImage) {
      billMeta.kind = 'image';
      const pass1Mode = opts.highContrast ? 'binarize' : 'soft';
      setBillStatus(opts.highContrast ? 'Auto-deskewing & running High-Contrast OCR…' : 'Auto-deskewing, flattening shadows & reading bill…');
      const o = await ocrToRows(file, setBillProgress, null, pass1Mode);
      text = o.text; rowsBox = o.rows;
      if (window.BillEngine && rowsBox && rowsBox.length) {
        engineItems = BillEngine.extractItemsFromPageRows(rowsBox, null).items || [];
      }
      engineTag = opts.highContrast ? 'High-Contrast OCR' : 'Local OCR · 2D Table';

      // Score-based Intelligent Dual-Pass Retry: if Pass 1 has 0 items OR low confidence/score,
      // run Pass 2 (adaptive shadow-removal binarization) and keep whichever pass scores HIGHER!
      if (!opts.highContrast) {
        const cand1 = engineItems.length ? engineItems : ((rowsBox && rowsBox.length) ? parseBillRows(rowsBox) : []);
        const best1 = cand1.length ? cand1 : parseBillItems(text);
        const hiCount1 = best1.filter(x => x.confidence === 'high').length;
        const score1 = (window.BillEngine && BillEngine.scoreExtraction) ? BillEngine.scoreExtraction(best1, state.products) : (best1.length * 10);
        if (!best1.length || (hiCount1 < 2 && score1 < 32)) {
          setBillStatus('Running Pass 2 (High-Contrast Shadow Removal) for higher accuracy…');
          setBillProgress(55, 'Pass 2: High-contrast shadow removal…');
          const o2 = await ocrToRows(file, setBillProgress, null, 'binarize');
          const e2 = (window.BillEngine && o2.rows && o2.rows.length) ? (BillEngine.extractItemsFromPageRows(o2.rows, null).items || []) : [];
          const l2 = e2.length ? e2 : ((o2.rows && o2.rows.length) ? parseBillRows(o2.rows) : []);
          const best2 = l2.length ? l2 : parseBillItems(o2.text);
          const score2 = (window.BillEngine && BillEngine.scoreExtraction) ? BillEngine.scoreExtraction(best2, state.products) : (best2.length * 10);
          if (score2 > score1) {
            text = o2.text; rowsBox = o2.rows; engineItems = e2;
            engineTag = 'High-Contrast OCR (Best Pass)';
          }
        }
      }
    } else if (isPdf) {
      billMeta.kind = 'pdf';
      setBillStatus(opts.highContrast ? 'Rendering PDF pages with High-Contrast OCR…' : 'Reading PDF layout & table columns…');
      const res = await pdfBillText(file, setBillProgress, !!opts.highContrast, opts.highContrast ? 'binarize' : 'soft');
      text = res.text; rowsBox = res.rows; engineItems = res.items || [];
      engineTag = res.engine || (opts.highContrast ? 'PDF High-Contrast OCR' : 'PDF Smart Table');
    } else if (ext === 'csv' || ext === 'txt' || ext === 'tsv') {
      billMeta.kind = 'spreadsheet';
      rows = parseCsvRows(await file.text());
    } else if (ext === 'xlsx' || ext === 'xls') {
      billMeta.kind = 'spreadsheet';
      setBillStatus('Reading spreadsheet (scanning all sheets)…');
      await loadScriptOnce('https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js', 'XLSX', 'https://unpkg.com/xlsx@0.18.5/dist/xlsx.full.min.js');
      const buf = await file.arrayBuffer();
      const wb = window.XLSX.read(buf, { type: 'array' });
      let bestRows = [], bestCount = -1;
      for (const sheetName of (wb.SheetNames || []).slice(0, 8)) {
        const ws = wb.Sheets[sheetName];
        if (!ws) continue;
        const sRows = window.XLSX.utils.sheet_to_json(ws, { header: 1, blankrows: false, defval: '' });
        const sItems = mapSheetRows(sRows);
        if (sItems.length > bestCount) { bestCount = sItems.length; bestRows = sRows; }
      }
      rows = bestRows;
    } else {
      throw new Error('Unsupported file — use a bill photo, PDF, Excel (xlsx/xls) or CSV');
    }

    if (rows !== null) {
      billMeta.rawText = rows.map(r => r.join(' | ')).join('\n');
      setBillProgress(80, 'Mapping columns…');
      const items = mapSheetRows(rows);
      finishBillAnalysis(items, 'Spreadsheet');
    } else {
      setBillProgress(88, 'Verifying items & quantities…');
      billMeta.rawText = text;
      let items = engineItems && engineItems.length ? engineItems : [];
      if (!items.length && rowsBox && rowsBox.length) items = parseBillRows(rowsBox);
      if (!items.length && text) items = parseBillItems(text);
      if (!items.length && billMeta.kind === 'pdf' && !opts.highContrast) {
        setBillStatus('Scanned PDF detected — running High-Contrast OCR on pages…');
        try {
          const o = await pdfBillText(file, setBillProgress, true, 'binarize');
          if (o.text) billMeta.rawText = o.text;
          items = (o.items && o.items.length) ? o.items : [];
          if (!items.length && o.rows && o.rows.length) items = parseBillRows(o.rows);
          if (!items.length && o.text) items = parseBillItems(o.text);
          if (items.length) engineTag = 'PDF High-Contrast OCR';
        } catch (e2) {
          if (e2 && /could not be drawn/i.test(String(e2.message))) throw e2;
        }
      }
      if (window.SF && SF.recordLatency) SF.recordLatency('ocr', Date.now() - ocrStarted);
      finishBillAnalysis(items, engineTag || (billMeta.kind === 'image' ? 'Local OCR' : 'PDF Smart Table'));
    }
  } catch (err) {
    setBillProgress(0);
    let msg = err && err.message ? err.message : 'unknown error';
    if (/password|encrypt/i.test(msg)) msg = 'This PDF is password-protected — remove the password, or upload a photo of the bill instead.';
    msg = String(msg).replace(/[<>]/g, '');
    setBillStatus('❌ Could not analyze: ' + msg + '<br><span style="font-size:12px">You can still add items manually with the ＋ Add Row button below.</span>');
    openBillModal([]);
  }
  clearTimeout(watchdog);
  bill.busy = false;
}

/* OCR with word positions — lines become rows of {x, s} so we can read columns properly */
async function prepImage(src) {
  try {
    let bmp;
    if (src instanceof Blob) bmp = await createImageBitmap(src);
    else if (src && src.getContext) return src;          // already a canvas
    else {
      bmp = await new Promise((res, rej) => {
        const img = new Image();
        img.onload = () => res(img); img.onerror = rej;
        img.src = URL.createObjectURL(src);
      });
    }
    const w = bmp.width, h = bmp.height;
    if (!w || !h) return src;
    let scale = 1;
    if (w < 1000) scale = Math.min(2.2, 1300 / w);       // small/zoomed-out photo → enlarge
    else if (w > 2000) scale = 1600 / w;                 // huge → shrink for speed
    const c = document.createElement('canvas');
    c.width = Math.round(w * scale); c.height = Math.round(h * scale);
    const x = c.getContext('2d');
    x.drawImage(bmp, 0, 0, c.width, c.height);
    // grayscale + gentle contrast so shaded photos read better
    const d = x.getImageData(0, 0, c.width, c.height);
    const p = d.data;
    for (let i = 0; i < p.length; i += 4) {
      let g = 0.299 * p[i] + 0.587 * p[i + 1] + 0.114 * p[i + 2];
      g = (g - 128) * 1.25 + 128;
      g = g < 0 ? 0 : g > 255 ? 255 : g;
      p[i] = p[i + 1] = p[i + 2] = g;
    }
    x.putImageData(d, 0, 0);
    return c;
  } catch (e) { return src; }
}

function clusterWordsToRows(words) {
  const sorted = words.slice().sort((a, b) => a.y - b.y);
  const rows = [];
  let cur = [], base = null;
  const tol = 11;
  for (const w of sorted) {
    if (base === null || w.y - base <= tol) { cur.push(w); if (base === null) base = w.y; }
    else { rows.push(cur); cur = [w]; base = w.y; }
  }
  if (cur.length) rows.push(cur);
  return rows.map(r => r.sort((a, b) => a.x - b.x)).map(r => r.filter(w => w.s)).filter(r => r.length > 0);
}

function makeOcrWorker(onProgress) {
  return loadScriptOnce('https://cdn.jsdelivr.net/npm/tesseract.js@5.1.0/dist/tesseract.min.js', 'Tesseract', 'https://unpkg.com/tesseract.js@5.1.0/dist/tesseract.min.js')
    .then(async function () {
      const worker = await window.Tesseract.createWorker('eng', 1, {
        logger: m => {
          if (m.status === 'recognizing text' && onProgress) onProgress(10 + (m.progress || 0) * 70, 'Reading text — ' + Math.round((m.progress || 0) * 100) + '%');
          else if (onProgress) onProgress(10, m.status === 'loading tesseract core' ? 'Loading engine…' : 'Preparing — ' + m.status);
        },
      });
      try {
        // PSM 4 (variable-size column/receipt rows) + preserve_interword_spaces dramatically improves invoice table alignment!
        if (worker && worker.setParameters) {
          await worker.setParameters({ tessedit_pageseg_mode: '4', preserve_interword_spaces: '1' });
        }
      } catch (e) {}
      return worker;
    });
}

/* never let one slow step freeze the analysis forever (background-tab throttling, huge scans, offline CDN):
   resolves to null after ms milliseconds instead of hanging */
function withTimeout(p, ms) {
  return new Promise(function (resolve, reject) {
    let done = false;
    const t = setTimeout(function () { if (!done) { done = true; resolve(null); } }, ms);
    p.then(function (v) { if (!done) { done = true; clearTimeout(t); resolve(v); } })
      .catch(function (e) { if (!done) { done = true; clearTimeout(t); reject(e); } });
  });
}

/* pdf.js paints pages through requestAnimationFrame, and the browser throttles that when the tab is
   not focused — the drawing then never finishes. Swap rAF for a 0ms timer while we paint the page. */
async function renderPdfPage(page, viewport, canvas, timeoutMs) {
  const ctx = canvas.getContext('2d');
  const raf = window.requestAnimationFrame;
  window.requestAnimationFrame = function (cb) { return setTimeout(function () { cb(Date.now()); }, 0); };
  try {
    return await withTimeout(page.render({ canvasContext: ctx, viewport }).promise, timeoutMs || 45000);
  } finally {
    window.requestAnimationFrame = raf;
  }
}

async function ocrToRows(src, onProgress, sharedWorker, enhanceMode) {
  const own = !sharedWorker;
  const worker = sharedWorker || await makeOcrWorker(onProgress);
  const pre = (window.BillEngine && BillEngine.enhanceBillImage)
    ? await BillEngine.enhanceBillImage(src, enhanceMode || 'soft')
    : await prepImage(src);
  const rec = await withTimeout(worker.recognize(pre), 60000);
  if (!rec) { if (own) await worker.terminate(); return { text: '', rows: [] }; }
  const { data } = rec;
  if (own) await worker.terminate();
  const boxes = [];
  (data.blocks || []).forEach(b => (b.paragraphs || []).forEach(pa => (pa.lines || []).forEach(l => (l.words || []).forEach(w => {
    if (w && w.text && w.text.trim()) {
      const bb = w.bbox || { x0: 0, x1: 10, y0: 0, y1: 12 };
      boxes.push({ x0: bb.x0, x1: bb.x1, y0: bb.y0, y1: bb.y1, x: (bb.x0 + bb.x1) / 2, y: (bb.y0 + bb.y1) / 2, s: w.text.trim() });
    }
  }))));
  if (boxes.length >= 3) {
    const clustered = (window.BillEngine && BillEngine.clusterBoxesToRows)
      ? BillEngine.clusterBoxesToRows(boxes, true)
      : clusterWordsToRows(boxes);
    return { text: data.text || '', rows: clustered };
  }
  const text = data.text || '';
  return { text, rows: text.split(/\r?\n/).map(l => l.trim().split(/\s+/).map(s => ({ x: 0, x0: 0, x1: 10, xc: 5, y0: 0, y1: 12, yc: 6, h: 12, s }))).map(r => r.filter(w => w.s)).filter(r => r.length) };
}

async function ocrToText(file, onProgress) { return (await ocrToRows(file, onProgress)).text; }

/* PDF: process EACH page independently with BillEngine (inheriting Page 1 column spans onto Page 2+),
   so multi-page Tally/GST PDFs NEVER scramble rows across pages! */
async function pdfBillText(file, onProgress, forceOcr, enhanceMode) {
  const pdfjs = await loadScriptOnce('https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js', 'pdfjsLib', 'https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.min.js');
  pdfjs.GlobalWorkerOptions.workerSrc = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.worker.min.js';
  const buf = await file.arrayBuffer();
  const pdf = await pdfjs.getDocument({ data: new Uint8Array(buf) }).promise;
  let text = '';
  let rows = [];
  let items = [];
  let inheritedStruct = null;
  let needsOcr = [];
  const maxPages = Math.min(pdf.numPages, 6);
  for (let i = 1; i <= maxPages; i++) {
    if (onProgress) onProgress(5 + (i / maxPages) * 40, 'Page ' + i + ' / ' + maxPages + '…');
    const page = await pdf.getPage(i);
    if (forceOcr) { needsOcr.push(page); continue; }
    let pageRows = [];
    try {
      const tc = await page.getTextContent();
      pageRows = (window.BillEngine && BillEngine.pdfTextContentToRows) ? BillEngine.pdfTextContentToRows(tc) : textContentToRows(tc);
    } catch (e) { pageRows = []; }
    const pageText = pageRows.map(r => r.map(w => w.s).join(' ')).join('\n');
    const letters = (pageText.match(/[A-Za-z]/g) || []).length;
    if (letters >= 30) {
      text += '\n' + pageText;
      rows = rows.concat(pageRows);
      if (window.BillEngine && BillEngine.extractItemsFromPageRows) {
        const res = BillEngine.extractItemsFromPageRows(pageRows, inheritedStruct);
        if (res.structure) inheritedStruct = res.structure;
        if (res.items && res.items.length) items = items.concat(res.items);
      }
    } else {
      needsOcr.push(page);
    }
  }
  if (!forceOcr && onProgress) onProgress(48, needsOcr.length ? 'Scanned page found — reading it like a photo…' : 'Verifying columns…');
  const ocrPages = needsOcr.slice(0, 4);
  let shared = null;
  let renderStalled = false;
  let ocrStruct = inheritedStruct;
  try {
    if (ocrPages.length) shared = await makeOcrWorker(onProgress);
    let done = 0;
    for (const page of ocrPages) {
      done++;
      if (onProgress) onProgress(50 + (done / ocrPages.length) * 30, 'Reading page ' + done + ' / ' + ocrPages.length + ' as image (OCR)…');
      try {
        const base = page.getViewport({ scale: 1 });
        const scale = Math.max(1.2, Math.min(2.2, 1800 / Math.max(base.width, 1)));
        const viewport = page.getViewport({ scale });
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(viewport.width); canvas.height = Math.round(viewport.height);
        const painted = await renderPdfPage(page, viewport, canvas, 45000);
        if (!painted) { renderStalled = true; continue; }
        const o = await ocrToRows(canvas, onProgress, shared, enhanceMode || 'soft');
        text += '\n' + o.text;
        rows = rows.concat(o.rows);
        if (window.BillEngine && BillEngine.extractItemsFromPageRows && o.rows && o.rows.length) {
          const res = BillEngine.extractItemsFromPageRows(o.rows, ocrStruct);
          if (res.structure) ocrStruct = res.structure;
          if (res.items && res.items.length) items = items.concat(res.items);
        }
      } catch (e) {}
    }
  } finally {
    if (shared) { try { await shared.terminate(); } catch (e) {} }
  }
  if (renderStalled && !rows.length && !text.trim()) {
    throw new Error('The PDF pages could not be drawn by the browser. Keep this app open in the foreground and try again.');
  }
  return { text, rows, items, engine: ocrPages.length && !inheritedStruct ? 'PDF Scanned OCR' : 'PDF Smart Table' };
}

/* rebuild visual rows from pdf.js text items (same y = same row of {x, s} words).
   Many invoice PDFs put a whole line in ONE text item ("1 PVC Pipe 45.00 10 450.00") —
   here we split it into words and estimate each word's x inside the item box, so the
   column readers still see real positions instead of one flat blob. */
function textContentToRows(tc) {
  const words = [];
  const pushWords = (str, x0, y, w) => {
    const toks = str.split(/\s+/).filter(Boolean);
    if (!toks.length) return;
    if (toks.length === 1) { words.push({ x: x0 + w / 2, y, s: toks[0] }); return; }
    // distribute tokens across the item box by their character offset (item.width is the full text width).
    // these x positions are only ESTIMATES (marked est) — rows where most words are estimated are read
    // by the pattern reader instead of the column reader
    const total = Math.max(str.length, 1);
    let cursor = 0;
    toks.forEach(t => {
      let at = str.indexOf(t, cursor);
      if (at < 0) at = cursor;
      cursor = at + t.length;
      const frac = (at + t.length / 2) / total;
      words.push({ x: x0 + w * frac, y, s: t, est: 1 });
    });
  };
  (tc.items || []).forEach(it => {
    const str = String(it.str == null ? '' : it.str);
    if (!str.trim()) return;
    const x0 = it.transform ? (it.transform[4] || 0) : 0;
    const y = it.transform ? (it.transform[5] || 0) : 0;
    const w = Math.abs(it.width || 0);
    const h = Math.abs(it.height || 0) || 0;
    // some PDF writers keep a whole page / paragraph in ONE text item with \n inside —
    // split it into visual lines so a paragraph is not read as a single giant row
    const segs = str.split(/\r?\n/);
    if (segs.length > 1) {
      const lineH = h > 0 ? Math.max(h * 1.15, 6) : 12;
      const maxLen = Math.max.apply(null, segs.map((s, i) => s.length).filter(n => n > 0).concat([1]));
      segs.forEach((seg, idx) => {
        if (!seg.trim()) return;
        const segW = w * Math.min(1, seg.length / maxLen);
        pushWords(seg, x0, y - idx * lineH, segW);
      });
      return;
    }
    pushWords(str, x0, y, w);
  });
  // cluster by y — same visual line may differ a few points (different font sizes / superscripts)
  const sorted = words.sort((a, b) => b.y - a.y || a.x - b.x);
  const rows = [];
  let cur = [], base = null;
  const tol = 4;
  for (const w of sorted) {
    if (base === null || Math.abs(w.y - base) <= tol) { cur.push(w); if (base === null) base = w.y; }
    else { rows.push(cur); cur = [w]; base = w.y; }
  }
  if (cur.length) rows.push(cur);
  return rows.map(r => r.sort((a, b) => a.x - b.x)).filter(r => r.length);
}

function parsePdfWords(text) {
  return String(text).split(/\r?\n/).map(l => l.trim().split(/\s+/).map(s => ({ x: 0, s }))).map(r => r.filter(w => w.s)).filter(r => r.length);
}

function parseCsvRows(txt) {
  const rows = [];
  let cur = [''], inQ = false, row = [];
  const line = String(txt || '').replace(/\r\n?/g, '\n');
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQ) {
      if (ch === '"' && line[i + 1] === '"') { cur[0] += '"'; i++; }
      else if (ch === '"') inQ = false;
      else cur[0] += ch;
    } else if (ch === '"') inQ = true;
    else if (ch === ',' || ch === '\t' || ch === ';') { row.push(cur[0]); cur = ['']; }
    else if (ch === '\n') { row.push(cur[0]); rows.push(row); row = []; cur = ['']; }
    else cur[0] += ch;
  }
  if (cur[0] !== '' || row.length) { row.push(cur[0]); rows.push(row); }
  return rows.filter(r => r.some(c => String(c).trim() !== ''));
}

/* map a spreadsheet (header row + data rows) into stock items */
function mapSheetRows(rows) {
  const KW = {
    name: ['item', 'product', 'name', 'description', 'particular', 'goods', 'spare', 'material', 'article', 'commodity', 'fabric'],
    qty: ['qty', "q'ty", 'quantity', 'nos', 'count', 'pcs', 'units', 'stock', 'no of', 'weight', 'meters', 'mtrs'],
    unit: ['unit', 'uom', 'u/m', 'pack'],
    price: ['mrp', 'm\\.r\\.p', 'm r p', 'max retail', 'rate', 'price', 'selling', 'sale', 'unit price', 'per unit'],
    cost: ['cost', 'purchase', 'buy', 'cp'],
    category: ['category', 'type', 'group', 'class'],
    sku: ['sku', 'code', 'part', 'p/n', 'partno', 'lot'],
    brand: ['brand', 'company', 'make', 'manufacturer', 'mill'],
    barcode: ['barcode', 'bar code', 'ean', 'upc'],
  };
  const isDateStr = s => {
    const t = String(s).trim();
    if (!/^\d{1,2}[\/.\-]\d{1,2}([\/.\-]\d{2,4})?$/.test(t)) return false;
    const sep = /[\/\-]/.test(t) ? t.split(/[\/\-]/) : (t.split('.').length === 3 ? t.split('.') : null);
    if (!sep) return false;                                     // "1.5" / "45.00" are prices, not dates
    const pr = sep.map(Number);
    return pr[0] >= 1 && pr[0] <= 31 && pr[1] >= 1 && pr[1] <= 12;
  };
  const parseNum = v => {
    const s = String(v == null ? '' : v).replace(/(rs\.?|inr)/gi, '').replace(/[₹₨$,]/g, '').trim();
    if (!s || isDateStr(s)) return 0;
    const m = s.match(/^(\d+(?:\.\d+)?)/);            // "10 PCS" → 10
    return m ? parseFloat(m[1]) : 0;
  };
  /* a column that just counts rows (1, 2, 3, …) is a serial column — never a quantity */
  const isSerialCol = vals => {
    const nums = vals.filter(v => String(v == null ? '' : v).trim() !== '').map(parseNum).filter(n => !isNaN(n));
    if (nums.length < 3 || nums[0] < 1 || nums[0] > 2) return false;
    for (let i = 1; i < nums.length; i++) if (nums[i] !== nums[i - 1] + 1) return false;
    return true;
  };
  // header row: scan up to 40 rows (handles Tally/Busy Excel exports with 20+ banner rows!) + merge 2-row wrapped headers
  let hdrIdx = -1, header = null;
  for (let i = 0; i < Math.min(rows.length, 40); i++) {
    const cells = rows[i].map(c => String(c == null ? '' : c).toLowerCase().trim());
    let hits = 0, hasName = false;
    cells.forEach(c => {
      if (!c) return;
      Object.keys(KW).forEach(k => { if (KW[k].some(w => c === w || c.indexOf(w) >= 0)) { hits++; if (k === 'name') hasName = true; } });
    });
    if (hits >= 2 && hasName) {
      hdrIdx = i;
      header = cells.slice();
      // Merge 2nd wrapped header line if it has header keywords and no data numbers
      if (i + 1 < rows.length) {
        const nxt = rows[i + 1].map(c => String(c == null ? '' : c).toLowerCase().trim());
        const nxtHasVal = nxt.some(c => /\d[.,]\d{2}/.test(c) || /^\d{5,}$/.test(c));
        const nxtHits = nxt.filter(c => c && Object.keys(KW).some(k => KW[k].some(w => c === w || c.indexOf(w) >= 0))).length;
        if (!nxtHasVal && nxtHits >= 1) {
          for (let ci = 0; ci < Math.max(header.length, nxt.length); ci++) {
            header[ci] = ((header[ci] || '') + ' ' + (nxt[ci] || '')).trim();
          }
          hdrIdx = i + 1;
        }
      }
      break;
    }
  }
  let col;
  if (header) {
    const colOf = (list, excl) => header.findIndex(c => list.some(w => c && (c === w || (new RegExp(w, 'i')).test(c))) && !(excl && excl.some(x => new RegExp(x, 'i').test(c))));
    col = {
      name: colOf(KW.name, ['brand', 'company', 'party name']), qty: colOf(KW.qty, ['discount', 'unit price', 'unit cost', 'per unit']), unit: colOf(KW.unit, ['unit price', 'unit cost', 'per unit', 'units']), price: colOf(KW.price), cost: colOf(KW.cost),
      category: colOf(KW.category), sku: colOf(KW.sku, ['particular']), brand: colOf(KW.brand), barcode: colOf(KW.barcode),
    };
    // MRP column wins for the price — user adds stock with MRP (e.g. Rate vs MRP both present in GST bills)
    const mi = header.findIndex(c => /mrp|m\.r\.p|m r p|max retail/.test(c));
    if (mi >= 0 && mi !== col.name && mi !== col.qty) col.price = mi;
    // sanity: same column can't be both name and qty/price (e.g. tiny header)
    if (col.name >= 0 && col.qty === col.name) col.qty = -1;
    if (col.name >= 0 && col.price === col.name) col.price = -1;
  } else {
    // no header → infer columns from the data itself
    const data = rows.filter(r => r.some(c => String(c || '').trim()));
    const nCol = Math.max.apply(null, data.map(r => r.length));
    const stats = [];
    for (let c = 0; c < nCol; c++) {
      let numeric = 0, smallInt = 0, filled = 0, sum = 0, decimals = 0;
      const vals = data.map(r => r[c]);
      vals.forEach(v => {
        if (v == null || String(v).trim() === '') return;
        filled++;
        const n = parseNum(v);
        if (n > 0) { numeric++; sum += n; if (n === Math.round(n) && n <= 2000) smallInt++; if (String(v).indexOf('.') >= 0) decimals++; }
      });
      stats.push({ filled, numeric, smallInt, avg: filled ? sum / filled : 0, decimals, vals });
    }
    const numericCols = [];
    for (let c = 0; c < nCol; c++) {
      if (stats[c].filled >= 2 && stats[c].numeric / stats[c].filled >= 0.8 && !isSerialCol(stats[c].vals)) numericCols.push(c);
    }
    let nameC = -1, qtyC = -1, priceC = -1;
    for (let c = 0; c < nCol; c++) {
      if (stats[c].filled >= 2 && stats[c].numeric / stats[c].filled < 0.4) { nameC = c; break; }
    }
    if (numericCols.length >= 2) {
      const [a, b] = numericCols;
      const decA = stats[a].decimals > stats[a].numeric / 2, decB = stats[b].decimals > stats[b].numeric / 2;
      if (decA && !decB) { priceC = a; qtyC = b; }
      else if (decB && !decA) { priceC = b; qtyC = a; }
      else if (stats[a].avg !== stats[b].avg) { priceC = stats[a].avg > stats[b].avg ? a : b; qtyC = stats[a].avg > stats[b].avg ? b : a; }
      else { qtyC = numericCols[numericCols.length - 1]; priceC = numericCols.find(c => c !== qtyC) || -1; } // last col = quantity (S.No | Description | MRP | Qty)
    } else if (numericCols.length === 1) {
      const c = numericCols[0];
      const vals = stats[c].vals.filter(v => String(v).trim() !== '').map(parseNum).filter(n => n > 0);
      const big = vals.filter(n => n > 500).length > vals.length / 2;
      if (big) priceC = c; else qtyC = c;
    }
    col = { name: nameC, qty: qtyC, price: priceC, cost: -1, category: -1, sku: -1, brand: -1, barcode: -1 };
    if (col.name === -1) col.name = numericCols.length && (nameC === -1) ? -1 : 0;
    if (col.name === -1) { // every column numeric? longest-numeric col becomes name? unlikely — bail with col 1 name
      col.name = 1;
    }
  }
  const start = header ? hdrIdx + 1 : 0;
  const items = [];
  for (let i = start; i < rows.length; i++) {
    const r = rows[i].map(c => String(c == null ? '' : c).trim());
    const name = col.name >= 0 ? r[col.name] : r[0];
    if (!name || !/[a-z]/i.test(name) || isDateStr(name)) continue;
    if (items.length > 0 && /^(?:sub\s*[-]?\s*total|grand\s*total|invoice\s*total|net\s*(?:amount|payable)|total\b|hsn[\s\/]*summary|tax\s*summary)/i.test(name)) break;
    if (/^(?:total\b|sub\s*total|grand\s*total|amount\s*in\s*words|bill\s*no|invoice\s*no|cgst\b|sgst\b|igst\b|round\s*off)/i.test(name)) continue;
    if (header && name === header[col.name]) continue;     // repeated header row
    const rawQtyCell = col.qty >= 0 ? String(r[col.qty] || '') : '';
    let qty = col.qty >= 0 ? parseNum(rawQtyCell) : 0;
    let unit = (col.unit >= 0 && r[col.unit]) ? String(r[col.unit]).trim().toLowerCase() : '';
    if (!unit && rawQtyCell) {
      const um = rawQtyCell.match(/\d+(?:\.\d+)?\s*([a-z]+)/i);
      if (um && BILL_UNIT_WORDS.test(um[1])) unit = um[1].toLowerCase();
    }
    if (!qty) qty = 1;
    if (qty > 100000) qty = 1;                        // a year/date leaked in → don't trust
    const price = col.price >= 0 ? parseNum(r[col.price]) : 0;
    const it = {
      name,
      qty: roundQty(qty),
      unit,
      price,
      costPrice: col.cost >= 0 ? parseNum(r[col.cost]) : 0,
      category: col.category >= 0 ? r[col.category] : '',
      sku: col.sku >= 0 ? r[col.sku] : '',
      brand: col.brand >= 0 ? r[col.brand] : '',
      barcode: col.barcode >= 0 ? r[col.barcode] : '',
    };
    if (!it.price && it.costPrice) it.price = it.costPrice;
    items.push(it);
  }
  return items;
}

/* ================= VISUAL-COLUMN BILL PARSER =================
   Reads rows of positioned words like a human looks at a bill:
   names on the left, qty in the middle, amount on the right. */

// Precision metadata/footer filter: NEVER deletes real products like "Bosch GST 650 Jigsaw",
// "Round Head Screw", "Packing Tape", "Total Quartz Oil", "Wheel Balance Weight", "Mobile Holder", "Online UPS"
const BILL_SKIP_RE = /(?:\b(?:gst\s*invoice|tax\s*invoice|proforma\s*invoice|retail\s*invoice|cash\s*memo|gstin|thank\s*you|subtotal|sub\s*total|cgst|sgst|igst|utgst|grand\s*total|round(?:ed)?\s*off|amount\s*(?:chargeable\s+)?in\s*words|declared|hereby|subject\s*to\s+[a-z]+\s+jurisdiction|customer\s*(?:name|signature|gst)|buyer\s*(?:order|name)|consignee|bill\s*to|ship\s*to|sold\s*to|delivery\s*note|delivery\s*charge|shipping\s*(?:charge|fee)?|packing\s*charges?|service\s*charge|order\s*no|p\.?o\.?\s*no|hsn\s*(?:code|summary|\/sac)|sac\s*code|amount\s*paid|previous\s*balance|balance\s*due|carried\s*forward|page\s+\d+\s+of\s+\d+|original\s+for\s+recipient|duplicate\s+for\s+transporter|goods\s*once|terms\s*(?:&|and)\s*conditions|taxable\s*val(?:ue)?|freight\s*(?:charge)?|rupees?\s+[a-z]+\s+only|vehicle\s*no|e-?way\s*bill|net\s*payable|cash\s*(?:paid|tendered|received)|visa\s*tend|mastercard|change\s+due|bank\s+name|bank\s+details|ifsc|a\/?c\s*no|jurisdiction|place\s+of\s+supply|state\s*code|lorry\s*no|challan\s*no|dispatch\s*doc|despatch\s*doc|authori[sz]ed\s*signatory|sales\s*tax)\b|\b(?:invoice|bill)\s*(?:no\.?|num|#|:)|\b(?:date|dated|pan|cin|phone|mobile|tel|address|cashier|salesman|transport|email|branch|destination)\s*(?:no\.?|:)|\b(?:buyer)\s*\(|\b(?:discount|refund)\s*(?:total|amt|:)|\bwww\.|e\.?&\.?o\.?e|^\s*(?:gst|vat|cess|tax|total)\s*(?:\(\s*\d+(?:\.\d+)?\s*%\s*\)|\d+(?:\.\d+)?\s*%|@|\s*:|$))/i;
const BILL_STOP_RE = /^(?:sub\s*[-]?\s*total\b|grand\s+total\b|invoice\s+total\b|bill\s+total\b|net\s+(?:amount|total|payable)\b|total\s*(?:[:=\-]|amount|qty|quantity|taxable|value|invoice|rs\.?|inr|₹|\$|\d|$)|calculation\s+summary\b|tax\s+(?:amount\s+)?breakdown\b|hsn(?:\/sac)?[\s\-]*summary\b|amount\s+(?:chargeable\s+)?in\s+words\b|bank\s+details\b|terms\s*(?:&|and)\s*conditions\b)/i;
const BILL_UNIT_WORDS = /^(nos?|no\.?|pcs?|pieces?|units?|box(?:es)?|packs?|pkts?|packets?|bags?|tins?|cans?|drums?|bottles?|btl|jars?|sets?|pairs?|sheets?|strips?|cartons?|ctns?|quantities|ltrs?|litres?|liters?|l|ml|kgs?|kg|kilos?|gms?|grams?|g|quintal|qtl|tons?|mt|metres?|meters?|mtrs?|m|ft|feet|rft|sqft|sqmt|yards?|yds?|yd|gaj|gaz|thaan|than|thaans|bales?|hanks?|cones?|spools?|bolts?|sarees?|suits?|cuts?|panels?|dozen|doz|dz|darjan|rolls?|bundles?|bdl|coil|coils|lengths?|rods?|nag|nags|peti|katta|bori|dabba|patta|pouches?|sachets?|trays?|crates?|bars?|cakes?|tubes?|vials?|tabs?|caps?|blister)$/i;
const BILL_CURR_WORDS = /^(rs\.?|inr|₹|\$|€|£|aed)$/i;
const BILL_MRP_TOKEN_RE = /^(m\.?r\.?p\.?)[:.=]?$/i;
const BILL_MRP_RE = /(?:m\.?r\.?p\.?)\s*[:=]?\s*(?:₹|rs\.?|inr|\$)?\s*([\d,]+(?:\.\d{1,2})?)/i;

/* robust number parser — handles Indian commas, European decimals, Devanagari digits & OCR repair */
function billParseNum(s) {
  if (window.BillEngine && BillEngine.cleanNum) {
    const v = BillEngine.cleanNum(s, true);
    if (v !== null) return v;
  }
  const str = String(s || '').replace(/[₹$₨€£]/g, '').replace(/^rs\.?/i, '').replace(/,/g, '').trim();
  const m = str.match(/(\d+(?:\.\d+)?)/);
  return m ? parseFloat(m[1]) : 0;
}

/* is this word a plain number? (dates, GST%, serial "1.", GSTIN numbers excluded) */
function billNumWord(s) {
  const raw = String(s).trim();
  if (/^\d{1,3}[.)]$/.test(raw)) return false;                  // list serial "1."
  // dates: 25/10/26, 25-10-2026, 25.10.2026 — but NOT prices like 1.5 / 45.00
  if (/^\d{1,2}\/\d{1,2}(\/\d{2,4})?$/.test(raw)) {
    const p = raw.split('/').map(Number);
    if (p[0] >= 1 && p[0] <= 31 && p[1] >= 1 && p[1] <= 12) return false;
  }
  if (/^\d{1,2}-\d{1,2}(-\d{2,4})?$/.test(raw)) {
    const p = raw.split('-').map(Number);
    if (p[0] >= 1 && p[0] <= 31 && p[1] >= 1 && p[1] <= 12) return false;
  }
  if (/^\d{1,2}\.\d{1,2}\.\d{2,4}$/.test(raw)) return false;    // dotted date needs all three parts
  if (/^\d{1,3}(\.\d{1,2})?%$/.test(raw)) return false;         // GST 18%
  if (!/^\d[\d,]*(\.\d{1,2})?$/.test(raw)) return false;
  const v = parseFloat(raw.replace(/,/g, ''));
  if (!isFinite(v) || v <= 0) return false;
  if (raw.replace(/\D/g, '').length > 7) return false;          // phone / huge ids
  return true;
}

/* split OCR-glued words: "Rs540" → [Rs|540], "3nos" → [3|nos], "30x" → [30|x], "4.Brass" → [4.|Brass], "MRP:450" → [MRP|450] */
function billSplitWord(w) {
  const s = String(w.s);
  const mk = (x, t) => ({ x, s: t, est: w.est ? 1 : 0 });
  let m = s.match(/^(\d{1,5})\s*[x×]$/i); if (m) return [mk(w.x, m[1]), mk(w.x + 1, 'x')];
  m = s.match(/^qty[^0-9]*(\d{1,5})$/i); if (m) return [mk(w.x, 'Qty'), mk(w.x + 1, m[1])];
  m = s.match(/^m(?:\.?r\.?p\.?)?[:=]?(\d[\d,]*(?:\.\d{1,2})?)$/i); if (m) return [mk(w.x, 'MRP'), mk(w.x + 1, m[1])];
  m = s.match(/^(\d{1,5})(nos?|no\.?|pcs|pieces?|units?|boxes?|packs?|pairs?|ltrs?|litres?|liters?|ml|kgs?|gms?|grams?|dozen)$/i); if (m) return [mk(w.x, m[1]), mk(w.x + 1, m[2])];
  m = s.match(/^(?:₹|\$|rs\.?|inr)(\d[\d,]*(?:\.\d{1,2})?)$/i); if (m) return [mk(w.x, s.slice(0, s.length - m[1].length)), mk(w.x + 1, m[1])];
  m = s.match(/^(\d{1,5})\.(?=[A-Za-z])/); if (m) return [mk(w.x, m[1] + '.'), mk(w.x + 1, s.slice(m[1].length + 1))];
  return [{ x: w.x, s, est: w.est ? 1 : 0 }];
}

/* a "floating" number is NOT part of the item name: it sits at a line edge
   or right next to a currency / unit / x symbol. Interior numbers (Gear Oil
   90 GL) stay in the name. */
function billFloatingNum(words, i) {
  const prev = ((words[i - 1] || {}).s || '').trim();
  const next = ((words[i + 1] || {}).s || '').trim();
  if (!next) return true;                                        // last word
  if (BILL_CURR_WORDS.test(next) || BILL_UNIT_WORDS.test(next.replace(/[.:]$/, ''))) return true;
  if (/^[x×@]$/i.test(next)) return true;
  if (billNumWord(next)) return true;                            // number followed by another number → the pair is qty/price, not the name
  if (BILL_CURR_WORDS.test(prev)) return true;
  if (i === 0) return true;
  return false;
}

/* classify a header word into a table column role */
function billHeaderRole(label) {
  const t = String(label).toLowerCase().replace(/[^a-z0-9]/g, '');
  if (!t || t.length > 20) return '';
  if (/(mrp|maxretail|retailprice|listprice)/.test(t)) return 'mrp';
  if (/(qty|quantity|qnty)/.test(t) || /^(qt|nos|pcs|units?|stock|count)$/.test(t)) return 'qty';
  if (/(rate|price)/.test(t)) return 'rate';
  if (/^(am|amt|amount|total|value|net|linetotal|gross|taxable)/.test(t)) return 'amount';
  if (/(discount|disc|rebate)/.test(t)) return 'discount';
  if (/(gst|tax|vat|cgst|sgst|igst|cess)/.test(t)) return 'tax';
  if (/(hsn|sac|sku|code|partno|partnumber|barcode|ean|upc|catalog|catno|model|size|batch|expiry|uom|unit|brand|company|make|pack|exp)/.test(t)) return 'other';
  if (/(desc|particular|item|product|goods|material|article|commodity|name)/.test(t)) return 'name';
  return 'other';
}

/* detect the table header row and the role of every column (Description / Qty / MRP / Rate / Amount / HSN / SKU ...) */
function detectBillColumns(rows) {
  for (let i = 0; i < Math.min(rows.length, 40); i++) {
    const raw = rows[i] || [];
    // a header row carries no values: skip rows with numbers, "MRP:450", or decimal prices.
    // (tax-rate words like "18%" are allowed inside a header)
    const hasValue = raw.some(w => {
      const s = String(w.s).trim();
      if (/^\d{1,3}\s*%$/.test(s)) return false;
      return /^\d/.test(s) || /[:=]\s*\d/.test(s) || /\d[.,]\d/.test(s);
    });
    if (hasValue) continue;                     // an item line is not a header
    const cols = [];
    raw.forEach(w => {
      const label = String(w.s).trim();
      if (!label) return;
      const role = billHeaderRole(label);
      if (!role) return;
      if (role !== 'other' && cols.some(c => c.role === role)) return;   // first column of each role wins
      cols.push({ x: w.x, role, label });
    });
    const hasQty = cols.some(c => c.role === 'qty');
    const hasMoney = cols.some(c => c.role === 'mrp' || c.role === 'rate' || c.role === 'amount');
    const hasName = cols.some(c => c.role === 'name');
    if (hasMoney && (hasQty || hasName)) {
      cols.sort((a, b) => a.x - b.x);
      const at = r => { const c = cols.find(x => x.role === r); return c ? c.x : -1; };
      return { hdrIdx: i, cols, qtyX: at('qty'), mrpX: at('mrp'), rateX: at('rate'), amtX: at('amount') };
    }
  }
  return null;
}

/* read a data row using the detected table columns (most reliable path) */
function parseRowByColumns(words, cols) {
  const colAt = x => {
    let best = null, bd = Infinity;
    cols.cols.forEach(c => { const d = Math.abs(c.x - x); if (d < bd) { bd = d; best = c; } });
    return best || { role: 'other', x: 0 };
  };
  const nums = [];
  words.forEach((w, i) => {
    if (billNumWord(w.s)) nums.push({ i, v: billParseNum(w.s), x: w.x, role: colAt(w.x).role });
  });
  if (!nums.length) return null;
  const firstNumX = Math.min.apply(null, [cols.qtyX, cols.mrpX, cols.rateX, cols.amtX].filter(x => x >= 0).concat([Infinity]));
  // name = words left of the money/qty columns, but never from code/hsn/serial/unit columns
  const nameToks = [];
  const codeCol = c => /(hsn|sac|sku|code|part|barcode|ean|upc|catalog|catno|batch|expiry|serial|^\s*s\.?\s*r?\.?\s*no\.?\s*$|^\s*no\.?\s*$)/i.test(String(c.label || '').trim());
  words.forEach(w => {
    const t = String(w.s).replace(/^[.\-:–—,()|]+|[.\-:–—,()|]+$/g, '');
    if (!t) return;
    const col = colAt(w.x);
    const role = col.role;
    if (role === 'qty' || role === 'mrp' || role === 'rate' || role === 'amount' || role === 'discount' || role === 'tax') return;
    if (codeCol(col)) return;                       // never take codes (HSN / SKU / serial) into the name
    if (BILL_MRP_TOKEN_RE.test(t) || /^(qty|quantity|amount|amt|total|rate|price|hsn|gst|gstin)$/i.test(t)) return;
    if (BILL_CURR_WORDS.test(t) || /^[x×@]$/i.test(t)) return;
    if (w.x >= firstNumX - 4) return;
    nameToks.push(t);
  });
  let name = nameToks.join(' ').replace(/\s{2,}/g, ' ').trim();
  name = name.replace(/^(?:\d{1,3}[.)]?\s+)+/, '');        // leading serial "1." / "1 " / "12)"
  // no readable name column (e.g. the bill only has a code column)? keep going anyway —
  // the caller can borrow the name from the heuristic reader but still use these columns for qty / MRP
  const hasName = /[a-z]/i.test(name) && name.replace(/[^a-z]/gi, '').length >= 2;
  if (!hasName) name = '';

  const used = new Set();
  const takeRole = r => {
    const c = nums.find(n => n.role === r && !used.has(n.i));
    if (c) { used.add(c.i); return c; }
    return null;
  };
  const takeNear = (X, tol) => {
    if (!(X >= 0)) return null;
    const c = nums.filter(n => !used.has(n.i) && n.v < 10000000).sort((a, b) => Math.abs(a.x - X) - Math.abs(b.x - X))[0];
    if (!c || Math.abs(c.x - X) > (tol || 55)) return null;
    used.add(c.i);
    return c;
  };
  let qn = takeRole('qty') || takeNear(cols.qtyX, 55);
  const amtN = takeRole('amount') || takeNear(cols.amtX, 55);
  const mrpN = takeRole('mrp') || takeNear(cols.mrpX, 55);
  const rateN = takeRole('rate') || takeNear(cols.rateX, 55);

  let qty = qn ? qn.v : 0;
  if (!qty && rateN && amtN && rateN.v > 0) {
    const q = amtN.v / rateN.v;
    if (q > 0 && q <= 100000 && Math.abs(q - Math.round(q)) < 0.01) qty = Math.round(q);
  }
  if (!(qty > 0)) {
    if (amtN || mrpN || rateN) qty = 1;             // services / bills without a qty column
    else return null;
  }
  if (qty > 100000) return null;

  let price = 0;
  if (mrpN && mrpN.v > 0) price = mrpN.v;
  else if (rateN && rateN.v > 0) price = rateN.v;
  else if (amtN && amtN.v > 0) price = qty > 1 ? Math.round((amtN.v / qty) * 100) / 100 : amtN.v;

  const amount = amtN ? amtN.v : 0;
  if (price >= 10000000) price = 0;
  return { name: name.slice(0, 70), qty, price: price || 0, amount, via: 'roles' };
}

/* heuristic line reader — "4 x 190", "5 nos @ 220", "qty:3 ... 1,234.50" patterns */
function parseRowHeuristic(words) {
  // every standalone number counts (OCR often writes garbage right after a real number)
  const numIdx = [];
  words.forEach((w, i) => { if (billNumWord(w.s)) numIdx.push(i); });
  if (!numIdx.length) return null;

  // 0) labeled numbers: "MRP 450" / "Rate 380" — capture BEFORE name building so neither the label nor its number leaks into the name
  let mrpVal = 0, rateVal = 0;
  const labeledIdx = new Set();
  for (let i = 0; i < words.length - 1; i++) {
    const tok = String(words[i].s);
    if (billNumWord(((words[i + 1]) || {}).s || '')) {
      if (BILL_MRP_TOKEN_RE.test(tok)) { mrpVal = billParseNum(words[i + 1].s); labeledIdx.add(i); labeledIdx.add(i + 1); const ix = numIdx.indexOf(i + 1); if (ix >= 0) numIdx.splice(ix, 1); }
      else if (/^(rate|price)$/i.test(tok.replace(/[:.=]/g, ''))) { rateVal = billParseNum(words[i + 1].s); labeledIdx.add(i); labeledIdx.add(i + 1); const ix = numIdx.indexOf(i + 1); if (ix >= 0) numIdx.splice(ix, 1); }
    }
  }

  // name = the words that stay behind (not numbers/qty/currency/labels)
  const nameToks = [];
  words.forEach((w, i) => {
    const t = w.s.replace(/^[.\-:–—,()|]+|[.\-:–—,()|]+$/g, '');
    if (!t || numIdx.indexOf(i) >= 0 || labeledIdx.has(i)) return;
    if (BILL_MRP_TOKEN_RE.test(t) || /^(qty|quantity|amount|amt|total|rate|price)$/i.test(t)) return;
    if (BILL_CURR_WORDS.test(t) || BILL_UNIT_WORDS.test(t) || /^[x×@]$/i.test(t)) return;
    if (/^(qty|quantity)[:=].*\d/i.test(t)) return;            // "qty:5" glued
    if (/^\d[\d,]*(?:\.\d+)?$/.test(t) && billFloatingNum(words, i)) return;   // floating number — not part of name
    if (/^\d[x×]$/i.test(t)) return;                           // "30x" glued stray
    nameToks.push(t);
  });
  let name = nameToks.join(' ').replace(/\s{2,}/g, ' ').trim();
  name = name.replace(/^(?:\d{1,3}[.)]?\s+)+/, '');             // leading serial "1."
  if (!/[a-z]/i.test(name) || name.replace(/[^a-z]/gi, '').length < 2) return null;

  const val = i => billParseNum(words[i].s);
  let qty = 0, amount = 0, qtySrc = '', pairPrice = 0, tripPrice = 0;
  // 0.5) strongest generic pattern: the last three numbers satisfy qty x rate = amount.
  //      Works for PDFs where a whole row is one text blob and has no usable x positions:
  //      "1 PVC Pipe 40mm 45.00 10 450.00" -> price 45, qty 10
  if (numIdx.length >= 3) {
    const a = val(numIdx[numIdx.length - 3]);
    const b = val(numIdx[numIdx.length - 2]);
    const c = val(numIdx[numIdx.length - 1]);
    const prod = a * b;
    if (c > 0 && prod > 0 && c < 10000000 && Math.abs(prod - c) <= Math.max(1, c * 0.02)) {
      const aInt = Math.round(a) === a, bInt = Math.round(b) === b;
      let q, p;
      if (aInt && !bInt) { q = a; p = b; }
      else if (bInt && !aInt) { q = b; p = a; }
      else { q = Math.min(a, b); p = Math.max(a, b); }
      if (q > 0 && q <= 100000 && p > 0) { qty = q; tripPrice = p; amount = c; qtySrc = 'triplet'; }
    }
  }
  // 1) "Qty 5" / "Qty: 5" keyword right before a number, incl. glued "qty:5"
  for (const i of numIdx.slice()) {
    const prev = ((words[i - 1] || {}).s || '').trim();
    if (/^qty/i.test(prev)) { const pm = prev.match(/qty[^0-9]*(\d+)/i); if (pm) { qty = parseFloat(pm[1]); numIdx.splice(numIdx.indexOf(i), 1); } else if (/^(qty\.?|quantity)[:=]?$/i.test(prev)) { qty = val(i); numIdx.splice(numIdx.indexOf(i), 1); } if (qty) { qtySrc = 'kw'; break; } }
  }
  // 2) "4 x 190" pair OR leading "2 x Wireless Mouse 1198.00" — standalone x between numbers, merged "30x 18", or leading qty x name
  if (!qty) {
    // 2a) leading "2 x Product Name [1198.00]" or "2x Product Name"
    if (words.length >= 3 && billNumWord(words[0].s) && /^[x×*]$/i.test(words[1].s) && /[a-z]/i.test(words[2].s)) {
      const q = val(0);
      if (q > 0 && q < 10000) {
        qty = q; qtySrc = 'lead_x';
        const ix0 = numIdx.indexOf(0); if (ix0 >= 0) numIdx.splice(ix0, 1);
      }
    }
    // 2b) leading "5 pcs Product Name [600.00]"
    if (!qty && words.length >= 3 && billNumWord(words[0].s) && BILL_UNIT_WORDS.test(String(words[1].s).replace(/[.:]$/, '')) && /[a-z]/i.test(words[2].s)) {
      const q = val(0);
      if (q > 0 && q < 10000) {
        qty = q; qtySrc = 'lead_unit';
        const ix0 = numIdx.indexOf(0); if (ix0 >= 0) numIdx.splice(ix0, 1);
      }
    }
  }
  if (!qty) {
    for (let k = 1; k < words.length - 1; k++) {
      if (/^[x×]$/i.test(words[k].s)) {
        const li = k - 1, ri = k + 1;
        if (billNumWord(words[li].s) && billNumWord(words[ri].s)) {
          const q = val(li), p = val(ri);
          if (q > 0 && q < 10000 && p > 0) { qty = q; pairPrice = p; qtySrc = 'pair'; numIdx.splice(numIdx.indexOf(li), 1); numIdx.splice(numIdx.indexOf(ri), 1); }
        }
        break;
      }
      const m = String(words[k].s).match(/^(\d{1,5})[x×]$/i);
      if (m) {
        let pi = -1, pv = 0;
        for (let j = k + 1; j <= Math.min(k + 2, words.length - 1); j++) {
          if (BILL_CURR_WORDS.test(words[j].s)) continue;
          if (billNumWord(words[j].s)) { pi = j; pv = val(j); break; }
        }
        const q = parseFloat(m[1]);
        if (pi >= 0 && q > 0 && pv > 0) {
          qty = q; pairPrice = pv; qtySrc = 'pair';
          const kix = numIdx.indexOf(k); if (kix >= 0) numIdx.splice(kix, 1);
          const pix = numIdx.indexOf(pi); if (pix >= 0) numIdx.splice(pix, 1);
        }
        break;
      }
    }
  }
  // 3) "10 nos / 5 pcs / 3 Ltr" — number right before a unit word
  if (!qty) {
    for (const i of numIdx.slice()) {
      const next = ((words[i + 1] || {}).s || '').replace(/[.:]$/, '');
      if (BILL_UNIT_WORDS.test(next)) { qty = val(i); numIdx.splice(numIdx.indexOf(i), 1); qtySrc = 'unit'; break; }
    }
  }
  // amount = right-most remaining number
  if (numIdx.length) amount = val(numIdx[numIdx.length - 1]);
  // still no qty? a lone number is a price (qty 1); two equal numbers mean rate = amount with qty 1
  if (!qty) {
    if (numIdx.length === 1) { qty = 1; qtySrc = 'single'; }
    else if (numIdx.length === 2) {
      const a = val(numIdx[0]), b = val(numIdx[1]);
      if (a > 0 && Math.abs(a - b) <= Math.max(0.01, a * 0.001)) { qty = 1; amount = b; qtySrc = 'single'; }
      else {
        const qCand = numIdx.map(val).filter(v => v === Math.round(v) && v >= 1 && v <= 2000);
        if (qCand.length) { qty = qCand[0]; qtySrc = 'bare'; }
      }
    }
    else {
      const qCand = numIdx.map(val).filter(v => v === Math.round(v) && v >= 1 && v <= 2000);
      if (qCand.length) { qty = qCand[0]; qtySrc = 'bare'; }
    }
  }
  if (!qty && !amount) return null;
  if (!qty) { qty = 1; qtySrc = qtySrc || 'bare'; }
  // price: explicit MRP label > Rate label > qty x rate = amount triplet > pair price > unit-word amount > computed
  let price = 0;
  if (mrpVal) price = mrpVal;
  else if (rateVal) price = rateVal;
  else if (qtySrc === 'triplet') price = tripPrice;
  else if (qtySrc === 'pair') price = pairPrice;
  else if (qtySrc === 'lead_x' || qtySrc === 'lead_unit') price = amount > 0 && qty > 0 ? Math.round((amount / qty) * 100) / 100 : 0;
  else if (qtySrc === 'unit') price = amount > 0 && qty > 1 ? Math.round((amount / qty) * 100) / 100 : amount;
  else if (amount) {
    const per = Math.round((amount / qty) * 100) / 100;
    if (qtySrc === 'kw') price = (qty > 1 && (amount % qty === 0 || String(per).length <= 6) && per < amount) ? per : amount;
    else price = (qty > 1 && per >= 100 && per < amount) ? per : amount;   // bare "name 3 1,234.50" → 1,234.50 is likely the line total
  }
  if (price >= 10000000) price = 0;
  return { name: name.slice(0, 60), qty: qty > 100000 ? 1 : qty, price: price || 0, amount: amount || 0 };
}

/* how trustworthy is a parsed row? higher wins when two readings disagree */
function billRowScore(it) {
  if (!it || !(it.qty > 0)) return -1;
  const viaRoles = it.via === 'roles';
  if (!(it.price > 0)) return viaRoles ? 2 : 1;
  if (it.amount > 0) {
    const exact = Math.abs(it.qty * it.price - it.amount) <= Math.max(2, it.amount * 0.02);
    return exact ? (viaRoles ? 4 : 3) : 1;
  }
  return viaRoles ? 3 : 2;
}

/* ---------- header-less stock / price list reader ----------
   Shops often upload a plain stock list with NO header row, e.g.
   Part No | HSN 85443000 | Description | 1700.00 | 863.00 | 2.00
   detectBillColumns() finds nothing there, so the columns are discovered from the
   number positions instead: the small whole-number column is the quantity, the
   leftmost price column is the MRP, and the text left of it is the product name. */
function parsePriceListRows(allRows) {
  const rows = (allRows || [])
    .map(r => (r || []).filter(w => w && w.s).slice().sort((a, b) => a.x - b.x))
    .filter(r => r.length >= 2);
  if (rows.length < 2) return [];

  // every plain number that could be a table value ("(2004)", 8-digit HSN, "SAP-02" are not)
  const nums = [];
  rows.forEach((r, ri) => r.forEach(w => {
    const s = String(w.s).trim();
    if (/[()]/.test(s)) return;                     // "(2004)" — a year, not a price
    if (!billNumWord(s)) return;
    const v = billParseNum(s);
    if (!isFinite(v) || v <= 0) return;
    nums.push({ ri, x: w.x, v, s, dec: /[.,]/.test(s) });
  }));
  if (nums.length < 4) return [];

  // group numbers into vertical columns by their x position
  const sorted = nums.slice().sort((a, b) => a.x - b.x);
  const clusterList = [];
  const tol = 45;
  sorted.forEach(n => {
    const c = clusterList.length ? clusterList[clusterList.length - 1] : null;
    if (c && Math.abs(n.x - c.cx) <= tol) {
      c.items.push(n);
      c.cx = c.items.reduce((s, i) => s + i.x, 0) / c.items.length;
    } else clusterList.push({ cx: n.x, items: [n] });
  });

  const rowCount = rows.length;
  // the name/description block ends where the last word of text sits — numbers to its
  // left are part of the product name ("Activa 100"), not table columns
  const alphaEnds = rows.map(r => {
    let e = 0;
    r.forEach(w => { if (/[A-Za-z]/.test(String(w.s))) e = Math.max(e, w.x); });
    return e;
  }).filter(x => x > 0).sort((a, b) => a - b);
  const alphaEnd = alphaEnds.length ? alphaEnds[Math.floor(alphaEnds.length / 2)] : 0;

  const need = Math.max(2, Math.ceil(rowCount * 0.5));
  const cols = [];
  clusterList.forEach(c => {
    if (c.cx <= alphaEnd - 5) return;                     // inside the description text
    const rowSet = new Set(c.items.map(i => i.ri));
    if (rowSet.size < need) return;                       // must repeat on most lines
    const vals = c.items.map(i => i.v);
    const asc = vals.slice().sort((a, b) => a - b);
    const med = asc[Math.floor((asc.length - 1) / 2)];
    const intRatio = vals.filter(v => Math.abs(v - Math.round(v)) < 0.011).length / vals.length;
    const decRatio = c.items.filter(i => i.dec).length / c.items.length;
    const bigIntRatio = c.items.filter(i => /^\d{6,}$/.test(i.s)).length / c.items.length;
    if (bigIntRatio >= 0.6) return;                       // HSN / SKU column
    if (med >= 1900 && med <= 2099 && intRatio === 1 && decRatio < 0.3) return;  // year column
    cols.push({ x: c.cx, items: c.items, med, intRatio });
  });
  if (cols.length < 2) return [];
  cols.sort((a, b) => a.x - b.x);

  // a 1,2,3,… column at the far left is a serial number, not a quantity
  const seqCol = c => {
    const first = new Map();
    c.items.forEach(i => { if (!first.has(i.ri)) first.set(i.ri, i.v); });
    const vs = [...first.entries()].sort((a, b) => a[0] - b[0]).map(e => e[1]);
    if (vs.length < 2) return false;
    for (let i = 1; i < vs.length; i++) {
      const d = vs[i] - vs[i - 1];
      if (!(d >= 1 && d <= 3)) return false;
    }
    return true;
  };
  if (cols.length > 2 && cols[0].intRatio >= 0.7 && cols[0].med <= 200 && seqCol(cols[0])) cols.shift();

  // quantity = the small whole-number column (smallest median); MRP = the leftmost price column
  const qtyCands = cols.filter(c => c.intRatio >= 0.7 && c.med >= 1 && c.med <= 200).sort((a, b) => a.med - b.med || b.x - a.x);
  const qtyCol = qtyCands[0] || null;
  if (!qtyCol) return [];
  const moneyCols = cols
    .filter(c => c !== qtyCol && c.med >= Math.max(qtyCol.med * 1.5, qtyCol.med + 1) && c.med >= 5)
    .sort((a, b) => a.x - b.x);
  if (!moneyCols.length) return [];
  const mrpCol = moneyCols[0];
  const colXs = cols.map(c => c.x);

  const valNear = (r, col) => {
    let best = null, bd = 1e9;
    r.forEach(w => {
      const s = String(w.s).trim();
      if (/[()]/.test(s) || !billNumWord(s)) return;
      const d = Math.abs(w.x - col.x);
      if (d < bd) { bd = d; best = s; }
    });
    if (!best || bd > 60) return 0;
    return billParseNum(best);
  };

  const items = [];
  const seen = new Set();
  rows.forEach(r => {
    const qty = Math.round(valNear(r, qtyCol));
    const mrp = valNear(r, mrpCol);
    if (!qty || qty < 1 || qty > 9999 || !mrp || mrp <= 0) return;
    const left = r.filter(w => w.x < mrpCol.x - 8 && !(billNumWord(String(w.s).trim()) && colXs.some(x => Math.abs(w.x - x) < 55)));
    const toks = [];
    left.forEach(w => {
      const s = String(w.s).trim().replace(/^[|,;:]+|[|,;:]+$/g, '');
      if (s) toks.push(s);
    });
    const firstLetter = toks.findIndex(s => /[A-Za-z]/.test(s));
    if (firstLetter < 0) return;
    const keep = [];
    toks.forEach((s, i) => {
      const letters = (s.match(/[A-Za-z]/g) || []).length;
      const digits = (s.match(/\d/g) || []).length;
      if (/^\d{6,}$/.test(s)) return;                                   // HSN / EAN / phone
      if (!letters) { if (i < firstLetter) return; keep.push(s); return; }   // serial / qty digits at line start
      // part codes: SAP-0208HB, WG-1234A (no lowercase, plenty of digits)
      if (digits >= 2 && !/[a-z]/.test(s) && s.length >= 5 && i <= firstLetter + 1) return;
      keep.push(s);
    });
    const name = keep.join(' ').replace(/\s{2,}/g, ' ').replace(/^[\s\-–—|]+|[\s\-–—|]+$/g, '').trim();
    if (!name || name.replace(/[^A-Za-z]/g, '').length < 3) return;
    if (BILL_SKIP_RE.test(name)) return;
    const key = name.toLowerCase() + '|' + qty + '|' + mrp;
    if (seen.has(key)) return;
    seen.add(key);
    items.push({ name: name.slice(0, 80), qty, price: mrp, amount: 0, via: 'pricelist' });
  });

  if (items.length < 2) return [];
  if (items.length < Math.ceil(rowCount * 0.4)) return [];     // too many lines were dropped → not a table
  return items;
}

function parseBillRows(rows) {
  const items = [];
  const allRows = (rows || []).map(r => (r || []).filter(w => w && w.s).map(w => ({ x: w.x, s: String(w.s), est: w.est ? 1 : 0 })));
  const cols = detectBillColumns(allRows);
  const startIdx = cols ? cols.hdrIdx + 1 : 0;
  for (let ri = startIdx; ri < allRows.length; ri++) {
    let words = [];
    allRows[ri].forEach(w => { words = words.concat(billSplitWord(w)); });
    if (words.length < 2) continue;
    const lineText = words.map(w => w.s).join(' ');
    if (items.length > 0 && BILL_STOP_RE.test(lineText.trim())) break;
    if (BILL_SKIP_RE.test(lineText)) continue;
    let itC = cols ? parseRowByColumns(words, cols) : null;
    let itH = parseRowHeuristic(words);
    // a columns reading with no name (bill has only a code column) borrows the heuristic name
    if (itC && !itC.name && itH && itH.name) itC.name = itH.name;
    if (itC && !itC.name) itC = null;
    // the column reader can clip the START of a long product name when text positions are
    // approximate — if the heuristic name ends with the column name, keep the longer one
    if (itC && itH && itC.name && itH.name) {
      const norm = s => String(s).toLowerCase().replace(/[^a-z0-9]/g, '');
      const hn = norm(itH.name), cn = norm(itC.name);
      if (hn.length > cn.length && hn.slice(-cn.length) === cn) itC.name = itH.name;
    }
    // pick the reading that adds up (qty x price = amount); columns win ties — unless the
    // word positions were only estimated (whole line came as one PDF text item), where the
    // pattern reader is much more reliable than guessed columns
    const estCount = words.filter(w => w.est).length;
    const mostlyEst = estCount >= Math.max(2, Math.ceil(words.length * 0.6));
    let it = itC;
    const sC = billRowScore(itC), sH = billRowScore(itH);
    if (mostlyEst) { if (itH && itH.qty > 0) it = itH; }
    else if (sH > sC) it = itH;
    else if (!itC) it = itH;
    if (!it) {
      // wrapped product name on its own line ("PVC Pipe 40mm" under the first line) → join to the row above
      const firstNumX = cols ? Math.min.apply(null, [cols.qtyX, cols.mrpX, cols.rateX, cols.amtX].filter(x => x >= 0).concat([Infinity])) : Infinity;
      const hasDigit = /\d/.test(lineText);
      const leftOfTable = !!cols && words.every(w => w.x < firstNumX - 5);
      if (cols && items.length && !hasDigit && leftOfTable && lineText.replace(/[^a-z]/gi, '').length >= 3 && lineText.length <= 60) {
        const last = items[items.length - 1];
        last.name = (last.name + ' ' + lineText).replace(/\s{2,}/g, ' ').slice(0, 80);
      }
      continue;
    }
    items.push(it);
    if (items.length >= 40) break;
  }
  // no header row → the table might be a plain stock / price list; trust the number
  // positions when they find at least as many products as the guessing readers did
  if (!cols) {
    const pl = parsePriceListRows(allRows);
    if (pl.length >= 2 && pl.length >= items.length) return pl;
    if (!items.length) return pl;
  }
  return items;
}
const BILL_QTY_RE = /(?:qty\.?|quantity|pcs|pieces|nos|units|boxes|packs|pairs)\b\.?\s*[:=]?\s*(\d{1,5})(?![\d%])/i;
const BILL_QTY_REV_RE = /(?:^|\s)(\d{1,5})\s*(?:nos?|pcs|pieces|units?|boxes|packs?|pairs)\b/i;
const BILL_PAIR_RE = /(?:^|\s)(\d{1,5})\s*[x×]\s*(?:₹|Rs\.?|INR|\$|rs)?\s*([\d,]+(?:\.\d{1,2})?)\b/i;

/* numbers that are free-standing on the line — NOT part of a model number like M8 / 15W-40 / 12mm */
function standaloneNumbers(line) {
  const out = [];
  const re = /(\d[\d,]*(?:\.\d{1,2})?)([A-Za-z]*)/g;
  let m;
  while ((m = re.exec(line))) {
    const pre = m.index > 0 ? line[m.index - 1] : '';
    if (/[A-Za-z]/.test(pre)) continue;     // M8 / 15W-40 → digit glued to letters
    if (m[2] && /[A-Za-z]/.test(m[2])) continue; // 12mm → letters directly after
    if (m.index === 0 && /[.)]/.test(m[1].slice(-1))) continue; // leftover serial "1." "2)"
    out.push(parseFloat(m[1].replace(/,/g, '')));
  }
  return out;
}

function parseBillItems(text) {
  const rawLines = String(text || '').split(/\r?\n/);
  const items = [];
  const subLineRe = /^(?:qty\.?\s*[:\-]?\s*)?(\d+(?:\.\d+)?)\s*(?:pcs?|pieces?|nos?|units?|boxes?|packs?|bags?|rolls?|bottles?|kgs?|gms?|ltrs?|litres?|liters?|ml|m|mtrs?)?\s*(?:@|x|×|\*)\s*(?:₹|rs\.?|inr|\$)?\s*([\d,]+(?:\.\d{1,2})?)/i;
  let pendingName = '';
  for (let idx = 0; idx < rawLines.length; idx++) {
    const raw = rawLines[idx];
    // Skip store/branch header lines like "THE HARDWARE DEPOT #4109" or "SHOP NO. 4"
    if (/^\s*[A-Z][A-Z\s&'.\-]{2,}#\s*\d{2,6}\s*$/.test(raw) || /^\s*(?:shop|store|branch|outlet|plot)\s*(?:no\.?|#)\s*\d+/i.test(raw)) {
      pendingName = '';
      continue;
    }
    let line = raw.replace(/[|*_#]+/g, ' ').replace(/\s+/g, ' ').trim();
    if (!line || line.length < 2) { pendingName = ''; continue; }
    if (items.length > 0 && BILL_STOP_RE.test(line)) break;
    if (BILL_SKIP_RE.test(line)) { pendingName = ''; continue; }

    // 2-line thermal receipt detail line ("3 bag @ 390.00   1170.00") following a product name line
    const subM = line.match(subLineRe);
    if (subM && pendingName) {
      const q = parseFloat(subM[1]);
      const p = parseFloat(subM[2].replace(/,/g, ''));
      if (q > 0 && q <= 100000) {
        items.push({ name: pendingName.slice(0, 60), qty: q, price: isFinite(p) ? p : 0 });
        pendingName = '';
        if (items.length >= 40) break;
        continue;
      }
    }

    // Lookahead: if next line is a "3 bag @ 390.00" detail line, treat this line purely as product name
    if (idx + 1 < rawLines.length) {
      const nextClean = rawLines[idx + 1].replace(/[|*_#]+/g, ' ').replace(/\s+/g, ' ').trim();
      if (subLineRe.test(nextClean) && /[a-z]{2}/i.test(line)) {
        pendingName = line.replace(/^\s*\d{1,3}[.)]\s+/, '').trim();
        continue;
      }
    }

    line = line.replace(/(\d)\s*[.)](?=[A-Za-z])/g, '$1. ');   // "4.Brass" (OCR lost the space)
    line = line.replace(/\b(qty|quantity)\s*[:=]\s*(\d{1,5})\b/gi, 'qty $2'); // "qty:5" glued
    line = line.replace(/(\d)(nos|pcs|pieces|units|boxes|packs|pairs|bags)\b/gi, '$1 $2'); // "3nos" glued
    line = line.replace(/^\s*\d{1,3}[.)]\s+/, '');              // leading list serial "1." "2)"
    if (line.length < 3 || !/\d/.test(line)) {
      pendingName = /[a-z]{2}/i.test(line) ? line : '';
      continue;
    }
    let words = line.split(/\s+/).filter(Boolean).map(s => ({ x: 0, s: s }));
    words = words.reduce((acc, w) => acc.concat(billSplitWord(w)), []);
    if (words.length < 2) { pendingName = ''; continue; }
    const it = parseRowHeuristic(words);
    if (!it) { pendingName = /[a-z]{2}/i.test(line) ? line : ''; continue; }
    items.push({ name: it.name.slice(0, 60), qty: it.qty, price: it.price });
    pendingName = '';
    if (items.length >= 40) break;
  }
  return items;
}

/* --- choose which existing stock item each parsed row belongs to (OCR-Fuzzy + Spec-Guarded Matcher) --- */
function matchExistingProducts(items) {
  if (window.BillEngine && BillEngine.matchCatalogProduct) {
    return items.map(it => {
      const m = BillEngine.matchCatalogProduct(it, state.products);
      return Object.assign({}, it, {
        productMatch: m.productId || '',
        matchScore: m.score || 0,
        matchReason: m.reason || '',
        unit: it.unit || '',
        category: it.category || '',
        sku: it.sku || '',
        brand: it.brand || '',
        barcode: it.barcode || '',
        costPrice: it.costPrice || 0,
      });
    });
  }
  const norm = s => String(s || '').toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
  const squish = s => norm(s).replace(/ /g, '');
  const tokenScore = (a, b) => {
    const ta = new Set(norm(a).split(' ').filter(t => t.length >= 2));
    const tb = new Set(norm(b).split(' ').filter(t => t.length >= 2));
    if (!ta.size || !tb.size) return 0;
    let overlap = 0;
    ta.forEach(t => { if (tb.has(t)) overlap++; });
    const jaccard = overlap / (ta.size + tb.size - overlap);
    const contain = overlap / Math.min(ta.size, tb.size);
    return 0.55 * jaccard + 0.45 * contain;
  };
  return items.map(it => {
    let match = '';
    const skuKey = squish(it.sku || it.barcode || '');
    if (skuKey && skuKey.length >= 3) {
      const byCode = state.products.find(p =>
        squish(p.sku) === skuKey ||
        (p.barcode && squish(p.barcode) === skuKey) ||
        (p.partNumber && squish(p.partNumber) === skuKey)
      );
      if (byCode) match = byCode.id;
    }
    const n = norm(it.name);
    if (!match && n) {
      const sq = squish(it.name);
      const exact = state.products.find(p => norm(p.name) === n) || state.products.find(p => squish(p.name) === sq);
      const partial = exact || state.products.find(p => norm(p.name).indexOf(n) >= 0 || n.indexOf(norm(p.name)) >= 0) || (sq.length >= 5 && state.products.find(p => { const q = squish(p.name); return q.length >= 4 && (q.indexOf(sq) >= 0 || sq.indexOf(q) >= 0); }));
      if (partial) match = partial.id;
      else {
        let bestId = '', bestScore = 0;
        state.products.forEach(p => {
          const sc = tokenScore(it.name, p.name);
          if (sc > bestScore) { bestScore = sc; bestId = p.id; }
        });
        if (bestScore >= 0.6) match = bestId;
      }
    }
    return Object.assign({}, it, { productMatch: match, category: it.category || '', sku: it.sku || '', brand: it.brand || '', barcode: it.barcode || '', costPrice: it.costPrice || 0 });
  });
}

/* merge duplicate rows (same product found twice on the bill) into one with summed qty */
function dedupeBillItems(items) {
  const norm = s => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const keyOf = it => it.productMatch ? 'p:' + it.productMatch : 'n:' + norm(it.name);
  const out = [];
  items.forEach(it => {
    const key = keyOf(it);
    const prev = out.find(x => keyOf(x) === key);
    if (prev) {
      prev.qty = (num(prev.qty) || 1) + (num(it.qty) || 1);
      if (!prev.price && it.price) prev.price = it.price;
      if (!prev.costPrice && it.costPrice) prev.costPrice = it.costPrice;
    } else out.push(Object.assign({}, it));
  });
  return out;
}

function finishBillAnalysis(items, kind) {
  items = (items || [])
    .filter(it => it && typeof it.name === 'string' && /[a-z]{2}/i.test(it.name) && it.name.trim().length >= 2)
    .map(it => {
      it.name = it.name.replace(/\s{2,}/g, ' ').replace(/[\s,;:]+$/, '').trim();
      it.qty = Math.min(Math.max(num(it.qty) || 0, 0), 100000);
      let p = num(it.price) || 0;
      if (!(p > 0) || p >= 10000000) p = 0;
      it.price = p;
      return it;
    })
    .filter(it => it.qty > 0 && !BILL_SKIP_RE.test(it.name));
  billMeta.kind = kind;
  const gstinM = (billMeta.rawText || '').match(/\b([0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][0-9A-Z]{3})\b/);
  billMeta.hasGst = !!gstinM || /\b(cgst|sgst|igst|taxable|hsn)\b/i.test(billMeta.rawText || '');
  billMeta.gstin = gstinM ? gstinM[1] : '';
  const matched = dedupeBillItems(matchExistingProducts(items));
  setBillProgress(100, 'Done');
  const rawEl = document.getElementById('bill-ocr-text');
  if (rawEl) rawEl.textContent = billMeta.rawText || '(no raw text)';
  const isDeduct = bill.mode === 'deduct';
  const engineBadge = `<span class="engine-badge">${esc(kind || 'Scanner')}</span> `;
  if (items.length === 0) {
    setBillStatus(`${engineBadge}⚠️ Couldn't confidently extract product lines.<br><span style="font-size:12px">Try <strong>Re-scan (High Contrast)</strong> above, enable free <strong>Gemini AI Vision</strong> for handwritten bills, or add rows with ＋ Add Row.</span>`);
  } else {
    const found = matched.filter(m => m.productMatch).length;
    setBillStatus(isDeduct
      ? `${engineBadge}Found <strong>${items.length} item${items.length > 1 ? 's' : ''}</strong> — ${found} matched to your stock, ${items.length - found} unmatched. Verify &amp; deduct.`
      : `${engineBadge}Found <strong>${items.length} item${items.length > 1 ? 's' : ''}</strong> — ${items.length - found} new, ${found} already in your stock. Check the list &amp; add.`);
  }
  openBillModal(matched);
  setTimeout(function () { const w = document.getElementById('modal-bill-progress-wrap'); if (w) w.classList.add('hidden'); }, 900);
}

function openBillModal(items) {
  billItems = (items && items.length) ? items : [emptyBillItem()];
  if (!bill.commitKey) bill.commitKey = 'commit-' + uid();
  applyBillModeUi();
  renderBillItems();
  document.getElementById('modal-bill').removeAttribute('hidden');
}

function emptyBillItem() { return { name: '', qty: 1, price: 0, productMatch: '', category: '', sku: '', brand: '', barcode: '', costPrice: 0 }; }

let billItems = [];
let billMeta = { hasGst: false, gstin: '', rawText: '', kind: '' };

/* ------- item editor rows in the Bill Analysis modal ------- */
function renderBillItems() {
  const host = document.getElementById('bill-items');
  if (!host) return;
  const isDeduct = bill.mode === 'deduct';
  const clamp = !!(document.getElementById('bill-deduct-clamp') && document.getElementById('bill-deduct-clamp').checked);
  host.innerHTML = '';
  billItems.forEach((it, i) => {
    const row = document.createElement('div');
    row.className = 'invoice-line bill-line-row';
    row.dataset.line = i;
    const prod = it.productMatch ? state.products.find(p => p.id === it.productMatch) : null;
    const curr = prod ? (prod.quantity || 0) : 0;
    const q = num(it.qty) || 0;
    const matchTag = (prod && it.matchReason) ? ` · ${esc(it.matchReason)}` : (it.confidence === 'high' ? ' · ✓ Math OK' : '');
    let impactHtml = '';
    if (isDeduct) {
      if (!prod) impactHtml = `<div class="bill-impact warn">⚠️ Pick existing product</div>`;
      else if (curr + 1e-6 < q && !clamp) impactHtml = `<div class="bill-impact warn">❌ Short: have ${fmtQty(curr, prod.unit)}, need ${roundQty(q)}</div>`;
      else impactHtml = `<div class="bill-impact ok">${fmtQty(curr, prod.unit)} → ${fmtQty(Math.max(0, roundQty(curr - q)), prod.unit)} left${matchTag}</div>`;
    } else {
      const u = prod ? prod.unit : (it.unit || '');
      impactHtml = `<div class="bill-impact ok">${fmtQty(curr, u)} → ${fmtQty(roundQty(curr + q), u)} in stock${matchTag}</div>`;
    }
    const sel = document.createElement('select');
    sel.className = 'bill-match';
    sel.innerHTML = `<option value="">${isDeduct ? '— Pick existing product —' : '✚ New product'}</option>` +
      state.products.map(p => `<option value="${p.id}" ${p.id === it.productMatch ? 'selected' : ''}>${esc(p.name)} · ${p.quantity} in stock</option>`).join('');
    row.innerHTML = `
      <div class="il-cell bill-namecell"><label>Item</label><input class="bill-name" type="text" value="${esc(it.name)}" placeholder="Item name">${impactHtml}</div>
      <div class="il-cell"><label>${isDeduct ? 'Deduct From' : 'Exists as'}</label></div>
      <div class="il-cell"><label>Qty${it.unit ? ' (' + esc(it.unit) + ')' : ''}</label><input class="bill-qty" type="number" min="0.01" step="any" value="${roundQty(it.qty || 1)}" inputmode="decimal"></div>
      <div class="il-cell"><label>Rate ${esc(getCurrency())}</label><input class="bill-price" type="number" min="0" step="0.01" value="${it.price || 0}" inputmode="decimal"></div>
      <div class="il-cell bill-delcell"><label>&nbsp;</label><button type="button" class="btn btn-sm btn-danger" data-action="bill-row-remove" title="Remove">✕</button></div>`;
    row.children[1].appendChild(sel);
    host.appendChild(row);
  });
  host.oninput = onBillItemInput;
  host.onchange = onBillItemInput;
  syncBillItems();
  updateBillSummary();
}

function onBillItemInput(e) {
  const t = e.target;
  const row = t.closest && t.closest('.bill-line-row');
  if (!row) return;
  const i = parseInt(row.dataset.line);
  const it = billItems[i];
  if (!it) return;
  if (t.classList.contains('bill-name')) it.name = t.value;
  else if (t.classList.contains('bill-qty')) {
    it.qty = num(t.value) || 0;
    updateRowImpact(row, it);
  }
  else if (t.classList.contains('bill-price')) it.price = num(t.value);
  else if (t.classList.contains('bill-match')) {
    it.productMatch = t.value;
    if (t.value) {
      const p = state.products.find(x => x.id === t.value);
      if (p) {
        if (!it.name.trim()) {
          it.name = p.name;
          const nEl = row.querySelector('.bill-name');
          if (nEl) nEl.value = p.name;
        }
        if (p.unitPrice && !(it.price > 0)) {
          it.price = p.unitPrice;
          const priceEl = row.querySelector('.bill-price');
          if (priceEl) priceEl.value = p.unitPrice.toFixed(2);
        }
      }
    }
    updateRowImpact(row, it);
  }
  updateBillSummary();
}

function updateRowImpact(row, it) {
  const el = row.querySelector('.bill-impact');
  if (!el) return;
  const isDeduct = bill.mode === 'deduct';
  const clamp = !!(document.getElementById('bill-deduct-clamp') && document.getElementById('bill-deduct-clamp').checked);
  const prod = it.productMatch ? state.products.find(p => p.id === it.productMatch) : null;
  const curr = prod ? (prod.quantity || 0) : 0;
  const q = num(it.qty) || 0;
  if (isDeduct) {
    if (!prod) { el.className = 'bill-impact warn'; el.textContent = '⚠️ Pick existing product'; }
    else if (curr + 1e-6 < q && !clamp) { el.className = 'bill-impact warn'; el.textContent = `❌ Short: have ${fmtQty(curr, prod.unit)}, need ${roundQty(q)}`; }
    else { el.className = 'bill-impact ok'; el.textContent = `${fmtQty(curr, prod.unit)} → ${fmtQty(Math.max(0, roundQty(curr - q)), prod.unit)} left`; }
  } else {
    const u = prod ? prod.unit : (it.unit || '');
    el.className = 'bill-impact ok';
    el.textContent = `${fmtQty(curr, u)} → ${fmtQty(roundQty(curr + q), u)} in stock`;
  }
}

function updateBillSummary() {
  const el = document.getElementById('bill-summary');
  if (!el) return;
  const valid = billItems.filter(it => it.name && it.name.trim());
  const existing = valid.filter(it => it.productMatch).length;
  if (bill.mode === 'deduct') {
    const missing = valid.length - existing;
    el.textContent = valid.length
      ? `${valid.length} item${valid.length > 1 ? 's' : ''} to deduct · ${existing} matched${missing ? ' · ' + missing + ' unmatched' : ''}`
      : 'Add items below';
  } else {
    el.textContent = valid.length ? `${valid.length} item${valid.length > 1 ? 's' : ''} · ${valid.length - existing} new + ${existing} existing` : 'Add items below';
  }
}

function syncBillItems() {
  document.querySelectorAll('#bill-items .bill-line-row').forEach(row => {
    const i = parseInt(row.dataset.line);
    const it = billItems[i];
    if (!it) return;
    it.name = row.querySelector('.bill-name').value;
    it.qty = num(row.querySelector('.bill-qty').value) || 0;
    it.price = num(row.querySelector('.bill-price').value);
    const sel = row.querySelector('.bill-match');
    if (sel) it.productMatch = sel.value;
  });
}

function handleBillConfirm(e) {
  e && e.preventDefault && e.preventDefault();
  syncBillItems();
  billItems.forEach(it => {
    it.qty = Math.min(Math.max(num(it.qty) || 0, 0), 100000);
    if (!(it.price > 0) || it.price >= 10000000) it.price = 0;
  });
  const valid = billItems.filter(it => it.name && it.name.trim() && it.qty > 0);
  if (valid.length === 0) { toast('Add at least one item with a name and quantity', 'error'); return; }
  const idempKey = bill.commitKey || ('commit-' + uid());
  if (window.SF && !SF.beginIdempotent(idempKey)) {
    toast('Already processing this bill — prevented duplicate update', 'info');
    return;
  }
  const batchId = 'b-' + uid();

  if (bill.mode === 'deduct') {
    const clamp = !!(document.getElementById('bill-deduct-clamp') && document.getElementById('bill-deduct-clamp').checked);
    const reason = (document.getElementById('bill-deduct-reason') || {}).value || 'Sale';
    const noteExtra = ((document.getElementById('bill-deduct-note') || {}).value || '').trim();
    const countSale = !!(document.getElementById('bill-deduct-sale') && document.getElementById('bill-deduct-sale').checked);

    // Atomic validation across all lines (including duplicate product occurrences)
    const planned = {};
    const errors = [];
    const resolved = [];
    valid.forEach(it => {
      const prod = it.productMatch ? state.products.find(p => p.id === it.productMatch) : null;
      if (!prod) { errors.push(`"${it.name}" is not linked to a stock product`); return; }
      const used = planned[prod.id] || 0;
      const avail = roundQty((prod.quantity || 0) - used);
      if (avail + 1e-6 < it.qty) {
        if (clamp) {
          const take = Math.max(0, avail);
          if (take > 0) { planned[prod.id] = roundQty(used + take); resolved.push({ prod, qty: take, price: it.price || prod.unitPrice || 0 }); }
        } else {
          errors.push(`${prod.name}: available ${fmtQty(avail, prod.unit)}, bill asks ${roundQty(it.qty)}`);
        }
      } else {
        planned[prod.id] = roundQty(used + it.qty);
        resolved.push({ prod, qty: roundQty(it.qty), price: it.price || prod.unitPrice || 0 });
      }
    });
    if (errors.length) {
      if (window.SF) SF.finishIdempotent(idempKey, false);
      toast('❌ Cannot deduct: ' + errors[0], 'error');
      renderBillItems();
      return;
    }
    if (!resolved.length) {
      if (window.SF) SF.finishIdempotent(idempKey, false);
      toast('Nothing available to deduct (stock already 0)', 'error');
      return;
    }

    const txIds = [];
    let totalSaleAmt = 0;
    resolved.forEach(({ prod, qty, price }) => {
      const rNote = noteExtra ? `${reason} · ${noteExtra}` : `${reason} · From bill${billMeta.kind ? ' (' + billMeta.kind + ')' : ''}`;
      const res = deductStockEntry({ productId: prod.id, quantity: qty, serialNumbers: [], reason: rNote, source: 'bill', batchId });
      if (res && res.ok) {
        txIds.push(res.txId);
        if (countSale) {
          if (!state.manualSales) state.manualSales = [];
          const amt = qty * (price || prod.unitPrice || 0);
          totalSaleAmt += amt;
          state.manualSales.unshift({ id: uid(), productId: prod.id, productName: prod.name, qty, amount: amt, date: new Date().toISOString(), note: rNote });
        }
      }
    });
    if (countSale) saveState();
    if (window.SF) SF.finishIdempotent(idempKey, true);
    bill.commitKey = '';
    closeBillModal();
    setPage('transactions');
    txIds.forEach(id => markJustAdded(id));
    showSuccess(
      `✅ ${resolved.length} Item${resolved.length > 1 ? 's' : ''} Deducted!`,
      `${reason}${countSale ? ' · ' + fmtMoney(totalSaleAmt) + ' added to Today\'s Sales' : ''}`,
      'transactions'
    );
    return;
  }

  let txIds = [];
  valid.forEach(it => {
    const res = addStockEntry({
      productId: it.productMatch || null,
      name: it.name.trim(),
      sku: it.sku, category: it.category, unit: it.unit, brand: it.brand, barcode: it.barcode,
      unitPrice: it.price, costPrice: it.costPrice, quantity: it.qty,
      source: 'bill', note: 'From bill' + (billMeta.kind ? ' (' + billMeta.kind + ')' : ''),
      batchId,
    });
    if (res && res.ok) txIds.push(res.txId);
  });
  const newCount = valid.filter(it => !it.productMatch).length;
  const updCount = valid.length - newCount;
  if (window.SF) SF.finishIdempotent(idempKey, true);
  bill.commitKey = '';
  closeBillModal();
  setPage('transactions');
  txIds.forEach(id => markJustAdded(id));
  showSuccess(`✅ ${valid.length} Item${valid.length > 1 ? 's' : ''} Added!`, `${newCount} new product${newCount === 1 ? '' : 's'} + ${updCount} existing updated${billMeta.hasGst ? ' · GST bill' : ''}`, 'transactions');
}

function addBillRow() {
  syncBillItems();
  billItems.push(emptyBillItem());
  renderBillItems();
}

/* ---------------- stock operations (supports integer & fractional units: pcs, kg, ltr, mtr, bale, thaan) ---------------- */
function addStockEntry({ productId, name, sku, category, unit, unitPrice, costPrice, barcode, quantity, lowStockThreshold, source, note, partNumber, brand, vehicleCompatibility, batchId }) {
  const qty = roundQty(quantity);
  if (qty <= 0) { toast('Quantity must be greater than 0', 'error'); return { ok: false }; }
  let product = null;
  let isNew = false;
  if (productId) {
    product = state.products.find(p => p.id === productId) || null;
  }
  if (!product) {
    product = {
      id: 'p-' + uid(), name: name || 'Unnamed Product', sku: (sku && sku.trim()) ? sku.trim() : generateUniqueSku(name),
      category: category || '', unit: (unit && String(unit).trim()) ? String(unit).trim().toLowerCase() : getShopProfile().defaultUnit,
      unitPrice: num(unitPrice), quantity: 0,
      lowStockThreshold: (lowStockThreshold !== undefined && lowStockThreshold !== null) ? Math.max(0, roundQty(lowStockThreshold)) : getLowStockDefault(),
      costPrice: num(costPrice) || 0, barcode: barcode || '',
      partNumber: partNumber || '', brand: brand || '', vehicleCompatibility: vehicleCompatibility || '',
      createdAt: new Date().toISOString(),
    };
    state.products.push(product);
    isNew = true;
  }
  product.quantity = roundQty((product.quantity || 0) + qty);
  if (name && isNew) product.name = name;              // never rename an existing product from a bill's spelling
  if (category) product.category = category;
  if (unit && !product.unit) product.unit = String(unit).trim().toLowerCase();
  if (num(unitPrice)) product.unitPrice = num(unitPrice);
  if (num(costPrice)) product.costPrice = num(costPrice);
  if (barcode) product.barcode = barcode;
  const txId = uid();
  const prevTx = state.transactions[0] || null;
  const txObj = { id: txId, batchId: batchId || '', type: 'add', productId: product.id, productName: product.name, quantity: qty, serialNumbers: [], source: source || 'manual', note: note || '', date: new Date().toISOString() };
  state.transactions.unshift(txObj);
  if (window.SF && SF.signTransaction) SF.signTransaction(txObj, prevTx).then(() => { try { localStorage.setItem(DB_KEY, JSON.stringify(state)); } catch (e) {} });
  saveState(); render();
  return { ok: true, product, isNew, txId };
}

function deductStockEntry({ productId, quantity, serialNumbers, reason, source, batchId }) {
  const product = state.products.find(p => p.id === productId);
  if (!product) { toast('Product not found', 'error'); return { ok: false }; }
  const qty = roundQty(quantity);
  if (qty <= 0) { toast('Enter a valid quantity to deduct', 'error'); return { ok: false }; }
  if ((product.quantity || 0) + 1e-6 < qty) { toast(`❌ Insufficient stock. Available: ${fmtQty(product.quantity, product.unit)}`, 'error'); return { ok: false }; }
  product.quantity = Math.max(0, roundQty((product.quantity || 0) - qty));
  const marked = [];
  (serialNumbers || []).forEach(sn => {
    const s = state.serials.find(x => x.productId === productId && x.serialNumber === sn && x.status === 'in_stock');
    if (s) { s.status = 'sold'; marked.push(sn); }
  });
  const prevTx = state.transactions[0] || null;
  const tx = { id: uid(), batchId: batchId || '', type: 'deduct', productId: product.id, productName: product.name, quantity: qty, serialNumbers: marked, source: source || 'manual', note: reason || '', date: new Date().toISOString() };
  state.transactions.unshift(tx);
  if (window.SF && SF.signTransaction) SF.signTransaction(tx, prevTx).then(() => { try { localStorage.setItem(DB_KEY, JSON.stringify(state)); } catch (e) {} });
  saveState(); render();
  return { ok: true, txId: tx.id, product };
}

/* ---------------- serials ---------------- */
function renderSerials() {
  const html = `<div class="card" style="max-width:760px">
    <div class="field" style="max-width:420px">
      <label>Product</label>
      <select id="serial-product" onchange="serialProductId=this.value; renderSerialList()">
        <option value="">— Select product —</option>
        ${state.products.map(p => `<option value="${p.id}" ${p.id === serialProductId ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}
      </select>
    </div>
    <h3 class="section-title">Serial Numbers</h3>
    <div class="list-row"><div class="grow"><input id="new-serial" type="text" placeholder="e.g. SN-2468" style="max-width:260px"></div><button class="btn btn-success" data-action="serial-add">➕ Add Serial</button></div>
    <div id="serial-list"></div>
  </div>`;
  $('page').innerHTML = html;
  setTopbarActions('');
  renderSerialList();
  return html;
}

function renderSerialList() {
  const host = document.getElementById('serial-list');
  const product = state.products.find(p => p.id === serialProductId);
  if (!product) { host.innerHTML = `<div class="empty">Select a product to view its serial numbers.</div>`; return; }
  const serials = state.serials.filter(s => s.productId === product.id).sort((a, b) => b.serialNumber.localeCompare(a.serialNumber, undefined, { numeric: true }));
  if (serials.length === 0) { host.innerHTML = `<div class="empty">No serial numbers recorded for <strong>${esc(product.name)}</strong> yet.</div>`; return; }
  let html = '';
  serials.forEach(s => {
    const statusCls = s.status === 'in_stock' ? 'badge-ok' : s.status === 'sold' ? 'badge-deduct' : s.status === 'damaged' ? 'badge-low' : 'badge-neutral';
    html += `<div class="serial-item">
      <div><span class="mono strong">${esc(s.serialNumber)}</span> <span class="badge ${statusCls}">${s.status.replace('_', ' ')}</span></div>
      <div class="row-actions">
        ${['in_stock', 'sold', 'damaged', 'returned'].map(st => `<button class="btn btn-sm" data-action="serial-status" data-id="${product.id}" data-serial="${esc(s.serialNumber)}" ${s.status === st ? 'disabled' : ''}>${st.replace('_', ' ')}</button>`).join('')}
      </div>
    </div>`;
  });
  host.innerHTML = html;
}

function addSerialFromForm(el) {
  const product = state.products.find(p => p.id === serialProductId);
  const sn = document.getElementById('new-serial').value.trim();
  if (!product) { toast('Select a product first', 'error'); return; }
  if (!sn) { toast('Enter a serial number', 'error'); return; }
  if (state.serials.some(s => s.productId === product.id && s.serialNumber.toLowerCase() === sn.toLowerCase())) { toast('Serial already exists', 'error'); return; }
  state.serials.push({ id: uid(), productId: product.id, serialNumber: sn, status: 'in_stock' });
  document.getElementById('new-serial').value = '';
  saveState(); render();
  showSuccess('✅ Serial Added!', sn + ' → ' + product.name, 'serials');
}

function setSerialStatus(productId, serialNumber, status) {
  const s = state.serials.find(x => x.productId === productId && x.serialNumber === serialNumber);
  if (s) { s.status = status; saveState(); render(); }
}

/* ---------------- transactions (with 1-click Undo) ---------------- */
function undoTransaction(txId) {
  const target = state.transactions.find(t => t.id === txId);
  if (!target || target.undone) return;
  const batch = target.batchId ? state.transactions.filter(t => t.batchId === target.batchId && !t.undone) : [target];
  const msg = batch.length > 1
    ? `Undo all ${batch.length} items from this bill upload?`
    : `Undo "${target.type.toUpperCase()} ${target.quantity} × ${target.productName}"?`;
  confirmDialog(msg, function () {
    let count = 0;
    batch.forEach(t => {
      const p = state.products.find(x => x.id === t.productId);
      if (p) {
        if (t.type === 'add') p.quantity = Math.max(0, roundQty((p.quantity || 0) - num(t.quantity)));
        else if (t.type === 'deduct') p.quantity = roundQty((p.quantity || 0) + num(t.quantity));
      }
      t.undone = true;
      count++;
    });
    saveState();
    render();
    toast(`↩️ Reverted ${count} stock movement${count > 1 ? 's' : ''}`, 'success');
  });
}

function renderTransactions() {
  const total = state.transactions.length;
  const totalPages = Math.max(1, Math.ceil(total / TX_PAGE_SIZE));
  if (txPage > totalPages) txPage = totalPages;
  if (txPage < 1) txPage = 1;
  const startIdx = (txPage - 1) * TX_PAGE_SIZE;
  const pageTx = state.transactions.slice(startIdx, startIdx + TX_PAGE_SIZE);

  let html = `<div class="toolbar">
    <div class="muted" style="font-size:13px">${total} recorded stock movement${total === 1 ? '' : 's'} · SHA-256 hash-chained audit trail</div>
    <div class="toolbar-right">
      <button class="btn btn-sm" data-action="verify-audit">Verify Audit Integrity</button>
    </div>
  </div>`;
  html += `<div class="card table-card"><div class="table-wrap"><table class="data">`;
  html += `<thead><tr><th>Date</th><th>Type</th><th>Product</th><th>Quantity</th><th>Source</th><th>Note</th><th style="text-align:right">Undo</th></tr></thead><tbody>`;
  if (pageTx.length === 0) {
    html += `<tr><td colspan="7"><div class="empty">No transactions yet. Upload a bill or adjust stock to create entries.</div></td></tr>`;
  }
  pageTx.forEach(t => {
    const isNew = justAddedIds.has(t.id);
    const badge = t.type === 'add' ? '<span class="badge badge-add">ADD</span>' : t.type === 'return' ? '<span class="badge badge-return">RETURN</span>' : '<span class="badge badge-deduct">DEDUCT</span>';
    const canUndo = !t.undone && (t.type === 'add' || t.type === 'deduct');
    html += `<tr class="${isNew ? 'tx-new' : ''}" style="${t.undone ? 'opacity:0.55' : ''}">
      <td style="white-space:nowrap" class="num">${fmtDate(t.date)}</td>
      <td>${badge}</td>
      <td><div class="strong">${esc(t.productName)}</div>${t.auditHash ? `<div class="mono muted" style="font-size:10.5px">#${esc(t.auditHash.slice(0, 10))}</div>` : ''}</td>
      <td><span class="strong num">${t.quantity}</span></td>
      <td>${esc(t.source)}</td>
      <td>${esc(t.note || '—')}</td>
      <td style="text-align:right">${canUndo ? `<button class="btn btn-sm" data-action="tx-undo" data-id="${t.id}"><span class="ic">${IC.undo}</span> Undo</button>` : (t.undone ? '<span class="muted" style="font-size:12px">Undone</span>' : '—')}</td>
    </tr>`;
  });
  html += `</tbody></table></div>`;
  if (total > TX_PAGE_SIZE) {
    html += `<div class="pager-bar">
      <span>Showing ${startIdx + 1}–${Math.min(startIdx + TX_PAGE_SIZE, total)} of ${total} transactions</span>
      <div style="display:flex;gap:6px">
        <button type="button" class="btn btn-sm" data-action="tx-page" data-page="${txPage - 1}" ${txPage <= 1 ? 'disabled' : ''}>Prev</button>
        <button type="button" class="btn btn-sm" data-action="tx-page" data-page="${txPage + 1}" ${txPage >= totalPages ? 'disabled' : ''}>Next</button>
      </div>
    </div>`;
  }
  html += `</div>`;
  $('page').innerHTML = html;
  setTopbarActions('');
  return html;
}

/* ---------------- deduct page (Manual + Bill Upload) ---------------- */
function renderDeduct() {
  let html = `<div class="tabs">
    <button class="tab ${deductTab === 'manual' ? 'active' : ''}" data-action="deduct-tab" data-tab="manual"><span class="ic">${IC.edit}</span> Manual Deduct</button>
    <button class="tab ${deductTab === 'bill' ? 'active' : ''}" data-action="deduct-tab" data-tab="bill"><span class="ic">${IC.scan}</span> Bill / Sheet Upload</button>
  </div>`;

  if (deductTab === 'bill') {
    html += renderBillUploadCard('deduct');
    $('page').innerHTML = html;
    setTopbarActions('');
    return html;
  }

  const product = state.products.find(p => p.id === deductProductId) || null;
  const serials = product ? state.serials.filter(s => s.productId === product.id && s.status === 'in_stock') : [];
  let checklist = '';
  if (product && serials.length > 0) {
    checklist = `<div class="field"><label>Select specific serial numbers to deduct (optional)</label><div style="border:1px solid var(--border);border-radius:8px;padding:8px;max-height:180px;overflow:auto">
      ${serials.map(s => `<label style="display:flex;gap:8px;align-items:center;padding:5px 0;font-weight:400"><input type="checkbox" class="serial-check" data-serial="${s.serialNumber}" value="${s.serialNumber}"> <span class="mono">${esc(s.serialNumber)}</span></label>`).join('')}
    </div></div>`;
  }
  html += `<form id="deduct-form" class="card" style="max-width:560px" novalidate>
    <h3>➖ Removing stock? (sale, damage, return…)</h3>
    <div class="field">
      <label>Step 1 · Product *</label>
      <div style="display:flex;gap:8px">
        <input id="deduct-product" class="search-input" style="flex:1" list="product-datalist" value="${(() => { const sp = state.products.find(p => p.id === deductProductId); return sp ? esc(sp.name) : ''; })()}" placeholder="🔍 Type to search product…" autocomplete="off" oninput="onDeductProductInput(this)" onchange="onDeductProductChange(this)">
        <button type="button" class="btn btn-sm" data-action="scan-open" data-context="deduct">📷</button>
      </div>
      <p class="hint">Type karo — matching products dikhte hain · 📷 scan bhi kar sakte ho</p>
    </div>
    <div id="deduct-product-summary" class="muted" style="margin:-6px 0 12px;font-size:13px"></div>
    <div class="field">
      <label>Step 2 · How much stock to remove? *</label>
      <input id="deduct-qty" type="number" min="0.01" step="any" value="1" required inputmode="decimal">
      <p class="hint">Whole or decimal units (e.g. 2 pcs, 0.5 kg, 3.25 mtr)</p>
    </div>
    ${checklist}
    <div class="field">
      <label>Step 3 · Why remove? *</label>
      <select id="deduct-reason" required>
        <option value="">— Select reason —</option>
        <option value="Sale">Sold to customer</option>
        <option value="Return">Return to supplier</option>
        <option value="Damage">Damaged</option>
        <option value="Loss">Loss / Theft</option>
        <option value="Transfer">Transfer to another shop</option>
        <option value="Other">Other</option>
      </select>
      <p class="hint">Tip: Have a printed/photo sales bill? Switch to the <strong>📄 Bill / Sheet Upload</strong> tab above!</p>
    </div>
    <div class="field"><label>Note (optional)</label><input id="deduct-note" type="text" placeholder="e.g. Sold to Ramesh"></div>
    <div class="field" style="grid-column:1/-1">
      <label style="display:flex;gap:8px;align-items:center"><input id="deduct-count-sale" type="checkbox" onchange="toggleDeductSale()"> 💰 Deduct from stock <b>and</b> count in Today's Sales</label>
      <p class="hint">Direct sale (bina bill ke) — stock katega aur amount aaj ki sale me jud jayega</p>
    </div>
    <div class="field" id="deduct-sale-amt-wrap" hidden>
      <label>Sale Amount ${esc(getCurrency())}</label>
      <input id="deduct-sale-amount" type="number" min="0" step="0.01" value="0" inputmode="decimal">
      <p class="hint">Customer ne jitna paisa diya (0 chhodoge to product ka rate use hoga)</p>
    </div>
    <button type="submit" class="btn btn-danger btn-lg">➖ Deduct from Stock</button>
  </form>`;
  $('page').innerHTML = html;
  setTopbarActions('');
  renderDeductProducts();
  ensureProductDatalist();
  return html;
}

function renderDeductProducts() {
  const summary = document.getElementById('deduct-product-summary');
  const product = state.products.find(p => p.id === deductProductId);
  if (product) summary.textContent = `📦 Current stock of ${product.name}: ${product.quantity} units`;
  else summary.textContent = '';
}

/* type-to-search product in the deduct form */
function onDeductProductInput(el) {
  const p = findProductByLabel(el.value);
  el.dataset.pid = p ? p.id : '';
  if (p && deductProductId !== p.id) { deductProductId = p.id; renderDeductProducts(); }
}

function onDeductProductChange(el) {
  const p = findProductByLabel(el.value);
  if (p) { deductProductId = p.id; el.value = p.name; render(); }
  else { deductProductId = ''; renderDeductProducts(); }
}

/* ---------------- billing ---------------- */
let billingPartyFilter = '';
let billingTab = 'gst';

function renderBilling() {
  const gstCount = state.invoices.filter(i => (i.mode || 'gst') === 'gst').length;
  const ngCount = state.invoices.filter(i => i.mode === 'nongst').length;
  let html = `<div class="tabs">
    <button class="tab ${billingTab === 'gst' ? 'active' : ''}" data-action="billing-tab" data-tab="gst">🧾 GST Bills (${gstCount})</button>
    <button class="tab ${billingTab === 'nongst' ? 'active' : ''}" data-action="billing-tab" data-tab="nongst">🧾 Non-GST Bills (${ngCount})</button>
    <button class="tab ${billingTab === 'formats' ? 'active' : ''}" data-action="billing-tab" data-tab="formats">⚙️ Bill Formats (${(state.billFormats || []).length})</button>
  </div>`;
  if (billingTab === 'formats') {
    html += renderBillFormatsTab();
    document.getElementById('page').innerHTML = html;
    setTopbarActions('');
    return html;
  }
  const mode = billingTab;
  const list = state.invoices.filter(inv => billingPartyFilter ? inv.customerId === billingPartyFilter : (inv.mode || 'gst') === mode);
  const fltName = (state.parties.find(p => p.id === billingPartyFilter) || {}).name;
  const unpaidMode = state.invoices.filter(i => (i.mode || 'gst') === mode && i.status === 'unpaid').length;
  const modeLabel = mode === 'gst' ? 'GST Bills' : 'Non-GST Bills';
  html += `<div class="toolbar">
    <div class="muted" style="font-size:13px">${billingPartyFilter ? `Showing bills of <strong>${esc(fltName)}</strong>` : `${modeLabel}: ${list.length} total · ${unpaidMode} unpaid`}</div>
    <div class="toolbar-right">
      ${billingPartyFilter ? `<button class="btn btn-sm" data-action="billing-clear-filter">✕ Clear filter</button>` : ''}
      <button class="btn btn-sm" data-action="billing-tab" data-tab="formats">⚙️ Format</button>
      <button class="btn btn-primary" data-action="${mode === 'gst' ? 'goto-invoice-gst' : 'goto-invoice-ng'}">🧾 New ${mode === 'gst' ? 'GST' : 'Non-GST'} Bill</button>
    </div></div>`;
  html += `<div class="cards-list">`;
  if (list.length === 0) {
    html += `<div class="card"><div class="empty">${mode === 'gst' ? 'No GST bills yet.' : 'No Non-GST bills yet.'}<br><button class="btn btn-primary" style="margin-top:12px" data-action="${mode === 'gst' ? 'goto-invoice-gst' : 'goto-invoice-ng'}">🧾 Create your first ${mode === 'gst' ? 'GST' : 'Non-GST'} bill</button>${(state.billFormats || []).length === 0 ? `<br><span class="muted" style="font-size:12px">Tip: add your shop name & address in <button class="btn-link" data-action="billing-tab" data-tab="formats" style="padding:0">Bill Formats</button> so bills print with your details</span>` : ''}</div></div>`;
  }
  list.forEach(inv => {
    const stCls = inv.status === 'paid' ? 'badge-ok' : inv.status === 'unpaid' ? 'badge-low' : 'badge-neutral';
    const modeBadge = (inv.mode || 'gst') === 'gst' ? '<span class="badge badge-neutral">GST</span> ' : '<span class="badge badge-info">No GST</span> ';
    html += `<div class="card party-card">
      <div class="party-head">
        <div>
          <div class="strong">${esc(inv.customerName)} ${modeBadge}</div>
          <div class="muted" style="font-size:12px"><span class="mono">${esc(inv.invoiceNo)}</span> · ${inv.items ? inv.items.length : 0} items · ${fmtDate(inv.date)}</div>
        </div>
        <div style="text-align:right">
          <span class="badge ${stCls}">${inv.status}</span>
          <div class="strong" style="margin-top:4px">${fmtMoney(inv.total)}</div>
        </div>
      </div>
      <div class="row-actions" style="margin-top:10px">
        <button class="btn btn-sm" data-action="invoice-view" data-id="${inv.id}">👁 View</button>
        <button class="btn btn-sm" data-action="invoice-print" data-id="${inv.id}">🖨 Print</button>
      </div>
    </div>`;
  });
  html += `</div>`;
  document.getElementById('page').innerHTML = html;
  setTopbarActions(pageBtnBilling());
  return html;
}

function pageBtnBilling() {
  return `<button class="btn btn-primary" data-action="${billingTab === 'nongst' ? 'goto-invoice-ng' : 'goto-invoice-gst'}">🧾 New ${billingTab === 'nongst' ? 'Non-GST' : 'GST'} Bill</button>`;
}

/* -------- bill formats (personal bill templates) -------- */
let editingFormatId = null;

function renderBillFormatsTab() {
  const fmts = state.billFormats || [];
  let html = `<div class="toolbar">
    <div class="muted" style="font-size:13px">Your personal bill format — shop name, address, GSTIN & footer printed on every bill</div>
    <div class="toolbar-right"><button class="btn btn-primary" data-action="format-new">✚ New Bill Format</button></div></div>`;
  if (fmts.length === 0) {
    html += `<div class="card"><div class="empty">No personal bill formats yet.<br><span class="muted" style="font-size:13px">A format puts your shop details on every printed bill — <strong>one for GST bills, one for Non-GST bills</strong><br>(or one format for both).</span><br><button class="btn btn-primary" style="margin-top:12px" data-action="format-new">✚ Create your first bill format</button></div></div>`;
    return html;
  }
  html += `<div class="cards-list">`;
  fmts.forEach(f => {
    const modeBadge = f.mode === 'gst' ? '<span class="badge badge-neutral">GST</span>' : f.mode === 'nongst' ? '<span class="badge badge-info">Non-GST</span>' : '<span class="badge">GST + Non-GST</span>';
    const defBadge = f.isDefaultGst && f.mode !== 'nongst' ? '<span class="badge badge-ok">Default for GST</span> ' : '';
    const defBadgeNg = f.isDefaultNg && f.mode !== 'gst' ? '<span class="badge badge-ok">Default for Non-GST</span> ' : '';
    html += `<div class="card party-card">
      <div class="party-head">
        <div>
          <div class="strong">${esc(f.name)} ${modeBadge} ${defBadge}${defBadgeNg}${f.templateImage ? ' <span class="badge badge-info">📄 Template</span>' : ''}</div>
          <div class="muted" style="font-size:12px">${esc(f.shopName || 'Shop name not set')}${f.gstin && f.mode !== 'nongst' ? ' · GSTIN ' + esc(f.gstin) : ''}${f.prefix ? ' · Bill no. starts with ' + esc(f.prefix) : ''}${f.templateImage ? ' · ' + esc(f.templateName || 'template') : ''}</div>
        </div>
        ${f.templateImage ? `<img src="${f.templateImage}" style="max-width:56px;max-height:76px;border:1px solid #ddd;border-radius:6px;background:#fff">` : ''}
      </div>
      <div class="row-actions" style="margin-top:10px">
        <button class="btn btn-sm" data-action="format-edit" data-id="${f.id}">✏️ Edit</button>
        ${f.mode !== 'nongst' && !f.isDefaultGst ? `<button class="btn btn-sm" data-action="format-default" data-id="${f.id}" data-mode="gst">★ Make default for GST</button>` : ''}
        ${f.mode !== 'gst' && !f.isDefaultNg ? `<button class="btn btn-sm" data-action="format-default" data-id="${f.id}" data-mode="nongst">★ Make default for Non-GST</button>` : ''}
        <button class="btn btn-sm btn-danger" data-action="format-delete" data-id="${f.id}">🗑 Delete</button>
      </div>
    </div>`;
  });
  html += `</div>`;
  return html;
}

function openBillFormatModal(f) {
  editingFormatId = f ? f.id : null;
  fmtTemplateDraft = undefined;
  document.getElementById('bf-title').textContent = f ? '⚙️ Edit Bill Format' : '⚙️ New Bill Format';
  document.getElementById('fmt-name').value = f ? (f.name || '') : '';
  document.getElementById('fmt-mode').value = f ? (f.mode || 'both') : 'both';
  document.getElementById('fmt-shop').value = f ? (f.shopName || '') : '';
  document.getElementById('fmt-address').value = f ? (f.address || '') : '';
  document.getElementById('fmt-phone').value = f ? (f.phone || '') : '';
  document.getElementById('fmt-gstin').value = f ? (f.gstin || '') : '';
  document.getElementById('fmt-gstrate').value = f ? (f.defaultGst || '') : '';
  document.getElementById('fmt-prefix').value = f ? (f.prefix || '') : '';
  document.getElementById('fmt-footer').value = f ? (f.footer || '') : '';
  document.getElementById('fmt-def-gst').checked = !!(f && f.isDefaultGst);
  document.getElementById('fmt-def-ng').checked = !!(f && f.isDefaultNg);
  document.getElementById('fmt-tmpl-top').value = f && f.tmplTop ? f.tmplTop : 40;
  const fin = document.getElementById('fmt-template');
  if (fin) fin.value = '';
  renderFmtTemplatePreview(f && f.templateImage ? f : null);
  document.getElementById('modal-billformat').removeAttribute('hidden');
}

/* ---- bill template (PDF / image) ---- */
let fmtTemplateDraft = undefined; // undefined = untouched, null = removed, {dataURL, name} = new

function renderFmtTemplatePreview(f) {
  const host = document.getElementById('fmt-template-preview');
  if (!host) return;
  if (f && f.templateImage) {
    host.innerHTML = `<div style="display:flex;align-items:center;gap:10px"><img src="${f.templateImage}" style="max-width:120px;max-height:160px;border:1px solid #ddd;border-radius:6px;background:#fff"><div><div class="strong" style="font-size:13px">📄 ${esc(f.templateName || 'Template set')}</div><button type="button" class="btn btn-sm btn-danger" style="margin-top:6px" onclick="clearFmtTemplate()">🗑 Remove template</button></div></div>`;
  } else {
    host.innerHTML = '';
  }
}

function clearFmtTemplate() {
  fmtTemplateDraft = null;
  renderFmtTemplatePreview(null);
  const fin = document.getElementById('fmt-template');
  if (fin) fin.value = '';
  toast('Template removed — normal bill print hoga', 'info');
}

async function onFmtTemplateChange(input) {
  const file = input && input.files && input.files[0];
  if (!file) return;
  if (window.SF && SF.validateUpload) {
    const v = SF.validateUpload(file, 'template');
    if (!v.ok) { toast(v.error, 'error'); input.value = ''; return; }
  }
  toast('Optimizing template image…', 'info');
  try {
    let dataURL;
    if (/\.pdf$/i.test(file.name) || file.type === 'application/pdf') {
      dataURL = await pdfPageToImage(file, 1.5);
    } else if (window.SF && SF.compressImageToWebp) {
      dataURL = await SF.compressImageToWebp(file, 1200);
    } else {
      const raw = await new Promise((resolve, reject) => {
        const r = new FileReader();
        r.onload = () => resolve(r.result);
        r.onerror = () => reject(new Error('read failed'));
        r.readAsDataURL(file);
      });
      dataURL = await resizeImageDataURL(raw, 1200);
    }
    fmtTemplateDraft = { dataURL, name: file.name };
    renderFmtTemplatePreview({ templateImage: dataURL, templateName: file.name });
    toast('Template optimized (WebP) — click Save Format', 'success');
  } catch (err) {
    toast('Could not load template: ' + err.message, 'error');
    input.value = '';
  }
}

/* convert first page of a PDF to a JPEG dataURL using pdf.js */
async function pdfPageToImage(file, scale) {
  const pdfjs = await loadScriptOnce('https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js', 'pdfjsLib', 'https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.min.js');
  pdfjs.GlobalWorkerOptions.workerSrc = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.worker.min.js';
  const buf = await file.arrayBuffer();
  const pdf = await pdfjs.getDocument({ data: buf }).promise;
  const page = await pdf.getPage(1);
  const viewport = page.getViewport({ scale: scale || 1.5 });
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(viewport.width);
  canvas.height = Math.round(viewport.height);
  await renderPdfPage(page, viewport, canvas, 45000);
  return canvas.toDataURL('image/jpeg', 0.85);
}

/* shrink an image dataURL so big camera photos don't blow up localStorage */
function resizeImageDataURL(dataURL, maxW) {
  return new Promise(resolve => {
    const img = new Image();
    img.onload = () => {
      if (img.width <= maxW) { resolve(dataURL); return; }
      const c = document.createElement('canvas');
      c.width = maxW;
      c.height = Math.round(img.height * (maxW / img.width));
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      resolve(c.toDataURL('image/jpeg', 0.85));
    };
    img.onerror = () => resolve(dataURL);
    img.src = dataURL;
  });
}

function closeBillFormatModal() {
  document.getElementById('modal-billformat').setAttribute('hidden', '');
  editingFormatId = null;
}

function handleBillFormatSave(e) {
  e.preventDefault();
  const name = document.getElementById('fmt-name').value.trim();
  if (!name) { toast('Give the format a name, e.g. "Main GST format"', 'error'); return; }
  const f = {
    id: editingFormatId || 'fmt-' + uid(),
    name,
    mode: document.getElementById('fmt-mode').value || 'both',
    shopName: document.getElementById('fmt-shop').value.trim(),
    address: document.getElementById('fmt-address').value.trim(),
    phone: document.getElementById('fmt-phone').value.trim(),
    gstin: document.getElementById('fmt-gstin').value.trim().toUpperCase(),
    defaultGst: num(document.getElementById('fmt-gstrate').value),
    prefix: document.getElementById('fmt-prefix').value.trim(),
    footer: document.getElementById('fmt-footer').value.trim(),
    isDefaultGst: document.getElementById('fmt-def-gst').checked,
    isDefaultNg: document.getElementById('fmt-def-ng').checked,
    tmplTop: num(document.getElementById('fmt-tmpl-top').value) || 40,
  };
  // template: keep existing unless changed/removed
  if (fmtTemplateDraft === null) { f.templateImage = ''; f.templateName = ''; }
  else if (fmtTemplateDraft && fmtTemplateDraft.dataURL) { f.templateImage = fmtTemplateDraft.dataURL; f.templateName = fmtTemplateDraft.name; }
  else if (editingFormatId) {
    const ex = billFormatById(editingFormatId);
    f.templateImage = ex ? (ex.templateImage || '') : '';
    f.templateName = ex ? (ex.templateName || '') : '';
  } else { f.templateImage = ''; f.templateName = ''; }
  // only one default per bill type
  if (f.isDefaultGst) (state.billFormats || []).forEach(x => { if (x.id !== f.id) delete x.isDefaultGst; });
  if (f.isDefaultNg) (state.billFormats || []).forEach(x => { if (x.id !== f.id) delete x.isDefaultNg; });
  const idx = (state.billFormats || []).findIndex(x => x.id === f.id);
  if (idx >= 0) state.billFormats[idx] = f; else state.billFormats.unshift(f);
  migrateState();
  saveState();
  closeBillFormatModal();
  billingTab = 'formats';
  render();
  showSuccess('✅ Bill Format Saved!', `${f.name} — bills will now print with your shop details${f.templateImage ? ' · apne template par 📄' : ''}`, 'billing');
}

function printInvoice(id) {
  const inv = state.invoices.find(i => i.id === id);
  if (!inv) return;
  const mode = inv.mode || 'gst';
  const fmt = billFormatById(inv.formatId) || billFormatFor(mode);
  const isGst = mode === 'gst';
  const lines = inv.items || [];
  const shopName = (fmt && fmt.shopName) ? esc(fmt.shopName) : 'StockFlow';
  const shopLines = [];
  if (fmt && fmt.address) shopLines.push(esc(fmt.address));
  if (fmt && fmt.phone) shopLines.push('📞 ' + esc(fmt.phone));
  if (isGst && fmt && fmt.gstin) shopLines.push('GSTIN: ' + esc(fmt.gstin));
  const footer = (fmt && fmt.footer) ? esc(fmt.footer) : 'Thank you for your business!';
  const billTitle = isGst ? 'GST Invoice / Bill' : 'Bill / Memo (No GST)';
  const dataBlock = `
    <div style="display:flex;justify-content:space-between">
      <div><strong>Bill No:</strong> ${esc(inv.invoiceNo)}</div>
      <div><strong>Date:</strong> ${fmtDate(inv.date)}</div>
    </div>
    <div style="margin:10px 0"><strong>Customer:</strong> ${esc(inv.customerName)}</div>
    <table style="width:100%;border-collapse:collapse;margin-top:8px">
      <tr style="background:#eee"><th style="border:1px solid #999;padding:4px">Product</th><th style="border:1px solid #999;padding:4px">Qty</th><th style="border:1px solid #999;padding:4px">Rate</th>${isGst ? '<th style="border:1px solid #999;padding:4px">GST</th>' : ''}<th style="border:1px solid #999;padding:4px">Amount</th></tr>
      ${lines.map(l => `<tr><td style="border:1px solid #999;padding:4px">${esc(l.name)}</td><td style="border:1px solid #999;padding:4px">${l.qty}</td><td style="border:1px solid #999;padding:4px">${fmtMoney(l.unitPrice)}</td>${isGst ? `<td style="border:1px solid #999;padding:4px">${l.gstRate}%</td>` : ''}<td style="border:1px solid #999;padding:4px">${fmtMoney(l.qty * l.unitPrice - (l.discount||0))}${l.discountPct ? `<div style="font-size:10px">(${l.discountPct}% off)</div>` : ''}</td></tr>`).join('')}
    </table>
    <div style="margin-top:10px;text-align:right">
      <div>Subtotal: ${fmtMoney(inv.subtotal)} &nbsp; ${isGst ? 'GST: ' + fmtMoney(inv.gst) + ' &nbsp; ' : ''}Discount: ${fmtMoney(inv.discountTotal)} &nbsp; <strong>Total: ${fmtMoney(inv.total)}</strong></div>
    </div>
    <div style="margin-top:14px;font-size:12px">${footer}</div>`;
  let html;
  if (fmt && fmt.templateImage) {
    // print on the user's own bill template: template as full-page background, data overlaid
    const topPct = fmt.tmplTop || 40;
    html = `<div style="position:relative;width:200mm;min-height:280mm;font-family:Arial,sans-serif;color:#000">
      <img src="${fmt.templateImage}" style="position:absolute;top:0;left:0;width:100%;z-index:0">
      <div style="position:absolute;left:10%;right:10%;top:${topPct}%;z-index:1">${dataBlock}</div>
    </div>`;
  } else {
    html = `<div style="font-family:Arial,sans-serif;padding:20px;color:#000">
    <h2 style="margin:0">${shopName}</h2>
    ${shopLines.length ? `<div style="font-size:12px;line-height:1.5;margin:2px 0 8px">${shopLines.join('<br>')}</div>` : ''}
    <div style="margin-bottom:10px;font-weight:600">${billTitle}</div>
    ${dataBlock}
    <div style="margin-top:20px">${footer}${fmt && fmt.phone ? '<div style="font-size:11px;margin-top:6px">For queries contact: ' + esc(fmt.phone) + '</div>' : ''}</div>
  </div>`;
  }
  document.getElementById('print-area').innerHTML = html;
  document.getElementById('print-area').classList.remove('hidden');
  window.print();
  document.getElementById('print-area').classList.add('hidden');
}

function openInvoiceModal(invoice, forceMode) {
  editingProductId = invoice ? invoice.id : null;
  invoiceMode = (invoice ? (invoice.mode || 'gst') : (forceMode || 'gst'));
  const modeLbl = invoiceMode === 'gst' ? 'GST Bill' : 'Non-GST Bill';
  document.getElementById('invoice-modal-title').textContent = invoice ? '🧾 ' + invoice.invoiceNo : '🧾 New ' + modeLbl;
  document.getElementById('inv-gstfield-wrap').hidden = invoiceMode !== 'gst';
  document.getElementById('inv-subtitle').textContent = invoiceMode === 'gst' ? 'GST bill — GST % per item, tax shown separately' : 'Non-GST bill — no tax column, total = rate × qty (minus discount)';
  document.getElementById('invoice-save-btn').textContent = invoice ? '💾 Save Changes' : '💾 Save Bill & Deduct Stock';
  // bill number suggestion
  const fmt = invoice ? billFormatById(invoice.formatId) : null;
  const defFmt = billFormatFor(invoiceMode) || fmt;
  const nextNo = invoice ? invoice.invoiceNo : suggestBillNo(invoiceMode, defFmt);
  document.getElementById('inv-no').value = nextNo;
  document.getElementById('inv-date').value = invoice ? (invoice.date || '').slice(0, 10) : new Date().toISOString().slice(0, 10);
  const custEl = document.getElementById('inv-customer');
  ensurePartyDatalist('customer');
  const custObj = invoice ? state.parties.find(p => p.id === invoice.customerId) : null;
  custEl.value = custObj ? custObj.name : '';
  custEl.dataset.pid = custObj ? custObj.id : '';
  document.getElementById('inv-status').value = invoice ? (invoice.status || 'unpaid') : 'unpaid';
  // format picker
  const fmtSel = document.getElementById('inv-format-wrap');
  const fmtOpts = (state.billFormats || []).filter(f => invoiceMode === 'gst' ? f.mode !== 'nongst' : f.mode !== 'gst');
  fmtSel.hidden = fmtOpts.length === 0;
  if (fmtOpts.length) {
    const sel = document.getElementById('inv-format');
    const activeId = invoice ? (invoice.formatId || '') : ((defFmt && defFmt.id) || '');
    sel.innerHTML = '<option value="">No format — plain bill</option>' + fmtOpts.map(f => `<option value="${f.id}" ${f.id === activeId ? 'selected' : ''}>${esc(f.name)}</option>`).join('');
  }
  invoiceLines = (invoice && invoice.items && invoice.items.length) ? invoice.items.map(i => ({ productId: i.productId || '', name: i.name || '', qty: i.qty || 0, unitPrice: i.unitPrice || 0, gstRate: invoiceMode === 'gst' ? (i.gstRate || 18) : 0, discount: i.discount || 0, discountPct: i.discountPct != null ? i.discountPct : (i.discount && i.qty * i.unitPrice > 0 ? +((i.discount / (i.qty * i.unitPrice)) * 100).toFixed(2) : 0) })) : [ { productId: '', qty: 1, unitPrice: 0, gstRate: invoiceMode === 'gst' ? (defFmt && defFmt.defaultGst ? defFmt.defaultGst : 18) : 0, discount: 0, discountPct: 0 } ];
  renderInvoiceLines();
  computeInvoiceTotals();
  document.getElementById('modal-invoice').removeAttribute('hidden');
}

function suggestBillNo(mode, fmt) {
  // use the format's prefix only when the format is exclusive to this bill type,
  // otherwise keep GST-/NG- prefixes separate so numbers don't collide
  const prefix = (fmt && fmt.mode === mode && fmt.prefix) ? fmt.prefix : (mode === 'gst' ? 'GST-' : 'NG-');
  const n = state.invoices.filter(i => (i.mode || 'gst') === mode).length + 1;
  return prefix + String(n).padStart(4, '0');
}

function closeInvoiceModal() { document.getElementById('modal-invoice').setAttribute('hidden', ''); editingProductId = null; }

let invoiceLines = [ { productId: '', qty: 1, unitPrice: 0, gstRate: 18, discount: 0, discountPct: 0 } ];
let invoiceMode = 'gst';
let partyTab = 'customers';
let partyQuery = '';

/* ------- searchable product picker (input + native datalist) ------- */
function ensureProductDatalist() {
  let dl = document.getElementById('product-datalist');
  if (!dl) { dl = document.createElement('datalist'); dl.id = 'product-datalist'; document.body.appendChild(dl); }
  dl.innerHTML = state.products.map(p => `<option value="${esc(p.name)}">${esc(p.category || '')}</option>`).join('');
  return dl;
}

function findProductByLabel(label) {
  const n = String(label || '').trim().toLowerCase();
  if (!n) return null;
  return state.products.find(p => (p.name || '').toLowerCase() === n)
    || state.products.find(p => (p.name || '').toLowerCase().startsWith(n))
    || state.products.find(p => (p.name || '').toLowerCase().indexOf(n) >= 0)
    || null;
}

function productInputHtml(cls, it, hint) {
  const p = state.products.find(x => x.id === it.productId);
  return `<input class="${cls} product-search" list="product-datalist" value="${esc(p ? p.name : (it.name || ''))}" data-pid="${it.productId || ''}" placeholder="${hint || '🔍 Type to search product…'}" autocomplete="off">`;
}

/* ---- type-to-search party picker (dropdown of available parties as you type) ---- */
function ensurePartyDatalist(type) {
  const id = 'party-dl-' + (type || 'customer');
  let dl = document.getElementById(id);
  if (!dl) { dl = document.createElement('datalist'); dl.id = id; document.body.appendChild(dl); }
  dl.innerHTML = state.parties.filter(p => p.type === (type || 'customer')).map(p => `<option value="${esc(p.name)}">${esc(p.phone || '')}</option>`).join('');
  return dl;
}

function findPartyByLabel(type, label) {
  const n = String(label || '').trim().toLowerCase();
  if (!n) return null;
  const list = state.parties.filter(p => p.type === type);
  return list.find(p => (p.name || '').toLowerCase() === n)
    || list.find(p => (p.name || '').toLowerCase().startsWith(n))
    || list.find(p => (p.name || '').toLowerCase().indexOf(n) >= 0)
    || null;
}

function partyInputHtml(id, type, partyId, hint) {
  const p = state.parties.find(x => x.id === partyId);
  return `<input id="${id}" class="party-input" list="party-dl-${type}" data-ptype="${type}" data-pid="${p ? p.id : ''}" value="${esc(p ? p.name : '')}" placeholder="${hint || '🔍 Type to search party…'}" autocomplete="off" oninput="onPartyInput(this)" onchange="onPartyInput(this)">`;
}

function onPartyInput(el) {
  const p = findPartyByLabel(el.dataset.ptype, el.value);
  el.dataset.pid = p ? p.id : '';
  if (el.id === 'pay-party') updatePayOutstanding();
  if (el.id === 'old-party') updateOldHint();
}

/* resolve the party chosen in a search input → id ('' if none matched) */
function partyInputId(id) {
  const el = document.getElementById(id);
  if (!el) return '';
  if (el.dataset && el.dataset.pid) return el.dataset.pid;
  const p = findPartyByLabel(el.dataset.ptype, el.value);
  return p ? p.id : '';
}

function addInvoiceLine() { ensureProductDatalist(); invoiceLines.push({ productId: '', qty: 1, unitPrice: 0, gstRate: invoiceMode === 'gst' ? 18 : 0, discount: 0 }); renderInvoiceLines(); }

function renderInvoiceLines() {
  const host = document.getElementById('invoice-lines');
  host.innerHTML = '';
  invoiceLines.forEach((it, i) => {
    const gstCell = invoiceMode === 'gst' ? `<div class="il-cell"><label>GST %</label><select class="line-gst">${[0, 5, 12, 18, 28].map(g => `<option value="${g}" ${(it.gstRate || 18) === g ? 'selected' : ''}>${g}%</option>`).join('')}</select></div>` : '';
    const row = document.createElement('div');
    row.className = 'invoice-line invoice-line-row';
    row.dataset.line = i;
    row.innerHTML = `
      <div class="il-cell il-product"><label>Product</label>${productInputHtml('line-product', it)}</div>
      <div class="il-cell"><label>Qty</label><input class="line-qty" type="number" min="0.01" step="any" value="${it.qty || 1}" inputmode="decimal" placeholder="1"></div>
      <div class="il-cell"><label>Rate ${esc(getCurrency())}</label><input class="line-price" type="number" min="0" step="0.01" value="${it.unitPrice || 0}" inputmode="decimal" placeholder="0.00"></div>
      ${gstCell}
      <div class="il-cell"><label>Disc %</label><input class="line-discpct" type="number" min="0" max="100" step="0.01" value="${it.discountPct != null ? it.discountPct : 0}" inputmode="decimal" placeholder="0"></div>
      <div class="il-cell"><label>Amount</label><div class="line-amt">0.00</div></div>
      <div class="il-cell il-del"><label>&nbsp;</label><button type="button" class="btn btn-sm btn-danger line-remove" data-action="invoice-line-remove" title="Remove this item">✕</button></div>`;
    host.appendChild(row);
  });
  syncInvoiceLines();
  if (!host.dataset.wired) {
    host.addEventListener('input', onInvoiceLineInput);
    host.addEventListener('change', onInvoiceLineInput);
    host.dataset.wired = '1';
  }
  ensureProductDatalist();
}

function onInvoiceLineInput(e) {
  const t = e.target;
  const row = t.closest && t.closest('.invoice-line-row');
  if (!row) return;
  syncInvoiceLines();
  if (t.classList && t.classList.contains('product-search')) {
    const i = parseInt(row.dataset.line);
    const p = findProductByLabel(t.value);
    invoiceLines[i].productId = p ? p.id : '';
    if (p) {
      t.dataset.pid = p.id;
      invoiceLines[i].unitPrice = p.unitPrice || 0;
      const priceEl = row.querySelector('.line-price');
      if (priceEl) priceEl.value = invoiceLines[i].unitPrice.toFixed(2);
      toast('Price auto-filled: ' + p.name + ' @ ' + fmtMoney(p.unitPrice || 0), 'info');
    } else if (t.value.trim().length >= 2 && !invoiceLines[i].name) {
      toast('"' + t.value.trim() + '" stock me nahi hai — free item ban ke judega (stock nahi katega)', 'info');
      invoiceLines[i].name = t.value.trim();
    }
  }
  computeInvoiceTotals();
}

function syncInvoiceLines() {
  const rows = document.querySelectorAll('#invoice-lines .invoice-line-row');
  rows.forEach(row => {
    const i = parseInt(row.dataset.line);
    const l = invoiceLines[i];
    if (!l) return;
    const pin = row.querySelector('.line-product');
    if (pin) {
      const p = findProductByLabel(pin.value);
      if (pin.value.trim() === '') { l.productId = ''; l.name = ''; }
      else { l.productId = p ? p.id : ''; l.name = p ? '' : pin.value.trim(); }
    }
    l.qty = num(row.querySelector('.line-qty').value);
    l.unitPrice = num(row.querySelector('.line-price').value);
    const gstEl = row.querySelector('.line-gst');
    l.gstRate = invoiceMode === 'gst' && gstEl ? num(gstEl.value) : 0;
    const pctEl = row.querySelector('.line-discpct');
    l.discountPct = pctEl ? num(pctEl.value) : (l.discountPct || 0);
    l.discount = Math.round((l.discountPct / 100) * l.qty * l.unitPrice * 100) / 100;
  });
}

function computeInvoiceTotals() {
  const amtEls = document.querySelectorAll('#invoice-lines .line-amt');
  let subtotal = 0, gst = 0, discountTotal = 0;
  invoiceLines.forEach((l, i) => {
    const lt = (num(l.qty) * num(l.unitPrice)) - num(l.discount);
    subtotal += lt; discountTotal += num(l.discount); gst += lt * num(l.gstRate) / 100;
    if (amtEls[i]) amtEls[i].textContent = lt.toFixed(2);
  });
  const total = subtotal + gst;
  document.getElementById('inv-subtotal').value = subtotal.toFixed(2);
  document.getElementById('inv-gst').value = gst.toFixed(2);
  document.getElementById('inv-discount').value = discountTotal.toFixed(2);
  document.getElementById('inv-total').value = total.toFixed(2);
  return { subtotal, gst, discountTotal, total };
}

function handleInvoiceSave(e) {
  e.preventDefault();
  const lines = invoiceLines.map(l => ({ productId: l.productId, name: l.name || '', qty: num(l.qty), unitPrice: num(l.unitPrice), gstRate: invoiceMode === 'gst' ? num(l.gstRate) : 0, discount: num(l.discount), discountPct: num(l.discountPct) })).filter(l => (l.productId || (l.name || '').trim()) && l.qty > 0);
  if (lines.length === 0) { toast('Add at least one item — stock se pick karo ya koi bhi naam type karo', 'error'); return; }
  const { subtotal, gst, discountTotal, total } = computeInvoiceTotals();
  const customer = state.parties.find(p => p.id === partyInputId('inv-customer')) || null;
  const formatId = document.getElementById('inv-format') ? (document.getElementById('inv-format').value || '') : '';
  const invoice = {
    id: editingProductId || 'inv-' + uid(),
    mode: invoiceMode,
    formatId,
    invoiceNo: document.getElementById('inv-no').value.trim() || suggestBillNo(invoiceMode, billFormatById(formatId)),
    customerId: customer ? customer.id : null,
    customerName: customer ? customer.name : 'Walk-in Customer',
    date: new Date(document.getElementById('inv-date').value || new Date().toISOString().slice(0, 10)).toISOString(),
    items: lines.map(l => ({ productId: l.productId || null, name: (state.products.find(p => p.id === l.productId) || {}).name || l.name || 'Item', qty: l.qty, unitPrice: l.unitPrice, gstRate: l.gstRate, discount: l.discount, discountPct: l.discountPct })),
    subtotal, gst, discountTotal, total,
    status: document.getElementById('inv-status').value || 'unpaid',
  };
  const wasEdit = !!editingProductId;
  if (wasEdit) {
    const ix = state.invoices.findIndex(x => x.id === invoice.id);
    if (ix >= 0) state.invoices[ix] = invoice; else state.invoices.unshift(invoice);
  } else {
    state.invoices.unshift(invoice);
  }
  if (!wasEdit && invoice.status !== 'cancelled') {
    const invBatch = 'b-' + uid();
    lines.forEach(l => {
      const p = state.products.find(x => x.id === l.productId);
      if (p && l.qty > 0) {
        p.quantity = Math.max(0, roundQty((p.quantity || 0) - l.qty));
        const prevTx = state.transactions[0] || null;
        const tx = { id: uid(), batchId: invBatch, type: 'deduct', productId: p.id, productName: p.name, quantity: roundQty(l.qty), serialNumbers: [], source: 'invoice', note: `Sale · ${invoice.invoiceNo}`, date: new Date().toISOString() };
        state.transactions.unshift(tx);
        if (window.SF && SF.signTransaction) SF.signTransaction(tx, prevTx);
      }
    });
  }
  saveState(); render(); closeInvoiceModal();
  showSuccess('✅ ' + (invoiceMode === 'gst' ? 'GST Bill' : 'Non-GST Bill') + ' Saved!', `${invoice.invoiceNo} · ${fmtMoney(invoice.total)}${!wasEdit && invoice.status !== 'cancelled' ? ' · stock deducted automatically' : wasEdit ? ' · updated' : ''}`, 'billing');
}

/* ---------------- purchases (purchase entry) ---------------- */
function renderPurchases() {
  let html = `<div class="toolbar">
    <div class="muted" style="font-size:13px">${(state.purchases || []).length} purchases recorded</div>
    <div class="toolbar-right"><button class="btn btn-primary" data-action="goto-purchase">📥 New Purchase</button></div></div>`;
  html += `<div class="card table-wrap"><table class="data">`;
  html += `<thead><tr><th>Purchase</th><th>Date</th><th>Supplier</th><th>Items</th><th>Total Cost</th><th>Note</th></tr></thead><tbody>`;
  if ((state.purchases || []).length === 0) { html += `<tr><td colspan="6"><div class="empty">No purchases recorded yet. Record goods bought from a supplier to add stock automatically.</div></td></tr>`; }
  (state.purchases || []).forEach(pu => {
    html += `<tr>
      <td class="mono">${esc(pu.purchaseNo)}</td>
      <td style="white-space:nowrap">${fmtDate(pu.date)}</td>
      <td>${esc(pu.supplierName)}</td>
      <td>${pu.items ? pu.items.length : 0}</td>
      <td><span class="strong">${fmtMoney(pu.total)}</span></td>
      <td>${esc(pu.note || '—')}</td>
    </tr>`;
  });
  html += `</tbody></table></div>`;
  document.getElementById('page').innerHTML = html;
  setTopbarActions('');
  return html;
}

let purchaseLines = [ { productId: '', qty: 1, unitCost: 0 } ];
function openPurchaseModal() {
  document.getElementById('purchase-modal-title').textContent = '📥 New Purchase Entry';
  document.getElementById('pur-no').value = 'PUR-' + ((state.purchases || []).length + 1);
  document.getElementById('pur-date').value = new Date().toISOString().slice(0, 10);
  document.getElementById('pur-note').value = '';
  const sel = document.getElementById('pur-supplier');
  ensurePartyDatalist('supplier');
  sel.value = '';
  sel.dataset.pid = '';
  purchaseLines = [ { productId: '', qty: 1, unitCost: 0 } ];
  renderPurchaseLines();
  computePurchaseTotals();
  document.getElementById('modal-purchase').removeAttribute('hidden');
}

function closePurchaseModal() { document.getElementById('modal-purchase').setAttribute('hidden', ''); }

function renderPurchaseLines() {
  const host = document.getElementById('purchase-lines');
  host.innerHTML = '';
  purchaseLines.forEach((it, i) => {
    const row = document.createElement('div');
    row.className = 'purchase-line-row';
    row.dataset.line = i;
    row.innerHTML = `
      <div class="il-cell il-product"><label>Product</label>${productInputHtml('p-line-product', it)}</div>
      <div class="il-cell"><label>Qty</label><input class="p-line-qty" type="number" min="0.01" step="any" value="${it.qty || 1}" inputmode="decimal" placeholder="1"></div>
      <div class="il-cell"><label>Cost ${esc(getCurrency())}</label><input class="p-line-cost" type="number" min="0" step="0.01" value="${it.unitCost || 0}" inputmode="decimal" placeholder="0.00"></div>
      <div class="il-cell"><label>Amount</label><div class="line-amt">0.00</div></div>
      <div class="il-cell il-del"><label>&nbsp;</label><button type="button" class="btn btn-sm btn-danger" data-action="purchase-line-remove" title="Remove this item">✕</button></div>`;
    host.appendChild(row);
  });
  syncPurchaseLines();
  host.oninput = onPurchaseLineInput;
  host.onchange = onPurchaseLineInput;
  ensureProductDatalist();
}

function onPurchaseLineInput(e) {
  const t = e.target;
  const row = t.closest && t.closest('.purchase-line-row');
  if (!row) return;
  syncPurchaseLines();
  if (t.classList && t.classList.contains('product-search')) {
    const i = parseInt(row.dataset.line);
    const p = findProductByLabel(t.value);
    purchaseLines[i].productId = p ? p.id : '';
    if (p) {
      t.dataset.pid = p.id;
      purchaseLines[i].unitCost = num(p.costPrice) || p.unitPrice || 0;
      const costEl = row.querySelector('.p-line-cost');
      if (costEl) costEl.value = purchaseLines[i].unitCost.toFixed(2);
      toast('Cost auto-filled from last purchase', 'info');
    }
  }
  computePurchaseTotals();
}

function syncPurchaseLines() {
  const rows = document.querySelectorAll('#purchase-lines .purchase-line-row');
  rows.forEach(row => {
    const i = parseInt(row.dataset.line);
    const l = purchaseLines[i];
    if (!l) return;
    const pin = row.querySelector('.p-line-product');
    if (pin) { const p = findProductByLabel(pin.value); if (pin.value.trim() === '') l.productId = ''; else l.productId = p ? p.id : (l.productId || ''); }
    l.qty = num(row.querySelector('.p-line-qty').value);
    l.unitCost = num(row.querySelector('.p-line-cost').value);
  });
}

function computePurchaseTotals() {
  let total = 0;
  const amtEls = document.querySelectorAll('#purchase-lines .line-amt');
  purchaseLines.forEach((l, i) => {
    const lt = num(l.qty) * num(l.unitCost);
    total += lt;
    if (amtEls[i]) amtEls[i].textContent = lt.toFixed(2);
  });
  const t = document.getElementById('pur-total');
  if (t) t.value = total.toFixed(2);
  return { total };
}

function handlePurchaseSave(e) {
  e.preventDefault();
  const supplier = state.parties.find(p => p.id === partyInputId('pur-supplier')) || null;
  if (!supplier) { toast('Select a supplier for this purchase', 'error'); return; }
  const lines = purchaseLines.map(l => ({ productId: l.productId, qty: num(l.qty), unitCost: num(l.unitCost) })).filter(l => l.productId && l.qty > 0);
  if (lines.length === 0) { toast('Add at least one line item to the purchase', 'error'); return; }
  const total = lines.reduce((s, l) => s + l.qty * l.unitCost, 0);
  const purchase = {
    id: 'pur-' + uid(),
    purchaseNo: document.getElementById('pur-no').value.trim() || ('PUR-' + ((state.purchases || []).length + 1)),
    supplierId: supplier.id,
    supplierName: supplier.name,
    date: new Date(document.getElementById('pur-date').value || new Date().toISOString().slice(0, 10)).toISOString(),
    items: lines.map(l => ({ productId: l.productId, name: (state.products.find(p => p.id === l.productId) || {}).name || 'Item', qty: l.qty, unitCost: l.unitCost })),
    total,
    note: document.getElementById('pur-note').value.trim(),
  };
  state.purchases.unshift(purchase);
  const purBatch = 'b-' + uid();
  lines.forEach(l => {
    const p = state.products.find(x => x.id === l.productId);
    if (p) {
      const oldQty = Math.max(0, p.quantity || 0);
      const oldCost = num(p.costPrice) || num(p.unitPrice) || l.unitCost;
      p.costPrice = (oldQty + l.qty) > 0 ? ((oldQty * oldCost + l.qty * l.unitCost) / (oldQty + l.qty)) : l.unitCost;
      p.quantity = roundQty((p.quantity || 0) + l.qty);
      const prevTx = state.transactions[0] || null;
      const tx = { id: uid(), batchId: purBatch, type: 'add', productId: p.id, productName: p.name, quantity: roundQty(l.qty), serialNumbers: [], source: 'purchase', note: `Purchase · ${purchase.purchaseNo}`, date: new Date().toISOString() };
      state.transactions.unshift(tx);
      if (window.SF && SF.signTransaction) SF.signTransaction(tx, prevTx);
    }
  });
  saveState(); render(); closePurchaseModal();
  showSuccess('✅ Purchase Saved!', `${purchase.purchaseNo} · ${fmtMoney(total)} · stock added for ${lines.length} item(s)`, 'transactions');
}

/* ---------------- sales returns ---------------- */
let returnLines = [ { productId: '', qty: 1, condition: 'resellable', refund: 0 } ];
let returnCtx = { customerId: '', invoiceId: '' };

function openReturnModal() {
  returnCtx = { customerId: '', invoiceId: '' };
  document.getElementById('return-modal-title').textContent = '↩️ New Sales Return';
  document.getElementById('ret-no').value = 'RET-' + ((state.returns || []).length + 1);
  document.getElementById('ret-date').value = new Date().toISOString().slice(0, 10);
  document.getElementById('ret-note').value = '';
  const custSel = document.getElementById('ret-customer');
  custSel.innerHTML = '<option value="">Walk-in / one-time buyer</option>' + state.parties.filter(p => p.type === 'customer').map(p => `<option value="${p.id}">${esc(p.name)}</option>`).join('');
  const invSel = document.getElementById('ret-invoice');
  invSel.innerHTML = '<option value="">— No bill link —</option>' + state.invoices.filter(i => i.status !== 'cancelled').slice(0, 60).map(i => `<option value="${i.id}">${esc(i.invoiceNo)} · ${esc(i.customerName || '')} · ${fmtMoney(i.total)}</option>`).join('');
  returnLines = [ { productId: '', qty: 1, condition: 'resellable', refund: 0 } ];
  renderReturnLines();
  computeReturnTotals();
  const rm = document.getElementById('modal-return');
  rm.style.zIndex = 70;
  rm.removeAttribute('hidden');
}

function closeReturnModal() { document.getElementById('modal-return').setAttribute('hidden', ''); }

function renderReturnLines() {
  const host = document.getElementById('return-lines');
  host.innerHTML = '';
  returnLines.forEach((it, i) => {
    const row = document.createElement('div');
    row.className = 'return-line-row';
    row.dataset.line = i;
    row.innerHTML = `
      <div class="il-cell il-product"><label>Product</label>${productInputHtml('r-line-product', it)}</div>
      <div class="il-cell"><label>Qty back</label><input class="r-line-qty" type="number" min="0.01" step="any" value="${it.qty || 1}" inputmode="decimal" placeholder="1"><p class="hint" style="font-size:10px">Units customer returned</p></div>
      <div class="il-cell"><label>Condition</label><select class="r-line-cond"><option value="resellable" ${it.condition === 'resellable' ? 'selected' : ''}>✅ Resellable — stock back</option><option value="damaged" ${it.condition === 'damaged' ? 'selected' : ''}>❌ Damaged — record only</option></select></div>
      <div class="il-cell"><label>Refund / unit ${esc(getCurrency())}</label><input class="r-line-refund" type="number" min="0" step="0.01" value="${it.refund || 0}" inputmode="decimal" placeholder="0"><p class="hint" style="font-size:10px">Per-unit refund amount</p></div>
      <div class="il-cell il-del"><label>&nbsp;</label><button type="button" class="btn btn-sm btn-danger" data-action="ret-line-remove" title="Remove this item">✕</button></div>`;
    host.appendChild(row);
  });
  syncReturnLines();
  if (!host.dataset.wired) {
    host.addEventListener('input', onReturnLineInput);
    host.addEventListener('change', onReturnLineInput);
    host.dataset.wired = '1';
  }
  ensureProductDatalist();
}

function onReturnLineInput(e) {
  const t = e.target;
  const row = t.closest && t.closest('.return-line-row');
  if (!row) return;
  syncReturnLines();
  if (t.classList.contains('product-search')) {
    const i = parseInt(row.dataset.line);
    const prod = findProductByLabel(t.value);
    returnLines[i].productId = prod ? prod.id : '';
    if (prod) {
      t.dataset.pid = prod.id;
      const refundEl = row.querySelector('.r-line-refund');
      if (!num(returnLines[i].refund)) {
        returnLines[i].refund = num(prod.unitPrice);
        if (refundEl) refundEl.value = num(prod.unitPrice).toFixed(2);
      }
    }
  }
  computeReturnTotals();
}

function syncReturnLines() {
  document.querySelectorAll('#return-lines .return-line-row').forEach(row => {
    const i = parseInt(row.dataset.line);
    const l = returnLines[i];
    if (!l) return;
    const pin = row.querySelector('.r-line-product');
    if (pin) { const p = findProductByLabel(pin.value); if (pin.value.trim() === '') l.productId = ''; else l.productId = p ? p.id : (l.productId || ''); }
    l.qty = num(row.querySelector('.r-line-qty').value);
    l.condition = row.querySelector('.r-line-cond').value;
    l.refund = num(row.querySelector('.r-line-refund').value);
  });
}

function computeReturnTotals() {
  const total = returnLines.reduce((s, l) => s + l.qty * num(l.refund), 0);
  document.getElementById('ret-total').value = total.toFixed(2);
  return { total };
}

function onReturnCustomerChange() {
  returnCtx.customerId = document.getElementById('ret-customer').value || '';
  returnCtx.invoiceId = '';
  const invSel = document.getElementById('ret-invoice');
  const cInvoices = state.invoices.filter(i => i.status !== 'cancelled' && (!returnCtx.customerId || i.customerId === returnCtx.customerId)).slice(0, 60);
  invSel.innerHTML = '<option value="">— No bill link —</option>' + cInvoices.map(i => `<option value="${i.id}">${esc(i.invoiceNo)} · ${esc(i.customerName || '')} · ${fmtMoney(i.total)}</option>`).join('');
}

function onReturnInvoiceChange() {
  const invId = document.getElementById('ret-invoice').value;
  returnCtx.invoiceId = invId;
  if (!invId) return;
  const inv = state.invoices.find(i => i.id === invId);
  if (!inv) return;
  if (inv.customerId) {
    returnCtx.customerId = inv.customerId;
    const custSel = document.getElementById('ret-customer');
    if (custSel.querySelector(`option[value="${inv.customerId}"]`)) custSel.value = inv.customerId;
  }
  returnLines = (inv.items || []).map(it => {
    const perUnit = it.qty > 0 ? ((num(it.qty) * num(it.unitPrice)) * (1 + num(it.gstRate) / 100) - num(it.discount)) / num(it.qty) : num(it.unitPrice);
    return { productId: it.productId, qty: 1, condition: 'resellable', refund: Math.round(perUnit * 100) / 100 };
  });
  if (returnLines.length === 0) returnLines = [ { productId: '', qty: 1, condition: 'resellable', refund: 0 } ];
  renderReturnLines();
  computeReturnTotals();
  toast('Items from ' + inv.invoiceNo + ' loaded — change qty / refund as needed');
}

function handleReturnSave(e) {
  e.preventDefault();
  syncReturnLines();
  const lines = returnLines.map(l => ({ productId: l.productId, qty: num(l.qty), condition: l.condition || 'resellable', refund: num(l.refund) })).filter(l => l.productId && l.qty > 0);
  if (lines.length === 0) { toast('Add at least one returned item (pick a product)', 'error'); return; }
  let productLines = [];
  lines.forEach(l => {
    const p = state.products.find(x => x.id === l.productId);
    productLines.push({ productId: l.productId, name: p ? p.name : 'Item', qty: l.qty, condition: l.condition, refund: l.refund });
  });
  const totalRefund = Math.round(productLines.reduce((s, l) => s + roundQty(l.qty) * num(l.refund), 0) * 100) / 100;
  const customer = state.parties.find(p => p.id === returnCtx.customerId) || null;
  const invoice = state.invoices.find(i => i.id === returnCtx.invoiceId) || null;
  const ret = {
    id: 'ret-' + uid(),
    returnNo: document.getElementById('ret-no').value.trim() || ('RET-' + ((state.returns || []).length + 1)),
    date: new Date(document.getElementById('ret-date').value || new Date().toISOString().slice(0, 10)).toISOString(),
    customerId: customer ? customer.id : null,
    customerName: customer ? customer.name : 'Walk-in Customer',
    invoiceId: invoice ? invoice.id : null,
    invoiceNo: invoice ? invoice.invoiceNo : null,
    items: productLines,
    totalRefund,
    note: document.getElementById('ret-note').value.trim(),
  };
  state.returns.unshift(ret);
  let backCount = 0;
  const retBatch = 'b-' + uid();
  productLines.forEach(l => {
    const prevTx = state.transactions[0] || null;
    if (l.condition === 'resellable') {
      const p = state.products.find(x => x.id === l.productId);
      if (p) { p.quantity = roundQty((p.quantity || 0) + l.qty); backCount = roundQty(backCount + l.qty); }
      const txId = uid();
      const tx = { id: txId, batchId: retBatch, type: 'return', productId: l.productId, productName: l.name, quantity: roundQty(l.qty), serialNumbers: [], source: 'sales return', note: `${ret.returnNo} · back in stock`, date: new Date().toISOString() };
      state.transactions.unshift(tx);
      if (window.SF && SF.signTransaction) SF.signTransaction(tx, prevTx);
      markJustAdded(txId);
    } else {
      const txId = uid();
      const tx = { id: txId, batchId: retBatch, type: 'return', productId: l.productId, productName: l.name, quantity: roundQty(l.qty), serialNumbers: [], source: 'sales return', note: `${ret.returnNo} · damaged (record only)`, date: new Date().toISOString() };
      state.transactions.unshift(tx);
      if (window.SF && SF.signTransaction) SF.signTransaction(tx, prevTx);
      markJustAdded(txId);
    }
  });
  saveState(); render(); closeReturnModal();
  showSuccess('✅ Return Recorded!', `${ret.returnNo} · refund ${fmtMoney(totalRefund)}${backCount ? ' · ' + backCount + ' unit(s) back in stock' : ' · damaged items recorded only'}`, 'returns');
}

function renderReturns() {
  const list = state.returns || [];
  const totalRefunds = list.reduce((s, r) => s + (r.totalRefund || 0), 0);
  let html = `<div class="toolbar">
    <div class="muted" style="font-size:13px">${list.length} returns · ${fmtMoney(totalRefunds)} refunded total</div>
    <div class="toolbar-right"><button class="btn btn-primary" data-action="goto-return">↩️ New Return</button></div></div>`;
  html += `<div class="cards-list">`;
  if (list.length === 0) {
    html += `<div class="card"><div class="empty">No returns yet.<br><button class="btn btn-primary" style="margin-top:12px" data-action="goto-return">↩️ Record your first return</button><p class="hint" style="margin-top:10px">When a customer brings an item back: pick the bill (optional), item, condition and refund — resellable items go back into stock automatically.</p></div></div>`;
  }
  list.slice(0, 50).forEach(r => {
    html += `<div class="card">
      <div class="party-head">
        <div>
          <div class="strong">↩️ ${esc(r.returnNo)}${r.invoiceNo ? ' <span class="muted" style="font-size:12px">· bill ' + esc(r.invoiceNo) + '</span>' : ''}</div>
          <div class="muted" style="font-size:12px">${esc(r.customerName || '')} · ${fmtDate(r.date)}</div>
        </div>
        <div style="text-align:right"><span class="badge badge-return">refund ${fmtMoney(r.totalRefund)}</span></div>
      </div>
      <div style="margin-top:8px;font-size:13px">
        ${(r.items || []).map(l => `<div class="list-row"><div class="grow">${esc(l.name)} × ${l.qty} <span class="muted" style="font-size:11px">${l.condition === 'resellable' ? '✅ back in stock' : '❌ damaged'}</span></div><div class="muted" style="font-size:12px">${fmtMoney(l.refund)}</div></div>`).join('')}
      </div>
      ${r.note ? `<div class="muted" style="font-size:12px;margin-top:6px">📝 ${esc(r.note)}</div>` : ''}
    </div>`;
  });
  html += `</div>`;
  document.getElementById('page').innerHTML = html;
  setTopbarActions('');
  return html;
}

/* ---------------- profit estimate ---------------- */
function profitStats(monthStr) {
  const per = {};
  const ensure = (id, name) => {
    if (!per[id]) per[id] = { id, name: name || 'Unknown item', cost: 0, sell: 0, soldQty: 0, revenue: 0, cogs: 0, refunds: 0, returnedQty: 0 };
    const p = state.products.find(x => x.id === id);
    if (!name && p) per[id].name = p.name;
    if (p) { per[id].cost = num(p.costPrice) || 0; per[id].sell = num(p.unitPrice) || 0; }
    if (per[id].cost === 0) { const known = []; state.purchases.forEach(pu => (pu.items || []).forEach(it => { if (it.productId === id && it.unitCost > 0) known.push(it.unitCost); })); if (known.length) { per[id].cost = known[known.length - 1]; per[id].costFromPurchase = true; } }
    return per[id];
  };
  const validInvoices = state.invoices.filter(i => i.status !== 'cancelled' && (!monthStr || (i.date || '').slice(0, 7) === monthStr));
  validInvoices.forEach(inv => {
    (inv.items || []).forEach(l => {
      const s = ensure(l.productId, l.name);
      const qty = num(l.qty);
      const price = num(l.unitPrice) || s.sell;
      const net = (qty * price) - num(l.discount);
      s.soldQty += qty;
      s.revenue += net;
      if (s.cost > 0) s.cogs += qty * s.cost;
    });
  });
  const validReturns = (state.returns || []).filter(r => !monthStr || (r.date || '').slice(0, 7) === monthStr);
  validReturns.forEach(r => {
    (r.items || []).forEach(l => {
      const s = ensure(l.productId);
      s.refunds += num(l.refund);
      s.returnedQty += num(l.qty);
    });
  });
  let revenue = 0, cogs = 0, refunds = 0, profit = 0;
  const rows = Object.values(per).map(s => {
    s.profit = (s.cogs > 0) ? (s.revenue - s.cogs - s.refunds) : 0;
    s.margin = s.revenue > 0 ? (s.profit / s.revenue) * 100 : 0;
    s.noCost = s.cogs === 0 && s.soldQty > 0;
    revenue += s.revenue; cogs += s.cogs; refunds += s.refunds; profit += s.profit;
    return s;
  }).filter(s => s.soldQty > 0 || s.returnedQty > 0);
  rows.sort((a, b) => b.profit - a.profit);
  return { rows, revenue, cogs, refunds, profit, margin: revenue > 0 ? (profit / revenue) * 100 : 0 };
}

function monthlyProfitEstimate(monthStr) { return profitStats(monthStr).profit; }

let profitMonth = '';
function profitMonthOptions() {
  const months = new Set();
  state.invoices.forEach(i => months.add((i.date || '').slice(0, 7)));
  (state.returns || []).forEach(r => months.add((r.date || '').slice(0, 7)));
  return Array.from(months).filter(Boolean).sort().reverse();
}

function renderProfit() {
  const st = profitStats(profitMonth || '');
  const months = profitMonthOptions();
  let html = `<div class="toolbar">
    <div class="muted" style="font-size:13px">Estimate from your bills & purchases (before GST)</div>
    <div class="toolbar-right">
      <select id="profit-month" class="search-input" style="width:auto;padding:8px 10px" onchange="profitMonth=this.value; render()">
        <option value="">📅 All time</option>
        ${months.map(m => `<option value="${m}" ${profitMonth === m ? 'selected' : ''}>📅 ${new Date(m + '-01').toLocaleDateString(undefined, { month: 'short', year: 'numeric' })}</option>`).join('')}
      </select>
    </div></div>`;
  html += `<div class="stat-mini">
    <div class="card stat-card"><span class="stat-label">Sales (excl. GST)</span><span class="stat-value">${fmtMoney(st.revenue)}</span></div>
    <div class="card stat-card"><span class="stat-label">Item Cost (COGS)</span><span class="stat-value">${fmtMoney(st.cogs)}</span></div>
    <div class="card stat-card"><span class="stat-label">Est. Profit</span><span class="stat-value ${st.profit < 0 ? 'neg' : ''}">${fmtMoney(st.profit)}</span><span class="muted" style="font-size:12px">after ${fmtMoney(st.refunds)} refunds</span></div>
    <div class="card stat-card ${st.profit < 0 ? 'warn' : ''}"><span class="stat-label">Profit Margin</span><span class="stat-value">${st.margin.toFixed(1)}%</span></div>
  </div>`;
  html += `<div class="card table-wrap"><table class="data">
    <thead><tr><th>Item</th><th>Cost ₹</th><th>Sell ₹</th><th>Earn ₹/unit</th><th>Sold</th><th>Returned</th><th>Est. Profit</th><th></th></tr></thead><tbody>`;
  if (st.rows.length === 0) html += `<tr><td colspan="8"><div class="empty">No sales yet — make a bill and profit shows here automatically.</div></td></tr>`;
  st.rows.forEach(s => {
    const earn = s.cost > 0 ? (s.sell - s.cost) : null;
    html += `<tr>
      <td><div class="strong">${esc(s.name)}</div></td>
      <td>${s.cost > 0 ? fmtMoney(s.cost) : '<span class="muted">not set</span>'}</td>
      <td>${fmtMoney(s.sell)}</td>
      <td>${earn !== null ? `<span class="${earn >= 0 ? 'profit-pos' : 'profit-neg'}">${fmtMoney(earn)} · ${s.sell > 0 ? ((earn / s.sell) * 100).toFixed(0) : '0'}%</span>` : '<span class="muted">—</span>'}</td>
      <td><span class="strong">${s.soldQty}</span></td>
      <td>${s.returnedQty || '—'}</td>
      <td>${s.noCost ? '<span class="muted">set cost →</span>' : `<span class="strong ${s.profit >= 0 ? 'profit-pos' : 'profit-neg'}">${fmtMoney(s.profit)}</span>`}</td>
      <td><button class="btn btn-sm" data-action="product-edit" data-id="${s.id}">💰 ${s.cost > 0 ? 'Edit cost' : 'Set cost'}</button></td>
    </tr>`;
  });
  html += `</tbody></table></div>`;
  html += `<p class="hint" style="margin-top:10px">Est. profit = money from bills (before GST) − item cost − money refunded on returns. Purchases set the cost automatically (weighted average). You can always correct it with ✏️ Edit in Stock.</p>`;
  document.getElementById('page').innerHTML = html;
  setTopbarActions('');
  return html;
}

/* ---------------- universal barcode & QR scanner (Camera + 4-Stage Photo Decoder + GS1/JSON/URL/KV) ---------------- */
let scanCtx = 'invoice';
let scanStream = null;
let scanLoopId = null;
let lastScanAt = 0;

const SCAN_TITLES = {
  invoice: 'Scan Barcode / QR — Add to Bill',
  purchase: 'Scan Barcode / QR — Add to Purchase',
  add: 'Scan Barcode / QR — Add Stock',
  deduct: 'Scan Barcode / QR — Deduct Stock',
  barcode: 'Scan Barcode / QR — Assign to Product',
  return: 'Scan Barcode / QR — Sales Return',
  stock: 'Scan Barcode / QR — Find in Inventory',
};

function openScanModal(context) {
  scanCtx = context || 'invoice';
  document.getElementById('scan-modal-title').textContent = SCAN_TITLES[scanCtx] || SCAN_TITLES.invoice;
  document.getElementById('scan-manual').value = '';
  document.getElementById('scan-status').textContent = 'Starting camera… (or upload a QR / barcode photo below)';
  const sm = document.getElementById('modal-scan');
  sm.style.zIndex = 90;
  sm.removeAttribute('hidden');
  startScanCamera();
}

function scanStatus(msg) { const el = document.getElementById('scan-status'); if (el) el.textContent = msg; }

function createSmartBarcodeDetector() {
  if (!window.BarcodeDetector) return null;
  try {
    return new window.BarcodeDetector({
      formats: ['qr_code', 'ean_13', 'ean_8', 'code_128', 'code_39', 'upc_a', 'upc_e', 'itf', 'codabar', 'data_matrix'],
    });
  } catch (e) {
    try { return new window.BarcodeDetector(); } catch (e2) { return null; }
  }
}

function startScanCamera() {
  stopScanCamera();
  const video = document.getElementById('scan-video');
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { scanStatus('Camera not available — upload a QR/barcode photo or type the code below'); return; }
  navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 } } }).then(stream => {
    scanStream = stream;
    video.srcObject = stream;
    video.setAttribute('playsinline', 'true');
    return video.play().then(() => {
      const detector = createSmartBarcodeDetector();
      if (detector) {
        scanStatus('Scanning camera (QR + EAN-13 + Code-128 + Code-39)…');
        scanLoopId = setInterval(() => {
          if (!scanStream || Date.now() - lastScanAt < 1200) return;
          detector.detect(video).then(codes => {
            if (codes && codes.length && codes[0].rawValue) {
              lastScanAt = Date.now();
              onScanCode(codes[0].rawValue);
            }
          }).catch(() => {});
        }, 300);
      } else {
        loadScriptOnce('https://cdn.jsdelivr.net/npm/jsqr@1.4.0/dist/jsQR.min.js', 'jsQR', 'https://unpkg.com/jsqr@1.4.0/dist/jsQR.min.js')
          .then(() => {
            const c = document.createElement('canvas');
            const ctx = c.getContext('2d', { willReadFrequently: true });
            scanStatus('Scanning QR via camera…');
            scanLoopId = setInterval(() => {
              if (!scanStream || !video.videoWidth || Date.now() - lastScanAt < 1200) return;
              c.width = video.videoWidth; c.height = video.videoHeight;
              ctx.drawImage(video, 0, 0, c.width, c.height);
              const imgData = ctx.getImageData(0, 0, c.width, c.height);
              const qr = window.jsQR(imgData.data, c.width, c.height, { inversionAttempts: 'attemptBoth' });
              if (qr && qr.data) {
                lastScanAt = Date.now();
                onScanCode(qr.data);
              }
            }, 350);
          })
          .catch(() => scanStatus('Upload a QR/barcode photo or enter the SKU manually below'));
      }
    });
  }).catch(() => { scanStatus('Camera unavailable — upload a QR/barcode photo or enter code below'); });
}

function stopScanCamera() {
  if (scanLoopId) { clearInterval(scanLoopId); scanLoopId = null; }
  if (scanStream) { scanStream.getTracks().forEach(t => t.stop()); scanStream = null; }
  const video = document.getElementById('scan-video');
  if (video) video.srcObject = null;
}

function closeScanModal() { stopScanCamera(); document.getElementById('modal-scan').setAttribute('hidden', ''); }

/* Extract SKU / Barcode / Serial / Qty / Name from ANY QR or barcode payload:
   - Plain SKU / EAN-13 / UPC-A / Code-128 ("0601388100", "3253560727948")
   - JSON QR ({"sku":"6205-2RS1","qty":3} or {"name":"Bosch GWS 600","qty":2})
   - URL QR ("https://.../item/AST-SC-500?qty=2")
   - GS1-128 / GS1 QR Application Identifiers ("(01)08904012015090(30)10" or "010890401201509010BATCH")
   - Multi-line or labeled KV QR ("Product: Bosch Grinder\nSKU: 0601388100\nQty: 4") */
function extractScanCode(raw) {
  const s = String(raw || '').trim();
  if (!s) return { code: '', qty: 0, name: '' };
  if (s.startsWith('{') && s.endsWith('}')) {
    try {
      const obj = JSON.parse(s);
      const code = String(obj.sku || obj.barcode || obj.gtin || obj.ean || obj.code || obj.partNumber || obj.part || obj.serial || obj.id || '').trim();
      const name = String(obj.name || obj.product || obj.item || '').trim();
      const qty = num(obj.qty || obj.quantity || 0);
      if (code || name) return { code: code || name, qty, name };
    } catch (e) {}
  }
  if (/^https?:\/\//i.test(s)) {
    try {
      const u = new URL(s);
      const qty = num(u.searchParams.get('qty') || u.searchParams.get('quantity') || 0);
      const qp = u.searchParams.get('sku') || u.searchParams.get('code') || u.searchParams.get('barcode') || u.searchParams.get('gtin') || u.searchParams.get('part') || u.searchParams.get('serial');
      if (qp) return { code: qp.trim(), qty, name: '' };
      const segs = u.pathname.split('/').filter(Boolean);
      if (segs.length) return { code: decodeURIComponent(segs[segs.length - 1]).trim(), qty, name: '' };
    } catch (e) {}
  }
  // GS1-128 / GS1 Digital Link parenthesized AI format: (01)<14-digit GTIN>[(30)<qty>][(21)<serial>]
  const gs1Paren = s.match(/\(01\)\s*(\d{12,14})/);
  if (gs1Paren) {
    const qtyM = s.match(/\((?:30|37)\)\s*(\d{1,6})/);
    const gtin = gs1Paren[1].replace(/^0+(?=\d{12,13}$)/, '');
    return { code: gtin, qty: qtyM ? num(qtyM[1]) : 0, name: '' };
  }
  // Unparenthesized GS1 starting with 01 + 14-digit GTIN (e.g. 010890401201509010LOT123)
  const gs1Raw = s.match(/^01(\d{14})(?:10|17|21|30|37)?/);
  if (gs1Raw && s.length >= 16) {
    const gtin = gs1Raw[1].replace(/^0+(?=\d{12,13}$)/, '');
    return { code: gtin, qty: 0, name: '' };
  }
  // Labeled / multi-line KV QR ("SKU: 0601388100\nQty: 4")
  const kv = s.match(/(?:sku|code|barcode|gtin|ean|part(?:\s*no\.?)?|p\/n|serial|sn)\s*[:=#\-]\s*([A-Za-z0-9\-_./]+)/i);
  const kvQty = s.match(/(?:qty|quantity|count)\s*[:=#\-]\s*(\d+(?:\.\d+)?)/i);
  const kvName = s.match(/(?:product|item|name)\s*[:=\-]\s*([^\r\n;]+)/i);
  if (kv) return { code: kv[1].trim(), qty: kvQty ? num(kvQty[1]) : 0, name: kvName ? kvName[1].trim() : '' };
  if (kvName) return { code: kvName[1].trim(), qty: kvQty ? num(kvQty[1]) : 0, name: kvName[1].trim() };
  return { code: s, qty: kvQty ? num(kvQty[1]) : 0, name: '' };
}

function findScanProduct(raw) {
  const { code, name } = extractScanCode(raw);
  const c = String(code || '').trim().toLowerCase();
  if (!c && !name) return null;
  const flat = s => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '');
  const stripZero = s => s.replace(/^0+/, '');
  const cf = flat(c);
  const cfNoZero = stripZero(cf);

  const exact =
    state.products.find(p => p.barcode && String(p.barcode).toLowerCase() === c) ||
    state.products.find(p => p.sku && String(p.sku).toLowerCase() === c) ||
    state.products.find(p => p.partNumber && String(p.partNumber).toLowerCase() === c);
  if (exact) return exact;

  // Individual unit serial number lookup
  const sn = (state.serials || []).find(s => String(s.serialNumber || '').toLowerCase() === c || (cf.length >= 4 && flat(s.serialNumber) === cf));
  if (sn) {
    const bySn = state.products.find(p => p.id === sn.productId);
    if (bySn) return bySn;
  }

  // Normalized hyphen/space-insensitive + UPC-A (12-digit) <-> EAN-13/GTIN-14 leading-zero equivalence
  if (cf.length >= 4) {
    const byNorm = state.products.find(p => {
      const keys = [p.barcode, p.sku, p.partNumber].filter(Boolean).map(flat);
      return keys.some(k => k === cf || (cfNoZero.length >= 8 && stripZero(k) === cfNoZero));
    });
    if (byNorm) return byNorm;
  }

  // Fallback: match by product name embedded in QR payload via BillEngine fuzzy matcher
  if ((name || c.length >= 5) && window.BillEngine && BillEngine.matchCatalogProduct) {
    const fm = BillEngine.matchCatalogProduct({ name: name || code, sku: code }, state.products);
    if (fm && fm.productId && fm.score >= 0.72) {
      return state.products.find(p => p.id === fm.productId) || null;
    }
  }
  return null;
}

/* 4-Stage Multi-Engine QR & Barcode Photo Decoder (works on EVERY desktop & mobile browser!) */
async function scanImageSelected(input) {
  const file = input && input.files && input.files[0];
  if (!file) return;
  input.value = '';
  if (window.SF && SF.validateUpload) {
    const v = SF.validateUpload(file, 'bill');
    if (!v.ok) { scanStatus(v.error); return; }
  }
  scanStatus('Decoding QR / barcode photo (multi-pass)…');
  try {
    const imgUrl = URL.createObjectURL(file);
    const img = await new Promise((res, rej) => {
      const i = new Image();
      i.onload = () => res(i);
      i.onerror = () => rej(new Error('Could not read image'));
      i.src = imgUrl;
    });
    URL.revokeObjectURL(imgUrl);

    // Stage 1: Native BarcodeDetector on raw image
    const det = createSmartBarcodeDetector();
    if (det) {
      try {
        const hits = await det.detect(img);
        if (hits && hits.length && hits[0].rawValue) { onScanCode(hits[0].rawValue); return; }
      } catch (e) {}
    }

    // Build shadow-removed high-contrast canvas for difficult lighting / faded labels
    let enhancedCanvas = null;
    if (window.BillEngine && BillEngine.enhanceBillImage) {
      try { enhancedCanvas = await BillEngine.enhanceBillImage(img, 'binarize'); } catch (e) {}
    }

    // Stage 2: Native BarcodeDetector on shadow-removed high-contrast canvas
    if (det && enhancedCanvas) {
      try {
        const hits2 = await det.detect(enhancedCanvas);
        if (hits2 && hits2.length && hits2[0].rawValue) { onScanCode(hits2[0].rawValue); return; }
      } catch (e) {}
    }

    // Stage 3: Pure-JS jsQR across raw, downscaled (1200px), and binarized canvases (both normal & inverted QRs!)
    try {
      await loadScriptOnce('https://cdn.jsdelivr.net/npm/jsqr@1.4.0/dist/jsQR.min.js', 'jsQR', 'https://unpkg.com/jsqr@1.4.0/dist/jsQR.min.js');
      const tryJsQr = (source, maxW) => {
        const sw = source.naturalWidth || source.width || 1;
        const sh = source.naturalHeight || source.height || 1;
        const sc = maxW && sw > maxW ? (maxW / sw) : 1;
        const c = document.createElement('canvas');
        c.width = Math.max(1, Math.round(sw * sc));
        c.height = Math.max(1, Math.round(sh * sc));
        const ctx = c.getContext('2d', { willReadFrequently: true });
        ctx.drawImage(source, 0, 0, c.width, c.height);
        const idata = ctx.getImageData(0, 0, c.width, c.height);
        return window.jsQR(idata.data, c.width, c.height, { inversionAttempts: 'attemptBoth' });
      };
      const qr = tryJsQr(img, 1400) || (enhancedCanvas ? tryJsQr(enhancedCanvas, 1400) : null) || tryJsQr(img, 0);
      if (qr && qr.data) { onScanCode(qr.data); return; }
    } catch (e) {}

    // Stage 4: Pure-JS ZXing multi-format 1D/2D fallback (Code-128, Code-39, EAN-13, UPC-A on Firefox/Safari!)
    try {
      await loadScriptOnce('https://cdn.jsdelivr.net/npm/@zxing/library@0.21.3/umd/index.min.js', 'ZXing', 'https://unpkg.com/@zxing/library@0.21.3/umd/index.min.js');
      if (window.ZXing && window.ZXing.BrowserMultiFormatReader) {
        const reader = new window.ZXing.BrowserMultiFormatReader();
        const tryUrl = enhancedCanvas ? enhancedCanvas.toDataURL('image/png') : '';
        const res = await reader.decodeFromImageUrl(tryUrl || URL.createObjectURL(file)).catch(() => null);
        if (res && res.getText && res.getText()) { onScanCode(res.getText()); return; }
      }
    } catch (e) {}

    scanStatus('No QR/barcode found in that photo — try a closer image or type the SKU below');
  } catch (err) {
    scanStatus('Could not decode image: ' + (err.message || 'unknown error'));
  }
}

function onScanCode(raw) {
  const { code, qty } = extractScanCode(raw);
  if (!code) { scanStatus('Scanned empty code'); return; }
  // When assigning a NEW barcode/QR to a product inside Product Modal, accept any code immediately!
  if (scanCtx === 'barcode') {
    stopScanCamera();
    applyScanResult(null, code, qty);
    return;
  }
  const product = findScanProduct(raw);
  if (!product) { scanStatus('No product matches "' + code.slice(0, 30) + '" — check SKU or add product first'); return; }
  stopScanCamera();
  scanStatus('Found ' + product.name);
  applyScanResult(product, code, qty);
}

function scanTryManual() {
  const raw = document.getElementById('scan-manual').value.trim();
  if (!raw) { toast('Type or paste the barcode, QR text, or SKU first', 'error'); return; }
  const { code, qty } = extractScanCode(raw);
  if (scanCtx === 'barcode') {
    applyScanResult(null, code || raw, qty);
    return;
  }
  const product = findScanProduct(raw);
  if (!product) { toast('No product matches "' + (code || raw) + '". Check Inventory for the right SKU.', 'error'); return; }
  applyScanResult(product, code || raw, qty);
}

function applyScanResult(product, code, scannedQty) {
  closeScanModal();
  const addQty = scannedQty > 0 ? scannedQty : 1;
  switch (scanCtx) {
    case 'invoice': {
      if (invoiceLines.length === 1 && !invoiceLines[0].productId && !(invoiceLines[0].name || '').trim()) invoiceLines.length = 0;
      const existing = invoiceLines.find(l => l.productId === product.id);
      if (existing) { existing.qty = num(existing.qty) + addQty; }
      else { invoiceLines.push({ productId: product.id, qty: addQty, unitPrice: num(product.unitPrice), gstRate: invoiceMode === 'gst' ? 18 : 0, discount: 0 }); }
      renderInvoiceLines(); computeInvoiceTotals();
      toast(product.name + ' added to bill', 'success');
      break;
    }
    case 'purchase': {
      if (purchaseLines.length === 1 && !purchaseLines[0].productId) purchaseLines.length = 0;
      const existing = purchaseLines.find(l => l.productId === product.id);
      if (existing) { existing.qty = num(existing.qty) + addQty; }
      else { purchaseLines.push({ productId: product.id, qty: addQty, unitCost: num(product.costPrice || product.unitPrice) }); }
      renderPurchaseLines(); computePurchaseTotals();
      toast(product.name + ' added to purchase', 'success');
      break;
    }
    case 'return': {
      if (returnLines.length === 1 && !returnLines[0].productId) returnLines.length = 0;
      const existing = returnLines.find(l => l.productId === product.id);
      if (existing) { existing.qty = num(existing.qty) + addQty; }
      else { returnLines.push({ productId: product.id, qty: addQty, condition: 'resellable', refund: num(product.unitPrice) * addQty }); }
      renderReturnLines(); computeReturnTotals();
      toast(product.name + ' added to return', 'success');
      break;
    }
    case 'add': {
      manualProductId = product.id;
      addTab = 'manual';
      if (currentPage !== 'add') setPage('add'); else render();
      if (scannedQty > 0) { const mq = document.getElementById('manual-qty'); if (mq) mq.value = scannedQty; }
      toast('Selected ' + product.name + (scannedQty > 0 ? ' (Qty ' + scannedQty + ')' : ' — enter quantity & save'), 'success');
      break;
    }
    case 'deduct': {
      deductProductId = product.id;
      deductTab = 'manual';
      if (currentPage !== 'deduct') setPage('deduct'); else render();
      if (scannedQty > 0) { const dq = document.getElementById('deduct-qty'); if (dq) dq.value = scannedQty; }
      toast('Selected ' + product.name + (scannedQty > 0 ? ' (Qty ' + scannedQty + ')' : ''), 'success');
      break;
    }
    case 'stock': {
      stockQuery = product.sku || product.name;
      stockStatusFilter = 'all';
      stockCategoryFilter = 'all';
      stockPage = 1;
      if (currentPage !== 'stock') setPage('stock'); else renderStock();
      toast('Found ' + product.name + ' · ' + product.quantity + ' in stock', 'success');
      break;
    }
    case 'barcode': {
      const el = document.getElementById('pm-barcode');
      if (el) el.value = code;
      toast('Barcode / QR "' + code + '" applied to product', 'success');
      break;
    }
  }
}

/* ---------------- parties & payments ---------------- */
function partyOutstanding(type, id) {
  if (type === 'customer') {
    const invTotal = state.invoices.filter(i => i.customerId === id && i.status !== 'cancelled').reduce((s, i) => s + i.total, 0);
    const paid = state.payments.filter(p => p.partyType === 'customer' && p.partyId === id).reduce((s, p) => s + p.amount, 0);
    const refunded = (state.returns || []).filter(r => r.customerId === id).reduce((s, r) => s + (r.totalRefund || 0), 0);
    return invTotal - paid - refunded;
  }
  const purchTotal = (state.purchases || []).filter(pu => pu.supplierId === id).reduce((s, pu) => s + (pu.total || 0), 0);
  const paid = state.payments.filter(p => p.partyType === 'supplier' && p.partyId === id).reduce((s, p) => s + (p.amount || 0), 0);
  return purchTotal - paid;
}

function partyCardsHtml(list, typeKey, customers) {
  let html = '';
  if (list.length === 0) {
    return `<div class="card"><div class="empty">No matching parties found.</div></div>`;
  }
  list.forEach(c => {
    const outstanding = partyOutstanding(typeKey, c.id);
    const oweCls = outstanding > 0.005 ? 'badge-low' : 'badge-ok';
    const oweTxt = customers ? (outstanding > 0.005 ? 'owes you ' : 'all settled ') : (outstanding > 0.005 ? 'you owe ' : 'all settled ');
    html += `<div class="card party-card">
      <div class="party-head">
        <div>
          <div class="strong">${esc(c.name)}</div>
          <div class="muted" style="font-size:12px">${esc(c.phone || '')}${c.phone && c.gst ? ' · ' : ''}${esc(c.gst || '')}</div>
          ${c.vehicleReg ? `<div class="muted" style="font-size:12px">🚗 ${esc(c.vehicleReg)} ${esc(c.vehicleModel || '')}</div>` : ''}
        </div>
        <div style="text-align:right">
          <span class="badge ${oweCls}">${oweTxt}${fmtMoney(Math.abs(outstanding))}</span>
        </div>
      </div>
      <div class="row-actions" style="margin-top:10px">
        <button class="btn btn-sm" data-action="party-edit" data-id="${c.id}">✏️ Edit</button>
        <button class="btn btn-sm" data-action="pay-for" data-id="${c.id}">💳 ${customers ? 'Receive' : 'Pay'}</button>
        <button class="btn btn-sm" data-action="party-invoices" data-id="${c.id}">🧾 Bills</button>
        <button class="btn btn-sm btn-danger" data-action="party-delete" data-id="${c.id}">🗑</button>
      </div>
    </div>`;
  });
  return html;
}

/* live party search — updates only the card list (input keeps its focus while typing) */
function partySearchInput(q) {
  partyQuery = q;
  const host = document.getElementById('party-list');
  if (!host) return;
  const customers = partyTab === 'customers';
  const typeKey = customers ? 'customer' : 'supplier';
  const low = (q || '').toLowerCase();
  const list = state.parties.filter(p => p.type === typeKey && ((p.name || '').toLowerCase().includes(low) || (p.phone || '').toLowerCase().includes(low) || (p.gst || '').toLowerCase().includes(low) || (p.vehicleReg || '').toLowerCase().includes(low) || (p.vehicleModel || '').toLowerCase().includes(low) || (p.address || '').toLowerCase().includes(low)));
  host.innerHTML = partyCardsHtml(list, typeKey, customers);
}

function renderParties() {
  const tab = partyTab;
  let html = `<div class="tabs">
    <button class="tab ${tab === 'customers' ? 'active' : ''}" data-action="party-tab" data-tab="customers">👥 Customers</button>
    <button class="tab ${tab === 'suppliers' ? 'active' : ''}" data-action="party-tab" data-tab="suppliers">🏭 Suppliers</button>
    <button class="tab ${tab === 'payments' ? 'active' : ''}" data-action="party-tab" data-tab="payments">💳 Khata</button>
  </div>`;
  if (tab === 'customers' || tab === 'suppliers') {
    const customers = tab === 'customers';
    const typeKey = customers ? 'customer' : 'supplier';
    const list = state.parties.filter(p => p.type === typeKey);
    html += `<div class="toolbar"><input class="search-input" id="party-search" list="party-dl-${typeKey}" placeholder="🔍 Type to search party — matching names dikhte hain" value="${esc(partyQuery || '')}" oninput="partySearchInput(this.value)"><div class="muted" style="font-size:13px;margin:0 10px">${list.length}</div>
      <div class="toolbar-right"><button class="btn btn-primary" data-action="party-add" data-type="${tab}">✚ Add ${customers ? 'Customer' : 'Supplier'}</button></div></div>`;
    if (list.length === 0) {
      html += `<div class="card"><div class="empty">No ${tab} yet.<br><button class="btn btn-primary" style="margin-top:12px" data-action="party-add" data-type="${tab}">✚ Add your first ${customers ? 'customer' : 'supplier'}</button></div></div>`;
    } else {
      html += `<div class="cards-list" id="party-list">${partyCardsHtml(list, typeKey, customers)}</div>`;
    }
  } else {
    html += `<form id="payment-form" class="card" style="max-width:640px;margin-bottom:16px">
      <h3>💳 Record Payment / Khata Entry</h3>
      <div class="form-grid">
        <div class="field">
          <label>Party Type *</label>
          <select id="pay-party-type" onchange="updatePayParties()">
            <option value="customer">Customer (they pay me)</option>
            <option value="supplier">Supplier (I pay them)</option>
          </select>
        </div>
        <div class="field">
          <label>Party *</label>
          <input id="pay-party" class="party-input" list="party-dl-customer" data-ptype="customer" data-pid="" value="" placeholder="🔍 Type to search party…" autocomplete="off" oninput="onPartyInput(this)" onchange="onPartyInput(this)">
        </div>
        <div class="field">
          <label>Against Invoice (optional)</label>
          <select id="pay-invoice"></select>
          <p class="hint">Pick a bill to mark it paid</p>
        </div>
        <div class="field">
          <label>Amount ₹ *</label>
          <input id="pay-amount" type="number" min="0.01" step="0.01" value="0" required inputmode="decimal">
          <p class="hint" id="pay-outstanding"></p>
        </div>
        <div class="field">
          <label>Payment Method</label>
          <select id="pay-method"><option value="Cash">Cash</option><option value="UPI">UPI</option><option value="Card">Card</option><option value="Credit">Credit / Udhaar</option></select>
        </div>
        <div class="field">
          <label>Note (optional)</label>
          <input id="pay-note" type="text" placeholder="e.g. Half payment for INV-0003">
        </div>
      </div>
      <button type="submit" class="btn btn-primary btn-lg">💳 Save Payment</button>
    </form>
    <form id="oldentry-form" class="card" style="max-width:640px;margin-bottom:16px">
      <h3>📜 Purani Entry / Old Balance</h3>
      <p class="hint" style="margin:-6px 0 12px">Purana hisaab add karo — pehle ka udhaar ya jo paisa de diya gaya tha. Date purani bhi daal sakte ho.</p>
      <div class="form-grid">
        <div class="field">
          <label>Party Type *</label>
          <select id="old-party-type" onchange="updateOldParties()">
            <option value="customer">Customer</option>
            <option value="supplier">Supplier</option>
          </select>
        </div>
        <div class="field">
          <label>Party *</label>
          <input id="old-party" class="party-input" list="party-dl-customer" data-ptype="customer" data-pid="" value="" placeholder="🔍 Type to search party…" autocomplete="off" oninput="onPartyInput(this)" onchange="onPartyInput(this)">
        </div>
        <div class="field">
          <label>Entry Type *</label>
          <select id="old-direction" onchange="updateOldHint()">
            <option value="udhaar">📜 Udhaar — purana bakaya (balance badhega)</option>
            <option value="paid">✅ Already paid — jo pehle de diya (balance kam hoga)</option>
          </select>
        </div>
        <div class="field">
          <label>Amount ₹ *</label>
          <input id="old-amount" type="number" min="0.01" step="0.01" value="0" required inputmode="decimal">
        </div>
        <div class="field">
          <label>Date of old entry</label>
          <input id="old-date" type="date" value="">
        </div>
        <div class="field">
          <label>Note (optional)</label>
          <input id="old-note" type="text" placeholder="e.g. Purana hisaab Oct 2024">
        </div>
      </div>
      <p class="hint" id="old-hint" style="margin-bottom:10px"></p>
      <button type="submit" class="btn btn-primary btn-lg">📜 Save Old Entry</button>
    </form>
    <div class="card table-wrap"><table class="data"><thead><tr><th>Date</th><th>Party</th><th>Invoice</th><th>Amount</th><th>Method</th><th>Note</th></tr></thead><tbody>`;
    if (state.payments.length === 0) html += `<tr><td colspan="6"><div class="empty">No payments recorded yet.</div></td></tr>`;
    state.payments.forEach(p => {
      const party = state.parties.find(x => x.id === p.partyId);
      const inv = state.invoices.find(x => x.id === p.invoiceId);
      const oldEntry = !!p.old;
      const amtTxt = oldEntry ? (p.amount < 0 ? `<span class="badge badge-low">+ ${fmtMoney(Math.abs(p.amount))} bakaya</span>` : `<span class="badge badge-ok">- ${fmtMoney(p.amount)} paid</span>`) : `<span class="strong">${fmtMoney(p.amount)}</span>`;
      const methodTxt = oldEntry ? '📜 Old Entry' : esc(p.method);
      html += `<tr><td style="white-space:nowrap">${fmtDate(p.date)}</td><td>${esc(party ? party.name : p.partyId)}</td><td class="mono">${esc(inv ? inv.invoiceNo : '—')}</td><td>${amtTxt}</td><td>${methodTxt}</td><td>${esc(p.note || '—')}</td></tr>`;
    });
    html += `</tbody></table></div>`;
  }
  document.getElementById('page').innerHTML = html;
  setTopbarActions('');
  if (tab === 'payments') { renderPaymentForm(); renderOldEntryForm(); }
  if (tab === 'customers' || tab === 'suppliers') ensurePartyDatalist(tab === 'customers' ? 'customer' : 'supplier');
  return html;
}

function renderPaymentForm() {
  updatePayParties();
  const invSel = document.getElementById('pay-invoice');
  invSel.innerHTML = '<option value="">— No invoice —</option>' + state.invoices.filter(i => i.status !== 'cancelled').map(i => `<option value="${i.id}">${esc(i.invoiceNo)} · ${esc(i.customerName)}</option>`).join('');
}

/* ------- old / previous khata entries ------- */
function renderOldEntryForm() {
  updateOldParties();
  const d = document.getElementById('old-date');
  if (d && !d.value) d.value = new Date().toISOString().slice(0, 10);
}

function updateOldParties() {
  const type = document.getElementById('old-party-type').value;
  ensurePartyDatalist(type);
  const el = document.getElementById('old-party');
  if (el) { el.setAttribute('list', 'party-dl-' + type); el.dataset.ptype = type; el.value = ''; el.dataset.pid = ''; }
  updateOldHint();
}

function updateOldHint() {
  const host = document.getElementById('old-hint');
  if (!host) return;
  const party = state.parties.find(x => x.id === partyInputId('old-party'));
  const dir = document.getElementById('old-direction').value;
  if (!party) { host.textContent = 'Pick the party whose old record you want to add'; return; }
  const o = partyOutstanding(party.type, party.id);
  const dirTxt = dir === 'udhaar' ? (party.type === 'customer' ? 'inhe udhaar dena' : 'inhe dena hai') : (party.type === 'customer' ? 'inse paisa mil chuka' : 'inhe de chuka');
  host.textContent = `${party.name} ki abhi khata balance: ${fmtMoney(Math.abs(o))} ${o > 0.005 ? 'bakaya' : 'clear'} · ye entry balance me ${dir === 'udhaar' ? '+' : '−'} ho jayegi (${dirTxt})`;
}

function handleOldEntrySave(e) {
  e.preventDefault();
  const partyId = partyInputId('old-party');
  const amount = num(document.getElementById('old-amount').value);
  const dir = document.getElementById('old-direction').value;
  if (!partyId || !(amount > 0)) { toast('Party select karo aur sahi amount daalo', 'error'); return; }
  const party = state.parties.find(x => x.id === partyId);
  const dateVal = document.getElementById('old-date').value || new Date().toISOString().slice(0, 10);
  const signed = dir === 'udhaar' ? -amount : amount;
  const entry = { id: uid(), partyType: party.type, partyId: partyId, invoiceId: null, amount: signed, method: 'Old Entry', date: new Date(dateVal + 'T12:00:00').toISOString(), note: document.getElementById('old-note').value.trim() || 'Purani entry', old: true };
  state.payments.unshift(entry);
  saveState(); render();
  showSuccess('✅ Old Entry Saved!', `${party.name} · ${fmtMoney(amount)} ${dir === 'udhaar' ? 'bakaya added' : 'paid recorded'}`, 'parties');
}

function updatePayParties() {
  const type = document.getElementById('pay-party-type').value;
  ensurePartyDatalist(type);
  const el = document.getElementById('pay-party');
  if (el) { el.setAttribute('list', 'party-dl-' + type); el.dataset.ptype = type; el.value = ''; el.dataset.pid = ''; }
  updatePayOutstanding();
}

function updatePayOutstanding() {
  const host = document.getElementById('pay-outstanding');
  if (!host) return;
  const id = partyInputId('pay-party');
  const party = state.parties.find(x => x.id === id);
  if (!party) { host.textContent = 'Pick a party to see their balance'; return; }
  const type = party.type;
  const outstanding = partyOutstanding(type, party.id);
  host.textContent = type === 'customer'
    ? (outstanding > 0.005 ? `Current khata: ${party.name} owes you ${fmtMoney(outstanding)}` : `${party.name} has no dues`)
    : (outstanding > 0.005 ? `Current khata: you owe ${party.name} ${fmtMoney(outstanding)}` : `No dues to ${party.name}`);
}

function handlePaymentSave(e) {
  e.preventDefault();
  const payment = { id: uid(), partyType: document.getElementById('pay-party-type').value, partyId: partyInputId('pay-party'), invoiceId: document.getElementById('pay-invoice').value || null, amount: num(document.getElementById('pay-amount').value), method: document.getElementById('pay-method').value, date: new Date().toISOString(), note: document.getElementById('pay-note').value.trim() };
  if (!payment.partyId || !(payment.amount > 0)) { toast('Select a party and enter a valid amount', 'error'); return; }
  state.payments.unshift(payment);
  if (payment.invoiceId) { const inv = state.invoices.find(i => i.id === payment.invoiceId); if (inv) inv.status = 'paid'; }
  saveState(); render();
  showSuccess('✅ Payment Recorded!', `${fmtMoney(payment.amount)} via ${payment.method}${payment.invoiceId ? ' · invoice marked paid' : ''}`, 'parties');
}

/* ---------------- product modal ---------------- */
function openProductModal(product) {
  editingProductId = product ? product.id : null;
  const draft = (!product && window.SF) ? SF.loadDraft('product') : null;
  document.getElementById('product-modal-title').textContent = product ? 'Edit Product' : 'New Product';
  document.getElementById('pm-name').value = product ? product.name : (draft ? draft.name : '');
  document.getElementById('pm-sku').value = product ? product.sku : (draft ? draft.sku : '');
  document.getElementById('pm-category').value = product ? product.category : (draft ? draft.category : '');
  const unitEl = document.getElementById('pm-unit');
  if (unitEl) unitEl.value = product ? (product.unit || getShopProfile().defaultUnit) : getShopProfile().defaultUnit;
  document.getElementById('pm-price').value = product ? product.unitPrice : (draft ? draft.price : '');
  document.getElementById('pm-cost').value = product ? (product.costPrice ?? '') : (draft ? draft.cost : '');
  document.getElementById('pm-barcode').value = product ? (product.barcode || '') : '';
  document.getElementById('pm-threshold').value = product ? (product.lowStockThreshold ?? getLowStockDefault()) : getLowStockDefault();
  document.getElementById('pm-qty').value = product ? product.quantity : (draft && draft.qty !== '' ? draft.qty : 0);
  document.getElementById('pm-qty-wrap').classList.toggle('hidden', !!product);
  const setOptional = (id, v) => { const el = document.getElementById(id); if (el) el.value = v || ''; };
  setOptional('pm-part', product ? product.partNumber : '');
  setOptional('pm-brand', product ? product.brand : '');
  setOptional('pm-vehicle', product ? product.vehicleCompatibility : '');
  document.getElementById('modal-product').removeAttribute('hidden');
  if (draft && draft.name) toast('Restored unsaved product draft', 'info');
  setTimeout(function () { document.getElementById('pm-name').focus(); }, 50);
}

function closeProductModal() { document.getElementById('modal-product').setAttribute('hidden', ''); editingProductId = null; }

function deleteProduct(id) {
  const p = state.products.find(x => x.id === id);
  if (!p) return;
  if (!confirm(`Delete product "${p.name}" and its stock?`)) return;
  state.products = state.products.filter(x => x.id !== id);
  state.serials = state.serials.filter(s => s.productId !== id);
  saveState(); render();
  toast('Product deleted');
}

function handleProductSave(e) {
  e.preventDefault();
  const name = document.getElementById('pm-name').value.trim();
  if (!name) { toast('Product name is required', 'error'); document.getElementById('pm-name').focus(); return; }
  const sku = document.getElementById('pm-sku').value.trim();
  const category = document.getElementById('pm-category').value.trim();
  const unit = ((document.getElementById('pm-unit') || {}).value || '').trim().toLowerCase() || getShopProfile().defaultUnit;
  const unitPrice = num(document.getElementById('pm-price').value);
  const costPrice = num(document.getElementById('pm-cost').value);
  const barcode = document.getElementById('pm-barcode').value.trim();
  const threshold = Math.max(0, roundQty(document.getElementById('pm-threshold').value));
  const qty = roundQty(document.getElementById('pm-qty').value);
  const part = (document.getElementById('pm-part') || {}).value ? document.getElementById('pm-part').value.trim() : '';
  const brand = (document.getElementById('pm-brand') || {}).value ? document.getElementById('pm-brand').value.trim() : '';
  const vehicle = (document.getElementById('pm-vehicle') || {}).value ? document.getElementById('pm-vehicle').value.trim() : '';
  if (editingProductId) {
    const p = state.products.find(x => x.id === editingProductId);
    if (p) { p.name = name; p.sku = sku; p.category = category; p.unit = unit; p.unitPrice = unitPrice; p.costPrice = costPrice; p.barcode = barcode; p.lowStockThreshold = threshold; p.quantity = qty; p.partNumber = part; p.brand = brand; p.vehicleCompatibility = vehicle; }
    saveState(); render(); closeProductModal(); showSuccess('✅ Product Updated!', name + ' saved', 'stock');
  } else {
    let created = null;
    if (qty > 0) {
      const res = addStockEntry({ productId: null, name, sku, category, unit, unitPrice, costPrice, barcode, quantity: qty, lowStockThreshold: threshold, source: 'manual', note: 'Product created', partNumber: part, brand: brand, vehicleCompatibility: vehicle });
      if (!res.ok) return;
      created = res.product;
    } else {
      created = { id: 'p-' + uid(), name, sku: (sku && sku.trim()) ? sku.trim() : generateUniqueSku(name), category, unit, unitPrice: num(unitPrice), costPrice: num(costPrice) || 0, barcode, quantity: 0, lowStockThreshold: threshold, partNumber: part, brand: brand, vehicleCompatibility: vehicle, createdAt: new Date().toISOString() };
      state.products.push(created);
      saveState();
      render();
    }
    closeProductModal(); showSuccess('Product Created!', created.name + ' is now in your Stock list', 'stock');
  }
}

/* ---------------- party modal ---------------- */
let editingPartyId = null;

function openPartyModal(party, type) {
  editingPartyId = party ? party.id : null;
  const norm = type === 'suppliers' ? 'supplier' : type === 'customers' ? 'customer' : type;
  document.getElementById('party-modal-title').textContent = party ? '✏️ Edit ' + (party.type === 'customer' ? 'Customer' : 'Supplier') : '✚ Add ' + (norm === 'supplier' ? 'Supplier' : 'Customer');
  document.getElementById('party-type').value = party ? party.type : (norm || 'customer');
  document.getElementById('party-name').value = party ? party.name : '';
  document.getElementById('party-phone').value = party ? (party.phone || '') : '';
  document.getElementById('party-gst').value = party ? (party.gst || '') : '';
  document.getElementById('party-vehreg').value = party ? (party.vehicleReg || '') : '';
  document.getElementById('party-vehmodel').value = party ? (party.vehicleModel || '') : '';
  document.getElementById('party-address').value = party ? (party.address || '') : '';
  const pm = document.getElementById('modal-party');
  pm.style.zIndex = 70;
  pm.removeAttribute('hidden');
  setTimeout(function () { document.getElementById('party-name').focus(); }, 50);
}

/* refresh customer/supplier selects of modals that are already open (e.g. invoice / purchase) */
function refreshOpenModalSelects(savedId, savedType) {
  if (savedType === 'customer' && !document.getElementById('modal-invoice').hasAttribute('hidden')) {
    ensurePartyDatalist('customer');
    const el = document.getElementById('inv-customer');
    const p = state.parties.find(x => x.id === savedId);
    if (p) { el.value = p.name; el.dataset.pid = savedId; }
  }
  if (savedType === 'supplier' && !document.getElementById('modal-purchase').hasAttribute('hidden')) {
    ensurePartyDatalist('supplier');
    const el = document.getElementById('pur-supplier');
    const p = state.parties.find(x => x.id === savedId);
    if (p) { el.value = p.name; el.dataset.pid = savedId; }
  }
}

function closePartyModal() { document.getElementById('modal-party').setAttribute('hidden', ''); editingPartyId = null; }

function handlePartySave(e) {
  e.preventDefault();
  const name = document.getElementById('party-name').value.trim();
  if (!name) { toast('Enter the party name', 'error'); return; }
  const data = {
    type: document.getElementById('party-type').value,
    name: name,
    phone: document.getElementById('party-phone').value.trim(),
    gst: document.getElementById('party-gst').value.trim().toUpperCase(),
    vehicleReg: document.getElementById('party-vehreg').value.trim().toUpperCase(),
    vehicleModel: document.getElementById('party-vehmodel').value.trim(),
    address: document.getElementById('party-address').value.trim(),
  };
  if (editingPartyId) {
    const p = state.parties.find(x => x.id === editingPartyId);
    if (p) Object.assign(p, data);
    saveState(); refreshOpenModalSelects(p.id, data.type); closePartyModal(); render();
    showSuccess('✅ Party Updated!', name, 'parties');
  } else {
    const saved = Object.assign({ id: uid() }, data);
    state.parties.push(saved);
    saveState(); refreshOpenModalSelects(saved.id, data.type); closePartyModal(); render();
    showSuccess('✅ Party Added!', name + ' → ' + (data.type === 'customer' ? 'Customers' : 'Suppliers'), 'parties');
  }
}

function deleteParty(id) {
  const p = state.parties.find(x => x.id === id);
  if (!p) return;
  if (!confirm(`Delete "${p.name}"? Their bills & payments stay, but the party record goes.`)) return;
  state.parties = state.parties.filter(x => x.id !== id);
  saveState(); render(); toast('Party deleted');
}

function openPaymentFor(partyId) {
  const party = state.parties.find(x => x.id === partyId);
  if (!party) return;
  partyTab = 'payments';
  setPage('parties');
  setTimeout(function () {
    const typeSel = document.getElementById('pay-party-type');
    if (!typeSel) return;
    typeSel.value = party.type;
    updatePayParties();
    const pel = document.getElementById('pay-party');
    pel.value = party.name;
    pel.dataset.pid = party.id;
    updatePayOutstanding();
    const amt = document.getElementById('pay-amount');
    amt.value = Math.max(0, partyOutstanding(party.type, party.id)).toFixed(2);
    amt.focus();
    toast(party.type === 'customer' ? `Receiving from ${party.name}` : `Paying ${party.name}`);
  }, 60);
}

/* ---------------- event handlers ---------------- */
function handleAction(e) {
  const el = e.target.closest('[data-action]');
  if (!el) return;
  if (el.classList && el.classList.contains('qa-tile')) closeQuickSheet();
  const action = el.dataset.action;
  switch (action) {
    case 'nav-dashboard': setPage('dashboard'); return;
    case 'nav-stock': setPage('stock'); return;
    case 'nav-add': setPage('add'); return;
    case 'nav-deduct': setPage('deduct'); return;
    case 'nav-purchases': setPage('purchases'); return;
    case 'nav-billing': setPage('billing'); return;
    case 'nav-parties': setPage('parties'); return;
    case 'nav-serials': setPage('serials'); return;
    case 'nav-transactions': setPage('transactions'); return;
    case 'nav-sync': setPage('sync'); return;
    case 'nav-settings': setPage('settings'); return;
    case 'nav-more': setPage('more'); return;
    case 'open-quick': openQuickSheet(); return;
    case 'close-quick': closeQuickSheet(); return;
    case 'success-close': closeSuccess(); return;
    case 'success-view': { const v = el.dataset.view; closeSuccess(); setPage(v === 'transactions' ? 'transactions' : v); return; }
    case 'pay-quick': partyTab = 'payments'; setPage('parties'); return;
    case 'login-google': loginGoogle(); return;
    case 'gate-verify': gateVerify(); return;
    case 'gate-skip': hideLoginGate(); toast('Running in Local Mode — data is saved on this device', 'info'); return;
    case 'stock-step': quickStepStock(el.dataset.id, parseInt(el.dataset.delta, 10) || 0); return;
    case 'stock-status-pill': stockStatusFilter = el.dataset.status || 'all'; stockPage = 1; renderStock(); return;
    case 'stock-page': stockPage = Math.max(1, parseInt(el.dataset.page, 10) || 1); renderStock(); return;
    case 'tx-page': txPage = Math.max(1, parseInt(el.dataset.page, 10) || 1); renderTransactions(); return;
    case 'bulk-add-qty': runBulkAction('add5'); return;
    case 'bulk-set-cat': runBulkAction('category'); return;
    case 'bulk-print-labels': runBulkAction('labels'); return;
    case 'bulk-export-csv': runBulkAction('export'); return;
    case 'bulk-delete': runBulkAction('delete'); return;
    case 'bulk-clear': runBulkAction('clear'); return;
    case 'auto-po': openAutoPurchaseOrder(); return;
    case 'copy-wa-order': copyWhatsAppReorder(); return;
    case 'load-demo': loadHackathonDemo(); return;
    case 'load-shop-demo': loadShopDemo(el.dataset.shop || 'hardware'); return;
    case 'verify-audit': verifyAuditIntegrityUi(); return;
    case 'cmd-open': openCmdPalette(); return;
    case 'cmd-run': { const idx = parseInt(el.dataset.idx, 10); if (!isNaN(idx)) runCmdItem(idx); return; }
    case 'retry-render': render(); return;
    case 'check-health': checkServerHealthUi(); return;
    case 'snap-restore': restoreAutoBackupUi(el.dataset.id); return;
    case 'clear-errors': if (window.SF) SF.clearErrorLog(); renderSettings(); toast('Error log cleared'); return;
    case 'tour-open': openTour(); return;
    case 'tour-next': nextTourStep(); return;
    case 'tour-prev': prevTourStep(); return;
    case 'tour-close': closeTour(); return;
    case 'goto-low-stock': stockStatusFilter = 'low'; stockSort = 'qty_asc'; stockPage = 1; setPage('stock'); return;
    case 'toggle-theme': toggleTheme(); return;
    case 'stock-export-csv': exportStockCsv(); return;
    case 'stock-export-xlsx': exportStockExcel(); return;
    case 'stock-template': downloadCsvTemplate(); return;
    case 'goto-add-bill': addTab = 'bill'; setPage('add'); return;
    case 'goto-deduct-bill': deductTab = 'bill'; setPage('deduct'); return;
    case 'deduct-tab': deductTab = el.dataset.tab; renderDeduct(); return;
    case 'bill-set-mode': setBillMode(el.dataset.mode); return;
    case 'bill-camera': {
      const m = el.dataset.mode || 'add';
      const inp = document.getElementById(m === 'deduct' ? 'deduct-bill-camera' : 'bill-camera');
      if (inp) inp.click();
      return;
    }
    case 'bill-sample': runSampleBillTest(el.dataset.mode || 'add'); return;
    case 'bill-ai-toggle': billAiDrawerOpen = !billAiDrawerOpen; render(); return;
    case 'bill-text-toggle': billTextDrawerOpen = !billTextDrawerOpen; render(); return;
    case 'bill-ai-save': saveAndTestQuickAi(); return;
    case 'bill-parse-text': runBillTextAnalysis(el.dataset.mode || 'add'); return;
    case 'bill-rescan-hc': if (bill.lastFile) runBillAnalysis(bill.lastFile, bill.mode, { highContrast: true, skipAi: true }); return;
    case 'tx-undo': undoTransaction(el.dataset.id); return;
    case 'backup-export': exportFullBackup(); return;
    case 'backup-import': { const inp = document.getElementById('backup-import-file'); if (inp) inp.click(); return; }
    case 'nav-cancel': closeBillModal(); closeProductModal(); closeInvoiceModal(); closePurchaseModal(); closePartyModal(); closeReturnModal(); closeBillFormatModal(); return;
    case 'party-tab': partyTab = el.dataset.tab; renderParties(); return;
    case 'party-add': openPartyModal(null, el.dataset.type); return;
    case 'party-quick-customer': openPartyModal(null, 'customer'); return;
    case 'party-quick-supplier': openPartyModal(null, 'supplier'); return;
    case 'party-edit': openPartyModal(state.parties.find(p => p.id === el.dataset.id) || null); return;
    case 'party-delete': deleteParty(el.dataset.id); return;
    case 'party-invoices': billingPartyFilter = el.dataset.id; setPage('billing'); return;
    case 'billing-clear-filter': billingPartyFilter = ''; renderBilling(); return;
    case 'billing-tab': billingTab = el.dataset.tab; billingPartyFilter = ''; renderBilling(); return;
    case 'format-new': openBillFormatModal(null); return;
    case 'format-edit': openBillFormatModal(state.billFormats.find(f => f.id === el.dataset.id) || null); return;
    case 'format-delete': {
      const f = state.billFormats.find(x => x.id === el.dataset.id);
      confirmDialog('Delete bill format "' + (f ? f.name : '') + '"? Old bills will print with the default plain layout.', function () {
        state.billFormats = state.billFormats.filter(x => x.id !== el.dataset.id);
        saveState(); render(); toast('🗑 Bill format deleted');
      });
      return;
    }
    case 'format-default': {
      const f = state.billFormats.find(x => x.id === el.dataset.id);
      if (!f) return;
      if (el.dataset.mode === 'nongst') { (state.billFormats || []).forEach(x => { if (x.id !== f.id) delete x.isDefaultNg; }); f.isDefaultNg = true; }
      else { (state.billFormats || []).forEach(x => { if (x.id !== f.id) delete x.isDefaultGst; }); f.isDefaultGst = true; }
      saveState(); render(); toast('★ Default format updated'); return;
    }
    case 'pay-for': openPaymentFor(el.dataset.id); return;
    case 'nav-returns': setPage('returns'); return;
    case 'nav-profit': setPage('profit'); return;
    case 'goto-return': openReturnModal(); return;
    case 'ret-add-line': { returnLines.push({ productId: '', qty: 1, condition: 'resellable', refund: 0 }); renderReturnLines(); computeReturnTotals(); return; }
    case 'ret-line-remove': { const row = el.closest('.return-line-row'); if (row) { const idx = parseInt(row.dataset.line); if (!isNaN(idx)) returnLines.splice(idx, 1); if (returnLines.length === 0) returnLines.push({ productId: '', qty: 1, condition: 'resellable', refund: 0 }); renderReturnLines(); computeReturnTotals(); } return; }
    case 'scan-open': openScanModal(el.dataset.context); return;
    case 'scan-close': closeScanModal(); return;
    case 'scan-try': scanTryManual(); return;
    case 'product-new': openProductModal(null); return;
    case 'goto-add': setPage('add'); return;
    case 'goto-deduct': if (el.dataset.id) deductProductId = el.dataset.id; setPage('deduct'); return;
    case 'goto-invoice': openInvoiceModal(null, 'gst'); return;
    case 'goto-invoice-gst': openInvoiceModal(null, 'gst'); return;
    case 'goto-invoice-ng': openInvoiceModal(null, 'nongst'); return;
    case 'goto-purchase': openPurchaseModal(); return;
    case 'goto-serials': if (el.dataset.id) serialProductId = el.dataset.id; setPage('serials'); return;
    case 'goto-stock': setPage('stock'); return;
    case 'product-edit': openProductModal(state.products.find(p => p.id === el.dataset.id) || null); return;
    case 'product-delete': deleteProduct(el.dataset.id); return;
    case 'invoice-view': openInvoiceModal(state.invoices.find(i => i.id === el.dataset.id) || null); return;
    case 'invoice-print': printInvoice(el.dataset.id); return;
    case 'invoice-add-line': addInvoiceLine(); computeInvoiceTotals(); return;
    case 'invoice-line-remove': { const row = el.closest('.invoice-line-row'); if (row) { const idx = parseInt(row.dataset.line); if (!isNaN(idx)) invoiceLines.splice(idx, 1); if (invoiceLines.length === 0) invoiceLines.push({ productId: '', qty: 1, unitPrice: 0, gstRate: 18, discount: 0 }); renderInvoiceLines(); computeInvoiceTotals(); } return; }
    case 'purchase-add-line': purchaseLines.push({ productId: '', qty: 1, unitCost: 0 }); renderPurchaseLines(); computePurchaseTotals(); return;
    case 'cloud-sync-now': doCloudPull().then(function () { renderSync(); }); return;
    case 'cloud-edit-email': cloudAuthStage = 'email'; renderSync(); return;
    case 'cloud-signout': {
      confirmDialog('Log out of cloud sync on this device? This device will stop syncing until you log in again (local data stays).', function () {
        CloudSync.signOut().then(function () { cloudSessionEmail = null; renderSync(); updateCloudBadge({ ok: false, reason: 'signed-out' }); toast('🚪 Logged out (local data kept)'); });
      });
      return;
    }
    case 'purchase-line-remove': { const row = el.closest('.purchase-line-row'); if (row) { const idx = parseInt(row.dataset.line); if (!isNaN(idx)) purchaseLines.splice(idx, 1); if (purchaseLines.length === 0) purchaseLines.push({ productId: '', qty: 1, unitCost: 0 }); renderPurchaseLines(); computePurchaseTotals(); } return; }
    case 'add-tab': addTab = el.dataset.tab; renderAddStock(); return;
    case 'bill-dropzone': {
      const m = el.dataset.mode || 'add';
      const inp = document.getElementById(m === 'deduct' ? 'deduct-bill-file' : 'bill-file');
      if (inp) inp.click();
      return;
    }
    case 'bill-add': handleBillConfirm(); return;
    case 'bill-add-row': addBillRow(); return;
    case 'bill-row-remove': { const row = el.closest('.bill-line-row'); if (row) { const idx = parseInt(row.dataset.line); if (!isNaN(idx)) billItems.splice(idx, 1); if (billItems.length === 0) billItems.push(emptyBillItem()); renderBillItems(); } return; }
    case 'manual-add-submit': document.getElementById('manual-add-form').requestSubmit(); return;
    case 'deduct-submit': document.getElementById('deduct-form').requestSubmit(); return;
    case 'serial-add': addSerialFromForm(el); return;
  }
}

function handleChange(e) {
  const el = e.target.closest('[data-action]');
  if (!el) return;
  switch (el.dataset.action) {
    case 'deduct-product': deductProductId = el.value; render(); return;
    case 'serial-product': serialProductId = el.value; renderSerialList(); return;
    case 'manual-product': manualProductId = el.value; return;  }
}

function handleSubmit(e) {
  const form = e.target;
  if (form.id === 'gate-email-form') { e.preventDefault(); gateEmailSubmit(e); return; }
  if (form.id === 'product-form') { e.preventDefault(); handleProductSave(e); return; }
  if (form.id === 'invoice-form') { e.preventDefault(); handleInvoiceSave(e); return; }
  if (form.id === 'billformat-form') { e.preventDefault(); handleBillFormatSave(e); return; }
  if (form.id === 'purchase-form') { e.preventDefault(); handlePurchaseSave(e); return; }
  if (form.id === 'return-form') { e.preventDefault(); handleReturnSave(e); return; }
  if (form.id === 'cloud-email-form') { e.preventDefault(); handleCloudEmailSubmit(e); return; }
  if (form.id === 'cloud-code-form') { e.preventDefault(); handleCloudCodeSubmit(e); return; }
  if (form.id === 'payment-form') { e.preventDefault(); handlePaymentSave(e); return; }
  if (form.id === 'oldentry-form') { e.preventDefault(); handleOldEntrySave(e); return; }
  if (form.id === 'party-form') { e.preventDefault(); handlePartySave(e); return; }
  if (form.id === 'manual-add-form') { e.preventDefault(); handleManualAdd(e); return; }
  if (form.id === 'deduct-form') { e.preventDefault(); handleDeduct(e); return; }
  if (form.id === 'settings-form') { e.preventDefault(); handleSettingsSave(e); return; }
}

function handleManualAdd(e) {
  e.preventDefault();
  const productId = manualProductId;
  if (!productId) { toast('Pehle product type karke dhundo — ya "Naya product create karna hai" tick karo', 'error'); return; }
  let qty = num(document.getElementById('manual-qty').value);
  let name = '', sku = '', category = '', unitPrice = 0;
  if (productId === 'new') {
    name = document.getElementById('manual-new-name').value.trim();
    sku = document.getElementById('manual-new-sku').value.trim();
    category = document.getElementById('manual-new-category').value.trim();
    unitPrice = num(document.getElementById('manual-new-price').value);
    qty = num(document.getElementById('manual-qty').value);
    if (!name) { toast('Enter the new product name', 'error'); document.getElementById('manual-new-name').focus(); return; }
  }
  const existing = productId && productId !== 'new' ? state.products.find(p => p.id === productId) : null;
  if (!existing && productId !== 'new') { toast('Pick a product first', 'error'); return; }
  if (qty <= 0) { toast('Enter how many units arrived (e.g. 10)', 'error'); document.getElementById('manual-qty').focus(); return; }
  const res = addStockEntry({ productId: existing ? existing.id : null, name: existing ? existing.name : name, sku: existing ? existing.sku : sku, category: existing ? existing.category : category, unitPrice: existing ? existing.unitPrice : unitPrice, quantity: qty, source: 'manual', note: document.getElementById('manual-note').value.trim() || 'Manual entry' });
  if (res.ok) {
    document.getElementById('manual-qty').value = 1;
    document.getElementById('manual-note').value = '';
    manualProductId = '';
    const mp = document.getElementById('manual-product');
    if (mp) { mp.value = ''; mp.dataset.pid = ''; }
    toggleManualNew(false);
    markJustAdded(res.txId);
    showSuccess('✅ Stock Added!', `${qty} units${existing ? ' of ' + existing.name : ' of ' + res.product.name} · new total ${res.product.quantity} in stock`, 'transactions');
  }
}

/* type-to-search product in the add-stock form */
function onManualProductInput(el) {
  const p = findProductByLabel(el.value);
  manualProductId = p ? p.id : '';
  el.dataset.pid = manualProductId;
  if (p) toggleManualNew(false);
}

function onManualProductChange(el) {
  const p = findProductByLabel(el.value);
  if (p) { el.value = p.name; manualProductId = p.id; toggleManualNew(false); }
  else if (manualProductId !== 'new') manualProductId = '';
}

function toggleManualNew(on) {
  const nf = document.getElementById('manual-new-fields');
  if (nf) nf.classList.toggle('hidden', !on);
  const t = document.getElementById('manual-new-toggle');
  if (t) t.checked = on;
  if (on) {
    manualProductId = 'new';
    const inp = document.getElementById('manual-product');
    if (inp) { inp.value = ''; inp.dataset.pid = ''; }
  } else if (manualProductId === 'new') manualProductId = '';
}

function handleDeduct(e) {
  e.preventDefault();
  const product = state.products.find(p => p.id === deductProductId);
  if (!product) { toast('Select a product to deduct from', 'error'); return; }
  let qty = num(document.getElementById('deduct-qty').value);
  let serialNumbers = [];
  document.querySelectorAll('#deduct-form input.serial-check:checked').forEach(cb => serialNumbers.push(cb.dataset.serial));
  if (serialNumbers.length > 0) { qty = serialNumbers.length; }
  const reason = document.getElementById('deduct-reason').value;
  if (qty <= 0) { toast('Enter a valid quantity', 'error'); return; }
  const countSale = !!(document.getElementById('deduct-count-sale') && document.getElementById('deduct-count-sale').checked);
  const saleAmtIn = num((document.getElementById('deduct-sale-amount') || {}).value);
  const deductNote = document.getElementById('deduct-note').value.trim();
  const res = deductStockEntry({ productId: product.id, quantity: qty, serialNumbers, reason });
  if (res.ok) {
    document.getElementById('deduct-qty').value = 1;
    document.getElementById('deduct-note').value = '';
    if (countSale) {
      if (!state.manualSales) state.manualSales = [];
      const amount = saleAmtIn > 0 ? saleAmtIn : qty * (product.unitPrice || 0);
      state.manualSales.unshift({ id: uid(), productId: product.id, productName: product.name, qty, amount, date: new Date().toISOString(), note: deductNote || 'Direct sale (deduct form)' });
      saveState();
      render();
      showSuccess('✅ Stock Removed + Sale Counted!', `${qty} × ${product.name} · ${fmtMoney(amount)} added in Today's Sales`, 'transactions');
    } else {
      markJustAdded(res.txId);
      showSuccess('✅ Stock Removed!', `${qty} units of ${product.name} · ${product.quantity} left in stock`, 'transactions');
    }
  }
}

function toggleDeductSale() {
  const cb = document.getElementById('deduct-count-sale');
  const wrap = document.getElementById('deduct-sale-amt-wrap');
  if (cb && wrap) wrap.hidden = !cb.checked;
}

/* ---------------- cloud sync ---------------- */

function updateCloudBadge(chk) {
  const el = document.getElementById('cloud-badge');
  if (el) { el.hidden = false; }
  if (!chk) return;
  if (chk.ok) {
    const t = (cloudLastSync || new Date().toISOString());
    el.innerHTML = `<span class="dot dot-ok"></span> Synced · ${new Date(t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
    el.className = 'cloud-badge cloud-ok';
  } else {
    const off = chk.reason === 'signed-out' || !cloudSessionEmail;
    el.innerHTML = off ? `<span class="ic">${IC.cloud}</span> Local Mode` : `<span class="dot dot-out"></span> Sync paused`;
    el.className = off ? 'cloud-badge cloud-off' : 'cloud-badge cloud-err';
  }
}

function setCloudBadgeCls(mode) {
  const el = document.getElementById('cloud-badge');
  if (!el) return;
  el.hidden = false;
  if (mode === 'ok') {
    el.textContent = '☁ Synced · ' + new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    el.className = 'cloud-badge cloud-ok';
  } else if (mode === 'error') {
    el.textContent = '☁ Sync paused — retrying on next change';
    el.className = 'cloud-badge cloud-err';
  }
}

async function doCloudPush(silent) {
  if (!(window.CloudSync && cloudSessionEmail)) return null;
  if (window.SF && !SF.circuit.canRequest()) return null;
  const res = await CloudSync.pushState(state);
  if (res && !res.error) {
    if (window.SF) SF.circuit.recordSuccess();
    cloudLastSync = res.updatedAt;
    try { localStorage.setItem('stockflow_cloud_lastpush', res.updatedAt); } catch (err) {}
    if (!silent) toast('Saved to your cloud account');
    setCloudBadgeCls('ok');
  } else if (res && res.error) {
    if (window.SF) SF.circuit.recordFailure();
    if (!silent) toast('Cloud sync paused — retrying automatically later', 'error');
    setCloudBadgeCls('error');
  }
  return res;
}

async function doCloudPull(silent) {
  if (!(window.CloudSync && cloudSessionEmail)) return null;
  if (window.SF && !SF.circuit.canRequest()) return null;
  const res = await CloudSync.pullLatest();
  if (res && res.data) {
    if (window.SF) SF.circuit.recordSuccess();
    try {
      const localRaw = localStorage.getItem(DB_KEY);
      if (localRaw) localStorage.setItem(DB_KEY + '_backup_lastcloud', localRaw);
      localStorage.setItem(DB_KEY, JSON.stringify(res.data));
    } catch (err) {}
    loadState();
    render();
    cloudLastSync = res.updatedAt || new Date().toISOString();
    if (!silent) toast('Loaded latest from your cloud account');
    setCloudBadgeCls('ok');
  } else if (res && res.empty && !silent) {
    toast('Your account has no saved data yet');
  } else if (res && res.error) {
    if (window.SF) SF.circuit.recordFailure();
    if (!silent) toast('Cloud sync temporarily unavailable', 'error');
    setCloudBadgeCls('error');
  }
  return res;
}

function onCloudUpdate(ts, data) {
  if (!data) return;
  try {
    const localRaw = localStorage.getItem(DB_KEY);
    if (localRaw) localStorage.setItem(DB_KEY + '_backup_lastcloud', localRaw);
    localStorage.setItem(DB_KEY, JSON.stringify(data));
  } catch (e) {}
  loadState();
  render();
  cloudLastSync = ts || new Date().toISOString();
  setCloudBadgeCls('ok');
  toast('☁️ Updated from another device');
}

/* ---------------- settings, locales, flags, diagnostics & backups ---------------- */
function onLocalePresetChange(sel) {
  const loc = (window.SF ? SF.LOCALES : []).find(l => l.id === sel.value);
  const curEl = document.getElementById('set-currency');
  if (loc && curEl) curEl.value = loc.currency;
}

function toggleFeatureFlag(key, checked) {
  if (!window.SF) return;
  SF.setFlag(key, checked);
  applyCompactFlag();
  toast('Feature preference updated', 'success');
}

async function verifyAuditIntegrityUi() {
  if (!window.SF || !SF.verifyAuditChain) return;
  const res = await SF.verifyAuditChain(state.transactions);
  toast(res.message, res.ok ? 'success' : 'error');
  const box = document.getElementById('diag-audit-status');
  if (box) box.textContent = res.ok ? `Verified (${res.checked})` : 'Mismatch!';
}

async function checkServerHealthUi() {
  const box = document.getElementById('diag-server-status');
  if (box) box.textContent = 'Checking…';
  try {
    const t0 = Date.now();
    const r = await fetch('/api/health', { cache: 'no-store' });
    const ms = Date.now() - t0;
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const j = await r.json();
    if (box) box.textContent = `OK (${ms}ms)`;
    toast(`Server health OK · region ${j.region || 'edge'} · ${ms}ms`, 'success');
  } catch (e) {
    if (box) box.textContent = 'Static / Offline';
    toast('Running in offline / static host mode', 'info');
  }
}

function restoreAutoBackupUi(snapId) {
  if (!window.SF) return;
  const snap = SF.listAutoBackups().find(s => s.id === snapId);
  if (!snap || !snap.data) return;
  confirmDialog(`Restore automatic snapshot from ${snap.day} (${snap.productCount} products)?`, function () {
    localStorage.setItem(DB_KEY, snap.data);
    loadState();
    render();
    toast(`Rolled back to snapshot from ${snap.day}`, 'success');
  });
}

function renderSettings() {
  const ai = loadAiConfig();
  const cur = getCurrency();
  const loc = getLocale();
  const lowDef = getLowStockDefault();
  const locales = window.SF ? SF.LOCALES : [{ id: 'en-IN', label: 'India (₹ · INR)', currency: '₹' }];
  const flags = window.SF ? SF.getFlags() : { auditHashing: true, autoBackup: true, onboardingTour: true, compactTables: false, keyboardShortcuts: true };
  const usage = window.SF ? SF.getStorageUsage() : { kb: 0, pct: 0 };
  const p95Render = window.SF ? SF.getP95('render') : 0;
  const p95Ocr = window.SF ? SF.getP95('ocr') : 0;
  const cb = window.SF ? SF.circuit.status() : { open: false };
  const snaps = window.SF ? SF.listAutoBackups() : [];
  const errs = window.SF ? SF.getErrorLog() : [];

  const html = `<form id="settings-form" class="card" style="max-width:740px">
    <h3>Shop Profile &amp; Regional Preferences</h3>
    <div class="form-grid">
      <div class="field">
        <label>Shop / Business Type</label>
        <select id="set-shop-type">
          ${Object.entries(SHOP_PROFILES).map(([k, v]) => `<option value="${k}" ${k === getShopType() ? 'selected' : ''}>${esc(v.label)} (default: ${v.defaultUnit})</option>`).join('')}
        </select>
        <p class="hint">Adapts default units (kg/mtr/pcs/strip) &amp; sample bills for your shop</p>
      </div>
      <div class="field">
        <label>Country / Number &amp; Date Format</label>
        <select id="set-locale" onchange="onLocalePresetChange(this)">
          ${locales.map(l => `<option value="${l.id}" ${l.id === loc ? 'selected' : ''}>${esc(l.label)}</option>`).join('')}
        </select>
        <p class="hint">Formats currency grouping &amp; dates automatically by country</p>
      </div>
      <div class="field">
        <label>Currency Symbol</label>
        <input id="set-currency" type="text" maxlength="6" value="${esc(cur)}" placeholder="₹, $, €, £">
        <p class="hint">Override currency prefix anytime</p>
      </div>
      <div class="field">
        <label>Default Low-Stock Alert Threshold</label>
        <input id="set-low-default" type="number" min="0" step="any" value="${lowDef}">
        <p class="hint">Applied to newly created products</p>
      </div>
      <div class="field span-2" style="flex-direction:row;align-items:center;gap:8px;flex-wrap:wrap;margin-top:2px">
        <span class="muted" style="font-size:12px;font-weight:600">1-Click Demo Store:</span>
        <button type="button" class="btn btn-sm btn-soft-success" data-action="load-shop-demo" data-shop="kirana">Kirana / Grocery</button>
        <button type="button" class="btn btn-sm btn-soft-success" data-action="load-shop-demo" data-shop="hardware">Hardware &amp; Tools</button>
        <button type="button" class="btn btn-sm btn-soft-success" data-action="load-shop-demo" data-shop="cotton">Cotton &amp; Textile</button>
        <button type="button" class="btn btn-sm" data-action="tour-open">Replay Tour</button>
      </div>
    </div>

    <h3 style="margin-top:18px">Bill Recognition &amp; AI Vision OCR</h3>
    <p class="hint" style="margin:-6px 0 12px">Built-in offline OCR (Tesseract.js + 2D table parser) works free out of the box. Choose <strong>Server AI Vision</strong> if you configured <code>GEMINI_API_KEY</code> or <code>OPENAI_API_KEY</code> in Vercel Environment Variables (keeps keys securely on the server), or paste a personal key below.</p>
    <div class="form-grid">
      <div class="field">
        <label>OCR Engine</label>
        <select id="set-ai-provider">
          <option value="none" ${ai.provider === 'none' ? 'selected' : ''}>Built-in Local OCR (Free, Offline)</option>
          <option value="server" ${ai.provider === 'server' ? 'selected' : ''}>Server AI Vision Proxy (/api/vision — Keys on Server)</option>
          <option value="gemini" ${ai.provider === 'gemini' ? 'selected' : ''}>Google Gemini Vision (Browser Key + Local Fallback)</option>
          <option value="openai" ${ai.provider === 'openai' ? 'selected' : ''}>OpenAI Vision (Browser Key + Local Fallback)</option>
        </select>
      </div>
      <div class="field">
        <label>Model (optional)</label>
        <input id="set-ai-model" type="text" value="${esc(ai.model)}" placeholder="gemini-2.5-flash or gpt-4o-mini">
      </div>
      <div class="field span-2">
        <label>Browser API Key (optional — leave blank when using Server Proxy or Offline OCR)</label>
        <input id="set-ai-key" type="password" value="${esc(ai.apiKey)}" placeholder="Stored privately in this browser only">
      </div>
    </div>
    <button type="submit" class="btn btn-primary">Save Settings</button>
  </form>

  <div class="card" style="max-width:740px;margin-top:14px">
    <h3>Feature Flags</h3>
    <div class="flag-row">
      <div><div class="strong">Tamper-Evident SHA-256 Audit Chain</div><div class="hint">Cryptographically chains every new stock movement</div></div>
      <input type="checkbox" ${flags.auditHashing ? 'checked' : ''} onchange="toggleFeatureFlag('auditHashing', this.checked)">
    </div>
    <div class="flag-row">
      <div><div class="strong">Automated Daily Snapshots</div><div class="hint">Keeps rolling local restore points for 1-click rollback</div></div>
      <input type="checkbox" ${flags.autoBackup ? 'checked' : ''} onchange="toggleFeatureFlag('autoBackup', this.checked)">
    </div>
    <div class="flag-row">
      <div><div class="strong">Compact Table Density</div><div class="hint">Show more inventory &amp; transaction rows per screen</div></div>
      <input type="checkbox" ${flags.compactTables ? 'checked' : ''} onchange="toggleFeatureFlag('compactTables', this.checked)">
    </div>
    <div class="flag-row">
      <div><div class="strong">Keyboard Shortcuts (Ctrl+K, /, Esc)</div><div class="hint">Instant command palette and quick search focus</div></div>
      <input type="checkbox" ${flags.keyboardShortcuts ? 'checked' : ''} onchange="toggleFeatureFlag('keyboardShortcuts', this.checked)">
    </div>
  </div>

  <div class="card" style="max-width:740px;margin-top:14px">
    <h3><span>System Health &amp; Diagnostics</span><div style="display:flex;gap:6px"><button type="button" class="btn btn-sm" data-action="check-health">Ping /api/health</button><button type="button" class="btn btn-sm" data-action="verify-audit">Verify Audit Chain</button></div></h3>
    <div class="diag-grid">
      <div class="diag-box"><div class="diag-label">Render p95</div><div class="diag-val">${p95Render} ms</div></div>
      <div class="diag-box"><div class="diag-label">Bill OCR p95</div><div class="diag-val">${p95Ocr ? (p95Ocr + ' ms') : '—'}</div></div>
      <div class="diag-box"><div class="diag-label">Local Storage</div><div class="diag-val">${usage.kb} KB (${usage.pct}%)</div></div>
      <div class="diag-box"><div class="diag-label">Audit Chain</div><div class="diag-val" id="diag-audit-status">Ready</div></div>
      <div class="diag-box"><div class="diag-label">Edge API</div><div class="diag-val" id="diag-server-status">—</div></div>
      <div class="diag-box"><div class="diag-label">Sync Circuit</div><div class="diag-val">${cb.open ? ('Paused ' + cb.retryInSec + 's') : 'Healthy'}</div></div>
    </div>
    ${errs.length ? `<details style="margin-top:8px"><summary class="muted" style="font-size:12px;cursor:pointer">Captured client error log (${errs.length})</summary><pre class="ocr-text" style="margin-top:6px">${esc(JSON.stringify(errs.slice(0, 8), null, 2))}</pre><button type="button" class="btn btn-sm" style="margin-top:6px" data-action="clear-errors">Clear Error Log</button></details>` : '<div class="hint">0 uncaught client errors logged.</div>'}
  </div>

  <div class="card" style="max-width:740px;margin-top:14px">
    <h3>Backups &amp; Automated Rollback</h3>
    <p class="hint" style="margin:-6px 0 12px">Download a full JSON backup anytime, or roll back to an automatic daily snapshot in one click.</p>
    <div class="row-actions" style="margin-bottom:${snaps.length ? '12px' : '0'}">
      <button type="button" class="btn btn-primary" data-action="backup-export"><span class="ic">${IC.download}</span> Download Backup (.json)</button>
      <button type="button" class="btn" data-action="backup-import">Restore Backup (.json)</button>
      <input type="file" id="backup-import-file" accept=".json,application/json" style="display:none" onchange="importFullBackup(this)">
    </div>
    ${snaps.map(s => `<div class="list-row">
      <div class="grow"><div class="strong">Snapshot · ${esc(s.day)}</div><div class="muted" style="font-size:12px">${s.productCount} products · ${s.txCount} transactions</div></div>
      <button type="button" class="btn btn-sm" data-action="snap-restore" data-id="${s.id}">Rollback</button>
    </div>`).join('')}
  </div>`;
  $('page').innerHTML = html;
  setTopbarActions('');
  return html;
}

function handleSettingsSave(e) {
  e.preventDefault();
  const shopType = (document.getElementById('set-shop-type') || {}).value || 'general';
  const loc = (document.getElementById('set-locale') || {}).value || 'en-IN';
  const cur = (document.getElementById('set-currency').value || '₹').trim() || '₹';
  const lowDef = Math.max(0, roundQty(document.getElementById('set-low-default').value));
  state.settings = Object.assign({}, state.settings || {}, { shopType, locale: loc, currency: cur, lowStockDefault: lowDef });
  updateBrandProfile();
  saveAiConfig({
    provider: document.getElementById('set-ai-provider').value || 'none',
    model: document.getElementById('set-ai-model').value.trim(),
    apiKey: document.getElementById('set-ai-key').value.trim(),
  });
  saveState();
  render();
  toast('Settings saved', 'success');
}

function exportFullBackup() {
  const payload = JSON.stringify(state, null, 2);
  downloadBlob(payload, 'stockflow_backup_' + new Date().toISOString().slice(0, 10) + '.json', 'application/json');
  toast('Full backup downloaded', 'success');
}

async function importFullBackup(input) {
  const f = input.files && input.files[0];
  input.value = '';
  if (!f) return;
  if (window.SF && SF.validateUpload) {
    const v = SF.validateUpload(f, 'backup');
    if (!v.ok) { toast(v.error, 'error'); return; }
  }
  try {
    const data = JSON.parse(await f.text());
    if (!data || !Array.isArray(data.products)) throw new Error('Invalid StockFlow backup file');
    confirmDialog(`Restore backup with ${data.products.length} products? This replaces current local data.`, function () {
      localStorage.setItem(DB_KEY, JSON.stringify(data));
      loadState();
      render();
      toast('Backup restored (' + state.products.length + ' products)', 'success');
    });
  } catch (err) {
    toast('Restore failed: ' + (err.message || 'bad JSON'), 'error');
  }
}

/* ---------------- Ctrl+K Command Palette ---------------- */
function buildCommandItems(query) {
  const q = (query || '').toLowerCase().trim();
  const base = [
    { label: 'Go to Overview', sub: 'Dashboard & stock health', run: () => setPage('dashboard') },
    { label: 'Go to Inventory', sub: 'Sorted by quantity & serial', run: () => setPage('stock') },
    { label: 'Scan Purchase Bill (Add Stock)', sub: 'Upload image, PDF, CSV or Excel', run: () => { addTab = 'bill'; setPage('add'); } },
    { label: 'Scan Sales Bill (Deduct Stock)', sub: 'Upload sales/dispatch bill', run: () => { deductTab = 'bill'; setPage('deduct'); } },
    { label: 'New Product', sub: 'Add item to inventory manually', run: () => openProductModal(null) },
    { label: 'New GST Invoice', sub: 'Create bill & auto-deduct stock', run: () => openInvoiceModal(null, 'gst') },
    { label: 'New Purchase Entry', sub: 'Record supplier purchase', run: () => openPurchaseModal() },
    { label: 'Transactions & Audit Log', sub: 'History, Undo & SHA-256 verification', run: () => setPage('transactions') },
    { label: 'Settings, Locales & AI OCR', sub: 'Currency, flags, backups & health', run: () => setPage('settings') },
    { label: 'Toggle Dark / Light Appearance', sub: 'Switch color theme', run: () => toggleTheme() },
    { label: 'Export Inventory (CSV)', sub: 'Download full stock report', run: () => exportStockCsv() },
    { label: 'Verify Audit Log Integrity', sub: 'Check SHA-256 hash chain', run: () => verifyAuditIntegrityUi() },
    { label: 'Auto-Generate Purchase Order', sub: 'Pre-fill PO from Smart Reorder Forecast', run: () => openAutoPurchaseOrder() },
    { label: 'Print Barcode Labels (All Products)', sub: 'Printable Code-39 shelf labels', run: () => printBarcodeLabels(state.products) },
    { label: 'Load Hackathon Showcase Demo', sub: '12 realistic products + 7-day analytics', run: () => loadHackathonDemo() },
    { label: 'Start Onboarding Tour', sub: 'Quick 4-step walkthrough', run: () => openTour() },
  ];
  const prodHits = state.products
    .filter(p => !q || (p.name || '').toLowerCase().includes(q) || (p.sku || '').toLowerCase().includes(q))
    .slice(0, q ? 8 : 3)
    .map(p => ({
      label: p.name,
      sub: `${p.sku || 'No SKU'} · ${p.quantity || 0} in stock · ${fmtMoney(p.unitPrice)}`,
      run: () => { stockQuery = p.name; setPage('stock'); },
    }));
  const filteredBase = q ? base.filter(it => it.label.toLowerCase().includes(q) || it.sub.toLowerCase().includes(q)) : base;
  return filteredBase.concat(prodHits).slice(0, 14);
}

function openCmdPalette() {
  const modal = document.getElementById('modal-cmd');
  const inp = document.getElementById('cmd-input');
  if (!modal || !inp) return;
  modal.removeAttribute('hidden');
  inp.value = '';
  cmdSelectedIdx = 0;
  renderCmdList('');
  setTimeout(() => inp.focus(), 10);
}

function closeCmdPalette() {
  const modal = document.getElementById('modal-cmd');
  if (modal) modal.setAttribute('hidden', '');
}

function renderCmdList(query) {
  const listEl = document.getElementById('cmd-list');
  if (!listEl) return;
  cmdItemsCache = buildCommandItems(query);
  if (cmdSelectedIdx >= cmdItemsCache.length) cmdSelectedIdx = 0;
  if (!cmdItemsCache.length) {
    listEl.innerHTML = '<div class="empty" style="padding:20px">No matching commands or products.</div>';
    return;
  }
  listEl.innerHTML = cmdItemsCache.map((it, i) => `
    <button type="button" class="cmd-item ${i === cmdSelectedIdx ? 'selected' : ''}" data-action="cmd-run" data-idx="${i}">
      <span><strong>${esc(it.label)}</strong></span>
      <span class="cmd-item-sub">${esc(it.sub)}</span>
    </button>
  `).join('');
}

function runCmdItem(idx) {
  const item = cmdItemsCache[idx];
  closeCmdPalette();
  if (item && typeof item.run === 'function') item.run();
}

/* ---------------- Interactive Onboarding Tour ---------------- */
const TOUR_STEPS = [
  { title: '1. Organize Stock by Quantity', body: 'Open Inventory anytime to sort products from lowest to highest quantity, filter Low/Out-of-Stock items, adjust stock inline with − / +, or select multiple rows for Bulk Actions.' },
  { title: '2. Scan Any Bill to Add or Deduct', body: 'Upload any bill photo, thermal receipt, PDF, CSV, or Excel sheet in Add Stock (Bill In) or Deduct Stock (Bill Out). StockFlow extracts items, matches existing SKUs, and previews Before → After quantities before you confirm.' },
  { title: '3. Tamper-Evident History & 1-Click Undo', body: 'Every bill upload and manual adjustment is hash-chained in Transactions. Made a mistake? Tap Undo on any entry to revert an entire bill cleanly.' },
  { title: '4. Fast Shortcuts & Settings', body: 'Press Ctrl+K (or ⌘K) anywhere to jump to any page or product. Visit Settings to switch country/currency format, enable optional AI Vision OCR, or roll back to daily auto-backups.' },
];

function openTour() {
  tourStep = 0;
  renderTourStep();
  const m = document.getElementById('modal-tour');
  if (m) m.removeAttribute('hidden');
}
function renderTourStep() {
  const s = TOUR_STEPS[tourStep] || TOUR_STEPS[0];
  const t = document.getElementById('tour-title');
  const b = document.getElementById('tour-body');
  const d = document.getElementById('tour-dots');
  const prev = document.getElementById('tour-prev');
  const next = document.getElementById('tour-next');
  if (t) t.textContent = s.title;
  if (b) b.textContent = s.body;
  if (d) d.innerHTML = TOUR_STEPS.map((_, i) => `<span class="tour-dot ${i === tourStep ? 'active' : ''}"></span>`).join('');
  if (prev) prev.disabled = tourStep === 0;
  if (next) next.textContent = tourStep >= TOUR_STEPS.length - 1 ? 'Done' : 'Next';
}
function nextTourStep() {
  if (tourStep >= TOUR_STEPS.length - 1) { closeTour(); return; }
  tourStep += 1;
  renderTourStep();
}
function prevTourStep() {
  if (tourStep > 0) { tourStep -= 1; renderTourStep(); }
}
function closeTour() {
  const m = document.getElementById('modal-tour');
  if (m) m.setAttribute('hidden', '');
  if (window.SF) SF.setTourDone(true);
}

/* ---------------- login gate ---------------- */
function loginGateHtml() {
  return `<div style="min-height:100vh;background:linear-gradient(160deg,#0f172a 0%,#1e1b4b 100%);display:flex;align-items:center;justify-content:center;padding:20px">
    <div class="card" style="max-width:420px;width:100%;text-align:center;padding:34px 26px">
      <div style="font-size:40px;line-height:1">📦</div>
      <h2 style="margin:10px 0 4px;font-size:22px">StockFlow</h2>
      <p class="muted" style="margin:0 0 22px">Your shop's inventory, bills &amp; khata — works offline or synced to your cloud account.</p>
      <button class="btn g-btn" data-action="login-google" style="width:100%;padding:12px;font-size:15px">Continue with Google</button>
      <div class="g-divider">or sign in with an email code</div>
      <form id="gate-email-form" autocomplete="email" style="display:flex;gap:8px">
        <input id="gate-email" type="email" placeholder="your@gmail.com" required style="flex:1;padding:10px">
        <button type="submit" class="btn">Send code</button>
      </form>
      <div id="gate-status" style="margin-top:14px;font-size:13px;color:var(--muted);min-height:18px"></div>
      <button type="button" class="btn" data-action="gate-skip" style="width:100%;margin-top:10px">Continue Offline (No Sign-in Needed)</button>
    </div>
  </div>`;
}

function showLoginGate() {
  let gate = document.getElementById('login-gate');
  if (!gate) {
    gate = document.createElement('div');
    gate.id = 'login-gate';
    document.body.appendChild(gate);
  }
  gate.style.cssText = 'position:fixed;inset:0;z-index:90;background:#0f172a;overflow:auto;display:flex;align-items:center;justify-content:center';
  gate.innerHTML = loginGateHtml();
  const mainNode = document.querySelector('.main');
  const sidebarNode = document.querySelector('.sidebar');
  if (mainNode) mainNode.style.visibility = 'hidden';
  if (sidebarNode) sidebarNode.style.visibility = 'hidden';
}

function hideLoginGate() {
  const gate = document.getElementById('login-gate');
  if (gate) gate.remove();
  const mainNode = document.querySelector('.main');
  const sidebarNode = document.querySelector('.sidebar');
  if (mainNode) mainNode.style.visibility = '';
  if (sidebarNode) sidebarNode.style.visibility = '';
}

async function loginGoogle() {
  const status = document.getElementById('gate-status');
  if (status) status.textContent = 'Opening Google sign-in…';
  CloudSync.loginWithGoogle().then(function (res) {
    if (status) status.textContent = res && res.error ? '❌ ' + res.error : 'Redirecting to Google…';
  });
}

async function gateEmailSubmit(e) {
  e.preventDefault();
  const email = document.getElementById('gate-email').value.trim();
  const status = document.getElementById('gate-status');
  if (!email || email.indexOf('@') < 1) { status.textContent = 'Enter a valid email'; return; }
  status.textContent = 'Sending code…';
  const res = await CloudSync.sendLoginCode(email);
  if (res && res.error) { status.textContent = 'Unable to sign in. Check your email or try again later.'; return; }
  cloudAuthEmail = email;
  cloudSessionEmail = null;
  status.innerHTML = '📧 A 6-digit code was sent to <strong>' + esc(email) + '</strong> (also check spam). Enter it below:<br>' +
    '<div style="display:flex;gap:8px;margin-top:10px"><input id="gate-code" inputmode="numeric" maxlength="10" placeholder="123456" style="flex:1;padding:10px;letter-spacing:3px;text-align:center"><button type="button" class="btn btn-primary" data-action="gate-verify">Verify</button></div>';
}

async function gateVerify() {
  const codeEl = document.getElementById('gate-code');
  const status = document.getElementById('gate-status');
  if (!codeEl) return;
  const token = codeEl.value.trim();
  if (!token) { status.textContent = 'Enter the code from your email'; return; }
  status.textContent = 'Verifying…';
  const res = await CloudSync.verifyLoginCode(cloudAuthEmail || (document.getElementById('gate-email') || {}).value || '', token);
  if (res && res.error) { status.textContent = 'Unable to sign in. Check your email or try again later.'; return; }
  await afterCloudLogin(false);
  setPage('dashboard');
}

/* ---------------- sync page ---------------- */

function renderSync() {
  let html = '';

  if (cloudSessionEmail) {
    let last = cloudLastSync;
    if (!last) { try { last = localStorage.getItem('stockflow_cloud_lastpush'); } catch (e) {} }
    const when = last ? new Date(last).toLocaleString() : 'just now';
    html += `<div class="card" style="max-width:640px">
      <h3>☁️ Auto-saved to your account</h3>
      <p>Signed in as <strong class="mono">${esc(cloudSessionEmail)}</strong></p>
      <p class="muted">Everything you change — stock, bills, invoices, purchases, payments — is saved to this account automatically. Open StockFlow on any other device, sign in with the same email, and everything appears (live, in seconds).</p>
      <div class="row-actions" style="margin-top:12px">
        <button class="btn btn-primary" data-action="cloud-sync-now">🔄 Sync now</button>
        <button class="btn" data-action="cloud-signout">🚪 Log out on this device</button>
      </div>
      <p class="muted" style="margin-top:10px;font-size:13px">Last activity: ${esc(when)}</p>
    </div>`;
  } else if (cloudAuthStage === 'email') {
    html += `<div class="card" style="max-width:520px">
      <h3>🔑 Save & sync with your account</h3>
      <p class="muted">Your shop data is saved under your own account. Each device signs in once — then everything syncs automatically.</p>
      <button class="btn g-btn" data-action="login-google" style="width:100%;padding:12px;font-size:15px;margin-bottom:6px">Continue with Google</button>
      <div class="g-divider">or with an email code</div>
      <form id="cloud-email-form" autocomplete="email">
        <div class="field">
          <label>Your email (Gmail works great)</label>
          <input id="cl-email" type="email" placeholder="you@gmail.com" required style="font-size:16px;padding:10px">
        </div>
        <button type="submit" class="btn btn-primary">📧 Send me a login code</button>
      </form>
      <div id="cloud-auth-status" class="muted" style="margin-top:10px"></div>
    </div>`;
  } else {
    html += `<div class="card" style="max-width:520px">
      <h3>✉️ Check your email</h3>
      <p class="muted">We sent a 6-digit login code to <strong class="mono">${esc(cloudAuthEmail)}</strong>. Enter it below (also check spam).</p>
      <form id="cloud-code-form" autocomplete="one-time-code">
        <div class="field">
          <label>6-digit code</label>
          <input id="cl-code" type="text" inputmode="numeric" maxlength="10" placeholder="123456" required style="font-size:18px;letter-spacing:4px;padding:10px;text-align:center">
        </div>
        <button type="submit" class="btn btn-primary">✅ Verify & sign in</button>
        <button type="button" class="btn" data-action="cloud-edit-email">✏️ Change email</button>
      </form>
      <div id="cloud-auth-status" class="muted" style="margin-top:10px"></div>
    </div>`;
  }

  document.getElementById('page').innerHTML = html;
  setTopbarActions('');
  return html;
}

async function handleCloudEmailSubmit(e) {
  e.preventDefault();
  const email = document.getElementById('cl-email').value.trim();
  if (!email || email.indexOf('@') < 1) { toast('Enter a valid email', 'error'); return; }
  const status = document.getElementById('cloud-auth-status');
  status.textContent = 'Sending code…';
  const res = await CloudSync.sendLoginCode(email);
  if (res && res.error) {
    status.textContent = '❌ ' + res.error;
    return;
  }
  cloudAuthEmail = email;
  cloudAuthStage = 'code';
  renderSync();
  toast('📧 Code sent to ' + email + ' — check your inbox');
}

async function handleCloudCodeSubmit(e) {
  e.preventDefault();
  const token = document.getElementById('cl-code').value.trim();
  if (!token) { toast('Enter the 6-digit code from your email', 'error'); return; }
  const status = document.getElementById('cloud-auth-status');
  status.textContent = 'Verifying…';
  const res = await CloudSync.verifyLoginCode(cloudAuthEmail, token);
  if (res && res.error) {
    status.textContent = '❌ ' + res.error;
    return;
  }
  cloudAuthStage = 'email';
  await afterCloudLogin(false);
  renderSync();
}

function afterCloudLogin(silent) {
  return CloudSync.getSession().then(function (s) {
    if (!s || !s.user) { updateCloudBadge({ ok: false, reason: 'signed-out' }); return null; }
    cloudSessionEmail = (s.user.email || 'signed in');
    return CloudSync.pullLatest().then(function (res) {
      if (res && res.data) {
        try {
          const localRaw = localStorage.getItem(DB_KEY);
          if (localRaw) localStorage.setItem(DB_KEY + '_backup_lastcloud', localRaw);
          localStorage.setItem(DB_KEY, JSON.stringify(res.data));
        } catch (e) {}
        loadState();
        render();
        cloudLastSync = res.updatedAt || new Date().toISOString();
        if (!silent) toast('☁️ Signed in — your saved shop data loaded');
      } else if (res && res.empty) {
        return doCloudPush(true).then(function () {
          if (!silent) toast("☁️ Signed in — this device's data now saved to your account");
        });
      }
      return true;
    }).then(function () {
      updateCloudBadge({ ok: true });
      CloudSync.subscribe(onCloudUpdate);
      if (currentPage === 'sync') renderSync();
    });
  });
}

function bootApp() {
  // Never lock users out behind a login wall: open immediately in Local Mode and
  // silently attach Cloud Sync in the background if a valid Supabase session exists.
  hideLoginGate();
  updateCloudBadge({ ok: false, reason: 'signed-out' });
  if (!(window.CloudSync && CloudSync.isAvailable())) return;

  withTimeout(CloudSync.getSession(), 5000).then(function (s) {
    if (s && s.user) {
      afterCloudLogin(true);
    } else {
      cloudSessionEmail = null;
      updateCloudBadge({ ok: false, reason: 'signed-out' });
    }
  }).catch(function () {
    cloudSessionEmail = null;
    updateCloudBadge({ ok: false, reason: 'signed-out' });
  });

  CloudSync.onAuth(function () {
    withTimeout(CloudSync.getSession(), 5000).then(function (s) {
      if (s && s.user) {
        afterCloudLogin(true).then(function () { hideLoginGate(); });
      } else {
        cloudSessionEmail = null;
        updateCloudBadge({ ok: false, reason: 'signed-out' });
      }
    }).catch(function () {});
  });
}

/* ---------------- init ---------------- */
let addTab = 'manual';

document.addEventListener('click', handleAction);
document.addEventListener('change', handleChange);
document.addEventListener('submit', handleSubmit);

// Support real drag-and-drop onto Add Stock & Deduct Stock bill dropzones
document.addEventListener('dragover', function (e) {
  const dz = e.target && e.target.closest && e.target.closest('.dropzone');
  if (dz) { e.preventDefault(); dz.style.borderColor = 'var(--primary)'; }
});
document.addEventListener('dragleave', function (e) {
  const dz = e.target && e.target.closest && e.target.closest('.dropzone');
  if (dz) dz.style.borderColor = '';
});
document.addEventListener('drop', function (e) {
  const dz = e.target && e.target.closest && e.target.closest('.dropzone');
  if (!dz) return;
  e.preventDefault();
  dz.style.borderColor = '';
  const f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
  if (f) runBillAnalysis(f, dz.dataset.mode || 'add');
});

// close quick-create sheet by tapping outside the sheet
document.getElementById('quick-sheet').addEventListener('click', function (e) {
  if (e.target === this) closeQuickSheet();
});

let stockQuery = '';

// Restore saved appearance theme
try { applyTheme(localStorage.getItem('stockflow_theme') || 'light'); } catch (e) {}

// Global keyboard shortcuts: Ctrl+K Command Palette, '/' search, 'Escape' close modals
document.addEventListener('keydown', function (e) {
  const shortcutsOn = !window.SF || SF.getFlags().keyboardShortcuts;
  const cmdModal = document.getElementById('modal-cmd');
  const cmdOpen = cmdModal && !cmdModal.hasAttribute('hidden');

  if (shortcutsOn && (e.ctrlKey || e.metaKey) && String(e.key || '').toLowerCase() === 'k') {
    e.preventDefault();
    if (cmdOpen) closeCmdPalette();
    else openCmdPalette();
    return;
  }
  if (cmdOpen) {
    if (e.key === 'Escape') { closeCmdPalette(); return; }
    if (e.key === 'ArrowDown') { e.preventDefault(); cmdSelectedIdx = (cmdSelectedIdx + 1) % Math.max(cmdItemsCache.length, 1); renderCmdList((document.getElementById('cmd-input') || {}).value || ''); return; }
    if (e.key === 'ArrowUp') { e.preventDefault(); cmdSelectedIdx = (cmdSelectedIdx - 1 + Math.max(cmdItemsCache.length, 1)) % Math.max(cmdItemsCache.length, 1); renderCmdList((document.getElementById('cmd-input') || {}).value || ''); return; }
    if (e.key === 'Enter') { e.preventDefault(); runCmdItem(cmdSelectedIdx); return; }
    return;
  }
  if (e.key === 'Escape') {
    closeQuickSheet(); closeBillModal(); closeProductModal(); closeInvoiceModal();
    closePurchaseModal(); closePartyModal(); closeReturnModal(); closeBillFormatModal(); closeTour();
  } else if (shortcutsOn && e.key === '/' && !['INPUT', 'TEXTAREA', 'SELECT'].includes((document.activeElement || {}).tagName)) {
    const s = document.getElementById('stock-search');
    if (s) { e.preventDefault(); s.focus(); }
  }
});

// Wire Command Palette search input & backdrop close
(function () {
  const ci = document.getElementById('cmd-input');
  if (ci) ci.addEventListener('input', function () { cmdSelectedIdx = 0; renderCmdList(ci.value); });
  const cm = document.getElementById('modal-cmd');
  if (cm) cm.addEventListener('click', function (e) { if (e.target === cm) closeCmdPalette(); });
  // Autosave Product Modal drafts on input
  const pf = document.getElementById('product-form');
  if (pf && window.SF) {
    const saveProdDraft = SF.debounce(function () {
      if (editingProductId) return; // only autosave new-product drafts
      SF.saveDraft('product', {
        name: (document.getElementById('pm-name') || {}).value || '',
        sku: (document.getElementById('pm-sku') || {}).value || '',
        category: (document.getElementById('pm-category') || {}).value || '',
        price: (document.getElementById('pm-price') || {}).value || '',
        cost: (document.getElementById('pm-cost') || {}).value || '',
        qty: (document.getElementById('pm-qty') || {}).value || '',
      });
    }, 300);
    pf.addEventListener('input', saveProdDraft);
    pf.addEventListener('submit', function () { SF.clearDraft('product'); });
  }
})();

// Deep-link hash routing (#dashboard, #stock, #add, #deduct, #billing, #transactions, #settings, ...)
if (typeof window !== 'undefined' && window.addEventListener) {
  window.addEventListener('hashchange', function () {
    const h = String(window.location.hash || '').replace(/^#/, '');
    if (h && PAGE_TITLES[h] && h !== currentPage) setPage(h, true);
  });
}

// Support Ctrl+V image paste directly into Bill Scanner on Add / Deduct pages
document.addEventListener('paste', function (e) {
  if (currentPage !== 'add' && currentPage !== 'deduct') return;
  const tag = (document.activeElement || {}).tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA') return;
  const items = e.clipboardData && e.clipboardData.items;
  if (!items) return;
  for (let i = 0; i < items.length; i++) {
    if (items[i].type && items[i].type.indexOf('image/') === 0) {
      const f = items[i].getAsFile();
      if (f) {
        e.preventDefault();
        if (currentPage === 'add' && addTab !== 'bill') { addTab = 'bill'; renderAddStock(); }
        if (currentPage === 'deduct' && deductTab !== 'bill') { deductTab = 'bill'; renderDeduct(); }
        runBillAnalysis(f, currentPage === 'deduct' ? 'deduct' : 'add');
        return;
      }
    }
  }
});

const _initialHash = (typeof window !== 'undefined' && window.location && window.location.hash) ? window.location.hash.replace(/^#/, '') : '';
setPage(PAGE_TITLES[_initialHash] ? _initialHash : 'dashboard', true);
bootApp();
probeServerAiVision();
