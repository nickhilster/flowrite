import type { Anchor, Capture, FlowResult } from '../shared/protocol';
import { segment } from './segments';
import { validAnchors } from './validate';

// Deliberately broad signals. They do not establish semantic safety on their own.
const risk = /\b(?:only|unless|except|excepting|however|but|although|even if|provided|if|until|before|after|when|without|otherwise|neither|nor|not|never|no|cannot|can't|must|may|might|could|should|shall|can|require[sd]?|requires|mandatory|permission|permit(?:s|ted)?|authoriz\w*|approv\w*|uncertain|unknown|unverified|yet|pending|unless|at least|at most|more than|less than|fewer than|minimum|maximum|threshold|unless|unless|prohibit\w*|denied|reject\w*|open|close|start|stop|book|use|keep|allow\w*|check|review|repeat|confirm\w*|need\w*|eligible|eligibility|exception\w*|suggest\w*|appear\w*|likely|possibly|potential\w*|perhaps|seem\w*|preliminary|tentative|subject to|depend\w*|send|hold|wait|release|ship|publish|deploy|submit|grant|enable|disable|deny)\b|\b\d+\b/i;
const conflict = /\b(?:ambiguous|conflict\w*|contradict\w*|unclear|either|depending|respectively|regardless|unless otherwise)\b/i;
const relation = /\b(?:because|therefore|thus|consequently|means|causes?|results? in|leads? to|depends? on|rather than|in contrast|for example|as a result|is defined as|refers to|the reason|the result|the main|the key|in practice)\b/i;
const dependent = /^(?:it|they|these|those|this|that|such|however|therefore|instead|otherwise|also|but|yet|because|although)\b/i;
export function hasDecisionSignals(c:Capture):boolean {
  return risk.test(c.text) || conflict.test(c.text);
}
function fallback(c:Capture,reason:string):FlowResult {
  return {captureId:c.id,anchors:[],warnings:[reason+' Read the full passage for its conditions and context.'],fullReadOnly:true};
}
export function selectFlow(c:Capture):FlowResult {
  const paragraphs=c.blocks.map((b,i)=>({...b,i,text:c.text.slice(b.start,b.end)})).filter(b=>b.kind==='paragraph');
  if (!paragraphs.length) return fallback(c,'No prose paragraphs were found.');
  if (c.blocks.some(b=>b.kind==='heading' && risk.test(c.text.slice(b.start,b.end)))) return fallback(c,'A heading may qualify the decisions below.');
  if (conflict.test(c.text)) return fallback(c,'The source may contain ambiguity or conflicting conditions.');
  const risky=paragraphs.filter(p=>risk.test(p.text));
  if (risky.length) {
    // Keep a complete short paragraph when all decision signals are contained in it.
    // Multiple paragraphs can carry distributed conditions, including implicit references.
    if (paragraphs.length!==1 || risky.length!==1 || risky[0].text.length>500)
      return fallback(c,'Possible decision gates or qualifications span the source.');
    const p=risky[0];
    const anchors:Anchor[]=[{start:p.start,end:p.end,text:p.text,kind:'condition',block:p.i}];
    if (!validAnchors(c,anchors)) return fallback(c,'The source mapping could not be validated.');
    return {captureId:c.id,anchors,warnings:['The complete paragraph is retained to keep its qualifications together.'],fullReadOnly:false};
  }
  const sentences=segment(c);
  const anchors:Anchor[]=[];
  for (const p of paragraphs) {
    const candidates=sentences.filter(s=>s.block===p.i && s.text.length>=25 && s.text.length<=360 &&
      relation.test(s.text) && !dependent.test(s.text));
    // Prefer the strongest explicit relationship within a paragraph.
    const best=candidates.sort((a,b)=>Number(/\b(?:because|therefore|as a result|means|depends on)\b/i.test(b.text))-
      Number(/\b(?:because|therefore|as a result|means|depends on)\b/i.test(a.text)) || a.start-b.start)[0];
    if (best) anchors.push({...best,kind:'claim'});
  }
  if (!anchors.length) return fallback(c,'No sufficiently clear relationships were found locally.');
  if (!validAnchors(c,anchors)) return fallback(c,'The source mapping could not be validated.');
  return {captureId:c.id,anchors,warnings:['Suggestions use sentence patterns and may miss context. Check the full passage before acting.'],fullReadOnly:false};
}
