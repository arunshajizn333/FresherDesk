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

