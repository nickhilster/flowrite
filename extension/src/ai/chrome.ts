import { AI_SCHEMA } from './contracts';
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
export async function runChrome(prompt:string,signal:AbortSignal,progress:(text:string)=>void):Promise<unknown> {
  const api=chromeModel();
  if (!api) throw new Error('Chrome built-in AI is unavailable.');
  progress('Opening Chrome AI session…');
  const session=await api.create({...CHROME_LANGUAGE_OPTIONS,signal,monitor(m) {
    m.addEventListener('downloadprogress',e=>{
      const loaded=(e as Event & {loaded?:number}).loaded;
      progress(typeof loaded==='number'?'Preparing Chrome AI · '+Math.round(loaded*100)+'%':'Preparing Chrome AI…');
    });
  }});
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
  } finally { session.removeEventListener?.('contextoverflow',onOverflow); session.destroy(); }
}
