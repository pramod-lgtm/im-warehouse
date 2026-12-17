// v63b: picker / Checker & Packer can be any login role; picker only marks done (no C&P choice). Run: node test/anyrole_flow_v63b.test.js
const assert = require('assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const root = path.join(__dirname, '..');
const src = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
function grab(name) { const i = src.indexOf('function ' + name + '('); assert.ok(i >= 0, name); let d = 0, j = src.indexOf('{', i); for (; j < src.length; j++) { if (src[j] === '{') d++; else if (src[j] === '}' && --d === 0) break; } return src.slice(i, j + 1) + '\n'; }
function line(start) { const i = src.indexOf(start); assert.ok(i >= 0, start); return src.slice(i, src.indexOf('\n', i)) + '\n'; }
const users = [{ id: 1, name: 'Jeeva', username: 'jeeva', role: 'picker' }, { id: 2, name: 'Arun', username: 'arun', role: 'picker' }, { id: 3, name: 'Lalit', username: 'lalit', role: 'checker' }, { id: 4, name: 'Vishal', username: 'vishal', role: 'biller' }, { id: 5, name: 'Deepak', username: 'deepak', role: 'dispatch' }, { id: 9, name: 'Pramod', username: 'admin', role: 'admin' }];
const ctx = { S: { user: users[3], m: { features: { strict_queue: 1, interchange_pc: 1, strict_flow: 1 }, users } }, R: 'biller' };
vm.createContext(ctx);
vm.runInContext('function role() { return R; }\n' + ['nameKey', 'meIs', 'hasId', 'isPC', 'isMgr', 'strictQ', 'feat', 'hasInterchange', 'hasStrictFlow', 'amPicker', 'amCP', 'myPunch', 'billerAssignee', 'amBillerOk', 'pcHeadOf', 'pcStepMine', 'stepRoles', 'pcQueueOk'].map(grab).join('') + line('var PC_ROLES = ') + line('var STEP_ROLES = ') + line('var STEP_ROLES_V58 = '), ctx);
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };
const as = (u, r) => { ctx.S.user = u; ctx.R = r || u.role; };
const [jeeva, arun, lalit, vishal, deepak, admin] = users;
const picking = { id: 1, stage: 'allocated', picker_name: 'Vishal', checker_name: 'Deepak', hold: 0 };
as(vishal); ok(ctx.stepRoles('pick').includes('biller') && ctx.pcStepMine('pick', picking) && ctx.pcQueueOk(picking) && ctx.pcHeadOf(picking) === 'pick', 'biller Vishal allocated as picker: sees it in Picking and may pick');
as(deepak); ok(!ctx.pcQueueOk(picking) && !ctx.pcStepMine('pick', picking), 'before pick: C&P Deepak does not see / pick it');
as(jeeva); ok(!ctx.pcQueueOk(picking), 'other picker Jeeva does not see it');
const picked = { id: 1, stage: 'picked', picker_name: 'Vishal', checker_name: 'Deepak', hold: 0 };
as(deepak); ok(ctx.stepRoles('check').includes('dispatch') && ctx.pcQueueOk(picked) && ctx.pcStepMine('check', picked) && ctx.pcHeadOf(picked) === 'cp', 'after pick: dispatch Deepak allocated as C&P sees it in Check & Pack and may check');
as(vishal); ok(!ctx.pcQueueOk(picked) && !ctx.pcStepMine('check', picked), 'after pick: picker Vishal no longer sees it and cannot check');
as(lalit); ok(!ctx.pcQueueOk(picked), 'after pick: other checker Lalit does not see it');
const billing = { id: 2, stage: 'checked', biller_name: 'Vishal', hold: 0 };
as(vishal); ok(ctx.pcQueueOk(billing), 'biller still sees own Billing orders');
const other = { id: 3, stage: 'allocated', picker_name: 'Jeeva', hold: 0 };
as(vishal); ok(!ctx.pcQueueOk(other), 'biller does not see Picking orders of others');
as(admin, 'admin'); ok(ctx.pcQueueOk(other) && ctx.pcStepMine('pick', other), 'admin sees / acts on all');
// picker does not allocate C&P
ok(!/w_cp/.test(src) && !/bp_cp/.test(src) && !/bf_pcp/.test(src), 'pick screens (order page, bulk pick, mixed bulk) no longer ask the picker to choose Checker & Packer');
ok(/Allocate par assign hua/.test(src), 'order page pick shows the allocated Checker & Packer as read-only info');
console.log(n + ' passed');
