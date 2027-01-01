/* DZ Arsenal. Profile data and synthetic pitches enter through separate
   adapters. Both use the same flight solver, cameras and playback controls. */
(function(){
'use strict';
function eligible(authorized,role,linkedId,player,id){
 return authorized===true && typeof id==='string' && !!id && !!player &&
   player.id===id && player.inactive!==true &&
   (role==='admin'||role==='pitching_coach'||(role==='player_parent'&&linkedId===id));
}

// Only known portal types and finite measurements reach the SVG and canvas.
// Values of zero are meaningful for both movement axes. Ignore blank cells.
// Pitch Sandbox uses clockwise degrees from 12 in the pitcher’s view.
function clockLabel(axis){
 const minutes=Math.round(axis*2)%720;
 return (Math.floor(minutes/60)||12)+':'+String(minutes%60).padStart(2,'0');
}
function observations(row){
 return {zoneTime:row.zoneTime??row.ZoneTime,zoneSpeed:row.zoneSpeed??row.ZoneSpeed,
  vra:row.vra??row.VertRelAngle,hra:row.hra??row.HorzRelAngle,
  vaa:row.vaa??row.VertApprAngle,haa:row.haa??row.HorzApprAngle,
  plateHeight:row.plateHeight??row.PlateLocHeight,plateSide:row.plateSide??row.PlateLocSide,
  vb:row.vb??row.VertBreak};
}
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
 const data=(rawPitches||rows).filter(p=>keys.has(p.key)).map(p=>({...p,...observations(p)}));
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
  const total=group.reduce((sum,row)=>sum+(row.n||1),0);
  // Different report formats can cover different subsets of the window.
  pitch.coverage={};
  for(const field of ['vra','vaa','plateHeight']){
   const count=group.reduce((sum,row)=>sum+(Number.isFinite(row[field])?(row.validCounts?.[field]??(row.n||1)):0),0);
   if(count>0&&count<total)pitch.coverage[field]=count+'/'+total;
  }
  pitch.vb=mean('vb',-200,60,group);
  pitch.plateHeight=mean('plateHeight',-2,12,group);
  pitch.plateSide=mean('plateSide',-8,8,group);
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
const CIRCUMFERENCE=.232,BALL_AREA=Math.PI*(CIRCUMFERENCE/(2*Math.PI))**2;
// Drag per foot in still air. Standard density (kg/m³), Cd, mass (kg).
const AIR_FACTOR=.5*1.225*BALL_AREA/.145*.3048,DRAG=AIR_FACTOR*.341;

// Nathan (2020), The 3D Spin Axis, Addendum, Eq. 9. Integrate the
// small-angle curvature K * CL over distance. Speed decays with drag,
// and each increment of deflection acts over the remaining distance.
// The result replaces the two movement inputs in the sandbox adapter.
// The shared flight fit still handles gravity, timing, aim and release.
function spinBreak({velo,spin,axis,spinEff,ext},mound=60.5){
 const distance=releaseDistance(ext,mound),ds=distance/48;
 const factor=CIRCUMFERENCE*spin/(60*velo*FPS*.3048);
 let inches=0;
 for(let j=0;j<48;j++){
  const z=(j+.5)*ds,S=factor*Math.exp(DRAG*z);
  const lift=.336*(-Math.expm1(-6.041*S))*spinEff/100;
  inches+=12*AIR_FACTOR*lift*(distance-z)*ds;
 }
 const project=n=>Math.abs(n)<1e-10?0:n;
 return {hb:project(inches*Math.sin(axis*radians)),ivb:project(inches*Math.cos(axis*radians))};
}
function sandboxData(draft){
 const rows=draft.pitches.map(p=>p.mode==='spin'?{...p,...spinBreak(p,draft.mound)}:p);
 const data=flightData(rows,rows,draft.hand);
 data.mound=draft.mound;
 for(const p of data.pitches){
  // Only a sandbox may use an explicitly configured numeric axis.
  const row=rows.find(r=>r.key===p.id);
  p.spin=row.spin??null;p.axis=row.axis??null;p.spinEff=row.spinEff??null;
  p.release.mound=draft.mound;
 }
 return data;
}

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
 return {x:a[0],y:a[1],vx:a[2],vy:a[3],vz:a[4],speed:Math.hypot(a[2],a[3],a[4])/FPS,seconds:a[5],rows};
}

// Coordinates are feet, with +z toward the catcher, +x to the pitcher's
// right, and +y up. The two slopes are dx/dz and dy/dz. Vertical angles
// use the entire horizontal velocity, including the lateral component.
// All constraints are evaluated on one trajectory, including both angles.
const radians=Math.PI/180;
const inRange=(x,lo,hi)=>Number.isFinite(x)&&x>=lo&&x<=hi;
const elevation=(u,w)=>Math.atan2(w,Math.hypot(1,u))/radians;
function anglesOf(vx,vy,vz){
 return {vertical:elevation(vx/vz,vy/vz),horizontal:Math.atan2(vx,vz)/radians};
}

// Newton steps for two launch slopes, two lift terms and (when the data
// support it) drag. Rows are scaled to feet. Reject singular or unphysical
// fits rather than using a partially converged flight.
function matchFlight(residual,initial){
 const n=initial.length,a=initial.slice();
 for(let it=0;it<9;it++){
  const err=residual(a);
  if(!err||!err.every(Number.isFinite))return null;
  if(Math.max(...err.map(Math.abs))<1e-9)return a;
  const m=err.map(v=>[...Array(n),-v]);
  for(let j=0;j<n;j++){
   const step=1e-6*Math.max(1,Math.abs(a[j])),x=a[j];
   a[j]+=step;
   const next=residual(a);
   if(!next)return null;
   a[j]=x;
   for(let i=0;i<n;i++)m[i][j]=(next[i]-err[i])/step;
  }
  for(let j=0;j<n;j++){
   let pivot=j;
   for(let i=j+1;i<n;i++)if(Math.abs(m[i][j])>Math.abs(m[pivot][j]))pivot=i;
   [m[j],m[pivot]]=[m[pivot],m[j]];
   const d=m[j][j];
   if(!(Math.abs(d)>1e-10))return null;
   for(let k=j;k<=n;k++)m[j][k]/=d;
   for(let i=0;i<n;i++)if(i!==j){
    const s=m[i][j];
    for(let k=j;k<=n;k++)m[i][k]-=s*m[j][k];
   }
  }
  for(let j=0;j<n;j++)a[j]+=m[j][n];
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
// TrackMan's IVB is referenced to the initial tangent minus g*T²/2
// over the actual flight time. That reference differs from independently
// flying a zero-lift ball with drag. HB is relative to the horizontal tangent.
// TrackMan Radar Glossary of V3 Terms, fields 34–51.
function trajectory(p,release,point,place=false,observed=false,calibration=null){
 const x=release.releaseX,y=release.releaseY,D=releaseDistance(release.extension,release.mound);
 if(![x,y,D,p.v,p.h,p.i,point.x,point.y].every(Number.isFinite)||D<=0||!inRange(p.v,20,120))return null;
 const speed=p.v*FPS,dx=p.h/12,dy=p.i/12;
 const tx=point.x/12+(place?0:dx),ty=ZONE_Y+point.y/12+(place?0:dy);
 const angle=f=>observed&&inRange(p[f],-25,25);
 const height=observed&&inRange(p.plateHeight,-2,12),side=observed&&inRange(p.plateSide,-8,8);
 const measuredHeight=!release.missing?.includes('height');
 const measuredSide=!release.missing?.includes('side');
 const vertical=angle('vra')?'vra':height&&(measuredHeight||!angle('vaa'))?'height':angle('vaa')?'vaa':place?'target':'aim';
 const horizontal=angle('hra')?'hra':side&&(measuredSide||!angle('haa'))?'side':angle('haa')?'haa':'target';
 const px=side?p.plateSide:tx,py=height?p.plateHeight:ty;
 const hasSpeed=inRange(p.zoneSpeed,12,p.v);
 const hasTime=inRange(p.zoneTime,.15,1.6);
 const inferredTime=inRange(p.vb,-200,60)?Math.sqrt(2*(dy-p.vb/12)/G):NaN;
 const candidates=[];
 const drag=calibration?.drag??DRAG;
 if(hasTime)candidates.push(['ZoneTime',p.zoneTime]);
 if(observed&&inRange(inferredTime,.15,1.6))candidates.push(['VertBreak',inferredTime]);
 if(hasSpeed)candidates.push(['ZoneSpeed',p.zoneSpeed]);
 // When time is missing, a measured plate height and an independently
 // recorded angle can constrain drag. Do not use a guessed release height.
 if(height&&measuredHeight&&vertical==='vra')candidates.push(['Plate height',p.plateHeight]);
 if((vertical==='vra'||(vertical==='height'&&measuredHeight))&&angle('vaa'))candidates.push(['VAA',p.vaa]);
 if(calibration)candidates.length=0;
 candidates.push(['Modeled',null]);
 const run=(a,record=false)=>integrate(x,y,D,speed,a[0]/D,a[1]/D,(a[4]??(drag*D))/D,2*a[2]/D**2,2*a[3]/D**2,record);
 let path,source,solution;
 for(const [kind,value] of candidates){
  const timed=kind==='ZoneTime'||kind==='VertBreak';
  const t=timed?value:D/speed*(1+drag*D/2);
  if(timed&&(t<D/speed||t>D/speed*1.25))continue;
  const drop=G*t*t/2;
  let u=px-x-dx,w=py-y+drop-dy;
  if(horizontal==='hra')u=D*Math.tan(p.hra*radians);
  if(horizontal==='haa')u=D*Math.tan(p.haa*radians)-2*dx;
  if(vertical==='vra')w=Math.hypot(D,u)*Math.tan(p.vra*radians);
  if(vertical==='vaa')w=D*Math.tan(p.vaa*radians)+2*(drop-dy);
  const start=[u,w,dx,dy];
  if(kind!=='Modeled')start.push(DRAG*D);
  function residual(a){
   if(Math.abs(a[0])>D||Math.abs(a[1])>D||Math.abs(a[4]??0)>.5)return null;
   const f=run(a);
   if(!f)return null;
   const endU=f.vx/f.vz,endW=f.vy/f.vz;
   const sx=a[0],sy=a[1];
   const err=[
    f.x-x-sx-dx,
    f.y-y-sy+G*f.seconds**2/2-dy,
    horizontal==='hra'?sx-D*Math.tan(p.hra*radians):
     horizontal==='haa'?D*(endU-Math.tan(p.haa*radians)):f.x-px,
    vertical==='vra'?sy-Math.hypot(D,sx)*Math.tan(p.vra*radians):
     vertical==='vaa'?D*(endW-Math.hypot(1,endU)*Math.tan(p.vaa*radians)):f.y-py
   ];
   if(timed)err.push((f.seconds/value-1)*D);
   if(kind==='ZoneSpeed')err.push((f.speed-value)*FPS*t);
   if(kind==='Plate height')err.push(f.y-value);
   if(kind==='VAA')err.push(D*(endW-Math.hypot(1,endU)*Math.tan(value*radians)));
   return err;
  }
  const a=matchFlight(residual,start);
  if(!a||(a.length===5&&!inRange(a[4]/D,.00085,.0035)))continue;
  const f=run(a,true);
  if(!f||f.seconds>2||!(f.seconds>0))continue;
  if(timed&&hasSpeed&&Math.abs(f.speed-p.zoneSpeed)>2)continue;
  path=f;solution=a;source=kind;break;
 }
 if(!path)return null;
 const sx=solution[0]/D,sy=solution[1]/D;
 // If only the relative flight is known, translate it to a supplied
 // crossing without changing velocity, acceleration or any measured origin.
 const inferredX=side&&!measuredSide&&horizontal!=='side'?p.plateSide-path.x:0;
 const inferredY=height&&!measuredHeight&&vertical!=='height'?p.plateHeight-path.y:0;
 const offsetX=inRange(x+inferredX,-5,5)?inferredX:0;
 const offsetY=inRange(y+inferredY,1,9)?inferredY:0;
 if(offsetX||offsetY)release={...release,releaseX:x+offsetX,releaseY:y+offsetY};
 const aim={x:12*(path.x+offsetX-dx),y:12*(path.y+offsetY-ZONE_Y-dy)};
 // The dashed guide shows the movement convention at the same elapsed
 // time and depth as the flying ball. It is not a second measured pitch.
 function at(t,reference=false){
  const a=sample(path,t);
  if(!reference)return [a[0]+offsetX,a[1]+offsetY,a[2]];
  const d=a[2]+D,seconds=Math.min(1,Math.max(0,t))*path.seconds;
  return [x+offsetX+sx*d,y+offsetY+sy*d-G*seconds**2/2,a[2]];
 }
 const speedAt=t=>Math.hypot(...sample(path,t,true))/FPS;
 const tunnelTime=crossing(t=>at(t)[2]>=-TUNNEL_FT);
 const apex=crossing(t=>sample(path,t,true)[1]<=0);
 const rise=12*Math.max(0,at(apex)[1]-release.releaseY,path.y-y);
 const launch=anglesOf(...sample(path,0,true)),approach=anglesOf(path.vx,path.vy,path.vz);
 return {p,seconds:path.seconds,referenceSeconds:path.seconds,source:calibration?.source??source,drag:solution[4]===undefined?drag:solution[4]/D,
  vertical,horizontal,speedAt,aim,at,rise,launch,approach,
  tunnelTime,tunnel:at(tunnelTime),end:at(1),release};
}
function naturalFlight(p,fallback={x:0,y:0},place=false){
 return trajectory(p,p.release,fallback,place,true);
}
// A moved target is a new throw. Reuse the original drag and release,
// while allowing flight time to vary with launch direction.
function retarget(p,point,place,original){
 return trajectory(p,original?.release??p.release,point,place,false,original);
}
function suggestedTarget(p,fallback){
 const f=naturalFlight(p,fallback,true);
 return f?{x:12*f.end[0],y:12*(f.end[1]-ZONE_Y)}:fallback;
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
function makeSlot(p,fallback){
 const {flight,cacheKey,...source}=p;
 return {...source,manual:false,fallback:{...fallback},target:{...fallback}};
}
// Take every pitch. Use the same 17 × 24 inch rectangle as the chart.
// Precompute the calls once so a replay or seek cannot change the result.
function calledPitch({balls,strikes},{x,y}){
 const strike=Math.abs(x)<=8.5&&Math.abs(y)<=12;
 if(strike)strikes++;else balls++;
 const outcome=strikes===3?'Strikeout':balls===4?'Walk':'';
 return {balls,strikes,outcome,call:strike?'Strike '+strikes:'Ball '+balls};
}
// These are illustrative choices, independent of player data or pitch names.
// Relative speed groups keep the same approach for youth and custom arsenals.
function chooseABPitch(pitches,hardSpeed,history,{balls,strikes},random){
 const last=history.at(-1);
 const pick=list=>list[Math.floor(random()*list.length)];
 if(pitches.length===1)return pitches[0];
 const hard=p=>p.v>=hardSpeed;
 let hardChance=balls>strikes ? .76 : strikes>balls ? .42 : .60;
 if(balls-strikes>=2)hardChance=balls===3&&strikes===0 ? .91 : .82;
 else if(last){
  // Change speeds after an elevated heater, or come back hard after going soft.
  if(hard(last)&&last.target.y>4)hardChance-=.21;
  else if(!hard(last))hardChance+=.14;
 }
 const wantHard=random()<hardChance;
 // Allow double-ups but usually break a run of the same pitch.
 const change=last&&last.id===history.at(-2)?.id&&random()<(balls>strikes ? .3 : .85);
 const choices=change?pitches.filter(p=>p.id!==last.id):pitches;
 const preferred=choices.filter(p=>hard(p)===wantHard);
 return pick(preferred.length?preferred:choices);
}
function abTarget(p,hardSpeed,history,{balls,strikes},random){
 const last=history.at(-1);
 const attack=balls-strikes>=2;
 const full=balls===3&&strikes===2;
 const chaseChance=attack||full ? .04 : strikes===2&&balls<2 ? .56 : strikes>balls ? .27 : .11;
 const chase=random()<chaseChance;
 const ride=p.v>=hardSpeed&&p.i>=11;
 let upChance=p.v>=hardSpeed&&p.i>6 ? .31 : .09;
 if(ride)upChance=last?.target.y< -4 ? .9 : .72;
 // Work toward the pitch's movement side or cross to the other edge.
 // Target in inches from center, then add independent command variation.
 const spread=radius=>(random()+random()-1)*radius;
 const clamp=(n,limit)=>Math.max(-limit,Math.min(limit,n));
 let point;
 for(let attempt=0;attempt<12;attempt++){
  const up=random()<upChance;
  const side=p.h&&random()<.64?Math.sign(p.h):random()<.5?-1:1;
  const wide=chase&&Math.abs(p.h)>9&&random()<.45;
  const aimX=wide?11:attack?3.8:full?5:5.6;
  const aimY=chase&&!wide?14.5:attack?4.5:full?6:7;
  point={x:clamp(side*aimX+spread(9),14),y:clamp((up?1:-1)*aimY+spread(12),21)};
  if(history.every(t=>Math.hypot(t.target.x-point.x,t.target.y-point.y)>4))break;
 }
 return point;
}
function randomAtBat(pitches,random=Math.random){
 if(!pitches.length)return [];
 const hardSpeed=Math.max(...pitches.map(p=>p.v))-4;
 const history=[];
 let count={balls:0,strikes:0};
 while(!count.outcome){
  const p=chooseABPitch(pitches,hardSpeed,history,count,random);
  const item=makeSlot(p,{x:0,y:0});
  item.manual=true;
  item.target=abTarget(p,hardSpeed,history,count,random);
  count=calledPitch(count,item.target);
  item.count=count;
  history.push(item);
 }
 return history;
}
function targetBounds(points,tunneling){
 const vertical=tunneling?30:14;
 const zoom=Math.max(1,...points.map(p=>Math.max(Math.abs(p.x)/16,Math.abs(p.y)/vertical)));
 return {x:Math.ceil(16*zoom-1e-7),y:Math.ceil(vertical*zoom-1e-7)};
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
 // Use each throw's plate crossing, including when seeking into a gap
 // or back into flight. Leave saved colors and overlay playback alone.
 const neutral=sequential&&progress<1&&progress<(starts[slot]+seconds)/total;
 return {total,seconds,local,slot,starts,pause,waiting,remaining,neutral,visible:sequential?[paths[slot]]:paths};
}
const flightColor=(frame,p)=>frame.neutral?'#ffffff':p.col;

// One continuous seam on the unit sphere. Two samples per stitch allow
// the inset to show individual stitches while the field uses a coarser arc.
const seam=Array.from({length:216},(_,i)=>{
 const t=i*Math.PI/108;
 const x=.75*Math.cos(t)+.25*Math.cos(3*t),y=.75*Math.sin(t)-.25*Math.sin(3*t);
 return [(x+y)*Math.SQRT1_2,(y-x)*Math.SQRT1_2,Math.sqrt(.75)*Math.sin(2*t)];
});
const cross=([a,b,c],[x,y,z])=>[b*z-c*y,c*x-a*z,a*y-b*x];
const unit=v=>{const size=Math.hypot(...v);return v.map(x=>x/size)};
function spinVector(p,launch){
 if(!inRange(p.axis,0,360)||!inRange(p.spinEff,0,100))return null;
 const h=launch.horizontal*radians,v=launch.vertical*radians;
 const forward=[Math.sin(h)*Math.cos(v),Math.sin(v),Math.cos(h)*Math.cos(v)];
 const right=unit(cross([0,1,0],forward)),up=cross(forward,right);
 const tilt=p.axis*radians;
 // Efficiency determines the magnitude of the transverse component.
 // Gyro direction and seam phase are illustrative without grip tracking.
 const active=p.spinEff/100,gyro=Math.sqrt(1-active*active);
 return forward.map((z,i)=>z*gyro+active*(Math.sin(tilt)*up[i]-Math.cos(tilt)*right[i]));
}
// Rotate the three local basis vectors by RPM times simulated seconds.
// Recompute from the timeline so pause, replay and scrubbing are exact.
function rotation(axis,rpm,seconds){
 const angle=2*Math.PI*rpm*seconds/60,c=Math.cos(angle),s=Math.sin(angle);
 const [x,y,z]=axis,k=1-c;
 return [[c+k*x*x,k*x*y+s*z,k*x*z-s*y],
         [k*x*y-s*z,c+k*y*y,k*y*z+s*x],
         [k*x*z+s*y,k*y*z-s*x,c+k*z*z]];
}
function seams(ctx,x,y,r,p,seconds,ca=1,sa=0,ct=1,st=0){
 if(r<3)return;
 const axes=rotation(p.flight.spinVector,p.spin,seconds).map(([u,v,w])=>{
  const depth=w*ca-u*sa;
  return [u*ca+w*sa,-(ct*v+st*depth),ct*depth-st*v];
 });
 const [a,b,c]=axes,step=r>=22?1:4;
 ctx.save();ctx.translate(x,y);ctx.scale(r,r);
 ctx.beginPath();ctx.arc(0,0,1,0,Math.PI*2);ctx.clip();
 ctx.beginPath();
 let last=null;
 for(let i=0;i<=seam.length;i+=step){
  const [u,v,w]=seam[i%seam.length];
  const depth=u*a[2]+v*b[2]+w*c[2];
  if(depth>0){last=null;continue;}
  const X=u*a[0]+v*b[0]+w*c[0],Y=u*a[1]+v*b[1]+w*c[1];
  if(!last)ctx.moveTo(X,Y);
  else{
   ctx.lineTo(X,Y);
   if(step===1&&i%2===0){
    const [l,m,n]=cross(seam[i%seam.length],seam[i-1]);
    const dx=(l*a[0]+m*b[0]+n*c[0])*1.25,dy=(l*a[1]+m*b[1]+n*c[1])*1.25;
    ctx.moveTo(last[0]-dx,last[1]-dy);ctx.lineTo(X,Y);
    ctx.lineTo(last[0]+dx,last[1]+dy);ctx.moveTo(X,Y);
   }
  }
  last=[X,Y];
 }
 ctx.lineCap='round';ctx.lineJoin='round';ctx.lineWidth=Math.max(.014,1.15/r);
 ctx.strokeStyle='#ae2332';ctx.stroke();ctx.restore();
}

// The release point constrains the hand, not the length of a bone. Pose
// one fixed skeleton in throwing-side coordinates and translate the entire
// rig to put its fingertips at the flight origin. The slot is illustrative.
function pitcherPose({releaseX,releaseY,extension,mound=60.5},hand,size=1){
 const {sin,cos,hypot,atan2,sqrt}=Math;
 const clamp=(v,low,high)=>Math.max(low,Math.min(high,v));
 const add=(p,v,k=1)=>p.map((x,i)=>x+k*v[i]);
 const sub=(a,b)=>a.map((x,i)=>x-b[i]);
 const height=.6+(releaseY-.6)/size,side=hand*releaseX/size;
 const waist=[.02,3.31,3.77];
 // Lower deliveries lean farther forward. A wider release favors more
 // lateral trunk tilt toward the throwing side. Maintain a rigid spine.
 const bend=clamp(.58+.119*(5.8-height),.19,1.18);
 const rollAt=slot=>clamp(.55*slot+clamp((1.8-side)*.13,-.23,.23),-.82,.62);
 // Rotate the whole arm by the same angle, preserving elbow and wrist
 // flexion as well as the distance from shoulder to fingertips.
 const raise=clamp((height-6.4)*.12,0,.24);
 const arm=[[1.05,.25-raise],[.92,.70-raise],[.40,.90-raise]];
 const reach=arm.reduce((sum,[length,a])=>sum+length*cos(a),0);
 const span=1.43*cos(bend);
 // Fit the frontal arm angle near a balanced stance. Share residual
 // movement with the hips and stride instead of extending the elbow.
 const standing=height-clamp((height-5.8)*.10,-.46,.35);
 let lo=-1.33,hi=1.5;
 for(let j=0;j<22;j++){
  const angle=(lo+hi)/2,roll=rollAt(angle);
  const y=waist[1]+1.18*span*cos(roll)+.64*sin(roll)+reach*sin(angle);
  if(y<standing)lo=angle;else hi=angle;
 }
 const slot=.8*(lo+hi)/2+.2*atan2(height-4.74,Math.max(.55,side-.2));
 const roll=rollAt(slot),right=[cos(roll),sin(roll),0];
 const spine=[-sin(roll)*span,cos(roll)*span,1.43*sin(bend)];
 const upper=add(waist,spine,1.18);
 const head=add(upper,[-.42*sin(roll),.64,.40]);
 const shoulder=add(upper,right,.64);
 function segment(p,[length,a]){
  return add(p,[cos(slot)*cos(a),sin(slot)*cos(a),sin(a)],length);
 }
 const elbow=segment(shoulder,arm[0]),wrist=segment(elbow,arm[1]),tip=segment(wrist,arm[2]);
 const rubber=mound-PLATE_FT;
 const world=([x,y,z])=>[releaseX+hand*(x-tip[0])*size,releaseY+(y-tip[1])*size,
  extension-rubber+(z-tip[2])*size];
 const ground=(x,z)=>{
  const [wx,,wz]=world([x,0,z]);
  const surface=clamp(.128*(9-hypot(wx,wz+rubber-1.5)),0,.83);
  return tip[1]+(surface-releaseY)/size;
 };
 // Plant both cleats on the sloped mound. Shorten the stride as the
 // hips rise, then solve the knee in the leg's bending plane.
 function leg(trail){
  const hip=trail?[.27,3.10,3.65]:[-.24,3.10,3.94];
  const backZ=clamp(tip[2]+(1.1-extension)/size,.35,1.7);
  const target=trail?[1.10,0,backZ]:[-.56,0,5.13];
  const ankleAt=t=>{
   const [x,,z]=add(hip,sub(target,hip),t);
   return [x,ground(x,z)+(trail?.62:.225),z];
  };
  const length=t=>hypot(...sub(ankleAt(t),hip));
  let t=1;
  if(length(1)>3.23){
   let low=0,high=1;
   for(let j=0;j<16;j++){
    const mid=(low+high)/2;
    if(length(mid)>3.23)high=mid;else low=mid;
   }
   t=low;
  }
  const ankle=ankleAt(t),line=sub(ankle,hip),d=hypot(...line);
  const pole=trail?[.26,-1,.35]:[-.24,0,1];
  const normal=unit(cross(line,cross(pole,line)));
  const along=(d*d+1.67**2-1.59**2)/(2*d);
  const knee=add(add(hip,line,along/d),normal,sqrt(Math.max(0,1.67**2-along**2)));
  return {hip,knee,ankle};
 }
 return {world,ground,waist,spine,right,upper,head,shoulder,elbow,wrist,tip,legs:[leg(false),leg(true)]};
}

if(typeof module!=='undefined'&&module.exports){module.exports={calledPitch,randomAtBat,targetBounds,eligible,flightData,trajectory,comparison,playback,flightColor,moundDistance,releaseDistance,suggestedTarget,naturalFlight,retarget,spinBreak,sandboxData,clockLabel,rotation,spinVector,seam,pitcherPose};return;}

const button=document.getElementById('tab-arsenal-btn');
const panel=document.getElementById('panel-arsenal');
const host=document.getElementById('dz-arsenal');
const status=document.getElementById('dz-arsenal-status');
const profileRoot=host.attachShadow({mode:'open'});
let profile=null,pending=false,dispose=null,generation=0;
function canView(id){
 return eligible(window.DZ_AUTHORIZED,window.DZ_ROLE,window.DZ_PARENT_PLAYER_ID,profile,id) &&
   currentPlayerId===id && PLAYERS[id]===profile && !!window.DZ_SESSIONS_DB;
}
function close(){
 generation++;
 pending=false;
 dispose?.();dispose=null;
 profileRoot.replaceChildren();status.textContent='';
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
  dispose=mount(profileRoot,active,profile).dispose;
  panel.scrollIntoView({block:'start',behavior:'instant'});
 }catch(error){console.warn("Arsenal could not open:",error?.code||error?.name);denied(error)}
 finally{if(token===generation)pending=false;}
}
// The sandbox has its own shadow root and lifecycle. It never needs a player,
// a performance window, an Arsenal access probe or a TrackMan session.
function mountSandbox(root,active,draft,onLayout){
 if(!window.DZ_PITCH_SANDBOX?.canOpen()||!active())return;
 return mount(root,active,null,{draft,onLayout});
}
window.DZ_ARSENAL=Object.freeze({ready,open,close,reset,canView,mountSandbox,spinBreak,clockLabel});

function mount(root,active,player,sandbox=null){
const host=root.host;
const cleanup=new AbortController(),{signal}=cleanup;
const $=id=>root.getElementById(id);
root.innerHTML=`<link rel="stylesheet" href="./arsenal.css?v=title1">
<section id="overview">
<div class="window-row" id="window" hidden><label for="period">Performance window</label><select id="period"></select></div>
<p id="scope" role="status"></p>
<div id="module">
<div class="heading${sandbox?' sandboxHeading':''}">
${sandbox?`<div id="arsenalInfo">
<div class="arsenalTitle"><bdi id="arsenalName" role="heading" aria-level="2"></bdi>
<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="m3 6 5 5 5-5" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" fill="none"/></svg></div>
<span id="arsenalMeta"></span>
<select id="arsenalSwitch" aria-label="Switch arsenal" hidden></select>
</div>`:'<h2>Arsenal</h2>'}
<div class="segments" role="group" aria-label="Movement view">
<button type="button" aria-pressed="false" id="flat">2D Movement</button><button type="button" aria-pressed="true" id="three">3D Arsenal</button><button type="button" aria-pressed="false" id="tunneling">Pitch Tunneling</button>
${sandbox?'<button type="button" id="simulateAB" aria-pressed="false" title="Set up an at-bat with this arsenal">Simulate AB</button>':''}
</div>
<button type="button" id="expand" title="Toggle full screen" aria-label="Full screen"><svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M3 9V3H9 M15 3H21V9 M21 15V21H15 M9 21H3V15" stroke="currentColor" stroke-width="2" fill="none"/></svg><span>Full screen</span></button>
</div>
<div id="empty" class="empty" hidden></div>
<div id="visuals" class="grid"><section class="stage">
<div id="plot" hidden class="panel"></div>
<div id="simulation" class="panel">
<div class="compare-bar" id="pairBar" hidden>
${sandbox?'<button type="button" id="newAB" hidden>New AB</button>':''}
<div class="segments" id="tunnelPlayback" role="group" aria-label="Pitch playback">
<button type="button" id="overlay" aria-pressed="true">Overlay</button><button type="button" id="sequence" aria-pressed="false">Sequence</button>
</div>
<label id="gapLabel" hidden>Gap <select id="gap" aria-label="Time between pitches"><option value="1.5">1.5 s</option><option value="2.5" selected>2.5 s</option><option value="4">4 s</option><option value="6">6 s</option></select></label>
<span class="soft" id="pairStatus"></span>
</div>
<nav aria-label="Playback settings">
<div class="segments views" role="group" aria-label="Camera presets"><button type="button" data-mode="pitcher" aria-pressed="false">Pitcher</button><button type="button" data-mode="catcher" aria-pressed="true">Catcher</button><button type="button" data-mode="rhb" aria-pressed="false" title="Right-handed batter">RHB</button><button type="button" data-mode="lhb" aria-pressed="false" title="Left-handed batter">LHB</button><button type="button" data-mode="side" aria-pressed="false">Side</button><button type="button" data-mode="top" aria-pressed="false">Overhead</button><button type="button" data-mode="wide" aria-pressed="false">Wide</button><button type="button" data-mode="auto" aria-pressed="false">Auto zoom</button></div>
<div class="tools"><label class="check"><input type="checkbox" id="noSpin">No-spin guide</label><label class="check"><input type="checkbox" checked id="dots">Break lines</label><label class="check"><input type="checkbox" id="loop">Loop</label></div>
</nav>
<div class="player"><button type="button" id="play">Play</button><button type="button" id="replay" aria-label="Replay from release" title="Replay from release">Restart</button><input id="time" type="range" min="0" max="1200" step="1" aria-label="Flight timeline" value="0"><select id="speed" aria-label="Playback speed"><option value="30">1/30 speed</option><option value="10">1/10 speed</option><option value="6">1/6 speed</option><option value="3">1/3 speed</option><option value="1" selected>Real time</option></select></div>
<canvas tabindex="0" id="field" width="1600" height="740" aria-label="Simulated pitch paths from the mound to home plate. Drag or use arrow keys to pan by default; select Rotate to orbit, and scroll or pinch to zoom. Home resets the view."></canvas>
<div id="readout">
${sandbox?`<div id="spinView" hidden>
<canvas id="baseball" width="176" height="176" aria-label="Illustrative seam rotation from the pitcher’s view"></canvas>
<div><strong id="spinName"></strong><span id="spinRate"></span><small id="spinTilt"></small></div>
</div>`:''}
<div class="reading"><span id="distance"></span><span id="flightState"></span></div><div id="speeds" aria-label="Modeled pitch speed"></div></div>
<p id="unavailable" hidden></p>
<div id="camTools">
<div class="segments" role="group" aria-label="Drag behavior"><button type="button" id="orbit" aria-pressed="false">Rotate</button><button type="button" id="pan" aria-pressed="true">Pan</button></div>
<span class="camhint" id="camHint">Drag to pan · Scroll or pinch to zoom</span>
<label id="magnification"><span>Zoom</span><input id="mag" type="range" min="-105" max="161" step="1" value="0" aria-label="Camera zoom"><output id="magText">1.0×</output></label>
<button type="button" id="reset" title="Restore the last preset">Reset view</button>
</div>
<div id="angles" hidden>
<table aria-label="Vertical flight by pitch"><thead><tr><th>Pitch</th><th title="Vertical release angle">Launch</th><th title="Change in height over the first 10 feet">First 10 ft</th><th title="Maximum height gained above release">Max rise</th><th title="Vertical approach angle at the plate">VAA</th></tr></thead><tbody id="angleRows"></tbody></table>
<p class="soft" id="flightCheck" hidden></p>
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
${sandbox?`<section class="panel" id="abPanel" hidden aria-label="Simulated at-bat">
<div class="row"><h2>At-bat</h2><span id="abCount" role="status"></span></div>
<div id="abChart">
<svg id="abMap" viewBox="-18 -25 36 50" aria-label="Completed pitch locations from the catcher’s view" role="img">
<path d="M-8.5 -12H8.5V12H-8.5Z" fill="#5fbbcf18" stroke="#b9d6df" stroke-width=".32"/>
<path d="M-2.83 -12V12M2.83 -12V12M-8.5 -4H8.5M-8.5 4H8.5" fill="none" stroke="#7797a8" stroke-width=".18"/>
<path d="M-4 22H4V23L0 24L-4 23Z" fill="#abc1ce"/>
<g id="abDots"></g>
</svg>
<span class="caption">Catcher’s view</span>
</div>
<ol id="abLog" aria-live="polite"></ol>
<p class="soft">Every pitch is taken. The ball’s center determines the call. Replay repeats the sequence. New AB sets up a fresh one.</p>
</section>`:''}
<aside class="panel" id="targetPanel"><div class="row"><h2 id="targetTitle">Aim point</h2><button type="button" id="center" class="center">Center</button></div>
<div id="pairChoices" hidden>
<div id="slots"></div>
<div class="slotTools">
<button type="button" id="addPitch">+ Add pitch</button>
<button type="button" id="swap">Swap order</button>
<div id="reorder" hidden><button type="button" id="earlier" aria-label="Move selected pitch earlier" title="Move earlier">↑</button><button type="button" id="later" aria-label="Move selected pitch later" title="Move later">↓</button></div>
</div>
</div>
<div id="measureControls">
<label>Mound distance <select id="moundChoice"><option value="46">46 ft</option><option value="50">50 ft</option><option value="54">54 ft</option><option value="60.5">60 ft 6 in</option><option value="custom">Custom</option></select></label>
<label id="customLabel" hidden>Rubber to tip (ft)<input type="number" min="40" max="65" step="any" id="customMound" required></label>
<label id="throwLabel" hidden><span id="throwTitle">Solo pitch</span><select id="throwChoice"></select></label>
<button type="button" id="fitAngle">Reset to pitch data</button>
<details id="inputs">
<summary>Adjust flight inputs</summary>
<form id="inputForm">
<p>Optional for this view. Use decimal feet. A release angle takes priority over plate height and VAA.</p>
<label>Release angle (°)<input id="in-vra" type="number" step="any" min="-25" max="25"></label>
<label>Plate height (ft)<input id="in-plateHeight" type="number" step="any" min="-2" max="12"></label>
<label>Plate VAA (°)<input id="in-vaa" type="number" step="any" min="-25" max="25"></label>
<label>Release height (ft)<input id="in-releaseY" type="number" step="any" min="1" max="9"></label>
<label>Extension (ft)<input id="in-extension" type="number" step="any" min="1" max="12"></label>
<label>Flight time (s)<input id="in-zoneTime" type="number" step="any" min=".15" max="1.6"></label>
<div><button type="submit">Apply</button><button type="button" id="clearInputs">Clear inputs</button></div>
</form>
</details>
</div>
<p class="soft" id="targetHelp">Drag the target or use the sliders.</p>
<svg id="pad" viewBox="-143 -132 286 264" role="img" aria-label="Aim point from the catcher's perspective. Use the horizontal and vertical sliders for keyboard control.">
<defs><pattern id="grid" width="24" height="24" patternUnits="userSpaceOnUse"><path d="M24 0H0V24" fill="none" stroke="#95c2d2" stroke-opacity=".13"/></pattern></defs>
<rect id="targetGrid" width="286" height="264" x="-143" y="-132" fill="url(#grid)"/>
<text id="aimView" x="0" y="-112" text-anchor="middle">CATCHER’S VIEW</text>
<path d="M-68 -96H68V96H-68Z" stroke="#a5c8d5" stroke-width="1.6" fill="#5fbbcf" fill-opacity=".08"/><path d="M-22.667 -96V96M22.667 -96V96M-68 -32H68M-68 32H68" fill="none" stroke="#7797a8" stroke-width="1.2"/>
<path id="padPlate" d="M-34 107H34V114L0 123L-34 114Z" fill="#abc1ce" opacity=".7"/>
<path id="cross" stroke="#4ee6d6" stroke-width="1.2" stroke-dasharray="3 5" opacity=".72" />
<g id="aims"></g><g id="target" class="marker"><circle r="12" fill="#0c303f" stroke="#4ee6d6" stroke-width="2.5"/><circle r="5" fill="#fff"/></g>
<g id="locations" visibility="hidden">
</g></svg>
<label class="aimlabels" for="h">Horizontal<output id="hx">Center</output></label><input type="range" min="-16" max="16" step=".5" value="0" id="h">
<label class="aimlabels" for="v">Vertical<output id="vy">Center</output></label><input type="range" min="-14" max="14" step=".5" value="0" id="v">
<div class="rule"><div class="caption">Reading the flight</div><div class="hint" id="grayHint"><span></span>Gravity guide for the fastest pitch</div><div class="hint" id="breakHint"><span class="dotted"></span>Dotted lines &nbsp;·&nbsp; movement from the gravity guide</div></div>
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
// AB throws never replace the editable tunnel slots or the solo selection.
let atBat=null;
const plateMode=()=>!!atBat||tunneling;
const sequential=()=>!!atBat||(tunneling&&sequence);
let compareSlots=[0,1],speed=Number($('speed').value),gap=2.5,previewing=false;
let mound=sandbox?sandbox.draft.mound:moundDistance(player),rubber=mound-PLATE_FT;
if(sandbox)$('moundChoice').parentElement.hidden=true;
$('moundChoice').value=String(mound);
$('moundChoice').onchange=$('customMound').onchange=()=>{
 const custom=$('moundChoice').value==='custom';
 $('customLabel').hidden=!custom;
 if(custom&&!$('customMound').value)$('customMound').value=mound;
 if(custom&&!$('customMound').reportValidity())return;
 stop();
 mound=Number(custom?$('customMound').value:$('moundChoice').value);
 rubber=mound-PLATE_FT;
 shared.mound=mound;
 L=releaseDistance(shared.extension,mound);
 for(const p of [...pitches,...pair])p.release.mound=mound;
 phase=1.2;
 buildFlights();
 if(tunneling)metrics();
 displayTarget();paint();
};
const frameAt=progress=>playback(paths,sequential(),progress,speed,gap);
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
function baseball(c,x,y,r,p,color,elapsed,...view){
 const grad=c.createRadialGradient(x-r*.32,y-r*.4,.1,x,y,r);
 grad.addColorStop(0,'#fffef4');grad.addColorStop(.56,'#eeeade');
 grad.addColorStop(.86,'#bdc2c1');grad.addColorStop(1,'#83949e');
 c.beginPath();c.arc(x,y,r,0,2*PI);
 c.fillStyle=grad;c.fill();
 c.strokeStyle=color;c.lineWidth=r<14?2.4:1.8;c.stroke();
 seams(c,x,y,r,p,elapsed,...view);
}
function sphere([x,y,s],color,ghost,p,elapsed,...view){
 const r=Math.max(['rhb','lhb'].includes(baseMode)?1.2:7,s*.121);
 if(sandbox&&!ghost&&p.flight.spinVector){
  baseball(ctx,x,y,r,p,color,elapsed,...view);
  return;
 }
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
 rhb:[177.2,-1.5,'RIGHT-HANDED BATTER'],lhb:[182.8,-1.5,'LEFT-HANDED BATTER'],
 side:[90,0,'LEVEL SIDE VIEW'],top:[90,90,'OVERHEAD'],wide:[39,15,'WIDE VIEW'],auto:[6.25,4.1,'AUTO ZOOM']
};
const defaultView='catcher';
const cam={yaw:presets[defaultView][0],tilt:presets[defaultView][1],mag:1,x:0,y:0};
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
// The mound figure uses the same world coordinates and projection as the ball.
// Build the pose only when the release changes, then reuse its shaded image
// throughout playback, including pans and the automatic zoom to home plate.
// Keep proportions stable when a coach edits the release, switches
// pitches or changes the mound. A sandbox has no player measurements.
const bodyScale=(!sandbox&&moundDistance(player)===50) ? .88 : 1;
let pitcherModel, pitcherImage;
function makePitcher(pose){
 const {world,ground,waist,spine,right,upper,head,shoulder,elbow,wrist,tip,legs}=pose;
 const points=[],faces=[];
 const sub=(a,b)=>a.map((x,i)=>x-b[i]);
 const add=(p,v,k=1)=>p.map((x,i)=>x+v[i]*k);
 const cross=([x,y,z],[a,b,c])=>[y*c-z*b,z*a-x*c,x*b-y*a];
 const unit=v=>{const n=Math.hypot(...v)||1;return v.map(t=>t/n)};
 const X=[1,0,0],up=[0,1,0],Z=[0,0,1];
 const navy=0x142940,ink=0x081726,teal=0x02a7aa,deep=0x00636e,mint=0x68ebe2;
 const white=0xf1fcff,pants=0xdee7ef,skin=0xe3a379,shade=0xb46d49,hair=0x372422;
 const leather=0xa25328,tan=0xd78b47,lace=0x502819;

 // Form a surface from elliptical cross sections. Each row is a center,
 // two radii, and an optional color for the band above it.
 function loft(rows,color,axis=up,across=X,n=16,stripe){
  const rings=rows.map(([center,w,h,,direction])=>{
   const a=unit(direction||axis),normal=cross(across,a);
   const v=unit(Math.hypot(...normal)<.05?cross(Z,a):normal),u=cross(a,v);
   return Array.from({length:n},(_,i)=>add(add(center,u,w*cos(i*2*PI/n)),v,h*sin(i*2*PI/n)));
  });
  const start=points.length;
  for(let j=0;j<rows.length;j++){
   for(let i=0;i<n;i++){
    const next=(i+1)%n,k=start+j*n+i,l=start+j*n+next;
    const along=sub(rings[min(j+1,rows.length-1)][i],rings[max(0,j-1)][i]);
    const round=sub(rings[j][next],rings[j][(i+n-1)%n]);
    const [nx,ny,nz]=unit(cross(along,round));
    const key=max(0,-.61*nx+.71*ny+.35*nz);
    const rim=max(0,.63*nx+.36*ny-.69*nz);
    points.push([...world(rings[j][i]),.55+.51*key+.31*rim+.065*ny]);
    if(j===0)continue;
    const c=stripe?.(i,j)||rows[j-1][3]||color;
    faces.push([k-n,l-n,l,c],[k-n,l,k,c]);
   }
  }
  for(let i=1;i<n-1;i++){
   const end=start+(rows.length-1)*n;
   faces.push([start,start+i,start+i+1,rows[0][3]||color],[end,end+i,end+i+1,color]);
  }
 }
 function oval(center,w,h,d,color,axis=up,across=X,n=12){
  const a=unit(axis);
  loft([-.996,-.83,-.5,0,.5,.83,.996].map(t=>{
   const k=Math.sqrt(1-t*t);
   return [add(center,a,t*h),k*w,k*d];
  }),color,a,across,n);
 }
 function limb(from,to,profile,c,guide=X,n=14,stripe){
  const dir=sub(to,from);
  loft(profile.map(([t,r,d=r,col])=>[add(from,dir,t),r,d,col]),c,dir,guide,n,stripe);
 }
 function trim(p,q,r,c){limb(p,q,[[0,r],[1,r]],c,X,6)}
 // Painted block lettering follows the curvature and tilt of the fabric.
 function monogram(at){
  // Join the outlines with narrow curved panels instead of stamping a
  // screen-space label over the player when the camera turns.
  function panel(a,b,c,d){
   if(Math.hypot(a[0]-c[0],a[1]-c[1])>Math.hypot(a[0]-b[0],a[1]-b[1]))[b,c]=[c,b];
   const count=6;
   for(let i=0;i<=count;i++){
    const k=points.length;
    const edge=(p,q)=>points.push([...world(at(mix(p[0],q[0],i/count)*hand,mix(p[1],q[1],i/count))),1]);
    edge(a,b);edge(c,d);
    if(i)faces.push([k-2,k-1,k,white],[k-1,k,k+1,white]);
   }
  }
  panel([-.99,-.56],[-.76,-.56],[-.99,.56],[-.76,.56]);
  panel([-.77,.56],[-.31,.56],[-.77,.34],[-.4,.34]);
  panel([-.31,.56],[-.10,.35],[-.4,.34],[-.33,.26]);
  panel([-.10,.35],[-.10,-.35],[-.33,.26],[-.33,-.26]);
  panel([-.31,-.56],[-.10,-.35],[-.4,-.34],[-.33,-.26]);
  panel([-.77,-.56],[-.31,-.56],[-.77,-.34],[-.4,-.34]);
  panel([.08,.56],[.96,.56],[.08,.34],[.96,.34]);
  panel([.68,.35],[.96,.35],[.055,-.35],[.34,-.35]);
  panel([.055,-.34],[.95,-.34],[.055,-.56],[.95,-.56]);
 }

 // Braced lead leg and a trailing cleat rolling onto its toe.
 const feet=[];
 for(const [idx,{hip,knee,ankle}] of legs.entries()){
  const [x,,z]=ankle,trail=!!idx,base=ground(x,z);
  feet.push(world([x,base,z]));
  const thigh=sub(knee,hip),shin=sub(ankle,knee),joint=sub(ankle,hip);
  const leg=(t,w,d=w,axis=t<1?thigh:shin)=>[t<1?add(hip,thigh,t):add(knee,shin,t-1),w,d,null,axis];
  loft([leg(-.105,.239,.231),leg(.042,.338,.36),leg(.32,.322,.323),leg(.72,.26,.269),
   leg(.91,.246,.248,joint),leg(.97,.237,.241,joint),leg(1,.241,.241,joint),leg(1.08,.222,.228,joint),
   leg(1.15,.214),leg(1.29,.22),leg(1.63,.18),leg(1.76,.165),leg(1.81,.18),leg(1.87,.16),
   leg(1.92,.17),leg(1.98,.148)],pants,thigh,X,20,i=>i===(trail?0:10)?deep:null);
  const dir=trail?[.16,-.92,.37]:[-.13,-.1,1];
  const shoe=trail?[x+.04,base+.43,z-.025]:[x-.03,base+.142,z+.145];
  const sole=unit(cross(dir,X));
  for(const [h,r,c] of [[-.096,.064,white],[-.057,.07,teal],[.012,.134,navy]]){
   oval(add(shoe,sole,h),.174,.43,r,c,dir);
  }
  oval(ankle,.159,.148,.181,navy);
  // Two rows of studs on the outsole are visible as the heel lifts.
  for(const t of [-.244,-.09,.115,.254]){
   for(const side of [-1,1]){
    const p=add(add(add(shoe,dir,t),sole,-.149+abs(t)*.094),X,side*.072);
    oval(p,.032,.031,.049,navy,sole,X,6);
   }
  }
  for(const t of [-.04,.025,.09]){
   const p=add(add(shoe,dir,t),sole,.139);
   trim(add(p,X,-.085),add(p,X,.085),.012,white);
  }
 }
 // Tucked jersey, belt loops and side piping.
 const front=unit(cross(right,spine));
 const side=unit(cross(spine,front));
 loft([[[-.02,2.85,3.77],.412,.305],[[0,3.01,3.75],.539,.39],[[0,3.14,3.78],.56,.407],[waist,.53,.37],
  [[.02,3.41,3.82],.51,.36]],pants,up,[1,0,-.21],24);
 limb([.02,3.264,3.79],[.015,3.395,3.81],[[0,.564,.409],[1,.555,.41]],navy,X,32,
  i=>i%5===1?pants:null);
 const neck=add(upper,spine,.18);
 const torso=(t,w,d)=>[add(waist,spine,t),w,d,null,add(up,sub(spine,up),ease((t-.09)/.45))];
 loft([torso(.046,.479,.32),torso(.09,.531,.369),torso(.135,.559,.402),torso(.19,.532,.394),
  torso(.235,.55,.419),torso(.36,.51,.375),torso(.55,.556,.39),torso(.89,.66,.435),
  torso(1.13,.707,.409),torso(1.25,.62,.344),torso(1.33,.32,.253)],teal,spine,right,32,
  (i,j)=>j<9&&[0,15,16,31].includes(i)?deep:null);
 limb(add(upper,spine,.06),neck,[[0,.31,.27,navy],[.53,.284,.25,mint],[.7,.272,.25,navy],[1,.245,.23]],navy,right,24);
 // Back wordmark and smaller chest insignia, always readable for either hand.
 function jersey(t,x,sign){
  const w=t<.89?mix(.556,.66,(t-.55)/.34):mix(.66,.707,(t-.89)/.24);
  const d=t<.89?mix(.39,.435,(t-.55)/.34):mix(.435,.409,(t-.89)/.24);
  return add(add(add(waist,spine,t),side,x),front,sign*(d*Math.sqrt(1-(x/w)**2)+.011));
 }
 monogram((x,y)=>jersey(.913+y*.343,x*.388,-1));
 monogram((x,y)=>jersey(.976+y*.158,.236-x*.167,1));
 // Short sleeves with contrasting cuffs.
 function sleeve(shoulder,elbow){
  limb(shoulder,elbow,[[-.23,.095],[-.15,.218],[.03,.291],[.24,.272],[.45,.245],
   [.51,.253],[.55,.253,undefined,navy],[.595,.252,undefined,white],[.623,.251,undefined,navy],[.68,.25]],teal,Z,20);
 }
 const gloveSide=add(upper,right,-.624),tuck=add(gloveSide,[-.22,-.72,.19]),pocket=add(tuck,[.515,.28,.29]);
 sleeve(gloveSide,tuck);
 limb(gloveSide,tuck,[[.35,.209],[.69,.174],[.98,.157],[1.13,.091]],navy);
 limb(tuck,pocket,[[-.14,.10],[0,.164],[.26,.183],[.74,.126],[.86,.145,undefined,mint],[.90,.145,undefined,navy],[1,.155]],navy);
 // Leather glove, rolled finger stalls, thumb, dark web and laces.
 const gloveAxis=[.47,.87,-.13];
 oval(pocket,.31,.365,.221,leather,gloveAxis);
 oval(add(pocket,X,.126),.26,.28,.195,lace,gloveAxis);
 for(let j=0;j<4;j++){
  const p=add(pocket,[-.225+j*.107,.02,.115]);
  const q=add(p,[.055+.038*j,.296+.042*sin(j*.91),-.035]);
  limb(p,q,[[0,.087],[.64,.078],[1,.065],[1.09,.026]],j%2?leather:tan);
  trim(add(p,[0,.08,.084]),add(q,[0,.025,.067]),.012,lace);
  trim(add(q,[-.071,-.036,.07]),add(q,[.069,-.042,.07]),.016,lace);
 }
 oval(add(pocket,[.23,-.015,.11]),.111,.283,.111,tan,[.75,.62,.1]);
 trim(add(pocket,[-.228,-.117,.15]),add(pocket,[.126,-.166,.164]),.024,lace);

 // Head faces the plate. The bill, hairline and ears read from the rear too.
 const at=(x,y,z)=>add(head,[x,y,z]);
 limb(upper,head,[[.07,.204],[.65,.197],[.92,.212]],skin);
 loft([[at(0,-.377,.124),.123,.136],[at(0,-.301,.055),.222,.248],
  [at(0,-.124,0),.282,.321],[at(0,.102,0),.288,.329],[at(0,.26,0),.243,.27]],skin,up,X,22);
 oval(at(0,.009,-.096),.296,.299,.26,hair,up,X,20);
 for(const d of [-1,1]){
  oval(at(d*.282,-.073,-.015),.062,.096,.052,skin);
  oval(at(d*.267,.027,.088),.033,.11,.075,hair);
  trim(at(d*.044,.022,.319),at(d*.177,.039,.268),.021,hair);
  oval(at(d*.112,-.016,.297),.041,.016,.012,ink);
 }
 oval(at(0,-.084,.317),.048,.081,.057,shade);
 trim(at(-.076,-.206,.315),at(.076,-.206,.315),.012,lace);
 const hatAxis=[0,1,-.04],crown=at(0,.084,-.014);
 loft([[crown,.321,.381,deep],[add(crown,hatAxis,.032),.322,.38],
  [add(crown,hatAxis,.147),.30,.356],[add(crown,hatAxis,.244),.236,.28],
  [add(crown,hatAxis,.314),.137,.154],[add(crown,hatAxis,.344),.018,.021]],navy,hatAxis,X,24,
  (i,j)=>j>1&&i%4===0?0x1b3851:null);
 oval(add(crown,hatAxis,.341),.046,.03,.046,teal);
 oval(at(0,.151,-.383),.099,.049,.013,deep);
 trim(at(-.063,.15,-.397),at(.063,.15,-.397),.015,mint);
 oval(at(0,.088,.362),.325,.034,.284,deep,[0,1,.19],X,22);
 oval(at(0,.109,.369),.312,.024,.284,teal,[0,1,.19],X,22);
 monogram((x,y)=>at(-x*.112,.224+y*.108,.342-.036*y-.025*x*x));
 // The wrist and fingertips end at the measured release in all views.
 sleeve(shoulder,elbow);
 limb(shoulder,elbow,[[.46,.187],[.737,.171],[.94,.139],[1.07,.121]],skin,Z);
 limb(elbow,wrist,[[-.10,.099],[.04,.139],[.245,.158],[.48,.139],[.78,.101],[1,.092]],skin,Z);
 const palm=unit(sub(tip,wrist)),across=unit(cross(palm,up));
 limb(wrist,tip,[[-.08,.085,.077],[.22,.11,.073],[.55,.138,.078],[.68,.121,.064]],skin,across);
 for(let j=0;j<4;j++){
  const a=add(add(wrist,palm,.229),across,(j-1.5)*.062);
  const b=add(add(tip,palm,-[.07,.002,.012,.047][j]),across,(j-1.5)*.059);
  limb(a,b,[[0,.037],[.7,.030],[1,.02]],skin);
 }
 oval(add(add(wrist,palm,.169),across,-.118),.046,.109,.043,skin,add(palm,[.1,-.42,.15]));
 return {points,faces,feet};
}

// A small, depth-tested canvas keeps the glove, face and limbs in the
// correct order through a full orbit without requiring WebGL or an asset.
function projectPitcher({points,faces},raw,depth,resolution){
 let left=Infinity,top=Infinity,right=-Infinity,bottom=-Infinity;
 const verts=points.map(p=>{
  const [x,y]=raw(p);
  left=min(left,x);right=max(right,x);top=min(top,y);bottom=max(bottom,y);
  return [x,y,1/depth(p),p[3]];
 });
 const density=min(resolution,1170/max(right-left,bottom-top));
 left-=2/density;top-=2/density;
 const layer=document.createElement('canvas');
 const w=layer.width=Math.ceil((right-left)*density)+2;
 const h=layer.height=Math.ceil((bottom-top)*density)+2;
 const pen=layer.getContext('2d'),pixels=pen.createImageData(w,h),rgba=pixels.data;
 const zBuffer=new Float32Array(w*h);
 for(const p of verts){p[0]=(p[0]-left)*density;p[1]=(p[1]-top)*density}
 for(const [a,b,c,rgb] of faces){
  const [ax,ay,az,al]=verts[a],[bx,by,bz,bl]=verts[b],[cx,cy,cz,cl]=verts[c];
  const det=(bx-ax)*(cy-ay)-(by-ay)*(cx-ax);
  if(abs(det)<.0001)continue;
  const x0=Math.ceil(min(ax,bx,cx)),x1=max(ax,bx,cx),y1=max(ay,by,cy);
  const du=(cy-ay)/det,dv=(ay-by)/det;
  const red=rgb>>16,green=(rgb>>8)&255,blue=rgb&255;
  for(let y=Math.ceil(min(ay,by,cy));y<=y1;y++){
   let u=(x0-ax)*du+(y-ay)*(ax-cx)/det,v=(x0-ax)*dv+(y-ay)*(bx-ax)/det;
   for(let x=x0;x<=x1;x++,u+=du,v+=dv){
    if(u<-.00001||v<-.00001||u+v>1.00001)continue;
    const i=y*w+x,z=az+(bz-az)*u+(cz-az)*v;
    if(z<=zBuffer[i])continue;
    const light=al+u*(bl-al)+v*(cl-al);
    zBuffer[i]=z;
    rgba[i*4]=red*light;rgba[i*4+1]=green*light;rgba[i*4+2]=blue*light;rgba[i*4+3]=255;
   }
  }
 }
 pen.putImageData(pixels,0,0);
 return {layer,left,top,width:w/density,height:h/density};
}

function draw(items,progress,mode=defaultView,breaks=true,showNoSpin=false){
 const frame=frameAt(progress),placed=plateMode();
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
 const range=batter?1:74.5-37.5*ease((-ca-.5)*2);
 const eyeX=baseMode==='rhb'?2.7:-2.7;
 const cx=batter?eyeX-range*ct*sa:0;
 const cz=batter?1.5+range*ct*ca:-26.5,cy=batter?(5+10/12)-range*st:3.05;
 function depth([x,y,z]){return range+ct*((z-cz)*ca-(x-cx)*sa)-st*(y-cy)}
 function raw([x,y,z]){
  x-=cx;z-=cz;y-=cy;
  // The side preset is a fixed ruler along the lane. No perspective zoom.
  if(baseMode==='side'&&cam.yaw===90&&cam.tilt===0)return [z,-y,1];
  const d=z*ca-x*sa,s=range/(range+ct*d-st*y);
  return [s*(x*ca+z*sa),-s*(ct*y+st*d),s]
 }
 // Fit the whole trajectory for every selection before playback. Do not
 // change the projection while the ball travels or between pitches.
 const marks=[];
 const full=max(ease((abs(sa)-.15)/.4),ease((st-.085)/.20));
 for(const p of items){
  const {head,world,tip,legs}=p.flight.pose;
  const [x,y,z]=world(head);
  for(const offset of [-.8,.8])marks.push(raw([x+offset,y+.6,z]));
  const release=world(tip);
  marks.push(raw(release));
  for(const leg of legs){
   const [footX,footY,footZ]=world(leg.ankle);
   marks.push(raw([footX,mix(min(y,release[1])-.9,footY-.35,full),footZ]));
  }
 }
 // Keep the back cleat and a strip of dirt in frame behind the pitcher.
 if(baseMode==='pitcher')marks.push(raw([hand,.64,1-rubber]));
 const extent=placed?1.55:Math.max(3,(Math.max(...pitches.map(p=>abs(p.h)))+16)/12+.3);
 const highBound=placed?4:Math.max(5.4,Y+(Math.max(...pitches.map(p=>p.i))+14)/12+.3);
 const lowBound=placed?1.2:Math.min(0,Y+(Math.min(...pitches.map(p=>p.i))-14)/12-.3);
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
 const endPoints=[[0,Y,0],[-.71,Y-1,0],[.71,Y+1,0],...(placed?[]:items.map(p=>pos(p,1,true))),
  ...items.map(p=>pos(p,1)),...(showNoSpin?[pos(fastest,1,true)]:[])].map(raw);
 const xs=endPoints.map(p=>p[0]),ys=endPoints.map(p=>p[1]);
 const nearScale=min(base*2.25,1000/(max(...xs)-min(...xs)),508/(max(...ys)-min(...ys)));
 const scale=(batter?740/(2*Math.tan(30*PI/180)):mix(mix(base,broad,auto),nearScale,atPlate))*cam.mag;
 const dx=800+cam.x-(batter?0:scale)*mix(mix((left+right)/2,(wide[0]+(hand>0?right:left))/2,auto),(min(...xs)+max(...xs))/2,atPlate);
 const dy=(batter?370:391)+cam.y-(batter?0:scale)*mix(mix((high+low)/2,(high+wide[1])/2,auto),(min(...ys)+max(...ys))/2,atPlate);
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
 // Give the mound a solid slope at eye level. A stack of transparent
 // disks alone lets the grass show through beneath the landing foot.
 disk(0,1.5-rubber,9,0,'#71503f','#b89574');
 if(mode!=='side'){
  const arc=(r,h,start)=>Array.from({length:49},(_,j)=>{
   const t=start+PI*j/48,x=r*cos(t),z=r*sin(t);
   return [ca*x+sa*z,h,1.5-rubber+sa*x-ca*z];
  });
  const base=view([0,0,1.5-rubber]),peak=view([0,.83,1.5-rubber]);
  const clay=ctx.createLinearGradient(0,base[1]+2,0,peak[1]-2);
  clay.addColorStop(0,'#76503e');clay.addColorStop(1,'#986b4b');
  const distance=Math.hypot(range*ct*sa,cz-range*ct*ca+rubber-1.5);
  if(cy+st*range<.15*distance)line([...arc(9,0,0),...arc(2.54,.83,PI)],null,0,clay);
  for(let j=1;j<=14;j++)disk(0,1.5-rubber,9-j*.46,j*.059,'rgba(221,169,109,.041)');
 }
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

 line([[-w,1.6,0],[w,1.6,0],[w,3.6,0],[-w,3.6,0],[-w,1.6,0]],'#d5e8fabf',2.4,'#94e2ef15');
 for(let k of [-1,1]){
  line([[k*w,0,0],[k*w,1.6,0]],'#b6ccdc70',1,null,[4,4]);
  line([[k*w/3,1.6,0],[k*w/3,3.6,0]],'#bbd3e448',1.5);
  line([[-w,Y+k/3,0],[w,Y+k/3,0]],'#bbd3e448',1.5)
 }
 // A shared overlay follows the pitch being edited. Solo and sequence
 // playback use the visible pitch, and a tunnel overlay uses its active slot.
 const focus=tunneling?pair[slot]:list.find(p=>p.id===focusedPitch);
 const {release,pose}=(list.length===1?list[0]:focus||list[0]).flight;
 const poseKey=[hand,mound,release.releaseX,release.releaseY,release.extension].join('/');
 if(pitcherModel?.key!==poseKey){
  pitcherModel={key:poseKey,...makePitcher(pose)};
  pitcherImage=null;
 }
 for(const [x,y,z] of pitcherModel.feet){
  for(let j=1;j<=5;j++){
   const h=y-.008*j;
   line(Array.from({length:25},(_,k)=>[x+j*.089*cos(k*PI/12),h,z+.1+(.25+j*.081)*sin(k*PI/12)]),null,0,'#140f1230');
  }
 }
 const resolution=mode==='free'&&scale<95?76:mode==='auto'||scale>95?180:scale>48?132:90;
 const imageKey=[baseMode,cam.yaw,cam.tilt,resolution].join('/');
 if(pitcherImage?.key!==imageKey){
  pitcherImage={key:imageKey,...projectPitcher(pitcherModel,raw,depth,resolution)};
 }
 const model=pitcherImage;
 ctx.save();
 ctx.imageSmoothingQuality='high';
 ctx.drawImage(model.layer,dx+model.left*scale,dy+model.top*scale,model.width*scale,model.height*scale);
 ctx.restore();
 if(mode==='side'){
  for(const p of list){
   const start=pos(p,0);
   line([start,[start[0],start[1],0]],placed?flightColor(frame,p)+'88':'#93b5c580',1.6,null,[7,9]);
  }
 }
 const finish=frame.neutral?0:ease((phase-.98)/.135);
 let balls=[];
 const reference=fastest;
 for(const ghost of (showNoSpin?[true,false]:[false]))for(const p of (ghost?[reference]:list)){
  const a=ghost?sat(f/p.flight.referenceSeconds):at(p),col=ghost?'#e2ebf2':flightColor(frame,p);
  const ps=Array.from({length:91},(_,j)=>pos(p,a*j/90,ghost));
  ctx.globalAlpha=(ghost ? .96 : 1)*(1-.71*finish);
  if(!ghost)line(ps,col+'25',10);
  line(ps,col,ghost?3:4,null,ghost?[12,9]:[]);
  if(depth(pos(p,a,ghost))>=.8)balls.push([view(pos(p,a,ghost)),col,ghost,p,a*duration(p)])
 }
 ctx.globalAlpha=1;
 if(!placed&&phase<.98)for(const [index,p] of list.entries()){
  if(index&&list.slice(0,index).some(other=>Math.hypot(other.flight.aim.x-p.flight.aim.x,other.flight.aim.y-p.flight.aim.y)<.05))continue;
  const ref=plate(p.flight.aim.x,p.flight.aim.y);
  if(ref[2]<=52)continue;
  const color=manualAim||list.every(o=>Math.hypot(o.flight.aim.x-p.flight.aim.x,o.flight.aim.y-p.flight.aim.y)<.05)?white:p.col;
  const r=24;
  ctx.globalAlpha=(1-ease((phase-.8)/.18));
  ctx.beginPath();ctx.arc(ref[0],ref[1],r,0,PI*2);ctx.strokeStyle=color;ctx.lineWidth=2;ctx.stroke();
  for(let k of [-1,1]){
   path([[ref[0]+k*10,ref[1]],[ref[0]+k*32,ref[1]]],color,2);
   path([[ref[0],ref[1]+k*10],[ref[0],ref[1]+k*32]],color,2)
  }
 }
 ctx.globalAlpha=1;
 for(let p of list){
  if(frame.neutral||at(p)<1||!breaks)continue;
  const arrive=ease((f-duration(p))/.065);
  const a=p.flight.aim,ref=plate(a.x,a.y);
  const tip=plate(a.x+p.h*arrive,a.y+p.i*arrive);
  path([ref,tip],'#06122199',7);
  path([ref,tip],p.col,4.6,null,[.1,11]);
 }
 const compared=tunneling&&!sequence&&items.length>1?compareSlots.map(j=>items[j]):[];
 if(compared.length&&compared.every(p=>at(p)>=p.flight.tunnelTime)){
  const spots=compared.map(p=>view(p.flight.tunnel));
  path(spots,'#e2f3f4b0',2.5,null,[5,5]);
  for(const [j,[x,y]] of spots.entries()){
   dot(x,y,8,'#06141d');dot(x,y,5.5,compared[j].col);
  }
 }
 balls.sort((a,b)=>a[0][2]-b[0][2]);
 for(let [v,c,g,p,t] of balls)if(v[0]>=-45&&v[0]<=1645&&v[1]>-45&&v[1]<785)sphere(v,c,g,p,t,ca,sa,ct,st);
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
  if(showNoSpin)endLabel(ref[0],ref[1],ref[0]<250?1:ref[0]>1350?-1:mirror,'Gravity guide','G',ice);
  for(const p of list){
   const [x,y]=view(p.flight.end);
   const prefix=placed?(items.indexOf(p)+1)+' · ':'';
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
 if(finish>.5&&breaks){path([[1236,43],[1310,43]],teal,4.5,null,[.1,11]);label('Pitch break',1333,43,25,white)}
 else if(showNoSpin){path([[1142,43],[1214,43]],'#d9e5ef',3,null,[12,9]);label('Gravity guide',1236,43,25,white)}
 ctx.restore();
 return {mirror,ref,view,scale,dx,dy};
}
let current=pitches.slice(),mode=defaultView,phase=1.2,running=false,raf=0,readyUntil=0,last=0,hold=0,projection,orientation=-1;
// Explain the constraint used for each individual flight. A draggable
// hypothetical endpoint must not be labeled as the original TrackMan throw.
function describeFlight(f){
 const p=f.p,a=f.inputs,r=f.release;
 const direct=p.throwLabel?'Recorded VRA':'Average VRA';
 let basis={vra:p.edits?.vra!=null?'Entered VRA':direct,height:'From plate height',vaa:'From VAA',
  target:'Plate target',aim:'Aim point'}[f.vertical];
 const notes=[];
 const fitted=['height','vra','vaa'].includes(f.vertical);
 const key=f.vertical==='height'?'plateHeight':f.vertical;
 if(fitted&&p.coverage?.[key]&&p.edits?.[key]==null)basis+=' · '+p.coverage[key];
 if(p.edits)notes.push('Temporary inputs active.');
 if(!fitted&&paths.length===1){
  if(f.manual)notes.push('Simulated for your target.');
  else{
   notes.push('No recorded vertical angle or plate height. Launch depends on the target.');
   const limits=[-12,12].map(y=>retarget(a,{x:f.end[0]*12,y},true,f));
   if(limits.every(Boolean))notes.push('Bottom to top of this zone would take '+limits.map(t=>degrees(t.launch.vertical)).join(' to ')+'.');
  }
 }else if(!fitted)basis=f.manual?'Custom target':'Assumed target';
 if(r.missing.length)notes.push('Estimated '+r.missing.join(', ')+'.');
 if(!f.manual&&inRange(a.zoneTime,.15,1.6)&&f.source!=='ZoneTime'&&abs(a.zoneTime-f.seconds)>.002)
  notes.push('Flight time does not fit. Check mound distance and extension.');
 if(inRange(a.vra,-25,25)&&abs(a.vra-f.launch.vertical)>.005)
  notes.push('Input VRA '+degrees(a.vra)+'.');
 if(inRange(a.vaa,-25,25)&&abs(a.vaa-f.approach.vertical)>.05)
  notes.push('Input VAA '+degrees(a.vaa)+'.');
 if(inRange(a.plateHeight,-2,12)&&abs(a.plateHeight-f.end[1])>1/12)
  notes.push('Input plate height '+a.plateHeight.toFixed(2)+' ft.');
 if(f.end[1]<0)notes.push('Projected below ground. Check the inputs.');
 return {basis,notes};
}
const degrees=n=>(n>=.005?'+':'')+(abs(n)<.005?0:n).toFixed(2)+'°';
function renderAngles(){
 const body=$('angleRows');
 body.replaceChildren();
 $('angles').hidden=!paths.length;
 for(const [i,f] of paths.entries()){
  const row=document.createElement('tr'),p=f.p;
  const {basis,notes}=describeFlight(f);
  const ten=f.at(0)[2]+10;
  const rise=f.at(crossing(t=>f.at(t)[2]>=ten))[1]-f.release.releaseY;
  const name=document.createElement('th'),source=document.createElement('small');
  name.scope='row';name.style.setProperty('--pitch',p.col);
  source.textContent=basis;
  name.append((tunneling?i+1+' · ':'')+p.name,source);
  row.append(name);
  for(const value of [degrees(f.launch.vertical),signed(Math.round(rise*120)/10),num(f.rise)+'″',degrees(f.approach.vertical)]){
   const td=document.createElement('td');td.textContent=value;row.append(td);
  }
  body.append(row);
  if(notes.length&&paths.length>1){
   const line=document.createElement('tr'),cell=document.createElement('td');
   cell.colSpan=5;cell.textContent=notes.join(' ');line.append(cell);body.append(line);
  }
 }
 const f=paths.length===1?paths[0]:null;
 $('flightCheck').hidden=!f;
 if(f){
  const r=f.release;
  $('flightCheck').textContent=(f.p.throwLabel?'Pitch '+f.p.throwLabel:'Pitch type average')+' · Release '+r.releaseY.toFixed(2)+' ft high, '+
   abs(r.releaseX).toFixed(2)+' ft off center · Plate '+f.end[1].toFixed(2)+' ft high. '+describeFlight(f).notes.join(' ');
 }
}
let individual=null,manualAim=false,bounds={x:16,y:14};
const viewing=()=>atBat||(tunneling?pair:individual?[individual]:current);
const selected=()=>tunneling?pair[slot]:viewing().length===1?viewing()[0]:null;
const throwCache=new Map();
function throwsFor(base){
 if(throwCache.has(base.id))return throwCache.get(base.id);
 const list=[];
 const addRow=(row,date,index,key)=>{
  if(key!==base.id)return;
  const v=row.velo??row.speed??row.RelSpeed,h=row.hb??row.HorzBreak,i=row.ivb??row.InducedVertBreak;
  if(!inRange(v,20,120)||!inRange(h,-60,60)||!inRange(i,-60,60))return;
  const missing=[];
  const read=(value,field,lo,hi,fallback)=>{
   if(inRange(value,lo,hi))return value;
   missing.push(field);return fallback;
  };
  const release={mound,missing,releaseX:read(row.relSide??row.RelSide,'side',-5,5,base.release.releaseX),
   releaseY:read(row.relHeight??row.relH??row.RelHeight,'height',1,9,base.release.releaseY),
   extension:read(row.ext??row.Extension,'extension',1,12,base.release.extension)};
  const throwLabel=(date?date+' · ':'')+'#'+(row.no??index+1)+' · '+num(v)+' mph';
  list.push({id:key,name:base.name,col:base.col,v,h,i,release,throwLabel,throwIndex:list.length,
   ...observations(row)});
 };
 if(player.dataType==='raw')player.rawPitches.forEach((r,i)=>addRow(r,r.date,i,effectiveType(r,player)));
 else for(const session of player._periodView?.sessions||[])
  (session.pitchData||[]).forEach((r,i)=>addRow(r,session.date,i,r.key));
 throwCache.set(base.id,list);
 return list;
}
function pitchMenu(){
 const p=selected(),menu=$('throwChoice');
 const options=player&&p&&!flat?throwsFor(pitches.find(a=>a.id===p.id)):[];
 $('throwLabel').hidden=!options.length;
 $('throwTitle').textContent=tunneling?'Pitch '+(slot+1)+' source':'Solo pitch';
 if(options.length){
  menu.replaceChildren(new Option('Pitch type average',''),...options.map(t=>new Option(t.throwLabel,String(t.throwIndex))));
  menu.value=p.throwIndex==null?'':String(p.throwIndex);
 }
 $('inputs').hidden=!player||!p||flat;
 $('inputs').open=false;
 if(player&&p)fillInputs(p);
}
$('throwChoice').onchange=()=>{
 stop();
 const base=pitches.find(a=>a.id===selected().id);
 const row=throwsFor(base)[$('throwChoice').value];
 phase=1.2;
 if(tunneling){
  pair[slot]=makeSlot(row||base,pair[slot].fallback);
  updatePair();
 }else{
  individual=row?{...row}:null;manualAim=false;pair=[];
  pitchMenu();buildFlights();displayTarget();paint();
 }
};
// Viewer-only inputs let a coach use B1 readings omitted by a PDF.
// Keep them on the view model, never on a saved player or session.
const inputs=['vra','plateHeight','vaa','releaseY','extension','zoneTime'];
function fillInputs(p){
 for(const field of inputs){
  const el=$('in-'+field);
  el.value=p.edits?.[field]??'';
  const value=p[field]??p.release[field];
  el.placeholder=Number.isFinite(value)?String(+value.toFixed(field==='zoneTime'?5:2)):'—';
 }
 $('clearInputs').disabled=!p.edits;
}
function restoreData(){
 stop();phase=1.2;
 if(tunneling)pair[slot].manual=false;
 else manualAim=false;
 layoutChanged();
 buildFlights();if(tunneling){metrics();previewSlot()}
 displayTarget();paint();
}
$('fitAngle').onclick=restoreData;
$('inputForm').onsubmit=e=>{
 e.preventDefault();
 const p=selected();if(!p)return;
 const edits={};
 for(const field of inputs){
  const el=$('in-'+field);
  if(el.value!==''&&Number.isFinite(el.valueAsNumber))edits[field]=el.valueAsNumber;
 }
 p.edits=Object.keys(edits).length?edits:null;
 if(!tunneling)pair=[];
 fillInputs(p);restoreData();
};
$('clearInputs').onclick=()=>{
 const p=selected();if(!p)return;
 p.edits=null;if(!tunneling)pair=[];
 fillInputs(p);restoreData();
};
function flightInputs(p){
 const release={...p.release,mound};
 if(p.edits?.releaseY!=null){
  release.releaseY=p.edits.releaseY;
  release.missing=release.missing.filter(v=>v!=='height');
 }
 if(p.edits?.extension!=null){
  release.extension=p.edits.extension;
  release.missing=release.missing.filter(v=>v!=='extension');
 }
 const {flight,cacheKey,...fields}=p;
 return {...fields,...p.edits,release};
}
const originalFlights=new WeakMap();
function buildFlights(){
 const items=viewing(),placed=plateMode();
 for(const p of items){
  const manual=placed?p.manual:manualAim;
  const point=placed?(manual?p.target:p.fallback):manual?aim:{x:0,y:0};
  const key=JSON.stringify([point.x,point.y,placed,manual,mound,p.edits]);
  if(p.cacheKey!==key){
   const data=flightInputs(p);
   const fallback=placed?p.fallback:{x:0,y:0};
   const sourceKey=JSON.stringify([placed,mound,p.edits,fallback]);
   let original=originalFlights.get(p);
   if(original?.key!==sourceKey){
    original={key:sourceKey,flight:naturalFlight(data,fallback,placed)};
    originalFlights.set(p,original);
   }
   const f=manual?retarget(data,point,placed,original.flight):original.flight;
   p.flight=f?{...f,p,inputs:data,manual,spinVector:sandbox&&p.spin!=null?spinVector(p,f.launch):null,
    pose:pitcherPose(f.release,hand,bodyScale)}:null;
   if(placed&&!manual)p.target=f?{x:f.end[0]*12,y:(f.end[1]-Y)*12}:{...point};
   p.cacheKey=key;
  }
 }
 const missing=items.filter(p=>!p.flight);
 paths=missing.length?[]:items.map(p=>p.flight);
 $('unavailable').hidden=!missing.length;
 if(missing.length){
  stop();
  $('unavailable').textContent='No physical flight fits the speed and location for '+[...new Set(missing.map(p=>p.name))].join(', ')+
   (atBat?'. Choose New AB or adjust the pitch inputs.':'. Try another location or pitch.');
 }
 for(const el of [canvas,$('camTools'),$('readout'),$('play').parentElement])el.hidden=!!missing.length;
 $('comparison').hidden=!tunneling||items.length<2||!!missing.length;
 $('distance').textContent=(mound===60.5?'60 ft 6 in':mound+' ft')+' mound';
 if(atBat){
  $('speeds').replaceChildren();
  $('spinView').hidden=true;
  return;
 }
 // Flight diagnostics remain internal.
 const calibration=paths.filter(f=>f.source!=='Modeled');
 const source=calibration.length?' Drag estimated using '+calibration.map(f=>
  (tunneling?(items.indexOf(f.p)+1)+' · ':'')+f.p.name+' ('+f.source+')').join(', ')+'.':'';
 $('modelNote').textContent='The model includes gravity, drag and '+(sandbox?'custom':'measured')+' movement. The pitcher’s pose is estimated from release.'+source+
  (paths.some(f=>f.spinVector)?' Seam orientation is illustrative.':'')+
  (tunneling?items.length===1?' Drag the marker to set the plate crossing.':' Late change compares separation at the plate with separation 23.8 ft earlier. Arrival gap excludes pauses.':
   ' The no-spin guide follows the release direction with gravity over the same flight time. HB and IVB show the final offset from that aim point. Use Side for a level view.');
 const chips=paths.map((f,j)=>{
  const el=document.createElement('span'),speed=document.createElement('b');
  el.style.setProperty('--accent',f.p.col);
  el.append((tunneling?(j+1)+' · ':'')+f.p.name,speed);
  return el;
 });
 $('speeds').replaceChildren(...chips);
}
const closeup=sandbox?$('baseball').getContext('2d'):null;
let focusedPitch=sandbox?.draft.pitches[0].key,shownBall=null,shownNeutral=false;
function showRotation(frame){
 const preferred=tunneling?pair[slot]:frame.visible.find(f=>f.p.id===focusedPitch)?.p;
 const f=frame.visible.find(f=>f.p===preferred)??frame.visible[0];
 // Follow the same throw as the pitcher, including when the active throw
 // has no tilt but another visible pitch does. Clear the last throw's data.
 if(!f?.spinVector){
  if(shownBall){
   closeup.clearRect(0,0,176,176);
   for(const id of ['spinName','spinRate','spinTilt'])$(id).textContent='';
   shownBall=null;
  }
  $('spinView').hidden=true;
  return;
 }
 $('spinView').hidden=false;
 const p=f.p,color=flightColor(frame,p);
 if(f!==shownBall||shownNeutral!==frame.neutral){
  shownBall=f;shownNeutral=frame.neutral;
  $('spinName').textContent=frame.neutral?'Pitch '+(frame.slot+1):p.name;
  $('spinName').style.color=color;
  $('spinRate').textContent=Math.round(p.spin)+' rpm · '+num(p.spinEff).replace(/\.0$/,'')+'% eff.';
  $('spinTilt').textContent=(p.spin&&p.spinEff?clockLabel(p.axis)+' tilt · ':'')+'Pitcher’s view';
 }
 closeup.clearRect(0,0,176,176);
 baseball(closeup,88,88,83,p,color,min(f.seconds,frame.local*frame.seconds));
}
function showSpeeds(frame){
 const elapsed=frame.local*frame.seconds;
 const reveal=atBat&&!frame.neutral?num(atBat[frame.slot].v)+' mph at release':'';
 const state=readyUntil?'Get ready…':frame.local>=1?reveal:frame.local===0?(atBat?'Ready':'Release'):'In flight';
 if($('flightState').textContent!==state)$('flightState').textContent=state;
 if(atBat)return;
 for(const [j,f] of paths.entries()){
  const el=$('speeds').children[j];
  el.hidden=frame.local>=1||elapsed>=f.seconds||(tunneling&&sequence&&j!==frame.slot);
  if(el.hidden)continue;
  const name=frame.neutral?'Pitch '+(j+1):(tunneling?(j+1)+' · ':'')+f.p.name;
  if(el.firstChild.textContent!==name)el.firstChild.textContent=name;
  el.style.setProperty('--accent',flightColor(frame,f.p));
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
 if(sandbox&&!atBat)showRotation(frame);
 const score=atBat?showAtBat(frame):'';
 if(plateMode()){
  let caption;
  if(sequential()){
   if(atBat){
    const pitch=atBat[frame.slot];
    caption=score+' · ';
    if(!running&&phase===0)caption+='Press Play to start';
    else if(frame.neutral)caption+='Pitch '+(frame.slot+1);
    else caption+=pitch.name+' · '+pitch.count.call;
   }else{
    caption='Pitch '+(frame.slot+1)+' of '+paths.length;
    if(!frame.neutral)caption+=' · '+paths[frame.slot].p.name;
   }
   if(frame.waiting&&!previewing)caption+=' · Next in '+num(frame.remaining)+' s';
  }else caption=pair.length===1?pair[0].name:pair.length+' pitches overlaid';
  if($('pairStatus').textContent!==caption)$('pairStatus').textContent=caption;
 }
 const finished=previewing||phase>=(atBat?1:1.2);
 $('play').textContent=running?'Pause':finished?'Replay':'Play';
 $('replay').hidden=!!atBat&&phase===0&&!running;
 $('play').classList.toggle('playing',running);
 $('play').parentElement.classList.toggle('finished',!running&&finished);
 if(orientation!==projection.mirror){orientation=projection.mirror;displayTarget()}
}
function stop(){
 running=false;cancelAnimationFrame(raf);hold=0;readyUntil=0;
}
function animate(now){
 if(!running||!active()){stop();return;}
 if(now<readyUntil){raf=requestAnimationFrame(animate);return;}
 readyUntil=0;
 const dt=Math.max(0,(now-last)/1000);last=now;
 const frame=frameAt(phase),duration=frame.total*speed;
 // Wall-clock deltas keep Real time independent of display refresh rate.
 // The short end reveal is outside flight time, even on long sequences.
 const reveal=.25;
 let elapsed=phase<1?phase*duration:duration+(phase-1)*5*reveal+hold;
 elapsed+=dt;
 phase=elapsed<duration?elapsed/duration:min(1.2,1+.2*(elapsed-duration)/reveal);
 if(phase>=1.2){
  if(atBat||!$('loop').checked)stop();
  else{
   hold=elapsed-duration-reveal;
   const pause=sequential()?gap:1.65;
   if(hold+reveal>=pause){phase=0;hold=0}
  }
 }
 paint();
 if(running)raf=requestAnimationFrame(animate)
}
function start(reset=false){
 if(flat||!current.length||!paths.length||!active())return;
 stop();if(phase>=(atBat?1:1.2)||reset||previewing)phase=0;previewing=false;
 // Hold the current frame once per start, independent of speed and sequence gaps.
 readyUntil=performance.now()+500;
 last=readyUntil;running=true;paint();raf=requestAnimationFrame(animate)
}
function toggle(){if(running){stop();paint()}else start()}
$('play').onclick=toggle;$('replay').onclick=()=>start(true);
$('loop').onchange=()=>{if(!atBat&&$('loop').checked&&!running)start()};
$('time').oninput=e=>{stop();previewing=false;phase=+e.target.value/1000;paint()};
function changeTiming(){
 const old=paths.length?frameAt(phase):null;
 speed=Number($('speed').value);gap=Number($('gap').value);
 if(old&&sequential()&&phase<1){
  const frame=frameAt(phase);
  phase=old.waiting?(frame.starts[old.slot+1]-Math.min(old.remaining,gap)/speed)/frame.total:
   (frame.starts[old.slot]+old.local*old.seconds)/frame.total;
 }
 paint();
}
$('speed').onchange=$('gap').onchange=changeTiming;
$('dots').onchange=paint;
$('noSpin').onchange=paint;
let baseMode=mode,panning=true;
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
$('orbit').onclick=()=>choosePan(false);$('pan').onclick=()=>choosePan(true);choosePan(true);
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
 if(!list.length||plateMode())return;
 if(list.length!==current.length||list.some((p,j)=>p!==current[j])){
  pair=[];individual=null;if(!sandbox)manualAim=false;
 }
 current=list;pitchMenu();buildFlights();displayTarget();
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
// Save only deliberate aim and slot changes, never camera/animation state.
function layoutChanged(){
 if(!sandbox||atBat)return;
 if(!tunneling){sandbox.onLayout({aim:manualAim?{...aim}:null});return;}
 sandbox.onLayout({tunnel:pair.map(p=>({
  key:p.id,manual:p.manual,...(p.manual?p.target:p.fallback)
 }))});
}
function setTarget(h,v){
 const point=tunneling?pair[slot].target:aim;
 if(tunneling)pair[slot].manual=true;else manualAim=true;
 point.x=min(bounds.x,max(-bounds.x,Math.round(h*2)/2));point.y=min(bounds.y,max(-bounds.y,Math.round(v*2)/2));
 layoutChanged();
 buildFlights();
 if(tunneling){metrics();previewSlot()}
 displayTarget();paint()
}
function displayTarget(){
 if(atBat||!current.length)return;
 const auto=!tunneling&&!manualAim&&paths.length>0;
 const point=tunneling?pair[slot].target:auto?paths[0].aim:aim;
 const points=tunneling?pair.map(p=>p.target):auto?paths.map(f=>f.aim):[point];
 const varied=auto&&points.some(pt=>Math.hypot(pt.x-point.x,pt.y-point.y)>.05);
 // Expand instead of clipping real pitches to the draggable default zone.
 if(!dragging){
  bounds=targetBounds(points,tunneling);
  for(const [id,value] of [['h',bounds.x],['v',bounds.y]]){
   $(id).min=-value;$(id).max=value;
  }
  const w=bounds.x*8+(tunneling?22:16),h=bounds.y*8+(tunneling?48:25);
  $('pad').setAttribute('viewBox',[-w,-h,w*2,h*2].join(' '));
  const grid=$('targetGrid');
  grid.setAttribute('x',-w);grid.setAttribute('width',2*w);
  grid.setAttribute('y',-h);grid.setAttribute('height',2*h);
  $('padPlate').setAttribute('transform','translate(0 '+(h-137)+')');
  $('aimView').setAttribute('y',-h+14);
 }
 $('aims').replaceChildren();
 if(varied)for(const f of paths.slice(1)){
  const dot=document.createElementNS($('pad').namespaceURI,'circle');
  dot.setAttribute('cx',8*orientation*f.aim.x);dot.setAttribute('cy',-8*f.aim.y);
  dot.setAttribute('fill',f.p.col);dot.setAttribute('r',10);
  $('aims').append(dot);
 }
 $('fitAngle').disabled=tunneling?!pair[slot].manual:!manualAim;
 $('fitAngle').textContent=tunneling&&pair.length>1?'Reset pitch '+(slot+1):'Reset to pitch data';
 if(tunneling){
  for(const [j,p] of pair.entries()){
   const m=$('point'+j);
   m.setAttribute('transform','translate('+8*orientation*p.target.x+' '+(-8*p.target.y)+') scale(1.45)');
   m.setAttribute('fill',p.col);
   m.classList.toggle('selected',slot===j);
   $('slot'+j).setAttribute('aria-pressed',String(slot===j));
   $('slot'+j).style.setProperty('--accent',p.col);
  }
  $('locations').append($('point'+slot));
  $('targetHelp').textContent=pair.length===1?'Drag or tap to place the pitch.':'Drag a marker or tap to place pitch '+(slot+1)+'.';
  $('earlier').disabled=slot===0;$('later').disabled=slot===pair.length-1;
  $('center').setAttribute('aria-label','Center pitch '+(slot+1));
  $('cross').setAttribute('stroke',pair[slot].col);
 }else{
  $('center').setAttribute('aria-label','Center aim point');
  const color=varied?paths[0].p.col:teal;
  $('target').firstElementChild.setAttribute('stroke',color);
  $('cross').setAttribute('stroke',color);
  $('targetHelp').textContent=varied?'Crosshair shows '+paths[0].p.name+'. Drag for a shared aim point.':
   manualAim?'Custom aim. Reset to restore pitch data.':'Drag the aim point or use the sliders.';
 }
 const horizontal=orientation*point.x;
 $('aimView').textContent=orientation<0?'CATCHER’S VIEW':'PITCHER’S VIEW';
 $('pad').setAttribute('aria-label',(tunneling?'Pitch locations from the ':'Aim point from the ')+(orientation<0?'catcher':'pitcher')+' perspective. Use sliders for keyboard control.');
 $('h').value=horizontal;$('v').value=point.y;
 const x=8*horizontal,y=-8*point.y;
 $('target').setAttribute('transform','translate('+x+' '+y+')');
 $('cross').setAttribute('d','M'+(-bounds.x*8-16)+' '+y+'H'+(bounds.x*8+16)+'M'+x+' '+(-bounds.y*8-20)+'V'+(bounds.y*8+20));
 $('hx').textContent=abs(point.x)<.05?'Center':+num(abs(point.x))+'″ '+(horizontal>0?'right':'left');
 $('vy').textContent=abs(point.y)<.05?'Center':+num(abs(point.y))+'″ '+(point.y>0?'up':'down');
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
let dragging=false;
function drag(el,move){
 let active=-1;
 el.addEventListener('pointerdown',e=>{
  if(e.button!==0||!e.isPrimary)return;
  e.preventDefault();el.setPointerCapture(e.pointerId);active=e.pointerId;dragging=true;move(e,true)
 });
 el.addEventListener('pointermove',e=>{if(e.pointerId===active)move(e,false)});
 for(let name of ['pointerup','pointercancel','lostpointercapture'])el.addEventListener(name,e=>{if(e.pointerId===active){active=-1;dragging=false;displayTarget()}});
}
drag($('pad'),(e,first)=>{
 const p=new DOMPoint(e.clientX,e.clientY).matrixTransform($('pad').getScreenCTM().inverse());
 if(tunneling&&first){
  const d=pair.map(item=>Math.hypot(p.x-8*orientation*item.target.x,p.y+8*item.target.y));
  const hit=d.indexOf(Math.min(...d));
  // Selecting an existing dot must not round or override its recorded angle.
  if(d[hit]<=22){selectSlot(d[slot]<=d[hit]?slot:hit);return;}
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
 const name=dzEscapeText(p.name);
 svg+='<g><title>'+name+' · '+num(p.v)+' mph · IVB '+signed(p.i)+' · HB '+signed(p.h)+'</title><circle cx="'+a+'" cy="'+b+'" r="10" stroke="#07151d" stroke-width="3" fill="'+p.col+'"/><text style="fill:'+p.col+';text-anchor:'+(k<0?'end':'start')+';font-weight:700" x="'+(a+k*17)+'" y="'+(b+5)+'">'+name+'</text></g>';
 }
 $('plot').innerHTML=svg+'</svg>';
}
function metrics(){
 if(paths.length<2)return;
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
 slot=j;pitchMenu();displayTarget();previewSlot();paint();
}
function updatePair(){
 const multiple=pair.length>2,rows=$('slots');
 const scroll=rows.scrollTop;
 rows.replaceChildren();$('locations').replaceChildren();
 const single=pair.length===1;
 if(single){
  sequence=false;
  compareSlots=[];
  $('sequence').setAttribute('aria-pressed','false');
  $('overlay').setAttribute('aria-pressed','true');
 }
 $('pairBar').hidden=single;
 $('gapLabel').hidden=!sequence;
 $('targetTitle').textContent=single?'Plate location':'Plate locations';
 $('grayHint').lastChild.textContent=single?'Gravity guide for this pitch':sequence?'Gravity guide for the active pitch':'Gravity guide for the fastest pitch';
 $('swap').hidden=pair.length!==2;$('reorder').hidden=!multiple;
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
   const prior=pair[j];
   pair[j]=makeSlot(pitch,prior.fallback);
   if(prior.manual){pair[j].target={...prior.target};pair[j].manual=true;}
   editOrder(j,'type');
  };
  row.append(number,el);
  if(!single){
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
 if(!single)updateComparisons();
 if(mode==='pitcher'||mode==='auto')usePreset(mode);
 $('position').textContent=pair.map((p,i)=>(i+1)+' · '+p.name).join('  /  ');
 pitchMenu();buildFlights();metrics();displayTarget();previewSlot();paint();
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
 stop();previewing=false;phase=1.2;slot=j;layoutChanged();updatePair();
 const rows=$('slots'),el=$(focus+j);
 el.focus({preventScroll:true});
 const r=el.getBoundingClientRect(),box=rows.getBoundingClientRect();
 rows.scrollTop+=max(0,r.bottom-box.bottom)+min(0,r.top-box.top);
}
function initializePair(){
 if(sandbox?.draft.tunnel.length && current.length===pitches.length){
  pair=sandbox.draft.tunnel.map(({key,x,y,manual})=>{
   const item=makeSlot(pitches.find(p=>p.id===key),manual?{x:0,y:0}:{x,y});
   if(manual){item.manual=true;item.target={x,y};}
   return item;
  });
  slot=0;compareSlots=pair.length>1?[0,1]:[];
  return;
 }
 if(current.length===1){
  const pitch=individual||current[0];
  pair=[makeSlot(pitch,{x:0,y:0})];
  slot=0;compareSlots=[];
  return;
 }
 const first=current[0],second=current.find(p=>p!==first)||first;
 const high=first.i>=second.i?1:-1;
 // Illustrative, editable locations, never taken from recorded pitches.
 pair=[makeSlot(first,{x:0,y:high*7}),makeSlot(second,{x:Math.sign(second.h)*5,y:-high*7})];
 slot=0;compareSlots=[0,1];
}
function choosePlayback(seq){
 stop();sequence=seq;phase=1.2;previewing=false;
 $('sequence').setAttribute('aria-pressed',String(sequence));
 $('overlay').setAttribute('aria-pressed',String(!sequence));
 $('gapLabel').hidden=!sequence;
 $('grayHint').lastChild.textContent=sequence?'Gravity guide for the active pitch':'Gravity guide for the fastest pitch';
 if(sequence)start(true);else paint();
}
$('sequence').onclick=()=>choosePlayback(true);
$('overlay').onclick=()=>choosePlayback(false);
$('addPitch').onclick=()=>{
 if(pair.length>=maxPitches)return;
 const pitch=[...current,...pitches].find(p=>!pair.some(q=>p.id===q.id))||current[pair.length%current.length];
 const spots=[[0,0],[-6,7],[6,7],[-6,-7],[6,-7],[-6,0],[6,0],[0,-7],[0,7],[-11,-10],[11,-10],[0,12]];
 const [x,y]=spots.find(([x,y])=>pair.every(q=>Math.hypot(q.target.x-x,q.target.y-y)>3.5))||[0,0];
 pair.push(makeSlot(pitch,{x,y}));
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
// Reveal only completed throws. Neither the list nor the count gives away
// the length or outcome of the at-bat when starting or seeking backward.
let abRevealed=-1;
function showAtBat(frame){
 const completed=frame.slot+(frame.neutral?0:1);
 const count=atBat[completed-1]?.count;
 const score=count?.outcome||'Count '+(count?.balls??0)+'–'+(count?.strikes??0);
 if(completed===abRevealed)return score;
 abRevealed=completed;
 const dots=$('abDots'),log=$('abLog');
 dots.replaceChildren();log.replaceChildren();
 $('abCount').textContent=score;
 for(let i=0;i<completed;i++){
  const p=atBat[i],{x,y}=p.target;
  const row=document.createElement('li'),number=document.createElement('b'),name=document.createElement('span');
  number.textContent=i+1;
  row.style.setProperty('--pitch',p.col);
  name.textContent=p.name;
  const speed=document.createElement('small'),call=document.createElement('strong');
  speed.textContent=num(p.v)+' mph';
  call.textContent=p.count.call;
  call.className=p.count.call.startsWith('Strike')?'calledStrike':'calledBall';
  row.append(number,name,speed,call);
  const point=document.createElementNS($('abMap').namespaceURI,'g');
  point.setAttribute('transform','translate('+(-x)+' '+(-y)+')');
  const ball=document.createElementNS(point.namespaceURI,'circle'),label=document.createElementNS(point.namespaceURI,'text');
  ball.setAttribute('r','2');ball.setAttribute('fill',p.col);
  label.textContent=i+1;label.setAttribute('y','.7');
  point.append(ball,label);dots.append(point);
  row.setAttribute('aria-label','Pitch '+(i+1)+', '+p.name+', '+speed.textContent+', '+p.count.call+
   ', '+num(abs(x))+' inches '+(x>0?'left':'right')+', '+num(abs(y))+' inches '+(y>0?'up':'down'));
  log.append(row);
 }
 return score;
}
function displayMode(isFlat,compare=false,throws=null){
 stop();flat=isFlat;tunneling=compare;atBat=throws;previewing=false;

 phase=1.2;
 $('overview').classList.toggle('flat',flat);
 $('overview').classList.toggle('tunneling',tunneling);
 $('simulation').hidden=flat;$('plot').hidden=!flat;
 $('flat').setAttribute('aria-pressed',flat);
 $('three').setAttribute('aria-pressed',!flat&&!plateMode());
 if(sandbox){
  $('simulateAB').setAttribute('aria-pressed',!!atBat);
  $('loop').parentElement.hidden=!!atBat;
  $('newAB').hidden=$('abPanel').hidden=!atBat;
  $('targetPanel').hidden=$('tunnelPlayback').hidden=$('notes').hidden=!!atBat;
 }
 $('tunneling').setAttribute('aria-pressed',tunneling);
 $('targetTitle').textContent=tunneling?'Plate locations':'Aim point';
 $('target').setAttribute('visibility',tunneling?'hidden':'visible');
 $('locations').setAttribute('visibility',tunneling?'visible':'hidden');
 for(const id of ['pairChoices','comparison'])$(id).hidden=!tunneling;
 $('pitchList').hidden=plateMode();
 $('pairBar').hidden=!plateMode();
 $('origin').textContent=tunneling?'':sharedNote;
 $('gapLabel').hidden=!sequential();
 $('breakHint').lastChild.textContent='Dotted lines · movement from the gravity guide';
 $('grayHint').lastChild.textContent=tunneling&&sequence?'Gravity guide for the active pitch':'Gravity guide for the fastest pitch';
 if(!current.length)return;
 if(atBat){
  abRevealed=-1;
  $('pairStatus').textContent='';
  buildFlights();
  $('abPanel').hidden=!paths.length;
  phase=0;paint();
 }else if(tunneling){
  if(!pair.length)initializePair();
  updatePair();
 }else{
  if(mode==='pitcher'||mode==='auto')usePreset(mode);
  $('targetHelp').textContent='Drag the target or use the sliders.';
  select(current);
 }
}
const period=player&&document.getElementById('dz-session-period');
const periodStatus=player&&document.getElementById('dz-session-status');
function refresh(){
 if(!active())return;
 stop();
 const original=getTypeSummary(player);
 const types=TYPE_INFO.map(t=>({...t,color:/^#[0-9a-f]{6}$/i.test(cssColor(t.key))?cssColor(t.key):'#a1bdce'}));
 const slices=player.dataType==='raw'?player.rawPitches.map(p=>({
  key:effectiveType(p,player),relHeight:p.relHeight??p.relH??p.RelHeight,relSide:p.relSide??p.RelSide,ext:p.ext??p.Extension,
  ...observations(p)
 })):null;
 const data=flightData(original,types,window.DZ_MOVEMENT_SCREENING?.effectiveHand(player),slices,player);
 pair=[];individual=null;manualAim=false;throwCache.clear();
 const showPeriod=player.dataType==='aggregate'&&!!player._periodView;
 $('window').hidden=!showPeriod;
 if(showPeriod){
  $('period').replaceChildren(...Array.from(period.options,opt=>opt.cloneNode(true)));
  $('period').value=period.value;
 }
 $('scope').textContent=player.dataType==='raw'?'Pitch log · grouped by current pitch type':
  dzNoTrackman(player)?'':periodStatus.textContent;
 $('empty').textContent=dzNoTrackman(player)?'Arsenal will appear here after the first TrackMan report.':
  !original.length?'No visible pitches in this window. Try another timeframe or check the pitch types on Overview.':
  'No pitches have usable velocity, IVB and horizontal break in this window.';
 setPitches(data);
}
function renameArsenal(name){
 $('arsenalName').textContent=name.trim()||'Untitled arsenal';
}
function refreshSandbox(draft){
 if(!sandbox||!active())return;
 const switching=draft!==sandbox.draft;
 const data=sandboxData(draft);
 sandbox.draft=draft;
 renameArsenal(draft.name);
 const count=draft.pitches.length;
 $('arsenalMeta').textContent=draft.hand+'HP · '+count+(count===1?' pitch':' pitches')+' · '+
  (draft.mound===60.5?'60 ft 6 in':draft.mound+' ft');
 // Keys like p1 are local to one draft. Never carry a solo selection,
 // tunnel lineup or simulated at-bat across a library switch.
 if(switching){
  pair=[];slot=0;compareSlots=[0,1];focusedPitch=draft.pitches[0].key;
 }
 mound=draft.mound;rubber=mound-PLATE_FT;
 manualAim=!!draft.aim;
 Object.assign(aim,draft.aim||{x:0,y:0});
 setPitches(data,switching);
}
function setPitches(data,switching=false){
 stop();
 const previous=pitches,oldHand=hand;
 const editing=sandbox&&!switching&&previous.length>0;
 data.mound=mound;
 for(const p of data.pitches)p.release.mound=mound;
 ({pitches,hand,releaseX,releaseY}=data);
 L=releaseDistance(data.extension,mound);shared=data;
 $('empty').hidden=!!pitches.length;
 $('visuals').hidden=!pitches.length;
 $('notes').hidden=!pitches.length;
 $('expand').hidden=!pitches.length;
 $('omitted').textContent=data.omitted.length?'Incomplete or out-of-range measurements for '+data.omitted.join(', ')+'.':'';
 const release=(hand===1?'RHP':'LHP')+' · '+releaseY.toFixed(2)+' ft high · '+Math.abs(releaseX).toFixed(2)+' ft '+(hand>0?'right':'left')+' · '+data.extension.toFixed(2)+' ft extension';
 sharedNote=sandbox?'':('Pitch-specific release · profile average: '+release+(data.estimates.length?' · Estimated '+data.estimates.join(', '):''));
 if(editing){
  // Replace all pitch objects (including cached flights) but keep the coach's
  // camera, selected pitches, repeated slots and manually dragged locations.
  const next=p=>pitches.find(q=>q.id===p.id);
  current=current.map(next).filter(Boolean);
  if(!current.length||pitches.some(q=>!previous.some(p=>p.id===q.id)))current=pitches.slice();
  if(pair.some(p=>!next(p)))pair=[];
  else{
   const point=({x,y})=>({x:oldHand===hand?x:-x,y});
   pair=pair.map(p=>({...makeSlot(next(p),point(p.fallback)),manual:p.manual,target:point(p.target)}));
  }
 }else current=pitches.slice();
 phase=1.2;
 if(!current.length){paths=[];$('choices').replaceChildren();$('plot').replaceChildren();return}
 if(mode!=='free'&&(!editing||oldHand!==hand))usePreset(mode);
 activeView();choices();displayMode(flat,tunneling,switching&&atBat?randomAtBat(pitches):null);
}
$('period').onchange=()=>{
 if(!active()||!player?._periodView)return;
 period.value=$('period').value;
 period.dispatchEvent(new Event('change'));
 refresh();
};
$('flat').onclick=()=>displayMode(true);
$('three').onclick=()=>displayMode(false);
$('tunneling').onclick=()=>displayMode(false,true);
if(sandbox)$('simulateAB').onclick=$('newAB').onclick=()=>{
 if(!active()||!pitches.length)return;
 displayMode(false,false,randomAtBat(pitches));
 $('simulation').scrollIntoView({block:'nearest'});
};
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
if(sandbox)refreshSandbox(sandbox.draft);else refresh();
document.fonts.ready.then(()=>{if(!signal.aborted&&active())paint()});
return {update:refreshSandbox,rename:renameArsenal,selector:$('arsenalSwitch'),focusPitch(key){
 if(key===focusedPitch)return;
 focusedPitch=key;
 if(!flat&&paths.length)paint();
},dispose(){
 stop();cleanup.abort();pointers.clear();
 if(root.fullscreenElement===block)document.exitFullscreen().catch(()=>{});
 expanded(false);
}};
}
})();
