import test from 'node:test';
import assert from 'node:assert/strict';
import {abortable,watchProgress} from '../../src/ai/task';
test('cancellation releases a task whose provider never settles',async()=>{
  const c=new AbortController();
  const pending=abortable(new Promise<never>(()=>{}),c.signal);
  c.abort();
  await assert.rejects(pending,{name:'AbortError'});
});
test('silent tasks time out and progress resets the idle clock',async()=>{
  const c=new AbortController();
  let ticks=0;
  const watch=watchProgress(c,()=>{ticks++;},40,5);
  const touch=setInterval(()=>watch.touch(),10);
  try {
    await new Promise(r=>setTimeout(r,65));
    assert.equal(c.signal.aborted,false);
    clearInterval(touch);
    await assert.rejects(abortable(new Promise<never>(()=>{}),c.signal),{name:'TimeoutError'});
    assert.ok(ticks>0);
  } finally { clearInterval(touch); watch.stop(); }
});
