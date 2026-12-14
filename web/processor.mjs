export class Processor {
  constructor(){this.sequence=0;this.jobs=new Map();this.generation=0;this.ready=this.createWorker();}
  async createWorker(){
    const generation=this.generation;
    this.fallback=false;this.fallbackReady=null;
    try{
      // A self-contained Blob worker also works when the native editor serves assets
      // through JUCE's custom origin, which cannot import ordinary worker modules.
      const responses=await Promise.all([fetch(new URL('./dsp.mjs',import.meta.url)),fetch(new URL('./dsp-worker.mjs',import.meta.url))]);
      if(responses.some(r=>!r.ok))throw new Error('Audio worker resources unavailable');
      const [dsp,worker]=await Promise.all(responses.map(r=>r.text()));
      if(generation!==this.generation)return;
      const source=dsp.replace(/^export\s+/gm,'')+'\n'+worker.replace(/^import[^;]+;\s*/,'');
      this.workerURL=URL.createObjectURL(new Blob([source],{type:'text/javascript'}));this.worker=new Worker(this.workerURL);
    }catch(error){await this.useFallback(generation);return;}
    this.worker.onmessage=({data})=>{
      if(generation!==this.generation)return;
      const job=this.jobs.get(data.id);if(!job)return;
      this.jobs.delete(data.id);data.error?job.reject(new Error(data.error)):job.resolve(data.result);
    };
    this.worker.onerror=event=>{event.preventDefault?.();this.useFallback(generation).catch(()=>{});};
  }
  releaseWorker(){
    if(this.worker){this.worker.onmessage=null;this.worker.onerror=null;this.worker.terminate();this.worker=null;}
    if(this.workerURL){URL.revokeObjectURL(this.workerURL);this.workerURL=null;}
  }
  useFallback(generation){
    if(generation!==this.generation)return Promise.resolve();
    if(this.fallback)return this.fallbackReady;
    this.fallback=true;this.releaseWorker();
    this.fallbackReady=import('./dsp.mjs').then(module=>{
      if(generation!==this.generation)return;
      this.module=module;
      // A worker can fail asynchronously after construction (for example when a
      // native webview rejects its Blob origin). Replay every retained request.
      for(const [id,job] of this.jobs){
        this.runFallback(job.request,generation).then(result=>{
          if(this.jobs.get(id)===job){this.jobs.delete(id);job.resolve(result);}
        },error=>{
          if(this.jobs.get(id)===job){this.jobs.delete(id);job.reject(error);}
        });
      }
    },error=>{
      if(generation===this.generation){for(const job of this.jobs.values())job.reject(error);this.jobs.clear();}
      throw error;
    });
    this.ready=this.fallbackReady;
    return this.fallbackReady;
  }
  async runFallback({type,channels,sampleRate,...extra},generation){
    await new Promise(resolve=>setTimeout(resolve,25));if(generation!==this.generation)throw new Error('Cancelled');
    const {analyze,processAudio,separateComponents,learnNoiseProfile,measureLevel}=this.module;
    if(type==='analyze')return analyze(channels,sampleRate,extra.options);
    if(type==='process')return processAudio(channels,sampleRate,extra.moduleId,extra.params,extra.selection);
    if(type==='separate')return separateComponents(channels,sampleRate,extra.params);
    if(type==='learn')return learnNoiseProfile(channels,sampleRate,extra.selection,extra.options);
    if(type==='measure')return measureLevel(channels,sampleRate,extra.selection);
    throw new Error('Unknown audio operation');
  }
  async run(type,channels,sampleRate,extra={}){
    const generation=this.generation;
    await this.ready;
    if(generation!==this.generation)throw new Error('Cancelled');
    const request={type,channels,sampleRate,...extra};
    if(this.fallback){
      await this.fallbackReady;
      return this.runFallback(request,generation);
    }
    return new Promise((resolve,reject)=>{
      const id=++this.sequence;this.jobs.set(id,{resolve,reject,request});
      try{this.worker.postMessage({id,...request});}catch(error){this.useFallback(generation).catch(()=>{});}
    });
  }
  cancel(){this.generation++;this.releaseWorker();for(const job of this.jobs.values())job.reject(new Error('Cancelled'));this.jobs.clear();this.ready=this.createWorker();}
}
