import { createHash, timingSafeEqual } from 'node:crypto';

const digest = value => createHash('sha256').update(value).digest();
const same = (a,b) => timingSafeEqual(digest(a),digest(b));

export function cloudConfig(env=process.env) {
  if (env.FRESHERDESK_MODE !== 'cloud') return null;
  const origin = new URL(env.APP_ORIGIN || '');
  const database = new URL(env.SUPABASE_URL || '');
  if (origin.protocol !== 'https:' || origin.origin !== origin.href.replace(/\/$/,'') || origin.username || origin.password)
    throw Error('APP_ORIGIN must be the exact public HTTPS origin.');
  if (database.protocol !== 'https:' || !/^[a-z0-9]+\.supabase\.co$/i.test(database.hostname) ||
      database.username || database.password || database.pathname !== '/' || database.search || database.hash)
    throw Error('SUPABASE_URL must be the dedicated Supabase project HTTPS URL.');
  const username = env.APP_USERNAME || 'owner';
  const password = env.APP_PASSWORD || '';
  const key = env.SUPABASE_SECRET_KEY || '';
  if (!/^[a-zA-Z0-9_.-]{1,64}$/.test(username) || password.length < 24 || password.length > 256 ||
      !/^(?:sb_secret_|eyJ)/.test(key))
    throw Error('Cloud mode requires APP_USERNAME, a strong APP_PASSWORD (24+ characters), and SUPABASE_SECRET_KEY.');
  if (env.RENDER && !origin.hostname.endsWith('.onrender.com')) throw Error('Set the actual Render HTTPS origin.');
  return {origin:origin.origin, host:origin.host, database:database.origin, username,password,key};
}

export function makeCloudGuard(config, clock=Date.now) {
  let failures=0, windowStart=0;
  return function guard(req,res) {
    if (req.headers.host!==config.host || (req.headers.origin && req.headers.origin!==config.origin)) {
      res.writeHead(403,{'Cache-Control':'no-store'});res.end('Forbidden');return false;
    }
    const now=clock();
    if(now-windowStart>=60_000){windowStart=now;failures=0}
    if(failures>=20){res.writeHead(429,{'Cache-Control':'no-store','Retry-After':'60'});res.end('Try again later.');return false}
    let valid=false;
    const h=String(req.headers.authorization||'');
    if(h.startsWith('Basic ')&&h.length<1500){
      try{const decoded=Buffer.from(h.slice(6),'base64').toString('utf8');const i=decoded.indexOf(':');
        valid=i>=0&&same(decoded.slice(0,i),config.username)&&same(decoded.slice(i+1),config.password);
      }catch{}
    }
    if(!valid){
      failures++;res.writeHead(401,{'WWW-Authenticate':'Basic realm="FresherDesk private workspace", charset="UTF-8"','Cache-Control':'no-store'});res.end('Sign in to FresherDesk');return false;
    }
    return true;
  };
}

export function makeCloudStore(config, fetcher=fetch) {
  const base=config.database+'/rest/v1/fresherdesk_state';
  const headers={apikey:config.key,'Content-Type':'application/json'};
  if(config.key.startsWith('eyJ'))headers.Authorization='Bearer '+config.key;
  let revision=null;
  const request=async(url,options={})=>{
    let r;try{r=await fetcher(url,{...options,headers:{...headers,...options.headers},signal:AbortSignal.timeout(20_000)})}
    catch{throw Error('Cloud database is unavailable; no changes were confirmed.')}
    if(!r.ok)throw Error('Cloud database request failed ('+r.status+').');
    return r;
  };
  async function load(){
    const r=await request(base+'?id=eq.owner&select=revision,state');
    const rows=await r.json();
    if(!Array.isArray(rows)||rows.length>1)throw Error('Invalid cloud database response.');
    if(!rows.length){revision=null;return null}
    const row=rows[0];
    if(!Number.isSafeInteger(row.revision)||row.revision<0||row.state?.version!==1)throw Error('Invalid cloud database state.');
    revision=row.revision;return row.state;
  }
  async function initialize(seed){
    const existing=await load();if(existing)return existing;
    await request(base+'?on_conflict=id',{method:'POST',headers:{Prefer:'resolution=ignore-duplicates,return=minimal'},body:JSON.stringify({id:'owner',revision:0,state:seed})});
    const confirmed=await load();if(!confirmed)throw Error('Cloud database initialization not confirmed.');
    return confirmed;
  }
  async function save(state){
    if(revision===null)throw Error('Cloud database has not been initialized.');
    const next=revision+1;
    const r=await request(base+'?id=eq.owner&revision=eq.'+revision+'&select=revision',
      {method:'PATCH',headers:{Prefer:'return=representation'},body:JSON.stringify({revision:next,state})});
    const rows=await r.json();
    if(!Array.isArray(rows)||rows.length!==1||rows[0].revision!==next)throw Error('Cloud data changed elsewhere; reload and try again.');
    revision=next;
  }
  return {load,initialize,save};
}

