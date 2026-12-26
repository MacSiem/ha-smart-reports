'use strict';
// 4.4.2 (V8): the card lost the dead report-scaffold CSS of the Tile drawn before
// 4.4.1, without a build step and without a visible change. Proofs:
// - static: nothing in the card can produce what the removed rules select;
// - runtime: no removed selector matches any element of the rendered card for an
//   administrator and a household member, English and Polish, every size and
//   option, the full-report window included;
// - golden (smart-reports-no-variant-golden): markup byte for byte, CSS minus
//   exactly these rules.
// The 450 000 B goal is out of reach without minification: the vendored shared
// modules, which must stay byte copies of their sources, alone are about 395 kB.
// 4.4.2 (SR-2): the served card is now minified from src/ (about 496 kB).
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {loadRuntime,makeHass,explicitConfig,metadata,calendarSeries,delay}=require('./helpers/smart-reports-harness.cjs');
const {assertOnlyUnusedCssRemoved,selectorMatches}=require('./helpers/css-diff.cjs');
const removed=require('./fixtures/v442-removed-css.json');
const SOURCE=fs.readFileSync(path.join(__dirname,'..','src','ha-smart-reports.js'),'utf8');
// 4.4.2 (SR-2): the served card is minified from src/ (scripts/build-card.cjs). The readable source
// keeps a budget so growth stays visible in review; the served file has its own, lower budget.
// Scenario-matrix fixes (negative hour, missing statistic, backend off): source budget 696 000 -> 702 000; the served card stays under 500 000.
// Served budget 500 000 -> 501 200 (card 500 145 B, about 1 kB headroom), agreed by the owner: the SR-4..SR-10 fixes
// (negative hour, missing statistic, backend off/missing, period-change race, header wrapping) and number precision
// add readable text and code; texts are not shortened further at the cost of clarity.
// 4.4.3: the access messages and plainer texts add about 2.7 kB of readable source; dead code leaves the served card,
// so it stays about the same size and its budget goes down.
// The calendar-specific hint of the small card adds 0.3 kB of readable source.
const SOURCE_BUDGET=705500, SERVED_BUDGET=500500, V8_GOAL=450000;
const SERVED=fs.readFileSync(path.join(__dirname,'..','ha-smart-reports.js'));

test('size: the served card is minified within its budget; the 450 000 B goal and why it is not reached',()=>{
 const bytes=Buffer.byteLength(SOURCE);
 assert.ok(bytes<=SOURCE_BUDGET,`source is ${bytes} bytes`);
 assert.ok(SERVED.length<=SERVED_BUDGET,`served card is ${SERVED.length} bytes`);
 assert.ok(SERVED.length<bytes*0.75,`minification saves at least a quarter (${SERVED.length} of ${bytes})`);
 // What is left after minification is mostly text the user reads (English and Polish strings,
 // CSS); the V8 goal needs a structural change (S17-SIZE), not more minification.
 const lines=SOURCE.split('\n');let vendored=0,inside=false;
 for(const line of lines){
  if(/^\s*\/\/ (BEGIN (mirror|HA TOOLS|SMART)|HA_CARD_LAYOUT_START)/.test(line))inside=true;
  if(inside)vendored+=Buffer.byteLength(line)+1;
  if(/^\s*\/\/ (END (mirror|HA TOOLS|SMART)|HA_CARD_LAYOUT_END)/.test(line))inside=false;
 }
 assert.ok(vendored>390000,`vendored ${vendored}`);
 assert.ok(SERVED.length>V8_GOAL,'update the V8 note when the goal is reached');
});

test('static: nothing in the card renders what the removed rules select',()=>{
 assert.doesNotMatch(SOURCE,/data-smart-state|smartState/,'no data-smart-state attribute is written');
 assert.doesNotMatch(SOURCE,/\[data-smart-simple=tile\]/,'no rule for a tile section is left');
 // The only writer of data-smart-simple is _renderSimpleReport; Tile and Button return before the section is inserted.
 assert.equal((SOURCE.match(/dataset\.smartSimple\s*=/g)||[]).length,1);
 const body=SOURCE.slice(SOURCE.indexOf('    _renderSimpleReport(container,state,calendar=false){'),SOURCE.indexOf('    _renderAnalysisEntry(container) {'));
 const insert=body.indexOf('container.replaceChildren(section)');assert.ok(insert>0);
 for(const branch of ["if(this._config.variant==='button'){","if(this._config.variant==='tile'){"]){
  const at=body.indexOf(branch);assert.ok(at>0&&at<insert,branch);
  assert.ok(body.indexOf('return;',at)<insert,`${branch} returns before the section is inserted`);
 }
 assert.doesNotMatch(body,/ha-icon/,'the Compact section has no icon element');
});

test('the CSS proof rejects a used, a changed or a moved rule',()=>{
 const before='<style>.card{color:red}\n.unused{color:blue}@container x (max-width:1px){.card{color:green}}</style><div class="card"></div>';
 assert.doesNotThrow(()=>assertOnlyUnusedCssRemoved(before,'<style>.card{color:red}\n@container x (max-width:1px){.card{color:green}}</style><div class="card"></div>','ok'));
 assert.throws(()=>assertOnlyUnusedCssRemoved(before,'<style>.unused{color:blue}@container x (max-width:1px){.card{color:green}}</style><div class="card"></div>','used'),/removed rule is used: \.card/);
 assert.throws(()=>assertOnlyUnusedCssRemoved(before,'<style>.card{color:pink}.unused{color:blue}@container x (max-width:1px){.card{color:green}}</style><div class="card"></div>','changed'),/unchanged rule/);
 assert.throws(()=>assertOnlyUnusedCssRemoved(before,'<style>.card{color:red}.unused{color:blue}.card{color:green}</style><div class="card"></div>','moved'),/unchanged rule/);
 assert.throws(()=>assertOnlyUnusedCssRemoved(before,'<style>.card{color:red}</style><div class="card x"></div>','markup'),/markup unchanged/);
});

const settle=async(n=24)=>{for(let i=0;i<n;i++)await delay(5);};
function hassFor(admin,language,tools){
 const hass=makeHass({timeZone:'UTC',metadataById:{'sensor.grid_import':metadata()},deferred:{'recorder/statistics_during_period':m=>({'sensor.grid_import':calendarSeries(m.start_time,m.end_time,[1,2])})}});
 hass.user={id:admin?'admin':'household',name:'U',is_admin:admin,is_active:true};hass.connection={connected:true};
 hass.language=language;hass.locale={language,number_format:'language',time_format:'24'};
 hass.states={'sensor.present':{entity_id:'sensor.present',state:'1',attributes:{}}};
 if(tools){hass.entities={};for(const [id,key,state,attributes] of [['sensor.ha_tools_energy_today','energy_today','4.5',{unit_of_measurement:'kWh'}],['sensor.ha_tools_energy_zone','energy_zone','expensive',{label:'Szczyt',classification:'expensive'}]]){hass.entities[id]={entity_id:id,platform:'ha_tools_email',translation_key:key};hass.states[id]={entity_id:id,state,attributes};}}
 return hass;
}
const roots=doc=>{const out=[doc];const walk=n=>{for(const e of n.querySelectorAll('*'))if(e.shadowRoot){out.push(e.shadowRoot);walk(e.shadowRoot);}};walk(doc);return out;};
const CONFIGS=[{},{compact:true},{variant:'full'},{variant:'compact'},{variant:'tile'},{variant:'button'},
 {variant:'compact',appearance:'pill',accent:'theme',show_icon:false,show_name:false,show_state:false},{variant:'tile',appearance:'flat',accent:'theme',show_icon:false,show_name:false},
 {variant:'tile',appearance:'pill',tap_target:'more-info',tap_entity:'sensor.gone'},{variant:'compact',appearance:'flat',tap_entity:'sensor.gone'}];

test('runtime: no removed selector matches any rendered element (roles, languages, sizes, options, full-report window)',async()=>{
 const selectors=[...new Set(removed.rules.map(r=>r.selector))];let states=0;const seen=new Set();
 const check=(w,label)=>{states++;for(const root of roots(w.document)){root.querySelectorAll('[data-smart-simple],.hat-l').forEach(e=>seen.add(e.dataset.smartSimple||e.dataset.variant));for(const s of selectors)assert.equal(selectorMatches(root,s),false,`${label}: ${s}`);}};
 for(const admin of [true,false])for(const language of ['en','pl'])for(const tools of [false,true])for(const config of CONFIGS){
  const label=`${admin?'admin':'household'} ${language} ${tools?'tools':'own'} ${JSON.stringify(config)}`;
  const dom=loadRuntime(),w=dom.window;try{
   const card=w.document.createElement('ha-smart-reports');card._refreshThrottleMs=1e9;card._now=()=>new Date('2026-08-30T12:00:00Z');
   card.setConfig({type:'custom:ha-smart-reports',...explicitConfig({currency:'PLN',energy_price:1}),...config});w.document.body.append(card);card.hass=hassFor(admin,language,tools);await settle();
   check(w,label);
   const open=card.shadowRoot.querySelector('[data-smart-open]')||card.shadowRoot.querySelector('[data-hat-open]');
   if(open&&config.variant&&config.variant!=='full'&&!config.tap_entity){open.click();await settle();check(w,`${label} window`);w.document.querySelector('ha-tools-full-card-dialog-v1')?.close();}
  }finally{w.close();}
 }
 assert.ok(states>=100,`${states} rendered states`);
 for(const name of ['compact','tile','button'])assert.ok(seen.has(name),name);
});
