// v51 Online orders: nav / perms / summary helpers from app.js (no browser). Run: node test/online_orders_ui_v51.test.js
const assert = require('assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const src = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');
function grab(name) { const i = src.indexOf('function ' + name + '('); assert.ok(i >= 0, name); let d = 0, j = src.indexOf('{', i); for (; j < src.length; j++) { if (src[j] === '{') d++; else if (src[j] === '}' && --d === 0) break; } return src.slice(i, j + 1) + '\n'; }
function line(start) { const i = src.indexOf(start); assert.ok(i >= 0, start); return src.slice(i, src.indexOf('\n', i)) + '\n'; }
const ctx = { LS: { getItem: () => null }, S: { user: null } };
vm.createContext(ctx);
vm.runInContext('var R = "admin"; function role() { return R; }\n' + grab('can') + line('var NAV = ') + line('var OO_ORDER') + line('var OO_LBL') + grab('ooAgeOf') + grab('ooSumm') + grab('ooHay') + grab('ooAgeDays'), ctx);
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };
const who = ['admin', 'warehouse_manager', 'coordinator', 'dispatch', 'picker', 'checker', 'packer', 'biller'].filter(r => ctx.can('oo', r));
assert.deepStrictEqual(who, ['admin', 'warehouse_manager', 'coordinator', 'dispatch']); n++;
ok(ctx.NAV.some(x => x[0] === '/oo' && x[3] === 'oo'), 'nav item /oo with perm oo');
ok(src.indexOf("if (p === '/oo' || p.indexOf('/oo/') === 0) return vOO(v, p);") > 0, 'route');
ok(/READ_ACTIONS = \{ rpList: 1, ooData: 1, ooGet: 1, ooImportPreview: 1, previewBills: 1,/.test(src), 'oo reads keep cache (writes clear it)');
const L = [{ platform: 'Flipkart', status: 'shipped', qty: 1, invoice_amount: 332, age: 0 }, { platform: 'Amazon', status: 'pending', qty: 2, invoice_amount: 700, age: 4 }, { platform: 'Amazon', status: 'pending', qty: 1, age: 1 }, { platform: 'Myntra', status: 'returned', qty: 1, age: 2 }];
const s = ctx.ooSumm(L, 2);
ok(s.total.lines === 4 && s.total.pending === 2 && s.total.aging === 1 && s.total.qty === 5 && s.total.amount === 1032, 'summary totals + aging N=2');
ok(s.rows[0].platform === 'Amazon' && s.rows[0].aging === 1, 'platform rows sorted by lines');
ok(ctx.ooHay({ platform_order_id: 'od1', tracking_id: 'MYEC1', buyer_name: 'Adeeba' }).indexOf('ADEEBA') >= 0, 'search hay upper');
ok(ctx.ooAgeDays() === 2, 'default N = 2 days');
ok(src.indexOf('OO_DEPLOY_MSG') > 0 && /Unknown action/.test(grab('vOO')), 'old backend: deploy message instead of crash');
ok(/var OO_TPL_HEAD = \[[^\]]*'Tracking ID', 'Courier', 'Despatch Date'\]/.test(src), 'template header has Courier + Despatch Date');
ok(src.indexOf('href="Online_Orders_Daily_Template.xlsx" download') > 0 && fs.existsSync(path.join(__dirname, '..', 'Online_Orders_Daily_Template.xlsx')) && /Online_Orders_Daily_Template\.xlsx/.test(fs.readFileSync(path.join(__dirname, '..', 'sw.js'), 'utf8')), 'XLSX template linked, in repo and in sw cache');
console.log(n + ' passed');
