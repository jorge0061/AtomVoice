// Independent, user-deployed API relay. No shared account, arbitrary URL proxy,
// browser-side provider key, database, or cross-user credential storage.
import {handleApi,hasJevKey} from './core.js';
const ALLOWED_ROUTES=new Set(['/proof','/referral','/token','/transcribe','/judge-test']);
const MAX_JSON=64*1024,MAX_AUDIO=9*1024*1024,TTL=12*60*60;
const encoder=new TextEncoder();
const headers={'Cache-Control':'no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff','Vary':'Origin'};
const json=(body,status=200,extra={})=>Response.json(body,{status,headers:{...headers,...extra}});
function configuredOrigin(value){
 try{const u=new URL(value);return u.protocol==='https:'&&u.origin===value&&!u.username&&!u.password?u.origin:null}
 catch{return null}
}
function allowedCode(env){
 // A generated URL-safe 192-bit or longer code, not a short PIN.
 return typeof env.ATOM_ACCESS_CODE==='string'&&!/^sk-/i.test(env.ATOM_ACCESS_CODE)&&/^[A-Za-z0-9_-]{32,128}$/.test(env.ATOM_ACCESS_CODE)
}
function cors(origin){return {'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Methods':'GET, POST, OPTIONS','Access-Control-Allow-Headers':'Authorization, Content-Type, X-Atom','Access-Control-Max-Age':'600','Vary':'Origin'}}
async function hmacKey(secret){return crypto.subtle.importKey('raw',encoder.encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign','verify'])}
function b64url(bytes){return btoa(String.fromCharCode(...bytes)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'')}
function fromB64url(value){
 if(!/^[A-Za-z0-9_-]+$/.test(value)||value.length>128)throw Error('encoding');
 return Uint8Array.from(atob(value.replace(/-/g,'+').replace(/_/g,'/')+'='.repeat((4-value.length%4)%4)),c=>c.charCodeAt(0))
}
async function sameCode(candidate,expected){
 if(typeof candidate!=='string'||/^sk-/i.test(candidate)||!/^[A-Za-z0-9_-]{32,128}$/.test(candidate))return false;
 const data=encoder.encode('Atom Voice connection code check v1');
 const tag=await crypto.subtle.sign('HMAC',await hmacKey(candidate),data);
 return crypto.subtle.verify('HMAC',await hmacKey(expected),tag,data)
}
function tokenInput(payload,origin,workerOrigin){return encoder.encode('atom-session-v1|'+origin+'|'+workerOrigin+'|'+payload)}
async function issueToken(env,origin,workerOrigin){
 const expiry=Math.floor(Date.now()/1000)+TTL;
 const nonce=b64url(crypto.getRandomValues(new Uint8Array(18)));
 const payload='v1.'+expiry+'.'+nonce;
 const sig=b64url(new Uint8Array(await crypto.subtle.sign('HMAC',await hmacKey(env.ATOM_ACCESS_CODE),tokenInput(payload,origin,workerOrigin))));
 return {token:payload+'.'+sig,expiresAt:expiry}
}
async function verifySession(req,env,origin,workerOrigin){
 const m=/^Bearer (v1\.([0-9]{1,12})\.([A-Za-z0-9_-]{24})\.([A-Za-z0-9_-]{43}))$/.exec(req.headers.get('Authorization')||'');
 if(!m||!allowedCode(env))return false;
 const now=Math.floor(Date.now()/1000),expiry=Number(m[2]);
 if(!Number.isSafeInteger(expiry)||expiry<=now||expiry>now+TTL)return false;
 try{return crypto.subtle.verify('HMAC',await hmacKey(env.ATOM_ACCESS_CODE),fromB64url(m[4]),tokenInput('v1.'+m[2]+'.'+m[3],origin,workerOrigin))}
 catch{return false}
}
async function limit(binding,key){
 // Fail closed if the user forgot to configure a rate-limit binding; not a spend cap.
 if(!binding||typeof binding.limit!=='function')return 'missing';
 try{return (await binding.limit({key})).success?'ok':'limited'}catch{return 'missing'}
}
async function readBounded(req,max){
 const length=req.headers.get('Content-Length');
 if(length!==null&&(!/^\d+$/.test(length)||Number(length)>max))throw Error('too large');
 if(!req.body)return new Uint8Array(0);
 const reader=req.body.getReader(),chunks=[];let total=0;
 try{while(true){const {done,value}=await reader.read();if(done)break;total+=value.byteLength;if(total>max){await reader.cancel();throw Error('too large')}chunks.push(value)}}
 finally{reader.releaseLock()}
 const out=new Uint8Array(total);let offset=0;
 for(const chunk of chunks){out.set(chunk,offset);offset+=chunk.byteLength}
 return out
}
export default {async fetch(req,env){
 const url=new URL(req.url);
 const origin=configuredOrigin(env.ATOM_ALLOWED_ORIGIN),requestOrigin=req.headers.get('Origin');
 if(url.pathname==='/'&&req.method==='GET')return new Response('Atom Voice personal API relay. Voice review v5 (Jev shared-state selective proofreading; compact fixed prompt cache). GPT-6.2 Sol (low) and Decisions and Jev auto routing enabled. Jev diagnostics v8 (per-span source, gate scores and Sol results). Dictation punctuation v2 (nominal endings). Medical transcription prompt v6 (filler and obvious restart cleanup; nominal endings without periods; finding-ending span splitting; noun lists kept whole). Jev gate v3 (concrete-span criteria; defaults natural>=0.75, suspect<=0.40; optional JEV_MIN_NATURAL/JEV_MAX_SUSPECT). Spoken symbols v1 (コロン, かける). Recording cost breakdown v1 (judge and proof). Transcription lab v1 (local corpus and A/B replay). Use the public Atom Voice app to connect.',{headers:{...headers,'Content-Type':'text/plain; charset=utf-8'}});
 // All data and session routes require the single configured HTTPS app origin.
 if(!origin||requestOrigin!==origin)return json({error:'接続元が許可されていません'},403);
 const ch=cors(origin);
 const response=(body,status=200)=>json(body,status,ch);
 if(req.method==='OPTIONS'){
  if(!['/status','/auth/session',...ALLOWED_ROUTES].includes(url.pathname))return response({},404);
  const method=req.headers.get('Access-Control-Request-Method')||'';
  const requested=(req.headers.get('Access-Control-Request-Headers')||'').split(',').map(x=>x.trim().toLowerCase()).filter(Boolean);
  if(!['GET','POST'].includes(method)||requested.some(x=>!['content-type','authorization','x-atom'].includes(x)))return response({},403);
  return new Response(null,{status:204,headers:{...headers,...ch}})
 }
 try{
  const ready=typeof env.OPENAI_API_KEY==='string'&&env.OPENAI_API_KEY.trim().length>0&&allowedCode(env);
  if(url.pathname==='/status'&&req.method==='GET'){
   const valid=ready&&await verifySession(req,env,origin,url.origin);
   return response({protocol:1,enabled:!!valid,configured:ready,needsLogin:ready&&!valid,...(valid?{proofModels:['gpt-5.4-mini','gpt-5.4','gpt-6.2-sol','auto','auto-jev'],jevConfigured:hasJevKey(env),transcriptionLab:1}:{})});
  }
  if(!ready)return response({error:'専用サーバーのシークレット設定を確認してください'},503);
  if(req.method!=='POST'||req.headers.get('X-Atom')!=='1')return response({error:'無効な操作'},403);
  if(url.pathname==='/auth/session'){
   const rate=await limit(env.LOGIN_RATE,'login:'+String(req.headers.get('CF-Connecting-IP')||'unknown'));
   if(rate!=='ok')return response({error:rate==='missing'?'サーバーの制限設定を確認してください':'接続試行が多すぎます。1分後に再試行してください'},rate==='missing'?503:429);
   if(!req.headers.get('Content-Type')?.startsWith('application/json'))return response({},400);
   let data;try{data=JSON.parse(new TextDecoder().decode(await readBounded(req,4096)))}catch{return response({error:'接続コードの形式が不正です'},400)}
   if(!await sameCode(data?.accessCode,env.ATOM_ACCESS_CODE))return response({error:'接続コードを確認してください'},401);
   return response(await issueToken(env,origin,url.origin));
  }
  if(!ALLOWED_ROUTES.has(url.pathname))return response({},404);
  if(!await verifySession(req,env,origin,url.origin))return response({error:'接続セッションが切れました。設定から再接続してください'},401);
  const rate=await limit(env.API_RATE,'owner');
  if(rate!=='ok')return response({error:rate==='missing'?'サーバーの制限設定を確認してください':'利用回数の制限に達しました'},rate==='missing'?503:429);
  if(url.pathname==='/token'){
   const realtime=await limit(env.TOKEN_RATE,'owner');
   if(realtime!=='ok')return response({error:'リアルタイム接続の制限に達しました'},realtime==='missing'?503:429);
  }
  let body;try{body=await readBounded(req,url.pathname==='/transcribe'?MAX_AUDIO:MAX_JSON)}
  catch{return response({error:'入力データが大きすぎます'},413)}
  const internalHeaders=new Headers(req.headers);internalHeaders.delete('Authorization');internalHeaders.delete('Cookie');internalHeaders.delete('Content-Length');
  const internal=new Request(req.url,{method:'POST',headers:internalHeaders,body,signal:req.signal});
  // The safety identifier is stable per personal Worker, not a patient identifier.
  const result=await handleApi(internal,env,'atom-owner:'+url.origin);
  const h=new Headers(result.headers);for(const [k,v] of Object.entries({...headers,...ch}))h.set(k,v);
  return new Response(result.body,{status:result.status,headers:h});
 }catch{return response({error:'接続処理に失敗しました'},502)}
}};
