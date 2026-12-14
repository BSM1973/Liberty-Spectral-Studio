import test from 'node:test';
import assert from 'node:assert/strict';
import { Processor } from '../web/processor.mjs';
import { measureLevel } from '../web/dsp.mjs';

test('asynchronous worker failure replays pending audio and keeps later operations functional', { timeout: 5000 }, async t => {
  const workers=[];
  class FailingWorker {
    constructor(){this.messages=[];this.terminated=false;workers.push(this);}
    postMessage(message){
      this.messages.push(message);
      if(this.messages.length===1)setTimeout(()=>this.onerror?.({message:'Blob workers are blocked',preventDefault(){}}),0);
    }
    terminate(){this.terminated=true;}
  }
  t.mock.method(globalThis,'fetch',async()=>({ok:true,text:async()=>''}));
  const originalWorker=Object.getOwnPropertyDescriptor(globalThis,'Worker');
  Object.defineProperty(globalThis,'Worker',{configurable:true,writable:true,value:FailingWorker});
  t.after(()=>originalWorker?Object.defineProperty(globalThis,'Worker',originalWorker):delete globalThis.Worker);
  const processor=new Processor();
  t.after(()=>processor.releaseWorker());
  const channels=[Float32Array.from([0.25,-0.5,0.75,-1,0.125])];
  const expected=measureLevel(channels,48000);
  const expectedSelection=measureLevel(channels,48000,{start:0,end:3/48000});

  const [first,alsoPending]=await Promise.all([
    processor.run('measure',channels,48000),
    processor.run('measure',channels,48000,{selection:{start:0,end:3/48000}}),
  ]);
  assert.deepEqual(first,expected);
  assert.deepEqual(alsoPending,expectedSelection);
  assert.equal(workers.length,1);
  assert.equal(workers[0].messages.length,2,'Both requests were submitted before the asynchronous failure');
  assert.equal(workers[0].terminated,true);
  assert.equal(processor.jobs.size,0);

  assert.deepEqual(await processor.run('measure',channels,48000),expected);
  assert.equal(workers[0].messages.length,2,'Later calls must not target the failed worker');
  assert.equal(processor.fallback,true);
});
