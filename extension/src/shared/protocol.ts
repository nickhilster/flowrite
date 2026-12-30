export const MAX_CAPTURE = 120_000;
export type Block = {start:number; end:number; kind:'heading'|'paragraph'};
export type Capture = {id:string; tabId:number; sourceUrl:string; scope:'selection'|'article'|'paste'; text:string; blocks:Block[]};
export type Anchor = {start:number; end:number; text:string; kind:'claim'|'decision'|'condition'; block:number};
export type FlowResult = {captureId:string; anchors:Anchor[]; warnings:string[]; fullReadOnly:boolean; engine?:'chrome-ai'|'webgpu'};
export type Session = {capture:Capture; flow:FlowResult; highlights:boolean; stale?:boolean};
export type Scope = 'auto'|'selection'|'article';
export type Reply<T> = {ok:true; value:T}|{ok:false; error:string};
export const success = <T>(value:T):Reply<T> => ({ok:true,value});
export const failure = (error:string):Reply<never> => ({ok:false,error});
export function record(x:unknown): x is Record<string,unknown> {
  return typeof x === 'object' && x !== null && !Array.isArray(x);
}
export function validId(x:unknown):x is string { return typeof x === 'string' && /^[a-zA-Z0-9-]{1,80}$/.test(x); }
export function validOffset(x:unknown):x is number { return typeof x === 'number' && Number.isSafeInteger(x) && x >= 0; }
export function validBlocks(text:string, blocks:unknown):blocks is Block[] {
  if (!Array.isArray(blocks)) return false;
  let end = 0;
  return blocks.every(b => {
    if (!record(b) || !validOffset(b.start) || !validOffset(b.end) || b.start < end || b.end <= b.start || b.end > text.length || !['heading','paragraph'].includes(String(b.kind))) return false;
    end=b.end; return true;
  });
}
export function validCapture(x:unknown):x is Capture {
  return record(x) && validId(x.id) && validOffset(x.tabId) && typeof x.sourceUrl==='string' &&
    ['selection','article','paste'].includes(String(x.scope)) && typeof x.text==='string' &&
    x.text.length > 0 && x.text.length <= MAX_CAPTURE && validBlocks(x.text,x.blocks);
}
export function worker<T>(message:Record<string,unknown>):Promise<Reply<T>> {
  return chrome.runtime.sendMessage({target:'worker', ...message});
}
