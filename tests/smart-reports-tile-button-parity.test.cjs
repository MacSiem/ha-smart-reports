'use strict';
// 4.4.1: the tile is drawn by the shared layout module exactly like the button
// (Bubble Card button metrics). jsdom does not cascade shadow styles, so the
// test resolves each element's declarations from the card's own style sheets
// (top-level rules, specificity, then source order).
const test=require('node:test'),assert=require('node:assert/strict');
const {loadRuntime,makeHass,explicitConfig,metadata,calendarSeries,delay}=require('./helpers/smart-reports-harness.cjs');

function entities({classification='mixed',label='cała doba',kwh='4.5',cost='4.94'}={}){
 const rows=[
  ['sensor.ha_tools_energy_today','energy_today',kwh,{unit_of_measurement:'kWh'}],
  ['sensor.ha_tools_energy_today_cost','energy_today_cost',cost,{unit_of_measurement:'PLN'}],
  ['sensor.ha_tools_energy_zone','energy_zone',classification,{label,classification}],
 ];
 const ent={},states={};
 for(const [id,key,state,attributes] of rows){ent[id]={entity_id:id,platform:'ha_tools_email',translation_key:key};states[id]={entity_id:id,state,attributes};}
 return {entities:ent,states};
}
function household(opts={}){
 const tools=entities(opts),hass=makeHass({states:tools.states});
 hass.entities=tools.entities;hass.language='pl';hass.locale={language:'pl',number_format:'language',time_format:'24'};
 hass.user={id:'household',name:'Household',is_admin:false,is_active:true};hass.connection={connected:true};
 return hass;
}
function mount(w,config,hass){const card=w.document.createElement('ha-smart-reports');card._refreshThrottleMs=1000000;card.setConfig({type:'custom:ha-smart-reports',...config});w.document.body.append(card);card.hass=hass;return card;}

// Top-level rules only; @container and @media blocks are checked separately.
function rulesOf(root){
 const out=[];let order=0;
 for(const style of root.querySelectorAll('style')){
  const css=style.textContent.replace(/\/\*[\s\S]*?\*\//g,'');let depth=0,start=0,head='';
  for(let i=0;i<css.length;i++){
   const ch=css[i];
   if(ch==='{'){if(depth===0){head=css.slice(start,i).trim();start=i+1;}depth++;}
   else if(ch==='}'){depth--;if(depth===0){const body=css.slice(start,i);start=i+1;if(!head.startsWith('@'))out.push({head,body,order:order++});}}
  }
 }
 return out;
}
const specificity=sel=>{const s=sel.replace(/::?[a-z-]+\([^)]*\)/g,m=>m.startsWith('::')?'':':x');const ids=(s.match(/#/g)||[]).length,cls=(s.match(/\.[\w-]+|\[[^\]]+\]|:(?!:)[\w-]+/g)||[]).length,types=(s.replace(/\.[\w-]+|\[[^\]]+\]|:[\w-]+|#[\w-]+/g,' ').match(/(^|[\s>+~])[a-z][\w-]*/gi)||[]).length;return ids*10000+cls*100+types;};
function resolved(el,rules){
 const hits=[];
 for(const r of rules)for(const sel of r.head.split(',').map(s=>s.trim()).filter(Boolean)){
  // The report scaffold behind the tile carries *{box-sizing:border-box}; none of these parts sets a size it would change.
  if(sel.startsWith(':host')||sel==='*')continue;let ok=false;try{ok=el.matches(sel);}catch(_){ok=false;}
  if(ok)hits.push({spec:specificity(sel),order:r.order,body:r.body});
 }
 hits.sort((a,b)=>a.spec-b.spec||a.order-b.order);const out={};
 for(const h of hits)for(const decl of h.body.split(';')){const k=decl.indexOf(':');if(k<0)continue;const prop=decl.slice(0,k).trim(),value=decl.slice(k+1).trim();if(prop)out[prop]=value;}
 return out;
}
const PARTS=['.hat-l','.hat-l-main','.hat-l-icon','.hat-l-text','.hat-l-name','.hat-l-line','.hat-l-value'];

test('tile renders through the shared module with the button metrics: icon, radius, name and state font, shadow',async()=>{
 const dom=loadRuntime(),w=dom.window;try{
  for(const [opts,state] of [[{},'ok'],[{classification:'expensive',label:'Szczyt'},'warn']]){
   const hass=household(opts);
   const button=mount(w,{variant:'button'},hass),tile=mount(w,{variant:'tile'},hass);await delay(30);
   const b=button.shadowRoot,t=tile.shadowRoot;
   assert.equal(t.querySelector('[data-smart-simple="tile"]'),null,'no SR-specific tile markup');
   assert.ok(t.querySelector('.hat-l[data-variant="tile"]'),'the module draws the tile');
   assert.equal(t.querySelector('.hat-l').dataset.state,state);assert.equal(b.querySelector('.hat-l').dataset.state,state);
   const br=rulesOf(b),tr=rulesOf(t);
   for(const part of PARTS){
    const be=b.querySelector(part),te=t.querySelector(part);assert.ok(be&&te,part);
    const bv=resolved(be,br),tv=resolved(te,tr);
    // The module sizes the button to its pill height; the tile fills its Sections row (also 56 px).
    if(part==='.hat-l'){delete bv['block-size'];delete tv['block-size'];}
    assert.deepEqual(tv,bv,`${part} resolves to the button's declarations (${state})`);
   }
   const icon=resolved(t.querySelector('.hat-l-icon'),tr),name=resolved(t.querySelector('.hat-l-name'),tr),line=resolved(t.querySelector('.hat-l-line'),tr),box=resolved(t.querySelector('.hat-l'),tr);
   assert.equal(icon['inline-size'],'42px');assert.equal(icon['block-size'],'42px');assert.equal(icon['border-radius'],'50%');assert.equal(icon['--mdc-icon-size'],'24px');
   assert.equal(icon.color,'var(--hat-l-glyph)');assert.equal(icon.background,'var(--hat-l-icon-bg)');
   assert.deepEqual([name['font-size'],name['line-height'],name['font-weight']],['13px','18px','600']);
   assert.deepEqual([line['font-size'],line['line-height'],line.opacity],['12px','18px','0.7']);
   assert.equal(box['box-shadow'],'var(--hat-l-shadow)');assert.match(box['--hat-l-shadow'],/--bubble-button-box-shadow/);
   assert.equal(box['border-radius'],'var(--hat-l-radius)');
   if(state==='warn')assert.equal(box['--hat-l-glyph'],'var(--hat-l-accent)','warn colours the glyph');
   assert.equal(t.querySelector('.hat-l-name').textContent,b.querySelector('.hat-l-name').textContent);
   button.remove();tile.remove();
  }
 }finally{w.close();}
});

test('tile hides the report scaffold like the button and keeps the narrow kWh-only value without an ellipsis',async()=>{
 const dom=loadRuntime(),w=dom.window;try{
  const tile=mount(w,{variant:'tile'},household());await delay(30);const t=tile.shadowRoot;
  assert.equal(tile.getAttribute('data-smart-size'),'tile');
  const css=[...t.querySelectorAll('style')].map(s=>s.textContent).join('\n');
  assert.match(css,/:host\(\[data-smart-size=tile\]\) ha-card\.card\{display:none!important\}/);
  // The hidden report scaffold sets its own font on the host; the module surface uses the dashboard font like the button.
  assert.match(css,/:host\(\[data-smart-size=button\]\),:host\(\[data-smart-size=tile\]\)\{[^}]*font-family:inherit/);
  assert.match(css,/@container \(max-width:140px\)\{[^}]*\.hat-l\[data-variant=tile\] \[data-smart-rest\][^{]*\{display:none\}\}/);
  const value=t.querySelector('.hat-l-value');
  assert.equal(value.textContent,'4,5 kWh · 4,94 zł');assert.equal(value.firstChild.textContent,'4,5 kWh');
  assert.equal(value.querySelector('[data-smart-rest]').textContent,' · 4,94 zł');
  const open=t.querySelector('[data-hat-open]');assert.ok(open.hasAttribute('data-smart-open'),'the tile target is the report opener');
  assert.match(open.title,/^Dzisiaj: 4,5 kWh · 4,94 zł/);
 }finally{w.close();}
});

test('tile with its own analysis shows the own total through the module; the period stays in the tooltip',async()=>{
 const dom=loadRuntime(),w=dom.window;try{
  const hass=makeHass({timeZone:'UTC',metadataById:{'sensor.grid_import':metadata()},deferred:{'recorder/statistics_during_period':m=>({'sensor.grid_import':calendarSeries(m.start_time,m.end_time,Array(Math.ceil((Date.parse(m.end_time)-Date.parse(m.start_time))/3600000)).fill(1))})}});
  hass.connection={connected:true};
  const tile=mount(w,{variant:'tile',...explicitConfig({currency:'PLN',energy_price:2})},hass);
  for(let i=0;i<40;i++){await delay(5);const s=tile._energyViewState?.status;if(s&&s!=='loading'&&s!=='idle')break;}await delay(20);
  const t=tile.shadowRoot;assert.equal(t.querySelector('.hat-l-name').textContent,'Smart Reports');
  assert.match(t.querySelector('.hat-l-value').textContent,/^[\d.,]+ kWh · ≈ /);
  assert.equal(t.querySelector('.hat-l-secondary'),null,'the period is not a visible line');
  assert.match(t.querySelector('[data-hat-open]').title,/^7 days: /);
 }finally{w.close();}
});
