'use strict';
// 4.4.3: plain wording in both languages, and no tracked text file names a folder of the maintainer's computer.
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {SOURCE_PATH}=require('./helpers/smart-reports-harness.cjs');
const root=path.join(__dirname,'..');
const texts=require('./fixtures/v443-texts.json');

test('every replaced text is gone from the card and its new wording is there',()=>{
 const card=fs.readFileSync(SOURCE_PATH,'utf8');
 const quoted=text=>['"',"'",'`'].some(q=>card.includes(q+text+q));
 assert.ok(texts.length>250,String(texts.length));
 for(const [before,after] of texts){assert.equal(quoted(before),false,`old text: ${before}`);assert.ok(card.includes(after),`new text: ${after}`);}
});
test('the new texts name no internal mechanism',()=>{
 for(const [,after] of texts)assert.doesNotMatch(after,/backend|readback|snapshot|migawk|metada|schema|schemat[uó]|fallback|provenance|reconcil|rejestrator|recorder statistic/i,after);
});
test('no text file in the repository names a folder of the maintainer\'s computer',()=>{
 const found=[],walk=dir=>{for(const entry of fs.readdirSync(dir,{withFileTypes:true})){
  if(['.git','node_modules'].includes(entry.name))continue;
  const file=path.join(dir,entry.name);
  if(entry.isDirectory())walk(file);
  else if(/\.(json|md|html|mjs|cjs|js|ya?ml)$/.test(entry.name)&&file!==__filename&&/\/private\/tmp\/|\/Volumes\/[A-Z]|\/Users\/[a-z]+\//.test(fs.readFileSync(file,'utf8')))found.push(path.relative(root,file));
 }};walk(root);
 assert.deepEqual(found,[]);
 const shots=JSON.parse(fs.readFileSync(path.join(root,'docs/screenshots/marketing/shots.json'),'utf8'));
 assert.equal(shots.root,'<root>');assert.equal(shots.out,'docs/screenshots/marketing');
});
