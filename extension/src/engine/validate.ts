import { record, validOffset, type Anchor, type Capture } from '../shared/protocol';
function boundary(text:string,n:number):boolean {
  return !(n>0 && n<text.length && /[\uD800-\uDBFF]/.test(text[n-1]) && /[\uDC00-\uDFFF]/.test(text[n]));
}
export function validAnchors(capture:Pick<Capture,'text'|'blocks'>, anchors:unknown):anchors is Anchor[] {
  if (!Array.isArray(anchors)) return false;
  let previous=0;
  for (const a of anchors) {
    if (!record(a) || !validOffset(a.start) || !validOffset(a.end) || !validOffset(a.block) ||
      a.start<previous || a.end<=a.start || a.end>capture.text.length ||
      !boundary(capture.text,a.start) || !boundary(capture.text,a.end) ||
      typeof a.text!=='string' || capture.text.slice(a.start,a.end)!==a.text ||
      !['claim','decision','condition'].includes(String(a.kind))) return false;
    const block=capture.blocks[a.block];
    if (!block || a.start<block.start || a.end>block.end) return false;
    previous=a.end;
  }
  return true;
}
