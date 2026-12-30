import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {plainBlocks} from '../../src/shared/blocks';
import {selectFlow} from '../../src/engine/flow';
import {segment} from '../../src/engine/segments';
import {validAnchors} from '../../src/engine/validate';
import type {Capture,Anchor} from '../../src/shared/protocol';
function capture(text:string):Capture {
  return {id:'test',tabId:1,sourceUrl:'',scope:'paste',text,blocks:plainBlocks(text)};
}
const cases: {name:string;source:string;key:string[]}[]=JSON.parse(readFileSync('tests/fixtures/cases.json','utf8'));
for (const fixture of cases) test('fidelity proxy: '+fixture.name,()=>{
  const c=capture(fixture.source), result=selectFlow(c);
  assert.ok(validAnchors(c,result.anchors));
  if (result.fullReadOnly) {assert.equal(result.anchors.length,0); assert.ok(result.warnings.length); return;}
  const path=result.anchors.map(a=>a.text).join('\n');
  for (const condition of fixture.key) assert.ok(path.includes(condition),'Missing condition: '+condition);
});
test('UTF-16 offsets, exact slices, invalid and overlapping anchors',()=>{
  const c=capture('😀 The queue grows because requests arrive faster than workers process them.');
  for (const s of segment(c)) assert.equal(c.text.slice(s.start,s.end),s.text);
  const a:Anchor={start:0,end:2,text:'😀',kind:'claim',block:0};
  assert.ok(validAnchors(c,[a]));
  assert.equal(validAnchors(c,[{...a,end:1,text:c.text.slice(0,1)}]),false);
  assert.equal(validAnchors(c,[{...a,text:'x'}]),false);
  assert.equal(validAnchors(c,[a,a]),false);
  assert.equal(validAnchors(c,[{...a,start:-1}]),false);
  assert.equal(validAnchors(c,[{...a,block:99}]),false);
});
test('distributed conditions and conflicting authority fall back',()=>{
  for (const name of ['meeting room','pilot expansion','after-hours bookings','conflicting authority','explanation uncertainty']) {
    assert.equal(selectFlow(capture(cases.find(c=>c.name===name)!.source)).fullReadOnly,true);
  }
});
test('simple relationships produce exact local anchors',()=>{
  const c=capture(cases.find(c=>c.name==='short explanation')!.source);
  const r=selectFlow(c);
  assert.equal(r.fullReadOnly,false);
  assert.ok(validAnchors(c,r.anchors));
});
test('qualifications in headings and implicit action warnings require full context',()=>{
  const heading=capture('Do not approve requests\n\nThe queue grows because requests arrive faster than workers process them.');
  heading.blocks[0].kind='heading';
  assert.equal(selectFlow(heading).fullReadOnly,true);
  const distributed=capture('The queue grows because requests arrive faster than workers process them.\n\nHold customer messages pending review.');
  assert.equal(selectFlow(distributed).fullReadOnly,true);
});
