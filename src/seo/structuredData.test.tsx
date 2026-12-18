import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { render } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useNavigate } from 'react-router-dom';
import { act } from 'react';
import { INDEXABLE_ROUTES, SITE_ORIGIN, SOCIAL_IMAGE } from './routeMetadata';
import { RouteMetadataManager } from './RouteMetadataManager';
import { renderStaticHtmlFiles, staticFileForRoute } from './staticHtml';
import { STRUCTURED_DATA_ELEMENT_ID, structuredDataFor } from './structuredData';

const root = resolve(__dirname, '../..');
const indexHtml = readFileSync(resolve(root, 'index.html'), 'utf8');
const files = renderStaticHtmlFiles(indexHtml);

function jsonLd(html: string) {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  return Array.from(doc.querySelectorAll('script[type="application/ld+json"]')).map((s) => JSON.parse(s.textContent ?? ''));
}
const meta = (html: string, key: string) =>
  Array.from(new DOMParser().parseFromString(html, 'text/html').head.querySelectorAll<HTMLMetaElement>(`meta[property="${key}"], meta[name="${key}"]`)).map((m) => m.content);

describe('D9-D structured data', () => {
  it('appears in the raw HTML of the homepage and calculator only', () => {
    for (const [file, html] of Object.entries(files)) {
      const expected = file === 'index.html' || file === 'calculator.html' ? 1 : 0;
      expect(jsonLd(html), file).toHaveLength(expected);
    }
    expect(jsonLd(files['index.html'])[0]['@graph'].map((n: { '@type': string }) => n['@type'])).toEqual(['Organization', 'WebSite']);
    expect(jsonLd(files[staticFileForRoute('/calculator')])[0]['@graph'].map((n: { '@type': string }) => n['@type'])).toEqual(['Organization', 'WebApplication']);
  });

  it('makes no unsupported claims and uses absolute production URLs', () => {
    for (const path of ['/', '/calculator']) {
      const text = JSON.stringify(structuredDataFor(path));
      expect(text).not.toMatch(/offers|price|aggregateRating|review|ratingValue|award|certif|numberOfEmployees|userCount/i);
      for (const url of text.match(/https?:\/\/[^"]+/g) ?? []) {
        if (url.startsWith('https://schema.org')) continue;
        expect(url.startsWith(SITE_ORIGIN), url).toBe(true);
      }
    }
    const calculator = structuredDataFor('/calculator') as { '@graph': Array<Record<string, unknown>> };
    const app = calculator['@graph'].find((n) => n['@type'] === 'WebApplication')!;
    expect(app).toMatchObject({ url: `${SITE_ORIGIN}/calculator`, isAccessibleForFree: true, description: INDEXABLE_ROUTES['/calculator'].description });
  });

  it('follows client-side navigation and is removed on noindex routes', () => {
    let navigate: (to: string) => void = () => {};
    function Nav() { navigate = useNavigate(); return null; }
    render(
      <MemoryRouter initialEntries={['/']}>
        <RouteMetadataManager />
        <Routes><Route path="*" element={<Nav />} /></Routes>
      </MemoryRouter>,
    );
    const current = () => document.getElementById(STRUCTURED_DATA_ELEMENT_ID);
    expect(JSON.parse(current()!.textContent!)['@graph'][1]['@type']).toBe('WebSite');
    act(() => navigate('/calculator'));
    expect(JSON.parse(current()!.textContent!)['@graph'][1]['@type']).toBe('WebApplication');
    act(() => navigate('/about'));
    expect(current()).toBeNull();
    act(() => navigate('/login'));
    expect(current()).toBeNull();
    expect(document.querySelectorAll('script[type="application/ld+json"]')).toHaveLength(0);
  });
});

describe('D9-C social-sharing metadata', () => {
  it('is in the raw HTML of every generated page with the shared 1200 × 630 image', () => {
    for (const [file, html] of Object.entries(files)) {
      expect(meta(html, 'og:image'), file).toEqual([SOCIAL_IMAGE.url]);
      expect(meta(html, 'twitter:image'), file).toEqual([SOCIAL_IMAGE.url]);
      expect(meta(html, 'og:image:alt'), file).toEqual([SOCIAL_IMAGE.alt]);
      expect(meta(html, 'twitter:image:alt'), file).toEqual([SOCIAL_IMAGE.alt]);
      expect(meta(html, 'og:image:width'), file).toEqual([String(SOCIAL_IMAGE.width)]);
      expect(meta(html, 'og:image:height'), file).toEqual([String(SOCIAL_IMAGE.height)]);
      expect(meta(html, 'twitter:card'), file).toEqual(['summary_large_image']);
      expect(meta(html, 'og:site_name'), file).toEqual(['CarbonLite']);
    }
  });

  it('serves the image from public/ as a 1200 × 630 PNG', () => {
    const png = readFileSync(resolve(root, 'public', new URL(SOCIAL_IMAGE.url).pathname.slice(1)));
    expect(png.subarray(1, 4).toString('latin1')).toBe('PNG');
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([SOCIAL_IMAGE.width, SOCIAL_IMAGE.height]);
    // Standalone D9 keeps the current Production og-image.png (about 669 KB, Founder decision 2026-12-18).
    // The optimized D9-C image (under 200 KB) ships with D8; restore the 200_000 limit then.
    expect(png.length).toBeLessThan(700_000);
  });

  it('gives each indexable page an og:url equal to its canonical', () => {
    for (const path of Object.keys(INDEXABLE_ROUTES)) {
      const html = files[staticFileForRoute(path)];
      const canonical = new DOMParser().parseFromString(html, 'text/html').querySelector('link[rel="canonical"]')!.getAttribute('href');
      expect(meta(html, 'og:url')).toEqual([canonical]);
    }
  });
});
