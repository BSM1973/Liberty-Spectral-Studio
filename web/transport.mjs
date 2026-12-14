import {isNative,nativeCall} from './bridge.mjs';
import {encodeWav,toBase64,fromBase64,decodeWav} from './audio.mjs';

export class Transport {
  constructor(onChange){
    this.onChange=onChange;this.context=null;this.source=null;this.referenceSource=null;this.audio=null;this.version=null;this.playing=false;this.position=0;this.gainDb=0;this.bypassed=false;
    if(isNative)window.__JUCE__.backend.addEventListener('libertyTransport',data=>{this.playing=data.playing;this.position=data.position;if(data.bypass!==undefined)this.bypassed=Boolean(data.bypass);this.onChange(data);});
  }
  async getContext(){
    if(!this.context)this.context=new (window.AudioContext||window.webkitAudioContext)({sampleRate:48000});
    if(this.context.state==='suspended')await this.context.resume();return this.context;
  }
  async load(channels,sampleRate,version,referenceChannels=channels){
    if(this.version===version)return;
    await this.stop();this.audio={channels,sampleRate,referenceChannels};
    if(isNative)await nativeCall('loadAudio',{wavBase64:toBase64(encodeWav(channels,sampleRate)),referenceWavBase64:referenceChannels!==channels?toBase64(encodeWav(referenceChannels,sampleRate)):undefined});
    this.version=version;
  }
  async play({start=0,end,loop=false}={}){
    if(!this.audio)return;
    const duration=this.audio.channels[0].length/this.audio.sampleRate;end=Math.min(end??duration,duration);
    if(start>=end)start=0;
    await this.stop();this.position=start;
    this.startPosition=start;this.endPosition=end;this.loop=loop;
    if(isNative){await nativeCall('setOutput',{gainDb:this.gainDb,bypass:this.bypassed});await nativeCall('play',{start,end,loop});this.playing=true;return;}
    const context=await this.getContext(),frames=this.audio.channels[0].length;
    const makeBuffer=channels=>{const buffer=context.createBuffer(channels.length,frames,this.audio.sampleRate);channels.forEach((c,i)=>buffer.copyToChannel(c.subarray(0,frames),i));return buffer;};
    const source=context.createBufferSource(),original=context.createBufferSource(),gain=context.createGain(),wet=context.createGain(),dry=context.createGain();
    source.buffer=makeBuffer(this.audio.channels);original.buffer=makeBuffer(this.audio.referenceChannels);
    source.connect(wet);original.connect(dry);wet.connect(gain);dry.connect(gain);gain.connect(context.destination);
    gain.gain.value=10**(this.gainDb/20);wet.gain.value=this.bypassed?0:1;dry.gain.value=this.bypassed?1:0;
    this.gainNode=gain;this.wetGain=wet;this.dryGain=dry;
    for(const node of [source,original]){node.loop=loop;node.loopStart=start;node.loopEnd=end;}
    this.startTime=context.currentTime;this.source=source;this.referenceSource=original;this.playing=true;
    source.onended=()=>{if(this.source===source){this.playing=false;this.source=null;this.position=end;this.onChange({playing:false,position:end,peakL:0,peakR:0});}};
    const when=context.currentTime;this.startTime=when;source.start(when,start,loop?undefined:end-start);original.start(when,start,loop?undefined:end-start);this.tick();
  }
  tick(){
    if(!this.playing||isNative)return;
    const elapsed=this.context.currentTime-this.startTime,span=this.endPosition-this.startPosition;
    this.position=this.startPosition+(this.loop?elapsed%span:Math.min(elapsed,span));
    const audible=this.bypassed?this.audio.referenceChannels:this.audio.channels;
    const peaks=audible.slice(0,2).map(data=>{let peak=0;const at=Math.floor(this.position*this.audio.sampleRate);for(let i=at;i<Math.min(data.length,at+1024);i++)peak=Math.max(peak,Math.abs(data[i]));return peak*10**(this.gainDb/20);});
    this.onChange({playing:this.playing,position:this.position,peakL:peaks[0]||0,peakR:peaks[1]??peaks[0]??0});
    this.frame=requestAnimationFrame(()=>this.tick());
  }
  async stop(){
    if(this.frame)cancelAnimationFrame(this.frame);
    for(const key of ['source','referenceSource'])if(this[key]){const source=this[key];this[key]=null;source.onended=null;try{source.stop();}catch{}source.disconnect();}
    for(const key of ['wetGain','dryGain','gainNode'])if(this[key]){this[key].disconnect();this[key]=null;}
    this.playing=false;
    if(isNative)await nativeCall('stop');
    this.onChange({playing:false,position:this.position,peakL:0,peakR:0});
  }
  async seek(position){
    this.position=position;
    if(isNative)await nativeCall('seek',{position});
    else if(this.playing)await this.play({start:position,end:this.endPosition,loop:this.loop});
    this.onChange({position});
  }
  async output(gainDb,bypass=false){
    this.gainDb=Number(gainDb)||0;this.bypassed=Boolean(bypass);
    if(isNative)await nativeCall('setOutput',{gainDb:this.gainDb,bypass:this.bypassed});
    if(this.gainNode)this.gainNode.gain.setTargetAtTime(10**(this.gainDb/20),this.context.currentTime,.01);
    if(this.wetGain&&this.dryGain){const now=this.context.currentTime;for(const [node,value]of [[this.wetGain,this.bypassed?0:1],[this.dryGain,this.bypassed?1:0]]){node.gain.cancelScheduledValues(now);node.gain.setTargetAtTime(value,now,.005);}}
  }
  async startCapture(){
    if(isNative)return nativeCall('startCapture');
    const context=await this.getContext();
    this.stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:false,noiseSuppression:false,autoGainControl:false}});
    this.input=context.createMediaStreamSource(this.stream);this.capture=context.createScriptProcessor(4096,2,2);this.captureChunks=[[],[]];this.captured=0;
    this.silent=context.createGain();this.silent.gain.value=0;
    this.capture.onaudioprocess=e=>{
      if(this.captured>=context.sampleRate*60)return;
      const count=Math.min(e.inputBuffer.length,context.sampleRate*60-this.captured);
      for(let c=0;c<2;c++)this.captureChunks[c].push(e.inputBuffer.getChannelData(Math.min(c,e.inputBuffer.numberOfChannels-1)).slice(0,count));
      this.captured+=count;this.onChange({capturing:true,captureSeconds:this.captured/context.sampleRate});
    };
    this.input.connect(this.capture);this.capture.connect(this.silent);this.silent.connect(context.destination);return {capturing:true};
  }
  async stopCapture(){
    if(isNative){const result=await nativeCall('stopCapture');return {...decodeWav(fromBase64(result.wavBase64)),name:result.name||'Capture.wav'};}
    if(!this.capture)return null;
    this.capture.disconnect();this.input.disconnect();this.silent.disconnect();this.stream.getTracks().forEach(t=>t.stop());this.capture.onaudioprocess=null;this.capture=null;
    const channels=this.captureChunks.map(chunks=>{const out=new Float32Array(this.captured);let at=0;for(const c of chunks){out.set(c,at);at+=c.length;}return out;});
    return {channels,sampleRate:this.context.sampleRate,bitDepth:32,duration:this.captured/this.context.sampleRate,name:'Capture.wav'};
  }
}
