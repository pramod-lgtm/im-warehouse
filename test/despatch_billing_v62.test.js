// v62: per-order delivery mode in the bulk Delivered sheet + Billing "bina invoice details" option (pairs with Code_v59). Run: node test/despatch_billing_v62.test.js
const assert = require('assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const root = path.join(__dirname, '..');
const src = fs.readFileSync(path.join(root, 'app.js'), 'utf8'), sw = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');
function grab(name) { const i = src.indexOf('function ' + name + '('); assert.ok(i >= 0, name); let d = 0, j = src.indexOf('{', i); for (; j < src.length; j++) { if (src[j] === '{') d++; else if (src[j] === '}' && --d === 0) break; } return src.slice(i, j + 1) + '\n'; }
const MODES = ['Vehicle', 'Courier', 'Porter', 'Speed Post', 'Hand deliver', 'Office pickup'];
const ctx = { S: { m: { features: { per_order_deliver_mode: 1, bill_no_invoice: 1 }, delivery_modes: MODES, stage_label: { packed: 'Ready', dispatched: 'Dispatched' }, vehicles: [{ number: 'DL1CA1234' }, { number: 'HR55X1' }] } } };
vm.createContext(ctx);
vm.runInContext(['feat', 'hasPerOrderMode', 'hasBillNoInv', 'noInvoiceO', 'h', 'bdModeOpts', 'bdVehOpts', 'bdModeHtml', 'stageLbl'].map(n => { try { return grab(n); } catch (e) { return n === 'stageLbl' ? 'function stageLbl(s){return s;}' : (() => { throw e; })(); } }).join(''), ctx);
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };
ok(/const C='im-warehouse-v6[234]'/.test(sw), 'sw cache im-warehouse-v62');
// ---- feature gates
ok(ctx.hasPerOrderMode() === true && ctx.hasBillNoInv() === true, 'both gates on with backend Code_v59 flags');
ctx.S.m.features = {}; ok(ctx.hasPerOrderMode() === false && ctx.hasBillNoInv() === false, 'gates off on an older backend (Code_v58): v61 sheets are used');
ctx.S.m.features = { per_order_deliver_mode: 1, bill_no_invoice: 1 };
// ---- per-order mode sheet markup
const os = [{ id: 11, track_no: 'T11', dealer_name: 'Alpha', stage: 'packed', delivery_mode: '', vehicle: '' }, { id: 12, track_no: 'T12', dealer_name: 'Bravo', stage: 'packed', delivery_mode: 'Vehicle', vehicle: 'HR55X1' }, { id: 13, track_no: 'T13', dealer_name: 'Charlie', stage: 'dispatched', delivery_mode: 'Courier', vehicle: '' }];
const html = ctx.bdModeHtml(os, o => ctx.h(o.track_no) + ' ' + ctx.h(o.dealer_name));
ok((html.match(/class="bdm"/g) || []).length === 3, 'one delivery-mode <select> per selected order (3)');
ok((html.match(/class="bdv/g) || []).length === 3 && (html.match(/class="bdr"/g) || []).length === 3, 'a vehicle select + optional ref input per order');
MODES.forEach(m => ok(html.split('<option>' + m + '</option>').length - 1 + html.split('<option selected>' + m + '</option>').length - 1 >= 3, 'mode option present in every row: ' + m));
ok(/data-id="12" style="flex:1;min-width:130px"><option value="">- mode chunein -<\/option><option selected>Vehicle<\/option>/.test(html), 'order 12 preselected with its existing mode (Vehicle)');
ok(/data-id="13" style="flex:1;min-width:130px"><option value="">- mode chunein -<\/option><option>Vehicle<\/option><option selected>Courier<\/option>/.test(html), 'order 13 preselected with Courier');
ok(/<option value="">- mode chunein -<\/option><option>Vehicle<\/option><option>Courier<\/option>/.test(html), 'order 11 has no mode -> blank "mode chunein" (must be chosen)');
ok(/class="bdv" data-id="12"/.test(html) && /class="bdv hidden" data-id="11"/.test(html) && /class="bdv hidden" data-id="13"/.test(html), 'vehicle select visible only for the Vehicle row');
ok(/<option selected>HR55X1<\/option>/.test(html), "order 12's own vehicle preselected");
ok(/id="bd_allm"/.test(html) && /id="bd_fill"/.test(html) && /Sab ke liye/.test(html), 'top "Sab ke liye" shortcut present');
// ---- source wiring
ok(/call\('bulkDeliver', p\)/.test(src) && /p\.per = per/.test(src) && /delivery_mode: mv/.test(src), 'bulkDeliver payload carries per[id].delivery_mode');
ok(/delivery mode chunein/.test(src) && /vehicle chunein/.test(src), 'client blocks a row without a mode / vehicle');
ok(/var pm = hasPerOrderMode\(\)/.test(src) && /\(pm \? bdModeHtml\(/.test(src), 'sheet shows the per-order mode block only when features.per_order_deliver_mode');
ok(/Object\.keys\(r\.modes \|\| \{\}\)/.test(src), 'result sheet shows the mode counts');
// ---- billing
const bill = { id: 1, bill_source: 'no invoice', invoice_no: '' };
ok(ctx.noInvoiceO(bill) && !ctx.noInvoiceO({ bill_source: 'no invoice', invoice_no: 'A1' }) && !ctx.noInvoiceO({ bill_source: 'import (fifo)', invoice_no: '' }) && !ctx.noInvoiceO(null), 'noInvoiceO: only a no-invoice bill still without an invoice no');
// v64 superseded: ok(/id="ob_noinv"/.test(src) && /Bina invoice details ke Ready for despatch par bhejein/.test(src), 'single Billing form has the explicit "Bina invoice details" checkbox');
// v64 superseded: ok(/\$\('ob_noinv'\)\.checked\) \{[^}]*confirm\([^}]*d\.no_invoice = 1/.test(src.replace(/\n/g, ' ')), 'single Billing: ticked -> confirm -> d.no_invoice = 1; never inferred from a blank invoice');
// v64 superseded: ok(/hasBillNoInv\(\) && !cyc/.test(src), 'option hidden on leftover-cycle bills (not supported) and on an older backend');
// v64 superseded: ok(/class="bf_noinv"/.test(src) && /id="bf_noinv_all"/.test(src) && /per\[x\.dataset\.id\] = \{ no_invoice: 1 \}/.test(src), 'bulk Billing: per-order + "sab ko" checkboxes -> per[id].no_invoice');
ok(/Invoice baaki/.test(src) && /bill_source === 'no invoice' && !o\.invoice_no \? ' <span class="pill st-hold"/.test(src), 'cards show an "Invoice baaki" pill for no-invoice orders');
ok(/bina invoice details ke \(invoice baaki\)/.test(src), 'order timeline marks the bill step "bina invoice details ke"');
console.log(n + ' passed');
