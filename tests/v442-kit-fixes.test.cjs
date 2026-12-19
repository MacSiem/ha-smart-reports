'use strict';
// 4.4.2 kit fixes (classes found in Device Health 5.4.3 and Energy Optimizer 4.1.2 QA): each test fails on 7659e04.
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {loadRuntime,makeHass,mountCard,delay,ROOT}=require('./helpers/smart-reports-harness.cjs');
const {createFormatUi}=require('../shared/ha-tools-format.js');
const {createCardLayoutV1}=require('../shared/ha-tools-card-layout.js');
const read=file=>fs.readFileSync(path.join(ROOT,file),'utf8');
const card=read('src/ha-smart-reports.js');

test('K1: Button, Tile and Compact say "No data", never a raw "Unknown"',async()=>{
 assert.doesNotMatch(card,/t\('Unknown','Brak danych'\)|pl \? 'Brak danych' : 'Unknown'/);
 const dom=loadRuntime(),w=dom.window;
 try{
  for(const variant of ['button','tile']){
   const el=w.document.createElement('ha-smart-reports');el._refreshThrottleMs=1000000;el.setConfig({type:'custom:ha-smart-reports',variant,show_energy:false});w.document.body.append(el);el.hass=makeHass();await delay(20);
   assert.equal(el.shadowRoot.querySelector('.hat-l-value').textContent,'No data',variant);
  }
 }finally{w.close();}
});

test('K2: a 12-hour clock shows the hour like Home Assistant, a 24-hour clock keeps two digits',()=>{
 const h12=createFormatUi('en','UTC',{hourCycle:'h12'}),h23=createFormatUi('en','UTC',{hourCycle:'h23'});
 assert.match(h12.clock('2026-01-01T21:00:00Z'),/^9:00\sPM$/u);
 assert.match(h12.clock('2026-01-01T09:05:00Z'),/^9:05\sAM$/u);
 assert.equal(h23.clock('2026-01-01T09:00:00Z'),'09:00');
 assert.match(h12.pointLabel('2026-01-01T21:00:00Z'),/[^0]9:00\sPM/u);
 assert.match(card,/const hour = hourCycle === 'h11' \|\| hourCycle === 'h12' \? 'numeric' : '2-digit';/);
});

for(const [language,expected] of [['en',/Energy is not configured\. Set it up in Settings → Dashboards → Energy/],['pl',/Energia nie jest skonfigurowana\. Skonfiguruj ją w Ustawieniach → Panele → Energia/]])
 test(`K3: Energy integration not loaded (unknown_command) is "not configured" with the menu path, ${language}`,async()=>{
  const hass=makeHass({errors:{'energy/get_prefs':{code:'unknown_command',message:'Unknown command.'}},info:{cost_sensors:{}}});hass.language=language;
  const {card:el,dom}=await mountCard({hass});
  try{
   assert.equal(el._energyViewState.status,'not_configured');
   assert.match(el.shadowRoot.textContent,expected);
   assert.doesNotMatch(el.shadowRoot.textContent,/Couldn’t load energy statistics|Nie udało się wczytać statystyk energii/);
  }finally{el.remove();dom.window.close();}
 });

test('K3: without HA Tools Email the calendar says it is not installed and how to install it; an older one is asked to update',async()=>{
 const hass=makeHass();const {card:el,dom}=await mountCard({hass});
 try{
  for(const [language,components,expected,absent] of [
   ['en',[],/^The HA Tools Email integration is not installed\..*download HA Tools Email in HACS, restart Home Assistant and add it under Settings → Devices & services → Add integration\./,/^Update|Install or update/],
   ['pl',[],/^Integracja HA Tools Email nie jest zainstalowana\..*w Ustawieniach → Urządzenia oraz usługi → Dodaj integrację\./,/^Zaktualizuj|Zainstaluj lub zaktualizuj/],
   ['en',['energy','ha_tools_email'],/^Update the HA Tools Email integration in HACS/,/not installed/]]){
   el._hass={...el._hass,language,config:{...el._hass.config,components}};
   for(const analysis of [true,false]){const text=el._emailBackendText(analysis);assert.match(text,expected);assert.doesNotMatch(text,absent);}
  }
 }finally{el.remove();dom.window.close();}
 const host=read('shared/ha-smart-reports-analysis-host.js'),access=read('shared/ha-tools-feature-access.js');
 assert.doesNotMatch(card+host,/Install or update HA Tools Email|Zainstaluj lub zaktualizuj HA Tools Email/);
 assert.match(host,/state\.error==='energy_not_configured'\?\(card\._hass\?\.user\?\.is_admin===true\?text\('Energy is not configured\. Set it up in Settings → Dashboards → Energy/);
 assert.match(host,/energy_not_configured'&&card\._hass\?\.user\?\.is_admin===true\)\{const link=[^}]*'\/config\/energy'/);
 assert.match(access,/status==='unsupported'\)return \(card\._hass\?\.config\?\.components\|\|\[\]\)\.includes\('ha_tools_email'\)\?/);
 assert.match(access,/which is not installed\. Download HA Tools Email in HACS/);
});

test('K4: greyed household-access buttons look unavailable; the panel Close button has the card button style',()=>{
 const access=read('shared/ha-tools-feature-access.js');
 assert.match(access,/\[data-feature-access-body\] button:disabled\{opacity:\.5;cursor:not-allowed\}/);
 assert.match(card,/\[data-smart-panel-close\]\{[^}]*border:1px solid var\(--divider-color,#888\);border-radius:9px;background:var\(--card-background-color,#fff\)/);
});

test('K5: a button or tile name that is cut off has the full name in its title',()=>{
 const layout=createCardLayoutV1();
 const esc=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 for(const variant of ['button','tile']){
  const html=layout.renderSummary({variant},{icon:'mdi:chart-bar',name:'Raport energii "Dom"',value:'1 kWh',state:'idle',actions:[]},esc);
  assert.match(html,/<span class="hat-l-name" title="Raport energii &quot;Dom&quot;">/,variant);
 }
});
