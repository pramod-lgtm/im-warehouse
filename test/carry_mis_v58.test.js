// v58: carry forward (isCarried / qDateIn), manager Mark Delivered gating, Monthwise MIS filter, Month mode in Performance / Fulfilment. Run: node test/carry_mis_v58.test.js
const assert = require('assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const root = path.join(__dirname, '..'), src = fs.readFileSync(path.join(root, 'app.js'), 'utf8'), sw = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');
function grab(name) { const i = src.indexOf('function ' + name + '('); assert.ok(i >= 0, name); let d = 0, j = src.indexOf('{', i); for (; j < src.length; j++) { if (src[j] === '{') d++; else if (src[j] === '}' && --d === 0) break; } return src.slice(i, j + 1) + '\n'; }
const ctx = { S: { user: { id: 1, role: 'warehouse_manager' }, m: { features: { mgr_deliver: 1 } } } };
vm.createContext(ctx);
vm.runInContext('var R = "warehouse_manager"; function role() { return R; } function today() { return "2026-12-12"; } function isMgr() { return R === "admin" || R === "warehouse_manager"; }\n' + ['feat', 'oYmd', 'curMonthKey', 'isCarried', 'qDateIn', 'hasMgrDeliver', 'canMgrDeliverUi', 'misRowsFilter'].map(grab).join(''), ctx);
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };
ok(/im-warehouse-v(59|60|61|62|63|64)'/.test(sw), 'sw cache v59');
ok(ctx.isCarried({ order_date: '2026-11-20', stage: 'allocated' }) && ctx.isCarried({ order_date: '20-11-2026', stage: 'packed', hold: 1 }) && ctx.isCarried({ order_date: '2026-11-20', stage: 'dispatched' }), 'last month not executed / HOLD / dispatched = carried');
ok(!ctx.isCarried({ order_date: '2026-11-20', stage: 'delivered' }) && !ctx.isCarried({ order_date: '2026-11-20', stage: 'cancelled' }) && !ctx.isCarried({ order_date: '2026-12-01', stage: 'new' }), 'delivered / cancelled / current month not carried');
ok(ctx.isCarried({ order_date: '2026-11-20', stage: 'delivered', pending_status: 'open', pending_qty: 2 }) && ctx.isCarried({ order_date: '2026-12-02', stage: 'new', carried: 1 }), 'open leftover and server flag');
const r = ['2026-12-01', '2026-12-12'];
ok(ctx.qDateIn({ order_date: '2026-11-03', stage: 'new' }, r, 'month') && !ctx.qDateIn({ order_date: '2026-11-03', stage: 'new' }, r, 'range') && ctx.qDateIn({ order_date: '2026-12-05' }, r, 'month'), 'Is mahine includes carried, explicit range does not');
ok(ctx.canMgrDeliverUi({ stage: 'allocated', order_date: '2026-12-02' }) && ctx.canMgrDeliverUi({ stage: 'delivered', order_date: '2026-11-02' }) && !ctx.canMgrDeliverUi({ stage: 'delivered', order_date: '2026-12-02' }) && !ctx.canMgrDeliverUi({ stage: 'cancelled', order_date: '2026-11-02' }), 'Mark Delivered allowed stages');
ctx.R = 'picker'; ok(!ctx.canMgrDeliverUi({ stage: 'allocated', order_date: '2026-12-02' }), 'picker cannot'); ctx.R = 'admin';
ctx.S.m.features = {}; ok(!ctx.canMgrDeliverUi({ stage: 'allocated', order_date: '2026-12-02' }), 'hidden on old backend (no mgr_deliver feature)');
const rows = [{ kind: 'carried', status: 'open', hold: 1, dealer_name: 'Gupta', order_no: 'A1', track_no: '', brands: 'C9', source: '' }, { kind: 'received', status: 'delivered', hold: 0, dealer_name: 'Sharma', order_no: 'B2', track_no: '', brands: 'TRYLO', source: '' }];
ok(ctx.misRowsFilter(rows, { kind: 'carried' }).length === 1 && ctx.misRowsFilter(rows, { st: 'hold' }).length === 1 && ctx.misRowsFilter(rows, { q: 'trylo' }).length === 1 && ctx.misRowsFilter(rows, {}).length === 2, 'MIS search / kind / status filters');
ok(/\['\/mis', '📅', 'Monthwise MIS', 'view'\]/.test(src) && /'\/mis': vMis/.test(src), 'Monthwise MIS nav + route (view = admin + manager)');
ok((src.match(/\['month', 'Month'\]/g) || []).length === 2 && /payload\.month = f\.month/.test(src), 'Month mode in Performance + Fulfilment');
ok(/markDelivered/.test(grab('openMgrDeliver')) && /qmdl/.test(src) && /id=\\"mdl\\"|id="mdl"/.test(src), 'Mark Delivered single + bulk wired');
console.log(n + ' passed');
