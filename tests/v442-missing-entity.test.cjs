'use strict';
// 4.4.2 (V4): an entity named in the card's YAML (tap_entity, or the entity of a more-info
// tap, hold or double tap) that no longer exists is named on the card in English and
// Polish with how to fix it: administrators edit the card, household members ask an
// administrator. Full report, Compact, Tile and Button. Cards without such references
// (and report statistics, which the report itself explains) are unchanged.
const test=require('node:test'),assert=require('node:assert/strict');
const {loadRuntime,makeHass,explicitConfig,metadata,calendarSeries,delay}=require('./helpers/smart-reports-harness.cjs');
const settle=async()=>{for(let i=0;i<20;i++)await delay(5);};
const LIVE={'sensor.present':{entity_id:'sensor.present',state:'1',attributes:{}}};
function hassFor({admin=true,language='en',states=LIVE,extra={}}={}){
 const hass=makeHass({timeZone:'UTC',states:{...states},metadataById:{'sensor.grid_import':metadata()},deferred:{
  'recorder/statistics_during_period':m=>({'sensor.grid_import':calendarSeries(m.start_time,m.end_time,[1])})}});
 hass.user={id:admin?'admin':'household',name:'U',is_admin:admin,is_active:true};hass.connection={connected:true};
 hass.language=language;Object.assign(hass,extra);return hass;
}
async function mount(config,opts){
 const dom=loadRuntime(),w=dom.window,hass=hassFor(opts);
 const card=w.document.createElement('ha-smart-reports');card._refreshThrottleMs=1e9;card._now=()=>new Date('2026-08-30T12:00:00Z');
 card.setConfig({type:'custom:ha-smart-reports',...explicitConfig({currency:'PLN',energy_price:1}),...config});w.document.body.append(card);card.hass=hass;await settle();
 return {w,card,hass,root:card.shadowRoot};
}
const EN_ADMIN='Entity not found: sensor.old_meter (entity for details). It may have been renamed or removed. Edit this card and choose an existing entity in the visual editor, or correct the entity id in YAML.';
const PL_HOUSE='Nie znaleziono encji: sensor.old_meter (encja do szczegółów). Mogła zostać przemianowana lub usunięta. Poproś administratora o aktualizację tej karty.';

test('full report: the missing entity is named above the report with the administrator fix (EN), and goes when it is back',async()=>{
 const f=await mount({tap_target:'more-info',tap_entity:'sensor.old_meter'});try{
  const card=f.root.querySelector('.card'),note=card.firstElementChild;
  assert.ok(note.matches('[data-smart-missing-entity][role=status]'),'first in the card');
  assert.equal(note.textContent,EN_ADMIN);
  assert.ok(f.root.querySelector('.header'),'the report still renders');
  f.card.hass={...f.hass,states:{...LIVE,'sensor.old_meter':{entity_id:'sensor.old_meter',state:'1',attributes:{}}}};await settle();
  assert.equal(f.root.querySelector('[data-smart-missing-entity]'),null);
 }finally{f.w.close();}
});

test('full report: household members are told to ask an administrator (PL); several entities are listed once',async()=>{
 const f=await mount({tap_entity:'sensor.old_meter'},{admin:false,language:'pl'});try{
  assert.equal(f.root.querySelector('[data-smart-missing-entity]').textContent,PL_HOUSE);
 }finally{f.w.close();}
 const g=await mount({tap_entity:'sensor.a',hold_action:{action:'more-info',entity:'light.b'},double_tap_action:{action:'more-info',entity:'sensor.a'}});try{
  assert.match(g.root.querySelector('[data-smart-missing-entity]').textContent,/^Entities not found: sensor\.a \(entity for details\), light\.b \(hold action\)\. They may have been renamed or removed\. /);
 }finally{g.w.close();}
});

test('compact: the notice is a line inside the card, under the name',async()=>{
 const f=await mount({variant:'compact',tap_target:'more-info',tap_entity:'sensor.old_meter'},{admin:false,language:'pl'});try{
  const section=f.root.querySelector('[data-smart-simple=compact]'),note=section.querySelector('[data-smart-missing-entity]');
  assert.ok(note);assert.equal(note.previousElementSibling.localName,'h2');assert.equal(note.textContent,PL_HOUSE);
  assert.equal(f.root.querySelectorAll('[data-smart-missing-entity]').length,1,'no second notice above the compact card');
  assert.match(note.style.cssText,/border-inline-start/);
 }finally{f.w.close();}
});

test('tile and button: the line warns, the value stays, the full text is the tooltip and the spoken description',async()=>{
 for(const variant of ['tile','button']){
  const f=await mount({variant,tap_target:'more-info',tap_entity:'sensor.old_meter'});try{
   const surface=f.root.querySelector('.hat-l');assert.equal(surface.dataset.state,'warn',variant);
   assert.equal(f.root.querySelector('.hat-l-secondary').textContent,'Missing entity');
   assert.ok(f.root.querySelector('.hat-l-value').textContent.length>0,'the value stays');
   const main=f.root.querySelector('[data-hat-open]');
   assert.equal(main.getAttribute('title'),EN_ADMIN);assert.equal(main.getAttribute('aria-description'),EN_ADMIN);
   // The entity is back: the surface redraws without the warning.
   f.card.hass={...f.hass,states:{...f.hass.states,'sensor.old_meter':{entity_id:'sensor.old_meter',state:'1',attributes:{}}}};await settle();
   assert.notEqual(f.root.querySelector('.hat-l').dataset.state,'warn',variant);
   assert.equal(f.root.querySelector('.hat-l-secondary')?.textContent===('Missing entity'),false);
  }finally{f.w.close();}
 }
});

test('button fed by HA Tools Email sensors (no report scaffold) also names the missing entity',async()=>{
 const tools={'sensor.ha_tools_energy_today':{entity_id:'sensor.ha_tools_energy_today',state:'4.5',attributes:{unit_of_measurement:'kWh'}}};
 const f=await mount({variant:'button',hold_action:{action:'more-info',entity:'sensor.gone'}},{states:{...LIVE,...tools},extra:{entities:{'sensor.ha_tools_energy_today':{entity_id:'sensor.ha_tools_energy_today',platform:'ha_tools_email',translation_key:'energy_today'}}}});try{
  assert.equal(f.root.querySelector('.card'),null,'entity mode');
  assert.equal(f.root.querySelector('.hat-l').dataset.state,'warn');
  assert.match(f.root.querySelector('[data-hat-open]').getAttribute('title'),/^Entity not found: sensor\.gone \(hold action\)\./);
  assert.match(f.root.querySelector('.hat-l-value').textContent,/4,5 kWh|4\.5 kWh/);
 }finally{f.w.close();}
});

test('existing entities, statistics-only cards and a hass without states show no notice',async()=>{
 for(const config of [{tap_entity:'sensor.present'},{variant:'compact'},{variant:'tile'},{},{energy_total_statistics:['sensor.not_a_state']}]){
  const f=await mount(config);try{
   assert.equal(f.root.querySelector('[data-smart-missing-entity]'),null,JSON.stringify(config));
   const surface=f.root.querySelector('.hat-l');if(surface)assert.notEqual(surface.dataset.state,'warn');
  }finally{f.w.close();}
 }
 const f=await mount({tap_entity:'sensor.x'},{states:{}});try{assert.equal(f.root.querySelector('[data-smart-missing-entity]'),null,'before HA sent states');}finally{f.w.close();}
});

// SR-3 (20.12): the notice names each field with the visual editor's label in the user's language,
// never the YAML key, on every surface (full report, Compact, Tile and Button tooltip).
test('the notice never shows a raw configuration key (tap_entity, hold_action.entity) in English or Polish',async()=>{
 const raw=/tap_entity|tap_target|hold_action|double_tap_action/;
 for(const language of ['en','pl'])for(const variant of [undefined,'compact','tile','button']){
  const f=await mount({...(variant?{variant}:{}),tap_target:'more-info',tap_entity:'sensor.old_meter',hold_action:{action:'more-info',entity:'light.gone'}},{language,admin:language==='en'});try{
   const note=f.root.querySelector('[data-smart-missing-entity]'),main=f.root.querySelector('[data-hat-open]');
   const text=note?note.textContent:main.getAttribute('title');
   assert.ok(text&&text.includes('sensor.old_meter')&&text.includes('light.gone'),`${language} ${variant}: ${text}`);
   assert.doesNotMatch(text,raw,`${language} ${variant}`);
   assert.match(text,language==='pl'?/\(encja do szczegółów\), light\.gone \(akcja przytrzymania\)/:/\(entity for details\), light\.gone \(hold action\)/);
  }finally{f.w.close();}
 }
});
