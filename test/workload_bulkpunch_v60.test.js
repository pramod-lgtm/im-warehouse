// v60: User Workload module + Bulk Punch (pairs with Code_v57). Run: node test/workload_bulkpunch_v60.test.js
const assert = require('assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const root = path.join(__dirname, '..');
const src = fs.readFileSync(path.join(root, 'app.js'), 'utf8'), sw = fs.readFileSync(path.join(root, 'sw.js'), 'utf8'), html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
function grab(name) { const i = src.indexOf('function ' + name + '('); assert.ok(i >= 0, name); let d = 0, j = src.indexOf('{', i); for (; j < src.length; j++) { if (src[j] === '{') d++; else if (src[j] === '}' && --d === 0) break; } return src.slice(i, j + 1) + '\n'; }
function line(start) { const i = src.indexOf(start); assert.ok(i >= 0, start); return src.slice(i, src.indexOf('\n', i)) + '\n'; }
const users = [{ id: 1, name: 'Jeeva', role: 'picker' }, { id: 2, name: 'Arun', role: 'checker' }, { id: 4, name: 'Naveen Kumar', role: 'biller' }, { id: 5, name: 'Rakesh', role: 'biller' }, { id: 9, name: 'Pramod', role: 'admin' }];
const ctx = { S: { user: users[4], m: { features: { bulk_punch: 1 }, users, roles: { picker: 'Picker', checker: 'Checker & Packer', biller: 'Biller' } } }, R: 'admin', Date };
vm.createContext(ctx);
vm.runInContext('function role() { return R; } function isMgr() { return role() === "admin" || role() === "warehouse_manager"; }\n' +
  ['feat', 'hasBulkPunch', 'punchOk', 'hasId', 'nameKey', 'userByName', 'isStore', 'hasInterchange', 'today', 'can', 'wlStageOf', 'wlUserById', 'wlWho', 'wlAge', 'wlBuild'].map(grab).join('') +
  line('var PC_ROLES = ') + line('var STORE_SRC') + line('var WL_ST = ') + line('var NAV = '), ctx);
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };
let id = 0; const O = (stage, extra) => Object.assign({ id: ++id, stage, hold: 0, pcs: 10, order_date: '2026-12-10', dealer_name: 'D' + id, needs_punch: 0, lines: [{ brand: 'C9' }] }, extra || {});
const T = (extra) => O('new', Object.assign({ needs_punch: 1, punch_user_id: 4, punch_name: 'Naveen Kumar' }, extra || {}));

ok(/im-warehouse-v(60|61|62|63|64)'/.test(sw), 'sw cache v60 or newer');
// ---- stage mapping
ok(ctx.wlStageOf(T()) === 'punching' && ctx.wlStageOf(O('new')) === 'allocate' && ctx.wlStageOf(O('punched')) === 'allocate' && ctx.wlStageOf(O('allocated')) === 'picking', 'stage map: punching / allocate / picking');
ok(ctx.wlStageOf(O('picked')) === 'checkpack' && ctx.wlStageOf(O('billed')) === 'checkpack' && ctx.wlStageOf(O('checked')) === 'billing', 'stage map: picked + old billed = Check & Pack, checked = Billing');
ok(['packed', 'dispatched', 'delivered', 'cancelled', 'merged'].every(s => ctx.wlStageOf(O(s)) === ''), 'packed / dispatched / delivered / cancelled are not pending work');
// ---- assignee
ok(ctx.wlWho(T(), 'punching').key === 'u4', 'punching: punch_user_id -> login key');
ok(ctx.wlWho(O('allocated', { picker_name: 'Jeeva' }), 'picking').key === 'u1', 'picker by exact name resolves to the login (merged with id rows)');
ok(ctx.wlWho(O('allocated', { picker_id: 2, picker_name: 'Whoever' }), 'picking').key === 'n:whoever', 'v63: the name decides over the id (Whoever has no login: own name row, not Arun)'); ok(ctx.wlWho(O('allocated', { picker_id: 2 }), 'picking').name === 'Arun', 'blank name: id decides');
ok(ctx.wlWho(O('allocated', { picker_name: 'Ramu' }), 'picking').key === 'n:ramu' && ctx.wlWho(O('allocated', { picker_name: 'Ramu' }), 'picking').role === '', 'staff name without a login keeps its own row');
ok(ctx.wlWho(O('allocated'), 'picking') === null && ctx.wlWho(O('new'), 'allocate') === null, 'no assignee / Allocate => null (Unassigned)');
ok(ctx.wlWho(O('billed', { checker_name: '', packer_name: 'Arun' }), 'checkpack').key === 'u2', 'old billed order: packer_name used as Checker & Packer');
// ---- grouping
const list = [T(), T(), T({ punch_user_id: 5, punch_name: 'Rakesh' }), T({ hold: 1 }), O('new'), O('punched'),
  O('allocated', { picker_id: 1, picker_name: 'Jeeva', pcs: 4 }), O('allocated', { picker_id: 1, picker_name: 'Jeeva', hold: 1 }), O('allocated', { picker_name: 'Ramu' }), O('allocated'),
  O('picked', { checker_id: 2, checker_name: 'Arun' }), O('picked', { checker_id: 1, checker_name: 'Jeeva' }),
  O('checked', { biller_name: 'Naveen Kumar', boxes: 3, billed_value: 1500 }), O('checked'),
  O('packed'), O('delivered'), O('allocated', { source: 'Karwa Marketing Store', picker_id: 1 })];
ctx.STORE_SRC = ctx.STORE_SRC;
const G = ctx.wlBuild(list, { hold: 'active' }), by = Object.fromEntries(G.rows.map(r => [r.name, r]));
ok(G.totals.total === 12 && G.totals.hold === 2 && G.totals.ready === 1, 'totals: 12 active, 2 hold, 1 ready (store order excluded): ' + JSON.stringify(G.totals));
ok(G.rows[0].unassigned && G.rows[0].total === 4 && G.rows[0].counts.allocate === 2 && G.rows[0].counts.picking === 1 && G.rows[0].counts.billing === 1, 'Unassigned first: Allocate 2 + Picking 1 + Billing 1 = 4');
ok(by['Naveen Kumar'].counts.punching === 2 && by['Naveen Kumar'].counts.billing === 1 && by['Naveen Kumar'].total === 3 && by['Naveen Kumar'].hold === 1 && by['Naveen Kumar'].boxes === 3 && by['Naveen Kumar'].value === 1500, 'Naveen: Punching 2 + Billing 1, hold 1 kept apart, boxes 3, value 1500');
ok(by.Rakesh.total === 1 && by.Jeeva.counts.picking === 1 && by.Jeeva.counts.checkpack === 1 && by.Jeeva.total === 2 && by.Jeeva.hold === 1 && by.Jeeva.pcs === 14, 'Rakesh 1; Jeeva Picking 1 + Check & Pack 1, 1 hold, 14 pcs');
ok(by.Arun.total === 1 && by.Ramu.total === 1 && by.Ramu.role === '', 'Arun 1, Ramu 1');
ok(G.rows.reduce((a, r) => a + r.total, 0) === G.totals.total, 'row totals add up to the summary');
const H = ctx.wlBuild(list, { hold: 'hold' }); ok(H.totals.total === 2 && H.rows.length === 2 && H.rows.every(r => r.total === 1), 'HOLD mode: only held orders');
const A = ctx.wlBuild(list, { hold: 'all' }); ok(A.totals.total === 14 && A.rows.find(r => r.name === 'Jeeva').total === 3, 'Sab mode: active + hold');
const P = ctx.wlBuild(list, { hold: 'active', stage: 'picking' }); ok(P.totals.total === 3 && P.rows.map(r => r.name).sort().join() === 'Jeeva,Ramu,Unassigned', 'stage filter Picking: Jeeva, Ramu, Unassigned');
const U = ctx.wlBuild(list, { hold: 'active', stage: 'unassigned' }); ok(U.rows.length === 1 && U.rows[0].unassigned && U.totals.total === 4, 'Unassigned chip: only the Unassigned bucket');
const Q = ctx.wlBuild(list, { hold: 'active', q: 'jeev' }); ok(Q.rows.length === 1 && Q.rows[0].name === 'Jeeva', 'search by staff name');
const Q2 = ctx.wlBuild([O('allocated', { picker_id: 1, dealer_name: 'Harsh Garments' }), O('allocated', { picker_id: 2, dealer_name: 'Other' })], { q: 'harsh' }); ok(Q2.rows.length === 1 && Q2.rows[0].name === 'Jeeva' && Q2.rows[0].total === 1, 'search by dealer name narrows counts');
ok(by.Jeeva.orders.length === 2 && by.Jeeva.orders.every(x => x.st === 'picking' || x.st === 'checkpack'), 'drill-down data: orders + stage per user');
const old = ctx.wlBuild([O('allocated', { picker_id: 1, order_date: '2026-12-01' }), O('allocated', { picker_id: 1, order_date: '2026-11-20' })], {}); ok(old.rows[0].orders[0].o.order_date === '2026-11-20', 'drill-down sorted oldest first');
ok(ctx.wlBuild([], {}).rows.length === 0 && ctx.wlBuild(null, {}).totals.total === 0, 'empty list is safe');
ok(ctx.wlAge({ order_date: ctx.today() }) === 0 && ctx.wlAge({ order_date: '' }) === null, 'age helper');
// ---- bulk punch gate
ok(ctx.hasBulkPunch() && ctx.punchOk(T()) && !ctx.punchOk(T({ hold: 1 })) && !ctx.punchOk(O('new')) && !ctx.punchOk(O('punched')), 'punchOk: Trylo new not on hold only');
ctx.S.m.features.bulk_punch = 0; ok(!ctx.hasBulkPunch(), 'old backend (no features.bulk_punch): feature off'); ctx.S.m.features.bulk_punch = 1;
// ---- nav / routes / wiring
ok(/\['\/wl', '[^']*', 'User workload', 'view'\]/.test(src), 'NAV item /wl is permission view (admin + manager only)');
ok(ctx.can('view', 'admin') && ctx.can('view', 'warehouse_manager') && ['biller', 'picker', 'checker', 'packer', 'dispatch', 'coordinator'].every(r => !ctx.can('view', r)), 'view permission: admin + manager only (staff nav stays clean)');
ok(/'\/wl': vWorkload/.test(src) && /function vWorkload\(v\) \{\s*if \(!isMgr\(\)\) return go\('\/q'\);/.test(src), 'route /wl -> vWorkload, non managers redirected');
ok(/call\('bulkPunch', p\)/.test(src) && /isUnknownAction\(e\)\) return toast\('Bulk punch ke liye naya backend \(Code_v57\)/.test(src), 'bulkPunch call + graceful old-backend message');
ok(/var canBPu = hasBulkPunch\(\) && qs === 'punching'/.test(src) && /var canFwd = !canBPu && canBulkFwd\(\)/.test(src), 'queue: bulk punch only on the Punching chip and only when the backend has it');
ok(html.indexOf('.wl-card') > 0 && html.indexOf('.bpu-list') > 0, 'workload + bulk punch styles present');
console.log(n + ' passed');
