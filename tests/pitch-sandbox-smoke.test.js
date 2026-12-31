/* Personal pitch builder, shared Arsenal adapter and role/navigation checks. */
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {eligible,starter,mirror,cleanArsenal,newPitch}=require('../pitch-sandbox.js');
const {flightData,naturalFlight}=require('../arsenal.js');
for(const role of ['admin','pitching_coach','coach','player_parent','pending',null,undefined]){
 assert.equal(eligible(true,role),role==='admin'||role==='pitching_coach');
 assert.equal(eligible(false,role),false);
}
const draft=starter();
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
 {relSide:-6},{relHeight:0},{ext:15},{vra:26},{zoneTime:-1},{axis:361},{spin:Infinity}]){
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
