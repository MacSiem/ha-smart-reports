'use strict';
// The frontend publish check reads a plugin's version from every
// `const VERSION = 'x.y.z'` literal in the served asset and rejects the asset
// when they disagree. Vendored modules must therefore not declare their own
// `VERSION` constant (card layout 1.0.3 calls it LAYOUT_VERSION). Same pattern
// as the check, kept here because CI has no access to the release scripts.
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const root=path.join(__dirname,'..');
const FRONTEND_VERSION=/const VERSION = ['"]([0-9]+\.[0-9]+\.[0-9]+)['"]/g;

test('the served asset declares exactly one frontend version, the release version',()=>{
 const hacs=JSON.parse(fs.readFileSync(path.join(root,'hacs.json'),'utf8'));
 assert.equal(hacs.filename,'ha-smart-reports.js');assert.equal(hacs.content_in_root,true);
 const source=fs.readFileSync(path.join(root,hacs.filename),'utf8');
 const found=[...source.matchAll(FRONTEND_VERSION)].map(m=>m[1]);
 assert.equal(found.length,1,`one VERSION literal, found ${JSON.stringify(found)}`);
 assert.equal(source.startsWith('/* GENERATED FILE'),false,'not a generated bundle with its own version header');
 // The same release is named by the card banner, its registration constant and the newest changelog entry.
 const release=found[0];
 assert.equal(source.match(/^ \* Version: (\S+)$/m)[1],release);
 // 4.4.2 (SR-2): the served card is built from src/; its registration constant lives there.
 const readable=fs.readFileSync(path.join(root,'src','ha-smart-reports.js'),'utf8');
 assert.equal(readable.match(/const SMART_REPORTS_VERSION = '([^']+)';/)[1],release);
 assert.equal(readable.match(/^ \* Version: (\S+)$/m)[1],release);
 assert.equal(fs.readFileSync(path.join(root,'CHANGELOG.md'),'utf8').match(/^## (\d+\.\d+\.\d+) /m)[1],release);
});

test('the vendored card layout keeps its version under a different name',()=>{
 const card=fs.readFileSync(path.join(root,'src','ha-smart-reports.js'),'utf8');
 const block=card.split('// HA_CARD_LAYOUT_START\n')[1].split('\n// HA_CARD_LAYOUT_END')[0];
 assert.equal([...block.matchAll(FRONTEND_VERSION)].length,0);
 assert.match(block,/^  const LAYOUT_VERSION = '\d+\.\d+\.\d+';$/m);
});
