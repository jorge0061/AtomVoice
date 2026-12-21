import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile, readdir, rm } from 'node:fs/promises';
import { view } from '../worker/core.js';
import { createHash, createPublicKey, verify } from 'node:crypto';
const dir=new URL('../console/public/',import.meta.url);
await mkdir(dir,{recursive:true});
const repo=process.env.ATOM_REPO_URL||'';
if(repo&&!/^https:\/\/github\.com\/[A-Za-z0-9_-]+\/[A-Za-z0-9_.-]+$/.test(repo))throw Error('ATOM_REPO_URL must be a clean public GitHub repository URL');
const deployLink=repo?' <a href="https://deploy.workers.cloudflare.com/?url='+encodeURIComponent(repo)+'" target="_blank" rel="noopener noreferrer">Deploy to Cloudflare</a> を開き、自分のCloudflareアカウントにAPI Workerを展開してください。':'配布元GitHubのREADMEにある「Deploy to Cloudflare」からAPI Workerを展開してください。現在は公開準備中のため、配布リンクは未確定です。';
const setup=(await readFile(new URL('../console/setup.template.html',import.meta.url),'utf8')).replace('<!-- DEPLOY_GUIDE -->',deployLink);
const csp="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; media-src blob:; connect-src 'self' https://*.workers.dev https://api.openai.com; base-uri 'none'; form-action 'none'; object-src 'none'";
const noNetwork=csp.replace("connect-src 'self' https://*.workers.dev https://api.openai.com","connect-src 'none'");
function secureHTML(html,policy){
 assert(html.includes('<head>'));return html.replace('<head>','<head><meta http-equiv="Content-Security-Policy" content="'+policy+'"><meta name="referrer" content="no-referrer">');
}
const output={'index.html':secureHTML(view,csp),'setup.html':secureHTML(setup,noNetwork)};
for(const [file,html] of Object.entries(output)){
 assert(!html.includes('oai-authenticated-user-id'));
 assert(!/-----BEGIN (?:EC |RSA )?PRIVATE KEY-----/.test(html));
 for(const m of html.matchAll(/<script>([\s\S]*?)<\/script>/g))new Function(m[1]);
 await writeFile(new URL(file,dir),html);
}
// Remove only generated legacy speech test and firmware assets from previous builds.
await rm(new URL('speech-check.html',dir),{force:true});
const releasesDir=new URL('../firmware/distribution/',import.meta.url);
const releaseManifest=JSON.parse(await readFile(new URL('releases.json',releasesDir),'utf8'));
assert(releaseManifest.schema===1&&releaseManifest.target==='ATOMC124'&&Array.isArray(releaseManifest.releases)&&releaseManifest.releases.length<=16);
const outFirmware=new URL('firmware/',dir);
await rm(outFirmware,{recursive:true,force:true});await mkdir(outFirmware,{recursive:true});
const builds=new Set(),sha=b=>createHash('sha256').update(b).digest('hex');
const publicKey=createPublicKey(await readFile(new URL('public-key.pem',releasesDir)));
assert(publicKey.asymmetricKeyType==='ec'&&publicKey.asymmetricKeyDetails.namedCurve==='prime256v1');
for(const r of releaseManifest.releases){
 assert(Number.isSafeInteger(r.build)&&r.build>=1004&&r.build<=0xffffffff&&!builds.has(r.build));
 builds.add(r.build);assert.equal(r.file,'AtomText-OTA'+r.build+'-C124.atomota');
 assert(Number.isSafeInteger(r.bytes)&&r.bytes>=32768&&r.bytes<=0x1e0000+134&&/^[0-9a-f]{64}$/.test(r.sha256)&&typeof r.notes==='string'&&r.notes.length<=600);
 const bytes=await readFile(new URL(r.file,releasesDir));assert.equal(bytes.length,r.bytes);assert.equal(sha(bytes),r.sha256);
 assert.equal(bytes.subarray(0,8).toString(),'ATOMC124');assert.equal(bytes.readUInt32LE(8),1);assert.equal(bytes.readUInt32LE(12),r.build);
 const sig=bytes.readUInt16LE(52),image=bytes.subarray(54+sig);
 assert(sig>=8&&sig<=80&&image.length>=32768&&image.length<=0x1e0000&&image.length===bytes.readUInt32LE(16)&&image[0]===0xe9);
 assert.equal(sha(image),bytes.subarray(20,52).toString('hex'));
 assert(verify('sha256',bytes.subarray(0,52),publicKey,bytes.subarray(54,54+sig)),'OTA signature invalid');
 assert(image.includes(Buffer.from('VER|C124|OTA'+r.build+'\0')),'OTA build marker mismatch');
 // Only explicitly listed and verified release packages are copied.
 await writeFile(new URL(r.file,outFirmware),bytes);
}
await writeFile(new URL('releases.json',outFirmware),JSON.stringify(releaseManifest));
await writeFile(new URL('_headers',dir),`/*
  X-Content-Type-Options: nosniff
  Referrer-Policy: no-referrer
  X-Frame-Options: DENY
  Content-Security-Policy: frame-ancestors 'none'
  Cache-Control: no-cache
`);
const cfg=JSON.parse(await readFile(new URL('../console/wrangler.jsonc',import.meta.url),'utf8'));
assert(cfg.assets.directory==='./public'&&!cfg.main&&!cfg.assets.run_worker_first&&!cfg.routes);
assert.deepEqual((await readdir(dir)).sort(),['_headers','firmware','index.html','setup.html']);
console.log('Static console built: index, setup, security headers and '+releaseManifest.releases.length+' verified OTA release(s). No Worker script or API keys.');

