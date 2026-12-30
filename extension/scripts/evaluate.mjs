import {build} from 'esbuild';
import {readFile} from 'node:fs/promises';
const bundle=await build({stdin:{contents:`export {selectFlow} from './src/engine/flow'; export {plainBlocks} from './src/shared/blocks'; export {validAnchors} from './src/engine/validate';`,resolveDir:process.cwd()},bundle:true,platform:'node',format:'esm',write:false});
const {selectFlow,plainBlocks,validAnchors}=await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].text).toString('base64'));
const cases=JSON.parse(await readFile('tests/fixtures/cases.json','utf8'));
console.log('| Case | Result | Path words / source words | Condition phrases absent |');
console.log('| --- | --- | ---: | --- |');
for (const f of cases) {
  const c={id:'evaluation',tabId:0,sourceUrl:'',scope:'paste',text:f.source,blocks:plainBlocks(f.source)};
  const r=selectFlow(c);
  if (!validAnchors(c,r.anchors)) throw new Error('Invalid anchors: '+f.name);
  const path=r.anchors.map(a=>a.text).join(' ');
  const count=s=>s.trim()?s.trim().split(/\s+/).length:0;
  const missing=f.key.filter(k=>!path.includes(k));
  console.log('| '+f.name+' | '+(r.fullReadOnly?'Full Read fallback':'Extracted')+' | '+count(path)+' / '+count(f.source)+' | '+(missing.length?missing.length+' of '+f.key.length:'0')+' |');
  if (!r.fullReadOnly && missing.length) process.exitCode=1;
}
