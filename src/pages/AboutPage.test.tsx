import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import AboutPage from './AboutPage';
import { RouteMetadataManager } from '../seo/RouteMetadataManager';

function renderAboutPage() {
  return render(
    <MemoryRouter initialEntries={['/about']}>
      <RouteMetadataManager />
      <Routes>
        <Route path="/about" element={<AboutPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('AboutPage', () => {
  it('loads publicly and explains CarbonLite without requiring authentication', () => {
    renderAboutPage();

    expect(
      screen.getByRole('heading', { name: 'About CarbonLite', level: 1 }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: 'Pilot-stage validation' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: 'Developed by KACH CANADA LTD.' }),
    ).toBeInTheDocument();
    expect(screen.getByText('carbonliteai@gmail.com')).toHaveAttribute(
      'href',
      'mailto:carbonliteai@gmail.com',
    );
  });

  it('sets the requested SEO metadata', () => {
    const { unmount } = renderAboutPage();

    expect(document.title).toBe(
      'About CarbonLite | Canadian-Built Carbon Accounting Software',
    );
    expect(
      document.querySelector<HTMLMetaElement>('meta[name="description"]')?.content,
    ).toBe(
      'CarbonLite is Canadian-built carbon accounting software helping small businesses and sustainability consultants prepare traceable, review-ready emissions data.',
    );
    expect(
      document.querySelector<HTMLLinkElement>('link[rel="canonical"]')?.href,
    ).toBe('https://www.carbonliteapp.ca/about');

    unmount();
  });

  it('shows company, legal, and contact footer links', () => {
    renderAboutPage();

    expect(screen.getByRole('link', { name: 'About CarbonLite' })).toHaveAttribute(
      'href',
      '/about',
    );
    expect(screen.getByRole('link', { name: 'Privacy Policy' })).toHaveAttribute(
      'href',
      '/privacy',
    );
    expect(screen.getByRole('link', { name: 'Terms of Use' })).toHaveAttribute(
      'href',
      '/terms',
    );
    expect(screen.getByRole('link', { name: 'Contact Us' })).toHaveAttribute(
      'href',
      'mailto:carbonliteai@gmail.com',
    );
  });
});
