// Test-only transcription corpus and reproducible A/B evaluation.
// The browser stores only deliberately saved fictional clips. No server-side
// corpus, automatic capture, PC transfer, API retries, or external analytics.
export function labText(text){return Array.from(String(text||'').normalize('NFKC').replace(/[\s、。！？!?]/gu,'')).join('')}
export function labCER(expected,actual){
 const a=Array.from(labText(expected)),b=Array.from(labText(actual));
 if(!a.length||a.length>3000||b.length>6000)return null;
 let prev=Array.from({length:b.length+1},(_,i)=>i);
 for(let i=1;i<=a.length;i++){
  const next=[i];for(let j=1;j<=b.length;j++)next[j]=Math.min(prev[j]+1,next[j-1]+1,prev[j-1]+(a[i-1]===b[j-1]?0:1));prev=next;
 }
 return {errors:prev[b.length],characters:a.length,rate:prev[b.length]/a.length}
}
export function labImportant(terms,actual){
 const text=labText(actual),items=[...new Set(String(terms||'').split(/[,、\r\n]/).map(x=>x.trim()).filter(x=>labText(x)))].slice(0,40);
 return {total:items.length,matched:items.filter(x=>text.includes(labText(x))).length,missing:items.filter(x=>!text.includes(labText(x)))}
}
export function labWav(samples,sampleRate=16000,normalize=false){
 if(!Number.isInteger(sampleRate)||sampleRate<8000||sampleRate>48000||!samples.length||samples.length>sampleRate*60.1)throw Error('60秒以内の音声を指定してください');
 let peak=0,squares=0;
 for(const x of samples){if(!Number.isFinite(x))throw Error('音声データが不正です');peak=Math.max(peak,Math.abs(x));squares+=x*x}
 const gain=normalize&&peak>0?Math.min(4,.707/peak):1;
 const buffer=new ArrayBuffer(44+samples.length*2),v=new DataView(buffer),str=(i,s)=>{for(let j=0;j<s.length;j++)v.setUint8(i+j,s.charCodeAt(j))};
 str(0,'RIFF');v.setUint32(4,buffer.byteLength-8,true);str(8,'WAVE');str(12,'fmt ');v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);v.setUint32(24,sampleRate,true);v.setUint32(28,sampleRate*2,true);v.setUint16(32,2,true);v.setUint16(34,16,true);str(36,'data');v.setUint32(40,samples.length*2,true);
 for(let i=0;i<samples.length;i++){const x=Math.max(-1,Math.min(1,samples[i]*gain));v.setInt16(44+i*2,Math.round(x*(x<0?32768:32767)),true)}
 return {buffer,peak,rms:Math.sqrt(squares/samples.length),gain}
}
export const labStyles=String.raw`
#transcriptionLab{width:min(96%,620px);max-height:92dvh;padding:0;background:#f4f6f3;overflow:auto}
.lab-head{position:sticky;top:0;background:#f4f6f3;z-index:2;padding:15px 16px;border-bottom:1px solid #dfe6e0;display:flex;align-items:center;justify-content:space-between;gap:8px}
.lab-body{padding:12px;display:grid;gap:12px}.lab-section{background:white;padding:13px;border:1px solid #dfe5e1;border-radius:15px;display:grid;gap:9px;min-width:0}.lab-section h3{margin:0;font-size:15px}.lab-section p{margin:0}.lab-section textarea{width:100%;box-sizing:border-box;font-size:14px;min-height:58px;padding:9px;resize:vertical}.lab-section label{font-size:13px;font-weight:600}.lab-section select{width:100%}.lab-section audio{width:100%;height:42px}.lab-section input[type=file]{max-width:100%;font-size:12px}.lab-section .lab-actions{display:flex;align-items:center;gap:8px;flex-wrap:wrap}.lab-actions button{min-height:40px;padding:8px 12px;border-radius:10px}.lab-actions button.big{flex:1}.lab-section details{border:1px solid #e2e8e3;border-radius:10px;padding:10px}.lab-section summary{cursor:pointer;font-weight:600;font-size:14px}.lab-section details[open] summary{margin-bottom:9px}.lab-section .mini{white-space:normal}.lab-clip{display:grid;gap:6px;border-top:1px solid #e2e8e3;padding:10px 0 0}.lab-clip label{display:flex;align-items:flex-start;gap:6px;overflow-wrap:anywhere}.lab-result{white-space:pre-wrap;overflow-wrap:anywhere;padding:9px;background:#f3f6f3;border-radius:9px;font-size:13px}.lab-status{color:#375c4c;white-space:pre-wrap}.lab-error{color:#80501d}.lab-alert{background:#fff2df;color:#724216;padding:10px;border-radius:10px;font-size:13px}
`;
export const labMarkup=String.raw`
<dialog id="transcriptionLab" aria-labelledby="labTitle">
<div class="lab-head"><h2 id="labTitle">音声認識の精度検証</h2><button id="labClose" class="icon" type="button" aria-label="閉じる">✕</button></div>
<div class="lab-body">
<section class="lab-section"><p class="lab-alert">架空のテスト音声のみ。音声・正解文はこのブラウザ内に保存します。検証を実行すると専用サーバーとOpenAI（校閲ON・Jev選択時はTypeSafe AIにも）へ送信されます。PCには送信しません。</p><label><input id="labConsent" type="checkbox"> 患者情報を含まないテストです</label></section>
<section class="lab-section"><h3>テスト音声</h3>
<label for="labExpected">正解文</label><textarea id="labExpected" maxlength="1800" rows="3" placeholder="完全房室ブロックを認めました。"></textarea>
<label for="labEssential">重要語・数値（任意）</label><textarea id="labEssential" maxlength="500" rows="2" placeholder="完全房室ブロック、20 mg、1350 mL/day"></textarea>
<div class="lab-actions"><button id="labRecord" class="big" type="button">録音開始</button><input aria-label="音声ファイルを選択" id="labFile" type="file" accept="audio/*,.m4a,.mp4,.webm,.wav,.ogg"></div>
<p id="labDraftInfo" class="mini">60秒以内の音声を録音または選択してください。</p><audio id="labPreview" controls hidden></audio>
<div class="lab-actions"><button id="labSave" class="big" type="button" disabled>テスト音声を保存</button><button id="labDiscard" class="action" type="button">入力をクリア</button></div>
<p id="labCorpusInfo" class="mini">保存済み 0件 / 最大12件</p><div id="labClips"></div></section>
<section class="lab-section"><h3>比較条件</h3><p class="mini">現行 gpt-transcribe で同じ音声を比較します。通常の音声設定には影響しません。</p>
<details open><summary>条件 A（基準）</summary><label for="labPromptA">認識プロンプト</label><textarea id="labPromptA" maxlength="1000" rows="4"></textarea><label for="labTermsA">キーワード</label><textarea id="labTermsA" maxlength="500" rows="3"></textarea><label for="labAudioA">音声前処理</label><select id="labAudioA"><option value="original">元の録音</option><option value="wav">WAV 16 kHz・モノラル</option><option value="gain">WAV＋音量補正</option></select></details>
<details open><summary>条件 B（比較）</summary><label for="labPromptB">認識プロンプト</label><textarea id="labPromptB" maxlength="1000" rows="4"></textarea><label for="labTermsB">キーワード</label><textarea id="labTermsB" maxlength="500" rows="3"></textarea><label for="labAudioB">音声前処理</label><select id="labAudioB"><option value="original">元の録音</option><option value="wav">WAV 16 kHz・モノラル</option><option value="gain">WAV＋音量補正</option></select></details>
<label><input id="labProof" type="checkbox"> 現在のAI校閲も実行（追加費用）</label><p class="mini" id="labPlan">保存した音声を選択してください。</p>
<div class="lab-actions"><button id="labRun" class="big" type="button" disabled>A/B検証する</button><button id="labCancel" class="action" type="button" hidden>中止</button></div><p class="lab-status" id="labStatus" role="status"></p></section>
<section class="lab-section"><h3>検証結果</h3><label for="labRuns">保存済みの検証（直近10回）</label><select id="labRuns"><option value="">検証結果なし</option></select><div id="labResults"></div><div class="lab-actions"><button id="labExport" class="action" disabled type="button">結果をJSON出力</button><button id="labCopy" class="action" type="button" disabled>結果をコピー</button><button id="labDeleteRun" class="action" type="button" disabled>結果を削除</button></div></section>
</div></dialog>
<dialog id="diagnosticExport"><h2>診断ログ</h2><p class="setting-help">患者情報が含まれていないことを確認してから出力してください。</p><textarea id="diagnosticJson" readonly rows="8" style="width:100%;font-size:12px"></textarea><div class="row"><button id="diagnosticSave" type="button" class="big">JSON保存</button><button id="diagnosticCopy" type="button" class="action">コピー</button></div><p id="diagnosticNotice" class="mini" role="status"></p><button id="diagnosticClose" class="action" type="button">閉じる</button></dialog>`;
export const labClient=String.raw`
${labText.toString()}
${labCER.toString()}
${labImportant.toString()}
${labWav.toString()}
const LAB_PROMPT=${'__ATOM_LAB_PROMPT__'},LAB_MAX_CLIPS=12,LAB_MAX_BYTES=24*1024*1024;
let labDb=null,labClips=[],labRuns=[],labSelected=new Set(),labDraft=null,labEditId=null,labPreviewUrl=null,labWork=null,labMic=null,labReport=null,labInitialized=false,labUrls=[],labOpening=false;
const labMoney=usd=>'¥'+(usd*150).toFixed(3);
const labEl=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n};
function labStatus(s,err=false){$('labStatus').textContent=s;$('labStatus').className=err?'lab-status lab-error':'lab-status'}
function labId(){return window.crypto?.randomUUID?.()||Array.from(crypto.getRandomValues(new Uint32Array(4)),n=>n.toString(16)).join('-')}
function labDatabase(){
 if(labDb)return labDb;
 labDb=new Promise((resolve,reject)=>{
  if(!window.indexedDB){reject(Error('このブラウザは端末内の音声保存に対応していません'));return}
  const r=window.indexedDB.open('atom-voice-fictional-lab-v1',1);
  r.onupgradeneeded=()=>{for(const name of ['clips','runs'])if(!r.result.objectStoreNames.contains(name))r.result.createObjectStore(name,{keyPath:'id'})};
  r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(Error('端末内ストレージを開けません'));r.onblocked=()=>reject(Error('他のタブを閉じて再試行してください'))
 }).catch(e=>{labDb=null;throw e});return labDb
}
async function labStore(store,method,...args){
 const db=await labDatabase();
 return new Promise((resolve,reject)=>{
  const tx=db.transaction(store,method==='getAll'?'readonly':'readwrite'),r=tx.objectStore(store)[method](...args);
  tx.oncomplete=()=>resolve(r.result);tx.onabort=tx.onerror=()=>reject(Error('保存できません。端末の空き容量を確認してください'))
 })
}
function labDownload(blob,name){const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000)}
function labExportJson(value,name){labDownload(new Blob([JSON.stringify(value,null,2)],{type:'application/json'}),name)}
function labAudioType(file){
 const type=String(file.type||'').split(';')[0].toLowerCase();
 if(heldMime(type))return type;
 if(type&&type!=='application/octet-stream')return '';
 const ext=String(file.name||'').split('.').pop().toLowerCase();return {m4a:'audio/mp4',mp4:'audio/mp4',webm:'audio/webm',wav:'audio/wav',ogg:'audio/ogg'}[ext]||''
}
async function labDecode(blob){
 const Audio=window.AudioContext||window.webkitAudioContext;if(!Audio)throw Error('音声を確認できないブラウザです');
 const ctx=new Audio();try{return await ctx.decodeAudioData(await blob.arrayBuffer())}finally{try{await ctx.close()}catch{}}
}
function labPreview(blob){
 if(labPreviewUrl)URL.revokeObjectURL(labPreviewUrl);labPreviewUrl=null;
 const audio=$('labPreview');audio.hidden=!blob;
 if(blob){labPreviewUrl=URL.createObjectURL(blob);audio.src=labPreviewUrl}else{audio.removeAttribute?.('src');audio.load?.()}
}
function labClearDraft(){
 labDraft=null;labEditId=null;$('labExpected').value='';$('labEssential').value='';$('labFile').value='';$('labDraftInfo').textContent='60秒以内の音声を録音または選択してください。';labPreview(null);labUpdate()
}
function labUpdate(){
 const busy=!!labWork||!!labMic||labOpening,ok=$('labConsent').checked===true;
 const selected=labClips.filter(c=>labSelected.has(c.id));
 $('labSave').disabled=busy||!ok||!labDraft||!labText($('labExpected').value)||(!labEditId&&labClips.length>=LAB_MAX_CLIPS);
 $('labRecord').disabled=!!labWork||labOpening||!!labMic?.stopping||!ok;
 $('labFile').disabled=busy||!ok;$('labDiscard').disabled=busy;
 $('labRun').disabled=busy||!ok||!selected.length||!enabled;$('labCancel').hidden=!labWork;
 $('labClose').disabled=busy;$('labConsent').disabled=busy;
 for(const id of ['labExpected','labEssential','labPromptA','labPromptB','labTermsA','labTermsB','labAudioA','labAudioB','labProof','labRuns','labDeleteRun'])$(id).disabled=busy;
 $('labDeleteRun').disabled=busy||!labReport;$('labExport').disabled=$('labCopy').disabled=!labReport||busy;
 $('labPlan').textContent=selected.length?selected.length+'件 × 2条件 = '+(selected.length*2)+'回の音声API／概算 '+labMoney(selected.reduce((n,c)=>n+c.duration,0)*2/60*.0045)+($('labProof').checked?' ＋ AI校閲費用':''):'保存した音声を選択してください。';
 $('labCorpusInfo').textContent='保存済み '+labClips.length+'件 / 最大'+LAB_MAX_CLIPS+'件（'+(labClips.reduce((n,c)=>n+c.audio.size,0)/1024/1024).toFixed(1)+' / 24 MB）'
}
function labShowCorpus(){
 labUrls.forEach(url=>URL.revokeObjectURL(url));labUrls=[];
 const list=$('labClips');list.replaceChildren();
 for(const c of labClips){
  const row=labEl('div',undefined,'lab-clip'),label=labEl('label'),check=labEl('input');check.type='checkbox';check.checked=labSelected.has(c.id);check.onchange=()=>{if(labWork)return;if(check.checked)labSelected.add(c.id);else labSelected.delete(c.id);labUpdate()};
  label.append(check,labEl('span',c.expected.slice(0,90)+(c.expected.length>90?'…':'')+'（'+c.duration.toFixed(1)+'秒）'));
  const actions=labEl('div',undefined,'lab-actions'),play=labEl('button','再生'),edit=labEl('button','編集'),save=labEl('button','音声出力'),del=labEl('button','削除'),audio=labEl('audio');audio.controls=true;audio.hidden=true;
  play.onclick=()=>{if(labWork||labMic)return;if(!audio.src){const url=URL.createObjectURL(c.audio);labUrls.push(url);audio.src=url}audio.hidden=false;audio.play?.().catch(()=>{})};
  edit.onclick=()=>{if(labWork||labMic||!$('labConsent').checked)return;labEditId=c.id;labDraft=c;$('labExpected').value=c.expected;$('labEssential').value=c.essential;$('labDraftInfo').textContent='編集中 '+c.duration.toFixed(1)+'秒';labPreview(c.audio);labUpdate()};
  save.onclick=()=>{if(!labWork&&!labMic&&$('labConsent').checked)labDownload(c.audio,'atom-test-'+c.id+'.'+heldMime(c.audio.type))};
  del.onclick=async()=>{if(labWork||labMic)return;if(!await confirmUI('テスト音声を削除','端末内の音声と正解文を削除します。検証済みの結果は残ります。','削除'))return;try{await labStore('clips','delete',c.id);labClips=labClips.filter(v=>v.id!==c.id);labSelected.delete(c.id);if(labEditId===c.id)labClearDraft();labShowCorpus()}catch(e){labStatus(e.message,true)}};
  actions.append(play,edit,save,del);row.append(label,actions,audio);list.append(row)
 }labUpdate()
}
async function labAcceptAudio(blob,source,capture={},knownDuration=null){
 if(!blob||blob.size<128||blob.size>8*1024*1024||!heldMime(blob.type))throw Error('対応形式の8 MB以下の音声を指定してください');
 const duration=knownDuration??(await labDecode(blob)).duration;
 if(!Number.isFinite(duration)||duration<.3||duration>60.1)throw Error('0.3〜60秒のテスト音声を指定してください');
 labDraft={audio:blob,source,capture,duration:Math.min(60,duration)};labEditId=null;
 $('labDraftInfo').textContent='音声 '+duration.toFixed(1)+'秒・'+blob.type+'・'+Math.round(blob.size/1024)+' KB';labPreview(blob);labUpdate()
}
async function labStartMic(){
 if(labMic||labWork||!$('labConsent').checked)return;
 const Recorder=window.MediaRecorder;if(!Recorder||!navigator.mediaDevices?.getUserMedia){labStatus('マイク録音非対応です。音声ファイルを選択してください。',true);return}
 releaseWarmMic();const h={parts:[],cancel:false,stream:null};labMic=h;labUpdate();
 try{
  h.stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true},video:false});
  if(h.cancel||labMic!==h||document.hidden){h.stream.getTracks().forEach(t=>t.stop());return}
  const settings=h.stream.getAudioTracks()[0]?.getSettings?.()||{};h.capture={requested:{echoCancellation:true,noiseSuppression:true,autoGainControl:true}};for(const k of ['sampleRate','sampleSize','channelCount','echoCancellation','noiseSuppression','autoGainControl'])if(typeof settings[k]==='number'||typeof settings[k]==='boolean')h.capture[k]=settings[k];
  const mimeType=heldFormat(Recorder);h.rec=mimeType?new Recorder(h.stream,{mimeType}):new Recorder(h.stream);
  h.rec.ondataavailable=e=>{if(e.data?.size)h.parts.push(e.data)};
  h.rec.onerror=()=>{h.cancel=true;labStopMic(true);labStatus('録音に失敗しました。',true)};
  h.rec.onstop=async()=>{clearTimeout(h.timer);h.stream.getTracks().forEach(t=>t.stop());const duration=(performance.now()-h.started)/1000;if(labMic!==h)return;try{if(!h.cancel&&!document.hidden){const type=(h.parts.find(x=>x.type)?.type||h.rec.mimeType||'').split(';')[0].toLowerCase();await labAcceptAudio(new Blob(h.parts,{type}),'recorded',h.capture,Math.min(60,duration));labStatus('音声を確認して、正解文と一緒に保存してください。')}}catch(e){labStatus(e.message,true)}finally{labMic=null;$('labRecord').textContent='録音開始';labUpdate()}};
  h.started=performance.now();h.rec.start();h.timer=setTimeout(()=>labStopMic(false),60000);$('labRecord').textContent='録音停止';labStatus('録音中（APIへはまだ送信していません）')
 }catch(e){h.stream?.getTracks().forEach(t=>t.stop());if(labMic===h)labMic=null;$('labRecord').textContent='録音開始';labStatus('マイクを利用できません。',true);labUpdate()}
}
function labStopMic(cancel=false){
 const h=labMic;if(!h)return;h.cancel||=cancel;clearTimeout(h.timer);
 if(h.stopping)return;
 if(h.rec&&h.rec.state!=='inactive'){try{h.stopping=true;labUpdate();h.rec.stop();return}catch{}}
 h.stream?.getTracks().forEach(t=>t.stop());labMic=null;$('labRecord').textContent='録音開始';labUpdate()
}
async function labSaveClip(){
 if($('labSave').disabled)return;
 const expected=$('labExpected').value.trim(),essential=$('labEssential').value.trim(),draft=labDraft;
 if(!draft||!labText(expected))return;
 const others=labClips.filter(c=>c.id!==labEditId),total=others.reduce((n,c)=>n+c.audio.size,0)+draft.audio.size;
 if(others.length>=LAB_MAX_CLIPS||total>LAB_MAX_BYTES){labStatus('保存上限（12件・24 MB）に達しました。不要な音声を削除してください。',true);return}
 labOpening=true;labUpdate();
 try{
  const sha256=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await draft.audio.arrayBuffer())),x=>x.toString(16).padStart(2,'0')).join('');
  const c={...draft,id:labEditId||labId(),createdAt:draft.createdAt||new Date().toISOString(),expected,essential,sha256};await labStore('clips','put',c);labClips=[...others,c];labSelected.add(c.id);labClearDraft();labShowCorpus();labStatus('テスト音声を端末に保存しました。')
 }catch(e){labStatus(e.message,true)}finally{labOpening=false;labUpdate()}
}
function labProfile(key){return {model:'gpt-transcribe',prompt:$('labPrompt'+key).value.trim().slice(0,1000),terms:$('labTerms'+key).value.slice(0,500),preprocess:['original','wav','gain'].includes($('labAudio'+key).value)?$('labAudio'+key).value:'original'}}
async function labPrepare(clip,profile){
 if(profile.preprocess==='original')return {audio:clip.audio,preprocess:{mode:'original'}};
 const decoded=await labDecode(clip.audio),Offline=window.OfflineAudioContext||window.webkitOfflineAudioContext;if(!Offline)throw Error('WAV変換はこのブラウザに対応していません');
 if(decoded.duration>60.1)throw Error('60秒以内の音声を指定してください');
 const ctx=new Offline(1,Math.ceil(decoded.duration*16000),16000),source=ctx.createBufferSource();source.buffer=decoded;source.connect(ctx.destination);source.start();const out=await ctx.startRendering();
 const wav=labWav(out.getChannelData(0),16000,profile.preprocess==='gain');return {audio:new Blob([wav.buffer],{type:'audio/wav'}),preprocess:{mode:profile.preprocess,sampleRate:16000,channels:1,peak:wav.peak,rms:wav.rms,gain:wav.gain}}
}
function labScore(clip,text){
 const cer=labCER(clip.expected,text),important=labImportant(clip.essential,text),numbers=numberTokens(clip.expected);
 return {cer,important,numeric:numbers.length?(!numericReview(clip.expected,text)):null}
}
async function labRunOne(clip,profile,work){
 const prepared=await labPrepare(clip,profile);if(work.signal.aborted)throw Error('中止しました');
 const file=prepared.audio,form=new FormData();form.append('file',file,'test.'+heldMime(file.type));form.append('terms',profile.terms);form.append('lab','1');form.append('lab_prompt',profile.prompt);
 const started=performance.now(),r=await personalFetch('/transcribe',{method:'POST',headers:{'X-Atom':'1'},body:form,signal:work.signal});const d=await r.json();
 if(!r.ok)throw Error(d.error||'音声APIエラー '+r.status);
 const seconds=Number.isFinite(d.seconds)?d.seconds:clip.duration,cost=seconds/60*.0045;addCost(cost);
 if(d.labVersion!==1||typeof d.rawText!=='string'||d.input?.prompt!==profile.prompt)throw Error('専用APIサーバーを更新してください。認識条件を確認できません。');
 const result={model:d.model,raw:d.rawText,normalized:d.text,input:d.input,preprocess:prepared.preprocess,seconds,recognitionMs:Math.round(performance.now()-started),recognitionCost:cost,rawScore:labScore(clip,d.rawText),normalizedScore:labScore(clip,d.text)};
 if(work.proof&&d.text.trim()&&!work.signal.aborted){
  const metrics=newRecordingMetrics(),t=performance.now();
  try{const p=await proofDocument(d.text,true,work.signal,'','',true,metrics);result.proof={text:p.text,score:labScore(clip,p.text),diagnostics:p.diagnostics||[],fastPass:p.fastPass===true,ms:Math.round(performance.now()-t),cost:metrics.reviews.reduce((n,v)=>n+(Number.isFinite(v.cost)?v.cost:0),0),complete:!metrics.incomplete&&metrics.reviews.every(v=>v.costComplete!==false)}}
  catch(e){result.proof={error:'校閲に失敗しました',diagnostics:metrics.reviews,ms:Math.round(performance.now()-t),cost:metrics.reviews.reduce((n,v)=>n+(Number.isFinite(v.cost)?v.cost:0),0),complete:false}}
 }return result
}
function labSummary(results,key){
 const entries=results.map(x=>x[key]).filter(x=>x&&!x.error),sum=entries.reduce((s,x)=>{const c=x.rawScore.cer,n=x.normalizedScore.cer,p=x.proof?.score?.cer;if(c){s.errors+=c.errors;s.chars+=c.characters}if(n){s.normalErrors+=n.errors;s.normalChars+=n.characters}if(p){s.proofErrors+=p.errors;s.proofChars+=p.characters}const i=x.normalizedScore.important;s.terms+=i.total;s.matched+=i.matched;if(x.normalizedScore.numeric!==null){s.numbers++;if(x.normalizedScore.numeric)s.numericMatch++}s.ms+=x.recognitionMs;s.cost+=x.recognitionCost+(x.proof?.cost||0);if(x.proof&&!x.proof.error){s.reviews++;if(x.proof.fastPass)s.passed++;if(x.proof.complete===false)s.incomplete=true}if(x.proof?.error)s.incomplete=true;return s},{errors:0,chars:0,normalErrors:0,normalChars:0,proofErrors:0,proofChars:0,terms:0,matched:0,numbers:0,numericMatch:0,ms:0,cost:0,reviews:0,passed:0,incomplete:false});
 return {completed:entries.length,...sum}
}
const labRate=(errors,count)=>count?(errors/count*100).toFixed(1)+'%':'—';
function labRenderResult(report){
 labReport=report||null;const root=$('labResults');root.replaceChildren();if(!report){labUpdate();return}
 const sum=labEl('div',undefined,'lab-result'),parts=[];
 for(const k of ['A','B']){const a=labSummary(report.results,k);parts.push('条件 '+k+' · '+a.completed+'/'+report.clips.length+'件\n認識原文 CER '+labRate(a.errors,a.chars)+' → 表記後 '+labRate(a.normalErrors,a.normalChars)+(a.proofChars?' → 校閲後 '+labRate(a.proofErrors,a.proofChars):'')+'\n重要語一致 '+(a.terms?a.matched+'/'+a.terms:'—')+' ／ 数値・単位一致 '+(a.numbers?a.numericMatch+'/'+a.numbers:'—')+'\n平均音声処理 '+(a.completed?(a.ms/a.completed/1000).toFixed(2)+'秒':'—')+' ／ 概算 '+labMoney(a.cost)+(a.incomplete?'（取得分）':'')+(a.reviews?'\n校閲実行後の高速判定通過 '+a.passed+'/'+a.reviews:''))}
 sum.textContent=parts.join('\n\n')+(report.stopped?'\n\n途中結果（費用は取得分のみ）：'+report.stopped:'')+'\n\nCERは空白・句読点を除いた文字誤り率。重要語と数値は機械的な一致判定です。費用は1ドル=150円の概算。';root.append(sum);
 for(const entry of report.results){const d=labEl('details'),clip=report.clips.find(c=>c.id===entry.id),h=labEl('summary',clip.expected.slice(0,45));d.append(h,labEl('p','正解：'+clip.expected,'lab-result'));for(const k of ['A','B']){const r=entry[k];if(!r)continue;const lines=['条件 '+k];if(r.error)lines.push(r.error);else{lines.push('認識原文：'+r.raw,'表記処理後：'+r.normalized,'CER '+labRate(r.rawScore.cer?.errors,r.rawScore.cer?.characters),'未一致の重要語：'+(r.normalizedScore.important.missing.join('、')||'なし'),'認識 '+(r.recognitionMs/1000).toFixed(2)+'秒・'+labMoney(r.recognitionCost));if(r.proof)lines.push(r.proof.error||'校閲後：'+r.proof.text,'校閲 '+labMoney(r.proof.cost))}d.append(labEl('p',lines.join('\n'),'lab-result'))}root.append(d)}
 labUpdate()
}
function labShowRuns(){const box=$('labRuns');box.replaceChildren(labEl('option','検証結果なし'));box.children[0].value='';for(const r of labRuns){const opt=labEl('option',new Date(r.createdAt).toLocaleString('ja-JP')+' · '+r.clips.length+'件');opt.value=r.id;box.append(opt)}box.value=labReport?.id||'';labUpdate()}
async function labRun(){
 if($('labRun').disabled||labWork)return;
 const clips=labClips.filter(c=>labSelected.has(c.id)),profiles={A:labProfile('A'),B:labProfile('B')},withProof=$('labProof').checked===true;
 const desc=clips.length+'件の架空音声を2条件で比較し、音声APIを'+clips.length*2+'回呼び出します。概算 '+labMoney(clips.reduce((n,c)=>n+c.duration,0)*2/60*.0045)+(withProof?' ＋ AI校閲費用。':'。')+' PC送信は行いません。';
 const controller=new AbortController(),work={controller,signal:controller.signal,proof:withProof};labWork=work;labUpdate();
 try{
  if(!await confirmUI('A/B検証を実行',desc,'実行'))return;
  const st=await personalFetch('/status',{signal:work.signal}),status=st.ok?await st.json():null;if(status?.transcriptionLab!==1)throw Error('専用APIサーバーを更新してから検証してください。');
  const report={schema:1,id:labId(),createdAt:new Date().toISOString(),profiles,proofModel:withProof?settings.proofModel:null,clips:clips.map(({audio,...c})=>({...c,mime:audio.type,bytes:audio.size})),results:[],stopped:null};
  let count=0;
  for(const clip of clips){
   if(work.signal.aborted){report.stopped='中止';break}
   const entry={id:clip.id};report.results.push(entry);
   for(const key of ['A','B']){
    if(work.signal.aborted){report.stopped='中止';break}
    labStatus('検証中 '+(++count)+' / '+clips.length*2+'（条件 '+key+'）');
    try{entry[key]=await labRunOne(clip,profiles[key],work);if(entry[key].proof?.error){report.stopped='校閲エラーのため停止';break}}catch(e){entry[key]={error:work.signal.aborted?'中止':'処理失敗：'+String(e.message||'エラー').slice(0,200)};report.stopped=entry[key].error;break}
    labRenderResult(report)
   }
   if(report.stopped)break
  }
  if(work.signal.aborted&&!report.stopped)report.stopped='中止';labRenderResult(report);
  try{await labStore('runs','put',report);labRuns=[report,...labRuns.filter(r=>r.id!==report.id)];for(const old of labRuns.slice(10))await labStore('runs','delete',old.id);labRuns=labRuns.slice(0,10);labShowRuns()}catch(e){labStatus('結果は表示していますが、端末に保存できませんでした。JSON出力で保存してください。',true);return}
  labStatus(report.stopped?'途中結果を保存しました。'+report.stopped:'検証完了。結果を保存しました。')
 }catch(e){labStatus(e.message||'検証できませんでした',true)}finally{labWork=null;labUpdate()}
}
async function openTranscriptionLab(){
 if($('transcriptionLab').open||labMic||labWork||starting||recording||finishing||writing||liveWorkPending())return;
 $('labConsent').checked=false;$('transcriptionLab').showModal();labOpening=true;labUpdate();
 if(!labInitialized){$('labPromptA').value=$('labPromptB').value=LAB_PROMPT;$('labTermsA').value=settings.terms;$('labTermsB').value='';$('labAudioA').value=$('labAudioB').value='original';labInitialized=true}
 try{labClips=await labStore('clips','getAll');labClips.sort((a,b)=>a.createdAt.localeCompare(b.createdAt));labSelected=new Set(labClips.map(c=>c.id));labRuns=await labStore('runs','getAll');labRuns.sort((a,b)=>b.createdAt.localeCompare(a.createdAt));labShowCorpus();labRenderResult(labRuns[0]);labShowRuns();labStatus('')}
 catch(e){labStatus(e.message,true)}finally{labOpening=false;labUpdate()}
}
function labClose(){if(labOpening||labWork||labMic)return;labClearDraft();labUrls.forEach(u=>URL.revokeObjectURL(u));labUrls=[];$('labClips').replaceChildren();$('transcriptionLab').close()}
$('openLab').onclick=()=>void openTranscriptionLab();$('labClose').onclick=labClose;
$('transcriptionLab').oncancel=e=>{e.preventDefault();labClose()};
$('labRecord').onclick=()=>labMic?labStopMic():void labStartMic();
$('labFile').onchange=async()=>{const f=$('labFile').files?.[0];if(!f||!$('labConsent').checked||labWork||labMic)return;labOpening=true;labUpdate();try{const type=labAudioType(f);if(!type)throw Error('対応する音声形式を指定してください');await labAcceptAudio(new Blob([f],{type}),'imported');labStatus('正解文と一緒に保存してください。')}catch(e){labStatus(e.message,true)}finally{labOpening=false;labUpdate()}};
$('labSave').onclick=()=>void labSaveClip();$('labDiscard').onclick=labClearDraft;$('labRun').onclick=()=>void labRun();$('labCancel').onclick=()=>labWork?.controller.abort();
for(const id of ['labConsent','labExpected','labEssential','labProof'])$(id).oninput=labUpdate;
$('labRuns').onchange=()=>labRenderResult(labRuns.find(r=>r.id===$('labRuns').value));
$('labExport').onclick=()=>{if(labReport)labExportJson(labReport,'AtomVoice-test-'+labReport.id+'.json')};
$('labCopy').onclick=async()=>{if(!labReport)return;try{await navigator.clipboard.writeText(JSON.stringify(labReport,null,2));labStatus('結果をコピーしました。')}catch{labStatus('コピーできません。JSON出力をご利用ください。',true)}};
$('labDeleteRun').onclick=async()=>{if(!labReport||labWork)return;const id=labReport.id;if(!await confirmUI('検証結果を削除','この結果を端末内から削除します。','削除'))return;try{await labStore('runs','delete',id);labRuns=labRuns.filter(r=>r.id!==id);labRenderResult(labRuns[0]);labShowRuns()}catch(e){labStatus(e.message,true)}};
function sessionDiagnosticLog(){
 const ids=new Map(),recordings=[];
 const register=record=>{if(record&&!ids.has(record)){ids.set(record,recordings.length+1);recordings.push({id:recordings.length+1,audio:record.audio,config:record.config,recognitions:record.recognitions||[],reviews:record.reviews,open:record.open,pending:record.pending,incomplete:record.incomplete})}};
 sessionRecordingLog.forEach(register);
 const rows=liveRows.map(r=>{const record=r.recordingMetrics;register(record);
  return {id:r.id,recording:ids.get(record)||null,displayed:r.text,state:r.state,source:r.reviewInfo?.raw??r.original??r.text,review:r.reviewInfo||null,note:r.note||''}})
 return {schema:1,exportedAt:new Date().toISOString(),settings:{recordMode:settings.recordMode,proofModel:settings.proofModel,aiProof:settings.holdProof,terms:settings.terms},recordings,rows,pcHistory:history.map(({text,auto,time})=>({text,auto,time}))}
}
$('exportDiagnosticLog').onclick=async()=>{if(!liveRows.length&&!history.length&&!sessionRecordingLog.length){message('このページの履歴はありません。');return}if(!await confirmUI('診断ログを出力','認識・校閲・送信した文章が含まれます。患者情報がないことを確認してください。音声や接続コードは含みません。','JSON出力'))return;$('diagnosticJson').value=JSON.stringify(sessionDiagnosticLog(),null,2);$('diagnosticNotice').textContent='';$('diagnosticExport').showModal()};
$('diagnosticSave').onclick=()=>labDownload(new Blob([$('diagnosticJson').value],{type:'application/json'}),'AtomVoice-diagnostics-'+new Date().toISOString().replace(/[:.]/g,'-')+'.json');
$('diagnosticCopy').onclick=async()=>{try{await navigator.clipboard.writeText($('diagnosticJson').value);$('diagnosticNotice').textContent='コピーしました'}catch{$('diagnosticJson').focus();$('diagnosticJson').select();$('diagnosticNotice').textContent='選択した本文を手動でコピーしてください'}};
$('diagnosticClose').onclick=()=>$('diagnosticExport').close();$('diagnosticExport').onclose=()=>{$('diagnosticJson').value=''};
`;
