'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {eligible,flightData}=require('../arsenal.js');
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
const {trajectory,comparison,playback}=require('../arsenal.js');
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
assert.equal(playback(pair,true,.8).visible[0],second);
near(playback(pair,true,1).local,1);
const twin=trajectory(f,f.release,{x:12,y:-11},true);
near(comparison(first,twin).plate,29);
near(comparison(first,twin).arrival,0);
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
