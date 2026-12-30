import { record, validId, validOffset, success, failure, type Scope } from '../shared/protocol';
import { extract, rangeFor, type Mapping } from './extract';
const isolated=globalThis as typeof globalThis & {__flowriteInstalled?:boolean};
if (!isolated.__flowriteInstalled) {
  isolated.__flowriteInstalled=true;
  let map:Mapping|null=null, observer:MutationObserver|null=null, style:HTMLStyleElement|null=null;
  const name='flowrite-reading-path';
  function removeHighlights() {
    if (typeof CSS!=='undefined' && 'highlights' in CSS) CSS.highlights.delete(name);
    style?.remove(); style=null;
  }
  function reset() { observer?.disconnect(); observer=null; removeHighlights(); map=null; }
  function stale() {
    if (!map || map.stale) return;
    map.stale=true; removeHighlights(); observer?.disconnect();
    void chrome.runtime.sendMessage({target:'worker-stale',id:map.capture.id}).catch(()=>{});
  }
  chrome.runtime.onMessage.addListener((msg:unknown,sender,respond)=>{
    if (sender.id!==chrome.runtime.id || !record(msg) || msg.target!=='content') return;
    try {
      if (msg.type==='clear') { reset(); respond(success(null)); return; }
      if (msg.type==='capture' && validId(msg.id) && validOffset(msg.tabId) && ['auto','selection','article'].includes(String(msg.scope))) {
        reset();
        map=extract(msg.id,msg.tabId,msg.scope as Scope);
        const current=map;
        observer=new MutationObserver(()=>{ if (map===current) stale(); });
        // Watch the document so replacing the article or its ancestors also invalidates it.
        observer.observe(document.documentElement,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:['hidden','style','class','aria-hidden','contenteditable']});
        respond(success(map.capture)); return;
      }
      if (!map || !validId(msg.id) || msg.id!==map.capture.id || map.stale) {
        respond(failure('The page changed or the capture expired. Refresh to read it again.')); return;
      }
      if (observer?.takeRecords().length) {
        stale(); respond(failure('The page changed. Refresh to read it again.')); return;
      }
      if (msg.type==='clear-highlights') {
        observer?.disconnect(); removeHighlights();
        observer?.observe(document.documentElement,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:['hidden','style','class','aria-hidden','contenteditable']});
        respond(success(null)); return;
      }
      if (msg.type==='navigate' && validOffset(msg.start) && validOffset(msg.end)) {
        const range=rangeFor(map,msg.start,msg.end);
        if (!range) { stale(); respond(failure('The source changed. Refresh the capture.')); return; }
        const el=range.startContainer.parentElement;
        el?.scrollIntoView({block:'center',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
        respond(success(null)); return;
      }
      if (msg.type==='highlight' && Array.isArray(msg.anchors)) {
        if (!('highlights' in CSS) || typeof Highlight==='undefined') {
          respond(failure('Page highlighting is unavailable. Use panel navigation.')); return;
        }
        const ranges:Range[]=[];
        for (const a of msg.anchors) {
          if (!record(a) || !validOffset(a.start) || !validOffset(a.end) || typeof a.text!=='string' || map.capture.text.slice(a.start,a.end)!==a.text) {
            respond(failure('Invalid highlight.')); return;
          }
          const range=rangeFor(map,a.start,a.end);
          if (!range) { stale(); respond(failure('The source changed. Refresh the capture.')); return; }
          ranges.push(range);
        }
        // Our stylesheet is outside the captured content and must not invalidate it.
        observer?.disconnect(); removeHighlights();
        if (ranges.length) {
          style=document.createElement('style');
          style.textContent='::highlight(flowrite-reading-path){background-color:#ffe08a;color:#202020}';
          (document.head ?? document.documentElement).append(style);
          CSS.highlights.set(name,new Highlight(...ranges));
        }
        observer?.observe(document.documentElement,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:['hidden','style','class','aria-hidden','contenteditable']});
        respond(success(null)); return;
      }
      respond(failure('Unknown content request.'));
    } catch (e) { respond(failure(e instanceof Error?e.message:'Capture failed.')); }
  });
}
