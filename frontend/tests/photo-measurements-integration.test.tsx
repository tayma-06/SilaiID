/**
 * Feature-level integration tests for photo-based measurement estimation.
 *
 * These exercise the real PhotoMeasurements component, the real PhotoRuler guide
 * editor, the real `estimate`/`mergeReading` maths and the real profile form in
 * `App`. MediaPipe inference cannot run in jsdom, so only the on-device model
 * entry point (`detectGuides`) and the browser image decoder are doubled. All
 * geometry, unit conversion, merging and metadata tracking run for real.
 */
import {afterEach,beforeEach,expect,test,vi} from 'vitest';
import {cleanup,fireEvent,render,screen,waitFor,within} from '@testing-library/react';
import App from '../app/page';

const mocks = vi.hoisted(() => ({ detectGuides: vi.fn() }));
vi.mock('../app/lib/poseGuides', () => ({ detectGuides: mocks.detectGuides }));
const { detectGuides } = mocks;

type Point = { x: number; y: number };
const p = (x: number, y: number): Point => ({ x, y });

// A 160 cm person occupying 800 front pixels (0.2 cm/px) and 400 side pixels
// (0.4 cm/px). Chosen so the derived measurements are easy to assert.
const FRONT = {
  height: [p(100, 50), p(100, 850)],
  shoulder: [p(10, 200), p(170, 320)],
  length: [p(20, 200), p(150, 700)],
  bust: [p(10, 290), p(210, 290)],
  waist: [p(10, 370), p(160, 370)],
  hip: [p(10, 450), p(220, 450)],
};
const SIDE = {
  height: [p(80, 430), p(80, 30)],
  bust: [p(10, 150), p(60, 150)],
  waist: [p(10, 190), p(85, 190)],
  hip: [p(10, 230), p(70, 230)],
};

class FakeImage {
  naturalWidth = 800;
  naturalHeight = 1200;
  src = '';
  decode() { return Promise.resolve(); }
}
class FakeResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}

const originalCreate = URL.createObjectURL;
const originalRevoke = URL.revokeObjectURL;

beforeEach(() => {
  detectGuides.mockReset();
  detectGuides.mockImplementation(async (_image: unknown, view: string) => (view === 'front' ? FRONT : SIDE));
  URL.createObjectURL = vi.fn(() => 'blob:photo') as any;
  URL.revokeObjectURL = vi.fn() as any;
  vi.stubGlobal('Image', FakeImage as any);
  vi.stubGlobal('ResizeObserver', FakeResizeObserver as any);
  (SVGSVGElement.prototype as any).getScreenCTM = () => ({ a: 1, b: 0, c: 0, d: 1, e: 0, f: 0, inverse() { return this; } });
  vi.stubGlobal('scrollTo', vi.fn());
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  URL.createObjectURL = originalCreate;
  URL.revokeObjectURL = originalRevoke;
  sessionStorage.clear();
});

const jpeg = (name = 'photo.jpg') => new File(['x'], name, { type: 'image/jpeg' });

async function detectOn(view: 'front' | 'side') {
  fireEvent.change(screen.getByLabelText('Photo view'), { target: { value: view } });
  fireEvent.change(screen.getByLabelText(`Choose ${view} photo`), { target: { files: [jpeg(`${view}.jpg`)] } });
  await screen.findByRole('group', { name: 'height photo guide' });
  fireEvent.click(screen.getByRole('button', { name: /Detect pose guides/ }));
  await waitFor(() => expect(detectGuides).toHaveBeenLastCalledWith(expect.anything(), view));
}

function goToProfile() {
  fireEvent.click(screen.getByRole('button', { name: 'My SilaiID' }));
}

function json(data: unknown) {
  return { ok: true, status: 200, json: async () => data, blob: async () => new Blob([JSON.stringify(data)]) };
}

test('front and side uploads drive detection and measurement calculation', async () => {
  render(<App />);
  goToProfile();
  fireEvent.change(screen.getByLabelText('Standing height (cm)'), { target: { value: '160' } });

  await detectOn('front');
  expect(await screen.findByText(/Shoulder width: 40\.0 cm/)).toBeTruthy();
  expect(screen.getByText(/Garment length: 100\.0 cm/)).toBeTruthy();
  expect(screen.queryByText(/Bust: /)).toBeNull();

  await detectOn('side');
  expect(await screen.findByText(/Bust: 96\.9 cm/)).toBeTruthy();
  expect(screen.getByText(/Waist: 94\.2 cm/)).toBeTruthy();
  expect(screen.getByText(/Hip: 105\.6 cm/)).toBeTruthy();
  expect(detectGuides).toHaveBeenCalledTimes(2);
});

test('manual guide refinement moves a point with the keyboard', async () => {
  render(<App />);
  goToProfile();
  fireEvent.change(screen.getByLabelText('Standing height (cm)'), { target: { value: '160' } });
  await detectOn('front');
  await screen.findByText(/Shoulder width: 40\.0 cm/);

  const handle = screen.getByRole('group', { name: /height point 1, x 100, y 50/ });
  fireEvent.keyDown(handle, { key: 'ArrowDown' });
  expect(await screen.findByRole('group', { name: /height point 1, x 100, y 51/ })).toBeTruthy();
});

test('rejects unsupported photos and reports an unavailable pose model without blocking manual placement', async () => {
  render(<App />);
  goToProfile();

  fireEvent.change(screen.getByLabelText('Choose front photo'), {
    target: { files: [new File(['x'], 'drawing.gif', { type: 'image/gif' })] },
  });
  expect(await screen.findByText(/Choose a JPEG, PNG or WebP image under 10 MB/)).toBeTruthy();

  detectGuides.mockRejectedValueOnce(new Error('The on-device pose model could not load. Place the guides manually or retry when the model is available.'));
  fireEvent.change(screen.getByLabelText('Choose front photo'), { target: { files: [jpeg()] } });
  await screen.findByRole('group', { name: 'height photo guide' });
  fireEvent.click(screen.getByRole('button', { name: /Detect pose guides/ }));
  expect(await screen.findByText(/pose model could not load/)).toBeTruthy();
  // The photo ruler stays mounted so the user can still place guides by hand.
  expect(screen.getByRole('group', { name: 'height photo guide' })).toBeTruthy();
});

test('applying estimates preserves manual values, records metadata, resets approval, saves and is reused in the fitting room', async () => {
  sessionStorage.setItem('silai-token', 'test-token');
  let posted: any = null;
  let savedProfiles: any[] = [];
  const fetchMock = vi.fn(async (input: any, init?: any) => {
    const url = String(input);
    const method = (init?.method || 'GET').toUpperCase();
    if (url.endsWith('/profiles') && method === 'POST') {
      posted = JSON.parse(init.body);
      const stored = { ...posted, id: 'm-photo', version: 1, unit: 'cm', created: '2026-01-01T00:00:00Z' };
      savedProfiles = [stored];
      return json(stored);
    }
    if (url.endsWith('/profiles')) return json(savedProfiles);
    if (url.endsWith('/avatars') && method === 'POST') {
      return json({ id: 'a1', ...JSON.parse(init.body), measurements: savedProfiles[0], visualization: 'Not a fitting guarantee' });
    }
    if (url.endsWith('/avatars')) return json([]);
    if (url.endsWith('/complete-looks/options')) return json({ designs: [], beauty_looks: [], tryons: [], palette: null });
    if (url.endsWith('/complete-looks')) return json([]);
    if (url.endsWith('/color/profile')) return json(null);
    if (url.endsWith('/phone-verification/status')) return json({ configured: false, verified: false });
    if (url.endsWith('/applink/subscription/preferences')) return json({preferences: {
      fashion_notifications: false, tailoring_updates: false, consent: false, frequency: 'monthly',
    }, operator_status: null});
    if (url.endsWith('/designs') || url.endsWith('/feedback') || url.endsWith('/notifications')) return json([]);
    return json([]);
  });
  vi.stubGlobal('fetch', fetchMock);

  render(<App />);
  await waitFor(() => expect(fetchMock).toHaveBeenCalled());
  goToProfile();
  fireEvent.change(screen.getByLabelText('Standing height (cm)'), { target: { value: '160' } });

  await detectOn('front');
  await detectOn('side');
  await screen.findByText(/Bust: 96\.9 cm/);

  // A manually entered value that the photos do not estimate must survive.
  fireEvent.change(screen.getByRole('spinbutton', { name: /^sleeve/i }), { target: { value: '55' } });
  // Pre-approve so we can prove applying estimates flips it back to false.
  fireEvent.click(screen.getByLabelText(/I have checked these measurements and approve saving them/));
  expect((screen.getByLabelText(/I have checked these measurements and approve saving them/) as HTMLInputElement).checked).toBe(true);

  fireEvent.click(screen.getByLabelText(/I reviewed these estimates and will verify them with a tape/));
  fireEvent.click(screen.getByRole('button', { name: 'Apply photo estimates' }));

  expect((screen.getByRole('spinbutton', { name: /^shoulder/i }) as HTMLInputElement).value).toBe('40');
  expect((screen.getByRole('spinbutton', { name: /^sleeve/i }) as HTMLInputElement).value).toBe('55');
  expect((screen.getByLabelText(/I have checked these measurements and approve saving them/) as HTMLInputElement).checked).toBe(false);

  // Saving requires re-approval after the estimates changed the numbers.
  fireEvent.click(screen.getByLabelText(/I have checked these measurements and approve saving them/));
  fireEvent.click(screen.getByRole('button', { name: /Save measurement version/ }));
  await screen.findByText('A new measurement version has been saved.', {}, { timeout: 5000 });

  expect(posted.photo_estimates.sort()).toEqual(['bust', 'hip', 'length', 'shoulder', 'waist']);
  expect(posted.shoulder).toBe(40);
  expect(Number(posted.sleeve)).toBe(55);
  expect(posted.approved).toBe(true);
  expect(Number(posted.bust)).toBeCloseTo(96.88, 1);

  // Retrieve: the history entry reloads the saved (still cm) values.
  fireEvent.click(screen.getByRole('button', { name: 'Use values' }));
  expect((screen.getByRole('spinbutton', { name: /^shoulder/i }) as HTMLInputElement).value).toBe('40');

  // Fitting room reuse: the saved version is selectable as an avatar snapshot.
  const avatarSelect = screen.getByLabelText('Avatar measurement version');
  expect(within(avatarSelect).getByRole('option', { name: /My SilaiID · v1/ })).toBeTruthy();
});

test('applying estimates converts centimetres into the active profile unit', async () => {
  render(<App />);
  goToProfile();
  fireEvent.change(screen.getByLabelText('Standing height (cm)'), { target: { value: '160' } });
  fireEvent.change(screen.getByLabelText('Unit'), { target: { value: 'in' } });

  await detectOn('front');
  await screen.findByText(/Shoulder width: 40\.0 cm/);
  fireEvent.click(screen.getByLabelText(/I reviewed these estimates and will verify them with a tape/));
  fireEvent.click(screen.getByRole('button', { name: 'Apply photo estimates' }));

  // 40 cm -> 15.75 in, kept as a real conversion of the on-screen cm reading.
  const shoulder = screen.getByRole('spinbutton', { name: /^shoulder/i }) as HTMLInputElement;
  expect(Number(shoulder.value)).toBeCloseTo(15.75, 2);
});
