import test from 'node:test';
import assert from 'node:assert/strict';
import {cloudConfig,makeCloudGuard,makeCloudStore} from '../cloud.mjs';
const env={FRESHERDESK_MODE:'cloud',APP_ORIGIN:'https://example.onrender.com',SUPABASE_URL:'https://example.supabase.co',APP_USERNAME:'owner',APP_PASSWORD:'a-long-unique-test-password-only',SUPABASE_SECRET_KEY:'sb_secret_mock'};
const c=cloudConfig(env);
test('cloud configuration fails closed and accepts only HTTPS',()=>{
 assert.equal(cloudConfig({}),null);
 assert.throws(()=>cloudConfig({...env,APP_PASSWORD:''}));
 assert.throws(()=>cloudConfig({...env,APP_ORIGIN:'http://example.onrender.com'}));
 assert.throws(()=>cloudConfig({...env,SUPABASE_URL:'https://not-supabase.com'}));
});
test('cloud guard blocks unauthenticated, wrong origin and wrong host',()=>{
 const guard=makeCloudGuard(c);
 const check=(headers)=>{let status;const res={writeHead:s=>{status=s},end:()=>{}};return {allow:guard({headers},res),status}};
 const auth='Basic '+Buffer.from(env.APP_USERNAME+':'+env.APP_PASSWORD).toString('base64');
 assert.equal(check({host:c.host}).status,401);
 assert.equal(check({host:c.host,origin:'https://other.example',authorization:auth}).status,403);
 assert.equal(check({host:'other.example',authorization:auth}).status,403);
 assert.equal(check({host:c.host,authorization:auth,origin:c.origin}).allow,true);
});
test('cloud store initializes once, reloads durable state and rejects stale revision',async()=>{
 let row=null;
 const fetcher=async(url,{method='GET',body,headers})=>{
  assert.equal(headers.apikey,env.SUPABASE_SECRET_KEY);
  if(method==='GET')return new Response(JSON.stringify(row?[{...row}]:[]));
  if(method==='POST'){row??=JSON.parse(body);return new Response(null,{status:201})}
  if(method==='PATCH'){
    const n=Number(new URL(url).searchParams.get('revision').slice(3));
    if(row.revision!==n)return new Response('[]');
    row={...row,...JSON.parse(body)};return new Response(JSON.stringify([{revision:row.revision}]));
  }
  throw Error('Unexpected method');
 };
 const a=makeCloudStore(c,fetcher), b=makeCloudStore(c,fetcher);
 assert.deepEqual(await a.initialize({version:1,applications:[]}),{version:1,applications:[]});
 await b.load();
 await a.save({version:1,applications:[{id:'mock'}]});
 await assert.rejects(()=>b.save({version:1,applications:[]}),/changed elsewhere/);
 assert.deepEqual(await b.load(),{version:1,applications:[{id:'mock'}]});
});


test('email/password login issues persistent secure cookies and protects every private route', async()=>{
 const ec=cloudConfig({...env,APP_LOGIN_EMAIL:'candidate@example.test',APP_LOGIN_PASSWORD:'sample-test-passphrase'});
 assert.throws(()=>cloudConfig({...env,APP_LOGIN_EMAIL:'candidate@example.test'}));
 assert.throws(()=>cloudConfig({...env,APP_LOGIN_PASSWORD:'sample-test-passphrase'}));
 let now=Date.now();const guard=makeCloudGuard(ec,()=>now);
 async function request(path,method='GET',headers={},form=''){
  let out={status:200,headers:{},body:''};
  const res={writeHead:(status,headers)=>Object.assign(out,{status,headers}),end:body=>out.body=body||''};
  const req={method,headers:{host:ec.host,...headers},async *[Symbol.asyncIterator](){yield Buffer.from(form)}};
  out.allow=await guard(req,res,path);return out;
 }
 const p=await request('/');assert.equal(p.status,303);assert.equal(p.headers.Location,'/login');
 const login=await request('/login');assert.equal(login.status,200);assert.match(login.body,/type="email"/);assert.doesNotMatch(login.body,/candidate@example/);
 for(const path of ['/api/state','/api/cvs/demo','/api/backup'])assert.equal((await request(path)).status,401);
 const headers={origin:ec.origin,'content-type':'application/x-www-form-urlencoded'};
 assert.equal((await request('/login','POST',{...headers,origin:'https://other.example'},'email=a&password=b')).status,403);
 assert.equal((await request('/login','POST',{...headers,origin:'null','sec-fetch-site':'cross-site','sec-fetch-mode':'navigate'},'email=a&password=b')).status,403);
 assert.equal((await request('/login','POST',{...headers,origin:'null','sec-fetch-site':'same-origin','sec-fetch-mode':'navigate'},'email=a&password=b')).status,401);
 const wrong=await request('/login','POST',headers,'email=candidate@example.test&password=wrong');assert.equal(wrong.status,401);
 const form=new URLSearchParams({email:'candidate@example.test',password:'sample-test-passphrase',remember:'yes'}).toString();
 const success=await request('/login','POST',{...headers,origin:'null','sec-fetch-site':'same-origin','sec-fetch-mode':'navigate'},form);assert.equal(success.status,303);assert.equal(success.headers.Location,'/');
 const cookie=success.headers['Set-Cookie'];for(const flag of ['HttpOnly','Secure','SameSite=Lax','Path=/','Max-Age=2592000'])assert.ok(cookie.includes(flag));
 const saved=cookie.split(';')[0];
 assert.equal((await request('/api/state','GET',{cookie:saved})).allow,true);
 assert.equal((await request('/api/backup','GET',{cookie:saved,origin:'https://wrong.example'})).status,403);
 const forged=saved.slice(0,-1)+(saved.endsWith('A')?'B':'A');assert.equal((await request('/api/state','GET',{cookie:forged})).status,401);
 const clear=await request('/logout','POST',{origin:ec.origin,cookie:saved});assert.equal(clear.status,303);assert.match(clear.headers['Set-Cookie'],/Max-Age=0/);
 assert.equal((await request('/api/state','GET',{authorization:'Basic '+Buffer.from(env.APP_USERNAME+':'+env.APP_PASSWORD).toString('base64')})).status,401);
 const noRemember=await request('/login','POST',headers,new URLSearchParams({email:ec.loginEmail,password:ec.loginPassword}).toString());assert.doesNotMatch(noRemember.headers['Set-Cookie'],/Max-Age/);
 now+=30*86400000+1;assert.equal((await request('/api/state','GET',{cookie:saved})).status,401);
 for(let i=0;i<10;i++)assert.equal((await request('/login','POST',headers,'email=a&password=b')).status,401);
 assert.equal((await request('/login','POST',headers,form)).status,429);
});
