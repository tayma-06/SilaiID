import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

/**
 * Guard against running the live E2E suite against a stale `next start` build.
 *
 * The previous failure mode: source changed after the last `next build`, so the
 * running server kept serving old HTML and every locator waited out the full
 * timeout. Mtimes alone do not prove which build a server is serving, so this
 * setup first verifies the target really is this checkout's production build by
 * finding this `.next/BUILD_ID` in the served HTML. If it cannot prove that —
 * because the target is `next dev`, a remote/CI server, or an explicit
 * `SILAI_TEST_ORIGIN` — it does not block the run at all.
 */
const DEFAULT_ORIGIN = 'http://127.0.0.1:3000';

function newestSourceMtime(dir: string): number {
  let newest = 0;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    newest = Math.max(
      newest,
      entry.isDirectory() ? newestSourceMtime(full) : statSync(full).mtimeMs,
    );
  }
  return newest;
}

async function probe(origin: string) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const response = await fetch(origin + '/', { signal: controller.signal });
    if (!response.ok) return null;
    return { headers: response.headers, html: await response.text() };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * The build id a running server embeds in its RSC flight payload. App-router
 * pages expose it as `"b":"<id>"`; pages-router pages use `"buildId":"<id>"`.
 * Reading the served id (not the on-disk one) is what lets us catch a server
 * that was never restarted after a newer `next build`.
 */
function servedBuildId(html: string): string | null {
  // The flight payload is embedded as a JS string, so its quotes arrive
  // backslash-escaped (`\"b\":\"<id>\"`). Normalise before matching.
  const normalized = html.replace(/\\"/g, '"');
  for (const pattern of [/"b":"([A-Za-z0-9_-]{8,})"/, /"buildId":"([A-Za-z0-9_-]{8,})"/]) {
    const match = normalized.match(pattern);
    if (match) return match[1];
  }
  return null;
}

export default async function globalSetup() {
  // An explicit target may be a dev server, a teammate's build or a remote
  // deployment whose checkout we cannot inspect. Never second-guess those.
  if (process.env.SILAI_TEST_ORIGIN || process.env.CI) return;

  const root = process.cwd();
  const buildIdPath = join(root, '.next', 'BUILD_ID');
  let buildId: string;
  let built: number;
  try {
    buildId = readFileSync(buildIdPath, 'utf8').trim();
    built = statSync(buildIdPath).mtimeMs;
  } catch {
    return; // No production build present; `next dev` compiles on demand.
  }

  const origin = new URL(DEFAULT_ORIGIN);
  if (!['127.0.0.1', 'localhost'].includes(origin.hostname)) return;

  const served = await probe(DEFAULT_ORIGIN);
  if (!served) return; // Unreachable — let Playwright surface the real error.

  // Only trust the build-id/mtime heuristic for a confirmed production server.
  // `next dev` responds with `Cache-Control: no-store` and no prerender/cache
  // headers.
  const isProduction =
    served.headers.has('x-nextjs-cache') || served.headers.has('x-nextjs-prerender');
  if (!isProduction) return;

  // Compare what the running server actually serves with the build on disk.
  // This is the case mtimes miss: a newer `next build` finished, but the old
  // `next start` process keeps serving the previous build id/HTML.
  const running = servedBuildId(served.html);
  if (running && running !== buildId) {
    throw new Error(
      `The running production server is serving build ${running}, but this checkout ` +
        `has build ${buildId}. A newer build exists on disk and the server was not ` +
        'restarted. Restart `npm run start` (rebuilding first if source changed), or ' +
        'set SILAI_TEST_ORIGIN to intentionally target a different server.',
    );
  }

  const source = Math.max(
    newestSourceMtime(join(root, 'app')),
    statSync(join(root, 'next.config.ts')).mtimeMs,
  );
  if (source > built) {
    throw new Error(
      'The production build predates the current source (app/ or next.config.ts changed ' +
        'after the last build). Run `npm run build` and restart `npm run start` before the ' +
        'e2e suite, or the tests will target stale HTML and hang on missing selectors.',
    );
  }
}
