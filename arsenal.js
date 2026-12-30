/* DZ Arsenal. All pitch data comes from the current, authorized profile.
   No external services, extra player reads, writes or persistent viewer state. */
(function(){
'use strict';
function eligible(authorized,role,linkedId,player,id){
 return authorized===true && typeof id==='string' && !!id && !!player &&
   player.id===id && player.inactive!==true &&
   (role==='admin'||role==='pitching_coach'||(role==='player_parent'&&linkedId===id));
}

// Only known portal types and finite measurements reach the SVG and canvas.
// Values of zero are meaningful for both movement axes. Ignore blank cells.
function flightData(rows,types,handedness,rawPitches,player){
 const mound=moundDistance(player);
 const pitches=[],seen=new Set(),omitted=[];
 for(const p of rows){
  const type=types.find(t=>t.key===p.key);
  if(!type||type.key==='ot'||seen.has(type.key))continue;
  seen.add(type.key);
  if(![p.velo,p.hb,p.ivb].every(Number.isFinite)||p.velo<20||p.velo>120||
     Math.abs(p.hb)>60||Math.abs(p.ivb)>60){
   omitted.push(type.name);continue;
  }
  pitches.push({id:type.key,name:type.name,col:type.color,v:p.velo,h:p.hb,i:p.ivb});
 }
 // A shared weighted release isolates the effects of speed and break.
 const keys=new Set(pitches.map(p=>p.id));
 const data=(rawPitches||rows).filter(p=>keys.has(p.key));
 const estimates=[];
 function mean(field,min,max,group=data){
  let sum=0,n=0;
  for(const p of group){
   const v=p[field];
   if(!Number.isFinite(v)||v<min||v>max)continue;
   const weight=p.validCounts?.[field]??(p.n>0?p.n:1);
   if(!Number.isFinite(weight)||weight<=0)continue;
   sum+=v*weight;n+=weight;
  }
  return n?sum/n:null;
 }
 const side=mean('relSide',-5,5);
 const hand=handedness==='L'?-1:handedness==='R'?1:side<0?-1:1;
 const height=mean('relHeight',1,9),extension=mean('ext',1,12);
 if(!handedness)estimates.push('throwing hand');
 if(side===null)estimates.push('side');
 if(height===null)estimates.push('height');
 if(extension===null)estimates.push('extension');
 // Preserve per-type release for comparisons. Missing fields borrow the
 // profile mean, but an incomplete release may never produce a numeric gap.
 for(const pitch of pitches){
  const group=data.filter(p=>p.key===pitch.id);
  const sx=mean('relSide',-5,5,group),sy=mean('relHeight',1,9,group),ex=mean('ext',1,12,group);
  const missing=[];
  if(sx===null)missing.push('side');
  if(sy===null)missing.push('height');
  if(ex===null)missing.push('extension');
  pitch.zoneTime=mean('zoneTime',.15,1.6,group);
  pitch.zoneSpeed=mean('zoneSpeed',12,120,group);
  for(const f of ['vra','hra','vaa','haa'])pitch[f]=mean(f,-25,25,group);
  pitch.release={mound,releaseX:sx??hand*Math.abs(side??1.8),releaseY:sy??height??5.8,
   extension:ex??extension??6,missing};
 }
 return {pitches,omitted,estimates,hand,mound,releaseX:hand*Math.abs(side??1.8),
  releaseY:height??5.8,extension:extension??6};
}
// Depth is measured toward the front edge of home plate. Extension is
// measured from the rubber. Age 0 is the portal's code for a named level.
const ZONE_Y=2.6,TUNNEL_FT=23.8,PLATE_FT=17/12;
function moundDistance(player={}){
 const label=String(player.ageLabel||'').trim();
 if(/^(college|pro|coach|adult)\b/i.test(label))return 60.5;
 const age=Number(label.match(/^U?(\d{1,2})U?$/i)?.[1]??player.ageNum);
 return Number.isInteger(age)&&age>0&&age<=12?50:60.5;
}
const releaseDistance=(extension,mound=60.5)=>mound-PLATE_FT-extension;
const FPS=22/15,G=32.174;
const BALL_AREA=Math.PI*(.232/(2*Math.PI))**2;
// Drag per foot in still air. Standard density (kg/m³), Cd, mass (kg).
const DRAG=.5*1.225*.341*BALL_AREA/.145*.3048;

// Integrate x, y, velocity and time with downrange distance as the independent
// variable. Drag opposes velocity, gravity acts down, and the effective lift
// is perpendicular to velocity so break cannot inject kinetic energy.
function integrate(x,y,length,v,sx,sy,k,h,b,record=false){
 const vz=v/Math.hypot(1,sx,sy);
 const a=[x,y,sx*vz,sy*vz,vz,0],tmp=[],k1=[],k2=[],k3=[],k4=[];
 const steps=48,ds=length/steps,rows=record?[]:null;
 function rate(state,out){
  const u=state[2],w=state[3],z=state[4],q=Math.sqrt(u*u+w*w+z*z);
  out[0]=u/z;out[1]=w/z;
  out[2]=q*(h-k*u/z);
  out[3]=q*(b-k*w/z)-G/z;
  out[4]=-q*(k+(u*h+w*b)/z);
  out[5]=1/z;
 }
 function step(r,d){for(let j=0;j<6;j++)tmp[j]=a[j]+d*r[j]}
 for(let i=0;i<=steps;i++){
  if(!(a[4]>1&&a[4]<250))return null;
  if(record)rows.push({x:a[0],y:a[1],z:length*(i/steps-1),vx:a[2],vy:a[3],vz:a[4],t:a[5]});
  if(i===steps)break;
  rate(a,k1);step(k1,ds/2);rate(tmp,k2);step(k2,ds/2);
  rate(tmp,k3);step(k3,ds);rate(tmp,k4);
  for(let j=0;j<6;j++)a[j]+=ds*(k1[j]+2*k2[j]+2*k3[j]+k4[j])/6;
 }
 return {x:a[0],y:a[1],speed:Math.hypot(a[2],a[3],a[4])/FPS,seconds:a[5],rows};
}

// Solve the two horizontal/vertical constraints together. Reject unreachable
// combinations (e.g. an impossibly low speed) instead of inventing a path.
function solve(shoot,u,v,tx,ty){
 for(let i=0;i<9;i++){
  const a=shoot(u,v);
  if(!a)return null;
  const x=tx-a.x,y=ty-a.y;
  if(Math.max(Math.abs(x),Math.abs(y))<1e-11)return {u,v};
  const d=1e-7,c=shoot(u+d,v),e=shoot(u,v+d);
  if(!c||!e)return null;
  const xu=(c.x-a.x)/d,yu=(c.y-a.y)/d,xv=(e.x-a.x)/d,yv=(e.y-a.y)/d;
  const det=xu*yv-xv*yu;
  if(!(Math.abs(det)>1e-8))return null;
  u+=(x*yv-y*xv)/det;v+=(y*xu-x*yu)/det;
 }
 return null;
}

// Interpolate position in true elapsed time, using the velocity at each end
// of an integration step. The speed display uses the same curve's derivative.
function sample(path,t,velocity=false){
 const rows=path.rows,time=Math.max(0,Math.min(t,1))*path.seconds;
 let lo=0,hi=rows.length-1;
 while(hi-lo>1){
  const i=(lo+hi)>>1;
  if(rows[i].t<time)lo=i;else hi=i;
 }
 const a=rows[lo],b=rows[hi],dt=b.t-a.t,f=(time-a.t)/dt;
 function axis(x,y,u,v){
  const delta=(y-x)/dt,s=3*delta-2*u-v,r=u+v-2*delta;
  return velocity?u+f*(2*s+3*f*r):x+dt*f*(u+f*(s+r*f));
 }
 return [axis(a.x,b.x,a.vx,b.vx),axis(a.y,b.y,a.vy,b.vy),axis(a.z,b.z,a.vz,b.vz)];
}
function crossing(check){
 let lo=0,hi=1;
 for(let i=0;i<41;i++){
  const mid=(lo+hi)/2;
  if(check(mid))hi=mid;else lo=mid;
 }
 return (lo+hi)/2;
}
function trajectory(p,release,point,place=false){
 const x=release.releaseX,y=release.releaseY,length=releaseDistance(release.extension,release.mound);
 const speed=p.v*FPS,dx=p.h/12,dy=p.i/12;
 const aim={x:point.x-(place?p.h:0),y:point.y-(place?p.i:0)};
 const ax=aim.x/12,ay=ZONE_Y+aim.y/12;
 // Solve launch direction for the no-spin aim, then fit the two effective
 // lift terms to HB and IVB with exactly the same release vector and drag.
 function fit(k){
  const run=(u,v,h,b,record)=>integrate(x,y,length,speed,u,v,k,h,b,record);
  const time=length/speed*(1+k*length/2);
  const tilt=solve((u,v)=>run(u,v,0,0),(ax-x)/length,(ay-y+G*time*time/2)/length,ax,ay);
  if(!tilt)return null;
  const trace=(h,b,record)=>run(tilt.u,tilt.v,h,b,record);
  const lift=solve(trace,2*dx/length**2,2*dy/length**2,ax+dx,ay+dy);
  if(!lift)return null;
  return {path:trace(lift.u,lift.v,true),ref:trace(0,0,true)};
 }
 const base=fit(DRAG);
 if(!base)return null;
 let {path,ref}=base,source='Modeled';
 // A measured time to the front edge constrains the speed history most
 // directly. Use plate velocity as a second check, or alone if time is absent.
 // Reject incompatible distances, units and outliers. Never retime the film.
 const hasTime=Number.isFinite(p.zoneTime)&&p.zoneTime>0;
 const hasSpeed=Number.isFinite(p.zoneSpeed)&&p.zoneSpeed>0&&p.zoneSpeed<p.v;
 for(const timing of [true,false]){
  if(timing?!hasTime:!hasSpeed)continue;
  let k=DRAG,candidate=base;
  for(let i=0;i<7;i++){
   const a=candidate.path;
   const error=timing?2*(p.zoneTime/a.seconds-1):Math.log(a.speed/p.zoneSpeed);
   if(Math.abs(error)<.00001){
    if(timing&&hasSpeed&&Math.abs(a.speed-p.zoneSpeed)>2)break;
    ({path,ref}=candidate);source=timing?'ZoneTime':'ZoneSpeed';break;
   }
   k+=error/length;
   if(k<.00085||k>.0035)break;
   candidate=fit(k);
   if(!candidate)break;
  }
  if(source!=='Modeled')break;
 }
 const at=(t,reference=false)=>sample(reference?ref:path,t);
 const speedAt=t=>Math.hypot(...sample(path,t,true))/FPS;
 const tunnelTime=crossing(t=>at(t)[2]>=-TUNNEL_FT);
 const apex=crossing(t=>sample(path,t,true)[1]<=0);
 const rise=12*Math.max(0,at(apex)[1]-y,path.y-y);
 const angles=t=>{const [vx,vy,vz]=sample(path,t,true);return {vertical:Math.atan2(vy,Math.hypot(vx,vz))*180/Math.PI,horizontal:Math.atan2(vx,vz)*180/Math.PI}};
 return {p,seconds:path.seconds,referenceSeconds:ref.seconds,source,speedAt,aim,at,rise,launch:angles(0),approach:angles(1),
  tunnelTime,tunnel:at(tunnelTime),end:at(1),release};
}
// Measured release angles take precedence over approach angles for suggesting
// a natural target. An explicitly dragged target always wins; the solver
// then recomputes the launch vector rather than bending the measured path.
function suggestedTarget(p,fallback){
 const vertical=Number.isFinite(p.vra)?'vra':Number.isFinite(p.vaa)?'vaa':null;
 const horizontal=Number.isFinite(p.hra)?'hra':Number.isFinite(p.haa)?'haa':null;
 if(!vertical&&!horizontal)return fallback;
 const point={...fallback},length=releaseDistance(p.release.extension,p.release.mound);
 for(let i=0;i<5;i++){
  const f=trajectory(p,p.release,point,true);if(!f)return fallback;
  if(vertical)point.y+=12*length*(Math.tan(p[vertical]*Math.PI/180)-Math.tan((vertical==='vra'?f.launch:f.approach).vertical*Math.PI/180));
  if(horizontal)point.x+=12*length*(Math.tan(p[horizontal]*Math.PI/180)-Math.tan((horizontal==='hra'?f.launch:f.approach).horizontal*Math.PI/180));
 }
 return {x:Math.max(-16,Math.min(16,point.x)),y:Math.max(-14,Math.min(14,point.y))};
}
function comparison(a,b){
 const apart=(v,w)=>12*Math.hypot(...v.map((n,j)=>n-w[j]));
 const tunnel=apart(a.tunnel,b.tunnel),plate=apart(a.end,b.end);
 return {
  release:a.release.missing.length||b.release.missing.length?null:apart(a.at(0),b.at(0)),
  tunnel,plate,late:plate-tunnel,velocity:Math.abs(a.p.v-b.p.v),
  arrival:1000*Math.abs(a.seconds-b.seconds)
 };
}
// The gap is wall-clock time after the ball reaches home. Slow motion
// stretches the pitch only. Phase 1 is always the final plate crossing.
function playback(paths,sequence,progress,speed=1,gap=2.5){
 const sequential=sequence&&paths.length>1;
 const pause=gap/speed,starts=[];
 let total=0;
 for(const f of paths){
  starts.push(sequential?total:0);
  total=sequential?total+f.seconds+pause:Math.max(total,f.seconds);
 }
 if(sequential)total-=pause;
 const elapsed=Math.min(1,progress)*total;
 let slot=0;
 while(sequential&&starts[slot+1]<=elapsed)slot++;
 const seconds=sequential?paths[slot].seconds:total;
 const waiting=sequential&&slot<paths.length-1&&elapsed>=starts[slot]+seconds;
 const remaining=waiting?(starts[slot+1]-elapsed)*speed:0;
 const local=progress>=1?progress:Math.min(1.2,(elapsed-starts[slot])/seconds);
 return {total,seconds,local,slot,starts,pause,waiting,remaining,visible:sequential?[paths[slot]]:paths};
}

if(typeof module!=='undefined'&&module.exports){module.exports={eligible,flightData,trajectory,comparison,playback,moundDistance,releaseDistance,suggestedTarget};return;}

const button=document.getElementById('tab-arsenal-btn');
const panel=document.getElementById('panel-arsenal');
const host=document.getElementById('dz-arsenal');
const status=document.getElementById('dz-arsenal-status');
const root=host.attachShadow({mode:'open'});
let profile=null,pending=false,dispose=null,generation=0;
function canView(id){
 return eligible(window.DZ_AUTHORIZED,window.DZ_ROLE,window.DZ_PARENT_PLAYER_ID,profile,id) &&
   currentPlayerId===id && PLAYERS[id]===profile && !!window.DZ_SESSIONS_DB;
}
function close(){
 generation++;
 pending=false;
 dispose?.();dispose=null;
 root.replaceChildren();status.textContent='';
}
function reset(){
 close();profile=null;
 button.style.display='none';button.classList.remove('active');panel.classList.remove('active');
}
function ready(player){
 reset();profile=player;
 if(canView(player.id))button.style.display='';
}
async function open(id){
 if(!canView(id)||!panel.classList.contains('active'))return;
 if(pending||dispose)return;
 pending=true;
 const token=++generation;
 const active=()=>token===generation && canView(id) && panel.classList.contains('active');
 status.textContent='Checking Arsenal access…';
 function denied(error){
  if(token!==generation)return;
  close();
  if(error?.code==='permission-denied'){
   button.style.display='none';
   document.querySelector('.tabbtn[data-tab="overview"]').click();
  }else status.textContent='Could not verify access. Reopen Arsenal to try again.';
 }
 // Check the deployed rules on each tab open; fail closed on offline/error.
 try{
  await window.DZ_SESSIONS_DB.collection('arsenalAccess').doc(id).get({source:'server'});
  if(!active())return;
  status.textContent='';
  dispose=mount(profile,active);
  panel.scrollIntoView({block:'start',behavior:'instant'});
 }catch(error){console.warn("Arsenal could not open:",error?.code||error?.name);denied(error)}
 finally{if(token===generation)pending=false;}
}
window.DZ_ARSENAL=Object.freeze({ready,open,close,reset,canView});

function mount(player,active){
const cleanup=new AbortController(),{signal}=cleanup;
const $=id=>root.getElementById(id);
root.innerHTML=`<link rel="stylesheet" href="./arsenal.css?v=flight2">
<section id="overview">
<div class="window-row" id="window" hidden><label for="period">Performance window</label><select id="period"></select></div>
<p id="scope" role="status"></p>
<div id="module">
<div class="heading">
<h2>Arsenal</h2>
<div class="segments" role="group" aria-label="Movement view">
<button type="button" aria-pressed="false" id="flat">2D Movement</button><button type="button" aria-pressed="true" id="three">3D Arsenal</button><button type="button" aria-pressed="false" id="tunneling">Pitch Tunneling</button>
</div>
<button type="button" id="expand" title="Toggle full screen" aria-label="Full screen"><svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M3 9V3H9 M15 3H21V9 M21 15V21H15 M9 21H3V15" stroke="currentColor" stroke-width="2" fill="none"/></svg><span>Full screen</span></button>
</div>
<div id="empty" class="empty" hidden></div>
<div id="visuals" class="grid"><section class="stage">
<div id="plot" hidden class="panel"></div>
<div id="simulation" class="panel">
<div class="compare-bar" id="pairBar" hidden>
<div class="segments" role="group" aria-label="Pitch playback">
<button type="button" id="overlay" aria-pressed="true">Overlay</button><button type="button" id="sequence" aria-pressed="false">Sequence</button>
</div>
<label id="gapLabel" hidden>Gap <select id="gap" aria-label="Time between pitches"><option value="1.5">1.5 s</option><option value="2.5" selected>2.5 s</option><option value="4">4 s</option><option value="6">6 s</option></select></label>
<span class="soft" id="pairStatus"></span>
</div>
<nav aria-label="Playback settings">
<div class="segments views" role="group" aria-label="Camera presets"><button type="button" data-mode="pitcher" aria-pressed="true">Pitcher</button><button type="button" data-mode="catcher" aria-pressed="false">Catcher</button><button type="button" data-mode="rhb" aria-pressed="false" title="Right-handed batter">RHB</button><button type="button" data-mode="lhb" aria-pressed="false" title="Left-handed batter">LHB</button><button type="button" data-mode="side" aria-pressed="false">Side</button><button type="button" data-mode="top" aria-pressed="false">Overhead</button><button type="button" data-mode="wide" aria-pressed="false">Wide</button><button type="button" data-mode="auto" aria-pressed="false">Auto zoom</button></div>
<div class="tools"><label class="check"><input type="checkbox" id="noSpin">No-spin ball</label><label class="check"><input type="checkbox" checked id="dots">Break lines</label><label class="check"><input type="checkbox" id="loop">Loop</label></div>
</nav>
<div class="player"><button type="button" id="play">Play</button><button type="button" id="replay" aria-label="Replay from release" title="Replay from release">Restart</button><input id="time" type="range" min="0" max="1200" step="1" aria-label="Flight timeline" value="0"><select id="speed" aria-label="Playback speed"><option value="10">1/10 speed</option><option value="6" selected>1/6 speed</option><option value="3">1/3 speed</option><option value="1">Real time</option></select></div>
<canvas tabindex="0" id="field" width="1600" height="740" aria-label="Simulated pitch paths from the mound to home plate. Drag or use arrow keys to rotate, shift and drag to pan, and scroll or pinch to zoom. Home resets the view."></canvas>
<div id="readout"><div class="reading"><span id="distance"></span><span id="flightState"></span></div><div id="speeds" aria-label="Modeled pitch speed"></div></div>
<p id="unavailable" hidden></p>
<div id="camTools">
<div class="segments" role="group" aria-label="Drag behavior"><button type="button" id="orbit" aria-pressed="true">Rotate</button><button type="button" id="pan" aria-pressed="false">Pan</button></div>
<span class="camhint" id="camHint">Drag to rotate · Scroll or pinch to zoom</span>
<label id="magnification"><span>Zoom</span><input id="mag" type="range" min="-105" max="161" step="1" value="0" aria-label="Camera zoom"><output id="magText">1.0×</output></label>
<button type="button" id="reset" title="Restore the last preset">Reset view</button>
</div>
</div>
<section class="panel comparisons" id="comparison" hidden>
<div class="row"><h2>Separation</h2><span class="soft">Modeled tunnel · 23.8 ft before the plate</span></div>
<div id="compareSelect" hidden><select id="compareA" aria-label="Compare pitch"></select><span>vs</span><select id="compareB" aria-label="With pitch"></select></div>
<dl id="metrics">
<div><dt>Release</dt><dd id="mRelease"></dd></div>
<div><dt>At tunnel</dt><dd id="mTunnel"></dd></div>
<div><dt>At plate</dt><dd id="mPlate"></dd></div>
<div><dt>Late change</dt><dd id="mLate"></dd></div>
<div><dt>Speed gap</dt><dd id="mSpeed"></dd></div>
<div><dt>Arrival gap</dt><dd id="mArrival"></dd></div>
</dl>
<p class="soft" id="releaseHint"></p>
</section>
<section class="arsenal panel" id="pitchList"><div class="row"><div class="name"><h2>Pitch selection</h2><span class="soft">Select any combination or use Solo.</span></div><button type="button" id="full" aria-pressed="true">Full arsenal</button></div><div id="choices"></div></section>
</section>
<aside class="panel" id="targetPanel"><div class="row"><h2 id="targetTitle">Aim point</h2><button type="button" id="center" class="center">Center</button></div>
<div id="pairChoices" hidden>
<div id="slots"></div>
<div class="slotTools">
<button type="button" id="addPitch">+ Add pitch</button>
<button type="button" id="swap">Swap order</button>
<div id="reorder" hidden><button type="button" id="earlier" aria-label="Move selected pitch earlier" title="Move earlier">↑</button><button type="button" id="later" aria-label="Move selected pitch later" title="Move later">↓</button></div>
</div>
</div>
<p class="soft" id="targetHelp">Drag the target or use the sliders.</p>
<svg id="pad" viewBox="-143 -132 286 264" role="img" aria-label="Aim point from the pitcher's perspective. Use the horizontal and vertical sliders for keyboard control.">
<defs><pattern id="grid" width="24" height="24" patternUnits="userSpaceOnUse"><path d="M24 0H0V24" fill="none" stroke="#95c2d2" stroke-opacity=".13"/></pattern></defs>
<rect width="286" height="264" x="-143" y="-132" fill="url(#grid)"/>
<text id="aimView" x="0" y="-112" text-anchor="middle">PITCHER’S VIEW</text>
<path d="M-68 -96H68V96H-68Z" stroke="#a5c8d5" stroke-width="1.6" fill="#5fbbcf" fill-opacity=".08"/><path d="M-22.667 -96V96M22.667 -96V96M-68 -32H68M-68 32H68" fill="none" stroke="#7797a8" stroke-width="1.2"/>
<path d="M-34 107H34V114L0 123L-34 114Z" fill="#abc1ce" opacity=".7"/>
<path id="cross" stroke="#4ee6d6" stroke-width="1.2" stroke-dasharray="3 5" opacity=".72" />
<g id="target" class="marker"><circle r="12" fill="#0c303f" stroke="#4ee6d6" stroke-width="2.5"/><circle r="5" fill="#fff"/></g>
<g id="locations" visibility="hidden">
</g></svg>
<label class="aimlabels" for="h">Horizontal<output id="hx">Center</output></label><input type="range" min="-16" max="16" step=".5" value="0" id="h">
<label class="aimlabels" for="v">Vertical<output id="vy">Center</output></label><input type="range" min="-14" max="14" step=".5" value="0" id="v">
<div class="rule"><div class="caption">Reading the flight</div><div class="hint" id="grayHint"><span></span>No spin at the fastest selected speed</div><div class="hint" id="breakHint"><span class="dotted"></span>Dotted lines &nbsp;·&nbsp; break from no-spin path</div></div>
</aside>
</div>
<p id="omitted" class="notice"></p>
<div id="notes" hidden>
<footer><span id="position"></span><span>HB in inches · Pitcher's view</span></footer>
<p id="origin" class="notice"></p>
<p class="notice" id="modelNote"></p>
</div>
</div>
</section>`;
const canvas=$('field');
const ctx=canvas.getContext('2d',{alpha:false});
const {sin,cos,PI,abs,min,max}=Math, white='#f1f7fa',ice='#b4c9d6',teal='#48dfcd';

let pitches=[],releaseX,releaseY,hand,L,flat=false,shared,sharedNote;
let tunneling=false,sequence=false,slot=0,pair=[],paths=[];
let compareSlots=[0,1],speed=6,gap=2.5,previewing=false;
const mound=moundDistance(player),rubber=mound-PLATE_FT;
const moundLabel=mound===50?'50 ft':'60 ft 6 in';
$('distance').textContent=moundLabel+' mound';
const frameAt=progress=>playback(paths,tunneling&&sequence,progress,speed,gap);
const num=n=>n.toFixed(1);
const sat=x=>max(0,min(1,x)), ease=x=>sat(x)**2*(3-2*sat(x)), mix=(x,y,a)=>x+(y-x)*a;
function label(str,x,y,size,col=white,w=600,a='left',font='Inter'){
 ctx.fillStyle=col;ctx.textAlign=a;ctx.textBaseline='middle';ctx.font=w+' '+size+'px "'+font+'",Arial,sans-serif';ctx.fillText(str,x,y)
}
function path(pts,color,width=1,fill=null,dash=[]){
 ctx.beginPath();pts.forEach(([x,y],j)=>j?ctx.lineTo(x,y):ctx.moveTo(x,y));
 if(fill){ctx.closePath();ctx.fillStyle=fill;ctx.fill()}
 if(width){ctx.strokeStyle=color;ctx.lineWidth=width;ctx.setLineDash(dash);ctx.stroke();ctx.setLineDash([])}
}
function dot(x,y,r,c){ctx.beginPath();ctx.arc(x,y,r,0,2*PI);ctx.fillStyle=c;ctx.fill()}
function rect(x,y,w,h,c,r=0){ctx.beginPath();if(ctx.roundRect)ctx.roundRect(x,y,w,h,r);else ctx.rect(x,y,w,h);ctx.fillStyle=c;ctx.fill()}
const Y=ZONE_Y;
function pos(p,t,ref=false){return p.flight.at(t,ref)}
function sphere([x,y,s],color,ghost){
 const r=Math.max(7,s*.121);
 let grad=ctx.createRadialGradient(x-r*.3,y-r*.4,.1,x,y,r);
 grad.addColorStop(0,'#ffffff');grad.addColorStop(.3,ghost?'#e2e9ec':color);grad.addColorStop(.78,ghost?'#99aebd':color);grad.addColorStop(1,ghost?'#637687':'#2b424e');
 ctx.save();ctx.shadowColor='#010c18';ctx.shadowBlur=9;ctx.shadowOffsetY=4;dot(x,y,r+1,'#0a1822');ctx.restore();
 dot(x,y,r,grad);
 ctx.beginPath();ctx.arc(x,y,r,0,2*PI);ctx.strokeStyle=ghost?'#d9e3eb':color;ctx.lineWidth=1.3;ctx.stroke()
}
const signed=n=>n===0?'0″':(n>0?'+':'−')+abs(n).toFixed(1)+'″';
const aim={x:0,y:0};
const duration=p=>p.flight.seconds;
const presets={
 pitcher:[6.25,4.1,'BEHIND THE PITCHER'],catcher:[180,0,'CATCHER’S VIEW'],
 rhb:[175.4,4.5,'RIGHT-HANDED BATTER'],lhb:[184.6,4.5,'LEFT-HANDED BATTER'],
 side:[90,0,'LEVEL SIDE VIEW'],top:[90,90,'OVERHEAD'],wide:[39,15,'WIDE VIEW'],auto:[6.25,4.1,'AUTO ZOOM']
};
const cam={yaw:6.25,tilt:4.1,mag:1,x:0,y:0};
function usePreset(name){
 let [yaw,tilt]=presets[name];
 if(hand<0&&['pitcher','auto','wide'].includes(name))yaw=360-yaw;
 // At a high camera angle perspective can make a falling ball appear to
 // climb above the hand. Keep the eye on the release plane in these presets.
 if(name==='pitcher'||name==='auto'){
  // A low, level sightline avoids the apparent upward sweep of a receding ball.
  tilt=Math.asin((2.6-3.05)/74.5)*180/PI;
 }
 Object.assign(cam,{yaw,tilt,mag:1,x:0,y:0})
}
function draw(items,progress,mode='pitcher',breaks=true,showNoSpin=false){
 const frame=frameAt(progress);
 const list=frame.visible.map(f=>f.p),phase=frame.local;
 const f=phase*max(...list.map(duration)),at=p=>sat(f/duration(p));
 const fastest=list.reduce((a,b)=>a.v>b.v?a:b);
 const angle=cam.yaw*PI/180,tilt=cam.tilt*PI/180;
 const ca=cos(angle),sa=sin(angle),ct=cos(tilt),st=sin(tilt);
 const mirror=ca<-.00001?-1:1;
 // Orbit the centre of the pitch lane. Move closer to the plate on the catcher's side.
 // Move the eye into the appropriate batter’s box. Mirror at the plate,
 // keeping world coordinates fixed when the camera or hitter side changes.
 const batter=['rhb','lhb'].includes(baseMode);
 const cz=-26.5,cy=3.05,range=74.5-(batter?45.1:37.5)*ease((-ca-.5)*2);
 function depth([x,y,z]){return range+ct*((z-cz)*ca-x*sa)-st*(y-cy)}
 function raw([x,y,z]){
  z-=cz;y-=cy;
  // The side preset is a fixed ruler along the lane. No perspective zoom.
  if(baseMode==='side'&&cam.yaw===90&&cam.tilt===0)return [z,-y,1];
  const d=z*ca-x*sa,s=range/(range+ct*d-st*y);
  return [s*(x*ca+z*sa),-s*(ct*y+st*d),s]
 }
 // Fit the whole trajectory for every selection before playback. Do not
 // change the projection while the ball travels or between pitches.
 const marks=[];
 const full=max(ease((abs(sa)-.15)/.4),ease((st-.085)/.20));
 for(const x of [-.85*hand,releaseX])for(const y of [mix(releaseY-.9,.83,full),Math.max(6.25,releaseY+.4)])marks.push(raw([x,y,-L]));
 const extent=tunneling?1.55:Math.max(3,(Math.max(...pitches.map(p=>abs(p.h)))+16)/12+.3);
 const highBound=tunneling?4:Math.max(5.4,Y+(Math.max(...pitches.map(p=>p.i))+14)/12+.3);
 const lowBound=tunneling?1.2:Math.min(0,Y+(Math.min(...pitches.map(p=>p.i))-14)/12-.3);
 for(const x of [-extent,extent])for(const y of [lowBound,highBound])marks.push(raw([x,y,0]));
 for(const p of items)for(let j=0;j<=16;j++){
  marks.push(raw(pos(p,j/16)));
  if(showNoSpin)marks.push(raw(pos(p,j/16,true)));
 }
 marks.push(raw([0,mix(5.4,.83,full),mix(-L,-rubber,full)]),raw([0,0,1.4*full]));
 const left=min(...marks.map(p=>p[0])),right=max(...marks.map(p=>p[0]));
 const high=min(...marks.map(p=>p[1])),low=max(...marks.map(p=>p[1]));
 const auto=mode==='auto'?1-ease((phase-.015)/.32):0;
 const base=min(1285/(right-left),564/(low-high));
 const wide=raw([0,0,-rubber]);
 const broad=min(base,500/(wide[1]-high));
 // Finish Auto zoom at the plate. Only the camera changes during this move.
 const atPlate=mode==='auto'?ease((phase-.57)/.46):0;
 const endPoints=[[0,Y,0],[-.71,Y-1,0],[.71,Y+1,0],...(tunneling?[]:[[aim.x/12,Y+aim.y/12,0]]),
  ...items.map(p=>pos(p,1)),...(showNoSpin?[pos(fastest,1,true)]:[])].map(raw);
 const xs=endPoints.map(p=>p[0]),ys=endPoints.map(p=>p[1]);
 const nearScale=min(base*2.25,1000/(max(...xs)-min(...xs)),508/(max(...ys)-min(...ys)));
 const scale=mix(mix(base,broad,auto),nearScale,atPlate)*cam.mag;
 const dx=800+cam.x-scale*mix(mix((left+right)/2,(wide[0]+(hand>0?right:left))/2,auto),(min(...xs)+max(...xs))/2,atPlate);
 const dy=391+cam.y-scale*mix(mix((high+low)/2,(high+wide[1])/2,auto),(min(...ys)+max(...ys))/2,atPlate);
 function view(v){let [x,y,s]=raw(v);return [dx+scale*x,dy+scale*y,scale*s]}
 // Clip the field at the camera near plane before dividing by depth.
 function line(pts,color,width=1,fill=null,dash=[]){
  let prev=fill?pts[pts.length-1]:null,clip=[];
  for(const p of pts){
   const here=depth(p);
   if(prev){
    const there=depth(prev);
    if((there<.8)!==(here<.8)){
     const t=(.8-there)/(here-there);
     clip.push(view(prev.map((a,i)=>mix(a,p[i],t))));
     if(!fill&&here<.8){path(clip,color,width,fill,dash);clip=[]}
    }
   }
   if(here>=.8)clip.push(view(p));
   prev=p;
  }
  if(clip.length>1)path(clip,color,width,fill,dash)
 }
 ctx.lineJoin='round';ctx.lineCap='round';
 let bg=ctx.createLinearGradient(0,0,0,840);bg.addColorStop(0,'#07121f');bg.addColorStop(.55,'#132b3e');bg.addColorStop(1,'#081722');rect(0,0,1600,740,bg);
 ctx.save();ctx.beginPath();ctx.rect(0,0,1600,740);ctx.clip();
 line([[-120,0,-145],[120,0,-145],[120,0,88],[-120,0,88]],null,0,'#0e242c');
 for(let z=-108;z<54;z+=6)line([[-78,0,z],[78,0,z],[78,0,z+6],[-78,0,z+6]],null,0,z%12?'#16585275':'#14505075');
 for(let z=-108;z<=54;z+=6)line([[-78,0,z],[78,0,z]],'#85b8d41c',1);
 for(let x=-78;x<=78;x+=6)line([[x,0,-108],[x,0,54]],'#85b8d41c',1);
 const disk=(cx,cz,rad,h,c,b='transparent')=>line(Array.from({length:101},(_,j)=>[cx+rad*Math.cos(j*PI/50),h,cz+rad*Math.sin(j*PI/50)]),b,1,c);
 disk(0,.9,12,0,'#594339','#9a7960');
 disk(0,1.5-rubber,9,0,'#71503f','#b89574');
 for(let j=1;j<=14;j++) disk(0,1.5-rubber,9-j*.46,j*.059,'rgba(221,169,109,.041)');
 line([[-1,.84,-rubber],[1,.84,-rubber],[1,.84,-rubber-.5],[-1,.84,-rubber-.5]],white,1,'#e8e6d7');
 for(let a of [-1,1]){
  line([[a*1.21,.01,-2.29],[a*5.21,.01,-2.29],[a*5.21,.01,3.71],[a*1.21,.01,3.71],[a*1.21,.01,-2.29]],'#e9e6dfbb',min(5,max(2,scale*.036)));
  line([[a*5.21,0,-3.79],[a*19,0,-17.58]],'#e9e6dfbb',min(5,max(2,scale*.036)))
 }
 line([[-.708,.02,0],[.708,.02,0],[.708,.02,.708],[0,.02,1.417],[-.708,.02,.708]],'#ffffff',1,'#e8efef');
 if(mode==='side'){
  // A level projection collapses the turf to one line. Show distance
  // marks and a mound profile so the pitcher's feet remain grounded.
  line([[0,0,-rubber-6],[0,.83,-rubber-2],[0,.83,-rubber+1],[0,.58,5.5-rubber],[0,0,10-rubber]],
   '#b89574',1.5,'#79543f');
  for(let n=0;n<rubber;n+=10){
   const [x,y]=view([0,0,-n]);
   path([[x,y],[x,y+12]],'#678e9b',2);
   label(n?n+' ft':'Plate',x,y+35,22,ice,550,'center');
  }
 }
 const w=17/24;
 const plate=(x,y)=>view([x/12,Y+y/12,0]),ref=view(pos(fastest,1,true));
 const targetMark=plate(aim.x,aim.y);
 line([[-w,1.6,0],[w,1.6,0],[w,3.6,0],[-w,3.6,0],[-w,1.6,0]],'#d5e8fabf',2.4,'#94e2ef15');
 for(let k of [-1,1]){
  line([[k*w,0,0],[k*w,1.6,0]],'#b6ccdc70',1,null,[4,4]);
  line([[k*w/3,1.6,0],[k*w/3,3.6,0]],'#bbd3e448',1.5);
  line([[-w,Y+k/3,0],[w,Y+k/3,0]],'#bbd3e448',1.5)
 }
 {
 const {releaseX,releaseY,extension}=tunneling?list[0].release:shared;
 // The pose was drawn in a 6.13 ft extension frame. Anchor its fingertips
 // and footprint to the same rubber and release as the simulated ball.
 const poseZ=z=>-rubber+(z+59.08)*extension/6.13;
 const athlete=([x,y,z])=>view([x<1.2?x*hand*Math.max(.65,Math.abs(releaseX)/1.9):hand*mix(1.2*Math.max(.65,Math.abs(releaseX)/1.9),Math.abs(releaseX),(x-1.2)/.7), .60+(y-.60)*(releaseY-.60)/5.42, poseZ(z)]);
 // Fixed pose at release. Tapered limbs are projected from the same world coordinates as the pitch.
 function limb(a,b,r,s,c,d){
  let [x,y,u]=athlete(a),[X,J,v]=athlete(b);r*=u;s*=v;
  let l=Math.hypot(J-y,X-x)||1,i=(J-y)/l,j=(x-X)/l;
  let g=ctx.createLinearGradient(x-i*r,y-j*r,x+i*r,y+j*r);g.addColorStop(0,d);g.addColorStop(.65,c);g.addColorStop(1,c);
  path([[x-i*r,y-j*r],[X-i*s,J-j*s],[X+i*s,J+j*s],[x+i*r,y+j*r]],null,0,g);
  dot(x,y,r,g);dot(X,J,s,g)
 }
 const pants=['#d1dbe2','#7286a1'],shirt=['#049d9d','#064755'],skin=['#e3ab83','#9e624c'],black=['#183044','#0b1420'];
 const hip=[-.03,3.37,-55.2],knee=[-.38,1.98,-53.19],ankle=[-.35,.74,-53.8],heel=[.56,1.22,-58.25],back=[.53,2.02,-56.49];
 const neck=[-.38,5.1,-54.04],head=[-.62,5.54,-53.72],la=[-.92,4.49,-54.15],ra=[.23,4.99,-54.27],elbow=[1.27,5.62,-53.91],handPoint=[1.85,5.99,-53.07];

 // Contact shadows at the sloped landing spot and push-off foot
 for(let [x,y,z] of [[-.36,.59,-53.57],[.62,.83,-58.1]]){
  for(let q=1;q<=7;q++)line(Array.from({length:25},(_,k)=>[x*hand+q*.056*cos(k*PI/12),y,poseZ(z)+(.33+q*.068)*sin(k*PI/12)]),null,0,'#27171116')
 }
 ctx.globalAlpha=1;
 limb(ankle,[-.36,.61,-53.19],.175,.125,...black);
 limb(knee,ankle,.216,.14,...pants);
 limb(hip,knee,.35,.232,...pants);
 limb(la,[-1.01,3.85,-53.81],.26,.184,...shirt);
 limb([-1.01,3.85,-53.81],[-.17,4.01,-53.61],.14,.12,...skin);
 limb([-.18,4.03,-53.62],[-.03,4.23,-53.61],.29,.24,...black);
 limb(heel,[.64,.73,-57.98],.15,.145,...black);
 limb(back,heel,.228,.125,...pants);
 limb(hip,back,.36,.22,...pants);
 limb([.03,3.36,-55.18],neck,.42,.39,...shirt);
 limb(la,ra,.34,.31,...shirt);
 limb([-.12,4.02,-54.65],[-.39,4.7,-54.21],.48,.55,...shirt);
 if(ca>.22&&ct>.38){
  let [a,b,s]=athlete([-.2,4.33,-54.94]);
  ctx.save();ctx.translate(a,b);ctx.rotate(.36*sin(angle)*Math.sign(releaseX));label('DZ',0,0,Math.round(s*.46),'#cef6ef',700,'center','Barlow Condensed');ctx.restore()
 }
 limb(neck,head,.2,.27,...skin);
 limb(head,[-.6,5.77,-53.82],.34,.34,...skin);
 limb([-.6,5.72,-53.81],[-.62,5.85,-53.82],.357,.278,...black);
 limb([-.6,5.78,-53.74],[-.57,5.72,-53.2],.095,.056,...black);
 limb(ra,elbow,.19,.14,...skin);
 limb(ra,[.82,5.35,-54.04],.265,.207,...shirt);
 limb(elbow,handPoint,.146,.089,...skin);
 limb(handPoint,[1.9,6.02,-52.95],.121,.116,...skin);
 ctx.globalAlpha=1;
 }
 if(mode==='side'){
  for(const p of tunneling?list:[list[0]]){
   const start=pos(p,0);
   line([start,[start[0],start[1],0]],tunneling?p.col+'88':'#93b5c580',1.6,null,[7,9]);
  }
 }
 const finish=ease((phase-.98)/.135);
 let balls=[];
 const reference=fastest;
 for(const ghost of (showNoSpin?[true,false]:[false]))for(const p of (ghost?[reference]:list)){
  const a=ghost?sat(f/p.flight.referenceSeconds):at(p),col=ghost?'#e2ebf2':p.col;
  const ps=Array.from({length:91},(_,j)=>pos(p,a*j/90,ghost));
  ctx.globalAlpha=(ghost ? .96 : 1)*(1-.71*finish);
  if(!ghost)line(ps,col+'25',10);
  line(ps,col,ghost?3:4,null,ghost?[12,9]:[]);
  balls.push([view(pos(p,a,ghost)),col,ghost])
 }
 ctx.globalAlpha=1;
 if(!tunneling&&phase<.98&&targetMark[2]>52){
  const ref=targetMark;
  const r=24;
  ctx.globalAlpha=(1-ease((phase-.8)/.18));
  ctx.beginPath();ctx.arc(ref[0],ref[1],r,0,PI*2);ctx.strokeStyle=white;ctx.lineWidth=2;ctx.stroke();
  for(let k of [-1,1]){
   path([[ref[0]+k*10,ref[1]],[ref[0]+k*32,ref[1]]],white,2);
   path([[ref[0],ref[1]+k*10],[ref[0],ref[1]+k*32]],white,2)
  }
 }
 ctx.globalAlpha=1;
 for(let p of list){
  if(at(p)<1||!breaks)continue;
  const arrive=ease((f-duration(p))/.065);
  const a=p.flight.aim,ref=plate(a.x,a.y);
  const tip=plate(a.x+p.h*arrive,a.y+p.i*arrive);
  path([ref,tip],'#06122199',7);
  path([ref,tip],p.col,4.6,null,[.1,11]);
 }
 const compared=tunneling&&!sequence?compareSlots.map(j=>items[j]):[];
 if(compared.length&&compared.every(p=>at(p)>=p.flight.tunnelTime)){
  const spots=compared.map(p=>view(p.flight.tunnel));
  path(spots,'#e2f3f4b0',2.5,null,[5,5]);
  for(const [j,[x,y]] of spots.entries()){
   dot(x,y,8,'#06141d');dot(x,y,5.5,compared[j].col);
  }
 }
 balls.sort((a,b)=>a[0][2]-b[0][2]);
 for(let [v,c,g] of balls)if(v[0]>=-45&&v[0]<=1645&&v[1]>-45&&v[1]<785)sphere(v,c,g);
 // Label final positions in the plate plane. Keep the long trails subdued.
 if(finish&&ref[2]>64&&abs(ca)>.47&&ct>.45){
  ctx.globalAlpha=finish;
  const occupied=[];
  function endLabel(x,y,preferred,name,abbr,color){
   if(x<18||x>1582||y<70||y>721)return;
   ctx.font='700 31px Inter, Arial,sans-serif';
   for(const dir of [preferred,-preferred]){
    const space=dir>0?1600-x:x;
    const msg=space>290?name:abbr;
    const width=ctx.measureText(msg).width+26;
    const bx=dir>0?x+58:x-58-width;
    if(bx<4||bx+width>1596)continue;
    for(const offset of [0,-52,52,-104,104,-156,156,-208,208,-260,260]){
     const yy=y+offset,top=yy-24;
     if(top<78||top+48>735||occupied.some(b=>bx<b.x+b.w+8&&bx+width+8>b.x&&top<b.y+56&&top+56>b.y))continue;
     occupied.push({x:bx,y:top,w:width});
     path([[x+20*dir,y],[x+38*dir,yy],[x+58*dir,yy]],color,2.2);
     rect(bx,top,width,48,'#081827eb',8);
     label(msg,x+71*dir,yy,31,color,700,dir>0?'left':'right');
     return;
    }
   }
  }
  if(showNoSpin)endLabel(ref[0],ref[1],ref[0]<250?1:ref[0]>1350?-1:mirror,'No spin','NS',ice);
  for(const p of list){
   const [x,y]=view(p.flight.end);
   const prefix=tunneling?(items.indexOf(p)+1)+' · ':'';
   const dir=Math.sign(p.flight.end[0])||1;
   endLabel(x,y,dir*mirror,prefix+p.name,prefix+p.id.toUpperCase(),p.col);
  }
  ctx.globalAlpha=1
 }
 ctx.restore();
 ctx.save();
 let fade=ctx.createLinearGradient(0,0,0,98);
 fade.addColorStop(0,'#071421ee');fade.addColorStop(1,'#07142100');rect(0,0,1600,98,fade);
 label(presets[mode]?.[2]||'FREE CAMERA',42,43,24,teal,700);
 if(mode==='side'&&(tunneling||list.length===1)){
  const rises=(list.length>4?compared:list).map(p=>(tunneling?(items.indexOf(p)+1)+' · ':'')+num(p.flight.rise)+'″ / '+p.flight.launch.vertical.toFixed(1)+'°').join('     ');
  label('Rise / launch angle     '+rises,1558,43,25,white,650,'right')
 }
 else if(finish>.5&&breaks){path([[1236,43],[1310,43]],teal,4.5,null,[.1,11]);label('Pitch break',1333,43,25,white)}
 else if(showNoSpin){path([[1142,43],[1214,43]],'#d9e5ef',3,null,[12,9]);label('No spin  ·  '+num(reference.v)+' mph',1236,43,25,white)}
 ctx.restore();
 return {mirror,ref,view,scale,dx,dy};
}
let current=pitches.slice(),mode='pitcher',phase=1.2,running=false,raf=0,last=0,hold=0,projection,orientation=1;
const viewing=()=>tunneling?pair:current;
function buildFlights(){
 const items=viewing();
 for(const p of items){
  const point=tunneling?p.target:aim;
  const key=[point.x,point.y,tunneling].join('/');
  if(p.cacheKey!==key){
   p.flight=trajectory(p,p.release,point,tunneling);
   p.cacheKey=key;
  }
 }
 const missing=items.filter(p=>!p.flight);
 paths=missing.length?[]:items.map(p=>p.flight);
 $('unavailable').hidden=!missing.length;
 if(missing.length){
  stop();
  $('unavailable').textContent='No physical flight fits the speed and location for '+missing.map(p=>p.name).join(', ')+'. Try another location or pitch.';
 }
 for(const el of [canvas,$('camTools'),$('readout'),$('play').parentElement])el.hidden=!!missing.length;
 $('comparison').hidden=!tunneling||!!missing.length;
 const calibration=paths.filter(f=>f.source!=='Modeled');
 const source=calibration.length?' TrackMan calibration · '+calibration.map(f=>
  (tunneling?(items.indexOf(f.p)+1)+' · ':'')+f.p.name+' ('+f.source+')').join(', ')+'.':'';
 $('modelNote').textContent='Modeled from pitch averages with gravity, air resistance and measured break. The distance to the front of the plate accounts for extension.'+source+
  (tunneling?' Late change compares separation at the plate with separation 23.8 ft earlier. Arrival gap excludes pauses.':
   ' Aim point is the no-spin arrival location. Each pitch finishes relative to that point by its measured horizontal and induced vertical break. Use Side for a fixed-scale view.');
 const chips=paths.map((f,j)=>{
  const el=document.createElement('span'),speed=document.createElement('b');
  el.style.setProperty('--accent',f.p.col);
  el.append((tunneling?(j+1)+' · ':'')+f.p.name,speed);
  return el;
 });
 $('speeds').replaceChildren(...chips);
}
function showSpeeds(frame){
 const elapsed=frame.local*frame.seconds;
 const state=frame.local>=1?'At plate':frame.local===0?'Release':'In flight';
 if($('flightState').textContent!==state)$('flightState').textContent=state;
 for(const [j,f] of paths.entries()){
  const el=$('speeds').children[j];
  el.hidden=tunneling&&sequence&&j!==frame.slot;
  if(el.hidden)continue;
  const t=sat(elapsed/f.seconds);
  const mph=num(f.speedAt(t))+' mph';
  if(el.firstElementChild.textContent!==mph)el.firstElementChild.textContent=mph;
 }
}
function paint(){
 if(!active()||!current.length)return;
 if(flat){drawPlot();return;}
 if(!paths.length)return;
 projection=draw(viewing(),phase,mode,$('dots').checked,$('noSpin').checked);
 $('time').value=Math.round(phase*1000);
 const frame=frameAt(phase);
 showSpeeds(frame);
 if(tunneling){
  const caption=sequence?'Pitch '+(frame.slot+1)+' of '+pair.length+' · '+pair[frame.slot].name+
   (frame.waiting&&!previewing?' · Next in '+num(frame.remaining)+' s':''):pair.length+' pitches overlaid';
  if($('pairStatus').textContent!==caption)$('pairStatus').textContent=caption;
 }
 const finished=previewing||phase>=1.2;
 $('play').textContent=running?'Pause':finished?'Replay':'Play';
 $('play').classList.toggle('playing',running);
 $('play').parentElement.classList.toggle('finished',!running&&finished);
 if(orientation!==projection.mirror){orientation=projection.mirror;displayTarget()}
}
function stop(){
 running=false;cancelAnimationFrame(raf);hold=0;
}
function animate(now){
 if(!running||!active()){stop();return;}
 const dt=Math.max(0,(now-last)/1000);last=now;
 const frame=frameAt(phase),duration=frame.total*speed;
 // Wall-clock deltas keep Real time independent of display refresh rate.
 // The short end reveal is outside flight time, even on long sequences.
 const reveal=.25;
 let elapsed=phase<1?phase*duration:duration+(phase-1)*5*reveal+hold;
 elapsed+=dt;
 phase=elapsed<duration?elapsed/duration:min(1.2,1+.2*(elapsed-duration)/reveal);
 if(phase>=1.2){
  if(!$('loop').checked)stop();
  else{
   hold=elapsed-duration-reveal;
   const pause=tunneling&&sequence?gap:1.65;
   if(hold+reveal>=pause){phase=0;hold=0}
  }
 }
 paint();
 if(running)raf=requestAnimationFrame(animate)
}
function start(reset=false){
 if(flat||!current.length||!paths.length||!active())return;
 stop();if(phase>=1.2||reset||previewing)phase=0;previewing=false;
 last=performance.now();running=true;paint();raf=requestAnimationFrame(animate)
}
function toggle(){if(running){stop();paint()}else start()}
$('play').onclick=toggle;$('replay').onclick=()=>start(true);
$('loop').onchange=()=>{if($('loop').checked&&!running)start()};
$('time').oninput=e=>{stop();previewing=false;phase=+e.target.value/1000;paint()};
function changeTiming(){
 const old=paths.length?frameAt(phase):null;
 speed=Number($('speed').value);gap=Number($('gap').value);
 if(old&&tunneling&&sequence&&phase<1){
  const frame=frameAt(phase);
  phase=old.waiting?(frame.starts[old.slot+1]-Math.min(old.remaining,gap)/speed)/frame.total:
   (frame.starts[old.slot]+old.local*old.seconds)/frame.total;
 }
 paint();
}
$('speed').onchange=$('gap').onchange=changeTiming;
$('dots').onchange=paint;
$('noSpin').onchange=paint;
let baseMode='pitcher',panning=false;
const pointers=new Map();
function activeView(){
 root.querySelectorAll('[data-mode]').forEach(b=>b.setAttribute('aria-pressed',String(mode===b.dataset.mode)));
 $('mag').value=Math.round(Math.log(cam.mag)*100);
 $('magText').textContent=cam.mag.toFixed(1)+'×'
}
function preset(name){
 baseMode=mode=name;
 usePreset(name);activeView();paint()
}
for(const b of root.querySelectorAll('[data-mode]'))b.onclick=()=>preset(b.dataset.mode);
$('reset').onclick=()=>preset(baseMode);
function choosePan(v){
 panning=v;
 $('orbit').setAttribute('aria-pressed',String(!v));$('pan').setAttribute('aria-pressed',String(v));
 $('camHint').textContent=(v?'Drag to pan':'Drag to rotate')+' · Scroll or pinch to zoom';
 canvas.style.cursor=v?'move':'grab'
}
$('orbit').onclick=()=>choosePan(false);$('pan').onclick=()=>choosePan(true);
function detach(){
 if(mode==='auto'){
  const a=projection,b=draw(viewing(),phase,'free',$('dots').checked,$('noSpin').checked),k=a.scale/b.scale;
  cam.mag*=k;cam.x+=a.dx-800-(b.dx-800-cam.x)*k;
  cam.y+=a.dy-391-(b.dy-391-cam.y)*k;
 }
 mode='free'
}
function updateCamera(){
 cam.yaw=(cam.yaw%360+360)%360;
 cam.tilt=max(-2,min(90,cam.tilt));
 cam.mag=max(.35,min(5,cam.mag));
 const limit=max(.75,cam.mag);
 cam.x=min(790*limit,max(-790*limit,cam.x));
 cam.y=min(390*limit,max(-390*limit,cam.y));
 activeView();paint()
}
function zoomTo(factor,x=800,y=391){
 const next=min(5,max(.35,cam.mag*factor)),k=next/cam.mag;
 cam.x+=(1-k)*(x-800-cam.x);cam.y+=(1-k)*(y-391-cam.y);cam.mag=next
}
$('mag').oninput=()=>{detach();zoomTo(Math.exp(Number($('mag').value)/100)/cam.mag);updateCamera()};
function locationOnField(e){
 const r=canvas.getBoundingClientRect();
 const fit=Math.min(r.width/1600,r.height/740);
 return {x:800+(e.clientX-r.left-r.width/2)/fit,y:370+(e.clientY-r.top-r.height/2)/fit}
}
canvas.addEventListener('wheel',e=>{
 e.preventDefault();const p=locationOnField(e);
 detach();zoomTo(Math.exp(-max(-150,min(150,e.deltaY*(e.deltaMode?14:1)))*.0016),p.x,p.y);
 updateCamera()
},{passive:false});
canvas.oncontextmenu=e=>e.preventDefault();
canvas.addEventListener('pointerdown',e=>{
 if(pointers.size>=2)return;
 e.preventDefault();canvas.focus({preventScroll:true});canvas.setPointerCapture(e.pointerId);
 pointers.set(e.pointerId,locationOnField(e))
});
canvas.addEventListener('pointermove',e=>{
 if(!pointers.has(e.pointerId))return;
 const last=pointers.get(e.pointerId),now=locationOnField(e),dx=now.x-last.x,dy=now.y-last.y;
 if(!dx&&!dy)return;
 detach();
 if(pointers.size===2){
  const q=[...pointers.entries()].find(v=>v[0]!==e.pointerId)[1];
  const before=Math.hypot(last.x-q.x,last.y-q.y),after=Math.hypot(now.x-q.x,now.y-q.y);
  if(before>5&&after>5)zoomTo(after/before,(q.x+last.x)/2,(q.y+last.y)/2);
  cam.x+=dx/2;cam.y+=dy/2
 }else if(panning||e.shiftKey||e.buttons===2){
  cam.x+=dx;cam.y+=dy
 }else{
  cam.yaw-=dx*.15;cam.tilt+=dy*.15
 }
 pointers.set(e.pointerId,now);updateCamera()
});
for(const key of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(key,e=>pointers.delete(e.pointerId));
canvas.ondblclick=()=>preset(baseMode);
canvas.addEventListener('keydown',e=>{
 const action={ArrowUp:[0,-1],ArrowDown:[0,1],ArrowLeft:[-1,0],ArrowRight:[1,0]}[e.key];
 if(e.key==='Home'){e.preventDefault();preset(baseMode);return}
 if(e.key===' '){e.preventDefault();toggle();return}
 if(!action&&!['+','=','-'].includes(e.key))return;
 e.preventDefault();detach();
 if(action){
  if(e.shiftKey||panning){cam.x+=action[0]*36;cam.y+=action[1]*36}
  else {cam.yaw+=action[0]*5;cam.tilt-=action[1]*5}
 }else zoomTo(e.key==='-'?1/1.12:1.12);
 updateCamera()
});
function select(list){
 if(!list.length||tunneling)return;
 if(list.length!==current.length||list.some((p,j)=>p!==current[j]))pair=[];
 current=list;buildFlights();
 for(let p of pitches){
  const on=current.includes(p),single=on&&current.length===1;
  const box=$(p.id);
  box.classList.toggle('on',on);
  const pick=box.querySelector('.pick');
  pick.setAttribute('aria-pressed',String(on));pick.disabled=single;
  box.querySelector('.solo').setAttribute('aria-pressed',String(single));
  box.querySelector('i').textContent=on?'✓':'';
 }
 $('full').setAttribute('aria-pressed',String(current.length===pitches.length));
 if(running)start(true);else paint();
 $('position').textContent=pitches.length===1?'1 pitch type selected':current.length+' of '+pitches.length+' pitch types selected'
}
function choices(){
 $('choices').replaceChildren();
 for(const p of pitches){
 const box=document.createElement('div');box.id=p.id;box.className='pitch';box.style.setProperty('--col',p.col);
 box.innerHTML='<button type="button" class="pick"><span class="name"><i aria-hidden="true"></i><span></span></span><span class="data"><span>IVB <b></b></span><span>HB <b></b></span></span></button><div class="sub"><span></span><button type="button" class="solo">Solo</button></div>';
 box.querySelector('.pick').setAttribute('aria-label',p.name);
 box.querySelector('.name span').textContent=p.name;
 const numbers=box.querySelectorAll('.data b');numbers[0].textContent=signed(p.i);numbers[1].textContent=signed(p.h);
 box.querySelector('.sub span').textContent=num(p.v)+' mph';
 box.querySelector('.solo').setAttribute('aria-label','Solo '+p.name);
 $('choices').append(box);
 box.querySelector('.pick').onclick=()=>select(pitches.filter(item=>item===p?!current.includes(item):current.includes(item)));
 box.querySelector('.solo').onclick=()=>select([p])
}
}
$('full').onclick=()=>select(pitches.slice());
function setTarget(h,v){
 const point=tunneling?pair[slot].target:aim;
 point.x=min(16,max(-16,Math.round(h*2)/2));point.y=min(14,max(-14,Math.round(v*2)/2));
 buildFlights();
 if(tunneling){metrics();previewSlot()}
 displayTarget();paint()
}
function displayTarget(){
 if(!current.length)return;
 const point=tunneling?pair[slot].target:aim;
 if(tunneling){
  for(const [j,p] of pair.entries()){
   const m=$('point'+j);
   m.setAttribute('transform','translate('+8*orientation*p.target.x+' '+(-8*p.target.y)+')');
   m.setAttribute('fill',p.col);
   m.classList.toggle('selected',slot===j);
   $('slot'+j).setAttribute('aria-pressed',String(slot===j));
   $('slot'+j).style.setProperty('--accent',p.col);
  }
  $('locations').append($('point'+slot));
  $('targetHelp').textContent='Drag a marker or tap to place pitch '+(slot+1)+'.';
  $('earlier').disabled=slot===0;$('later').disabled=slot===pair.length-1;
  $('center').setAttribute('aria-label','Center pitch '+(slot+1));
  $('cross').setAttribute('stroke',pair[slot].col);
 }else{
  $('center').setAttribute('aria-label','Center aim point');
  $('cross').setAttribute('stroke',teal);
 }
 const horizontal=orientation*point.x;
 $('aimView').textContent=orientation<0?'CATCHER’S VIEW':'PITCHER’S VIEW';
 $('pad').setAttribute('aria-label',(tunneling?'Pitch locations from the ':'Aim point from the ')+(orientation<0?'catcher':'pitcher')+' perspective. Use sliders for keyboard control.');
 $('h').value=horizontal;$('v').value=point.y;
 const x=8*horizontal,y=-8*point.y;
 $('target').setAttribute('transform','translate('+x+' '+y+')');
 $('cross').setAttribute('d','M-143 '+y+'H143M'+x+' -132V132');
 $('hx').textContent=point.x===0?'Center':abs(point.x)+'″ '+(horizontal>0?'right':'left');
 $('vy').textContent=point.y===0?'Center':abs(point.y)+'″ '+(point.y>0?'up':'down');
 $('h').setAttribute('aria-valuetext',$('hx').textContent);$('v').setAttribute('aria-valuetext',$('vy').textContent);
}
function previewSlot(){
 if(tunneling&&sequence&&!running&&paths.length){
  previewing=true;
  const frame=frameAt(phase);
  phase=slot===paths.length-1?1.2:(frame.starts[slot]+paths[slot].seconds+frame.pause*.5)/frame.total;
 }
}
function targetPreview(h,v){
 if(tunneling&&sequence&&running)stop();
 if(!running&&phase>=1)phase=1.2;
 setTarget(h,v)
}
$('center').onclick=()=>targetPreview(0,0);
for(const slider of [$('h'),$('v')])slider.oninput=()=>targetPreview(orientation*Number($('h').value),+$('v').value);
function drag(el,move){
 let active=-1;
 el.addEventListener('pointerdown',e=>{
  if(e.button!==0||!e.isPrimary)return;
  e.preventDefault();el.setPointerCapture(e.pointerId);active=e.pointerId;move(e,true)
 });
 el.addEventListener('pointermove',e=>{if(e.pointerId===active)move(e,false)});
 for(let name of ['pointerup','pointercancel','lostpointercapture'])el.addEventListener(name,e=>{if(e.pointerId===active)active=-1});
}
drag($('pad'),(e,first)=>{
 const p=new DOMPoint(e.clientX,e.clientY).matrixTransform($('pad').getScreenCTM().inverse());
 if(tunneling&&first){
  const d=pair.map(item=>Math.hypot(p.x-8*orientation*item.target.x,p.y+8*item.target.y));
  const hit=d.indexOf(Math.min(...d));
  if(d[hit]<=16&&d[hit]<d[slot])slot=hit;
 }
 targetPreview(orientation*p.x/8,-p.y/8)
});
function drawPlot(){
 const bound=Math.max(25,Math.ceil(Math.max(...pitches.flatMap(p=>[abs(p.h),abs(p.i)]))/5)*5),step=bound>35?10:5;
 const x=h=>420+275/bound*h,y=i=>304-250/bound*i;
 let svg='<svg viewBox="0 0 840 614" role="img" aria-label="Average horizontal and induced vertical break, in inches"><text x="420" y="26">Induced vertical break (in)</text>';
 for(let n=-Math.floor(bound/step)*step;n<=bound;n+=step){
 svg+='<path stroke="'+(n===0?'#7698a5':'#26414d')+'" d="M'+x(n)+' 54V554 M145 '+y(n)+'H695"/><text x="'+x(n)+'" y="575">'+n+'</text><text x="116" y="'+(y(n)+5)+'">'+n+'</text>';
 }
 svg+='<text x="420" y="604">Horizontal break (in) · Pitcher’s view</text>';
 for(const p of current){
 const a=x(p.h),b=y(p.i),k=p.h<0?-1:1;
 svg+='<g><title>'+p.name+' · '+num(p.v)+' mph · IVB '+signed(p.i)+' · HB '+signed(p.h)+'</title><circle cx="'+a+'" cy="'+b+'" r="10" stroke="#07151d" stroke-width="3" fill="'+p.col+'"/><text style="fill:'+p.col+';text-anchor:'+(k<0?'end':'start')+';font-weight:700" x="'+(a+k*17)+'" y="'+(b+5)+'">'+p.name+'</text></g>';
 }
 $('plot').innerHTML=svg+'</svg>';
}
function metrics(){
 if(!paths.length)return;
 const c=comparison(...compareSlots.map(j=>paths[j]));
 const inches=v=>num(v)+'″';
 $('mRelease').textContent=c.release===null?'—':inches(c.release);
 $('mTunnel').textContent=inches(c.tunnel);
 $('mPlate').textContent=inches(c.plate);
 $('mLate').textContent=(Math.round(c.late*10)===0?'0.0″':signed(c.late));
 $('mSpeed').textContent=num(c.velocity)+' mph';
 $('mArrival').textContent=Math.round(c.arrival)+' ms';
 const omitted=compareSlots.flatMap(i=>pair[i].release.missing.length?['Pitch '+(i+1)+' · '+pair[i].release.missing.join(', ')]:[]);
 $('releaseHint').textContent=omitted.length?'Release gap unavailable. Estimated inputs — '+omitted.join(' / ')+'.':'';
}
const maxPitches=10;
function selectSlot(j){
 slot=j;displayTarget();previewSlot();paint();
}
function updatePair(){
 const multiple=pair.length>2,rows=$('slots');
 const scroll=rows.scrollTop;
 rows.replaceChildren();$('locations').replaceChildren();
 $('swap').hidden=multiple;$('reorder').hidden=!multiple;
 $('addPitch').disabled=pair.length>=maxPitches;
 $('addPitch').textContent=pair.length>=maxPitches?'10 pitches added':'+ Add pitch';
 for(const [j,p] of pair.entries()){
  const row=document.createElement('div');
  row.className='pitchSlot';
  const number=document.createElement('button');
  number.className='slot';number.id='slot'+j;number.type='button';number.textContent=j+1;
  number.setAttribute('aria-label','Move pitch '+(j+1));
  number.onclick=()=>selectSlot(j);
  const el=document.createElement('select');
  el.id='type'+j;el.setAttribute('aria-label','Pitch type '+(j+1));
  el.replaceChildren(...pitches.map(t=>new Option(t.name+' · '+num(t.v)+' mph',t.id)));
  el.value=p.id;
  el.onchange=()=>{
   const pitch=pitches.find(t=>t.id===el.value);
   if(!pitch)return;
   pair[j]={...pitch,target:pair[j].target};editOrder(j,'type');
  };
  row.append(number,el);
  if(multiple){
   const remove=document.createElement('button');
   remove.type='button';remove.className='remove';remove.textContent='×';
   remove.setAttribute('aria-label','Remove pitch '+(j+1));
   remove.onclick=()=>{
    const selected=pair[slot],compared=compareSlots.map(i=>pair[i]);
    pair.splice(j,1);
    compareSlots=compared.includes(p)?[0,1]:compared.map(item=>pair.indexOf(item));
    editOrder(selected===p?min(j,pair.length-1):pair.indexOf(selected));
   };
   row.append(remove);
  }
  rows.append(row);
  const m=document.createElementNS($('pad').namespaceURI,'g');
  m.id='point'+j;m.setAttribute('class','location');
  const circle=document.createElementNS(m.namespaceURI,'circle'),label=document.createElementNS(m.namespaceURI,'text');
  circle.setAttribute('r',13);label.setAttribute('text-anchor','middle');
  label.setAttribute('y',5);label.textContent=j+1;
  m.append(circle,label);$('locations').append(m);
 }
 rows.scrollTop=scroll;
 $('compareSelect').hidden=!multiple;
 updateComparisons();
 if(mode==='pitcher'||mode==='auto')usePreset(mode);
 $('position').textContent=pair.map((p,i)=>(i+1)+' · '+p.name).join('  /  ');
 buildFlights();metrics();displayTarget();previewSlot();paint();
}
function updateComparisons(){
 for(const [j,id] of ['compareA','compareB'].entries()){
  const el=$(id);
  el.replaceChildren(...pair.map((p,i)=>new Option((i+1)+' · '+p.name,i)));
  el.value=compareSlots[j];
  el.onchange=()=>{
   const next=Number(el.value);
   if(next===compareSlots[1-j])compareSlots[1-j]=compareSlots[j];
   compareSlots[j]=next;
   updateComparisons();metrics();paint();
  };
 }
}
function editOrder(j,focus='slot'){
 stop();previewing=false;phase=1.2;slot=j;updatePair();
 const rows=$('slots'),el=$(focus+j);
 el.focus({preventScroll:true});
 const r=el.getBoundingClientRect(),box=rows.getBoundingClientRect();
 rows.scrollTop+=max(0,r.bottom-box.bottom)+min(0,r.top-box.top);
}
function initializePair(){
 const source=current.length>1?current:pitches;
 const first=current[0],second=source.find(p=>p!==first)||first;
 const high=first.i>=second.i?1:-1;
 // Illustrative, editable locations, never taken from recorded pitches.
 pair=[{...first,target:suggestedTarget(first,{x:0,y:high*7})},{...second,target:suggestedTarget(second,{x:Math.sign(second.h)*5,y:-high*7})}];
 slot=0;compareSlots=[0,1];
}
function choosePlayback(seq){
 stop();sequence=seq;phase=1.2;previewing=false;
 $('sequence').setAttribute('aria-pressed',String(sequence));
 $('overlay').setAttribute('aria-pressed',String(!sequence));
 $('gapLabel').hidden=!sequence;
 $('grayHint').lastChild.textContent=sequence?'No spin for the active pitch':'No spin at the fastest selected speed';
 if(sequence)start(true);else paint();
}
$('sequence').onclick=()=>choosePlayback(true);
$('overlay').onclick=()=>choosePlayback(false);
$('addPitch').onclick=()=>{
 if(pair.length>=maxPitches)return;
 const pitch=[...current,...pitches].find(p=>!pair.some(q=>p.id===q.id))||current[pair.length%current.length];
 const spots=[[0,0],[-6,7],[6,7],[-6,-7],[6,-7],[-6,0],[6,0],[0,-7],[0,7],[-11,-10],[11,-10],[0,12]];
 const [x,y]=spots.find(([x,y])=>pair.every(q=>Math.hypot(q.target.x-x,q.target.y-y)>3.5))||[0,0];
 pair.push({...pitch,target:suggestedTarget(pitch,{x,y})});
 compareSlots=[pair.length-2,pair.length-1];
 editOrder(pair.length-1);
};
function moveSlot(to){
 if(to<0||to>=pair.length)return;
 const compared=compareSlots.map(i=>pair[i]);
 [pair[slot],pair[to]]=[pair[to],pair[slot]];
 compareSlots=compared.map(p=>pair.indexOf(p));
 editOrder(to);
}
$('earlier').onclick=()=>moveSlot(slot-1);
$('later').onclick=()=>moveSlot(slot+1);
$('swap').onclick=()=>moveSlot(1-slot);
function displayMode(isFlat,compare=false){
 stop();flat=isFlat;tunneling=compare;previewing=false;
 phase=1.2;
 $('overview').classList.toggle('flat',flat);
 $('overview').classList.toggle('tunneling',tunneling);
 $('simulation').hidden=flat;$('plot').hidden=!flat;
 $('flat').setAttribute('aria-pressed',flat);
 $('three').setAttribute('aria-pressed',!flat&&!tunneling);
 $('tunneling').setAttribute('aria-pressed',tunneling);
 $('targetTitle').textContent=tunneling?'Plate locations':'Aim point';
 $('target').setAttribute('visibility',tunneling?'hidden':'visible');
 $('locations').setAttribute('visibility',tunneling?'visible':'hidden');
 for(const id of ['pairChoices','pairBar','comparison'])$(id).hidden=!tunneling;
 $('pitchList').hidden=tunneling;
 $('origin').textContent=tunneling?'':sharedNote;
 $('gapLabel').hidden=!(tunneling&&sequence);
 $('breakHint').lastChild.textContent='Dotted lines · break from each no-spin path';
 $('grayHint').lastChild.textContent=tunneling&&sequence?'No spin for the active pitch':'No spin at the fastest selected speed';
 if(!current.length)return;
 if(tunneling){
  if(!pair.length)initializePair();
  updatePair();
 }else{
  if(mode==='pitcher'||mode==='auto')usePreset(mode);
  $('targetHelp').textContent='Drag the target or use the sliders.';
  displayTarget();select(current);
 }
}
const period=document.getElementById('dz-session-period');
const periodStatus=document.getElementById('dz-session-status');
function refresh(){
 if(!active())return;
 stop();
 const original=getTypeSummary(player);
 const types=TYPE_INFO.map(t=>({...t,color:/^#[0-9a-f]{6}$/i.test(cssColor(t.key))?cssColor(t.key):'#a1bdce'}));
 const slices=player.dataType==='raw'?player.rawPitches.map(p=>({
  key:effectiveType(p,player),relHeight:p.relHeight??p.relH,relSide:p.relSide,ext:p.ext,
  zoneTime:p.zoneTime??p.ZoneTime,zoneSpeed:p.zoneSpeed??p.ZoneSpeed,
  vra:p.vra??p.VertRelAngle,hra:p.hra??p.HorzRelAngle,vaa:p.vaa??p.VertApprAngle,haa:p.haa??p.HorzApprAngle
 })):null;
 const data=flightData(original,types,window.DZ_MOVEMENT_SCREENING?.effectiveHand(player),slices,player);
 ({pitches,hand,releaseX,releaseY}=data);
 L=releaseDistance(data.extension,mound);shared=data;pair=[];
 const showPeriod=player.dataType==='aggregate'&&!!player._periodView;
 $('window').hidden=!showPeriod;
 if(showPeriod){
  $('period').replaceChildren(...Array.from(period.options,opt=>opt.cloneNode(true)));
  $('period').value=period.value;
 }
 $('scope').textContent=player.dataType==='raw'?'Pitch log · grouped by current pitch type':
  dzNoTrackman(player)?'':periodStatus.textContent;
 $('empty').hidden=!!pitches.length;
 $('visuals').hidden=!pitches.length;
 $('notes').hidden=!pitches.length;
 $('expand').hidden=!pitches.length;
 $('empty').textContent=dzNoTrackman(player)?'Arsenal will appear here after the first TrackMan report.':
  !original.length?'No visible pitches in this window. Try another timeframe or check the pitch types on Overview.':
  'No pitches have usable velocity, IVB and horizontal break in this window.';
 $('omitted').textContent=data.omitted.length?'Incomplete or out-of-range measurements for '+data.omitted.join(', ')+'.':'';
 const release=(hand===1?'RHP':'LHP')+' · '+releaseY.toFixed(2)+' ft high · '+Math.abs(releaseX).toFixed(2)+' ft '+(hand>0?'right':'left')+' · '+data.extension.toFixed(2)+' ft extension';
 sharedNote='Pitch-specific release · profile average: '+release+(data.estimates.length?' · Estimated '+data.estimates.join(', '):'');
 current=pitches.slice();phase=1.2;
 if(!current.length){paths=[];$('choices').replaceChildren();$('plot').replaceChildren();return}
 if(mode!=='free')usePreset(mode);
 activeView();choices();displayMode(flat,tunneling);
}
$('period').onchange=()=>{
 if(!active()||!player._periodView)return;
 period.value=$('period').value;
 period.dispatchEvent(new Event('change'));
 refresh();
};
$('flat').onclick=()=>displayMode(true);
$('three').onclick=()=>displayMode(false);
$('tunneling').onclick=()=>displayMode(false,true);
const block=$('module');
function expanded(value){
 host.classList.toggle('expanded',value);
 document.body.classList.toggle('dz-arsenal-expanded',value);
 const caption=value?'Exit full screen':'Full screen';
 $('expand').lastElementChild.textContent=caption;
 $('expand').setAttribute('aria-label',caption);
 $('expand').setAttribute('aria-pressed',String(value));
}
$('expand').onclick=async()=>{
 if(!active())return;
 if(root.fullscreenElement===block){await document.exitFullscreen();return}
 if(host.classList.contains('expanded')){expanded(false);return}
 expanded(true);
 try{await block.requestFullscreen?.()}catch{} // Keep in-page fullscreen on mobile.
};
document.addEventListener('fullscreenchange',()=>expanded(root.fullscreenElement===block),{signal});
document.addEventListener('keydown',e=>{
 if(e.key==='Escape'&&!document.fullscreenElement)expanded(false);
 if(e.code==='Space'&&e.target===document.body&&!flat&&current.length&&active()){
  e.preventDefault();toggle()
 }
},{signal});
document.addEventListener('visibilitychange',()=>{if(document.hidden){stop();paint()}},{signal});
refresh();
document.fonts.ready.then(()=>{if(active())paint()});
return ()=>{
 stop();cleanup.abort();pointers.clear();
 if(root.fullscreenElement===block)document.exitFullscreen().catch(()=>{});
 expanded(false);
};
}
})();
