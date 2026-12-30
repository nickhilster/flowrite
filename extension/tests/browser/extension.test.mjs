import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {chromium} from 'playwright';

const html=`<!doctype html><html lang="en"><head><title>Fixture</title></head><body>
<nav>Navigation should be excluded</nav><article><h1>Queue behavior</h1>
<p>The queue grows <em>because requests</em> arrive faster than workers process them. 😀</p>
<p>The dashboard displays the current queue length.</p>
<p hidden>Hidden text must be excluded.</p><div contenteditable="true">Private draft</div>
</article><a href="/next">Next page</a></body></html>`;
async function until(fn, message) {
  for (let i=0;i<100;i++) { const value=await fn(); if (value) return value; await new Promise(r=>setTimeout(r,50)); }
  throw new Error('Timed out: '+message);
}
test('unpacked extension reads, navigates, cleans up and handles dynamic pages', {timeout:60000}, async()=>{
  const server=createServer((req,res)=>{res.setHeader('content-type','text/html; charset=utf-8');res.end(req.url==='/next'?'<article><h1>Next</h1><p>A new page because the previous page ended.</p></article>':html);});
  await new Promise(r=>server.listen(0,'127.0.0.1',r));
  const profile=await mkdtemp(join(tmpdir(),'flowrite-test-'));
  const path=resolve('dist');
  let ctx;
  try {
    ctx=await chromium.launchPersistentContext(profile,{
      ...(process.env.FLOWRITE_CHROME?{executablePath:process.env.FLOWRITE_CHROME}:{}),
      headless:true,args:['--enable-unsafe-extension-debugging','--disable-extensions-except='+path,'--load-extension='+path]
    });
    const worker=ctx.serviceWorkers()[0]??await ctx.waitForEvent('serviceworker');
    const id=worker.url().split('/')[2];
    const manifest=await worker.evaluate(()=>chrome.runtime.getManifest());
    assert.equal(manifest.manifest_version,3);
    assert.equal(manifest.content_scripts,undefined);
    assert.equal(manifest.host_permissions,undefined);
    const requests=[];
    ctx.on('request',r=>{if (/^https?:/.test(r.url())) requests.push(r.url());});
    const page=await ctx.newPage();
    const base='http://127.0.0.1:'+server.address().port;
    await page.goto(base+'/');
    const cdp=await ctx.browser().newBrowserCDPSession();
    async function invoke() {
      await page.bringToFront();
      const {targetInfos}=await cdp.send('Target.getTargets',{filter:[{}]});
      const target=targetInfos.find(t=>t.type==='tab' && t.url===page.url());
      assert.ok(target,'tab target exists');
      await cdp.send('Extensions.triggerAction',{id,targetId:target.targetId});
    }
    async function state() {
      return await worker.evaluate(async()=>{
        const all=await chrome.storage.session.get(null);
        return Object.entries(all).find(([k])=>k.startsWith('flow:'))?.[1];
      });
    }
    assert.equal(await state(),undefined);
    await invoke();
    const first=await until(state,'toolbar capture');
    assert.equal(first.capture.scope,'article');
    assert.ok(first.capture.text.includes('because requests'));
    assert.ok(!/Private draft|Hidden text|Navigation should/.test(first.capture.text));
    assert.equal(first.flow.fullReadOnly,false);
    // Open the same extension panel document for UI assertions. Keep the source tab active.
    const panel=await ctx.newPage();
    await panel.addInitScript(()=>{
      globalThis.__flowTestHang=false;
      const add=EventTarget.prototype.addEventListener;
      EventTarget.prototype.addEventListener=function(type,listener,options) {
        if (type==='click' && this instanceof HTMLButtonElement && typeof listener==='function') {
          return add.call(this,type,function(...args) {
            globalThis.__flowClickStack=true;
            try { return listener.apply(this,args); }
            finally { globalThis.__flowClickStack=false; }
          },options);
        }
        return add.call(this,type,listener,options);
      };
      globalThis.LanguageModel={
        availability:async()=> 'available',
        create:async(options)=>{
          if (!globalThis.__flowClickStack) throw new Error('Chrome AI lost click activation');
          if (globalThis.__flowTestHang) {
            const monitor=new EventTarget(); options.monitor(monitor);
            const event=new Event('downloadprogress'); Object.defineProperty(event,'loaded',{value:.25});
            monitor.dispatchEvent(event);
            return new Promise(()=>{});
          }
          return {promptStreaming:()=>new ReadableStream({start(c){
            c.enqueue('{"ids":[0],'); c.enqueue('"needsFullRead":false}'); c.close();
          }}),destroy(){}};
        }
      };
    });
    await panel.goto('chrome-extension://'+id+'/panel.html');
    await page.bringToFront();
    const workerBoot=await panel.evaluate(()=>new Promise(resolve=>{
      const w=new Worker(chrome.runtime.getURL('model-worker.js'),{type:'module'});
      const timer=setTimeout(()=>{w.terminate();resolve(true);},500);
      w.onerror=()=>{clearTimeout(timer);w.terminate();resolve(false);};
    }));
    assert.equal(workerBoot,true,'bundled WebGPU worker starts under extension CSP');
    await panel.getByRole('button',{name:'Full Read'}).focus();
    await panel.keyboard.press('Enter');
    await panel.setViewportSize({width:360,height:800});
    await panel.emulateMedia({reducedMotion:'reduce'});
    await panel.evaluate(()=>{document.documentElement.style.zoom='200%';});
    assert.ok(await panel.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth+1),'panel reflows at 200% zoom');
    await panel.evaluate(()=>{document.documentElement.style.zoom='';});
    assert.ok((await panel.locator('.full').textContent()).includes(first.capture.text));
    await panel.getByText('Local AI',{exact:true}).click();
    await panel.evaluate(()=>{globalThis.__flowTestHang=true;});
    await panel.getByRole('button',{name:'Analyze with Chrome AI'}).click();
    await panel.getByText('Preparing Chrome AI · 25%').waitFor();
    await panel.getByRole('button',{name:'Cancel analysis'}).click();
    await panel.getByText('Analysis cancelled.').waitFor();
    await panel.evaluate(()=>{globalThis.__flowTestHang=false;});
    await panel.getByRole('button',{name:'Analyze with Chrome AI'}).click();
    await until(async()=>(await state())?.flow.engine==='chrome-ai','mock Chrome AI selection');
    await panel.getByRole('button',{name:'Flow Read'}).click();
    await panel.getByRole('checkbox',{name:'Highlight source on page'}).check();
    await until(async()=>await page.evaluate(()=>CSS.highlights.has('flowrite-reading-path')),'page highlight');
    assert.equal(await page.locator('article em').textContent(),'because requests');
    await panel.getByRole('button',{name:'Go to source'}).first().click();
    await panel.getByRole('button',{name:'Full passage'}).first().click();
    assert.equal(await panel.evaluate(()=>document.activeElement?.id),'block-1');
    await panel.getByRole('button',{name:'Flow Read'}).click();
    await panel.getByRole('button',{name:'Clear',exact:true}).click();
    await until(async()=>!(await page.evaluate(()=>CSS.highlights.has('flowrite-reading-path'))),'clear highlight');
    assert.equal(await state(),undefined);
    // Selection crossing inline nodes and UTF-16 characters.
    await page.evaluate(()=>{
      const p=document.querySelector('article p');
      const range=document.createRange();range.selectNodeContents(p);
      const selection=getSelection();selection.removeAllRanges();selection.addRange(range);
    });
    await invoke();
    const selected=await until(state,'selection capture');
    assert.equal(selected.capture.scope,'selection');
    assert.ok(selected.capture.text.includes('😀'));
    assert.equal(selected.capture.text,await page.evaluate(()=>document.querySelector('article p').textContent));
    // Mutating the source invalidates the mapping and leaves saved Full Read available.
    await page.evaluate(()=>{document.querySelector('article p').textContent='The article has changed.';});
    await until(async()=>(await state())?.stale,'stale detection');
    await panel.getByRole('button',{name:'Full Read'}).click();
    assert.ok((await panel.locator('.full').textContent()).includes('because requests'));
    await page.emulateMedia({reducedMotion:'reduce'});
    await page.getByRole('link',{name:'Next page'}).click();
    await until(async()=>!(await state()),'navigation cleanup');
    assert.equal(await page.evaluate(()=>CSS.highlights.has('flowrite-reading-path')),false);
    await page.goto('chrome://settings/');
    await invoke();
    await until(async()=>await worker.evaluate(async()=>{
      const all=await chrome.storage.session.get(null);
      return Object.keys(all).some(k=>k.startsWith('error:'));
    }),'restricted page fallback');
    await panel.getByRole('textbox',{name:'Text to read'}).fill('Do not send the draft unless the editor approves it.');
    await panel.getByRole('button',{name:'Read pasted text'}).click();
    const pasted=await until(state,'paste fallback');
    assert.equal(pasted.capture.scope,'paste');
    assert.equal(pasted.capture.text,'Do not send the draft unless the editor approves it.');
    assert.deepEqual(requests.filter(u=>!u.startsWith(base+'/')),[]);
  } finally {
    await ctx?.close(); await rm(profile,{recursive:true,force:true});
    await new Promise(r=>server.close(r));
  }
});
