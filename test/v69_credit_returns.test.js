
const assert = require('assert');
const fs = require('fs');
const vm = require('vm');

function loadWh(path) {
  const code = fs.readFileSync(path, 'utf8');
  const m = { exports: {} };
  vm.runInNewContext(code, { module: m, exports: m.exports, console, Date, Math, JSON, Object, Array, String, Number, Boolean, RegExp, Error, parseInt, parseFloat, isFinite, isNaN });
  return m.exports;
}

const W = loadWh('/workspace/im-warehouse/Code_v69.txt');
const appJs = fs.readFileSync('/workspace/im-warehouse-qhb/app.js', 'utf8');
const swJs = fs.readFileSync('/workspace/im-warehouse-qhb/sw.js', 'utf8');

const pandey = { id: 16, username: 'pandey', name: 'Pandeyji', role: 'coordinator' };
const admin = { id: 1, username: 'admin', name: 'Pramod Karwa', role: 'admin' };
const biller = { id: 10, username: 'navin', name: 'Naveenji', role: 'biller' };
const mgr = { id: 8, username: 'vishal', name: 'Vishal', role: 'warehouse_manager' };
const rates = { TRYLO: 350, C9: 480 };

// 1. Brand-wise LY sales & merged dealer group summation
const lyMap = W.buildSalesLyMap([
  { id: 10, name: 'ALPHA', ly_trylo: 80000, ly_c9: 40000, net_os: 5000 },
  { id: 11, name: 'ALPHA DUP', merged_into: 10, ly_trylo: 40000, ly_c9: 0, net_os: 2000 }
]);
assert.strictEqual(lyMap['10'].trylo, 120000);
assert.strictEqual(lyMap['10'].c9, 40000);
assert.strictEqual(lyMap['10'].cl_trylo, 30000); // 120000/12*3
assert.strictEqual(lyMap['10'].cl_c9, 10000);    // 40000/12*3
assert.strictEqual(lyMap['10'].cl, 40000);
assert.strictEqual(lyMap['10'].net_os, 7000);

const mappedDealer = W.mapDealer({ id: 10, name: 'ALPHA', city: 'Delhi' }, {}, lyMap);
assert.strictEqual(mappedDealer.credit_limit_trylo, 30000);
assert.strictEqual(mappedDealer.credit_limit_c9, 10000);

// 2. Cumulative monthly brand-wise credit limit (Pramod's 4 x 8,000 vs 30,000 example)
const dealers = [mappedDealer, { src_id: '20', name: 'NEW DEALER', credit_limit_trylo: 0, credit_limit_c9: 0, credit_limit: 0 }];
const existingOrders = [
  { id: 1, src_id: '101', order_date: '2026-12-02', dealer_src_id: '10', dealer_name: 'ALPHA', stage: 'delivered', billed_value: 8000, billed_at: '2026-12-03T10:00:00Z' },
  { id: 2, src_id: '102', order_date: '2026-12-08', dealer_src_id: '10', dealer_name: 'ALPHA', stage: 'picked', ordered_value: 8000 },
  { id: 3, src_id: '103', order_date: '2026-12-15', dealer_src_id: '10', dealer_name: 'ALPHA', stage: 'cancelled', ordered_value: 50000 }, // excluded!
  { id: 4, src_id: '104', order_date: '2026-11-20', dealer_src_id: '10', dealer_name: 'ALPHA', stage: 'delivered', billed_value: 25000, billed_at: '2026-11-21T10:00:00Z' } // prev month excluded!
];
const existingLines = [
  { order_id: 1, brand: 'TRYLO', ordered_qty: 20, ordered_value: 7000 }, // billed_value 8000 wins over est 7000
  { order_id: 2, brand: 'TRYLO', ordered_qty: 20, ordered_value: 8000 },
  { order_id: 3, brand: 'TRYLO', ordered_qty: 100, ordered_value: 50000 },
  { order_id: 4, brand: 'TRYLO', ordered_qty: 70, ordered_value: 25000 }
];
const usageDec = W.monthlyBrandUsage(existingOrders, existingLines, [], dealers, rates, '2026-12');
assert.strictEqual(usageDec['S:10'].TRYLO, 16000); // 8000 billed + 8000 open
assert.strictEqual(usageDec['S:10'].C9, 0);

// 3rd order of 8,000 -> 16,000 + 8,000 = 24,000 <= 30,000 -> OK!
const ck3 = W.creditLimitCheckBrandwise({ TRYLO: 8000, C9: 0 }, mappedDealer, usageDec['S:10'], false, '2026-12');
assert.strictEqual(ck3.cl_status, '');
// 4th order of 8,000 -> 24,000 + 8,000 = 32,000 > 30,000 -> pending!
const ck4 = W.creditLimitCheckBrandwise({ TRYLO: 8000, C9: 0 }, mappedDealer, { TRYLO: 24000, C9: 0 }, false, '2026-12');
assert.strictEqual(ck4.cl_status, 'pending');
assert.ok(ck4.cl_brands.includes('TRYLO above limit'));
// Meanwhile C9 order of 5,000 on same dealer (C9 limit 10,000, used 0) -> OK!
const ckC9 = W.creditLimitCheckBrandwise({ TRYLO: 0, C9: 5000 }, mappedDealer, { TRYLO: 24000, C9: 0 }, false, '2026-12');
assert.strictEqual(ckC9.cl_status, '');
// Dealer with LY=0 -> no_limit
const ckNo = W.creditLimitCheckBrandwise({ TRYLO: 3500, C9: 0 }, dealers[1], { TRYLO: 0, C9: 0 }, false, '2026-12');
assert.strictEqual(ckNo.cl_status, 'no_limit');

// 3. planImport running monthly accumulation across multiple calls in same sync
const calls = [
  { id: 201, visit_date: '2026-12-20', party_id: 10, party_name: 'ALPHA', user_name: 'Ajay', order_trylo: 23, order_c9: 0 }, // 23*350 = 8050 -> 16000+8050=24050 OK
  { id: 202, visit_date: '2026-12-21', party_id: 10, party_name: 'ALPHA', user_name: 'Ajay', order_trylo: 23, order_c9: 0 }  // 24050+8050=32100 > 30000 -> pending!
];
const planned = W.planImport(calls, existingOrders, { '10': mappedDealer }, [], rates, false, existingLines, [], dealers);
assert.strictEqual(planned.length, 2);
assert.strictEqual(planned[0].order.cl_status, '');
assert.strictEqual(planned[1].order.cl_status, 'pending');
assert.strictEqual(planned[1].order.cl_stage, 'order');

// 4. Billing-stage credit limit gate
const ordAtBill = { id: 50, order_date: '2026-12-22', dealer_src_id: '10', dealer_name: 'ALPHA', stage: 'checked', cl_status: '', cl_stage: '' };
const ordAtBillLines = [{ order_id: 50, brand: 'TRYLO', ordered_qty: 20, ordered_value: 7000 }];
const billPatch = { stage: 'packed', billed_value: 18000, billed_at: '2026-12-22T12:00:00Z', packed_at: '2026-12-22T12:00:00Z', packed_by: 'Naveenji' };
// Already used 16,000 + billed 18,000 = 34,000 > 30,000 -> MUST FLAG & HOLD at stage='billed'!
const bg = W.checkBillingCreditGate_(ordAtBill, billPatch, ordAtBillLines, existingOrders, existingLines, [], dealers, rates, false, '2026-12-22T12:00:00Z');
assert.ok(bg, 'billing gate should trigger');
assert.strictEqual(billPatch.cl_status, 'pending');
assert.strictEqual(billPatch.cl_stage, 'billing');
assert.strictEqual(billPatch.stage, 'billed');
assert.strictEqual(billPatch.packed_at, undefined);

// Moving past Billing blocked until Pandeyji approves
const heldBillOrder = Object.assign({}, ordAtBill, billPatch);
assert.throws(() => W.stagePatch('pack', heldBillOrder, ordAtBillLines, mgr, { boxes: 1 }, '2026-12-22T13:00:00Z'), /Billing monthly credit limit/);
assert.throws(() => W.creditApprovePatch(heldBillOrder, biller, 'ok', '2026-12-22T13:00:00Z'), /Pandeyji ya Admin/);
const appBill = W.creditApprovePatch(heldBillOrder, pandey, 'Approved by Pandeyji', '2026-12-22T13:05:00Z');
assert.strictEqual(appBill.cl_status, 'approved');
assert.strictEqual(appBill.stage, 'packed'); // auto-advances to Ready for despatch!

// 5. Enhanced Returns (RET id, warehouse + executive paths, rpProcessPatch)
const rpWanted = W.rp.rpFromSales([
  { id: 1, ref: 'RR-0001', ret_id: 'RET-2612-0001', pickup_mode: 'executive', exec_status: 'received_office', company_approved_by: 'Ramesh', approval_photo_id: 'AP1', party_id: 10, party_name: 'ALPHA', user_name: 'Ajay', raised_date: '2026-12-28', status: 'approved', decided_at: '2026-12-28T10:00:00Z', decided_by: 'Pandeyji' },
  { id: 2, ref: 'RR-0002', ret_id: 'RET-2612-0002', pickup_mode: 'warehouse', approval_photo_id: 'AP2', party_id: 10, party_name: 'ALPHA', user_name: 'Ajay', raised_date: '2026-12-28', status: 'approved', decided_at: '2026-12-28T11:00:00Z', decided_by: 'Pandeyji' }
], [
  { return_id: 1, line_no: 1, brand: 'TRYLO', item_name: 'Bra A', qty: 5, appr_qty: 5, photo_ids: 'P1' },
  { return_id: 2, line_no: 1, brand: 'C9', item_name: 'Legging B', qty: 4, appr_qty: 4, photo_ids: 'P2' }
], { '10': mappedDealer });
const rpPlan = W.rp.rpPlan(rpWanted, []);
assert.strictEqual(rpPlan.inserts.length, 2);
assert.strictEqual(rpPlan.inserts[0].ret_id, 'RET-2612-0001');
assert.strictEqual(rpPlan.inserts[0].pickup_mode, 'executive');
assert.strictEqual(rpPlan.inserts[0].status, 'received'); // executive received_office -> received
assert.strictEqual(rpPlan.inserts[1].ret_id, 'RET-2612-0002');
assert.strictEqual(rpPlan.inserts[1].status, 'to_pick');  // warehouse pickup -> to_pick

const proc = W.rp.rpProcessPatch(rpPlan.inserts[0], { ret_trylo_qty: 5, ret_trylo_val: 1750, ret_c9_qty: 0, ret_c9_val: 0, credit_note_no: 'CN-2627-01', ret_date: '2026-12-29' }, biller, '2026-12-29T09:00:00Z');
assert.strictEqual(proc.status, 'processed');
assert.strictEqual(proc.ret_qty, 5);
assert.strictEqual(proc.ret_value, 1750);
assert.strictEqual(proc.credit_note_no, 'CN-2627-01');
assert.throws(() => W.rp.rpProcessPatch(rpPlan.inserts[0], {}, biller, '2026-12-29T09:00:00Z'), /qty ya value/);

// 6. Frontend checks (sw v66 + brandwise CL + returns CN UI)
assert.ok(swJs.includes("im-warehouse-v66"), 'sw.js cache bumped to v66');
assert.ok(appJs.includes("rpProcess"), 'app.js calls rpProcess');
assert.ok(appJs.includes("cl_detail_json"), 'app.js renders brand-wise CL detail');
assert.ok(appJs.includes("o.cl_stage === 'billing'"), 'app.js handles billing-stage CL gate');
assert.ok(appJs.includes("p.ret_id"), 'app.js renders RET id');

console.log('ALL IM WAREHOUSE v69 (BRANDWISE MONTHLY CL + BILLING GATE + ENHANCED RETURNS) TESTS PASSED!');
