import { build } from 'esbuild';
import { mkdir, copyFile, rm, readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
await rm('dist', {recursive:true, force:true});
await mkdir('dist', {recursive:true});
// Disable WebLLM's remote-code model catalog. Only our explicit, bundled
// runtime configuration is allowed. Fail closed if the pinned package changes.
const localCatalog={name:'local-webllm-catalog',setup(builder) {
  builder.onLoad({filter:/@mlc-ai\/web-llm\/lib\/index\.js$/},async args=>{
    let source=await readFile(args.path,'utf8');
    const start=source.indexOf('const prebuiltAppConfig = {');
    const end=source.indexOf('\n};',start);
    if (start<0 || end<0) throw new Error('Review the WebLLM catalog before upgrading.');
    source=source.slice(0,start)+'const prebuiltAppConfig = {cacheBackend:"cache",model_list:[]};'+source.slice(end+3);
    source=source.replace(/const modelLibURLPrefix = "[^"]*";/,'const modelLibURLPrefix = "";');
    return {contents:source,loader:'js',resolveDir:resolve(args.path,'..')};
  });
}};
await build({plugins:[localCatalog],entryPoints:{background:'src/background/index.ts', content:'src/content/index.ts', panel:'src/panel/index.ts', 'model-worker':'src/ai/model-worker.ts'}, outdir:'dist', bundle:true, format:'iife', target:'chrome116', sourcemap:false, minify:false});
for (const file of ['manifest.json','src/panel/panel.html','src/panel/panel.css']) {
  await copyFile(file, 'dist/'+file.split('/').at(-1));
}

const wasm='assets/models/qwen2-0.5b-webgpu.wasm';
const hash=createHash('sha256').update(await readFile(wasm)).digest('base64');
if (hash!=='YRtYT9RK8niUFjlWA5Zaa8B08hJxiK9Zf03aAW+9qxk=') throw new Error('Model runtime integrity check failed.');
await mkdir('dist/models',{recursive:true});
await copyFile(wasm,'dist/models/qwen2-0.5b-webgpu.wasm');
await mkdir('dist/licenses',{recursive:true});
for (const file of ['assets/licenses/WEB-LLM-APACHE-2.0.txt','assets/licenses/NOTICE.txt']) {
  await copyFile(file,'dist/licenses/'+file.split('/').at(-1));
}
