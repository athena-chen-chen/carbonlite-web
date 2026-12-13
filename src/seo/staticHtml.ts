import { DEFAULT_DESCRIPTION, INDEXABLE_ROUTES, canonicalUrlFor } from './routeMetadata';
import { STRUCTURED_DATA_ELEMENT_ID, structuredDataJson } from './structuredData';

/**
 * Build-time HTML variants (D9-B). The SPA still renders every route on the
 * client; these files only make the *raw* HTML head correct for crawlers and
 * link previews that do not run JavaScript.
 *
 * - One file per indexable public route, with that route's title,
 *   description, robots, canonical and Open Graph/Twitter tags.
 * - `app-shell.html`: served (via vercel.json rewrites) for known
 *   authentication and application routes; marked noindex.
 * - `404.html`: the same noindex shell, served by Vercel with HTTP 404 for
 *   unknown paths. Because it loads the full SPA, a route missing from the
 *   rewrite allowlist still renders normally (only the status code differs).
 */

export const APP_SHELL_FILE = 'app-shell.html';
export const NOT_FOUND_FILE = '404.html';
export const SHELL_TITLE = 'CarbonLite';

/** Output file served for each indexable route. `/` keeps the default `index.html`. */
export function staticFileForRoute(path: string): string {
  return path === '/' ? 'index.html' : `${path.replace(/^\//, '')}.html`;
}

export function escapeHtmlAttribute(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function replaceOnce(html: string, pattern: RegExp, replacement: string, label: string): string {
  const matches = html.match(new RegExp(pattern.source, pattern.flags.includes('g') ? pattern.flags : `${pattern.flags}g`));
  if (!matches || matches.length !== 1) {
    throw new Error(`staticHtml: expected exactly one ${label} in index.html, found ${matches?.length ?? 0}`);
  }
  return html.replace(pattern, () => replacement);
}

function setMetaContent(html: string, attribute: 'name' | 'property', key: string, content: string): string {
  const pattern = new RegExp(`<meta\\s+${attribute}="${key.replace(/[.:]/g, '\\$&')}"\\s+content="[^"]*"\\s*/>`);
  return replaceOnce(html, pattern, `<meta ${attribute}="${key}" content="${escapeHtmlAttribute(content)}" />`, `${key} meta tag`);
}

type HeadValues = { title: string; description: string; robots: string; canonical: string | null };

function applyHead(html: string, { title, description, robots, canonical }: HeadValues): string {
  if (/rel="canonical"|property="og:url"|application\/ld\+json/.test(html)) {
    throw new Error('staticHtml: index.html must not contain a shared canonical, og:url or structured data');
  }
  let out = replaceOnce(html, /<title>[^<]*<\/title>/, `<title>${escapeHtmlAttribute(title)}</title>`, '<title>');
  out = setMetaContent(out, 'name', 'description', description);
  out = setMetaContent(out, 'name', 'robots', robots);
  out = setMetaContent(out, 'property', 'og:title', title);
  out = setMetaContent(out, 'property', 'og:description', description);
  out = setMetaContent(out, 'name', 'twitter:title', title);
  out = setMetaContent(out, 'name', 'twitter:description', description);
  if (canonical) {
    const href = escapeHtmlAttribute(canonical);
    const robotsTag = `<meta name="robots" content="${escapeHtmlAttribute(robots)}" />`;
    out = replaceOnce(
      out,
      /<meta name="robots" content="[^"]*" \/>/,
      `${robotsTag}\n    <link rel="canonical" href="${href}" />\n    <meta property="og:url" content="${href}" />`,
      'robots meta tag',
    );
  }
  return out;
}

/** Raw HTML for an indexable public route. */
export function renderIndexableHtml(indexHtml: string, path: string): string {
  const metadata = INDEXABLE_ROUTES[path];
  if (!metadata) throw new Error(`staticHtml: ${path} is not an indexable route`);
  const html = applyHead(indexHtml, {
    title: metadata.title,
    description: metadata.description ?? DEFAULT_DESCRIPTION,
    robots: 'index, follow',
    canonical: canonicalUrlFor(path),
  });
  const json = structuredDataJson(path);
  if (!json) return html;
  return replaceOnce(
    html,
    /<\/head>/,
    `  <script type="application/ld+json" id="${STRUCTURED_DATA_ELEMENT_ID}">${json}</script>\n  </head>`,
    '</head>',
  );
}

/** Raw HTML for authentication, application and unknown routes. */
export function renderShellHtml(indexHtml: string): string {
  return applyHead(indexHtml, {
    title: SHELL_TITLE,
    description: DEFAULT_DESCRIPTION,
    robots: 'noindex, follow',
    canonical: null,
  });
}

/** Every file the build step writes, keyed by output file name. */
export function renderStaticHtmlFiles(indexHtml: string): Record<string, string> {
  const files: Record<string, string> = {};
  for (const path of Object.keys(INDEXABLE_ROUTES)) {
    files[staticFileForRoute(path)] = renderIndexableHtml(indexHtml, path);
  }
  const shell = renderShellHtml(indexHtml);
  files[APP_SHELL_FILE] = shell;
  files[NOT_FOUND_FILE] = shell;
  return files;
}
