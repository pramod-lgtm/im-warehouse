
const assert = require('assert');
const fs = require('fs');
const vm = require('vm');

const src = fs.readFileSync('/workspace/im-warehouse/Code_v68.txt', 'utf8');
const mod = { exports: {} };
const sandbox = { module: mod, exports: mod.exports, console };
vm.runInNewContext(src, sandbox, { filename: 'Code_v68.txt' });
const w = mod.exports;

const ADMIN = { id: 1, username: 'admin', name: 'Pramod Karwa', role: 'admin' };
const PANDEY = { id: 16, username: 'pandey', name: 'Pandey', role: 'coordinator' };
const GOVIND = { id: 17, username: 'govind', name: 'Govind', role: 'coordinator' };
const MGR = { id: 8, username: 'vishal', name: 'Vishal', role: 'warehouse_manager' };
const BILLER = { id: 10, username: 'navin', name: 'Naveenji', role: 'biller' };
const PICKER = { id: 12, username: 'ravi', name: 'Ravi', role: 'picker' };
const NOW = '2026-12-29T10:00:00.000Z';

// 1. Approver permissions
assert.strictEqual(w.isCreditApprover(ADMIN), true);
assert.strictEqual(w.isCreditApprover(PANDEY), true);
assert.strictEqual(w.isCreditApprover(GOVIND), false, 'Other coordinator Govind must not approve');
assert.strictEqual(w.isCreditApprover(MGR), false, 'Warehouse manager sees all but cannot approve');
assert.strictEqual(w.isCreditApprover(BILLER), false);
assert.strictEqual(w.isCreditApprover(PICKER), false);

// 2. Merged dealer LY sales & credit limit (3 months avg = round(ly / 12 * 3))
const sDealers = [
  { id: 1, name: 'A ONE STORE', ly_trylo: 21000, ly_c9: 27500, net_os: 105, merged_into: '' },
  { id: 10, name: 'MASTER DEALER', ly_trylo: 80000, ly_c9: 0, net_os: 5000, merged_into: '' },
  { id: 11, name: 'MERGED CHILD', ly_trylo: 0, ly_c9: 40000, net_os: 2000, merged_into: 10 },
  { id: 20, name: 'NO LY DEALER', ly_trylo: '', ly_c9: '', net_os: 1500, merged_into: '' },
];
const lyMap = w.buildSalesLyMap(sDealers);
assert.strictEqual(lyMap['1'].ly, 48500);
assert.strictEqual(lyMap['1'].cl, 12125);
assert.strictEqual(lyMap['10'].ly, 120000, 'Merged child LY C9 must add to master');
assert.strictEqual(lyMap['10'].cl, 30000);
assert.strictEqual(lyMap['10'].net_os, 7000);
assert.strictEqual(lyMap['20'].ly, 0);
assert.strictEqual(lyMap['20'].cl, 0);

const d1 = w.mapDealer(sDealers[0], {}, lyMap);
const d10 = w.mapDealer(sDealers[1], {}, lyMap);
const d20 = w.mapDealer(sDealers[3], {}, lyMap);
assert.strictEqual(d1.credit_limit, 12125);
assert.strictEqual(d10.credit_limit, 30000);
assert.strictEqual(d20.credit_limit, '');

// 3. mapCall -> estimated value & credit limit check
// Within limit: 20 Trylo pcs * 350 = 7000 <= 12125
const mOk = w.mapCall({ id: 100, visit_date: '2026-12-29', party_id: 1, party_name: 'A ONE STORE', order_trylo: 20, order_c9: 0, user_name: 'Nikhil' }, d1);
assert.strictEqual(mOk.order.ordered_value, 7000);
assert.strictEqual(mOk.order.cl_status, '');
assert.strictEqual(mOk.order.cl_limit, 12125);

// Above limit: 40 Trylo pcs * 350 = 14000 > 12125
const mAbove = w.mapCall({ id: 101, visit_date: '2026-12-29', party_id: 1, party_name: 'A ONE STORE', order_trylo: 40, order_c9: 0, user_name: 'Nikhil' }, d1);
assert.strictEqual(mAbove.order.ordered_value, 14000);
assert.strictEqual(mAbove.order.cl_status, 'pending');
assert.strictEqual(mAbove.order.cl_est_val, 14000);
assert.strictEqual(mAbove.order.cl_net_os, 105);

// No LY sales: 10 C9 pcs * 480 = 4800 -> no_limit
const mNoLim = w.mapCall({ id: 102, visit_date: '2026-12-29', party_id: 20, party_name: 'NO LY DEALER', order_trylo: 0, order_c9: 10, user_name: 'Ajay' }, d20);
assert.strictEqual(mNoLim.order.ordered_value, 4800);
assert.strictEqual(mNoLim.order.cl_status, 'no_limit');

// Optional includeOs setting
const clWithOs = w.creditLimitCheck(25000, d10, true); // 25000 + 7000 = 32000 > 30000
assert.strictEqual(clWithOs.cl_status, 'pending');
const clNoOs = w.creditLimitCheck(25000, d10, false); // 25000 <= 30000
assert.strictEqual(clNoOs.cl_status, '');

// 4. stagePatch gate: Trylo blocked at Order -> Punching until Pandeyji/Admin approves
const tryloOrder = Object.assign({ id: 501, stage: 'new', hold: 0, punch_name: 'Naveenji', punch_user_id: 10 }, mAbove.order);
const tryloLines = [{ id: 1, brand: 'TRYLO', ordered_qty: 40 }];
assert.throws(() => w.stagePatch('punch', tryloOrder, tryloLines, BILLER, {}, NOW), /credit limit/i);
assert.throws(() => w.stagePatch('punch', tryloOrder, tryloLines, ADMIN, {}, NOW), /credit limit/i);

// C9 blocked at Order -> Allocate until Pandeyji/Admin approves
const c9Order = Object.assign({ id: 502, stage: 'new', hold: 0 }, mNoLim.order);
const c9Lines = [{ id: 2, brand: 'C9', ordered_qty: 10 }];
assert.throws(() => w.stagePatch('allocate', c9Order, c9Lines, MGR, { picker_id: 12, picker_name: 'Ravi' }, NOW), /credit limit/i);

// 5. Queue visibility before approval
assert.strictEqual(w.inQueue(tryloOrder, PANDEY, tryloLines), true, 'Pandeyji sees blocked order');
assert.strictEqual(w.inQueue(tryloOrder, ADMIN, tryloLines), true, 'Admin sees blocked order');
assert.strictEqual(w.inQueue(tryloOrder, MGR, tryloLines), true, 'Manager sees blocked order');
assert.strictEqual(w.inQueue(tryloOrder, BILLER, tryloLines), false, 'Biller does not see credit-blocked order for punching');

// 6. Reject requires reason & only Pandeyji/Admin can reject/approve
assert.throws(() => w.creditApprovePatch(tryloOrder, GOVIND, '', NOW), /Pandeyji/i);
assert.throws(() => w.creditRejectPatch(tryloOrder, PANDEY, '', NOW), /reason/i);
const rej = w.creditRejectPatch(tryloOrder, PANDEY, 'Overdue bahut zyada hai', NOW);
assert.strictEqual(rej.cl_status, 'rejected');
assert.strictEqual(rej.cl_by, 'Pandey');
const tryloRej = Object.assign({}, tryloOrder, rej);
assert.throws(() => w.stagePatch('punch', tryloRej, tryloLines, BILLER, {}, NOW), /REJECT/i);

// 7. Pandeyji approves -> Trylo proceeds through Punching -> Allocate; C9 skips Punching -> Allocate
const appPatch = w.creditApprovePatch(tryloRej, PANDEY, 'Payment promised tomorrow', NOW);
assert.strictEqual(appPatch.cl_status, 'approved');
assert.strictEqual(appPatch.cl_by, 'Pandey');
assert.strictEqual(appPatch.cl_at, NOW);
const tryloApproved = Object.assign({}, tryloRej, appPatch);
assert.strictEqual(w.inQueue(tryloApproved, BILLER, tryloLines), true, 'Biller now sees approved Trylo order for punching');
const punched = w.stagePatch('punch', tryloApproved, tryloLines, BILLER, {}, NOW);
assert.strictEqual(punched.patch.stage, 'punched');

const c9Approved = Object.assign({}, c9Order, w.creditApprovePatch(c9Order, ADMIN, 'OK', NOW));
const allocated = w.stagePatch('allocate', c9Approved, c9Lines, MGR, { picker_id: 12, picker_name: 'Ravi' }, NOW);
assert.strictEqual(allocated.patch.stage, 'allocated', 'C9 skips Punching directly to Allocate');

// 8. Internal store order is never blocked by credit limit
const storeOrd = { id: 503, stage: 'new', source: 'Karwa Marketing Store', store_name: 'Kamla Nagar', cl_status: 'no_limit', hold: 0 };
assert.strictEqual(w.needsCreditApproval(storeOrd), false);

// 9. Existing HOLD (hold-list / cheque bounce) still blocks pick even after credit approval
const heldAfterCl = Object.assign({}, tryloApproved, { stage: 'allocated', picker_id: 12, picker_name: 'Ravi', hold: 1, hold_reason: 'Cheque bounce' });
assert.throws(() => w.stagePatch('pick', heldAfterCl, tryloLines, PICKER, {}, NOW), /HOLD/i);

console.log('ALL IM WAREHOUSE v68 CREDIT LIMIT TESTS PASSED!');
