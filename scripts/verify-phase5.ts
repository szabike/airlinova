import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { chromium } from 'playwright';
import type { Browser, Page } from 'playwright';

const ROOT = resolve(import.meta.dirname, '..');
const OUT_DIR = resolve(ROOT, 'artifacts/phase5');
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
    await new Promise((r) => setTimeout(r, 400));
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

async function setTheme(page: Page, theme: 'Light' | 'Dark') {
  await page.getByRole('button', { name: 'Open settings' }).click();
  await page.waitForTimeout(200);
  await page.getByRole('radio', { name: theme, exact: true }).click();
  await page.keyboard.press('Escape');
  await page.waitForTimeout(400);
}

async function main() {
  const port = 5185;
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
      await page.waitForTimeout(1800);

      // Set Light mode + Reduce Motion for crisp deterministic ticks
      await page.getByRole('button', { name: 'Open settings' }).click();
      await page.waitForTimeout(200);
      await page.getByRole('radio', { name: 'Light', exact: true }).click();
      await page.getByRole('button', { name: 'Reduce Motion' }).click();
      await page.keyboard.press('Escape');
      await page.waitForTimeout(400);

      // Launch VIE -> LHR and run 2 weeks so First Departure objective completes & live ticker updates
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

      // 1. Competition Lens (4) -> Rivals Leaderboard + Live Rival Ghost Arcs (Light & Dark)
      await page.keyboard.press('4');
      await page.waitForTimeout(500);
      await page.screenshot({ path: resolve(OUT_DIR, 'phase5-competition-rivals-light.png') });
      axeReports.push(await runAxe(page, 'competition-rivals-light'));

      // Switch to Alliances & Codeshares tab and sign a codeshare
      await page.getByRole('radio', { name: 'Alliances' }).click();
      await page.waitForTimeout(250);
      await page.getByRole('button', { name: 'Sign', exact: true }).first().click();
      await page.waitForTimeout(250);
      await page.screenshot({ path: resolve(OUT_DIR, 'phase5-competition-alliances-light.png') });
      axeReports.push(await runAxe(page, 'competition-alliances-light'));

      // Switch to Dark mode -> Advisor Lens (6)
      await page.keyboard.press('Escape');
      await page.waitForTimeout(200);
      await setTheme(page, 'Dark');
      await page.keyboard.press('6');
      await page.waitForTimeout(350);
      await page.screenshot({ path: resolve(OUT_DIR, 'phase5-advisor-dark.png') });
      axeReports.push(await runAxe(page, 'advisor-dark'));

      // Overview Sheet -> Board & Objectives tab (Dark)
      await page.keyboard.press('Escape');
      await page.waitForTimeout(200);
      await page.keyboard.press('o');
      await page.waitForTimeout(350);
      await page.getByRole('radio', { name: 'Board & Objectives' }).click();
      await page.waitForTimeout(300);
      await page.screenshot({ path: resolve(OUT_DIR, 'phase5-board-objectives-dark.png') });
      axeReports.push(await runAxe(page, 'board-objectives-dark'));

      // News Bell Popover (Light)
      await page.keyboard.press('Escape');
      await page.waitForTimeout(200);
      await setTheme(page, 'Light');
      await page.getByRole('button', { name: 'Notifications' }).click();
      await page.waitForTimeout(250);
      await page.screenshot({ path: resolve(OUT_DIR, 'phase5-news-light.png') });
      axeReports.push(await runAxe(page, 'news-light'));

      // Mobile responsive check on Competition Inspector
      await page.keyboard.press('Escape');
      await page.waitForTimeout(200);
      await page.setViewportSize({ width: 390, height: 844 });
      await page.keyboard.press('4');
      await page.waitForTimeout(350);
      await page.screenshot({ path: resolve(OUT_DIR, 'phase5-competition-390x844-light.png') });

      console.log(
        JSON.stringify({ url, consoleErrors, pageErrors, failedRequests, axeReports }, null, 2),
      );

      if (consoleErrors.length || pageErrors.length || failedRequests.length) {
        throw new Error('Runtime or network errors encountered during Phase 5 verification');
      }
      const anyViolation = axeReports.some((r) => r.violations.length > 0);
      if (anyViolation) {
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
