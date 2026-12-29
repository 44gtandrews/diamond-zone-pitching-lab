const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const window={};
vm.runInNewContext(fs.readFileSync('session-history.js','utf8'),{window,Date,Number,Math,Map,Set});
const h=window.DZ_HISTORY_MATH;
const today='2026-10-23';
const baseline={id:'fall-2026-baseline',kind:'baseline',date:null,
 pitches:[{key:'fb',name:'Fastball',n:300,velo:60,veloMax:64,ivb:15,spin:1450}]};
const oct={id:'session-oct',kind:'single',date:'2026-10-20',
 pitches:[{key:'fb',name:'Fastball',n:15,velo:75,veloMax:78,ivb:16,spin:2000,validCounts:{spin:10,velo:15,ivb:15}}]};
const sep={id:'session-sep',kind:'single',date:'2026-09-15',
 pitches:[{key:'fb',name:'Fastball',n:20,velo:70,veloMax:73,ivb:17,spin:1600,validCounts:{spin:5,velo:20,ivb:20}}]};
const spring={id:'session-spring',kind:'single',date:'2026-04-11',
 pitches:[{key:'fb',name:'Fastball',n:30,velo:67,veloMax:72,spin:1550}]};
const old={id:'session-old',kind:'single',date:'2025-06-01',
 pitches:[{key:'fb',name:'Fastball',n:25,velo:55,veloMax:59}]};
const player={pitches:[{key:'fb',name:'Fastball',n:370,velo:62.4,veloMax:78}]};
assert.equal(h.defaultScope([baseline,oct,sep,spring],today),'60');
assert.equal(h.defaultScope([baseline,oct,spring],today),'365');
assert.equal(h.defaultScope([baseline,old],today),'lifetime');
assert.equal(h.defaultScope([baseline],today),'lifetime');
assert.equal(h.defaultScope([oct],today),'365');
const win60=h.selection([baseline,oct,sep,spring],player,'auto',today);
assert.equal(win60.mode,'60');
assert.equal(win60.sessions.length,2);
assert.equal(win60.pitches[0].n,35);
assert.equal(win60.pitches[0].velo,72.14);
assert.equal(win60.pitches[0].spin,1866.67,'valid spin observations weighted by their own counts');
assert.equal(win60.pitches[0].validCounts.spin,15);
assert.equal(win60.pitches[0].veloMax,78);
const year=h.selection([baseline,oct,spring],player,'auto',today);
assert.equal(year.mode,'365');
assert.equal(year.sessions.length,2);
assert.equal(year.pitches[0].n,45);
const life=h.selection([baseline,old],player,'auto',today);
assert.equal(life.mode,'lifetime');
assert.equal(life.pitches[0].n,370);
assert.equal(life.pitches[0].velo,62.4);
const fall=h.selection([baseline,oct],player,'baseline',today);
assert.equal(fall.sessions.length,1);
assert.equal(fall.pitches[0].n,300);
assert.deepEqual(h.recent([baseline,oct,sep,spring],today,60).map(x=>x.id).sort(),['session-oct','session-sep']);
assert.equal(h.getDay('2026-02-30'),null);
assert.equal(h.getDay('2026-10-23')!==null,true);
console.log('Session-history regression tests passed: 60/365/lifetime fallback, baseline, valid sample weighting.');

const html=fs.readFileSync('index.html','utf8');
assert.ok(html.includes('window.DZ_HISTORY_MATH.directorySelection(window.DZ_SESSIONS_DB,player,directoryToday)'));
assert.ok(html.includes('period.pitches.filter(p=>!(player._hiddenPitchTypes||[]).includes(p.key))'));
assert.ok(html.includes('id="dz-player-sticky-header"'));
assert.match(html,/#view-player>\.dz-player-sticky-header\{\s*position:sticky;top:0;z-index:40/);
assert.ok(html.includes('new ResizeObserver(dzUpdateStickyHeight)'));
async function verifyDirectory(){
 const calls=[];
 const mock=records=>({collection(name){assert.equal(name,'players');return {doc(id){assert.equal(id,'p');return {collection(name){assert.equal(name,'sessions');return {where(...args){calls.push(args);return this;},async get(opts){assert.equal(opts.source,'server');return {docs:records.map(d=>({id:d.id,data:()=>d}))};}};}};}};}});
 const p={...player,id:'p',dataType:'aggregate',_periodView:{mode:'baseline',pitches:baseline.pitches}};
 for(const [records,mode,velo] of [[[oct,sep,spring],'60',72.14],[[oct,spring],'365',69.67],[[],'lifetime',62.4]]){
  const selected=await h.directorySelection(mock(records),p,today);
  assert.equal(selected.mode,mode);
  assert.equal(selected.pitches[0].velo,velo);
  assert.equal(p._periodView.mode,'baseline');
 }
 assert.deepEqual(calls.slice(0,2),[['date','>=','2025-10-23'],['date','<=',today]]);
 const missing=await h.directorySelection(null,p,today);
 assert.equal(missing.mode,'lifetime');assert.equal(missing.unavailable,true);
 const noData=await h.directorySelection(mock([]),{...p,pitches:[]},today);
 assert.equal(noData.pitches.length,0);
 console.log('Directory default window matches player profile, ignores manually selected historical windows, and labels fallbacks.');
}
verifyDirectory().catch(e=>{console.error(e);process.exitCode=1;});

// Check the actual importer read and merge functions without opening Firebase.
const importer=fs.readFileSync('importer.js','utf8');
const helper=importer.slice(importer.indexOf('const $='),importer.indexOf('async function pdf(file)'))+
 importer.slice(importer.indexOf('function observedCount'),importer.indexOf('function newPlayerFields'));
const {csv,merge,reviewRow}=vm.runInNewContext(helper+';({csv,merge,reviewRow})',{});
const input=csv('Pitcher,TaggedPitchType,RelSpeed,Extension,RelHeight,RelSide,ZoneTime,ZoneSpeed\n'+
 '"Sample, Test",Fastball,90.2,6,5.8,1.9,0.4211234,82.2\n'+
 '"Sample, Test",Fastball,89.8,5.8,6,2,0.4231234,\n'+
 '"Sample, Test",Fastball,90,6,6,2,,82.0');
const row=reviewRow(input[0],true);
assert.equal(row.n,3);assert.equal(row.velo,90);assert.equal(row.zoneTime,.422123);
assert.equal(row.zoneSpeed,82.1);assert.equal(row.validCounts.zoneSpeed,2);
assert.equal(row.validCounts.zoneTime,2);assert.equal(row.relHeight,5.93);assert.equal(row.relSide,1.97);
const extra=reviewRow({key:'fb',n:1,velo:90,ZoneTime:.418448,ZoneSpeed:83},false);
const legacy=reviewRow({key:'fb',n:10,velo:90},false);
const combined=merge(merge([row],[extra]),[legacy])[0];
assert.equal(combined.validCounts.zoneTime,3);
assert.equal(combined.zoneTime,.420898);assert.equal(combined.zoneSpeed,82.4);
const selection=h.selection([row,extra,legacy].map((p,i)=>({id:String(i),kind:'single',date:today,pitches:[p]})),{},'60',today);
assert.equal(selection.pitches[0].zoneTime,.420898);
assert.equal(selection.pitches[0].zoneSpeed,82.4);
assert.equal(selection.pitches[0].validCounts.zoneSpeed,3);
assert.equal(reviewRow({key:'fb',n:1,ZoneTime:421},false).zoneTime,undefined);
assert.equal(reviewRow({key:'fb',n:1,ZoneSpeed:220},false).zoneSpeed,undefined);
assert.equal(legacy.zoneTime,undefined);
console.log('ZoneTime and ZoneSpeed CSV/JSON parsing, precision, optional values and weighted averages passed.');
