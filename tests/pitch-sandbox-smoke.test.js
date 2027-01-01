/* Personal pitch builder, shared Arsenal adapter and role/navigation checks. */
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {eligible,starter,mirror,cleanArsenal,newPitch,setMode}=require('../pitch-sandbox.js');
const {flightData,naturalFlight,retarget,spinBreak,sandboxData,clockLabel,
 spinVector,rotation,seam}=require('../arsenal.js');
for(const role of ['admin','pitching_coach','coach','player_parent','pending',null,undefined]){
 assert.equal(eligible(true,role),role==='admin'||role==='pitching_coach');
 assert.equal(eligible(false,role),false);
}
const draft=starter();
assert.deepEqual(draft.pitches,[]);
draft.pitches=[0,1,2].map(i=>newPitch(i,'p'+(i+1),'R'));
for(const row of draft.pitches)for(const key of ['spin','axis','spinEff','vra','hra','vaa','plateHeight','plateSide','zoneTime']){
 assert.ok(!(key in row));
}
draft.pitches.push({...draft.pitches[0],key:'p4',velo:95.3,hb:0,ivb:0,relSide:0,
 spin:2400,axis:210,vra:0,hra:-3,plateHeight:2.5,plateSide:1,vaa:-6,zoneTime:.43});
draft.aim={x:9,y:-1};
draft.tunnel=[{key:'p4',x:-5,y:3,manual:true},{key:'p4',x:6,y:6,manual:true}];
const copy=cleanArsenal({...draft,playerId:'unrelated',sessions:[{}]});
assert.deepEqual(copy,draft);
assert.notEqual(copy.pitches[0],draft.pitches[0]);
assert.notEqual(copy.tunnel[0],draft.tunnel[0]);
mirror(copy);
assert.equal(copy.hand,'L');
assert.equal(copy.pitches[0].hb,-9);
assert.equal(copy.pitches[3].hra,3);
assert.equal(copy.pitches[3].axis,150);
assert.equal(copy.aim.x,-9);
assert.equal(copy.tunnel[0].x,5);
mirror(copy);assert.deepEqual(copy,draft);
const full=Array.from({length:10},(_,i)=>newPitch(i,'p'+(i+1),'L'));
assert.ok(cleanArsenal({...starter(),pitches:full}));
for(const patch of [{name:''},{hand:'B'},{mound:NaN},{mound:66},{pitches:[]},
 {pitches:[...full,full[0]]},{pitches:[full[0],full[0]]},{aim:{x:0,y:Infinity}},
 {tunnel:[{key:'p9',x:0,y:0,manual:true}]},{version:2}]){
 assert.equal(cleanArsenal({...starter(),...patch}),null);
}
for(const patch of [{color:'red"/>'},{key:'field'},{name:' '},{velo:19.9},{hb:61},{ivb:-61},
 {relSide:-6},{relHeight:0},{ext:15},{vra:26},{zoneTime:-1},{axis:361},{spin:Infinity},
 {spinEff:-.1},{spinEff:101},{spinEff:'100'},{mode:'other'},{mode:'spin',spinEff:null},
 {mode:'spin',axis:undefined},{mode:'spin',spin:undefined}]){
 assert.equal(cleanArsenal({...starter(),pitches:[{...full[0],...patch}]}),null);
}
// Two fastballs with the same name must remain independent. The viewer
// solves actual trajectories from their individual release measurements.
const types=draft.pitches.map(({key,name,color})=>({key,name,color}));
const model=flightData(draft.pitches,types,draft.hand);
assert.equal(model.pitches.length,4);
assert.equal(model.pitches[3].release.releaseX,0);
assert.equal(model.pitches[3].v,95.3);
assert.equal(naturalFlight(model.pitches[3]).vertical,'vra');
assert.ok(Math.abs(naturalFlight(model.pitches[3]).launch.vertical)<1e-6);

// Version 1 arsenals may lack any of the three spin settings. Movement
// inputs survive mode switches, mirroring and a full database round trip.
const mix={...starter(),pitches:[newPitch(0,'p1','R'),newPitch(1,'p2','R')]},fast=mix.pitches[0];
assert.deepEqual(cleanArsenal(mix),mix);
assert.equal(sandboxData(mix).pitches[0].spin,null);
setMode(fast,'spin');
assert.deepEqual([fast.spin,fast.axis,fast.spinEff],[2300,28,90]);
const near=(a,b,tolerance=1e-7)=>assert.ok(Math.abs(a-b)<tolerance,a+' vs '+b);
const estimate=(patch={},mound=60.5)=>spinBreak({...fast,...patch},mound);
const expected=estimate();
near(expected.hb,9.91,.01);near(expected.ivb,18.63,.01);
const up=estimate({axis:0});
assert.equal(up.hb,0);
assert.ok(up.ivb>20&&up.ivb<22);
for(const [axis,h,v,tilt] of [[0,0,1,'12:00'],[90,1,0,'3:00'],[180,0,-1,'6:00'],
 [270,-1,0,'9:00'],[360,0,1,'12:00']]){
 const b=estimate({axis});
 near(b.hb,h*up.ivb);near(b.ivb,v*up.ivb);
 assert.equal(clockLabel(axis),tilt);
}
assert.equal(clockLabel(27.5),'12:55');
assert.deepEqual(estimate({spin:0}),{hb:0,ivb:0});
assert.deepEqual(estimate({spinEff:0}),{hb:0,ivb:0});
near(estimate({spinEff:45}).ivb,expected.ivb/2);
assert.ok(estimate({spin:2000}).ivb<estimate({spin:2600}).ivb);
for(const shorter of [estimate({velo:98}),estimate({ext:7}),estimate({},50)])
 assert.ok(shorter.ivb<expected.ivb);
const roundtrip=cleanArsenal(JSON.parse(JSON.stringify(mix)));
assert.deepEqual(roundtrip,mix);
const projected=sandboxData(roundtrip);
near(projected.pitches[0].h,expected.hb);
near(projected.pitches[0].i,expected.ivb);
assert.equal(projected.pitches[1].h,mix.pitches[1].hb);
const trajectory=naturalFlight(projected.pitches[0]);
for(const path of [trajectory,retarget(projected.pitches[0],{x:-4,y:2},true,trajectory)]){
 const guide=path.at(1,true);
 near(12*(path.end[0]-guide[0]),expected.hb);
 near(12*(path.end[1]-guide[1]),expected.ivb);
}
mirror(roundtrip);
const left=sandboxData(roundtrip).pitches[0];
near(left.h,-expected.hb);near(left.i,expected.ivb);
assert.equal(left.axis,332);
mirror(roundtrip);
assert.deepEqual(roundtrip,mix);
// The player adapter never infers break from RPM, even with spin metadata.
const measured=p=>flightData([p],[fast],'R').pitches[0];
for(const spin of [0,2000,2600,5000]){
 const p=measured({...fast,spin});
 assert.deepEqual([p.h,p.i],[9,17]);
 assert.deepEqual(naturalFlight(p).at(.6),naturalFlight(measured(fast)).at(.6));
}
setMode(fast,'movement');
assert.deepEqual([sandboxData(mix).pitches[0].h,sandboxData(mix).pitches[0].i],[9,17]);
fast.spin=fast.spinEff=fast.axis=0;setMode(fast,'spin');
assert.deepEqual([fast.spin,fast.spinEff,fast.axis],[0,0,0]);
// Even fully populated player observations must use the original marker.
const level={horizontal:0,vertical:0};
const measuredRow={...fast,tilt:'12:35',spin:2400,spinEff:91,axis:17.5,axis2d:17.5};
for(const raw of [null,[measuredRow]]){
 const player={dataType:raw?'raw':'aggregate',_periodView:{sessions:[{pitchData:[measuredRow]}]}};
 const p=flightData([measuredRow],[fast],'R',raw,player).pitches[0];
 assert.deepEqual([p.h,p.i],[9,17]);
 for(const field of ['tilt','spin','axis','spinEff'])assert.ok(!(field in p));
 assert.equal(spinVector(p,level),null);
}
const synthetic=sandboxData({...mix,pitches:[{...measuredRow,mode:'movement'}]}).pitches[0];
assert.deepEqual([synthetic.spin,synthetic.spinEff,synthetic.axis],[2400,91,17.5]);
assert.ok(spinVector(synthetic,level));
assert.equal(spinVector({...synthetic,axis:null},level),null);
assert.equal(spinVector({...synthetic,spinEff:null},level),null);
console.log('Spin inputs and rotating seams stay in Pitch Sandbox. Player Arsenal uses plain markers.');

// Seam vertices stay on a sphere. One turn at 2400 RPM takes 25 ms,
// including for a gyro pitch with zero Magnus movement.
for(const pt of seam)near(Math.hypot(...pt),1);
for(const spinEff of [0,50,100]){
 const axis=spinVector({spinEff,axis:30},level);
 near(Math.hypot(...axis),1);
 near(Math.hypot(axis[0],axis[1]),spinEff/100);
 const turn=rotation(axis,2400,.025);
 turn.forEach((v,i)=>v.forEach((x,j)=>near(x,Number(i===j))));
 const quarter=rotation(axis,2400,.025/4);
 for(const v of quarter)near(Math.hypot(...v),1);
 near(quarter[0][0]+quarter[1][1]+quarter[2][2],1);
}
near(rotation(spinVector({axis:0,spinEff:100},level),2400,.025/4)[1][2],-1);
console.log('Spin Mode predictions, measured movement, seam rotation, tilt, mixed arsenals and legacy saves passed.');
const index=fs.readFileSync('index.html','utf8');
const script=fs.readFileSync('pitch-sandbox.js','utf8');
const viewer=fs.readFileSync('arsenal.js','utf8');
assert.match(index,/id="cloud-admin-nav"[^\n]*\n\s*<button [^>]*id="cloud-sandbox-nav"/);
assert.match(index,/get\('view'\)==='sandbox' && window\.DZ_PITCH_SANDBOX\?\.canOpen\(\)/);
assert.match(script,/collection\('pitchSandboxes'\)\.doc\(uid\)\.collection\('arsenals'\)/);
assert.match(script,/records\.get\(\{source:'server'\}\)/);
assert.match(script,/window\.DZ_ARSENAL\.mountSandbox/);
assert.doesNotMatch(script,/\bPLAYERS\b|currentPlayerId|localStorage|sessionStorage|collection\('players'\)/);
assert.match(viewer,/const name=dzEscapeText\(p.name\)/);
assert.match(fs.readFileSync('prepare-firebase-hosting.sh','utf8'),/pitch-sandbox.js pitch-sandbox.css/);
console.log('Pitch Sandbox roles, library isolation, custom inputs, mirrored targets and shared flight checks passed.');

// Every pitch is taken. The zone includes its edges, and only the first
// third strike or fourth ball can end the sequence.
const {calledPitch,randomAtBat,playback,flightColor}=require('../arsenal.js');
const fullCount={balls:3,strikes:2};
assert.deepEqual(calledPitch(fullCount,{x:-8.5,y:12}),{balls:3,strikes:3,call:'Strike 3',outcome:'Strikeout'});
assert.deepEqual(calledPitch(fullCount,{x:8.501,y:0}),{balls:4,strikes:2,call:'Ball 4',outcome:'Walk'});
assert.equal(calledPitch(fullCount,{x:0,y:-12.001}).outcome,'Walk');
let seed=214;
const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
assert.deepEqual(randomAtBat([],random),[]);
const pool=sandboxData(draft).pitches;
const snapshot=JSON.stringify(pool);
const one=randomAtBat(pool.slice(0,1),random);
assert.ok(one.every(p=>p.id===pool[0].id&&p.manual));
assert.equal(new Set(one.map(p=>p.target)).size,one.length);
const seen=new Set(),locations=new Set(),examples=new Map();
for(let i=0;i<2000;i++){
 const ab=randomAtBat(pool,random);
 let balls=0,strikes=0;
 for(const [j,p] of ab.entries()){
  const original=pool.find(q=>q.id===p.id);
  assert.ok(original&&original!==p);
  assert.equal(p.v,original.v);
  assert.ok(p.manual);
  const {x,y}=p.target;
  assert.ok(Math.abs(x)<=14&&Math.abs(y)<=21);
  seen.add(p.id);
  const location=x< -8.5?'left':x>8.5?'right':y< -12?'low':y>12?'high':'zone';
  locations.add(location);
  const call=location==='zone'?'Strike '+(++strikes):'Ball '+(++balls);
  const outcome=balls===4?'Walk':strikes===3?'Strikeout':'';
  assert.deepEqual(p.count,{balls,strikes,call,outcome});
  assert.equal(!!outcome,j===ab.length-1);
 }
 examples.set(ab.at(-1).count.outcome+ab.length,ab);
}
assert.equal(seen.size,pool.length);
assert.equal(locations.size,5);
assert.deepEqual([...examples.keys()].sort(),['Strikeout3','Strikeout4','Strikeout5','Strikeout6','Walk4','Walk5','Walk6']);
for(const ab of examples.values()){
 const flights=ab.map(p=>retarget(p,p.target,true,naturalFlight(p,p.fallback,true)));
 const timeline=progress=>playback(flights,true,progress,1,2.5);
 const {starts,total}=timeline(0);
 for(const [i,flight] of flights.entries()){
  near(flight.end[0]*12,flight.p.target.x,.01);
  near((flight.end[1]-2.6)*12,flight.p.target.y,.01);
  const before=timeline((starts[i]+flight.seconds*.99)/total);
  const after=timeline(i===ab.length-1?1:(starts[i]+flight.seconds+.01)/total);
  assert.equal(before.slot,i);
  assert.equal(after.slot,i);
  assert.equal(flightColor(before,flight.p),'#ffffff');
  assert.equal(flightColor(after,flight.p),flight.p.col);
 }
}
assert.equal(JSON.stringify(pool),snapshot);
// Use broad comparisons rather than asserting exact sequencing frequencies.
const mixPool=pool.slice(0,3);
const behind=[],ahead=[];
for(let i=0;i<3000;i++){
 const ab=randomAtBat(mixPool,random);
 if(ab[1].count.balls===2)behind.push(ab[2]);
 if(ab[1].count.strikes===2)ahead.push(ab[2]);
}
const fraction=(list,test)=>list.filter(test).length/list.length;
assert.ok(fraction(behind,p=>p.v===90)>fraction(ahead,p=>p.v===90)+.15);
assert.ok(fraction(behind,p=>p.count.strikes===1)>fraction(ahead,p=>p.count.strikes===3)+.2);
console.log('Count-aware sequencing, variable at-bat lengths, walks, strikeouts and plate reveals passed.');
