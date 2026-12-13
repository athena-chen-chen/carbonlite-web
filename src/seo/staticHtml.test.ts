import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { DEFAULT_DESCRIPTION, INDEXABLE_ROUTES, canonicalUrlFor } from './routeMetadata';
import {
  APP_SHELL_FILE,
  NOT_FOUND_FILE,
  escapeHtmlAttribute,
  renderIndexableHtml,
  renderShellHtml,
  renderStaticHtmlFiles,
  staticFileForRoute,
} from './staticHtml';

const indexHtml = readFileSync(resolve(__dirname, '../../index.html'), 'utf8');

function parseHead(html: string) {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const meta = (selector: string) => Array.from(doc.head.querySelectorAll<HTMLMetaElement>(`meta[${selector}]`)).map((m) => m.content);
  return {
    title: doc.title,
    description: meta('name="description"'),
    robots: meta('name="robots"'),
    canonicals: Array.from(doc.head.querySelectorAll<HTMLLinkElement>('link[rel="canonical"]')).map((l) => l.getAttribute('href')),
    ogUrl: meta('property="og:url"'),
    ogTitle: meta('property="og:title"'),
    ogDescription: meta('property="og:description"'),
    twitterTitle: meta('name="twitter:title"'),
    twitterDescription: meta('name="twitter:description"'),
    scripts: Array.from(doc.querySelectorAll('script[src]')).map((s) => s.getAttribute('src')),
    root: doc.getElementById('root'),
  };
}

describe('D9-B static HTML for crawlers that do not run JavaScript', () => {
  it.each(Object.keys(INDEXABLE_ROUTES))('puts the route metadata for %s in the raw HTML', (path) => {
    const head = parseHead(renderIndexableHtml(indexHtml, path));
    const expected = INDEXABLE_ROUTES[path];
    const canonical = canonicalUrlFor(path);

    expect(head.title).toBe(expected.title);
    expect(head.description).toEqual([expected.description]);
    expect(head.robots).toEqual(['index, follow']);
    expect(head.canonicals).toEqual([canonical]);
    expect(head.ogUrl).toEqual([canonical]);
    expect(head.ogTitle).toEqual([expected.title]);
    expect(head.ogDescription).toEqual([expected.description]);
    expect(head.twitterTitle).toEqual([expected.title]);
    expect(head.twitterDescription).toEqual([expected.description]);
    expect(head.root).not.toBeNull();
  });

  it('marks the app shell and 404 page noindex with no canonical or og:url', () => {
    const head = parseHead(renderShellHtml(indexHtml));
    expect(head.title).toBe('CarbonLite');
    expect(head.robots).toEqual(['noindex, follow']);
    expect(head.canonicals).toEqual([]);
    expect(head.ogUrl).toEqual([]);
    expect(head.description).toEqual([DEFAULT_DESCRIPTION]);
  });

  it('writes one file per indexable route plus the shell and 404 page, all loading the same app', () => {
    const files = renderStaticHtmlFiles(indexHtml);
    expect(Object.keys(files).sort()).toEqual(
      [...Object.keys(INDEXABLE_ROUTES).map(staticFileForRoute), APP_SHELL_FILE, NOT_FOUND_FILE].sort(),
    );
    expect(staticFileForRoute('/')).toBe('index.html');
    expect(staticFileForRoute('/calculator')).toBe('calculator.html');
    const scripts = parseHead(indexHtml).scripts;
    for (const html of Object.values(files)) expect(parseHead(html).scripts).toEqual(scripts);
  });

  it('changes nothing outside the route-specific head tags', () => {
    const strip = (html: string) =>
      html
        .replace(/<title>[^<]*<\/title>/, '')
        .replace(/<meta\s+(name|property)="(description|robots|og:title|og:description|og:url|twitter:title|twitter:description)"\s+content="[^"]*"\s*\/>/g, '')
        .replace(/<link rel="canonical"[^>]*\/>/, '')
        .replace(/<script type="application\/ld\+json"[^>]*>[^<]*<\/script>/, '')
        .replace(/\s+/g, '');
    for (const html of Object.values(renderStaticHtmlFiles(indexHtml))) expect(strip(html)).toBe(strip(indexHtml));
  });

  it('escapes attribute values and fails loudly if index.html changes shape', () => {
    expect(escapeHtmlAttribute('A & "B" <c>')).toBe('A &amp; &quot;B&quot; &lt;c&gt;');
    expect(() => renderShellHtml(indexHtml.replace(/<meta name="robots"[^>]*>/, ''))).toThrow(/robots/);
    expect(() => renderShellHtml(indexHtml.replace('</head>', '<link rel="canonical" href="x" /></head>'))).toThrow(/canonical/);
  });
});
