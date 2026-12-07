'use strict';
// 4.4.1 household audit: a user who is not an administrator sees no control that
// needs an administrator (hidden, not disabled) and the card never sends an
// administrator-only WebSocket command, on the small card, in the full-card
// window or in the full card. Administrators keep every control.
const test=require('node:test'),assert=require('node:assert/strict');
const {loadRuntime,makeHass,explicitConfig,metadata,calendarSeries,delay}=require('./helpers/smart-reports-harness.cjs');
const {featureCapabilities}=require('./helpers/smart-reports-feature-capabilities.cjs');
const fixture=require('./fixtures/analysis-calendar-v53.json');

// Administrator-only in Home Assistant core (require_admin) or in HA Tools Email.
const ADMIN_ONLY=/^(config\/|lovelace\/config\/save$|lovelace\/dashboards\/|ha_tools_email\/(get_feature_access|set_feature_access|set_tariff|get_config|list_schedules|set_schedule|send_now|get_attempt_history|preview_[a-z_]+|energy_statistics_[a-z_]+)$|recorder\/(clear|update|change|adjust|import)_)/;
function hassFor(admin,{prefs=undefined}={}){
 const hass=makeHass({timeZone:'UTC',metadataById:{'sensor.grid_import':metadata()},deferred:{
  'recorder/statistics_during_period':m=>({'sensor.grid_import':calendarSeries(m.start_time,m.end_time,[1])}),
  'ha_tools_email/feature_capabilities':()=>featureCapabilities(admin),
  'ha_tools_email/energy_analysis':()=>JSON.parse(JSON.stringify(fixture)),
  'ha_tools_email/get_tariff':()=>({status:'ready',revision:1,profile:null}),
  ...(prefs===null?{'energy/get_prefs':()=>Promise.resolve(null)}:{}),
 }});
 hass.user={id:admin?'admin':'household',name:'U',is_admin:admin,is_active:true};hass.connection={connected:true,subscribeMessage:async()=>()=>{}};
 return hass;
}
const settle=async()=>{for(let i=0;i<30;i++)await delay(5);};
function controls(root){
 const out=[];const walk=r=>{for(const e of r.querySelectorAll('button,a[href],select,input,textarea,[role=button]')){let n=e,hidden=false;while(n&&n.nodeType===1){if(n.hidden){hidden=true;break;}n=n.parentNode||n.host;}if(!hidden)out.push(e);}for(const e of r.querySelectorAll('*'))if(e.shadowRoot)walk(e.shadowRoot);};
 walk(root);return out;
}
const adminControls=root=>controls(root).filter(e=>e.matches('[data-smart-access-settings],[data-smart-dashboard-add],[data-smart-dashboard-variant],[data-tariff-action="save"],[data-action="save"],.donate-section *')||/^\/config\//.test(e.getAttribute('href')||''));

test('household: Energy not configured explains it without the administrator-only configuration link',async()=>{
 for(const admin of [false,true]){
  const dom=loadRuntime(),w=dom.window;try{
   const card=w.document.createElement('ha-smart-reports');card._refreshThrottleMs=1e9;card.setConfig({type:'custom:ha-smart-reports'});w.document.body.append(card);card.hass=hassFor(admin,{prefs:null});await settle();
   const root=card.shadowRoot;assert.equal(card._energyViewState.status,'not_configured');
   assert.match(root.getElementById('content').textContent,/Configure Energy Dashboard/);
   const link=root.querySelector('a[href="/config/energy"]');
   if(admin)assert.ok(link,'administrators keep the link');else assert.equal(link,null,'household users get no link to the admin-only configuration page');
  }finally{w.close();}
 }
});

for(const config of [{},{variant:'compact'},{variant:'tile'},{variant:'button'},{energy_cost_mode:'configured_tariff'}])
test(`household ${JSON.stringify(config)}: no administrator control on the card or in its full-card window, and no administrator-only call`,async()=>{
 const dom=loadRuntime(),w=dom.window;try{
  const hass=hassFor(false);const card=w.document.createElement('ha-smart-reports');card._refreshThrottleMs=1e9;card._now=()=>new Date('2026-08-30T12:00:00Z');
  card.setConfig({type:'custom:ha-smart-reports',...explicitConfig({currency:'PLN',energy_price:1}),...config});w.document.body.append(card);card.hass=hass;await settle();
  const visit=async target=>{
   const root=target.shadowRoot;
   for(const tab of ['energy','automations','system']){const b=root.querySelector(`[data-tab="${tab}"]`);if(b&&!b.closest('[hidden]')&&!b.hidden){b.click();await settle();assert.deepEqual(adminControls(root).map(e=>e.outerHTML.slice(0,80)),[],tab);}}
   const calendar=root.querySelector('[data-smart-analysis="calendar"]');root.querySelector('[data-tab="energy"]')?.click();await settle();
   if(calendar&&!calendar.hidden&&!calendar.disabled){calendar.click();await settle();assert.deepEqual(adminControls(root).map(e=>e.outerHTML.slice(0,80)),[],'calendar');}
  };
  if(!config.variant)await visit(card);
  else{
   assert.deepEqual(adminControls(card.shadowRoot).map(e=>e.outerHTML.slice(0,80)),[],'small card');
   (card.shadowRoot.querySelector('[data-smart-open]')||card.shadowRoot.querySelector('[data-hat-open]')).click();await settle();
   const dialog=w.document.querySelector('ha-tools-full-card-dialog-v1');assert.ok(dialog,'full-card window opened');
   assert.deepEqual(adminControls(dialog.shadowRoot).map(e=>e.outerHTML.slice(0,80)),[],'window chrome');
   await visit(dialog.card);dialog.close();
  }
  assert.deepEqual(hass.calls.filter(m=>ADMIN_ONLY.test(m.type)).map(m=>m.type),[]);
 }finally{w.close();}
});

test('administrators keep Settings and the support section in the full card',async()=>{
 const dom=loadRuntime(),w=dom.window;try{
  const hass=hassFor(true);const card=w.document.createElement('ha-smart-reports');card._refreshThrottleMs=1e9;
  card.setConfig({type:'custom:ha-smart-reports',...explicitConfig()});w.document.body.append(card);card.hass=hass;await settle();
  const root=card.shadowRoot;
  assert.equal(root.querySelector('[data-smart-access-settings]').hidden,false);
  assert.equal(root.querySelector('.donate-section').hidden,false);
  assert.ok(adminControls(root).length>=2,'the audit selector finds the administrator controls');
 }finally{w.close();}
});
