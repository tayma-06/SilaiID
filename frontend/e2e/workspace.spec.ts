import { expect, test } from '@playwright/test';

test('a guest can recolor a featured look and edit its details in Design Studio', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Explore neckline' }).click();
  const look = page.getByRole('dialog', { name: 'Mulberry Zari' });
  await expect(look.getByRole('img', { name: 'Mulberry Zari outfit' })).toBeVisible();
  await look.getByRole('button', { name: 'Preview #25345b' }).click();
  const sketch = '#25345b A-line Kameez with V-neck neckline';
  await expect(look.getByRole('img', { name: sketch })).toBeVisible();
  await look.getByRole('button', { name: 'Customize this look' }).click();

  await expect(look).toHaveCount(0);
  await expect(page.getByLabel('Design name')).toHaveValue('Mulberry Zari');
  await expect(page.getByLabel('Fabric preference')).toHaveValue('Silk');
  await expect(page.getByRole('button', { name: 'Full', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('img', { name: sketch })).toBeVisible();
  await page.getByRole('button', { name: 'Square', exact: true }).click();
  await expect(page.getByRole('img', { name: '#25345b A-line Kameez with Square neckline' })).toBeVisible();
  await page.getByRole('button', { name: 'Undo style change' }).click();
  await expect(page.getByRole('img', { name: sketch })).toBeVisible();
  await page.getByRole('button', { name: 'Redo style change' }).click();
  await expect(page.getByRole('button', { name: 'Square', exact: true })).toHaveAttribute('aria-pressed','true');
});

test('saved ideas survive gallery filters and a browser reload', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Save Sage Garden' }).click();
  await page.getByRole('button', { name: 'Inspiration', exact: true }).click();
  await page.getByRole('button', { name: 'Kurti', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Save Rose Bloom' })).toBeVisible();
  const remove = page.getByRole('button', { name: 'Remove Sage Garden' });
  await expect(remove).toHaveCount(0);
  await page.getByRole('button', { name: 'Kameez', exact: true }).click();
  await expect(remove).toHaveAttribute('aria-pressed', 'true');

  await page.reload();
  await expect(remove).toBeVisible();
  await page.getByRole('button', { name: 'Saved ideas', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Saved ideas' })).toBeVisible();
  await remove.click();
  await expect(page.getByRole('button', { name: 'Browse inspiration' })).toBeVisible();
});

test('mobile navigation and search support Escape and keyboard selection', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  const menu = page.getByRole('button', { name: 'Open navigation' });
  await menu.click();
  const drawer = page.getByRole('dialog', { name: 'navigation' });
  await expect(drawer.getByRole('button', { name: 'Design Studio' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(drawer).toHaveCount(0);
  await page.getByRole('button', { name: 'Search workspace' }).click();
  const input = page.getByRole('textbox', { name: 'Search pages and designs' });
  await expect(input).toBeFocused();
  await input.fill('measurements');
  await input.press('Enter');
  await expect(page.getByRole('heading', { name: 'Your measurements' })).toBeVisible();
  await menu.click();
  await drawer.getByRole('button', { name: 'My workspace' }).click();
  await expect(page.getByRole('button', { name: 'View look' })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('sample shades and drapes change the preview without uploading a photo', async ({ page }) => {
  const writes: string[] = [];
  page.on('request', request => {
    if (request.method() !== 'GET' && request.url().includes('/api/v1/')) writes.push(request.url());
  });
  await page.goto('/');
  await page.getByRole('button', { name: 'Open Beauty Studio' }).click();
  const canvas = page.locator('.beauty-canvas');
  const lipPixel = () => canvas.evaluate((el: HTMLCanvasElement) => {
    const context = el.getContext('2d')!;
    return Array.from(context.getImageData(el.width * .513, el.height * .623, 1, 1).data);
  });
  await expect(canvas).toHaveAttribute('width', '880');
  const original = await lipPixel();
  // Canvas backends can round the same decoded color a channel value apart.
  const delta = async () => Math.max(...(await lipPixel()).map((value, i) => Math.abs(value - original[i])));
  await page.getByRole('button', { name: 'Lipstick shade Berry' }).click();
  await expect.poll(delta).toBeGreaterThan(15);
  await page.getByRole('button', { name: 'Before', exact: true }).click();
  await expect.poll(delta).toBeLessThanOrEqual(2);
  await expect(page.getByRole('button', { name: 'Save beauty look' })).toBeDisabled();

  await page.getByRole('button', { name: 'Personal Color', exact: true }).click();
  await page.getByRole('checkbox', { name: 'Compare two palettes' }).check();
  await expect(page.getByRole('img', { name: /Sample portrait with .* side by side/ })).toBeVisible();
  await expect(page.locator('.color-canvas')).toHaveAttribute('width', '1760');
  expect(writes).toEqual([]);
});
