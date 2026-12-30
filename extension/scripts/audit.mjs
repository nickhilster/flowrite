import {readFile,readdir} from 'node:fs/promises';
import assert from 'node:assert/strict';
const files=await readdir('dist');
assert.deepEqual(files.sort(),['background.js','content.js','manifest.json','panel.css','panel.html','panel.js'].sort());
const manifest=JSON.parse(await readFile('dist/manifest.json','utf8'));
assert.equal(manifest.manifest_version,3);
assert.equal(manifest.host_permissions,undefined);
assert.equal(manifest.content_scripts,undefined);
assert.deepEqual(manifest.permissions.sort(),['activeTab','scripting','contextMenus','sidePanel','storage'].sort());
for (const file of files) {
  const text=await readFile('dist/'+file,'utf8');
  assert.ok(!/\b(?:fetch|XMLHttpRequest|WebSocket|EventSource|importScripts|sendBeacon)\s*\(/.test(text),'Network API in '+file);
  assert.ok(!/<script[^>]+src=["']https?:/i.test(text),'Remote script in '+file);
}
console.log('Package audit passed: six local files, minimal declared permissions, no network API calls or remote scripts detected.');
