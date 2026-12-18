// v64: invoice no / details optional in Billing (order page + bulk forward), no "Bina invoice" tick; Check & Pack unchanged.
// Run: node test/optional_invoice_v64.test.js
const assert = require('assert'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const src = fs.readFileSync(path.join(root, 'app.js'), 'utf8'), sw = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };
ok(/const C='im-warehouse-v64'/.test(sw), 'sw cache im-warehouse-v64');
// no blocking tick anywhere
ok(!/id="ob_noinv"/.test(src), 'order page Billing: "Bina invoice details" checkbox removed');
ok(!/class="bf_noinv"/.test(src) && !/id="bf_noinv_all"/.test(src), 'bulk Billing: per-order and "Sab ko" checkboxes removed');
ok(!/Bina invoice details ke Ready for despatch par bhejein\?/.test(src), 'no extra confirm for going ahead without invoice');
// optional wording
ok(/class="small muted ob-optinv"/.test(src) && /Invoice no \/ details <b>optional<\/b> hain/.test(src), 'order page Billing says invoice no / details are optional');
ok(/Invoice no \(optional\)/.test(src) && !/Invoice no \*<\/span>/.test(src), 'invoice editor header says "Invoice no (optional)"');
ok(/<b>Billing \(' \+ groups\.bill\.length \+ '\)<\/b><p class="small muted">Invoice no \/ details <b>optional<\/b>/.test(src), 'bulk Billing says invoice optional (no "skip honge" warning)');
ok(!/Bina invoice wale skip honge/.test(src), 'old "Bina invoice wale skip honge" text gone');
// order page submit: blank -> no_invoice
const i = src.indexOf("if (nx === 'bill') { /* v64"), seg = src.slice(i, i + 1600);
ok(i > 0 && /if \(!ir\.length\) \{ d\.no_invoice = 1; \}/.test(seg), 'order page: empty invoice editor -> d.no_invoice = 1');
ok(/if \(!String\(d\.invoice_no \|\| ''\)\.trim\(\)\) d\.no_invoice = 1;/.test(seg), 'order page (old single box): blank invoice no -> d.no_invoice = 1');
ok(/var ie = invCheck\(ir\); if \(ie\) return toast\(ie, 'err'\);/.test(seg) && /d\.invoices = ir;/.test(seg), 'order page: entered invoices still validated and sent as before');
// bulk submit
const j = src.indexOf('var noInvN = 0; (groups.bill || []).forEach'), bseg = src.slice(j, j + 700);
ok(j > 0 && /if \(!typed && !o\.invoice_no\) \{ per\[o\.id\] = \{ no_invoice: 1 \}; noInvN\+\+; \}/.test(bseg), 'bulk: Billing row left blank (no ERP invoice on order) -> per[id].no_invoice = 1');
ok(/Array\.isArray\(x\.invoices\) && x\.invoices\.length > 0/.test(bseg), 'bulk: rows with typed invoices are not marked no_invoice');
// indicator kept
ok(/Invoice baaki/.test(src) && /bill_source === 'no invoice' && !o\.invoice_no \? ' <span class="pill st-hold"/.test(src), '"Invoice baaki" pill kept for orders waiting for the day-end upload');
// Check & Pack unchanged: no invoice field in the check step
const k = src.indexOf("if (nx === 'check' && hasCP2()) act +=");
ok(k > 0 && !/inv/i.test(src.slice(k, src.indexOf('\n', k))), 'Check & Pack step has no invoice input (nothing to make optional)');
// day-end Billing import still present (Excel / CSV)
ok(/Daily billing import \(Fusion ERP\)/.test(src) && /accept="\.csv,\.xlsx,\.xls"/.test(src) && /call\('previewBills'/.test(src) && /call\('importBills'/.test(src), 'day-end Billing import (CSV / XLSX, preview then save) unchanged');
console.log(n + ' passed');
