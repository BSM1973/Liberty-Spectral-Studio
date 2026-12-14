import { icon, logo } from './icons.mjs';

const messages = {
  fr: {
    projectSource: 'PROJET SOURCE', demoSession: 'Audio démo', fileSession: 'Fichier audio', captureSession: 'Capture audio', source: 'Source', demo: 'Démo', file: 'Fichier', capture: 'Capture', layout: 'Disposition',
    editLayout: 'Édition spectrale', restoreLayout: 'Restauration de dialogue', separateLayout: 'Séparation musicale', compareLayout: 'Comparaison détaillée',
    undo: 'Annuler', redo: 'Rétablir', bypass: 'Contourner les traitements', settings: 'Préférences', help: 'Aide et raccourcis', snapshotA: 'État A', snapshotB: 'État B',
    fileMenu: 'Fichier', editMenu: 'Édition', viewMenu: 'Affichage', selectionMenu: 'Sélection', layersMenu: 'Calques', processingMenu: 'Traitement', helpMenu: 'Aide',
    tagline: 'Édition spectrale · Restauration audio · Séparation de sources', openAudio: 'Ouvrir un fichier audio…', newProject: 'Nouveau projet', openDemo: 'Ouvrir l’audio de démonstration', exportAudio: 'Exporter l’audio…', saveProject: 'Enregistrer le projet…', openProject: 'Ouvrir un projet…',
    cut: 'Couper', copy: 'Copier', paste: 'Coller', deleteSelection: 'Effacer la sélection', selectAll: 'Tout sélectionner', clearSelection: 'Désélectionner', invertSelection: 'Inverser la sélection',
    toggleBrowser: 'Afficher / masquer le navigateur', toggleInspector: 'Afficher / masquer l’inspecteur', resetLayout: 'Réinitialiser la disposition', duplicateLayer: 'Dupliquer le calque', deleteLayer: 'Supprimer le calque', renameLayer: 'Renommer le calque', mergeLayers: 'Fusionner les calques audibles',
    edit: 'Édition', restore: 'Restauration', separate: 'Séparation', compare: 'Comparaison', closeProject: 'Fermer le projet', newTab: 'Ouvrir un fichier audio',
    browser: 'NAVIGATEUR', modules: 'Modules', presets: 'Préréglages', chain: 'Chaîne', searchModule: 'Rechercher un module…', all: 'Tous', favorites: 'Favoris', recent: 'Récents',
    repairCategory: 'RÉPARATION SPECTRALE', noiseCategory: 'BRUIT ET INTERFÉRENCES', voiceCategory: 'VOIX ET DIALOGUE', separationCategory: 'SÉPARATION', levelCategory: 'NIVEAU ET TIMBRE', utilityCategory: 'UTILITAIRES',
    favorite: 'Ajouter aux favoris', unfavorite: 'Retirer des favoris', guide: 'Guide de réparation', guideSubtitle: 'Analyser et préparer une chaîne',
    pointer: 'Pointeur', timeTool: 'Sélection temporelle', frequencyTool: 'Sélection fréquentielle', rectangle: 'Sélection rectangulaire', lasso: 'Sélection au lasso', brush: 'Pinceau de sélection', harmonic: 'Sélection harmonique', energy: 'Énergie similaire', eraser: 'Gomme de sélection', repairBrush: 'Pinceau de réparation', hand: 'Déplacement', zoom: 'Zoom',
    replace: 'Remplacer', add: 'Ajouter', subtract: 'Soustraire', feather: 'Contour', brushSize: 'Taille', gridTime: 'Grille temps', gridHz: 'Grille Hz',
    spectralEditor: 'Éditeur spectral', combined: 'Combiné', spectrum: 'Spectrogramme', waveform: 'Forme d’onde', view: 'Vue', selectedLayer: 'Calque actif', composite: 'Composite', stereo: 'Canaux stéréo',
    overview: 'VUE D’ENSEMBLE', cursor: 'CURSEUR', time: 'TEMPS', frequency: 'FRÉQ.', fit: 'Projet entier', fitSelection: 'Cadrer sélection', marker: 'repère', markers: 'Marqueurs',
    selection: 'Sélection', start: 'Début', end: 'Fin', duration: 'Durée', lowFrequency: 'Fréq. min.', highFrequency: 'Fréq. max.',
    dockAll: 'Tout', layers: 'Calques', inspector: 'Inspecteur', addLayer: 'Ajouter un calque', addGroup: 'Ajouter un groupe', searchLayer: 'Rechercher un calque…', visibility: 'Visibilité', mute: 'Muet', solo: 'Solo', lock: 'Verrouiller', layerOptions: 'Options du calque',
    preset: 'PRÉRÉGLAGE', defaultPreset: 'Par défaut', addToChain: 'Ajouter à la chaîne', regionProfile: 'Profil de région', selectionProfile: 'SÉLECTION', noProfile: 'Profil disponible après analyse',
    advanced: 'Réglages avancés', target: 'CIBLE', currentSelection: 'Sélection actuelle', activeLayer: 'Calque actif', selectedLayers: 'Calques sélectionnés', projectMix: 'Mixage du projet', entireProject: 'Projet entier',
    reset: 'Réinitialiser', preview: 'Aperçu', apply: 'Appliquer', layerProperties: 'Propriétés du calque', gain: 'Gain', pan: 'Panoramique', displayIntensity: 'Intensité visuelle', invertPolarity: 'Inverser la polarité', color: 'Couleur', referenceLayer: 'Référence originale', audioLayer: 'Calque audio', noLayer: 'Aucun calque sélectionné',
    sourceType: 'Type de source', music: 'Musique', dialogue: 'Dialogue', components: 'Composantes', sourceAudio: 'Source', targets: 'Cibles', vocals: 'Voix chantées', drums: 'Batterie', bass: 'Basse', piano: 'Piano', guitar: 'Guitare', other: 'Autres instruments', tonal: 'Tonal', transient: 'Transitoires', noise: 'Bruit résiduel', primaryVoice: 'Voix principale', otherVoices: 'Autres voix', ambience: 'Ambiance', effects: 'Effets sonores',
    quality: 'Qualité', fast: 'Rapide', balanced: 'Équilibrée', detailed: 'Détaillée', separationStrength: 'Intensité de séparation', artifactControl: 'Contrôle des artefacts', destination: 'Destination', layerStack: 'Pile de calques', newGroup: 'Nouveau groupe', keepReference: 'Conserver la référence originale', separateAction: 'Séparer',
    componentsNote: 'Séparation spectrale des composantes tonales, transitoires et résiduelles.', musicNote: 'Le moteur de séparation musicale crée les pistes sélectionnées à partir de l’audio source.', musicUnavailable: 'La séparation musicale nécessite le moteur Demucs. Son installation se configure dans les préférences.', dialogueUnavailable: 'La séparation de plusieurs locuteurs nécessite un modèle dédié. Utilisez Isolation du dialogue pour le traitement de voix disponible.',
    demucsControls: 'Le réglage Qualité pilote la séparation musicale. Intensité et Artefacts s’appliquent aux composantes spectrales.', componentControlsOnly: 'Réglage réservé à la séparation des composantes spectrales.',
    original: 'Original', processed: 'Traité', sideBySide: 'Côte à côte', difference: 'Différence', copyAToB: 'Copier A → B', linkedZoom: 'Lier le zoom', levelMatched: 'Niveaux alignés', auditionSelection: 'Écouter la zone', removedContent: 'Contenu retiré', comparisonDetails: 'Détails de la comparaison',
    originalDetail: 'Référence audio conservée avant traitement.', processedDetail: 'État courant après les traitements appliqués.', comparisonNote: 'Les deux vues partagent la sélection actuelle.', listenSelection: 'Écouter la sélection',
    play: 'Lecture', pause: 'Pause', stop: 'Arrêt', rewind: 'Retour au début', loop: 'Boucler la sélection', position: 'POSITION', project: 'PROJET', playSelection: 'Lire la sélection', audition: 'Écoute', normal: 'Normale', output: 'SORTIE', resetPeak: 'Réinitialiser les crêtes',
    mono: 'Mono', stereoLabel: 'Stéréo', ready: 'Moteur audio prêt', history: 'Historique', batch: 'Lots',
    emptyTitle: 'Votre audio, dans les moindres détails.', emptyDescription: 'Ouvrez un fichier ou capturez une source pour commencer l’édition spectrale.', dropAudio: 'Déposez votre fichier audio ici', importAudio: 'Importer un fichier', captureAudio: 'Capturer',
    noModules: 'Aucun module ne correspond à cette recherche.', noFavorites: 'Ajoutez des modules aux favoris avec l’étoile.', noRecent: 'Vos derniers modules utilisés apparaîtront ici.', noLayers: 'Importez un fichier pour créer votre premier calque.', noPresets: 'Enregistrez vos réglages pour les retrouver ici.', noChain: 'Ajoutez des modules à la chaîne avec le bouton + de l’inspecteur.',
    savePreset: 'Enregistrer un préréglage', saveChain: 'Enregistrer la chaîne', applyChain: 'Appliquer la chaîne', removeStep: 'Retirer cette étape', enableStep: 'Activer cette étape',
    close: 'Fermer', cancel: 'Annuler', stopCapture: 'Terminer la capture', loading: 'Traitement en cours…', resetParameters: 'Réinitialiser les paramètres', blend: 'Équilibre forme d’onde / spectrogramme',
  },
  en: {
    projectSource: 'SOURCE PROJECT', demoSession: 'Demo audio', fileSession: 'Audio file', captureSession: 'Audio capture', source: 'Source', demo: 'Demo', file: 'File', capture: 'Capture', layout: 'Layout',
    editLayout: 'Spectral Editing', restoreLayout: 'Dialogue Restoration', separateLayout: 'Music Separation', compareLayout: 'Detailed Comparison',
    undo: 'Undo', redo: 'Redo', bypass: 'Bypass processing', settings: 'Preferences', help: 'Help and shortcuts', snapshotA: 'Snapshot A', snapshotB: 'Snapshot B',
    fileMenu: 'File', editMenu: 'Edit', viewMenu: 'View', selectionMenu: 'Selection', layersMenu: 'Layers', processingMenu: 'Processing', helpMenu: 'Help',
    tagline: 'Spectral Editing · Audio Restoration · Source Separation', openAudio: 'Open audio file…', newProject: 'New project', openDemo: 'Open demonstration audio', exportAudio: 'Export audio…', saveProject: 'Save project…', openProject: 'Open project…',
    cut: 'Cut', copy: 'Copy', paste: 'Paste', deleteSelection: 'Delete selection', selectAll: 'Select all', clearSelection: 'Clear selection', invertSelection: 'Invert selection',
    toggleBrowser: 'Show / hide browser', toggleInspector: 'Show / hide inspector', resetLayout: 'Reset layout', duplicateLayer: 'Duplicate layer', deleteLayer: 'Delete layer', renameLayer: 'Rename layer', mergeLayers: 'Merge audible layers',
    edit: 'Edit', restore: 'Restore', separate: 'Separate', compare: 'Compare', closeProject: 'Close project', newTab: 'Open audio file',
    browser: 'BROWSER', modules: 'Modules', presets: 'Presets', chain: 'Chain', searchModule: 'Search modules…', all: 'All', favorites: 'Favorites', recent: 'Recent',
    repairCategory: 'SPECTRAL REPAIR', noiseCategory: 'NOISE & INTERFERENCE', voiceCategory: 'VOICE & DIALOGUE', separationCategory: 'SEPARATION', levelCategory: 'LEVEL & TONE', utilityCategory: 'UTILITIES',
    favorite: 'Add to favorites', unfavorite: 'Remove from favorites', guide: 'Repair Guide', guideSubtitle: 'Analyze and build a chain',
    pointer: 'Pointer', timeTool: 'Time selection', frequencyTool: 'Frequency selection', rectangle: 'Rectangle selection', lasso: 'Lasso selection', brush: 'Brush selection', harmonic: 'Harmonic selection', energy: 'Similar energy', eraser: 'Selection eraser', repairBrush: 'Repair brush', hand: 'Pan', zoom: 'Zoom',
    replace: 'Replace', add: 'Add', subtract: 'Subtract', feather: 'Feather', brushSize: 'Size', gridTime: 'Time grid', gridHz: 'Hz grid',
    spectralEditor: 'Spectral Editor', combined: 'Combined', spectrum: 'Spectrogram', waveform: 'Waveform', view: 'View', selectedLayer: 'Active layer', composite: 'Composite', stereo: 'Stereo channels',
    overview: 'OVERVIEW', cursor: 'CURSOR', time: 'TIME', frequency: 'FREQ.', fit: 'Fit Project', fitSelection: 'Fit Selection', marker: 'marker', markers: 'Markers',
    selection: 'Selection', start: 'Start', end: 'End', duration: 'Duration', lowFrequency: 'Min. freq.', highFrequency: 'Max. freq.',
    dockAll: 'All', layers: 'Layers', inspector: 'Inspector', addLayer: 'Add layer', addGroup: 'Add group', searchLayer: 'Search layers…', visibility: 'Visibility', mute: 'Mute', solo: 'Solo', lock: 'Lock', layerOptions: 'Layer options',
    preset: 'PRESET', defaultPreset: 'Default', addToChain: 'Add to chain', regionProfile: 'Region profile', selectionProfile: 'SELECTION', noProfile: 'Profile available after analysis',
    advanced: 'Advanced settings', target: 'TARGET', currentSelection: 'Current selection', activeLayer: 'Active layer', selectedLayers: 'Selected layers', projectMix: 'Project mix', entireProject: 'Entire project',
    reset: 'Reset', preview: 'Preview', apply: 'Apply', layerProperties: 'Layer properties', gain: 'Gain', pan: 'Pan', displayIntensity: 'Display intensity', invertPolarity: 'Invert polarity', color: 'Color', referenceLayer: 'Original reference', audioLayer: 'Audio layer', noLayer: 'No layer selected',
    sourceType: 'Source type', music: 'Music', dialogue: 'Dialogue', components: 'Components', sourceAudio: 'Source', targets: 'Targets', vocals: 'Vocals', drums: 'Drums', bass: 'Bass', piano: 'Piano', guitar: 'Guitar', other: 'Other instruments', tonal: 'Tonal', transient: 'Transients', noise: 'Residual noise', primaryVoice: 'Primary voice', otherVoices: 'Other voices', ambience: 'Ambience', effects: 'Sound effects',
    quality: 'Quality', fast: 'Fast', balanced: 'Balanced', detailed: 'Detailed', separationStrength: 'Separation strength', artifactControl: 'Artifact control', destination: 'Destination', layerStack: 'Layer stack', newGroup: 'New group', keepReference: 'Keep original reference', separateAction: 'Separate',
    componentsNote: 'Spectral separation of tonal, transient, and residual components.', musicNote: 'The music separation engine creates the selected stems from the source audio.', musicUnavailable: 'Music separation requires the Demucs engine. Configure its installation in Preferences.', dialogueUnavailable: 'Multiple-speaker separation requires a dedicated model. Use Dialogue Isolation for the available voice processing.',
    demucsControls: 'Quality controls music separation. Strength and Artifact controls apply to spectral components.', componentControlsOnly: 'This setting applies to spectral component separation.',
    original: 'Original', processed: 'Processed', sideBySide: 'Side by side', difference: 'Difference', copyAToB: 'Copy A → B', linkedZoom: 'Link zoom', levelMatched: 'Level match', auditionSelection: 'Audition region', removedContent: 'Removed content', comparisonDetails: 'Comparison details',
    originalDetail: 'Audio reference preserved before processing.', processedDetail: 'Current audio after the applied processing.', comparisonNote: 'Both views share the current selection.', listenSelection: 'Audition selection',
    play: 'Play', pause: 'Pause', stop: 'Stop', rewind: 'Return to start', loop: 'Loop selection', position: 'POSITION', project: 'PROJECT', playSelection: 'Play selection', audition: 'Audition', normal: 'Normal', output: 'OUTPUT', resetPeak: 'Reset peak hold',
    mono: 'Mono', stereoLabel: 'Stereo', ready: 'Audio engine ready', history: 'History', batch: 'Batch',
    emptyTitle: 'Your audio, in every detail.', emptyDescription: 'Open a file or capture a source to start spectral editing.', dropAudio: 'Drop your audio file here', importAudio: 'Import audio', captureAudio: 'Capture',
    noModules: 'No modules match your search.', noFavorites: 'Use the star to add modules to your favorites.', noRecent: 'Recently used modules will appear here.', noLayers: 'Import audio to create your first layer.', noPresets: 'Save your settings to find them here.', noChain: 'Use the + button in the inspector to add modules to this chain.',
    savePreset: 'Save preset', saveChain: 'Save chain', applyChain: 'Apply chain', removeStep: 'Remove this step', enableStep: 'Enable this step',
    close: 'Close', cancel: 'Cancel', stopCapture: 'Finish capture', loading: 'Processing…', resetParameters: 'Reset parameters', blend: 'Waveform / spectrogram balance',
  },
};

const tools = [
  ['pointer', 'pointer', 'pointer', 'V'], ['time', 'time', 'timeTool', 'T'], ['frequency', 'frequency', 'frequencyTool', 'F'],
  ['rectangle', 'rectangle', 'rectangle', 'R'], ['lasso', 'lasso', 'lasso', 'L'], ['brush', 'brush', 'brush', 'B'],
  ['harmonic', 'harmonic', 'harmonic', 'H'], ['energy', 'spark', 'energy', 'E'], ['eraser', 'eraser', 'eraser', 'D'],
  ['repair', 'repair', 'repairBrush', 'J'], ['hand', 'hand', 'hand', 'G'], ['zoom', 'zoom', 'zoom', 'Z'],
];

const categoryKeys = {
  repair: 'repairCategory', spectral: 'repairCategory', 'spectral-repair': 'repairCategory',
  noise: 'noiseCategory', interference: 'noiseCategory', 'noise-interference': 'noiseCategory',
  voice: 'voiceCategory', dialogue: 'voiceCategory', 'voice-dialogue': 'voiceCategory',
  separation: 'separationCategory', separate: 'separationCategory',
  level: 'levelCategory', tone: 'levelCategory', 'level-tone': 'levelCategory',
  utility: 'utilityCategory', utilities: 'utilityCategory',
};

let language = 'fr';
let currentState = {};
let currentCatalog = [];
let lastLanguage = null;
let mounted = false;
let dockMode = 'all';
let layerSearch = '';
let draggingItem = null;
let activeResize = null;
const cache = new Map();
const collapsedCategories = new Set();

export const escapeHTML = value => String(value ?? '').replace(/[&<>"']/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[character]));
const esc = escapeHTML;
const text = (value, locale = language) => typeof value === 'object' && value !== null ? String(value[locale] ?? value.fr ?? value.en ?? '') : String(value ?? '');
export const translate = (key, locale = language) => messages[locale]?.[key] ?? messages.fr[key] ?? key;
const t = key => translate(key);
const label = key => `<span data-i18n="${key}">${esc(t(key))}</span>`;
const option = (value, key) => `<option value="${esc(value)}" data-i18n="${key}">${esc(t(key))}</option>`;
const icoButton = (action, symbol, key, attributes = '') => {
  const classes = attributes.match(/class="([^"]*)"/)?.[1] || '';
  return `<button type="button" class="icon-button ${classes}" data-action="${action}" data-i18n-title="${key}" title="${esc(t(key))}" aria-label="${esc(t(key))}" ${attributes.replace(/class="[^"]*"/g, '')}>${icon(symbol)}</button>`;
};

function menuItem(action, symbol, key, shortcut = '', attributes = '') {
  return `<button type="button" role="menuitem" data-action="${action}" ${attributes}>${icon(symbol, 14)}${label(key)}${shortcut ? `<kbd>${shortcut}</kbd>` : ''}</button>`;
}

function menu(key, items) {
  return `<div class="menu-entry"><button type="button" class="menu-button" data-menu="${key}" aria-haspopup="menu" aria-expanded="false">${label(key)}</button><div class="dropdown-menu" id="menu-${key}" role="menu" hidden>${items}</div></div>`;
}

function menus() {
  const divider = '<div class="menu-separator" role="separator"></div>';
  return menu('fileMenu',
    menuItem('new', 'file', 'newProject', '⌘N') + menuItem('open', 'folder', 'openAudio', '⌘O') + menuItem('demo', 'wave', 'openDemo') + divider +
    menuItem('capture', 'microphone', 'captureAudio') + menuItem('export', 'download', 'exportAudio', '⌘E') + divider +
    menuItem('save-project', 'save', 'saveProject', '⌘S') + menuItem('open-project', 'folder', 'openProject')) +
    menu('editMenu', menuItem('undo', 'undo', 'undo', '⌘Z') + menuItem('redo', 'redo', 'redo', '⇧⌘Z') + divider + menuItem('cut', 'cut', 'cut', '⌘X') + menuItem('copy', 'copy', 'copy', '⌘C') + menuItem('paste', 'copy', 'paste', '⌘V') + menuItem('delete-selection', 'trash', 'deleteSelection', '⌫')) +
    menu('viewMenu', menuItem('view', 'compare', 'combined', '', 'data-value="combined"') + menuItem('view', 'wave', 'spectrum', '', 'data-value="spectrum"') + menuItem('view', 'wave', 'waveform', '', 'data-value="waveform"') + divider + menuItem('fit', 'expand', 'fit') + menuItem('fit-selection', 'zoom', 'fitSelection') + divider + `<button type="button" role="menuitem" data-ui-action="toggle-library">${icon('panel', 14)}${label('toggleBrowser')}</button><button type="button" role="menuitem" data-ui-action="toggle-dock">${icon('panel', 14)}${label('toggleInspector')}</button><button type="button" role="menuitem" data-ui-action="reset-layout">${icon('sliders', 14)}${label('resetLayout')}</button>`) +
    menu('selectionMenu', menuItem('select-all', 'rectangle', 'selectAll', '⌘A') + menuItem('clear-selection', 'close', 'clearSelection', 'Esc') + menuItem('invert-selection', 'rectangle', 'invertSelection') + menuItem('fit-selection', 'zoom', 'fitSelection')) +
    menu('layersMenu', menuItem('add-layer', 'plus', 'addLayer') + menuItem('duplicate-layer', 'copy', 'duplicateLayer') + menuItem('rename-layer', 'edit', 'renameLayer') + menuItem('merge-layers', 'layers', 'mergeLayers') + divider + menuItem('delete-layer', 'trash', 'deleteLayer')) +
    menu('processingMenu', menuItem('preview', 'play', 'preview') + menuItem('apply', 'check', 'apply') + menuItem('add-chain', 'plus', 'addToChain') + divider + menuItem('separate', 'separate', 'separate') + menuItem('guide', 'repair', 'guide')) +
    menu('helpMenu', menuItem('help', 'help', 'help') + menuItem('settings', 'settings', 'settings'));
}

export function mountUI() {
  const app = document.getElementById('app');
  if (!app) throw new Error('Missing #app container');
  language = 'fr';
  lastLanguage = null;
  cache.clear();
  app.innerHTML = `
    <div class="app-shell" id="app-shell">
      <header class="app-header">
        <div class="brand">${logo}<div><div class="brand-title">LIBERTY SPECTRAL STUDIO</div><div class="brand-subtitle">LIBERTY MUSIC SOFTWARE</div></div></div>
        <div class="project-source"><span class="eyebrow" data-i18n="projectSource">${t('projectSource')}</span><strong class="project-source-name"><span id="project-name">—</span><i class="dirty-dot" id="dirty-indicator" hidden></i></strong></div>
        <div class="header-controls">
          <span class="session-badge" id="header-session-badge">${t('demoSession')}</span>
          ${icoButton('capture','stop','stopCapture','id="capture-stop" class="capture-stop" hidden')}
          <label class="header-field">${label('source')}<select id="source-mode" data-control="source-mode" data-action="source-mode" aria-label="Source">${option('demo','demo')}${option('file','file')}${option('capture','capture')}</select></label>
          <label class="header-field layout-field">${label('layout')}<select id="layout-select" data-control="layout" data-action="workspace">${option('edit','editLayout')}${option('restore','restoreLayout')}${option('separate','separateLayout')}${option('compare','compareLayout')}</select></label>
          <span class="header-divider"></span>
          ${icoButton('undo','undo','undo','id="undo-button"')}${icoButton('redo','redo','redo','id="redo-button"')}
          <div class="segment header-snapshots" aria-label="A/B"><button type="button" data-action="snapshot" data-value="a" class="active" data-i18n-title="snapshotA">A</button><button type="button" data-action="snapshot" data-value="b" data-i18n-title="snapshotB">B</button></div>
          ${icoButton('bypass','power','bypass','id="bypass-button" class="active"')}
          <div class="segment language-switch" aria-label="Language"><button type="button" data-action="language" data-value="fr" class="active" lang="fr">FR</button><button type="button" data-action="language" data-value="en" lang="en">EN</button></div>
          ${icoButton('settings','settings','settings')}${icoButton('help','help','help')}
        </div>
      </header>
      <nav class="menu-bar" aria-label="Menu">${menus()}<span class="menu-tagline" data-i18n="tagline">${t('tagline')}</span></nav>
      <div class="project-toolbar">
        <div class="project-tabs"><div class="project-tab">${icon('wave',15)}<span class="project-tab-name" id="project-tab-name">—</span>${icoButton('close-project','close','closeProject')}</div>${icoButton('open','plus','newTab','class="new-tab"')}</div>
        <nav class="workspace-tabs" aria-label="Workspaces">${['edit','restore','separate','compare'].map(workspace => `<button type="button" data-action="workspace" data-value="${workspace}" class="${workspace === 'restore' ? 'active' : ''}">${icon({edit:'edit',restore:'wave',separate:'separate',compare:'compare'}[workspace])}${label(workspace)}</button>`).join('')}</nav>
      </div>
      <div class="workspace-shell" id="workspace-shell">
        <aside class="module-browser" aria-label="Modules">
          <div class="panel-title">${icon('layers',16)}<h2 data-i18n="browser">${t('browser')}</h2><button type="button" class="icon-button" data-ui-action="toggle-library" data-i18n-title="toggleBrowser">${icon('panel')}</button></div>
          <div class="library-tabs">${['modules','presets','chain'].map(tab => `<button type="button" data-action="library-tab" data-value="${tab}" class="${tab === 'modules' ? 'active' : ''}">${label(tab)}</button>`).join('')}</div>
          <div class="library-search-row"><label class="search-field">${icon('search')}<input id="module-search" type="search" data-control="search" data-action="search" data-i18n-placeholder="searchModule" placeholder="${t('searchModule')}" aria-label="${t('searchModule')}" autocomplete="off" spellcheck="false"></label></div>
          <div class="filter-tabs">${[['all',null,'all'],['favorites','star','favorites'],['recent','clock','recent']].map(([value,symbol,key]) => `<button type="button" data-action="filter" data-value="${value}" class="${value === 'all' ? 'active' : ''}">${symbol ? icon(symbol,13) : ''}${label(key)}</button>`).join('')}</div>
          <div class="module-list" id="module-list"></div>
          <button type="button" class="guide-card" data-action="guide"><span class="module-icon">${icon('repair',22)}</span><span><strong data-i18n="guide">${t('guide')}</strong><small data-i18n="guideSubtitle">${t('guideSubtitle')}</small></span>${icon('chevronRight')}</button>
          <div class="resize-edge" data-ui-resize="library" role="separator" tabindex="0" aria-label="Resize browser" aria-orientation="vertical"></div>
        </aside>
        <aside class="editing-tools" aria-label="Spectral tools">
          <button type="button" class="icon-button tool-button active" data-ui-action="toggle-library" data-i18n-title="toggleBrowser">${icon('panel',19)}</button><div class="tool-separator"></div>
          ${tools.map(([value,symbol,key,shortcut]) => `${value === 'hand' ? '<div class="tool-separator"></div>' : ''}<button type="button" class="icon-button tool-button ${value === 'rectangle' ? 'active' : ''}" data-action="tool" data-value="${value}" data-tool-title="${key}" data-shortcut="${shortcut}" title="${t(key)} (${shortcut})" aria-label="${t(key)}">${icon(symbol,19)}</button>`).join('')}
        </aside>
        <main class="editor">
          <div class="comparison-toolbar" id="comparison-toolbar" hidden>
            <div class="segment"><button type="button" data-action="comparison-snapshot" data-value="original">${label('original')}</button><button type="button" data-action="comparison-snapshot" data-value="processed" class="active">${label('processed')}</button></div>
            <select id="comparison-layout" data-control="comparison-layout">${option('side-by-side','sideBySide')}${option('difference','difference')}</select>
            <button type="button" class="quiet-button" data-action="copy-a-b">${label('copyAToB')}</button>
            <label class="check-inline"><input type="checkbox" data-control="comparison-linked" checked>${label('linkedZoom')}</label>
            <label class="check-inline"><input type="checkbox" data-control="comparison-level-matched">${label('levelMatched')}</label>
            <label class="check-inline"><input type="checkbox" data-control="comparison-selection">${label('auditionSelection')}</label>
            <label class="check-inline"><input type="checkbox" data-control="comparison-difference">${label('removedContent')}</label>
          </div>
          <div class="tool-context">
            <div class="tool-description"><span id="active-tool-icon">${icon('rectangle',14)}</span><span id="active-tool-name">${t('rectangle')}</span></div>
            <div class="segment selection-mode">${['replace','add','subtract'].map(mode=>`<button type="button" data-action="selection-mode" data-value="${mode}" class="${mode==='replace'?'active':''}">${label(mode)}</button>`).join('')}</div>
            <label class="small-field">${label('feather')}<input type="number" id="selection-feather" data-control="feather" min="0" max="1000" step="1" value="12" aria-label="${t('feather')}"><span>ms</span></label>
            <span class="context-spacer"></span>
            <button type="button" class="quiet-button grid-time" data-action="toggle-time-grid">${label('gridTime')}</button><button type="button" class="quiet-button grid-frequency" data-action="toggle-frequency-grid">${label('gridHz')}</button>
          </div>
          <div class="editor-titlebar"><h1>${icon('wave',18)}${label('spectralEditor')}</h1><div class="display-options"><div class="segment">${['combined','spectrum','waveform'].map(view=>`<button type="button" data-action="view" data-value="${view}" class="${view==='combined'?'active':''}">${label(view)}</button>`).join('')}</div><select id="layer-view" data-control="layer-view" aria-label="${t('view')}">${option('selected','view')}${option('composite','composite')}${option('stereo','stereo')}</select><label class="blend-control" data-i18n-title="blend"><span></span><input type="range" min="0" max="100" value="65" data-control="blend" aria-label="${t('blend')}"></label></div></div>
          <div class="overview-wrap"><canvas id="overview-canvas" aria-label="Audio overview"></canvas><span class="overview-label" data-i18n="overview" hidden>${t('overview')}</span><span class="overview-duration mono" id="overview-duration" hidden>00:00.000</span></div>
          <div class="main-canvas-wrap" id="main-canvas-wrap" data-drop-label="${t('dropAudio')}"><canvas id="spectrum-canvas" tabindex="0" aria-label="Spectral audio editor"></canvas><div class="empty-canvas" id="empty-canvas" hidden>${icon('wave',48)}<h2 data-i18n="emptyTitle">${t('emptyTitle')}</h2><p data-i18n="emptyDescription">${t('emptyDescription')}</p><div class="empty-actions"><button type="button" class="primary-button" data-action="open">${label('importAudio')}</button><button type="button" data-action="capture">${label('captureAudio')}</button><button type="button" data-action="demo">${label('openDemo')}</button></div></div></div>
          <div class="canvas-footer"><span class="cursor-label" data-i18n="cursor">${t('cursor')}</span><span class="cursor-readout" id="cursor-readout">—</span><span class="canvas-footer-spacer"></span><span class="marker-count" id="marker-count"></span><div class="zoom-group"><span data-i18n="time">${t('time')}</span><button type="button" data-action="zoom-out" data-axis="time" aria-label="Zoom out">−</button><button type="button" data-action="zoom-in" data-axis="time" aria-label="Zoom in">+</button></div><div class="zoom-group frequency-zoom"><span data-i18n="frequency">${t('frequency')}</span><button type="button" data-action="frequency-zoom-out" aria-label="Frequency zoom out">−</button><button type="button" data-action="frequency-zoom-in" aria-label="Frequency zoom in">+</button></div><button type="button" class="quiet-button" data-action="fit">${label('fit')}</button><button type="button" class="quiet-button" data-action="fit-selection">${label('fitSelection')}</button></div>
          <div class="selection-bar"><span class="selection-caption">${icon('rectangle',13)}${label('selection')}</span><label class="selection-field">${label('start')}<input id="selection-start" data-selection="start" type="text" inputmode="decimal" spellcheck="false" value="00:00.000"></label><label class="selection-field">${label('end')}<input id="selection-end" data-selection="end" type="text" inputmode="decimal" spellcheck="false" value="00:00.000"></label><label class="selection-field">${label('duration')}<input id="selection-duration" type="text" value="00:00.000" readonly tabindex="-1"></label><label class="selection-field frequency-field">${label('lowFrequency')}<input id="selection-low" data-selection="low" type="number" min="0" max="24000" step="1" value="20"><span>Hz</span></label><label class="selection-field frequency-field">${label('highFrequency')}<input id="selection-high" data-selection="high" type="number" min="0" max="24000" step="1" value="24000"><span>Hz</span></label>${icoButton('clear-selection','close','clearSelection')}</div>
        </main>
        <aside class="right-dock" id="right-dock" data-dock-mode="all">
          <div class="dock-tabs">${[['all','dockAll'],['layers','layers'],['inspector','inspector']].map(([value,key])=>`<button type="button" data-ui-action="dock-tab" data-value="${value}" class="${value==='all'?'active':''}">${label(key)}</button>`).join('')}<button type="button" class="icon-button" data-ui-action="dock-tab" data-value="layers" data-i18n-title="layers">${icon('layers',18)}</button></div>
          <section class="layer-section"><div class="layers-heading">${icon('layers',19)}<h2 data-i18n="layers">${t('layers')}</h2><span class="count-badge" id="layer-count">0</span><span class="layer-spacer"></span>${icoButton('add-layer','plus','addLayer')}${icoButton('add-layer-group','folder','addGroup')}</div><label class="search-field layer-search"><input type="search" id="layer-search" data-i18n-placeholder="searchLayer" placeholder="${t('searchLayer')}" aria-label="${t('searchLayer')}" autocomplete="off" spellcheck="false"></label><div class="layers-list" id="layers-list"></div></section>
          <section class="inspector"><div class="inspector-content" id="inspector-content"></div></section>
          <div class="resize-edge" data-ui-resize="dock" role="separator" tabindex="0" aria-label="Resize inspector" aria-orientation="vertical"></div>
        </aside>
      </div>
      <footer class="transport">
        <div class="transport-buttons">${icoButton('rewind','rewind','rewind')}${icoButton('play','play','play','id="transport-play"')}${icoButton('stop','stop','stop')}${icoButton('loop','loop','loop','id="loop-button"')}</div>
        <div class="transport-position"><label data-i18n="position">${t('position')}</label><strong class="time-display" id="time-position">00:00.000</strong></div>
        <div class="project-duration"><label data-i18n="project">${t('project')}</label><strong id="project-duration">00:00.000</strong></div>
        <button type="button" class="play-selection" data-action="play-selection">${icon('play',13)}${label('playSelection')}</button>
        <label class="audition-control">${label('audition')}<select id="audition-mode" data-control="audition">${option('normal','normal')}${option('original','original')}${option('removed','removedContent')}</select></label>
        <div class="transport-spacer"></div>
        <div class="output-section"><span class="output-label" data-i18n="output">${t('output')}</span><label class="output-gain"><input id="output-gain" type="number" min="-60" max="24" step="0.1" value="0.0" data-control="output-gain" aria-label="Output gain"><span>dB</span></label><div class="output-meters" aria-label="Output meters"><div class="meter-row"><span>L</span><div class="meter-track"><div class="meter-fill" id="meter-left"></div></div></div><div class="meter-row"><span>R</span><div class="meter-track"><div class="meter-fill" id="meter-right"></div></div></div></div><button type="button" class="peak-reset" data-action="reset-peaks" data-i18n-title="resetPeak">PEAK ↺</button></div>
      </footer>
      <div class="status-bar"><span class="session-badge" id="footer-session-badge">${t('demoSession')}</span><span class="status-divider"></span><span class="status-info">${label('source')} <strong id="status-source">${t('demo')}</strong></span><span class="status-divider"></span><span class="status-info mono" id="status-format">48 kHz · 32 bit</span><span class="status-divider"></span><span class="status-info channels-info" id="status-channels">${t('stereoLabel')}</span><span class="status-divider channels-info"></span><span class="status-message" id="status-message">${t('ready')}</span><button type="button" class="cancel-processing" id="cancel-processing" data-action="cancel-processing" hidden>${label('cancel')}</button><div class="status-actions"><button type="button" data-action="history">${icon('clock',13)}${label('history')}</button><button type="button" data-action="markers">${icon('marker',13)}${label('markers')}</button><button type="button" data-action="batch">${icon('batch',13)}${label('batch')}</button></div><span class="version-tag" id="version-tag">v0.1.1</span></div>
    </div>
    <div class="progress-line" id="progress-line" hidden></div>
    <div class="toast-region" id="toast-region" role="status" aria-live="polite"></div>
    <dialog class="modal" id="app-dialog" aria-labelledby="dialog-title"><div class="modal-header"><h2 id="dialog-title"></h2><button type="button" class="icon-button" data-ui-action="close-dialog" data-i18n-title="close" aria-label="${t('close')}">${icon('close',19)}</button></div><div class="modal-content" id="dialog-content"></div></dialog>
    <input id="file-input" type="file" accept="audio/*,.wav,.wave,.aif,.aiff,.flac,.mp3,.ogg,.m4a" hidden>
    <input id="project-file-input" type="file" accept=".json,.libertyspectral" hidden>
  `;
  if (!mounted) attachLocalInteractions();
  mounted = true;
}

export function formatTime(seconds) {
  const total = Math.max(0, Math.round((Number(seconds) || 0) * 1000));
  const minutes = Math.floor(total / 60000);
  const remainder = total % 60000;
  return `${String(minutes).padStart(2, '0')}:${String(Math.floor(remainder / 1000)).padStart(2, '0')}.${String(remainder % 1000).padStart(3, '0')}`;
}

function setText(id, value) {
  const element = document.getElementById(id);
  if (element && element.textContent !== String(value)) element.textContent = String(value);
}

function setValue(element, value) {
  if (!element || document.activeElement === element) return;
  if (element.type === 'checkbox') element.checked = Boolean(value);
  else if (element.value !== String(value ?? '')) element.value = String(value ?? '');
  if (element.type === 'range') {
    const min = Number(element.min || 0), max = Number(element.max || 100);
    const fill = max > min ? Math.max(0, Math.min(100, (Number(value) - min) / (max - min) * 100)) : 0;
    element.style.setProperty('--fill', `${fill}%`);
  }
}

function setActive(selector, value) {
  for (const element of document.querySelectorAll(selector)) {
    const active = element.dataset.value === String(value);
    element.classList.toggle('active', active);
    element.setAttribute('aria-pressed', String(active));
  }
}

function fragment(id, markup, key = markup) {
  const element = document.getElementById(id);
  if (!element || cache.get(id) === key) return false;
  const scroll = element.scrollTop;
  element.innerHTML = markup;
  element.scrollTop = scroll;
  cache.set(id, key);
  return true;
}

function applyLanguage() {
  document.documentElement.lang = language;
  for (const element of document.querySelectorAll('[data-i18n]')) element.textContent = t(element.dataset.i18n);
  for (const element of document.querySelectorAll('[data-i18n-title]')) {
    element.title = t(element.dataset.i18nTitle);
    element.setAttribute('aria-label', element.title);
  }
  for (const element of document.querySelectorAll('[data-i18n-placeholder]')) {
    element.placeholder = t(element.dataset.i18nPlaceholder);
    element.setAttribute('aria-label', element.placeholder);
  }
  for (const element of document.querySelectorAll('[data-tool-title]')) {
    element.title = `${t(element.dataset.toolTitle)} (${element.dataset.shortcut})`;
    element.setAttribute('aria-label', t(element.dataset.toolTitle));
  }
  const canvas = document.getElementById('main-canvas-wrap');
  if (canvas) canvas.dataset.dropLabel = t('dropAudio');
}

function moduleRow(module, state) {
  const favorite = (state.favorites || []).includes(module.id);
  const active = state.moduleId === module.id;
  return `<div class="module-item ${active ? 'active' : ''}"><button type="button" class="module-open" data-action="module" data-id="${esc(module.id)}" title="${esc(text(module.description))}" aria-pressed="${active}"><span class="module-icon">${icon(module.icon || 'wave',16)}</span><span class="module-copy"><strong class="module-name">${esc(text(module.name))}</strong><span class="module-description">${esc(text(module.description))}</span></span></button><button type="button" class="module-favorite ${favorite ? 'active' : ''}" data-action="favorite" data-id="${esc(module.id)}" title="${t(favorite ? 'unfavorite' : 'favorite')}" aria-label="${t(favorite ? 'unfavorite' : 'favorite')}" aria-pressed="${favorite}">${icon('star',15)}</button></div>`;
}

function renderModuleList(state, catalog) {
  const libraryTab = state.libraryTab || 'modules';
  let markup = '';
  if (libraryTab === 'presets') {
    const presets = state.presets || [];
    const query = String(state.search || '').toLocaleLowerCase(language);
    const filtered = presets.filter(preset => text(preset.name).toLocaleLowerCase(language).includes(query));
    markup = `<div class="chain-actions"><button type="button" data-action="save-preset" class="quiet-button">${icon('save',13)} ${t('savePreset')}</button></div>`;
    markup += filtered.length ? filtered.map(preset => `<div class="preset-item"><span class="module-icon">${icon('sliders',16)}</span><button type="button" class="preset-name" data-action="load-preset" data-id="${esc(preset.id)}">${esc(text(preset.name))}</button>${preset.factory ? '' : `<button type="button" class="icon-button" data-action="delete-preset" data-id="${esc(preset.id)}" title="${t('deleteSelection')}">${icon('trash',13)}</button>`}</div>`).join('') : `<div class="empty-list">${t('noPresets')}</div>`;
  } else if (libraryTab === 'chain') {
    const chain = state.chain || [];
    markup = chain.length ? chain.map((step, index) => {
      const module = catalog.find(item => item.id === step.moduleId);
      return `<div class="chain-step" draggable="true" data-reorder-kind="chain" data-reorder-id="${esc(step.id)}"><span class="step-number">${String(index + 1).padStart(2,'0')}</span><input type="checkbox" data-chain-enabled="${esc(step.id)}" ${step.enabled !== false ? 'checked' : ''} title="${t('enableStep')}"><button type="button" class="step-name" data-action="select-chain" data-id="${esc(step.id)}">${esc(text(module?.name || step.moduleId))}</button><button type="button" class="icon-button" data-action="remove-chain" data-id="${esc(step.id)}" title="${t('removeStep')}">${icon('close',13)}</button></div>`;
    }).join('') : `<div class="empty-list">${t('noChain')}</div>`;
    markup += `<div class="chain-actions"><button type="button" data-action="save-chain" class="quiet-button" ${chain.length ? '' : 'disabled'}>${t('saveChain')}</button><button type="button" data-action="apply-chain" class="primary-button" ${chain.length && !state.busy ? '' : 'disabled'}>${t('applyChain')}</button></div>`;
  } else {
    const query = String(state.search || '').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
    const filtered = catalog.filter(module => {
      const haystack = `${text(module.name)} ${text(module.description)}`.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
      if (query && !haystack.includes(query)) return false;
      if (state.filter === 'favorites' && !(state.favorites || []).includes(module.id)) return false;
      if (state.filter === 'recent' && !(state.recentModules || state.recent || []).includes(module.id)) return false;
      return true;
    });
    const grouped = new Map();
    for (const module of filtered) {
      const category = typeof module.category === 'string' ? module.category : text(module.category) || 'utilities';
      if (!grouped.has(category)) grouped.set(category, []);
      grouped.get(category).push(module);
    }
    for (const [category, entries] of grouped) {
      const categoryLabel = categoryKeys[category] ? t(categoryKeys[category]) : category;
      const expanded = !collapsedCategories.has(category);
      markup += `<section class="module-category"><button type="button" class="category-heading" data-ui-action="category" data-category="${esc(category)}" aria-expanded="${expanded}">${icon('chevron',12)}<span class="category-name">${esc(categoryLabel)}</span><span class="category-count">${entries.length}</span></button><div class="category-items">${entries.map(module => moduleRow(module,state)).join('')}</div></section>`;
    }
    if (!filtered.length) markup = `<div class="empty-list">${t(state.filter === 'favorites' ? 'noFavorites' : state.filter === 'recent' ? 'noRecent' : 'noModules')}</div>`;
  }
  fragment('module-list', markup);
}

function validColor(color) { return /^#[0-9a-f]{3,8}$/i.test(String(color)) ? String(color) : '#46c4df'; }

function renderLayers(state) {
  const layers = state.layers || [];
  const query = layerSearch.toLocaleLowerCase(language);
  const matches = layer => text(layer.name).toLocaleLowerCase(language).includes(query);
  const groupId = layer => layer.group === undefined || layer.group === null || layer.group === '' ? null : String(layer.group);
  const groups = new Map((state.groups || []).map(group => [String(group.id), {...group,id:String(group.id)}]));
  for (const layer of layers) {
    const key = groupId(layer);
    if (key !== null && !groups.has(key)) groups.set(key,{id:key,name:key,collapsed:false});
  }
  const layerRow = layer => {
    const selected = layer.id === state.activeLayerId;
    const layerLevel = Math.max(0, Math.min(100, Number(layer.level || 0) * 100));
    return `<div class="layer-row ${selected ? 'selected' : ''}" data-layer-id="${esc(layer.id)}" draggable="true" data-reorder-kind="layers" data-reorder-id="${esc(layer.id)}" style="--layer-color:${validColor(layer.color)}"><span class="layer-color"></span><button type="button" class="layer-name-button" data-action="select-layer" data-id="${esc(layer.id)}" title="${esc(text(layer.name))}" aria-pressed="${selected}">${esc(text(layer.name))}</button><button type="button" class="icon-button ${layer.visible === false ? 'invisible' : ''}" data-action="toggle-layer-visible" data-id="${esc(layer.id)}" title="${t('visibility')}" aria-label="${t('visibility')}" aria-pressed="${layer.visible !== false}">${icon(layer.visible === false ? 'eyeOff' : 'eye',12)}</button><button type="button" class="icon-button ${layer.mute ? 'muted' : ''}" data-action="toggle-layer-mute" data-id="${esc(layer.id)}" title="${t('mute')}" aria-label="${t('mute')}" aria-pressed="${Boolean(layer.mute)}">M</button><button type="button" class="icon-button ${layer.solo ? 'solo' : ''}" data-action="toggle-layer-solo" data-id="${esc(layer.id)}" title="${t('solo')}" aria-label="${t('solo')}" aria-pressed="${Boolean(layer.solo)}">S</button><button type="button" class="icon-button ${layer.locked ? 'locked' : ''}" data-action="toggle-layer-lock" data-id="${esc(layer.id)}" title="${t('lock')}" aria-label="${t('lock')}" aria-pressed="${Boolean(layer.locked)}">${icon(layer.locked ? 'lock' : 'unlock',12)}</button><span class="layer-level" style="--level:${layerLevel}%"><i></i></span><button type="button" class="icon-button" data-action="layer-options" data-id="${esc(layer.id)}" title="${t('layerOptions')}" aria-label="${t('layerOptions')}">${icon('more',12)}</button></div>`;
  };
  const renderedGroups = new Set();
  const groupRows = group => {
    const members = layers.filter(layer => groupId(layer) === group.id);
    const groupMatches = text(group.name || group.id).toLocaleLowerCase(language).includes(query);
    const visibleMembers = groupMatches ? members : members.filter(matches);
    if (query && !groupMatches && !visibleMembers.length) return '';
    const hasSelection = members.some(layer => layer.id === state.activeLayerId);
    const name = text(group.name || group.id);
    return `<section class="layer-group ${hasSelection ? 'has-selection' : ''}" data-group-id="${esc(group.id)}"><button type="button" class="layer-group-toggle" data-action="toggle-layer-group" data-id="${esc(group.id)}" aria-expanded="${!group.collapsed}" title="${esc(name)}"><span class="group-chevron">${icon('chevron',12)}</span>${icon('folder',15)}<span class="layer-group-name">${esc(name)}</span><span class="count-badge">${members.length}</span></button><div class="layer-group-members" ${group.collapsed ? 'hidden' : ''}>${visibleMembers.map(layerRow).join('')}</div></section>`;
  };
  let markup = '';
  for (const layer of layers) {
    const key = groupId(layer);
    if (key === null) { if (matches(layer)) markup += layerRow(layer); }
    else if (!renderedGroups.has(key)) { renderedGroups.add(key); markup += groupRows(groups.get(key)); }
  }
  for (const [key,group] of groups) if (!renderedGroups.has(key)) markup += groupRows(group);
  if (!markup) markup = `<div class="empty-list">${layers.length ? t('noModules') : t('noLayers')}</div>`;
  fragment('layers-list', markup);
  setText('layer-count', layers.length);
}

function parameterOptions(options, currentValue) {
  return (options || []).map(item => {
    const value = typeof item === 'object' ? item.value ?? item.id : item;
    const name = typeof item === 'object' ? text(item.label ?? item.name ?? item.value) : String(item);
    return `<option value="${esc(value)}" ${String(currentValue) === String(value) ? 'selected' : ''}>${esc(name)}</option>`;
  }).join('');
}

function controlHTML(control, moduleId, params = {}) {
  const key = control.key ?? control.id;
  const id = `param-${moduleId}-${key}`;
  const name = text(control.label ?? control.name ?? key);
  const value = params[key] ?? control.value ?? control.default ?? 0;
  const type = control.type || 'range';
  const attributes = `data-param="${esc(key)}" data-module="${esc(moduleId)}"`;
  const unit = text(control.unit ?? control.suffix ?? '');
  const min = control.min ?? 0, max = control.max ?? 100, step = control.step ?? 1;
  const fill = Math.max(0, Math.min(100, (Number(value) - min) / (max - min || 1) * 100));
  if (['toggle','checkbox','boolean'].includes(type)) return `<label class="parameter-check"><input type="checkbox" id="${esc(id)}" ${attributes} ${value ? 'checked' : ''}>${esc(name)}</label>`;
  if (['select','choice','enum'].includes(type)) return `<div class="parameter-inline"><label for="${esc(id)}">${esc(name)}</label><select id="${esc(id)}" ${attributes}>${parameterOptions(control.options, value)}</select></div>`;
  if (['segmented','segments'].includes(type)) return `<div class="segment module-mode">${(control.options || []).map(item => { const val = typeof item === 'object' ? item.value : item; const caption = typeof item === 'object' ? text(item.label ?? item.name ?? item.value) : String(item); return `<button type="button" data-action="parameter" ${attributes} data-value="${esc(val)}" class="${String(value) === String(val) ? 'active' : ''}">${esc(caption)}</button>`; }).join('')}</div>`;
  if (type === 'button') return `<div class="parameter"><button type="button" class="wide-button" data-action="${esc(control.action || key)}" data-module="${esc(moduleId)}">${esc(name)}</button></div>`;
  if (type === 'number') return `<div class="parameter-inline"><label for="${esc(id)}">${esc(name)}</label><span class="parameter-value"><input type="number" id="${esc(id)}" ${attributes} min="${min}" max="${max}" step="${step}" value="${esc(value)}">${unit ? `<span>${esc(unit)}</span>` : ''}</span></div>`;
  return `<div class="parameter"><label class="parameter-label" for="${esc(id)}">${esc(name)}</label><div class="parameter-row"><input type="range" id="${esc(id)}" ${attributes} min="${min}" max="${max}" step="${step}" value="${esc(value)}" style="--fill:${fill}%"><span class="parameter-value"><input type="number" ${attributes} min="${min}" max="${max}" step="${step}" value="${esc(value)}" aria-label="${esc(name)}">${unit ? `<span>${esc(unit)}</span>` : ''}</span></div></div>`;
}

function moduleInspector(state, module) {
  if (!module) return `<div class="empty-list">${t('noModules')}</div>`;
  const params = state.params?.[module.id] || {};
  const controls = (module.controls || []).map(control => module.id === 'repair' && control.key === 'mode' ? {...control,type:'segmented'} : control);
  const modes = controls.filter(control => ['segmented','segments'].includes(control.type));
  const regular = controls.filter(control => !control.advanced && !['segmented','segments'].includes(control.type));
  const advanced = controls.filter(control => control.advanced);
  return `<div class="inspector-heading"><span class="module-icon">${icon(module.icon || 'wave',24)}</span><div class="inspector-heading-copy"><h2>${esc(text(module.name))}</h2><p>${esc(text(module.description))}</p></div><button type="button" class="icon-button" data-action="add-chain" data-id="${esc(module.id)}" title="${t('addToChain')}">${icon('plus',19)}</button></div>
    <div class="inspector-scroll"><div class="preset-select-row"><label for="module-preset">${t('preset')}</label><select id="module-preset" data-control="module-preset" data-module="${esc(module.id)}">${option('default','defaultPreset')}${(state.presets || []).filter(p=>p.moduleId === module.id).map(p=>`<option value="${esc(p.id)}">${esc(text(p.name))}</option>`).join('')}</select></div>
    ${modes.map(control=>controlHTML(control,module.id,params)).join('')}
    <div class="profile-box"><div class="profile-caption"><span>${t('regionProfile')}</span><span>${t('selectionProfile')}</span></div><div class="profile-display"><canvas id="profile-canvas" aria-label="${t('regionProfile')}"></canvas><span class="profile-empty" id="profile-empty">${t('noProfile')}</span></div></div>
    ${module.id === 'denoise' ? `<button type="button" class="wide-button" data-action="learn-profile">${language === 'fr' ? 'Apprendre le profil de bruit' : 'Learn noise profile'}</button>` : ''}
    ${regular.map(control=>controlHTML(control,module.id,params)).join('')}
    ${advanced.length ? `<details class="advanced-controls"><summary>${t('advanced')}</summary>${advanced.map(control=>controlHTML(control,module.id,params)).join('')}</details>` : ''}
    ${module.note ? `<p class="module-description-note">${esc(text(module.note))}</p>` : ''}</div>
    <div class="inspector-actions"><div class="processing-target"><label for="processing-target">${t('target')}</label><select id="processing-target" data-control="target">${option('selection','currentSelection')}${option('layer','activeLayer')}${option('project','entireProject')}</select>${icoButton('reset-parameters','undo','resetParameters')}</div><div class="action-row"><button type="button" data-action="preview">${icon('play',12)}${t('preview')}</button><button type="button" data-action="compare">${t('compare')}</button><button type="button" class="primary-button" data-action="apply">${t('apply')}</button></div></div>`;
}

function layerInspector(state) {
  const layer = (state.layers || []).find(item => item.id === state.activeLayerId);
  const title = `<div class="layer-properties-title">${icon('layers',18)}<h2>${t('layerProperties')}</h2></div>`;
  if (!layer) return title + `<div class="empty-list">${t('noLayer')}</div>`;
  const attributes = `data-id="${esc(layer.id)}"`;
  return title + `<div class="inspector-scroll"><div class="layer-property-name">${esc(text(layer.name))}</div><div class="layer-property-meta">${state.channelCount === 1 ? t('mono') : t('stereoLabel')} · ${t(layer.reference ? 'referenceLayer' : 'audioLayer')}</div>
    <label class="property-row">${t('gain')}<span class="parameter-value"><input type="number" data-layer-param="gain" ${attributes} min="-60" max="24" step="0.1" value="${Number(layer.gain || 0)}"><span>dB</span></span></label>
    <label class="property-row">${t('pan')}<span class="parameter-value"><input type="number" data-layer-param="pan" ${attributes} min="-100" max="100" step="1" value="${Number(layer.pan || 0)}"><span>%</span></span></label>
    <label class="property-row">${t('displayIntensity')}<span class="parameter-value"><input type="number" data-layer-param="displayIntensity" ${attributes} min="0" max="100" step="1" value="${Number(layer.displayIntensity ?? 100)}"><span>%</span></span></label>
    <label class="property-row">${t('invertPolarity')}<input type="checkbox" data-layer-param="polarity" ${attributes} ${layer.polarity ? 'checked' : ''}></label>
    <label class="property-row">${t('color')}<input type="color" class="layer-color-input" data-layer-param="color" ${attributes} value="${validColor(layer.color)}"></label></div>`;
}

function separationInspector(state) {
  const separation = state.separation || {mode:'components',source:'mix',quality:'balanced',strength:75,artifact:35,targets:['tonal','transient','noise'],destination:'layers'};
  const mode = separation.mode || 'components';
  const targets = mode === 'music' ? ['vocals','drums','bass','piano','guitar','other'] : mode === 'dialogue' ? ['primaryVoice','otherVoices','music','ambience','effects'] : ['tonal','transient','noise'];
  const available = mode === 'components' || mode === 'music' && state.stemEngineReady;
  const notice = mode === 'components' ? 'componentsNote' : mode === 'music' ? state.stemEngineReady ? 'musicNote' : 'musicUnavailable' : 'dialogueUnavailable';
  const attrs = key => `data-separation-param="${key}"`;
  return `<div class="inspector-scroll"><div class="separation-notice ${available ? '' : 'warning'}">${t(notice)}</div>
    <div class="parameter-inline"><label for="separation-mode">${t('sourceType')}</label><select id="separation-mode" ${attrs('mode')}>${option('music','music')}${option('dialogue','dialogue')}${option('components','components')}</select></div>
    <div class="parameter-inline"><label for="separation-source">${t('sourceAudio')}</label><select id="separation-source" ${attrs('source')}>${option('mix','projectMix')}${option('active','activeLayer')}${option('selection','currentSelection')}</select></div>
    <fieldset class="separation-targets"><legend>${t('targets')}</legend>${targets.map(target=>`<label><input type="checkbox" data-separation-target="${target}" ${(separation.targets || []).includes(target) ? 'checked' : ''}>${t(target)}</label>`).join('')}</fieldset>
    <div class="parameter-inline"><label for="separation-quality">${t('quality')}</label><select id="separation-quality" ${attrs('quality')}>${option('fast','fast')}${option('balanced','balanced')}${option('detailed','detailed')}</select></div>
    <label class="property-row">${t('separationStrength')}<span class="parameter-value"><input type="number" ${attrs('strength')} min="0" max="100" step="1" value="${Number(separation.strength ?? 75)}"><span>%</span></span></label>
    <label class="property-row">${t('artifactControl')}<span class="parameter-value"><input type="number" ${attrs('artifact')} min="0" max="100" step="1" value="${Number(separation.artifact ?? 35)}"><span>%</span></span></label>
    ${mode === 'music' ? `<p class="module-description-note">${t('demucsControls')}</p>` : ''}
    <div class="parameter-inline"><label for="separation-destination">${t('destination')}</label><select id="separation-destination" ${attrs('destination')}>${option('layers','layerStack')}${option('group','newGroup')}</select></div>
    <label class="parameter-check"><input type="checkbox" ${attrs('keepReference')} ${separation.keepReference !== false ? 'checked' : ''}>${t('keepReference')}</label>
    ${!available && mode === 'music' ? `<button type="button" class="wide-button" data-action="settings">${icon('settings',14)} ${t('settings')}</button>` : ''}</div>
    <div class="inspector-actions"><button type="button" class="primary-button separation-action" id="separate-button" data-action="separate" ${available && (separation.targets || []).length && !state.busy && state.duration ? '' : 'disabled'}>${t('separateAction')}</button></div>`;
}

function comparisonInspector() {
  return `<div class="layer-properties-title">${icon('compare',17)}<h2>${t('comparisonDetails')}</h2></div><div class="inspector-scroll"><div class="compare-detail-card"><h3><span class="compare-dot"></span>${t('original')}</h3><p>${t('originalDetail')}</p></div><div class="compare-detail-card"><h3><span class="compare-dot processed"></span>${t('processed')}</h3><p>${t('processedDetail')}</p></div><p class="compare-note">${t('comparisonNote')}</p><button type="button" class="wide-button" data-action="play-selection">${t('listenSelection')}</button></div>`;
}

function renderInspector(state, catalog) {
  const workspace = state.workspace || 'restore';
  const module = catalog.find(item => item.id === state.moduleId) || catalog[0];
  const selected = (state.layers || []).find(layer => layer.id === state.activeLayerId);
  const shapeKey = `${language}|${workspace}|${module?.id}|${JSON.stringify(module?.controls || [])}|${workspace === 'edit' ? `${state.activeLayerId}|${selected?.name}|${selected?.reference}` : ''}|${workspace === 'separate' ? `${state.separation?.mode}|${state.stemEngineReady}` : ''}|${(state.presets || []).length}`;
  if (cache.get('inspector-shape') !== shapeKey) {
    const markup = workspace === 'edit' ? layerInspector(state) : workspace === 'separate' ? separationInspector(state) : workspace === 'compare' ? comparisonInspector() : moduleInspector(state,module);
    fragment('inspector-content', markup, shapeKey);
    cache.set('inspector-shape', shapeKey);
    cache.delete('profile-data');
  }
  if (workspace === 'restore' && module) {
    const params = state.params?.[module.id] || {};
    for (const input of document.querySelectorAll('#inspector-content [data-param]')) {
      const control = (module.controls || []).find(item => (item.key ?? item.id) === input.dataset.param);
      const value = params[input.dataset.param] ?? control?.value ?? control?.default ?? 0;
      if (input.tagName === 'BUTTON') {
        input.classList.toggle('active', String(input.dataset.value) === String(value));
        input.setAttribute('aria-pressed', String(String(input.dataset.value) === String(value)));
      } else setValue(input, value);
      if (module.id === 'repair' && ['context','direction'].includes(input.dataset.param)) {
        input.disabled = (params.mode ?? 'attenuate') === 'attenuate';
        input.title = input.disabled ? (language === 'fr' ? 'Utilisé par les modes Remplacer et Interpoler.' : 'Used by Replace and Interpolate modes.') : '';
      }
    }
    setValue(document.getElementById('processing-target'), state.target || 'selection');
    const blocked = Boolean(state.busy) || !state.duration || module.available === false;
    for (const button of document.querySelectorAll('#inspector-content [data-action="apply"], #inspector-content [data-action="preview"]')) button.disabled = blocked;
    drawProfile(state.profile || []);
  }
  if (workspace === 'edit' && selected) {
    for (const input of document.querySelectorAll('#inspector-content [data-layer-param]')) {
      const key = input.dataset.layerParam;
      const fallback = key === 'displayIntensity' ? 100 : key === 'color' ? '#46c4df' : key === 'polarity' ? false : 0;
      setValue(input, selected[key] ?? fallback);
    }
  }
  if (workspace === 'separate') {
    const separation = state.separation || {};
    for (const input of document.querySelectorAll('#inspector-content [data-separation-param]')) {
      setValue(input, input.dataset.separationParam === 'keepReference' ? separation.keepReference !== false : separation[input.dataset.separationParam]);
      if (['strength','artifact'].includes(input.dataset.separationParam)) {
        input.disabled = separation.mode === 'music';
        input.title = input.disabled ? t('componentControlsOnly') : '';
      }
    }
    for (const input of document.querySelectorAll('#inspector-content [data-separation-target]')) setValue(input, (separation.targets || []).includes(input.dataset.separationTarget));
    const button = document.getElementById('separate-button');
    const available = separation.mode === 'components' || separation.mode === 'music' && state.stemEngineReady;
    if (button) button.disabled = !available || !(separation.targets || []).length || Boolean(state.busy) || !state.duration;
  }
}

function drawProfile(profile) {
  const canvas = document.getElementById('profile-canvas');
  if (!canvas) return;
  const empty = document.getElementById('profile-empty');
  const values = ArrayBuffer.isView(profile) || Array.isArray(profile) ? profile : [];
  if (empty) empty.hidden = values.length >= 2;
  const ratio = Math.min(window.devicePixelRatio || 1, 2);
  const width = Math.max(1, Math.round(canvas.clientWidth * ratio));
  const height = Math.max(1, Math.round(canvas.clientHeight * ratio));
  if (cache.get('profile-data') === profile && canvas.width === width && canvas.height === height) return;
  canvas.width = width;
  canvas.height = height;
  cache.set('profile-data', profile);
  const context = canvas.getContext('2d');
  context.clearRect(0,0,width,height);
  if (values.length < 2) return;
  let low = Infinity, high = -Infinity;
  for (const value of values) if (Number.isFinite(value)) { low = Math.min(low,value); high = Math.max(high,value); }
  const range = high - low || 1;
  context.beginPath();
  for (let x = 0; x < width; x++) {
    const index = Math.min(values.length - 1, Math.floor(x / Math.max(1,width - 1) * (values.length - 1)));
    const y = height - 4 * ratio - ((Number.isFinite(values[index]) ? values[index] : low) - low) / range * (height - 13 * ratio);
    if (x === 0) context.moveTo(x,y); else context.lineTo(x,y);
  }
  context.strokeStyle = '#d999f7';
  context.lineWidth = ratio;
  context.stroke();
  context.lineTo(width,height); context.lineTo(0,height); context.closePath();
  const gradient = context.createLinearGradient(0,0,0,height);
  gradient.addColorStop(0,'#cb8bee55'); gradient.addColorStop(1,'#cb8bee04');
  context.fillStyle = gradient; context.fill();
}

export function renderUI(state, catalog = []) {
  if (!mounted) mountUI();
  currentState = state;
  currentCatalog = catalog;
  language = state.language === 'en' ? 'en' : 'fr';
  if (language !== lastLanguage) { applyLanguage(); lastLanguage = language; cache.clear(); }
  const workspace = state.workspace || 'restore';
  const sourceMode = state.sourceMode || 'demo';
  const projectName = state.projectName || (language === 'fr' ? 'Sans titre' : 'Untitled');
  setText('project-name', projectName);
  setText('project-tab-name', projectName);
  document.getElementById('dirty-indicator').hidden = !state.dirty;
  setValue(document.getElementById('source-mode'), sourceMode);
  setValue(document.getElementById('layout-select'), workspace);
  setValue(document.getElementById('module-search'), state.search || '');
  setActive('[data-action="workspace"][data-value]', workspace);
  setActive('[data-action="view"][data-value]', state.view || 'combined');
  setActive('[data-action="language"]', language);
  setActive('[data-action="tool"]', state.tool || 'rectangle');
  setActive('[data-action="library-tab"]', state.libraryTab || 'modules');
  setActive('[data-action="filter"]', state.filter || 'all');
  setActive('[data-action="selection-mode"]', state.selectionMode || 'replace');
  setActive('[data-action="snapshot"]', state.snapshot || (state.comparison?.snapshot === 'original' ? 'a' : 'b'));
  const tool = tools.find(item => item[0] === state.tool) || tools[3];
  fragment('active-tool-icon', icon(tool[1],14));
  setText('active-tool-name', t(tool[2]));
  const comparison = state.comparison || {};
  document.getElementById('comparison-toolbar').hidden = workspace !== 'compare';
  setActive('[data-action="comparison-snapshot"]', comparison.snapshot || 'processed');
  setValue(document.getElementById('comparison-layout'), comparison.layout || 'side-by-side');
  setValue(document.querySelector('[data-control="comparison-linked"]'), comparison.linked !== false);
  setValue(document.querySelector('[data-control="comparison-level-matched"]'), comparison.levelMatched);
  setValue(document.querySelector('[data-control="comparison-difference"]'), comparison.difference);
  setValue(document.querySelector('[data-control="comparison-selection"]'), comparison.selection);
  setValue(document.getElementById('selection-feather'), state.selection?.feather ?? state.feather ?? 12);
  setValue(document.getElementById('layer-view'), state.layerView || 'selected');
  setValue(document.querySelector('[data-control="blend"]'), state.blend ?? 65);
  renderModuleList(state,catalog);
  renderLayers(state);
  renderInspector(state,catalog);
  const selection = state.selection || {};
  setValue(document.getElementById('selection-start'), formatTime(selection.start || 0));
  setValue(document.getElementById('selection-end'), formatTime(selection.end || 0));
  setValue(document.getElementById('selection-duration'), formatTime((selection.end || 0) - (selection.start || 0)));
  setValue(document.getElementById('selection-low'), Number(selection.low ?? 20).toFixed(0));
  setValue(document.getElementById('selection-high'), Number(selection.high ?? (state.sampleRate || 48000) / 2).toFixed(0));
  document.getElementById('selection-low').max = String((state.sampleRate || 48000) / 2);
  document.getElementById('selection-high').max = String((state.sampleRate || 48000) / 2);
  setText('time-position', formatTime(state.position || 0));
  setText('project-duration', formatTime(state.duration || 0));
  setText('overview-duration', formatTime(state.duration || 0));
  const play = document.getElementById('transport-play');
  const playState = Boolean(state.playing);
  if (cache.get('playing') !== playState) { play.innerHTML = icon(playState ? 'pause' : 'play'); cache.set('playing',playState); }
  play.title = t(playState ? 'pause' : 'play');
  play.setAttribute('aria-label',play.title);
  play.setAttribute('aria-pressed',String(playState));
  play.classList.toggle('active',playState);
  play.disabled = !state.duration;
  const loop = document.getElementById('loop-button');
  loop.classList.toggle('active',Boolean(state.loop)); loop.setAttribute('aria-pressed',String(Boolean(state.loop)));
  const bypass = document.getElementById('bypass-button');
  bypass.classList.toggle('active',!state.bypass); bypass.setAttribute('aria-pressed',String(Boolean(state.bypass)));
  bypass.title = state.bypass ? (language==='fr'?'Bypass actif — réactiver les traitements':'Bypass active — enable processing') : (language==='fr'?'Traitements actifs — écouter l’original':'Processing active — hear the original');
  bypass.setAttribute('aria-label',bypass.title);
  setValue(document.getElementById('output-gain'), Number(state.outputGain || 0).toFixed(1));
  setValue(document.getElementById('audition-mode'), state.audition || 'normal');
  const historyIndex = state.historyIndex ?? (state.history || []).length - 1;
  document.getElementById('undo-button').disabled = Boolean(state.busy) || !(state.canUndo ?? historyIndex > 0);
  document.getElementById('redo-button').disabled = Boolean(state.busy) || historyIndex >= (state.history || []).length - 1;
  const sourceKey = sourceMode === 'file' ? 'fileSession' : sourceMode === 'capture' ? 'captureSession' : 'demoSession';
  setText('header-session-badge',t(sourceKey));
  setText('footer-session-badge',t(sourceKey));
  document.getElementById('capture-stop').hidden = !state.capturing;
  setText('status-source',t(sourceMode === 'file' ? 'file' : sourceMode === 'capture' ? 'capture' : 'demo'));
  setText('status-format',`${Number(((state.sampleRate || 48000) / 1000).toFixed(1))} kHz · ${state.bitDepth || 32} bit`);
  setText('status-channels',state.channelCount === 1 ? t('mono') : state.channelCount > 2 ? `${state.channelCount} ch` : t('stereoLabel'));
  setText('status-message',state.busy ? text(state.busy.label) || t('loading') : text(state.status) || t('ready'));
  const markers = (state.markers || []).length;
  setText('marker-count',markers ? `◆ ${markers} ${t('marker')}${markers > 1 ? 's' : ''}` : '');
  document.getElementById('empty-canvas').hidden = Boolean(state.duration);
  const progress = document.getElementById('progress-line');
  progress.hidden = !state.busy;
  document.getElementById('cancel-processing').hidden = !state.busy;
  if (state.busy) {
    const amount = Number(state.busy.progress || 0);
    progress.style.setProperty('--progress', `${Math.max(1,Math.min(100,amount <= 1 ? amount * 100 : amount))}%`);
  }
  if (state.version) setText('version-tag',state.version.startsWith('v') ? state.version : `v${state.version}`);
  if (state.meters) {
    const levels = Array.isArray(state.meters) ? state.meters : [state.meters.left,state.meters.right];
    for (let channel = 0; channel < 2; channel++) {
      const level = Math.max(0, Math.min(1, Number(levels[channel] ?? levels[0] ?? 0)));
      const decibels = level > 0 ? 20 * Math.log10(level) : -72;
      document.getElementById(channel ? 'meter-right' : 'meter-left').style.width = `${Math.max(0,Math.min(100,(decibels + 60) / 60 * 100))}%`;
    }
  }
}

function closeMenus(except = '') {
  for (const trigger of document.querySelectorAll('[data-menu]')) {
    if (trigger.dataset.menu === except) continue;
    trigger.setAttribute('aria-expanded','false');
    const dropdown = document.getElementById(`menu-${trigger.dataset.menu}`);
    if (dropdown) dropdown.hidden = true;
  }
}

function toggleLibrary() {
  const shell = document.getElementById('workspace-shell');
  if (!shell) return;
  if (window.innerWidth <= 1270) shell.classList.toggle('browser-overlay-open');
  else shell.classList.toggle('library-collapsed');
  window.dispatchEvent(new Event('resize'));
}

function attachLocalInteractions() {
  document.addEventListener('click', event => {
    const target = event.target instanceof Element ? event.target : null;
    if (!target) return;
    const trigger = target.closest('[data-menu]');
    if (trigger) {
      const open = trigger.getAttribute('aria-expanded') === 'true';
      closeMenus(trigger.dataset.menu);
      trigger.setAttribute('aria-expanded',String(!open));
      const dropdown = document.getElementById(`menu-${trigger.dataset.menu}`);
      if (dropdown) dropdown.hidden = open;
      return;
    }
    if (!target.closest('.dropdown-menu') || target.closest('[data-action], [data-ui-action]')) closeMenus();
    const action = target.closest('[data-ui-action]');
    if (action) {
      const shell = document.getElementById('workspace-shell');
      switch (action.dataset.uiAction) {
        case 'toggle-library': toggleLibrary(); break;
        case 'toggle-dock': shell?.classList.toggle('dock-collapsed'); window.dispatchEvent(new Event('resize')); break;
        case 'reset-layout':
          shell?.classList.remove('library-collapsed','dock-collapsed','browser-overlay-open');
          shell?.style.removeProperty('--library-size'); shell?.style.removeProperty('--dock-size');
          dockMode = 'all';
          document.getElementById('right-dock').dataset.dockMode = dockMode;
          setActive('[data-ui-action="dock-tab"]',dockMode);
          window.dispatchEvent(new Event('resize'));
          break;
        case 'dock-tab':
          dockMode = action.dataset.value || 'all';
          document.getElementById('right-dock').dataset.dockMode = dockMode;
          setActive('[data-ui-action="dock-tab"]',dockMode);
          window.dispatchEvent(new Event('resize'));
          drawProfile(currentState.profile || []);
          break;
        case 'category': {
          const category = action.dataset.category;
          if (collapsedCategories.has(category)) collapsedCategories.delete(category); else collapsedCategories.add(category);
          action.setAttribute('aria-expanded',String(!collapsedCategories.has(category)));
          break;
        }
        case 'close-dialog': closeDialog(); break;
      }
    }
    if (target.closest('[data-action="module"]') && window.innerWidth <= 1270) document.getElementById('workspace-shell')?.classList.remove('browser-overlay-open');
    const dialog = document.getElementById('app-dialog');
    if (target === dialog) {
      const bounds = dialog.getBoundingClientRect();
      if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) closeDialog();
    }
  });
  document.addEventListener('input', event => {
    const input = event.target;
    if (!(input instanceof HTMLInputElement)) return;
    if (input.id === 'layer-search') { layerSearch = input.value; renderLayers(currentState); }
    if (input.dataset.param && ['range','number'].includes(input.type)) {
      const min = Number(input.min || 0), max = Number(input.max || 100);
      const fill = Math.max(0, Math.min(100,(Number(input.value) - min) / (max - min || 1) * 100));
      input.style.setProperty('--fill',`${fill}%`);
      for (const peer of document.querySelectorAll('#inspector-content [data-param]')) {
        if (peer !== input && peer.dataset.param === input.dataset.param && peer.dataset.module === input.dataset.module && ['range','number'].includes(peer.type)) {
          peer.value = input.value;
          peer.style.setProperty('--fill',`${fill}%`);
        }
      }
    }
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape') closeMenus();
    const grip = event.target instanceof Element ? event.target.closest('[data-ui-resize]') : null;
    if (grip && ['ArrowLeft','ArrowRight'].includes(event.key)) {
      event.preventDefault();
      const isLibrary = grip.dataset.uiResize === 'library';
      const delta = (event.key === 'ArrowRight' ? 10 : -10) * (isLibrary ? 1 : -1);
      const width = Math.max(isLibrary ? 185 : 260, Math.min(isLibrary ? 355 : 520, grip.parentElement.clientWidth + delta));
      document.getElementById('workspace-shell')?.style.setProperty(isLibrary ? '--library-size' : '--dock-size',`${width}px`);
      window.dispatchEvent(new Event('resize'));
    }
  });
  document.addEventListener('pointerdown', event => {
    const grip = event.target instanceof Element ? event.target.closest('[data-ui-resize]') : null;
    if (!grip || event.button !== 0) return;
    const panel = grip.parentElement;
    activeResize = {kind:grip.dataset.uiResize, x:event.clientX, width:panel.clientWidth, scale:Number.parseFloat(document.body.style.zoom) || 1, grip};
    grip.classList.add('dragging');
    grip.setPointerCapture?.(event.pointerId);
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';
    event.preventDefault();
  });
  document.addEventListener('pointermove', event => {
    if (!activeResize) return;
    const delta = (event.clientX - activeResize.x) / activeResize.scale;
    const isLibrary = activeResize.kind === 'library';
    const min = isLibrary ? 185 : 260;
    const max = isLibrary ? 355 : Math.min(520,window.innerWidth * .4);
    const width = Math.max(min,Math.min(max,activeResize.width + (isLibrary ? delta : -delta)));
    document.getElementById('workspace-shell')?.style.setProperty(isLibrary ? '--library-size' : '--dock-size',`${width}px`);
    window.dispatchEvent(new Event('resize'));
  });
  const stopResize = () => {
    if (!activeResize) return;
    activeResize.grip.classList.remove('dragging');
    activeResize = null;
    document.body.style.cursor = '';
    document.body.style.userSelect = '';
    window.dispatchEvent(new Event('resize'));
    drawProfile(currentState.profile || []);
  };
  document.addEventListener('pointerup',stopResize);
  document.addEventListener('pointercancel',stopResize);
  document.addEventListener('dragstart', event => {
    const row = event.target instanceof Element ? event.target.closest('[data-reorder-id]') : null;
    if (!row) return;
    draggingItem = {kind:row.dataset.reorderKind,id:row.dataset.reorderId};
    event.dataTransfer?.setData('application/x-liberty-item',JSON.stringify(draggingItem));
    if (event.dataTransfer) event.dataTransfer.effectAllowed = 'move';
    row.classList.add('dragging-layer');
  });
  document.addEventListener('dragover', event => {
    const row = event.target instanceof Element ? event.target.closest('[data-reorder-id]') : null;
    if (!draggingItem || !row || row.dataset.reorderKind !== draggingItem.kind) return;
    event.preventDefault();
    if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';
    for (const item of document.querySelectorAll('.layer-drop-target')) item.classList.remove('layer-drop-target');
    row.classList.add('layer-drop-target');
  });
  document.addEventListener('drop', event => {
    const row = event.target instanceof Element ? event.target.closest('[data-reorder-id]') : null;
    if (!draggingItem || !row || row.dataset.reorderKind !== draggingItem.kind) return;
    event.preventDefault();
    event.stopPropagation();
    const beforeId = row.dataset.reorderId;
    if (beforeId !== draggingItem.id) document.dispatchEvent(new CustomEvent('liberty-reorder',{detail:{...draggingItem,beforeId}}));
    draggingItem = null;
    for (const item of document.querySelectorAll('.dragging-layer,.layer-drop-target')) item.classList.remove('dragging-layer','layer-drop-target');
  });
  document.addEventListener('dragend', () => {
    draggingItem = null;
    for (const item of document.querySelectorAll('.dragging-layer,.layer-drop-target')) item.classList.remove('dragging-layer','layer-drop-target');
  });
  window.addEventListener('resize', () => {
    if (window.innerWidth > 1270) document.getElementById('workspace-shell')?.classList.remove('browser-overlay-open');
  });
}

export function showDialog(title, html) {
  const dialog = document.getElementById('app-dialog');
  if (!dialog) return null;
  setText('dialog-title',title);
  document.getElementById('dialog-content').innerHTML = html;
  closeMenus();
  if (!dialog.open) {
    if (typeof dialog.showModal === 'function') dialog.showModal();
    else dialog.setAttribute('open','');
  }
  return dialog;
}

export function closeDialog() {
  const dialog = document.getElementById('app-dialog');
  if (!dialog) return;
  if (typeof dialog.close === 'function') dialog.close();
  else dialog.removeAttribute('open');
}

export function toast(message, duration = 5000) {
  const region = document.getElementById('toast-region');
  if (!region) return;
  const element = document.createElement('div');
  element.className = 'toast';
  element.textContent = String(message);
  region.append(element);
  while (region.children.length > 4) region.firstElementChild.remove();
  window.setTimeout(() => element.remove(),Math.max(1500,duration));
}
