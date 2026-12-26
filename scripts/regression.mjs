import assert from 'node:assert/strict';
import relay from '../worker/index.js';
import {view} from '../worker/core.js';
const site='https://atom.test',workerURL='https://atom-test.owner.workers.dev';
const rate={limit:async()=>({success:true})};
const baseEnv={ATOM_ALLOWED_ORIGIN:site,ATOM_ACCESS_CODE:'A'.repeat(32),LOGIN_RATE:rate,API_RATE:rate,TOKEN_RATE:rate};
const worker={fetch:(r,env={})=>relay.fetch(r,{...baseEnv,...env})};
const login=await worker.fetch(new Request(site+'/auth/session',{method:'POST',headers:{Origin:site,'Content-Type':'application/json','X-Atom':'1'},body:JSON.stringify({accessCode:baseEnv.ATOM_ACCESS_CODE})}),{OPENAI_API_KEY:'mock'});
assert.equal(login.status,200);
const token=await login.json(),identity={Authorization:'Bearer '+token.token,Origin:site};
globalThis.sessionStorage={getItem:key=>key==='atom-personal-session-v1'?JSON.stringify({url:workerURL,...token}):null,setItem(){},removeItem(){}};
const req=(p,b,origin=site)=>new Request(site+p,{method:'POST',headers:{...identity,Origin:origin,'Content-Type':'application/json','X-Atom':'1'},body:JSON.stringify(b)});
const get=async(p,env={})=>p==='/'?new Response(view):worker.fetch(new Request(site+p,{headers:identity}),env);
let r=await get('/');const html=await r.text();assert.equal(r.status,200);new Function(html.split('<script>')[1].split('</script>')[0]);
assert.deepEqual(await (await get('/status')).json(),{protocol:1,enabled:false,configured:false,needsLogin:false});
assert.deepEqual(await (await get('/status',{OPENAI_API_KEY:'mock'})).json(),{protocol:1,enabled:true,configured:true,needsLogin:false,proofModels:['gpt-5.4-mini','gpt-5.4','gpt-6.2-sol','auto','auto-jev'],jevConfigured:false,transcriptionLab:1});
assert.equal((await worker.fetch(new Request(site+'/status'),{})).status,403);
assert.equal((await worker.fetch(req('/proof',{text:'ABC'},'https://foreign.test'),{OPENAI_API_KEY:'mock'})).status,403);
assert.equal((await worker.fetch(req('/proof',{text:'ABC'}),{})).status,503);
let upstream;
globalThis.fetch=async(url,options)=>{upstream={url,b:JSON.parse(options.body)};
 if(url.endsWith('/responses'))return Response.json({status:'completed',output:[{content:[{type:'output_text',text:'胸水貯留 35%'}]}],usage:{input_tokens:100,output_tokens:10}});
 return Response.json({value:'fake-ephemeral'})};
const env={OPENAI_API_KEY:'mock'};
assert.equal((await worker.fetch(req('/proof',{text:'胸水中流 35%'}),env)).status,200);assert.equal(upstream.b.store,false);assert.equal(upstream.b.model,'gpt-5.4-mini');
const upgraded=await (await worker.fetch(req('/proof',{text:'胸水中流 35%',model:'gpt-5.4'}),env)).json();assert.equal(upstream.b.model,'gpt-5.4');assert.equal(upstream.b.reasoning.effort,'none');assert.match(upstream.b.instructions,/再燃なし.*再狭窄なし/);assert.match(upstream.b.instructions,/自然な医学用語.*原文のまま固定/);assert.match(upstream.b.instructions,/体言止め/);assert.equal(upstream.b.input,'胸水中流 35%');assert.equal(upgraded.cost,.0004);assert.equal(upgraded.model,'gpt-5.4');
// New Sol and opt-in automatic routing contracts, with synthetic text only.
const savedFetch=globalThis.fetch;
let routeCalls=[],decisionsResult,decisionsError=false,jevResult,jevError=0,jevModel='jev-1.16.0',simulatedUsage={input_tokens:100,output_tokens:10};
const natural='平素より大変お世話になっております。';
globalThis.fetch=async(url,options)=>{
 const body=JSON.parse(options.body);routeCalls.push({url,body,headers:options.headers,redirect:options.redirect});
 if(url.endsWith('/systemone')){
  if(jevError)return new Response('',{status:jevError});
  return Response.json({model:jevModel,answers:jevResult,usage:{input_tokens:100,output_tokens:8}})
 }
 if(url.endsWith('/decisions')){
  if(decisionsError)return new Response('',{status:503});
  return Response.json({model:'gpt-6-luna',answers:decisionsResult,usage:{input_tokens:100,output_tokens:0}})
 }
 return Response.json({status:'completed',output:[{type:'reasoning'},{content:[{type:'output_text',text:'完全房室ブロック【要確認：安全防湿ブロック】'}]}],usage:simulatedUsage})
};
const runRoute=async(body,path='/proof',extra={})=>{routeCalls=[];return await(await worker.fetch(req(path,body),{...env,...extra})).json()};
const yesNo=(natural,suspect)=>[{type:'predicate',name:'natural',probability:natural},{type:'predicate',name:'suspect',probability:suspect}];
decisionsResult=yesNo(.99,.01);
let routed=await runRoute({text:natural,model:'gpt-6.2-sol',clinical:true});
assert.equal(routeCalls.length,1);assert.equal(routeCalls[0].body.model,'gpt-6.2-sol');assert.equal(routeCalls[0].body.reasoning.effort,'low');assert.equal(routeCalls[0].body.store,false);assert.equal(routed.cost,.0003);
const fixedPrefix=routeCalls[0].body.input[0];
assert.equal(fixedPrefix.role,'developer');assert.equal(fixedPrefix.content[0].text.length,1354);
assert.deepEqual(fixedPrefix.content[0].prompt_cache_breakpoint,{mode:'explicit'});
assert.deepEqual(routeCalls[0].body.prompt_cache_options,{mode:'explicit',ttl:'30m'});
assert(!Object.hasOwn(routeCalls[0].body,'instructions'));
assert.deepEqual(routeCalls[0].body.input[1],{role:'user',content:[{type:'input_text',text:natural}]});
const voiceRequest={text:'架空の心電図所見',context:'架空の直前発話',following:'架空の直後発話',model:'gpt-6.2-sol',clinical:true};
simulatedUsage={input_tokens:1300,input_tokens_details:{cached_tokens:0,cache_write_tokens:1137},output_tokens:100,output_tokens_details:{reasoning_tokens:70}};
routed=await runRoute(voiceRequest);
assert.deepEqual(routeCalls[0].body.input[0],fixedPrefix);
assert.deepEqual(JSON.parse(routeCalls[0].body.input[1].content[0].text),{reference:voiceRequest.context,following:voiceRequest.following,target:voiceRequest.text});
assert(!routeCalls[0].body.input[1].content[0].prompt_cache_breakpoint);
assert.deepEqual(routed.usage,{inputTokens:1300,outputTokens:100,cachedTokens:0,cacheWriteTokens:1137,reasoningTokens:70});
assert(Math.abs(routed.cost-(163*2+1137*2.5+100*10)/1e6)<1e-12);
simulatedUsage={input_tokens:1300,input_tokens_details:{cached_tokens:1137,cache_write_tokens:0},output_tokens:100};
routed=await runRoute(voiceRequest);assert(Math.abs(routed.cost-(163*2+1137*.1+100*10)/1e6)<1e-12);
simulatedUsage={input_tokens:1300,input_tokens_details:{cached_tokens:1400,cache_write_tokens:1137},output_tokens:100};
routed=await runRoute(voiceRequest);assert.equal(routed.usage.cachedTokens,undefined);assert.equal(routed.usage.cacheWriteTokens,undefined);assert(Math.abs(routed.cost-(1300*2+100*10)/1e6)<1e-12);
simulatedUsage={input_tokens:100,output_tokens:10};

routed=await runRoute({text:natural,model:'auto',clinical:true,context:'直前の発話'});
assert.equal(routeCalls.length,1);assert.match(routeCalls[0].url,/decisions$/);assert.equal(routeCalls[0].body.model,'gpt-6-luna');assert.deepEqual(JSON.parse(routeCalls[0].body.input),{target:natural,reference:'直前の発話',following:''});assert.equal(routeCalls[0].body.prompt_cache_options.mode,'explicit');assert.equal(routed.text,natural);assert.equal(routed.model,'gpt-6-luna');assert.equal(routed.route,'fast-pass');assert.equal(routed.cost,.00001);
for(const answers of [yesNo(.6,.3),yesNo(.99,.03),yesNo(.97,.01),[{name:'natural',type:'refusal'}],yesNo(1.1,0),[]]){
 decisionsResult=answers;routed=await runRoute({text:'安全防湿ブロック',model:'auto',clinical:true});
 assert.equal(routeCalls.length,2);assert.equal(routeCalls[1].body.model,'gpt-6.2-sol');assert.equal(routeCalls[1].body.reasoning.effort,'low');assert.equal(routed.route,'sol-review');assert.match(routed.text,/要確認/);assert(Math.abs(routed.cost-.00031)<1e-10);
}
decisionsError=true;routed=await runRoute({text:natural,model:'auto',clinical:true});assert.equal(routeCalls.length,2);assert.equal(routed.model,'gpt-6.2-sol');decisionsError=false;
decisionsResult=yesNo(.99,.01);for(const body of [{text:'脈拍35回',clinical:true},{text:'【要確認：不明】',clinical:true},{text:natural}]){
 routed=await runRoute({...body,model:'auto'});assert.equal(routeCalls.length,1);assert.match(routeCalls[0].url,/responses$/);assert.equal(routeCalls[0].body.model,'gpt-6.2-sol');
}
routed=await runRoute({text:'心不全入院',model:'auto'},'/referral');assert.equal(routeCalls.length,1);assert.equal(routeCalls[0].body.model,'gpt-6.2-sol');assert.equal(routeCalls[0].body.reasoning.effort,'low');
// Jev uses provider-specific trial thresholds with a separately scoped credential, and
// never sends text to TypeSafe unless explicitly selected for voice review.
const jevEnv={TYPESAFE_API_KEY:'mock-jev-test-key'};
const nouls=(natural,suspect)=>({natural:{type:'noul',noul:natural},suspect:{type:'noul',noul:suspect}});
jevResult=nouls(.99,.01);
routed=await runRoute({text:natural,model:'auto-jev',clinical:true},'/proof',jevEnv);
assert.equal(routeCalls.length,1);assert.equal(routeCalls[0].url,'https://api.typesafe.ai/v1/systemone');
assert.equal(routeCalls[0].headers.Authorization,'Bearer '+jevEnv.TYPESAFE_API_KEY);assert.equal(routeCalls[0].redirect,'manual');assert(!JSON.stringify(routeCalls[0]).includes('Bearer mock"'));
assert.equal(routeCalls[0].body.model,'jev-1.16.0');assert.deepEqual(JSON.parse(routeCalls[0].body.state),{target:natural,reference:'',following:''});assert.equal(routeCalls[0].body.questions.natural.type,'noul');
assert.equal(routed.model,'jev-1.16.0');assert.equal(routed.text,natural);assert.equal(routed.judge,'jev');assert.equal(routed.judgeStatus,'passed');assert.equal(routed.route,'fast-pass');assert.deepEqual(routed.judgeScores,{natural:.99,suspect:.01});assert.deepEqual(routed.judgeThresholds,{minNatural:.75,maxSuspect:.40});assert(Math.abs(routed.cost-.0000042)<1e-12);assert.deepEqual(routed.costBreakdown,{judge:routed.cost,proof:0,judgeComplete:true,proofComplete:true});
for(const answers of [nouls(.6,.3),nouls(.99,.601),nouls(.749,.01),{natural:{type:'refusal'}},nouls(1.1,0),nouls(null,0),{},[]]){
 jevResult=answers;routed=await runRoute({text:'安全防湿ブロック',model:'auto-jev',clinical:true},'/proof',jevEnv);
 assert.equal(routeCalls.length,2);assert.equal(routeCalls[1].body.model,'gpt-6.2-sol');assert.equal(routeCalls[1].headers.Authorization,'Bearer mock');assert.equal(routed.route,'sol-review');assert.match(routed.text,/要確認/);assert(Math.abs(routed.cost-.0003042)<1e-12);assert(Math.abs(routed.costBreakdown.proof-.0003)<1e-12);assert(Math.abs(routed.costBreakdown.judge-.0000042)<1e-12);
}
// Replay actual measured scores of fixed synthetic snippets: verify route
// logic, not provider accuracy or clinical truth. Boundary values inclusive.
for(const [n,s] of [[.89,.13],[.96,.18],[.78,.08],[.92,.30],[.75,.40]]){
 jevResult=nouls(n,s);routed=await runRoute({text:natural,model:'auto-jev',clinical:true},'/proof',jevEnv);
 assert.equal(routeCalls.length,1);assert.equal(routed.route,'fast-pass');assert.equal(routed.text,natural);
}
for(const [n,s] of [[.56,.56],[.58,.67],[.07,.99],[.19,.84],[.18,.95],[.62,.97],[.46,.84],[.29,.88],[.74,.10],[.95,.41],[.75,.43]]){
 jevResult=nouls(n,s);routed=await runRoute({text:'安全防湿ブロック',model:'auto-jev',clinical:true},'/proof',jevEnv);
 assert.equal(routeCalls.length,2);assert.equal(routed.route,'sol-review');assert.deepEqual(routed.judgeScores,{natural:n,suspect:s});assert.deepEqual(routed.judgeThresholds,{minNatural:.75,maxSuspect:.40});
}
jevResult=nouls(.99,.01);jevModel='wrong';routed=await runRoute({text:natural,model:'auto-jev',clinical:true},'/proof',jevEnv);assert.equal(routeCalls.length,2);assert.equal(routed.judgeStatus,'unavailable');jevModel='jev-1.16.0';
for(const status of [400,401,402,403,422,429,503,529]){jevError=status;routed=await runRoute({text:natural,model:'auto-jev',clinical:true},'/proof',jevEnv);assert.equal(routeCalls.length,2);assert.equal(routed.model,'gpt-6.2-sol');assert.equal(routed.judgeStatus,'unavailable');assert.equal(routed.judgeFailure,'http');assert.equal(routed.judgeHttpStatus,status);
 const diagnostic=await runRoute({},'/judge-test',jevEnv);assert.equal(routeCalls.length,1);assert.equal(diagnostic.failure,'http');assert.equal(diagnostic.httpStatus,status);assert(!JSON.stringify(diagnostic).includes(jevEnv.TYPESAFE_API_KEY))
}jevError=302;
let redirectDiagnostic=await runRoute({},'/judge-test',jevEnv);assert.equal(routeCalls.length,1);assert.equal(redirectDiagnostic.failure,'redirect');assert.equal(redirectDiagnostic.httpStatus,302);assert.equal(routeCalls[0].redirect,'manual');jevError=0;
let diagnostic=await runRoute({},'/judge-test',jevEnv);
assert.equal(routeCalls.length,1);assert.equal(diagnostic.status,'passed');assert.equal(diagnostic.natural,.99);assert.equal(diagnostic.suspect,.01);
assert.deepEqual(JSON.parse(routeCalls[0].body.state),{target:natural,reference:'',following:''});
for(let caseId=1;caseId<=20;caseId++){
 const sample=await runRoute({caseId},'/judge-test',jevEnv);
 assert.equal(routeCalls.length,1);assert.equal(sample.caseId,caseId);assert.equal(sample.expected,caseId%2?'clean':'review');
 assert.equal(JSON.parse(routeCalls[0].body.state).target,sample.target);
}
for(const bad of [{caseId:0},{caseId:21},{caseId:'1'},{caseId:1,text:'arbitrary'}]){
 const rejected=await runRoute(bad,'/judge-test',jevEnv);assert.equal(routeCalls.length,0);assert.match(rejected.error,/定型文/);
}
diagnostic=await runRoute({text:'this must not leave the Worker'},'/judge-test',jevEnv);assert.equal(routeCalls.length,0);assert.match(diagnostic.error,/定型文/);
diagnostic=await runRoute({},'/judge-test');assert.equal(routeCalls.length,0);assert.equal(diagnostic.failure,'missing_key');diagnostic=await runRoute({},'/judge-test',{TYPESAFE_API_KEY:'mock invalid key'});assert.equal(routeCalls.length,0);assert.equal(diagnostic.failure,'key_format');
jevModel='wrong';diagnostic=await runRoute({},'/judge-test',jevEnv);assert.equal(diagnostic.failure,'model_mismatch');jevModel='jev-1.16.0';
jevResult=nouls(null,.01);diagnostic=await runRoute({},'/judge-test',jevEnv);assert.equal(diagnostic.failure,'answer_format');jevResult=nouls(.99,.01);
assert(!JSON.stringify(diagnostic).includes('this must not leave'));
const jevSavedMock=globalThis.fetch;const netCalls=[];globalThis.fetch=async(url,options)=>{netCalls.push({url,method:options.method,redirect:options.redirect});
 if(url.endsWith('/systemone'))throw new TypeError('DNS error resolving host '+jevEnv.TYPESAFE_API_KEY);
 if(url.endsWith('/models'))return Response.json({data:[]});
 throw Error('No further API expected')
};
diagnostic=await runRoute({},'/judge-test',jevEnv);assert.equal(diagnostic.failure,'network');assert.equal(diagnostic.detail,'dns');assert.deepEqual(diagnostic.models,{status:'reachable',httpStatus:200});
assert.deepEqual(netCalls.map(x=>x.method),['POST','GET']);assert(netCalls.every(x=>x.redirect==='manual'));assert(!JSON.stringify(diagnostic).includes(jevEnv.TYPESAFE_API_KEY));globalThis.fetch=jevSavedMock;
jevResult=nouls(.99,.01);
for(const text of ['脈拍35回','3月14日受診','尿量1350 mL/day','LVEF35%']){
 routed=await runRoute({text,clinical:true,model:'auto-jev'},'/proof',jevEnv);
 assert.equal(routeCalls.length,1);assert.match(routeCalls[0].url,/systemone$/);assert.equal(routed.text,text);assert.equal(routed.route,'fast-pass');
}
jevResult=nouls(.4,.8);routed=await runRoute({text:'入尿導心電図、LVEF35%',clinical:true,model:'auto-jev'},'/proof',jevEnv);
assert.equal(routeCalls.length,2);assert.equal(routed.route,'sol-review');
jevResult=nouls(.99,.01);
for(const body of [{text:'【要確認：不明】',clinical:true},{text:'35？',clinical:true},{text:natural}]){
 routed=await runRoute({...body,model:'auto-jev'},'/proof',jevEnv);assert.equal(routeCalls.length,1);assert.match(routeCalls[0].url,/responses$/);assert.equal(routeCalls[0].body.model,'gpt-6.2-sol');
}
// Obvious restarts route directly to Sol; preserve the entire input for the
// editor and require the prompt to retain distinct facts and ambiguous values.
const speechRestart='当院での結果をご報告、経過をご報告いたします。';
for(const text of [speechRestart,'えーと、今後の経過をご説明いたします。']){
 for(const model of ['auto-jev','auto']){
  routed=await runRoute({text,model,clinical:true},'/proof',jevEnv);
  assert.equal(routeCalls.length,1);assert.equal(routeCalls[0].body.model,'gpt-6.2-sol');
  assert.equal(routeCalls[0].body.input[1].content[0].text,text);assert.equal(routed.judgeStatus,'skipped');assert.equal(routed.judgeSkipReason,'speech_disfluency');
  assert.match(routeCalls[0].body.input[0].content[0].text,/言いかけ.*言い直し/);
  assert.match(routeCalls[0].body.input[0].content[0].text,/後の表現を採用/);
  assert.match(routeCalls[0].body.input[0].content[0].text,/異なる事実を重複扱いして削除しない/);
 }
}
routed=await runRoute({text:'今後の経過をご報告いたします。',model:'auto-jev',clinical:true},'/proof',jevEnv);
assert.equal(routeCalls.length,1);assert.equal(routed.route,'fast-pass');assert.match(routeCalls[0].body.questions.natural.instructions,/言い直し/);assert.match(routeCalls[0].body.questions.suspect.instructions,/言いよどみも要校閲/);
routed=await runRoute({text:natural,model:'auto-jev',clinical:true});assert.equal(routeCalls.length,0);assert.match(routed.error,/TYPESAFE_API_KEY/);
routed=await runRoute({text:natural,model:'auto-jev'},'/referral');assert.equal(routeCalls.length,1);assert.match(routeCalls[0].url,/responses$/);
decisionsResult=yesNo(.99,.01);routed=await runRoute({text:natural,model:'auto',clinical:true},'/proof',jevEnv);assert.equal(routeCalls.length,1);assert.match(routeCalls[0].url,/decisions$/);assert.equal(routeCalls[0].headers.Authorization,'Bearer mock');assert.equal(routed.judge,'luna');
const jsStatus=await(await get('/status',{...env,...jevEnv})).json();assert.equal(jsStatus.jevConfigured,true);assert(!JSON.stringify(jsStatus).includes(jevEnv.TYPESAFE_API_KEY));
// Shared-state Jev batch for one released recording. Synthetic fixtures,
// exact upstream targets and one shared state; no paid API calls.
{
const batchText='平素より大変お世話になっております。新エコーで評価した。胸痛は認めません。安全帽子ブロックを認めた。経過を報告します。';
const batchParts=['平素より大変お世話になっております。','新エコーで評価した。','胸痛は認めません。','安全帽子ブロックを認めた。','経過を報告します。'];
let batchAnswers={},batchHTTP=0,batchSolError=false,batchStripComma=false;
function batchScores(n,failed=[]){const a={};for(let i=1;i<=n;i++){a['natural_'+i]={type:'noul',noul:failed.includes(i)?.4:.99};a['suspect_'+i]={type:'noul',noul:failed.includes(i)?.9:.01}}return a}
globalThis.fetch=async(url,options)=>{
 const body=JSON.parse(options.body);routeCalls.push({url,body});
 if(url.endsWith('/systemone'))return batchHTTP?new Response('',{status:batchHTTP}):Response.json({model:'jev-1.16.0',answers:batchAnswers,usage:{input_tokens:900}});
 if(batchSolError)return new Response('',{status:503});
 let raw=body.input[1].content[0].text;
 if(raw.startsWith('{'))raw=JSON.parse(raw).target;
 let text=raw.replaceAll('新エコー','心エコー').replaceAll('安全帽子ブロック','完全房室ブロック').replaceAll('量足強水中流','両側胸水貯留');if(batchStripComma)text=text.replace(/[、，,]$/,'');
 return Response.json({status:'completed',output:[{content:[{type:'output_text',text}]}],usage:{input_tokens:1300,input_tokens_details:{cached_tokens:1137,cache_write_tokens:0},output_tokens:40,output_tokens_details:{reasoning_tokens:20}}})
};
const batchRun=text=>runRoute({text,model:'auto-jev',clinical:true,hold:true},'/proof',jevEnv);
batchAnswers=batchScores(5);
let heldBatchResult=await batchRun(batchText);
assert.equal(routeCalls.length,1);assert.equal(heldBatchResult.text,batchText);assert.equal(heldBatchResult.route,'fast-pass');assert.equal(heldBatchResult.batch.judgeCalls,1);assert.equal(heldBatchResult.batch.solGroups.length,0);
const state=JSON.parse(routeCalls[0].body.state);
assert.deepEqual(state.segments.map(x=>x.text),batchParts);assert.equal(state.segments.map(x=>x.text).join(''),batchText);
assert.equal(Object.keys(routeCalls[0].body.questions).length,10);assert.equal(Object.keys(state.rubric).length,2);
assert(!JSON.stringify(routeCalls[0].body.questions).includes(batchParts[0]));assert.match(routeCalls[0].body.questions.natural_2.instructions,/rubric.natural.*id 2/);
batchAnswers=batchScores(5,[2,4]);heldBatchResult=await batchRun(batchText);
assert.equal(routeCalls.length,3);assert.equal(routeCalls.filter(x=>x.url.endsWith('/systemone')).length,1);
assert.deepEqual(heldBatchResult.batch.solGroups,[{from:2,to:2,corrected:'心エコーで評価した。'},{from:4,to:4,corrected:'完全房室ブロックを認めた。'}]);assert.deepEqual(heldBatchResult.batch.segments.map(x=>x.raw),batchParts);assert.deepEqual(heldBatchResult.batch.segments.map(x=>x.status),['passed','uncertain','passed','uncertain','passed']);
const calls=routeCalls.slice(1).map(x=>JSON.parse(x.body.input[1].content[0].text));
assert.deepEqual(calls.map(x=>x.target),[batchParts[1],batchParts[3]]);assert.equal(calls[0].reference,batchParts[0]);assert(calls[0].following.startsWith(batchParts[2]));assert.equal(heldBatchResult.text,batchText.replace('新エコー','心エコー').replace('安全帽子ブロック','完全房室ブロック'));
assert(routeCalls.slice(1).every(x=>JSON.stringify(x.body.input[0])===JSON.stringify(fixedPrefix)&&x.body.store===false));
assert.equal(heldBatchResult.usage.inputTokens,2600);assert.equal(heldBatchResult.usage.cachedTokens,2274);assert.equal(heldBatchResult.usage.outputTokens,80);assert.equal(heldBatchResult.judgeUsage.inputTokens,900);assert(heldBatchResult.costComplete);
assert(Math.abs(heldBatchResult.cost-(900*.042+2*(163*2+1137*.1+40*10))/1e6)<1e-12);
assert.equal(heldBatchResult.costBreakdown.judge,900*.042/1e6);assert(Math.abs(heldBatchResult.costBreakdown.proof-2*(163*2+1137*.1+40*10)/1e6)<1e-12);assert(heldBatchResult.costBreakdown.judgeComplete&&heldBatchResult.costBreakdown.proofComplete);
batchAnswers=batchScores(5,[2,3]);heldBatchResult=await batchRun(batchText);assert.equal(routeCalls.length,2);assert.deepEqual(heldBatchResult.batch.solGroups,[{from:2,to:3,corrected:'心エコーで評価した。胸痛は認めません。'}]);assert.equal(JSON.parse(routeCalls[1].body.input[1].content[0].text).target,batchParts[1]+batchParts[2]);
batchAnswers=batchScores(5);delete batchAnswers.suspect_2;heldBatchResult=await batchRun(batchText);assert.equal(routeCalls.length,2);assert.equal(heldBatchResult.batch.segments[1].status,'unavailable');assert.equal(heldBatchResult.judgeFailure,'answer_format');
batchHTTP=503;heldBatchResult=await batchRun(batchText);assert.equal(routeCalls.length,2);assert.equal(heldBatchResult.judgeStatus,'unavailable');assert.equal(routeCalls[1].body.input[1].content[0].text,batchText);assert.equal(heldBatchResult.batch.solGroups.length,1);batchHTTP=0;
batchAnswers=batchScores(2);heldBatchResult=await batchRun('平素より大変お世話になっております。えーと、経過をご報告します。');assert.equal(routeCalls.length,2);assert.equal(Object.keys(routeCalls[0].body.questions).length,2);assert.equal(heldBatchResult.batch.segments[1].status,'skipped');
batchAnswers=batchScores(5,[2]);batchSolError=true;heldBatchResult=await batchRun(batchText);assert.match(heldBatchResult.error,/原文を保持/);assert.equal(routeCalls.length,2);assert(heldBatchResult.cost>0);batchSolError=false;
const longer=('心エコーで左室駆出率35%を認めた。').repeat(40);batchAnswers=batchScores(12);heldBatchResult=await batchRun(longer);assert.equal(routeCalls.length,1);assert.equal(heldBatchResult.text,longer);assert(heldBatchResult.batch.segments.length<=12);assert.equal(JSON.parse(routeCalls[0].body.state).segments.map(x=>x.text).join(''),longer);
const nominal='両側胸水貯留あり、量足強水中流あり、利尿薬を開始した。';batchAnswers=batchScores(3,[2]);batchStripComma=true;heldBatchResult=await batchRun(nominal);batchStripComma=false;
assert.deepEqual(JSON.parse(routeCalls[0].body.state).segments.map(x=>x.text),['両側胸水貯留あり、','量足強水中流あり、','利尿薬を開始した。']);assert.equal(heldBatchResult.text,'両側胸水貯留あり、両側胸水貯留あり、利尿薬を開始した。');
batchAnswers=batchScores(3);heldBatchResult=await batchRun('既往歴：心房細動、高血圧、脂質異常症、2型糖尿病。胸痛あり、利尿薬を開始した。');
assert.deepEqual(JSON.parse(routeCalls[0].body.state).segments.map(x=>x.text),['既往歴：心房細動、高血圧、脂質異常症、2型糖尿病。','胸痛あり、','利尿薬を開始した。']);
heldBatchResult=await batchRun('あ'.repeat(1801));assert.equal(routeCalls.length,0);assert.match(heldBatchResult.error,/1800/);
console.log('Held shared-state batch: one Jev call, exact pass-through, selective/adjacent Sol, stable prefix, model/score failure fallback, no paid retries, aggregate cost and bounded length passed.');
}
globalThis.fetch=savedFetch;
console.log('Jev: separately scoped key, selected-only transfer, exact raw pass, conservative fallback, billing errors, no-key guard and provider-specific trial thresholds passed.');
console.log('Sol + Decisions: strict probability gate, exact raw preservation, ambiguity and error fallback, numeric bypass, referral/manual control and cost checks passed.');
await worker.fetch(req('/proof',{text:'ABC',model:'arbitrary-model'}),env);assert.equal(upstream.b.model,'gpt-5.4-mini');
assert.equal((await (await worker.fetch(req('/token',{terms:'LAD、PCI',delay:'medium'}),env)).json()).value,'fake-ephemeral');
assert.match(upstream.b.session.audio.input.transcription.prompt,/体言止め/);assert.match(upstream.b.session.audio.input.transcription.prompt,/体言止め.*句点なし.*通常文.*句点あり/);assert.deepEqual(upstream.b.session.audio.input.transcription.keywords,['LAD','PCI']);assert.equal(upstream.b.session.audio.input.turn_detection,null);
const sharedTranscriptionPrompt=upstream.b.session.audio.input.transcription.prompt;
for(const term of ['循環器内科','カルテ・紹介状・返書','異なる医学的情報の言い直しは両方残す','聞こえない語は推測・補完しない','発話にない語を挿入しない','英字で話された場合だけ英字'])assert(sharedTranscriptionPrompt.includes(term),term);
for(const term of ['平素より大変お世話になっております','12誘導心電図','胸部絞扼感','完全房室ブロック','一時的体外式ペースメーカー','リードレスペースメーカー','不安定狭心症'])assert(!sharedTranscriptionPrompt.includes(term),term);
assert(!sharedTranscriptionPrompt.includes('模擬口述'));assert(sharedTranscriptionPrompt.length<400);
await worker.fetch(req('/token',{terms:'LAD、PCI、LAD\r\n<無効>\nCAG、PCI',delay:'low'}),env);
assert.deepEqual(upstream.b.session.audio.input.transcription.keywords,['LAD','PCI','CAG']);
assert.equal(upstream.b.session.audio.input.transcription.prompt,sharedTranscriptionPrompt);
await worker.fetch(req('/token',{terms:'完全房室ブロック、平素より大変お世話になっております',delay:'low'}),env);
assert.deepEqual(upstream.b.session.audio.input.transcription.keywords,['完全房室ブロック','平素より大変お世話になっております']);

await worker.fetch(req('/token',{terms:'',delay:'low'}),env);
assert(!('keywords' in upstream.b.session.audio.input.transcription));

const client=html.split('<script>')[1].split('</script>')[0],packets=new Function(client.slice(client.indexOf('function packets'),client.indexOf('function bleDown'))+';return packets')();
const [h,...chunks]=packets('CAG 施行\n胸痛なし');assert.equal(chunks.pop()[0],3);const bytes=Buffer.from(chunks.flatMap(x=>x.slice(1)));assert.equal(bytes.toString('utf16le'),'CAG 施行\n胸痛なし');assert.equal(bytes.length/2,h[1]);assert.throws(()=>packets('😀'));
console.log('Auth, server API contract, client JS and BLE protocol checks passed.');

const makeNativeScheduler=new Function(client.slice(client.indexOf('function proofChunk'),client.indexOf('let nativeResult'))+';return makeNativeScheduler')();
let raw='',calls=[],published=[],jobs=new Map(),jid=0;
const fail=[],states=[];
const scheduler=makeNativeScheduler({read:()=>raw,run:(v,context)=>new Promise(resolve=>calls.push({v,context,resolve})),publish:(r,v,complete,final,fixedLength,warnings)=>published.push({r,v,complete,final,warnings}),state:v=>states.push(v),fail:e=>fail.push(e),schedule:(f,ms)=>{assert.equal(ms,700);jobs.set(++jid,f);return jid},cancel:id=>jobs.delete(id)});
const tick=()=>{let f=[...jobs.values()];jobs.clear();for(let a of f)a()};
const finish=async(value)=>{calls.at(-1).resolve(value);await new Promise(r=>setImmediate(r))};
const latest=()=>published.at(-1);
scheduler.change();tick();assert.equal(calls.length,0);
scheduler.start();tick();assert.equal(calls.length,0);
raw='心房細動を認む。';scheduler.change();tick();assert.equal(calls[0].v,raw);
raw+='共通はない。';scheduler.change();tick();assert.equal(calls.length,1);
await finish('心房細動を認める。');assert.equal(latest().v,'心房細動を認める。');assert.equal(latest().complete,false);
assert.equal(calls.length,2);assert.equal(calls[1].v,'共通はない。');assert.equal(calls[1].context,'心房細動を認める。');
await finish('胸痛はない。');assert.equal(latest().v,'心房細動を認める。胸痛はない。');assert(latest().complete);
raw+='下腿';scheduler.change();tick();assert.equal(calls.at(-1).v,'下腿');
raw+='浮腫なし。';scheduler.change();tick();await finish('古い結果');assert(!latest().v.includes('古い結果'));assert.equal(calls.at(-1).v,'下腿浮腫なし。');
await finish('下腿浮腫なし。');assert(latest().complete);assert(latest().v.endsWith('下腿浮腫なし。'));
raw+=' ';scheduler.change();tick();assert(latest().complete);assert.equal(calls.length,4);
scheduler.edit(latest().v.replace('認める','認めた'));raw+='体重 60kg。';scheduler.change();tick();assert.equal(calls.at(-1).v,'体重 60kg。');await finish('体重 60kg。');assert(latest().v.includes('認めた'));
raw='心拍';scheduler.change();tick();assert.equal(calls.at(-1).v,'心拍');scheduler.stop();await finish('心拍数');assert(!latest().complete);
raw='';scheduler.reset();scheduler.start();tick();const n=calls.length;assert.equal(latest().v,'');
scheduler.composition(true);raw='心電図。';scheduler.change();tick();assert.equal(calls.length,n);scheduler.composition(false);tick();assert.equal(calls.length,n+1);await finish('心電図。');assert(latest().complete);
await worker.fetch(req('/proof',{text:'共通なし。',context:'心房細動あり。',model:'gpt-5.4'}),env);
assert.deepEqual(JSON.parse(upstream.b.input),{reference:'心房細動あり。',target:'共通なし。'});
assert.match(upstream.b.instructions,/referenceの文章・数値・事実をtargetに補わない/);
console.log('Incremental append, prefix preservation, context, stale result, edits, composition, blank and stop checks passed.');

const numericReview=new Function(client.slice(client.indexOf('function japaneseNumber'),client.indexOf('async function proof'))+';return numericReview')();
for(const [a,b] of [
 ['三日間、二泊','3日間、2泊'],
 ['TIMI III、NYHA Ⅲ','TIMI 3、NYHA 3'],
 ['TIMI Ⅲの血流','TIMI3の血流'],
 ['2対1房室ブロック','2:1房室ブロック'],
 ['二対一房室ブロック','2:1房室ブロック'],
 ['左室駆出率３５％、血圧１２０／８０','左室駆出率35%、血圧120/80'],
 ['4.50 Wood単位、1,000mL','4.5 Wood単位、1000mL'],
 ['三尖弁逆流、一過性の胸痛','三尖弁逆流、一過性の胸痛'],
 ['四点五mm','4.5mm']
])assert.equal(numericReview(a,b),null,a+' => '+b);
for(const [a,b] of [
 ['99%狭窄','95%狭窄'],['血圧120/80','血圧120/85'],
 ['TIMI III','TIMI II'],['三日間','四日間'],
 ['-3mm','3mm'],['2:1','1:2'],['0.5mg','5mg'],['血圧120','血圧'],
 ['胸痛なし','胸痛なし、心拍60']
])assert(numericReview(a,b),a+' => '+b);
raw='左室駆出率35%。';scheduler.change();tick();
const warning=numericReview(raw,'左室駆出率53%。');
await finish({text:'左室駆出率53%。',warning});
assert.equal(latest().v,'左室駆出率53%。');assert.deepEqual(latest().warnings,[warning]);assert(latest().complete);
raw+='胸痛なし。';scheduler.change();tick();assert.equal(calls.at(-1).context,'左室駆出率35%。');
await finish({text:'胸痛なし。',warning:null});assert.deepEqual(latest().warnings,[warning]);
scheduler.edit('左室駆出率35%。胸痛なし。');assert.deepEqual(latest().warnings,[warning]);
scheduler.acknowledge();assert.equal(latest().warnings.length,0);assert.equal(latest().v,'左室駆出率35%。胸痛なし。');
raw='左室駆出率45%。';scheduler.change();tick();await finish({text:'左室駆出率54%。',warning:numericReview(raw,'左室駆出率54%。')});
assert.equal(latest().warnings.length,1);
raw='';scheduler.reset();assert.equal(latest().warnings.length,0);
console.log('Numeric notation equivalence, true value changes, candidate retention and review state checks passed.');

const autoPackets=new Function(client.slice(client.indexOf('function packets'),client.indexOf('function freshId'))+';return automaticPackets')();
const autoText='心不全、LVEF 35%。\n'+'心'.repeat(175);
const autoFrame=autoPackets(autoText,123459);
assert(autoFrame.frames.length>1);
for(const [i,f] of autoFrame.frames.entries()){
 const parts=f.split('|');assert.equal(parts[0],'AT2');assert.equal(parts[1],'123459');assert.equal(Number(parts[2]),i+1);assert.equal(Number(parts[3]),autoFrame.frames.length);assert.equal(parts[5],'END');assert(parts[4].length<=120);
}
assert.equal(Buffer.from(autoFrame.frames.map(f=>f.split('|')[4]).join(''),'base64').toString('utf8'),autoText);
assert.equal(autoFrame.count,autoText.length);assert.throws(()=>autoPackets('😀',123459));
const transferCode=client.slice(client.indexOf('async function sendTransfer('),client.indexOf("$('send').onclick=()=>"));
const splitter=new Function(client.slice(client.indexOf('function splitTransfer('),client.indexOf('function packets('))+';return splitTransfer')();
const deviceText=new Function(client.slice(client.indexOf('function deviceText('),client.indexOf('function splitTransfer('))+';return deviceText')();
assert.equal(deviceText('フロセミド40 mg×2、EF 35−40%、5〜10',"D"),'フロセミド40 mgx2、EF 35-40%、5～10');
assert.equal(deviceText('40 mg×2 ±1 37.5°C 2µg',"H"),'40 mg×2 ±1 37.5℃ 2μg');assert.equal(deviceText('ラーメン−',"D"),'ラーメン-');
async function simulate(statuses,{clear=true,changed=false,text='心不全',cancelAfter=0,metricSamples=[]}={}){
 let list=[],history=[],cleared=false,paused='',speedBusy=false;
 const field={value:text}, el={hint:{textContent:''},cancelSend:{},measure:{textContent:''}};
 let tick=0;
 const fn=new Function('deps',`
  let {field,el,history,list,speedBusy,changed,statuses,splitTransfer,automaticPackets,cancelAfter,metricSamples,deviceText}=deps;const settings={encoding:'D'};let deviceBuild=1008;
  let rx={},ack={readValue:async()=>new DataView(Uint8Array.of(0).buffer)},shortRx={},shortAck={},otaBusy=false,writing=false,autoEligible=true,lineSupported=true,encodingReady=true,metricChar=metricSamples.length?{}:null,metricReadInFlight=null,encodingReadInFlight=null,stopAfterBlock=false;
  const stopMetricWatch=()=>{},readMetric=async()=>metricSamples.shift()||null,showNewMetric=()=>false,watchManual=()=>{},displayMetric=m=>{deps.metric=m};
  const $=s=>el[s],update=()=>{},message=()=>{},pauseAuto=s=>{deps.paused=s};
  let nextId=123459,completed=0;const freshId=()=>nextId++;
  const readString=async()=>{const status=statuses.shift();if(!status)throw Error('no response');if(status.startsWith('HID_DONE')){if(changed)field.value+='次';if(++completed===cancelAfter)el.cancelSend.onclick()}return status};
  const writeString=async(c,v)=>list.push(v);
  const clearDraft=()=>{deps.cleared=true;field.value=''};
  const addHistory=(text,automatic)=>history.push({text,automatic});
  let clock=0;const performance={now:()=>clock+=200},sleep=async()=>{};
  ${transferCode};return sendTransfer;` )({field,el,history,list,speedBusy,changed,statuses,splitTransfer:splitter,automaticPackets:autoPackets,deviceText,cancelAfter,metricSamples,set metric(v){el.metric=v}, get cleared(){return cleared},set cleared(v){cleared=v},get paused(){return paused},set paused(v){paused=v}});
 const ok=await fn(text,true,{clear});
 return {ok,cleared,paused,history,list,field,metric:el.metric,hint:el.hint.textContent};
}
let v=await simulate(['AUTO_READY|123459|3','HID_DONE|123459|3']);assert(v.ok&&v.cleared&&v.history.length===1&&v.list.length===1);
v=await simulate(['NO_USB|123459|0']);assert(!v.ok&&!v.cleared&&!v.history.length&&v.field.value==='心不全');
v=await simulate(['AUTO_READY|123459|3','HID_STOP|123459|1']);assert(!v.ok&&!v.cleared&&!v.history.length);
v=await simulate(['HID_DONE|123459|3'],{clear:false});assert(v.ok&&!v.cleared&&v.history.length===1);
v=await simulate(['HID_DONE|123459|3'],{changed:true});assert(v.ok&&!v.cleared&&v.paused&&v.field.value==='心不全次');
console.log('AT2 multi-frame, completion-only history/clear, error preservation and history resend checks passed.');

const newlinePayload=packets('心不全\r\n胸痛なし\r末尾\n\nLVEF35%\t確認');
assert.equal(Buffer.from(newlinePayload.slice(1,-1).flatMap(x=>x.slice(1))).toString('utf16le'),'心不全\n胸痛なし\n末尾\n\nLVEF35% 確認');
const newlineAuto=autoPackets('心不全\r\n胸痛なし\n\nLVEF35%',123459);
assert.equal(Buffer.from(newlineAuto.frames.map(f=>f.split('|')[4]).join(''),'base64').toString('utf8'),'心不全\n胸痛なし\n\nLVEF35%');
assert.throws(()=>packets('\n\n'));
assert.equal(Buffer.from(autoPackets('\n',123459).frames.map(f=>f.split('|')[4]).join(''),'base64').toString('utf8'),'\n');assert.deepEqual(splitter('\r\n\n').blocks,['\n\n']);assert.throws(()=>splitter(' '));
console.log('CRLF/CR/LF preservation, consecutive linebreaks, tabs to spaces and whitespace-only rejection passed.');

const metrics=new Function('el', "const $=()=>el;"+client.slice(client.indexOf('function parseMetric('),client.indexOf('function watchManual('))+";return {parseMetric,displayMetric,showNewMetric}")({});
const initial=metrics.parseMetric('METRIC|0|0|0|0|0|IDLE');
const reading=metrics.parseMetric('METRIC|12|2|48|48|2400|DONE');
assert.deepEqual(reading,{seq:12,speed:2,attempted:48,total:48,ms:2400,result:'DONE'});
assert.equal(metrics.parseMetric('METRIC|12|4|48|48|2400|DONE'),null);
assert.equal(metrics.parseMetric('METRIC|12|2|49|48|2400|DONE'),null);
assert.equal(metrics.parseMetric('METRIC|12|2|47|48|2400|DONE'),null);
assert.equal(metrics.showNewMetric(reading,reading,48),false);
assert.equal(metrics.showNewMetric(reading,initial,47),false);
assert.equal(metrics.showNewMetric(reading,initial,48),true);
assert.equal(metrics.parseMetric('METRIC|13|3|0|48|0|NO_USB').result,'NO_USB');
console.log('Device metrics parsing, actual mode, and stale/mismatched report rejection passed.');

// Defaults are migrated once; subsequent explicit choices are retained.
const settingsSource=client.slice(client.indexOf('const PROOF_MODELS='),client.indexOf('let enabled='));
const restoreSource=client.slice(client.indexOf("try{const saved=JSON.parse(localStorage.getItem('atom-settings')"),client.indexOf('function message('));
const restore=new Function('localStorage',settingsSource+restoreSource+';return settings');
const storage=initial=>({value:JSON.stringify(initial),costs:new Map(),getItem(key){return key==='atom-personal-server-v1'?workerURL:key==='atom-settings'?this.value:this.costs.get(key)??null},setItem(key,value){if(key==='atom-settings')this.value=value;else if(key.startsWith('cost-'))this.costs.set(key,value)}});
let prefs=storage({speed:0,terms:'PCI',nativeVersion:1});
assert.equal(restore(prefs).speed,3);assert.equal(restore(prefs).terms,'PCI');
assert.equal(restore(storage({speed:1,speedDefaultVersion:1})).speed,1);
assert.equal(restore(storage({})).speed,3);
const standardHints=restore(storage({})).terms;
for(const term of ['平素より大変お世話になっております','12誘導心電図','胸部絞扼感','完全房室ブロック','一時的体外式ペースメーカー','リードレスペースメーカー'])assert(standardHints.split('、').includes(term),term);
assert(standardHints.length<=500&&standardHints.split('、').length<=40);
const oldHints='胸水貯留、下腿浮腫、左室駆出率、びまん性壁運動低下、労作時胸痛、冠動脈造影、CAG、LAD、PCI、LVEF';
const migratedHints=storage({terms:oldHints,termsDefaultVersion:0,nativeVersion:1,speedDefaultVersion:1});assert.equal(restore(migratedHints).terms,standardHints);assert.equal(JSON.parse(migratedHints.value).termsDefaultVersion,1);
assert.equal(restore(storage({terms:oldHints,termsDefaultVersion:1})).terms,oldHints);assert.equal(restore(storage({terms:''})).terms,'');assert.equal(restore(storage({terms:'心筋生検'})).terms,'心筋生検');

for(const proofModel of ['gpt-6.2-sol','auto','auto-jev'])assert.equal(restore(storage({proofModel,nativeVersion:1,speedDefaultVersion:1})).proofModel,proofModel);
const sendClick=client.slice(client.indexOf("$('send').onclick=()=>"),client.indexOf("document.addEventListener('visibilitychange'"));
for(const autoMode of [false,true]){
 let calls=[];const btn={disabled:false};
 new Function('$','sendTransfer','currentOutput','autoMode',sendClick)(()=>btn,(...args)=>calls.push(args),()=>'心不全',autoMode);
 btn.onclick();assert.deepEqual(calls,[['心不全',true,{clear:true}]]);
 btn.disabled=true;btn.onclick();assert.equal(calls.length,1);
}
assert.ok(client.includes('sendTransfer(item.text,true,{clear:false})'));
console.log('Fastest default, one-time migration, immediate manual send and history resend checks passed.');

// Text send has only explicit manual proofreading, including after an edit.
assert.ok(html.indexOf('id="speed"')>html.indexOf('<dialog id="settings"'));
assert.ok(!html.includes('id="auto"'));
assert.ok(!html.includes('自動AI校閲あり'));assert.ok(!html.includes('id="fieldTitle"'));assert.ok(!html.includes('iPhone音声入力'));assert.ok(!html.includes('id="source"'));assert.match(html,/id="workflowLive"[^>]*>音声入力<\/button>/);assert.match(html,/id="workflowSummary"[^>]*>テキスト送信<\/button>/);
const proofModes=new Function('makeNativeScheduler', 'run', 'schedule', 'cancel', `
 const settings={source:'native',care:false},field={value:'胸水中流'},corrected={value:''};
 let enabled=true,writing=false,composing=false;
 const $=id=>corrected,update=()=>{},saveSettings=()=>{},isNative=()=>settings.source==='native',mode=c=>settings.care=c;
 ${client.slice(client.indexOf('let nativeWarnings='),client.indexOf('function renderNumberReview('))}
 ${client.slice(client.indexOf('let nativeResult='),client.indexOf('const scheduler=makeNativeScheduler('))}
 const scheduler=makeNativeScheduler({read:()=>field.value,run,publish:(raw,text,complete,final,fixedLength,warnings)=>{nativeResult=complete?{raw}:null;corrected.value=text;nativeWarnings=warnings},state:()=>{},fail:()=>{},schedule,cancel});
 return {settings,field,scheduler,runManualNative,cancelManualProof,currentOutput,syncProofMode,activeWarnings};
`);
let modeJobs=new Map(),modeId=0,modeCalls=[];
const modes=proofModes(makeNativeScheduler,raw=>{modeCalls.push(raw);return Promise.resolve({text:'胸水貯留'})},f=>{modeJobs.set(++modeId,f);return modeId},id=>modeJobs.delete(id));
modes.syncProofMode();assert.equal(modes.scheduler.active,false);assert.equal(modes.currentOutput(),'胸水中流');assert.equal(modeCalls.length,0);
modes.runManualNative();assert.equal(modes.settings.care,false);assert.equal(modes.scheduler.active,false);assert.equal(modes.currentOutput(),'');
await new Promise(r=>setImmediate(r));assert.equal(modes.currentOutput(),'胸水貯留');assert.equal(modeCalls.length,1);
modes.field.value='下腿浮腫';modes.cancelManualProof();modes.scheduler.change();assert.equal(modes.currentOutput(),'下腿浮腫');assert.equal(modeJobs.size,0);
modes.runManualNative();await new Promise(r=>setImmediate(r));assert.equal(modeCalls.length,2);assert.equal(modes.scheduler.active,false);
modes.field.value='胸痛なし';modes.cancelManualProof();modes.scheduler.change();modes.syncProofMode();assert.equal(modes.currentOutput(),'胸痛なし');assert.equal(modeCalls.length,2);assert.equal(modeJobs.size,0);
console.log('Text send uses explicit manual proofreading only; edits restore raw output without scheduling API calls.');

// Long-form transfer preserves all text, including leading/trailing spaces and newlines.
const longText='心不全。\r\n'+('経過観察。\n'.repeat(115))+'\t退院。\n';
const divided=splitter(longText);
assert.equal(divided.blocks[0].length,300);assert.equal(divided.blocks.join(''),longText.replace(/\r\n?/g,'\n').replace(/\t/g,' '));
assert.ok(divided.blocks.length>2&&divided.blocks.every(x=>x.length<=300&&x.trim()));
assert.equal(splitter('A'+' '.repeat(500)+'B').blocks.join(''),'A'+' '.repeat(500)+'B');
assert.throws(()=>splitter('A'+' '.repeat(600)+'B'));
assert.throws(()=>splitter('心'.repeat(400)+'😀'));
const longStatuses=divided.blocks.map((b,i)=>'HID_DONE|'+(123459+i)+'|'+b.length);
let combined=await simulate([...longStatuses],{text:longText});
assert.ok(combined.ok&&combined.cleared&&combined.history.length===1);
const rebuilt=divided.blocks.map((b,i)=>Buffer.from(combined.list.filter(f=>f.split('|')[1]===String(123459+i)).map(f=>f.split('|')[4]).join(''),'base64').toString('utf8')).join('');
assert.equal(rebuilt,divided.normalized);
let interrupted=await simulate([longStatuses[0],'HID_STOP|123460|2'],{text:longText});
assert.ok(!interrupted.ok&&!interrupted.cleared&&!interrupted.history.length);assert.equal(interrupted.field.value,longText);assert.match(interrupted.paused,/処理完了/);assert.equal(new Set(interrupted.list.map(f=>f.split('|')[1])).size,2);
let cancelled=await simulate([...longStatuses],{text:longText,cancelAfter:1});
assert.ok(!cancelled.ok&&!cancelled.cleared&&!cancelled.history.length);assert.equal(new Set(cancelled.list.map(f=>f.split('|')[1])).size,1);
assert.match(cancelled.paused,/送信を中止/);
let invalid=await simulate([],{text:'心'.repeat(400)+'😀'});assert.ok(!invalid.ok&&!invalid.list.length&&!invalid.cleared);
const metricSamples=divided.blocks.flatMap((b,i)=>[{seq:i*2,speed:3,attempted:0,total:0,ms:0,result:'IDLE'},{seq:i*2+1,speed:3,attempted:b.length,total:b.length,ms:b.length*20,result:'DONE'}]);
combined=await simulate([...longStatuses],{text:longText,metricSamples});assert.ok(combined.ok);assert.equal(combined.metric.attempted,divided.normalized.length);assert.equal(combined.metric.ms,divided.normalized.length*20);assert.equal(combined.metric.speed,3);
console.log('Long documents: exact chunks, unique IDs, sequential acknowledgement, full completion, cancellation, partial failure and aggregate timing passed.');

// Long proofreading requests remain within the server's individual 600-character limit.
const longProofCalls=[];
const testProofDoc=new Function('proof','numericReview',client.slice(client.indexOf('function proofChunk('),client.indexOf('function makeNativeScheduler('))+client.slice(client.indexOf('async function proofDocument('),client.indexOf("$('proof').onclick=async()=>"))+';return proofDocument')(async (raw,context)=>{longProofCalls.push({raw,context});return {text:raw.trim(),warning:null}},()=>null);
const proofInput='検査結果。\n'.repeat(150);
const proofOutput=await testProofDoc(proofInput);
assert.equal(proofOutput.text,proofInput);assert.ok(longProofCalls.length>1);assert.ok(longProofCalls.every(c=>c.raw.length<=600));
await assert.rejects(testProofDoc('心'.repeat(601)),/句読点/);
console.log('Long document proof requests preserve boundaries within the per-call limit.');

// Mobile viewport shell and single send-action group.
const sendPanel=html.slice(html.indexOf('<footer class="send-panel">'),html.indexOf('</footer>'));
assert.ok(sendPanel.includes('id="autoSend"')&&sendPanel.includes('id="send"')&&!sendPanel.includes('id="openHistory"'));
const editorMarkup=html.slice(html.indexOf('<section class="card" id="editor">'),html.indexOf('<footer class="send-panel">'));
assert.ok(editorMarkup.indexOf('class="tools"')<editorMarkup.indexOf('id="field"'));
assert(!editorMarkup.includes('id="proof"'));
assert.ok(editorMarkup.includes('id="openHistory"'),'history button overlays the editor corner');
assert.ok(editorMarkup.indexOf('id="copy"')<editorMarkup.indexOf('id="paste"'),'paste sits next to copy');
assert.ok(sendPanel.indexOf('id="pasteSend"')<sendPanel.indexOf('id="send"'),'paste-and-send sits left of send');
{const ps=html.slice(html.indexOf("$('pasteSend').onclick"),html.indexOf("$('pasteSend').onclick")+1600);for(const re of [/hadText\?/,/text\.length>3000/,/u\{10000\}/,/nativeProofSelected\(\)\?/,/activeWarnings\(\)\.length\?/,/sendTransfer\(out,true,\{clear:true\}\)/])assert.match(ps,re);}
{const pc=html.slice(html.indexOf("$('paste').onclick"),html.indexOf("$('paste').onclick")+900);assert.match(pc,/clipboard\.readText/);assert.match(pc,/クリップボードが空です/);assert.match(pc,/text\.length>3000/);}
assert.ok(sendPanel.indexOf('id="proof"')<sendPanel.indexOf('id="referral"')&&sendPanel.indexOf('id="referral"')<sendPanel.indexOf('id="send"'));
assert.match(html,/\.document-actions\{display:grid;grid-template-columns:minmax\(0,1fr\) minmax\(0,1fr\);gap:8px;flex-shrink:0;padding:0;border:0\}/);
assert.match(html,/\.send-actions\{display:grid;grid-template-columns:minmax\(0,1fr\);gap:8px\}/);
assert.match(sendPanel,/>PC送信<\/button>/);
assert.ok(html.indexOf('<dialog id="history"')>html.indexOf('</main>'));
assert.equal((html.match(/id="autoSend"/g)||[]).length,1);
assert.equal((html.match(/id="historyList"/g)||[]).length,1);
assert.ok(client.includes("window.visualViewport?.addEventListener('resize',fitViewport)"));
assert.ok(client.includes("$('history').close();sendTransfer(item.text,true,{clear:false})"));
console.log('Mobile layout structure, viewport adaptation and history resend location passed.');

// Simulate the iPhone visual viewport collapsing to the very small area in
// the screenshot; only the focused editor is retained in keyboard mode.
const viewportSource=client.slice(client.indexOf('let viewportRestHeight='),client.indexOf('fitViewport();\nwindow.addEventListener'));
const classes=new Set(),styles=new Map(),rawField={},correctedField={},focusTitle={};
const viewportApp={classList:{toggle(k,v){v?classes.add(k):classes.delete(k)}},style:{setProperty(k,v){styles.set(k,v)}}};
const viewportDoc={activeElement:null,querySelector:()=>viewportApp};
const viewportWindow={visualViewport:{height:745,width:402,offsetTop:0}};
const viewportFit=new Function('document','window','$','field',viewportSource+';return fitViewport')(viewportDoc,viewportWindow,id=>id==='corrected'?correctedField:focusTitle,rawField);
viewportFit();assert.ok(!classes.has('keyboard-edit'));
viewportDoc.activeElement=rawField;viewportFit();assert.ok(classes.has('editing-raw'));
viewportWindow.visualViewport.height=212;viewportFit();assert.ok(classes.has('keyboard-edit')&&classes.has('keyboard-tight'));assert.equal(styles.get('--viewport-height'),'212px');
viewportDoc.activeElement=correctedField;viewportFit();assert.ok(classes.has('editing-corrected')&&!classes.has('editing-raw'));
viewportWindow.visualViewport.height=745;viewportFit();assert.ok(!classes.has('keyboard-edit')); // keyboard dismissed without blur
viewportDoc.activeElement=null;viewportFit();assert.ok(!classes.has('keyboard-edit'));
assert.ok(html.includes('.keyboard-edit .send-panel{order:-1'));
assert.ok(html.includes('id="editDone"')&&html.includes('id="keyboardWarning"'));
console.log('iPhone keyboard focus layout: initial focus, 212px viewport, raw/corrected switch and keyboard dismissal passed.');

// Encoding capability negotiation, confirmed changes, and failed confirmation.
const encodingCode=client.slice(client.indexOf('async function detectCaps()'),client.indexOf('async function applySpeed('));
function encodingMock(responses,initial='D',hasModeChar=false){
 const deps={responses:[...responses],writes:[],messages:[],setting:initial,element:{value:initial},hasModeChar};
 const api=new Function('deps',`
 let settings={encoding:deps.setting},lineSupported=false,hexSupported=false,buttonEncodingSupported=false,macEncodingSupported=false,encodingReady=false,speedBusy=false,otaBusy=false,writing=false,shortRx={},shortAck={},metricReadInFlight=null,encodingChar=deps.hasModeChar?{}:null,encodingReadInFlight=null,encodingWatchToken=0,encodingWatchTimer=null;
 const ack={readValue:async()=>new DataView(Uint8Array.of(0).buffer)};
 const $=()=>deps.element,update=()=>{},saveSettings=()=>{},message=s=>deps.messages.push(s),pauseAuto=message;
 const readString=async()=>deps.responses.shift(),writeString=async(c,v)=>deps.writes.push(v);
 ${encodingCode}
 return {detectCaps,applyEncoding,syncDeviceEncoding,state:()=>({lineSupported,hexSupported,macEncodingSupported,encodingReady,encoding:settings.encoding})};`)(deps);
 return {api,deps};
}
let hexTest=encodingMock(['IDLE','CAPS|LF|4|HEX','CAPS|LF|4|HEX','ENC|H','CAPS|LF|4|HEX','ENC|D']);
await hexTest.api.detectCaps();assert.deepEqual(hexTest.api.state(),{lineSupported:true,hexSupported:true,macEncodingSupported:false,encodingReady:false,encoding:'D'});
assert(await hexTest.api.applyEncoding('H'));assert.equal(hexTest.api.state().encoding,'H');assert(hexTest.api.state().encodingReady);
assert(await hexTest.api.applyEncoding('D'));assert.equal(hexTest.api.state().encoding,'D');
assert.deepEqual(hexTest.deps.writes,['CFG|CAPS','CFG|CAPS','CFG|ENC|H','CFG|CAPS','CFG|ENC|D']);
hexTest=encodingMock(['IDLE','CAPS|LF|4|HEX','CAPS|LF|4|HEX','ENC|D']);
await hexTest.api.detectCaps();assert.equal(await hexTest.api.applyEncoding('H'),false);assert(!hexTest.api.state().encodingReady);
hexTest=encodingMock(['IDLE','CAPS|LF|4'],'H');
await hexTest.api.detectCaps();assert.deepEqual(hexTest.api.state(),{lineSupported:true,hexSupported:false,macEncodingSupported:false,encodingReady:true,encoding:'D'});assert.equal(await hexTest.api.applyEncoding('H'),false);
assert.ok(html.includes('日本語入力方式')&&html.includes('Mac Unicode'));assert.equal(restore(storage({})).encoding,'D');assert.equal(restore(storage({encoding:'H'})).encoding,'H');assert.equal(restore(storage({encoding:'M'})).encoding,'M');
// A fresh connection reads the physical mode, never overwriting it with the saved setting.
let buttonTest=encodingMock(['IDLE','CAPS|LF|4|HEX|BTN','ENC|H','ENC|D','CAPS|LF|4|HEX|BTN','ENC|H','ENC|H'],'D',true);
await buttonTest.api.detectCaps();assert(!buttonTest.api.state().encodingReady);
assert(await buttonTest.api.syncDeviceEncoding());assert.equal(buttonTest.api.state().encoding,'H');
assert.deepEqual(buttonTest.deps.writes,['CFG|CAPS']);
assert(await buttonTest.api.syncDeviceEncoding());assert.equal(buttonTest.api.state().encoding,'D');
assert(await buttonTest.api.applyEncoding('H'));assert.equal(buttonTest.api.state().encoding,'H');
assert.deepEqual(buttonTest.deps.writes,['CFG|CAPS','CFG|CAPS','CFG|ENC|H']);
buttonTest=encodingMock(['IDLE','CAPS|LF|4|HEX|BTN'],'D',false);
await buttonTest.api.detectCaps();assert(!await buttonTest.api.syncDeviceEncoding());assert(!buttonTest.api.state().encodingReady);assert(!await buttonTest.api.applyEncoding('H'));
buttonTest=encodingMock(['IDLE','CAPS|LF|4|HEX|BTN','ENC|D','INVALID'],'D',true);
await buttonTest.api.detectCaps();assert(await buttonTest.api.syncDeviceEncoding());assert(!await buttonTest.api.syncDeviceEncoding());assert(!buttonTest.api.state().encodingReady);
// Three-mode firmware exposes Mac mode and preserves it across reconnects.
let macTest=encodingMock(['IDLE','CAPS|LF|4|ENC3|BTN','ENC|M','CAPS|LF|4|ENC3|BTN','ENC|D','ENC|D'],'D',true);
await macTest.api.detectCaps();assert(macTest.api.state().macEncodingSupported);
assert(await macTest.api.syncDeviceEncoding());assert.equal(macTest.api.state().encoding,'M');
assert(await macTest.api.applyEncoding('D'));assert.equal(macTest.api.state().encoding,'D');
assert.deepEqual(macTest.deps.writes,['CFG|CAPS','CFG|CAPS','CFG|ENC|D']);
assert.equal(await buttonTest.api.applyEncoding('M'),false); // older firmware must reject Mac mode
console.log('Windows decimal/hex and Mac Unicode capability, confirmed switching, failed acknowledgement blocks send, legacy fallback passed.');

// The obsolete speech diagnostic page is no longer linked or served.
assert(!html.includes('speech-check.html'));
assert.equal((await worker.fetch(new Request(site+'/speech-check'),{})).status,403);
console.log('Obsolete speech diagnostic removed.');

// Realtime queue: ordered commit chain, interim-only previews and HID serialization.
const queueSrc=client.slice(client.indexOf('function splitLiveSentences('),client.indexOf('let liveMode='));
const makeLive=new Function(queueSrc+';return makeRealtimeQueue')();
const flushTick=()=>new Promise(r=>setImmediate(r));
function liveMock(armed=true){
 const rows=[],calls=[],warnings=[],gates=[];
 let connected=true;
 const q=makeLive({rows,armed,canSend:()=>connected,send:text=>{calls.push(text);return new Promise(resolve=>gates.push(resolve))},change(){},halt:s=>warnings.push(s)});
 const ack=(id,previous_item_id)=>q.event({type:'input_audio_buffer.committed',item_id:id,previous_item_id});
 const delta=(id,delta,event_id)=>q.event({type:'conversation.item.input_audio_transcription.delta',item_id:id,delta,event_id});
 const final=(id,transcript)=>q.event({type:'conversation.item.input_audio_transcription.completed',item_id:id,transcript});
 return {q,rows,calls,warnings,gates,ack,delta,final,disconnect:()=>{connected=false}}
}
{
// Line breaks: applied after every utterance committed before the press, including one forced by it.
const rows=[],breaks=[];const q=makeLive({rows,armed:false,canSend:()=>true,send:async()=>true,change(){},halt(){},onBreak:m=>breaks.push({m,texts:rows.map(r=>r.text)})});
q.event({type:'input_audio_buffer.committed',item_id:'a',previous_item_id:null});
q.lineBreak('M1',1);assert.equal(breaks.length,0);
q.event({type:'input_audio_buffer.committed',item_id:'b',previous_item_id:'a'});
q.event({type:'conversation.item.input_audio_transcription.completed',item_id:'b',transcript:'胸痛なし'});assert.equal(breaks.length,0);
q.event({type:'conversation.item.input_audio_transcription.completed',item_id:'a',transcript:'既往歴は高血圧'});
assert.deepEqual(breaks,[{m:'M1',texts:['既往歴は高血圧','胸痛なし']}]);
q.lineBreak('M2');assert.equal(breaks.at(-1).m,'M2');
}
let live=liveMock();
live.ack('one',null);live.ack('two','one');
live.delta('one','心不','event1');live.delta('one','心不','event1');assert.equal(live.q.draft(),'心不');assert.equal(live.calls.length,0);
assert(live.final('two','胸痛なし。'));assert.equal(live.calls.length,0); // later final arrived first
assert(live.final('one','心不全。'));assert.deepEqual(live.calls,['心不全。']);
assert.equal(live.q.draft(),'');assert.equal(live.rows.length,2);assert.equal(live.rows[0].state,'sending');assert.equal(live.rows[1].state,'queued');
assert.equal(live.final('one','心不全。'),false);
live.ack('three','two');live.delta('three','次の発話','event3');assert.equal(live.q.draft(),'次の発話');
live.gates.shift()(true);await flushTick();assert.deepEqual(live.calls,['心不全。','胸痛なし。']);
live.final('three','心不全。'); // intentionally repeat identical spoken content
live.gates.shift()(true);await flushTick();assert.deepEqual(live.calls,['心不全。','胸痛なし。','心不全。']);
live.gates.shift()(true);await flushTick();assert(live.rows.every(r=>r.state==='sent'));
live=liveMock();live.ack('b','a');live.final('b','二文目。');live.final('a','一文目。');assert.equal(live.calls.length,0);
live.ack('a',null);assert.deepEqual(live.calls,['一文目。']);live.gates.shift()(true);await flushTick();assert.deepEqual(live.calls,['一文目。','二文目。']);live.gates.shift()(true);await flushTick();
live=liveMock();live.ack('x',null);live.final('x','一文目。次の文。');assert.equal(live.rows.length,2);assert.equal(live.calls.length,1);
live.gates.shift()(false);await flushTick();assert.equal(live.rows[0].state,'unknown');assert.equal(live.rows[1].state,'unsent');assert.equal(live.calls.length,1);assert(!live.q.auto);
live.ack('y','x');live.final('y','後続。');assert.equal(live.rows.at(-1).state,'unsent');assert.equal(live.calls.length,1);
live=liveMock(false);live.ack('x',null);live.final('x','架空の確認文。');assert.equal(live.rows[0].state,'unsent');assert.equal(live.calls.length,0);
live=liveMock();live.ack('a','missing');live.final('a','順序が不明。');live.q.finish();assert.equal(live.rows[0].state,'unverified');assert(!live.q.auto);assert.equal(live.calls.length,0);
live=liveMock();live.ack('a',null);live.final('a','一文目。');live.ack('b','a');live.final('b','二文目。');live.q.disarm();live.gates.shift()(true);await flushTick();assert.equal(live.rows[0].state,'sent');assert.equal(live.rows[1].state,'unsent');assert.equal(live.calls.length,1);
live=liveMock();live.disconnect();live.ack('a',null);live.final('a','未接続。');assert.equal(live.rows[0].state,'unsent');assert.equal(live.calls.length,0);
assert.ok(html.includes('id="workflowLive"')&&html.includes('id="workflowSummary"')&&html.includes('id="liveDraft"')&&html.includes('id="liveList"')&&html.includes('id="liveCommit"'));
assert.ok(client.includes('liveMode?awaiting<4:awaiting===0'));
console.log('Realtime: out-of-order finals and commits, duplicate events, repeated speech, independent drafts, serialized HID, failure/stop/disconnect, no automatic retry and sentence segmentation passed.');

// Whole-page smoke test: verify startup, both workflow screens, and a simulated
// finalized result without using real mic/BLE or network.
function fakeNode(){
 const attrs=new Map(),classes=new Set();
 const el={value:'',textContent:'',hidden:false,disabled:false,readOnly:false,children:[],dataset:{},scrollHeight:0,scrollTop:0,clientHeight:100,clientWidth:300,
 style:{setProperty(){}},classList:{toggle(k,v){if(v)classes.add(k);else classes.delete(k)},add(k){classes.add(k)},remove(k){classes.delete(k)},contains:k=>classes.has(k)},
 setAttribute(k,v){attrs.set(k,v)},getAttribute:k=>attrs.get(k),addEventListener(){},querySelectorAll(){return []},appendChild(n){this.children.push(n);n.parent=this;return n},append(...nodes){for(const n of nodes)this.appendChild(n)},remove(){if(this.parent)this.parent.children=this.parent.children.filter(n=>n!==this)},replaceChildren(...nodes){this.children=nodes},blur(){},focus(){},select(){},showModal(){this.open=true},close(){this.open=false},get childElementCount(){return this.children.length},
 getContext(){return {setTransform(){},clearRect(){},beginPath(){},roundRect(){},fill(){}}}};
 return el
}
const treeText=n=>[n.textContent,...n.children.map(treeText)].join('\n');
const smokeNodes=new Map([...html.matchAll(/id="([^"]+)"/g)].map(m=>[m[1],fakeNode()]));
const smokeMain=fakeNode(),smokeCanvas=fakeNode(),smokeModes=fakeNode(),docEvents=new Map();
const smokeDoc={hidden:false,activeElement:null,getElementById(id){assert(smokeNodes.has(id),'missing DOM id '+id);return smokeNodes.get(id)},querySelector(s){return s==='main'?smokeMain:s==='canvas'?smokeCanvas:smokeModes},createElement:fakeNode,addEventListener(k,f){docEvents.set(k,f)}};
const smokeWindow={visualViewport:{height:740,width:402,offsetTop:0,addEventListener(){}},addEventListener(){}};
const smokeApp=new Function('document','window','navigator','location','localStorage','fetch','requestAnimationFrame','devicePixelRatio',client+`;return {getMode:()=>liveMode,getRows:()=>liveRows,newLiveSession,onEvent,setWorkflow,update,smokeReady:()=>{enabled=true;encodingReady=true;rx=shortRx=shortAck={};update()}};`)(smokeDoc,smokeWindow,{bluetooth:{},mediaDevices:{getUserMedia(){}}},{host:'atom.test',pathname:'/'},storage({care:false,nativeVersion:1,speedDefaultVersion:1}),async()=>Response.json({protocol:1,enabled:true}),()=>0,1);
await flushTick();
assert.equal(smokeApp.getMode(),false);assert(smokeNodes.get('livePanel').hidden);
smokeApp.setWorkflow(true);assert.equal(smokeNodes.get('liveAuto').getAttribute('aria-pressed'),'true');assert(smokeApp.getMode());assert(!smokeNodes.get('livePanel').hidden);assert(smokeNodes.get('editor').hidden);assert(!smokeNodes.get('cloudRec').hidden);
smokeApp.newLiveSession();smokeApp.onEvent({data:JSON.stringify({type:'input_audio_buffer.committed',item_id:'one',previous_item_id:null})});
smokeApp.onEvent({data:JSON.stringify({type:'conversation.item.input_audio_transcription.delta',item_id:'one',delta:'途中',event_id:'d1'})});
assert(!smokeNodes.get('liveDraft').hidden);assert(!smokeNodes.get('liveDraft').textContent.includes('途中'));
smokeApp.onEvent({data:JSON.stringify({type:'conversation.item.input_audio_transcription.completed',item_id:'one',transcript:'架空の文章。'})});
assert.equal(smokeApp.getRows()[0].state,'unsent');assert.equal(smokeNodes.get('liveList').children[0].children[0].children[0].textContent,'架空の文章。');assert(smokeNodes.get('liveList').children[0].children[0].disabled);
const smokeInfo=smokeNodes.get('liveList').children[0].children[1];assert(!smokeInfo.disabled);smokeInfo.onclick();assert(smokeNodes.get('liveInfo').open);assert.match(treeText(smokeNodes.get('liveInfoParts')),/区間 1[\s\S]*AI校閲なし[\s\S]*架空の文章。/);assert(smokeNodes.get('liveInfoMetrics').hidden);smokeNodes.get('closeLiveInfo').onclick();
assert(smokeNodes.get('liveDraft').hidden);assert(!smokeNodes.get('liveDraft').textContent.includes('架空の文章。'));
smokeNodes.get('liveMove').onclick();assert.equal(smokeApp.getMode(),false);assert.equal(smokeNodes.get('field').value,'架空の文章。');assert.equal(smokeApp.getRows()[0].state,'moved');
console.log('Whole-page startup, workflow switch, interim -> unique finalized bubble, and unsent handoff to summary passed.');

// Bounded recording route: auth and size/format guards; no client secrets.
function audioReq({origin=site,auth=true,type='audio/mp4',size=512,lab,labPrompt,terms='CAG、PCI、CAG\r\n<無効>'}={}){
 const form=new FormData();form.append('file',new Blob([new Uint8Array(size)],{type}),'dictation.m4a');form.append('terms',terms);if(lab!==undefined)form.append('lab',lab);if(labPrompt!==undefined)form.append('lab_prompt',labPrompt);
 return new Request(site+'/transcribe',{method:'POST',headers:{...(auth?identity:{}),Origin:origin,'X-Atom':'1'},body:form})
}
let audioCalls=0,audioResult='  模擬文章です。 ',expectedAudioPrompt=sharedTranscriptionPrompt,expectedAudioTerms=['CAG','PCI'];
globalThis.fetch=async(url,opts)=>{
 audioCalls++;assert.equal(url,'https://api.openai.com/v1/audio/transcriptions');assert.equal(opts.body.get('model'),'gpt-transcribe');assert.equal(opts.body.get('prompt'),expectedAudioPrompt);assert.equal(opts.body.get('file').name,'dictation.m4a');assert.equal(opts.body.get('file').type,'audio/mp4');assert.deepEqual(opts.body.getAll('languages[]'),['ja']);assert.deepEqual(opts.body.getAll('keywords[]'),expectedAudioTerms);assert(!opts.headers['Content-Type']);return Response.json({text:audioResult,usage:{type:'duration',seconds:3.2}})
};
assert.equal((await worker.fetch(audioReq({auth:false}),env)).status,401);
assert.equal((await worker.fetch(audioReq({origin:'https://evil.test'}),env)).status,403);
assert.equal((await worker.fetch(audioReq({type:'text/plain'}),env)).status,400);
assert.equal((await worker.fetch(audioReq({size:8}),env)).status,400);
assert.equal((await worker.fetch(audioReq(),{})).status,503);assert.equal(audioCalls,0);
assert.deepEqual(await (await worker.fetch(audioReq(),env)).json(),{text:'模擬文章です。',rawText:audioResult,seconds:3.2,model:'gpt-transcribe',input:{prompt:sharedTranscriptionPrompt,keywords:['CAG','PCI'],languages:['ja'],mime:'audio/mp4',bytes:512}});assert.equal(audioCalls,1);
audioResult='完全房室ブロック。';assert.equal((await (await worker.fetch(audioReq(),env)).json()).text,'完全房室ブロック');assert.equal(audioCalls,2);
audioResult='完全房室ブロックを認めました。';assert.equal((await (await worker.fetch(audioReq(),env)).json()).text,audioResult);assert.equal(audioCalls,3);
assert.equal((await worker.fetch(audioReq({lab:'1',labPrompt:'x'.repeat(1001)}),env)).status,400);
assert.equal((await worker.fetch(audioReq({lab:'0',labPrompt:''}),env)).status,400);assert.equal(audioCalls,3);
let labResult=await (await worker.fetch(audioReq({labPrompt:'ignored'}),env)).json();assert.equal(labResult.input.prompt,sharedTranscriptionPrompt);assert.equal(labResult.labVersion,undefined);
expectedAudioPrompt='検証用';expectedAudioTerms=['房室ブロック'];
labResult=await (await worker.fetch(audioReq({lab:'1',labPrompt:expectedAudioPrompt,terms:'房室ブロック'}),env)).json();assert.equal(labResult.labVersion,1);assert.equal(labResult.rawText,audioResult);assert.equal(labResult.input.prompt,expectedAudioPrompt);
expectedAudioPrompt=null;expectedAudioTerms=[];
labResult=await (await worker.fetch(audioReq({lab:'1',labPrompt:'',terms:''}),env)).json();assert.equal(labResult.input.prompt,'');assert.deepEqual(labResult.input.keywords,[]);assert.equal(audioCalls,6);
console.log('Hold-to-talk file endpoint: authenticated, configured origin, format/size checks and current transcription model passed.');

// Run hold-to-talk on the full existing UI with mocked microphone,
// MediaRecorder, clock, API and BLE. No real audio or patient data.
function heldMock(saved={care:false,nativeVersion:1,speedDefaultVersion:1},realtime=false){
 const nodes=new Map([...html.matchAll(/id="([^"]+)"/g)].map(m=>[m[1],fakeNode()]));
 const main=fakeNode(),canvas=fakeNode(),modes=fakeNode(),events=new Map(),winEvents=new Map(),intervals=new Map();
 let clock=0,rms=.04,seq=0,uploads=[],tracks=[],apiGates=[],sendCalls=[],micGate=null,proofResponse=null,proofCalls=[],proofGates=[],referralCalls=[],referralGates=[],sendGates=[],holdSend=false,tokenGate=null,tokenCalls=0,rtcCalls=0,peers=[],clones=[];
 const doc={hidden:false,activeElement:null,getElementById(id){assert(nodes.has(id),id);return nodes.get(id)},querySelector(s){return s==='main'?main:s==='canvas'?canvas:modes},createElement:fakeNode,addEventListener(k,f){events.set(k,f)}};
 class Recorder{
  static isTypeSupported(t){return t==='audio/mp4'}
  constructor(stream,opts){this.mimeType=opts.mimeType;this.state='inactive'}
  start(){this.state='recording'}
  stop(){this.state='inactive';this.ondataavailable?.({data:new Blob([new Uint8Array(512)],{type:this.mimeType})});this.onstop()}
 }
 class Audio{
  state='running';resume(){return Promise.resolve()}close(){return Promise.resolve()}
  createAnalyser(){return {fftSize:1024,getFloatTimeDomainData(a){a.fill(rms)}}}createMediaStreamSource(){return {connect(){}}}
 }
 class RTC{
  constructor(){this.connectionState='connected';this.commits=[];peers.push(this)}
  createDataChannel(){return this.channel={readyState:'open',send:s=>this.commits.push(JSON.parse(s)),close:()=>{this.channel.readyState='closed'}}}
  addTrack(track){this.track=track;assert.equal(track.enabled,false)}
  async createOffer(){return {sdp:'offer'}} async setLocalDescription(){} async setRemoteDescription(){}
  close(){this.connectionState='closed'}
 }
 const win={MediaRecorder:Recorder,AudioContext:Audio,...(realtime?{RTCPeerConnection:RTC}:{}),visualViewport:{height:740,width:402,offsetTop:0,addEventListener(){}},addEventListener(k,f){winEvents.set(k,f)}};
 const nav={bluetooth:{},mediaDevices:{getUserMedia:async()=>{if(micGate)await micGate;const track={stopped:false,stop(){this.stopped=true},clone(){const t={enabled:true,stopped:false,stop(){this.stopped=true}};clones.push(t);return t}};tracks.push(track);return {getTracks:()=>[track],getAudioTracks:()=>[track]}}}};
 const fakeFetch=async(path,opts)=>{
  if(path.startsWith(workerURL+'/'))path=new URL(path).pathname;
  if(path==='/status')return Response.json({protocol:1,enabled:true,...(saved?.testSupportsSol?{proofModels:['gpt-5.4-mini','gpt-5.4','gpt-6.2-sol','auto','auto-jev'],jevConfigured:saved?.testJev===true}: {})});
  if(path==='/proof'){proofCalls.push(JSON.parse(opts.body));if(proofResponse)return Response.json(proofResponse);return new Promise(resolve=>proofGates.push(resolve))}
  if(path==='/referral'){referralCalls.push(JSON.parse(opts.body));return new Promise(resolve=>referralGates.push(resolve))}
  if(path==='/token'){tokenCalls++;if(tokenGate)await tokenGate;return Response.json({value:'fake-token'})}
  if(path==='https://api.openai.com/v1/realtime/calls'){rtcCalls++;return new Response('answer')}
  assert.equal(path,'/transcribe');uploads.push(opts.body);return new Promise(resolve=>apiGates.push(resolve))
 };
 const prefsStorage=storage(saved);
 const app=new Function('document','window','navigator','location','localStorage','fetch','requestAnimationFrame','devicePixelRatio','performance','setInterval','clearInterval','sendCalls','sendGate',client+`;return {getLog:sessionDiagnosticLog,getRows:()=>liveRows,getPrefs:()=>({...settings}),getOutput:currentOutput,getManualOutput:()=>currentOutput(true),proofActive:()=>scheduler.active,holdStart,holdStop,start,stop,setWorkflow,setRecordMode,usesHold,renderLive,state:()=>({starting,recording,finishing,liveArmed,held:!!held,locked:!!held?.locked,streaming:!!held?.rtc?.active,warm:!!warmMic,waiting:holdJobs.size,reviewing:!!liveSession?.reviewing}),releaseWarmMic,cancelHoldPipeline,setProof:on=>settings.holdProof=on,arm:()=>{encodingReady=true;rx=shortRx=shortAck={};sendTransfer=async text=>{sendCalls.push(text);return sendGate()};liveArmed=true;update()}};`)(doc,win,nav,{host:'atom.test',pathname:'/'},prefsStorage,fakeFetch,()=>0,1,{now:()=>clock},fn=>{intervals.set(++seq,fn);return seq},id=>intervals.delete(id),sendCalls,()=>holdSend?new Promise(resolve=>sendGates.push(resolve)):true);
 const tick=(n=14)=>{for(let i=0;i<n;i++){clock+=35;for(const f of intervals.values())f()}};
 const result=async(text,i=0)=>{apiGates.splice(i,1)[0](Response.json({text,rawText:' '+text+' ',seconds:.5,model:'gpt-transcribe',input:{prompt:sharedTranscriptionPrompt,keywords:[],languages:['ja'],mime:'audio/mp4',bytes:512}}));await flushTick()};
 return {app,doc,nodes,events,winEvents,uploads,tracks,sendCalls,proofCalls,referralCalls,peers,clones,prefsStorage,rtcStats:()=>({tokenCalls,rtcCalls}),delayToken:()=>{let release;tokenGate=new Promise(r=>release=r);return release},rtEvent:v=>peers.at(-1).channel.onmessage({data:JSON.stringify(v)}),finishReferral:async(text)=>{referralGates.shift()(Response.json({text,model:"gpt-5.4",cost:0}));await flushTick()},tick,result,delaySend:()=>holdSend=true,finishSend:async()=>{sendGates.shift()(true);await flushTick()},finishProof:async(text)=>{proofGates.shift()(Response.json({text,model:'gpt-5.4-mini',cost:0}));await flushTick()},silence:()=>rms=0,speak:()=>rms=.04,delayMic:()=>{let release;micGate=new Promise(r=>release=r);return release},setProof:p=>proofResponse=p}
}
const hold=heldMock();await flushTick();hold.app.setWorkflow(true);assert(hold.app.usesHold());
hold.app.arm();await hold.app.holdStart();assert(hold.app.state().recording);hold.tick();assert.equal(hold.uploads.length,0);assert.equal(hold.sendCalls.length,0);
const heldDone=hold.app.holdStop();await flushTick();assert.equal(hold.uploads.length,1);assert(!hold.tracks[0].stopped);assert(hold.app.state().warm);assert.equal(hold.sendCalls.length,0);
await hold.result('テストです。');await heldDone;assert.deepEqual(hold.sendCalls,['テストです。']);assert(hold.app.state().liveArmed);assert.equal(hold.app.getRows()[0].state,'sent');assert(!hold.app.state().held);
const holdDiagnostic=hold.app.getLog();assert.equal(holdDiagnostic.recordings.length,1);assert.equal(holdDiagnostic.recordings[0].recognitions[0].apiRaw,' テストです。 ');assert.equal(holdDiagnostic.rows[0].displayed,'テストです。');assert.equal(holdDiagnostic.rows[0].state,'sent');
const firstRecording=hold.app.getRows()[0].recordingMetrics;assert.equal(firstRecording.audio.length,1);assert.equal(firstRecording.audio[0].seconds,.5);assert(!firstRecording.open&&!firstRecording.pending);hold.nodes.get('liveList').children[0].children[1].onclick();assert.match(hold.nodes.get('liveInfoRoute').textContent,/録音単位の概算[\s\S]*音声認識 ¥0\.006[\s\S]*長押し録音 0\.5秒[\s\S]*AI校閲 未使用[\s\S]*合計 ¥0\.006/);hold.nodes.get('closeLiveInfo').onclick();assert(Math.abs([...hold.prefsStorage.costs.values()].reduce((n,x)=>n+Number(x),0)-.005625)<1e-10);
// Second independent hold, identical speech is intentional, not duplicated by events.
const warmStart=hold.app.holdStart();assert(hold.app.state().recording);await warmStart;assert.equal(hold.tracks.length,1);hold.tick();const second=hold.app.holdStop();await flushTick();await hold.result('テストです。');await second;assert.deepEqual(hold.sendCalls,['テストです。','テストです。']);
assert.notEqual(hold.app.getRows()[1].recordingMetrics,firstRecording);assert.equal(hold.app.getRows()[1].recordingMetrics.audio.length,1);assert.equal(firstRecording.audio.length,1);assert(Math.abs([...hold.prefsStorage.costs.values()].reduce((n,x)=>n+Number(x),0)-.01125)<1e-10);
hold.silence();await hold.app.holdStart();hold.tick();await hold.app.holdStop();assert.equal(hold.uploads.length,2);assert.match(hold.nodes.get('msg').textContent,/送信しません/);
// Cancel and short release before mic permission resolution: no upload or leaked mic.
await hold.app.holdStart();hold.tick();await hold.app.holdStop(true);assert.equal(hold.uploads.length,2);
hold.app.releaseWarmMic();assert(hold.tracks[0].stopped);const release=hold.delayMic();const early=hold.app.holdStart();await hold.app.holdStop();release();await early;assert(hold.tracks.at(-1).stopped);assert.equal(hold.uploads.length,2);
// Auto mode sends the actual successful proofreading result even with a numeric warning.
const review=heldMock();await flushTick();review.app.setWorkflow(true);review.app.arm();review.app.setProof(true);review.setProof({text:'駆出率53%。',model:'gpt-6.2-sol',route:'sol-review',judge:'jev',judgeStatus:'uncertain',judgeScores:{natural:.91,suspect:.72},judgeThresholds:{minNatural:.75,maxSuspect:.40},judgeMs:82,judgeUsage:{inputTokens:500},usage:{inputTokens:1300,outputTokens:120,cachedTokens:1137,cacheWriteTokens:0,reasoningTokens:60},cost:.0015});
await review.app.holdStart();review.tick();const reviewed=review.app.holdStop();await flushTick();await review.result('駆出率35%。');await reviewed;await flushTick();
assert.equal(review.app.getRows()[0].text,'駆出率53%。');assert.equal(review.app.getRows()[0].original,'駆出率35%。');assert(review.app.getRows()[0].reviewRequired);assert.equal(review.app.getRows()[0].state,'sent');assert.deepEqual(review.sendCalls,['駆出率53%。']);assert(review.app.state().liveArmed);
const checkBubble=review.nodes.get('liveList').children[0].children[0];assert.equal(checkBubble.dataset.review,'true');assert.equal(checkBubble.children[0].textContent,'駆出率53%。');assert.match(checkBubble.children[2].textContent,/認識原文：駆出率35%/);assert(!checkBubble.children[2].hidden);
const infoButton=review.nodes.get('liveList').children[0].children[1];
assert(!infoButton.disabled);infoButton.onclick();assert(review.nodes.get('liveInfo').open);
assert.equal(review.nodes.get('liveInfoParts').children.length,1);assert(!review.nodes.get('liveInfoMetrics').hidden);assert(!review.nodes.get('liveInfoMetrics').open);assert(!review.nodes.has('liveInfoRaw'));assert(!review.nodes.has('liveInfoCorrected'));assert(!review.nodes.has('liveInfoTransfer'));
assert.match(treeText(review.nodes.get('liveInfoParts')),/自然さ 0\.91（基準 0\.75 以上）/);
assert.match(treeText(review.nodes.get('liveInfoParts')),/誤認識疑い 0\.72（基準 0\.4 以下）/);
assert.match(treeText(review.nodes.get('liveInfoParts')),/駆出率35%。[\s\S]*6.2 Sol 校閲結果[\s\S]*駆出率53%。/);
assert.match(treeText(review.nodes.get('liveInfoParts')),/Jev 要校閲/);
assert.match(review.nodes.get('liveInfoRoute').textContent,/Jev 入力 500 tokens/);
assert.match(review.nodes.get('liveInfoRoute').textContent,/6.2 Sol 入力 1,300 tokens \/ 出力 120/);
assert.match(review.nodes.get('liveInfoRoute').textContent,/キャッシュ再利用 1,137 tokens（入力の 87%）/);
assert.match(review.nodes.get('liveInfoRoute').textContent,/キャッシュ書き込み 0 tokens/);
assert.match(review.nodes.get('liveInfoRoute').textContent,/うち推論 60 tokens/);
assert.match(review.nodes.get('liveInfoRoute').textContent,/概算費用 ¥0.225/);
assert.match(review.nodes.get('liveInfoRoute').textContent,/音声認識 ¥0\.006[\s\S]*Jev ¥0\.003[\s\S]*6\.2 Sol ¥0\.222[\s\S]*合計 ¥0\.231/);assert(Math.abs([...review.prefsStorage.costs.values()].reduce((n,x)=>n+Number(x),0)-.230625)<1e-10);

assert.equal(review.sendCalls.length,1);assert.equal(review.proofCalls.length,1);assert(!review.nodes.get('ask').open);
review.nodes.get('closeLiveInfo').onclick();assert(!review.nodes.get('liveInfo').open);assert.equal(review.nodes.get('liveInfoRoute').textContent,'');assert(review.nodes.get('liveInfoMetrics').hidden);assert.equal(review.nodes.get('liveInfoParts').children.length,0);assert(review.nodes.get('liveInfoPartsSection').hidden);
checkBubble.onclick();assert(review.nodes.get('ask').open);review.nodes.get('no').onclick();await flushTick();assert.equal(review.sendCalls.length,1);assert.equal(review.app.getRows()[0].state,'sent');
// Ordinary released holds use one bubble and one ordered transfer, even when
// one batch evaluates several sentences. Realtime remains sentence segmented.
const batchHold=heldMock({nativeVersion:1,speedDefaultVersion:1,proofModel:'auto-jev',testSupportsSol:true,testJev:true});await flushTick();batchHold.app.setWorkflow(true);batchHold.app.arm();batchHold.app.setProof(true);
const batchInput='平素より大変お世話になっております。新エコーで評価した。';
const batchOutput='平素より大変お世話になっております。心エコーで評価した。';
batchHold.setProof({text:batchOutput,model:'gpt-6.2-sol',route:'sol-review',judge:'jev',judgeStatus:'uncertain',batch:{judgeCalls:1,segments:[{id:1,raw:'平素より大変お世話になっております。',status:'passed',natural:.99,suspect:.01},{id:2,raw:'新エコーで評価した。',status:'uncertain',natural:.4,suspect:.8}],solGroups:[{from:2,to:2,corrected:'心エコーで評価した。'}]},judgeUsage:{inputTokens:500},usage:{inputTokens:1300,outputTokens:40},cost:.001});
await batchHold.app.holdStart();batchHold.tick();const batchHoldDone=batchHold.app.holdStop();await flushTick();await batchHold.result(batchInput);await batchHoldDone;await flushTick();
assert.deepEqual(batchHold.proofCalls,[{text:batchInput,model:'auto-jev',clinical:true,hold:true}]);assert.equal(batchHold.app.getRows().length,1);assert.deepEqual(batchHold.sendCalls,[batchOutput]);
batchHold.nodes.get('liveList').children[0].children[1].onclick();assert.match(batchHold.nodes.get('liveInfoRoute').textContent,/Jev 1回・2区間判定 \/ Sol 1回（1区間）/);assert.match(treeText(batchHold.nodes.get('liveInfoParts')),/区間 1[\s\S]*Jev 通過[\s\S]*平素より大変お世話になっております。[\s\S]*Sol：省略（原文保持）/);assert.match(treeText(batchHold.nodes.get('liveInfoParts')),/区間 2[\s\S]*Jev 要校閲[\s\S]*新エコーで評価した。[\s\S]*6.2 Sol 校閲結果[\s\S]*心エコーで評価した。/);assert.equal(batchHold.nodes.get('liveInfoParts').children.length,2);assert(!batchHold.nodes.get('liveInfoMetrics').open);
assert.equal(batchHold.app.getRows()[0].recordingMetrics.reviews.length,1);assert.match(batchHold.nodes.get('liveInfoRoute').textContent,/合計 ¥0\.156/);
batchHold.nodes.get('closeLiveInfo').onclick();
const savedBatchInfo=batchHold.app.getRows()[0].reviewInfo.diagnostics[0].batch;
batchHold.app.getRows()[0].reviewInfo.diagnostics[0].batch={judgeCalls:1,segments:[{id:1,raw:'結果をご報告。',status:'uncertain',natural:.4,suspect:.8},{id:2,raw:'経過をご報告します。',status:'uncertain',natural:.5,suspect:.7}],solGroups:[{from:1,to:2,corrected:'経過をご報告します。'}]};
batchHold.nodes.get('liveList').children[0].children[1].onclick();assert.equal(batchHold.nodes.get('liveInfoParts').children.length,1);assert.match(treeText(batchHold.nodes.get('liveInfoParts')),/区間 1[\s\S]*結果をご報告。[\s\S]*区間 2[\s\S]*経過をご報告します。[\s\S]*区間 1〜2 をまとめて校閲[\s\S]*経過をご報告します。/);
batchHold.nodes.get('closeLiveInfo').onclick();
batchHold.app.getRows()[0].reviewInfo.diagnostics[0].batch={...savedBatchInfo,segments:[{id:1,status:'passed',natural:.99,suspect:.01},{id:2,status:'uncertain',natural:.4,suspect:.8}],solGroups:[{from:2,to:2}]};batchHold.nodes.get('liveList').children[0].children[1].onclick();assert.match(treeText(batchHold.nodes.get('liveInfoParts')),/区間別の校閲結果は未取得/);assert.match(treeText(batchHold.nodes.get('liveInfoParts')),/区間の認識原文は未取得/);assert.match(treeText(batchHold.nodes.get('liveInfoParts')),/区間別本文が未取得：録音全体を表示/);batchHold.nodes.get('closeLiveInfo').onclick();
batchHold.app.getRows()[0].reviewInfo.diagnostics[0].batch=savedBatchInfo;batchHold.app.setProof(false);
await batchHold.app.holdStart();batchHold.tick();const rawHoldDone=batchHold.app.holdStop();await flushTick();await batchHold.result(batchInput);await rawHoldDone;await flushTick();assert.equal(batchHold.app.getRows().length,2);assert.deepEqual(batchHold.sendCalls,[batchOutput,batchInput]);assert.equal(batchHold.proofCalls.length,1);batchHold.app.releaseWarmMic();
// Reported failure: an invalid recognition phrase must not be shipped instead of the correct Sol output.
const avBlock=heldMock({nativeVersion:1,speedDefaultVersion:1,proofModel:'auto-jev',testSupportsSol:true,testJev:true});await flushTick();avBlock.app.setWorkflow(true);avBlock.app.arm();avBlock.app.setProof(true);
const badRecognition='冠前房室ブロックに対して一時的体外式ペースメーカー留置を行いました。';
const correctReview='完全房室ブロックに対して一時的体外式ペースメーカー留置を行いました。';
avBlock.setProof({text:correctReview,model:'gpt-6.2-sol',route:'sol-review',judge:'jev',judgeStatus:'uncertain',batch:{judgeCalls:1,segments:[{id:1,raw:badRecognition,status:'uncertain',natural:.55,suspect:.80}],solGroups:[{from:1,to:1,corrected:correctReview}]}});
await avBlock.app.holdStart();avBlock.tick();const avBlockDone=avBlock.app.holdStop();await flushTick();await avBlock.result(badRecognition);await avBlockDone;await flushTick();
assert.deepEqual(avBlock.sendCalls,[correctReview]);assert.equal(avBlock.app.getRows()[0].state,'sent');assert(!avBlock.app.getRows()[0].reviewRequired);assert.equal(avBlock.nodes.get('liveList').children[0].children[0].children[0].textContent,correctReview);
avBlock.nodes.get('liveList').children[0].children[1].onclick();assert.match(treeText(avBlock.nodes.get('liveInfoParts')),new RegExp(badRecognition+'[\\s\\S]*'+correctReview));avBlock.nodes.get('closeLiveInfo').onclick();avBlock.app.releaseWarmMic();
// Auto off retains editable candidate, numeric warning and manual transmission path.
review.nodes.get('liveAuto').onclick();assert(!review.app.state().liveArmed);
await review.app.holdStart();review.tick();const reviewedManual=review.app.holdStop();await flushTick();await review.result('駆出率35%。');await reviewedManual;await flushTick();
assert.equal(review.app.getRows().at(-1).state,'unsent');
review.nodes.get('liveMove').onclick();assert.equal(review.nodes.get('field').value,'駆出率53%。');assert(!review.nodes.get('numberReview').hidden);assert.match(review.nodes.get('numberDetails').textContent,/35.*53/);assert.match(review.nodes.get('msg').textContent,/要確認/);assert.equal(review.app.getRows().at(-1).state,'moved');assert.equal(review.sendCalls.length,1);
hold.app.setRecordMode('continuous');assert(!hold.app.usesHold());
hold.app.setRecordMode('hold');assert(hold.app.usesHold());
review.app.releaseWarmMic();
console.log('Hold-to-talk UI: no API during hold, release once, warm mic reuse, repeated clips, silence, cancellation, permission race, optional proof safety and mode switch passed.');

// Clinical prompt is derived from the user's カルテ校閲 plugin.
// Its confirmation marker must never be delivered as keystrokes.
let clinicalBody;
globalThis.fetch=async(url,opts)=>{
 assert.equal(url,'https://api.openai.com/v1/responses');clinicalBody=JSON.parse(opts.body);
 return Response.json({status:'completed',output:[{content:[{type:'output_text',text:'心エコーではびまん性壁運動低下を認めた。'}]}],usage:{input_tokens:100,output_tokens:10}})
};
const clinicalRes=await worker.fetch(req('/proof',{text:'新エコーでは未慢性脊菌運動低下を認めた。',clinical:true}),env);
assert.equal(clinicalRes.status,200);assert.match(clinicalBody.instructions,/量足強水中流.*両側胸水貯留/);assert.match(clinicalBody.instructions,/投与経路・頻度/);assert.match(clinicalBody.instructions,/【要確認：原文の語句】/);assert.match(clinicalBody.instructions,/救急95%.*99%と推測しない/);
assert.match(clinicalBody.instructions,/【数字への誤認識】/);assert.match(clinicalBody.instructions,/診断名を別の診断名へ置換しない/);
await worker.fetch(req('/proof',{text:'架空の校閲対象。',clinical:true,context:'前'.repeat(400),following:'後'.repeat(200)}),env);
assert.deepEqual(JSON.parse(clinicalBody.input),{reference:'前'.repeat(360),following:'後'.repeat(180),target:'架空の校閲対象。'});assert.match(clinicalBody.instructions,/followingも同様に補わず/);
await worker.fetch(req('/proof',{text:'架空の文。',context:'前'.repeat(400),following:'後'.repeat(200)}),env);assert(!clinicalBody.instructions.includes('【数字への誤認識】'));assert.deepEqual(JSON.parse(clinicalBody.input),{reference:'前'.repeat(180),target:'架空の文。'});

function clinicalQueue(sendFlagged=false){
 const rows=[],sent=[],calls=[],gates=[],warnings=[],contexts=[];
 const q=makeLive({rows,armed:true,sendFlagged,canSend:()=>true,change(){},halt:s=>warnings.push(s),warn:s=>warnings.push(s),send:async text=>{sent.push(text);return true},
 review:(raw,signal,context,following)=>{calls.push(raw);contexts.push({context,following});return new Promise(resolve=>gates.push(resolve))}});
 const ack=(id,previous_item_id,context_group)=>q.event({type:'input_audio_buffer.committed',item_id:id,previous_item_id,context_group});
 const final=(id,transcript)=>q.event({type:'conversation.item.input_audio_transcription.completed',item_id:id,transcript});
 return {q,rows,sent,calls,gates,warnings,contexts,ack,final}
}
let cq=clinicalQueue();
cq.ack('a',null);cq.ack('b','a');cq.q.event({type:'conversation.item.input_audio_transcription.delta',item_id:'a',delta:'新エコー'});
assert.equal(cq.calls.length,0);
cq.final('b','偽尿薬を開始。');await flushTick();assert.equal(cq.calls.length,0);
cq.final('a','新エコーで評価。');cq.final('a','重複');await flushTick();assert.deepEqual(cq.calls,['新エコーで評価。']);assert(cq.q.reviewing);assert.equal(cq.sent.length,0);assert.deepEqual(cq.contexts[0],{context:'',following:'偽尿薬を開始。'});
cq.q.finish();assert(cq.q.busy);assert.equal(cq.rows.length,0);
cq.gates.shift()({text:'心エコーで評価。'});await flushTick();
assert.deepEqual(cq.sent,['心エコーで評価。']);assert.deepEqual(cq.calls,['新エコーで評価。','偽尿薬を開始。']);assert.equal(cq.contexts[1].context,'心エコーで評価。');assert(cq.q.busy);
cq.gates.shift()({text:'利尿薬を開始。'});await flushTick();assert.deepEqual(cq.sent,['心エコーで評価。','利尿薬を開始。']);assert(!cq.q.busy);assert(cq.rows.every(r=>r.state==='sent'&&r.note==='AI校閲済'));

cq=clinicalQueue();cq.ack('a',null);cq.ack('b','a');cq.final('a','救急95%狭窄。');cq.final('b','胸痛なし。');await flushTick();cq.gates.shift()({text:'【要確認：救急95%】狭窄。',uncertain:true});await flushTick();assert.equal(cq.rows[0].text,'救急95%狭窄。','a standalone marker keeps the original words');assert.equal(cq.rows[0].original,'救急95%狭窄。');assert(cq.rows[0].reviewRequired);assert.match(cq.rows[0].note,/要確認/);assert(!cq.q.auto);assert.equal(cq.sent.length,0);
assert.equal(cq.contexts[1].context,'救急95%狭窄。');cq.gates.shift()({text:'胸痛なし。'});await flushTick();assert.equal(cq.sent.length,0);assert(cq.rows.every(r=>r.state==='unsent'));
cq=clinicalQueue();cq.ack('a',null);cq.ack('b','a');cq.final('a','心エコー。');cq.final('b','胸痛なし。');await flushTick();cq.q.finish({cancel:true});cq.gates.shift()({text:'変換済み。'});await flushTick();assert.deepEqual(cq.calls,['心エコー。']);assert.deepEqual(cq.rows.map(r=>r.text),['心エコー。','胸痛なし。']);assert.equal(cq.sent.length,0);assert(!cq.q.busy);
// A numeric-looking recognition error is a proposed correction, not a true
// numeric value change that can be accepted silently. The candidate is intact.
cq=clinicalQueue();cq.ack('a',null,'recording-a');cq.ack('b','a','recording-a');cq.ack('c','b','recording-b');
cq.final('b','胸部交約感を認める。');cq.final('c','新しい録音。');cq.final('a','当院9級外来へ。検査予定。');await flushTick();
assert.equal(cq.contexts[0].following,'胸部交約感を認める。');
cq.gates.shift()({text:'当院救急外来【要確認：9級外来】へ。検査予定。',warning:{before:'9',after:''},uncertain:true});await flushTick();
assert.equal(cq.rows.length,1);assert.equal(cq.rows[0].text,'当院救急外来へ。検査予定。','a marker after a proposal is dropped');{const st=client.slice(client.indexOf('async function sendTransfer('),client.indexOf('async function sendTransfer(')+400);assert.match(st,/【要確認\[：:\]\(\[\^】\]\*\)】/,'PC gate strips review markers');}assert.equal(cq.rows[0].original,'当院9級外来へ。検査予定。');assert.equal(cq.contexts[1].context,'当院9級外来へ。検査予定。');assert.equal(cq.contexts[1].following,'');assert.equal(cq.sent.length,0);
cq.gates.shift()({text:'胸部絞扼感を認める。'});await flushTick();assert.equal(cq.contexts[2].context,'');cq.gates.shift()({text:'新しい録音。'});await flushTick();assert.equal(cq.sent.length,0);
cq=clinicalQueue();cq.ack('a',null);cq.final('a','冠前房室ブロックを認めた。');await flushTick();cq.gates.shift()({text:'完全房室ブロックを認めた。'});await flushTick();assert.equal(cq.rows[0].text,'完全房室ブロックを認めた。');assert(!cq.rows[0].reviewRequired);assert.equal(cq.sent.length,1);
// Explicit auto mode uses the successful proofreading result through
// uncertainty and numeric warnings; recognition/processing errors still halt.
cq=clinicalQueue(true);cq.ack('a',null);cq.ack('b','a');cq.final('a','急性心症を疑う。');cq.final('b','胸痛なし。');await flushTick();
cq.gates.shift()({text:'急性心症【要確認：急性心症】を疑う。',uncertain:true});await flushTick();assert(cq.q.auto);assert(cq.rows[0].reviewRequired);assert.deepEqual(cq.sent,['急性心症を疑う。']);
cq.gates.shift()({text:'胸痛なし。'});await flushTick();assert.equal(cq.sent.length,2);assert(cq.rows.every(r=>r.state==='sent'));
cq=clinicalQueue(true);cq.ack('a',null);cq.final('a','冠前房室ブロックを認めた。');await flushTick();cq.gates.shift()({text:'完全房室ブロックを認めた。'});await flushTick();assert.deepEqual(cq.sent,['完全房室ブロックを認めた。']);assert(!cq.rows[0].reviewRequired);assert(cq.q.auto);
cq=clinicalQueue(true);cq.ack('a',null);cq.final('a','心エコー。');await flushTick();cq.gates.shift()(null);await flushTick();assert(!cq.q.auto);assert.equal(cq.sent.length,0);
for(const [a,b] of [['入尿導心電図','12誘導心電図'],['中二移動心電図','12誘導心電図'],['十二誘導心電図','12誘導心電図']])assert.equal(numericReview(a,b),null);
assert.equal(numericReview('入尿導心電図','12誘導心電図【要確認：入尿導心電図】'),null);assert(numericReview('LVEF 35%','LVEF 53%【要確認：LVEF 35%】'));assert(numericReview('18誘導心電図','12誘導心電図'));assert(numericReview('入尿導心電図 EF35%','12誘導心電図 EF53%'));
console.log('Context-aware medical proofreading: ordered context, successful corrected-text transmission, visible numeric/uncertainty warnings and cancellation passed.');

// Common live control remains independent of the summary proof setting.
const shared=heldMock();await flushTick();shared.app.setWorkflow(true);
assert.equal(shared.nodes.get('liveProof').getAttribute('aria-pressed'),'false');
shared.nodes.get('liveProof').onclick();assert.equal(shared.nodes.get('liveProof').getAttribute('aria-pressed'),'true');
shared.app.setRecordMode('continuous');assert.equal(shared.nodes.get('liveProof').getAttribute('aria-pressed'),'true');
shared.app.setRecordMode('hold');assert.equal(shared.nodes.get('liveProof').getAttribute('aria-pressed'),'true');
console.log('Common real-time proofreading toggle persists across recording modes.');

// Separate recording, transcription, proofreading and ordered HID delivery.
// Start 2 while 1 is uploading, 3 while 1 is being proofread, 4 while 1 is
// being typed; finish the transcription requests out of order.
const burst=heldMock();await flushTick();burst.app.setWorkflow(true);burst.app.arm();burst.app.setProof(true);burst.delaySend();
await burst.app.holdStart();burst.tick();const b1=burst.app.holdStop();await flushTick();
assert.equal(burst.uploads.length,1);assert(!burst.nodes.get('start').disabled);assert(burst.nodes.get('workflowSummary').disabled);
const b2start=burst.app.holdStart();assert(burst.app.state().recording);await b2start;burst.tick();const b2=burst.app.holdStop();await flushTick();
assert.equal(burst.uploads.length,2);assert.equal(burst.tracks.length,1);assert(!burst.tracks[0].stopped);
await burst.result('偽尿薬を開始。',1);await b2;assert.equal(burst.proofCalls.length,0);assert.equal(burst.sendCalls.length,0);
await burst.result('新エコーを実施。');await b1;assert.equal(burst.proofCalls.length,1);assert.equal(burst.proofCalls[0].text,'新エコーを実施。');assert(burst.app.state().reviewing);
assert(!burst.nodes.get('start').disabled);
const b3start=burst.app.holdStart();assert(burst.app.state().recording);await b3start;burst.tick();const b3=burst.app.holdStop();await flushTick();
assert.equal(burst.uploads.length,3);await burst.finishProof('心エコーを実施。');assert.deepEqual(burst.sendCalls,['心エコーを実施']);assert.equal(burst.proofCalls.length,2);
const b4start=burst.app.holdStart();assert(burst.app.state().recording);await b4start;burst.tick();const b4=burst.app.holdStop();await flushTick();
assert.equal(burst.uploads.length,4);assert.equal(burst.tracks.length,1);
await burst.result('四文目。',1);await b4;await burst.result('三文目。');await b3;
assert.equal(burst.sendCalls.length,1);await burst.finishProof('利尿薬を開始。');await burst.finishProof('三文目。');await burst.finishProof('四文目。');
assert.equal(burst.sendCalls.length,1);assert(burst.nodes.get('workflowSummary').disabled);
await burst.finishSend();assert.deepEqual(burst.sendCalls,['心エコーを実施','利尿薬を開始']);
await burst.finishSend();assert.deepEqual(burst.sendCalls,['心エコーを実施','利尿薬を開始','三文目。']);
await burst.finishSend();assert.deepEqual(burst.sendCalls,['心エコーを実施','利尿薬を開始','三文目。','四文目。']);
await burst.finishSend();assert(burst.app.getRows().every(r=>r.state==='sent'));assert(!burst.nodes.get('workflowSummary').disabled);assert.equal(burst.uploads.length,4);assert.equal(burst.proofCalls.length,4);
burst.nodes.get('micRelease').onclick();assert(burst.tracks[0].stopped);assert(!burst.app.state().warm);
// Backgrounding cancels in-flight clip, disarms HID, releases microphone.
const bg=heldMock();await flushTick();bg.app.setWorkflow(true);bg.app.arm();await bg.app.holdStart();bg.tick();const bgDone=bg.app.holdStop();await flushTick();assert(bg.app.state().warm);
bg.doc.hidden=true;bg.events.get('visibilitychange')();assert(bg.tracks[0].stopped);assert(!bg.app.state().liveArmed);assert.equal(bg.app.state().waiting,0);
await bg.result('中止前の録音。');await bgDone;assert.equal(bg.sendCalls.length,0);assert.equal(bg.app.getRows().length,0);
bg.doc.hidden=false;await bg.app.holdStart();assert(bg.app.state().recording);bg.tick();await bg.app.holdStop(true);bg.app.releaseWarmMic();
console.log('Parallel hold pipeline: same-gesture warm start, overlapping upload/proof/HID, out-of-order completion, exactly-once ordered delivery, controls and background cancellation passed.');

// Minimal main screen, with diagnostics still available inside settings.
const mainHtml=html.slice(html.indexOf('<main>'),html.indexOf('</main>'));
const settingsHtml=html.slice(html.indexOf('<dialog id="settings"'),html.indexOf('<dialog id="ask">'));
assert(!mainHtml.includes('id="measure"'));assert(!mainHtml.includes('患者情報は入力しないでください'));
assert(settingsHtml.includes('id="measure"'));assert(settingsHtml.includes('患者情報は入力しないでください'));
v=await simulate(['AUTO_READY|123459|3','HID_DONE|123459|3']);assert(v.ok&&v.hint==='');
v=await simulate(['AUTO_READY|123459|3','HID_STOP|123459|1']);assert(!v.ok&&v.hint.includes('中断'));

// Tap a prior finalized row to send it directly, without another API request,
// text editing, or auto-send activation. Block overlapping/manual double taps.
const replay=heldMock();await flushTick();replay.app.setWorkflow(true);replay.app.arm();
await replay.app.holdStart();replay.tick();const replayFirst=replay.app.holdStop();await flushTick();await replay.result('架空の履歴。');await replayFirst;await flushTick();
const bubble=replay.nodes.get('liveList').children[0].children[0];assert(!bubble.disabled);
replay.nodes.get('liveAuto').onclick();assert(!replay.app.state().liveArmed);
replay.delaySend();bubble.onclick();await flushTick();
assert.deepEqual(replay.sendCalls,['架空の履歴。','架空の履歴。']);assert(bubble.disabled);assert(replay.nodes.get('start').disabled);
bubble.onclick();await flushTick();assert.equal(replay.sendCalls.length,2);
await replay.finishSend();assert(!bubble.disabled);assert.equal(replay.app.getRows()[0].state,'sent');assert.equal(replay.uploads.length,1);
assert(!replay.app.state().liveArmed);replay.app.releaseWarmMic();
console.log('Clean main UI and one-tap history resend without API, auto-send activation or overlapping duplicate sends passed.');

// Thumb-friendly placement applies only to real-time hold-to-talk.
assert.match(html,/\.workflow-live\.hold-layout #cloudRec\{order:10/);
assert.match(html,/\.workflow-live\.hold-layout #cloudRec #start\{min-height:64px/);
assert(!smokeMain.classList.contains('hold-layout'));
smokeApp.setWorkflow(true);assert(smokeMain.classList.contains('hold-layout'));
smokeNodes.get('continuousMode').onclick();assert(!smokeMain.classList.contains('hold-layout'));
smokeNodes.get('holdMode').onclick();assert(smokeMain.classList.contains('hold-layout'));
smokeApp.setWorkflow(false);assert(!smokeMain.classList.contains('hold-layout'));
console.log('Bottom hold-to-talk placement, larger thumb target, continuous and summary layout restoration passed.');

// A fresh page defaults to auto-send, but does not send without a confirmed
// destination, and a deliberate OFF or safety stop survives a mode switch.
const defaultAuto=heldMock();await flushTick();defaultAuto.app.setWorkflow(true);
assert(defaultAuto.app.state().liveArmed);
assert.equal(defaultAuto.nodes.get('liveAuto').getAttribute('aria-pressed'),'true');
await defaultAuto.app.holdStart();defaultAuto.tick();const withoutBle=defaultAuto.app.holdStop();await flushTick();await defaultAuto.result('心不全の急性増悪。');await withoutBle;
assert.equal(defaultAuto.app.getRows()[0].text,'心不全の急性増悪');
assert.equal(defaultAuto.app.getRows()[0].state,'unsent');assert.equal(defaultAuto.sendCalls.length,0);assert(!defaultAuto.app.state().liveArmed);
defaultAuto.app.setWorkflow(false);defaultAuto.app.setWorkflow(true);assert(!defaultAuto.app.state().liveArmed);
defaultAuto.app.arm();defaultAuto.nodes.get('liveAuto').onclick();assert(!defaultAuto.app.state().liveArmed);
defaultAuto.app.setWorkflow(false);defaultAuto.app.setWorkflow(true);assert(!defaultAuto.app.state().liveArmed);
defaultAuto.app.releaseWarmMic();
const punct = new Function(client.slice(client.indexOf('function normalizeNoteEndings'),client.indexOf('function splitLiveSentences'))+';return normalizeNoteEndings')();
assert.equal(punct('既往歴、コロン。'),'既往歴：');assert.equal(punct('フロセミド40 mgかける2。'),'フロセミド40 mg×2。');assert.equal(punct('フロセミド2アンかける2。'),'フロセミド2A×2。');assert.equal(punct('フロセミド2アンプル×2'),'フロセミド2A×2');assert.equal(punct('アンプルで投与'),'アンプルで投与');assert.equal(punct('2アンカロン'),'2アンカロン');
assert.equal(punct('コロンビア出身'),'コロンビア出身');assert.equal(punct('声をかける2人'),'声をかける2人');assert.equal(punct('救急病棟入室。'),'救急病棟入室');assert.equal(punct('ニトロ血圧スケール指示。'),'ニトロ血圧スケール指示');
assert.equal(punct('心不全の急性増悪。\n下腿浮腫なし。\n退院後外来フォロー予定。'), '心不全の急性増悪\n下腿浮腫なし\n退院後外来フォロー予定');
assert.equal(punct('胸痛なし。呼吸困難なし。'), '胸痛なし。呼吸困難なし');
assert.equal(punct('完全房室ブロック。'), '完全房室ブロック');
assert.equal(punct('完全房室ブロック。\n右脚ブロック。\n一時的体外式ペースメーカー留置。'), '完全房室ブロック\n右脚ブロック\n一時的体外式ペースメーカー留置');
assert.equal(punct('完全房室ブロックを認めました。'), '完全房室ブロックを認めました。');
assert.equal(punct('完全房室ブロック。一時的体外式ペースメーカー留置。'), '完全房室ブロック。一時的体外式ペースメーカー留置');
assert.equal(punct('完全房室ブロック？'), '完全房室ブロック？');

assert.equal(punct('利尿薬の静脈内投与を開始した。\n胸痛は認めない。'), '利尿薬の静脈内投与を開始した。\n胸痛は認めない。');
console.log('Default live auto-send, disconnection safeguard, explicit OFF persistence and nominal-ending punctuation passed.');


// A single recording control supports normal release, swipe-lock, and a
// deliberate second tap. A cancelled pointer must never upload a clip.
const gesture=heldMock();await flushTick();gesture.app.setWorkflow(true);gesture.app.arm();
const mic=gesture.nodes.get('start'),evt=(y,id=1)=>({pointerId:id,clientY:y,button:0,isPrimary:true,preventDefault(){}});
assert.equal(gesture.nodes.get('label').textContent,'長押し');assert(gesture.nodes.get('liveDraft').hidden);
mic.onpointerdown(evt(350));await flushTick();gesture.tick();assert(gesture.app.state().recording);assert(!gesture.nodes.get('liveDraft').hidden);
gesture.winEvents.get('pointermove')(evt(325));assert(!gesture.app.state().locked);
gesture.winEvents.get('pointermove')(evt(285));assert(gesture.app.state().locked);assert(mic.classList.contains('locked'));
gesture.winEvents.get('pointerup')(evt(285));mic.onlostpointercapture(evt(285));
assert(gesture.app.state().recording);assert.equal(gesture.uploads.length,0);
gesture.tick();mic.onpointerdown(evt(350,2));gesture.winEvents.get('pointerup')(evt(350,2));await flushTick();
assert(!gesture.app.state().recording);assert(!gesture.app.state().locked);assert.equal(gesture.uploads.length,1);assert(!gesture.nodes.get('liveDraft').hidden);
await gesture.result('長押し録音です。');await flushTick();assert.deepEqual(gesture.sendCalls,['長押し録音です。']);assert(gesture.nodes.get('liveDraft').hidden);
assert.equal(gesture.nodes.get('liveList').children[0].children[0].children[1].textContent,'✓');
mic.onpointerdown(evt(350,3));await flushTick();gesture.tick();gesture.winEvents.get('pointerup')(evt(350,3));await flushTick();
assert.equal(gesture.uploads.length,2);await gesture.result('通常の録音です。');await flushTick();assert.equal(gesture.sendCalls.length,2);
mic.onpointerdown(evt(350,4));await flushTick();gesture.tick();gesture.winEvents.get('pointermove')(evt(280,4));gesture.winEvents.get('pointercancel')(evt(280,4));await flushTick();
assert(!gesture.app.state().recording);assert.equal(gesture.uploads.length,2);
mic.onpointerdown(evt(350,5));await flushTick();gesture.tick();gesture.winEvents.get('pointermove')(evt(280,5));gesture.winEvents.get('pointerup')(evt(280,5));assert(gesture.app.state().locked);
gesture.doc.hidden=true;gesture.events.get('visibilitychange')();await flushTick();assert(!gesture.app.state().recording);assert(!gesture.app.state().warm);assert.equal(gesture.uploads.length,2);
assert(!html.includes('長押しして話す · 音声は離した後に送信'));assert(!html.includes('id="liveDraftLabel"'));assert.match(html,/id="liveAuto" class="switch" aria-pressed="true"><span>自動送信<\/span><span class="toggle-mark"/);
console.log('Chat bubbles, conditional typing indicator, small accessible mode toggles, swipe-to-lock, tap-to-finish, normal release and cancel safety passed.');


// A reload of earlier preferences cannot re-enable background proofreading
// or a cloud microphone in the text-send tab.
const textOnly=heldMock({care:true,source:'cloud',nativeVersion:1,speedDefaultVersion:1,holdProof:true});await flushTick();
assert(textOnly.nodes.get('cloudRec').hidden);assert(!textOnly.nodes.get('editor').hidden);assert(!textOnly.app.proofActive());
const textField=textOnly.nodes.get('field');textField.value='胸水中流';textField.oninput();await flushTick();
assert.equal(textOnly.proofCalls.length,0);assert.equal(textOnly.app.getOutput(),'胸水中流');
assert(!textOnly.nodes.get('proof').disabled);await textOnly.nodes.get('proof').onclick();await flushTick();
assert.equal(textOnly.proofCalls.length,1);assert(!textOnly.nodes.get('nativeOut').hidden);assert.equal(textOnly.app.getOutput(),'');
await textOnly.finishProof('胸水貯留');assert.equal(textOnly.app.getOutput(),'胸水貯留');assert(!textOnly.app.proofActive());
textField.value='下腿浮腫';textField.oninput();await flushTick();
assert.equal(textOnly.app.getOutput(),'下腿浮腫');assert.equal(textOnly.proofCalls.length,1);assert(textOnly.nodes.get('nativeOut').hidden);
textOnly.app.setWorkflow(true);assert(!textOnly.nodes.get('cloudRec').hidden);assert.equal(textOnly.nodes.get('liveProof').getAttribute('aria-pressed'),'true');
textOnly.app.setWorkflow(false);assert(textOnly.nodes.get('cloudRec').hidden);assert(!textOnly.app.proofActive());
console.log('Saved legacy preferences cannot trigger automatic text proofreading; manual tap, raw editing and independent voice options passed.');

// Separate referral API: full text, author instructions, same origin / authentication, no storage.
let referralUpstream;
globalThis.fetch=async(url,opts)=>{
 referralUpstream={url,body:JSON.parse(opts.body)};
 return Response.json({status:"completed",output:[{content:[{type:"output_text",text:"平素より大変お世話になっております。\n\n心不全。"}]}],usage:{input_tokens:100,output_tokens:10}})
};
assert.equal((await worker.fetch(req('/referral',{text:'心不全'},'https://evil.test'),env)).status,403);
assert.equal((await worker.fetch(new Request(site+'/referral',{method:'POST'}),env)).status,403);
assert.equal((await worker.fetch(req('/referral',{text:'心不全'}),{})).status,503);
assert.equal((await worker.fetch(req('/referral',{text:' '.repeat(50)}),env)).status,400);
assert.equal((await worker.fetch(req('/referral',{text:'心'.repeat(6001)}),env)).status,400);
const fullInput='心不全についての架空の経過。'.repeat(100);
const referralResponse=await(await worker.fetch(req('/referral',{text:fullInput,model:'gpt-5.4'}),env)).json();
assert.equal(referralUpstream.url,'https://api.openai.com/v1/responses');
assert.equal(referralUpstream.body.input,fullInput);assert.equal(referralUpstream.body.store,false);
assert.equal(referralUpstream.body.model,'gpt-5.4');assert.match(referralUpstream.body.instructions,/平素より大変お世話になっております/);
assert.match(referralUpstream.body.instructions,/時系列/);assert.match(referralUpstream.body.instructions,/日本語の正式医学用語/);
assert.match(referralResponse.text,/心不全。$/); // do not apply chart-note punctuation stripping to letters
assert.match(html,/id="documentActions"[^>]*><button id="proof"[^>]*>校閲<\/button><button id="referral"[^>]*>紹介状作成<\/button>/);

const letters=heldMock();await flushTick();letters.app.arm();
const letterField=letters.nodes.get('field'),letterResult=letters.nodes.get('corrected'),letterButton=letters.nodes.get('referral');
letterField.value='12月1日心不全入院 EF35%';letterField.oninput();await flushTick();
assert.equal(letters.referralCalls.length,0);assert(!letterButton.disabled);
let gen=letterButton.onclick();await flushTick();letters.nodes.get('no').onclick();await gen;assert.equal(letters.referralCalls.length,0);
gen=letterButton.onclick();await flushTick();letters.nodes.get('yes').onclick();await flushTick();
assert.equal(letters.referralCalls.length,1);assert.equal(letters.proofCalls.length,0);
assert.equal(letters.app.getOutput(),'');assert(letters.nodes.get('send').disabled);
await letters.finishReferral('平素より大変お世話になっております。\n\n12月1日に心不全で入院され、左室駆出率は35%でした。');await gen;
assert.equal(letters.nodes.get('nativeTitle').textContent,'紹介状案');assert.equal(letterField.value,'12月1日心不全入院 EF35%');
assert(letters.app.getOutput().includes('平素より'));assert.equal(letters.sendCalls.length,0);assert(!letters.nodes.get('send').disabled);
gen=letterButton.onclick();await flushTick();letters.nodes.get('yes').onclick();await flushTick();
await letters.finishReferral('12月1日に入院。駆出率53%。【要確認：原文】');await gen;
assert(!letters.nodes.get('send').disabled);assert.equal(letters.app.getOutput(),'');
assert.equal(letters.app.getManualOutput(),'12月1日に入院。駆出率53%。【要確認：原文】');
assert(!letters.nodes.get('numberReview').hidden);
letters.nodes.get('send').onclick();assert.equal(letters.sendCalls.at(-1),letters.app.getManualOutput());
letters.nodes.get('reviewNumbers').onclick();assert.equal(letters.app.getOutput(),''); // uncertainty still blocks automatic output
assert(!letters.nodes.get('send').disabled);
letterResult.value='12月1日に心不全で入院。駆出率35%。';letterResult.oninput();assert.equal(letters.app.getOutput(),letterResult.value);
gen=letterButton.onclick();await flushTick();letters.nodes.get('yes').onclick();await flushTick();
letterField.value='別の架空症例';letterField.oninput();await letters.finishReferral('古い結果');await gen;
assert.equal(letters.app.getOutput(),'別の架空症例');assert(letters.nodes.get('nativeOut').hidden);
await letters.nodes.get('proof').onclick();await flushTick();assert.equal(letters.proofCalls.length,1);await letters.finishProof('別の架空症例');assert.equal(letters.nodes.get('nativeTitle').textContent,'校閲結果');
assert.equal(letters.sendCalls.length,1);
console.log('Referral: explicit manual transfer allows warnings and preserves markers; automatic output remains guarded, stale results rejected.');
// Ordinary proofreading also retains numeric warnings while permitting manual send.
letterField.value='EF35%';letterField.oninput();await letters.nodes.get('proof').onclick();await flushTick();
await letters.finishProof('EF53%');assert(!letters.nodes.get('numberReview').hidden);
assert.equal(letters.app.getOutput(),'');assert.equal(letters.app.getManualOutput(),'EF53%');assert(!letters.nodes.get('send').disabled);
letters.nodes.get('send').onclick();assert.equal(letters.sendCalls.at(-1),'EF53%');
console.log('Text proofreading: unacknowledged numeric warnings remain visible and manual transmission works.');


// Locked hold switches to realtime only after the swipe. The local prefix
// precedes all streamed finals, even when its file API returns later.
const locked=heldMock(undefined,true);await flushTick();locked.app.setWorkflow(true);locked.app.arm();
const lockButton=locked.nodes.get('start');
lockButton.onpointerdown(evt(350,10));await flushTick();locked.tick();
assert.equal(locked.rtcStats().tokenCalls,0);assert.equal(locked.uploads.length,0);
locked.winEvents.get('pointermove')(evt(280,10));locked.winEvents.get('pointerup')(evt(280,10));await flushTick();await flushTick();
assert(locked.app.state().streaming);assert(locked.app.state().recording);assert.equal(locked.rtcStats().tokenCalls,1);assert.equal(locked.rtcStats().rtcCalls,1);
assert.equal(locked.uploads.length,1);assert.equal(locked.clones[0].enabled,true);assert.equal(locked.sendCalls.length,0);
locked.tick();assert(!locked.nodes.get('liveCommit').hidden);assert(!locked.nodes.get('liveCommit').disabled);
locked.nodes.get('liveCommit').onclick();assert.equal(locked.peers[0].commits.length,1);
locked.rtEvent({type:'input_audio_buffer.committed',item_id:'rt1',previous_item_id:null});
locked.rtEvent({type:'conversation.item.input_audio_transcription.delta',item_id:'rt1',delta:'途中の文字',event_id:'d1'});
assert(!locked.nodes.get('liveInterim').hidden);assert.equal(locked.nodes.get('liveInterim').textContent,'途中の文字');assert.equal(locked.sendCalls.length,0);
locked.rtEvent({type:'conversation.item.input_audio_transcription.completed',item_id:'rt1',transcript:'固定後の文です。'});
assert.equal(locked.sendCalls.length,0);await locked.result('固定前の文です。');await flushTick();
assert.deepEqual(locked.sendCalls,['固定前の文です。','固定後の文です。']);assert(locked.app.state().recording);assert(locked.nodes.get('liveInterim').hidden);
locked.tick();locked.nodes.get('liveCommit').onclick();
locked.rtEvent({type:'input_audio_buffer.committed',item_id:'rt2',previous_item_id:'rt1'});
locked.rtEvent({type:'conversation.item.input_audio_transcription.completed',item_id:'rt2',transcript:'続く文です。'});await flushTick();
assert.deepEqual(locked.sendCalls,['固定前の文です。','固定後の文です。','続く文です。']);
await locked.app.holdStop();assert(!locked.app.state().recording);assert(!locked.app.state().held);assert.equal(locked.clones[0].stopped,true);assert.equal(locked.uploads.length,1);assert(locked.app.state().liveArmed);
const hybridMetrics=locked.app.getRows()[0].recordingMetrics;assert.equal(hybridMetrics.audio.length,2);assert(!hybridMetrics.open&&!hybridMetrics.pending);assert(locked.app.getRows().every(r=>r.recordingMetrics===hybridMetrics));locked.nodes.get('liveList').children[1].children[1].onclick();assert.match(locked.nodes.get('liveInfoRoute').textContent,/音声認識 ¥[0-9.]+[\s\S]*長押し録音 0\.5秒 ¥0\.006[\s\S]*リアルタイム [0-9.]+秒 ¥[0-9.]+[\s\S]*合計/);assert(Math.abs([...locked.prefsStorage.costs.values()].reduce((n,x)=>n+Number(x),0)-hybridMetrics.audio.reduce((n,x)=>n+x.cost*150,0))<1e-10);locked.nodes.get('closeLiveInfo').onclick();
await locked.app.holdStart();locked.tick();const ordinary=locked.app.holdStop();await flushTick();assert.equal(locked.rtcStats().tokenCalls,1);await locked.result('次の通常録音です。');await ordinary;
assert.deepEqual(locked.sendCalls,['固定前の文です。','固定後の文です。','続く文です。','次の通常録音です。']);
locked.app.releaseWarmMic();
// If a user stops during negotiation, preserve the entire local clip and never
// activate the streaming track after the stop.
const negotiating=heldMock(undefined,true);await flushTick();negotiating.app.setWorkflow(true);negotiating.app.arm();const resumeToken=negotiating.delayToken();
const nButton=negotiating.nodes.get('start');nButton.onpointerdown(evt(350,11));await flushTick();negotiating.tick();
negotiating.winEvents.get('pointermove')(evt(280,11));negotiating.winEvents.get('pointerup')(evt(280,11));await flushTick();
assert.equal(negotiating.rtcStats().tokenCalls,1);assert.equal(negotiating.uploads.length,0);assert.equal(negotiating.clones[0].enabled,false);
const nStop=negotiating.app.holdStop();await flushTick();assert.equal(negotiating.uploads.length,1);assert(negotiating.clones[0].stopped);
resumeToken();await flushTick();assert.equal(negotiating.rtcStats().rtcCalls,0);
await negotiating.result('接続中に終了しました。');await nStop;assert.deepEqual(negotiating.sendCalls,['接続中に終了しました。']);negotiating.app.releaseWarmMic();
console.log('Swipe-lock realtime: local prefix ordering, visible deltas, automatic sends while held, return to ordinary holds, and stop during negotiation checked.');

// In manual mode, locked streaming displays and retains finals but never sends.
const lockManual=heldMock(undefined,true);await flushTick();lockManual.app.setWorkflow(true);lockManual.app.arm();lockManual.app.setProof(true);lockManual.nodes.get('liveAuto').onclick();
const lmButton=lockManual.nodes.get('start');lmButton.onpointerdown(evt(350,12));await flushTick();lockManual.tick();
lockManual.winEvents.get('pointermove')(evt(280,12));lockManual.winEvents.get('pointerup')(evt(280,12));await flushTick();await flushTick();
assert(lockManual.app.state().streaming);await lockManual.result('固定前です。');assert.equal(lockManual.proofCalls.length,1);await lockManual.finishProof('固定前です。');lockManual.tick();lockManual.nodes.get('liveCommit').onclick();
lockManual.rtEvent({type:'input_audio_buffer.committed',item_id:'manual1',previous_item_id:null});
lockManual.rtEvent({type:'conversation.item.input_audio_transcription.completed',item_id:'manual1',transcript:'固定中です。'});await flushTick();assert.equal(lockManual.proofCalls.length,2);assert.equal(lockManual.proofCalls[1].context,'固定前です。');await lockManual.finishProof('固定中です。');
assert.equal(lockManual.sendCalls.length,0);assert.deepEqual(lockManual.app.getRows().map(v=>v.state),['unsent','unsent']);
await lockManual.app.holdStop();assert(!lockManual.app.state().held);lockManual.app.releaseWarmMic();
// Background during fixed recording aborts streaming and local uploads, disarms
// auto-send, and closes the clone; subsequent late realtime events are ignored.
const lockBg=heldMock(undefined,true);await flushTick();lockBg.app.setWorkflow(true);lockBg.app.arm();
lockBg.nodes.get('start').onpointerdown(evt(350,13));await flushTick();lockBg.tick();lockBg.winEvents.get('pointermove')(evt(280,13));lockBg.winEvents.get('pointerup')(evt(280,13));await flushTick();await flushTick();
assert(lockBg.app.state().streaming);lockBg.doc.hidden=true;lockBg.events.get('visibilitychange')();await flushTick();
assert(!lockBg.app.state().held);assert(!lockBg.app.state().liveArmed);assert(lockBg.clones[0].stopped);assert.equal(lockBg.sendCalls.length,0);
lockBg.rtEvent({type:'conversation.item.input_audio_transcription.completed',item_id:'late',transcript:'送ってはいけない'});await flushTick();assert.equal(lockBg.sendCalls.length,0);
await lockBg.result('遅れた固定前');await flushTick();assert.equal(lockBg.sendCalls.length,0);
console.log('Locked realtime manual mode and background cancellation safety passed.');

// Settings are global, match the real recording/document controls, and save
// on change from either tab without turning a manual send into auto-send.
const hintsCfg=heldMock({terms:'心筋生検、PCI',nativeVersion:1,speedDefaultVersion:1});await flushTick();
hintsCfg.nodes.get('pref').onclick();const hintBox=hintsCfg.nodes.get('terms');
assert.equal(hintBox.value,'心筋生検、PCI');assert(!settingsHtml.includes('標準ヒントを追加'));assert(!html.includes('addDefaultTerms'));
hintBox.value='';hintBox.oninput();assert.equal(hintsCfg.app.getPrefs().terms,'');
hintBox.value='心筋生検、LVEF';hintBox.oninput();assert.equal(hintsCfg.app.getPrefs().terms,'心筋生検、LVEF');
hintsCfg.nodes.get('save').onclick();hintsCfg.nodes.get('pref').onclick();assert.equal(hintBox.value,'心筋生検、LVEF');

const cfg=heldMock({recordMode:'hold',holdProof:false,proofModel:'gpt-5.4',pause:1500,delay:'low',terms:'PCI',nativeVersion:1,speedDefaultVersion:1});await flushTick();
cfg.nodes.get('pref').onclick();
assert(cfg.nodes.get('settings').open);assert.equal(cfg.nodes.get('holdMode').getAttribute('aria-pressed'),'true');
assert.equal(cfg.nodes.get('continuousMode').getAttribute('aria-pressed'),'false');
assert(!cfg.nodes.get('recordModes').hidden);assert(!cfg.nodes.get('cloudSettings').hidden);
assert(cfg.nodes.get('encoding').disabled&&cfg.nodes.get('encodingMac').disabled&&cfg.nodes.get('encodingHex').disabled&&cfg.nodes.get('speed').disabled);
assert.match(cfg.nodes.get('deviceSettingsState').textContent,/Bluetooth接続後/);
assert.equal(cfg.nodes.get('apiState').textContent,'接続済み');
assert.equal(cfg.nodes.get('apiState').dataset.state,'ready');
for(const id of ['apiPanel','otaPanel','usagePanel','audioDetails'])assert.equal(cfg.nodes.get(id).open,false,'collapsed '+id);
assert(cfg.nodes.get('settingsUpdateJump').hidden);
assert.equal(cfg.nodes.get('settingsScroll').scrollTop,0);
cfg.nodes.get('continuousMode').onclick();
assert.equal(cfg.nodes.get('continuousMode').getAttribute('aria-pressed'),'true');assert.equal(cfg.app.getPrefs().recordMode,'continuous');
cfg.nodes.get('holdProof').value='on';cfg.nodes.get('holdProof').onchange();
cfg.nodes.get('delay').value='medium';cfg.nodes.get('delay').onchange();
cfg.nodes.get('pause').value='1000';cfg.nodes.get('pause').onchange();
assert.equal(cfg.app.getPrefs().idleStop,20);cfg.nodes.get('idleStop').value='45';cfg.nodes.get('idleStop').onchange();
cfg.nodes.get('proofModel').value='gpt-5.4-mini';cfg.nodes.get('proofModel').onchange();
cfg.nodes.get('terms').value='LVEF、PCI';cfg.nodes.get('terms').oninput();
for(const model of ['gpt-6.2-sol','auto','auto-jev','gpt-5.4-mini']){cfg.nodes.get('proofModel').value=model;cfg.nodes.get('proofModel').onchange();assert.equal(cfg.app.getPrefs().proofModel,model);assert.equal(cfg.nodes.get('proofModelHelp').hidden,model==='gpt-5.4-mini')}
cfg.nodes.get('proofModel').value='auto-jev';cfg.nodes.get('proofModel').onchange();assert.match(cfg.nodes.get('proofModelHelp').textContent,/更新が必要/);cfg.nodes.get('proofModel').value='gpt-5.4-mini';cfg.nodes.get('proofModel').onchange();
const savedCfg=JSON.parse(cfg.prefsStorage.value);assert.equal(savedCfg.recordMode,'continuous');assert.equal(savedCfg.holdProof,true);assert.equal(savedCfg.proofModel,'gpt-5.4-mini');assert.equal(savedCfg.pause,1000);assert.equal(savedCfg.idleStop,45);assert.equal(savedCfg.delay,'medium');assert.equal(savedCfg.terms,'LVEF、PCI');
cfg.nodes.get('save').onclick();assert(!cfg.nodes.get('settings').open);cfg.app.setWorkflow(true);
assert(!cfg.app.usesHold());assert.equal(cfg.nodes.get('liveProof').getAttribute('aria-pressed'),'true');
cfg.nodes.get('liveProof').onclick();assert.equal(cfg.app.getPrefs().holdProof,false);
cfg.nodes.get('pref').onclick();assert.equal(cfg.nodes.get('holdProof').value,'off');
cfg.nodes.get('holdMode').onclick();assert(cfg.app.usesHold());assert.match(cfg.nodes.get('recordModeHelp').textContent,/上スワイプ/);
assert(settingsHtml.indexOf('id="audioSettingsGroup"')<settingsHtml.indexOf('id="pcInputGroup"'));
assert(settingsHtml.indexOf('id="pcInputGroup"')<settingsHtml.indexOf('id="apiPanel"'));
assert(settingsHtml.indexOf('id="save"')<settingsHtml.indexOf('id="settingsScroll"'));
assert.match(html,/#otaPanel\.is-priority\{order:-1/);
assert.match(settingsHtml,/校閲・紹介状生成のモデル/);assert.match(settingsHtml,/文確定までの無音時間/);
assert(!settingsHtml.includes('無音・入力停止'));assert(!settingsHtml.includes('音声入力の設定'));assert.match(settingsHtml,/変更は自動保存/);
console.log('Settings: globally available current recording selection, persistence, UI toggle synchronization, clear hardware availability and labels, no hidden stale input-mode settings.');

// Inactivity is independent of the utterance commit clock. No speech at all
// closes both streaming variants automatically, without committing empty audio.
const rtFees=heldMock({recordMode:'continuous',holdProof:true,proofModel:'auto-jev',nativeVersion:1,speedDefaultVersion:1,testSupportsSol:true,testJev:true},true);
await flushTick();rtFees.app.setWorkflow(true);rtFees.app.arm();
const rtFeesStart=rtFees.app.start();rtFees.nodes.get('yes').onclick();await rtFeesStart;
const rtText='文一です。文二です。';
rtFees.setProof({text:rtText,model:'jev-1.16.0',route:'fast-pass',judge:'jev',judgeStatus:'passed',judgeUsage:{inputTokens:500},cost:.000021,costComplete:true,costBreakdown:{judge:.000021,proof:0,judgeComplete:true,proofComplete:true}});
rtFees.tick();rtFees.rtEvent({type:'input_audio_buffer.committed',item_id:'fee1',previous_item_id:null});rtFees.rtEvent({type:'conversation.item.input_audio_transcription.completed',item_id:'fee1',transcript:rtText});await flushTick();
assert.equal(rtFees.app.getRows().length,2);const rtRecord=rtFees.app.getRows()[0].recordingMetrics;assert.equal(rtFees.app.getRows()[1].recordingMetrics,rtRecord);assert.equal(rtRecord.reviews.length,1);assert(rtRecord.open);
rtFees.nodes.get('liveList').children[0].children[1].onclick();assert.match(rtFees.nodes.get('liveInfoRoute').textContent,/録音単位の概算（途中集計）/);rtFees.nodes.get('closeLiveInfo').onclick();
rtFees.nodes.get('liveCommit').onclick();rtFees.rtEvent({type:'input_audio_buffer.committed',item_id:'fee2',previous_item_id:'fee1'});
rtFees.setProof({text:'心電図です。',model:'gpt-6.2-sol',route:'sol-review',judge:'jev',judgeStatus:'uncertain',judgeUsage:{inputTokens:500},usage:{inputTokens:1000,outputTokens:100},cost:.003021,costComplete:true,costBreakdown:{judge:.000021,proof:.003,judgeComplete:true,proofComplete:true}});
rtFees.rtEvent({type:'conversation.item.input_audio_transcription.completed',item_id:'fee2',transcript:'心電図です。'});await flushTick();await rtFees.app.stop(false);
assert.equal(rtRecord.audio.length,1);assert.equal(rtRecord.reviews.length,2);assert(!rtRecord.open&&!rtRecord.pending);assert(rtFees.app.getRows().every(r=>r.recordingMetrics===rtRecord));
rtFees.nodes.get('liveList').children[2].children[1].onclick();assert.match(rtFees.nodes.get('liveInfoRoute').textContent,/Jev ¥0\.006[\s\S]*6\.2 Sol ¥0\.450[\s\S]*合計/);
const rtExpected=(rtRecord.audio[0].cost+.003042)*150;assert(rtFees.nodes.get('liveInfoRoute').textContent.includes('合計 ¥'+rtExpected.toFixed(3)));assert(Math.abs([...rtFees.prefsStorage.costs.values()].reduce((n,x)=>n+Number(x),0)-rtExpected)<1e-10);rtFees.nodes.get('closeLiveInfo').onclick();
console.log('Recording cost details: file, hybrid and realtime totals, Jev/Sol split, shared rows and monthly no-double-count passed.');

const idleContinuous=heldMock({recordMode:'continuous',idleStop:10,nativeVersion:1,speedDefaultVersion:1},true);
await flushTick();idleContinuous.app.setWorkflow(true);idleContinuous.app.arm();idleContinuous.silence();
const cStart=idleContinuous.app.start();idleContinuous.nodes.get('yes').onclick();await cStart;
assert(idleContinuous.app.state().recording);assert.equal(idleContinuous.rtcStats().rtcCalls,1);
idleContinuous.tick(285);assert(idleContinuous.app.state().recording);
idleContinuous.tick(2);await flushTick();
assert(!idleContinuous.app.state().recording);assert(!idleContinuous.app.state().finishing);
assert.equal(idleContinuous.peers[0].commits.length,0);assert.equal(idleContinuous.peers[0].connectionState,'closed');
assert(idleContinuous.tracks[0].stopped);assert.match(idleContinuous.nodes.get('msg').textContent,/10秒間音声がない/);
idleContinuous.tick(2000);assert.equal(idleContinuous.rtcStats().rtcCalls,1);

// Voice resets the idle deadline; a sentence commit does not. On idle expiry
// retain the final text and close the peer, without reopening or uploading a
// duplicate prefix. The cold start silence case is covered separately below.
const idleLocked=heldMock({recordMode:'hold',idleStop:20,nativeVersion:1,speedDefaultVersion:1},true);
await flushTick();idleLocked.app.setWorkflow(true);idleLocked.app.arm();idleLocked.silence();
idleLocked.nodes.get('start').onpointerdown(evt(350,20));await flushTick();
idleLocked.winEvents.get('pointermove')(evt(280,20));idleLocked.winEvents.get('pointerup')(evt(280,20));await flushTick();await flushTick();
assert(idleLocked.app.state().streaming);assert.equal(idleLocked.uploads.length,0);
idleLocked.tick(490);assert(idleLocked.app.state().recording);
idleLocked.speak();idleLocked.tick(15);idleLocked.silence();
idleLocked.tick(60);assert.equal(idleLocked.peers[0].commits.length,1);
idleLocked.rtEvent({type:'input_audio_buffer.committed',item_id:'idle1',previous_item_id:null});
idleLocked.rtEvent({type:'conversation.item.input_audio_transcription.completed',item_id:'idle1',transcript:'無音終了前の確定文です。'});await flushTick();
idleLocked.tick(510);assert(idleLocked.app.state().recording);
idleLocked.tick(3);await flushTick();
assert(!idleLocked.app.state().recording);assert(!idleLocked.app.state().held);assert(idleLocked.clones[0].stopped);
assert(idleLocked.tracks[0].stopped);assert.equal(idleLocked.peers[0].commits.length,1);
assert.deepEqual(idleLocked.sendCalls,['無音終了前の確定文です。']);assert.match(idleLocked.nodes.get('msg').textContent,/20秒間音声がない/);
idleLocked.tick(2000);assert.equal(idleLocked.rtcStats().rtcCalls,1);

// A locked gesture that never acquires an audio token is also stopped by the
// idle timer, and will not create a late peer or upload a silent local file.
const idleNegotiation=heldMock({recordMode:'hold',idleStop:10,nativeVersion:1,speedDefaultVersion:1},true);
await flushTick();idleNegotiation.app.setWorkflow(true);idleNegotiation.app.arm();idleNegotiation.silence();
const releaseIdleToken=idleNegotiation.delayToken();idleNegotiation.nodes.get('start').onpointerdown(evt(350,21));await flushTick();
idleNegotiation.winEvents.get('pointermove')(evt(280,21));idleNegotiation.winEvents.get('pointerup')(evt(280,21));await flushTick();
idleNegotiation.tick(287);await flushTick();assert(!idleNegotiation.app.state().held);assert(idleNegotiation.clones[0].stopped);assert(idleNegotiation.tracks[0].stopped);
releaseIdleToken();await flushTick();assert.equal(idleNegotiation.rtcStats().rtcCalls,0);assert.equal(idleNegotiation.uploads.length,0);

const badIdle=heldMock({idleStop:0,nativeVersion:1,speedDefaultVersion:1});await flushTick();assert.equal(badIdle.app.getPrefs().idleStop,20);
console.log('Idle shutdown: 10/20 second elapsed thresholds, voice reset, commit independence, final retention, no silent upload or reconnect, negotiation cancellation, saved and invalid defaults passed.');
// Continuous mode hidden during a pending token request: no SDP or media
// connection is opened after the view has been backgrounded.
const hiddenStart=heldMock({recordMode:'continuous',nativeVersion:1,speedDefaultVersion:1},true);
await flushTick();hiddenStart.app.setWorkflow(true);hiddenStart.app.arm();
const releaseHiddenToken=hiddenStart.delayToken();
const hiddenStartTask=hiddenStart.app.start();hiddenStart.nodes.get('yes').onclick();await flushTick();
assert.equal(hiddenStart.rtcStats().tokenCalls,1);hiddenStart.doc.hidden=true;hiddenStart.events.get('visibilitychange')();
assert(hiddenStart.tracks[0].stopped);
releaseHiddenToken();await hiddenStartTask;assert.equal(hiddenStart.rtcStats().rtcCalls,0);assert(!hiddenStart.app.state().recording);
console.log('Continuous startup cancellation closes microphone and prevents late API connection.');

// Unit normalization is transcription/formatting only, not clinical conversion.
const normalizeMedicalUnits=new Function(client.slice(client.indexOf('function normalizeMedicalUnits('),client.indexOf('function numberTokens('))+';return normalizeMedicalUnits')();
for(const [raw,expected] of [
 ['尿量1350ミリリットルパーデイ','尿量1350 mL/day'],
 ['尿量1,350ミリリットル パー デイ。','尿量1,350 mL/day。'],
 ['尿量1350ml/日','尿量1350 mL/day'],
 ['5ミリグラムパーデー','5 mg/day'],
 ['酸素3リットルパーミニット','酸素3 L/min'],
 ['平均血圧70ミリメートル水銀柱','平均血圧70 mmHg'],
 ['0.1マイクログラムパーキログラムパーミニット','0.1 μg/kg/min'],
 ['血糖120ミリグラムパーデシリットル','血糖120 mg/dL'],
 ['0.5ミリリットルパーアワー','0.5 mL/h'],
 ['EF35パーセント','EF35%'],
 ['5ミリ','5ミリ'],
 ['5ミリリットル','5 mL'],
 ['【要確認：5ミリリットルパーデイ】','【要確認：5ミリリットルパーデイ】'],
 ['尿量なし','尿量なし'],
 ['体重60kg','体重60 kg'],
 ['BMI21.5','BMI21.5']
]){
 assert.equal(normalizeMedicalUnits(raw),expected,raw);
 assert.equal(normalizeMedicalUnits(expected),expected,'idempotence: '+expected);
}
for(const [a,b] of [
 ['尿量1350ミリリットルパーデイ','尿量1350 mL/day'],
 ['0.1マイクログラムパーキログラムパーミニット','0.10 μg/kg/min'],
 ['三ミリグラム','3 mg'],
 ['血圧120/80mmHg','血圧120/80 mmHg'],
 ['10センチメートル水柱','10 cmH2O']
])assert.equal(numericReview(a,b),null,a);
for(const [a,b] of [
 ['尿量1350 mL/day','尿量1350 mL/h'],
 ['5 mg','5 μg'],
 ['0.1 μg/kg/min','0.1 μg/min'],
 ['5 mL','5'],
 ['5','5 mg'],
 ['5 mg、10','5、10 mg']
])assert(numericReview(a,b),a+' → '+b);
// A model that still emits the spoken-out unit is fixed at the server boundary.
globalThis.fetch=async(url,options)=>{
 const body=JSON.parse(options.body);assert.match(body.instructions,/尿量1350ミリリットルパーデイ→尿量1350 mL\/day/);
 return Response.json({status:'completed',output:[{content:[{type:'output_text',text:'尿量1350ミリリットルパーデイ'}]}],usage:{input_tokens:100,output_tokens:10}});
};
for(const endpoint of ['/proof','/referral']){
 const result=await (await worker.fetch(req(endpoint,{text:'尿量1350ミリリットルパーデイ'}),env)).json();
 assert.equal(result.text,'尿量1350 mL/day');
}
console.log('Medical units: exact spoken example, rate/denominator normalization, idempotence, no inferred units, unchanged warning markers, unit mismatch safety and server fallback passed.');

// OTA package parsing, framing and status: a local file only; old/oversized/damaged packages rejected.
const otaParser=new Function(client.slice(client.indexOf('function parseOtaPackage('),client.indexOf('// A console release is public'))+';return {parseOtaPackage,otaDataFrame,otaStatusParse}')();
const manifestBytes=new Uint8Array(54+70+32768),manifestView=new DataView(manifestBytes.buffer);
manifestBytes.set(new TextEncoder().encode('ATOMC124'));manifestView.setUint32(8,1,true);manifestView.setUint32(12,1002,true);manifestView.setUint32(16,32768,true);manifestView.setUint16(52,70,true);
const otaParsed=otaParser.parseOtaPackage(manifestBytes,1001);assert.equal(otaParsed.build,1002);assert.equal(otaParsed.image.length,32768);assert.equal(otaParsed.header.length,124);
assert.throws(()=>otaParser.parseOtaPackage(manifestBytes,1002));assert.throws(()=>otaParser.parseOtaPackage(manifestBytes.slice(0,-1),1001));
const mismatch=manifestBytes.slice();mismatch[0]=0;assert.throws(()=>otaParser.parseOtaPackage(mismatch,1001));
assert.deepEqual([...otaParser.otaDataFrame(Uint8Array.of(10,20,30,40),2,2)],[2,2,0,0,0,30,40]);
assert.deepEqual(otaParser.otaStatusParse('V|1002|PENDING'),{build:1002,pending:true});assert.deepEqual(otaParser.otaStatusParse('V|1001|OK'),{build:1001,pending:false});assert.equal(otaParser.otaStatusParse('ERR|SIGNATURE'),null);
{const r=client.slice(client.indexOf('async function refreshOta(){'),client.indexOf('function otaNote('));assert.match(r,/if\(info\?\.build\)deviceBuild=info\.build;/,'identity firmware must learn its build from OTA status');}
assert.match(html,/Atom本体の更新/);assert.match(html,/type="file" accept=".atomota"/);
console.log('OTA signed package format, build monotonicity, length, offset and status checks passed.');


// Public update manifest: strict same-origin file names and build/hash checks.
const releaseFns=new Function('window',client.slice(client.indexOf('function parseOtaPackage('),client.indexOf('// A console release is public'))+
 client.slice(client.indexOf('function parseReleaseManifest('),client.indexOf("$('otaCheck').onclick="))+
 ';return {parseReleaseManifest,checkedReleasePackage}')({crypto:globalThis.crypto});
const testRelease={build:1004,file:'AtomText-OTA1004-C124.atomota',bytes:manifestBytes.length,sha256:'a'.repeat(64),notes:'IME check'};
const releaseManifest=releases=>({schema:1,target:'ATOMC124',releases});
assert.equal(releaseFns.parseReleaseManifest(releaseManifest([])),null);
assert.equal(releaseFns.parseReleaseManifest(releaseManifest([testRelease])).build,1004);
const release1006={...testRelease,build:1006,file:'AtomText-OTA1006-C124.atomota',notes:'IME OFF fixed'};
assert.equal(releaseFns.parseReleaseManifest(releaseManifest([release1006,testRelease])).build,1006);
assert.throws(()=>releaseFns.parseReleaseManifest(releaseManifest([{...testRelease,file:'https://foreign.test/file'}])));
assert.throws(()=>releaseFns.parseReleaseManifest(releaseManifest([{...testRelease,file:'../package.atomota'}])));
assert.throws(()=>releaseFns.parseReleaseManifest(releaseManifest([testRelease,testRelease])));
assert.throws(()=>releaseFns.parseReleaseManifest(releaseManifest([{...testRelease,sha256:'x'}])));
assert.throws(()=>releaseFns.parseReleaseManifest(releaseManifest([{...testRelease,build:1003}])));
const packageBytes=manifestBytes.slice(), pv=new DataView(packageBytes.buffer);pv.setUint32(12,1004,true);
packageBytes.set(new Uint8Array(await crypto.subtle.digest('SHA-256',packageBytes.subarray(124))),20);
const packageHash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',packageBytes)),b=>b.toString(16).padStart(2,'0')).join('');
assert.equal((await releaseFns.checkedReleasePackage(packageBytes,{...testRelease,sha256:packageHash},1003)).build,1004);
await assert.rejects(releaseFns.checkedReleasePackage(packageBytes,testRelease,1003));
await assert.rejects(releaseFns.checkedReleasePackage(packageBytes,{...testRelease,sha256:packageHash},1004));
assert.match(client,/void maybePromptUpdate\(attempting\)/);assert.match(client,/promptedOtaReleases.add\(key\);prefs\(true\)/);
assert.match(html,/id="otaInstall"/);assert.doesNotMatch(html,/id="ime(?:Panel|Test|Verified|Method|Save)"/);assert(!client.includes("CFG|IME|"));
assert.match(client,/fetch\(url,\{cache:'no-store',credentials:'omit',redirect:'error'/);
console.log('Console OTA manifest validation, strict file names, explicit update and retired IME controls removed.');


// Registered Atom management: verified full identity before any configuration
// writes, including duplicate advertised names and browser fallback without getDevices().
const devData=new Map();
const devStore={getItem:k=>devData.get(k)||null,setItem:(k,v)=>devData.set(k,v),removeItem:k=>devData.delete(k)};
const uuidBase='d4871310-9635-46b5-a117-a516ecaf290';
const textValue=str=>{const a=new TextEncoder().encode(str);return new DataView(a.buffer)};
function testAtom(id,name,uid,cacheOld=false,build=1003){
 const listeners=new Map(),writes=[];
 let ack='IDLE';
 const d={id,name,writes,addEventListener:(k,f)=>listeners.set(k,f),removeEventListener:(k,f)=>{if(listeners.get(k)===f)listeners.delete(k)}};
 const chr={
  1:{async writeValueWithResponse(v){writes.push(v)}},
  2:{async readValue(){return new DataView(Uint8Array.of(0).buffer)}},
  3:{async writeValueWithResponse(v){const t=new TextDecoder().decode(v);writes.push(t);if(t==='CFG|CAPS')ack='CAPS|LF|4|ENC3|BTN';if(t==='CFG|VERSION')ack='VER|C124|OTA'+(uid?String(build):'1002');if(t==='CFG|DEVICE'&&uid)ack='DEV|'+uid+'|AV'+uid.slice(-6);if(t.startsWith('CFG|SPEED|'))ack=t.slice(4);}},
  4:{async readValue(){return textValue(ack)}},
  6:{async readValue(){return textValue('ENC|D')}},
 };
 if(build>=1004){chr[7]={async readValue(){return textValue('V|'+build+'|OK')}};chr[8]={async writeValueWithResponse(){}};}
 if(uid&&!cacheOld)chr[9]={async readValue(){return textValue('DEV|'+uid+'|AV'+uid.slice(-6))}};
 d.gatt={connected:false,async connect(){this.connected=true;return {async getPrimaryService(u){assert.equal(u,uuidBase+'0');return {async getCharacteristic(n){const c=chr[n.slice(-1)];if(!c)throw new DOMException('missing','NotFoundError');return c}}}}},disconnect(){this.connected=false;listeners.get('gattserverdisconnected')?.({target:d})}};
 return d
}
function devApp({chosen,permitted,store=devStore,userAgent='',maxTouchPoints=0}={}){
 const nodes=new Map([...html.matchAll(/id="([^"]+)"/g)].map(m=>[m[1],fakeNode()]));
 const main=fakeNode(),canvas=fakeNode(),dummy=fakeNode(),options=[];
 const doc={hidden:false,activeElement:null,getElementById(id){assert(nodes.has(id),'missing '+id);return nodes.get(id)},querySelector(s){return s==='main'?main:s==='canvas'?canvas:dummy},createElement:fakeNode,addEventListener(){}};
 const win={visualViewport:{height:740,width:402,offsetTop:0,addEventListener(){}},addEventListener(){}};
 let candidate=chosen,cacheLookups=0;
 const bluetooth={async requestDevice(o){options.push(o);if(!candidate)throw new DOMException('cancel','NotFoundError');return candidate}};
 if(permitted)bluetooth.getDevices=async()=>{cacheLookups++;return permitted};
 const a=new Function('document','window','navigator','location','localStorage','fetch','requestAnimationFrame','devicePixelRatio',client+';return {chooseDevice,releaseDevice,readDeviceIdentity,recordForDevice,recent:()=>recentDevices.slice(),connected:()=>activeDeviceRecord,ready:()=>encodingReady}')(doc,win,{bluetooth,mediaDevices:{},userAgent,maxTouchPoints},{host:'atom.test',origin:'https://atom.test',pathname:'/'},store,async()=>Response.json({}),()=>0,1);
 return {...a,nodes,options,cacheLookups:()=>cacheLookups,select(d){candidate=d}}
}
const atomA=testAtom('browser-A','AV123456','AAAAAA123456'),atomB=testAtom('browser-B','AV123456','BBBBBB123456'),atomC=testAtom('browser-C','AtomC124',null);
const serviceFilter=[{services:[uuidBase+'0']}];
let da=devApp({chosen:atomA});
assert(!da.nodes.get('firstBleHelp').hidden);assert.equal(da.options.length,0);
await da.nodes.get('ble').onclick();assert.equal(da.connected().uid,'AAAAAA123456');assert.equal(da.nodes.get('bleLabel').textContent,'AV123456');assert(da.ready());assert(!da.nodes.get('devices').open);
assert.equal(da.options.length,1);assert.deepEqual(da.options[0].filters,serviceFilter);assert(da.nodes.get('firstBleHelp').hidden);
// In-page guide must not replace the document or disconnect the device.
assert(!html.match(/<a[^>]+href="setup\.html"/));
da.nodes.get('apiGuide').hidden=true;da.nodes.get('apiGuideToggle').onclick();assert(!da.nodes.get('apiGuide').hidden);assert.equal(da.nodes.get('guideOrigin').value,'https://atom.test');
da.nodes.get('guideGenerate').onclick();assert.match(da.nodes.get('guideCode').value,/^[A-Za-z0-9_-]{32}$/);assert(atomA.gatt.connected);assert.equal(da.connected().uid,'AAAAAA123456');
da.nodes.get('apiGuideToggle').onclick();assert(da.nodes.get('apiGuide').hidden);assert(da.ready());
// Re-selecting current target must retain the existing link and issue no writes.
const currentWrites=atomA.writes.length;await da.nodes.get('ble').onclick();assert(atomA.gatt.connected);assert.equal(atomA.writes.length,currentWrites);
da.select(atomB);await da.nodes.get('ble').onclick();assert.equal(da.connected().uid,'BBBBBB123456');assert(!atomA.gatt.connected);assert.deepEqual(da.recent().map(r=>r.uid),['BBBBBB123456','AAAAAA123456']);
// Cancelling native chooser during a switch retains the current connection.
da.select(null);await da.nodes.get('ble').onclick();assert.equal(da.connected().uid,'BBBBBB123456');assert(atomB.gatt.connected);assert.match(da.nodes.get('bleNotice').textContent,/変更していません/);da.releaseDevice();
// Multiple recent devices: native chooser is the only selection UI.
da=devApp({chosen:atomA,permitted:[atomB],userAgent:'iPhone Bluefy'});assert.equal(da.cacheLookups(),0);await da.nodes.get('ble').onclick();assert.equal(da.connected().uid,'AAAAAA123456');assert(!da.nodes.get('devices').open);assert.equal(da.options.length,1);assert.deepEqual(da.options[0].filters,serviceFilter);assert.equal(da.cacheLookups(),0);da.releaseDevice();
// A known browser ID returning a different physical identity is rejected
// before configuration or HID writes, even when the visible short names match.
const swapped=testAtom('browser-A','AV123456','BBBBBB123456');
da=devApp({chosen:swapped});await da.nodes.get('ble').onclick();assert.equal(da.connected(),null);assert.equal(swapped.writes.length,0);assert(!swapped.gatt.connected);assert.match(da.nodes.get('bleNotice').textContent,/識別情報.*送信を停止/);
assert(!da.nodes.get('devices').open);
// A changed visible unique name must not be silently accepted.
const mislabeled=testAtom('browser-X','AV123456','CCCCCC987654');
da.select(mislabeled);await da.chooseDevice();assert.equal(da.connected(),null);assert.equal(mislabeled.writes.length,0);assert.match(da.nodes.get('bleNotice').textContent,/名前と本体の識別情報/);
// A newly assigned browser ID for the same physical target is fine, if the
// explicit selection and authenticated identity agree.
const renewed=testAtom('browser-new-A','AV123456','AAAAAA123456');da.select(renewed);await da.chooseDevice();assert.equal(da.connected().uid,'AAAAAA123456');assert.equal(da.recent().filter(r=>r.uid==='AAAAAA123456').length,1);assert.equal(da.recent()[0].id,'browser-new-A');da.releaseDevice();
// OS permission can outlive local history; no local registration gate.
// Recent history does not open a second chooser or create a new OS bond.
const emptyData=new Map(),emptyStore={getItem:k=>emptyData.get(k)||null,setItem:(k,v)=>emptyData.set(k,v),removeItem:k=>emptyData.delete(k)};
const bonded=testAtom('browser-bonded','AV00A001','AAAAAA00A001');
const fresh=devApp({chosen:bonded,permitted:[bonded],store:emptyStore,userAgent:'iPhone'});
await fresh.nodes.get('ble').onclick();assert.equal(fresh.connected().uid,'AAAAAA00A001');assert.equal(fresh.options.length,1);assert(!fresh.nodes.get('devices').open);assert.equal(fresh.recent().length,1);fresh.releaseDevice();
// A firmware/authentication/network failure only shows actionable help;
// it must not grant a record or leave writing available.
const failingAtom=testAtom('browser-fail','AV00B002','BBBBBB00B002');failingAtom.gatt.connect=async()=>{throw new DOMException('blocked','NetworkError')};
fresh.select(failingAtom);await fresh.nodes.get('ble').onclick();assert.equal(fresh.connected(),null);assert(!fresh.ready());assert.equal(fresh.recent().length,1);assert.match(fresh.nodes.get('bleNotice').textContent,/初回またはペアリング解除後.*3秒長押し/);assert(!fresh.nodes.get('devices').open);
fresh.select(null);await fresh.nodes.get('ble').onclick();assert.match(fresh.nodes.get('bleNotice').textContent,/Atomを選択してください/);
// Settings opens a status/help/history panel without a second device list
// for selection. History rows are plain text, not connection buttons.
fresh.nodes.get('manageDevices').onclick();assert(fresh.nodes.get('devices').open);assert(!fresh.nodes.get('recentDeviceDetails').hidden);assert(!fresh.nodes.get('recentDeviceDetails').open);assert.equal(fresh.nodes.get('currentDevice').textContent,'未接続');assert.equal(fresh.nodes.get('deviceList').children.length,1);
assert(fresh.nodes.get('deviceList').children.every(row=>row.children.every(child=>!child.onclick)));
fresh.nodes.get('clearDeviceHistory').onclick();assert.equal(fresh.recent().length,0);assert.match(fresh.nodes.get('deviceStatus').textContent,/ペアリングは解除されていません/);
fresh.select(bonded);await fresh.nodes.get('selectDevice').onclick();assert.equal(fresh.connected().uid,'AAAAAA00A001');assert(!fresh.nodes.get('devices').open);fresh.releaseDevice();
assert(!JSON.stringify([...emptyData]).includes('PIN'));
// Legacy devices stay usable and OTA ATT caching still checks the real UID.
da.select(atomC);await da.chooseDevice();assert.equal(da.connected().uid,null);assert.match(da.nodes.get('msg').textContent,/個体ID/);da.releaseDevice();
assert.throws(()=>da.readDeviceIdentity('DEV|AAAAAA123456|AV000000'));
const cachedNew=testAtom('browser-cached','AtomC124','CCCCCC789ABC',true);da.select(cachedNew);await da.chooseDevice();assert.equal(da.connected().uid,'CCCCCC789ABC');assert.equal(da.nodes.get('bleLabel').textContent,'AV789ABC');assert(cachedNew.writes.includes('CFG|DEVICE'));da.releaseDevice();
const renamed=testAtom('browser-renamed','AtomC124','CCCCCC789ABC',true);da=devApp({chosen:renamed});await da.chooseDevice();assert.deepEqual(da.options.at(-1).filters,serviceFilter);assert.equal(da.connected().uid,'CCCCCC789ABC');assert(da.ready());da.releaseDevice();
assert(!JSON.stringify([...devData]).includes('PIN'));
console.log('Native Bluetooth picker: one explicit selection, no registration gate or stale cache, history-only management, same-link retention, cancel, fresh ID, full-ID and display-name protection, first-use help, legacy and OTA cached identity passed.');


// Both old and updated hardware remain connectable without any retired IME
// configuration commands. Users of configurable legacy builds see an update note.
for(const build of [1004,1005,1006]){
 const atom=testAtom('browser-fixed-'+build,'AV123456','CCCCCC123456',false,build);
 const app=devApp({chosen:atom});await app.chooseDevice();assert(app.ready());
 app.nodes.get('pref').onclick();
 assert(!app.nodes.has('imePanel'));
 assert(!atom.writes.some(x=>typeof x==='string'&&x.startsWith('CFG|IME|')));
 assert.equal(app.nodes.get('encodingHelp').textContent.includes('OTA 1006'),build<1006);
 app.releaseDevice();
}
console.log('IME OFF fixed: retired settings removed, legacy upgrade note and no configuration writes for OTA 1004–1006 passed.');

// A newer release opens settings once per device/build, but does not start
// transfer; old, pending, disconnected and busy devices never auto-open.
const promptSource=client.slice(client.indexOf('async function maybePromptUpdate('),client.indexOf('async function checkedReleasePackage('));
const promptMock=new Function('source','return new Function("deps",source)')(
 'let {device,otaInfo,otaRelease,activeDeviceRecord,document,promptedOtaReleases,refreshRelease,$,deviceBusy,prefs,showOtaSettings}=deps;let otaBusy=false;'+promptSource+';return maybePromptUpdate'
);
const dkw={id:'dev',gatt:{connected:true}}, prompted=new Set();let opens=0,jumps=0;
const commonPrompt={device:dkw,otaInfo:{build:1003,pending:false},otaRelease:{build:1004},activeDeviceRecord:{uid:'ABC'},document:{hidden:false,querySelector:()=>null},promptedOtaReleases:prompted,refreshRelease:async()=>{},$:()=>({open:false,disabled:false}),deviceBusy:()=>false,prefs:skip=>{assert.equal(skip,true);opens++},showOtaSettings:()=>{jumps++}};
await promptMock(commonPrompt)(dkw);await promptMock(commonPrompt)(dkw);assert.equal(opens,1);assert.equal(jumps,1);
await promptMock({...commonPrompt,promptedOtaReleases:new Set(),deviceBusy:()=>true})(dkw);assert.equal(opens,1);
await promptMock({...commonPrompt,promptedOtaReleases:new Set(),otaInfo:{build:1004,pending:false}})(dkw);assert.equal(opens,1);
// If already inside settings, jump to the top instead of opening another dialog.
await promptMock({...commonPrompt,promptedOtaReleases:new Set(),$:id=>({open:id==='settings',disabled:false})})(dkw);assert.equal(opens,1);assert.equal(jumps,2);
// An unconfirmed firmware needs attention even without an available manifest.
await promptMock({...commonPrompt,promptedOtaReleases:new Set(),otaInfo:{build:1004,pending:true},otaRelease:null,refreshRelease:async()=>{throw Error('should not require manifest for confirmation')}})(dkw);assert.equal(opens,2);assert.equal(jumps,3);
console.log('Connection-time update prompt: newer version, pending confirmation, explicit installation, duplicate suppression, and busy safeguard passed.');

// Settings update presentation: use the production render code with the same
// isolated DOM, simulating manifest versions/statuses without a hardware write.
const otaRenderSource=client.slice(client.indexOf('function renderOta(){'),client.indexOf('async function otaWriteRaw'));
const otaLayoutNodes=new Map([...html.matchAll(/id="([^"]+)"/g)].map(m=>[m[1],fakeNode()]));
otaLayoutNodes.get('settings').open=true;otaLayoutNodes.get('otaProgress').value=0;
const otaLayout=new Function('$',`let otaStatusChar={},otaWriteChar={},device={gatt:{connected:true}},rx={},otaInfo={build:1004,pending:false},otaRelease=null,otaReleaseState='ready',otaSettingsPinned=false,otaBusy=false,writing=false,speedBusy=false,bleConnecting=false,recording=false,starting=false,finishing=false,pending=0,scheduler={busy:false},otaPackage=null,otaCommitted=false,deviceBusy=()=>otaBusy,liveWorkPending=()=>false; `+otaRenderSource+`;return {render:renderOta,release:r=>{otaRelease=r;renderOta()},status:(info,busy=false)=>{otaInfo=info;otaBusy=busy;renderOta()},disconnect:()=>{device.gatt.connected=false;otaInfo=null;renderOta()},reset:()=>{otaSettingsPinned=false;$('otaPanel').open=false;renderOta()}}`)(id=>otaLayoutNodes.get(id));
const otaPanel=otaLayoutNodes.get('otaPanel'),updateJump=otaLayoutNodes.get('settingsUpdateJump'),updateButton=otaLayoutNodes.get('otaInstall');
otaLayout.reset();otaLayout.release({build:1004});assert(!otaPanel.open&&!otaPanel.classList.contains('is-priority')&&updateJump.hidden);
otaLayout.release({build:1006,notes:'IME OFF固定'});assert(otaPanel.open&&otaPanel.classList.contains('is-priority')&&!updateJump.hidden&&!updateButton.hidden&&!updateButton.disabled);assert.match(updateButton.textContent,/1006/);
otaLayout.status({build:1004,pending:false},true);assert.equal(updateJump.textContent,'更新中');assert(updateButton.disabled);
otaLayout.status({build:1006,pending:true});assert.equal(updateJump.textContent,'動作確認');assert(!otaLayoutNodes.get('otaConfirmRow').hidden&&updateButton.hidden);
otaLayout.status({build:1006,pending:false});assert(updateJump.hidden&&otaPanel.classList.contains('is-priority')); // completion remains visible
otaLayout.reset();assert(!otaPanel.open&&!otaPanel.classList.contains('is-priority')&&updateJump.hidden);
otaLayout.disconnect();assert(updateJump.hidden&&updateButton.hidden);
console.log('Settings layout: default collapsed setup, install priority, pending confirmation, busy controls and completion feedback passed.');
const connectionSource=client.slice(client.indexOf('function renderConnection(){'),client.indexOf('async function requestConnection('));
const cNodes=new Map([...html.matchAll(/id="([^"]+)"/g)].map(m=>[m[1],fakeNode()]));
const connectionLayout=new Function('$',`let settings={proofModel:'gpt-5.4'},serverSupportsSol=false,serverSupportsAuto=false,serverSupportsJev=false,jevConfigured=false,enabled=false,current=false,connectionBusy=false,savedAccessCode='',serverURL='',serverToken='',otaBusy=false,writing=false,recording=false,starting=false,finishing=false,pending=0,scheduler={busy:false},liveWorkPending=()=>false,connectionCurrent=()=>current;`+connectionSource+`;return (e,c,s,u,b=false)=>{enabled=e;current=c;savedAccessCode=s?'fixture-code':'';serverURL=u?'https://example.workers.dev':'';serverToken=c?'fixture-token':'';connectionBusy=b;renderConnection()}`)(id=>cNodes.get(id));
for(const [e,c,s,u,b,wanted] of [[false,false,false,false,false,'未設定'],[true,true,true,true,false,'接続済み'],[true,false,true,true,false,'自動再接続'],[false,false,true,true,false,'再接続が必要'],[false,false,true,true,true,'確認中…']]){
 connectionLayout(e,c,s,u,b);assert.equal(cNodes.get('apiState').textContent,wanted);
 assert(!cNodes.get('apiState').textContent.includes('fixture'));
}
console.log('Compact AI connection summary distinguishes configured, ready, renewal, and initial setup without exposing any secret.');
{const src=client.slice(client.indexOf('function liveIssueShort('),client.indexOf('function renderLive(){'));const {liveStatusMark}=new Function(src+';return {liveStatusMark}')();
assert.equal(liveStatusMark({state:'sent',note:'Jev → 6.2 Sol 校閲済'}),'✓','routing details stay in the info dialog');
assert.equal(liveStatusMark({state:'queued'}),'…');assert.equal(liveStatusMark({state:'unsent'}),'未送信');
assert.equal(liveStatusMark({state:'unsent',reviewRequired:true,reviewInfo:{issue:'数値・単位の相違・要確認'}}),'⚠ 数値を確認');
assert.equal(liveStatusMark({state:'sent',reviewRequired:true,note:'医学用語・内容の要確認 · 校閲案'}),'✓ ⚠ 用語を確認');
assert.equal(liveStatusMark({state:'unknown'}),'⚠ PCで確認');
const bl=new Function(client.slice(client.indexOf('function breakLabel('),client.indexOf('function liveLineBreak('))+';return breakLabel')();
assert.equal(bl({sendable:true,state:'sent'},false),'↵ 改行 ✓');assert.equal(bl({sendable:true,state:'queued'},false),'↵ 改行 …');
assert.match(bl({sendable:true,state:'sent'}),/入力処理済み/);
console.log('Timeline: quiet status marks (✓/…/⚠) with routing details in the info dialog passed.');}
