'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {eligible,flightData,targetBounds}=require('../arsenal.js');
const player={id:'p1'};
for(const role of ['admin','pitching_coach','player_parent']){
 assert.equal(eligible(true,role,'p1',player,'p1'),true);
 assert.equal(eligible(false,role,'p1',player,'p1'),false);
 assert.equal(eligible(true,role,'p1',{...player,inactive:true},'p1'),false);
}
for(const role of ['coach',null,undefined,'pending','unknown']){
 assert.equal(eligible(true,role,'p1',player,'p1'),false);
}
assert.equal(eligible(true,'player_parent','p2',player,'p1'),false);
assert.equal(eligible(true,'player_parent','p1',{id:'p2'},'p2'),false);
assert.equal(eligible(true,'admin','p1',null,'p1'),false);
const types=[{key:'fb',name:'Fastball',color:'#ff0000'},{key:'sl',name:'Slider',color:'#ffd000'},
 {key:'kn',name:'Knuckleball',color:'#aabbcc'}];
const fb={key:'fb',n:20,velo:90,hb:-10,ivb:18,relHeight:6,relSide:-2,ext:6};
const sl={key:'sl',n:10,velo:80,hb:12,ivb:0,relHeight:5.7,relSide:-1.7,ext:5.7};
const kn={key:'kn',n:1,velo:65,hb:null,ivb:0};
let a=flightData([fb,sl,kn],types,'L',null);
assert.deepEqual(a.pitches.map(p=>[p.id,p.h,p.i]),[['fb',-10,18],['sl',12,0]]);
assert.equal(a.hand,-1);
assert.ok(Math.abs(a.releaseX+1.9)<1e-9);
assert.ok(Math.abs(a.releaseY-5.9)<1e-9);
assert.ok(Math.abs(a.extension-5.9)<1e-9);
assert.deepEqual(a.omitted,['Knuckleball']);
assert.deepEqual(a.estimates,[]);
a=flightData([{...fb,n:null,relHeight:null,relSide:null,ext:null,name:'<img src=x>'}],types,'R');
assert.equal(a.pitches[0].name,'Fastball');
assert.equal(a.releaseX,1.8);
assert.deepEqual(a.estimates,['side','height','extension']);
a=flightData([{...fb,n:null}],types,'L');
assert.equal(a.releaseX,-2);
assert.equal(a.releaseY,6);
assert.equal(a.extension,6);
a=flightData([{...fb,n:100,relHeight:4,validCounts:{relHeight:1}},{...sl,n:4,relHeight:6}],types,'L');
assert.equal(a.releaseY,5.6);
a=flightData([fb,sl],types,'L',[{key:'fb',relHeight:4,relSide:-2,ext:5},{key:'sl',relHeight:6,relSide:-1,ext:6}]);
assert.equal(a.releaseY,5);
assert.equal(a.releaseX,-1.5);
assert.equal(a.extension,5.5);
assert.equal(flightData([],types,'R').pitches.length,0);
assert.equal(flightData([{...fb,velo:null},{...sl,ivb:NaN}],types,'L').pitches.length,0);
const script=fs.readFileSync('arsenal.js','utf8'),rules=fs.readFileSync('firestore.rules','utf8');
assert.ok(script.includes("collection('arsenalAccess').doc(id).get({source:'server'})"));
assert.ok(script.includes('if(!active())return;'));
assert.ok(script.includes('const original=getTypeSummary(player)'));
assert.ok(script.includes('box.querySelector(\'.name span\').textContent=p.name'));
assert.match(rules,/match \/arsenalAccess\/\{playerId\}/);
assert.match(rules,/allow get: if \(canWritePitching\(\) \|\| assignedParent\(playerId\)\)/);
assert.ok(!/localStorage|sessionStorage|https?:\/\//.test(script));
console.log('Arsenal smoke tests passed: eligible profiles, role checks, signed break, fallback release, missing-data handling, and server gate.');

// Tunneling uses chosen plate crossings and pitch-specific releases.
// Compare paths at the same distance even when flight times differ.
const {trajectory,comparison,playback,flightColor}=require('../arsenal.js');
const near=(value,expected)=>assert.ok(Math.abs(value-expected)<1e-8,value+' vs '+expected);
const model=flightData([fb,{...sl,ext:5.5}],types,'L');
const [f,s]=model.pitches;
const first=trajectory(f,f.release,{x:-8,y:10},true);
const second=trajectory(s,s.release,{x:12,y:-11},true);
for(const [flight,x,y] of [[first,-8,10],[second,12,-11]]){
 near(flight.end[0]*12,x);near((flight.end[1]-2.6)*12,y);near(flight.end[2],0);
 near(flight.tunnel[2],-23.8);
 near(flight.at(0)[0],flight.p.release.releaseX);
 near(flight.at(0)[1],flight.p.release.releaseY);
 near((flight.end[0]-flight.at(1,true)[0])*12,flight.p.h);
 near((flight.end[1]-flight.at(1,true)[1])*12,flight.p.i);
 assert.ok(flight.tunnelTime>0&&flight.tunnelTime<1);
}
const gaps=comparison(first,second);
near(gaps.plate,29);near(gaps.velocity,10);
near(gaps.release,Math.hypot(.3,.3,.5)*12);
near(gaps.arrival,1000*(second.seconds-first.seconds));
near(gaps.late,gaps.plate-gaps.tunnel);
assert.deepEqual(gaps,comparison(second,first));
const shared=trajectory(f,model,{x:3,y:-4});
near(shared.end[0]*12,3+f.h);near((shared.end[1]-2.6)*12,-4+f.i);
const noExt=flightData([{...fb,ext:null},sl],types,'L').pitches[0];
assert.equal(comparison(trajectory(noExt,noExt.release,{x:0,y:0},true),second).release,null);
const pair=[first,second];
assert.equal(playback(pair,false,.5).visible.length,2);
assert.equal(playback(pair,true,0).visible[0],first);
assert.equal(playback(pair,true,.8,6).visible[0],second);
near(playback(pair,true,1).local,1);
const twin=trajectory(f,f.release,{x:12,y:-11},true);
near(comparison(first,twin).plate,29);
// A different target changes the launch angle and distance slightly.
assert.ok(comparison(first,twin).arrival<2);
near(comparison(first,trajectory(f,f.release,{x:-8,y:10},true)).arrival,0);
near(comparison(first,twin).release,0);
const down=trajectory({v:90,h:8,i:18.5},{releaseX:1.8,releaseY:5.8,extension:5.7},{x:0,y:0});
near(down.rise,0);
for(let j=1;j<=100;j++)assert.ok(down.at(j/100)[1]<down.at((j-1)/100)[1]);
for(const v of [55,65,75,85,95]){
 const path=trajectory({...s,v},s.release,{x:6,y:7},true);
 const samples=Array.from({length:1001},(_,j)=>path.at(j/1000)[1]);
 const sampledRise=12*(Math.max(...samples)-s.release.releaseY);
 assert.ok(Math.abs(path.rise-sampledRise)<.001);
}
console.log('Tunnel locations, separation, timing, shared aim, missing releases and peak height checks passed.');

// Field geometry is classification-based. Adult levels use ageNum=0.
const {moundDistance,releaseDistance}=require('../arsenal.js');
for(const level of [{ageNum:8},{ageLabel:'10U'},{ageLabel:'U11'},{ageLabel:'12U'},{ageNum:12}]){
 assert.equal(moundDistance(level),50);
 const m=flightData([fb],types,'L',null,level);
 const a=trajectory(m.pitches[0],m,{x:0,y:0});
 const b=trajectory(m.pitches[0],m.pitches[0].release,{x:0,y:0},true);
 near(a.at(0)[2],-(50-17/12-6));near(b.at(0)[2],a.at(0)[2]);
 assert.ok(a.seconds<.35&&a.seconds>.33);
}
for(const level of [{ageLabel:'13U'},{ageNum:18},{ageLabel:'College',ageNum:0},{ageLabel:'Pro',ageNum:0},{ageNum:0},{}]){
 assert.equal(moundDistance(level),60.5);
}
near(releaseDistance(6),60.5-17/12-6);

// Position, elapsed time and displayed speeds must describe the same motion.
for(const mound of [50,60.5])for(const [v,h,i] of [[55,8,10],[65,0,0],[75,-12,-14],[85,-8,6],[95,9,19],[100,7,21]]){
 const path=trajectory({v,h,i},{releaseX:1.7,releaseY:5.65,extension:5.5,mound},{x:6,y:-4},true);
 near(path.speedAt(0),v);
 let prior=path.speedAt(0),last=path.at(0);
 const dt=path.seconds/200;
 for(let j=1;j<=200;j++){
  const next=path.at(j/200),mph=path.speedAt(j/200);
  assert.ok(next[2]>last[2]);
  assert.ok(mph<prior);
  const measured=Math.hypot(...next.map((x,k)=>x-last[k]))/dt*15/22;
  assert.ok(Math.abs(measured-(prior+mph)/2)<.001);
  prior=mph;last=next;
 }
 near((path.end[0]-path.at(1,true)[0])*12,h);
 near((path.end[1]-path.at(1,true)[1])*12,i);
 near(path.tunnel[2],-23.8);
}
assert.equal(trajectory({...f,v:20},f.release,{x:0,y:0},true),null);

// Sanity check against Kagan & Nathan, The Physics Teacher 52 (2014),
// doi 10.1119/1.4872406, Eq. 7. Start at the published 50 ft tracking plane,
// mirror PITCHf/x x, use rounded movement estimates and no timing calibration.
const t=(122.644-Math.sqrt(122.644**2-2*25.067*(50-17/12)))/25.067;
const plateSpeed=Math.hypot(2.631-6.387*t,122.644-25.067*t,3.435+21.81*t)*15/22;
const tracked=trajectory({v:Math.hypot(2.631,122.644,3.435)*15/22,h:6,i:9},
 {releaseX:1.566,releaseY:5.78,extension:10.5},{x:12.29,y:-1.28},true);
assert.ok(Math.abs(tracked.seconds-t)<.003);
assert.ok(Math.abs(tracked.speedAt(1)-plateSpeed)<.5);
assert.equal(tracked.source,'Modeled');
const calibrated=(params)=>trajectory({...f,...params},f.release,{x:0,y:0},true);
const byTime=calibrated({zoneTime:.4254,zoneSpeed:81.14});
assert.equal(byTime.source,'ZoneTime');
assert.ok(Math.abs(byTime.seconds-.4254)<.00001);
const bySpeed=calibrated({zoneSpeed:83.2});
assert.equal(bySpeed.source,'ZoneSpeed');
assert.ok(Math.abs(bySpeed.speedAt(1)-83.2)<.001);
assert.equal(calibrated({zoneTime:.18,zoneSpeed:13}).source,'Modeled');
assert.equal(calibrated({zoneTime:.99,zoneSpeed:83.2}).source,'ZoneSpeed');
near(bySpeed.speedAt(0),f.v);
console.log('Youth mound, extension, tracked pitch, physical speed integration, plate time and calibration checks passed.');

const many=[first,second,twin,down,byTime,first,second,down,first,bySpeed];
for(const speed of [1,3,6,10,30])for(const gap of [1.5,2.5,4,6]){
 const frame=progress=>playback(many,true,progress,speed,gap);
 const {starts,total}=frame(0);
 near(total*speed,many.reduce((sum,p)=>sum+p.seconds*speed,0)+gap*(many.length-1));
 for(const [i,p] of many.entries()){
  const middle=frame((starts[i]+p.seconds/2)/total);
  assert.equal(middle.slot,i);near(middle.local,.5);
  assert.equal(middle.visible.length,1);assert.equal(middle.visible[0],p);
  const crossing=(starts[i]+p.seconds)/total;
  const tick=1e-6/total;
  assert.equal(flightColor(middle,p.p),'#ffffff');
  assert.equal(flightColor(frame(crossing-tick),p.p),'#ffffff');
  assert.equal(flightColor(frame(crossing),p.p),p.p.col);
  assert.equal(flightColor(frame(crossing+tick),p.p),p.p.col);
  assert.equal(flightColor(frame(crossing-tick),p.p),'#ffffff');
  if(i===many.length-1)continue;
  const during=frame((starts[i]+p.seconds+.45*gap/speed)/total);
  assert.equal(during.slot,i);assert.equal(during.waiting,true);
  assert.equal(flightColor(during,p.p),p.p.col);
  near(during.remaining,.55*gap);
  near((starts[i+1]-starts[i]-p.seconds)*speed,gap);
 }
 assert.equal(frame(1).slot,many.length-1);
 near(frame(1).local,1);
 const all=playback(many,false,.5,speed,gap);
 assert.equal(all.visible.length,10);
 assert.equal(flightColor(all,first.p),first.p.col);
 assert.equal(flightColor(playback([first],true,.1,speed,gap),first.p),first.p.col);
 near(all.total,Math.max(...many.map(p=>p.seconds)));
}
assert.equal(flightColor(playback(many,true,0),first.p),'#ffffff');
assert.equal(flightColor(playback(many,true,1),bySpeed.p),bySpeed.p.col);
console.log('Ten-pitch timelines, real-time gaps, separate arrival clocks and simultaneous overlays passed.');

// Two low slots generated independently in time with DOP853, then inverted
// by the portal's distance-domain RK4. No player records or services used.
const {naturalFlight,suggestedTarget}=require('../arsenal.js');
const closeTo=(x,y,e=1e-5)=>assert.ok(Math.abs(x-y)<e,x+' vs '+y);
for(const [v,h,i,zoneTime,hra,x,y,mound,extension,vra,vaa,plateHeight,early,mid] of [
 [57.17126599,-7.20560627,11.21423208,.5204798502,4.61368718,-2.79157895,3.85293935,50,6.61284126,2.79032574,-6.76547188,2.48174798,4.09214094,4.03580306],
 [79.78462517,-.53361614,18.08946001,.4763682976,-4.21448596,3.96062683,4.29388163,60.5,5.97246352,-.06459011,-4.89377289,2.09073113,4.23675234,3.73010616]
]){
 const release={releaseX:x,releaseY:y,extension,mound,missing:[]};
 const row={release,v,h,i,zoneTime,hra};
 for(const [name,params] of [['vra',{vra}],['height',{plateHeight}],['vaa',{vaa}],['height',{plateHeight,vaa,zoneTime:null}]]){
  const f=naturalFlight({...row,...params});
  assert.equal(f.vertical,name);
  closeTo(f.launch.vertical,vra);
  closeTo(f.approach.vertical,vaa);
  closeTo(f.at(.15)[1],early);
  closeTo(f.at(.5)[1],mid);
  closeTo(f.end[1],plateHeight);
  closeTo(f.seconds,zoneTime);
  closeTo(f.launch.horizontal,hra);
  closeTo(f.at(1,true)[1]+i/12,plateHeight);
  const slope=releaseDistance(extension,mound)*Math.tan(vra*Math.PI/180)/Math.cos(hra*Math.PI/180);
  closeTo(y+slope-32.174*zoneTime*zoneTime/2+i/12,plateHeight);
 }
 const total=i-6*32.174*zoneTime**2;
 const byBreak=naturalFlight({...row,zoneTime:null,plateHeight,vb:total});
 assert.equal(byBreak.source,'VertBreak');
 closeTo(byBreak.launch.vertical,vra);
 const missing=naturalFlight({...row,plateHeight,vra,release:{...release,releaseY:5.8,missing:['height']}});
 closeTo(missing.at(0)[1],y);assert.ok(missing.release.missing.includes('height'));
 const target=trajectory({...row,vra,vaa,plateHeight},release,{x:-4,y:6},true);
 closeTo(target.end[1],3.1);
 assert.equal(target.vertical,'target');
}
const anchor={v:88,i:17,h:8,release:{releaseX:2.5,releaseY:5.9,extension:6,mound:60.5,missing:[]}};
const direct=naturalFlight({...anchor,vra:0,vaa:-20,plateHeight:1.2});
closeTo(direct.launch.vertical,0);assert.equal(direct.vertical,'vra');
const offPlate={...anchor,vra:-4.5312};
const unclipped=suggestedTarget(offPlate,{x:0,y:0});
assert.ok(unclipped.y < -14);
closeTo(naturalFlight(offPlate).launch.vertical,-4.5312);
assert.equal(naturalFlight({...anchor,vra:null,vaa:null,plateHeight:null}).vertical,'aim');
assert.equal(naturalFlight({...anchor,vaa:-5.4}).vertical,'vaa');
assert.equal(naturalFlight({...anchor,vaa:-5.4,vra:NaN}).vertical,'vaa');
assert.equal(naturalFlight({...anchor,plateHeight:2.6,vaa:-5.4}).vertical,'height');
console.log('Low slots, recorded and inferred angles, off-zone launches, gravity guide and manual plate control passed.');

// The arm, hand, shoulder-to-ball reach and spine keep the same lengths.
// A changed release moves the entire figure without changing the flight.
const {pitcherPose}=require('../arsenal.js');
const between=(u,v)=>Math.hypot(...u.map((x,i)=>x-v[i]));
function joints(release,hand,size=1){
 const pose=pitcherPose(release,hand,size);
 const list=['waist','upper','head','shoulder','elbow','wrist','tip'];
 const points=Object.fromEntries(list.map(k=>[k,pose.world(pose[k])]));
 const {waist,upper,shoulder,elbow,wrist,tip}=points;
 near(between(waist,upper),1.43*1.18*size);
 near(between(shoulder,elbow),1.05*size);
 near(between(elbow,wrist),.92*size);
 near(between(wrist,tip),.4*size);
 near(tip[0],release.releaseX);near(tip[1],release.releaseY);
 near(tip[2],-releaseDistance(release.extension,release.mound));
 for(const [i,leg] of pose.legs.entries()){
  const [x,y,z]=leg.ankle;
  near(y-pose.ground(x,z),i ? .62 : .225);
  assert.ok(leg.knee.every(Number.isFinite));
  points['foot'+i]=pose.world(leg.ankle);
 }
 return points;
}
const normal={releaseX:1.8,releaseY:5.8,extension:6,mound:60.5};
const neutral=joints(normal,1),reach=between(neutral.shoulder,neutral.tip);
for(const size of [.88,1])for(const releaseY of [1,2.7,4.3,5.8,6.8,7.6,9]){
 for(const releaseX of [-5,-.5,0,1.8,3.5,5])for(const extension of [1,6,12]){
  const release={releaseX,releaseY,extension,mound:size===1?60.5:50};
  const right=joints(release,1,size);
  const left=joints({...release,releaseX:-releaseX},-1,size);
  near(between(right.shoulder,right.tip),reach*size);
  for(const [name,[x,y,z]] of Object.entries(right)){
   near(left[name][0],-x);near(left[name][1],y);near(left[name][2],z);
  }
 }
}
for(const patch of [{releaseY:4.2},{releaseX:3.3},{releaseY:6.7},{releaseX:.4}]){
 const moved=joints({...normal,...patch},1);
 for(const joint of ['head','waist','shoulder','foot0','foot1'])
  assert.ok(between(moved[joint],neutral[joint])>.05,joint+' should follow the release');
}
console.log('Fixed-length pitcher rig, whole-body release adjustments, mirrored slots and mound contact passed.');
const initial=naturalFlight({...anchor,vra:-2.3,zoneTime:.434});
const moved=require('../arsenal.js').retarget(initial.p,{x:12,y:10},true,initial);
closeTo(moved.drag,initial.drag);
closeTo(moved.end[1],2.6+10/12);
assert.ok(Math.abs(initial.seconds-moved.seconds)>.00005);
assert.ok(Math.abs(initial.launch.vertical-moved.launch.vertical)>.5);

assert.deepEqual(targetBounds([{x:0,y:0}],false),{x:16,y:14});
assert.deepEqual(targetBounds([{x:0,y:0}],true),{x:16,y:30});
assert.deepEqual(targetBounds([{x:16,y:30},{x:-16,y:-30}],true),{x:16,y:30});
assert.ok(targetBounds([{x:0,y:-34}],true).y>=34);
assert.match(script,/<option value="1" selected>Real time/);
