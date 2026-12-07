'use strict';
// 4.4.1: tile and compact open the full report in the shared full-card dialog
// (card layout 1.0.2 and later) instead of expanding the small card in place; inside the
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
const heightOf=card=>card.getCardSize();

for(const variant of ['tile','compact'])test(`${variant}: Open report opens the full card in the shared dialog, never in place`,async()=>{
 const f=await setup({variant,title:'Raporty'});try{
  const root=f.card.shadowRoot,open=root.querySelector('[data-smart-open]'),size=heightOf(f.card),grid=JSON.stringify(f.card.getGridOptions());
  open.focus();open.click();
  const dialog=f.w.document.querySelector(DIALOG);assert.ok(dialog,'the full-card dialog opened');
  // The small card stays small: same summary, same size, no "Back to summary".
  assert.ok(root.querySelector(variant==='tile'?'.hat-l[data-variant="tile"]':`[data-smart-simple="${variant}"]`),'the summary is still shown');
  assert.equal(root.querySelector('[data-smart-back]'),null);
  assert.equal(root.querySelector('.header').hidden,true);
  assert.equal(heightOf(f.card),size);assert.equal(JSON.stringify(f.card.getGridOptions()),grid);
  // The dialog holds a full card titled once, after the small card.
  const inner=dialog.card;assert.equal(inner.localName,'ha-smart-reports');assert.equal(inner._config.variant,'full');assert.equal(inner._config.show_title,false);
  assert.equal(dialog.shadowRoot.querySelector('h2#t').textContent,'Raporty');
  assert.equal(inner.shadowRoot.getElementById('title').hidden,true,'the inner title is hidden');
  assert.equal(inner.shadowRoot.querySelector('[data-smart-simple]'),null);
  // Esc closes and focus returns to Open report.
  dialog.shadowRoot.querySelector('dialog').dispatchEvent(new f.w.Event('cancel'));
  assert.equal(f.w.document.querySelector(DIALOG),null);
  assert.equal(root.activeElement,root.querySelector('[data-smart-open]'));
 }finally{f.close();}
});

test('dialog title: the small card name, then its title, then Smart Reports',async()=>{
 for(const [config,expected] of [[{name:'Prąd',title:'Raporty'},'Prąd'],[{title:'Raporty'},'Raporty'],[{},'Smart Reports']]){
  const f=await setup({variant:'tile',...config});try{
   f.card.shadowRoot.querySelector('[data-smart-open]').click();
   assert.equal(f.w.document.querySelector(DIALOG).shadowRoot.querySelector('#t').textContent,expected);
  }finally{f.close();}
 }
});

test('a re-render of the small card while the dialog is open still returns focus to Open report',async()=>{
 const f=await setup({variant:'compact'});try{
  const root=f.card.shadowRoot,first=root.querySelector('[data-smart-open]');first.focus();first.click();
  f.card._renderEnergyState();const second=root.querySelector('[data-smart-open]');assert.notEqual(second,first,'the summary was rebuilt');
  f.w.document.querySelector(DIALOG).close();
  assert.equal(root.activeElement,second);
 }finally{f.close();}
});

test('the dialog follows hass and a second tap does not open a second dialog',async()=>{
 const f=await setup({variant:'tile'});try{
  const open=f.card.shadowRoot.querySelector('[data-smart-open]');open.click();open.click();
  assert.equal(f.w.document.querySelectorAll(DIALOG).length,1);
  const next=makeHass();next.user=f.hass.user;next.connection={connected:true};f.card.hass=next;
  assert.equal(f.w.document.querySelector(DIALOG).card.hass,next);
 }finally{f.close();}
});

test('tap_target keeps its meaning: navigate and more-info fire HA events, panel opens the report window',async()=>{
 const f=await setup({variant:'tile',tap_target:'navigate',navigation_path:'/energy'});try{
  let moved=false;f.w.addEventListener('location-changed',()=>moved=true);
  f.card.shadowRoot.querySelector('[data-smart-open]').click();
  assert.equal(moved,true);assert.equal(f.w.location.pathname,'/energy');assert.equal(f.w.document.querySelector(DIALOG),null);
 }finally{f.close();}
 const g=await setup({variant:'compact',tap_target:'more-info',tap_entity:'sensor.grid_import'});try{
  let info=null;g.card.addEventListener('hass-more-info',e=>info=e.detail.entityId);
  g.card.shadowRoot.querySelector('[data-smart-open]').click();
  assert.equal(info,'sensor.grid_import');assert.equal(g.w.document.querySelector(DIALOG),null);
 }finally{g.close();}
 const h=await setup({variant:'compact',tap_target:'panel'});try{
  h.card.shadowRoot.querySelector('[data-smart-open]').click();for(let i=0;i<8;i++)await delay();
  assert.equal(h.w.document.querySelector(DIALOG),null);assert.ok(h.w.document.querySelector('ha-tools-smart-report-panel-dialog-v53'));
 }finally{h.close();}
});

test('the period chosen in the dialog carries back to the small card and into the next dialog',async()=>{
 const f=await setup({variant:'compact'});try{
  f.card.shadowRoot.querySelector('[data-smart-open]').click();
  const inner=f.w.document.querySelector(DIALOG).card;for(let i=0;i<20;i++)await delay(5);
  const select=inner.shadowRoot.getElementById('periodSelect');select.value='30d';select.dispatchEvent(new f.w.Event('change',{bubbles:true}));for(let i=0;i<20;i++)await delay(5);
  assert.equal(inner._period,'30d');
  f.w.document.querySelector(DIALOG).close();for(let i=0;i<30;i++)await delay(5);
  assert.equal(f.card._period,'30d');assert.equal(f.card.shadowRoot.querySelector('.smart-simple-status').textContent,'30 days');
  f.card.shadowRoot.querySelector('[data-smart-open]').click();
  assert.equal(f.w.document.querySelector(DIALOG).card._period,'30d','the next dialog starts where the summary is');
 }finally{f.close();}
});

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
