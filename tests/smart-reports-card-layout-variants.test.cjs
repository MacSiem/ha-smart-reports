'use strict';
// 4.4.0 shared card layout: sizes, the button summary from HA Tools Email
// entities (Energy Optimizer 4.1.0 line), household read-only data, the editor
// form, the full-card dialog, escaping and guarded registration.
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs');
const {loadRuntime,makeHass,explicitConfig,metadata,calendarSeries,delay,SOURCE_PATH}=require('./helpers/smart-reports-harness.cjs');

const future=new Date(Date.now()+3*3600000).toISOString();
function toolEntities({classification='mixed',label='cała doba',kwh='4.5',cost='4.94',extra=true}={}){
 const rows=[
  ['sensor.ha_tools_energy_today','energy_today',kwh,{unit_of_measurement:'kWh'}],
  ['sensor.ha_tools_energy_today_cost','energy_today_cost',cost,{unit_of_measurement:'PLN'}],
  ['sensor.ha_tools_energy_zone','energy_zone',classification,{label,classification}],
  ['sensor.ha_tools_energy_next_cheap','energy_next_cheap',future,{}],
 ];
 if(extra)rows.push(['binary_sensor.ha_tools_reports_problem','reports_problem','off',{}]);
 const entities={},states={};
 for(const [id,key,state,attributes] of rows){entities[id]={entity_id:id,platform:'ha_tools_email',translation_key:key};states[id]={entity_id:id,state,attributes};}
 // An unrelated platform with the same translation key is never read.
 entities['sensor.other_energy_today']={entity_id:'sensor.other_energy_today',platform:'other',translation_key:'energy_today'};
 states['sensor.other_energy_today']={entity_id:'sensor.other_energy_today',state:'999',attributes:{unit_of_measurement:'kWh'}};
 return {entities,states};
}
function household({language='pl',opts={}}={}){
 const tools=toolEntities(opts),hass=makeHass({states:tools.states});
 hass.entities=tools.entities;hass.language=language;hass.locale={language,number_format:'language',time_format:'24'};
 hass.user={id:'household',name:'Household',is_admin:false,is_active:true};hass.connection={connected:true};
 return hass;
}
function mount(w,config,hass){const card=w.document.createElement('ha-smart-reports');card._refreshThrottleMs=1000000;card.setConfig({type:'custom:ha-smart-reports',...config});w.document.body.append(card);if(hass)card.hass=hass;return card;}
function ownHass(){
 const ids=['sensor.grid_import'];
 const hass=makeHass({timeZone:'UTC',metadataById:{'sensor.grid_import':metadata()},deferred:{'recorder/statistics_during_period':m=>({'sensor.grid_import':calendarSeries(m.start_time,m.end_time,Array(Math.ceil((Date.parse(m.end_time)-Date.parse(m.start_time))/3600000)).fill(1))})}});
 hass.connection={connected:true};return {hass,ids};
}
const settle=async(card)=>{for(let i=0;i<40;i++){await delay(5);if(card._energyViewState?.status&&card._energyViewState.status!=='loading'&&card._energyViewState.status!=='idle')break;}await delay(5);};

test('sizes come from the shared module; configs without variant keep the 4.3 grid and card size',()=>{
 const dom=loadRuntime(),w=dom.window;try{
  const size=config=>{const card=w.document.createElement('ha-smart-reports');card.setConfig(config);return JSON.parse(JSON.stringify([card.getGridOptions(),card.getCardSize()]));};
  const legacy=[{columns:12,min_rows:3,min_columns:6},5];
  assert.deepEqual(size({}),legacy);
  assert.deepEqual(size({variant:'full'}),legacy);
  assert.deepEqual(size({variant:'giant'}),legacy,'an unknown size keeps the 4.3 fallback');
  assert.deepEqual(size({variant:'button'}),[{columns:6,rows:1,min_columns:3,min_rows:1,max_rows:1},1]);
  assert.deepEqual(size({variant:'tile'}),[{columns:6,rows:1,min_columns:3,min_rows:1,max_rows:2},1]);
  assert.deepEqual(size({variant:'compact'}),[{columns:12,rows:'auto',min_rows:2,min_columns:6},4]);
  assert.deepEqual(size({compact:true}),size({variant:'compact'}),'legacy compact:true is the compact size');
  assert.deepEqual(size({variant:'button',compact:true}),size({variant:'button'}),'a chosen size wins over legacy compact');
  const before=w.document.createElement('ha-smart-reports');assert.deepEqual(JSON.parse(JSON.stringify([before.getGridOptions(),before.getCardSize()])),legacy);
 }finally{w.close();}
});

test('only keys introduced in 4.4.0 throw; values the 4.3 card tolerated still render',()=>{
 const dom=loadRuntime(),w=dom.window;try{
  const card=w.document.createElement('ha-smart-reports');
  assert.throws(()=>card.setConfig({variant:'button',appearance:'neon'}),/appearance/);
  assert.throws(()=>card.setConfig({variant:'button',hold_action:'explode'}),/hold_action/);
  assert.throws(()=>card.setConfig({tap_entity:'not an entity'}),/tap_entity/);
  for(const config of [{variant:'giant'},{tap_target:'elsewhere'},{show_help:'yes'},{show_support:1},{default_tab:'nope'},{title:42},{compact:'yes'},null])assert.doesNotThrow(()=>card.setConfig(config));
  assert.doesNotThrow(()=>card.setConfig({variant:'button',appearance:'pill',accent:'theme',name:'Prąd',icon:'mdi:flash',show_state:false,tap_target:'navigate',navigation_path:'/energy'}));
  card.setConfig({title:'kept'});assert.throws(()=>card.setConfig({title:'other',appearance:'neon'}));assert.equal(card._config.title,'kept','a refused config changes nothing');
 }finally{w.close();}
});

test('button summary: today kWh and cost, tariff zone, from HA Tools Email entities; household makes no WebSocket call',async()=>{
 const dom=loadRuntime(),w=dom.window;try{
  const hass=household();const card=mount(w,{variant:'button'},hass);await delay(20);
  const root=card.shadowRoot,surface=root.querySelector('.hat-l');
  assert.ok(surface,'shared button surface rendered');
  assert.equal(surface.dataset.variant,'button');
  assert.equal(surface.dataset.state,'ok');
  assert.equal(root.querySelector('.hat-l-name').textContent,'Smart Reports');
  assert.equal(root.querySelector('.hat-l-value').textContent,'4,5 kWh · 4,94 zł');
  assert.match(root.querySelector('.hat-l-secondary').textContent,/^Taryfa cała doba · tania od \d{2}:\d{2}$/);
  assert.equal(root.querySelector('ha-card'),null,'no report scaffold behind the button');
  assert.equal(root.querySelector('.hat-l-actions'),null,'no quick actions');
  assert.deepEqual(hass.calls,[],'no WebSocket call for the button');
  // Expensive is warn; cheap hides "cheap from"; English follows the user's language.
  const en=household({language:'en',opts:{classification:'expensive',label:'Peak'}});card.hass=en;
  assert.equal(root.querySelector('.hat-l').dataset.state,'warn');
  assert.equal(root.querySelector('.hat-l-value').textContent,'4.5 kWh · 4.94 PLN');
  assert.match(root.querySelector('.hat-l-secondary').textContent,/^Tariff Peak · cheap from/);
  const cheap=household({opts:{classification:'cheap',label:'Tania'}});card.hass=cheap;
  assert.equal(root.querySelector('.hat-l-secondary').textContent,'Taryfa Tania');
  const empty=household({opts:{kwh:'unavailable',cost:'unknown',label:''}});delete empty.entities['sensor.ha_tools_energy_zone'];delete empty.states['sensor.ha_tools_energy_zone'];card.hass=empty;
  assert.equal(root.querySelector('.hat-l-value').textContent,'Brak danych');
  assert.equal(root.querySelector('.hat-l').dataset.state,'idle');
  assert.deepEqual([...hass.calls,...en.calls,...cheap.calls,...empty.calls],[]);
 }finally{w.close();}
});

test('the button summary matches Energy Optimizer 4.1.0 for the same entities',async()=>{
 // The same helper text EO 4.1.0 builds: value "<kWh 1 dp> kWh · <reportMoney>", secondary "Taryfa <label>".
 const dom=loadRuntime(),w=dom.window;try{
  for(const [kwh,cost,expected] of [['12.4','48','12,4 kWh · 48,00 zł'],['0.04','0.1','0,0 kWh · 0,10 zł'],['1234.56','5','1234,6 kWh · 5,00 zł'],['12345.67','5','12 345,7 kWh · 5,00 zł']]){
   const card=mount(w,{variant:'button'},household({opts:{kwh,cost}}));await delay(5);
   assert.equal(card.shadowRoot.querySelector('.hat-l-value').textContent.replace(/ | /g,' '),expected);card.remove();
  }
 }finally{w.close();}
});

test('without the entities the button shows the card own analysis, then No data when it has none',async()=>{
 const dom=loadRuntime(),w=dom.window;try{
  const {hass}=ownHass();const card=mount(w,{variant:'button',...explicitConfig({currency:'PLN',energy_price:2})},hass);card._now=()=>new Date('2026-08-30T12:00:00Z');
  await settle(card);await delay(20);
  const root=card.shadowRoot;assert.ok(root.querySelector('ha-card.card'),'own analysis keeps the hidden report scaffold');
  assert.equal(card.getAttribute('data-smart-size'),'button');
  assert.match(root.querySelector('.hat-l-value').textContent,/^[\d.,]+ kWh · ≈ [\d.,]+ PLN$/);
  assert.equal(root.querySelector('.hat-l-secondary').textContent,'7 days');
  assert.equal(root.querySelector('.hat-l').dataset.state,'ok');
  const none=mount(w,{variant:'button',show_energy:false},makeHass());await delay(20);
  assert.equal(none.shadowRoot.querySelector('.hat-l-value').textContent,'No data');
 }finally{w.close();}
});

test('entity and own-analysis modes switch both ways without stale surfaces',async()=>{
 const dom=loadRuntime(),w=dom.window;try{
  const hass=household();const card=mount(w,{variant:'button'},hass);await delay(5);
  assert.equal(card.shadowRoot.querySelector('ha-card'),null);
  card.setConfig({variant:'tile'});await delay(20);
  // 4.4.1: the tile is the module surface over its own (hidden) report scaffold.
  assert.ok(card.shadowRoot.querySelector('ha-card.card'));assert.equal(card.shadowRoot.querySelector('[data-smart-simple="tile"]'),null);
  assert.equal(card.shadowRoot.querySelectorAll('[data-smart-button] .hat-l[data-variant="tile"]').length,1);assert.equal(card.getAttribute('data-smart-size'),'tile');
  card.setConfig({variant:'compact'});await delay(20);
  assert.equal(card.shadowRoot.querySelector('[data-smart-button]'),null);assert.equal(card.hasAttribute('data-smart-size'),false);
  assert.ok(card.shadowRoot.querySelector('[data-smart-simple="compact"]'));
  card.setConfig({variant:'button'});await delay(5);
  assert.equal(card.shadowRoot.querySelector('ha-card'),null);assert.equal(card.shadowRoot.querySelectorAll('[data-smart-button]').length,1);
  // Entities removed: back to the own analysis under the same button.
  const bare=makeHass();bare.user.is_admin=false;card.hass=bare;await delay(20);
  assert.ok(card.shadowRoot.querySelector('ha-card.card'));assert.equal(card.shadowRoot.querySelectorAll('[data-smart-button]').length,1);
  card.setConfig({});await delay(20);
  assert.equal(card.shadowRoot.querySelector('[data-smart-button]'),null);assert.equal(card.shadowRoot.querySelector('ha-card.card').hidden,false);
 }finally{w.close();}
});

test('tap opens the full report in the shared dialog with live hass; Esc and back close it and return focus',async()=>{
 const dom=loadRuntime(),w=dom.window;try{
  const hass=household();const card=mount(w,{variant:'button',title:'Raporty',appearance:'pill',default_tab:'system'},hass);await delay(5);
  const target=card.shadowRoot.querySelector('[data-hat-open]');assert.equal(target.getAttribute('role'),'button');assert.equal(target.getAttribute('tabindex'),'0');
  target.focus();target.click();
  const dialog=w.document.querySelector('ha-tools-full-card-dialog-v1');assert.ok(dialog,'dialog opened');
  const inner=dialog.card;assert.equal(inner.localName,'ha-smart-reports');assert.equal(inner._config.variant,'full');assert.equal(inner._config.title,'Raporty');assert.equal(inner._config.default_tab,'system');
  assert.equal(inner._rawConfigV44.appearance,undefined,'small-card keys are not passed to the full card');
  assert.equal(dialog.shadowRoot.querySelector('h2').textContent,'Raporty');assert.equal(dialog.shadowRoot.querySelector('[data-close]').getAttribute('aria-label'),'Zamknij');
  const next=household();card.hass=next;assert.equal(inner.hass,next,'hass is forwarded to the open dialog');
  dialog.shadowRoot.querySelector('dialog').dispatchEvent(new w.Event('cancel'));
  assert.equal(w.document.querySelector('ha-tools-full-card-dialog-v1'),null);
  assert.equal(card.shadowRoot.activeElement,card.shadowRoot.querySelector('[data-hat-open]'));
  // Keyboard opens too; an inert preview never opens a dialog.
  card.shadowRoot.querySelector('[data-hat-open]').dispatchEvent(new w.KeyboardEvent('keydown',{key:'Enter'}));
  assert.ok(w.document.querySelector('ha-tools-full-card-dialog-v1'));w.document.querySelector('ha-tools-full-card-dialog-v1').close();
  const preview=mount(w,{variant:'button'},household());preview.preview=true;preview.shadowRoot.querySelector('[data-hat-open]').click();
  assert.equal(w.document.querySelector('ha-tools-full-card-dialog-v1'),null);
 }finally{w.close();}
});

test('more-info and navigate tap actions use Home Assistant events on button and tile',async()=>{
 const dom=loadRuntime(),w=dom.window;try{
  const hass=household();const card=mount(w,{variant:'button',tap_target:'more-info',tap_entity:'sensor.ha_tools_energy_today',hold_action:'navigate',navigation_path:'/energy'},hass);await delay(5);
  let info=null;card.addEventListener('hass-more-info',e=>info=e.detail.entityId);
  card.shadowRoot.querySelector('[data-hat-open]').click();assert.equal(info,'sensor.ha_tools_energy_today');
  let moved=false;w.addEventListener('location-changed',()=>moved=true);
  const open=card.shadowRoot.querySelector('[data-hat-open]');open.dispatchEvent(new w.MouseEvent('pointerdown',{button:0}));await delay(600);open.dispatchEvent(new w.MouseEvent('pointerup'));
  assert.equal(moved,true);assert.equal(w.location.pathname,'/energy');
  const tile=mount(w,{variant:'tile',tap_target:'more-info',tap_entity:'sensor.ha_tools_energy_zone'},hass);await delay(20);
  let tileInfo=null;tile.addEventListener('hass-more-info',e=>tileInfo=e.detail.entityId);
  tile.shadowRoot.querySelector('[data-smart-open]').click();assert.equal(tileInfo,'sensor.ha_tools_energy_zone');
  assert.equal(tile.shadowRoot.querySelector('[data-smart-back]'),null,'more-info does not expand the tile');
 }finally{w.close();}
});

test('names, labels and values are escaped on the button',async()=>{
 const dom=loadRuntime(),w=dom.window;try{
  const hass=household({opts:{label:'<img src=x onerror=alert(1)>'}});
  const card=mount(w,{variant:'button',title:'"><script>alert(1)</script>'},hass);await delay(5);
  const root=card.shadowRoot;
  assert.equal(root.querySelector('script'),null);assert.equal(root.querySelector('img'),null);
  assert.equal(root.querySelector('.hat-l-name').textContent,'"><script>alert(1)</script>');
  assert.match(root.querySelector('.hat-l-secondary').textContent,/<img src=x onerror=alert\(1\)>/);
  card.setConfig({variant:'button',name:'<b>x</b>'});card.hass=hass;assert.equal(root.querySelector('b'),null);assert.equal(root.querySelector('.hat-l-name').textContent,'<b>x</b>');
 }finally{w.close();}
});

test('tile and compact take the 4.4.0 appearance options; the tile through the shared module like the button',async()=>{
 const dom=loadRuntime(),w=dom.window;try{
  const {hass}=ownHass();
  const plain=mount(w,{variant:'tile',...explicitConfig()},hass);await delay(20);
  const plainRoot=plain.shadowRoot,plainSurface=plainRoot.querySelector('.hat-l[data-variant="tile"]');
  assert.equal(plainSurface.dataset.appearance,'card');assert.equal(plainSurface.hasAttribute('style'),false);
  assert.equal(plainRoot.querySelector('.hat-l-icon ha-icon').getAttribute('icon'),'mdi:chart-box-outline');
  const styled=mount(w,{variant:'tile',appearance:'pill',accent:'theme',icon:'mdi:flash',name:'Prąd',show_state:false,...explicitConfig()},hass);await delay(20);
  const root=styled.shadowRoot,surface=root.querySelector('.hat-l[data-variant="tile"]');
  assert.equal(surface.dataset.appearance,'pill');assert.match(surface.getAttribute('style'),/--hat-l-radius:var\(--ha-tools-card-radius,999px\)/);
  assert.match(surface.getAttribute('style'),/--hat-l-accent:var\(--ha-tools-accent,var\(--primary-color,#03a9f4\)\)/);
  assert.equal(root.querySelector('.hat-l-line'),null,'show_state: false');
  assert.equal(root.querySelector('.hat-l-icon ha-icon').getAttribute('icon'),'mdi:flash');assert.equal(root.querySelector('.hat-l-name').textContent,'Prąd');
  root.querySelector('[data-smart-open]').click();const full=w.document.querySelector('ha-tools-full-card-dialog-v1').card;
  assert.equal(full.shadowRoot.querySelector('.card').hasAttribute('data-smart-appearance'),false,'the full report in the dialog has no small-card appearance');
  assert.equal(root.querySelector('.hat-l').dataset.appearance,'pill','the tile keeps its own look');w.document.querySelector('ha-tools-full-card-dialog-v1').close();
  const compact=mount(w,{variant:'compact',appearance:'flat',show_name:false,...explicitConfig()},hass);await delay(20);
  assert.equal(compact.shadowRoot.querySelector('.card').dataset.smartAppearance,'flat');assert.equal(compact.shadowRoot.querySelector('[data-smart-simple]').dataset.smartHide,'name');
 }finally{w.close();}
});

test('editor: ha-form adds the missing fields, keeps YAML minimal, and clearing the size restores the earlier layout',()=>{
 const dom=loadRuntime(),w=dom.window;try{
  const e=w.document.createElement('ha-smart-reports-editor');e.setConfig({type:'custom:ha-smart-reports',compact:true,title:'Moje',foreign:{keep:true}});w.document.body.append(e);e.hass=makeHass();
  const select=e.shadowRoot.getElementById('cf_variant');assert.equal(select.value,'','no variant shows the unchanged earlier layout');
  assert.deepEqual([...select.options].map(o=>o.value),['','full','compact','tile','button']);
  let emitted;e.addEventListener('config-changed',ev=>emitted=ev.detail.config);
  select.value='button';select.dispatchEvent(new w.Event('change'));
  assert.equal(emitted.variant,'button');assert.equal(emitted.compact,true,'choosing a size keeps legacy compact');
  const form=e.shadowRoot.querySelector('ha-form[data-smart-layout-form]');assert.ok(form);
  const names=form.schema.flatMap(item=>item.schema?item.schema.map(f=>f.name):[item.name]);
  for(const name of ['show_energy','show_automations','show_system','compare_previous_period','show_support','appearance','accent','icon','name','show_icon','show_name','show_state','hold_action','double_tap_action'])assert.ok(names.includes(name),name);
  assert.equal(names.includes('variant'),false);assert.equal(names.includes('title'),false,'native fields are not duplicated');
  assert.equal(form.computeLabel({name:'appearance'}),'Style');
  // A value change from ha-form: defaults are dropped, the change and foreign keys kept.
  form.dispatchEvent(new w.CustomEvent('value-changed',{detail:{value:{...form.data,appearance:'pill',show_system:false}}}));
  assert.deepEqual(JSON.parse(JSON.stringify(emitted)),{type:'custom:ha-smart-reports',compact:true,title:'Moje',foreign:{keep:true},variant:'button',appearance:'pill',show_system:false});
  // An invalid value is refused with a message and nothing is emitted.
  emitted=null;form.dispatchEvent(new w.CustomEvent('value-changed',{detail:{value:{...form.data,tap_target:'navigate',navigation_path:'no slash'}}}));
  assert.equal(emitted,null);assert.match(e.shadowRoot.querySelector('[data-smart-layout-error]').textContent,/navigation_path/);
  // Clearing the size: variant removed, compact:true brings the earlier layout back.
  const again=e.shadowRoot.getElementById('cf_variant');again.value='';again.dispatchEvent(new w.Event('change'));
  assert.equal(Object.hasOwn(emitted,'variant'),false);assert.equal(emitted.compact,true);
  const card=w.document.createElement('ha-smart-reports');card.setConfig(emitted);assert.equal(card._config.variant,'compact');
  // Full size hides appearance; the native select re-syncs the form data.
  const size=e.shadowRoot.getElementById('cf_variant');size.value='full';size.dispatchEvent(new w.Event('change'));
  assert.equal(form.schema.some(item=>item.name==='appearance_group'),false);assert.equal(form.data.variant,'full');
  // Interactions offer the entity only for more-info.
  const tap=e.shadowRoot.getElementById('cf_tap_target');tap.value='more-info';tap.dispatchEvent(new w.Event('change'));
  assert.ok(form.schema.some(item=>item.schema?.some(f=>f.name==='tap_entity')));
  const pl=makeHass();pl.language='pl';e.hass=pl;assert.equal(e.shadowRoot.querySelector('ha-form[data-smart-layout-form]').computeLabel({name:'show_energy'}),'Pokaż energię');
 }finally{w.close();}
});

test('loading the resource twice does not throw and lists the card once',()=>{
 const dom=loadRuntime(),w=dom.window;try{
  assert.doesNotThrow(()=>w.eval(fs.readFileSync(SOURCE_PATH,'utf8')));
  assert.equal(w.customCards.filter(card=>card.type==='ha-smart-reports').length,1);
  assert.ok(w.customElements.get('ha-smart-reports-editor'));
  assert.equal(typeof w.createCardLayoutV1,'undefined','the layout module stays inside the closure');
  assert.equal(JSON.stringify(w.customElements.get('ha-smart-reports').getStubConfig()).includes('@'),false);
 }finally{w.close();}
});

test('tile without its own total shows today from HA Tools Email and follows the sensors; its own total wins',async()=>{
 const dom=loadRuntime(),w=dom.window;try{
  const hass=household({language:'en'});const card=mount(w,{variant:'tile'},hass);await delay(30);
  const root=card.shadowRoot,value=()=>root.querySelector('.hat-l-value');
  assert.equal(root.querySelector('.hat-l-name').textContent,'Smart Reports','the tile is named like the button; today moves to the tooltip');
  assert.equal(root.querySelector('.hat-l').dataset.state,'ok');
  assert.equal(value().textContent,'4.5 kWh · 4.94 PLN');
  assert.match(root.querySelector('[data-smart-open]').title,/^Today: 4\.5 kWh · 4\.94 PLN · Tariff cała doba.* · HA Tools Email$/);
  const next=household({language:'en',opts:{kwh:'6.25'}});card.hass=next;
  assert.equal(value().textContent,'6.3 kWh · 4.94 PLN');
  const {hass:own}=ownHass();Object.assign(own,{entities:hass.entities,states:{...own.states,...hass.states}});
  const measured=mount(w,{variant:'tile',...explicitConfig({currency:'PLN',energy_price:2})},own);await settle(measured);await delay(20);
  assert.equal(measured.shadowRoot.querySelector('.hat-l-name').textContent,'Smart Reports');
  assert.match(measured.shadowRoot.querySelector('[data-smart-open]').title,/^7 days: /);
  assert.doesNotMatch(measured.shadowRoot.querySelector('.hat-l-value').textContent,/4.5 kWh/);
 }finally{w.close();}
});

const cssOf=root=>[...root.querySelectorAll('style')].map(style=>style.textContent).join('\n');
test('narrow tile and narrow button keep only the kWh value; the cost is a separate part, never cut with an ellipsis',async()=>{
 const dom=loadRuntime(),w=dom.window;try{
  const tileCard=mount(w,{variant:'tile'},household());await delay(30);
  const value=tileCard.shadowRoot.querySelector('.hat-l-value');
  assert.equal(value.textContent,'4,5 kWh · 4,94 zł','the whole line stays the text and the tooltip source');
  assert.equal(value.firstChild.nodeType,3);assert.equal(value.firstChild.textContent,'4,5 kWh');
  assert.equal(value.querySelector('[data-smart-rest]').textContent,' · 4,94 zł');
  assert.match(cssOf(tileCard.shadowRoot),/@container \(max-width:140px\)\{[^}]*\.hat-l\[data-variant=tile\] \[data-smart-rest\]\{display:none\}\}/);
  const button=mount(w,{variant:'button'},household());await delay(30);
  const line=button.shadowRoot.querySelector('.hat-l-value');
  assert.equal(line.textContent,'4,5 kWh · 4,94 zł');assert.equal(line.querySelector('[data-smart-rest]').textContent,' · 4,94 zł');
  assert.match(button.shadowRoot.querySelector('[data-hat-open]').getAttribute('aria-label'),/^Smart Reports, 4,5 kWh · 4,94 zł, /,'the spoken label keeps the cost');
  assert.match(cssOf(button.shadowRoot),/@container \(max-width:140px\)\{\.hat-l\[data-variant=button\] \[data-smart-rest\],\.hat-l\[data-variant=tile\] \[data-smart-rest\]\{display:none\}\}/);
  // Without a kWh part there is nothing to split.
  const empty=mount(w,{variant:'button'},household({opts:{kwh:'unknown',cost:'unknown',label:''}}));await delay(30);
  assert.equal(empty.shadowRoot.querySelector('[data-smart-rest]'),null);
  // Own analysis keeps the same rule on the button.
  const {hass}=ownHass();const own=mount(w,{variant:'button',...explicitConfig({currency:'PLN',energy_price:2})},hass);await settle(own);await delay(20);
  const ownLine=own.shadowRoot.querySelector('.hat-l-value');assert.match(ownLine.textContent,/^[\d.,]+ kWh · ≈ /);assert.match(ownLine.querySelector('[data-smart-rest]').textContent,/^ · ≈ /);
 }finally{w.close();}
});

test('tile and button agree: same name source, same state and state colour, no "Today ·" name prefix',async()=>{
 const dom=loadRuntime(),w=dom.window;try{
  for(const [opts,state] of [[{},'ok'],[{classification:'expensive',label:'Szczyt'},'warn']]){
   const hass=household({opts});
   const button=mount(w,{variant:'button',name:'Raporty'},hass),tile=mount(w,{variant:'tile',name:'Raporty'},hass);await delay(30);
   const surface=button.shadowRoot.querySelector('.hat-l'),tileSurface=tile.shadowRoot.querySelector('.hat-l');
   assert.equal(tile.shadowRoot.querySelector('.hat-l-name').textContent,button.shadowRoot.querySelector('.hat-l-name').textContent);
   assert.equal(tile.shadowRoot.querySelector('.hat-l-name').textContent,'Raporty');
   assert.equal(surface.dataset.state,state);assert.equal(tileSurface.dataset.state,state);
  }
  const plain=mount(w,{variant:'tile'},household());await delay(30);
  assert.equal(plain.shadowRoot.querySelector('.hat-l-name').textContent,'Smart Reports');
  const css=cssOf(plain.shadowRoot);
  // The module colours the glyph with the state for warn and error, on the tile as on the button.
  assert.match(css,/\.hat-l\[data-state=warn\],\.hat-l\[data-state=error\]\{--hat-l-glyph:var\(--hat-l-accent\)\}/);
  assert.match(css,/\.hat-l\[data-variant=button\] \.hat-l-icon,\.hat-l\[data-variant=tile\] \.hat-l-icon\{[^}]*color:var\(--hat-l-glyph\)/);
  // No data from any source: idle, the neutral colour.
  const none=mount(w,{variant:'tile'},household({opts:{kwh:'unknown',cost:'unknown',label:'',classification:'unknown'}}));await delay(30);
  assert.equal(none.shadowRoot.querySelector('.hat-l').dataset.state,'idle');
 }finally{w.close();}
});

test('compact without its own total shows today from HA Tools Email in the same markup; its own total wins',async()=>{
 const dom=loadRuntime(),w=dom.window;try{
  const hass=household();const card=mount(w,{variant:'compact'},hass);await delay(30);
  const section=()=>card.shadowRoot.querySelector('[data-smart-simple="compact"]');
  assert.equal(section().querySelector('.smart-simple-status').textContent,'Dzisiaj');
  assert.equal(section().querySelector('[data-smart-import]').textContent,'4,5 kWh','the same value as the button');
  assert.equal(section().querySelector('[data-smart-cost]').textContent,'Koszt dzisiaj: 4,94 zł');
  assert.match(section().querySelector('[data-smart-import]').title,/^Dzisiaj: 4,5 kWh · 4,94 zł · Taryfa cała doba.* · HA Tools Email$/);
  assert.deepEqual([...section().children].map(node=>node.tagName.toLowerCase()+(node.dataset.smartImport!==undefined?'[import]':'')),['h2','p','strong[import]','span','p','p','button'],'markup and order are unchanged (4.4.2: no empty list of changes)');
  card.hass=household({opts:{kwh:'7.04',cost:'8.1'}});
  assert.equal(section().querySelector('[data-smart-import]').textContent,'7,0 kWh');assert.equal(section().querySelector('[data-smart-cost]').textContent,'Koszt dzisiaj: 8,10 zł');
  // The card's own total wins over the sensors.
  const {hass:own}=ownHass();const tools=household();Object.assign(own,{entities:tools.entities,states:{...own.states,...tools.states}});
  const measured=mount(w,{variant:'compact',...explicitConfig({currency:'PLN',energy_price:2})},own);await settle(measured);await delay(20);
  const m=measured.shadowRoot.querySelector('[data-smart-simple]');
  assert.notEqual(m.querySelector('[data-smart-import]').textContent,'4,5 kWh');assert.match(m.querySelector('[data-smart-import]').textContent,/kWh$/);
  assert.equal(m.querySelector('.smart-simple-status').textContent,'7 days');assert.doesNotMatch(m.querySelector('[data-smart-cost]').textContent,/today/i);
  // No source with data: the dash stays and the period label is unchanged.
  const empty=mount(w,{variant:'compact'},household({opts:{kwh:'unknown',cost:'unknown',label:'',classification:'unknown'}}));await delay(30);
  assert.equal(empty.shadowRoot.querySelector('[data-smart-import]').textContent,'—');
  assert.notEqual(empty.shadowRoot.querySelector('.smart-simple-status').textContent,'Dzisiaj');
 }finally{w.close();}
});
