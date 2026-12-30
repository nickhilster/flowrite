import { MAX_CAPTURE, type Block, type Capture, type Scope } from '../shared/protocol';
type Segment = {start:number; end:number; node:Text; offset:number; value:string};
export type Mapping = {capture:Capture; segments:Segment[]; root:Element; stale:boolean};
const excluded = 'script,style,noscript,template,nav,header,footer,aside,form,input,textarea,select,button,[contenteditable]:not([contenteditable="false"]),[hidden],[aria-hidden="true"],[role="navigation"],[role="banner"],[role="complementary"]';
const blocks = 'h1,h2,h3,h4,h5,h6,p,li,blockquote,pre,td,th,div,section,article,main,figcaption,dd,dt';
function visible(node:Text):boolean {
  for (let el=node.parentElement; el; el=el.parentElement) {
    if (el.matches(excluded)) return false;
    const style=getComputedStyle(el);
    if (style.display==='none' || style.visibility==='hidden' || style.visibility==='collapse') return false;
  }
  return true;
}
function articleRoot():Element {
  const candidates=[...document.querySelectorAll('article,main,[role="main"]')]
    .filter(el=>!el.closest(excluded));
  const score=(el:Element)=>[...el.querySelectorAll('p')].reduce((n,p)=>n+(p.textContent?.trim().length??0),0);
  const ranked=candidates.map(el=>({el,score:score(el)})).sort((a,b)=>b.score-a.score);
  if (ranked[0]?.score>=80) return ranked[0].el;
  const paragraphs=[...document.querySelectorAll('p')].filter(p=>!p.closest(excluded));
  if (paragraphs.reduce((n,p)=>n+(p.textContent?.trim().length??0),0)>=160) return document.body;
  throw new Error('No reliable article found. Select a passage or paste text in the panel.');
}
export function extract(id:string,tabId:number,scope:Scope):Mapping {
  const selection=window.getSelection();
  const range=selection && !selection.isCollapsed && selection.rangeCount ? selection.getRangeAt(0) : null;
  const useSelection=scope==='selection' || (scope==='auto' && !!range);
  if (useSelection && !range) throw new Error('No text selected. Select a passage or read the article.');
  const common=range?.commonAncestorContainer;
  const root=useSelection ? (common?.nodeType===Node.ELEMENT_NODE ? common as Element : common?.parentElement) : articleRoot();
  if (!root) throw new Error('Selection unavailable.');
  const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);
  const groups:{element:Element; nodes:{node:Text;offset:number;value:string}[]}[]=[];
  let n:Node|null;
  while ((n=walker.nextNode())) {
    const node=n as Text;
    if (!visible(node) || (useSelection && !range!.intersectsNode(node))) continue;
    let from=0, to=node.length;
    if (useSelection && range!.startContainer===node) from=range!.startOffset;
    if (useSelection && range!.endContainer===node) to=range!.endOffset;
    const value=node.data.slice(from,to);
    if (!value) continue;
    const element=node.parentElement?.closest(blocks) ?? root;
    const last=groups.at(-1);
    if (last?.element===element) last.nodes.push({node,offset:from,value});
    else groups.push({element,nodes:[{node,offset:from,value}]});
  }
  let text='';
  const segments:Segment[]=[];
  const result:Block[]=[];
  for (const group of groups) {
    const raw=group.nodes.map(n=>n.value).join('');
    const left=raw.length-raw.trimStart().length, right=raw.trimEnd().length;
    if (right<=left) continue;
    if (text) text+='\n\n';
    const start=text.length;
    let pos=0;
    for (const part of group.nodes) {
      const a=Math.max(left,pos), b=Math.min(right,pos+part.value.length);
      if (b>a) {
        const value=part.value.slice(a-pos,b-pos);
        segments.push({start:text.length,end:text.length+value.length,node:part.node,offset:part.offset+a-pos,value});
        text+=value;
      }
      pos+=part.value.length;
    }
    result.push({start,end:text.length,kind:/^H[1-6]$/.test(group.element.tagName)?'heading':'paragraph'});
    if (text.length>MAX_CAPTURE) throw new Error('Capture exceeds 120,000 characters. Select a smaller passage.');
  }
  if (!text.trim()) throw new Error('No readable text found. Select a passage or paste text in the panel.');
  return {capture:{id,tabId,sourceUrl:location.href,scope:useSelection?'selection':'article',text,blocks:result},segments,root,stale:false};
}
export function rangeFor(map:Mapping,start:number,end:number):Range|null {
  if (map.stale || !map.root.isConnected || !Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start<0 || end<=start || end>map.capture.text.length) return null;
  const parts=map.segments.filter(s=>s.end>start && s.start<end);
  if (!parts.length || parts.some(s=>!s.node.isConnected || s.node.data.slice(s.offset,s.offset+s.value.length)!==s.value)) return null;
  const first=parts[0], last=parts.at(-1)!;
  if (start<first.start || end>last.end) return null;
  const range=document.createRange();
  range.setStart(first.node,first.offset+start-first.start);
  range.setEnd(last.node,last.offset+end-last.start);
  // A range must still contain exactly the captured characters. Cross-block separators
  // are synthetic, so callers navigate and highlight within individual blocks.
  if (range.toString()!==map.capture.text.slice(start,end)) return null;
  return range;
}
