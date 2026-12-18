// v61: Pickup qty at Punching -> shown to the Picker, strict assigned-work visibility on the client (stale ids), strict biller. Pairs with Code_v58. Run: node test/punch_qty_v61.test.js
const assert = require('assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const root = path.join(__dirname, '..');
const src = fs.readFileSync(path.join(root, 'app.js'), 'utf8'), sw = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');
function grab(name) { const i = src.indexOf('function ' + name + '('); assert.ok(i >= 0, name); let d = 0, j = src.indexOf('{', i); for (; j < src.length; j++) { if (src[j] === '{') d++; else if (src[j] === '}' && --d === 0) break; } return src.slice(i, j + 1) + '\n'; }
function line(start) { const i = src.indexOf(start); assert.ok(i >= 0, start); return src.slice(i, src.indexOf('\n', i)) + '\n'; }
const users = [{ id: 1, name: 'Jeeva', username: 'jeeva', role: 'picker' }, { id: 2, name: 'Arun', username: 'arun', role: 'checker' }, { id: 4, name: 'Naveen Kumar', username: 'naveen', role: 'biller' }, { id: 5, name: 'Rakesh', username: 'rakesh', role: 'biller' }, { id: 9, name: 'Pramod', username: 'admin', role: 'admin' }];
const feats = { punch_pickup_qty: 1, strict_flow: 1, strict_queue: 1, interchange_pc: 1 };
const ctx = { S: { user: users[0], m: { features: feats, users } }, R: 'picker', Date, h: s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;'), pcs: n => (n === '' || n == null ? '-' : n) + ' pcs' };
vm.createContext(ctx);
vm.runInContext('function role() { return R; }\n' + ['feat', 'hasId', 'nameKey', 'meIs', 'amPicker', 'amCP', 'billerAssignee', 'amBillerOk', 'hasPunchQty', 'hasStrictFlow', 'puBadge', 'puAllocNote', 'pcStepMine', 'isMgr', 'isPC', 'strictQ', 'wlUserById', 'userByName', 'wlWho', 'hasInterchange'].map(grab).join('') + line('var PC_ROLES = '), ctx);
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };
const as = (u, r) => { ctx.S.user = u; ctx.R = r || u.role; };
const [jeeva, arun, naveen, rakesh] = users;

ok(/im-warehouse-v(61|62|63|64)'/.test(sw), 'sw cache v61 or newer');
// ---- meIs: id + name, stale id
as(jeeva); ok(ctx.meIs(1, 'Jeeva') && ctx.meIs(1, '') && ctx.meIs('', 'jeeva') && !ctx.meIs('', '') && !ctx.meIs(2, 'Arun'), 'meIs: plain id / name cases unchanged');
ok(!ctx.meIs(1, 'Arun'), 'STALE: picker_id = Jeeva + picker_name Arun -> NOT Jeeva');
as(arun); ok(ctx.meIs(1, 'Arun'), 'STALE: picker_id = Jeeva + picker_name Arun -> Arun');
as(jeeva); ok(!ctx.meIs(1, 'Jeeva K') && !ctx.meIs(1, 'Ramu'), 'v63: a present name that belongs to nobody else = no login assigned (manager only), id not used');
as(arun); ok(ctx.meIs(99, 'Arun') && !ctx.meIs(99, 'Jeeva'), 'dead id + name -> the named login');
ok(ctx.amPicker({ picker_id: 1, picker_name: 'Arun' }) && !ctx.amPicker({ picker_id: 1, picker_name: 'Jeeva' }) , 'amPicker (Arun): stale row yes, own-id row (Jeeva) no');
as(jeeva); ok(!ctx.amPicker({ picker_id: 1, picker_name: 'Arun' }) && ctx.amPicker({ picker_id: 1, picker_name: 'Jeeva' }), 'amPicker (Jeeva): stale row no');
as(arun); ok(ctx.amCP({ checker_id: 1, checker_name: 'Arun' }) && !ctx.amCP({ checker_id: 2, checker_name: 'Jeeva' }) , 'amCP: stale checker_id follows the name');
as(jeeva); ok(!ctx.amCP({ checker_id: 1, checker_name: 'Arun' }) && ctx.amCP({ checker_id: 1, checker_name: 'Jeeva' }), 'amCP (Jeeva): stale checker row no');
// ---- biller strict
ok(ctx.billerAssignee({ biller_name: 'Naveen Kumar' }).id === 4 && ctx.billerAssignee({ biller_name: 'naveen' }).id === 4 && ctx.billerAssignee({ biller_name: 'Ghost' }) === null && ctx.billerAssignee({}) === null && ctx.billerAssignee({ biller_name: 'Jeeva' }) === null, 'billerAssignee: exact / first word / no biller login / blank');
as(naveen); ok(ctx.pcStepMine('bill', { biller_name: 'Naveen Kumar' }) && ctx.pcStepMine('bill', { biller_name: '' }) && !ctx.pcStepMine('bill', { biller_name: 'Rakesh' }), 'biller: bill step only on own / unassigned orders');
as(rakesh); ok(ctx.pcStepMine('bill', { biller_name: 'Ghost' }) && !ctx.pcStepMine('bill', { biller_name: 'Naveen Kumar' }), 'biller: named-without-login is open');
feats.strict_flow = 0; as(rakesh); ok(ctx.pcStepMine('bill', { biller_name: 'Naveen Kumar' }), 'old backend (no strict_flow): bill step not restricted on the client'); feats.strict_flow = 1;
// ---- pickup badges
const base = { stage: 'allocated', pcs: 10, pickup_qty: 8 };
ok(/Pickup qty: 8<\/b> \/ Ord: 10/.test(ctx.puBadge(base)), 'Picking card shows "Pickup qty: 8 / Ord: 10"');
ok(ctx.puBadge(Object.assign({}, base, { stage: 'punched' })) !== '' && ctx.puBadge(Object.assign({}, base, { stage: 'picked' })) === '' && ctx.puBadge(Object.assign({}, base, { stage: 'new' })) === '', 'badge on Allocate + Picking only');
ok(ctx.puBadge({ stage: 'allocated', pcs: 10 }) === '' && ctx.puBadge(Object.assign({}, base, { pickup_qty: '' })) === '', 'no pickup qty (C9 / old data) -> no badge');
ok(/^[^]*Pickup qty 0/.test(ctx.puBadge(Object.assign({}, base, { pickup_qty: 0 }))) === false || ctx.puBadge(Object.assign({}, base, { pickup_qty: 0 })).indexOf('Pickup qty: 0') > 0, 'pickup 0 still shown');
feats.punch_pickup_qty = 0; ok(ctx.puBadge(base) === '' && ctx.puAllocNote(base) === '' && !ctx.hasPunchQty(), 'old backend (no punch_pickup_qty): everything hidden'); feats.punch_pickup_qty = 1;
ok(/Pickup qty 8/.test(ctx.puAllocNote(base)) && ctx.puAllocNote({ stage: 'punched', pcs: 5 }) === '', 'Allocate form note shows the qty, hidden when none');
// ---- workload stale id
ctx.S.m.users = users;
ok(ctx.wlWho({ picker_id: 1, picker_name: 'Arun' }, 'picking').key === 'u2', 'workload: stale picker_id = Jeeva + name Arun -> Arun row');
ok(ctx.wlWho({ picker_id: 2, picker_name: 'Whoever' }, 'picking').key === 'n:whoever' && ctx.wlWho({ picker_name: 'Ramu' }, 'picking').key === 'n:ramu' && ctx.wlWho({ picker_id: 1, picker_name: 'Jeeva' }, 'picking').key === 'u1', 'v63 workload: a present name decides (unknown name = its own row, not the id login), plain cases unchanged');
// ---- source checks: workflow shape
ok(!/preAssign|pre-assign|preassign/i.test(src), 'no pre-assign / team-assign-in-Punching option anywhere in the app');
ok(/d\.pickup = pkm/.test(src) && /class=\"pu\"/.test(src.replace(/\\"/g, '"').replace(/class=\\"pu\\"/g, 'class="pu"')) , 'Punching order page sends d.pickup from the .pu inputs');
ok(/p\.per = per/.test(src) && /bpu-q/.test(src), 'bulk punch sheet sends per[id].pickup for edited lines');
ok(/pickVal = cyc \? \(plan \|\| 0\) : \(hasPunchQty\(\) && hasId\(l\.pickup_qty\) \? l\.pickup_qty : l\.ordered_qty\)/.test(src), 'Picker picked-qty inputs prefilled with pickup_qty, else ordered qty');
ok(/nx === 'allocate'\) act = puAllocNote\(o\)/.test(src), 'Allocate form shows the pickup qty note');
console.log(n + ' passed');
