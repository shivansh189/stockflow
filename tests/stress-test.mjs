/**
 * StockFlow — Real-World Hardware Catalog, Multi-Format Bill OCR & QR/Barcode Stress Test
 * Tests 25 real industrial hardware SKUs (Bosch, Stanley, Finolex, Havells, Astral, SKF,
 * DeWalt, Makita, 3M, Taparia, WD-40, Loctite, Fluke, ABB, Schneider, Hilti, Asian Paints)
 * across every parser, scanner context, commerce workflow, and SHA-256 audit chain.
 */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

const coreCode = fs.readFileSync(path.join(ROOT, 'core.js'), 'utf8');
const billEngineCode = fs.readFileSync(path.join(ROOT, 'bill-engine.js'), 'utf8');
const appCode = fs.readFileSync(path.join(ROOT, 'app.js'), 'utf8');

const storage = new Map();
const elements = new Map();
function makeEl(id = '') {
  return {
    id, innerHTML: '', textContent: '', value: '', checked: false, hidden: false, style: {}, dataset: {}, children: [],
    classList: {
      _s: new Set(), add(c) { this._s.add(c); }, remove(c) { this._s.delete(c); },
      toggle(c, f) { if (f === undefined) { this._s.has(c) ? this._s.delete(c) : this._s.add(c); } else if (f) this._s.add(c); else this._s.delete(c); },
      contains(c) { return this._s.has(c); },
    },
    setAttribute(k) { if (k === 'hidden') this.hidden = true; },
    removeAttribute(k) { if (k === 'hidden') this.hidden = false; },
    hasAttribute(k) { return k === 'hidden' ? this.hidden : false; },
    addEventListener() {}, appendChild(c) { this.children.push(c); return c; }, remove() {},
    querySelector() { return makeEl(); }, querySelectorAll() { return []; }, focus() {},
  };
}

const sandbox = {
  console, setTimeout, clearTimeout, Date, Math, JSON, URL,
  localStorage: {
    getItem: (k) => (storage.has(k) ? storage.get(k) : null),
    setItem: (k, v) => storage.set(k, String(v)),
    removeItem: (k) => storage.delete(k),
    get length() { return storage.size; },
    key: (i) => Array.from(storage.keys())[i] || null,
  },
  document: {
    getElementById: (id) => { if (id === 'login-gate') return elements.get(id) || null; if (!elements.has(id)) elements.set(id, makeEl(id)); return elements.get(id); },
    createElement: (tag) => makeEl(tag), querySelector: () => makeEl(), querySelectorAll: () => [],
    addEventListener: () => {}, body: makeEl('body'), head: makeEl('head'), documentElement: makeEl('html'),
  },
  window: {
    confirm: () => true, prompt: () => 'Industrial', scrollTo: () => {}, print: () => {}, addEventListener: () => {},
    location: { origin: 'https://stockflow-eight-puce.vercel.app', pathname: '/', hash: '', protocol: 'https:' },
    history: { pushState: () => {} },
    CloudSync: { isAvailable: () => true, getSession: () => new Promise(() => {}), onAuth: () => () => {} },
  },
  navigator: {},
};
sandbox.window.window = sandbox.window;
sandbox.window.document = sandbox.document;
sandbox.window.localStorage = sandbox.localStorage;
sandbox.CloudSync = sandbox.window.CloudSync;
sandbox.location = sandbox.window.location;
sandbox.history = sandbox.window.history;
sandbox.confirm = sandbox.window.confirm;

vm.createContext(sandbox);
vm.runInContext(coreCode, sandbox);
sandbox.SF = sandbox.window.SF;
vm.runInContext(billEngineCode, sandbox);
sandbox.BillEngine = sandbox.window.BillEngine;
vm.runInContext(appCode, sandbox);

const state = vm.runInContext('state', sandbox);
state.products = [];
state.transactions = [];
state.serials = [];

// =========================================================================
// 1. REAL-WORLD 25-ITEM HARDWARE CATALOG CSV IMPORT
// =========================================================================
const hardwareCsv = [
  'SKU,Product Name,Category,Quantity,MRP,Cost,Brand,Barcode',
  '06019G8201,Bosch GSR 185-Li Cordless Drill Driver 18V,Power Tools,8,9800,7400,Bosch,3165140998201',
  '0601388100,Bosch GWS 600 Angle Grinder 100mm,Power Tools,14,3650,2750,Bosch,3165140388100',
  'STMT72794-8,Stanley 1/2" & 1/4" Drive Socket Set 75pc,Hand Tools,6,6950,5100,Stanley,3253560727948',
  '0-33-158,Stanley PowerLock Tape Measure 5m,Hand Tools,35,540,360,Stanley,3253560033158',
  'FRLS1.5SQ90,Finolex 1.5 Sq.mm FRLS Wire 90m Coil,Electrical,24,1950,1520,Finolex,8904012015090',
  'FIN-3CORE-2.5,Finolex 3 Core 2.5 Sq.mm Cable 100m,Electrical,11,7200,5650,Finolex,8904012032500',
  'DHMCSPDF04,Havells 4-Way SPN Distribution Board,Switchgear,9,3100,2320,Havells,8901762104004',
  'AHMIPPH063,Havells 4P 63A 30mA RCCB Breaker,Switchgear,7,4450,3380,Havells,8901762463030',
  'AST-CPVC-SCH80-1,Astral CPVC Sch80 Pipe 1-inch 3m,Plumbing,42,740,540,Astral,8904099080010',
  'AST-SC-500,Astral CPVC Solvent Cement 500ml Tin,Plumbing,19,640,460,Astral,8904099005001',
  '6205-2RS1,SKF Deep Groove Ball Bearing 25x52x15mm,Bearings,50,480,320,SKF,7316577006205',
  'SY-506,SKF Cast Iron Pillow Block Housing,Bearings,12,1580,1150,SKF,7316577000506',
  'DCD771C2,DeWalt 20V MAX Cordless Drill Kit,Power Tools,5,11200,8500,DeWalt,885911322454',
  'HR2470,Makita 24mm SDS-Plus Rotary Hammer,Power Tools,4,13400,10100,Makita,088381081528',
  '3M-S33PLUS,3M Scotch Super 33+ Electrical Tape,Electrical,65,245,165,3M,054007061328',
  'TAP-1408N,Taparia 1408N Insulated Wire Stripper,Hand Tools,28,390,260,Taparia,8904041014081',
  'WD40-420ML,WD-40 Multi-Use Lubricant Spray 420ml,Chemicals,32,450,310,WD-40,079567420001',
  'LOC-243-50,Loctite 243 Threadlocker Blue 50ml,Chemicals,16,680,490,Loctite,079340243507',
  'FLK-117,Fluke 117 True-RMS Digital Multimeter,Instruments,3,18900,14800,Fluke,095969417117',
  'AP-TE-10L,Asian Paints Tractor Emulsion White 10L,Paints,15,1650,1280,Asian Paints,8901234101005',
  'DRF-101-5L,Dr. Fixit 101 LW+ Waterproofing 5L,Chemicals,21,820,610,Pidilite,8901860101050',
  'ABB-MCB32C,ABB 32A C-Curve Single Pole MCB,Switchgear,44,310,215,ABB,4016779523202',
  'SCH-A9-16A,Schneider Acti9 16A MCB Breaker,Switchgear,38,295,205,Schneider,3606480081163',
  'DIN933-M8X40,Hex Bolt M8x40 SS304 DIN933 (Box 100),Fasteners,27,520,350,Unbrako,8904111080401',
  'HIL-TE2M,Hilti TE 2-M Rotary Hammer 650W,Power Tools,2,16500,12900,Hilti,7613023100021',
].join('\n');

const csvRows = sandbox.parseCsvRows(hardwareCsv);
const mappedCatalog = sandbox.mapSheetRows(csvRows);
assert.equal(mappedCatalog.length, 25, `Expected 25 real hardware items, got ${mappedCatalog.length}`);

const initBatch = 'b-catalog-init';
for (const item of mappedCatalog) {
  const res = sandbox.addStockEntry({
    name: item.name, sku: item.sku, category: item.category, unitPrice: item.price,
    costPrice: item.costPrice, brand: item.brand, barcode: item.barcode,
    quantity: item.qty, source: 'bill', note: 'Initial real hardware catalog', batchId: initBatch,
  });
  assert.equal(res.ok, true, `Failed to import ${item.sku}`);
}
assert.equal(state.products.length, 25, 'All 25 hardware items must exist in stock');
console.log('[PASS] 1. Imported ALL 25 real hardware catalog entries (Bosch/Stanley/Finolex/Havells/Astral/SKF/DeWalt/Makita/3M/Fluke/Hilti)');

// =========================================================================
// 2. TEST EVERY SINGLE ONE OF THE 25 ENTRIES: ADD, DEDUCT, NEGATIVE GUARD & SORT
// =========================================================================
for (const p of state.products) {
  const orig = p.quantity;
  assert.equal(sandbox.addStockEntry({ productId: p.id, name: p.name, quantity: 5, source: 'manual', note: 'Stress +5' }).ok, true);
  assert.equal(p.quantity, orig + 5);
  assert.equal(sandbox.deductStockEntry({ productId: p.id, quantity: 3, reason: 'Sale', source: 'manual' }).ok, true);
  assert.equal(p.quantity, orig + 2);
  // Negative guard MUST block deducting more than stock
  assert.equal(sandbox.deductStockEntry({ productId: p.id, quantity: p.quantity + 100, reason: 'Test' }).ok, false);
  assert.equal(p.quantity, orig + 2);
}
vm.runInContext("stockSort = 'qty_asc'", sandbox);
const sorted25 = sandbox.getFilteredSortedStock('');
assert.equal(sorted25.length, 25);
for (let i = 1; i < sorted25.length; i++) assert.ok(sorted25[i - 1].quantity <= sorted25[i].quantity);
console.log('[PASS] 2. Stress-tested EVERY SINGLE ONE of the 25 hardware entries (+5, -3, negative guard & qty_asc sort)');

// =========================================================================
// 3. REAL-WORLD INDIAN HARDWARE GST TAX INVOICE (WITH HSN TAX BREAKDOWN FOOTER!)
// =========================================================================
const balajiGstInvoice = [
  'TAX INVOICE',
  'SHREE BALAJI HARDWARE & BUILDING SUPPLIES',
  'GSTIN: 27AABCS1429B1ZX   Invoice No: SB/2026-27/0512   Date: 28-12-2026',
  '1   PPC Cement (50kg Bag)     20 Bag    305.00    6,100.00',
  '2   CPVC Pipe (1", 3m)        12 Pcs    186.00    2,232.00',
  '3   Enamel Paint (White 4L)    2 Tin    980.00    1,960.00',
  '4   Door Hinge (4 inch)       24 Pcs     38.00      912.00',
  '5   Wood Screw (1.5 inch)      5 Box     72.00      360.00',
  'TOTAL                                            13,445.52',
  'Total Taxable Value : 11,564.00',
  'Add: CGST (9%)      :  1,040.76',
  'Add: SGST (9%)      :  1,040.76',
  'Invoice Total Amount: 13,445.52',
  'Amount in Words: Thirteen Thousand Four Hundred Forty-Five Only',
  'Tax Amount Breakdown (HSN-wise):',
  '2523       6,100.00          549.00     549.00     1,098.00',
  '3917       2,232.00          200.88     200.88       401.76',
  'Bank Details: HDFC Bank | A/C No: 50200012345678 | IFSC: HDFC0001234',
  'Terms & Conditions: Goods once sold will not be taken back.',
].join('\n');

const balajiItems = sandbox.parseBillItems(balajiGstInvoice);
assert.equal(balajiItems.length, 5, `Expected 5 Balaji GST items (must stop before HSN breakdown & bank details!), got ${JSON.stringify(balajiItems)}`);
assert.deepEqual(Array.from(balajiItems.map(i => i.qty)), [20, 12, 2, 24, 5], `Wrong Balaji qtys: ${JSON.stringify(balajiItems)}`);
console.log('[PASS] 3. Real-world Indian Hardware GST Invoice (5/5 items exact, HSN breakdown & bank details cleanly stopped)');

// =========================================================================
// 4. REAL-WORLD US HARDWARE RECEIPT (MIXED $ / 2 x / 3 pcs / 2-LINE @)
// =========================================================================
const usHardwareReceipt = [
  'THE HARDWARE DEPOT #4109',
  'Date: 12/31/2026   Cashier: #14',
  '2 x WD-40 Multi-Use Lubricant Spray 420ml   $900.00',
  '3 pcs Stanley PowerLock Tape Measure 5m   $1620.00',
  'Loctite 243 Threadlocker Blue 50ml',
  '4 bottle @ $680.00   $2720.00',
  'SUBTOTAL        $5240.00',
  'SALES TAX 8.25%  $432.30',
  'TOTAL           $5672.30',
  'VISA TEND       $5672.30',
  'CHANGE DUE         $0.00',
].join('\n');

const usItems = sandbox.parseBillItems(usHardwareReceipt);
assert.equal(usItems.length, 3, `Expected 3 US receipt items, got ${JSON.stringify(usItems)}`);
assert.deepEqual(Array.from(usItems.map(i => i.qty)), [2, 3, 4], `Wrong US receipt qtys: ${JSON.stringify(usItems)}`);
const usMatched = sandbox.matchExistingProducts(usItems);
assert.deepEqual(Array.from(usMatched.map(m => state.products.find(p => p.id === m.productMatch)?.sku)), ['WD40-420ML', '0-33-158', 'LOC-243-50']);
console.log('[PASS] 4. Real-world US Hardware Receipt (3/3 items exact & auto-matched to WD40-420ML, 0-33-158, LOC-243-50)');

// =========================================================================
// 5. REAL-WORLD HEADERLESS WHOLESALE PRICE/STOCK SHEET (2D POSITIONS)
// =========================================================================
const headerlessSheet = [
  [{ x: 30, s: 'SAP-0208HB' }, { x: 130, s: '85443000' }, { x: 240, s: 'Finolex' }, { x: 305, s: '1.5' }, { x: 340, s: 'Sq.mm' }, { x: 390, s: 'FRLS' }, { x: 430, s: 'Wire' }, { x: 600, s: '1950.00' }, { x: 700, s: '1520.00' }, { x: 800, s: '12' }],
  [{ x: 30, s: 'SAP-0412CC' }, { x: 130, s: '84821011' }, { x: 240, s: 'SKF' }, { x: 280, s: 'Deep' }, { x: 325, s: 'Groove' }, { x: 380, s: 'Ball' }, { x: 420, s: 'Bearing' }, { x: 600, s: '480.00' }, { x: 700, s: '320.00' }, { x: 800, s: '30' }],
  [{ x: 30, s: 'SAP-0991PT' }, { x: 130, s: '84672100' }, { x: 240, s: 'Bosch' }, { x: 295, s: 'GWS' }, { x: 335, s: '600' }, { x: 375, s: 'Angle' }, { x: 420, s: 'Grinder' }, { x: 600, s: '3650.00' }, { x: 700, s: '2750.00' }, { x: 800, s: '5' }],
];
const plItems = sandbox.parseBillRows(headerlessSheet);
assert.equal(plItems.length, 3, `Expected 3 headerless sheet items, got ${JSON.stringify(plItems)}`);
assert.deepEqual(Array.from(plItems.map(i => i.qty)), [12, 30, 5]);
assert.deepEqual(Array.from(plItems.map(i => i.price)), [1950, 480, 3650]);
console.log('[PASS] 5. Real-world Headerless Wholesale Sheet (HSN/PartNo stripped, exact Qty 12/30/5 & MRP 1950/480/3650)');

// =========================================================================
// 6. REAL-WORLD MESSY EXCEL SHEET (BANNER ROWS + BLANK ROWS + INDIAN COMMAS + "10 NOS")
// =========================================================================
const messyExcelRows = [
  ['APEX INDUSTRIAL HARDWARE - QUARTERLY STOCK SHEET'],
  ['Generated: 31-Dec-2026', '', '', 'Branch: Pune MIDC'],
  ['', '', '', ''],
  ['Sr', 'Part No', 'Item Description', 'Qty', 'MRP (INR)', 'Rate'],
  ['1', '06019G8201', 'Bosch GSR 185-Li Cordless Drill Driver 18V', '10 NOS', '₹9,800.00', '7,400.00'],
  ['2', 'DHMCSPDF04', 'Havells 4-Way SPN Distribution Board', '6 PCS', '₹3,100.00', '2,320.00'],
  ['3', 'FLK-117', 'Fluke 117 True-RMS Digital Multimeter', '2 UNITS', '₹18,900.00', '14,800.00'],
  ['', '', 'Grand Total', '18', '₹31,800.00', ''],
];
const messyItems = sandbox.mapSheetRows(messyExcelRows);
assert.equal(messyItems.length, 3, `Expected 3 messy Excel items, got ${JSON.stringify(messyItems)}`);
assert.deepEqual(Array.from(messyItems.map(i => i.qty)), [10, 6, 2]);
assert.deepEqual(Array.from(messyItems.map(i => i.price)), [9800, 3100, 18900]);
console.log('[PASS] 6. Real-world Messy Excel Sheet (banner rows, "10 NOS", Indian ₹ commas & Grand Total skipped)');

// =========================================================================
// 7. REAL-WORLD QR & BARCODE SCANNER STRESS TEST (ALL 6 PAYLOAD TYPES + NEW BARCODE ASSIGN)
// =========================================================================
const boschGrinder = state.products.find(p => p.sku === '0601388100');
state.serials.push({ id: 'sn-gws1', productId: boschGrinder.id, serialNumber: 'BSH-GWS-9901', status: 'in_stock' });

assert.equal(sandbox.findScanProduct('0601388100')?.sku, '0601388100', 'Plain numeric SKU scan failed');
assert.equal(sandbox.findScanProduct('3253560727948')?.sku, 'STMT72794-8', 'EAN-13 barcode scan failed');
assert.equal(sandbox.findScanProduct('STMT727948')?.sku, 'STMT72794-8', 'Hyphenless SKU scan failed');
assert.equal(sandbox.findScanProduct('{"sku":"6205-2RS1","qty":3}')?.sku, '6205-2RS1', 'JSON QR payload failed');
assert.equal(sandbox.extractScanCode('{"sku":"6205-2RS1","qty":3}').qty, 3, 'JSON QR qty extraction failed');
assert.equal(sandbox.findScanProduct('https://hardware.example.com/item/AST-SC-500?qty=2')?.sku, 'AST-SC-500', 'URL QR payload failed');
assert.equal(sandbox.findScanProduct('PART: FIN-3CORE-2.5')?.sku, 'FIN-3CORE-2.5', 'Labeled PART: QR payload failed');
assert.equal(sandbox.findScanProduct('BSH-GWS-9901')?.sku, '0601388100', 'Serial number QR lookup failed');

// Regression test: assigning a BRAND-NEW unseen barcode in 'barcode' context MUST succeed!
sandbox.openScanModal('barcode');
sandbox.onScanCode('8909998887776');
assert.equal(sandbox.document.getElementById('pm-barcode').value, '8909998887776', 'Assigning new barcode failed!');
console.log('[PASS] 7. QR & Barcode Scanner (Plain SKU, EAN-13, Hyphenless, JSON QR, URL QR, PART: label, Serial, New Barcode Assign): 8/8 PASS');

// =========================================================================
// 8. FULL SHA-256 TAMPER-EVIDENT AUDIT CHAIN ACROSS ALL 75+ STRESS TRANSACTIONS
// =========================================================================
const audit = await sandbox.SF.verifyAuditChain(state.transactions);
assert.equal(audit.ok, true, `75-tx audit chain failed: ${audit.message}`);
assert.equal(audit.checked, 75, `Expected 75 signed audit entries (25 init + 25 add + 25 deduct), got ${audit.checked}`);

// Simulate tampering with transaction #40 and confirm instant cryptographic detection!
state.transactions[40].quantity += 1;
const tampered = await sandbox.SF.verifyAuditChain(state.transactions);
assert.equal(tampered.ok, false, 'Tampering in 75-tx chain MUST be caught!');
console.log(`[PASS] 8. SHA-256 Tamper-Evident Audit Chain verified across ALL 75 hardware transactions (intact PASS, tamper CAUGHT!)`);

// =========================================================================
// 9. COMPLEX 2-PAGE TALLY GST PDF (20-ROW HEADER + 2-LINE WRAPPED HEADER +
//    MIXED FONT HEIGHTS / BASELINE DRIFT + WRAPPED NAMES + PAGE 2 INHERITANCE + HSN FOOTER)
// =========================================================================
function pdfItem(str, x, y, h = 10, w = null) {
  return { str, width: w ?? Math.max(str.length * h * 0.52, 8), height: h, transform: [h, 0, 0, h, x, y] };
}
const p1Items = [
  // 20 rows of Tally seller/buyer/dispatch metadata BEFORE table header (old parser gave up at row 15!)
  pdfItem('TAX INVOICE', 240, 810, 14),
  pdfItem('SHARMA INDUSTRIAL HARDWARE PVT LTD', 40, 790, 12),
  pdfItem('Plot 44, MIDC Industrial Estate, Bhosari, Pune - 411026', 40, 775, 9),
  pdfItem('GSTIN/UIN: 27AABCS1429B1ZX', 40, 762, 9),
  pdfItem('State Name: Maharashtra, Code: 27', 40, 750, 9),
  pdfItem('Invoice No: SIH/26-27/1842', 360, 790, 9),
  pdfItem('Dated: 31-Dec-2026', 360, 775, 9),
  pdfItem('Delivery Note: DN-8841', 360, 762, 9),
  pdfItem('Mode/Terms of Payment: 30 Days Credit', 360, 750, 9),
  pdfItem('Consignee (Ship to):', 40, 730, 9),
  pdfItem('APEX CONSTRUCTION & MEP CONTRACTORS', 40, 718, 10),
  pdfItem('Site 12, Hinjewadi Phase 2, Pune', 40, 706, 9),
  pdfItem('GSTIN/UIN: 27AADCA9921K1Z8', 40, 694, 9),
  pdfItem('Buyer (Bill to):', 40, 676, 9),
  pdfItem('APEX CONSTRUCTION & MEP CONTRACTORS', 40, 664, 10),
  pdfItem('Head Office, Baner Road, Pune', 40, 652, 9),
  pdfItem('Buyer Order No: PO-2026-991', 360, 718, 9),
  pdfItem('Dispatch Doc No: LR-55401', 360, 706, 9),
  pdfItem('Dispatched through: VRL Logistics', 360, 694, 9),
  pdfItem('Destination: Pune', 360, 682, 9),
  // Row 21 & 22: 2-LINE WRAPPED TABLE HEADER!
  pdfItem('Sr.', 32, 628, 9), pdfItem('Description of', 68, 628, 9), pdfItem('HSN/', 285, 628, 9),
  pdfItem('Qty', 345, 628, 9), pdfItem('Rate', 395, 628, 9), pdfItem('Taxable', 450, 628, 9),
  pdfItem('GST', 505, 628, 9), pdfItem('Total', 540, 628, 9),
  pdfItem('No.', 32, 616, 9), pdfItem('Goods', 68, 616, 9), pdfItem('SAC', 285, 616, 9),
  pdfItem('(Nos)', 345, 616, 9), pdfItem('(Rs)', 395, 616, 9), pdfItem('Amt', 450, 616, 9),
  pdfItem('%', 505, 616, 9), pdfItem('Amt', 540, 616, 9),
  // Item 1: mixed font height + 5pt baseline shift + wrapped 2nd line!
  pdfItem('1', 34, 592, 9),
  pdfItem('Bosch GWS 600 Angle Grinder', 68, 594, 11),
  pdfItem('84672100', 285, 590, 9),
  pdfItem('4 Nos', 345, 591, 10),
  pdfItem('2,750.00', 395, 590, 10),
  pdfItem('11,000.00', 450, 590, 10),
  pdfItem('18%', 505, 591, 9),
  pdfItem('12,980.00', 540, 590, 10),
  pdfItem('100mm 670W Heavy Duty', 68, 577, 9),
  // Item 2: long name reaching close to HSN column!
  pdfItem('2', 34, 554, 9),
  pdfItem('Finolex 1.5 Sq.mm FRLS Wire 90m Coil', 68, 555, 10, 200),
  pdfItem('85443000', 285, 554, 9),
  pdfItem('10', 345, 554, 10),
  pdfItem('1,520.00', 395, 554, 10),
  pdfItem('15,200.00', 450, 554, 10),
  pdfItem('18%', 505, 554, 9),
  pdfItem('17,936.00', 540, 554, 10),
  // Item 3: 4-digit rate (1250) to verify HSN filter never drops 4-digit prices!
  pdfItem('3', 34, 530, 9),
  pdfItem('Astral CPVC Sch80 Pipe 1-inch 3m', 68, 531, 10),
  pdfItem('39172390', 285, 530, 9),
  pdfItem('12', 345, 530, 10),
  pdfItem('540.00', 395, 530, 10),
  pdfItem('6,480.00', 450, 530, 10),
  pdfItem('18%', 505, 530, 9),
  pdfItem('7,646.40', 540, 530, 10),
];

// Page 2: NO repeated table header! Inherits Page 1 column spans, then has HSN Tax Summary footer!
const p2Items = [
  pdfItem('SHARMA INDUSTRIAL HARDWARE PVT LTD — Page 2 of 2', 40, 800, 9),
  pdfItem('4', 34, 760, 9),
  pdfItem('SKF Deep Groove Ball Bearing 25x52x15mm', 68, 761, 10, 205),
  pdfItem('84821011', 285, 760, 9),
  pdfItem('25', 345, 760, 10),
  pdfItem('320.00', 395, 760, 10),
  pdfItem('8,000.00', 450, 760, 10),
  pdfItem('18%', 505, 760, 9),
  pdfItem('9,440.00', 540, 760, 10),
  pdfItem('5', 34, 736, 9),
  pdfItem('Fluke 117 True-RMS Digital Multimeter', 68, 737, 10, 200),
  pdfItem('90303100', 285, 736, 9),
  pdfItem('2', 345, 736, 10),
  pdfItem('14,800.00', 395, 736, 10),
  pdfItem('29,600.00', 450, 736, 10),
  pdfItem('18%', 505, 736, 9),
  pdfItem('34,928.00', 540, 736, 10),
  // Footer + HSN Summary MUST stop cleanly!
  pdfItem('Sub Total', 350, 700, 10), pdfItem('70,280.00', 450, 700, 10), pdfItem('82,930.40', 540, 700, 10),
  pdfItem('HSN/SAC Summary', 40, 670, 10),
  pdfItem('84672100', 40, 654, 9), pdfItem('11,000.00', 180, 654, 9), pdfItem('1,980.00', 300, 654, 9),
  pdfItem('85443000', 40, 640, 9), pdfItem('15,200.00', 180, 640, 9), pdfItem('2,736.00', 300, 640, 9),
];

const rowsP1 = sandbox.BillEngine.pdfTextContentToRows({ items: p1Items });
const resP1 = sandbox.BillEngine.extractItemsFromPageRows(rowsP1, null);
assert.ok(resP1.structure, 'Must detect 2-line Tally table header even after 20 metadata rows!');
const rowsP2 = sandbox.BillEngine.pdfTextContentToRows({ items: p2Items });
const resP2 = sandbox.BillEngine.extractItemsFromPageRows(rowsP2, resP1.structure);
const allTallyItems = [...resP1.items, ...resP2.items];

assert.equal(allTallyItems.length, 5, `Expected 5 Tally multi-page PDF items, got ${JSON.stringify(allTallyItems)}`);
assert.ok(allTallyItems[0].name.includes('Bosch GWS 600 Angle Grinder') && allTallyItems[0].name.includes('100mm'), `Wrapped line 1 missing: ${allTallyItems[0].name}`);
assert.deepEqual(Array.from(allTallyItems.map(i => i.qty)), [4, 10, 12, 25, 2], `Wrong Tally PDF qtys: ${JSON.stringify(allTallyItems)}`);
assert.deepEqual(Array.from(allTallyItems.map(i => i.price)), [2750, 1520, 540, 320, 14800], `Wrong Tally PDF rates: ${JSON.stringify(allTallyItems)}`);
const tallyMatched = sandbox.matchExistingProducts(allTallyItems);
assert.deepEqual(
  Array.from(tallyMatched.map(m => state.products.find(p => p.id === m.productMatch)?.sku)),
  ['0601388100', 'FRLS1.5SQ90', 'AST-CPVC-SCH80-1', '6205-2RS1', 'FLK-117'],
  'All 5 Tally PDF items must auto-match to exact real hardware SKUs!'
);
console.log('[PASS] 9. Complex 2-Page Tally GST PDF (20-row header, 2-line wrapped header, baseline drift, wrapped names, Page 2 inheritance & HSN footer cutoff): 5/5 EXACT!');

// =========================================================================
// 10. WHATSAPP / QUICK TEXT ORDER PARSER (CASUAL SINGLE-LINE & MULTI-LINE)
// =========================================================================
const waSingle = '5 WD-40 Multi-Use Lubricant Spray 420ml @ 450, 2x Bosch GWS 600 Angle Grinder @ 3650, 10 pcs Finolex 1.5 Sq.mm FRLS Wire 90m Coil';
const waItems = sandbox.BillEngine.parseQuickTextOrder(waSingle);
assert.equal(waItems.length, 3, `Expected 3 WhatsApp order items, got ${JSON.stringify(waItems)}`);
assert.deepEqual(Array.from(waItems.map(i => i.qty)), [5, 2, 10]);
assert.deepEqual(Array.from(waItems.map(i => i.price)), [450, 3650, 0]);
const waMatched = sandbox.matchExistingProducts(waItems);
assert.deepEqual(
  Array.from(waMatched.map(m => state.products.find(p => p.id === m.productMatch)?.sku)),
  ['WD40-420ML', '0601388100', 'FRLS1.5SQ90']
);
console.log('[PASS] 10. WhatsApp / Quick Text Order Parser (3/3 items parsed with qty & @price and auto-matched to SKUs!)');

// =========================================================================
// 11. ZERO FALSE-POSITIVE FILTERING (REAL PRODUCTS CONTAINING "GST", "TOTAL",
//     "ROUND", "PACKING", "BALANCE", "MOBILE", "ONLINE" MUST NEVER BE DELETED!)
// =========================================================================
const trickyProductBill = [
  'SHARMA TOOLS & SPARES',
  'Invoice No: STS/991   Date: 31-12-2026',
  '1   Bosch GST 650 Jigsaw               2 Pcs    5400.00   10800.00',
  '2   Round Head Brass Screw M6         10 Box     120.00    1200.00',
  '3   Packing Tape 2 inch Brown         24 Nos      45.00    1080.00',
  '4   Total Quartz 9000 Engine Oil 4L    4 Can    1850.00    7400.00',
  '5   Wheel Balance Weight 50g          15 Pkt      85.00    1275.00',
  '6   Mobile Holder Bike Mount           6 Pcs     290.00    1740.00',
  '7   Online UPS 1KVA APC                2 Nos    7200.00   14400.00',
  'Sub Total                                                 37895.00',
  'CGST (9%)                                                  3410.55',
  'SGST (9%)                                                  3410.55',
  'GST (18%)                                                  6821.10',
  'Round Off                                                    -0.10',
  'Grand Total                                               44716.00',
].join('\n');
const trickyItems = sandbox.parseBillItems(trickyProductBill).filter(it => !vm.runInContext('BILL_SKIP_RE', sandbox).test(it.name));
assert.equal(trickyItems.length, 7, `All 7 tricky hardware products MUST survive! Got: ${JSON.stringify(trickyItems)}`);
assert.deepEqual(Array.from(trickyItems.map(i => i.qty)), [2, 10, 24, 4, 15, 6, 2]);
console.log('[PASS] 11. Zero False-Positive Survival (Bosch GST 650, Round Head Screw, Packing Tape, Total Quartz Oil, Wheel Balance Weight, Mobile Holder, Online UPS: 7/7 KEPT, 6/6 tax/footer DROPPED!)');

// =========================================================================
// 12. OCR DIGIT-CONFUSION REPAIR + TRADE DISCOUNT + GST MATH + EUROPEAN DECIMALS
// =========================================================================
const noisyOcrBoxes = [
  // Header
  { s: 'Sr', x0: 20, x1: 40, y0: 10, y1: 24 },
  { s: 'Description', x0: 60, x1: 250, y0: 10, y1: 24 },
  { s: 'Qty', x0: 300, x1: 340, y0: 10, y1: 24 },
  { s: 'Rate', x0: 370, x1: 430, y0: 10, y1: 24 },
  { s: 'Disc', x0: 455, x1: 495, y0: 10, y1: 24 },
  { s: 'Taxable', x0: 520, x1: 590, y0: 10, y1: 24 },
  { s: 'GST', x0: 615, x1: 650, y0: 10, y1: 24 },
  { s: 'Total', x0: 680, x1: 750, y0: 10, y1: 24 },
  // Row 1: OCR "l2" -> 12, "54O.OO" -> 540, 10% trade discount + 18% GST!
  { s: '1', x0: 20, x1: 35, y0: 42, y1: 56 },
  { s: 'Astral CPVC Sch80 Pipe 1-inch', x0: 60, x1: 260, y0: 42, y1: 56 },
  { s: 'l2', x0: 305, x1: 330, y0: 42, y1: 56 },
  { s: '54O.OO', x0: 372, x1: 430, y0: 42, y1: 56 },
  { s: '10%', x0: 460, x1: 490, y0: 42, y1: 56 },
  { s: '5,832.00', x0: 522, x1: 590, y0: 42, y1: 56 },
  { s: '18%', x0: 618, x1: 648, y0: 42, y1: 56 },
  { s: '6,881.76', x0: 682, x1: 750, y0: 42, y1: 56 },
  // Row 2: European decimal comma + OCR "I" -> "1250.50"
  { s: '2', x0: 20, x1: 35, y0: 76, y1: 90 },
  { s: 'Stanley Socket Set 75pc', x0: 60, x1: 240, y0: 76, y1: 90 },
  { s: '4', x0: 305, x1: 325, y0: 76, y1: 90 },
  { s: 'I.250,50', x0: 372, x1: 435, y0: 76, y1: 90 },
  { s: '0%', x0: 460, x1: 485, y0: 76, y1: 90 },
  { s: '5.002,00', x0: 522, x1: 590, y0: 76, y1: 90 },
  { s: '0%', x0: 618, x1: 645, y0: 76, y1: 90 },
  { s: '5.002,00', x0: 682, x1: 750, y0: 76, y1: 90 },
  // Row 3: Missing Qty column (blank!) -> MUST deduce exact Qty = 8000 / 320 = 25!
  { s: '3', x0: 20, x1: 35, y0: 110, y1: 124 },
  { s: 'SKF Deep Groove Ball Bearing', x0: 60, x1: 260, y0: 110, y1: 124 },
  { s: '320.00', x0: 372, x1: 430, y0: 110, y1: 124 },
  { s: '8,000.00', x0: 522, x1: 590, y0: 110, y1: 124 },
  { s: '18%', x0: 618, x1: 648, y0: 110, y1: 124 },
  { s: '9,440.00', x0: 682, x1: 750, y0: 110, y1: 124 },
];
const ocrRows12 = sandbox.BillEngine.clusterBoxesToRows(noisyOcrBoxes, true);
const ocrRes12 = sandbox.BillEngine.extractItemsFromPageRows(ocrRows12, null);
assert.equal(ocrRes12.items.length, 3, `Expected 3 repaired OCR items, got ${JSON.stringify(ocrRes12.items)}`);
assert.deepEqual(Array.from(ocrRes12.items.map(i => i.qty)), [12, 4, 25]);
assert.deepEqual(Array.from(ocrRes12.items.map(i => i.price)), [540, 1250.5, 320]);
assert.deepEqual(Array.from(ocrRes12.items.map(i => i.confidence)), ['high', 'high', 'high']);
console.log('[PASS] 12. OCR Digit Repair (l2->12, 54O.OO->540), Trade Disc% + GST Math, European Decimals & Missing-Qty Deduction: 3/3 HIGH CONFIDENCE!');

// =========================================================================
// 13. SPEC-GUARDED OCR-TYPO FUZZY MATCHER (TOLERATES TYPOS, BLOCKS WRONG SPECS!)
// =========================================================================
const fuzzyTests = sandbox.matchExistingProducts([
  { name: 'B0sch GWS 600 Ang1e Grlnder 100mm', qty: 2, price: 3650 },
  { name: 'Finolx 1.5 Sq.mm FRLS Wre 90m', qty: 5, price: 1950 },
  { name: 'Astral CPVC Sch80 Pipe 2-inch 3m', qty: 6, price: 1100 }, // 2-inch MUST NOT match 1-inch!
  { name: 'ABB 16A C-Curve Single Pole MCB', qty: 10, price: 280 }, // 16A MUST NOT match ABB 32A!
]);
assert.equal(state.products.find(p => p.id === fuzzyTests[0].productMatch)?.sku, '0601388100', 'OCR typos on Bosch Grinder MUST match!');
assert.equal(state.products.find(p => p.id === fuzzyTests[1].productMatch)?.sku, 'FRLS1.5SQ90', 'OCR typos on Finolex Wire MUST match!');
assert.notEqual(state.products.find(p => p.id === fuzzyTests[2].productMatch)?.sku, 'AST-CPVC-SCH80-1', 'Spec guard MUST block 2-inch matching 1-inch!');
assert.notEqual(state.products.find(p => p.id === fuzzyTests[3].productMatch)?.sku, 'ABB-MCB32C', 'Spec guard MUST block 16A matching 32A!');
console.log('[PASS] 13. Spec-Guarded OCR-Fuzzy Matcher (fixes B0sch/Grlnder/Finolx typos, blocks 2in->1in & 16A->32A mismatches!)');

// =========================================================================
// 14. HINGLISH + DEVANAGARI NUMERALS + PIPE + PARENTHESIZED QUICK TEXT ORDERS
// =========================================================================
const hinglishOrder = [
  '५ nag WD-40 Multi-Use Lubricant Spray 420ml @ 450',
  'Qty: 4 | Bosch GWS 600 Angle Grinder | Rs 3650',
  '1) Stanley PowerLock Tape Measure 5m (8 pcs) Rs.540',
  '3 peti Hex Bolt M8x40 SS304 = 1560',
].join('\n');
const hiItems = sandbox.BillEngine.parseQuickTextOrder(hinglishOrder);
assert.equal(hiItems.length, 4, `Expected 4 Hinglish/Devanagari items, got ${JSON.stringify(hiItems)}`);
assert.deepEqual(Array.from(hiItems.map(i => i.qty)), [5, 4, 8, 3]);
assert.deepEqual(Array.from(hiItems.map(i => i.price)), [450, 3650, 540, 520]);
console.log('[PASS] 14. Hinglish/Devanagari/Pipe/Paren Orders (५ nag, Qty|Item|Rs, (8 pcs), 3 peti = 1560 -> unit 520): 4/4 EXACT!');

// =========================================================================
// 15. UNIVERSAL QR/BARCODE (GS1-128, UPC-A<->EAN-13 ZERO PREFIX, KV QR, PURCHASE
//     SCAN, INVENTORY SCAN, QTY PRE-FILL) + 25-ROW BANNER TALLY EXCEL EXPORT
// =========================================================================
assert.equal(sandbox.findScanProduct('(01)08904012015090(30)10')?.sku, 'FRLS1.5SQ90', 'GS1-128 (01) GTIN scan failed');
assert.equal(sandbox.extractScanCode('(01)08904012015090(30)10').qty, 10, 'GS1-128 (30) qty extraction failed');
assert.equal(sandbox.findScanProduct('0079567420001')?.sku, 'WD40-420ML', 'UPC-A/EAN-13 leading-zero match failed');
assert.equal(sandbox.findScanProduct('Product: Bosch Grinder\nSKU: 0601388100\nQty: 6')?.sku, '0601388100', 'Multi-line KV QR failed');
assert.equal(sandbox.extractScanCode('Product: Bosch Grinder\nSKU: 0601388100\nQty: 6').qty, 6, 'Multi-line KV QR qty failed');
assert.equal(sandbox.findScanProduct('{"name":"Fluke 117 True-RMS Digital Multimeter","qty":2}')?.sku, 'FLK-117', 'JSON name-only QR failed');

// Test Purchase Modal Scan Context
vm.runInContext('purchaseLines = [{ productId: "", qty: 1, unitCost: 0 }]', sandbox);
sandbox.openScanModal('purchase');
sandbox.onScanCode('{"sku":"0601388100","qty":5}');
const pLines = vm.runInContext('purchaseLines', sandbox);
assert.equal(pLines.length, 1);
assert.equal(pLines[0].qty, 5);
assert.equal(pLines[0].unitCost, 2750, 'Purchase scan must auto-fill costPrice (2750)');

// Test Inventory Quick-Lookup Scan Context
sandbox.openScanModal('stock');
sandbox.onScanCode('FLK-117');
assert.equal(vm.runInContext('stockQuery', sandbox), 'FLK-117', 'Inventory scan must filter stockQuery to scanned SKU');

// Test Tally 22-Row Banner Excel Export with 2-Line Wrapped Header & HSN Summary Footer
const tallyExcel = [];
for (let k = 0; k < 20; k++) tallyExcel.push(['SHARMA HARDWARE METADATA ROW ' + k, '', '', '']);
tallyExcel.push(['Sr', 'Description of', 'Billed', 'Unit']);
tallyExcel.push(['No', 'Goods', 'Qty', 'Rate']);
tallyExcel.push(['1', 'Bosch GWS 600 Angle Grinder', '4 NOS', '2,750.00']);
tallyExcel.push(['2', 'Fluke 117 Digital Multimeter', '2 PCS', '14,800.00']);
tallyExcel.push(['', 'Grand Total', '6', '40,600.00']);
tallyExcel.push(['', 'HSN Summary', '', '']);
const tallyExItems = sandbox.mapSheetRows(tallyExcel);
assert.equal(tallyExItems.length, 2, `Expected 2 Tally Excel items after 20 banner rows, got ${JSON.stringify(tallyExItems)}`);
assert.deepEqual(Array.from(tallyExItems.map(i => i.qty)), [4, 2]);
assert.deepEqual(Array.from(tallyExItems.map(i => i.price)), [2750, 14800]);
console.log('[PASS] 15. Universal QR/Barcode (GS1-128, UPC/EAN-13, Multi-line KV, Purchase Scan, Inventory Scan) + 22-Row Tally Excel: ALL PASS!');

// =========================================================================
// 16. KIRANA / GROCERY SHOP FULL LIFECYCLE (FRACTIONAL KG/LTR + FLOATING-POINT
//     DRIFT GUARD + WHATSAPP ORDER + PACK-SIZE SPEC GUARD)
// =========================================================================
sandbox.loadShopDemo('kirana', true);
await new Promise(r => setTimeout(r, 30)); // allow async demo chain signing
assert.equal(state.settings.shopType, 'kirana');
assert.equal(state.products.length, 8);
const toorDal = state.products.find(p => p.sku === 'KR-DAL01');
assert.equal(toorDal.unit, 'kg');
assert.equal(toorDal.quantity, 34.5);
// IEEE-754 floating-point drift torture test: 34.5 - 0.3 - 0.3 - 0.4 - 33.5 MUST hit exact 0!
assert.equal(sandbox.deductStockEntry({ productId: toorDal.id, quantity: 0.3, reason: 'Retail 300g', source: 'manual' }).ok, true);
assert.equal(sandbox.deductStockEntry({ productId: toorDal.id, quantity: 0.3, reason: 'Retail 300g', source: 'manual' }).ok, true);
assert.equal(sandbox.deductStockEntry({ productId: toorDal.id, quantity: 0.4, reason: 'Retail 400g', source: 'manual' }).ok, true);
assert.equal(sandbox.deductStockEntry({ productId: toorDal.id, quantity: 33.5, reason: 'Wholesale', source: 'manual' }).ok, true);
assert.equal(toorDal.quantity, 0, `Floating-point drift broke Kirana kg math! Got ${toorDal.quantity}`);
assert.equal(sandbox.addStockEntry({ productId: toorDal.id, name: toorDal.name, quantity: 25.75, unit: 'kg', source: 'bill' }).ok, true);
assert.equal(toorDal.quantity, 25.75);

const kiranaWa = '2.5 kg Tata Sampann Toor Dal 1kg @ 175, 1.5 ltr Fortune Kachi Ghani Mustard Oil 1L @ 168, 5 kg Loose Refined Sugar @ 46';
const kItems = sandbox.BillEngine.parseQuickTextOrder(kiranaWa);
assert.equal(kItems.length, 3, `Expected 3 Kirana WhatsApp items, got ${JSON.stringify(kItems)}`);
assert.deepEqual(Array.from(kItems.map(i => i.qty)), [2.5, 1.5, 5]);
assert.deepEqual(Array.from(kItems.map(i => i.unit)), ['kg', 'ltr', 'kg']);
const kMatched = sandbox.matchExistingProducts(kItems);
assert.deepEqual(Array.from(kMatched.map(m => state.products.find(p => p.id === m.productMatch)?.sku)), ['KR-DAL01', 'KR-OIL01', 'KR-SUG01']);
// Kirana pack-size spec guard: 5kg Toor Dal MUST NOT falsely match 1kg Toor Dal!
const kSpecGuard = sandbox.matchExistingProducts([{ name: 'Tata Sampann Toor Dal 5kg', qty: 2, price: 850 }]);
assert.notEqual(state.products.find(p => p.id === kSpecGuard[0].productMatch)?.sku, 'KR-DAL01', 'Kirana 5kg pack MUST NOT match 1kg pack!');
console.log('[PASS] 16. Kirana / Grocery Shop (0.3+0.3+0.4+33.5 kg zero-drift math, fractional WhatsApp order, kg/ltr/pkt units & 5kg vs 1kg spec guard!)');

// =========================================================================
// 17. COTTON & TEXTILE MILL SHOP FULL LIFECYCLE (MTR / THAAN / BALE / YARN COUNT
//     PDF WITH 5% TEXTILE GST + 2% DISC + GSM & YARN COUNT SPEC GUARDS)
// =========================================================================
sandbox.loadShopDemo('cotton', true);
await new Promise(r => setTimeout(r, 30));
assert.equal(state.settings.shopType, 'cotton');
assert.equal(state.products.length, 8);
const poplin = state.products.find(p => p.sku === 'CT-POP60');
assert.equal(poplin.unit, 'mtr');
assert.equal(sandbox.addStockEntry({ productId: poplin.id, name: poplin.name, quantity: 37.75, unit: 'mtr', source: 'bill' }).ok, true);
assert.equal(sandbox.deductStockEntry({ productId: poplin.id, quantity: 18.25, reason: 'Cut piece', source: 'manual' }).ok, true);
assert.equal(poplin.quantity, 265, `Cotton meter math failed: expected 265, got ${poplin.quantity}`);

// Surat Cotton Mill PDF Invoice with 2% Discount + 5% Textile GST + mtr/thaan/bale/kg units!
const cottonPdfItems = [
  pdfItem('TAX INVOICE — SURAT TEXTILE MILLS', 180, 810, 12),
  pdfItem('GSTIN: 24AAACA9012B1Z9', 40, 790, 9),
  pdfItem('Sr', 30, 740, 9), pdfItem('Particulars', 65, 740, 9), pdfItem('HSN', 270, 740, 9),
  pdfItem('Qty', 330, 740, 9), pdfItem('Unit', 375, 740, 9), pdfItem('Rate', 415, 740, 9),
  pdfItem('Disc', 465, 740, 9), pdfItem('GST', 500, 740, 9), pdfItem('Total', 540, 740, 9),
  // Row 1: 42.5 mtr * 108 * 0.98 * 1.05 = 4723.11
  pdfItem('1', 32, 710, 9), pdfItem('Pure Cotton Poplin White 60x60 120gsm', 65, 710, 9), pdfItem('5208', 270, 710, 9),
  pdfItem('42.5', 330, 710, 9), pdfItem('mtr', 375, 710, 9), pdfItem('108.00', 415, 710, 9),
  pdfItem('2%', 465, 710, 9), pdfItem('5%', 500, 710, 9), pdfItem('4,723.11', 540, 710, 9),
  // Row 2: 3 bale * 25200 * 1.05 = 79380
  pdfItem('2', 32, 686, 9), pdfItem('Raw Cotton Shankar-6 Grade A', 65, 686, 9), pdfItem('5201', 270, 686, 9),
  pdfItem('3', 330, 686, 9), pdfItem('bale', 375, 686, 9), pdfItem('25,200.00', 415, 686, 9),
  pdfItem('0%', 465, 686, 9), pdfItem('5%', 500, 686, 9), pdfItem('79,380.00', 540, 686, 9),
  // Row 3: 5 thaan * 1520 * 1.05 = 7980
  pdfItem('3', 32, 662, 9), pdfItem('Muslin Malmal Bleach Thaan (20m)', 65, 662, 9), pdfItem('5208', 270, 662, 9),
  pdfItem('5', 330, 662, 9), pdfItem('thaan', 375, 662, 9), pdfItem('1,520.00', 415, 662, 9),
  pdfItem('0%', 465, 662, 9), pdfItem('5%', 500, 662, 9), pdfItem('7,980.00', 540, 662, 9),
  pdfItem('Grand Total', 420, 630, 10), pdfItem('92,083.11', 540, 630, 10),
];
const ctRows = sandbox.BillEngine.pdfTextContentToRows({ items: cottonPdfItems });
const ctRes = sandbox.BillEngine.extractItemsFromPageRows(ctRows, null);
assert.equal(ctRes.items.length, 3, `Expected 3 Cotton Mill PDF items, got ${JSON.stringify(ctRes.items)}`);
assert.deepEqual(Array.from(ctRes.items.map(i => i.qty)), [42.5, 3, 5]);
assert.deepEqual(Array.from(ctRes.items.map(i => i.unit)), ['mtr', 'bale', 'thaan']);
assert.deepEqual(Array.from(ctRes.items.map(i => i.confidence)), ['high', 'high', 'high']);

// Textile Spec Guard: 40s vs 60s Yarn Count & 120gsm vs 180gsm MUST NEVER cross-match!
const ctMatches = sandbox.matchExistingProducts([
  { name: 'Combed Cotton Yarn 60s Count', qty: 10, price: 395 },
  { name: 'Combed Cotton Yarn 40s Count', qty: 10, price: 315 },
  { name: 'Pure Cotton Poplin White 60x60 180gsm', qty: 20, price: 195 },
]);
assert.equal(state.products.find(p => p.id === ctMatches[0].productMatch)?.sku, 'CT-YRN60');
assert.equal(state.products.find(p => p.id === ctMatches[1].productMatch)?.sku, 'CT-YRN40');
assert.notEqual(state.products.find(p => p.id === ctMatches[2].productMatch)?.sku, 'CT-POP60', '180gsm Poplin MUST NOT match 120gsm Poplin!');
console.log('[PASS] 17. Cotton & Textile Shop (42.5 mtr / 3 bale / 5 thaan PDF with 2% disc + 5% GST, cut-piece math & 40s/60s/180gsm spec guards!)');

// =========================================================================
// 18. PHARMACY & MEDICAL SHOP (MG DOSAGE SPEC GUARD + STRIP/BOTTLE CSV)
// =========================================================================
const pharmaCsv = [
  'SKU,Product Name,Category,Quantity,Unit,Unit Price,Cost Price,Brand',
  'PH-DL650,Dolo 650mg Paracetamol Tablet,Analgesic,45,strip,34,24,Micro Labs',
  'PH-DL500,Dolo 500mg Paracetamol Tablet,Analgesic,30,strip,28,19,Micro Labs',
  'PH-BEN150,Benadryl Cough Syrup 150ml,Syrup,18,bottle,142,108,Kenvue',
].join('\n');
const pharmaItems = sandbox.mapSheetRows(sandbox.parseCsvRows(pharmaCsv));
assert.equal(pharmaItems.length, 3);
assert.deepEqual(Array.from(pharmaItems.map(i => i.unit)), ['strip', 'strip', 'bottle']);
for (const it of pharmaItems) sandbox.addStockEntry({ name: it.name, sku: it.sku, category: it.category, unit: it.unit, unitPrice: it.price, costPrice: it.costPrice, brand: it.brand, quantity: it.qty, source: 'bill' });
const phMatch = sandbox.matchExistingProducts([
  { name: 'Dolo 650mg Paracetamol', qty: 2, price: 34 },
  { name: 'Dolo 500mg Paracetamol', qty: 3, price: 28 },
]);
assert.equal(state.products.find(p => p.id === phMatch[0].productMatch)?.sku, 'PH-DL650', 'Dolo 650mg must match PH-DL650');
assert.equal(state.products.find(p => p.id === phMatch[1].productMatch)?.sku, 'PH-DL500', 'Dolo 500mg must match PH-DL500');
console.log('[PASS] 18. Pharmacy & Medical Store (strip/bottle CSV import & strict 650mg vs 500mg dosage spec guard!)');

// =========================================================================
// 19. COMPLETE COMMERCE ENGINE (PURCHASE WEIGHTED-AVG COST, GST INVOICE,
//     PARTY KHATA OUTSTANDING, PARTIAL PAYMENT, RESELLABLE/DAMAGED RETURNS & PROFIT)
// =========================================================================
const dolo650 = state.products.find(p => p.sku === 'PH-DL650');
const doloOrigQty = dolo650.quantity; // 45 @ cost 24
// Simulate Purchase of 15 strips @ cost 32 -> weighted avg cost = (45*24 + 15*32)/60 = 1560/60 = 26.00!
const testSup = { id: 'sup-t1', type: 'supplier', name: 'Apollo Pharma Wholesale', phone: '9000011111' };
const testCust = { id: 'cust-t1', type: 'customer', name: 'City Clinic', phone: '9000022222' };
state.parties.push(testSup, testCust);
sandbox.document.getElementById('pur-no').value = 'PUR-T1';
sandbox.document.getElementById('pur-date').value = new Date().toISOString().slice(0, 10);
sandbox.document.getElementById('pur-note').value = 'Test lot';
const purSupEl = sandbox.document.getElementById('pur-supplier');
purSupEl.value = testSup.name; purSupEl.dataset.pid = testSup.id; purSupEl.dataset.ptype = 'supplier';
vm.runInContext(`purchaseLines = [{ productId: "${dolo650.id}", qty: 15, unitCost: 32 }]`, sandbox);
sandbox.handlePurchaseSave({ preventDefault() {} });
assert.equal(dolo650.quantity, doloOrigQty + 15, 'Purchase must add 15 strips');
assert.equal(Math.round(dolo650.costPrice * 100) / 100, 26, `Weighted avg cost must be 26, got ${dolo650.costPrice}`);

// Issue GST Invoice for 10 strips @ 34, 18% GST -> subtotal 340, GST 61.2, total 401.20 (unpaid -> goes to Khata!)
vm.runInContext(`editingProductId = null; invoiceMode = 'gst'; invoiceLines = [{ productId: "${dolo650.id}", qty: 10, unitPrice: 34, gstRate: 18, discount: 0, discountPct: 0 }]`, sandbox);
sandbox.document.getElementById('inv-no').value = 'GST-T1';
sandbox.document.getElementById('inv-date').value = new Date().toISOString().slice(0, 10);
sandbox.document.getElementById('inv-status').value = 'unpaid';
const invCustEl = sandbox.document.getElementById('inv-customer');
invCustEl.value = testCust.name; invCustEl.dataset.pid = testCust.id; invCustEl.dataset.ptype = 'customer';
sandbox.handleInvoiceSave({ preventDefault() {} });
assert.equal(dolo650.quantity, doloOrigQty + 5, 'Invoice must deduct 10 strips');
assert.equal(Math.round(sandbox.partyOutstanding('customer', testCust.id) * 100) / 100, 401.2, 'Customer Khata must equal unpaid 401.20');

// Record partial payment of 200 -> Khata must drop to 201.20
state.payments.push({ id: 'pay-t1', partyType: 'customer', partyId: testCust.id, invoiceId: null, amount: 200, method: 'UPI', date: new Date().toISOString() });
assert.equal(Math.round(sandbox.partyOutstanding('customer', testCust.id) * 100) / 100, 201.2, 'Khata after ₹200 payment must be 201.20');

// Process Sales Return: 2 resellable (+2 back to stock) + 1 damaged (0 back to stock), refund 34 each -> total refund 102 -> Khata drops to 99.20!
vm.runInContext(`returnCtx = { customerId: "${testCust.id}", invoiceId: "" }; returnLines = [{ productId: "${dolo650.id}", qty: 2, condition: "resellable", refund: 34 }, { productId: "${dolo650.id}", qty: 1, condition: "damaged", refund: 34 }]`, sandbox);
sandbox.document.getElementById('ret-no').value = 'RET-T1';
sandbox.document.getElementById('ret-date').value = new Date().toISOString().slice(0, 10);
sandbox.document.getElementById('ret-customer').value = testCust.id;
sandbox.document.getElementById('ret-note').value = 'Damaged strip';
sandbox.handleReturnSave({ preventDefault() {} });
assert.equal(dolo650.quantity, doloOrigQty + 7, 'Resellable return (+2) adds stock while damaged (+1) must NOT add stock!');
assert.equal(Math.round(sandbox.partyOutstanding('customer', testCust.id) * 100) / 100, 99.2, 'Khata after ₹102 return must be 99.20');
const mProfit = sandbox.monthlyProfitEstimate(new Date().toISOString().slice(0, 7));
assert.ok(typeof mProfit === 'number' && isFinite(mProfit), 'Monthly profit estimate must be a valid finite number');
console.log('[PASS] 19. Full Commerce Engine (Weighted-Avg Cost 26.00, GST Invoice 401.20, Khata 401.20->201.20->99.20, Resellable/Damaged Returns & Profit Report!)');

// =========================================================================
// 20. SMART REORDER FORECAST + 1-CLICK BATCH UNDO
// =========================================================================
const undoBatch = 'b-undo-test';
const preUndoQty = poplin.quantity;
const u1 = sandbox.addStockEntry({ productId: poplin.id, name: poplin.name, quantity: 10.5, source: 'bill', batchId: undoBatch });
const u2 = sandbox.addStockEntry({ productId: dolo650.id, name: dolo650.name, quantity: 4, source: 'bill', batchId: undoBatch });
assert.equal(poplin.quantity, preUndoQty + 10.5);
sandbox.undoTransaction(u1.txId);
assert.equal(poplin.quantity, preUndoQty, 'Batch undo must revert fractional Poplin qty');
assert.equal(dolo650.quantity, doloOrigQty + 7, 'Batch undo must revert sibling Dolo qty in same batchId');
const forecasts = sandbox.computeReorderForecasts();
assert.ok(Array.isArray(forecasts) && forecasts.length >= 1, 'Smart Reorder Forecast must predict low/out-of-stock items');
console.log(`[PASS] 20. Smart Reorder Forecast (${forecasts.length} items flagged) & 1-Click Fractional Batch Undo: PASS!`);

// =========================================================================
// 21. SECURITY & RELIABILITY CORE (UPLOAD VALIDATION, IDEMPOTENCY, CIRCUIT BREAKER, AUTO-BACKUP)
// =========================================================================
assert.equal(sandbox.SF.validateUpload({ name: 'evil.exe', type: 'application/x-msdownload', size: 1024 }, 'bill').ok, false, 'Must block .exe upload');
assert.equal(sandbox.SF.validateUpload({ name: 'xss.svg', type: 'image/svg+xml', size: 1024 }, 'bill').ok, false, 'Must block SVG XSS upload');
assert.equal(sandbox.SF.validateUpload({ name: 'huge.pdf', type: 'application/pdf', size: 40 * 1024 * 1024 }, 'bill').ok, false, 'Must block >25MB upload');
assert.equal(sandbox.SF.validateUpload({ name: 'bill.pdf', type: 'application/pdf', size: 2048 }, 'bill').ok, true, 'Must allow valid PDF');
assert.equal(sandbox.SF.beginIdempotent('idem-key-1'), true);
assert.equal(sandbox.SF.beginIdempotent('idem-key-1'), false, 'Duplicate in-flight commit MUST be blocked');
sandbox.SF.finishIdempotent('idem-key-1', true);
assert.equal(sandbox.SF.beginIdempotent('idem-key-1'), false, 'Completed idempotency key MUST stay blocked');
sandbox.SF.circuit.recordFailure(); sandbox.SF.circuit.recordFailure(); sandbox.SF.circuit.recordFailure();
assert.equal(sandbox.SF.circuit.canRequest(), false, 'Circuit breaker must open after 3 failures');
sandbox.SF.circuit.recordSuccess();
assert.equal(sandbox.SF.circuit.canRequest(), true, 'Circuit breaker must close on success');
sandbox.SF.maybeAutoBackup(state);
assert.ok(sandbox.SF.listAutoBackups().length >= 1, 'Daily auto-backup snapshot must be created');
console.log('[PASS] 21. Security & Reliability Core (Upload Guard, Idempotency Lock, Circuit Breaker & Daily Auto-Backup): ALL PASS!');

// =========================================================================
// 22. RENDER EVERY SINGLE SCREEN IN STOCKFLOW (14/14 ZERO CRASHES) + AUDIT INTEGRITY
// =========================================================================
const ALL_PAGES = ['dashboard', 'stock', 'add', 'deduct', 'purchases', 'billing', 'returns', 'profit', 'serials', 'parties', 'transactions', 'sync', 'settings', 'more'];
for (const pg of ALL_PAGES) {
  sandbox.setPage(pg, true);
  const rendered = sandbox.document.getElementById('page').innerHTML;
  assert.ok(typeof rendered === 'string' && rendered.length > 40, `Page "${pg}" rendered empty or crashed!`);
}
// Verify fresh SHA-256 chain integrity across all current demo + commerce transactions!
await new Promise(r => setTimeout(r, 40));
const finalAudit = await sandbox.SF.verifyAuditChain(state.transactions);
assert.equal(finalAudit.ok, true, `Final multi-shop SHA-256 audit chain failed: ${finalAudit.message}`);
console.log(`[PASS] 22. All 14/14 StockFlow Screens Rendered with 0 Crashes + Final SHA-256 Audit Chain (${finalAudit.checked} signed tx) INTACT!`);

console.log('\n============================================================================');
console.log('ALL 22 MASSIVE MULTI-INDUSTRY & FULL-APP STRESS SUITES PASSED (0 BREAKAGE)!');
console.log('Industries verified: Kirana · Hardware · Cotton/Textile · Pharmacy · Retail');
console.log('============================================================================');
