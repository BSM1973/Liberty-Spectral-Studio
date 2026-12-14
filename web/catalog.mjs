const label=(fr,en)=>({fr,en});
const slider=(key,fr,en,min,max,step,value,unit='')=>({key,label:label(fr,en),type:'range',min,max,step,value,unit});
const toggle=(key,fr,en,value=false)=>({key,label:label(fr,en),type:'checkbox',value});
const select=(key,fr,en,value,items)=>({key,label:label(fr,en),type:'select',value,options:items.map(([value,fr,en])=>({value,label:label(fr,en||fr)}))});
const strength=()=>slider('strength','Intensité','Strength',0,100,1,65,'%');
const reduce=(value=12)=>slider('reduction','Réduction','Reduction',0,48,0.5,value,'dB');
const sensitivity=()=>slider('sensitivity','Sensibilité','Sensitivity',0,100,1,65,'%');
const preserve=()=>slider('preserve','Préserver les transitoires','Preserve transients',0,100,1,70,'%');
const mod=(id,fr,en,category,frDescription,enDescription,controls,algorithm)=>({id,name:label(fr,en),category,description:label(frDescription,enDescription),controls,algorithm});
export const categories={
  spectral:label('RÉPARATION SPECTRALE','SPECTRAL REPAIR'),noise:label('BRUIT ET INTERFÉRENCES','NOISE & INTERFERENCE'),
  voice:label('VOIX ET DIALOGUE','VOICE & DIALOGUE'),level:label('NIVEAU ET TIMBRE','LEVEL & TONE'),utilities:label('UTILITAIRES','UTILITIES')
};
export const catalog=[
  mod('repair','Réparation spectrale','Spectral Repair','spectral','Atténuez ou reconstruisez les événements isolés.','Attenuate or reconstruct isolated events.',[
    select('mode','Mode','Mode','attenuate',[['attenuate','Atténuer','Attenuate'],['replace','Remplacer','Replace'],['interpolate','Interpoler','Interpolate']]),strength(),
    select('direction','Direction','Direction','combined',[['combined','Combinée','Combined'],['time','Temps','Time'],['frequency','Fréquence','Frequency']]),
    slider('context','Région environnante','Surrounding region',10,500,5,120,'ms'),slider('feather','Contour progressif','Feather',0,100,1,8,'ms')
  ],'STFT spectral attenuation or interpolation from surrounding frames.'),
  mod('ambience',"Réparation d’ambiance",'Ambience Repair','spectral','Raccordez une zone avec le contexte sonore.','Blend a region with surrounding audio.',[strength(),slider('context','Contexte','Context',20,1000,10,200,'ms'),slider('feather','Transition','Transition',0,100,1,15,'ms')],'Spectral context interpolation; no generative ambience model.'),
  mod('harmonic','Reconstruction harmonique','Harmonic Reconstruction','spectral','Lissez les partiels dans la zone sélectionnée.','Smooth partials within the selected region.',[strength(),slider('smoothing','Lissage','Smoothing',0,100,1,40,'%')],'Local harmonic spectral smoothing; no bandwidth hallucination.'),
  mod('denoise','Débruitage spectral','Spectral Denoise','noise','Réduisez le bruit de fond avec un masque spectral.','Reduce background noise using a spectral mask.',[
    select('mode','Profil','Profile','adaptive',[['adaptive','Adaptatif','Adaptive'],['learned','Profil estimé','Estimated profile']]),
    slider('threshold','Seuil','Threshold',-100,-5,1,-50,'dBFS'),reduce(12),slider('smoothing','Lissage','Smoothing',0,100,1,40,'%'),preserve()
  ],'Spectral noise estimation and soft attenuation; profile is estimated from source frames.'),
  mod('hum','Suppression du ronflement','Hum Removal','noise','Ciblez le ronflement secteur et ses harmoniques.','Target mains hum and its harmonics.',[
    slider('frequency','Fondamentale','Fundamental',20,1000,1,50,'Hz'),slider('harmonics','Harmoniques','Harmonics',1,16,1,6),slider('q','Sélectivité Q','Q',5,100,1,35),reduce(24)
  ],'Cascaded notch filters at the fundamental and harmonic frequencies.'),
  mod('click','Suppression des clics','Click Removal','noise','Isolez les défauts impulsionnels courts.','Repair short impulsive defects.',[sensitivity(),slider('width','Largeur maximale','Maximum width',0.1,10,0.1,3,'ms'),strength()],'Impulse detection with interpolation from neighboring samples.'),
  mod('crackle','Réduction des crépitements','Crackle Reduction','noise','Réduisez les micro-impulsions répétées.','Reduce repeated small impulses.',[sensitivity(),strength()],'Median impulse filtering with controlled wet/dry strength.'),
  mod('declip',"Restauration de l’écrêtage",'Clipping Restoration','noise','Reconstruisez les portions de crêtes écrêtées.','Reconstruct clipped peak runs.',[slider('threshold','Seuil d’écrêtage','Clipping threshold',-24,-0.01,0.1,-1,'dBFS'),strength()],'Clipped-run interpolation. Lost information cannot be recovered exactly.'),
  mod('wind','Réduction du vent','Wind Reduction','noise','Atténuez les rafales dans les basses fréquences.','Attenuate low-frequency wind.',[slider('cutoff','Coupure','Cutoff',20,500,1,100,'Hz'),slider('reduction','Intensité','Strength',0,100,1,80,'%')],'High-pass filtering blended with the original signal.'),
  mod('rustle','Réduction des frottements','Rustle Reduction','noise','Atténuez les événements de frottement rapides.','Attenuate abrupt rustle events.',[sensitivity(),reduce(8)],'Transient attenuation; no learned rustle classifier.'),
  mod('bleed','Réduction de repisse','Bleed Reduction','noise','Utilisez une référence audio pour réduire la repisse.','Use a reference recording to reduce bleed.',[reduce(12),slider('strength','Quantité','Amount',0,100,1,65,'%')],'Reference-dependent subtraction. Requires an imported reference layer.'),
  mod('voice','Nettoyage de voix','Voice Cleanup','voice','Nettoyez la bande utile et le bruit résiduel.','Clean the useful voice band and residual noise.',[slider('low','Coupe-bas','Low cut',20,500,1,80,'Hz'),slider('high','Coupe-haut','High cut',3000,20000,100,12000,'Hz'),reduce(8),preserve()],'Band filtering and spectral noise reduction; not neural speaker separation.'),
  mod('dialogue','Isolation du dialogue','Dialogue Isolation','voice','Renforcez la bande du dialogue dans le signal.','Focus the dialogue band within the signal.',[slider('low','Limite basse','Low boundary',20,500,1,80,'Hz'),slider('high','Limite haute','High boundary',2000,20000,100,10000,'Hz'),reduce(10),preserve()],'Classical band filtering and noise suppression, not semantic voice extraction.'),
  mod('dereverb','Réduction de réverbération','Reverb Reduction','voice','Réduisez les queues spectrales de réverbération.','Reduce spectral reverberation tails.',[slider('reduction','Réduction','Reduction',0,100,1,40,'%'),slider('tail','Durée de queue','Tail',30,1500,10,250,'ms'),preserve()],'Spectral decay suppression; room impulse response is not inferred.'),
  mod('mouthclick','Clics de bouche','Mouth Click Removal','voice','Réduisez les petits clics de bouche.','Reduce short mouth clicks.',[sensitivity(),slider('width','Largeur maximale','Maximum width',0.1,10,0.1,2,'ms'),strength()],'Short impulse detection and interpolation.'),
  mod('plosive','Réduction des plosives','Plosive Reduction','voice','Contrôlez les impulsions dans le grave.','Control low-frequency impulses.',[slider('cutoff','Fréquence','Frequency',30,400,1,150,'Hz'),sensitivity(),reduce(12)],'Low-frequency burst attenuation.'),
  mod('breath','Contrôle des respirations','Breath Control','voice','Atténuez les passages sous le seuil choisi.','Attenuate passages below the selected threshold.',[slider('threshold','Seuil','Threshold',-70,-10,1,-35,'dBFS'),reduce(8),slider('transition','Transition','Transition',5,200,1,30,'ms')],'Envelope-based quiet-region attenuation, not a breath recognition model.'),
  mod('deess','De-Esser','De-Esser','voice','Contrôlez les sifflantes dans la bande haute.','Control high-band sibilance.',[slider('frequency','Fréquence de détection','Detection frequency',2000,16000,100,6000,'Hz'),slider('threshold','Seuil','Threshold',-60,-5,1,-30,'dBFS'),reduce(6)],'Dynamic high-band attenuation.'),
  mod('eq','Égaliseur paramétrique','Parametric EQ','level','Ajustez les quatre bandes de fréquences.','Adjust four frequency bands.',[
    slider('lowFreq','Fréquence grave','Low frequency',30,600,1,100,'Hz'),slider('lowGain','Gain grave','Low gain',-18,18,0.5,0,'dB'),
    slider('midFreq','Fréquence bas médium','Low-mid frequency',200,6000,10,1000,'Hz'),slider('midGain','Gain bas médium','Low-mid gain',-18,18,0.5,0,'dB'),
    slider('highMidFreq','Fréquence haut médium','High-mid frequency',600,12000,10,3500,'Hz'),slider('highMidGain','Gain haut médium','High-mid gain',-18,18,0.5,0,'dB'),
    slider('highFreq','Fréquence aiguë','High frequency',2000,18000,100,8000,'Hz'),slider('highGain','Gain aigu','High gain',-18,18,0.5,0,'dB'),slider('q','Q','Q',0.2,12,0.1,0.707)
  ],'Low and high shelving bands plus two parametric midrange biquad bands.'),
  mod('gain','Gain','Gain','level','Ajustez le niveau et la polarité.','Adjust level and polarity.',[slider('gain','Gain','Gain',-48,24,0.1,0,'dB'),toggle('polarity','Inverser la polarité','Invert polarity')],'Linear gain and polarity inversion.'),
  mod('normalize','Normalisation','Normalize','level','Ajustez la crête au niveau cible.','Adjust peak amplitude to the target.',[slider('target','Crête cible','Target peak',-24,0,0.1,-1,'dBFS')],'Linked-channel sample-peak normalization.'),
  mod('loudness','Niveau moyen RMS','RMS Level','level','Ajustez le niveau RMS avec une limite de crête.','Adjust RMS level with a peak ceiling.',[slider('target','RMS cible','Target RMS',-40,-6,0.5,-20,'dBFS'),slider('ceiling','Limite de crête','Peak ceiling',-12,0,0.1,-1,'dBFS')],'RMS gain adjustment, not BS.1770 LUFS or true-peak measurement.'),
  mod('fade','Fondus','Fades','utilities','Créez des entrées et sorties progressives.','Create gradual entrances and exits.',[
    slider('fadeIn','Fondu d’entrée','Fade in',0,5000,5,20,'ms'),slider('fadeOut','Fondu de sortie','Fade out',0,5000,5,20,'ms'),
    select('curve','Courbe','Curve','equal-power',[['equal-power','Puissance égale','Equal power'],['linear','Linéaire','Linear']])
  ],'Time-domain gain envelopes.'),
  mod('silence','Gestion du silence','Silence Management','utilities','Fermez le bruit sous le seuil sélectionné.','Gate audio below the selected threshold.',[slider('threshold','Seuil','Threshold',-100,-10,1,-55,'dBFS'),slider('attack','Attaque','Attack',1,100,1,5,'ms'),slider('release','Relâchement','Release',5,500,5,60,'ms')],'Noise gate; timing and project alignment are preserved.'),
  mod('channels','Outils de canaux','Channel Tools','utilities','Gérez les canaux et la polarité.','Manage channels and polarity.',[
    select('mode','Routage','Routing','stereo',[['stereo','Stéréo','Stereo'],['mono','Mono','Mono'],['swap','Échanger G/D','Swap L/R'],['left','Gauche','Left'],['right','Droite','Right']]),toggle('polarity','Inverser la polarité','Invert polarity')
  ],'Channel matrix and polarity inversion.'),
  mod('dc','Décalage continu','DC Offset','utilities','Supprimez la composante continue du signal.','Remove the DC component.',[],'Subtracts channel mean within the processing range.')
];
export const defaults=()=>Object.fromEntries(catalog.map(m=>[m.id,Object.fromEntries(m.controls.map(c=>[c.key,c.value]))]));
export const factoryPresets=[
  {name:'Dialogue naturel',moduleId:'voice',params:{low:70,high:14000,reduction:5,preserve:85}},
  {name:'Podcast',moduleId:'voice',params:{low:85,high:12000,reduction:10,preserve:80}},
  {name:'Ronflement 50 Hz',moduleId:'hum',params:{frequency:50,harmonics:6,q:45,reduction:30}},
  {name:'Ronflement 60 Hz',moduleId:'hum',params:{frequency:60,harmonics:6,q:45,reduction:30}},
  {name:'Clics de vinyle',moduleId:'click',params:{sensitivity:75,width:3,strength:100}},
  {name:'Réparation douce',moduleId:'repair',params:{mode:'attenuate',strength:35,context:120,feather:12,direction:'combined'}},
  {name:'Réverbération légère',moduleId:'dereverb',params:{reduction:25,tail:180,preserve:85}}
];
