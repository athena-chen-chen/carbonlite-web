import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { DEFAULT_DESCRIPTION, canonicalUrlFor, resolveRouteMetadata } from './routeMetadata';
import { STRUCTURED_DATA_ELEMENT_ID, structuredDataJson } from './structuredData';

type MetaKey = { attribute: 'name' | 'property'; value: string };

function upsertMeta({ attribute, value }: MetaKey, content: string) {
  let element = document.head.querySelector<HTMLMetaElement>(`meta[${attribute}="${value}"]`);
  if (!element) {
    element = document.createElement('meta');
    element.setAttribute(attribute, value);
    document.head.append(element);
  }
  element.setAttribute('content', content);
}

function removeMeta({ attribute, value }: MetaKey) {
  document.head.querySelectorAll(`meta[${attribute}="${value}"]`).forEach((element) => element.remove());
}

/** Keeps route JSON-LD in step with client-side navigation (raw HTML carries it for crawlers). */
function setStructuredData(json: string | null) {
  const existing = document.getElementById(STRUCTURED_DATA_ELEMENT_ID);
  if (json === null) {
    existing?.remove();
    return;
  }
  const script = existing ?? document.createElement('script');
  script.id = STRUCTURED_DATA_ELEMENT_ID;
  script.setAttribute('type', 'application/ld+json');
  script.textContent = json;
  if (!script.isConnected) document.head.append(script);
}

function setCanonical(href: string | null) {
  const existing = Array.from(document.head.querySelectorAll<HTMLLinkElement>('link[rel="canonical"]'));
  // Never leave more than one canonical tag in the document.
  existing.slice(1).forEach((element) => element.remove());

  if (href === null) {
    existing[0]?.remove();
    return;
  }

  const canonical = existing[0] ?? document.createElement('link');
  canonical.rel = 'canonical';
  canonical.href = href;
  if (!canonical.isConnected) document.head.append(canonical);
}

/**
 * Single owner of route-level head metadata for the SPA. Public marketing
 * pages get a unique title, description and self-referencing canonical;
 * every other route is marked noindex and has no canonical.
 */
export function RouteMetadataManager() {
  const { pathname } = useLocation();

  useEffect(() => {
    const metadata = resolveRouteMetadata(pathname);
    const description = metadata.description ?? DEFAULT_DESCRIPTION;

    document.title = metadata.title;
    upsertMeta({ attribute: 'name', value: 'description' }, description);
    upsertMeta({ attribute: 'name', value: 'robots' }, metadata.indexable ? 'index, follow' : 'noindex, follow');

    upsertMeta({ attribute: 'property', value: 'og:title' }, metadata.title);
    upsertMeta({ attribute: 'property', value: 'og:description' }, description);
    upsertMeta({ attribute: 'name', value: 'twitter:title' }, metadata.title);
    upsertMeta({ attribute: 'name', value: 'twitter:description' }, description);

    setStructuredData(metadata.indexable ? structuredDataJson(pathname) : null);

    if (metadata.indexable) {
      const canonicalUrl = canonicalUrlFor(pathname);
      setCanonical(canonicalUrl);
      upsertMeta({ attribute: 'property', value: 'og:url' }, canonicalUrl);
    } else {
      setCanonical(null);
      removeMeta({ attribute: 'property', value: 'og:url' });
    }
  }, [pathname]);

  return null;
}
