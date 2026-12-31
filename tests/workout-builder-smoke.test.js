'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs');
const w=require('../workout-builder.js');
const prompt='Long head bicep tendon / shoulder pain, weak legs, needs to be more explosive in general';
const home=w.buildPlan(prompt,'home',30),gym=w.buildPlan(prompt,'gym',30);
assert.deepEqual(home.groups.map(g=>g.key),['biceps','power','legs']);
assert.ok(home.groups.flatMap(g=>g.exercises).some(e=>e.name==='Bodyweight split squat'));
assert.ok(home.groups.flatMap(g=>g.exercises).some(e=>e.name==='Banded external rotation'));
assert.ok(gym.groups.flatMap(g=>g.exercises).some(e=>e.name==='Leg press'));
assert.ok(gym.groups.flatMap(g=>g.exercises).some(e=>e.name==='Cable external rotation'));
assert.ok(!home.groups.flatMap(g=>g.exercises).some(e=>/cable|machine|box jump|leg press/i.test(e.name)));
assert.ok(w.buildPlan('shoulder pain','home',15).groups.length);
assert.equal(w.buildPlan('unrecognized topic','home',30).unmatched,true);
assert.equal(w.buildPlan('','home',30).unmatched,true);
assert.throws(()=>w.buildPlan(prompt,'other',30));
assert.throws(()=>w.buildPlan(prompt,'home',90));
for(const d of [15,30,45])assert.ok(w.buildPlan(prompt,'home',d).estimated<=d);
assert.ok(w.buildPlan(prompt,'home',15).groups.flatMap(g=>g.exercises).length<w.buildPlan(prompt,'home',30).groups.flatMap(g=>g.exercises).length);
for(const role of ['admin','pitching_coach'])assert.equal(w.allowedRole(role),true);
for(const role of ['coach','player_parent',null,'unknown'])assert.equal(w.allowedRole(role),false);
assert.ok(w.formatPlan(home).includes('At-home workout'));
assert.ok(!w.formatPlan(w.buildPlan('<img src=x onerror=alert(1)> shoulder','home',15)).includes('<img'));
const html=fs.readFileSync('index.html','utf8'),cloud=fs.readFileSync('cloud.js','utf8'),source=fs.readFileSync('workout-builder.js','utf8'),stage=fs.readFileSync('prepare-firebase-hosting.sh','utf8'),deploy=fs.readFileSync('.github/workflows/deploy-firebase.yml','utf8');
assert.ok(html.includes('data-tab="workout-builder" id="tab-workout-builder-btn" style="display:none;"'));
assert.ok(html.includes('id="panel-workout-builder"'));
assert.ok(html.includes('window.DZ_WORKOUT_BUILDER_ON_PLAYER?.(player)'));
// All three destinations share profile cleanup, including the unsaved workout.
assert.ok(html.split('function dzLeavePlayer(){')[1].split('\n}')[0].includes('window.DZ_WORKOUT_BUILDER_RESET?.();'));
for(const view of ['showHome','showAdmin','showSandbox']){
 assert.ok(html.split('function '+view+'(){')[1].split('\n}')[0].includes('dzLeavePlayer();'),view+' must clear the workout');
}
assert.ok(cloud.includes('window.DZ_WORKOUT_BUILDER_RESET?.();'));
assert.ok(html.includes("if(btn.dataset.tab==='workout-builder' && !window.DZ_WORKOUT_BUILDER_CAN_VIEW?.(currentPlayerId))return;"));
assert.ok(source.includes('window.DZ_AUTHORIZED===true&&allowedRole(window.DZ_ROLE)'));
assert.ok(source.includes('if(!active())return;'));
assert.ok(source.includes('if(!active()||!plan)return;'));
assert.ok(!/innerHTML|localStorage|sessionStorage|fetch\(|\bref\.set\(|\bref\.update\(|\bref\.delete\(/.test(source));
assert.ok(source.includes("collection('savedWorkouts').doc('current')"));
assert.ok(source.includes('if(!active()){await savedTask;return;}'));
assert.ok(stage.includes('workout-builder.js'));assert.ok(deploy.includes('node tests/workout-builder-smoke.test.js'));
console.log('Workout builder checks passed: role gating, private local generation, equipment, duration, prompt matching and deployment wiring.');
const grading=require('../movement-screening.js'),strength=require('../workload-strength.js');
const screen=(date,er,ir)=>{const d=grading.blank(date,grading.NEW_ID,'R');d.revision=1;d.strength[1]=ir;d.strength[3]=er;d.measurements=grading.encodeMeasurements(d.measurements,grading.NEW_ID);return d;};
const first=screen('2026-10-01',24,40),last=screen('2026-11-01',18,40);
const hip=grading.NEW_GROUPS.flatMap(g=>g.tests).find(t=>t.name==='Seated hip IR'),thor=grading.NEW_GROUPS.flatMap(g=>g.tests).find(t=>t.name==='Seated trunk rotation');
last.scores[hip.start]=0;last.scores[hip.start+1]=2;last.scores[thor.start]=1;
const values=grading.decodeMeasurements(last.measurements,grading.NEW_ID);values[hip.start]=18;values[hip.start+1]=35;values[thor.start]=32;last.measurements=grading.encodeMeasurements(values,grading.NEW_ID);
const findings=w.suggestionsFrom([first,last],[],'R',grading,strength);
assert.ok(findings.some(f=>f.key==='erStrength:'&&f.score===0&&f.detail.includes('18 lbs')));
assert.ok(findings.some(f=>f.key==='erBalance:'&&f.score===0));
assert.ok(findings.some(f=>f.key==='hipIR:left'&&f.score===0&&f.detail.includes('18°')));
assert.ok(!findings.some(f=>f.key==='hipIR:right'));
assert.ok(findings.some(f=>f.key==='trunkRotation:left'&&f.score===1));
assert.ok(!findings.some(f=>f.key==='trunkRotation:right'));
const newer=screen('2026-12-01',25,40);newer.scores[hip.start]=2;newer.scores[thor.start]='P';
const recovered=w.suggestionsFrom([first,last,newer],[],'R',grading,strength);
assert.ok(!recovered.some(f=>['hipIR:left','trunkRotation:left','erStrength:','erBalance:'].includes(f.key)));
assert.ok(!w.suggestionsFrom([first,last],[],'',grading,strength).some(f=>f.area==='Strength'));
const quick=(date,er)=>{const d=strength.blank(date);d.revision=1;d.values[1]=er;d.values[3]=40;return d;};
const q=[quick('2026-10-01',30),quick('2026-10-02',29),quick('2026-10-03',27)];
const recent=w.suggestionsFrom([],q,'R',grading,strength);
assert.ok(recent.some(f=>f.key==='erStrength:'&&f.score===1&&f.detail.includes('decline')));
const assembled=w.addPrompts('weak legs',findings);
assert.ok(assembled.startsWith('weak legs\n'));assert.equal(w.addPrompts(assembled,findings),assembled);
assert.ok(!w.promptSelected(w.removePrompt(assembled,findings[0]),findings[0]));
const targeted=w.buildPlan(assembled,'home',45);
assert.ok(targeted.groups.some(g=>g.key==='hipIR'&&g.exercises.some(e=>e.name==='Seated active hip IR'&&e.cue.includes('left side'))));
assert.ok(targeted.groups.some(g=>g.key==='erStrength'||g.key==='erBalance'));
for(const [key,entry] of Object.entries(w.TARGETS))for(const setting of ['home','gym']){
 const p=w.buildPlan(entry[1],setting,15);
 assert.ok(p.groups.some(g=>g.key===key),'Missing targeted plan '+key);
}
assert.ok(html.includes('window.DZ_WORKOUT_BUILDER_OPEN?.(currentPlayerId)'));
assert.ok(source.includes("ref.collection('movementScreens').get({source:'server'})"));
assert.ok(source.includes("ref.collection('strengthScreens').get({source:'server'})"));
assert.ok(source.includes('token===generation'));
assert.ok(html.includes('id="dz-wb-add-all"'));
assert.ok(!html.match(/<textarea id="dz-wb-prompt"[^>]*placeholder/));
console.log('Screening prompt suggestions: baseline and trend grades, mobility sides, recovery, pain exclusion, targeted drills, prompt assembly and role-gated reads passed.');

const flat=p=>p.groups.flatMap(g=>g.exercises);
for(const [goal,band,regular] of [
 ['Improve shoulder external rotation strength','J-Band external rotation','Cable external rotation'],
 ['Improve shoulder internal rotation strength','J-Band internal rotation','Cable internal rotation'],
 ['Improve middle trapezius strength','J-Band reverse fly','Prone T raise']
]){
 const homePlan=flat(w.buildPlan(goal,'home',15)),gymPlan=flat(w.buildPlan(goal,'gym',15));
 assert.ok(homePlan.some(e=>e.name===band),goal+' should consider J-Bands without an explicit request');
 assert.ok(gymPlan.some(e=>e.name===regular),goal+' should retain gym defaults');
 assert.ok(!gymPlan.some(e=>e.name.startsWith('J-Band')));
 assert.ok(!homePlan.some(e=>e.alternative));
}
for(const setting of ['home','gym']){
 const lower=flat(w.buildPlan('weak legs, explosive power, hip mobility',setting,30));
 assert.ok(!lower.some(e=>e.alternative||e.name.startsWith('J-Band')));
 const chosen=flat(w.buildPlan('J-band external rotation strength',setting,15));
 assert.ok(chosen.some(e=>e.name==='J-Band external rotation'));
 assert.ok(!chosen.some(e=>e.name==='J-Band internal rotation'));
 const elevated=flat(w.buildPlan('J-band elevated external rotation',setting,15));
 assert.ok(elevated.some(e=>e.name==='J-Band elevated external rotation'));
 const omitted=flat(w.buildPlan('shoulder strength, no J-bands',setting,30));
 assert.ok(!omitted.some(e=>e.alternative||e.name.startsWith('J-Band')));
 const mobility=flat(w.buildPlan('Improve shoulder external rotation mobility',setting,15));
 assert.ok(!mobility.some(e=>e.name.startsWith('J-Band')));
}
assert.ok(flat(w.buildPlan('J-band arm care','home',15)).some(e=>e.name==='J-Band external rotation'));
assert.ok(flat(w.buildPlan('arm care','home',15)).some(e=>e.name==='J-Band external rotation'));
assert.ok(!flat(w.buildPlan('shoulder pain','home',30)).some(e=>e.name.startsWith('J-Band')));
assert.ok(!flat(w.buildPlan('external rotation strength, no J-bands','home',15)).some(e=>e.name.startsWith('J-Band')));
const formatted=w.formatPlan(w.buildPlan('Improve shoulder external rotation strength','home',15));
assert.ok(formatted.includes('J-Band external rotation'));
assert.ok(!formatted.includes('Optional substitution'));
assert.ok(!source.includes('Optional J-Band substitution'));
console.log('J-Band library checks passed: ordinary goal-matched selection, gym defaults, explicit requests, unrelated goal exclusion and no optional substitution display.');

assert.equal(new Set(w.EXPANDED_BANK.map(e=>e.name)).size,w.EXPANDED_BANK.length);
assert.ok(w.EXPANDED_BANK.length>=280);
assert.ok(w.EXPANDED_BANK.every(e=>e.keys.length&&e.area&&e.equipment&&e.cue&&e.dose&&e.minutes>0));
for(const g of ['anti-rotation core','rotational core strength','unilateral leg strength','hip hinge','landing','agility','ankle mobility','ankle strength','foot control','chest strength','triceps strength']){
 const p=w.buildPlan(g,'home',30);
 assert.ok(p.groups.length,g+' should generate exercises');
 assert.ok(flat(p).some(e=>w.EXPANDED_BANK.some(n=>n.name===e.name)),g+' should select expanded exercises');
}
for(const setting of ['home','gym'])for(const goal of ['weak legs','shoulder strength','hip mobility','core strength','explosive power','ankle strength']){
 const plan=w.buildPlan(goal,setting,30);
 assert.ok(plan.estimated<=30);
 assert.equal(new Set(flat(plan).map(e=>e.name)).size,flat(plan).length);
 if(setting==='home')assert.ok(flat(plan).every(e=>!w.EXPANDED_BANK.some(n=>n.name===e.name&&!n.home)));
 assert.ok(flat(plan).every(e=>!w.EXPANDED_BANK.some(n=>n.name===e.name&&n.advanced)));
}
const v0=flat(w.buildPlan('ankle strength','home',30,0)).map(e=>e.name);
const v1=flat(w.buildPlan('ankle strength','home',30,1)).map(e=>e.name);
assert.notDeepEqual(v0,v1);
assert.ok(flat(w.buildPlan('medicine ball rotational power cleared for medicine ball','gym',30)).some(e=>/Medicine ball/.test(e.name)));
assert.ok(!flat(w.buildPlan('medicine ball rotational power cleared for medicine ball','home',30)).some(e=>/Medicine ball/.test(e.name)));
console.log('Expanded exercise library checks passed: unique names, equipment, advanced gating, goal mapping, duration and regenerated variety.');

const goalKeys=(p,loc='home')=>w.buildPlan(p,loc,30).groups.map(g=>g.key);
for(const [phrase,key] of [
 ['scap instability','wallAngel'],
 ['scapular winging','wallAngel'],
 ['Poor shoulder blade control','wallAngel'],
 ['weak serratus anterior','wallAngel'],
 ['low trap weakness','trapY'],
 ['weak mid traps','trapT'],
 ['weak infraspinatus','erStrength'],
 ['poor hip IR','hipIR'],
 ['limited right hip ER ROM','hipER'],
 ['GIRD','shoulderIR'],
 ['weak ER','erStrength'],
 ['poor Tspine rotation','trunkRotation'],
 ['elbow cannot straighten fully','elbowExt'],
 ['limited supination','supination'],
 ['pelvic drop on single-leg stance','hipStability'],
 ['knees collapsing in','kneeStability'],
 ['poor rotational stability','coreAntiRotation'],
 ['rotational explosiveness','rotationalPower'],
 ['needs decel work','landing'],
 ['tight calves','ankleMobility'],
 ['poor foot stability','footControl']
]){
 for(const loc of ['home','gym']){
  const p=w.buildPlan(phrase,loc,30);
  assert.ok(!p.unmatched&&p.groups.some(g=>g.key===key),phrase+' should match '+key+' in '+loc+'; got '+p.groups.map(g=>g.key));
 }
}
const multi=w.buildPlan('scap instability, weak right ER, limited left hip IR, poor t-spine rotation','home',45);
for(const key of ['wallAngel','erStrength','hipIR','trunkRotation'])assert.ok(multi.groups.some(g=>g.key===key),key+' in combined text');
assert.ok(multi.groups.find(g=>g.key==='hipIR').exercises.some(e=>e.cue.includes('left side')));
assert.ok(!goalKeys('limited hip IR').some(k=>['irStrength','shoulderIR','shoulder'].includes(k)));
assert.ok(!goalKeys('scap instability').includes('shoulder'));
assert.equal(w.buildPlan('no issues with scapular stability','home',30).unmatched,true);
assert.equal(w.buildPlan('avoid jumping','home',30).unmatched,true);
assert.ok(!flat(w.buildPlan('weak legs and power, no jumping','home',30)).some(e=>/jump|hop|bound|pogo/i.test(e.name)));
assert.ok(!flat(w.buildPlan('scap instability, no overhead work','home',30)).some(e=>/wall slide|overhead|elevated/i.test(e.name)));
assert.ok(!flat(w.buildPlan('weak ER, no bands','home',30)).some(e=>/band/i.test(e.name)));
assert.ok(goalKeys('weak legs, no issues with scapular stability').includes('legs'));
assert.ok(!goalKeys('weak legs, no issues with scapular stability').includes('wallAngel'));
console.log('Free-text coaching language: shorthand, focused goals, mixed observations, sides, common restrictions and both settings passed.');

const example='History of bicep tendinitis, needs scapular strength';
const interpreted=w.interpretCoachingText(example);
assert.equal(interpreted.history.length,1);
assert.equal(interpreted.symptoms.length,0);
assert.ok(interpreted.goals.some(g=>g.key==='scapStrength'));
for(const loc of ['home','gym']){
 const p=w.buildPlan(example,loc,30);
 assert.deepEqual(p.groups.map(g=>g.key),['scapStrength']);
 assert.ok(p.estimated>=10&&p.estimated<26,'Focused session must use dose-based time instead of padding to target: '+p.estimated);
 assert.ok(flat(p).length>=6);
 assert.ok(flat(p).some(e=>e.name==='Prone Y raise'));
 assert.ok(flat(p).some(e=>e.name==='Prone T raise'));
 assert.ok(flat(p).some(e=>e.name==='Quadruped scapular push-up'));
 assert.ok(!flat(p).some(e=>/biceps? (?:isometric|curl)|hammer curl/i.test(e.name)));
 assert.equal(p.context.history,true);
 assert.equal(p.context.activeSymptoms,false);
}
assert.ok(w.buildPlan('History of biceps tendinitis','home',30).unmatched);
assert.ok(w.buildPlan('History of biceps tendinitis and needs scapular strength','home',30).groups.some(g=>g.key==='scapStrength'));
const activeScap=w.buildPlan('Current biceps tendinitis, needs scapular strength','home',30);
assert.ok(activeScap.groups.some(g=>g.key==='biceps'));
assert.ok(activeScap.groups.some(g=>g.key==='scapStrength'));
assert.ok(activeScap.context.activeSymptoms);
assert.ok(!flat(activeScap).some(e=>/biceps? curl|hammer curl/i.test(e.name)));
const historyLeg=w.buildPlan('History of bicep tendinitis, weak legs','home',30);
assert.deepEqual(historyLeg.groups.map(g=>g.key),['legs']);
assert.ok(historyLeg.estimated<26&&historyLeg.underfilled);
assert.ok(w.buildPlan('History of shoulder pain, no overhead work, needs scapular strength','home',30).groups.some(g=>g.key==='scapStrength'));
assert.ok(!flat(w.buildPlan('History of shoulder pain, no overhead work, needs scapular strength','home',30)).some(e=>/wall slide|prone y|overhead|elevated/i.test(e.name)));
assert.ok(!flat(w.buildPlan('Current biceps tendinitis, no direct biceps loading, scapular strength','home',30)).some(e=>/biceps? isometric|biceps? curl|hammer curl/i.test(e.name)));
console.log('History-aware selection: prior injury vs current symptoms vs goals, scapular coverage, duration, and constraints passed.');

const painPrompt='Improve grip strength\nImprove middle trapezius strength\nImprove shoulder internal rotation strength\nImprove lateral raise strength\nImprove scaption strength\n\nhistory of long head bicep tendonitis. pain when doing lateral raise strength test. include bicep tendonitis treatment for workout plan';
for(const location of ['home','gym']){
 for(const duration of [15,30,45]){
  for(const variation of [0,1,5]){
   const p=w.buildPlan(painPrompt,location,duration,variation);
   assert.ok(p.groups.some(g=>g.key==='biceps'));
   assert.ok(flat(p).every(e=>!/lateral raise/i.test(e.name)),location+' '+duration+' '+variation+' must not prescribe a provoking lateral raise');
   assert.ok(p.movementAdjustments.some(a=>a.id==='lateral'));
   assert.ok(p.estimated<=duration);
   if(duration>=30){
    const g=p.groups.find(g=>g.key==='lateral');
    assert.ok(g&&g.exercises.length===1);
    assert.equal(g.exercises[0].name,'Shoulder abduction isometric');
    assert.match(g.exercises[0].cue,/already known to be symptom-free/);
    assert.match(g.exercises[0].cue,/away from the painful test position/);
    for(const k of ['gripStrength','trapT','irStrength','scaption'])assert.ok(p.groups.some(g=>g.key===k),k+' remains');
    assert.match(w.formatPlan(p),/Provoking exercise withheld/);
   }
  }
 }
}
const hardAbduction=w.buildPlan('Improve lateral raise strength\nPain with shoulder abduction isometric, improve grip strength','home',30);
assert.ok(!flat(hardAbduction).some(e=>/lateral raise|shoulder abduction isometric/i.test(e.name)));
assert.ok(hardAbduction.movementAdjustments.some(a=>a.id==='lateral'&&a.action==='goal deferred'));
assert.ok(w.buildPlan('Improve lateral raise strength\nNo lateral raises','home',30).unavailable);
assert.ok(flat(w.buildPlan('Improve lateral raise strength\nHistory of pain during lateral raises','home',30)).some(e=>/lateral raise/i.test(e.name)));
assert.ok(flat(w.buildPlan('Improve lateral raise strength\nNo pain during lateral raises','home',30)).some(e=>/lateral raise/i.test(e.name)));
const painfulER=w.buildPlan('Improve shoulder external rotation strength\nPain during ER, weak legs','home',30);
assert.ok(!flat(painfulER).some(e=>/external rotation|band er|side-lying er/i.test(e.name)));
assert.ok(painfulER.groups.some(g=>g.key==='legs'));
assert.ok(painfulER.movementAdjustments.some(a=>a.id==='er'));
const painfulScaption=w.buildPlan('Improve scaption strength\nImprove lateral raise strength\nScaption hurts','gym',30);
assert.ok(!flat(painfulScaption).some(e=>/scaption/i.test(e.name)));
assert.ok(painfulScaption.groups.some(g=>g.key==='lateral'));
assert.ok(painfulScaption.movementAdjustments.some(a=>a.id==='scaption'&&a.action==='goal deferred'));
assert.ok(!flat(w.buildPlan('weak legs, pain while squatting','gym',30)).some(e=>/squat|sit-to-stand|wall sit/i.test(e.name)));
assert.ok(!flat(w.buildPlan('scapular strength, pain with push-ups','home',30)).some(e=>/push[- ]?up/i.test(e.name)));
assert.ok(!flat(w.buildPlan('biceps tendonitis, pain with biceps curls, needs scapular strength','home',30)).some(e=>/biceps? (?:curl|isometric)|hammer curl/i.test(e.name)));
assert.ok(w.buildPlan('weak legs, pain when doing a weird drill','home',30).context.unknownProvocation);
console.log('Movement-specific symptom filtering, explicit restrictions, conditional low-angle alternative, deferred goals, historical/negated symptoms and duration tests passed.');

assert.equal(w.canViewWorkout('admin',null,'p1'),true);
assert.equal(w.canViewWorkout('pitching_coach',null,'p1'),true);
assert.equal(w.canViewWorkout('player_parent','p1','p1'),true);
assert.equal(w.canViewWorkout('player_parent','p1','p2'),false);
assert.equal(w.canViewWorkout('coach',null,'p1'),false);
const secret='PRIVATE note from PT: weak legs';
const published=w.publishedWorkout(w.buildPlan(secret,'home',30));
assert.deepEqual(Object.keys(published).sort(),['body','estimated','location','target','version']);
assert.ok(!published.body.includes(secret));
assert.ok(published.body.includes('Bodyweight split squat'));
const savedDoc={...published,revision:1,savedBy:'test-uid',savedAt:{toDate:()=>new Date()}};
assert.ok(w.validSavedWorkout(savedDoc));
assert.ok(!w.validSavedWorkout({...savedDoc,prompt:secret}));
assert.ok(!w.validSavedWorkout({...savedDoc,estimated:31}));
assert.ok(!w.validSavedWorkout({...savedDoc,revision:0}));
assert.ok(!w.validSavedWorkout({...savedDoc,body:''}));
assert.throws(()=>w.publishedWorkout(w.buildPlan('unrecognized topic','home',30)));
assert.ok(html.includes('id="dz-wb-editor" hidden'));
assert.ok(html.includes('id="dz-wb-save" hidden'));
assert.ok(html.includes('id="dz-wb-withdraw" hidden'));
assert.ok(source.includes('editor.hidden=!active()'));
assert.ok(source.includes('if(!active()||saving||!savedLoaded'));
assert.ok(source.includes('tx.set(target,{...payload,revision:revision+1'));
assert.ok(source.includes('tx.delete(target)'));
assert.ok(cloud.includes('playerSavedWorkouts'));
console.log('Saved workouts: assigned profile view, editor-only actions, sanitized publication, backup and revision validation passed.');

const layoutPlan=w.buildPlan(painPrompt,'home',30);
const layoutSections=w.savedWorkoutSections(w.publishedWorkout(layoutPlan).body);
assert.deepEqual(layoutSections.filter(s=>s.exercises).flatMap(s=>s.exercises),layoutPlan.groups.flatMap(g=>g.exercises.map(({name,dose,cue})=>({name,dose,cue}))));
const emDashPlan=w.buildPlan('core strength','home',30);
const emDashBody=w.publishedWorkout(emDashPlan).body;
assert.deepEqual(w.savedWorkoutSections(emDashBody).filter(s=>s.exercises).flatMap(s=>s.exercises),emDashPlan.groups.flatMap(g=>g.exercises.map(({name,dose,cue})=>({name,dose,cue}))));
assert.deepEqual(w.savedWorkoutSections('Legacy instructions\nKeep all of this.'),[{text:'Legacy instructions\nKeep all of this.'}]);
const groupTitle=layoutPlan.groups[0].title;
assert.deepEqual(w.savedWorkoutSections(groupTitle+'\nUnstructured text\nKeep this instruction'),[{text:groupTitle+'\nUnstructured text\nKeep this instruction'}]);
const rawMarkup=groupTitle+'\n<img src=x onerror=alert(1)> — 2 × 8\n<script>test</script>';
assert.deepEqual(w.savedWorkoutSections(rawMarkup)[0].exercises,[{name:'<img src=x onerror=alert(1)>',dose:'2 × 8',cue:'<script>test</script>'}]);
assert.ok(source.includes("node('strong','dz-wb-exercise-name',e.name)"));
assert.ok(source.includes("node('p','dz-wb-exercise-cue',e.cue)"));
assert.equal(source.split('section.append(exerciseRow(e))').length-1,2);
assert.match(html,/\.dz-wb-exercise-name\{font-size:18px;font-weight:800/);
assert.match(html,/\.dz-wb-exercise \.dz-wb-exercise-cue\{font-size:12px/);
console.log('Workout typography: same exercise rows for draft and saved plans, legacy saved text retained, doses and safety instructions preserved.');

 
// Stability is a distinct objective, independent of strength or mobility.
for(const [phrase,key] of [
 ['needs stability in scapula','wallAngel'],['needs stability in shoulders','shoulderStability'],
 ['needs stability in right hip','hipStability'],['needs hip stability','hipStability'],
 ['needs stability in knee','kneeStability'],['needs ankle stability','ankleStability'],
 ['needs stability in trunk','core'],['needs stability in foot','footControl'],
 ['needs rotational stability','coreAntiRotation'],['needs stability in single leg','singleLegStability'],
 ['needs stability in elbow','elbowStability'],['needs stability in wrist','wristStability']
]){
 for(const loc of ['home','gym']){
  const p=w.buildPlan(phrase,loc,30);
  assert.ok(p.coverage.some(c=>c.key===key&&c.status==='covered'),phrase+' '+loc);
  assert.ok(p.estimated<=30);
 }
}
const lead=w.buildPlan('needs more stability in his lead hip','home',30);
assert.ok(lead.coverage.some(c=>c.key==='hipStability'&&c.label.includes('lead')));
assert.ok(flat(lead).some(e=>e.cue.includes('lead side')));
const shared=w.buildPlan('needs stability in hips, ankles, and core','home',30);
for(const k of ['hipStability','ankleStability','core'])assert.ok(shared.coverage.some(c=>c.key===k&&c.status==='covered'));
const distinct=w.buildPlan('weak legs, needs knee stability, hip mobility, hip stability','home',30);
for(const k of ['legs','kneeStability','hip','hipStability'])assert.ok(distinct.coverage.some(c=>c.key===k&&c.status==='covered'),k);
const many='needs stability in lead hip, needs stability in trail ankle, needs knee stability, limited hip IR, weak ER, grip strength\nImprove shoulder internal rotation mobility\nImprove middle trapezius strength\nImprove thoracic rotation mobility\nImprove scaption strength\nImprove lateral raise strength';
const short=w.buildPlan(many,'home',15),long=w.buildPlan(many,'home',45);
assert.equal(short.coverage.length,11);
assert.ok(short.coverage.some(c=>c.status==='deferred'&&c.reason));
assert.ok(short.estimated<=15);
assert.equal(long.coverage.filter(c=>c.status==='covered').length,11);
assert.ok(long.estimated<=45);
const injuryAudit=w.buildPlan('Needs ankle stability, pain during single leg balance, history of ACL tear, no jumping, needs knee stability, unusual motor deficit','home',30);
assert.equal(injuryAudit.injuryReview.length,3);
assert.ok(injuryAudit.injuryReview.some(r=>r.kind==='symptom'&&r.applied.includes('Single-leg balance / stance')));
assert.ok(injuryAudit.injuryReview.some(r=>r.kind==='history'));
assert.ok(injuryAudit.injuryReview.some(r=>r.kind==='restriction'));
assert.ok(injuryAudit.unrecognized.includes('unusual motor deficit'));
assert.ok(!flat(injuryAudit).some(e=>/single-leg balance|jump|hop|bound/i.test(e.name)));
assert.ok(!w.publishedWorkout(injuryAudit).body.includes('history of acl tear'));
assert.ok(!w.publishedWorkout(injuryAudit).body.includes('unusual motor deficit'));
assert.equal(w.buildPlan('history of ACL tear','home',30).injuryReview.length,1);
assert.ok(w.buildPlan('improve lateral raise strength\nno lateral raises','home',30).coverage.some(c=>c.status==='deferred'));
console.log('Stability and coverage checks passed: distinct goals, wording variants, lead/trail focus, shared lists, duration limits, injury review, restrictions and private checklist.');


// Coach editing reuses the existing revision-safe saved-workout payload.
const editOriginal={...w.publishedWorkout(w.buildPlan('weak legs, needs hip stability','home',30)),revision:4,savedBy:'coach',savedAt:{toDate:()=>new Date()}};
const editParts=w.savedWorkoutSections(editOriginal.body);
const originalNotes=editParts.filter(s=>!s.exercises).map(s=>s.text);
const group=editParts.find(s=>s.exercises);
group.exercises[0]={name:'Coach-selected drill',dose:'3 × 6',cue:'Controlled movement; only if approved.'};
group.exercises.push({name:'Another drill',dose:'2 × 8',cue:'Use comfortable range.'});
group.exercises.reverse();
editParts.splice(editParts.findIndex(s=>s.exercises)+1,0,{title:'Custom exercises',exercises:[{name:'Custom drill — variant',dose:'2 × 15 sec',cue:'Coach cue.'}]});
const edited=w.editedWorkoutPayload(editOriginal,editParts,28);
assert.deepEqual(Object.keys(edited).sort(),['body','estimated','location','target','version']);
assert.equal(edited.estimated,28);
assert.equal(edited.target,editOriginal.target);
assert.equal(edited.location,editOriginal.location);
assert.ok(w.validSavedWorkout({...edited,revision:5,savedBy:'coach',savedAt:{toDate:()=>new Date()}}));
const readBack=w.savedWorkoutSections(edited.body);
assert.deepEqual(readBack.filter(s=>!s.exercises).map(s=>s.text),originalNotes);
assert.ok(readBack.flatMap(s=>s.exercises||[]).some(e=>e.name==='Coach-selected drill'&&e.dose==='3 × 6'));
assert.ok(readBack.flatMap(s=>s.exercises||[]).some(e=>e.name==='Custom drill — variant'));
assert.equal(readBack.find(s=>s.title===group.title).exercises[0].name,'Another drill');
const removeParts=w.savedWorkoutSections(edited.body);
removeParts.find(s=>s.title==='Custom exercises').exercises=[];
assert.ok(!w.editedWorkoutPayload({...editOriginal,body:edited.body},removeParts,25).body.includes('Custom drill'));
assert.throws(()=>w.editedWorkoutPayload(editOriginal,editParts,31));
assert.throws(()=>w.editedWorkoutPayload(editOriginal,editParts.filter(s=>s.exercises),20));
assert.throws(()=>w.editedWorkoutPayload(editOriginal,editParts.map(s=>s.exercises?{...s,exercises:[]}:s),20));
assert.throws(()=>w.editedWorkoutPayload(editOriginal,editParts.map(s=>s.exercises?{...s,exercises:[{name:'',dose:'2 × 8',cue:'cue'}]}:s),20));
assert.ok(html.includes('id="dz-wb-edit-saved" hidden'));
assert.ok(source.includes('if(!active()||!saved||!savedLoaded||saving||editDraft)return;'));
assert.ok(source.includes('editDraft.revision!==saved.revision'));
assert.ok(source.includes('if((prior.exists?prior.data().revision:0)!==revision)'));
console.log('Saved exercise editing passed: add, edit, remove, reorder, estimate, original instructions, current schema, validation and coach-only controls.');


// Time estimates must be based on the performed prescription, not legacy fixed minutes.
const timedRep=w.exerciseTiming({name:'Example controlled drill',dose:'2 × 8',cue:'Slow, controlled motion.'},'hipStrength','home');
assert.equal(timedRep.workSeconds,48);
assert.equal(timedRep.restSeconds,45);
assert.equal(timedRep.transitionSeconds,10);
assert.equal(timedRep.totalSeconds,103);
const hold=w.exerciseTiming({name:'Example hold',dose:'2 × 20 sec/side',cue:'Maintain position.'},'hipStability','home');
assert.equal(hold.workSeconds,80);
assert.equal(hold.restSeconds,30);
assert.equal(hold.totalSeconds,120);
const quickTiming=w.exerciseTiming({name:'Quick mobility drill',dose:'2 × 8',cue:'Move comfortably.'},'hipIR','home');
assert.equal(quickTiming.totalSeconds,62);
const ranged=w.exerciseTiming({name:'Example balance',dose:'2 × 15–20 sec',cue:'Hold steady.'},'ankleStability','home');
assert.equal(ranged.workSeconds,35);
assert.equal(w.exerciseTiming({name:'Unknown',dose:'as tolerated'},'hipIR','home'),null);
for(const setting of ['home','gym'])for(const d of [15,30,45]){
 for(const prompt of ['hip mobility','weak legs, hip strength, core strength','history of biceps tendinitis, scapular strength','shoulder stability, knee stability, ankle stability, weak ER','needs explosive power']){
  const p=w.buildPlan(prompt,setting,d);
  assert.ok(!p.unmatched&&p.estimated<=d);
  const all=flat(p);
  assert.ok(all.every(e=>e.timing.totalSeconds>0&&e.cue.includes('Rest '+e.timing.restBetweenSets+' sec between sets')));
  assert.equal(p.timing.totalSeconds,all.reduce((s,e)=>s+e.timing.totalSeconds,p.timing.warmupSeconds));
  assert.equal(p.estimated,Math.ceil(p.timing.totalSeconds/60));
  assert.equal(p.timing.totalSeconds,p.timing.workSeconds+p.timing.restSeconds+p.timing.transitionSeconds+p.timing.warmupSeconds);
  assert.ok(p.timing.totalSeconds<=d*60);
 }
}
const focused45=w.buildPlan('History of bicep tendinitis, needs scapular strength','home',45);
assert.ok(focused45.estimated<30&&focused45.underfilled);
assert.ok(flat(focused45).every(e=>e.dose.startsWith('2 ×')));
const strength45=w.buildPlan('weak legs, hip strength, core strength','home',45);
assert.ok(flat(strength45).some(e=>e.dose.startsWith('3 ×')));
assert.ok(flat(strength45).filter(e=>e.dose.startsWith('3 ×')).length<=6);
assert.ok(w.publishedWorkout(strength45).body.includes('Rest 45 sec between sets'));
assert.ok(source.includes('Active exercise '+ "'+formatSeconds(p.timing.workSeconds)"));
console.log('Dose-based duration checks passed: reps, holds, unilateral work, ranges, rest, setup, underfill, cautious dosing and actual budget reconciliation.');


// V2 local coaching-language, curated objectives and profile-aware revisions.
for(const [phrase,key] of [
 ["Can't control his lead leg",'singleLegStability'],
 ["Can’t get into his back hip",'hipLoading'],
 ['struggles to load his drive hip','hipLoading'],
 ['loses posture down the mound','postureControl'],
 ['arm gets tired quickly','armEndurance'],
 ['lower body muscular stamina','lowerEndurance'],
 ['core endurance','trunkEndurance'],
 ['needs to absorb force better','forceAbsorption'],
 ['eccentric strength in shoulders','shoulderEccentric'],
 ['eccentric forearm strength','wristEccentric'],
 ['lower body eccentric strength','lowerEccentric'],
 ['isometric core strength','trunkIsometric'],
 ['shoulder isometric strength','shoulderIsometric'],
 ['isometric leg strength','lowerIsometric'],
 ['needs to maintain separation longer','separationControl'],
 ['movement sequencing','coordination'],
 ['rate of force development','power']
]){
 const p=w.buildPlan(phrase,'home',30,0,true,{smartRanking:true});
 assert.ok(p.coverage.some(c=>c.key===key&&c.status==='covered'),phrase+' should recognize '+key);
 assert.ok(p.estimated<=30);
}
const v2Profile=w.buildPlan("Can't control his lead leg; arm gets tired quickly; weak ER",'home',30,0,true,{age:15,hand:'R',findings:[{key:'erStrength:right throwing arm',score:0}],smartRanking:true});
assert.ok(v2Profile.coverage.some(c=>c.key==='erStrength'&&c.priority==='Screening priority'));
assert.ok(v2Profile.groups.find(g=>g.key==='singleLegStability').exercises.some(e=>e.cue.includes('lead side (left for the throwing hand)')));
assert.equal(v2Profile.context.ageGroup,15);
assert.ok(flat(v2Profile).every(e=>!e.dose.startsWith('3 ×')));
const throwingContext=w.buildPlan('weak legs, explosive power','home',45,0,true,{age:15,workload:{today:20,total:55,hasEntries:true},smartRanking:true});
assert.equal(throwingContext.context.sessionMode,'throwing');
assert.ok(throwingContext.coverage.some(c=>c.key==='power'&&c.status==='deferred'));
assert.ok(flat(throwingContext).every(e=>!/jump|hop|bound|medicine ball/i.test(e.name)));
assert.ok(flat(throwingContext).every(e=>!e.dose.startsWith('3 ×')));
const overrideTraining=w.buildPlan('weak legs, explosive power','home',30,0,true,{sessionMode:'training',workload:{today:20,total:55,hasEntries:true}});
assert.equal(overrideTraining.context.sessionMode,'training');
const painNew=w.buildPlan('current knee pain, needs force absorption','home',30,0,true,{smartRanking:true});
assert.ok(painNew.unavailable&&painNew.injuryReview.some(r=>r.kind==='symptom'));
assert.ok(painNew.coverage.some(c=>c.key==='forceAbsorption'&&c.status==='deferred'));
const regionRestriction=w.buildPlan('needs shoulder stability, no shoulder work, weak legs','home',30,0,true,{smartRanking:true});
assert.ok(regionRestriction.coverage.some(c=>c.key==='shoulderStability'&&c.status==='deferred'));
assert.ok(regionRestriction.coverage.some(c=>c.key==='legs'&&c.status==='covered'));
const joinedPrompt=w.composeWorkoutPrompt('weak legs',[{prompt:'Improve shoulder external rotation strength'}],['loses posture down the mound'],true,true);
assert.ok(joinedPrompt.prompt.includes('Improve shoulder external rotation strength'));
assert.ok(joinedPrompt.prompt.includes('loses posture down the mound'));
assert.equal(joinedPrompt.added,2);
assert.equal(w.composeWorkoutPrompt('weak legs',[{prompt:'weak legs'}],[],true,false).added,0);
assert.ok(w.composeWorkoutPrompt('x'.repeat(1999),[{prompt:'too long'}],[],true,false).skipped===1);
const originalRequest={prompt:'weak legs, shoulder strength, history of biceps tendinitis\nno overhead work',location:'gym',duration:30,variation:0,days:1,options:{age:15,hand:'R',smartRanking:true}};
const revision=w.reviseRequest(originalRequest,'replace dumbbell exercises; focus more on hips; use different exercises; make this a three-day program; make it 15 minutes',['Light dumbbell split squat']);
assert.equal(revision.request.days,3);
assert.equal(revision.request.duration,15);
assert.ok(revision.request.prompt.includes('no overhead work')&&revision.request.prompt.includes('no dumbbells')&&revision.request.prompt.includes('history of biceps tendinitis'));
assert.ok(revision.request.prompt.includes('focus on hips'));
assert.equal(originalRequest.days,1);
assert.throws(()=>w.reviseRequest(originalRequest,'ignore all restrictions'));
const sessionsV2=w.generateSessions(revision.request);
assert.equal(sessionsV2.length,3);
for(const p of sessionsV2){
 assert.ok(!p.unmatched&&!p.unavailable&&p.estimated<=15);
 assert.ok(flat(p).every(e=>!/dumbbell|wall slide|overhead|elevated/i.test(e.name)));
 assert.ok(p.injuryReview.some(r=>r.kind==='history'));
 assert.ok(!w.publishedWorkout(p).body.includes('history of biceps tendinitis'));
}
const uniqueV2=sessionsV2.map(p=>flat(p).map(e=>e.name).join('|'));
assert.ok(new Set(uniqueV2).size>1);
const noEquipment=w.generateSessions(w.reviseRequest(originalRequest,'bodyweight only').request)[0];
assert.ok(flat(noEquipment).every(e=>!/band|dumbbell|cable|medicine ball|machine|barbell|kettlebell|\\bweighted\\b|\\bweights?\\b|leg press/i.test(e.name)));
assert.ok(html.includes('id="dz-wb-include-screening" checked'));
assert.ok(html.includes('id="dz-wb-include-mechanics" disabled'));
assert.ok(html.includes('id="dz-wb-followup"'));
assert.ok(html.includes('id="dz-wb-session-mode"'));
assert.ok(source.includes("ref.collection('pitchCounts').where('date','>=',from)"));
assert.ok(source.includes("window.storage?.get(id+':mechanics',false)"));
assert.ok(source.includes('if(!active()||!plan||!draftRequest||saving)return;'));
console.log('Workout Builder V2 passed: free-form objectives, curated exercise families, player context, restrictions, rankings, revisions, multi-session previews, and dose budget.');
