'use strict';
// Render of cards configured without `variant` (the earlier layout), used to
// prove a release leaves them unchanged. `node tests/helpers/no-variant-render.cjs
// <card.js> <out.json>` writes the golden file from a given card source.
const fs=require('node:fs');
const {loadRuntime,makeHass,metadata,calendarSeries,explicitConfig,delay,FIXED_NOW}=require('./smart-reports-harness.cjs');

const series=(start,end)=>calendarSeries(start,end,Array(Math.ceil((Date.parse(end)-Date.parse(start))/3600000)).fill(0.5));
function readyHass({admin=true,language='en'}={}){
 const hass=makeHass({timeZone:'UTC',metadataById:{'sensor.grid_import':metadata()},deferred:{'recorder/statistics_during_period':m=>({'sensor.grid_import':series(m.start_time,m.end_time)})}});
 hass.language=language;hass.locale={language,number_format:'language',time_format:'24'};
 hass.user={id:admin?'admin':'household',name:admin?'Admin':'Household',is_admin:admin,is_active:true};
 hass.connection={connected:true};
 return hass;
}
const SCENARIOS=[
 ['admin, explicit statistics, English',{...explicitConfig({currency:'PLN',energy_price:1.2})},()=>readyHass()],
 ['household, explicit statistics, Polish',{...explicitConfig({currency:'PLN',energy_price:1.2})},()=>readyHass({admin:false,language:'pl'})],
 ['admin, Energy dashboard not configured',{},()=>{const h=readyHass();h.callWS=function(m){this.calls.push(structuredClone(m));if(m.type==='energy/get_prefs')return Promise.resolve(null);if(m.type==='energy/info')return Promise.resolve({cost_sensors:{}});return Promise.reject({code:'unknown_command'});}.bind(h);return h;}],
 ['admin, own title, no help, no support, System first',{...explicitConfig(),title:'Raporty',show_help:false,show_support:false,default_tab:'system'},()=>readyHass()],
 ['admin, legacy compact: true',{...explicitConfig({currency:'PLN',energy_price:1.2}),compact:true},()=>readyHass()],
 ['household, legacy compact: true, Polish',{...explicitConfig({currency:'PLN',energy_price:1.2}),compact:true},()=>readyHass({admin:false,language:'pl'})],
];
const clean=html=>html.replace(/\s+/g,' ');
async function renderNoVariant(sourcePath){
 const out=[];
 for(const [name,config,makeH] of SCENARIOS){
  const dom=loadRuntime(sourcePath),w=dom.window;
  try{
   const card=w.document.createElement('ha-smart-reports');card._refreshThrottleMs=1000000;card._now=()=>new Date(FIXED_NOW);
   card.setConfig({type:'custom:ha-smart-reports',...config});w.document.body.append(card);card.hass=makeH();
   for(let i=0;i<60;i++){await delay(5);const s=card._energyViewState?.status;if(s&&s!=='loading'&&s!=='idle')break;}
   await delay(20);
   const version=w.customElements.get('ha-smart-reports').version;
   out.push({name,grid:JSON.parse(JSON.stringify(card.getGridOptions())),size:card.getCardSize(),
    html:clean(card.shadowRoot.innerHTML).split(version).join('<version>')});
  }finally{w.close();}
 }
 return out;
}
module.exports={renderNoVariant,SCENARIOS};
if(require.main===module){
 renderNoVariant(require('node:path').resolve(process.argv[2])).then(r=>{fs.writeFileSync(process.argv[3],JSON.stringify(r,null,1)+'\n');console.log(r.map(x=>[x.name,x.html.length]));});
}
