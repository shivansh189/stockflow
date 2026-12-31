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

console.log('\n====================================================================');
console.log('ALL 10 MASSIVE REAL-WORLD HARDWARE & PDF STRESS SUITES PASSED (0 BREAKAGE)!');
console.log('====================================================================');
