import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import PrivacyPolicyPage from './PrivacyPolicyPage';
import { RouteMetadataManager } from '../seo/RouteMetadataManager';

function renderPrivacyPage() {
  return render(
    <MemoryRouter initialEntries={['/privacy']}>
      <RouteMetadataManager />
      <Routes>
        <Route path="/privacy" element={<PrivacyPolicyPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('PrivacyPolicyPage', () => {
  it('loads publicly with the requested pilot-stage privacy information', () => {
    renderPrivacyPage();

    expect(
      screen.getByRole('heading', { name: 'Privacy Policy', level: 1 }),
    ).toBeInTheDocument();
    expect(screen.getByText('Effective date: June 9, 2026')).toBeInTheDocument();
    expect(
      screen.getByText(/uploaded files and extracted data are used/i),
    ).toHaveTextContent(/are not sold/i);
    expect(screen.getByText(/Vercel for frontend hosting/i)).toBeInTheDocument();
    expect(screen.getByText(/document content may be sent to/i)).toHaveTextContent(/OpenAI/);
    expect(screen.getByText('carbonliteai@gmail.com')).toBeInTheDocument();
  });

  it('sets page-specific SEO metadata', () => {
    const { unmount } = renderPrivacyPage();

    expect(document.title).toBe('Privacy Policy | CarbonLite');
    expect(
      document.querySelector<HTMLMetaElement>('meta[name="description"]')?.content,
    ).toBe(
      'How CarbonLite collects, uses, shares and retains information, including uploaded documents, activity data, analytics and feedback, during its pilot stage.',
    );
    expect(
      document.querySelector<HTMLLinkElement>('link[rel="canonical"]')?.href,
    ).toBe('https://www.carbonliteapp.ca/privacy');

    unmount();
  });
});
