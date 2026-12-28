import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
test('local API: profile, tracker, goals, CSRF and send gating', async()=>{
 const dir=await mkdtemp(join(tmpdir(),'fresherdesk-test-'));
 const port=4187;
 const server=spawn(process.execPath,['server.mjs'],{env:{...process.env,PORT:String(port),CAREER_DATA_DIR:dir},stdio:['ignore','pipe','pipe']});
 try {
  await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('server startup timeout')),5000);server.stdout.on('data',b=>{if(b.toString().includes('Career Desk:')){clearTimeout(timer);resolve()}});server.on('exit',code=>{clearTimeout(timer);reject(Error('server exited '+code))});server.stderr.on('data',b=>process.stderr.write(b))});
  const base='http://127.0.0.1:'+port;
  const res=await fetch(base+'/api/state');assert.equal(res.status,200);
  const s=await res.json();assert.equal(s.applications.length,0);assert.equal(s.connected,false);
  assert.equal((await fetch(base+'/')).status,200);
  assert.equal((await fetch(base+'/api/send',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'})).status,403);
  const post=async(path,data)=>{const r=await fetch(base+'/api/'+path,{method:'POST',headers:{'Content-Type':'application/json','X-Career-Csrf':s.csrf},body:JSON.stringify(data)});return [r.status,await r.json()]};
  const [sendStatus,send]=await post('send',{reviewed:true,to:'test@example.com'});assert.equal(sendStatus,400);assert.match(send.error,/Connect Gmail/);
  const [appStatus,app]=await post('application',{company:'Test Company',role:'Test Developer',date:'2026-12-26',status:'Applied',channel:'Portal',followUpCount:0});assert.equal(appStatus,200);assert.equal(app.applications.length,1);
  const [dup]=await post('application',{company:'Test Company',role:'Test Developer',date:'2026-12-26',status:'Applied',channel:'Portal'});assert.equal(dup,400);
  const [goalStatus,goal]=await post('goal',{skill:'React',target:'Make a form',status:'Learning',progress:25,due:''});assert.equal(goalStatus,200);assert.equal(goal.goals.length,1);
  const [dailyStatus,daily]=await post('daily',{date:'2026-12-26',react:60,dsa:1});assert.equal(dailyStatus,200);assert.equal(daily.daily['2026-12-26'].react,60);
  const [cvStatus,cvs]=await post('cv',{label:'Test PDF',name:'example.pdf',data:Buffer.from('%PDF-1.4\nfixture').toString('base64')});assert.equal(cvStatus,200);assert.equal(cvs.cvs.length,1);const cv=await fetch(base+'/api/cvs/'+cvs.cvs[0].id);assert.equal(cv.status,200);
  const [profileStatus,p]=await post('profile',{...s.profile,name:'Demo Candidate'});assert.equal(profileStatus,200);assert.equal(p.profile.name,'Demo Candidate');
  const backup=await fetch(base+'/api/backup');assert.equal(backup.status,200);assert.equal((await backup.json()).applications.length,1);
 }finally{server.kill();await new Promise(r=>server.on('exit',r));await rm(dir,{recursive:true,force:true});}
});
