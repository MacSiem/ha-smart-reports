'use strict';
// DB1 card layout module: a byte copy of ha-tools-shared, vendored once inside
// the card's closure between markers, with its source hash on a provenance line.
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const root=path.join(__dirname,'..');
// ha-tools-shared 9bb8e47 (branch module-1.0.4): card layout 1.0.4 (warn and error tint the card background,
// compact height independent of role and width; version constant LAYOUT_VERSION, one frontend VERSION).
// ha-tools-shared e2128b9 (branch module-1.0.4, SR-3): the full name in the title of a cut-off button/tile name
// (as Energy Optimizer 4.1.2), Compact's wrapping notice row and the missing-entity helpers with field labels.
const SHARED_SHA='d20f816edec8c73720bcc5c4726f1997be417d1387d1d00f165248f4156010bd';
const sha=value=>crypto.createHash('sha256').update(value).digest('hex');

test('shared/ha-tools-card-layout.js is the pinned ha-tools-shared 1.0.4 copy',()=>{
 const raw=fs.readFileSync(path.join(root,'shared/ha-tools-card-layout.js'));
 assert.equal(sha(raw),SHARED_SHA);
});

test('the card holds exactly one layout block, identical to the shared source, inside its closure',()=>{
 const raw=fs.readFileSync(path.join(root,'shared/ha-tools-card-layout.js'),'utf8');
 const inline=raw.split('// Node tests use the canonical factory;')[0].trimEnd();
 const card=fs.readFileSync(path.join(root,'src','ha-smart-reports.js'),'utf8');
 const blocks=[...card.matchAll(/^\/\/ Provenance: ha-tools-shared shared\/ha-tools-card-layout\.js (\S+) SHA256 ([0-9a-f]{64})\n\/\/ HA_CARD_LAYOUT_START\n([\s\S]*?)\n\/\/ HA_CARD_LAYOUT_END$/gm)];
 assert.equal(blocks.length,1);
 assert.equal(blocks[0][1],'1.0.4');
 assert.equal(blocks[0][2],SHARED_SHA);
 assert.equal(blocks[0][3],inline);
 assert.equal(card.split('function createCardLayoutV1(').length,2);
 // Declared inside the registration closure, never as a window global.
 const at=card.indexOf('// HA_CARD_LAYOUT_START');
 assert.ok(at>card.indexOf('(function registerHASmartReports() {')&&at<card.lastIndexOf('})();'));
});

test('the vendored module is 1.0.4 with dialog behaviour revision 2',()=>{
 const card=fs.readFileSync(path.join(root,'src','ha-smart-reports.js'),'utf8');
 const block=card.split('// HA_CARD_LAYOUT_START\n')[1].split('\n// HA_CARD_LAYOUT_END')[0];
 assert.match(block,/^  const LAYOUT_VERSION = '1\.0\.4';$/m);
 assert.match(block,/^    VERSION:LAYOUT_VERSION, /m,'the VERSION export stays');
 // After a 1.0.0 or 1.0.1 bundle defined the dialog first, 1.0.2 registers ha-tools-full-card-dialog-v1-r2.
 assert.match(block,/^  const DIALOG_REVISION = 2;$/m);
 for(const name of ['showTitle','displayNameFor','returnTarget','tabTrapTarget'])assert.match(block,new RegExp('\\b'+name+'\\b'));
});

test('the state background tint comes from the module only (no second SR tint on top)',()=>{
 const card=fs.readFileSync(path.join(root,'src','ha-smart-reports.js'),'utf8');
 const block=card.split('// HA_CARD_LAYOUT_START\n')[1].split('\n// HA_CARD_LAYOUT_END')[0];
 const outside=card.replace(block,'');
 assert.match(block,/\.hat-l\[data-state=warn\],\.hat-l\[data-state=error\]\{background:linear-gradient\(var\(--hat-l-tint\),var\(--hat-l-tint\)\),var\(--hat-l-bg\)\}/);
 assert.doesNotMatch(outside,/\.hat-l\[data-state=(warn|error)\][^{]*\{[^}]*background/,'SR adds no state background to the module surface');
 assert.doesNotMatch(outside,/--hat-l-state\) 22%/);
});
