import {isNative,nativeCall} from './bridge.mjs';
import {encodeWav,toBase64,fromBase64,decodeWav} from './audio.mjs';

export class Transport {
  constructor(onChange){
    this.onChange=onChange;this.context=null;this.source=null;this.audio=null;this.version=null;this.playing=false;this.position=0;this.gainDb=0;
    if(isNative)window.__JUCE__.backend.addEventListener('libertyTransport',data=>{this.playing=data.playing;this.position=data.position;this.onChange(data);});
  }
  async getContext(){
    if(!this.context)this.context=new (window.AudioContext||window.webkitAudioContext)({sampleRate:48000});
    if(this.context.state==='suspended')await this.context.resume();return this.context;
  }
  async load(channels,sampleRate,version){
    if(this.version===version)return;
    await this.stop();this.audio={channels,sampleRate};
    if(isNative)await nativeCall('loadAudio',{wavBase64:toBase64(encodeWav(channels,sampleRate))});
    this.version=version;
  }
  async play({start=0,end,loop=false}={}){
    if(!this.audio)return;
    const duration=this.audio.channels[0].length/this.audio.sampleRate;end=Math.min(end??duration,duration);
    if(start>=end)start=0;
    await this.stop();this.position=start;
    if(isNative){await nativeCall('setOutput',{gainDb:this.gainDb,bypass:false});await nativeCall('play',{start,end,loop});this.playing=true;return;}
    const context=await this.getContext(),buffer=context.createBuffer(this.audio.channels.length,this.audio.channels[0].length,this.audio.sampleRate);
    this.audio.channels.forEach((c,i)=>buffer.copyToChannel(c,i));
    const source=context.createBufferSource(),gain=context.createGain();source.buffer=buffer;source.connect(gain);gain.connect(context.destination);
    gain.gain.value=10**(this.gainDb/20);this.gainNode=gain;source.loop=loop;source.loopStart=start;source.loopEnd=end;
    this.startTime=context.currentTime;this.startPosition=start;this.endPosition=end;this.loop=loop;this.source=source;this.playing=true;
    source.onended=()=>{if(this.source===source){this.playing=false;this.source=null;this.position=end;this.onChange({playing:false,position:end,peakL:0,peakR:0});}};
    source.start(0,start,loop?undefined:end-start);this.tick();
  }
  tick(){
    if(!this.playing||isNative)return;
    const elapsed=this.context.currentTime-this.startTime,span=this.endPosition-this.startPosition;
    this.position=this.startPosition+(this.loop?elapsed%span:Math.min(elapsed,span));
    const peaks=this.audio.channels.slice(0,2).map(data=>{let peak=0;const at=Math.floor(this.position*this.audio.sampleRate);for(let i=at;i<Math.min(data.length,at+1024);i++)peak=Math.max(peak,Math.abs(data[i]));return peak*10**(this.gainDb/20);});
    this.onChange({playing:this.playing,position:this.position,peakL:peaks[0]||0,peakR:peaks[1]??peaks[0]??0});
    this.frame=requestAnimationFrame(()=>this.tick());
  }
  async stop(){
    if(this.frame)cancelAnimationFrame(this.frame);
    if(this.source){const source=this.source;this.source=null;source.onended=null;try{source.stop();}catch{}source.disconnect();}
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
    this.gainDb=Number(gainDb)||0;
    if(isNative)await nativeCall('setOutput',{gainDb:this.gainDb,bypass});
    if(this.gainNode)this.gainNode.gain.setTargetAtTime(10**(this.gainDb/20),this.context.currentTime,.01);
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
