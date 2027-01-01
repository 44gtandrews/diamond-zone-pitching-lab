/* Personal pitch simulations. No roster, session or profile dependencies. */
(function(){
'use strict';
const LIMIT=10;
const presets=[
 // name, color, velocity, RHP break, IVB, example RPM and efficiency
 ['Fastball','#f25760',90,9,17,2300,90],
 ['Slider','#e2c34f',82,-6,2,2500,25],
 ['Changeup','#52bc89',81,15,7,1600,80],
 ['Sinker','#f29a4b',89,16,9,2100,85],
 ['Cutter','#dfaa81',86,-2,10,2350,45],
 ['Curveball','#5299ec',76,-10,-12,2500,70],
 ['Sweeper','#c4d263',79,-17,3,2550,70],
 ['Splitter','#28c9c6',84,7,3,1250,45],
 ['Knuckleball','#b294e3',68,0,0,60,0],
 ['Custom','#b6dcee',85,0,0,2000,90]
];
const mainFields=[
 ['velo','Velo','mph',20,120],['hb','HB','in',-60,60],['ivb','IVB','in',-60,60],
 ['relHeight','Release height','ft',1,9],['relSide','Release side','ft',-5,5],['ext','Extension','ft',1,12]
];
const optionalFields=[
 ['vra','Vertical release','°',-25,25],['hra','Horizontal release','°',-25,25],
 ['plateHeight','Plate height','ft',-2,12],['plateSide','Plate side','ft',-8,8],
 ['vaa','Vertical approach','°',-25,25],['zoneTime','Flight time','s',.15,1.6]
];
const spinFields=[['spin','Spin rate','rpm',0,6000],['axis','Spin axis','°',0,360],['spinEff','Efficiency','%',0,100]];
const fields=[...mainFields,...optionalFields,...spinFields];
const optionalKeys=new Set([...optionalFields,...spinFields].map(([key])=>key));
const inRange=(v,min,max)=>Number.isFinite(v)&&v>=min&&v<=max;
const validName=(v,n)=>typeof v==='string'&&v.trim().length>0&&v.length<=n;
const validPoint=p=>p&&inRange(p.x,-1000,1000)&&inRange(p.y,-1000,1000);
const eligible=(authorized,role)=>authorized===true&&['admin','pitching_coach'].includes(role);

const tiltFromBreak=(hb,ivb)=>hb||ivb?(360+Math.round(Math.atan2(hb,ivb)*360/Math.PI)/2)%360:0;
function newPitch(index,key,hand,release={}){
 const [name,color,velo,hb,ivb]=presets[index],sign=hand==='L'?-1:1;
 return {key,name,color,velo,hb:hb*sign,ivb,relHeight:release.relHeight??5.8,
  relSide:release.relSide??1.8*sign,ext:release.ext??6};
}
function setMode(p,mode){
 if(mode==='spin'){
  // Fill gaps on first use for older libraries and preserve explicit zeros.
  const sample=presets.find(([name])=>name===p.name)??presets.at(-1);
  p.spin??=sample[5];p.spinEff??=sample[6];p.axis??=tiltFromBreak(p.hb,p.ivb);
 }
 p.mode=mode;
}
function starter(){
 return {version:1,name:'New arsenal',hand:'R',mound:60.5,aim:null,tunnel:[],
  pitches:[]};
}
function mirror(draft){
 draft.hand=draft.hand==='R'?'L':'R';
 for(const p of draft.pitches){
  for(const key of ['relSide','hb','hra','plateSide'])if(p[key]!=null)p[key]=-p[key];
  if(p.axis!=null)p.axis=360-p.axis;
 }
 if(draft.aim)draft.aim.x*=-1;
 for(const slot of draft.tunnel)slot.x*=-1;
}

// Copy only supported, validated inputs across the database boundary in either
// direction. Cached flight paths, DOM state and unknown fields never persist.
function cleanArsenal(d){
 if(d?.version!==1||!validName(d.name,80)||!['R','L'].includes(d.hand)||
    !inRange(d.mound,40,65)||!Array.isArray(d.pitches)||!d.pitches.length||
    d.pitches.length>LIMIT||!Array.isArray(d.tunnel)||d.tunnel.length>LIMIT||
    (d.aim!==null&&!validPoint(d.aim)))return null;
 const pitches=[],keys=new Set(),tunnel=[];
 for(const p of d.pitches){
  if(!p||typeof p.key!=='string'||!/^p([1-9]|10)$/.test(p.key)||keys.has(p.key)||
     !validName(p.name,32)||typeof p.color!=='string'||!/^#[0-9a-f]{6}$/i.test(p.color))return null;
  keys.add(p.key);
  const copy={key:p.key,name:p.name.trim(),color:p.color};
  if(p.mode!==undefined){
   if(!['movement','spin'].includes(p.mode))return null;
   copy.mode=p.mode;
  }
  if(p.mode==='spin'&&spinFields.some(([field])=>p[field]==null))return null;
  for(const [field,,,lo,hi] of fields){
   if(p[field]==null&&optionalKeys.has(field))continue;
   if(!inRange(p[field],lo,hi))return null;
   copy[field]=p[field];
  }
  pitches.push(copy);
 }
 for(const item of d.tunnel){
  if(!validPoint(item)||!keys.has(item.key)||typeof item.manual!=='boolean')return null;
  tunnel.push({key:item.key,manual:item.manual,x:item.x,y:item.y});
 }
 return {version:1,name:d.name.trim(),hand:d.hand,mound:d.mound,pitches,
  aim:d.aim&&{x:d.aim.x,y:d.aim.y},tunnel};
}

function library(db,uid){
 const records=db.collection('pitchSandboxes').doc(uid).collection('arsenals');
 // Check the revision inside the transaction so another device can't silently
 // overwrite a newer arsenal, recreate a deletion or delete someone else's edit.
 async function commit(current,draft,active){
  const ref=current?records.doc(current.id):records.doc();
  const revision=(current?.revision||0)+1;
  await db.runTransaction(async tx=>{
   const snap=await tx.get(ref);
   if(!active())throw Error('Session ended');
   if(current?(!snap.exists||snap.data().revision!==current.revision):snap.exists)
    throw Error('revision-conflict');
   if(draft)tx.set(ref,{...draft,revision,updatedAt:firebase.firestore.FieldValue.serverTimestamp()});
   else tx.delete(ref);
  });
  return {id:ref.id,revision,draft};
 }
 async function list(){
  const snap=await records.get({source:'server'});
  const saved=[];
  for(const doc of snap.docs){
   const data=doc.data(),draft=cleanArsenal(data);
   if(draft&&Number.isSafeInteger(data.revision)&&data.revision>0)
    saved.push({id:doc.id,revision:data.revision,draft,updated:data.updatedAt?.toMillis?.()||0});
  }
  saved.sort((a,b)=>b.updated-a.updated);
  return {saved,skipped:snap.docs.length-saved.length};
 }
 return {list,commit};
}
if(typeof module!=='undefined'&&module.exports){
 module.exports={eligible,starter,newPitch,mirror,cleanArsenal,library,setMode};return;
}

const page=document.getElementById('view-sandbox');
const status=document.getElementById('sandbox-status');
const editor=document.getElementById('sandbox-editor').attachShadow({mode:'open'});
const stage=document.getElementById('sandbox-arsenal').attachShadow({mode:'open'});
const $=id=>editor.getElementById(id);
const userId=()=>window.firebase?.auth().currentUser?.uid;
let session=null;
function canOpen(){
 return eligible(window.DZ_AUTHORIZED,window.DZ_ROLE)&&!!window.DZ_SESSIONS_DB&&!!userId();
}
function confirmExit(){
 return !session?.dirty||window.confirm('Leave Pitch Sandbox and discard unsaved changes?');
}
function close(){
 const previous=session;
 session=null;
 previous?.unsubscribe?.();
 previous?.viewer?.dispose();
 editor.replaceChildren();stage.replaceChildren();
 stage.host.inert=false;
 page.hidden=true;status.replaceChildren();
}
function failed(message){
 close();page.hidden=false;
 const retry=document.createElement('button');
 retry.type='button';retry.className='cloud-button secondary';retry.textContent='Try again';
 retry.onclick=open;
 status.append(message+' ',retry);
}
async function open(){
 if(!canOpen())return;
 close();
 const uid=userId(),db=window.DZ_SESSIONS_DB;
 const current=session={dirty:false,url:location.href};
 const active=()=>session===current&&canOpen()&&uid===userId()&&db===window.DZ_SESSIONS_DB;
 page.hidden=false;
 status.textContent='Loading your saved arsenals…';
 try{
  const store=library(db,uid);
  // Require a successful server-authorized list before mounting any controls.
  const {saved,skipped}=await store.list();
  if(!active())return;
  // Revoke an already-open editor if the approval changes in another session.
  const revoke=()=>{
   if(!active())return;
   close();
   location.reload();
  };
  const email=firebase.auth().currentUser.email.toLowerCase();
  current.unsubscribe=db.collection('allowlist').doc(email).onSnapshot(doc=>{
   if(!active()||doc.metadata.fromCache)return;
   const access=doc.data();
   if(!access?.active||access.role!==window.DZ_ROLE||
      (access.manualVerifiedUid&&access.manualVerifiedUid!==uid))revoke();
  },err=>{if(err.code==='permission-denied')revoke();});
  status.textContent=skipped?'Some saved arsenals could not be read. They are unchanged.':'';
  mountEditor(current,active,store,saved);
 }catch(err){
  if(!active())return;
  console.warn('Pitch Sandbox could not open',err.code||err.name);
  failed(err.code==='permission-denied'?'Pitch Sandbox access denied.':'Could not open Pitch Sandbox. Check your connection.');
 }
}
window.addEventListener('beforeunload',e=>{
 if(session?.dirty){e.preventDefault();e.returnValue='';}
});
window.DZ_PITCH_SANDBOX=Object.freeze({canOpen,open,close,confirmExit,url:()=>session?.url});

function mountEditor(state,active,store,saved){
 let current=null,draft,index=0,busy=false,frame=0;
 function numberFields(items,optional=false){
  return items.map(([key,label,unit,min,max])=>
   '<label><span>'+label+' <small>'+unit+'</small></span>'+
   '<input type="number" id="'+key+'" min="'+min+'" max="'+max+'" step="any" '+
   (optional?'placeholder="—"':'required')+'></label>').join('');
 }
 editor.innerHTML=`<link rel="stylesheet" href="./pitch-sandbox.css?v=title1">
 <form autocomplete="off" novalidate>
 <fieldset id="controls">
  <header>
   <div class="heading">
    <h1>Pitch Sandbox</h1>
    <button id="toggle" type="button" aria-expanded="true" aria-controls="builder">Hide editor</button>
    <p id="privacy">Private to your account. Player profiles stay unchanged.</p>
   </div>
   <div class="library"><label>My arsenals<select id="saved"></select></label>
    <button id="new" type="button">New arsenal</button></div>
  </header>
  <div id="builder">
  <div class="settings">
   <label class="title">Arsenal name<input id="name" type="text" required maxlength="80" pattern=".*\\S.*"></label>
   <label>Throws<select id="hand" title="Changing hands mirrors horizontal values and targets">
    <option value="R">RHP</option><option value="L">LHP</option></select></label>
   <label><span>Mound <small>ft</small></span><input type="number" id="mound" min="40" max="65" step="any" list="mounds" required></label>
   <datalist id="mounds"><option value="46"><option value="50"><option value="54"><option value="60.5"></datalist>
   <div class="actions">
    <button type="submit" id="save">Save arsenal</button>
    <button type="button" id="copy">Save a copy</button>
    <button type="button" id="delete" class="danger" aria-label="Delete saved arsenal">Delete</button>
   </div>
  </div>
  <section aria-label="Pitch editor">
   <div class="strip">
    <div id="pitches" role="group" aria-label="Edit a pitch"></div>
    <select id="add" aria-label="Add pitch from preset"></select>
   </div>
   <fieldset id="pitchFields">
   <div class="physics">
    <div role="group" aria-label="Movement model for this pitch" id="modes">
     <button type="button" id="movementMode" aria-pressed="true">Movement Mode</button>
     <button type="button" id="spinMode" aria-pressed="false">Spin Mode</button>
    </div>
    <p id="modeHint">Enter HB and IVB directly. Spin settings only change the seams.</p>
   </div>
   <div class="fields">
    <div class="pitchName"><label for="pitchName">Pitch name</label><span class="swatch"><input type="color" aria-label="Pitch color" id="color">
    <input type="text" id="pitchName" required maxlength="32" pattern=".*\\S.*"></span></div>
    ${numberFields(mainFields)}
   </div>
   <div id="prediction" hidden>
    <div id="spinInputs" class="fields">${numberFields(spinFields,true)}</div>
    <div class="tilt">
     <label for="tiltSlider">Tilt <output id="clock" for="axis tiltSlider"></output></label>
     <input id="tiltSlider" type="range" min="0" max="360" step=".5" aria-label="Tilt clockwise from 12 o’clock">
     <output id="activeRPM" for="spin spinEff"></output>
    </div>
    <p>Pitcher’s view · 0° up, 90° right, 180° down, 270° left. Estimates exclude seam-shifted wake.</p>
   </div>
   <div class="pitchTools">
    <details id="advanced"><summary>More inputs</summary>
     <div id="seamInputs"></div>
     <div class="fields">${numberFields(optionalFields,true)}</div>
     <p>Optional. Release angles take priority over plate location and approach angle.</p>
    </details>
    <div class="pitchActions">
     <button type="button" id="duplicate">Duplicate pitch</button>
     <button type="button" id="remove" class="danger">Remove pitch</button>
    </div>
   </div>
   </fieldset>
  </section>
  </div>
  <div class="foot"><p>HB and release side are positive to the pitcher’s right. Switching hands mirrors the arsenal.</p>
   <p id="result" role="status" aria-live="polite"></p></div>
 </fieldset>
 </form>`;
 const form=editor.querySelector('form');
 const selected=()=>draft.pitches[index];
 $('toggle').onclick=()=>{
  const hide=!$('builder').hidden;
  if(hide&&!valid())return;
  $('builder').hidden=hide;
  $('controls').classList.toggle('compact',hide);
  $('toggle').setAttribute('aria-expanded',String(!hide));
  $('toggle').textContent=hide?'Edit pitches':'Hide editor';
 };
 function result(message,error=false){
  $('result').textContent=message;
  $('result').classList.toggle('warning',error);
 }
 function dirty(){
  state.dirty=true;
  result('Unsaved changes');
 }
 function valid(){
  if(form.checkValidity())return true;
  if($('advanced').querySelector(':invalid'))$('advanced').open=true;
  form.reportValidity();return false;
 }
 function updateSaved(){
  const selector=state.viewer?.selector;
  for(const menu of [$('saved'),selector]){
   if(!menu)continue;
   menu.replaceChildren(...saved.map(item=>new Option(item.draft.name,item.id)));
   if(!current)menu.prepend(new Option('Unsaved arsenal',''));
   menu.value=current?.id||'';
   menu.disabled=menu.length<2;
   if(menu===selector)menu.hidden=menu.disabled;
   menu.onchange=()=>{
    const record=saved.find(item=>item.id===menu.value);
    if(record&&active()&&!busy&&(!state.dirty||window.confirm('Switch arsenals and discard unsaved changes?')))load(record);
    else menu.value=current?.id||'';
   };
  }
  $('copy').disabled=$('delete').disabled=!current;
 }
 function renderTabs(){
  const group=$('pitches');
  group.replaceChildren();
  for(const [i,p] of draft.pitches.entries()){
   const b=document.createElement('button');
   b.type='button';b.textContent=p.name;
   b.style.setProperty('--pitch',p.color);
   b.setAttribute('aria-pressed',String(i===index));
   b.onclick=()=>{if(i!==index&&valid()){index=i;showPitch();}};
   group.append(b);
  }
  const full=draft.pitches.length===LIMIT;
  $('add').disabled=$('duplicate').disabled=full;
  $('remove').disabled=draft.pitches.length===1;
  $('add').replaceChildren(new Option(full?'10 pitches':'+ Add pitch',''),
    ...presets.map(([name],i)=>new Option(name,i)));
  $('add').value='';
 }
 function updateBreak(){
  const p=selected();
  if(p?.mode!=='spin')return;
  const estimated=window.DZ_ARSENAL.spinBreak(p,draft.mound);
  for(const key of ['hb','ivb'])$(key).value=String(+estimated[key].toFixed(1));
  $('clock').textContent=window.DZ_ARSENAL.clockLabel(p.axis);
  $('tiltSlider').value=p.axis;
  $('tiltSlider').setAttribute('aria-valuetext',$('clock').textContent+' tilt');
  $('activeRPM').textContent=Math.round(p.spin*p.spinEff/100)+' active rpm';
 }
 function showPitch(){
  const p=selected();
  $('pitchFields').disabled=$('pitchFields').hidden=$('save').disabled=$('toggle').disabled=!p;
  if(!p){
   renderTabs();
   $('pitches').textContent='Add your first pitch to start.';
   return;
  }
  const spin=p.mode==='spin';
  $('movementMode').setAttribute('aria-pressed',String(!spin));
  $('spinMode').setAttribute('aria-pressed',String(spin));
  $('modeHint').textContent=spin?'Spin predicts HB and IVB. Your manual values are kept.':
   'Enter HB and IVB directly. Spin settings only change the seams.';
  $('prediction').hidden=!spin;
  const fieldsBox=$('spinInputs');
  if(spin)$('prediction').prepend(fieldsBox);else $('seamInputs').append(fieldsBox);
  for(const [key] of spinFields)$(key).required=spin;
  for(const key of ['hb','ivb']){
   $(key).readOnly=spin;
   $(key).previousElementSibling.firstChild.textContent=(spin?'Est. ':'')+key.toUpperCase()+' ';
  }
  $('pitchName').value=p.name;
  $('color').value=p.color;
  for(const [key] of fields)$(key).value=p[key]??'';
  updateBreak();renderTabs();
  state.viewer?.focusPitch(p.key);
 }
 for(const mode of ['movement','spin'])$(mode+'Mode').onclick=()=>{
  const p=selected();
  if((p.mode??'movement')===mode||!valid())return;
  setMode(p,mode);showPitch();preview();
 };
 function load(record){
  cancelAnimationFrame(frame);
  if(!record){
   state.viewer?.dispose();state.viewer=null;stage.replaceChildren();
  }
  current=record||null;
  draft=current?cleanArsenal(current.draft):starter();
  index=0;state.dirty=false;
  $('name').value=draft.name;$('hand').value=draft.hand;$('mound').value=draft.mound;
  $('advanced').open=false;
  if(state.viewer)state.viewer.update(draft);
  showPitch();
  result(current?'Saved':'');
  if(selected()&&!state.viewer)mountViewer();
  else updateSaved();
 }
 function mountViewer(){
  state.viewer=window.DZ_ARSENAL.mountSandbox(stage,active,draft,change=>{
   if(!active()||busy)return;
   Object.assign(draft,change);dirty();
  });
  updateSaved();
 }
 function preview(){
  dirty();
  if(!selected())return;
  updateBreak();
  if(!state.viewer){mountViewer();return;}
  cancelAnimationFrame(frame);
  frame=requestAnimationFrame(()=>{if(active())state.viewer.update(draft);});
 }
 // Retain the last valid preview during intermediate number entry (e.g. "-").
 form.oninput=e=>{
  const el=e.target;
  if(el.tagName!=='INPUT')return;
  dirty();
  if(el.id==='name')state.viewer?.rename(el.value);
  if(!el.validity.valid){result('Check highlighted fields before saving.',true);return;}
  if(el.id==='name'){draft.name=el.value;return;}
  if(el.id==='tiltSlider'){
   $('axis').value=el.value;
   selected().axis=el.valueAsNumber;
  }else if(el.id==='mound')draft.mound=el.valueAsNumber;
  else if(el.id==='pitchName'||el.id==='color'){
   const p=selected();
   if(el.id==='pitchName')p.name=el.value;else p.color=el.value;
   const b=$('pitches').children[index];
   b.textContent=p.name;b.style.setProperty('--pitch',p.color);
  }else if(el.value==='')delete selected()[el.id];
  else selected()[el.id]=el.valueAsNumber;
  preview();
 };
 $('hand').onchange=()=>{
  if(!valid()){$('hand').value=draft.hand;return;}
  if($('hand').value!==draft.hand){mirror(draft);showPitch();preview();}
 };
 function addPitch(p){
  if(draft.pitches.length>=LIMIT||!valid())return;
  let id=1;
  while(draft.pitches.some(item=>item.key==='p'+id))id++;
  p.key='p'+id;
  draft.pitches.push(p);index=draft.pitches.length-1;
  showPitch();preview();$('pitchName').select();
 }
 $('add').onchange=()=>{
  const choice=$('add').value;
  if(choice!=='')addPitch(newPitch(Number(choice),'',draft.hand,selected()));
  $('add').value='';
 };
 $('duplicate').onclick=()=>{
  const p=selected();
  const color=presets.find(([,c])=>draft.pitches.every(item=>item.color!==c))?.[1]||p.color;
  addPitch({...p,name:p.name.trim().slice(0,27)+' copy',color});
 };
 $('remove').onclick=()=>{
  if(draft.pitches.length<=1)return;
  const p=selected();
  if(!window.confirm('Remove '+p.name+' from this arsenal?'))return;
  draft.pitches.splice(index,1);
  draft.tunnel=draft.tunnel.filter(item=>item.key!==p.key);
  index=Math.min(index,draft.pitches.length-1);
  showPitch();preview();
 };
 $('new').onclick=()=>{if(confirmExit()){load(null);$('name').select();}};
 async function write(action){
  if(!active()||busy)return;
  const removing=action==='delete',copy=action==='copy';
  if((removing||copy)&&!current)return;
  if(removing&&!window.confirm('Delete “'+current.draft.name+'” from your saved arsenals?'+
    (state.dirty?' This also discards unsaved edits.':'')))return;
  if(!removing&&(!selected()||!valid()))return;
  const data=removing?null:cleanArsenal(draft);
  if(!removing&&!data){result('Check your arsenal inputs and try again.',true);return;}
  if(copy&&data.name===current.draft.name)data.name=data.name.slice(0,73)+' (copy)';
  busy=true;$('controls').disabled=true;stage.host.inert=true;
  result(removing?'Deleting…':'Saving…');
  try{
   const record=await store.commit(copy?null:current,data,active);
   if(!active())return;
   saved=saved.filter(item=>item.id!==record.id);
   if(removing){load(saved[0]);result('Arsenal deleted.');}
   else{
    saved.unshift(record);current=record;
    draft.name=data.name;$('name').value=data.name;
    state.viewer.rename(data.name);
    updateSaved();state.dirty=false;result(copy?'Copy saved':'Saved');
   }
  }catch(err){
   if(!active())return;
   if(err.code==='permission-denied'){
    result('The server denied this change. Check your access and inputs before retrying.',true);
    return;
   }
   result(err.message==='revision-conflict'
    ?'This arsenal changed on another device. Save a copy to keep your edits, or reload.'
    :'Could not save changes. Check your connection and try again.',true);
  }finally{
   if(active()){busy=false;$('controls').disabled=false;stage.host.inert=false;}
  }
 }
 form.onsubmit=e=>{e.preventDefault();void write('save');};
 $('copy').onclick=()=>write('copy');
 $('delete').onclick=()=>write('delete');
 load(saved[0]);
}
})();
