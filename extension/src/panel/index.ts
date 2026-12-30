import { worker, MAX_CAPTURE, type Session, type Reply } from '../shared/protocol';
import { promptFor, type AiProvider } from '../ai/contracts';
import { chromeModel, runChrome, CHROME_LANGUAGE_OPTIONS } from '../ai/chrome';
import { abortable, watchProgress } from '../ai/task';
import { requestModelPermission, runWebGpu, webGpuCapability, removeWebGpuCache } from '../ai/webgpu';
const app=document.querySelector<HTMLDivElement>('#app')!;
const status=document.querySelector<HTMLParagraphElement>('#status')!;
let tabId:number|undefined, session:Session|undefined, mode:'flow'|'full'='flow';
let request=0;
let aiController:AbortController|undefined;
let aiStatus='';
let aiBusy=false;
function cancelAi() {
  aiController?.abort(); aiController=undefined; aiBusy=false; aiStatus='';
}
function aiMessage(text:string) {
  aiStatus=text;
  const target=document.getElementById('ai-phase');
  if (target) target.textContent=text;
  else render();
}
async function analyze(provider:AiProvider,chromeReady=false) {
  if (!session || tabId===undefined || aiBusy) return;
  const captured=session.capture, currentTab=tabId;
  let prompt:string;
  try { prompt=promptFor(captured); } catch (e) { aiMessage((e as Error).message); return; }
  if (provider==='webgpu' && prompt.length>6500) {
    aiMessage('Select a smaller passage for the WebGPU model context window.'); return;
  }
  // Request optional host access directly from the click gesture.
  const permission=provider==='webgpu'?requestModelPermission():Promise.resolve(true);
  const controller=new AbortController();
  aiController=controller; aiBusy=true;
  aiStatus=provider==='webgpu'?'Waiting for model download permission…':'Starting Chrome AI. The initial model download can take several minutes…';
  render();
  const watch=watchProgress(controller,(elapsed,idle)=>{
    if (aiController!==controller) return;
    const clock=document.getElementById('ai-elapsed');
    if (clock) clock.textContent=Math.floor(elapsed/1000)+'s elapsed'+
      (idle>=15000?' · No new progress reported for '+Math.floor(idle/1000)+'s. The model may still be loading.':'');
  });
  const report=(message:string)=>{
    if (aiController!==controller || controller.signal.aborted) return;
    watch.touch(); aiMessage(message);
  };
  try {
    // Chrome's create() may require the click's user activation. Do not await
    // even a resolved promise before invoking it.
    let work:Promise<unknown>;
    if (provider==='chrome-ai') {
      work=runChrome(prompt,controller.signal,report,chromeReady?60000:0);
    } else {
      if (!await abortable(permission,controller.signal)) throw new Error('Model download permission was declined.');
      work=runWebGpu(prompt,controller.signal,report);
    }
    const result=await abortable(work,controller.signal);
    if (controller.signal.aborted || aiController!==controller) return;
    const reply=await worker<Session>({type:'apply-ai',tabId:currentTab,id:captured.id,provider,result});
    if (!reply.ok) throw new Error(reply.error);
    if (controller.signal.aborted || tabId!==currentTab || session?.capture.id!==captured.id) return;
    session=reply.value; mode=session.flow.fullReadOnly?'full':'flow';
    aiStatus=session.flow.fullReadOnly?'Full Read retained for safety.':'Local AI path ready.';
  } catch (e) {
    if (controller.signal.reason?.name==='TimeoutError') aiStatus=controller.signal.reason.message;
    else if (!controller.signal.aborted) aiStatus='Local AI unavailable or failed. Existing reading path retained. '+(e instanceof Error?e.message:String(e));
  } finally {
    watch.stop();
    if (aiController===controller) { aiController=undefined; aiBusy=false; render(); }
  }
}
function el<K extends keyof HTMLElementTagNameMap>(tag:K,text?:string):HTMLElementTagNameMap[K] {
  const node=document.createElement(tag); if (text!==undefined) node.textContent=text; return node;
}
function button(text:string,action:()=>void):HTMLButtonElement {
  const b=el('button',text); b.type='button'; b.addEventListener('click',action); return b;
}
function announce(text:string) { status.textContent=text; }
async function call<T>(msg:Record<string,unknown>):Promise<T|undefined> {
  try {
    const r:Reply<T>=await worker<T>(msg);
    if (!r.ok) { announce(r.error); return; }
    return r.value;
  } catch { announce('Flowrite could not reach this tab. Try opening the extension again.'); }
}
async function load() {
  const seq=++request;
  const state=await call<{tabId:number;session?:Session;error?:string}>({type:'active'});
  if (seq!==request || !state) return;
  if (tabId!==state.tabId || session?.capture.id!==state.session?.capture.id || state.session?.stale) {
    cancelAi(); mode=state.session?.flow.fullReadOnly?'full':'flow';
  }
  tabId=state.tabId; session=state.session;
  render();
  if (state.error) announce(state.error);
}
async function change(type:string,extra:Record<string,unknown>={}) {
  if (tabId===undefined) return;
  if (['clear','capture','paste'].includes(type)) cancelAi();
  const result=await call<Session|null>({type,tabId,id:session?.capture.id,...extra});
  if (result===undefined) return;
  if (type==='clear') { session=undefined; mode='flow'; }
  else if (result) { session=result; if (type==='capture' || type==='paste') mode=result.flow.fullReadOnly?'full':'flow'; }
  render();
}
function fullAt(block:number) {
  mode='full'; render();
  document.getElementById('block-'+block)?.focus();
}
async function navigate(block:number,anchorIndex:number) {
  if (!session || tabId===undefined) return;
  if (session.capture.scope==='paste' || session.stale) { fullAt(block); return; }
  const result=await call<null>({type:'navigate',tabId,id:session.capture.id,block:anchorIndex});
  if (result===undefined) {
    announce('Page navigation unavailable. Showing the full passage in the panel.');
    fullAt(block);
  } else announce('Source passage brought into view.');
}
function render() {
  app.replaceChildren();
  if (aiBusy || aiStatus) {
    const progress=el('section'); progress.className='ai-progress'; progress.setAttribute('aria-label','Local AI status');
    const phase=el('p',aiStatus); phase.id='ai-phase'; phase.setAttribute('role','status'); phase.setAttribute('aria-live','polite');
    progress.append(phase);
    if (aiBusy) {
      const elapsed=el('p','0s elapsed'); elapsed.id='ai-elapsed'; elapsed.setAttribute('aria-hidden','true');
      progress.append(elapsed,button('Cancel analysis',()=>{cancelAi(); aiStatus='Analysis cancelled.'; render();}));
    }
    app.append(progress);
  }
  const actions=el('div'); actions.className='actions';
  actions.append(button('Read article',()=>void change('capture',{scope:'article'})),
    button('Read selection',()=>void change('capture',{scope:'selection'})));
  if (session) actions.append(button('Clear',()=>void change('clear')));
  app.append(actions);
  if (session) {
    const {capture,flow}=session;
    announce(session.stale?'Page changed. Refresh the capture or read the saved text.':
      capture.scope==='paste'?'Reading pasted text.':`Reading ${capture.scope}.`);
    if (session.stale) app.append(button('Refresh capture',()=>void change('capture',{scope:capture.scope==='selection'?'selection':'article'})));
    if (!session.stale) {
      const tools=el('details'); tools.open=aiBusy || !!aiStatus;
      tools.append(el('summary','Local AI'));
      tools.append(el('p','Analysis runs on this device. Chrome or WebGPU may download a model with your permission.'));
      let chromeReady=false;
      const native=button('Analyze with Chrome AI',()=>void analyze('chrome-ai',chromeReady));
      native.disabled=true;
      const api=chromeModel();
      if (api) void api.availability(CHROME_LANGUAGE_OPTIONS).then(availability=>{
        chromeReady=availability==='available';
        native.disabled=aiBusy || availability==='unavailable';
        native.textContent=availability==='downloadable'?'Download and use Chrome AI':'Analyze with Chrome AI';
      }).catch(()=>{});
      tools.append(native);
      const gpu=button('Download and use WebGPU model (~290 MB)',()=>void analyze('webgpu'));
      gpu.disabled=true; tools.append(gpu);
      void webGpuCapability().then(supported=>{
        gpu.disabled=aiBusy || !supported;
        if (!supported) gpu.textContent='WebGPU model unavailable on this device';
      });
      tools.append(el('p','WebGPU downloads Qwen from Hugging Face and requests access to its download hosts. No page text is sent.'));
      const remove=button('Remove WebGPU model and access',()=>{
        void removeWebGpuCache().then(()=>{aiMessage('WebGPU cache and access removed.');},
          ()=>aiMessage('Could not remove the model cache. Check Chrome extension storage.'));
      });
      remove.disabled=aiBusy; tools.append(remove);
      app.append(tools);
    }
    const modes=el('div'); modes.className='modes'; modes.setAttribute('aria-label','Reading mode'); modes.setAttribute('role','group');
    for (const [key,label] of [['full','Full Read'],['flow','Flow Read']] as const) {
      const b=button(label,()=>{mode=key;render();document.getElementById('mode-'+key)?.focus();});
      b.id='mode-'+key; b.setAttribute('aria-pressed',String(mode===key)); modes.append(b);
    }
    app.append(modes);
    if (capture.scope!=='paste' && !session.stale && !flow.fullReadOnly) {
      const label=el('label'); const check=el('input'); check.type='checkbox'; check.checked=session.highlights;
      check.addEventListener('change',()=>void change('highlights',{enabled:check.checked}).then(()=>{check.checked=session?.highlights??false;}));
      label.append(check,document.createTextNode(' Highlight source on page')); app.append(label);
    }
    if (mode==='flow') {
      app.append(el('p',flow.engine?'Local AI suggestions. Check the full passage before acting.':'Local heuristic suggestions. Check the full passage before acting.'));
      for (const warning of flow.warnings) app.append(el('p',warning));
      if (flow.fullReadOnly) {
        app.append(button('Open Full Read',()=>{mode='full';render();}));
      } else {
        const list=el('div'); list.className='anchors';
        capture.blocks.forEach((block,i)=>{
          if (block.kind==='heading') {
            const heading=el('h2',capture.text.slice(block.start,block.end));
            list.append(heading);
          }
          for (const a of flow.anchors.filter(a=>a.block===i)) {
            const item=el('div'); item.className='anchor';
            item.append(el('p',a.text),button('Go to source',()=>void navigate(a.block,flow.anchors.indexOf(a))),
              button('Full passage',()=>fullAt(a.block)));
            list.append(item);
          }
        });
        app.append(list);
      }
    } else {
      if (flow.fullReadOnly) for (const warning of flow.warnings) app.append(el('p',warning));
      const article=el('section'); article.className='full'; article.setAttribute('aria-label','Full captured text');
      let pos=0;
      capture.blocks.forEach((b,i)=>{
        article.append(document.createTextNode(capture.text.slice(pos,b.start)));
        const p=el(b.kind==='heading'?'h2':'p',capture.text.slice(b.start,b.end));
        p.id='block-'+i; p.tabIndex=-1; article.append(p); pos=b.end;
      });
      article.append(document.createTextNode(capture.text.slice(pos))); app.append(article);
    }
  } else announce('Choose an article, select text on the page, or paste text below.');
  const details=el('details'); details.open=!session;
  details.append(el('summary','Paste text locally'));
  const label=el('label','Text to read'); const input=el('textarea'); input.maxLength=MAX_CAPTURE; input.rows=6;
  label.append(input); details.append(label,button('Read pasted text',()=>void change('paste',{text:input.value})));
  app.append(details);
}
chrome.tabs.onActivated.addListener(()=>void load());
chrome.runtime.onMessage.addListener(msg=>{if (msg?.target==='panel' && msg.type==='changed') void load();});
void load();
