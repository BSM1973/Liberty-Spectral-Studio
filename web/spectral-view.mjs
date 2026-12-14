import {selectionBounds} from './dsp.mjs';
const palette=[[8,15,33],[27,20,62],[62,21,99],[111,34,120],[169,50,104],[226,87,74],[253,150,76],[255,226,149]];
export const frequencyAt=(y,height,low=20,high=24000)=>high*Math.pow(low/high,Math.max(0,Math.min(1,y/height)));
export const frequencyY=(hz,height,low=20,high=24000)=>Math.log(high/Math.max(low,hz))/Math.log(high/low)*height;
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const timeLabel=t=>`${Math.floor(t/60).toString().padStart(2,'0')}:${Math.floor(t%60).toString().padStart(2,'0')}`;

export class SpectralView {
  constructor(state,onSelection,onSeek,onZoom) {
    this.state=state;this.onSelection=onSelection;this.onSeek=onSeek;this.onZoom=onZoom;
    this.canvas=document.getElementById('spectrum-canvas');this.overview=document.getElementById('overview-canvas');
    this.context=this.canvas.getContext('2d');this.overviewContext=this.overview.getContext('2d');
    this.audio={channels:[],reference:[]};this.textures=new WeakMap();this.boxes=[];this.drag=null;
    this.observer=new ResizeObserver(()=>this.draw());this.observer.observe(this.canvas.parentElement);this.observer.observe(this.overview.parentElement);
    this.canvas.addEventListener('pointerdown',e=>this.pointerDown(e));
    this.canvas.addEventListener('pointermove',e=>this.pointerMove(e));
    this.canvas.addEventListener('pointerup',e=>this.pointerUp(e));
    this.canvas.addEventListener('pointercancel',()=>{this.drag=null;});
    this.canvas.addEventListener('dblclick',e=>{const hit=this.hit(e);if(hit)this.onSeek(hit.time);});
    this.canvas.addEventListener('wheel',e=>{e.preventDefault();const hit=this.hit(e);this.onZoom(e.deltaY<0?1.35:1/1.35,hit?.time,hit?.box.panel);},{passive:false});
    this.overview.addEventListener('pointerdown',e=>{
      const box=this.overview.getBoundingClientRect(),center=(e.clientX-box.left)/box.width*this.state.duration;
      const width=this.state.zoom.end-this.state.zoom.start;
      this.state.zoom.start=clamp(center-width/2,0,Math.max(0,this.state.duration-width));this.state.zoom.end=this.state.zoom.start+width;this.draw();
    });
  }
  setAudio(audio){this.audio=audio;this.draw();}
  syncComparisonZooms(reset=false){
    const s=this.state;if(!s.zoom||!s.comparison)return;
    const signature=`${s.zoom.start}:${s.zoom.end}:${s.duration}`;
    const ranges=s.comparison.zooms;
    const valid=Array.isArray(ranges)&&ranges.length===2&&ranges.every(range=>range&&Number.isFinite(range.start)&&Number.isFinite(range.end)&&range.start>=0&&range.end>range.start&&range.end<=s.duration);
    // Global navigation (including a newly imported project) starts both views
    // from the main range. Local panel navigation leaves that range intact.
    if(reset||s.comparison.linked!==false||this.mainZoom!==s.zoom||this.mainZoomSignature!==signature||!valid){
      s.comparison.zooms=[{start:s.zoom.start,end:s.zoom.end},{start:s.zoom.start,end:s.zoom.end}];
    }
    this.mainZoom=s.zoom;this.mainZoomSignature=signature;
  }
  timeRange(panel){
    this.syncComparisonZooms();
    const s=this.state,independent=s.workspace==='compare'&&s.comparison.layout!=='difference'&&s.comparison.linked===false;
    return independent&&(panel===0||panel===1)?s.comparison.zooms[panel]:s.zoom;
  }
  scale(canvas){
    const b=canvas.getBoundingClientRect(),dpr=Math.min(2,window.devicePixelRatio||1),w=Math.max(1,b.width),h=Math.max(1,b.height);
    if(canvas.width!==Math.round(w*dpr)||canvas.height!==Math.round(h*dpr)){canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);}
    const ctx=canvas.getContext('2d');ctx.setTransform(dpr,0,0,dpr,0,0);return {ctx,w,h};
  }
  texture(analysis){
    if(!analysis?.magnitudes?.length)return null;
    const existing=this.textures.get(analysis);if(existing)return existing;
    const height=512,width=analysis.frames,can=document.createElement('canvas');can.width=width;can.height=height;
    const ctx=can.getContext('2d'),img=ctx.createImageData(width,height),high=analysis.sampleRate/2;
    const bins=Array.from({length:height},(_,y)=>frequencyAt(y,height,20,high)*analysis.fftSize/analysis.sampleRate);
    for(let y=0;y<height;y++){
      const bin=Math.min(analysis.bins-1,Math.floor(bins[y])),next=Math.min(analysis.bins-1,bin+1),weight=bins[y]-bin;
      for(let x=0;x<width;x++){
        const index=x*analysis.bins,db=analysis.magnitudes[index+bin]*(1-weight)+analysis.magnitudes[index+next]*weight;
        const z=clamp((db+100)/92,0,1)*(palette.length-1),k=Math.min(palette.length-2,Math.floor(z)),t=z-k,offset=(y*width+x)*4;
        for(let c=0;c<3;c++)img.data[offset+c]=palette[k][c]*(1-t)+palette[k+1][c]*t;
        img.data[offset+3]=255;
      }
    }
    ctx.putImageData(img,0,0);this.textures.set(analysis,can);return can;
  }
  waveform(ctx,channels,x,y,w,h,start,end,stereo=false){
    if(!channels?.length)return;
    const sampleRate=this.state.sampleRate, count=stereo?Math.min(channels.length,2):1;
    for(let c=0;c<count;c++){
      const data=channels[c],mid=y+h/count*(c+0.5),scale=h/count*0.43;
      ctx.strokeStyle='#52849a';ctx.lineWidth=1;ctx.beginPath();
      for(let px=0;px<w;px++){
        const a=clamp(Math.floor((start+(end-start)*px/w)*sampleRate),0,data.length),b=clamp(Math.ceil((start+(end-start)*(px+1)/w)*sampleRate),0,data.length);
        let min=0,max=0;const stride=Math.max(1,Math.floor((b-a)/80));
        for(let i=a;i<b;i+=stride){min=Math.min(min,data[i]);max=Math.max(max,data[i]);}
        ctx.moveTo(x+px,mid-max*scale*2.7);ctx.lineTo(x+px,mid-min*scale*2.7);
      }
      ctx.stroke();ctx.strokeStyle='#293949';ctx.beginPath();ctx.moveTo(x,mid);ctx.lineTo(x+w,mid);ctx.stroke();
      if(stereo){ctx.fillStyle='#92a9ba';ctx.font='10px monospace';ctx.fillText(c?'R':'L',x+5,y+h/count*c+18);}
    }
  }
  draw(){
    const {ctx,w,h}=this.scale(this.canvas),s=this.state;
    ctx.fillStyle='#0f1b28';ctx.fillRect(0,0,w,h);this.boxes=[];
    if(!s.zoom||!s.duration){ctx.fillStyle='#a5b2c0';ctx.font='15px sans-serif';ctx.fillText(s.language==='fr'?'Importez un fichier audio pour commencer.':'Import audio to begin.',30,60);this.drawOverview();return;}
    const difference=s.workspace==='compare'&&s.comparison.layout==='difference';
    const compare=s.workspace==='compare'&&!difference,left=70,right=42,header=compare?34:0,timeline=32;
    const bodyY=header+timeline,bodyH=Math.max(40,h-bodyY),panels=compare?2:1,plotW=(w-left-right)/panels;
    this.syncComparisonZooms();
    for(let p=0;p<panels;p++){
      const {start,end}=this.timeRange(compare?p:null);
      const x=left+p*plotW, width=plotW-(p===0&&compare?3:0),original=compare?p===0:s.comparison.snapshot==='original'||s.bypass;
      const channels=difference?this.audio.difference||this.audio.channels:original?this.audio.reference:this.audio.channels,analysis=difference?this.audio.differenceAnalysis:original?this.audio.originalAnalysis:this.audio.analysis;
      const waveH=s.view==='combined'?Math.min(bodyH*.6,Math.max(30,92+(65-s.blend)*1.5)):s.view==='waveform'?bodyH:0;
      const spectralY=bodyY+waveH,spectralH=bodyH-waveH;
      this.boxes.push({x,y:bodyY,w:width,h:bodyH,spectralY,spectralH,start,end,panel:compare?p:null});
      if(compare){
        ctx.fillStyle='#1b2835';ctx.fillRect(x,0,width,header);ctx.fillStyle=p?'#f1b567':'#48c5e7';ctx.beginPath();ctx.arc(x+12,17,3,0,Math.PI*2);ctx.fill();
        ctx.fillStyle='#c2d0df';ctx.font='600 12px sans-serif';ctx.fillText(p?(s.language==='fr'?'Traité':'Processed'):'Original',x+22,21);
      }
      if(waveH){ctx.fillStyle='#0f1b28';ctx.fillRect(x,bodyY,width,waveH);this.waveform(ctx,channels,x,bodyY,width,waveH,start,end,s.view==='waveform');}
      if(spectralH>0){
        const tex=this.texture(analysis);
        if(tex){
          const sx=start*analysis.sampleRate/analysis.hopSize,sw=(end-start)*analysis.sampleRate/analysis.hopSize;
          const top=frequencyY(s.zoom.high,tex.height,20,s.sampleRate/2),bottom=frequencyY(s.zoom.low,tex.height,20,s.sampleRate/2);
          ctx.imageSmoothingEnabled=true;ctx.drawImage(tex,sx,top,Math.min(sw,tex.width-sx),bottom-top,x,spectralY,width,spectralH);
        }
        const ticks=[20,50,100,200,500,1000,2000,4000,8000,12000,24000,48000,96000];
        for(const hz of ticks){if(hz<s.zoom.low||hz>s.zoom.high)continue;const y=spectralY+frequencyY(hz,spectralH,s.zoom.low,s.zoom.high);
          if(s.frequencyGrid!==false){ctx.strokeStyle='#778ba42b';ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+width,y);ctx.stroke();}
          if(p===0){ctx.fillStyle='#93aabd';ctx.font='11px monospace';ctx.textAlign='right';ctx.fillText(hz>=1000?`${hz/1000} kHz`:`${hz} Hz`,left-10,clamp(y+4,spectralY+12,h-5));ctx.textAlign='left';}
        }
        ctx.fillStyle='#0d1826c9';ctx.fillRect(x+8,spectralY+8,151,18);ctx.fillStyle='#b9ccdc';ctx.font='10px monospace';ctx.fillText(difference?(s.language==='fr'?'DIFFÉRENCE / LOG':'DIFFERENCE / LOG'):(s.language==='fr'?'SPECTROGRAMME / LOG':'SPECTROGRAM / LOG'),x+13,spectralY+21);
      }
      const desired=(end-start)/8,step=[0.1,0.25,0.5,1,2,4,5,10,15,30,60,120,300].find(n=>n>=desired)||600;
      for(let t=Math.ceil(start/step)*step;t<=end;t+=step){const xx=x+(t-start)/(end-start)*width;
        if(s.timeGrid!==false){ctx.strokeStyle='#7690a12a';ctx.beginPath();ctx.moveTo(xx,header+timeline-7);ctx.lineTo(xx,h);ctx.stroke();}
        ctx.fillStyle='#b2c3d3';ctx.font='11px monospace';ctx.fillText(timeLabel(t),xx+3,header+21);
      }
      for(const marker of s.markers||[]){if(marker.time<start||marker.time>end)continue;const xx=x+(marker.time-start)/(end-start)*width;ctx.fillStyle='#e7b46b';ctx.beginPath();ctx.moveTo(xx,header+25);ctx.lineTo(xx+4,header+29);ctx.lineTo(xx,header+33);ctx.lineTo(xx-4,header+29);ctx.closePath();ctx.fill();}
      const selection=s.selection;
      if(selection&&selection.end>=start&&selection.start<=end){
        const sx=x+(clamp(selection.start,start,end)-start)/(end-start)*width,ex=x+(clamp(selection.end,start,end)-start)/(end-start)*width;
        const sy=s.view==='waveform'?bodyY:spectralY+frequencyY(clamp(selection.high,s.zoom.low,s.zoom.high),spectralH,s.zoom.low,s.zoom.high);
        const ey=s.view==='waveform'?h:spectralY+frequencyY(clamp(selection.low,s.zoom.low,s.zoom.high),spectralH,s.zoom.low,s.zoom.high);
        this.drawSelection(ctx,selection,{x,y:bodyY,w:width,h:bodyH,spectralY,spectralH,start,end});ctx.strokeStyle='#79e0f1';ctx.lineWidth=1;ctx.setLineDash(selection.shape&&selection.shape!=='rectangle'?[3,3]:[]);ctx.strokeRect(sx+.5,sy+.5,Math.max(1,ex-sx-1),Math.max(1,ey-sy-1));ctx.setLineDash([]);
        for(const xx of [sx,ex])for(const yy of [sy,ey]){ctx.fillStyle='#76dff1';ctx.fillRect(xx-2,yy-2,4,4);}
        const text=`${s.language==='fr'?'SÉL.':'SEL.'} ${Math.round((selection.end-selection.start)*1000)} ms`;ctx.font='600 10px monospace';const tw=ctx.measureText(text).width+12;
        ctx.fillStyle='#17495ee8';ctx.fillRect(clamp(sx+3,x,x+width-tw),sy+5,tw,19);ctx.fillStyle='#e4faff';ctx.fillText(text,clamp(sx+9,x+5,x+width-tw+6),sy+18);
      }
      if(s.position>=start&&s.position<=end){const px=x+(s.position-start)/(end-start)*width;ctx.strokeStyle='#d5ecf1';ctx.beginPath();ctx.moveTo(px,header+timeline-5);ctx.lineTo(px,h);ctx.stroke();}
      if(compare&&p===1){ctx.fillStyle='#3b5263';ctx.fillRect(x-3,0,3,h);}
    }
    if(s.view!=='waveform'){
      const gradient=ctx.createLinearGradient(0,bodyY,0,h);palette.forEach((c,i)=>gradient.addColorStop(1-i/(palette.length-1),`rgb(${c.join(',')})`));
      ctx.fillStyle=gradient;ctx.fillRect(w-36,bodyY+10,5,bodyH-24);ctx.fillStyle='#91a7bb';ctx.font='9px monospace';ctx.fillText('dB',w-33,bodyY-11);
      for(let db=0;db>=-100;db-=25)ctx.fillText(String(db),w-26,bodyY+12+(-db/100)*(bodyH-28));
    }
    this.drawOverview();
  }
  drawOverview(){
    const {ctx,w,h}=this.scale(this.overview),s=this.state;ctx.fillStyle='#101d29';ctx.fillRect(0,0,w,h);
    this.waveform(ctx,this.audio.reference,0,4,w,h-8,0,s.duration||1,false);
    if(s.zoom&&s.duration){const x=s.zoom.start/s.duration*w,ww=(s.zoom.end-s.zoom.start)/s.duration*w;ctx.fillStyle='#73b5cf20';ctx.fillRect(x,0,ww,h);ctx.strokeStyle='#75adbd';ctx.strokeRect(x+.5,.5,ww,h-1);}
    ctx.font='9px monospace';ctx.fillStyle='#b2c1ce';ctx.fillText(s.language==='fr'?'VUE D’ENSEMBLE':'OVERVIEW',9,13);ctx.textAlign='right';ctx.fillText(`${timeLabel(s.duration||0)}.000`,w-10,13);ctx.textAlign='left';
  }
  drawSelection(ctx,selection,box){
    const s=this.state,w=Math.max(1,Math.ceil(box.w)),h=Math.max(1,Math.ceil(box.h));
    if(!this.maskCanvas)this.maskCanvas=document.createElement('canvas');this.maskCanvas.width=w;this.maskCanvas.height=h;
    const mask=this.maskCanvas.getContext('2d');
    const px=t=>(t-box.start)/(box.end-box.start)*box.w;
    const py=f=>(s.view==='waveform'?0:box.spectralY-box.y+frequencyY(f,box.spectralH,s.zoom.low,s.zoom.high));
    for(const region of selection.regions?.length?selection.regions:[selection]){
      if(region.operation==='replace')mask.clearRect(0,0,w,h);
      mask.globalCompositeOperation=region.operation==='subtract'?'destination-out':'source-over';mask.fillStyle='#4ac9e840';mask.strokeStyle='#86e4f0';mask.lineWidth=1;
      const points=region.points||[];
      if(region.shape==='lasso'&&points.length>=3&&s.view!=='waveform'){
        mask.beginPath();points.forEach((p,i)=>i?mask.lineTo(px(p.time),py(p.freq)):mask.moveTo(px(p.time),py(p.freq)));mask.closePath();mask.fill();mask.stroke();
      }else if(region.shape==='brush'&&points.length&&s.view!=='waveform'){
        const rx=(region.brushRadiusTime||.025)/(box.end-box.start)*box.w,ry=(region.brushRadiusOctaves||.15)*Math.LN2/Math.log(s.zoom.high/s.zoom.low)*box.spectralH;
        for(const p of points){mask.beginPath();mask.ellipse(px(p.time),py(p.freq),Math.max(2,rx),Math.max(2,ry),0,0,Math.PI*2);mask.fill();}
      }else if(region.shape==='harmonic'&&s.view!=='waveform'){
        const base=region.fundamental||points[0]?.freq||region.low;
        for(let harmonic=1;harmonic<=(region.harmonics||8);harmonic++){
          const freq=base*harmonic;if(freq>s.sampleRate/2)break;const ratio=2**(region.bandwidthOctaves||.035),top=py(freq*ratio),bottom=py(freq/ratio);
          mask.fillRect(px(region.start),top,px(region.end)-px(region.start),Math.max(2,bottom-top));
        }
      }else{
        const top=s.view==='waveform'?0:py(region.high),bottom=s.view==='waveform'?h:py(region.low);
        mask.fillRect(px(region.start),top,px(region.end)-px(region.start),bottom-top);
      }
    }
    ctx.drawImage(this.maskCanvas,box.x,box.y);
  }
  hit(e){
    const rect=this.canvas.getBoundingClientRect(),x=e.clientX-rect.left,y=e.clientY-rect.top,box=this.boxes.find(b=>x>=b.x&&x<=b.x+b.w);
    if(!box)return null;
    return {box,x,y,time:clamp(box.start+(x-box.x)/box.w*(box.end-box.start),0,this.state.duration),freq:frequencyAt(y-box.spectralY,box.spectralH,this.state.zoom.low,this.state.zoom.high)};
  }
  pointerDown(e){
    if(e.button!==0)return;const hit=this.hit(e);if(!hit)return;
    this.canvas.setPointerCapture(e.pointerId);
    this.drag={...hit,tool:this.state.tool,zoom:{...this.timeRange(hit.box.panel)},selection:{...this.state.selection},points:[hit]};
    if(hit.y<hit.box.y){this.onSeek(hit.time);this.drag.tool='seek';}
    else if(this.state.tool==='energy'){this.selectEnergy(hit);this.drag=null;}
    else if(this.state.tool==='eraser')this.drag.tool='eraser';
    else if(this.state.tool==='zoom'){this.onZoom(2,hit.time,hit.box.panel);this.drag=null;}
  }
  selectEnergy(hit){
    const data=this.audio.analysis;if(!data?.frames)return;
    const f0=clamp(Math.round(hit.time*data.sampleRate/data.hopSize),0,data.frames-1),k0=clamp(Math.round(hit.freq*data.fftSize/data.sampleRate),0,data.bins-1);
    const level=data.magnitudes[f0*data.bins+k0],queue=[[f0,k0]],visited=new Set(),rows=new Map();let cursor=0;
    while(cursor<queue.length&&cursor<10000){
      const [f,k]=queue[cursor++],key=f*data.bins+k;if(visited.has(key)||f<0||f>=data.frames||k<0||k>=data.bins||Math.abs(f-f0)>64||Math.abs(k-k0)>200)continue;
      visited.add(key);if(Math.abs(data.magnitudes[key]-level)>8)continue;
      const row=rows.get(f)||{low:k,high:k};row.low=Math.min(row.low,k);row.high=Math.max(row.high,k);rows.set(f,row);
      queue.push([f-1,k],[f+1,k],[f,k-1],[f,k+1]);
    }
    const regions=[...rows].sort((a,b)=>a[0]-b[0]).map(([frame,row])=>({shape:'rectangle',operation:'add',start:Math.max(0,(frame-.5)*data.hopSize/data.sampleRate),end:Math.min(this.state.duration,(frame+.5)*data.hopSize/data.sampleRate),low:Math.max(0,(row.low-.5)*data.sampleRate/data.fftSize),high:Math.min(data.sampleRate/2,(row.high+.5)*data.sampleRate/data.fftSize)}));
    if(!regions.length)return;
    const selection={regions};const bounds=selectionBounds(selection,data.sampleRate,Math.round(this.state.duration*data.sampleRate));
    this.onSelection({...selection,start:bounds.start,end:bounds.end,low:bounds.low,high:bounds.high},true);
  }
  pointerMove(e){
    const hit=this.hit(e);if(!hit)return;
    const cursor=document.getElementById('cursor-readout');if(cursor)cursor.textContent=`${hit.time.toFixed(3)} s · ${Math.round(hit.freq)} Hz`;
    if(!this.drag)return;const d=this.drag,s=this.state;
    if(d.tool==='seek'){this.onSeek(hit.time);return;}
    if(d.tool==='pointer'){
      const width=d.selection.end-d.selection.start,delta=clamp(hit.time-d.time,-d.selection.start,s.duration-d.selection.end),ratio=hit.freq/Math.max(1,d.freq);
      const translate=region=>({...region,start:region.start+delta,end:region.end+delta,low:Math.max(0,region.low*ratio),high:Math.min(s.sampleRate/2,region.high*ratio),fundamental:region.fundamental?region.fundamental*ratio:undefined,points:region.points?.map(p=>({time:p.time+delta,freq:Math.min(s.sampleRate/2,p.freq*ratio)}))});
      const moved=translate(d.selection);if(d.selection.regions)moved.regions=d.selection.regions.map(translate);
      this.onSelection(moved,false);return;
    }
    if(d.tool==='hand'){
      const range=this.timeRange(d.box.panel),span=d.zoom.end-d.zoom.start,delta=(d.x-hit.x)/d.box.w*span;
      range.start=clamp(d.zoom.start+delta,0,Math.max(0,s.duration-span));range.end=range.start+span;this.draw();return;
    }
    const last=d.points[d.points.length-1];if(Math.abs(last.x-hit.x)+Math.abs(last.y-hit.y)>2)d.points.push(hit);
    const shape=d.tool==='eraser'?'brush':d.tool==='repair'?'brush':d.tool;
    const points=['brush','lasso','harmonic'].includes(shape)?d.points:[d,hit];
    let start=Math.min(...points.map(p=>p.time)),end=Math.max(...points.map(p=>p.time)),low=Math.min(...points.map(p=>p.freq)),high=Math.max(...points.map(p=>p.freq));
    if(d.tool==='time'){low=20;high=s.sampleRate/2;}
    if(d.tool==='frequency'){start=0;end=s.duration;}
    let region={start,end:Math.max(start+1/s.sampleRate,end),low:Math.max(20,low),high:Math.min(s.sampleRate/2,high),shape:['brush','lasso','harmonic'].includes(shape)?shape:'rectangle'};
    if(region.shape!=='rectangle')Object.assign(region,{points:points.map(p=>({time:p.time,freq:p.freq})),brushRadiusTime:.045,brushRadiusOctaves:.18,fundamental:d.freq,harmonics:8,bandwidthOctaves:.035});
    const operation=d.tool==='eraser'?'subtract':s.selectionMode||'replace';
    if(operation!=='replace')region={...region,regions:[...(d.selection.regions?.length?d.selection.regions:[{...d.selection,operation:'add'}]),{...region,operation}]};
    const bounds=selectionBounds(region,s.sampleRate,Math.round(s.duration*s.sampleRate));
    this.onSelection({...region,start:bounds.start,end:bounds.end,low:bounds.low,high:bounds.high},false);
  }
  pointerUp(e){
    if(!this.drag)return;const d=this.drag,hit=this.hit(e);this.drag=null;
    if(!hit)return;
    if(Math.abs(hit.x-d.x)<3&&Math.abs(hit.y-d.y)<3)this.onSeek(hit.time);
    else if(!['hand','seek'].includes(d.tool))this.onSelection(this.state.selection,true);
  }
}
