/* IM Warehouse frontend: static PWA. Talks to Apps Script JSON API (POST text/plain). */
(function () {
'use strict';
var $ = function (id) { return document.getElementById(id); };
var LS = window.localStorage;
var S = { token: LS.getItem('imw_token'), user: JSON.parse(LS.getItem('imw_user') || 'null'), m: null };
function apiUrl() { return LS.getItem('imw_api') || (window.IM_WAREHOUSE_CONFIG || {}).apiUrl || ''; }
function h(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function today() { return new Date(Date.now() + 330 * 60000).toISOString().slice(0, 10); }
function tm(iso) { if (!iso) return '-'; var t = new Date(new Date(iso).getTime() + 330 * 60000), hh = t.getUTCHours(), mm = t.getUTCMinutes(); return t.getUTCDate() + '/' + (t.getUTCMonth() + 1) + ' ' + ((hh % 12) || 12) + ':' + (mm < 10 ? '0' : '') + mm + (hh < 12 ? 'am' : 'pm'); }
function mins(m) { if (m == null || m === '') return '-'; m = Math.round(m); return m >= 60 ? Math.floor(m / 60) + 'h ' + (m % 60) + 'm' : m + 'm'; }
function inr(n) { return 'Rs ' + Math.round(Number(n) || 0).toLocaleString('en-IN'); }
function pcs(n) { return (n === '' || n == null ? '-' : Math.round(Number(n) || 0).toLocaleString('en-IN')) + ' pcs'; }
var BOX_TYPES = [['baby_box', 'Baby box'], ['carton', 'Carton']];
function parseBoxTypes(o) {
  var t = { baby_box: 0, carton: 0 };
  if (!o) return t;
  var raw = o.box_types, parsed = null;
  if (raw && typeof raw === 'object') parsed = raw;
  else if (raw) { try { parsed = JSON.parse(raw); } catch (e) { parsed = null; } }
  if (parsed) {
    var b = Number(parsed.baby_box), c = Number(parsed.carton);
    if (b > 0 && b === Math.floor(b)) t.baby_box = b;
    if (c > 0 && c === Math.floor(c)) t.carton = c;
  }
  if (o.baby_boxes != null && o.baby_boxes !== '') { var bb = Number(o.baby_boxes); if (bb > 0 && bb === Math.floor(bb)) t.baby_box = bb; }
  if (o.carton_boxes != null && o.carton_boxes !== '') { var cc = Number(o.carton_boxes); if (cc > 0 && cc === Math.floor(cc)) t.carton = cc; }
  return t;
}
function formatBoxes(o) {
  if (!o) return '';
  var t = parseBoxTypes(o), parts = [];
  if (t.baby_box > 0) parts.push(t.baby_box + (t.baby_box === 1 ? ' baby box' : ' baby boxes'));
  if (t.carton > 0) parts.push(t.carton + (t.carton === 1 ? ' carton' : ' cartons'));
  if (parts.length) return parts.join(' + ');
  var n = Number(o.boxes);
  return n > 0 ? n + (n === 1 ? ' box' : ' boxes') : '';
}
function packBoxFormHtml() {
  return '<label>Box type</label><div class="seg" id="bxtypes">' +
    BOX_TYPES.map(function (x) { return '<button type="button" class="sm" data-bt="' + x[0] + '" id="bt_' + x[0] + '">' + x[1] + '</button>'; }).join('') +
    '</div><div class="grid2" id="bxcounts">' +
    BOX_TYPES.map(function (x) { return '<div id="bxrow_' + x[0] + '" class="hidden"><label>' + x[1] + ' kitne</label><input id="bx_' + x[0] + '" type="number" min="1" value="1"></div>'; }).join('') +
    '</div><p class="small muted" id="bxtotal">Total: 0 boxes</p>';
}
function packBoxSum() {
  var tot = 0;
  BOX_TYPES.forEach(function (x) {
    var btn = $('bt_' + x[0]), row = $('bxrow_' + x[0]);
    var on = btn && btn.classList.contains('on');
    if (row) row.classList.toggle('hidden', !on);
    if (on) tot += Math.max(0, Math.floor(Number(val('bx_' + x[0])) || 0));
  });
  var el = $('bxtotal'); if (el) el.textContent = 'Total: ' + tot + ' box' + (tot === 1 ? '' : 'es');
  return tot;
}
function bindPackBoxInputs() {
  BOX_TYPES.forEach(function (x) {
    var b = $('bt_' + x[0]), inp = $('bx_' + x[0]);
    if (b) b.onclick = function () { b.classList.toggle('on'); if (b.classList.contains('on') && inp && !inp.value) inp.value = '1'; packBoxSum(); };
    if (inp) inp.oninput = packBoxSum;
  });
  packBoxSum();
}
function packBoxPayload() {
  var t = { baby_box: 0, carton: 0 }, any = false;
  BOX_TYPES.forEach(function (x) {
    var b = $('bt_' + x[0]);
    if (!(b && b.classList.contains('on'))) return;
    any = true;
    var n = Number(val('bx_' + x[0]));
    if (!(n > 0) || n !== Math.floor(n)) { t.error = x[1] + ' ki ginti poori sankhya mein daalein'; return; }
    t[x[0]] = n;
  });
  if (t.error) return t;
  if (!any) return { error: 'Baby box ya carton chunein' };
  var tot = t.baby_box + t.carton;
  if (!(tot > 0)) return { error: 'Baby box ya carton ki ginti daalein' };
  t.boxes = tot;
  t.box_types = JSON.stringify({ baby_box: t.baby_box, carton: t.carton });
  return t;
}

function dmy(d) { return d ? String(d).split('-').reverse().join('-') : ''; }
function val(id) { var e = $(id); return e ? e.value.trim() : ''; }
var pending = 0; function busy(d) { pending += d; $('loading').classList.toggle('hidden', pending <= 0); }
function toast(m, t) { var e = $('toast'); e.textContent = m; e.className = 'toast ' + (t || 'ok'); clearTimeout(e._h); e._h = setTimeout(function () { e.className = 'toast hidden'; }, 4000); }
function fail(e) { toast(e && e.message || String(e), 'err'); }
/** v44: if the server says busy (lock held by another save / sync), nothing was saved, so retry up to 2 times by itself. */
function call(action, data, quiet) {
  var tries = 0;
  function attempt() {
    return call1_(action, data, quiet).catch(function (e) {
      if (!(e && e.busy) || tries >= 2) throw e;
      tries++; toast('Server busy hai, ' + (tries * 8) + ' sec mein apne aap dobara try kar rahe hain (' + tries + '/2)...', 'err');
      return new Promise(function (res) { setTimeout(res, tries * 8000); }).then(attempt);
    });
  }
  return attempt();
}
function call1_(action, data, quiet) {
  var url = apiUrl(); if (!url) { go('/setup'); return Promise.reject(new Error('API link set nahi hai. Setup screen par /exec link daalein.')); }
  if (!quiet) busy(1);
  return fetch(url, { method: 'POST', redirect: 'follow', credentials: 'omit', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ token: S.token, action: action, data: data || {} }) })
    .then(function (r) { if (!r.ok) throw new Error('Server error ' + r.status); return r.text(); })
    .then(function (s) { try { return JSON.parse(s); } catch (e) { throw new Error('Bad response. API link / deployment (Anyone access) check karein.'); } },
      function (e) { throw new Error(/Server/.test(e.message) ? e.message : 'Network problem, internet check karein.'); })
    .then(function (r) { if (!quiet) busy(-1); if (!r.ok) { if (r.auth === false) signOut(true); var er = new Error(r.error); if (r.busy) er.busy = 1; throw er; } if (!READ_ACTIONS[action]) cacheClear(); return r.data; }, function (e) { if (!quiet) busy(-1); throw e; });
}
function signOut(local) { if (!local) call('logout', {}, true).catch(function () {}); cacheClear(true); S.token = null; S.user = null; S.m = null; LS.removeItem('imw_token'); LS.removeItem('imw_user'); go('/login'); }
function masters(force) {
  if (S.m && !force) return Promise.resolve(S.m);
  if (mBoot && !force) { mBoot = false; var c = cacheGet('m'); if (c && c.v && c.v.stages) { S.m = c.v; S.mStale = true; return Promise.resolve(S.m); } }
  mBoot = false;
  return call('masters').then(function (m) { S.m = m; S.mStale = false; cacheSet('m', m); return m; });
}
function refreshMastersQuiet() { if (!S.mStale) return; S.mStale = false; call('masters', {}, true).then(function (m) { S.m = m; cacheSet('m', m); }).catch(function () { S.mStale = true; }); }
function role() { return S.user && S.user.role; }
function isMgr() { return role() === 'admin' || role() === 'warehouse_manager'; }
function isAdmin() { return role() === 'admin'; }
function can(p, r) { if (p === 'oxapprove') return feat('outside_despatch') && oxIsApprover(); var P = { merge: ['admin', 'warehouse_manager'], view: ['admin', 'warehouse_manager'], bills: ['admin', 'warehouse_manager', 'biller'], hold: ['admin', 'warehouse_manager', 'biller', 'coordinator'], holdmgr: ['admin', 'warehouse_manager', 'coordinator'], delivery: ['admin', 'warehouse_manager', 'dispatch'], sync: ['admin', 'warehouse_manager', 'biller'], manage: ['admin'], recvtime: ['admin', 'warehouse_manager'], routes: ['admin', 'warehouse_manager', 'coordinator'], pendingexec: ['admin', 'warehouse_manager'], bulkfwd: ['admin', 'warehouse_manager'], bulkdeliv: ['admin', 'warehouse_manager', 'dispatch'], po: ['admin', 'warehouse_manager', 'coordinator'], pomgr: ['admin', 'warehouse_manager'], oo: ['admin', 'warehouse_manager', 'coordinator', 'dispatch'], rp: ['admin', 'warehouse_manager', 'coordinator', 'dispatch'] }; return (P[p] || []).indexOf(r || role()) >= 0; }
function stageLbl(s) { return (S.m && S.m.stage_label[s]) || s; }
function ono(o) { return o.order_no || (/^W-/.test(o.src_id) ? o.src_id : '#' + o.id); }
function trk(o) { return o.track_no ? '<span class="trk">' + h(o.track_no) + '</span> ' : ''; }
function srcOf(o) { return o.source || 'Sales Tracker'; }
function canNew() { return ['admin', 'warehouse_manager', 'dispatch'].indexOf(role()) >= 0; }
// ---------------- v57: Checker & Packer (one role), strict own-queue, bulk pick, auto next, Trylo punch user
function feat(k) { return !!(S.m && S.m.features && S.m.features[k]); }
function hasCheckPack() { return feat('checkpack'); }
/** v57b: backend Code_v54 final flow: Check & Pack in one step (boxes with the check), Billing -> Ready for despatch. Old backend: check, bill, pack as before. */
function hasCP2() { return feat('checkpack_v2'); }
function boxChosen() { return !!document.querySelector('#bxtypes .on'); }
function hasMyBulk() { return feat('my_bulk'); }
function isCP(r) { r = r || role(); return r === 'checker' || r === 'packer'; }
function nameKey(s) { return String(s == null ? '' : s).toLowerCase().replace(/[^a-z0-9]/g, ''); }
/** Same rule as backend userIs_: by id when present, else exact name / username. */
function meIs(id, name) {
  var u = S.user; if (!u) return false;
  var k = nameKey(name), nameMe = !!k && (k === nameKey(u.name) || k === nameKey(u.username));
  /* v63: the NAME shown on the card (P: / C: / Pk:) decides. When a name is present, only the login with that exact name / username is the assignee, whatever the id says
     (a stale picker_id = Arun with picker_name = Jeeva, where Jeeva has no login or a different spelling, used to show the order to Arun). Id is used only when the name is blank. */
  if (k) return nameMe;
  return id !== '' && id != null && isFinite(Number(id)) && Number(id) === Number(u.id);
}
function myPunch(o) { return !!o && o.stage === 'new' && !!Number(o.needs_punch) && (o.punch_user_id ? Number(o.punch_user_id) === Number(S.user && S.user.id) : meIs('', o.punch_name)); }
/** Login (user) by exact name, preferring roles. */
function userByName(nm, roles) { var k = nameKey(nm); if (!k || !S.m) return null; if (roles && hasInterchange() && roles.some(function (x) { return PC_ROLES.indexOf(x) >= 0; })) roles = PC_ROLES; /* v59 */ var m = (S.m.users || []).filter(function (u) { return nameKey(u.name) === k; }); var r = m.filter(function (u) { return !roles || roles.indexOf(u.role) >= 0; }); return r[0] || m[0] || null; }
/** Checker & Packer dropdown: checker + packer logins first. */
function cpSel(id, cur, label) { return whoSel(id, 'checker', cur, label || 'Checker & Packer kaun karega'); }
function cpPayload(nm, d) { d = d || {}; if (!nm) return d; d.checker_name = nm; d.packer_name = nm; var u = userByName(nm, ['checker', 'packer']); if (u) d.checker_id = u.id; return d; }
function noLoginWarn(nm, roles) { return nm && !userByName(nm, roles) ? '"' + nm + '" ka login nahi hai, yeh order sirf manager ko dikhega.' : ''; }
// ---------------- v59: picker / checker / packer logins are interchangeable PER ORDER (Pramod 12 Dec 2026). Pairs with backend Code_v56 (features.interchange_pc).
var PC_ROLES = ['picker', 'checker', 'packer'];
function isPC(r) { r = r || role(); return PC_ROLES.indexOf(r) >= 0; }
function hasInterchange() { return feat('interchange_pc'); }
function strictQ() { return feat('strict_queue'); }
function hasId(v) { return v !== '' && v != null && isFinite(Number(v)); }
/** I am the assigned picker of this order (id first, else exact name) - same rule as backend isAssignedPicker. */
function amPicker(o) { return !!o && meIs(o.picker_id, o.picker_name); }
/** I am the assigned Checker & Packer (id first, else name; an old billed order also matches packer_name) - same rule as backend isAssignedCP. */
function amCP(o) { if (!o) return false; if (hasId(o.checker_id)) return meIs(o.checker_id, o.checker_name); return meIs('', o.checker_name) || (o.stage === 'billed' && meIs('', o.packer_name)); }
/** Picker / checker / packer login: may only act on the step it is assigned to on THIS order (pick = picker, check / pack = Checker & Packer). */
/** v61: the biller login named on the order (biller_name; exact name, else first word), or null = open to every biller. Same rule as backend billerAssignee_. */
function billerAssignee(o) { var k = nameKey(o && o.biller_name); if (!k) return null; var bs = ((S.m && S.m.users) || []).filter(function (u) { return u.role === 'biller'; }); var ex = bs.filter(function (u) { return nameKey(u.name) === k || nameKey(u.username) === k; }); var pool = ex.length ? ex : bs.filter(function (u) { return nameKey(String(u.name || '').trim().split(/\s+/)[0]) === k; }); return pool[0] || null; }
function amBillerOk(o) { var b = billerAssignee(o); return !b || Number(b.id) === Number(S.user && S.user.id); }
function hasPunchQty() { return feat('punch_pickup_qty'); }
function hasStrictFlow() { return feat('strict_flow'); }
/** v61: Pickup qty badge for Allocate / Picking cards (Punching entered it). */
function puBadge(o) { if (!hasPunchQty() || !o || !hasId(o.pickup_qty) || (o.stage !== 'punched' && o.stage !== 'allocated')) return ''; return '<div class="small pu-b"><b>📦 Pickup qty: ' + h(o.pickup_qty) + '</b> / Ord: ' + h(o.pcs) + '</div>'; }
function puAllocNote(o) { return hasPunchQty() && hasId(o.pickup_qty) ? '<p class="small pu-note">📦 Punching ne <b>Pickup qty ' + h(o.pickup_qty) + '</b> (Ord: ' + h(o.pcs) + ') bataya hai. Picker ko yahi qty dikhegi.</p>' : ''; }
function pcStepMine(nx, o) { if (nx === 'bill' && role() === 'biller' && hasStrictFlow()) return amBillerOk(o); if (isMgr() || !strictQ()) return true; if (nx === 'pick') return amPicker(o); /* v63b: any role, assignment decides */ if (nx === 'check' || nx === 'pack') return amCP(o); return true; }
function stepRoles(nx) { return hasInterchange() ? STEP_ROLES[nx] : STEP_ROLES_V58[nx]; }
/** Which head of Meri queue an order is in for this P/C/P login: 'pick' (Picking), 'cp' (Check & Pack) or ''. */
function pcHeadOf(o) { if (!o || Number(o.hold)) return ''; if (o.stage === 'allocated' && amPicker(o)) return 'pick'; if ((o.stage === 'picked' || o.stage === 'billed') && amCP(o)) return 'cp'; return ''; }
function pcTag(o) { if (!(hasInterchange() && isPC())) return ''; var k = pcHeadOf(o); return k ? '<div class="small"><span class="pill src">' + (k === 'pick' ? '👉 Picking' : '👉 Check & Pack') + '</span></div>' : ''; }
function pcSplitHtml(list, qs) { if (qs || !(hasInterchange() && isPC())) return ''; var a = 0, b = 0; (list || []).forEach(function (o) { var k = pcHeadOf(o); if (k === 'pick') a++; else if (k === 'cp') b++; }); return ' <span class="small muted">(Picking <b>' + a + '</b> • Check &amp; Pack <b>' + b + '</b>)</span>'; }
/** Tickable in my queue for a bulk action: Picking order (bulk pick) or Check & Pack order (bulk check / pack), not on hold. */
function mineBulkOk(o) { return !Number(o.hold) && (o.stage === 'allocated' || o.stage === 'picked' || o.stage === 'billed'); }
function mineLabel(c, qs) {
  var a = c.filter(function (o) { return o.stage === 'allocated'; }).length, b = c.filter(function (o) { return o.stage === 'picked' || o.stage === 'billed'; }).length;
  if (a && b) return 'Bulk pick + Check & Pack'; if (b) return 'Bulk Check & Pack'; if (a) return 'Bulk pick → Checker & Packer';
  return qs === 'checkpack' ? 'Bulk Check & Pack' : qs === '' ? 'Bulk pick / Check & Pack' : 'Bulk pick → Checker & Packer';
}
/** Own-queue bulk: only allocated orders -> the v57 bulk pick sheet; any picked / billed order -> the mixed sheet (bulkMine: pick + check + pack). */
function openBulkMine(orders, after) {
  if (!hasInterchange() || !orders.some(function (o) { return o.stage === 'picked' || o.stage === 'billed'; })) return openBulkPick(orders, after);
  return openBulkForward(orders, after, true);
}
/** Next order for the picker after a pick: oldest allocated, not on hold, in their (server-filtered) queue. */
function nextPickOrder(list, curId) {
  return (list || []).filter(function (o) { return o.stage === 'allocated' && !Number(o.hold) && Number(o.id) !== Number(curId) && !isStore(o) && notOthersPick(o); })
    .sort(function (a, b) { return (a.priority === 'Urgent' ? 0 : 1) - (b.priority === 'Urgent' ? 0 : 1) || (a.order_date < b.order_date ? -1 : a.order_date > b.order_date ? 1 : a.id - b.id); })[0] || null;
}
/** v59: never advance to an order whose assigned picker is somebody else (queue is already server-filtered; this is the safety net). */
/** v63 safety net (works with an older backend too): a picker / checker / packer login sees in Meri queue / Store orders only
 *  Picking orders where it is the named picker, Check & Pack orders where it is the named Checker & Packer, and its own Punching orders. Admin / manager: everything. */
function pcQueueOk(o) {
  var rr = role();
  if (isMgr() || rr === 'coordinator') return true;
  if (!isPC() && rr !== 'biller' && rr !== 'dispatch') return true;
  if (!o) return false;
  if (o.stage === 'new' && Number(o.needs_punch) && myPunch(o)) return true;
  if (o.stage === 'allocated' && !Number(o.hold) && amPicker(o)) return true;
  if ((o.stage === 'picked' || o.stage === 'billed') && !Number(o.hold) && amCP(o)) return true;
  if (rr === 'biller') return (o.stage === 'checked' && amBillerOk(o)) || (!!Number(o.hold) && o.stage !== 'packed'); /* biller's own Billing / HOLD view as before */
  if (rr === 'dispatch') return (o.stage === 'billed' || o.stage === 'packed') && !Number(o.hold);
  return false;
}
/** v63: history / side tabs (Ready for despatch, Delivered, Cancelled, Pending leftover) for a P/C/P login: only orders it picked or checked & packed. */
function pcHistOk(o) { if (!isPC() || isMgr()) return true; return !!o && (amPicker(o) || amCP(o) || meIs('', o.packer_name)); }
function pcOnly(arr) { return (arr || []).filter(pcHistOk); }
function notOthersPick(o) { if (isMgr() || !S.user) return true; return !(hasId(o.picker_id) || o.picker_name) || amPicker(o); }
function goNextPick(curId) {
  return call('orders', {}, true).then(function (list) {
    var nx = nextPickOrder(list, curId);
    if (nx) { toast('Agla order: ' + (nx.track_no || nx.order_no || '#' + nx.id) + ' ' + (nx.dealer_name || '')); go('/o/' + nx.id); }
    else { toast('Sab orders pick ho gaye 👍'); go('/q'); }
  }).catch(function () { go('/q'); });
}
/** Picker bulk pick: tick orders, full qty picked, send to one Checker & Packer. */
function openBulkPick(orders, after) {
  var okL = orders.filter(function (o) { return o.stage === 'allocated' && !Number(o.hold); }), held = orders.filter(function (o) { return Number(o.hold); });
  var cur = commonVal(okL, 'checker_name');
  var d = sheet('<h3>Bulk pick (' + okL.length + ' orders)</h3><p class="small">Poori order qty picked maani jayegi. Kisi order mein maal short ho to use hata kar order page se pick karein.</p>' +
    (held.length ? '<p class="small short">⛔ ' + held.length + ' order HOLD par hain, pick NAHI honge.</p>' : '') +
    '<div class="small">' + okL.map(function (o) { return '<div>• ' + h(o.track_no || o.order_no || '#' + o.id) + ' ' + h(o.dealer_name) + ' ' + pcs(o.pcs) + '</div>'; }).join('') + '</div>' +
    whoSel('bp_done', 'picker', S.user.name, 'Kisne pick kiya') +
    '<button class="good big" id="bp_go" style="margin-top:10px"' + (okL.length ? '' : ' disabled') + '>✔ ' + okL.length + ' pick karke Check & Pack ko bhejein</button>');
  $('bp_go').onclick = function () {
    var b = this; /* v63b: bulk pick does not choose Checker & Packer */
    var p = { ids: okL.map(function (o) { return o.id; }).concat(held.map(function (o) { return o.id; })), stages: {}, done_by: whoVal('bp_done') };
    okL.concat(held).forEach(function (o) { p.stages[o.id] = o.stage; });
    b.disabled = true;
    call('bulkMine', p).then(function (r) {
      d.remove(); toast('Pick ho gaye: ' + r.forwarded + (r.skipped_count ? ' • skip ' + r.skipped_count : ''), r.forwarded ? 'ok' : 'err');
      if (r.skipped_count) sheet('<h3>Pick: ' + r.forwarded + ' • Skip: ' + r.skipped_count + '</h3>' + r.skipped.map(function (x) { return '<div class="chk">' + h(x.track_no || '#' + x.id) + ' <span class="small">' + h(x.dealer_name || '') + '</span> <span class="small short">' + h(x.reason) + '</span></div>'; }).join(''));
      if (after) after();
    }).catch(function (e) { b.disabled = false; if (isUnknownAction(e)) return toast('Bulk pick ke liye naya backend (Code_v54) deploy karein.', 'err'); fail(e); });
  };
}
/** Manager: assign one Checker & Packer to many orders without moving the stage. */
function openAssignCP(orders, after) {
  var d = sheet('<h3>Checker & Packer assign (' + orders.length + ')</h3>' + cpSel('acp', commonVal(orders, 'checker_name')) + '<p class="small short" id="acp_w"></p><button class="good big" id="acp_go" style="margin-top:10px">✔ Assign karein</button>');
  var w = function () { $('acp_w').textContent = noLoginWarn(whoVal('acp'), ['checker', 'packer']); }; $('acp').addEventListener('change', w); w();
  $('acp_go').onclick = function () {
    var nm = whoVal('acp'); if (!nm) return toast('Naam chunein', 'err');
    call('assignCheckPack', cpPayload(nm, { ids: orders.map(function (o) { return o.id; }) })).then(function (r) { d.remove(); toast('Assign: ' + r.assigned + (r.skipped.length ? ' • skip ' + r.skipped.length : '')); if (after) after(); }).catch(function (e) { if (isUnknownAction(e)) return toast('Naya backend (Code_v54) deploy karein.', 'err'); fail(e); });
  };
}
function planBadge(o) {
  if (!o || (!o.plan_delivery_date && !o.plan_flag && !o.plan_mode)) return '';
  var bits = [];
  if (o.plan_delivery_date) bits.push('<span class="pill" title="Plan delivery">📅 ' + h(dmy(o.plan_delivery_date)) + (o.plan_van ? ' · ' + h(String(o.plan_van).replace(/^DL1L?A?P?-?|^DL1LZ-?/,'')) : '') + '</span>');
  if (o.plan_mode && o.plan_mode !== 'van') bits.push('<span class="pill src">' + h(o.plan_mode) + '</span>');
  if (o.plan_flag === 'no_guarantee') bits.push('<span class="pill st-hold" title="Real-time nahi">No guarantee</span>');
  if (o.plan_flag === 'beyond_48h') bits.push('<span class="pill st-hold">&gt;48h</span>');
  if (o.plan_flag === 'unmapped') bits.push('<span class="pill st-hold">Unmapped area</span>');
  if (Number(o.plan_override)) bits.push('<span class="pill src">Override</span>');
  return bits.length ? ' ' + bits.join(' ') : '';
}
function hasPerOrderMode() { return feat('per_order_deliver_mode'); } /* v62 (backend Code_v59) */
function hasBillNoInv() { return feat('bill_no_invoice'); }
/** v62: billed + pushed to Ready for despatch without invoice details (invoice comes later via the ERP bill import / link). */
function noInvoiceO(o) { return !!o && o.bill_source === 'no invoice' && !o.invoice_no; }
function clBlocked(o) { return !!o && !isStore(o) && (o.cl_status === 'pending' || o.cl_status === 'no_limit' || o.cl_status === 'rejected'); }
function isClApprover() { var u = S.user || {}; if (u.role === 'admin') return true; return /^pandey/i.test(String(u.username || '').trim()) || /^pandey/i.test(String(u.name || '').trim()); }
function clBadge(o) {
  if (!o || !o.cl_status || isStore(o)) return '';
  if (o.cl_status === 'pending') return ' <span class="pill st-hold" title="' + h(o.cl_brands || 'Monthly brand credit limit se upar hai. Pandeyji / Admin approval zaroori hai.') + '">⚠ ' + (o.cl_stage === 'billing' ? 'Billing above limit' : 'Above credit limit') + '</span>';
  if (o.cl_status === 'no_limit') return ' <span class="pill st-hold" title="Dealer ki last-year sale nahi hai (no credit limit). Pandeyji / Admin approval zaroori hai.">⚠ No credit limit</span>';
  if (o.cl_status === 'rejected') return ' <span class="pill st-cancelled" title="' + h('Credit rejected: ' + (o.cl_note || '')) + '">✕ Credit rejected</span>';
  if (o.cl_status === 'approved') return ' <span class="pill" style="background:#e6f4ea;color:#1e7e34" title="' + h('Approved by ' + (o.cl_by || '')) + '">✓ Credit approved</span>';
  return '';
}
function clSummaryLine(o) {
  if (!o || !clBlocked(o)) return '';
  var ev = Number(o.cl_est_val || o.ordered_value) || 0, lim = Number(o.cl_limit) || 0;
  var os = (o.cl_net_os !== '' && o.cl_net_os != null) ? ' • O/S ' + inr(o.cl_net_os) : '';
  var bInfo = o.cl_brands ? h(o.cl_brands) + (os ? ' ' + os : '') : (o.cl_status === 'no_limit' ? 'No credit limit set (est. ' + inr(ev) + os + ')' : 'Est. ' + inr(ev) + ' > Limit ' + inr(lim) + os);
  var msg = o.cl_status === 'rejected'
    ? 'Credit rejected (' + h(o.cl_by || '') + '): ' + h(o.cl_note || '')
    : (bInfo + (o.cl_stage === 'billing' ? ' [Billing gate]' : '') + ' — Pandeyji approval baaki');
  return '<div class="small short">🔒 ' + msg + '</div>';
}
function badges(o) { return ' <span class="pill src">' + h(srcOf(o)) + '</span>' + clBadge(o) + (o.bill_source === 'no invoice' && !o.invoice_no ? ' <span class="pill st-hold" title="Bina invoice details ke Ready for despatch par bheja gaya. Invoice baad mein Billing import se judega.">🧾 Invoice baaki</span>' : '') + (o.priority === 'Urgent' ? ' <span class="pill st-hold">URGENT</span>' : '') + ((o.dups || []).length ? ' <span class="pill st-hold" title="Same dealer, overlapping items / amount, paas ki date">⚠ Possible duplicate</span>' : '') + (o.pending_status === 'open' && Number(o.pending_qty) > 0 ? ' <span class="pill st-hold">Pending leftover ' + pcs(o.pending_qty) + '</span>' : '') + (o.pending_status === 'complete' ? ' <span class="pill" style="background:#e6f4ea;color:#1e7e34">Pending complete</span>' : '') + ((o.pending_tag || Number(o.parent_order_id) > 0) ? ' <span class="pill pe" style="background:#efe3ff;color:#5b2a86" title="' + h('Purana order: ' + (o.parent_order_no || '')) + '">↩ Pending executed</span>' : '') + ((Number(o.carried) || (o.carry_month && o.stage !== 'delivered' && o.stage !== 'cancelled')) ? ' <span class="pill" style="background:#fff4e0;color:#8a5a00" title="Pichhle mahine ka HOLD / not executed order: is mahine mein carry forward">↪ Carried ' + h(String(o.carry_month || '').slice(0, 7)) + (o.carry_from ? ' (' + h(o.carry_from) + ' se)' : '') + '</span>' : '') + planBadge(o); }
function pill(o) { return '<span class="pill st-' + h(o.stage) + '">' + h(stageLbl(o.stage)) + '</span>' + (o.stage === 'new' && Number(o.needs_punch) ? ' <span class="pill st-hold">Trylo: punching baaki</span>' : '') + (Number(o.hold) ? ' <span class="pill st-hold">HOLD</span>' : ''); }
// ---------------- SLA (bill within deadline)
var SLA_CLS = { 'On time': 'sla-ok', 'Due soon': 'sla-soon', 'Delayed': 'sla-late', 'Waiting for stock': 'sla-wait' };
var SLA_LBL = { 'On time': 'On time', 'Due soon': 'Due soon', 'Delayed': 'Delayed', 'Waiting for stock': 'Waiting for stock' };
function left(dlIso) { var m = Math.round((Date.parse(dlIso) - Date.now()) / 60000); return m >= 0 ? mins(m) + ' baaki' : mins(-m) + ' late'; }
/** live status from deadline (server status is the base; Waiting/Delayed stay as they are). */
function slaNow(s) { if (!s || s.billed || s.status === 'Waiting for stock' || s.status === 'Delayed') return s && s.status; var m = (Date.parse(s.deadline) - Date.now()) / 60000; return m < 0 ? 'Delayed' : m <= 30 ? 'Due soon' : 'On time'; }
function slaBadge(o, long) {
  var s = o.sla; if (!s) return ''; var st = slaNow(s);
  var t = s.billed ? (st === 'Delayed' ? 'Delayed processing (' + mins(s.delay_min) + ')' : 'Bill on time')
    : st === 'Waiting for stock' ? 'Waiting for stock: ' + s.waiting.join(', ') : SLA_LBL[st] + ' • <span data-dl="' + h(s.deadline) + '">' + left(s.deadline) + '</span>';
  return ' <span class="pill ' + SLA_CLS[st] + '">' + t + '</span>' + (long ? '<div class="small muted">Order aaya ' + tm(s.received_at) + ' • Bill deadline <b>' + tm(s.deadline) + '</b>' + (s.purchase ? ' (purchase ke baad)' : '') + (o.received_at_original ? '<br>Time badla: pehle ' + tm(o.received_at_original) + ' • ' + h(o.received_edit_by || '') + ' ne ' + tm(o.received_edit_at) : '') + '</div>' : '');
}
setInterval(function () { Array.prototype.forEach.call(document.querySelectorAll('[data-dl]'), function (e) { e.textContent = left(e.dataset.dl); }); }, 30000);
function slaHelp() {
  var c = (S.m && S.m.sla) || {};
  return '<details class="small help"><summary>ⓘ Rules kaise kaam karte hain</summary><ul>' +
    '<li>Har order ko aane ke <b>' + h(c.sla_hours || 2) + ' ghante</b> ke andar <b>bill</b> hona chahiye. Nahi hua to <b class="short">Delayed</b> (baad mein bill ho jaye tab bhi Delayed hi rahega, kitni der hui woh bhi dikhega).</li>' +
    '<li><b>' + h(c.cutoff_time || '17:00') + '</b> ke baad aaya order: deadline agle din <b>' + h(c.next_day_deadline || '11:00') + '</b>.</li>' +
    '<li>Warehouse khulne (<b>' + h(c.open_time || '10:00') + '</b>) se pehle aaya order: deadline = open time + ' + h(c.sla_hours || 2) + ' ghante.</li>' +
    '<li>Chhutti (' + h(c.weekly_off || 'weekly off nahi') + (c.holidays ? '; ' + h(c.holidays) : '') + ') wale din aaya order: agle working din ' + h(c.next_day_deadline || '11:00') + '.</li>' +
    '<li>Kisi brand ka stock nahi hai to manager order par <b>Waiting for purchase</b> lagaye. Tab tak order Delayed nahi ginta, alag "Waiting for stock" mein dikhta hai.</li>' +
    '<li>Purchase aane par <b>Purchase aaya</b> mein brand + time daalein. Us brand ke sab pending orders ki nayi deadline = aane ka time + ' + h(c.purchase_grace_hours || 24) + ' ghante.</li>' +
    '<li>Due soon = deadline mein 30 min se kam bacha. Settings Google Sheet ke Settings tab mein badlein.</li></ul></details>';
}
function csv(rows, name) {
  if (!rows.length) return toast('Kuch data nahi', 'err'); var keys = Object.keys(rows[0]);
  var s = [keys.join(',')].concat(rows.map(function (r) { return keys.map(function (k) { var v = r[k] == null ? '' : typeof r[k] === 'object' ? JSON.stringify(r[k]) : String(r[k]); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }).join(','); })).join('\n');
  var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\uFEFF' + s], { type: 'text/csv' })); a.download = name + '-' + today() + '.csv'; a.click();
}
function sheet(html) { var d = document.createElement('div'); d.className = 'sheet'; d.innerHTML = '<div>' + html + '<button class="big" data-close style="margin-top:10px">Band karein</button></div>'; d.addEventListener('click', function (e) { if (e.target === d || e.target.hasAttribute('data-close')) d.remove(); }); document.body.appendChild(d); return d; }

// ---------------- v41 speed layer: local cache (stale-while-revalidate), one batched round trip per screen, lazy lists
var READ_ACTIONS = { rpList: 1, ooData: 1, ooGet: 1, ooImportPreview: 1, previewBills: 1, rpGet: 1, rpPhoto: 1, cancelledOrders: 1, poData: 1, poGet: 1, supplierImportPreview: 1, archiveSearch: 1, archivePreview: 1, storeOrders: 1, masters: 1, me: 1, orders: 1, order: 1, dupList: 1, pendingLeft: 1, billedOrders: 1, dealerPending: 1, dealers: 1, dashboard: 1, clusters: 1, holdList: 1, purchaseList: 1, unmatchedBills: 1, routesList: 1, kalDelivery: 1, vanLogList: 1, unmappedDealers: 1, exportOrders: 1, performance: 1, fulfilment: 1, misMonthly: 1, carryPreview: 1, users: 1, staffList: 1, mergeData: 1, mergeOrdersOf: 1, deleteLog: 1, batch: 1, ping: 1, logout: 1 };
var CACHE_MAX_CHARS = 1800000;
function cachePrefix() { return 'imw_c:' + ((S.user && S.user.id) || 0) + ':'; }
function cacheGet(key) { try { var s = LS.getItem(cachePrefix() + key); return s ? { s: s, v: JSON.parse(s) } : null; } catch (e) { return null; } }
function cacheSet(key, val, str) {
  var s = str || JSON.stringify(val); if (s.length > CACHE_MAX_CHARS) return;
  try { LS.setItem(cachePrefix() + key, s); } catch (e) { cacheClear(); try { LS.setItem(cachePrefix() + key, s); } catch (e2) { /* storage full: cache is optional */ } }
}
/** Any write clears cached screens so the next render is fresh (masters stay; they refresh in the background). */
function cacheClear(all) { var ks = []; for (var i = 0; i < LS.length; i++) { var k = LS.key(i); if (k && k.indexOf('imw_c:') === 0 && (all || !/:m$/.test(k))) ks.push(k); } ks.forEach(function (k) { LS.removeItem(k); }); }
function debounce(fn, ms) { var t; return function () { var a = arguments, self = this; clearTimeout(t); t = setTimeout(function () { fn.apply(self, a); }, ms); }; }
function isUnknownAction(e) { return /Unknown action/i.test(String((e && e.message) || e || '')); }
var DEPLOY_V40_MSG = 'Server par naya backend (Code_v40) abhi deploy nahi hua. Apps Script mein Code_v40 paste karke Manage deployments > pencil > New version karein.';
function hasBatch() { return !!(S.m && S.m.features && S.m.features.batch) && LS.getItem('imw_nobatch') !== apiUrl(); }
/**
 * Many READ calls in one Apps Script execution (v40 batch). Falls back to parallel single calls on a v39 backend.
 * reqs: [{a, d}] (null entries allowed). Resolves to [{ok, data} | {ok:false, error} | null] in the same order.
 */
function callMany(reqs, quiet) {
  var live = reqs.filter(Boolean);
  function single() { return Promise.all(reqs.map(function (r) { return r ? call(r.a, r.d || {}, true).then(function (d) { return { ok: true, data: d }; }, function (e) { return { ok: false, error: e && e.message || String(e) }; }) : Promise.resolve(null); })); }
  if (!quiet) busy(1);
  var p = live.length > 1 && hasBatch() ? call('batch', { calls: live.map(function (r) { return { a: r.a, d: r.d || {} }; }) }, true).then(function (b) {
    var i = 0; return reqs.map(function (r) { return r ? (b.results || [])[i++] || { ok: false, error: 'batch' } : null; });
  }, function (e) { if (isUnknownAction(e)) { LS.setItem('imw_nobatch', apiUrl()); return single(); } throw e; }) : single();
  return p.then(function (x) { if (!quiet) busy(-1); return x; }, function (e) { if (!quiet) busy(-1); throw e; });
}
var mBoot = true;
/** Masters: from the phone cache on app start (instant), refreshed in the background / inside the first batch. */
function mastersReq() { return S.mStale ? { a: 'masters', d: {} } : null; }
function takeMasters(r) { if (r && r.ok && r.data) { S.m = r.data; S.mStale = false; cacheSet('m', r.data); } }
var loadSeq = 0;
/** Screen data with stale-while-revalidate. render(rs, mode) mode = 'cache' | 'net' | 'refresh'. */
function loadViewData(key, reqs, render) {
  var my = ++loadSeq, mreq = mastersReq(), all = mreq ? [mreq].concat(reqs) : reqs, c = cacheGet(key);
  if (c) { try { render(c.v, 'cache'); } catch (e) { c = null; } }
  return callMany(all, !!c).then(function (rs) {
    if (mreq) { takeMasters(rs[0]); rs = rs.slice(1); }
    if (my !== loadSeq) return;
    var s = JSON.stringify(rs); cacheSet(key, rs, s);
    if (c && c.s === s) return;
    if (!c) return render(rs, 'net');
    softRerender(function () { render(rs, 'refresh'); });
  }).catch(function (e) { if (my !== loadSeq) return; if (!c) fail(e); else toast('Network nahi mila. Phone par saved data dikh raha hai.', 'err'); });
}
/** Re-render with fresh data unless the user is typing or a sheet is open; then offer a tap-to-refresh chip. */
function softRerender(fn) {
  var ae = document.activeElement, busyUi = document.querySelector('.sheet') || (ae && /INPUT|TEXTAREA|SELECT/.test(ae.tagName) && ae.closest && ae.closest('#view'));
  var old = $('freshchip'); if (old) old.remove();
  if (!busyUi) { var y = window.scrollY; fn(); window.scrollTo(0, y); return; }
  var b = document.createElement('button'); b.id = 'freshchip'; b.className = 'freshchip'; b.textContent = '🔄 Naya data aaya, dikhayein';
  b.onclick = function () { b.remove(); var y = window.scrollY; fn(); window.scrollTo(0, y); };
  document.body.appendChild(b);
}
/** First 40 rows now, the rest as you scroll (big lists were rendering 400-800 cards at once). */
var LAZY_CHUNK = 40, lazyIO = null;
function lazyList(el, items, toHtml, opt) {
  opt = opt || {}; if (!el) return;
  var i = 0, n = items.length;
  el.innerHTML = (opt.head || '') + (n ? '' : (opt.empty || ''));
  function more() {
    var end = Math.min(n, i + (i ? LAZY_CHUNK * 2 : LAZY_CHUNK)), html = '';
    for (; i < end; i++) html += toHtml(items[i]);
    var m = el.querySelector(':scope > .lz-more'); if (m) m.remove();
    el.insertAdjacentHTML('beforeend', html + (i < n ? '<button type="button" class="lz-more big">Aur dikhayein (' + (n - i) + ' baaki)</button>' : ''));
    if (opt.after) opt.after(el);
    var b = el.querySelector(':scope > .lz-more');
    if (b) { b.onclick = more; if (window.IntersectionObserver) { if (!lazyIO) lazyIO = new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting && e.target._more) { lazyIO.unobserve(e.target); e.target._more(); } }); }, { rootMargin: '600px' }); b._more = more; lazyIO.observe(b); } }
  }
  if (n) more();
}
// ---------------- router
function go(p) { if (location.hash !== '#' + p) location.hash = '#' + p; else route(); }
var NAV = [['/q', '📋', 'Meri queue', null], ['/sq', '🛍️', 'Store orders', null], ['/all', '🏬', 'Sab orders', 'view'], ['/wl', '👥', 'User workload', 'view'], ['/merge', '🔗', 'Merge', 'merge'], ['/dup', '⚠️', 'Duplicates', 'view'], ['/cl', '📍', 'Cluster', 'view'], ['/dl', '🏪', 'Dealers', 'view'], ['/bills', '🧾', 'Billing', 'bills'], ['/disp', '🚚', 'Delivery', 'delivery'], ['/kal', '🚐', 'Kal delivery', 'delivery'], ['/oxa', '✅', 'Delivery approvals', 'oxapprove'], ['/van', '🗺️', 'Van plan', 'routes'], ['/dash', '📊', 'Dashboard', 'view'], ['/perf', '📈', 'Performance', 'view'], ['/ful', '📦', 'Fulfilment', 'view'], ['/mis', '📅', 'Monthwise MIS', 'view'], ['/hl', '⛔', 'Hold list', 'holdmgr'], ['/po', '🏭', 'Supplier PO', 'po'], ['/oo', '🛒', 'Online orders', 'oo'], ['/rp', '↩️', 'Return pickups', 'rp'], ['/arch', '🗄️', 'Archive', 'pendingexec'], ['/dellog', '🗑️', 'Delete log', 'manage'], ['/admin', '⚙️', 'Admin', 'manage']];
/** v41 phone nav: 4 main tabs per role + "More" sheet for the rest (admin had 14 tabs in one scrolling bar). */
var NAV_PRIMARY = {
  admin: ['/q', '/all', '/disp', '/dash'],
  warehouse_manager: ['/q', '/all', '/merge', '/disp'],
  biller: ['/q', '/bills', '/sq'],
  dispatch: ['/q', '/disp', '/kal', '/sq'],
  coordinator: ['/q', '/hl', '/van', '/sq'],
  picker: ['/q', '/sq'], checker: ['/q', '/sq'], packer: ['/q', '/sq']
};
/** {primary:[navItem], more:[navItem]} for a role. Everything allowed stays reachable; at most 4 primary + More. */
function navItemsFor(r) {
  var allowed = NAV.filter(function (x) { return !x[3] || can(x[3], r); });
  if (allowed.length <= 5) return { primary: allowed, more: [] };
  var want = NAV_PRIMARY[r] || ['/q'], primary = [], more = [];
  want.forEach(function (p) { var x = allowed.filter(function (y) { return y[0] === p; })[0]; if (x && primary.length < 4) primary.push(x); });
  allowed.forEach(function (x) { if (primary.indexOf(x) < 0) more.push(x); });
  return { primary: primary, more: more };
}
function navActive(cur, p) { return cur === p || cur.indexOf(p + '/') === 0 || (p === '/q' && cur === '/q') || (p === '/sq' && cur.indexOf('/sq') === 0); }
function nav(cur) {
  var n = $('nav'); if (!S.user) { n.classList.add('hidden'); return; }
  var it = navItemsFor(role()), inMore = it.more.some(function (x) { return navActive(cur, x[0]); });
  function a(x, cls) { return '<a href="#' + x[0] + '" class="' + (navActive(cur, x[0]) ? 'on ' : '') + (cls || '') + '"><i>' + x[1] + '</i><span>' + x[2] + '</span></a>'; }
  n.innerHTML = it.primary.map(function (x) { return a(x); }).join('') + it.more.map(function (x) { return a(x, 'nav-x'); }).join('') +
    (it.more.length ? '<a href="javascript:void 0" id="navmore" class="nav-more' + (inMore ? ' on' : '') + '"><i>☰</i><span>More</span></a>' : '');
  n.classList.remove('hidden');
  var m = $('navmore'); if (m) m.onclick = function (e) {
    e.preventDefault();
    var d = sheet('<h3>Aur pages</h3><div class="moregrid">' + it.more.map(function (x) { return '<a href="#' + x[0] + '" class="' + (navActive(cur, x[0]) ? 'on' : '') + '"><i>' + x[1] + '</i>' + x[2] + '</a>'; }).join('') + '</div>');
    Array.prototype.forEach.call(d.querySelectorAll('.moregrid a'), function (x) { x.addEventListener('click', function () { d.remove(); }); });
  };
}
function hashQuery() {
  var s = (location.hash.split('?')[1] || ''), o = {};
  s.split('&').forEach(function (kv) { if (!kv) return; var i = kv.indexOf('='), k = i < 0 ? kv : kv.slice(0, i), v = i < 0 ? '' : kv.slice(i + 1); try { o[decodeURIComponent(k)] = decodeURIComponent(v.replace(/\+/g, ' ')); } catch (e) { o[k] = v; } });
  return o;
}
function route() {
  var raw = location.hash.slice(1) || '/q', p = raw.split('?')[0], v = $('view');
  if (p !== '/setup' && !S.token) p = '/login';
  $('who').textContent = S.user ? S.user.name + ' (' + S.user.role_label + ')' : '';
  nav(p === '/login' || p === '/setup' ? p : raw.split('?')[0]); document.body.classList.toggle('hub-page', p === '/perf' || p === '/ful' || p === '/mis'); window.scrollTo(0, 0);
  loadSeq++; document.querySelectorAll('.sheet').forEach(function (x) { x.remove(); }); var fc = $('freshchip'); if (fc) fc.remove();
  if (p === '/login') return vLogin(v); if (p === '/setup') return vSetup(v);
  masters().then(function () {
    if (S.mStale && p !== '/q' && p !== '/all') refreshMastersQuiet();
    if (oxIsApprover()) nav(p === '/login' || p === '/setup' ? p : raw.split('?')[0]);
    if (p.indexOf('/o/') === 0) return vOrder(v, Number(p.slice(3)));
    if (p === '/new') return vNew(v, null);
    if (p === '/sq/new') return vStoreNew(v, null);
    if (p.indexOf('/sq/edit/') === 0) return call('order', { id: Number(p.slice(9)) }).then(function (r) { vStoreNew(v, r.order); }).catch(fail);
    if (p === '/sq') return vStoreQueue(v);
    if (p === '/po' || p.indexOf('/po/') === 0) return vPO(v, p);
    if (p === '/oo' || p.indexOf('/oo/') === 0) return vOO(v, p);
    if (p === '/rp' || p.indexOf('/rp/') === 0) return vRP(v, p);
    if (p.indexOf('/edit/') === 0) return call('order', { id: Number(p.slice(6)) }).then(function (r) { if (isStore(r.order)) return go('/sq/edit/' + r.order.id); vNew(v, r.order); }).catch(fail);
    var f = { '/q': vQueue, '/all': vAll, '/cl': vClusters, '/bills': vBills, '/disp': vDisp, '/kal': vKalDelivery, '/oxa': vOutsideApprovals, '/van': vVanPlan, '/dash': vDash, '/perf': vPerf, '/ful': vFul, '/mis': vMis, '/wl': vWorkload, '/dl': vDealers, '/admin': vAdmin, '/pr': vPurchase, '/hl': vHoldList, '/dup': vDups, '/merge': vMerge, '/dellog': vDelLog, '/arch': vArchive }[p] || vQueue; f(v);
  }).catch(fail);
}
window.addEventListener('hashchange', route);

// ---------------- hold list (office coordinator)
function holdAmt(s) { return String(s == null ? '' : s).replace(/₹|\bRs\.?|\bINR\b|[,\s]/gi, ''); }
function splitHoldLine(l) {
  if (/\t/.test(l)) return l.split('\t');
  if (/\|/.test(l)) return l.replace(/^\s*\|/, '').replace(/\|\s*$/, '').split('|');
  var c = l.split(/,(?=(?:[^"]*"[^"]*")*[^"]*$)/);
  if (c.length > 4) { var tail = c.slice(3); if (tail.every(function (x) { return /^\s*₹?\s*\d+(\.\d+)?\s*$/.test(x.replace(/"/g, '')); })) c = c.slice(0, 3).concat([tail.join('')]); }
  return c;
}
function parseHoldPaste(t) {
  return String(t || '').split(/\r?\n/).map(function (l) { return splitHoldLine(l).map(function (x) { return x.replace(/^\s*"|"\s*$/g, '').trim(); }); })
    .filter(function (c) { return c[0] && !/^dealer( name)?$/i.test(c[0]) && !/^[-:\s]+$/.test(c.join('')); })
    .map(function (c) { return { dealer: c[0].replace(/^\s*(\d{1,3}[.)]\s+|[-•*]\s+)/, '').trim(), why: c[1] || '', brand: c[2] || '', os: holdAmt(c[3]) }; });
}
function vHoldList(v) {
  Promise.all([call('holdList'), call('orders', { all: 1 })]).then(function (rs) {
    var hl = rs[0], allOrders = rs[1] || [], open = allOrders.filter(function (o) { return o.stage !== 'cancelled' && o.stage !== 'dispatched' && !o.invoice_no && S.m.stages.indexOf(o.stage) < S.m.stages.indexOf('billed'); }), match = [];
    var clOrders = allOrders.filter(function (o) { return o.stage !== 'cancelled' && o.stage !== 'merged' && o.stage !== 'dispatched' && o.stage !== 'delivered' && clBlocked(o); });
    var curTab = vHoldList._tab || 'hold', canClApp = isClApprover();
    var mg = hl.merge || {}, mergeAt = mg.at ? ftm(mg.at) : 'abhi pull nahi hua';
    v.innerHTML = '<div class="row" style="gap:6px;margin-bottom:10px;flex-wrap:wrap">' +
      '<button type="button" class="sm' + (curTab === 'hold' ? ' primary' : '') + '" data-hl-tab="hold">⛔ Hold dealers list (' + (hl.entries || []).length + ')</button>' +
      '<button type="button" class="sm' + (curTab === 'credit' ? ' primary' : '') + '" data-hl-tab="credit">💳 Credit approval (' + clOrders.length + ')</button>' +
      '</div>' +
      '<div id="hlTabHold"' + (curTab === 'hold' ? '' : ' class="hidden"') + '>' +
      '<div class="row"><h2>Hold dealers list</h2><button class="sm good" id="hx" style="flex:0;white-space:nowrap">⬇️ HOLD orders Excel</button></div><p class="small muted">Is list ke dealers ke naye orders apne aap HOLD ho jaate hain, jab tak agli list import na ho. List date: <b>' + h(hl.list_date || '-') + '</b> • ' + hl.entries.length + ' dealers' +
      ' • Merge groups (Sales Tracker): <b>' + h(mergeAt) + '</b> <button type="button" class="sm" id="hmr">Refresh merge groups</button>' + (mg.multi ? ' • <span class="short">' + mg.multi + ' dealers ke doosre naam hain</span>' : '') + '</p>' +
      '<div class="card">' + (hl.entries.length ? table(hl.entries, [['dealer_name', 'Dealer', function (x, r) { return holdDealerCell(r); }], ['why', 'Reason'], ['brand', 'Brand'], ['os', 'OS', inr], ['created_by', 'Kisne'], ['id', '', function (x) { return '<button class="sm good" data-ud="' + x + '">Dealer UNHOLD</button> <button class="sm warn" data-rm="' + x + '">Hatao</button>'; }]]) : '<span class="muted">List khali hai.</span>') + '</div>' +
      holdGroupReviewHtml(hl.entries, open) +
      '<details class="card"><summary><b>+ Ek dealer jodein</b></summary><datalist id="dl_hd">' + hl.dealers.map(function (d) { return '<option value="' + h(d.name) + '">'; }).join('') + '</datalist><label>Dealer</label><input id="ad" list="dl_hd" placeholder="Naam search karein"><div class="grid2"><div><label>Reason</label><input id="aw" placeholder="CHEQUE BOUNCE / >100d"></div><div><label>Brand</label><input id="ab" placeholder="TRYLO / C9 / BOTH"></div></div><label>OS (Rs)</label><input id="ao" inputmode="numeric"><button class="primary" id="aa" style="margin-top:8px">Jodein + open orders hold karein</button></details>' +
      '<details class="card"><summary><b>Nayi list import (purani list replace hogi)</b></summary><p class="small muted">Excel se paste karein: Dealer | Reason | Brand | OS (har line ek dealer). Tab, | ya comma — sab chalega; OS 1,20,127 jaisa bhi theek hai.</p><label>List date</label><input id="ld" placeholder="24-Oct" value="' + h(hl.list_date) + '"><textarea id="lp" rows="6" style="width:100%"></textarea><button id="lm" style="margin-top:6px">Match karein</button><div id="lr"></div></details>' +
      '<div class="card"><h3>Open orders – select karke hold / unhold</h3><input id="oq" placeholder="Dealer / tracking no"><div class="row" style="margin-top:6px"><select id="br">' + S.m.hold_reasons.map(function (x) { return '<option>' + h(x) + '</option>'; }).join('') + '</select><input id="bn" placeholder="Note"></div><div class="row" style="margin-top:6px"><input id="udn" list="dl_hd" placeholder="Dealer naam (list ke bahar wala bhi)"><button class="good" id="udb" style="flex:0;white-space:nowrap">Dealer ke sab orders UNHOLD</button></div><div class="row" style="margin-top:6px"><button class="danger" id="bh">Selected HOLD karein</button><button class="warn" id="bu">Selected UNHOLD karein</button></div><label class="chk"><input type="checkbox" id="oall"> Sab dikh rahe select karein</label><div id="ol"></div></div></div>' +
      '<div id="hlTabCredit"' + (curTab === 'credit' ? '' : ' class="hidden"') + '></div>';
    function drawOrders() {
      var q = (val('oq') || '').toUpperCase(), f = open.filter(function (o) { return !q || (o.dealer_name + ' ' + (o.track_no || '')).toUpperCase().indexOf(q) >= 0; });
      $('ol').innerHTML = f.map(function (o) { return '<label class="chk"><input type="checkbox" data-o="' + o.id + '"> <a href="#/o/' + o.id + '">' + h(o.track_no || '#' + o.id) + '</a> ' + h(o.dealer_name) + ' <span class="small muted">' + h(stageLbl(o.stage)) + ' • ' + pcs(o.pcs) + '</span>' + (Number(o.hold) ? ' <span class="pill st-hold">HOLD</span> <span class="small short">' + h(o.hold_reason) + '</span>' : '') + '</label>'; }).join('') || '<span class="muted">Koi open order nahi.</span>';
    }
    drawOrders(); $('oq').oninput = drawOrders;
    $('hx').onclick = function () { holdExcel(rs[1], hl); };
    if ($('hmr')) $('hmr').onclick = function () {
      call('refreshMergedDealers').then(function (r) { toast('Merge groups refresh: ' + (r.merge_groups || 0) + ' groups, ' + (r.pulled || 0) + ' dealers'); vHoldList(v); }).catch(function (e) {
        if (/Unknown action/i.test(String(e && e.message || e))) toast('Server update baaki hai — pehle naya Code.gs deploy karein', 'err');
        else fail(e);
      });
    };
    Array.prototype.forEach.call(v.querySelectorAll('[data-holdtoo]'), function (b) {
      b.onclick = function () {
        var id = Number(b.getAttribute('data-holdtoo')), name = b.getAttribute('data-name') || '', os = b.getAttribute('data-os') || '';
        var card = b.closest('.card');
        var why = (card && card.getAttribute('data-group-why')) || 'Overdue';
        if (!id) return toast('Is naam ka warehouse dealer nahi mila', 'err');
        if (!confirm(name + ' ko hold list mein jodein? Iske open orders tab HOLD honge. (Doosra naam automatic hold nahi hota — aap decide kar rahe ho.)')) return;
        call('saveHoldDealer', { dealer_id: id, why: why, os: os }).then(function (r) { toast(name + ' joda • ' + (r.count || 0) + ' orders hold'); vHoldList(v); }).catch(fail);
      };
    });

    $('oall').onchange = function () { var c = this.checked; Array.prototype.forEach.call(document.querySelectorAll('[data-o]'), function (x) { x.checked = c; }); };
    function sel() { return Array.prototype.filter.call(document.querySelectorAll('[data-o]'), function (x) { return x.checked; }).map(function (x) { return Number(x.getAttribute('data-o')); }); }
    function bulk(un) { var ids = sel(); if (!ids.length) return toast('Order select karein', 'err'); call('bulkHold', { ids: ids, unhold: un ? 1 : 0, reason: val('br'), note: val('bn') }).then(function (r) { toast((un ? 'Unhold: ' : 'Hold: ') + r.done + (r.errors.length ? ' • skip ' + r.errors.length : '')); vHoldList(v); }).catch(fail); }
    $('udb').onclick = function () { var d = hl.dealers.filter(function (x) { return x.name === val('udn'); })[0]; if (!d) return toast('Dealer list se chunein', 'err'); if (!confirm(d.name + ' ke sab HOLD orders unhold karein?')) return; call('unholdDealer', { dealer_id: d.id }).then(function (r) { toast(r.dealer + ': ' + r.orders_unheld + ' orders unhold'); vHoldList(v); }).catch(fail); };
    $('bh').onclick = function () { bulk(0); }; $('bu').onclick = function () { bulk(1); };
    Array.prototype.forEach.call(document.querySelectorAll('[data-ud]'), function (b) { b.onclick = function () { if (!confirm('Is dealer ko list se hata kar uske sab HOLD orders unhold karein?')) return; call('unholdDealer', { entry_id: Number(b.getAttribute('data-ud')) }).then(function (r) { toast(r.dealer + ': ' + r.orders_unheld + ' orders unhold'); vHoldList(v); }).catch(fail); }; });
    Array.prototype.forEach.call(document.querySelectorAll('[data-rm]'), function (b) { b.onclick = function () { if (!confirm('List se hatayein? (orders ka hold khud nahi hatega)')) return; call('saveHoldDealer', { id: Number(b.getAttribute('data-rm')), remove: 1 }).then(function () { toast('Hata diya'); vHoldList(v); }).catch(fail); }; });
    $('aa').onclick = function () { var d = hl.dealers.filter(function (x) { return x.name === val('ad'); })[0]; if (!d) return toast('Dealer list se chunein', 'err'); call('saveHoldDealer', { dealer_id: d.id, why: val('aw'), brand: val('ab'), os: val('ao') }).then(function (r) { toast('Joda • ' + r.count + ' orders hold'); vHoldList(v); }).catch(fail); };
    function holdPick(x, d) { x.dealer_id = d ? d.id : ''; x.dealer_src_id = d ? d.src_id : ''; x.master_name = d ? d.name : ''; x.manual = d ? 1 : 0; x.tick = d ? 1 : 0; }
    function holdTicked(x) { return !!x.dealer_id && (x.tick != null ? !!x.tick : x.status === 'sure'); }
    function drawMatch() {
      var bad = { sure: '', maybe: ' <span class="pill st-hold">pakka nahi</span>', none: ' <span class="pill st-hold">unmatched</span>' };
      $('lr').innerHTML = match.map(function (x, i) {
        var c = x.candidates || [], has = c.some(function (d) { return String(d.id) === String(x.dealer_id); });
        var opts = '<option value="">— dealer chunein —</option>' + c.map(function (d) { return '<option value="' + d.id + '"' + (String(d.id) === String(x.dealer_id) ? ' selected' : '') + '>' + h(d.name) + ' (' + d.score + '%)</option>'; }).join('') + (x.dealer_id && !has ? '<option value="' + x.dealer_id + '" selected>' + h(x.master_name) + '</option>' : '');
        var flag = x.manual ? ' <span class="pill">manual</span>' : x.ambiguous ? ' <span class="pill st-hold">2+ milte-julte dealer — chunein</span>' : bad[x.status] || '';
        return '<div style="margin:8px 0"><label class="chk"><input type="checkbox" data-m="' + i + '"' + (holdTicked(x) ? ' checked' : '') + (x.dealer_id ? '' : ' disabled') + '> <b>' + h(x.dealer) + '</b> → <b>' + h(x.master_name || '-') + '</b> <span class="small muted">' + (x.dealer_id ? x.score + '% • ' : '') + h(x.why || '-') + ' • ' + h(x.brand || '-') + ' • OS ' + (x.os === '' || x.os == null ? '-' : inr(x.os)) + '</span>' + flag + holdGroupFlag(x.hold_group) + '</label>' +
          '<div class="row" style="margin-top:2px"><select data-ms="' + i + '">' + opts + '</select><input data-mi="' + i + '" list="dl_hd" placeholder="Ya warehouse dealer naam search karein"></div></div>';
      }).join('') + '<p class="small muted">' + match.filter(holdTicked).length + ' tick • ' + match.filter(function (x) { return x.status === 'sure'; }).length + ' pakke match. "Pakka nahi" / unmatched wale dealer chun kar tick karein.</p><button class="primary big" id="ls">List save + orders HOLD karein</button>';
      Array.prototype.forEach.call($('lr').querySelectorAll('[data-m]'), function (b) { b.onchange = function () { match[Number(b.getAttribute('data-m'))].tick = b.checked ? 1 : 0; }; });
      Array.prototype.forEach.call($('lr').querySelectorAll('[data-ms]'), function (s) { s.onchange = function () { var x = match[Number(s.getAttribute('data-ms'))]; holdPick(x, (x.candidates || []).filter(function (d) { return String(d.id) === s.value; })[0] || hl.dealers.filter(function (d) { return String(d.id) === s.value; })[0] || null); drawMatch(); }; });
      Array.prototype.forEach.call($('lr').querySelectorAll('[data-mi]'), function (inp) { inp.onchange = function () { var d = hl.dealers.filter(function (y) { return y.name === inp.value; })[0]; if (!d) return toast('Dealer list se chunein', 'err'); holdPick(match[Number(inp.getAttribute('data-mi'))], d); drawMatch(); }; });
      $('ls').onclick = function () {
        var pick = match.filter(holdTicked).map(function (x) { var y = Object.assign({}, x); delete y.candidates; delete y.hold_group; return y; });
        if (!pick.length) return toast('Koi dealer select nahi', 'err'); if (!confirm(pick.length + ' dealers ki nayi list save karein? Purani list hat jayegi.')) return;
        call('importHoldList', { list_date: val('ld'), rows: pick }).then(function (r) { toast('List: ' + r.entries + ' dealers • ' + r.count + ' orders HOLD'); vHoldList(v); }).catch(fail);
      };
    }
    $('lm').onclick = function () {
      var rows = parseHoldPaste(val('lp')); if (!rows.length) return toast('Kuch paste nahi kiya', 'err');
      call('holdMatch', { rows: rows }).then(function (m) { match = m; drawMatch(); }).catch(fail);
    };

    /* v73: Hold list -> Credit approval tab (order-stage & billing-stage credit-limit holds) */
    Array.prototype.forEach.call(v.querySelectorAll('[data-hl-tab]'), function (b) {
      b.onclick = function () {
        curTab = b.getAttribute('data-hl-tab'); vHoldList._tab = curTab;
        Array.prototype.forEach.call(v.querySelectorAll('[data-hl-tab]'), function (x) { x.classList.toggle('primary', x.getAttribute('data-hl-tab') === curTab); });
        $('hlTabHold').classList.toggle('hidden', curTab !== 'hold');
        $('hlTabCredit').classList.toggle('hidden', curTab !== 'credit');
      };
    });
    (function mountCreditTab() {
      var box = $('hlTabCredit'); if (!box) return;
      var clSel = {}, salesSet = {};
      clOrders.forEach(function (o) { if (o.salesman) salesSet[String(o.salesman)] = 1; });
      var salesmen = Object.keys(salesSet).sort();
      function clBrand(o) {
        if (o.cl_brands) return String(o.cl_brands);
        var bs = (o.lines || []).map(function (l) { return l.brand; }).filter(function (b, i, a) { return b && a.indexOf(b) === i; });
        return bs.join(', ') || o.brand || '-';
      }
      function clStageLbl(o) {
        var st = (o.stage === 'billed' && o.cl_stage === 'billing') ? 'Billing hold' : ('Order hold (' + stageLbl(o.stage) + ')');
        var tag = o.cl_status === 'no_limit' ? 'No limit' : o.cl_status === 'rejected' ? 'Rejected' : 'Over limit';
        return st + ' • ' + tag;
      }
      box.innerHTML = '<div class="row"><h2>💳 Credit approval</h2><span class="small muted" id="clCount" style="flex:0;white-space:nowrap">' + clOrders.length + ' held</span></div>' +
        (!canClApp ? '<p class="small muted">Sirf Pandeyji ya Admin credit limit approve kar sakte hain (read-only view).</p>' : '<p class="small muted">Order-stage aur Billing-stage credit-limit hold orders select karke bulk ya single approve karein.</p>') +
        '<div class="card">' +
        '<div class="row" style="gap:8px;flex-wrap:wrap">' +
        '<select id="clSales" style="flex:1;min-width:150px"><option value="">Sab salesmen</option>' + salesmen.map(function (s) { return '<option value="' + h(s) + '">' + h(s) + '</option>'; }).join('') + '</select>' +
        '<input id="clSearch" placeholder="Dealer / order no / brand / salesman search" style="flex:2;min-width:180px">' +
        '</div>' +
        (canClApp ? '<div class="row" style="gap:8px;flex-wrap:wrap;margin-top:8px;align-items:center">' +
          '<label class="chk" style="margin:0"><input type="checkbox" id="clAll"> Sab select karein</label>' +
          '<input id="clNote" placeholder="Approval note (optional)" style="flex:1;min-width:160px">' +
          '<button type="button" class="good" id="clBulkBtn" disabled>✅ Approve selected (0)</button>' +
          '</div>' : '') +
        '</div>' +
        '<div id="clList"></div>';
      function filtered() {
        var sm = val('clSales'), q = (val('clSearch') || '').toLowerCase();
        return clOrders.filter(function (o) {
          if (sm && String(o.salesman || '') !== sm) return false;
          if (q && [o.dealer_name, ono(o), o.track_no, o.salesman, clBrand(o), o.cl_status, o.cl_stage].join(' ').toLowerCase().indexOf(q) < 0) return false;
          return true;
        });
      }
      function paintBtn(list) {
        if (!canClApp) return;
        var ids = list.filter(function (o) { return clSel[o.id]; }).map(function (o) { return o.id; });
        var b = $('clBulkBtn');
        if (b) { b.disabled = !ids.length; b.textContent = '✅ Approve selected (' + ids.length + ')'; }
        var all = $('clAll');
        if (all) all.checked = list.length > 0 && ids.length === list.length;
      }
      function drawCl() {
        var list = filtered();
        if ($('clCount')) $('clCount').textContent = list.length + (list.length !== clOrders.length ? ' / ' + clOrders.length : '') + ' held';
        if (!list.length) {
          $('clList').innerHTML = '<div class="card center muted">Koi credit-limit hold order nahi hai.</div>';
          paintBtn([]); return;
        }
        $('clList').innerHTML = list.map(function (o) {
          var ev = o.cl_est_val !== '' && o.cl_est_val != null ? inr(o.cl_est_val) : (o.ordered_value ? inr(o.ordered_value) : '-');
          var lim = Number(o.cl_limit) > 0 ? inr(o.cl_limit) : 'No limit';
          var used = o.cl_net_os !== '' && o.cl_net_os != null ? inr(o.cl_net_os) : '-';
          var dt = o.order_date ? dmy(o.order_date) : (o.created_at ? ftm(o.created_at) : '-');
          return '<div class="card" style="padding:10px;margin-bottom:8px"><div style="display:flex;gap:10px;align-items:flex-start">' +
            (canClApp ? '<input type="checkbox" class="clPick" data-id="' + o.id + '" style="width:auto;margin-top:4px"' + (clSel[o.id] ? ' checked' : '') + ' aria-label="Select order">' : '') +
            '<div style="flex:1">' +
            '<div class="row" style="gap:6px;align-items:center"><div style="flex:1"><a href="#/o/' + o.id + '"><b>' + h(o.dealer_name) + '</b></a> <span class="small muted">' + h(ono(o)) + '</span></div>' +
            (canClApp ? '<button type="button" class="sm good" data-cl-one="' + o.id + '" style="flex:0;white-space:nowrap">✅ Approve</button>' : '') + '</div>' +
            '<div class="small muted">Salesman: <b>' + h(o.salesman || '-') + '</b> • Brand: <b>' + h(clBrand(o)) + '</b> • Date: ' + h(dt) + '</div>' +
            '<div class="small">Est value: <b>' + h(ev) + '</b> • Limit: <b>' + h(lim) + '</b> • Used / OS: <b>' + h(used) + '</b></div>' +
            '<div class="small"><span class="pill st-hold">' + h(clStageLbl(o)) + '</span></div>' +
            '</div></div></div>';
        }).join('');
        if (canClApp) {
          Array.prototype.forEach.call($('clList').querySelectorAll('.clPick'), function (c) {
            c.onchange = function () { var id = Number(c.getAttribute('data-id')); if (c.checked) clSel[id] = 1; else delete clSel[id]; paintBtn(list); };
          });
          Array.prototype.forEach.call($('clList').querySelectorAll('[data-cl-one]'), function (b) {
            b.onclick = function () {
              var id = Number(b.getAttribute('data-cl-one'));
              var o = clOrders.filter(function (x) { return Number(x.id) === id; })[0];
              if (!o) return;
              if (!confirm('Credit approve karein?\n' + o.dealer_name + ' • ' + ono(o))) return;
              b.disabled = true;
              call('creditApprove', { id: id, note: val('clNote') }).then(function () {
                cacheClear(); toast(o.dealer_name + ' approved ✔'); vHoldList(v);
              }).catch(function (e) { b.disabled = false; fail(e); });
            };
          });
        }
        paintBtn(list);
      }
      $('clSales').onchange = drawCl;
      $('clSearch').oninput = debounce(drawCl, 150);
      if (canClApp) {
        $('clAll').onchange = function () {
          var on = this.checked, list = filtered();
          list.forEach(function (o) { if (on) clSel[o.id] = 1; else delete clSel[o.id]; });
          drawCl();
        };
        $('clBulkBtn').onclick = function () {
          var list = filtered().filter(function (o) { return clSel[o.id]; });
          if (!list.length) return toast('Orders select karein', 'err');
          if (!confirm(list.length + ' orders credit limit approve karein?')) return;
          var btn = this; btn.disabled = true;
          call('bulkCreditApprove', { ids: list.map(function (o) { return o.id; }), note: val('clNote') }).then(function (res) {
            cacheClear();
            toast((res.approved || 0) + ' orders credit approved ✔' + (res.errors && res.errors.length ? ' (' + res.errors.length + ' skipped)' : ''));
            vHoldList(v);
          }).catch(function (e) { btn.disabled = false; fail(e); });
        };
      }
      drawCl();
    })();
  }).catch(function (e) { if (/Unknown action/i.test(String(e && e.message || e))) { v.innerHTML = '<div class="card center muted">Hold list abhi chalu nahi hai (server update baaki hai). Thodi der baad try karein.</div>'; return; } fail(e); });
}

// HOLD orders -> Excel (.xlsx via SheetJS CDN; internet na ho to CSV)
var XLSX_URL = 'https://cdn.sheetjs.com/xlsx-0.20.3/package/dist/xlsx.full.min.js';
function loadXlsx() { if (window.XLSX && window.XLSX.utils) return Promise.resolve(); return new Promise(function (ok, no) { var sc = document.createElement('script'); sc.src = XLSX_URL; sc.onload = function () { window.XLSX && window.XLSX.utils ? ok() : no(new Error('xlsx')); }; sc.onerror = function () { no(new Error('xlsx')); }; document.head.appendChild(sc); }); }
function ftm(iso) { var t = Date.parse(iso); if (!isFinite(t)) return ''; var d = new Date(t + 330 * 60000).toISOString(); return d.slice(8, 10) + '-' + d.slice(5, 7) + '-' + d.slice(0, 4) + ' ' + d.slice(11, 16); }
function days(from) { var t = Date.parse(from); return isFinite(t) ? Math.max(0, Math.floor((Date.now() - t) / 86400000)) : ''; }
function holdType(o) { return /^Hold list/i.test(o.hold_by || '') ? 'HOLD list' + (o.hold_reason === 'Cheque bounce' ? ' (Cheque bounce)' : '') : (o.hold_reason === 'Cheque bounce' ? 'Cheque bounce' : 'Manual'); }
function holdDealerCell(e) {
  var name = e.dealer_name || '';
  var raw = e.list_name || e.raw_name || '';
  var sub = (raw && name && raw.toUpperCase() !== name.toUpperCase()) ? '<div class="small muted">List mein: ' + h(raw) + '</div>' : '';
  return '<b>' + h(name || raw || '-') + '</b>' + holdGroupFlag(e.hold_group) + sub;
}
function holdGroupFlag(g) {
  if (!g || !g.names || g.names.length < 2) return '';
  var gap = (g.missing_os && g.missing_os.length) ? ' <span class="small muted">(kuch naam ka OS nahi mila)</span>' : '';
  return '<div class="small short">Doosra naam bhi hai: combined OS ' + inr(g.combined_os) + gap + '</div>';
}
function osSourceLbl(src) { return src === 'list' ? 'list OS' : src === 'overdue' ? 'overdue' : src === 'net_os' ? 'net OS' : 'OS nahi'; }
function holdGroupReviewHtml(entries, open) {
  var seen = {}, cards = [];
  (entries || []).forEach(function (e) {
    var g = e.hold_group; if (!g || !g.names || g.names.length < 2 || seen[String(g.src_id || g.master_name)]) return;
    seen[String(g.src_id || g.master_name)] = 1;
    var held = {};
    (open || []).forEach(function (o) { if (Number(o.hold)) held[String(o.dealer_src_id || '')] = (held[String(o.dealer_src_id || '')] || 0) + 1; if (Number(o.hold)) held['n:' + String(o.dealer_name || '').toUpperCase()] = 1; });
    var rows = g.names.map(function (n) {
      var ordersHeld = held[String(n.src_id || '')] || held['n:' + String(n.name || '').toUpperCase()];
      var status = n.on_list ? '<span class="pill st-hold">List par</span>' : '<span class="pill">List par nahi</span>';
      if (ordersHeld) status += ' <span class="pill st-hold">Orders HOLD</span>';
      var os = n.os_source ? (inr(n.os_value) + ' <span class="muted">(' + osSourceLbl(n.os_source) + ')</span>') : '<span class="muted">OS nahi mila</span>';
      if (!n.on_list && n.os_source !== 'list') os += ' <span class="small muted">— pasted list mein yeh naam nahi</span>';
      var btn = '';
      if (!n.on_list && n.dealer_id) btn = ' <button type="button" class="sm primary" data-holdtoo="' + n.dealer_id + '" data-name="' + h(n.name) + '" data-os="' + (n.os_value != null && n.os_source !== 'list' ? n.os_value : '') + '">Hold this too</button>';
      else if (!n.on_list && !n.dealer_id) btn = ' <span class="small muted">warehouse mein dealer nahi mila</span>';
      return '<div style="margin:6px 0"><b>' + h(n.name) + '</b> ' + status + '<div class="small">Individual OS: ' + os + btn + '</div></div>';
    }).join('');
    var gap = (g.missing_os && g.missing_os.length) ? '<div class="small muted">OS nahi mila: ' + h(g.missing_os.join(', ')) + '</div>' : '';
    cards.push('<div class="card" data-group-why="' + h(e.why || e.reason || 'Overdue') + '"><h3>Doosra naam bhi hai: ' + h(g.master_name) + '</h3><p class="small"><b>Combined OS ' + inr(g.combined_os) + '</b> — review karke doosre naam ko manually hold karein. Automatic hold nahi hota.</p>' + rows + gap + '</div>');
  });
  if (!cards.length) return '';
  return '<div><h3>Doosre naam — combined outstanding</h3>' + cards.join('') + '</div>';
}
function holdRows(orders, hl) {
  var bySrc = {}, byName = {}, dl = {};
  (hl.entries || []).forEach(function (e) {
    if (e.dealer_src_id !== '' && e.dealer_src_id != null) bySrc[String(e.dealer_src_id)] = e;
    if (e.dealer_name) byName[String(e.dealer_name).toUpperCase()] = e;
  });
  (hl.dealers || []).forEach(function (d) { if (d.src_id != null) dl[String(d.src_id)] = d; });
  return orders.filter(function (o) { return Number(o.hold) && o.stage !== 'cancelled' && o.stage !== 'dispatched'; }).map(function (o) {
    var e = bySrc[String(o.dealer_src_id)] || byName[String(o.dealer_name).toUpperCase()] || {}, d = dl[String(o.dealer_src_id)] || {}, rec = (o.sla && o.sla.received_at) || o.src_at || o.created_at;
    var listName = e.list_name || e.raw_name || '';
    return { 'Dealer': e.dealer_name || o.dealer_name, 'List name': listName && listName !== (e.dealer_name || o.dealer_name) ? listName : '', 'Tracking no': o.track_no || '', 'Order no': ono(o), 'Order date': dmy(o.order_date), 'Order aaya (time)': rec ? ftm(rec) : '', 'Brand': (o.lines || []).map(function (l) { return l.brand; }).filter(function (b, i, a) { return b && a.indexOf(b) === i; }).join(', '),
      'Pcs': Number(o.pcs) || 0, 'Stage': stageLbl(o.stage), 'Hold reason': o.hold_reason || '', 'Hold type': holdType(o), 'Held by': o.hold_by || '', 'Held on': ftm(o.hold_at), 'Note': o.hold_note || '',
      'List reason': e.why || '', 'Dealer OS (Rs)': e.os === '' || e.os == null ? '' : Number(e.os), 'Overdue (Rs)': d.overdue === '' || d.overdue == null ? '' : Number(d.overdue), 'Order age (din)': o.order_date ? days(o.order_date + 'T00:00:00+05:30') : '', 'Hold age (din)': days(o.hold_at), 'Zone': o.zone || '', 'Area': o.area || '', 'Salesman': o.salesman || '' };
  }).sort(function (a, b) { return a.Dealer < b.Dealer ? -1 : a.Dealer > b.Dealer ? 1 : 0; });
}
function holdExcel(orders, hl) {
  var rows = holdRows(orders, hl); if (!rows.length) return toast('Abhi koi order HOLD par nahi', 'err');
  var name = 'Dealer-orders-on-HOLD-' + today();
  loadXlsx().then(function () { var X = window.XLSX;
    var ws = X.utils.json_to_sheet(rows); ws['!cols'] = Object.keys(rows[0]).map(function (k) { return { wch: Math.min(40, Math.max(k.length, 8) + 2) }; }); ws['!autofilter'] = { ref: ws['!ref'] };
    var wb = X.utils.book_new(); X.utils.book_append_sheet(wb, ws, 'HOLD orders'); X.writeFile(wb, name + '.xlsx'); toast(rows.length + ' HOLD orders download');
  }).catch(function (e) { if (window.console) console.warn('xlsx ' + (e && e.message || e)); csv(rows, 'Dealer-orders-on-HOLD'); toast('Excel load nahi hua, CSV download kiya'); });
}

// ---------------- login / setup
function vLogin(v) {
  v.innerHTML = '<div class="card"><h2>IM Warehouse login</h2><label>Username ya mobile</label><input id="u" autocomplete="username"><label>PIN</label><input id="p" type="password" inputmode="numeric" autocomplete="current-password">' +
    '<button class="primary big" id="go" style="margin-top:14px">Login</button><p class="center small"><a href="#/setup">Setup / API link</a></p></div>';
  $('go').onclick = function () { call('login', { username: val('u'), pin: val('p') }).then(function (r) { S.token = r.token; S.user = r.user; LS.setItem('imw_token', r.token); LS.setItem('imw_user', JSON.stringify(r.user)); go('/q'); }).catch(fail); };
}
function vSetup(v) {
  v.innerHTML = '<div class="card"><h2>Setup / API link</h2><p class="small muted">Apps Script Web app ka /exec link yahan paste karein.</p><input id="api" value="' + h(apiUrl()) + '"><div class="row" style="margin-top:10px"><button class="primary" id="sv">Save</button><button id="tp">Test</button></div><p class="center small"><a href="#/login">Login par wapas</a></p></div>';
  $('sv').onclick = function () { if (!/^https:\/\/script\.google(usercontent)?\.com\/.+\/exec/.test(val('api'))) return toast('Link /exec par khatam hona chahiye', 'err'); LS.setItem('imw_api', val('api')); toast('Saved'); go(S.token ? '/q' : '/login'); };
  $('tp').onclick = function () { LS.setItem('imw_api', val('api')); call('ping').then(function () { toast('Connected'); }).catch(fail); };
}

// ---------------- lists
function dealerHref(o) { return '#/q?d=' + encodeURIComponent(o.dealer_name || '') + (o.dealer_src_id ? '&src=' + encodeURIComponent(o.dealer_src_id) : ''); }
function isCurrentDealerFilter(o) {
  var raw = String(location.hash || '').replace(/^#/, '');
  if ((raw.split('?')[0] || '') !== '/q') return false;
  return hashQuery().d === String(o.dealer_name || '');
}
function dealerLinkHtml(o) {
  var name = h(o.dealer_name);
  if (isCurrentDealerFilter(o)) return '<span class="dname">' + name + '</span>';
  return '<a class="dname" href="' + dealerHref(o) + '" style="text-decoration:underline">' + name + '</a>';
}
function isInteractiveClick(el) {
  while (el && el !== document) {
    var tag = (el.tagName || '').toLowerCase();
    if (tag === 'a' || tag === 'button' || tag === 'input' || tag === 'select' || tag === 'textarea' || tag === 'label') return true;
    el = el.parentNode;
  }
  return false;
}
function closestOid(el) {
  while (el && el !== document) {
    if (el.getAttribute && el.getAttribute('data-oid')) return el;
    el = el.parentNode;
  }
  return null;
}
/** Whole card opens the order (v30 behaviour). Nested dealer / button / checkbox clicks are left alone — no <a> wrapping the card. */
function bindOrderCardClicks(root) {
  root = root || $('view');
  if (!root || root._oidBound) return;
  root._oidBound = 1;
  root.addEventListener('click', function (e) {
    if (isInteractiveClick(e.target)) return;
    var c = closestOid(e.target);
    if (c) go('/o/' + c.getAttribute('data-oid'));
  });
}
function pendingWarnHtml(o) {
  var w = o.pending_warn; if (!w) return '';
  return '<div class="small short">⚠ Is dealer ka pehle order mein pending baaki hai: <b>' + pcs(w.remaining) + '</b> (' + (w.orders || []).map(function (x) { return '<a href="#/o/' + x.id + '">' + h(x.track_no || x.order_no || '#' + x.id) + '</a>'; }).join(', ') + '). Naya order mat banao — purane order par Pending executed use karein.</div>';
}
function cardInner(o) {
  return '<div class="row"><b><a href="#/o/' + o.id + '" style="color:inherit;text-decoration:none">' + trk(o) + h(ono(o)) + '</a> ' + dealerLinkHtml(o) + '</b><span class="pills">' + pill(o) + badges(o) + '</span></div>' +
    '<div class="small">' + slaBadge(o) + '</div><div class="small muted">' + h(dmy(o.order_date)) + ' • ' + (o.zone ? '<b>' + h(o.zone) + '</b> / ' : '') + h(o.area || 'area ?') + (o.route ? ' • ' + h(o.route) : '') + (o.beat_day ? ' • beat ' + h(o.beat_day) : '') + (o.salesman ? ' • ' + h(o.salesman) : '') + (o.taken_by ? ' • liya: ' + h(o.taken_by) : '') + (o.expected_date ? ' • exp ' + h(dmy(o.expected_date)) : '') + (o.plan_delivery_date ? ' • plan ' + h(dmy(o.plan_delivery_date)) + (o.plan_van ? ' ' + h(o.plan_van) : '') : '') + '</div>' +
    '<div class="small">' + (o.lines || []).map(function (l) { return h(l.brand) + ' ' + pcs(l.ordered_qty); }).join(' + ') + ((o.lines || []).length > 1 ? ' = <b>' + pcs(o.pcs) + '</b>' : '') +
    [['Punch', o.punch_name], ['P', o.picker_name], ['C', o.checker_name], ['B', o.biller_name], ['Pk', o.packer_name]].filter(function (x) { return x[1]; }).map(function (x) { return ' • ' + x[0] + ': ' + h(x[1]); }).join('') + (o.invoice_no ? ' • Inv ' + h(o.invoice_no) : '') + (o.vehicle || o.delivery_mode ? ' • ' + h(o.vehicle || o.delivery_mode) : '') + (formatBoxes(o) ? ' • ' + h(formatBoxes(o)) : '') + '</div>' + puBadge(o) +
    (Number(o.hold) ? '<div class="small short">Hold: ' + h(o.hold_reason) + ' ' + h(o.hold_note) + '</div>' : '') + clSummaryLine(o) + (o.stage === 'cancelled' ? '<div class="small short">Cancel: ' + h(o.cancel_reason) + '</div>' : '') + pendingWarnHtml(o) + erpPendHtml(o);
}
function card(o, sel, extra) {
  /* v41 fix: list.map(card) passes (o, index, array). Only a real true / string counts. */
  sel = sel === true; extra = typeof extra === 'string' ? extra : '';
  var body = '<div class="card qcard" data-oid="' + o.id + '" style="cursor:pointer;' + (sel ? 'display:flex;align-items:flex-start;gap:8px' : '') + '">' + (sel ? '<label style="flex:none;padding-top:2px"><input type="checkbox" class="qsel" data-id="' + o.id + '" style="width:22px;height:22px"></label><div style="flex:1">' : '') + cardInner(o) + pcTag(o) + (extra || '') + (sel ? '</div>' : '') + '</div>';
  return body;
}
function newBtn() { return canNew() ? '<button class="sm primary" onclick="location.hash=\'#/new\'">+ New order</button>' : ''; }
function syncBtn() { return newBtn() + (can('sync') ? '<button class="sm" id="sync">🔄 Sync now</button>' : ''); }
function bindSync(after) { var b = $('sync'); if (b) b.onclick = function () { call('syncNow').then(function (r) { toast('Sync: ' + r.new_orders + ' naye orders, ' + r.dealers_added + ' naye dealers' + (r.auto_held ? ', ' + r.auto_held + ' auto HOLD' : '')); S.m = null; after(); }).catch(fail); }; }
// v56: Meri queue Hold / Not hold + Brand filters (frontend only; uses o.hold and o.lines[].brand already sent by the orders list).
var Q_BRAND_NONE = '__none__';
/** Same rule as backend brandKey_: Trylo spelling variants (TRYLO, TRILO, TRAY-LO...) = TRYLO; others upper-case letters/digits. */
function qBrandKey(b) {
  var x = String(b == null ? '' : b).toUpperCase().replace(/[^A-Z0-9]/g, '');
  return /^(TRYLO|TRILO|TRAYLO|TRYLLO|TRYELO|TRAILO)/.test(x) ? 'TRYLO' : x;
}
/** Distinct brand keys of an order's lines (pending leftover lines as fallback). [] = no brand on the order. */
function orderBrandKeys(o) {
  var m = {}, ls = (o && o.lines) || [];
  if (!ls.some(function (l) { return l && qBrandKey(l.brand); })) ls = (o && o.pending_lines) || ls;
  ls.forEach(function (l) { var k = l && qBrandKey(l.brand); if (k) m[k] = 1; });
  return Object.keys(m);
}
function qHoldMode(x) { return x === 'hold' || x === 'not' || x === 'cl' ? x : ''; }
/** qh: '' = All, 'hold' = held orders, 'not' = not held, 'cl' = waiting on credit limit approval. */
function qHoldOk(o, qh) { if (qh === 'hold') return !!Number(o && o.hold); if (qh === 'not') return !Number(o && o.hold); if (qh === 'cl') return clBlocked(o); return true; }
/** qb: '' = All brands, Q_BRAND_NONE = orders without a brand, else a brand key. Mixed orders (TRYLO + C9) match each of their brands. */
function qBrandOk(o, qb) {
  if (!qb) return true;
  var ks = orderBrandKeys(o);
  return qb === Q_BRAND_NONE ? !ks.length : ks.indexOf(qb) >= 0;
}
/** Brand options from the orders in lists: standard BRANDS first, then others A-Z, then "Brand nahi" if some order has no brand. */
function qBrandOptions(lists) {
  var seen = {}, none = false;
  (lists || []).forEach(function (l) { (l || []).forEach(function (o) { var ks = orderBrandKeys(o); if (!ks.length) none = true; ks.forEach(function (k) { seen[k] = 1; }); }); });
  var std = BRANDS.filter(function (b) { return seen[b]; }), rest = Object.keys(seen).filter(function (b) { return BRANDS.indexOf(b) < 0; }).sort();
  return std.concat(rest).map(function (b) { return [b, b]; }).concat(none ? [[Q_BRAND_NONE, 'Brand nahi']] : []);
}
// Meri queue date filter (client-side, by order_date; show_from still applies on the server)
function addDays(d, n) { return new Date(Date.parse(d + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10); }
function qRange(k, d1, d2) {
  var t = today(), dow = (new Date(t + 'T00:00:00Z').getUTCDay() + 6) % 7; // Monday = 0
  switch (k) {
    case 'today': return [t, t]; case 'yday': var y = addDays(t, -1); return [y, y];
    case 'week': return [addDays(t, -dow), t]; case 'month': return [t.slice(0, 8) + '01', t];
    case 'date': return d1 ? [d1, d1] : null; case 'range': return d1 || d2 ? [d1 || '0000-00-00', d2 || '9999-12-31'] : null;
    default: return null;
  }
}
function stillInWorkQueue(o) {
  if (!o || o.stage === 'cancelled' || o.stage === 'merged' || o.stage === 'dispatched' || o.stage === 'delivered') return false;
  var stages = (S.m && S.m.stages) || ['new', 'punched', 'allocated', 'picked', 'checked', 'billed', 'packed', 'dispatched', 'delivered', 'cancelled'];
  var i = stages.indexOf(o.stage), b = stages.indexOf('packed');
  return i >= 0 && b >= 0 ? i < b : ['new', 'punched', 'allocated', 'picked', 'checked', 'billed'].indexOf(o.stage) >= 0; /* v36: billed stays for packing, packed leaves to Ready for despatch */
}
function isReadyStageO(o) { return !!o && (o.stage === 'packed' || o.stage === 'dispatched'); }
function isDeliveredStageO(o) { return !!o && o.stage === 'delivered'; }
var DIRECT_DELIVER_BEFORE = '2026-11-10';
function orderDateYmd(o) {
  if (!o) return '';
  function parse(v) {
    if (v == null || v === '') return '';
    var s = String(v).trim(), m;
    if ((m = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(s))) return m[1] + '-' + ('0' + Number(m[2])).slice(-2) + '-' + ('0' + Number(m[3])).slice(-2);
    if ((m = /^(\d{1,2})[-\/.](\d{1,2})[-\/.](\d{2,4})/.exec(s))) {
      var y = m[3].length === 2 ? '20' + m[3] : m[3];
      return y + '-' + ('0' + Number(m[2])).slice(-2) + '-' + ('0' + Number(m[1])).slice(-2);
    }
    return '';
  }
  return parse(o.order_date) || parse(o.created_at) || parse(o.src_at) || '';
}
function canDirectDeliverFromPack(o) {
  if (!o || o.stage !== 'billed' || Number(o.hold)) return false;
  var d = orderDateYmd(o);
  return !!(d && d < DIRECT_DELIVER_BEFORE);
}
function canUseDirectDeliver(o) { return canDirectDeliverFromPack(o) && ['admin', 'warehouse_manager', 'packer', 'checker', 'dispatch'].concat(hasInterchange() ? ['picker'] : []).indexOf(role()) >= 0; }
function serverHasDelivered() { var st = (S.m && S.m.stages) || []; return st.indexOf('delivered') >= 0; }
function isHistTab(st) { return st === 'ready' || st === 'delivered'; }
function packingDeliverBtn(o) {
  if (!canUseDirectDeliver(o)) return '';
  return '<div style="margin-top:8px"><button type="button" class="good" data-deliv="' + o.id + '" style="width:100%;min-height:44px">Delivered mark karein</button><div class="small muted">10 Nov se pehle ka order — pack / dispatch skip</div></div>';
}
function confirmDirectDeliver(o, after) {
  if (!o || !canUseDirectDeliver(o)) return;
  if (!confirm((o.track_no || o.order_no || ('#' + o.id)) + ' ko seedha Delivered mark karein? Pack aur dispatch skip ho jayega.')) return;
  call('step', { id: o.id, action: 'deliver', done_by: (S.user && S.user.name) || '' }).then(function () { toast('Delivered mark ho gaya'); if (after) after(); }).catch(fail);
}
function bindDirectDeliver(root, orders, after) {
  Array.prototype.forEach.call((root || document).querySelectorAll('[data-deliv]'), function (b) {
    b.onclick = function (e) {
      if (e) e.stopPropagation();
      var id = Number(b.getAttribute('data-deliv'));
      var o = (orders || []).filter(function (x) { return Number(x.id) === id; })[0];
      confirmDirectDeliver(o, after);
    };
  });
}
function roleKeepsBilledInQueue() { var r = role(); return r === 'packer' || r === 'checker' || r === 'dispatch' || (r === 'picker' && hasInterchange()); /* v59: a picker login can be a Checker & Packer */ }
/** Bill-date window for Ready for despatch. Default last 7 days inclusive. Always returns a range so the tab stays fast. */
function billedQRange(k, d1, d2) {
  var t = today();
  switch (k) {
    case 'today': return [t, t];
    case 'yday': var y = addDays(t, -1); return [y, y];
    case 'month': return [t.slice(0, 8) + '01', t];
    case 'date': return [d1 || t, d1 || t];
    case 'range': return [d1 || addDays(t, -6), d2 || t];
    case 'last7':
    default: return [addDays(t, -6), t];
  }
}

function leftoverCard(o) {
  var lines = (o.pending_lines || []).filter(function (l) { return Number(l.remaining) > 0; }).map(function (l) { return h(l.brand) + (l.item ? ' ' + h(l.item) : '') + ' ' + pcs(l.remaining); }).join(' + ');
  var cyc = o.pending_cycle_info || (Number(o.pending_cycle) ? { cycle_status: o.stage, picker_name: o.picker_name } : null);
  var btn = can('pendingexec') && o.pending_status === 'open' && !cyc ? ' <button type="button" class="sm primary" data-pex="' + o.id + '">' + (hasPendingChild() ? 'Execute pending → naya order' : 'Pending executed') + '</button>' : '';
  var cycNote = cyc ? ' • <span class="short">Cycle chal raha: ' + h(stageLbl(o.stage)) + (cyc.picker_name ? ' • picker ' + h(cyc.picker_name) : '') + '</span>' : '';
  return '<div class="card qcard" data-oid="' + o.id + '" style="cursor:pointer">' + cardInner(o) + '<div class="small">Baaki: <b>' + pcs(o.pending_qty) + '</b>' + (lines ? ' • ' + lines : '') + cycNote + btn + '</div></div>';
}
function pendingExecFormHtml(o) {
  var rows = (o.pending_lines || []).map(function (l) {
    var rem = Number(l.remaining) || 0;
    return '<div class="row" style="margin:6px 0;align-items:center"><div style="flex:1"><b>' + h(l.brand) + (l.item ? ' ' + h(l.item) : '') + '</b><div class="small muted">Baaki ' + pcs(rem) + (l.opening != null ? ' / opening ' + pcs(l.opening) : '') + '</div></div>' +
      (rem > 0 ? '<input class="pexq" data-line="' + h(l.line_id) + '" type="number" min="0" max="' + rem + '" value="' + rem + '" style="width:90px;flex:0">' : '<span class="small muted">0</span>') + '</div>';
  }).join('') || '<p class="muted small">Line-wise pending nahi mila — total baaki ' + pcs(o.pending_qty) + '</p>';
  return '<div id="pexbox"><h3>Pending executed — ' + trk(o) + h(ono(o)) + ' ' + h(o.dealer_name) + '</h3><p class="small muted">Yahi purana order (sirf leftover qty) picking queue mein wapas jayega. Naya order nahi banega. Baaki: <b>' + pcs(o.pending_qty) + '</b>. Bill invoice baad mein billing step par lagega.</p>' +
    whoSel('pex_picker', 'picker', '', 'Picker chunein') +
    '<label>Date</label><input type="date" id="pexd" value="' + h(today()) + '">' +
    '<div style="margin-top:8px"><b>Leftover quantity (brand / item) — itni qty pick ke liye jaayegi</b>' + rows + '</div>' +
    '<label style="margin-top:8px">Note (optional)</label><input id="pexn">' +
    '<button class="primary big" id="pexsav" style="margin-top:12px">Picker assign karke picking par bhejein</button></div>';
}
function bindPendingExecForm(o, ondone) {
  $('pexsav').onclick = function () {
    var lines = [];
    Array.prototype.forEach.call(document.querySelectorAll('.pexq'), function (i) { if (i.value !== '' && isFinite(Number(i.value)) && Number(i.value) > 0) lines.push({ line_id: i.getAttribute('data-line'), qty: Number(i.value) }); });
    if (!lines.length) return toast('Kam se kam ek leftover quantity daalein', 'err');
    var pickerName = whoVal('pex_picker'); if (!pickerName) return toast('Picker chunein', 'err');
    var pu = (S.m.users || []).filter(function (u) { return u.name === pickerName; })[0];
    var d = { order_id: o.id, exec_date: val('pexd'), picker_name: pickerName, note: val('pexn'), lines: lines };
    if (pu) d.picker_id = pu.id;
    if (!confirm(pickerName + ' ko is purane order ki leftover qty pick karne ke liye assign karein? Order Meri queue ki picking mein chala jayega.')) return;
    call('savePendingExec', d).then(function (r) {
      toast('Picking par bhej diya • ' + h(r.picker_name || pickerName) + ' • leftover ' + pcs(r.planned) + ' • baaki pick ke baad ghatagi');
      var sh = document.querySelector('.sheet'); if (sh) sh.remove();
      if (ondone) ondone(r);
    }).catch(function (e) { if (/Unknown action/i.test(String(e && e.message || e))) toast('Server update baaki hai — pehle naya Code.gs (v31) deploy karein', 'err'); else fail(e); });
  };
}
function openPendingExec(o, ondone) {
  if (!can('pendingexec')) return toast('Sirf warehouse manager pending execute kar sakte hain', 'err');
  if (o.pending_cycle || (o.pending_cycle_info && o.pending_cycle_info.cycle_status && o.pending_cycle_info.cycle_status !== 'billed')) return toast('Yeh order pehle se picking / billing cycle mein hai', 'err');
  if (o.pending_status !== 'open' || !(Number(o.pending_qty) > 0)) return toast('Is order par leftover pending nahi hai', 'err');
  if (hasPendingChild()) {
    /* v43: new model. Show every open pending line of this dealer (all old orders), create one NEW order. */
    return call('dealerPending', { dealer_name: o.dealer_name, dealer_src_id: o.dealer_src_id || '' }).then(function (r) { openDealerExecute(o, (r && r.open) || [], ondone); })
      .catch(function () { openDealerExecute(o, S.leftAll || [], ondone); });
  }
  if (!(o.pending_lines && o.pending_lines.length)) {
    return call('order', { id: o.id }).then(function (r) { openPendingExec(r.order, ondone); }).catch(fail);
  }
  sheet(pendingExecFormHtml(o));
  bindPendingExecForm(o, ondone);
}

// ---------------- v43: Pending executed = NEW order per dealer (bulk tick + push), month-end Archive view
function hasPendingChild() { return !!(S.m && S.m.features && S.m.features.pending_child); }
function isPendingChildC(o) { return !!(o && (o.pending_tag || (o.parent_order_id !== '' && o.parent_order_id != null && Number(o.parent_order_id) > 0))); }
function normDealerC(s) { return String(s || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, ''); }
function sameDealerC(a, b) {
  if (!a || !b) return false;
  var x = String(a.dealer_src_id || '').trim(), y = String(b.dealer_src_id || '').trim();
  if (x && y) return x === y;
  return normDealerC(a.dealer_name) === normDealerC(b.dealer_name);
}
function dealerKeyC(o) { var s = String(o && o.dealer_src_id || '').trim(); return s ? 'S:' + s : 'N:' + normDealerC(o && o.dealer_name); }
/** Open pending lines of open-pending orders -> flat rows [{key, dealer, o, line, rem}] (filters: brand, month yyyy-mm). */
function pendingRows(orders, f) {
  f = f || {}; var out = [];
  (orders || []).forEach(function (o) {
    if (o.pending_status !== 'open' || !(Number(o.pending_qty) > 0)) return;
    if (f.month && String(o.order_date || '').slice(0, 7) !== f.month) return;
    var ls = (o.pending_lines || []).filter(function (l) { return Number(l.remaining) > 0; });
    if (!ls.length) ls = [{ line_id: '', brand: (o.lines && o.lines[0] && o.lines[0].brand) || '', item: '', remaining: Number(o.pending_qty) }];
    ls.forEach(function (l) {
      if (f.brand && String(l.brand || '').toUpperCase() !== f.brand) return;
      out.push({ key: dealerKeyC(o), dealer: o.dealer_name || '', o: o, line: l, rem: Number(l.remaining) || 0 });
    });
  });
  return out;
}
/** Group rows by dealer, first-seen order. */
function groupRowsByDealer(rows) {
  var m = {}, list = [];
  rows.forEach(function (r) { var g = m[r.key]; if (!g) { g = m[r.key] = { key: r.key, dealer: r.dealer, rows: [], pcs: 0, orders: {} }; list.push(g); } g.rows.push(r); g.pcs += r.rem; g.orders[r.o.id] = 1; });
  list.forEach(function (g) { g.order_count = Object.keys(g.orders).length; });
  return list;
}
/** Summary of a selection [{order_id,line_id,qty}] -> {dealers, orders, pcs}. */
function execSelectionSummary(sel, ordersById) {
  var d = {}, o = {}, p = 0;
  (sel || []).forEach(function (x) { var od = ordersById[x.order_id]; d[od ? dealerKeyC(od) : 'X' + x.order_id] = 1; o[x.order_id] = 1; p += Number(x.qty) || 0; });
  return { dealers: Object.keys(d).length, orders: Object.keys(o).length, pcs: p };
}
function pendingLineRowHtml(r, checked, cls) {
  var o = r.o, l = r.line;
  return '<div class="pbrow" style="display:flex;gap:8px;align-items:center;padding:6px 0;border-top:1px solid #eef0f4">' +
    '<input type="checkbox" class="' + cls + 'sel" data-o="' + o.id + '" data-l="' + h(l.line_id) + '" data-k="' + h(r.key) + '"' + (checked ? ' checked' : '') + ' style="width:22px;height:22px;flex:0 0 22px">' +
    '<div style="flex:1;min-width:0"><b>' + h(l.brand) + (l.item ? ' ' + h(l.item) : '') + '</b><div class="small muted" style="overflow-wrap:anywhere">' + trk(o) + '<a href="#/o/' + o.id + '">' + h(ono(o)) + '</a> • ' + h(dmy(o.order_date)) + ' • baaki ' + pcs(r.rem) + '</div></div>' +
    '<input type="number" inputmode="numeric" class="' + cls + 'q" data-o="' + o.id + '" data-l="' + h(l.line_id) + '" min="1" max="' + r.rem + '" value="' + r.rem + '" style="width:64px;flex:0 0 64px">' +
    '</div>';
}
function readSelection(root, cls) {
  var out = [];
  Array.prototype.forEach.call(root.querySelectorAll('.' + cls + 'sel:checked'), function (c) {
    var q = root.querySelector('.' + cls + 'q[data-o="' + c.getAttribute('data-o') + '"][data-l="' + c.getAttribute('data-l') + '"]');
    var n = q ? Number(q.value) : 0;
    if (n > 0) out.push({ order_id: Number(c.getAttribute('data-o')), line_id: c.getAttribute('data-l'), qty: n });
  });
  return out;
}
/** executePending: one backend call (lock, per-dealer results, request_id makes a double tap safe). opts {picker_name, picker_id, note}. */
function runExecutePending(sel, ordersById, opts, ondone) {
  if (!sel.length) return toast('Kam se kam ek pending line tick karein', 'err');
  if (sel.some(function (x) { return x.qty !== Math.round(x.qty); })) return toast('Qty poori pcs mein daalein', 'err');
  var s = execSelectionSummary(sel, ordersById);
  if (!confirm(s.dealers + ' dealer' + (s.dealers > 1 ? 's' : '') + ' • ' + s.orders + ' purane order • ' + s.pcs + ' pcs\n\nHar dealer ka EK naya "Pending executed" order banega (purane order ka reference ke saath). Purane order ka pending band ho jayega.\n\nAage badhein?')) return;
  opts = opts || {};
  var d = { lines: sel, note: opts.note || '', request_id: 'pe' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8) };
  if (opts.picker_name) d.picker_name = opts.picker_name; if (opts.picker_id) d.picker_id = opts.picker_id;
  return call('executePending', d).then(function (r) {
    var oks = (r.results || []).filter(function (x) { return x.ok; }), errs = (r.results || []).filter(function (x) { return !x.ok; });
    document.querySelectorAll('.sheet').forEach(function (x) { x.remove(); });
    if (!errs.length) toast(oks.length + ' naya order bana • ' + pcs(r.pcs) + ' • ' + oks.map(function (x) { return x.order_no; }).join(', '));
    else sheet('<h3>Pending executed: result</h3>' + oks.map(function (x) { return '<div class="small">✅ <b>' + h(x.dealer_name) + '</b>: <a href="#/o/' + x.id + '">' + h(x.order_no) + '</a> • ' + pcs(x.planned) + '</div>'; }).join('') +
      errs.map(function (x) { return '<div class="small short">❌ <b>' + h(x.dealer_name || '-') + '</b>: ' + h(x.error) + '</div>'; }).join(''));
    if (ondone) ondone(r);
  }).catch(function (e) { if (isUnknownAction(e)) toast('Server par Code_v41 deploy baaki hai. Tab tak purana tarika chalega.', 'err'); else fail(e); });
}
/** Dealer sheet: every open pending line of this dealer (all old orders); the tapped order is pre-ticked. */
function openDealerExecute(o, allOrders, ondone) {
  var mine = (allOrders || []).filter(function (x) { return sameDealerC(x, o); });
  if (!mine.some(function (x) { return Number(x.id) === Number(o.id); })) mine.unshift(o);
  var rows = pendingRows(mine, {}), by = {}; mine.forEach(function (x) { by[x.id] = x; });
  var d = sheet('<div id="pdx"><h3>Execute pending: ' + h(o.dealer_name) + '</h3><p class="small muted">Tick karein kaunsi pending qty ab bhejni hai. Is dealer ka <b>ek naya order</b> banega, tag <b>Pending executed</b>, purane order ka reference ke saath. Purana order picking mein wapas nahi jaata.</p>' +
    '<label class="chk"><input type="checkbox" id="pdxall"> Sab chunein</label>' +
    rows.map(function (r) { return pendingLineRowHtml(r, Number(r.o.id) === Number(o.id), 'pdx'); }).join('') +
    whoSel('pdx_picker', 'picker', '', 'Picker (optional; Trylo ho to pehle punching)') +
    '<label>Note (optional)</label><input id="pdxn">' +
    '<button class="primary big" id="pdxgo" style="margin-top:12px">Naya order banayein</button></div>');
  var box = d.querySelector('#pdx');
  function upd() { var s = execSelectionSummary(readSelection(box, 'pdx'), by); $('pdxgo').textContent = 'Naya order banayein (' + s.orders + ' order • ' + s.pcs + ' pcs)'; }
  $('pdxall').onchange = function () { var on = this.checked; Array.prototype.forEach.call(box.querySelectorAll('.pdxsel'), function (c) { c.checked = on; }); upd(); };
  box.addEventListener('input', upd); box.addEventListener('change', upd); upd();
  $('pdxgo').onclick = function () {
    var pn = whoVal('pdx_picker'), pu = pn ? (S.m.users || []).filter(function (u) { return u.name === pn; })[0] : null;
    runExecutePending(readSelection(box, 'pdx'), by, { picker_name: pn, picker_id: pu && pu.id, note: val('pdxn') }, ondone);
  };
}
/** Pending leftover tab, manager / admin: brand + month filters (dealer filter = queue dealer box), tick lines / dealer / all, bulk push. */
function pendingBulkHtml(lo) {
  var fb = LS.getItem('imw_pbb') || '', fm = LS.getItem('imw_pbm') || '';
  var brands = {}, months = {};
  pendingRows(lo, {}).forEach(function (r) { if (r.line.brand) brands[String(r.line.brand).toUpperCase()] = 1; months[String(r.o.order_date || '').slice(0, 7)] = 1; });
  var groups = groupRowsByDealer(pendingRows(lo, { brand: fb, month: fm }));
  var sel = function (id, cur, opts, all) { return '<select id="' + id + '" style="flex:1;min-width:0"><option value="">' + all + '</option>' + opts.map(function (x) { return '<option' + (x === cur ? ' selected' : '') + '>' + h(x) + '</option>'; }).join('') + '</select>'; };
  return '<div class="card" id="pbk"><div style="display:flex;gap:8px;flex-wrap:wrap">' + sel('pbb', fb, Object.keys(brands).sort(), 'Sab brands') + sel('pbm', fm, Object.keys(months).filter(Boolean).sort().reverse(), 'Sab months') + '</div>' +
    '<label class="chk" style="margin-top:8px"><input type="checkbox" id="pball"> <b>Sab chunein</b> (' + groups.length + ' dealers)</label>' +
    '<div class="small muted">Dealer ya line tick karein, qty badal sakte hain. Neeche wala button har dealer ka ek naya order banata hai.</div></div>' +
    (groups.length ? groups.map(function (g) {
      return '<div class="card"><label class="chk" style="font-weight:700"><input type="checkbox" class="pbdl" data-k="' + h(g.key) + '"> ' + h(g.dealer) + '</label><div class="small muted">' + g.order_count + ' purane order • ' + pcs(g.pcs) + ' baaki</div>' +
        g.rows.map(function (r) { return pendingLineRowHtml(r, false, 'pb'); }).join('') + '</div>';
    }).join('') : '<div class="card center muted">Is filter mein koi pending nahi.</div>') +
    /* sticky action bar: stays just above the bottom nav while the list scrolls */
    '<div id="pbbar" style="position:sticky;bottom:calc(68px + env(safe-area-inset-bottom));z-index:900;background:#fff;border:1px solid #e2e8f0;border-radius:12px;box-shadow:0 -2px 12px rgba(0,0,0,.08);padding:8px 10px;display:flex;gap:8px;align-items:center;margin-top:8px">' +
    '<div class="small" id="pbsum" style="flex:1;min-width:0">Kuch nahi chuna</div><button class="primary" id="pbgo" style="flex:0 0 auto;width:auto;white-space:nowrap">Execute pending (bulk)</button></div>';
}
function bindPendingBulk(root, lo, ondone) {
  var by = {}; (lo || []).forEach(function (x) { by[x.id] = x; });
  function upd() { var s = execSelectionSummary(readSelection(root, 'pb'), by); $('pbsum').innerHTML = s.pcs ? '<b>' + s.dealers + '</b> dealer • <b>' + s.orders + '</b> order • <b>' + pcs(s.pcs) + '</b> → ' + s.dealers + ' naye order' : 'Kuch nahi chuna'; }
  $('pbb').onchange = function () { LS.setItem('imw_pbb', this.value); ondone(); };
  $('pbm').onchange = function () { LS.setItem('imw_pbm', this.value); ondone(); };
  $('pball').onchange = function () { var on = this.checked; Array.prototype.forEach.call(root.querySelectorAll('.pbsel,.pbdl'), function (c) { c.checked = on; }); upd(); };
  Array.prototype.forEach.call(root.querySelectorAll('.pbdl'), function (c) {
    c.onchange = function () { var k = c.getAttribute('data-k'), on = c.checked; Array.prototype.forEach.call(root.querySelectorAll('.pbsel'), function (x) { if (x.getAttribute('data-k') === k) x.checked = on; }); upd(); };
  });
  root.addEventListener('input', upd); root.addEventListener('change', upd); upd();
  $('pbgo').onclick = function () { runExecutePending(readSelection(root, 'pb'), by, {}, ondone); };
}
/** Order detail: a Pending executed order shows its old order(s) and the referenced lines. */
function pendingChildCard(o) {
  if (!isPendingChildC(o)) return '';
  var refs = o.pending_refs || [], ps = o.parent_orders || [];
  if (!refs.length && o.pending_ref_json) { try { refs = JSON.parse(o.pending_ref_json) || []; } catch (e) { refs = []; } }
  var links = ps.length ? ps.map(function (p) { return '<a href="#/o/' + p.id + '">' + h(p.track_no ? p.track_no + ' ' : '') + h(p.order_no || '#' + p.id) + '</a>' + (p.order_date ? ' (' + h(dmy(p.order_date)) + ')' : '') + (p.invoice_no ? ' • Inv ' + h(p.invoice_no) : '') + (p.archived ? ' • archive' : ''); }).join('<br>')
    : '<a href="#/o/' + h(o.parent_order_id) + '">' + h(o.parent_order_no || '#' + o.parent_order_id) + '</a>';
  return '<div class="card" style="border-color:#7b4fb0"><h3><span class="pill pe" style="background:#efe3ff;color:#5b2a86">↩ Pending executed</span></h3><p class="small">Yeh naya order purane order ke pending se bana hai.</p><div class="small"><b>Purana order:</b><br>' + links + '</div>' +
    (refs.length ? '<div class="small" style="margin-top:6px">' + refs.map(function (x) { return h(x.order_no) + ': ' + h(x.brand) + (x.item ? ' ' + h(x.item) : '') + ' ' + pcs(x.qty); }).join('<br>') + '</div>' : '') + '</div>';
}

// ---------------- Archive (month-end): search, CSV, admin restore, dry-run preview
function vArchive(v) {
  if (!can('pendingexec')) { v.innerHTML = '<div class="card">Archive sirf admin / warehouse manager dekh sakte hain.</div>'; return; }
  var f = { dealer: LS.getItem('imw_arq') || '', order_no: '', item: '', month: LS.getItem('imw_arm') || '' };
  v.innerHTML = '<div class="row"><h2>🗄️ Archive</h2><button class="sm" id="arcsv">CSV</button></div><p class="small muted">Har mahine ki ' + h((S.m && S.m.archive_day) || 5) + ' tareekh ko pichhle mahine ke <b>delivered</b> orders (jinka koi pending baaki nahi) yahan aa jaate hain. Pipeline wale orders active lists mein rehte hain.</p>' +
    '<div class="card"><div class="grid2"><div><label>Dealer</label><input id="ard" value="' + h(f.dealer) + '"></div><div><label>Order / invoice no</label><input id="aro"></div><div><label>Item / brand</label><input id="ari"></div><div><label>Month</label><select id="arm"><option value="">Sab</option>' + (f.month ? '<option selected>' + h(f.month) + '</option>' : '') + '</select></div></div><button class="primary" id="ars" style="margin-top:8px">Search</button></div>' +
    '<div id="arsum" class="small muted"></div><div id="arlst"></div>' +
    '<div class="card"><h3>Month-end</h3><p class="small muted">Dry run sirf dikhata hai kya archive hoga, kuch badalta nahi.</p><button class="sm" id="ardry">Dry run dekhein</button>' + (isAdmin() ? ' <button class="sm danger" id="arrun">Month-end abhi chalayein</button>' : '') + '<div id="ardryout" class="small"></div></div>';
  var last = [];
  function search() {
    f = { dealer: val('ard'), order_no: val('aro'), item: val('ari'), month: $('arm').value };
    LS.setItem('imw_arq', f.dealer); LS.setItem('imw_arm', f.month);
    call('archiveSearch', f).then(function (r) {
      var cur = f.month; $('arm').innerHTML = '<option value="">Sab</option>' + (r.months || []).map(function (m) { return '<option' + (m === cur ? ' selected' : '') + '>' + h(m) + '</option>'; }).join('');
      last = r.orders || [];
      $('arsum').innerHTML = '<b>' + r.total + '</b> archived orders' + (r.total > last.length ? ' (pehle ' + last.length + ' dikh rahe)' : '') + (isAdmin() && last.length ? ' · <button class="sm" id="arres">Restore chune hue</button>' : '');
      $('arlst').innerHTML = last.length ? last.map(function (o) {
        return '<div class="card">' + (isAdmin() ? '<label class="chk"><input type="checkbox" class="arsel" data-id="' + o.id + '"> chunein</label>' : '') + cardInner(o) + '<div class="small muted">Archive: ' + h(o.archived_month || '') + ' • ' + h(o.archived_by || '') + (o.invoice_no ? ' • Inv ' + h(o.invoice_no) : '') + '</div></div>';
      }).join('') : '<div class="card center muted">Kuch nahi mila.</div>';
      if ($('arres')) $('arres').onclick = function () {
        var ids = Array.prototype.map.call(document.querySelectorAll('.arsel:checked'), function (x) { return Number(x.getAttribute('data-id')); });
        if (!ids.length) return toast('Restore ke liye orders chunein', 'err');
        if (!confirm(ids.length + ' orders archive se wapas active lists mein laayein?')) return;
        call('archiveRestore', { ids: ids }).then(function (x) { toast(x.restored + ' orders wapas aa gaye'); search(); }).catch(fail);
      };
    }).catch(function (e) { if (isUnknownAction(e)) v.innerHTML = '<div class="card"><h3>Archive abhi band hai</h3><p>Server par naya backend (Code_v41) deploy karein: Manage deployments > pencil > New version.</p></div>'; else fail(e); });
  }
  $('ars').onclick = search;
  $('arcsv').onclick = function () { csv(last.map(function (o) { return { order_no: o.order_no || o.src_id, track_no: o.track_no || '', order_date: o.order_date, dealer: o.dealer_name, stage: o.stage, invoice_no: o.invoice_no || '', pcs: o.pcs, items: (o.lines || []).map(function (l) { return l.brand + (l.item ? ' ' + l.item : '') + ' ' + l.ordered_qty; }).join(' + '), archived_month: o.archived_month || '', archived_by: o.archived_by || '' }; }), 'archive'); };
  function showPlan(r, ran) {
    var c = r.counts || {};
    $('ardryout').innerHTML = '<p>' + (ran ? '<b>Ho gaya.</b> ' : '<b>Dry run</b> ') + '(' + h(r.run_month) + ', cutoff ' + h(dmy(r.cutoff)) + '): archive <b>' + (ran ? r.archived_now : c.archive) + '</b> • pipeline mein rahenge <b>' + c.keep + '</b> (pending wale ' + (c.keep_with_pending || 0) + ')</p>' +
      ((r.archive || []).length && !ran ? '<details><summary>Archive honge (' + c.archive + ')</summary>' + r.archive.slice(0, 100).map(function (x) { return h(x.order_no) + ' • ' + h(x.dealer_name) + ' • ' + h(dmy(x.order_date)); }).join('<br>') + '</details>' : '') +
      ((r.keep || []).length ? '<details><summary>Pipeline mein rahenge (' + c.keep + ')</summary>' + r.keep.slice(0, 100).map(function (x) { return '<a href="#/o/' + x.id + '">' + h(x.order_no) + '</a> • ' + h(x.dealer_name) + ' • ' + h(stageLbl(x.stage)) + (x.pending ? ' • pending ' + pcs(x.pending) : ''); }).join('<br>') + '</details>' : '');
  }
  $('ardry').onclick = function () { call('archivePreview', {}).then(function (r) { showPlan(r, false); }).catch(fail); };
  if ($('arrun')) $('arrun').onclick = function () { if (!confirm('Pichhle mahine ke delivered orders (bina pending) abhi archive karein? Baad mein Restore ho sakta hai.')) return; call('archiveRunNow', {}).then(function (r) { showPlan(r, true); search(); }).catch(fail); };
  search();
}

function vQueue(v) {
  var hq = hashQuery(); S.qdq = null;
  var bk = LS.getItem('imw_bqf') || 'last7', bd1 = LS.getItem('imw_bqd1') || '', bd2 = LS.getItem('imw_bqd2') || '';
  var br0 = billedQRange(bk, bd1, bd2);
  /* v41: one batched round trip (was 6 calls + masters before them), shown from the phone cache first, refreshed in the background. */
  var reqs = [{ a: 'orders', d: {} }, can('view') ? { a: 'dupList', d: {} } : null, { a: 'pendingLeft', d: {} }, hq.d ? { a: 'dealerPending', d: { dealer_name: hq.d, dealer_src_id: hq.src || '' } } : null,
    { a: 'billedOrders', d: { ready: 1, from: br0[0], to: br0[1] } }, { a: 'billedOrders', d: { delivered: 1, from: br0[0], to: br0[1] } }, { a: 'cancelledOrders', d: { days: 60 } }];
  function pick(r, i) {
    if (!r) return null;
    if (i === 0) { if (!r.ok) throw new Error(r.error); return r.data; }
    if (i >= 4) return r.ok ? r.data : { error: new Error(r.error), orders: [], count: 0, from: br0[0], to: br0[1] };
    return r.ok ? r.data : null;
  }
  loadViewData('q:' + role() + ':' + (hq.d || '') + ':' + (hq.src || '') + ':' + br0.join(','), reqs, function (res, mode) {
    var rs = res.map(pick);
    if (mode === 'refresh' && S.qdq != null && !hq.d) hq.d = S.qdq;
    var raw = (rs[0] || []).filter(function (o) { return !isStore(o); }).filter(pcQueueOk), dupPairs = rs[1], left = rs[2], dealerPend = rs[3], billed = rs[4] || { orders: [], count: 0 }, delivered = rs[5] || { orders: [], count: 0 }, cancelled = rs[6] || { orders: [], count: 0 };
    if (cancelled.error) cancelled = { orders: [], count: 0, needDeploy: 1 };
    if (left && left.orders) {
      var leftOnly = left.orders.filter(function (o) { return !isStore(o); });
      left = { orders: leftOnly, count: leftOnly.length, remaining: leftOnly.reduce(function (a, o) { return a + (Number(o.pending_qty) || 0); }, 0), erp_only: (left.erp_only || []).filter(function (o) { return !isStore(o); }) };
    }
    if (isPC()) { /* v63: P/C/P login: side tabs only show orders it picked / checked & packed */
      billed = Object.assign({}, billed, { orders: pcOnly(billed.orders) }); delivered = Object.assign({}, delivered, { orders: pcOnly(delivered.orders) }); cancelled = Object.assign({}, cancelled, { orders: pcOnly(cancelled.orders) });
      if (left && left.orders) left = Object.assign({}, left, { orders: pcOnly(left.orders), erp_only: [] });
    }
    var list = roleKeepsBilledInQueue() ? raw : raw.filter(stillInWorkQueue);
    var k = LS.getItem('imw_qf') || '', d1 = LS.getItem('imw_qd1') || '', d2 = LS.getItem('imw_qd2') || '';
    var qs = LS.getItem('imw_qs') || '', dq = hq.d || '';
    var qh = qHoldMode(LS.getItem('imw_qh') || ''), qb = LS.getItem('imw_qb') || ''; /* v56 */
    if (qs === 'billed') { qs = 'ready'; LS.setItem('imw_qs', qs); }
    if (qs === 'checking' || qs === 'packing') { qs = 'checkpack'; LS.setItem('imw_qs', qs); } /* v57: one Check & Pack chip */
    var opts = [['', 'Sab dates'], ['today', 'Aaj'], ['yday', 'Kal'], ['week', 'Is hafte'], ['month', 'Is mahine'], ['date', 'Ek date'], ['range', 'From - To']];
    var billedOpts = [['last7', 'Last 7 days'], ['today', 'Aaj'], ['yday', 'Kal'], ['month', 'Is mahine'], ['date', 'Ek date'], ['range', 'From - To']];
    var stageOpts = [['', 'Sab'], ['punching', 'Punching'], ['allocate', 'Allocate'], ['picking', 'Picking'], ['checkpack', 'Check & Pack'], ['billing', 'Billing'], ['ready', 'Ready for despatch'], ['delivered', 'Delivered'], ['hold', 'HOLD'], ['carry', '↪ Carry fwd'], ['dup', '⚠ Duplicates'], ['pending_bill', 'Pending for billing'], ['pending_left', 'Pending leftover'], ['cancelled', 'Cancelled']];
    if (hasInterchange() && isPC()) { /* v59: picker / checker / packer login: heads Sab, Picking, Check & Pack (no Allocate / Billing / Duplicates) */ stageOpts = stageOpts.filter(function (x) { return ['allocate', 'billing', 'dup'].indexOf(x[0]) < 0; }); if (['allocate', 'billing', 'dup'].indexOf(qs) >= 0) { qs = ''; LS.setItem('imw_qs', qs); } }

    v.innerHTML = '<div class="row"><h2>Meri queue (<span id="qn">' + list.length + '</span>)</h2>' + (isMgr() ? '<a class="btn sm" href="#/wl" id="qwl">👥 User workload</a>' : '') + syncBtn() + '</div><p class="small muted">Last sync: ' + tm(S.m.last_sync) + '</p>' +
      '<div class="row"><select id="qf"></select>' +
      '<input type="date" id="qd1" title="Date / From"><input type="date" id="qd2" title="To"></div>' +
      '<div class="row" style="margin-top:8px;flex-wrap:wrap;gap:6px"><input id="qdl" placeholder="Dealer / customer search" style="flex:1;min-width:180px" list="qdl_list" autocomplete="off"><datalist id="qdl_list"></datalist></div>' +
      '<div class="qhb" id="qhb"><div class="seg qhseg" id="qhold" role="group" aria-label="Hold filter"><span class="qhbl">Hold</span><button type="button" data-qh="">Sab</button><button type="button" data-qh="hold">Hold</button><button type="button" data-qh="not">Not hold</button><button type="button" data-qh="cl">Credit approval</button></div><label class="qbsel"><span class="qhbl">Brand</span><select id="qb" aria-label="Brand"></select></label></div>' +
      '<div class="row" style="margin-top:6px;flex-wrap:wrap;gap:6px" id="qstages"></div>' +
      '<p class="small" id="qsum"></p><div id="qlst"></div>';
    function qStageOk(o, st) {
      if (!st) return true;
      if (st === 'hold') return !!Number(o.hold);
      if (st === 'carry') return isCarried(o); /* v58 */
      if (st === 'pending_bill') return o.stage !== 'cancelled' && o.stage !== 'dispatched' && ['new', 'punched', 'allocated', 'picked', 'checked'].indexOf(o.stage) >= 0;
      if (st === 'punching') return o.stage === 'new' && !!Number(o.needs_punch);
      if (st === 'allocate') return (o.stage === 'new' && !Number(o.needs_punch)) || o.stage === 'punched';
      if (st === 'picking') return o.stage === 'allocated';
      if (st === 'checking') return o.stage === 'picked';
      if (st === 'checkpack') return o.stage === 'picked' || o.stage === 'billed';
      if (st === 'billing') return o.stage === 'checked';
      if (st === 'packing') return o.stage === 'billed';
      if (st === 'pending_left') return o.pending_status === 'open' && Number(o.pending_qty) > 0;
      return o.stage === st;
    }
    var fwdSel = {}, dlvSel = {};
    /** v45 Bulk forward: selection survives lazy-list paging; "select all" ticks every order in the filtered list, not just the drawn cards. */
    function bindBulkFwd(f, after, pickMode, punchMode) {
      var byId = {}; f.forEach(function (o) { byId[o.id] = o; });
      function chosen() { return f.filter(function (o) { return fwdSel[o.id]; }); }
      function paint() {
        var c = chosen(), b = $('qfwd'); if (!b) return;
        b.disabled = !c.length; b.textContent = '➡ ' + (punchMode ? 'Bulk punch → Allocate' : pickMode ? mineLabel(c, qs) : bulkFwdLabel(c)) + (c.length ? ' (' + c.length + ')' : '');
        if ($('qall')) $('qall').checked = c.length > 0 && c.length === f.length;
      }
      $('qlst').onchange = function (e) { var x = e.target; if (!x || !x.classList || !x.classList.contains('qsel')) return; var id = Number(x.dataset.id); if (!byId[id]) return; if (x.checked) fwdSel[id] = 1; else delete fwdSel[id]; paint(); };
      $('qall').onchange = function () { var on = this.checked; f.forEach(function (o) { if (on) fwdSel[o.id] = 1; else delete fwdSel[o.id]; }); Array.prototype.forEach.call($('qlst').querySelectorAll('.qsel'), function (x) { x.checked = on && !!byId[Number(x.dataset.id)]; }); paint(); };
      $('qfwd').onclick = function () { var c = chosen(); if (!c.length) return toast('Order select karein', 'err'); if (punchMode) return openBulkPunch(c, function () { fwdSel = {}; fwdSel._qs = qs; after(); }); if (pickMode) return openBulkMine(c, function () { fwdSel = {}; fwdSel._qs = qs; after(); }); openBulkForward(c, function () { fwdSel = {}; fwdSel._qs = qs; after(); }); };
      paint();
    }
    function qHBOk(o) { return qHoldOk(o, qh) && qBrandOk(o, qb); }
    function qHBBits() {
      var b = [];
      if (qh) b.push(qh === 'hold' ? 'Hold' : qh === 'cl' ? 'Credit approval' : 'Not hold');
      if (qb) b.push('brand ' + h(qb === Q_BRAND_NONE ? 'nahi' : qb));
      return b;
    }
    function qDealerOk(o, q) {
      if (!q) return true;
      q = q.toUpperCase();
      return String(o.dealer_name || '').toUpperCase().indexOf(q) >= 0;
    }
    function syncDateRow() {
      var billedTab = isHistTab(qs);
      var curOpts = billedTab ? billedOpts : opts;
      var curK = billedTab ? bk : k, cur1 = billedTab ? bd1 : d1, cur2 = billedTab ? bd2 : d2;
      $('qf').innerHTML = curOpts.map(function (o) { return '<option value="' + o[0] + '"' + (o[0] === curK ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('');
      $('qd1').value = cur1; $('qd2').value = cur2;
      var need1 = billedTab ? (bk === 'date' || bk === 'range') : (k === 'date' || k === 'range');
      var need2 = billedTab ? bk === 'range' : k === 'range';
      $('qd1').style.display = need1 ? '' : 'none'; $('qd2').style.display = need2 ? '' : 'none';
      $('qdl').placeholder = billedTab ? 'Dealer / invoice / tracking' : 'Dealer / customer search';
    }
    function applyBilled(res) {
      billed = res || { orders: [], count: 0 };
      billed.orders = (billed.orders || []).filter(function (o) { return !isStore(o) && isReadyStageO(o); });
      billed.count = billed.orders.length;
      if (billed.error && /Unknown action/i.test(String(billed.error.message || billed.error))) billed.needDeploy = true;
    }
    applyBilled(billed);
    function applyDelivered(res) {
      delivered = res || { orders: [], count: 0 };
      delivered.orders = (delivered.orders || []).filter(function (o) { return !isStore(o) && isDeliveredStageO(o); });
      delivered.count = delivered.orders.length;
      if (!serverHasDelivered() || (delivered.error && /Unknown action/i.test(String(delivered.error.message || delivered.error)))) delivered.needDeploy = true;
    }
    applyDelivered(delivered);
    function billedMatch(o, q) {
      if (!q) return true;
      q = String(q).toUpperCase();
      return (String(o.dealer_name || '') + ' ' + String(o.track_no || '') + ' ' + String(o.invoice_no || '') + ' ' + String(o.order_no || '') + ' ' + String(o.src_id || '')).toUpperCase().indexOf(q) >= 0;
    }
    function billedShown() { return (billed.orders || []).filter(function (o) { return billedMatch(o, dq) && qHBOk(o); }); }
    function deliveredShown() { return (delivered.orders || []).filter(function (o) { return billedMatch(o, dq) && qHBOk(o); }); }
    function loadBilled(then) {
      var r = billedQRange(bk, bd1, bd2);
      call('billedOrders', { ready: 1, from: r[0], to: r[1] }).then(function (res) { applyBilled(res); if (then) then(); }).catch(function (e) { applyBilled({ error: e, orders: [], count: 0, from: r[0], to: r[1] }); if (then) then(); });
    }
    function loadDelivered(then) {
      var r = billedQRange(bk, bd1, bd2);
      call('billedOrders', { delivered: 1, from: r[0], to: r[1] }).then(function (res) { applyDelivered(res); if (then) then(); }).catch(function (e) { applyDelivered({ error: e, orders: [], count: 0, from: r[0], to: r[1] }); if (then) then(); });
    }
    function loadHist(then) { if (qs === 'delivered') loadDelivered(then); else loadBilled(then); }
    function drawBilled() {
      var lo = billedShown();
      var r = [billed.from || billedQRange(bk, bd1, bd2)[0], billed.to || billedQRange(bk, bd1, bd2)[1]];
      $('qn').textContent = lo.length;
      var bits = ['Bill date ' + h(dmy(r[0]) || r[0]) + ' se ' + h(dmy(r[1]) || r[1]), 'naye bill pehle'];
      var rdy = lo.filter(function (o) { return o.stage === 'packed'; }).length;
      if (dq) bits.push('search "' + h(dq) + '"');
      bits = bits.concat(qHBBits());
      var msg = billed.needDeploy
        ? 'Server update baaki hai — Ready for despatch ke liye Code_v36.gs deploy karein.'
        : (lo.length ? '<b>' + lo.length + '</b> orders pack ho chuke (<b>' + rdy + '</b> dispatch baaki). Billed par packing Packing chip se hoti hai.' : 'Is date range mein koi pack hua order nahi.');
      var canDl = !billed.needDeploy && canBulkDeliv() && lo.some(bulkDelivOk);
      $('qsum').innerHTML = bits.join(' · ') + ': ' + msg + (lo.length ? ' <button type="button" class="sm" id="bex">CSV</button>' : '') + (canDl ? bulkDelivBar('q', lo.length) : '');
      lazyList($('qlst'), lo, function (o) { return canDl ? bulkDelivCard(card(o, true), o, dlvSel) : card(o); }, { empty: '<div class="card center muted">' + (billed.needDeploy ? 'Ready for despatch tab server update ke baad khulega.' : 'Is filter mein koi ready order nahi.') + '</div>' });
      if (canDl) bindBulkDeliv('q', $('qlst'), lo, dlvSel, function () { vQueue(v); });
      if ($('bex')) $('bex').onclick = function () {
        csv(lo.map(function (o) { var t = parseBoxTypes(o); return { billed_at: o.billed_at, bill_date: o.billed_at, invoice_no: o.invoice_no, tracking_no: o.track_no, order: o.order_no || o.id, dealer: o.dealer_name, stage: o.stage, pcs: o.pcs, billed_value: o.billed_value, boxes: o.boxes || '', baby_boxes: t.baby_box || '', carton_boxes: t.carton || '', box_detail: formatBoxes(o) }; }), 'ready-for-despatch');
      };
    }
    function drawDelivered() {
      var lo = deliveredShown();
      var r = [delivered.from || billedQRange(bk, bd1, bd2)[0], delivered.to || billedQRange(bk, bd1, bd2)[1]];
      $('qn').textContent = lo.length;
      var bits = ['Delivered date ' + h(dmy(r[0]) || r[0]) + ' se ' + h(dmy(r[1]) || r[1]), 'naye pehle'];
      if (dq) bits.push('search "' + h(dq) + '"');
      bits = bits.concat(qHBBits());
      var msg = delivered.needDeploy
        ? 'Server update baaki hai — Delivered tab ke liye Code_v39.gs deploy karein.'
        : (lo.length ? '<b>' + lo.length + '</b> orders deliver ho chuke.' : 'Is date range mein koi delivered order nahi.');
      $('qsum').innerHTML = bits.join(' · ') + ': ' + msg + (lo.length ? ' <button type="button" class="sm" id="dex">CSV</button>' : '');
      lazyList($('qlst'), lo, function (o) { return card(o); }, { empty: '<div class="card center muted">' + (delivered.needDeploy ? 'Delivered tab server update ke baad khulega.' : 'Is filter mein koi delivered order nahi.') + '</div>' });
      if ($('dex')) $('dex').onclick = function () {
        csv(lo.map(function (o) { var t = parseBoxTypes(o); return { delivered_at: o.delivered_at, billed_at: o.billed_at, invoice_no: o.invoice_no, tracking_no: o.track_no, order: o.order_no || o.id, dealer: o.dealer_name, stage: o.stage, pcs: o.pcs, billed_value: o.billed_value, boxes: o.boxes || '', baby_boxes: t.baby_box || '', carton_boxes: t.carton || '', box_detail: formatBoxes(o) }; }), 'delivered');
      };
    }
    /** v56: Hold segmented control + Brand dropdown. Brand options come from the orders loaded in this queue (all chips). */
    function paintHB() {
      Array.prototype.forEach.call(document.querySelectorAll('#qhold [data-qh]'), function (b) {
        var on = b.getAttribute('data-qh') === qh; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on ? 'true' : 'false');
      });
      var opts = qBrandOptions([list, billed.orders, delivered.orders, cancelled.orders, (left && left.orders) || []]);
      if (qb && !opts.some(function (x) { return x[0] === qb; })) opts.push([qb, qb === Q_BRAND_NONE ? 'Brand nahi' : qb]);
      var sel = $('qb'), sig = qb + '|' + opts.map(function (x) { return x[0]; }).join('|');
      if (sel && sel._sig !== sig) {
        sel._sig = sig;
        sel.innerHTML = '<option value="">Sab brands</option>' + opts.map(function (x) { return '<option value="' + h(x[0]) + '"' + (x[0] === qb ? ' selected' : '') + '>' + h(x[1]) + '</option>'; }).join('');
        sel.value = qb;
      }
    }
    function draw() {
      syncDateRow();
      if (qs === 'ready' || qs === 'delivered') {
        var names = {};
        ((qs === 'delivered' ? delivered.orders : billed.orders) || []).forEach(function (o) { if (o.dealer_name) names[o.dealer_name] = 1; });
        $('qdl_list').innerHTML = Object.keys(names).sort().map(function (n) { return '<option value="' + h(n) + '">'; }).join('');
      }
      var r = qRange(k, d1, d2), base = r ? list.filter(function (o) { return qDateIn(o, r, k); }) : list; /* v58: Is mahine includes carried forward */
      paintHB();
      if (qs !== 'billed') {
        var names = {};
        base.forEach(function (o) { if (o.dealer_name) names[o.dealer_name] = 1; });
        var nk = Object.keys(names).sort(), sig = nk.length + ':' + nk.join('|').length;
        if ($('qdl_list')._sig !== sig) { $('qdl_list')._sig = sig; $('qdl_list').innerHTML = nk.map(function (n) { return '<option value="' + h(n) + '">'; }).join(''); }
      }
      var mid = base.filter(function (o) { return qDealerOk(o, dq) && qHBOk(o); });
      var pairs = dupPairs != null ? dupPairs : dupPairsFromOrders(raw);
      var shownDups = dupGroupsInList(dupGroupList(pairs), mid);
      $('qstages').innerHTML = stageOpts.map(function (s) {
        var n, leftList = (left && left.orders) || [];
        if (s[0] === 'dup') n = shownDups.length;
        else if (s[0] === 'pending_left') n = leftList.filter(function (o) { return qDealerOk(o, dq) && qHBOk(o); }).length;
        else if (s[0] === 'ready') n = billedShown().length;
        else if (s[0] === 'delivered') n = deliveredShown().length;
        else if (s[0] === 'cancelled') n = ((cancelled.orders || []).filter(function (o) { return qDealerOk(o, dq) && qHBOk(o); })).length;
        else n = mid.filter(function (o) { return qStageOk(o, s[0]); }).length;
        return '<button type="button" class="sm' + (qs === s[0] ? ' primary' : ((s[0] === 'dup' || s[0] === 'pending_left') && n ? ' danger' : '')) + '" data-qs="' + s[0] + '">' + s[1] + ' (' + n + ')</button>';
      }).join('');
      Array.prototype.forEach.call(document.querySelectorAll('#qstages [data-qs]'), function (b) {
        b.onclick = function () { qs = b.getAttribute('data-qs'); LS.setItem('imw_qs', qs); if (isHistTab(qs)) loadHist(draw); else draw(); };
      });
      var bits = [];
      if (qs !== 'billed' && r) bits.push('Order date ' + h(dmy(r[0] === '0000-00-00' ? '' : r[0]) || '...') + ' se ' + h(dmy(r[1] === '9999-12-31' ? '' : r[1]) || '...'));
      if (dq && qs !== 'billed') bits.push('dealer "' + h(dq) + '"');
      if (qs !== 'billed') bits = bits.concat(qHBBits());
      if (qs === 'ready') { drawBilled(); return; }
      if (qs === 'delivered') { drawDelivered(); return; }
      if (qs === 'cancelled') {
        var lo = (cancelled.orders || []).filter(function (o) { return qDealerOk(o, dq) && qHBOk(o); });
        $('qn').textContent = lo.length;
        $('qsum').innerHTML = (cancelled.needDeploy ? 'Server update baaki hai — Cancelled list ke liye Code_v53 deploy karein.' : '<b>' + lo.length + '</b> cancelled orders (last 60 din). Queue mein nahi aate, search yahan se.') + (lo.length ? ' <button type="button" class="sm" id="cnex">CSV</button>' : '');
        lazyList($('qlst'), lo, function (o) { return card(o); }, { empty: '<div class="card center muted">' + (cancelled.needDeploy ? 'Cancelled list server update ke baad chalegi.' : 'Koi cancelled order nahi.') + '</div>' });
        if ($('cnex')) $('cnex').onclick = function () { csv(lo, 'cancelled-orders'); };
        return;
      }
      if (qs === 'dup') {
        var oc = shownDups.reduce(function (a, g) { return a + g.orders.length; }, 0);
        $('qn').textContent = shownDups.length + (r || dq || qs ? ' / ' + list.length : '');
        $('qsum').innerHTML = (bits.length ? bits.join(' · ') + ': ' : '') + '<b>' + shownDups.length + '</b> duplicate groups, <b>' + oc + '</b> orders · <a href="#/dup">Duplicates page</a>';
        $('qlst').innerHTML = shownDups.length ? dupGroupCardsHtml(shownDups, isMgr()) : '<div class="card center muted">' + ((r || dq) ? 'Is filter mein koi possible duplicate nahi.' : 'Koi possible duplicate nahi 👍') + '</div>';
        bindDupGroupActions($('qlst'), shownDups, function () { vQueue(v); });
        return;
      }
      if (qs === 'pending_left') {
        var lo = ((left && left.orders) || []).filter(function (o) { return qDealerOk(o, dq) && qHBOk(o); });
        $('qn').textContent = lo.length;
        S.leftAll = (left && left.orders) || [];
        var bulk = can('pendingexec') && hasPendingChild();
        $('qsum').innerHTML = (bits.length ? bits.join(' · ') + ': ' : '') + '<b>' + lo.length + '</b> orders with leftover pending, <b>' + pcs((dq ? lo : (left && left.orders) || []).reduce(function (a, o) { return a + (Number(o.pending_qty) || 0); }, 0)) + ' baaki</b>. ' + (hasPendingChild() ? 'Dealer / lines tick karke Execute pending dabayein: har dealer ka ek naya "Pending executed" order banega. Dealer filter upar ke dealer box se.' : 'Pending executed se yahi order picking queue mein wapas jaata hai — naya order nahi.');
        if (bulk) { $('qlst').innerHTML = (lo.length ? pendingBulkHtml(lo) : '<div class="card center muted">Koi leftover pending nahi.</div>') + erpOnlyHtml(((left && left.erp_only) || []).filter(function (o) { return qDealerOk(o, dq) && qHBOk(o); })); if (lo.length) bindPendingBulk($('qlst'), lo, function () { vQueue(v); }); return; }
        $('qlst').innerHTML = (lo.length ? lo.map(leftoverCard).join('') : '<div class="card center muted">Koi leftover pending nahi.</div>') + erpOnlyHtml(((left && left.erp_only) || []).filter(function (o) { return qDealerOk(o, dq) && qHBOk(o); }));
        Array.prototype.forEach.call(v.querySelectorAll('[data-pex]'), function (b) { b.onclick = function () { var id = Number(b.getAttribute('data-pex')); var o = lo.filter(function (x) { return Number(x.id) === id; })[0]; if (o) openPendingExec(o, function () { vQueue(v); }); }; });
        return;
      }
      var f = mid.filter(function (o) { return qStageOk(o, qs); });
      var tp = f.reduce(function (a, o) { return a + (Number(o.pcs) || 0); }, 0);
      var canMark = isMgr() && !!dq;
      var canBPu = hasBulkPunch() && qs === 'punching' && f.some(punchOk); /* v60: bulk punch (Code_v57); admin / manager use it instead of the generic forward on the Punching chip */
      var canFwd = !canBPu && canBulkFwd() && BULK_FWD_CHIPS.indexOf(qs) >= 0 && f.some(function (o) { return !!bulkNext(o); });
      var canBP = !canFwd && !canBPu && hasMyBulk() && (hasInterchange() ? isPC() && (qs === '' || qs === 'picking' || qs === 'checkpack') && f.some(mineBulkOk) : role() === 'picker' && (qs === '' || qs === 'picking') && f.some(function (o) { return o.stage === 'allocated' && !Number(o.hold); })); /* v57 picker bulk pick, v59: + bulk Check & Pack for any picker / checker / packer login */
      var canACP = canFwd && hasCheckPack() && (qs === 'picking' || qs === 'checkpack');
      var canMD = isMgr() && hasMgrDeliver() && ['', 'carry', 'hold', 'pending_bill', 'billing', 'checkpack', 'picking', 'allocate', 'punching'].indexOf(qs) >= 0 && f.some(canMgrDeliverUi); /* v58 manager Mark Delivered */
      if (fwdSel._qs !== qs) { fwdSel = {}; fwdSel._qs = qs; }
      var pendHead = '';
      if (dq && dealerPend) {
        var openP = dealerPend.open || [];
        if (openP.length) pendHead = '<div class="card" style="border-color:var(--danger, #c0392b)"><h3>Is dealer ke leftover pending (' + openP.length + ')</h3><p class="small muted">' + (hasPendingChild() ? 'Execute pending se is dealer ka naya order banega.' : 'Pending executed se yahi order picking par jaayega.') + ' Combined baaki <b>' + pcs(dealerPend.remaining) + '</b>.</p>' + openP.map(leftoverCard).join('') + '</div>';
      }
      $('qn').textContent = f.length + (r || dq || qs || qh || qb ? ' / ' + list.length : '');
      $('qsum').innerHTML = (bits.length ? bits.join(' · ') + ': ' : 'Sab: ') + '<b>' + f.length + '</b> orders, <b>' + pcs(tp) + '</b>' + pcSplitHtml(f, qs) +
        (canMark ? ' · <button type="button" class="sm primary" id="qmd">Mark duplicate</button> <span class="small muted">2+ orders select karke mark karein</span>' : '') +
        (canFwd || canBP || canBPu || canMD ? '<div class="row" style="margin-top:6px;flex-wrap:wrap;gap:6px;align-items:center"><label class="chk" style="margin:0"><input type="checkbox" id="qall"> Sab dikh rahe select karein (' + f.length + ')</label>' + (canFwd || canBP || canBPu ? '<button type="button" class="sm good" id="qfwd" disabled>➡ Forward</button>' : '') + (canACP ? '<button type="button" class="sm" id="qacp">👤 Checker & Packer assign</button>' : '') + (canMD ? '<button type="button" class="sm" id="qmdl">✅ Mark Delivered</button>' : '') + '</div>' : '');
      lazyList($('qlst'), f, function (o) { var c = card(o, canMark || canFwd || canBP || canBPu || canMD, (qs === 'packing' || (qs === 'checkpack' && o.stage === 'billed')) ? packingDeliverBtn(o) : ''); return fwdSel[o.id] ? c.replace('class="qsel" data-id="' + o.id + '"', 'class="qsel" data-id="' + o.id + '" checked') : c; }, { head: pendHead, empty: pendHead ? '' : '<div class="card center muted">' + ((r || dq || qs || qh || qb) ? 'Is filter mein koi order nahi.' : 'Abhi koi kaam nahi. Pack ho chuke orders Ready for despatch tab mein hain.') + '</div>',
        after: function (el) { if (qs === 'packing' || qs === 'checkpack') bindDirectDeliver(el, f, function () { vQueue(v); }); } });
      if (canFwd || canBP || canBPu) bindBulkFwd(f, function () { vQueue(v); }, canBP, canBPu);
      if (canMD) {
        if (!(canFwd || canBP || canBPu)) {
          var byIdM = {}; f.forEach(function (o) { byIdM[o.id] = o; });
          $('qlst').onchange = function (e) { var x = e.target; if (!x || !x.classList || !x.classList.contains('qsel')) return; var id = Number(x.dataset.id); if (!byIdM[id]) return; if (x.checked) fwdSel[id] = 1; else delete fwdSel[id]; };
          $('qall').onchange = function () { var on = this.checked; f.forEach(function (o) { if (on) fwdSel[o.id] = 1; else delete fwdSel[o.id]; }); Array.prototype.forEach.call($('qlst').querySelectorAll('.qsel'), function (x) { x.checked = on; }); };
        }
        $('qmdl').onclick = function () { var c = f.filter(function (o) { return fwdSel[o.id]; }); if (!c.length) return toast('Order select karein', 'err'); openMgrDeliver(c, function () { fwdSel = {}; fwdSel._qs = qs; vQueue(v); }); };
      }
      if (canACP && $('qacp')) $('qacp').onclick = function () { var c = f.filter(function (o) { return fwdSel[o.id]; }); if (!c.length) return toast('Order select karein', 'err'); openAssignCP(c, function () { fwdSel = {}; fwdSel._qs = qs; vQueue(v); }); };
      Array.prototype.forEach.call(v.querySelectorAll('[data-pex]'), function (b) { b.onclick = function () { var id = Number(b.getAttribute('data-pex')); var o = ((dealerPend && dealerPend.open) || []).filter(function (x) { return Number(x.id) === id; })[0]; if (o) openPendingExec(o, function () { vQueue(v); }); }; });
      if (canMark && $('qmd')) $('qmd').onclick = function () {
        var ids = Array.prototype.map.call(v.querySelectorAll('.qsel:checked'), function (x) { return Number(x.dataset.id); });
        if (ids.length < 2) return toast('Kam se kam 2 orders chunein', 'err');
        if (!confirm(ids.length + ' orders ko possible duplicate mark karein? Duplicates tab mein dikhenge.')) return;
        call('markDups', { ids: ids }).then(function () { toast('Duplicate mark ho gaya'); qs = 'dup'; LS.setItem('imw_qs', qs); vQueue(v); }).catch(fail);
      };
    }
    $('qf').onchange = function () {
      if (isHistTab(qs)) {
        bk = this.value; LS.setItem('imw_bqf', bk);
        if ((bk === 'date' || bk === 'range') && !bd1) { bd1 = today(); $('qd1').value = bd1; LS.setItem('imw_bqd1', bd1); }
        loadHist(draw);
      } else {
        k = this.value; LS.setItem('imw_qf', k);
        if ((k === 'date' || k === 'range') && !d1) { d1 = today(); $('qd1').value = d1; LS.setItem('imw_qd1', d1); }
        draw();
      }
    };
    $('qd1').onchange = function () {
      if (isHistTab(qs)) { bd1 = this.value; LS.setItem('imw_bqd1', bd1); loadHist(draw); }
      else { d1 = this.value; LS.setItem('imw_qd1', d1); draw(); }
    };
    $('qd2').onchange = function () {
      if (isHistTab(qs)) { bd2 = this.value; LS.setItem('imw_bqd2', bd2); loadHist(draw); }
      else { d2 = this.value; LS.setItem('imw_qd2', d2); draw(); }
    };
    if ($('qdl') && dq) $('qdl').value = dq;
    $('qdl').oninput = debounce(function () {
      dq = $('qdl') ? $('qdl').value.trim() : ''; S.qdq = dq;
      draw();
    }, 180);
    Array.prototype.forEach.call(document.querySelectorAll('#qhold [data-qh]'), function (b) {
      b.onclick = function () { qh = qHoldMode(b.getAttribute('data-qh')); LS.setItem('imw_qh', qh); fwdSel = {}; fwdSel._qs = qs; dlvSel = {}; draw(); };
    });
    $('qb').onchange = function () { qb = this.value; LS.setItem('imw_qb', qb); fwdSel = {}; fwdSel._qs = qs; dlvSel = {}; draw(); };
    draw(); bindSync(function () { vQueue(v); });
  });
}

function vAll(v) {
  loadViewData('all', [{ a: 'orders', d: { all: 1 } }], function (res) {
    if (!res[0] || !res[0].ok) throw new Error((res[0] && res[0].error) || 'orders');
    var list = res[0].data;
    var st = LS.getItem('imw_f') || '', sf = LS.getItem('imw_sf') || '', pv = LS.getItem('imw_pv') || '', pd = LS.getItem('imw_pd') || '';
    var vans = (S.m.van_plan && S.m.van_plan.vans) || ['DL1LAP-0938', 'DL1LZ-6422'];
    function draw() {
      var f = list.filter(function (o) {
        var ok = !st || (st === 'hold' ? Number(o.hold) : st === 'dup' ? (o.dups || []).length : st === 'pending_left' ? o.pending_status === 'open' && Number(o.pending_qty) > 0 : st === 'punch_pending' ? o.stage === 'new' && Number(o.needs_punch) : st === 'unmapped' ? (o.plan_flag === 'unmapped' || /^unmapped$/i.test(String(o.zone || '')) || !String(o.area || '').trim()) : st === 'kal' ? String(o.plan_delivery_date) === addDays(today(), 1) : st === 'aaj_plan' ? String(o.plan_delivery_date) === today() : o.stage === st);
        return ok && (!sf || srcOf(o) === sf) && (!pv || String(o.plan_van) === pv) && (!pd || String(o.plan_delivery_date) === pd);
      }), q = (val('q') || '').toUpperCase();
      if (q) f = f.filter(function (o) { return (o.track_no + ' ' + ono(o) + ' ' + o.dealer_name + ' ' + o.zone + ' ' + o.area + ' ' + o.route + ' ' + o.invoice_no + ' ' + (o.plan_van || '')).toUpperCase().indexOf(q) >= 0; });
      lazyList($('lst'), f, function (o) { return card(o); }, { empty: '<div class="card center muted">Kuch nahi</div>' });
    }
    v.innerHTML = '<div class="row"><h2>Sab orders</h2>' + syncBtn() + '<button class="sm" id="ex">CSV</button>' + (function (n) { return '<a class="btn sm' + (n ? ' danger' : '') + '" href="#/dup">⚠ Duplicates' + (n ? ' (' + n + ')' : '') + '</a>'; })(list.filter(function (o) { return (o.dups || []).length; }).length) + '</div><div class="row"><select id="st"><option value="">Sab stage</option>' + S.m.stages.map(function (s) { return '<option value="' + s + '"' + (st === s ? ' selected' : '') + '>' + h(stageLbl(s)) + '</option>'; }).join('') + '<option value="punch_pending"' + (st === 'punch_pending' ? ' selected' : '') + '>Trylo: punching baaki</option><option value="hold"' + (st === 'hold' ? ' selected' : '') + '>HOLD</option><option value="pending_left"' + (st === 'pending_left' ? ' selected' : '') + '>Pending leftover</option><option value="dup"' + (st === 'dup' ? ' selected' : '') + '>⚠ Possible duplicates</option><option value="aaj_plan"' + (st === 'aaj_plan' ? ' selected' : '') + '>Aaj plan delivery</option><option value="kal"' + (st === 'kal' ? ' selected' : '') + '>Kal plan delivery</option><option value="unmapped"' + (st === 'unmapped' ? ' selected' : '') + '>Unmapped area</option><option value="cancelled"' + (st === 'cancelled' ? ' selected' : '') + '>Cancel</option></select><select id="sf"><option value="">Sab source</option>' + ['Sales Tracker'].concat(S.m.sources || []).map(function (x) { return '<option' + (x === sf ? ' selected' : '') + '>' + h(x) + '</option>'; }).join('') + '</select></div><div class="row"><select id="pv"><option value="">Sab van</option>' + vans.map(function (x) { return '<option value="' + h(x) + '"' + (x === pv ? ' selected' : '') + '>' + h(x) + '</option>'; }).join('') + '</select><input type="date" id="pd" value="' + h(pd) + '" title="Plan delivery date"><input id="q" placeholder="Tracking / dealer / area / van"></div><div id="lst" style="margin-top:10px"></div>';
    $('st').onchange = function () { st = this.value; LS.setItem('imw_f', st); draw(); }; $('sf').onchange = function () { sf = this.value; LS.setItem('imw_sf', sf); draw(); };
    $('pv').onchange = function () { pv = this.value; LS.setItem('imw_pv', pv); draw(); }; $('pd').onchange = function () { pd = this.value; LS.setItem('imw_pd', pd); draw(); };
    $('q').oninput = debounce(draw, 180); draw(); bindSync(function () { vAll(v); });
    $('ex').onclick = function () { call('exportOrders').then(function (r) { csv(r, 'warehouse-orders'); }).catch(fail); };
  });
}

// ---------------- possible duplicates (same dealer, overlapping items/amount, close dates, not yet billed)
function dupLine(o) { return (o.lines || []).map(function (l) { return h(l.brand) + (l.item ? ' ' + h(l.item) : '') + ' ' + pcs(l.ordered_qty); }).join(' + ') + ' = <b>' + pcs(o.pcs) + '</b> pcs'; }
function dupPicked(o) { var st = (S.m && S.m.stages) || []; return !!(o && (o.picked_at || (st.indexOf(o.stage) >= 0 && st.indexOf('picked') >= 0 && st.indexOf(o.stage) >= st.indexOf('picked')))); }
function dupGroupList(list) {
  var parent = {}, by = {};
  function find(x) { x = String(x); if (!parent[x] || parent[x] === x) return parent[x] = x; return parent[x] = find(parent[x]); }
  function uni(a, b) { a = find(a); b = find(b); if (a !== b) parent[a] = b; }
  (list || []).forEach(function (p) { if (!p || !p.a || !p.b) return; by[p.a.id] = p.a; by[p.b.id] = p.b; uni(p.a.id, p.b.id); });
  var groups = {};
  Object.keys(by).forEach(function (k) {
    var r = find(k); if (!groups[r]) groups[r] = { orders: [], pairs: [], brands: {}, items: {}, days: 0 };
    groups[r].orders.push(by[k]);
  });
  (list || []).forEach(function (p) {
    if (!p || !p.a) return; var g = groups[find(p.a.id)]; if (!g) return;
    g.pairs.push(p); (p.brands || []).forEach(function (b) { g.brands[b] = 1; }); (p.items || []).forEach(function (b) { g.items[b] = 1; }); if (p.days > g.days) g.days = p.days;
    if (p.manual) g.manual = 1; if (p.billed) g.billed = 1; if (p.billed_id) g.billed_id = p.billed_id;
  });
  return Object.keys(groups).map(function (k) {
    var g = groups[k];
    g.orders.sort(function (a, b) { return String(a.order_date) < String(b.order_date) ? -1 : String(a.order_date) > String(b.order_date) ? 1 : Number(a.id) - Number(b.id); });
    return g;
  });
}
/** Build pairs from list-row .dups ids when dupList is not available (non-view roles). */
function dupPairsFromOrders(list) {
  var by = {}, seen = {}, pairs = [];
  (list || []).forEach(function (o) { if (o && o.id != null) by[o.id] = o; });
  (list || []).forEach(function (o) {
    (o.dups || []).forEach(function (id) {
      var a = Number(o.id), b = Number(id); if (!b || a === b) return;
      var k = a < b ? a + '-' + b : b + '-' + a; if (seen[k]) return; seen[k] = 1;
      var other = by[b]; if (!other) return;
      pairs.push({ a: o, b: other, brands: [], items: [], why: '', days: 0 });
    });
  });
  return pairs;
}
/** Groups that have at least one order present in list (after date / dealer filter). */
function dupGroupsInList(groups, list) {
  var ids = {};
  (list || []).forEach(function (o) { ids[o.id] = 1; });
  return (groups || []).filter(function (g) { return (g.orders || []).some(function (o) { return ids[o.id]; }); });
}
function isDupBilled(o) {
  if (!o) return false;
  if (o.invoice_no) return true;
  var st = (S.m && S.m.stages) || [];
  return st.indexOf(o.stage) >= 0 && st.indexOf('billed') >= 0 && st.indexOf(o.stage) >= st.indexOf('billed');
}
function onoBilled(o) { return ono(o) + (o.invoice_no ? ' (Inv ' + o.invoice_no + ')' : ''); }
function dupGroupCardsHtml(groups, withActions) {
  return (groups || []).map(function (g, i) {
    var name = (g.orders[0] && g.orders[0].dealer_name) || '', meta = Object.keys(g.brands).concat(Object.keys(g.items));
    if (g.days) meta = meta.concat([g.days + ' din ka fark']);
    if (g.manual) meta = meta.concat(['manual']);
    var billedOs = g.orders.filter(isDupBilled), openOs = g.orders.filter(function (o) { return !isDupBilled(o); });
    if (billedOs.length && openOs.length) meta = meta.concat(['ek billed + open']);
    var acts = '';
    if (withActions) {
      if (billedOs.length && openOs.length) {
        acts = openOs.map(function (o) {
          return billedOs.map(function (b) { return '<button class="sm primary" data-c="' + i + '" data-open="' + o.id + '" data-billed="' + b.id + '">Cancel as duplicate of ' + h(onoBilled(b)) + '</button>'; }).join(' ');
        }).join(' ');
        acts += '<button class="sm" data-n="' + i + '">Not duplicate</button>';
      } else {
        acts = '<button class="sm primary" data-m="' + i + '">Merge selected</button><button class="sm" data-n="' + i + '">Not duplicate</button>';
      }
    }
    return '<div class="card" data-g="' + i + '" style="border:2px solid #c0392b"><div><b>' + h(name) + '</b> <span class="small muted">' + h(meta.join(' • ')) + ' • ' + g.orders.length + ' orders</span></div>' +
      g.orders.map(function (o) { return '<label class="chk"><input type="checkbox" class="dsel" data-id="' + o.id + '" checked> <a href="#/o/' + o.id + '">' + trk(o) + h(ono(o)) + '</a><span class="small">' + h(srcOf(o)) + ' • ' + h(dmy(o.order_date)) + ' • ' + dupLine(o) + ' • ' + h(stageLbl(o.stage)) + (isDupBilled(o) && o.invoice_no ? ' • Inv ' + h(o.invoice_no) : '') + '</span></label>'; }).join('') +
      (acts ? '<div class="row" style="flex-wrap:wrap;gap:6px">' + acts + '</div>' : '') + '</div>';
  }).join('');
}
function bindDupGroupActions(root, groups, onDone) {
  if (!root) return;
  Array.prototype.forEach.call(root.querySelectorAll('[data-m]'), function (b) {
    b.onclick = function () {
      var g = groups[b.dataset.m], ids = Array.prototype.map.call(root.querySelectorAll('.card[data-g="' + b.dataset.m + '"] .dsel:checked'), function (x) { return Number(x.dataset.id); });
      var selected = g.orders.filter(function (o) { return ids.indexOf(Number(o.id)) >= 0; });
      if (selected.length < 2) return toast('Kam se kam 2 orders chunein', 'err');
      if (selected.some(isDupBilled)) return toast('Billed order merge nahi ho sakta. Cancel as duplicate use karein.', 'err');
      mergeDialog(selected, onDone);
    };
  });
  Array.prototype.forEach.call(root.querySelectorAll('[data-c]'), function (b) {
    b.onclick = function () {
      var openId = Number(b.getAttribute('data-open')), billedId = Number(b.getAttribute('data-billed'));
      var g = groups[b.dataset.c], open = g.orders.filter(function (o) { return Number(o.id) === openId; })[0], billed = g.orders.filter(function (o) { return Number(o.id) === billedId; })[0];
      if (!open || !billed) return;
      if (!confirm(ono(open) + ' ko ' + onoBilled(billed) + ' ka duplicate mark karke cancel (Merge ho gaya) karein? Pcs add nahi honge.')) return;
      call('cancelAsDup', { open_id: open.id, billed_id: billed.id }).then(function () { toast('Duplicate mark ho gaya, open order hide ho gaya'); if (onDone) onDone(); }).catch(fail);
    };
  });
  Array.prototype.forEach.call(root.querySelectorAll('[data-del]'), function (b) {
    b.onclick = function () {
      return toast('Duplicate order delete band ho gaya. Cancel as duplicate use karein.', 'err');
      if (!isAdmin()) return toast('Sirf admin delete kar sakta hai', 'err');
      var openId = Number(b.getAttribute('data-open')), billedId = Number(b.getAttribute('data-billed'));
      var g = groups[b.dataset.del], open = g.orders.filter(function (o) { return Number(o.id) === openId; })[0], billed = g.orders.filter(function (o) { return Number(o.id) === billedId; })[0];
      if (!open || !billed) return;
      if (isDupBilled(open) || open.invoice_no) return toast('Billed / invoice wala order delete nahi ho sakta', 'err');
      if (!confirm('Delete ' + ono(open) + '? Sirf yeh open duplicate delete hoga. Billed ' + onoBilled(billed) + ' nahi chhedega. Wapas queue mein nahi aayega.')) return;
      call('deleteDup', { open_id: open.id, billed_id: billed.id }).then(function () { toast(ono(open) + ' delete ho gaya'); if (onDone) onDone(); }).catch(fail);
    };
  });
  Array.prototype.forEach.call(root.querySelectorAll('[data-n]'), function (b) {
    b.onclick = function () {
      var g = groups[b.dataset.n]; if (!confirm('In sab ko duplicate nahi maane? Flag hamesha ke liye hat jayega.')) return;
      Promise.all((g.pairs || []).map(function (p) { return call('dismissDup', { a: p.a.id, b: p.b.id }); })).then(function () { toast('Flag hata diya'); if (onDone) onDone(); }).catch(fail);
    };
  });
}
function dupCard(o, others) {
  if (!others || !others.length || !isMgr()) return '';
  var meBilled = isDupBilled(o);
  return '<div class="card" style="border:2px solid #c0392b"><h3>⚠ Possible duplicate (' + others.length + ')</h3><p class="small muted">Same dealer, overlapping items / amount, paas ki date. Open + open: merge. Ek billed + ek open: open ko cancel as duplicate.</p>' +
    others.map(function (x) {
      var billedOther = isDupBilled(x), act = '';
      if (!meBilled && !billedOther) act = '<button class="sm primary dupm" data-id="' + x.id + '">Merge</button>';
      else if (meBilled && !billedOther) act = '<button class="sm primary dupc" data-open="' + x.id + '" data-billed="' + o.id + '">Cancel as duplicate of ' + h(onoBilled(o)) + '</button>';
      else if (!meBilled && billedOther) act = '<button class="sm primary dupc" data-open="' + o.id + '" data-billed="' + x.id + '">Cancel as duplicate of ' + h(onoBilled(x)) + '</button>';
      return '<div class="chk"><a href="#/o/' + x.id + '">' + trk(x) + h(ono(x)) + '</a><span class="small">' + h(srcOf(x)) + ' • ' + h(dmy(x.order_date)) + ' • ' + dupLine(x) + ' • ' + h(stageLbl(x.stage)) + (x.invoice_no ? ' • Inv ' + h(x.invoice_no) : '') + '</span>' + act + '<button class="sm dupn" data-id="' + x.id + '">Not duplicate</button></div>';
    }).join('') +
    (!meBilled && others.filter(function (x) { return !isDupBilled(x); }).length ? '<div class="row"><button class="sm primary" id="dma">Merge selected (2+)</button></div>' : '') + '</div>';
}
function dupSide(x) {
  return '<div class="card"><label><input type="radio" name="dk" value="' + x.id + '"> <b>Ye rakhein</b></label><div><b>' + trk(x) + h(ono(x)) + '</b></div><div class="small">' + h(srcOf(x)) + (x.salesman ? ' • salesman ' + h(x.salesman) : '') + (x.taken_by ? ' • liya ' + h(x.taken_by) : '') + '</div><div class="small">' + h(dmy(x.order_date)) + ' ' + tm(x.src_at || x.created_at) + '</div><div class="small">' + dupLine(x) + '</div><div class="small">' + h(stageLbl(x.stage)) + (Number(x.hold) ? ' • HOLD' : '') + (dupPicked(x) ? ' • pick ho chuka' : '') + '</div>' + (x.remarks ? '<div class="small muted">Remark: ' + h(x.remarks) + '</div>' : '') + '</div>';
}
function mergeDialog(a, b, done) {
  var orders, cb;
  if (Object.prototype.toString.call(a) === '[object Array]') { orders = a; cb = b; } else { orders = [a, b]; cb = done; }
  orders = (orders || []).filter(Boolean);
  if (orders.length < 2) return toast('Kam se kam 2 orders chunein', 'err');
  sheet('<h3>Duplicate merge</h3><p class="small muted">' + h(orders[0].dealer_name) + '. Jo order rakhna hai use chunein. Baaki "Merge ho gaya" ho jayenge (delete nahi hota, queue se hat jaate hain). Default: lines / pcs jod diye jaate hain.</p><div' + (orders.length === 2 ? ' class="grid2"' : '') + '>' + orders.map(dupSide).join('') + '</div>' +
    '<label><input type="radio" name="dmode" value="add" checked> Lines / pcs jod do (same brand+item add, nayi lines alag)</label><label><input type="radio" name="dmode" value="keep"> Sirf ek rakhein (pcs nahi jodne)</label>' +
    '<button class="primary big" id="dms" style="margin-top:10px">Merge karein</button>');
  var def = orders.filter(function (o) { return !/^W-/.test(String(o.src_id || '')) && !dupPicked(o); })[0] || orders.filter(function (o) { return !dupPicked(o); })[0] || orders[0];
  var r0 = document.querySelector('input[name=dk][value="' + def.id + '"]'); if (r0) r0.checked = true;
  $('dms').onclick = function () {
    var k = document.querySelector('input[name=dk]:checked'); if (!k) return toast('Kaunsa rakhna hai chunein', 'err');
    var keep = Number(k.value), keepO = orders.filter(function (o) { return Number(o.id) === keep; })[0];
    var drops = orders.filter(function (o) { return Number(o.id) !== keep; });
    var add = document.querySelector('input[name=dmode]:checked').value === 'add';
    if (add && dupPicked(keepO)) return toast('Pick ho chuke order mein pcs add nahi ho sakte. Pick se pehle wala rakhein, ya pcs add band karein.', 'err');
    if (!confirm(drops.map(ono).join(', ') + ' ko ' + ono(keepO) + ' mein merge (hide) karein?')) return;
    call('mergeOrders', { keep_id: keep, drop_ids: drops.map(function (o) { return o.id; }), add_pcs: add ? 1 : 0 }).then(function (x) { toast('Merge ho gaya ✔'); var sh = document.querySelector('.sheet'); if (sh) sh.remove(); if (cb) cb(x.kept); }).catch(fail);
  };
}
function bindDup(v, o, others) {
  Array.prototype.forEach.call(document.querySelectorAll('.dupm'), function (btn) { btn.onclick = function () { var x = (others || []).filter(function (y) { return Number(y.id) === Number(btn.dataset.id); })[0]; if (x) mergeDialog([o, x], function (kept) { go('/o/' + kept); }); }; });
  Array.prototype.forEach.call(document.querySelectorAll('.dupc'), function (btn) {
    btn.onclick = function () {
      var openId = Number(btn.getAttribute('data-open')), billedId = Number(btn.getAttribute('data-billed'));
      var open = Number(o.id) === openId ? o : (others || []).filter(function (y) { return Number(y.id) === openId; })[0];
      var billed = Number(o.id) === billedId ? o : (others || []).filter(function (y) { return Number(y.id) === billedId; })[0];
      if (!open || !billed) return;
      if (!confirm(ono(open) + ' ko ' + onoBilled(billed) + ' ka duplicate mark karke cancel karein? Pcs add nahi honge.')) return;
      call('cancelAsDup', { open_id: open.id, billed_id: billed.id }).then(function () { toast('Duplicate mark ho gaya'); go('/o/' + billed.id); }).catch(fail);
    };
  });
  Array.prototype.forEach.call(document.querySelectorAll('.dupdel'), function (btn) {
    btn.onclick = function () {
      return toast('Duplicate order delete band ho gaya. Cancel as duplicate use karein.', 'err');
      if (!isAdmin()) return toast('Sirf admin delete kar sakta hai', 'err');
      var openId = Number(btn.getAttribute('data-open')), billedId = Number(btn.getAttribute('data-billed'));
      var open = Number(o.id) === openId ? o : (others || []).filter(function (y) { return Number(y.id) === openId; })[0];
      var billed = Number(o.id) === billedId ? o : (others || []).filter(function (y) { return Number(y.id) === billedId; })[0];
      if (!open || !billed) return;
      if (isDupBilled(open) || open.invoice_no) return toast('Billed / invoice wala order delete nahi ho sakta', 'err');
      if (!confirm('Delete ' + ono(open) + '? Sirf yeh open duplicate delete hoga. Billed ' + onoBilled(billed) + ' nahi chhedega. Wapas queue mein nahi aayega.')) return;
      call('deleteDup', { open_id: open.id, billed_id: billed.id }).then(function () { toast(ono(open) + ' delete ho gaya'); go('/o/' + billed.id); }).catch(fail);
    };
  });
  Array.prototype.forEach.call(document.querySelectorAll('.dupn'), function (btn) { btn.onclick = function () { if (!confirm('Ye duplicate nahi hai? Flag hamesha ke liye hat jayega.')) return; call('dismissDup', { a: o.id, b: Number(btn.dataset.id) }).then(function () { toast('Flag hata diya'); vOrder(v, o.id); }).catch(fail); }; });
  var all = document.getElementById('dma'); if (all) all.onclick = function () { mergeDialog([o].concat((others || []).filter(function (x) { return !isDupBilled(x) && !isDupBilled(o); })), function (kept) { go('/o/' + kept); }); };
}
function vDups(v) {
  call('dupList').then(function (list) {
    var groups = dupGroupList(list), days = (S.m.dup_days != null ? S.m.dup_days : 2);
    var rule = 'Same dealer, overlapping brand / item / amount, order date ' + days + ' din ke andar. Open + open merge ho sakte hain. Ek billed + ek open: open ko Cancel as duplicate. Manual marks bhi yahin dikhte hain.';
    v.innerHTML = '<div class="row"><h2>⚠ Possible duplicates (' + groups.length + ')</h2></div><p class="small muted">' + h(rule) + '</p>' +
      (dupGroupCardsHtml(groups, isMgr()) || '<div class="card center muted">Koi possible duplicate nahi 👍</div>');
    bindDupGroupActions(v, groups, function () { vDups(v); });
  }).catch(fail);
}

// ---------------- v47 Bulk Delivered (Ready for despatch -> Delivered)
/** Same roles as the single Delivered step (backend PERM.bulkdeliv): admin, warehouse manager, dispatch. Hidden until the backend says bulk_deliver. */
function canBulkDeliv() { return can('bulkdeliv') && !!(S.m && S.m.features && S.m.features.bulk_deliver); }
/** Ready for despatch orders that can go to Delivered: packed (dispatch + deliver together) or dispatched; not HOLD. */
function bulkDelivOk(o) { return !!o && (o.stage === 'packed' || o.stage === 'dispatched') && !Number(o.hold); }
function bulkDelivLabel(n) { return '✔ Delivered mark karein' + (n ? ' (' + n + ')' : ''); }
/** Bar above the Ready for despatch list. p = id prefix ('q' Meri queue, 'sq' Store orders). */
function bulkDelivBar(p, n) {
  return '<div class="row" style="margin-top:6px;flex-wrap:wrap;gap:6px;align-items:center"><label class="chk" style="margin:0"><input type="checkbox" id="' + p + 'dall"> Sab dikh rahe select karein (' + n + ')</label><button type="button" class="sm good" id="' + p + 'dlv" disabled>' + bulkDelivLabel(0) + '</button></div>';
}
/** Card html with the tick kept across lazy-list paging. */
function bulkDelivCard(html, o, sel) { return sel[o.id] ? html.replace('class="qsel" data-id="' + o.id + '"', 'class="qsel" data-id="' + o.id + '" checked') : html; }
/** Wire checkboxes, select all visible and the button. list = shown orders, sel = {id:1} kept by the caller. */
function bindBulkDeliv(p, listEl, list, sel, after) {
  var byId = {}; list.forEach(function (o) { byId[o.id] = o; });
  function chosen() { return list.filter(function (o) { return sel[o.id]; }); }
  function paint() {
    var c = chosen(), b = $(p + 'dlv'); if (!b) return;
    b.disabled = !c.length; b.textContent = bulkDelivLabel(c.length);
    if ($(p + 'dall')) $(p + 'dall').checked = c.length > 0 && c.length === list.length;
  }
  listEl.onchange = function (e) { var x = e.target; if (!x || !x.classList || !x.classList.contains('qsel')) return; var id = Number(x.dataset.id); if (!byId[id]) return; if (x.checked) sel[id] = 1; else delete sel[id]; paint(); };
  $(p + 'dall').onchange = function () { var on = this.checked; list.forEach(function (o) { if (on) sel[o.id] = 1; else delete sel[o.id]; }); Array.prototype.forEach.call(listEl.querySelectorAll('.qsel'), function (x) { x.checked = on && !!byId[Number(x.dataset.id)]; }); paint(); };
  $(p + 'dlv').onclick = function () { var c = chosen(); if (!c.length) return toast('Order select karein', 'err'); openBulkDeliver(c, function () { Object.keys(sel).forEach(function (k) { delete sel[k]; }); after(); }); };
  paint();
}
/** v62: delivery mode (+ vehicle when Vehicle, optional ref) beside EACH selected order, with a "sab ke liye" shortcut. Preselected with the order's own mode. */
function bdModeOpts(cur, blank) { return '<option value="">' + blank + '</option>' + (S.m.delivery_modes || []).map(function (x) { return '<option' + (cur === x ? ' selected' : '') + '>' + h(x) + '</option>'; }).join(''); }
function bdVehOpts(cur) { return '<option value="">Vehicle chunein</option>' + (S.m.vehicles || []).map(function (x) { return '<option' + (cur === x.number ? ' selected' : '') + '>' + h(x.number) + '</option>'; }).join(''); }
function bdModeHtml(list, tag) {
  return '<div class="card" id="bd_modes" style="margin:6px 0"><b>Delivery mode (har order ka)</b>' +
    '<div class="row" style="gap:6px;align-items:center;margin-top:6px;flex-wrap:wrap"><span class="small" style="flex:1;min-width:110px">Sab ke liye</span><select id="bd_allm" style="flex:1;min-width:120px">' + bdModeOpts('', '- mode -') + '</select><select id="bd_allv" class="hidden" style="flex:1;min-width:120px">' + bdVehOpts('') + '</select><button type="button" class="sm" id="bd_fill">Sab mein lagao</button></div>' +
    list.map(function (o) {
      return '<div class="bd-r" data-id="' + o.id + '" style="border-top:1px solid var(--line);margin-top:6px;padding-top:6px"><div>' + tag(o) + ' <span class="small muted">' + h(stageLbl(o.stage)) + '</span></div>' +
        '<div class="row" style="gap:6px;align-items:center;margin-top:4px;flex-wrap:wrap"><select class="bdm" data-id="' + o.id + '" style="flex:1;min-width:130px">' + bdModeOpts(o.delivery_mode || '', '- mode chunein -') + '</select>' +
        '<select class="bdv' + (o.delivery_mode === 'Vehicle' ? '' : ' hidden') + '" data-id="' + o.id + '" style="flex:1;min-width:120px">' + bdVehOpts(o.vehicle || '') + '</select>' +
        '<input class="bdr" data-id="' + o.id + '" maxlength="80" placeholder="Ref / AWB (optional)" value="' + h(o.delivery_ref || '') + '" style="flex:1;min-width:120px"></div></div>';
    }).join('') + '<p class="small muted">Har order par alag mode chun sakte hain. Pehle se allocate hua mode already bhara hai.</p></div>';
}
function openBulkDeliver(orders, after) {
  var pm = hasPerOrderMode(), disp = [], pack = [], held = [], none = [];
  orders.forEach(function (o) { if (Number(o.hold)) return held.push(o); if (o.stage === 'dispatched') return disp.push(o); if (o.stage === 'packed') return pack.push(o); none.push(o); });
  var go = disp.length + pack.length;
  var tag = function (o) { return h(o.track_no || o.order_no || '#' + o.id) + ' <span class="small muted">' + h(o.dealer_name) + '</span>'; };
  var html = '<h3>Delivered mark karein (' + orders.length + ' orders)</h3><div class="small">' +
    (disp.length ? '<div>• <b>' + disp.length + '</b> Dispatch ho chuke → <b>Delivered</b></div>' : '') +
    (pack.length ? '<div>• <b>' + pack.length + '</b> Pack / dispatch baaki → <b>Dispatch + Delivered</b> ek saath (' + (pm ? 'neeche har order ka delivery mode chunein' : 'delivery allocation wala mode / vehicle hi rahega') + ')</div>' : '') + '</div>' +
    (held.length ? '<p class="small short">⛔ ' + held.length + ' order HOLD par hain, Delivered NAHI honge: ' + held.slice(0, 8).map(tag).join(', ') + (held.length > 8 ? ' ...' : '') + '</p>' : '') +
    (none.length ? '<p class="small muted">' + none.length + ' order Ready for despatch mein nahi (skip).</p>' : '') +
    (pm ? bdModeHtml(disp.concat(pack), tag) : '') +
    '<div class="card" style="margin:6px 0">' + whoSel('bd_done', 'dispatch', '', 'Kisne deliver kiya (sab ke liye)') + '<p class="small muted">Khali (-) = har order par jo pehle se likha hai (koi nahi to aapka naam).</p></div>' +
    '<button class="good big" id="bd_go" style="margin-top:10px"' + (go ? '' : ' disabled') + '>✔ ' + go + ' orders Delivered karein</button>';
  var d = sheet(html);
  if (pm) { /* v62 */
    var bdSync = function (m) { var v = d.querySelector('.bdv[data-id="' + m.dataset.id + '"]'); if (v) v.classList.toggle('hidden', m.value !== 'Vehicle'); };
    Array.prototype.forEach.call(d.querySelectorAll('.bdm'), function (m) { m.onchange = function () { bdSync(m); }; });
    $('bd_allm').onchange = function () { $('bd_allv').classList.toggle('hidden', this.value !== 'Vehicle'); };
    $('bd_fill').onclick = function () { var mv = $('bd_allm').value; if (!mv) return toast('Pehle "Sab ke liye" mode chunein', 'err'); Array.prototype.forEach.call(d.querySelectorAll('.bdm'), function (m) { m.value = mv; bdSync(m); if (mv === 'Vehicle' && $('bd_allv').value) { var v = d.querySelector('.bdv[data-id="' + m.dataset.id + '"]'); if (v) v.value = $('bd_allv').value; } }); };
  }
  $('bd_go').onclick = function () {
    var b = this, ids = [], stages = {};
    disp.concat(pack, held).forEach(function (o) { ids.push(o.id); stages[o.id] = o.stage; }); /* server skips + reports HOLD */
    var p = { ids: ids, stages: stages }, dn = whoVal('bd_done'); if (dn) p.done_by = dn;
    if (pm) { /* v62: per-order mode, validated here too so nobody is left without one */
      var per = {}, bad = ''; disp.concat(pack).forEach(function (o) { var m = d.querySelector('.bdm[data-id="' + o.id + '"]'), v = d.querySelector('.bdv[data-id="' + o.id + '"]'), rf = d.querySelector('.bdr[data-id="' + o.id + '"]'), mv = m ? m.value : ''; if (!mv) { if (!bad) bad = (o.track_no || o.order_no || '#' + o.id) + ': delivery mode chunein'; return; } var x = { delivery_mode: mv }; if (mv === 'Vehicle') { if (!v || !v.value) { if (!bad) bad = (o.track_no || o.order_no || '#' + o.id) + ': vehicle chunein'; return; } x.vehicle = v.value; } if (rf && rf.value.trim()) x.delivery_ref = rf.value.trim(); per[o.id] = x; });
      if (bad) return toast(bad, 'err'); p.per = per;
    }
    if (!confirm(go + ' orders Delivered mark karein?' + (pack.length ? '\n' + pack.length + ' pack wale pehle Dispatch, phir Delivered honge.' : '') + (held.length ? '\n' + held.length + ' HOLD wale skip honge.' : '') + '\nYeh wapas nahi hota.')) return;
    b.disabled = true;
    call('bulkDeliver', p).then(function (r) {
      d.remove();
      var rs = Object.keys(r.reasons || {}).map(function (k) { return k + ' ' + r.reasons[k]; }).join(', ');
      toast('Delivered ho gaye: ' + r.delivered + (r.skipped_count ? ' • skip ' + r.skipped_count + ' (' + rs + ')' : ''), r.delivered ? 'ok' : 'err');
      var ms = Object.keys(r.modes || {}).map(function (k) { return h(k) + ' ' + r.modes[k]; }).join(', ');
      sheet('<h3>Delivered: ' + r.delivered + ' • Skip: ' + (r.skipped_count || 0) + '</h3>' + (ms ? '<p class="small">Mode: ' + ms + '</p>' : '') +
        (r.via_dispatch ? '<p class="small">' + r.via_dispatch + ' pack wale orders ka Dispatch bhi isi ke saath ho gaya.</p>' : '') +
        (r.delivered ? '<p class="small muted">Yeh orders ab Delivered tab mein hain.</p>' : '') +
        (r.skipped || []).map(function (s) { return '<div class="chk"><a data-close href="#/o/' + s.id + '">' + h(s.track_no || '#' + s.id) + '</a> <span class="small">' + h(s.dealer_name || '') + '</span> <span class="small short">' + h(s.reason) + '</span></div>'; }).join(''));
      if (after) after();
    }).catch(function (e) { b.disabled = false; fail(e); });
  };
}

// ---------------- v45 Bulk forward (manager / admin)
var BULK_FWD_CHIPS = ['', 'punching', 'allocate', 'picking', 'checkpack', 'checking', 'billing', 'packing'];
/** Where each step sends the order, named like the Meri queue chips. */
var FWD_TO = { punch: 'Allocate', allocate: 'Picking', pick: 'Check & Pack', check: 'Billing', bill: 'Check & Pack (packing)', pack: 'Ready for despatch' };
var FWD_TO2 = { punch: 'Allocate', allocate: 'Picking', pick: 'Check & Pack', check: 'Billing', bill: 'Ready for despatch', pack: 'Ready for despatch' };
function fwdTo(a) { return (hasCP2() ? FWD_TO2 : FWD_TO)[a]; }
function fwdFrom(a) { return hasCP2() && a === 'check' ? 'Check & Pack' : hasCP2() && a === 'pack' ? 'Pack (purana billed order)' : FWD_FROM[a]; }
var FWD_FROM = { punch: 'Punching', allocate: 'Allocate', pick: 'Picking', check: 'Check & Pack (check)', bill: 'Billing', pack: 'Check & Pack (pack)' };
function canBulkFwd() { return can('bulkfwd') && !!(S.m && S.m.features && S.m.features.bulk_forward); }
/** Same mapping as the backend bulkNextAction: stops at packing (dispatch needs delivery allocation). */
function bulkNext(o) { if (!o) return ''; if (o.stage === 'new') return Number(o.needs_punch) ? 'punch' : 'allocate'; return { punched: 'allocate', allocated: 'pick', picked: 'check', checked: 'bill', billed: 'pack' }[o.stage] || ''; }
function bulkFwdLabel(list) {
  var acts = {}; (list || []).forEach(function (o) { var a = bulkNext(o); if (a) acts[a] = 1; });
  var k = Object.keys(acts); return k.length === 1 ? 'Forward to ' + fwdTo(k[0]) : 'Agle stage par bhejo';
}
function commonVal(list, key) { var v = null; for (var i = 0; i < list.length; i++) { var x = list[i][key] || ''; if (v === null) v = x; else if (v !== x) return ''; } return v || ''; }
function openBulkForward(orders, after, mine) { /* mine (v59): own-queue bulk (bulkMine) = pick + check + pack only, for any picker / checker / packer login */
  var groups = {}, held = [], none = [];
  orders.forEach(function (o) { if (Number(o.hold)) return held.push(o); var a = bulkNext(o); if (!a || (mine && ['pick', 'check', 'pack'].indexOf(a) < 0)) return none.push(o); (groups[a] = groups[a] || []).push(o); });
  var acts = ['punch', 'allocate', 'pick', 'check', 'bill', 'pack'].filter(function (a) { return groups[a]; }), go = acts.reduce(function (n, a) { return n + groups[a].length; }, 0);
  var tag = function (o) { return h(o.track_no || o.order_no || '#' + o.id) + ' <span class="small muted">' + h(o.dealer_name) + '</span>'; };
  var html = '<h3>Bulk forward (' + orders.length + ' orders)</h3><div class="small">' + acts.map(function (a) { return '<div>• <b>' + groups[a].length + '</b> ' + fwdFrom(a) + ' → <b>' + fwdTo(a) + '</b></div>'; }).join('') + '</div>' +
    (held.length ? '<p class="small short">⛔ ' + held.length + ' order HOLD par hain, forward NAHI honge: ' + held.slice(0, 8).map(tag).join(', ') + (held.length > 8 ? ' ...' : '') + '</p>' : '') +
    (none.length ? '<p class="small muted">' + none.length + ' order is stage se bulk forward nahi hote (skip).</p>' : '');
  if (groups.allocate) html += '<div class="card" style="margin:6px 0"><b>Allocate (' + groups.allocate.length + ')</b><p class="small muted">Khali (-) chhodein to jo pehle se assign hai wahi rahega.</p><div class="grid2"><div>' + whoSel('bf_picker', 'picker', commonVal(groups.allocate, 'picker_name'), 'Pick kaun karega (sab ke liye)') + '</div><div>' + (hasCheckPack() ? cpSel('bf_checker', '') : whoSel('bf_checker', 'checker', '', 'Check kaun karega')) + '</div><div>' + whoSel('bf_biller', 'biller', '', 'Bill kaun karega') + '</div>' + (hasCheckPack() ? '' : '<div>' + whoSel('bf_packer', 'packer', '', 'Pack kaun karega') + '</div>') + '</div></div>';
  var doneActs = acts.filter(function (a) { return a !== 'allocate'; });
  if (doneActs.length) html += '<div class="card" style="margin:6px 0">' + whoSel('bf_done', STEP_ROLE[doneActs[0]][0], mine ? S.user.name : '', 'Kisne kiya (sab ke liye)') + '<p class="small muted">Khali (-) = har order par jo assign hai (koi nahi to aapka naam).</p></div>';
  if (groups.pick) html += '<p class="small short">Picking: poori order qty picked maani jayegi. Kisi order mein maal short hai to use hata kar order page se pick karein.</p>';

  if (groups.bill) html += '<div class="card" style="margin:6px 0"><b>Billing (' + groups.bill.length + ')</b><p class="small muted">Invoice no / details <b>optional</b> hain. Khali chhodein to order "Invoice baaki" ke saath Ready for despatch par jayega; invoice baad mein day end par Billing import (Excel / CSV) se jud jayega. ERP se aaya invoice pehle se ho to wahi rahega.' + (hasMultiInv() ? ' Ek order ke kai invoice hon to us order mein "+ Invoice add".' : '') + '</p>' + groups.bill.map(function (o) { var ni = ''; return hasMultiInv() ? '<div style="border-top:1px solid var(--line);margin-top:6px;padding-top:4px"><div>' + tag(o) + (o.picked_qty !== '' && o.picked_qty != null ? ' <span class="small muted">picked ' + pcs(o.picked_qty) + '</span>' : '') + '</div>' + ni + invEditorHtml('bfi_' + o.id, [], o.picked_qty, o.invoice_no ? 'Inv ' + o.invoice_no + ' (khali = yahi)' : 'Invoice no (optional)') + '</div>'
    : '<div style="border-top:1px solid var(--line);margin-top:6px;padding-top:4px">' + ni + '<div class="row" style="gap:6px;align-items:center;margin-top:4px"><span style="flex:1;min-width:120px">' + tag(o) + '</span><input class="bf_inv" data-id="' + o.id + '" placeholder="' + (o.invoice_no ? 'Inv ' + h(o.invoice_no) + ' (khali = yahi)' : 'Invoice no (optional)') + '" style="flex:1;min-width:110px"><input class="bf_bq" data-id="' + o.id + '" type="number" min="0" placeholder="Billed pcs" style="width:90px"></div></div>'; }).join('') + '</div>';
  if (groups.check && hasCP2()) html += '<div class="card" style="margin:6px 0"><b>Check & Pack (' + groups.check.length + ')</b><div class="row" style="gap:6px;align-items:center;margin-top:4px"><span style="flex:1;min-width:120px">Sab mein same</span><input id="bf_kball" type="number" min="0" placeholder="Baby box" style="width:90px"><input id="bf_kcall" type="number" min="0" placeholder="Carton" style="width:90px"><button type="button" class="sm" id="bf_kfill">Bharo</button></div>' + groups.check.map(function (o) { var t = parseBoxTypes(o); return '<div class="row" style="gap:6px;align-items:center;margin-top:4px"><span style="flex:1;min-width:120px">' + tag(o) + (Number(o.needs_punch) || /TRYLO/.test(orderBrandKeys(o).join()) ? ' <span class="small muted">Trylo</span>' : '') + '</span><input class="bf_kb" data-id="' + o.id + '" type="number" min="0" placeholder="Baby box" value="' + (t.baby_box || '') + '" style="width:90px"><input class="bf_kc" data-id="' + o.id + '" type="number" min="0" placeholder="Carton" value="' + (t.carton || '') + '" style="width:90px"></div>'; }).join('') + '<p class="small muted">Packing ke box check ke saath. Khali = box abhi nahi (Trylo mein baad mein bhi chalega).</p></div>';
  if (groups.pack) html += '<div class="card" style="margin:6px 0"><b>Packing (' + groups.pack.length + ')</b><div class="row" style="gap:6px;align-items:center;margin-top:4px"><span style="flex:1;min-width:120px">Sab mein same</span><input id="bf_ball" type="number" min="0" placeholder="Baby box" style="width:90px"><input id="bf_call" type="number" min="0" placeholder="Carton" style="width:90px"><button type="button" class="sm" id="bf_fill">Bharo</button></div>' + groups.pack.map(function (o) { var t = parseBoxTypes(o); return '<div class="row" style="gap:6px;align-items:center;margin-top:4px"><span style="flex:1;min-width:120px">' + tag(o) + '</span><input class="bf_bb" data-id="' + o.id + '" type="number" min="0" placeholder="Baby box" value="' + (t.baby_box || '') + '" style="width:90px"><input class="bf_cb" data-id="' + o.id + '" type="number" min="0" placeholder="Carton" value="' + (t.carton || '') + '" style="width:90px"></div>'; }).join('') + '<p class="small muted">Box khali = woh order skip.</p></div>';
  html += '<button class="good big" id="bf_go" style="margin-top:10px"' + (go ? '' : ' disabled') + '>✔ ' + go + ' orders forward karein</button>';
  var d = sheet(html);
  Array.prototype.forEach.call(d.querySelectorAll('.invbox'), bindInvEditor); /* v50 */
  var bfNoInvRow = function (x, on) { var oid = x.dataset.id, bx = $('bfi_' + oid); if (bx) setNoInvUi(on, ['bfi_' + oid]); Array.prototype.forEach.call(d.querySelectorAll('.bf_inv[data-id="' + oid + '"],.bf_bq[data-id="' + oid + '"]'), function (i) { i.disabled = on; }); }; /* v62 */
  Array.prototype.forEach.call(d.querySelectorAll('.bf_noinv'), function (x) { x.onchange = function () { bfNoInvRow(x, x.checked); if (!x.checked && $('bf_noinv_all')) $('bf_noinv_all').checked = false; }; });
  if ($('bf_noinv_all')) $('bf_noinv_all').onchange = function () { var on = this.checked; Array.prototype.forEach.call(d.querySelectorAll('.bf_noinv'), function (x) { x.checked = on; bfNoInvRow(x, on); }); };
  if ($('bf_kfill')) $('bf_kfill').onclick = function () { var b = val('bf_kball'), c = val('bf_kcall'); Array.prototype.forEach.call(d.querySelectorAll('.bf_kb'), function (x) { x.value = b; }); Array.prototype.forEach.call(d.querySelectorAll('.bf_kc'), function (x) { x.value = c; }); };
  if ($('bf_fill')) $('bf_fill').onclick = function () { var b = val('bf_ball'), c = val('bf_call'); Array.prototype.forEach.call(d.querySelectorAll('.bf_bb'), function (x) { x.value = b; }); Array.prototype.forEach.call(d.querySelectorAll('.bf_cb'), function (x) { x.value = c; }); };
  $('bf_go').onclick = function () {
    var b = this, ids = [], stages = {}, per = {};
    acts.forEach(function (a) { groups[a].forEach(function (o) { ids.push(o.id); stages[o.id] = o.stage; }); });
    held.forEach(function (o) { ids.push(o.id); stages[o.id] = o.stage; }); /* server skips + reports them */
    var p = { ids: ids, stages: stages, per: per };

    if (groups.allocate) {
      var pn = whoVal('bf_picker'); if (pn) { p.picker_name = pn; var pu = S.m.users.filter(function (u) { return u.name === pn; })[0]; if (pu) p.picker_id = pu.id; }
      ['checker', 'biller', 'packer'].forEach(function (k) { var x = $('bf_' + k) ? whoVal('bf_' + k) : ''; if (x) p[k + '_name'] = x; });
      if (hasCheckPack() && p.checker_name) cpPayload(p.checker_name, p);
    }
    if (doneActs.length) { var dn = whoVal('bf_done'); if (dn) p.done_by = dn; }
    Array.prototype.forEach.call(d.querySelectorAll('.bf_inv'), function (x) { if (x.value.trim()) (per[x.dataset.id] = per[x.dataset.id] || {}).invoice_no = x.value.trim(); });
    Array.prototype.forEach.call(d.querySelectorAll('.bf_bq'), function (x) { if (x.value !== '') (per[x.dataset.id] = per[x.dataset.id] || {}).billed_qty = x.value; });
    var invErr = ''; Array.prototype.forEach.call(d.querySelectorAll('.invbox'), function (bx) { var rs = invRead(bx), oid = bx.id.replace(/^bfi_/, ''); if (!rs.length) return; var e = invCheck(rs); if (e && !invErr) invErr = e + ' (order #' + oid + ')'; (per[oid] = per[oid] || {}).invoices = rs; });
    if (invErr) return toast(invErr, 'err'); /* v50 */
    var noInvN = 0; (groups.bill || []).forEach(function (o) { /* v64: invoice optional. A Billing row with nothing typed (and no ERP invoice already on the order) goes ahead without invoice: per[id].no_invoice = 1 (Code_v59+ understands it) */
      var x = per[o.id] || {}, typed = !!String(x.invoice_no || '').trim() || (Array.isArray(x.invoices) && x.invoices.length > 0) || (x.billed_value !== undefined && x.billed_value !== '');
      if (!typed && !o.invoice_no) { per[o.id] = { no_invoice: 1 }; noInvN++; }
    });
    Array.prototype.forEach.call(d.querySelectorAll('.bf_kb'), function (x) { if (x.value !== '' && Number(x.value) > 0) (per[x.dataset.id] = per[x.dataset.id] || {}).baby_boxes = x.value; });
    Array.prototype.forEach.call(d.querySelectorAll('.bf_kc'), function (x) { if (x.value !== '' && Number(x.value) > 0) (per[x.dataset.id] = per[x.dataset.id] || {}).carton_boxes = x.value; });
    Array.prototype.forEach.call(d.querySelectorAll('.bf_bb'), function (x) { if (x.value !== '') (per[x.dataset.id] = per[x.dataset.id] || {}).baby_boxes = x.value; });
    Array.prototype.forEach.call(d.querySelectorAll('.bf_cb'), function (x) { if (x.value !== '') (per[x.dataset.id] = per[x.dataset.id] || {}).carton_boxes = x.value; });
    var noBox = hasCP2() && groups.check ? groups.check.filter(function (o) { var x = per[o.id] || {}; return !(Number(x.baby_boxes) > 0 || Number(x.carton_boxes) > 0) && !(Number(o.needs_punch) || orderBrandKeys(o).indexOf('TRYLO') >= 0); }).length : 0;
    if (noBox && !confirm(noBox + ' non-Trylo order mein box nahi daale (check ke saath pack hota hai). Phir bhi aage bhejein?')) return;
    if (!confirm(go + ' orders aage bhejein?\n' + acts.map(function (a) { return groups[a].length + ' → ' + fwdTo(a); }).join('\n') + (noInvN ? '\n' + noInvN + ' order bina invoice details ke Ready for despatch par jayenge (invoice baad mein).' : '') + (held.length ? '\n' + held.length + ' HOLD wale skip honge.' : ''))) return;
    b.disabled = true;
    call(mine ? 'bulkMine' : 'bulkForward', p).then(function (r) {
      d.remove();
      var rs = Object.keys(r.reasons || {}).map(function (k) { return k + ' ' + r.reasons[k]; }).join(', ');
      toast('Forward ho gaye: ' + r.forwarded + (r.skipped_count ? ' • skip ' + r.skipped_count + ' (' + rs + ')' : ''), r.forwarded ? 'ok' : 'err');
      if (r.skipped_count) sheet('<h3>Forward: ' + r.forwarded + ' • Skip: ' + r.skipped_count + '</h3>' + r.skipped.map(function (s) { return '<div class="chk"><a data-close href="#/o/' + s.id + '">' + h(s.track_no || '#' + s.id) + '</a> <span class="small">' + h(s.dealer_name || '') + '</span> <span class="small short">' + h(s.reason) + '</span></div>'; }).join(''));
      if (after) after();
    }).catch(function (e) { b.disabled = false; if (mine && isUnknownAction(e)) return toast('Bulk ke liye naya backend (Code_v56) deploy karein.', 'err'); fail(e); });
  };
}

// ---------------- v60: Bulk punch (Punching queue). Pairs with backend Code_v57 (features.bulk_punch, action bulkPunch).
function hasBulkPunch() { return feat('bulk_punch'); }
/** Tickable for bulk punch: Trylo order still in Punching and not on hold. */
function punchOk(o) { return !!o && o.stage === 'new' && !!Number(o.needs_punch) && !Number(o.hold); }
function openBulkPunch(orders, after) {
  var okL = orders.filter(punchOk), held = orders.filter(function (o) { return o.stage === 'new' && !!Number(o.hold); }), rest = orders.filter(function (o) { return okL.indexOf(o) < 0 && held.indexOf(o) < 0; });
  var brands = function (o) { return (o.lines || []).map(function (l) { return h(l.brand); }).join(' + '); };
  var puOn = hasPunchQty() && okL.some(function (o) { return (o.lines || []).some(function (l) { return l.id != null && l.id !== ''; }); }); /* v61: Pickup qty per line (needs Code_v58) */
  var d = sheet('<h3>Bulk punch (' + okL.length + ' orders)</h3><p class="small muted">Jo orders punch ho chuke hain unhe ek saath Punching se <b>Allocate</b> par bhejein (manager picker allocate karega). ' + (puOn ? '<b>Pickup qty</b> har line ki neeche bharein (default = order qty); Picker ko yahi qty dikhegi. ' : '') + 'Order ka punch record single punch jaisa hi banta hai.</p>' +
    (held.length ? '<p class="small short">⛔ ' + held.length + ' order HOLD par hain, punch NAHI honge.</p>' : '') +
    (rest.length ? '<p class="small muted">' + rest.length + ' order ab Punching mein nahi hain (skip).</p>' : '') +
    '<div class="small bpu-list" id="bpu_list">' + okL.map(function (o) { return '<div class="bpu-o" data-oid="' + o.id + '">• ' + h(o.track_no || o.order_no || '#' + o.id) + ' <b>' + h(o.dealer_name) + '</b> <span class="muted">' + brands(o) + ' ' + pcs(o.pcs) + '</span>' + (puOn ? (o.lines || []).map(function (l) { return l.id != null && l.id !== '' ? '<div class="bpu-l">' + h(l.brand) + ' ord ' + h(l.ordered_qty) + ' → <b>Pickup</b> <input class="bpu-q" type="number" min="0"' + (l.ordered_qty !== '' ? ' max="' + h(l.ordered_qty) + '"' : '') + ' data-o="' + o.id + '" data-l="' + l.id + '" data-ord="' + h(l.ordered_qty) + '" value="' + h(l.ordered_qty) + '" style="width:72px;padding:4px"></div>' : ''; }).join('') : '') + '</div>'; }).join('') + '</div>' +
    whoSel('bpu_done', 'biller', S.user.name, 'Kisne punch kiya (sab ke liye)') +
    '<label>Common remark / ref (optional)</label><input id="bpu_note" maxlength="200" placeholder="jaise ERP punch ref">' +
    '<button class="good big" id="bpu_go" style="margin-top:10px"' + (okL.length ? '' : ' disabled') + '>✔ ' + okL.length + ' punch karke Allocate par bhejein</button>');
  $('bpu_go').onclick = function () {
    var b = this, p = { ids: okL.concat(held).map(function (o) { return o.id; }), stages: {} }, dn = whoVal('bpu_done'), nt = val('bpu_note').trim();
    okL.concat(held).forEach(function (o) { p.stages[o.id] = o.stage; });
    if (puOn) { var per = {}, pe = ''; Array.prototype.forEach.call(document.querySelectorAll('.bpu-q'), function (i) { var raw = String(i.value).trim(), ord = i.dataset.ord === '' ? NaN : Number(i.dataset.ord); if (raw === '') return; var qv = Number(raw); if (!isFinite(qv) || qv < 0) pe = 'Pickup qty galat hai'; else if (isFinite(ord) && qv > ord) pe = 'Pickup qty order qty (' + ord + ') se zyada nahi ho sakti'; if (isFinite(ord) && qv === ord) return; (per[i.dataset.o] = per[i.dataset.o] || { pickup: {} }).pickup[i.dataset.l] = qv; }); if (pe) return toast(pe, 'err'); if (Object.keys(per).length) p.per = per; }
    if (dn) p.done_by = dn; if (nt) p.note = nt;
    if (!confirm(okL.length + ' orders punch karke Allocate par bhejein?' + (held.length ? '\n' + held.length + ' HOLD wale skip honge.' : ''))) return;
    b.disabled = true;
    call('bulkPunch', p).then(function (r) {
      d.remove();
      var rs = Object.keys(r.reasons || {}).map(function (k) { return k + ' ' + r.reasons[k]; }).join(', ');
      toast('Punch ho gaye: ' + r.forwarded + (r.skipped_count ? ' • skip ' + r.skipped_count + ' (' + rs + ')' : ''), r.forwarded ? 'ok' : 'err');
      if (r.skipped_count) sheet('<h3>Punch: ' + r.forwarded + ' • Skip: ' + r.skipped_count + '</h3>' + r.skipped.map(function (s) { return '<div class="chk"><a data-close href="#/o/' + s.id + '">' + h(s.track_no || '#' + s.id) + '</a> <span class="small">' + h(s.dealer_name || '') + '</span> <span class="small short">' + h(s.reason) + '</span></div>'; }).join(''));
      if (after) after();
    }).catch(function (e) { b.disabled = false; if (isUnknownAction(e)) return toast('Bulk punch ke liye naya backend (Code_v57) deploy karein.', 'err'); fail(e); });
  };
}

// ---------------- v60: User Workload (admin / warehouse manager). Built from the existing orders list, so it works on any backend.
var WL_ST = [['punching', 'Punching'], ['allocate', 'Allocate'], ['picking', 'Picking'], ['checkpack', 'Check & Pack'], ['billing', 'Billing']];
var WL_STATE = { st: '', hold: 'active', q: '', open: {} };
/** Which stage of the work flow an open order is waiting in ('' = not pending work: packed / dispatched / delivered / cancelled). */
function wlStageOf(o) {
  if (!o) return '';
  switch (o.stage) {
    case 'new': return Number(o.needs_punch) ? 'punching' : 'allocate';
    case 'punched': return 'allocate';
    case 'allocated': return 'picking';
    case 'picked': case 'billed': return 'checkpack';
    case 'checked': return 'billing';
    default: return '';
  }
}
function wlUserById(id) { var us = (S.m && S.m.users) || []; for (var i = 0; i < us.length; i++) if (Number(us[i].id) === Number(id)) return us[i]; return null; }
/** Who the order is with in its stage: {key, name, role} or null (nobody assigned; Allocate is always unassigned = waiting for the manager). Id first, else exact name (same rule as the queues). */
function wlWho(o, st) {
  var id = '', nm = '';
  if (st === 'punching') { id = o.punch_user_id; nm = o.punch_name; }
  else if (st === 'picking') { id = o.picker_id; nm = o.picker_name; }
  else if (st === 'checkpack') { id = o.checker_id; nm = o.checker_name || o.packer_name; }
  else if (st === 'billing') { nm = o.biller_name; }
  else return null;
  var u = hasId(id) ? wlUserById(id) : null, nu = String(nm || '').trim() ? userByName(nm) : null;
  if (String(nm || '').trim()) u = nu; /* v63: a present name decides (login with that name, else the plain name); the id only counts when the name is blank */
  if (u) return { key: 'u' + u.id, name: u.name, role: u.role };
  nm = String(nm || '').trim();
  return nm ? { key: 'n:' + nameKey(nm), name: nm, role: '' } : null;
}
function wlAge(o) { if (!o || !o.order_date) return null; var a = Date.parse(today() + 'T00:00:00Z'), b = Date.parse(String(o.order_date).slice(0, 10) + 'T00:00:00Z'); return isFinite(a) && isFinite(b) ? Math.max(0, Math.round((a - b) / 86400000)) : null; }
/**
 * Group open orders by the user they are with. opt {hold: 'active' | 'hold' | 'all', stage: '' | punching | allocate | picking | checkpack | billing | unassigned, q: text (staff / dealer / order no)}.
 * Returns {rows: [{key, name, role, unassigned, counts{stage}, total, hold, pcs, boxes, value, orders:[{o, st}]}], totals: {total, hold, ready, counts{stage + unassigned}}}.
 * total / counts = the orders shown for the hold mode; hold = HOLD orders inside the same filters (always counted, so nothing hides).
 */
function wlBuild(list, opt) {
  opt = opt || {}; var hm = opt.hold || 'active', stf = opt.stage || '', q = String(opt.q || '').trim().toLowerCase();
  var by = {}, keys = [], t = { total: 0, hold: 0, ready: 0, counts: { unassigned: 0 } };
  WL_ST.forEach(function (s) { t.counts[s[0]] = 0; });
  function rowOf(w) {
    var k = w ? w.key : 'unassigned';
    if (!by[k]) { var c = {}; WL_ST.forEach(function (s) { c[s[0]] = 0; }); by[k] = { key: k, name: w ? w.name : 'Unassigned', role: w ? w.role : '', unassigned: !w, counts: c, total: 0, hold: 0, pcs: 0, boxes: 0, value: 0, orders: [] }; keys.push(k); }
    return by[k];
  }
  (list || []).forEach(function (o) {
    if (!o || isStore(o)) return;
    if (o.stage === 'packed') { if (!stf && (!q || String(o.dealer_name || '').toLowerCase().indexOf(q) >= 0)) t.ready++; return; }
    var st = wlStageOf(o); if (!st) return;
    var w = wlWho(o, st), un = !w, isHold = !!Number(o.hold);
    if (stf === 'unassigned' ? !un : (stf && st !== stf)) return;
    if (q && ((w ? w.name : 'unassigned') + ' ' + (o.dealer_name || '') + ' ' + (o.track_no || '') + ' ' + (o.order_no || '')).toLowerCase().indexOf(q) < 0) return;
    var r = rowOf(w);
    if (isHold) { r.hold++; t.hold++; }
    if (hm === 'active' && isHold) return;
    if (hm === 'hold' && !isHold) return;
    r.counts[st]++; r.total++; t.total++; t.counts[st]++; if (un) t.counts.unassigned++;
    r.pcs += Number(o.pcs) || 0; r.boxes += Number(o.boxes) || 0; r.value += Number(o.billed_value) || 0;
    r.orders.push({ o: o, st: st });
  });
  var rows = keys.map(function (k) { return by[k]; });
  rows.forEach(function (r) { r.orders.sort(function (a, b) { return String(a.o.order_date) < String(b.o.order_date) ? -1 : String(a.o.order_date) > String(b.o.order_date) ? 1 : a.o.id - b.o.id; }); });
  rows = rows.filter(function (r) { return r.total > 0 || (hm === 'active' && r.hold > 0); });
  rows.sort(function (a, b) { return (a.unassigned ? 0 : 1) - (b.unassigned ? 0 : 1) || b.total - a.total || b.hold - a.hold || a.name.localeCompare(b.name); });
  return { rows: rows, totals: t };
}
function wlCard(r) {
  var open = WL_STATE.open[r.key], cols = WL_ST.filter(function (s) { return s[0] !== 'allocate' || r.unassigned; });
  var cell = function (st, lbl, n) { return '<button type="button" class="wl-c' + (n ? '' : ' z') + (open === st ? ' on' : '') + (st === '' ? ' tt' : '') + '" data-k="' + h(r.key) + '" data-st="' + st + '" data-n="' + n + '"><b>' + n + '</b><span>' + lbl + '</span></button>'; };
  var bits = []; if (r.pcs) bits.push(pcs(r.pcs)); if (r.boxes) bits.push(r.boxes + ' box'); if (r.value) bits.push(inr(r.value)); if (r.hold) bits.push('<span class="pill st-hold">⛔ ' + r.hold + ' HOLD</span>');
  var html = '<div class="card wl-card' + (r.unassigned ? ' wl-un' : '') + '" data-card="' + h(r.key) + '"><button type="button" class="wl-h" data-k="' + h(r.key) + '" data-st="toggle"><span><b>' + (r.unassigned ? '⚠ ' : '👤 ') + h(r.name) + '</b>' + (r.role ? ' <span class="small muted">' + h((S.m.roles || {})[r.role] || r.role) + '</span>' : '') + (r.unassigned ? ' <span class="small muted">(kisi ko assign nahi)</span>' : '') + '</span><span class="wl-tot">' + r.total + '</span></button>' +
    '<div class="wl-cells">' + cols.map(function (s) { return cell(s[0], s[1], r.counts[s[0]]); }).join('') + cell('', 'Total', r.total) + '</div>' + (bits.length ? '<div class="small muted wl-bits">' + bits.join(' • ') + '</div>' : '');
  if (open !== undefined) {
    var os = r.orders.filter(function (x) { return !open || x.st === open; });
    html += '<div class="wl-ol">' + (os.length ? os.slice(0, 200).map(function (x) {
      var o = x.o, age = wlAge(o), lbl = (WL_ST.filter(function (s) { return s[0] === x.st; })[0] || [0, x.st])[1];
      return '<a class="wl-o" href="#/o/' + o.id + '"><div><b>' + h(o.dealer_name || 'Dealer ?') + '</b> <span class="pill src">' + h(lbl) + '</span>' + (Number(o.hold) ? ' <span class="pill st-hold">HOLD</span>' : '') + '</div>' +
        '<div class="small muted">' + ((o.lines || []).map(function (l) { return h(l.brand); }).filter(function (v, i, a) { return v && a.indexOf(v) === i; }).join(' + ') || 'brand ?') + ' • ' + h(o.track_no || o.order_no || '#' + o.id) + ' • ' + h(dmy(o.order_date)) + (age == null ? '' : ' • <span' + (age >= 3 ? ' class="short"' : '') + '>' + (age ? age + ' din' : 'aaj') + '</span>') + ' • ' + pcs(o.pcs) + (hasId(o.pickup_qty) && (x.st === 'picking' || x.st === 'allocate') ? ' • <b>pickup ' + h(o.pickup_qty) + '</b>' : '') + '</div></a>';
    }).join('') + (os.length > 200 ? '<div class="small muted">Pehle 200 orders dikh rahe hain (' + os.length + ').</div>' : '') : '<div class="small muted" style="padding:8px 0">Is stage mein koi order nahi.</div>') + '</div>';
  }
  return html + '</div>';
}
function vWorkload(v) {
  if (!isMgr()) return go('/q');
  loadViewData('wl', [{ a: 'orders', d: { all: 1 } }], function (res) {
    if (!res[0] || !res[0].ok) throw new Error((res[0] && res[0].error) || 'orders');
    var list = res[0].data;
    v.innerHTML = '<div class="row"><h2>👥 User workload</h2><button class="sm" id="wl_ref" style="flex:0 0 auto">🔄 Refresh</button></div>' +
      '<p class="small muted">Kis user ke paas kaun sa kaam pending hai. Naam ya count par tap karke us user ke orders dekhein, order par tap karke detail kholein.</p>' +
      '<div class="wl-sum" id="wl_sum"></div>' +
      '<input id="wl_q" placeholder="Staff ya dealer ka naam" autocomplete="off" value="' + h(WL_STATE.q) + '">' +
      '<div class="seg wl-hold" id="wl_hold" role="group" aria-label="Hold filter"><button type="button" data-h="active">Active</button><button type="button" data-h="hold">⛔ HOLD</button><button type="button" data-h="all">Sab</button></div>' +
      '<div class="wl-chips" id="wl_chips"></div><div id="wl_list"></div><div id="wl_free"></div>';
    function draw() {
      var all = wlBuild(list, { hold: WL_STATE.hold, q: WL_STATE.q }), cur = wlBuild(list, { hold: WL_STATE.hold, q: WL_STATE.q, stage: WL_STATE.st }), t = all.totals, ct = t.counts;
      var tl = { active: 'Active pending orders', hold: 'HOLD orders', all: 'Pending (Active + HOLD)' }[WL_STATE.hold];
      $('wl_sum').innerHTML = '<div class="wl-k tot"><b>' + t.total + '</b><span>' + tl + '</span></div>' + WL_ST.map(function (s) { return '<div class="wl-k"><b>' + ct[s[0]] + '</b><span>' + s[1] + '</span></div>'; }).join('') +
        '<div class="wl-k hd"><b>' + t.hold + '</b><span>⛔ HOLD' + (WL_STATE.hold === 'active' ? ' (alag)' : '') + '</span></div><div class="wl-k"><b>' + t.ready + '</b><span>Ready for despatch</span></div>';
      Array.prototype.forEach.call(document.querySelectorAll('#wl_hold [data-h]'), function (b) { b.classList.toggle('on', b.getAttribute('data-h') === WL_STATE.hold); });
      var chips = [['', 'All', t.total]].concat(WL_ST.filter(function (s) { return s[0] !== 'allocate' || ct.allocate; }).map(function (s) { return [s[0], s[1], ct[s[0]]]; }), [['unassigned', 'Unassigned', ct.unassigned]]);
      $('wl_chips').innerHTML = chips.map(function (c) { return '<button type="button" class="sm' + (WL_STATE.st === c[0] ? ' on' : '') + '" data-ws="' + c[0] + '">' + c[1] + ' (' + c[2] + ')</button>'; }).join('');
      $('wl_list').innerHTML = cur.rows.length ? cur.rows.map(wlCard).join('') : '<div class="card center muted">' + (list.length ? 'Is filter mein koi order nahi.' : 'Abhi koi pending order nahi.') + '</div>';
      var seen = {}; all.rows.forEach(function (r) { seen[r.key] = 1; });
      var idle = (S.m.users || []).filter(function (u) { return ['picker', 'checker', 'packer', 'biller'].indexOf(u.role) >= 0 && !seen['u' + u.id]; }).map(function (u) { return h(u.name); });
      $('wl_free').innerHTML = !WL_STATE.q && !WL_STATE.st && idle.length ? '<p class="small muted">Free (koi pending nahi): ' + idle.join(', ') + '</p>' : '';
    }
    $('wl_q').oninput = debounce(function () { WL_STATE.q = $('wl_q').value; draw(); }, 150);
    $('wl_ref').onclick = function () { S.m = null; route(); };
    $('wl_hold').onclick = function (e) { var b = e.target.closest('[data-h]'); if (!b) return; WL_STATE.hold = b.getAttribute('data-h'); draw(); };
    $('wl_chips').onclick = function (e) { var b = e.target.closest('[data-ws]'); if (!b) return; WL_STATE.st = b.getAttribute('data-ws'); draw(); };
    $('wl_list').onclick = function (e) {
      var b = e.target.closest('[data-k]'); if (!b) return; var k = b.getAttribute('data-k'), st = b.getAttribute('data-st'), o = WL_STATE.open;
      if (st === 'toggle') { if (o[k] !== undefined) delete o[k]; else o[k] = ''; }
      else { if (b.getAttribute('data-n') === '0') return; if (o[k] === st) delete o[k]; else o[k] = st; }
      draw();
    };
    draw();
  });
}

// ---------------- order detail
var STEPS = [['punch', 'punched_at', 'punched_by', 'Order Punching (Trylo)'], ['allocate', 'allocated_at', 'allocated_by', 'Kaam allocate (naam chunein)'], ['pick', 'picked_at', 'picked_by', 'Pick (maal nikala)'], ['check', 'checked_at', 'checked_by', 'Check'], ['bill', 'billed_at', 'billed_by', 'Bill'], ['pack', 'packed_at', 'packed_by', 'Pack (ready for dispatch)'], ['dispatch', 'dispatched_at', 'dispatched_by', 'Dispatch'], ['deliver', 'delivered_at', 'delivered_by', 'Delivered']];
var STEP_ROLES_V58 = { punch: ['admin', 'warehouse_manager', 'biller', 'coordinator'], allocate: ['admin', 'warehouse_manager'], pick: ['admin', 'warehouse_manager', 'picker'], check: ['admin', 'warehouse_manager', 'checker', 'packer'], bill: ['admin', 'warehouse_manager', 'biller'], pack: ['admin', 'warehouse_manager', 'packer', 'checker'], dispatch: ['admin', 'warehouse_manager', 'dispatch'], deliver: ['admin', 'warehouse_manager', 'dispatch'] };
/* v59: picker / checker / packer may all pick, check and pack; the ASSIGNMENT on the order decides which (pcStepMine / backend stagePatch). */
var STEP_ROLES = { punch: ['admin', 'warehouse_manager', 'biller', 'coordinator'], allocate: ['admin', 'warehouse_manager'], pick: ['admin', 'warehouse_manager', 'picker', 'checker', 'packer', 'biller', 'dispatch', 'coordinator'], check: ['admin', 'warehouse_manager', 'picker', 'checker', 'packer', 'biller', 'dispatch', 'coordinator'], bill: ['admin', 'warehouse_manager', 'biller'], pack: ['admin', 'warehouse_manager', 'picker', 'checker', 'packer', 'biller', 'dispatch', 'coordinator'], dispatch: ['admin', 'warehouse_manager', 'dispatch'], deliver: ['admin', 'warehouse_manager', 'dispatch'] };
function nextStep(o) { return o.stage === 'new' && Number(o.needs_punch) ? 'punch' : NEXT[o.stage]; }
var NEXT = { new: 'allocate', punched: 'allocate', allocated: 'pick', picked: 'check', checked: 'bill', billed: 'pack', packed: 'dispatch', dispatched: 'deliver' };
function pendingCycleOf(o) {
  if (o.pending_cycle_info && o.pending_cycle_info.cycle_status && o.pending_cycle_info.cycle_status !== 'billed' && o.pending_cycle_info.cycle_status !== 'complete') return o.pending_cycle_info;
  var list = o.pending_execs || [];
  for (var i = list.length - 1; i >= 0; i--) {
    var st = list[i].cycle_status;
    if (st && st !== 'billed' && st !== 'complete' && st !== 'packed' && st !== 'dispatched' && st !== 'delivered' && st !== 'child' && st !== 'void') return list[i];
  }
  return Number(o.pending_cycle) ? { cycle_status: o.stage, picker_name: o.picker_name, planned_qty: o.pending_qty, qty: 0 } : null;
}
/** v54: ERP pending (Pending rows of the ERP import, not bills) saved on the dealer's last order. */
function erpPendHtml(o) { var l = o && o.erp_pending; if (!l || !l.length) return ''; return '<div class="small" style="color:#a15c00">⏳ ERP pending: ' + l.filter(function (r) { return Number(r.qty) > 0; }).map(function (r) { return (r.item ? h(r.item) + ' ' : '') + pcs(r.qty); }).join(', ') + '</div>'; }
function erpPendCard(o) {
  var l = (o && o.erp_pending) || []; if (!l.length) return '';
  return '<div class="card" style="border-left:4px solid #e0a030"><h3>⏳ ERP pending (dealer ka baaki)</h3><p class="small muted">ERP import ki Pending rows se, is dealer ke sabse naye order par. Bill / invoice nahi hai.</p>' + l.map(function (r) { return '<div class="small" style="margin:4px 0"><b>' + (r.item ? h(r.item) : 'Total') + '</b> • ' + pcs(r.qty) + (r.as_of ? ' • ' + h(dmy(r.as_of)) : '') + '</div>'; }).join('') + '</div>';
}
/** v54: orders with ERP pending but no app pending (pendingLeft.erp_only). */
function erpOnlyHtml(l) {
  if (!l || !l.length) return '';
  return '<h3 style="margin-top:12px">⏳ ERP pending (' + l.length + ')</h3><p class="small muted">ERP import ke Pending rows, dealer ke sabse naye order par. Total <b>' + pcs(l.reduce(function (a, o) { return a + (Number(o.erp_pending_qty) || 0); }, 0)) + '</b></p>' + l.map(function (o) { return card(o); }).join('');
}
function pendingExecCard(o) {
  var p = o.pending || { remaining: o.pending_qty, status: o.pending_status, lines: o.pending_lines || [] };
  var cyc = pendingCycleOf(o);
  var hist = (o.pending_execs || []).map(function (g) {
    var ls = (g.lines || []).map(function (l) { return h(l.brand) + (l.item ? ' ' + h(l.item) : '') + ' ' + pcs(l.qty || l.planned_qty); }).join(' + ');
    if (g.kind === 'child' || g.cycle_status === 'child' || g.cycle_status === 'void') return '<div class="small" style="margin:6px 0"><b>' + h(dmy(g.exec_date)) + '</b> • ' + pcs(g.planned_qty || g.qty) + ' → naya order <a href="#/o/' + h(g.child_order_id) + '">' + h(g.child_order_no || '#' + g.child_order_id) + '</a>' + (g.cycle_status === 'void' ? ' <span class="short">(cancel / delete: pending wapas)</span>' : '') + (g.by_name ? ' • ' + h(g.by_name) : '') + '<div class="muted">' + ls + (g.note ? ' • ' + h(g.note) : '') + '</div></div>';
    var st = g.cycle_status === 'allocated' ? 'picking baaki' : g.cycle_status === 'picked' || g.cycle_status === 'checked' ? 'bill baaki' : g.invoice_no ? ('Inv ' + g.invoice_no) : '';
    return '<div class="small" style="margin:6px 0"><b>' + h(dmy(g.exec_date)) + '</b> • ' + pcs(g.qty || g.planned_qty) + (g.picker_name ? ' • picker ' + h(g.picker_name) : '') + (st ? ' • ' + h(st) : '') + '<div class="muted">' + ls + (g.note ? ' • ' + h(g.note) : '') + '</div></div>';
  }).join('') || '<p class="muted small">Abhi koi pending cycle nahi.</p>';
  var status = p.status === 'complete' ? '<span class="pill" style="background:#e6f4ea;color:#1e7e34">Pending complete</span>' : (p.status === 'open' && Number(p.remaining) > 0 ? '<span class="pill st-hold">Baaki ' + pcs(p.remaining) + '</span>' : '');
  if (!p.status && !(o.pending_execs || []).length) return pendingWarnHtml(o);
  var btn = can('pendingexec') && p.status === 'open' && Number(p.remaining) > 0 && !cyc ? '<button class="primary" id="pexbtn" style="margin-top:8px">' + (hasPendingChild() ? 'Execute pending → naya order' : 'Pending executed') + '</button>' : '';
  var cycMsg = cyc ? '<p class="small short">Ab yeh order Meri queue mein hai: <b>' + h(stageLbl(o.stage)) + '</b>' + (cyc.picker_name ? ' • picker ' + h(cyc.picker_name) : '') + '. Normal tarike se pick, check, phir bill karein. Invoice is cycle par lagega; pehla invoice nahi badlega.</p>' : '';
  var warn = pendingWarnHtml(o);
  return warn + '<div class="card"><h3>Pending leftover</h3><p class="small">' + (hasPendingChild() ? 'Short qty is order par pipeline mein rehti hai. Execute karne par is dealer ka naya "Pending executed" order banta hai (sirf pending pcs). ' : 'Pehli fulfillment ke baad baaki qty isi purane order par pick / bill hoti hai (naya order nahi). ') + status + '</p>' + cycMsg +
    ((p.lines || []).length ? '<div class="small">' + p.lines.map(function (l) { return h(l.brand) + (l.item ? ' ' + h(l.item) : '') + ': baaki ' + pcs(l.remaining) + (l.opening != null ? ' (opening ' + pcs(l.opening) : '') + (l.opening != null ? ')' : ''); }).join('<br>') + '</div>' : '') +
    btn + '<h3 style="margin-top:12px">Execution history</h3>' + hist + '</div>';
}
// ---------------- admin order qty edit (v38): any stage before dispatch, audit in order log (qty_edit)
function canAdminQtyEdit(o, cyc) { return isAdmin() && !!o && ['dispatched', 'delivered', 'cancelled', 'merged'].indexOf(o.stage) < 0 && !o.dispatched_at && !o.delivered_at && !o.merged_into && !cyc && (o.lines || []).length > 0; }
function qtyEditHistory(log) {
  var rows = (log || []).filter(function (x) { return x.action === 'qty_edit' || x.action === 'lines' || x.action === 'edit'; });
  if (!rows.length) return '';
  rows = rows.slice().sort(function (a, b) { return String(a.at) < String(b.at) ? 1 : String(a.at) > String(b.at) ? -1 : 0; });
  return '<h3 style="margin-top:12px">Qty / edit history</h3><ul class="tl">' + rows.map(function (x) {
    var what = x.action === 'qty_edit' ? 'Qty badli (admin)' : x.action === 'lines' ? 'Order qty save' : 'Order edit';
    return '<li class="done"><b>' + what + '</b> <span class="small">' + h(x.note || '') + '</span><div class="small muted">' + tm(x.at) + ' • ' + h(x.by_name || '') + '</div></li>';
  }).join('') + '</ul>';
}
function openQtyEdit(o, ondone) {
  var rows = (o.lines || []).map(function (l) {
    return '<tr><td>' + h(l.brand) + (l.item ? ' ' + h(l.item) : '') + '</td><td>' + h(l.ordered_qty) + '</td><td>' + (l.picked_qty !== '' && l.picked_qty != null ? h(l.picked_qty) : '') + '</td><td><input class="aeq" data-id="' + l.id + '" data-old="' + h(l.ordered_qty) + '" type="number" min="0" step="1" inputmode="numeric" value="' + h(l.ordered_qty) + '" style="width:80px;padding:6px"></td></tr>';
  }).join('');
  var sh = sheet('<h3>Order qty badlein (admin)</h3><p class="small muted">Stage: ' + h(stageLbl(o.stage)) + '. Har line ki nayi qty (poori pcs, 0 ya zyada) daalein. Purani aur nayi qty history mein save hogi. Value / invoice / billed qty nahi badlenge.</p><div class="tw"><table><tr><th>Brand / item</th><th>Abhi</th><th>Picked</th><th>Nayi qty</th></tr>' + rows + '<tr><th>Total</th><th>' + pcs(o.pcs) + '</th><th></th><th id="aeqt">' + pcs(o.pcs) + '</th></tr></table></div><button class="primary big" id="aeqs" style="margin-top:10px">Qty save karein</button>');
  var ins = sh.querySelectorAll('.aeq');
  function total() { var t = 0; Array.prototype.forEach.call(ins, function (i) { t += Number(i.value) || 0; }); $('aeqt').textContent = pcs(t); }
  Array.prototype.forEach.call(ins, function (i) { i.oninput = total; });
  $('aeqs').onclick = function () {
    var ls = [], bad = '';
    Array.prototype.forEach.call(ins, function (i) {
      var v = String(i.value).trim(), n = Number(v);
      if (v === '' || !isFinite(n) || n < 0 || Math.round(n) !== n) { bad = 'Qty poori pcs (0 ya zyada) mein daalein'; return; }
      if (String(n) !== String(i.dataset.old)) ls.push({ line_id: Number(i.dataset.id), qty: n });
    });
    if (bad) return toast(bad, 'err');
    if (!ls.length) return toast('Koi qty nahi badli', 'err');
    var b = $('aeqs'); b.disabled = true;
    call('editOrderQty', { id: o.id, lines: ls }).then(function (r) {
      sh.remove(); toast('Qty update: ' + pcs(r.old_total) + ' → ' + pcs(r.total)); if (ondone) ondone();
    }).catch(function (e) { b.disabled = false; if (/Unknown action editOrderQty/.test(String(e && e.message || e))) return toast('Backend Code_v38 paste + deploy karein (Manage deployments, pencil, New version)', 'err'); fail(e); });
  };
}
function vOrder(v, id) {
  STEPS[3][3] = hasCP2() ? 'Check & Pack' : 'Check'; STEPS[4][3] = hasCP2() ? 'Bill (ready for dispatch)' : 'Bill'; STEPS[5][3] = hasCP2() ? 'Pack (purane billed order)' : 'Pack (ready for dispatch)';
  call('order', { id: id }).then(function (r) {
    var o = r.order, cyc = pendingCycleOf(o), manEdit = canNew() && /^W-/.test(o.src_id) && o.stage !== 'cancelled' && !o.invoice_no && S.m.stages.indexOf(o.stage) < S.m.stages.indexOf('billed'), nx = nextStep(o), mine = nx && ((stepRoles(nx).indexOf(role()) >= 0 && pcStepMine(nx, o)) || (nx === 'punch' && myPunch(o))) && !Number(o.hold) && !(o.stage === 'new' && clBlocked(o)), si = S.m.stages.indexOf(o.stage);
    var tl = '<ul class="tl"><li class="done"><b>Order aaya</b> <span class="small muted">' + h(dmy(o.order_date)) + ' • ' + h(o.salesman) + ' (' + (/^W-/.test(o.src_id) ? h(srcOf(o)) + ', liya ' + h(o.taken_by) : 'Sales Tracker #' + h(o.src_id)) + ')</span></li>' + STEPS.filter(function (s) { return (s[0] !== 'punch' || Number(o.needs_punch) || o.punched_at) && (s[0] !== 'pack' || !hasCP2() || o.stage === 'billed' || (o.packed_at && o.packed_at !== o.billed_at)); }).map(function (s) {
      var done = !!o[s[1]], extra = '', i = S.m.stages.indexOf({ punch: 'new', allocate: 'punched', pick: 'allocated', check: 'picked', bill: 'checked', pack: 'billed', dispatch: 'packed', deliver: 'dispatched' }[s[0]]);
      if (s[0] === 'allocate' && !Number(o.needs_punch) && o.stage === 'new') i = si;
      if (s[0] === 'allocate' && done) extra = ' → Pick: <b>' + h(o.picker_name || '-') + '</b>, ' + (hasCheckPack() ? 'Check & Pack: <b>' + h(o.checker_name || o.packer_name || '-') + '</b>, Bill: <b>' + h(o.biller_name || '-') + '</b>' : 'Check: <b>' + h(o.checker_name || '-') + '</b>, Bill: <b>' + h(o.biller_name || '-') + '</b>, Pack: <b>' + h(o.packer_name || '-') + '</b>');
      var nm = { punch: o.punch_name, pick: o.picker_name, check: o.checker_name, bill: o.biller_name, pack: o.packer_name, dispatch: o.dispatch_name }[s[0]];
      if (s[0] === 'pick' && done) extra = ' • picked ' + h(o.picked_qty) + (Number(o.short_qty) ? ' <span class="short">short ' + o.short_qty + '</span>' : '');
      if (s[0] === 'bill' && noInvoiceO(o)) extra = ' • <span class="short">bina invoice details ke (invoice baaki)</span> • ' + pcs(o.billed_qty);
      if (s[0] === 'bill' && o.invoice_no) extra = ' • ' + invSummary(o) + ' • ' + pcs(o.billed_qty) + (invListOf(o).length > 1 && Number(o.billed_value) ? ' • ' + inr(o.billed_value) : '') + (o.bill_source ? ' (' + h(o.bill_source) + ')' : '');
      if (s[0] === 'pack' && done) extra = formatBoxes(o) ? ' • ' + h(formatBoxes(o)) : '';
      if (s[0] === 'dispatch' && o.delivery_mode) extra = ' • ' + h(o.delivery_mode) + ' ' + h(o.vehicle) + ' • ' + h(o.payment_mode) + ' • ' + h(dmy(o.dispatch_date));
      if (s[0] === 'deliver' && done) extra = o.delivery_mode ? ' • ' + h(o.delivery_mode) + ' ' + h(o.vehicle || '') : '';
      return '<li class="' + (done ? 'done' : (i === si ? 'now' : '')) + '"><b>' + s[3] + '</b>' + extra + '<div class="small muted">' + (done ? tm(o[s[1]]) + ' • ' + (nm && s[0] !== 'allocate' ? 'Done by <b>' + h(nm) + '</b> (login: ' + h(o[s[2]]) + ')' : h(o[s[2]])) : 'Pending' + (nm && s[0] !== 'allocate' ? ' • assigned ' + h(nm) : '')) + '</div></li>';
    }).join('') + '</ul>';
    var planBy = {};
    var puEdit = hasPunchQty() && nx === 'punch' && !!mine, puShow = hasPunchQty() && (puEdit || hasId(o.pickup_qty) || (o.lines || []).some(function (l) { return hasId(l.pickup_qty); })); /* v61 Pickup qty column */
    var puTd = function (l) { return puShow ? '<td>' + (puEdit ? '<input class="pu" data-id="' + l.id + '" data-max="' + h(l.ordered_qty) + '" type="number" min="0"' + (l.ordered_qty !== '' ? ' max="' + h(l.ordered_qty) + '"' : '') + ' value="' + h(l.ordered_qty) + '" style="width:80px;padding:6px">' : (hasId(l.pickup_qty) ? '<b>' + h(l.pickup_qty) + '</b>' : '')) + '</td>' : ''; };
    if (cyc) (cyc.lines || []).forEach(function (l) { planBy[String(l.line_id)] = (l.planned_qty !== '' && l.planned_qty != null) ? Number(l.planned_qty) : Number(l.qty || 0); });
    var lines = '<div class="tw"><table><tr><th>Brand / item</th><th>Order (pcs)</th>' + (puShow ? '<th>Pickup (pcs)</th>' : '') + '<th>Picked (pcs)</th><th>Short</th>' + (cyc ? '<th>Is cycle leftover</th>' : '') + '</tr>' + o.lines.map(function (l) {
      var sh = l.picked_qty !== '' && l.ordered_qty !== '' ? Math.max(0, l.ordered_qty - l.picked_qty) : '';
      var plan = planBy[String(l.id)];
      var pickVal = cyc ? (plan || 0) : (hasPunchQty() && hasId(l.pickup_qty) ? l.pickup_qty : l.ordered_qty);
      var pickCell = (nx === 'pick' && mine && (!cyc || plan > 0)) ? '<input class="pq" data-id="' + l.id + '" type="number" min="0"' + (cyc ? ' max="' + plan + '"' : '') + ' value="' + h(pickVal) + '" style="width:80px;padding:6px">' : (cyc && plan > 0 ? h(plan) : h(l.picked_qty));
      return '<tr><td>' + h(l.brand) + (l.item ? ' ' + h(l.item) : '') + '</td><td>' + (isMgr() && o.stage !== 'dispatched' && o.stage !== 'delivered' && !o.picked_at && !cyc ? '<input class="oq" data-id="' + l.id + '" type="number" min="0" value="' + h(l.ordered_qty) + '" style="width:80px;padding:6px">' : h(l.ordered_qty)) + '</td>' + puTd(l) + '<td>' +
        pickCell + '</td><td class="short">' + (sh || '') + '</td>' + (cyc ? '<td>' + (plan > 0 ? pcs(plan) : '—') + '</td>' : '') + '</tr>';
    }).join('') + '<tr><th>Total</th><th>' + pcs(o.pcs) + '</th>' + (puShow ? '<th>' + (hasId(o.pickup_qty) ? pcs(o.pickup_qty) : '') + '</th>' : '') + '<th>' + (o.picked_at ? pcs(o.picked_qty) : '') + '</th><th></th>' + (cyc ? '<th>' + pcs(cyc.planned_qty || cyc.qty) + '</th>' : '') + '</tr></table></div>' + (isMgr() && !o.picked_at && !cyc ? '<button class="sm" id="saveq">Order qty save</button>' : '') +
      (cyc ? '<p class="small muted" style="margin-top:6px">Leftover cycle: pehli pick qty (upar) same rehti hai. Is cycle mein sirf leftover column pick hota hai.</p>' : '') +
      (canAdminQtyEdit(o, cyc) ? '<button class="sm" id="aqe" style="margin-top:8px">✏️ Edit qty (admin)</button>' : '');
    var act = '';
    if (mine) {
      if (nx === 'allocate') act = puAllocNote(o) + '<div class="grid2"><div>' + whoSel('w_picker', 'picker', o.picker_name, 'Pick kaun karega') + '</div><div>' + (hasCheckPack() ? cpSel('w_checker', o.checker_name) : whoSel('w_checker', 'checker', o.checker_name, 'Check kaun karega')) + '</div><div>' + whoSel('w_biller', 'biller', o.biller_name, 'Bill kaun karega') + '</div>' + (hasCheckPack() ? '' : '<div>' + whoSel('w_packer', 'packer', o.packer_name, 'Pack kaun karega') + '</div>') + '</div><p class="small short" id="w_warn"></p>';
      else act = whoSel('w_done', STEP_ROLE[nx][0], o[STEP_ROLE[nx][1]] || (role() === STEP_ROLE[nx][0] || (hasInterchange() && isPC() && (nx === 'pick' || nx === 'check' || nx === 'pack')) ? S.user.name : ''), 'Kisne kiya (naam)');
      if (nx === 'bill') act += (hasMultiInv() ? '<label>Invoice(s)' + (cyc ? ' (is leftover cycle ke)' : '') + ' <span class="small muted">ek order ke kai invoice hon to "+ Invoice add" dabayein</span></label>' + invEditorHtml('ob_inv', cyc ? [{ qty: cyc.qty || cyc.planned_qty }] : (o.invoice_no ? invListOf(o) : [{ qty: o.picked_qty }]), cyc ? (cyc.qty || cyc.planned_qty) : o.picked_qty) : '<div class="grid2"><div><label>Invoice no' + (cyc ? ' (is leftover cycle ka)' : '') + '</label><input id="inv"></div><div><label>Billed qty (pcs)</label><input id="bq" type="number" value="' + h(cyc ? (cyc.qty || cyc.planned_qty) : o.picked_qty) + '"></div></div>') + (cyc && o.invoice_no ? '<p class="small muted">Pehla invoice ' + h(o.invoice_no) + ' nahi badlega. Yeh naya bill is cycle par lagega.</p>' : '') + (isStore(o) ? photoInputs({ pending: o.photo_pending_id }, [['pending', 'Pending page']]) : '');
      if (nx === 'bill') act += '<p class="small muted ob-optinv" style="margin-top:6px">Invoice no / details <b>optional</b> hain' + (cyc ? ' (is leftover cycle ke liye bhi)' : '') + '. Khali chhod kar aage bhej sakte hain' + (cyc ? '' : ': order "Invoice baaki" ke saath Ready for despatch par jayega') + '; invoice baad mein day end par Billing import (Excel / CSV) se jud jayega.</p>'; /* v64: invoice optional, no tick needed */
      if (nx === 'pack') act += packBoxFormHtml();
      if (nx === 'check' && hasCP2()) act += packBoxFormHtml() + '<p class="small muted">Check ke saath pack: box type + ginti (Trylo mein khali chhod sakte hain).</p>';
      if (nx === 'pick' && hasCheckPack()) act += '<p class="small muted">Pick done karke aage bhejein. Check &amp; Pack: <b>' + h(o.checker_name || o.packer_name || 'allocate nahi hua (manager)') + '</b> (Allocate par assign hua).</p>'; /* v63b: picker does not allocate C&P */
      if (nx === 'pick' && hasPunchQty() && hasId(o.pickup_qty)) act = '<p class="small pu-note">📦 <b>Pickup qty: ' + h(o.pickup_qty) + '</b> / Ord: ' + h(o.pcs) + ' pcs (Punching ne bataya). Picked qty pehle se bhari hai, zaroorat ho to badlein.</p>' + act;
      if (nx === 'punch' && hasPunchQty()) act = '<p class="small pu-note">📦 Items mein har line ki <b>Pickup qty</b> bharein (default = order qty). Punch ke baad order <b>Allocate</b> par jayega; manager picker chunega aur Picker ko yahi qty dikhegi.</p>' + act;
      act += '<button class="good big" id="stepb" style="margin-top:10px">✔ ' + STEPS.filter(function (s) { return s[0] === nx; })[0][3] + ' confirm</button>';
    }
    if (canUseDirectDeliver(o)) {
      act += '<button type="button" class="good big" id="delivb" style="margin-top:10px;width:100%;min-height:44px">Delivered mark karein</button><p class="small muted">10 Nov se pehle ka order — pack aur dispatch skip karke seedha Delivered.</p>';
    }
    var hold = '';
    if (can('hold') && o.stage !== 'dispatched' && o.stage !== 'delivered') hold = Number(o.hold) ? '<div class="card"><b class="short">HOLD: ' + h(o.hold_reason) + '</b> ' + h(o.hold_note) + '<div class="small muted">' + tm(o.hold_at) + ' • ' + h(o.hold_by) + '</div><button class="warn" id="unh" style="margin-top:8px">Unhold</button></div>'
      : '<div class="card"><h3>Hold</h3><select id="hr">' + S.m.hold_reasons.map(function (x) { return '<option>' + h(x) + '</option>'; }).join('') + '</select><input id="hn" placeholder="Note (Other ke liye zaroori)" style="margin-top:6px"><button class="danger" id="hb" style="margin-top:8px">Hold karein</button></div>';
    var del = '';
    if (can('delivery') && si >= S.m.stages.indexOf('billed') && o.stage !== 'dispatched' && o.stage !== 'delivered') del = '<div class="card"><h3>Delivery allocation</h3>' + delForm(o) + '<button class="primary big" id="delb" style="margin-top:10px">Save delivery</button></div>';
    var nb = r.nearby.length ? '<div class="card"><h3>Paas ke pending orders (' + r.nearby.length + ')</h3><p class="small muted">Inhe saath mein bill / dispatch karein.</p>' + r.nearby.map(function (x) { return '<div class="chk"><a href="#/o/' + x.id + '">' + h(x.track_no || '#' + x.id) + ' ' + h(x.dealer_name) + '</a><span class="small muted">' + h(x.why) + (x.km !== '' ? ' • ' + x.km + ' km' : '') + ' • ' + h(stageLbl(x.stage)) + (Number(x.hold) ? ' • HOLD' : '') + ' • ' + pcs(x.ordered_qty) + (x.zone ? ' • ' + h(x.zone) : '') + '</span></div>'; }).join('') + '</div>' : '';
    v.innerHTML = '<div class="card"><div class="row"><h2>' + trk(o) + h(ono(o)) + ' <a href="' + dealerHref(o) + '" style="color:inherit">' + h(o.dealer_name) + '</a></h2><span class="pills">' + pill(o) + badges(o) + '</span></div><div class="small muted">Zone ' + h(o.zone || '-') + ' • ' + h(o.area || 'area ?') + ' • ' + h(o.route || '-') + (o.beat_day ? ' • beat ' + h(o.beat_day) : '') + (o.lat !== '' ? ' • <a target="_blank" href="https://www.google.com/maps?q=' + o.lat + ',' + o.lng + '">map</a>' : '') + '</div>' + '<div class="small" style="margin-top:4px">' + slaBadge(o, true) + (can('recvtime') && o.sla && !o.sla.billed && o.stage !== 'cancelled' ? '<button class="sm" id="rte" style="margin-top:6px">⏱ Order aaya time badlein</button>' : '') + '</div>' + (o.remarks ? '<div class="small">Remark: ' + h(o.remarks) + '</div>' : '') +
      '<div class="small muted">Source: ' + h(srcOf(o)) + (o.taken_by ? ' • liya: ' + h(o.taken_by) : '') + (o.salesman ? ' • salesman: ' + h(o.salesman) : '') + (o.expected_date ? ' • expected dispatch ' + h(dmy(o.expected_date)) : '') + (o.edited_at ? ' • edited ' + tm(o.edited_at) + ' ' + h(o.edited_by) : '') + '</div>' +
      (o.stage === 'cancelled' ? '<div class="short">Cancel: ' + h(o.cancel_reason) + ' (' + tm(o.cancelled_at) + ', ' + h(o.cancelled_by) + ')</div>' : '') +
      (o.cl_status && !isStore(o) ? (function () {
        var ev = Number(o.cl_est_val || o.ordered_value) || 0, lim = Number(o.cl_limit) || 0;
        var nos = (o.cl_net_os !== '' && o.cl_net_os != null) ? inr(o.cl_net_os) : '—';
        var detHtml = '';
        try {
          var det = o.cl_detail_json ? JSON.parse(o.cl_detail_json) : null;
          if (det) {
            var parts = [];
            ['TRYLO', 'C9'].forEach(function (bk) {
              var x = det[bk]; if (!x || !(x.order > 0)) return;
              parts.push('<b>' + bk + '</b>: used ' + inr(x.used) + ' + this ' + inr(x.order) + ' = <b>' + inr(x.projected) + '</b> / limit ' + (x.limit > 0 ? inr(x.limit) : '—') + (x.status === 'above' ? ' <span class="short">(Above)</span>' : x.status === 'no_limit' ? ' <span class="short">(No limit)</span>' : ' (OK)'));
            });
            if (parts.length) detHtml = '<div class="small" style="margin-top:4px">' + (det.month ? 'Month ' + h(det.month) + ': ' : '') + parts.join(' &nbsp;|&nbsp; ') + '</div>';
          }
        } catch (e) {}
        var stTxt = o.cl_status === 'approved' ? '✅ Approved by <b>' + h(o.cl_by) + '</b> (' + tm(o.cl_at) + ')' + (o.cl_note ? ' • ' + h(o.cl_note) : '')
          : o.cl_status === 'rejected' ? '❌ Rejected by <b>' + h(o.cl_by) + '</b> (' + tm(o.cl_at) + '): ' + h(o.cl_note || '')
          : o.cl_status === 'no_limit' ? '⚠ Brand credit limit set nahi hai' + (o.cl_brands ? ' (' + h(o.cl_brands) + ')' : '') + '. Pandeyji / Admin approval ke bina aage nahi badhega.'
          : '⚠ ' + (o.cl_stage === 'billing' ? 'Billing monthly credit limit se upar hai' : 'Order monthly credit limit se upar hai') + (o.cl_brands ? ' (' + h(o.cl_brands) + ')' : '') + '. Pandeyji / Admin approval ke bina ' + (o.cl_stage === 'billing' ? 'Ready for despatch nahi hoga.' : 'order aage nahi badhega.');
        stTxt += detHtml;
        var acts = (isClApprover() && clBlocked(o) && (o.stage === 'new' || (o.stage === 'billed' && o.cl_stage === 'billing')))
          ? '<div class="row" style="margin-top:8px;gap:8px;flex-wrap:wrap"><input id="cln" placeholder="Approval note (optional) / Reject reason" style="flex:1;min-width:180px;padding:7px"><button class="primary sm" id="clapp">✔ Approve (Pandeyji / Admin)</button><button class="danger sm" id="clrej">✕ Reject</button></div>'
          : '';
        return '<div style="margin-top:10px;padding:10px 12px;border-radius:10px;border:1.5px solid ' + (o.cl_status === 'approved' ? '#1e7e34;background:#edf7f0' : '#c4384b;background:#fff4f5') + '"><b>Credit Limit Check</b> ' + clBadge(o) + '<div class="small" style="margin-top:4px">Est. Order Value: <b>' + inr(ev) + '</b> • ' + ((S.m && S.m.cl_months) || 4) + '-Month Credit Limit: <b>' + (lim > 0 ? inr(lim) : 'Not set (₹0)') + '</b> • Dealer Net O/S: <b>' + nos + '</b></div><div class="small" style="margin-top:4px">' + stTxt + '</div>' + acts + '</div>';
      })() : '') +
      (manEdit ? '<div class="row" style="margin-top:8px">' + (isPendingChildC(o) ? '' : '<a class="btn sm" href="#/' + (isStore(o) ? 'sq/' : '') + 'edit/' + o.id + '">✏️ Edit</a>') + (!hasOrderCancel() ? '<button class="sm danger" id="cnl">Cancel order</button>' : '') + '</div>' : '') +
      (hasOrderCancel() && canCancelRoleUi() && cancelOk(o) ? '<div class="row" style="margin-top:8px"><button class="sm danger" id="cnl">Cancel order</button></div>' : hasOrderCancel() && canCancelRoleUi() && o.invoice_no && o.stage !== 'cancelled' && o.stage !== 'dispatched' && o.stage !== 'delivered' && !isAdmin() ? '<p class="small muted" style="margin-top:8px">Invoice linked hai, sirf admin cancel kar sakta hai. Invoice unlink nahi hoga.</p>' : !hasOrderCancel() && canMergeUi() && mergeOk(o) ? '<p class="small muted" style="margin-top:8px">Cancel ke liye naya server (Code_v53) deploy karein. Delete option hat gaya hai.</p>' : '') +
      (o.stage === 'cancelled' && isAdmin() && hasOrderCancel() ? '<div class="row" style="margin-top:8px"><button class="sm primary" id="reopen">Reopen (cancel undo)</button></div>' : '') +
      (isMgr() && o.stage === 'allocated' && !Number(o.hold) ? '<details class="card" style="margin-top:8px"><summary><b>👤 Re-allocate (picker / Checker & Packer badlein)</b></summary><div class="grid2"><div>' + whoSel('w_rpk', 'picker', o.picker_name, 'Naya picker') + '</div><div>' + (hasCheckPack() ? cpSel('w_rcp', o.checker_name) : '') + '</div></div><button class="sm primary" id="realloc" style="margin-top:6px">Re-allocate</button></details>' : '') +
      (canMgrDeliverUi(o) ? '<div class="row" style="margin-top:8px"><button class="sm good" id="mdl">✅ Mark Delivered (manager)</button><span class="small muted">' + (isCarried(o) || oYmd(o).slice(0, 7) < curMonthKey() ? 'Pichhle mahine ka order: current month se hat jayega' : 'Kisi bhi stage se seedha Delivered') + '</span></div>' : '') + '</div>' +
      (isMgr() ? '<details class="card"><summary><b>Area / zone badlein</b></summary>' + dlists() + '<div class="grid2"><div><label>Zone</label><input id="oz" list="dl_zone" value="' + h(o.zone) + '"></div><div><label>Area</label><input id="oa" list="dl_area" value="' + h(o.area) + '"></div></div><label>Route</label><input id="or" list="dl_route" value="' + h(o.route) + '"><p class="small muted">Dealer master aur uske open orders mein bhi update hoga. Sync isse overwrite nahi karega.</p><button class="primary" id="oas">Save</button></details>' : '') + pendingChildCard(o) + dupCard(o, r.dup_orders) + (o.merged_into ? '<div class="card short">Ye order duplicate tha, <a href="#/o/' + h(o.merged_into) + '">' + h((o.merged_into_order && (o.merged_into_order.track_no || o.merged_into_order.order_no)) || '#' + o.merged_into) + '</a> mein merge hua (' + tm(o.merged_at) + ', ' + h(o.merged_by) + ')</div>' : '') + '<div class="card"><h3>Items</h3>' + lines + '</div><div class="card"><h3>Timeline</h3>' + (cyc ? '<p class="small short">Leftover cycle chal raha hai — ab ' + h(stageLbl(o.stage)) + (cyc.picker_name ? ', picker ' + h(cyc.picker_name) : '') + '. Pehli pick / bill history same rehti hai.</p>' : '') + tl + qtyEditHistory(r.log) + act + '</div>' + erpPendCard(o) + pendingExecCard(o) + waitCard(o) + planCard(o) + hold + del + nb;
    var billPhotos = {};
    if ($('mdl')) $('mdl').onclick = function () { openMgrDeliver([o], function () { vOrder(v, id); }); }; /* v58 */
    if ($('realloc')) $('realloc').onclick = function () { var pn = whoVal('w_rpk'); if (!pn) return toast('Picker chunein', 'err'); var cp = $('w_rcp') ? whoVal('w_rcp') : ''; var pu = userByName(pn, ['picker']); var d = cpPayload(cp, { id: o.id, action: 'allocate', picker_name: pn }); if (pu) d.picker_id = pu.id; this.disabled = true; call('step', d).then(function () { toast('Re-allocate ho gaya'); vOrder(v, id); }).catch(fail); }; /* v58 manager re-allocate */
    if (mine && (nx === 'pack' || (nx === 'check' && hasCP2()))) bindPackBoxInputs();
    if (mine && nx === 'bill' && isStore(o)) bindPhotoInputs(billPhotos);
    if (mine && nx === 'bill') bindInvEditor($('ob_inv')); /* v50 */
    if (mine && nx === 'bill' && $('ob_noinv')) $('ob_noinv').onchange = function () { setNoInvUi(this.checked, ['ob_inv', 'inv', 'bq']); var sb = $('stepb'); if (sb) sb.textContent = this.checked ? '✔ Bina invoice ke Ready for despatch par bhejein' : '✔ ' + STEPS.filter(function (x) { return x[0] === 'bill'; })[0][3] + ' confirm'; }; /* v62 */
    var b = $('stepb'); if (b) b.onclick = function () {
      var d = { id: o.id, action: nx };
      if (nx === 'allocate') {
        d.picker_name = whoVal('w_picker'); var pu = S.m.users.filter(function (u) { return u.name === d.picker_name; })[0]; if (pu) d.picker_id = pu.id;
        d.checker_name = whoVal('w_checker'); d.biller_name = whoVal('w_biller'); d.packer_name = $('w_packer') ? whoVal('w_packer') : d.checker_name;
        if (hasCheckPack() && d.checker_name) cpPayload(d.checker_name, d);
      } else { d.done_by = whoVal('w_done'); if (!d.done_by) return toast('Naam chunein (kisne kiya)', 'err'); }
      if (nx === 'punch' && hasPunchQty()) { var pkm = {}, pkE = ''; Array.prototype.forEach.call(document.querySelectorAll('.pu'), function (i) { var raw = String(i.value).trim(), mx = i.dataset.max === '' ? NaN : Number(i.dataset.max); if (raw === '') return; var qv = Number(raw); if (!isFinite(qv) || qv < 0) pkE = 'Pickup qty galat hai'; else if (isFinite(mx) && qv > mx) pkE = 'Pickup qty order qty (' + mx + ') se zyada nahi ho sakti'; pkm[i.dataset.id] = qv; }); if (pkE) return toast(pkE, 'err'); d.pickup = pkm; } /* v61 */
      if (nx === 'pick') { d.picked = {}; Array.prototype.forEach.call(document.querySelectorAll('.pq'), function (i) { d.picked[i.dataset.id] = i.value; }); }
      if (nx === 'bill') { /* v64: invoice no / details optional. Blank = push without invoice (no_invoice: 1, works on Code_v59+ too); "Invoice baaki" shows until the day-end Billing import. */
        if ($('ob_inv')) { /* v50: several invoices */
          var ir = invRead($('ob_inv'));
          if (!ir.length) { d.no_invoice = 1; }
          else {
            var ie = invCheck(ir); if (ie) return toast(ie, 'err');
            var it = invTotals(ir), tg = $('ob_inv').dataset.target === '' ? null : Number($('ob_inv').dataset.target);
            if (it.anyQ && tg != null && isFinite(tg) && it.q !== tg && !confirm('Invoices ka total ' + it.q + ' pcs hai, picked ' + tg + ' pcs. Phir bhi bill karein?')) return;
            d.invoices = ir; d.invoice_no = ir.map(function (r) { return r.invoice_no; }).join(', '); if (it.anyQ) d.billed_qty = it.q;
          }
        } else { d.invoice_no = val('inv'); d.billed_qty = val('bq'); if (!String(d.invoice_no || '').trim()) d.no_invoice = 1; }
      }
      if (nx === 'check' && hasCP2() && (boxChosen() || !(Number(o.needs_punch) || orderBrandKeys(o).indexOf('TRYLO') >= 0))) {
        var bxc = packBoxPayload();
        if (bxc.error) return toast(bxc.error, 'err');
        d.boxes = bxc.boxes; d.baby_boxes = bxc.baby_box; d.carton_boxes = bxc.carton; d.box_types = bxc.box_types;
      }
      if (nx === 'pack') {
        var bx = packBoxPayload();
        if (bx.error) return toast(bx.error, 'err');
        d.boxes = bx.boxes; d.baby_boxes = bx.baby_box; d.carton_boxes = bx.carton; d.box_types = bx.box_types;
      }
      function goStep() { return call('step', d).then(function (rr) { toast(nx === 'punch' && rr && hasId(rr.pickup_qty) ? 'Punch ho gaya ✔ • pickup ' + rr.pickup_qty + ' pcs → Allocate' : 'Ho gaya ✔'); if (nx === 'pick' && isPC()) return goNextPick(o.id); /* v57 auto next */ vOrder(v, id); }).catch(function (e) { if (b) b.disabled = false; fail(e); }); }
      if (nx === 'bill' && isStore(o)) {
        var bpp = billPhotos.pending || [];
        if (!bpp.length && !o.photo_pending_id) return toast('Pending page ki photo lagayein', 'err');
        if (bpp.length) { b.disabled = true; return uploadPages([o.id], 'pending', bpp, false).then(function (bad) { if (bad.length) throw new Error('Pending page ' + bad.join(', ') + ' upload nahi hua, dobara try karein.'); return goStep(); }).catch(function (e) { b.disabled = false; fail(e); }); }
      }
      goStep();
    };
    if ($('odel')) $('odel').onclick = function () { toast('Order delete band ho gaya. Cancel use karein.', 'err'); };
    if ($('cnl')) $('cnl').onclick = function () { if (hasOrderCancel()) return openCancelOrder(o, function () { vOrder(v, id); }); var why = prompt('Cancel ka reason?'); if (!why) return; call('cancelOrder', { id: o.id, reason: why }).then(function () { toast('Cancel ho gaya'); vOrder(v, id); }).catch(fail); };
    if ($('reopen')) $('reopen').onclick = function () { openReopenOrder(o, function () { vOrder(v, id); }); };
    if ($('oas')) $('oas').onclick = function () { call('orderArea', { id: o.id, zone: val('oz'), area: val('oa'), route: val('or') }).then(function () { S.dl = null; toast('Saved'); vOrder(v, id); }).catch(fail); };
    if (isMgr() && !S.dl) loadDealers().then(function () { var e = $('dlbox'); if (e) e.outerHTML = dlists(); }).catch(function () {});
    if ($('aqe')) $('aqe').onclick = function () { openQtyEdit(o, function () { vOrder(v, id); }); };
    if ($('saveq')) $('saveq').onclick = function () { var ls = []; Array.prototype.forEach.call(document.querySelectorAll('.oq'), function (i) { ls.push({ id: i.dataset.id, ordered_qty: i.value }); }); call('setLines', { id: o.id, lines: ls }).then(function () { toast('Saved'); vOrder(v, id); }).catch(fail); };
    if ($('hb')) $('hb').onclick = function () { call('hold', { id: o.id, reason: val('hr'), note: val('hn') }).then(function () { toast('Hold kiya'); vOrder(v, id); }).catch(fail); };
    if ($('rte')) $('rte').onclick = function () {
      var cur = new Date(Date.parse(o.sla.received_at) + 330 * 60000).toISOString().slice(0, 16);
      sheet('<h3>Order aaya time badlein</h3><p class="small muted">Bill deadline ab is time se ginegi (2 ghante wala rule). Purana time record mein rahega.</p><label>Order kab aaya (date-time)</label><input id="rtv" type="datetime-local" value="' + cur + '" max="' + istNowLocal() + '"><label>Wajah (optional)</label><input id="rtn" maxlength="150"><button class="primary big" id="rts" style="margin-top:10px">Save</button>');
      $('rts').onclick = function () { var t = val('rtv'); if (!t) return toast('Time daalein', 'err'); call('setReceivedTime', { id: o.id, received_at: t, note: val('rtn') }).then(function (x) { toast('Nayi bill deadline: ' + tm(x.sla && x.sla.deadline)); var sh = document.querySelector('.sheet'); if (sh) sh.remove(); vOrder(v, o.id); }).catch(fail); };
    };
    if ($('wsv')) $('wsv').onclick = function () { var b = Array.prototype.filter.call(document.querySelectorAll('.wb'), function (i) { return i.checked; }).map(function (i) { return i.value; }); call('waitPurchase', { id: o.id, brands: b }).then(function () { toast(b.length ? 'Waiting for purchase - ' + b.join(', ') : 'Stock wait hata diya'); vOrder(v, id); }).catch(fail); };
    bindDup(v, o, r.dup_orders);
    if (isStore(o)) storePhotosCard(v, o);
    if ($('delivb')) $('delivb').onclick = function () { confirmDirectDeliver(o, function () { vOrder(v, id); }); };
    if ($('unh')) $('unh').onclick = function () { call('unhold', { id: o.id }).then(function () { toast('Unhold'); vOrder(v, id); }).catch(fail); };
    if ($('clapp')) $('clapp').onclick = function () { var b = $('clapp'); b.disabled = true; call('creditApprove', { id: o.id, note: val('cln') }).then(function () { toast('Credit limit approved'); vOrder(v, id); }).catch(function (e) { b.disabled = false; fail(e); }); };
    if ($('clrej')) $('clrej').onclick = function () { var r = String(val('cln') || '').trim(); if (!r) return toast('Reject reason likhein', 'err'); var b = $('clrej'); b.disabled = true; call('creditReject', { id: o.id, reason: r }).then(function () { toast('Credit limit rejected'); vOrder(v, id); }).catch(function (e) { b.disabled = false; fail(e); }); };
    if ($('delb')) $('delb').onclick = function () { call('delivery', delData([o.id])).then(function () { toast('Delivery saved'); vOrder(v, id); }).catch(fail); };
    if ($('pov')) $('pov').onclick = function () { call('overridePlan', { id: o.id, plan_delivery_date: val('pdd'), plan_van: val('pdv'), plan_mode: val('pdm') }).then(function () { toast('Plan override saved'); vOrder(v, id); }).catch(fail); };
    if ($('pcl')) $('pcl').onclick = function () { call('overridePlan', { id: o.id, clear: 1 }).then(function () { toast('Override hata, auto plan'); vOrder(v, id); }).catch(fail); };
    if ($('pexbtn')) $('pexbtn').onclick = function () { openPendingExec(o, function () { vOrder(v, id); }); };
    Array.prototype.forEach.call(v.querySelectorAll('[data-pexph]'), function (b) {
      b.onclick = function () { call('getPendingExecPhoto', { id: Number(b.getAttribute('data-pexph')) }).then(function (r) { sheet('<h3>Pending executed photo</h3><img src="data:' + h(r.mime) + ';base64,' + r.b64 + '" style="width:100%;height:auto">'); }).catch(fail); };
    });

  }).catch(fail);
}
function waitCard(o) {
  if (!isMgr() || o.stage === 'cancelled' || o.billed_at || S.m.stages.indexOf(o.stage) >= S.m.stages.indexOf('billed')) return '';
  var cur = String(o.wait_brands || '').split(',').filter(String), br = [];
  o.lines.forEach(function (l) { var b = String(l.brand).toUpperCase(); if (b && br.indexOf(b) < 0) br.push(b); });
  return '<div class="card"><h3>Stock wait (purchase)</h3><p class="small muted">Jis brand ka stock nahi hai use tick karein. Tick rahne tak order Delayed nahi ginta.</p>' +
    br.map(function (b) { return '<label class="chk"><input type="checkbox" class="wb" value="' + h(b) + '"' + (cur.indexOf(b) >= 0 ? ' checked' : '') + '> Waiting for purchase - ' + h(b) + '</label>'; }).join('') +
    (cur.length ? '<div class="small muted">Lagaya: ' + tm(o.wait_at) + ' • ' + h(o.wait_by) + '</div>' : '') + '<button class="warn" id="wsv" style="margin-top:8px">Save</button> <a class="btn sm" href="#/pr">📦 Purchase aaya</a></div>';
}

// ---------------- v70: Kal delivery scheduling + delivery results
function sdVeh(v) { return String(v || '').replace(/[^a-z0-9]/gi, '').toUpperCase().replace(/^DL0(\d)/, 'DL$1'); }
function sdMap(la, lo) {
  if (la === '' || la == null || lo === '' || lo == null) return '-';
  return '<a target="_blank" rel="noopener" href="https://www.google.com/maps?q=' + encodeURIComponent(Number(la) + ',' + Number(lo)) + '">' + h(Number(la).toFixed(5)) + ', ' + h(Number(lo).toFixed(5)) + '</a>';
}
var SD_LABEL = { delivered: 'Delivered', not_delivered: 'Not delivered', returned: 'Returned to warehouse' };

var SD_REMARK_PRESETS = ['Cheque against delivery', 'Cash against delivery', 'Return to be picked', 'Poster to be delivered'];

function sdOpenRemarkSheet(orders, onDone, opts) {
  opts = opts || {};
  var list = [].concat(orders || []); if (!list.length) return;
  var cur = list.length === 1 ? String(list[0].remark || '') : '';
  var d = sheet('<h3>📝 Delivery Remark / Special Instruction</h3>' +
    '<p class="small muted">' + (list.length === 1 ? '<b>' + h(list[0].dealer_name) + '</b> • ' + h(list[0].order_no) : '<b>' + list.length + ' selected orders</b>') + '</p>' +
    '<div class="row" style="flex-wrap:wrap;gap:6px;margin:8px 0">' + SD_REMARK_PRESETS.map(function (p, i) {
      return '<button type="button" class="sm" data-rem-pick="' + i + '">+ ' + h(p) + '</button>';
    }).join('') + '</div>' +
    '<label>Instruction (IM Delivery app mein dikhega)</label><input id="sdRemInp" value="' + h(cur) + '" placeholder="Cheque against delivery, Cash, Return pickup, Poster…">' +
    '<div class="row" style="margin-top:10px;gap:8px"><button class="primary" id="sdRemSave">Save remark</button><button class="sm" id="sdRemClr">Clear</button><button id="sdRemX">Cancel</button></div>');
  Array.prototype.forEach.call(d.querySelectorAll('[data-rem-pick]'), function (b) {
    b.onclick = function () {
      var p = SD_REMARK_PRESETS[Number(b.getAttribute('data-rem-pick'))], inp = d.querySelector('#sdRemInp');
      var parts = inp.value.split(/\s*[|,;]\s*/).filter(Boolean);
      if (parts.indexOf(p) < 0) parts.push(p);
      inp.value = parts.join(' | ');
    };
  });
  d.querySelector('#sdRemClr').onclick = function () { d.querySelector('#sdRemInp').value = ''; };
  d.querySelector('#sdRemX').onclick = function () { d.remove(); };
  d.querySelector('#sdRemSave').onclick = function () {
    var btn = this; btn.disabled = true;
    var rem = d.querySelector('#sdRemInp').value.trim();
    var payload = { ids: list.map(function (o) { return o.id; }), remark: rem };
    if (opts.admin_override) payload.admin_override = 1;
    call('sdRemark', payload).then(function () {
      d.remove(); cacheClear(); toast(rem ? 'Remark saved ✔' : 'Remark cleared'); if (onDone) onDone();
    }).catch(function (e) { btn.disabled = false; fail(e); });
  };
}

function sdMount(v, day, reload) {
  var box = $('sdbox'); if (!box) return;
  var selected = {}, data = null, autoPulled = false;
  var form = { date: day >= today() ? day : '', van: '', driver: '', person: '', remark: '' };
  var ui = { tab: 'vehicle', status: 'all', q: '', sort: 'veh_asc' };

  function load(refresh) {
    box.innerHTML = '<p class="muted small">Delivery schedule load ho raha hai…</p>';
    return call('sdBoard', { date: day, refresh: refresh ? 1 : 0 }, true).then(function (r) {
      if (!$('sdbox') || $('sdbox') !== box) return;
      data = r; selected = {};
      if (!form.date) form.date = r.tomorrow;
      render();
      if (!autoPulled) { autoPulled = true; pull(true); }
    }).catch(function (e) { box.innerHTML = '<h3>Schedule delivery</h3><p class="small">' + h(e.message) + '</p>'; });
  }
  function ids() { return Object.keys(selected).filter(function (k) { return selected[k]; }).map(Number); }
  function canOverride() { return !!(data && data.can_override_lock); }
  function isLocked(o) { return !!(o && o.edit_locked); }
  function editable(o) {
    if (['cancelled', 'merged', 'dispatched', 'delivered'].indexOf(o.stage) >= 0) return false;
    if (isLocked(o) && !canOverride()) return false;
    return true;
  }
  function confirmLockOverride(list, actionLabel) {
    var lk = (list || []).filter(isLocked);
    if (!lk.length) return { ok: true, override: 0 };
    if (!canOverride()) { fail(new Error((data && data.edit_cutoff_label || '12:00 pm') + ' IST ke baad yeh order lock hai. IM Delivery app se Not delivered / wapas karwayein.')); return { ok: false, override: 0 }; }
    var lbl = (data && data.edit_cutoff_label) || '12:00 pm';
    var ok = confirm('⚠ Admin Override (' + actionLabel + ')\n' + lk.length + ' order(s) ' + lbl + ' IST ke baad lock hain. Phir bhi change karein? (Yeh action log hoga)');
    return { ok: ok, override: ok ? 1 : 0 };
  }
  function remember() {
    if ($('sdDate')) {
      form.date = val('sdDate'); form.van = val('sdVan');
      form.driver = val('sdDriver'); form.person = val('sdPerson');
      form.remark = val('sdRemark');
    }
    if ($('sdFilterQ')) ui.q = val('sdFilterQ');
    if ($('sdSort')) ui.sort = val('sdSort');
  }
  function taggedDriverFor(van, r) {
    if (!van || !r) return '';
    var vk = sdVeh(van);
    var vm = (r.vehicles || []).filter(function (x) { return sdVeh(x.number) === vk && x.driver_id; })[0];
    if (vm) return String(vm.driver_id);
    var dm = (r.drivers || r.people || []).filter(function (p) { return p.vehicle && sdVeh(p.vehicle) === vk; })[0];
    return dm ? String(dm.id) : '';
  }
  function pull(auto) {
    var b = $('sdPull'); if (b && b.disabled) return; if (b) b.disabled = true;
    return call('sdPull', {}, !!auto).then(function (r) {
      cacheClear();
      var changed = r.delivered + r.returned;
      var msg = 'IM Delivery: ' + r.delivered + ' delivered, ' + r.returned + ' wapas Ready for despatch' +
        (r.blocked || r.conflicts ? ', ' + (r.blocked + r.conflicts) + ' update review karein' : '');
      if (!auto) toast(msg + (r.note ? ' • ' + r.note : ''), r.blocked || r.conflicts ? 'err' : 'ok');
      if ($('sdbox') !== box) return;
      if (auto && (ids().length || !changed && !r.blocked && !r.conflicts)) {
        if ($('sdPull')) $('sdPull').disabled = false;
        if ($('sdLast')) $('sdLast').textContent = 'Last update: ' + tm(r.at) + ' IST';
        if (changed) toast(msg);
        return;
      }
      if (auto && changed) toast(msg);
      remember(); reload(day);
    }).catch(function (e) {
      if ($('sdPull')) $('sdPull').disabled = false;
      if (!auto) fail(e);
      else if ($('sdPullErr')) $('sdPullErr').textContent = 'IM Delivery se auto update nahi hua: ' + e.message;
    });
  }
  function rowStatusKey(o) {
    if (o.stage === 'delivered') return 'delivered';
    if (Number(o.return_count) > 0 || o.return_reason) return 'not_delivered';
    if (o.stage === 'packed') return 'ready';
    return 'other';
  }
  function row(o) {
    var crewBits = [];
    if (o.driver_name) crewBits.push('Driver: ' + h(o.driver_name));
    if (o.person_name && (!o.driver_name || String(o.person_id) !== String(o.driver_id))) crewBits.push('Delivery: ' + h(o.person_name));
    var payBits = [];
    if (o.dlv_payment_amount !== '' && o.dlv_payment_amount != null) payBits.push('₹' + h(o.dlv_payment_amount));
    if (o.dlv_payment_mode) payBits.push(h(o.dlv_payment_mode));
    if (o.dlv_cd_deducted !== '' && o.dlv_cd_deducted != null && Number(o.dlv_cd_deducted) > 0) payBits.push('CD ₹' + h(o.dlv_cd_deducted));
    var status = o.outside ?
      '<div class="small"><b>' + (o.stage === 'delivered' ? 'Delivered ' + h(tm(o.delivered_at)) : 'Outside / other despatch') + '</b> • ' + h(o.outside.ox_mode) +
        (o.outside.ox_vehicle ? ' • ' + h(o.outside.ox_vehicle) : '') + ' • ' + h(o.outside.ox_person) +
        (o.stage !== 'delivered' ? ' • ' + h(OX_STATE[o.outside.ox_state] || '') : '') + '</div>' :
      o.stage === 'delivered' ?
      '<div class="small"><b>Delivered</b> ' + h(tm(o.delivered_at)) + (o.dlv_driver ? ' • Driver: ' + h(o.dlv_driver) : '') + (o.dlv_person ? ' • ' + h(o.dlv_person) : '') + (o.dlv_vehicle ? ' • ' + h(o.dlv_vehicle) : '') + (o.dlv_lat !== '' && o.dlv_lat != null ? ' • ' + sdMap(o.dlv_lat, o.dlv_lng) : '') + '</div>' +
        (payBits.length ? '<div class="small" style="color:#1e7e34">💰 Payment: ' + payBits.join(' • ') + '</div>' : '') +
        (o.dlv_observation ? '<div class="small muted">📝 Obs: ' + h(o.dlv_observation) + '</div>' : '') :
      o.scheduled ? '<div class="small"><b>Scheduled → IM Delivery</b> • ' + (crewBits.join(' • ') || h(o.person_name)) + ' • ' + h(o.van) + '</div>' :
      '<div class="small muted">' + (o.return_reason ? '<b style="color:#b42318">Not delivered / Returned:</b> ' + h(o.return_reason) + (o.dlv_observation ? ' • ' + h(o.dlv_observation) : '') : 'Driver / Delivery person set nahi • IM Delivery mein nahi jayega') + '</div>';
    return '<div class="sdRow" style="border-top:1px solid #eee;padding:7px 0;display:flex;gap:9px;align-items:flex-start" data-text="' + h([o.order_no, o.dealer_name, o.area, o.van, o.driver_name, o.person_name, o.remark].join(' ').toLowerCase()) + '">' +
      (editable(o) ? '<input type="checkbox" class="sdPick" value="' + h(o.id) + '" style="width:auto;margin-top:4px"' + (selected[o.id] ? ' checked' : '') + ' aria-label="Select order">' : '') +
      '<div style="flex:1"><div class="row" style="gap:6px;align-items:center"><div style="flex:1"><a href="#/o/' + h(o.id) + '"><b>' + h(o.dealer_name) + '</b></a> <span class="small muted">' + h(o.order_no) + (o.area ? ' • ' + h(o.area) : '') + '</span></div>' +
      (editable(o) ? '<button type="button" class="sm" data-sd-rem="' + h(o.id) + '" title="Delivery remark / special instruction" style="flex:0;padding:2px 7px;font-size:12px">📝' + (o.remark ? ' Edit' : ' Remark') + '</button>' : '') + '</div>' +
      '<div class="small muted">' + h(o.stage_label) + (o.date && o.date !== day ? ' • plan ' + h(dmy(o.date)) : '') + (o.van && !o.scheduled ? ' • ' + h(o.van) : '') + (o.delivery_mode && o.delivery_mode !== 'Vehicle' ? ' • ' + h(o.delivery_mode) : '') + '</div>' +
      (isLocked(o) ? '<div class="small" style="background:#fef2f2;border-left:3px solid #dc2626;padding:2px 7px;margin:3px 0;border-radius:4px;color:#991b1b">🔒 ' + h((data && data.edit_cutoff_label) || '12:00 pm') + ' ke baad lock: IM Delivery se Not delivered / wapas karwayein' + (canOverride() ? ' <b>(Admin override)</b>' : '') + '</div>' : '') +
      (o.remark ? '<div class="small" style="background:#fff8e1;border-left:3px solid #d97706;padding:2px 7px;margin:3px 0;border-radius:4px;color:#78350f">📋 ' + h(o.remark) + '</div>' : '') +
      status + (o.scheduled && o.blocked && o.stage !== 'delivered' ? '<div class="small short">' + h(o.blocked) + '</div>' : '') + '</div></div>';
  }
  function render() {
    var r = data;
    var drivers = (r.drivers && r.drivers.length) ? r.drivers : (r.people || []);
    var dps = r.delivery_persons || []; /* v73: IM Warehouse Users (picker/checker/packer/delivery) only */
    var allById = {};
    r.orders.concat(r.candidates, r.returned).forEach(function (o) { allById[o.id] = o; });

    // Combine day orders + returned when filtering Not delivered, otherwise day orders
    var pool = ui.status === 'not_delivered' ? r.returned.concat(r.orders.filter(function (o) { return rowStatusKey(o) === 'not_delivered'; })) : r.orders.slice();
    var q = (ui.q || '').toLowerCase();
    var filtered = pool.filter(function (o) {
      if (ui.status === 'ready' && o.stage !== 'packed') return false;
      if (ui.status === 'scheduled' && !o.scheduled) return false;
      if (ui.status === 'delivered' && o.stage !== 'delivered') return false;
      if (ui.status === 'not_delivered' && rowStatusKey(o) !== 'not_delivered') return false;
      if (q && [o.order_no, o.dealer_name, o.area, o.van, o.driver_name, o.person_name, o.remark].join(' ').toLowerCase().indexOf(q) < 0) return false;
      return true;
    });

    // Sort items inside groups
    function sortList(arr) {
      return arr.slice().sort(function (a, b) {
        if (ui.sort === 'dealer_asc') return String(a.dealer_name || '').localeCompare(String(b.dealer_name || ''));
        if (ui.sort === 'status') return String(a.stage || '').localeCompare(String(b.stage || '')) || String(a.dealer_name || '').localeCompare(String(b.dealer_name || ''));
        if (ui.sort === 'veh_desc') return String(b.van || '').localeCompare(String(a.van || '')) || String(a.dealer_name || '').localeCompare(String(b.dealer_name || ''));
        return String(a.van || '~').localeCompare(String(b.van || '~')) || String(a.dealer_name || '').localeCompare(String(b.dealer_name || ''));
      });
    }

    var groups = {};
    sortList(filtered).forEach(function (o) {
      var k = ui.tab === 'driver' ? (o.driver_name ? '🧑‍✈️ ' + o.driver_name + (o.van ? ' (' + o.van + ')' : '') : 'Driver not set')
        : ui.tab === 'person' ? (o.person_name ? '📦 ' + o.person_name : 'Delivery person not set')
        : (o.van || '');
      (groups[k] = groups[k] || []).push(o);
    });
    var groupKeys = Object.keys(groups).sort(function (a, b) {
      return ui.sort === 'veh_desc' ? b.localeCompare(a) : a.localeCompare(b);
    });

    var scheduled = r.orders.filter(function (o) { return o.scheduled; }).length;
    var cntReady = r.orders.filter(function (o) { return o.stage === 'packed'; }).length;
    var cntDeliv = r.orders.filter(function (o) { return o.stage === 'delivered'; }).length;
    var cntNotDel = r.returned.length + r.orders.filter(function (o) { return rowStatusKey(o) === 'not_delivered'; }).length;

    var html = '<style>#sdbox .row>h3{flex:1 1 100%}#sdbox .row>button.sm{flex:0 1 auto}#sdbox input[type=date],#sdbox select{max-width:100%;box-sizing:border-box}</style>' +
      '<div class="row"><h3 style="flex:1">Schedule delivery • ' + h(dmy(day)) + '</h3><button class="sm" id="sdPull">↻ IM Delivery se update lein</button></div>' +
      '<p class="small muted">Vehicle chunne par tagged Driver auto-select hoga; saath mein Delivery person chunein. ' + scheduled + ' / ' + r.orders.length + ' scheduled. <span id="sdLast">' + (r.last_pull ? 'Last update: ' + h(tm(r.last_pull)) + ' IST' : '') + '</span></p>' +
      '<p class="small short" id="sdPullErr"></p>' +
      '<div class="grid2">' +
      '<div><label>Delivery date</label><input type="date" id="sdDate" min="' + h(r.today) + '" value="' + h(form.date) + '"></div>' +
      '<div><label>Vehicle (auto-picks Driver)</label><select id="sdVan"><option value="">Chunein…</option>' + r.vans.map(function (x) {
        var tid = taggedDriverFor(x, r), td = drivers.filter(function (p) { return String(p.id) === tid; })[0];
        return '<option value="' + h(x) + '"' + (form.van === x ? ' selected' : '') + '>' + h(x) + (td ? ' • ' + h(td.name) : '') + '</option>';
      }).join('') + '</select></div>' +
      '<div><label>🧑‍✈️ Driver</label><select id="sdDriver"><option value="">Auto / Chunein…</option>' + drivers.map(function (p) {
        return '<option value="' + h(p.id) + '"' + (String(form.driver) === String(p.id) ? ' selected' : '') + '>' + h(p.name) + ' (' + h(p.username) + ')' + (p.vehicle ? ' • ' + h(p.vehicle) : '') + '</option>';
      }).join('') + '</select></div>' +
      '<div><label>📦 Delivery person (IM Warehouse, optional)</label><select id="sdPerson"><option value="">None / Optional…</option>' + dps.map(function (p) {
        return '<option value="' + h(p.id) + '"' + (String(form.person) === String(p.id) ? ' selected' : '') + '>' + h(p.name) + (p.role ? ' • ' + h(p.role) : '') + '</option>';
      }).join('') + '</select></div>' +
      '</div>' +
      '<div style="margin-top:6px"><label>📋 Delivery remark / instruction (optional, selected orders par lagega)</label>' +
      '<div class="row" style="gap:4px;flex-wrap:wrap;margin-bottom:4px">' + SD_REMARK_PRESETS.map(function (p, i) {
        return '<button type="button" class="sm" data-sd-preset="' + i + '" style="font-size:11px;padding:2px 6px">+ ' + h(p) + '</button>';
      }).join('') + '</div>' +
      '<input id="sdRemark" value="' + h(form.remark) + '" placeholder="e.g. Cheque against delivery, Cash against delivery, Return to be picked, Poster…"></div>' +
      (r.people_note ? '<p class="small short">Driver / Delivery list: ' + h(r.people_note) + (r.people.length ? ' (saved list dikh rahi hai)' : '') + ' <button class="sm" id="sdPeople">Retry</button></p>' : '') +
      '<div class="row" style="margin:8px 0;flex-wrap:wrap;gap:8px"><button class="primary" id="sdSave">Schedule selected (0)</button><button class="sm" id="sdBulkRem" disabled>📝 Save remark (0)</button><button class="warn" id="sdClear">Clear selected plan</button>' +
      (r.outside ? '<button class="sm" id="oxOpen" disabled>Outside / other despatch (0)</button>' : '') + '</div>';

    // Two-tab view switcher (Vehicle / Driver / Delivery person) + Status filter + Search + Sort
    html += '<div style="border-top:1px solid #eee;padding-top:8px;margin-top:6px">' +
      '<div class="row" style="flex-wrap:wrap;gap:6px;margin-bottom:6px">' +
      [['vehicle', '🚐 Vehicle-wise'], ['driver', '🧑‍✈️ Driver tab'], ['person', '📦 Delivery person tab']].map(function (t) {
        return '<button type="button" class="sm' + (ui.tab === t[0] ? ' primary' : '') + '" data-sd-tab="' + t[0] + '">' + t[1] + '</button>';
      }).join('') +
      '</div>' +
      '<div class="row" style="flex-wrap:wrap;gap:6px;margin-bottom:6px">' +
      [['all', 'All (' + r.orders.length + ')'], ['ready', 'Ready for despatch (' + cntReady + ')'], ['scheduled', 'Scheduled (' + scheduled + ')'], ['delivered', 'Delivered (' + cntDeliv + ')'], ['not_delivered', 'Not delivered (' + cntNotDel + ')']].map(function (st) {
        return '<button type="button" class="sm' + (ui.status === st[0] ? ' primary' : '') + '" data-sd-st="' + st[0] + '">' + st[1] + '</button>';
      }).join('') +
      '</div>' +
      '<div class="row" style="gap:6px;flex-wrap:wrap;margin-bottom:6px">' +
      '<input id="sdFilterQ" value="' + h(ui.q) + '" placeholder="Dealer / order / area / remark search" style="flex:1;min-width:160px">' +
      '<select id="sdSort" style="flex:0;min-width:140px"><option value="veh_asc"' + (ui.sort === 'veh_asc' ? ' selected' : '') + '>Sort: Vehicle A-Z</option><option value="veh_desc"' + (ui.sort === 'veh_desc' ? ' selected' : '') + '>Sort: Vehicle Z-A</option><option value="dealer_asc"' + (ui.sort === 'dealer_asc' ? ' selected' : '') + '>Sort: Dealer A-Z</option><option value="status"' + (ui.sort === 'status' ? ' selected' : '') + '>Sort: Status</option></select>' +
      '</div></div>';

    if (r.problems.length) html += '<details open style="margin:8px 0"><summary><b>Delivery updates needing review (' + r.problems.length + ')</b></summary>' + r.problems.map(function (p) {
      return '<div class="small" style="padding:5px 0"><a href="#/o/' + h(p.order_id) + '">' + h(p.order_no || p.order_id) + '</a> • ' + h(SD_LABEL[p.status] || p.status) + ' • ' + h(p.person_name) + ' • ' + h(p.result_note) +
        ' <button class="sm" data-sd-dismiss="' + h(p.id) + '">Mark reviewed</button></div>';
    }).join('') + '</details>';
    if (r.returned.length && ui.status !== 'not_delivered') html += '<details open style="margin:8px 0"><summary><b>Wapas aaye orders • Ready for despatch (' + r.returned.length + ')</b></summary>' + r.returned.map(row).join('') + '</details>';

    html += groupKeys.map(function (k) {
      var g = groups[k];
      var lbl = ui.tab === 'vehicle' ? ('🚐 ' + h(k || 'Vehicle not set')) : h(k);
      return '<div style="margin-top:8px"><div class="row"><b style="flex:1">' + lbl + ' (' + g.length + ')</b><button class="sm" data-sd-group="' + h(k) + '">Select all</button></div>' + g.map(row).join('') + '</div>';
    }).join('');
    if (!filtered.length) html += '<p class="muted small">Is filter mein koi order nahi hai.</p>';
    html += '<details style="margin-top:8px"><summary><b>Other Ready for despatch orders (' + r.candidates_total + ')</b></summary>' +
      '<input id="sdSearch" placeholder="Dealer / order / area search" style="margin:6px 0"><div id="sdCandidates"></div></details>';
    if (r.outside) html += '<div id="oxPanel"></div>';
    box.innerHTML = html;

    function count() {
      var n = ids().length;
      $('sdSave').textContent = 'Schedule selected (' + n + ')';
      $('sdSave').disabled = !n; $('sdClear').disabled = !n;
      if ($('sdBulkRem')) { $('sdBulkRem').disabled = !n; $('sdBulkRem').textContent = '📝 Save remark (' + n + ')'; }
      if ($('oxOpen')) { $('oxOpen').disabled = !n; $('oxOpen').textContent = 'Outside / other despatch (' + n + ')'; }
    }
    function bindRows(root) {
      Array.prototype.forEach.call(root.querySelectorAll('.sdPick'), function (c) {
        c.onchange = function () { selected[c.value] = c.checked; count(); };
      });
      Array.prototype.forEach.call(root.querySelectorAll('[data-sd-rem]'), function (b) {
        b.onclick = function () {
          var o = allById[Number(b.getAttribute('data-sd-rem'))];
          if (!o) return;
          var ov = confirmLockOverride([o], 'Edit Remark'); if (!ov.ok) return;
          sdOpenRemarkSheet([o], function () { remember(); load(false); }, { admin_override: ov.override });
        };
      });
    }
    function candidates() {
      var q2 = val('sdSearch').toLowerCase();
      var list = r.candidates.filter(function (o) { return !q2 || [o.order_no, o.dealer_name, o.area, o.van, o.remark].join(' ').toLowerCase().indexOf(q2) >= 0; });
      $('sdCandidates').innerHTML = list.slice(0, 100).map(row).join('') + (list.length > 100 ? '<p class="small muted">Pehle 100 dikh rahe hain. Search karein.</p>' : '');
      bindRows($('sdCandidates'));
    }
    bindRows(box); candidates(); count();

    // Vehicle change auto-picks tagged Driver!
    $('sdVan').onchange = function () {
      var tid = taggedDriverFor(this.value, r);
      if (tid && $('sdDriver')) $('sdDriver').value = tid;
      remember();
    };
    $('sdDriver').onchange = function () {
      var drv = drivers.filter(function (x) { return String(x.id) === String(val('sdDriver')); })[0];
      if (drv && drv.vehicle && !val('sdVan')) {
        var match = r.vans.filter(function (vn) { return sdVeh(vn) === sdVeh(drv.vehicle); })[0];
        if (match) $('sdVan').value = match;
      }
      remember();
    };
    Array.prototype.forEach.call(box.querySelectorAll('[data-sd-preset]'), function (b) {
      b.onclick = function () {
        var p = SD_REMARK_PRESETS[Number(b.getAttribute('data-sd-preset'))], inp = $('sdRemark');
        var parts = inp.value.split(/\s*[|,;]\s*/).filter(Boolean);
        if (parts.indexOf(p) < 0) parts.push(p);
        inp.value = parts.join(' | ');
        remember();
      };
    });
    Array.prototype.forEach.call(box.querySelectorAll('[data-sd-tab]'), function (b) {
      b.onclick = function () { remember(); ui.tab = b.getAttribute('data-sd-tab'); render(); };
    });
    Array.prototype.forEach.call(box.querySelectorAll('[data-sd-st]'), function (b) {
      b.onclick = function () { remember(); ui.status = b.getAttribute('data-sd-st'); render(); };
    });
    $('sdFilterQ').oninput = debounce(function () { remember(); render(); }, 180);
    $('sdSort').onchange = function () { remember(); render(); };
    $('sdSearch').oninput = debounce(candidates, 150);
    $('sdPull').onclick = function () { pull(false); };
    if ($('sdPeople')) $('sdPeople').onclick = function () { remember(); load(true); };

    if (r.outside) {
      $('oxOpen').onclick = function () {
        remember();
        var list = ids().map(function (id) { return allById[id]; }).filter(Boolean);
        var ov = confirmLockOverride(list, 'Outside Despatch'); if (!ov.ok) return;
        oxSaveDialog(list, day >= today() ? day : today(), function (savedDay) { cacheClear(); reload(savedDay); }, ov.override);
      };
      oxMountPanel($('oxPanel'), r.outside, function () { cacheClear(); reload(day); });
    }
    Array.prototype.forEach.call(box.querySelectorAll('[data-sd-group]'), function (b) {
      b.onclick = function () {
        var k = b.getAttribute('data-sd-group'), list = (groups[k] || []).filter(editable), allOn = list.every(function (o) { return selected[o.id]; });
        list.forEach(function (o) { selected[o.id] = !allOn; });
        Array.prototype.forEach.call(box.querySelectorAll('.sdPick'), function (c) { c.checked = !!selected[c.value]; });
        if (!allOn && ui.tab === 'vehicle' && k && r.vans.indexOf(k) >= 0) {
          $('sdVan').value = k;
          var tid = taggedDriverFor(k, r);
          if (tid && $('sdDriver')) $('sdDriver').value = tid;
        }
        remember(); count();
      };
    });
    $('sdBulkRem').onclick = function () {
      var list = ids().map(function (id) { return allById[id]; }).filter(Boolean);
      if (!list.length) return;
      var ov = confirmLockOverride(list, 'Bulk Remark'); if (!ov.ok) return;
      sdOpenRemarkSheet(list, function () { remember(); load(false); }, { admin_override: ov.override });
    };
    $('sdSave').onclick = function () {
      remember(); var list = ids();
      if (!list.length) return fail(new Error('Orders chunein.'));
      if (!form.date || !form.van) return fail(new Error('Date aur Vehicle chunein.'));
      if (!form.driver) return fail(new Error('Driver chunein (ya vehicle se auto-select karein).'));
      var selOrders = list.map(function (id) { return allById[id]; }).filter(Boolean);
      var ov = confirmLockOverride(selOrders, 'Change Schedule'); if (!ov.ok) return;
      var drv = drivers.filter(function (x) { return String(x.id) === String(form.driver); })[0];
      var per = dps.filter(function (x) { return String(x.id) === String(form.person); })[0];
      var summary = [dmy(form.date), form.van, drv ? 'Driver: ' + drv.name : '', per ? 'Delivery: ' + per.name : '', form.remark ? 'Remark: ' + form.remark : ''].filter(Boolean).join(' • ');
      if (!confirm(list.length + ' orders schedule karein?\n' + summary)) return;
      var b = this; b.disabled = true;
      call('sdSchedule', { ids: list, date: form.date, van: form.van, driver_id: form.driver, person_id: form.person, remark: form.remark, admin_override: ov.override }).then(function (res) {
        cacheClear();
        var who = [res.driver_name, res.person_name].filter(Boolean).join(' / ');
        toast((res.scheduled + res.unchanged) + ' orders scheduled' + (who ? ' • ' + who : ''));
        form.remark = '';
        reload(form.date);
      }).catch(function (e) { b.disabled = false; fail(e); });
    };
    $('sdClear').onclick = function () {
      var list = ids(); if (!list.length) return;
      var selOrders = list.map(function (id) { return allById[id]; }).filter(Boolean);
      var ov = confirmLockOverride(selOrders, 'Clear Plan'); if (!ov.ok) return;
      if (!confirm(list.length + ' orders ka delivery plan clear karein?')) return;
      var b = this; b.disabled = true;
      call('sdUnschedule', { ids: list, admin_override: ov.override }).then(function () { cacheClear(); toast('Plan cleared'); reload(day); }).catch(function (e) { b.disabled = false; fail(e); });
    };
    Array.prototype.forEach.call(box.querySelectorAll('[data-sd-dismiss]'), function (b) {
      b.onclick = function () {
        if (!confirm('Yeh delivery update manually review ho gaya? Order ka status nahi badlega.')) return;
        call('sdDismiss', { id: Number(b.getAttribute('data-sd-dismiss')) }).then(function () { remember(); load(false); }).catch(fail);
      };
    });
  }
  load(false);
}

// ---------------- v71: outside / other despatch
var OX_STATE = { open: 'Day-end update baaki', approval_pending: 'Approval pending', rejected: 'Approval rejected', delivered: 'Delivered' };
Object.assign(SD_LABEL, { outside_despatch: 'Outside despatch recorded', proof_uploaded: 'Proof uploaded', approval_requested: 'Approval requested',
  approval_rejected: 'Approval rejected', outside_cancelled: 'Outside despatch changed / cleared' });
function oxIsApprover() {
  var u = S.user; if (!u) return false;
  return u.role === 'admin' || (Number(u.id) === 16 && String(u.username || '').trim().toLowerCase() === 'pandey');
}
function oxFlat(o) {
  if (o.outside) return o;
  if (!o.ox_id) return { id: Number(o.id), order_no: String(ono(o)), dealer_name: o.dealer_name || o.store_name || '', stage: o.stage,
    date: String(o.plan_delivery_date || ''), scheduled: o.plan_schedule_id ? 1 : 0, outside: null };
  var x = {};
  ['ox_id','ox_mode','ox_vehicle','ox_person','ox_mobile','ox_ref','ox_freight','ox_proof_required','ox_proof','ox_state','ox_by','ox_at',
    'ox_approved_by','ox_approved_at','ox_approval_note','ox_closed_by','ox_closed_at','ox_proof_type'].forEach(function (k) { x[k] = o[k] == null ? '' : o[k]; });
  x.proofs = String(o.ox_proof || '').split(/[\s,]+/).filter(Boolean);
  x.needs_proof = Number(o.ox_proof_required) || ['bus','by hand','self'].indexOf(String(o.ox_mode).toLowerCase()) >= 0 ? 1 : 0;
  return { id: Number(o.id), order_no: String(ono(o)), dealer_name: o.dealer_name || o.store_name || '', stage: o.stage,
    date: String(o.plan_delivery_date || ''), scheduled: 0, outside: x };
}
function oxPayload(list, extra) {
  var ids = [], expected = {};
  list.forEach(function (o) { ids.push(Number(o.id)); expected[String(o.id)] = o.outside ? String(o.outside.ox_id) : ''; });
  return Object.assign({ ids: ids, expected: expected }, extra || {});
}
function oxText(x) {
  return '<b>' + h(x.ox_mode) + '</b>' + (x.ox_vehicle ? ' • ' + h(x.ox_vehicle) : '') + ' • ' + h(x.ox_person) +
    (x.ox_mobile ? ' • <a href="tel:' + h(x.ox_mobile) + '">' + h(x.ox_mobile) + '</a>' : '') +
    (x.ox_ref ? ' • Ref / bilty: ' + h(x.ox_ref) : '') +
    (x.ox_freight !== '' && x.ox_freight != null ? ' • Freight: ₹' + h(x.ox_freight) : '');
}
function oxProofLinks(id, files) {
  return (files || []).map(function (f, i) {
    return '<button type="button" class="sm" style="margin:3px 4px 0 0" data-ox-proof="' + h(id) + ':' + h(f) + '">Proof ' + (i + 1) + '</button>';
  }).join('');
}
document.addEventListener('click', function (e) {
  var b = e.target && e.target.closest ? e.target.closest('[data-ox-proof]') : null;
  if (!b) return;
  var p = b.getAttribute('data-ox-proof').split(':');
  call('oxProof', { order_id: Number(p[0]), file_id: p[1] }).then(function (r) {
    if (r.mime === 'application/pdf') {
      var bytes = atob(r.b64), arr = new Uint8Array(bytes.length);
      for (var i = 0; i < bytes.length; i++) arr[i] = bytes.charCodeAt(i);
      var url = URL.createObjectURL(new Blob([arr], { type: 'application/pdf' }));
      sheet('<h3>Delivery proof</h3><a class="btn primary" target="_blank" rel="noopener" href="' + url + '">Open PDF</a><a class="btn" download="delivery-proof.pdf" href="' + url + '">Download PDF</a>');
    } else {
      sheet('<h3>Delivery proof</h3><img alt="Delivery proof" src="data:' + h(r.mime) + ';base64,' + r.b64 + '" style="width:100%;height:auto">');
    }
  }).catch(fail);
});
function oxOrderCard(o) {
  if (!feat('outside_despatch')) return '';
  var f = oxFlat(o), x = f.outside, out = '';
  if (x) {
    out += '<div class="small" style="margin:8px 0;padding:9px;background:#f7f4f8;border-radius:10px;overflow-wrap:anywhere">' +
      '<div><b>Outside / other despatch</b> • IM Warehouse day-end update</div><div>' + oxText(x) + '</div>' +
      '<div class="muted">Recorded by ' + h(x.ox_by) + ' • ' + h(tm(x.ox_at)) + ' IST</div>' +
      '<div>Status: <b>' + h(OX_STATE[x.ox_state] || x.ox_state) + '</b>' +
      (x.ox_state === 'delivered' ? ' • ' + h(tm(x.ox_closed_at)) + ' IST • by ' + h(x.ox_closed_by) : '') + '</div>' +
      (x.ox_approved_by ? '<div>Approved by ' + h(x.ox_approved_by) + ' • ' + h(tm(x.ox_approved_at)) + ' IST' + (x.ox_approval_note ? ' • ' + h(x.ox_approval_note) : '') + '</div>' :
        x.ox_state === 'rejected' ? '<div class="short">Rejected: ' + h(x.ox_approval_note) + '</div>' : '') +
      ((can('delivery') || oxIsApprover()) ? oxProofLinks(o.id, x.proofs) : x.proofs.length ? '<div>' + x.proofs.length + ' proof file(s)</div>' : '') + '</div>';
  }
  var buttons = '';
  if (['cancelled','merged','delivered'].indexOf(o.stage) < 0 && !o.archived_at) {
    if (can('delivery')) {
      if (!x && o.stage !== 'dispatched') buttons += '<button class="sm" data-ox-order="' + h(o.id) + '" data-ox-do="save">Outside / other despatch</button>';
      if (x) {
        buttons += '<button class="sm primary" data-ox-order="' + h(o.id) + '" data-ox-do="close">Day-end update</button>' +
          (o.stage !== 'dispatched' ? ' <button class="sm" data-ox-order="' + h(o.id) + '" data-ox-do="save">Change outside despatch</button> <button class="sm warn" data-ox-order="' + h(o.id) + '" data-ox-do="clear">Clear outside despatch</button>' : '');
      }
    }
    if (x && x.ox_state === 'approval_pending' && oxIsApprover()) buttons += ' <a class="btn sm primary" href="#/oxa">Review approval</a>';
  }
  if (buttons) out += '<div style="margin:8px 0;line-height:2">' + buttons + '</div>';
  return out;
}
document.addEventListener('click', function (e) {
  var b = e.target && e.target.closest ? e.target.closest('[data-ox-order]') : null;
  if (!b) return;
  var id = Number(b.getAttribute('data-ox-order')), act = b.getAttribute('data-ox-do');
  function done() { cacheClear(); route(); }
  call('order', { id: id }, true).then(function (r) {
    var f = oxFlat(r.order);
    if (act === 'save') return oxSaveDialog([f], f.date && f.date >= today() ? f.date : today(), done);
    if (act === 'close') {
      if (!f.outside) throw new Error('Plan badal gaya hai. Refresh karein.');
      return oxCloseDialog([f], done);
    }
    if (act === 'clear') {
      if (!confirm('Outside despatch clear karein?')) return;
      return call('oxClear', { ids: [id], expected: oxPayload([f]).expected }).then(function () { toast('Plan cleared'); done(); });
    }
  }).catch(fail);
});

function oxLockDialog(d, on) {
  Array.prototype.forEach.call(d.querySelectorAll('button,input,select,textarea'), function (el) {
    if (on) { el.setAttribute('data-ox-was', el.disabled ? '1' : '0'); el.disabled = true; }
    else { el.disabled = el.getAttribute('data-ox-was') === '1'; el.removeAttribute('data-ox-was'); }
  });
}
function oxSaveDialog(list, date, done, adminOverride) {
  if (!list.length) return fail(new Error('Orders chunein.'));
  return call('oxBoard', { date: date || today() }, true).then(function (r) {
    var old = list.length === 1 && list[0].outside ? list[0].outside : null, modes = r.modes;
    var initialDate = date && date >= r.today ? date : (r.today);
    var d = sheet('<style>.oxInput{width:100%;box-sizing:border-box}.oxActions{display:flex;flex-wrap:wrap;gap:8px;margin-top:12px}</style>' +
      '<h3>Outside / other despatch • ' + list.length + ' order(s)</h3><p class="small muted">Yeh orders IM Delivery mein nahi jayenge. Day end par warehouse Delivered / Not delivered karega.</p>' +
      '<div class="grid2"><div><label>Delivery date</label><input class="oxInput" type="date" id="oxDate" min="' + h(r.today) + '" value="' + h(initialDate) + '"></div>' +
      '<div><label>Mode</label><select class="oxInput" id="oxMode"><option value="">Chunein…</option>' + modes.map(function (m) {
        return '<option' + (old && old.ox_mode === m.name ? ' selected' : '') + '>' + h(m.name) + '</option>';
      }).join('') + '</select></div>' +
      '<div><label id="oxVehicleLbl">Vehicle / bike number</label><input class="oxInput" id="oxVehicle" maxlength="40" value="' + h(old ? old.ox_vehicle : '') + '"></div>' +
      '<div><label>Driver / person name</label><input class="oxInput" id="oxPerson" maxlength="80" value="' + h(old ? old.ox_person : '') + '"></div>' +
      '<div><label id="oxMobileLbl">Mobile number</label><input class="oxInput" id="oxMobile" type="tel" inputmode="tel" maxlength="20" value="' + h(old ? old.ox_mobile : '') + '"></div>' +
      '<div><label>Transporter / bilty no (optional)</label><input class="oxInput" id="oxRef" maxlength="80" value="' + h(old ? old.ox_ref : '') + '"></div>' +
      '<div><label>Freight amount per order ₹ (optional)</label><input class="oxInput" id="oxFreight" type="number" min="0" step="0.01" inputmode="decimal" value="' + h(old ? old.ox_freight : '') + '"></div></div>' +
      '<p class="small muted" id="oxHint"></p><p class="small short" id="oxErr"></p>' +
      '<div class="oxActions"><button class="primary" id="oxSaveBtn">Save outside despatch</button></div>');
    function mode() { return modes.filter(function (m) { return m.name === $('oxMode').value; })[0] || null; }
    function hint() {
      var m = mode();
      $('oxVehicleLbl').textContent = 'Vehicle / bike' + (m && m.name === 'Bus' ? ' / bus' : '') + ' number' + (m && !m.vehicle ? ' (optional)' : '');
      $('oxMobileLbl').textContent = 'Mobile number' + (m && !m.mobile ? ' (optional)' : '');
      $('oxHint').textContent = !m ? '' : m.proof ? 'Delivered ke liye bill / bilty / receipt photo ya Pandeyji / Admin ki approval zaroori hai.' : 'Bill / receipt photo optional hai.';
    }
    $('oxMode').onchange = function () {
      var m = mode();
      if (m && m.name === 'Self' && !val('oxPerson')) { $('oxPerson').value = S.user.name || ''; if (!val('oxMobile') && S.user.mobile) $('oxMobile').value = S.user.mobile; }
      hint();
    };
    hint();
    $('oxSaveBtn').onclick = function () {
      var m = mode(), p = { ids: list.map(function (o) { return Number(o.id); }), date: val('oxDate'), mode: val('oxMode'), vehicle: val('oxVehicle'),
        person: val('oxPerson'), mobile: val('oxMobile'), ref: val('oxRef'), freight: val('oxFreight') };
      function err(t) { $('oxErr').textContent = t; }
      if (!p.date || !m) return err('Date aur mode chunein.');
      if (m.vehicle && !p.vehicle) return err('Vehicle / bike / bus number likhein.');
      if (!p.person) return err('Driver / person ka naam likhein.');
      if (m.mobile && !p.mobile) return err('Mobile number likhein.');
      var previous = list.filter(function (o) { return o.scheduled || o.outside; }).length;
      if (previous && !confirm(previous + ' order(s) ka pehle se delivery plan hai. Use outside despatch se badlein?\nPending approval aur pehle ka proof naye plan par nahi jayega.')) return;
      if (adminOverride) p.admin_override = 1;
      oxLockDialog(d, true); $('oxErr').textContent = '';
      call('oxSave', p).then(function (res) {
        d.remove(); cacheClear(); toast((res.saved + res.unchanged) + ' orders • ' + res.mode + ' • IM Delivery mein nahi jayenge'); done(res.date);
      }).catch(function (e) { oxLockDialog(d, false); $('oxErr').textContent = e.message; });
    };
  });
}
function oxReadFile(file) {
  if (file && (file.type === 'application/pdf' || /\.pdf$/i.test(file.name || ''))) {
    if (file.size > 3 * 1024 * 1024) return Promise.reject(new Error('PDF 3 MB se badi hai.'));
    return new Promise(function (ok, bad) {
      var rd = new FileReader(); rd.onerror = function () { bad(new Error('PDF padh nahi paye.')); };
      rd.onload = function () { ok({ mime: 'application/pdf', b64: String(rd.result).split(',')[1] }); };
      rd.readAsDataURL(file);
    });
  }
  return compressImg(file);
}
function oxCloseDialog(list, done) {
  if (!list.length) return fail(new Error('Orders chunein.'));
  return call('oxBoard', { date: today() }, true).then(function (board) {
    var fresh = {}, all = board.orders.concat(board.pending);
    all.forEach(function (o) { fresh[o.id] = o; });
    // Use the server's current proof rules for future dates as well.
    return Promise.all(list.map(function (o) {
      if (fresh[o.id]) return fresh[o.id];
      return call('sdOrder', { id: o.id }, true).then(function (r) { return r.order; });
    })).then(function (current) {
      for (var i = 0; i < list.length; i++) {
        if (!current[i] || !current[i].outside || ['cancelled','merged','delivered'].indexOf(current[i].stage) >= 0 ||
            String(current[i].outside.ox_id) !== String(list[i].outside.ox_id)) throw new Error('Plan ya status badal gaya hai. Refresh karein.');
      }
      oxCloseRender(current, board, done);
    });
  });
}
function oxCloseRender(list, board, done) {
  var needs = list.filter(function (o) { return o.outside.needs_proof && !o.outside.proofs.length; });
  var required = list.some(function (o) { return o.outside.needs_proof; });
  var d = sheet('<h3>Day-end update • ' + list.length + ' order(s)</h3>' +
    '<div class="small" style="max-height:150px;overflow:auto;margin-bottom:8px">' + list.map(function (o) {
      return '<div style="padding:3px 0"><b>' + h(o.dealer_name) + '</b> • ' + h(o.order_no) + ' • ' + h(o.outside.ox_mode) +
        (o.outside.ox_vehicle ? ' ' + h(o.outside.ox_vehicle) : '') + ' • ' + h(OX_STATE[o.outside.ox_state] || '') +
        (o.outside.proofs.length ? ' • ' + o.outside.proofs.length + ' proof' : '') + '</div>';
    }).join('') + '</div>' +
    '<label>Update</label><select id="oxStatus" style="width:100%"><option value="delivered">Delivered</option>' +
    (needs.length && needs.length === list.length ? '<option value="request_approval">Bina photo • Pandeyji / Admin se approval maangein</option>' : '') +
    (needs.length && needs.length === list.length && board.can_approve ? '<option value="approve_now">Approve now and mark Delivered</option>' : '') +
    '<option value="not_delivered">Not delivered • wapas Ready for despatch</option></select>' +
    '<div id="oxDeliverFields"><label>Receiver (optional)</label><input id="oxReceiver" maxlength="80" style="width:100%;box-sizing:border-box">' +
    '<label id="oxProofLbl"></label><div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:4px"><label class="btn sm">📷 Camera<input id="oxCam" type="file" accept="image/*" capture="environment" style="display:none"></label>' +
    '<label class="btn sm">Photo / PDF<input id="oxFiles" type="file" accept="image/jpeg,image/png,image/webp,application/pdf" multiple style="display:none"></label></div>' +
    '<div class="small muted" id="oxFileInfo">' + (list.length > 1 ? 'Upload ki hui file sab ' + list.length + ' selected orders par lagegi.' : '') + '</div></div>' +
    '<div id="oxReasonBox" style="display:none"><label>Not delivered reason</label><input id="oxReason" maxlength="200" list="oxReasons" style="width:100%;box-sizing:border-box"><datalist id="oxReasons"><option value="Dealer closed"><option value="Refused"><option value="Payment pending"><option value="Address nahi mila"><option value="Returned to warehouse"></datalist></div>' +
    '<label>Note (optional)</label><input id="oxNote" maxlength="200" style="width:100%;box-sizing:border-box">' +
    '<p class="small short" id="oxCloseErr"></p><div style="margin-top:12px"><button class="primary" id="oxCloseSave">Save update</button></div>');
  var files = [];
  function addFiles(input) {
    Array.prototype.forEach.call(input.files || [], function (f) { files.push({ file: f, uploaded: false }); });
    input.value = ''; showFiles();
  }
  function showFiles() {
    $('oxFileInfo').innerHTML = files.map(function (f, i) {
      return '<div>' + h(f.file.name) + (f.uploaded ? ' • uploaded' : ' <button type="button" class="sm" data-ox-rm="' + i + '">Remove</button>') + '</div>';
    }).join('') + (list.length > 1 ? '<div>Upload ki hui file sab ' + list.length + ' selected orders par lagegi.</div>' : '');
    Array.prototype.forEach.call(d.querySelectorAll('[data-ox-rm]'), function (b) {
      b.onclick = function () { files.splice(Number(b.getAttribute('data-ox-rm')), 1); showFiles(); };
    });
    updateLabels();
  }
  function updateLabels() {
    $('oxProofLbl').textContent = 'Bill / bilty / receipt' + (needs.length ? ' (required unless approved)' : required ? '' : ' (optional)');
  }
  $('oxCam').onchange = function () { addFiles(this); };
  $('oxFiles').onchange = function () { addFiles(this); };
  function statusChange() {
    var s = val('oxStatus');
    $('oxReasonBox').style.display = s === 'not_delivered' ? '' : 'none';
    $('oxDeliverFields').style.display = s === 'not_delivered' ? 'none' : '';
    $('oxCloseSave').textContent = s === 'delivered' ? 'Mark Delivered (' + list.length + ')' : s === 'not_delivered' ? 'Mark Not delivered (' + list.length + ')' :
      s === 'request_approval' ? 'Send for approval (' + list.length + ')' : 'Approve and mark Delivered (' + list.length + ')';
  }
  $('oxStatus').onchange = statusChange; statusChange(); updateLabels();
  var touched = false;
  d.addEventListener('click', function (e) { if ((e.target === d || e.target.hasAttribute('data-close')) && touched) done(); });
  $('oxCloseSave').onclick = function () {
    var s = val('oxStatus'), p = oxPayload(list, { status: s, note: val('oxNote'), receiver: val('oxReceiver'), reason: val('oxReason') });
    function err(t) { $('oxCloseErr').textContent = t; }
    if (s === 'not_delivered' && !p.reason) return err('Not delivered ka reason likhein.');
    var hasNew = files.length > 0;
    if (s === 'delivered' && needs.length && !hasNew) return err('Bill / bilty / receipt upload karein ya approval maangein.' +
      (needs.length < list.length ? ' Alag-alag modes ke orders ko alag groups mein update karein.' : ''));
    if ((s === 'request_approval' || s === 'approve_now') && hasNew) return err('File chuni hai. Delivered chunein ya file hata dein.');
    if (!confirm($('oxCloseSave').textContent + '?')) return;
    oxLockDialog(d, true); $('oxCloseErr').textContent = '';
    var chain = Promise.resolve();
    if (s === 'delivered') files.forEach(function (f) {
      if (f.uploaded) return;
      chain = chain.then(function () { return oxReadFile(f.file); }).then(function (ph) {
        return call('oxUpload', oxPayload(list, { mime: ph.mime, b64: ph.b64 }), true);
      }).then(function () { f.uploaded = true; touched = true; });
    });
    chain.then(function () { return call('oxClose', p); }).then(function () {
      d.remove(); cacheClear();
      toast(s === 'delivered' || s === 'approve_now' ? list.length + ' order(s) Delivered' : s === 'not_delivered' ? list.length + ' order(s) wapas Ready for despatch' : 'Approval ke liye bhej diya');
      done();
    }).catch(function (e) { oxLockDialog(d, false); showFiles(); $('oxCloseErr').textContent = e.message; });
  };
}

function oxPendingHtml(list) {
  list = list || [];
  if (!list.length) return '';
  return '<div class="oxPending" style="margin:12px 0;padding:10px;border:1px solid #e0b45c;border-radius:10px"><div><b>Delivery approvals pending (' + list.length + ')</b></div>' +
    (oxIsApprover() ? '<div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:6px"><button class="sm primary" data-ox-approve-all>Approve all (' + list.length + ')</button></div>' :
      '<div class="small muted">Pandeyji / Admin ki approval baaki hai.</div>') +
    list.map(function (o) {
      var x = o.outside;
      return '<div class="small" style="border-top:1px solid #eee;padding:8px 0;overflow-wrap:anywhere"><a href="#/o/' + h(o.id) + '"><b>' + h(o.dealer_name) + '</b></a> • ' + h(o.order_no) +
        ' • ' + h(dmy(o.date)) + '<div>' + oxText(x) + '</div><div class="muted">Despatch recorded by ' + h(x.ox_by) + '</div>' +
        (o.blocked ? '<div class="short">' + h(o.blocked) + '</div>' : '') +
        (oxIsApprover() ? '<div style="margin-top:5px;display:flex;gap:8px"><button class="sm primary" data-ox-approve="' + h(o.id) + '">Approve Delivered</button><button class="sm warn" data-ox-reject="' + h(o.id) + '">Reject</button></div>' : '') + '</div>';
    }).join('') + '</div>';
}
function oxBindPending(root, list, done) {
  function decide(orders, decision) {
    if (!orders.length) return;
    var note;
    if (decision === 'reject') {
      note = prompt('Reject karne ka reason:');
      if (note == null) return;
      note = note.trim(); if (!note) return fail(new Error('Reject karne ka reason likhein.'));
    } else {
      note = prompt(orders.length + ' order(s) ko bina photo Delivered approve karein? Note (optional):', '');
      if (note == null) return;
    }
    var buttons = Array.prototype.slice.call(root.querySelectorAll('[data-ox-approve],[data-ox-reject],[data-ox-approve-all]'));
    buttons.forEach(function (b) { b.disabled = true; });
    call('oxDecide', oxPayload(orders, { decision: decision, note: note })).then(function () {
      cacheClear(); toast(decision === 'approve' ? 'Approved • Delivered' : 'Approval rejected'); done();
    }).catch(function (e) { buttons.forEach(function (b) { b.disabled = false; }); fail(e); });
  }
  Array.prototype.forEach.call(root.querySelectorAll('[data-ox-approve],[data-ox-reject]'), function (b) {
    b.onclick = function () {
      var decision = b.hasAttribute('data-ox-approve') ? 'approve' : 'reject';
      var id = Number(b.getAttribute(decision === 'approve' ? 'data-ox-approve' : 'data-ox-reject'));
      decide(list.filter(function (o) { return Number(o.id) === id; }), decision);
    };
  });
  var all = root.querySelector('[data-ox-approve-all]');
  if (all) all.onclick = function () { decide(list, 'approve'); };
}

function oxSettingsDialog(r, done) {
  var modes = r.modes.map(function (m) { return Object.assign({}, m); });
  var d = sheet('<h3>Outside / other despatch modes</h3><p class="small muted">Mode add ya remove karein. Bus, By hand aur Self ke liye proof / approval hamesha zaroori hai. Pehle se recorded orders nahi badlenge.</p>' +
    '<div id="oxModeRows"></div><div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:12px"><button class="sm" id="oxModeAdd">+ Add mode</button><button class="primary" id="oxModeSave">Save modes</button></div><p class="small short" id="oxModeErr"></p>');
  var root = d.querySelector('#oxModeRows');
  function draw() {
    root.innerHTML = modes.map(function (m, i) {
      var fixed = ['Bus','By hand','Self'].indexOf(m.name) >= 0 || ['bus','by hand','self','by bus','by self','hand'].indexOf(String(m.name).trim().toLowerCase()) >= 0;
      return '<div style="border-top:1px solid #eee;padding:8px 0"><div style="display:flex;gap:8px"><input aria-label="Mode name" data-ox-mi="' + i + '" data-ox-mk="name" maxlength="30" value="' + h(m.name) + '" style="flex:1;min-width:0">' +
        '<button class="sm warn" data-ox-mdel="' + i + '">Remove</button></div><div class="small" style="display:flex;flex-wrap:wrap;gap:8px 14px;margin-top:5px">' +
        [['proof','Photo / approval required'],['vehicle','Vehicle number required'],['mobile','Mobile required']].map(function (k) {
          return '<label><input type="checkbox" style="width:auto" data-ox-mi="' + i + '" data-ox-mk="' + k[0] + '"' + (m[k[0]] || (fixed && k[0] === 'proof') ? ' checked' : '') +
            (fixed && k[0] === 'proof' ? ' disabled' : '') + '> ' + k[1] + '</label>';
        }).join('') + '</div></div>';
    }).join('');
    Array.prototype.forEach.call(root.querySelectorAll('[data-ox-mi]'), function (el) {
      el.oninput = el.onchange = function () {
        var m = modes[Number(el.getAttribute('data-ox-mi'))], k = el.getAttribute('data-ox-mk');
        m[k] = el.type === 'checkbox' ? (el.checked ? 1 : 0) : el.value;
      };
    });
    Array.prototype.forEach.call(root.querySelectorAll('[data-ox-mdel]'), function (b) {
      b.onclick = function () { modes.splice(Number(b.getAttribute('data-ox-mdel')), 1); draw(); };
    });
  }
  draw();
  d.querySelector('#oxModeAdd').onclick = function () { modes.push({ name: '', proof: 1, vehicle: 0, mobile: 1 }); draw(); };
  d.querySelector('#oxModeSave').onclick = function () {
    var b = this; b.disabled = true;
    modes.forEach(function (m) { m.name = String(m.name || '').trim(); });
    call('oxSaveModes', { modes: modes }).then(function () { d.remove(); toast('Modes saved'); done(); }).catch(function (e) { b.disabled = false; d.querySelector('#oxModeErr').textContent = e.message; });
  };
}

function oxMountPanel(root, initial, reload) {
  if (!root || !initial) return;
  var r = initial, sel = {};
  function open(o) { return o.outside && ['cancelled','merged','delivered'].indexOf(o.stage) < 0 && o.outside.ox_state !== 'delivered'; }
  function draw() {
    var groups = [];
    r.orders.forEach(function (o) {
      var x = o.outside, k = JSON.stringify([o.date, x.ox_mode, sdVeh(x.ox_vehicle) || x.ox_vehicle, x.ox_person, x.ox_mobile]);
      var g = groups.filter(function (y) { return y.k === k; })[0];
      if (!g) { g = { k: k, list: [] }; groups.push(g); }
      g.list.push(o);
    });
    var html = '<div style="border-top:2px solid #eee;margin-top:14px;padding-top:10px"><h3>Outside / other despatch • day end</h3>' +
      '<div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:6px 0"><input type="date" class="oxDay" aria-label="Outside despatch date" value="' + h(r.date) + '" style="max-width:100%">' +
      (r.date !== r.today ? '<button class="sm oxToday">Today</button>' : '') +
      (r.can_settings ? '<button class="sm oxModes">Edit modes</button>' : '') + '</div>';
    html += oxPendingHtml(r.pending);
    if (!groups.length) html += '<p class="small muted">Is din koi outside despatch nahi hai.</p>';
    groups.forEach(function (g, i) {
      var x = g.list[0].outside, n = g.list.filter(open).length;
      html += '<div style="margin-top:10px;border:1px solid #e5e5e5;border-radius:10px;padding:9px"><div class="small" style="overflow-wrap:anywhere">' + oxText(x) +
        '<div class="muted">' + h(dmy(g.list[0].date)) + (g.list[0].date < r.today && n ? ' • <b class="short">pichhla din</b>' : '') + ' • ' + n + ' open / ' + g.list.length + ' order(s)</div></div>' +
        g.list.map(function (o) {
          return '<div class="small" style="display:flex;gap:9px;align-items:flex-start;border-top:1px solid #eee;padding:7px 0;margin-top:4px;overflow-wrap:anywhere">' +
            (open(o) ? '<input type="checkbox" class="oxPick" value="' + h(o.id) + '" style="width:auto;margin-top:3px"' + (sel[o.id] ? ' checked' : '') + ' aria-label="Select outside order">' : '') +
            '<div style="flex:1;min-width:0"><a href="#/o/' + h(o.id) + '"><b>' + h(o.dealer_name) + '</b></a> <span class="muted">' + h(o.order_no) + '</span><div>' + h(OX_STATE[o.outside.ox_state] || o.outside.ox_state) +
            (o.outside.ox_proof_type ? ' • ' + h(o.outside.ox_proof_type) : '') + (o.blocked && open(o) ? ' • <span class="short">' + h(o.blocked) + '</span>' : '') + '</div>' +
            (o.outside.ox_state === 'rejected' ? '<div class="short">' + h(o.outside.ox_approval_note) + '</div>' : '') + oxProofLinks(o.id, o.outside.proofs) + '</div></div>';
        }).join('') +
        (n ? '<div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:5px"><button class="sm primary" data-ox-bulk="' + i + '">Update whole group (' + n + ')</button><button class="sm" data-ox-select="' + i + '">Select group</button></div>' : '') + '</div>';
    });
    html += '<div style="margin-top:10px"><button class="primary oxUpdate" disabled>Update selected outside orders (0)</button></div></div>';
    root.innerHTML = html;
    function selected() { return r.orders.filter(function (o) { return sel[o.id] && open(o); }); }
    function count() { var n = selected().length, b = root.querySelector('.oxUpdate'); b.disabled = !n; b.textContent = 'Update selected outside orders (' + n + ')'; }
    function changed() { if (root.isConnected) { if (loadedSeparate) loadDay(r.date); } reload(); }
    var loadedSeparate = root.getAttribute('data-ox-separate') === '1';
    function loadDay(day) {
      call('oxBoard', { date: day }, true).then(function (next) { r = next; sel = {}; root.setAttribute('data-ox-separate', '1'); draw(); }).catch(fail);
    }
    root.querySelector('.oxDay').onchange = function () { if (this.value) loadDay(this.value); };
    if (root.querySelector('.oxToday')) root.querySelector('.oxToday').onclick = function () { loadDay(r.today); };
    if (root.querySelector('.oxModes')) root.querySelector('.oxModes').onclick = function () { oxSettingsDialog(r, function () { reload(); }); };
    Array.prototype.forEach.call(root.querySelectorAll('.oxPick'), function (c) { c.onchange = function () { sel[c.value] = c.checked; count(); }; });
    Array.prototype.forEach.call(root.querySelectorAll('[data-ox-bulk]'), function (b) {
      b.onclick = function () { oxCloseDialog(groups[Number(b.getAttribute('data-ox-bulk'))].list.filter(open), changed).catch(fail); };
    });
    Array.prototype.forEach.call(root.querySelectorAll('[data-ox-select]'), function (b) {
      b.onclick = function () {
        var list = groups[Number(b.getAttribute('data-ox-select'))].list.filter(open), on = list.every(function (o) { return sel[o.id]; });
        list.forEach(function (o) { sel[o.id] = !on; });
        Array.prototype.forEach.call(root.querySelectorAll('.oxPick'), function (c) { c.checked = !!sel[c.value]; });
        count();
      };
    });
    root.querySelector('.oxUpdate').onclick = function () { oxCloseDialog(selected(), changed).catch(fail); };
    oxBindPending(root, r.pending, changed);
    count();
  }
  draw();
}
function vOutsideApprovals(v) {
  if (!oxIsApprover() || !feat('outside_despatch')) return go('/q');
  call('oxBoard', { date: today() }, true).then(function (r) {
    v.innerHTML = '<h2>Delivery approvals</h2><div class="card">' + (r.pending.length ? oxPendingHtml(r.pending) : '<p class="muted">Koi delivery approval pending nahi hai.</p>') + '</div>';
    oxBindPending(v, r.pending, function () { vOutsideApprovals(v); });
  }).catch(fail);
}

function sdOrderCard(o) {
  if (!o) return '';
  var out = '';
  out += oxOrderCard(o);
  if (o.plan_schedule_id) out += '<div class="small">' + (o.plan_driver_name ? 'Driver: <b>' + h(o.plan_driver_name) + '</b> • ' : '') + 'Delivery person: <b>' + h(o.plan_person_name) + '</b> (' + h(o.plan_person_login) + ') • scheduled for IM Delivery</div>';
  if (o.plan_remark) out += '<div class="small" style="background:#fff8e1;border-left:3px solid #d97706;padding:2px 7px;margin:3px 0;border-radius:4px;color:#78350f">📋 Delivery instruction: ' + h(o.plan_remark) + '</div>';
  if ((o.dlv_person || o.dlv_driver) && !o.ox_id) {
    var pb = [];
    if (o.dlv_payment_amount !== '' && o.dlv_payment_amount != null) pb.push('₹' + h(o.dlv_payment_amount));
    if (o.dlv_payment_mode) pb.push(h(o.dlv_payment_mode));
    if (o.dlv_cd_deducted !== '' && o.dlv_cd_deducted != null && Number(o.dlv_cd_deducted) > 0) pb.push('CD ₹' + h(o.dlv_cd_deducted));
    out += '<div class="small"><b>IM Delivery:</b> ' + h(tm(o.delivered_at)) + ' IST' + (o.dlv_driver ? ' • Driver: ' + h(o.dlv_driver) : '') + (o.dlv_person ? ' • ' + h(o.dlv_person) : '') + (o.dlv_vehicle ? ' • ' + h(o.dlv_vehicle) : '') + ' • GPS ' + sdMap(o.dlv_lat, o.dlv_lng) +
      (o.dlv_gps_acc !== '' && o.dlv_gps_acc != null ? ' (±' + h(o.dlv_gps_acc) + ' m)' : '') + (o.dlv_receiver ? ' • Receiver: ' + h(o.dlv_receiver) : '') + '</div>';
    if (pb.length) out += '<div class="small" style="color:#1e7e34">💰 Payment: ' + pb.join(' • ') + '</div>';
    if (o.dlv_observation) out += '<div class="small muted">📝 Observation: ' + h(o.dlv_observation) + '</div>';
  }
  if (Number(o.dlv_return_count)) out += '<div class="small short">Returned attempts: ' + h(o.dlv_return_count) + ' • ' + h(tm(o.dlv_return_at)) + ' • ' + h(o.dlv_return_reason) + (o.dlv_observation ? ' • Obs: ' + h(o.dlv_observation) : '') + '</div>';
  if ((can('delivery') || (feat('outside_despatch') && oxIsApprover())) && feat('scheduled_delivery')) out += (out || o.stage === 'packed' || o.stage === 'dispatched' || o.stage === 'delivered' ?
    '<details data-sd-order="' + h(o.id) + '"><summary class="small">Order to delivery history</summary><div class="sdHist small muted">Loading…</div></details>' : '');
  return out;
}
document.addEventListener('toggle', function (e) {
  var el = e.target;
  if (!el || !el.matches || !el.matches('details[data-sd-order]') || !el.open) return;
  var id = Number(el.getAttribute('data-sd-order')), box = el.querySelector('.sdHist');
  call('sdOrder', { id: id }, true).then(function (r) {
    if (!r.records.length) { box.innerHTML = 'IM Delivery se abhi koi update nahi aaya.'; return; }
    box.innerHTML = r.records.map(function (x) {
      if (String(x.despatch_id || '').indexOf('OX-') === 0) {
        return '<div style="border-top:1px solid #eee;padding:6px 0;overflow-wrap:anywhere"><b>' + h(SD_LABEL[x.status] || x.status) + '</b> • ' + h(tm(x.event_at)) + ' IST' +
          '<div>Order ' + h(x.order_no) + (x.invoice_no ? ' • Invoice ' + h(x.invoice_no) : '') + ' • ' + h(x.dealer_name) + '</div>' +
          '<div>' + h(dmy(x.scheduled_date)) + ' • ' + h(x.delivery_mode) + (x.vehicle ? ' • ' + h(x.vehicle) : '') + ' • ' + h(x.person_name) +
          (x.person_mobile ? ' • ' + h(x.person_mobile) : '') + (x.delivery_ref ? ' • Ref / bilty: ' + h(x.delivery_ref) : '') +
          (x.freight !== '' && x.freight != null ? ' • Freight: ₹' + h(x.freight) : '') + '</div>' +
          '<div>By ' + h(x.recorded_by) + (x.receiver ? ' • Receiver ' + h(x.receiver) : '') + (x.reason ? ' • ' + h(x.reason) : '') + (x.note ? ' • ' + h(x.note) : '') + '</div>' +
          (x.approved_by ? '<div>' + (x.approval_status === 'rejected' ? 'Rejected by ' : 'Approved by ') + h(x.approved_by) + ' • ' + h(tm(x.approved_at)) + ' IST</div>' :
            x.approval_status ? '<div>Approval: ' + h(x.approval_status) + '</div>' : '') +
          oxProofLinks(id, String(x.proof_files || '').split(/[\s,]+/).filter(Boolean)) + '</div>';
      }
      return '<div style="border-top:1px solid #eee;padding:6px 0"><b>' + h(SD_LABEL[x.status] || x.status) + '</b> • ' + h(tm(x.event_at)) + ' IST' +
        '<div>Order ' + h(x.order_no) + (x.invoice_no ? ' • Invoice ' + h(x.invoice_no) : '') + ' • ' + h(x.dealer_name) + '</div>' +
        '<div>Scheduled ' + h(dmy(x.scheduled_date)) + ' • ' + h(x.vehicle) + ' • ' + h(x.person_name) + ' (' + h(x.person_login) + ')</div>' +
        '<div>GPS ' + sdMap(x.gps_lat, x.gps_lng) + (x.driver_name ? ' • Driver ' + h(x.driver_name) : '') + (x.receiver ? ' • Receiver ' + h(x.receiver) : '') + (x.reason ? ' • ' + h(x.reason) : '') + '</div>' +
        (x.remark ? '<div>📋 Instruction: ' + h(x.remark) + '</div>' : '') +
        ((x.payment_amount !== '' && x.payment_amount != null) || x.payment_mode || (x.cd_deducted !== '' && x.cd_deducted != null) ? '<div>💰 Payment: ' + (x.payment_amount !== '' && x.payment_amount != null ? '₹' + h(x.payment_amount) : '-') + (x.payment_mode ? ' • ' + h(x.payment_mode) : '') + (x.cd_deducted !== '' && x.cd_deducted != null && Number(x.cd_deducted) > 0 ? ' • CD ₹' + h(x.cd_deducted) : '') + '</div>' : '') +
        (x.observation ? '<div>📝 Observation: ' + h(x.observation) + '</div>' : '') +
        (x.result !== 'applied' ? '<div class="short">' + h(x.result) + ': ' + h(x.result_note) + '</div>' : '') + '</div>';
    }).join('');
  }).catch(function (err) { box.textContent = err.message; });
}, true);

function planCard(o) {
  if (!o || (o.stage === 'cancelled' && !o.plan_delivery_date)) return '';
  var vans = (S.m.van_plan && S.m.van_plan.vans) || ['DL1LAP-0938', 'DL1LZ-6422'];
  var canEdit = can('routes') && o.stage !== 'dispatched' && o.stage !== 'delivered';
  return '<div class="card"><h3>Van / delivery plan</h3>' +
    '<div class="small">Plan date: <b>' + h(dmy(o.plan_delivery_date) || '-') + '</b> • Van: <b>' + h(o.plan_van || '-') + '</b> • Mode: ' + h(o.plan_mode || '-') +
    (o.plan_option ? ' • Option ' + h(o.plan_option) : '') + (Number(o.plan_realtime) ? ' • <span class="pill">Real-time</span>' : '') + (formatBoxes(o) ? ' • ' + h(formatBoxes(o)) : '') + planBadge(o) + '</div>' +
    sdOrderCard(o) +
    '<div class="small muted">Area match: ' + h(o.plan_area || o.area || '-') + (o.plan_at ? ' • set ' + tm(o.plan_at) + ' ' + h(o.plan_by) : '') + '</div>' +
    (canEdit ? '<details style="margin-top:8px"><summary><b>Override / clear</b></summary><div class="grid2"><div><label>Delivery date</label><input type="date" id="pdd" value="' + h(o.plan_delivery_date || '') + '"></div><div><label>Van</label><select id="pdv"><option value="">-</option>' + vans.map(function (x) { return '<option' + (o.plan_van === x ? ' selected' : '') + '>' + h(x) + '</option>'; }).join('') + '</select></div><div><label>Mode</label><select id="pdm"><option value="van"' + (o.plan_mode === 'van' ? ' selected' : '') + '>van</option><option value="hand"' + (o.plan_mode === 'hand' ? ' selected' : '') + '>hand</option><option value="courier"' + (o.plan_mode === 'courier' ? ' selected' : '') + '>courier</option></select></div></div><div class="row" style="margin-top:8px"><button class="primary" id="pov">Save override</button><button class="warn" id="pcl">Clear override (auto recompute)</button></div></details>' : '') + '</div>';
}

// "Done by": users of that role + staff names of that role + Other (free text)
// All active users + staff names (us role wale pehle), dropdown mein "Naam (Role)".
function peopleAll(r) {
  var seen = {}, out = [], users = S.m.users || [], staff = S.m.staff || [], prim = (hasInterchange() && PC_ROLES.indexOf(r) >= 0) ? PC_ROLES : [r], logins = {};
  users.forEach(function (x) { logins[nameKey(x.name)] = 1; });
  var inP = function (x) { return prim.indexOf(x.role) >= 0; };
  /* v59: picker / checker / packer logins first, then their staff names, then everybody else; a staff name that also has a login appears once (as the login) */
  users.filter(inP).concat(staff.filter(function (x) { return inP(x) && !logins[nameKey(x.name)]; }), users.filter(function (x) { return !inP(x); }), staff.filter(function (x) { return !inP(x) && !logins[nameKey(x.name)]; }))
    .forEach(function (x) { if (x.name && !seen[x.name]) { seen[x.name] = 1; out.push({ name: x.name, role: (S.m.roles || {})[x.role] || x.role || '' }); } });
  return out;
}
function peopleFor(r) { return S.m.users.concat(S.m.staff || []).filter(function (x) { return x.role === r; }).map(function (x) { return x.name; }); }
function whoSel(id, r, cur, label) {
  var pa = peopleAll(r), ps = pa.map(function (x) { return x.name; }), other = cur && ps.indexOf(cur) < 0;
  return '<label>' + label + '</label><select id="' + id + '" onchange="document.getElementById(\'' + id + '_o\').classList.toggle(\'hidden\',this.value!==\'__o\')"><option value="">-</option>' +
    pa.map(function (x) { return '<option value="' + h(x.name) + '"' + (x.name === cur ? ' selected' : '') + '>' + h(x.name) + (x.role ? ' (' + h(x.role) + ')' : '') + '</option>'; }).join('') + '<option value="__o"' + (other ? ' selected' : '') + '>Other name...</option></select>' +
    '<input id="' + id + '_o" class="' + (other ? '' : 'hidden') + '" placeholder="Naam likhein" value="' + h(other ? cur : '') + '" style="margin-top:6px">';
}
function whoVal(id) { var v = val(id); return v === '__o' ? val(id + '_o') : v; }
var STEP_ROLE = { punch: ['biller', 'punch_name'], pick: ['picker', 'picker_name'], check: ['checker', 'checker_name'], bill: ['biller', 'biller_name'], pack: ['packer', 'packer_name'], dispatch: ['dispatch', 'dispatch_name'], deliver: ['dispatch', 'deliver_name'] };
function delForm(o) {
  o = o || {};
  return '<div class="grid2"><div><label>Delivery mode</label><select id="dm">' + S.m.delivery_modes.map(function (x) { return '<option' + (o.delivery_mode === x ? ' selected' : '') + '>' + x + '</option>'; }).join('') + '</select></div>' +
    '<div><label>Vehicle</label><select id="vh"><option value="">-</option>' + S.m.vehicles.map(function (x) { return '<option' + (o.vehicle === x.number ? ' selected' : '') + '>' + h(x.number) + '</option>'; }).join('') + '</select></div>' +
    '<div><label>Payment mode</label><select id="pm">' + S.m.payment_modes.map(function (x) { return '<option' + (o.payment_mode === x ? ' selected' : '') + '>' + x + '</option>'; }).join('') + '</select></div>' +
    '<div><label>Dispatch date</label><input id="dd" type="date" value="' + h(o.dispatch_date || today()) + '"></div></div><label>Ref (courier AWB / porter / note)</label><input id="dr" value="' + h(o.delivery_ref) + '">';
}
function delData(ids) { return { ids: ids, delivery_mode: val('dm'), vehicle: val('vh'), payment_mode: val('pm'), dispatch_date: val('dd'), delivery_ref: val('dr') }; }

// ---------------- delivery allocation (bulk)
function vDisp(v) {
  call('orders', { all: 1 }).then(function (list) {
    var open = list.filter(function (o) { return (o.stage === 'billed' || o.stage === 'packed') && !Number(o.hold); });
    var un = open.filter(function (o) { return !o.delivery_mode; }), al = open.filter(function (o) { return o.delivery_mode; });
    var groups = {}; un.forEach(function (o) { var k = (o.area || 'No area') + (o.route ? ' • ' + o.route : ''); (groups[k] = groups[k] || []).push(o); });
    v.innerHTML = '<div class="row"><h2>Delivery allocation</h2><a class="btn sm" href="#/kal">🚐 Kal delivery</a></div><div class="card"><h3>Bill ho chuke, delivery baaki (' + un.length + ')</h3>' + Object.keys(groups).sort().map(function (k) {
      return '<div class="small muted" style="margin-top:8px"><b>' + h(k) + '</b> (' + groups[k].length + ')</div>' + groups[k].map(function (o) { return '<label class="chk"><input type="checkbox" class="sel" value="' + o.id + '"><span><b>' + h(o.track_no || '#' + o.id) + '</b> ' + h(o.dealer_name) + ' • ' + h(o.invoice_no) + ' • ' + pcs(o.billed_qty || o.pcs) + ' • ' + h(stageLbl(o.stage)) + (formatBoxes(o) ? ' • ' + h(formatBoxes(o)) : '') + '</span></label>'; }).join('');
    }).join('') + (un.length ? delForm() + '<button class="primary big" id="go" style="margin-top:10px">Selected ko allocate karein</button>' : '<p class="muted">Sab allocate ho gaye.</p>') + '</div>' +
      '<div class="card"><h3>Allocated, dispatch baaki (' + al.length + ')</h3>' + al.map(function (o) { return card(o); }).join('') + '</div>';
    if ($('go')) $('go').onclick = function () { var ids = Array.prototype.map.call(document.querySelectorAll('.sel:checked'), function (i) { return Number(i.value); }); if (!ids.length) return toast('Orders chunein', 'err'); call('delivery', delData(ids)).then(function () { toast(ids.length + ' allocated'); vDisp(v); }).catch(fail); };
  }).catch(fail);
}

// ---------------- clusters
function vClusters(v) {
  call('clusters').then(function (cl) {
    var lastZ = null;
    v.innerHTML = '<div class="row"><h2>Cluster view (pending)</h2><button class="sm" id="ex">CSV</button></div><p class="small muted">Zone, phir area, phir route. Ek jagah ke unbilled / unallocated orders saath bill aur dispatch karein.</p>' + cl.map(function (c, i) {
      var zh = c.zone !== lastZ ? '<h3 style="margin-top:14px">Zone: ' + h(c.zone) + ' (' + cl.filter(function (x) { return x.zone === c.zone; }).reduce(function (a, x) { return a + x.orders; }, 0) + ' orders)</h3>' : ''; lastZ = c.zone;
      return zh + '<div class="card"><div class="row"><b>' + h(c.key) + '</b><span style="flex:0" class="pill">' + c.orders + ' orders</span></div><div class="small muted">' + (c.route ? 'Route: ' + h(c.route) + ' • ' : '') + c.dealers + ' dealers • ' + pcs(c.pcs) + ' • unbilled ' + c.unbilled + (c.held ? ' • <span class="short">hold ' + c.held + '</span>' : '') + '</div><div class="small">' + c.ids.map(function (id, j) { return '<a href="#/o/' + id + '">' + h((c.trk || [])[j] || '#' + id) + '</a>'; }).join(' ') + '</div></div>';
    }).join('');
    $('ex').onclick = function () { csv(cl.map(function (c) { return { zone: c.zone, area: c.area || c.key, route: c.route, orders: c.orders, dealers: c.dealers, pcs: c.pcs, unbilled: c.unbilled, hold: c.held, order_ids: c.ids.join(' '), tracking_nos: (c.trk || []).join(' ') }; }), 'clusters'); };
  }).catch(fail);
}

// ---------------- billing import
var FIELDS = [['invoice_no', 'Invoice no *'], ['bill_date', 'Bill date *'], ['dealer', 'Dealer / party name *'], ['order_ref', 'Order ref (optional)'], ['qty', 'Qty'], ['value', 'Value / amount'], ['row_type', 'Type / Status (Pending likha ho to row pending)'], ['pending_qty', 'Pending qty (optional)'], ['item', 'Item / Brand (pending ke liye, optional)'], ['brand', 'Brand (brandwise mapping, optional)']];
var TEMPLATE_MAP = { invoice_no: 'Invoice No', bill_date: 'Invoice Date', dealer: 'Dealer / Party Name', order_ref: 'Order Ref', qty: 'Qty', value: 'Value', row_type: 'Type', pending_qty: 'Pending Qty', item: 'Item', brand: 'Brand' };
var GUESS = { invoice_no: /inv.*(no|num)|bill.*no|voucher|document.*no|^trx|transaction.*number/i, bill_date: /date/i, dealer: /party|customer|dealer|bill.?to|account.*name/i, order_ref: /order|ref|po/i, qty: /^(?!.*pend).*(qty|quantity)/i, value: /amount|value|total|net/i, row_type: /^(type|status|row.?type|entry.?type|voucher.?type)$/i, pending_qty: /pend.*(qty|quantity|pcs)|^pending$/i, item: /^(item|style|article|product|sku)/i, brand: /^(brand|brand.?name|company|division|item.?group)$/i };
function loadXlsx() { if (window.XLSX) return Promise.resolve(); return new Promise(function (res, rej) { var s = document.createElement('script'); s.src = 'https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js'; s.onload = res; s.onerror = function () { rej(new Error('XLSX reader load nahi hua. CSV try karein.')); }; document.head.appendChild(s); }); }
function parseCsv(text) {
  var rows = [], row = [], f = '', q = false, i, ch; text = String(text).replace(/^\uFEFF/, '');
  for (i = 0; i < text.length; i++) { ch = text[i];
    if (q) { if (ch === '"') { if (text[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += ch; }
    else if (ch === '"') q = true; else if (ch === ',') { row.push(f); f = ''; } else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; row.push(f); rows.push(row); row = []; f = ''; } else f += ch; }
  if (f !== '' || row.length) { row.push(f); rows.push(row); }
  rows = rows.filter(function (r) { return r.some(function (x) { return String(x).trim() !== ''; }); }); if (!rows.length) return [];
  var head = rows[0].map(function (x) { return String(x).trim(); });
  return rows.slice(1).map(function (r) { var o = {}; head.forEach(function (k, j) { o[k] = r[j] == null ? '' : r[j]; }); return o; });
}
function readFile(file) {
  if (/\.xlsx?$/i.test(file.name)) return loadXlsx().then(function () { return file.arrayBuffer(); }).then(function (b) { var wb = XLSX.read(b, { type: 'array', cellDates: true }), ws = wb.Sheets[wb.SheetNames[0]]; return XLSX.utils.sheet_to_json(ws, { defval: '', raw: false, dateNF: 'yyyy-mm-dd' }); });
  return file.text().then(parseCsv);
}
/** v53: fetch the Excel reader in the background when an import screen opens, so choosing a file does not wait for the CDN. */
function warmXlsx() { try { var f = function () { loadXlsx().catch(function () {}); }; if (window.requestIdleCallback) requestIdleCallback(f, { timeout: 3000 }); else setTimeout(f, 800); } catch (e) {} }
function vBills(v) {
  warmXlsx();
  v.innerHTML = '<h2>Daily billing import (Fusion ERP)</h2><div class="card"><p class="small"><a href="Billing_Import_Template.xlsx" download>⬇ Download template (XLSX)</a> : template ke columns apne aap map ho jaate hain. EXAMPLE rows skip hoti hain. Pending: Type column mein "Pending" likhein (Pending Qty, Item optional), wo bill nahi, dealer ke sabse naye order par pending banegi.</p><label>CSV ya XLSX file</label><input type="file" id="f" accept=".csv,.xlsx,.xls"><div id="mapper"></div></div><div id="br"></div><div class="card"><div class="row"><h3>Unmatched bills</h3><button class="sm" id="rl">Refresh</button></div><div id="um"></div></div>';
  $('f').onchange = function () {
    var file = this.files[0]; if (!file) return;
    readFile(file).then(function (rows) {
      if (!rows.length) throw new Error('File khali hai');
      var cols = Object.keys(rows[0]), saved = S.m.bill_map || {};
      $('mapper').innerHTML = '<p class="small muted">' + rows.length + ' rows. Columns match karein (yaad rakha jayega):</p>' + FIELDS.map(function (fd) {
        var pre = cols.indexOf(TEMPLATE_MAP[fd[0]]) >= 0 ? TEMPLATE_MAP[fd[0]] : cols.indexOf(saved[fd[0]]) >= 0 ? saved[fd[0]] : (cols.filter(function (c) { return GUESS[fd[0]].test(c); })[0] || '');
        return '<label>' + fd[1] + '</label><select id="m_' + fd[0] + '"><option value="">(none)</option>' + cols.map(function (c) { return '<option' + (c === pre ? ' selected' : '') + '>' + h(c) + '</option>'; }).join('') + '</select>';
      }).join('') + '<button class="primary big" id="imp" style="margin-top:12px">' + (hasBillFifo() ? 'Match dekhein (FIFO)' : 'Import + match') + '</button>';
      $('imp').onclick = function () {
        var map = {}; FIELDS.forEach(function (fd) { map[fd[0]] = val('m_' + fd[0]); });
        if (!map.invoice_no || !map.dealer || !map.bill_date) return toast('Invoice, date aur dealer column zaroori', 'err');
        var bills = mapBillRows(rows, map), pend = mapPendingRows(rows, map);
        if (pend.length && !hasBillPending()) { toast(pend.length + ' Pending rows skip hui (backend purana hai, Code_v52 paste karein).', 'err'); pend = []; }
        if (!bills.length && !pend.length) return toast('Koi bill ya pending row nahi mili', 'err');
        if (hasBillFifo()) return billReview(map, bills, pend); /* v50b: review screen first (v54: + pending rows) */
        call('importBills', { map: map, rows: bills }).then(function (r) { S.m.bill_map = map; toast('Matched ' + r.matched + ', unmatched ' + r.unmatched + ', duplicate skip ' + r.skipped_duplicates); loadUm(); }).catch(fail);
      };
    }).catch(fail);
  };
  $('rl').onclick = loadUm; loadUm();
}
function num(v) { var n = Number(String(v == null ? '' : v).replace(/[,₹\s]|Rs\.?/gi, '')); return isFinite(n) ? n : 0; }
function pad2(n) { return (n < 10 ? '0' : '') + n; }
function anyDate(v) {
  var s = String(v || '').trim(), m, MON = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
  if ((m = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(s))) return m[1] + '-' + pad2(+m[2]) + '-' + pad2(+m[3]);
  if ((m = /^(\d{1,2})[-\/. ]([A-Za-z]{3})[A-Za-z]*[-\/. ](\d{2,4})/.exec(s)) && MON[m[2].toLowerCase()]) return (m[3].length === 2 ? '20' + m[3] : m[3]) + '-' + pad2(MON[m[2].toLowerCase()]) + '-' + pad2(+m[1]);
  if ((m = /^(\d{1,2})[-\/.](\d{1,2})[-\/.](\d{2,4})/.exec(s))) return (m[3].length === 2 ? '20' + m[3] : m[3]) + '-' + pad2(+m[2]) + '-' + pad2(+m[1]);
  return s;
}
/** v57: brand of a bill row from the Brand column, else detected in the Item text (TRYLO / TRILO..., C9, OS, or another known brand word). */
function brandFromText(t) {
  var x = String(t == null ? '' : t).toUpperCase(); if (!x.trim()) return '';
  if (/(TRYLO|TRILO|TRAYLO|TRYLLO|TRYELO|TRAILO)/.test(x.replace(/[^A-Z]/g, ''))) return 'TRYLO';
  var w = x.split(/[^A-Z0-9]+/).filter(Boolean);
  for (var i = 0; i < BRANDS.length; i++) if (w.indexOf(BRANDS[i]) >= 0) return BRANDS[i];
  return '';
}
function billRowBrand(r, map) {
  if (map.brand) { var v = String(r[map.brand] == null ? '' : r[map.brand]).trim(); if (v) return brandFromText(v) || qBrandKey(v); }
  return map.item ? brandFromText(r[map.item]) : '';
}
function mapBillRows(rows, map) {
  var by = {}, out = [];
  rows.forEach(function (r) { var inv = String(r[map.invoice_no] == null ? '' : r[map.invoice_no]).trim(); if (!inv || /^EXAMPLE/i.test(inv) || isPendingRow(r, map)) return; var b = by[inv]; /* v54: pending rows are not bills */
    if (!b) { b = by[inv] = { invoice_no: inv, bill_date: anyDate(r[map.bill_date]), dealer: String(r[map.dealer] || '').trim(), order_ref: map.order_ref ? String(r[map.order_ref] || '').trim() : '', qty: 0, value: 0 }; out.push(b); }
    b.qty += map.qty ? num(r[map.qty]) : 0; b.value += map.value ? num(r[map.value]) : 0;
    var bk = billRowBrand(r, map); if (bk) { b.brand_qty = b.brand_qty || {}; b.brand_qty[bk] = (b.brand_qty[bk] || 0) + (map.qty ? num(r[map.qty]) : 0); } });
  out.forEach(function (b) { if (b.brand_qty) { b.brands = Object.keys(b.brand_qty).sort(); b.brand = b.brands.join('+'); } }); /* v57 brandwise mapping */
  return out;
}
function loadUm() {
  Promise.all([call('unmatchedBills'), call('orders', { all: 1 })]).then(function (r) {
    var um = r[0], open = r[1].filter(function (o) { return hasMultiInv() ? o.stage !== 'cancelled' : !o.invoice_no && o.stage !== 'dispatched'; }); /* v50: billed orders can take another invoice */
    var host = $('um'); if (!host) return; // user left Billing before this slow load finished
    host.innerHTML = um.length ? um.map(function (b) {
      return '<div class="card"><b>' + h(b.invoice_no) + '</b> • ' + h(dmy(b.bill_date)) + ' • ' + h(b.dealer) + ' • ' + pcs(b.qty) + '<div class="row" style="margin-top:6px"><select class="lk" data-id="' + b.id + '"><option value="">Order chunein</option>' + open.map(function (o) { return '<option value="' + o.id + '">' + h(o.track_no || '#' + o.id) + ' ' + h(o.dealer_name) + ' (' + h(dmy(o.order_date)) + ')' + (o.invoice_no ? ' • Inv ' + h(o.invoice_no) + ' + naya invoice' : '') + '</option>'; }).join('') + '</select><button class="sm primary" data-link="' + b.id + '">Link</button><button class="sm" data-ign="' + b.id + '">Ignore</button></div></div>';
    }).join('') : '<p class="muted">Sab bills match ho gaye.</p>';
    Array.prototype.forEach.call(document.querySelectorAll('[data-link]'), function (bt) { bt.onclick = function () { var s = document.querySelector('.lk[data-id="' + bt.dataset.link + '"]'); if (!s.value) return toast('Order chunein', 'err'); call('linkBill', { bill_id: Number(bt.dataset.link), order_id: Number(s.value) }).then(function () { toast('Linked'); loadUm(); }).catch(fail); }; });
    Array.prototype.forEach.call(document.querySelectorAll('[data-ign]'), function (bt) { bt.onclick = function () { call('ignoreBill', { bill_id: Number(bt.dataset.ign) }).then(loadUm).catch(fail); }; });
  }).catch(fail);
}

/* v50b: ERP bill import review (FIFO). Needs backend bill_fifo (Code_v48b): previewBills -> 3 sections (Pakke match / Shayad / Unmapped), user edits, importBills {links}.
 * Older backend: the old one-click "Import + match". */
function hasBillFifo() { return !!(S.m && S.m.features && S.m.features.bill_fifo); }
function hasBillPending() { return !!(S.m && S.m.features && S.m.features.bill_pending); } /* v54: ERP pending rows (backend Code_v52) */
var BR = null;
function brLite(o) { return { id: o.id, track_no: o.track_no || '', dealer_name: o.dealer_name || o.store_name || '', order_date: String(o.order_date || o.created_at || '').slice(0, 10), pcs: o.picked_qty !== '' && o.picked_qty != null && Number(o.picked_qty) > 0 ? Number(o.picked_qty) : (o.ordered_qty !== '' && o.ordered_qty != null ? Number(o.ordered_qty) : ''), stage: o.stage, invoice_no: o.invoice_no || '' }; }
function brLabel(o) { return (o.track_no || '#' + o.id) + ' ' + o.dealer_name + ' (' + dmy(o.order_date) + (o.pcs !== '' && o.pcs != null ? ', ' + o.pcs + ' pcs' : '') + (o.invoice_no ? ', Inv ' + o.invoice_no : '') + ') #' + o.id; }
function brBillLine(b) { return '<b>' + h(b.invoice_no) + '</b> • ' + h(dmy(b.bill_date)) + ' • ' + h(b.dealer) + (b.brand ? ' • <span class="pill">' + h(b.brand) + '</span>' : '') + (Number(b.qty) ? ' • ' + pcs(b.qty) : '') + (Number(b.value) ? ' • ' + inr(b.value) : ''); }
function brOther(inv, show, cls) { return '<input class="' + (cls || 'br_oth') + '" data-inv="' + h(inv) + '" list="br_dl" placeholder="Track no / dealer likh kar order chunein" style="margin-top:6px;width:100%' + (show ? '' : ';display:none') + '">'; }
function brCands(x) { return (x.candidates || []).filter(function (c) { return BR.orders[c.order_id]; }); }
function brCard(x, grp, compact) {
  var b = x.bill, inv = h(b.invoice_no), cs = brCands(x), why = (x.reasons || []).join(' • ');
  var head = '<div class="card br" data-inv="' + inv + '" data-grp="' + grp + '"' + (x.group ? ' data-g="' + h(x.group) + '"' : '') + '><div>' + brBillLine(b) + '</div>';
  if (grp === 'obvious') {
    if (!cs.some(function (c) { return c.order_id === x.order_id; }) && BR.orders[x.order_id]) cs.unshift({ order_id: x.order_id, reasons: x.reasons });
    return head + (compact ? '' : '<div class="small muted" style="margin:4px 0">✅ ' + h(why) + '</div>') + '<select class="br_sel" data-inv="' + inv + '" data-def="' + x.order_id + '" style="width:100%;margin-top:4px">' + cs.map(function (c) { return '<option value="' + c.order_id + '"' + (c.order_id === x.order_id ? ' selected' : '') + '>' + h(brLabel(BR.orders[c.order_id])) + (c.order_id === x.order_id ? '' : ' : ' + h((c.reasons || []).slice(0, 2).join(', '))) + '</option>'; }).join('') + '<option value="__o">Doosra order chunein...</option><option value="">Unlink (Unmapped mein rakhein)</option></select>' + brOther(b.invoice_no, false) + '</div>';
  }
  if (grp === 'unsure') {
    var nm = 'br_r_' + b.invoice_no;
    return head + (compact ? '' : '<div class="small" style="margin:4px 0;color:#a15c00">🤔 ' + h(why) + '</div>') + cs.map(function (c, i) { var o = BR.orders[c.order_id];
      return '<label class="br_opt" style="display:flex;gap:8px;align-items:flex-start;margin:6px 0;font-weight:normal"><input type="radio" name="' + h(nm) + '" value="' + c.order_id + '" data-inv="' + inv + '" style="width:auto;margin-top:3px"><span><b>' + (i + 1) + '.</b> ' + h(brLabel(o)) + (c.group ? ' <span class="small" style="background:#e1ecff;padding:0 4px;border-radius:4px">48h group</span>' : '') + (c.fifo ? ' <span class="small" style="background:#e7f0ff;padding:0 4px;border-radius:4px">FIFO</span>' : '') + (c.extra ? ' <span class="small" style="background:#fff2d6;padding:0 4px;border-radius:4px">doosra invoice</span>' : '') + (compact && c.group ? '' : '<br><span class="small muted">' + h((c.reasons || []).join(' • ')) + '</span>') + '</span></label>'; }).join('')
      + '<label style="display:flex;gap:8px;margin:6px 0;font-weight:normal"><input type="radio" name="' + h(nm) + '" value="__o" data-inv="' + inv + '" style="width:auto">Doosra order</label><label style="display:flex;gap:8px;margin:6px 0;font-weight:normal"><input type="radio" name="' + h(nm) + '" value="" data-inv="' + inv + '" checked style="width:auto">Koi nahi (Unmapped mein rakhein)</label>' + brOther(b.invoice_no, false) + '</div>';
  }
  return head + '<div class="small muted" style="margin:4px 0">❓ ' + h(why) + '</div>' + brOther(b.invoice_no, true) + '</div>';
}
/** v54: 48 h group = bills sharing x.group (one order). Shown together with a group header and one-tap edit. */
function brGroup(mem, grp) {
  var oid = mem[0].candidates[0].order_id, o = BR.orders[oid]; if (!o) return mem.map(function (x) { return brCard(x, grp); }).join('');
  var r = mem[0].reasons || [];
  return '<div class="card brg" data-g="' + h(mem[0].group) + '" data-oid="' + oid + '" style="border-left:4px solid #3b6fd4"><b>🔗 48 ghante group: ' + mem.length + ' bills, ek order</b><div class="small" style="margin:2px 0">' + h(brLabel(o)) + '</div><div class="small ' + (grp === 'obvious' ? 'muted' : '') + '" style="' + (grp === 'obvious' ? '' : 'color:#a15c00;') + 'margin-bottom:4px">' + (grp === 'obvious' ? '✅ ' : '🤔 ') + h(r.slice(0, 3).join(' • ')) + '</div>'
    + mem.map(function (x) { return brCard(x, grp, true); }).join('')
    + (grp === 'obvious' ? '<div class="row" style="margin-top:6px;gap:6px;align-items:center"><span class="small">Poora group:</span><select class="br_gsel" style="flex:1"><option value="' + oid + '">Is order par</option><option value="">Sab unlink</option></select></div>' : '<button class="sm br_gall" data-oid="' + oid + '" style="margin-top:6px">Sabhi bills is order par</button>') + '</div>';
}
function brSection(list, grp) {
  var seen = {}, out = '';
  list.forEach(function (x) { if (!x.group) { out += brCard(x, grp); return; } if (seen[x.group]) return; seen[x.group] = 1; out += brGroup(list.filter(function (y) { return y.group === x.group; }), grp); });
  return out;
}
function brChoice(card) {
  var inv = card.dataset.inv, grp = card.dataset.grp, v = '', oth = card.querySelector('.br_oth'), how = '';
  if (grp === 'obvious') { var s = card.querySelector('.br_sel'); v = s.value; how = v === s.dataset.def ? (card.dataset.how || 'fifo') : 'edited'; }
  else if (grp === 'unsure') { var r = card.querySelector('input[type=radio]:checked'); v = r ? r.value : ''; how = 'picked'; }
  else v = '__o';
  if (v === '__o') { var t = oth.value.trim(); if (!t) return { inv: inv, id: 0 }; var id = BR.byLabel[t]; return id ? { inv: inv, id: id, how: 'manual' } : { inv: inv, id: 0, bad: 1 }; }
  return { inv: inv, id: Number(v) || 0, how: how };
}
/* ---- v54: Pending rows (ERP dealer pending, not bills) ---- */
function brPendCard(x, kind, i) {
  var r = x.row, cs = brCands(x), act = x.action, def = kind === 'matched' ? x.order_id : '';
  var bad = { same: 'pehle se same saved', older: 'saved wala naya hai (ye purani row)', update: 'qty update hogi' + (x.existing_qty ? ' (abhi ' + x.existing_qty + ')' : ''), 'new': 'naya pending' }[act] || '';
  return '<div class="card brp" data-pi="' + i + '" data-kind="' + kind + '"><div><b>' + h(r.dealer) + '</b>' + (r.item ? ' • ' + h(r.item) : '') + ' • <b>' + pcs(r.qty) + '</b> pending' + (r.as_of ? ' • ' + h(dmy(r.as_of)) : '') + '</div><div class="small ' + (kind === 'matched' ? 'muted' : '') + '" style="margin:4px 0;' + (kind === 'matched' ? '' : 'color:#a15c00') + '">' + (kind === 'matched' ? '⏳ ' : '🤔 ') + h((x.reasons || []).join(' • ')) + (bad ? ' • <b>' + h(bad) + '</b>' : '') + '</div>'
    + '<select class="brp_sel" style="width:100%">' + cs.map(function (c) { return '<option value="' + c.order_id + '"' + (c.order_id === def ? ' selected' : '') + '>' + h(brLabel(BR.orders[c.order_id])) + ' : ' + h((c.reasons || []).slice(0, 2).join(', ')) + '</option>'; }).join('') + '<option value="__o">Doosra order chunein...</option><option value=""' + (def ? '' : ' selected') + '>Save mat karo (skip)</option></select>' + brOther(r.dealer + '|' + i, false, 'brp_oth') + '</div>';
}
function brPendChoice(card) {
  var p = BR.pend[Number(card.dataset.pi)], s = card.querySelector('.brp_sel'), v = s.value, oth = card.querySelector('.brp_oth');
  if (v === '__o') { var t = oth.value.trim(); if (!t) return { p: p, id: 0 }; var id = BR.byLabel[t]; return id ? { p: p, id: id } : { p: p, id: 0, bad: 1 }; }
  return { p: p, id: Number(v) || 0 };
}
function brCount() {
  var cards = document.querySelectorAll('#br .br'), nl = 0, bad = 0, np = 0;
  Array.prototype.forEach.call(cards, function (c) { var ch = brChoice(c); c.querySelector('.br_oth').style.borderColor = ch.bad ? '#d33' : ''; if (ch.id) nl++; if (ch.bad) bad++; });
  Array.prototype.forEach.call(document.querySelectorAll('#br .brp'), function (c) { var ch = brPendChoice(c); c.querySelector('.brp_oth').style.borderColor = ch.bad ? '#d33' : ''; if (ch.id && ch.p.x.action !== 'same' && ch.p.x.action !== 'older') np++; if (ch.bad) bad++; });
  var bt = $('br_save'); if (bt) bt.textContent = 'Save: ' + nl + ' link, ' + (cards.length - nl) + ' unmapped' + (BR.pend.length ? ', ' + np + ' pending' : '') + (bad ? ' (' + bad + ' galat order)' : '');
}
function brRender(r, all) {
  var host = $('br'); if (!host) return;
  BR.orders = r.orders || {}; BR.byLabel = {}; BR.pend = [];
  all.filter(function (o) { return o.stage !== 'cancelled' && o.stage !== 'merged'; }).forEach(function (o) { var l = brLite(o); if (!BR.orders[o.id]) BR.orders[o.id] = l; BR.byLabel[brLabel(BR.orders[o.id])] = o.id; });
  var sec = function (title, sub, list, grp) { return '<h3 style="margin-top:14px">' + title + ' (' + list.length + ')</h3><p class="small muted">' + sub + '</p>' + (list.length ? brSection(list, grp) : '<p class="muted small">Koi nahi.</p>'); };
  var pp = r.pending, pendHtml = '';
  if (pp) {
    var pl = [];
    ['matched', 'unsure', 'unmapped'].forEach(function (k) { (pp[k] || []).forEach(function (x) { pl.push({ x: x, kind: k }); }); });
    BR.pend = pl.map(function (e) { return { x: e.x, kind: e.kind, row: e.x.row }; });
    pendHtml = '<h3 style="margin-top:14px">⏳ Pending (' + pl.length + ')</h3><p class="small muted">ERP file ke Pending rows bill nahi hain. Har pending dealer ke sabse naye order par save hogi (order detail mein dikhegi). Order badal sakte hain ya skip karein.</p>' + pl.map(function (e, i) { return brPendCard(e.x, e.kind, i); }).join('');
  }
  host.innerHTML = '<div class="card"><h3>Bills match review</h3><p class="small">' + (r.obvious.length + r.unsure.length + r.unmapped.length) + ' naye bills' + (pp ? ', ' + BR.pend.length + ' pending rows' : '') + (r.duplicates ? ' • ' + r.duplicates + ' pehle se import (skip)' : '') + '. Order date se FIFO: dealer ka sabse purana open order pehle. Order ke 48 ghante (2 din) ke andar ek dealer ke kai bills ek hi order se jure dikhte hain. Kuch bhi badal sakte hain, phir Save dabayein.</p>'
    + sec('✅ Pakke match (FIFO / 48h)', 'Apne aap link. Galat lage to order badlein ya Unlink karein.', r.obvious, 'obvious')
    + sec('🤔 Shayad (confirm karein)', 'Pakka nahi. Sahi order chunein, ya Unmapped chhod dein.', r.unsure, 'unsure')
    + sec('❓ Unmapped', 'Koi order nahi mila. Chahein to order likh kar link karein (billed order par doosra invoice bhi ban sakta hai), warna baad mein Unmatched list se.', r.unmapped, 'unmapped')
    + pendHtml
    + '<datalist id="br_dl">' + Object.keys(BR.byLabel).map(function (l) { return '<option value="' + h(l) + '">'; }).join('') + '</datalist>'
    + '<div class="row" style="margin-top:12px;gap:8px"><button class="primary big" id="br_save" style="flex:1">Save</button><button class="sm" id="br_cancel">Cancel</button></div></div>';
  r.obvious.forEach(function (x) { var c = host.querySelector('.br[data-inv="' + CSS.escape(String(x.bill.invoice_no)) + '"]'); if (c) c.dataset.how = x.how || 'fifo'; });
  Array.prototype.forEach.call(host.querySelectorAll('.br_sel'), function (s) { s.onchange = function () { s.parentNode.querySelector('.br_oth').style.display = s.value === '__o' ? '' : 'none'; brCount(); }; });
  Array.prototype.forEach.call(host.querySelectorAll('.br_gsel'), function (g) { g.onchange = function () { Array.prototype.forEach.call(g.closest('.brg').querySelectorAll('.br_sel'), function (s) { s.value = g.value; s.parentNode.querySelector('.br_oth').style.display = 'none'; }); brCount(); }; });
  Array.prototype.forEach.call(host.querySelectorAll('.br_gall'), function (bt) { bt.onclick = function () { Array.prototype.forEach.call(bt.closest('.brg').querySelectorAll('input[type=radio]'), function (rd) { if (rd.value === bt.dataset.oid) rd.checked = true; }); brCount(); }; });
  Array.prototype.forEach.call(host.querySelectorAll('.br input[type=radio]'), function (rd) { rd.onchange = function () { rd.closest('.br').querySelector('.br_oth').style.display = rd.value === '__o' ? '' : 'none'; brCount(); }; });
  Array.prototype.forEach.call(host.querySelectorAll('.brp_sel'), function (s) { s.onchange = function () { s.parentNode.querySelector('.brp_oth').style.display = s.value === '__o' ? '' : 'none'; brCount(); }; });
  Array.prototype.forEach.call(host.querySelectorAll('.br_oth,.brp_oth'), function (i) { i.oninput = brCount; i.onchange = brCount; });
  $('br_cancel').onclick = function () { BR = null; host.innerHTML = ''; };
  $('br_save').onclick = function () {
    var links = [], pend = [], bad = 0;
    Array.prototype.forEach.call(host.querySelectorAll('.br'), function (c) { var ch = brChoice(c); if (ch.bad) bad++; links.push({ invoice_no: ch.inv, order_id: ch.id || '', how: ch.how || '' }); });
    Array.prototype.forEach.call(host.querySelectorAll('.brp'), function (c) { var ch = brPendChoice(c); if (ch.bad) bad++; if (ch.id) pend.push({ dealer: ch.p.row.dealer, item: ch.p.row.item || '', qty: ch.p.row.qty, as_of: ch.p.row.as_of || '', order_ref: ch.p.row.order_ref || '', order_id: ch.id }); });
    if (bad) return toast(bad + ' jagah order galat likha hai. List se chunein ya khali karein.', 'err');
    var pay = { map: BR.map, rows: BR.rows, links: links }; if (BR.pend.length) pay.pending = pend;
    call('importBills', pay).then(function (x) { S.m.bill_map = BR.map; BR = null; host.innerHTML = ''; var pc = x.pending; toast('Saved: ' + x.matched + ' link, ' + x.unmatched + ' unmapped' + (x.skipped_duplicates ? ', duplicate skip ' + x.skipped_duplicates : '') + (pc ? ' • Pending: ' + pc['new'] + ' naya, ' + pc.update + ' update, ' + pc.same + ' same' : '')); loadUm(); }).catch(fail);
  };
  brCount(); host.scrollIntoView({ behavior: 'smooth', block: 'start' });
}
function billReview(map, bills, pend) {
  BR = { map: map, rows: bills, pend: [] };
  var pay = { rows: bills }; if (pend && pend.length) pay.pending = pend;
  Promise.all([call('previewBills', pay), call('orders', { all: 1 })]).then(function (r) { if (BR) brRender(r[0], r[1] || []); }).catch(fail);
}
/** v54: "Pending" marker rows. Pending if the Type / Status cell says pending, or the Invoice no cell is blank / "Pending" and a Pending qty is given. Summed per dealer + item + order ref. */
function isPendingRow(r, map) {
  var t = map.row_type ? String(r[map.row_type] == null ? '' : r[map.row_type]) : '', inv = String(r[map.invoice_no] == null ? '' : r[map.invoice_no]).trim();
  if (/pend/i.test(t)) return true;
  if (/^pend/i.test(inv)) return true;
  return !inv && !!map.pending_qty && num(r[map.pending_qty]) > 0;
}
function mapPendingRows(rows, map) {
  var by = {}, out = [];
  rows.forEach(function (r) {
    if (!isPendingRow(r, map)) return; var d = String(r[map.dealer] || '').trim(); if (!d || /^EXAMPLE/i.test(String(r[map.invoice_no] || ''))) return;
    var item = map.item ? String(r[map.item] || '').trim() : '', ref = map.order_ref ? String(r[map.order_ref] || '').trim() : '', k = d.toLowerCase() + '|' + item.toLowerCase() + '|' + ref.toLowerCase();
    var q = map.pending_qty && String(r[map.pending_qty] == null ? '' : r[map.pending_qty]).trim() !== '' ? num(r[map.pending_qty]) : (map.qty ? num(r[map.qty]) : 0);
    var e = by[k]; if (!e) { e = by[k] = { dealer: d, item: item, qty: 0, as_of: map.bill_date ? anyDate(r[map.bill_date]) : '', order_ref: ref }; out.push(e); }
    e.qty += q; var dt = map.bill_date ? anyDate(r[map.bill_date]) : ''; if (dt > e.as_of) e.as_of = dt;
  });
  return out;
}

/* v50: several invoices per order in the Bill step (order page + bulk forward). Needs backend multi_invoice (Code_v48); older backend = one invoice box as before. */
function hasMultiInv() { return !!(S.m && S.m.features && S.m.features.multi_invoice); }
/** Invoices of an order: server list (v48) else invoice_no split on comma. */
function invListOf(o) {
  if (o && o.invoices && o.invoices.length) return o.invoices;
  var nos = String((o && o.invoice_no) || '').split(/\s*[,;]\s*/).filter(function (x) { return !!x; });
  return nos.map(function (n) { return { invoice_no: n, qty: nos.length === 1 ? o.billed_qty : '', value: nos.length === 1 ? o.billed_value : '' }; });
}
/** "S-201 (15 pcs, Rs 3,000), S-202 (...)" for 2+ invoices, else the old "Inv X". */
function invSummary(o) {
  var l = invListOf(o); if (l.length < 2) return 'Inv ' + h(o.invoice_no);
  return '<b>' + l.length + ' invoices</b>: ' + l.map(function (r) { var bits = []; if (r.qty !== '' && r.qty != null) bits.push(pcs(r.qty)); if (r.value !== '' && r.value != null && Number(r.value)) bits.push(inr(r.value)); return h(r.invoice_no) + (bits.length ? ' (' + bits.join(', ') + ')' : ''); }).join(', ');
}
var INV_GRID = 'display:grid;grid-template-columns:minmax(0,1.5fr) minmax(0,.8fr) minmax(0,1fr) 40px;gap:6px;align-items:center';
function invRowHtml(r, ph) {
  r = r || {};
  return '<div class="invr" style="' + INV_GRID + ';margin-top:4px"><input class="inv_no" placeholder="' + h(ph || 'Invoice no') + '" value="' + h(r.invoice_no || '') + '">' +
    '<input class="inv_q" type="number" min="0" inputmode="numeric" placeholder="Pcs" value="' + h(r.qty == null ? '' : r.qty) + '">' +
    '<input class="inv_v" inputmode="decimal" placeholder="Rs" value="' + h(r.value == null || r.value === '' || (!Number(r.value) && !r.invoice_no) ? '' : r.value) + '">' +
    '<button type="button" class="sm" data-invrm title="Row hatayein" style="padding:6px 0;color:#c0392b">✖</button></div>';
}
/** v62: grey out + disable the invoice inputs while "bina invoice" is ticked. ids = element ids of the editors / plain inputs. */
function setNoInvUi(on, ids) {
  ids.forEach(function (id) { var e = $(id); if (!e) return; if (e.tagName === 'INPUT') { e.disabled = on; } else { Array.prototype.forEach.call(e.querySelectorAll('input,button'), function (x) { x.disabled = on; }); e.style.opacity = on ? '.4' : ''; } });
}
/** Invoice rows editor. target = picked pcs (warn when the invoice total differs). ph = placeholder of the first invoice box. */
function invEditorHtml(id, rows, target, ph) {
  rows = rows && rows.length ? rows : [{}];
  return '<div class="invbox" id="' + id + '" data-target="' + h(target == null ? '' : target) + '" data-ph="' + h(ph || '') + '">' +
    '<div class="small muted" style="' + INV_GRID + '"><span>Invoice no (optional)</span><span>Qty (pcs)</span><span>Value (Rs)</span><span></span></div>' +
    '<div class="invrows">' + rows.map(function (r, i) { return invRowHtml(r, i ? '' : ph); }).join('') + '</div>' +
    '<button type="button" class="sm" data-invadd style="margin-top:6px">+ Invoice add</button><div class="small invtot" style="margin-top:4px"></div></div>';
}
function invRead(box) {
  return Array.prototype.map.call(box.querySelectorAll('.invr'), function (r) { return { invoice_no: r.querySelector('.inv_no').value.trim(), qty: r.querySelector('.inv_q').value.trim(), value: r.querySelector('.inv_v').value.trim() }; })
    .filter(function (r) { return r.invoice_no || r.qty !== '' || r.value !== ''; });
}
function invTotals(rows) {
  var anyQ = rows.some(function (r) { return r.qty !== ''; }), anyV = rows.some(function (r) { return r.value !== ''; });
  return { n: rows.length, anyQ: anyQ, anyV: anyV, q: rows.reduce(function (a, r) { return a + (Number(r.qty) || 0); }, 0), v: rows.reduce(function (a, r) { return a + (Number(String(r.value).replace(/[,₹\s]/g, '')) || 0); }, 0) };
}
/** '' when ok, else a Hinglish error. */
function invCheck(rows) {
  if (!rows.length) return 'Invoice no daalein';
  if (rows.some(function (r) { return !r.invoice_no; })) return 'Har invoice row mein invoice no daalein';
  var seen = {}, dup = ''; rows.forEach(function (r) { var k = r.invoice_no.toUpperCase().replace(/\s+/g, ' '); if (seen[k]) dup = r.invoice_no; seen[k] = 1; });
  if (dup) return 'Invoice ' + dup + ' do baar likha hai';
  if (rows.some(function (r) { return r.qty !== '' && !(Number(r.qty) >= 0); })) return 'Invoice qty galat hai';
  if (rows.some(function (r) { return r.value !== '' && !(Number(String(r.value).replace(/[,₹\s]/g, '')) >= 0); })) return 'Invoice value galat hai';
  if (rows.length > 30) return 'Ek order par 30 se zyada invoice nahi';
  return '';
}
function bindInvEditor(box) {
  if (!box) return;
  var target = box.dataset.target === '' ? null : Number(box.dataset.target);
  function tot() {
    var t = invTotals(invRead(box)), warn = t.anyQ && target != null && isFinite(target) && t.q !== target;
    box.querySelector('.invtot').innerHTML = t.n ? 'Total: <b>' + t.n + ' invoice' + (t.n > 1 ? 's' : '') + '</b>' + (t.anyQ ? ' • <b>' + pcs(t.q) + '</b>' : '') + (t.anyV ? ' • <b>' + inr(t.v) + '</b>' : '') +
      (warn ? ' <span class="short">⚠ Total ' + t.q + ' pcs, picked ' + target + ' pcs se alag hai</span>' : '') : '<span class="muted">Abhi koi invoice nahi</span>';
  }
  function wire() {
    Array.prototype.forEach.call(box.querySelectorAll('[data-invrm]'), function (b) { b.onclick = function () { var rs = box.querySelectorAll('.invr'); if (rs.length > 1) b.parentNode.remove(); else Array.prototype.forEach.call(b.parentNode.querySelectorAll('input'), function (i) { i.value = ''; }); tot(); }; });
    Array.prototype.forEach.call(box.querySelectorAll('input'), function (i) { i.oninput = tot; });
  }
  box.querySelector('[data-invadd]').onclick = function () {
    var wrap = document.createElement('div'); wrap.innerHTML = invRowHtml({}); var row = wrap.firstChild; box.querySelector('.invrows').appendChild(row); wire(); tot(); row.querySelector('.inv_no').focus();
  };
  wire(); tot();
}

// ---------------- new / edit manual order
var BRANDS = ['TRYLO', 'C9', 'OS'];

// ---------------- Karwa Marketing Store orders (order photo at create, pending page at billing)
var STORE_SRC = 'Karwa Marketing Store';
var STORE_FALLBACK = ['Kamla Nagar', 'Rohini City Centre', 'V3S', 'Burari', 'Mahagun Mall Ghaziabad', 'Elan Epic Gurgaon', 'Pacific Mall Anand Vihar', 'Mukherjee Nagar', 'H&S Mall Boulevard Walk Greater Noida West'];
var PHOTO_KINDS = [['order', 'Order photo'], ['pending', 'Pending page'], ['exec', 'Execution page']];
var PHOTO_CREATE_KINDS = [['order', 'Order photo']];
function isStore(o) { return o && o.source === STORE_SRC; }
function storeList() { return (S.m && S.m.stores) || STORE_FALLBACK; }
function storeOf(o) { return o.store_name || o.dealer_name; }
function photoOf(o) { return (o && o.photos) || { order: photoIdList(o && o.photo_order_id).length, pending: photoIdList(o && o.photo_pending_id).length, exec: photoIdList(o && o.photo_exec_id).length }; }
function storeIsBilled(o) { return !!(o && (o.invoice_no || o.billed_at || ['billed', 'packed', 'dispatched'].indexOf(o.stage) >= 0)); }
/** Missing required photos: order photo always, pending page after bill. Exec is never required. */
function storePhotoMissing(o) {
  var ph = photoOf(o), miss = [];
  if (!ph.order) miss.push('order');
  if (storeIsBilled(o) && !ph.pending) miss.push('pending');
  return miss;
}
function photoShowKinds(o) {
  var ph = photoOf(o);
  return PHOTO_KINDS.filter(function (k) {
    if (k[0] === 'order') return true;
    if (k[0] === 'pending') return storeIsBilled(o) || !!ph.pending;
    return !!ph[k[0]];
  });
}
function photoFlags(o) {
  var ph = photoOf(o);
  return photoShowKinds(o).map(function (k) { return ph[k[0]] ? '<span class="pill" style="background:#e6f4ea;color:#1e7e34">✔ ' + k[1] + (ph[k[0]] > 1 ? ' (' + ph[k[0]] + ' pages)' : '') + '</span>' : '<span class="pill" style="background:#fdecea;color:#c0392b">✖ ' + k[1] + ' nahi</span>'; }).join(' ');
}
function canEditStorePhoto(k, have) {
  if (k === 'order') return canNew();
  if (k === 'exec') return canNew() && !!(have && have.exec);
  return canNew() || ['admin', 'warehouse_manager', 'biller'].indexOf(role()) >= 0;
}
/** Resize to max edge 1600px, JPEG q 0.7. Resolves {mime, b64, url}. */
function compressImg(file) {
  return new Promise(function (ok, bad) {
    if (!file || !/^image\//.test(file.type)) return bad(new Error('Sirf photo chunein.'));
    var rd = new FileReader(); rd.onerror = function () { bad(new Error('Photo padh nahi paye.')); };
    rd.onload = function () {
      var im = new Image(); im.onerror = function () { bad(new Error('Photo khul nahi rahi, doosri chunein.')); };
      im.onload = function () {
        var sc = Math.min(1, 1600 / Math.max(im.width, im.height)), c = document.createElement('canvas'); c.width = Math.round(im.width * sc); c.height = Math.round(im.height * sc);
        var x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(im, 0, 0, c.width, c.height);
        var url = c.toDataURL('image/jpeg', 0.7); ok({ mime: 'image/jpeg', b64: url.split(',')[1], url: url });
      };
      im.src = rd.result;
    };
    rd.readAsDataURL(file);
  });
}
/* v49: multi-page store photos (camera one by one, or several photos / PDF at once). Pages keep their order; preview, move and remove before upload. */
function hasPhotoPages() { return !!(S.m && S.m.features && S.m.features.photo_pages); }
function hasStoreMulti() { return !!(S.m && S.m.features && S.m.features.store_multi); }
function photoIdList(v) { return String(v == null ? '' : v).split(/[\s,]+/).filter(function (x) { return !!x; }); }
var PAGE_MAX = 20, PDF_MAX_B64 = 4 * 1024 * 1024;
/** Rough PDF page count from the raw bytes (/Type /Page objects). 0 = unknown. */
function pdfPageCount(b64) { try { var m = atob(b64).match(/\/Type\s*\/Page(?![a-z])/g); return m ? m.length : 0; } catch (e) { return 0; } }
/** One picked file -> page {mime, b64, url, name, kb, pdf, pages}. Photos are shrunk (1600px JPEG); PDFs go as they are (max 3 MB). */
function readPage(file) {
  if (file && file.type === 'application/pdf' || /\.pdf$/i.test(file && file.name || '')) {
    if (!hasPhotoPages()) return Promise.reject(new Error('PDF ke liye server update (Code_v47) chahiye. Abhi photo lagayein.'));
    return new Promise(function (ok, bad) {
      var rd = new FileReader(); rd.onerror = function () { bad(new Error('PDF padh nahi paye.')); };
      rd.onload = function () { var b64 = String(rd.result).split(',')[1] || ''; if (b64.length > PDF_MAX_B64) return bad(new Error(file.name + ': PDF 3 MB se badi hai. Chhoti PDF ya photos lagayein.')); ok({ mime: 'application/pdf', b64: b64, url: '', name: file.name, kb: Math.round(b64.length * 0.75 / 1024), pdf: 1, pages: pdfPageCount(b64) }); };
      rd.readAsDataURL(file);
    });
  }
  return compressImg(file).then(function (p) { p.name = file.name; p.kb = Math.round(p.b64.length * 0.75 / 1024); return p; });
}
/** Page picker per photo kind. have = { kind: existing id list }. Old server (no photo_pages): one photo per kind, like before. */
function photoInputs(have, kinds) {
  var multi = hasPhotoPages();
  return (kinds || PHOTO_CREATE_KINDS).map(function (k) {
    var n = have ? photoIdList(have[k[0]]).length : 0;
    return '<div class="card" style="margin:6px 0"><label><b>' + k[1] + '</b>' + (n ? ' <span class="small" style="color:#1e7e34">(' + n + ' page lagi hui' + (multi ? ', nayi pages aakhir mein jud jayengi' : ', nayi chunein to badal jayegi') + ')</span>' : ' *') + '</label>' +
      '<div style="display:flex;gap:6px;flex-wrap:wrap;margin:4px 0"><label class="btn sm" style="white-space:nowrap">📷 Camera' + (multi ? ' (ek ek page)' : '') + '<input type="file" accept="image/*" capture="environment" data-ph="' + k[0] + '" style="display:none"></label>' +
      '<label class="btn sm" style="white-space:nowrap">🖼️ ' + (multi ? 'Photos / PDF (kai pages)' : 'Photo chunein') + '<input type="file" accept="' + (multi ? 'image/*,application/pdf' : 'image/*') + '"' + (multi ? ' multiple' : '') + ' data-ph="' + k[0] + '" style="display:none"></label></div>' +
      '<div class="small muted" id="phs_' + k[0] + '"></div><div id="pgl_' + k[0] + '" data-pgl="' + k[0] + '"></div></div>';
  }).join('');
}
function pageListHtml(k, list) {
  return list.map(function (p, i) {
    return '<div class="pgi" style="display:inline-block;margin:4px 6px 4px 0;text-align:center;vertical-align:top;width:124px">' +
      (p.pdf ? '<div style="width:110px;height:132px;border:1px solid var(--line);border-radius:8px;display:flex;flex-direction:column;align-items:center;justify-content:center;background:#fafafa"><span style="font-size:30px">📄</span><span class="small"><b>PDF</b>' + (p.pages ? ' · ' + p.pages + ' pg' : '') + '</span></div>'
        : '<img src="' + p.url + '" style="width:110px;height:132px;object-fit:cover;border:1px solid var(--line);border-radius:8px">') +
      '<div class="small"><b>Page ' + (i + 1) + '</b> · ' + p.kb + ' KB</div><div style="display:flex;gap:3px;justify-content:center;flex-wrap:nowrap">' +
      '<button class="sm" style="padding:4px 9px;font-size:13px;min-width:0" data-pgm="' + k + ':' + i + ':-1"' + (i ? '' : ' disabled') + ' title="Pehle">◀</button>' +
      '<button class="sm" style="padding:4px 9px;font-size:13px;min-width:0" data-pgm="' + k + ':' + i + ':1"' + (i < list.length - 1 ? '' : ' disabled') + ' title="Baad mein">▶</button>' +
      '<button class="sm" style="padding:4px 9px;font-size:13px;min-width:0;color:#c0392b" data-pgx="' + k + ':' + i + '" title="Hatayein">✖</button></div></div>';
  }).join('');
}
function bindPhotoInputs(store) {
  function draw(k) {
    var list = store[k] || [], el = $('pgl_' + k); if (!el) return;
    el.innerHTML = pageListHtml(k, list);
    $('phs_' + k).textContent = list.length ? list.length + ' page ready (' + list.reduce(function (a, p) { return a + p.kb; }, 0) + ' KB). Order theek karne ke liye ◀ ▶ dabayein.' : '';
    Array.prototype.forEach.call(el.querySelectorAll('[data-pgm]'), function (b) { b.onclick = function (e) { e.preventDefault(); var x = b.dataset.pgm.split(':'), i = Number(x[1]), j = i + Number(x[2]), l = store[x[0]]; var t = l[i]; l[i] = l[j]; l[j] = t; draw(x[0]); }; });
    Array.prototype.forEach.call(el.querySelectorAll('[data-pgx]'), function (b) { b.onclick = function (e) { e.preventDefault(); var x = b.dataset.pgx.split(':'); store[x[0]].splice(Number(x[1]), 1); if (!store[x[0]].length) delete store[x[0]]; draw(x[0]); }; });
  }
  Array.prototype.forEach.call(document.querySelectorAll('[data-ph]'), function (inp) {
    inp.onchange = function () {
      var k = inp.dataset.ph, files = Array.prototype.slice.call(inp.files || []); inp.value = ''; if (!files.length) return;
      var multi = hasPhotoPages();
      if (!multi) { files = files.slice(0, 1); delete store[k]; }
      var room = PAGE_MAX - (store[k] || []).length;
      if (files.length > room) { toast('Ek type mein max ' + PAGE_MAX + ' pages. Pehle ' + room + ' hi liye.', 'err'); files = files.slice(0, Math.max(0, room)); }
      $('phs_' + k).textContent = files.length + ' page taiyaar kar rahe hain...';
      files.reduce(function (p, f) { return p.then(function () { return readPage(f).then(function (pg) { (store[k] = store[k] || []).push(pg); }).catch(function (e) { toast(e.message, 'err'); }); }); }, Promise.resolve()).then(function () { draw(k); });
    };
  });
}
/** Upload pages of one kind to one or more orders (multi-store entry shares the same Drive file). replace: first page replaces old pages. Returns failed page numbers. */
function uploadPages(ids, kind, list, replace) {
  var bad = [];
  if (!hasPhotoPages()) return ids.reduce(function (p, id) { return p.then(function () { return uploadPhoto(id, kind, list[0]).catch(function () { bad.push(1); }); }); }, Promise.resolve()).then(function () { return bad; });
  return list.reduce(function (p, pg, i) { return p.then(function () { return call('uploadStorePhoto', { order_ids: ids, order_id: ids[0], kind: kind, mime: pg.mime, b64: pg.b64, append: replace && i === 0 ? 0 : 1, page: i + 1 }).catch(function () { bad.push(i + 1); }); }); }, Promise.resolve()).then(function () { return bad; });
}
function uploadPhoto(id, kind, ph) { return call('uploadStorePhoto', { order_id: id, kind: kind, mime: ph.mime, b64: ph.b64 }); }
/** Upload all picked pages (kind -> list). ids = one order id or a list. Returns kinds that had a failed page (order stays saved). */
function uploadAll(ids, store) {
  ids = [].concat(ids); var bad = [];
  return Object.keys(store).reduce(function (p, k) { return p.then(function () { return uploadPages(ids, k, store[k] || [], false).then(function (b) { if (b.length) bad.push(k); }); }); }, Promise.resolve()).then(function () { return bad; });
}
function kindLbl(k) { var x = PHOTO_KINDS.filter(function (x) { return x[0] === k; })[0]; return x ? x[1] : k; }
/** Full-screen page viewer with Pichla / Agla. PDFs open inline (iframe) with a Kholein link. */
function openPageViewer(o, k, i, n) {
  var ids = photoIdList(o[{ order: 'photo_order_id', pending: 'photo_pending_id', exec: 'photo_exec_id' }[k]]);
  call('getStorePhoto', { order_id: o.id, kind: k, page: i, file_id: ids[i] || '' }).then(function (r) {
    var tot = r.pages || n || 1, pg = r.page != null ? r.page : i, isPdf = /pdf/.test(r.mime), url = '';
    if (isPdf) { var bin = atob(r.b64), arr = new Uint8Array(bin.length); for (var j = 0; j < bin.length; j++) arr[j] = bin.charCodeAt(j); url = URL.createObjectURL(new Blob([arr], { type: 'application/pdf' })); }
    var d = sheet('<h3>' + kindLbl(k) + (tot > 1 ? ' · Page ' + (pg + 1) + ' / ' + tot : '') + '</h3>' +
      (tot > 1 ? '<div class="row" style="gap:6px;margin-bottom:6px"><button class="sm" data-pvn="-1"' + (pg ? '' : ' disabled') + '>◀ Pichla</button><button class="sm" data-pvn="1"' + (pg < tot - 1 ? '' : ' disabled') + '>Agla ▶</button></div>' : '') +
      (isPdf ? '<iframe src="' + url + '" style="width:100%;height:70vh;border:1px solid var(--line)"></iframe><a class="btn sm" href="' + url + '" target="_blank" download="' + h((o.track_no || o.order_no || o.id) + '_' + k + '_p' + (pg + 1)) + '.pdf">📄 PDF kholein / download</a>'
        : '<img src="data:' + h(r.mime) + ';base64,' + r.b64 + '" style="width:100%;height:auto">'));
    Array.prototype.forEach.call(d.querySelectorAll('[data-pvn]'), function (b) { b.onclick = function () { d.remove(); openPageViewer(o, k, pg + Number(b.dataset.pvn), tot); }; });
  }).catch(fail);
}
function vStoreQueue(v) {
  var bk = LS.getItem('imw_sbqf') || 'last7', bd1 = LS.getItem('imw_sbqd1') || '', bd2 = LS.getItem('imw_sbqd2') || '';
  var br0 = billedQRange(bk, bd1, bd2);
  var reqs = [{ a: 'storeOrders', d: {} }, { a: 'pendingLeft', d: { store: 1 } }, { a: 'billedOrders', d: { store: 1, ready: 1, from: br0[0], to: br0[1] } }, { a: 'billedOrders', d: { store: 1, delivered: 1, from: br0[0], to: br0[1] } }, { a: 'cancelledOrders', d: { days: 60, store: 1 } }];
  loadViewData('sq:' + role() + ':' + br0.join(','), reqs, function (res) {
    var rs = res.map(function (r, i) { if (i === 0) { if (!r.ok) throw new Error(r.error); return r.data; } if (i === 1) return r.ok ? r.data : null; return r.ok ? r.data : { error: new Error(r.error), orders: [], count: 0, from: br0[0], to: br0[1] }; });
    var raw = (rs[0] || []).filter(isStore).filter(pcQueueOk); /* v63 */
    var left = rs[1];
    if (left && left.orders) {
      var leftOnly = left.orders.filter(isStore);
      left = { orders: leftOnly, count: leftOnly.length, remaining: leftOnly.reduce(function (a, o) { return a + (Number(o.pending_qty) || 0); }, 0) };
    }
    var list = roleKeepsBilledInQueue() ? raw : raw.filter(stillInWorkQueue);
    var billed = rs[2] || { orders: [], count: 0 };
    var delivered = rs[3] || { orders: [], count: 0 };
    var cancelled = rs[4] || { orders: [], count: 0 }; if (cancelled.error) cancelled = { orders: [], count: 0, needDeploy: 1 };
    if (isPC()) { /* v63 */
      billed = Object.assign({}, billed, { orders: pcOnly(billed.orders) }); delivered = Object.assign({}, delivered, { orders: pcOnly(delivered.orders) }); cancelled = Object.assign({}, cancelled, { orders: pcOnly(cancelled.orders) });
      if (left && left.orders) left = Object.assign({}, left, { orders: pcOnly(left.orders) });
    }
    var k = LS.getItem('imw_sqf') || '', d1 = LS.getItem('imw_sqd1') || '', d2 = LS.getItem('imw_sqd2') || '';
    var qs = LS.getItem('imw_sqs') || '', stn = LS.getItem('imw_sqst') || '', sq = '';
    if (qs === 'billed') { qs = 'ready'; LS.setItem('imw_sqs', qs); }
    if (qs === 'checking' || qs === 'packing') { qs = 'checkpack'; LS.setItem('imw_sqs', qs); }
    var opts = [['', 'Sab dates'], ['today', 'Aaj'], ['yday', 'Kal'], ['week', 'Is hafte'], ['month', 'Is mahine'], ['date', 'Ek date'], ['range', 'From - To']];
    var billedOpts = [['last7', 'Last 7 days'], ['today', 'Aaj'], ['yday', 'Kal'], ['month', 'Is mahine'], ['date', 'Ek date'], ['range', 'From - To']];
    var stageOpts = [['', 'Sab'], ['new', 'Naye'], ['picking', 'Picking'], ['checkpack', 'Check & Pack'], ['billing', 'Billing'], ['ready', 'Ready for despatch'], ['delivered', 'Delivered'], ['hold', 'HOLD'], ['nophoto', 'Photo baaki'], ['pending_bill', 'Pending for billing'], ['pending_left', 'Pending leftover'], ['cancelled', 'Cancelled']];

    v.innerHTML = '<div class="row"><h2>Store orders (<span id="sqn">' + list.length + '</span>)</h2>' + syncBtn() + (canNew() ? '<button class="primary" style="flex:0;white-space:nowrap" onclick="location.hash=\'#/sq/new\'">+ Store order</button>' : '') + '</div>' +
      '<p class="small muted">Sirf Karwa Marketing (Intimissi) store orders. Meri queue jaisa pick / check / bill / pack flow. Pack hone ke baad order Ready for despatch mein jaata hai, Meri queue mein nahi. Last sync: ' + tm(S.m.last_sync) + '</p>' +
      '<div class="row"><select id="sqf"></select>' +
      '<input type="date" id="sqd1" title="Date / From"><input type="date" id="sqd2" title="To"></div>' +
      '<div class="row" style="margin-top:8px;flex-wrap:wrap;gap:6px"><select id="sqst" style="flex:0"><option value="">Sab stores</option>' + storeList().map(function (x) { return '<option value="' + h(x) + '"' + (x === stn ? ' selected' : '') + '>' + h(x) + '</option>'; }).join('') + '</select>' +
      '<input id="sqq" placeholder="Store / tracking no search" style="flex:1;min-width:160px"></div>' +
      '<div class="row" style="margin-top:6px;flex-wrap:wrap;gap:6px" id="sqstages"></div><p class="small" id="sqsum"></p><div id="sqlst"></div>';

    function stOk(o, st) {
      if (!st) return true;
      if (st === 'hold') return !!Number(o.hold);
      if (st === 'nophoto') return storePhotoMissing(o).length > 0;
      if (st === 'new') return o.stage === 'new' || o.stage === 'punched';
      if (st === 'picking') return o.stage === 'allocated';
      if (st === 'checking') return o.stage === 'picked';
      if (st === 'checkpack') return o.stage === 'picked' || o.stage === 'billed';
      if (st === 'billing') return o.stage === 'checked';
      if (st === 'packing') return o.stage === 'billed';
      if (st === 'pending_bill') return o.stage !== 'cancelled' && o.stage !== 'dispatched' && ['new', 'punched', 'allocated', 'picked', 'checked'].indexOf(o.stage) >= 0;
      if (st === 'pending_left') return o.pending_status === 'open' && Number(o.pending_qty) > 0;
      if (st === 'ready') return isReadyStageO(o);
      return o.stage === st;
    }
    function storeMatch(o, storeName, q) {
      if (storeName && storeOf(o) !== storeName) return false;
      if (!q) return true;
      q = String(q).toUpperCase();
      return (storeOf(o) + ' ' + String(o.dealer_name || '') + ' ' + String(o.track_no || '') + ' ' + ono(o) + ' ' + String(o.invoice_no || '')).toUpperCase().indexOf(q) >= 0;
    }
    var sdlvSel = {};
    function scard(o, sel) {
      return card(o, sel === true, packingDeliverBtn(o) + '<div class="small" style="margin-top:4px">🏬 <b>' + h(storeOf(o)) + '</b> ' + photoFlags(o) + '</div>');
    }
    function leftoverStoreCard(o) {
      var c = leftoverCard(o);
      return c.replace(/<\/div>\s*$/, '<div class="small" style="margin-top:4px">🏬 <b>' + h(storeOf(o)) + '</b> ' + photoFlags(o) + '</div></div>');
    }
    function syncDateRow() {
      var billedTab = isHistTab(qs);
      var curOpts = billedTab ? billedOpts : opts;
      var curK = billedTab ? bk : k, cur1 = billedTab ? bd1 : d1, cur2 = billedTab ? bd2 : d2;
      $('sqf').innerHTML = curOpts.map(function (o) { return '<option value="' + o[0] + '"' + (o[0] === curK ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('');
      $('sqd1').value = cur1; $('sqd2').value = cur2;
      var need1 = billedTab ? (bk === 'date' || bk === 'range') : (k === 'date' || k === 'range');
      var need2 = billedTab ? bk === 'range' : k === 'range';
      $('sqd1').style.display = need1 ? '' : 'none'; $('sqd2').style.display = need2 ? '' : 'none';
      $('sqq').placeholder = billedTab ? 'Store / invoice / tracking' : 'Store / tracking no search';
    }
    function applyBilled(res) {
      billed = res || { orders: [], count: 0 };
      billed.orders = (billed.orders || []).filter(function (o) { return isStore(o) && isReadyStageO(o); });
      billed.count = billed.orders.length;
      if (billed.error && /Unknown action/i.test(String(billed.error.message || billed.error))) billed.needDeploy = true;
    }
    applyBilled(billed);
    function applyDelivered(res) {
      delivered = res || { orders: [], count: 0 };
      delivered.orders = (delivered.orders || []).filter(function (o) { return isStore(o) && isDeliveredStageO(o); });
      delivered.count = delivered.orders.length;
      if (!serverHasDelivered() || (delivered.error && /Unknown action/i.test(String(delivered.error.message || delivered.error)))) delivered.needDeploy = true;
    }
    applyDelivered(delivered);
    function billedShown() { return (billed.orders || []).filter(function (o) { return storeMatch(o, stn, sq); }); }
    function deliveredShown() { return (delivered.orders || []).filter(function (o) { return storeMatch(o, stn, sq); }); }
    function loadBilled(then) {
      var r = billedQRange(bk, bd1, bd2);
      call('billedOrders', { store: 1, ready: 1, from: r[0], to: r[1] }).then(function (res) { applyBilled(res); if (then) then(); }).catch(function (e) { applyBilled({ error: e, orders: [], count: 0, from: r[0], to: r[1] }); if (then) then(); });
    }
    function loadDelivered(then) {
      var r = billedQRange(bk, bd1, bd2);
      call('billedOrders', { store: 1, delivered: 1, from: r[0], to: r[1] }).then(function (res) { applyDelivered(res); if (then) then(); }).catch(function (e) { applyDelivered({ error: e, orders: [], count: 0, from: r[0], to: r[1] }); if (then) then(); });
    }
    function loadHist(then) { if (qs === 'delivered') loadDelivered(then); else loadBilled(then); }
    function bindPex(rows) {
      Array.prototype.forEach.call(v.querySelectorAll('[data-pex]'), function (b) {
        b.onclick = function () {
          var id = Number(b.getAttribute('data-pex'));
          var o = (rows || []).filter(function (x) { return Number(x.id) === id; })[0];
          if (o) openPendingExec(o, function () { vStoreQueue(v); });
        };
      });
    }
    function drawBilled() {
      var lo = billedShown();
      var r = [billed.from || billedQRange(bk, bd1, bd2)[0], billed.to || billedQRange(bk, bd1, bd2)[1]];
      $('sqn').textContent = lo.length;
      var bits = ['Bill date ' + h(dmy(r[0]) || r[0]) + ' se ' + h(dmy(r[1]) || r[1]), 'naye bill pehle'];
      if (stn) bits.push('store ' + h(stn));
      if (sq) bits.push('search "' + h(sq) + '"');
      var msg = billed.needDeploy
        ? 'Server update baaki hai — Ready for despatch ke liye Code_v36.gs deploy karein.'
        : (lo.length ? '<b>' + lo.length + '</b> store orders pack ho chuke (<b>' + lo.filter(function (o) { return o.stage === 'packed'; }).length + '</b> dispatch baaki).' : 'Is date range mein koi pack hua store order nahi.');
      var canDl = !billed.needDeploy && canBulkDeliv() && lo.some(bulkDelivOk);
      $('sqsum').innerHTML = bits.join(' · ') + ': ' + msg + (lo.length ? ' <button type="button" class="sm" id="sbex">CSV</button>' : '') + (canDl ? bulkDelivBar('sq', lo.length) : '');
      $('sqlst').innerHTML = lo.length ? lo.map(function (o) { return canDl ? bulkDelivCard(scard(o, true), o, sdlvSel) : scard(o); }).join('') : '<div class="card center muted">' + (billed.needDeploy ? 'Ready for despatch tab server update ke baad khulega.' : 'Is filter mein koi ready store order nahi.') + '</div>';
      if (canDl) bindBulkDeliv('sq', $('sqlst'), lo, sdlvSel, function () { vStoreQueue(v); });
      if ($('sbex')) $('sbex').onclick = function () {
        csv(lo.map(function (o) { var t = parseBoxTypes(o); return { billed_at: o.billed_at, invoice_no: o.invoice_no, tracking_no: o.track_no, order: o.order_no || o.id, store: storeOf(o), dealer: o.dealer_name, stage: o.stage, pcs: o.pcs, billed_value: o.billed_value, boxes: o.boxes || '', baby_boxes: t.baby_box || '', carton_boxes: t.carton || '', box_detail: formatBoxes(o) }; }), 'store-ready-for-despatch');
      };
    }
    function drawDelivered() {
      var lo = deliveredShown();
      var r = [delivered.from || billedQRange(bk, bd1, bd2)[0], delivered.to || billedQRange(bk, bd1, bd2)[1]];
      $('sqn').textContent = lo.length;
      var bits = ['Delivered date ' + h(dmy(r[0]) || r[0]) + ' se ' + h(dmy(r[1]) || r[1]), 'naye pehle'];
      if (stn) bits.push('store ' + h(stn));
      if (sq) bits.push('search "' + h(sq) + '"');
      var msg = delivered.needDeploy
        ? 'Server update baaki hai — Delivered tab ke liye Code_v39.gs deploy karein.'
        : (lo.length ? '<b>' + lo.length + '</b> store orders deliver ho chuke.' : 'Is date range mein koi delivered store order nahi.');
      $('sqsum').innerHTML = bits.join(' · ') + ': ' + msg + (lo.length ? ' <button type="button" class="sm" id="sdex">CSV</button>' : '');
      $('sqlst').innerHTML = lo.length ? lo.map(scard).join('') : '<div class="card center muted">' + (delivered.needDeploy ? 'Delivered tab server update ke baad khulega.' : 'Is filter mein koi delivered store order nahi.') + '</div>';
      if ($('sdex')) $('sdex').onclick = function () {
        csv(lo.map(function (o) { var t = parseBoxTypes(o); return { delivered_at: o.delivered_at, billed_at: o.billed_at, invoice_no: o.invoice_no, tracking_no: o.track_no, order: o.order_no || o.id, store: storeOf(o), dealer: o.dealer_name, stage: o.stage, pcs: o.pcs, billed_value: o.billed_value, boxes: o.boxes || '', baby_boxes: t.baby_box || '', carton_boxes: t.carton || '', box_detail: formatBoxes(o) }; }), 'store-delivered');
      };
    }
    function draw() {
      syncDateRow();
      var r = qRange(k, d1, d2);
      var base = r ? list.filter(function (o) { return qDateIn(o, r, k); }) : list; /* v58 */
      var mid = base.filter(function (o) { return storeMatch(o, stn, sq); });
      var leftList = ((left && left.orders) || []).filter(function (o) { return storeMatch(o, stn, sq); });
      $('sqstages').innerHTML = stageOpts.map(function (s) {
        var n;
        if (s[0] === 'pending_left') n = leftList.length;
        else if (s[0] === 'ready') n = billedShown().length;
        else if (s[0] === 'delivered') n = deliveredShown().length;
        else if (s[0] === 'cancelled') n = ((cancelled.orders || []).filter(function (o) { return storeMatch(o, stn, sq); })).length;
        else n = mid.filter(function (o) { return stOk(o, s[0]); }).length;
        return '<button type="button" class="sm' + (qs === s[0] ? ' primary' : ((s[0] === 'pending_left' || s[0] === 'nophoto') && n ? ' danger' : '')) + '" data-sqs="' + s[0] + '">' + s[1] + ' (' + n + ')</button>';
      }).join('');
      Array.prototype.forEach.call(document.querySelectorAll('#sqstages [data-sqs]'), function (b) {
        b.onclick = function () { qs = b.getAttribute('data-sqs'); LS.setItem('imw_sqs', qs); if (isHistTab(qs)) loadHist(draw); else draw(); };
      });
      var bits = [];
      if (qs !== 'billed' && r) bits.push('Order date ' + h(dmy(r[0] === '0000-00-00' ? '' : r[0]) || '...') + ' se ' + h(dmy(r[1] === '9999-12-31' ? '' : r[1]) || '...'));
      if (stn) bits.push('store ' + h(stn));
      if (sq && qs !== 'billed') bits.push('search "' + h(sq) + '"');
      if (qs === 'ready') { drawBilled(); return; }
      if (qs === 'delivered') { drawDelivered(); return; }
      if (qs === 'cancelled') {
        var lo = (cancelled.orders || []).filter(function (o) { return storeMatch(o, stn, sq); });
        $('sqn').textContent = lo.length;
        $('sqsum').innerHTML = (cancelled.needDeploy ? 'Server update baaki hai — Cancelled list ke liye Code_v53 deploy karein.' : '<b>' + lo.length + '</b> cancelled store orders (last 60 din).') + (lo.length ? ' <button type="button" class="sm" id="scnex">CSV</button>' : '');
        $('sqlst').innerHTML = lo.length ? lo.map(scard).join('') : '<div class="card center muted">' + (cancelled.needDeploy ? 'Cancelled list server update ke baad chalegi.' : 'Koi cancelled store order nahi.') + '</div>';
        if ($('scnex')) $('scnex').onclick = function () { csv(lo, 'cancelled-store-orders'); };
        return;
      }
      if (qs === 'pending_left') {
        $('sqn').textContent = leftList.length;
        $('sqsum').innerHTML = (bits.length ? bits.join(' · ') + ': ' : '') + '<b>' + leftList.length + '</b> store orders with leftover pending, <b>' + pcs(leftList.reduce(function (a, o) { return a + (Number(o.pending_qty) || 0); }, 0)) + ' baaki</b>. Pending executed se yahi order picking par wapas jaata hai.';
        S.leftAll = leftList;
        $('sqlst').innerHTML = leftList.length ? leftList.map(leftoverStoreCard).join('') : '<div class="card center muted">Koi leftover pending nahi.</div>';
        bindPex(leftList);
        return;
      }
      var f = mid.filter(function (o) { return stOk(o, qs); });
      var tp = f.reduce(function (a, o) { return a + (Number(o.pcs) || 0); }, 0);
      $('sqn').textContent = f.length + (r || stn || sq || qs ? ' / ' + list.length : '');
      $('sqsum').innerHTML = (bits.length ? bits.join(' · ') + ': ' : 'Sab: ') + '<b>' + f.length + '</b> orders, <b>' + pcs(tp) + '</b>';
      var empty = list.length
        ? 'Is filter mein koi store order nahi.'
        : (canNew() ? 'Abhi koi store order nahi. Store se order aaye to upar "+ Store order" dabayein, store chunein, brand aur pcs daalein, aur Order photo lagayein. Pending page bill ke time lagenge. Pack ho chuke orders Ready for despatch tab mein hain.' : 'Abhi aapke liye koi store order nahi. Pack ho chuke orders Ready for despatch tab mein hain.');
      $('sqlst').innerHTML = f.length ? f.map(scard).join('') : '<div class="card center muted">' + empty + '</div>';
      if (qs === 'packing' || qs === 'checkpack') bindDirectDeliver($('sqlst'), f, function () { vStoreQueue(v); });
      bindPex(f);
    }
    $('sqf').onchange = function () {
      if (isHistTab(qs)) {
        bk = this.value; LS.setItem('imw_sbqf', bk);
        if ((bk === 'date' || bk === 'range') && !bd1) { bd1 = today(); $('sqd1').value = bd1; LS.setItem('imw_sbqd1', bd1); }
        loadHist(draw);
      } else {
        k = this.value; LS.setItem('imw_sqf', k);
        if ((k === 'date' || k === 'range') && !d1) { d1 = today(); $('sqd1').value = d1; LS.setItem('imw_sqd1', d1); }
        draw();
      }
    };
    $('sqd1').onchange = function () {
      if (isHistTab(qs)) { bd1 = this.value; LS.setItem('imw_sbqd1', bd1); loadHist(draw); }
      else { d1 = this.value; LS.setItem('imw_sqd1', d1); draw(); }
    };
    $('sqd2').onchange = function () {
      if (isHistTab(qs)) { bd2 = this.value; LS.setItem('imw_sbqd2', bd2); loadHist(draw); }
      else { d2 = this.value; LS.setItem('imw_sqd2', d2); draw(); }
    };
    $('sqst').onchange = function () { stn = this.value; LS.setItem('imw_sqst', stn); draw(); };
    $('sqq').oninput = function () { sq = this.value.trim(); draw(); };
    draw(); bindSync(function () { vStoreQueue(v); });
  });
}

function vStoreNew(v, ed) {
  if (!canNew()) return go('/sq');
  var stores = storeList(), cur = ed ? (ed.store_name || '') : '', lines = ed ? ed.lines.map(function (l) { return { brand: l.brand, item: l.item, qty: l.ordered_qty }; }) : [{ brand: '' }], photos = {};
  var have = ed ? { order: ed.photo_order_id, pending: ed.photo_pending_id, exec: ed.photo_exec_id } : null;
  /* v49: new entry = tick one or more stores (Sab stores = all). Each store gets its own order with the same lines. Edit stays one store. */
  var storeBox = ed ? '<label>Store *</label><select id="sst"><option value="">Store chunein</option>' + stores.map(function (x) { return '<option' + (x === cur ? ' selected' : '') + '>' + h(x) + '</option>'; }).join('') + '</select><div class="small muted">Dealer: ' + h(ed.dealer_name) + '</div>'
    : '<div class="row" style="align-items:center"><label style="flex:1;margin:0">Store(s) * <span class="small muted" id="sstn">koi nahi chuna</span></label><label class="chk" style="flex:0;white-space:nowrap;min-height:0"><input type="checkbox" id="sall"> <b>Sab stores (' + stores.length + ')</b></label></div>' +
      '<div class="grid2" id="sstl" style="margin-top:4px">' + stores.map(function (x) { return '<label class="chk" style="border:1px solid var(--line);border-radius:10px;padding:4px 8px;min-height:40px"><input type="checkbox" class="sstc" value="' + h(x) + '"> ' + h(x) + '</label>'; }).join('') + '</div>' +
      '<div class="small muted" style="margin-top:4px">Ek se zyada store chunein to har store ka alag order banega (same brand lines), taaki har store ka pick, bill aur dispatch alag chale. Order photo pages sab orders par lag jayengi. Store ka dealer apne aap juda jayega.</div>';
  v.innerHTML = '<h2>' + (ed ? 'Edit store order ' + h(ono(ed)) : 'Naya store order (Karwa Marketing)') + '</h2><datalist id="dl_brand">' + BRANDS.map(function (b) { return '<option value="' + b + '">'; }).join('') + '</datalist>' +
    '<div class="card">' + storeBox + '</div>' +
    '<div class="card"><div class="grid2"><div><label>Order kisne liya (taken by)</label><input id="tb" value="' + h(ed ? ed.taken_by : S.user.name) + '"></div><div><label>Priority</label><select id="pri">' + S.m.priorities.map(function (x) { return '<option' + (ed && ed.priority === x ? ' selected' : '') + '>' + x + '</option>'; }).join('') + '</select></div>' +
    '<div><label>Expected dispatch date (optional)</label><input id="exd" type="date" value="' + h(ed ? ed.expected_date : '') + '"></div><div><label>Source</label><input value="' + STORE_SRC + '" disabled></div></div></div>' +
    '<div class="card"><h3>Brand / items' + (ed ? '' : ' <span class="small muted">(har chune store ke liye)</span>') + '</h3><div id="lns"></div><button class="sm" id="al">+ Brand line</button><div class="small muted" id="tot"></div></div>' +
    '<div class="card"><h3>Photos</h3><p class="small muted">Order banate time Order photo zaroori hai. ' + (hasPhotoPages() ? 'Kai pages ho to Camera se ek ek page lein ya ek saath kai photos / PDF chunein. ' : '') + 'Pending page bill ke time lagenge.</p>' + photoInputs(have, PHOTO_CREATE_KINDS) + '</div>' +
    '<div class="card"><label>Remarks (optional)</label><textarea id="rm" rows="2">' + h(ed ? ed.remarks : '') + '</textarea></div><button class="primary big" id="sv">' + (ed ? 'Save changes' : 'Store order banayein') + '</button>';
  function picked() { return ed ? (val('sst') ? [val('sst')] : []) : Array.prototype.filter.call(document.querySelectorAll('.sstc'), function (c) { return c.checked; }).map(function (c) { return c.value; }); }
  function showPicked() {
    if (ed) return; var p = picked(), n = p.length;
    $('sstn').textContent = n ? n + ' store chune' + (n > 1 ? ' = ' + n + ' alag orders' : '') : 'koi nahi chuna';
    $('sall').checked = n === stores.length; $('sall').indeterminate = n > 0 && n < stores.length;
    $('sv').textContent = n > 1 ? n + ' store orders banayein' : 'Store order banayein';
  }
  if (!ed) {
    Array.prototype.forEach.call(document.querySelectorAll('.sstc'), function (c) { c.onchange = showPicked; });
    $('sall').onchange = function () { var on = this.checked; Array.prototype.forEach.call(document.querySelectorAll('.sstc'), function (c) { c.checked = on; }); showPicked(); };
  }
  function readLines() { lines = Array.prototype.map.call(document.querySelectorAll('.ln'), function (r) { return { brand: r.querySelector('.lb').value, item: r.querySelector('.li').value, qty: r.querySelector('.lq').value }; }); }
  function total() { readLines(); var t = lines.reduce(function (a, l) { return a + (Number(l.qty) || 0); }, 0), n = ed ? 1 : picked().length; $('tot').textContent = 'Total: ' + t + ' pcs' + (n > 1 ? ' har store (' + n + ' stores = ' + (t * n) + ' pcs)' : ''); }
  function drawLines() {
    $('lns').innerHTML = lines.map(function (l, i) { return '<div class="ln" style="border-bottom:1px solid var(--line);padding:6px 0"><div class="grid2"><div><label>Brand *</label><input class="lb" list="dl_brand" value="' + h(l.brand) + '"></div><div><label>Item (optional)</label><input class="li" value="' + h(l.item) + '"></div><div><label>Qty (pcs) *</label><input class="lq" type="number" min="1" inputmode="numeric" value="' + h(l.qty) + '"></div></div>' + (lines.length > 1 && !(ed && ed.picked_at) ? '<button class="sm" data-rm="' + i + '">Line hatayein</button>' : '') + '</div>'; }).join('');
    Array.prototype.forEach.call(document.querySelectorAll('[data-rm]'), function (b) { b.onclick = function () { readLines(); lines.splice(Number(b.dataset.rm), 1); drawLines(); }; });
    Array.prototype.forEach.call(document.querySelectorAll('.lq'), function (e) { e.oninput = total; }); total();
  }
  if (!ed) Array.prototype.forEach.call(document.querySelectorAll('.sstc,#sall'), function (c) { c.addEventListener('change', total); });
  $('al').onclick = function () { if (ed && ed.picked_at) return toast('Pick ke baad line add nahi ho sakti', 'err'); readLines(); lines.push({ brand: '' }); drawLines(); };
  drawLines(); bindPhotoInputs(photos);
  $('sv').onclick = function () {
    readLines(); var sts = picked(); if (!sts.length) return toast(ed ? 'Store chunein' : 'Kam se kam ek store chunein', 'err');
    var miss = PHOTO_CREATE_KINDS.filter(function (k) { return !(photos[k[0]] && photos[k[0]].length) && !(have && have[k[0]]); });
    if (!ed && miss.length) return toast(miss.map(function (k) { return k[1]; }).join(', ') + ' ki photo lagayein', 'err');
    if (sts.length > 1 && !confirm(sts.length + ' stores ke liye ' + sts.length + ' alag store orders banenge, har ek mein yahi brand lines. Theek hai?')) return;
    var d = { store: sts[0], source: STORE_SRC, priority: val('pri'), taken_by: val('tb'), expected_date: val('exd'), remarks: val('rm'), lines: lines };
    var btn = $('sv'); btn.disabled = true;
    var save;
    if (ed) save = call('editOrder', Object.assign(d, { id: ed.id })).then(function () { return [{ id: ed.id }]; });
    else if (hasStoreMulti()) save = call('createStoreOrders', Object.assign({}, d, { stores: sts })).then(function (r) { return r.orders; });
    else save = sts.reduce(function (p, st) { return p.then(function (acc) { return call('createStoreOrder', Object.assign({}, d, { store: st })).then(function (r) { r.store = st; acc.push(r); return acc; }).catch(function (e) { if (!acc.length) throw e; toast(acc.length + ' order ban gaye, ' + st + ' par ruk gaya: ' + e.message, 'err'); return acc; }); }); }, Promise.resolve([]));
    save.then(function (rs) {
      var ids = rs.map(function (r) { return r.id; });
      if (!ed) toast(rs.map(function (r) { return (r.track_no ? r.track_no + ' / ' : '') + r.order_no; }).join(', ') + ' ban gaya, photo upload ho rahi hai...');
      return uploadAll(ids, photos).then(function (bad) {
        if (bad.length) toast('Order save hai, par ' + bad.map(kindLbl).join(', ') + ' ke kuch pages upload nahi hue. Order page se dobara lagayein.', 'err');
        else toast(ed ? 'Saved' : (rs.length > 1 ? rs.length + ' store orders aur photo pages save ho gaye ✔' : 'Store order aur order photo save ho gayi ✔'));
        S.dl = null; go(rs.length > 1 ? '/sq' : '/o/' + ids[0]);
      });
    }).catch(function (e) { btn.disabled = false; fail(e); });
  };
}
/** Order detail: photo pages per kind with view (Pichla / Agla), add pages, replace all, move, remove. Photo bytes are fetched only when tapped. */
function storePhotosCard(v, o) {
  var col = { order: 'photo_order_id', pending: 'photo_pending_id', exec: 'photo_exec_id' }, have = { order: o.photo_order_id, pending: o.photo_pending_id, exec: o.photo_exec_id }, multi = hasPhotoPages(), box = document.createElement('div'); box.className = 'card';
  box.innerHTML = '<h3>🏬 Store order: ' + h(storeOf(o)) + '</h3><div class="small" style="margin-bottom:6px">' + photoFlags(o) + '</div>' +
    photoShowKinds(o).map(function (k) {
      var ids = photoIdList(have[k[0]]), ed = canEditStorePhoto(k[0], have), n = ids.length;
      var canRm = function () { return multi && ed && (n > 1 || k[0] === 'exec' || (k[0] === 'pending' && !storeIsBilled(o))); };
      return '<div style="border-top:1px solid var(--line);padding:4px 0"><div class="chk"><b style="flex:1">' + k[1] + (n > 1 ? ' <span class="small muted">(' + n + ' pages)</span>' : '') + '</b>' + (n ? '' : '<span class="small short">Nahi lagi</span>') + '</div>' +
        (ed ? '<div style="display:flex;gap:6px;flex-wrap:wrap;margin:2px 0 4px"><label class="btn sm" style="white-space:nowrap">' + (n && multi ? '+ Page add' : n ? 'Badlein' : '+ Lagayein') + '<input type="file" accept="' + (multi ? 'image/*,application/pdf' : 'image/*') + '"' + (multi ? ' multiple' : ' capture="environment"') + ' data-pu="' + k[0] + '" style="display:none"></label>' +
          (multi ? '<label class="btn sm" style="white-space:nowrap">📷 Camera se page<input type="file" accept="image/*" capture="environment" data-pu="' + k[0] + '" style="display:none"></label>' : '') +
          (n && multi ? '<label class="btn sm" style="white-space:nowrap">Sab badlein<input type="file" accept="image/*,application/pdf" multiple data-pr="' + k[0] + '" style="display:none"></label>' : '') + '</div>' : '') +
        ids.map(function (fid, i) { return '<div class="chk" style="padding-left:14px;min-height:36px"><span class="small" style="flex:1">Page ' + (i + 1) + '</span><button class="sm" data-pv="' + k[0] + ':' + i + '">Dekhein</button>' +
          (multi && ed && n > 1 ? '<button class="sm" data-pm="' + k[0] + ':' + fid + ':-1"' + (i ? '' : ' disabled') + '>▲</button><button class="sm" data-pm="' + k[0] + ':' + fid + ':1"' + (i < n - 1 ? '' : ' disabled') + '>▼</button>' : '') +
          (canRm() ? '<button class="sm" style="color:#c0392b" data-px="' + k[0] + ':' + fid + '">Hatayein</button>' : '') + '</div>'; }).join('') + '</div>';
    }).join('');
  v.insertBefore(box, v.children[1] || null);
  function again() { cacheClear(); vOrder(v, o.id); }
  Array.prototype.forEach.call(box.querySelectorAll('[data-pv]'), function (b) { b.onclick = function () { var x = b.dataset.pv.split(':'); openPageViewer(o, x[0], Number(x[1]), photoIdList(have[x[0]]).length); }; });
  Array.prototype.forEach.call(box.querySelectorAll('[data-pm]'), function (b) { b.onclick = function () { var x = b.dataset.pm.split(':'); call('moveStorePhoto', { order_id: o.id, kind: x[0], file_id: x[1], dir: Number(x[2]) }).then(again).catch(fail); }; });
  Array.prototype.forEach.call(box.querySelectorAll('[data-px]'), function (b) { b.onclick = function () { var x = b.dataset.px.split(':'); if (!confirm(kindLbl(x[0]) + ' ka yeh page order se hata dein? (Drive mein file rahegi)')) return; call('removeStorePhoto', { order_id: o.id, kind: x[0], file_id: x[1] }).then(function () { toast('Page hata diya'); again(); }).catch(fail); }; });
  Array.prototype.forEach.call(box.querySelectorAll('[data-pu],[data-pr]'), function (inp) { inp.onchange = function () {
    var k = inp.dataset.pu || inp.dataset.pr, replace = !!inp.dataset.pr || !multi, files = Array.prototype.slice.call(inp.files || []); inp.value = ''; if (!files.length) return;
    if (!multi) files = files.slice(0, 1);
    if (replace && multi && !confirm(kindLbl(k) + ' ke purane ' + photoIdList(have[k]).length + ' page hata kar yeh ' + files.length + ' page lagayein?')) return;
    var list = []; toast(files.length + ' page upload ho rahe hain...');
    files.reduce(function (p, f) { return p.then(function () { return readPage(f).then(function (pg) { list.push(pg); }); }); }, Promise.resolve())
      .then(function () { return uploadPages([o.id], k, list, replace); })
      .then(function (bad) { if (bad.length) toast('Page ' + bad.join(', ') + ' upload nahi hua, dobara try karein.', 'err'); else toast(kindLbl(k) + ': ' + list.length + ' page lag gaye ✔'); again(); })
      .catch(fail);
  }; });
}
function vNew(v, ed) {
  if (!canNew()) return go('/q');
  loadDealers().then(function (list) {
    var sel = ed ? list.filter(function (d) { return String(d.src_id) === String(ed.dealer_src_id); })[0] || { id: '', name: ed.dealer_name } : null, lines = ed ? ed.lines.map(function (l) { return { brand: l.brand, item: l.item, qty: l.ordered_qty, value: l.ordered_value }; }) : [{ brand: 'TRYLO' }];
    v.innerHTML = '<h2>' + (ed ? 'Edit ' + h(ono(ed)) : 'New order (phone / WhatsApp / walk-in)') + '</h2>' + dlists() + '<datalist id="dl_brand">' + BRANDS.map(function (b) { return '<option value="' + b + '">'; }).join('') + '</datalist>' +
      '<div class="card"><label>Dealer</label><div id="dsel"></div><div id="pdwarn"></div><input id="ds" placeholder="Dealer ka naam search karein"' + (ed && ed.picked_at ? '' : '') + '><div id="dres"></div>' + (ed ? '' : '<label class="chk"><input type="checkbox" id="nd"> Naya dealer add karein</label><div id="ndf" class="hidden grid2"><div><label>Naam</label><input id="ndn"></div><div><label>Mobile</label><input id="ndm" inputmode="tel"></div><div><label>Area</label><input id="nda" list="dl_area"></div><div><label>Zone</label><input id="ndz" list="dl_zone"></div></div>') + '</div>' +
      '<div class="card"><div class="grid2"><div><label>Source</label><select id="src">' + S.m.sources.filter(function (x) { return x !== STORE_SRC; }).map(function (x) { return '<option' + (ed && ed.source === x ? ' selected' : '') + '>' + x + '</option>'; }).join('') + '</select></div><div><label>Priority</label><select id="pri">' + S.m.priorities.map(function (x) { return '<option' + (ed && ed.priority === x ? ' selected' : '') + '>' + x + '</option>'; }).join('') + '</select></div>' +
      '<div><label>Order kisne liya (taken by)</label><input id="tb" value="' + h(ed ? ed.taken_by : S.user.name) + '"></div><div><label>Salesman (optional)</label><input id="sm" value="' + h(ed ? ed.salesman : '') + '"></div>' +
      '<div><label>Expected dispatch date</label><input id="exd" type="date" value="' + h(ed ? ed.expected_date : '') + '"></div></div></div>' +
      '<div class="card"><h3>Items</h3><div id="lns"></div><button class="sm" id="al">+ Line</button><div class="small muted" id="tot"></div></div>' +
      '<div class="card"><label>Remarks</label><textarea id="rm" rows="2">' + h(ed ? ed.remarks : '') + '</textarea></div><button class="primary big" id="sv">' + (ed ? 'Save changes' : 'Order banayein') + '</button>';
    function showSel() { $('dsel').innerHTML = sel ? '<div class="chk"><b style="flex:1">' + h(sel.name) + '</b><span class="small muted">' + h(sel.zone || '') + ' ' + h(sel.area || '') + '</span></div>' : '<span class="small muted">Koi dealer nahi chuna</span>'; warnPend(sel); }
    function warnPend(d) {
      if (!$('pdwarn')) return;
      if (!d || ed) { $('pdwarn').innerHTML = ''; return; }
      call('dealerPending', { dealer_name: d.name, dealer_src_id: d.src_id || '' }).then(function (r) {
        if (!$('pdwarn')) return;
        if (r && r.open && r.open.length) $('pdwarn').innerHTML = '<div class="small short">⚠ Is dealer ke ' + r.open.length + ' pehle order mein pending baaki hai (' + pcs(r.remaining) + '). Naya order ki jagah purane order par <a href="#/q?d=' + encodeURIComponent(d.name) + '">Pending executed</a> use karein.</div>';
        else $('pdwarn').innerHTML = '';
      }).catch(function () { if ($('pdwarn')) $('pdwarn').innerHTML = ''; });
    }
    $('ds').oninput = function () { var q = val('ds').toUpperCase(); $('dres').innerHTML = q.length < 2 ? '' : list.filter(function (d) { return d.name.toUpperCase().indexOf(q) >= 0 || String(d.mobile).indexOf(q) >= 0; }).slice(0, 12).map(function (d) { return '<div class="chk" data-pick="' + d.id + '" style="cursor:pointer"><span style="flex:1">' + h(d.name) + '</span><span class="small muted">' + h(d.zone || '') + ' ' + h(d.area || '') + '</span></div>'; }).join('') || '<p class="small muted">Nahi mila. Naya dealer add karein.</p>';
      Array.prototype.forEach.call(document.querySelectorAll('[data-pick]'), function (e) { e.onclick = function () { sel = list.filter(function (d) { return d.id === Number(e.dataset.pick); })[0]; $('dres').innerHTML = ''; $('ds').value = ''; if ($('nd')) { $('nd').checked = false; $('ndf').classList.add('hidden'); } showSel(); }; }); };
    if ($('nd')) $('nd').onchange = function () { $('ndf').classList.toggle('hidden', !this.checked); if (this.checked) { sel = null; showSel(); $('ndn').value = val('ds'); } };
    function readLines() { lines = Array.prototype.map.call(document.querySelectorAll('.ln'), function (r) { return { brand: r.querySelector('.lb').value, item: r.querySelector('.li').value, qty: r.querySelector('.lq').value, value: r.querySelector('.lv').value }; }); }
    function drawLines() {
      $('lns').innerHTML = lines.map(function (l, i) { return '<div class="ln" style="border-bottom:1px solid var(--line);padding:6px 0"><div class="grid2"><div><label>Brand</label><input class="lb" list="dl_brand" value="' + h(l.brand) + '"></div><div><label>Item (optional)</label><input class="li" value="' + h(l.item) + '"></div><div><label>Qty (pcs) *</label><input class="lq" type="number" min="1" inputmode="numeric" value="' + h(l.qty) + '"><input class="lv" type="hidden" value="' + h(l.value) + '"></div></div>' + (lines.length > 1 && !(ed && ed.picked_at) ? '<button class="sm" data-rm="' + i + '">Hatayein</button>' : '') + '</div>'; }).join('');
      Array.prototype.forEach.call(document.querySelectorAll('[data-rm]'), function (b) { b.onclick = function () { readLines(); lines.splice(Number(b.dataset.rm), 1); drawLines(); }; });
      Array.prototype.forEach.call(document.querySelectorAll('.lq,.lv'), function (e) { e.oninput = total; }); total();
    }
    function total() { readLines(); $('tot').textContent = 'Total: ' + lines.reduce(function (a, l) { return a + (Number(l.qty) || 0); }, 0) + ' pcs'; }
    $('al').onclick = function () { if (ed && ed.picked_at) return toast('Pick ke baad line add nahi ho sakti', 'err'); readLines(); lines.push({ brand: '' }); drawLines(); };
    showSel(); drawLines();
    $('sv').onclick = function () {
      readLines(); var d = { source: val('src'), priority: val('pri'), taken_by: val('tb'), salesman: val('sm'), expected_date: val('exd'), remarks: val('rm'), lines: lines };
      if (sel && sel.id) d.dealer_id = sel.id; else if ($('nd') && $('nd').checked) d.new_dealer = { name: val('ndn'), mobile: val('ndm'), area: val('nda'), zone: val('ndz') }; else if (!ed) return toast('Dealer chunein', 'err');
      if (ed) { d.id = ed.id; call('editOrder', d).then(function () { toast('Saved'); go('/o/' + ed.id); }).catch(fail); }
      else call('createOrder', d).then(function (r) { S.dl = null; toast((r.track_no ? r.track_no + ' / ' : '') + r.order_no + ' ban gaya'); go('/o/' + r.id); }).catch(fail);
    };
  }).catch(fail);
}

// ---------------- dealers
function loadDealers(force) { if (S.dl && !force) return Promise.resolve(S.dl); return call('dealers', {}, true).then(function (d) { S.dl = d; return d; }); }
function uniq(k) { var m = {}; (S.dl || []).forEach(function (d) { var v = String(d[k] || '').trim(); if (v) m[v] = 1; }); return Object.keys(m).sort(); }
function dlists() { return '<div id="dlbox">' + ['zone', 'area', 'route'].map(function (k) { return '<datalist id="dl_' + k + '">' + uniq(k).map(function (v) { return '<option value="' + h(v) + '">'; }).join('') + '</datalist>'; }).join('') + '</div>'; }
function vDealers(v) {
  loadDealers(true).then(function (list) {
    var fz = LS.getItem('imw_fz') || '', fa = '';
    v.innerHTML = '<div class="row"><h2>Dealers (' + list.length + ')</h2><button class="sm" id="dx">CSV download</button><label class="btn sm" style="margin:0">CSV upload<input type="file" id="du" accept=".csv" class="hidden"></label></div>' + dlists() +
      '<div class="row"><input id="dq" placeholder="Naam / mobile"><select id="dz"><option value="">Sab zone</option><option value="__none">(zone khali)</option>' + uniq('zone').map(function (z) { return '<option' + (z === fz ? ' selected' : '') + '>' + h(z) + '</option>'; }).join('') + '</select><select id="da"><option value="">Sab area</option><option value="__none">(area khali)</option>' + uniq('area').map(function (z) { return '<option>' + h(z) + '</option>'; }).join('') + '</select></div>' +
      '<div class="card" style="margin-top:10px"><b>Bulk:</b> select karke zone / area set karein<div class="row" style="margin-top:6px"><input id="bz" list="dl_zone" placeholder="Zone"><input id="ba" list="dl_area" placeholder="Area (optional)"><button class="primary" id="bs">Selected par lagao</button></div><label class="chk"><input type="checkbox" id="sall"> Sab dikh rahe select karein</label></div><div id="dlst"></div>' +
      '<p class="small muted">CSV columns: id, name, area, zone, route (id ya name se match). Sales Tracker sync aapke badle hue area/zone/route ko overwrite nahi karega.</p>';
    function shown() {
      var q = val('dq').toUpperCase(), z = val('dz'), a = val('da');
      return list.filter(function (d) { return (!q || (d.name + ' ' + d.mobile).toUpperCase().indexOf(q) >= 0) && (!z || (z === '__none' ? !d.zone : d.zone === z)) && (!a || (a === '__none' ? !d.area : d.area === a)); });
    }
    function draw() {
      var f = shown();
      $('dlst').innerHTML = f.slice(0, 300).map(function (d) { return '<div class="chk"><input type="checkbox" class="dsel" value="' + d.id + '"><span style="flex:1"><b>' + h(d.name) + '</b><br><span class="small muted">Zone ' + h(d.zone || '-') + ' • ' + h(d.area || 'area ?') + ' • ' + h(d.route || '-') + (d.beat_day ? ' • ' + h(d.beat_day) : '') + (d.local_override ? ' • local: ' + h(d.local_override) : '') + '</span></span><button class="sm" data-de="' + d.id + '">Edit</button></div>'; }).join('') + (f.length > 300 ? '<p class="muted small">Pehle 300 dikh rahe, search se chhota karein (' + f.length + ').</p>' : '');
      Array.prototype.forEach.call(document.querySelectorAll('[data-de]'), function (b) { b.onclick = function () { edit(list.filter(function (x) { return x.id === Number(b.dataset.de); })[0]); }; });
    }
    function edit(d) {
      var sh = sheet('<h3>' + h(d.name) + '</h3>' + dlists() + '<div class="grid2"><div><label>Zone</label><input id="ez" list="dl_zone" value="' + h(d.zone) + '"></div><div><label>Area</label><input id="ea" list="dl_area" value="' + h(d.area) + '"></div><div><label>Route</label><input id="er" list="dl_route" value="' + h(d.route) + '"></div><div><label>Mobile</label><input id="em" value="' + h(d.mobile) + '"></div><div><label>Lat</label><input id="elat" inputmode="decimal" value="' + h(d.lat) + '"></div><div><label>Lng</label><input id="elng" inputmode="decimal" value="' + h(d.lng) + '"></div></div><button class="primary big" id="es" style="margin-top:10px">Save</button>');
      $('es').onclick = function () { call('saveDealer', { id: d.id, zone: val('ez'), area: val('ea'), route: val('er'), mobile: val('em'), lat: val('elat'), lng: val('elng') }).then(function () { sh.remove(); toast('Saved'); vDealers(v); }).catch(fail); };
    }
    $('dq').oninput = draw; $('dz').onchange = function () { LS.setItem('imw_fz', val('dz')); draw(); }; $('da').onchange = draw; draw();
    $('sall').onchange = function () { var c = this.checked; Array.prototype.forEach.call(document.querySelectorAll('.dsel'), function (i) { i.checked = c; }); };
    $('bs').onclick = function () { var ids = Array.prototype.map.call(document.querySelectorAll('.dsel:checked'), function (i) { return Number(i.value); }); if (!ids.length) return toast('Dealers select karein', 'err'); call('bulkDealers', { ids: ids, zone: val('bz'), area: val('ba') }).then(function (n) { toast(n + ' dealers updated'); vDealers(v); }).catch(fail); };
    $('dx').onclick = function () { csv(list.map(function (d) { return { id: d.id, name: d.name, area: d.area, zone: d.zone, route: d.route, beat_day: d.beat_day, mobile: d.mobile, lat: d.lat, lng: d.lng }; }), 'dealers'); };
    $('du').onchange = function () { var f = this.files[0]; if (!f) return; f.text().then(parseCsv).then(function (rows) { rows = rows.map(function (r) { var o = {}; Object.keys(r).forEach(function (k) { o[k.trim().toLowerCase()] = r[k]; }); return o; }); return call('importDealers', { rows: rows }); }).then(function (r) { toast(r.updated + ' updated' + (r.not_found_count ? ', ' + r.not_found_count + ' nahi mile' : '')); vDealers(v); }).catch(fail); };
  }).catch(fail);
}

// ---------------- dashboard
function table(rows, cols) { return '<div class="tw"><table><tr>' + cols.map(function (c) { return '<th>' + c[1] + '</th>'; }).join('') + '</tr>' + rows.map(function (r) { return '<tr>' + cols.map(function (c) { return '<td>' + (c[2] ? c[2](r[c[0]], r) : h(r[c[0]])) + '</td>'; }).join('') + '</tr>'; }).join('') + '</table></div>'; }

function hubPctClass(p) { if (p === '' || p == null) return ''; return p >= 90 ? 'hub-ok' : p >= 70 ? 'hub-warn' : 'hub-bad'; }
function hubBar(p) { if (p === '' || p == null) return ''; var w = Math.max(0, Math.min(100, Number(p) || 0)); return '<div class="hub-bar"><i style="width:' + w + '%"></i></div>'; }
function perfMode() {
  var q = hashQuery();
  return { mode: q.mode === 'range' || q.mode === 'day' || q.mode === 'month' ? q.mode : 'mtd', month: /^\d{4}-\d{2}$/.test(q.month || '') ? q.month : today().slice(0, 7), from: q.from || '', to: q.to || '', date: q.date || today(), role: q.role || '', person: q.person || '' };
}
function perfGo(patch) {
  var c = Object.assign(perfMode(), patch || {}), q = ['mode=' + encodeURIComponent(c.mode)];
  if (c.mode === 'range') {
    q.push('from=' + encodeURIComponent(c.from || today().slice(0, 7) + '-01'));
    q.push('to=' + encodeURIComponent(c.to || today()));
  }
  if (c.mode === 'day') q.push('date=' + encodeURIComponent(c.date || today()));
  if (c.mode === 'month') q.push('month=' + encodeURIComponent(c.month || today().slice(0, 7)));
  if (c.role) q.push('role=' + encodeURIComponent(c.role));
  if (c.person) q.push('person=' + encodeURIComponent(c.person));
  go('/perf?' + q.join('&'));
}
function vPerf(v) {
  if (!isMgr()) return go('/q');
  var f = perfMode(), payload = { mode: f.mode };
  if (f.mode === 'range') { payload.from = f.from; payload.to = f.to; }
  if (f.mode === 'day') payload.date = f.date;
  if (f.mode === 'month') { payload.mode = 'mtd'; payload.month = f.month; } /* v58 monthwise */
  call('performance', payload).then(function (d) { renderPerf(v, d, f); }).catch(function (e) {
    if (/Unknown action/i.test((e && e.message) || '')) {
      v.innerHTML = '<div class="hub"><div class="hub-hero"><div><div class="hub-kicker">IM Warehouse</div><h2>Performance</h2></div></div><div class="hub-card"><p>Yeh tab backend ke naye version (Code_v35) ke baad chalega. Apps Script mein <b>Code_v35.gs</b> paste karke deploy karein (Manage deployments, pencil, New version). Schema change nahi hai.</p></div></div>';
      return;
    }
    fail(e);
  });
}
function renderPerf(v, d, f) {
  var team = d.team || {}, nows = d.now || {}, people = d.people || [], range = d.range || {};
  var roles = ['', 'punch', 'picker', 'checker', 'biller', 'packer', 'dispatch', 'hold', 'cancel'];
  var roleLbl = { '': 'Saari roles', punch: 'Punch', picker: 'Picker', checker: 'Checker', biller: 'Biller', packer: 'Packer', dispatch: 'Dispatch', hold: 'Hold', cancel: 'Cancel' };
  var names = []; people.forEach(function (p) { if (names.indexOf(p.person) < 0) names.push(p.person); }); names.sort();
  var shown = people.filter(function (p) { return (!f.role || p.role === f.role) && (!f.person || p.person === f.person); });
  function stepCard(key, label, accent) {
    var s = team[key] || { done: 0, pct: '', avg_min: '', late: 0, on_time: 0, pcs: 0 };
    var sub = (s.pct === '' ? 'On-time —' : 'On-time ' + s.pct + '%') + (s.avg_min === '' ? '' : ' • Avg ' + mins(s.avg_min));
    return '<div class="hub-kpi ' + (accent || '') + '"><div class="t">' + h(label) + '</div><div class="v">' + s.done + '</div><div class="s">' + sub + (s.pcs ? ' • ' + pcs(s.pcs) : '') + '</div>' + hubBar(s.pct === '' ? 0 : s.pct) + '</div>';
  }
  var period = dmy(range.from) + (range.from === range.to ? '' : ' se ' + dmy(range.to));
  v.innerHTML = '<div class="hub">' +
    '<div class="hub-hero"><div><div class="hub-kicker">IM Warehouse</div><h2>Performance</h2><div class="small muted" style="margin-top:4px">' + h(period) + '</div></div>' +
    '<button class="sm hub-btn" id="px" style="flex:0">Export CSV</button></div>' +
    '<div class="hub-controls">' +
      '<div><label>Period</label><div class="hub-seg" id="pm">' +
        [['mtd', 'MTD'], ['month', 'Month'], ['range', 'Date range'], ['day', 'Specific date']].map(function (x) { return '<button type="button" data-mode="' + x[0] + '" class="' + (f.mode === x[0] ? 'on' : '') + '">' + x[1] + '</button>'; }).join('') +
      '</div></div>' +
      (f.mode === 'range' ? '<div><label>From</label><input type="date" id="pf" value="' + h(f.from || range.from || '') + '"></div><div><label>To</label><input type="date" id="pt" value="' + h(f.to || range.to || '') + '"></div>' : '') +
      (f.mode === 'month' ? '<div><label>Month</label><input type="month" id="pmo" value="' + h(f.month) + '"></div>' : '') +
      (f.mode === 'day' ? '<div><label>Date</label><input type="date" id="pd" value="' + h(f.date || range.from || today()) + '"></div>' : '') +
      '<div><label>Role</label><select id="pr">' + roles.map(function (r) { return '<option value="' + h(r) + '"' + (f.role === r ? ' selected' : '') + '>' + h(roleLbl[r]) + '</option>'; }).join('') + '</select></div>' +
      '<div><label>Person</label><select id="pp"><option value="">Sab log</option>' + names.map(function (n) { return '<option value="' + h(n) + '"' + (f.person === n ? ' selected' : '') + '>' + h(n) + '</option>'; }).join('') + '</select></div>' +
    '</div>' +
    '<div class="hub-kpis">' +
      '<div class="hub-kpi"><div class="t">Orders received</div><div class="v">' + (team.received || 0) + '</div><div class="s">' + pcs(team.received_pcs || 0) + (team.cancelled ? ' • ' + team.cancelled + ' cancelled' : '') + (team.holds ? ' • ' + team.holds + ' holds' : '') + '</div></div>' +
      stepCard('punch', 'Punched', 'hub-gold') + stepCard('pick', 'Picked', 'hub-gold') + stepCard('check', 'Checked') +
      stepCard('bill', 'Billed', 'hub-good') + stepCard('pack', 'Packed') + stepCard('dispatch', 'Dispatched', 'hub-good') +
      '<div class="hub-kpi hub-warnk"><div class="t">Pending now</div><div class="v">' + (nows.pending || 0) + '</div><div class="s">' + (nows.held ? nows.held + ' on hold' : 'Open in warehouse') + (nows.waiting ? ' • ' + nows.waiting + ' waiting stock' : '') + '</div></div>' +
      '<div class="hub-kpi hub-danger"><div class="t">Late now</div><div class="v">' + (nows.late || 0) + '</div><div class="s">Open orders past bill deadline</div></div>' +
    '</div>' +
    '<div class="hub-card"><div class="hub-head"><h3>Individual performance</h3><span class="small muted">' + shown.length + ' rows</span></div>' +
    (shown.length ? '<div class="tw"><table><thead><tr><th>Person</th><th>Role</th><th>Orders</th><th>Pcs</th><th>On time</th><th>Late</th><th>On-time %</th><th>Avg time</th><th>Holds</th><th>Cancels</th></tr></thead><tbody>' +
      shown.map(function (p) {
        var pct = p.pct === '' ? '—' : '<span class="hub-badge ' + hubPctClass(p.pct) + '">' + p.pct + '%</span>' + hubBar(p.pct);
        return '<tr><td><strong>' + h(p.person) + '</strong></td><td>' + h(p.role_label || p.role) + '</td><td>' + p.orders + '</td><td>' + (p.pcs || 0).toLocaleString('en-IN') + '</td><td>' + p.on_time + '</td><td>' + (p.late ? '<span class="hub-badge hub-bad">' + p.late + '</span>' : '0') + '</td><td>' + pct + '</td><td>' + mins(p.avg_min) + '</td><td>' + (p.holds || 0) + '</td><td>' + (p.cancels || 0) + '</td></tr>';
      }).join('') + '</tbody></table></div>' : '<p class="muted small">Is period / filter mein koi row nahi.</p>') +
    '</div>' +
    '<div class="hub-card"><h3 style="margin-bottom:8px">On time ka matlab</h3>' +
    '<p class="small muted">Official SLA bill tak hai: order aane ke <b>' + h((S.m && S.m.sla && S.m.sla.sla_hours) || 2) + ' ghante</b> ke andar bill hona chahiye. ' +
    '<b>' + h((S.m && S.m.sla && S.m.sla.cutoff_time) || '17:00') + '</b> ke baad ya chhutti par aaya order: deadline agle working din <b>' + h((S.m && S.m.sla && S.m.sla.next_day_deadline) || '11:00') + '</b>. ' +
    'Warehouse khulne se pehle aaya order: open time + SLA. Purchase wait par deadline ruki rehti hai, purchase ke baad grace hours milte hain. Delayed bill baad mein ho jaye tab bhi delayed hi gina jaata hai.</p>' +
    '<p class="small muted" style="margin-top:8px">Is dashboard mein <b>Punch, Pick, Check, Bill</b> tab on time hain jab woh step bill ki deadline se pehle complete ho. <b>Pack aur Dispatch</b> official SLA mein nahi aate; yahan on time = bill wale IST din ke andar pack/dispatch. <b>Pending now</b> aur <b>Late now</b> aaj ki live list hain, period filter un par nahi lagta.</p>' +
    slaHelp() + '</div></div>';
  Array.prototype.forEach.call(document.querySelectorAll('#pm [data-mode]'), function (b) {
    b.onclick = function () { perfGo({ mode: b.getAttribute('data-mode') }); };
  });
  if ($('pf')) $('pf').onchange = function () { perfGo({ from: val('pf'), to: val('pt') }); };
  if ($('pt')) $('pt').onchange = function () { perfGo({ from: val('pf'), to: val('pt') }); };
  if ($('pd')) $('pd').onchange = function () { perfGo({ date: val('pd') }); };
  if ($('pmo')) $('pmo').onchange = function () { if (val('pmo')) perfGo({ month: val('pmo') }); };
  $('pr').onchange = function () { perfGo({ role: val('pr') }); };
  $('pp').onchange = function () { perfGo({ person: val('pp') }); };
  $('px').onclick = function () {
    var rows = [
      { kind: 'team', person: '', role: 'Received', orders: team.received || 0, pcs: team.received_pcs || 0, on_time: '', late: '', on_time_pct: '', avg_min: '', holds: team.holds || 0, cancels: team.cancelled || 0, pending_now: nows.pending || 0, late_now: nows.late || 0, period_from: range.from, period_to: range.to }
    ].concat(['punch', 'pick', 'check', 'bill', 'pack', 'dispatch'].map(function (k) {
      var s = team[k] || {};
      return { kind: 'team', person: '', role: k, orders: s.done || 0, pcs: s.pcs || 0, on_time: s.on_time || 0, late: s.late || 0, on_time_pct: s.pct, avg_min: s.avg_min, holds: '', cancels: '', pending_now: '', late_now: '', period_from: range.from, period_to: range.to };
    })).concat(shown.map(function (p) {
      return { kind: 'person', person: p.person, role: p.role_label || p.role, orders: p.orders, pcs: p.pcs, on_time: p.on_time, late: p.late, on_time_pct: p.pct, avg_min: p.avg_min, holds: p.holds, cancels: p.cancels, pending_now: '', late_now: '', period_from: range.from, period_to: range.to };
    }));
    csv(rows, 'warehouse-performance');
  };
}

// ---------------- order vs fulfilment (v37): customer level, pcs first, value where the sheet has it
var FUL = { key: '', data: null, at: 0, tab: 'sum', q: '', sort: {}, cust: '' };
function fulMode() {
  var q = hashQuery();
  return { mode: q.mode === 'range' || q.mode === 'day' || q.mode === 'month' ? q.mode : 'mtd', month: /^\d{4}-\d{2}$/.test(q.month || '') ? q.month : today().slice(0, 7), from: q.from || '', to: q.to || '', date: q.date || today(), brand: q.brand || '', kind: q.kind === 'store' || q.kind === 'dealer' ? q.kind : 'all' };
}
function fulGo(patch) {
  var c = Object.assign(fulMode(), patch || {}), q = ['mode=' + encodeURIComponent(c.mode)];
  if (c.mode === 'range') { q.push('from=' + encodeURIComponent(c.from || today().slice(0, 7) + '-01')); q.push('to=' + encodeURIComponent(c.to || today())); }
  if (c.mode === 'day') q.push('date=' + encodeURIComponent(c.date || today()));
  if (c.mode === 'month') q.push('month=' + encodeURIComponent(c.month || today().slice(0, 7)));
  if (c.brand) q.push('brand=' + encodeURIComponent(c.brand));
  if (c.kind !== 'all') q.push('kind=' + encodeURIComponent(c.kind));
  go('/ful?' + q.join('&'));
}
function fulNum(n) { return n === '' || n == null ? '-' : Math.round(Number(n) || 0).toLocaleString('en-IN'); }
function fulRs(n) { return n ? '₹' + Math.round(Number(n)).toLocaleString('en-IN') : '-'; }
function fulDays(n) { return n === '' || n == null ? '-' : n + ' din'; }
function fulPctCell(p) { return p === '' || p == null ? '-' : '<span class="hub-badge ' + hubPctClass(p) + '">' + p + '%</span>' + hubBar(p); }
var FUL_ST = { full: ['Fully', 'hub-ok'], partial: ['Partly', 'hub-warn'], none: ['Not billed', 'hub-bad'] };
function fulStatus(o) { var s = FUL_ST[o.status] || ['-', '']; return '<span class="hub-badge ' + s[1] + '">' + (o.status === 'none' && o.open ? 'In process' : s[0]) + '</span>'; }
/** Filter rows by search text over the given keys, then sort by FUL.sort[tab]. Pure, used by tests. */
function fulRows(rows, keys, q, sort) {
  q = String(q || '').trim().toLowerCase();
  var out = (rows || []).filter(function (r) { return !q || keys.some(function (k) { return String(r[k] == null ? '' : r[k]).toLowerCase().indexOf(q) >= 0; }); });
  if (sort && sort.k) {
    var k = sort.k, d = sort.d === 'asc' ? 1 : -1;
    out = out.slice().sort(function (a, b) {
      var x = a[k], y = b[k], ex = x === '' || x == null, ey = y === '' || y == null;
      if (ex || ey) return ex === ey ? 0 : ex ? 1 : -1;
      if (typeof x === 'number' && typeof y === 'number') return (x - y) * d;
      return String(x).localeCompare(String(y)) * d;
    });
  }
  return out;
}
function fulTable(id, cols, rows, sort) {
  return '<div class="tw"><table id="' + id + '"><thead><tr>' + cols.map(function (c) {
    var on = sort && sort.k === c[0];
    return '<th data-k="' + h(c[0]) + '" style="cursor:pointer">' + h(c[1]) + (on ? (sort.d === 'asc' ? ' ▲' : ' ▼') : '') + '</th>';
  }).join('') + '</tr></thead><tbody>' + rows.map(function (r, i) {
    return '<tr data-i="' + i + '" style="cursor:pointer">' + cols.map(function (c) { return '<td>' + (c[2] ? c[2](r[c[0]], r) : h(r[c[0]])) + '</td>'; }).join('') + '</tr>';
  }).join('') + '</tbody></table></div>';
}
function vFul(v) {
  if (!isMgr()) return go('/q');
  var f = fulMode(), payload = { mode: f.mode, kind: f.kind };
  if (f.mode === 'range') { payload.from = f.from; payload.to = f.to; }
  if (f.mode === 'day') payload.date = f.date;
  if (f.mode === 'month') { payload.mode = 'mtd'; payload.month = f.month; } /* v58 monthwise */
  if (f.brand) payload.brand = f.brand;
  var key = JSON.stringify(payload);
  if (FUL.data && FUL.key === key && Date.now() - FUL.at < 120000) return renderFul(v, FUL.data, f);
  v.innerHTML = '<div class="hub"><div class="hub-hero"><div><div class="hub-kicker">IM Warehouse</div><h2>Order vs fulfilment</h2></div></div><p class="muted">Load ho raha hai…</p></div>';
  call('fulfilment', payload).then(function (d) { FUL.key = key; FUL.data = d; FUL.at = Date.now(); FUL.cust = ''; renderFul(v, d, f); }).catch(function (e) {
    if (/Unknown action/i.test((e && e.message) || '')) {
      v.innerHTML = '<div class="hub"><div class="hub-hero"><div><div class="hub-kicker">IM Warehouse</div><h2>Order vs fulfilment</h2></div></div><div class="hub-card"><p>Yeh tab backend ke naye version (Code_v37) ke baad chalega. Apps Script mein <b>Code_v37.gs</b> paste karke deploy karein (Manage deployments, pencil, New version). Schema change nahi hai.</p></div></div>';
      return;
    }
    fail(e);
  });
}
function renderFul(v, d, f) {
  var k = d.kpi || {}, range = d.range || {}, tab = FUL.tab, period = dmy(range.from) + (range.from === range.to ? '' : ' se ' + dmy(range.to));
  var brands = (d.brands || []).slice(); if (f.brand && brands.indexOf(f.brand) < 0) brands.unshift(f.brand);
  function kpi(t, vv, s, cls) { return '<div class="hub-kpi ' + (cls || '') + '"><div class="t">' + h(t) + '</div><div class="v">' + vv + '</div><div class="s">' + s + '</div></div>'; }
  var html = '<div class="hub">' +
    '<div class="hub-hero"><div><div class="hub-kicker">IM Warehouse</div><h2>Order vs fulfilment</h2><div class="small muted" style="margin-top:4px">' + h(period) + ' • order date se</div></div>' +
    '<button class="sm hub-btn" id="fx" style="flex:0">Export CSV</button></div>' +
    '<div class="hub-controls">' +
      '<div><label>Period</label><div class="hub-seg" id="fm">' + [['mtd', 'MTD'], ['month', 'Month'], ['range', 'Date range'], ['day', 'Specific date']].map(function (x) { return '<button type="button" data-mode="' + x[0] + '" class="' + (f.mode === x[0] ? 'on' : '') + '">' + x[1] + '</button>'; }).join('') + '</div></div>' +
      (f.mode === 'range' ? '<div><label>From</label><input type="date" id="ff" value="' + h(f.from || range.from || '') + '"></div><div><label>To</label><input type="date" id="ft" value="' + h(f.to || range.to || '') + '"></div>' : '') +
      (f.mode === 'month' ? '<div><label>Month</label><input type="month" id="fmo" value="' + h(f.month) + '"></div>' : '') +
      (f.mode === 'day' ? '<div><label>Date</label><input type="date" id="fd" value="' + h(f.date || range.from || today()) + '"></div>' : '') +
      '<div><label>Brand</label><select id="fb"><option value="">Saare brands</option>' + brands.map(function (b) { return '<option' + (f.brand === b ? ' selected' : '') + '>' + h(b) + '</option>'; }).join('') + '</select></div>' +
      '<div><label>Orders</label><div class="hub-seg" id="fk">' + [['all', 'Sab'], ['dealer', 'Dealer'], ['store', 'Store']].map(function (x) { return '<button type="button" data-kind="' + x[0] + '" class="' + (f.kind === x[0] ? 'on' : '') + '">' + x[1] + '</button>'; }).join('') + '</div></div>' +
    '</div>' +
    '<div class="hub-kpis">' +
      kpi('Orders', fulNum(k.ordered) + ' pcs', (k.orders || 0) + ' orders • ' + (k.customers || 0) + ' customers' + (k.ordered_value ? ' • ' + fulRs(k.ordered_value) + (k.value_orders < k.orders ? ' (' + k.value_orders + ' orders)' : '') : '')) +
      kpi('Fulfilled', fulNum(k.fulfilled) + ' pcs', 'Fill ' + (k.fill_pct === '' ? '-' : k.fill_pct + '%') + hubBar(k.fill_pct === '' ? 0 : k.fill_pct), 'hub-good') +
      kpi('Not fulfilled', fulNum(k.not_fulfilled) + ' pcs', (k.open ? k.open + ' orders (' + fulNum(k.open_pcs) + ' pcs) abhi bill nahi hue' : 'Sab orders bill ho chuke'), 'hub-danger') +
      kpi('Total sales', fulRs(k.sales), (k.invoices || 0) + ' invoices • bill value', 'hub-gold') +
      kpi('Orders status', (k.full || 0) + ' / ' + (k.partial || 0) + ' / ' + (k.none || 0), 'Fully / Partly / Not billed' + (k.cancelled ? ' • ' + k.cancelled + ' cancelled' : ''), 'hub-warnk') +
      kpi('Days to first bill', k.avg_days_to_bill === '' ? '-' : k.avg_days_to_bill, 'Avg, order date se • ' + (k.billed_orders || 0) + ' billed') +
      kpi('Days to pack', k.avg_days_to_pack === '' ? '-' : k.avg_days_to_pack, 'Avg, order date se') +
      kpi('Days to dispatch', k.avg_days_to_dispatch === '' ? '-' : k.avg_days_to_dispatch, 'Avg, order date se' + (k.avg_bill_to_dispatch === '' ? '' : ' • bill se ' + k.avg_bill_to_dispatch)) +
    '</div>' +
    '<div class="hub-seg" id="ftab" style="margin-bottom:16px;display:inline-flex">' + [['sum', 'Summary'], ['cust', 'Customer-wise'], ['ord', 'Order-wise'], ['art', 'Brand / article']].map(function (x) { return '<button type="button" data-tab="' + x[0] + '" class="' + (tab === x[0] ? 'on' : '') + '">' + x[1] + '</button>'; }).join('') + '</div>' +
    '<div id="fbody"></div></div>';
  v.innerHTML = html;
  Array.prototype.forEach.call(document.querySelectorAll('#fm [data-mode]'), function (b) { b.onclick = function () { fulGo({ mode: b.getAttribute('data-mode') }); }; });
  Array.prototype.forEach.call(document.querySelectorAll('#fk [data-kind]'), function (b) { b.onclick = function () { fulGo({ kind: b.getAttribute('data-kind') }); }; });
  Array.prototype.forEach.call(document.querySelectorAll('#ftab [data-tab]'), function (b) { b.onclick = function () { FUL.tab = b.getAttribute('data-tab'); FUL.cust = ''; FUL.q = ''; renderFul(v, d, f); }; });
  if ($('ff')) $('ff').onchange = function () { fulGo({ from: val('ff'), to: val('ft') }); };
  if ($('ft')) $('ft').onchange = function () { fulGo({ from: val('ff'), to: val('ft') }); };
  if ($('fd')) $('fd').onchange = function () { fulGo({ date: val('fd') }); };
  if ($('fmo')) $('fmo').onchange = function () { if (val('fmo')) fulGo({ month: val('fmo') }); };
  $('fb').onchange = function () { fulGo({ brand: val('fb') }); };
  fulBody(v, d, f);
}
var FUL_COLS = {
  cust: [['customer', 'Customer', function (x, r) { return '<strong>' + h(x) + '</strong>' + (r.kind === 'store' ? ' <span class="hub-badge hub-warn">Store</span>' : ''); }], ['city', 'City / area'], ['orders', 'Orders'], ['ordered', 'Ordered', fulNum], ['fulfilled', 'Fulfilled', fulNum], ['not_fulfilled', 'Not fulfilled', fulNum], ['fill_pct', 'Fill %', fulPctCell], ['avg_days_to_bill', 'Avg days to bill', fulDays], ['open', 'Open'], ['sales', 'Sales', fulRs], ['last_order', 'Last order', dmy]],
  ord: [['order_no', 'Order', function (x, r) { return (r.track_no ? '<span class="trk">' + h(r.track_no) + '</span> ' : '') + h(x); }], ['order_date', 'Date', dmy], ['customer', 'Customer'], ['ordered', 'Ordered', fulNum], ['fulfilled', 'Billed', fulNum], ['dispatched_pcs', 'Dispatched', fulNum], ['fill_pct', 'Fill %', fulPctCell], ['days_to_bill', 'Days to bill', fulDays], ['days_to_pack', 'Days to pack', fulDays], ['days_to_dispatch', 'Days to dispatch', fulDays], ['status', 'Status', function (x, r) { return fulStatus(r) + (r.cycles ? ' <span class="small muted">+' + r.cycles + ' leftover</span>' : ''); }], ['sales', 'Sales', fulRs]],
  art: [['brand', 'Brand'], ['item', 'Article / size', function (x) { return x ? h(x) : '<span class="muted">(brand line)</span>'; }], ['orders', 'Orders'], ['ordered', 'Ordered', fulNum], ['fulfilled', 'Fulfilled', fulNum], ['not_fulfilled', 'Not fulfilled', fulNum], ['fill_pct', 'Fill %', fulPctCell]]
};
var FUL_SEARCH = { cust: ['customer', 'city', 'zone'], ord: ['order_no', 'track_no', 'customer', 'city', 'invoice_no', 'stage'], art: ['brand', 'item'] };
function fulBars(rows) {
  var max = rows.reduce(function (m, r) { return Math.max(m, r.ordered); }, 0) || 1;
  return rows.map(function (r, i) {
    var w = r.ordered / max * 100, g = r.ordered ? r.fulfilled / r.ordered * w : 0;
    return '<div class="ful-bar" data-i="' + i + '" style="cursor:pointer;margin:0 0 10px">' +
      '<div style="display:flex;justify-content:space-between;font-size:13px;gap:8px"><span><strong>' + h(r.customer) + '</strong> <span class="muted small">' + h(r.city || '') + '</span></span><span class="small">' + fulNum(r.fulfilled) + ' / ' + fulNum(r.ordered) + ' pcs • ' + (r.fill_pct === '' ? '-' : r.fill_pct + '%') + '</span></div>' +
      '<div style="display:flex;height:12px;border-radius:4px;overflow:hidden;background:#f1f5f9;margin-top:4px"><i style="width:' + g + '%;background:#10b981"></i><i style="width:' + (w - g) + '%;background:#ef4444"></i></div></div>';
  }).join('');
}
function fulBody(v, d, f) {
  var b = $('fbody'), tab = FUL.tab;
  if (FUL.cust) {
    var c = (d.customers || []).filter(function (x) { return x.key === FUL.cust; })[0] || { customer: '' }, os = (d.orders || []).filter(function (o) { return o.cust_key === FUL.cust; });
    b.innerHTML = '<div class="hub-card"><div class="hub-head"><h3>' + h(c.customer) + ' <span class="small muted">' + h(c.city || '') + '</span></h3><button class="sm" id="fback" style="flex:0">← Wapas</button></div>' +
      '<p class="small muted">' + (c.orders || 0) + ' orders • ' + fulNum(c.ordered) + ' pcs ordered • ' + fulNum(c.fulfilled) + ' fulfilled • fill ' + (c.fill_pct === '' ? '-' : c.fill_pct + '%') + ' • avg ' + fulDays(c.avg_days_to_bill) + ' to bill</p>' +
      os.map(function (o) {
        return '<div style="border-top:1px solid #e2e8f0;padding:10px 0"><div style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap"><a href="#/o/' + o.id + '">' + (o.track_no ? '<span class="trk">' + h(o.track_no) + '</span> ' : '') + h(o.order_no) + '</a><span class="small">' + dmy(o.order_date) + ' • ' + fulStatus(o) + ' • bill ' + fulDays(o.days_to_bill) + (o.days_to_dispatch !== '' ? ' • dispatch ' + fulDays(o.days_to_dispatch) : '') + '</span></div>' +
          '<div class="tw" style="margin-top:6px"><table><thead><tr><th>Brand</th><th>Article</th><th>Ordered</th><th>Fulfilled</th><th>Short</th></tr></thead><tbody>' +
          o.lines.map(function (l) { return '<tr><td>' + h(l.brand) + '</td><td>' + h(l.item || '-') + '</td><td>' + fulNum(l.ordered) + '</td><td>' + fulNum(l.fulfilled) + '</td><td>' + (l.ordered - l.fulfilled ? '<span class="hub-badge hub-bad">' + fulNum(l.ordered - l.fulfilled) + '</span>' : '0') + '</td></tr>'; }).join('') + '</tbody></table></div>' +
          (o.approx ? '<p class="small muted">Line-wise split andaaza hai (bill order level par hua).</p>' : '') + '</div>';
      }).join('') + '</div>';
    $('fback').onclick = function () { FUL.cust = ''; fulBody(v, d, f); };
    $('fx').onclick = function () { csv(os.reduce(function (a, o) { return a.concat(o.lines.map(function (l) { return { customer: o.customer, order_no: o.order_no, track_no: o.track_no, order_date: o.order_date, status: o.status, brand: l.brand, article: l.item, ordered: l.ordered, fulfilled: l.fulfilled, not_fulfilled: l.ordered - l.fulfilled }; })); }, []), 'fulfilment-' + (c.customer || 'customer').replace(/\W+/g, '-')); };
    return;
  }
  if (tab === 'sum') {
    var top = (d.customers || []).slice(0, 25), st = d.kpi || {};
    b.innerHTML = '<div class="hub-card"><div class="hub-head"><h3>Customer-wise ordered vs fulfilled</h3><span class="small muted"><i style="display:inline-block;width:10px;height:10px;background:#10b981;border-radius:2px"></i> Fulfilled &nbsp; <i style="display:inline-block;width:10px;height:10px;background:#ef4444;border-radius:2px"></i> Not fulfilled • top ' + top.length + ', tap karke lines dekhein</span></div>' +
      (top.length ? fulBars(top) : '<p class="muted small">Is period / filter mein koi order nahi.</p>') + '</div>' +
      '<div class="hub-card"><div class="hub-head"><h3>Brand-wise</h3></div>' + (d.brands_summary && d.brands_summary.length ? '<div class="tw"><table><thead><tr><th>Brand</th><th>Orders</th><th>Ordered</th><th>Fulfilled</th><th>Not fulfilled</th><th>Fill %</th></tr></thead><tbody>' +
      d.brands_summary.map(function (r) { return '<tr><td><strong>' + h(r.brand || '-') + '</strong></td><td>' + r.orders + '</td><td>' + fulNum(r.ordered) + '</td><td>' + fulNum(r.fulfilled) + '</td><td>' + fulNum(r.not_fulfilled) + '</td><td>' + fulPctCell(r.fill_pct) + '</td></tr>'; }).join('') + '</tbody></table></div>' : '<p class="muted small">-</p>') + '</div>' +
      '<div class="hub-card"><h3 style="margin-bottom:8px">Kaise gina</h3><p class="small muted">Sab pcs mein. <b>Fulfilled</b> = bill hua qty (pehla bill + bill hue leftover cycles), har line ordered tak capped. Line-wise pick na ho to bill qty brands mein ordered ke hisaab se baanti jaati hai. <b>Days to bill</b> = order date se pehle bill ki date tak (IST din), isi tarah pack aur dispatch. <b>Sales</b> = Billing import ki invoice value (ek invoice ek baar), warna order par bhari bill value. Purane orders (SCHEMA 9 se pehle) ki order value nahi hai. Cancelled orders ginti se bahar hain, merged chhupe hain.</p></div>';
    Array.prototype.forEach.call(b.querySelectorAll('.ful-bar'), function (el) { el.onclick = function () { FUL.cust = top[Number(el.getAttribute('data-i'))].key; fulBody(v, d, f); window.scrollTo(0, 0); }; });
    $('fx').onclick = function () { csv((d.customers || []).map(fulCustCsv), 'fulfilment-summary'); };
    return;
  }
  var src = tab === 'cust' ? d.customers : tab === 'ord' ? d.orders : d.articles, sort = FUL.sort[tab] || {};
  var rows = fulRows(src, FUL_SEARCH[tab], FUL.q, sort);
  b.innerHTML = '<div class="hub-card"><div class="hub-head"><h3>' + { cust: 'Customer-wise', ord: 'Order-wise', art: 'Brand / article-wise' }[tab] + '</h3><span class="small muted">' + rows.length + ' rows</span></div>' +
    '<input id="fq" placeholder="Search…" value="' + h(FUL.q) + '" style="margin-bottom:12px">' +
    (tab === 'art' && !d.has_items ? '<p class="small muted">Sales Tracker lines mein sirf brand aata hai, article / size nahi. Isliye yahan brand-wise dikh raha hai.</p>' : '') +
    '<div id="ftw">' + fulTable('ftb', FUL_COLS[tab], rows, sort) + '</div></div>';
  function wire() {
    Array.prototype.forEach.call(document.querySelectorAll('#ftb th[data-k]'), function (th) {
      th.onclick = function () { var kk = th.getAttribute('data-k'), cur = FUL.sort[tab] || {}; FUL.sort[tab] = { k: kk, d: cur.k === kk && cur.d === 'desc' ? 'asc' : 'desc' }; fulBody(v, d, f); };
    });
    Array.prototype.forEach.call(document.querySelectorAll('#ftb tbody tr'), function (tr) {
      tr.onclick = function () { var r = rows[Number(tr.getAttribute('data-i'))]; if (tab === 'cust') { FUL.cust = r.key; fulBody(v, d, f); window.scrollTo(0, 0); } else if (tab === 'ord') go('/o/' + r.id); };
    });
  }
  wire();
  $('fq').oninput = function () {
    FUL.q = this.value; rows = fulRows(src, FUL_SEARCH[tab], FUL.q, FUL.sort[tab] || {});
    $('ftw').innerHTML = fulTable('ftb', FUL_COLS[tab], rows, FUL.sort[tab] || {}); b.querySelector('.hub-head .small').textContent = rows.length + ' rows'; wire();
  };
  $('fx').onclick = function () {
    var period = { period_from: (d.range || {}).from, period_to: (d.range || {}).to, brand: f.brand || 'All', orders: f.kind };
    if (tab === 'cust') return csv(rows.map(fulCustCsv), 'fulfilment-customers');
    if (tab === 'ord') return csv(rows.map(function (o) { return Object.assign({ order_no: o.order_no, track_no: o.track_no, order_date: o.order_date, customer: o.customer, city: o.city, type: o.kind, source: o.source, stage: o.stage, ordered_pcs: o.ordered, billed_pcs: o.fulfilled, dispatched_pcs: o.dispatched_pcs, not_fulfilled_pcs: o.not_fulfilled, fill_pct: o.fill_pct, status: o.status, leftover_cycles: o.cycles, invoice_no: o.invoice_no, bill_date: o.bill_date, days_to_bill: o.days_to_bill, days_to_pack: o.days_to_pack, days_to_dispatch: o.days_to_dispatch, bill_to_dispatch_days: o.bill_to_dispatch, ordered_value: o.ordered_value || '', sales_value: o.sales || '' }, period); }), 'fulfilment-orders');
    csv(rows.map(function (a) { return Object.assign({ brand: a.brand, article: a.item, orders: a.orders, ordered_pcs: a.ordered, fulfilled_pcs: a.fulfilled, not_fulfilled_pcs: a.not_fulfilled, fill_pct: a.fill_pct }, period); }), 'fulfilment-articles');
  };
}
function fulCustCsv(c) { return { customer: c.customer, city: c.city, zone: c.zone, type: c.kind, orders: c.orders, ordered_pcs: c.ordered, fulfilled_pcs: c.fulfilled, not_fulfilled_pcs: c.not_fulfilled, fill_pct: c.fill_pct, fully: c.full, partly: c.partial, not_billed: c.none, open_orders: c.open, avg_days_to_bill: c.avg_days_to_bill, ordered_value: c.ordered_value || '', sales_value: c.sales || '', last_order: c.last_order }; }

function vDash(v) {
  var day = LS.getItem('imw_day') || today();
  call('dashboard', { date: day }).then(function (d) {
    var sl = d.sla || { counts: {}, open: [], delayed: [], kpi: [] }, sc = sl.counts;
    v.innerHTML = '<div class="row"><h2>Dashboard</h2><input type="date" id="day" value="' + day + '" style="flex:0 1 170px"></div>' +
      '<div class="card"><div class="row"><h3>Bill deadline (SLA)</h3><a class="btn sm" href="#/pr" style="flex:0">📦 Purchase aaya</a></div>' + slaHelp() +
      '<div class="grid4" style="margin-top:8px"><div class="kpi"><b style="color:var(--good)">' + (sc['On time'] || 0) + '</b><span>On time</span></div><div class="kpi"><b style="color:var(--mid)">' + (sc['Due soon'] || 0) + '</b><span>Due soon (&lt;30 min)</span></div><div class="kpi"><b class="short">' + (sc['Delayed'] || 0) + '</b><span>Delayed</span></div><div class="kpi"><b style="color:#5b2a7a">' + (sc['Waiting for stock'] || 0) + '</b><span>Waiting for stock</span></div></div>' +
      '<h3 style="margin-top:12px">Pending orders: deadline</h3>' + (sl.open.length ? table(sl.open.slice(0, 100), [['id', 'Tracking no', function (x, r) { return '<a href="#/o/' + x + '"><b>' + h(r.track_no || '-') + '</b></a><div class="small muted">' + h(r.order_no || '#' + x) + '</div>'; }], ['dealer_name', 'Dealer'], ['status', 'Status', function (x, r) { return slaBadge({ sla: { status: x, deadline: r.deadline, waiting: r.waiting ? r.waiting.split(', ') : [], delay_min: r.delay_min } }); }], ['deadline', 'Deadline', tm], ['received_at', 'Order aaya', tm]]) : '<p class="muted small">Koi pending order nahi.</p>') +
      '<div class="row" style="margin-top:12px"><h3>Delayed orders (' + sl.delayed.length + ')</h3><button class="sm" id="e4" style="flex:0">CSV</button></div>' + (sl.delayed.length ? table(sl.delayed, [['id', 'Tracking no', function (x, r) { return '<a href="#/o/' + x + '"><b>' + h(r.track_no || '-') + '</b></a><div class="small muted">' + h(r.order_no || '#' + x) + '</div>'; }], ['dealer_name', 'Dealer'], ['received_at', 'Order aaya', tm], ['deadline', 'Deadline', tm], ['billed_at', 'Bill', function (x) { return x ? tm(x) : '<span class="short">abhi pending</span>'; }], ['delay_min', 'Kitna late', function (x) { return '<span class="pill sla-late">' + mins(x) + '</span>'; }]]) : '<p class="muted small">Koi delayed order nahi 👍</p>') +
      '<h3 style="margin-top:12px">On-time % (din wise, order aane ka din)</h3>' + table(sl.kpi, [['day', 'Din', dmy], ['orders', 'Orders'], ['on_time', 'On time bill'], ['delayed', 'Delayed'], ['pending', 'Abhi pending'], ['pct', 'On-time %', function (x) { return x === '' ? '-' : '<b style="color:' + (x >= 90 ? 'var(--good)' : x >= 70 ? 'var(--mid)' : 'var(--low)') + '">' + x + '%</b>'; }]]) + '</div>' +
      
      '<div class="grid4">' + S.m.stages.map(function (s) { return '<div class="kpi"><b>' + (d.counts[s] || 0) + '</b><span>' + h(stageLbl(s)) + '</span></div>'; }).join('') + '<div class="kpi"><b class="short">' + (d.counts.punch_pending || 0) + '</b><span>Trylo: punching baaki</span></div><div class="kpi"><b class="short">' + d.counts.hold + '</b><span>HOLD</span></div><div class="kpi"><b>' + d.unmatched + '</b><span>Unmatched bills</span></div></div>' +
      '<div class="card" style="margin-top:12px"><h3>Source wise (last 30 din)</h3><div class="grid4">' + Object.keys(d.sources || {}).map(function (k) { return '<div class="kpi"><b>' + d.sources[k] + '</b><span>' + h(k) + '</span></div>'; }).join('') + '</div></div>' +
      '<div class="card" style="margin-top:12px"><div class="row"><h3>Pending to bill (' + d.pending.length + ')</h3><button class="sm" id="e1">CSV</button></div>' + table(d.pending, [['id', 'Tracking no', function (x, r) { return '<a href="#/o/' + x + '"><b>' + h(r.track_no || '-') + '</b></a>'; }], ['order_no', 'Order'], ['source', 'Source', function (x, r) { return h(x) + (r.priority === 'Urgent' ? ' <span class="short">URGENT</span>' : ''); }], ['dealer_name', 'Dealer'], ['zone', 'Zone'], ['area', 'Area'], ['reason', 'Reason', function (x, r) { return r.hold ? '<span class="short">' + h(x) + '</span>' : h(x); }], ['age_days', 'Age (din)'], ['pcs', 'Pcs', pcs]]) + '</div>' +
      (function (pl) { pl = d.pending_left || { count: 0, remaining: 0, orders: [] }; return '<div class="card" style="margin-top:12px"><div class="row"><h3>Pending leftover — purane order (' + (pl.count || 0) + ')</h3><button class="sm" id="e5">CSV</button></div><p class="small muted">Pehli fulfillment ke baad baaki qty isi purane order par pick/bill hoti hai (dispatched included). Combined baaki <b>' + pcs(pl.remaining) + '</b>. <a href="#/q">Meri queue → Pending leftover</a></p>' + (pl.orders && pl.orders.length ? table(pl.orders, [['id', 'Tracking no', function (x, r) { return '<a href="#/o/' + x + '"><b>' + h(r.track_no || ono(r)) + '</b></a>'; }], ['dealer_name', 'Dealer', function (x, r) { return '<a href="' + dealerHref(r) + '">' + h(x) + '</a>'; }], ['order_date', 'Order date', dmy], ['stage', 'Stage', stageLbl], ['pending_qty', 'Baaki pcs', pcs]]) : '<p class="muted small">Koi leftover pending nahi.</p>') + '</div>'; })() +
      '<div class="card"><div class="row"><h3>Aaj ka dispatch by vehicle</h3><button class="sm" id="e2">CSV</button></div>' + table(d.dispatch, [['vehicle', 'Vehicle / mode'], ['orders', 'Orders'], ['dispatched', 'Dispatched'], ['boxes', 'Boxes'], ['baby_boxes', 'Baby box'], ['carton_boxes', 'Carton'], ['pcs', 'Pcs', pcs], ['dealers', 'Dealers', function (x) { return h(x.join(', ')); }]]) + '</div>' +
      '<div class="card"><div class="row"><h3>Efficiency (last 30 din, avg time per step)</h3><button class="sm" id="e3">CSV</button></div>' + table(d.efficiency, [['step', 'Step'], ['person', 'Kisne'], ['orders', 'Orders'], ['avg_min', 'Avg', mins], ['max_min', 'Max', mins]]) + '</div>';
    $('day').onchange = function () { LS.setItem('imw_day', this.value); vDash(v); };
    $('e1').onclick = function () { csv(d.pending, 'pending-to-bill'); }; $('e2').onclick = function () { csv(d.dispatch.map(function (r) { return Object.assign({}, r, { dealers: r.dealers.join(' | ') }); }), 'dispatch-' + day); }; $('e3').onclick = function () { csv(d.efficiency, 'efficiency'); };
    $('e4').onclick = function () { csv(sl.delayed.map(function (r) { return { tracking_no: r.track_no, order: r.order_no || r.id, dealer: r.dealer_name, source: r.source, received: tm(r.received_at), deadline: tm(r.deadline), billed: r.billed_at ? tm(r.billed_at) : 'pending', delay_min: r.delay_min }; }), 'delayed-orders'); };
    if ($('e5')) $('e5').onclick = function () { var pl = d.pending_left || { orders: [] }; csv((pl.orders || []).map(function (r) { return { tracking_no: r.track_no, order: r.order_no || r.id, dealer: r.dealer_name, order_date: r.order_date, stage: r.stage, pending_qty: r.pending_qty }; }), 'pending-leftover'); };
  }).catch(fail);
}

// ---------------- purchase received (stock aaya)
function istNowLocal() { return new Date(Date.now() + 330 * 60000).toISOString().slice(0, 16); }
function vPurchase(v) {
  if (!isMgr()) return go('/q');
  Promise.all([call('purchaseList'), call('orders', { all: 1 })]).then(function (r) {
    var waiting = r[1].filter(function (o) { return o.wait_brands && !o.billed_at && o.stage !== 'cancelled'; }), wb = {};
    waiting.forEach(function (o) { o.wait_brands.split(',').forEach(function (b) { wb[b] = (wb[b] || 0) + 1; }); });
    var brands = BRANDS.slice(); Object.keys(wb).forEach(function (b) { if (brands.indexOf(b) < 0) brands.push(b); });
    v.innerHTML = '<h2>📦 Purchase aaya (stock received)</h2><div class="card">' + slaHelp() +
      '<p class="small">Waiting for stock: ' + (Object.keys(wb).length ? Object.keys(wb).map(function (b) { return '<b>' + h(b) + '</b> ' + wb[b] + ' order'; }).join(' • ') : 'koi nahi') + '</p>' +
      '<datalist id="dl_brand">' + brands.map(function (b) { return '<option value="' + h(b) + '">'; }).join('') + '</datalist>' +
      '<div class="grid2"><div><label>Brand</label><input id="pb" list="dl_brand" value="' + h(Object.keys(wb)[0] || '') + '"></div><div><label>Kab aaya (date-time)</label><input id="pt" type="datetime-local" value="' + istNowLocal() + '"></div>' +
      '<div><label>Kisne receive kiya</label><input id="pw" value="' + h(S.user.name) + '"></div><div><label>Note (optional)</label><input id="pn" placeholder="Bill no / supplier"></div></div>' +
      '<button class="primary big" id="ps" style="margin-top:10px">Save: purchase aaya</button><p class="small muted">Us brand ke sab pending (bill se pehle) orders ki nayi deadline = yeh time + ' + h((S.m.sla || {}).purchase_grace_hours || 24) + ' ghante.</p></div>' +
      '<div class="card"><h3>Pichli entries</h3>' + (r[0].length ? table(r[0], [['brand', 'Brand'], ['received_at', 'Aaya', tm], ['by_name', 'Kisne'], ['note', 'Note'], ['orders_updated', 'Orders']]) : '<p class="muted small">Abhi koi entry nahi.</p>') + '</div>';
    $('ps').onclick = function () {
      var b = val('pb').toUpperCase(), t = val('pt'); if (!b) return toast('Brand likhein', 'err'); if (!t) return toast('Date-time daalein', 'err');
      if (!confirm(b + ' ka purchase ' + t.replace('T', ' ') + ' par aaya? Iske pending orders ki deadline badlegi.')) return;
      call('purchaseReceived', { brand: b, received_at: t, by: val('pw'), note: val('pn') }).then(function (x) { toast(x.orders_updated + ' orders ki nayi deadline: ' + tm(x.deadline)); vPurchase(v); }).catch(fail);
    };
  }).catch(fail);
}

// ---------------- v48 Supplier Purchase Orders (perm po = admin, manager, coordinator; pomgr = admin, manager). Pairs with backend Code_v46.gs
var PO_ST_LBL = { open: 'Open', partial: 'Partially received', completed: 'Completed', closed_short: 'Closed short' };
var PO_ST_CLS = { open: 'st-allocated', partial: 'st-picked', completed: 'st-delivered', closed_short: 'st-cancelled' };
var SUP_TPL_HEAD = ['Supplier Code', 'Supplier Name', 'Brands', 'GSTIN', 'Contact Person', 'Phone', 'City', 'Payment Terms', 'Lead Time Days', 'Active (Y/N)'];
var PO_LINE_HEAD = ['Style / Item Code', 'Description', 'Colour', 'Size', 'Ordered Qty', 'Rate'];
var PO_DEPLOY_MSG = 'Supplier PO server update (Code_v46) abhi deploy nahi hua. Apps Script mein Code_v46 paste karke Manage deployments > pencil > New version karein.';
function poFail(e) { if (isUnknownAction(e)) toast(PO_DEPLOY_MSG, 'err'); else fail(e); }
function qn(n) { n = Number(n) || 0; return (Math.round(n * 100) / 100).toLocaleString('en-IN'); }
function poPill(s) { return '<span class="pill ' + (PO_ST_CLS[s.status] || '') + '">' + h(PO_ST_LBL[s.status] || s.status) + '</span>' + (s.overdue ? ' <span class="pill sla-late">Overdue ' + s.overdue_days + 'd</span>' : ''); }
function poBar(p) { var w = Math.max(0, Math.min(100, Number(p) || 0)); return '<div style="height:6px;background:var(--line);border-radius:4px;overflow:hidden;margin-top:4px"><i style="display:block;height:100%;width:' + w + '%;background:' + (w >= 100 ? 'var(--good)' : w > 0 ? 'var(--mid)' : 'var(--line)') + '"></i></div>'; }
function poQ(patch) { var q = hashQuery(); for (var k in patch) { if (patch[k] === '' || patch[k] == null) delete q[k]; else q[k] = patch[k]; } var s = Object.keys(q).map(function (k) { return encodeURIComponent(k) + '=' + encodeURIComponent(q[k]); }).join('&'); go('/po' + (s ? '?' + s : '')); }
function addDaysLocal(ymd, n) { var t = Date.parse(ymd + 'T00:00:00Z'); return isFinite(t) ? new Date(t + n * 86400000).toISOString().slice(0, 10) : ''; }
function poSupLabel(s) { return (s.supplier_code ? s.supplier_code + ' · ' : '') + s.name + (Number(s.active) === 0 ? ' (inactive)' : ''); }
/** Split pasted Excel / CSV text into rows of cells (tab first, else comma with quotes). */
function poPasteRows(text) {
  return String(text || '').replace(/\r/g, '').split('\n').filter(function (l) { return l.trim(); }).map(function (l) { return /\t/.test(l) ? l.split('\t') : parseCsvRow(l); });
}
function parseCsvRow(l) { var out = [], f = '', q = false; for (var i = 0; i < l.length; i++) { var c = l[i]; if (q) { if (c === '"') { if (l[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; } else if (c === '"') q = true; else if (c === ',') { out.push(f); f = ''; } else f += c; } out.push(f); return out; }
/** Map rows (array of cells, optional header) to PO line objects. Header words decide columns; else fixed order Style, Description, Colour, Size, Qty, Rate. */
function poLinesFromCells(rows) {
  if (!rows.length) return [];
  var GUESS = [['item_code', /style|item|code|sku|article/i], ['description', /desc|name|particular/i], ['colour', /colou?r|shade/i], ['size', /size/i], ['ordered_qty', /qty|quantity|pcs|order/i], ['rate', /rate|price|cost|mrp/i]];
  var head = rows[0].map(function (x) { return String(x).trim(); }), isHead = head.some(function (x) { return /qty|quantity|style|item|size|colou?r/i.test(x); }) && !head.some(function (x) { return /^\d+(\.\d+)?$/.test(x); });
  var idx = {}; if (isHead) { var used = {}; GUESS.forEach(function (g) { for (var j = 0; j < head.length; j++) if (!used[j] && g[1].test(head[j])) { idx[g[0]] = j; used[j] = 1; break; } }); } else GUESS.forEach(function (g, j) { idx[g[0]] = j; });
  return (isHead ? rows.slice(1) : rows).map(function (r) { var o = {}; GUESS.forEach(function (g) { var j = idx[g[0]]; o[g[0]] = j == null ? '' : String(r[j] == null ? '' : r[j]).trim(); }); o.ordered_qty = o.ordered_qty.replace(/[,\s]/g, ''); o.rate = o.rate.replace(/[,₹\s]|Rs\.?/gi, ''); return o; })
    .filter(function (o) { return o.item_code || o.description || o.ordered_qty; });
}
function poObjRowsToCells(objs) { if (!objs.length) return []; var keys = Object.keys(objs[0]); return [keys].concat(objs.map(function (o) { return keys.map(function (k) { return o[k]; }); })); }
function downloadSupplierTemplateCsv() { var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\uFEFF' + SUP_TPL_HEAD.join(',') + '\nEXAMPLE01,Example Supplier Pvt Ltd,"JOCKEY, SPEEDO",07ABCDE1234F1Z5,Ramesh,9811111111,Delhi,30 days,7,Y\n'], { type: 'text/csv' })); a.download = 'Supplier_Master_Template.csv'; a.click(); }
function downloadPoLineTemplateCsv() { var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\uFEFF' + PO_LINE_HEAD.join(',') + '\nC9-1001,Classic brief,Black,90,120,145\n'], { type: 'text/csv' })); a.download = 'PO_Lines_Template.csv'; a.click(); }

/** Excel export: PO summary + Pending lines + Supplier pending (3 sheets). CSV if SheetJS can't load. */
function poExport(d, pos, lines, sums) {
  var A = pos.map(function (s) { return { 'PO No': s.po_no, 'PO Date': s.po_date, Supplier: s.supplier_name, 'Supplier Code': s.supplier_code, Brand: s.brand, 'Expected Date': s.expected_date, Status: PO_ST_LBL[s.status], 'Overdue Days': s.overdue_days || '', Ordered: s.ordered, Received: s.received, Pending: s.pending, Excess: s.excess, 'Closed Short Qty': s.short_closed_qty || '', '% Fulfilled': s.pct, 'Last Receipt': s.last_receipt, 'Close Reason': s.close_reason, 'Created By': s.created_by, Remarks: s.remarks }; });
  var B = lines.filter(function (l) { return l.pending > 0 || l.excess > 0; }).map(function (l) { return { 'PO No': l.po_no, Supplier: l.supplier_name, Brand: l.brand, 'Style / Item': l.item_code, Description: l.description, Colour: l.colour, Size: l.size, Ordered: l.ordered_qty, Received: l.received, Pending: l.pending, Excess: l.excess, 'Expected Date': l.expected_date, Overdue: l.overdue ? 'Yes' : '' }; });
  var C = sums.map(function (x) { return { Supplier: x.supplier_name, Code: x.supplier_code, 'Total POs': x.pos, 'Open POs': x.open_pos, Ordered: x.ordered, Received: x.received, Pending: x.pending, Excess: x.excess, '% Fulfilled': x.pct, 'Overdue POs': x.overdue_pos, 'Overdue Pending': x.overdue_pending, 'Oldest Expected': x.oldest_expected }; });
  if (!A.length) return toast('Kuch data nahi', 'err');
  loadXlsx().then(function () {
    var X = window.XLSX, wb = X.utils.book_new();
    X.utils.book_append_sheet(wb, X.utils.json_to_sheet(A), 'PO summary');
    X.utils.book_append_sheet(wb, X.utils.json_to_sheet(B.length ? B : [{ Note: 'Koi pending line nahi' }]), 'Pending lines');
    X.utils.book_append_sheet(wb, X.utils.json_to_sheet(C), 'Supplier pending');
    X.writeFile(wb, 'Supplier-PO-pending-' + today() + '.xlsx'); toast('Excel download: ' + A.length + ' POs');
  }).catch(function () { csv(A, 'Supplier-PO-summary'); if (B.length) csv(B, 'Supplier-PO-pending-lines'); toast('Excel load nahi hua, CSV download kiya'); });
}

function vPO(v, p) {
  if (!can('po')) return go('/q');
  if (p === '/po/new') return vPOForm(v, null);
  if (p.indexOf('/po/edit/') === 0) return call('poGet', { id: Number(p.slice(9)) }).then(function (r) { vPOForm(v, r); }).catch(poFail);
  if (/^\/po\/\d+$/.test(p)) return vPODetail(v, Number(p.slice(4)));
  var q = hashQuery(), tab = q.t || 'pos';
  v.innerHTML = '<h2>🏭 Supplier Purchase Orders</h2><div class="card muted center">Load ho raha hai...</div>';
  loadViewData('po', [{ a: 'poData', d: {} }], function (rs) {
    var r = rs[0]; if (!r || !r.ok) { v.innerHTML = '<h2>🏭 Supplier Purchase Orders</h2><div class="card">' + (r && /Unknown action/i.test(r.error) ? h(PO_DEPLOY_MSG) : h((r && r.error) || 'Error')) + '</div>'; return; }
    drawPO(v, r.data, q, tab);
  });
}
function drawPO(v, d, q, tab) {
  var sups = d.suppliers || [], brands = {}; d.pos.forEach(function (s) { if (s.brand) brands[s.brand] = 1; }); sups.forEach(function (s) { String(s.brands || '').split(',').forEach(function (b) { b = b.trim(); if (b) brands[b] = 1; }); });
  var fSup = q.sup || '', fBrand = q.brand || '', fSt = q.st || 'live', fOver = q.over === '1', fq = (q.q || '').toUpperCase();
  function keep(s) {
    if (fSup && String(s.supplier_id) !== fSup) return false; if (fBrand && s.brand !== fBrand) return false;
    if (fSt === 'live' && !(s.status === 'open' || s.status === 'partial')) return false; if (fSt !== 'live' && fSt !== 'all' && s.status !== fSt) return false;
    if (fOver && !s.overdue) return false; return true;
  }
  var pos = d.pos.filter(keep), keepIds = {}; pos.forEach(function (s) { keepIds[s.id] = 1; });
  var lines = d.lines.filter(function (l) { return keepIds[l.po_id]; });
  if (fq) { var hitPo = {}; lines.forEach(function (l) { if ((l.item_code + ' ' + l.description + ' ' + l.colour).toUpperCase().indexOf(fq) >= 0) hitPo[l.po_id] = 1; }); pos = pos.filter(function (s) { return hitPo[s.id] || (s.po_no + ' ' + s.supplier_name + ' ' + s.remarks).toUpperCase().indexOf(fq) >= 0; }); keepIds = {}; pos.forEach(function (s) { keepIds[s.id] = 1; }); lines = lines.filter(function (l) { return keepIds[l.po_id] && (!fq || (l.item_code + ' ' + l.description + ' ' + l.colour + ' ' + l.po_no + ' ' + l.supplier_name).toUpperCase().indexOf(fq) >= 0); }); }
  var sums = supSummary(pos), live = d.pos.filter(function (s) { return s.status === 'open' || s.status === 'partial'; });
  var kp = live.reduce(function (a, s) { return a + s.pending; }, 0), ko = live.filter(function (s) { return s.overdue; }).length;
  var TABS = [['pos', 'POs'], ['sup', 'Supplier-wise pending'], ['lines', 'Pending lines'], ['master', 'Supplier master']];
  var filt = tab === 'master' ? '' : '<div class="card"><div class="grid4">' +
    '<div><label>Supplier</label><select id="po_fs"><option value="">Sab suppliers</option>' + sups.map(function (s) { return '<option value="' + s.id + '"' + (String(s.id) === fSup ? ' selected' : '') + '>' + h(poSupLabel(s)) + '</option>'; }).join('') + '</select></div>' +
    '<div><label>Brand</label><select id="po_fb"><option value="">Sab brands</option>' + Object.keys(brands).sort().map(function (b) { return '<option' + (b === fBrand ? ' selected' : '') + '>' + h(b) + '</option>'; }).join('') + '</select></div>' +
    '<div><label>Status</label><select id="po_fst">' + [['live', 'Open + Partial (pending)'], ['open', 'Open'], ['partial', 'Partially received'], ['completed', 'Completed'], ['closed_short', 'Closed short'], ['all', 'Sab']].map(function (x) { return '<option value="' + x[0] + '"' + (x[0] === fSt ? ' selected' : '') + '>' + x[1] + '</option>'; }).join('') + '</select></div>' +
    '<div><label>Search (PO / style / colour)</label><input id="po_fq" value="' + h(q.q || '') + '" placeholder="PO-2627 / C9-1001"></div></div>' +
    '<label class="radio small"><input type="checkbox" id="po_fo"' + (fOver ? ' checked' : '') + '> Sirf overdue (expected date nikal gayi)</label>' +
    '<div class="row" style="margin-top:6px"><button class="sm" id="po_x" style="flex:0 0 auto">⬇ Excel export</button><span class="small muted">' + pos.length + ' PO · pending ' + qn(pos.reduce(function (a, s) { return a + s.pending; }, 0)) + ' pcs</span></div></div>';
  v.innerHTML = '<div class="row"><h2 style="flex:1 1 auto">🏭 Supplier Purchase Orders</h2><a class="btn primary sm" href="#/po/new" style="flex:0 0 auto">+ Naya PO</a></div>' +
    '<div class="grid4" style="margin-bottom:10px"><div class="kpi"><b>' + live.length + '</b><span>Open POs</span></div><div class="kpi"><b>' + qn(kp) + '</b><span>Pending pcs</span></div><div class="kpi"><b class="' + (ko ? 'short' : '') + '">' + ko + '</b><span>Overdue POs</span></div><div class="kpi"><b>' + sups.filter(function (s) { return Number(s.active) !== 0; }).length + '</b><span>Active suppliers</span></div></div>' +
    '<div class="seg" id="po_tabs">' + TABS.map(function (x) { return '<button type="button" class="sm' + (x[0] === tab ? ' on' : '') + '" data-t="' + x[0] + '">' + x[1] + '</button>'; }).join('') + '</div>' + filt + '<div id="po_body"></div>';
  Array.prototype.forEach.call(v.querySelectorAll('#po_tabs button'), function (b) { b.onclick = function () { poQ({ t: b.dataset.t === 'pos' ? '' : b.dataset.t }); }; });
  if ($('po_fs')) {
    $('po_fs').onchange = function () { poQ({ sup: val('po_fs') }); }; $('po_fb').onchange = function () { poQ({ brand: val('po_fb') }); }; $('po_fst').onchange = function () { poQ({ st: val('po_fst') === 'live' ? '' : val('po_fst') }); };
    $('po_fo').onchange = function () { poQ({ over: $('po_fo').checked ? '1' : '' }); }; $('po_fq').onchange = function () { poQ({ q: val('po_fq') }); };
    $('po_x').onclick = function () { poExport(d, pos, lines, sums); };
  }
  var B = $('po_body');
  if (tab === 'pos') {
    lazyList(B, pos, function (s) {
      return '<a class="card" href="#/po/' + s.id + '" style="display:block;text-decoration:none;color:inherit"><div class="row"><b style="flex:1 1 auto">' + h(s.po_no) + ' · ' + h(s.supplier_name) + '</b><span class="pills" style="flex:0 1 auto">' + poPill(s) + '</span></div>' +
        '<div class="small muted">' + h(dmy(s.po_date)) + (s.brand ? ' · ' + h(s.brand) : '') + (s.expected_date ? ' · Expected ' + h(dmy(s.expected_date)) : '') + ' · ' + s.lines + ' lines' + (s.last_receipt ? ' · Last receipt ' + h(dmy(s.last_receipt)) : '') + '</div>' +
        '<div class="small">Ordered <b>' + qn(s.ordered) + '</b> · Received <b>' + qn(s.received) + '</b> · Pending <b class="' + (s.pending ? 'short' : '') + '">' + qn(s.pending) + '</b>' + (s.excess ? ' · <span class="short">Excess ' + qn(s.excess) + '</span>' : '') + (s.short_closed_qty ? ' · Short closed ' + qn(s.short_closed_qty) : '') + ' · <b>' + s.pct + '%</b></div>' + poBar(s.pct) + '</a>';
    }, { empty: '<div class="card center muted">Is filter mein koi PO nahi. <a href="#/po/new">+ Naya PO</a></div>' });
  } else if (tab === 'sup') {
    B.innerHTML = '<div class="card"><h3>Supplier-wise pending</h3>' + (sums.length ? table(sums, [['supplier_name', 'Supplier', function (x, r) { return '<a href="javascript:void 0" data-sup="' + r.supplier_id + '">' + h(x) + '</a><div class="small muted">' + h(r.supplier_code || '') + '</div>'; }], ['open_pos', 'Open POs'], ['ordered', 'Ordered', qn], ['received', 'Received', qn], ['pending', 'Pending', function (x) { return '<b class="' + (x ? 'short' : '') + '">' + qn(x) + '</b>'; }], ['pct', '% done', function (x) { return x + '%' + poBar(x); }], ['overdue_pos', 'Overdue', function (x, r) { return x ? '<span class="short">' + x + ' PO / ' + qn(r.overdue_pending) + ' pcs</span>' : '-'; }], ['oldest_expected', 'Oldest expected', dmy]]) : '<p class="muted small">Koi PO nahi.</p>') + '</div>';
    Array.prototype.forEach.call(B.querySelectorAll('[data-sup]'), function (a) { a.onclick = function () { poQ({ t: '', sup: a.dataset.sup }); }; });
  } else if (tab === 'lines') {
    var pl = lines.filter(function (l) { return l.pending > 0 || l.excess > 0; });
    B.innerHTML = '<div class="card"><h3>Pending lines (' + pl.length + ')</h3>' + (pl.length ? table(pl, [['po_no', 'PO', function (x, r) { return '<a href="#/po/' + r.po_id + '">' + h(x) + '</a>'; }], ['supplier_name', 'Supplier'], ['item_code', 'Style'], ['colour', 'Colour'], ['size', 'Size'], ['ordered_qty', 'Ordered', qn], ['received', 'Recd', qn], ['pending', 'Pending', function (x) { return '<b class="short">' + qn(x) + '</b>'; }], ['excess', 'Excess', function (x) { return x ? '<span class="short">' + qn(x) + '</span>' : ''; }], ['expected_date', 'Expected', function (x, r) { return h(dmy(x)) + (r.overdue ? ' <span class="pill sla-late">late</span>' : ''); }]]) : '<p class="muted small">Koi pending line nahi.</p>') + '</div>';
  } else vSupplierMaster(B, d);
}
function supSummary(pos) {
  var by = {};
  pos.forEach(function (s) { var k = s.supplier_id, x = by[k] || (by[k] = { supplier_id: s.supplier_id, supplier_code: s.supplier_code, supplier_name: s.supplier_name, pos: 0, open_pos: 0, ordered: 0, received: 0, pending: 0, excess: 0, overdue_pos: 0, overdue_pending: 0, oldest_expected: '', capped: 0 });
    x.pos++; x.ordered += s.ordered; x.received += s.received; x.excess += s.excess; x.capped += s.ordered * s.pct / 100;
    if (s.status === 'open' || s.status === 'partial') { x.open_pos++; x.pending += s.pending; if (s.expected_date && (!x.oldest_expected || s.expected_date < x.oldest_expected)) x.oldest_expected = s.expected_date; }
    if (s.overdue) { x.overdue_pos++; x.overdue_pending += s.pending; } });
  return Object.keys(by).map(function (k) { var x = by[k]; x.pct = x.ordered ? Math.round(x.capped / x.ordered * 1000) / 10 : 0; delete x.capped; return x; }).sort(function (a, b) { return b.pending - a.pending; });
}

// ---- Supplier master (list, add / edit, import with preview)
function vSupplierMaster(B, d) {
  var list = d.suppliers || [];
  B.innerHTML = '<div class="card"><div class="row"><h3 style="flex:1 1 auto">Supplier master (' + list.length + ')</h3><button class="sm primary" id="sm_add" style="flex:0 0 auto">+ Supplier</button></div>' +
    '<input id="sm_q" placeholder="Search naam / code / brand / city">' + '<div id="sm_list"></div></div>' +
    '<div class="card" id="sm_imp"><h3>Supplier master import</h3><p class="small">1) Template download karein: <a href="Supplier_Master_Template.xlsx" download>⬇ XLSX template</a> · <a href="javascript:void 0" id="sm_csv">⬇ CSV template</a>. 2) Suppliers bharein (EXAMPLE row skip hoti hai). 3) File upload karein, preview check karein, phir Save.</p>' +
    '<p class="small muted">Match: pehle Supplier Code, phir Supplier Name. Khali cell = purani value same rahegi. Code khali ho to naya code (SUP0001...) apne aap. Koi supplier delete nahi hota (band karne ke liye Active = N).</p>' +
    '<label>CSV ya XLSX file</label><input type="file" id="sm_file" accept=".csv,.xlsx,.xls"><div id="sm_prev"></div></div>';
  function draw() {
    var qq = val('sm_q').toUpperCase(), f = list.filter(function (s) { return !qq || [s.supplier_code, s.name, s.brands, s.city, s.contact_person].join(' ').toUpperCase().indexOf(qq) >= 0; });
    $('sm_list').innerHTML = f.length ? table(f, [['supplier_code', 'Code'], ['name', 'Supplier', function (x, r) { return '<b>' + h(x) + '</b>' + (Number(r.active) === 0 ? ' <span class="pill st-cancelled">Inactive</span>' : '') + '<div class="small muted">' + h(r.gstin || '') + '</div>'; }], ['brands', 'Brands'], ['contact_person', 'Contact', function (x, r) { return h(x || '') + (r.phone ? '<div class="small">' + h(r.phone) + '</div>' : ''); }], ['city', 'City'], ['payment_terms', 'Terms'], ['lead_time_days', 'Lead days'], ['id', '', function (x) { return '<button class="sm" data-sme="' + x + '">Edit</button>'; }]]) : '<p class="muted small">' + (list.length ? 'Koi match nahi.' : 'Abhi koi supplier nahi. + Supplier ya import se daalein.') + '</p>';
    Array.prototype.forEach.call(B.querySelectorAll('[data-sme]'), function (b) { b.onclick = function () { supplierSheet(list.filter(function (s) { return s.id === Number(b.dataset.sme); })[0]); }; });
  }
  draw(); $('sm_q').oninput = draw; $('sm_add').onclick = function () { supplierSheet(null); }; $('sm_csv').onclick = downloadSupplierTemplateCsv;
  $('sm_file').onchange = function () {
    var file = this.files[0]; if (!file) return;
    readFile(file).then(function (rows) {
      rows = rows.filter(function (r) { return Object.keys(r).some(function (k) { return String(r[k]).trim() !== ''; }); });
      if (!rows.length) throw new Error('File khali hai.');
      var headers = Object.keys(rows[0]);
      return call('supplierImportPreview', { rows: rows, headers: headers }).then(function (pv) { supplierPreview(pv, rows, headers, file.name); });
    }).catch(poFail);
  };
}
var SUP_FIELD_LBL = { supplier_code: 'Code', name: 'Name', brands: 'Brands', gstin: 'GSTIN', contact_person: 'Contact', phone: 'Phone', city: 'City', payment_terms: 'Terms', lead_time_days: 'Lead days', active: 'Active' };
function supplierPreview(pv, rows, headers, fileName) {
  var c = pv.counts, el = $('sm_prev'), ACT = { new: ['Naya', 'st-packed'], update: ['Update', 'st-billed'], same: ['Same', ''], error: ['Error', 'st-hold'], skip: ['Skip', 'st-cancelled'] };
  var mapped = Object.keys(pv.map || {}).map(function (k) { return SUP_FIELD_LBL[k] + ' ← "' + pv.map[k] + '"'; }).join(', ');
  var show = pv.rows.filter(function (r) { return r.action !== 'skip' || r.warnings.length; });
  el.innerHTML = '<h3 style="margin-top:12px">Preview: ' + h(fileName) + '</h3><div class="grid4"><div class="kpi"><b style="color:var(--good)">' + c.new + '</b><span>Naye</span></div><div class="kpi"><b style="color:#1b4f8a">' + c.update + '</b><span>Update</span></div><div class="kpi"><b>' + c.same + '</b><span>Same (koi change nahi)</span></div><div class="kpi"><b class="' + (c.error ? 'short' : '') + '">' + c.error + '</b><span>Error (save nahi honge)</span></div></div>' +
    '<p class="small muted">Columns: ' + h(mapped || '-') + '</p>' +
    table(show, [['row', 'Row'], ['action', 'Kya hoga', function (x) { return '<span class="pill ' + ACT[x][1] + '" style="white-space:nowrap">' + ACT[x][0] + '</span>'; }], ['code', 'Code'], ['name', 'Supplier'], ['changes', 'Details', function (x, r) {
      var bits = [];
      if (r.errors.length) bits.push('<span class="short">' + r.errors.map(h).join('<br>') + '</span>');
      if (r.action === 'new' && r.rec) bits.push(Object.keys(r.rec).filter(function (k) { return k !== 'supplier_code' && k !== 'name'; }).map(function (k) { return SUP_FIELD_LBL[k] + ': ' + h(k === 'active' ? (Number(r.rec[k]) ? 'Y' : 'N') : r.rec[k]); }).join(' · '));
      if (r.action === 'same') bits.push('<span class="muted">Koi change nahi</span>');
      if (r.changes && r.changes.length) bits.push(r.changes.map(function (ch) { var yn = function (x) { return ch.field === 'active' ? (Number(x) ? 'Y' : 'N') : x; }; return SUP_FIELD_LBL[ch.field] + ': <s class="muted">' + h(yn(ch.from) || '-') + '</s> → <b>' + h(yn(ch.to)) + '</b>'; }).join('<br>'));
      if (r.warnings.length) bits.push('<span class="small" style="color:#8a5a00">⚠ ' + r.warnings.map(h).join('; ') + '</span>');
      return bits.join('<br>');
    }]]) +
    '<button class="primary big" id="sm_save" style="margin-top:10px"' + (c.new + c.update ? '' : ' disabled') + '>Save: ' + c.new + ' naye + ' + c.update + ' update' + (c.error ? ' (' + c.error + ' error rows chhod kar)' : '') + '</button>';
  $('sm_save').onclick = function () {
    if (!confirm(c.new + ' naye supplier aur ' + c.update + ' update save karein?' + (c.error ? ' ' + c.error + ' error rows save nahi hongi.' : ''))) return;
    call('supplierImport', { rows: rows, headers: headers, file_name: fileName }).then(function (r) { toast('Saved: ' + r.counts.new + ' naye, ' + r.counts.update + ' update' + (r.counts.error ? ', ' + r.counts.error + ' error skip' : '')); route(); }).catch(poFail);
  };
  el.scrollIntoView({ behavior: 'smooth', block: 'start' });
}
function supplierSheet(s) {
  s = s || { active: 1 };
  var F = [['supplier_code', 'Supplier code (khali = auto)'], ['name', 'Supplier name *'], ['brands', 'Brands (comma se)'], ['gstin', 'GSTIN'], ['contact_person', 'Contact person'], ['phone', 'Phone'], ['city', 'City'], ['payment_terms', 'Payment terms'], ['lead_time_days', 'Lead time (days)']];
  var d = sheet('<h3>' + (s.id ? 'Supplier edit' : 'Naya supplier') + '</h3><div class="grid2">' + F.map(function (f) { return '<div><label>' + f[1] + '</label><input id="sf_' + f[0] + '" value="' + h(s[f[0]] == null ? '' : s[f[0]]) + '"' + (f[0] === 'lead_time_days' ? ' type="number" min="0"' : '') + '></div>'; }).join('') + '</div>' +
    '<label class="radio"><input type="checkbox" id="sf_active"' + (Number(s.active) === 0 ? '' : ' checked') + '> Active</label>' + (s.id ? '<p class="small muted">Banaya: ' + h(s.created_by || '-') + ' ' + tm(s.created_at) + (s.updated_at ? ' · Last edit: ' + h(s.updated_by) + ' ' + tm(s.updated_at) : '') + '</p>' : '') +
    '<button class="primary big" id="sf_save">Save</button>');
  $('sf_save').onclick = function () {
    var o = { id: s.id || '' }; F.forEach(function (f) { o[f[0]] = val('sf_' + f[0]); }); o.active = $('sf_active').checked ? 'Y' : 'N';
    if (!o.name) return toast('Supplier name likhein', 'err');
    call('supplierSave', o).then(function (r) { d.remove(); toast('Saved: ' + r.supplier.supplier_code + (r.warnings && r.warnings.length ? ' (⚠ ' + r.warnings.join('; ') + ')' : '')); route(); }).catch(poFail);
  };
}

// ---- PO create / edit
function vPOForm(v, ex) {
  var po = ex ? ex.po : null, rows = ex ? ex.lines.map(function (l) { return { id: l.id, item_code: l.item_code, description: l.description, colour: l.colour, size: l.size, ordered_qty: l.ordered_qty, rate: l.rate, received: l.received }; }) : [{}, {}, {}];
  v.innerHTML = '<h2>' + (po ? 'PO edit: ' + h(po.po_no) : '+ Naya supplier PO') + '</h2><div class="card muted center">Load ho raha hai...</div>';
  call('poData', {}).then(function (d) {
    var sups = d.suppliers.filter(function (s) { return Number(s.active) !== 0 || (po && s.id === po.supplier_id); });
    if (!sups.length) { v.innerHTML = '<h2>+ Naya supplier PO</h2><div class="card">Pehle supplier master mein supplier daalein. <a href="#/po?t=master">Supplier master</a></div>'; return; }
    v.innerHTML = '<h2>' + (po ? 'PO edit: ' + h(po.po_no) : '+ Naya supplier PO') + '</h2><div class="card"><div class="grid2">' +
      '<div><label>Supplier *</label><select id="pf_sup"><option value="">Chunein</option>' + sups.map(function (s) { return '<option value="' + s.id + '"' + (po && s.id === po.supplier_id ? ' selected' : '') + '>' + h(poSupLabel(s)) + '</option>'; }).join('') + '</select></div>' +
      '<div><label>Brand</label><input id="pf_brand" list="pf_bl" value="' + h(po ? po.brand : '') + '"><datalist id="pf_bl"></datalist></div>' +
      '<div><label>PO date</label><input id="pf_date" type="date" value="' + h(po ? po.po_date : today()) + '"></div>' +
      '<div><label>Expected date</label><input id="pf_exp" type="date" value="' + h(po ? po.expected_date : '') + '"></div></div>' +
      '<label>Remarks</label><input id="pf_rem" value="' + h(po ? po.remarks : '') + '" placeholder="Season / scheme / note">' +
      (po ? '<p class="small muted">PO no ' + h(po.po_no) + ' (same rahega)</p>' : '<p class="small muted">PO no save karte waqt apne aap banega (PO-' + fyLocal(today()) + '-0001...)</p>') + '</div>' +
      '<div class="card"><div class="row"><h3 style="flex:1 1 auto">Lines</h3><span class="small muted" id="pf_tot" style="flex:0 0 auto"></span></div><div class="tw"><table id="pf_tbl"></table></div>' +
      '<div class="row" style="margin-top:8px"><button class="sm" id="pf_add">+ Line</button><button class="sm" id="pf_add10">+10 lines</button><button class="sm" id="pf_paste">📋 Excel se paste</button><label class="btn sm" style="margin:0">⬆ Lines file<input type="file" id="pf_file" accept=".csv,.xlsx,.xls" style="display:none"></label><a class="small" href="javascript:void 0" id="pf_tpl" style="flex:0 0 auto">⬇ Lines template</a></div></div>' +
      '<button class="primary big" id="pf_save">' + (po ? 'Save changes' : 'PO save karein') + '</button> <a class="btn big" href="' + (po ? '#/po/' + po.id : '#/po') + '" style="margin-top:8px">Cancel</a>';
    function supOf() { return sups.filter(function (s) { return String(s.id) === val('pf_sup'); })[0]; }
    function onSup(first) {
      var s = supOf(), bl = s ? String(s.brands || '').split(',').map(function (x) { return x.trim(); }).filter(String) : [];
      $('pf_bl').innerHTML = bl.concat(BRANDS).map(function (b) { return '<option value="' + h(b) + '">'; }).join('');
      if (!first && s) { if (bl.length && !val('pf_brand')) $('pf_brand').value = bl[0]; if (Number(s.lead_time_days) > 0 && !val('pf_exp')) $('pf_exp').value = addDaysLocal(val('pf_date') || today(), Number(s.lead_time_days)); }
    }
    $('pf_sup').onchange = function () { onSup(false); }; onSup(true);
    function sync() { Array.prototype.forEach.call($('pf_tbl').querySelectorAll('[data-r]'), function (inp) { rows[Number(inp.dataset.r)][inp.dataset.k] = inp.value; }); }
    function draw() {
      var K = [['item_code', 'Style / item *', 9], ['description', 'Description', 12], ['colour', 'Colour', 6], ['size', 'Size', 4], ['ordered_qty', 'Qty *', 5], ['rate', 'Rate', 5]];
      $('pf_tbl').innerHTML = '<tr><th>#</th>' + K.map(function (k) { return '<th>' + k[1] + '</th>'; }).join('') + '<th></th></tr>' + rows.map(function (r, i) {
        return '<tr><td>' + (i + 1) + '</td>' + K.map(function (k) { return '<td><input data-r="' + i + '" data-k="' + k[0] + '" value="' + h(r[k[0]] == null ? '' : r[k[0]]) + '" size="' + k[2] + '"' + (k[0] === 'ordered_qty' || k[0] === 'rate' ? ' inputmode="decimal"' : '') + ' style="min-width:' + (k[2] * 9) + 'px;padding:8px"></td>'; }).join('') +
          '<td>' + (Number(r.received) ? '<span class="small muted" title="Received">recd ' + qn(r.received) + '</span>' : '<button class="sm" data-del="' + i + '" title="Line hatao">✕</button>') + '</td></tr>';
      }).join('');
      Array.prototype.forEach.call($('pf_tbl').querySelectorAll('input'), function (inp) { inp.oninput = function () { rows[Number(inp.dataset.r)][inp.dataset.k] = inp.value; tot(); }; inp.onpaste = function (e) { var t = (e.clipboardData || window.clipboardData).getData('text'); if (/\t|\n/.test(t.trim())) { e.preventDefault(); sync(); addCells(poPasteRows(t)); } }; });
      Array.prototype.forEach.call($('pf_tbl').querySelectorAll('[data-del]'), function (b) { b.onclick = function () { sync(); rows.splice(Number(b.dataset.del), 1); if (!rows.length) rows.push({}); draw(); }; });
      tot();
    }
    function tot() { var n = 0, q = 0, val2 = 0; rows.forEach(function (r) { var x = Number(String(r.ordered_qty || '').replace(/,/g, '')); if (x > 0) { n++; q += x; if (Number(r.rate) > 0) val2 += x * Number(r.rate); } }); $('pf_tot').textContent = n + ' lines · ' + qn(q) + ' pcs' + (val2 ? ' · ' + inr(val2) : ''); }
    function blankRow(r) { return !r.id && !String(r.item_code || '').trim() && !String(r.description || '').trim() && !String(r.ordered_qty || '').trim(); }
    function addCells(cells) {
      var got = poLinesFromCells(cells); if (!got.length) return toast('Paste mein koi line nahi mili', 'err');
      rows = rows.filter(function (r) { return !blankRow(r); }).concat(got); draw(); toast(got.length + ' lines add hui');
    }
    $('pf_add').onclick = function () { sync(); rows.push({}); draw(); }; $('pf_add10').onclick = function () { sync(); for (var i = 0; i < 10; i++) rows.push({}); draw(); };
    $('pf_tpl').onclick = downloadPoLineTemplateCsv;
    $('pf_paste').onclick = function () {
      var dd = sheet('<h3>Excel se lines paste</h3><p class="small">Excel mein columns: <b>' + PO_LINE_HEAD.join(', ') + '</b>. Header row ho to columns naam se match honge. Copy karke yahan paste karein.</p><textarea id="pp_t" rows="8" style="width:100%" placeholder="C9-1001\tClassic brief\tBlack\t90\t120\t145"></textarea><button class="primary big" id="pp_ok" style="margin-top:8px">Lines add karein</button>');
      $('pp_ok').onclick = function () { sync(); var cells = poPasteRows(val('pp_t')); dd.remove(); addCells(cells); };
    };
    $('pf_file').onchange = function () { var f = this.files[0]; if (!f) return; readFile(f).then(function (objs) { sync(); addCells(poObjRowsToCells(objs)); }).catch(poFail); this.value = ''; };
    draw();
    $('pf_save').onclick = function () {
      sync(); var sid = val('pf_sup'); if (!sid) return toast('Supplier chunein', 'err');
      var ls = rows.filter(function (r) { return !blankRow(r); });
      if (!ls.length) return toast('Kam se kam 1 line daalein', 'err');
      var payload = { id: po ? po.id : '', supplier_id: Number(sid), brand: val('pf_brand'), po_date: val('pf_date'), expected_date: val('pf_exp'), remarks: val('pf_rem'), lines: ls };
      call('poSave', payload).then(function (r) { toast((po ? 'Saved ' : 'PO ban gaya: ') + r.po_no); go('/po/' + r.id); }).catch(poFail);
    };
  }).catch(poFail);
}
function fyLocal(ymd) { var y = Number(ymd.slice(0, 4)), m = Number(ymd.slice(5, 7)), s = m >= 4 ? y : y - 1; return String(s).slice(2) + String(s + 1).slice(2); }

// ---- PO detail: lines, receive (GRN), receipts, log, close short / reopen
function vPODetail(v, id) {
  call('poGet', { id: id }).then(function (r) {
    var s = r.po, live = s.status === 'open' || s.status === 'partial', mgr = can('pomgr'), corr = false;
    v.innerHTML = '<div class="row"><a href="#/po" class="btn sm" style="flex:0 0 auto">← POs</a><h2 style="flex:1 1 auto">' + h(s.po_no) + '</h2></div>' +
      '<div class="card"><div class="row"><b style="flex:1 1 auto">' + h(s.supplier_name) + ' <span class="small muted">' + h(s.supplier_code || '') + '</span></b><span class="pills" style="flex:0 1 auto">' + poPill(s) + '</span></div>' +
      '<div class="small muted">PO date ' + h(dmy(s.po_date)) + (s.brand ? ' · Brand <b>' + h(s.brand) + '</b>' : '') + (s.expected_date ? ' · Expected ' + h(dmy(s.expected_date)) : '') + (r.supplier && r.supplier.payment_terms ? ' · Terms ' + h(r.supplier.payment_terms) : '') + (r.supplier && r.supplier.phone ? ' · 📞 ' + h(r.supplier.phone) : '') + '</div>' +
      (s.remarks ? '<div class="small">' + h(s.remarks) + '</div>' : '') +
      '<div class="grid4" style="margin-top:8px"><div class="kpi"><b>' + qn(s.ordered) + '</b><span>Ordered</span></div><div class="kpi"><b>' + qn(s.received) + '</b><span>Received</span></div><div class="kpi"><b class="' + (s.pending ? 'short' : '') + '">' + qn(s.pending) + '</b><span>Pending</span></div><div class="kpi"><b>' + s.pct + '%</b><span>Fulfilled' + (s.excess ? ' · excess ' + qn(s.excess) : '') + '</span></div></div>' + poBar(s.pct) +
      (s.status === 'closed_short' ? '<p class="small"><b>Closed short</b> ' + qn(s.short_closed_qty) + ' pcs · ' + h(s.close_reason) + ' · ' + h(s.closed_by) + ' ' + tm(s.closed_at) + '</p>' : '') +
      (s.brand ? '<p class="small muted">' + h(s.brand) + ': ' + r.brand_orders.pending_orders + ' dealer orders bill se pehle (' + qn(r.brand_orders.pending_pcs) + ' pcs), ' + r.brand_orders.waiting_orders + ' "waiting for stock" par.</p>' : '') +
      '<div class="row" style="margin-top:6px">' + (live || s.status === 'completed' ? '<a class="btn sm" href="#/po/edit/' + s.id + '">✏️ Edit</a>' : '') + (mgr && live ? '<button class="sm danger" id="pd_close">Close short</button>' : '') + (mgr && s.status === 'closed_short' ? '<button class="sm" id="pd_reopen">Reopen</button>' : '') + (mgr && s.status !== 'closed_short' ? '<button class="sm" id="pd_corr">Correction (minus)</button>' : '') + '</div></div>' +
      (s.status !== 'closed_short' ? '<div class="card" id="pd_rcv"><h3 id="pd_rh">Maal aaya: receipt / GRN entry</h3><div class="grid2"><div><label>Receipt date</label><input id="pd_date" type="date" value="' + today() + '" max="' + today() + '"></div><div><label>Supplier invoice no</label><input id="pd_inv"></div><div><label>GRN no</label><input id="pd_grn"></div><div><label>Note</label><input id="pd_note" placeholder="Optional (correction mein reason zaroori)"></div></div>' +
        (can('view') && s.brand ? '<label class="radio small"><input type="checkbox" id="pd_mp"> "Purchase aaya" bhi mark karein: ' + h(s.brand) + ' ke pending orders ki nayi bill deadline = aane ka time + ' + h(((S.m && S.m.sla) || {}).purchase_grace_hours || 24) + ' ghante</label><div id="pd_mpt" class="hidden"><label>Kab aaya (date-time)</label><input id="pd_at" type="datetime-local" value="' + istNowLocal() + '"></div>' : '') +
        '<div class="row" style="margin-top:6px"><button class="sm" id="pd_fill">Sab pending bhar do</button><button class="sm" id="pd_clr">Clear</button></div></div>' : '') +
      '<div class="card"><h3>Lines</h3><div class="tw"><table id="pd_lines"></table></div><div id="pd_go"></div></div>' +
      '<div class="card"><h3>Receipts (' + r.receipts.length + ')</h3>' + (r.receipts.length ? table(r.receipts, [['receipt_date', 'Date', dmy], ['label', 'Line'], ['qty', 'Qty', function (x, rr) { return '<b class="' + (Number(x) < 0 ? 'short' : '') + '">' + qn(x) + '</b>' + (Number(rr.excess_qty) ? ' <span class="pill st-hold">excess ' + qn(rr.excess_qty) + '</span>' : ''); }], ['invoice_no', 'Invoice'], ['grn_no', 'GRN'], ['note', 'Note', function (x, rr) { return h(x) + (rr.purchase_received_id ? ' <span class="pill sla-wait">Purchase aaya</span>' : ''); }], ['by_name', 'Kisne', function (x, rr) { return h(x) + '<div class="small muted">' + tm(rr.created_at) + '</div>'; }]]) : '<p class="muted small">Abhi koi receipt nahi.</p>') + '</div>' +
      '<div class="card"><details><summary class="small"><b>History / log (' + r.log.length + ')</b></summary><ul class="tl">' + r.log.map(function (g) { return '<li class="done"><b>' + h(g.action.replace(/_/g, ' ')) + '</b> · ' + h(g.by_name) + ' (' + h(g.role) + ') · ' + tm(g.at) + '<div class="small">' + h(g.note) + '</div></li>'; }).join('') + '</ul></details></div>';
    function drawLines() {
      var canRcv = s.status !== 'closed_short';
      $('pd_lines').innerHTML = '<tr><th>Style / colour / size</th><th>Ordered</th><th>Recd</th><th>Pending</th>' + (canRcv ? '<th>' + (corr ? 'Minus qty' : 'Ab aaya') + '</th>' : '') + '</tr>' + r.lines.map(function (l) {
        return '<tr><td><b>' + h(l.item_code) + '</b>' + [l.colour, l.size].filter(String).map(function (x) { return ' · ' + h(x); }).join('') + (l.description ? '<div class="small muted">' + h(l.description) + '</div>' : '') + '</td><td>' + qn(l.ordered_qty) + '</td><td>' + qn(l.received) + (l.excess ? ' <span class="pill st-hold">+' + qn(l.excess) + '</span>' : '') + '</td><td>' + (s.status === 'closed_short' ? '<span class="muted">0</span>' : '<b class="' + (l.pending ? 'short' : '') + '">' + qn(l.pending) + '</b>') + '</td>' +
          (canRcv ? '<td><input data-rl="' + l.id + '" inputmode="decimal" style="width:80px;padding:8px" placeholder="' + (corr ? '-' : (l.pending ? qn(l.pending) : '0')) + '"></td>' : '') + '</tr>';
      }).join('');
      if (canRcv) $('pd_go').innerHTML = '<p class="small muted" id="pd_sum"></p><button class="' + (corr ? 'warn' : 'good') + ' big" id="pd_save">' + (corr ? 'Correction save karein' : 'Receipt save karein') + '</button>';
      Array.prototype.forEach.call(v.querySelectorAll('[data-rl]'), function (i) { i.oninput = sumR; });
      if ($('pd_save')) $('pd_save').onclick = save;
      sumR();
    }
    function inputs() { return Array.prototype.map.call(v.querySelectorAll('[data-rl]'), function (i) { var q = i.value.trim(); if (corr && q && Number(q) > 0) q = String(-Number(q)); return { line_id: Number(i.dataset.rl), qty: q }; }).filter(function (x) { return x.qty !== '' && Number(x.qty) !== 0; }); }
    function sumR() { var el = $('pd_sum'); if (!el) return; var ls = inputs(), t = ls.reduce(function (a, x) { return a + (Number(x.qty) || 0); }, 0), over = 0; ls.forEach(function (x) { var l = r.lines.filter(function (y) { return y.id === x.line_id; })[0]; if (l && Number(x.qty) > l.pending) over += Number(x.qty) - l.pending; }); el.innerHTML = ls.length ? ls.length + ' lines · ' + qn(t) + ' pcs' + (over > 0 && !corr ? ' · <span class="short">⚠ ' + qn(over) + ' pcs pending se zyada (excess)</span>' : '') : 'Jis line ka maal aaya uski qty daalein.'; }
    function save(allow) {
      var ls = inputs(); if (!ls.length) return toast('Kisi line mein qty daalein', 'err');
      var mp = $('pd_mp') && $('pd_mp').checked && !corr;
      var payload = { po_id: s.id, receipt_date: val('pd_date'), invoice_no: val('pd_inv'), grn_no: val('pd_grn'), note: val('pd_note'), lines: ls, correction: corr ? 1 : 0, mark_purchase: mp ? 1 : 0, received_at: mp ? val('pd_at') : '', allow_excess: allow === true ? 1 : 0 };
      if (!corr && !payload.invoice_no && !payload.grn_no) return toast('Supplier invoice no ya GRN no daalein', 'err');
      if (corr && payload.note.length < 3) return toast('Correction ka reason Note mein likhein', 'err');
      call('poReceive', payload).then(function (x) {
        if (x.need_confirm) {
          var msg = 'Pending se zyada maal (excess):\n' + x.excess.map(function (e) { return e.label + ': pending ' + qn(e.pending) + ', aaya ' + qn(e.qty) + ' (+' + qn(e.over) + ')'; }).join('\n') + '\n\nPhir bhi save karein?';
          if (confirm(msg)) save(true); return;
        }
        toast('Saved ' + qn(x.total) + ' pcs · PO ' + PO_ST_LBL[x.po.status] + (x.excess && x.excess.length ? ' · excess warning' : '') + (x.purchase ? ' · ' + x.purchase.orders_updated + ' orders ki nayi deadline' : ''));
        vPODetail(v, s.id);
      }).catch(poFail);
    }
    drawLines();
    if ($('pd_fill')) $('pd_fill').onclick = function () { if (corr) return; Array.prototype.forEach.call(v.querySelectorAll('[data-rl]'), function (i) { var l = r.lines.filter(function (y) { return y.id === Number(i.dataset.rl); })[0]; i.value = l && l.pending ? l.pending : ''; }); sumR(); };
    if ($('pd_clr')) $('pd_clr').onclick = function () { Array.prototype.forEach.call(v.querySelectorAll('[data-rl]'), function (i) { i.value = ''; }); sumR(); };
    if ($('pd_mp')) $('pd_mp').onchange = function () { $('pd_mpt').classList.toggle('hidden', !$('pd_mp').checked); };
    if ($('pd_corr')) $('pd_corr').onclick = function () { corr = !corr; $('pd_corr').classList.toggle('warn', corr); $('pd_rh').textContent = corr ? 'Correction: galat receipt ki qty minus karein (reason zaroori)' : 'Maal aaya: receipt / GRN entry'; drawLines(); };
    if ($('pd_close')) $('pd_close').onclick = function () {
      var dd = sheet('<h3>Close short: ' + h(s.po_no) + '</h3><p class="small">Pending <b>' + qn(s.pending) + ' pcs</b> ab nahi aayenge. PO "Closed short" ho jayega (baad mein Reopen ho sakta hai).</p><label>Reason *</label><input id="pc_r" placeholder="Supplier ne style band kar di / season khatam"><button class="danger big" id="pc_ok" style="margin-top:8px">Close short karein</button>');
      $('pc_ok').onclick = function () { var why = val('pc_r'); if (why.length < 3) return toast('Reason likhein', 'err'); call('poClose', { id: s.id, reason: why }).then(function () { dd.remove(); toast('PO closed short'); vPODetail(v, s.id); }).catch(poFail); };
    };
    if ($('pd_reopen')) $('pd_reopen').onclick = function () { var why = prompt('Reopen ka reason?'); if (!why) return; call('poReopen', { id: s.id, reason: why }).then(function () { toast('PO reopen'); vPODetail(v, s.id); }).catch(poFail); };
  }).catch(poFail);
}

// ---------------- admin

// ---------------- Kal ki delivery + van day log
function vKalDelivery(v) {
  if (!can('delivery')) return go('/q');
  var day = LS.getItem('imw_kal') || '';
  function load(d) {
    var payload = d ? { date: d } : { tomorrow: 1 };
    call('kalDelivery', payload).then(function (r) {
      day = r.date; LS.setItem('imw_kal', day);
      var logs = {}; (r.van_logs || []).forEach(function (x) { logs[x.van] = x; });
      v.innerHTML = '<div class="row"><h2>Kal / plan delivery</h2><input type="date" id="kd" value="' + h(day) + '"><button class="sm" id="kr">Refresh van log</button></div>' +
        '<p class="small muted">Option ' + h(r.option || (S.m.van_plan && S.m.van_plan.option) || 'A') + ' • ' + (r.orders || []).length + ' open orders for ' + h(dmy(day)) + '</p>' +
        (feat('scheduled_delivery') ? '<div class="card" id="sdbox"></div>' : '<div class="card small muted">Scheduling ke liye IM Warehouse backend Code_v70 deploy karein.</div>') +
        '<div class="card"><h3>Per van summary</h3>' + table(r.summary || [], [['van', 'Van'], ['stops', 'Stops'], ['orders', 'Orders'], ['pcs', 'Pcs', pcs], ['value', 'Value', inr], ['areas', 'Areas']]) + '</div>' +
        (r.summary || []).map(function (s) {
          var lg = logs[s.van] || {};
          return '<div class="card"><h3>' + h(s.van) + ' — km log</h3><div class="small muted">Planned: ' + s.stops + ' stops • ' + s.orders + ' orders • ' + pcs(s.pcs) + ' • ' + inr(s.value) + '</div>' +
            '<div class="grid2"><div><label>Start km</label><input id="sk_' + h(s.van) + '" inputmode="numeric" value="' + h(lg.start_km != null ? lg.start_km : '') + '"></div><div><label>End km</label><input id="ek_' + h(s.van) + '" inputmode="numeric" value="' + h(lg.end_km != null ? lg.end_km : '') + '"></div></div>' +
            '<div class="small muted">Running: ' + (lg.running_km !== '' && lg.running_km != null ? h(lg.running_km) + ' km' : '—') + (lg.note ? ' • ' + h(lg.note) : '') + '</div>' +
            '<button class="primary" data-van="' + h(s.van) + '" style="margin-top:8px">Save km</button></div>';
        }).join('') +
        '<div class="card"><h3>Orders</h3>' + (r.orders || []).map(function (o) { return card(o); }).join('') + (!(r.orders || []).length ? '<p class="muted">Is din koi open plan order nahi.</p>' : '') + '</div>';
      if (feat('scheduled_delivery')) sdMount(v, day, load);
      $('kd').onchange = function () { load(val('kd')); };
      $('kr').onclick = function () { call('refreshVanLog', { date: day }).then(function () { toast('Van log refreshed'); load(day); }).catch(fail); };
      Array.prototype.forEach.call(document.querySelectorAll('[data-van]'), function (b) {
        b.onclick = function () {
          var van = b.getAttribute('data-van');
          call('saveVanLog', { date: day, van: van, start_km: val('sk_' + van), end_km: val('ek_' + van) }).then(function () { toast('Km saved'); load(day); }).catch(fail);
        };
      });
    }).catch(fail);
  }
  load(day || null);
}

// ---------------- Van plan (Warehouse Manager settings)
function vVanPlan(v) {
  if (!can('routes')) return go('/q');
  function draw() {
    Promise.all([call('routesList'), call('unmappedDealers')]).then(function (rr) {
      var R = rr[0], U = rr[1], opt = R.option || 'A';
      var routes = (R.routes || []).filter(function (x) { return Number(x.active) !== 0; }).sort(function (a, b) { return String(a.option).localeCompare(String(b.option)) || String(a.area).localeCompare(String(b.area)); });
      v.innerHTML = '<h2>Van plan</h2>' +
        '<div class="card"><h3>Active plan option</h3><p class="small muted">A = Minimum km (tighter days). B = Maximum volume (extra weekdays). Switch se open (not dispatched) orders recompute hote hain.</p>' +
        '<div class="row"><label class="chk"><input type="radio" name="vpo" value="A"' + (opt === 'A' ? ' checked' : '') + '> A — Minimum km</label><label class="chk"><input type="radio" name="vpo" value="B"' + (opt === 'B' ? ' checked' : '') + '> B — Maximum volume</label></div>' +
        '<div class="grid2"><div><label>Real-time cutoff (IST)</label><input id="vcut" value="' + h(R.realtime_cutoff || '20:00') + '" placeholder="20:00"></div></div>' +
        '<button class="primary" id="vpos" style="margin-top:8px">Save option + recompute</button> <button class="sm" id="vre">Recompute only</button></div>' +
                '<div class="card" style="border:2px solid #c0392b;background:#fff5f5"><div class="row"><h3 style="color:#c0392b">⚠ Unmapped dealers / zones — ' + (U.count || 0) + '</h3><span class="pill st-hold">option ' + h(U.option) + '</span></div>' +
        '<p class="small">WH orders mein aksar zone = <b>Unmapped</b> hota hai. Neeche list fix karein: Dealers → Area / zone badlein, ya Van plan mein route jodein. Open orders: <b>' + (U.open_orders_unmapped || 0) + '</b> unmapped/no-area, <b>' + (U.open_orders_no_plan || 0) + '</b> bina plan date.</p>' +
        (!(U.dealers || []).length ? '<p class="muted">Sab dealers map ho gaye 👍</p>' :
          (U.dealers || []).slice(0, 120).map(function (d) {
            return '<div class="chk"><a href="#/dl">' + h(d.name) + '</a> <span class="small"><b>' + h(d.area || '(no area)') + '</b>' + (d.zone ? ' • zone ' + h(d.zone) : '') + (d.why ? ' <span class="short">[' + h(d.why) + ']</span>' : '') + (d.kmpl ? ' • KMPL→' + h(d.kmpl) : '') + '</span></div>';
          }).join('') + (U.count > 120 ? '<p class="small muted">…aur ' + (U.count - 120) + ' — Dealers tab se search karein</p>' : '')) +
        '<div class="row" style="margin-top:8px;flex-wrap:wrap;gap:6px"><a class="btn sm danger" href="#/all" id="goUnmapped">Filter: Unmapped area orders</a><a class="btn sm" href="#/dl">Dealers</a>' +
        '</div></div>' +
        '<div class="card"><div class="row"><h3>Routes (' + routes.length + ')</h3><button class="sm" id="vseed">Seed area_day_master (110)</button></div>' +
        '<p class="small muted">Master: area_day_master.csv — 52 van + 3 courier (Gurgaon/Faridabad/Elan Epic) × options A/B. Closed days CSV closed_day se; Sheet Closed_Days tab bhi sync ho sakta hai baad mein.</p>' +
        table(routes, [['option', 'Opt'], ['area', 'Area'], ['van', 'Van'], ['weekdays', 'Days'], ['mode', 'Mode'], ['notes', 'Notes'], ['id', '', function (x) { return '<button class="sm" data-re="' + x + '">Edit</button>'; }]]) +
        '<details style="margin-top:8px"><summary><b>+ Route / area</b></summary><div class="grid2"><div><label>Area</label><input id="ra"></div><div><label>Van</label><select id="rv"><option value="">-</option>' + (R.vans || []).map(function (x) { return '<option>' + h(x) + '</option>'; }).join('') + '</select></div><div><label>Weekdays</label><input id="rw" placeholder="Mon,Wed"></div><div><label>Mode</label><select id="rm"><option>van</option><option>hand</option><option>courier</option></select></div><div><label>Option</label><select id="ro"><option>A</option><option>B</option></select></div><div><label>Notes</label><input id="rn"></div></div><button class="primary" id="rsa" style="margin-top:8px">Save route</button></details></div>' +
        '<div class="card"><h3>Market closed weekdays</h3>' + table(R.closed || [], [['area', 'Area'], ['closed_weekday', 'Closed'], ['id', '', function (x) { return '<button class="sm warn" data-mc="' + x + '">Hatao</button>'; }]]) +
        '<div class="row" style="margin-top:6px"><input id="mca" placeholder="Area"><input id="mcw" placeholder="Sun"><button id="mcs">Add</button></div></div>' +
        '<div class="card"><h3>Holidays</h3>' + table(R.holidays || [], [['date', 'Date', dmy], ['area', 'Area'], ['reason', 'Reason'], ['id', '', function (x) { return '<button class="sm warn" data-ho="' + x + '">Hatao</button>'; }]]) +
        '<div class="row" style="margin-top:6px"><input type="date" id="hd"><input id="ha" placeholder="ALL / area"><input id="hr" placeholder="Reason"><button id="hs">Add</button></div></div>' +
'<div class="card"><a class="btn sm" href="#/kal">🚐 Kal delivery + km log</a></div>';
      $('vpos').onclick = function () {
        var o = (document.querySelector('input[name=vpo]:checked') || {}).value || 'A';
        if (!confirm('Option ' + o + ' set karke sab open orders recompute karein?')) return;
        call('setVanPlanOption', { option: o, cutoff: val('vcut') }).then(function (r) { S.m = null; toast('Option ' + r.option + ' • updated ' + r.updated); draw(); }).catch(fail);
      };
      $('vre').onclick = function () { call('recomputePlans').then(function (r) { toast('Recomputed ' + r.updated); }).catch(fail); };
      if ($('goUnmapped')) $('goUnmapped').onclick = function (e) { e.preventDefault(); LS.setItem('imw_f', 'unmapped'); go('/all'); };
      function unmappedCsvEscape(v) { v = String(v == null ? '' : v); if (/[",\n\r]/.test(v)) return '"' + v.replace(/"/g, '""') + '"'; return v; }
      function downloadUnmappedCsv(rows, cols, name) {
        var lines = [cols.join(',')];
        (rows || []).forEach(function (r) { lines.push(cols.map(function (c) { return unmappedCsvEscape(r[c]); }).join(',')); });
        var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv' })); a.download = name + '-' + today() + '.csv'; a.click();
      }
      if ($('dlUnmappedTpl')) $('dlUnmappedTpl').onclick = function () {
        call('unmappedTemplate').then(function (T) {
          var cols = T.columns || ['dealer_id','dealer_name','city','current_area','current_zone','current_route','open_orders','why','suggested_area','suggested_van','suggested_weekdays','suggested_mode','new_area','new_zone','new_route','mode','notes'];
          downloadUnmappedCsv(T.rows || [], cols, 'unmapped-dealers-template');
          toast((T.count || 0) + ' rows • ' + (T.suggested_confident || 0) + ' suggested');
        }).catch(fail);
      };
      if ($('dlAreasList')) $('dlAreasList').onclick = function () {
        call('areasList').then(function (A) {
          downloadUnmappedCsv(A.areas || [], ['area','van','weekdays','mode','option'], 'valid-areas');
          toast((A.count || 0) + ' areas' + (A.from_seed ? ' (from seed — Routes empty)' : ''));
        }).catch(fail);
      };
      if ($('impUnmapped')) $('impUnmapped').onchange = function () {
        var file = this.files[0]; this.value = ''; if (!file) return;
        readFile(file).then(function (rows) {
          if (!rows.length) throw new Error('File khali hai');
          rows = rows.map(function (r) { var o = {}; Object.keys(r).forEach(function (k) { o[String(k).trim().toLowerCase()] = r[k]; }); return o; });
          var box = $('impUnmappedBox');
          box.innerHTML = '<p class="small">Preview…</p>';
          return call('importDealerAreas', { rows: rows, dry_run: 1, apply: 0 }).then(function (prev) {
            var errs = (prev.warnings || []).slice(0, 40).map(function (w) {
              return '<div class="small short">L' + h(w.line) + ' #' + h(w.dealer_id) + ': ' + h(w.msg) + '</div>';
            }).join('');
            var pv = (prev.preview || []).slice(0, 30).map(function (r) {
              return '<tr><td>' + h(r.dealer_id) + '</td><td>' + h(r.dealer_name) + '</td><td>' + h(r.new_area) + '</td><td>' + h(r.new_zone) + '</td><td>' + h(r.new_route) + '</td><td>' + h(r.mode) + '</td></tr>';
            }).join('');
            box.innerHTML = '<div class="card" style="background:#fff"><b>Preview:</b> ' + (prev.updated || 0) + ' update, ' + (prev.skipped || 0) + ' skip, ' + (prev.warnings_count || 0) + ' warnings' +
              (prev.routes_to_create && prev.routes_to_create.length ? ' • ' + prev.routes_to_create.length + ' areas create honge (tick below)' : '') +
              '<div class="tw" style="max-height:220px;overflow:auto;margin-top:6px"><table><tr><th>id</th><th>name</th><th>new_area</th><th>new_zone</th><th>new_route</th><th>mode</th></tr>' + pv + '</table></div>' +
              (errs ? '<details style="margin-top:6px"><summary>Warnings</summary>' + errs + '</details>' : '') +
              '<label class="chk" style="margin-top:8px"><input type="checkbox" id="impCreateAreas"> Create missing areas (Routes) — CSV mein van/weekdays / mode chahiye</label>' +
              '<div class="row" style="margin-top:8px"><button class="primary" id="impApply">Apply import</button><button class="sm" id="impCancel">Cancel</button></div></div>';
            $('impCancel').onclick = function () { box.innerHTML = ''; };
            $('impApply').onclick = function () {
              if (!confirm('Apply ' + (prev.updated || 0) + ' dealer updates?')) return;
              call('importDealerAreas', { rows: rows, apply: 1, dry_run: 0, create_missing_areas: $('impCreateAreas').checked ? 1 : 0 }).then(function (r) {
                toast('Updated ' + r.updated + ' • orders ' + (r.orders_recomputed || 0) + (r.routes_created ? ' • routes +' + r.routes_created : '') + (r.warnings_count ? ' • warn ' + r.warnings_count : ''));
                box.innerHTML = ''; draw();
              }).catch(fail);
            };
          });
        }).catch(fail);
      };
      $('vseed').onclick = function () { if (!confirm('area_day_master.csv seed load (110 rows, A+B)? Active plan B set hoga. Existing same area+option update.')) return; call('seedRoutesExample', { replace: 0 }).then(function (r) { toast('Seeded ' + r.seeded + ' routes • recompute ' + r.recomputed); draw(); }).catch(fail); };
      $('rsa').onclick = function () { call('saveRoute', { area: val('ra'), van: val('rv'), weekdays: val('rw'), mode: val('rm'), option: val('ro'), notes: val('rn') }).then(function () { toast('Route saved'); draw(); }).catch(fail); };
      $('mcs').onclick = function () { call('saveMarketClosed', { area: val('mca'), closed_weekday: val('mcw') }).then(function () { toast('Closed day saved'); draw(); }).catch(fail); };
      $('hs').onclick = function () { call('saveHoliday', { date: val('hd'), area: val('ha') || 'ALL', reason: val('hr') }).then(function () { toast('Holiday saved'); draw(); }).catch(fail); };
      Array.prototype.forEach.call(document.querySelectorAll('[data-re]'), function (b) {
        b.onclick = function () {
          var r = routes.filter(function (x) { return Number(x.id) === Number(b.getAttribute('data-re')); })[0]; if (!r) return;
          var d = sheet('<h3>Edit route</h3><label>Area</label><input id="era" value="' + h(r.area) + '"><label>Van</label><input id="erv" value="' + h(r.van) + '"><label>Weekdays</label><input id="erw" value="' + h(r.weekdays) + '"><label>Mode</label><select id="erm"><option' + (r.mode === 'van' ? ' selected' : '') + '>van</option><option' + (r.mode === 'hand' ? ' selected' : '') + '>hand</option><option' + (r.mode === 'courier' ? ' selected' : '') + '>courier</option></select><label>Option</label><select id="ero"><option' + (r.option === 'A' ? ' selected' : '') + '>A</option><option' + (r.option === 'B' ? ' selected' : '') + '>B</option></select><label>Notes</label><input id="ern" value="' + h(r.notes) + '"><label class="chk"><input type="checkbox" id="era2"' + (Number(r.active) !== 0 ? ' checked' : '') + '> Active</label><button class="primary big" id="ers" style="margin-top:10px">Save</button>');
          $('ers').onclick = function () { call('saveRoute', { id: r.id, area: val('era'), van: val('erv'), weekdays: val('erw'), mode: val('erm'), option: val('ero'), notes: val('ern'), active: $('era2').checked ? 1 : 0 }).then(function () { d.remove(); toast('Saved'); draw(); }).catch(fail); };
        };
      });
      Array.prototype.forEach.call(document.querySelectorAll('[data-mc]'), function (b) {
        b.onclick = function () { if (!confirm('Hataein?')) return; call('saveMarketClosed', { id: Number(b.getAttribute('data-mc')), remove: 1, area: ' ', closed_weekday: 'Sun' }).then(draw).catch(fail); };
      });
      Array.prototype.forEach.call(document.querySelectorAll('[data-ho]'), function (b) {
        b.onclick = function () { if (!confirm('Hataein?')) return; call('saveHoliday', { id: Number(b.getAttribute('data-ho')), remove: 1 }).then(draw).catch(fail); };
      });
    }).catch(function (e) { if (/Unknown action/i.test(String(e && e.message || e))) { v.innerHTML = '<div class="card center muted">Van plan server pe abhi deploy nahi. Stage build ready — Pramod approve ke baad push.</div>'; return; } fail(e); });
  }
  draw();
}

// ---------------- v41 Merge tab (warehouse manager + admin): dealer not identified / one dealer under 2 names
function canMergeUi() { return can('merge'); }
/* v55: Cancel at order stage (admin / warehouse manager / office coordinator). Delete buttons removed. Needs backend order_cancel (Code_v53). */
function hasOrderCancel() { return !!(S.m && S.m.features && S.m.features.order_cancel); }
function canCancelRoleUi() { return ['admin', 'warehouse_manager', 'coordinator'].indexOf(role()) >= 0; }
function cancelOk(o) {
  if (!o || ['dispatched', 'delivered', 'cancelled', 'merged'].indexOf(o.stage) >= 0 || o.merged_into || o.dispatched_at || o.delivered_at) return false;
  if (o.invoice_no && !isAdmin()) return false;
  return true;
}
function openCancelOrder(o, after) {
  if (!hasOrderCancel()) return toast('Cancel ke liye naya server (Code_v53) deploy karein: Manage deployments, pencil, New version.', 'err');
  if (!canCancelRoleUi()) return toast('Sirf admin / warehouse manager / office coordinator cancel kar sakte hain', 'err');
  if (o.invoice_no && !isAdmin()) return toast('Is order par invoice linked hai' + (o.invoice_no ? ' (' + o.invoice_no + ')' : '') + '. Sirf admin cancel kar sakta hai. Invoice unlink nahi hoga.', 'err');
  if (!cancelOk(o)) return toast('Dispatch / deliver / cancel / merge ho chuka order cancel nahi ho sakta', 'err');
  var reasons = (S.m && S.m.cancel_reasons && S.m.cancel_reasons.length) ? S.m.cancel_reasons : ['Dealer ne mana kiya', 'Duplicate order', 'Wrong order / galat order', 'Stock nahi', 'Other'];
  var d = sheet('<h3>Cancel order: ' + h(ono(o)) + '</h3><p class="small">' + h(o.dealer_name) + ' • ' + h(dmy(o.order_date)) + ' • ' + pcs(o.pcs) + ' • ' + h(stageLbl(o.stage)) + (o.invoice_no ? ' • Inv ' + h(o.invoice_no) : '') + '</p>' +
    '<p class="small muted">Order queue se hat jayega, Cancelled list mein rahega. Search se mil jayega. Admin baad mein Reopen (undo) kar sakta hai.' + (o.invoice_no ? ' Linked invoice unlink nahi hoga.' : '') + '</p>' +
    '<label>Reason</label><select id="cnk">' + reasons.map(function (x) { return '<option>' + h(x) + '</option>'; }).join('') + '</select>' +
    '<label style="margin-top:8px">Note (Other ke liye zaroori)</label><textarea id="cnn" rows="3" maxlength="200" placeholder="Jaise: dealer ne phone par mana kiya"></textarea>' +
    '<button class="danger big" id="cngo" style="margin-top:10px">Cancel karein</button>');
  $('cngo').onclick = function () {
    var key = val('cnk'), note = val('cnn');
    if (key === 'Other' && String(note).trim().length < 3) return toast('Other ke liye note likhein (kam se kam 3 akshar)', 'err');
    if (!confirm('Pakka cancel karein: ' + ono(o) + ' (' + o.dealer_name + ')?' + (o.invoice_no ? ' Invoice ' + o.invoice_no + ' order par hi rahega.' : ''))) return;
    this.disabled = true;
    call('cancelOrder', { id: o.id, reason_key: key, note: note }).then(function () { d.remove(); toast(ono(o) + ' cancel ho gaya'); if (after) after(); })
      .catch(function (e) { $('cngo').disabled = false; if (isUnknownAction(e)) return toast('Cancel ke liye naya server (Code_v53) deploy karein.', 'err'); fail(e); });
  };
}
function openReopenOrder(o, after) {
  if (!isAdmin() || !hasOrderCancel()) return toast('Sirf admin cancel undo (Reopen) kar sakta hai', 'err');
  var prev = o.cancel_prev_stage || '';
  if (!confirm(ono(o) + ' ko cancel undo karke wapas' + (prev ? ' ' + stageLbl(prev) : ' pehle wale stage') + ' par laayein?')) return;
  call('reopenOrder', { id: o.id }).then(function (r) { toast('Reopen ho gaya, ab ' + stageLbl(r.stage)); if (after) after(); }).catch(fail);
}

function canDeleteUi() { return false; } /* v55: user-facing delete removed; Cancel use karein */
/** Can this order be merged / deleted from the app? (server checks again) */
function mergeOk(o) { return !!o && ['dispatched', 'delivered', 'cancelled', 'merged'].indexOf(o.stage) < 0 && !o.merged_into; }
function dealerMatches(d, q) { if (!q) return true; q = q.toUpperCase(); return (String(d.name || '') + ' ' + String(d.area || '') + ' ' + (d.names || []).join(' ') + ' ' + String(d.src_id || '')).toUpperCase().indexOf(q) >= 0; }
/**
 * Build the mergeDealers request. st = {keep: 'a'|'b', a: group, b: group, checked: {orderId: true}, combine: bool, combineKeep: orderId, addPcs: bool, note}.
 * Orders of the other dealer that are ticked move to the kept dealer; with combine, every ticked order that is still before bill joins combineKeep.
 */
function buildMergeRequest(st) {
  var keep = st.keep === 'b' ? st.b : st.a, drop = st.keep === 'b' ? st.a : st.b;
  if (!keep || !drop) throw new Error('Do dealers chunein');
  if (keep.key === drop.key) throw new Error('Do alag dealers chunein');
  var ticked = function (o) { return !!(st.checked || {})[o.id] && mergeOk(o); };
  var move = (drop.orders || []).filter(ticked).map(function (o) { return o.id; });
  var req = { keep_key: keep.key, drop_key: drop.key, move_ids: move, note: st.note || '' };
  if (st.combine) {
    var pool = (keep.orders || []).concat(drop.orders || []).filter(function (o) { return ticked(o) && Number(o.can_combine); }).map(function (o) { return o.id; });
    var k = Number(st.combineKeep);
    if (!k || pool.indexOf(k) < 0) throw new Error('Kaunsa order rakhna hai (jisme baaki judenge) chunein');
    var drops = pool.filter(function (id) { return id !== k; });
    if (!drops.length) throw new Error('Jodne ke liye kam se kam 2 open orders tick karein');
    req.combine = { keep_id: k, drop_ids: drops, add_pcs: st.addPcs === false ? 0 : 1 };
  }
  if (!move.length && !req.combine) throw new Error('Doosre dealer ka koi order tick nahi hai');
  return req;
}
function deleteReasonOk(r) { return String(r || '').trim().length >= 3; }
/** Reason sheet + confirm, then deleteOrder. Used by Merge tab and the admin order page. */
function openDeleteOrder(o, from, after) {
  if (!canDeleteUi()) return toast('Order delete band ho gaya. Cancel order use karein (order page). Purane deleted orders Delete log se restore ho sakte hain.', 'err');
  if (!mergeOk(o)) return toast('Dispatch / deliver / cancel / merge ho chuka order delete nahi ho sakta', 'err');
  var d = sheet('<h3>🗑 Order delete: ' + h(ono(o)) + '</h3><p class="small">' + h(o.dealer_name) + ' • ' + h(dmy(o.order_date)) + ' • ' + pcs(o.pcs) + ' • ' + h(stageLbl(o.stage)) + (o.invoice_no ? ' • <b class="short">Inv ' + h(o.invoice_no) + '</b>' : '') + '</p>' +
    '<p class="small muted">Order queue se hat jayega. Poora data (order, lines, kisne, kab, kyun) Delete log mein save rehta hai, admin wapas la sakta hai.</p>' +
    '<label>Reason (zaroori)</label><textarea id="delr" rows="3" maxlength="300" placeholder="Jaise: galat dealer par bana, duplicate entry, dealer ne cancel bola"></textarea>' +
    '<button class="danger big" id="delgo" style="margin-top:10px">Delete karein</button>');
  $('delgo').onclick = function () {
    var r = val('delr'); if (!deleteReasonOk(r)) return toast('Reason likhna zaroori hai (kam se kam 3 akshar)', 'err');
    if (!confirm('Pakka delete karein: ' + ono(o) + ' (' + o.dealer_name + ')?' + (o.invoice_no ? ' Is order ka invoice ' + o.invoice_no + ' bhi hai.' : ''))) return;
    this.disabled = true;
    call('deleteOrder', { id: o.id, reason: r, from: from || 'app' }).then(function () { d.remove(); toast(ono(o) + ' delete ho gaya (Delete log mein save)'); if (after) after(); })
      .catch(function (e) { $('delgo').disabled = false; if (isUnknownAction(e)) return toast(DEPLOY_V40_MSG, 'err'); fail(e); });
  };
}
function deployCard(what) { return '<div class="card"><h3>' + h(what) + ' abhi band hai</h3><p>' + h(DEPLOY_V40_MSG) + '</p></div>'; }
function vMerge(v) {
  if (!canMergeUi()) { v.innerHTML = '<div class="card">Merge sirf admin / warehouse manager ke liye hai.</div>'; return; }
  var st = { a: null, b: null, keep: 'a', checked: {}, combine: false, combineKeep: 0, addPcs: true, note: '' }, dealers = [];
  v.innerHTML = '<div class="row"><h2>🔗 Merge</h2></div><p class="small muted">Jab system dealer pehchan nahi paata (naya / galat naam) ya ek dealer 2 naam se aa raha ho: 2 dealers chunein, kaunsa rakhna hai batayein, orders move karein ya ek order mein jodein. Galat order delete bhi kar sakte hain (reason ke saath, Delete log mein save).</p>' +
    '<div class="card"><h3>1. Do dealers chunein</h3><div class="grid2m"><div id="pa"></div><div id="pb"></div></div></div><div id="mwork"></div>';
  function picker(slot) {
    var el = $(slot === 'a' ? 'pa' : 'pb'), sel = st[slot];
    if (sel) { el.innerHTML = '<label>Dealer ' + (slot === 'a' ? '1' : '2') + '</label><div class="pickd"><div><b>' + h(sel.name) + '</b>' + (sel.matched ? '' : ' <span class="pill st-hold">Pehchana nahi</span>') + '<div class="small muted">' + h(sel.area || '') + ' • ' + (sel.open || 0) + ' open orders</div></div><button type="button" class="sm" data-chg="' + slot + '">Badlein</button></div>'; el.querySelector('[data-chg]').onclick = function () { st[slot] = null; st.checked = {}; picker(slot); work(); }; return; }
    el.innerHTML = '<label>Dealer ' + (slot === 'a' ? '1' : '2') + '</label><input id="q' + slot + '" placeholder="Naam / area search" autocomplete="off"><div class="dpick" id="r' + slot + '"></div>';
    function list() {
      var q = val('q' + slot), other = st[slot === 'a' ? 'b' : 'a'];
      var rows = dealers.filter(function (d) { return (!other || d.key !== other.key) && (q ? dealerMatches(d, q) : d.open > 0); }).slice(0, 30);
      $('r' + slot).innerHTML = rows.map(function (d) { return '<button type="button" class="drow" data-k="' + h(d.key) + '"><b>' + h(d.name) + '</b>' + (d.matched ? '' : ' <span class="pill st-hold">Pehchana nahi</span>') + '<span class="small muted">' + h(d.area || '') + (d.names ? ' • naam: ' + h(d.names.join(' / ')) : '') + ' • ' + d.open + ' open' + (d.open ? ', ' + pcs(d.pcs) : '') + '</span></button>'; }).join('') || '<p class="small muted">Koi dealer nahi mila</p>';
      Array.prototype.forEach.call($('r' + slot).querySelectorAll('[data-k]'), function (b) { b.onclick = function () { st[slot] = dealers.filter(function (d) { return d.key === b.getAttribute('data-k'); })[0]; st.checked = {}; picker(slot); work(); }; });
    }
    $('q' + slot).oninput = debounce(list, 200); list();
  }
  function work() {
    var w = $('mwork'); if (!st.a || !st.b) { w.innerHTML = ''; return; }
    w.innerHTML = '<div class="card center muted">Orders aa rahe hain...</div>';
    call('mergeOrdersOf', { keys: [st.a.key, st.b.key] }).then(function (r) {
      st.a = Object.assign({}, st.a, r.groups[0]); st.b = Object.assign({}, st.b, r.groups[1]);
      if (!st.keepSet) { st.keep = !Number(st.a.matched) && Number(st.b.matched) ? 'b' : 'a'; }
      var drop = st.keep === 'b' ? st.a : st.b; (drop.orders || []).forEach(function (o) { if (st.checked[o.id] == null) st.checked[o.id] = true; });
      drawWork();
    }).catch(function (e) { w.innerHTML = isUnknownAction(e) ? deployCard('Merge tab') : '<div class="card short">' + h(e.message || e) + '</div>'; });
  }
  function ordRow(o, side) {
    return '<div class="mord"><label class="tick"><input type="checkbox" data-ck="' + o.id + '"' + (st.checked[o.id] ? ' checked' : '') + '></label><div class="mbody"><b>' + trk(o) + h(ono(o)) + '</b> ' + pill(o) + '<div class="small">' + h(dmy(o.order_date)) + ' • ' + (o.lines || []).map(function (l) { return h(l.brand) + ' ' + pcs(l.ordered_qty); }).join(' + ') + ' = <b>' + pcs(o.pcs) + '</b>' + (o.invoice_no ? ' • Inv ' + h(o.invoice_no) : '') + (Number(o.can_combine) ? '' : ' • <span class="muted">billed: sirf move</span>') + '</div>' +
      (st.combine && Number(o.can_combine) && st.checked[o.id] ? '<label class="small radio"><input type="radio" name="ckeep" value="' + o.id + '"' + (Number(st.combineKeep) === o.id ? ' checked' : '') + '> Ye order rakhein (baaki isme judenge)</label>' : '') +
      '</div></div>'; /* v55: delete button removed, Cancel is on the order page */
  }
  function drawWork() {
    var keep = st.keep === 'b' ? st.b : st.a, drop = st.keep === 'b' ? st.a : st.b;
    function side(g, which) {
      return '<div class="card' + (st.keep === which ? ' keepcard' : '') + '"><label class="radio big-radio"><input type="radio" name="mkeep" value="' + which + '"' + (st.keep === which ? ' checked' : '') + '> <b>Ye dealer rakhein</b></label><h3>' + h(g.name) + (g.matched ? '' : ' <span class="pill st-hold">Pehchana nahi</span>') + '</h3><p class="small muted">' + h(g.area || '') + (g.src_id ? ' • id ' + h(g.src_id) : ' • dealer id nahi') + ' • ' + (g.orders || []).length + ' open orders</p>' +
        ((g.orders || []).map(function (o) { return ordRow(o, which); }).join('') || '<p class="small muted">Koi open order nahi</p>') + '</div>';
    }
    var nMove = (drop.orders || []).filter(function (o) { return st.checked[o.id]; }).length;
    $('mwork').innerHTML = '<h3 style="margin:12px 2px 6px">2. Kaunsa dealer rakhna hai?</h3>' + side(st.a, 'a') + side(st.b, 'b') +
      '<div class="card"><h3>3. Merge</h3><p class="small">Tick kiye <b>' + nMove + '</b> orders <b>' + h(drop.name) + '</b> se <b>' + h(keep.name) + '</b> par chale jayenge (naam, area, route bhi).</p>' +
      '<label class="radio"><input type="checkbox" id="mcomb"' + (st.combine ? ' checked' : '') + '> Tick kiye open (bill se pehle) orders ko ek order mein jodo</label>' +
      (st.combine ? '<p class="small muted">Upar kisi order par "Ye order rakhein" chunein.</p><label class="radio"><input type="checkbox" id="mpcs"' + (st.addPcs ? ' checked' : '') + '> Lines / pcs jod do (band = sirf ek rakhein)</label>' : '') +
      '<label>Note (optional)</label><input id="mnote" value="' + h(st.note) + '" placeholder="Jaise: same shop, naya naam">' +
      '<button class="primary big" id="mgo" style="margin-top:10px">Merge karein</button></div>';
    Array.prototype.forEach.call(document.querySelectorAll('input[name=mkeep]'), function (x) { x.onchange = function () { st.keep = x.value; st.keepSet = true; var dr = st.keep === 'b' ? st.a : st.b; (dr.orders || []).forEach(function (o) { st.checked[o.id] = true; }); drawWork(); }; });
    Array.prototype.forEach.call(document.querySelectorAll('[data-ck]'), function (x) { x.onchange = function () { st.checked[Number(x.getAttribute('data-ck'))] = x.checked; drawWork(); }; });
    Array.prototype.forEach.call(document.querySelectorAll('input[name=ckeep]'), function (x) { x.onchange = function () { st.combineKeep = Number(x.value); }; });
    Array.prototype.forEach.call(document.querySelectorAll('[data-del]'), function (b) { b.onclick = function () { var id = Number(b.getAttribute('data-del')); var o = (st.a.orders || []).concat(st.b.orders || []).filter(function (x) { return x.id === id; })[0]; if (o) toast('Order delete band ho gaya. Cancel order use karein (order page).', 'err'); }; });
    $('mcomb').onchange = function () { st.combine = this.checked; if (st.combine && !st.combineKeep) { var first = (keep.orders || []).concat(drop.orders || []).filter(function (o) { return st.checked[o.id] && Number(o.can_combine); })[0]; if (first) st.combineKeep = first.id; } drawWork(); };
    if ($('mpcs')) $('mpcs').onchange = function () { st.addPcs = this.checked; };
    $('mnote').oninput = function () { st.note = this.value; };
    $('mgo').onclick = function () {
      var req; try { req = buildMergeRequest(st); } catch (e) { return toast(e.message, 'err'); }
      var msg = (req.move_ids.length ? req.move_ids.length + ' orders "' + drop.name + '" se "' + keep.name + '" par jayenge.' : '') + (req.combine ? ' ' + (req.combine.drop_ids.length + 1) + ' orders ek order mein judenge.' : '') + ' Aage badhein?';
      if (!confirm(msg)) return;
      var btn = this; btn.disabled = true;
      call('mergeDealers', req).then(function (r) { toast('Merge ho gaya ✔ ' + r.moved + ' orders ' + r.keep_dealer + ' par' + (r.combined ? ', ' + (r.combined.merged_ids.length + 1) + ' orders jude' : '')); S.mergeDealersCache = null; vMerge(v); })
        .catch(function (e) { btn.disabled = false; if (isUnknownAction(e)) return toast(DEPLOY_V40_MSG, 'err'); fail(e); });
    };
  }
  call('mergeData').then(function (r) { dealers = r.dealers || []; picker('a'); picker('b'); })
    .catch(function (e) { $('mwork').innerHTML = isUnknownAction(e) ? deployCard('Merge tab') : ''; if (!isUnknownAction(e)) fail(e); $('pa').innerHTML = ''; $('pb').innerHTML = ''; });
}
// ---------------- v41 Delete log (admin only, separate page): deleted orders + merges, search, CSV, restore
function vDelLog(v) {
  if (!isAdmin()) { v.innerHTML = '<div class="card">Delete log sirf admin dekh sakta hai.</div>'; return; }
  var tab = LS.getItem('imw_dlt') || 'del';
  call('deleteLog').then(function (r) {
    var del = r.deleted || [], mer = r.merges || [];
    v.innerHTML = '<div class="row"><h2>🗑️ Delete log</h2><button class="sm" id="dlcsv">CSV</button></div><p class="small muted">Har delete ka poora record: order, lines, kisne, kab, kyun. Galti se delete hua ho to Restore karein. Merges bhi yahin dikhte hain.</p>' +
      '<div class="seg"><button type="button" data-t="del">Deleted (' + del.length + ')</button><button type="button" data-t="mer">Merges (' + mer.length + ')</button></div>' +
      '<input id="dlq" placeholder="Order / dealer / reason / naam search" autocomplete="off" style="margin-bottom:8px"><div id="dll"></div>';
    function rows() {
      var q = val('dlq').toUpperCase(), src = tab === 'del' ? del : mer;
      return q ? src.filter(function (x) { return JSON.stringify(x).toUpperCase().indexOf(q) >= 0; }) : src;
    }
    function draw() {
      Array.prototype.forEach.call(v.querySelectorAll('[data-t]'), function (b) { b.classList.toggle('on', b.getAttribute('data-t') === tab); });
      var list = rows();
      lazyList($('dll'), list, tab === 'del' ? function (x) {
        return '<div class="card"><div class="row"><b>' + (x.track_no ? '<span class="trk">' + h(x.track_no) + '</span> ' : '') + h(x.order_no || '#' + x.order_id) + ' ' + h(x.dealer_name) + '</b><span style="flex:0;white-space:nowrap"><span class="pill ' + (x.kind === 'dup_delete' ? 'src' : 'st-hold') + '">' + (x.kind === 'dup_delete' ? 'Duplicate delete' : 'Delete') + '</span>' + (x.restored_at ? ' <span class="pill st-packed">Restored</span>' : '') + '</span></div>' +
          '<div class="small">' + h(dmy(x.order_date)) + ' • ' + pcs(x.pcs) + ' • stage ' + h(stageLbl(x.stage)) + (x.invoice_no ? ' • Inv ' + h(x.invoice_no) : '') + ' • ' + (x.lines || []).map(function (l) { return h(l.brand) + ' ' + pcs(l.ordered_qty); }).join(' + ') + '</div>' +
          '<div class="small"><b>Reason:</b> ' + h(x.reason) + '</div><div class="small muted">' + h(x.deleted_by) + (x.deleted_role ? ' (' + h(x.deleted_role) + ')' : '') + ' • ' + tm(x.deleted_at) + (x.restored_at ? ' • restored ' + tm(x.restored_at) + ' ' + h(x.restored_by) : '') + '</div>' +
          (x.restored_at ? '' : '<button type="button" class="sm" data-rs="' + x.id + '" style="margin-top:6px">↩ Restore</button>') + '</div>';
      } : function (x) {
        return '<div class="card"><div class="row"><b>' + (x.kind === 'dealer_merge' ? 'Dealer merge' : 'Order merge') + '</b><span class="small muted" style="flex:0;white-space:nowrap">' + tm(x.at) + '</span></div><div class="small">' + (x.drop_dealer_name ? h(x.drop_dealer_name) + ' → ' : '') + '<b>' + h(x.keep_dealer_name) + '</b></div>' +
          '<div class="small">' + (x.order_ids ? 'Orders: ' + h(x.order_ids) : '') + (x.keep_order_id ? ' • rakha #' + h(x.keep_order_id) + ', jude: ' + h(x.merged_order_ids) : '') + (x.pcs !== '' && x.pcs != null ? ' • ' + pcs(x.pcs) : '') + '</div>' + (x.note ? '<div class="small muted">' + h(x.note) + '</div>' : '') + '<div class="small muted">' + h(x.by_name) + ' (' + h(x.role) + ')</div></div>';
      }, { empty: '<div class="card center muted">Kuch nahi</div>', after: function (el) {
        Array.prototype.forEach.call(el.querySelectorAll('[data-rs]'), function (b) { b.onclick = function () { if (!confirm('Yeh order wapas queue mein laayein?')) return; call('restoreDeleted', { id: Number(b.getAttribute('data-rs')) }).then(function (x) { toast('Restore ho gaya #' + x.restored); vDelLog(v); }).catch(fail); }; });
      } });
    }
    Array.prototype.forEach.call(v.querySelectorAll('[data-t]'), function (b) { b.onclick = function () { tab = b.getAttribute('data-t'); LS.setItem('imw_dlt', tab); draw(); }; });
    $('dlq').oninput = debounce(draw, 200);
    $('dlcsv').onclick = function () { csv(rows().map(function (x) { var y = Object.assign({}, x); if (y.lines) y.lines = y.lines.map(function (l) { return l.brand + ' ' + l.ordered_qty; }).join(' + '); return y; }), tab === 'del' ? 'delete-log' : 'merge-log'); };
    draw();
  }).catch(function (e) { if (isUnknownAction(e)) v.innerHTML = deployCard('Delete log'); else fail(e); });
}
function vAdmin(v) {
  Promise.all([call('users'), call('staffList')]).then(function (rr) { var us = rr[0]; S.m.staffAll = rr[1];
    v.innerHTML = '<h2>Admin</h2><div class="card"><h3>Users</h3>' + table(us, [['username', 'Login'], ['name', 'Naam'], ['role_label', 'Role'], ['active', 'Active', function (x) { return Number(x) ? 'Haan' : 'Nahi'; }], ['id', '', function (x) { return '<button class="sm" data-u="' + x + '">Edit</button>'; }]]) +
      '<button class="primary" id="nu" style="margin-top:8px">+ Naya user</button></div><div class="card"><h3>Vehicles</h3>' + S.m.vehicles.map(function (x) { return '<div class="chk">' + h(x.number) + ' <span class="muted small">' + h(x.type) + '</span></div>'; }).join('') + '<div class="row" style="margin-top:8px"><input id="vn" placeholder="DL1XX-0000"><button id="va">Add vehicle</button></div></div>' +
      '<div class="card"><h3>Staff names (bina login)</h3><p class="small muted">Yeh naam "Done by" dropdown mein aate hain.</p>' + (S.m.staffAll || []).map(function (x) { return '<div class="chk"><span style="flex:1">' + h(x.name) + ' <span class="muted small">' + h(S.m.roles[x.role] || x.role) + (Number(x.active) ? '' : ' (off)') + '</span></span><button class="sm" data-st="' + x.id + '">' + (Number(x.active) ? 'Off' : 'On') + '</button></div>'; }).join('') +
      '<div class="row" style="margin-top:8px"><input id="sn" placeholder="Naam"><select id="sr">' + ['picker', 'checker', 'biller', 'packer', 'dispatch', 'warehouse_manager'].map(function (r) { return '<option value="' + r + '">' + S.m.roles[r] + '</option>'; }).join('') + '</select><button id="sa">Add</button></div></div>' +
      '<div class="card small muted">Sales Tracker sync: har 15 min (trigger). Last: ' + tm(S.m.last_sync) + ' ' + h(S.m.last_sync_note) + '</div><button class="big" id="lo">Logout</button>';
    function edit(u) {
      u = u || {}; var d = sheet('<h3>' + (u.id ? 'Edit user' : 'Naya user') + '</h3>' + (u.id ? '' : '<label>Username</label><input id="eu">') + '<label>Naam</label><input id="en" value="' + h(u.name) + '"><label>Mobile</label><input id="em" value="' + h(u.mobile) + '"><label>Role</label><select id="er">' + Object.keys(S.m.roles).map(function (r) { return '<option value="' + r + '"' + (u.role === r ? ' selected' : '') + '>' + S.m.roles[r] + '</option>'; }).join('') + '</select><label>PIN ' + (u.id ? '(khali = same)' : '') + '</label><input id="ep" inputmode="numeric">' + (u.id ? '<label class="chk"><input type="checkbox" id="ea"' + (Number(u.active) ? ' checked' : '') + '> Active</label>' : '') + '<button class="primary big" id="es" style="margin-top:10px">Save</button>');
      $('es').onclick = function () { call('saveUser', { id: u.id, username: val('eu'), name: val('en'), mobile: val('em'), role: val('er'), pin: val('ep'), active: u.id ? $('ea').checked : 1 }).then(function () { d.remove(); S.m = null; toast('Saved'); route(); }).catch(fail); };
    }
    $('nu').onclick = function () { edit(); };
    Array.prototype.forEach.call(document.querySelectorAll('[data-u]'), function (b) { b.onclick = function () { edit(us.filter(function (x) { return x.id === Number(b.dataset.u); })[0]); }; });
    $('va').onclick = function () { call('saveVehicle', { number: val('vn') }).then(function () { S.m = null; route(); }).catch(fail); };
    $('lo').onclick = function () { signOut(); };
    $('sa').onclick = function () { call('saveStaff', { name: val('sn'), role: val('sr') }).then(function () { S.m = null; toast('Added'); route(); }).catch(fail); };
    Array.prototype.forEach.call(document.querySelectorAll('[data-st]'), function (b) { b.onclick = function () { var x = S.m.staffAll.filter(function (y) { return y.id === Number(b.dataset.st); })[0]; call('saveStaff', { id: x.id, name: x.name, role: x.role, active: !Number(x.active) }).then(function () { S.m = null; route(); }).catch(fail); }; });
  }).catch(fail);
}
// ---------------- v51 Online orders (perm oo = admin, manager, coordinator, dispatch). Pairs with backend Code_v49 (block Code_online_orders)
var OO_LBL = { pending: 'Pending / Ready', shipped: 'Shipped / Despatched', delivered: 'Delivered', cancelled: 'Cancelled', returned: 'RTO / Returned' };
var OO_SHORT = { pending: 'Pending', shipped: 'Shipped', delivered: 'Delivered', cancelled: 'Cancelled', returned: 'RTO / Return' };
var OO_CLS = { pending: 'sla-soon', shipped: 'st-billed', delivered: 'st-delivered', cancelled: 'st-cancelled', returned: 'st-hold' };
var OO_ORDER = ['pending', 'shipped', 'delivered', 'cancelled', 'returned'];
var OO_TPL_HEAD = ['Platform', 'Sale Type', 'Invoice Date', 'Order Id', 'Fusion Vch No', 'SKU', 'MRP', 'Dis%', 'Selling Price Per Item', 'Invoice Amount', 'Shipping and Handling Charges', 'Quantity', 'Payment Mode', 'Buyer name', 'State', 'PIN Code', 'CGST', 'IGST', 'SGST', 'Order State', 'PacketID', 'Tracking ID', 'Courier', 'Despatch Date'];
var OO_DEPLOY_MSG = 'Online orders server update (Code_v49) abhi deploy nahi hua. Apps Script mein Code_v49 paste karke Manage deployments > pencil > New version karein.';
function ooFail(e) { if (isUnknownAction(e)) toast(OO_DEPLOY_MSG, 'err'); else fail(e); }
function ooPill(s) { s = s || 'pending'; return '<span class="pill ' + (OO_CLS[s] || '') + '">' + h(OO_SHORT[s] || s) + '</span>'; }
function ooQ(patch) { var q = hashQuery(); for (var k in patch) { if (patch[k] === '' || patch[k] == null) delete q[k]; else q[k] = patch[k]; } var s = Object.keys(q).map(function (k) { return encodeURIComponent(k) + '=' + encodeURIComponent(q[k]); }).join('&'); go('/oo' + (s ? '?' + s : '')); }
function ooAgeDays() { var n = Number(LS.getItem('imw_oo_age')); return n >= 0 && LS.getItem('imw_oo_age') !== null ? n : 2; }
function ooAgeOf(l) { return l.age === '' || l.age == null ? null : Number(l.age); }
function ooSumm(lines, N) {
  var by = {}, tot = { platform: 'Total', lines: 0, qty: 0, amount: 0, aging: 0 }; OO_ORDER.forEach(function (b) { tot[b] = 0; });
  lines.forEach(function (l) {
    var p = l.platform || '-', x = by[p]; if (!x) { x = by[p] = { platform: p, lines: 0, qty: 0, amount: 0, aging: 0 }; OO_ORDER.forEach(function (b) { x[b] = 0; }); }
    var st = l.status || 'pending'; [x, tot].forEach(function (o) { o.lines++; o[st] = (o[st] || 0) + 1; o.qty += Number(l.qty) || 0; o.amount += Number(l.invoice_amount) || 0; if (st === 'pending' && ooAgeOf(l) != null && ooAgeOf(l) >= N) o.aging++; });
  });
  return { rows: Object.keys(by).map(function (k) { return by[k]; }).sort(function (a, b) { return b.lines - a.lines || a.platform.localeCompare(b.platform); }), total: tot };
}
function ooHay(l) { return [l.platform_order_id, l.tracking_id, l.packet_id, l.buyer_name, l.sku, l.fusion_vch_no, l.courier, l.raw_status].join(' ').toUpperCase(); }
function ooAgeTxt(l) {
  var a = ooAgeOf(l); if (a == null) return '';
  if ((l.status || 'pending') === 'pending') return '<span class="' + (a >= ooAgeDays() ? 'short' : 'muted') + '">' + a + ' din se pending</span>';
  return l.despatch_days != null ? '<span class="muted">Despatch ' + l.despatch_days + ' din mein</span>' : '';
}
function ooCard(l) {
  return '<a class="card" href="javascript:void 0" data-ool="' + l.id + '" style="display:block;text-decoration:none;color:inherit;margin-bottom:8px">' +
    '<div class="row"><b style="flex:1 1 auto;word-break:break-all">' + h(l.platform_order_id) + '</b><span style="flex:0 0 auto"><span class="pill src">' + h(l.platform) + '</span> ' + ooPill(l.status) + '</span></div>' +
    '<div class="small">' + h(dmy(l.invoice_date || l.first_seen || '')) + ' · <b>' + h(l.sku || '-') + '</b> × ' + h(l.qty == null ? '-' : l.qty) + (l.invoice_amount != null ? ' · ' + inr(l.invoice_amount) : '') + (l.payment_mode ? ' · ' + h(l.payment_mode) : '') + '</div>' +
    '<div class="small muted">' + h(l.buyer_name || '') + (l.state ? ', ' + h(l.state) : '') + (l.pin ? ' ' + h(l.pin) : '') + (l.raw_status ? ' · Status: ' + h(l.raw_status) : '') + '</div>' +
    '<div class="small">' + (l.tracking_id ? 'Tracking <b>' + h(l.tracking_id) + '</b> ' : '') + (l.courier ? '(' + h(l.courier) + ') ' : '') + (l.packet_id ? '· Packet ' + h(l.packet_id) + ' ' : '') + (l.despatch_date ? '· Despatch ' + h(dmy(l.despatch_date)) + ' ' : '') + (l.delivered_date ? '· Delivered ' + h(dmy(l.delivered_date)) + ' ' : '') + (l.tracking_id || l.packet_id || l.despatch_date ? '<br>' : '') + ooAgeTxt(l) + '</div></a>';
}
function ooBindCards(el) { Array.prototype.forEach.call(el.querySelectorAll('[data-ool]'), function (a) { if (a._b) return; a._b = 1; a.onclick = function () { ooLineSheet(Number(a.getAttribute('data-ool'))); }; }); }
function ooExport(lines, N) {
  if (!lines.length) return toast('Kuch data nahi', 'err');
  var A = lines.map(function (l) { return { Platform: l.platform, 'Order Id': l.platform_order_id, SKU: l.sku || '', Qty: l.qty, 'Invoice Date': l.invoice_date || '', 'Fusion Vch No': l.fusion_vch_no || '', 'Invoice Amount': l.invoice_amount, 'Payment Mode': l.payment_mode || '', Buyer: l.buyer_name || '', State: l.state || '', PIN: l.pin || '', Status: OO_LBL[l.status] || l.status, 'Marketplace Status': l.raw_status || '', 'Status Date': l.status_date || '', 'Packet ID': l.packet_id || '', 'Tracking ID': l.tracking_id || '', Courier: l.courier || '', 'Despatch Date': l.despatch_date || '', 'Delivered Date': l.delivered_date || '', 'Age (days)': l.age, 'Days to despatch': l.despatch_days == null ? '' : l.despatch_days, 'Last source': l.last_source || '', Note: l.manual_note || '' }; });
  var s = ooSumm(lines, N), B = s.rows.concat([s.total]).map(function (x) { var o = { Platform: x.platform, Lines: x.lines, Qty: x.qty, Amount: Math.round(x.amount) }; OO_ORDER.forEach(function (b) { o[OO_LBL[b]] = x[b]; }); o['Pending > ' + N + ' din'] = x.aging; return o; });
  var C = A.filter(function (x, i) { return lines[i].status === 'pending' && ooAgeOf(lines[i]) != null && ooAgeOf(lines[i]) >= N; });
  loadXlsx().then(function () {
    var X = window.XLSX, wb = X.utils.book_new();
    X.utils.book_append_sheet(wb, X.utils.json_to_sheet(A), 'Online orders');
    X.utils.book_append_sheet(wb, X.utils.json_to_sheet(B), 'Platform summary');
    X.utils.book_append_sheet(wb, X.utils.json_to_sheet(C.length ? C : [{ Note: 'Koi pending line ' + N + ' din se purani nahi' }]), 'Not despatched');
    X.writeFile(wb, 'Online-orders-' + today() + '.xlsx'); toast('Excel download: ' + A.length + ' lines');
  }).catch(function () { csv(A, 'Online-orders'); toast('Excel load nahi hua, CSV download kiya'); });
}
function vOO(v, p) {
  if (!can('oo')) return go('/q');
  var q = hashQuery(), tab = q.t || 'list', T = '<h2>🛒 Online orders</h2>';
  if (tab === 'up') warmXlsx();
  v.innerHTML = T + '<div class="card muted center">Load ho raha hai...</div>';
  var req = { from: q.from || '', to: q.to || '' };
  loadViewData('oo:' + req.from + ':' + req.to, [{ a: 'ooData', d: req }], function (rs) {
    var r = rs[0]; if (!r || !r.ok) { v.innerHTML = T + '<div class="card" id="oo_err">' + (r && /Unknown action/i.test(r.error) ? h(OO_DEPLOY_MSG) : h((r && r.error) || 'Error')) + '</div>'; return; }
    drawOO(v, r.data, q, tab);
  });
}
function drawOO(v, d, q, tab) {
  var N = ooAgeDays(), fP = q.pf || '', fS = q.st || '', fq = '', all = d.lines || [];
  var inRange = all.filter(function (l) { return !l.out_of_range; });
  function base() { return inRange.filter(function (l) { return (!fP || l.platform === fP) && (!fS || l.status === fS); }); }
  function shown() { var b = base(); return fq ? b.filter(function (l) { return ooHay(l).indexOf(fq) >= 0; }) : b; }
  var aging = all.filter(function (l) { return (l.status || 'pending') === 'pending' && ooAgeOf(l) != null && ooAgeOf(l) >= N && (!fP || l.platform === fP); }).sort(function (a, b) { return ooAgeOf(b) - ooAgeOf(a); });
  var k = ooSumm(inRange.filter(function (l) { return !fP || l.platform === fP; }), N).total;
  var TABS = [['list', 'Orders'], ['plat', 'Platform-wise'], ['age', 'Not despatched (' + aging.length + ')'], ['up', '⬆ Daily upload']];
  var kp = function (n, lbl, st, cls) { return '<a class="kpi" href="javascript:void 0" data-ok="' + (st || '') + '" style="text-decoration:none;color:inherit' + (fS === st && st ? ';outline:2px solid var(--brand)' : '') + '"><b class="' + (cls || '') + '">' + n + '</b><span>' + lbl + '</span></a>'; };
  var filt = tab === 'up' ? '' : '<div class="card"><div class="grid4">' +
    '<div><label>Platform</label><select id="oo_pf"><option value="">Sab platforms</option>' + (d.platforms || []).map(function (x) { return '<option' + (x === fP ? ' selected' : '') + '>' + h(x) + '</option>'; }).join('') + '</select></div>' +
    (tab === 'list' ? '<div><label>Status</label><select id="oo_st"><option value="">Sab status</option>' + OO_ORDER.map(function (b) { return '<option value="' + b + '"' + (b === fS ? ' selected' : '') + '>' + OO_LBL[b] + '</option>'; }).join('') + '</select></div>' : '') +
    (tab !== 'age' ? '<div><label>Invoice date se</label><input type="date" id="oo_from" value="' + h(d.from) + '"></div><div><label>Tak</label><input type="date" id="oo_to" value="' + h(d.to) + '"></div>' : '<div><label>Kitne din se pending (N)</label><input type="number" min="0" id="oo_n" value="' + N + '"></div>') + '</div>' +
    (tab === 'list' ? '<label>Search (order id / tracking / packet / buyer / SKU)</label><input id="oo_q" placeholder="OD3392... / MYEC... / naam">' : '') +
    '<div class="row" style="margin-top:8px"><button class="sm" id="oo_x" style="flex:0 0 auto">⬇ Excel export</button><span class="small muted" id="oo_cnt"></span></div></div>';
  v.innerHTML = '<div class="row"><h2 style="flex:1 1 auto">🛒 Online orders</h2>' + (tab !== 'up' ? '<button class="sm primary" id="oo_up" style="flex:0 0 auto">⬆ Daily file upload</button>' : '') + '</div>' +
    '<div class="grid4" style="margin-bottom:10px" id="oo_kpi">' + kp(k.lines, 'Total lines', '') + kp(k.pending, 'Pending / Ready', 'pending', k.pending ? 'short' : '') + kp(k.shipped, 'Shipped', 'shipped') + kp(k.delivered, 'Delivered', 'delivered') + kp(k.cancelled, 'Cancelled', 'cancelled') + kp(k.returned, 'RTO / Return', 'returned') + '<a class="kpi" href="javascript:void 0" id="oo_kage" style="text-decoration:none;color:inherit"><b class="' + (aging.length ? 'short' : '') + '">' + aging.length + '</b><span>' + N + '+ din se despatch nahi</span></a></div>' +
    '<div class="seg" id="oo_tabs">' + TABS.map(function (x) { return '<button type="button" class="sm' + (x[0] === tab ? ' on' : '') + '" data-t="' + x[0] + '">' + x[1] + '</button>'; }).join('') + '</div>' + filt + '<div id="oo_body"></div>';
  Array.prototype.forEach.call(v.querySelectorAll('#oo_tabs button'), function (b) { b.onclick = function () { ooQ({ t: b.dataset.t === 'list' ? '' : b.dataset.t }); }; });
  Array.prototype.forEach.call(v.querySelectorAll('[data-ok]'), function (a) { a.onclick = function () { ooQ({ t: '', st: a.dataset.ok === fS ? '' : a.dataset.ok }); }; });
  $('oo_kage').onclick = function () { ooQ({ t: 'age' }); };
  if ($('oo_up')) $('oo_up').onclick = function () { ooQ({ t: 'up' }); };
  if ($('oo_pf')) $('oo_pf').onchange = function () { ooQ({ pf: val('oo_pf') }); };
  if ($('oo_st')) $('oo_st').onchange = function () { ooQ({ st: val('oo_st') }); };
  if ($('oo_from')) { var dch = function () { var f = val('oo_from'), t = val('oo_to'); if (f && t && f > t) return toast('Se date, Tak se pehle honi chahiye', 'err'); ooQ({ from: f, to: t }); }; $('oo_from').onchange = dch; $('oo_to').onchange = dch; }
  if ($('oo_n')) $('oo_n').onchange = function () { var n = Math.max(0, Math.floor(Number(val('oo_n')) || 0)); LS.setItem('imw_oo_age', String(n)); route(); };
  var B = $('oo_body');
  function drawList() {
    var L = shown(); $('oo_cnt').textContent = L.length + ' lines · ' + L.reduce(function (a, l) { return a + (Number(l.qty) || 0); }, 0) + ' pcs · ' + inr(L.reduce(function (a, l) { return a + (Number(l.invoice_amount) || 0); }, 0)) + ' · ' + dmy(d.from) + ' se ' + dmy(d.to);
    lazyList(B, L, ooCard, { empty: '<div class="card center muted">Is filter mein koi line nahi. ' + (d.total_saved ? '' : 'Pehle <a href="#/oo?t=up">daily file upload</a> karein.') + '</div>', after: ooBindCards });
    $('oo_x').onclick = function () { ooExport(L, N); };
  }
  if (tab === 'list') { drawList(); $('oo_q').oninput = debounce(function () { fq = val('oo_q').toUpperCase(); drawList(); }, 250); }
  else if (tab === 'plat') {
    var s = ooSumm(base(), N), rowsP = s.rows.concat(s.rows.length > 1 ? [s.total] : []);
    $('oo_cnt').textContent = s.total.lines + ' lines · ' + dmy(d.from) + ' se ' + dmy(d.to);
    B.innerHTML = '<div class="card"><h3>Platform-wise status</h3>' + (rowsP.length ? table(rowsP, [['platform', 'Platform', function (x) { return x === 'Total' ? '<b>Total</b>' : '<a href="javascript:void 0" data-opf="' + h(x) + '">' + h(x) + '</a>'; }], ['lines', 'Lines'], ['pending', 'Pending', function (x) { return x ? '<b class="short">' + x + '</b>' : '0'; }], ['shipped', OO_SHORT.shipped], ['delivered', OO_SHORT.delivered], ['cancelled', 'Cancel'], ['returned', 'RTO / Return'], ['aging', N + '+ din pending', function (x) { return x ? '<b class="short">' + x + '</b>' : '0'; }], ['qty', 'Pcs'], ['amount', 'Amount', function (x) { return inr(x); }]]) : '<p class="muted">Koi data nahi.</p>') + '</div>';
    Array.prototype.forEach.call(B.querySelectorAll('[data-opf]'), function (a) { a.onclick = function () { ooQ({ t: '', pf: a.dataset.opf }); }; });
    $('oo_x').onclick = function () { ooExport(base(), N); };
  } else if (tab === 'age') {
    $('oo_cnt').textContent = aging.length + ' lines ' + N + ' ya zyada din se despatch nahi hui (date range ke bahar wali bhi)';
    lazyList(B, aging, ooCard, { empty: '<div class="card center muted">Koi line ' + N + ' din se pending nahi. 👍</div>', after: ooBindCards });
    $('oo_x').onclick = function () { ooExport(aging, N); };
  } else vOOUpload(B, d);
}
function ooTemplateCsv() { var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\uFEFF' + OO_TPL_HEAD.join(',') + '\nFlipkart,B2C,01.12.2026,OD339286956489363100,,01C3096ula08i-904-M,429,0.2261,429,332,0,1,Prepaid,Buyer Name,Andhra Pradesh,517325,0,5,0,Shipped,FMPP4497950976,,Ekart,01.12.2026\nMyntra,B2C,01.12.2026,1347976-8148899-9944803,,Fb17115-B-XI,1999,0.3882,1999,1223,0,1,Normal FWD,Buyer Name,Uttar Pradesh,201307,0,5,0,Pending,,,,\n'], { type: 'text/csv' })); a.download = 'Online_Orders_Daily_Template.csv'; a.click(); }
function vOOUpload(B, d) {
  B.innerHTML = '<div class="card" id="oo_imp"><h3>Daily sales file upload</h3>' +
    '<p class="small">Roz shaam ka sales data (Excel / CSV, har order line ek row) upload karein. Columns: ' + OO_TPL_HEAD.map(h).join(', ') + '. Naam aage-peeche space / chhote-bade akshar chalega. Courier + Despatch Date column ho to wahi use hote hain (warna courier tracking se guess, despatch date = invoice date). Pending / unshipped lines bhi daalein. <a href="Online_Orders_Daily_Template.xlsx" download>⬇ XLSX template</a> · <a href="javascript:void 0" id="oo_tpl">⬇ CSV template</a></p>' +
    '<p class="small muted">Match: Platform + Order Id + SKU. Naya = nayi line, purani = sirf badla hua update (khali cell purani value nahi mitata). Status ka har badlaav history mein date + file naam ke saath. Same file dobara = koi change nahi. Kuch bhi delete nahi hota. File ka status peeche nahi jaata (Delivered ke baad Shipped); zarurat ho to line kholkar manual badlein.</p>' +
    '<div class="grid2"><div><label>Data kis din ka hai</label><input type="date" id="oo_dd" value="' + h(d.today) + '" max="' + h(d.today) + '"></div><div><label>CSV ya XLSX file</label><input type="file" id="oo_file" accept=".csv,.xlsx,.xls"></div></div><div id="oo_prev"></div></div>' +
    '<div class="card"><h3>Pichhle uploads</h3>' + ((d.uploads || []).length ? table(d.uploads, [['at', 'Kab', function (x) { return tm(x); }], ['data_date', 'Data date', function (x) { return h(dmy(x)); }], ['file_name', 'File'], ['rows', 'Rows'], ['new_lines', 'Naye'], ['updated_lines', 'Update'], ['status_changes', 'Status badle'], ['error_rows', 'Error'], ['by_name', 'Kisne']]) : '<p class="muted small">Abhi tak koi upload nahi.</p>') + '</div>';
  $('oo_tpl').onclick = ooTemplateCsv;
  $('oo_file').onchange = function () {
    var file = this.files[0]; if (!file) return;
    $('oo_prev').innerHTML = '<p class="muted">File padh rahe hain...</p>';
    readFile(file).then(function (rows) {
      rows = rows.filter(function (r) { return Object.keys(r).some(function (k) { return String(r[k]).trim() !== ''; }); });
      if (!rows.length) throw new Error('File khali hai.');
      var headers = Object.keys(rows[0]), dd = val('oo_dd') || d.today;
      return call('ooImportPreview', { rows: rows, headers: headers, date: dd }).then(function (pv) { ooPreview(pv, rows, headers, file.name, dd); });
    }).catch(function (e) { $('oo_prev').innerHTML = ''; ooFail(e); });
  };
}
var OO_F_LBL = { sale_type: 'Sale type', invoice_date: 'Invoice date', fusion_vch_no: 'Fusion vch', mrp: 'MRP', discount_pct: 'Dis%', selling_price: 'SP', invoice_amount: 'Amount', shipping_charges: 'Shipping', qty: 'Qty', payment_mode: 'Payment', buyer_name: 'Buyer', state: 'State', pin: 'PIN', cgst: 'CGST', igst: 'IGST', sgst: 'SGST', packet_id: 'Packet', tracking_id: 'Tracking', courier: 'Courier', despatch_date: 'Despatch date', delivered_date: 'Delivered date' };
function ooPreview(pv, rows, headers, fileName, dd) {
  var c = pv.counts, el = $('oo_prev'), ACT = { new: ['Naya', 'st-packed'], update: ['Update', 'st-billed'], same: ['Same', ''], error: ['Error', 'st-hold'], dup: ['Dobara', 'st-cancelled'] };
  var fl = {}; (pv.fields || []).forEach(function (f) { fl[f[0]] = f[1]; });
  var mapped = Object.keys(pv.map || {}).map(function (k) { return (fl[k] || k) + ' ← "' + String(pv.map[k]).trim() + '"'; }).join(', ');
  var unmapped = headers.filter(function (x) { return !Object.keys(pv.map || {}).some(function (k) { return pv.map[k] === x; }); });
  var show = pv.rows.filter(function (r) { return r.action !== 'same' || r.warnings.length; });
  el.innerHTML = '<h3 style="margin-top:12px">Preview: ' + h(fileName) + ' · data ' + h(dmy(dd)) + '</h3><div class="grid4"><div class="kpi"><b style="color:var(--good)">' + c.new + '</b><span>Nayi lines</span></div><div class="kpi"><b style="color:#1b4f8a">' + c.update + '</b><span>Update (' + c.status_changes + ' status badle)</span></div><div class="kpi"><b>' + c.same + '</b><span>Same (koi change nahi)</span></div><div class="kpi"><b class="' + (c.error ? 'short' : '') + '">' + c.error + '</b><span>Error (save nahi honge)</span></div></div>' +
    (c.dup ? '<p class="small" style="color:#8a5a00">⚠ ' + c.dup + ' rows file mein dobara thi (same Platform + Order + SKU): same row skip, alag row ki qty / amount jodi.</p>' : '') +
    (pv.missing && pv.missing.length ? '<p class="short">Zaroori column nahi mila: ' + h(pv.missing.join(', ')) + '</p>' : '') +
    '<p class="small muted">Columns: ' + h(mapped || '-') + (unmapped.length ? ' · Ignore: ' + h(unmapped.join(', ')) : '') + '</p><div id="oo_prows"></div>' +
    '<button class="primary big" id="oo_save" style="margin-top:10px"' + (c.new + c.update ? '' : ' disabled') + '>' + (c.new + c.update ? 'Save: ' + c.new + ' naye + ' + c.update + ' update' + (c.error ? ' (' + c.error + ' error rows chhod kar)' : '') : 'Koi change nahi, save ki zarurat nahi') + '</button>';
  var cols = [['row', 'Row'], ['action', 'Kya hoga', function (x) { return '<span class="pill ' + ACT[x][1] + '" style="white-space:nowrap">' + ACT[x][0] + '</span>'; }], ['platform', 'Platform'], ['platform_order_id', 'Order Id', function (x, r) { return '<b>' + h(x) + '</b><div class="small muted">' + h(r.sku || '') + '</div>'; }], ['changes', 'Details', function (x, r) {
    var bits = [];
    if (r.errors.length) bits.push('<span class="short">' + r.errors.map(h).join('<br>') + '</span>');
    if (r.action === 'new') bits.push(ooPill(r.status_to) + (r.raw_status ? ' ' + h(r.raw_status) : '') + (r.qty != null ? ' · qty ' + h(r.qty) : '') + (r.tracking_id ? ' · ' + h(r.tracking_id) : '') + (r.invoice_date ? ' · ' + h(dmy(r.invoice_date)) : ''));
    if (r.status_to && r.action === 'update') bits.push('Status: ' + ooPill(r.status_from) + (r.raw_from ? ' <s class="muted">' + h(r.raw_from) + '</s>' : '') + ' → ' + ooPill(r.status_to) + ' <b>' + h(r.raw_status || '') + '</b>');
    if (r.changes && r.changes.length) bits.push(r.changes.map(function (ch) { return (OO_F_LBL[ch.field] || ch.field) + ': <s class="muted">' + h(ch.from === '' ? '-' : ch.from) + '</s> → <b>' + h(ch.to) + '</b>'; }).join('<br>'));
    if (r.action === 'same' && !r.warnings.length) bits.push('<span class="muted">Koi change nahi</span>');
    if (r.warnings.length) bits.push('<span class="small" style="color:#8a5a00">⚠ ' + r.warnings.map(h).join('; ') + '</span>');
    return bits.join('<br>');
  }]];
  var PR = $('oo_prows'), CH = 60, shownN = 0;
  function more() { shownN = Math.min(show.length, shownN + CH); PR.innerHTML = (show.length ? table(show.slice(0, shownN), cols) : '<p class="muted small">Sab rows same hain.</p>') + (shownN < show.length ? '<button type="button" class="big" id="oo_pmore">Aur rows dikhayein (' + (show.length - shownN) + ' baaki)</button>' : ''); if ($('oo_pmore')) $('oo_pmore').onclick = more; }
  more();
  $('oo_save').onclick = function () {
    if (!confirm(c.new + ' nayi lines aur ' + c.update + ' update save karein?' + (c.error ? ' ' + c.error + ' error rows save nahi hongi.' : ''))) return;
    var b = this; b.disabled = true;
    call('ooImport', { rows: rows, headers: headers, file_name: fileName, date: dd }).then(function (r) {
      toast(r.saved ? 'Saved: ' + r.counts.new + ' naye, ' + r.counts.update + ' update, ' + r.counts.status_changes + ' status badle' + (r.counts.error ? ', ' + r.counts.error + ' error skip' : '') : (r.note || 'Koi change nahi'));
      ooQ({ t: '' });
    }).catch(function (e) { b.disabled = false; ooFail(e); });
  };
  el.scrollIntoView({ behavior: 'smooth', block: 'start' });
}
function ooLineSheet(id) {
  var d = sheet('<div id="ools" class="muted">Load ho raha hai...</div>');
  call('ooGet', { id: id }).then(function (r) {
    var l = r.line, F = [['Platform', l.platform], ['Order Id', l.platform_order_id], ['SKU', l.sku], ['Qty', l.qty], ['Invoice date', dmy(l.invoice_date || '')], ['Fusion vch no', l.fusion_vch_no], ['MRP', l.mrp], ['Dis%', l.discount_pct != null ? Math.round(l.discount_pct * 1000) / 10 + '%' : ''], ['Selling price', l.selling_price], ['Invoice amount', l.invoice_amount != null ? inr(l.invoice_amount) : ''], ['Shipping', l.shipping_charges], ['GST (C / I / S)', [l.cgst, l.igst, l.sgst].map(function (x) { return x == null ? '-' : x; }).join(' / ')], ['Payment', l.payment_mode], ['Buyer', l.buyer_name], ['State / PIN', (l.state || '') + ' ' + (l.pin || '')], ['Sale type', l.sale_type], ['Pehli baar', dmy(l.first_seen || '')], ['Last update', (l.last_source || '') + (l.updated_at ? ' · ' + tm(l.updated_at) : '')]];
    var log = (r.log || []).slice().reverse();
    $('ools').outerHTML = '<h3>' + h(l.platform) + ' · ' + h(l.platform_order_id) + ' ' + ooPill(l.status) + '</h3><p class="small">' + h(l.raw_status || '') + (l.status_date ? ' · ' + h(dmy(l.status_date)) : '') + ' · ' + ooAgeTxt(l) + '</p>' +
      '<div class="tw"><table>' + F.filter(function (x) { return x[1] !== '' && x[1] != null; }).map(function (x) { return '<tr><th style="text-align:left">' + x[0] + '</th><td>' + h(x[1]) + '</td></tr>'; }).join('') + '</table></div>' +
      ((r.order_lines || []).length ? '<p class="small">Isi order ki aur lines: ' + r.order_lines.map(function (o) { return h(o.sku || '-') + ' × ' + h(o.qty) + ' ' + ooPill(o.status); }).join(', ') + '</p>' : '') +
      '<h3 style="margin-top:12px">Manual update</h3><div class="grid2">' +
      '<div><label>Status</label><select id="ou_st">' + OO_ORDER.map(function (b) { return '<option value="' + b + '"' + (b === l.status ? ' selected' : '') + '>' + OO_LBL[b] + '</option>'; }).join('') + '</select></div>' +
      '<div><label>Marketplace status (text)</label><input id="ou_raw" value="' + h(l.raw_status || '') + '" placeholder="In Transit / RTO..."></div>' +
      '<div><label>Status date</label><input type="date" id="ou_sd" value="' + h(td) + '" max="' + h(td) + '"></div>' +
      '<div><label>Tracking ID</label><input id="ou_trk" value="' + h(l.tracking_id || '') + '"></div>' +
      '<div><label>Courier</label><input id="ou_cr" value="' + h(l.courier || '') + '" placeholder="Delhivery / Ekart..."></div>' +
      '<div><label>Packet ID</label><input id="ou_pk" value="' + h(l.packet_id || '') + '"></div>' +
      '<div><label>Despatch date</label><input type="date" id="ou_dd" value="' + h(l.despatch_date || '') + '"></div>' +
      '<div><label>Delivered date</label><input type="date" id="ou_dl" value="' + h(l.delivered_date || '') + '"></div></div>' +
      '<label>Note (kyun badla)</label><input id="ou_note" value="" placeholder="' + h(l.manual_note || 'jaise: customer ne mana kiya') + '">' +
      '<button class="primary big" id="ou_save" style="margin-top:10px">Update save karein</button>' +
      '<h3 style="margin-top:14px">History (' + log.length + ')</h3>' + (log.length ? table(log, [['at', 'Kab', function (x, row) { return tm(x) + (row.status_date ? '<div class="small muted">date ' + h(dmy(row.status_date)) + '</div>' : ''); }], ['field', 'Kya', function (x) { return h(x === 'status' ? 'Status' : (OO_F_LBL[x] || (x === 'manual_note' ? 'Note' : x))); }], ['to_value', 'Badlaav', function (x, row) { return (row.from_value ? '<s class="muted">' + h(row.from_value) + '</s> → ' : '') + '<b>' + h(x) + '</b>' + (row.note ? '<div class="small muted">' + h(row.note) + '</div>' : ''); }], ['source', 'Source', function (x, row) { return h(x) + '<div class="small muted">' + h(row.by_name || '') + '</div>'; }]]) : '<p class="muted small">Koi history nahi.</p>');
    $('ou_st').onchange = function () { $('ou_raw').value = val('ou_st') === l.status ? (l.raw_status || '') : ''; };
    $('ou_save').onclick = function () {
      var b = this, body = { id: l.id, status: val('ou_st'), raw_status: val('ou_raw'), status_date: val('ou_sd'), tracking_id: val('ou_trk'), courier: val('ou_cr'), packet_id: val('ou_pk'), despatch_date: val('ou_dd'), delivered_date: val('ou_dl'), note: val('ou_note') };
      b.disabled = true;
      call('ooUpdate', body).then(function (x) { toast(x.changed ? 'Update save: ' + x.changed + ' badlaav' : 'Koi change nahi tha'); d.remove(); if (x.changed) route(); }).catch(function (e) { b.disabled = false; ooFail(e); });
    };
  }).catch(function (e) { d.remove(); ooFail(e); });
}


// ---------------- v52: Return pickups (approved IM Sales returns for the warehouse team)
var RP_ORDER = ['to_pick', 'picked', 'received', 'processed'];
var RP_LBL = { to_pick: 'Pickup baaki', picked: 'Pick ho gaya', received: 'Warehouse me aa gaya', processed: 'Return updated (CN)' };
var RP_CLS = { to_pick: 'st-hold', picked: 'st-picked', received: 'st-billed', processed: 'st-delivered' };
var RP_DEPLOY_MSG = 'Return pickups server update (Code_v50) abhi deploy nahi hua. Apps Script mein Code_v50_return_pickups paste karke Manage deployments > pencil > New version karein.';
function hasRP() { return !!(S.m && S.m.features && S.m.features.return_pickups); }
function rpFail(e) { if (isUnknownAction(e)) toast(RP_DEPLOY_MSG, 'err'); else fail(e); }
function rpPill(s) { s = s || 'to_pick'; return '<span class="pill ' + (RP_CLS[s] || '') + '">' + h(RP_LBL[s] || s) + '</span>'; }
function rpQ(patch) { var q = hashQuery(); for (var k in patch) { if (patch[k] === '' || patch[k] == null) delete q[k]; else q[k] = patch[k]; } var s = Object.keys(q).map(function (k) { return encodeURIComponent(k) + '=' + encodeURIComponent(q[k]); }).join('&'); go('/rp' + (s ? '?' + s : '')); }
function rpHay(p) { return [p.ref, p.ret_id, p.credit_note_no, p.pickup_mode, p.company_approved_by, p.dealer_name, p.salesman, p.approved_by, p.area, p.zone, p.route, (p.lines || []).map(function (l) { return (l.item_name || '') + ' ' + (l.condition || ''); }).join(' ')].join(' ').toUpperCase(); }
function rpLinesTxt(p) {
  return (p.lines || []).map(function (l) { return h(l.item_name || '-') + ' × ' + h(l.appr_qty) + (l.condition ? ' <span class="muted">(' + h(l.condition) + ')</span>' : ''); }).join('<br>');
}
function rpAgeTxt(p) { return p.age_days === '' || p.age_days == null ? '' : (Number(p.age_days) ? Number(p.age_days) + ' din se approved' : 'Aaj approved'); }
function rpFilter(rows, f) {
  f = f || {};
  return (rows || []).filter(function (p) {
    if (f.st && p.status !== f.st) return false;
    if (f.area && p.area !== f.area) return false;
    if (f.sm && p.salesman !== f.sm) return false;
    if (f.q && rpHay(p).indexOf(String(f.q).toUpperCase()) < 0) return false;
    return true;
  });
}
function rpCard(p) {
  return '<a class="card" href="#/rp/' + p.id + '" data-rpid="' + p.id + '" style="display:block;text-decoration:none;color:inherit;margin-bottom:8px">' +
    '<div class="row"><b style="flex:1 1 auto">' + (p.ret_id ? '<span class="pill" style="background:#e8f0fe;color:#174ea6;margin-right:4px">' + h(p.ret_id) + '</span>' : '') + h(p.ref) + ' · ' + h(p.dealer_name) + '</b><span style="flex:0 0 auto">' + (p.pickup_mode === 'executive' ? '<span class="pill" style="background:#fff4e0;color:#8a5a00;margin-right:4px">Exec pickup</span>' : '') + rpPill(p.status) + '</span></div>' +
    '<div class="small muted">' + h(p.area || p.zone || '') + (p.salesman ? ' · ' + h(p.salesman) : '') + (p.approved_by ? ' · approved ' + h(dmy(String(p.approved_at || '').slice(0, 10))) + ' by ' + h(p.approved_by) : '') + '</div>' +
    '<div class="small" style="margin-top:4px">' + rpLinesTxt(p) + '</div>' +
    '<div class="small" style="margin-top:4px"><b>' + h(p.appr_qty) + ' pcs</b> approved' + (p.picked_qty ? ' · pick ' + h(p.picked_qty) : '') + (p.received_qty ? ' · receive ' + h(p.received_qty) : '') + (Number(p.ret_value) > 0 ? ' · <b>CN ' + inr(p.ret_value) + ' (' + h(p.ret_qty) + ' pcs)</b>' : '') +
    ((p.photos || []).length ? ' · 📷 ' + p.photos.length : '') + (rpAgeTxt(p) ? ' · ' + rpAgeTxt(p) : '') + '</div>' +
    (p.last_attempt_note ? '<div class="small short">Last visit: ' + h(p.last_attempt_note) + (p.attempts ? ' (' + p.attempts + ')' : '') + '</div>' : '') + '</a>';
}
function rpCsvRows(rows) {
  return (rows || []).map(function (p) {
    return { 'Ref': p.ref, 'Dealer': p.dealer_name, 'Area': p.area, 'Zone': p.zone, 'Salesman': p.salesman, 'Raised': p.raised_date,
      'Approved by': p.approved_by, 'Approved at': p.approved_at, 'Status': RP_LBL[p.status] || p.status,
      'Items': (p.lines || []).map(function (l) { return l.item_name + ' x' + l.appr_qty + (l.condition ? ' (' + l.condition + ')' : ''); }).join('; '),
      'Approved qty': p.appr_qty, 'Picked qty': p.picked_qty, 'Picked by': p.picked_by, 'Picked date': p.picked_date,
      'Received qty': p.received_qty, 'Received by': p.received_by, 'Note': p.pick_note || p.receive_note || p.last_attempt_note || '' };
  });
}
var RP_PHOTOS = {}; /* v53: a photo is fetched once per session (it was re-downloaded every time a card opened) */
function rpFillPhotos(root, pickupId) {
  Array.prototype.forEach.call(root.querySelectorAll('[data-rph]'), function (el) {
    var fid = el.getAttribute('data-rph');
    (RP_PHOTOS[fid] || (RP_PHOTOS[fid] = call('rpPhoto', { id: pickupId, file_id: fid }, true).then(function (r) { if (!(r && r.b64)) delete RP_PHOTOS[fid]; return r; }, function (e) { delete RP_PHOTOS[fid]; throw e; }))).then(function (r) {
      if (r && r.b64) el.innerHTML = '<img src="data:' + h(r.mime || 'image/jpeg') + ';base64,' + r.b64 + '" alt="return photo" style="width:140px;height:140px;object-fit:cover;border-radius:10px;border:1px solid var(--line)">';
      else el.innerHTML = '<a target="_blank" rel="noopener" href="' + h((r && r.url) || ('https://drive.google.com/file/d/' + fid + '/view')) + '">📷 Photo (Drive)</a>' + (r && r.error ? '<div class="small muted">' + h(r.error) + '</div>' : '');
    }).catch(function () { el.innerHTML = '<span class="muted small">Photo nahi khuli</span>'; });
  });
}
function vRP(v, p) {
  if (!can('rp')) return go('/q');
  if (!hasRP()) { v.innerHTML = '<div class="card" id="rp_old"><h2>↩️ Return pickups</h2><p>' + h(RP_DEPLOY_MSG) + '</p></div>'; return; }
  if (/^\/rp\/\d+$/.test(p)) return vRPDetail(v, Number(p.slice(4)));
  var q = hashQuery();
  v.innerHTML = '<h2>↩️ Return pickups</h2><div class="card muted center" id="rp_load">Load ho raha hai...</div>';
  function legacy() {
    call('rpData', {}).then(function (d) { drawRP(v, d, q); }).catch(function (e) {
      if (isUnknownAction(e)) v.innerHTML = '<div class="card" id="rp_old"><h2>↩️ Return pickups</h2><p>' + h(RP_DEPLOY_MSG) + '</p></div>';
      else fail(e);
    });
  }
  /* v53: backend Code_v51 has a read-only, cached rpList. Show the list at once (phone cache, then fresh), pull new approvals from IM Sales in the background. Older backend: old path. */
  if (!(S.m && S.m.features && S.m.features.rp_list)) return legacy();
  var pulled = false;
  loadViewData('rp', [{ a: 'rpList', d: {} }], function (rs, mode) {
    var r = rs[0]; if (!r || !r.ok) { if (r && isUnknownAction(r.error)) return legacy(); v.innerHTML = '<h2>↩️ Return pickups</h2><div class="card" id="rp_err">' + h((r && r.error) || 'Error') + '</div>'; return; }
    drawRP(v, r.data, q);
    if (mode !== 'cache' && !pulled && Date.now() - rpLastPull > 60000) {
      pulled = true; rpLastPull = Date.now();
      call('rpData', {}, true).then(function (x) { if (x && x.pull && (x.pull.added || x.pull.updated)) softRerender(function () { drawRP(v, x, hashQuery()); }); }, function () {});
    }
  });
}
var rpLastPull = 0;
function drawRP(v, d, q) {
  var fS = q.st || '', fA = q.area || '', fSm = q.sm || '', fq = (q.q || '').toUpperCase();
  var all = d.rows || [], LBL = d.label || RP_LBL, C = d.counts || {};
  var areas = [], sms = [];
  all.forEach(function (p) { if (p.area && areas.indexOf(p.area) < 0) areas.push(p.area); if (p.salesman && sms.indexOf(p.salesman) < 0) sms.push(p.salesman); });
  areas.sort(); sms.sort();
  var shown = rpFilter(all, { st: fS, area: fA, sm: fSm, q: fq });
  var kp = function (k, lbl, cls) { return '<a class="kpi" href="javascript:void 0" data-rst="' + k + '" style="text-decoration:none;color:inherit' + (fS === k ? ';outline:2px solid var(--brand)' : '') + '"><b class="' + (cls || '') + '">' + (C[k] || 0) + '</b><span>' + lbl + '</span></a>'; };
  v.innerHTML = '<div class="row"><h2 style="flex:1 1 auto">↩️ Return pickups</h2><button class="sm" id="rp_pull" style="flex:0 0 auto">🔄 Nayi approvals lao</button></div>' +
    (d.pull && d.pull.note ? '<div class="card short" id="rp_note">' + h(d.pull.note) + '</div>' : '') +
    (d.pull && d.pull.added ? '<p class="small muted">' + d.pull.added + ' nayi request list me aayi.</p>' : '') +
    '<div class="grid4" style="margin-bottom:10px" id="rp_kpi">' + kp('to_pick', LBL.to_pick, C.to_pick ? 'short' : '') + kp('picked', LBL.picked) + kp('received', LBL.received) + kp('processed', LBL.processed || 'Return updated') + '</div>' +
    '<div class="card" id="rp_filt"><div class="grid4">' +
    '<div><label>Status</label><select id="rp_st"><option value="">Sab status</option>' + RP_ORDER.map(function (k) { return '<option value="' + k + '"' + (k === fS ? ' selected' : '') + '>' + (LBL[k] || k) + '</option>'; }).join('') + '</select></div>' +
    '<div><label>Area</label><select id="rp_area"><option value="">Sab areas</option>' + areas.map(function (x) { return '<option' + (x === fA ? ' selected' : '') + '>' + h(x) + '</option>'; }).join('') + '</select></div>' +
    '<div><label>Salesman</label><select id="rp_sm"><option value="">Sab salesmen</option>' + sms.map(function (x) { return '<option' + (x === fSm ? ' selected' : '') + '>' + h(x) + '</option>'; }).join('') + '</select></div></div>' +
    '<label>Search (RET / RR no / dealer / item)</label><input id="rp_q" placeholder="RET-2612-0001 / RR-0001 / dealer" value="' + h(q.q || '') + '">' +
    '<div class="row" style="margin-top:8px"><button class="sm" id="rp_x" style="flex:0 0 auto">⬇ CSV</button><span class="small muted" id="rp_cnt"></span></div></div>' +
    '<div id="rp_body"></div>';
  function paint() { var rows = rpFilter(all, { st: val('rp_st'), area: val('rp_area'), sm: val('rp_sm'), q: val('rp_q') }); $('rp_cnt').textContent = rows.length + ' requests'; lazyList($('rp_body'), rows, rpCard, { empty: '<div class="card center muted">Is filter mein koi return pickup nahi.</div>' }); }
  paint();
  Array.prototype.forEach.call(v.querySelectorAll('[data-rst]'), function (a) { a.onclick = function () { rpQ({ st: a.dataset.rst === fS ? '' : a.dataset.rst }); }; });
  ['rp_st', 'rp_area', 'rp_sm'].forEach(function (id) { $(id).onchange = function () { rpQ({ st: val('rp_st'), area: val('rp_area'), sm: val('rp_sm'), q: val('rp_q') }); }; });
  $('rp_q').oninput = debounce(paint, 250);
  $('rp_x').onclick = function () { csv(rpCsvRows(rpFilter(all, { st: val('rp_st'), area: val('rp_area'), sm: val('rp_sm'), q: val('rp_q') })), 'Return-pickups'); };
  $('rp_pull').onclick = function () {
    var b = this; b.disabled = true; b.textContent = 'Laa rahe hain...';
    call('rpData', { force: 1 }).then(function (x) { toast((x.pull && x.pull.added) ? (x.pull.added + ' nayi aayi') : (x.pull && x.pull.note) ? x.pull.note : 'List refresh ho gayi'); drawRP(v, x, hashQuery()); }).catch(function (e) { b.disabled = false; b.textContent = '🔄 Nayi approvals lao'; rpFail(e); });
  };
}
function vRPDetail(v, id) {
  v.innerHTML = '<div class="card muted center">Load ho raha hai...</div>';
  call('rpGet', { id: id }).then(function (r) { drawRPDetail(v, r); }).catch(rpFail);
}
function drawRPDetail(v, r) {
  var p = r.pickup, log = r.log || [], live = p.status === 'to_pick', rec = p.status === 'picked';
  var td = today();
  function lineBlock(l, i) {
    var pq = (p.pick_lines || []).filter(function (x) { return Number(x.line_no) === Number(l.line_no); })[0];
    var ids = String(l.photo_ids || '').split(',').filter(Boolean);
    return '<div class="card"><div class="row"><h3 style="flex:1 1 auto">' + l.line_no + '. ' + h(l.item_name) + '</h3>' + (l.brand ? '<span class="pill">' + h(l.brand === 'TRYLO' ? 'Trylo' : l.brand) + '</span>' : '') + '</div>' +
      '<div class="small">Approved <b>' + h(l.appr_qty) + ' pcs</b> / request ' + h(l.qty) + (pq ? ' · pick ' + h(pq.picked_qty) : '') + '</div>' +
      '<div class="small muted">' + h(l.condition || '') + (l.bill_date ? ' · Bill ' + h(dmy(l.bill_date)) : '') + (l.age_bucket ? ' · ' + h(l.age_bucket) + ' mahine' : '') + (l.reason ? ' · ' + h(l.reason) : '') + '</div>' +
      (ids.length ? '<div class="row" style="flex-wrap:wrap;gap:8px;margin-top:8px">' + ids.map(function (fid) { return '<div data-rph="' + h(fid) + '" class="muted small">Photo load...</div>'; }).join('') + '</div>' : '') +
      (live ? '<label style="margin-top:8px">Pick qty (0 se ' + h(l.appr_qty) + ')<input type="number" min="0" max="' + h(l.appr_qty) + '" step="1" inputmode="numeric" data-rpl="' + l.line_no + '" value="' + h(l.appr_qty) + '"></label>' : '') + '</div>';
  }
  var procCard = '<div class="card" id="rp_proc"><h3>🧾 Return billing / Credit Note update</h3>' +
    (p.processed_at ? '<div class="small" style="margin-bottom:6px;color:#1e7e34"><b>Updated:</b> ' + h(p.ret_qty) + ' pcs · <b>' + inr(p.ret_value) + '</b>' + (p.credit_note_no ? ' · CN/Ref: <b>' + h(p.credit_note_no) + '</b>' : '') + (p.ret_date ? ' · ' + h(dmy(p.ret_date)) : '') + (p.processed_by ? ' by ' + h(p.processed_by) : '') + '</div>' : '<p class="small muted">Return qty aur value brand-wise update karein (sales billing ki tarah — IM Sales mein dealer/exec billing aur target vs achievement mein net ho jayega).</p>') +
    '<div class="grid4">' +
    '<div><label>Trylo qty (pcs)<input type="number" min="0" step="1" id="rp_tq" value="' + h(p.ret_trylo_qty || '') + '"></label></div>' +
    '<div><label>Trylo value (₹)<input type="number" min="0" step="1" id="rp_tv" value="' + h(p.ret_trylo_val || '') + '"></label></div>' +
    '<div><label>C9 qty (pcs)<input type="number" min="0" step="1" id="rp_cq" value="' + h(p.ret_c9_qty || '') + '"></label></div>' +
    '<div><label>C9 value (₹)<input type="number" min="0" step="1" id="rp_cv" value="' + h(p.ret_c9_val || '') + '"></label></div></div>' +
    '<div class="grid4" style="margin-top:6px">' +
    '<div><label>Other qty<input type="number" min="0" step="1" id="rp_oq" value="' + h(p.ret_other_qty || '') + '"></label></div>' +
    '<div><label>Other value (₹)<input type="number" min="0" step="1" id="rp_ov" value="' + h(p.ret_other_val || '') + '"></label></div>' +
    '<div><label>Credit Note / Ref No<input id="rp_cn" maxlength="60" placeholder="CN-2627-001" value="' + h(p.credit_note_no || '') + '"></label></div>' +
    '<div><label>Return Date<input type="date" id="rp_rdt" value="' + h(p.ret_date || td) + '"></label></div></div>' +
    '<label style="margin-top:6px">Note (optional)<input id="rp_pnote" maxlength="300" value="' + h(p.ret_note || '') + '" placeholder="Credit note / return remarks"></label>' +
    '<button class="primary big" id="rp_psave" style="margin-top:10px">' + (p.processed_at ? 'Return update save karein' : 'Return qty & value save karein') + '</button></div>';
  v.innerHTML = '<div class="row"><a href="#/rp" class="btn sm" style="flex:0 0 auto">← Return pickups</a><h2 style="flex:1 1 auto" id="rp_title">' + (p.ret_id ? h(p.ret_id) + ' · ' : '') + h(p.ref) + ' · ' + h(p.dealer_name) + '</h2>' + rpPill(p.status) + '</div>' +
    '<div class="card"><div class="small muted">' + h(p.area || p.zone || '') + (p.route ? ' · ' + h(p.route) : '') + (p.salesman ? ' · ' + h(p.salesman) : '') +
    (p.mobile ? ' · <a href="tel:' + h(p.mobile) + '">' + h(p.mobile) + '</a>' : '') + '</div>' +
    '<div class="small">Raised ' + h(dmy(p.raised_date)) + (p.approved_by ? ' · approved ' + h(dmy(String(p.approved_at || '').slice(0, 10))) + ' by <b>' + h(p.approved_by) + '</b>' : '') +
    ' · <b>' + h(p.appr_qty) + ' pcs</b>' + (p.st_status === 'partial' ? ' (partly approved)' : '') + '</div>' +
    '<div class="small"><b>Path:</b> ' + (p.pickup_mode === 'executive' ? 'Executive pickup' + (p.company_approved_by ? ' · Company approved by <b>' + h(p.company_approved_by) + '</b>' : '') + (p.exec_status ? ' · Office step: <b>' + h(p.exec_status) + '</b>' : '') : 'Warehouse pickup') + '</div>' +
    (p.approval_photo_id ? '<div style="margin-top:8px"><div class="small muted">Approval note photo</div><div data-rph="' + h(p.approval_photo_id) + '" class="muted small">Approval photo load...</div></div>' : '') +
    (p.decision_note ? '<div class="small">Decision: ' + h(p.decision_note) + '</div>' : '') +
    (p.remarks ? '<div class="small">Remarks: ' + h(p.remarks) + '</div>' : '') +
    (p.picked_at ? '<div class="small">Pick: ' + h(p.picked_qty) + ' pcs, ' + h(dmy(p.picked_date)) + ' by ' + h(p.picked_by) + (p.pick_note ? ' · ' + h(p.pick_note) : '') + '</div>' : '') +
    (p.pick_photo_id ? '<div style="margin-top:8px" data-rph="' + h(p.pick_photo_id) + '" class="muted small">Pick photo load...</div>' : '') +
    (p.received_at ? '<div class="small">Receive: ' + h(p.received_qty) + ' pcs by ' + h(p.received_by) + (p.receive_note ? ' · ' + h(p.receive_note) : '') + '</div>' : '') +
    (p.last_attempt_note ? '<div class="small short">Last visit (' + h(p.attempts) + '): ' + h(p.last_attempt_note) + '</div>' : '') + '</div>' +
    (p.lines || []).map(lineBlock).join('') +
    (live ? '<div class="card" id="rp_act"><h3>Pickup</h3><div class="grid2"><div><label>Pickup date<input type="date" id="rp_dt" value="' + h(td) + '" max="' + h(td) + '"></label></div></div>' +
      '<label>Note (kam qty ya problem par zaroori)<textarea id="rp_note" rows="2" maxlength="300" placeholder="jaise: 2 pcs dealer ne bech diye / shop band"></textarea></label>' +
      '<div style="margin-top:8px"><div class="small muted">Optional photo (jo maal uthaya)</div><div class="row" style="gap:6px;margin:4px 0"><label class="btn sm">📷 Camera<input type="file" accept="image/*" capture="environment" id="rp_cam" style="display:none"></label>' +
      '<label class="btn sm">🖼️ Gallery<input type="file" accept="image/*" id="rp_gal" style="display:none"></label></div><div id="rp_prev"></div></div>' +
      '<button class="primary big" id="rp_pick" style="margin-top:10px">Pick ho gaya mark karein</button>' +
      '<button class="warn big" id="rp_miss" style="margin-top:8px">Dealer nahi mila / shop band</button></div>' : '') +
    (rec ? '<div class="card" id="rp_rcv"><h3>Warehouse me receive</h3><label>Received qty (pcs)<input type="number" min="0" max="' + h(p.picked_qty) + '" step="1" inputmode="numeric" id="rp_rq" value="' + h(p.picked_qty) + '"></label>' +
      '<label>Note (alag qty par zaroori)<input id="rp_rn" maxlength="300" placeholder="jaise: 1 pc short, packing me nahi tha"></label>' +
      '<button class="good big" id="rp_ok" style="margin-top:10px">Warehouse me aa gaya</button></div>' : '') +
    procCard +
    '<div class="card"><h3>Status history</h3>' + ((log.length) ? '<ul class="tl">' + log.map(function (x) { return '<li><b>' + h(x.action) + '</b> · ' + h(x.by_name || '') + '<div class="small muted">' + tm(x.at) + (x.note ? ' · ' + h(x.note) : '') + '</div></li>'; }).join('') : '<p class="muted small">Koi history nahi.</p>') + '</ul></div>';
  rpFillPhotos(v, p.id);
  var photo = null;
  function takePhoto(inp) { if (!inp.files || !inp.files[0]) return; compressImg(inp.files[0]).then(function (x) { photo = x; $('rp_prev').innerHTML = '<img src="' + x.url + '" alt="pick preview" style="max-width:160px;border-radius:10px;margin-top:6px"> <button type="button" class="sm" id="rp_phx">Hatao</button>'; $('rp_phx').onclick = function () { photo = null; $('rp_prev').innerHTML = ''; }; }).catch(fail); inp.value = ''; }
  if ($('rp_cam')) { $('rp_cam').onchange = function () { takePhoto(this); }; $('rp_gal').onchange = function () { takePhoto(this); }; }
  if ($('rp_pick')) $('rp_pick').onclick = function () {
    var lines = (p.lines || []).map(function (l) { return { line_no: l.line_no, qty: Number(document.querySelector('[data-rpl="' + l.line_no + '"]').value) }; });
    var total = lines.reduce(function (a, x) { return a + (Number(x.qty) || 0); }, 0), note = val('rp_note');
    if (total < Number(p.appr_qty) && !note) return toast('Approved ' + p.appr_qty + ' pcs, pick ' + total + '. Kam kyun? note likhein.', 'err');
    if (total < 1) return toast('Kam se kam 1 pc pick karein, ya "Dealer nahi mila" dabayein.', 'err');
    var b = this, body = { id: p.id, date: val('rp_dt'), lines: lines, note: note }; if (photo) { body.photo_b64 = photo.b64; body.photo_mime = photo.mime; }
    b.disabled = true;
    call('rpPick', body).then(function (x) { toast(p.ref + ': Pick ho gaya (' + x.pickup.picked_qty + ' pcs)'); route(); }).catch(function (e) { b.disabled = false; rpFail(e); });
  };
  if ($('rp_miss')) $('rp_miss').onclick = function () {
    var note = val('rp_note'); if (!note) return toast('Kya hua? note likhein (jaise: dealer nahi mila).', 'err');
    var b = this; b.disabled = true;
    call('rpAttempt', { id: p.id, note: note }).then(function () { toast('Note save: pickup baaki hi hai'); route(); }).catch(function (e) { b.disabled = false; rpFail(e); });
  };
  if ($('rp_ok')) $('rp_ok').onclick = function () {
    var q = val('rp_rq'), note = val('rp_rn');
    if (Number(q) !== Number(p.picked_qty) && !note) return toast('Picked ' + p.picked_qty + ', receive ' + q + '. Farak kyun? note likhein.', 'err');
    var b = this; b.disabled = true;
    call('rpReceive', { id: p.id, qty: q, note: note }).then(function (x) { toast(p.ref + ': Warehouse me aa gaya (' + x.pickup.received_qty + ' pcs)'); route(); }).catch(function (e) { b.disabled = false; rpFail(e); });
  };
  if ($('rp_psave')) $('rp_psave').onclick = function () {
    var body = { id: p.id, ret_trylo_qty: val('rp_tq'), ret_trylo_val: val('rp_tv'), ret_c9_qty: val('rp_cq'), ret_c9_val: val('rp_cv'), ret_other_qty: val('rp_oq'), ret_other_val: val('rp_ov'), credit_note_no: val('rp_cn'), ret_date: val('rp_rdt'), ret_note: val('rp_pnote') };
    if (!(Number(body.ret_trylo_qty) > 0 || Number(body.ret_trylo_val) > 0 || Number(body.ret_c9_qty) > 0 || Number(body.ret_c9_val) > 0 || Number(body.ret_other_qty) > 0 || Number(body.ret_other_val) > 0)) return toast('Kam se kam ek brand ki return qty ya value daalein.', 'err');
    var b = this; b.disabled = true;
    call('rpProcess', body).then(function (x) { toast((p.ret_id || p.ref) + ': Return updated (' + x.pickup.ret_qty + ' pcs, ' + inr(x.pickup.ret_value) + ')'); route(); }).catch(function (e) { b.disabled = false; rpFail(e); });
  };
}
// non-admin logout: long-press title
$('title').addEventListener('click', function () { if (S.user && confirm('Logout karein?')) signOut(); });
// ---------------- v58: carry forward (last month's HOLD + not executed orders), manager Mark Delivered, Monthwise MIS. Pairs with backend Code_v55
/** Order date yyyy-mm-dd (ISO or dd-mm-yyyy), else created_at. */
function oYmd(o) { if (!o) return ''; var s = String(o.order_date || o.created_at || '').trim(), x; if ((x = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(s))) return x[1] + '-' + ('0' + Number(x[2])).slice(-2) + '-' + ('0' + Number(x[3])).slice(-2); if ((x = /^(\d{1,2})[-\/.](\d{1,2})[-\/.](\d{2,4})/.exec(s))) return (x[3].length === 2 ? '20' + x[3] : x[3]) + '-' + ('0' + Number(x[2])).slice(-2) + '-' + ('0' + Number(x[1])).slice(-2); return ''; }
function curMonthKey() { return today().slice(0, 7); }
/** Order from an earlier month still HOLD / not executed (not delivered / cancelled), or delivered with open leftover: carried into this month. Works on old backends too. */
function isCarried(o) {
  if (!o || o.archived_at || o.stage === 'cancelled' || o.stage === 'merged') return false;
  if (Number(o.carried)) return true;
  var m = oYmd(o).slice(0, 7); if (!m || m >= curMonthKey()) return false;
  return !!Number(o.hold) || o.stage !== 'delivered' || (o.pending_status === 'open' && Number(o.pending_qty) > 0);
}
var MON_ = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
function monLbl(mk) { mk = String(mk || ''); var m = Number(mk.slice(5, 7)); return m ? MON_[m - 1] + ' ' + mk.slice(0, 4) : mk; }
/** Queue date filter: "Is mahine" also shows orders carried forward from last month. */
function qDateIn(o, r, k) { var d = String(o.order_date || ''); return (d >= r[0] && d <= r[1]) || (k === 'month' && isCarried(o)); }
function hasMgrDeliver() { return feat('mgr_deliver'); }
/** Manager / admin direct Delivered: any open stage (HOLD too); a delivered order from last month can be cleared out of the current month. */
function canMgrDeliverUi(o) {
  if (!isMgr() || !hasMgrDeliver() || !o || o.stage === 'cancelled' || o.stage === 'merged' || o.archived_at) return false;
  return o.stage !== 'delivered' || oYmd(o).slice(0, 7) < curMonthKey();
}
function openMgrDeliver(orders, after) {
  var ok = (orders || []).filter(canMgrDeliverUi); if (!ok.length) return toast('Inme se koi order Delivered mark nahi ho sakta', 'err');
  var old = ok.filter(function (o) { return oYmd(o).slice(0, 7) < curMonthKey(); }).length;
  var note = prompt(ok.length + ' order Delivered mark karein (manager)?' + (old ? '\n' + old + ' pichhle mahine ke orders current month se hat jayenge (archive).' : '') + '\nHOLD ho to hat jayega. Note / reason (optional):', '');
  if (note === null) return;
  call('markDelivered', { ids: ok.map(function (o) { return o.id; }), note: note, done_by: (S.user && S.user.name) || '' }).then(function (r) {
    toast('Delivered: ' + r.delivered + (r.archived ? ' • current month se hataye: ' + r.archived : '') + (r.skipped_count ? ' • skip ' + r.skipped_count : ''));
    if (r.skipped_count) sheet('<h3>Skip: ' + r.skipped_count + '</h3>' + r.skipped.map(function (x) { return '<div class="chk">' + h(x.track_no || '#' + x.id) + ' <span class="small">' + h(x.dealer_name || '') + '</span> <span class="small short">' + h(x.reason) + '</span></div>'; }).join(''));
    if (after) after();
  }).catch(function (e) { if (isUnknownAction(e)) return toast('Mark Delivered ke liye naya backend (Code_v55) deploy karein.', 'err'); fail(e); });
}
var MIS = { q: '', kind: '', st: '' };
function misGo(m) { go('/mis' + (m ? '?month=' + encodeURIComponent(m) : '')); }
function vMis(v) {
  if (!isMgr()) return go('/q');
  var q = hashQuery(), month = /^\d{4}-\d{2}$/.test(q.month || '') ? q.month : '';
  v.innerHTML = '<div class="hub"><div class="hub-hero"><div><div class="hub-kicker">MIS reports</div><h2>Monthwise MIS</h2></div></div><p class="muted">Load ho raha hai…</p></div>';
  call('misMonthly', month ? { month: month, months: 12 } : { months: 12 }).then(function (d) { renderMis(v, d); }).catch(function (e) {
    if (isUnknownAction(e)) { v.innerHTML = '<div class="hub"><div class="hub-hero"><div><div class="hub-kicker">MIS reports</div><h2>Monthwise MIS</h2></div></div><div class="hub-card"><p>Yeh tab backend ke naye version (Code_v55) ke baad chalega. Apps Script mein <b>Code_v55.gs</b> paste karke deploy karein (Manage deployments, pencil, New version). Tab tak Performance / Fulfilment mein <b>Month</b> filter use karein.</p></div></div>'; return; }
    fail(e);
  });
}
function misRowsFilter(orders, f) {
  var s = String(f.q || '').trim().toUpperCase();
  return (orders || []).filter(function (o) {
    if (f.kind && o.kind !== f.kind) return false;
    if (f.st === 'hold' ? !Number(o.hold) || o.status !== 'open' : f.st && o.status !== f.st) return false;
    return !s || (o.dealer_name + ' ' + o.order_no + ' ' + o.track_no + ' ' + o.brands + ' ' + o.source).toUpperCase().indexOf(s) >= 0;
  });
}
function renderMis(v, d) {
  var sm = (d.detail && d.detail.summary) || {}, rows = d.rows || [], sel = d.month;
  function kpi(t, val, sub, cls) { return '<div class="hub-kpi ' + (cls || '') + '"><div class="t">' + h(t) + '</div><div class="v">' + val + '</div><div class="s">' + sub + '</div></div>'; }
  v.innerHTML = '<div class="hub"><div class="hub-hero"><div><div class="hub-kicker">MIS reports</div><h2>Monthwise MIS</h2><div class="small muted" style="margin-top:4px">' + h(monLbl(sel)) + (sm.running ? ' (chal raha mahina, aaj tak)' : '') + ' • order month + carry forward</div></div><button class="sm hub-btn" id="misx" style="flex:0">Export CSV</button></div>' +
    '<div class="hub-controls"><div><label>Month</label><select id="mism">' + (d.months || []).map(function (m) { return '<option value="' + h(m) + '"' + (m === sel ? ' selected' : '') + '>' + h(monLbl(m)) + (m === d.current ? ' (current)' : '') + '</option>'; }).join('') + '</select></div>' +
    '<div><label>Search</label><input id="misq" placeholder="Dealer / order / brand" value="' + h(MIS.q) + '"></div>' +
    '<div><label>Orders</label><select id="misk"><option value="">Sab</option><option value="received"' + (MIS.kind === 'received' ? ' selected' : '') + '>Is mahine aaye</option><option value="carried"' + (MIS.kind === 'carried' ? ' selected' : '') + '>Carry forward (purane)</option></select></div>' +
    '<div><label>Status</label><select id="miss"><option value="">Sab</option><option value="open"' + (MIS.st === 'open' ? ' selected' : '') + '>Open (not executed)</option><option value="hold"' + (MIS.st === 'hold' ? ' selected' : '') + '>HOLD</option><option value="delivered"' + (MIS.st === 'delivered' ? ' selected' : '') + '>Delivered</option><option value="cancelled"' + (MIS.st === 'cancelled' ? ' selected' : '') + '>Cancelled</option></select></div></div>' +
    '<div class="hub-kpis" id="miskpi">' +
      kpi('Carried in', sm.carried_in || 0, pcs(sm.carried_in_pcs || 0) + ' • pichhle mahino se' + (sm.carried_in_hold ? ' • ' + sm.carried_in_hold + ' HOLD' : ''), 'hub-warnk') +
      kpi('Received', sm.received || 0, pcs(sm.received_pcs || 0) + ' • is mahine ke orders', 'hub-gold') +
      kpi('Delivered', sm.delivered || 0, (sm.delivered_own || 0) + ' is mahine ke + ' + (sm.delivered_carried || 0) + ' carried' + (sm.mgr_delivered ? ' • ' + sm.mgr_delivered + ' manager ne mark kiye' : ''), 'hub-good') +
      kpi('Billed', sm.billed || 0, pcs(sm.billed_qty || 0) + ' billed', '') +
      kpi('Cancelled', sm.cancelled || 0, 'is mahine cancel', '') +
      kpi(sm.running ? 'Open now' : 'Carried out', sm.carried_out || 0, pcs(sm.carried_out_pcs || 0) + (sm.running ? (sm.hold_out ? ' • ' + sm.hold_out + ' HOLD' : '') + ' • abhi pending' : ' • agle mahine carry'), 'hub-danger') +
    '</div>' +
    '<div class="hub-card"><div class="hub-head"><h3>Month-wise summary</h3><span class="small muted">Row dabayein = us mahine ka filter</span></div><div class="tw"><table id="mist"><thead><tr><th>Month</th><th>Carried in</th><th>Received</th><th>Delivered (own + carried)</th><th>Cancelled</th><th>Billed pcs</th><th>Carried out / open</th><th>Executed %</th></tr></thead><tbody>' +
      rows.map(function (r) { return '<tr data-m="' + h(r.month) + '" style="cursor:pointer' + (r.month === sel ? ';background:var(--line)' : '') + '"><td><strong>' + h(monLbl(r.month)) + '</strong>' + (r.running ? ' <span class="hub-badge hub-warn">current</span>' : '') + '</td><td>' + r.carried_in + '</td><td>' + r.received + ' <span class="small muted">' + pcs(r.received_pcs) + '</span></td><td>' + r.delivered + ' <span class="small muted">(' + r.delivered_own + ' + ' + r.delivered_carried + ')</span></td><td>' + r.cancelled + '</td><td>' + fulNum(r.billed_qty) + '</td><td>' + r.carried_out + (r.hold_out ? ' <span class="small short">' + r.hold_out + ' HOLD</span>' : '') + '</td><td>' + fulPctCell(r.exec_pct) + '</td></tr>'; }).join('') + '</tbody></table></div></div>' +
    ((d.detail && d.detail.brands && d.detail.brands.length) ? '<div class="hub-card"><div class="hub-head"><h3>Brand-wise (' + h(monLbl(sel)) + ')</h3></div>' + table(d.detail.brands, [['brand', 'Brand'], ['received_pcs', 'Received pcs', fulNum], ['carried_pcs', 'Carried in pcs', fulNum]]) + '</div>' : '') +
    '<div class="hub-card"><div class="hub-head"><h3>Orders (<span id="misn">0</span>)</h3></div><div id="misl"></div></div></div>';
  function drawL() {
    var f = misRowsFilter((d.detail && d.detail.orders) || [], MIS);
    $('misn').textContent = f.length + (d.detail && d.detail.total > f.length ? ' / ' + d.detail.total : '');
    $('misl').innerHTML = f.length ? table(f.slice(0, 500), [['id', 'Order', function (x, r) { return '<a href="#/o/' + x + '"><b>' + h(r.track_no || '#' + x) + '</b></a><div class="small muted">' + h(r.order_no) + '</div>'; }], ['order_date', 'Date', dmy], ['kind', 'Type', function (x, r) { return x === 'carried' ? '<span class="hub-badge hub-warn">↪ Carry fwd ' + h(monLbl(r.order_month)) + '</span>' : 'Is mahine'; }], ['dealer_name', 'Dealer'], ['brands', 'Brand'], ['pcs', 'Pcs', fulNum], ['status', 'Status', function (x, r) { return x === 'delivered' ? '<span class="hub-badge hub-ok">Delivered ' + h(dmy(r.delivered_day)) + '</span>' + (r.mgr_delivered ? ' <span class="small muted">manager</span>' : '') : x === 'cancelled' ? '<span class="hub-badge">Cancelled</span>' : '<span class="hub-badge hub-bad">Open</span>' + (Number(r.hold) ? ' <span class="short">HOLD</span>' : ''); }], ['stage', 'Stage abhi', function (x) { return h(stageLbl(x)); }]]) : '<p class="muted small">Is filter mein koi order nahi.</p>';
    return f;
  }
  var shown = drawL();
  $('mism').onchange = function () { misGo(this.value); };
  Array.prototype.forEach.call(document.querySelectorAll('#mist [data-m]'), function (tr) { tr.onclick = function () { misGo(tr.getAttribute('data-m')); }; });
  $('misq').oninput = debounce(function () { MIS.q = val('misq'); shown = drawL(); }, 180);
  $('misk').onchange = function () { MIS.kind = this.value; shown = drawL(); };
  $('miss').onchange = function () { MIS.st = this.value; shown = drawL(); };
  $('misx').onclick = function () { csv(shown.map(function (o) { return { month: sel, type: o.kind, order_month: o.order_month, tracking_no: o.track_no, order_no: o.order_no, order_date: o.order_date, dealer: o.dealer_name, brands: o.brands, pcs: o.pcs, status: o.status, delivered_day: o.delivered_day, hold: o.hold, stage_now: o.stage }; }), 'mis-' + sel); };
}
bindOrderCardClicks();
route();
})();
