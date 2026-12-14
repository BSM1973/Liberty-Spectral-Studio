/* Browser-side integration checks with an explicitly simulated JUCE backend.
   This verifies command routing, visibility, keyboard handling and OS-state
   notifications. It does not claim to run a macOS or Windows native window. */
import assert from 'node:assert/strict';

export async function verifyNativeWindowUI(browser, url, wavBase64) {
  const results = [];
  for (const configuration of [
    { name: 'Mac standalone', platform: 'MacIntel', standalone: true, shortcut: 'Control+Meta+f' },
    { name: 'Windows standalone', platform: 'Win32', standalone: true, shortcut: 'F11' },
    { name: 'Hosted plugin', platform: 'MacIntel', standalone: false, shortcut: 'Control+Meta+f' },
  ]) {
    const context = await browser.newContext({ viewport: { width: 1500, height: 920 } });
    const errors = [];
    try {
      await context.addInitScript(({ configuration, wavBase64 }) => {
        Object.defineProperty(navigator, 'platform', { get: () => configuration.platform });
        const listeners = new Map(), commands = [];
        let fullscreen = false, fullscreenTransition = false;
        const nativeState = () => ({ native: true, version: '0.1.2', standalone: configuration.standalone, fullscreen, fullscreenTransition,
          sampleRate: 48000, outputDb: 0, bypass: false, hasStoredAudio: true, hasStoredReference: false,
          playing: false, position: 0, uiState: { workspace: 'edit' } });
        const emit = (event, payload) => {
          for (const listener of listeners.get(event) || []) listener(payload);
        };
        window.__nativeWindowFixture = {
          commands,
          emitWindowState(value, transition = false) { fullscreen = value; fullscreenTransition = transition; emit('libertyTransport', nativeState()); },
        };
        window.__JUCE__ = { backend: {
          addEventListener(event, callback) {
            if (!listeners.has(event)) listeners.set(event, []);
            listeners.get(event).push(callback);
          },
          emitEvent(event, request) {
            if (event !== 'libertyCommand') return;
            commands.push(request.command);
            let result = {};
            if (request.command === 'getState') result = nativeState();
            if (request.command === 'restoreAudio') result = { name: 'window-test.wav', wavBase64 };
            if (request.command === 'toggleFullscreen' || request.command === 'setFullscreen') {
              if (!configuration.standalone) {
                queueMicrotask(() => emit('libertyResponse', { id: request.id, error: 'Fullscreen is unavailable in a hosted plugin' }));
                return;
              }
              fullscreen = request.command === 'toggleFullscreen' ? !fullscreen : Boolean(request.fullscreen);
              result = nativeState();
            }
            queueMicrotask(() => emit('libertyResponse', { id: request.id, result }));
          },
        } };
      }, { configuration, wavBase64 });
      const page = await context.newPage();
      page.setDefaultTimeout(20000);
      page.on('pageerror', error => errors.push(error.message));
      await page.goto(url, { waitUntil: 'domcontentloaded' });
      await page.waitForFunction(() => window.liberty?.state.projectName === 'window-test.wav' &&
        !window.liberty.state.busy && window.liberty.getAnalysis()?.frames > 0);
      const button = page.locator('#fullscreen-button');
      const menu = page.locator('#menu-viewMenu [data-action="fullscreen"]');
      const fullscreenCommands = () => page.evaluate(() => window.__nativeWindowFixture.commands.filter(command => /Fullscreen$/.test(command)));

      if (!configuration.standalone) {
        assert.equal(await button.isVisible(), false, 'Hosted plugin must not offer a whole-window control');
        await page.locator('[data-menu="viewMenu"]').click();
        assert.equal(await menu.isVisible(), false, 'Hosted plugin must not expose the standalone menu command');
        await page.keyboard.press('Escape');
        await page.keyboard.press(configuration.shortcut);
        await page.keyboard.press('F11');
        await page.evaluate(() => window.liberty.action('fullscreen', null));
        assert.deepEqual(await fullscreenCommands(), [], 'Hosted plugin sent a fullscreen command');
      } else {
        assert.equal(await button.isVisible(), true);
        assert.equal(await button.getAttribute('aria-pressed'), 'false');
        await button.click();
        await page.waitForFunction(() => window.liberty.state.fullscreen === true && !window.liberty.state.fullscreenPending);
        assert.equal(await button.getAttribute('aria-pressed'), 'true');
        assert.match(await button.getAttribute('title'), /Quitter|Exit/i);

        // Escape must dismiss a modal first, without changing the app window.
        await page.locator('.header-controls [data-action="settings"]').click();
        await page.locator('#app-dialog').waitFor({ state: 'visible' });
        await page.keyboard.press('Escape');
        await page.waitForFunction(() => !document.getElementById('app-dialog').open);
        assert.equal(await page.evaluate(() => window.liberty.state.fullscreen), true);
        await page.keyboard.press('Escape');
        await page.waitForFunction(() => window.liberty.state.fullscreen === false);

        // The global shortcut still works with a text field focused.
        await page.locator('#layer-search').focus();
        await page.keyboard.press(configuration.shortcut);
        await page.waitForFunction(() => window.liberty.state.fullscreen === true && !window.liberty.state.fullscreenPending);
        await page.locator('[data-menu="viewMenu"]').click();
        assert.equal(await menu.isVisible(), true);
        await menu.click();
        await page.waitForFunction(() => window.liberty.state.fullscreen === false && !window.liberty.state.fullscreenPending);

        // A system titlebar action is reported independently of an app command.
        const before = await fullscreenCommands();
        await page.evaluate(() => window.__nativeWindowFixture.emitWindowState(false, true));
        await page.waitForFunction(() => window.liberty.state.fullscreenTransition === true);
        assert.equal(await button.isDisabled(), true, 'An unfinished native transition must disable another toggle');
        await page.keyboard.press(configuration.shortcut);
        await page.evaluate(() => window.liberty.action('fullscreen', null));
        assert.deepEqual(await fullscreenCommands(), before, 'A second toggle was sent during the native animation');
        await page.evaluate(() => window.__nativeWindowFixture.emitWindowState(true, true));
        await page.waitForFunction(() => window.liberty.state.fullscreen === true);
        assert.equal(await button.getAttribute('aria-pressed'), 'true');
        await page.locator('[data-action="language"][data-value="en"]').click();
        assert.match(await button.getAttribute('title'), /Exit full screen/i);
        await page.evaluate(() => window.__nativeWindowFixture.emitWindowState(true, false));
        await page.waitForFunction(() => window.liberty.state.fullscreenTransition === false);
        assert.equal(await button.isDisabled(), false);
        await page.evaluate(() => window.__nativeWindowFixture.emitWindowState(false));
        await page.waitForFunction(() => window.liberty.state.fullscreen === false);
        assert.equal(await button.getAttribute('aria-pressed'), 'false');
        assert.deepEqual(await fullscreenCommands(), before, 'Rendering a native state change must not send another toggle');
        assert.deepEqual(before, ['toggleFullscreen', 'setFullscreen', 'toggleFullscreen', 'toggleFullscreen']);
        await page.setViewportSize({ width: 1100, height: 720 });
        const bounds = await button.boundingBox();
        assert.ok(bounds && bounds.x >= 0 && bounds.y >= 0 && bounds.x + bounds.width <= 1100,
          'Fullscreen control must remain reachable in the compact standalone window');
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true,
          'The standalone window control introduced horizontal overflow');
      }
      assert.deepEqual(errors, [], configuration.name);
      results.push({ name: configuration.name, nativeWindowExecuted: false, bridgeCommands: await fullscreenCommands() });
    } finally {
      await context.close();
    }
  }
  return results;
}
