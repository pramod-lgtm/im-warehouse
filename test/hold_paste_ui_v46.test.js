// v46 frontend: hold list paste parser (tab / pipe / CSV, Indian amounts), manual dealer pick UI, sw bump.
// Run: node test/hold_paste_ui_v46.test.js [frontend dir]
const fs = require('fs'), vm = require('vm'), assert = require('assert'), path = require('path');
const FE = process.argv[2] || path.join(__dirname, '..');
const src = fs.readFileSync(path.join(FE, 'app.js'), 'utf8'), sw = fs.readFileSync(path.join(FE, 'sw.js'), 'utf8');
const ctx = {}; vm.createContext(ctx); vm.runInContext(src.slice(src.indexOf('function holdAmt'), src.indexOf('function vHoldList')), ctx);
const P = s => JSON.parse(JSON.stringify(ctx.parseHoldPaste(s)));
let n = 0; const t = (m, f) => { f(); n++; console.log('ok', m); };
t('pipe paste (27 Nov list) -> 4 fields, OS 16,127 kept whole', () => {
  const r = P('MADRAS STORE | CHEQUE BOUNCE | CB | 16,127\nPOOJA SUHAG BHANDAR | CRITICAL >150d | TRYLO | 1,037');
  assert.deepStrictEqual(r[0], { dealer: 'MADRAS STORE', why: 'CHEQUE BOUNCE', brand: 'CB', os: '16127' });
  assert.equal(r[1].os, '1037');
});
t('Excel tab paste with formatted amount (the v45 parser cut 16,127 to 16)', () => {
  assert.deepStrictEqual(P('M/S Madras Store\tCRITICAL >150d\tC9\t11,828')[0], { dealer: 'M/S Madras Store', why: 'CRITICAL >150d', brand: 'C9', os: '11828' });
  assert.equal(P('A\tB\tC\t1,20,127')[0].os, '120127');
  assert.equal(P('A, B\tWHY\tC9\t₹ 5,000')[0].dealer, 'A, B'); // comma inside a name is fine in tab paste
});
t('CSV paste: quoted amount, unquoted Indian amount, Rs prefix', () => {
  assert.equal(P('SHIV STORE,CRITICAL,TRYLO,"3,190"')[0].os, '3190');
  assert.equal(P('SHIV STORE,CRITICAL,TRYLO,1,20,127')[0].os, '120127');
  assert.equal(P('SHIV STORE,CRITICAL,TRYLO,Rs 900')[0].os, '900');
});
t('header row, markdown separator, numbering and blank lines are skipped', () => {
  const r = P('Dealer | Reason | Brand | OS\n|---|---|---|---|\n| 1. U-TURN | >100d after credits | TRYLO | 3,736 |\n\n');
  assert.equal(r.length, 1); assert.deepStrictEqual(r[0], { dealer: 'U-TURN', why: '>100d after credits', brand: 'TRYLO', os: '3736' });
});
t('match UI: unmatched / ambiguous rows get a candidate select + dealer search (manual match), save strips candidates', () => {
  const v = src.slice(src.indexOf('function vHoldList'), src.indexOf('// HOLD orders -> Excel'));
  assert.ok(/data-ms="/.test(v) && /data-mi="/.test(v) && /list="dl_hd"/.test(v));
  assert.ok(/function holdPick\(x, d\)/.test(v) && /delete y\.candidates/.test(v));
  assert.ok(!/x\.status === 'none' \? ' disabled'/.test(v)); // v45 disabled unmatched rows with no way to fix them
  assert.ok(/call\('importHoldList', \{ list_date: val\('ld'\), rows: pick \}\)/.test(v));
});
t('sw cache bumped to v46 or later', () => { assert.ok(Number((sw.match(/const C='im-warehouse-v(\d+)[a-z]?'/) || [])[1]) >= 46); });
console.log(n + ' passed');
