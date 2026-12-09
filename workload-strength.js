/* Private bilateral strength log; read full-screen strength directly, never duplicate it. */
(function(){
'use strict';
const TESTS=[
 {key:'er',label:'ER — arm at side',index:2,guide:'Elbow at side, elbow flexed 90°, forearm neutral. Stabilize upper arm; identical wrist placement.'},
 {key:'ir',label:'IR — arm at side',index:0,guide:'Same position and lever arm as ER; resist inward rotation.'},
 {key:'scaption',label:'Scaption — thumb up (90°)',index:4,guide:'Raise in scapular plane, thumb up; keep trunk still.'},
 {key:'lateral',label:'Lateral raise — 90°',index:null,guide:'Arm out to side, standardized angle and wrist placement; no shrug or trunk lean.'},
 {key:'t',label:'Prone T',index:6,guide:'Prone, arm at 90° abduction; thumb up; no trunk rotation.'},
 {key:'y',label:'Prone Y (optional)',index:8,guide:'Prone, arm at approximately 120–135°; thumb up, no lumbar substitution.'},
 {key:'grip',label:'Grip strength (optional)',index:null,guide:'Handgrip dynamometer, seated with elbow at 90°, same handle setting.'}
];
const UNITS=['','N','kgf','lbf'],factor={N:1,kgf:9.80665,lbf:4.4482216152605};
const force=v=>v===null||typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<=10000;
const validDate=d=>typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d+'T12:00:00Z'))&&new Date(d+'T12:00:00Z').toISOString().slice(0,10)===d;
const validPair=(v,n,u)=>Array.isArray(v)&&v.length===n&&v.every(force)&&UNITS.includes(u)&&(u!==''||v.every(x=>x===null));
function validRecord(d,id){return !!d&&validDate(id)&&d.date===id&&Number.isInteger(d.revision)&&d.revision>=1&&validPair(d.values,12,d.unit)&&validPair(d.grip,2,d.gripUnit)&&typeof d.title==='string'&&d.title.length<=120;}
function blank(date){return {date,title:'',values:Array(12).fill(null),unit:'lbf',grip:[null,null],gripUnit:'lbf',revision:0};}
function reading(v,unit,to){return typeof v==='number'&&force(v)&&factor[unit]&&factor[to]?(unit===to?v:v*factor[unit]/factor[to]):null;}
function series(workload,mobility,key,to='lbf'){
 const idx=TESTS.findIndex(t=>t.key===key),t=TESTS[idx];if(!t||!factor[to])return [];
 const out=[];
 function add(d,source,pair,u,id){
  const left=reading(pair[0],u,to),right=reading(pair[1],u,to);
  if(left!==null||right!==null)out.push({date:d.date,title:d.title||'',source,id,left,right});
 }
 for(const d of workload)if(validRecord(d,d.date))add(d,'Workload',key==='grip'?d.grip:d.values.slice(idx*2,idx*2+2),key==='grip'?d.gripUnit:d.unit,'workload_'+d.date);
 for(const d of mobility){
  if(!['standard-v2','standard-v3','standard-v4'].includes(d.templateId)||!validDate(d.date))continue;
  if(key==='grip'){if(Array.isArray(d.grip))add(d,'Mobility',d.grip,d.gripUnit,d.templateId+'_'+d.date);}
  else if(t.index!==null&&Array.isArray(d.strength))add(d,'Mobility',d.strength.slice(t.index,t.index+2),d.forceUnit,d.templateId+'_'+d.date);
 }
 return out.sort((a,b)=>a.date.localeCompare(b.date)||a.id.localeCompare(b.id));
}
const normalizeHand=v=>['R','Right','right','r','RHP'].includes(v)?'R':['L','Left','left','l','LHP'].includes(v)?'L':'';
const COLORS=['#00E5FF','#FF9B32','#A98AFF','#4DFA69','#FF5268','#5295FF','#FFEA36'];
// Empty selection means all; the first click isolates a metric.
function toggleSelection(selected,key){const next=new Set(selected);if(next.has(key))next.delete(key);else next.add(key);return next;}
function pointStats(points,point){
 const valid=points.filter(d=>Number.isFinite(d.value));
 const prior=valid.filter(d=>d.date<point.date).sort((a,b)=>a.date.localeCompare(b.date)||a.id.localeCompare(b.id)).at(-1);
 const average=valid.length?valid.reduce((sum,d)=>sum+d.value,0)/valid.length:null;
 const change=(reference)=>Number.isFinite(point.value)&&Number.isFinite(reference)&&reference!==0?(point.value/reference-1)*100:null;
 return {previous:prior?.value??null,previousDate:prior?.date??null,average,previousChange:change(prior?.value),averageChange:change(average)};
}
function dominantSeries(workload,mobility,hand,unit='lbf'){
 const side=normalizeHand(hand)==='R'?'right':normalizeHand(hand)==='L'?'left':'';
 if(!side)return [];
 return TESTS.map((t,i)=>({...t,color:COLORS[i],points:series(workload,mobility,t.key,unit).map(d=>({...d,value:d[side]}))}));
}
function scoreHistory(workload,mobility,hand,grading){
 if(!normalizeHand(hand)||!grading)return [];
 const records=[...mobility.filter(d=>grading.isStandard(d.templateId)).map(d=>({d,source:'Mobility',id:d.templateId+'_'+d.date})),...workload.filter(d=>validRecord(d,d.date)).map(d=>({d,source:'Workload',id:'workload_'+d.date}))];
 return records.filter(({d})=>grading.STRENGTH_KEYS.some(key=>grading.forceFor(d,key,hand)!==null)).map(({d,source,id})=>({date:d.date,title:d.title||'',source,id,...grading.baselineReport(d,hand,mobility,workload)})).sort((a,b)=>a.date.localeCompare(b.date)||a.id.localeCompare(b.id));
}
const canViewWorkload=(role,linked,id)=>!!id&&(['admin','pitching_coach'].includes(role)||(role==='player_parent'&&linked===id));
const canEditWorkload=role=>['admin','pitching_coach'].includes(role);
// Preserve source-specific test identity when a full screening and a standalone test share a date.
function savedAssessments(workload,mobility,grading){
 const full=mobility.filter(d=>grading?.isStandard(d.templateId)&&TESTS.some(t=>t.index!==null?d.strength?.slice(t.index,t.index+2).some(v=>v!==null):t.key==='grip'&&d.grip?.some(v=>v!==null))).map(d=>{
  const values=Array(12).fill(null);
  for(const [i,t] of TESTS.entries())if(t.index!==null){values[i*2]=d.strength[t.index];values[i*2+1]=d.strength[t.index+1];}
  return {id:d.templateId+'_'+d.date,date:d.date,title:d.title||'',source:'Movement screen',values,unit:d.forceUnit,grip:d.grip||[null,null],gripUnit:d.gripUnit||'',revision:d.revision};
 });
 const quick=workload.map(d=>({...d,id:'workload_'+d.date,source:'Workload'}));
 return [...full,...quick].sort((a,b)=>b.date.localeCompare(a.date)||b.id.localeCompare(a.id));
}
const api={scoreHistory,TESTS,UNITS,validDate,validRecord,blank,reading,series,normalizeHand,dominantSeries,toggleSelection,pointStats,canViewWorkload,canEditWorkload,savedAssessments};
if(typeof module!=='undefined'&&module.exports)module.exports=api;
if(typeof document==='undefined')return;
window.DZ_WORKLOAD_STRENGTH=api;
const $=id=>document.getElementById(id),root=$('dz-workload-strength');if(!root)return;
let state={id:null,nonce:0,loading:false,saving:false,loaded:false,workload:[],mobility:[],draft:null,hand:'',selectedTests:new Set()};
const permitted=(id=state.id)=>window.DZ_AUTHORIZED===true&&!!window.DZ_SESSIONS_DB&&canViewWorkload(window.DZ_ROLE,window.DZ_PARENT_PLAYER_ID,id);
const editable=()=>permitted()&&canEditWorkload(window.DZ_ROLE)&&window.DZ_EDIT_ENABLED===true;
const current=(id,n)=>permitted(id)&&state.id===id&&state.nonce===n;
function localDate(){const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');}
function node(tag,cls,text){const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e;}
function message(t,error=false){$('dz-ws-status').textContent=t;$('dz-ws-status').classList.toggle('cloud-error',error);}
function reset(){state={id:null,nonce:state.nonce+1,loading:false,saving:false,loaded:false,workload:[],mobility:[],draft:null,hand:'',selectedTests:new Set()};root.hidden=true;$('dz-ws-hand').value='';$('dz-ws-hand').disabled=false;$('dz-ws-inputs').replaceChildren();$('dz-ws-chart').replaceChildren();$('dz-ws-history').replaceChildren();$('dz-ws-score-history').replaceChildren();$('dz-ws-title').value='';$('dz-ws-date').value=localDate();$('dz-ws-save').disabled=true;$('dz-ws-family-date').replaceChildren();$('dz-ws-family-controls').hidden=true;$('dz-ws-staff-controls').hidden=true;$('dz-ws-save-row').hidden=true;$('dz-ws-access-label').textContent='';message('');}
function onPlayer(p){reset();if(!p||p.inactive===true||!permitted(p.id))return;state.id=p.id;state.hand=window.DZ_MOVEMENT_SCREENING?.effectiveHand(p)||normalizeHand(p.screeningHand)||normalizeHand(p.throwingHand);$('dz-ws-hand').value=state.hand;$('dz-ws-hand').disabled=!!state.hand;const edit=editable();$('dz-ws-family-controls').hidden=edit;$('dz-ws-staff-controls').hidden=!edit;$('dz-ws-save-row').hidden=!edit;$('dz-ws-access-label').textContent=edit?'ADMIN + PITCHING COACH':'YOUR PROFILE · VIEW ONLY';root.hidden=false;}
const refs=id=>window.DZ_SESSIONS_DB.collection('players').doc(id);
function loadDraft(date){const old=state.workload.find(d=>d.date===date);state.draft=old?{...old,values:old.values.slice(),grip:old.grip.slice()}:blank(date);$('dz-ws-title').value=state.draft.title;$('dz-ws-unit').value=state.draft.unit;renderInputs();}
function renderFamily(){
 const box=$('dz-ws-inputs');box.replaceChildren();
 if(!permitted()||editable()||!state.loaded)return;
 const selected=savedAssessments(state.workload,state.mobility,window.DZ_MOVEMENT_SCREENING).find(d=>d.id===$('dz-ws-family-date').value);
 if(!selected){box.append(node('p','dz-screening-empty','No saved strength assessments yet.'));return;}
 const table=node('table','dz-ws-history-table'),head=node('tr'),thead=node('thead');
 for(const label of ['Exercise','Left','Right'])head.append(node('th','',label));thead.append(head);table.append(thead);
 const body=node('tbody');
 for(const [i,t] of TESTS.entries()){
  const tr=node('tr');tr.append(node('td','',t.label));
  const pair=t.key==='grip'?selected.grip:selected.values.slice(i*2,i*2+2),unit=t.key==='grip'?selected.gripUnit:selected.unit;
  for(const v of pair){const lbs=reading(v,unit,'lbf');tr.append(node('td','',lbs===null?'—':lbs.toFixed(2)+' lbs'));}
  body.append(tr);
 }
 table.append(body);box.append(table);
 const grading=window.DZ_MOVEMENT_SCREENING;
 if(grading&&state.hand&&window.DZ_STRENGTH_RECOMMENDATION_RENDER){
  // Derive the selected assessment from its original stored source, not a fabricated draft.
  const record=selected.source==='Workload'?state.workload.find(d=>'workload_'+d.date===selected.id):state.mobility.find(d=>d.templateId+'_'+d.date===selected.id);
  const latestScreen=state.mobility.filter(v=>v.date<=record.date).slice().sort((a,b)=>a.date.localeCompare(b.date)).at(-1);
  const report=grading.baselineReport(record,state.hand,state.mobility,state.workload);
  const ratio=report.grades[6];const total=node('p','dz-strength-grade dz-ws-draft-score','Strength score: '+(report.scored?report.points+'/'+(2*report.scored):'—')+' · '+report.scored+'/7 graded'+(report.complete?'':' · partial'));total.dataset.total=grading.compositeBand(report);box.append(node('p','dz-screening-help','Throwing-arm ER/IR: '+ratio.detail),total);
  const lateral=grading.forceGrade(grading.forceFor(record,'lateral',state.hand),grading.initialReference(record.date,state.hand,state.mobility,state.workload,['lateral'])[0]??null);
  const rec=node('div','dz-strength-recommendations');window.DZ_STRENGTH_RECOMMENDATION_RENDER(rec,grading.strengthRecommendations(report,grading.hasScreenFlag(latestScreen),[{key:'lateral',grade:lateral}]));box.append(node('h3','dz-strength-rec-heading','Recommended strength drills · selected test'),rec);
 }
}
function populateFamily(){
 const select=$('dz-ws-family-date'),previous=select.value;select.replaceChildren();
 const records=savedAssessments(state.workload,state.mobility,window.DZ_MOVEMENT_SCREENING);
 for(const d of records){const option=node('option','',d.date+' · '+d.source+(d.title?' · '+d.title:''));option.value=d.id;select.append(option);}
 if(records.some(d=>d.id===previous))select.value=previous;select.disabled=!records.length;renderFamily();
}
function renderInputs(){
 if(!editable()){renderFamily();return;}
 const box=$('dz-ws-inputs');box.replaceChildren();const d=state.draft;if(!d)return;
 const grading=window.DZ_MOVEMENT_SCREENING;
 const refs=()=>grading?.initialReference(d.date,state.hand,state.mobility,state.workload.filter(v=>v.date!==d.date).concat(d),TESTS.map(t=>t.key))||[];
 const hints=[];
 const rec=node('div','dz-strength-recommendations dz-ws-recommendations');
 const refreshRecommendations=()=>{if(!grading||!window.DZ_STRENGTH_RECOMMENDATION_RENDER)return;
  const history=state.workload.filter(v=>v.date!==d.date).concat(d);
  const latestScreen=state.mobility.filter(v=>v.date<=d.date).slice().sort((a,b)=>a.date.localeCompare(b.date)).at(-1);
  const report=grading.baselineReport(d,state.hand,state.mobility,history);
  const lateral=grading.forceGrade(grading.forceFor(d,'lateral',state.hand),refs()[3]??null);
  window.DZ_STRENGTH_RECOMMENDATION_RENDER(rec,grading.strengthRecommendations(report,grading.hasScreenFlag(latestScreen),[{key:'lateral',grade:lateral}]));
 };
 const refreshGrades=()=>{if(!grading)return;for(const h of hints){const g=grading.forceGrade(grading.forceFor(d,h.key,state.hand),refs()[h.i]??null);h.hint.textContent=g.detail;h.hint.dataset.total=g.score===2?'pass':g.score===1?'limited':g.score===0?'fail':'partial';h.input.dataset.strengthGrade=g.score===null?'blank':String(g.score);}const g=grading.balanceGrade(grading.forceFor(d,'ir',state.hand),grading.forceFor(d,'er',state.hand));const ratio=box.querySelector('.dz-ws-ratio');if(ratio){ratio.textContent='Throwing-arm ER/IR: '+g.detail;ratio.dataset.total=g.score===2?'pass':g.score===1?'limited':g.score===0?'fail':'partial';}const total=box.querySelector('.dz-ws-draft-score');if(total){const report=grading.baselineReport(d,state.hand,state.mobility,state.workload.filter(v=>v.date!==d.date).concat(d));total.textContent='Strength score: '+(report.scored?report.points+'/'+(2*report.scored):'—')+' · '+report.scored+'/7 graded'+(report.complete?'':' · partial');total.dataset.total=grading.compositeBand(report);}refreshRecommendations();};
 const head=node('div','dz-ws-row dz-ws-head');head.append(node('span','','Exercise'),node('span','',state.hand==='L'?'Left · Throwing arm':state.hand==='R'?'Left · Optional':'Left'),node('span','',state.hand==='R'?'Right · Throwing arm':state.hand==='L'?'Right · Optional':'Right'));box.append(head);
 for(const [i,t] of TESTS.entries()){
  const row=node('div','dz-ws-row'),label=node('label','',t.label+(t.key==='grip'?' · lbs':''));label.title=t.guide;if(window.DZ_SCREENING_INFO_CONTROL)label.append(window.DZ_SCREENING_INFO_CONTROL(t.label,t.guide,null));row.append(label);
  const grip=t.key==='grip',arr=grip?d.grip:d.values,unit=grip?'lbf':d.unit;
  const display=v=>{if(!grip||d.gripUnit==='lbf')return v;const converted=reading(v,d.gripUnit,'lbf');return converted===null?null:Number(converted.toFixed(2));};
  for(let side=0;side<2;side++){
   const index=grip?side:i*2+side,input=node('input','dz-screening-force');input.type='number';input.min='0';input.max='10000';input.step='any';input.inputMode='decimal';input.placeholder='—';input.value=display(arr[index])??'';input.disabled=state.saving||!unit;input.setAttribute('aria-label',t.label+' '+(side?'right':'left')+' ('+unit+')');
   input.addEventListener('change',()=>{if(!editable()||state.saving)return;const v=input.value===''&&!input.validity.badInput?null:input.valueAsNumber;const stored=grip&&v!==null&&d.gripUnit&&d.gripUnit!=='lbf'?reading(v,'lbf',d.gripUnit):v;if(!force(v)||!force(stored)){input.value=display(arr[index])??'';message('Enter a nonnegative force reading.',true);return;}if(grip&&!d.gripUnit)d.gripUnit='lbf';arr[index]=stored;refreshGrades();});const field=node('div','dz-ws-strength-field');field.append(input);if(state.hand===(side?'R':'L')){const hint=node('span','dz-strength-grade');field.append(hint);hints.push({hint,input,key:t.key,i});}row.append(field);
  }box.append(row);
 }
 if(state.hand){box.append(node('div','dz-strength-grade dz-ws-ratio'),node('div','dz-strength-grade dz-ws-draft-score'),node('h3','dz-strength-rec-heading','Recommended strength drills · selected test'),rec);refreshGrades();}
 $('dz-ws-save').disabled=state.saving||!state.loaded;
 for(const id of ['dz-ws-date','dz-ws-title','dz-ws-unit'])$(id).disabled=state.saving||!state.loaded;
}
const svgNS='http://www.w3.org/2000/svg';
function svg(tag,attrs,text){const e=document.createElementNS(svgNS,tag);for(const [k,v] of Object.entries(attrs))e.setAttribute(k,String(v));if(text!==undefined)e.textContent=text;return e;}
function renderScoreHistory(){
 const box=$('dz-ws-score-history');box.replaceChildren();
 const data=scoreHistory(state.workload,state.mobility,state.hand,window.DZ_MOVEMENT_SCREENING);
 if(!state.hand||!data.length){box.append(node('p','dz-screening-empty',state.hand?'No saved strength scores yet.':'Select the throwing arm to display strength scores.'));return;}
 const last=data[data.length-1],summary=node('div','dz-ws-score-summary');
 const strong=node('strong','',last.scored?last.points+'/'+(2*last.scored):'—');
 const band=d=>window.DZ_MOVEMENT_SCREENING.compositeBand(d);
 strong.dataset.total=band(last);
 summary.append(strong,node('span','','Latest strength score · '+last.scored+'/7 graded · '+last.date));box.append(summary);
 const grading=window.DZ_MOVEMENT_SCREENING,latestScreen=state.mobility.filter(v=>v.date<=last.date).slice().sort((a,b)=>a.date.localeCompare(b.date)).at(-1);
 if(grading&&window.DZ_STRENGTH_RECOMMENDATION_RENDER){const latestRec=node('div','dz-strength-recommendations');const record=last.source==='Workload'?state.workload.find(v=>v.date===last.date):state.mobility.find(v=>v.templateId+'_'+v.date===last.id);const extra=record?[{key:'lateral',grade:grading.forceGrade(grading.forceFor(record,'lateral',state.hand),grading.initialReference(last.date,state.hand,state.mobility,state.workload,['lateral'])[0])}]:[];window.DZ_STRENGTH_RECOMMENDATION_RENDER(latestRec,grading.strengthRecommendations(last,grading.hasScreenFlag(latestScreen),extra));box.append(node('h3','dz-strength-rec-heading','Recommended strength drills · latest saved test'),latestRec);}
 const W=720,H=240,x0=48,x1=685,y0=20,y1=190;
 const dates=[...new Set(data.map(d=>d.date))],first=Date.parse(dates[0]+'T12:00:00Z'),lastTime=Date.parse(dates[dates.length-1]+'T12:00:00Z'),range=lastTime-first;
 const X=d=>range?x0+(Date.parse(d.date+'T12:00:00Z')-first)/range*(x1-x0):(x0+x1)/2,Y=v=>y1-v/14*(y1-y0);
 const chart=svg('svg',{viewBox:'0 0 '+W+' '+H,role:'img','aria-label':'Strength score over time, out of fourteen; incomplete assessments shown separately'});
 for(const v of [0,2,4,6,8,10,12,14]){const y=Y(v);chart.append(svg('line',{x1:x0,y1:y,x2:x1,y2:y,stroke:'#37505A'}),svg('text',{x:x0-8,y:y+4,'text-anchor':'end',fill:'#AAC4CB','font-size':11},v));}
 const step=Math.max(1,Math.ceil(dates.length/5));for(let i=0;i<dates.length;i++)if(i%step===0||i===dates.length-1)chart.append(svg('text',{x:X({date:dates[i]}),y:212,'text-anchor':'middle',fill:'#AAC4CB','font-size':10},dates[i]));
 let prev=null;
 for(const d of data){
  if(!d.complete){prev=null;continue;}
  const x=X(d),y=Y(d.points);
  if(prev&&prev.date!==d.date)chart.append(svg('line',{x1:prev.x,y1:prev.y,x2:x,y2:y,stroke:'#65D5DB','stroke-width':2.5}));
  const point=svg('circle',{cx:x,cy:y,r:5,fill:({pass:'#70D69B',limited:'#F2D36B',below:'#F4A460',fail:'#FF8790',pain:'#F3A3D7',partial:'#A8BAC2'})[band(d)]});point.append(svg('title',{},d.date+' · '+d.source+' · '+d.points+'/14'));chart.append(point);prev={x,y,date:d.date};
 }
 for(const d of data.filter(d=>!d.complete&&d.scored)){const point=svg('circle',{cx:X(d),cy:Y(14*d.points/(2*d.scored)),r:5,fill:'#142B35',stroke:'#A8BAC2','stroke-width':2});point.append(svg('title',{},d.date+' · '+d.source+' · '+d.points+'/'+(2*d.scored)+' graded points · partial (normalized for display)'));chart.append(point);}
 if(data.some(d=>d.scored))box.append(chart);
 box.append(node('p','dz-screening-empty','Teal line: complete /14 scores; point colors show composite coaching bands. Hollow gray points: partial scores scaled to /14 for display only; not connected to the complete trend.'));
 const table=node('table','dz-ws-history-table'),thead=node('thead'),head=node('tr');for(const label of ['Date','Source','Score (graded)','Coverage'])head.append(node('th','',label));thead.append(head);table.append(thead);
 const tb=node('tbody');for(const d of data.slice().reverse()){const tr=node('tr');for(const [i,value] of [d.date,d.source+(d.title?' · '+d.title:''),d.scored?d.points+'/'+2*d.scored:'—',d.scored+'/7'+(d.complete?'':' · partial')].entries()){const td=node('td','',value);if(i===2)td.dataset.total=band(d);tr.append(td);}tb.append(tr);}table.append(tb);box.append(table);
}
function renderChart(){
 renderScoreHistory();
 const box=$('dz-ws-chart'),history=$('dz-ws-history');box.replaceChildren();history.replaceChildren();
 const unit=$('dz-ws-chart-unit').value,hand=state.hand,seriesList=dominantSeries(state.workload,state.mobility,hand,unit);
 if(!hand){box.append(node('p','dz-screening-empty','Select the player’s throwing arm to display strength history. No side is assumed.'));return;}
 const side=hand==='R'?'Right':'Left';
 const legend=node('div','dz-ws-chart-legend');
 const visible=seriesList.filter(t=>!state.selectedTests.size||state.selectedTests.has(t.key));
 for(const t of seriesList){
  const btn=node('button','dz-ws-series-toggle');btn.type='button';btn.setAttribute('aria-pressed',String(visible.includes(t)));
  const dot=node('i','dz-ws-series-dot');dot.style.backgroundColor=t.color;btn.append(dot,node('span','',t.label.replace(' (optional)','')));
  btn.addEventListener('click',()=>{state.selectedTests=toggleSelection(state.selectedTests,t.key);renderChart();});legend.append(btn);
 }
 const all=node('button','dz-ws-series-toggle','Show all');all.type='button';all.setAttribute('aria-pressed',String(!state.selectedTests.size));all.addEventListener('click',()=>{state.selectedTests.clear();renderChart();});legend.append(all);
 box.append(legend);
 const data=visible.flatMap(t=>t.points.filter(d=>d.value!==null));
 if(!data.length){box.append(node('p','dz-screening-empty',visible.length?'No saved '+side.toLowerCase()+'-arm readings for the selected exercises.':'Select an exercise above to display its history.'));return;}
 const W=720,H=320,x0=58,x1=690,y0=25,y1=265;
 const dates=[...new Set(data.map(d=>d.date))].sort(),first=Date.parse(dates[0]+'T12:00:00Z'),last=Date.parse(dates[dates.length-1]+'T12:00:00Z'),range=last-first;
 const peak=data.reduce((max,d)=>Math.max(max,d.value),1),max=Math.ceil(peak/5)*5;
 const X=d=>range?x0+(Date.parse(d.date+'T12:00:00Z')-first)/range*(x1-x0):(x0+x1)/2,Y=v=>y1-v/max*(y1-y0);
 const chart=svg('svg',{viewBox:'0 0 '+W+' '+H,role:'img','aria-label':side+' throwing-arm strength across exercises in '+unit});
 for(let i=0;i<=4;i++){const v=max*i/4,y=Y(v);chart.append(svg('line',{x1:x0,y1:y,x2:x1,y2:y,stroke:'#37505A'}),svg('text',{x:x0-8,y:y+4,'text-anchor':'end',fill:'#AAC4CB','font-size':11},String(Number(v.toFixed(1)))));}
 chart.append(svg('text',{x:12,y:12,fill:'#AAC4CB','font-size':11},unit));
 const step=Math.max(1,Math.ceil(dates.length/5));for(let i=0;i<dates.length;i++)if(i%step===0||i===dates.length-1){const date=dates[i];chart.append(svg('text',{x:X({date}),y:285,'text-anchor':'middle',fill:'#AAC4CB','font-size':10},date));}
 const frame=node('div','dz-ws-chart-frame'),tip=node('div','dz-ws-chart-tooltip');tip.hidden=true;tip.setAttribute('role','tooltip');
 const lineLayer=svg('g',{}),pointLayer=svg('g',{});chart.append(lineLayer,pointLayer);
 const marks=[];let active=null;
 function highlight(key){
  for(const mark of marks){if(mark.group)mark.group.style.opacity=key&&key!==mark.key?'.16':'1';if(mark.line)mark.line.setAttribute('stroke-width',key===mark.key?'4':'2.7');if(mark.point)mark.point.setAttribute('r',key===mark.key?'5.5':'4');}
 }
 function clear(){active=null;highlight(null);tip.hidden=true;}
 function position(e,target){
  const bounds=frame.getBoundingClientRect(),r=target.getBoundingClientRect();
  const x=(e&&Number.isFinite(e.clientX)?e.clientX:r.left+r.width/2)-bounds.left,y=(e&&Number.isFinite(e.clientY)?e.clientY:r.top+r.height/2)-bounds.top;
  const left=Math.max(4,Math.min(x+12,bounds.width-tip.offsetWidth-4));
  const top=y-tip.offsetHeight-12>=4?y-tip.offsetHeight-12:Math.min(y+12,Math.max(4,bounds.height-tip.offsetHeight-4));
  tip.style.left=left+'px';tip.style.top=top+'px';
 }
 const pct=v=>v===null?'—':(v>0?'+':'')+v.toFixed(1)+'%';
 const fmt=v=>v===null?'—':v.toFixed(2)+' '+unit;
 function detail(t,d){
  if(!d)return [t.label.replace(' (optional)','')];
  const s=pointStats(t.points,d);
  return [t.label.replace(' (optional)',''),d.date+' · '+d.source,side+': '+fmt(d.value),'vs previous test'+(s.previousDate?' ('+s.previousDate+')':'')+': '+pct(s.previousChange),'vs historical average ('+fmt(s.average)+'): '+pct(s.averageChange)];
 }
 function bindHit(target,t,d){
  const lines=detail(t,d);
  target.setAttribute('aria-label',lines.join(' · '));
  target.setAttribute('tabindex','0');target.setAttribute('role','img');
  const show=e=>{active=target;highlight(t.key);tip.replaceChildren();const title=node('strong','',lines[0]);title.style.color=t.color;tip.append(title);for(const text of lines.slice(1))tip.append(node('div','',text));tip.hidden=false;position(e,target);};
  target.addEventListener('pointerenter',show);target.addEventListener('pointermove',e=>{if(active===target)position(e,target);});
  target.addEventListener('pointerleave',()=>{if(active===target&&document.activeElement!==target)clear();});
  target.addEventListener('focus',()=>show(null));target.addEventListener('blur',()=>{if(active===target)clear();});
  target.addEventListener('pointerdown',e=>{if(e.pointerType==='touch')show(e);});
  target.addEventListener('keydown',e=>{if(e.key==='Escape'){clear();target.blur();}});
 }
 for(const t of visible){
  const lines=svg('g',{class:'dz-ws-chart-metric'}),points=svg('g',{class:'dz-ws-chart-metric'});lineLayer.append(lines);pointLayer.append(points);marks.push({key:t.key,group:lines},{key:t.key,group:points});
  let prev=null;
  for(const d of t.points){const v=d.value;if(v===null){prev=null;continue;}const x=X(d),y=Y(v);
   if(prev&&prev.date!==d.date){
    const coordinates={x1:prev.x,y1:prev.y,x2:x,y2:y};
    const line=svg('line',{...coordinates,stroke:t.color,'stroke-width':2.7,'pointer-events':'none'});
    const hit=svg('line',{...coordinates,stroke:'transparent','stroke-width':16,'pointer-events':'stroke',class:'dz-ws-chart-hit'});
    lines.append(line,hit);marks.push({key:t.key,line});bindHit(hit,t,null);
   }
   const point=svg('circle',{cx:x,cy:y,r:4,fill:t.color,stroke:'#0E2028','stroke-width':1,'pointer-events':'none'});
   const hit=svg('circle',{cx:x,cy:y,r:10,fill:'transparent',class:'dz-ws-chart-hit'});
   points.append(point,hit);marks.push({key:t.key,point});bindHit(hit,t,d);prev={x,y,date:d.date};
  }
 }
 chart.addEventListener('pointerleave',()=>{if(!chart.contains(document.activeElement))clear();});
 frame.append(chart,tip);box.append(frame,node('p','dz-ws-chart-hint','Hover or focus a line or point. Previous = most recent earlier test; average = all saved readings for that exercise.'));
 const table=node('table','dz-ws-history-table'),thead=node('thead'),hr=node('tr');
 for(const label of ['Date','Source','Exercise',side+' ('+unit+')'])hr.append(node('th','',label));thead.append(hr);table.append(thead);const tb=node('tbody');
 const rows=visible.flatMap(t=>t.points.filter(d=>d.value!==null).map(d=>({...d,label:t.label,color:t.color}))).sort((a,b)=>b.date.localeCompare(a.date)||a.id.localeCompare(b.id)||a.label.localeCompare(b.label));
 for(const d of rows){const row=node('tr');for(const value of [d.date,d.source+(d.title?' · '+d.title:''),d.label,d.value.toFixed(2)])row.append(node('td','',value));tb.append(row);}
 table.append(tb);history.append(table);
}
async function open(id){
 if(!permitted()||id!==state.id||state.loading||state.saving)return;
 const n=++state.nonce;state.loading=true;state.loaded=false;$('dz-ws-save').disabled=true;message('Loading private strength history…');
 try{const [a,b]=await Promise.all([refs(id).collection('strengthScreens').get({source:'server'}),refs(id).collection('movementScreens').get({source:'server'})]);if(!current(id,n))return;
  const w=[],m=[];a.forEach(doc=>{const d=doc.data();if(!validRecord(d,doc.id))throw Error('Invalid saved strength screening');w.push(d);});b.forEach(doc=>{const d=doc.data();if(window.DZ_MOVEMENT_SCREENING?.validRecord(d,doc.id))m.push(d);});
  state.workload=w;state.mobility=m;state.loaded=true;
  if(editable()){if(!state.draft)loadDraft($('dz-ws-date').value||localDate());else renderInputs();message('Select a date to create or edit a standalone strength test. Full movement-screen strength readings appear automatically below.');}
  else {populateFamily();message('Saved strength assessments and trends are view-only.');}
  renderChart();
 }catch(e){if(current(id,n))message('Unable to load strength history: '+(e.message||e),true);}finally{if(current(id,n))state.loading=false;}
}
async function save(){
 if(!editable()||!state.loaded||!state.draft||state.saving)return;
 const d={...state.draft,title:$('dz-ws-title').value.trim(),values:state.draft.values.slice(),grip:state.draft.grip.slice()},id=state.id,n=state.nonce;
 if(!validRecord({...d,revision:d.revision+1},d.date)||![...d.values,...d.grip].some(v=>v!==null)){message('Choose units and enter at least one valid reading.',true);return;}
 const email=window.firebase?.auth().currentUser?.email;if(!email)return;
 state.saving=true;renderInputs();try{
  await window.DZ_SESSIONS_DB.runTransaction(async tx=>{const ref=refs(id).collection('strengthScreens').doc(d.date),snap=await tx.get(ref);if((snap.exists?snap.data().revision:0)!==d.revision)throw Error('This strength test changed in another session. Reopen the player to reload.');tx.set(ref,{date:d.date,title:d.title,values:d.values,unit:d.unit,grip:d.grip,gripUnit:d.gripUnit,revision:d.revision+1,updatedBy:email.toLowerCase(),updatedAt:window.firebase.firestore.FieldValue.serverTimestamp()});});
  if(!current(id,n))return;d.revision++;state.workload=state.workload.filter(x=>x.date!==d.date).concat(d);state.draft=d;renderChart();message('Strength screening saved.');
 }catch(e){if(current(id,n))message('Not saved: '+(e.message||e),true);}finally{if(current(id,n)){state.saving=false;renderInputs();}}
}
$('dz-ws-date').addEventListener('change',()=>{if(!editable()||!state.loaded||state.saving)return;const date=$('dz-ws-date').value;if(!validDate(date))return;if(state.draft&&!window.confirm('Switch assessment date? Unsaved changes will be discarded.')){$('dz-ws-date').value=state.draft.date;return;}loadDraft(date);});
for(const [id,key,arr] of [['dz-ws-unit','unit','values']])$(id).addEventListener('change',()=>{if(!editable()||!state.draft||state.saving)return;const val=$(id).value;if(state.draft[arr].some(v=>v!==null)&&(!val||!window.confirm('Change unit label? Existing readings will not be converted.'))){$(id).value=state.draft[key];return;}state.draft[key]=val;renderInputs();});
$('dz-ws-save').addEventListener('click',()=>void save());
$('dz-ws-family-date').addEventListener('change',()=>{if(permitted()&&!editable())renderFamily();});
$('dz-ws-hand').addEventListener('change',()=>{if(!permitted()||!state.id)return;state.hand=normalizeHand($('dz-ws-hand').value);renderInputs();renderChart();});$('dz-ws-chart-unit').addEventListener('change',renderChart);
window.DZ_WORKLOAD_STRENGTH_RESET=reset;window.DZ_WORKLOAD_STRENGTH_ON_PLAYER=onPlayer;window.DZ_WORKLOAD_STRENGTH_OPEN=open;reset();
})();
