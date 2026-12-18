// v63: assigned NAME decides who sees an order (Pramod 17 Dec: 'If picker is jeeva then why is it showing to arun user for picking'). Run: node test/assigned_only_v63.test.js
const assert = require('assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const root = path.join(__dirname, '..');
const src = fs.readFileSync(path.join(root, 'app.js'), 'utf8'), sw = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');
function grab(name) { const i = src.indexOf('function ' + name + '('); assert.ok(i >= 0, name); let d = 0, j = src.indexOf('{', i); for (; j < src.length; j++) { if (src[j] === '{') d++; else if (src[j] === '}' && --d === 0) break; } return src.slice(i, j + 1) + '\n'; }
function line(start) { const i = src.indexOf(start); assert.ok(i >= 0, start); return src.slice(i, src.indexOf('\n', i)) + '\n'; }
// Jeeva's login is named 'Jeeva Kumar' (username jeeva): the card shows the staff spelling 'Jeeva', which matches no login exactly.
const users = [{ id: 1, name: 'Jeeva Kumar', username: 'jeevak', role: 'picker' }, { id: 2, name: 'Arun', username: 'arun', role: 'picker' }, { id: 3, name: 'Lalit', username: 'lalit', role: 'checker' }, { id: 9, name: 'Pramod', username: 'admin', role: 'admin' }];
const ctx = { S: { user: users[1], m: { features: { strict_queue: 1, interchange_pc: 1 }, users } }, R: 'picker' };
vm.createContext(ctx);
vm.runInContext('function role() { return R; }\n' + ['nameKey', 'meIs', 'hasId', 'isPC', 'isMgr', 'strictQ', 'feat', 'hasInterchange', 'amPicker', 'amCP', 'myPunch', 'pcHeadOf', 'pcTag', 'pcQueueOk', 'pcHistOk', 'pcOnly', 'notOthersPick'].map(grab).join('') + line('var PC_ROLES = '), ctx);
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };
const as = (u, r) => { ctx.S.user = u; ctx.R = r || u.role; };
const [jeeva, arun, lalit, admin] = users;
ok(/im-warehouse-v6[34]'/.test(sw), 'sw cache v63');

const bug = { id: 50, stage: 'allocated', picker_id: 2, picker_name: 'Jeeva', checker_name: 'Lalit', hold: 0 };
as(arun); ok(!ctx.amPicker(bug) && ctx.pcHeadOf(bug) === '' && ctx.pcTag(bug) === '' && !ctx.pcQueueOk(bug), 'BUG CASE: picker_id Arun + picker_name "Jeeva" -> Arun does NOT see it in Picking (no Picking tag)');
as(jeeva); ok(!ctx.pcQueueOk(bug), 'name "Jeeva" is not the exact login name "Jeeva Kumar": stays with the manager (no other worker gets it)');
const exact = { id: 51, stage: 'allocated', picker_id: 2, picker_name: 'Jeeva Kumar', hold: 0 };
as(jeeva); ok(ctx.pcQueueOk(exact) && ctx.pcHeadOf(exact) === 'pick', 'picker_name = Jeeva Kumar matches the login: Jeeva sees it');
as(arun); ok(!ctx.pcQueueOk(exact), 'and Arun does not');
const mine = { id: 52, stage: 'allocated', picker_id: 1, picker_name: 'Arun', hold: 0 };
as(arun); ok(ctx.pcQueueOk(mine) && ctx.pcHeadOf(mine) === 'pick', 'Arun sees his own Picking order (stale id Jeeva, name Arun)');
as(jeeva); ok(!ctx.pcQueueOk(mine), 'Jeeva does not see Arun\'s order');
const idOnly = { id: 53, stage: 'allocated', picker_id: 2, picker_name: '', hold: 0 };
as(arun); ok(ctx.pcQueueOk(idOnly), 'blank picker_name: picker_id decides');
const held = { id: 54, stage: 'allocated', picker_name: 'Arun', hold: 1 };
as(arun); ok(!ctx.pcQueueOk(held), 'HOLD order not in a P/C/P Picking queue');
// Check & Pack
const cp = { id: 55, stage: 'picked', picker_name: 'Jeeva', checker_id: 2, checker_name: 'Lalit Kumar', hold: 0 };
as(arun); ok(!ctx.pcQueueOk(cp), 'Check & Pack: stale checker_id Arun + checker_name "Lalit Kumar" -> Arun does not see it');
as(lalit); ok(!ctx.pcQueueOk(cp), 'Lalit login name is Lalit, not "Lalit Kumar": manager only');
const cp2 = { id: 56, stage: 'picked', checker_id: 2, checker_name: 'Lalit', hold: 0 };
as(lalit, 'checker'); ok(ctx.pcQueueOk(cp2) && ctx.pcHeadOf(cp2) === 'cp', 'Lalit sees his Check & Pack order');
as(arun); ok(!ctx.pcQueueOk(cp2), 'Arun does not');
const pk = { id: 57, stage: 'allocated', picker_name: 'Jeeva', hold: 0 };
as(jeeva); ok(!ctx.pcQueueOk({ id: 58, stage: 'checked', checker_name: 'Jeeva' }), 'Billing (checked) orders are not in a P/C/P queue');
// admin / manager unchanged
as(admin, 'admin'); ok(ctx.pcQueueOk(bug) && ctx.pcHistOk(bug), 'admin sees everything');
as(admin, 'warehouse_manager'); ok(ctx.pcQueueOk(bug) && ctx.pcHistOk(bug), 'manager sees everything');
// side tabs
as(arun); const side = [{ id: 1, picker_name: 'Jeeva', checker_name: 'Lalit' }, { id: 2, picker_name: 'Arun', checker_name: 'Lalit' }, { id: 3, picker_name: 'Jeeva', checker_name: 'Arun' }];
ok(ctx.pcOnly(side).map(o => o.id).join() === '2,3', 'Ready / Delivered / Cancelled / Pending leftover: Arun sees only orders he picked or checked');
// wiring
ok(/filter\(pcQueueOk\)/.test(src) && (src.match(/pcOnly\(/g) || []).length >= 8, 'Meri queue + Store orders lists use pcQueueOk, side tabs use pcOnly');
console.log(n + ' passed');
