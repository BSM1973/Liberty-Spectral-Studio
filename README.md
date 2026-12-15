# Liberty Spectral Studio

Éditeur spectral et outil de restauration audio de **Liberty Music Software**.

La version **0.1.3** reconstruit l’interface des six captures fournies : navigateur de modules à gauche, éditeur central, calques et inspecteur à droite, transport en bas, espaces **Édition / Restauration / Séparation / Comparaison**, français et anglais. Le traitement porte sur les véritables échantillons audio. Le fichier de démonstration est un signal synthétique généré localement, pas une voix enregistrée.

![Interface reconstruite de Liberty Spectral Studio](docs/ui-preview.png)

## Nouveautés 0.1.3

- L’application autonome possède une icône native reprenant les cinq barres audio cyan de Liberty Music Software sur fond bleu nuit.
- L’icône est intégrée aux ressources de l’application macOS et de l’exécutable Windows, pour le Dock, le Finder, l’Explorateur et les raccourcis.
- Le dessin vectoriel et les fichiers PNG de 1024 et 256 pixels sont conservés dans `assets/` pour les futures adaptations.

## Fonctionnalités conservées de la version 0.1.2

- L’application autonome macOS et Windows dispose d’une commande **Affichage → Plein écran** et d’un bouton dans la barre supérieure. La même commande permet de revenir à la fenêtre normale.
- La séparation intégrée conserve les composantes **tonales, transitoires et résiduelles**, avec leurs réglages de qualité, d’intensité, d’artefacts et de destination.
- L’option de séparation musicale par moteur externe, sa configuration et ses scripts d’installation ont été retirés. Aucune installation supplémentaire n’est proposée dans le logiciel.

## Correctifs conservés de la version 0.1.1

- Le bouton de bypass bascule immédiatement entre le signal traité et l’original, avec un court fondu, sans arrêt ni remise à zéro du transport. La sélection, la boucle et le gain de sortie restent conservés.
- Les deux signaux sont conservés dans le rappel de session DAW. Les états de la version précédente restent lisibles.
- Le titre et le sous-titre du Guide de réparation restent dans leur bouton, y compris avec une interface agrandie.
- Les archives natives contiennent leur version, le commit source, le run de compilation et un contrôle SHA-256 pour leur import dans le Liberty Release Center, sans recompilation de distribution.

## Télécharger une compilation

Ouvrir [Actions → Build and verify](https://github.com/BSM1973/Liberty-Spectral-Studio/actions/workflows/build.yml), sélectionner une exécution réussie et télécharger son artefact :

- **macOS universal** : application autonome, AU et VST3, pour Apple Silicon et Intel.
- **Windows x64** : application autonome et VST3.
- **UI verification** : captures et compte rendu des tests du parcours audio.

Ce sont des compilations de développement. La signature de distribution, la notarisation et la qualification dans les DAW sur machines physiques restent des étapes distinctes. Les artefacts sont créés seulement lorsque les jobs correspondants réussissent.

## Ce qui fonctionne

| Domaine | Fonctionnement actuel |
|---|---|
| Import | WAV PCM / flottant, mono et stéréo ; AIFF et FLAC via le lecteur natif. Le navigateur peut décoder des formats supplémentaires selon son moteur. |
| Affichage | Forme d’onde, spectrogramme STFT calculé, vue combinée, aperçu global, zoom temporel et fréquentiel. |
| Sélection | Rectangle, temps, fréquence, lasso logarithmique, pinceau, harmoniques et ajout/soustraction de régions. |
| Traitements | Réparation spectrale, débruitage, ronflement, clics, crépitements, écrêtage, filtres voix, réduction de queues de réverbération, plosives, de-esser, niveau RMS, EQ quatre bandes, gain, normalisation, fondus, gate, canaux et composante continue. |
| Calques | Gain, panoramique, polarité, visibilité, mute/solo, duplication, ordre, import de référence et mixage. |
| Séparation intégrée | Composantes tonales, transitoires et résiduelles par masques spectraux HPSS. Les composantes peuvent être recombinées pour retrouver le signal source. |
| Écoute | Original, résultat, différence, sélection et boucle. Dans AU/VST3, la préécoute est envoyée à la sortie du plugin. |
| Projets | Historique audio, annuler/rétablir, préréglages, chaînes, marqueurs et fichiers `.lss` contenant les calques audio. |
| Export | WAV 16 bits, 24 bits ou 32 bits flottants, plage entière ou sélection, fréquence d’échantillonnage et dithering entier. |
| Capture | Entrée de l’hôte dans le plugin ; microphone dans l’aperçu navigateur si autorisé. Limite de capture : 60 secondes. |
| Plein écran | Fenêtre native de l’application autonome macOS et Windows. Le bouton et la commande sont absents des versions AU/VST3 et de l’aperçu navigateur. |

### Portée des algorithmes

Les modules de nettoyage de voix, de souffle, de vent et de réverbération sont des traitements DSP classiques. Ils ne sont pas présentés comme une copie des moteurs propriétaires de RX ou SpectraLayers. La séparation de plusieurs locuteurs n’est pas intégrée et l’interface l’indique.

Le module **Niveau moyen RMS** mesure et ajuste le RMS et les crêtes d’échantillons. Il ne prétend pas mesurer les LUFS BS.1770 ni les crêtes inter-échantillons. Le débruitage peut apprendre un profil réel sur la sélection. Une reconstruction après écrêtage ou suppression spectrale ne peut pas garantir la récupération exacte des informations perdues.

La limite d’import est de 256 Mo de PCM par source, en mono ou stéréo. Les traitements sont effectués hors ligne dans un worker ; l’entrée de l’hôte traverse le plugin lorsqu’aucune préécoute n’est lancée. Cette première version n’est pas un remplacement de traitement temps réel pour chacun des modules de restauration.

## Premier essai

1. Ouvrir un fichier avec **Fichier → Ouvrir** ou le déposer sur l’éditeur.
2. Sélectionner une zone dans le spectrogramme ; régler ses bornes sous l’éditeur.
3. Choisir un module et ses paramètres dans **Restauration**.
4. Utiliser **Aperçu**, puis **Appliquer**. Le résultat est enregistré dans l’historique.
5. Écouter l’original, le résultat ou le contenu retiré ; exporter le WAV.
6. Utiliser **Enregistrer le projet** pour conserver tous les calques et réglages dans un fichier `.lss`.

Le rappel d’une session DAW conserve le mix chargé, sa référence originale, le bypass et les paramètres d’interface. Le fichier `.lss` est le format de rappel complet des calques, sources et sélections.

### Plein écran dans l’application autonome

Utiliser **Affichage → Plein écran** ou le bouton d’agrandissement dans la barre supérieure. **F11** bascule le plein écran ; sur macOS, **Ctrl+Cmd+F** est également disponible. **Échap** revient à la fenêtre normale lorsqu’aucun menu ou dialogue n’est ouvert. Le libellé et l’icône du bouton suivent l’état réel de la fenêtre.

Dans un DAW, la fenêtre du plugin reste gérée par l’hôte ; aucune commande de plein écran de l’application autonome n’y est affichée.

## Développement

### Tests du moteur

```bash
npm test
cmake -S . -B build-core -DLIBERTY_CORE_TESTS_ONLY=ON -DCMAKE_BUILD_TYPE=Release
cmake --build build-core --config Release
ctest --test-dir build-core -C Release --output-on-failure
```

### Interface dans un navigateur

```bash
npm run preview
```

Ouvrir `http://localhost:8765`. Aucun service distant n’est nécessaire pour le traitement classique. L’aperçu navigateur emploie la même interface et le même DSP que l’éditeur embarqué ; l’écoute native utilise le pont JUCE pour atteindre la sortie du DAW.

### Test du parcours complet

```bash
npm ci
npx playwright install chromium
npm run test:ui
```

Le test ouvre les quatre espaces, importe un véritable WAV, applique un gain, mesure le PCM obtenu, annule, exporte et relit le WAV, vérifie les préréglages et la recomposition HPSS. Les captures sont écrites dans `artifacts/ui/`.

### Compilation native

```bash
cmake -S . -B build -DCMAKE_BUILD_TYPE=Release
cmake --build build --config Release --parallel 3
```

JUCE **8.0.6** est épinglé à son commit vérifié. Sur macOS, ajouter `-DCMAKE_OSX_ARCHITECTURES="arm64;x86_64"` pour une compilation universelle. Sur Windows, WebView2 et son SDK de compilation sont nécessaires ; le workflow fournit la configuration exacte.

## Vérification

- Tests JavaScript des traitements, des masques de sélection, des codecs WAV et du mixage.
- Parcours navigateur avec import, traitement de gain mesuré, annulation exacte, export/lecture du WAV, réouverture de projet `.lss` et séparation HPSS.
- Contrôles de l’absence de configuration d’un moteur externe et du contrat de plein écran avec un pont natif simulé. Ce dernier contrôle vérifie les commandes et leur affichage ; il ne valide pas une fenêtre macOS ou Windows réelle.
- Tests natifs C++ du transport, des boucles et de la conversion de fréquence d’échantillonnage.

Les résultats macOS et Windows sont consultables dans Actions. Une réussite de compilation ne remplace pas les essais dans une DAW sur machine physique.

## Organisation

- `web/` : interface embarquée, éditeur spectral, DSP, codecs WAV, transport et gestion de projet.
- `Source/` : plugin JUCE, routage audio, capture, rappel de session et pont natif.
- `tests/` : régressions DSP, I/O, transport C++ et parcours navigateur.
- `scripts/` : intégration des ressources de l’interface.
- `docs/reference/` : les six captures de référence fournies par le propriétaire du projet.

## Dépendances et références

- [JUCE — licence et conditions](https://github.com/juce-framework/JUCE/blob/8.0.6/LICENSE.md) : le framework natif conserve ses propres conditions de licence. Aucune licence commerciale JUCE n’est fournie par ce dépôt.
- [Playwright](https://github.com/microsoft/playwright) : tests de développement uniquement.

Le code applicatif original et l’identité Liberty Music Software appartiennent à leur titulaire. La présence publique du dépôt n’ajoute pas de licence de redistribution aux fichiers applicatifs.
