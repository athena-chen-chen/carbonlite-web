import { INDEXABLE_ROUTES, SITE_ORIGIN, normalizePathname } from './routeMetadata';

/**
 * JSON-LD structured data (D9-D). Only facts visible on the site are used:
 * no prices/offers, ratings, reviews, customer counts or certifications.
 */
export const ORGANIZATION_ID = `${SITE_ORIGIN}/#organization`;
export const WEBSITE_ID = `${SITE_ORIGIN}/#website`;
export const STRUCTURED_DATA_ELEMENT_ID = 'structured-data';

const organization = {
  '@type': 'Organization',
  '@id': ORGANIZATION_ID,
  // Legal entity (Founder naming convention; shown in capitals in the site footer and legal pages).
  name: 'Kach Canada Ltd.',
  legalName: 'Kach Canada Ltd.',
  url: `${SITE_ORIGIN}/`,
  logo: `${SITE_ORIGIN}/apple-touch-icon.png`,
  email: 'carbonliteai@gmail.com',
  brand: { '@type': 'Brand', name: 'CarbonLite' },
};

const website = {
  '@type': 'WebSite',
  '@id': WEBSITE_ID,
  name: 'CarbonLite',
  url: `${SITE_ORIGIN}/`,
  inLanguage: 'en',
  publisher: { '@id': ORGANIZATION_ID },
};

const calculatorApplication = {
  '@type': 'WebApplication',
  '@id': `${SITE_ORIGIN}/calculator#calculator`,
  name: 'CarbonLite Free Carbon Emissions Calculator',
  url: `${SITE_ORIGIN}/calculator`,
  description: INDEXABLE_ROUTES['/calculator'].description,
  applicationCategory: 'BusinessApplication',
  operatingSystem: 'Web',
  browserRequirements: 'Requires JavaScript.',
  isAccessibleForFree: true,
  inLanguage: 'en',
  publisher: { '@id': ORGANIZATION_ID },
};

const GRAPHS: Record<string, object[]> = {
  '/': [organization, website],
  '/calculator': [organization, calculatorApplication],
};

export function structuredDataFor(pathname: string): object | null {
  const graph = GRAPHS[normalizePathname(pathname)];
  return graph ? { '@context': 'https://schema.org', '@graph': graph } : null;
}

/** JSON safe to embed inside a <script> element. */
export function structuredDataJson(pathname: string): string | null {
  const data = structuredDataFor(pathname);
  return data ? JSON.stringify(data).replace(/</g, '\\u003c') : null;
}
