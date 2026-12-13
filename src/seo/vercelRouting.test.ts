import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import * as routeConstants from '../constants/routes';
import { INDEXABLE_ROUTES } from './routeMetadata';
import { APP_SHELL_FILE, renderStaticHtmlFiles, staticFileForRoute } from './staticHtml';

type VercelConfig = {
  trailingSlash?: boolean;
  rewrites: Array<{ source: string; destination: string }>;
  headers: Array<{ source: string; headers: Array<{ key: string; value: string }> }>;
};

const root = resolve(__dirname, '../..');
const vercel = JSON.parse(readFileSync(resolve(root, 'vercel.json'), 'utf8')) as VercelConfig;
const appSource = readFileSync(resolve(root, 'src/app/app.tsx'), 'utf8');

/** Every <Route path> in app.tsx, in Vercel's `:param` syntax (the `*` catch-all excluded). */
function appRoutePaths(): string[] {
  const literal = [...appSource.matchAll(/path="([^"]+)"/g)].map((m) => m[1]);
  const constants = [...appSource.matchAll(/path=\{([A-Z_]+)\}/g)].map((m) => {
    const value = (routeConstants as Record<string, unknown>)[m[1]];
    if (typeof value !== 'string') throw new Error(`Unknown route constant ${m[1]}`);
    return value;
  });
  return [...literal, ...constants].filter((path) => path !== '*');
}

const routes = appRoutePaths();
const rewrites = new Map(vercel.rewrites.map((r) => [r.source, r.destination]));
const noindexSources = new Set(
  vercel.headers.filter((h) => h.headers.some((x) => x.key === 'X-Robots-Tag' && x.value === 'noindex')).map((h) => h.source),
);

describe('D9-B vercel.json routing', () => {
  it('finds the application routes in app.tsx', () => {
    expect(routes).toEqual(expect.arrayContaining(['/', '/calculator', '/login', '/input-data', '/upload', '/methodology/:slug']));
    expect(routes.length).toBeGreaterThan(30);
  });

  it('serves each indexable route its own HTML file (the homepage is index.html)', () => {
    for (const path of Object.keys(INDEXABLE_ROUTES)) {
      if (path === '/') {
        expect(rewrites.has('/')).toBe(false);
      } else {
        expect(rewrites.get(path)).toBe(`/${staticFileForRoute(path)}`);
      }
      expect(noindexSources.has(path)).toBe(false);
    }
  });

  it('serves every other route the noindex app shell with an X-Robots-Tag noindex header', () => {
    const others = routes.filter((path) => !INDEXABLE_ROUTES[path]);
    expect(others).toEqual(expect.arrayContaining(['/login', '/register', '/paid-pilot-scope', '/reports', '/conversion-factors']));
    for (const path of others) {
      expect(rewrites.get(path), path).toBe(`/${APP_SHELL_FILE}`);
      expect(noindexSources.has(path), path).toBe(true);
    }
  });

  it('has no catch-all rewrite, so unknown paths fall through to 404.html with HTTP 404', () => {
    for (const { source } of vercel.rewrites) {
      expect(source).not.toMatch(/\(\.\*\)|\*|\(\(\?!/);
      expect([...routes, ...Object.keys(INDEXABLE_ROUTES)]).toContain(source);
    }
  });

  it('only rewrites to files the build generates, and noindexes the shell files themselves', () => {
    const generated = new Set(Object.keys(renderStaticHtmlFiles(readFileSync(resolve(root, 'index.html'), 'utf8'))).map((f) => `/${f}`));
    for (const { destination } of vercel.rewrites) expect(generated.has(destination), destination).toBe(true);
    expect(noindexSources.has('/app-shell.html')).toBe(true);
    expect(noindexSources.has('/404.html')).toBe(true);
  });

  it('never attaches a noindex header to an indexable page or its generated file', () => {
    // Guard: if a host matched header rules against rewrite destinations, a rule for
    // e.g. /calculator.html or /index.html would noindex the real public page.
    for (const path of Object.keys(INDEXABLE_ROUTES)) {
      expect(noindexSources.has(path), path).toBe(false);
      expect(noindexSources.has(`/${staticFileForRoute(path)}`), path).toBe(false);
    }
  });

  it('redirects trailing slashes to the slashless canonical URL', () => {
    expect(vercel.trailingSlash).toBe(false);
  });
});
