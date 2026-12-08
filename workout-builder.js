/* Role-gated coaching tool. Reads existing private screenings; no external AI, new writes or patient data export. */
(function(){
'use strict';
const allowedRole=role=>role==='admin'||role==='pitching_coach';
const exercise=(name,cue,dose,minutes,homeName,homeCue,homeDose)=>({name,cue,dose,minutes,homeName,homeCue,homeDose});
const LIB={
 biceps:{title:'Biceps / shoulder symptom management',exercises:[
 exercise('Low-load biceps isometric','Support elbow at side and use light cable or dumbbell resistance; only if approved by the athlete’s PT.','2 × 20 sec',3,'Low-load biceps isometric','Support elbow at side and use a light band; only if approved by the athlete’s PT.'),
 exercise('Cable external rotation','Elbow tucked; slow, light resistance through approved range.','2 × 12',4,'Banded external rotation','Elbow tucked; slow, light band resistance through approved range.'),
 exercise('Serratus wall slide','Slide forearms upward through comfortable, approved range.','2 × 8',3),
 exercise('Chest-supported dumbbell row','Light load; avoid excessive shoulder extension.','2 × 10',4,'Standing band row','Light band, elbows close; avoid excessive shoulder extension.')]},
 shoulder:{title:'Shoulder / scapular strength',exercises:[
 exercise('Cable external rotation','Elbow tucked; controlled rotation through comfortable range.','2 × 12',4,'Banded external rotation','Elbow tucked; controlled rotation through comfortable range.'),
 exercise('Serratus wall slide','Keep ribs down; use a comfortable range.','2 × 8',3),
 exercise('Chest-supported dumbbell row','Use light resistance and controlled shoulder blade movement.','2 × 10',4,'Standing band row','Light band, controlled shoulder blade movement.'),
 exercise('Thumb-up scaption raise','Very light load in scapular plane, no shrugging.','2 × 8',3)]},
 forearm:{title:'Forearm strength',exercises:[
 exercise('Supported wrist flexion / extension','Support forearm; use light dumbbell and approved range.','2 × 10 each',4),
 exercise('Forearm pronation / supination','Light resistance and short lever, slow rotation.','2 × 10',3)]},
 hip:{title:'Hip mobility & control',exercises:[
 exercise('90/90 hip switches','Rotate hips through comfortable range without forcing.','2 × 8',3),
 exercise('Cable hip abduction','Pelvis level, controlled motion.','2 × 10/side',4,'Banded lateral walk','Keep pelvis level and take small controlled steps.')]},
 spine:{title:'Thoracic mobility',exercises:[
 exercise('Seated thoracic rotation','Keep pelvis still; rotate through comfortable range.','2 × 8/side',3),
 exercise('Seated thoracic extension','Extend upper back without arching lower back.','2 × 8',3)]},
 legs:{title:'Lower-body strength',exercises:[
 exercise('Leg press','Controlled lowering, comfortable depth and light-to-moderate load.','2 × 8',5,'Bodyweight split squat','Control lowering, drive through front foot.','2 × 8/side'),
 exercise('Hip thrust machine','Controlled hip extension; light load.','2 × 10',4,'Single-leg glute bridge','Controlled hip extension; use bilateral bridge if needed.','2 × 8/side'),
 exercise('Seated hamstring curl','Slow controlled repetitions.','2 × 10',4,'Banded hamstring curl','Light band anchored securely; slow controlled reps.'),
 exercise('Step-up','Use stable low step and controlled descent.','2 × 8/side',4,'Bodyweight reverse lunge','Use comfortable depth and controlled descent.')]},
 power:{title:'Lower-body explosiveness',exercises:[
 exercise('Low box jump','Low stable box; controlled landing; step down. Perform only when cleared for jumping.','3 × 3',4,'Bodyweight squat jump','Small jump, quiet landing; only when cleared for jumping.'),
 exercise('Lateral bound and stick','Small lateral bound; stabilize each landing before next rep.','2 × 3/side',4)]},
 grip:{title:'Grip strength',exercises:[
 exercise('Light dumbbell farmer carry','Neutral wrists and tall posture; use a comfortable load.','2 × 20 sec',3),
 exercise('Soft ball squeeze','Squeeze gently then fully relax.','2 × 10',2)]},
 core:{title:'Core & trunk control',exercises:[
 exercise('Supine heel taps','Ribs down, arms relaxed; alternate feet.','2 × 8/side',3),
 exercise('Dead bug — legs only','Keep trunk still, move one leg at a time.','2 × 8/side',3)]}
};

// Each named screening metric maps to a specific exercise category and prompt.
// All choices are provisional, low-load coaching options subject to PT restrictions.
const TARGETS={
 shoulderIR:['Shoulder internal rotation mobility', 'Improve shoulder internal rotation mobility',[
 exercise('Supported shoulder IR active motion','Support upper arm; gently rotate inward in approved range. Do not force end range.','2 × 8',3),
 exercise('Gentle cross-body reach','Keep scapula controlled; reach across chest only within approved comfortable range.','2 × 8',3)]],
 shoulderER:['Shoulder external rotation mobility','Improve shoulder external rotation mobility',[
 exercise('Supported shoulder ER active motion','Support elbow; rotate outward in approved range, without forcing extra ER.','2 × 8',3),
 exercise('Elbow-at-side ER active-assisted motion','Use opposite hand to assist lightly; stop before compensation.','2 × 8',3)]],
 shoulderFlex:['Overhead shoulder mobility','Improve overhead shoulder mobility',[
 exercise('Supine shoulder flexion reach','Ribs down; raise arms only through approved range.','2 × 8',3),
 exercise('Serratus wall slide','Controlled upward reach without shrugging or rib flare.','2 × 8',3)]],
 elbowExt:['Elbow extension mobility','Improve elbow extension mobility',[
 exercise('Supported elbow flexion and extension','Actively straighten elbow comfortably; do not force terminal extension.','2 × 10',3)]],
 pronation:['Forearm pronation mobility','Improve forearm pronation mobility',[
 exercise('Supported active forearm pronation','Elbow tucked at 90 degrees; turn palm down without shoulder rotation.','2 × 10',3)]],
 supination:['Forearm supination mobility','Improve forearm supination mobility',[
 exercise('Supported active forearm supination','Elbow tucked at 90 degrees; turn palm up without shoulder rotation.','2 × 10',3)]],
 trunkRotation:['Thoracic rotation mobility','Improve thoracic rotation mobility',[
 exercise('Seated thoracic rotation','Arms across chest, pelvis still; rotate through comfortable range.','2 × 8/side',3),
 exercise('Side-lying open book','Keep knees stacked and arm supported as needed; do not force shoulder motion.','2 × 6/side',3)]],
 trunkExtension:['Thoracic extension mobility','Improve thoracic extension mobility',[
 exercise('Seated thoracic extension','Extend upper back without arching lumbar spine.','2 × 8',3),
 exercise('Quadruped thoracic flexion-extension','Move through upper back; use seated version if shoulder loading is restricted.','2 × 8',3)]],
 trunkLateral:['Thoracic lateral flexion mobility','Improve thoracic lateral flexion mobility',[
 exercise('Seated thoracic side bend','Keep both hips down; bend gently without rotation.','2 × 8/side',3)]],
 wallAngel:['Wall angel / scapular control','Improve wall angel and scapular control',[
 exercise('Serratus wall slide','Ribs down; slide only within comfortable range.','2 × 8',3),
 exercise('Supine serratus reach','Reach shoulder blade forward with no shrug or painful loading.','2 × 10',3)]],
 hipIR:['Hip internal rotation mobility','Improve hip internal rotation mobility',[
 exercise('Seated active hip IR','Keep thigh still and rotate shin outward; do not force range.','2 × 8/side',3),
 exercise('90/90 hip switches','Slow controlled rotation without forcing the trailing hip.','2 × 8',3)]],
 hipER:['Hip external rotation mobility','Improve hip external rotation mobility',[
 exercise('Seated active hip ER','Keep pelvis and thigh still; rotate shin inward comfortably.','2 × 8/side',3),
 exercise('90/90 front-leg hip hinge','Hinge gently over front shin with neutral trunk; do not force depth.','2 × 6/side',3)]],
 hipExtension:['Hip extension mobility','Improve hip extension mobility',[
 exercise('Half-kneeling hip flexor mobilization','Posterior pelvic tilt and gentle forward shift; no lumbar arching.','2 × 20 sec/side',3),
 exercise('Glute bridge','Extend hips with ribs down and pelvis controlled.','2 × 10',3)]],
 hipFlexion:['Hip flexion mobility','Improve hip flexion mobility',[
 exercise('Supine active knee-to-chest','Bring knee toward chest without pelvis rolling; no forced end range.','2 × 8/side',3),
 exercise('Supine marching','Keep pelvis still while lifting one knee at a time.','2 × 8/side',3)]],
 sideLunge:['Lateral lunge control','Improve lateral lunge control',[
 exercise('Assisted lateral weight shift','Shift hips back over loaded leg; keep heel down.','2 × 8/side',3),
 exercise('Bodyweight lateral lunge','Small controlled depth and knee tracking over foot.','2 × 6/side',4)]],
 irStrength:['Shoulder internal rotation strength','Improve shoulder internal rotation strength',[
 exercise('Cable internal rotation','Elbow tucked; light resistance and stable torso.','2 × 12',4,'Banded internal rotation','Elbow tucked; light band, no torso rotation.'),
 exercise('Internal rotation isometric','Press inward gently against fixed resistance, elbow supported.','2 × 20 sec',3)]],
 erStrength:['Shoulder external rotation strength','Improve shoulder external rotation strength',[
 exercise('Cable external rotation','Elbow tucked; slow light resistance in approved range.','2 × 12',4,'Banded external rotation','Elbow tucked; slow light resistance in approved range.'),
 exercise('Side-lying external rotation','Very light dumbbell, towel at elbow, controlled motion.','2 × 10',3)]],
 scaption:['Scaption strength','Improve scaption strength',[
 exercise('Thumb-up scaption raise','Very light dumbbells; raise only to approved angle without shrugging.','2 × 8',3)]],
 lateral:['Lateral raise strength','Improve lateral raise strength',[
 exercise('Light dumbbell lateral raise','Raise in approved range; keep trunk stable, avoid shrugging.','2 × 8',3),
 exercise('Shoulder abduction isometric','Elbow slightly away from body; press outward gently into wall.','2 × 20 sec',3)]],
 trapT:['Middle trapezius strength','Improve middle trapezius strength',[
 exercise('Prone T raise','Thumb up, light or no weight; no trunk rotation.','2 × 8',3),
 exercise('Chest-supported row','Light resistance and controlled scapular motion.','2 × 10',4,'Standing band row','Light band and controlled scapular motion.')] ],
 trapY:['Lower trapezius strength','Improve lower trapezius strength',[
 exercise('Prone Y raise','Thumb up, light or no weight; avoid lumbar arch and shrug.','2 × 8',3),
 exercise('Wall Y lift-off','Lift hands slightly off wall within approved range.','2 × 8',3)]],
 gripStrength:['Grip strength','Improve grip strength',[
 exercise('Light dumbbell farmer carry','Neutral wrist and tall posture; only comfortable approved load.','2 × 20 sec',3),
 exercise('Soft ball squeeze','Gentle squeeze and full relaxation.','2 × 10',2)]],
 erBalance:['ER/IR strength ratio','Address low external-to-internal rotation strength ratio',[
 exercise('Cable external rotation','Verify IR and ER test setup first; train with light approved resistance.','2 × 12',4,'Banded external rotation','Verify IR and ER test setup first; use light approved band resistance.'),
 exercise('External rotation isometric','Elbow supported at side; gentle outward press.','2 × 20 sec',3)]]
};
for(const [key,[title,,exercises]] of Object.entries(TARGETS))LIB[key]={title,exercises};
// Jaeger-style band options. Use only when they match the requested goal.
 // Source: https://jaegersoftball.com/j-band-exercises/
 // Select these as ordinary exercises when the goal and equipment fit; never append mandatory sets.
const JBANDS={
 ir:exercise('J-Band internal rotation','Secure the clip at hip height, away from the face; elbow tucked at 90 degrees. Rotate inward slowly with light tension.','2 × 10',4),
 er:exercise('J-Band external rotation','Secure the clip at hip height, away from the face; elbow tucked at 90 degrees. Rotate outward slowly with light tension.','2 × 10',4),
 reverseFly:exercise('J-Band reverse fly','Secure the clip at mid-back height, away from the face; soft elbows, open arms with controlled shoulder blades. Keep range comfortable.','2 × 10',3),
 elevatedIR:exercise('J-Band elevated internal rotation','Only if cleared for 90/90 loading. Secure the anchor at shoulder height but not in line with the face; stabilize upper arm and rotate inward with light tension.','2 × 8',4),
 elevatedER:exercise('J-Band elevated external rotation','Only if cleared for 90/90 loading. Secure the anchor at shoulder height but not in line with the face; stabilize upper arm and rotate outward with light tension.','2 × 8',4),
 forwardFly:exercise('J-Band forward fly','Secure clip at chest height, away from the face; soft elbows, bring arms toward each other without forcing shoulder extension.','2 × 10',3),
 triceps:exercise('J-Band overhead forearm extension','Only if cleared for overhead loading. Secure clip away from the head; keep elbows stable and gently straighten the arms.','2 × 10',3)
};
LIB.jBandCare={title:'J-Band arm care',exercises:[JBANDS.er,JBANDS.ir,JBANDS.reverseFly]};
LIB.jBandElevatedIR={title:'Elevated internal rotation strength',exercises:[JBANDS.elevatedIR]};
LIB.jBandElevatedER={title:'Elevated external rotation strength',exercises:[JBANDS.elevatedER]};
LIB.jBandChest={title:'Horizontal adduction strength',exercises:[JBANDS.forwardFly]};
LIB.jBandTriceps={title:'Triceps strength',exercises:[JBANDS.triceps]};
function jBandAlternative(key,name){
 if(['biceps','shoulder','erStrength','erBalance'].includes(key)&&/^(?:Cable|Banded) external rotation$/.test(name))return JBANDS.er;
 if(key==='irStrength'&&/^(?:Cable|Banded) internal rotation$/.test(name))return JBANDS.ir;
 if(key==='trapT'&&name==='Prone T raise')return JBANDS.reverseFly;
 if(key==='shoulder'&&/^(?:Chest-supported dumbbell row|Standing band row)$/.test(name))return JBANDS.reverseFly;
 return null;
}
const MOBILITY_KEYS={
 '90/90 shoulder IR':'shoulderIR','90/90 shoulder ER':'shoulderER','Overhead flexion':'shoulderFlex',
 'Elbow extension deficit':'elbowExt','Forearm pronation':'pronation','Forearm supination':'supination',
 'Seated trunk rotation':'trunkRotation','Seated thoracic extension (single score)':'trunkExtension',
 'Seated lateral flexion':'trunkLateral','Wall angels (5 reps)':'wallAngel','Seated hip IR':'hipIR',
 'Seated hip ER':'hipER','Prone hip extension':'hipExtension','Supine hip flexion':'hipFlexion','Side lunge (3 reps/side)':'sideLunge'
};
const FORCE_KEYS={ir:'irStrength',er:'erStrength',scaption:'scaption',lateral:'lateral',t:'trapT',y:'trapY',grip:'gripStrength'};
const low=g=>g===0||g===1;
const num=n=>Number(n.toFixed(1)).toString();
function suggestionsFrom(mobility,workload,hand,grading,strength,today='9999-12-31'){
 if(!grading||!strength)return [];
 const m=mobility.filter(d=>d.date<=today&&grading.validRecord(d,grading.documentId(d.date,d.templateId)));
 const w=workload.filter(d=>d.date<=today&&strength.validRecord(d,d.date));
 const findings=[];
 const add=(key,area,score,detail,date,side='')=>{
  const [title,phrase]=TARGETS[key];const suffix=side?' ('+side+')':'';
  findings.push({key:key+':'+side,area,score,title:title+suffix,prompt:phrase+suffix,detail,date});
 };
 // Most recent nonblank result per named current-template slot; a newer pain score supersedes an older grade.
 const history=grading.unifiedHistory(m,hand,w).slice().sort((a,b)=>b.date.localeCompare(a.date)||Number(!!a.projectedFrom)-Number(!!b.projectedFrom));
 const seen=new Set();
 for(const d of history){
  const values=grading.decodeMeasurements(d.measurements,grading.NEW_ID)||[];
  for(const test of grading.NEW_GROUPS.flatMap(g=>g.tests)){
   const key=MOBILITY_KEYS[test.name];if(!key)continue;
   for(let i=0;i<test.count;i++){
    const side=test.dominant?(d.throwingHand==='L'?'left throwing arm':d.throwingHand==='R'?'right throwing arm':''):test.count===2?(i?'right':'left'):'';
    if(test.dominant&&(!side||(hand&&grading.normalizeHand(d.throwingHand)!==grading.normalizeHand(hand))))continue;
    const id=key+':'+side,score=d.scores[test.start+i];
    if(seen.has(id)||score===null||score===undefined)continue;
    seen.add(id);if(!low(score))continue;
    const value=values[test.start+i],rubric=grading.measurementRubric(test.name,grading.NEW_ID);
    const other=test.count===2?d.scores[test.start+1-i]:null;
    const compare=test.count===2&&other===2?' · opposite side passed':'';
    add(key,'Mobility',score,(Number.isFinite(value)?num(value)+(rubric?.unit||'')+' · ':'')+score+'/2'+compare,d.date,side);
   }
  }
 }
 hand=grading.normalizeHand(hand);
 if(hand){
  for(const s of strength.dominantSeries(w,m,hand,'lbf')){
   const key=FORCE_KEYS[s.key];if(!key)continue;
   const daily=new Map();for(const p of s.points)if(Number.isFinite(p.value))daily.set(p.date,p);
   const points=[...daily.values()],latest=points.at(-1);if(!latest)continue;
   const reference=grading.initialReference(latest.date,hand,m,w,[s.key])[0];
   const g=grading.forceGrade(latest.value,reference);
   if(low(g.score)){add(key,'Strength',g.score,num(latest.value)+' lbs · '+g.detail,latest.date);continue;}
   const last=points.slice(-3);
   if(last.length===3&&last[0].value>0&&last[0].value>last[1].value&&last[1].value>last[2].value&&last[2].value<=.9*last[0].value){
    add(key,'Strength',1,num(latest.value)+' lbs · '+num(100*(1-last[2].value/last[0].value))+'% decline across 3 tests',latest.date);
   }
  }
  // Ratio must use IR and ER from the same saved record, not different test dates.
  const records=[...m.filter(d=>grading.isStandard(d.templateId)),...w].sort((a,b)=>a.date.localeCompare(b.date));
  const pair=records.filter(d=>{const ir=grading.forceFor(d,'ir',hand),er=grading.forceFor(d,'er',hand);return Number.isFinite(ir)&&ir>0&&Number.isFinite(er);}).at(-1);
  if(pair){
   const g=grading.balanceGrade(grading.forceFor(pair,'ir',hand),grading.forceFor(pair,'er',hand));
   if(low(g.score))add('erBalance','Strength',g.score,g.detail,pair.date);
  }
 }
 return findings.sort((a,b)=>a.score-b.score||a.area.localeCompare(b.area)||a.title.localeCompare(b.title));
}
function addPrompts(value,items){
 const lines=String(value||'').split('\n').map(s=>s.trim()).filter(Boolean);
 for(const item of items)if(!lines.includes(item.prompt)&&[...lines,item.prompt].join('\n').length<=2000)lines.push(item.prompt);
 return lines.join('\n');
}
function removePrompt(value,item){return String(value||'').split('\n').filter(s=>s.trim()!==item.prompt).join('\n');}
function promptSelected(value,item){return String(value||'').split('\n').some(s=>s.trim()===item.prompt);}

function buildPlan(prompt,location='home',duration=30){
 const input=String(prompt??'').trim().slice(0,2000).toLowerCase();
 if(!['home','gym'].includes(location)||![15,30,45].includes(Number(duration)))throw Error('Choose a valid workout setting and duration.');
 const target=Number(duration),keys=[],sideMap={};
 // Recognize exact suggested lines, including the affected side. Manual observations remain editable.
 const manual=[];
 for(const line of input.split('\n')){
  const match=Object.entries(TARGETS).find(([,v])=>line.trim()===v[1].toLowerCase()||line.trim().startsWith(v[1].toLowerCase()+' ('));
  if(!match){manual.push(line);continue;}
  const [key,v]=match;if(!keys.includes(key))keys.push(key);
  const side=line.trim().slice(v[1].length).match(/^\s*\((left|right)(?: throwing arm)?\)$/)?.[1];
  if(side){sideMap[key]||=new Set();sideMap[key].add(side);}
 }
 const matches=re=>re.test(manual.join('\n'));
 const wantsJBand=matches(/\bj[\s-]*bands?\b|jaeger\s+bands?/);
 const excludesJBand=matches(/\b(?:no|without|avoid|skip)\s+(?:j[\s-]*bands?|jaeger\s+bands?)/);
 const preferJBand=wantsJBand&&!excludesJBand;
 const manualText=manual.join('\n');
 // Home already allows resistance bands. Do not assume bands when explicitly excluded.
 const excludesBands=excludesJBand||/\b(?:no|without|avoid|skip)\s+(?:resistance\s+)?bands?\b/.test(manualText);
 const bandCare=/\barm care\b|band(?:ed)?\s+(?:warm[ -]?up|routine)/.test(manualText);
 const focusedBandGoals=['erStrength','erBalance','irStrength','trapT'];
 const biceps=matches(/\bbicep[s]?\b|bicipital|long head|lhbt/);
 if(biceps)keys.push('biceps');
 else if(matches(/shoulder|rotator|scapul|scaption|trapezius|prone [ty]\b|serratus|external rotation|internal rotation/))keys.push('shoulder');
 if(matches(/elbow|forearm|wrist/))keys.push('forearm');
 if(matches(/hip|groin/))keys.push('hip');
 if(matches(/thoracic|t[ -]?spine|upper back|trunk rotation/))keys.push('spine');
 if(matches(/\blegs?\b|lower[ -]?body|glute|hamstring|quad|squat|knee|leg strength/))keys.push('legs');
 if(matches(/explos|power|velocity|speed|jump|plyo/))keys.push('power');
 if(matches(/grip|hand strength/))keys.push('grip');
 if(matches(/\bcore\b|trunk control|abdom/))keys.push('core');
 // A specific J-Band request selects matching band options, not a whole routine.
 if(!excludesBands&&(preferJBand||location==='home'||bandCare)){
  const text=manualText;
  const elevated=/elevated|90\s*\/\s*90|90\s*degree/.test(text);
  if(elevated&&(preferJBand||/strength|strengthen|resist/.test(text))&&/internal rotation|\bir\b/.test(text)&&(!/\bhip\b|\bhips\b/.test(text)||/shoulder|rotator cuff/.test(text)||preferJBand))keys.push('jBandElevatedIR');
  if(elevated&&(preferJBand||/strength|strengthen|resist/.test(text))&&/external rotation|\ber\b/.test(text)&&(!/\bhip\b|\bhips\b/.test(text)||/shoulder|rotator cuff/.test(text)||preferJBand))keys.push('jBandElevatedER');
  // Ordinary rotation prompts must request strengthening, not just mobility.
  const shoulderRotation=preferJBand||/shoulder|rotator cuff|throwing arm|\b(?:ir|er)\b/.test(text)||!/\bhip\b|\bhips\b|groin/.test(text);
  const rotationStrength=shoulderRotation&&(preferJBand||/strength|weak|strengthen|resist/.test(text));
  if(!elevated&&rotationStrength&&/internal rotation|\bir\b/.test(text)&&!keys.includes('irStrength'))keys.push('irStrength');
  if(!elevated&&rotationStrength&&/external rotation|\ber\b/.test(text)&&!keys.includes('erStrength'))keys.push('erStrength');
  if(/reverse fl(?:y|ies)|rear delt|middle trap/.test(text)&&!keys.includes('trapT'))keys.push('trapT');
  if(/forward fl(?:y|ies)|chest strength|horizontal adduction strength/.test(text))keys.push('jBandChest');
  if(/tricep|forearm extension/.test(text))keys.push('jBandTriceps');
  if((preferJBand&&!keys.length)||(bandCare&&!keys.some(k=>['biceps','shoulder','erStrength','irStrength','trapT'].includes(k))))keys.push('jBandCare');
  // Specific band rotation prompts should not also trigger generic shoulder work.
  if(!biceps&&keys.includes('shoulder')&&keys.some(k=>['irStrength','erStrength','jBandElevatedIR','jBandElevatedER','trapT','jBandChest','jBandTriceps'].includes(k)))keys.splice(keys.indexOf('shoulder'),1);
 }
 // Avoid adding unrequested generic exercises when the library cannot interpret the prompt.
 if(!keys.length)return {location,target,groups:[],estimated:0,unmatched:true};
 // Keep all matching goals represented where time allows, prioritizing diagnosis and strength.
 // Duration is a rough session budget including rests, not a timed prescription.
 // Keep manually specified biceps diagnosis ahead of screening-driven goals.
 if(keys.includes('biceps'))keys.splice(0,0,keys.splice(keys.indexOf('biceps'),1)[0]);
 let budget=target-(target===15?2:4), used=0;
 const chosen=Object.fromEntries(keys.map(k=>[k,[]]));const usedNames=new Set();
 const adapt=e=>({name:location==='home'?(e.homeName||e.name):e.name,cue:location==='home'?(e.homeCue||e.cue):e.cue,dose:location==='home'?(e.homeDose||e.dose):e.dose,minutes:e.minutes});
 for(let i=0;i<4;i++){
  for(const k of keys){
   const e=LIB[k].exercises[i];if(!e||used+e.minutes>budget)continue;
   let item=adapt(e);
   const variant=excludesBands?null:jBandAlternative(k,item.name);
   // Prefer cable/dumbbell defaults in a gym; use bands for focused home strength goals
   // or when the coach specifically requests band-based arm care.
   if(variant&&(preferJBand||bandCare||(location==='home'&&focusedBandGoals.includes(k))))item=adapt(variant);
   if(used+item.minutes>budget)continue;
   // Shared drills may cover multiple selected findings; don't prescribe duplicate sets.
   if(usedNames.has(item.name))continue;
   if(sideMap[k]?.size===1)item.cue+=' Focus on the '+[...sideMap[k]][0]+' side within approved limits.';
   chosen[k].push(item);usedNames.add(item.name);used+=item.minutes;
  }
 }
 // For power, place jumps before fatiguing lower-body strength; keep local symptom-management first.
 const order=['biceps',...Object.keys(TARGETS),'shoulder','jBandCare','jBandElevatedIR','jBandElevatedER','jBandChest','jBandTriceps','forearm','hip','spine','power','legs','grip','core'];
 const groups=order.filter(k=>chosen[k]?.length).map(k=>({key:k,title:LIB[k].title,exercises:chosen[k]}));
 return {location,target,groups,estimated:used+(target===15?2:4),unmatched:false,omitted:keys.filter(k=>!chosen[k].length)};
}
function formatPlan(p){
 return [(p.location==='gym'?'Gym workout':'At-home workout')+' · '+p.target+' min target','Warm-up: '+(p.target===15?2:4)+' min easy movement, as appropriate.',...p.groups.map(g=>g.title+'\n'+g.exercises.map(e=>e.name+' — '+e.dose+'\n'+e.cue).join('\n')),'Review with coach/PT. Use only cleared, symptom-tolerated exercises and adjust rest, load and volume.'].join('\n\n');
}
const api={allowedRole,buildPlan,formatPlan,suggestionsFrom,addPrompts,removePrompt,promptSelected,TARGETS,MOBILITY_KEYS,FORCE_KEYS,JBANDS};
if(typeof module!=='undefined'&&module.exports)module.exports=api;
if(typeof document==='undefined')return;
const $=id=>document.getElementById(id),root=$('dz-workout-builder'),tab=$('tab-workout-builder-btn');
if(!root||!tab)return;
const form=$('dz-wb-form'),prompt=$('dz-wb-prompt'),duration=$('dz-wb-duration'),out=$('dz-wb-output'),copy=$('dz-wb-copy'),status=$('dz-wb-status');
let playerId=null,plan=null,playerHand='',findings=[],generation=0;
const suggestStatus=$('dz-wb-suggest-status'),suggestList=$('dz-wb-suggest-list'),addAll=$('dz-wb-add-all');
const permitted=()=>window.DZ_AUTHORIZED===true&&allowedRole(window.DZ_ROLE);
const active=()=>permitted()&&!!playerId;
function node(tag,cls,value){const e=document.createElement(tag);if(cls)e.className=cls;if(value!==undefined)e.textContent=value;return e;}
function clearOutput(){plan=null;out.replaceChildren();copy.hidden=true;status.textContent='';}
function reset(){generation++;playerId=null;playerHand='';findings=[];suggestList.replaceChildren();suggestStatus.textContent='Open this tab to load screening findings.';addAll.disabled=true;root.hidden=true;tab.style.display='none';form.reset();$('dz-wb-player').textContent='';clearOutput();}
function onPlayer(p){reset();if(!permitted()||!p?.id||p.inactive===true)return;playerId=p.id;playerHand=window.DZ_MOVEMENT_SCREENING?.effectiveHand(p)||'';$('dz-wb-player').textContent=p.name||'Player';root.hidden=false;tab.style.display='';}
function paintFindings(){
 suggestList.replaceChildren();addAll.disabled=!findings.some(f=>!promptSelected(prompt.value,f));
 for(const area of ['Strength','Mobility']){
  const items=findings.filter(f=>f.area===area);if(!items.length)continue;
  suggestList.append(node('h4','dz-wb-suggest-group',area+' findings'));
  for(const f of items){
   const row=node('div','dz-wb-suggest-row');row.dataset.priority=String(f.score);
   const details=node('div');details.append(node('strong','',f.title),node('p','',f.detail+' · '+f.date));
   const selected=promptSelected(prompt.value,f);
   const button=node('button','cloud-button secondary',selected?'Added ✓':'+ Add');button.type='button';
   button.setAttribute('aria-label',(selected?'Remove ':'Add ')+f.title);button.setAttribute('aria-pressed',String(selected));
   button.addEventListener('click',()=>{if(!active())return;prompt.value=selected?removePrompt(prompt.value,f):addPrompts(prompt.value,[f]);clearOutput();paintFindings();});
   row.append(details,button);suggestList.append(row);
  }
 }
}
async function open(id){
 if(!active()||id!==playerId||!window.DZ_SESSIONS_DB)return;
 const token=++generation;findings=[];paintFindings();suggestStatus.textContent='Loading latest saved screening findings…';
 const current=()=>active()&&id===playerId&&token===generation;
 try{
  const grading=window.DZ_MOVEMENT_SCREENING,strength=window.DZ_WORKLOAD_STRENGTH;
  if(!grading||!strength)throw Error('Screening tools unavailable');
  const ref=window.DZ_SESSIONS_DB.collection('players').doc(id);
  const [ms,ws]=await Promise.all([ref.collection('movementScreens').get({source:'server'}),ref.collection('strengthScreens').get({source:'server'})]);
  if(!current())return;
  const m=[],w=[];ms.forEach(doc=>{const d=doc.data();if(!grading.validRecord(d,doc.id))throw Error('Invalid movement screen');m.push(d);});ws.forEach(doc=>{const d=doc.data();if(!strength.validRecord(d,doc.id))throw Error('Invalid strength screen');w.push(d);});
  const date=new Date(),today=[date.getFullYear(),String(date.getMonth()+1).padStart(2,'0'),String(date.getDate()).padStart(2,'0')].join('-');
  findings=suggestionsFrom(m,w,playerHand,grading,strength,today);
  suggestStatus.textContent=(findings.length?findings.length+' findings · Red = priority review; yellow = limited or declining. Dates show the latest measured result for each metric.':'No below-target findings in the available saved tests. Untested and pain-marked metrics are not graded.')+(!playerHand?' Set pitching handedness to enable throwing-arm strength suggestions.':'');
  paintFindings();
 }catch{if(current()){findings=[];paintFindings();suggestStatus.textContent='Unable to load saved screenings. Reopen Workout Builder to retry, or enter a prompt manually.';}}
}
addAll.addEventListener('click',()=>{if(!active())return;prompt.value=addPrompts(prompt.value,findings);clearOutput();paintFindings();});
$('dz-wb-clear').addEventListener('click',()=>{if(!active())return;prompt.value='';clearOutput();paintFindings();});
prompt.addEventListener('input',()=>{if(active())paintFindings();});
function render(p){
 const section=node('section','dz-wb-plan');
 section.append(node('h3','','Recommended workout'),node('p','dz-screening-help',(p.location==='gym'?'Gym workout':'At-home workout')+' · '+p.target+' min target · ~'+p.estimated+' min exercise budget including warm-up and rests'));
 section.append(node('h4','','Warm-up'),node('p','dz-screening-help',(p.target===15?2:4)+' min easy movement, as appropriate.'));
 for(const [i,g] of p.groups.entries()){
  section.append(node('h4','',String(i+1).padStart(2,'0')+' — '+g.title));
  for(const e of g.exercises){const row=node('div','dz-wb-exercise'),details=node('div');details.append(node('strong','',e.name),node('p','',e.cue));row.append(details,node('span','dz-wb-dose',e.dose));section.append(row);}
 }
 if(p.omitted?.length)section.append(node('p','dz-screening-help','Some matching goals did not fit the selected duration. Choose a longer session or narrow the prompt.'));
 section.append(node('p','dz-screening-help','Draft for coach/PT review. Follow the athlete’s approved restrictions, use tolerable resistance and adjust volume/rest as needed. Stop or modify movements that worsen symptoms.'));
 out.replaceChildren(section);copy.hidden=false;
}
form.addEventListener('submit',e=>{
 e.preventDefault();if(!active())return;
 clearOutput();
 const loc=form.querySelector('input[name="dz-wb-location"]:checked')?.value;
 try{
  if(!prompt.value.trim()){status.textContent='Enter coaching observations first.';return;}
  const next=buildPlan(prompt.value,loc,Number(duration.value));
  if(next.unmatched){status.textContent='No matching exercise category in the built-in library. Specify a body region or training goal.';return;}
  plan=next;render(next);status.textContent='Workout generated. Review before assigning.';
 }catch(err){status.textContent='Unable to generate a workout: '+err.message;}
});
form.addEventListener('input',()=>{if(active()&&plan)clearOutput();});
copy.addEventListener('click',async()=>{
 if(!active()||!plan)return;const id=playerId;
 try{await navigator.clipboard.writeText(formatPlan(plan));if(active()&&playerId===id)status.textContent='Workout copied.';}
 catch{if(active()&&playerId===id)status.textContent='Clipboard unavailable. Select and copy the workout text.';}
});
window.DZ_WORKOUT_BUILDER_RESET=reset;
window.DZ_WORKOUT_BUILDER_ON_PLAYER=onPlayer;
window.DZ_WORKOUT_BUILDER_OPEN=open;
reset();
})();