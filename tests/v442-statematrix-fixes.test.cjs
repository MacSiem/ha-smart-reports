'use strict';
// 4.4.2 statematrix pass (kit screenshots of the HACS-installed card, PL and EN):
// - Automations: "3 min temu" / "3 min ago" and "przed chwilą" / "just now" instead of "3m",
//   "2 dn." or "now"; the state reads "enabled" / "disabled" in English instead of raw "on" / "off".
// - A difference of floating-point noise between equal readings reads 0, not ">−0,000001 kWh".
// - A missing cost is left out of the Tile ("86,64 kWh", not "86,64 kWh · —"), Compact says
//   "Cost unavailable" instead of "Actual cost: —", and a cost source without a value is not "— PLN".
// - Polish plurals: "24 / 24 godziny źródeł", "2/2 źródła z pełną historią".
// - The support line lines up with the report content instead of touching the card edge.
const test=require('node:test'),assert=require('node:assert/strict');
const {loadRuntime,makeHass,mountCard,explicitConfig,metadata,calendarSeries,delay,FIXED_NOW}=require('./helpers/smart-reports-harness.cjs');
const settle=async()=>{for(let i=0;i<20;i++)await delay(5);};

function hassWith({language='en',admin=true,states={}}={}){
 const hass=makeHass({timeZone:'UTC',states,metadataById:{'sensor.grid_import':metadata()},deferred:{
  'recorder/statistics_during_period':m=>({'sensor.grid_import':calendarSeries(m.start_time,m.end_time,[1])})}});
 hass.user={id:admin?'admin':'household',name:'U',is_admin:admin,is_active:true};hass.connection={connected:true};hass.language=language;
 return hass;
}
async function mountVariant(config,opts){
 const dom=loadRuntime(),w=dom.window,hass=hassWith(opts);
 const card=w.document.createElement('ha-smart-reports');card._refreshThrottleMs=1e9;card._now=()=>new Date('2026-08-30T12:00:00Z');
 card.setConfig({type:'custom:ha-smart-reports',...explicitConfig(),...config});w.document.body.append(card);card.hass=hass;await settle();
 return {w,card,root:card.shadowRoot};
}
const ago=ms=>new Date(FIXED_NOW.getTime()-ms).toISOString();

for(const [language,expected] of [['en',['just now · enabled','3 min ago · enabled','5 h ago · disabled','1 day ago · enabled','12 days ago · enabled']],
 ['pl',['przed chwilą · włączona','3 min temu · włączona','5 godz. temu · wyłączona','1 dzień temu · włączona','12 dni temu · włączona']]]){
 test(`automations: last run in words and a readable state (${language})`,async()=>{
  const at={a:ago(20e3),b:ago(3*60e3),c:ago(5*3600e3),d:ago(86400e3+60e3),e:ago(12*86400e3)};
  const states=Object.fromEntries(Object.entries(at).map(([k,v])=>[`automation.${k}`,{state:k==='c'?'off':'on',attributes:{friendly_name:k,last_triggered:v}}]));
  const hass=makeHass({states});hass.language=language;
  const {card,dom}=await mountCard({hass,config:{show_energy:false}});
  try{
   const rows=[...card.shadowRoot.querySelectorAll('.row')].map(r=>r.lastElementChild.textContent);
   assert.deepEqual(rows,expected);
   for(const row of rows)assert.doesNotMatch(row,/\d[mhd]\b|dn\.| on$| off$/);
  }finally{card.remove();dom.window.close();}
 });
}

test('changes: floating-point noise between equal readings reads 0, a real small change keeps its digits',async()=>{
 const {card,w}=await mountVariant({variant:'compact'});
 try{
  assert.equal(card._formatReportChange(-1e-12),'0');
  assert.equal(card._formatReportChange(3e-10),'0');
  assert.equal(card._formatReportChange(0.000004),'+0.000004');
  assert.equal(card._formatReportChange(-0.0000001),'>−0.000001');
 }finally{w.close();}
});

for(const language of ['en','pl']){
 test(`tile and compact leave a missing cost out instead of a dash (${language})`,async()=>{
  const tile=await mountVariant({variant:'tile'},{language});
  try{
   const value=tile.root.querySelector('.hat-l-value').textContent;
   assert.match(value,/kWh$/);assert.doesNotMatch(value,/—/);
   assert.doesNotMatch(tile.root.querySelector('[data-hat-open]').getAttribute('title')||'',/—/);
  }finally{tile.w.close();}
  const compact=await mountVariant({variant:'compact'},{language});
  try{
   assert.equal(compact.root.querySelector('[data-smart-cost]').textContent,language==='pl'?'Koszt niedostępny':'Cost unavailable');
  }finally{compact.w.close();}
 });
}

test('a cost source without a value is not shown as "— PLN"',async()=>{
 const {card,w}=await mountVariant({},{language:'pl'});
 try{
  const box=w.document.createElement('div');
  card._renderCostCoverage(box,{period:{time_zone:'UTC'},cost:{method:'unavailable'},cost_sources:[{statistic_id:'sensor.grid_cost',label:'Grid cost',value:null,recorded_value:null,unit:'PLN',status:'no_data',coverage:{observed_hours:0,expected_hours:146}}]});
  const row=box.querySelector('.cost-source').textContent;
  assert.equal(row,'Grid cost · 0 / 146 h · brak danych');
 }finally{w.close();}
});

test('Polish plurals of source hours and complete sources',async()=>{
 const {card,w}=await mountVariant({},{language:'pl'});
 try{
  assert.deepEqual([1,2,4,5,12,14,22,24,25,146,1.5].map(n=>card._sourceHoursText(n)),
   ['godzina źródeł','godziny źródeł','godziny źródeł','godzin źródeł','godzin źródeł','godzin źródeł','godziny źródeł','godziny źródeł','godzin źródeł','godzin źródeł','godziny źródeł']);
  assert.deepEqual([1,2,5,22].map(n=>card._sourcesCompleteText(n)),['źródło z pełną historią','źródła z pełną historią','źródeł z pełną historią','źródła z pełną historią']);
 }finally{w.close();}
 const en=await mountVariant({},{language:'en'});
 try{assert.deepEqual([1,24].map(n=>en.card._sourceHoursText(n)),['source hour','source hours']);}finally{en.w.close();}
});

test('the support line is inset like the report content',async()=>{
 const {root,w}=await mountVariant({});
 try{assert.match(root.querySelector('footer.donate-section').getAttribute('style'),/padding:4px 16px 4px 20px/);}finally{w.close();}
});

for(const [language,names,percent] of [['pl',['Czujnik','Automatyzacja','Czujnik binarny','Htk custom'],'66,7%'],['en',['Sensor','Automation','Binary sensor','Htk custom'],'66.7%']]){
 test(`system: domains by name, not raw ids, and percentages in the language's format (${language})`,async()=>{
  const states={'sensor.a':{state:'1',attributes:{}},'sensor.b':{state:'unavailable',attributes:{}},'sensor.c':{state:'2',attributes:{}},
   'automation.x':{state:'on',attributes:{}},'automation.y':{state:'on',attributes:{}},'binary_sensor.z':{state:'off',attributes:{}}};
  states['htk_custom.q']={state:'1',attributes:{}};
  const hass=makeHass({states});hass.language=language;
  const {card,dom}=await mountCard({hass,config:{show_energy:false,default_tab:'system'}});
  try{
   card._selectTab('system');
   const text=card.shadowRoot.getElementById('content').textContent;
   for(const name of names)assert.ok(text.includes(name),name);
   assert.doesNotMatch(text,/binary_sensor/);
   assert.ok(text.includes(language==='pl'?'85,7%':'85.7%'),'entity availability');
  }finally{card.remove();dom.window.close();}
 });
}

test('a name Home Assistant provides for a domain wins over the built-in one',async()=>{
 const hass=makeHass({states:{'sensor.a':{state:'1',attributes:{}}}});hass.localize=key=>key==='component.sensor.title'?'Sensor (HA)':'';
 const {card,dom}=await mountCard({hass,config:{show_energy:false,default_tab:'system'}});
 try{card._selectTab('system');assert.match(card.shadowRoot.getElementById('content').textContent,/Sensor \(HA\)/);}finally{card.remove();dom.window.close();}
});

test('button and tile below 240 px show the missing-entity warning in place of the value',async()=>{
 for(const variant of ['button','tile']){
  const f=await mountVariant({variant,tap_target:'more-info',tap_entity:'sensor.gone'},{language:'pl',states:{'sensor.present':{entity_id:'sensor.present',state:'1',attributes:{}}}});
  try{
   assert.ok(f.root.querySelector('[data-smart-button]').hasAttribute('data-smart-missing'),variant);
   assert.equal(f.root.querySelector('.hat-l-secondary').textContent,'Brak encji','a short line that fits a half-width card');
   const css=[...f.root.querySelectorAll('style')].map(s=>s.textContent).join('\n');
   assert.match(css,/@container \(max-width:239px\)\{\[data-smart-missing\] \.hat-l \.hat-l-line \.hat-l-value\{display:none\}\[data-smart-missing\] \.hat-l\[data-variant\] \.hat-l-line \.hat-l-secondary\{display:inline\}/);
  }finally{f.w.close();}
  const ok=await mountVariant({variant},{language:'pl'});
  try{assert.equal(ok.root.querySelector('[data-smart-button]').hasAttribute('data-smart-missing'),false);}finally{ok.w.close();}
 }
});

test('English status words instead of raw keys; Polish unchanged',async()=>{
 const en=await mountVariant({},{language:'en'});
 try{assert.deepEqual(['ready','no_data','missing_statistics','outside_requested_window'].map(k=>en.card._t(k)),['complete','no data','missing statistics','outside the selected range']);}finally{en.w.close();}
 const pl=await mountVariant({},{language:'pl'});
 try{assert.deepEqual(['ready','no_data'].map(k=>pl.card._t(k)),['gotowe','brak danych']);}finally{pl.w.close();}
});

test('calendar: the tariff-zone list shows kWh to three places and current prices name the entity',async()=>{
 const fixture=require('./fixtures/analysis-calendar-v53.json');
 const {featureCapabilities}=require('./helpers/smart-reports-feature-capabilities.cjs');
 const f=JSON.parse(JSON.stringify(fixture));
 f.active_tariff_id=null;// HA Energy prices (no HA Tools tariff), as in the kit
 f.native_pricing={schema:1,source:'ha_energy',period_cost:{status:'partial',amount:null,recorded_amount:'12.0000000000001',currency:'EUR',scope:'grid_import_recorded_cost',coverage:{complete:false,expected_source_hours:24,measured_source_hours:12},components_status:'unknown',fixed_fees_status:'unknown',reason:'incomplete_coverage'},current_prices:[{source_id:'sensor.grid_meter',origin:'number_energy_price',price:'0.12',currency:'EUR',energy_unit:'kWh',observed_at:f.generated_at,historical:false,status:'ready',reason:null}],provenance:[{energy_source_id:'sensor.grid_meter',cost_statistic_id:'sensor.money'}]};
 f.period_summary={window:{start:f.period.start,end:f.period.end,timezone:'UTC'},zone_breakdown:{status:'unknown',scope:'complete_household_hours',fixed_fee_scope:'household_period_only',reason:'tariff_unavailable',currency:null,price_basis:null,reconciles_recorded_kwh:false,reconciles_known_costs:false,zones:[],unattributed:{recorded_kwh:'0.94200000000000724',measured_seconds:7200,missing_seconds:0,known_costs:{energy_cost:null,variable_cost:null,legacy_combined_cost:null},reasons:['tariff_unavailable']}},cheap_zone_share:{status:'unknown',reason:'incomplete_classification',scope:'complete_household_hours',classification_source:'explicit_tariff_classification',known_cheap_kwh:null,classified_kwh:null,total_kwh:'0.942',ratio:null}};
 const dom=loadRuntime(),w=dom.window,card=w.document.createElement('ha-smart-reports');
 const hass=makeHass({timeZone:'UTC',states:{'sensor.grid_meter':{entity_id:'sensor.grid_meter',state:'1',attributes:{friendly_name:'Grid meter'}}},deferred:{'ha_tools_email/feature_capabilities':()=>featureCapabilities(true),'ha_tools_email/energy_analysis':()=>Promise.resolve(JSON.parse(JSON.stringify(f)))}});
 hass.language='pl';hass.user.is_active=true;hass.connection={connected:true,subscribeMessage:async()=>()=>{}};
 card.setConfig(explicitConfig());w.document.body.append(card);card.hass=hass;
 try{
  const button=card.shadowRoot.querySelector('[data-smart-analysis="calendar"]');for(let i=0;i<12&&button.disabled;i++)await delay();button.click();for(let i=0;i<14;i++)await delay();
  const row=card.shadowRoot.querySelector('[data-analysis-period-unattributed]');assert.ok(row,'unattributed row: '+'missing');
  assert.match(row.textContent,/Zarejestrowano: 0,942 kWh$/);
  const text=card.shadowRoot.textContent;
  assert.ok(text.includes('Grid meter'),'entity name in current prices');
  assert.doesNotMatch(card.shadowRoot.querySelector('table')?.textContent||'',/sensor\.grid_meter/);
 }finally{card.remove();dom.window.close();}
});

test('a button 180 px wide or less keeps only the kWh part and has the whole line as its tooltip',async()=>{
 const tools={'sensor.ha_tools_energy_today':{entity_id:'sensor.ha_tools_energy_today',state:'0.9',attributes:{unit_of_measurement:'kWh'}},
  'sensor.ha_tools_energy_today_cost':{entity_id:'sensor.ha_tools_energy_today_cost',state:'0.47',attributes:{unit_of_measurement:'PLN'}}};
 const dom=loadRuntime(),w=dom.window,hass=hassWith({language:'en',states:tools});
 hass.entities={'sensor.ha_tools_energy_today':{entity_id:'sensor.ha_tools_energy_today',platform:'ha_tools_email',translation_key:'energy_today'},
  'sensor.ha_tools_energy_today_cost':{entity_id:'sensor.ha_tools_energy_today_cost',platform:'ha_tools_email',translation_key:'energy_today_cost'}};
 const card=w.document.createElement('ha-smart-reports');card.setConfig({type:'custom:ha-smart-reports',variant:'button'});w.document.body.append(card);card.hass=hass;await settle();
 try{
  const root=card.shadowRoot,css=[...root.querySelectorAll('style')].map(s=>s.textContent).join('\n');
  assert.match(css,/@container \(max-width:179px\)\{\.hat-l\[data-variant=button\] \[data-smart-rest\],\.hat-l\[data-variant=tile\] \[data-smart-rest\]\{display:none\}\}/);
  assert.equal(root.querySelector('[data-smart-rest]').textContent,' · 0.47 PLN');
  assert.match(root.querySelector('[data-hat-open]').getAttribute('title'),/^0\.9 kWh · 0\.47 PLN/);
 }finally{w.close();}
});

// A household member cannot open Settings or the card editor: without Energy they are asked to turn
// to an administrator, in the report and in the calendar analysis; an administrator keeps the menu path.
for(const [language,household,admin] of [
 ['en',/Energy is not configured\. Ask an administrator to set it up\./,/Set it up in Settings → Dashboards → Energy/],
 ['pl',/Energia nie jest skonfigurowana\. Poproś administratora o jej skonfigurowanie\./,/Skonfiguruj ją w Ustawieniach → Panele → Energia/]])
 test(`without Energy a household member is asked to turn to an administrator (${language})`,async()=>{
  const hass=makeHass({errors:{'energy/get_prefs':{code:'not_found',message:'No prefs'}},info:{cost_sensors:{}}});
  hass.language=language;hass.user={...hass.user,is_admin:false};
  const {card,dom}=await mountCard({hass});
  try{
   assert.equal(card._energyViewState.status,'not_configured');
   const text=card.shadowRoot.textContent;
   assert.match(text,household);
   assert.doesNotMatch(text,admin);
   assert.doesNotMatch(text,/card editor|edytorze karty/);
   assert.equal(card.shadowRoot.querySelector('a.fixed-link'),null);
  }finally{card.remove();dom.window.close();}
 });

test('the calendar analysis host asks a household member to turn to an administrator when Energy is missing',()=>{
 const fs=require('node:fs'),path=require('node:path');
 for(const file of ['shared/ha-smart-reports-analysis-host.js','src/ha-smart-reports.js']){
  const source=fs.readFileSync(path.join(__dirname,'..',file),'utf8');
  assert.match(source,/state\.error==='energy_not_configured'\?\(card\._hass\?\.user\?\.is_admin===true\?text\('Energy is not configured\. Set it up in Settings[^)]*\):text\('Energy is not configured\. Ask an administrator to set it up\.','Energia nie jest skonfigurowana\. Poproś administratora o jej skonfigurowanie\.'\)\)/,file);
  assert.doesNotMatch(source,/ w Ustawienia →/,file);
 }
});
