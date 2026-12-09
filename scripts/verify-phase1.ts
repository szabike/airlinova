import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import AxeBuilder from '@axe-core/playwright';
import { chromium } from 'playwright';
import type { Browser, Page } from 'playwright';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const ROOT = resolve(__dirname, '..');
const OUT_DIR = resolve(ROOT, 'artifacts/phase1');

const VIEWPORTS = [
  { name: '1440x900', width: 1440, height: 900 },
  { name: '1024x768', width: 1024, height: 768 },
  { name: '390x844', width: 390, height: 844 },
] as const;

async function waitForServer(url: string, timeoutMs = 20_000): Promise<void> {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 300));
  }
  throw new Error(`Dev server did not become ready at ${url} within ${timeoutMs}ms`);
}

async function launchBrowser(): Promise<Browser> {
  const args = ['--use-gl=angle', '--enable-webgl', '--ignore-gpu-blocklist'];
  const candidates: Parameters<typeof chromium.launch>[0][] = [
    { headless: true, args },
    { headless: true, channel: 'msedge', args },
    { headless: true, channel: 'chrome', args },
  ];
  let lastErr: unknown;
  for (const opts of candidates) {
    try {
      return await chromium.launch(opts);
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr;
}

async function runAxe(page: Page, label: string) {
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze();
  const totalRules = results.passes.length + results.violations.length;
  const score = totalRules > 0 ? Math.round((results.passes.length / totalRules) * 100) : 100;
  return {
    label,
    score,
    passes: results.passes.length,
    violations: results.violations.map((v) => ({
      id: v.id,
      impact: v.impact,
      help: v.help,
      nodes: v.nodes.map((n) => ({
        target: n.target,
        failureSummary: n.failureSummary,
      })),
    })),
  };
}

async function setThemeViaSettings(page: Page, theme: 'Light' | 'Dark') {
  await page.getByRole('button', { name: 'Open settings' }).click();
  await page.waitForTimeout(250);
  await page.getByRole('radio', { name: theme, exact: true }).click();
  await page.waitForTimeout(200);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(900);
}

async function main() {
  mkdirSync(OUT_DIR, { recursive: true });
  const port = 5181;
  const url = `http://127.0.0.1:${port}/`;

  const viteBin = resolve(ROOT, 'node_modules/vite/bin/vite.js');
  const server = spawn(
    process.execPath,
    [viteBin, '--host', '127.0.0.1', '--port', String(port), '--strictPort'],
    {
      cwd: ROOT,
      stdio: ['ignore', 'pipe', 'pipe'],
    },
  );

  let serverErr = '';
  server.stderr?.on('data', (chunk) => {
    serverErr += String(chunk);
  });

  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];
  const failedRequests: string[] = [];

  try {
    await waitForServer(url);
    const browser = await launchBrowser();

    try {
      const context = await browser.newContext({
        viewport: { width: 1440, height: 900 },
        deviceScaleFactor: 2,
      });
      const page = await context.newPage();

      page.on('console', (msg) => {
        if (msg.type() === 'error') consoleErrors.push(msg.text());
      });
      page.on('response', (res) => {
        if (res.status() >= 400) {
          consoleErrors.push(`HTTP ${res.status()} ${res.url()}`);
        }
      });
      page.on('pageerror', (err) => {
        pageErrors.push(err.message);
      });
      page.on('requestfailed', (req) => {
        const errText = req.failure()?.errorText ?? 'failed';
        // Ignore aborted tile requests during rapid theme/viewport changes
        if (errText === 'net::ERR_ABORTED') return;
        failedRequests.push(`${req.url()} (${errText})`);
      });

      await page.goto(url, { waitUntil: 'domcontentloaded' });
      await page.evaluate(() => document.fonts.ready);
      await page.waitForSelector('canvas.maplibregl-canvas', { timeout: 15_000 });
      await page.waitForTimeout(2600);

      const axeReports = [];

      // 1. Light & Dark across 1440x900, 1024x768, 390x844
      for (const theme of ['Light', 'Dark'] as const) {
        const themeKey = theme.toLowerCase();
        await page.setViewportSize({ width: 1440, height: 900 });
        await setThemeViaSettings(page, theme);
        await page.waitForTimeout(1000);

        for (const vp of VIEWPORTS) {
          await page.setViewportSize({ width: vp.width, height: vp.height });
          await page.waitForTimeout(500);
          await page.screenshot({
            path: resolve(OUT_DIR, `map-${vp.name}-${themeKey}.png`),
          });
        }

        await page.setViewportSize({ width: 1440, height: 900 });
        await page.waitForTimeout(400);
        axeReports.push(await runAxe(page, `map-1440x900-${themeKey}`));
      }

      // 2. Interactive test: Search / Command Palette -> JFK -> Airport Inspector (Light)
      await setThemeViaSettings(page, 'Light');
      await page.keyboard.press('/');
      await page.waitForTimeout(250);
      await page.getByPlaceholder('Search airports, cities, aircraft, commands…').fill('JFK');
      await page.waitForTimeout(250);
      await page.screenshot({
        path: resolve(OUT_DIR, 'map-command-palette-light.png'),
      });
      axeReports.push(await runAxe(page, 'command-palette-light'));

      await page.keyboard.press('Enter');
      await page.waitForTimeout(1200);
      const jfkVisible = await page
        .getByRole('heading', { name: /John F\.? Kennedy/i })
        .isVisible();
      if (!jfkVisible) {
        throw new Error('Airport Inspector failed to open for JFK after Command Palette selection');
      }
      await page.screenshot({
        path: resolve(OUT_DIR, 'map-inspector-jfk-light.png'),
      });
      axeReports.push(await runAxe(page, 'inspector-jfk-light'));

      // 3. Layers panel + Demand lens (Dark)
      await page.keyboard.press('Escape'); // close inspector
      await page.waitForTimeout(250);
      await setThemeViaSettings(page, 'Dark');
      await page.keyboard.press('2'); // Demand lens
      await page.getByRole('button', { name: 'Layers' }).click();
      await page.waitForTimeout(700);
      await page.screenshot({
        path: resolve(OUT_DIR, 'map-demand-layers-dark.png'),
      });

      // 4. Hide UI (H) -> restore
      await page.keyboard.press('h');
      await page.waitForTimeout(400);
      const restoreVisible = await page.getByRole('button', { name: 'Show UI (H)' }).isVisible();
      if (!restoreVisible) {
        throw new Error('Show UI (H) pill did not appear when hiding UI');
      }
      await page.screenshot({
        path: resolve(OUT_DIR, 'map-hide-ui-dark.png'),
      });
      await page.keyboard.press('h');
      await page.waitForTimeout(300);

      const summary = {
        url,
        consoleErrors,
        pageErrors,
        failedRequests,
        axeReports,
      };
      writeFileSync(resolve(OUT_DIR, 'verify-report.json'), JSON.stringify(summary, null, 2));
      console.log(JSON.stringify(summary, null, 2));

      const anyViolations = axeReports.some((r) => r.violations.length > 0);
      if (consoleErrors.length > 0 || pageErrors.length > 0 || failedRequests.length > 0) {
        throw new Error('Runtime console/page/network errors encountered');
      }
      if (anyViolations) {
        throw new Error('Axe accessibility violations encountered — inspect verify-report.json');
      }
    } finally {
      await browser.close();
    }
  } finally {
    server.kill();
    if (serverErr.trim()) {
      console.error('Vite stderr:', serverErr);
    }
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
