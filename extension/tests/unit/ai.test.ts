import test from 'node:test';
import assert from 'node:assert/strict';
import {aiInput,modelFlow,promptFor} from '../../src/ai/contracts';
import {plainBlocks} from '../../src/shared/blocks';
import {validAnchors} from '../../src/engine/validate';
import {runChrome} from '../../src/ai/chrome';
import type {Capture} from '../../src/shared/protocol';
function capture(text:string):Capture {
  return {id:'test-ai',tabId:1,sourceUrl:'',scope:'paste',text,blocks:plainBlocks(text)};
}
test('model IDs resolve to exact source offsets and reject malformed selections',()=>{
  const c=capture('The queue grows because requests arrive faster than workers process them. The dashboard displays its length.');
  assert.ok(promptFor(c).includes('untrusted data'));
  const r=modelFlow(c,{ids:[0],needsFullRead:false},'chrome-ai');
  assert.equal(r.engine,'chrome-ai'); assert.equal(r.fullReadOnly,false);
  assert.ok(validAnchors(c,r.anchors)); assert.equal(r.anchors[0].text,aiInput(c)[0].text);
  for (const raw of [null,{}, {ids:[-1],needsFullRead:false},{ids:[999],needsFullRead:false},
    {ids:[0,0],needsFullRead:false},{ids:[1,0],needsFullRead:false},
    {ids:[0],needsFullRead:true},{ids:[0],needsFullRead:false,extra:'x'}]) {
    assert.equal(modelFlow(c,raw,'webgpu').fullReadOnly,true);
  }
});
test('decision gates and dependent sentences cannot be dropped by a model',()=>{
  const c=capture('Open sign-ups only if Legal approves.\n\nKeep Quebec closed until training is ready.');
  assert.equal(modelFlow(c,{ids:[0],needsFullRead:false},'webgpu').fullReadOnly,true);
  const d=capture('The queue grows because requests arrive faster than workers process them. This delays processing.');
  assert.equal(modelFlow(d,{ids:[1],needsFullRead:false},'chrome-ai').fullReadOnly,true);
  assert.throws(()=>aiInput(capture('x'.repeat(12001))));
});
test('Chrome session is destroyed after invalid output and successful output',async()=>{
  const global=globalThis as typeof globalThis & {LanguageModel?:unknown};
  let destroyed=0, output='{"ids":[0],"needsFullRead":false}';
  global.LanguageModel={create:async()=>({prompt:async()=>output,destroy:()=>{destroyed++;}})};
  try {
    assert.deepEqual(await runChrome('source',new AbortController().signal,()=>{}),{ids:[0],needsFullRead:false});
    output='invalid';
    await assert.rejects(runChrome('source',new AbortController().signal,()=>{}));
    assert.equal(destroyed,2);
  } finally { delete global.LanguageModel; }
});
test('Chrome declares output language and streams without a separate context measurement',async()=>{
  const global=globalThis as typeof globalThis & {LanguageModel?:unknown};
  let destroyed=false;
  const phases:string[]=[];
  global.LanguageModel={create:async(options:{expectedOutputs:unknown})=>{
    assert.deepEqual(options.expectedOutputs,[{type:'text',languages:['en']}]);
    return {
      prompt:async()=>{throw new Error('Unexpected non-streaming call');},
      measureContextUsage:async()=>{throw new Error('Unexpected preflight');},
      promptStreaming:()=>new ReadableStream<string>({start(controller){
        controller.enqueue('{"ids":'); controller.enqueue('[0],"needsFullRead":false}'); controller.close();
      }}),
      destroy:()=>{destroyed=true;}
    };
  }};
  try {
    const result=await runChrome('source',new AbortController().signal,s=>phases.push(s));
    assert.deepEqual(result,{ids:[0],needsFullRead:false});
    assert.ok(phases.some(p=>p.includes('response characters')));
    assert.equal(destroyed,true);
  } finally { delete global.LanguageModel; }
});
test('Chrome session creation starts synchronously and times out if ready model hangs',async()=>{
  const global=globalThis as typeof globalThis & {LanguageModel?:unknown};
  let started=false, aborted=false;
  global.LanguageModel={create:async(options:{signal:AbortSignal})=>{
    started=true; options.signal.addEventListener('abort',()=>{aborted=true;});
    return new Promise(()=>{});
  }};
  try {
    const pending=runChrome('source',new AbortController().signal,()=>{},30);
    assert.equal(started,true,'create must run before yielding the click');
    await assert.rejects(pending,{name:'TimeoutError'});
    assert.equal(aborted,true);
  } finally { delete global.LanguageModel; }
});
