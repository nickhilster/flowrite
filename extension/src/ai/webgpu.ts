import { MODEL_HOSTS, WEBGPU_MODEL, webGpuConfig } from './webgpu-config';
import type { WebWorkerMLCEngine } from '@mlc-ai/web-llm';

export async function webGpuCapability():Promise<boolean> {
  try {
    const gpu=(navigator as unknown as {gpu?:{requestAdapter():Promise<{features:{has(name:string):boolean}}|null>}}).gpu;
    const adapter=await gpu?.requestAdapter();
    return !!adapter?.features.has('shader-f16');
  } catch { return false; }
}
export function requestModelPermission():Promise<boolean> {
  return chrome.permissions.request({origins:MODEL_HOSTS});
}
export async function runWebGpu(prompt:string,signal:AbortSignal,progress:(text:string)=>void):Promise<unknown> {
  progress('Checking WebGPU support…');
  if (!await webGpuCapability()) throw new Error('WebGPU with shader-f16 is unavailable on this device.');
  const {CreateWebWorkerMLCEngine}=await import('@mlc-ai/web-llm');
  if (signal.aborted) throw new DOMException('Cancelled','AbortError');
  const worker=new Worker(chrome.runtime.getURL('model-worker.js'),{type:'module'});
  let engine:WebWorkerMLCEngine|undefined;
  progress('Starting WebGPU and loading model files…');
  // Reject immediately on cancellation even if the runtime is still downloading.
  let rejectAbort:(reason:unknown)=>void=()=>{};
  const aborted=new Promise<never>((_,reject)=>{rejectAbort=reject;});
  const abort=()=>{worker.terminate(); rejectAbort(new DOMException('Cancelled','AbortError'));};
  signal.addEventListener('abort',abort,{once:true});
  worker.onerror=()=>rejectAbort(new Error('The WebGPU model worker failed to start.'));
  worker.onmessageerror=()=>rejectAbort(new Error('The WebGPU model worker returned an unreadable message.'));
  try {
    engine=await Promise.race([CreateWebWorkerMLCEngine(worker,WEBGPU_MODEL,{
      appConfig:webGpuConfig(chrome.runtime.getURL('models/qwen2-0.5b-webgpu.wasm')),
      logLevel:'ERROR',
      initProgressCallback:r=>progress((r.text || 'Preparing WebGPU model…')+(Number.isFinite(r.progress)?' · '+Math.round(r.progress*100)+'%':''))
    }),aborted]);
    progress('WebGPU model is ready. Analyzing the passage…');
    const response=await Promise.race([engine.chat.completions.create({
      messages:[{role:'user',content:prompt}],temperature:0.1,max_tokens:512,
      response_format:{type:'json_object'}
    }),aborted]);
    return JSON.parse(response.choices[0]?.message?.content??'');
  } finally {
    signal.removeEventListener('abort',abort);
    // Termination releases GPU resources and drops prompt state.
    worker.terminate();
  }
}
export async function removeWebGpuCache():Promise<void> {
  const {deleteModelAllInfoInCache}=await import('@mlc-ai/web-llm');
  await deleteModelAllInfoInCache(WEBGPU_MODEL,webGpuConfig(chrome.runtime.getURL('models/qwen2-0.5b-webgpu.wasm')));
  await chrome.permissions.remove({origins:MODEL_HOSTS});
}
