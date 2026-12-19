import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';

const dress = { id: 'dress', name: 'Blue studio dress', garment: 'Dress', neckline: 'Round', sleeves: 'Sleeveless', silhouette: 'Straight', color: '#315d91', pattern: 'Plain', finished_dimensions: { length: 96 } };
const profiles = [
  { id: 'fuller', name: 'Fuller proportions', version: 2, bust: 120, waist: 108, hip: 132, shoulder: 44, length: 105 },
  { id: 'standard', name: 'Standard proportions', version: 1, bust: 90, waist: 76, hip: 98, shoulder: 38, length: 105 },
];

// Software WebGL makes this rendering check reproducible on GPU-less CI hosts.
test.use({ launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] } });

test('measured mannequin renders, changes profiles, rotates and exports at real scale', async ({ page }, testInfo) => {
  const errors: string[] = [];
  page.on('pageerror', error => { errors.push(error.message); console.error(error.stack); });
  await page.route('**/api/v1/**', route => {
    const endpoint = new URL(route.request().url()).pathname.split('/api/v1')[1];
    if (endpoint === '/complete-looks/options') return route.fulfill({ json: { designs: [], beauty_looks: [], tryons: [], palette: null } });
    return route.fulfill({ json: endpoint === '/profiles' ? profiles : endpoint === '/designs' ? [dress] : endpoint === '/color/profile' ? null : [] });
  });
  await page.addInitScript(({ dress }) => {
    sessionStorage.setItem('silai-token', 'local-preview-test');
    sessionStorage.setItem('silai-name', 'Preview test');
    sessionStorage.setItem('silai-draft:local-preview-test', JSON.stringify({ design: dress, view: 'avatar' }));
  }, { dress });
  await page.goto('/');
  const canvas = page.getByTestId('avatar-canvas');
  await expect(canvas).toHaveAttribute('data-ready', 'true', { timeout: 90000 });
  await expect(page.getByLabel('Measurement version')).toHaveValue('standard');
  await expect(page.getByLabel('Model measurements')).toContainText('90');
  await page.locator('.avatar-stage').screenshot({ path: testInfo.outputPath('front.png') });

  for (const view of ['side', 'back', 'front']) {
    await page.getByRole('button', { name: view, exact: true }).click();
    await expect(page.getByRole('button', { name: view, exact: true })).toHaveAttribute('aria-pressed', 'true');
    if (view !== 'front') await page.locator('.avatar-stage').screenshot({ path: testInfo.outputPath(`${view}.png`) });
  }
  await page.getByLabel('Measurement version').selectOption('fuller');
  await expect(page.getByLabel('Model measurements')).toContainText('120');
  await expect(canvas).toHaveAttribute('data-ready', 'true');
  await page.locator('.avatar-stage').screenshot({ path: testInfo.outputPath('fuller.png') });
  await page.getByLabel('Height (cm)', { exact: true }).fill('185');
  await expect(canvas).toHaveAttribute('data-ready', 'true');
  // Height must not rescale measured bust/waist/hip values.
  await expect(page.getByLabel('Model measurements')).toContainText('120');

  await page.getByRole('button', { name: 'Hide outfit' }).click();
  await expect(page.getByRole('button', { name: 'Show outfit' })).toBeVisible();
  await page.locator('.avatar-stage').screenshot({ path: testInfo.outputPath('body.png') });
  await page.getByRole('button', { name: 'Show outfit' }).click();
  const downloading = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download 3D model' }).click();
  const download = await downloading;
  const bytes = await readFile((await download.path())!);
  expect(bytes.toString('utf8', 0, 4)).toBe('glTF');
  expect(bytes.readUInt32LE(4)).toBe(2);
  const jsonLength = bytes.readUInt32LE(12);
  const gltf = JSON.parse(bytes.toString('utf8', 20, 20 + jsonLength));
  const model = gltf.nodes.find((node: { name?: string }) => node.name === 'SilaiID measurement mannequin');
  expect(model.extras.heightCm).toBe(185);
  expect(model.extras.measurements.bust).toBe(1.2);
  expect(gltf.nodes.some((node: { name?: string }) => node.name === 'garment-shell')).toBe(true);

  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator('.avatar-stage').screenshot({ path: testInfo.outputPath('mobile.png') });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  expect(errors).toEqual([]);
});
