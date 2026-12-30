import type { Block, Capture } from '../shared/protocol';
export type Sentence = {start:number;end:number;block:number;text:string};
const sentenceSegmenter=new Intl.Segmenter('en',{granularity:'sentence'});
export function segment(capture:Pick<Capture,'text'|'blocks'>):Sentence[] {
  const out:Sentence[]=[];
  capture.blocks.forEach((b:Block,block:number)=>{
    if (b.kind==='heading') return;
    const value=capture.text.slice(b.start,b.end);
    for (const s of sentenceSegmenter.segment(value)) {
      const left=s.segment.length-s.segment.trimStart().length;
      const text=s.segment.trim();
      if (text) out.push({start:b.start+s.index+left,end:b.start+s.index+left+text.length,block,text});
    }
  });
  return out;
}
