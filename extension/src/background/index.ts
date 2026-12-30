import { failure, success, record, validId, validCapture, type Reply, type Scope, type Session } from '../shared/protocol';
import { selectFlow } from '../engine/flow';
import { modelFlow } from '../ai/contracts';
import { plainBlocks } from '../shared/blocks';
import { MAX_CAPTURE, type Capture } from '../shared/protocol';

const key = (tabId:number) => 'flow:'+tabId;
async function get(tabId:number):Promise<Session|undefined> {
  return (await chrome.storage.session.get(key(tabId)))[key(tabId)] as Session|undefined;
}
async function clear(tabId:number) {
  await chrome.storage.session.remove(key(tabId));
  try { await chrome.tabs.sendMessage(tabId,{target:'content',type:'clear'}); } catch { /* no script */ }
}
async function content<T>(tabId:number, message:Record<string,unknown>):Promise<Reply<T>> {
  try { await chrome.scripting.executeScript({target:{tabId},files:['content.js']}); }
  catch { throw new Error('Flowrite cannot read this page. Open a supported page or paste text in the panel.'); }
  return await chrome.tabs.sendMessage(tabId,{target:'content',...message});
}
async function capture(tabId:number, scope:Scope) {
  await chrome.storage.session.remove('error:'+tabId);
  await clear(tabId);
  const id=crypto.randomUUID();
  const reply=await content<unknown>(tabId,{type:'capture',id,tabId,scope});
  if (!reply.ok) throw new Error(reply.error);
  if (!validCapture(reply.value) || reply.value.id!==id || reply.value.tabId!==tabId) throw new Error('Invalid capture.');
  const session:Session={capture:reply.value, flow:selectFlow(reply.value), highlights:false};
  await chrome.storage.session.set({[key(tabId)]:session});
  return session;
}
function open(tabId:number) {
  // Chrome requires this call directly within the user gesture.
  void chrome.sidePanel.open({tabId}).catch(()=>{});
}
async function invoke(tabId:number, scope:Scope) {
  try { await capture(tabId,scope); }
  catch (e) { await chrome.storage.session.set({['error:'+tabId]: e instanceof Error ? e.message : 'This page cannot be read. Try pasting text.'}); }
  await chrome.runtime.sendMessage({target:'panel',type:'changed'}).catch(()=>{});
}
chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.removeAll(() => chrome.contextMenus.create({id:'flow-read',title:'Read with Flowrite',contexts:['selection','page']}));
});
chrome.action.onClicked.addListener(tab => {
  if (tab.id===undefined) return;
  open(tab.id); void invoke(tab.id,'auto');
});
chrome.contextMenus.onClicked.addListener((info,tab) => {
  if (info.menuItemId!=='flow-read' || tab?.id===undefined) return;
  open(tab.id); void invoke(tab.id, info.selectionText ? 'selection':'article');
});
chrome.tabs.onRemoved.addListener(tabId => { void clear(tabId); void chrome.storage.session.remove('error:'+tabId); });
chrome.tabs.onUpdated.addListener((tabId,change) => {
  if (change.status==='loading' || change.url) {
    void clear(tabId); void chrome.storage.session.remove('error:'+tabId);
  }
});
chrome.runtime.onMessage.addListener((msg:unknown,sender,respond) => {
  if (record(msg) && msg.target==='worker-stale' && sender.id===chrome.runtime.id && sender.tab?.id!==undefined) {
    const tabId=sender.tab.id;
    void (async()=>{
      const session=await get(tabId);
      if (session && session.capture.id===msg.id) {
        session.stale=true; session.highlights=false;
        await chrome.storage.session.set({[key(tabId)]:session});
        await chrome.runtime.sendMessage({target:'panel',type:'changed'}).catch(()=>{});
      }
    })();
    return;
  }
  if (!record(msg) || msg.target!=='worker' || sender.id!==chrome.runtime.id || !sender.url?.startsWith(chrome.runtime.getURL(''))) return;
  void (async () => {
    if (msg.type==='active') {
      const [tab]=await chrome.tabs.query({active:true,currentWindow:true});
      if (tab?.id===undefined) return failure('No active tab.');
      return success({tabId:tab.id,session:await get(tab.id),error:(await chrome.storage.session.get('error:'+tab.id))['error:'+tab.id]});
    }
    if (!Number.isSafeInteger(msg.tabId) || (msg.tabId as number)<0) return failure('Invalid tab.');
    const tabId=msg.tabId as number;
    if (msg.type==='capture' && ['auto','selection','article'].includes(String(msg.scope))) {
      await chrome.storage.session.remove('error:'+tabId);
      return success(await capture(tabId,msg.scope as Scope));
    }
    if (msg.type==='paste' && typeof msg.text==='string') {
      if (!msg.text.trim() || msg.text.length>MAX_CAPTURE) return failure('Paste between 1 and 120,000 characters.');
      await clear(tabId);
      await chrome.storage.session.remove('error:'+tabId);
      const capture:Capture={id:crypto.randomUUID(),tabId,sourceUrl:'',scope:'paste',text:msg.text,blocks:plainBlocks(msg.text)};
      const session:Session={capture,flow:selectFlow(capture),highlights:false};
      await chrome.storage.session.set({[key(tabId)]:session});
      return success(session);
    }
    if (msg.type==='clear') {
      await clear(tabId); await chrome.storage.session.remove('error:'+tabId); return success(null);
    }
    const session=await get(tabId);
    if (!session || !validId(msg.id) || session.capture.id!==msg.id) return failure('Capture expired. Refresh the page capture.');
    if (session.stale && (msg.type==='navigate' || msg.type==='highlights' || msg.type==='apply-ai')) return failure('The page changed. Refresh the capture.');
    if (msg.type==='apply-ai' && (msg.provider==='chrome-ai' || msg.provider==='webgpu')) {
      session.flow=modelFlow(session.capture,msg.result,msg.provider);
      session.highlights=false;
      try { await chrome.tabs.sendMessage(tabId,{target:'content',type:'clear-highlights',id:msg.id}); } catch { /* paste or unavailable */ }
      await chrome.storage.session.set({[key(tabId)]:session});
      return success(session);
    }
    if (msg.type==='navigate' && Number.isSafeInteger(msg.block)) {
      const anchor=session.flow.anchors[msg.block as number];
      if (!anchor) return failure('Passage unavailable.');
      return await content(tabId,{type:'navigate',id:msg.id,start:anchor.start,end:anchor.end});
    }
    if (msg.type==='highlights' && typeof msg.enabled==='boolean') {
      const reply=await content(tabId,{type:'highlight',id:msg.id,anchors:msg.enabled ? session.flow.anchors:[]});
      if (!reply.ok) return reply;
      session.highlights=msg.enabled;
      await chrome.storage.session.set({[key(tabId)]:session});
      return success(session);
    }
    return failure('Unknown request.');
  })().then(respond, e=>respond(failure(e instanceof Error ? e.message : 'This page is unavailable. Try pasting text.')));
  return true;
});
