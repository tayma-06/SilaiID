import { expect, test } from '@playwright/test';

// These specs target the redesigned (playful) app shell in app/page.tsx, which
// superseded the earlier Workspace/AtelierNavigation screens. They exercise the
// same user goals (customise a garment, persist a draft across reload, mobile
// navigation, on-device beauty/colour previews) using stable accessible locators.

test('a guest can recolour a garment and edit its details in Design Studio', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Design Studio', exact: true }).click();
  await page.getByRole('button', { name: /Start with a blank canvas/ }).click();

  const preview = page.getByRole('img', { name: '#d9533f A-line Kameez with Round neckline' });
  await expect(preview).toBeVisible();

  await page.getByLabel('Design name').fill('Midnight Indigo');
  await page.getByLabel('Fabric preference').fill('Silk');
  await expect(page.getByLabel('Design name')).toHaveValue('Midnight Indigo');
  await expect(page.getByLabel('Fabric preference')).toHaveValue('Silk');

  const neckline = page.getByRole('group', { name: 'Neckline' });
  await expect(neckline.getByRole('button', { name: 'Round' })).toHaveAttribute('aria-pressed', 'true');
  await neckline.getByRole('button', { name: 'Square' }).click();
  await expect(neckline.getByRole('button', { name: 'Square' })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('img', { name: '#d9533f A-line Kameez with Square neckline' })).toBeVisible();

  await page.getByRole('button', { name: 'Choose #40584d' }).click();
  await expect(page.getByRole('img', { name: '#40584d A-line Kameez with Square neckline' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Choose #40584d' })).toHaveAttribute('aria-pressed', 'true');
});

test('a signed-in design draft survives navigation and a browser reload', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Sign in' }).click();
  const auth = page.getByRole('dialog', { name: 'Make this studio yours.' });
  await auth.getByLabel('Your name').fill('Draft Tester');
  await auth.getByLabel('Email', { exact: true }).fill(`draft-${Date.now()}@example.test`);
  await auth.getByLabel('Password', { exact: true }).fill('Local-test-only-2026!');
  await auth.getByRole('button', { name: 'Create my workspace' }).click();
  await expect(auth).toHaveCount(0);

  await page.getByRole('button', { name: 'Design Studio', exact: true }).click();
  await page.getByRole('button', { name: /Start with a blank canvas/ }).click();
  await page.getByLabel('Design name').fill('Reload Persistence');
  await page.getByRole('group', { name: 'Neckline' }).getByRole('button', { name: 'Square' }).click();
  await page.getByRole('button', { name: 'Choose #40584d' }).click();
  await expect(page.getByRole('img', { name: '#40584d A-line Kameez with Square neckline' })).toBeVisible();

  await page.getByRole('button', { name: 'My designs', exact: true }).click();
  await page.getByRole('button', { name: 'Design Studio', exact: true }).click();
  await expect(page.getByLabel('Design name')).toHaveValue('Reload Persistence');

  await page.reload();
  await expect(page.locator('.breadcrumb b')).toHaveText('Design Studio');
  await expect(page.getByLabel('Design name')).toHaveValue('Reload Persistence');
  await expect(page.getByLabel('Fabric preference')).toHaveValue('Cotton');
  await expect(page.getByRole('img', { name: '#40584d A-line Kameez with Square neckline' })).toBeVisible();
});

test('mobile navigation opens, closes and navigates without horizontal overflow', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');

  await page.getByRole('button', { name: 'Open navigation' }).click();
  const close = page.getByRole('button', { name: 'Close navigation' });
  await expect(close).toBeVisible();
  await expect(page.getByRole('button', { name: 'Design Studio', exact: true })).toBeVisible();

  await page.getByRole('button', { name: 'Design Studio', exact: true }).click();
  await expect(page.locator('.breadcrumb b')).toHaveText('Design Studio');
  await expect(close).toHaveCount(0);
  await expect(page.locator('.sidebar.show')).toHaveCount(0);

  await page.getByRole('button', { name: 'Open navigation' }).click();
  await expect(close).toBeVisible();
  // Click the backdrop outside the sidebar (the sidebar covers its center).
  await close.click({ position: { x: 350, y: 400 } });
  await expect(close).toHaveCount(0);
  await expect(page.locator('.sidebar.show')).toHaveCount(0);

  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('sample shades and drapes change the preview without uploading a photo', async ({ page }) => {
  const writes: string[] = [];
  page.on('request', request => {
    if (request.method() !== 'GET' && request.url().includes('/api/v1/')) writes.push(request.url());
  });
  await page.goto('/');
  await page.getByRole('button', { name: 'Beauty Studio', exact: true }).click();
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
