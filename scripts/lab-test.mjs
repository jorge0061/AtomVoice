import assert from 'node:assert/strict';
import {labText,labCER,labImportant,labWav,labClient} from '../worker/lab.js';
assert.equal(labText('完全房室ブロック。 ３５％'),'完全房室ブロック35%');
assert.equal(labCER('完全房室ブロック。','完全房室ブロック').rate,0);
assert.equal(labCER('心不全','新不全').errors,1);
assert.deepEqual(labImportant('完全房室ブロック、20 mg、。','完全房室ブロック、10 mg'),{total:2,matched:1,missing:['20 mg']});
const wav=labWav(new Float32Array([-.2,0,.3]),16000,true),buf=Buffer.from(wav.buffer);
assert.equal(buf.subarray(0,4).toString(),'RIFF');assert.equal(buf.subarray(8,12).toString(),'WAVE');assert.equal(buf.readUInt32LE(24),16000);assert.equal(buf.readUInt32LE(40),6);assert(wav.gain>1&&wav.gain<=4);
assert.throws(()=>labWav(new Float32Array([NaN])));
const code=labClient.replace('__ATOM_LAB_PROMPT__',()=>JSON.stringify('標準'));
new Function(code);
const calls=[],costs=[],proofs=[];
const runOne=new Function('labPrepare','personalFetch','heldMime','addCost','labScore','newRecordingMetrics','proofDocument',code.slice(code.indexOf('async function labRunOne'),code.indexOf('function labSummary'))+';return labRunOne')(
 async clip=>({audio:clip.audio,preprocess:{mode:'original'}}),
 async (path,options)=>{assert.equal(path,'/transcribe');const form=options.body;calls.push({bytes:Array.from(new Uint8Array(await form.get('file').arrayBuffer())),prompt:form.get('lab_prompt'),terms:form.get('terms'),lab:form.get('lab')});return Response.json({labVersion:1,rawText:'完全房室ブロック。',text:'完全房室ブロック',input:{prompt:form.get('lab_prompt')},model:'gpt-transcribe',seconds:2})},
 ()=> 'wav',v=>costs.push(v),(clip,text)=>({cer:labCER(clip.expected,text)}),()=>({reviews:[]}),async(s,...rest)=>{proofs.push(s);rest.at(-1).reviews.push({cost:.002});return {text:s,fastPass:false,diagnostics:[]}}
);
const clip={audio:new Blob([wav.buffer],{type:'audio/wav'}),duration:2,expected:'完全房室ブロック'};
const signal=new AbortController().signal;
const a=await runOne(clip,{prompt:'基準',terms:'房室ブロック'},{signal,proof:false});
const b=await runOne(clip,{prompt:'比較',terms:''},{signal,proof:true});
assert.deepEqual(calls[0].bytes,calls[1].bytes);assert.equal(calls[0].lab,'1');assert.equal(calls[1].prompt,'比較');assert.equal(calls[1].terms,'');assert.equal(proofs.length,1);assert.equal(a.proof,undefined);assert.equal(b.proof.cost,.002);assert.equal(a.raw,'完全房室ブロック。');assert.equal(a.normalized,'完全房室ブロック');assert.equal(costs.length,2);
const cancelled=new AbortController();cancelled.abort();await assert.rejects(()=>runOne(clip,{prompt:'',terms:''},{signal:cancelled.signal,proof:false}));assert.equal(calls.length,2);
console.log('Transcription lab: CER, key terms, bounded PCM/WAV, exact same input under two profiles, optional proof and cancellation passed.');
