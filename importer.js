(() => {
'use strict';
const $=id=>document.getElementById(id), fields=['n','velo','veloMax','spin','spinMax','ext','ivb','hb','tilt','strike','strikeExt','out','vaa','relHeight','relSide','axis2d','axis3d','gyro'];
const names={fb:'Fastball',cb:'Curveball',ch:'ChangeUp',sk:'Sinker',sw:'Sweeper',sp:'Splitter',sl:'Slider',ct:'Cutter',kn:'Knuckleball',ot:'Other'};
const aliases={twoseam:'sk',twoseamfastball:'sk',fourseamer:'fb',fastball:'fb','four-seam':'fb',fourseam:'fb',fourseamfastball:'fb','four-seamfastball':'fb',curveball:'cb',changeup:'ch',sinker:'sk',sweeper:'sw',splitter:'sp',slider:'sl',cutter:'ct',knuckleball:'kn',other:'ot'};
let db,user,mode,id,creatingManual=false,rows=[],fileName='',fileHash='',pdfText='',reportFormat='count-summary',detectedThrowingHand=null,selectedSourceSessions=null,individualPitches=[],sessionDate=null,sessionFingerprint=null,reportPlayerName=null,overrideConfirmationKey=null,overridePendingKey=null;
const err=e=>{ $('session-import-status').textContent=String(e?.message||e); };
const policy=()=>window.DZ_IMPORT_OVERRIDE_POLICY;
function mismatches(date=$('session-date').value.trim()){
 return policy().issues({
   mode,sourceName:reportPlayerName,profileName:mode==='update'?PLAYERS[id]?.name:null,
   reportFormat,sourceDate:sessionDate,enteredDate:date
 });
}
function overrideSelected(){return window.DZ_IS_ADMIN===true && $('session-admin-override').checked===true;}
function overrideKey(problems,date){
 return JSON.stringify([mode,id,fileHash,reportPlayerName,sessionDate,date,problems]);
}
function clearOverrideConfirmation(){
 overrideConfirmationKey=null;overridePendingKey=null;
 $('session-override-confirm').style.display='none';
 $('session-override-summary').textContent='';
}
function refreshOverrideWarning(){
 clearOverrideConfirmation();
 const panel=$('session-admin-override-wrap');
 panel.style.display=window.DZ_IS_ADMIN===true?'flex':'none';
 if(!window.DZ_IS_ADMIN)return;
 const list=mismatches();
 const el=$('session-admin-issues');
 el.textContent=list.map(issue=>issue.type==='name'
    ? 'Name: '+issue.source+' → '+issue.target
    : 'Date: '+(issue.source||'not present')+' → '+(issue.target||'not selected')).join(' · ');
 el.style.display=list.length?'block':'none';
 el.classList.toggle('cloud-error',list.length>0);
}

const num=(s,int=false)=>{if(s===null||s===undefined||String(s).trim()==='')return null;const v=Number(String(s).replace(/,/g,'').replace('%',''));return Number.isFinite(v)?int?Math.round(v):Math.round(v*100)/100:null;};
const key=s=>aliases[String(s||'').toLowerCase().replace(/[ _]/g,'')]||Object.keys(names).find(k=>names[k].toLowerCase()===String(s).toLowerCase())||null;
const empty=k=>({name:names[k],key:k,...Object.fromEntries(fields.map(f=>[f,null]))});
const timing=['zoneTime','zoneSpeed','vra','hra','haa','plateHeight','plateSide','vb'];
const aliasesTM={vra:'VertRelAngle',hra:'HorzRelAngle',haa:'HorzApprAngle',vaa:'VertApprAngle',
 plateHeight:'PlateLocHeight',plateSide:'PlateLocSide',vb:'VertBreak',ivb:'InducedVertBreak',
 hb:'HorzBreak',ext:'Extension',velo:'RelSpeed',relHeight:'RelHeight',relSide:'RelSide'};
const precise={vra:[-25,25],hra:[-25,25],haa:[-25,25],vaa:[-25,25],plateHeight:[-2,12],plateSide:[-8,8],vb:[-200,60]};
const sourceTypes=new WeakMap();
function measurement(f,value){
 if(f==='tilt')return value||null;
 if(f==='zoneTime'){
  const v=Number(value);
  return Number.isFinite(v)&&v>=.15&&v<=1.6?Math.round(v*1e6)/1e6:null;
 }
 if(precise[f]){
  if(value==null||String(value).trim()==='')return null;
  const v=Number(String(value).trim().replace(/°$/,'').replace(/^−/,'-'));
  const [lo,hi]=precise[f];
  return Number.isFinite(v)&&v>=lo&&v<=hi?Math.round(v*1e6)/1e6:null;
 }
 if(f==='zoneSpeed'){
  const v=num(value);
  return v>=12&&v<=120?v:null;
 }
 return num(value,['n','spin','spinMax','strike','strikeExt','out'].includes(f));
}
function reviewRow(r,fromCSV){
 const k=key(r.name||names[r.key]);
 if(!k)return null;
 const out=empty(k);
 for(const f of fields)out[f]=measurement(f,r[f]??r[aliasesTM[f]]);
 for(const f of timing){
  const value=measurement(f,r[f]??r[f[0].toUpperCase()+f.slice(1)]??r[aliasesTM[f]]);
  if(value!=null)out[f]=value;
 }
 if(fromCSV&&r.validCounts){out.validCounts={...r.validCounts};sourceTypes.set(out,k);}
 return out;
}
// TrackMan names can contain quoted commas. Keep all measurement columns aligned.
function csvCells(line){
 const cells=[];
 let value='',quoted=false;
 for(let i=0;i<line.length;i++){
  const c=line[i];
  if(c==='"'){
   if(quoted&&line[i+1]==='"'){value+='"';i++;}
   else quoted=!quoted;
  }else if(c===','&&!quoted){cells.push(value.trim());value='';}
  else value+=c;
 }
 if(quoted)throw Error('Unclosed quotes in CSV row.');
 cells.push(value.trim());
 return cells;
}
function csv(text){
 individualPitches=[];
 const lines=text.trim().split(/\r?\n/).map(csvCells);
 const h=lines.shift().map(x=>x.toLowerCase().replace(/[^a-z0-9]/g,''));
 const lookup={name:['pitchtype','taggedpitchtype','pitch','type'],n:['n','count','pitches','pitchcount'],velo:['velo','velocity','avgvelo','relspeed','speed','relspeedmph','releasespeed','releasespeedmph'],veloMax:['maxvelo','maxvelocity'],spin:['spin','spinrate','avgspin'],spinMax:['maxspin'],ext:['ext','extension','extensionft'],ivb:['ivb','inducedverticalbreak','inducedvertbreak','inducedvertbreakin','ivbin'],vb:['vertbreak','verticalbreak','vertbreakin'],plateHeight:['platelocheight','plateheight','plateheightft','platelocheightft'],plateSide:['platelocside','plateside','platesideft','platelocsideft'],hb:['hb','horzbreak','horizontalbreak','horzbreakin','hbin'],tilt:['tilt'],strike:['strike','strikepct'],strikeExt:['strikeext'],out:['out','outpct'],vaa:['vaa','verticalapproachangle','vertapprangle','vertapprangledeg','verticalapproachangledeg'],vra:['vra','verticalreleaseangle','vertrelangle','vertrelangledeg','verticalreleaseangledeg'],hra:['hra','horizontalreleaseangle','horzrelangle'],haa:['haa','horizontalapproachangle','horzapprangle'],relHeight:['relheight','releaseheight','relheightft','releaseheightft'],relSide:['relside','releaseside','relsideft','releasesideft'],axis2d:['2dspinaxis'],axis3d:['3dspinaxis'],gyro:['gyro'],zoneSpeed:['zonespeed','zonespeedmph'],zoneTime:['zonetime','zonetimes','zonetimesec']};
 const ix=Object.fromEntries(Object.entries(lookup).map(([f,a])=>[f,h.findIndex(x=>a.includes(x))]));
 // Preserve precision before aggregation. Archive only numeric flight fields,
 // never arbitrary columns, names or free text from a raw TrackMan file.
 if(ix.name<0)ix.name=h.indexOf('autopitchtype');
 if(ix.name<0)throw Error('Missing Pitch Type column in CSV');
 const noIndex=h.indexOf('pitchno'),measures=['velo','spin','ivb','hb','ext','relHeight','relSide','vaa',...timing];
 const distinct=field=>[...new Set(lines.map(c=>c[h.indexOf(field)]).filter(Boolean))];
 if(ix.n<0){
  const arms=distinct('pitcher');
  if(arms.length>1||distinct('pitcherid').length>1||distinct('date').length>1)
   throw Error('CSV contains multiple pitchers or dates. Export one pitcher and one session at a time.');
  reportPlayerName=arms[0]||null;
 }
 const cleanRows=[];
 const data=lines.map((c,index)=>{
  const k=key(c[ix.name]);if(!k)return null;
  const r=empty(k);
  for(const f of [...fields,...timing])if(ix[f]>=0)r[f]=measurement(f,c[ix[f]]);
  if(ix.n<0){
   const no=Number(c[noIndex]),pitch={key:k,no:Number.isSafeInteger(no)&&no>0?no:index+1};
   for(const f of measures){
    if(!Number.isFinite(r[f]))continue;
    const raw=Number(c[ix[f]]);
    pitch[f]=Number.isFinite(raw)?raw:r[f];
   }
   cleanRows.push(pitch);
  }
  return r;
 }).filter(Boolean);
 if(ix.n>=0)return data;
 individualPitches=cleanRows;
 const g={};
 for(const r of data)(g[r.key]??=[]).push(r);
 return Object.entries(g).map(([k,rs])=>{
  const r=empty(k);r.n=rs.length;r.validCounts={};
  for(const f of ['velo','spin','ext','ivb','hb','vaa','relHeight','relSide',...timing]){
   const a=rs.map(x=>x[f]).filter(Number.isFinite);
   if(!a.length)continue;
   r[f]=measurement(f,a.reduce((x,y)=>x+y,0)/a.length);
   r.validCounts[f]=a.length;
  }
  for(const f of ['velo','spin']){
   const a=rs.map(x=>x[f]).filter(Number.isFinite);
   r[f+'Max']=a.length?Math.max(...a):null;
  }
  return r;
 });
}
function csvPitches(reviewed){
 if(individualPitches.length>600)return [];
 const remap=new Map(reviewed.filter(r=>sourceTypes.has(r)).map(r=>[sourceTypes.get(r),r.key]));
 return individualPitches.filter(p=>remap.has(p.key)).map(p=>({...p,key:remap.get(p.key)}));
}
async function pdf(file){
 if(!window.DZ_TRACKMAN_PDF)throw Error('Trackman PDF reader did not load. Refresh the page and try again.');
 const data=await window.DZ_TRACKMAN_PDF.fromFile(file);
 reportFormat=data.reportFormat||'count-summary';
 detectedThrowingHand=data.throwingHand||null;
 selectedSourceSessions=Number.isInteger(data.selectedSessions)?data.selectedSessions:null;
 individualPitches=data.reportFormat==='individual-session'&&Array.isArray(data.individualPitches)
   ?data.individualPitches.map(p=>({...p})):[];
 sessionDate=data.reportFormat==='individual-session'?data.sessionDate||null:null;
 reportPlayerName=data.playerName||null;
 if(sessionDate)$('session-date').value=sessionDate;
 pdfText=data.text||'';
 if(mode==='new' && data.playerName && !$('session-player-name').value.trim()){
  $('session-player-name').value=data.playerName;
 }
 // Compare the actual player identity, excluding a known TrackMan report
 // heading. A different first or last name must still block the upload.
 if(mode==='update' && data.playerName && PLAYERS[id]?.name
   && !window.DZ_TRACKMAN_SESSION?.playerNamesMatch?.(data.playerName,PLAYERS[id].name)
   && !window.DZ_IS_ADMIN){
  throw Error('The report is for '+data.playerName+', but this is '+PLAYERS[id].name+"'s profile. Open the matching player profile instead.");
 }
 if(mode==='update' && data.selectedSessions>1){
  throw Error('This PDF contains '+data.selectedSessions+' selected sessions. Choose only the NEW session in Trackman before uploading to avoid counting old pitches twice.');
 }
 return data.pitches;
}
function render(){
 const body=$('session-pitch-rows');body.replaceChildren();
 const header=body.closest('table').tHead.rows[0];
 header.querySelectorAll('[data-timing]').forEach(el=>el.remove());
 const extra=timing.filter(f=>rows.some(r=>r[f]!=null));
 for(const f of extra){
  const th=document.createElement('th');
  th.dataset.timing=f;th.textContent=({zoneTime:'Zone time (s)',zoneSpeed:'Plate speed (mph)',vra:'Vertical release (°)',hra:'Horizontal release (°)',haa:'Horizontal approach (°)',plateHeight:'Plate height (ft)',plateSide:'Plate side (ft)',vb:'Total vertical break (in)'})[f];
  header.insertBefore(th,header.lastElementChild);
 }
 rows.forEach((r,i)=>{const tr=document.createElement('tr'),td=document.createElement('td'),sel=document.createElement('select');sel.className='type-select';Object.entries(names).forEach(([k,n])=>sel.add(new Option(n,k)));sel.value=r.key;sel.onchange=()=>{r.key=sel.value;r.name=names[r.key];};td.append(sel);tr.append(td);
 [...fields,...extra].forEach(f=>{const c=document.createElement('td'),input=document.createElement('input');input.className='session-cell';input.type=f==='tilt'?'text':'number';input.step=f==='zoneTime'||precise[f]?'0.000001':['n','spin','spinMax','strike','strikeExt','out'].includes(f)?'1':'0.01';input.value=r[f]??'';input.placeholder=reportFormat==='pitch-type-summary'&&f==='n'?'Not in PDF':'—';
 if(reportFormat==='pitch-type-summary'&&f==='n'){input.disabled=true;input.title='This report does not include pitch counts or usage.';}
 input.setAttribute('aria-label',r.name+' '+f);
 input.oninput=()=>{
  r[f]=measurement(f,input.value.trim());
  if(r.validCounts)delete r.validCounts[f];
  if(f==='n')delete r.validCounts;
  input.setCustomValidity((timing.includes(f)||f==='vaa')&&input.value&&r[f]==null?'Check units and range.':'');
 };c.append(input);tr.append(c);});
 const c=document.createElement('td'),b=document.createElement('button');b.type='button';b.textContent='Remove';b.onclick=()=>{rows.splice(i,1);render();};c.append(b);tr.append(c);body.append(tr);});
}
function open(m,pid){if(!window.DZ_AUTHORIZED || !window.DZ_CAN_UPLOAD)return;mode=m;id=pid;rows=[];fileHash='';fileName='';pdfText='';reportFormat='count-summary';detectedThrowingHand=null;selectedSourceSessions=null;individualPitches=[];sessionDate=null;sessionFingerprint=null;reportPlayerName=null;$('session-date').value='';$('session-admin-override').checked=false;$('session-file').value='';if(m==='new'){$('session-player-name').value='';$('session-player-age').value='';$('session-player-hand').value='';$('session-player-affiliation').value='internal';}$('session-review').style.display='none';const manualAvailable=m==='new'&&window.DZ_IS_ADMIN;$('session-create-manual').style.display=manualAvailable?'':'none';$('session-manual-actions').hidden=!manualAvailable;$('session-report-optional').hidden=!manualAvailable;$('session-player-details').hidden=m!=='new';$('session-import-title').textContent=m==='new'?'Add New Pitcher':'Upload New Session';$('session-new-fields').style.display=m==='new'?'grid':'none';$('session-target').textContent=m==='update'?(PLAYERS[pid]?.name||''):'';$('session-import-overlay').style.display='block';document.body.style.overflow='hidden';refreshOverrideWarning();err('');}
function close(){clearOverrideConfirmation();$('session-import-overlay').style.display='none';document.body.style.overflow='';}
function observedCount(p,f){
 const n=p.validCounts?.[f];
 return Number.isInteger(n)&&n>=0?n:
   (typeof p[f]==='number'&&Number.isFinite(p[f])?p.n||0:0);
}
function weighted(a,b,f){
 const data=[a,b].filter(p=>typeof p[f]==='number'&&Number.isFinite(p[f])&&observedCount(p,f)>0);
 const total=data.reduce((sum,p)=>sum+observedCount(p,f),0);
 return total?data.reduce((sum,p)=>sum+p[f]*observedCount(p,f),0)/total:null;
}
function merge(existing,incoming){
 const map=new Map(existing.map(r=>[r.key,{...r}]));
 const metrics=['velo','ext','ivb','hb','vaa','relHeight','relSide','spinEff','spin','strike','strikeExt','out','axis2d','axis3d','gyro',...timing];
 for(const b of incoming){
   const a=map.get(b.key);
   if(!a){map.set(b.key,b);continue;}
   const c={...a,n:a.n+b.n,validCounts:{}};
   for(const field of metrics){
     const v=weighted(a,b,field);
     c[field]=v==null?null:measurement(field,v);
     c.validCounts[field]=observedCount(a,field)+observedCount(b,field);
   }
   for(const field of ['veloMax','spinMax']){
     c[field]=a[field]==null?b[field]:b[field]==null?a[field]:Math.max(a[field],b[field]);
   }
   c.tilt=a.ivb!=null&&b.ivb==null?a.tilt:b.ivb!=null&&a.ivb==null?b.tilt:a.n>=b.n?a.tilt:b.tilt;
   map.set(b.key,c);
 }
 return [...map.values()].sort((a,b)=>b.n-a.n);
}
function newPlayerFields(){
 const playerName=$('session-player-name').value.trim(),age=$('session-player-age').value,affiliation=$('session-player-affiliation').value;
 if(!/^[A-Za-z][A-Za-z .'-]{1,99}$/.test(playerName)||!dzLevelFields(age))throw Error('Enter player name and classification.');
 if(!['internal','external'].includes(affiliation))throw Error('Choose Internal or External.');
 const hand=$('session-player-hand').value;
 if(!['','L','R'].includes(hand))throw Error('Choose a valid pitching handedness.');
 return {name:playerName,...dzLevelFields(age),affiliation,...(hand?{screeningHand:hand}:{})};
}
$('session-create-manual').onclick=async()=>{
 if(creatingManual||mode!=='new'||!window.DZ_AUTHORIZED||!window.DZ_IS_ADMIN||!db||!user)return;
 const button=$('session-create-manual'),save=$('session-save'),read=$('session-read');
 if(read.disabled||save.disabled)return;
 try{
  const fields=newPlayerFields();
  if($('session-file').files.length&&!window.confirm('Create this player without importing the selected TrackMan file?'))return;
  creatingManual=true;button.disabled=true;save.disabled=true;read.disabled=true;err('Creating player without TrackMan data...');
  const pid='p-'+crypto.randomUUID().replace(/-/g,''),ref=db.collection('players').doc(pid);
  let created=false;
  for(let attempt=0;attempt<24&&!created;attempt++){
   const random=new Uint32Array(1);crypto.getRandomValues(random);
   const publicId=String(100000+(random[0]%900000)),codeRef=db.collection('playerCodes').doc(publicId);
   created=await db.runTransaction(async tx=>{
    const [playerSnap,codeSnap]=await Promise.all([tx.get(ref),tx.get(codeRef)]);
    if(playerSnap.exists)throw Error('Player record already exists. Please retry.');
    if(codeSnap.exists)return false;
    tx.set(codeRef,{playerId:pid});
    tx.set(ref,{id:pid,publicId,...fields,sessions:0,dataType:'aggregate',summaryOnly:false,throwingHand:null,discardedUndefined:0,pitches:[],createdBy:user.email,updatedBy:user.email,updatedAt:firebase.firestore.FieldValue.serverTimestamp(),importHistory:[]});
    return true;
   });
  }
  if(!created)throw Error('Unable to reserve a unique six-digit ID. Please try again.');
  try{await window.DZ_RELOAD_ROSTER();close();await window.DZ_OPEN_PLAYER(pid);}
  catch(e){close();window.alert('Player created. Reload the portal to open the profile.');}
 }catch(e){err(e);}finally{creatingManual=false;button.disabled=false;save.disabled=false;read.disabled=false;}
};
$('cloud-add-player').onclick=()=>open('new');
$('cloud-update-player').onclick=()=>open('update',window.DZ_CURRENT_PLAYER());
$('session-cancel').onclick=close;
$('session-import-overlay').onclick=e=>{if(e.target===$('session-import-overlay'))close();};
$('session-add-pitch').onclick=()=>{const k=Object.keys(names).find(k=>!rows.some(r=>r.key===k));if(k){rows.push(empty(k));render();$('session-review').style.display='block';}};
$('session-file').addEventListener('change',()=>{$('session-date').value='';$('session-admin-override').checked=false;reportPlayerName=null;sessionDate=null;refreshOverrideWarning();});
$('session-date').addEventListener('change',refreshOverrideWarning);
$('session-admin-override').addEventListener('change',refreshOverrideWarning);
$('session-override-cancel').addEventListener('click',()=>{
 clearOverrideConfirmation();
 err('Override confirmation cancelled. No changes were saved.');
});
$('session-override-approve').addEventListener('click',()=>{
 if(!window.DZ_IS_ADMIN||!overrideSelected()||!overridePendingKey)return;
 const enteredDate=$('session-date').value.trim();
 const key=overrideKey(mismatches(enteredDate),enteredDate);
 if(key!==overridePendingKey){
   clearOverrideConfirmation();
   err('The report or selected date changed. Review and save again.');
   return;
 }
 overrideConfirmationKey=key;
 overridePendingKey=null;
 $('session-override-confirm').style.display='none';
 $('session-save').click();
});
$('session-read').onclick=async()=>{
 const file=$('session-file').files[0];if(!file)return err('Select a file first.');if(file.size>5000000)return err('Maximum file size is 5 MB.');fileName=file.name;fileHash='';pdfText='';reportFormat='count-summary';detectedThrowingHand=null;selectedSourceSessions=null;individualPitches=[];sessionDate=null;sessionFingerprint=null;reportPlayerName=null;const b=$('session-read');b.disabled=true;
 try{const bytes=await file.arrayBuffer(),hash=await crypto.subtle.digest('SHA-256',bytes);fileHash=[...new Uint8Array(hash)].map(x=>x.toString(16).padStart(2,'0')).join('');const ext=file.name.split('.').pop().toLowerCase();let data=ext==='pdf'?await pdf(file):ext==='csv'?csv(await file.text()):ext==='json'?JSON.parse(await file.text()):null;if(data&& !Array.isArray(data))data=data.pitches;if(!Array.isArray(data))throw Error('Unsupported file format.');const seen=new Set();rows=data.map(r=>reviewRow(r,ext==='csv')).filter(r=>{if(!r||seen.has(r.key))return false;seen.add(r.key);return true;});if(reportFormat==='individual-session'){
   if(!individualPitches.length || (!sessionDate && !window.DZ_IS_ADMIN))
     throw Error('Individual-session PDF is missing its pitch rows or session date.');
   const canonical=individualPitches.map(p=>[
     p.no,p.key,p.velo,p.spin,p.tilt,p.ivb,p.hb,p.ext,p.relHeight,p.relSide,p.spinEff
   ]);
   const bytes=new TextEncoder().encode((sessionDate||'source-date-unavailable')+'|'+JSON.stringify(canonical));
   const sha=await crypto.subtle.digest('SHA-256',bytes);
   sessionFingerprint=[...new Uint8Array(sha)].map(x=>x.toString(16).padStart(2,'0')).join('');
 }
 render();refreshOverrideWarning();$('session-review').style.display='block';$('session-pdf-text').textContent=pdfText.slice(0,25000);$('session-review-title').textContent=reportFormat==='pitch-type-summary'?'Review Pitch-Type Averages · Counts Not Supplied':reportFormat==='individual-session'?'Review Individual-Pitch Session · '+individualPitches.length+' Pitches':'Review Pitch Summary · One Session';
 $('session-import-warning').textContent=reportFormat==='pitch-type-summary'
   ? 'This PDF shows pitch-type averages but no pitch counts, usage percentages, maximum velocities or exact session count. The portal will NOT invent them. Uploads of this format replace the prior summary (with the prior values archived), NOT add a session or merge averages. Existing count-based profiles cannot be overwritten with this format.'
   : reportFormat==='individual-session'
     ? 'Verified '+individualPitches.length+' color-coded pitches against Trackman’s summary from '+sessionDate+'. Pitch-type averages are computed from measured rows, ignoring missing cells; review before saving. Raw measurements will be archived with this session.'
     : individualPitches.length>600?'This CSV exceeds 600 pitches. Only averages will be saved. Split the file into sessions to retain individual pitches.'
     : individualPitches.length?individualPitches.length+' recognized CSV pitches. Individual flight measurements are saved with this session. Edits to averages do not change the original measurements.'
     : 'Only the selected new session may be uploaded. If this PDF includes multiple sessions, export a single new session instead.';
 err(mismatches().length&&window.DZ_IS_ADMIN?'Name/date discrepancy detected. Review the data, enable Admin Override, and confirm before saving.':rows.length?'Review every field; correct or add missing data before saving.':'No reliable summary found. Add pitch types and enter values manually using the PDF text below.');}
 catch(e){rows=[];render();refreshOverrideWarning();const why=String(e?.message||e);const unsafe=/CSV contains multiple pitchers|The report is for |This PDF contains .* selected sessions|Trackman individual-session import failed:|Individual-session PDF is missing/.test(why);if(unsafe){fileHash='';$('session-review').style.display='none';err(why+' No changes were saved.');}else{$('session-review').style.display='block';err('Extraction incomplete: '+why+'. You may add pitch types manually if the report is for the correct player.');}}
 finally{b.disabled=false;}
};
$('session-save').onclick=async()=>{
 try{
 if(!window.DZ_AUTHORIZED||!window.DZ_CAN_UPLOAD)throw Error('Only administrators and pitching coaches can upload Trackman files.');
 if(!fileHash)throw Error('Read a file first.');
 if(!rows.length)throw Error('Add at least one pitch type.');
 const invalidTiming=$('session-pitch-rows').querySelector([...timing,'vaa'].map(f=>'input:invalid[aria-label$=" '+f+'"]').join(','));
 if(invalidTiming){invalidTiming.reportValidity();throw Error('Check the highlighted measurement and its units.');}
 const seen=new Set();for(const r of rows){if(seen.has(r.key))throw Error('Duplicate pitch type');seen.add(r.key);if(reportFormat!=='pitch-type-summary'&&(!Number.isInteger(r.n)||r.n<1))throw Error(r.name+': pitch count must be a positive integer');
 if(reportFormat==='pitch-type-summary')r.n=null;if(r.velo==null||r.velo<20||r.velo>120)throw Error(r.name+': average velocity must be 20–120 mph');if(r.veloMax!=null&&r.veloMax<r.velo)throw Error(r.name+': max velocity is below average');for(const f of ['strike','strikeExt','out'])if(r[f]!=null&&(r[f]<0||r[f]>100))throw Error(r.name+': invalid '+f);}
 const enteredDate=$('session-date').value.trim();
 const isHistoricalImport=reportFormat==='pitch-type-summary'||selectedSourceSessions>1;
 if(!isHistoricalImport && (!window.DZ_HISTORY_MATH?.getDay(enteredDate) ||
     window.DZ_HISTORY_MATH.getDay(enteredDate)>window.DZ_HISTORY_MATH.getDay((()=>{const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');})())))
   throw Error('Enter a valid session date on or before today to track this session. Use the date from the report.');
 const problems=mismatches(enteredDate);
 const decision=policy().approval(problems,window.DZ_IS_ADMIN===true,overrideSelected());
 if(!decision.allowed)throw Error(decision.message);
 if(decision.needsConfirmation){
   const key=overrideKey(problems,enteredDate);
   if(overrideConfirmationKey!==key){
     overrideConfirmationKey=null;
     overridePendingKey=key;
     const summary=problems.map(issue=>issue.type==='name'
       ? 'Name: '+issue.source+' → '+issue.target
       : 'Date: '+(issue.source||'not in PDF')+' → '+issue.target).join(' · ');
     $('session-override-summary').textContent=summary+' · Confirm this file belongs to the selected player. Your approval will be logged.';
     $('session-override-confirm').style.display='block';
     err('Review the override details beside Save.');
     return;
   }
 }
 clearOverrideConfirmation();
 const overrideAudit=problems.length?{
   types:problems.map(p=>p.type),sourcePlayerName:reportPlayerName||null,
   profileName:mode==='update'?PLAYERS[id]?.name:null,
   sourceDate:sessionDate||null,selectedDate:enteredDate,
   approvedBy:user.email.toLowerCase(),approvedAt:new Date().toISOString()
 }:null;
 const sessionKind=isHistoricalImport?'historical':'single';
 const savedDate=isHistoricalImport?null:enteredDate;
 const fieldsForNewPlayer=mode==='new'?newPlayerFields():null;
 // New players use opaque internal document keys. Their separate six-digit ID is the permanent share link.
 if(rows.length>8)throw Error('This report has more than eight pitch types. Remove the unwanted types from the review table before saving (up to 8 supported per profile).');
 if(mode==='update'){
   const existing=PLAYERS[id];
   if(!dzNoTrackman(existing)&&Boolean(existing?.summaryOnly)!==(reportFormat==='pitch-type-summary')){
     throw Error('Cannot combine a multi-session averages report with a count-based player profile: the data are not mathematically compatible. Please use a count-based single-session report for this player, or create a separate summary profile.');
   }
 }
 const pid=mode==='new'?'p-'+crypto.randomUUID().replace(/-/g,''):id;
 const ref=db.collection('players').doc(pid),now=firebase.firestore.FieldValue.serverTimestamp(),incoming=rows.map(r=>({...r,name:names[r.key]})).sort((a,b)=>b.n-a.n);
 const sessionKey='session-'+(sessionFingerprint||fileHash).slice(0,40);
 const sessionRef=ref.collection('sessions').doc(sessionKey);
 // Per-metric valid sample counts prevent missing Trackman readings from
 // diluting newer window averages. Historic legacy aggregates lack these counts.
 if(reportFormat==='individual-session'){
   for(const p of incoming){
     const measurements=individualPitches.filter(row=>row.key===p.key);
     p.validCounts={};
     for(const field of ['velo','spin','ivb','hb','ext','relHeight','relSide','spinEff']){
       p.validCounts[field]=measurements.filter(row=>typeof row[field]==='number'&&Number.isFinite(row[field])).length;
       if(p.validCounts[field]===0 && p[field]!=null)
         p.validCounts[field]=p.n; // manually reviewed replacement value
     }
   }
 }
 const sessionRecord={
   id:sessionKey,kind:sessionKind,date:savedDate,importedAt:new Date().toISOString(),
   label:sessionKind==='historical'?'Historical multi-session / undated summary':null,
   file:fileName,sha256:fileHash,reportFormat,
   sessionFingerprint:sessionFingerprint||null,
   sourceSessionCount:sessionKind==='single'?1:selectedSourceSessions,
   pitches:incoming.map(p=>({...p})),
   pitchData:reportFormat==='individual-session'?individualPitches.map(p=>({...p})):csvPitches(rows),
   importedBy:user.email,
   ...(overrideAudit?{adminOverride:overrideAudit}:{})
 };
 const audit={file:fileName,sha256:fileHash,by:user.email,at:new Date().toISOString(),
   reportFormat,sourceSessionCount:reportFormat==='pitch-type-summary'?null:(selectedSourceSessions||1),
   pitchCount:reportFormat==='pitch-type-summary'?null:incoming.reduce((s,r)=>s+r.n,0),
   ...(overrideAudit?{adminOverride:overrideAudit}:{})};
 // Keep the individual rows only on the immutable session, outside /players.
 if(sessionRecord.pitchData.length)audit.pitchDataStoredInSession=true;
 if(reportFormat==='individual-session'){
   if(!sessionFingerprint||!individualPitches.length||(!sessionDate&&!overrideAudit))
     throw Error('Re-read this individual session PDF before saving.');
   if(individualPitches.length>600)
     throw Error('Session has more than 600 individual pitches; split the export to keep the player record safe.');
   audit.sessionDate=sessionDate;
   audit.sessionFingerprint=sessionFingerprint;
 }
 if(reportFormat==='pitch-type-summary'&&mode==='update'&&!dzNoTrackman(PLAYERS[id])){
   if(!window.confirm('Replace this player\'s prior pitch-type averages with this report? The previous averages will remain in the import history, and scouting grades/notes will be preserved. Pitch counts and usage are not available in this report.'))return;
 }
 $('session-save').disabled=true;err('Saving shared player data...');
 if(mode==='new'){
   let created=false;
   for(let attempt=0;attempt<24&&!created;attempt++){
     const random=new Uint32Array(1);crypto.getRandomValues(random);
     const publicId=String(100000+(random[0]%900000));
     const codeRef=db.collection('playerCodes').doc(publicId);
     created=await db.runTransaction(async tx=>{
       const [playerSnap,codeSnap,sessionSnap]=await Promise.all([tx.get(ref),tx.get(codeRef),tx.get(sessionRef)]);
       if(sessionSnap.exists)throw Error('This session already exists in the database.');
       if(playerSnap.exists)throw Error('Player record already exists. Please retry.');
       if(codeSnap.exists)return false; // reserve a different six-digit number
       tx.set(codeRef,{playerId:pid});
       tx.set(ref,{id:pid,publicId,...fieldsForNewPlayer,sessions:1,dataType:'aggregate',summaryOnly:reportFormat==='pitch-type-summary',throwingHand:detectedThrowingHand,discardedUndefined:0,pitches:incoming,createdBy:user.email,updatedBy:user.email,updatedAt:now,importHistory:[audit]});
       tx.set(sessionRef,sessionRecord);
       return true;
     });
   }
   if(!created)throw Error('Unable to reserve a unique six-digit ID. Please try again.');
 }else{
   await db.runTransaction(async tx=>{
     const baselineRef=ref.collection('sessions').doc('fall-2026-baseline');
     const [snap,existingSession,baselineSnap]=await Promise.all([
       tx.get(ref),tx.get(sessionRef),tx.get(baselineRef)
     ]);
     if(existingSession.exists)throw Error('This session is already stored for this player.');
     if(!snap.exists)throw Error('Player no longer exists');
     const old=snap.data();
     const firstImport=dzNoTrackman(old);
     if(!firstImport&&Boolean(old.summaryOnly)!==(reportFormat==='pitch-type-summary'))
       throw Error('Profile report type changed; reload the roster and retry. Averages-only and counted reports cannot be combined.');
     if(old.inactive===true)throw Error('This player is inactive. An administrator must reactivate the profile before uploading another session.');
     if(old.dataType!=='aggregate')throw Error('Raw pitch-log players cannot yet receive aggregate session uploads.');
     const history=Array.isArray(old.importHistory)?old.importHistory.slice(-49):[];
     if(history.some(h=>h.sha256===fileHash ||
       (sessionFingerprint&&h.sessionFingerprint===sessionFingerprint)))
       throw Error('This Trackman session has already been imported for this player.');
     if(!baselineSnap.exists&&!firstImport){
       // The first post-upgrade upload atomically freezes all pre-existing
       // aggregate data. Its source dates are unknown, so it NEVER qualifies
       // as an individual session in 60-day / 365-day windows.
       tx.set(baselineRef,{
         id:'fall-2026-baseline',kind:'baseline',date:null,
         label:'Fall 2026 Baseline',importedAt:new Date().toISOString(),
         reportFormat:'legacy-aggregate',pitches:(old.pitches||[]).map(p=>({...p})),
         sourceSessionCount:old.sessions||null,
         pitchData:[],importedBy:user.email
       });
     }
     tx.set(sessionRef,sessionRecord);
     if(firstImport){
       // No fabricated baseline or prior session. The first real report determines the data format.
       history.push(audit);
       tx.update(ref,{pitches:incoming,sessions:1,summaryOnly:reportFormat==='pitch-type-summary',throwingHand:detectedThrowingHand,updatedBy:user.email,updatedAt:now,importHistory:history});
     }else if(reportFormat==='pitch-type-summary'){
       // Preserve the previous snapshot inside the existing allowed audit
       // field, and replace rather than falsely adding unknown pitch counts.
       audit.replacedSnapshot=old.pitches;
       history.push(audit);
       tx.update(ref,{pitches:incoming,sessions:old.sessions+1,updatedBy:user.email,updatedAt:now,importHistory:history});
     }else{
       history.push(audit);
       tx.update(ref,{pitches:merge(old.pitches,incoming),sessions:old.sessions+1,updatedBy:user.email,updatedAt:now,importHistory:history});
     }
   });
 }
 await window.DZ_RELOAD_ROSTER();
 // The calendar is derived from immutable dated single-session records.
 // Invalidate the visible month immediately after a successful import.
 if(sessionKind==='single')window.DZ_PITCH_COUNTS_REFRESH?.(pid);
 close();if(mode==='new')await window.DZ_OPEN_PLAYER(pid);else await showPlayer(pid);
 }catch(e){err(e);}finally{$('session-save').disabled=false;}
};
window.DZ_IMPORTER_INIT=({firestore,currentUser})=>{db=firestore;user=currentUser;};
})();