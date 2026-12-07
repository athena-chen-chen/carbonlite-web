import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { act, render } from '@testing-library/react';
import { MemoryRouter, useNavigate } from 'react-router-dom';
import { RouteMetadataManager } from './RouteMetadataManager';
import { INDEXABLE_ROUTES, canonicalUrlFor, resolveRouteMetadata } from './routeMetadata';

const root = resolve(__dirname, '../..');
const readProjectFile = (path: string) => readFileSync(resolve(root, path), 'utf8');

const head = {
  canonicals: () => Array.from(document.head.querySelectorAll<HTMLLinkElement>('link[rel="canonical"]')),
  meta: (selector: string) => document.head.querySelector<HTMLMetaElement>(`meta[${selector}]`)?.content,
  count: (selector: string) => document.head.querySelectorAll(`meta[${selector}]`).length,
};

let navigateTo: (path: string) => void = () => undefined;
function NavigationProbe() {
  navigateTo = useNavigate();
  return null;
}

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <RouteMetadataManager />
      <NavigationProbe />
    </MemoryRouter>,
  );
}

beforeEach(() => {
  document.head.innerHTML = '';
  document.title = '';
});

const publicRoutes = ['/', '/calculator', '/pilot', '/about', '/privacy', '/terms'];

describe('RouteMetadataManager', () => {
  it.each(publicRoutes)('sets a self-referencing www canonical, title and description for %s', (path) => {
    renderAt(path);
    const expected = INDEXABLE_ROUTES[path];
    const canonicalUrl = path === '/' ? 'https://www.carbonliteapp.ca/' : `https://www.carbonliteapp.ca${path}`;

    expect(document.title).toBe(expected.title);
    expect(head.meta('name="description"')).toBe(expected.description);
    expect(head.meta('name="robots"')).toBe('index, follow');
    expect(head.canonicals().map((link) => link.href)).toEqual([canonicalUrl]);
    expect(head.meta('property="og:url"')).toBe(canonicalUrl);
    expect(head.meta('property="og:title"')).toBe(expected.title);
    expect(head.meta('name="twitter:description"')).toBe(expected.description);
  });

  it('gives every public route a unique title and description', () => {
    const titles = publicRoutes.map((path) => INDEXABLE_ROUTES[path].title);
    const descriptions = publicRoutes.map((path) => INDEXABLE_ROUTES[path].description);
    expect(new Set(titles).size).toBe(publicRoutes.length);
    expect(new Set(descriptions).size).toBe(publicRoutes.length);
    for (const title of titles) expect(title.length).toBeLessThanOrEqual(60);
    for (const description of descriptions) expect(description!.length).toBeLessThanOrEqual(165);
  });

  it.each([
    '/login',
    '/register',
    '/forgot-password',
    '/set-password',
    '/paid-pilot-scope',
    '/methodology/default-factors',
    '/data-records',
    '/input-data',
    '/reports',
    '/admin/pilot-reviewers',
    '/nonexistent-page-xyz',
  ])('marks %s noindex without a canonical or og:url', (path) => {
    renderAt(path);
    expect(head.meta('name="robots"')).toBe('noindex, follow');
    expect(head.canonicals()).toHaveLength(0);
    expect(head.count('property="og:url"')).toBe(0);
  });

  it('keeps exactly one canonical and one robots tag across client-side navigation', () => {
    // Simulates a stale shell canonical: the manager must replace, not duplicate it.
    document.head.innerHTML = '<link rel="canonical" href="https://carbonliteapp.ca/"><link rel="canonical" href="https://example.invalid/">';
    renderAt('/');
    expect(head.canonicals().map((link) => link.href)).toEqual(['https://www.carbonliteapp.ca/']);

    act(() => navigateTo('/calculator'));
    expect(head.canonicals().map((link) => link.href)).toEqual(['https://www.carbonliteapp.ca/calculator']);
    expect(document.title).toBe('Free Carbon Emissions Calculator Canada | CarbonLite');

    act(() => navigateTo('/login'));
    expect(head.canonicals()).toHaveLength(0);
    expect(head.meta('name="robots"')).toBe('noindex, follow');

    act(() => navigateTo('/pilot'));
    expect(head.canonicals().map((link) => link.href)).toEqual(['https://www.carbonliteapp.ca/pilot']);
    expect(head.count('name="robots"')).toBe(1);
    expect(head.meta('name="robots"')).toBe('index, follow');
  });

  it('normalizes trailing slashes to the canonical path', () => {
    expect(canonicalUrlFor('/calculator/')).toBe('https://www.carbonliteapp.ca/calculator');
    expect(resolveRouteMetadata('/calculator/').indexable).toBe(true);
  });
});

describe('static crawler files', () => {
  it('lists exactly the indexable canonical URLs in sitemap.xml', () => {
    const sitemap = readProjectFile('public/sitemap.xml');
    const parsed = new DOMParser().parseFromString(sitemap, 'application/xml');
    expect(parsed.getElementsByTagName('parsererror')).toHaveLength(0);
    const locs = Array.from(parsed.getElementsByTagName('loc')).map((loc) => loc.textContent);
    expect(locs.sort()).toEqual(Object.keys(INDEXABLE_ROUTES).map(canonicalUrlFor).sort());
    expect(sitemap).not.toMatch(/\/(login|register)</);
  });

  it('references the www sitemap and does not rely on robots.txt for app routes', () => {
    const robots = readProjectFile('public/robots.txt');
    expect(robots).toMatch(/^Sitemap: https:\/\/www\.carbonliteapp\.ca\/sitemap\.xml$/m);
    expect(robots).not.toMatch(/^Disallow:/m);
  });

  it('keeps no shared canonical or og:url in the initial HTML shell', () => {
    const html = readProjectFile('index.html');
    expect(html).not.toMatch(/rel="canonical"/);
    expect(html).not.toMatch(/og:url/);
    expect(html).not.toMatch(/https:\/\/carbonliteapp\.ca/);
    expect(html).toMatch(/<meta name="robots" content="index, follow" \/>/);
  });
});
