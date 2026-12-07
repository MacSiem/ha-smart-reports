'use strict';
// A card configured without `variant` (the earlier layout, including legacy
// `compact: true`) renders exactly as Smart Reports 4.4.0. The golden file was
// written from the released 4.4.0 card by tests/helpers/no-variant-render.cjs;
// the version string is the only part replaced.
const test=require('node:test'),assert=require('node:assert/strict');
const golden=require('./fixtures/no-variant-render-4.4.0.json');
const {renderNoVariant}=require('./helpers/no-variant-render.cjs');
const {SOURCE_PATH}=require('./helpers/smart-reports-harness.cjs');

test('cards without variant render byte for byte as 4.4.0 (DOM, grid and card size)',async()=>{
 const now=await renderNoVariant(SOURCE_PATH);
 assert.deepEqual(now.map(r=>r.name),golden.map(r=>r.name));
 for(const [i,expected] of golden.entries()){
  assert.deepEqual(now[i].grid,expected.grid,expected.name);
  assert.equal(now[i].size,expected.size,expected.name);
  assert.equal(now[i].html,expected.html,expected.name);
 }
});
