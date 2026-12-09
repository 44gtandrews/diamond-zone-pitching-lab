/* Private movement-screening prototype. Versioned row order is permanent:
 * example-v1 = Shoulder 1–3, T-Spine 4–6, Hips 7–9.
 * standard-v2 = MS.xlsx (2026-11-30), bilateral measurements ordered L/R.
 * standard-v3 = 17 mobility tests (66 points), grip force and throwing-hand-specific ER.
 * standard-v4 = throwing-side upper-limb mobility, bilateral trunk/hips, 46 points.
 * Never reinterpret saved scores under a future template.
 */
(function(){
'use strict';
const TEMPLATE_ID='example-v1';
const GROUPS=[{name:'Shoulder',start:0},{name:'T-Spine',start:3},{name:'Hips',start:6}];
const ROW_COUNT=9;
const STANDARD_ID='standard-v2';
const CURRENT_ID='standard-v3';
const NEW_ID='standard-v4';
const isStandard=id=>[STANDARD_ID,CURRENT_ID,NEW_ID].includes(id);
const hasGrip=id=>id===CURRENT_ID||id===NEW_ID;
const normalizeHand=v=>['R','Right','right','r','RHP'].includes(v)?'R':['L','Left','left','l','LHP'].includes(v)?'L':'';
const effectiveHand=p=>normalizeHand(p?.screeningHand)||normalizeHand(p?.throwingHand);
const PRE_SCREEN=['Pain now or with recent throwing?','Unusual fatigue / not recovered?','Recent injury / active restriction?'];
const STRENGTH=['Shoulder IR — arm at side','Shoulder ER — arm at side','Scaption — thumb up (90°)','Middle trap — prone T (optional)','Lower trap — prone Y (optional)'];
const FORCE_UNITS=['','N','kgf','lbf'];
// Proposed DZ coaching rubric: reference targets, not validated injury/clearance thresholds.
const GUIDE={
  "90/90 shoulder IR": "2: ≥40° with stable scapula and no concerning loss of total rotational arc. 1: 30–<40° or restricted versus baseline; consider throwing adaptation. 0: <30° or marked restriction after clinician review. Do not force symmetry; assess IR + ER together. These are provisional coaching targets.",
  "90/90 shoulder ER": "2: ≥90° controlled, pain-free, stable scapula. 1: 75–<90° or mild compensation. 0: <75° or marked restriction. More ER is not necessarily better; compare total arc, control and athlete baseline.",
  "Horizontal adduction": "Supine, shoulder at 90° flexion, stabilize scapula; measure across body from vertical. 2: ≥15° without scapular movement; 1: 0–<15°; 0: unable to reach vertical. Compare sides and baseline; technique affects the angle.",
  "Overhead flexion": "2: ≥170° with ribs down; 1: 150–<170° or mild rib flare; 0: <150° or major compensation. Stop before lumbar extension substitutes for shoulder motion.",
  "Elbow extension deficit": "From straight (0°), measure degrees short of extension. 2: ≤5° deficit; 1: >5–10°; 0: >10°. Do not force hyperextension. Consider established throwing-arm baseline.",
  "Forearm pronation": "Elbow at side, 90° flexed, start thumb up. 2: ≥75°; 1: 60–<75°; 0: <60°. No shoulder rotation.",
  "Forearm supination": "Elbow at side, 90° flexed, start thumb up. 2: ≥80°; 1: 65–<80°; 0: <65°. No shoulder rotation.",
  "Seated trunk rotation": "Sit with hips/knees at 90°, bar across front of chest, pelvis fixed. 2: ≥45°; 1: 30–<45°; 0: <30°. Measure relative to neutral without leaning.",
  "Seated thoracic extension (single score)": "2: smooth visible upper/mid-back extension with pelvis and ribs controlled. 1: limited motion or mild lumbar compensation corrected by cue. 0: minimal/no thoracic motion or major persistent compensation.",
  "Seated lateral flexion": "2: clear controlled side bend without rotation or pelvic lift. 1: noticeably reduced motion or mild correctable compensation. 0: minimal motion or major persistent compensation. Compare sides; use same setup each time.",
  "Wall angels (5 reps)": "2: 5 controlled reps, ribs down, no shoulder shrug or major loss of contact. 1: completes 5 with mild correctable compensation or reduced range. 0: cannot complete 5 with controlled motion or major persistent compensation. Do not force wall contact.",
  "Seated hip IR": "Hip and knee at 90°, pelvis still. 2: ≥30°; 1: 20–<30°; 0: <20°. Consider individual hip anatomy and side differences; never force end range.",
  "Seated hip ER": "Hip and knee at 90°, pelvis still. 2: ≥40°; 1: 25–<40°; 0: <25°. Do not substitute pelvic rotation.",
  "Prone hip extension": "Knee straight, pelvis stabilized. 2: ≥15°; 1: 5–<15°; 0: <5° or major lumbar extension. Avoid anterior pelvic tilt.",
  "Supine hip flexion": "Knee bent, opposite leg stays down, stop before pelvis rolls. 2: ≥120°; 1: 100–<120°; 0: <100°. Do not force end range.",
  "Side lunge (3 reps/side)": "2: all 3 reps controlled, loaded heel stays down, knee tracks over foot, pelvis/trunk controlled. 1: completes with mild correctable compensation or reduced depth. 0: cannot complete safely without major compensation or balance loss.",
  "Knee-to-wall dorsiflexion": "Measure toe-to-wall distance at maximum heel-down knee contact, knee over toes. 2: ≥10 cm; 1: 5–<10 cm; 0: <5 cm. Record both sides with identical setup.",
  "Single-leg squat (3 reps/side)": "2: 3 controlled reps to agreed shallow depth (~45° knee flexion), heel down, knee tracks over foot, pelvis level and trunk controlled. 1: 3 reps with mild correctable deviation or reduced depth. 0: unable to complete safely at agreed depth or major persistent deviation/balance loss.",
  "Pain now or with recent throwing?": "No: continue only if otherwise appropriate. Yes: flag, stop painful testing and obtain qualified clinical guidance before proceeding.",
  "Unusual fatigue / not recovered?": "No: proceed if otherwise appropriate. Yes: consider postponing or modifying testing; fatigued results may not represent baseline.",
  "Recent injury / active restriction?": "No: proceed if otherwise appropriate. Yes: confirm restrictions and clearance with the appropriate clinician before testing.",
  "Shoulder IR — arm at side": "Raw force only. Same arm position, device placement, lever arm and unit on both sides and each reassessment. Compare to individual baseline and body mass; no universal youth pass cutoff.",
  "Shoulder ER — arm at side": "Raw force only. Standardize position and wrist placement; compare to same-side IR and baseline. ER/IR ratio is descriptive, not a clearance threshold.",
  "Scaption — thumb up (90°)": "Raw force only. Standardize scaption angle and lever arm, use the same unit and compare longitudinally; no universal youth pass cutoff.",
  "Middle trap — prone T (optional)": "Raw force only. Standardize prone T arm angle, wrist position and trunk control. Compare to baseline; no universal youth pass cutoff.",
  "Lower trap — prone Y (optional)": "Raw force only. Standardize prone Y angle, wrist position and trunk control. Compare to baseline; no universal youth pass cutoff."
};
const guideFor=name=>Object.prototype.hasOwnProperty.call(GUIDE,name)?GUIDE[name]:null;
const INSTRUCTIONS={
 '90/90 shoulder IR':'Lie supine with shoulder and elbow at 90°. Stabilize the shoulder blade; rotate the forearm toward the feet to the controlled endpoint and measure from vertical.',
 '90/90 shoulder ER':'Use the same supine 90/90 setup. Rotate the forearm toward the head while keeping the scapula and upper arm still. Measure from vertical; never force range.',
 'Horizontal adduction':'Lie supine with shoulder flexed 90°. Stabilize the scapula and bring the upper arm across the chest without trunk rotation.',
 'Overhead flexion':'Lie supine with knees bent and ribs down. Raise the straight arm overhead, stopping before the back arches. Measure the shoulder angle.',
 'Elbow extension deficit':'Support the upper arm and straighten the elbow comfortably. Measure degrees remaining before full extension (0°); do not force hyperextension.',
 'Forearm pronation':'Sit with elbow tucked and bent 90°, thumb up. Turn the palm down without rotating the upper arm; measure from neutral.',
 'Forearm supination':'Use the same seated setup. Turn the palm up without rotating the shoulder; measure from neutral.',
 'Seated trunk rotation':'Sit upright with hips and knees at 90°, feet supported and arms across chest. Rotate each way without moving the pelvis; measure from neutral.',
 'Seated thoracic extension (single score)':'Sit tall with arms across chest. Extend through the upper back without arching the lower back or flaring ribs. Observe quality.',
 'Seated lateral flexion':'Sit tall, feet supported. Bend the trunk each way without twisting or lifting a hip. Observe range and control.',
 'Wall angels (5 reps)':'Stand against a wall, ribs down. Slide arms from a goalpost shape upward and back five times; do not force wall contact or arch the back.',
 'Seated hip IR':'Sit with hips and knees at 90°. Keep thigh and pelvis still, move foot outward, and measure shin angle from vertical.',
 'Seated hip ER':'Use the same seated setup. Move foot inward without shifting thigh or pelvis; measure shin angle from vertical.',
 'Prone hip extension':'Lie face down, knee straight. Lift thigh slightly with pelvis down and lower back still; measure extension from neutral.',
 'Supine hip flexion':'Lie on the back. Bring one bent knee toward the chest while keeping the opposite leg down; stop before the pelvis rolls.',
 'Side lunge (3 reps/side)':'Step sideways, sit hips back over loaded leg and keep heel down. Return to center; perform three controlled reps per side.',
 'Knee-to-wall dorsiflexion':'Face a wall, foot flat. Move knee toward wall over toes without heel lift; measure farthest toe-to-wall distance allowing contact.',
 'Single-leg squat (3 reps/side)':'Stand on one leg and perform three shallow controlled squats, heel down, pelvis level and knee tracking over foot.',
 'Shoulder IR — arm at side':'Elbow tucked at 90° with towel at side. Secure the dynamometer at wrist; build force inward without torso or elbow movement.',
 'Shoulder ER — arm at side':'Use the same elbow-at-side setup and wrist placement. Build force outward without turning torso or lifting elbow.',
 'Scaption — thumb up (90°)':'Raise arm in scapular plane, thumb up, to 90°. Apply resistance at the standardized wrist location; avoid shrugging or leaning.',
 'Middle trap — prone T (optional)':'Lie prone, arm out at 90°, thumb up. Resist downward force at the standardized wrist location; keep trunk still.',
 'Lower trap — prone Y (optional)':'Lie prone, arm angled overhead around 120–135°, thumb up. Resist downward force without arching or shrugging.',
 'Grip strength (lbs)':'Sit with elbow bent 90° and wrist neutral. Use the same handgrip dynamometer setting and squeeze with consistent technique. Record pounds.',
 'Throwing-arm ER / IR ratio':'Calculated from same-side ER force divided by IR force using matching units. No separate physical test.'
};
const instructionFor=name=>Object.hasOwn(INSTRUCTIONS,name)?INSTRUCTIONS[name]:null;
const sourceGroups=[
 {name:'Shoulder / Scapula',tests:['90/90 shoulder IR','90/90 shoulder ER','Horizontal adduction','Overhead flexion']},
 {name:'Elbow / Forearm',tests:['Elbow extension deficit','Forearm pronation','Forearm supination']},
 {name:'Thoracic Spine',tests:['Seated trunk rotation','Seated thoracic extension (single score)','Seated lateral flexion','Wall angels (5 reps)']},
 {name:'Hips / Pelvis',tests:['Seated hip IR','Seated hip ER','Prone hip extension','Supine hip flexion','Side lunge (3 reps/side)']},
 {name:'Ankle / Foot',tests:['Knee-to-wall dorsiflexion']},
 {name:'Lumbopelvic Control',tests:['Single-leg squat (3 reps/side)']}
];
let standardCount=0;
const STANDARD_GROUPS=sourceGroups.map(g=>{
 const start=standardCount;
 const tests=g.tests.map(name=>{
  const count=name==='Seated thoracic extension (single score)'?1:2;
  const test={name,start:standardCount,count};standardCount+=count;return test;
 });
 return {name:g.name,start,count:standardCount-start,tests};
});
const STANDARD_COUNT=standardCount;
// V3 removes horizontal adduction while preserving all V2 slot meanings.
let currentCount=0;
const CURRENT_GROUPS=sourceGroups.map(g=>{const start=currentCount;const tests=g.tests.filter(name=>name!=='Horizontal adduction').map(name=>{const count=name==='Seated thoracic extension (single score)'?1:2;const t={name,start:currentCount,count};currentCount+=count;return t;});return {name:g.name,start,count:currentCount-start,tests};});
const CURRENT_COUNT=currentCount;
// V4: throwing-side upper limb, bilateral trunk/hip movement, no ankle or squat.
let newCount=0;
const NEW_GROUPS=sourceGroups.slice(0,4).map((g,i)=>{const start=newCount;
 const tests=g.tests.filter(name=>name!=='Horizontal adduction').map(name=>{
  const dominant=i<2,count=dominant||name==='Seated thoracic extension (single score)'?1:2;
  const t={name,start:newCount,count,dominant};newCount+=count;return t;
 });return {name:g.name,start,count:newCount-start,tests};
});
const NEW_COUNT=newCount;
const CURRENT_STRENGTH=[...STRENGTH,'Grip strength'];
// Numeric targets are provisional coaching suggestions, not medical clearance.
const ROM_RUBRIC={
 '90/90 shoulder IR':{pass:40,limited:30,min:0,max:360,unit:'°'},
 '90/90 shoulder ER':{pass:90,limited:75,min:0,max:360,unit:'°'},
 'Horizontal adduction':{pass:15,limited:0,min:-90,max:90,unit:'°'},
 'Overhead flexion':{pass:170,limited:150,min:0,max:360,unit:'°'},
 'Elbow extension deficit':{pass:5,limited:10,min:0,max:360,unit:'°',lowerBetter:true},
 'Forearm pronation':{pass:75,limited:60,min:0,max:360,unit:'°'},
 'Forearm supination':{pass:80,limited:65,min:0,max:360,unit:'°'},
 'Seated trunk rotation':{pass:45,limited:30,min:0,max:360,unit:'°'},
 'Prone hip extension':{pass:15,limited:5,min:0,max:90,unit:'°'},
 'Seated hip IR':{pass:30,limited:20,min:0,max:90,unit:'°'},
 'Seated hip ER':{pass:40,limited:25,min:0,max:90,unit:'°'},
 'Supine hip flexion':{pass:120,limited:100,min:0,max:360,unit:'°'},
 'Knee-to-wall dorsiflexion':{pass:10,limited:5,min:0,max:50,unit:'cm'}
};
const measurementRubric=(name,id=STANDARD_ID,side='',hand='')=>{
 if(name==='90/90 shoulder ER'&&hasGrip(id)){if(!hand)return {...ROM_RUBRIC[name],manualOnly:true};if(side===hand)return {...ROM_RUBRIC[name],pass:100,limited:90};}
 return Object.prototype.hasOwnProperty.call(ROM_RUBRIC,name)?ROM_RUBRIC[name]:null;
};
const MEASUREMENT_SLOTS=STANDARD_GROUPS.flatMap(g=>g.tests.flatMap(t=>Array(t.count).fill(measurementRubric(t.name))));
const CURRENT_SLOTS=CURRENT_GROUPS.flatMap(g=>g.tests.flatMap(t=>Array(t.count).fill(measurementRubric(t.name))));
const NEW_SLOTS=NEW_GROUPS.flatMap(g=>g.tests.flatMap(t=>Array(t.count).fill(measurementRubric(t.name))));
const measurementSlots=id=>id===NEW_ID?NEW_SLOTS:id===CURRENT_ID?CURRENT_SLOTS:MEASUREMENT_SLOTS;
function validMeasurement(value,rubric){
 return value===null||!!rubric&&typeof value==='number'&&Number.isFinite(value)&&value>=rubric.min&&value<=rubric.max&&Number(value.toFixed(2))===value;
}
function suggestedScore(value,rubric){
 if(value===null||!rubric||rubric.manualOnly||!validMeasurement(value,rubric))return null;
 return rubric.lowerBetter?(value<=rubric.pass?2:value<=rubric.limited?1:0):(value>=rubric.pass?2:value>=rubric.limited?1:0);
}
function validMeasurements(values,id=STANDARD_ID){
 const slots=measurementSlots(id);return Array.isArray(values)&&values.length===slots.length&&slots.every((r,i)=>validMeasurement(values[i],r));
}
// Compact bounded decimal encoding avoids Firestore's 1000-expression rule limit.
// Blank slots are empty tokens; the decoded values are numbers or null.
function encodeMeasurements(values,id=STANDARD_ID){
 if(!validMeasurements(values,id))throw Error('Invalid measurement values');
 return values.map(v=>v===null?'':String(v)).join(',');
}
function decodeMeasurements(raw,id=STANDARD_ID){
 if(typeof raw!=='string'||raw.length>300)return null;
 const tokens=raw.split(',');
 if(tokens.length!==measurementSlots(id).length||tokens.some(v=>v!==''&&!/^-?(?:0|[1-9][0-9]*)(?:[.][0-9]{1,2})?$/.test(v)))return null;
 const values=tokens.map(v=>v===''?null:Number(v));
 return validMeasurements(values,id)?values:null;
}
// Preserve an intentional manual override on later measurement edits, including pain.
// Entering the first measurement defaults to the numeric score unless pain was marked.
function scoreAfterMeasurement(oldValue,oldScore,newValue,rubric){
 if(oldScore==='P')return 'P';
 if(oldValue!==null&&oldScore!==suggestedScore(oldValue,rubric))return oldScore;
 return suggestedScore(newValue,rubric);
}
const legacyGroups=GROUPS.map(g=>({...g,count:3,tests:[0,1,2].map(i=>({name:'Example '+(g.start+i+1),start:g.start+i,count:1}))}));
const templateGroups=id=>id===NEW_ID?NEW_GROUPS:id===CURRENT_ID?CURRENT_GROUPS:id===STANDARD_ID?STANDARD_GROUPS:legacyGroups;
const scoreCount=id=>id===NEW_ID?NEW_COUNT:id===CURRENT_ID?CURRENT_COUNT:id===STANDARD_ID?STANDARD_COUNT:ROW_COUNT;
const documentId=(date,id)=>isStandard(id)?id+'_'+date:date;
const validPreScreen=values=>Array.isArray(values)&&values.length===3&&values.every(v=>v===null||v==='yes'||v==='no');
const validForce=value=>value===null||(typeof value==='number'&&Number.isFinite(value)&&value>=0&&value<=10000);
const validStrength=(values,unit)=>Array.isArray(values)&&values.length===10&&values.every(validForce)&&FORCE_UNITS.includes(unit)&&(unit!==''||values.every(v=>v===null));
// Provisional coaching bands, not age norms, diagnosis or clearance. Reference is a prior same-side, same-exercise reading in lbf.
const STRENGTH_KEYS=['ir','er','scaption','t','y','grip'];
const STRENGTH_MAX=14;
const strengthFactors={lbf:1,N:1/4.4482216152605,kgf:9.80665/4.4482216152605};
const toLbf=(v,u)=>typeof v==='number'&&validForce(v)&&Object.hasOwn(strengthFactors,u)?v*strengthFactors[u]:null;
function forceFor(d,key,hand){
 const side=normalizeHand(hand)==='R'?1:normalizeHand(hand)==='L'?0:-1;if(side<0)return null;
 if(key==='grip')return toLbf(d.grip?.[side],d.gripUnit);
 if(Array.isArray(d.values)){const i=['er','ir','scaption','lateral','t','y'].indexOf(key);return i<0?null:toLbf(d.values[i*2+side],d.unit);}
 const i=['ir','er','scaption','t','y'].indexOf(key);return i<0?null:toLbf(d.strength?.[i*2+side],d.forceUnit);
}
function referenceFor(date,hand,mobility,workload,keys=STRENGTH_KEYS){
 const records=[...mobility.filter(d=>isStandard(d.templateId)),...workload].filter(d=>validDate(d.date)&&d.date<date).sort((a,b)=>a.date.localeCompare(b.date));
 return keys.map(key=>{for(let i=records.length-1;i>=0;i--){const v=forceFor(records[i],key,hand);if(v!==null&&v>0)return Math.round(v*100)/100||null;}return null;});
}
// Establish a fixed starting reference per exercise, using the earliest full
// movement-screen reading on or before the test date. If that exercise was
// never measured in a full screen, the first workload reading establishes it.
// Never use a future test. Sort ties deterministically by original template.
function initialReference(date,hand,mobility,workload,keys=STRENGTH_KEYS){
 const eligible=d=>validDate(d.date)&&d.date<=date;
 const ordered=records=>records.filter(eligible).slice().sort((a,b)=>a.date.localeCompare(b.date)||String(a.templateId||'').localeCompare(String(b.templateId||'')));
 const full=ordered(mobility.filter(d=>isStandard(d.templateId))),quick=ordered(workload);
 return keys.map(key=>{
  for(const d of [...full,...quick]){
   const v=forceFor(d,key,hand);
   if(v!==null&&v>0){const rounded=Math.round(v*100)/100;if(rounded>0)return rounded;}
  }
  return null;
 });
}
function baselineReport(d,hand,mobility,workload){
 const values=STRENGTH_KEYS.map(key=>forceFor(d,key,hand));
 const refs=initialReference(d.date,hand,mobility,workload);
 const grades=values.map((v,i)=>forceGrade(v,refs[i]));grades.push(balanceGrade(values[0],values[1]));
 return {grades,references:refs,...totals(grades.map(g=>g.score),0,7)};
}
function encodeReference(values){
 if(!Array.isArray(values)||values.length!==6||values.some(v=>v!==null&&(!Number.isFinite(v)||v<=0||v>25000||Number(v.toFixed(2))!==v)))throw Error('Invalid strength reference');
 return values.map(v=>v===null?'':String(v)).join(',');
}
function decodeReference(raw){
 if(typeof raw!=='string'||raw.length>60)return null;
 const tokens=raw.split(',');if(tokens.length!==6||tokens.some(v=>v!==''&&!/^(?:0|[1-9][0-9]{0,4})(?:[.][0-9]{1,2})?$/.test(v)))return null;
 const values=tokens.map(v=>v===''?null:Number(v));
 try{encodeReference(values);return values;}catch{return null;}
}
function forceGrade(value,baseline){
 if(value===null||baseline===null||!Number.isFinite(value)||!Number.isFinite(baseline)||baseline<=0)return {score:null,detail:value===null?'Not tested':'Baseline needed'};
 const ratio=value/baseline,change=(ratio-1)*100;
 return {score:ratio+1e-9>=.9?2:ratio+1e-9>=.8?1:0,detail:(change>=0?'+':'')+change.toFixed(1)+'% vs '+baseline.toFixed(1)+' lbf reference'};
}
function balanceGrade(ir,er){
 if(ir===null||er===null||!Number.isFinite(ir)||!Number.isFinite(er)||ir<=0)return {score:null,detail:'Both IR and ER needed'};
 const ratio=er/ir;return {score:ratio+1e-9>=.6?2:ratio+1e-9>=.5?1:0,detail:(ratio*100).toFixed(1)+'% ER/IR · coaching reference'};
}
function strengthReport(d){
 const ref=d.baselineReference||decodeReference(d.strengthReference)||Array(6).fill(null);
 const values=STRENGTH_KEYS.map(key=>forceFor(d,key,d.throwingHand));
 const grades=values.map((v,i)=>forceGrade(v,ref[i]));grades.push(balanceGrade(values[0],values[1]));
 return {grades,...totals(grades.map(g=>g.score),0,7)};
}
// Coaching suggestions use the existing longitudinal grades, not age norms.
const DRILLS={
 ir:{label:'Shoulder internal rotation',drills:[['Band IR at side','Elbow tucked at 90°; rotate inward against a light band without turning the torso.'],['IR isometric hold','Press inward against light fixed resistance with elbow tucked.']]},
 er:{label:'Shoulder external rotation',drills:[['Band ER at side','Elbow tucked at 90°; rotate outward against a light band without shrugging.'],['Side-lying ER','Lie on the opposite side, elbow bent at 90°; rotate a light weight upward without rolling back.']]},
 scaption:{label:'Scaption',drills:[['Thumb-up scaption raise','Raise light weights in the scapular plane to comfortable shoulder height, ribs down.'],['Wall slide','Slide forearms up a wall with gentle pressure; keep ribs down.']]},
 lateral:{label:'Lateral raise',drills:[['Light lateral raise','Lift arms sideways to comfortable height without shrugging or swinging.'],['Abduction isometric','Press upper arm gently sideways into a wall or pad without leaning.']]},
 t:{label:'Middle trapezius / prone T',drills:[['Prone T raise','Lie prone with arms in a T, thumbs up; lift gently without arching.'],['Chest-supported row','Pull elbows back with light load while keeping trunk supported.']]},
 y:{label:'Lower trapezius / prone Y',drills:[['Prone Y raise','Lie prone with arms in a Y, thumbs up; reach long and lift without shrugging.'],['Wall Y lift-off','Slide hands to a comfortable Y and lift slightly off wall without arching.']]},
 grip:{label:'Grip strength',drills:[['Farmer carry','Carry light dumbbells with neutral wrists, tall posture and controlled steps.'],['Soft ball squeeze','Squeeze a soft ball with wrist neutral, then fully relax.']]}
};
function hasScreenFlag(d){return !!d&&(!!d.preScreen?.includes('yes')||!!d.scores?.includes('P'));}
function strengthRecommendations(report,flagged=false,extra=[]){
 if(flagged)return {blocked:true,items:[],message:'Screening flag present. Review pain, fatigue or restrictions with staff; do not prescribe extra strength work until appropriate to proceed.'};
 const grades=report?.grades||[],items=[];
 const add=(key,g,reason)=>{if(!DRILLS[key]||!(g?.score===0||g?.score===1))return;const old=items.find(x=>x.key===key);if(old){old.score=Math.min(old.score,g.score);old.reasons.push(reason);return;}items.push({key,...DRILLS[key],score:g.score,reasons:[reason]});};
 STRENGTH_KEYS.forEach((key,i)=>add(key,grades[i],grades[i]?.detail||'Below baseline'));
 if(grades[6]?.score===0||grades[6]?.score===1)add('er',grades[6],'ER/IR balance: '+grades[6].detail+'; verify both readings and protocol');
 for(const entry of extra)add(entry.key,entry.grade,entry.grade?.detail||'Below baseline');
 items.sort((a,b)=>a.score-b.score);
 return {blocked:false,items,message:items.length?'Coach-selected drills for flagged metrics. Confirm a repeatable, recovered reading before increasing load.':grades.some(g=>g?.score!==null&&g?.score!==undefined)?'No weakness flagged by the available baseline grades. This does not establish age-level strength or injury readiness.':'Enter readings and establish a baseline to generate recommendations.'};
}
function assessmentTotal(d){
 const base=d.scores.slice();if(d.templateId===NEW_ID)base.push(...strengthReport(d).grades.map(g=>g.score));
 return totals(base,0,base.length);
}
const validGrip=(values,unit)=>Array.isArray(values)&&values.length===2&&values.every(validForce)&&FORCE_UNITS.includes(unit)&&(unit!==''||values.every(v=>v===null));
const choices=[[null,'— Not tested'],[2,'2 · Pass'],[1,'1 · Limited'],[0,'0 · Fail'],['P','P · Pain']];
const allowedRole=role=>role==='admin'||role==='pitching_coach';
const validScore=value=>value===null||value===0||value===1||value===2||value==='P';
function validDate(value){
 if(typeof value!=='string'||!/^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(value))return false;
 const d=new Date(value+'T12:00:00Z');
 return Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===value;
}
const validTitle=title=>typeof title==='string'&&title.length<=120;
const validScores=(scores,id=TEMPLATE_ID)=>Array.isArray(scores)&&scores.length===scoreCount(id)&&scores.every(validScore);
function blank(date,id=TEMPLATE_ID,hand=''){
 if(!validDate(date)||![TEMPLATE_ID,STANDARD_ID,CURRENT_ID,NEW_ID].includes(id))throw Error('Enter a valid screening date and template.');
 return {date,title:'',templateId:id,scores:Array(scoreCount(id)).fill(null),revision:0,
  ...(isStandard(id)?{preScreen:Array(3).fill(null),strength:Array(10).fill(null),forceUnit:id===NEW_ID?'lbf':'',measurements:Array(scoreCount(id)).fill(null)}:{}),
  ...(hasGrip(id)?{grip:[null,null],gripUnit:id===NEW_ID?'lbf':'',throwingHand:normalizeHand(hand)}:{}),
  ...(id===NEW_ID?{strengthReference:',,,,,'}:{})};
}
// Composite display bands are coaching targets, not clinical norms. Never round
// percentages before classifying, never treat incomplete tests as zero or clear pain.
function compositeBand(t){
 if(t?.pain)return 'pain';
 if(!t?.complete||!Number.isFinite(t.points)||!Number.isFinite(t.max)||t.max<=0||t.points<0||t.points>t.max)return 'partial';
 const pct=t.points/t.max;
 return pct>=.9?'pass':pct>=.8?'limited':pct>=.7?'below':'fail';
}
function totals(scores,start,count){
 const selected=scores.slice(start,start+count);
 const numeric=selected.filter(v=>v===0||v===1||v===2);
 return {points:numeric.reduce((a,b)=>a+b,0),max:2*count,scored:numeric.length,count,pain:selected.filter(v=>v==='P').length,complete:numeric.length===count};
}
function validRecord(d,id){
 return !!d&&[TEMPLATE_ID,STANDARD_ID,CURRENT_ID,NEW_ID].includes(d.templateId)&&validDate(d.date)&&id===documentId(d.date,d.templateId)
  &&validScores(d.scores,d.templateId)&&(!Object.prototype.hasOwnProperty.call(d,'title')||validTitle(d.title))&&Number.isInteger(d.revision)&&d.revision>=1
  &&(!isStandard(d.templateId)||validPreScreen(d.preScreen)&&validStrength(d.strength,d.forceUnit)&&(!Object.prototype.hasOwnProperty.call(d,'measurements')||decodeMeasurements(d.measurements,d.templateId)!==null))
  &&(!hasGrip(d.templateId)||validGrip(d.grip,d.gripUnit)&&(d.templateId===NEW_ID?['L','R']:['','L','R']).includes(d.throwingHand)&&decodeMeasurements(d.measurements,d.templateId)!==null)
  &&(d.templateId!==NEW_ID||decodeReference(d.strengthReference)!==null);
}
// Non-destructive history projection: old records stay in their original schema.
function projectHistoryRecord(d,profileHand,history=[],workload=[]){
 if(!isStandard(d.templateId)||!validRecord(d,documentId(d.date,d.templateId)))return null;
 if(d.templateId===NEW_ID)return {...d,baselineReference:initialReference(d.date,d.throwingHand,[...history,d],workload)};
 const recorded=normalizeHand(d.throwingHand),hand=recorded||normalizeHand(profileHand);
 const result=blank(d.date,NEW_ID,hand);
 result.title=d.title||'';result.revision=d.revision;result.preScreen=d.preScreen.slice();
 result.strength=d.strength.slice();result.forceUnit=d.forceUnit;
 if(hasGrip(d.templateId)){result.grip=d.grip.slice();result.gripUnit=d.gripUnit;}
 result.projectedFrom=d.templateId;result.handSource=recorded?'recorded':hand?'profile':'unknown';
 const oldTests=templateGroups(d.templateId).flatMap(g=>g.tests),oldMeasurements=decodeMeasurements(d.measurements,d.templateId)||Array(scoreCount(d.templateId)).fill(null);
 for(const test of NEW_GROUPS.flatMap(g=>g.tests)){
  const old=oldTests.find(t=>t.name===test.name);if(!old||test.dominant&&!hand)continue;
  for(let i=0;i<test.count;i++){
   const side=test.dominant?hand:test.count===2?(i?'R':'L'):'';
   const idx=old.start+(test.dominant?(hand==='R'?1:0):i),dest=test.start+i;
   const raw=oldMeasurements[idx],score=d.scores[idx],rubric=measurementRubric(test.name,NEW_ID,side,hand);
   const oldRubric=measurementRubric(test.name,d.templateId,side,recorded);
   result.measurements[dest]=validMeasurement(raw,rubric)?raw:null;
   // Keep pain/manual grades. Recalculate previously automatic grades using current thresholds.
   const automatic=raw!==null&&(score===null||score===suggestedScore(raw,oldRubric));
   result.scores[dest]=score==='P'?'P':automatic?suggestedScore(result.measurements[dest],rubric):score;
  }
 }
 result.measurements=encodeMeasurements(result.measurements,NEW_ID);
 result.strengthReference=encodeReference(referenceFor(d.date,hand,history,workload));
 result.baselineReference=initialReference(d.date,hand,[...history,d],workload);
 return result;
}
function unifiedHistory(history,profileHand,workload=[]){
 return history.map(d=>projectHistoryRecord(d,profileHand,history,workload)).filter(Boolean)
   .sort((a,b)=>a.date.localeCompare(b.date)||String(a.projectedFrom||NEW_ID).localeCompare(String(b.projectedFrom||NEW_ID)));
}
// Stable document identity is date + original template, including same-date historical records.
const historyKey=d=>documentId(d.date,d.projectedFrom||d.templateId);
function hydrateScreening(data){
 return {...data,title:data.title||'',scores:data.scores.slice(),
  ...(isStandard(data.templateId)?{strength:data.strength.slice(),preScreen:data.preScreen.slice(),measurements:decodeMeasurements(data.measurements,data.templateId)||Array(scoreCount(data.templateId)).fill(null)}:{}),
  ...(hasGrip(data.templateId)?{grip:data.grip.slice()}:{}),dirty:false,saving:false};
}
function screeningLibrary(history,hand,workload,admin){
 return (admin?history.filter(d=>isStandard(d.templateId)):unifiedHistory(history,hand,workload))
  .map(hydrateScreening).sort((a,b)=>b.date.localeCompare(a.date)||String(b.projectedFrom||b.templateId).localeCompare(String(a.projectedFrom||a.templateId)));
}
function libraryGroups(columns,search=''){
 const q=String(search).trim().toLowerCase();
 const groups=new Map();
 for(const c of [...columns].sort((a,b)=>b.date.localeCompare(a.date)||historyKey(b).localeCompare(historyKey(a)))){
  const text=[c.title||'Untitled screening',c.date,c.date.slice(0,7),c.projectedFrom||c.templateId].join(' ').toLowerCase();
  if(q&&!text.includes(q))continue;
  const year=c.date.slice(0,4);
  if(!groups.has(year))groups.set(year,[]);
  groups.get(year).push(c);
 }
 return [...groups].map(([year,items])=>({year,items}));
}
function screeningPayload(col,email,timestamp){
 return {date:col.date,title:col.title.trim(),templateId:col.templateId,scores:col.scores.slice(),revision:col.revision+1,
    ...(isStandard(col.templateId)?{preScreen:col.preScreen.slice(),strength:col.strength.slice(),forceUnit:col.forceUnit,measurements:encodeMeasurements(col.measurements,col.templateId)}:{}),
    ...(hasGrip(col.templateId)?{grip:col.grip.slice(),gripUnit:col.gripUnit,throwingHand:col.throwingHand}:{}),
    ...(col.templateId===NEW_ID?{strengthReference:col.strengthReference}:{}),
    updatedBy:email.toLowerCase(),updatedAt:timestamp};
}
const api={compositeBand,historyKey,hydrateScreening,screeningLibrary,libraryGroups,screeningPayload,instructionFor,hasScreenFlag,strengthRecommendations,initialReference,baselineReport,projectHistoryRecord,unifiedHistory,STRENGTH_KEYS,STRENGTH_MAX,forceFor,referenceFor,encodeReference,decodeReference,forceGrade,balanceGrade,strengthReport,assessmentTotal,NEW_ID,NEW_GROUPS,NEW_COUNT,NEW_SLOTS,hasGrip,effectiveHand,CURRENT_ID,CURRENT_GROUPS,CURRENT_COUNT,CURRENT_STRENGTH,CURRENT_SLOTS,isStandard,templateGroups,scoreCount,normalizeHand,validGrip,encodeMeasurements,decodeMeasurements,measurementRubric,MEASUREMENT_SLOTS,validMeasurement,validMeasurements,suggestedScore,scoreAfterMeasurement,guideFor,TEMPLATE_ID,GROUPS,ROW_COUNT,STANDARD_ID,STANDARD_GROUPS,STANDARD_COUNT,PRE_SCREEN,STRENGTH,FORCE_UNITS,documentId,validPreScreen,validForce,validStrength,allowedRole,validScore,validDate,validTitle,validScores,blank,totals,validRecord};
if(typeof module!=='undefined'&&module.exports)module.exports=api;
if(typeof window==='undefined'||typeof document==='undefined')return;
window.DZ_MOVEMENT_SCREENING=api;
const $=id=>document.getElementById(id);
const root=$('dz-screening');
if(!root)return;
const list=$('dz-screening-matrix'),status=$('dz-screening-status'),dateInput=$('dz-screening-date'),addButton=$('dz-screening-add');
const permitted=()=>window.DZ_AUTHORIZED===true&&allowedRole(window.DZ_ROLE)&&!!window.DZ_SESSIONS_DB;
const admin=()=>permitted()&&window.DZ_ROLE==='admin';
const library=$('dz-screening-library-list'),search=$('dz-screening-search'),compare=$('dz-screening-compare'),folderSummary=$('dz-screening-library-summary'),selectionInfo=$('dz-screening-selection'),bottomSave=$('dz-screening-save-selected');
let state={id:null,loaded:false,loading:false,columns:[],history:[],workload:[],templateId:NEW_ID,hand:'',selected:'',compare:false,generation:0};
function localDate(){
 const d=new Date();
 return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
}
function node(tag,cls,text){
 const el=document.createElement(tag);
 if(cls)el.className=cls;
 if(text!==undefined)el.textContent=text;
 return el;
}
function infoControl(name,instruction,guide){
 const info=node('details','dz-screening-key dz-screening-info');
 const summary=node('summary','','i');summary.setAttribute('aria-label','Instructions for '+name);summary.title='How to perform '+name;
 info.append(summary);
 const content=node('div','dz-screening-info-content');
 if(instruction)content.append(node('strong','','How to test'),node('p','',instruction));
 if(guide)content.append(node('strong','','Scoring / notes'),node('p','',guide));
 info.append(content);return info;
}
function paintRecommendations(el,result){
 el.replaceChildren(node('p','dz-strength-rec-note',result.message));
 for(const item of result.items){
  const card=node('div','dz-strength-rec-item');card.dataset.priority=String(item.score);
  card.append(node('strong','',item.label+' · '+(item.score===0?'Priority review':'Monitor / develop')),node('p','',item.reasons.join(' · ')));
  for(const [name,cue] of item.drills){const d=node('details','dz-strength-rec-drill');d.append(node('summary','',name),node('p','',cue));card.append(d);}
  el.append(card);
 }
 if(result.items.length)el.append(node('p','dz-strength-rec-note','Use light, supervised, pain-free resistance; start with controlled technique (1–2 sets of 8–12 reps where appropriate). Adjust to throwing workload and recovery. Holds/carries use short, comfortable bouts. Coaching suggestions, not rehabilitation or clearance.'));
}
window.DZ_STRENGTH_RECOMMENDATION_RENDER=paintRecommendations;
window.DZ_SCREENING_INFO_CONTROL=infoControl;
function message(text,error=false){status.textContent=text;status.classList.toggle('dz-screening-error',error);}
function revealColumn(date){
 const field=Array.from(list.querySelectorAll('.dz-screening-title')).find(el=>el.dataset.date===date&&!el.disabled);
 if(field){field.scrollIntoView({block:'nearest',inline:'center'});field.focus({preventScroll:true});}
}
function reset(){
 state={id:null,loaded:false,loading:false,columns:[],history:[],workload:[],templateId:NEW_ID,hand:'',selected:'',compare:false,generation:state.generation+1};
 root.hidden=true;list.replaceChildren();library.replaceChildren();search.value='';compare.checked=false;compare.disabled=true;bottomSave.hidden=true;selectionInfo.textContent='';folderSummary.textContent='Saved screenings';message('');
 addButton.disabled=true;dateInput.value=localDate();
}
function onPlayer(player){
 reset();
 if(!permitted()||!player||player.inactive===true)return;
 state.id=player.id;state.hand=effectiveHand(player);root.hidden=false;
 message('Open this tab to load private screening history.');
}
function current(id,gen){return permitted()&&state.id===id&&state.generation===gen;}
function ref(id){return window.DZ_SESSIONS_DB.collection('players').doc(id).collection('movementScreens');}
function applyColor(select,score){select.dataset.score=score===null?'blank':String(score);}
function formatTotal(t){
 if(!t.scored&&!t.pain)return '—';
 const base=t.points+' / '+t.max;
 return t.complete?base:base+' · '+t.scored+'/'+t.count+' scored'+(t.pain?' · '+t.pain+' pain':'');
}
function paintTotal(el,t,gradedOnly=false){
 const main=node('strong','dz-screening-total-points',!t.scored&&!t.pain?'—':t.points+' / '+(gradedOnly&&!t.complete?2*t.scored:t.max));
 const detail=node('span','dz-screening-total-detail',t.complete?'All '+t.count+' scored':t.scored+'/'+t.count+' scored'+(t.pain?' · '+t.pain+' pain':''));
 el.replaceChildren(main,detail);
 el.dataset.total=compositeBand(t);
 el.title=t.complete?'All tests scored':'Incomplete: blank and pain tests are not counted as failures';
}
function newAssessment(date){const col=blank(date,NEW_ID,state.hand);col.strengthReference=encodeReference(referenceFor(date,state.hand,state.history,state.workload));col.baselineReference=initialReference(date,state.hand,state.history,state.workload);return {...col,dirty:false,saving:false};}
function selectedColumn(){return state.columns.find(c=>historyKey(c)===state.selected);}
function paintLibrary(){
 library.replaceChildren();
 const savedCount=state.columns.filter(c=>c.revision>0).length;
 const draftCount=state.columns.length-savedCount;
 folderSummary.textContent='Screening library · '+savedCount+' saved'+(draftCount?' · '+draftCount+' draft'+(draftCount===1?'':'s'):'');
 compare.disabled=!state.loaded||savedCount<2||state.columns.some(c=>c.saving);compare.checked=state.compare;
 const groups=libraryGroups(state.columns,search.value);
 if(!groups.length){library.append(node('p','dz-screening-help',state.columns.length?'No matching screenings.':'No saved screenings yet.'));return;}
 for(const [index,group] of groups.entries()){
  const folder=node('details','dz-screening-folder');
  folder.open=index===0||group.items.some(c=>historyKey(c)===state.selected)||!!search.value.trim();
  folder.append(node('summary','',group.year+' · '+group.items.length+' assessment'+(group.items.length===1?'':'s')));
  for(const col of group.items){
   const key=historyKey(col),button=node('button','dz-screening-library-item');
   button.type='button';button.disabled=col.saving||state.columns.some(c=>c.saving);
   button.setAttribute('aria-pressed',String(!state.compare&&state.selected===key));
   const details=node('span','dz-screening-library-title',col.title||'Untitled screening');
   const meta=node('span','dz-screening-library-meta',col.date+' · '+(col.dirty?'Unsaved changes':col.revision?'Saved':'Draft')+(col.projectedFrom?' · Converted view':col.templateId!==NEW_ID?' · Original '+col.templateId:''));
   button.append(details,meta);
   button.addEventListener('click',()=>{if(!permitted()||state.columns.some(c=>c.saving))return;state.compare=false;state.selected=key;render();message(col.projectedFrom?'Historical comparison view. Ask an admin to edit the original.':col.revision?'Opened saved screening. Make corrections and save to the original date.':'Opened draft. Save when ready.');});
   folder.append(button);
  }
  library.append(folder);
 }
}
function render(){
 if(!permitted()||!state.id){reset();return;}
 list.replaceChildren();
 if(!selectedColumn()&&state.columns.length)state.selected=historyKey(state.columns.slice().sort((a,b)=>b.date.localeCompare(a.date))[0]);
 const selected=selectedColumn();
 const comparing=state.compare;
 const columns=comparing?unifiedHistory(state.history,state.hand,state.workload).map(hydrateScreening):selected?[selected]:[];
 state.templateId=comparing?NEW_ID:(selected?.templateId||NEW_ID);
 const standard=isStandard(state.templateId),modern=hasGrip(state.templateId),simplified=state.templateId===NEW_ID;
 addButton.disabled=!state.loaded||!state.hand||state.columns.some(c=>c.saving);dateInput.disabled=!state.hand||state.columns.some(c=>c.saving);
 paintLibrary();
 selectionInfo.textContent=comparing?'Read-only comparison of saved assessments using the current scoring layout. Select a screening above to edit it.':selected?(selected.title||'Untitled screening')+' · '+selected.date+(selected.projectedFrom?' · Converted history (read only)':!simplified?' · Original assessment format · Edit in place':''):'';
 bottomSave.hidden=comparing||!selected||!!selected.projectedFrom;
 bottomSave.disabled=!selected||selected.saving||(!selected.dirty&&selected.revision>0);

 if(!columns.length){list.append(node('p','dz-screening-empty',simplified&&!state.hand?'Set the throwing hand at the top of the player profile before starting a new screening.':'No screenings yet. Select a date and add the first screening.'));return;}
 const table=node('table','dz-screening-table');
 const thead=node('thead'),header=node('tr');
 const testHeader=node('th','dz-screening-label','Movement test');testHeader.scope='col';header.append(testHeader);
 const colCells=[];
 for(const [index,col] of columns.entries()){
  const th=node('th','dz-screening-assessment');th.scope='col';
  const titleInput=node('input','dz-screening-title');
  titleInput.type='text';titleInput.dataset.date=col.date;titleInput.maxLength=120;titleInput.value=col.title||'';
  titleInput.placeholder=index===0?'Initial screening':'Reassessment '+index;
  titleInput.setAttribute('aria-label','Screening title for '+col.date);
  titleInput.disabled=comparing||col.saving||!!col.projectedFrom;
  th.append(titleInput,node('span','dz-screening-date-label',col.date));
  if(col.projectedFrom)th.append(node('small','dz-screening-save-state','Converted history · '+(col.projectedFrom===STANDARD_ID?'70-point original':'66-point original')+(col.handSource==='unknown'?' · Set profile hand':col.handSource==='profile'?' · Profile hand used':'')));
  const label=node('small','dz-screening-save-state',col.saving?'Saving…':col.dirty?'Unsaved':col.revision?'Saved':'Not saved');
  const actions=node('div','dz-screening-col-actions');
  const save=node('button','dz-screening-action','Save');save.type='button';save.disabled=comparing||col.saving||(!col.dirty&&col.revision>0);
  save.setAttribute('aria-label','Save screening '+col.date);
  save.addEventListener('click',()=>void saveColumn(col));
  actions.append(save);
  titleInput.addEventListener('input',()=>{
   if(!permitted()||comparing||col.projectedFrom||col.saving||!validTitle(titleInput.value))return;
   col.title=titleInput.value;col.dirty=true;label.textContent='Unsaved';save.disabled=false;bottomSave.disabled=false;paintLibrary();
  });
  if(!col.revision){
   const discard=node('button','dz-screening-action dz-screening-discard','Discard');discard.type='button';discard.disabled=col.saving;
   discard.setAttribute('aria-label','Discard unsaved screening '+col.date);
   discard.addEventListener('click',()=>{if(!permitted()||col.saving)return;if(col.dirty&&!window.confirm('Discard unsaved changes for '+col.date+'?'))return;state.columns=state.columns.filter(c=>c!==col);render();});
   actions.append(discard);
  }
  if(!col.projectedFrom&&!comparing)th.append(label,actions);header.append(th);
  colCells.push({col,save,label,totals:[],strengthHints:[]});
 }
 thead.append(header);table.append(thead);
 const tbody=node('tbody');
 function refreshStrength(cell){
  if(!simplified)return;
  // An unsaved first assessment previews the baseline it will establish when saved.
  const col=cell.col;col.baselineReference=initialReference(col.date,col.throwingHand,state.history.filter(d=>!(d.date===col.date&&d.templateId===NEW_ID&&!col.projectedFrom)).concat(col),state.workload);
  const report=strengthReport(col);
  for(const {el,index,input} of cell.strengthHints){const g=report.grades[index];el.textContent=g.detail;el.dataset.total=g.score===2?'pass':g.score===1?'limited':g.score===0?'fail':'partial';if(input)input.dataset.strengthGrade=g.score===null?'blank':String(g.score);}
  if(cell.strengthTotal)paintTotal(cell.strengthTotal,report,true);
  if(cell.assessmentTotal)paintTotal(cell.assessmentTotal,assessmentTotal(cell.col));
  if(cell.recommendations)paintRecommendations(cell.recommendations,strengthRecommendations(report,hasScreenFlag(col)));
 }
 const markDirty=cell=>{cell.col.dirty=true;cell.label.textContent='Unsaved';cell.save.disabled=false;bottomSave.disabled=false;paintLibrary();};
 function groupHeader(name){
  const tr=node('tr','dz-screening-group'),th=node('th','dz-screening-label',name);
  th.scope='row';tr.append(th);for(const cell of colCells)tr.append(node('td'));tbody.append(tr);
 }
 function rowWithLabel(name){
  const tr=node('tr'),th=node('th','dz-screening-label',name);th.scope='row';
  const guide=modern&&name==='90/90 shoulder ER'?'Throwing arm: 2 ≥100°, 1 90–<100°, 0 <90°. Non-throwing arm: 2 ≥90°, 1 75–<90°, 0 <75°. Choose throwing hand above; unknown hand requires manual scoring. Provisional coaching targets, not clearance criteria.':modern&&name==='Grip strength (lbs)'?'Use a handgrip dynamometer, same handle setting and test position each time. Record left/right force in pounds (lbs). No universal youth passing cutoff.':standard?guideFor(name):null;
  const instruction=instructionFor(name);
  if(guide||instruction)th.append(infoControl(name,instruction,guide));
  tr.append(th);return tr;
 }
 function selectChoices(options,value,aria,disabled){
  const select=node('select','dz-screening-score');
  select.setAttribute('aria-label',aria);
  for(const [v,label] of options){const option=node('option','',label);option.value=v===null?'':String(v);select.append(option);}
  select.value=value===null?'':String(value);select.disabled=disabled;return select;
 }
 function sideControl(parent,control,side,extra=[]){
  const wrap=node('div','dz-screening-side');
  if(side)wrap.append(node('span','dz-screening-side-label',side));
  wrap.append(...extra,control);parent.append(wrap);
 }
 if(modern){
  groupHeader('Assessment details');
  const tr=rowWithLabel(simplified?'Throwing arm (from profile at assessment)':'Throwing hand (for shoulder ER grading)');
  for(const cell of colCells){
   const td=node('td','dz-screening-score-cell');
   if(simplified){td.append(node('strong','',cell.col.throwingHand==='L'?'Left':cell.col.throwingHand==='R'?'Right':'Not set'));tr.append(td);continue;}
   const select=selectChoices([['','Unknown — score ER manually'],['L','Left'],['R','Right']],cell.col.throwingHand,'Throwing hand on '+cell.col.date,cell.col.saving);
   select.addEventListener('change',()=>{if(!permitted()||cell.col.saving)return;const previous=cell.col.throwingHand;const hand=normalizeHand(select.value);for(let i=0;i<2;i++){const index=2+i,side=i===0?'L':'R',value=cell.col.measurements[index],score=cell.col.scores[index];if(value!==null&&score!=='P'&&(score===null||score===suggestedScore(value,measurementRubric('90/90 shoulder ER',CURRENT_ID,side,previous))))cell.col.scores[index]=suggestedScore(value,measurementRubric('90/90 shoulder ER',CURRENT_ID,side,hand));}cell.col.throwingHand=hand;markDirty(cell);render();});
   td.append(select);tr.append(td);
  }
  tbody.append(tr);
 }
 if(standard){
  groupHeader('Pre-screen: ask athlete first');
  for(const [i,question] of PRE_SCREEN.entries()){
   const tr=rowWithLabel(question);
   for(const cell of colCells){
    const td=node('td','dz-screening-score-cell');
    const select=selectChoices([[null,'— Not answered'],['no','No'],['yes','Yes — flag']],cell.col.preScreen[i],question+' on '+cell.col.date,cell.col.saving);
    const paint=()=>{select.dataset.score=select.value==='yes'?'P':select.value==='no'?'2':'blank';};paint();
    select.addEventListener('change',()=>{if(!permitted()||cell.col.saving)return;cell.col.preScreen[i]=select.value||null;paint();markDirty(cell);refreshStrength(cell);if(select.value==='yes')message('Pre-screen flag: review before testing. Do not test through pain or active restrictions.',true);});
    td.append(select);tr.append(td);
   }
   tbody.append(tr);
  }
 }
 for(const group of templateGroups(state.templateId)){
  groupHeader(group.name);
  for(const test of group.tests){
   const tr=rowWithLabel(test.name);
   for(const cell of colCells){
    const td=node('td','dz-screening-score-cell'),pair=node('div','dz-screening-pair');
    for(let i=0;i<test.count;i++){
     const rowIndex=test.start+i,side=test.dominant?cell.col.throwingHand:test.count===2?(i===0?'L':'R'):'';
     const select=selectChoices(choices,cell.col.scores[rowIndex],test.name+' '+side+' on '+cell.col.date,cell.col.saving);
     applyColor(select,cell.col.scores[rowIndex]);
     const rubric=standard?measurementRubric(test.name,cell.col.templateId,side,cell.col.throwingHand):null;
     const extra=[];
     let syncSuggestion=()=>{};
     const updateTotals=()=>{for(const entry of cell.totals)paintTotal(entry.el,totals(cell.col.scores,entry.start,entry.count));refreshStrength(cell);};
     if(rubric){
      const measure=node('input','dz-screening-force dz-screening-measurement');
      measure.type='number';measure.step='0.01';measure.min=String(rubric.min);measure.max=String(rubric.max);measure.inputMode='decimal';
      measure.placeholder='Value ('+rubric.unit+')';measure.setAttribute('aria-label',test.name+' '+side+' measurement in '+rubric.unit+' on '+cell.col.date);
      measure.value=cell.col.measurements[rowIndex]===null?'':String(cell.col.measurements[rowIndex]);
      measure.disabled=cell.col.saving;
      const hint=node('span','dz-screening-suggestion');
      const auto=node('button','dz-screening-auto','Use suggested score');auto.type='button';
      syncSuggestion=()=>{
       const suggested=suggestedScore(cell.col.measurements[rowIndex],rubric),chosen=cell.col.scores[rowIndex];
       hint.textContent=chosen==='P'?'Pain — stop test':rubric.manualOnly?'Choose throwing hand or score manually':suggested===null?'Enter '+rubric.unit+' or score manually':chosen===suggested?'Suggested: '+suggested:'Suggested: '+suggested+' · Manual';
       auto.hidden=suggested===null||chosen===suggested||chosen==='P';
       auto.disabled=cell.col.saving;
      };
      measure.addEventListener('change',()=>{
       if(!permitted()||cell.col.saving)return;
       const value=measure.value===''&&!measure.validity.badInput?null:measure.valueAsNumber;
       if(!validMeasurement(value,rubric)){
        measure.value=cell.col.measurements[rowIndex]??'';message('Enter a valid '+rubric.unit+' measurement (up to two decimal places) for '+test.name+'.',true);return;
       }
       const score=rubric.manualOnly?cell.col.scores[rowIndex]:scoreAfterMeasurement(cell.col.measurements[rowIndex],cell.col.scores[rowIndex],value,rubric);
       cell.col.measurements[rowIndex]=value;cell.col.scores[rowIndex]=score;
       select.value=score===null?'':String(score);applyColor(select,score);markDirty(cell);syncSuggestion();updateTotals();
      });
      auto.addEventListener('click',()=>{
       if(!permitted()||cell.col.saving||cell.col.scores[rowIndex]==='P')return;
       const score=suggestedScore(cell.col.measurements[rowIndex],rubric);
       if(score===null)return;
       cell.col.scores[rowIndex]=score;select.value=String(score);applyColor(select,score);markDirty(cell);syncSuggestion();updateTotals();
      });
      extra.push(measure,hint,auto);syncSuggestion();
     }
     select.addEventListener('change',()=>{
      if(!permitted()||cell.col.saving)return;
      const value=select.value===''?null:select.value==='P'?'P':Number(select.value);
      if(!validScore(value))return;
      cell.col.scores[rowIndex]=value;applyColor(select,value);markDirty(cell);
      syncSuggestion();updateTotals();
     });
     sideControl(pair,select,test.dominant?(side?side+' · Throwing arm':'Throwing hand unknown'):side,extra);
    }
    td.append(pair);tr.append(td);
   }
   tbody.append(tr);
  }
  const totalRow=node('tr','dz-screening-total'),totalLabel=node('th','dz-screening-label',group.name+' total / '+(2*group.count));
  totalLabel.scope='row';totalRow.append(totalLabel);
  for(const cell of colCells){
   const td=node('td','dz-screening-total-value');paintTotal(td,totals(cell.col.scores,group.start,group.count));
   cell.totals.push({el:td,start:group.start,count:group.count});totalRow.append(td);
  }
  tbody.append(totalRow);
 }
 const overall=node('tr','dz-screening-overall'),overallLabel=node('th','dz-screening-label','Overall movement total / '+2*scoreCount(state.templateId));
 overallLabel.scope='row';overall.append(overallLabel);
 for(const cell of colCells){
  const td=node('td','dz-screening-total-value');paintTotal(td,totals(cell.col.scores,0,scoreCount(state.templateId)));
  cell.totals.push({el:td,start:0,count:scoreCount(state.templateId)});overall.append(td);
 }
 tbody.append(overall);
 if(standard){
  groupHeader(modern?'Strength | dynamometer readings':'Shoulder strength | wrist-mounted dynamometer');
  const units=rowWithLabel('Measurement unit (raw device output)');
  for(const cell of colCells){
   const td=node('td','dz-screening-score-cell'),select=selectChoices([['','Select unit'],['N','Newtons (N)'],['kgf','Kilogram-force (kgf)'],['lbf','Pound-force (lbf)']],cell.col.forceUnit,'Dynamometer unit on '+cell.col.date,cell.col.saving);
   select.addEventListener('change',()=>{
    if(!permitted()||cell.col.saving)return;
    if(cell.col.strength.some(v=>v!==null)&&(!select.value||!window.confirm('Change the unit label for existing raw readings? Values will not be converted.'))){select.value=cell.col.forceUnit;return;}
    cell.col.forceUnit=select.value;markDirty(cell);render();
   });
   td.append(select);units.append(td);
  }
  tbody.append(units);
  for(const [i,name] of STRENGTH.entries()){
   const tr=rowWithLabel(name);
   for(const cell of colCells){
    const td=node('td','dz-screening-score-cell'),pair=node('div','dz-screening-pair');
    for(let j=0;j<2;j++){
     const index=i*2+j,side=j===0?'L':'R',input=node('input','dz-screening-force');
     input.type='number';input.min='0';input.max='10000';input.step='any';input.inputMode='decimal';input.placeholder='—';
     input.setAttribute('aria-label',name+' '+side+' on '+cell.col.date);
     input.value=cell.col.strength[index]===null?'':String(cell.col.strength[index]);
     input.disabled=cell.col.saving||!cell.col.forceUnit;
     input.addEventListener('change',()=>{
      if(!permitted()||cell.col.saving)return;
      const value=input.value===''&&!input.validity.badInput?null:input.valueAsNumber;
      if(!validForce(value)){input.value=cell.col.strength[index]??'';message('Enter a nonnegative numeric device reading.',true);return;}
      cell.col.strength[index]=value;markDirty(cell);refreshStrength(cell);
     });
     const hints=[];if(simplified&&side===cell.col.throwingHand){const hint=node('span','dz-strength-grade');hints.push(hint);cell.strengthHints.push({el:hint,index:i,input});}
     sideControl(pair,input,simplified?side+(side===cell.col.throwingHand?' · Throwing arm':' · Optional'):side,hints);
    }
    td.append(pair);tr.append(td);
   }
   tbody.append(tr);
  }
 }
 if(modern){
  const tr=rowWithLabel('Grip strength (lbs)');
  for(const cell of colCells){const td=node('td','dz-screening-score-cell'),pair=node('div','dz-screening-pair');
   for(let i=0;i<2;i++){const side=i===0?'L':'R',input=node('input','dz-screening-force');input.type='number';input.min='0';input.max='10000';input.step='any';input.inputMode='decimal';input.placeholder='—';const display=()=>{const v=toLbf(cell.col.grip[i],cell.col.gripUnit);return v===null||cell.col.gripUnit==='lbf'?v:Number(v.toFixed(2));};input.value=display()??'';input.disabled=cell.col.saving;input.setAttribute('aria-label','Grip strength '+side+' (lbs) on '+cell.col.date);
    input.addEventListener('change',()=>{if(!permitted()||cell.col.saving)return;const value=input.value===''&&!input.validity.badInput?null:input.valueAsNumber;const stored=value!==null&&cell.col.gripUnit&&cell.col.gripUnit!=='lbf'?value/strengthFactors[cell.col.gripUnit]:value;if(!validForce(value)||!validForce(stored)){input.value=display()??'';message('Enter a nonnegative grip force reading.',true);return;}if(!cell.col.gripUnit)cell.col.gripUnit='lbf';cell.col.grip[i]=stored;markDirty(cell);refreshStrength(cell);});const hints=[];if(simplified&&side===cell.col.throwingHand){const hint=node('span','dz-strength-grade');hints.push(hint);cell.strengthHints.push({el:hint,index:5,input});}sideControl(pair,input,simplified?side+(side===cell.col.throwingHand?' · Throwing arm':' · Optional'):side,hints);
   }
   td.append(pair);tr.append(td);
  }
  tbody.append(tr);
 }
 if(simplified){
  const ratio=rowWithLabel('Throwing-arm ER / IR ratio');
  const strengthRow=rowWithLabel('Strength total / 14');strengthRow.className='dz-screening-total';
  const assessmentRow=rowWithLabel('Combined assessment / 60');assessmentRow.className='dz-screening-overall';
  const recommendationsRow=rowWithLabel('Recommended strength drills');
  for(const cell of colCells){
   const td=node('td','dz-screening-score-cell'),hint=node('span','dz-strength-grade');td.append(hint);ratio.append(td);cell.strengthHints.push({el:hint,index:6});
   cell.strengthTotal=node('td','dz-screening-total-value');strengthRow.append(cell.strengthTotal);
   cell.assessmentTotal=node('td','dz-screening-total-value');assessmentRow.append(cell.assessmentTotal);
   cell.recommendations=node('td','dz-strength-recommendations');recommendationsRow.append(cell.recommendations);
   refreshStrength(cell);
  }
  tbody.append(ratio,strengthRow,assessmentRow,recommendationsRow);
 }
 table.append(tbody);
 // Converted columns are read-only; raw historical records are never replaced or deleted.
 for(const [i,cell] of colCells.entries())if(comparing||cell.col.projectedFrom){for(const row of table.rows){const td=row.cells[i+1];if(td)for(const control of td.querySelectorAll('input,select,button')){control.disabled=true;if(control.classList.contains('dz-screening-auto'))control.hidden=true;}}}
 list.append(table);
}
async function open(id){
 if(!permitted()||!id){reset();return;}
 if(state.id!==id){reset();state.id=id;}
 root.hidden=false;
 if(state.loaded||state.loading)return;
 const gen=state.generation;state.loading=true;addButton.disabled=true;message('Loading private screenings…');
 try{
  const [snap,workload]=await Promise.all([ref(id).get({source:'server'}),window.DZ_SESSIONS_DB.collection('players').doc(id).collection('strengthScreens').get({source:'server'})]);
  if(!current(id,gen))return;
  const history=[];state.workload=[];
  workload.forEach(doc=>{const d=doc.data();if(window.DZ_WORKLOAD_STRENGTH?.validRecord(d,doc.id))state.workload.push(d);});
  snap.forEach(doc=>{
   const data=doc.data();
   if(validRecord(data,doc.id))history.push(data);
   else throw Error('Unexpected screening template or invalid saved record. Contact an administrator.');
  });
  state.history=history;
  state.columns=screeningLibrary(history,state.hand,state.workload,admin());
  state.selected=state.columns.length?historyKey(state.columns[0]):'';
  // No fake screening values are ever created for real athletes.
  if(state.hand&&!state.columns.length)state.columns.push(newAssessment(localDate()));
  state.loaded=true;addButton.disabled=false;render();
  const converted=state.columns.filter(c=>c.projectedFrom).length,examples=history.filter(d=>d.templateId===TEMPLATE_ID).length;
  message('Choose a saved assessment by title or date. '+(admin()?'Older assessments open in their original editable format. ':converted?converted+' converted historical assessment(s) are read-only; an admin can edit the originals. ':'')+(examples?examples+' example-only record(s) have no named exercises to map and are preserved in storage. ':''));
 }catch(error){
  if(current(id,gen)){message('Unable to load screenings. Reopen this tab to retry. '+String(error.message||error),true);list.replaceChildren();}
 }finally{if(current(id,gen))state.loading=false;}
}
async function saveColumn(col){
 if(!permitted()||!state.loaded||state.compare||!state.columns.includes(col)||(!admin()&&col.templateId!==NEW_ID)||col.projectedFrom||col.saving||!validScores(col.scores,col.templateId)||!validDate(col.date)||!validTitle(col.title))return;
 if(isStandard(col.templateId)&&(!validPreScreen(col.preScreen)||!validStrength(col.strength,col.forceUnit)||!validMeasurements(col.measurements,col.templateId)||(hasGrip(col.templateId)&&(!validGrip(col.grip,col.gripUnit)||!(col.templateId===NEW_ID?['L','R']:['','L','R']).includes(col.throwingHand))))){message('Check the movement measurements, pre-screen answers and dynamometer readings/unit before saving.',true);return;}
 const id=state.id,gen=state.generation;
 const email=window.firebase?.auth().currentUser?.email;
 if(!email){message('Sign in again before saving.',true);return;}
 const target=ref(id).doc(documentId(col.date,col.templateId));
 const previous=col.revision,title=col.title.trim();
 col.saving=true;render();
 try{
  // Reload earlier tests before freezing references, including workload saves
  // made after this tab was opened. Never use unsaved drafts or same-day readings.
  if(col.templateId===NEW_ID&&!previous){
   const [ms,ws]=await Promise.all([ref(id).where('date','<',col.date).get({source:'server'}),window.DZ_SESSIONS_DB.collection('players').doc(id).collection('strengthScreens').where('date','<',col.date).get({source:'server'})]);
   if(!current(id,gen))return;
   const history=[],workload=[];
   ms.forEach(doc=>{const d=doc.data();if(validRecord(d,doc.id))history.push(d);});
   ws.forEach(doc=>{const d=doc.data();if(window.DZ_WORKLOAD_STRENGTH?.validRecord(d,doc.id))workload.push(d);});
   col.strengthReference=encodeReference(referenceFor(col.date,col.throwingHand,history,workload));
  }
  const payload=screeningPayload(col,email,window.firebase.firestore.FieldValue.serverTimestamp());
  await window.DZ_SESSIONS_DB.runTransaction(async tx=>{
   if(!current(id,gen))throw Error('Player changed before saving.');
   const snap=await tx.get(target);
   if(!current(id,gen))throw Error('Player changed before saving.');
   if((snap.exists?snap.data().revision:0)!==previous)throw Error('This screening changed in another session. Reopen the player to reload before saving.');
   tx.set(target,payload);
  });
  if(!current(id,gen))return;
  col.revision=previous+1;col.title=title;col.dirty=false;state.history=state.history.filter(d=>!(d.date===col.date&&d.templateId===col.templateId)).concat(payload);for(const draft of state.columns)if(draft.templateId===NEW_ID&&!draft.revision)draft.strengthReference=encodeReference(referenceFor(draft.date,draft.throwingHand,state.history,state.workload));message('Saved screening for '+col.date+'.');
 }catch(error){if(current(id,gen))message('Not saved: '+String(error.message||error),true);}
 finally{if(current(id,gen)){col.saving=false;render();}}
}
addButton.addEventListener('click',()=>{
 if(!permitted()||!state.loaded||!state.hand||state.columns.some(c=>c.saving))return;
 const date=dateInput.value;
 if(!validDate(date)){message('Choose a valid screening date.',true);return;}
 const existing=state.columns.find(c=>c.date===date&&c.templateId===NEW_ID&&!c.projectedFrom);
 if(existing){state.selected=historyKey(existing);state.compare=false;render();message('A screening already exists for '+date+'. Opened that assessment.');revealColumn(date);return;}
 const draft=newAssessment(date);state.columns.push(draft);state.selected=historyKey(draft);state.compare=false;search.value='';render();message('Added '+date+'. Enter a title and scores, then save the assessment.');revealColumn(date);
});
search.addEventListener('input',()=>{if(permitted())paintLibrary();});
compare.addEventListener('change',()=>{if(!permitted()||!state.loaded||state.columns.some(c=>c.saving))return;state.compare=compare.checked;render();if(state.compare)message('Comparing saved records only. Unsaved changes are retained in the individual assessment editor.');});
bottomSave.addEventListener('click',()=>{const col=selectedColumn();if(col)void saveColumn(col);});
window.DZ_SCREENING_RESET=reset;
window.DZ_SCREENING_ON_PLAYER=onPlayer;
window.DZ_SCREENING_OPEN=open;
reset();
})();
