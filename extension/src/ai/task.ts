// Browser model APIs can wait without emitting progress. Keep the UI responsive
// and bound silent waits while allowing a progressing download to continue.
export const IDLE_TIMEOUT_MS=5*60*1000;
export function abortable<T>(work:Promise<T>,signal:AbortSignal):Promise<T> {
  return new Promise((resolve,reject)=>{
    const abort=()=>reject(signal.reason ?? new DOMException('Cancelled','AbortError'));
    work.then(resolve,reject).finally(()=>signal.removeEventListener('abort',abort));
    if (signal.aborted) abort();
    else signal.addEventListener('abort',abort,{once:true});
  });
}
export function watchProgress(controller:AbortController,onTick:(elapsed:number,idle:number)=>void,
  timeout=IDLE_TIMEOUT_MS, interval=1000) {
  const started=Date.now();
  let last=started;
  const timer=setInterval(()=>{
    const now=Date.now();
    onTick(now-started,now-last);
    if (now-last>=timeout && !controller.signal.aborted) {
      controller.abort(new DOMException('No progress was reported for five minutes. Retry the download or choose another provider.','TimeoutError'));
    }
  },interval);
  return {touch(){last=Date.now();},stop(){clearInterval(timer);}};
}
