const pending=new Map();let sequence=0;
export const isNative=Boolean(globalThis.window?.__JUCE__?.backend);
if(isNative) window.__JUCE__.backend.addEventListener('libertyResponse',payload=>{
  const item=pending.get(String(payload.id));if(!item)return;
  pending.delete(String(payload.id));clearTimeout(item.timer);
  if(payload.error)item.reject(new Error(String(payload.error)));
  else item.resolve(payload.result);
});
export function nativeCall(command,args={},timeout=120000) {
  if(!isNative)return Promise.reject(new Error('Native audio host is unavailable'));
  return new Promise((resolve,reject)=>{
    const id=String(++sequence);
    const timer=setTimeout(()=>{pending.delete(id);reject(new Error('Native operation timed out: '+command));},timeout);
    pending.set(id,{resolve,reject,timer});
    window.__JUCE__.backend.emitEvent('libertyCommand',{id,command,...args});
  });
}
