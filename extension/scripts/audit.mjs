import {readFile,readdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const files=(await readdir('dist',{recursive:true,withFileTypes:true})).filter(f=>f.isFile());
assert.equal(files.length,10);
const manifest=JSON.parse(await readFile('dist/manifest.json','utf8'));
assert.equal(manifest.manifest_version,3);
assert.equal(manifest.host_permissions,undefined);
assert.equal(manifest.content_scripts,undefined);
assert.deepEqual(manifest.permissions.sort(),['activeTab','scripting','contextMenus','sidePanel','storage'].sort());
assert.deepEqual(manifest.optional_host_permissions,['https://huggingface.co/*','https://*.cdn.hf.co/*','https://*.xethub.hf.co/*']);
assert.ok(manifest.content_security_policy.extension_pages.includes("script-src 'self' 'wasm-unsafe-eval'"));
for (const file of ['background.js','content.js','panel.html']) {
  const text=await readFile('dist/'+file,'utf8');
  assert.ok(!/\b(?:fetch|XMLHttpRequest|WebSocket|EventSource|importScripts|sendBeacon)\s*\(/.test(text),'Unexpected network call in '+file);
}
for (const file of ['panel.js','model-worker.js']) {
  const text=await readFile('dist/'+file,'utf8');
  assert.ok(!text.includes('raw.githubusercontent.com/mlc-ai/binary-mlc-llm-libs'),'Remote model code catalog');
  assert.ok(!/\b(?:eval|Function)\s*\(/.test(text),'Dynamic code execution in '+file);
}
const wasm=await readFile('dist/models/qwen2-0.5b-webgpu.wasm');
assert.equal(createHash('sha256').update(wasm).digest('base64'),'YRtYT9RK8niUFjlWA5Zaa8B08hJxiK9Zf03aAW+9qxk=');
console.log('Package audit passed: bundled runtime hash, local scripts, restricted CSP and optional download hosts verified. WebLLM contains network APIs for model assets.');
