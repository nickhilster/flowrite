import test from 'node:test';
import assert from 'node:assert/strict';
import {validCapture,validBlocks,validId,MAX_CAPTURE} from '../../src/shared/protocol';
test('capture schema rejects invalid ids, offsets and oversized text',()=>{
  const c={id:'abc-1',tabId:1,sourceUrl:'https://example.test/',scope:'article',text:'Hello',blocks:[{start:0,end:5,kind:'paragraph'}]};
  assert.equal(validCapture(c),true);
  assert.equal(validCapture({...c,id:'../bad'}),false);
  assert.equal(validCapture({...c,text:'x'.repeat(MAX_CAPTURE+1)}),false);
  assert.equal(validBlocks('Hello',[{start:0,end:4,kind:'paragraph'},{start:3,end:5,kind:'paragraph'}]),false);
  assert.equal(validId(''),false);
});
