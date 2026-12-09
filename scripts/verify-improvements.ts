import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { chromium } from 'playwright';
import type { Browser, Page } from 'playwright';

const ROOT = resolve(import.meta.dirname, '..');
const OUT_DIR = resolve(ROOT, 'artifacts/improvements');
mkdirSync(OUT_DIR, { recursive: true });

async function waitForServer(url: string, timeoutMs = 25_000): Promise<void> {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 350));
  }
  throw new Error(`Dev server did not become ready at ${url}`);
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
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
    .exclude('canvas')
    .analyze();

  const totalChecks = results.passes.length + results.violations.length;
  const score = totalChecks === 0 ? 100 : Math.round((results.passes.length / totalChecks) * 100);
  return {
    label,
    score,
    passes: results.passes.length,
    violations: results.violations.map((v) => ({
      id: v.id,
      impact: v.impact,
      help: v.help,
      nodes: v.nodes.map((n) => ({ target: n.target, failureSummary: n.failureSummary })),
    })),
  };
}

async function main() {
  const port = 5187;
  const url = `http://127.0.0.1:${port}/`;

  const viteBin = resolve(ROOT, 'node_modules/vite/bin/vite.js');
  const devServer = spawn(
    process.execPath,
    [viteBin, '--host', '127.0.0.1', '--port', String(port), '--strictPort'],
    { cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'] },
  );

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
      page.on('pageerror', (err) => pageErrors.push(String(err)));
      page.on('requestfailed', (req) => {
        const errText = req.failure()?.errorText ?? 'unknown';
        if (errText === 'net::ERR_ABORTED') return;
        failedRequests.push(`${req.url()} (${errText})`);
      });

      await page.goto(url, { waitUntil: 'domcontentloaded' });
      await page.evaluate(() => document.fonts.ready);
      await page.waitForSelector('canvas.maplibregl-canvas', { timeout: 15_000 });
      await page.waitForTimeout(1600);

      // Turn on Dark mode & Reduce Motion
      await page.getByRole('button', { name: 'Open settings' }).click();
      await page.waitForTimeout(200);
      await page.getByRole('radio', { name: 'Dark', exact: true }).click();
      await page.getByRole('button', { name: 'Reduce Motion' }).click();
      await page.keyboard.press('Escape');
      await page.waitForTimeout(350);

      // TEST 1: Typing "Budapest" continuously inside NewGameSheet without losing focus!
      await page.getByRole('button', { name: /Airlinova menu/i }).click();
      await page.waitForTimeout(200);
      await page.getByRole('button', { name: /New Airline/i }).click();
      await page.waitForTimeout(300);

      const homeInput = page.locator('#ng-home');
      await homeInput.click();
      await page.keyboard.type('Budapest', { delay: 35 });
      await page.waitForTimeout(150);
      const typedValue = await homeInput.inputValue();
      const stillFocused = await homeInput.evaluate((el) => document.activeElement === el);
      if (typedValue !== 'Budapest' || !stillFocused) {
        throw new Error(
          `Typing focus bug detected! value="${typedValue}", stillFocused=${stillFocused}`,
        );
      }
      await page.keyboard.press('Escape');
      await page.waitForTimeout(250);

      const axeReports = [];

      // TEST 2: Route Planner -> Available Planes (shows in-fleet planes with free block hours!)
      await page.getByRole('button', { name: 'Open route' }).click();
      await page.waitForTimeout(250);
      await page.getByPlaceholder(/Search destination/i).click();
      await page.keyboard.type('LHR', { delay: 30 });
      await page.waitForTimeout(250);
      await page.locator('.rp-dest-option').first().click();
      await page.waitForTimeout(400);
      const availHeaderVisible = await page.getByText(/Available Planes \(1\)/i).isVisible();
      if (!availHeaderVisible) {
        throw new Error('Expected "Available Planes (1)" in Route Planner');
      }
      await page.screenshot({ path: resolve(OUT_DIR, 'imp-route-planner-available-dark.png') });
      axeReports.push(await runAxe(page, 'route-planner-available-dark'));

      await page.getByRole('button', { name: 'Launch route' }).click();
      await page.waitForTimeout(300);
      await page.getByRole('button', { name: 'Next Week' }).click();
      await page.waitForTimeout(350);

      // TEST 3: Aircraft Market -> Search ("A321") + Brand Filter ("Boeing") without focus loss
      await page.getByRole('button', { name: 'Order aircraft' }).click();
      await page.waitForTimeout(300);
      const mktSearch = page.getByLabel('Search aircraft market');
      await mktSearch.click();
      await page.keyboard.type('A321', { delay: 30 });
      await page.waitForTimeout(150);
      if ((await mktSearch.inputValue()) !== 'A321') {
        throw new Error('Market search input lost characters while typing');
      }
      await page.getByRole('button', { name: 'Clear aircraft search' }).click();
      await page.waitForTimeout(150);
      await page.getByRole('button', { name: /^Boeing \(/i }).click();
      await page.waitForTimeout(250);
      await page.screenshot({ path: resolve(OUT_DIR, 'imp-market-search-brand-dark.png') });
      axeReports.push(await runAxe(page, 'market-search-brand-dark'));
      await page.keyboard.press('Escape');
      await page.waitForTimeout(200);

      // TEST 4: Finance -> Forecast (12w), Unit Econ (RASK/CASK/Grade), Fuel Index Gauge
      await page.getByRole('button', { name: 'Finance' }).click();
      await page.waitForTimeout(300);
      await page.getByRole('radio', { name: 'Forecast' }).click();
      await page.waitForTimeout(250);
      await page.screenshot({ path: resolve(OUT_DIR, 'imp-finance-forecast-dark.png') });
      axeReports.push(await runAxe(page, 'finance-forecast-dark'));

      await page.getByRole('radio', { name: 'Unit Econ' }).click();
      await page.waitForTimeout(250);
      await page.screenshot({ path: resolve(OUT_DIR, 'imp-finance-unit-econ-dark.png') });
      axeReports.push(await runAxe(page, 'finance-unit-econ-dark'));

      await page.getByRole('radio', { name: 'Fuel & Hedging' }).click();
      await page.waitForTimeout(250);
      await page.screenshot({ path: resolve(OUT_DIR, 'imp-finance-fuel-gauge-dark.png') });
      axeReports.push(await runAxe(page, 'finance-fuel-gauge-dark'));
      await page.keyboard.press('Escape');
      await page.waitForTimeout(200);

      // TEST 5: Operations -> Catering Plan & Departure Board
      await page.getByRole('button', { name: 'Hire & train' }).click();
      await page.waitForTimeout(300);
      await page.screenshot({ path: resolve(OUT_DIR, 'imp-operations-catering-dark.png') });
      axeReports.push(await runAxe(page, 'operations-catering-dark'));

      await page.getByRole('radio', { name: 'Departure Board' }).click();
      await page.waitForTimeout(250);
      await page.screenshot({ path: resolve(OUT_DIR, 'imp-operations-departures-dark.png') });
      axeReports.push(await runAxe(page, 'operations-departures-dark'));
      await page.keyboard.press('Escape');
      await page.waitForTimeout(200);

      // TEST 6: Demand Route Finder (Region, Sort By, Fleet Range, Metro Dedup)
      await page.getByRole('button', { name: 'Demand', exact: true }).click();
      await page.waitForTimeout(450);
      await page.screenshot({ path: resolve(OUT_DIR, 'imp-demand-route-finder-dark.png') });
      axeReports.push(await runAxe(page, 'demand-route-finder-dark'));

      console.log(
        JSON.stringify(
          {
            url,
            budapestTypingTest: { typedValue, stillFocused },
            consoleErrors,
            pageErrors,
            failedRequests,
            axeReports,
          },
          null,
          2,
        ),
      );

      if (consoleErrors.length || pageErrors.length || failedRequests.length) {
        throw new Error('Runtime or network errors encountered');
      }
      if (axeReports.some((r) => r.violations.length > 0)) {
        throw new Error('Axe accessibility violations encountered');
      }
    } finally {
      await browser.close();
    }
  } finally {
    devServer.kill('SIGTERM');
    if (process.platform === 'win32' && devServer.pid) {
      spawn('taskkill', ['/pid', String(devServer.pid), '/f', '/t']);
    }
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
