import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const row = (page: Page, field: string) => page.locator('.fit-rows button').filter({ hasText: field });

async function selectPhotos(page: Page, side = false) {
  await page.getByLabel('Your height').fill('165');
  for (const view of side ? ['front', 'side'] : ['front']) {
    await page.locator('input[type=file][aria-label="' + (view === 'front' ? 'Front' : 'Side') + ' photo"]')
      .setInputFiles('public/atelier/fit-' + view + '.webp');
    await expect(button(page, 'Change ' + view + ' photo')).toBeEnabled();
  }
}

async function mark(page: Page, x: number, y: number) {
  const svg = page.locator('.photo-ruler');
  await svg.scrollIntoViewIfNeeded();
  const target = await svg.evaluate((element, [x, y]) => {
    const p = new DOMPoint(x, y).matrixTransform((element as SVGSVGElement).getScreenCTM()!);
    return { x: p.x, y: p.y };
  }, [x, y]);
  await page.mouse.click(target.x, target.y);
}

test('a front and side photo give adjustable estimates, tape overrides and a text export', async ({page}) => {
  const writes: string[] = [];
  page.on('request', r => {
    if (!['GET', 'HEAD'].includes(r.method()) && r.url().includes('/api/')) writes.push(r.url());
  });
  await page.goto('/');
  await button(page, 'Measure from photo').click();
  await selectPhotos(page, true);
  await button(page, 'Auto-detect measurements & size').click();
  // Auto-detect may land on review (all fields found) or guides (missing fields).
  // Return to guides so the test can adjust the remaining guides.
  const adjust = button(page, 'Adjust guides');
  try { await adjust.waitFor({ state: 'visible', timeout: 5000 }); await adjust.click(); } catch { /* already on guides */ }
  await expect(row(page, 'Shoulder width')).toContainText('cm', { timeout: 45000 });
  await expect(row(page, 'Waist')).toContainText('cm');
  await row(page, 'Garment length').click();
  await mark(page, 311, 217);
  await mark(page, 311, 852);
  await expect(row(page, 'Garment length')).toContainText('cm');
  const before = await row(page, 'Garment length').textContent();
  await page.getByLabel(/length point 2/).press('Shift+ArrowDown');
  await expect(row(page, 'Garment length')).not.toHaveText(before!);
  await button(page, 'Side photo').click();
  await expect(row(page, 'Hip')).toContainText('cm');
  await button(page, 'Review measurements').click();
  await page.getByLabel('Bust in cm').fill('301');
  await expect(button(page, 'Use in My SilaiID')).toBeDisabled();
  await page.getByLabel('Bust in cm').fill('91');
  await page.getByLabel('Waist in cm').fill('74');
  const download = page.waitForEvent('download');
  await button(page, 'Download text').click();
  const text = await readFile(await (await download).path(), 'utf8');
  expect(text).toContain('Waist around – 74 cm (entered by hand)');
  expect(text).toMatch(/Garment length .*photo estimate/);
  expect(text).not.toMatch(/blob:|data:image/);
  await button(page, 'Use in My SilaiID').click();
  await expect(page.locator('.measurement-fields input').nth(1)).toHaveValue('74');
  await expect(page.locator('.measurement-fields label').nth(1)).not.toContainText('Photo estimate');
  await expect(page.locator('.measurement-fields label').nth(3)).toContainText('Photo estimate');
  await expect(page.getByLabel(/I have checked these measurements/)).not.toBeChecked();
  expect(writes).toEqual([]);
});

test('a garment copy uses marked seam and hem points and stays out of the body profile', async ({page}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await button(page, 'Measure from photo').click();
  await page.getByRole('button', { name: /Copy a garment/ }).click();
  await selectPhotos(page);
  await button(page, 'Place guides manually').click();
  await mark(page, 360, 45);
  await mark(page, 360, 1095);
  await row(page, 'Shoulder seams').click();
  await mark(page, 250, 248);
  await mark(page, 475, 248);
  await row(page, 'Garment length').click();
  await mark(page, 320, 225);
  await mark(page, 320, 466);
  await button(page, 'Review measurements').click();
  await expect(page.getByLabel('Waist in cm')).toHaveValue('');
  await expect(page.getByLabel('Shoulder seams in cm')).not.toHaveValue('');
  await button(page, 'Use in design').click();
  await expect(page.locator('.fit-summary')).toContainText('Photo estimate');
  await page.getByText('Construction & finished dimensions').click();
  await page.getByLabel(/Finished shoulder/).fill('35');
  await expect(page.locator('.fit-summary small', { hasText: 'Photo estimate' })).toHaveCount(1);
  await button(page, 'Open navigation').click();
  await button(page, 'My SilaiID').click();
  await expect(page.locator('.measurement-fields input').nth(3)).toHaveValue('');
});

test('example values stay separate, with manual marking available when WebGL is unavailable', async ({page}) => {
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = new Proxy(original, {
      apply: (fn, target, args) => args[0] === 'webgl2' ? null : Reflect.apply(fn, target, args),
    });
  });
  await page.goto('/');
  await button(page, 'Measure from photo').click();
  await button(page, 'Try example photos').click();
  await expect(page.getByText(/Automatic guides need WebGL/)).toBeVisible();
  await mark(page, 360, 45);
  await mark(page, 360, 1095);
  await expect(row(page, 'Height scale')).toContainText('165 cm');
  await button(page, 'Review measurements').click();
  await expect(button(page, 'Use in My SilaiID')).toHaveCount(0);
  await expect(button(page, 'Download text')).toHaveCount(0);
  await button(page, 'Use my photos').click();
  await expect(page.getByLabel('Your height')).toHaveValue('');
  await expect(button(page, 'Auto-detect measurements & size')).toBeDisabled();
});
