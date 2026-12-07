import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import CalculatorPage from './CalculatorPage';
import App from '../app/app';
import * as analytics from '../services/analytics.service';
import * as ga from '../services/ga4.service';

function page() { return render(<MemoryRouter><CalculatorPage /></MemoryRouter>); }
function valid() {
  fireEvent.change(screen.getByLabelText('Province or territory'), { target: { value: 'AB' } });
  fireEvent.change(screen.getByLabelText(/Annual electricity/), { target: { value: '10000' } });
  fireEvent.click(screen.getByRole('button', { name: 'Calculate my estimate' }));
}
afterEach(() => { vi.restoreAllMocks(); window.history.replaceState(null, '', '/'); });
describe('public calculator UX and privacy', () => {
  it('provides helpful empty state, all regions and only verified years', () => {
    page();
    expect(screen.getByText('Your starting point, in tonnes.')).toBeTruthy();
    expect(screen.queryByTestId('calculator-total')).toBeNull();
    expect(screen.getByRole('option', { name: 'Nunavut' })).toBeTruthy();
    expect(screen.queryByRole('option', { name: '2024' })).toBeNull();
  });
  it('renders a result, dominant source, units and source labels', () => {
    page(); valid();
    expect(screen.getByTestId('calculator-total').textContent).toContain('4.38');
    expect(screen.getByText('Alberta · 2026 · annual estimate')).toBeTruthy();
    expect(screen.getByText('Largest contributor:')).toBeTruthy();
    expect(screen.getByRole('link', { name: /ECCC Emission Factors and Reference Values/ }).getAttribute('href')).toContain('canada.ca');
    expect(screen.getByRole('link', { name: /Québec GHG/ }).getAttribute('href')).toContain('#page=28');
    expect(screen.getByRole('link', { name: /IPCC AR5 GWP/ })).toBeTruthy();
  });
  it('shows the estimate disclaimer, limitations, privacy disclosure and policy links', () => {
    page();
    expect(screen.queryByRole('heading', { name: 'What’s behind the numbers?' })).toBeNull();
    expect(screen.getByText(/not intended for legal, regulatory reporting or certification purposes/)).toBeTruthy();
    expect(screen.getByText(/informational purposes and preliminary assessment only/)).toBeTruthy();
    expect(screen.getByText(/Upstream emissions, other sources, offsets/)).toBeTruthy();
    expect(screen.queryByText(/registration|certified accuracy|guarantee/i)).toBeNull();
    expect(screen.getByText('Calculated in your browser. Your inputs are not submitted to our server or analytics.')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Privacy' }).getAttribute('href')).toBe('/privacy');
    expect(screen.getByRole('link', { name: 'Terms' }).getAttribute('href')).toBe('/terms');
  });
  it('navigates back to the homepage with the keyboard', async () => {
    render(
      <MemoryRouter initialEntries={['/calculator']}>
        <Routes>
          <Route path="/calculator" element={<CalculatorPage />} />
          <Route path="/" element={<h1>CarbonLite homepage</h1>} />
        </Routes>
      </MemoryRouter>,
    );
    const home = screen.getByRole('link', { name: 'Back to Home' });
    expect(home.getAttribute('href')).toBe('/');
    home.focus();
    await userEvent.keyboard('{Enter}');
    expect(screen.getByRole('heading', { name: 'CarbonLite homepage' })).toBeTruthy();
  });
  it('changes year labels and factors without stale output', () => {
    page(); valid();
    fireEvent.change(screen.getByLabelText('Reporting year'), { target: { value: '2025' } });
    expect(screen.queryByTestId('calculator-total')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Calculate my estimate' }));
    expect(screen.getByTestId('calculator-total').textContent).toContain('4.9');
    expect(screen.getByText('Alberta · 2025 · annual estimate')).toBeTruthy();
  });
  it('shows input errors and never produces a fabricated result', () => {
    page(); valid();
    fireEvent.change(screen.getByLabelText(/Annual gasoline/), { target: { value: '-1' } });
    fireEvent.click(screen.getByRole('button', { name: 'Calculate my estimate' }));
    expect(screen.getByRole('alert')).toBeTruthy();
    expect(screen.getByLabelText(/Annual gasoline/).getAttribute('aria-invalid')).toBe('true');
    expect(screen.queryByTestId('calculator-total')).toBeNull();
  });
  it('requires a positive source and offers a clean reset', () => {
    page();
    fireEvent.click(screen.getByRole('button', { name: 'Calculate my estimate' }));
    expect(screen.getByRole('alert').textContent).toContain('positive');
    valid(); fireEvent.click(screen.getByRole('button', { name: 'Clear inputs' }));
    expect((screen.getByLabelText(/Annual electricity/) as HTMLInputElement).value).toBe('');
    expect(screen.queryByTestId('calculator-total')).toBeNull();
  });
  it('keeps calculations offline, does not submit analytics or persist inputs', () => {
    const fetch = vi.spyOn(window, 'fetch').mockRejectedValue(new Error('Network forbidden'));
    const posthog = vi.spyOn(analytics, 'track'); const google = vi.spyOn(ga, 'trackEvent');
    const store = vi.spyOn(Storage.prototype, 'setItem');
    page(); valid();
    expect(fetch).not.toHaveBeenCalled(); expect(posthog).not.toHaveBeenCalled(); expect(google).not.toHaveBeenCalled(); expect(store).not.toHaveBeenCalled();
  });
  it('links to existing public destinations without leaking estimates', () => {
    page(); valid();
    expect(screen.getByRole('link', { name: 'Request a Demo' }).getAttribute('href')).toBe('/pilot');
    expect(screen.getByRole('link', { name: 'See How CarbonLite Works' }).getAttribute('href')).toBe('/#workflow');
    expect(screen.getByText(/Explore the full CarbonLite platform/)).toBeTruthy();
    expect(screen.queryByText(/Paid Pilot/)).toBeNull();
  });
  it('links the real public homepage to the calculator and back', async () => {
    window.history.replaceState(null, '', '/');
    render(<App />);
    await userEvent.click(screen.getAllByRole('link', { name: 'Free Calculator' })[0]);
    expect(screen.getByRole('heading', { level: 1, name: 'Free carbon emissions calculator for Canadian businesses' })).toBeTruthy();
    await userEvent.click(screen.getByRole('link', { name: 'Back to Home' }));
    expect(screen.getAllByRole('link', { name: 'Free Calculator' }).length).toBeGreaterThan(0);
  });
  it('mounts the real public route without login or a backend request', () => {
    const fetch = vi.spyOn(window, 'fetch').mockRejectedValue(new Error('Network forbidden'));
    window.history.replaceState(null, '', '/calculator');
    render(<App />);
    expect(screen.getByRole('heading', { level: 1, name: 'Free carbon emissions calculator for Canadian businesses' })).toBeTruthy();
    expect(screen.queryByLabelText(/password/i)).toBeNull();
    expect(fetch).not.toHaveBeenCalled();
  });
  it('supports keyboard operation and mobile-friendly field sizing', async () => {
    page();
    const field = screen.getByLabelText(/Annual electricity/);
    expect(field.className).toContain('w-full');
    expect(field.getAttribute('inputmode')).toBe('decimal');
    fireEvent.change(screen.getByLabelText('Province or territory'), { target: { value: 'QC' } });
    await userEvent.type(field, '1000');
    await userEvent.keyboard('{Enter}');
    expect(screen.getByTestId('calculator-total').textContent).toContain('0.002');
  });
});
