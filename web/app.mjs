import {mountUI,renderUI,showDialog,closeDialog,toast,escapeHTML} from './ui.mjs';
import {catalog,defaults,factoryPresets} from './catalog.mjs';
import {createDemo,decodeAudio,decodeWav,encodeWav,toBase64,fromBase64,mixLayers,resample} from './audio.mjs';
import {Processor} from './processor.mjs';
import {Transport} from './transport.mjs';
import {SpectralView} from './spectral-view.mjs';
import {isNative,nativeCall} from './bridge.mjs';

const $=id=>document.getElementById(id),esc=escapeHTML,serialize=x=>JSON.stringify(x,(_key,value)=>ArrayBuffer.isView(value)?Array.from(value):value),copy=x=>JSON.parse(serialize(x));
const text=(fr,en)=>state.language==='en'?en:fr;
const id=()=>crypto.randomUUID?.()||`${Date.now()}-${Math.random().toString(36).slice(2)}`;
const stored=(key,fallback)=>{try{return JSON.parse(localStorage.getItem('liberty-spectral-'+key))??fallback;}catch{return fallback;}};
const save=(key,value)=>{try{localStorage.setItem('liberty-spectral-'+key,serialize(value));}catch{}};
const state={
  language:stored('language','fr'),workspace:'restore',view:'combined',tool:'rectangle',moduleId:'repair',params:defaults(),
  layers:[],groups:[],activeLayerId:null,playing:false,position:12.52,duration:0,selection:{start:12.26,end:12.86,low:180,high:15500},
  projectName:'Dialogue_Restoration_Demo.wav',sourceMode:'demo',sampleRate:48000,channelCount:2,bitDepth:32,bypass:false,loop:false,busy:null,status:'',
  outputGain:0,history:[],historyIndex:-1,markers:[{time:12.52,label:'Clic'},{time:24.1,label:'Repère'}],chain:[],favorites:stored('favorites',['repair','denoise']),
  search:'',libraryTab:'modules',filter:'all',comparison:{snapshot:'processed',layout:'side-by-side',linked:true,levelMatched:false,difference:false},profile:[],dirty:false,
  target:'selection',selectionMode:'replace',feather:12,audition:'normal',layerView:'composite',blend:65,timeGrid:true,frequencyGrid:true,
  zoom:{start:0,end:36,low:20,high:24000},separation:{mode:'components',source:'mix',quality:'balanced',strength:75,artifact:35,targets:['tonal','transient','noise'],destination:'layers'},
  standalone:false,fullscreen:false,fullscreenPending:false,fullscreenTransition:false,presets:[...factoryPresets.map((p,i)=>({...p,id:'factory-'+i,factory:true})),...stored('presets',[]).map(p=>({...p,id:p.id||id(),factory:false}))],recent:[],native:isNative,version:'0.1.2',selectedLayerIds:[]
};
let processor=new Processor(),view,transport,analysis=null,originalAnalysis=null,mix=[],reference=[],audioVersion=0,displayVersion=0,history=[],historyPosition=-1,previewAudio=null,lastPaint=0,sessionTimer=null;
let batchFiles=[],processingToken=0,clipboard=null;
mountUI();renderUI(state,catalog);

const formatTime=t=>`${String(Math.floor(Math.max(0,t)/60)).padStart(2,'0')}:${(Math.max(0,t)%60).toFixed(3).padStart(6,'0')}`;
function parseTime(value){const parts=String(value).trim().split(':').map(Number);return parts.length===2?parts[0]*60+parts[1]:parts[0];}
function status(fr,en){state.status=text(fr,en||fr);const el=$('status-message');if(el)el.textContent=state.status;}
function render(){renderUI(state,catalog);view?.draw();}
function renderPosition(data){
  const bypassChanged=data.bypass!==undefined&&state.bypass!==Boolean(data.bypass);
  const windowChanged=(data.standalone!==undefined&&state.standalone!==Boolean(data.standalone))||(data.fullscreen!==undefined&&state.fullscreen!==Boolean(data.fullscreen))||(data.fullscreenTransition!==undefined&&state.fullscreenTransition!==Boolean(data.fullscreenTransition));
  if(data.bypass!==undefined)state.bypass=Boolean(data.bypass);
  if(data.standalone!==undefined)state.standalone=Boolean(data.standalone);
  if(data.fullscreen!==undefined)state.fullscreen=Boolean(data.fullscreen);
  if(data.fullscreenTransition!==undefined)state.fullscreenTransition=Boolean(data.fullscreenTransition);
  if(data.position!==undefined)state.position=data.position;if(data.playing!==undefined)state.playing=data.playing;
  if(data.capturing!==undefined)state.capturing=data.capturing;
  if(data.captureFull&&!state.finishingCapture){state.finishingCapture=true;capture(true).catch(reportError).finally(()=>{state.finishingCapture=false;});}
  if(data.captureSeconds!==undefined&&data.capturing)status(`Capture : ${data.captureSeconds.toFixed(1)} / 60 s`);
  if(data.outputDb!==undefined&&document.activeElement?.id!=='output-gain'){state.outputGain=data.outputDb;if($('output-gain'))$('output-gain').value=Number(data.outputDb).toFixed(1);}
  if($('time-position'))$('time-position').textContent=formatTime(state.position);
  for(const [key,value]of [['meter-left',data.peakL],['meter-right',data.peakR]])if($(key)&&value!==undefined){const db=20*Math.log10(Math.max(1e-6,value));$(key).style.width=Math.max(0,Math.min(100,(db+60)/60*100))+'%';}
  const play=$('transport-play');if(play){const changed=play.getAttribute('aria-pressed')!==String(state.playing);play.classList.toggle('active',state.playing);play.setAttribute('aria-pressed',String(state.playing));if(changed||bypassChanged||windowChanged)renderUI(state,catalog);}
  if(performance.now()-lastPaint>45){view?.draw();lastPaint=performance.now();}
}
transport=new Transport(renderPosition);
view=new SpectralView(state,(selection,finished)=>{
  state.selection={...selection};if(finished){state.dirty=true;saveSessionSoon();state.profile=profileForSelection(analysis);if(state.tool==='repair')applyModule(false,'repair',state.params.repair).catch(reportError);}renderUI(state,catalog);view.draw();
},position=>{transport.seek(position).catch(reportError);state.position=position;view.draw();},zoom);

function reportError(error){
  if(error?.message==='Cancelled'){status('Traitement annulé.','Processing cancelled.');return;}
  console.error(error);status(error?.message||String(error));toast(error?.message||String(error));
}
function snapshot(){return {layers:state.layers.map(l=>({...l})),groups:copy(state.groups),activeLayerId:state.activeLayerId,selection:copy(state.selection),params:copy(state.params),chain:copy(state.chain),markers:copy(state.markers),projectName:state.projectName};}
function checkpoint(label){
  history=history.slice(0,historyPosition+1);history.push({label,date:new Date().toISOString(),data:snapshot()});historyPosition=history.length-1;
  while(history.length>12){history.shift();historyPosition--;}
  const bytes=()=>new Set(history.flatMap(h=>h.data.layers.flatMap(l=>l.channels?.map(c=>c.buffer)||[])));
  while(history.length>2&&[...bytes()].reduce((sum,b)=>sum+b.byteLength,0)>256*1024*1024){history.shift();historyPosition--;}
  state.history=history.map(h=>({label:h.label,date:h.date}));state.historyIndex=historyPosition;state.dirty=true;saveSessionSoon();
}
function metadata(){
  return {version:1,language:state.language,workspace:state.workspace,view:state.view,tool:state.tool,moduleId:state.moduleId,params:state.params,selection:state.selection,zoom:state.zoom,projectName:state.projectName,markers:state.markers,chain:state.chain,groups:state.groups,outputGain:state.outputGain,bypass:state.bypass};
}
function saveSessionSoon(){
  if(!isNative)return;clearTimeout(sessionTimer);sessionTimer=setTimeout(()=>nativeCall('setState',{state:copy(metadata())}).catch(reportError),700);
}
async function undo(direction){
  const next=historyPosition+direction;if(next<0||next>=history.length)return;
  await transport.stop();historyPosition=next;Object.assign(state,history[next].data);state.layers=history[next].data.layers.map(l=>({...l}));state.groups=copy(history[next].data.groups||[]);state.markers=copy(history[next].data.markers);state.params=copy(history[next].data.params);state.chain=copy(history[next].data.chain);state.selection=copy(history[next].data.selection);state.historyIndex=next;state.dirty=true;
  await refreshAudio();render();saveSessionSoon();
}
async function busy(label,task){
  if(state.busy)throw new Error(text('Un traitement est déjà en cours.','An operation is already running.'));
  const token=++processingToken;state.busy={label,progress:null};render();
  await new Promise(resolve=>requestAnimationFrame(resolve));
  try{return await task(()=>token===processingToken);}finally{if(token===processingToken){state.busy=null;render();}}
}
function activeLayer(){return state.layers.find(l=>l.id===state.activeLayerId)||state.layers.find(l=>!l.locked);}
function requireSelection(){if(!state.selection||state.selection.end-state.selection.start<1/state.sampleRate)throw new Error(text('Créez une sélection audio non vide.','Create a non-empty audio selection.'));}
function freshLayer(name,channels,extra={}){return {id:id(),name,channels,color:'#48c5e7',visible:true,mute:false,solo:false,locked:false,gain:0,pan:0,polarity:false,...extra};}
function validateAudio(audio){
  if(!audio.channels?.length||!audio.channels[0].length)throw new Error(text('Le fichier audio est vide.','Audio file is empty.'));
  if(audio.channels.length>2)throw new Error(text('Importez un fichier mono ou stéréo. Les fichiers multicanaux doivent être convertis explicitement.','Import mono or stereo audio. Multichannel material requires explicit conversion.'));
  if(audio.channels.reduce((sum,c)=>sum+c.byteLength,0)>256*1024*1024)throw new Error(text('Ce fichier dépasse la limite de mémoire de 256 Mo de cette version.','This file exceeds the 256 MB audio-memory limit of this version.'));
}
async function installAudio(audio,name,source='file',originalAudio=null){
  validateAudio(audio);if(originalAudio)validateAudio(originalAudio);await transport.stop();
  state.projectName=name;state.sampleRate=audio.sampleRate;state.channelCount=audio.channels.length;state.bitDepth=audio.bitDepth||32;state.duration=audio.channels[0].length/audio.sampleRate;state.sourceMode=source;
  reference=originalAudio?(originalAudio.sampleRate===audio.sampleRate?originalAudio.channels:resample(originalAudio.channels,originalAudio.sampleRate,audio.sampleRate)):audio.channels;const working=audio.channels.map(c=>c.slice());
  state.groups=[];state.layers=[freshLayer(text('Référence originale','Original Reference'),reference,{locked:true,mute:true,color:'#a6afb7',reference:true}),freshLayer(source==='demo'?'Dialogue':name.replace(/\.[^.]+$/,''),working)];
  if(source==='demo')state.layers.push(freshLayer(text('Ambiance de la pièce','Room Ambience'),working.map(()=>new Float32Array(0)),{color:'#a88be1'}),freshLayer(text('Bruit isolé','Isolated Noise'),working.map(()=>new Float32Array(0)),{color:'#efb164',mute:true}));
  state.activeLayerId=state.layers[1].id;state.selectedLayerIds=[state.activeLayerId];state.position=source==='demo'?12.52:0;
  state.zoom={start:0,end:Math.min(source==='demo'?36:state.duration,state.duration),low:20,high:audio.sampleRate/2};
  state.selection=source==='demo'?{start:12.26,end:12.86,low:180,high:15500}:{start:0,end:state.duration,low:20,high:audio.sampleRate/2};
  state.markers=source==='demo'?[{time:12.52,label:'Clic'},{time:24.1,label:'Repère'}]:[];
  state.comparison.snapshot='processed';state.bypass=false;history=[];historyPosition=-1;originalAnalysis=null;previewAudio=null;await transport.output(state.outputGain,false);
  await refreshAudio(true);checkpoint(text('Source importée','Source imported'));state.dirty=false;render();
  status(source==='demo'?'Audio synthétique de démonstration · traitements réels':'Audio chargé · prêt',source==='demo'?'Synthetic demonstration audio · real processing':'Audio loaded · ready');
}
async function refreshAudio(resetReference=false){
  const version=++displayVersion;audioVersion++;previewAudio=null;mix=mixLayers(state.layers);
  const displayLayers=(state.layerView==='selected'?[activeLayer()]:state.layers.filter(l=>!l.reference)).filter(l=>l?.visible).map(l=>{
    const intensity=Math.max(0,Math.min(100,Number(l.displayIntensity??100)))/100;
    return {...l,mute:false,solo:false,gain:(Number(l.gain)||0)+(intensity?20*Math.log10(intensity):-Infinity)};
  });
  const audible=displayLayers.length?mixLayers(displayLayers):mix.map(c=>new Float32Array(c.length));
  const current=await processor.run('analyze',audible?.length?audible:mix,state.sampleRate,{options:{maxFrames:1600,fftSize:2048}});
  if(version!==displayVersion)return;
  analysis=current;
  if(resetReference||!originalAnalysis)originalAnalysis=await processor.run('analyze',reference,state.sampleRate,{options:{maxFrames:1600,fftSize:2048}});
  if(version!==displayVersion)return;
  state.profile=profileForSelection(current);view.setAudio({channels:audible||mix,reference,analysis,originalAnalysis});
  if(state.comparison.layout==='difference')await refreshDifference();
  if(isNative){const position=state.position;await transport.load(mix,state.sampleRate,`${audioVersion}:mix`,reference);await transport.seek(Math.min(position,state.duration));saveSessionSoon();}
  render();
}
async function refreshDifference(){
  const difference=reference.map((c,k)=>Float32Array.from(c,(v,i)=>v-(mix[k]?.[i]||0)));
  const differenceAnalysis=await processor.run('analyze',difference,state.sampleRate,{options:{maxFrames:1600,fftSize:2048}});
  view.setAudio({...view.audio,difference,differenceAnalysis});
}
function profileForSelection(data){
  if(!data?.frames)return [];
  const frame=Math.min(data.frames-1,Math.floor(((state.selection.start+state.selection.end)/2)*state.sampleRate/data.hopSize));
  return Array.from({length:64},(_,i)=>data.magnitudes[frame*data.bins+Math.min(data.bins-1,Math.floor((i/63)**2*(data.bins-1)))]);
}
async function openAudio(file,asLayer=false){
  if(!file&&isNative){
    const result=await nativeCall('openAudio',{},600000);if(!result?.wavBase64)return;
    return busy(text('Chargement audio…','Loading audio…'),async()=>addOrInstall(decodeWav(fromBase64(result.wavBase64)),result.name,asLayer));
  }
  if(!file){$('file-input').dataset.asLayer=asLayer?'1':'';$('file-input').accept='.wav,.wave,.aif,.aiff,.flac,.mp3,.ogg,.m4a';$('file-input').click();return;}
  if(file.size>300*1024*1024)throw new Error(text('Fichier trop volumineux pour cette version.','File is too large for this version.'));
  return busy(text('Chargement audio…','Loading audio…'),async()=>{
    const input=await file.arrayBuffer();let audio;
    try{audio=decodeWav(input);}catch{audio=await decodeAudio(input,await transport.getContext());}
    await addOrInstall(audio,file.name,asLayer);
  });
}
async function addOrInstall(audio,name,asLayer){
  validateAudio(audio);
  if(!asLayer||!state.duration)return installAudio(audio,name,'file');
  let channels=audio.channels;if(audio.sampleRate!==state.sampleRate)channels=resample(channels,audio.sampleRate,state.sampleRate);
  const n=Math.floor(state.duration*state.sampleRate);channels=channels.map(c=>{const out=new Float32Array(n);out.set(c.subarray(0,n));return out;});
  const layer=freshLayer(name,channels);state.layers.push(layer);state.activeLayerId=layer.id;checkpoint(text('Calque importé','Layer imported'));await refreshAudio();
}
async function play(selectionOnly=false){
  if(!state.duration)return;if(state.playing){await transport.stop();render();return;}
  if(selectionOnly)requireSelection();
  let channels=previewAudio||mix;
  if(state.audition==='original'||state.comparison.snapshot==='original')channels=reference;
  else if(state.audition==='removed'||state.comparison.difference||state.comparison.layout==='difference')channels=reference.map((c,k)=>Float32Array.from(c,(v,i)=>v-(mix[k]?.[i]||0)));
  if(state.comparison.levelMatched&&channels!==reference){
    const rms=a=>Math.sqrt(a.reduce((sum,c)=>sum+c.reduce((s,v)=>s+v*v,0),0)/Math.max(1,a.reduce((s,c)=>s+c.length,0)));
    const factor=Math.min(10,rms(reference)/Math.max(1e-9,rms(channels)));channels=channels.map(c=>Float32Array.from(c,v=>v*factor));
  }
  await transport.load(channels,state.sampleRate,`${audioVersion}:${state.audition}:${state.comparison.snapshot}:${state.comparison.layout}:${state.comparison.difference}:${state.comparison.levelMatched}:${!!previewAudio}`,reference);
  await transport.output(state.outputGain,state.bypass);
  await transport.play({start:selectionOnly?state.selection.start:(state.position>=state.duration?0:state.position),end:selectionOnly?state.selection.end:state.duration,loop:state.loop});state.playing=true;render();
}
async function applyModule(preview=false,moduleId=state.moduleId,params=state.params[moduleId]){
  if(!state.duration)return;
  if(state.target==='selection'||preview)requireSelection();
  await transport.stop();
  return busy(text(preview?'Calcul de l’aperçu…':'Traitement audio…',preview?'Calculating preview…':'Processing audio…'),async isCurrent=>{
    let layers=state.target==='project'?[freshLayer(text('Mixage traité','Processed Mix'),mix)]:state.target==='selected-layers'?state.layers.filter(l=>state.selectedLayerIds.includes(l.id)):[activeLayer()];
    layers=layers.filter(l=>l&&!l.locked);
    if(!layers.length)throw new Error(text('Sélectionnez un calque modifiable.','Select an editable layer.'));
    const selection=state.target==='selection'?{...state.selection,feather:state.feather}:null;
    const realParams={...params};
    if(moduleId==='bleed'){
      const ref=state.layers.find(l=>l.id===state.bleedReferenceId);
      if(!ref)throw new Error(text('Importez une référence puis choisissez-la dans le menu Référence.','Import a reference and select it in the Reference menu.'));
      realParams.reference=ref.channels;
    }
    const outputs=[];
    for(const layer of layers){const channels=await processor.run('process',layer.channels,state.sampleRate,{moduleId,params:realParams,selection});outputs.push({layer,channels});}
    if(!isCurrent())return;
    if(preview){
      const replacements=state.target==='project'?outputs.map(o=>({...o.layer,channels:o.channels})):state.layers.map(l=>{const found=outputs.find(o=>o.layer.id===l.id);return found?{...l,channels:found.channels}:l;});
      previewAudio=mixLayers(replacements);audioVersion++;status('Aperçu calculé · lecture de la sélection','Preview calculated · playing selection');
      await play(true);return;
    }
    if(state.target==='project'){state.layers.forEach(l=>{l.mute=true;});const layer={...outputs[0].layer,channels:outputs[0].channels};state.layers.push(layer);state.activeLayerId=layer.id;}
    else for(const output of outputs)output.layer.channels=output.channels;
    const name=catalog.find(m=>m.id===moduleId)?.name[state.language]||moduleId;checkpoint(name);await refreshAudio();
    status(`${name} · traitement appliqué`,`${name} · processing applied`);
  });
}
async function separate(){
  if(!state.duration)return;
  await transport.stop();
  if(state.separation.source==='selection')requireSelection();
  if(state.separation.mode==='dialogue')throw new Error(text('La séparation de plusieurs locuteurs n’est pas disponible. Le module Isolation du dialogue applique un nettoyage classique.','Multi-speaker separation is unavailable. Dialogue Isolation provides classical cleanup.'));
  if(state.separation.mode!=='components')throw new Error(text('Choisissez la séparation des composantes tonales, transitoires et résiduelles.','Choose tonal, transient, and residual component separation.'));
  return busy(text('Séparation audio…','Separating audio…'),async isCurrent=>{
    let source=state.separation.source==='active'?activeLayer()?.channels:mix;
    if(!source?.length)throw new Error(text('Sélectionnez un calque audio.','Select an audio layer.'));
    const selectionOffset=state.separation.source==='selection'?Math.floor(state.selection.start*state.sampleRate):0;
    if(state.separation.source==='selection')source=source.map(c=>c.slice(selectionOffset,Math.ceil(state.selection.end*state.sampleRate)));
    const result=await processor.run('separate',source,state.sampleRate,{params:{fftSize:2048,temporalSize:state.separation.quality==='detailed'?17:state.separation.quality==='fast'?5:9,frequencySize:17,margin:1+state.separation.artifact/35}});
    const amount=state.separation.strength/100;
    // Strength controls how much of each separated contribution is extracted.
    // The unextracted mixture remains in the Residual component, preserving sum.
    if(amount!==1){
      for(let c=0;c<source.length;c++)for(let i=0;i<source[c].length;i++){
        result.noise[c][i]+=(1-amount)*(result.tonal[c][i]+result.transient[c][i]);
        result.tonal[c][i]*=amount;result.transient[c][i]*=amount;
      }
    }
    const results=Object.entries(result).filter(([name])=>state.separation.targets.includes(name)).map(([name,channels])=>({name:{tonal:text('Tonal','Tonal'),transient:text('Transitoires','Transients'),noise:text('Résiduel','Residual')}[name],channels}));
    if(!isCurrent())return;if(!results.length)throw new Error(text('Sélectionnez au moins une cible.','Select at least one target.'));
    state.layers.forEach(l=>{l.mute=true;l.solo=false;l.visible=false;});
    if(state.separation.keepReference===false)state.layers=state.layers.filter(l=>!l.reference);
    let group=null;if(state.separation.destination==='group'){group=id();state.groups.push({id:group,name:text('Sources séparées','Separated Sources'),collapsed:false});}
    const colors=['#48c5e7','#f1b567','#a88be1','#72c49a','#ed8ba7','#a8bfde'];
    for(const [i,result]of results.entries()){
      const length=Math.floor(state.duration*state.sampleRate),channels=result.channels.map(c=>{const out=new Float32Array(length);out.set(c.subarray(0,length-selectionOffset),selectionOffset);return out;});
      state.layers.push(freshLayer(result.name,channels,{color:colors[i%colors.length],group}));
    }
    state.activeLayerId=state.layers[state.layers.length-results.length].id;checkpoint(text('Sources séparées','Sources separated'));await refreshAudio();status('Séparation terminée · nouveaux calques audio','Separation complete · new audio layers');
  });
}

function zoom(factor,center,panel){
  if(!(state.duration>0)||!(factor>0))return;
  const range=view.timeRange(panel),previous=range.end-range.start;
  center=Number.isFinite(center)?center:(range.start+range.end)/2;
  const span=Math.min(state.duration,Math.max(Math.min(0.01,state.duration),previous/factor)),anchor=previous>0?(center-range.start)/previous:0.5;
  range.start=Math.max(0,Math.min(state.duration-span,center-span*anchor));range.end=range.start+span;
  if(range===state.zoom)view.syncComparisonZooms(true);view.draw();
}
function fitSelection(){state.zoom.start=Math.max(0,state.selection.start-.05);state.zoom.end=Math.min(state.duration,state.selection.end+.05);state.zoom.low=Math.max(20,state.selection.low*.8);state.zoom.high=Math.min(state.sampleRate/2,state.selection.high*1.1);view.syncComparisonZooms(true);view.draw();}
function download(buffer,name,type='application/octet-stream'){
  const url=URL.createObjectURL(new Blob([buffer],{type})),link=document.createElement('a');link.href=url;link.download=name;link.click();setTimeout(()=>URL.revokeObjectURL(url),2000);
}
async function saveProject(){
  return busy(text('Enregistrement du projet…','Saving project…'),async()=>{
    if(!state.duration)throw new Error(text('Le projet est vide.','Project is empty.'));
    const project={...metadata(),format:'LibertySpectralStudio',sampleRate:state.sampleRate,bitDepth:state.bitDepth,duration:state.duration,activeLayerId:state.activeLayerId,layers:state.layers.map(({channels,...layer})=>({...layer,wav:toBase64(encodeWav(channels,state.sampleRate))}))};
    if(!state.layers.some(l=>l.reference))project.referenceWav=toBase64(encodeWav(reference,state.sampleRate));
    const json=serialize(project),name=state.projectName.replace(/\.[^.]+$/,'')+'.lss';
    if(isNative){const result=await nativeCall('saveProject',{name,json},600000);if(result?.cancelled)return;}else download(json,name,'application/json');
    state.dirty=false;status('Projet complet enregistré.','Complete project saved.');
  });
}
async function openProject(file){
  return busy(text('Ouverture du projet…','Opening project…'),async()=>{
    const project=JSON.parse(await file.text());if(project.format!=='LibertySpectralStudio'||project.version!==1||!Array.isArray(project.layers)||project.layers.length>64)throw new Error('Unsupported Liberty project');
    const layers=project.layers.map(({wav,...layer})=>{const audio=decodeWav(fromBase64(wav));if(audio.sampleRate!==project.sampleRate||audio.channels.length>2)throw new Error('Invalid project audio');return {...freshLayer(layer.name,audio.channels),...layer,channels:audio.channels};});
    if(!layers.length)throw new Error('Empty project');
    await transport.stop();Object.assign(state,{language:project.language==='en'?'en':'fr',workspace:project.workspace||'restore',view:project.view||'combined',moduleId:project.moduleId||'repair',projectName:project.projectName,sampleRate:project.sampleRate,duration:Math.max(...layers.map(l=>l.channels[0].length))/project.sampleRate,layers,groups:project.groups||[],params:{...defaults(),...project.params},selection:project.selection,zoom:project.zoom,markers:project.markers||[],chain:project.chain||[],activeLayerId:project.activeLayerId,sourceMode:'file',position:0});
    state.bitDepth=project.bitDepth||32;state.outputGain=Math.max(-60,Math.min(24,Number(project.outputGain)||0));state.bypass=Boolean(project.bypass);await transport.output(state.outputGain,state.bypass);
    reference=project.referenceWav?decodeWav(fromBase64(project.referenceWav)).channels:layers.find(l=>l.reference)?.channels||layers[0].channels;state.channelCount=reference.length;history=[];historyPosition=-1;originalAnalysis=null;await refreshAudio(true);checkpoint(text('Projet ouvert','Project opened'));state.dirty=false;
  });
}

function exportDialog(){
  showDialog(text('Exporter l’audio','Export Audio'),`<form id="export-form" class="dialog-form"><label>${text('Nom','Name')}<input name="name" value="${esc(state.projectName.replace(/\.[^.]+$/,'')+'_restored.wav')}" required></label><label>${text('Source','Source')}<select name="source"><option value="mix">${text('Mixage audible','Audible mix')}</option><option value="active">${text('Calque actif','Active layer')}</option></select></label><label>${text('Plage','Range')}<select name="range"><option value="all">${text('Projet entier','Entire project')}</option><option value="selection">${text('Sélection','Selection')}</option></select></label><label>${text('Résolution WAV','WAV bit depth')}<select name="bits"><option value="32">32 bit float</option><option value="24">24 bit PCM</option><option value="16">16 bit PCM</option></select></label><label>${text('Fréquence d’échantillonnage','Sample rate')}<select name="rate">${[44100,48000,88200,96000,192000].map(r=>`<option value="${r}" ${r===state.sampleRate?'selected':''}>${r/1000} kHz</option>`).join('')}</select></label><label><input type="checkbox" name="dither">${text('Dithering TPDF pour export entier','TPDF dither for integer output')}</label><p class="muted">${text('Les échantillons flottants conservent les crêtes au-delà de 0 dBFS. Les formats entiers saturent à leur maximum.','Floating-point samples preserve peaks above 0 dBFS. Integer formats saturate at their maximum.')}</p><button class="primary-button" type="submit">${text('Exporter','Export')}</button></form>`);
}
async function doExport(form){
  const data=new FormData(form);closeDialog();
  return busy(text('Export WAV…','Exporting WAV…'),async()=>{
    let channels=data.get('source')==='active'?activeLayer().channels:mix;
    if(data.get('range')==='selection'){requireSelection();channels=channels.map(c=>c.slice(Math.floor(state.selection.start*state.sampleRate),Math.ceil(state.selection.end*state.sampleRate)));}
    const rate=Number(data.get('rate'));if(rate!==state.sampleRate)channels=resample(channels,state.sampleRate,rate);
    const buffer=encodeWav(channels,rate,Number(data.get('bits')),Boolean(data.get('dither'))),name=String(data.get('name')).replace(/[\\/]/g,'_').replace(/(?:\.wav)?$/i,'.wav');
    if(isNative){const result=await nativeCall('exportAudio',{wavBase64:toBase64(buffer),name},600000);if(result?.cancelled){status('Export annulé.','Export cancelled.');return;}}else download(buffer,name,'audio/wav');
    status('Export terminé.','Export complete.');
  });
}

async function changeFullscreen(fullscreen=null){
  if(!isNative||!state.standalone||state.fullscreenPending||state.fullscreenTransition)return;
  state.fullscreenPending=true;render();
  try{
    const result=await nativeCall(fullscreen===null?'toggleFullscreen':'setFullscreen',fullscreen===null?{}:{fullscreen},10000);
    if(result?.standalone!==undefined)state.standalone=Boolean(result.standalone);
    if(result?.fullscreen!==undefined)state.fullscreen=Boolean(result.fullscreen);
    if(result?.fullscreenTransition!==undefined)state.fullscreenTransition=Boolean(result.fullscreenTransition);
  }finally{state.fullscreenPending=false;render();}
}
function settingsDialog(){
  showDialog(text('Préférences','Preferences'),`<div class="dialog-form"><label>${text('Langue','Language')}<select data-control="language"><option value="fr" ${state.language==='fr'?'selected':''}>Français</option><option value="en" ${state.language==='en'?'selected':''}>English</option></select></label><label>${text('Taille de l’interface','Interface scale')}<select data-control="ui-scale">${[80,90,100,110,125,150].map(n=>`<option value="${n}" ${n===100?'selected':''}>${n}%</option>`).join('')}</select></label><label><input type="checkbox" data-control="reduced-motion" ${stored('reduced-motion',false)?'checked':''}>${text('Réduire les animations','Reduce motion')}</label><label>${text('Référence pour la repisse','Bleed reference')}<select data-control="bleed-reference"><option value="">—</option>${state.layers.map(l=>`<option value="${l.id}" ${l.id===state.bleedReferenceId?'selected':''}>${esc(l.name)}</option>`).join('')}</select></label><button data-action="reset-layout">${text('Réinitialiser la disposition','Reset layout')}</button></div>`);
}
function historyDialog(){showDialog(text('Historique','History'),`<div class="history-list">${history.map((h,i)=>`<button data-action="history-go" data-value="${i}" class="${i===historyPosition?'active':''}">${i+1}. ${esc(h.label)}</button>`).join('')||'—'}</div>`);}
function markersDialog(){showDialog(text('Marqueurs','Markers'),`<div class="dialog-form">${state.markers.map((m,i)=>`<div class="dialog-row"><button data-action="marker-go" data-value="${i}">${formatTime(m.time)} · ${esc(m.label)}</button><button data-action="marker-delete" data-value="${i}">×</button></div>`).join('')}<button data-action="add-marker">${text('Ajouter à la position actuelle','Add at current position')}</button></div>`);}
function presetsDialog(){showDialog(text('Préréglages','Presets'),`<div class="dialog-form"><input id="preset-name" placeholder="${text('Nom du préréglage','Preset name')}"><button data-action="save-preset">${text('Enregistrer les réglages actuels','Save current settings')}</button><div class="history-list">${state.presets.map((p,i)=>`<div class="dialog-row"><button data-action="load-preset" data-value="${i}">${esc(p.name)}</button>${i>=factoryPresets.length?`<button data-action="delete-preset" data-value="${i}">×</button>`:''}</div>`).join('')}</div></div>`);}
function chainDialog(){showDialog(text('Chaîne de traitements','Processing Chain'),`<div class="dialog-form">${state.chain.map((step,i)=>`<div class="dialog-row"><input type="checkbox" data-chain-enable="${i}" ${step.enabled?'checked':''}><button data-action="chain-select" data-value="${i}">${i+1}. ${esc(catalog.find(m=>m.id===step.moduleId)?.name[state.language]||step.moduleId)}</button><button data-action="chain-up" data-value="${i}">↑</button><button data-action="chain-down" data-value="${i}">↓</button><button data-action="chain-remove" data-value="${i}">×</button></div>`).join('')}<button data-action="add-chain">${text('Ajouter le module actuel','Add current module')}</button><button class="primary-button" data-action="apply-chain">${text('Appliquer la chaîne','Apply chain')}</button></div>`);}
async function applyChain(){
  if(state.target==='selection')requireSelection();
  closeDialog();await transport.stop();return busy(text('Traitement de la chaîne…','Processing chain…'),async isCurrent=>{
    const layers=(state.target==='project'?[freshLayer(text('Mixage traité','Processed Mix'),mix)]:state.target==='selected-layers'?state.layers.filter(l=>state.selectedLayerIds.includes(l.id)):[activeLayer()]).filter(l=>l&&!l.locked);
    if(!layers.length)throw new Error(text('Sélectionnez un calque modifiable.','Select an editable layer.'));
    const outputs=[];
    for(const layer of layers){let channels=layer.channels;
      for(const step of state.chain.filter(s=>s.enabled)){
        const params={...step.params};
        if(step.moduleId==='bleed'){const ref=state.layers.find(l=>l.id===state.bleedReferenceId);if(!ref)throw new Error(text('Référence de repisse manquante.','Bleed reference missing.'));params.reference=ref.channels;}
        channels=await processor.run('process',channels,state.sampleRate,{moduleId:step.moduleId,params,selection:state.target==='selection'?{...state.selection,feather:state.feather}:null});
      }
      outputs.push({layer,channels});
    }
    if(!isCurrent())return;
    if(state.target==='project'){state.layers.forEach(l=>{l.mute=true;l.visible=false;});const layer={...outputs[0].layer,channels:outputs[0].channels};state.layers.push(layer);state.activeLayerId=layer.id;}
    else for(const output of outputs)output.layer.channels=output.channels;
    checkpoint(text('Chaîne appliquée','Chain applied'));await refreshAudio();
  });
}

async function editSelection(operation){
  requireSelection();const layer=activeLayer();if(!layer)return;
  if(['cut','delete'].includes(operation)&&layer.locked)throw new Error(text('Le calque est verrouillé.','Layer is locked.'));
  return busy(text('Édition de la sélection…','Editing selection…'),async()=>{
    const remainder=await processor.run('process',layer.channels,state.sampleRate,{moduleId:'gain',params:{gain:-96,feather:0},selection:{...state.selection,feather:state.feather}});
    const extracted=layer.channels.map((c,k)=>Float32Array.from(c,(v,i)=>v-remainder[k][i]));
    const a=Math.floor(state.selection.start*state.sampleRate),b=Math.ceil(state.selection.end*state.sampleRate);
    if(operation==='copy'||operation==='cut')clipboard={channels:extracted.map(c=>c.slice(a,b)),sampleRate:state.sampleRate};
    if(operation==='layer'){state.layers.push(freshLayer(layer.name+' · '+text('sélection','selection'),extracted,{mute:true}));checkpoint(text('Sélection copiée sur un calque','Selection copied to layer'));render();}
    if(operation==='cut'||operation==='delete'){layer.channels=remainder;checkpoint(text('Sélection retirée','Selection removed'));await refreshAudio();}
    status('Sélection traitée.','Selection edited.');
  });
}
function batchDialog(){showDialog(text('Traitement par lots','Batch Processing'),`<div class="dialog-form"><p>${text('La chaîne actuelle est appliquée à chaque fichier. Chaque résultat est exporté en WAV 32 bits flottants.','The current chain is applied to every file. Each result is exported as 32-bit float WAV.')}</p><input type="file" id="batch-input" multiple accept=".wav,.flac,.aif,.aiff,.mp3"><ul>${batchFiles.map(f=>`<li>${esc(f.name)}</li>`).join('')}</ul><button class="primary-button" data-action="run-batch" ${batchFiles.length?'':'disabled'}>${text('Traiter les fichiers','Process files')}</button></div>`);}
async function runBatch(){
  closeDialog();return busy(text('Traitement par lots…','Batch processing…'),async isCurrent=>{
    if(!state.chain.some(s=>s.enabled))throw new Error(text('Ajoutez un traitement à la chaîne.','Add a processing step to the chain.'));
    for(let i=0;i<batchFiles.length;i++){
      if(!isCurrent())return;const file=batchFiles[i];status(`${i+1}/${batchFiles.length} · ${file.name}`);
      const audio=await decodeAudio(await file.arrayBuffer(),await transport.getContext());validateAudio(audio);let channels=audio.channels;
      for(const step of state.chain.filter(s=>s.enabled))channels=await processor.run('process',channels,audio.sampleRate,{moduleId:step.moduleId,params:step.params});
      const wav=encodeWav(channels,audio.sampleRate),name=file.name.replace(/\.[^.]+$/,'')+'_restored.wav';
      if(isNative)await nativeCall('exportAudio',{wavBase64:toBase64(wav),name},600000);else download(wav,name,'audio/wav');
    }
    status('Traitement des lots terminé.','Batch processing complete.');
  });
}
function guideDialog(){showDialog(text('Guide de réparation','Repair Guide'),`<div class="dialog-form"><p>${text('Choisissez le problème que vous entendez. Les recommandations ajoutent des traitements réglables à la chaîne ; aucune analyse automatique n’est prétendue.','Choose the problem you hear. Recommendations add editable processing steps to the chain; no automatic diagnosis is claimed.')}</p>${[['hum','Ronflement 50/60 Hz','50/60 Hz hum'],['denoise','Bruit de fond','Background noise'],['click','Clics courts','Short clicks'],['dereverb','Réverbération','Reverberation'],['declip','Écrêtage','Clipping']].map(([value,fr,en])=>`<button data-action="guide-add" data-value="${value}">${text(fr,en)}</button>`).join('')}</div>`);}

async function capture(forceStop=false){
  if(forceStop||state.capturing){const audio=await transport.stopCapture();state.capturing=false;if(audio)await busy(text('Analyse de la capture…','Analyzing capture…'),()=>installAudio(audio,audio.name,'capture'));}
  else{await transport.stop();await transport.startCapture();state.capturing=true;state.sourceMode='capture';status('Capture en cours · recliquez pour terminer','Capturing · click again to finish');}render();
}

async function action(name,element){
  const value=element?.dataset.value??element?.value,layerId=element?.dataset.id||element?.dataset.layerId;
  if(state.busy&&!['cancel','cancel-processing','close-dialog','help','fullscreen'].includes(name)){toast(text('Attendez la fin du traitement ou annulez-le.','Wait for the operation to finish or cancel it.'));return;}
  switch(name){
    case 'open':return openAudio();case 'import-layer':return openAudio(null,true);case 'export':return exportDialog();
    case 'save-project':return saveProject();case 'open-project':if(isNative){const result=await nativeCall('openProject',{},600000);if(result?.json)return openProject(new File([result.json],result.name||'Project.lss',{type:'application/json'}));return;}$('file-input').accept='.lss';$('file-input').dataset.project='1';$('file-input').click();return;
    case 'demo':return busy(text('Création de l’audio de démonstration…','Creating demonstration audio…'),()=>installAudio(createDemo(), 'Dialogue_Restoration_Demo.wav','demo'));
    case 'new':case 'new-project':case 'close-project':await transport.stop();state.layers=[];state.groups=[];state.duration=0;state.projectName=text('Sans titre','Untitled');reference=[];mix=[];analysis=null;originalAnalysis=null;view.setAudio({channels:[],reference:[]});render();return;
    case 'workspace':state.workspace=value;render();saveSessionSoon();return;
    case 'view':state.view=value;render();saveSessionSoon();return;
    case 'fullscreen':return changeFullscreen();
    case 'tool':state.tool=value;render();return;
    case 'parameter':state.params[element.dataset.module||state.moduleId][element.dataset.param]=value;render();saveSessionSoon();return;
    case 'module':state.moduleId=element.dataset.id||value;state.workspace='restore';state.recent=[state.moduleId,...state.recent.filter(x=>x!==state.moduleId)].slice(0,8);render();return;
    case 'favorite':case 'toggle-favorite':{const key=element.dataset.id||value;state.favorites=state.favorites.includes(key)?state.favorites.filter(x=>x!==key):[...state.favorites,key];save('favorites',state.favorites);render();return;}
    case 'library-tab':state.libraryTab=value;render();return;
    case 'filter':state.filter=value;render();return;
    case 'play':return play();case 'play-selection':return play(true);case 'stop':await transport.stop();render();return;
    case 'rewind':await transport.seek(0);state.position=0;view.draw();return;
    case 'loop':state.loop=!state.loop;render();return;
    case 'capture':return capture();case 'apply':return applyModule(false);case 'preview':return applyModule(true);case 'separate':return separate();
    case 'compare':state.workspace='compare';render();return;
    case 'comparison-snapshot':state.comparison.snapshot=value;state.audition=value==='original'?'original':'normal';previewAudio=null;await transport.stop();render();return;
    case 'snapshot':state.comparison.snapshot=value==='a'?'original':'processed';state.audition=value==='a'?'original':'normal';await transport.stop();render();return;
    case 'copy-a-b':{const layer=activeLayer();if(layer&&!layer.locked){layer.channels=reference.map(c=>c.slice());checkpoint(text('Copie de l’original','Copy original'));await refreshAudio();}return;}
    case 'bypass':{const bypass=!state.bypass;await transport.output(state.outputGain,bypass);state.bypass=bypass;status(bypass?'Bypass actif · écoute de l’original':'Traitements réactivés',bypass?'Bypass active · original audio':'Processing enabled');render();saveSessionSoon();return;}
    case 'undo':return undo(-1);case 'redo':return undo(1);
    case 'language':state.language=value==='en'?'en':'fr';save('language',state.language);render();return;
    case 'settings':return settingsDialog();case 'help':showDialog('Liberty Spectral Studio',`<div class="dialog-form"><h3>${text('Édition audio réelle','Real audio editing')}</h3><p>${text('1. Importez un fichier. 2. Délimitez la zone. 3. Choisissez un module et ses réglages. 4. Écoutez l’aperçu. 5. Appliquez puis exportez.','1. Import a file. 2. Select a region. 3. Choose a module and settings. 4. Preview. 5. Apply and export.')}</p><p>Space : ${text('lecture','play')} · Ctrl/Cmd+Z : ${text('annuler','undo')} · Ctrl/Cmd+O : ${text('ouvrir','open')} · Ctrl/Cmd+S : ${text('projet','project')}</p><p>${text('L’audio de démonstration est synthétique. Tous les traitements activés modifient réellement ses échantillons.','Demonstration audio is synthetic. All enabled processing actually modifies samples.')}</p></div>`);return;
    case 'history':return historyDialog();case 'markers':return markersDialog();case 'presets':return presetsDialog();case 'chain':return chainDialog();case 'batch':return batchDialog();case 'guide':return guideDialog();
    case 'history-go':{const n=Number(value);closeDialog();return undo(n-historyPosition);}
    case 'add-marker':state.markers.push({time:state.position,label:text('Repère','Marker')+' '+(state.markers.length+1)});checkpoint(text('Repère ajouté','Marker added'));markersDialog();render();return;
    case 'marker-go':await transport.seek(state.markers[Number(value)].time);closeDialog();view.draw();return;
    case 'marker-delete':state.markers.splice(Number(value),1);checkpoint(text('Repère supprimé','Marker removed'));markersDialog();render();return;
    case 'save-preset':{if(!$('preset-name'))return presetsDialog();const name=$('preset-name').value.trim();if(!name)return;state.presets.push({id:id(),name,moduleId:state.moduleId,params:copy(state.params[state.moduleId]),user:true,factory:false});save('presets',state.presets.slice(factoryPresets.length));presetsDialog();render();return;}
    case 'load-preset':{const p=element.dataset.id?state.presets.find(p=>p.id===element.dataset.id):state.presets[Number(value)];if(p){state.moduleId=p.moduleId;state.params[p.moduleId]={...defaults()[p.moduleId],...p.params};state.workspace='restore';closeDialog();render();}return;}
    case 'delete-preset':{const index=element.dataset.id?state.presets.findIndex(p=>p.id===element.dataset.id):Number(value);if(index>=factoryPresets.length)state.presets.splice(index,1);save('presets',state.presets.slice(factoryPresets.length));if($('app-dialog').open)presetsDialog();render();return;}
    case 'add-chain':case 'chain-add':state.chain.push({id:id(),moduleId:state.moduleId,params:copy(state.params[state.moduleId]),enabled:true});checkpoint(text('Module ajouté à la chaîne','Module added to chain'));chainDialog();render();return;
    case 'chain-select':{const step=state.chain[Number(value)];state.moduleId=step.moduleId;state.params[step.moduleId]=copy(step.params);state.editingChainId=step.id;closeDialog();render();return;}
    case 'select-chain':{const step=state.chain.find(s=>s.id===element.dataset.id);if(step){state.moduleId=step.moduleId;state.params[step.moduleId]=copy(step.params);state.editingChainId=step.id;state.workspace='restore';render();}return;}
    case 'remove-chain':state.chain=state.chain.filter(s=>s.id!==element.dataset.id);render();return;
    case 'save-chain':download(serialize({format:'LibertySpectralChain',version:1,chain:state.chain}),'Liberty-Chain.json','application/json');return;
    case 'chain-remove':state.chain.splice(Number(value),1);chainDialog();render();return;
    case 'chain-up':case 'chain-down':{const a=Number(value),b=a+(name==='chain-up'?-1:1);if(b>=0&&b<state.chain.length)[state.chain[a],state.chain[b]]=[state.chain[b],state.chain[a]];chainDialog();render();return;}
    case 'apply-chain':return applyChain();case 'run-batch':return runBatch();
    case 'guide-add':state.chain.push({id:id(),moduleId:value,params:copy(state.params[value]),enabled:true});toast(text('Ajouté à la chaîne','Added to chain'));render();return;
    case 'select-layer':state.activeLayerId=layerId;state.selectedLayerIds=[layerId];if(state.layerView==='selected')await refreshAudio();render();return;
    case 'toggle-layer-visible':case 'toggle-layer-mute':case 'toggle-layer-solo':case 'toggle-layer-lock':{
      const layer=state.layers.find(l=>l.id===layerId);if(!layer)return;const key={'toggle-layer-visible':'visible','toggle-layer-mute':'mute','toggle-layer-solo':'solo','toggle-layer-lock':'locked'}[name];if(key==='locked'&&layer.reference){toast(text('Dupliquez la référence originale pour la modifier.','Duplicate the original reference to edit it.'));return;}layer[key]=!layer[key];checkpoint(text('État du calque','Layer state'));if(['mute','solo','visible'].includes(key)){await transport.stop();await refreshAudio();}render();return;
    }
    case 'add-layer':{const layer=freshLayer(text('Nouveau calque','New Layer'),Array.from({length:state.channelCount},()=>new Float32Array(Math.round(state.duration*state.sampleRate))));state.layers.push(layer);state.activeLayerId=layer.id;checkpoint(text('Calque ajouté','Layer added'));render();return;}
    case 'add-layer-group':showDialog(text('Nouveau groupe','New Group'),`<form id="layer-group-form" class="dialog-form"><label>${text('Nom','Name')}<input name="name" value="${text('Groupe','Group')} ${state.groups.length+1}" required></label><label><input type="checkbox" name="include" checked>${text('Inclure le calque actif','Include active layer')}</label><button class="primary-button" type="submit">${text('Créer','Create')}</button></form>`);return;
    case 'toggle-layer-group':{const group=state.groups.find(g=>g.id===layerId);if(group)group.collapsed=!group.collapsed;render();return;}
    case 'duplicate-layer':{const layer=activeLayer();if(!layer)return;const cloned={...layer,id:id(),name:layer.name+' '+text('copie','copy'),locked:false,mute:true,reference:false};state.layers.push(cloned);state.activeLayerId=cloned.id;checkpoint(text('Calque dupliqué','Layer duplicated'));render();return;}
    case 'delete-layer':{const layer=activeLayer();if(!layer||layer.locked)return;state.layers=state.layers.filter(l=>l.id!==layer.id);state.activeLayerId=state.layers.find(l=>!l.locked)?.id;checkpoint(text('Calque supprimé','Layer deleted'));await refreshAudio();render();return;}
    case 'rename-layer':{const layer=activeLayer();showDialog(text('Renommer le calque','Rename Layer'),`<form id="rename-layer-form"><input name="name" value="${esc(layer?.name)}" required><button type="submit">OK</button></form>`);return;}
    case 'layer-options':state.activeLayerId=layerId;showDialog(text('Options du calque','Layer Options'),`<div class="dialog-form"><button data-action="rename-layer">${text('Renommer','Rename')}</button><button data-action="duplicate-layer">${text('Dupliquer','Duplicate')}</button><button data-action="copy-selection-layer">${text('Copier la sélection sur un calque','Copy selection to layer')}</button><button data-action="import-layer">${text('Importer une référence','Import reference')}</button><button data-action="delete-layer">${text('Supprimer','Delete')}</button></div>`);render();return;
    case 'merge-layers':{state.layers.forEach(l=>{l.mute=true;l.visible=false;});const layer=freshLayer(text('Mixage fusionné','Merged Mix'),mix.map(c=>c.slice()));state.layers.push(layer);state.activeLayerId=layer.id;checkpoint(text('Calques fusionnés','Layers merged'));await refreshAudio();return;}
    case 'selection-mode':state.selectionMode=value;render();return;
    case 'select-all':state.selection={start:0,end:state.duration,low:20,high:state.sampleRate/2};render();return;
    case 'clear-selection':state.selection={start:state.position,end:state.position,low:20,high:state.sampleRate/2};render();return;
    case 'invert-selection':{const selection=copy(state.selection);state.selection={start:0,end:state.duration,low:20,high:state.sampleRate/2,regions:[{start:0,end:state.duration,low:20,high:state.sampleRate/2,operation:'add'},{...selection,operation:'subtract'}]};render();return;}
    case 'copy':case 'cut':case 'delete-selection':return editSelection(name==='delete-selection'?'delete':name);
    case 'paste':{const layer=activeLayer();if(!clipboard||!layer||layer.locked)return;const source=clipboard.sampleRate===state.sampleRate?clipboard.channels:resample(clipboard.channels,clipboard.sampleRate,state.sampleRate),at=Math.floor(state.position*state.sampleRate);layer.channels=layer.channels.map((c,k)=>{const out=c.slice(),samples=source[Math.min(k,source.length-1)];out.set(samples.subarray(0,Math.max(0,out.length-at)),at);return out;});checkpoint(text('Audio collé','Audio pasted'));await refreshAudio();return;}
    case 'copy-selection-layer':return editSelection('layer');
    case 'zoom-in':zoom(1.7);return;case 'zoom-out':zoom(1/1.7);return;case 'fit-selection':fitSelection();return;
    case 'fit':state.zoom={start:0,end:state.duration,low:20,high:state.sampleRate/2};view.draw();return;
    case 'frequency-zoom-in':state.zoom.low=Math.min(state.zoom.high/2,state.zoom.low*1.5);state.zoom.high=Math.max(state.zoom.low*2,state.zoom.high/1.25);view.draw();return;
    case 'frequency-zoom-out':state.zoom.low=Math.max(20,state.zoom.low/1.5);state.zoom.high=Math.min(state.sampleRate/2,state.zoom.high*1.25);view.draw();return;
    case 'toggle-time-grid':state.timeGrid=!state.timeGrid;view.draw();return;case 'toggle-frequency-grid':state.frequencyGrid=!state.frequencyGrid;view.draw();return;
    case 'learn-profile':requireSelection();return busy(text('Apprentissage du profil…','Learning noise profile…'),async()=>{const profile=await processor.run('learn',activeLayer().channels,state.sampleRate,{selection:state.selection,options:{fftSize:2048}});state.params.denoise.noiseProfile=copy(profile);state.params.denoise.mode='learned';render();status('Profil de bruit appris sur la sélection.','Noise profile learned from selection.');});
    case 'reset-module':case 'reset-parameters':state.params[state.moduleId]=defaults()[state.moduleId];render();return;
    case 'reset-layout':state.workspace='restore';state.view='combined';document.documentElement.style.removeProperty('--ui-scale');document.body.style.removeProperty('zoom');document.body.classList.remove('library-collapsed','inspector-collapsed');closeDialog();render();return;
    case 'cancel':case 'cancel-processing':processingToken++;processor.cancel();state.busy=null;status('Traitement annulé.','Processing cancelled.');render();return;
    case 'reset-peaks':$('meter-left').style.width='0%';$('meter-right').style.width='0%';return;
    case 'close-dialog':closeDialog();return;
    default:if(name)toast(text('Cette commande sera disponible dans une prochaine version : ','This command is not implemented yet: ')+name);
  }
}

function selectionFromFields(){
  const start=Math.max(0,Math.min(state.duration,parseTime($('selection-start').value))),end=Math.max(start,Math.min(state.duration,parseTime($('selection-end').value)));
  const low=Math.max(20,Math.min(state.sampleRate/2,Number($('selection-low').value))),high=Math.max(low,Math.min(state.sampleRate/2,Number($('selection-high').value)));
  if([start,end,low,high].every(Number.isFinite)){state.selection={start,end,low,high};render();}
}
async function changeControl(el){
  if(el.dataset.param){
    const key=el.dataset.param,moduleId=el.dataset.module||state.moduleId,control=catalog.find(m=>m.id===moduleId)?.controls.find(c=>c.key===key);
    let value=el.type==='checkbox'?el.checked:el.value;if(control?.type==='range'||el.type==='number')value=Math.max(control?.min??-Infinity,Math.min(control?.max??Infinity,Number(value)));
    state.params[moduleId][key]=value;
    if(state.editingChainId){const step=state.chain.find(s=>s.id===state.editingChainId);if(step&&step.moduleId===moduleId)step.params=copy(state.params[moduleId]);}
    saveSessionSoon();return;
  }
  if(el.dataset.layerParam){
    const layer=state.layers.find(l=>l.id===(el.dataset.id||state.activeLayerId));if(!layer)return;
    layer[el.dataset.layerParam]=el.type==='checkbox'?el.checked:el.type==='number'||el.type==='range'?Number(el.value):el.value;
    checkpoint(text('Propriété du calque','Layer property'));await transport.stop();await refreshAudio();return;
  }
  if(el.dataset.separationParam){
    const key=el.dataset.separationParam;
    if(key==='target'||key==='targets'){const value=el.value;state.separation.targets=el.checked?[...new Set([...state.separation.targets,value])]:state.separation.targets.filter(x=>x!==value);}
    else state.separation[key]=el.type==='checkbox'?el.checked:el.type==='number'||el.type==='range'?Number(el.value):el.value;
    if(key==='mode'){
      state.separation.mode=el.value==='dialogue'?'dialogue':'components';
      state.separation.targets=state.separation.mode==='components'?['tonal','transient','noise']:['primaryVoice'];
    }render();return;
  }
  if(el.dataset.separationTarget){const key=el.dataset.separationTarget;state.separation.targets=el.checked?[...new Set([...state.separation.targets,key])]:state.separation.targets.filter(x=>x!==key);render();return;}
  if(el.dataset.chainEnable!==undefined){state.chain[Number(el.dataset.chainEnable)].enabled=el.checked;return;}
  if(el.dataset.chainEnabled){const step=state.chain.find(s=>s.id===el.dataset.chainEnabled);if(step)step.enabled=el.checked;return;}
  if(el.id?.startsWith('selection-')&&el.id!=='selection-feather'){selectionFromFields();return;}
  const key=el.dataset.control;
  switch(key){
    case 'search':state.search=el.value;renderUI(state,catalog);break;
    case 'source-mode':if(el.value==='file')await openAudio();else if(el.value==='capture')await capture();else await action('demo',el);break;
    case 'layout':state.workspace=el.value;render();break;
    case 'target':state.target=el.value;break;
    case 'module-preset':{const p=state.presets.find(p=>p.id===el.value);state.params[state.moduleId]=p?{...defaults()[state.moduleId],...p.params}:defaults()[state.moduleId];render();break;}
    case 'audition':state.audition=el.value;await transport.stop();break;
    case 'output-gain':state.outputGain=Math.max(-60,Math.min(24,Number(el.value)));await transport.output(state.outputGain,state.bypass);break;
    case 'feather':state.feather=Math.max(0,Number(el.value));break;
    case 'blend':state.blend=Number(el.value);view.draw();break;
    case 'layer-view':state.layerView=el.value;await refreshAudio();break;
    case 'comparison-layout':state.comparison.layout=el.value;state.comparison.difference=el.value==='difference';if(el.value==='difference')await refreshDifference();view.draw();break;
    case 'comparison-linked':state.comparison.linked=el.checked;view.syncComparisonZooms(true);view.draw();break;
    case 'comparison-level-matched':state.comparison.levelMatched=el.checked;break;
    case 'comparison-difference':state.comparison.difference=el.checked;break;
    case 'comparison-selection':if(el.checked)await play(true);break;
    case 'language':state.language=el.value;save('language',state.language);render();break;
    case 'ui-scale':document.documentElement.style.setProperty('--ui-scale',Number(el.value)/100);document.body.style.zoom=Number(el.value)/100;view.draw();break;
    case 'reduced-motion':document.body.classList.toggle('reduced-motion',el.checked);save('reduced-motion',el.checked);break;
    case 'bleed-reference':state.bleedReferenceId=el.value;break;
  }
}
document.addEventListener('click',e=>{
  const element=e.target.closest('[data-action]');if(!element||element.disabled||['SELECT','INPUT'].includes(element.tagName))return;
  const name=element.dataset.action;if(['toggle-library','toggle-inspector','inspector-tab','close-menu','toggle-menu','collapse-category','close-dialog','drawer-close'].includes(name))return;
  action(name,element).catch(reportError);
});
document.addEventListener('change',e=>{
  if(e.target.id==='file-input'){
    const el=e.target,file=el.files[0];if(!file)return;
    const project=el.dataset.project==='1'||file.name.endsWith('.lss'),asLayer=el.dataset.asLayer==='1';delete el.dataset.project;delete el.dataset.asLayer;el.value='';
    (project?openProject(file):openAudio(file,asLayer)).catch(reportError);return;
  }
  if(e.target.id==='batch-input'){batchFiles=[...e.target.files];batchDialog();return;}
  changeControl(e.target).then(()=>{if(e.target.dataset.param){checkpoint(text('Réglage du module','Module setting'));renderUI(state,catalog);}}).catch(reportError);
});
document.addEventListener('input',e=>{
  if(e.target.dataset.control==='search'){state.search=e.target.value;renderUI(state,catalog);}
  if(e.target.dataset.param){changeControl(e.target).catch(reportError);const value=e.target.closest('.parameter-row,.control-row,.inspector-control')?.querySelector('output');if(value)value.textContent=e.target.value;}
});
document.addEventListener('submit',e=>{
  if(e.target.id==='export-form'){e.preventDefault();doExport(e.target).catch(reportError);}
  if(e.target.id==='rename-layer-form'){e.preventDefault();const layer=activeLayer();if(layer){layer.name=String(new FormData(e.target).get('name')).slice(0,100);checkpoint(text('Calque renommé','Layer renamed'));}closeDialog();render();}
  if(e.target.id==='layer-group-form'){e.preventDefault();const data=new FormData(e.target),group={id:id(),name:String(data.get('name')).slice(0,100),collapsed:false};state.groups.push(group);if(data.get('include')&&activeLayer())activeLayer().group=group.id;checkpoint(text('Groupe créé','Group created'));closeDialog();render();}
});
document.addEventListener('keydown',e=>{
  if(isNative&&state.standalone&&!e.defaultPrevented&&!$('app-dialog')?.open){
    if(e.key==='F11'||e.metaKey&&e.ctrlKey&&e.key.toLowerCase()==='f'){e.preventDefault();if(!e.repeat)changeFullscreen().catch(reportError);return;}
    if(e.key==='Escape'&&state.fullscreen){e.preventDefault();changeFullscreen(false).catch(reportError);return;}
  }
  if(e.target.closest('input,textarea,select,[contenteditable=true]'))return;
  if(e.code==='Space'){e.preventDefault();play().catch(reportError);return;}
  if(e.metaKey||e.ctrlKey){const k=e.key.toLowerCase();if(['o','s','e','z','y','a'].includes(k))e.preventDefault();
    if(k==='o')openAudio().catch(reportError);if(k==='s')saveProject().catch(reportError);if(k==='e')exportDialog();
    if(k==='z')undo(e.shiftKey?1:-1).catch(reportError);if(k==='y')undo(1).catch(reportError);if(k==='a')action('select-all',null);return;
  }
  const keys={v:'pointer',r:'rectangle',b:'brush',l:'lasso',t:'time',f:'frequency',h:'harmonic',g:'hand',e:'energy',d:'eraser',j:'repair',z:'zoom'};if(keys[e.key.toLowerCase()]){state.tool=keys[e.key.toLowerCase()];render();}
});
document.addEventListener('liberty-reorder',e=>{
  const {kind,id:draggedId,beforeId}=e.detail,list=kind==='layers'?state.layers:state.chain;
  const at=list.findIndex(item=>item.id===draggedId);if(at<0)return;const [item]=list.splice(at,1),before=list.findIndex(item=>item.id===beforeId);list.splice(before<0?list.length:before,0,item);checkpoint(text('Ordre modifié','Order changed'));render();
});
const drop=$('main-canvas-wrap');drop.addEventListener('dragover',e=>{e.preventDefault();drop.classList.add('drag-over');});drop.addEventListener('dragleave',()=>drop.classList.remove('drag-over'));drop.addEventListener('drop',e=>{e.preventDefault();drop.classList.remove('drag-over');const file=e.dataTransfer.files[0];if(file)(file.name.endsWith('.lss')?openProject(file):openAudio(file)).catch(reportError);});

window.liberty={state,catalog,processor,transport,applyModule,separate,openAudio,installAudio,refreshAudio,undo,encodeWav,decodeWav,getMix:()=>mix,getReference:()=>reference,getAnalysis:()=>analysis,action};

async function initialize(){
  try{
    if(isNative){
      const native=await nativeCall('getState');state.standalone=Boolean(native.standalone);state.fullscreen=Boolean(native.fullscreen);state.fullscreenTransition=Boolean(native.fullscreenTransition);render();
      if(native.hasStoredAudio){
        const restored=await nativeCall('restoreAudio');if(restored?.wavBase64){await installAudio(decodeWav(fromBase64(restored.wavBase64)),restored.name||'Session.wav','file',restored.referenceWavBase64?decodeWav(fromBase64(restored.referenceWavBase64)):null);if(native.uiState){const ui=typeof native.uiState==='string'?JSON.parse(native.uiState):native.uiState;state.params={...defaults(),...ui.params};for(const k of ['language','workspace','view','moduleId','selection','zoom','projectName','markers','chain','outputGain'])if(ui[k]!==undefined)state[k]=ui[k];}state.outputGain=Number(native.outputDb)||0;state.bypass=Boolean(native.bypass);await transport.output(state.outputGain,state.bypass);render();return;}
      }
    }
    await busy(text('Analyse de l’audio de démonstration…','Analyzing demonstration audio…'),()=>installAudio(createDemo(),'Dialogue_Restoration_Demo.wav','demo'));
  }catch(error){reportError(error);state.busy=null;render();}
}
initialize();
