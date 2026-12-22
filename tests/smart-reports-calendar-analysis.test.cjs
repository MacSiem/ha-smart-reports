"use strict";
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fixture=require('./fixtures/analysis-calendar-v53.json');
const {featureCapabilities}=require('./helpers/smart-reports-feature-capabilities.cjs');
const {loadRuntime,makeHass,explicitConfig,delay}=require('./helpers/smart-reports-harness.cjs');
const clone=x=>JSON.parse(JSON.stringify(x));
async function setup(response=()=>clone(fixture),config={},timeZone='UTC') {
 const dom=loadRuntime(),w=dom.window,card=w.document.createElement('ha-smart-reports'),listeners=new Set();let removed=0;
 const hass=makeHass({timeZone,deferred:{'ha_tools_email/feature_capabilities':()=>featureCapabilities(hass.user.is_admin===true),'ha_tools_email/energy_analysis':m=>Promise.resolve().then(()=>response(m))}});
 hass.user.is_active=true;hass.connection={connected:true,subscribeMessage:async(fn,m)=>{assert.equal(m.type,'ha_tools_email/subscribe_analysis_updates');listeners.add(fn);return ()=>{listeners.delete(fn);removed++;};}};
 card.setConfig(explicitConfig(config));w.document.body.append(card);card.hass=hass;
 if(card._refreshTimer!==null){w.clearTimeout(card._refreshTimer);card._refreshTimer=null;}
 const open=async(target=card)=>{const button=target.shadowRoot.querySelector('[data-smart-analysis="calendar"]');assert.ok(button,'visible calendar analysis entry');for(let i=0;i<12&&button.disabled;i++)await delay();assert.equal(button.disabled,false);button.click();for(let i=0;i<12;i++)await delay();};
 // 4.4.1: Compact opens the full report in the shared dialog; what is chosen there carries back to the summary.
 const dialog=()=>w.document.querySelector('ha-tools-full-card-dialog-v1');
 const full=async(calendar=true)=>{card.shadowRoot.querySelector('[data-smart-open]').click();const child=dialog().card;for(let i=0;i<6;i++)await delay();if(calendar&&child._analysisMode!=='calendar')await open(child);return child;};
 const back=async()=>{dialog().close();for(let i=0;i<24;i++)await delay();};
 return {dom,w,card,hass,listeners,open,full,back,dialog,get removed(){return removed;},close(){card.remove();dom.window.close();}};
}
test('standalone explicit preserves 7d and performs no shared-analysis read until chosen',async()=>{
 const h=await setup();try{assert.equal(h.card._period,'7d');assert.equal(h.hass.calls.filter(m=>m.type==='ha_tools_email/energy_analysis').length,0);assert.ok(h.card.shadowRoot.querySelector('[data-smart-analysis="calendar"]'));assert.equal(h.card._config.energy_source_mode,'explicit');}finally{h.close();}
});
test('calendar analysis uses one authorized DTO with its own period, groups and bill, without Recorder header',async()=>{
 const h=await setup();try{await h.open();const r=h.card.shadowRoot;assert.equal(h.hass.calls.filter(m=>m.type==='ha_tools_email/energy_analysis').length,1);assert.equal(h.hass.calls.at(-1).period,'day');assert.ok(r.querySelector('[data-analysis-chart]'));assert.match(r.textContent,/241/);assert.match(r.textContent,/Unmeasured/);assert.equal(r.querySelector('.report-context'),null);assert.equal(r.querySelector('#energyToolbar').hidden,true);assert.equal(h.card._period,'7d');assert.equal(h.listeners.size,2); // Capability control and active analysis each own one subscription.
}finally{h.close();}
});
for(const code of ['unauthorized','unknown_command'])test(`calendar ${code} cannot fall back to standalone or display previous rows`,async()=>{
 const h=await setup(()=>Promise.reject({code}));try{await h.open();const r=h.card.shadowRoot;assert.equal(r.querySelector('.analysis-tiles'),null);assert.equal(r.querySelector('.report-context'),null);assert.ok(r.querySelector('[role="status"]'));assert.equal(h.hass.calls.filter(m=>m.type==='recorder/statistics_during_period').length,0);}finally{h.close();}
});
test('authorization update immediately removes accepted rows before pending replacement',async()=>{
 let pending=false;const h=await setup(()=>pending?new Promise(()=>{}):clone(fixture));try{await h.open();assert.ok(h.card.shadowRoot.querySelector('.analysis-tiles'));pending=true;for(const fn of [...h.listeners])fn({});assert.equal(h.card.shadowRoot.querySelector('.analysis-tiles'),null);}finally{h.close();}
});
test('same-object user mutation clears calendar data and invalidates the subscription',async()=>{
 const h=await setup();try{await h.open();h.hass.user.id='other';h.hass.callWS=()=>new Promise(()=>{});h.card.hass=h.hass;assert.equal(h.card.shadowRoot.querySelector('.analysis-tiles'),null);assert.ok(h.removed>=1);}finally{h.close();}
});
test('leaving calendar view unsubscribes; standalone periods and export are restored independently',async()=>{
 const h=await setup();try{await h.open();const b=h.card.shadowRoot.querySelector('[data-smart-analysis="recorded"]');assert.ok(b);b.click();assert.equal(h.listeners.size,1); // Only the control subscription remains while standalone is active.
assert.equal(h.card.shadowRoot.querySelector('[data-analysis-chart]'),null);assert.equal(h.card.shadowRoot.querySelector('#periodSelect').value,'7d');assert.equal(h.card.shadowRoot.querySelector('#energyToolbar').hidden,false);}finally{h.close();}
});
test('calendar Data and room/floor/device changes reuse the accepted snapshot without refetch',async()=>{
 const h=await setup();try{await h.open();const r=h.card.shadowRoot;r.querySelector('[data-analysis-action="view"][data-analysis-value="data"]').click();assert.ok(r.querySelector('[data-analysis-bin]'));const level=r.querySelector('[data-analysis-action="level"]');level.value='floors';level.dispatchEvent(new h.w.Event('change',{bubbles:true}));assert.equal(r.querySelector('[data-analysis-action="level"]').value,'floors');assert.equal(h.hass.calls.filter(m=>m.type==='ha_tools_email/energy_analysis').length,1);}finally{h.close();}
});

test('ordinary same-context hass refresh preserves the live calendar date node, open options and unfinished draft',async()=>{
 const h=await setup();try{await h.open();const r=h.card.shadowRoot,details=r.querySelector('[data-analysis-calendar-options]');details.open=true;const input=details.querySelector('input');input.focus();input.value='2026-10-16';h.card.hass=h.hass;assert.equal(r.querySelector('[data-analysis-calendar-options]'),details);assert.equal(details.open,true);assert.equal(r.activeElement,input);assert.equal(input.value,'2026-10-16');assert.equal(h.hass.calls.filter(m=>m.type==='ha_tools_email/energy_analysis').length,1);}finally{h.close();}
});
test('scheduled calendar refresh does not interrupt an active date draft',async()=>{
 const h=await setup();try{await h.open();const r=h.card.shadowRoot,details=r.querySelector('[data-analysis-calendar-options]');details.open=true;const input=details.querySelector('input');input.focus();input.value='2026-10-16';await h.card._runRefresh();assert.equal(r.querySelector('[data-analysis-calendar-options]'),details);assert.equal(r.activeElement,input);assert.equal(input.value,'2026-10-16');}finally{h.close();}
});
test('calendar date options stay open when switching Chart to Data',async()=>{
 const h=await setup();try{await h.open();const r=h.card.shadowRoot;r.querySelector('[data-analysis-calendar-options]').open=true;r.querySelector('[data-analysis-action="view"][data-analysis-value="data"]').click();assert.equal(r.querySelector('[data-analysis-calendar-options]').open,true);}finally{h.close();}
});

test('compact shows the calendar totals and measured device changes chosen in the full report, and reopens it in Calendar',async()=>{
 const h=await setup(()=>clone(fixture),{variant:'compact'});try{
 const child=await h.full();assert.ok(child.shadowRoot.querySelector('[data-analysis-chart]'));
 await h.back();const r=h.card.shadowRoot,s=r.querySelector('[data-smart-simple="compact"]');assert.ok(s);assert.equal(h.card._analysisMode,'calendar');assert.match(s.querySelector('[data-smart-import]').textContent,/240/);assert.match(s.querySelector('[data-smart-cost]').textContent,/241/);assert.equal(s.querySelectorAll('[data-smart-change]').length,0,'4.4.2: Desk did not change (0 kWh), so it is not listed as a change');assert.equal(s.querySelector('[data-smart-changes-caption]'),null);assert.match(s.querySelector('[data-smart-comparison]').textContent,/0/);assert.equal(r.querySelector('[data-analysis-chart]'),null,'the summary never grows into the full report');
 const again=await h.full(false);assert.equal(again._analysisMode,'calendar','the next full report starts in Calendar');assert.ok(again.shadowRoot.querySelector('[data-analysis-chart]'));h.dialog().close();
 }finally{h.close();}
});

test('revoked calendar in Compact still offers a safe route to the available full report',async()=>{
 const h=await setup(()=>clone(fixture),{variant:'compact'});try{await h.full();await h.back();
 const call=h.hass.callWS;h.hass.callWS=function(m){return m.type==='ha_tools_email/feature_capabilities'?Promise.resolve({status:'ready',revision:1,capabilities:{energy_analysis:{visible:true,read:false}}}):call.call(this,m);};h.card.hass=h.hass;for(let i=0;i<18;i++)await delay();const root=h.card.shadowRoot;assert.ok(root.querySelector('[data-smart-open]'));assert.doesNotMatch(root.querySelector('[data-smart-simple]').textContent,/240|241/);root.querySelector('[data-smart-open]').click();for(let i=0;i<6;i++)await delay();assert.ok(h.dialog().card.shadowRoot.querySelector('[data-smart-analysis="recorded"]'));h.dialog().close();
 }finally{h.close();}
});

test('Compact retains the selected mean-seven comparison and its measured device changes',async()=>{
 const h=await setup(m=>{const d=clone(fixture);if(m.comparison==='mean7'){d.context.comparison_kind='mean7';d.comparisons={mean7:clone(d.comparisons.previous)};d.comparisons.mean7.delta_kwh=12;d.comparisons.mean7.percent=5;d.comparisons.mean7.groups.devices['sensor.device'].delta_kwh=7;}return d;},{variant:'compact'});try{
 const child=await h.full();const comparison=child.shadowRoot.querySelector('[data-analysis-action="comparison"]');comparison.value='mean7';comparison.dispatchEvent(new h.w.Event('change',{bubbles:true}));for(let i=0;i<18;i++)await delay();await h.back();const r=h.card.shadowRoot,s=r.querySelector('[data-smart-simple]');assert.match(s.querySelector('[data-smart-comparison]').textContent,/12/);assert.match(s.querySelector('[data-smart-comparison]').textContent,/seven|7/);assert.match(s.querySelector('[data-smart-change]').textContent,/7 kWh/);
 }finally{h.close();}
});

for (const scenario of ['total','common','incomplete','currency','basis']) test(`Compact cost comparison preserves producer scope: ${scenario}`,async()=>{
 const h=await setup(()=>{const d=clone(fixture),c=d.comparisons.previous.costs;c.delta_cost='7.00';c.delta_total_cost='11.00';c.percent='3';
 if(scenario==='common'){d.comparisons.previous.comparison_scope=c.comparison_scope='common_measurements';c.delta_total_cost=null;c.current.total_cost=c.baseline.total_cost=null;}
 if(scenario==='incomplete')c.current.pricing_complete=false;
 if(scenario==='currency')c.baseline.currency='PLN';
 if(scenario==='basis')c.baseline.price_basis='net';
 return d;},{variant:'compact'});try{
 await h.full();await h.back();const before=h.hass.calls.length;h.card._renderEnergyState();
 const node=h.card.shadowRoot.querySelector('[data-smart-cost-comparison]');assert.ok(node,'cost comparison is explicit, including unavailable');
 if(scenario==='total'){assert.match(node.textContent,/Period cost.*\+11.*EUR/);assert.doesNotMatch(node.textContent,/3%/,'usage percentage must not describe total cost');}
 else if(scenario==='common'){assert.match(node.textContent,/Usage cost.*\+7.*EUR.*common measurements/);assert.doesNotMatch(node.textContent,/11/);}
 else assert.match(node.textContent,/no comparable data/);
 assert.equal(h.hass.calls.length,before,'summary uses accepted facts only');
 }finally{h.close();}
});
test('Compact cost follows selected mean-seven comparison',async()=>{
 const h=await setup(m=>{const d=clone(fixture);if(m.comparison==='mean7'){d.context.comparison_kind='mean7';const c=clone(d.comparisons.previous);c.baseline_kind='mean7';c.costs.baseline.fixed_scope='arithmetic_mean_seven_household_periods';c.costs.baseline.period_count=7;c.costs.baseline.aggregation='arithmetic_mean_seven_unrounded_components';c.costs.delta_total_cost='-4.00';d.comparisons={mean7:c};}return d;},{variant:'compact'});try{
 const child=await h.full();const select=child.shadowRoot.querySelector('[data-analysis-action="comparison"]');select.value='mean7';select.dispatchEvent(new h.w.Event('change',{bubbles:true}));for(let i=0;i<18;i++)await delay();await h.back();const node=h.card.shadowRoot.querySelector('[data-smart-cost-comparison]');assert.ok(node);assert.match(node.textContent,/(?:seven|7).*−4.*EUR/);
 }finally{h.close();}
});

test('Panel adapter seeds the selected calendar reference and child obtains a fresh authorized snapshot',async()=>{
 const h=await setup(m=>{const d=clone(fixture);if(m.comparison==='mean7'){d.context.comparison_kind='mean7';d.comparisons={mean7:clone(d.comparisons.previous)};}return d;},{tap_target:'panel'});try{
 await h.open();const r=h.card.shadowRoot,comparison=r.querySelector('[data-analysis-action="comparison"]');comparison.value='mean7';comparison.dispatchEvent(new h.w.Event('change',{bubbles:true}));for(let i=0;i<18;i++)await delay();const before=h.hass.calls.filter(m=>m.type==='ha_tools_email/energy_analysis').length;
 assert.equal(h.card._openReportV53(comparison),true);for(let i=0;i<24;i++)await delay();const owner=h.w.document.querySelector('ha-tools-smart-report-panel-dialog-v53'),child=owner.querySelector('ha-smart-reports');assert.equal(child._analysisMode,'calendar');assert.equal(child._calendarHost.selection().comparison,'mean7');const reads=h.hass.calls.filter(m=>m.type==='ha_tools_email/energy_analysis');assert.ok(reads.length>before);assert.ok(reads.slice(before).every(m=>m.period==='day'&&m.comparison==='mean7'));owner.querySelector('[data-smart-panel-close]').click();
 }finally{h.close();}
});

for(const from of ['week','month','year'])test(`calendar ${from}/year-ago to day restores a valid previous comparison and usable controls`,async()=>{
 // This fixture exercises selection transport, not calendar arithmetic. Keep
 // each requested period/context valid so the starting year-ago view is ready.
 const response=m=>{const d=clone(fixture),kind=m.period,comparison=m.comparison||'previous';
  d.period.kind=d.context.period_kind=kind;
  d.chart.grain={day:'hour',week:'day',month:'day',year:'month'}[kind];
  d.context.comparison_kind=comparison;
  d.comparisons={[comparison]:clone(fixture.comparisons.previous)};
  d.comparisons[comparison].baseline_kind=comparison;
  return d;
 };
 const h=await setup(response);try{
  await h.open();let r=h.card.shadowRoot;
  r.querySelector(`[data-analysis-action="period"][data-analysis-value="${from}"]`).click();
  for(let i=0;i<18;i++)await delay();
  let comparison=r.querySelector('[data-analysis-action="comparison"]');assert.ok(comparison,'period options stay available');
  comparison.value='year_ago';comparison.dispatchEvent(new h.w.Event('change',{bubbles:true}));
  for(let i=0;i<18;i++)await delay();
  assert.equal(h.card._calendarHost.state().status,'ready','accepted year-ago view before transition');
  assert.equal(h.card._calendarHost.selection().comparison,'year_ago');
  const callsBefore=h.hass.calls.filter(m=>m.type==='ha_tools_email/energy_analysis').length;
  r.querySelector('[data-analysis-action="period"][data-analysis-value="day"]').click();
  for(let i=0;i<18;i++)await delay();
  const reads=h.hass.calls.filter(m=>m.type==='ha_tools_email/energy_analysis');
  assert.equal(h.card._calendarHost.selection().comparison,'previous','day cannot retain year_ago');
  assert.equal(h.card._calendarHost.state().status,'ready','valid day request recovers a rendered report');
  assert.equal(reads.length,callsBefore+1,'exactly one valid replacement request');
  assert.equal(reads.at(-1).period,'day');assert.equal(reads.at(-1).comparison,'previous');
  assert.equal(r.querySelector('[data-analysis-action="comparison"]').value,'previous');
  assert.ok(r.querySelector('[data-analysis-action="anchor"]'),'date remains editable');
 }finally{h.close();}
});

for(const scenario of ['partial','unmatched','zero','missing'])test(`calendar known-source snapshot keeps the household balance separate: ${scenario}`,async()=>{
 const h=await setup(()=>{const d=clone(fixture),c=d.comparisons.previous;
  d.status='partial';d.pricing_status='partial';d.coverage={complete:false,ratio:43/44,expected_source_seconds:3801600,measured_source_seconds:3715200};
  d.totals={...d.totals,kwh:null,total_cost:null,effective_price:null,measurement_complete:false};
  d.known_totals={kwh:scenario==='zero'?'0':scenario==='missing'?null:'2064',energy_cost:'1032',variable_cost:'0',usage_cost:scenario==='missing'?null:'1032',fixed_cost:'20',total_cost:scenario==='zero'?'20':scenario==='missing'?null:'1052',effective_price:scenario==='zero'||scenario==='missing'?null:'0.5',currency:'PLN',price_basis:'gross'};
  d.groups.unmeasured.kwh=null;d.groups.unmeasured.usage_cost=null;d.groups.partition_complete=false;
  d.known_chart={status:'ready',grain:'hour',timezone:'UTC',coverage_kind:'known_source_readings',bins:d.chart.bins.map(b=>({...b,kwh:scenario==='zero'?'0':scenario==='missing'?null:'86',complete:false,measured_sources:43,expected_sources:44}))};
  d.chart.bins.forEach(b=>{b.kwh=null;b.complete=false;b.usage_cost=null;});
  Object.assign(c,{status:'ready',reason:null,comparison_scope:'common_measurements',current_kwh:2064,baseline_kwh:1032,delta_kwh:1032,percent:100});
  c.chart={status:'ready',reason:null,timezone:'UTC',grain:'hour',comparison_scope:'common_measurements',coverage_kind:'selected_household_comparison_mask',fixed_fee_scope:'household_period_only',reconciles_comparison_energy:scenario!=='unmatched',markers:d.chart.bins.map(b=>({status:'ready',reason:null,current_from:b.from,current_to:b.to,baseline_from:b.from-86400000,baseline_to:b.to-86400000,current_kwh:'86',baseline_kwh:'43',mapping:'common_source_frame_intersection',expected_current_source_seconds:158400,expected_baseline_source_seconds:158400,selected_current_source_seconds:154800,selected_baseline_source_seconds:154800}))};
  return d;});try{await h.open();const r=h.card.shadowRoot,tiles=r.querySelector('.analysis-tiles'),text=tiles.textContent;
  assert.match(text,/Known source readings/);assert.match(text,/Known readings cost/);
  if(scenario==='partial'){assert.match(text,/2[,.\s]?064/);assert.match(tiles.querySelectorAll('.analysis-tile')[1].textContent,/1[,.\s]?032/);assert.doesNotMatch(tiles.querySelectorAll('.analysis-tile')[1].textContent,/1[,.\s]?052/);assert.match(text,/Matched readings/);assert.match(text,/100%/);}
  if(scenario==='unmatched')assert.match(text,/Nothing to compare with/);
  if(scenario==='zero')assert.match(text,/0(?:\.0)? kWh/);
  if(scenario==='missing')assert.match(text,/No data/);
  const flow=r.querySelector('[data-analysis-flow]');if(flow)assert.doesNotMatch(flow.textContent,/2[,.\s]?064/);
  r.querySelector('[data-analysis-action="section"][data-analysis-value="rates"]').click();const cost=r.querySelector('[data-analysis-rate76-cost]');assert.match(cost.querySelector('h4').textContent,/Known readings with fixed fees/);assert.doesNotMatch(cost.textContent,/Household cost for selected period/);if(scenario==='partial'){assert.match(cost.querySelector('strong').textContent,/1[,.\s]?052/);const rows=[...cost.querySelectorAll('tr')].map(x=>x.textContent);assert.ok(rows.some(x=>/Fixed fees for period/.test(x)&&/20/.test(x)));assert.ok(rows.some(x=>/Known readings cost/.test(x)&&/1[,.\s]?032/.test(x)));assert.ok(rows.some(x=>/Known readings with fixed fees/.test(x)&&/1[,.\s]?052/.test(x)));}
 }finally{h.close();}
});

test('calendar renders the native 43/44 synthetic staging projection',async()=>{
 const projection=require('./fixtures/calendar-known-43-44.json');
 const h=await setup(()=>{const d=clone(fixture);Object.assign(d,clone(projection));d.status='partial';d.generated_at='2026-11-18T12:00:00+00:00';d.context.measurement_timezone='Europe/Warsaw';d.context.period_kind='day';d.context.comparison_kind='previous';d.groups.partition_complete=false;return d;},{},'Europe/Warsaw');
 try{await h.open();const r=h.card.shadowRoot,tiles=r.querySelector('.analysis-tiles');assert.ok(tiles);assert.match(tiles.textContent,/Known source readings/);assert.match(tiles.textContent,/2[,.\s]?064/);assert.match(tiles.textContent,/1[,.\s]?032/);assert.match(tiles.textContent,/Matched readings/);assert.match(tiles.textContent,/100%/);assert.equal(r.querySelectorAll('[data-analysis-marker]').length,24);}
 finally{h.close();}
});

test('diagnostics show only real gaps and do not change chart or comparison',async()=>{
 const make=(gap,lang='en')=>()=>{const d=clone(fixture);d.coverage={...d.coverage,complete:!gap,expected_source_seconds:158400,measured_source_seconds:gap?154800:158400};d.configuration_facts={grid_is_devices:gap,private_id:'DO_NOT_SHOW'};if(gap)d.groups.issues=[{reason:'consumption_exceeds_grid_import'}];return d;};
 const complete=await setup(make(false)),partial=await setup(make(true));
 try{await complete.open();await partial.open();const a=complete.card.shadowRoot,b=partial.card.shadowRoot;
  assert.equal(a.querySelector('[data-analysis-diagnostics]'),null);assert.doesNotMatch(a.querySelector('.analysis-period').textContent,/100%/);assert.doesNotMatch(a.querySelector('.analysis-tiles').textContent,/Measurement coverage/);
  assert.match(b.querySelector('[data-analysis-diagnostics]').textContent,/Missing measurement time.*43.*44.*source hours/);assert.match(b.querySelector('[data-analysis-diagnostics]').textContent,/same sources are configured for grid import and devices/);assert.match(b.querySelector('[data-analysis-diagnostics]').textContent,/Device consumption exceeds grid import/);assert.doesNotMatch(b.textContent,/DO_NOT_SHOW/);
  assert.equal(a.querySelector('[data-analysis-chart]').innerHTML,b.querySelector('[data-analysis-chart]').innerHTML);
  for(const section of ['rates','comparison']){a.querySelector(`[data-analysis-action="section"][data-analysis-value="${section}"]`).click();assert.doesNotMatch(a.textContent,/Current coverage|Baseline coverage|Measurement coverage/);assert.doesNotMatch(a.querySelector('[data-analysis-rate76-groups]')?.textContent||'',/100%/);}
  partial.hass.language='pl';partial.card.hass=partial.hass;assert.match(b.querySelector('[data-analysis-diagnostics]').textContent,/Brakujący czas pomiarów/);
 }finally{complete.close();partial.close();}
});

test('a missing grid configuration is shown with retained report values',async()=>{
 const h=await setup(()=>{const d=clone(fixture);d.configuration_facts={grid_missing:true};return d;});
 try{await h.open();const root=h.card.shadowRoot;
  assert.match(root.querySelector('[data-analysis-diagnostics]').textContent,/No grid import meter is configured/);
  assert.ok(root.querySelector('.analysis-tiles'));
  assert.ok(root.querySelector('[data-analysis-chart]'));
 }finally{h.close();}
});

test('explicit missing-grid error is disclosed without a report',async()=>{
 const h=await setup(()=>Promise.reject({code:'energy_not_configured'}));try{await h.open();const detail=h.card.shadowRoot.querySelector('[data-analysis-diagnostics]');assert.ok(detail);assert.match(detail.textContent,/No grid import meter is configured/);assert.equal(h.card.shadowRoot.querySelector('.analysis-tiles'),null);}finally{h.close();}
});
