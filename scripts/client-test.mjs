import assert from 'node:assert/strict';
import { view } from '../worker/core.js';
const client=view.slice(view.indexOf('<script>')+8,view.indexOf('</script>'));
const source=client.slice(client.indexOf('const CONNECTION_URL_KEY'),client.indexOf("$('apiConnect').onclick"));
const store=initial=>({m:new Map(Object.entries(initial||{})),getItem(k){return this.m.get(k)||null},setItem(k,v){this.m.set(k,v)},removeItem(k){this.m.delete(k)}});
const local=store(),session=store(),url='https://atom-api.owner.workers.dev',code='C'.repeat(32),codeKey='atom-personal-code-v1',tokenKey='atom-personal-session-v1';
const expiry=Math.floor(Date.now()/1000)+43000,token='v1.'+expiry+'.'+'D'.repeat(24)+'.'+'E'.repeat(43);
let calls=[],unauth=false,wrongCode=false,networkError=false,gate=null;
const fetch=async(u,o)=>{
 calls.push({u,o});
 if(u.endsWith('/auth/session')){
  if(gate)await gate;
  if(networkError)throw new Error('network');
  if(wrongCode)return Response.json({error:'接続コードを確認してください'},{status:401});
  return Response.json({token,expiresAt:expiry});
 }
 if(u.endsWith('/status'))return Response.json({protocol:1,enabled:true});
 if(unauth){unauth=false;return Response.json({}, {status:401})}
 return Response.json({text:'架空の文'});
};
const make=(l=local,s=session)=>new Function('localStorage','sessionStorage','fetch','Headers', 'let enabled=false,liveMode=false; function pauseAuto(){} function update(){} function liveStopAuto(){};'+source+'; return {requestConnection,personalFetch,normalizeWorkerURL,connectionCurrent,renewSavedConnection,readSavedCode,forgetSavedCode,clearConnectionSession,expire:()=>serverExpiry=1,state:()=>({serverURL,serverToken,serverExpiry,enabled,savedAccessCode})}')(l,s,fetch,Headers);
const app=make();assert(!app.connectionCurrent());assert.equal(calls.length,0);
for(const bad of ['http://atom-api.owner.workers.dev','https://example.com','https://workers.dev','https://atom-api.owner.workers.dev.evil.test','https://atom-api.owner.workers.dev/a','https://john@atom-api.owner.workers.dev','https://atom-api.owner.workers.dev?x=1','https://atom-api.owner.workers.dev:444'])assert.equal(app.normalizeWorkerURL(bad),'');
await assert.rejects(app.requestConnection('https://example.com',code));
await assert.rejects(app.requestConnection(url,'sk-'+code));
await assert.rejects(app.requestConnection(url,'short'));assert.equal(calls.length,0);
await app.requestConnection(url,code);assert(app.connectionCurrent());assert.equal(calls.length,2);
assert.equal(calls[0].u,url+'/auth/session');assert.deepEqual(JSON.parse(calls[0].o.body),{accessCode:code});
assert.equal(calls[1].u,url+'/status');assert.equal(calls[1].o.headers.Authorization,'Bearer '+token);
assert.equal(local.getItem('atom-personal-server-v1'),url);assert.deepEqual(JSON.parse(local.getItem(codeKey)),{url,code});assert.equal(session.m.size,1);
assert(!JSON.stringify([...session.m]).includes(code));assert(!JSON.stringify([...local.m]).includes(token));
assert.equal(app.readSavedCode('https://other.owner.workers.dev'),'');assert(make().connectionCurrent());
await app.personalFetch('/proof',{method:'POST',body:'{}'});
assert.equal(calls.at(-1).u,url+'/proof');assert.equal(calls.at(-1).o.headers.get('Authorization'),'Bearer '+token);
for(const {o} of calls){assert.equal(o.credentials,'omit');assert.equal(o.redirect,'error');assert.equal(o.referrerPolicy,'no-referrer');assert.equal(o.cache,'no-store')}
await assert.rejects(app.personalFetch('https://evil.test'));assert.equal(calls.length,3);
// Browser restart: saved code survives, token does not. One authentication.
const newSession=store(),reloaded=make(local,newSession);assert(!reloaded.connectionCurrent());assert.equal(reloaded.state().savedAccessCode,code);
await reloaded.renewSavedConnection();assert(reloaded.connectionCurrent());assert.equal(calls.length,5);
// Long-running tab: expired session, concurrent operations share one renewal.
reloaded.expire();let release;gate=new Promise(r=>release=r);let before=calls.length;
const a=reloaded.personalFetch('/proof',{method:'POST',body:'{}'}),b=reloaded.personalFetch('/referral',{method:'POST',body:'{}'});
await Promise.resolve();assert.equal(calls.length,before+1);release();gate=null;await Promise.all([a,b]);assert.equal(calls.length,before+4);assert.equal(calls.slice(before).filter(c=>c.u.endsWith('/auth/session')).length,1);
// 401: renew only the session, never replay the original medical request.
before=calls.length;unauth=true;const unauthorized=await reloaded.personalFetch('/proof',{method:'POST',body:'{}'});assert.equal(unauthorized.status,401);assert(reloaded.connectionCurrent());assert.equal(calls.slice(before).filter(c=>c.u.endsWith('/proof')).length,1);assert.equal(calls.slice(before).filter(c=>c.u.endsWith('/auth/session')).length,1);
// Rotated code is forgotten; no repeated logins on subsequent operations.
wrongCode=true;reloaded.expire();before=calls.length;await assert.rejects(reloaded.personalFetch('/proof'));assert.equal(calls.length,before+1);assert.equal(local.getItem(codeKey),null);assert.equal(newSession.getItem(tokenKey),null);await assert.rejects(reloaded.personalFetch('/proof'));assert.equal(calls.length,before+1);wrongCode=false;
// Temporary failure retains credential, prevents rapid background retry.
await app.requestConnection(url,code);const transient=make(local,store());networkError=true;before=calls.length;assert.equal(await transient.renewSavedConnection(),false);assert.equal(await transient.renewSavedConnection(),false);assert.equal(calls.length,before+1);assert.equal(JSON.parse(local.getItem(codeKey)).code,code);networkError=false;
// Explicit disconnect removes code and token; no-save mode remains session-only.
app.forgetSavedCode();app.clearConnectionSession();assert.equal(local.getItem(codeKey),null);assert.equal(session.getItem(tokenKey),null);
await app.requestConnection(url,code,false);assert(app.connectionCurrent());assert.equal(local.getItem(codeKey),null);assert(!make(local,store()).connectionCurrent());
const expired=store({[tokenKey]:JSON.stringify({url,token,expiresAt:1})});assert(!make(local,expired).connectionCurrent());assert.equal(expired.m.size,0);
const foreign=store({[tokenKey]:JSON.stringify({url:'https://other.owner.workers.dev',token,expiresAt:expiry})});assert(!make(local,foreign).connectionCurrent());
const foreignCode=store({'atom-personal-server-v1':url,[codeKey]:JSON.stringify({url:'https://other.owner.workers.dev',code})});assert.equal(make(foreignCode,store()).state().savedAccessCode,'');
const rejectedCode=store({'atom-personal-server-v1':url,[codeKey]:JSON.stringify({url,code:'sk-'+code})});assert.equal(make(rejectedCode,store()).state().savedAccessCode,'');
console.log('Client: scoped credential persistence, startup/expiry renewal, concurrent single-flight, no medical request replay, code rotation, retry cooldown, opt-out, disconnect, and URL binding passed.');
