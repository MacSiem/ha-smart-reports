'use strict';
// DB1 card layout module: a byte copy of ha-tools-shared, vendored once inside
// the card's closure between markers, with its source hash on a provenance line.
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const root=path.join(__dirname,'..');
// ha-tools-shared 1a7ebdd: card layout 1.0.2 (focus return after a re-render, Bubble card shadow).
const SHARED_SHA='c07a9f86e252cf52b2db4351a848085349e0e176f2e0cea04051504a4a7039a0';
const sha=value=>crypto.createHash('sha256').update(value).digest('hex');

test('shared/ha-tools-card-layout.js is the pinned ha-tools-shared 1.0.2 copy',()=>{
 const raw=fs.readFileSync(path.join(root,'shared/ha-tools-card-layout.js'));
 assert.equal(sha(raw),SHARED_SHA);
});

test('the card holds exactly one layout block, identical to the shared source, inside its closure',()=>{
 const raw=fs.readFileSync(path.join(root,'shared/ha-tools-card-layout.js'),'utf8');
 const inline=raw.split('// Node tests use the canonical factory;')[0].trimEnd();
 const card=fs.readFileSync(path.join(root,'ha-smart-reports.js'),'utf8');
 const blocks=[...card.matchAll(/^\/\/ Provenance: ha-tools-shared shared\/ha-tools-card-layout\.js (\S+) SHA256 ([0-9a-f]{64})\n\/\/ HA_CARD_LAYOUT_START\n([\s\S]*?)\n\/\/ HA_CARD_LAYOUT_END$/gm)];
 assert.equal(blocks.length,1);
 assert.equal(blocks[0][1],'1.0.2');
 assert.equal(blocks[0][2],SHARED_SHA);
 assert.equal(blocks[0][3],inline);
 assert.equal(card.split('function createCardLayoutV1(').length,2);
 // Declared inside the registration closure, never as a window global.
 const at=card.indexOf('// HA_CARD_LAYOUT_START');
 assert.ok(at>card.indexOf('(function registerHASmartReports() {')&&at<card.lastIndexOf('})();'));
});

test('the vendored module is 1.0.2 with dialog behaviour revision 2',()=>{
 const card=fs.readFileSync(path.join(root,'ha-smart-reports.js'),'utf8');
 const block=card.split('// HA_CARD_LAYOUT_START\n')[1].split('\n// HA_CARD_LAYOUT_END')[0];
 assert.match(block,/^  const VERSION = '1\.0\.2';$/m);
 // After a 1.0.0 or 1.0.1 bundle defined the dialog first, 1.0.2 registers ha-tools-full-card-dialog-v1-r2.
 assert.match(block,/^  const DIALOG_REVISION = 2;$/m);
 for(const name of ['showTitle','displayNameFor','returnTarget','tabTrapTarget'])assert.match(block,new RegExp('\\b'+name+'\\b'));
});
