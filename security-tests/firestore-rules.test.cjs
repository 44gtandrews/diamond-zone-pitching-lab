/* Real Firestore Security Rules tests against the LOCAL emulator only.
 * These tests intentionally use fictional people and fixture player records.
 * Never use a production Firebase project or credentials for this suite.
 */
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {initializeTestEnvironment,assertFails,assertSucceeds}=
  require('@firebase/rules-unit-testing');
const {doc,collection,getDoc,getDocs,setDoc,updateDoc,deleteDoc,serverTimestamp,writeBatch,query,orderBy,startAfter,limit}=
  require('firebase/firestore');

const PROJECT_ID='demo-diamond-zone-security';
const rules=fs.readFileSync(path.join(__dirname,'..','firestore.rules'),'utf8');
const host=process.env.FIRESTORE_EMULATOR_HOST;
if(!host)throw Error('Refusing to run: FIRESTORE_EMULATOR_HOST must point to the local emulator');
if(!/^(127\.0\.0\.1|localhost|\[::1\]):\d+$/.test(host)){
 throw Error('Refusing to run: emulator must be on localhost, got '+host);
}
if(process.env.GCLOUD_PROJECT && process.env.GCLOUD_PROJECT!==PROJECT_ID){
 throw Error('Refusing to use an unexpected Google Cloud project');
}

async function main(){
 const parts=host.split(':');
 const port=Number(parts.at(-1));
 const env=await initializeTestEnvironment({
  projectId:PROJECT_ID,
  firestore:{rules,host:'127.0.0.1',port}
 });
 try{
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async context=>{
   const db=context.firestore();
   const staff=[
    ['admin@example.test','admin',null],
    ['pitcher@example.test','pitching_coach',null],
    ['coach@example.test','coach',null],
    ['parent-a@example.test','player_parent','player-a'],
    ['parent-b@example.test','player_parent','player-b'],
    ['unverified@example.test','coach',null]
   ];
   for(const [email,role,playerId] of staff){
    const data={role,active:true};
    if(playerId)data.playerId=playerId;
    await setDoc(doc(db,'allowlist',email),data);
   }
   for(const [id,name] of [['player-a','Sample Pitcher A'],['player-b','Sample Pitcher B']]){
    await setDoc(doc(db,'players',id),{id,name,inactive:false,ageNum:14,
     pitches:[{key:'fb',name:'Fastball',n:12}],dataType:'aggregate'});
    await setDoc(doc(db,'players',id,'sessions','baseline'),{
     id:'baseline',kind:'baseline',pitches:[{key:'fb',name:'Fastball',n:12}],pitchData:[],
     importedBy:'pitcher@example.test'});
    for(const section of ['notes','mechanics','evaluation','grades']){
     await setDoc(doc(db,'playerEdits',id,'sections',section),
      {value:'Test '+section,updatedAt:serverTimestamp(),editedBy:'pitcher@example.test'});
    }
   }
   await setDoc(doc(db,'players','player-a','pitchCounts','2026-11-23'),{
    date:'2026-11-23',month:'2026-11',count:12,
    updatedAt:serverTimestamp(),updatedBy:'pitcher@example.test'
   });
   await setDoc(doc(db,'players','player-a','atHomePlans','2026-11-23'),{
    weekStart:'2026-11-23',title:'Practice plan',notes:'',
    rows:[],revision:1,updatedBy:'admin@example.test',updatedAt:serverTimestamp()
   });
   await setDoc(doc(db,'playerCodes','123456'),{playerId:'player-a'});
  });

  const auth=(uid,email,verified=true)=>
   env.authenticatedContext(uid,{email,email_verified:verified}).firestore();
  const admin=auth('admin-uid','admin@example.test');
  const pitching=auth('pitching-uid','pitcher@example.test');
  const coach=auth('coach-uid','coach@example.test');
  const parentA=auth('parent-a-uid','parent-a@example.test');
  const parentB=auth('parent-b-uid','parent-b@example.test');
  const pending=auth('pending-uid','pending@example.test');
  const unverified=auth('unverified-uid','unverified@example.test',false);
  const anonymous=env.unauthenticatedContext().firestore();
  let cases=0;
  async function success(label,promise){
   await assertSucceeds(promise);cases++;console.log('PASS allow: '+label);
  }
  async function denied(label,promise){
   await assertFails(promise);cases++;console.log('PASS deny: '+label);
  }

  // The personal library is independent of team permissions and player paths.
  const {starter,newPitch,setMode}=require('../pitch-sandbox.js');
  const sandboxes=(db,uid)=>collection(db,'pitchSandboxes',uid,'arsenals');
  const saved=(db,uid)=>doc(sandboxes(db,uid),'practice');
  const setup={...starter(),pitches:[newPitch(0,'p1','R')],revision:1,updatedAt:serverTimestamp()};
  const full={...setup,pitches:Array.from({length:10},(_,i)=>{
    const pitch=newPitch(i,'p'+(i+1),'R');
    setMode(pitch,'spin');
    return pitch;
  })};
  const own=saved(pitching,'pitching-uid');
  await success('pitching coach lists empty sandbox',getDocs(sandboxes(pitching,'pitching-uid')));
  await success('pitching coach saves own arsenal',setDoc(own,setup));
  await success('admin saves full ten-pitch arsenal',setDoc(saved(admin,'admin-uid'),full));
  const positioned={...full,revision:2,aim:{x:4,y:5},tunnel:full.pitches.map(p=>({key:p.key,x:1,y:0,manual:true}))};
  await success('pitching staff updates all ten pitches with aim and tunnel',setDoc(own,positioned));
  await success('admin updates full spin arsenal with targets',setDoc(saved(admin,'admin-uid'),positioned));
  const staffEmail='manual-sandbox@example.test';
  await env.withSecurityRulesDisabled(async c=>setDoc(doc(c.firestore(),'allowlist',staffEmail),
   {active:true,role:'pitching_coach',manualVerifiedUid:'manual-staff'}));
  const manualStaff=saved(auth('manual-staff',staffEmail,false),'manual-staff');
  const legacy=setup.pitches.map(({spin,axis,spinEff,...rest})=>rest);
  await success('approved coach saves a legacy arsenal',setDoc(manualStaff,{...setup,pitches:legacy}));
  await success('approved coach switches a full arsenal to Spin Mode',setDoc(manualStaff,positioned));
  await denied('a different UID cannot reuse manual approval',setDoc(saved(auth('other-staff',staffEmail,false),'other-staff'),setup));
  await success('admin lists own arsenals',getDocs(sandboxes(admin,'admin-uid')));
  await success('coach gets own arsenal',getDoc(own));
  await success('coach revises and positions pitches',updateDoc(own,{
   revision:3,aim:{x:3,y:-4},tunnel:[{key:'p1',x:7,y:10,manual:true}],updatedAt:serverTimestamp()
  }));
  await denied('stale arsenal revision',updateDoc(own,{revision:2,updatedAt:serverTimestamp()}));
  await denied('pitching coach lists another library',getDocs(sandboxes(pitching,'admin-uid')));
  await denied('admin reads another library',getDoc(saved(admin,'pitching-uid')));
  await denied('admin deletes another arsenal',deleteDoc(saved(admin,'pitching-uid')));
  await denied('pitching coach edits another arsenal',updateDoc(saved(pitching,'admin-uid'),{revision:2,updatedAt:serverTimestamp()}));
  await denied('pitching coach creates in another library',setDoc(saved(pitching,'other'),setup));
  for(const [db,uid] of [[coach,'coach-uid'],[parentA,'parent-a-uid'],[unverified,'unverified-uid'],
     [pending,'pending-uid'],[anonymous,'anonymous'],[auth('admin-uid','admin@example.test',false),'admin-uid']]){
   await denied(uid+' cannot list sandbox',getDocs(sandboxes(db,uid)));
   await denied(uid+' cannot open sandbox',getDoc(saved(db,uid)));
   await denied(uid+' cannot save an arsenal',setDoc(saved(db,uid),setup));
   await denied(uid+' cannot delete an arsenal',deleteDoc(saved(db,uid)));
  }
  for(const [message,patch] of [
   ['unknown player field',{playerId:'player-a'}],['no pitches',{pitches:[]}],
   ['11 pitches',{pitches:[...full.pitches,full.pitches[0]]}],
   ['invalid pitch color',{pitches:[{...setup.pitches[0],color:'invalid'}]}],
   ['out-of-range velocity',{pitches:[{...setup.pitches[0],velo:121}]}],
   ['unknown physics mode',{pitches:[{...setup.pitches[0],mode:'invalid'}]}],
   ['invalid efficiency',{pitches:[{...full.pitches[0],spinEff:101}]}],
   ['unknown pitch property',{pitches:[{...full.pitches[0],playerId:'player-a'}]}],
   ['invalid mound',{mound:5}],['invalid hand',{hand:'B'}],['wrong timestamp',{updatedAt:null}]
  ])await denied('invalid sandbox: '+message,updateDoc(own,{revision:4,updatedAt:serverTimestamp(),...patch}));
  await env.withSecurityRulesDisabled(async c=>updateDoc(doc(c.firestore(),'allowlist','pitcher@example.test'),{active:false}));
  await denied('deactivated owner cannot read',getDoc(own));
  await denied('deactivated owner cannot edit',updateDoc(own,{revision:4,updatedAt:serverTimestamp()}));
  await denied('deactivated owner cannot delete',deleteDoc(own));
  await env.withSecurityRulesDisabled(async c=>updateDoc(doc(c.firestore(),'allowlist','pitcher@example.test'),{active:true}));
  await success('pitching coach deletes own arsenal',deleteDoc(own));
  await success('admin deletes own arsenal',deleteDoc(saved(admin,'admin-uid')));
  assert.equal((await getDoc(doc(admin,'players','player-a'))).data().pitches.length,1);
  assert.equal((await getDocs(collection(admin,'players','player-a','sessions'))).size,1);

  const arsenal=(db,id='player-a')=>doc(db,'arsenalAccess',id);
  await success('admin opens Arsenal',getDoc(arsenal(admin)));
  await success('pitching coach opens Arsenal',getDoc(arsenal(pitching)));
  await success('linked family opens Arsenal',getDoc(arsenal(parentA)));
  await denied('linked family cannot open a different Arsenal',getDoc(arsenal(parentB)));
  await denied('read-only coach cannot open Arsenal',getDoc(arsenal(coach)));
  await denied('anonymous cannot open Arsenal',getDoc(arsenal(anonymous)));
  await denied('unapproved account cannot open Arsenal',getDoc(arsenal(pending)));
  await denied('missing profile cannot open Arsenal',getDoc(arsenal(admin,'missing')));
  await denied('Arsenal probes cannot be listed',getDocs(collection(admin,'arsenalAccess')));
  await denied('Arsenal probes cannot store data',setDoc(arsenal(admin),{enabled:true}));
  await env.withSecurityRulesDisabled(async c=>updateDoc(doc(c.firestore(),'players','player-a'),{inactive:true}));
  await denied('inactive profile cannot open Arsenal',getDoc(arsenal(parentA)));
  await denied('inactive profile cannot open staff Arsenal',getDoc(arsenal(pitching)));
  await env.withSecurityRulesDisabled(async c=>updateDoc(doc(c.firestore(),'players','player-a'),{inactive:false}));

  await denied('anonymous reads roster',getDoc(doc(anonymous,'players','player-a')));
  await denied('unapproved account reads roster',getDoc(doc(pending,'players','player-a')));
  await denied('unverified approved account reads roster',getDoc(doc(unverified,'players','player-a')));
  await denied('anonymous reads account permissions',getDoc(doc(anonymous,'allowlist','admin@example.test')));
  await denied('unapproved user lists admin accounts',getDocs(collection(pending,'allowlist')));
  await success('approved administrator lists staff',getDocs(collection(admin,'allowlist')));
  const activityRef=(db,email='parent-a@example.test')=>doc(db,'userActivity',email);
  const activityData=(email='parent-a@example.test',uid='parent-a-uid')=>({email,uid,lastActiveAt:serverTimestamp()});
  await denied('pending account cannot record activity',setDoc(activityRef(pending,'pending@example.test'),activityData('pending@example.test','pending-uid')));
  await denied('unverified account cannot record activity',setDoc(activityRef(unverified,'unverified@example.test'),activityData('unverified@example.test','unverified-uid')));
  await denied('anonymous cannot record activity',setDoc(activityRef(anonymous),activityData()));
  await denied('user cannot forge activity time',setDoc(activityRef(parentA),{...activityData(),lastActiveAt:new Date('2026-01-01')}));
  await denied('user cannot spoof activity uid',setDoc(activityRef(parentA),activityData('parent-a@example.test','parent-b-uid')));
  await denied('user cannot record another account activity',setDoc(activityRef(parentB),activityData('parent-a@example.test','parent-b-uid')));
  await denied('activity record cannot contain arbitrary fields',setDoc(activityRef(parentA),{...activityData(),page:'/private'}));
  await success('approved linked parent records own activity',setDoc(activityRef(parentA),activityData()));
  await success('parent can read own timestamp for throttle',getDoc(activityRef(parentA)));
  await success('admin reads account activity',getDoc(activityRef(admin)));
  await success('admin lists account activity',getDocs(collection(admin,'userActivity')));
  await denied('parent cannot list account activity',getDocs(collection(parentA,'userActivity')));
  await denied('coach cannot list account activity',getDocs(collection(coach,'userActivity')));
  await denied('other parent cannot view account activity',getDoc(activityRef(parentB)));
  await denied('ordinary coach cannot view foreign activity',getDoc(activityRef(coach)));
  await denied('admin cannot write another account activity',setDoc(activityRef(admin),activityData('parent-a@example.test','admin-uid')));
  await denied('same account cannot update within five minutes',setDoc(activityRef(parentA),activityData()));
  await denied('account cannot delete activity',deleteDoc(activityRef(parentA)));
  await denied('admin cannot delete activity',deleteDoc(activityRef(admin)));
  await env.withSecurityRulesDisabled(async context=>{await setDoc(activityRef(context.firestore()),{...activityData(),lastActiveAt:new Date(Date.now()-6*60*1000)});});
  await success('remembered session can update activity after throttle interval',setDoc(activityRef(parentA),activityData()));
  await env.withSecurityRulesDisabled(async context=>{const db=context.firestore();await updateDoc(doc(db,'allowlist','parent-a@example.test'),{active:false});});
  await denied('disabled account cannot record activity',setDoc(activityRef(parentA),activityData()));
  await env.withSecurityRulesDisabled(async context=>{const db=context.firestore();await updateDoc(doc(db,'allowlist','parent-a@example.test'),{active:true});});

  await success('parent views assigned player',getDoc(doc(parentA,'players','player-a')));
  await denied('parent views another player',getDoc(doc(parentA,'players','player-b')));
  await denied('parent enumerates entire roster',getDocs(collection(parentA,'players')));
  await success('different parent views their own player',getDoc(doc(parentB,'players','player-b')));
  await denied('different parent views player A',getDoc(doc(parentB,'players','player-a')));
  await success('read-only coach lists roster',getDocs(collection(coach,'players')));

  await success('parent reads own TrackMan sessions',
   getDocs(collection(parentA,'players','player-a','sessions')));
  await denied('parent reads another player session',
   getDoc(doc(parentA,'players','player-b','sessions','baseline')));
  await denied('parent lists another player sessions',
   getDocs(collection(parentA,'players','player-b','sessions')));
  await success('parent reads own pitch-count calendar',
   getDoc(doc(parentA,'players','player-a','pitchCounts','2026-11-23')));
  await denied('parent reads another player pitch count',
   getDoc(doc(parentA,'players','player-b','pitchCounts','2026-11-23')));

  await success('parent reads own mechanics',
   getDoc(doc(parentA,'playerEdits','player-a','sections','mechanics')));
  await success('parent reads own coach-approved notes',
   getDoc(doc(parentA,'playerEdits','player-a','sections','notes')));
  await denied('parent reads other athlete notes',
   getDoc(doc(parentA,'playerEdits','player-b','sections','notes')));
  await denied('parent accesses confidential staff evaluations',
   getDoc(doc(parentA,'playerEdits','player-a','sections','evaluation')));
  await denied('parent accesses private pitch grades',
   getDoc(doc(parentA,'playerEdits','player-a','sections','grades')));
  await denied('parent enumerates sections',
   getDocs(collection(parentA,'playerEdits','player-a','sections')));
  await success('coach reads staff evaluation',
   getDoc(doc(coach,'playerEdits','player-a','sections','evaluation')));
  await denied('parent reads admin-only at-home plan',
   getDoc(doc(parentA,'players','player-a','atHomePlans','2026-11-23')));
  await denied('coach reads admin-only at-home plan',
   getDoc(doc(coach,'players','player-a','atHomePlans','2026-11-23')));
  await success('administrator reads admin-only at-home plan',
   getDoc(doc(admin,'players','player-a','atHomePlans','2026-11-23')));
  const workoutRef=(db,id='player-a',workoutId='current')=>doc(db,'players',id,'savedWorkouts',workoutId);
  const workoutData=(uid='pitching-uid',revision=1)=>({version:1,location:'home',target:30,estimated:27,body:'Warm-up: 4 min\n\nStrength\nSerratus wall slide — 2 × 8',revision,savedBy:uid,savedAt:serverTimestamp()});
  await success('pitching coach saves current workout',setDoc(workoutRef(pitching),workoutData()));
  await success('administrator reads assigned workout',getDoc(workoutRef(admin)));
  await success('linked family reads current workout',getDoc(workoutRef(parentA)));
  await denied('other family cannot read workout',getDoc(workoutRef(parentB)));
  await denied('unapproved account cannot read workout',getDoc(workoutRef(pending)));
  await denied('unverified account cannot read workout',getDoc(workoutRef(unverified)));
  await denied('anonymous cannot read workout',getDoc(workoutRef(anonymous)));
  await denied('ordinary coach cannot read saved workout',getDoc(workoutRef(coach)));
  await denied('family cannot list workout records',getDocs(collection(parentA,'players','player-a','savedWorkouts')));
  await denied('family cannot change assigned workout',setDoc(workoutRef(parentA),workoutData('parent-a-uid',2)));
  await denied('family cannot create workout',setDoc(workoutRef(parentB,'player-b'),workoutData('parent-b-uid')));
  await denied('family cannot remove workout',deleteDoc(workoutRef(parentA)));
  await denied('ordinary coach cannot change workout',setDoc(workoutRef(coach),workoutData('coach-uid',2)));
  await denied('staff cannot save raw prompt field',setDoc(workoutRef(pitching),{...workoutData('pitching-uid',2),prompt:'Private medical prompt'}));
  await denied('staff cannot save stale revision',setDoc(workoutRef(pitching),workoutData()));
  await denied('staff cannot spoof author UID',setDoc(workoutRef(pitching),workoutData('admin-uid',2)));
  await denied('staff cannot save unbounded text',setDoc(workoutRef(pitching),{...workoutData('pitching-uid',2),body:'x'.repeat(20001)}));
  await denied('staff cannot save arbitrary draft documents',setDoc(workoutRef(pitching,'player-a','draft'),workoutData()));
  await success('administrator replaces current workout',setDoc(workoutRef(admin),workoutData('admin-uid',2)));
  await success('admin can withdraw published workout',deleteDoc(workoutRef(admin)));
  await success('family sees empty current workout after withdrawal',getDoc(workoutRef(parentA)));
  await success('admin can save another current workout',setDoc(workoutRef(admin),workoutData('admin-uid')));
  await env.withSecurityRulesDisabled(async context=>{await updateDoc(doc(context.firestore(),'players','player-a'),{inactive:true});});
  await denied('linked family cannot read archived player workout',getDoc(workoutRef(parentA)));
  await denied('pitching coach cannot publish to archived profile',setDoc(workoutRef(pitching),workoutData('pitching-uid',2)));
  await success('admin can back up archived player workout',getDoc(workoutRef(admin)));
  await env.withSecurityRulesDisabled(async context=>{await updateDoc(doc(context.firestore(),'players','player-a'),{inactive:false});});
  await denied('parent lists player codes',
   getDocs(collection(parentA,'playerCodes')));

  const edit={value:'Safe mechanical notes',updatedAt:serverTimestamp(),
   editedBy:'pitcher@example.test'};
  await denied('parent writes their own mechanics',
   setDoc(doc(parentA,'playerEdits','player-a','sections','mechanics'),
    {...edit,editedBy:'parent-a@example.test'}));
  await denied('read-only coach writes mechanical notes',
   setDoc(doc(coach,'playerEdits','player-a','sections','mechanics'),
    {...edit,editedBy:'coach@example.test'}));
  await success('pitching coach updates mechanics',
   setDoc(doc(pitching,'playerEdits','player-a','sections','mechanics'),edit));
  await denied('pitching coach spoofs another editor identity',
   setDoc(doc(pitching,'playerEdits','player-a','sections','mechanics'),
    {...edit,editedBy:'admin@example.test'}));
  await denied('unapproved account writes notes',
   setDoc(doc(pending,'playerEdits','player-a','sections','notes'),
    {...edit,editedBy:'pending@example.test'}));

  await denied('parent changes pitch count',
   setDoc(doc(parentA,'players','player-a','pitchCounts','2026-11-24'),
    {date:'2026-11-24',month:'2026-11',count:99,
     updatedBy:'parent-a@example.test',updatedAt:serverTimestamp()}));
  await success('pitching coach records a valid pitch count',
   setDoc(doc(pitching,'players','player-a','pitchCounts','2026-11-24'),
    {date:'2026-11-24',month:'2026-11',count:35,
     updatedBy:'pitcher@example.test',updatedAt:serverTimestamp()}));
  await denied('pitching coach records an invalid pitch count',
   setDoc(doc(pitching,'players','player-a','pitchCounts','2026-11-25'),
    {date:'2026-11-25',month:'2026-11',count:10000,
     updatedBy:'pitcher@example.test',updatedAt:serverTimestamp()}));
  const session={id:'new-session',kind:'single',pitches:[{key:'fb',name:'Fastball',n:8}],
   pitchData:[],importedBy:'pitcher@example.test'};
  await success('pitching coach creates an attributable session',
   setDoc(doc(pitching,'players','player-a','sessions','new-session'),session));
  await denied('parent creates session on assigned profile',
   setDoc(doc(parentA,'players','player-a','sessions','forged-session'),
    {...session,id:'forged-session',importedBy:'parent-a@example.test'}));
  await denied('pitching coach rewrites immutable session',
   updateDoc(doc(pitching,'players','player-a','sessions','new-session'),
    {kind:'historical'}));
  await denied('read-only coach deletes session',
   deleteDoc(doc(coach,'players','player-a','sessions','baseline')));

  await denied('unapproved user grants themselves admin access',
   setDoc(doc(pending,'allowlist','pending@example.test'),{role:'admin',active:true}));
  await denied('parent changes their own access role',
   updateDoc(doc(parentA,'allowlist','parent-a@example.test'),{role:'admin'}));
  await denied('admin demotes their own account',
   updateDoc(doc(admin,'allowlist','admin@example.test'),{role:'coach'}));
  await success('admin can approve a verified new coaching account',
   setDoc(doc(admin,'allowlist','new-coach@example.test'),{role:'coach',active:true}));

  const request={uid:'pending-uid',email:'pending@example.test',status:'pending',
   requestedAt:serverTimestamp(),requestedRole:'coach',playerName:'',playerCode:''};
  await success('unapproved verified applicant requests review',
   setDoc(doc(pending,'coachRequests','pending-uid'),request));
  await denied('applicant cannot self-approve request',
   updateDoc(doc(pending,'coachRequests','pending-uid'),{status:'approved'}));
  await denied('applicant cannot request admin role',
   setDoc(doc(pending,'coachRequests','pending-uid'),
    {...request,requestedRole:'admin'}));
  await denied('applicant cannot manipulate another request',
   setDoc(doc(pending,'coachRequests','admin-uid'),{...request,uid:'admin-uid'}));
  const manual=auth('manual-uid','manual@example.test',false);
  const sameAddress=auth('different-uid','manual@example.test',false);
  const sameAddressVerified=auth('different-uid','manual@example.test',true);
  const manualRef=db=>doc(db,'coachRequests','manual-uid');
  await success('unverified applicant creates registration immediately',setDoc(manualRef(manual),{uid:'manual-uid',email:'manual@example.test',status:'awaiting_verification',requestedAt:serverTimestamp(),requestedRole:'parent',playerName:'Sample Pitcher A',playerCode:''}));
  await success('admin sees unverified registration',getDoc(manualRef(admin)));
  await success('unverified applicant reads own registration',getDoc(manualRef(manual)));
  await denied('unverified applicant cannot read another registration',getDoc(doc(manual,'coachRequests','pending-uid')));
  await denied('same email different UID cannot read registration',getDoc(manualRef(sameAddress)));
  await denied('unverified applicant cannot manually verify self',updateDoc(manualRef(manual),{status:'pending',manualVerifiedAt:serverTimestamp(),manualVerifiedBy:'manual@example.test'}));
  await success('applicant records email request outcome',updateDoc(manualRef(manual),{verificationAttempts:1,verificationLastAt:serverTimestamp(),verificationLastResult:'requested'}));
  await denied('applicant cannot forge email verification via telemetry',updateDoc(manualRef(manual),{verificationAttempts:2,verificationLastAt:serverTimestamp(),verificationLastResult:'verified'}));
  await success('admin manually verifies identity without granting access',updateDoc(manualRef(admin),{status:'pending',manualVerifiedAt:serverTimestamp(),manualVerifiedBy:'admin@example.test'}));
  await denied('manual verification alone does not grant roster access',getDoc(doc(manual,'players','player-a')));
  await denied('manual verification cannot grant admin role',setDoc(doc(admin,'allowlist','manual@example.test'),{role:'admin',active:true,manualVerifiedUid:'manual-uid'}));
  const batch=writeBatch(admin);
  batch.set(doc(admin,'allowlist','manual@example.test'),{role:'player_parent',active:true,playerId:'player-a',manualVerifiedUid:'manual-uid'});
  batch.update(manualRef(admin),{status:'approved',reviewedBy:'admin@example.test',reviewedAt:serverTimestamp()});
  await success('admin separately approves linked player access',batch.commit());
  await success('manually verified approved account reads own profile',getDoc(doc(manual,'players','player-a')));
  await success('manually verified account reads policy gate',getDoc(doc(manual,'rolePolicy','v2')));
  await denied('manually verified parent cannot read other profile',getDoc(doc(manual,'players','player-b')));
  await denied('same email unverified different UID cannot use manual access',getDoc(doc(sameAddress,'players','player-a')));
  await denied('same email verified different UID cannot use manual access',getDoc(doc(sameAddressVerified,'players','player-a')));
  await denied('manually verified parent cannot edit player',updateDoc(doc(manual,'players','player-a'),{screeningHand:'L'}));
  await success('admin revokes manually verified access',updateDoc(doc(admin,'allowlist','manual@example.test'),{active:false}));
  await denied('revoked manual account denied',getDoc(doc(manual,'players','player-a')));
  await denied('users cannot read server-only notification quota',
   getDoc(doc(admin,'_notificationQuota','2026-11-23')));
  await denied('users cannot modify server-only notification quota',
   setDoc(doc(admin,'_notificationQuota','2026-11-23'),{count:0}));

  // Assigned families may read their own screening data for workload trends. Other families and ordinary coaches cannot.
  const screenRef=db=>doc(db,'players','player-a','movementScreens','2026-11-24');
  const screenData=email=>({date:'2026-11-24',templateId:'example-v1',
   scores:[2,1,0,null,'P',2,0,1,2],revision:1,updatedBy:email,updatedAt:serverTimestamp()});
  await success('pitching coach saves private screening',setDoc(screenRef(pitching),screenData('pitcher@example.test')));
  await success('admin reads screening',getDoc(screenRef(admin)));
  await success('pitching coach reads screening',getDoc(screenRef(pitching)));
  await success('admin lists screening history',getDocs(collection(admin,'players','player-a','movementScreens')));
  await success('pitching coach lists screening history',getDocs(collection(pitching,'players','player-a','movementScreens')));
  await success('assigned parent reads own movement screening',getDoc(screenRef(parentA)));
  await success('assigned parent lists own movement screening history',getDocs(collection(parentA,'players','player-a','movementScreens')));
  for(const [label,db] of [['ordinary coach',coach],['other parent',parentB],['unapproved user',pending],['unverified user',unverified],['anonymous visitor',anonymous]]){
    await denied(label+' cannot read private screening',getDoc(screenRef(db)));
    await denied(label+' cannot list private screening history',getDocs(collection(db,'players','player-a','movementScreens')));
  }
  await denied('ordinary coach cannot edit private screening',updateDoc(screenRef(coach),{revision:2,updatedBy:'coach@example.test',updatedAt:serverTimestamp()}));
  await denied('parent cannot edit private screening',updateDoc(screenRef(parentA),{revision:2,updatedBy:'parent-a@example.test',updatedAt:serverTimestamp()}));
  await denied('invalid score cannot be saved',updateDoc(screenRef(pitching),{scores:[2,1,3,null,'P',2,0,1,2],revision:2,updatedAt:serverTimestamp()}));
  await denied('injected score text cannot be saved',updateDoc(screenRef(pitching),{scores:[2,1,'unexpected',null,'P',2,0,1,2],revision:2,updatedAt:serverTimestamp()}));
  await denied('unexpected fields cannot be saved',updateDoc(screenRef(pitching),{extra:true,revision:2,updatedAt:serverTimestamp()}));
  await denied('invalid number of tests cannot be saved',updateDoc(screenRef(pitching),{scores:[2],revision:2,updatedAt:serverTimestamp()}));
  await denied('stale revision cannot overwrite a screening',updateDoc(screenRef(pitching),{scores:[2,2,2,2,2,2,2,2,2],revision:1,updatedAt:serverTimestamp()}));
  await denied('pitching coach cannot spoof editor identity',updateDoc(screenRef(pitching),{revision:2,updatedBy:'admin@example.test',updatedAt:serverTimestamp()}));
  await success('admin updates screening',updateDoc(screenRef(admin),{revision:2,updatedBy:'admin@example.test',updatedAt:serverTimestamp()}));
  await success('pitching coach saves custom screening title',updateDoc(screenRef(pitching),{title:'Initial Screening Winter 2026',revision:3,updatedBy:'pitcher@example.test',updatedAt:serverTimestamp()}));
  const titledScreen=await getDoc(screenRef(admin));
  assert.equal(titledScreen.data().title,'Initial Screening Winter 2026');
  assert.deepEqual(titledScreen.data().scores,[2,1,0,null,'P',2,0,1,2]);
  await denied('ordinary coach cannot read titled screening',getDoc(screenRef(coach)));
  await denied('parent cannot rename private screening',updateDoc(screenRef(parentA),{title:'Changed',revision:4,updatedBy:'parent-a@example.test',updatedAt:serverTimestamp()}));
  await denied('title exceeding limit rejected',updateDoc(screenRef(pitching),{title:'x'.repeat(121),revision:4,updatedBy:'pitcher@example.test',updatedAt:serverTimestamp()}));
  await denied('non-string title rejected',updateDoc(screenRef(pitching),{title:42,revision:4,updatedBy:'pitcher@example.test',updatedAt:serverTimestamp()}));
  await success('admin can clear optional title',updateDoc(screenRef(admin),{title:'',revision:4,updatedBy:'admin@example.test',updatedAt:serverTimestamp()}));
  await denied('pitching coach cannot delete screening history',deleteDoc(screenRef(pitching)));
  await success('admin may delete screening',deleteDoc(screenRef(admin)));

  // Standardized screen is versioned separately; never relabel legacy scores.
  const standardRef=db=>doc(db,'players','player-a','movementScreens','standard-v2_2026-11-24');
  const standard={date:'2026-11-24',title:'Winter screening',templateId:'standard-v2',scores:Array(35).fill(2),
   preScreen:['no','no',null],strength:[25.5,24,...Array(8).fill(null)],forceUnit:'lbf',
   revision:1,updatedBy:'pitcher@example.test',updatedAt:serverTimestamp()};
  await success('pitching coach creates standardized screen',setDoc(standardRef(pitching),standard));
  await success('admin reads standardized screen',getDoc(standardRef(admin)));
  await denied('ordinary coach cannot read standardized screen',getDoc(standardRef(coach)));
  await success('assigned parent reads own standardized screen',getDoc(standardRef(parentA)));
  const change={revision:2,updatedBy:'pitcher@example.test',updatedAt:serverTimestamp()};
  await denied('wrong standardized score count rejected',updateDoc(standardRef(pitching),{...change,scores:Array(9).fill(2)}));
  await denied('invalid last score rejected',updateDoc(standardRef(pitching),{...change,scores:[...Array(34).fill(2),3]}));
  await denied('invalid pre-screen answer rejected',updateDoc(standardRef(pitching),{...change,preScreen:['yes','maybe',null]}));
  await denied('invalid force value rejected',updateDoc(standardRef(pitching),{...change,strength:[...Array(9).fill(null),-1]}));
  await denied('force readings require unit',updateDoc(standardRef(pitching),{...change,forceUnit:''}));
  await denied('invalid force unit rejected',updateDoc(standardRef(pitching),{...change,forceUnit:'unknown'}));
  await denied('parent cannot edit standardized screen',updateDoc(standardRef(parentA),{...change,updatedBy:'parent-a@example.test'}));
  await success('pitching coach updates standardized scores and force data',updateDoc(standardRef(pitching),{...change,scores:[0,1,'P',null,...Array(31).fill(2)],strength:Array(10).fill(null),forceUnit:''}));
  const standardSaved=await getDoc(standardRef(admin));
  assert.equal(standardSaved.data().scores.length,35);
  assert.equal(standardSaved.data().scores[2],'P');
  await success('legacy same-date record can coexist',setDoc(screenRef(pitching),screenData('pitcher@example.test')));
  await denied('standardized record cannot replace legacy ID',setDoc(screenRef(pitching),{...standard,revision:2}));
  const readings=Array(35).fill(null);readings[0]=40;readings[4]=-5;readings[31]=10;
  const pack=values=>values.map(v=>v===null?'':String(v)).join(',');
  const rawChange={revision:3,updatedBy:'pitcher@example.test',updatedAt:serverTimestamp()};
  await denied('ordinary coach cannot save raw measurements',updateDoc(standardRef(coach),{...rawChange,updatedBy:'coach@example.test',measurements:pack(readings)}));
  await denied('wrong measurement array length rejected',updateDoc(standardRef(pitching),{...rawChange,measurements:'40'}));
  await denied('out-of-range degree measurement rejected',updateDoc(standardRef(pitching),{...rawChange,measurements:pack([361,...Array(34).fill(null)])}));
  const quality=readings.slice();quality[16]=30;
  await denied('numeric reading in manual-only quality slot rejected',updateDoc(standardRef(pitching),{...rawChange,measurements:pack(quality)}));
  const textReading=readings.slice();textReading[0]='invalid';
  await denied('string measurement rejected',updateDoc(standardRef(pitching),{...rawChange,measurements:pack(textReading)}));
  await success('pitching coach saves raw measurements with manually overridden scores',updateDoc(standardRef(pitching),{...rawChange,measurements:pack(readings)}));
  const savedRaw=await getDoc(standardRef(admin));
  assert.equal(savedRaw.data().measurements,pack(readings));
  assert.equal(savedRaw.data().scores[0],0);
  await success('assigned parent reads own raw measurements',getDoc(standardRef(parentA)));
  const completeReadings=Array.from({length:35},(_,i)=>[16,17,18,19,20,29,30,33,34].includes(i)?null:i===31||i===32?10:40);
  await success('fully populated movement and strength readings fit rule limits',updateDoc(standardRef(pitching),{revision:4,updatedBy:'pitcher@example.test',updatedAt:serverTimestamp(),measurements:pack(completeReadings),strength:Array(10).fill(25),forceUnit:'lbf'}));
  await denied('older client cannot silently remove raw measurements',setDoc(standardRef(pitching),{...standard,revision:5,updatedAt:serverTimestamp()}));
  // Directory reads only the latest standardized document by assessment date.
  const latestRef=db=>doc(db,'players','player-a','movementScreens','standard-v2_2026-11-30');
  await success('pitching coach saves more recent standardized assessment',setDoc(latestRef(pitching),{...standard,date:'2026-11-30',scores:Array(35).fill(1),updatedAt:serverTimestamp()}));
  const newerLegacy=db=>doc(db,'players','player-a','movementScreens','2026-12-01');
  await success('newer example screen does not replace standardized result',setDoc(newerLegacy(pitching),{...screenData('pitcher@example.test'),date:'2026-12-01'}));
  const latestQuery=(db,id='player-a')=>query(collection(db,'players',id,'movementScreens'),orderBy('date','desc'),limit(8));
  for(const [label,db] of [['admin',admin],['pitching coach',pitching]]){
   const snap=await assertSucceeds(getDocs(latestQuery(db)));
   assert.equal(snap.docs[0].id,'2026-12-01');
   const newest=snap.docs.find(d=>d.data().templateId==='standard-v2');
   assert.equal(newest.id,'standard-v2_2026-11-30');
   assert.equal(newest.data().scores.reduce((sum,v)=>sum+v,0),35);
   const next=await assertSucceeds(getDocs(query(collection(db,'players','player-a','movementScreens'),orderBy('date','desc'),startAfter(snap.docs[0]),limit(8))));
   assert.equal(next.docs[0].id,'standard-v2_2026-11-30');
   cases++;console.log('PASS allow: '+label+' reads latest standardized screening');
  }
  await success('assigned parent queries own movement history',getDocs(latestQuery(parentA)));
  for(const [label,db] of [['ordinary coach',coach],['other parent',parentB],['pending user',pending],['unverified user',unverified],['anonymous',anonymous]]){
   await denied(label+' cannot query private mobility directory',getDocs(latestQuery(db)));
  }
  await success('admin deletes newer legacy fixture',deleteDoc(newerLegacy(admin)));
  const v3Ref=db=>doc(db,'players','player-a','movementScreens','standard-v3_2026-11-30');
  const v3readings=completeReadings.filter((_,i)=>i!==4&&i!==5);v3readings[4]=195;
  const v3={...standard,date:'2026-11-30',templateId:'standard-v3',scores:Array(33).fill(2),measurements:pack(v3readings),strength:Array(10).fill(25),grip:[30.5,32],gripUnit:'kgf',throwingHand:'R',updatedAt:serverTimestamp()};
  await success('pitching coach saves fully populated revised screening',setDoc(v3Ref(pitching),v3));
  await success('admin reads grip and revised screening',getDoc(v3Ref(admin)));
  await denied('ordinary coach cannot read revised screening',getDoc(v3Ref(coach)));
  await success('assigned parent reads own grip',getDoc(v3Ref(parentA)));
  const v3change={revision:2,updatedBy:'pitcher@example.test',updatedAt:serverTimestamp()};
  await denied('grip unit required',updateDoc(v3Ref(pitching),{...v3change,gripUnit:''}));
  await denied('negative grip rejected',updateDoc(v3Ref(pitching),{...v3change,grip:[-1,32]}));
  await denied('wrong throwing hand rejected',updateDoc(v3Ref(pitching),{...v3change,throwingHand:'X'}));
  await denied('wrong old measurement length rejected',updateDoc(v3Ref(pitching),{...v3change,measurements:pack(completeReadings)}));
  await denied('wrong old score length rejected',updateDoc(v3Ref(pitching),{...v3change,scores:Array(35).fill(2)}));
  await success('revised screen update saves grip',updateDoc(v3Ref(pitching),{...v3change,grip:[31,33]}));
  const v3latest=await assertSucceeds(getDocs(latestQuery(pitching)));
  assert.equal(v3latest.docs.find(d=>d.data().templateId.startsWith('standard-')).id,'standard-v3_2026-11-30');
  const v4Ref=db=>doc(db,'players','player-a','movementScreens','standard-v4_2026-11-30');
  const v4readings=Array.from({length:23},(_,i)=>i>=8&&i<=12||i>=21?null:40);
  const v4={...v3,templateId:'standard-v4',scores:Array(23).fill(2),measurements:pack(v4readings),throwingHand:'L',strengthReference:'25,20,25,20,15,30',strength:[25,null,25,null,25,null,25,null,25,null],grip:[30,null],gripUnit:'lbf',updatedAt:serverTimestamp()};
  await success('pitching coach saves simplified screen with nonthrowing strength absent',setDoc(v4Ref(pitching),v4));
  await success('admin reads simplified screen',getDoc(v4Ref(admin)));
  await denied('coach cannot read simplified screen',getDoc(v4Ref(coach)));
  await success('assigned parent reads own simplified screen',getDoc(v4Ref(parentA)));
  await denied('strength reference cannot be rewritten',updateDoc(v4Ref(pitching),{...v3change,strengthReference:',,,,,'}));
  await denied('simplified throwing side cannot be reassigned',updateDoc(v4Ref(pitching),{...v3change,throwingHand:'R'}));
  await denied('simplified old measurement length rejected',updateDoc(v4Ref(pitching),{...v3change,measurements:pack(v3readings)}));
  await success('simplified strength update valid',updateDoc(v4Ref(pitching),{...v3change,strength:Array(10).fill(26)}));
  await success('admin deletes simplified fixture',deleteDoc(v4Ref(admin)));
  await success('admin deletes revised fixture',deleteDoc(v3Ref(admin)));
  await success('admin deletes latest test screening',deleteDoc(latestRef(admin)));
  await success('admin deletes test standardized screening',deleteDoc(standardRef(admin)));
  await success('admin deletes test legacy screening',deleteDoc(screenRef(admin)));

  const strengthRef=db=>doc(db,'players','player-a','strengthScreens','2026-11-30');
  const strength={date:'2026-11-30',title:'Weekly strength',values:Array(12).fill(25),unit:'lbf',grip:[30,32],gripUnit:'kgf',revision:1,updatedBy:'pitcher@example.test',updatedAt:serverTimestamp()};
  await success('pitching coach saves fully populated workload strength',setDoc(strengthRef(pitching),strength));
  await success('admin reads workload strength',getDoc(strengthRef(admin)));
  await success('pitching coach lists workload strength',getDocs(collection(pitching,'players','player-a','strengthScreens')));
  await success('assigned parent reads own workload strength',getDoc(strengthRef(parentA)));
  await success('assigned parent lists own workload strength',getDocs(collection(parentA,'players','player-a','strengthScreens')));
  for(const [label,db] of [['ordinary coach',coach],['other parent',parentB],['pending user',pending],['unverified user',unverified],['anonymous',anonymous]]){
   await denied(label+' cannot read private workload strength',getDoc(strengthRef(db)));
   await denied(label+' cannot query private workload strength',getDocs(collection(db,'players','player-a','strengthScreens')));
  }
  await denied('assigned parent cannot create strength test',setDoc(doc(parentA,'players','player-a','strengthScreens','2026-12-01'),{...strength,date:'2026-12-01',updatedBy:'parent-a@example.test'}));
  await denied('assigned parent cannot edit strength test',updateDoc(strengthRef(parentA),{revision:2,updatedBy:'parent-a@example.test',updatedAt:serverTimestamp()}));
  await denied('assigned parent cannot delete strength test',deleteDoc(strengthRef(parentA)));
  await denied('assigned parent cannot list other player strength',getDocs(collection(parentA,'players','player-b','strengthScreens')));
  await denied('assigned parent cannot list other player movement',getDocs(collection(parentA,'players','player-b','movementScreens')));
  const strengthChange={revision:2,updatedBy:'pitcher@example.test',updatedAt:serverTimestamp()};
  await denied('negative force rejected',updateDoc(strengthRef(pitching),{...strengthChange,values:Array(12).fill(-1)}));
  await denied('force unit required',updateDoc(strengthRef(pitching),{...strengthChange,unit:''}));
  await denied('grip unit required',updateDoc(strengthRef(pitching),{...strengthChange,gripUnit:''}));
  await denied('invalid strength revision rejected',updateDoc(strengthRef(pitching),{...strengthChange,revision:1}));
  await success('strength update preserves separate record',updateDoc(strengthRef(pitching),{...strengthChange,values:Array(12).fill(26)}));
  await success('admin deletes test strength screening',deleteDoc(strengthRef(admin)));

  const handRef=db=>doc(db,'players','player-a');
  await success('pitching coach can select profile throwing hand',updateDoc(handRef(pitching),{screeningHand:'L'}));
  await denied('ordinary coach cannot set profile hand',updateDoc(handRef(coach),{screeningHand:'R'}));
  await denied('parent cannot set profile hand',updateDoc(handRef(parentA),{screeningHand:'R'}));
  await denied('invalid profile hand rejected',updateDoc(handRef(pitching),{screeningHand:'X'}));
  await denied('hand change cannot alter identity',updateDoc(handRef(pitching),{screeningHand:'R',name:'Changed identity'}));
  assert.equal((await getDoc(handRef(admin))).data().screeningHand,'L');

  // Manual profile is an actual empty aggregate, not a fabricated session.
  const manualProfile=(id,code,email)=>({id,publicId:code,name:'New Sample Player',ageNum:14,ageLabel:'14U',affiliation:'internal',
   sessions:0,dataType:'aggregate',summaryOnly:false,throwingHand:null,discardedUndefined:0,pitches:[],importHistory:[],
   createdBy:email,updatedBy:email,updatedAt:serverTimestamp()});
  function createManual(db,id,code,email){
   const batch=writeBatch(db);
   batch.set(doc(db,'players',id),manualProfile(id,code,email));
   batch.set(doc(db,'playerCodes',code),{playerId:id});
   return batch.commit();
  }
  await success('administrator creates manual player with reserved public ID',createManual(admin,'manual-player','234567','admin@example.test'));
  await success('administrator creates second manual player for counted first report',createManual(admin,'manual-counted','234568','admin@example.test'));
  await denied('pitching coach cannot create manual player',createManual(pitching,'manual-denied','234569','pitcher@example.test'));
  await denied('ordinary coach cannot create manual player',createManual(coach,'manual-coach','234570','coach@example.test'));
  await denied('parent cannot create manual player',createManual(parentA,'manual-parent','234571','parent-a@example.test'));
  const emptyProfile=(await getDoc(doc(pitching,'players','manual-player'))).data();
  assert.equal(emptyProfile.sessions,0);
  assert.deepEqual(emptyProfile.pitches,[]);
  assert.equal((await getDocs(collection(pitching,'players','manual-player','sessions'))).size,0);
  function firstReport(id,summaryOnly){
   const batch=writeBatch(pitching),pitch={key:'fb',name:'Fastball',n:summaryOnly?null:10,velo:70};
   batch.update(doc(pitching,'players',id),{pitches:[pitch],sessions:1,summaryOnly,throwingHand:'R',updatedBy:'pitcher@example.test',updatedAt:serverTimestamp(),importHistory:[{reportFormat:summaryOnly?'pitch-type-summary':'count-summary'}]});
   batch.set(doc(pitching,'players',id,'sessions','first-report'),{id:'first-report',kind:summaryOnly?'historical':'single',pitches:[pitch],pitchData:[],importedBy:'pitcher@example.test'});
   return batch.commit();
  }
  await success('pitching coach imports first averages-only report into manual player',firstReport('manual-player',true));
  await success('pitching coach imports first counted report into manual player',firstReport('manual-counted',false));
  const populated=(await getDoc(doc(pitching,'players','manual-player'))).data();
  assert.equal(populated.sessions,1);
  assert.equal(populated.summaryOnly,true);
  assert.equal(populated.publicId,'234567');
  assert.equal(populated.throwingHand,'R');
  assert.equal((await getDocs(collection(pitching,'players','manual-player','sessions'))).size,1);
  await denied('pitching coach cannot change report type on established profile',updateDoc(doc(pitching,'players','manual-player'),{sessions:2,summaryOnly:false,pitches:[{key:'fb',name:'Fastball',n:10,velo:70}]}));
  await denied('pitching coach cannot change public ID on established profile',updateDoc(doc(pitching,'players','manual-counted'),{sessions:2,publicId:'234572',pitches:[{key:'fb',name:'Fastball',n:20,velo:71}]}));

  assert.ok(cases>=35,'Expected substantial independent allow/deny coverage');
  console.log('PASS: '+cases+' real Firestore emulator authorization assertions.');
 }finally{
  await env.cleanup();
 }
}
main().catch(error=>{console.error('Firestore security tests failed:',error);process.exitCode=1;});
