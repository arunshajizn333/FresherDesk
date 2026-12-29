import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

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
  const loginEmail=(env.APP_LOGIN_EMAIL||'').trim().toLowerCase();
  const loginPassword=env.APP_LOGIN_PASSWORD||'';
  if (loginEmail || loginPassword) {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(loginEmail) || loginEmail.length>254 || loginPassword.length<8 || loginPassword.length>256)
      throw Error('Set both APP_LOGIN_EMAIL and APP_LOGIN_PASSWORD (8+ characters). Keep the original strong APP_PASSWORD as the session signing secret.');
  }
  return {origin:origin.origin, host:origin.host, database:database.origin, username,password,key,loginEmail,loginPassword};
}

const COOKIE='__Host-fresherdesk_session';
const SECURE_COOKIE='; Path=/; HttpOnly; Secure; SameSite=Lax';
const DAY=86_400_000;
const authHeaders={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'same-origin'};
const loginHtml=(message='')=>`<!doctype html><html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Sign in · FresherDesk</title><style>*{box-sizing:border-box}body{margin:0;background:#f3f5f8;color:#15243b;font:16px system-ui,sans-serif;display:grid;place-items:center;min-height:100vh;padding:24px}.card{width:min(100%,420px);background:white;border:1px solid #dce4ed;border-radius:20px;box-shadow:0 16px 44px #10243b14;padding:32px}.logo{font-weight:800;letter-spacing:.04em;color:#2064c8}h1{font-size:27px;margin:16px 0 8px}p{color:#516178;line-height:1.5}label{display:block;margin:18px 0 6px;font-weight:600}input:not([type=checkbox]){width:100%;border:1px solid #a8b6c8;border-radius:9px;font:inherit;padding:12px}.remember{font-weight:400;display:flex;align-items:center;gap:7px}button{width:100%;margin-top:16px;padding:13px;background:#2064c8;color:white;border:0;border-radius:10px;font:600 16px system-ui;cursor:pointer}.error{color:#aa1434}</style></head><body><main class="card"><div class="logo">FRESHERDESK</div><h1>Welcome back</h1><p>Sign in to your private career workspace.</p>${message?`<p class="error" role="alert">${message}</p>`:''}<form method="post" action="/login"><label for="email">Email</label><input id="email" name="email" type="email" autocomplete="username" required maxlength="254"><label for="password">Password</label><input id="password" name="password" type="password" autocomplete="current-password" required maxlength="256"><label class="remember"><input type="checkbox" name="remember" value="yes" checked> Keep me signed in for 30 days</label><button type="submit">Sign in</button></form></main></body></html>`;
function htmlLogin(res,status,message='',extra={}) {
  res.writeHead(status,{...authHeaders,'Content-Type':'text/html; charset=utf-8','Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'",...extra});
  res.end(loginHtml(message));return false;
}
function redirect(res,path,extra={}){res.writeHead(303,{...authHeaders,Location:path,...extra});res.end();return false}
function blocked(res,status,message){res.writeHead(status,{...authHeaders,'Content-Type':'application/json; charset=utf-8'});res.end(JSON.stringify({error:message}));return false}
function sessionGuard(config, clock) {
  // Separate the low-entropy login credential from the pre-existing high-entropy server secret.
  // Changing the login credential or server secret invalidates previously issued cookies.
  const signingKey=createHmac('sha256',config.password).update('FresherDesk session v1\0'+config.loginEmail+'\0'+config.loginPassword).digest();
  const sign=s=>createHmac('sha256',signingKey).update(s).digest('base64url');
  const token=(expires)=>{const payload='v1.'+expires+'.'+randomBytes(24).toString('base64url');return payload+'.'+sign(payload)};
  function authenticated(req){
    const raw=String(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith(COOKIE+'='))?.slice(COOKIE.length+1)||'';
    if(!/^v1\.\d{10,16}\.[A-Za-z0-9_-]{32}\.[A-Za-z0-9_-]{43}$/.test(raw))return false;
    const chunks=raw.split('.');const expires=Number(chunks[1]);
    return Number.isSafeInteger(expires)&&expires>clock()&&expires<=clock()+30*DAY&&same(chunks[3],sign(chunks.slice(0,3).join('.')));
  }
  // The single-owner app uses a global attempt cap, so spoofed IP headers cannot bypass it.
  let failures=0,windowStart=clock();
  return async function guard(req,res,path) {
    const origin=req.headers.origin;
    const formPost=req.method==='POST'&&(path==='/login'||path==='/logout');
    // Some browsers send Origin: null for a top-level form navigation. Only accept that
    // when browser-controlled Fetch Metadata confirms a same-origin navigation.
    const sameOriginForm=origin===config.origin||((!origin||origin==='null')&&req.headers['sec-fetch-site']==='same-origin'&&req.headers['sec-fetch-mode']==='navigate');
    if(req.headers.host!==config.host||(formPost?!sameOriginForm:!!origin&&origin!==config.origin))return blocked(res,403,'Forbidden');
    const valid=authenticated(req);
    if(path==='/login'&&req.method==='GET')return valid?redirect(res,'/'):htmlLogin(res,200);
    if(path==='/login'&&req.method==='POST'){
      if(!String(req.headers['content-type']||'').startsWith('application/x-www-form-urlencoded'))return blocked(res,403,'Forbidden');
      const now=clock();if(now-windowStart>=60_000){windowStart=now;failures=0}
      if(failures>=10)return htmlLogin(res,429,'Too many attempts. Please wait a minute and retry.',{'Retry-After':'60'});
      failures++;let data='',n=0;for await(const b of req){n+=b.length;if(n>4096)return blocked(res,413,'Request too large');data+=b.toString('utf8')}
      const form=new URLSearchParams(data),email=(form.get('email')||'').trim().toLowerCase(),pass=form.get('password')||'';
      const credentialsOk=same(email,config.loginEmail)&same(pass,config.loginPassword);
      if(!credentialsOk){return htmlLogin(res,401,'Incorrect email or password. Please try again.')}
      failures=0;const remember=form.get('remember')==='yes',ttl=remember?30*DAY:12*60*60*1000;
      return redirect(res,'/',{'Set-Cookie':COOKIE+'='+token(now+ttl)+SECURE_COOKIE+(remember?'; Max-Age='+Math.floor(ttl/1000):'')});
    }
    if(path==='/logout'&&req.method==='POST'){
      return redirect(res,'/login',{'Set-Cookie':COOKIE+'='+SECURE_COOKIE+'; Max-Age=0'});
    }
    if(path==='/login'||path==='/logout')return blocked(res,405,'Method not allowed');
    if(!valid)return path.startsWith('/api/')?blocked(res,401,'Please sign in to FresherDesk.'):redirect(res,'/login');
    return true;
  }
}

export function makeCloudGuard(config, clock=Date.now) {
  if(config.loginEmail)return sessionGuard(config,clock);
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

