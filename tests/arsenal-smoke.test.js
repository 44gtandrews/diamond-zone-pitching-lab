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
