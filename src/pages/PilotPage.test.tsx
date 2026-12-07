import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import PilotPage from './PilotPage';

function renderPilotPage() {
  return render(
    <MemoryRouter initialEntries={['/pilot']}>
      <PilotPage />
    </MemoryRouter>,
  );
}

describe('PilotPage', () => {
  it('invites demo requests and waitlist sign-ups without implying immediate onboarding', () => {
    renderPilotPage();

    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
      'Request a CarbonLite Demo or Join the Pilot Waitlist',
    );
    expect(screen.getByText(/not onboarding new pilot customers at this time/i)).toBeInTheDocument();
    expect(screen.queryByText(/Recruiting|Join the CarbonLite Pilot Program|Request Pilot$/i)).not.toBeInTheDocument();
  });

  it('uses crawlable links for every call to action', () => {
    renderPilotPage();

    expect(screen.queryAllByRole('button')).toHaveLength(0);
    for (const link of screen.getAllByRole('link', { name: 'Request a Demo' })) {
      expect(link).toHaveAttribute('href', 'mailto:carbonliteai@gmail.com?subject=CarbonLite Demo Request');
    }
    for (const link of screen.getAllByRole('link', { name: 'Join the Pilot Waitlist' })) {
      expect(link).toHaveAttribute('href', 'mailto:carbonliteai@gmail.com?subject=CarbonLite Pilot Waitlist');
    }
    expect(screen.getByRole('link', { name: 'Try the Free Calculator' })).toHaveAttribute('href', '/calculator');
    expect(within(screen.getByRole('banner')).getByRole('link', { name: 'Home' })).toHaveAttribute('href', '/');
  });
});
