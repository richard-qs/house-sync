import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { chromium } from 'playwright';

const { values: { label } } = parseArgs({ options: { label: { type: 'string' } } });
if (!label || !/^[a-z0-9][a-z0-9_-]*$/i.test(label)) {
  throw new Error('Use --label before (letters, digits, hyphens and underscores).');
}

const url = 'http://127.0.0.1:8766';
const output = join('out', 'ui-shots', label);
const viewports = [{ width: 1280, height: 800 }, { width: 1920, height: 1080 }];
const panels = ['plan', 'model', 'drawings', 'boq', 'purchasing', 'rates', 'spec', 'changes'];

const browser = await chromium.launch();
try {
  await mkdir(output, { recursive: true });
  for (const viewport of viewports) {
    const page = await browser.newPage({ viewport, deviceScaleFactor: 1 });
    page.setDefaultTimeout(30_000);
    await page.goto(url, { waitUntil: 'domcontentloaded' });
    await page.locator('#revision-label').filter({ hasText: /^Revision \S+/ }).waitFor({ timeout: 120_000 });
    // The saved revision starts additional layout, rate and comparison requests.
    await page.waitForLoadState('networkidle');

    for (const panel of panels) {
      await page.locator(`#tab-${panel}`).click();
      await page.locator(`#panel-${panel}`).waitFor();
      if (panel === 'model') {
        await page.locator('#viewport canvas').waitFor();
        await page.locator('#viewer-message').waitFor({ state: 'hidden' });
      }
      if (panel === 'drawings') {
        const drawing = page.locator('#drawing-preview');
        await drawing.waitFor();
        await drawing.evaluate(image => image.decode());
      }
      const path = join(output, `${viewport.width}-${panel}.png`);
      await page.screenshot({ path, fullPage: true, animations: 'disabled' });
      console.log(path);
    }
    await page.close();
  }
} finally {
  await browser.close();
}
