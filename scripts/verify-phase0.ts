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
const OUT_DIR = resolve(ROOT, 'artifacts/phase0');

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
  const candidates: Parameters<typeof chromium.launch>[0][] = [
    { headless: true },
    { headless: true, channel: 'msedge' },
    { headless: true, channel: 'chrome' },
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

async function main() {
  mkdirSync(OUT_DIR, { recursive: true });
  const port = 5179;
  const url = `http://127.0.0.1:${port}/styleguide`;

  // Start Vite dev server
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
      page.on('pageerror', (err) => {
        pageErrors.push(err.message);
      });
      page.on('requestfailed', (req) => {
        failedRequests.push(`${req.url()} (${req.failure()?.errorText ?? 'failed'})`);
      });

      await page.goto(url, { waitUntil: 'networkidle' });
      await page.evaluate(() => document.fonts.ready);

      const axeReports = [];

      // 1. Capture Light & Dark screenshots at 1440x900, 1024x768, 390x844
      for (const theme of ['light', 'dark'] as const) {
        await page
          .getByRole('radio', { name: theme === 'light' ? 'Light' : 'Dark', exact: true })
          .click();
        await page.waitForTimeout(250);

        for (const vp of VIEWPORTS) {
          await page.setViewportSize({ width: vp.width, height: vp.height });
          await page.waitForTimeout(200);

          // Check no horizontal overflow
          const overflowInfo = await page.evaluate(() => {
            const docW = document.documentElement.scrollWidth;
            const winW = window.innerWidth;
            if (docW <= winW + 1) return null;
            const offenders = Array.from(document.querySelectorAll('*'))
              .map((el) => {
                const r = el.getBoundingClientRect();
                return {
                  tag: el.tagName,
                  cls: el.className,
                  right: Math.round(r.right),
                  width: Math.round(r.width),
                };
              })
              .filter((x) => x.right > winW + 1)
              .slice(0, 8);
            return { docW, winW, offenders };
          });
          if (overflowInfo) {
            throw new Error(
              `Horizontal overflow detected at ${vp.name} (${theme}): ${JSON.stringify(overflowInfo)}`,
            );
          }

          await page.screenshot({
            path: resolve(OUT_DIR, `styleguide-${vp.name}-${theme}.png`),
            fullPage: true,
          });
        }

        // Run Axe at 1440x900 for this theme
        await page.setViewportSize({ width: 1440, height: 900 });
        await page.waitForTimeout(150);
        axeReports.push(await runAxe(page, `1440x900-${theme}`));
      }

      // 2. Test interactive overlays & reduced settings at 1440x900
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.getByRole('radio', { name: 'Light', exact: true }).click();
      await page.waitForTimeout(150);

      // Test Popover one-at-a-time behavior
      await page.getByRole('button', { name: 'Cash $70.79M' }).click();
      await page.waitForTimeout(200);
      const cashDialogVisible = await page
        .getByRole('dialog', { name: 'Cash breakdown' })
        .isVisible();
      if (!cashDialogVisible) throw new Error('Cash popover failed to open');

      await page.getByRole('button', { name: 'Profit/wk +$3.21M' }).click();
      await page.waitForTimeout(350);
      const cashStillOpen = await page.getByRole('dialog', { name: 'Cash breakdown' }).isVisible();
      const profitVisible = await page
        .getByRole('dialog', { name: 'Weekly profit breakdown' })
        .isVisible();
      if (cashStillOpen || !profitVisible) {
        throw new Error(
          `One-at-a-time popover rule failed (cashStillOpen=${cashStillOpen}, profitVisible=${profitVisible})`,
        );
      }
      await page.keyboard.press('Escape');
      await page.waitForTimeout(200);

      // Test Large Sheet + dim/push-back + Axe
      await page.getByRole('button', { name: 'Large Overview Sheet' }).click();
      await page.waitForTimeout(350);
      const sheetOpenAttr = await page.evaluate(() =>
        document.documentElement.getAttribute('data-sheet-open'),
      );
      if (sheetOpenAttr !== 'true') throw new Error('data-sheet-open attribute not set');
      await page.screenshot({
        path: resolve(OUT_DIR, 'styleguide-sheet-large-light.png'),
        fullPage: false,
      });
      axeReports.push(await runAxe(page, 'sheet-large-light'));
      await page.keyboard.press('Escape');
      await page.waitForTimeout(250);

      // Test Floating Inspector
      await page.getByRole('button', { name: 'Open Floating Inspector' }).click();
      await page.waitForTimeout(300);
      await page.screenshot({
        path: resolve(OUT_DIR, 'styleguide-inspector-floating-light.png'),
        fullPage: false,
      });
      await page.keyboard.press('Escape');
      await page.waitForTimeout(200);

      // Test Reduced Motion + Reduced Glass + High Contrast in Dark Mode + Night backdrop
      await page.getByRole('radio', { name: 'Dark', exact: true }).click();
      await page.getByRole('radio', { name: 'Dark Night Side' }).click();
      await page.getByRole('button', { name: 'Reduce Motion' }).click();
      await page.getByRole('button', { name: 'Reduce Glass' }).click();
      await page.getByRole('button', { name: 'High Contrast' }).click();
      await page.waitForTimeout(250);
      await page.screenshot({
        path: resolve(OUT_DIR, 'styleguide-1440x900-dark-high-contrast-reduced.png'),
        fullPage: false,
      });
      axeReports.push(await runAxe(page, 'dark-high-contrast-reduced'));

      // Keyboard navigation check on SegmentedControl
      const listRadio = page.getByRole('radio', { name: 'List' });
      await listRadio.focus();
      await page.keyboard.press('ArrowRight');
      await page.waitForTimeout(150);
      const byTypeChecked = await page
        .getByRole('radio', { name: 'By Type' })
        .getAttribute('aria-checked');
      if (byTypeChecked !== 'true') {
        throw new Error('SegmentedControl ArrowRight keyboard navigation failed');
      }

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
