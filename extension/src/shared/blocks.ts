import type { Block } from './protocol';
// Blank lines delimit paragraphs in manually supplied text. Offsets retain the original text.
export function plainBlocks(text:string):Block[] {
  const out:Block[]=[];
  const re=/\S[\s\S]*?(?=\n\s*\n|$)/g;
  for (const m of text.matchAll(re)) {
    const value=m[0].trimEnd();
    if (value) out.push({start:m.index!,end:m.index!+value.length,kind:'paragraph'});
  }
  return out;
}
