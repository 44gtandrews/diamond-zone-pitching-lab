/* Admin last-login feature and tamper-resistant Firestore auth_time rules. */
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs');
const cloud=fs.readFileSync('cloud.js','utf8');
const html=fs.readFileSync('index.html','utf8');
const rules=fs.readFileSync('firestore.rules','utf8');
const workflow=fs.readFileSync('.github/workflows/deploy-firebase.yml','utf8');
const loginRules=rules.split('match /userLogins/{email} {')[1]?.split('match /coachRequests/{userId} {')[0];
assert.ok(loginRules,'Expected a dedicated userLogins collection');
assert.match(loginRules,/request\.auth\.token\.email\.lower\(\) == email/);
assert.match(loginRules,/return approved\(\)/);
assert.match(loginRules,/request\.resource\.data\.keys\(\)\.hasOnly\(/);
assert.match(loginRules,/\['email','uid','authTimeSeconds','recordedAt'\]/);
assert.match(loginRules,/request\.resource\.data\.uid == request\.auth\.uid/);
assert.match(loginRules,/request\.resource\.data\.authTimeSeconds is int/);
assert.match(loginRules,/request\.resource\.data\.authTimeSeconds == request\.auth\.token\.auth_time/);
assert.match(loginRules,/request\.resource\.data\.recordedAt == request\.time/);
assert.match(loginRules,/allow get: if isAdmin\(\) \|\| ownsLogin\(\)/);
assert.match(loginRules,/allow list: if isAdmin\(\)/);
assert.match(loginRules,/allow create: if validLogin\(\)/);
assert.match(loginRules,/allow update: if validLogin\(\)/);
assert.match(loginRules,/request\.resource\.data\.authTimeSeconds > resource\.data\.authTimeSeconds/);
assert.match(loginRules,/allow delete: if false/);
assert.doesNotMatch(loginRules,/allow list: if canViewAll\(\)/);

assert.match(cloud,/async function recordOwnLastSignIn\(user\)/);
assert.match(cloud,/const token=await user\.getIdTokenResult\(\)/);
assert.match(cloud,/Date\.parse\(token\.authTime\|\|''\)/);
assert.match(cloud,/Math\.floor\(Date\.parse\(token\.authTime\|\|''\)\/1000\)/);
assert.match(cloud,/db\.collection\('userLogins'\)\.doc\(emailKey\(user\.email\)\)/);
assert.match(cloud,/await db\.runTransaction\(async tx=>/);
assert.match(cloud,/if\(Number\.isSafeInteger\(previously\)&&previously>=signInSecs\)return/);
assert.match(cloud,/authTimeSeconds:signInSecs/);
assert.match(cloud,/firebase\.firestore\.FieldValue\.serverTimestamp\(\)/);
assert.match(cloud,/try\{await recordOwnLastSignIn\(activeUser\);\}/);
assert.match(cloud,/catch\(error\)\{console\.warn\('Last login timestamp could not be recorded'/);
assert.match(cloud,/db\.collection\('userLogins'\)\.get\(\)\.catch/);
assert.match(cloud,/const loginByEmail=new Map\(/);
assert.match(cloud,/loginByEmail\.get\(doc\.id\)\?\.authTimeSeconds/);
assert.match(cloud,/cell\(logins\?formatLastSignIn\(loginSeconds\):'Temporarily unavailable'/);
assert.match(cloud,/cell\(activity\?formatLastActive\(activeByEmail\.get\(doc\.id\)\?\.lastActiveAt\):'Temporarily unavailable'/);
assert.match(cloud,/function formatLastSignIn\(authTimeSeconds\)/);
assert.match(cloud,/new Date\(authTimeSeconds\*1000\)/);
assert.match(cloud,/timeZone:'America\/New_York'/);

// Exercise actual formatted login values: a previous mixed Intl option set
// threw RangeError and prevented the entire Admin Center from rendering.
const formatterStart=cloud.indexOf('  function formatLastSignIn(authTimeSeconds) {');
const formatterEnd=cloud.indexOf('  const registration=()=>window.DZ_REGISTRATION;',formatterStart);
assert.ok(formatterStart>=0 && formatterEnd>formatterStart,'Missing formatter function boundaries');
const formatterSource=cloud.slice(formatterStart,formatterEnd);
assert.doesNotMatch(formatterSource,/dateStyle:|timeStyle:/,'dateStyle/timeStyle conflict with timeZoneName');
const makeFormatter=(intl,log)=>new Function('Intl','console',formatterSource+
  '\nreturn formatLastSignIn;')(intl,log);
const format=makeFormatter(Intl,console);
const summer=format(Date.parse('2026-10-30T12:34:00Z')/1000);
assert.match(summer,/Oct 30, 2026/);
assert.match(summer,/8:34 AM/);
assert.match(summer,/EDT/);
const winter=format(Date.parse('2026-01-14T12:34:00Z')/1000);
assert.match(winter,/Jan 14, 2026/);
assert.match(winter,/7:34 AM/);
assert.match(winter,/EST/);
assert.equal(format(null),'Not recorded yet');
assert.equal(format('not a timestamp'),'Not recorded yet');
// If Intl fails in a specific browser, a display-only field must not crash
// account roles: show a clear UTC fallback instead.
const brokenIntl={DateTimeFormat:()=>{throw Error('unsupported Intl formatting')}};
const safeFormat=makeFormatter(brokenIntl,{warn:()=>{}});
assert.equal(safeFormat(Date.parse('2026-10-30T12:34:00Z')/1000),
  '2026-10-30 12:34 UTC');

assert.match(html,/data-account-sort="login">Last login/);
assert.match(cloud,/row\.dataset\.login=Number\.isSafeInteger\(loginSeconds\)/);
assert.match(cloud,/return 'Not recorded yet'/);
assert.match(html,/\.dz-account-table \.dz-account-time/);
assert.match(html,/Last Login uses Firebase’s verified sign-in timestamp/);
assert.match(html,/Eastern time/);
assert.match(html,/id="cloud-allowlist"/);
assert.match(workflow,/node tests\/account-last-login-smoke\.test\.js/);
console.log('Admin last-login smoke checks passed: Firebase auth_time, own-only writes, admin-only listing, timezone, and fallback.');

const activityRules=rules.split('match /userActivity/{email} {')[1].split('match /userLogins/{email} {')[0];
assert.match(activityRules,/return approved\(\) && request\.auth\.token\.email\.lower\(\) == email/);
assert.match(activityRules,/d\.keys\(\)\.hasOnly\(\['email','uid','lastActiveAt'\]\)/);
assert.match(activityRules,/d\.uid == request\.auth\.uid/);
assert.match(activityRules,/d\.lastActiveAt == request\.time/);
assert.match(activityRules,/duration\.value\(5,'m'\)/);
assert.match(activityRules,/allow list: if isAdmin\(\)/);
assert.match(activityRules,/allow get: if isAdmin\(\) \|\| ownsActivity\(\)/);
assert.match(activityRules,/allow delete: if false/);
assert.match(cloud,/const ACTIVE_INTERVAL_MS=5\*60\*1000/);
assert.match(cloud,/void startActivity\(sessionUser,sessionVersion\)/);
assert.match(cloud,/document\.visibilityState!=='visible'/);
assert.match(cloud,/if\(event&&!event\.isTrusted\)return/);
assert.match(cloud,/activitySession=null;\s*activeUser=user;staff=null/);
assert.match(cloud,/document\.addEventListener\('pointerdown',observeActivity/);
assert.match(cloud,/document\.addEventListener\('keydown',observeActivity/);
assert.match(cloud,/document\.addEventListener\('visibilitychange',observeActivity/);
assert.match(cloud,/db\.collection\('userActivity'\)\.doc\(session\.email\)/);
assert.match(cloud,/tx\.set\(ref,\{email:session\.email,uid:session\.uid,lastActiveAt:firebase\.firestore\.FieldValue\.serverTimestamp\(\)\}\)/);
assert.match(html,/data-account-sort="activity">Last active/);
assert.match(cloud,/formatLastActive\(activeByEmail\.get\(doc\.id\)\?\.lastActiveAt\)/);
assert.match(html,/Last Active has no historical backfill/);
assert.match(html,/id="cloud-refresh-activity"/);
const activityFormat=new Function('Intl','console',formatterSource+'\nreturn formatLastActive;')(Intl,console);
assert.equal(activityFormat(null),'Not recorded yet');
assert.equal(activityFormat({toMillis:()=>Date.parse('2026-01-14T12:34:00Z')}),winter);
console.log('Last active: independent timestamps, remembered sessions, visible interaction, server write throttle, role privacy, no backfill.');

/* The account list is now a sortable table. Preserve access safeguards and
   ensure controls remain tied to the same stored account and player role. */
assert.match(html,/<tbody id="cloud-allowlist"><\/tbody>/);
for(const column of ['email','role','player','state','login','activity'])
  assert.ok(html.includes('data-account-sort="'+column+'"'),column+' must be sortable');
assert.match(html,/id="dz-admin-clear-filters"/);
assert.match(cloud,/row\.dataset\.search=\[doc\.id,linkedName,roleName/);
assert.match(cloud,/row\.dataset\.activity=Number\.isFinite\(activeMillis\)/);
assert.match(cloud,/if\(mine\)continue;/);
assert.match(cloud,/await saveAccountRole\(doc,picker\.select\.value,picker\.linked\.value\)/);
assert.match(cloud,/await requirePermissionRules\(\);\s*if\(d\.role==='admin' && d\.active/);
assert.match(cloud,/if\(!show\)row\._dzCloseEditor\?\.\(\)/);
assert.match(cloud,/aria-sort/);
console.log('Compact admin account table: all timestamp, sorting, filtering and role protections preserved.');
