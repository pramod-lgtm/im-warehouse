// v57 workflow: Checker & Packer, bulk pick, auto next, punch user, brandwise bill rows (no browser). Run: node test/workflow_v57.test.js
const assert = require('assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const root = path.join(__dirname, '..');
const src = fs.readFileSync(path.join(root, 'app.js'), 'utf8'), sw = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');
function grab(name) { const i = src.indexOf('function ' + name + '('); assert.ok(i >= 0, name); let d = 0, j = src.indexOf('{', i); for (; j < src.length; j++) { if (src[j] === '{') d++; else if (src[j] === '}' && --d === 0) break; } return src.slice(i, j + 1) + '\n'; }
function line(start) { const i = src.indexOf(start); assert.ok(i >= 0, start); return src.slice(i, src.indexOf('\n', i)) + '\n'; }
const ctx = { S: { user: { id: 7, name: 'Naveen Kumar', username: 'naveen', role: 'biller' }, m: { features: { checkpack: 1, my_bulk: 1 }, users: [{ id: 3, name: 'Demo Checker', role: 'checker' }, { id: 9, name: 'Sunil', role: 'packer' }, { id: 4, name: 'Sunil', role: 'picker' }] } } };
vm.createContext(ctx);
vm.runInContext('var R = "picker"; function role() { return R; } function isStore(o){return o.source==="Karwa Marketing Store";}\n' +
  ['feat', 'hasCheckPack', 'hasMyBulk', 'isCP', 'nameKey', 'meIs', 'myPunch', 'userByName', 'cpPayload', 'noLoginWarn', 'nextPickOrder', 'qBrandKey', 'brandFromText', 'billRowBrand', 'num', 'pad2', 'anyDate', 'isPendingRow', 'mapBillRows', 'roleKeepsBilledInQueue', 'hasInterchange', 'isPC', 'hasId', 'amPicker', 'notOthersPick', 'isMgr'].map(grab).join('') +
  line('var PC_ROLES = ') + line('var BRANDS = ') + line('var STEP_ROLES = ') + line('var BULK_FWD_CHIPS'), ctx);
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };
ok(/im-warehouse-v(59|60|61|62|63|64)'/.test(sw), 'sw cache v59');
ok(ctx.STEP_ROLES.check.includes('packer') && ctx.STEP_ROLES.pack.includes('checker'), 'Checker & Packer: both logins can check and pack');
ctx.R = 'checker'; ok(ctx.roleKeepsBilledInQueue(), 'checker keeps billed (packing) orders in queue');
ok(ctx.BULK_FWD_CHIPS.includes('checkpack'), 'Check & Pack chip supports bulk forward');
ok(/\['checkpack', 'Check & Pack'\]/.test(src) && !/\['checking', 'Checking'\], \['billing'/.test(src), 'one Check & Pack chip replaces Checking + Packing');
ok(/qs === 'checking' \|\| qs === 'packing'\) \{ qs = 'checkpack'/.test(src), 'saved old chip maps to Check & Pack');
const p = ctx.cpPayload('Sunil', {}); ok(p.checker_name === 'Sunil' && p.packer_name === 'Sunil' && p.checker_id === 9, 'cpPayload: one name for check + pack, login id of checker/packer role');
ok(ctx.noLoginWarn('Ramu', ['checker', 'packer']) && !ctx.noLoginWarn('Demo Checker', ['checker', 'packer']), 'warning when assignee has no login');
ok(ctx.myPunch({ stage: 'new', needs_punch: 1, punch_user_id: 7 }) && ctx.myPunch({ stage: 'new', needs_punch: 1, punch_name: 'naveen kumar' }) && !ctx.myPunch({ stage: 'new', needs_punch: 1, punch_user_id: 8 }), 'punch assignee check (id or name)');
const L = [{ id: 1, stage: 'allocated', order_date: '2026-12-02' }, { id: 2, stage: 'allocated', order_date: '2026-12-01', hold: 1 }, { id: 3, stage: 'allocated', order_date: '2026-12-03', priority: 'Urgent' }, { id: 4, stage: 'picked', order_date: '2026-11-01' }, { id: 5, stage: 'allocated', order_date: '2026-11-30' }];
ok(ctx.nextPickOrder(L, 5).id === 3, 'auto next: urgent first, skips hold, picked and current');
ok(ctx.nextPickOrder(L.filter(o => o.id !== 3), 5).id === 1, 'auto next: oldest allocated');
ok(ctx.nextPickOrder([{ id: 5, stage: 'allocated' }], 5) === null, 'auto next: none left');
ok(/goNextPick\(o\.id\)/.test(grab('vOrder')) && /nx === 'pick' && isPC\(\)/.test(grab('vOrder')), 'picker pick success opens next order');
ok(/bulkMine/.test(grab('openBulkPick')) && /Number\(o\.hold\)/.test(grab('openBulkPick')) && !/Checker & Packer chunein/.test(grab('openBulkPick')), 'bulk pick: own queue, hold skipped; v63b: no Checker & Packer choice (allocated at Allocate)');
ok(ctx.brandFromText('Trilo Padded Bra 32B') === 'TRYLO' && ctx.brandFromText('C9 Brief M') === 'C9' && ctx.brandFromText('Plain') === '', 'brand from item text');
const map = { invoice_no: 'Inv', bill_date: 'Date', dealer: 'Party', qty: 'Qty', value: 'Val', item: 'Item', brand: '' };
const rows = [{ Inv: 'A1', Date: '05-12-2026', Party: 'Gupta', Qty: 5, Val: 500, Item: 'TRILO bra' }, { Inv: 'A1', Date: '05-12-2026', Party: 'Gupta', Qty: 3, Val: 300, Item: 'C9 brief' }, { Inv: 'A2', Date: '05-12-2026', Party: 'Gupta', Qty: 2, Val: 200, Item: 'no brand' }];
const bills = ctx.mapBillRows(rows, map);
ok(bills[0].brand === 'C9+TRYLO' && bills[0].brand_qty.TRYLO === 5 && bills[0].brand_qty.C9 === 3 && bills[0].qty === 8, 'invoice with 2 brands keeps brand qty split');
ok(!bills[1].brand, 'no brand detected -> old matching');
const b2 = ctx.mapBillRows([{ Inv: 'B1', Date: '05-12-2026', Party: 'X', Qty: 4, Val: 1, Item: '', Br: 'Trylo Intimates' }], Object.assign({}, map, { brand: 'Br' }));
ok(b2[0].brand === 'TRYLO', 'Brand column wins, Trylo spelling folded');
console.log(n + ' passed');
// ---- v57b: single Check & Pack step before Billing, Billing -> Ready for despatch (gated by checkpack_v2)
{
  const c2 = { S: { user: { id: 1, role: 'admin' }, m: { features: { checkpack: 1, checkpack_v2: 1 } } } };
  vm.createContext(c2);
  vm.runInContext(['feat', 'hasCP2'].map(grab).join('') + line('var FWD_TO = ') + line('var FWD_TO2 = ') + line('var FWD_FROM = ') + grab('fwdTo') + grab('fwdFrom'), c2);
  ok(c2.fwdTo('check') === 'Billing' && c2.fwdTo('bill') === 'Ready for despatch', 'v2 backend: bulk bill goes to Ready for despatch, check goes to Billing');
  ok(c2.fwdFrom('check') === 'Check & Pack', 'v2 backend: check step is named Check & Pack');
  c2.S.m.features.checkpack_v2 = 0;
  ok(c2.fwdTo('bill') === 'Check & Pack (packing)', 'old backend (Code_v53): bill still goes to Packing');
  ok(/nx === 'check' && hasCP2\(\)/.test(grab('vOrder')) && /hasCP2\(\) && groups\.check|groups\.check && hasCP2\(\)/.test(grab('openBulkForward')), 'Check & Pack box form only with the new backend');
  ok(/if \(nx === 'pack'\) \{\s*\n\s*var bx = packBoxPayload/.test(grab('vOrder')), 'legacy pack step stays for old billed orders');
  console.log(n + ' passed (incl. v57b)');
}
