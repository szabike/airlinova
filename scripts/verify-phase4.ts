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
const OUT_DIR = resolve(ROOT, 'artifacts/phase4');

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
  await page.waitForTimeout(500);
}

async function main() {
  mkdirSync(OUT_DIR, { recursive: true });
  const port = 5184;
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

      // Turn on Reduce Motion briefly so Next Week ticks instantly for financial history
      await page.getByRole('button', { name: 'Open settings' }).click();
      await page.waitForTimeout(200);
      await page.getByRole('radio', { name: 'Light', exact: true }).click();
      await page.getByRole('button', { name: 'Reduce Motion' }).click();
      await page.keyboard.press('Escape');
      await page.waitForTimeout(400);

      // Launch VIE -> LHR and run 2 weeks so real revenue, costs & history exist
      await page.getByRole('button', { name: 'Open route' }).click();
      await page.waitForTimeout(250);
      await page.getByPlaceholder(/Search destination/i).fill('LHR');
      await page.waitForTimeout(200);
      await page.locator('.rp-dest-option').first().click();
      await page.waitForTimeout(350);
      await page.getByRole('button', { name: 'Launch route' }).click();
      await page.waitForTimeout(300);

      await page.getByRole('button', { name: 'Next Week' }).click();
      await page.waitForTimeout(350);
      await page.getByRole('button', { name: 'Next Week' }).click();
      await page.waitForTimeout(350);

      const axeReports = [];

      // 1. Overview Sheet (O) — Light & Dark
      await page.keyboard.press('o');
      await page.waitForTimeout(350);
      await page.screenshot({ path: resolve(OUT_DIR, 'phase4-overview-light.png') });
      axeReports.push(await runAxe(page, 'overview-light'));

      await page.keyboard.press('Escape');
      await page.waitForTimeout(200);
      await setTheme(page, 'Dark');
      await page.keyboard.press('o');
      await page.waitForTimeout(350);
      await page.screenshot({ path: resolve(OUT_DIR, 'phase4-overview-dark.png') });
      axeReports.push(await runAxe(page, 'overview-dark'));

      // Scroll Overview to inspect WaterfallChart, Weekly P&L, Cost Mix, and World Economy
      await page.evaluate(() => {
        const body = document.querySelector('.sheet-body');
        if (body) body.scrollTop = body.scrollHeight;
      });
      await page.waitForTimeout(200);
      await page.screenshot({ path: resolve(OUT_DIR, 'phase4-overview-charts-dark.png') });

      // 2. Finance Sheet -> Balance Sheet & Fuel/Hedging
      await page.getByRole('button', { name: /Open Finance/i }).click();
      await page.waitForTimeout(350);
      await page.getByRole('radio', { name: 'Balance Sheet' }).click();
      await page.waitForTimeout(250);
      await page.screenshot({ path: resolve(OUT_DIR, 'phase4-finance-balance-dark.png') });
      axeReports.push(await runAxe(page, 'finance-balance-dark'));

      await page.getByRole('radio', { name: 'Fuel & Hedging' }).click();
      await page.waitForTimeout(250);
      await page.getByRole('button', { name: /Lock 50% Hedge/i }).click();
      await page.waitForTimeout(250);
      await page.getByRole('button', { name: '$350K' }).click();
      await page.waitForTimeout(250);
      const activeText = await page.getByText('Active', { exact: true }).first().isVisible();
      if (!activeText) throw new Error('Fuel efficiency programme did not activate');
      await page.screenshot({ path: resolve(OUT_DIR, 'phase4-finance-fuel-dark.png') });
      axeReports.push(await runAxe(page, 'finance-fuel-dark'));

      // Switch to Light mode Loans tab
      await page.keyboard.press('Escape');
      await page.waitForTimeout(200);
      await setTheme(page, 'Light');
      await page.getByRole('button', { name: 'Finance' }).click();
      await page.waitForTimeout(300);
      await page.getByRole('radio', { name: 'Loans' }).click();
      await page.waitForTimeout(250);
      await page.screenshot({ path: resolve(OUT_DIR, 'phase4-finance-loans-light.png') });
      axeReports.push(await runAxe(page, 'finance-loans-light'));

      // Mobile responsive check on Overview sheet
      await page.keyboard.press('Escape');
      await page.waitForTimeout(200);
      await page.setViewportSize({ width: 390, height: 844 });
      await page.keyboard.press('o');
      await page.waitForTimeout(350);
      await page.screenshot({ path: resolve(OUT_DIR, 'phase4-overview-390x844-light.png') });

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
