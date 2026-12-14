/* End-to-end checks of the shipped interface and real PCM path. No DSP mocks.
   The separate native-window fixture below verifies only the bridge/UI contract,
   not an operating-system window or native fullscreen animation. */
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { encodeWav, decodeWav } from '../web/audio.mjs';
import { verifyNativeWindowUI } from './native-window-ui.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const webRoot = path.join(root, 'web');
const output = path.join(root, 'artifacts', 'ui');
const url = process.env.LIBERTY_UI_URL || process.env.BASE_URL || 'http://127.0.0.1:8765/';
const executablePath = process.env.LIBERTY_CHROMIUM_PATH || process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE || process.env.PLAYWRIGHT_EXECUTABLE_PATH || process.env.CHROMIUM_EXECUTABLE_PATH || process.env.BROWSER_EXECUTABLE_PATH;
const launchArgs = process.env.LIBERTY_CHROMIUM_ARGS ? JSON.parse(process.env.LIBERTY_CHROMIUM_ARGS) : ['--no-sandbox', '--disable-dev-shm-usage'];
const pageErrors = [], consoleErrors = [], results = [];
let server, browser, page;

async function ensureServer() {
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(2000) });
    if (response.ok) return;
  } catch { /* Start a local static server when the caller has not started one. */ }
  const parsed = new URL(url);
  assert.ok(['127.0.0.1', 'localhost'].includes(parsed.hostname), 'Automatic test server is limited to loopback.');
  const mime = { '.html': 'text/html; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.wav': 'audio/wav' };
  server = createServer(async (request, response) => {
    try {
      const requestPath = decodeURIComponent(new URL(request.url, url).pathname);
      const file = path.resolve(webRoot, `.${requestPath === '/' ? '/index.html' : requestPath}`);
      if (!file.startsWith(`${webRoot}${path.sep}`)) { response.writeHead(403); response.end(); return; }
      const data = await readFile(file);
      response.writeHead(200, { 'Content-Type': mime[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
      response.end(data);
    } catch { response.writeHead(404); response.end('Not found'); }
  });
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(Number(parsed.port || 80), parsed.hostname, resolve);
  });
}

async function step(name, work) {
  const started = Date.now();
  try {
    const detail = await work();
    results.push({ name, status: 'passed', durationMs: Date.now() - started, detail });
    console.log(`PASS ${name}`);
    return detail;
  } catch (error) {
    results.push({ name, status: 'failed', durationMs: Date.now() - started, error: error.message });
    throw error;
  }
}

async function waitReady(predicate = null) {
  await page.waitForFunction(() => window.liberty && !window.liberty.state.busy && window.liberty.state.duration > 0 && window.liberty.getAnalysis()?.frames > 0, null, { timeout: 180000 });
  if (predicate) await page.waitForFunction(predicate, null, { timeout: 30000 });
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
}

async function workspace(name) {
  await page.locator(`.workspace-tabs [data-action="workspace"][data-value="${name}"]`).click();
  await page.waitForFunction(name => window.liberty.state.workspace === name, name);
}

async function selectModule(id) {
  await workspace('restore');
  await page.locator('[data-action="library-tab"][data-value="modules"]').click();
  await page.locator(`.module-open[data-action="module"][data-id="${id}"]`).click();
  await page.waitForFunction(id => window.liberty.state.moduleId === id && window.liberty.state.workspace === 'restore', id);
}

async function setNumber(key, value) {
  const input = page.locator(`#inspector-content input[type="number"][data-param="${key}"]`);
  await input.fill(String(value));
  await input.press('Tab');
  await page.waitForFunction(({ key, value }) => Number(window.liberty.state.params[window.liberty.state.moduleId][key]) === value, { key, value });
}

async function checkBounds(name) {
  const bounds = await page.evaluate(() => {
    const viewport = { width: window.innerWidth, height: window.innerHeight };
    const selectors = ['.app-header', '.header-controls', '.project-toolbar', '.workspace-tabs', '#main-canvas-wrap', '.right-dock', '.transport', '.status-bar', '#transport-play', '#output-gain'];
    if (window.liberty.state.workspace === 'restore') selectors.push('#inspector-content [data-action="apply"]');
    if (window.liberty.state.workspace === 'separate') selectors.push('#separate-button');
    return {
      viewport, scrollWidth: document.documentElement.scrollWidth,
      elements: selectors.map(selector => {
        const element = document.querySelector(selector);
        if (!element) return { selector, missing: true };
        const rect = element.getBoundingClientRect();
        return { selector, x: rect.x, y: rect.y, right: rect.right, bottom: rect.bottom, width: rect.width, height: rect.height, visible: getComputedStyle(element).display !== 'none' && getComputedStyle(element).visibility !== 'hidden' };
      }),
    };
  });
  assert.ok(bounds.scrollWidth <= bounds.viewport.width + 1, `${name}: horizontal document overflow (${bounds.scrollWidth} > ${bounds.viewport.width})`);
  for (const element of bounds.elements) {
    assert.ok(!element.missing, `${name}: ${element.selector} is missing`);
    assert.ok(element.visible && element.width > 0 && element.height > 0, `${name}: ${element.selector} is hidden or empty`);
    assert.ok(element.x >= -1 && element.y >= -1 && element.right <= bounds.viewport.width + 1 && element.bottom <= bounds.viewport.height + 1, `${name}: ${element.selector} is outside the viewport: ${JSON.stringify(element)}`);
  }
  const canvas = bounds.elements.find(element => element.selector === '#main-canvas-wrap');
  const dock = bounds.elements.find(element => element.selector === '.right-dock');
  assert.ok(canvas.width >= 550, `${name}: editing canvas is too narrow (${canvas.width} px)`);
  assert.ok(canvas.height >= 120, `${name}: editing canvas is too short (${canvas.height} px)`);
  assert.ok(dock.x >= bounds.viewport.width - 520 && dock.width <= 520, `${name}: inspector does not occupy its right-hand dock (${JSON.stringify(dock)})`);
  return bounds;
}

function fixtureAudio() {
  const sampleRate = 48000, frames = 36000;
  let seed = 997;
  const left = new Float32Array(frames), right = new Float32Array(frames);
  for (let i = 0; i < frames; i++) {
    const time = i / sampleRate;
    seed = (Math.imul(seed, 1664525) + 1013904223) | 0;
    const noise = seed / 2147483648;
    const transient = i > 9500 && i < 9800 ? 0.13 * noise * Math.exp(-(i - 9500) / 160) : 0;
    const tone = 0.17 * Math.sin(2 * Math.PI * 330 * time) + 0.06 * Math.sin(2 * Math.PI * 990 * time);
    left[i] = tone + noise * 0.002 + transient;
    right[i] = tone * 0.8 + noise * 0.0015 + transient * 0.6;
  }
  return { channels: [left, right], sampleRate, frames, name: 'ui-smoke-tone.wav' };
}

async function pcmComparison(referenceName, gain = 1) {
  return page.evaluate(({ referenceName, gain }) => {
    const original = window[referenceName], current = window.liberty.getMix();
    let maxError = 0, sourcePower = 0, outputPower = 0, count = 0;
    const shapeMatches = current.length === original.length && current.every((channel, c) => channel.length === original[c].length);
    if (!shapeMatches) return { shapeMatches };
    for (let c = 0; c < current.length; c++) for (let i = 0; i < current[c].length; i++) {
      if (!Number.isFinite(current[c][i])) return { finite: false, shapeMatches };
      maxError = Math.max(maxError, Math.abs(current[c][i] - original[c][i] * gain));
      sourcePower += original[c][i] ** 2;
      outputPower += current[c][i] ** 2;
      count++;
    }
    return { shapeMatches, finite: true, maxError, ratio: Math.sqrt(outputPower / Math.max(1e-30, sourcePower)), sourceRms: Math.sqrt(sourcePower / count), outputRms: Math.sqrt(outputPower / count) };
  }, { referenceName, gain });
}

await mkdir(output, { recursive: true });
try {
  await ensureServer();
  assert.ok(Array.isArray(launchArgs) && launchArgs.every(argument => typeof argument === 'string'), 'LIBERTY_CHROMIUM_ARGS must contain a JSON array of arguments.');
  browser = await chromium.launch({ headless: true, ...(executablePath ? { executablePath } : {}), args: launchArgs });
  const context = await browser.newContext({ viewport: { width: 1868, height: 1126 }, deviceScaleFactor: 1, acceptDownloads: true });
  page = await context.newPage();
  page.setDefaultTimeout(20000);
  page.on('pageerror', error => pageErrors.push(error.message));
  page.on('console', message => { if (message.type() === 'error' && !message.text().includes('favicon.ico')) consoleErrors.push(message.text()); });

  await step('Boot the real application and analyze the 84-second demonstration', async () => {
    await page.goto(url, { waitUntil: 'domcontentloaded' });
    await waitReady();
    const initial = await page.evaluate(() => ({ duration: window.liberty.state.duration, busy: window.liberty.state.busy, layers: window.liberty.state.layers.length, analysisFrames: window.liberty.getAnalysis().frames, sampleRate: window.liberty.state.sampleRate }));
    assert.equal(initial.duration, 84);
    assert.equal(initial.busy, null);
    assert.equal(initial.layers, 4);
    assert.equal(initial.sampleRate, 48000);
    assert.ok(initial.analysisFrames > 100, 'Actual spectral analysis is missing');
    assert.deepEqual(pageErrors, []);
    await checkBounds('restore');
    await page.screenshot({ path: path.join(output, 'restore.png') });
    return initial;
  });

  await step('Switch through the four workspaces with populated contextual panels', async () => {
    await workspace('edit');
    assert.ok(await page.locator('#inspector-content [data-layer-param="gain"]').isVisible());
    await checkBounds('edit');
    await page.screenshot({ path: path.join(output, 'edit.png') });
    await workspace('separate');
    assert.ok(await page.locator('#separation-mode').isVisible());
    assert.equal(await page.locator('[data-separation-target]').count(), 3);
    assert.equal(await page.locator('#separate-button').isDisabled(), false);
    await checkBounds('separate');
    await page.screenshot({ path: path.join(output, 'separate.png') });
    await workspace('compare');
    assert.ok(await page.locator('#comparison-toolbar').isVisible());
    assert.ok(await page.locator('.compare-detail-card').count() === 2);
    await checkBounds('compare');
    await page.screenshot({ path: path.join(output, 'compare.png') });
    await workspace('restore');
    assert.ok(await page.locator('#inspector-content [data-action="apply"]').isVisible());
  });

  await step('Switch FR/EN and keep all essential controls on screen at 1100×720', async () => {
    await page.locator('[data-action="language"][data-value="en"]').click();
    await page.waitForFunction(() => document.documentElement.lang === 'en' && window.liberty.state.language === 'en');
    assert.match(await page.locator('.editor-titlebar h1').innerText(), /Spectral Editor/);
    assert.match(await page.locator('#inspector-content [data-action="apply"]').innerText(), /Apply/);
    await page.setViewportSize({ width: 1100, height: 720 });
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    const bounds = await checkBounds('compact');
    await page.screenshot({ path: path.join(output, 'compact.png') });
    await page.setViewportSize({ width: 1868, height: 1126 });
    await page.locator('[data-action="language"][data-value="fr"]').click();
    await page.waitForFunction(() => document.documentElement.lang === 'fr');
    assert.match(await page.locator('.editor-titlebar h1').innerText(), /Éditeur spectral/);
    return bounds;
  });

  await step('Navigate comparison panels independently and synchronize their time ranges when linked', async () => {
    await workspace('compare');
    const linked = page.locator('[data-control="comparison-linked"]');
    const ranges = () => page.evaluate(() => ({ panels: window.liberty.state.comparison.zooms.map(range => ({ ...range })), main: { start: window.liberty.state.zoom.start, end: window.liberty.state.zoom.end } }));
    await linked.uncheck();
    await page.waitForFunction(() => window.liberty.state.comparison.linked === false && window.liberty.state.comparison.zooms.length === 2);
    const initial = await ranges();
    const box = await page.locator('#spectrum-canvas').boundingBox();
    const plotWidth = (box.width - 112) / 2;
    const leftX = 70 + plotWidth / 2, rightX = 70 + plotWidth * 1.5, y = box.height * 0.55;
    await page.mouse.move(box.x + leftX, box.y + y);
    await page.mouse.wheel(0, -120);
    await page.waitForFunction(previous => window.liberty.state.comparison.zooms[0].end < previous, initial.panels[0].end);
    const wheel = await ranges();
    assert.ok(wheel.panels[0].start > initial.panels[0].start);
    assert.deepEqual(wheel.panels[1], initial.panels[1], 'A wheel gesture on Original changed Processed');
    assert.deepEqual(wheel.main, initial.main, 'Independent navigation changed the main range');

    await page.locator('[data-action="tool"][data-value="zoom"]').click();
    await page.locator('#spectrum-canvas').click({ position: { x: rightX, y } });
    const tool = await ranges();
    assert.deepEqual(tool.panels[0], wheel.panels[0], 'The Processed zoom tool changed Original');
    assert.ok(tool.panels[1].end - tool.panels[1].start < wheel.panels[1].end - wheel.panels[1].start);

    await page.locator('[data-action="tool"][data-value="hand"]').click();
    await page.mouse.move(box.x + rightX, box.y + y);
    await page.mouse.down();
    await page.mouse.move(box.x + rightX - 60, box.y + y, { steps: 6 });
    await page.mouse.up();
    const panned = await ranges();
    assert.deepEqual(panned.panels[0], tool.panels[0], 'Panning Processed changed Original');
    assert.ok(panned.panels[1].start > tool.panels[1].start);
    assert.ok(Math.abs((panned.panels[1].end - panned.panels[1].start) - (tool.panels[1].end - tool.panels[1].start)) < 1e-10);
    assert.deepEqual(panned.main, initial.main);

    await linked.check();
    const synchronized = await ranges();
    assert.deepEqual(synchronized.panels, [synchronized.main, synchronized.main]);
    await page.mouse.move(box.x + rightX, box.y + y);
    await page.mouse.wheel(0, -120);
    await page.waitForFunction(previous => window.liberty.state.zoom.end < previous, synchronized.main.end);
    const movedTogether = await ranges();
    assert.deepEqual(movedTogether.panels, [movedTogether.main, movedTogether.main]);
    assert.notDeepEqual(movedTogether.panels[0], synchronized.panels[0]);
    assert.notDeepEqual(movedTogether.panels[1], synchronized.panels[1]);
    await page.locator('.canvas-footer [data-action="fit"]').click();
    await page.locator('[data-action="tool"][data-value="rectangle"]').click();
    await workspace('restore');
    return { initial, wheel, tool, panned, synchronized, movedTogether };
  });

  await step('Change module-specific modes, parameters, and a real boolean control', async () => {
    await selectModule('repair');
    await page.locator('[data-action="parameter"][data-param="mode"][data-value="replace"]').click();
    await page.waitForFunction(() => window.liberty.state.params.repair.mode === 'replace');
    assert.equal(await page.locator('#inspector-content input[type="number"][data-param="context"]').isDisabled(), false);
    await setNumber('context', 200);
    await page.locator('[data-action="parameter"][data-param="mode"][data-value="attenuate"]').click();
    await page.waitForFunction(() => window.liberty.state.params.repair.mode === 'attenuate');
    assert.equal(await page.locator('#inspector-content input[type="number"][data-param="context"]').isDisabled(), true);
    await selectModule('hum');
    await setNumber('frequency', 60);
    assert.match(await page.locator('.inspector-heading h2').innerText(), /ronflement/);
    await selectModule('gain');
    await page.locator('#inspector-content input[type="checkbox"][data-param="polarity"]').check();
    await page.waitForFunction(() => window.liberty.state.params.gain.polarity === true);
    await page.locator('#inspector-content input[type="checkbox"][data-param="polarity"]').uncheck();
    await page.waitForFunction(() => window.liberty.state.params.gain.polarity === false);
  });

  await step('Drag a rectangle in the actual canvas and synchronize its numeric coordinates', async () => {
    await page.locator('[data-action="tool"][data-value="rectangle"]').click();
    const before = await page.evaluate(() => ({ ...window.liberty.state.selection }));
    const box = await page.locator('#spectrum-canvas').boundingBox();
    assert.ok(box && box.width > 500 && box.height > 200);
    await page.mouse.move(box.x + 150, box.y + box.height * 0.43);
    await page.mouse.down();
    await page.mouse.move(box.x + 380, box.y + box.height * 0.78, { steps: 10 });
    await page.mouse.up();
    const after = await page.evaluate(() => ({ selection: { ...window.liberty.state.selection }, start: document.getElementById('selection-start').value, end: document.getElementById('selection-end').value, low: Number(document.getElementById('selection-low').value), high: Number(document.getElementById('selection-high').value) }));
    assert.notEqual(after.selection.start, before.start);
    assert.ok(after.selection.end > after.selection.start);
    assert.ok(after.selection.high > after.selection.low);
    assert.ok(Math.abs(after.low - after.selection.low) <= 1);
    assert.ok(Math.abs(after.high - after.selection.high) <= 1);
    const parse = time => { const [minutes, seconds] = time.split(':').map(Number); return minutes * 60 + seconds; };
    assert.ok(Math.abs(parse(after.start) - after.selection.start) < 0.0011);
    assert.ok(Math.abs(parse(after.end) - after.selection.end) < 0.0011);
    return after;
  });

  const fixture = fixtureAudio();
  const fixtureBytes = Buffer.from(encodeWav(fixture.channels, fixture.sampleRate, 32));
  await step('Import a generated stereo WAV through the file input', async () => {
    await page.locator('#file-input').setInputFiles({ name: fixture.name, mimeType: 'audio/wav', buffer: fixtureBytes });
    await page.waitForFunction(name => window.liberty.state.projectName === name && !window.liberty.state.busy && window.liberty.getAnalysis()?.frames > 0, fixture.name, { timeout: 60000 });
    const imported = await page.evaluate(() => {
      window.__uiBeforeGain = window.liberty.getMix().map(channel => channel.slice());
      return { duration: window.liberty.state.duration, frames: window.liberty.getMix()[0].length, channels: window.liberty.getMix().length, sampleRate: window.liberty.state.sampleRate, layers: window.liberty.state.layers.length, historyIndex: window.liberty.state.historyIndex };
    });
    assert.equal(imported.frames, fixture.frames);
    assert.equal(imported.duration, fixture.frames / fixture.sampleRate);
    assert.equal(imported.channels, 2);
    assert.equal(imported.sampleRate, fixture.sampleRate);
    assert.equal(imported.layers, 2);
    assert.equal(imported.historyIndex, 0);
    return imported;
  });

  await step('Change visual intensity without changing audible PCM and restore the spectrum', async () => {
    await workspace('edit');
    await page.evaluate(() => { window.__uiBeforeIntensity = window.liberty.getAnalysis(); });
    const intensity = page.locator('#inspector-content [data-layer-param="displayIntensity"]');
    await intensity.fill('0');
    await intensity.press('Tab');
    await page.waitForFunction(() => {
      const state = window.liberty.state, analysis = window.liberty.getAnalysis();
      return state.layers.find(layer => layer.id === state.activeLayerId).displayIntensity === 0 && analysis !== window.__uiBeforeIntensity && analysis.magnitudes.length > 0 && analysis.magnitudes.every(value => value <= -119.99);
    }, null, { timeout: 60000 });
    const silent = await pcmComparison('__uiBeforeGain');
    assert.equal(silent.shapeMatches, true);
    assert.equal(silent.maxError, 0, 'Display intensity changed the audible PCM');
    await intensity.fill('100');
    await intensity.press('Tab');
    await page.waitForFunction(() => {
      const state = window.liberty.state, analysis = window.liberty.getAnalysis();
      return state.layers.find(layer => layer.id === state.activeLayerId).displayIntensity === 100 && analysis.magnitudes.some(value => value > -80);
    }, null, { timeout: 60000 });
    const spectrumError = await page.evaluate(() => {
      const before = window.__uiBeforeIntensity.magnitudes, after = window.liberty.getAnalysis().magnitudes;
      if (before.length !== after.length) return Infinity;
      return after.reduce((maximum, value, index) => Math.max(maximum, Math.abs(value - before[index])), 0);
    });
    assert.equal(spectrumError, 0, 'Restoring visual intensity did not restore the spectrum');
    const restored = await pcmComparison('__uiBeforeGain');
    assert.equal(restored.maxError, 0);
    await workspace('restore');
    return { silent, restored, spectrumError };
  });

  const gain = 10 ** (-6 / 20);
  async function applyGain() {
    await selectModule('gain');
    await setNumber('gain', -6);
    await page.locator('#processing-target').selectOption('layer');
    await page.waitForFunction(() => window.liberty.state.target === 'layer');
    const before = await page.evaluate(() => window.liberty.state.historyIndex);
    await page.locator('#inspector-content [data-action="apply"]').click();
    await page.waitForFunction(before => window.liberty.state.historyIndex > before && !window.liberty.state.busy, before, { timeout: 60000 });
    const measurement = await pcmComparison('__uiBeforeGain', gain);
    assert.equal(measurement.shapeMatches, true);
    assert.equal(measurement.finite, true);
    assert.ok(measurement.maxError < 0.000002, `Gain PCM error ${measurement.maxError}`);
    assert.ok(Math.abs(measurement.ratio - gain) < 0.00001, `Gain ratio ${measurement.ratio}, expected ${gain}`);
    return measurement;
  }

  await step('Apply −6 dB through the interface and measure changed PCM', applyGain);

  await step('Undo the audio operation and recover the original samples', async () => {
    const beforeUndo = await page.evaluate(() => window.liberty.state.historyIndex);
    assert.ok(beforeUndo > 0);
    await page.locator('#undo-button').click();
    await page.waitForFunction(previousIndex => window.liberty.state.historyIndex === previousIndex - 1 && !window.liberty.state.busy, beforeUndo, { timeout: 60000 });
    const measurement = await pcmComparison('__uiBeforeGain');
    assert.equal(measurement.shapeMatches, true);
    assert.equal(measurement.maxError, 0);
    return measurement;
  });

  await step('Export a real processed WAV and decode the downloaded samples', async () => {
    await applyGain();
    await page.locator('[data-menu="fileMenu"]').click();
    await page.locator('#menu-fileMenu [data-action="export"]').click();
    await page.locator('#export-form').waitFor({ state: 'visible' });
    await page.locator('#export-form [name="name"]').fill('ui-smoke-restored.wav');
    await page.locator('#export-form [name="source"]').selectOption('mix');
    await page.locator('#export-form [name="range"]').selectOption('all');
    await page.locator('#export-form [name="bits"]').selectOption('32');
    await page.locator('#export-form [name="rate"]').selectOption('48000');
    const downloaded = page.waitForEvent('download');
    await page.locator('#export-form button[type="submit"]').click();
    const download = await downloaded;
    assert.equal(await download.failure(), null);
    const destination = path.join(output, 'ui-smoke-restored.wav');
    await download.saveAs(destination);
    const bytes = await readFile(destination);
    const decoded = decodeWav(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
    assert.equal(decoded.sampleRate, fixture.sampleRate);
    assert.equal(decoded.channels.length, 2);
    assert.equal(decoded.channels[0].length, fixture.frames);
    let maximumError = 0;
    for (let c = 0; c < 2; c++) for (let i = 0; i < fixture.frames; i++) maximumError = Math.max(maximumError, Math.abs(decoded.channels[c][i] - fixture.channels[c][i] * gain));
    assert.ok(maximumError < 0.000002, `Exported PCM does not match processed source: ${maximumError}`);
    return { filename: download.suggestedFilename(), bytes: bytes.length, maximumError };
  });

  await step('Save and recall a user preset through the preset browser', async () => {
    await waitReady();
    await page.locator('[data-action="library-tab"][data-value="presets"]').click();
    await page.locator('#module-list [data-action="save-preset"]').click();
    await page.locator('#preset-name').fill('UI Smoke Gain');
    await page.locator('#app-dialog [data-action="save-preset"]').click();
    await page.waitForFunction(() => window.liberty.state.presets.some(preset => preset.name === 'UI Smoke Gain'));
    await page.locator('#app-dialog [data-ui-action="close-dialog"]').click();
    await setNumber('gain', -3);
    await page.locator('#module-list [data-action="load-preset"]').filter({ hasText: 'UI Smoke Gain' }).click();
    await page.waitForFunction(() => window.liberty.state.moduleId === 'gain' && window.liberty.state.params.gain.gain === -6);
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('liberty-spectral-presets') || '[]').some(preset => preset.name === 'UI Smoke Gain'));
    assert.equal(saved, true);
  });

  await step('Remove the external-engine offer and separate actual short audio into HPSS components', async () => {
    await workspace('separate');
    const modes = await page.locator('#separation-mode option').evaluateAll(options => options.map(option => option.value));
    assert.equal(modes.includes('music'), false, 'The removed external music engine is still offered');
    assert.ok(modes.includes('components'), 'Integrated spectral separation is missing');
    assert.doesNotMatch(await page.locator('.right-dock').innerText(), /Demucs|install-stem-engine|Python/i);
    await page.locator('.header-controls [data-action="settings"]').click();
    assert.doesNotMatch(await page.locator('#dialog-content').innerText(), /Demucs|install-stem-engine|Python/i);
    await page.locator('#app-dialog [data-ui-action="close-dialog"]').click();
    await page.locator('#separation-mode').selectOption('dialogue');
    assert.equal(await page.locator('#separate-button').isDisabled(), true);
    await page.locator('#separation-mode').selectOption('components');
    await page.waitForFunction(() => window.liberty.state.separation.mode === 'components');
    await page.locator('[data-separation-target="noise"]').uncheck();
    await page.waitForFunction(() => !window.liberty.state.separation.targets.includes('noise'));
    await page.locator('[data-separation-target="noise"]').check();
    await page.waitForFunction(() => window.liberty.state.separation.targets.includes('noise'));
    await page.evaluate(() => { window.__uiBeforeSeparation = window.liberty.getMix().map(channel => channel.slice()); });
    const before = await page.evaluate(() => window.liberty.state.layers.length);
    await page.locator('#separate-button').click();
    await page.waitForFunction(before => window.liberty.state.layers.length === before + 3 && !window.liberty.state.busy, before, { timeout: 120000 });
    const layers = await page.evaluate(() => window.liberty.state.layers.slice(-3).map(layer => ({ name: layer.name, muted: layer.mute, channels: layer.channels.length, frames: layer.channels[0].length, finite: layer.channels.every(channel => channel.every(Number.isFinite)), energy: layer.channels.reduce((sum, channel) => sum + channel.reduce((value, sample) => value + sample * sample, 0), 0) })));
    assert.equal(layers.length, 3);
    for (const layer of layers) {
      assert.equal(layer.muted, false);
      assert.equal(layer.channels, 2);
      assert.equal(layer.frames, fixture.frames);
      assert.equal(layer.finite, true);
      assert.ok(layer.energy > 0, `${layer.name} has no real samples`);
    }
    const reconstruction = await pcmComparison('__uiBeforeSeparation');
    assert.equal(reconstruction.shapeMatches, true);
    assert.ok(reconstruction.maxError < 0.00001, `Summed separation differs from source by ${reconstruction.maxError}`);
    return { layers, reconstruction };
  });

  await step('Save a real LSS project and reopen its layers, PCM, selection, and parameters', async () => {
    await page.locator('#selection-start').fill('00:00.100');
    await page.locator('#selection-start').press('Tab');
    await page.locator('#selection-end').fill('00:00.600');
    await page.locator('#selection-end').press('Tab');
    await page.locator('#output-gain').fill('-3');
    await page.locator('#output-gain').press('Tab');
    await page.waitForFunction(() => window.liberty.state.selection.start === 0.1 && window.liberty.state.selection.end === 0.6 && window.liberty.state.outputGain === -3);
    const saved = await page.evaluate(() => {
      window.__uiBeforeProject = window.liberty.getMix().map(channel => channel.slice());
      window.__uiSavedLayerPCM = window.liberty.state.layers.map(layer => ({ id: layer.id, channels: layer.channels.map(channel => channel.slice()) }));
      window.__uiProjectSummary = () => {
        const state = window.liberty.state;
        return JSON.parse(JSON.stringify({ projectName: state.projectName, sampleRate: state.sampleRate, bitDepth: state.bitDepth, duration: state.duration, outputGain: state.outputGain, selection: state.selection, params: state.params, activeLayerId: state.activeLayerId, groups: state.groups, markers: state.markers, chain: state.chain, layers: state.layers.map(({ channels, ...layer }) => ({ ...layer, frames: channels.map(channel => channel.length) })) }));
      };
      return window.__uiProjectSummary();
    });
    await page.locator('[data-menu="fileMenu"]').click();
    const pendingDownload = page.waitForEvent('download');
    await page.locator('#menu-fileMenu [data-action="save-project"]').click();
    const download = await pendingDownload;
    assert.equal(await download.failure(), null);
    assert.match(download.suggestedFilename(), /\.lss$/);
    const destination = path.join(output, 'ui-smoke-session.lss');
    await download.saveAs(destination);
    const project = JSON.parse(await readFile(destination, 'utf8'));
    assert.equal(project.format, 'LibertySpectralStudio');
    assert.equal(project.layers.length, saved.layers.length);
    assert.ok(project.layers.every(layer => typeof layer.wav === 'string' && layer.wav.length > 44));
    await waitReady();

    // Replace the session before reopening, so retained in-memory state cannot
    // make an incomplete project reader appear to restore the saved document.
    await page.locator('#file-input').setInputFiles({ name: 'temporary-replacement.wav', mimeType: 'audio/wav', buffer: Buffer.from(encodeWav(fixture.channels, fixture.sampleRate, 16)) });
    await page.waitForFunction(() => window.liberty.state.projectName === 'temporary-replacement.wav' && window.liberty.state.bitDepth === 16 && !window.liberty.state.busy, null, { timeout: 60000 });
    await selectModule('gain');
    await setNumber('gain', -3);
    await page.locator('#output-gain').fill('-9');
    await page.locator('#output-gain').press('Tab');
    await page.waitForFunction(() => window.liberty.state.outputGain === -9);
    await page.locator('[data-menu="fileMenu"]').click();
    const pendingChooser = page.waitForEvent('filechooser');
    await page.locator('#menu-fileMenu [data-action="open-project"]').click();
    await (await pendingChooser).setFiles(destination);
    await page.waitForFunction(saved => window.liberty.state.projectName === saved.projectName && window.liberty.state.layers.length === saved.layers.length && !window.liberty.state.busy && !window.liberty.state.dirty, saved, { timeout: 60000 });
    const restored = await page.evaluate(() => {
      let layerError = 0;
      for (const before of window.__uiSavedLayerPCM) {
        const after = window.liberty.state.layers.find(layer => layer.id === before.id);
        if (!after || after.channels.length !== before.channels.length) return { shapeMatches: false };
        for (let c = 0; c < before.channels.length; c++) {
          if (after.channels[c].length !== before.channels[c].length) return { shapeMatches: false };
          for (let i = 0; i < before.channels[c].length; i++) layerError = Math.max(layerError, Math.abs(after.channels[c][i] - before.channels[c][i]));
        }
      }
      return { summary: window.__uiProjectSummary(), shapeMatches: true, layerError };
    });
    assert.deepEqual(restored.summary, saved);
    assert.equal(restored.shapeMatches, true);
    assert.equal(restored.layerError, 0, 'Reopened project changed layer samples');
    const mix = await pcmComparison('__uiBeforeProject');
    assert.equal(mix.shapeMatches, true);
    assert.equal(mix.maxError, 0, 'Reopened project changed the audible mix');
    return { filename: download.suggestedFilename(), layers: saved.layers.length, layerError: restored.layerError, mix, bitDepth: restored.summary.bitDepth, outputGain: restored.summary.outputGain };
  });

  await step('Switch the audible bypass without stopping or resetting selection playback', async () => {
    const sampleRate = 48000, frames = sampleRate * 3;
    const tone = Float32Array.from({ length: frames }, (_, i) => 0.25 * Math.sin(2 * Math.PI * 750 * i / sampleRate));
    const buffer = Buffer.from(encodeWav([tone, tone], sampleRate, 32));
    await page.locator('#file-input').setInputFiles({ name: 'bypass-tone.wav', mimeType: 'audio/wav', buffer });
    await page.waitForFunction(() => window.liberty.state.projectName === 'bypass-tone.wav' && !window.liberty.state.busy);
    await selectModule('gain');
    await setNumber('gain', -6);
    await page.locator('#processing-target').selectOption('layer');
    await page.locator('#inspector-content [data-action="apply"]').click();
    await page.waitForFunction(() => !window.liberty.state.busy && Math.abs(window.liberty.getMix()[0][16]) < 0.13);
    await page.locator('#audition-mode').selectOption('normal');
    await page.locator('#output-gain').fill('0');
    await page.locator('#output-gain').press('Tab');
    await page.locator('#bypass-button').click();
    await page.waitForFunction(() => window.liberty.state.bypass && !window.liberty.state.playing);
    await page.locator('[data-action="play-selection"]').first().click();
    await page.waitForFunction(() => window.liberty.state.playing && window.liberty.transport.source);
    await page.evaluate(() => {
      const transport = window.liberty.transport;
      window.__bypassSource = transport.source;
      window.__bypassStartTime = transport.startTime;
      window.__bypassAnalyser = transport.context.createAnalyser();
      window.__bypassAnalyser.fftSize = 4096;
      transport.gainNode.connect(window.__bypassAnalyser);
    });
    const rms = () => page.evaluate(async () => {
      await new Promise(resolve => setTimeout(resolve, 100));
      const data = new Float32Array(window.__bypassAnalyser.fftSize);
      window.__bypassAnalyser.getFloatTimeDomainData(data);
      return Math.sqrt(data.reduce((sum, value) => sum + value * value, 0) / data.length);
    });
    const original = await rms();
    const positionBefore = await page.evaluate(() => window.liberty.state.position);
    await page.locator('#bypass-button').click();
    await page.waitForFunction(() => !window.liberty.state.bypass && window.liberty.state.playing);
    const processed = await rms();
    await page.locator('#bypass-button').click();
    await page.waitForFunction(() => window.liberty.state.bypass && window.liberty.state.playing);
    const originalAgain = await rms();
    const transportState = await page.evaluate(() => {
      const transport = window.liberty.transport;
      return { sameSource: transport.source === window.__bypassSource, sameStartTime: transport.startTime === window.__bypassStartTime, position: window.liberty.state.position, playing: transport.playing, start: transport.startPosition, end: transport.endPosition };
    });
    assert.ok(original > 0.1, 'Original audio is not reaching the actual Web Audio output graph');
    assert.ok(Math.abs(processed / original - 10 ** (-6 / 20)) < 0.035, `Bypass audio ratio ${processed / original}`);
    assert.ok(Math.abs(originalAgain / original - 1) < 0.035, 'Bypass did not recover original level');
    assert.equal(transportState.sameSource, true, 'Bypass restarted the audio source');
    assert.equal(transportState.sameStartTime, true, 'Bypass reset the playback clock');
    assert.equal(transportState.playing, true);
    assert.ok(transportState.position > positionBefore, 'Playhead stopped or jumped backwards');
    assert.equal(transportState.start, 0);
    assert.equal(transportState.end, 3);
    await page.locator('[data-action="stop"]').first().click();
    await page.evaluate(() => window.__bypassAnalyser.disconnect());
    return { original, processed, originalAgain, ...transportState };
  });

  await step('Verify standalone window controls and hosted-plugin isolation with a simulated native bridge', async () =>
    verifyNativeWindowUI(browser, url, fixtureBytes.toString('base64')));

  await step('Finish without uncaught browser errors', async () => {
    assert.deepEqual(pageErrors, []);
    const substantive = consoleErrors.filter(message => !/Failed to load resource:.*404/.test(message));
    assert.deepEqual(substantive, []);
  });
  console.log(`UI smoke passed: ${results.length} meaningful checks; screenshots and processed audio in artifacts/ui.`);
} catch (error) {
  console.error(error.stack || error.message);
  if (page) await page.screenshot({ path: path.join(output, 'failure.png') }).catch(() => {});
  process.exitCode = 1;
} finally {
  await writeFile(path.join(output, 'report.json'), JSON.stringify({ results, pageErrors, consoleErrors }, null, 2));
  await browser?.close();
  if (server) await new Promise(resolve => server.close(resolve));
}
