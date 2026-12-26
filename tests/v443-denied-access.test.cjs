'use strict';
// 4.4.3 (SR-6): when Home Assistant refuses data to a household member, the card says so and names whom to ask.
// It never shows a zero or a sum in place of data it could not read, and a refusal stays different from
// missing data and from a failed read. The refusal is tried for every WebSocket command the card uses.
const test=require('node:test'),assert=require('node:assert/strict');
const {loadRuntime,makeHass,metadata,calendarSeries,explicitConfig,delay,FIXED_NOW}=require('./helpers/smart-reports-harness.cjs');
const {featureCapabilities}=require('./helpers/smart-reports-feature-capabilities.cjs');
const analysis=require('./fixtures/analysis-calendar-v53.json');

const NUMBER=/[\d.,]+\s*(kWh|PLN|zł)/;
const ASK={en:/Ask an administrator/,pl:/Poproś administratora/};
const settle=async()=>{for(let i=0;i<24;i++)await delay(4);};
const visible=node=>{let out='';const walk=e=>{if(e.nodeType===3){out+=e.data+' ';return;}if(e.nodeName==='STYLE'||e.hidden)return;for(const c of e.childNodes)walk(c);if(e.shadowRoot)walk(e.shadowRoot);};walk(node);return out.replace(/\s+/g,' ').trim();};

// deny: list of command types, 'prior' (the earlier period only), or 'subscribe'.
async function mount({deny=[],error={code:'unauthorized',message:'Unauthorized'},config={},language='en',admin=false,calendar=false,empty=false,answers={},tools=false,held}={}){
 const refused=type=>deny.includes(type);let first=null;
 const ok={
  'energy/get_prefs':()=>({energy_sources:[{type:'grid',flow_from:[{stat_energy_from:'sensor.g',stat_cost:refused('energy/info')?null:'sensor.c'}],flow_to:[]}],device_consumption:[{stat_consumption:'sensor.d'}]}),
  'energy/info':()=>({cost_sensors:{'sensor.g':'sensor.c'}}),
  'recorder/get_statistics_metadata':()=>({'sensor.g':metadata(),'sensor.d':metadata(),'sensor.c':metadata('PLN')}),
  'recorder/statistics_during_period':m=>{first??=m.start_time;if(refused('prior')&&m.start_time!==first)return Promise.reject(error);
   return empty?{}:Object.fromEntries(m.statistic_ids.map(id=>[id,calendarSeries(m.start_time,m.end_time,[1])]));},
  'ha_tools_email/get_tariff':()=>({status:'ready',revision:1,updated_at:null,profile:null}),
  'ha_tools_email/feature_capabilities':()=>featureCapabilities(admin),
  'ha_tools_email/energy_analysis':()=>structuredClone(analysis),
  ...answers};
 const answer=(type,m)=>refused(type)?Promise.reject(error):Promise.resolve(ok[type](m));
 const deferred=Object.fromEntries(Object.keys(ok).map(type=>[type,m=>{const wait=held?.pass(type);return wait?wait.then(()=>answer(type,m)):answer(type,m);}]));
 const hass=makeHass({timeZone:'UTC',deferred});
 hass.language=language;hass.locale={language,number_format:'language',time_format:'24'};
 hass.user={id:'u1',name:'User',is_admin:admin,is_active:true};
 if(tools)Object.assign(hass,toolsHass());
 hass.connection={connected:true,subscribeMessage:async()=>{if(refused('subscribe'))throw error;return()=>{};}};
 const dom=loadRuntime(),w=dom.window,card=w.document.createElement('ha-smart-reports');
 card._refreshThrottleMs=1e9;card._now=()=>new Date(FIXED_NOW);
 card.setConfig({type:'custom:ha-smart-reports',...config});w.document.body.append(card);card.hass=hass;await settle();
 if(calendar){card.shadowRoot.querySelector('[data-smart-analysis="calendar"]').click();await settle();}
 const small=card.shadowRoot.querySelector('[data-smart-button] [data-hat-open]');
 return {card,hass,w,status:card._energyViewState.status,small,
  text:small&&['tile','button'].includes(config.variant)?visible(small):visible(card.shadowRoot.getElementById('content')),
  tip:small?`${small.getAttribute('title')||''} ${small.getAttribute('aria-description')||''}`:''};
}
const using=async(options,check)=>{const view=await mount(options);try{await check(view);}finally{view.w.close();}};

const ENERGY=['energy/get_prefs','energy/info','recorder/get_statistics_metadata','recorder/statistics_during_period'];
const EACH=[...ENERGY.map(type=>[type,[type]]),['all of them',[...ENERGY,'ha_tools_email/get_tariff','ha_tools_email/feature_capabilities','ha_tools_email/energy_analysis','subscribe']]];

test('control: with access the same card shows energy and cost in every size',async()=>{
 for(const variant of ['full','compact','tile','button'])await using({config:{variant}},({text})=>assert.match(text,NUMBER,`${variant}: ${text}`));
});
for(const language of ['en','pl'])for(const [name,deny] of EACH)test(`full card, ${language}: ${name} refused → what is hidden and whom to ask, no number`,()=>
 using({deny,language,config:{variant:'full'}},({text,status})=>{
  assert.equal(status,'permission_denied');assert.match(text,ASK[language]);assert.doesNotMatch(text,NUMBER);
  assert.match(text,language==='pl'?/Twoje konto nie ma dostępu do danych o energii/:/Your account has no access to the energy data/);
 }));
test('full card with the comparison: the earlier period refused → no number at all',()=>
 using({deny:['prior'],config:{variant:'full',compare_previous_period:true}},({text})=>{assert.match(text,ASK.en);assert.doesNotMatch(text,NUMBER);}));
for(const [language,short] of [['en','No access'],['pl','Brak dostępu']])for(const [name,deny] of EACH)test(`small sizes, ${language}: ${name} refused → "${short}"`,async()=>{
 await using({deny,language,config:{variant:'compact'}},({text,card})=>{
  assert.match(text,ASK[language]);assert.doesNotMatch(text,NUMBER);
  assert.equal(card.shadowRoot.querySelector('[data-smart-cost]'),null,'no cost line');assert.equal(card.shadowRoot.querySelector('[data-smart-comparison]'),null,'no comparison line');
 });
 for(const variant of ['tile','button'])await using({deny,language,config:{variant}},({text,tip})=>{
  assert.ok(text.includes(short),`${variant}: ${text}`);assert.doesNotMatch(text,NUMBER);assert.match(tip,ASK[language],`${variant} tooltip`);
 });
});
test('every refusal code Home Assistant and HA Tools Email use counts as a refusal',async()=>{
 for(const code of ['unauthorized','not_allowed','forbidden',401,403])await using({deny:['recorder/statistics_during_period'],error:{code,message:'x'},config:{variant:'full'}},({status})=>assert.equal(status,'permission_denied',String(code)));
});
test('an administrator is not told to ask an administrator',()=>
 using({admin:true,deny:['recorder/statistics_during_period'],config:{variant:'full'}},({text})=>{assert.match(text,/no access to the energy data/);assert.match(text,/sign in again/);assert.doesNotMatch(text,ASK.en);}));

test('small sizes tell a refusal, a failed read and missing data apart',async()=>{
 for(const variant of ['tile','button','compact']){
  const texts=[];
  for(const options of [{deny:['recorder/statistics_during_period']},{deny:['recorder/statistics_during_period'],error:{code:'home_assistant_error',message:'boom'}},{empty:true}])
   await using({...options,config:{variant}},({text})=>{assert.doesNotMatch(text,NUMBER);texts.push(text);});
  assert.equal(new Set(texts).size,3,`${variant}: ${texts.join(' | ')}`);
  assert.match(texts[1],/Couldn’t load/,variant);assert.match(texts[2],/No data/,variant);
 }
});

test('no energy could be read, but the cost statistic holds zeros → no "0.00 PLN", the cost is unavailable',async()=>{
 for(const [language,unavailable] of [['en','Cost unavailable'],['pl','Koszt niedostępny']])await using({language,
  config:{variant:'full',...explicitConfig({energy_total_statistics:['sensor.a','sensor.b'],energy_cost_statistics:['sensor.c']})},
  answers:{'recorder/get_statistics_metadata':()=>({'sensor.a':metadata(),'sensor.c':metadata('PLN')}),
   'recorder/statistics_during_period':m=>({'sensor.c':calendarSeries(m.start_time,m.end_time,[0])})}},({card,status})=>{
   assert.equal(status,'partial');const summary=visible(card.shadowRoot.querySelector('.summary'));
   assert.doesNotMatch(summary,/0[.,]00/,summary);assert.ok(summary.includes(unavailable),summary);
  });
});
test('saved costs that could not be looked up are reported as such, not as "not selected"',()=>
 using({deny:['energy/info'],error:{code:'home_assistant_error',message:'boom'},config:{variant:'full'}},({text,card})=>{
  assert.equal(card._energyViewState.status,'ready');assert.match(text,/Couldn’t check the saved costs/);assert.doesNotMatch(text,/No saved costs are selected|No recorded cost source/);
 }));

const TARIFF={variant:'full',energy_cost_mode:'configured_tariff'};
test('shared tariff refused → named as a refusal, no cost; a failed read keeps its own message',async()=>{
 for(const language of ['en','pl'])await using({deny:['ha_tools_email/get_tariff'],language,config:TARIFF},({text})=>{
  assert.match(text,ASK[language]);assert.match(text,language==='pl'?/nie ma dostępu do wspólnej taryfy/:/no access to the shared tariff/);assert.doesNotMatch(text,/[\d.,]+\s*(PLN|zł)/);
 });
 await using({deny:['ha_tools_email/get_tariff'],error:{code:'home_assistant_error',message:'boom'},config:TARIFF},({text})=>{assert.match(text,/shared tariff could not be confirmed/);assert.doesNotMatch(text,ASK.en);});
});

for(const [name,options] of [['capabilities refused',{deny:['ha_tools_email/feature_capabilities']}],['report refused',{deny:['ha_tools_email/energy_analysis']}],['updates refused',{deny:['subscribe']}],
 ['administrator turned reading off',{answers:{'ha_tools_email/feature_capabilities':()=>{const v=featureCapabilities(false);v.capabilities.energy_analysis.read=false;return v;}}}]])
 test(`calendar, ${name} → a refusal with whom to ask, no number`,async()=>{
  for(const language of ['en','pl'])await using({...options,language,calendar:true,config:{variant:'full'}},({text})=>{
   assert.match(text,ASK[language]);assert.match(text,language==='pl'?/nie ma dostępu do raportu kalendarzowego/:/no access to the calendar report/);assert.doesNotMatch(text,NUMBER);
  });
 });
test('control: with access the calendar report shows its numbers',()=>
 using({calendar:true,config:{variant:'full'}},({text})=>assert.match(text,/240[.,]0 kWh/)));
test('calendar: a failed read is not called a refusal',()=>
 using({deny:['ha_tools_email/energy_analysis'],error:{code:'home_assistant_error',message:'boom'},calendar:true,config:{variant:'full'}},({text})=>{assert.match(text,/Couldn’t load the calendar report/);assert.doesNotMatch(text,ASK.en);}));

// Without HA Tools Email the calendar stays unavailable however long the user waits.
const CALENDAR_HINT={en:'The calendar report is unavailable. Open the report and choose Selected statistics.',pl:'Raport kalendarzowy jest niedostępny. Otwórz raport i wybierz „Wybrane statystyki”.'};
const RETRY={en:'Try again in a moment.',pl:'Spróbuj ponownie za chwilę.'};
const NO_BACKEND=Object.fromEntries(['feature_capabilities','energy_analysis'].map(name=>['ha_tools_email/'+name,()=>{throw {code:'unknown_command',message:'Unknown command.'};}]));
for(const language of ['en','pl'])for(const variant of ['compact','tile'])test(`calendar without HA Tools Email, ${variant}, ${language}: the hint leads back to a working report`,()=>
 using({language,config:{variant},answers:NO_BACKEND},async({card,w})=>{
  const small=()=>card.shadowRoot.querySelector('[data-smart-button] [data-hat-open]');
  const shown=()=>variant==='tile'?`${visible(small())} ${small().getAttribute('title')||''}`:visible(card.shadowRoot.getElementById('content'));
  const choose=async key=>{
   (variant==='tile'?small():card.shadowRoot.querySelector('[data-smart-open]')).click();await settle();
   const dialog=w.document.querySelector('ha-tools-full-card-dialog-v1'),button=dialog.card.shadowRoot.querySelector(`[data-smart-analysis="${key}"]`);
   assert.equal(button.textContent,key==='recorded'?(language==='pl'?'Wybrane statystyki':'Selected statistics'):(language==='pl'?'Kalendarz · Energia HA':'Calendar · HA Energy'));
   button.click();await settle();dialog.close();await settle();
  };
  assert.match(shown(),NUMBER);
  await choose('calendar');
  assert.ok(shown().includes(CALENDAR_HINT[language]),shown());assert.ok(!shown().includes(RETRY[language]),shown());assert.doesNotMatch(shown(),NUMBER);
  await choose('recorded');
  assert.match(shown(),NUMBER);assert.ok(!shown().includes(CALENDAR_HINT[language]),shown());
 }));
test('a failed read of the selected statistics still says to try again',async()=>{
 for(const language of ['en','pl'])for(const variant of ['compact','tile'])await using({language,config:{variant},deny:['recorder/statistics_during_period'],error:{code:'home_assistant_error',message:'boom'}},({text,tip})=>{
  const all=`${text} ${tip}`;assert.ok(all.includes(RETRY[language]),all);assert.ok(!all.includes(CALENDAR_HINT[language]),all);
 });
});

// HA Tools Email keeps today's energy, cost and tariff as entities. In Compact and Tile they never stand in for a
// refused report. A Button with these entities reads no report, so it keeps showing what HA shares with the account.
function toolsHass(kwh='14.2',cost='7.10'){
 const entities={},states={};
 for(const [key,state,attributes] of [['energy_today',kwh,{unit_of_measurement:'kWh'}],['energy_today_cost',cost,{unit_of_measurement:'PLN'}],['energy_zone','night',{label:'Noc',classification:'cheap'}]]){
  const id='sensor.ha_tools_'+key;entities[id]={entity_id:id,platform:'ha_tools_email',translation_key:key};states[id]={entity_id:id,state,attributes};
 }
 return {entities,states};
}
const SIZES=['compact','tile','button'];
const TODAY=/14[.,]2[\d]*\s*kWh/;
const SHORT={en:'No access',pl:'Brak dostępu'};
const WHAT={calendar:{en:/no access to the calendar report/,pl:/nie ma dostępu do raportu kalendarzowego/},recorded:{en:/no access to the energy data/,pl:/nie ma dostępu do danych o energii/}};
function read(view,variant){
 const root=view.card.shadowRoot,small=variant==='compact'?null:root.querySelector('[data-smart-button] [data-hat-open]');
 const node=small||root.getElementById('content');
 const tip=small?`${small.getAttribute('title')||''} | ${small.getAttribute('aria-description')||''}`:[...node.querySelectorAll('[title]')].map(e=>e.title).join(' ');
 return {text:visible(node),tip,label:small?.getAttribute('aria-label')||''};
}
async function inDialog(view,variant,mode){
 const root=view.card.shadowRoot;
 root.querySelector(variant==='compact'?'[data-smart-open]':'[data-hat-open]').click();await settle();
 const dialog=view.w.document.querySelector('ha-tools-full-card-dialog-v1');
 if(mode){dialog.card.shadowRoot.querySelector(`[data-smart-analysis="${mode}"]`).click();await settle();}
 const shown=visible(dialog.card.shadowRoot.getElementById('content'));
 dialog.close();await settle();
 return shown;
}
async function changeStates(view){view.card.hass={...view.hass,...toolsHass('15.9','8.20')};await settle();}
function assertDenied(view,variant,language,kind){
 const {text,tip,label}=read(view,variant),all=`${text} | ${tip} | ${label}`;
 assert.doesNotMatch(all,NUMBER,`${variant}: ${all}`);
 if(variant==='compact'){assert.match(text,WHAT[kind][language]);assert.match(text,ASK[language]);return;}
 assert.ok(text.includes(SHORT[language]),`${variant}: ${text}`);
 const small=view.card.shadowRoot.querySelector('[data-hat-open]');
 for(const name of ['title','aria-description']){assert.match(small.getAttribute(name)||'',WHAT[kind][language],`${variant} ${name}`);assert.match(small.getAttribute(name)||'',ASK[language]);}
}
const OWN=['compact','tile'];
for(const language of ['en','pl'])for(const variant of OWN)test(`HA Tools Email entities, ${variant}, ${language}: a refused calendar report hides today's values until another report is chosen`,()=>
 using({tools:true,language,config:{variant},deny:['ha_tools_email/energy_analysis']},async view=>{
  await inDialog(view,variant,'calendar');assertDenied(view,variant,language,'calendar');
  await changeStates(view);assertDenied(view,variant,language,'calendar');
  await inDialog(view,variant,'recorded');
  const {text,tip}=read(view,variant);assert.match(`${text} ${tip}`,NUMBER,`${variant}: ${text}`);assert.ok(!text.includes(SHORT[language]),text);assert.doesNotMatch(`${text} ${tip}`,ASK[language]);
 }));
for(const language of ['en','pl'])for(const variant of OWN)test(`HA Tools Email entities, ${variant}, ${language}: refused saved history hides today's values until access returns`,async()=>{
 const deny=['recorder/statistics_during_period'];
 await using({tools:true,language,config:{variant},deny},async view=>{
  assertDenied(view,variant,language,'recorded');
  await changeStates(view);assertDenied(view,variant,language,'recorded');
  deny.length=0;
  view.card._scheduleRefresh(true);await settle();
  const {text,tip}=read(view,variant);assert.match(`${text} ${tip}`,NUMBER,`${variant}: ${text}`);assert.doesNotMatch(`${text} ${tip}`,ASK[language]);
 });
});
for(const language of ['en','pl'])for(const [kind,command,mode] of [['calendar','ha_tools_email/energy_analysis','calendar'],['recorded','recorder/statistics_during_period']])
 test(`HA Tools Email entities, button, ${language}: a refused ${kind} report is shown in the window; the button keeps the entity values only`,()=>
  using({tools:true,language,config:{variant:'button'},deny:[command]},async view=>{
   const before=read(view,'button');assert.match(before.text,TODAY);
   const report=await inDialog(view,'button',mode);
   assert.match(report,WHAT[kind][language]);assert.match(report,ASK[language]);
   assert.deepEqual(read(view,'button'),before,'nothing from the refused report reaches the button or its tooltip');
   await changeStates(view);
   const {text,tip,label}=read(view,'button'),all=`${text} | ${tip} | ${label}`;
   assert.match(text,/15[.,]9[\d]*\s*kWh/);assert.ok(!all.includes(SHORT[language]),all);assert.doesNotMatch(all,WHAT[kind][language]);
  }));
for(const language of ['en','pl'])test(`control, ${language}: a button without entities still says it has no access`,async()=>{
 await using({language,config:{variant:'button'},deny:['recorder/statistics_during_period']},async view=>{assertDenied(view,'button',language,'recorded');});
});
for(const variant of SIZES)test(`HA Tools Email entities, ${variant}: without a refusal today's values stay, also with no data and a failed read`,async()=>{
 for(const options of [{empty:true},{deny:['recorder/statistics_during_period'],error:{code:'home_assistant_error',message:'boom'}}])
  await using({...options,tools:true,config:{variant}},async view=>{
   const shown=()=>{const {text,tip}=read(view,variant);return `${text} ${tip}`;};
   assert.match(shown(),TODAY);
   await inDialog(view,variant);assert.match(shown(),TODAY);assert.doesNotMatch(shown(),ASK.en);
   await changeStates(view);assert.match(shown(),/15[.,]9[\d]*\s*kWh/);
  });
});

// While a refused report is read again the small card keeps the refusal: every frame it draws, not only the last one.
function holder(){let wait=null,open,only;const calls=[];return {calls,
 pass:type=>{if(!wait||only&&type!==only)return null;calls.push(type);return wait;},
 hold(type){calls.length=0;only=type;wait=new Promise(done=>open=done);},release(){wait=null;open();}};}
function record(view,variant){
 const frames=[],observer=new view.w.MutationObserver(()=>frames.push(read(view,variant)));
 observer.observe(view.card.shadowRoot,{subtree:true,childList:true,attributes:true,characterData:true});
 return frames;
}
const REPORTS={calendar:'ha_tools_email/energy_analysis',recorded:'recorder/statistics_during_period'};
const showsRefusal=frame=>/No access|no access|Brak dostępu|nie ma dostępu/.test(`${frame.text} ${frame.tip}`);
// Starts a new read of the current report with changed entity states; hours move the clock past full hours.
async function reread(view,held,{hours=0,kwh='15.9',user,language}={}){
 held.hold();
 view.card._refreshThrottleMs=0;view.card._now=()=>new Date(Date.parse(FIXED_NOW)+hours*3600e3);
 view.card.hass={...view.hass,...toolsHass(kwh,'8.20'),...(user?{user:{...view.hass.user,id:user}}:{}),...(language?{language,locale:{...view.hass.locale,language}}:{})};
 await settle();
}
async function answered(view,held){held.release();await settle();view.card._refreshThrottleMs=1e9;}
async function refusedView(kind,variant,options,check){
 const held=holder(),deny=[REPORTS[kind]],error={code:'unauthorized',message:'Unauthorized'};
 await using({tools:true,config:{variant},deny,error,held,...options},async view=>{
  if(kind==='calendar')await inDialog(view,variant,'calendar');
  assertDenied(view,variant,options.language||'en',kind);
  await check({view,held,deny,error});
 });
}
for(const language of ['en','pl'])for(const variant of OWN)for(const kind of ['calendar','recorded'])test(`${variant}, ${language}: a refused ${kind} report stays refused in every frame of later reads`,()=>
 refusedView(kind,variant,{language},async({view,held})=>{
  const settled=read(view,variant),frames=record(view,variant);
  for(const round of [1,2,3]){
   await reread(view,held,{hours:kind==='recorded'?round:0,kwh:`15.${round}`});
   assert.ok(held.calls.length>0,`round ${round}: a read is in flight`);
   assert.deepEqual(read(view,variant),settled,`round ${round}, in flight`);
   await answered(view,held);
   assert.deepEqual(read(view,variant),settled,`round ${round}, answered`);
  }
  for(const frame of frames)assert.deepEqual(frame,settled);
 }));
for(const variant of OWN)for(const kind of ['calendar','recorded'])test(`${variant}: values come back after a refused ${kind} report when the next read is allowed, empty or fails`,async()=>{
 for(const [name,options,change] of [['allowed',{},({deny})=>{deny.length=0;}],['no data',{empty:true},({deny})=>{deny.length=0;}],['failed',{},({error})=>{error.code='home_assistant_error';error.message='boom';}]]){
  if(kind==='calendar'&&name==='no data')continue;
  await refusedView(kind,variant,options,async state=>{
   const {view,held}=state;change(state);
   await reread(view,held,{hours:1});await answered(view,held);
   const {text,tip}=read(view,variant);assert.match(`${text} ${tip}`,NUMBER,`${name}: ${text}`);assert.ok(!showsRefusal({text,tip}),`${name}: ${text} ${tip}`);
  });
 }
});
for(const variant of OWN)test(`${variant}: another account does not inherit a refusal, and keeps its own`,()=>
 refusedView('recorded',variant,{},async({view,held,deny})=>{
  deny.length=0;const frames=record(view,variant);
  await reread(view,held,{user:'u2'});
  assert.ok(!showsRefusal(read(view,variant)),read(view,variant).text);
  for(const frame of frames)assert.ok(!showsRefusal(frame),frame.text);
  deny.push(REPORTS.recorded);await answered(view,held);view.card._scheduleRefresh(true);await settle();
  assertDenied(view,variant,'en','recorded');
  await reread(view,held,{user:'u2',hours:2});assertDenied(view,variant,'en','recorded');await answered(view,held);
 }));
for(const variant of OWN)for(const [from,to] of [['calendar','recorded'],['recorded','calendar']])test(`${variant}: choosing the ${to} report does not inherit the refusal of the ${from} one`,()=>
 refusedView(from,variant,{},async({view,held})=>{
  held.hold(REPORTS[to]);const frames=record(view,variant);
  await inDialog(view,variant,to);
  assert.ok(held.calls.length>0,'the new report is being read');
  assert.ok(!showsRefusal(read(view,variant)),read(view,variant).text);
  await answered(view,held);
  const {text,tip}=read(view,variant);assert.match(`${text} ${tip}`,NUMBER,text);assert.ok(!showsRefusal({text,tip}),text);
  for(const frame of frames)assert.ok(!showsRefusal(frame),frame.text);
 }));
for(const variant of OWN)for(const kind of ['calendar','recorded'])test(`${variant}: a language change during a read keeps the ${kind} refusal in the new language`,()=>
 refusedView(kind,variant,{},async({view,held})=>{
  const frames=record(view,variant);
  await reread(view,held,{hours:1,language:'pl'});
  assertDenied(view,variant,'pl',kind);
  for(const frame of frames){assert.ok(showsRefusal(frame),frame.text);assert.doesNotMatch(`${frame.text} ${frame.tip}`,NUMBER);}
  await answered(view,held);assertDenied(view,variant,'pl',kind);
 }));
test('control: a button without entities shows its next read as loading, as before',async()=>{
 const held=holder();
 await using({config:{variant:'button'},deny:[REPORTS.recorded],held},async view=>{
  held.hold();view.card._now=()=>new Date(Date.parse(FIXED_NOW)+3600e3);view.card._scheduleRefresh(true);await settle();
  assert.ok(held.calls.length>0);assert.match(read(view,'button').text,/Loading…/);
  held.release();await settle();assertDenied(view,'button','en','recorded');
 });
});
