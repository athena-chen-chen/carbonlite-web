import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { AuthProvider } from '../auth/AuthProvider';
import { OPEN_FEEDBACK_OVERLAY_EVENT } from '../utils/feedbackOverlay';
import { AppNav } from './AppNav';

describe('AppNav logout flow', () => {
  it('shows workspace and keeps feedback inside the user menu', async () => {
    localStorage.setItem('accessToken', 'valid-token');
    localStorage.setItem(
      'currentUser',
      JSON.stringify({
        email: 'user@example.com',
        organizationName: 'KACH CANADA LTD.',
      }),
    );

    render(
      <MemoryRouter initialEntries={['/input-data']}>
        <AuthProvider>
          <AppNav />
        </AuthProvider>
      </MemoryRouter>,
    );

    expect(screen.getByText('CarbonLite')).toBeInTheDocument();
    expect(screen.getByText('Workspace: KACH CANADA LTD.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /user@example.com/i })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /send feedback/i })).not.toBeInTheDocument();

    const feedbackListener = vi.fn();
    window.addEventListener(OPEN_FEEDBACK_OVERLAY_EVENT, feedbackListener);

    await userEvent.click(screen.getByRole('button', { name: /user@example.com/i }));

    const feedbackMenuItem = screen.getByRole('menuitem', { name: /send feedback/i });
    expect(feedbackMenuItem).not.toHaveAttribute('href');
    expect(screen.getByRole('menuitem', { name: /logout/i })).toBeInTheDocument();
    await userEvent.click(feedbackMenuItem);
    expect(feedbackListener).toHaveBeenCalledTimes(1);

    window.removeEventListener(OPEN_FEEDBACK_OVERLAY_EVENT, feedbackListener);
  });

  it('keeps the app header above scrolling page content', () => {
    localStorage.setItem('accessToken', 'valid-token');
    localStorage.setItem(
      'currentUser',
      JSON.stringify({
        email: 'user@example.com',
        organizationName: 'KACH CANADA LTD.',
      }),
    );

    render(
      <MemoryRouter initialEntries={['/data-records']}>
        <AuthProvider>
          <AppNav />
        </AuthProvider>
      </MemoryRouter>,
    );

    expect(screen.getByRole('banner')).toHaveStyle({
      position: 'sticky',
      top: '0px',
      zIndex: '2000',
    });
  });

  it('keeps all navigation tabs available without a special demo state', () => {
    localStorage.setItem('accessToken', 'valid-token');
    localStorage.setItem('carbonliteDemoMode', 'enabled');
    localStorage.setItem(
      'currentUser',
      JSON.stringify({ email: 'user@example.com', organizationName: 'KACH CANADA LTD.' }),
    );

    render(
      <MemoryRouter initialEntries={['/input-data']}>
        <AuthProvider>
          <AppNav />
        </AuthProvider>
      </MemoryRouter>,
    );

    [
      'Input data',
      'Data records',
      'Calculation results',
      'Reports',
    ].forEach((label) => {
      expect(screen.getByRole('link', { name: label })).toHaveAttribute('href');
    });
    expect(screen.queryByRole('link', { name: 'Input Review' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Calculation Review', exact: true })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /exit demo/i })).not.toBeInTheDocument();
  });

  it.each(['/calculation-review', '/metrics-summary'])(
    'highlights Calculation Results for %s',
    (path) => {
      localStorage.setItem('accessToken', 'valid-token');
      localStorage.setItem(
        'currentUser',
        JSON.stringify({ email: 'user@example.com', organizationName: 'KACH CANADA LTD.' }),
      );

      render(
        <MemoryRouter initialEntries={[path]}>
          <AuthProvider>
            <AppNav />
          </AuthProvider>
        </MemoryRouter>,
      );

      expect(screen.getByRole('link', { name: 'Calculation results' })).toHaveStyle({
        background: '#111',
        color: '#fff',
      });
      expect(screen.getByRole('link', { name: 'Input data' })).toHaveStyle({
        background: 'transparent',
        color: '#222',
      });
    },
  );

  it('keeps Input Data active for the embedded review section', () => {
    localStorage.setItem('accessToken', 'valid-token');
    localStorage.setItem(
      'currentUser',
      JSON.stringify({ email: 'user@example.com', organizationName: 'KACH CANADA LTD.' }),
    );

    render(
      <MemoryRouter initialEntries={['/input-data?section=review']}>
        <AuthProvider>
          <AppNav />
        </AuthProvider>
      </MemoryRouter>,
    );

    expect(screen.getByRole('link', { name: 'Input data' })).toHaveStyle({
      background: '#111',
      color: '#fff',
    });
    expect(screen.queryByRole('link', { name: 'Input Review' })).not.toBeInTheDocument();
  });

  it('keeps the primary navigation compact and puts organization setup first in Settings', async () => {
    localStorage.setItem('accessToken', 'valid-token');
    localStorage.setItem(
      'currentUser',
      JSON.stringify({
        email: 'admin@example.com',
        organizationName: 'KACH CANADA LTD.',
        role: 'ADMIN',
      }),
    );

    render(
      <MemoryRouter initialEntries={['/data-records']}>
        <AuthProvider>
          <AppNav />
        </AuthProvider>
      </MemoryRouter>,
    );

    const nav = within(screen.getByRole('navigation'));
    expect(nav.getAllByRole('link').map((link) => link.textContent)).toEqual([
      'Home', 'Input data', 'Data records', 'Calculation results', 'Reports',
    ]);
    const settingsButton = nav.getByRole('button', { name: 'Settings' });
    settingsButton.focus();
    await userEvent.keyboard('{Enter}');
    const menu = within(nav.getByRole('menu'));
    expect(menu.getAllByRole('menuitem').map((item) => item.textContent)).toEqual([
      'Organization & boundary', 'Data collection guide', 'Emission factors',
    ]);
    const organization = menu.getByRole('menuitem', { name: 'Organization & boundary' });
    expect(organization).toHaveAttribute('href', '/organization-profile');

    expect(screen.getByRole('menuitem', { name: 'Data collection guide' })).toHaveAttribute(
      'href',
      '/data-collection-guide',
    );
    expect(screen.getByRole('menuitem', { name: 'Emission factors' })).toHaveAttribute('href', '/conversion-factors');

    await userEvent.tab();
    expect(organization).toHaveFocus();
    await userEvent.keyboard('{Enter}');
    expect(settingsButton).toHaveStyle({ background: '#111', color: '#fff' });
    expect(settingsButton).toHaveAttribute('aria-expanded', 'false');

    expect(screen.queryByRole('button', { name: /^Admin\s*▾?$/i })).not.toBeInTheDocument();
  });

  it('preserves active Input Review document context from Data Records', () => {
    localStorage.setItem('accessToken', 'valid-token');
    localStorage.setItem(
      'currentUser',
      JSON.stringify({
        email: 'user@example.com',
        role: 'USER',
      }),
    );

    render(
      <MemoryRouter
        initialEntries={[
          {
            pathname: '/data-records',
            state: {
              inputReviewPath: '/input-data?documentId=document-a&view=review',
            },
          },
        ]}
      >
        <AuthProvider>
          <AppNav />
        </AuthProvider>
      </MemoryRouter>,
    );

    expect(screen.getByRole('link', { name: 'Input data' })).toHaveAttribute(
      'href',
      '/input-data?documentId=document-a&view=review',
    );
  });

  it('hides internal navigation from normal users', () => {
    localStorage.setItem('accessToken', 'valid-token');
    localStorage.setItem(
      'currentUser',
      JSON.stringify({
        email: 'user@example.com',
        organizationName: 'Pilot Workspace',
        role: 'USER',
      }),
    );

    render(
      <MemoryRouter initialEntries={['/input-data']}>
        <AuthProvider>
          <AppNav />
        </AuthProvider>
      </MemoryRouter>,
    );

    expect(screen.queryByRole('button', { name: /admin/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Feedback' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Activity' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Audit Log' })).not.toBeInTheDocument();
  });

  it('shows pilot reviewer banner and hides admin navigation for review accounts', async () => {
    localStorage.setItem('accessToken', 'valid-token');
    localStorage.setItem(
      'currentUser',
      JSON.stringify({
        email: 'reviewer@example.com',
        organizationName: 'CarbonLite Demo Workspace',
        role: 'ADMIN',
        accountType: 'PILOT_REVIEWER',
      }),
    );

    render(
      <MemoryRouter initialEntries={['/reports']}>
        <AuthProvider>
          <AppNav />
        </AuthProvider>
      </MemoryRouter>,
    );

    const feedbackListener = vi.fn();
    window.addEventListener(OPEN_FEEDBACK_OVERLAY_EVENT, feedbackListener);

    expect(screen.getByText(/Pilot review account/)).toBeInTheDocument();
    const bannerFeedbackButton = screen.getByRole('button', { name: /send feedback/i });
    expect(bannerFeedbackButton).not.toHaveAttribute('href');
    await userEvent.click(bannerFeedbackButton);
    expect(feedbackListener).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('link', { name: 'Home' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Input data' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Input Review' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Review Guide' })).toHaveAttribute(
      'href',
      '/pilot-review-instructions',
    );
    expect(screen.getByRole('link', { name: 'Data records' })).toHaveAttribute('href', '/data-records');
    expect(screen.getByRole('link', { name: 'Calculation results' })).toHaveAttribute('href', '/metrics-summary');
    expect(screen.getByRole('link', { name: 'Reports' })).toHaveAttribute('href', '/reports');
    expect(screen.getByRole('button', { name: /^Workspace info\s*▾?$/i })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /admin/i })).not.toBeInTheDocument();

    window.removeEventListener(OPEN_FEEDBACK_OVERLAY_EVENT, feedbackListener);
  });

  it('shows admin feedback and activity navigation in a compact dropdown', async () => {
    localStorage.setItem('accessToken', 'valid-token');
    localStorage.setItem(
      'currentUser',
      JSON.stringify({
        email: 'admin@example.com',
        organizationName: 'CarbonLite',
        role: 'ADMIN',
        platformRole: 'ADMIN',
      }),
    );

    render(
      <MemoryRouter initialEntries={['/upload']}>
        <AuthProvider>
          <AppNav />
        </AuthProvider>
      </MemoryRouter>,
    );

    const adminButton = screen.getByRole('button', { name: /^Admin\s*▾?$/i });

    expect(adminButton).toHaveAttribute(
      'aria-expanded',
      'false',
    );
    expect(screen.queryByRole('link', { name: 'Feedback' })).not.toBeInTheDocument();

    await userEvent.click(adminButton);

    expect(adminButton).toHaveAttribute(
      'aria-expanded',
      'true',
    );
    expect(screen.getByRole('menuitem', { name: 'Pilot reviewers' })).toHaveAttribute(
      'href',
      '/admin/pilot-reviewers',
    );
    expect(screen.getByRole('menuitem', { name: 'Review instructions' })).toHaveAttribute(
      'href',
      '/pilot-review-instructions',
    );
    expect(screen.getByRole('menuitem', { name: 'Feedback' })).toHaveAttribute('href', '/feedback');
    expect(screen.getByRole('menuitem', { name: 'Activity' })).toHaveAttribute('href', '/activity');
    expect(screen.queryByRole('link', { name: 'Audit Log' })).not.toBeInTheDocument();
  });


  it('clears token and redirects to login when logging out', async () => {
    localStorage.setItem('accessToken', 'valid-token');
    localStorage.setItem('currentUser', JSON.stringify({ email: 'user@example.com' }));

    render(
      <MemoryRouter initialEntries={['/input-data']}>
        <AuthProvider>
          <Routes>
            <Route
              path="/input-data"
              element={
                <>
                  <AppNav />
                  <div>Input Data page</div>
                </>
              }
            />
            <Route path="/login" element={<div>Login page</div>} />
          </Routes>
        </AuthProvider>
      </MemoryRouter>,
    );

    await userEvent.click(screen.getByRole('button', { name: /user@example.com/i }));

    expect(screen.getByRole('menuitem', { name: /logout/i })).toBeInTheDocument();

    await userEvent.click(screen.getByRole('menuitem', { name: /logout/i }));

    expect(localStorage.getItem('accessToken')).toBeNull();
    expect(localStorage.getItem('currentUser')).toBeNull();
    expect(screen.getByText('Login page')).toBeInTheDocument();
  });
});
