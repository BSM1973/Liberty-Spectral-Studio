/* Local audio file I/O. Floating-point samples are preserved until integer export. */
export function encodeWav(channels, sampleRate, bits = 32, dither = false) {
  if (!channels.length || channels.length > 32) throw new Error('Invalid channel count');
  const frames = channels[0].length, count = channels.length;
  if (![16,24,32].includes(bits) || !Number.isFinite(sampleRate) || sampleRate < 8000 || sampleRate > 384000) throw new Error('Invalid WAV format');
  if (channels.some(c => c.length !== frames)) throw new Error('Channel lengths differ');
  const stride = bits / 8, bytes = frames * count * stride;
  if (bytes > 0xfffffff0 - 44) throw new Error('WAV exceeds RIFF size limit');
  const padding=bytes&1, output = new ArrayBuffer(44 + bytes + padding), view = new DataView(output);
  const text = (offset, value) => [...value].forEach((x,i) => view.setUint8(offset+i,x.charCodeAt(0)));
  text(0,'RIFF'); view.setUint32(4,36+bytes+padding,true); text(8,'WAVE'); text(12,'fmt ');
  view.setUint32(16,16,true); view.setUint16(20,bits===32?3:1,true); view.setUint16(22,count,true);
  view.setUint32(24,sampleRate,true); view.setUint32(28,sampleRate*count*stride,true);
  view.setUint16(32,count*stride,true); view.setUint16(34,bits,true); text(36,'data'); view.setUint32(40,bytes,true);
  let at=44;
  for(let i=0;i<frames;i++) for(let c=0;c<count;c++) {
    let value = Number.isFinite(channels[c][i]) ? channels[c][i] : 0;
    if(bits===32) view.setFloat32(at,value,true);
    else {
      const scale=bits===16?32768:8388608;
      if(dither) value+=(Math.random()-Math.random())/scale;
      const n=Math.max(-scale,Math.min(scale-1,Math.round(value*scale)));
      if(bits===16) view.setInt16(at,n,true);
      else {view.setUint8(at,n&255);view.setUint8(at+1,(n>>8)&255);view.setUint8(at+2,(n>>16)&255);}
    }
    at+=stride;
  }
  return output;
}

export function decodeWav(input) {
  const buffer=input instanceof ArrayBuffer ? input : input.buffer.slice(input.byteOffset,input.byteOffset+input.byteLength);
  const view=new DataView(buffer), chars=(start,n)=>String.fromCharCode(...new Uint8Array(buffer,start,n));
  if(buffer.byteLength<44 || chars(0,4)!=='RIFF' || chars(8,4)!=='WAVE') throw new Error('Not a RIFF WAV file');
  let format, data;
  for(let p=12;p+8<=buffer.byteLength;) {
    const tag=chars(p,4), size=view.getUint32(p+4,true), start=p+8;
    if(start+size>buffer.byteLength) throw new Error('Truncated WAV chunk');
    if(tag==='fmt ') {
      if(size<16) throw new Error('Invalid WAV format chunk');
      let code=view.getUint16(start,true);
      if(code===65534 && size>=40) code=view.getUint16(start+24,true);
      format={code,count:view.getUint16(start+2,true),rate:view.getUint32(start+4,true),align:view.getUint16(start+12,true),bits:view.getUint16(start+14,true)};
    }
    if(tag==='data') data={start,size};
    p=start+size+(size&1);
  }
  if(!format||!data) throw new Error('WAV data or format chunk missing');
  const {code,count,rate,align,bits}=format;
  if(![1,3].includes(code)||!count||count>32||rate<8000||rate>384000||![8,16,24,32,64].includes(bits)||align!==count*bits/8) throw new Error('Unsupported WAV format');
  if(code===3 && ![32,64].includes(bits)) throw new Error('Unsupported WAV float encoding');
  if(data.size%align!==0)throw new Error('WAV data contains an incomplete sample frame');
  const frames=Math.floor(data.size/align), channels=Array.from({length:count},()=>new Float32Array(frames));
  let at=data.start;
  for(let i=0;i<frames;i++) for(let c=0;c<count;c++) {
    let x;
    if(code===3) x=bits===32?view.getFloat32(at,true):view.getFloat64(at,true);
    else if(bits===8) x=(view.getUint8(at)-128)/128;
    else if(bits===16) x=view.getInt16(at,true)/32768;
    else if(bits===24) {let n=view.getUint8(at)|(view.getUint8(at+1)<<8)|(view.getUint8(at+2)<<16);if(n&0x800000)n|=0xff000000;x=n/8388608;}
    else if(bits===32) x=view.getInt32(at,true)/2147483648;
    else throw new Error('Unsupported PCM width');
    const finite=Math.fround(x);channels[c][i]=Number.isFinite(finite)?finite:0; at+=bits/8;
  }
  return {channels,sampleRate:rate,bitDepth:bits,duration:frames/rate};
}

export async function decodeAudio(input, context) {
  try {return decodeWav(input);} catch(wavError) {
    if(!context) throw wavError;
    const decoded=await context.decodeAudioData(input.slice(0));
    return {channels:Array.from({length:decoded.numberOfChannels},(_,c)=>decoded.getChannelData(c).slice()),sampleRate:decoded.sampleRate,bitDepth:32,duration:decoded.duration};
  }
}

export function toBase64(buffer) {
  const bytes=new Uint8Array(buffer); let text='';
  for(let i=0;i<bytes.length;i+=32768) text+=String.fromCharCode(...bytes.subarray(i,i+32768));
  return btoa(text);
}
export function fromBase64(value) {
  const text=atob(value), bytes=new Uint8Array(text.length);
  for(let i=0;i<text.length;i++)bytes[i]=text.charCodeAt(i);
  return bytes.buffer;
}

export function resample(channels, from, to) {
  if(!channels.length||channels.some(c=>c.length!==channels[0].length)||!Number.isFinite(from)||from<8000||from>384000)throw new Error('Invalid source audio');
  if(from===to)return channels.map(c=>c.slice());
  if(!Number.isFinite(to)||to<8000||to>384000)throw new Error('Invalid sample rate');
  const ratio=from/to, length=Math.round(channels[0].length/ratio), radius=Math.ceil(24*Math.max(1,ratio));
  const cutoff=Math.min(1,to/from)*0.94;
  return channels.map(input=>{
    const output=new Float32Array(length);
    for(let i=0;i<length;i++) {
      const center=i*ratio, base=Math.floor(center);let sum=0,weight=0;
      for(let j=base-radius+1;j<=base+radius;j++) {
        if(j<0||j>=input.length)continue;
        const x=center-j, sinc=Math.abs(x)<1e-10?cutoff:Math.sin(Math.PI*cutoff*x)/(Math.PI*x);
        const win=0.5+0.5*Math.cos(Math.PI*x/radius), w=sinc*win;
        sum+=input[j]*w;weight+=w;
      }
      output[i]=weight?sum/weight:0;
    }
    return output;
  });
}

export function createDemo(sampleRate=48000,duration=84) {
  const n=Math.floor(sampleRate*duration), left=new Float32Array(n), right=new Float32Array(n);
  let seed=87341, smooth=0;
  for(let i=0;i<n;i++) {
    const t=i/sampleRate, beat=t%0.57, phrase=Math.floor(t/3.2)%5;
    const envelope=Math.pow(Math.max(0,Math.sin(Math.PI*Math.min(1,beat/0.43))),1.7)*(beat<0.43?1:0);
    const fundamental=107+phrase*13+7*Math.sin(t*7.3);
    let tonal=0;
    for(let h=1;h<=22;h++) {
      const freq=fundamental*h, formant=0.22+Math.exp(-(((freq-800)/370)**2))+0.6*Math.exp(-(((freq-2400)/700)**2));
      tonal+=Math.sin(2*Math.PI*fundamental*h*t)*(formant/h)*0.085;
    }
    seed=(Math.imul(seed,1664525)+1013904223)|0; const white=seed/2147483648;
    smooth=0.97*smooth+0.03*white;
    const hiss=white*0.004+smooth*0.017;
    const hum=0.006*Math.sin(2*Math.PI*50*t)+0.002*Math.sin(2*Math.PI*100*t);
    const click=(Math.abs(t-12.5)<0.0015||Math.abs(t-24.1)<0.0007)?white*0.35:0;
    left[i]=tonal*envelope+hiss+hum+click;
    right[i]=tonal*envelope*0.96+hiss*0.9+hum+click*0.8;
  }
  return {channels:[left,right],sampleRate,bitDepth:32,duration};
}

export function mixLayers(layers,{ignoreSolo=false}={}) {
  if(layers.some(l=>l.channels?.length>2))throw new Error('Only mono and stereo layers are supported');
  const active=layers.filter(l=>l.channels&&!l.mute), solo=!ignoreSolo&&active.some(l=>l.solo);
  const selected=active.filter(l=>!solo||l.solo);
  const frames=Math.max(0,...layers.filter(l=>l.channels).map(l=>l.channels[0].length));
  const count=Math.max(layers.some(l=>(Number(l.pan)||0)!==0)?2:1,...layers.filter(l=>l.channels).map(l=>l.channels.length));
  const output=Array.from({length:Math.min(count,2)},()=>new Float32Array(frames));
  for(const layer of selected) {
    const gain=10**((Number(layer.gain)||0)/20)*(layer.polarity?-1:1),pan=Math.max(-1,Math.min(1,(Number(layer.pan)||0)/100));
    for(let c=0;c<output.length;c++) {
      const src=layer.channels[Math.min(c,layer.channels.length-1)];
      const factor=gain*(c===0?Math.min(1,1-pan):Math.min(1,1+pan));
      for(let i=0;i<src.length;i++)output[c][i]+=src[i]*factor;
    }
  }
  return output;
}
