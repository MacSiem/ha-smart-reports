'use strict';
// DB1 card layout module: a byte copy of ha-tools-shared, vendored once inside
// the card's closure between markers, with its source hash on a provenance line.
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const root=path.join(__dirname,'..');
const SHARED_SHA='63c748d9cce9dd07af85b92c508cb720ab616bd8aff2348e3fa59c0c72299617';
const sha=value=>crypto.createHash('sha256').update(value).digest('hex');

test('shared/ha-tools-card-layout.js is the pinned ha-tools-shared 1.0.0 copy',()=>{
 const raw=fs.readFileSync(path.join(root,'shared/ha-tools-card-layout.js'));
 assert.equal(sha(raw),SHARED_SHA);
});

test('the card holds exactly one layout block, identical to the shared source, inside its closure',()=>{
 const raw=fs.readFileSync(path.join(root,'shared/ha-tools-card-layout.js'),'utf8');
 const inline=raw.split('// Node tests use the canonical factory;')[0].trimEnd();
 const card=fs.readFileSync(path.join(root,'ha-smart-reports.js'),'utf8');
 const blocks=[...card.matchAll(/^\/\/ Provenance: ha-tools-shared shared\/ha-tools-card-layout\.js (\S+) SHA256 ([0-9a-f]{64})\n\/\/ HA_CARD_LAYOUT_START\n([\s\S]*?)\n\/\/ HA_CARD_LAYOUT_END$/gm)];
 assert.equal(blocks.length,1);
 assert.equal(blocks[0][1],'1.0.0');
 assert.equal(blocks[0][2],SHARED_SHA);
 assert.equal(blocks[0][3],inline);
 assert.equal(card.split('function createCardLayoutV1(').length,2);
 // Declared inside the registration closure, never as a window global.
 const at=card.indexOf('// HA_CARD_LAYOUT_START');
 assert.ok(at>card.indexOf('(function registerHASmartReports() {')&&at<card.lastIndexOf('})();'));
});
