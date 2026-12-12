// v52 Return pickups: nav / perms / filter / card helpers from app.js (no browser). Run: node test/return_pickups_ui_v52.test.js
const assert = require('assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const root = path.join(__dirname, '..');
const src = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
const sw = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');
function grab(name) { const i = src.indexOf('function ' + name + '('); assert.ok(i >= 0, name); let d = 0, j = src.indexOf('{', i); for (; j < src.length; j++) { if (src[j] === '{') d++; else if (src[j] === '}' && --d === 0) break; } return src.slice(i, j + 1) + '\n'; }
function line(start) { const i = src.indexOf(start); assert.ok(i >= 0, start); return src.slice(i, src.indexOf('\n', i)) + '\n'; }
const ctx = { LS: { getItem: () => null }, S: { user: null, m: { features: { return_pickups: 1 } } } };
vm.createContext(ctx);
vm.runInContext('var R = "admin"; function role() { return R; }\n' + grab('can') + line('var NAV = ') + line('var RP_ORDER') + line('var RP_LBL') + line('var RP_CLS') + line('var RP_DEPLOY_MSG') + grab('hasRP') + grab('rpPill') + grab('rpHay') + grab('rpFilter') + grab('rpLinesTxt') + grab('rpAgeTxt') + grab('rpCsvRows') + 'function h(s){return String(s==null?"":s);} function dmy(d){return d?String(d).split("-").reverse().join("-"):"";}', ctx);
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };
const who = ['admin', 'warehouse_manager', 'coordinator', 'dispatch', 'picker', 'checker', 'packer', 'biller'].filter(r => ctx.can('rp', r));
assert.deepStrictEqual(who, ['admin', 'warehouse_manager', 'coordinator', 'dispatch']); n++;
ok(ctx.NAV.some(x => x[0] === '/rp' && x[3] === 'rp'), 'nav item /rp with perm rp');
ok(src.indexOf("if (p === '/rp' || p.indexOf('/rp/') === 0) return vRP(v, p);") > 0, 'route');
ok(/READ_ACTIONS = \{ rpList: 1, ooData: 1, ooGet: 1, ooImportPreview: 1, previewBills: 1, rpGet: 1, rpPhoto: 1,/.test(src), 'rpGet / rpPhoto keep cache; rpData (write/pull) is not a read action');
ok(!/READ_ACTIONS = \{[^}]*rpData: 1/.test(src), 'rpData is not cached as a read');
ok(/im-warehouse-v(5[3-9]|6[0-2])'/.test(sw), 'sw cache v53+');
ok(src.indexOf('RP_DEPLOY_MSG') > 0 && /isUnknownAction/.test(grab('vRP')) && /hasRP\(\)/.test(grab('vRP')) && /id="rp_old"/.test(grab('vRP')), 'old backend: deploy message, no crash');
ok(/Manage deployments > pencil > New version/.test(ctx.RP_DEPLOY_MSG) && !/New deployment/.test(ctx.RP_DEPLOY_MSG), 'deploy wording uses New version');
const rows = [
  { id: 1, ref: 'RR-0001', dealer_name: 'AAKARSHAN LINGERIE', area: 'Kamla Nagar', salesman: 'Ajay', approved_by: 'Pandeyji', status: 'to_pick', appr_qty: 15, lines: [{ item_name: 'Trylo Padded Bra 32B Black', appr_qty: 10, condition: 'Old stock' }, { item_name: 'C9 Brief Pack M', appr_qty: 5, condition: 'Damaged' }] },
  { id: 2, ref: 'RR-0002', dealer_name: 'GUPTA HOSIERY', area: 'Rohini', salesman: 'Anas', approved_by: 'Pramod', status: 'picked', appr_qty: 4, lines: [{ item_name: 'Trylo Slip L', appr_qty: 4, condition: 'Soiled / Daag' }] }
];
ok(rpEq(ctx.rpFilter(rows, { st: 'to_pick' }), ['RR-0001']), 'filter status');
ok(rpEq(ctx.rpFilter(rows, { area: 'Rohini' }), ['RR-0002']), 'filter area');
ok(rpEq(ctx.rpFilter(rows, { sm: 'Ajay' }), ['RR-0001']), 'filter salesman');
ok(rpEq(ctx.rpFilter(rows, { q: 'brief' }), ['RR-0001']), 'search by item');
ok(rpEq(ctx.rpFilter(rows, { q: 'rr-0002' }), ['RR-0002']), 'search by RR no');
ok(/Trylo Padded Bra 32B Black × 10/.test(ctx.rpLinesTxt(rows[0])) && /Old stock/.test(ctx.rpLinesTxt(rows[0])), 'item + approved qty + condition');
ok(/Pickup baaki/.test(ctx.rpPill('to_pick')) && /st-hold/.test(ctx.rpPill('to_pick')), 'pending pill');
ok(ctx.rpCsvRows(rows).length === 2 && ctx.rpCsvRows(rows)[0].Ref === 'RR-0001' && /Old stock/.test(ctx.rpCsvRows(rows)[0].Items), 'CSV one row per request');
ok(ctx.rpAgeTxt({ age_days: 4 }) === '4 din se approved' && ctx.rpAgeTxt({ age_days: 0 }) === 'Aaj approved', 'age text');
ok(/data-rph/.test(grab('drawRPDetail')) && /rpPick/.test(grab('drawRPDetail')) && /rpReceive/.test(grab('drawRPDetail')) && /rpAttempt/.test(grab('drawRPDetail')), 'detail: photos, pick, receive, attempt');
ok(/compressImg/.test(grab('drawRPDetail')), 'optional pick photo uses compressImg');
function rpEq(list, refs) { return list.map(p => p.ref).join() === refs.join(); }
console.log(n + ' passed');
