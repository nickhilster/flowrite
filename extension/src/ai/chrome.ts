import { AI_SCHEMA } from './contracts';
import { abortable } from './task';
// Flowrite returns JSON sentence IDs using English instructions.
export const CHROME_LANGUAGE_OPTIONS={expectedOutputs:[{type:'text' as const,languages:['en']}]};
type PromptOptions={responseConstraint:object;signal?:AbortSignal};
type ChromeSession={
  prompt(input:string,options:PromptOptions):Promise<string>;
  promptStreaming?(input:string,options:PromptOptions):ReadableStream<string>;
  destroy():void;
  addEventListener?(type:string,listener:()=>void):void;
  removeEventListener?(type:string,listener:()=>void):void;
};
type LanguageModelApi={
  availability(options:typeof CHROME_LANGUAGE_OPTIONS):Promise<'available'|'downloadable'|'downloading'|'unavailable'>;
  create(options:typeof CHROME_LANGUAGE_OPTIONS & {signal?:AbortSignal;monitor?:(m:EventTarget)=>void}):Promise<ChromeSession>;
};
export function chromeModel():LanguageModelApi|undefined {
  return (globalThis as typeof globalThis & {LanguageModel?:LanguageModelApi}).LanguageModel;
}
export async function runChrome(prompt:string,signal:AbortSignal,progress:(text:string)=>void,
  startupTimeoutMs=0):Promise<unknown> {
  const api=chromeModel();
  if (!api) throw new Error('Chrome built-in AI is unavailable.');
  progress('Opening Chrome AI session…');
  const startup=new AbortController();
  const forwardAbort=()=>startup.abort(signal.reason);
  if (signal.aborted) forwardAbort();
  else signal.addEventListener('abort',forwardAbort,{once:true});
  // Only bound startup when Chrome had already reported the model available.
  // A download event means the browser needs more time to prepare the model.
  let timer:ReturnType<typeof setTimeout>|undefined;
  if (startupTimeoutMs>0) timer=setTimeout(()=>startup.abort(new DOMException(
    'Chrome did not open an AI session in time. Retry or use Full Read.','TimeoutError')),startupTimeoutMs);
  let session:ChromeSession;
  try {
    // Call create synchronously from the user's click, before any await.
    const creation=api.create({...CHROME_LANGUAGE_OPTIONS,signal:startup.signal,monitor(m) {
      m.addEventListener('downloadprogress',e=>{
        if (timer!==undefined) { clearTimeout(timer); timer=undefined; }
        const loaded=(e as Event & {loaded?:number}).loaded;
        progress(typeof loaded==='number'?'Preparing Chrome AI · '+Math.round(loaded*100)+'%':'Preparing Chrome AI…');
      });
    }});
    // Some browser versions can settle after cancellation. Release that session.
    void creation.then(s=>{if (startup.signal.aborted) s.destroy();},()=>{});
    session=await abortable(creation,startup.signal);
  } finally {
    if (timer!==undefined) clearTimeout(timer);
    signal.removeEventListener('abort',forwardAbort);
  }
  let destroyed=false;
  const destroy=()=>{ if (!destroyed) { destroyed=true; session.destroy(); } };
  signal.addEventListener('abort',destroy,{once:true});
  let overflow=false;
  const onOverflow=()=>{overflow=true;};
  session.addEventListener?.('contextoverflow',onOverflow);
  try {
    if (signal.aborted) throw signal.reason;
    progress('Chrome AI session ready. Analyzing the passage…');
    const options={responseConstraint:AI_SCHEMA,signal};
    let result='';
    if (session.promptStreaming) {
      const reader=session.promptStreaming(prompt,options).getReader();
      try {
        while (true) {
          const {value,done}=await reader.read();
          if (done) break;
          result+=value;
          if (result.length>16384) throw new Error('Chrome AI returned an oversized response.');
          progress('Analyzing with Chrome AI · '+result.length+' response characters received');
        }
      } finally { reader.releaseLock(); }
    } else {
      result=await session.prompt(prompt,options);
    }
    if (overflow) throw new Error('Chrome AI exceeded its context window. Select a smaller passage.');
    return JSON.parse(result);
  } finally {
    signal.removeEventListener('abort',destroy);
    session.removeEventListener?.('contextoverflow',onOverflow);
    destroy();
  }
}
