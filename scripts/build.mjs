import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile, readdir } from 'node:fs/promises';
import { view, speechCheckView } from '../worker/core.js';
const dir=new URL('../console/public/',import.meta.url);
await mkdir(dir,{recursive:true});
const repo=process.env.ATOM_REPO_URL||'';
if(repo&&!/^https:\/\/github\.com\/[A-Za-z0-9_-]+\/[A-Za-z0-9_.-]+$/.test(repo))throw Error('ATOM_REPO_URL must be a clean public GitHub repository URL');
const deployLink=repo?' <a href="https://deploy.workers.cloudflare.com/?url='+encodeURIComponent(repo)+'" target="_blank" rel="noopener noreferrer">Deploy to Cloudflare</a> を開き、自分のCloudflareアカウントにAPI Workerを展開してください。':'配布元GitHubのREADMEにある「Deploy to Cloudflare」からAPI Workerを展開してください。現在は公開準備中のため、配布リンクは未確定です。';
const setup=(await readFile(new URL('../console/setup.template.html',import.meta.url),'utf8')).replace('<!-- DEPLOY_GUIDE -->',deployLink);
const csp="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; media-src blob:; connect-src https://*.workers.dev https://api.openai.com; base-uri 'none'; form-action 'none'; object-src 'none'";
const noNetwork=csp.replace('connect-src https://*.workers.dev https://api.openai.com',"connect-src 'none'");
function secureHTML(html,policy){
 assert(html.includes('<head>'));return html.replace('<head>','<head><meta http-equiv="Content-Security-Policy" content="'+policy+'"><meta name="referrer" content="no-referrer">');
}
const output={'index.html':secureHTML(view,csp),'speech-check.html':secureHTML(speechCheckView,noNetwork),'setup.html':secureHTML(setup,noNetwork)};
for(const [file,html] of Object.entries(output)){
 assert(!html.includes('oai-authenticated-user-id'));
 assert(!/-----BEGIN (?:EC |RSA )?PRIVATE KEY-----/.test(html));
 for(const m of html.matchAll(/<script>([\s\S]*?)<\/script>/g))new Function(m[1]);
 await writeFile(new URL(file,dir),html);
}
await writeFile(new URL('_headers',dir),`/*
  X-Content-Type-Options: nosniff
  Referrer-Policy: no-referrer
  X-Frame-Options: DENY
  Content-Security-Policy: frame-ancestors 'none'
  Cache-Control: no-cache
`);
const cfg=JSON.parse(await readFile(new URL('../console/wrangler.jsonc',import.meta.url),'utf8'));
assert(cfg.assets.directory==='./public'&&!cfg.main&&!cfg.assets.run_worker_first&&!cfg.routes);
assert.deepEqual((await readdir(dir)).sort(),['_headers','index.html','setup.html','speech-check.html']);
console.log('Static-only console built: index, setup, diagnostics, security headers. No Worker script, API keys or firmware.');
