'use strict';
// A card configured without `variant` (the earlier layout, including legacy
// `compact: true`) renders exactly as Smart Reports 4.4.0. The golden file was
// written from the released 4.4.0 card by tests/helpers/no-variant-render.cjs;
// the version string is the only part replaced.
// 4.4.2 (V8): the markup stays byte for byte; the report style sheet may only
// have lost the dead Tile rules listed in fixtures/v442-removed-css.json, none of
// which matches the golden markup (parsed as HTML).
const test=require('node:test'),assert=require('node:assert/strict');
const golden=require('./fixtures/no-variant-render-4.4.0.json');
const removed=require('./fixtures/v442-removed-css.json');
const {renderNoVariant}=require('./helpers/no-variant-render.cjs');
const {SOURCE_PATH}=require('./helpers/smart-reports-harness.cjs');
const {assertOnlyUnusedCssRemoved}=require('./helpers/css-diff.cjs');
// 4.4.2 kit fixes: the only reviewed text change in the earlier layout (Energy not configured names the menu path).
const TEXT=[['Configure Energy Dashboard or select explicit statistics.','Energy is not configured. Set it up in Settings → Dashboards → Energy, or choose statistics in the card editor.'],
 // 4.4.2 statematrix fixes: the support line lines up with the report content instead of touching the card edge.
 ['class="donate-section" data-source="own-card" style="margin:8px 0 0;padding:4px 0;','class="donate-section" data-source="own-card" style="margin:8px 0 0;padding:4px 16px 4px 20px;'],
 // Polish plural of source hours: 2–4 and 22–24 take "godziny" (24 / 24 godziny źródeł).
 ['24 / 24 godzin źródeł','24 / 24 godziny źródeł'],
 // The legacy compact summary drops its empty list of changes (nothing is drawn either way).
 ['<ul aria-label="Largest measured changes"></ul>',''],
 // English status words instead of raw keys.
 ['<span class="status-ready">ready</span>','<span class="status-ready">complete</span>'],
 // Plain wording of the comparison checkbox.
 ['<span>Compare previous local-calendar period</span>','<span>Compare with the previous period</span>'],['<span>Porównaj poprzedni okres kalendarza lokalnego</span>','<span>Porównaj z poprzednim okresem</span>'],['<ul aria-label="Największe zmierzone zmiany"></ul>','']];
// 4.4.3: plainer wording. The list of changed texts is the only other reviewed difference; layout and numbers stay.
const WORDING=require('./fixtures/v443-texts.json').filter(([from])=>from.includes(' ')||from==='Recorder-backed').sort((a,b)=>b[0].length-a[0].length);
const kitText=html=>[...TEXT,...WORDING].reduce((out,[from,to])=>out.split(from).join(to),html);

test('cards without variant render byte for byte as 4.4.0 (DOM, grid and card size); CSS lost only the listed dead rules',async()=>{
 const now=await renderNoVariant(SOURCE_PATH);
 const key=r=>`${r.at}|${r.selector}`,reviewed=[...new Set(removed.rules.map(key))].sort();
 assert.deepEqual(now.map(r=>r.name),golden.map(r=>r.name));
 for(const [i,expected] of golden.entries()){
  assert.deepEqual(now[i].grid,expected.grid,expected.name);
  assert.equal(now[i].size,expected.size,expected.name);
  const proof=assertOnlyUnusedCssRemoved(kitText(expected.html),now[i].html,expected.name);
  assert.deepEqual([...new Set(proof.removed.map(key))].sort(),reviewed,`${expected.name}: exactly the reviewed rules are gone`);
 }
});
