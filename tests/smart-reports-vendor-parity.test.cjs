'use strict';
// The served card must equal its reviewed shared sources. 4.3.2 changed three
// Calendar blocks only in the card, so `sync-export-vendors.cjs --check` failed
// on 4.4.0 without any test noticing; this keeps the check in the suite.
const test=require('node:test'),assert=require('node:assert/strict');
const path=require('node:path'),{spawnSync}=require('node:child_process');
const root=path.join(__dirname,'..');

test('sync-export-vendors --check: every vendored block equals its reviewed shared source',()=>{
 const run=spawnSync(process.execPath,[path.join(root,'scripts/sync-export-vendors.cjs'),'--check'],{cwd:root,encoding:'utf8'});
 assert.equal(run.status,0,run.stderr);
 assert.match(run.stdout,/parity confirmed/);
});
