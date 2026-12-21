#!/usr/bin/env bash
# Capture desktop and mobile gameplay screenshots of CAPTURE_URL into CAPTURE_DIR.
set -euo pipefail

cd "$(dirname "$0")"
: "${CAPTURE_URL:?CAPTURE_URL must be set}"
: "${CAPTURE_DIR:?CAPTURE_DIR must be set}"
export CAPTURE_URL CAPTURE_DIR

run() {
  echo "[timing] capture.sh: $*"
  /usr/bin/time -p "$@"
}

run mkdir -p "$CAPTURE_DIR"

run node --input-type=module - <<'NODE'
import { createRequire } from 'node:module';
import { readFileSync, statSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

const url = process.env.CAPTURE_URL;
const outDir = process.env.CAPTURE_DIR;
if (!url || !outDir) {
  console.error('CAPTURE_URL and CAPTURE_DIR are required');
  process.exit(1);
}

const runtimeDir = join(process.env.HOME, '.local/share/omgithub-playwright');
const require = createRequire(join(runtimeDir, 'package.json'));
let chromium;
try {
  ({ chromium } = require('playwright'));
} catch (error) {
  console.error('Unable to load Playwright:', error.message);
  process.exit(1);
}
const configPath = join(runtimeDir, process.platform === 'darwin' ? 'metal.json' : 'linux.json');
const config = JSON.parse(readFileSync(configPath, 'utf8'));
if (process.platform === 'linux' && !process.env.DISPLAY) {
  process.env.DISPLAY = ':' + readFileSync(join(runtimeDir, 'display'), 'utf8').trim();
}

mkdirSync(outDir, { recursive: true });

const log = message => console.log(message);
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
async function timed(label, fn) {
  const started = Date.now();
  try {
    return await fn();
  } finally {
    log(`[timing] capture.sh: ${label}: ${Date.now() - started} ms`);
  }
}
const errorWithCode = (code, message) => Object.assign(new Error(message), { exitCode: code });
const transient = message => errorWithCode(75, message);
const defect = message => errorWithCode(1, message);
const isInfra = error => /crash|Target closed|browser has been closed|Browser closed|Navigation timeout|net::ERR_|ECONNREFUSED|ECONNRESET|ETIMEDOUT|socket hang up|Timeout .*exceeded/i.test(String(error?.message || error));
const pageGone = (error, crashed, page) => crashed || page.isClosed() || (isInfra(error) && /crash|closed|browser/i.test(String(error?.message || error)));

function pngIsValid(path) {
  try {
    const info = statSync(path);
    if (!info.isFile() || info.size < 5000) return false;
    return readFileSync(path).subarray(0, 8).toString('hex') === '89504e470d0a1a0a';
  } catch {
    return false;
  }
}

const views = [
  { name: 'desktop', width: 1440, height: 900, mobile: false },
  { name: 'mobile', width: 390, height: 844, mobile: true }
];

let browser;
let exitCode = 0;
try {
  browser = await timed('launch browser', () => chromium.launch({ ...config.browser.launchOptions, timeout: 60000 }))
    .catch(error => { throw transient(`browser launch failed: ${error.message}`); });

  for (const view of views) {
    const context = await browser.newContext({
      viewport: { width: view.width, height: view.height },
      ...(view.mobile ? {
        deviceScaleFactor: 2,
        isMobile: true,
        hasTouch: true,
        userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1'
      } : {})
    }).catch(error => { throw transient(`new context failed: ${error.message}`); });
    const page = await context.newPage().catch(error => { throw transient(`new page failed: ${error.message}`); });
    page.setDefaultTimeout(60000);
    page.setDefaultNavigationTimeout(60000);

    const pageErrors = [];
    const httpErrors = [];
    let crashed = false;
    page.on('pageerror', error => {
      pageErrors.push(error.message);
      console.error(`[${view.name}] pageerror: ${error.message}`);
    });
    page.on('crash', () => { crashed = true; });
    page.on('response', response => {
      try {
        if (response.status() >= 400 && new URL(response.url()).origin === new URL(url).origin) {
          httpErrors.push(`HTTP ${response.status()} ${response.url()}`);
        }
      } catch { /* ignore non-URL responses */ }
    });

    try {
      log(`[capture] ${view.name}: opening ${url}`);
      let response;
      try {
        response = await timed(`${view.name} navigate`, () => page.goto(url, { waitUntil: 'domcontentloaded', timeout: 90000 }));
      } catch (error) {
        if (isInfra(error)) throw transient(`navigation failed: ${error.message}`);
        throw defect(`navigation failed: ${error.message}`);
      }
      if (!response) throw transient('navigation returned no response');
      if (!response.ok()) {
        const status = response.status();
        const message = `HTTP ${status} loading ${url}`;
        if ([408, 429, 500, 502, 503, 504].includes(status)) throw transient(message);
        throw defect(message);
      }

      // Wait for the procedural boot to finish (or report a boot error).
      let bootHandle;
      try {
        bootHandle = await timed(`${view.name} wait for boot`, () => page.waitForFunction(() => {
          if (window.__game) return { ready: true };
          const message = document.getElementById('boot-msg')?.textContent || '';
          if (/failed to start/i.test(message)) return { ready: false, error: message };
          return false;
        }, null, { timeout: 240000, polling: 500 }));
      } catch (error) {
        if (pageGone(error, crashed, page)) throw transient(`page failed during boot: ${error.message}`);
        throw defect(`game did not finish booting within 240s: ${error.message}`);
      }
      const boot = await bootHandle.jsonValue().catch(() => null);
      if (!boot?.ready) throw defect(`game boot failed: ${boot?.error || 'unknown error'}`);

      // Wait for the boot overlay to fade and for menu frames to render.
      await timed(`${view.name} wait for rendered menu`, async () => {
        try {
          await page.waitForFunction(() => {
            const bootEl = document.getElementById('boot');
            const canvas = document.querySelector('canvas.webgl');
            const bootGone = !bootEl || bootEl.classList.contains('fade') || !document.body.contains(bootEl);
            return bootGone && !!canvas && canvas.width > 0 && (window.__frameTimes?.length || 0) >= 2;
          }, null, { timeout: 90000, polling: 300 });
        } catch (error) {
          if (pageGone(error, crashed, page)) throw transient(`page failed while rendering menu: ${error.message}`);
          throw defect(`menu did not render: ${error.message}`);
        }
      });

      if (pageErrors.length) throw defect(`page errors during menu: ${pageErrors.join('; ')}`);
      if (httpErrors.length) throw defect(`asset errors: ${httpErrors.join('; ')}`);

      // Trigger gameplay with a DOM click; Playwright actionability checks time out on slow software WebGL.
      const clicked = await timed(`${view.name} click PLAY NOW`, () => page.evaluate(() => {
        const button = document.getElementById('start-btn')
          || [...document.querySelectorAll('button')].find(b => /^(play|start)/i.test((b.textContent || '').trim()));
        if (!button) return false;
        button.click();
        return true;
      })).catch(error => {
        if (isInfra(error)) throw transient(`could not trigger start: ${error.message}`);
        throw defect(`could not trigger start: ${error.message}`);
      });
      if (!clicked) throw defect('PLAY NOW button was not found');

      try {
        await page.waitForFunction(() => {
          const game = window.__game;
          const hud = document.getElementById('hud');
          const touch = document.getElementById('touch');
          if (!game || game.state?.started !== true || !hud || hud.classList.contains('hidden')) return false;
          if (game.input?.hasTouch && touch && touch.classList.contains('hidden')) return false;
          return true;
        }, null, { timeout: 90000, polling: 300 });
      } catch (error) {
        if (pageGone(error, crashed, page)) throw transient(`page failed after starting game: ${error.message}`);
        throw defect(`game did not start: ${error.message}`);
      }

      // Let gameplay render several frames, then freeze the loop for a clean capture.
      await timed(`${view.name} wait for gameplay frames`, async () => {
        await page.evaluate(() => { if (window.__frameTimes) window.__frameTimes.length = 0; }).catch(() => {});
        try {
          await page.waitForFunction(() => (window.__frameTimes?.length || 0) >= 8, null, { timeout: 120000, polling: 300 });
        } catch (error) {
          if (pageGone(error, crashed, page)) throw transient(`page failed during gameplay: ${error.message}`);
          throw defect(`gameplay frames did not render: ${error.message}`);
        }
      });
      await sleep(900);

      const state = await page.evaluate(() => ({
        started: window.__game?.state?.started === true,
        calls: window.__game?.renderer?.info?.render?.calls || 0,
        canvas: !!document.querySelector('canvas.webgl'),
        touch: window.__game?.input?.hasTouch === true
      })).catch(error => {
        if (isInfra(error)) throw transient(`page state check failed: ${error.message}`);
        throw defect(`page state check failed: ${error.message}`);
      });
      if (!state.started || !state.canvas || state.calls < 1) throw defect(`game did not render: ${JSON.stringify(state)}`);
      if (view.mobile && !state.touch) throw defect('mobile touch controls were not enabled');
      if (pageErrors.length) throw defect(`page errors during gameplay: ${pageErrors.join('; ')}`);
      if (httpErrors.length) throw defect(`asset errors: ${httpErrors.join('; ')}`);

      await page.evaluate(() => { window.__freeze = true; }).catch(() => {});
      await sleep(400);
      const file = join(outDir, `final-${view.name}.png`);
      await timed(`${view.name} screenshot`, () => page.screenshot({ path: file, timeout: 120000 })).catch(error => {
        if (crashed || isInfra(error)) throw transient(`screenshot failed: ${error.message}`);
        throw defect(`screenshot failed: ${error.message}`);
      });
      if (!pngIsValid(file)) throw defect(`screenshot is missing or invalid: ${file}`);
      log(`[capture] ${view.name}: saved ${file}`);
    } finally {
      await page.close().catch(() => {});
      await context.close().catch(() => {});
    }
  }
} catch (error) {
  console.error(`[capture] ERROR (exit ${error.exitCode || 1}): ${error.message || error}`);
  exitCode = error.exitCode || 1;
} finally {
  if (browser) {
    try {
      await timed('close browser', () => browser.close());
    } catch (error) {
      console.error(`[capture] browser close failed: ${error.message}`);
      if (!exitCode) exitCode = 75;
    }
  }
}
process.exit(exitCode);
NODE
