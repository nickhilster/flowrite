import { worker, MAX_CAPTURE, type Session, type Reply } from '../shared/protocol';
const app=document.querySelector<HTMLDivElement>('#app')!;
const status=document.querySelector<HTMLParagraphElement>('#status')!;
let tabId:number|undefined, session:Session|undefined, mode:'flow'|'full'='flow';
let request=0;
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
  if (tabId!==state.tabId || session?.capture.id!==state.session?.capture.id) mode=state.session?.flow.fullReadOnly?'full':'flow';
  tabId=state.tabId; session=state.session;
  render();
  if (state.error) announce(state.error);
}
async function change(type:string,extra:Record<string,unknown>={}) {
  if (tabId===undefined) return;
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
      app.append(el('p','Local heuristic suggestions. Check the full passage before acting.'));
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
