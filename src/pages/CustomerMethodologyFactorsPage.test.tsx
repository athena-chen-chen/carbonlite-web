import userEvent from '@testing-library/user-event';
import { render, screen, within } from '@testing-library/react';
import { getCustomerMethodologyFactors } from '../services/conversionFactors';
import { CustomerMethodologyFactorsPage } from './CustomerMethodologyFactorsPage';

vi.mock('../services/conversionFactors', () => ({
  getCustomerMethodologyFactors: vi.fn(),
}));

const approvedFactors = [
  {
    activityType: 'GASOLINE',
    displayName: 'Motor gasoline combustion — Canada 2026',
    geography: 'Canada',
    applicabilityYear: 2026,
    factorValue: 2.3,
    inputUnit: 'L',
    resultUnit: 'kgCO2e',
    source: 'ECCC — National Inventory Report',
    sourceUrl: null,
    methodology: 'Direct combustion factor.',
    accountingBasis: 'Scope 1 — Direct combustion',
    assumptions: null,
    status: 'Approved' as const,
  },
  {
    activityType: 'NATURAL_GAS',
    displayName: 'Natural gas combustion — Alberta 2026 — GJ',
    geography: 'Alberta, Canada',
    applicabilityYear: 2026,
    factorValue: 50.3,
    inputUnit: 'GJ',
    resultUnit: 'kgCO2e',
    source: 'ECCC',
    sourceUrl: null,
    methodology: 'Direct combustion factor.',
    accountingBasis: 'Scope 1 — Direct combustion',
    assumptions: null,
    status: 'Approved' as const,
  },
  {
    activityType: 'NATURAL_GAS',
    displayName: 'Natural gas combustion — Alberta 2026 — m3',
    geography: 'Alberta, Canada',
    applicabilityYear: 2026,
    factorValue: 1.9,
    inputUnit: 'm3',
    resultUnit: 'kgCO2e',
    source: 'ECCC',
    sourceUrl: null,
    methodology: 'Direct combustion factor.',
    accountingBasis: 'Scope 1 — Direct combustion',
    assumptions: null,
    status: 'Approved' as const,
  },
  ...(['Short', 'Medium', 'Long'] as const).map((haul) => ({
    activityType: 'AIR_TRAVEL',
    displayName: `Air travel — ${haul} haul — EPA 2025`,
    geography: 'International',
    applicabilityYear: 2025,
    factorValue: 0.1,
    inputUnit: 'passenger-km',
    resultUnit: 'kgCO2e',
    source: 'EPA — 2025 GHG Emission Factors Hub',
    sourceUrl: 'https://www.epa.gov/',
    methodology: 'Distance-band factor.',
    accountingBasis: 'Scope 3 — Business travel',
    assumptions: null,
    status: 'Approved' as const,
  })),
  {
    activityType: 'ELECTRICITY',
    displayName: 'Electricity — Alberta 2026',
    geography: 'Alberta, Canada',
    applicabilityYear: 2026,
    factorValue: 0.47,
    inputUnit: 'kWh',
    resultUnit: 'kgCO2e',
    source: 'ECCC',
    sourceUrl: null,
    methodology: 'Grid-average electricity factor.',
    accountingBasis: 'Scope 2 — Location-based',
    assumptions: 'Location-based grid average.',
    status: 'Approved' as const,
  },
];

describe('CustomerMethodologyFactorsPage', () => {
  it('shows only the customer-safe, read-only methodology catalog', async () => {
    vi.mocked(getCustomerMethodologyFactors).mockResolvedValue({
      items: approvedFactors,
      total: approvedFactors.length,
    });

    render(<CustomerMethodologyFactorsPage />);

    expect(await screen.findByRole('heading', { name: 'Methodology & emission factors' })).toBeInTheDocument();
    expect(screen.getByText(String(approvedFactors.length))).toBeInTheDocument();
    expect(screen.getByText('Air travel — Short haul — EPA 2025')).toBeInTheDocument();
    expect(screen.getByText('Air travel — Medium haul — EPA 2025')).toBeInTheDocument();
    expect(screen.getByText('Air travel — Long haul — EPA 2025')).toBeInTheDocument();
    expect(screen.getByText('Natural gas combustion — Alberta 2026 — GJ')).toBeInTheDocument();
    expect(screen.getByText('Natural gas combustion — Alberta 2026 — m3')).toBeInTheDocument();
    expect(screen.getByText('Scope 2 — Location-based')).not.toBeVisible();
    expect(screen.getAllByText('Approved')).toHaveLength(approvedFactors.length);

    const catalog = screen.getByRole('list', { name: 'Approved emission factors' });
    for (const internalLabel of ['Factor ID', 'FactorVersion ID', 'Verification status', 'Confidence level']) {
      expect(within(catalog).queryByText(internalLabel)).not.toBeInTheDocument();
    }
    expect(catalog.querySelectorAll('button[aria-expanded=false]')).toHaveLength(approvedFactors.length);
    expect(screen.queryByText(/reference \/ legacy/i)).not.toBeInTheDocument();
  });

  it('keeps complete factor summaries visible and opens details individually or in bulk', async () => {
    vi.mocked(getCustomerMethodologyFactors).mockResolvedValue({
      items: approvedFactors,
      total: approvedFactors.length,
    });
    const user = userEvent.setup();
    render(<CustomerMethodologyFactorsPage />);

    const electricity = await screen.findByRole('button', {
      name: /Electricity — Alberta 2026 Alberta, Canada · 2026 0.47 kgCO2e\/kWh Approved/,
    });
    const accounting = screen.getByText('Scope 2 — Location-based');
    expect(electricity).toHaveAttribute('aria-expanded', 'false');
    expect(accounting).not.toBeVisible();
    expect(document.getElementById(electricity.getAttribute('aria-controls')!)).toHaveAttribute('hidden');

    electricity.focus();
    await user.keyboard('{Enter}');
    expect(electricity).toHaveAttribute('aria-expanded', 'true');
    expect(accounting).toBeVisible();
    expect(screen.getByText('Location-based grid average.')).toBeVisible();
    await user.keyboard(' ');
    expect(electricity).toHaveAttribute('aria-expanded', 'false');
    expect(accounting).not.toBeVisible();

    await user.click(screen.getByRole('button', { name: 'Expand all' }));
    const catalog = screen.getByRole('list', { name: 'Approved emission factors' });
    expect(catalog.querySelectorAll('button[aria-expanded=true]')).toHaveLength(approvedFactors.length);
    expect(screen.getAllByRole('link', { name: 'EPA — 2025 GHG Emission Factors Hub' })[0]).toHaveAttribute('href', 'https://www.epa.gov/');
    await user.click(screen.getByRole('button', { name: 'Collapse all' }));
    expect(catalog.querySelectorAll('button[aria-expanded=false]')).toHaveLength(approvedFactors.length);
    expect(screen.queryByRole('link', { name: 'EPA — 2025 GHG Emission Factors Hub' })).not.toBeInTheDocument();
  });
});
