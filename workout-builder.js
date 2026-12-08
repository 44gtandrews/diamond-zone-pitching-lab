/* Local, role-gated coaching tool. No network, persistence, credentials or patient data export. */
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
function buildPlan(prompt,location='home',duration=30){
 const input=String(prompt??'').trim().slice(0,2000).toLowerCase();
 if(!['home','gym'].includes(location)||![15,30,45].includes(Number(duration)))throw Error('Choose a valid workout setting and duration.');
 const target=Number(duration),keys=[];
 const matches=re=>re.test(input);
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
 // Avoid adding unrequested generic exercises when the library cannot interpret the prompt.
 if(!keys.length)return {location,target,groups:[],estimated:0,unmatched:true};
 // Keep all matching goals represented where time allows, prioritizing diagnosis and strength.
 // Duration is a rough session budget including rests, not a timed prescription.
 let budget=target-(target===15?2:4), used=0;
 const chosen=Object.fromEntries(keys.map(k=>[k,[]]));
 const adapt=e=>({name:location==='home'?(e.homeName||e.name):e.name,cue:location==='home'?(e.homeCue||e.cue):e.cue,dose:location==='home'?(e.homeDose||e.dose):e.dose,minutes:e.minutes});
 for(let i=0;i<4;i++){
  for(const k of keys){
   const e=LIB[k].exercises[i];if(!e||used+e.minutes>budget)continue;
   chosen[k].push(adapt(e));used+=e.minutes;
  }
 }
 // For power, place jumps before fatiguing lower-body strength; keep local symptom-management first.
 const order=['biceps','shoulder','forearm','hip','spine','power','legs','grip','core'];
 const groups=order.filter(k=>chosen[k]?.length).map(k=>({key:k,title:LIB[k].title,exercises:chosen[k]}));
 return {location,target,groups,estimated:used+(target===15?2:4),unmatched:false,omitted:keys.filter(k=>!chosen[k].length)};
}
function formatPlan(p){
 return [(p.location==='gym'?'Gym workout':'At-home workout')+' · '+p.target+' min target','Warm-up: '+(p.target===15?2:4)+' min easy movement, as appropriate.',...p.groups.map(g=>g.title+'\n'+g.exercises.map(e=>e.name+' — '+e.dose+'\n'+e.cue).join('\n')),'Review with coach/PT. Use only cleared, symptom-tolerated exercises and adjust rest, load and volume.'].join('\n\n');
}
const api={allowedRole,buildPlan,formatPlan};
if(typeof module!=='undefined'&&module.exports)module.exports=api;
if(typeof document==='undefined')return;
const $=id=>document.getElementById(id),root=$('dz-workout-builder'),tab=$('tab-workout-builder-btn');
if(!root||!tab)return;
const form=$('dz-wb-form'),prompt=$('dz-wb-prompt'),duration=$('dz-wb-duration'),out=$('dz-wb-output'),copy=$('dz-wb-copy'),status=$('dz-wb-status');
let playerId=null,plan=null;
const permitted=()=>window.DZ_AUTHORIZED===true&&allowedRole(window.DZ_ROLE);
const active=()=>permitted()&&!!playerId;
function node(tag,cls,value){const e=document.createElement(tag);if(cls)e.className=cls;if(value!==undefined)e.textContent=value;return e;}
function clearOutput(){plan=null;out.replaceChildren();copy.hidden=true;status.textContent='';}
function reset(){playerId=null;root.hidden=true;tab.style.display='none';form.reset();$('dz-wb-player').textContent='';clearOutput();}
function onPlayer(p){reset();if(!permitted()||!p?.id||p.inactive===true)return;playerId=p.id;$('dz-wb-player').textContent=p.name||'Player';root.hidden=false;tab.style.display='';}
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
reset();
})();