/* DiamondZone player directory: seven calendar days of recorded pitch counts.
 * Staff-only directory. Uses the same TrackMan/manual precedence as Pitch Counts.
 */
(function(){
'use strict';
const pad=n=>String(n).padStart(2,'0');
const weekdays=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
function recentDays(now=new Date()){
  if(!(now instanceof Date)||!Number.isFinite(now.getTime()))throw Error('Invalid reference date');
  const today=new Date(now.getFullYear(),now.getMonth(),now.getDate(),12);
  return Array.from({length:7},(_,i)=>{
    const day=new Date(today);
    day.setDate(today.getDate()-6+i);
    return {date:day.getFullYear()+'-'+pad(day.getMonth()+1)+'-'+pad(day.getDate()),
      label:weekdays[day.getDay()]+' '+day.getDate()};
  });
}
function weekSummary(days,sessions,manualDocs,utils){
  if(!Array.isArray(days)||days.length!==7)throw Error('Seven calendar days required');
  const validDates=new Set(days.map(d=>d.date));
  const months=[...new Set(days.map(d=>d.date.slice(0,7)))];
  const automatic={};
  for(const month of months)Object.assign(automatic,utils.autoFromSessions(sessions,month));
  const manual={},types={};
  for(const doc of manualDocs||[]){
    const d=doc?.data;
    if(!d||!validDates.has(doc.id)||d.date!==doc.id||!utils.validCount(d.count))continue;
    manual[doc.id]=d.count;
    if(utils.validType(d.type))types[doc.id]=d.type;
  }
  const combined=utils.combineCounts(manual,automatic);
  const daily=days.map(({date,label})=>{
    const manualEntry=Object.prototype.hasOwnProperty.call(manual,date);
    const autoEntry=Boolean(automatic[date]);
    const count=Number(combined[date]||0);
    return {date,label,count,hasEntry:manualEntry||autoEntry,
      source:manualEntry?'manual':autoEntry?'trackman':'none',
      type:manualEntry?(types[date]||null):null};
  });
  return {daily,total:daily.reduce((sum,d)=>sum+d.count,0),
    hasEntries:daily.some(d=>d.hasEntry)};
}
async function loadPlayerWeek(db,id,days,utils){
  const start=days[0].date,end=days[days.length-1].date;
  const ref=db.collection('players').doc(id);
  const [sessionsSnapshot,manualSnapshot]=await Promise.all([
    ref.collection('sessions').where('date','>=',start).where('date','<=',end).get(),
    ref.collection('pitchCounts').where('date','>=',start).where('date','<=',end).get()
  ]);
  const sessions=[],manual=[];
  sessionsSnapshot.forEach(doc=>sessions.push(doc.data()));
  manualSnapshot.forEach(doc=>manual.push({id:doc.id,data:doc.data()}));
  return weekSummary(days,sessions,manual,utils);
}
// The directory uses the same scoring and completeness semantics as the private sheet.
const mobilityAllowed=role=>role==='admin'||role==='pitching_coach';
const mobilityLabels=['Shoulder','Elbow','T-Spine','Hips','Ankle','Lumbopelvic'];
function mobilitySummary(doc,utils,hand='',history=[],workload=[]){
  if(!doc)return {notScreened:true};
  const original=doc.data();
  if(!utils.isStandard(original.templateId)||!utils.validRecord(original,doc.id))throw Error('Invalid standardized assessment');
  const data=utils.projectHistoryRecord(original,hand,history,workload);
  const groups=utils.templateGroups(data.templateId).map((g,i)=>({name:g.name,label:mobilityLabels[i],...utils.totals(data.scores,g.start,g.count)}));
  const scoredStrength=data.templateId===utils.NEW_ID?utils.strengthReport(data):null;
  if(scoredStrength)groups.push({name:'Throwing-arm strength',label:'Strength',...scoredStrength});
  return {date:data.date,title:data.title||'',groups,overall:utils.assessmentTotal(data),converted:!!data.projectedFrom,handUnknown:!data.throwingHand,
    preScreenFlags:data.preScreen.filter(v=>v==='yes').length,
    unanswered:data.preScreen.filter(v=>v===null).length};
}
async function loadPlayerMobility(db,id,utils,hand='',strengthUtils){
  // Descending date uses the standard single-field index. Page past any newer
  // legacy example assessments without reading unrelated players' records.
  const ref=db.collection('players').doc(id).collection('movementScreens');
  const ordered=ref.orderBy('date','desc');
  let cursor=null;
  while(true){
    const page=await (cursor?ordered.startAfter(cursor):ordered).limit(8).get({source:'server'});
    const latest=page.docs.find(doc=>utils.isStandard(doc.data().templateId));
    if(latest){
      // All assessments use the earliest full-screen reference, not the rolling reference stored by older builds.
      const [earlier,workload]=await Promise.all([ref.where('date','<',latest.data().date).get({source:'server'}),db.collection('players').doc(id).collection('strengthScreens').where('date','<',latest.data().date).get({source:'server'})]);
      const history=earlier.docs.filter(d=>utils.validRecord(d.data(),d.id)).map(d=>d.data());
      const strength=workload.docs.filter(d=>strengthUtils?.validRecord(d.data(),d.id)).map(d=>d.data());
      return mobilitySummary(latest,utils,hand,history,strength);
    }
    if(page.docs.length<8)return mobilitySummary(undefined,utils);
    cursor=page.docs[page.docs.length-1];
  }
}
const mobilityBand=t=>(typeof module!=='undefined'&&module.exports?require('./movement-screening.js'):window.DZ_MOVEMENT_SCREENING).compositeBand(t);
const api={recentDays,weekSummary,loadPlayerWeek,mobilityAllowed,mobilitySummary,loadPlayerMobility,mobilityBand};
if(typeof module!=='undefined'&&module.exports)module.exports=api;
if(typeof document==='undefined')return;

const $=id=>document.getElementById(id);
const arsenalBtn=$('dz-directory-arsenal-view');
const weeklyBtn=$('dz-directory-weekly-view'),mobilityBtn=$('dz-directory-mobility-view');
if(!arsenalBtn||!weeklyBtn||!mobilityBtn)return;
const state={mode:'arsenal',generation:0,arsenal:new Map(),cache:new Map(),mobilityCache:new Map(),weekKey:null};
const rows=()=>Array.from(document.querySelectorAll('#dz-roster-results a.player-row[data-player-id]'));
const isStaff=()=>window.DZ_AUTHORIZED===true&&['admin','pitching_coach','coach'].includes(window.DZ_ROLE);
const canMobility=()=>window.DZ_AUTHORIZED===true&&mobilityAllowed(window.DZ_ROLE);
const esc=str=>String(str??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;','\'':'&#39;'}[c]));
function status(t){
  const el=$('dz-weekly-status');
  el.hidden=!t;el.textContent=t;
}
function updateControls(days){
  const weekly=state.mode==='weekly',mobility=state.mode==='mobility'&&canMobility();
  mobilityBtn.hidden=!canMobility();
  for(const [btn,active] of [[arsenalBtn,!weekly&&!mobility],[weeklyBtn,weekly],[mobilityBtn,mobility]]){
    btn.classList.toggle('active',active);btn.setAttribute('aria-pressed',String(active));
  }
  $('dz-directory-order-text').textContent=mobility?'Latest saved standardized mobility assessment':weekly
    ?'Daily pitches · '+days[0].date+' to '+days[6].date
    :'Default profile window · Pitches ranked by usage';
  $('dz-weekly-legend').hidden=!weekly;
  $('dz-mobility-legend').hidden=!mobility;
  $('dz-scouting-key').hidden=weekly||mobility;
  $('dz-directory-footnote').textContent=mobility
    ?'Latest saved standardized assessment per player, by assessment date. Incomplete scores show coverage; pain and pre-screen flags need review. Select a player to open the profile.'
    :weekly?'Last seven calendar days, including today. Dated TrackMan sessions are summed by day; manual calendar corrections take priority. — means no recorded pitches, not necessarily a rest day.'
    :'Velocity and pitch usage follow the default profile window: last 60 days with at least two dated sessions, otherwise past 365 days or lifetime. Grades are coach-assigned, relative to age. Select a pitcher to open the full profile.';
  $('dz-directory-week-range').textContent=days[0].label+' – '+days[6].label;
  $('dz-scroll-scale').textContent=mobility?'Mobility key ↗':weekly?'Workload key ↗':'20–80 scale ↗';
  document.querySelectorAll('#dz-roster-results .dz-roster-columns').forEach(head=>{
    const columns=head.children;
    if(columns.length>1)columns[1].textContent=mobility?'Latest mobility screening · body-area totals':weekly
      ?'Last 7 days · Daily pitches + total':'Pitch arsenal · ranked by usage';
  });
}
function captureArsenal(){
  state.arsenal.clear();
  for(const row of rows()){
    const el=row.querySelector('.dz-pitch-usage');
    if(el)state.arsenal.set(row.dataset.playerId,
      {nodes:Array.from(el.childNodes).map(node=>node.cloneNode(true)),
       label:el.getAttribute('aria-label')});
  }
}
function restoreArsenal(){
  for(const row of rows()){
    const el=row.querySelector('.dz-pitch-usage');
    const saved=state.arsenal.get(row.dataset.playerId);
    if(!saved||!el)continue;
    el.replaceChildren(...saved.nodes.map(node=>node.cloneNode(true)));
    if(saved.label)el.setAttribute('aria-label',saved.label);
    else el.removeAttribute('aria-label');
  }
}
function renderWeek(summary,days){
  if(!summary)return '<div class="dz-week-placeholder" role="status">Loading pitch counts…</div>';
  if(summary.error)return '<div class="dz-week-error">Counts unavailable · try switching views</div>';
  const cells=summary.daily.map(d=>{
    const band=d.count>0?(d.count<=20?'yellow':d.count<=40?'orange':'red'):'none';
    const title=d.date+': '+(d.hasEntry?d.count+' pitches'+
      (d.source==='manual'?' · '+(d.type==='game'?'Game':d.type==='bullpen'?'Bullpen':'Edited'):' · TrackMan'):'no recorded pitches');
    return '<span class="dz-week-cell dz-week-'+band+'" title="'+esc(title)+'" aria-label="'+esc(title)+'">'+
      '<small>'+esc(d.label)+'</small><strong>'+(d.hasEntry?d.count:'—')+'</strong></span>';
  }).join('');
  return '<div class="dz-week-count-grid" aria-label="Daily pitch counts from '+days[0].date+' through '+days[6].date+'">'+
    cells+'<span class="dz-week-total" title="Recorded pitches over the last seven days">'+
    '<small>Total</small><strong>'+(summary.hasEntries?summary.total:'—')+'</strong></span></div>';
}
function putRow(row,summary,days){
  const el=row?.querySelector('.dz-pitch-usage');
  if(!el)return;
  el.classList.remove('dz-mobility-data');
  el.classList.add('dz-week-data');
  el.innerHTML=renderWeek(summary,days);
  el.setAttribute('aria-label','Seven-day pitch counts, '+days[0].date+' through '+days[6].date);
}
async function loadWeek(days,token){
  if(!isStaff())return;
  const db=window.DZ_SESSIONS_DB,utils=window.DZ_PITCH_COUNT_UTILS;
  if(!db||!utils){status('Pitch counts unavailable. Reload the page and try again.');return;}
  const list=rows();
  const pending=list.filter(row=>!state.cache.has(row.dataset.playerId));
  for(const row of list)putRow(row,state.cache.get(row.dataset.playerId),days);
  if(!pending.length){status('');return;}
  let next=0,done=0,failed=0;
  status('Loading pitch counts · 0 / '+pending.length+' players');
  const worker=async()=>{
    while(next<pending.length && token===state.generation && state.mode==='weekly'){
      const row=pending[next++],id=row.dataset.playerId;
      let result;
      try{result=await loadPlayerWeek(db,id,days,utils);}
      catch(error){
        console.warn('Unable to load seven-day counts for a player',error);
        result={error:true};failed++;
      }
      if(token!==state.generation||state.mode!=='weekly'||!isStaff())return;
      state.cache.set(id,result);
      if(row.isConnected)putRow(row,result,days);
      done++;
      status(done<pending.length
        ?'Loading pitch counts · '+done+' / '+pending.length+' players'
        :failed?failed+' player'+(failed===1?'':'s')+' unavailable · Switch views to retry':'');
    }
  };
  await Promise.all(Array.from({length:Math.min(6,pending.length)},()=>worker()));
}
function mobilityCell(t,overall=false){
  const cell=document.createElement('span');
  cell.className='dz-mobility-cell'+(overall?' dz-mobility-total':'');
  cell.dataset.total=mobilityBand(t);
  const name=document.createElement('small');name.textContent=overall?'Overall':t.label;
  const score=document.createElement('strong');score.textContent=!t.scored&&!t.pain?'—':t.points+'/'+(t.label==='Strength'&&!t.complete?2*t.scored:t.max);
  const detail=document.createElement('small');
  detail.textContent=t.pain?t.pain+' pain · '+t.scored+'/'+t.count:t.complete?'Complete':t.scored+'/'+t.count+' scored';
  cell.title=(overall?'Overall':t.name)+' · '+detail.textContent;
  cell.append(name,score,detail);return cell;
}
function putMobility(row,summary){
  if(!canMobility())return;
  const el=row?.querySelector('.dz-pitch-usage');if(!el)return;
  el.classList.remove('dz-week-data');el.classList.add('dz-mobility-data');el.replaceChildren();
  el.setAttribute('aria-label','Latest saved mobility screening');
  if(!summary||summary.error||summary.notScreened){
    const placeholder=document.createElement('div');placeholder.className='dz-week-placeholder';
    placeholder.textContent=!summary?'Loading mobility screening…':summary.error?'Screening unavailable · switch views to retry':'Not screened';
    el.append(placeholder);return;
  }
  const meta=document.createElement('div');meta.className='dz-mobility-meta';
  const date=document.createElement('span');date.textContent=summary.date+(summary.title?' · '+summary.title:'');meta.append(date);
  const flags=document.createElement('span');flags.className='dz-mobility-flags';
  const notes=[];
  if(summary.overall.pain)notes.push(summary.overall.pain+' pain flag'+(summary.overall.pain===1?'':'s'));
  if(summary.preScreenFlags)notes.push(summary.preScreenFlags+' pre-screen flag'+(summary.preScreenFlags===1?'':'s'));
  if(summary.unanswered)notes.push(summary.unanswered+' pre-screen unanswered');
  if(summary.converted)notes.push('Converted history');
  if(summary.handUnknown)notes.push('Set throwing hand');
  if(!summary.overall.complete)notes.push('Incomplete / reference needed');
  flags.textContent=notes.join(' · ');if(notes.length)meta.append(flags);
  const grid=document.createElement('div');grid.className='dz-mobility-grid';
  for(const group of summary.groups)grid.append(mobilityCell(group));
  grid.append(mobilityCell(summary.overall,true));el.append(meta,grid);
}
async function loadMobility(token){
  if(!canMobility())return;
  const db=window.DZ_SESSIONS_DB,utils=window.DZ_MOVEMENT_SCREENING;
  if(!db||!utils){status('Mobility screening unavailable. Reload and try again.');return;}
  const list=rows(),pending=list.filter(row=>!state.mobilityCache.has(row.dataset.playerId));
  for(const row of list)putMobility(row,state.mobilityCache.get(row.dataset.playerId));
  if(!pending.length){status('');return;}
  let next=0,done=0,failed=0;
  status('Loading mobility screenings · 0 / '+pending.length+' players');
  const worker=async()=>{
    while(next<pending.length&&token===state.generation&&state.mode==='mobility'&&canMobility()){
      const row=pending[next++],id=row.dataset.playerId;let result;
      try{result=await loadPlayerMobility(db,id,utils,utils.effectiveHand(typeof PLAYERS!=='undefined'?PLAYERS[id]:null),window.DZ_WORKLOAD_STRENGTH);}
      catch(error){console.warn('Unable to load mobility assessment for a player',error);result={error:true};failed++;}
      if(token!==state.generation||state.mode!=='mobility'||!canMobility())return;
      state.mobilityCache.set(id,result);
      if(row.isConnected)putMobility(row,result);
      done++;
      status(done<pending.length?'Loading mobility screenings · '+done+' / '+pending.length+' players':failed?failed+' player'+(failed===1?'':'s')+' unavailable · Switch views to retry':'');
    }
  };
  await Promise.all(Array.from({length:Math.min(6,pending.length)},()=>worker()));
}
function clearSpecialRows(){
  restoreArsenal();
  document.querySelectorAll('#dz-roster-results .dz-pitch-usage').forEach(el=>{
    // Fail closed if a stale row has no matching saved arsenal.
    if(el.classList.contains('dz-mobility-data')&&!state.arsenal.has(el.closest('[data-player-id]')?.dataset.playerId))el.replaceChildren();
    el.classList.remove('dz-week-data','dz-mobility-data');
  });
}
function display(mode,{fresh=false}={}){
  if(!isStaff())return;
  state.mode=mode==='mobility'&&canMobility()?'mobility':mode==='weekly'?'weekly':'arsenal';
  const days=recentDays(),stamp=days[6].date;
  const token=++state.generation;
  if(stamp!==state.weekKey||fresh){state.cache.clear();state.weekKey=stamp;}
  if(fresh||!canMobility())state.mobilityCache.clear();
  clearSpecialRows();
  updateControls(days);
  if(state.mode==='arsenal'){status('');return;}
  if(state.mode==='mobility'){void loadMobility(token);return;}
  void loadWeek(days,token);
}
arsenalBtn.addEventListener('click',()=>display('arsenal'));
weeklyBtn.addEventListener('click',()=>display('weekly',{fresh:true}));
mobilityBtn.addEventListener('click',()=>{if(canMobility())display('mobility',{fresh:true});});
window.DZ_WEEKLY_DIRECTORY_ON_RENDER=()=>{
  state.generation++;
  state.cache.clear();
  state.mobilityCache.clear();
  captureArsenal();
  display(state.mode);
};
window.DZ_WEEKLY_DIRECTORY_RESET=({signOut=false}={})=>{
  state.generation++;
  state.cache.clear();state.mobilityCache.clear();clearSpecialRows();status('');
  if(signOut){
    state.mode='arsenal';state.arsenal.clear();mobilityBtn.hidden=true;
    $('dz-mobility-legend').hidden=true;
    mobilityBtn.classList.remove('active');mobilityBtn.setAttribute('aria-pressed','false');
  }
};
})();