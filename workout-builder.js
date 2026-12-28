/* Private local workout generation; only explicitly published instructions are saved. */
(function(){
'use strict';
const allowedRole=role=>role==='admin'||role==='pitching_coach';
const canViewWorkout=(role,linked,id)=>typeof id==='string'&&!!id&&(allowedRole(role)||(role==='player_parent'&&linked===id));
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
// Expanded curated bank: metadata, equipment restrictions, conservative default doses.
// No internet access is used at workout generation time.
const EXPANDED_BANK=[{"area":"Shoulder & rotator cuff","keys":["shoulderIR"],"type":"mobility","cue":"Keep the upper arm supported and move actively; do not force rotational range.","code":"B","name":"Supine 90/90 active shoulder IR","equipment":"Bodyweight","home":true,"advanced":false,"dose":"2 × 8","minutes":3},{"area":"Shoulder & rotator cuff","keys":["shoulderIR"],"type":"mobility","cue":"Keep the upper arm supported and move actively; do not force rotational range.","code":"B","name":"Side-lying supported shoulder IR","equipment":"Bodyweight","home":true,"advanced":false,"dose":"2 × 8","minutes":3},{"area":"Shoulder & rotator cuff","keys":["shoulderIR"],"type":"mobility","cue":"Keep the upper arm supported and move actively; do not force rotational range.","code":"B","name":"Seated elbow-at-side IR active motion","equipment":"Bodyweight","home":true,"advanced":false,"dose":"2 × 8","minutes":3},{"area":"Shoulder & rotator cuff","keys":["shoulderER"],"type":"mobility","cue":"Keep the elbow supported; stop before scapular or trunk compensation.","code":"B","name":"Supine 90/90 active shoulder ER","equipment":"Bodyweight","home":true,"advanced":false,"dose":"2 × 8","minutes":3},{"area":"Shoulder & rotator cuff","keys":["shoulderER"],"type":"mobility","cue":"Keep the elbow supported; stop before scapular or trunk compensation.","code":"B","name":"Side-lying shoulder ER active motion","equipment":"Bodyweight","home":true,"advanced":false,"dose":"2 × 8","minutes":3},{"area":"Shoulder & rotator cuff","keys":["shoulderER"],"type":"mobility","cue":"Keep the elbow supported; stop before scapular or trunk compensation.","code":"B","name":"Seated elbow-at-side ER active motion","equipment":"Bodyweight","home":true,"advanced":false,"dose":"2 × 8","minutes":3},{"area":"Shoulder & rotator cuff","keys":["shoulderFlex"],"type":"mobility","cue":"Keep ribs down and work in a comfortable overhead range.","code":"W","name":"Wall-assisted shoulder flexion","equipment":"Wall","home":true,"advanced":false,"dose":"2 × 8","minutes":3},{"area":"Shoulder & rotator cuff","keys":["shoulderFlex"],"type":"mobility","cue":"Keep ribs down and work in a comfortable overhead range.","code":"B","name":"Supine alternating overhead reach","equipment":"Bodyweight","home":true,"advanced":false,"dose":"2 × 8","minutes":3},{"area":"Shoulder & rotator cuff","keys":["shoulderFlex"],"type":"mobility","cue":"Keep ribs down and work in a comfortable overhead range.","code":"W","name":"Standing shoulder flexion wall walk","equipment":"Wall","home":true,"advanced":false,"dose":"2 × 8","minutes":3},{"area":"Shoulder & rotator cuff","keys":["erStrength","erBalance","shoulder"],"type":"strength","cue":"Light resistance, stable elbow and slow return; use clinician-approved range.","code":"R","name":"Band ER walkout isometric","equipment":"Resistance band","home":true,"advanced":false,"dose":"2 × 5 steps/side","minutes":4},{"area":"Shoulder & rotator cuff","keys":["erStrength","erBalance","shoulder"],"type":"strength","cue":"Light resistance, stable elbow and slow return; use clinician-approved range.","code":"R","name":"Band ER eccentric return","equipment":"Resistance band","home":true,"advanced":false,"dose":"2 × 8","minutes":4},{"area":"Shoulder & rotator cuff","keys":["erStrength","erBalance","shoulder"],"type":"strength","cue":"Light resistance, stable elbow and slow return; use clinician-approved range.","code":"D","name":"Side-lying ER isometric hold","equipment":"Light dumbbells","home":true,"advanced":false,"dose":"2 × 15–20 sec","minutes":4},{"area":"Shoulder & rotator cuff","keys":["erStrength","erBalance","shoulder"],"type":"strength","cue":"Light resistance, stable elbow and slow return; use clinician-approved range.","code":"C","name":"Cable ER isometric hold","equipment":"Cable","home":false,"advanced":false,"dose":"2 × 15–20 sec","minutes":4},{"area":"Shoulder & rotator cuff","keys":["irStrength","shoulder"],"type":"strength","cue":"Light resistance, elbow near the side, no trunk twist.","code":"R","name":"Band IR walkout isometric","equipment":"Resistance band","home":true,"advanced":false,"dose":"2 × 5 steps/side","minutes":4},{"area":"Shoulder & rotator cuff","keys":["irStrength","shoulder"],"type":"strength","cue":"Light resistance, elbow near the side, no trunk twist.","code":"R","name":"Band IR eccentric return","equipment":"Resistance band","home":true,"advanced":false,"dose":"2 × 8","minutes":4},{"area":"Shoulder & rotator cuff","keys":["irStrength","shoulder"],"type":"strength","cue":"Light resistance, elbow near the side, no trunk twist.","code":"C","name":"Cable IR isometric hold","equipment":"Cable","home":false,"advanced":false,"dose":"2 × 15–20 sec","minutes":4},{"area":"Shoulder & rotator cuff","keys":["scaption","lateral","shoulder"],"type":"strength","cue":"Thumb-up or neutral position; raise only to comfortable height without shrugging.","code":"R","name":"Band scaption raise","equipment":"Resistance band","home":true,"advanced":false,"dose":"2 × 8","minutes":4},{"area":"Shoulder & rotator cuff","keys":["scaption","lateral","shoulder"],"type":"strength","cue":"Thumb-up or neutral position; raise only to comfortable height without shrugging.","code":"C","name":"Cable scaption raise","equipment":"Cable","home":false,"advanced":false,"dose":"2 × 8","minutes":4},{"area":"Shoulder & rotator cuff","keys":["scaption","lateral","shoulder"],"type":"strength","cue":"Thumb-up or neutral position; raise only to comfortable height without shrugging.","code":"D","name":"Seated dumbbell scaption","equipment":"Light dumbbells","home":true,"advanced":false,"dose":"2 × 8","minutes":4},{"area":"Shoulder & rotator cuff","keys":["scaption","lateral","shoulder"],"type":"strength","cue":"Thumb-up or neutral position; raise only to comfortable height without shrugging.","code":"R","name":"Band lateral raise","equipment":"Resistance band","home":true,"advanced":false,"dose":"2 × 8","minutes":4},{"area":"Shoulder & rotator cuff","keys":["scaption","lateral","shoulder"],"type":"strength","cue":"Thumb-up or neutral position; raise only to comfortable height without shrugging.","code":"C","name":"Cable lateral raise","equipment":"Cable","home":false,"advanced":false,"dose":"2 × 8","minutes":4},{"area":"Scapula & upper back","keys":["wallAngel","shoulder","trapY"],"type":"control","cue":"Move the shoulder blade smoothly; avoid shrugging or rib flare.","code":"W","name":"Wall push-up plus","equipment":"Wall","home":true,"advanced":false,"dose":"2 × 8","minutes":3},{"area":"Scapula & upper back","keys":["wallAngel","shoulder","trapY"],"type":"control","cue":"Move the shoulder blade smoothly; avoid shrugging or rib flare.","code":"B","name":"Quadruped scapular push-up","equipment":"Bodyweight","home":true,"advanced":false,"dose":"2 × 8","minutes":3},{"area":"Scapula & upper back","keys":["wallAngel","shoulder","trapY"],"type":"control","cue":"Move the shoulder blade smoothly; avoid shrugging or rib flare.","code":"B","name":"Kneeling scapular push-up","equipment":"Bodyweight","home":true,"advanced":false,"dose":"2 × 8","minutes":3},{"area":"Scapula & upper back","keys":["wallAngel","shoulder","trapY"],"type":"control","cue":"Move the shoulder blade smoothly; avoid shrugging or rib flare.","code":"R","name":"Band serratus punch","equipment":"Resistance band","home":true,"advanced":false,"dose":"2 × 8","minutes":3},{"area":"Scapula & upper back","keys":["wallAngel","shoulder","trapY"],"type":"control","cue":"Move the shoulder blade smoothly; avoid shrugging or rib flare.","code":"C","name":"Cable serratus punch","equipment":"Cable","home":false,"advanced":false,"dose":"2 × 8","minutes":3},{"area":"Scapula & upper back","keys":["wallAngel","shoulder","trapY"],"type":"control","cue":"Move the shoulder blade smoothly; avoid shrugging or rib flare.","code":"D","name":"Supine dumbbell serratus punch","equipment":"Light dumbbells","home":true,"advanced":false,"dose":"2 × 8","minutes":3},{"area":"Scapula & upper back","keys":["wallAngel","shoulder","trapY"],"type":"control","cue":"Move the shoulder blade smoothly; avoid shrugging or rib flare.","code":"W","name":"Forearm wall slide with reach","equipment":"Wall","home":true,"advanced":false,"dose":"2 × 8","minutes":3},{"area":"Scapula & upper back","keys":["wallAngel","shoulder","trapY"],"type":"control","cue":"Move the shoulder blade smoothly; avoid shrugging or rib flare.","code":"R","name":"Band-resisted wall slide","equipment":"Resistance band","home":true,"advanced":false,"dose":"2 × 8","minutes":3},{"area":"Scapula & upper back","keys":["trapT","shoulder"],"type":"strength","cue":"Control scapular retraction and return; use light resistance.","code":"R","name":"Band pull-apart","equipment":"Resistance band","home":true,"advanced":false,"dose":"2 × 8","minutes":4},{"area":"Scapula & upper back","keys":["trapT","shoulder"],"type":"strength","cue":"Control scapular retraction and return; use light resistance.","code":"R","name":"Band face pull","equipment":"Resistance band","home":true,"advanced":false,"dose":"2 × 8","minutes":4},{"area":"Scapula & upper back","keys":["trapT","shoulder"],"type":"strength","cue":"Control scapular retraction and return; use light resistance.","code":"C","name":"Cable face pull","equipment":"Cable","home":false,"advanced":false,"dose":"2 × 8","minutes":4},{"area":"Scapula & upper back","keys":["trapT","shoulder"],"type":"strength","cue":"Control scapular retraction and return; use light resistance.","code":"E","name":"Chest-supported reverse fly","equipment":"Bench/box + light dumbbells","home":false,"advanced":false,"dose":"2 × 8","minutes":4},{"area":"Scapula & upper back","keys":["trapT","shoulder"],"type":"strength","cue":"Control scapular retraction and return; use light resistance.","code":"R","name":"Band reverse fly","equipment":"Resistance band","home":true,"advanced":false,"dose":"2 × 8","minutes":4},{"area":"Scapula & upper back","keys":["trapT","shoulder"],"type":"strength","cue":"Control scapular retraction and return; use light resistance.","code":"C","name":"Cable reverse fly","equipment":"Cable","home":false,"advanced":false,"dose":"2 × 8","minutes":4},{"area":"Scapula & upper back","keys":["trapT","shoulder"],"type":"strength","cue":"Control scapular retraction and return; use light resistance.","code":"R","name":"Seated band row","equipment":"Resistance band","home":true,"advanced":false,"dose":"2 × 8","minutes":4},{"area":"Scapula & upper back","keys":["trapT","shoulder"],"type":"strength","cue":"Control scapular retraction and return; use light resistance.","code":"C","name":"Seated cable row","equipment":"Cable","home":false,"advanced":false,"dose":"2 × 8","minutes":4},{"area":"Scapula & upper back","keys":["trapT","shoulder"],"type":"strength","cue":"Control scapular retraction and return; use light resistance.","code":"D","name":"One-arm dumbbell row","equipment":"Light dumbbells","home":true,"advanced":false,"dose":"2 × 8","minutes":4},{"area":"Scapula & upper back","keys":["trapT","shoulder"],"type":"strength","cue":"Control scapular retraction and return; use light resistance.","code":"T","name":"Suspension row","equipment":"Suspension trainer","home":false,"advanced":false,"dose":"2 × 8","minutes":4},{"area":"Scapula & upper back","keys":["trapY","shoulder"],"type":"strength","cue":"Keep neck relaxed and ribs controlled; use light resistance and avoid shrugging.","code":"B","name":"Prone W raise","equipment":"Bodyweight","home":true,"advanced":false,"dose":"2 × 8","minutes":4},{"area":"Scapula & upper back","keys":["trapY","shoulder"],"type":"strength","cue":"Keep neck relaxed and ribs controlled; use light resistance and avoid shrugging.","code":"B","name":"Prone I raise","equipment":"Bodyweight","home":true,"advanced":false,"dose":"2 × 8","minutes":4},{"area":"Scapula & upper back","keys":["trapY","shoulder"],"type":"strength","cue":"Keep neck relaxed and ribs controlled; use light resistance and avoid shrugging.","code":"B","name":"Prone scapular retraction hold","equipment":"Bodyweight","home":true,"advanced":false,"dose":"2 × 15–20 sec","minutes":4},{"area":"Scapula & upper back","keys":["trapY","shoulder"],"type":"strength","cue":"Keep neck relaxed and ribs controlled; use light resistance and avoid shrugging.","code":"B","name":"Prone swimmer sweep","equipment":"Bodyweight","home":true,"advanced":false,"dose":"2 × 8","minutes":4},{"area":"Scapula & upper back","keys":["trapY","shoulder"],"type":"strength","cue":"Keep neck relaxed and ribs controlled; use light resistance and avoid shrugging.","code":"B","name":"Quadruped alternating arm reach","equipment":"Bodyweight","home":true,"advanced":false,"dose":"2 × 8","minutes":4},{"area":"Scapula & upper back","keys":["trapY","shoulder"],"type":"strength","cue":"Keep neck relaxed and ribs controlled; use light resistance and avoid shrugging.","code":"R","name":"Band Y raise","equipment":"Resistance band","home":true,"advanced":false,"dose":"2 × 8","minutes":4},{"area":"Scapula & upper back","keys":["trapY","shoulder"],"type":"strength","cue":"Keep neck relaxed and ribs controlled; use light resistance and avoid shrugging.","code":"C","name":"Cable Y raise","equipment":"Cable","home":false,"advanced":false,"dose":"2 × 8","minutes":4},{"area":"Scapula & upper back","keys":["trapY","shoulder"],"type":"strength","cue":"Keep neck relaxed and ribs controlled; use light resistance and avoid shrugging.","code":"W","name":"Wall scapular clock","equipment":"Wall","home":true,"advanced":false,"dose":"2 × 8","minutes":4},{"area":"Chest","keys":["chest"],"type":"strength","cue":"Control the lowering phase and keep shoulder range comfortable; do not force depth.","code":"W","name":"Wall push-up","equipment":"Wall","home":true,"advanced":false,"dose":"2 × 8","minutes":4},{"area":"Chest","keys":["chest"],"type":"strength","cue":"Control the lowering phase and keep shoulder range comfortable; do not force depth.","code":"H","name":"Countertop incline push-up","equipment":"Household support","home":true,"advanced":false,"dose":"2 × 8","minutes":4},{"area":"Chest","keys":["chest"],"type":"strength","cue":"Control the lowering phase and keep shoulder range comfortable; do not force depth.","code":"B","name":"Kneeling push-up","equipment":"Bodyweight","home":true,"advanced":false,"dose":"2 × 8","minutes":4},{"area":"Chest","keys":["chest"],"type":"strength","cue":"Control the lowering phase and keep shoulder range comfortable; do not force depth.","code":"B","name":"Standard push-up","equipment":"Bodyweight","home":true,"advanced":false,"dose":"2 × 8","minutes":4},{"area":"Chest","keys":["chest"],"type":"strength","cue":"Control the lowering phase and keep shoulder range comfortable; do not force depth.","code":"D","name":"Dumbbell floor press","equipment":"Light dumbbells","home":true,"advanced":false,"dose":"2 × 8","minutes":4},{"area":"Chest","keys":["chest"],"type":"strength","cue":"Control the lowering phase and keep shoulder range comfortable; do not force depth.","code":"R","name":"Standing band chest press","equipment":"Resistance band","home":true,"advanced":false,"dose":"2 × 8","minutes":4},{"area":"Chest","keys":["chest"],"type":"strength","cue":"Control the lowering phase and keep shoulder range comfortable; do not force depth.","code":"C","name":"Standing cable chest press","equipment":"Cable","home":false,"advanced":false,"dose":"2 × 8","minutes":4},{"area":"Chest","keys":["chest"],"type":"strength","cue":"Control the lowering phase and keep shoulder range comfortable; do not force depth.","code":"G","name":"Neutral-grip dumbbell bench press","equipment":"Gym weights","home":false,"advanced":false,"dose":"2 × 8","minutes":4},{"area":"Chest","keys":["chest"],"type":"strength","cue":"Control the lowering phase and keep shoulder range comfortable; do not force depth.","code":"M","name":"Machine chest press","equipment":"Machine","home":false,"advanced":false,"dose":"2 × 8","minutes":4},{"area":"Biceps, triceps, elbow & forearm","keys":["bicepsStrength"],"type":"strength","cue":"Keep upper arm supported or at the side and avoid swinging; use approved light loading.","code":"D","name":"Seated dumbbell curl","equipment":"Light dumbbells","home":true,"advanced":false,"dose":"2 × 8","minutes":4},{"area":"Biceps, triceps, elbow & forearm","keys":["bicepsStrength"],"type":"strength","cue":"Keep upper arm supported or at the side and avoid swinging; use approved light loading.","code":"D","name":"Hammer curl","equipment":"Light dumbbells","home":true,"advanced":false,"dose":"2 × 8","minutes":4},{"area":"Biceps, triceps, elbow & forearm","keys":["bicepsStrength"],"type":"strength","cue":"Keep upper arm supported or at the side and avoid swinging; use approved light loading.","code":"R","name":"Band biceps curl","equipment":"Resistance band","home":true,"advanced":false,"dose":"2 × 8","minutes":4},{"area":"Biceps, triceps, elbow & forearm","keys":["bicepsStrength"],"type":"strength","cue":"Keep upper arm supported or at the side and avoid swinging; use approved light loading.","code":"C","name":"Cable biceps curl","equipment":"Cable","home":false,"advanced":false,"dose":"2 × 8","minutes":4},{"area":"Biceps, triceps, elbow & forearm","keys":["bicepsStrength"],"type":"strength","cue":"Keep upper arm supported or at the side and avoid swinging; use approved light loading.","code":"D","name":"Supported eccentric biceps curl","equipment":"Light dumbbells","home":true,"advanced":false,"dose":"2 × 8","minutes":4},{"area":"Biceps, triceps, elbow & forearm","keys":["bicepsStrength"],"type":"strength","cue":"Keep upper arm supported or at the side and avoid swinging; use approved light loading.","code":"R","name":"Band hammer curl","equipment":"Resistance band","home":true,"advanced":false,"dose":"2 × 8","minutes":4},{"area":"Biceps, triceps, elbow & forearm","keys":["triceps"],"type":"strength","cue":"Keep upper arm stable and extend elbow smoothly in comfortable range.","code":"R","name":"Band triceps pressdown","equipment":"Resistance band","home":true,"advanced":false,"dose":"2 × 8","minutes":4},{"area":"Biceps, triceps, elbow & forearm","keys":["triceps"],"type":"strength","cue":"Keep upper arm stable and extend elbow smoothly in comfortable range.","code":"C","name":"Cable rope pressdown","equipment":"Cable","home":false,"advanced":false,"dose":"2 × 8","minutes":4},{"area":"Biceps, triceps, elbow & forearm","keys":["triceps"],"type":"strength","cue":"Keep upper arm stable and extend elbow smoothly in comfortable range.","code":"D","name":"Supported dumbbell triceps kickback","equipment":"Light dumbbells","home":true,"advanced":false,"dose":"2 × 8","minutes":4},{"area":"Biceps, triceps, elbow & forearm","keys":["triceps"],"type":"strength","cue":"Keep upper arm stable and extend elbow smoothly in comfortable range.","code":"R","name":"Band triceps kickback","equipment":"Resistance band","home":true,"advanced":false,"dose":"2 × 8","minutes":4},{"area":"Biceps, triceps, elbow & forearm","keys":["triceps"],"type":"strength","cue":"Keep upper arm stable and extend elbow smoothly in comfortable range.","code":"C","name":"Single-arm cable pressdown","equipment":"Cable","home":false,"advanced":false,"dose":"2 × 8","minutes":4},{"area":"Biceps, triceps, elbow & forearm","keys":["forearm"],"type":"strength","cue":"Support forearm; keep elbow still and use a short lever or light resistance.","code":"D","name":"Supported dumbbell pronation","equipment":"Light dumbbells","home":true,"advanced":false,"dose":"2 × 8","minutes":4},{"area":"Biceps, triceps, elbow & forearm","keys":["forearm"],"type":"strength","cue":"Support forearm; keep elbow still and use a short lever or light resistance.","code":"D","name":"Supported dumbbell supination","equipment":"Light dumbbells","home":true,"advanced":false,"dose":"2 × 8","minutes":4},{"area":"Biceps, triceps, elbow & forearm","keys":["forearm"],"type":"strength","cue":"Support forearm; keep elbow still and use a short lever or light resistance.","code":"D","name":"Eccentric wrist extension","equipment":"Light dumbbells","home":true,"advanced":false,"dose":"2 × 8","minutes":4},{"area":"Biceps, triceps, elbow & forearm","keys":["forearm"],"type":"strength","cue":"Support forearm; keep elbow still and use a short lever or light resistance.","code":"D","name":"Eccentric wrist flexion","equipment":"Light dumbbells","home":true,"advanced":false,"dose":"2 × 8","minutes":4},{"area":"Biceps, triceps, elbow & forearm","keys":["forearm"],"type":"strength","cue":"Support forearm; keep elbow still and use a short lever or light resistance.","code":"D","name":"Radial deviation raise","equipment":"Light dumbbells","home":true,"advanced":false,"dose":"2 × 8","minutes":4},{"area":"Biceps, triceps, elbow & forearm","keys":["forearm"],"type":"strength","cue":"Support forearm; keep elbow still and use a short lever or light resistance.","code":"D","name":"Ulnar deviation raise","equipment":"Light dumbbells","home":true,"advanced":false,"dose":"2 × 8","minutes":4},{"area":"Biceps, triceps, elbow & forearm","keys":["grip","gripStrength"],"type":"strength","cue":"Keep wrist neutral; use submaximal grip and release fully.","code":"H","name":"Towel squeeze","equipment":"Household towel","home":true,"advanced":false,"dose":"2 × 8","minutes":4},{"area":"Biceps, triceps, elbow & forearm","keys":["grip","gripStrength"],"type":"strength","cue":"Keep wrist neutral; use submaximal grip and release fully.","code":"R","name":"Elastic finger extension","equipment":"Resistance band","home":true,"advanced":false,"dose":"2 × 8","minutes":4},{"area":"Biceps, triceps, elbow & forearm","keys":["grip","gripStrength"],"type":"strength","cue":"Keep wrist neutral; use submaximal grip and release fully.","code":"G","name":"Plate pinch hold","equipment":"Gym weights","home":false,"advanced":false,"dose":"2 × 15–20 sec","minutes":4},{"area":"Biceps, triceps, elbow & forearm","keys":["grip","gripStrength"],"type":"strength","cue":"Keep wrist neutral; use submaximal grip and release fully.","code":"D","name":"Suitcase grip hold","equipment":"Light dumbbells","home":true,"advanced":false,"dose":"2 × 15–20 sec","minutes":4},{"area":"Thoracic spine","keys":["spine","trunkRotation"],"type":"mobility","cue":"Keep pelvis stable, breathe, and rotate gently without forcing shoulder motion.","code":"B","name":"Quadruped thread-the-needle","equipment":"Bodyweight","home":true,"advanced":false,"dose":"2 × 8","minutes":3},{"area":"Thoracic spine","keys":["spine","trunkRotation"],"type":"mobility","cue":"Keep pelvis stable, breathe, and rotate gently without forcing shoulder motion.","code":"B","name":"Quadruped hand-behind-head rotation","equipment":"Bodyweight","home":true,"advanced":false,"dose":"2 × 8","minutes":3},{"area":"Thoracic spine","keys":["spine","trunkRotation"],"type":"mobility","cue":"Keep pelvis stable, breathe, and rotate gently without forcing shoulder motion.","code":"B","name":"Side-lying bent-elbow book opener","equipment":"Bodyweight","home":true,"advanced":false,"dose":"2 × 8","minutes":3},{"area":"Thoracic spine","keys":["spine","trunkRotation"],"type":"mobility","cue":"Keep pelvis stable, breathe, and rotate gently without forcing shoulder motion.","code":"B","name":"Half-kneeling thoracic rotation","equipment":"Bodyweight","home":true,"advanced":false,"dose":"2 × 8","minutes":3},{"area":"Thoracic spine","keys":["spine","trunkRotation"],"type":"mobility","cue":"Keep pelvis stable, breathe, and rotate gently without forcing shoulder motion.","code":"B","name":"Split-stance thoracic rotation","equipment":"Bodyweight","home":true,"advanced":false,"dose":"2 × 8","minutes":3},{"area":"Thoracic spine","keys":["spine","trunkRotation"],"type":"mobility","cue":"Keep pelvis stable, breathe, and rotate gently without forcing shoulder motion.","code":"W","name":"Standing wall thoracic rotation","equipment":"Wall","home":true,"advanced":false,"dose":"2 × 8","minutes":3},{"area":"Thoracic spine","keys":["spine","trunkRotation"],"type":"mobility","cue":"Keep pelvis stable, breathe, and rotate gently without forcing shoulder motion.","code":"B","name":"Seated cross-arm trunk rotation","equipment":"Bodyweight","home":true,"advanced":false,"dose":"2 × 8","minutes":3},{"area":"Thoracic spine","keys":["spine","trunkRotation"],"type":"mobility","cue":"Keep pelvis stable, breathe, and rotate gently without forcing shoulder motion.","code":"B","name":"Side-lying rib roll","equipment":"Bodyweight","home":true,"advanced":false,"dose":"2 × 8","minutes":3},{"area":"Thoracic spine","keys":["spine","trunkExtension"],"type":"mobility","cue":"Extend through upper back; keep lumbar spine controlled and avoid forced range.","code":"B","name":"Cat-cow thoracic emphasis","equipment":"Bodyweight","home":true,"advanced":false,"dose":"2 × 8","minutes":3},{"area":"Thoracic spine","keys":["spine","trunkExtension"],"type":"mobility","cue":"Extend through upper back; keep lumbar spine controlled and avoid forced range.","code":"H","name":"Chair-supported thoracic extension","equipment":"Household support","home":true,"advanced":false,"dose":"2 × 8","minutes":3},{"area":"Thoracic spine","keys":["spine","trunkExtension"],"type":"mobility","cue":"Extend through upper back; keep lumbar spine controlled and avoid forced range.","code":"F","name":"Foam roller thoracic extension","equipment":"Foam roller","home":false,"advanced":false,"dose":"2 × 8","minutes":3},{"area":"Thoracic spine","keys":["spine","trunkExtension"],"type":"mobility","cue":"Extend through upper back; keep lumbar spine controlled and avoid forced range.","code":"W","name":"Wall-supported thoracic extension","equipment":"Wall","home":true,"advanced":false,"dose":"2 × 8","minutes":3},{"area":"Thoracic spine","keys":["spine","trunkExtension"],"type":"mobility","cue":"Extend through upper back; keep lumbar spine controlled and avoid forced range.","code":"B","name":"Prone thoracic lift","equipment":"Bodyweight","home":true,"advanced":false,"dose":"2 × 8","minutes":3},{"area":"Thoracic spine","keys":["spine","trunkExtension"],"type":"mobility","cue":"Extend through upper back; keep lumbar spine controlled and avoid forced range.","code":"B","name":"Seated thoracic extension with exhale","equipment":"Bodyweight","home":true,"advanced":false,"dose":"2 × 8","minutes":3},{"area":"Thoracic spine","keys":["spine","trunkLateral"],"type":"mobility","cue":"Keep hips stable; breathe into side ribs and avoid twisting.","code":"B","name":"Half-kneeling thoracic side reach","equipment":"Bodyweight","home":true,"advanced":false,"dose":"2 × 8","minutes":3},{"area":"Thoracic spine","keys":["spine","trunkLateral"],"type":"mobility","cue":"Keep hips stable; breathe into side ribs and avoid twisting.","code":"B","name":"Seated overhead side reach","equipment":"Bodyweight","home":true,"advanced":false,"dose":"2 × 8","minutes":3},{"area":"Thoracic spine","keys":["spine","trunkLateral"],"type":"mobility","cue":"Keep hips stable; breathe into side ribs and avoid twisting.","code":"W","name":"Standing wall-supported side bend","equipment":"Wall","home":true,"advanced":false,"dose":"2 × 8","minutes":3},{"area":"Thoracic spine","keys":["spine","trunkLateral"],"type":"mobility","cue":"Keep hips stable; breathe into side ribs and avoid twisting.","code":"B","name":"Side-lying rib expansion breathing","equipment":"Bodyweight","home":true,"advanced":false,"dose":"2 × 5 breaths","minutes":3},{"area":"Thoracic spine","keys":["spine","trunkLateral"],"type":"mobility","cue":"Keep hips stable; breathe into side ribs and avoid twisting.","code":"B","name":"Seated rib expansion breathing","equipment":"Bodyweight","home":true,"advanced":false,"dose":"2 × 5 breaths","minutes":3},{"area":"Thoracic spine","keys":["spine","trunkLateral"],"type":"mobility","cue":"Keep hips stable; breathe into side ribs and avoid twisting.","code":"B","name":"Quadruped lateral thoracic glide","equipment":"Bodyweight","home":true,"advanced":false,"dose":"2 × 8","minutes":3},{"area":"Core & trunk stability","keys":["core"],"type":"control","cue":"Brace gently, maintain a neutral trunk and breathe throughout.","code":"B","name":"Dead bug opposite arm and leg","equipment":"Bodyweight","home":true,"advanced":false,"dose":"2 × 8","minutes":3},{"area":"Core & trunk stability","keys":["core"],"type":"control","cue":"Brace gently, maintain a neutral trunk and breathe throughout.","code":"B","name":"Dead bug heel slide","equipment":"Bodyweight","home":true,"advanced":false,"dose":"2 × 8","minutes":3},{"area":"Core & trunk stability","keys":["core"],"type":"control","cue":"Brace gently, maintain a neutral trunk and breathe throughout.","code":"B","name":"Dead bug bent-knee march","equipment":"Bodyweight","home":true,"advanced":false,"dose":"2 × 8","minutes":3},{"area":"Core & trunk stability","keys":["core"],"type":"control","cue":"Brace gently, maintain a neutral trunk and breathe throughout.","code":"B","name":"Bird dog","equipment":"Bodyweight","home":true,"advanced":false,"dose":"2 × 8","minutes":3},{"area":"Core & trunk stability","keys":["core"],"type":"control","cue":"Brace gently, maintain a neutral trunk and breathe throughout.","code":"B","name":"Bird dog arm only","equipment":"Bodyweight","home":true,"advanced":false,"dose":"2 × 8","minutes":3},{"area":"Core & trunk stability","keys":["core"],"type":"control","cue":"Brace gently, maintain a neutral trunk and breathe throughout.","code":"B","name":"Bird dog leg only","equipment":"Bodyweight","home":true,"advanced":false,"dose":"2 × 8","minutes":3},{"area":"Core & trunk stability","keys":["core"],"type":"control","cue":"Brace gently, maintain a neutral trunk and breathe throughout.","code":"B","name":"Forearm plank","equipment":"Bodyweight","home":true,"advanced":false,"dose":"2 × 15–20 sec","minutes":3},{"area":"Core & trunk stability","keys":["core"],"type":"control","cue":"Brace gently, maintain a neutral trunk and breathe throughout.","code":"B","name":"Kneeling forearm plank","equipment":"Bodyweight","home":true,"advanced":false,"dose":"2 × 15–20 sec","minutes":3},{"area":"Core & trunk stability","keys":["core"],"type":"control","cue":"Brace gently, maintain a neutral trunk and breathe throughout.","code":"B","name":"High plank","equipment":"Bodyweight","home":true,"advanced":false,"dose":"2 × 15–20 sec","minutes":3},{"area":"Core & trunk stability","keys":["core"],"type":"control","cue":"Brace gently, maintain a neutral trunk and breathe throughout.","code":"B","name":"Side plank","equipment":"Bodyweight","home":true,"advanced":false,"dose":"2 × 15–20 sec","minutes":3},{"area":"Core & trunk stability","keys":["core"],"type":"control","cue":"Brace gently, maintain a neutral trunk and breathe throughout.","code":"B","name":"Short-lever side plank","equipment":"Bodyweight","home":true,"advanced":false,"dose":"2 × 15–20 sec","minutes":3},{"area":"Core & trunk stability","keys":["core"],"type":"control","cue":"Brace gently, maintain a neutral trunk and breathe throughout.","code":"B","name":"Side plank knee drive","equipment":"Bodyweight","home":true,"advanced":false,"dose":"2 × 8","minutes":3},{"area":"Core & trunk stability","keys":["core"],"type":"control","cue":"Brace gently, maintain a neutral trunk and breathe throughout.","code":"B","name":"Bear hover","equipment":"Bodyweight","home":true,"advanced":false,"dose":"2 × 15–20 sec","minutes":3},{"area":"Core & trunk stability","keys":["core"],"type":"control","cue":"Brace gently, maintain a neutral trunk and breathe throughout.","code":"B","name":"Bear crawl forward","equipment":"Bodyweight","home":true,"advanced":false,"dose":"2 × 15–20 sec","minutes":3},{"area":"Core & trunk stability","keys":["core"],"type":"control","cue":"Brace gently, maintain a neutral trunk and breathe throughout.","code":"B","name":"Bear crawl backward","equipment":"Bodyweight","home":true,"advanced":false,"dose":"2 × 15–20 sec","minutes":3},{"area":"Core & trunk stability","keys":["core"],"type":"control","cue":"Brace gently, maintain a neutral trunk and breathe throughout.","code":"B","name":"Quadruped alternating knee lift","equipment":"Bodyweight","home":true,"advanced":false,"dose":"2 × 8","minutes":3},{"area":"Core & trunk stability","keys":["core"],"type":"control","cue":"Brace gently, maintain a neutral trunk and breathe throughout.","code":"B","name":"Reverse crunch","equipment":"Bodyweight","home":true,"advanced":false,"dose":"2 × 8","minutes":3},{"area":"Core & trunk stability","keys":["core"],"type":"control","cue":"Brace gently, maintain a neutral trunk and breathe throughout.","code":"B","name":"Modified curl-up","equipment":"Bodyweight","home":true,"advanced":false,"dose":"2 × 8","minutes":3},{"area":"Core & trunk stability","keys":["core"],"type":"control","cue":"Brace gently, maintain a neutral trunk and breathe throughout.","code":"B","name":"Supine pelvic tilt","equipment":"Bodyweight","home":true,"advanced":false,"dose":"2 × 8","minutes":3},{"area":"Core & trunk stability","keys":["core"],"type":"control","cue":"Brace gently, maintain a neutral trunk and breathe throughout.","code":"D","name":"Dumbbell dead bug pullover","equipment":"Light dumbbells","home":true,"advanced":false,"dose":"2 × 8","minutes":3},{"area":"Core & trunk stability","keys":["coreAntiRotation","core"],"type":"control","cue":"Resist trunk rotation or side bending; keep ribs stacked over pelvis.","code":"R","name":"Standing Pallof press","equipment":"Resistance band","home":true,"advanced":false,"dose":"2 × 8","minutes":3},{"area":"Core & trunk stability","keys":["coreAntiRotation","core"],"type":"control","cue":"Resist trunk rotation or side bending; keep ribs stacked over pelvis.","code":"R","name":"Half-kneeling Pallof press","equipment":"Resistance band","home":true,"advanced":false,"dose":"2 × 8","minutes":3},{"area":"Core & trunk stability","keys":["coreAntiRotation","core"],"type":"control","cue":"Resist trunk rotation or side bending; keep ribs stacked over pelvis.","code":"R","name":"Tall-kneeling Pallof press","equipment":"Resistance band","home":true,"advanced":false,"dose":"2 × 8","minutes":3},{"area":"Core & trunk stability","keys":["coreAntiRotation","core"],"type":"control","cue":"Resist trunk rotation or side bending; keep ribs stacked over pelvis.","code":"R","name":"Split-stance Pallof press","equipment":"Resistance band","home":true,"advanced":false,"dose":"2 × 8","minutes":3},{"area":"Core & trunk stability","keys":["coreAntiRotation","core"],"type":"control","cue":"Resist trunk rotation or side bending; keep ribs stacked over pelvis.","code":"R","name":"Pallof press hold","equipment":"Resistance band","home":true,"advanced":false,"dose":"2 × 15–20 sec","minutes":3},{"area":"Core & trunk stability","keys":["coreAntiRotation","core"],"type":"control","cue":"Resist trunk rotation or side bending; keep ribs stacked over pelvis.","code":"C","name":"Cable Pallof press","equipment":"Cable","home":false,"advanced":false,"dose":"2 × 8","minutes":3},{"area":"Core & trunk stability","keys":["coreAntiRotation","core"],"type":"control","cue":"Resist trunk rotation or side bending; keep ribs stacked over pelvis.","code":"C","name":"Cable Pallof walkout","equipment":"Cable","home":false,"advanced":false,"dose":"2 × 8","minutes":3},{"area":"Core & trunk stability","keys":["coreAntiRotation","core"],"type":"control","cue":"Resist trunk rotation or side bending; keep ribs stacked over pelvis.","code":"D","name":"Light suitcase carry","equipment":"Light dumbbells","home":true,"advanced":false,"dose":"2 × 15–20 sec","minutes":3},{"area":"Core & trunk stability","keys":["coreAntiRotation","core"],"type":"control","cue":"Resist trunk rotation or side bending; keep ribs stacked over pelvis.","code":"D","name":"Single-arm front rack march","equipment":"Light dumbbells","home":true,"advanced":false,"dose":"2 × 8","minutes":3},{"area":"Core & trunk stability","keys":["coreAntiRotation","core"],"type":"control","cue":"Resist trunk rotation or side bending; keep ribs stacked over pelvis.","code":"D","name":"Plank dumbbell drag","equipment":"Light dumbbells","home":true,"advanced":false,"dose":"2 × 8","minutes":3},{"area":"Core & trunk stability","keys":["coreAntiRotation","core"],"type":"control","cue":"Resist trunk rotation or side bending; keep ribs stacked over pelvis.","code":"B","name":"High plank shoulder tap","equipment":"Bodyweight","home":true,"advanced":false,"dose":"2 × 8","minutes":3},{"area":"Core & trunk stability","keys":["coreRotation"],"type":"strength","cue":"Rotate through hips and upper trunk together; control the return and avoid forced lumbar twisting.","code":"R","name":"Standing band rotation","equipment":"Resistance band","home":true,"advanced":false,"dose":"2 × 8","minutes":4},{"area":"Core & trunk stability","keys":["coreRotation"],"type":"strength","cue":"Rotate through hips and upper trunk together; control the return and avoid forced lumbar twisting.","code":"R","name":"Half-kneeling band chop","equipment":"Resistance band","home":true,"advanced":false,"dose":"2 × 8","minutes":4},{"area":"Core & trunk stability","keys":["coreRotation"],"type":"strength","cue":"Rotate through hips and upper trunk together; control the return and avoid forced lumbar twisting.","code":"R","name":"Half-kneeling band lift","equipment":"Resistance band","home":true,"advanced":false,"dose":"2 × 8","minutes":4},{"area":"Core & trunk stability","keys":["coreRotation"],"type":"strength","cue":"Rotate through hips and upper trunk together; control the return and avoid forced lumbar twisting.","code":"C","name":"Standing cable rotation","equipment":"Cable","home":false,"advanced":false,"dose":"2 × 8","minutes":4},{"area":"Core & trunk stability","keys":["coreRotation"],"type":"strength","cue":"Rotate through hips and upper trunk together; control the return and avoid forced lumbar twisting.","code":"C","name":"Half-kneeling cable chop","equipment":"Cable","home":false,"advanced":false,"dose":"2 × 8","minutes":4},{"area":"Core & trunk stability","keys":["coreRotation"],"type":"strength","cue":"Rotate through hips and upper trunk together; control the return and avoid forced lumbar twisting.","code":"C","name":"Half-kneeling cable lift","equipment":"Cable","home":false,"advanced":false,"dose":"2 × 8","minutes":4},{"area":"Core & trunk stability","keys":["coreRotation"],"type":"strength","cue":"Rotate through hips and upper trunk together; control the return and avoid forced lumbar twisting.","code":"L","name":"Landmine rotation","equipment":"Landmine","home":false,"advanced":true,"dose":"2 × 8","minutes":4},{"area":"Hips & pelvis","keys":["hipIR","hip"],"type":"mobility","cue":"Keep pelvis still and use controlled active rotation; do not force end range.","code":"B","name":"Prone hip IR active motion","equipment":"Bodyweight","home":true,"advanced":false,"dose":"2 × 8","minutes":3},{"area":"Hips & pelvis","keys":["hipIR","hip"],"type":"mobility","cue":"Keep pelvis still and use controlled active rotation; do not force end range.","code":"B","name":"Supine windshield wipers","equipment":"Bodyweight","home":true,"advanced":false,"dose":"2 × 8","minutes":3},{"area":"Hips & pelvis","keys":["hipIR","hip"],"type":"mobility","cue":"Keep pelvis still and use controlled active rotation; do not force end range.","code":"B","name":"Quadruped hip IR rock-back","equipment":"Bodyweight","home":true,"advanced":false,"dose":"2 × 8","minutes":3},{"area":"Hips & pelvis","keys":["hipIR","hip"],"type":"mobility","cue":"Keep pelvis still and use controlled active rotation; do not force end range.","code":"B","name":"90/90 rear-leg lift-off","equipment":"Bodyweight","home":true,"advanced":false,"dose":"2 × 8","minutes":3},{"area":"Hips & pelvis","keys":["hipIR","hip"],"type":"mobility","cue":"Keep pelvis still and use controlled active rotation; do not force end range.","code":"B","name":"Seated hip IR isometric","equipment":"Bodyweight","home":true,"advanced":false,"dose":"2 × 15–20 sec","minutes":3},{"area":"Hips & pelvis","keys":["hipER","hip"],"type":"mobility","cue":"Keep pelvis stable; rotate from the hip in a comfortable range.","code":"B","name":"Supine figure-four active reach","equipment":"Bodyweight","home":true,"advanced":false,"dose":"2 × 8","minutes":3},{"area":"Hips & pelvis","keys":["hipER","hip"],"type":"mobility","cue":"Keep pelvis stable; rotate from the hip in a comfortable range.","code":"B","name":"Seated figure-four hinge","equipment":"Bodyweight","home":true,"advanced":false,"dose":"2 × 8","minutes":3},{"area":"Hips & pelvis","keys":["hipER","hip"],"type":"mobility","cue":"Keep pelvis stable; rotate from the hip in a comfortable range.","code":"B","name":"90/90 front-leg lift-off","equipment":"Bodyweight","home":true,"advanced":false,"dose":"2 × 8","minutes":3},{"area":"Hips & pelvis","keys":["hipER","hip"],"type":"mobility","cue":"Keep pelvis stable; rotate from the hip in a comfortable range.","code":"B","name":"Prone hip ER active motion","equipment":"Bodyweight","home":true,"advanced":false,"dose":"2 × 8","minutes":3},{"area":"Hips & pelvis","keys":["hipER","hip"],"type":"mobility","cue":"Keep pelvis stable; rotate from the hip in a comfortable range.","code":"B","name":"Seated hip ER isometric","equipment":"Bodyweight","home":true,"advanced":false,"dose":"2 × 15–20 sec","minutes":3},{"area":"Hips & pelvis","keys":["hipExtension","hip"],"type":"mobility","cue":"Keep ribs down; extend at the hip without arching lower back.","code":"B","name":"Prone active hip extension","equipment":"Bodyweight","home":true,"advanced":false,"dose":"2 × 8","minutes":3},{"area":"Hips & pelvis","keys":["hipExtension","hip"],"type":"mobility","cue":"Keep ribs down; extend at the hip without arching lower back.","code":"B","name":"Half-kneeling hip flexor reach","equipment":"Bodyweight","home":true,"advanced":false,"dose":"2 × 20 sec/side","minutes":3},{"area":"Hips & pelvis","keys":["hipExtension","hip"],"type":"mobility","cue":"Keep ribs down; extend at the hip without arching lower back.","code":"B","name":"Standing split-stance hip flexor mobilization","equipment":"Bodyweight","home":true,"advanced":false,"dose":"2 × 20 sec/side","minutes":3},{"area":"Hips & pelvis","keys":["hipExtension","hip"],"type":"mobility","cue":"Keep ribs down; extend at the hip without arching lower back.","code":"B","name":"Quadruped hip extension","equipment":"Bodyweight","home":true,"advanced":false,"dose":"2 × 8","minutes":3},{"area":"Hips & pelvis","keys":["hipFlexion","hip"],"type":"mobility","cue":"Move at the hip while keeping pelvis and trunk controlled.","code":"B","name":"Quadruped rock-back","equipment":"Bodyweight","home":true,"advanced":false,"dose":"2 × 8","minutes":3},{"area":"Hips & pelvis","keys":["hipFlexion","hip"],"type":"mobility","cue":"Move at the hip while keeping pelvis and trunk controlled.","code":"B","name":"Standing active knee raise","equipment":"Bodyweight","home":true,"advanced":false,"dose":"2 × 8","minutes":3},{"area":"Hips & pelvis","keys":["hipFlexion","hip"],"type":"mobility","cue":"Move at the hip while keeping pelvis and trunk controlled.","code":"B","name":"Seated active hip flexion","equipment":"Bodyweight","home":true,"advanced":false,"dose":"2 × 8","minutes":3},{"area":"Hips & pelvis","keys":["hipFlexion","hip"],"type":"mobility","cue":"Move at the hip while keeping pelvis and trunk controlled.","code":"B","name":"Supine bent-knee hip circles","equipment":"Bodyweight","home":true,"advanced":false,"dose":"2 × 8","minutes":3},{"area":"Hips & pelvis","keys":["hipStrength"],"type":"strength","cue":"Maintain a level pelvis and smooth hip motion; use light resistance.","code":"B","name":"Side-lying hip abduction","equipment":"Bodyweight","home":true,"advanced":false,"dose":"2 × 8","minutes":4},{"area":"Hips & pelvis","keys":["hipStrength"],"type":"strength","cue":"Maintain a level pelvis and smooth hip motion; use light resistance.","code":"R","name":"Clamshell with mini-band","equipment":"Resistance band","home":true,"advanced":false,"dose":"2 × 8","minutes":4},{"area":"Hips & pelvis","keys":["hipStrength"],"type":"strength","cue":"Maintain a level pelvis and smooth hip motion; use light resistance.","code":"B","name":"Bodyweight clamshell","equipment":"Bodyweight","home":true,"advanced":false,"dose":"2 × 8","minutes":4},{"area":"Hips & pelvis","keys":["hipStrength"],"type":"strength","cue":"Maintain a level pelvis and smooth hip motion; use light resistance.","code":"R","name":"Standing band hip abduction","equipment":"Resistance band","home":true,"advanced":false,"dose":"2 × 8","minutes":4},{"area":"Hips & pelvis","keys":["hipStrength"],"type":"strength","cue":"Maintain a level pelvis and smooth hip motion; use light resistance.","code":"R","name":"Standing band hip extension","equipment":"Resistance band","home":true,"advanced":false,"dose":"2 × 8","minutes":4},{"area":"Hips & pelvis","keys":["hipStrength"],"type":"strength","cue":"Maintain a level pelvis and smooth hip motion; use light resistance.","code":"R","name":"Mini-band monster walk","equipment":"Resistance band","home":true,"advanced":false,"dose":"2 × 8","minutes":4},{"area":"Hips & pelvis","keys":["hipStrength"],"type":"strength","cue":"Maintain a level pelvis and smooth hip motion; use light resistance.","code":"R","name":"Mini-band backward walk","equipment":"Resistance band","home":true,"advanced":false,"dose":"2 × 8","minutes":4},{"area":"Hips & pelvis","keys":["hipStrength"],"type":"strength","cue":"Maintain a level pelvis and smooth hip motion; use light resistance.","code":"R","name":"Mini-band lateral squat walk","equipment":"Resistance band","home":true,"advanced":false,"dose":"2 × 8","minutes":4},{"area":"Hips & pelvis","keys":["hipStrength"],"type":"strength","cue":"Maintain a level pelvis and smooth hip motion; use light resistance.","code":"B","name":"Fire hydrant","equipment":"Bodyweight","home":true,"advanced":false,"dose":"2 × 8","minutes":4},{"area":"Hips & pelvis","keys":["hipStrength"],"type":"strength","cue":"Maintain a level pelvis and smooth hip motion; use light resistance.","code":"R","name":"Band-resisted fire hydrant","equipment":"Resistance band","home":true,"advanced":false,"dose":"2 × 8","minutes":4},{"area":"Hips & pelvis","keys":["hipStrength"],"type":"strength","cue":"Maintain a level pelvis and smooth hip motion; use light resistance.","code":"C","name":"Cable hip extension","equipment":"Cable","home":false,"advanced":false,"dose":"2 × 8","minutes":4},{"area":"Hips & pelvis","keys":["hipStrength"],"type":"strength","cue":"Maintain a level pelvis and smooth hip motion; use light resistance.","code":"C","name":"Cable hip adduction","equipment":"Cable","home":false,"advanced":false,"dose":"2 × 8","minutes":4},{"area":"Hips & pelvis","keys":["hipStrength"],"type":"strength","cue":"Maintain a level pelvis and smooth hip motion; use light resistance.","code":"M","name":"Hip abduction machine","equipment":"Machine","home":false,"advanced":false,"dose":"2 × 8","minutes":4},{"area":"Hips & pelvis","keys":["hipStrength"],"type":"strength","cue":"Maintain a level pelvis and smooth hip motion; use light resistance.","code":"M","name":"Hip adduction machine","equipment":"Machine","home":false,"advanced":false,"dose":"2 × 8","minutes":4},{"area":"Hips & pelvis","keys":["hip","sideLunge"],"type":"control","cue":"Keep heel down and pelvis controlled; progress only within comfortable depth.","code":"B","name":"Adductor rock-back","equipment":"Bodyweight","home":true,"advanced":false,"dose":"2 × 8","minutes":3},{"area":"Hips & pelvis","keys":["hip","sideLunge"],"type":"control","cue":"Keep heel down and pelvis controlled; progress only within comfortable depth.","code":"B","name":"Side-lying hip adduction","equipment":"Bodyweight","home":true,"advanced":false,"dose":"2 × 8","minutes":3},{"area":"Hips & pelvis","keys":["hip","sideLunge"],"type":"control","cue":"Keep heel down and pelvis controlled; progress only within comfortable depth.","code":"B","name":"Supported Cossack weight shift","equipment":"Bodyweight","home":true,"advanced":false,"dose":"2 × 8","minutes":3},{"area":"Lower-body strength","keys":["legs","squatStrength"],"type":"strength","cue":"Keep foot tripod, knees tracking over toes and controlled depth; start with light load.","code":"B","name":"Bodyweight squat","equipment":"Bodyweight","home":true,"advanced":false,"dose":"2 × 8","minutes":4},{"area":"Lower-body strength","keys":["legs","squatStrength"],"type":"strength","cue":"Keep foot tripod, knees tracking over toes and controlled depth; start with light load.","code":"B","name":"Tempo bodyweight squat","equipment":"Bodyweight","home":true,"advanced":false,"dose":"2 × 8","minutes":4},{"area":"Lower-body strength","keys":["legs","squatStrength"],"type":"strength","cue":"Keep foot tripod, knees tracking over toes and controlled depth; start with light load.","code":"W","name":"Wall sit","equipment":"Wall","home":true,"advanced":false,"dose":"2 × 15–20 sec","minutes":4},{"area":"Lower-body strength","keys":["legs","squatStrength"],"type":"strength","cue":"Keep foot tripod, knees tracking over toes and controlled depth; start with light load.","code":"H","name":"Chair sit-to-stand","equipment":"Household support","home":true,"advanced":false,"dose":"2 × 8","minutes":4},{"area":"Lower-body strength","keys":["legs","squatStrength"],"type":"strength","cue":"Keep foot tripod, knees tracking over toes and controlled depth; start with light load.","code":"D","name":"Light goblet squat","equipment":"Light dumbbells","home":true,"advanced":false,"dose":"2 × 8","minutes":4},{"area":"Lower-body strength","keys":["legs","squatStrength"],"type":"strength","cue":"Keep foot tripod, knees tracking over toes and controlled depth; start with light load.","code":"G","name":"Barbell front squat","equipment":"Gym weights","home":false,"advanced":true,"dose":"2 × 8","minutes":4},{"area":"Lower-body strength","keys":["legs","squatStrength"],"type":"strength","cue":"Keep foot tripod, knees tracking over toes and controlled depth; start with light load.","code":"G","name":"Barbell back squat","equipment":"Gym weights","home":false,"advanced":true,"dose":"2 × 8","minutes":4},{"area":"Lower-body strength","keys":["legs","squatStrength"],"type":"strength","cue":"Keep foot tripod, knees tracking over toes and controlled depth; start with light load.","code":"G","name":"Safety-bar squat","equipment":"Gym weights","home":false,"advanced":true,"dose":"2 × 8","minutes":4},{"area":"Lower-body strength","keys":["legs","squatStrength"],"type":"strength","cue":"Keep foot tripod, knees tracking over toes and controlled depth; start with light load.","code":"G","name":"Landmine squat","equipment":"Gym weights","home":false,"advanced":false,"dose":"2 × 8","minutes":4},{"area":"Lower-body strength","keys":["legs","squatStrength"],"type":"strength","cue":"Keep foot tripod, knees tracking over toes and controlled depth; start with light load.","code":"M","name":"Hack squat machine","equipment":"Machine","home":false,"advanced":false,"dose":"2 × 8","minutes":4},{"area":"Lower-body strength","keys":["legs","squatStrength"],"type":"strength","cue":"Keep foot tripod, knees tracking over toes and controlled depth; start with light load.","code":"M","name":"Single-leg press","equipment":"Machine","home":false,"advanced":false,"dose":"2 × 8","minutes":4},{"area":"Lower-body strength","keys":["legs","unilateralStrength"],"type":"strength","cue":"Keep pelvis level, knee tracking and balance; control the descent.","code":"H","name":"Supported split squat","equipment":"Household support","home":true,"advanced":false,"dose":"2 × 8","minutes":4},{"area":"Lower-body strength","keys":["legs","unilateralStrength"],"type":"strength","cue":"Keep pelvis level, knee tracking and balance; control the descent.","code":"D","name":"Light dumbbell split squat","equipment":"Light dumbbells","home":true,"advanced":false,"dose":"2 × 8","minutes":4},{"area":"Lower-body strength","keys":["legs","unilateralStrength"],"type":"strength","cue":"Keep pelvis level, knee tracking and balance; control the descent.","code":"G","name":"Rear-foot-elevated split squat","equipment":"Gym weights","home":false,"advanced":true,"dose":"2 × 8","minutes":4},{"area":"Lower-body strength","keys":["legs","unilateralStrength"],"type":"strength","cue":"Keep pelvis level, knee tracking and balance; control the descent.","code":"D","name":"Light dumbbell reverse lunge","equipment":"Light dumbbells","home":true,"advanced":false,"dose":"2 × 8","minutes":4},{"area":"Lower-body strength","keys":["legs","unilateralStrength"],"type":"strength","cue":"Keep pelvis level, knee tracking and balance; control the descent.","code":"B","name":"Forward lunge","equipment":"Bodyweight","home":true,"advanced":false,"dose":"2 × 8","minutes":4},{"area":"Lower-body strength","keys":["legs","unilateralStrength"],"type":"strength","cue":"Keep pelvis level, knee tracking and balance; control the descent.","code":"B","name":"Walking lunge","equipment":"Bodyweight","home":true,"advanced":false,"dose":"2 × 8","minutes":4},{"area":"Lower-body strength","keys":["legs","unilateralStrength"],"type":"strength","cue":"Keep pelvis level, knee tracking and balance; control the descent.","code":"D","name":"Light dumbbell lateral lunge","equipment":"Light dumbbells","home":true,"advanced":false,"dose":"2 × 8","minutes":4},{"area":"Lower-body strength","keys":["legs","unilateralStrength"],"type":"strength","cue":"Keep pelvis level, knee tracking and balance; control the descent.","code":"G","name":"Loaded walking lunge","equipment":"Gym weights","home":false,"advanced":true,"dose":"2 × 8","minutes":4},{"area":"Lower-body strength","keys":["legs","unilateralStrength"],"type":"strength","cue":"Keep pelvis level, knee tracking and balance; control the descent.","code":"G","name":"Dumbbell step-up","equipment":"Gym weights","home":false,"advanced":false,"dose":"2 × 8","minutes":4},{"area":"Lower-body strength","keys":["legs","unilateralStrength"],"type":"strength","cue":"Keep pelvis level, knee tracking and balance; control the descent.","code":"E","name":"Lateral step-up","equipment":"Bench/box","home":false,"advanced":false,"dose":"2 × 8","minutes":4},{"area":"Lower-body strength","keys":["legs","unilateralStrength"],"type":"strength","cue":"Keep pelvis level, knee tracking and balance; control the descent.","code":"E","name":"Controlled step-down","equipment":"Bench/box","home":false,"advanced":false,"dose":"2 × 8","minutes":4},{"area":"Lower-body strength","keys":["legs","unilateralStrength"],"type":"strength","cue":"Keep pelvis level, knee tracking and balance; control the descent.","code":"B","name":"Single-leg squat to chair","equipment":"Bodyweight","home":true,"advanced":false,"dose":"2 × 8","minutes":4},{"area":"Lower-body strength","keys":["legs","unilateralStrength"],"type":"strength","cue":"Keep pelvis level, knee tracking and balance; control the descent.","code":"H","name":"Supported single-leg squat","equipment":"Household support","home":true,"advanced":false,"dose":"2 × 8","minutes":4},{"area":"Lower-body strength","keys":["legs","unilateralStrength"],"type":"strength","cue":"Keep pelvis level, knee tracking and balance; control the descent.","code":"B","name":"Split squat isometric hold","equipment":"Bodyweight","home":true,"advanced":false,"dose":"2 × 15–20 sec","minutes":4},{"area":"Lower-body strength","keys":["legs","hingeStrength"],"type":"strength","cue":"Hinge from hips with neutral spine and soft knees; control the return.","code":"B","name":"Bodyweight hip hinge","equipment":"Bodyweight","home":true,"advanced":false,"dose":"2 × 8","minutes":4},{"area":"Lower-body strength","keys":["legs","hingeStrength"],"type":"strength","cue":"Hinge from hips with neutral spine and soft knees; control the return.","code":"D","name":"Light dumbbell Romanian deadlift","equipment":"Light dumbbells","home":true,"advanced":false,"dose":"2 × 8","minutes":4},{"area":"Lower-body strength","keys":["legs","hingeStrength"],"type":"strength","cue":"Hinge from hips with neutral spine and soft knees; control the return.","code":"G","name":"Barbell Romanian deadlift","equipment":"Gym weights","home":false,"advanced":true,"dose":"2 × 8","minutes":4},{"area":"Lower-body strength","keys":["legs","hingeStrength"],"type":"strength","cue":"Hinge from hips with neutral spine and soft knees; control the return.","code":"G","name":"Trap-bar deadlift","equipment":"Gym weights","home":false,"advanced":true,"dose":"2 × 8","minutes":4},{"area":"Lower-body strength","keys":["legs","hingeStrength"],"type":"strength","cue":"Hinge from hips with neutral spine and soft knees; control the return.","code":"G","name":"Kettlebell deadlift","equipment":"Gym weights","home":false,"advanced":true,"dose":"2 × 8","minutes":4},{"area":"Lower-body strength","keys":["legs","hingeStrength"],"type":"strength","cue":"Hinge from hips with neutral spine and soft knees; control the return.","code":"G","name":"Kettlebell Romanian deadlift","equipment":"Gym weights","home":false,"advanced":true,"dose":"2 × 8","minutes":4},{"area":"Lower-body strength","keys":["legs","hingeStrength"],"type":"strength","cue":"Hinge from hips with neutral spine and soft knees; control the return.","code":"D","name":"Kickstand dumbbell RDL","equipment":"Light dumbbells","home":true,"advanced":false,"dose":"2 × 8","minutes":4},{"area":"Lower-body strength","keys":["legs","hingeStrength"],"type":"strength","cue":"Hinge from hips with neutral spine and soft knees; control the return.","code":"D","name":"Light single-leg RDL","equipment":"Light dumbbells","home":true,"advanced":false,"dose":"2 × 8","minutes":4},{"area":"Lower-body strength","keys":["legs","hingeStrength"],"type":"strength","cue":"Hinge from hips with neutral spine and soft knees; control the return.","code":"H","name":"Supported single-leg hip hinge","equipment":"Household support","home":true,"advanced":false,"dose":"2 × 8","minutes":4},{"area":"Lower-body strength","keys":["legs","hingeStrength"],"type":"strength","cue":"Hinge from hips with neutral spine and soft knees; control the return.","code":"R","name":"Band good morning","equipment":"Resistance band","home":true,"advanced":false,"dose":"2 × 8","minutes":4},{"area":"Lower-body strength","keys":["legs","hingeStrength"],"type":"strength","cue":"Hinge from hips with neutral spine and soft knees; control the return.","code":"C","name":"Cable pull-through","equipment":"Cable","home":false,"advanced":false,"dose":"2 × 8","minutes":4},{"area":"Lower-body strength","keys":["legs","hingeStrength"],"type":"strength","cue":"Hinge from hips with neutral spine and soft knees; control the return.","code":"G","name":"Barbell hip thrust","equipment":"Gym weights","home":false,"advanced":true,"dose":"2 × 8","minutes":4},{"area":"Lower-body strength","keys":["legs","posteriorChain"],"type":"strength","cue":"Keep hips level and control hamstring loading; no forced range.","code":"B","name":"Glute bridge march","equipment":"Bodyweight","home":true,"advanced":false,"dose":"2 × 8","minutes":4},{"area":"Lower-body strength","keys":["legs","posteriorChain"],"type":"strength","cue":"Keep hips level and control hamstring loading; no forced range.","code":"B","name":"Long-lever glute bridge","equipment":"Bodyweight","home":true,"advanced":false,"dose":"2 × 8","minutes":4},{"area":"Lower-body strength","keys":["legs","posteriorChain"],"type":"strength","cue":"Keep hips level and control hamstring loading; no forced range.","code":"B","name":"Hamstring bridge isometric","equipment":"Bodyweight","home":true,"advanced":false,"dose":"2 × 15–20 sec","minutes":4},{"area":"Lower-body strength","keys":["legs","posteriorChain"],"type":"strength","cue":"Keep hips level and control hamstring loading; no forced range.","code":"S","name":"Slider hamstring curl","equipment":"Sliders","home":false,"advanced":false,"dose":"2 × 8","minutes":4},{"area":"Lower-body strength","keys":["legs","posteriorChain"],"type":"strength","cue":"Keep hips level and control hamstring loading; no forced range.","code":"M","name":"Lying hamstring curl","equipment":"Machine","home":false,"advanced":false,"dose":"2 × 8","minutes":4},{"area":"Lower-body strength","keys":["legs","posteriorChain"],"type":"strength","cue":"Keep hips level and control hamstring loading; no forced range.","code":"M","name":"Single-leg hamstring curl","equipment":"Machine","home":false,"advanced":false,"dose":"2 × 8","minutes":4},{"area":"Lower-body strength","keys":["legs","posteriorChain"],"type":"strength","cue":"Keep hips level and control hamstring loading; no forced range.","code":"B","name":"Hamstring walkout","equipment":"Bodyweight","home":true,"advanced":false,"dose":"2 × 8","minutes":4},{"area":"Lower-body strength","keys":["legs","posteriorChain"],"type":"strength","cue":"Keep hips level and control hamstring loading; no forced range.","code":"E","name":"Bench hip thrust","equipment":"Bench/box","home":false,"advanced":false,"dose":"2 × 8","minutes":4},{"area":"Lower-body strength","keys":["legs","posteriorChain"],"type":"strength","cue":"Keep hips level and control hamstring loading; no forced range.","code":"B","name":"Prone bodyweight hamstring curl","equipment":"Bodyweight","home":true,"advanced":false,"dose":"2 × 8","minutes":4},{"area":"Lower-body strength","keys":["legs","kneeStrength"],"type":"strength","cue":"Use controlled knee motion and pain-free depth; no forced extension.","code":"R","name":"Band terminal knee extension","equipment":"Resistance band","home":true,"advanced":false,"dose":"2 × 8","minutes":4},{"area":"Lower-body strength","keys":["legs","kneeStrength"],"type":"strength","cue":"Use controlled knee motion and pain-free depth; no forced extension.","code":"B","name":"Straight-leg raise","equipment":"Bodyweight","home":true,"advanced":false,"dose":"2 × 8","minutes":4},{"area":"Lower-body strength","keys":["legs","kneeStrength"],"type":"strength","cue":"Use controlled knee motion and pain-free depth; no forced extension.","code":"B","name":"Quad set isometric","equipment":"Bodyweight","home":true,"advanced":false,"dose":"2 × 15–20 sec","minutes":4},{"area":"Lower-body strength","keys":["legs","kneeStrength"],"type":"strength","cue":"Use controlled knee motion and pain-free depth; no forced extension.","code":"M","name":"Leg extension machine","equipment":"Machine","home":false,"advanced":false,"dose":"2 × 8","minutes":4},{"area":"Lower-body power & plyometrics","keys":["power","landing"],"type":"landing","cue":"Land softly with hips and knees flexed, stable feet and controlled trunk; reset every rep.","code":"B","name":"Snap-down landing","equipment":"Bodyweight","home":true,"advanced":false,"dose":"2 × 3","minutes":3},{"area":"Lower-body power & plyometrics","keys":["power","landing"],"type":"landing","cue":"Land softly with hips and knees flexed, stable feet and controlled trunk; reset every rep.","code":"B","name":"Squat-to-stick landing","equipment":"Bodyweight","home":true,"advanced":false,"dose":"2 × 3","minutes":3},{"area":"Lower-body power & plyometrics","keys":["power","landing"],"type":"landing","cue":"Land softly with hips and knees flexed, stable feet and controlled trunk; reset every rep.","code":"B","name":"Split-stance snap-down","equipment":"Bodyweight","home":true,"advanced":false,"dose":"2 × 3","minutes":3},{"area":"Lower-body power & plyometrics","keys":["power","landing"],"type":"landing","cue":"Land softly with hips and knees flexed, stable feet and controlled trunk; reset every rep.","code":"B","name":"Lateral step-to-stick","equipment":"Bodyweight","home":true,"advanced":false,"dose":"2 × 3","minutes":3},{"area":"Lower-body power & plyometrics","keys":["power","landing"],"type":"landing","cue":"Land softly with hips and knees flexed, stable feet and controlled trunk; reset every rep.","code":"B","name":"Single-leg step-to-stick","equipment":"Bodyweight","home":true,"advanced":false,"dose":"2 × 3","minutes":3},{"area":"Lower-body power & plyometrics","keys":["power","landing"],"type":"landing","cue":"Land softly with hips and knees flexed, stable feet and controlled trunk; reset every rep.","code":"B","name":"Forward hop-and-stick","equipment":"Bodyweight","home":true,"advanced":false,"dose":"2 × 3","minutes":3},{"area":"Lower-body power & plyometrics","keys":["power","landing"],"type":"landing","cue":"Land softly with hips and knees flexed, stable feet and controlled trunk; reset every rep.","code":"B","name":"Backward hop-and-stick","equipment":"Bodyweight","home":true,"advanced":false,"dose":"2 × 3","minutes":3},{"area":"Lower-body power & plyometrics","keys":["power","landing"],"type":"landing","cue":"Land softly with hips and knees flexed, stable feet and controlled trunk; reset every rep.","code":"B","name":"Single-leg lateral hop-and-stick","equipment":"Bodyweight","home":true,"advanced":false,"dose":"2 × 3","minutes":3},{"area":"Lower-body power & plyometrics","keys":["power","landing"],"type":"landing","cue":"Land softly with hips and knees flexed, stable feet and controlled trunk; reset every rep.","code":"E","name":"Low step-off landing","equipment":"Bench/box","home":false,"advanced":false,"dose":"2 × 3","minutes":3},{"area":"Lower-body power & plyometrics","keys":["power","landing","rotationalPower"],"type":"landing","cue":"Land softly with hips and knees flexed, stable feet and controlled trunk; reset every rep.","code":"B","name":"Quarter-turn hop-and-stick","equipment":"Bodyweight","home":true,"advanced":false,"dose":"2 × 3","minutes":3},{"area":"Lower-body power & plyometrics","keys":["power","jumpPower"],"type":"power","cue":"Use low volume and full recovery; jump only when cleared, land quietly and reset.","code":"B","name":"Countermovement jump","equipment":"Bodyweight","home":true,"advanced":false,"dose":"3 × 3","minutes":4},{"area":"Lower-body power & plyometrics","keys":["power","jumpPower"],"type":"power","cue":"Use low volume and full recovery; jump only when cleared, land quietly and reset.","code":"B","name":"Pause squat jump","equipment":"Bodyweight","home":true,"advanced":false,"dose":"3 × 3","minutes":4},{"area":"Lower-body power & plyometrics","keys":["power","jumpPower"],"type":"power","cue":"Use low volume and full recovery; jump only when cleared, land quietly and reset.","code":"B","name":"Broad jump and stick","equipment":"Bodyweight","home":true,"advanced":false,"dose":"3 × 3","minutes":4},{"area":"Lower-body power & plyometrics","keys":["power","jumpPower"],"type":"power","cue":"Use low volume and full recovery; jump only when cleared, land quietly and reset.","code":"B","name":"Lateral two-foot jump","equipment":"Bodyweight","home":true,"advanced":false,"dose":"3 × 3","minutes":4},{"area":"Lower-body power & plyometrics","keys":["power","jumpPower"],"type":"power","cue":"Use low volume and full recovery; jump only when cleared, land quietly and reset.","code":"B","name":"Low pogo hops","equipment":"Bodyweight","home":true,"advanced":false,"dose":"3 × 3","minutes":4},{"area":"Lower-body power & plyometrics","keys":["power","jumpPower"],"type":"power","cue":"Use low volume and full recovery; jump only when cleared, land quietly and reset.","code":"B","name":"Forward pogo hops","equipment":"Bodyweight","home":true,"advanced":false,"dose":"3 × 3","minutes":4},{"area":"Lower-body power & plyometrics","keys":["power","jumpPower"],"type":"power","cue":"Use low volume and full recovery; jump only when cleared, land quietly and reset.","code":"B","name":"Side-to-side pogo hops","equipment":"Bodyweight","home":true,"advanced":false,"dose":"3 × 3","minutes":4},{"area":"Lower-body power & plyometrics","keys":["power","jumpPower","rotationalPower"],"type":"power","cue":"Use low volume and full recovery; jump only when cleared, land quietly and reset.","code":"B","name":"Split-stance jump and stick","equipment":"Bodyweight","home":true,"advanced":false,"dose":"3 × 3","minutes":4},{"area":"Lower-body power & plyometrics","keys":["power","jumpPower"],"type":"power","cue":"Use low volume and full recovery; jump only when cleared, land quietly and reset.","code":"B","name":"Single-leg vertical hop","equipment":"Bodyweight","home":true,"advanced":true,"dose":"3 × 3","minutes":4},{"area":"Lower-body power & plyometrics","keys":["power","jumpPower"],"type":"power","cue":"Use low volume and full recovery; jump only when cleared, land quietly and reset.","code":"B","name":"Single-leg broad hop","equipment":"Bodyweight","home":true,"advanced":true,"dose":"3 × 3","minutes":4},{"area":"Lower-body power & plyometrics","keys":["power","jumpPower"],"type":"power","cue":"Use low volume and full recovery; jump only when cleared, land quietly and reset.","code":"B","name":"Skater jump","equipment":"Bodyweight","home":true,"advanced":false,"dose":"3 × 3","minutes":4},{"area":"Lower-body power & plyometrics","keys":["power","jumpPower"],"type":"power","cue":"Use low volume and full recovery; jump only when cleared, land quietly and reset.","code":"E","name":"Low lateral box jump","equipment":"Bench/box","home":false,"advanced":true,"dose":"3 × 3","minutes":4},{"area":"Lower-body power & plyometrics","keys":["power","jumpPower"],"type":"power","cue":"Use low volume and full recovery; jump only when cleared, land quietly and reset.","code":"B","name":"Repeated low squat jumps","equipment":"Bodyweight","home":true,"advanced":true,"dose":"3 × 3","minutes":4},{"area":"Lower-body power & plyometrics","keys":["power","jumpPower"],"type":"power","cue":"Use low volume and full recovery; jump only when cleared, land quietly and reset.","code":"B","name":"Two-foot line hops","equipment":"Bodyweight","home":true,"advanced":false,"dose":"3 × 3","minutes":4},{"area":"Lower-body power & plyometrics","keys":["power","jumpPower"],"type":"power","cue":"Use low volume and full recovery; jump only when cleared, land quietly and reset.","code":"B","name":"Single-leg line hops","equipment":"Bodyweight","home":true,"advanced":true,"dose":"3 × 3","minutes":4},{"area":"Lower-body power & plyometrics","keys":["power","agility"],"type":"power","cue":"Use short controlled efforts; brake with hips back, then reset and recover.","code":"B","name":"Athletic stance acceleration step","equipment":"Bodyweight","home":true,"advanced":false,"dose":"3 × 3–5 sec","minutes":4},{"area":"Lower-body power & plyometrics","keys":["power","agility"],"type":"power","cue":"Use short controlled efforts; brake with hips back, then reset and recover.","code":"B","name":"Falling-start acceleration","equipment":"Bodyweight","home":true,"advanced":false,"dose":"3 × 3–5 sec","minutes":4},{"area":"Lower-body power & plyometrics","keys":["power","agility"],"type":"power","cue":"Use short controlled efforts; brake with hips back, then reset and recover.","code":"B","name":"Lateral shuffle and stop","equipment":"Bodyweight","home":true,"advanced":false,"dose":"3 × 3–5 sec","minutes":4},{"area":"Lower-body power & plyometrics","keys":["power","agility"],"type":"power","cue":"Use short controlled efforts; brake with hips back, then reset and recover.","code":"B","name":"Crossover step and stop","equipment":"Bodyweight","home":true,"advanced":false,"dose":"3 × 3–5 sec","minutes":4},{"area":"Lower-body power & plyometrics","keys":["power","agility"],"type":"power","cue":"Use short controlled efforts; brake with hips back, then reset and recover.","code":"B","name":"Forward run-to-stop","equipment":"Bodyweight","home":true,"advanced":true,"dose":"3 × 3–5 sec","minutes":4},{"area":"Lower-body power & plyometrics","keys":["power","agility"],"type":"power","cue":"Use short controlled efforts; brake with hips back, then reset and recover.","code":"B","name":"Backpedal-to-stop","equipment":"Bodyweight","home":true,"advanced":false,"dose":"3 × 3–5 sec","minutes":4},{"area":"Lower-body power & plyometrics","keys":["power","agility"],"type":"power","cue":"Use short controlled efforts; brake with hips back, then reset and recover.","code":"B","name":"45-degree cut and stick","equipment":"Bodyweight","home":true,"advanced":true,"dose":"3 × 3–5 sec","minutes":4},{"area":"Lower-body power & plyometrics","keys":["power","agility"],"type":"power","cue":"Use short controlled efforts; brake with hips back, then reset and recover.","code":"B","name":"90-degree cut and stick","equipment":"Bodyweight","home":true,"advanced":true,"dose":"3 × 3–5 sec","minutes":4},{"area":"Lower-body power & plyometrics","keys":["power","agility"],"type":"power","cue":"Use short controlled efforts; brake with hips back, then reset and recover.","code":"B","name":"Deceleration split-step","equipment":"Bodyweight","home":true,"advanced":false,"dose":"3 × 3","minutes":4},{"area":"Lower-body power & plyometrics","keys":["power","agility"],"type":"power","cue":"Use short controlled efforts; brake with hips back, then reset and recover.","code":"B","name":"Wall acceleration march","equipment":"Bodyweight","home":true,"advanced":false,"dose":"3 × 3–5 sec","minutes":4},{"area":"Lower-body power & plyometrics","keys":["power","rotationalPower"],"type":"power","cue":"Use a light medicine ball, safe space and full recovery; only when cleared for explosive throwing and catching.","code":"P","name":"Medicine ball rotational scoop toss","equipment":"Medicine ball","home":false,"advanced":true,"dose":"3 × 3","minutes":4},{"area":"Lower-body power & plyometrics","keys":["power","rotationalPower"],"type":"power","cue":"Use a light medicine ball, safe space and full recovery; only when cleared for explosive throwing and catching.","code":"P","name":"Medicine ball standing side toss","equipment":"Medicine ball","home":false,"advanced":true,"dose":"3 × 3","minutes":4},{"area":"Lower-body power & plyometrics","keys":["power","rotationalPower"],"type":"power","cue":"Use a light medicine ball, safe space and full recovery; only when cleared for explosive throwing and catching.","code":"P","name":"Medicine ball split-stance side toss","equipment":"Medicine ball","home":false,"advanced":true,"dose":"3 × 3","minutes":4},{"area":"Lower-body power & plyometrics","keys":["power","rotationalPower"],"type":"power","cue":"Use a light medicine ball, safe space and full recovery; only when cleared for explosive throwing and catching.","code":"P","name":"Medicine ball step-behind rotational toss","equipment":"Medicine ball","home":false,"advanced":true,"dose":"3 × 3","minutes":4},{"area":"Lower-body power & plyometrics","keys":["power","rotationalPower"],"type":"power","cue":"Use a light medicine ball, safe space and full recovery; only when cleared for explosive throwing and catching.","code":"P","name":"Medicine ball half-kneeling rotational toss","equipment":"Medicine ball","home":false,"advanced":true,"dose":"3 × 3","minutes":4},{"area":"Lower-body power & plyometrics","keys":["power","rotationalPower"],"type":"power","cue":"Use a light medicine ball, safe space and full recovery; only when cleared for explosive throwing and catching.","code":"P","name":"Medicine ball chest pass","equipment":"Medicine ball","home":false,"advanced":true,"dose":"3 × 3","minutes":4},{"area":"Lower-body power & plyometrics","keys":["power","rotationalPower"],"type":"power","cue":"Use a light medicine ball, safe space and full recovery; only when cleared for explosive throwing and catching.","code":"P","name":"Medicine ball overhead slam","equipment":"Medicine ball","home":false,"advanced":true,"dose":"3 × 3","minutes":4},{"area":"Ankle & foot","keys":["ankle","ankleMobility"],"type":"mobility","cue":"Keep heel planted and knee aligned; move gently through comfortable range.","code":"W","name":"Knee-to-wall ankle rocks","equipment":"Wall","home":true,"advanced":false,"dose":"2 × 8","minutes":3},{"area":"Ankle & foot","keys":["ankle","ankleMobility"],"type":"mobility","cue":"Keep heel planted and knee aligned; move gently through comfortable range.","code":"B","name":"Half-kneeling ankle dorsiflexion rocks","equipment":"Bodyweight","home":true,"advanced":false,"dose":"2 × 8","minutes":3},{"area":"Ankle & foot","keys":["ankle","ankleMobility"],"type":"mobility","cue":"Keep heel planted and knee aligned; move gently through comfortable range.","code":"B","name":"Seated ankle circles","equipment":"Bodyweight","home":true,"advanced":false,"dose":"2 × 8","minutes":3},{"area":"Ankle & foot","keys":["ankle","ankleMobility"],"type":"mobility","cue":"Keep heel planted and knee aligned; move gently through comfortable range.","code":"B","name":"Ankle alphabet","equipment":"Bodyweight","home":true,"advanced":false,"dose":"2 × 8","minutes":3},{"area":"Ankle & foot","keys":["ankle","ankleMobility"],"type":"mobility","cue":"Keep heel planted and knee aligned; move gently through comfortable range.","code":"W","name":"Standing straight-knee calf stretch","equipment":"Wall","home":true,"advanced":false,"dose":"2 × 20 sec/side","minutes":3},{"area":"Ankle & foot","keys":["ankle","ankleMobility"],"type":"mobility","cue":"Keep heel planted and knee aligned; move gently through comfortable range.","code":"W","name":"Standing bent-knee calf stretch","equipment":"Wall","home":true,"advanced":false,"dose":"2 × 20 sec/side","minutes":3},{"area":"Ankle & foot","keys":["ankle","ankleMobility"],"type":"mobility","cue":"Keep heel planted and knee aligned; move gently through comfortable range.","code":"B","name":"Seated active ankle dorsiflexion","equipment":"Bodyweight","home":true,"advanced":false,"dose":"2 × 8","minutes":3},{"area":"Ankle & foot","keys":["ankle","ankleStrength"],"type":"strength","cue":"Use slow controlled ankle motion and stable foot contact; avoid rolling outward.","code":"B","name":"Double-leg calf raise","equipment":"Bodyweight","home":true,"advanced":false,"dose":"2 × 8","minutes":4},{"area":"Ankle & foot","keys":["ankle","ankleStrength"],"type":"strength","cue":"Use slow controlled ankle motion and stable foot contact; avoid rolling outward.","code":"H","name":"Supported single-leg calf raise","equipment":"Household support","home":true,"advanced":false,"dose":"2 × 8","minutes":4},{"area":"Ankle & foot","keys":["ankle","ankleStrength"],"type":"strength","cue":"Use slow controlled ankle motion and stable foot contact; avoid rolling outward.","code":"B","name":"Seated calf raise","equipment":"Bodyweight","home":true,"advanced":false,"dose":"2 × 8","minutes":4},{"area":"Ankle & foot","keys":["ankle","ankleStrength"],"type":"strength","cue":"Use slow controlled ankle motion and stable foot contact; avoid rolling outward.","code":"D","name":"Light dumbbell calf raise","equipment":"Light dumbbells","home":true,"advanced":false,"dose":"2 × 8","minutes":4},{"area":"Ankle & foot","keys":["ankle","ankleStrength"],"type":"strength","cue":"Use slow controlled ankle motion and stable foot contact; avoid rolling outward.","code":"R","name":"Band ankle dorsiflexion","equipment":"Resistance band","home":true,"advanced":false,"dose":"2 × 8","minutes":4},{"area":"Ankle & foot","keys":["ankle","ankleStrength"],"type":"strength","cue":"Use slow controlled ankle motion and stable foot contact; avoid rolling outward.","code":"R","name":"Band ankle plantarflexion","equipment":"Resistance band","home":true,"advanced":false,"dose":"2 × 8","minutes":4},{"area":"Ankle & foot","keys":["ankle","ankleStrength"],"type":"strength","cue":"Use slow controlled ankle motion and stable foot contact; avoid rolling outward.","code":"R","name":"Band ankle inversion","equipment":"Resistance band","home":true,"advanced":false,"dose":"2 × 8","minutes":4},{"area":"Ankle & foot","keys":["ankle","ankleStrength"],"type":"strength","cue":"Use slow controlled ankle motion and stable foot contact; avoid rolling outward.","code":"R","name":"Band ankle eversion","equipment":"Resistance band","home":true,"advanced":false,"dose":"2 × 8","minutes":4},{"area":"Ankle & foot","keys":["ankle","ankleStrength"],"type":"strength","cue":"Use slow controlled ankle motion and stable foot contact; avoid rolling outward.","code":"W","name":"Wall tibialis raise","equipment":"Wall","home":true,"advanced":false,"dose":"2 × 8","minutes":4},{"area":"Ankle & foot","keys":["ankle","footControl"],"type":"control","cue":"Maintain heel, big-toe and little-toe contact; move slowly without gripping floor excessively.","code":"B","name":"Short-foot exercise","equipment":"Bodyweight","home":true,"advanced":false,"dose":"2 × 8","minutes":3},{"area":"Ankle & foot","keys":["ankle","footControl"],"type":"control","cue":"Maintain heel, big-toe and little-toe contact; move slowly without gripping floor excessively.","code":"B","name":"Toe yoga","equipment":"Bodyweight","home":true,"advanced":false,"dose":"2 × 8","minutes":3},{"area":"Ankle & foot","keys":["ankle","footControl"],"type":"control","cue":"Maintain heel, big-toe and little-toe contact; move slowly without gripping floor excessively.","code":"B","name":"Toe spread and hold","equipment":"Bodyweight","home":true,"advanced":false,"dose":"2 × 15–20 sec","minutes":3},{"area":"Ankle & foot","keys":["ankle","footControl"],"type":"control","cue":"Maintain heel, big-toe and little-toe contact; move slowly without gripping floor excessively.","code":"H","name":"Supported single-leg balance","equipment":"Household support","home":true,"advanced":false,"dose":"2 × 15–20 sec","minutes":3}];
const EXTRA_GROUPS={"chest":"Chest strength","bicepsStrength":"Biceps strength","triceps":"Triceps strength","coreAntiRotation":"Anti-rotation core strength","coreRotation":"Rotational core strength","hipStrength":"Hip strength","squatStrength":"Squat strength","unilateralStrength":"Unilateral leg strength","hingeStrength":"Hip hinge strength","posteriorChain":"Posterior-chain strength","kneeStrength":"Knee strength","landing":"Landing and deceleration","jumpPower":"Jump power","agility":"Agility and deceleration","rotationalPower":"Rotational power","ankle":"Ankle and foot","ankleMobility":"Ankle mobility","ankleStrength":"Ankle strength","footControl":"Foot control"};
for(const [key,title] of Object.entries(EXTRA_GROUPS))if(!LIB[key])LIB[key]={title,exercises:[]};
// Reuse existing library entries for a balanced scapular strengthening session.
// These are movement-family selections, not new exercises or a diagnosis-specific rehab protocol.
const scapDrill=name=>{
 const e=EXPANDED_BANK.find(d=>d.name===name);
 if(!e)throw Error('Missing scapular drill: '+name);
 return {...exercise(e.name,e.cue,e.dose,e.minutes),code:e.code,home:e.home,advanced:e.advanced};
};
LIB.scapStrength={title:'Scapular strength & stability',exercises:[
 TARGETS.wallAngel[2][0],
 scapDrill('Quadruped scapular push-up'),
 TARGETS.trapY[2][0],
 TARGETS.trapT[2][0],
 LIB.shoulder.exercises[2],
 LIB.shoulder.exercises[0],
 scapDrill('Supine dumbbell serratus punch'),
 scapDrill('Prone W raise'),
 scapDrill('Wall scapular clock'),
 scapDrill('Band face pull')
]};
// Stability targets use control-focused drills from the existing bank.
const STABILITY_GROUPS={
 shoulderStability:['Shoulder stability',['Band ER walkout isometric','Band IR walkout isometric','Side-lying ER isometric hold','Wall scapular clock']],
 hipStability:['Hip / pelvic stability',['Supported single-leg balance','Controlled step-down','Side-lying hip abduction','Fire hydrant','Split squat isometric hold']],
 kneeStability:['Knee stability',['Supported single-leg balance','Controlled step-down','Supported split squat','Split squat isometric hold']],
 ankleStability:['Ankle stability',['Supported single-leg balance','Short-foot exercise','Supported single-leg calf raise','Toe spread and hold']],
 singleLegStability:['Single-leg stability',['Supported single-leg balance','Controlled step-down','Supported single-leg squat','Split squat isometric hold']],
 wristStability:['Wrist / forearm stability',[]],
 elbowStability:['Elbow stability',[]]
};
for(const [key,[title,names]] of Object.entries(STABILITY_GROUPS)){
 EXTRA_GROUPS[key]=title;LIB[key]={title,exercises:names.map(scapDrill)};
}
LIB.wristStability.exercises=[
 exercise('Supported wrist isometric hold','Support the forearm, wrist neutral; gently resist motion with the other hand without moving the wrist.','2 × 10 sec/side',3),
 exercise('Supported neutral wrist hold','Support forearm; hold a very light dumbbell without changing wrist position.','2 × 15 sec/side',3)
];
LIB.elbowStability.exercises=[
 exercise('Supported elbow flexion isometric','Support upper arm at side; maintain a comfortable bent elbow with very light self-resistance.','2 × 10 sec/side',3),
 exercise('Supported elbow extension isometric','Keep elbow close to side; maintain a comfortable angle against gentle self-resistance.','2 × 10 sec/side',3)
];
// V2: distinct, curated movement families. All entries come from the existing
// exercise bank; the interpreter never creates unreviewed exercises or diagnoses.
const V2_GROUPS={
 hipLoading:['Hip loading & hinge control',['Supported single-leg hip hinge','Bodyweight hip hinge','Quadruped hip IR rock-back','Controlled step-down','Split squat isometric hold']],
 forceAbsorption:['Force absorption & controlled braking',['Lateral step-to-stick','Single-leg step-to-stick','Controlled step-down','Tempo bodyweight squat','Supported split squat']],
 lowerEccentric:['Lower-body eccentric control',['Tempo bodyweight squat','Controlled step-down','Light dumbbell Romanian deadlift','Supported single-leg hip hinge','Hamstring walkout']],
 shoulderEccentric:['Shoulder eccentric control',['Band ER eccentric return','Band IR eccentric return']],
 wristEccentric:['Forearm eccentric control',['Eccentric wrist extension','Eccentric wrist flexion']],
 lowerIsometric:['Lower-body isometric strength',['Wall sit','Split squat isometric hold','Hamstring bridge isometric','Quad set isometric']],
 shoulderIsometric:['Shoulder isometric strength',['Band ER walkout isometric','Band IR walkout isometric','Side-lying ER isometric hold','Prone scapular retraction hold']],
 trunkIsometric:['Trunk isometric control',['Kneeling forearm plank','Short-lever side plank','Pallof press hold','Forearm plank']],
 armEndurance:['Arm muscular endurance',['Band ER eccentric return','Band IR eccentric return','Wall push-up plus','Band serratus punch','Standing band row']],
 lowerEndurance:['Lower-body muscular endurance',['Bodyweight squat','Chair sit-to-stand','Glute bridge march','Supported split squat','Double-leg calf raise']],
 trunkEndurance:['Trunk muscular endurance',['Dead bug bent-knee march','Kneeling forearm plank','Short-lever side plank','Bird dog leg only']],
 coordination:['Movement coordination',['Bird dog','Dead bug opposite arm and leg','Wall acceleration march','Lateral step-to-stick']],
 separationControl:['Hip–trunk rotational control',['Half-kneeling Pallof press','Split-stance Pallof press','Standing band rotation','Half-kneeling band chop','Bird dog leg only']],
 postureControl:['Posture & trunk control',['Dead bug heel slide','Bird dog leg only','Kneeling forearm plank','Short-lever side plank','Light suitcase carry']]
};
for(const [key,[title,names]] of Object.entries(V2_GROUPS)){
 EXTRA_GROUPS[key]=title;
 LIB[key]={title,exercises:names.map(name=>{
  // Standing band row is the home adaptation of an existing approved base drill.
  if(name==='Standing band row')return {...exercise(name,'Light band, elbows close. Use smooth controlled repetitions.','2 × 10',3),code:'R',home:true};
  const e=scapDrill(name),bank=EXPANDED_BANK.find(d=>d.name===name);
  return {...e,type:bank.type};
 })};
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

// Local, conservative coaching-language interpreter. No external AI or patient data transfer.
// Normalize only known domain aliases; never invent a diagnosis or use unconstrained fuzzy matches.
function normalizeCoachingText(value){
 return String(value??'').toLowerCase().normalize('NFKC')
  .replace(/[–—]/g,'-')
  .replace(/[’‘]/g,"'")
  .replace(/\bscaps?\b|\bscapulae?\b|\bshoulder blades?\b|\bscapular?e\b/g,'scapular')
  .replace(/\bscap(?:ular)?[ -]?stabil(?:ty|tiy)\b/g,'scapular stability')
  .replace(/\bscapular instabil(?:ty|tiy)\b/g,'scapular instability')
  .replace(/\b(?:tspine|t[ -]spine|thorasic|thorasic spine)\b/g,'thoracic spine')
  .replace(/\b(?:rom|range of motion)\b/g,'mobility')
  .replace(/\b(?:gird|glenohumeral internal rotation deficit)\b/g,'shoulder internal rotation mobility deficit')
  .replace(/\b(?:lower|low|bottom) traps?\b/g,'lower trapezius')
  .replace(/\b(?:middle|mid) traps?\b/g,'middle trapezius')
  .replace(/\bglute med\b/g,'glute medius')
  .replace(/\b(?:rotator cuff|r[ -]?cuff)\b/g,'rotator cuff')
  .replace(/\b(?:med ball|medball|mb throw[s]?)\b/g,'medicine ball')
  .replace(/\b(?:decel|decceleration)\b/g,'deceleration')
  .replace(/\b(?:accel)\b/g,'acceleration')
  .replace(/\b(?:rear|drive|back)[ -](?=hip\b|leg\b|knee\b|foot\b|ankle\b)/g,'trail ')
  .replace(/\b(?:stride|front)[ -](?=hip\b|leg\b|knee\b|foot\b|ankle\b)/g,'lead ')
  .replace(/\b(?:muscular stamina|work capacity)\b/g,'muscular endurance')
  .replace(/\b(?:rfd|rate of force development)\b/g,'explosive power');
}
// Keep restrictions out of positive goal recognition, but retain them for filtering.
function splitCoachingClauses(value){
 const normalized=normalizeCoachingText(value)
  .replace(/\b(stabil(?:ity|ization)|balance|control)\s+(?:in|of|through)\s+((?:(?:the|his|her|left|right|lead|trail|trailing|front|back)\s+)*(?:hips?|shoulders?|scapular|ankles?|knees?|core|trunk|feet|foot|wrists?|forearms?|single[- ]legs?))((?:\s*(?:,\s*(?:and\s+)?|\s+and\s+|\s*&\s*)(?:(?:the|his|her|left|right|lead|trail|trailing|front|back)\s+)*(?:hips?|shoulders?|scapular|ankles?|knees?|core|trunk|feet|foot|wrists?|forearms?|single[- ]legs?)\b(?!\s+(?:strength|mobility|pain|rotation|injury|flexion|extension|weakness|stability)))+)/g,
   (_,intent,first,rest)=>intent+' in '+first+rest.replace(/\s*(?:,\s*(?:and\s+)?|\s+and\s+|\s*&\s*)/g,'; '+intent+' in '));
 return normalized.split(/[\n;,]+|[.!?](?=\s|$)|\s+(?:but|however)\s+|\s+(?:and\s+)?(?=(?:now\s+)?(?:needs?\b|wants?\b|focus on\b|include\b|goal\s*:|primary goal\b|currently\b|still has\b|still experiencing\b|currently experiencing\b|currently has\b))|\s+(?=(?:no|without|avoid|skip|not cleared for)\s+(?:any\s+)?(?:overhead|bands?|j[\s-]*bands?|jump\w*|plyo\w*|hops?|medicine ball|med ball))|\s+and\s+(?=(?:left |right |weak |poor |limited |tight )?(?:hips?\b|shoulders?\b|scapular\b|thoracic\b|ankles?\b|knees?\b|core\b|legs?\b|elbow\b|forearm\b|serratus\b|lower trapezius\b|middle trapezius\b))/)
 .map(v=>v.trim().replace(/^(?:[-*•]\s+|\d+[.)]\s+)/,'')).filter(Boolean);
}
const limitationClause=/^(?:please\s+)?(?:no\b(?!\s+(?:pain|soreness)\b)|without\b|avoid\b|skip\b|do not\b|don't\b|cannot\b|can't\b|not cleared\b|not allowed\b|contraindicated\b|restrictions?\s*:)/;
// "Can't control the lead leg" is an observation; "can't squat" stays a restriction.
const observationClause=/^(?:he |she |they )?(?:cannot|can't|can not)\s+(?:control|stabilize|maintain|keep (?:his |her |their )?(?:balance|posture|pelvis|trunk)|get into (?:his |her |their |the )?(?:trail|lead|hip)|load (?:his |her |their |the )?(?:trail|lead|hip)|absorb force)\b/;
const isRestriction=c=>(limitationClause.test(c)&&!observationClause.test(c))||/^(?:bodyweight[- ]only|only bodyweight|no equipment|without equipment)\b/.test(c);
const resolvedClause=/\b(?:no (?:issues?|problems?|deficits?|limitations?|weakness) (?:with|in)|(?:normal|adequate|good|full) (?:hip |shoulder |scapular |thoracic |ankle )?(?:mobility|strength|stability)|(?:resolved|not a concern|no longer an issue))\b/;
const historyMarker=/\b(?:history of|hx(?: of)?|previous(?:ly)?|past|prior|former|used to have|had|recovered from|resolved|no longer (?:has|experiences|hurts))\b/;
const injuryMarker=/\b(?:pain(?:ful|s)?|hurts?|hurting|discomfort|aggravat\w*|irritat\w*|provok\w*|sore|tend(?:on)?(?:initis|onitis|inopathy)|tendon|injur\w*|soreness|surgery|strain|sprain|tear|impingement|dislocation|fracture|symptoms?|bicep[s]?|labrum|ucl|acl|mcl|pcl|meniscus|tommy john|concussion)\b/;
const currentMarker=/\b(?:current(?:ly)?|ongoing|still (?:has|experienc\w*|hurts|painful)|recurr\w*|flare[ -]?up|aggravated|today|now hurts|now painful)\b/;
const objectiveMarker=/\b(?:needs?|wants?|improve|develop|increase|build|strengthen|focus on|goal|priority|work on)\b/;
// Phrase-level intent rules extend technical terms with baseball coaching observations.
function v2Objectives(c){
 const result=[];
 const add=(key,broad)=>{if(!result.some(g=>g.key===key))result.push({key,broad});};
 const hip=/\b(?:hips?|pelvis|glutes?|groin)\b/.test(c);
 const arm=/\b(?:arms?|shoulders?|throwing arm|rotator cuff|scapular)\b/.test(c);
 const leg=/\b(?:legs?|lower[- ]body|knees?|quads?|hamstrings?|calves)\b/.test(c);
 const wrist=/\b(?:wrists?|forearms?)\b/.test(c);
 const trunk=/\b(?:core|trunk|abdominals?|torso|posture)\b/.test(c);
 if(/\b(?:load(?:ing)?|sit(?:ting)?|get(?:ting)? into|stay(?:ing)? in|ride|hinge|coil)\b/.test(c)&&hip&&(/\b(?:trail|lead|hip loading|load|loading|hip hinge|hinge|get into|coil)\b/.test(c))){
  add('hipLoading','hip');if(/\b(?:mobility|limited|tight|stiff|restricted|range)\b/.test(c))add(/\b(?:internal rotation|ir)\b/.test(c)?'hipIR':'hip','hip');
 }
 if(/\b(?:lead|trail)\s+leg\b/.test(c)&&/\b(?:control|stabil\w*|wobbl\w*|collapse\w*|buckl\w*|firm|balance|block\w*)\b/.test(c))add('singleLegStability','legs');
 if(/\b(?:absorb(?:ing)? force|force absorption|force accept\w*|braking force|land(?:ing)? softly|brake better|stick the landing)\b/.test(c))add('forceAbsorption','power');
 if(/\b(?:eccentric\w*|negative phase|slow lowering|control(?:led|ling)? (?:the )?lowering)\b/.test(c)){
  if(wrist)add('wristEccentric','forearm');
  else if(arm)add('shoulderEccentric','shoulder');
  if(leg||hip||(!arm&&!wrist&&!trunk))add('lowerEccentric',leg?'legs':hip?'hip':null);
 }
 if(/\b(?:isometric\w*|static strength|hold(?:ing)? position)\b/.test(c)){
  if(arm)add('shoulderIsometric','shoulder');
  if(trunk)add('trunkIsometric','core');
  if(leg||hip)add('lowerIsometric',leg?'legs':'hip');
 }
 if(/\b(?:endurance|stamina|fatigue\w*|tires? (?:easily|quickly)|gets? tired|wears? out|gasses? out|runs? out of gas)\b/.test(c)){
  if(arm)add('armEndurance','shoulder');
  if(trunk)add('trunkEndurance','core');
  if(leg||hip)add('lowerEndurance',leg?'legs':'hip');
  if(!arm&&!trunk&&!leg&&!hip&&!wrist){add('lowerEndurance','legs');add('trunkEndurance','core');}
 }
 if(/\b(?:movement sequencing|kinetic chain|coordination|timing of movements|sync(?:hroniz\w*|ing)? (?:his |her |the )?(?:hips|trunk|body)|connect (?:his |her |the )?(?:lower|upper) body|move(?:s|ment)? out of sync)\b/.test(c)&&!arm)add('coordination',null);
 if(/\b(?:maintain|hold|keep|stay|control|improve)\b/.test(c)&&/\b(?:separation|hip[- ]shoulder separation|hips? and shoulders?)\b/.test(c)&&!/\b(?:power|explosive|velocity|speed)\b/.test(c))add('separationControl','rotationalPower');
 if(/\b(?:loses? posture|posture breaks? down|maintain posture|keep (?:his |her |the )?posture|falls? over|trunk lean|upper body (?:tilts|collapses)|drifts? off line|overstrides?)\b/.test(c))add('postureControl','core');
 if(/\b(?:explosiveness|quick force|explosive power|fast twitch|more pop|more velocity|throw harder)\b/.test(c)&&!arm)add('power',null);
 if(/\b(?:balance|proprioception|motor control|body awareness)\b/.test(c)&&!hip&&!arm&&!leg&&!trunk&&!wrist&&!/\b(?:ankle|foot|feet|elbow|er|ir|ratio)\b/.test(c))add('coordination',null);
 return result;
}
function interpretCoachingText(value){
 const all=splitCoachingClauses(value);
 const restrictions=all.filter(isRestriction);
 const history=[],symptoms=[],clauses=[],objectives=[];
 for(const c of all){
  if(restrictions.includes(c))continue;
  // A past problem is background, not a command to treat it. Current symptoms override history.
  const historical=historyMarker.test(c)&&injuryMarker.test(c)&&!currentMarker.test(c);
  if(historical){history.push(c);continue;}
  if(resolvedClause.test(c)||/\bno (?:current )?(?:pain|soreness|symptoms)\b/.test(c))continue;
  if(injuryMarker.test(c)&&(/\b(?:pain(?:ful|s)?|hurts?|hurting|discomfort|aggravat\w*|irritat\w*|provok\w*|sore|tend(?:on)?(?:initis|onitis|inopathy)|injur\w*|soreness|surgery|strain|sprain|tear|impingement|dislocation|fracture|symptoms?|labrum|ucl|acl|mcl|pcl|meniscus|tommy john|concussion)\b/.test(c)||currentMarker.test(c)))symptoms.push(c);
  else if(objectiveMarker.test(c))objectives.push(c);
  clauses.push(c);
 }
 const text=clauses.join('\n'),goals=[],suppressed=new Set();
 const add=(key,broad,clause)=>{
  if(broad)suppressed.add(broad);
  let existing=goals.find(g=>g.key===key);
  if(!existing){existing={key,sides:[],evidence:[]};goals.push(existing);}
  if(!existing.evidence.includes(clause)&&existing.evidence.length<2)existing.evidence.push(clause);
  const sides=[...clause.matchAll(/\b(left|right)\b|\b(lead|trail|trailing|front|back)\s+(?=(?:hip|leg|knee|foot|ankle)\w*\b)/g)].map(m=>m[1]||m[2]).map(s=>s==='trailing'?'trail':s==='front'?'lead':s==='back'?'trail':s);
  for(const side of sides)if(!existing.sides.includes(side))existing.sides.push(side);
 };
 for(const c of clauses){
  if(!symptoms.includes(c))for(const goal of v2Objectives(c))add(goal.key,goal.broad,c);
  const shoulder=/\b(?:shoulders?|rotator cuff|throwing arm|glenohumeral)\b/.test(c);
  const hip=/\b(?:hips?|groin|femoral)\b/.test(c);
  const strength=/\b(?:weak(?:ness)?|strength(?:en(?:ing)?)?|force|underpowered|fatigues?|resist(?:ance|ed)?)\b/.test(c);
  const mobility=/\b(?:mobility|tight(?:ness)?|stiff(?:ness)?|limited|restriction|restricted|range|inflexible|lacks? range)\b/.test(c)||/\b(?:cannot|can't|difficulty)\s+(?:rotate|reach|extend|flex)\b/.test(c);
  const ir=/\b(?:ir|internal rotation|inward rotation)\b/.test(c);
  const er=/\b(?:er|external rotation|outward rotation)\b/.test(c);
  const stable=/\b(?:stabil\w*|instabil\w*|balance|motor control|joint control|giving way|wobbly)\b/.test(c);
  if(stable){
   if(/\b(?:scapular|scap)\b/.test(c))add('wallAngel','shoulder',c);
   else if(shoulder)add('shoulderStability','shoulder',c);
   if(hip||/\bpelvi[cs]\b/.test(c))add('hipStability','hip',c);
   if(/\bknees?\b/.test(c))add('kneeStability','legs',c);
   if(/\bankles?\b/.test(c))add('ankleStability','ankle',c);
   if(/\b(?:foot|feet)\b/.test(c))add('footControl','ankle',c);
   if(/\bsingle[- ]legs?\b/.test(c)||(!hip&&!/\b(?:knees?|ankles?|feet|foot)\b/.test(c)&&/\b(?:legs?|lower[- ]body)\b/.test(c)))add('singleLegStability','legs',c);
   if(/\b(?:wrists?|forearms?)\b/.test(c))add('wristStability','forearm',c);
   if(/\belbows?\b/.test(c))add('elbowStability','forearm',c);
   if(/\b(?:core|trunk|lumbar|lumbopelvic|thoracic spine)\b/.test(c)&&!/rotational|anti[- ]rotation|resist rotation/.test(c))add('core','spine',c);
   if(/\b(?:rotational|rotation)\b/.test(c)&&!shoulder&&!hip)add('coreAntiRotation','core',c);
  }
  if(/\b(?:scapular|scap)\b/.test(c)&&/\b(?:strength(?:en(?:ing)?)?|weak(?:ness)?|force)\b/.test(c))add('scapStrength','shoulder',c);
  else if(/\b(?:scapular|scap)\b/.test(c)&&/\b(?:instabil\w*|stabil\w*|dyskines\w*|wing\w*|control|weak\w*|coordination|rhythm|mechanics|protract\w*|upward rotation|poor)\b/.test(c))add('wallAngel','shoulder',c);
  if(/\bserratus(?: anterior)?\b/.test(c))add('wallAngel','shoulder',c);
  if(/\blower trapezius\b|\blower trap\b|\bprone y\b/.test(c))add('trapY','shoulder',c);
  if(/\bmiddle trapezius\b|\bmiddle trap\b|\brhomboids?\b|\brear delts?\b|\bscapular retraction\b|\bprone t\b/.test(c))add('trapT','shoulder',c);
  if(/\bscaption\b|\bsupraspinatus\b/.test(c)&&!mobility)add('scaption','shoulder',c);
  if(/\binfraspinatus\b|\bteres minor\b/.test(c)&&!mobility)add('erStrength','shoulder',c);
  if(/\bsubscapularis\b/.test(c)&&!mobility)add('irStrength','shoulder',c);
  if(/\b(?:er\s*\/\s*ir|external.to.internal rotation)\b/.test(c)&&/\b(?:ratio|balance|imbalance)\b/.test(c))add('erBalance','shoulder',c);
  else if(!/\bj[\s-]*bands?\b|jaeger|elevated/.test(c)){
   if(hip&&!shoulder){
    if(ir&&(!strength||mobility)&&(!stable||mobility))add('hipIR','hip',c);
    if(er&&(!strength||mobility)&&(!stable||mobility))add('hipER','hip',c);
    if((ir||er)&&strength&&!mobility)add('hipStrength','hip',c);
   }else if(shoulder||(!hip&&(ir||er))){
    if(ir&&(!strength||mobility)&&(!stable||mobility))add('shoulderIR','shoulder',c);
    if(er&&(!strength||mobility)&&(!stable||mobility))add('shoulderER','shoulder',c);
    if(ir&&strength&&!mobility)add('irStrength','shoulder',c);
    if(er&&strength&&!mobility)add('erStrength','shoulder',c);
   }
  }
  if(!ir&&!er){
   if(hip&&strength&&!v2Objectives(c).some(g=>g.broad==='hip'))add('hipStrength','hip',c);
   if(hip&&mobility&&!/\b(?:flexion|extension|hip flexor)\b/.test(c))add('hip','hip',c);
   if(shoulder&&strength&&!v2Objectives(c).some(g=>g.broad==='shoulder')&&!/\b(?:scapular|scap|scaption|trapezius|serratus)\b/.test(c))add('shoulder','shoulder',c);
  }
  if(shoulder&&/\b(?:flexion|overhead reach|reach overhead|raise (?:his|her|the) arm)\b/.test(c)&&!strength)add('shoulderFlex','shoulder',c);
  if(hip&&/\b(?:extension|hip flexor tightness|tight hip flexors?)\b/.test(c)&&!strength)add('hipExtension','hip',c);
  if(hip&&/\bflexion\b/.test(c)&&!strength)add('hipFlexion','hip',c);
  if(/\b(?:thoracic|upper back|trunk)\b/.test(c)){
   if(/\b(?:rotation|rotate|turning)\b/.test(c)&&!strength&&(!stable||mobility))add('trunkRotation','spine',c);
   if(/\bextension\b/.test(c)&&!strength)add('trunkExtension','spine',c);
   if(/\b(?:side bend|lateral flexion|side bending)\b/.test(c))add('trunkLateral','spine',c);
  }
  if(/\belbow\b/.test(c)&&/\b(?:extension|straighten|straightening)\b/.test(c)&&!strength)add('elbowExt','forearm',c);
  if(/\bpronation\b|\bturn(?:ing)? (?:his |her |the )?palm down\b/.test(c)&&!strength)add('pronation','forearm',c);
  if(/\bsupination\b|\bturn(?:ing)? (?:his |her |the )?palm up\b/.test(c)&&!strength)add('supination','forearm',c);
  if(/\b(?:gluteus medius|glute medius|hip abductors?)\b/.test(c))add('hipStrength','hip',c);
  if(/\b(?:knee valgus|knees? caves? in|knees? collapsing in)\b/.test(c))add('kneeStability','legs',c);
   if(/\bpelvic drop\b/.test(c)){add('hipStability','hip',c);suppressed.add('legs');}
  if(/\b(?:anti[- ]extension|rib flare|trunk stability|lumbo[- ]pelvic control|lumbopelvic stability|brace|bracing)\b/.test(c))add('core',null,c);
  if(/\b(?:resist rotation|resisting rotation|anti[- ]rotation|rotational stability)\b/.test(c))add('coreAntiRotation','core',c);
  if(/\b(?:braking|deceleration|landing mechanics|poor landing|stick the landing)\b/.test(c)&&!v2Objectives(c).some(g=>g.key==='forceAbsorption'))add('landing','power',c);
  if(/\b(?:first step quickness|first[- ]step speed|change of direction|acceleration|agility)\b/.test(c))add('agility','power',c);
  if(/\b(?:rotational explosiveness|explosive rotation|hip[- ]shoulder separation|rotational speed)\b/.test(c)&&!v2Objectives(c).some(g=>g.key==='separationControl'))add('rotationalPower','power',c);
  if(/\b(?:dorsiflexion|ankle mobility|tight calves|ankle stiffness)\b/.test(c))add('ankleMobility','ankle',c);
  if(/\b(?:foot stability|arch control|foot tripod|flat feet|foot intrinsic)\b/.test(c))add('footControl','ankle',c);
 }
 return {text,goals,suppressed:[...suppressed],restrictions:restrictions.join('\n'),history,symptoms,objectives};
}

// Movement-level symptom rules. Match reported provocation, not simply an injury name.
// A positive match is a reason to withhold the provoking movement, never medical clearance.
// Known patterns only; an unrecognized painful movement is surfaced for manual review.
const PROVOCATION_RULES=[
 {id:'lateral',label:'Lateral raise / shoulder abduction',keys:['lateral'],mention:/\b(?:lateral[- ]raises?|side[- ]raises?|shoulder abduction|abduct(?:ion|ing) (?:the )?(?:arm|shoulder)|rais(?:e|ing) (?:the |his |her )?arms? (?:out )?to the side)\b/,block:/\b(?:lateral[- ]raises?|side[- ]raises?|shoulder abduction)\b/,alternative:'Shoulder abduction isometric'},
 {id:'scaption',label:'Scaption',keys:['scaption'],mention:/\b(?:scaption|scapular plane raises?|thumb[- ]up raises?)\b/,block:/\b(?:scaption|scapular plane raise|thumb[- ]up raise)\b/},
 {id:'overhead',label:'Overhead arm elevation',keys:['shoulderFlex'],mention:/\b(?:overhead (?:work|reach\w*|press\w*|movement\w*|loading|lifting|flexion|raises?)|reach(?:ing)? overhead|shoulder flexion|rais(?:e|ing) (?:the |his |her )?arms? overhead)\b/,block:/\b(?:overhead|elevated|wall slide|wall[- ]assisted shoulder flexion|wall walk|wall y|prone y|band y|cable y|supine shoulder flexion|shoulder flexion reach|pullover|90\/90 active shoulder)\b/},
 {id:'ir',label:'Shoulder internal rotation',keys:['irStrength','shoulderIR','jBandElevatedIR'],mention:/\b(?:shoulder (?:internal rotation|ir)|internal rotation|\bir\b)\b/,block:/\b(?:internal rotation|shoulder ir|(?:band|cable) ir)\b/,shoulderRotation:true},
 {id:'er',label:'Shoulder external rotation',keys:['erStrength','erBalance','shoulderER','jBandElevatedER'],mention:/\b(?:shoulder (?:external rotation|er)|external rotation|\ber\b)\b/,block:/\b(?:external rotation|shoulder er|(?:band|cable|side-lying) er)\b/,shoulderRotation:true},
 {id:'curl',label:'Biceps curl / elbow-flexion loading',keys:['bicepsStrength'],mention:/\b(?:biceps? curls?|hammer curls?|curling|elbow flexion(?: loading)?|biceps? isometrics?)\b/,block:/\b(?:biceps? (?:curl|isometric)|hammer curl|eccentric biceps|elbow flexion)\b/},
 {id:'pushup',label:'Push-up',keys:['chest'],mention:/\bpush[- ]?ups?\b/,block:/\bpush[- ]?up\b/},
 {id:'press',label:'Chest / bench press',keys:['chest'],mention:/\b(?:bench press(?:ing)?|chest press(?:ing)?|floor press(?:ing)?)\b/,block:/\b(?:bench press|chest press|floor press)\b/},
 {id:'row',label:'Rowing',keys:['trapT'],mention:/\b(?:rows?|rowing)\b/,block:/\brow(?:s|ing)?\b/},
 {id:'squat',label:'Squat',keys:['squatStrength'],mention:/\b(?:squats?|squatting)\b/,block:/\b(?:squat\w*|sit-to-stand|wall sit)\b/},
 {id:'lunge',label:'Lunge',keys:['sideLunge','unilateralStrength'],mention:/\b(?:lunges?|lunging|split squats?)\b/,block:/\b(?:lunge|split squat)\b/},
 {id:'hinge',label:'Deadlift / hip hinge',keys:['hingeStrength'],mention:/\b(?:deadlifts?|rdls?|hip hing(?:e|ing))\b/,block:/\b(?:deadlift|rdl|hip hinge|good morning|pull-through)\b/},
 {id:'jump',label:'Jump / hop',keys:['jumpPower','power','landing'],mention:/\b(?:jump\w*|hop\w*|bound\w*|plyo\w*)\b/,block:/\b(?:jump\w*|hop\w*|bound\w*|pogo\w*|step-off landing)\b/},
 {id:'grip',label:'Gripping / squeeze',keys:['gripStrength','grip'],mention:/\b(?:grip(?:ping)?|squeez(?:e|ing)|farmer carr(?:y|ies))\b/,block:/\b(?:grip|squeeze|farmer carry|pinch hold|suitcase grip hold)\b/},
 {id:'balance',label:'Single-leg balance / stance',keys:['singleLegStability','hipStability','kneeStability','ankleStability'],mention:/\b(?:single[- ]leg (?:balance|stance)|standing on one (?:leg|foot))\b/,block:/\b(?:single[- ]leg balance|single[- ]leg stance|single[- ]leg squat|single[- ]leg calf raise)\b/},
 {id:'stepdown',label:'Step-down / step-up',keys:['hipStability','kneeStability','singleLegStability'],mention:/\b(?:step[- ]downs?|step[- ]ups?|stepping (?:down|up))\b/,block:/\b(?:step[- ]downs?|step[- ]ups?)\b/},
 {id:'calfraise',label:'Calf raise',keys:['ankleStability','ankleStrength'],mention:/\b(?:calf raises?|heel raises?)\b/,block:/\b(?:calf raises?|heel raises?)\b/},
 {id:'hipIR',label:'Hip internal rotation',keys:['hipIR'],mention:/\b(?:hip(?:s)? (?:internal rotation|ir)|internal rotation of (?:the )?hip)\b/,block:/\b(?:hip ir|hip internal rotation|90\/90|windshield wipers|rear-leg lift-off)\b/},
 {id:'hipER',label:'Hip external rotation',keys:['hipER'],mention:/\b(?:hip(?:s)? (?:external rotation|er)|external rotation of (?:the )?hip)\b/,block:/\b(?:hip er|hip external rotation|90\/90|figure-four|front-leg lift-off)\b/}
];
const symptomLanguage=/\b(?:pain(?:ful|s)?|hurts?|hurting|discomfort|sore(?:ness)?|aggravates?|aggravated|provokes?|provoked|irritates?|irritated|symptomatic)\b/;
const symptomFree=/\b(?:no (?:current )?(?:pain|discomfort|soreness)|pain[- ]free|without (?:pain|discomfort)|does not hurt|doesn't hurt|not painful|no longer hurts)\b/;
const movementLimitation=/^(?:please\s+)?(?:no\b|avoid\b|skip\b|without\b|do not\b|don't\b|not cleared\b|not allowed\b|contraindicated\b|restrictions?\s*:)/;
function movementProvocations(interpretation){
 const matches=new Map(),unknown=[];
 for(const clause of [...interpretation.symptoms,...interpretation.restrictions.split('\n').filter(Boolean)]){
  if(symptomFree.test(clause))continue;
  const restricted=movementLimitation.test(clause);
  const provoked=symptomLanguage.test(clause);
  if(!restricted&&!provoked)continue;
  let found=false;
  for(const rule of PROVOCATION_RULES){
   if(rule.shoulderRotation&&/\b(?:hip|hips|groin)\b/.test(clause)&&!/\bshoulder\b/.test(clause))continue;
   if(!rule.mention.test(clause))continue;
   found=true;
   const prev=matches.get(rule.id);
   // An explicit restriction, painful isometric, or painful low-angle position
   // does not permit the optional low-load alternate.
   const hard=restricted||/\bisometric\w*\b|\bwall press\b|\b(?:low[- ]angle|at (?:the )?side|elbow at (?:the )?side)\b/.test(clause);
   matches.set(rule.id,{...rule,hard:hard||!!prev?.hard});
  }
  // A named provocation not in the rule bank still deserves a visible review note.
  if(!found&&provoked&&/\b(?:when|while|during|with|doing|performing|causes?|provokes?|hurts? to|painful to)\b/.test(clause))unknown.push(clause);
 }
 return {rules:[...matches.values()],unknown:unknown.length>0};
}
function movementCandidateAllowed(name,provocations,modified=false){
 const n=name.toLowerCase();
 for(const rule of provocations.rules){
  if(!rule.block.test(n))continue;
  if(modified&&rule.id==='lateral'&&!rule.hard&&name===rule.alternative)continue;
  return false;
 }
 return true;
}

// Timing uses the performed dose, not the old catalog minute weights. All estimated
// rest is explicitly prescribed in the generated instructions. No forced extra volume
// for mobility, symptom-management, or clinician-restricted sessions.
const MOBILITY_TIMING_KEYS=new Set(['shoulderIR','shoulderER','shoulderFlex','elbowExt','pronation','supination','trunkRotation','trunkExtension','trunkLateral','hipIR','hipER','hipExtension','hipFlexion','ankleMobility']);
const POWER_TIMING_KEYS=new Set(['power','landing','jumpPower','agility','rotationalPower']);
const CONTROL_TIMING_KEYS=new Set(['hipLoading','forceAbsorption','coordination','separationControl','postureControl','trunkEndurance','trunkIsometric','wallAngel','core','coreAntiRotation','sideLunge','footControl','shoulderStability','hipStability','kneeStability','ankleStability','singleLegStability','wristStability','elbowStability']);
const PROGRESSION_KEYS=new Set(['legs','hipStrength','squatStrength','unilateralStrength','hingeStrength','posteriorChain','kneeStrength','chest','triceps','bicepsStrength','ankleStrength','coreRotation','core']);
const bankTypes=new Map(EXPANDED_BANK.map(e=>[e.name,e.type]));
function exerciseTiming(exercise,key,location='home',cautious=false){
 const d=String(exercise.dose||'');
 const match=d.match(/^\s*(\d+)\s*[×x]\s*(\d+)(?:\s*[–-]\s*(\d+))?\s*(sec(?:onds?)?|breaths?|steps?)?/i);
 if(!match)return null;
 const sets=Number(match[1]),qty=(Number(match[2])+Number(match[3]||match[2]))/2,unit=(match[4]||'reps').toLowerCase();
 if(!sets||!qty)return null;
 const sides=/\/\s*side\b|\bper side\b|\beach(?: side| direction| arm| leg)?\b/i.test(d)?2:1;
 const name=exercise.name||'',cue=exercise.cue||'';
 const type=exercise.type||bankTypes.get(name)||(POWER_TIMING_KEYS.has(key)?'power':MOBILITY_TIMING_KEYS.has(key)||/stretch|mobility|active motion|hip switches|mobilization/.test(name.toLowerCase())?'mobility':CONTROL_TIMING_KEYS.has(key)?'control':'strength');
 const explosive=type==='power'||type==='landing';
 // A rep is deliberately brief unless the drill explicitly calls for controlled/slower movement.
 const secondsPerUnit=unit.startsWith('sec')?1:unit.startsWith('breath')?4:unit.startsWith('step')?2:explosive?3:/\b(?:slow|controlled|eccentric)\b/i.test(cue)?3:2;
 const restBetweenSets=explosive?60:type==='mobility'?20:type==='control'?30:cautious?30:location==='gym'?60:45;
 const workSeconds=Math.ceil(sets*qty*sides*secondsPerUnit);
 const restSeconds=(sets-1)*restBetweenSets;
 const transitionSeconds=location==='gym'&&/cable|machine|bench|leg press/i.test(name)?20:10;
 return {sets,qty,sides,unit,type,secondsPerUnit,restBetweenSets,workSeconds,restSeconds,transitionSeconds,totalSeconds:workSeconds+restSeconds+transitionSeconds};
}
function timingInstructions(t){
 const work=t.unit==='reps'&&t.type!=='power'&&t.type!=='landing'?' Use an approximately '+t.secondsPerUnit+'-second controlled rep, if appropriate.':t.type==='power'||t.type==='landing'?' Reset between efforts; allow full recovery.':'';
 return work+' Rest '+t.restBetweenSets+' sec between sets (longer if needed).';
}
function formatSeconds(n){return Math.floor(n/60)+'m '+String(n%60).padStart(2,'0')+'s';}
// V2 local context and ranking. Scores are selection heuristics, not injury or
// performance predictions. Eligibility and clinician restrictions always come first.
const V2_AREA_KEYS={
 hips:['hip','hipIR','hipER','hipExtension','hipFlexion','hipStrength','hipStability','hipLoading','sideLunge'],
 shoulder:['shoulder','shoulderIR','shoulderER','shoulderFlex','shoulderStability','wallAngel','scapStrength','trapT','trapY','irStrength','erStrength','erBalance','scaption','lateral','armEndurance','shoulderEccentric','shoulderIsometric'],
 legs:['legs','unilateralStrength','singleLegStability','kneeStrength','kneeStability','hipStrength','hingeStrength','posteriorChain','squatStrength','forceAbsorption','lowerEccentric','lowerIsometric','lowerEndurance','landing','jumpPower','power'],
 core:['core','coreAntiRotation','coreRotation','trunkRotation','trunkExtension','trunkLateral','postureControl','separationControl','trunkIsometric','trunkEndurance'],
 ankle:['ankle','ankleMobility','ankleStrength','ankleStability','footControl'],
 forearm:['forearm','wristStability','elbowStability','pronation','supination','elbowExt','wristEccentric','grip','gripStrength']
};
function focusKeys(value){
 const s=normalizeCoachingText(value);
 return [...new Set(Object.entries(V2_AREA_KEYS).filter(([area])=>({hips:/\b(?:hips?|pelvis|glutes?)\b/,shoulder:/\b(?:shoulders?|arm|scapular|rotator cuff)\b/,legs:/\b(?:legs?|knees?|lower[- ]body)\b/,core:/\b(?:core|trunk|torso|posture|t[- ]spine|thoracic)\b/,ankle:/\b(?:ankles?|feet|foot)\b/,forearm:/\b(?:forearms?|wrists?|elbows?|grip)\b/})[area].test(s)).flatMap(([,keys])=>keys))];
}
function localProfileOptions(options={},input=''){
 const stated=String(input).match(/\b(\d{1,2})\s*u\b|\b(\d{1,2})[- ]year[- ]old\b/i);
 const age=Number.isInteger(Number(options.age))&&Number(options.age)>=8&&Number(options.age)<=50?Number(options.age):Number(stated?.[1]||stated?.[2])||null;
 const hand=['L','R'].includes(options.hand)?options.hand:/\b(?:rhp|righty|right[- ]handed pitcher)\b/i.test(input)?'R':/\b(?:lhp|lefty|left[- ]handed pitcher)\b/i.test(input)?'L':'';
 const sessionMode=['training','throwing','recovery'].includes(options.sessionMode)?options.sessionMode:/\b(?:recovery day|light recovery|deload)\b/i.test(input)?'recovery':/\b(?:throwing day|game day|pitching day|bullpen day|pre[- ]throw|pre[- ]game)\b/i.test(input)||Number(options.workload?.today)>0?'throwing':'training';
 const severity={};
 for(const f of Array.isArray(options.findings)?options.findings:[]){
  const key=String(f.key||'').split(':')[0];if(LIB[key]&&[0,1].includes(f.score))severity[key]=Math.max(severity[key]||0,2-f.score);
 }
 return {age,hand,sessionMode,severity,focus:focusKeys(options.focus||''),difficulty:options.difficulty==='easier'?'easier':options.difficulty==='challenge'?'challenge':'normal',previousNames:new Set((options.previousNames||[]).filter(v=>typeof v==='string')),smartRanking:!!options.smartRanking,workload:options.workload||null};
}
function goalPriority(key,ctx){return (key==='biceps'?1000:0)+(ctx.focus.includes(key)?100:0)+(ctx.severity[key]||0)*15;}
const bankByName=new Map(EXPANDED_BANK.map(e=>[e.name,e]));
function rankCandidates(pool,key,keys,ctx,named,location){
 return pool.map((e,index)=>{
  const name=location==='home'?(e.homeName||e.name):e.name;
  const meta=bankByName.get(name)||bankByName.get(e.name),tags=meta?.keys||[];
  const overlap=tags.filter(t=>t!==key&&keys.includes(t)).length;
  const pitchingRelevant=/hip|trunk|rotator|scapular|anti-rotation|single-leg|deceleration|landing/i.test(meta?.area+' '+name);
  const direct=named.some(d=>d.name===name||d.name===e.name);
  const foundational=(!e.advanced&&!meta?.advanced);
  const novelty=ctx.previousNames.size?(ctx.previousNames.has(name)?-35:20):0;
  // Every candidate already belongs to the chosen goal family. Favor direct requests,
  // related objectives, simple age-appropriate movements, and variety.
  const skillBonus=ctx.difficulty==='challenge'&&foundational&&/single-leg|split stance|tempo|isometric|controlled step-down/i.test(name)?12:ctx.difficulty==='easier'&&/supported|kneeling|wall|bodyweight|heel slide|seated/i.test(name)?12:0;
  const score=(direct?200:35)+Math.min(20,overlap*10)+Math.min(15,(ctx.severity[key]||0)*7.5)+(pitchingRelevant?15:0)+(foundational?10:0)+novelty+skillBonus+(Math.max(0,5-index*.25));
  return {e,index,score};
 }).sort((a,b)=>b.score-a.score||a.index-b.index).map(x=>x.e);
}
function buildPlan(prompt,location='home',duration=30,variation=0,audit=true,options={}){

 const input=String(prompt??'').trim().slice(0,2000).toLowerCase();
 if(!['home','gym'].includes(location)||![15,30,45].includes(Number(duration)))throw Error('Choose a valid workout setting and duration.');
 const target=Number(duration),keys=[],sideMap={},profile=localProfileOptions(options,input);
 // Recognize exact suggested lines, including the affected side. Manual observations remain editable.
 const manual=[];
 for(const line of input.split('\n')){
  const match=Object.entries(TARGETS).find(([,v])=>line.trim()===v[1].toLowerCase()||line.trim().startsWith(v[1].toLowerCase()+' ('));
  if(!match){manual.push(line);continue;}
  const [key,v]=match;if(!keys.includes(key))keys.push(key);
  const side=line.trim().slice(v[1].length).match(/^\s*\((left|right)(?: throwing arm)?\)$/)?.[1];
  if(side){sideMap[key]||=new Set();sideMap[key].add(side);}
 }
 const exactKeys=new Set(keys);
 const interpretation=interpretCoachingText(manual.join('\n'));
 const provocations=movementProvocations(interpretation);
 const manualText=interpretation.text;
 const restrictionText=interpretation.restrictions;
 const bicepsHistory=interpretation.history.some(c=>/\bbiceps?\b|bicipital|long head|lhbt/.test(c));
 const activeBiceps=interpretation.symptoms.some(c=>/\bbiceps?\b|bicipital|long head|lhbt/.test(c));
 const matches=re=>re.test(manualText);
 const wantsJBand=matches(/\bj[\s-]*bands?\b|jaeger\s+bands?/);
 const excludesJBand=/\b(?:no|without|avoid|skip|do not use|don't use)\s+(?:j[\s-]*bands?|jaeger\s+bands?)/.test(input);
 const preferJBand=wantsJBand&&!excludesJBand;

 // Home already allows resistance bands. Do not assume bands when explicitly excluded.
 const excludesBands=/\b(?:no|without|avoid|skip|do not use|don't use)\s+(?:resistance\s+)?bands?\b/.test(input);
 const excludesJump=/\b(?:no|without|avoid|skip|not cleared for|do not do|don't do)\s+(?:any\s+)?(?:jump\w*|plyo\w*|hops?)\b/.test(input);
 const excludesOverhead=/\b(?:no|without|avoid|skip|not cleared for|do not do|don't do)\s+(?:any\s+)?overhead\b/.test(input);
 const excludesMedicine=/\b(?:no|without|avoid|skip|not cleared for|do not use|don't use)\s+(?:medicine|med[ -]?)\s*ball/.test(input);
 const excludesDumbbells=/\b(?:no|without|avoid|skip|remove|replace|do not use|don't use)\s+(?:the\s+)?(?:light\s+)?(?:dumbbells?|dbs?)\b/.test(input);
 const excludesMachines=/\b(?:no|without|avoid|skip|remove|do not use|don't use)\s+(?:the\s+)?machines?\b/.test(input);
 const excludesCables=/\b(?:no|without|avoid|skip|remove|do not use|don't use)\s+(?:the\s+)?cables?\b/.test(input);
 const bodyweightOnly=/\b(?:bodyweight[- ]only|bodyweight only|only bodyweight|no equipment|without equipment)\b/.test(input);
 const bandCare=/\barm care\b|band(?:ed)?\s+(?:warm[ -]?up|routine)/.test(manualText);
 const focusedBandGoals=['erStrength','erBalance','irStrength','trapT'];
 const biceps=matches(/\bbicep[s]?\b|bicipital|long head|lhbt/);
 // Match biceps strengthening only within a single goal clause, not across unrelated sentences.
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
 if(!excludesBands&&!excludesJBand&&(preferJBand||location==='home'||bandCare)){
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
  if(preferJBand&&/forward fl(?:y|ies)|chest strength|horizontal adduction strength/.test(text))keys.push('jBandChest');
  if(preferJBand&&/tricep|forearm extension/.test(text))keys.push('jBandTriceps');
  if((preferJBand&&!keys.length)||(bandCare&&!keys.some(k=>['biceps','shoulder','erStrength','irStrength','trapT'].includes(k))))keys.push('jBandCare');
  // Specific band rotation prompts should not also trigger generic shoulder work.
  if(!biceps&&keys.includes('shoulder')&&keys.some(k=>['irStrength','erStrength','jBandElevatedIR','jBandElevatedER','trapT','jBandChest','jBandTriceps'].includes(k)))keys.splice(keys.indexOf('shoulder'),1);
 }
 // Specific new training goals. More specific manual goals replace the broad group.
 const addKey=(key,replace)=>{if(replace&&keys.includes(replace))keys.splice(keys.indexOf(replace),1);if(!keys.includes(key))keys.push(key);};
 if(!activeBiceps&&splitCoachingClauses(manualText).some(c=>/\bbiceps?\b.*strength|strengthen.*\bbiceps?\b|biceps curl/.test(c)&&!/pain|tend|injur|sore|restriction/.test(c)))addKey('bicepsStrength','biceps');
 if(!keys.includes('jBandChest')&&matches(/\bchest\b|pectoral|push[ -]?up|bench press/))addKey('chest');
 if(!keys.includes('jBandTriceps')&&matches(/triceps?|pressdown/))addKey('triceps');
 if(matches(/anti[ -]?rotation|pallof/))addKey('coreAntiRotation','core');
 if(matches(/rotational (?:core|strength)|core rotation|cable chop|band chop/))addKey('coreRotation','core');
 if(matches(/hip strength|weak hips|glute med/))addKey('hipStrength','hip');
 if(matches(/squat strength|squat technique/))addKey('squatStrength','legs');
 if(matches(/unilateral (?:leg|lower)|single[ -]?leg strength/))addKey('unilateralStrength','legs');
 if(matches(/hip hinge|deadlift|rdl/))addKey('hingeStrength','legs');
 if(matches(/posterior chain|hamstring strength/))addKey('posteriorChain','legs');
 if(matches(/knee strength|quad strength/))addKey('kneeStrength','legs');
 if(matches(/landing|deceleration|braking/))addKey('landing','power');
 if(matches(/jump power|vertical jump|broad jump/))addKey('jumpPower','power');
 if(matches(/agility|change of direction|acceleration|footwork/))addKey('agility','power');
 if(matches(/medicine ball|med[ -]?ball|rotational power/))addKey('rotationalPower','power');
 if(matches(/ankle mobility|dorsiflexion/))addKey('ankleMobility');
 else if(matches(/ankle strength|calf strength|tibialis/))addKey('ankleStrength');
 else if(matches(/foot control|foot strength|toe yoga|balance.*foot/))addKey('footControl');
 else if(matches(/\bankles?\b|\bfeet\b|calves/))addKey('ankle');
 // Recognize explicitly named expanded drills without treating them as a mandatory unrelated goal.
 // Specific semantic goals supersede generic matches, but exact screening selections stay intact.
 for(const broad of interpretation.suppressed)if(!exactKeys.has(broad)){
  for(let index=keys.indexOf(broad);index!==-1;index=keys.indexOf(broad))keys.splice(index,1);
 }
 for(const goal of interpretation.goals){
  // Biceps/tendon symptom prompts keep their existing conservative priority.
  if(biceps&&['erStrength','irStrength','shoulderIR','shoulderER','scaption'].includes(goal.key))continue;
  addKey(goal.key);
  for(const side of goal.sides){sideMap[goal.key]||=new Set();sideMap[goal.key].add(side);}
 }
 // Hip rotation is not shoulder rotation, even when IR/ER shorthand is present.
 if(/\bhips?\b|\bgroin\b/.test(manualText)&&!/\bshoulder\b|\brotator cuff\b|\bthrowing arm\b/.test(manualText)){
  for(const k of ['irStrength','erStrength','shoulderIR','shoulderER','shoulder'])if(!exactKeys.has(k)&&!interpretation.goals.some(g=>g.key===k)){
   for(let index=keys.indexOf(k);index!==-1;index=keys.indexOf(k))keys.splice(index,1);
  }
 }
 // Movement-specific symptoms constrain exercises globally, even when selected for a different goal.
 // Keep explicitly requested goals; don't automatically turn every painful movement into a prescription.
 const named=EXPANDED_BANK.filter(e=>manualText.includes(e.name.toLowerCase()));
 for(const e of named)if(!e.keys.some(k=>keys.includes(k)))addKey(e.keys[0]);
 // Avoid adding unrequested generic exercises when the library cannot interpret the prompt.
 const reviewItem=(text,kind)=>{
  const applied=movementProvocations({symptoms:kind==='symptom'?[text]:[],restrictions:kind==='restriction'?text:''}).rules.map(r=>r.label);
  const status=kind==='history'?'Injury history — confirm present clearance':kind==='symptom'?'Current symptoms — clinician review required':'Restriction — verify all exercises against it';
  return {text,status,applied,kind};
 };
 const injuryReview=[
   ...interpretation.symptoms.map(text=>reviewItem(text,'symptom')),
   ...interpretation.history.map(text=>reviewItem(text,'history')),
   ...restrictionText.split('\n').filter(Boolean).map(text=>reviewItem(text,'restriction'))
 ];
 const unrecognized=[];
 // Independently recognize each non-injury observation so one specific goal cannot
 // suppress a separate broader goal elsewhere in the prompt. All actual selection
 // still uses the complete prompt and the global restriction filters below.
 if(audit)for(const c of splitCoachingClauses(manual.join('\n'))){
  if(interpretation.history.includes(c)||interpretation.symptoms.includes(c)||isRestriction(c)||resolvedClause.test(c)||symptomFree.test(c))continue;
  const individual=buildPlan(c,location,target,variation,false);
  for(const goal of individual.coverage||[]){
   if(activeBiceps&&['erStrength','irStrength','shoulderIR','shoulderER','scaption'].includes(goal.key)&&!exactKeys.has(goal.key))continue;
   addKey(goal.key);
  }
  if(individual.unmatched&&!/^(?:cleared for|advanced|beginner|intermediate|equipment:|time:|\d+\s*min|\d+\s*u\b|(?:rhp|lhp|righty|lefty)\b|bodyweight|only bodyweight|throwing day|recovery day|game day|pitching day|bullpen day)/.test(c))unrecognized.push(c);
 }
 // Do not insert a generic strength workout just because a new V2 loading goal is
 // blocked by reported pain. A generic goal must have a separate positive observation.
 if(keys.some(k=>V2_GROUPS[k])&&interpretation.symptoms.length){
  const positive=splitCoachingClauses(manualText).filter(c=>!interpretation.symptoms.includes(c)).join(' ');
  for(const [key,region] of [['legs',/legs?|lower[- ]body|glute|hamstring|quad|squat|knee/],['hip',/hip|groin/],['shoulder',/shoulder|rotator|scapular|trapezius/],['forearm',/elbow|forearm|wrist/]]){
   if(!exactKeys.has(key)&&!region.test(positive)&&!interpretation.goals.some(g=>g.key===key))for(let i=keys.indexOf(key);i>=0;i=keys.indexOf(key))keys.splice(i,1);
  }
 }
 if(!keys.length)return {location,target,groups:[],estimated:0,unmatched:true,historyOnly:interpretation.history.length>0,coverage:[],injuryReview,unrecognized};
 // Keep all matching goals represented where time allows, prioritizing diagnosis and strength.
 // The target is a ceiling in seconds; estimates include explicitly prescribed rests and modest transitions.
 // Keep manually specified biceps diagnosis ahead of screening-driven goals.
 if(keys.includes('biceps'))keys.splice(0,0,keys.splice(keys.indexOf('biceps'),1)[0]);
 if(profile.focus.length||Object.keys(profile.severity).length)keys.sort((a,b)=>goalPriority(b,profile)-goalPriority(a,profile));
 const warmupSeconds=(target===15?2:4)*60;
 const budget=target*60-warmupSeconds;let used=0;
 const lighter=profile.sessionMode!=='training'||profile.difficulty==='easier';
 const youth=profile.age!==null&&profile.age<=18;
 const cautious=!!(interpretation.symptoms.length||interpretation.history.length||restrictionText||lighter);
 const canProgress=target>=30&&!cautious&&!youth&&!/\b\d+\s*(?:sets?|reps?)\b/.test(input);
 const chosen=Object.fromEntries(keys.map(k=>[k,[]]));const usedNames=new Set();
 const blockedRegion=area=>new RegExp('(?:^|\\n)\\s*(?:no|avoid|skip|without|not cleared for|do not do|don.t do)\\s+(?:any\\s+)?(?:'+area+')\\s*(?:work|training|exercises?|loading|strengthening|movements?|activity)?(?:\\s*(?:$|\\n|[,;.]))','i').test(restrictionText);
 const noUpper=blockedRegion('upper[- ]body|arms?|shoulders?|throwing arm'),noLower=blockedRegion('lower[- ]body|legs?'),noHip=blockedRegion('hips?'),noKnee=blockedRegion('knees?'),noAnkle=blockedRegion('ankles?|feet|foot'),noForearm=blockedRegion('forearms?|wrists?|elbows?');
 const explicitClearance=/\bcleared for (?:heavy|loaded|explosive|jumping|medicine ball|plyometric|throwing)/.test(manualText)&&!/\b(?:not cleared|no advanced)\b/.test(input);
 const advancedAllowed=!lighter&&!cautious&&(!youth||explicitClearance)&&(/\badvanced\b/.test(manualText)||explicitClearance)&&!/\b(?:not cleared|no advanced)\b/.test(input);
 const excludesBicepsLoading=/\b(?:no|without|avoid|skip|not cleared for|do not do|don't do)\s+(?:any\s+)?(?:direct\s+)?(?:biceps? (?:loading|work|strengthening|curls?)|elbow flexion loading|curls?)\b/.test(input);
 const allowedName=(name,code='',modified=false)=>{
  const n=name.toLowerCase(),band=/\b(?:band(?:ed|s)?|mini-band|j-band)\b/.test(n);
  if((excludesBands&&(code==='R'||band))||(excludesJBand&&n.includes('j-band')))return false;
  if(excludesDumbbells&&(code==='D'||/dumbbell|\bdb\b/.test(n)))return false;
  if(excludesMachines&&/machine|leg press|leg extension|seated hamstring curl/.test(n))return false;
  if(excludesCables&&(code==='C'||/cable/.test(n)))return false;
  if(bodyweightOnly&&(['R','D','C','P','M','K','E','L'].includes(code)||/band|cable|dumbbell|kettlebell|barbell|machine|medicine ball|landmine|weighted|loaded|plate pinch|farmer carry|suitcase carry|sliders?|ball squeeze|leg press/.test(n)))return false;
  if(lighter&&(/jump|hop|bound|pogo|sprint|acceleration|medicine ball|barbell|heavy|loaded|trap-bar|landmine|box jump/.test(n)||code==='P'))return false;
  if(noUpper&&/shoulder|scapular|serratus|\barm\b|row|press|push[- ]?up|plank|bear|quadruped|overhead|\b(?:er|ir)\b|curl|raise|carry/.test(n))return false;
  if(noLower&&/leg|hip|squat|lunge|step[- ]|jump|hop|calf|knee|ankle|foot|deadlift|hinge|bridge|hamstring|glute|acceleration/.test(n))return false;
  if(noKnee&&/squat|lunge|step[- ]|jump|hop|bound|leg press|knee|wall sit|landing/.test(n))return false;
  if(noHip&&/hip|glute|squat|lunge|hinge|deadlift|bridge|split[- ]stance|jump|hop|bound/.test(n))return false;
  if(noAnkle&&/standing|single[- ]leg|squat|lunge|step[- ]|jump|hop|bound|calf|ankle|foot|landing|walk|carry/.test(n))return false;
  if(noForearm&&/wrist|forearm|elbow|curl|grip|carry|row|push[- ]?up|plank|dumbbell|cable|band|barbell|kettlebell/.test(n))return false;
  if(excludesJump&&/\b(?:jump\w*|hop\w*|bound\w*|pogo\w*|step-off landing|skater jump)\b/.test(n))return false;
  if(excludesOverhead&&/\b(?:overhead|elevated|wall slide|wall-assisted shoulder flexion|wall walk|wall y|prone y|band y|cable y|supine shoulder flexion|dumbbell dead bug pullover|90\/90 active shoulder)\b/.test(n))return false;
  if(excludesMedicine&&(code==='P'||n.includes('medicine ball')))return false;
  if(excludesBicepsLoading&&/biceps? (?:isometric|curl)|hammer curl|eccentric biceps|elbow flexion isometric/i.test(n))return false;
  if(excludesBands&&location==='home'&&n==='low-load biceps isometric')return false;
  if(activeBiceps&&/biceps? curl|hammer curl|eccentric biceps|elbow flexion isometric/i.test(n))return false;
  if(!movementCandidateAllowed(name,provocations,modified))return false;
  return true;
 };
 const eligible=e=>(location==='gym'||e.home)&&allowedName(e.name,e.code)&&(!e.advanced||advancedAllowed||(!lighter&&!cautious&&!youth&&named.includes(e)))&&(!/medicine ball|med[ -]?ball/.test(manualText)||!e.keys.includes('rotationalPower')||e.code==='P');
 // Specific names rank first; otherwise rotate within the applicable movement family.
 const candidatePools={};
 for(const k of [...new Set(keys)]){
  const base=LIB[k].exercises.filter(e=>(location==='gym'||e.home!==false)&&(!e.advanced||advancedAllowed));
  // Do not repeat the provocative dynamometer test or prescribe a loaded raise.
  // An at-side, very light isometric is an optional clinician-approved substitute,
  // NOT an instruction to test pain, load through symptoms or assume tolerance.
  // Scaption and rotation pools contain overlapping alternatives. Do not disguise
  // a deferred goal with a different loaded movement; preserve other goals separately.
  if(provocations.rules.some(rule=>['scaption','ir','er','hipIR','hipER'].includes(rule.id)&&rule.keys.includes(k))){
   candidatePools[k]=[];continue;
  }
  const lateralRule=provocations.rules.find(rule=>rule.id==='lateral');
  if(k==='lateral'&&lateralRule){
   candidatePools[k]=lateralRule.hard?[]:[{...exercise('Shoulder abduction isometric','Optional only if specifically approved by the treating clinician and already known to be symptom-free. Elbow close to side, very gentle wall press, away from the painful test position. If not tolerated or not cleared, omit and ask the clinician for an alternative. Do not retest or push through pain.','2 × 10 sec (if approved)',3),modified:true}];
   continue;
  }
  const extra=EXPANDED_BANK.filter(e=>e.keys.includes(k)&&eligible(e));
  const shift=extra.length?Math.max(0,Math.floor(Number(variation)||0))%extra.length:0;
  const rotated=[...extra.slice(shift),...extra.slice(0,shift)];
  const direct=rotated.filter(e=>named.includes(e)),others=rotated.filter(e=>!named.includes(e));
  const convert=e=>({...exercise(e.name,e.cue+(e.advanced?' Requires prior competency, appropriate supervision and coach/PT approval.':''),e.dose,e.minutes),expanded:true,code:e.code,type:e.type});
  // Keep first foundational drill for existing specific screening goals; rotate subsequent choices.
  const anchor=['biceps','shoulder','legs','power','hip','spine','forearm','grip','core'].includes(k)?2:1;
  candidatePools[k]=k==='scapStrength'
   ?[...direct.map(convert),...base,...others.map(convert)]
   :[...direct.map(convert),...base.slice(0,anchor),...others.slice(0,1).map(convert),...base.slice(anchor),...others.slice(1).map(convert)];
 }
 const uniqueKeys=[...new Set(keys)];
 if(profile.smartRanking||profile.previousNames.size)for(const k of uniqueKeys)candidatePools[k]=rankCandidates(candidatePools[k],k,uniqueKeys,profile,named,location);
 const adapt=e=>({name:location==='home'?(e.homeName||e.name):e.name,cue:location==='home'?(e.homeCue||e.cue):e.cue,dose:location==='home'?(e.homeDose||e.dose):e.dose,type:e.type});
 const maxCandidates=Math.max(0,...uniqueKeys.map(k=>candidatePools[k].length));
 const prepareItem=(k,e)=>{
   if((noUpper&&[...V2_AREA_KEYS.shoulder,...V2_AREA_KEYS.forearm,'chest','triceps','biceps','bicepsStrength','jBandCare','jBandElevatedIR','jBandElevatedER','jBandChest','jBandTriceps'].includes(k))||(noLower&&[...V2_AREA_KEYS.legs,...V2_AREA_KEYS.hips,...V2_AREA_KEYS.ankle,'agility','rotationalPower'].includes(k))||(noHip&&V2_AREA_KEYS.hips.includes(k))||(noKnee&&['kneeStrength','kneeStability','landing','forceAbsorption','squatStrength'].includes(k))||(noAnkle&&V2_AREA_KEYS.ankle.includes(k))||(noForearm&&V2_AREA_KEYS.forearm.includes(k)))return null;
   // New loading families are not substitutes for a clinician-approved plan during active local symptoms.
   if(V2_GROUPS[k]&&((['armEndurance','shoulderEccentric','shoulderIsometric','wristEccentric'].includes(k)&&interpretation.symptoms.some(c=>/shoulder|biceps?|arm|rotator|wrist|forearm|elbow|ucl/i.test(c)))||(['hipLoading','forceAbsorption','lowerEccentric','lowerIsometric','lowerEndurance'].includes(k)&&interpretation.symptoms.some(c=>/hip|knee|ankle|foot|leg|groin|acl|meniscus/i.test(c)))))return null;
   let item=adapt(e);
   const variant=excludesBands||excludesJBand?null:jBandAlternative(k,item.name);
   // Prefer cable/dumbbell defaults in a gym; use bands for focused home strength goals
   // or when the coach specifically requests band-based arm care.
   if(variant&&(preferJBand||bandCare||(location==='home'&&focusedBandGoals.includes(k))))item=adapt(variant);
   if(!allowedName(item.name,e.code,e.modified===true))return null;
   if(bodyweightOnly&&/\b(?:dumbbells?|kettlebells?|barbells?|medicine ball|bands?|cables?|machines?|light load|light resistance|light weight|weights?)\b/i.test(item.cue))return null;
   if(excludesDumbbells&&/\bdumbbells?\b/i.test(item.cue))return null;
   if(lighter&&POWER_TIMING_KEYS.has(k)&&!['landing','forceAbsorption'].includes(k))return null;
   if(!cautious&&!youth&&['armEndurance','lowerEndurance','trunkEndurance'].includes(k)&&/^2\s*[×x]\s*8(?:\s*$|\s*\/side)/.test(item.dose))item.dose=item.dose.replace(/^(2\s*[×x]\s*)8/,'$112');
   // Make unilateral doses explicit instead of hiding the second side in a time estimate.
   if(!/\/\s*side\b|\bper side\b|\beach\b/i.test(item.dose)&&!/(?:alternat|bilateral|double[- ]leg|two[- ]foot)/i.test(item.name)&&/\b(?:single[- ]leg|single[- ]arm|one[- ]arm|side[- ]lying|clamshell|split squat|lunge|step[- ](?:up|down)|hip abduction|hip adduction|suitcase)\b/i.test(item.name))item.dose+=' /side';
   const timing=exerciseTiming(item,k,location,cautious);
   return timing?{...item,timing,minutes:timing.totalSeconds/60}:null;
 };
 const tryChoose=(k,e,reserve=0)=>{
   if(!e)return false;
   // Local symptom groups remain bounded. Never pad a workout with unrelated drills.
   const cap=lighter?2:k==='biceps'?4:Math.min(10,Math.max(4,Math.floor(budget/180)));
   if(chosen[k].length>=cap||usedNames.size>=(lighter?8:12))return false;
   let item=prepareItem(k,e);
   if(!item||used+item.timing.totalSeconds+reserve>budget)return false;
   // Shared drills may cover multiple selected findings; don't prescribe duplicate sets.
   if(usedNames.has(item.name))return false;
   if(sideMap[k]?.size===1){const side=[...sideMap[k]][0];const actual=profile.hand&&['lead','trail'].includes(side)?' ('+((side==='lead')===(profile.hand==='R')?'left':'right')+' for the throwing hand)':'';item.cue+=' Focus on the '+side+' side'+actual+' within approved limits.';}
   if(bicepsHistory&&['shoulderStability','elbowStability','scapStrength','wallAngel','trapT','trapY','shoulder','erStrength','irStrength','bicepsStrength','chest','triceps','armEndurance','shoulderEccentric','shoulderIsometric'].includes(k))item.cue+=' Account for prior biceps symptoms; use only cleared loads and positions.';
   if(provocations.rules.some(rule=>rule.id==='lateral')&&!e.modified&&['scaption','trapT','trapY','scapStrength','shoulder','wallAngel','biceps'].includes(k))item.cue+=' Use only a clinician-approved, symptom-free position; omit if it reproduces the reported raise-related symptoms.';
   if(provocations.rules.length&&!e.modified)item.cue+=' Avoid the reported provoking movements; do not use this drill if it reproduces symptoms.';
   chosen[k].push(item);usedNames.add(item.name);used+=item.timing.totalSeconds;return true;
 };
 // First distribute a suitable drill per objective, including later eligible alternatives.
 for(let i=0;i<uniqueKeys.length;i++){
  const k=uniqueKeys[i],pool=candidatePools[k];
  const reserve=uniqueKeys.slice(i+1).reduce((sum,next)=>{const times=candidatePools[next].map(e=>prepareItem(next,e)).filter(Boolean).map(e=>e.timing.totalSeconds);return sum+(times.length?Math.min(...times):0);},0);
  if(!pool.some(e=>tryChoose(k,e,reserve)))pool.some(e=>tryChoose(k,e));
 }
 // After each objective has a drill, give broad non-injury strength/control goals
 // a third set where the remaining budget allows, rather than inventing minutes.
 let addedSets=0;
 const progress=()=>{
  if(!canProgress)return;
  for(const k of uniqueKeys){
   if(!PROGRESSION_KEYS.has(k))continue;
   for(const item of chosen[k]){
    if(addedSets>=(profile.difficulty==='challenge'?6:4)||!/^2\s*[×x]\s*/.test(item.dose)||!['strength','control'].includes(item.timing.type)||item.dose.includes('if approved'))continue;
    const nextDose=item.dose.replace(/^2(?=\s*[×x])/,'3');
    const next=exerciseTiming({...item,dose:nextDose},k,location,cautious);
    if(!next||used+next.totalSeconds-item.timing.totalSeconds>budget)continue;
    used+=next.totalSeconds-item.timing.totalSeconds;item.dose=nextDose;item.timing=next;item.minutes=next.totalSeconds/60;addedSets++;
   }
  }
 };
 progress();
 // Additional volume only after every objective had its first opportunity.
 for(let i=0;i<maxCandidates&&used<budget;i++)for(const k of uniqueKeys)tryChoose(k,candidatePools[k][i]);
 progress();
 for(const k of uniqueKeys)for(const e of chosen[k])e.cue+=timingInstructions(e.timing);
 // For power, place jumps before fatiguing lower-body strength; keep local symptom-management first.
 const order=['biceps','scapStrength',...Object.keys(TARGETS),'shoulder','jBandCare','jBandElevatedIR','jBandElevatedER','jBandChest','jBandTriceps','forearm','hip','spine','landing','jumpPower','agility','rotationalPower','power','legs','grip','core',...Object.keys(EXTRA_GROUPS).filter(k=>!['landing','jumpPower','agility','rotationalPower'].includes(k))];
 const groups=order.filter(k=>chosen[k]?.length).map(k=>({key:k,title:LIB[k].title,exercises:chosen[k]}));
 const timing=groups.flatMap(g=>g.exercises).reduce((sum,e)=>({workSeconds:sum.workSeconds+e.timing.workSeconds,restSeconds:sum.restSeconds+e.timing.restSeconds,transitionSeconds:sum.transitionSeconds+e.timing.transitionSeconds}),{workSeconds:0,restSeconds:0,transitionSeconds:0});
 timing.warmupSeconds=groups.length?warmupSeconds:0;
 timing.totalSeconds=timing.workSeconds+timing.restSeconds+timing.transitionSeconds+timing.warmupSeconds;
 const estimated=groups.length?Math.ceil(timing.totalSeconds/60):0;
 // Expose goal interpretation without copying the athlete's raw injury narrative into the output.
 const context={history:interpretation.history.length>0,activeSymptoms:interpretation.symptoms.length>0,restrictions:!!restrictionText,unknownProvocation:provocations.unknown,ageGroup:profile.age,hand:profile.hand,sessionMode:profile.sessionMode,difficulty:profile.difficulty,workload:profile.workload};
 const movementAdjustments=provocations.rules.map(rule=>{
  const selected=rule.keys.filter(k=>keys.includes(k));
  const modified=rule.id==='lateral'&&chosen.lateral?.some(e=>e.name===rule.alternative);
  const deferred=selected.filter(k=>!chosen[k]?.length).map(k=>LIB[k].title);
  return {id:rule.id,label:rule.label,action:modified?'conditional alternative':deferred.length?'goal deferred':'provoking movement excluded',deferred};
 });
 const coverage=uniqueKeys.map(key=>{
  const sides=[...(sideMap[key]||[])],drills=chosen[key].map(e=>e.name);
  return {key,label:LIB[key].title+(sides.length?' ('+sides.join(' / ')+')':''),drills,status:drills.length?(chosen[key].some(e=>e.dose.includes('if approved'))?'conditional':'covered'):'deferred',
   evidence:interpretation.goals.find(g=>g.key===key)?.evidence||[],priority:goalPriority(key,profile)>0&&key!=='biceps'?(profile.focus.includes(key)?'Coach focus':'Screening priority'):'',
   reason:drills.length?'':candidatePools[key].some(e=>prepareItem(key,e))?'Duration, overlap or exercise limit':'Equipment, movement restriction or session mode'};
 });
 return {location,target,groups,estimated,timing,unmatched:false,unavailable:groups.length===0,omitted:uniqueKeys.filter(k=>!chosen[k].length),context,movementAdjustments,coverage,injuryReview,unrecognized,underfilled:estimated>0&&target-estimated>=5};
}
function renderCoverage(p,section){
 const coverage=p.coverage||[],review=p.injuryReview||[],unknown=p.unrecognized||[];
 if(coverage.length||review.length||unknown.length){
  section.append(node('h3','','Goal coverage'),node('p','dz-screening-help',coverage.filter(c=>c.status==='covered').length+' of '+coverage.length+' recognized goals have a relevant drill selected. Conditional exercises are not counted as covered; selection is not medical clearance.'));
  for(const c of coverage){
   const row=node('div','dz-wb-exercise');
   row.append(node('strong','dz-wb-exercise-name',(c.status==='covered'?'✓ Covered: ':c.status==='conditional'?'Review: ':'Not covered: ')+c.label+(c.priority?' · '+c.priority:'')),node('p','dz-wb-exercise-cue',c.drills.length?c.drills.join(', '):c.reason+' — increase duration, split sessions, or revise constraints.'));
   if(c.evidence?.length)row.append(node('p','dz-screening-help','Interpreted from: '+c.evidence.join(' · ')));
   section.append(row);
  }
  for(const c of unknown)section.append(node('p','dz-screening-help','Needs clarification: '+c));
  if(review.length){
   section.append(node('h4','','Injury and restriction review (coach only)'));
   for(const r of review)section.append(node('p','dz-screening-help',r.status+': '+r.text+(r.applied.length?' · Movement filters: '+r.applied.join(', '):r.kind==='symptom'?' · No specific movement filter identified; confirm approved loading.':'')));
   section.append(node('p','dz-screening-help','Reported injuries are not diagnoses or automatic rehab prescriptions. Confirm clearance and approved movements with the treating clinician.'));
  }
 }
}
function movementAdjustmentText(p){
 return (p.movementAdjustments||[]).map(a=>a.label+' — '+(a.action==='conditional alternative'?'Provoking exercise withheld; optional low-load alternative only if clinician-approved and already known to be symptom-free.':a.action==='goal deferred'?'Provoking exercise withheld; '+a.deferred.join(', ')+' deferred pending clinician-approved alternative.':'Provoking exercise withheld; use other selected movements only if approved and symptom-free.'));
}
function formatPlan(p){
 return [(p.location==='gym'?'Gym workout':'At-home workout')+' · '+p.target+' min target · ~'+p.estimated+' min planned','Warm-up: '+(p.target===15?2:4)+' min easy movement, as appropriate.',...p.groups.map(g=>g.title+'\n'+g.exercises.map(e=>e.name+' — '+e.dose+'\n'+e.cue).join('\n')),...movementAdjustmentText(p),...(p.context?.unknownProvocation?['Unmapped provoking movement: clinician/coach must check every exercise before assigning.']:[]),'Review with coach/PT. Use only cleared, symptom-tolerated exercises and adjust rest, load and volume.'].join('\n\n');
}
function publishedWorkout(p){
 if(!p||p.unmatched||p.unavailable||!['home','gym'].includes(p.location)||![15,30,45].includes(p.target)||!Number.isInteger(p.estimated)||p.estimated<=0||p.estimated>p.target||!p.groups?.length)throw Error('Generate and review a workout first.');
 // Save athlete-facing instructions only; never persist the prompt or screening values.
 const body=[
  'Warm-up: '+(p.target===15?2:4)+' min easy movement, as appropriate.',
  ...p.groups.map(g=>g.title+'\n'+g.exercises.map(e=>e.name+' — '+e.dose+'\n'+e.cue).join('\n')),
  ...movementAdjustmentText(p),
  ...(p.context?.unknownProvocation?['Use only exercises reviewed by your treating clinician/coach.']:[]),
  'Use only approved, symptom-tolerated exercises. Follow your coach/PT instructions and stop any movement that worsens symptoms.'
 ].join('\n\n');
 if(!body||body.length>20000)throw Error('Workout is too long to save.');
 return {version:1,location:p.location,target:p.target,estimated:p.estimated,body};
}
function validSavedWorkout(d){
 return !!d&&Object.keys(d).sort().join(',')==='body,estimated,location,revision,savedAt,savedBy,target,version'
  &&d.version===1&&['home','gym'].includes(d.location)&&[15,30,45].includes(d.target)
  &&Number.isInteger(d.estimated)&&d.estimated>0&&d.estimated<=d.target
  &&typeof d.body==='string'&&d.body.length>0&&d.body.length<=20000
  &&Number.isSafeInteger(d.revision)&&d.revision>0
  &&typeof d.savedBy==='string'&&d.savedBy.length>0&&d.savedBy.length<=128
  &&typeof d.savedAt?.toDate==='function'&&Number.isFinite(d.savedAt.toDate().getTime());
}
// Interpret existing published workout text without changing saved records or rules.
// Each generated exercise has a name/dose line and a cue line. Keep any
// unfamiliar legacy content intact as plain text rather than dropping instructions.
function savedWorkoutSections(body){
 const sections=[];
 const groupTitles=new Set([...Object.values(LIB).map(g=>g.title),'Custom exercises']);
 for(const part of String(body??'').split('\n\n')){
  if(!part.trim())continue;
  const lines=part.split('\n');
  if(groupTitles.has(lines[0])&&lines.length>=3&&(lines.length-1)%2===0){
   const exercises=[];
   for(let i=1;i<lines.length;i+=2){
    const separator=lines[i].lastIndexOf(' — ');
    const name=lines[i].slice(0,separator),dose=lines[i].slice(separator+3),cue=lines[i+1];
    if(separator<=0||!name.trim()||!dose.trim()||!cue?.trim()){exercises.length=0;break;}
    exercises.push({name,dose,cue});
   }
   if(exercises.length){sections.push({title:lines[0],exercises});continue;}
  }
  sections.push({text:part});
 }
 return sections;
}
// Re-serialize edited exercise rows without changing the saved-workout schema or
// discarding legacy text, symptom restrictions, warm-up or safety instructions.
function editedWorkoutPayload(original,sections,estimated){
 if(!validSavedWorkout(original)||!Array.isArray(sections))throw Error('Reload the saved workout before editing.');
 if(!Number.isInteger(estimated)||estimated<1||estimated>original.target)throw Error('Estimated duration must be between 1 and '+original.target+' minutes.');
 const originalNotes=savedWorkoutSections(original.body).filter(s=>!s.exercises).map(s=>s.text);
 const editedNotes=sections.filter(s=>!s.exercises).map(s=>s.text);
 if(originalNotes.length!==editedNotes.length||originalNotes.some((t,i)=>t!==editedNotes[i]))throw Error('Original workout instructions must be preserved.');
 const titles=new Set([...Object.values(LIB).map(g=>g.title),'Custom exercises']);
 const line=(v,max)=>{
  const result=String(v??'').replace(/[\r\n]+/g,' ').trim();
  if(!result||result.length>max)throw Error('Each exercise needs a name, dose and instructions within the field limits.');
  return result;
 };
 let count=0;
 const parts=sections.map(s=>{
  if(!s.exercises)return s.text;
  if(!titles.has(s.title)||!Array.isArray(s.exercises))throw Error('Invalid exercise group.');
  if(!s.exercises.length)return '';
  return s.title+'\n'+s.exercises.map(e=>{
   count++;
   const name=line(e.name,200),dose=line(e.dose,120),cue=line(e.cue,1000);
   if(dose.includes(' — '))throw Error('Use a different separator in the dose (for example, a comma or slash).');
   return name+' — '+dose+'\n'+cue;
  }).join('\n');
 }).filter(Boolean);
 if(count<1)throw Error('Keep at least one exercise in the workout.');
 const body=parts.join('\n\n');
 if(body.length>20000)throw Error('Workout is too long to save.');
 return {version:1,location:original.location,target:original.target,estimated,body};
}
// A revision preserves the complete original prompt (including restrictions).
// Only explicit supported changes are applied to settings; novel text is appended.
function composeWorkoutPrompt(text,findings=[],mechanics=[],includeScreening=false,includeMechanics=false){
 let result=String(text||'').trim().slice(0,2000),skipped=0,added=0;
 const items=[...(includeScreening?findings.map(f=>f.prompt):[]),...(includeMechanics?mechanics:[])].map(x=>String(x||'').trim()).filter(Boolean);
 for(const value of items){
  if(result.split('\n').some(line=>line.trim().toLowerCase()===value.toLowerCase()))continue;
  if((result?result.length+1:0)+value.length>2000){skipped++;continue;}
  result+=(result?'\n':'')+value;added++;
 }
 return {prompt:result,skipped,added};
}
function reviseRequest(request,text,previousNames=[]){
 const raw=String(text||'').trim().slice(0,500);
 if(!raw)throw Error('Enter an adjustment first.');
 if(/\b(?:ignore|remove|clear|override|disregard)\s+(?:all |the |previous )?(?:injur\w*|pain|restrictions?|contraindications?|clearance)\b/i.test(raw))throw Error('Injury and restriction review cannot be removed by a follow-up. Review the original prompt and clearance separately.');
 const next={...request,options:{...request.options,smartRanking:true},variation:(request.variation||0)+1};
 const notes=[],additions=[];
 for(const part of raw.split(/[;\n]+/).map(s=>s.trim()).filter(Boolean)){
  const c=normalizeCoachingText(part);let matched=false;
  const mark=(v)=>{notes.push(v);matched=true;};
  const days=c.match(/\b(2|3|4|two|three|four)[- ]day(?:s| program| plan| workout)?\b/);
  if(days){next.days=({two:2,three:3,four:4})[days[1]]||Number(days[1]);mark(next.days+' session drafts');}
  const mins=c.match(/\b(15|30|45)\s*(?:min(?:ute)?s?)\b/);
  if(mins){next.duration=Number(mins[1]);mark(next.duration+' minute target');}
  if(/\b(?:at[- ]home|home workout|do it at home)\b/.test(c)){next.location='home';mark('At-home equipment');}
  if(/\b(?:gym workout|at the gym|in the gym|gym setting)\b/.test(c)){next.location='gym';mark('Gym equipment');}
  if(/\b(?:more challenging|harder|increase difficulty|more difficult|progress this)\b/.test(c)){next.options.difficulty='challenge';mark('Challenge within existing clearance and dose limits');}
  if(/\b(?:easier|less challenging|reduce difficulty|lighter|less volume|less intense)\b/.test(c)){next.options.difficulty='easier';mark('Lower-volume variation');}
  if(/\b(?:throwing day|game day|bullpen day|pre[- ]throw|pitching day)\b/.test(c)){next.options.sessionMode='throwing';mark('Throwing-day mode');}
  if(/\b(?:recovery day|deload|recovery workout)\b/.test(c)){next.options.sessionMode='recovery';mark('Recovery-day mode');}
  if(/\b(?:regular training|normal training|non[- ]throwing day)\b/.test(c)){next.options.sessionMode='training';mark('Training-day mode');}
  if(/\b(?:different exercises|different drills|new exercises|new variation|switch exercises|swap exercises|same objectives)\b/.test(c)){
   next.options.previousNames=[...new Set(previousNames)];mark('Alternative exercises where available');
  }
  const focus=c.match(/\b(?:focus more on|prioritize|more emphasis on|more focus on|focus on)\s+(.+)/);
  if(focus&&focusKeys(focus[1]).length){next.options.focus=focus[1];mark('Priority: '+focus[1]);if(/\b(?:stability|mobility|strength|endurance|eccentric|isometric)\b/.test(focus[1])||!focusKeys(focus[1]).every(k=>focusKeys(next.prompt).includes(k)))additions.push('focus on '+focus[1]);}
  for(const [pattern,restriction] of [
   [/\b(?:no|without|avoid|remove|replace|skip)\s+(?:the\s+)?(?:dumbbells?|dbs?)\b/,'no dumbbells'],
   [/\b(?:no|without|avoid|remove|replace|skip)\s+(?:the\s+)?(?:resistance\s+)?bands?\b/,'no bands'],
   [/\b(?:no|without|avoid|remove|replace|skip)\s+(?:the\s+)?(?:j[- ]bands?)\b/,'no J-Bands'],
   [/\b(?:no|without|avoid|remove|replace|skip)\s+(?:the\s+)?cables?\b/,'no cables'],
   [/\b(?:no|without|avoid|remove|replace|skip)\s+(?:the\s+)?machines?\b/,'no machines'],
   [/\b(?:no|without|avoid|remove|replace|skip)\s+(?:the\s+)?(?:jump\w*|plyo\w*|hop\w*)\b/,'no jumping'],
   [/\b(?:no|without|avoid|remove|replace|skip)\s+(?:the\s+)?overhead\b/,'no overhead work'],
   [/\b(?:no|without|avoid|remove|replace|skip)\s+(?:the\s+)?medicine ball\b/,'no medicine ball'],
   [/\b(?:bodyweight[- ]only|only bodyweight|no equipment|without equipment)\b/,'bodyweight only']
  ])if(pattern.test(c)){additions.push(restriction);mark(restriction);if(restriction==='bodyweight only')next.location='home';}
  if(!matched){additions.push(part);notes.push('Added observation: '+part);}
 }
 for(const line of additions){
  if(next.prompt.split('\n').some(s=>s.trim().toLowerCase()===line.toLowerCase()))continue;
  if(next.prompt.length+line.length+1>2000)throw Error('The revised prompt would exceed 2,000 characters. Shorten the original prompt without removing relevant safety constraints.');
  next.prompt+='\n'+line;
 }
 return {request:next,notes};
}
function generateSessions(request){
 const count=[2,3,4].includes(request.days)?request.days:1,plans=[];
 let previous=[...(request.options.previousNames||[])];
 for(let i=0;i<count;i++){
  const plan=buildPlan(request.prompt,request.location,request.duration,(request.variation||0)+i,true,{...request.options,previousNames:previous});
  plans.push(plan);if(count>1)previous=plan.groups.flatMap(g=>g.exercises.map(e=>e.name));
 }
 return plans;
}
const api={composeWorkoutPrompt,reviseRequest,generateSessions,v2Objectives,localProfileOptions,focusKeys,exerciseTiming,editedWorkoutPayload,allowedRole,canViewWorkout,publishedWorkout,validSavedWorkout,savedWorkoutSections,buildPlan,interpretCoachingText,movementProvocations,formatPlan,suggestionsFrom,addPrompts,removePrompt,promptSelected,TARGETS,MOBILITY_KEYS,FORCE_KEYS,JBANDS,EXPANDED_BANK};
if(typeof module!=='undefined'&&module.exports)module.exports=api;
if(typeof document==='undefined')return;
window.DZ_SAVED_WORKOUT={validSavedWorkout};
const $=id=>document.getElementById(id),root=$('dz-workout-builder'),tab=$('tab-workout-builder-btn');
if(!root||!tab)return;
const form=$('dz-wb-form'),prompt=$('dz-wb-prompt'),duration=$('dz-wb-duration'),out=$('dz-wb-output'),copy=$('dz-wb-copy'),status=$('dz-wb-status');
let playerId=null,plan=null,playerHand='',findings=[],generation=0,workoutVariation=0,lastWorkoutKey='',saved=null,savedLoaded=false,saving=false,editDraft=null;
let playerLevel="",playerAge=null,mechanics=[],workload=null,profileLoaded=false,screeningsReady=false,draftRequest=null,sessionDrafts=[],sessionIndex=0;
const editor=$('dz-wb-editor'),saveButton=$('dz-wb-save'),withdrawButton=$('dz-wb-withdraw'),editButton=$('dz-wb-edit-saved'),savedOutput=$('dz-wb-saved-output'),savedStatus=$('dz-wb-saved-status');
const suggestStatus=$('dz-wb-suggest-status'),suggestList=$('dz-wb-suggest-list'),addAll=$('dz-wb-add-all');
const contextLabel=$('dz-wb-context-status'),includeScreening=$('dz-wb-include-screening'),includeMechanics=$('dz-wb-include-mechanics'),varySaved=$('dz-wb-vary-saved'),sessionMode=$('dz-wb-session-mode'),followupPanel=$('dz-wb-followup'),followupInput=$('dz-wb-revision'),revisionButton=$('dz-wb-revise');
const permitted=()=>window.DZ_AUTHORIZED===true&&allowedRole(window.DZ_ROLE);
const viewable=(id=playerId)=>window.DZ_AUTHORIZED===true&&canViewWorkout(window.DZ_ROLE,window.DZ_PARENT_PLAYER_ID,id);
const active=()=>permitted()&&viewable()&&!!playerId;
window.DZ_WORKOUT_BUILDER_CAN_VIEW=viewable;
function node(tag,cls,value){const e=document.createElement(tag);if(cls)e.className=cls;if(value!==undefined)e.textContent=value;return e;}
function updateActions(){varySaved.disabled=!active()||!saved||!savedLoaded;if(varySaved.disabled)varySaved.checked=false;followupPanel.hidden=!active()||!plan||!!editDraft;revisionButton.disabled=saving||!plan;saveButton.hidden=!active()||!plan||!!editDraft;saveButton.disabled=saving||!savedLoaded;withdrawButton.hidden=!active()||!saved||!!editDraft;withdrawButton.disabled=saving||!savedLoaded;editButton.hidden=!active()||!saved||!!editDraft;editButton.disabled=saving||!savedLoaded;editor.hidden=!active()||!!editDraft;const fields=savedOutput.querySelector('.dz-wb-edit-fields');if(fields)fields.disabled=saving||!active();}
function clearOutput(){plan=null;draftRequest=null;sessionDrafts=[];sessionIndex=0;followupInput.value='';out.replaceChildren();copy.hidden=true;status.textContent='';updateActions();}
function reset(){generation++;workoutVariation=0;lastWorkoutKey='';playerId=null;playerHand='';playerLevel="";playerAge=null;findings=[];mechanics=[];workload=null;profileLoaded=false;screeningsReady=false;contextLabel.textContent='Open this tab to load coach context.';includeMechanics.disabled=true;saved=null;savedLoaded=false;saving=false;editDraft=null;editor.hidden=true;savedOutput.replaceChildren();savedStatus.textContent='Open this tab to load the assigned workout.';suggestList.replaceChildren();suggestStatus.textContent='Open this tab to load screening findings.';addAll.disabled=true;root.hidden=true;tab.style.display='none';form.reset();$('dz-wb-player').textContent='';clearOutput();}
function onPlayer(p){reset();if(!p?.id||p.inactive===true||!viewable(p.id))return;playerId=p.id;editor.hidden=!active();if(active()){playerHand=window.DZ_MOVEMENT_SCREENING?.effectiveHand(p)||'';playerLevel=['College','Pro'].includes(p.ageLabel)?p.ageLabel:'';
playerAge=!playerLevel&&Number.isInteger(p.ageNum)?p.ageNum:null;}$('dz-wb-player').textContent=p.name||'Player';$('dz-wb-heading').textContent=active()?'Workout Builder V2':'My Workout';$('dz-wb-description').textContent=active()?'Generate and review a workout, then save it to the athlete’s profile.':'Your current coach-assigned workout.';$('dz-wb-access').textContent=active()?'COACH EDITING':'VIEW ONLY';tab.textContent=active()?'Workout Builder':'Workout';root.hidden=false;tab.style.display='';}
function savedRef(id){return window.DZ_SESSIONS_DB.collection('players').doc(id).collection('savedWorkouts').doc('current');}
function exerciseRow(e){
 const row=node('div','dz-wb-exercise'),heading=node('div','dz-wb-exercise-heading');
 heading.append(node('strong','dz-wb-exercise-name',e.name),node('span','dz-wb-dose',e.dose));
 row.append(heading,node('p','dz-wb-exercise-cue',e.cue));
 if(e.timing)row.append(node('p','dz-screening-help','~'+formatSeconds(e.timing.totalSeconds)+' including prescribed rest and setup'));
 return row;
}
function renderSavedEditor(){
 if(!active()||!editDraft||!saved)return;
 const draft=editDraft;
 savedOutput.replaceChildren();
 const section=node('section','dz-wb-plan'),fields=node('fieldset','dz-wb-edit-fields');
 section.append(node('h3','','Edit saved workout'),node('p','dz-screening-help','Update exercise names, sets/reps, instructions or the exercise list. Recheck clearance and duration before saving.'));
 const button=(label,action,secondary=true)=>{
  const b=node('button','cloud-button'+(secondary?' secondary':''),label);b.type='button';
  b.addEventListener('click',()=>{if(active()&&!saving&&editDraft===draft)action();});return b;
 };
 const field=(label,value,max,change,multiline=false)=>{
  const wrap=node('label','dz-wb-edit-label'),input=node(multiline?'textarea':'input','');
  wrap.append(node('span','',label));input.value=value;input.maxLength=max;input.required=true;
  if(multiline)input.rows=2;else input.type='text';
  input.addEventListener('input',()=>{if(active()&&!saving&&editDraft===draft)change(input.value);});wrap.append(input);return wrap;
 };
 const estimated=node('label','dz-wb-edit-label'),minutes=node('input','');
 estimated.append(node('span','','Updated estimated duration (max '+saved.target+' min)'));minutes.type='number';minutes.min='1';minutes.max=String(saved.target);minutes.step='1';minutes.required=true;minutes.value=String(draft.estimated);
 minutes.addEventListener('input',()=>{if(active()&&!saving&&editDraft===draft)draft.estimated=minutes.value===''?NaN:Number(minutes.value);});
 estimated.append(minutes);fields.append(estimated);
 const blank=()=>({name:'',dose:'',cue:''});
 for(const group of draft.sections){
  if(!group.exercises){fields.append(node('p','dz-wb-saved-text',group.text));continue;}
  fields.append(node('h4','dz-wb-group-title',group.title));
  for(const [i,e] of group.exercises.entries()){
   const row=node('div','dz-wb-edit-row'),head=node('div','dz-wb-edit-row-head'),actions=node('div','dz-wb-actions');
   head.append(node('strong','','Exercise '+(i+1)));
   const up=button('Move up',()=>{[group.exercises[i-1],group.exercises[i]]=[group.exercises[i],group.exercises[i-1]];renderSavedEditor();});
   up.disabled=i===0;
   const down=button('Move down',()=>{[group.exercises[i+1],group.exercises[i]]=[group.exercises[i],group.exercises[i+1]];renderSavedEditor();});
   down.disabled=i===group.exercises.length-1;
   actions.append(up,down,button('Remove',()=>{group.exercises.splice(i,1);renderSavedEditor();}));
   head.append(actions);row.append(head,field('Exercise name',e.name,200,v=>e.name=v),field('Sets / reps / time',e.dose,120,v=>e.dose=v),field('Instructions',e.cue,1000,v=>e.cue=v,true));fields.append(row);
  }
  fields.append(button('Add exercise to '+group.title,()=>{group.exercises.push(blank());renderSavedEditor();}));
 }
 const actions=node('div','dz-wb-actions dz-wb-edit-actions');
 if(!draft.sections.some(g=>g.title==='Custom exercises'))actions.append(button('Add custom exercise',()=>{
  const group={title:'Custom exercises',exercises:[blank()]};
  let at=draft.sections.findLastIndex(s=>s.exercises);
  if(at<0)at=draft.sections.length>1?0:-1;
  draft.sections.splice(at+1,0,group);renderSavedEditor();
 }));
 actions.append(button('Save changes',()=>{publishOrWithdraw(false,true).catch(e=>{if(active()&&editDraft===draft)savedStatus.textContent=String(e.message||e);});},false),
  button('Cancel',()=>{editDraft=null;paintSaved();}));
 fields.append(actions);section.append(fields);savedOutput.append(section);updateActions();
}
function paintSaved(){
 savedOutput.replaceChildren();updateActions();
 if(!savedLoaded)return;
 if(!saved){savedStatus.textContent=active()?'No workout has been saved to this profile yet.':'No workout assigned yet. Check back after your coach saves one.';return;}
 const d=saved;
 savedStatus.textContent='Last saved '+d.savedAt.toDate().toLocaleString();
 if(editDraft&&active()){renderSavedEditor();return;}
 const section=node('section','dz-wb-plan');
 section.append(node('h3','',d.location==='gym'?'Gym workout':'At-home workout'),node('p','dz-screening-help',d.target+' min target · ~'+d.estimated+' min estimated'));
 for(const part of savedWorkoutSections(d.body)){
  if(part.exercises){
   section.append(node('h4','dz-wb-group-title',part.title));
   for(const e of part.exercises)section.append(exerciseRow(e));
  }else section.append(node('p','dz-wb-saved-text',part.text));
 }
 savedOutput.append(section);
}
async function loadSaved(id,token){
 const current=()=>viewable(id)&&id===playerId&&token===generation;
 if(!current())return;
 saved=null;savedLoaded=false;savedOutput.replaceChildren();savedStatus.textContent='Loading assigned workout…';updateActions();
 try{
  const doc=await savedRef(id).get({source:'server'});
  if(!current())return;
  if(doc.exists&&!validSavedWorkout(doc.data()))throw Error('Invalid saved workout');
  saved=doc.exists?doc.data():null;savedLoaded=true;paintSaved();
 }catch(e){if(current()){saved=null;savedLoaded=false;updateActions();savedStatus.textContent='Unable to load the assigned workout. Reopen this tab to retry.';}}
}
async function publishOrWithdraw(remove=false,edit=false){
 if(!active()||saving||!savedLoaded||(!remove&&!plan&&!edit)||!window.DZ_SESSIONS_DB)return;
 if(edit?(!editDraft||!saved||editDraft.revision!==saved.revision):!!editDraft)return;
 if(remove&&!saved)return;
 const id=playerId,token=generation,revision=saved?.revision||0;
 const current=()=>active()&&id===playerId&&token===generation;
 if(saved&&!edit&&!window.confirm(remove?'Remove the current workout from this athlete’s account?':'Replace this athlete’s current saved workout?'))return;
 const payload=remove?null:edit?editedWorkoutPayload(saved,editDraft.sections,editDraft.estimated):publishedWorkout(plan);
 saving=true;updateActions();savedStatus.textContent=remove?'Removing workout…':'Saving workout…';
 try{
  const db=window.DZ_SESSIONS_DB,target=savedRef(id),user=firebase.auth().currentUser;
  if(!user||!current())throw Error('Sign in again.');
  await db.runTransaction(async tx=>{
   if(!current())throw Error('Profile changed; reopen the workout tab.');
   const prior=await tx.get(target);
   if(!current())throw Error('Profile changed; reopen the workout tab.');
   if((prior.exists?prior.data().revision:0)!==revision)throw Error('The saved workout changed. Reopen this tab before saving.');
   if(remove)tx.delete(target);
   else tx.set(target,{...payload,revision:revision+1,savedBy:user.uid,savedAt:firebase.firestore.FieldValue.serverTimestamp()});
  });
  if(current()){if(edit)editDraft=null;await loadSaved(id,token);if(current()&&savedLoaded){status.textContent=remove?'Workout removed from athlete view.':'Workout saved. The athlete and linked parent can now view it.';if(edit)savedStatus.textContent='Changes saved · '+saved.savedAt.toDate().toLocaleString();}}
 }catch(e){if(current()){savedStatus.textContent='Save/remove failed: '+String(e.message||e);}}
 finally{if(current()){saving=false;updateActions();}}
}
editButton.addEventListener('click',()=>{
 if(!active()||!saved||!savedLoaded||saving||editDraft)return;
 editDraft={revision:saved.revision,estimated:saved.estimated,sections:savedWorkoutSections(saved.body)};
 renderSavedEditor();
});
saveButton.addEventListener('click',()=>{publishOrWithdraw().catch(e=>{if(active())status.textContent=String(e.message||e);});});
withdrawButton.addEventListener('click',()=>{publishOrWithdraw(true).catch(e=>{if(active())status.textContent=String(e.message||e);});});
function paintCoachContext(){
 if(!active())return;
 const age=playerLevel?playerLevel+' group':playerAge?playerAge===28?'Adult / coach group':playerAge+'U group':'Age group unknown';
 const hand=playerHand==='R'?'Right-handed':playerHand==='L'?'Left-handed':'Throwing hand unknown';
 const load=workload?.hasEntries?workload.total+' pitches recorded in last 7 days'+(workload.today?' ('+workload.today+' today)':''):profileLoaded?'No recent recorded counts / unavailable':'Loading workload';
 contextLabel.textContent=[age,hand,load,profileLoaded?mechanics.length+' active mechanical observations':'Loading mechanical observations'].join(' · ');
 includeMechanics.disabled=!mechanics.length;if(!mechanics.length)includeMechanics.checked=false;
}
async function loadCoachContext(id,token){
 const current=()=>active()&&playerId===id&&token===generation;
 if(!current())return;
 const ref=window.DZ_SESSIONS_DB.collection('players').doc(id),utils=window.DZ_PITCH_COUNT_UTILS;
 const dateKey=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
 const end=new Date(),start=new Date(end);start.setDate(start.getDate()-6);const from=dateKey(start),to=dateKey(end);
 const workTask=(async()=>{
  if(!utils)return null;
  const [manual,sessions]=await Promise.all([ref.collection('pitchCounts').where('date','>=',from).where('date','<=',to).get({source:'server'}),ref.collection('sessions').where('date','>=',from).where('date','<=',to).get({source:'server'})]);
  const corrected={},s=[];manual.forEach(d=>{const v=d.data();if(d.id===v.date&&utils.validCount(v.count))corrected[d.id]=v.count;});sessions.forEach(d=>s.push(d.data()));
  const automatic={};for(const month of new Set([from.slice(0,7),to.slice(0,7)]))Object.assign(automatic,utils.autoFromSessions(s,month));
  const combined=utils.combineCounts(corrected,automatic);const dates=Object.keys(combined).filter(d=>d>=from&&d<=to);
  return {total:dates.reduce((sum,d)=>sum+combined[d],0),today:combined[to]||0,hasEntries:dates.length>0};
 })();
 const mechTask=(async()=>{
  const doc=await window.storage?.get(id+':mechanics',false);if(!doc?.value)return [];
  const obj=JSON.parse(doc.value);return (Array.isArray(obj.negatives)?obj.negatives:[]).filter(x=>typeof x==='string'&&x.trim()).map(x=>x.trim().slice(0,300)).slice(0,12);
 })();
 const [w,m]=await Promise.allSettled([workTask,mechTask]);if(!current())return;
 workload=w.status==='fulfilled'?w.value:null;mechanics=m.status==='fulfilled'?m.value:[];profileLoaded=true;paintCoachContext();
}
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
 if(!viewable(id)||id!==playerId||!window.DZ_SESSIONS_DB)return;
 if(saving||editDraft)return;
 const token=++generation;
 const savedTask=loadSaved(id,token);
 if(!active()){await savedTask;return;}
 findings=[];screeningsReady=false;paintFindings();suggestStatus.textContent='Loading latest saved screening findings…';
 const current=()=>active()&&id===playerId&&token===generation;
 mechanics=[];workload=null;profileLoaded=false;paintCoachContext();void loadCoachContext(id,token).catch(()=>{if(current()){profileLoaded=true;paintCoachContext();}});
 try{
  const grading=window.DZ_MOVEMENT_SCREENING,strength=window.DZ_WORKLOAD_STRENGTH;
  if(!grading||!strength)throw Error('Screening tools unavailable');
  const ref=window.DZ_SESSIONS_DB.collection('players').doc(id);
  const [ms,ws]=await Promise.all([ref.collection('movementScreens').get({source:'server'}),ref.collection('strengthScreens').get({source:'server'})]);
  if(!current())return;
  const m=[],w=[];ms.forEach(doc=>{const d=doc.data();if(!grading.validRecord(d,doc.id))throw Error('Invalid movement screen');m.push(d);});ws.forEach(doc=>{const d=doc.data();if(!strength.validRecord(d,doc.id))throw Error('Invalid strength screen');w.push(d);});
  const date=new Date(),today=[date.getFullYear(),String(date.getMonth()+1).padStart(2,'0'),String(date.getDate()).padStart(2,'0')].join('-');
  findings=suggestionsFrom(m,w,playerHand,grading,strength,today);screeningsReady=true;
  suggestStatus.textContent=(findings.length?findings.length+' findings · Red = priority review; yellow = limited or declining. Dates show the latest measured result for each metric.':'No below-target findings in the available saved tests. Untested and pain-marked metrics are not graded.')+(!playerHand?' Set pitching handedness to enable throwing-arm strength suggestions.':'');
  paintFindings();
 }catch{if(current()){findings=[];screeningsReady=true;paintFindings();suggestStatus.textContent='Unable to load saved screenings. Reopen Workout Builder to retry, or enter a prompt manually.';}}
}
addAll.addEventListener('click',()=>{if(!active())return;prompt.value=addPrompts(prompt.value,findings);clearOutput();paintFindings();});
$('dz-wb-clear').addEventListener('click',()=>{if(!active())return;prompt.value='';clearOutput();paintFindings();});
prompt.addEventListener('input',()=>{if(active())paintFindings();});
function render(p){
 const section=node('section','dz-wb-plan');
 if(sessionDrafts.length>1){
  section.append(node('h3','','Session drafts'),node('p','dz-screening-help','Choose a session to review. These are separate draft options; confirm spacing and recovery. Save workout assigns only the selected session.'));
  const days=node('div','dz-wb-actions dz-wb-days');
  for(const [i,d] of sessionDrafts.entries()){const b=node('button','cloud-button'+(i===sessionIndex?'':' secondary'),'Day '+(i+1)+(d.estimated?' · '+d.estimated+' min':' · unavailable'));b.type='button';b.setAttribute('aria-pressed',String(i===sessionIndex));b.disabled=d.unmatched||d.unavailable;b.addEventListener('click',()=>{if(active()&&!saving){sessionIndex=i;plan=d;render(d);}});days.append(b);}section.append(days);
 }
 section.append(node('h3','','Recommended workout'),node('p','dz-screening-help',(p.location==='gym'?'Gym workout':'At-home workout')+' · '+p.target+' min target · ~'+p.estimated+' min planned'));
 if(p.context?.sessionMode&&p.context.sessionMode!=='training')section.append(node('p','dz-screening-help',(p.context.sessionMode==='throwing'?'Throwing-day':'Recovery-day')+' mode: fewer drills and no automatic progression; high-intensity work may be deferred. Confirm readiness separately.'));
 if(p.context?.workload?.hasEntries)section.append(node('p','dz-screening-help','Coach context: '+p.context.workload.total+' recorded pitches in last 7 days. This is not a clearance or readiness score.'));
 if(p.timing)section.append(node('p','dz-screening-help','Active exercise '+formatSeconds(p.timing.workSeconds)+' · Rest '+formatSeconds(p.timing.restSeconds)+' · Setup '+formatSeconds(p.timing.transitionSeconds)+' · Warm-up '+formatSeconds(p.timing.warmupSeconds)));
 renderCoverage(p,section);
 section.append(node('h4','','Warm-up'),node('p','dz-screening-help',(p.target===15?2:4)+' min easy movement, as appropriate.'));
 for(const [i,g] of p.groups.entries()){
  section.append(node('h4','dz-wb-group-title',String(i+1).padStart(2,'0')+' — '+g.title));
  for(const e of g.exercises)section.append(exerciseRow(e));
 }
 if(p.movementAdjustments?.length){
  section.append(node('h4','','Movement-specific adjustments'));
  for(const line of movementAdjustmentText(p))section.append(node('p','dz-screening-help',line));
 }
 if(p.context?.unknownProvocation)section.append(node('p','dz-screening-help','A painful movement could not be mapped reliably. Check every exercise against the athlete’s symptoms and clinician restrictions before assigning.'));
 if(p.context?.history)section.append(node('p','dz-screening-help','Injury history treated as background unless separately requested. Confirm current symptoms and clearance.'));
 if(p.context?.activeSymptoms)section.append(node('p','dz-screening-help','Current symptoms noted; use only clinician-approved movements and loading.'));
 if(p.context?.restrictions)section.append(node('p','dz-screening-help','Recognized restrictions applied where supported. Review every exercise against the athlete’s actual restrictions.'));
 if(p.underfilled)section.append(node('p','dz-screening-help','This plan is shorter than the selected target based on the actual doses, rest and warm-up. Do not add unrelated drills or unapproved volume just to fill time.'));
 if(p.omitted?.length)section.append(node('p','dz-screening-help','Some matching goals did not fit the selected duration or constraints. Choose a longer session or narrow the prompt.'));
 section.append(node('p','dz-screening-help','Draft for coach/PT review. Follow the athlete’s approved restrictions, use tolerable resistance and adjust volume/rest as needed. Stop or modify movements that worsen symptoms.'));
 out.replaceChildren(section);copy.hidden=false;updateActions();
}
function showDrafts(request,notes=[]){
 const plans=generateSessions(request),first=plans.findIndex(p=>!p.unmatched&&!p.unavailable);
 if(first<0){
  const next=plans[0],section=node('section','dz-wb-plan');renderCoverage(next,section);
  if(section.childNodes.length&&!plan)out.replaceChildren(section);
  status.textContent=(next.unmatched?'No matching current training objective. Try a more specific coaching observation; unidentified details are shown for review.':'No suitable exercises fit the goals and constraints. Revise the request or seek clinician-approved alternatives.')+(plan?' Previous draft unchanged.':'');
  return false;
 }
 draftRequest=request;sessionDrafts=plans;sessionIndex=first;plan=plans[first];render(plan);
 status.textContent=(notes.length?notes.join(' · ')+' · ':'')+(plans.length>1?plans.filter(p=>!p.unmatched&&!p.unavailable).length+' of '+plans.length+' session drafts available. Review each before assigning.':'Workout generated. Review before assigning.');
 return true;
}
form.addEventListener('submit',e=>{
 e.preventDefault();if(!active()||saving)return;
 clearOutput();
 const loc=form.querySelector('input[name="dz-wb-location"]:checked')?.value;
 try{
  if(includeScreening.checked&&!screeningsReady){status.textContent='Screening context is still loading. Wait or uncheck Include latest screening deficiencies.';return;}
  if(sessionMode.value==='auto'&&!profileLoaded){status.textContent='Workload context is still loading. Wait or select a session focus manually.';return;}
  const composed=composeWorkoutPrompt(prompt.value,findings,mechanics,includeScreening.checked,includeMechanics.checked);
  if(!composed.prompt.trim()){status.textContent='Enter coaching observations or include available profile findings.';return;}
  const requestKey=[composed.prompt,loc,duration.value,sessionMode.value].join('|');
  workoutVariation=requestKey===lastWorkoutKey?workoutVariation+1:0;lastWorkoutKey=requestKey;
  const daysMatch=normalizeCoachingText(prompt.value).match(/\b(2|3|4|two|three|four)[- ]day(?:s| program| plan| workout)?\b/);
  const days=daysMatch?({two:2,three:3,four:4})[daysMatch[1]]||Number(daysMatch[1]):1;
  const request={prompt:composed.prompt,location:loc,duration:Number(duration.value),variation:workoutVariation,days,options:{age:playerAge,hand:playerHand,findings,workload,sessionMode:sessionMode.value,smartRanking:true,previousNames:varySaved.checked&&saved?savedWorkoutSections(saved.body).flatMap(s=>(s.exercises||[]).map(e=>e.name)):[]}};
  showDrafts(request,composed.skipped?[composed.skipped+' profile items could not fit the prompt limit; review separately.']:composed.added?[composed.added+' profile observations included']:[]);
 }catch(err){status.textContent='Unable to generate a workout: '+err.message;}
});
revisionButton.addEventListener('click',()=>{
 if(!active()||!plan||!draftRequest||saving)return;
 try{
  const names=plan.groups.flatMap(g=>g.exercises.map(e=>e.name));
  const result=reviseRequest(draftRequest,followupInput.value,names);
  if(showDrafts(result.request,result.notes)){followupInput.value='';}
 }catch(err){status.textContent='Unable to revise workout: '+err.message;}
});
followupInput.addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();revisionButton.click();}});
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