import { AI_SCHEMA } from './contracts';
type ChromeSession={
  prompt(input:string,options:{responseConstraint:object;signal?:AbortSignal}):Promise<string>;
  destroy():void;
  contextWindow?:number;
  measureContextUsage?(input:string,options:{responseConstraint:object}):Promise<number>;
  addEventListener?(type:string,listener:()=>void):void;
  removeEventListener?(type:string,listener:()=>void):void;
};
type LanguageModelApi={
  availability():Promise<'available'|'downloadable'|'downloading'|'unavailable'>;
  create(options:{signal?:AbortSignal;monitor?:(m:EventTarget)=>void}):Promise<ChromeSession>;
};
export function chromeModel():LanguageModelApi|undefined {
  return (globalThis as typeof globalThis & {LanguageModel?:LanguageModelApi}).LanguageModel;
}
export async function runChrome(prompt:string,signal:AbortSignal,progress:(text:string)=>void):Promise<unknown> {
  const api=chromeModel();
  if (!api) throw new Error('Chrome built-in AI is unavailable.');
  const session=await api.create({signal,monitor(m) {
    m.addEventListener('downloadprogress',e=>{
      const loaded=(e as Event & {loaded?:number}).loaded;
      progress(typeof loaded==='number'?'Preparing Chrome AI · '+Math.round(loaded*100)+'%':'Preparing Chrome AI…');
    });
  }});
  if (signal.aborted) { session.destroy(); throw signal.reason; }
  progress('Chrome AI is ready. Analyzing the passage…');
  let overflow=false;
  const onOverflow=()=>{overflow=true;};
  session.addEventListener?.('contextoverflow',onOverflow);
  try {
    if (session.measureContextUsage && session.contextWindow) {
      const usage=await session.measureContextUsage(prompt,{responseConstraint:AI_SCHEMA});
      if (usage>=session.contextWindow) throw new Error('Select a smaller passage for Chrome AI.');
    }
    const result=await session.prompt(prompt,{responseConstraint:AI_SCHEMA,signal});
    if (overflow) throw new Error('Chrome AI exceeded its context window. Select a smaller passage.');
    return JSON.parse(result);
  } finally { session.removeEventListener?.('contextoverflow',onOverflow); session.destroy(); }
}
