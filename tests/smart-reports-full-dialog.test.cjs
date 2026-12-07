'use strict';
// 4.4.1: tile and compact open the full report in the shared full-card dialog
// (card layout 1.0.2) instead of expanding the small card in place; inside the
// dialog the card hides only its own title (show_title: false).
const test=require('node:test'),assert=require('node:assert/strict');
const {loadRuntime,makeHass,explicitConfig,metadata,calendarSeries,delay}=require('./helpers/smart-reports-harness.cjs');

const DIALOG='ha-tools-full-card-dialog-v1';
async function setup(config={},{admin=true}={}){
 const dom=loadRuntime(),w=dom.window,card=w.document.createElement('ha-smart-reports');
 card._now=()=>new Date('2026-08-30T12:00:00Z');card._refreshThrottleMs=1000000;
 const hass=makeHass({timeZone:'UTC',metadataById:{'sensor.grid_import':metadata()},deferred:{'recorder/statistics_during_period':m=>({'sensor.grid_import':calendarSeries(m.start_time,m.end_time,Array(Math.ceil((Date.parse(m.end_time)-Date.parse(m.start_time))/3600000)).fill(1))})}});
 hass.connection={connected:true};hass.user={id:admin?'admin':'household',name:'U',is_admin:admin,is_active:true};
 card.setConfig(explicitConfig({energy_price:2,currency:'PLN',...config}));w.document.body.append(card);card.hass=hass;
 for(let i=0;i<40;i++){await delay(5);const s=card._energyViewState?.status;if(s&&s!=='loading'&&s!=='idle')break;}await delay(10);
 return {dom,w,card,hass,close(){w.document.querySelector(DIALOG)?.close();card.remove();w.close();}};
}
for(const [label,config,hidden] of [['false',{show_title:false},true],['true',{show_title:true},false],['missing',{},false]])
test(`full card show_title ${label}: only the title text follows it; Recorder label and Settings stay`,async()=>{
 const f=await setup(config);try{
  const root=f.card.shadowRoot,header=root.querySelector('.header');
  assert.equal(header.hidden,false);
  assert.equal(root.getElementById('title').hidden,hidden);
  if(!hidden)assert.equal(root.getElementById('title').hasAttribute('hidden'),false);
  assert.equal(root.getElementById('title').textContent,'Smart Reports');
  assert.equal(root.getElementById('recorderLabel').hidden,false);
  assert.equal(root.querySelector('[data-smart-access-settings]').hidden,false,'Settings stays for an administrator');
 }finally{f.close();}
});
