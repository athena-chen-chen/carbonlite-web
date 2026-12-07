export const SITE_ORIGIN = 'https://www.carbonliteapp.ca';

export type RouteMetadata = {
  title: string;
  description?: string;
  /** Indexable public pages get a self-referencing canonical and appear in sitemap.xml. */
  indexable: boolean;
};

export const DEFAULT_TITLE = 'Carbon Accounting Software for Canadian SMEs | CarbonLite';
export const DEFAULT_DESCRIPTION =
  'Turn utility bills, invoices and spreadsheets into traceable Scope 1 and Scope 2 emissions data. Built for Canadian SMEs and sustainability consultants.';

/**
 * Public marketing pages that may be indexed. Keep this list in sync with
 * public/sitemap.xml (enforced by routeMetadata.test.ts).
 */
export const INDEXABLE_ROUTES: Record<string, RouteMetadata> = {
  '/': {
    title: DEFAULT_TITLE,
    description: DEFAULT_DESCRIPTION,
    indexable: true,
  },
  '/calculator': {
    title: 'Free Carbon Emissions Calculator Canada | CarbonLite',
    description:
      'Free Scope 1 and Scope 2 estimate for Canadian small businesses from electricity, natural gas, gasoline and diesel use. No account needed; runs in your browser.',
    indexable: true,
  },
  '/pilot': {
    title: 'Request a CarbonLite Demo or Join the Pilot Waitlist',
    description:
      'See how CarbonLite helps Canadian SMEs and sustainability consultants prepare traceable emissions data. Request a demo or join the waitlist for future pilots.',
    indexable: true,
  },
  '/about': {
    title: 'About CarbonLite | Carbon Accounting Software for SMEs',
    description:
      'CarbonLite is Canadian-built carbon accounting software that helps SMEs and sustainability consultants prepare traceable, review-ready emissions data.',
    indexable: true,
  },
  '/privacy': {
    title: 'Privacy Policy | CarbonLite',
    description: 'Privacy Policy for CarbonLite',
    indexable: true,
  },
  '/terms': {
    title: 'Terms of Use | CarbonLite',
    description: 'Terms of Use for CarbonLite emissions data readiness software.',
    indexable: true,
  },
};

/** Titles for public routes that must not be indexed (auth flows, pilot reference pages). */
const NON_INDEXABLE_TITLES: Record<string, string> = {
  '/login': 'Sign In | CarbonLite',
  '/register': 'Register | CarbonLite',
  '/forgot-password': 'Reset Password | CarbonLite',
  '/set-password': 'Set Password | CarbonLite',
  '/paid-pilot-scope': 'CarbonLite Paid Pilot Scope',
};

export function normalizePathname(pathname: string): string {
  const trimmed = pathname.replace(/\/+$/, '');
  return trimmed === '' ? '/' : trimmed;
}

export function canonicalUrlFor(pathname: string): string {
  const path = normalizePathname(pathname);
  return path === '/' ? `${SITE_ORIGIN}/` : `${SITE_ORIGIN}${path}`;
}

/**
 * Every route that is not an explicitly approved public marketing page is
 * noindex: authentication pages, protected application routes, methodology
 * reference pages, the paid pilot scope page, and unknown (404) paths.
 */
export function resolveRouteMetadata(pathname: string): RouteMetadata {
  const path = normalizePathname(pathname);
  const indexable = INDEXABLE_ROUTES[path];
  if (indexable) return indexable;

  return {
    title: NON_INDEXABLE_TITLES[path] ?? 'CarbonLite',
    indexable: false,
  };
}
