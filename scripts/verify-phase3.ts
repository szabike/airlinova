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
const OUT_DIR = resolve(ROOT, 'artifacts/phase3');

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
      nodes: v.nodes.map((n) => ({ target: n.target, failureSummary: n.failureSummary })),
    })),
  };
}

async function setTheme(page: Page, theme: 'Light' | 'Dark') {
  await page.getByRole('button', { name: 'Open settings' }).click();
  await page.waitForTimeout(220);
  await page.getByRole('radio', { name: theme, exact: true }).click();
  await page.waitForTimeout(180);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(600);
}

async function main() {
  mkdirSync(OUT_DIR, { recursive: true });
  const port = 5183;
  const url = `http://127.0.0.1:${port}/`;

  const viteBin = resolve(ROOT, 'node_modules/vite/bin/vite.js');
  const server = spawn(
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
      page.on('pageerror', (err) => pageErrors.push(err.message));
      page.on('response', (res) => {
        if (res.status() >= 400) consoleErrors.push(`HTTP ${res.status()} ${res.url()}`);
      });
      page.on('requestfailed', (req) => {
        const errText = req.failure()?.errorText ?? 'failed';
        if (errText === 'net::ERR_ABORTED') return;
        failedRequests.push(`${req.url()} (${errText})`);
      });

      await page.goto(url, { waitUntil: 'domcontentloaded' });
      await page.evaluate(() => document.fonts.ready);
      await page.waitForSelector('canvas.maplibregl-canvas', { timeout: 15_000 });
      await page.waitForTimeout(1800);

      // Verify Airlinova rebrand
      const title = await page.title();
      if (!title.includes('Airlinova')) throw new Error(`Expected Airlinova title, got ${title}`);

      const axeReports = [];
      await setTheme(page, 'Light');

      // 1. Aircraft Market Sheet (Light + Lease order + Delivery Queue + Dark)
      await page.getByRole('button', { name: 'Order aircraft' }).click();
      await page.waitForTimeout(350);
      await page.screenshot({ path: resolve(OUT_DIR, 'phase3-market-light.png') });
      axeReports.push(await runAxe(page, 'market-light'));

      await page.getByRole('button', { name: /Lease 1×/i }).click();
      await page.waitForTimeout(300);
      await page.getByRole('radio', { name: 'Delivery Queue' }).click();
      await page.waitForTimeout(250);
      const deliveryVisible = await page
        .getByText(/wks|wk/i)
        .first()
        .isVisible();
      if (!deliveryVisible) throw new Error('Delivery queue did not show leased aircraft');
      await page.keyboard.press('Escape');
      await page.waitForTimeout(250);

      // 2. Fleet Inspector + Cabin Editor
      await page
        .getByRole('button', { name: /Operations/i })
        .first()
        .click();
      await page.waitForTimeout(350);
      await page.locator('.flt-ac-head').first().click();
      await page.waitForTimeout(200);
      await page.getByRole('button', { name: 'Configure cabin' }).click();
      await page.waitForTimeout(250);
      await page.screenshot({ path: resolve(OUT_DIR, 'phase3-fleet-cabin-light.png') });
      axeReports.push(await runAxe(page, 'fleet-cabin-light'));
      await page.keyboard.press('Escape');
      await page.waitForTimeout(200);

      // 3. Operations / Crew & OTP Sheet (Dark)
      await setTheme(page, 'Dark');
      await page.getByRole('button', { name: 'Hire & train' }).click();
      await page.waitForTimeout(350);
      await page.getByRole('button', { name: 'Hire +4' }).first().click();
      await page.waitForTimeout(250);
      const trainingVisible = await page.getByText(/Pilot Training Pipeline/i).isVisible();
      if (!trainingVisible) throw new Error('Pilot training pipeline did not appear after hiring');
      await page.screenshot({ path: resolve(OUT_DIR, 'phase3-operations-crew-dark.png') });
      axeReports.push(await runAxe(page, 'operations-crew-dark'));
      await page.keyboard.press('Escape');
      await page.waitForTimeout(250);

      // 4. Airport Inspector: Lease gates -> Upgrade Hub to Focus City (Light)
      await setTheme(page, 'Light');
      await page.getByRole('button', { name: 'Hubs & gates' }).click();
      await page.waitForTimeout(350);
      const leaseGateBtn = page.getByRole('button', { name: /^Lease 1 gate/i });
      for (let i = 0; i < 4; i++) {
        await leaseGateBtn.click();
        await page.waitForTimeout(120);
      }
      await page.getByRole('button', { name: /Upgrade to Focus City/i }).click();
      await page.waitForTimeout(300);
      const focusBadge = await page
        .getByText(/Focus City/i)
        .first()
        .isVisible();
      if (!focusBadge) throw new Error('VIE hub did not upgrade to Focus City');
      await page.screenshot({ path: resolve(OUT_DIR, 'phase3-airport-hub-light.png') });
      axeReports.push(await runAxe(page, 'airport-hub-light'));

      // 5. Responsive check on mobile 390x844
      await page.setViewportSize({ width: 390, height: 844 });
      await page.waitForTimeout(400);
      await page.screenshot({ path: resolve(OUT_DIR, 'phase3-mobile-390x844-light.png') });

      const summary = {
        url,
        title,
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
        throw new Error('Axe accessibility violations encountered');
      }
    } finally {
      if (consoleErrors.length || pageErrors.length || failedRequests.length) {
        console.error('Diagnostics:', { consoleErrors, pageErrors, failedRequests });
      }
      await browser.close();
    }
  } finally {
    server.kill();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
