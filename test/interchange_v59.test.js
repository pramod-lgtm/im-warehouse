// v59: picker / checker / packer interchangeable per order (Jeeva + Arun). Pairs with Code_v56. Run: node test/interchange_v59.test.js
const assert = require('assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const root = path.join(__dirname, '..');
const src = fs.readFileSync(path.join(root, 'app.js'), 'utf8'), sw = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');
function grab(name) { const i = src.indexOf('function ' + name + '('); assert.ok(i >= 0, name); let d = 0, j = src.indexOf('{', i); for (; j < src.length; j++) { if (src[j] === '{') d++; else if (src[j] === '}' && --d === 0) break; } return src.slice(i, j + 1) + '\n'; }
function line(start) { const i = src.indexOf(start); assert.ok(i >= 0, start); return src.slice(i, src.indexOf('\n', i)) + '\n'; }
const users = [{ id: 1, name: 'Jeeva', role: 'picker' }, { id: 2, name: 'Arun', role: 'checker' }, { id: 3, name: 'Meena', role: 'packer' }, { id: 4, name: 'Naveen Kumar', role: 'biller' }, { id: 5, name: 'Pramod', role: 'admin' }];
const staff = [{ id: 11, name: 'Ramu', role: 'picker' }, { id: 12, name: 'Arun', role: 'picker' }, { id: 13, name: 'Sita', role: 'biller' }];
const ctx = { S: { user: users[1], m: { features: { checkpack: 1, my_bulk: 1, strict_queue: 1, interchange_pc: 1 }, users, staff, roles: { picker: 'Picker', checker: 'Checker & Packer', packer: 'Checker & Packer (old)', biller: 'Biller', admin: 'Admin' } } }, R: 'checker' };
vm.createContext(ctx);
vm.runInContext('function role() { return R; } function isStore(o){return o.source==="Karwa Marketing Store";}\n' +
  ['feat', 'hasCheckPack', 'hasMyBulk', 'hasInterchange', 'strictQ', 'isPC', 'hasId', 'isMgr', 'nameKey', 'meIs', 'userByName', 'cpPayload', 'noLoginWarn', 'amPicker', 'amCP', 'pcStepMine', 'stepRoles', 'pcHeadOf', 'pcTag', 'pcSplitHtml', 'mineBulkOk', 'mineLabel', 'notOthersPick', 'nextPickOrder', 'peopleAll', 'roleKeepsBilledInQueue'].map(grab).join('') +
  line('var PC_ROLES = ') + line('var STEP_ROLES_V58 = ') + line('var STEP_ROLES = '), ctx);
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };
const as = (u, r) => { ctx.S.user = u; ctx.R = r || u.role; };
const jeeva = users[0], arun = users[1];
const harsh = { id: 100, stage: 'allocated', picker_id: 1, picker_name: 'Jeeva', checker_id: 2, checker_name: 'Arun' };
const orderA = { id: 101, stage: 'allocated', picker_id: 2, picker_name: 'Arun', checker_id: 1, checker_name: 'Jeeva' };
ok(/im-warehouse-v(59|60|61|62|63)'/.test(sw), 'sw cache v59');
// STEP_ROLES
['pick', 'check', 'pack'].forEach(a => ['picker', 'checker', 'packer', 'admin', 'warehouse_manager'].forEach(r => ok(ctx.STEP_ROLES[a].includes(r), a + ' allows ' + r)));
ok(!ctx.STEP_ROLES.pick.includes('biller') && !ctx.STEP_ROLES.check.includes('biller') && !ctx.STEP_ROLES.bill.includes('picker'), 'biller cannot pick / check; picker cannot bill');
// old backend keeps the v58 table
ctx.S.m.features.interchange_pc = 0; ok(ctx.stepRoles('check').join() === ctx.STEP_ROLES_V58.check.join() && !ctx.stepRoles('check').includes('picker'), 'old backend: v58 role table (no interchange)');
ctx.S.m.features.interchange_pc = 1; ok(ctx.stepRoles('check').includes('picker'), 'Code_v56: interchange role table');
// assignment decides the step (Jeeva + Arun)
as(arun); ok(ctx.amCP(harsh) && !ctx.amPicker(harsh) && ctx.amPicker(orderA) && !ctx.amCP(orderA), 'Arun: Checker & Packer on Harsh, Picker on Order A');
ok(!ctx.pcStepMine('pick', harsh) && ctx.pcStepMine('pick', orderA), 'Arun can pick Order A, not Harsh');
ok(ctx.pcStepMine('check', { ...harsh, stage: 'picked' }) && !ctx.pcStepMine('check', { ...orderA, stage: 'picked' }), 'Arun can check Harsh (picked), not Order A');
ok(ctx.pcStepMine('bill', harsh), 'non-pick/check steps are not filtered');
as(jeeva); ok(ctx.pcStepMine('pick', harsh) && !ctx.pcStepMine('pick', orderA) && ctx.pcStepMine('check', { ...orderA, stage: 'picked' }), 'Jeeva (picker login): picks Harsh, checks Order A');
as(users[4], 'admin'); ok(ctx.pcStepMine('pick', harsh) && ctx.pcStepMine('check', harsh), 'admin not filtered');
// heads
as(arun);
ok(ctx.pcHeadOf(orderA) === 'pick' && ctx.pcHeadOf(harsh) === '', 'Arun: Order A under Picking, Harsh NOT under Picking');
const harshP = { ...harsh, stage: 'picked' };
ok(ctx.pcHeadOf(harshP) === 'cp', 'after Jeeva picks, Harsh is under Check & Pack for Arun');
ok(ctx.pcHeadOf({ ...orderA, hold: 1 }) === '', 'hold: no head');
ok(/Picking/.test(ctx.pcTag(orderA)) && /Check & Pack/.test(ctx.pcTag(harshP)) && ctx.pcTag(harsh) === '', 'card tag: Picking / Check & Pack');
ok(/Picking <b>1<\/b>.*Check &amp; Pack <b>1<\/b>/.test(ctx.pcSplitHtml([orderA, harshP, harsh], '')) && ctx.pcSplitHtml([orderA], 'picking') === '', 'Sab summary splits Picking vs Check & Pack');
const oldBilled = { id: 102, stage: 'billed', checker_id: '', checker_name: 'Arun', packer_name: 'Arun' };
ok(ctx.pcHeadOf(oldBilled) === 'cp', 'legacy billed order shows under Check & Pack for its Checker & Packer');
// bulk
ok(ctx.mineBulkOk(orderA) && ctx.mineBulkOk(harshP) && ctx.mineBulkOk(oldBilled) && !ctx.mineBulkOk({ ...orderA, hold: 1 }) && !ctx.mineBulkOk({ stage: 'checked' }), 'bulk ticks: allocated + picked + billed, not hold');
ok(ctx.mineLabel([orderA], 'picking') === 'Bulk pick → Checker & Packer' && ctx.mineLabel([harshP], 'checkpack') === 'Bulk Check & Pack' && ctx.mineLabel([orderA, harshP], '') === 'Bulk pick + Check & Pack', 'bulk button label follows selection');
ok(ctx.mineLabel([], 'checkpack') === 'Bulk Check & Pack' && /^Bulk pick/.test(ctx.mineLabel([], 'picking')), 'empty selection label follows head');
// auto-next never jumps to someone else's order or a Check & Pack order
const L = [{ id: 1, stage: 'allocated', picker_id: 2, picker_name: 'Arun', order_date: '2026-12-02' }, { id: 2, stage: 'allocated', picker_id: 1, picker_name: 'Jeeva', order_date: '2026-12-01' }, { id: 3, stage: 'picked', checker_id: 2, order_date: '2026-11-01' }, { id: 4, stage: 'allocated', picker_id: 2, order_date: '2026-12-03', priority: 'Urgent' }, { id: 5, stage: 'allocated', picker_id: 2, order_date: '2026-11-30' }];
ok(ctx.nextPickOrder(L, 5).id === 4, 'auto next: Arun urgent own Picking order first');
ok(ctx.nextPickOrder(L.filter(o => o.id !== 4), 5).id === 1, "auto next: skips Jeeva's order (2) and picked Check & Pack order (3)");
ok(ctx.nextPickOrder([L[1], L[2]], 5) === null, 'auto next: none when only others\' / Check & Pack orders left');
// dropdowns
as(arun);
const pk = ctx.peopleAll('picker').map(x => x.name), cp = ctx.peopleAll('checker').map(x => x.name);
ok(pk.slice(0, 3).join() === 'Jeeva,Arun,Meena' && cp.slice(0, 3).join() === 'Jeeva,Arun,Meena', 'Picker and Checker & Packer dropdowns list ALL picker / checker / packer logins first');
ok(pk.indexOf('Ramu') === 3 && pk.filter(x => x === 'Arun').length === 1 && pk.filter(x => x === 'Jeeva').length === 1, 'staff names after logins, no duplicate (staff Arun hidden behind login Arun)');
ok(pk.includes('Naveen Kumar') && pk.indexOf('Naveen Kumar') > pk.indexOf('Ramu'), 'other roles still listed after');
ctx.S.m.features.interchange_pc = 0; ok(ctx.peopleAll('picker')[0].name === 'Jeeva' && ctx.peopleAll('picker')[1].name === 'Ramu', 'old backend: dropdown order unchanged (picker first)'); ctx.S.m.features.interchange_pc = 1;
// assignee resolution
ok(ctx.userByName('Arun', ['picker']).id === 2 && ctx.userByName('Jeeva', ['checker', 'packer']).id === 1, 'Arun resolves as picker, Jeeva as Checker & Packer');
ok(ctx.noLoginWarn('Arun', ['picker']) === '' && ctx.noLoginWarn('Jeeva', ['checker', 'packer']) === '' && ctx.noLoginWarn('Ramu', ['picker']) !== '', 'no false "no login" warning for P/C/P logins; staff-only name still warns');
const pl = ctx.cpPayload('Jeeva', {}); ok(pl.checker_id === 1 && pl.checker_name === 'Jeeva' && pl.packer_name === 'Jeeva', 'cpPayload: picker-role login becomes Checker & Packer');
// queue keeps billed for picker login
as(jeeva); ok(ctx.roleKeepsBilledInQueue(), 'picker login keeps billed (packing) orders in queue under Code_v56');
// source wiring
const vq = src.slice(src.indexOf('function vQueue('), src.indexOf('function vQueue(') + 60000);
ok(/hasInterchange\(\) \? isPC\(\) && \(qs === '' \|\| qs === 'picking' \|\| qs === 'checkpack'\) && f\.some\(mineBulkOk\)/.test(vq), 'Meri queue: bulk button for any P/C/P login in Sab / Picking / Check & Pack');
ok(/pcSplitHtml\(f, qs\)/.test(vq) && /\['allocate', 'billing', 'dup'\]\.indexOf\(x\[0\]\) < 0/.test(vq), 'Meri queue: Picking / Check & Pack heads with split counts; Allocate / Billing hidden for P/C/P');
ok(/openBulkMine\(c,/.test(vq) && /mineLabel\(c, qs\)/.test(vq), 'bulk button routes to openBulkMine');
const obf = grab('openBulkForward');
ok(/call\(mine \? 'bulkMine' : 'bulkForward', p\)/.test(obf) && /\['pick', 'check', 'pack'\]\.indexOf\(a\) < 0/.test(obf) && /bf_pcp/.test(obf) && /Checker & Packer chunein/.test(obf), 'mixed bulk sheet: bulkMine, only pick / check / pack, Checker & Packer picker for picking orders');
ok(/isPC\(\)\) return goNextPick/.test(grab('vOrder')) && /pcStepMine\(nx, o\)/.test(grab('vOrder')), 'order page: assignment-gated actions + auto next for any P/C/P login');
ok(/function openBulkMine\(orders, after\)/.test(src) && /openBulkPick\(orders, after\)/.test(grab('openBulkMine')), 'allocated-only selection keeps the v57 bulk pick sheet');
console.log(n + ' passed');
