'use strict';
// 4.4.2 (SR-2): the HACS-served card is a pinned esbuild minification of the reviewed source.
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {build,SOURCE,TARGET}=require('../scripts/build-card.cjs');
const served=fs.readFileSync(TARGET,'utf8'),source=fs.readFileSync(SOURCE,'utf8');

test('the served card is exactly a fresh build of src/ha-smart-reports.js',()=>{
 assert.equal(served,build(),'run npm run build');
});

test('the build keeps tags, events, labels and both languages; it adds no module wrapper or global',()=>{
 for(const literal of ["'ha-smart-reports'","'ha-smart-reports-editor'",'hass-more-info','ha-tools-full-card-dialog-v1','Encja do szczegółów','Entity for details','Nie znaleziono encji'])
  assert.ok(served.includes(literal.replace(/'/g,'"'))||served.includes(literal),literal);
 assert.doesNotMatch(served,/__commonJS|__require|exports:\{\}/,'no CommonJS wrapper (it would turn the typeof module guards on in the browser)');
 assert.match(served,/^\/\*\*\n \* Home Assistant Smart Reports Card v\d+\.\d+\.\d+\n/);
 assert.match(served,/\n\{\nconst VERSION = '\d+\.\d+\.\d+';\n\(\(\)=>\{/);
 assert.ok(served.endsWith('})();\n}\n'));
 // Run as a classic script in a bare context: nothing but the card's own window properties appear.
 const defined=[],context={customElements:{get:()=>undefined,define:tag=>defined.push(tag),whenDefined:()=>Promise.resolve()},console:{info(){},warn(){}}};
 context.window=context;
 try{vm.runInNewContext(served,context);}catch(error){/* a bare context lacks HTMLElement; only the scope matters here */}
 for(const name of Object.keys(context))assert.ok(['customElements','console','window','customCards'].includes(name)||name.startsWith('__haSmartReports'),`leaked global ${name}`);
 assert.ok(source.length>served.length*1.3);
});
