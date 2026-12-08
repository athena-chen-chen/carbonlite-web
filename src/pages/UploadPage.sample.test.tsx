import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import {
  UploadPage,
  buildDocumentImportActivityPayload,
  classifyDraftRow,
  isDocumentImportPayloadImportable,
} from './UploadPage';
import {
  CALCULATION_REVIEW_ROUTE,
  DATA_RECORDS_ROUTE,
  INPUT_DATA_ROUTE,
  INPUT_REVIEW_ROUTE,
  REPORTS_ROUTE,
} from '../constants/routes';
import {
  DuplicateDocumentError,
  deleteDocument,
  getDocuments,
  uploadDocument,
} from '../services/documents';
import { ApiError } from '../services/api';
import {
  DuplicateDocumentImportError,
  confirmDocumentImport,
  extractDocument,
  getDocumentExtraction,
} from '../services/documentExtraction';
import { calculateMetrics } from '../services/metrics';
import {
  createActivityData,
  getAllActivityData,
} from '../services/activityData';
import { getAllConversionFactors } from '../services/conversionFactors';
import { trackActivityEvent } from '../services/activityEvents';
import { acceptLegacyAiConsent, getOrganizationAiStatus } from '../services/aiAuthorization';

function LocationProbe() {
  const location = useLocation();
  return <div data-testid="location">{`${location.pathname}${location.search}`}</div>;
}

function LocationStateProbe() {
  const location = useLocation();
  return (
    <div>
      <div data-testid="location">{`${location.pathname}${location.search}`}</div>
      <div data-testid="location-state">{JSON.stringify(location.state ?? null)}</div>
    </div>
  );
}

vi.mock('../components/ExcelInputTable', () => ({
  ExcelInputTable: ({
    mode = 'manual',
    onSuccess,
  }: {
    mode?: 'spreadsheet' | 'manual';
    onSuccess?: (result?: {
      source: 'manual' | 'spreadsheet';
      sourceDocumentId?: string;
      sourceDocumentFileName?: string;
      savedReviewRows?: any[];
      savedCount?: number;
      readyCount?: number;
      needsReviewCount?: number;
      trackedOnlyCount?: number;
    }) => void | Promise<void>;
  }) =>
    mode === 'spreadsheet' ? (
      <div>
        <h3>Spreadsheet rows</h3>
        <p>Import a CSV/XLSX file or paste rows from Excel.</p>
        <strong>No spreadsheet rows yet.</strong>
        <span>Choose a spreadsheet file above or paste rows from Excel.</span>
        <button
          type="button"
          onClick={() =>
            void onSuccess?.({
              source: 'spreadsheet',
              sourceDocumentId: 'spreadsheet-source-1',
              sourceDocumentFileName: 'carbonlite_needs_review_test.xlsx',
              savedReviewRows: [
                {
                  rowId: 'row-1',
                  status: 'READY',
                  activityType: 'Electricity',
                  recordDate: '2026-03-01',
                  quantity: 1200,
                  unit: 'kWh',
                  jurisdictionCountry: 'Canada',
                  jurisdictionRegion: 'Alberta',
                  sourceFileName: 'carbonlite_needs_review_test.xlsx',
                  sourceSheetName: 'Activity Data',
                  sourceRow: 2,
                  sourceReference: 'ELEC-001',
                  matchingStatus: 'MATCHED',
                  reportTreatment: 'INCLUDED',
                  scope: 'SCOPE_2',
                  calculationStatus: 'CALCULATED',
                  issues: [],
                },
                {
                  rowId: 'row-2',
                  status: 'READY',
                  activityType: 'Natural Gas',
                  recordDate: '2026-03-02',
                  quantity: 30,
                  unit: 'GJ',
                  jurisdictionCountry: 'Canada',
                  jurisdictionRegion: 'Alberta',
                  sourceFileName: 'carbonlite_needs_review_test.xlsx',
                  sourceSheetName: 'Activity Data',
                  sourceRow: 3,
                  sourceReference: 'GAS-002',
                  matchingStatus: 'MATCHED',
                  reportTreatment: 'INCLUDED',
                  scope: 'SCOPE_1',
                  calculationStatus: 'CALCULATED',
                  issues: [],
                },
                ...Array.from({ length: 6 }, (_, index) => ({
                  rowId: `needs-review-${index + 1}`,
                  status: 'NEEDS_REVIEW',
                  activityType: index === 0 ? '' : 'Electricity',
                  recordDate: '2026-03-04',
                  quantity: index === 0 ? null : 42,
                  unit: index === 1 ? '' : 'kWh',
                  jurisdictionCountry: 'Canada',
                  jurisdictionRegion: '',
                  sourceFileName: 'carbonlite_needs_review_test.xlsx',
                  sourceSheetName: 'Activity Data',
                  sourceRow: [4, 5, 6, 7, 9, 10][index],
                  sourceReference: `REVIEW-${index + 1}`,
                  matchingStatus: 'NEEDS_REVIEW',
                  reportTreatment: 'REQUIRES_REVIEW',
                  scope: 'SCOPE_2',
                  calculationStatus: 'NEEDS_REVIEW',
                  calculationMessage: 'Needs review',
                  issues: [
                    {
                      code: 'NEEDS_REVIEW',
                      field: 'activityType',
                      message: 'Needs review',
                    },
                  ],
                })),
                {
                  rowId: 'row-8',
                  status: 'TRACKED_ONLY',
                  activityType: 'Water',
                  recordDate: '2026-03-07',
                  quantity: 18,
                  unit: 'm3',
                  jurisdictionCountry: 'Canada',
                  jurisdictionRegion: 'Alberta',
                  sourceFileName: 'carbonlite_needs_review_test.xlsx',
                  sourceSheetName: 'Activity Data',
                  sourceRow: 8,
                  sourceReference: 'MARCH-WATER-007',
                  matchingStatus: 'TRACKED_ONLY',
                  reportTreatment: 'TRACKED_ONLY',
                  scope: 'TRACKED_METRIC',
                  calculationStatus: 'TRACKED_ONLY',
                  issues: [],
                },
              ],
              savedCount: 9,
              readyCount: 2,
              needsReviewCount: 6,
              trackedOnlyCount: 1,
            })
          }
        >
          Mock spreadsheet save
        </button>
      </div>
    ) : (
      <div>
        <h3>Manual activity rows</h3>
        <p>Enter one activity record manually when no file is available.</p>
        <button type="button">Add activity record</button>
        <strong>No manual activity rows yet.</strong>
        <button type="button" onClick={() => void onSuccess?.({ source: 'manual', savedCount: 1 })}>
          Mock manual save
        </button>
      </div>
    ),
}));

const { showAppError } = vi.hoisted(() => ({ showAppError: vi.fn() }));

vi.mock('../components/AppDialog', () => ({
  useAppDialog: () => ({
    confirm: vi.fn(async () => true),
    showError: showAppError,
  }),
}));

vi.mock('../services/documents', () => ({
  DuplicateDocumentError: class DuplicateDocumentError extends Error {
    constructor(public readonly existingDocument?: { id: string; fileName: string; createdAt: string }) {
      super('This file has already been uploaded.');
      this.name = 'DuplicateDocumentError';
    }
  },
  deleteDocument: vi.fn(),
  getDocuments: vi.fn(() =>
    Promise.resolve({
      items: [],
      page: 1,
      pageSize: 0,
      total: 0,
      totalPages: 1,
    }),
  ),
  uploadDocument: vi.fn(),
}));

vi.mock('../services/documentExtraction', () => ({
  DuplicateDocumentImportError: class DuplicateDocumentImportError extends Error {
    constructor() {
      super('This document has already been imported.');
      this.name = 'DuplicateDocumentImportError';
    }
  },
  confirmDocumentImport: vi.fn(),
  extractDocument: vi.fn(),
  getDocumentExtraction: vi.fn(),
}));

vi.mock('../services/metrics', () => ({
  calculateMetrics: vi.fn(),
}));

vi.mock('../services/activityData', () => ({
  createActivityData: vi.fn(),
  getAllActivityData: vi.fn(),
}));

vi.mock('../services/activityEvents', () => ({
  trackActivityEvent: vi.fn(() => Promise.resolve({ id: 'event-1' })),
}));

vi.mock('../services/conversionFactors', () => ({
  getAllConversionFactors: vi.fn(() => Promise.resolve([])),
}));

vi.mock('../services/aiAuthorization', () => ({
  getOrganizationAiStatus: vi.fn(),
  acceptLegacyAiConsent: vi.fn(),
}));

const approvedFactorMetadata = {
  verified: true,
  verificationStatus: 'VERIFIED',
  applicability: 'CORPORATE_INVENTORY',
  emissionBasis: 'DIRECT_CO2E',
  sourceAuthority: 'Environment and Climate Change Canada',
};

describe('UploadPage sample workflow', () => {
  const failedDocument = {
    id: 'doc-1',
    fileName: 'failed-invoice.pdf',
    fileUrl: '',
    type: 'PDF',
    status: 'EXTRACTION_FAILED',
    fileSize: 100,
    createdAt: '2026-05-31T00:00:00.000Z',
    updatedAt: '2026-05-31T00:00:00.000Z',
  };
  const defaultConversionFactors = [
    {
      id: 'factor-electricity-ab-2026',
      name: 'Electricity - Alberta - 2026',
      ...approvedFactorMetadata,
      type: 'EMISSION',
      activityType: 'ELECTRICITY',
      inputUnit: 'kWh',
      unit: 'kWh',
      factorValue: 0.53,
      resultUnit: 'kgCO2e',
      sourceYear: 2026,
      effectiveYear: 2026,
      jurisdictionCountry: 'Canada',
      jurisdictionRegion: 'Alberta',
      isDefault: true,
      isSystemDefault: true,
    },
    {
      id: 'factor-electricity-bc-2026',
      name: 'Electricity - British Columbia - 2026',
      ...approvedFactorMetadata,
      type: 'EMISSION',
      activityType: 'ELECTRICITY',
      inputUnit: 'kWh',
      unit: 'kWh',
      factorValue: 0.02,
      resultUnit: 'kgCO2e',
      sourceYear: 2026,
      effectiveYear: 2026,
      jurisdictionCountry: 'Canada',
      jurisdictionRegion: 'British Columbia',
      isDefault: true,
      isSystemDefault: true,
    },
    {
      id: 'factor-electricity-on-2026',
      name: 'Electricity - Ontario - 2026',
      ...approvedFactorMetadata,
      type: 'EMISSION',
      activityType: 'ELECTRICITY',
      inputUnit: 'kWh',
      unit: 'kWh',
      factorValue: 0.12,
      resultUnit: 'kgCO2e',
      sourceYear: 2026,
      effectiveYear: 2026,
      jurisdictionCountry: 'Canada',
      jurisdictionRegion: 'Ontario',
      isDefault: true,
      isSystemDefault: true,
    },
    {
      id: 'factor-natural-gas-canada-2025',
      name: 'Natural Gas - Canada - 2025',
      ...approvedFactorMetadata,
      type: 'EMISSION',
      activityType: 'NATURAL_GAS',
      inputUnit: 'm3',
      unit: 'm3',
      factorValue: 1.89,
      resultUnit: 'kgCO2e',
      sourceYear: 2025,
      effectiveYear: 2025,
      jurisdictionCountry: 'Canada',
      jurisdictionRegion: 'Canada',
      isDefault: true,
      isSystemDefault: true,
    },
    {
      id: 'factor-gasoline-canada-2025',
      name: 'Gasoline - Canada - 2025',
      ...approvedFactorMetadata,
      type: 'EMISSION',
      activityType: 'GASOLINE',
      inputUnit: 'liters',
      unit: 'liters',
      factorValue: 2.31,
      resultUnit: 'kgCO2e',
      sourceYear: 2025,
      effectiveYear: 2025,
      jurisdictionCountry: 'Canada',
      jurisdictionRegion: 'Canada',
      isDefault: true,
      isSystemDefault: true,
    },
    {
      id: 'factor-diesel-canada-2025',
      name: 'Diesel - Canada - 2025',
      ...approvedFactorMetadata,
      type: 'EMISSION',
      activityType: 'DIESEL',
      inputUnit: 'liters',
      unit: 'liters',
      factorValue: 2.68,
      resultUnit: 'kgCO2e',
      sourceYear: 2025,
      effectiveYear: 2025,
      jurisdictionCountry: 'Canada',
      jurisdictionRegion: 'Canada',
      isDefault: true,
      isSystemDefault: true,
    },
    {
      id: 'factor-air-travel-canada-2025',
      name: 'Air Travel - Canada - 2025',
      ...approvedFactorMetadata,
      type: 'EMISSION',
      activityType: 'AIR_TRAVEL',
      inputUnit: 'km',
      unit: 'km',
      factorValue: 0.115,
      resultUnit: 'kgCO2e',
      sourceYear: 2025,
      effectiveYear: 2025,
      jurisdictionCountry: 'Canada',
      jurisdictionRegion: 'Canada',
      isDefault: true,
      isSystemDefault: true,
    },
    {
      id: 'factor-ground-transport-canada-2025',
      name: 'Ground Transport - Canada - 2025',
      ...approvedFactorMetadata,
      type: 'EMISSION',
      activityType: 'GROUND_TRANSPORT',
      inputUnit: 'km',
      unit: 'km',
      factorValue: 0.2,
      resultUnit: 'kgCO2e',
      sourceYear: 2025,
      effectiveYear: 2025,
      jurisdictionCountry: 'Canada',
      jurisdictionRegion: 'Canada',
      isDefault: true,
      isSystemDefault: true,
    },
    {
      id: 'factor-hotel-canada-2025',
      name: 'Business Travel - Accommodation - Canada - 2025',
      ...approvedFactorMetadata,
      type: 'EMISSION',
      activityType: 'HOTEL',
      inputUnit: 'nights',
      unit: 'nights',
      factorValue: 15,
      resultUnit: 'kgCO2e',
      sourceYear: 2025,
      effectiveYear: 2025,
      jurisdictionCountry: 'Canada',
      jurisdictionRegion: 'Canada',
      isDefault: true,
      isSystemDefault: true,
    },
  ];

  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem(
      'currentUser',
      JSON.stringify({
        email: 'admin@example.com',
        role: 'ADMIN',
        accountType: 'CUSTOMER',
        organizationId: 'org-1',
      }),
    );
    Object.defineProperty(window.HTMLElement.prototype, 'scrollIntoView', {
      configurable: true,
      value: vi.fn(),
    });
    vi.mocked(getDocuments).mockReset();
    vi.mocked(deleteDocument).mockReset();
    vi.mocked(uploadDocument).mockReset();
    vi.mocked(extractDocument).mockReset();
    vi.mocked(getDocumentExtraction).mockReset();
    vi.mocked(confirmDocumentImport).mockReset();
    vi.mocked(calculateMetrics).mockReset();
    vi.mocked(createActivityData).mockReset();
    vi.mocked(getAllActivityData).mockReset();
    vi.mocked(getAllConversionFactors).mockReset();
    showAppError.mockClear();
    vi.mocked(getOrganizationAiStatus).mockReset();
    vi.mocked(getOrganizationAiStatus).mockResolvedValue({
      enabled: true,
      status: 'ENABLED',
      provider: 'OPENAI',
      processingScope: 'DOCUMENT_EXTRACTION',
      effectiveAt: '2026-11-11T00:00:00.000Z',
      expiresAt: null,
      withdrawnAt: null,
    });
    vi.mocked(getDocuments).mockResolvedValue({
      items: [],
      page: 1,
      pageSize: 0,
      total: 0,
      totalPages: 1,
    });
    vi.mocked(deleteDocument).mockResolvedValue({
      deletedDocument: true,
      deletedActivityRecords: 0,
    });
    vi.mocked(uploadDocument).mockResolvedValue({
      id: 'uploaded-doc',
      fileName: 'uploaded.pdf',
      fileUrl: '',
      type: 'PDF',
      status: 'UPLOADED',
      createdAt: '2026-06-10T00:00:00.000Z',
      updatedAt: '2026-06-10T00:00:00.000Z',
    } as any);
    vi.mocked(confirmDocumentImport).mockImplementation(
      async (_documentId, activities) => ({
        count: activities.length,
        createdIds: activities.map((_, index) => `created-${index + 1}`),
        importBatchId: 'document-import-batch',
        alreadyImported: false,
      }),
    );
    vi.mocked(calculateMetrics).mockResolvedValue({ count: 0, items: [] });
    vi.mocked(createActivityData).mockResolvedValue({ id: 'created-fallback-1' } as any);
    vi.mocked(getAllActivityData).mockResolvedValue([]);
    vi.mocked(getAllConversionFactors).mockResolvedValue(defaultConversionFactors as any);
  });

  // Exercise the real documents service beneath the page, with actual 20-item API pages.
  async function paginatedSources() {
    const service = await vi.importActual<typeof import('../services/documents')>('../services/documents');
    let sources = Array.from({ length: 25 }, (_, i) => ({
      id: `paged-${i + 1}`, organizationId: 'org-1', fileName: `paged-${i + 1}.xlsx`, fileUrl: '',
      type: 'SPREADSHEET', status: i === 24 ? 'REVIEW_REQUIRED' : 'IMPORTED', importedRecordCount: 3,
      createdAt: new Date(Date.UTC(2026, 6, 25 - i)).toISOString(), updatedAt: '2026-07-25T00:00:00Z',
    }));
    const fetchPages = vi.spyOn(globalThis, 'fetch').mockImplementation(async input => {
      const url = new URL(String(input));
      if (!url.pathname.endsWith('/documents')) throw new Error(`Unexpected request ${url.pathname}`);
      const page = Number(url.searchParams.get('page') || 1);
      return new Response(JSON.stringify({
        items: sources.slice((page - 1) * 20, page * 20), page, pageSize: 20,
        total: sources.length, totalPages: Math.ceil(sources.length / 20),
      }), { status: 200 });
    });
    vi.mocked(getDocuments).mockImplementation(service.getDocuments);
    return { fetchPages, get: () => sources, set: (next: typeof sources) => { sources = next; } };
  }

  it('shows the explicit organization AI-disabled state while keeping local input methods available', async () => {
    vi.mocked(getOrganizationAiStatus).mockResolvedValue({
      enabled: false,
      status: 'NOT_CONFIGURED',
      provider: 'OPENAI',
      processingScope: 'DOCUMENT_EXTRACTION',
      effectiveAt: null,
      expiresAt: null,
      withdrawnAt: null,
    });

    render(<MemoryRouter><UploadPage /></MemoryRouter>);

    expect(await screen.findByText(
      'AI document extraction is not enabled for this organization.',
    )).toBeInTheDocument();
    expect(screen.getByText(
      'You can still upload documents without AI extraction, and manual entry and spreadsheet import remain available.',
    )).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Extract data' })).toBeDisabled();
    expect(screen.getByRole('tab', { name: /import spreadsheet/i })).toBeEnabled();
    expect(screen.getByRole('tab', { name: /manual entry/i })).toBeEnabled();
    expect(screen.getByText(
      'Use synthetic or test data only. Do not upload real client, employee, customer, or confidential business data during this pilot.',
    )).toBeInTheDocument();
  });

  describe('Legacy AI consent', () => {
    const legacyEligible = {
      enabled: false, status: 'NOT_CONFIGURED', provider: 'OPENAI', processingScope: 'DOCUMENT_EXTRACTION',
      effectiveAt: null, expiresAt: null, withdrawnAt: null, basis: null, legacyConsentAvailable: true,
    } as const;
    const legacyEnabled = {
      ...legacyEligible, enabled: true, status: 'ENABLED', basis: 'LEGACY_SELF_SERVICE',
      effectiveAt: '2026-12-08T12:00:00.000Z', legacyConsentAvailable: false,
    } as const;

    beforeEach(() => {
      vi.mocked(acceptLegacyAiConsent).mockReset();
      localStorage.setItem('currentUser', JSON.stringify({
        email: 'legacy@example.com', role: 'USER', accountType: 'CUSTOMER',
        organizationId: 'org-1', organizationName: 'Legacy Org',
      }));
    });

    it('offers a synthetic-only consent instead of the unavailable notice', async () => {
      vi.mocked(getOrganizationAiStatus).mockResolvedValue(legacyEligible);
      render(<MemoryRouter><UploadPage /></MemoryRouter>);

      const card = await screen.findByRole('region', { name: 'Turn on AI document extraction for Legacy Org' });
      expect(within(card).getByText('Synthetic or test documents only.')).toBeInTheDocument();
      expect(card).toHaveTextContent(/sends the whole document you selected .* to OpenAI/);
      expect(card).toHaveTextContent("CarbonLite sends each request with OpenAI's storage option turned off.");
      expect(card).toHaveTextContent('OpenAI may still keep request data for a limited time under its own API data policies.');
      expect(card).toHaveTextContent('Legacy Org can make up to 20 AI extraction attempts in each 30-day period and up to 5 per day, one at a time, for files up to 10 MiB.');
      expect(card).toHaveTextContent('Every attempt counts, including attempts that fail and retries of the same document.');
      expect(card).toHaveTextContent('each spreadsheet import is limited to 500 rows');
      expect(card).not.toHaveTextContent(/train|zero retention|30 days to|in Canada\b/i);
      expect(within(card).getByRole('link', { name: 'carbonliteai@gmail.com' })).toHaveAttribute('href', 'mailto:carbonliteai@gmail.com');
      expect(within(card).getByRole('button', { name: 'Turn on AI extraction' })).toBeDisabled();
      expect(screen.queryByRole('button', { name: 'Check AI availability' })).not.toBeInTheDocument();
      expect(screen.queryByText('AI document extraction is not enabled for this organization.')).not.toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Extract data' })).toBeDisabled();
      expect(acceptLegacyAiConsent).not.toHaveBeenCalled();
    });

    it('turns AI on after consent and enables extraction without a manual check', async () => {
      vi.mocked(getOrganizationAiStatus).mockResolvedValue(legacyEligible);
      vi.mocked(acceptLegacyAiConsent).mockResolvedValue(legacyEnabled);
      render(<MemoryRouter><UploadPage /></MemoryRouter>);

      await userEvent.click(await screen.findByRole('checkbox', { name: /I am allowed to turn this on for Legacy Org/ }));
      await userEvent.click(screen.getByRole('button', { name: 'Turn on AI extraction' }));

      expect(acceptLegacyAiConsent).toHaveBeenCalledTimes(1);
      expect(await screen.findByText('AI document extraction is now on for this organization. Upload synthetic or test documents only.')).toBeInTheDocument();
      expect(screen.queryByRole('region', { name: /Turn on AI document extraction/ })).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Check AI availability' })).not.toBeInTheDocument();
      const fileInput = document.getElementById('document-upload-input') as HTMLInputElement;
      await userEvent.upload(fileInput, new File(['pdf'], 'synthetic.pdf', { type: 'application/pdf' }));
      await waitFor(() => expect(screen.getByRole('button', { name: 'Extract data' })).toBeEnabled());
    });

    it('keeps the card and explains when consent could not be recorded', async () => {
      vi.mocked(getOrganizationAiStatus).mockResolvedValue(legacyEligible);
      vi.mocked(acceptLegacyAiConsent).mockRejectedValue(new Error('403'));
      render(<MemoryRouter><UploadPage /></MemoryRouter>);

      await userEvent.click(await screen.findByRole('checkbox', { name: /I am allowed to turn this on/ }));
      await userEvent.click(screen.getByRole('button', { name: 'Turn on AI extraction' }));

      expect(await screen.findByRole('alert')).toHaveTextContent('AI extraction could not be turned on. Nothing was sent to the AI provider.');
      expect(screen.getByRole('region', { name: /Turn on AI document extraction/ })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Extract data' })).toBeDisabled();
    });

    it('is not offered to platform administrators', async () => {
      localStorage.setItem('currentUser', JSON.stringify({
        email: 'platform@example.com', role: 'ADMIN', platformRole: 'ADMIN', accountType: 'CUSTOMER', organizationId: 'org-1',
      }));
      vi.mocked(getOrganizationAiStatus).mockResolvedValue(legacyEligible);
      render(<MemoryRouter><UploadPage /></MemoryRouter>);

      expect(await screen.findByRole('status', { name: /AI document extraction is not enabled/ })).toBeInTheDocument();
      expect(screen.queryByRole('region', { name: /Turn on AI document extraction/ })).not.toBeInTheDocument();
    });

    it('is not offered when the backend does not report eligibility', async () => {
      vi.mocked(getOrganizationAiStatus).mockResolvedValue({ ...legacyEligible, legacyConsentAvailable: false });
      render(<MemoryRouter><UploadPage /></MemoryRouter>);

      expect(await screen.findByRole('status', { name: /AI document extraction is not enabled/ })).toBeInTheDocument();
      expect(screen.queryByRole('region', { name: /Turn on AI document extraction/ })).not.toBeInTheDocument();
    });

    it('is not offered to a pilot reviewer', async () => {
      localStorage.setItem('currentUser', JSON.stringify({
        email: 'reviewer@example.com', role: 'USER', accountType: 'PILOT_REVIEWER', organizationId: 'org-1',
      }));
      vi.mocked(getOrganizationAiStatus).mockResolvedValue(legacyEligible);
      render(<MemoryRouter><UploadPage /></MemoryRouter>);

      await waitFor(() => expect(screen.queryByRole('region', { name: /Turn on AI document extraction/ })).not.toBeInTheDocument());
      expect(acceptLegacyAiConsent).not.toHaveBeenCalled();
    });
  });

  describe('AI-unavailable notice and ordinary document upload', () => {
    const notConfigured = {
      enabled: false, status: 'NOT_CONFIGURED', provider: 'OPENAI', processingScope: 'DOCUMENT_EXTRACTION',
      effectiveAt: null, expiresAt: null, withdrawnAt: null,
    } as const;
    const uploadStillAvailable =
      'You can still upload documents without AI extraction, and manual entry and spreadsheet import remain available.';

    it('tells a platform administrator in a workspace without AI that document upload still works', async () => {
      localStorage.setItem('currentUser', JSON.stringify({
        email: 'platform@example.com', role: 'ADMIN', platformRole: 'ADMIN', accountType: null, organizationId: 'org-1',
      }));
      vi.mocked(getOrganizationAiStatus).mockResolvedValue(notConfigured);
      render(<MemoryRouter><UploadPage /></MemoryRouter>);

      const notice = await screen.findByRole('status', { name: /AI document extraction is not enabled/ });
      expect(within(notice).getByText(uploadStillAvailable)).toBeInTheDocument();
      expect(within(notice).getByText(/Platform administrators can review it under Admin/)).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Extract data' })).toBeDisabled();

      const input = document.querySelector('input[type="file"]') as HTMLInputElement;
      fireEvent.change(input, {
        target: { files: [new File(['synthetic'], 'synthetic-bill.pdf', { type: 'application/pdf' })] },
      });
      expect(await screen.findByRole('button', { name: 'Upload document' })).toBeEnabled();
      expect(screen.getByRole('button', { name: 'Extract data' })).toBeDisabled();
    });

    it('does not promise document upload to a read-only account', async () => {
      localStorage.setItem('currentUser', JSON.stringify({
        email: 'viewer@example.com', role: 'VIEWER', accountType: 'CUSTOMER', organizationId: 'org-1',
      }));
      vi.mocked(getOrganizationAiStatus).mockResolvedValue(notConfigured);
      render(<MemoryRouter><UploadPage /></MemoryRouter>);

      const notice = await screen.findByRole('status', { name: /AI document extraction is not enabled/ });
      expect(within(notice).queryByText(uploadStillAvailable)).not.toBeInTheDocument();
      expect(within(notice).getByText('Manual entry and spreadsheet import remain available.')).toBeInTheDocument();
    });
  });

  describe('Check AI availability', () => {
    const notConfigured = {
      enabled: false, status: 'NOT_CONFIGURED', provider: 'OPENAI', processingScope: 'DOCUMENT_EXTRACTION',
      effectiveAt: null, expiresAt: null, withdrawnAt: null,
    } as const;

    function deferred<T>() {
      let resolve!: (value: T) => void;
      let reject!: (reason?: unknown) => void;
      const promise = new Promise<T>((res, rej) => { resolve = res; reject = rej; });
      return { promise, resolve, reject };
    }

    it('shows why AI is unavailable and who can change it', async () => {
      vi.mocked(getOrganizationAiStatus).mockResolvedValue(notConfigured);
      render(<MemoryRouter><UploadPage /></MemoryRouter>);

      const notice = await screen.findByRole('status', { name: /AI document extraction is not enabled/ });
      expect(within(notice).getByText(
        'AI extraction has not been set up for this organization. Contact your CarbonLite administrator.',
      )).toBeInTheDocument();
    });

    it('points platform administrators to the admin screen', async () => {
      localStorage.setItem('currentUser', JSON.stringify({
        email: 'platform@example.com', role: 'ADMIN', platformRole: 'ADMIN', accountType: 'CUSTOMER', organizationId: 'org-1',
      }));
      vi.mocked(getOrganizationAiStatus).mockResolvedValue(notConfigured);
      render(<MemoryRouter><UploadPage /></MemoryRouter>);

      expect(await screen.findByText(
        'AI extraction has not been set up for this organization. Platform administrators can review it under Admin → Pilot reviewers.',
      )).toBeInTheDocument();
    });

    it('shows progress while checking and confirms when the answer is unchanged', async () => {
      vi.mocked(getOrganizationAiStatus).mockResolvedValueOnce(notConfigured);
      render(<MemoryRouter><UploadPage /></MemoryRouter>);
      const check = await screen.findByRole('button', { name: 'Check AI availability' });

      const pending = deferred<typeof notConfigured>();
      vi.mocked(getOrganizationAiStatus).mockReturnValueOnce(pending.promise as any);
      await userEvent.click(check);

      const busy = screen.getByRole('button', { name: 'Checking…' });
      expect(busy).toBeDisabled();
      expect(busy).toHaveAttribute('aria-busy', 'true');
      expect(getOrganizationAiStatus).toHaveBeenCalledTimes(2);

      await act(async () => { pending.resolve(notConfigured); });

      expect(await screen.findByText(/^Checked at .+\. Still not available\.$/)).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Check AI availability' })).toBeEnabled();
      expect(screen.getByText('AI document extraction is not enabled for this organization.')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Extract data' })).toBeDisabled();
    });

    it('enables extraction and says so when the re-check finds an active authorization', async () => {
      vi.mocked(getOrganizationAiStatus)
        .mockResolvedValueOnce(notConfigured)
        .mockResolvedValueOnce({
          ...notConfigured, enabled: true, status: 'ENABLED', effectiveAt: '2026-11-11T00:00:00.000Z',
        });
      render(<MemoryRouter><UploadPage /></MemoryRouter>);
      await userEvent.click(await screen.findByRole('button', { name: 'Check AI availability' }));

      expect(await screen.findByText('AI document extraction is now available for this organization.')).toBeInTheDocument();
      expect(screen.queryByText('AI document extraction is not enabled for this organization.')).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Check AI availability' })).not.toBeInTheDocument();
      const fileInput = document.getElementById('document-upload-input') as HTMLInputElement;
      await userEvent.upload(fileInput, new File(['pdf'], 'synthetic.pdf', { type: 'application/pdf' }));
      await waitFor(() => expect(screen.getByRole('button', { name: 'Extract data' })).toBeEnabled());
    });

    it('fails closed and says the check did not complete', async () => {
      vi.mocked(getOrganizationAiStatus)
        .mockResolvedValueOnce(notConfigured)
        .mockRejectedValueOnce(new ApiError(0, 'unused', null, 'REQUEST_FAILED', 'network down'));
      render(<MemoryRouter><UploadPage /></MemoryRouter>);
      await userEvent.click(await screen.findByRole('button', { name: 'Check AI availability' }));

      expect(await screen.findByText(/^Checked at .+\. The check did not complete\.$/)).toBeInTheDocument();
      expect(screen.getByText('AI authorization could not be checked. Check your connection and try again.')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Extract data' })).toBeDisabled();
      expect(screen.queryByText(/network down/)).not.toBeInTheDocument();
    });
  });

  it('uploads a customer document without calling extraction when AI is disabled', async () => {
    vi.mocked(getOrganizationAiStatus).mockResolvedValue({
      enabled: false,
      status: 'NOT_CONFIGURED',
      provider: 'OPENAI',
      processingScope: 'DOCUMENT_EXTRACTION',
      effectiveAt: null,
      expiresAt: null,
      withdrawnAt: null,
    });
    const uploadedDocument = {
      id: 'uploaded-without-ai',
      fileName: 'upload-only.pdf',
      fileUrl: '',
      type: 'PDF',
      status: 'UPLOADED',
      createdAt: '2026-11-14T00:00:00.000Z',
      updatedAt: '2026-11-14T00:00:00.000Z',
    };
    vi.mocked(uploadDocument).mockResolvedValue(uploadedDocument as any);
    vi.mocked(getDocuments)
      .mockResolvedValueOnce({ items: [], page: 1, pageSize: 20, total: 0, totalPages: 1 } as any)
      .mockResolvedValue({ items: [uploadedDocument], page: 1, pageSize: 20, total: 1, totalPages: 1 } as any);

    render(<MemoryRouter><UploadPage /></MemoryRouter>);

    expect(await screen.findByText('AI document extraction is not enabled for this organization.')).toBeInTheDocument();
    const fileInput = document.getElementById('document-upload-input') as HTMLInputElement;
    await userEvent.upload(fileInput, new File(['pdf'], 'upload-only.pdf', { type: 'application/pdf' }));
    await userEvent.click(screen.getByRole('button', { name: 'Upload document' }));

    expect(await screen.findByText('Document uploaded. AI document extraction is not enabled for this organization.')).toBeInTheDocument();
    expect(uploadDocument).toHaveBeenCalledTimes(1);
    expect(extractDocument).not.toHaveBeenCalled();
    expect(await screen.findByText('upload-only.pdf')).toBeInTheDocument();
  });

  it('stops a stale grant before upload and offers alternative input methods', async () => {
    render(<MemoryRouter><UploadPage /></MemoryRouter>);
    const fileInput = document.getElementById('document-upload-input') as HTMLInputElement;
    await userEvent.upload(fileInput, new File(['pdf'], 'synthetic.pdf', { type: 'application/pdf' }));
    const extract = await screen.findByRole('button', { name: 'Extract data' });
    await waitFor(() => expect(extract).toBeEnabled());

    vi.mocked(getOrganizationAiStatus).mockResolvedValueOnce({
      enabled: false, status: 'WITHDRAWN', provider: 'OPENAI', processingScope: 'DOCUMENT_EXTRACTION',
      effectiveAt: null, expiresAt: null, withdrawnAt: '2026-11-27T00:00:00Z',
    });
    await userEvent.click(extract);

    await waitFor(() => expect(showAppError).toHaveBeenCalledWith(expect.objectContaining({
      message: expect.stringContaining('No document was sent to the AI provider in this attempt.'),
      actions: expect.arrayContaining([
        expect.objectContaining({ label: 'Manual entry' }),
        expect.objectContaining({ label: 'Spreadsheet import' }),
      ]),
    })));
    expect(extract).toBeDisabled();
    expect(uploadDocument).not.toHaveBeenCalled();
    expect(extractDocument).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Upload document' })).toBeEnabled();
  });

  it('keeps an uploaded document on backend denial and retries its existing ID', async () => {
    // Production backend (ea56547) denies with a 403 message and no error code.
    const PRODUCTION_AI_DENIAL = 'AI document extraction is not enabled for this organization. Use manual entry or spreadsheet import instead.';
    vi.mocked(uploadDocument).mockResolvedValue(failedDocument as any);
    vi.mocked(getDocuments).mockResolvedValue({ items: [failedDocument], page: 1, pageSize: 20, total: 1, totalPages: 1 } as any);
    vi.mocked(extractDocument)
      .mockRejectedValueOnce(new ApiError(
        403,
        'Forbidden',
        { statusCode: 403, message: PRODUCTION_AI_DENIAL, error: 'Forbidden' },
        'FORBIDDEN',
        PRODUCTION_AI_DENIAL,
      ))
      .mockResolvedValueOnce({ parsedActivities: [], extractedRowCount: 0 } as any);
    render(<MemoryRouter><UploadPage /></MemoryRouter>);
    const fileInput = document.getElementById('document-upload-input') as HTMLInputElement;
    await userEvent.upload(fileInput, new File(['pdf'], failedDocument.fileName, { type: 'application/pdf' }));
    const extract = await screen.findByRole('button', { name: 'Extract data' });
    await waitFor(() => expect(extract).toBeEnabled());
    await userEvent.click(extract);
    await waitFor(() => expect(showAppError).toHaveBeenCalledWith(expect.objectContaining({
      message: expect.stringContaining('Any uploaded document remains in Documents.'),
    })));
    expect(showAppError.mock.lastCall?.[0].message).toContain('AI document extraction is not currently authorized for this organization.');
    expect(showAppError.mock.lastCall?.[0].message).not.toContain('No document was sent');
    const retry = await screen.findByRole('button', { name: 'Retry Extraction' });
    await waitFor(() => expect(retry).toBeEnabled());
    await userEvent.click(retry);
    await waitFor(() => expect(extractDocument).toHaveBeenCalledTimes(2));
    expect(extractDocument).toHaveBeenLastCalledWith(failedDocument.id);
    expect(uploadDocument).toHaveBeenCalledTimes(1);
  });

  it('keeps Extract and Re-extract unavailable while customer AI status is unresolved', async () => {
    vi.mocked(getOrganizationAiStatus).mockReturnValue(new Promise(() => {}));
    vi.mocked(getDocuments).mockResolvedValue({
      items: [failedDocument],
      page: 1,
      pageSize: 20,
      total: 1,
      totalPages: 1,
    } as any);

    render(<MemoryRouter><UploadPage /></MemoryRouter>);

    const retry = await screen.findByRole('button', { name: 'Retry Extraction' });
    expect(retry).toBeDisabled();
    expect(retry).toHaveAttribute(
      'title',
      'Checking organization AI authorization…',
    );
    expect(screen.getByRole('button', { name: 'Upload document' })).toBeDisabled();
    expect(extractDocument).not.toHaveBeenCalled();
  });

  it('F14: expands all 25 sources, opens later-page details, and scopes calculation results across pages', async () => {
    await paginatedSources();
    render(<MemoryRouter><UploadPage /><LocationStateProbe /></MemoryRouter>);
    await userEvent.click(await screen.findByRole('button', { name: 'Expand document list (25)' }));
    expect(screen.getAllByRole('row')).toHaveLength(26);
    const older = screen.getByLabelText('Select document paged-25.xlsx');
    expect(older).toBeEnabled();
    expect(within(older.closest('tr')!).getByText('Needs Review')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Open document actions for paged-25.xlsx' }));
    await userEvent.click(screen.getByRole('menuitem', { name: 'View details' }));
    expect(within(screen.getByRole('dialog')).getByText('paged-25.xlsx')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Close document details' }));
    await userEvent.click(older);
    await userEvent.click(screen.getByLabelText('Select document paged-1.xlsx'));
    await userEvent.click(screen.getByRole('button', { name: 'View calculation results' }));
    expect(JSON.parse(screen.getByTestId('location-state').textContent!)).toEqual({
      reportScope: 'selectedDocuments', selectedDocumentIds: ['paged-1', 'paged-25'],
    });
  });

  it('F14: deletes a later-page source while retaining all other sources and the correct count', async () => {
    const collection = await paginatedSources();
    vi.mocked(deleteDocument).mockImplementation(async id => {
      collection.set(collection.get().filter(source => source.id !== id));
      return { deletedDocument: true, deletedActivityRecords: 0 };
    });
    render(<MemoryRouter><UploadPage /></MemoryRouter>);
    await userEvent.click(await screen.findByRole('button', { name: 'Expand document list (25)' }));
    await userEvent.click(screen.getByRole('button', { name: 'Open document actions for paged-25.xlsx' }));
    await userEvent.click(screen.getByRole('menuitem', { name: 'Delete source document' }));
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete source document' }));
    await waitFor(() => expect(screen.queryByLabelText('Select document paged-25.xlsx')).not.toBeInTheDocument());
    expect(deleteDocument).toHaveBeenCalledWith('paged-25');
    expect(screen.getAllByRole('row')).toHaveLength(25);
    expect(screen.getByText('paged-24.xlsx')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Collapse document list' }));
    expect(screen.getByRole('button', { name: 'Expand document list (24)' })).toBeInTheDocument();
  });

  it('F14: keeps later-page Retry Extraction reachable and refreshes every page', async () => {
    const collection = await paginatedSources();
    collection.set(collection.get().map(source => source.id === 'paged-25' ? { ...source, type: 'PDF', status: 'EXTRACTION_FAILED' } : source));
    vi.mocked(extractDocument).mockResolvedValue({
      documentId: 'paged-25', status: 'REVIEW_REQUIRED', parsedActivities: [],
      sourceRowCount: 0, extractedRowCount: 0, possibleMissingRows: false, warning: null,
    });
    render(<MemoryRouter><UploadPage /></MemoryRouter>);
    await userEvent.click(await screen.findByRole('button', { name: 'Expand document list (25)' }));
    await userEvent.click(within(screen.getByText('paged-25.xlsx').closest('tr')!).getByRole('button', { name: 'Retry Extraction' }));
    await waitFor(() => expect(extractDocument).toHaveBeenCalledWith('paged-25'));
    await waitFor(() => expect(collection.fetchPages).toHaveBeenCalledTimes(4));
    expect(await screen.findByText('paged-24.xlsx')).toBeInTheDocument();
  });

  it('F14: shows an error for page 2 failure, keeps loading through page 2, and retries without remount', async () => {
    const collection = await paginatedSources();
    const succeed = collection.fetchPages.getMockImplementation()!;
    let finish!: (response: Response) => void;
    collection.fetchPages.mockImplementationOnce(succeed).mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
    render(<MemoryRouter><UploadPage /></MemoryRouter>);
    await waitFor(() => expect(collection.fetchPages).toHaveBeenCalledTimes(2));
    expect(screen.getByText('Loading input sources...')).toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    await act(async () => { finish(new Response('temporarily unavailable', { status: 503 })); });
    await screen.findByText('Input sources could not be fully loaded.');
    expect(screen.queryByText('No data sources to review yet.')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Retry loading input sources' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Expand document list (25)' }));
    expect(screen.getByText('paged-25.xlsx')).toBeInTheDocument();
  });

  it('F14: upload refresh retains the older pages and increases the total', async () => {
    const collection = await paginatedSources();
    const uploaded = { ...collection.get()[0], id: 'paged-new', fileName: 'new.pdf', type: 'PDF', status: 'UPLOADED' };
    vi.mocked(uploadDocument).mockImplementation(async () => { collection.set([uploaded, ...collection.get()]); return uploaded; });
    vi.mocked(extractDocument).mockResolvedValue({
      documentId: uploaded.id, status: 'REVIEW_REQUIRED', parsedActivities: [],
      sourceRowCount: 0, extractedRowCount: 0, possibleMissingRows: false, warning: null,
    });
    render(<MemoryRouter><UploadPage /></MemoryRouter>);
    await screen.findByRole('button', { name: 'Expand document list (25)' });
    await userEvent.upload(document.getElementById('document-upload-input') as HTMLInputElement, new File(['bill'], 'new.pdf', { type: 'application/pdf' }));
    await userEvent.click(screen.getByRole('button', { name: 'Extract data' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Expand document list (26)' }));
    expect(screen.getAllByRole('row')).toHaveLength(27);
    expect(screen.getByText('paged-25.xlsx')).toBeInTheDocument();
    expect(within(screen.getAllByRole('row')[1]).getByText('new.pdf')).toBeInTheDocument();
  });

  it.each(['success', 'failure'] as const)('route restoration B wins after late A %s', async (outcome) => {
    const docA = { id: 'route-A', fileName: 'A.pdf', fileUrl: '', type: 'PDF', status: 'REVIEW_REQUIRED', createdAt: '2026-03-01', updatedAt: '2026-03-01' };
    const docB = { ...docA, id: 'route-B', fileName: 'B.pdf' };
    vi.mocked(getDocuments).mockResolvedValue({ items: [docA, docB], page: 1, pageSize: 20, total: 2, totalPages: 1 });
    let resolveA!: (value: Awaited<ReturnType<typeof getDocumentExtraction>>) => void;
    let rejectA!: (error: Error) => void;
    let resolveB!: (value: Awaited<ReturnType<typeof getDocumentExtraction>>) => void;
    vi.mocked(getDocumentExtraction)
      .mockReturnValueOnce(new Promise((yes, no) => { resolveA = yes; rejectA = no; }))
      .mockReturnValueOnce(new Promise((yes) => { resolveB = yes; }));
    function RouteSwitch() {
      const navigate = useNavigate();
      return <button onClick={() => navigate('/input-data?view=review&documentId=route-B')}>Switch review route</button>;
    }
    render(<MemoryRouter initialEntries={['/input-data?view=review&documentId=route-A']}><RouteSwitch /><UploadPage /></MemoryRouter>);
    await waitFor(() => expect(getDocumentExtraction).toHaveBeenCalledWith('route-A'));
    await userEvent.click(screen.getByRole('button', { name: 'Switch review route' }));
    await waitFor(() => expect(getDocumentExtraction).toHaveBeenCalledWith('route-B'));
    const response = (id: string, marker: string) => ({ documentId: id, status: 'REVIEW_REQUIRED', parsedActivities: [{ activityType: 'WATER', quantity: 18, unit: 'm3', recordDate: '2026-03-01', sourceReference: marker }], sourceRowCount: 1, extractedRowCount: 1, possibleMissingRows: false, warning: null });
    await act(async () => resolveB(response('route-B', 'B-only')));
    expect(await screen.findByDisplayValue('B-only')).toBeInTheDocument();
    await act(async () => outcome === 'success' ? resolveA(response('route-A', 'A-only')) : rejectA(new Error('late failure')));
    expect(screen.getByDisplayValue('B-only')).toBeInTheDocument();
    expect(screen.queryByDisplayValue('A-only')).not.toBeInTheDocument();
    expect(screen.queryByText('Extraction preview could not be loaded. Please retry extraction.')).not.toBeInTheDocument();
  });

  it('reset during upload prevents a late upload from starting obsolete extraction', async () => {
    let finishUpload!: (value: Awaited<ReturnType<typeof uploadDocument>>) => void;
    vi.mocked(uploadDocument).mockReturnValueOnce(new Promise((resolve) => { finishUpload = resolve; }));
    render(<MemoryRouter><UploadPage /></MemoryRouter>);
    await userEvent.upload(document.getElementById('document-upload-input') as HTMLInputElement, new File(['bill'], 'pending.pdf', { type: 'application/pdf' }));
    await userEvent.click(screen.getByRole('button', { name: 'Extract data' }));
    await waitFor(() => expect(uploadDocument).toHaveBeenCalledTimes(1));
    act(() => window.dispatchEvent(new Event('carbonlite:demo-data-reset')));
    await act(async () => finishUpload({ id: 'obsolete-upload', fileName: 'pending.pdf', fileUrl: '', type: 'PDF', status: 'UPLOADED', createdAt: '2026-03-01', updatedAt: '2026-03-01' }));
    expect(extractDocument).not.toHaveBeenCalled();
    expect(screen.queryByText('Draft Records Review')).not.toBeInTheDocument();
    expect(screen.queryByText('Upload completed. Extracting data now...')).not.toBeInTheDocument();
  });

  it.each(['factor', 'imported'] as const)('route-restored review recovers from a transient %s lookup failure without remount', async (lookup) => {
    const source = { id: 'lookup-retry', fileName: 'lookup-retry.csv', fileUrl: '', type: 'SPREADSHEET', status: 'REVIEW_REQUIRED', createdAt: '2026-03-01', updatedAt: '2026-03-01' };
    vi.mocked(getDocuments).mockResolvedValue({ items: [source], page: 1, pageSize: 20, total: 1, totalPages: 1 });
    vi.mocked(getDocumentExtraction).mockResolvedValue({ documentId: source.id, status: 'REVIEW_REQUIRED', parsedActivities: [{ activityType: 'ELECTRICITY', quantity: 980, unit: 'kWh', recordDate: '2026-03-01', jurisdictionCountry: 'Canada', jurisdictionRegion: 'Alberta', sourceRow: 2, sourceReference: 'LOOKUP-RECOVERED' }], sourceRowCount: 1, extractedRowCount: 1, possibleMissingRows: false, warning: null });
    if (lookup === 'factor') vi.mocked(getAllConversionFactors).mockRejectedValueOnce(new Error('temporary outage'));
    else vi.mocked(getAllActivityData).mockRejectedValueOnce(new Error('temporary outage'));
    render(<MemoryRouter initialEntries={['/input-data?view=review&documentId=lookup-retry']}><UploadPage /></MemoryRouter>);
    const error = lookup === 'factor'
      ? 'Conversion factors could not be loaded. Please try again.'
      : 'Imported records could not be checked. Please retry the review before importing.';
    expect(await screen.findByText(error)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Review Rows', exact: true }));
    expect(await screen.findByDisplayValue('LOOKUP-RECOVERED')).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole('button', { name: 'Confirm Import', exact: true })).toBeEnabled());
    expect(screen.queryByText(error)).not.toBeInTheDocument();
    expect(lookup === 'factor' ? getAllConversionFactors : getAllActivityData).toHaveBeenCalledTimes(2);
  });

  it('classifies tracked-only Water rows as importable tracked metrics, not review errors', () => {
    const row = {
      selected: true,
      documentId: 'doc-water',
      documentFileName: 'pilot-golden-dataset.csv',
      dateEstimated: false,
      activityType: { value: 'Water', confidence: 'high' },
      recordDate: { value: '2026-07-20', confidence: 'high' },
      quantity: { value: 100, confidence: 'high' },
      unit: { value: 'm3', confidence: 'high' },
      jurisdictionCountry: { value: 'Canada', confidence: 'high' },
      jurisdictionRegion: { value: '', confidence: 'high' },
      facilityName: { value: '', confidence: 'medium' },
      sourceReference: { value: 'pilot-golden-dataset.csv', confidence: 'high' },
      matchingStatus: 'TRACKED_ONLY',
      reportTreatment: 'TRACKED_ONLY',
      scope: 'TRACKED_METRIC',
      calculationStatus: 'TRACKED_ONLY',
      calculationMessage: 'Water usage is tracked only and excluded from GHG emissions totals.',
      notes: { value: 'Water tracked only', confidence: 'high' },
    } as const;

    expect(classifyDraftRow(row)).toBe('TRACKED_METRIC');
  });

  it('classifies Diesel 240 kg unit mismatch rows as needing attention before confirm import', () => {
    const row = {
      selected: true,
      documentId: 'doc-diesel',
      documentFileName: 'carbonlite_needs_review_test.xlsx',
      dateEstimated: false,
      activityType: { value: 'Diesel', confidence: 'high' },
      recordDate: { value: '2026-03-06', confidence: 'high' },
      quantity: { value: 240, confidence: 'high' },
      unit: { value: 'kg', confidence: 'high' },
      jurisdictionCountry: { value: 'Canada', confidence: 'high' },
      jurisdictionRegion: { value: 'Alberta', confidence: 'high' },
      facilityName: { value: '', confidence: 'medium' },
      sourceReference: { value: 'carbonlite_needs_review_test.xlsx', confidence: 'high' },
      matchingStatus: 'UNIT_MISMATCH',
      reportTreatment: 'EXCLUDED',
      scope: 'SCOPE_1',
      calculationStatus: 'UNIT_MISMATCH',
      calculationMessage: 'Diesel is in kg, but the available factor uses liters.',
      notes: { value: '', confidence: 'medium' },
    } as const;

    expect(classifyDraftRow(row)).toBe('REQUIRES_REVIEW');
  });

  it('shows missing province ahead of stale missing factor and re-matches Electricity after setting Alberta', async () => {
    vi.mocked(getDocuments).mockResolvedValue({
      items: [
        {
          ...failedDocument,
          id: 'electricity-missing-province-doc',
          fileName: 'carbonlite_needs_review_test.xlsx',
          type: 'SPREADSHEET',
        },
      ],
      page: 1,
      pageSize: 1,
      total: 1,
      totalPages: 1,
    });
    vi.mocked(extractDocument).mockResolvedValue({
      documentId: 'electricity-missing-province-doc',
      status: 'REVIEW_REQUIRED',
      parsedActivities: [
        {
          activityType: 'Electricity',
          recordDate: '2026-03-01',
          quantity: 980,
          unit: 'kWh',
          country: 'Canada',
          province: '',
          matchingStatus: 'MISSING_FACTOR',
          reportTreatment: 'EXCLUDED',
          calculationStatus: 'MISSING_FACTOR',
          calculationMessage: 'Stale saved status from Save All.',
          sourceRow: 2,
        },
      ],
      sourceRowCount: 1,
      extractedRowCount: 1,
      possibleMissingRows: false,
      warning: null,
    });

    render(
      <MemoryRouter>
        <UploadPage />
      </MemoryRouter>,
    );

    await userEvent.click(await screen.findByRole('button', { name: /Retry Extract/i }));

    const electricityRow = await screen.findByDisplayValue('Electricity');
    const row = electricityRow.closest('tr');
    expect(row).toBeTruthy();
    expect(within(row!).getAllByText('Province needed').length).toBeGreaterThan(0);
    expect(within(row!).queryByText('No applicable factor')).not.toBeInTheDocument();
    expect(screen.getByText('Missing province helper')).toBeInTheDocument();
    expect(screen.getByText('Row 1: Province needed')).toBeInTheDocument();

    const helper = screen.getByText('Missing province helper').closest('div')?.parentElement;
    expect(helper).toBeTruthy();
    await userEvent.selectOptions(
      within(helper!).getByRole('combobox', { name: 'Province' }),
      'Alberta',
    );
    await userEvent.click(screen.getByRole('button', { name: 'Set Province' }));

    await waitFor(() => {
      expect(within(row!).getByDisplayValue('Alberta')).toBeInTheDocument();
      expect(within(row!).getByText('Calculated')).toBeInTheDocument();
    });
    expect(within(row!).queryByText('Province needed')).not.toBeInTheDocument();
    expect(within(row!).queryByText('No applicable factor')).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Confirm Import' }));

    await waitFor(() => {
      expect(confirmDocumentImport).toHaveBeenCalledTimes(1);
    });
    const importedActivities = vi.mocked(confirmDocumentImport).mock.calls[0][1];
    expect(importedActivities).toEqual([
      expect.objectContaining({
        activityType: 'ELECTRICITY',
        quantity: 980,
        unit: 'kWh',
        jurisdictionRegion: 'Alberta',
        matchedFactorName: 'Electricity - Alberta - 2026',
        matchedFactorValue: 0.53,
        matchingStatus: 'MATCHED',
        reportTreatment: 'INCLUDED',
        calculationStatus: 'CALCULATED',
        calculatedEmissionsKgCO2e: 519.4,
      }),
    ]);
  }, 20000);

  it('keeps MARCH-ELEC-001 ready while MARCH-ELEC-002 remains missing province in the same review table', async () => {
    vi.mocked(getAllConversionFactors).mockResolvedValue([
      {
        id: 'electricity-alberta-2025',
        factorType: 'SYSTEM',
        name: 'Electricity - Alberta',
        ...approvedFactorMetadata,
        type: 'EMISSION',
        activityType: 'ELECTRICITY',
        inputUnit: 'kWh',
        unit: 'kWh',
        factorValue: 0.53,
        resultUnit: 'kgCO2e',
        sourceYear: 2025,
        effectiveYear: 2025,
        jurisdictionCountry: 'Canada',
        jurisdictionRegion: 'Alberta',
      },
    ] as any);
    vi.mocked(getDocuments).mockResolvedValue({
      items: [
        {
          ...failedDocument,
          id: 'two-electricity-doc',
          fileName: 'carbonlite_needs_review_test.xlsx',
          type: 'SPREADSHEET',
          status: 'REVIEW_REQUIRED',
        },
      ],
      page: 1,
      pageSize: 1,
      total: 1,
      totalPages: 1,
    });
    vi.mocked(getDocumentExtraction).mockResolvedValue({
      documentId: 'two-electricity-doc',
      status: 'REVIEW_REQUIRED',
      parsedActivities: [
        {
          rowId: 'row-march-elec-001',
          status: 'READY',
          activityType: 'Electricity',
          recordDate: '2026-03-01',
          quantity: 980,
          unit: 'kWh',
          country: 'Canada',
          province: 'Alberta',
          facilityName: 'Calgary HQ',
          sourceReference: 'MARCH-ELEC-001',
          notes: 'Valid row',
          matchingStatus: 'MATCHED',
          reportTreatment: 'INCLUDED',
          scope: 'SCOPE_2',
          matchedFactorId: 'electricity-alberta-2025',
          matchedFactorName: 'Electricity - Alberta',
          matchedFactorSourceYear: 2025,
          matchedFactorValue: 0.53,
          calculatedEmissionsKgCO2e: 519.4,
          calculationStatus: 'CALCULATED',
          sourceRow: 2,
        },
        {
          rowId: 'row-march-elec-002',
          status: 'MISSING_PROVINCE',
          activityType: 'Electricity',
          recordDate: '2026-03-02',
          quantity: 760,
          unit: 'kWh',
          country: 'Canada',
          province: '',
          facilityName: 'Calgary Warehouse',
          sourceReference: 'MARCH-ELEC-002',
          notes: 'Missing province — should need review',
          matchingStatus: 'MISSING_PROVINCE',
          reportTreatment: 'EXCLUDED',
          scope: 'SCOPE_2',
          calculationStatus: 'MISSING_PROVINCE',
          sourceRow: 3,
        },
      ],
      sourceRowCount: 2,
      extractedRowCount: 2,
      possibleMissingRows: false,
      warning: null,
    });

    render(
      <MemoryRouter>
        <UploadPage />
      </MemoryRouter>,
    );

    await userEvent.click(await screen.findByRole('button', { name: /Review Rows/i }));

    const rowA = screen.getByDisplayValue('MARCH-ELEC-001').closest('tr');
    const rowB = screen.getByDisplayValue('MARCH-ELEC-002').closest('tr');
    expect(rowA).toBeTruthy();
    expect(rowB).toBeTruthy();

    expect(within(rowA!).getByDisplayValue('Alberta')).toBeInTheDocument();
    expect(within(rowA!).getByText('Calculated')).toBeInTheDocument();
    expect(within(rowA!).queryByText('No applicable factor')).not.toBeInTheDocument();
    expect(within(rowA!).queryByText('Province needed')).not.toBeInTheDocument();
    expect(within(rowA!).getByRole('checkbox', { name: 'Select preview row 1' })).toBeChecked();
    expect(screen.queryByText('Row 1: No applicable factor')).not.toBeInTheDocument();
    expect(screen.queryByText('Row 1: Province needed')).not.toBeInTheDocument();

    expect(within(rowB!).getByPlaceholderText('Province')).toHaveValue('');
    expect(within(rowB!).getAllByText('Province needed').length).toBeGreaterThan(0);
    expect(within(rowB!).queryByText('No applicable factor')).not.toBeInTheDocument();
    expect(within(rowB!).getByRole('checkbox', { name: 'Select preview row 2' })).not.toBeChecked();
    expect(within(rowB!).getByRole('checkbox', { name: 'Select preview row 2' })).toBeDisabled();
    expect(screen.getByText('Missing province helper')).toBeInTheDocument();
    expect(screen.getByText('Row 2: Province needed')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Confirm Import' }));

    await waitFor(() => {
      expect(confirmDocumentImport).toHaveBeenCalledTimes(1);
    });
    const importedActivities = vi.mocked(confirmDocumentImport).mock.calls[0][1];
    expect(importedActivities).toHaveLength(1);
    expect(importedActivities[0]).toEqual(
      expect.objectContaining({
        activityType: 'ELECTRICITY',
        recordDate: '2026-03-01',
        quantity: 980,
        unit: 'kWh',
        jurisdictionRegion: 'Alberta',
        sourceReference: 'MARCH-ELEC-001',
        sourceRow: 2,
        matchedFactorName: 'Electricity - Alberta',
        matchedFactorSourceYear: 2025,
        matchedFactorValue: 0.53,
        matchingStatus: 'MATCHED',
        reportTreatment: 'INCLUDED',
        calculationStatus: 'CALCULATED',
        calculatedEmissionsKgCO2e: 519.4,
      }),
    );
    expect(importedActivities).not.toEqual(
      expect.arrayContaining([
        expect.objectContaining({ sourceReference: 'MARCH-ELEC-002' }),
      ]),
    );
  }, 20000);

  it('keeps only unimported actionable review rows after confirming workbook rows', async () => {
    vi.mocked(getAllConversionFactors).mockResolvedValue([
      {
        id: 'factor-electricity-ab-2026',
        factorType: 'SYSTEM',
        name: 'Electricity - Alberta - 2026',
        ...approvedFactorMetadata,
        type: 'EMISSION',
        activityType: 'ELECTRICITY',
        inputUnit: 'kWh',
        unit: 'kWh',
        factorValue: 0.53,
        resultUnit: 'kgCO2e',
        sourceYear: 2026,
        effectiveYear: 2026,
        jurisdictionCountry: 'Canada',
        jurisdictionRegion: 'Alberta',
      },
      {
        id: 'factor-hotel-on-2026',
        factorType: 'SYSTEM',
        name: 'Business Travel - Accommodation - Ontario - 2026',
        ...approvedFactorMetadata,
        type: 'EMISSION',
        activityType: 'HOTEL',
        inputUnit: 'nights',
        unit: 'nights',
        factorValue: 15,
        resultUnit: 'kgCO2e',
        sourceYear: 2026,
        effectiveYear: 2026,
        jurisdictionCountry: 'Canada',
        jurisdictionRegion: 'Ontario',
      },
      {
        id: 'factor-diesel-liters-2026',
        factorType: 'SYSTEM',
        name: 'Diesel - Canada - 2026',
        ...approvedFactorMetadata,
        type: 'EMISSION',
        activityType: 'DIESEL',
        inputUnit: 'liters',
        unit: 'liters',
        factorValue: 2.68,
        resultUnit: 'kgCO2e',
        sourceYear: 2026,
        effectiveYear: 2026,
        jurisdictionCountry: 'Canada',
        jurisdictionRegion: 'Canada',
      },
    ] as any);
    vi.mocked(getDocuments).mockResolvedValue({
      items: [
        {
          ...failedDocument,
          id: 'needs-review-workbook-doc',
          fileName: 'carbonlite_needs_review_test.xlsx',
          type: 'SPREADSHEET',
          status: 'REVIEW_REQUIRED',
        },
      ],
      page: 1,
      pageSize: 1,
      total: 1,
      totalPages: 1,
    });

    const allReviewRows = [
      { activityType: 'Electricity', recordDate: '2026-03-01', quantity: 980, unit: 'kWh', country: 'Canada', province: 'Alberta', facilityName: 'Calgary HQ', sourceReference: 'MARCH-ELEC-001', sourceRow: 2 },
      { activityType: 'Electricity', recordDate: '2026-03-02', quantity: 760, unit: 'kWh', country: 'Canada', province: '', facilityName: 'Calgary Warehouse', sourceReference: 'MARCH-ELEC-002', sourceRow: 3 },
      { activityType: 'Natural Gas', recordDate: '2026-03-03', quantity: 120, unit: '', country: 'Canada', province: 'Alberta', sourceReference: 'MARCH-GAS-003', sourceRow: 4 },
      { activityType: 'Gasoline', recordDate: '2026-03-04', quantity: 'approx 50', unit: 'liters', country: 'Canada', province: 'Alberta', sourceReference: 'MARCH-FUEL-004', sourceRow: 5 },
      { activityType: 'CUSTOM', recordDate: '2026-03-05', quantity: 12, unit: 'widgets', country: 'Canada', province: 'Alberta', sourceReference: 'MARCH-OTHER-005', sourceRow: 6 },
      { activityType: 'Diesel', recordDate: '2026-03-06', quantity: 240, unit: 'kg', country: 'Canada', province: 'Alberta', sourceReference: 'MARCH-DIESEL-006', sourceRow: 7 },
      { activityType: 'Water', recordDate: '2026-03-07', quantity: 18, unit: 'm3', country: 'Canada', province: 'Alberta', sourceReference: 'MARCH-WATER-007', matchingStatus: 'TRACKED_ONLY', reportTreatment: 'TRACKED_ONLY', scope: 'TRACKED_METRIC', calculationStatus: 'TRACKED_ONLY', sourceRow: 8 },
      { activityType: 'Air Travel', recordDate: '2026-03-08', quantity: null, unit: 'km', country: 'Canada', province: 'Alberta', sourceReference: 'MARCH-AIR-008', sourceRow: 9 },
      { activityType: 'Business Travel - Accommodation', recordDate: '2026-03-10', quantity: 4, unit: 'nights', country: 'Canada', province: 'Ontario', sourceReference: 'MARCH-HOTEL-010', sourceRow: 11 },
    ] as any[];
    vi.mocked(getDocumentExtraction)
      .mockResolvedValueOnce({
        documentId: 'needs-review-workbook-doc',
        status: 'REVIEW_REQUIRED',
        parsedActivities: allReviewRows,
        sourceRowCount: 10,
        extractedRowCount: 9,
        possibleMissingRows: false,
        warning: null,
      })
      .mockResolvedValueOnce({
        documentId: 'needs-review-workbook-doc',
        status: 'REVIEW_REQUIRED',
        parsedActivities: allReviewRows,
        sourceRowCount: 10,
        extractedRowCount: 9,
        possibleMissingRows: false,
        warning: null,
      })
      .mockResolvedValueOnce({
        documentId: 'needs-review-workbook-doc',
        status: 'REVIEW_REQUIRED',
        parsedActivities: allReviewRows,
        sourceRowCount: 10,
        extractedRowCount: 9,
        possibleMissingRows: false,
        warning: null,
      });
    vi.mocked(getAllActivityData).mockImplementation(async () => {
      const confirmedCount = vi.mocked(confirmDocumentImport).mock.calls.length;
      const importedRows = allReviewRows.filter((row) => confirmedCount >= 1 &&
        [
          'MARCH-ELEC-001',
          'MARCH-WATER-007',
          'MARCH-HOTEL-010',
          ...(confirmedCount >= 2 ? ['MARCH-DIESEL-006'] : []),
        ].includes(row.sourceReference),
      );

      return importedRows.map((row, index) => ({
        id: `existing-${index + 1}`,
        sourceDocumentId: 'needs-review-workbook-doc',
        sourceRow: row.sourceRow,
        sourceReference: row.sourceReference,
        activityType: row.activityType,
        recordDate: row.recordDate,
        quantity: row.quantity,
        unit: row.unit === 'kg' && row.sourceReference === 'MARCH-DIESEL-006' ? 'liters' : row.unit,
      })) as any;
    });
    vi.mocked(confirmDocumentImport).mockResolvedValueOnce({
      count: 3,
      createdIds: ['created-electricity', 'created-water', 'created-hotel'],
      createdRecordKeys: [
        'needs-review-workbook-doc::sheet::::row::2',
        'needs-review-workbook-doc::sheet::::row::8',
        'needs-review-workbook-doc::sheet::::row::11',
      ],
      importBatchId: 'document-needs-review-workbook-doc',
      alreadyImported: false,
    }).mockResolvedValueOnce({
      count: 1,
      createdIds: ['created-diesel'],
      createdRecordKeys: ['needs-review-workbook-doc::sheet::::row::7'],
      importBatchId: 'document-needs-review-workbook-doc',
      alreadyImported: false,
    });

    render(
      <MemoryRouter>
        <UploadPage />
      </MemoryRouter>,
    );

    await userEvent.click(await screen.findByRole('button', { name: /Review Rows/i }));

    expect(await screen.findByText('Extracted rows: 9')).toBeInTheDocument();
    expect(screen.getByText(/Calculated: 2 · Tracked metrics: 1 · Requires review: 6 · .*Selected for import: 3/)).toBeInTheDocument();
    expect(screen.getAllByLabelText(/Select preview row/i)).toHaveLength(9);
    expect(screen.getByDisplayValue('MARCH-ELEC-001')).toBeInTheDocument();
    expect(screen.getByDisplayValue('MARCH-HOTEL-010')).toBeInTheDocument();
    expect(screen.getByDisplayValue('MARCH-WATER-007')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Confirm Import' }));

    await waitFor(() => {
      expect(confirmDocumentImport).toHaveBeenCalledTimes(1);
    });
    expect(vi.mocked(confirmDocumentImport).mock.calls[0][1]).toHaveLength(3);
    expect(calculateMetrics).toHaveBeenCalledWith([
      'created-electricity',
      'created-water',
      'created-hotel',
    ]);

    expect(
      await screen.findByText(/Imported 3 activity record\(s\).*6 rows were left in draft because they require review/i),
    ).toBeInTheDocument();
    expect(screen.getByText('Extracted rows: 6')).toBeInTheDocument();
    expect(screen.getAllByLabelText(/Select preview row/i)).toHaveLength(6);
    expect(screen.queryByDisplayValue('MARCH-ELEC-001')).not.toBeInTheDocument();
    expect(screen.queryByDisplayValue('MARCH-HOTEL-010')).not.toBeInTheDocument();
    expect(screen.queryByDisplayValue('MARCH-WATER-007')).not.toBeInTheDocument();
    expect(screen.getByDisplayValue('MARCH-ELEC-002')).toBeInTheDocument();
    expect(screen.getByDisplayValue('MARCH-GAS-003')).toBeInTheDocument();
    expect(screen.getByDisplayValue('MARCH-FUEL-004')).toBeInTheDocument();
    expect(screen.getByDisplayValue('MARCH-OTHER-005')).toBeInTheDocument();
    expect(screen.getByDisplayValue('MARCH-DIESEL-006')).toBeInTheDocument();
    expect(screen.getByDisplayValue('MARCH-AIR-008')).toBeInTheDocument();
    expect(
      screen.getAllByLabelText(/Select preview row/i).filter((checkbox) => (checkbox as HTMLInputElement).checked),
    ).toHaveLength(0);
    expect(screen.queryByText('Extracted rows: 1')).not.toBeInTheDocument();
    expect(screen.queryByText('No extracted activities.')).not.toBeInTheDocument();

    const dieselRow = screen.getByDisplayValue('MARCH-DIESEL-006').closest('tr');
    expect(dieselRow).toBeTruthy();
    const dieselUnitInput = within(dieselRow!).getByDisplayValue('kg');
    fireEvent.change(dieselUnitInput, { target: { value: 'liters' } });
    await waitFor(() => {
      const updatedDieselRow = screen.getByDisplayValue('MARCH-DIESEL-006').closest('tr');
      expect(updatedDieselRow).toBeTruthy();
      expect(within(updatedDieselRow!).getByText('Calculated')).toBeInTheDocument();
    });
    const updatedDieselRow = screen.getByDisplayValue('MARCH-DIESEL-006').closest('tr');
    expect(updatedDieselRow).toBeTruthy();
    const dieselCheckbox = within(updatedDieselRow!).getByLabelText(/Select preview row/i);
    await waitFor(() => {
      expect(dieselCheckbox).toBeEnabled();
    });
    if (!(dieselCheckbox as HTMLInputElement).checked) await userEvent.click(dieselCheckbox);
    await waitFor(() => {
      const selectedDieselRow = screen.getByDisplayValue('MARCH-DIESEL-006').closest('tr');
      expect(selectedDieselRow).toBeTruthy();
      expect(within(selectedDieselRow!).getByLabelText(/Select preview row/i)).toBeChecked();
      expect(screen.getByRole('button', { name: 'Confirm Import' })).toBeEnabled();
    });
    await userEvent.click(screen.getByRole('button', { name: 'Confirm Import' }));

    await waitFor(() => {
      expect(confirmDocumentImport).toHaveBeenCalledTimes(2);
    });
    expect(vi.mocked(confirmDocumentImport).mock.calls[1][1]).toHaveLength(1);
    expect(vi.mocked(confirmDocumentImport).mock.calls[1][1][0]).toMatchObject({
      sourceReference: 'MARCH-DIESEL-006',
      unit: 'liters',
    });
    expect(
      await screen.findByText(/Imported 1 activity record\(s\).*5 rows were left in draft because they require review/i),
    ).toBeInTheDocument();
    expect(screen.getByText('Extracted rows: 5')).toBeInTheDocument();
    expect(screen.queryByDisplayValue('MARCH-DIESEL-006')).not.toBeInTheDocument();
    expect(screen.getByDisplayValue('MARCH-ELEC-002')).toBeInTheDocument();
    expect(screen.getByDisplayValue('MARCH-GAS-003')).toBeInTheDocument();
    expect(screen.getByDisplayValue('MARCH-FUEL-004')).toBeInTheDocument();
    expect(screen.getByDisplayValue('MARCH-OTHER-005')).toBeInTheDocument();
    expect(screen.getByDisplayValue('MARCH-AIR-008')).toBeInTheDocument();
    expect(
      screen.getAllByLabelText(/Select preview row/i).filter((checkbox) => (checkbox as HTMLInputElement).checked),
    ).toHaveLength(0);
    const unchangedConfirm = screen.getByRole('button', { name: 'Confirm Import' });
    expect(unchangedConfirm).toBeDisabled();
    await userEvent.click(unchangedConfirm);
    expect(confirmDocumentImport).toHaveBeenCalledTimes(2);
  }, 30000);

  it('rejects unit mismatch import payloads even when stale included signals are present', () => {
    expect(
      isDocumentImportPayloadImportable({
        activityType: 'DIESEL',
        quantity: 240,
        unit: 'kg',
        matchingStatus: 'UNIT_MISMATCH',
        calculationStatus: 'CALCULATED',
        reportTreatment: 'INCLUDED',
        scope: 'SCOPE_1',
      } as any),
    ).toBe(false);

    expect(
      isDocumentImportPayloadImportable({
        activityType: 'WATER',
        quantity: 18,
        unit: 'm3',
        matchingStatus: 'TRACKED_ONLY',
        calculationStatus: 'TRACKED_ONLY',
        reportTreatment: 'TRACKED_ONLY',
        scope: 'TRACKED_METRIC',
      } as any),
    ).toBe(true);

    expect(
      isDocumentImportPayloadImportable({
        activityType: 'GASOLINE',
        quantity: null,
        unit: 'L',
        matchingStatus: 'MATCHED',
        calculationStatus: 'CALCULATED',
        reportTreatment: 'INCLUDED',
        scope: 'SCOPE_1',
      } as any),
    ).toBe(false);

    expect(
      isDocumentImportPayloadImportable({
        activityType: 'AIR_TRAVEL',
        quantity: undefined,
        unit: 'km',
        matchingStatus: 'MATCHED',
        calculationStatus: 'CALCULATED',
        reportTreatment: 'INCLUDED',
        scope: 'SCOPE_3',
      } as any),
    ).toBe(false);

    expect(
      classifyDraftRow({
        rowId: 'gas-stale-ready-metadata',
        selected: true,
        documentId: 'doc-gas',
        documentFileName: 'carbonlite_needs_review_test.xlsx',
        status: 'NEEDS_REVIEW',
        dateEstimated: false,
        activityType: { value: 'Gasoline', confidence: 'high' },
        recordDate: { value: '2026-03-04', confidence: 'high' },
        quantity: { value: 10, confidence: 'high' },
        unit: { value: 'L', confidence: 'high' },
        jurisdictionCountry: { value: 'Canada', confidence: 'high' },
        jurisdictionRegion: { value: 'Alberta', confidence: 'high' },
        facilityName: { value: 'Fleet', confidence: 'medium' },
        sourceReference: { value: 'MARCH-FUEL-004', confidence: 'high' },
        matchingStatus: 'MATCHED',
        calculationStatus: 'CALCULATED',
        reportTreatment: 'INCLUDED',
        notes: { value: '', confidence: 'medium' },
      } as any),
    ).toBe('REQUIRES_REVIEW');
  });

  it('builds Diesel 240 Canada Alberta as blocked for kg and eligible after unit is fixed', () => {
    const baseRow = {
      selected: true,
      documentId: 'doc-diesel',
      documentFileName: 'carbonlite_needs_review_test.xlsx',
      dateEstimated: false,
      activityType: { value: 'Diesel', confidence: 'high' },
      recordDate: { value: '2026-03-06', confidence: 'high' },
      quantity: { value: 240, confidence: 'high' },
      unit: { value: 'kg', confidence: 'high' },
      jurisdictionCountry: { value: 'Canada', confidence: 'high' },
      jurisdictionRegion: { value: 'Alberta', confidence: 'high' },
      facilityName: { value: '', confidence: 'medium' },
      sourceReference: { value: 'carbonlite_needs_review_test.xlsx', confidence: 'high' },
      notes: { value: '', confidence: 'medium' },
    } as const;
    const factors = [
      {
        id: 'factor-diesel-canada-2025',
        name: 'Diesel - Canada - 2025',
        ...approvedFactorMetadata,
        type: 'EMISSION',
        activityType: 'DIESEL',
        inputUnit: 'liters',
        unit: 'liters',
        factorValue: 2.68,
        resultUnit: 'kgCO2e',
        sourceYear: 2025,
        effectiveYear: 2025,
        jurisdictionCountry: 'Canada',
        jurisdictionRegion: 'Canada',
        isDefault: true,
        isSystemDefault: true,
      },
    ] as any;

    const kgPayload = buildDocumentImportActivityPayload({
      item: baseRow as any,
      documentId: 'doc-diesel',
      sourceFileName: 'carbonlite_needs_review_test.xlsx',
      importBatchId: 'document-doc-diesel',
      conversionFactors: factors,
    });
    expect(kgPayload).toMatchObject({
      matchingStatus: 'UNIT_MISMATCH',
      calculationStatus: 'UNIT_MISMATCH',
      reportTreatment: 'EXCLUDED',
    });
    expect(isDocumentImportPayloadImportable(kgPayload)).toBe(false);

    const litersPayload = buildDocumentImportActivityPayload({
      item: {
        ...baseRow,
        unit: { value: 'liters', confidence: 'high' },
      } as any,
      documentId: 'doc-diesel',
      sourceFileName: 'carbonlite_needs_review_test.xlsx',
      importBatchId: 'document-doc-diesel',
      conversionFactors: factors,
    });
    expect(litersPayload).toMatchObject({
      activityType: 'DIESEL',
      quantity: 240,
      unit: 'liters',
      matchingStatus: 'MATCHED',
      calculationStatus: 'CALCULATED',
      reportTreatment: 'INCLUDED',
    });
    expect(isDocumentImportPayloadImportable(litersPayload)).toBe(true);
  });

  it('builds the needs-review workbook rows as 3 importable records and 2 calculated emissions records', () => {
    const factors = [
      {
        id: 'factor-electricity-ab-2026',
        name: 'Electricity - Alberta - 2026',
        ...approvedFactorMetadata,
        type: 'EMISSION',
        activityType: 'ELECTRICITY',
        inputUnit: 'kWh',
        unit: 'kWh',
        factorValue: 0.53,
        resultUnit: 'kgCO2e',
        sourceYear: 2026,
        effectiveYear: 2026,
        jurisdictionCountry: 'Canada',
        jurisdictionRegion: 'Alberta',
        isDefault: true,
        isSystemDefault: true,
      },
      {
        id: 'factor-diesel-canada-2025',
        name: 'Diesel - Canada - 2025',
        ...approvedFactorMetadata,
        type: 'EMISSION',
        activityType: 'DIESEL',
        inputUnit: 'liters',
        unit: 'liters',
        factorValue: 2.68,
        resultUnit: 'kgCO2e',
        sourceYear: 2025,
        effectiveYear: 2025,
        jurisdictionCountry: 'Canada',
        jurisdictionRegion: 'Canada',
        isDefault: true,
        isSystemDefault: true,
      },
      {
        id: 'factor-hotel-canada-2025',
        name: 'Business Travel - Accommodation - Canada - 2025',
        ...approvedFactorMetadata,
        type: 'EMISSION',
        activityType: 'HOTEL',
        inputUnit: 'nights',
        unit: 'nights',
        factorValue: 15,
        resultUnit: 'kgCO2e',
        sourceYear: 2025,
        effectiveYear: 2025,
        jurisdictionCountry: 'Canada',
        jurisdictionRegion: 'Canada',
        isDefault: true,
        isSystemDefault: true,
      },
    ] as any;
    const base = {
      selected: true,
      documentId: 'needs-review-doc',
      documentFileName: 'carbonlite_needs_review_test.xlsx',
      dateEstimated: false,
      facilityName: { value: '', confidence: 'medium' },
      sourceReference: { value: 'carbonlite_needs_review_test.xlsx', confidence: 'high' },
      notes: { value: '', confidence: 'medium' },
    } as const;
    const rows = [
      {
        ...base,
        activityType: { value: 'Electricity', confidence: 'high' },
        recordDate: { value: '2026-03-01', confidence: 'high' },
        quantity: { value: 980, confidence: 'high' },
        unit: { value: 'kWh', confidence: 'high' },
        jurisdictionCountry: { value: 'Canada', confidence: 'high' },
        jurisdictionRegion: { value: 'Alberta', confidence: 'high' },
      },
      {
        ...base,
        activityType: { value: 'Diesel', confidence: 'high' },
        recordDate: { value: '2026-03-06', confidence: 'high' },
        quantity: { value: 240, confidence: 'high' },
        unit: { value: 'kg', confidence: 'high' },
        jurisdictionCountry: { value: 'Canada', confidence: 'high' },
        jurisdictionRegion: { value: 'Alberta', confidence: 'high' },
      },
      {
        ...base,
        activityType: { value: 'Water', confidence: 'high' },
        recordDate: { value: '2026-03-07', confidence: 'high' },
        quantity: { value: 18, confidence: 'high' },
        unit: { value: 'm3', confidence: 'high' },
        jurisdictionCountry: { value: 'Canada', confidence: 'high' },
        jurisdictionRegion: { value: 'Alberta', confidence: 'high' },
      },
      {
        ...base,
        activityType: { value: 'Business Travel - Accommodation', confidence: 'high' },
        recordDate: { value: '2026-03-10', confidence: 'high' },
        quantity: { value: 4, confidence: 'high' },
        unit: { value: 'nights', confidence: 'high' },
        jurisdictionCountry: { value: 'Canada', confidence: 'high' },
        jurisdictionRegion: { value: 'Ontario', confidence: 'high' },
      },
    ];
    const payloads = rows.map((item) =>
      buildDocumentImportActivityPayload({
        item: item as any,
        documentId: 'needs-review-doc',
        sourceFileName: 'carbonlite_needs_review_test.xlsx',
        importBatchId: 'document-needs-review-doc',
        conversionFactors: factors,
      }),
    );
    const importable = payloads.filter(isDocumentImportPayloadImportable);
    const calculated = importable.filter((payload) => payload.reportTreatment === 'INCLUDED');

    expect(importable.map((payload) => payload.activityType).sort()).toEqual([
      'ELECTRICITY',
      'HOTEL',
      'WATER',
    ]);
    expect(payloads.find((payload) => payload.activityType === 'DIESEL')).toMatchObject({
      matchingStatus: 'UNIT_MISMATCH',
      reportTreatment: 'EXCLUDED',
      calculationStatus: 'UNIT_MISMATCH',
    });
    expect(calculated).toHaveLength(2);
    const waterPayload = importable.find((payload) => payload.activityType === 'WATER');
    expect(waterPayload).toMatchObject({
      scope: 'TRACKED_METRIC',
      reportTreatment: 'TRACKED_ONLY',
    });
    expect(waterPayload?.calculatedEmissionsKgCO2e).toBeUndefined();
    expect(importable.find((payload) => payload.activityType === 'ELECTRICITY')).toMatchObject({
      scope: 'SCOPE_2',
      calculatedEmissionsKgCO2e: 519.4,
    });
    expect(importable.find((payload) => payload.activityType === 'HOTEL')).toMatchObject({
      scope: 'SCOPE_3',
      calculatedEmissionsKgCO2e: 60,
    });
    expect(
      calculated.reduce((total, payload) => total + Number(payload.calculatedEmissionsKgCO2e ?? 0), 0),
    ).toBe(579.4);
  });

  it('preserves Site / Facility on document import payloads', () => {
    const payload = buildDocumentImportActivityPayload({
      item: {
        selected: true,
        documentId: 'facility-doc',
        documentFileName: 'facility-import.xlsx',
        dateEstimated: false,
        activityType: { value: 'Natural Gas', confidence: 'high' },
        recordDate: { value: '2026-07-20', confidence: 'high' },
        quantity: { value: 1000, confidence: 'high' },
        unit: { value: 'm3', confidence: 'high' },
        jurisdictionCountry: { value: 'Canada', confidence: 'high' },
        jurisdictionRegion: { value: 'Alberta', confidence: 'high' },
        facilityName: { value: 'Edmonton Factory', confidence: 'high' },
        sourceReference: { value: 'facility-import.xlsx', confidence: 'high' },
        notes: { value: '', confidence: 'medium' },
      },
      documentId: 'facility-doc',
      sourceFileName: 'facility-import.xlsx',
      importBatchId: 'facility-import-batch',
      conversionFactors: [],
      organizationId: 'org-1',
    });

    expect(payload.facility).toBe('Edmonton Factory');
    expect(payload.facilityId).toBeUndefined();
  });

  it('shows pilot reviewers a read-only sample review path instead of import tools', async () => {
    localStorage.setItem(
      'currentUser',
      JSON.stringify({
        email: 'reviewer@example.com',
        role: 'VIEWER',
        accountType: 'PILOT_REVIEWER',
        organizationId: 'sample-workspace',
      }),
    );

    render(
      <MemoryRouter initialEntries={[{ pathname: '/', state: { focusInputMethod: 'documents' } }]}>
        <UploadPage />
      </MemoryRouter>,
    );

    expect(screen.getByText('Step 2 of 5 · Add data')).toHaveAttribute('aria-current', 'step');
    expect(screen.getByText('Upload bills or spreadsheets, or add activity data manually.')).toBeInTheDocument();
    expect(screen.queryByLabelText(/CarbonLite workflow: 6 canonical stages/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/canonical CarbonLite workflow/i)).not.toBeInTheDocument();
    expect(await screen.findByText(/sample data is already loaded/i)).toBeInTheDocument();
    expect(screen.getByText(/pilot reviewer accounts use preloaded sample data/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /data records/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^calculation results$/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /reports/i })).toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: /upload documents/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /load sample data/i })).not.toBeInTheDocument();
    expect(screen.queryByText('Manual activity rows')).not.toBeInTheDocument();
  });

  it('keeps customer viewers read-only without pilot-reviewer wording or Set Province controls', async () => {
    localStorage.setItem(
      'currentUser',
      JSON.stringify({
        email: 'viewer@example.com',
        role: 'VIEWER',
        accountType: 'CUSTOMER',
        organizationId: 'org-1',
      }),
    );

    render(
      <MemoryRouter initialEntries={[{ pathname: '/', state: { focusInputMethod: 'documents' } }]}>
        <UploadPage />
      </MemoryRouter>,
    );

    expect(await screen.findByText(/Read-only access: you can view existing records/i)).toBeInTheDocument();
    expect(screen.queryByText(/pilot reviewer accounts use preloaded sample data/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Set Province' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Confirm Import/i })).not.toBeInTheDocument();
  });

  it.each(['PENDING', 'PILOT', 'ACTIVE', 'SUSPENDED'])(
    'hides sample data for %s customer organizations while preserving input workflows',
    async (status) => {
      localStorage.setItem(
        'currentUser',
        JSON.stringify({
          email: 'user@example.com',
          role: 'USER',
          accountType: 'CUSTOMER',
          status,
          organizationId: 'org-1',
        }),
      );

      render(
        <MemoryRouter>
          <UploadPage />
        </MemoryRouter>,
      );

      expect(await screen.findByRole('tab', { name: /Upload Documents/i })).toBeInTheDocument();
      expect(screen.getByRole('tab', { name: /Import Spreadsheet/i })).toBeInTheDocument();
      expect(screen.getByRole('tab', { name: /Manual Entry/i })).toBeInTheDocument();
      expect(screen.queryByText(/Read-only access:/i)).not.toBeInTheDocument();
      expect(screen.queryByText(/pilot reviewer accounts use preloaded sample data/i)).not.toBeInTheDocument();
      expect(screen.queryByText(/Try sample data/i)).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /Load Sample Data/i })).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Set Province' })).not.toBeInTheDocument();
    },
  );

  it('fails closed when customer organization lifecycle state is unknown', async () => {
    localStorage.setItem(
      'currentUser',
      JSON.stringify({
        email: 'user@example.com',
        role: 'USER',
        accountType: 'CUSTOMER',
        organizationId: 'org-1',
      }),
    );

    render(
      <MemoryRouter>
        <UploadPage />
      </MemoryRouter>,
    );

    expect(await screen.findByRole('tab', { name: /Upload Documents/i })).toBeInTheDocument();
    expect(screen.queryByText(/Try sample data/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Load sample documents and extracted rows for demo purposes/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Load Sample Data/i })).not.toBeInTheDocument();
  });

  it('clears Review Data sources when demo data reset is broadcast', async () => {
    vi.mocked(getDocuments).mockResolvedValue({
      items: [
        {
          id: 'doc-reset',
          fileName: 'stale-import.xlsx',
          fileUrl: '',
          type: 'SPREADSHEET',
          status: 'IMPORTED',
          fileSize: 100,
          createdAt: '2026-07-20T00:00:00.000Z',
          updatedAt: '2026-07-20T00:00:00.000Z',
        },
      ],
      page: 1,
      pageSize: 20,
      total: 1,
      totalPages: 1,
    });

    render(
      <MemoryRouter>
        <UploadPage />
      </MemoryRouter>,
    );

    expect(await screen.findByText('stale-import.xlsx')).toBeInTheDocument();

    window.dispatchEvent(new Event('carbonlite:demo-data-reset'));

    expect(await screen.findByText('No data sources to review yet.')).toBeInTheDocument();
    expect(screen.getByText('Upload documents or import a spreadsheet to create reviewable activity data.')).toBeInTheDocument();
    expect(screen.queryByText('stale-import.xlsx')).not.toBeInTheDocument();
  });

  it('keeps Input data open after spreadsheet Save All and shows the spreadsheet source in Review Data', async () => {
    const savedSpreadsheetDocuments = {
      items: [
        {
          id: 'spreadsheet-source-1',
          fileName: 'carbonlite_needs_review_test.xlsx',
          fileUrl: 'spreadsheet-import://batch-1',
          type: 'SPREADSHEET',
          status: 'REVIEW_REQUIRED',
          fileSize: null,
          createdAt: '2026-09-28T16:00:00.000Z',
          updatedAt: '2026-09-28T16:00:00.000Z',
          sourceRowCount: 9,
          extractedRowCount: 9,
          importedRecordCount: 0,
        },
      ],
      page: 1,
      pageSize: 20,
      total: 1,
      totalPages: 1,
    };

    render(
      <MemoryRouter
        initialEntries={[
          { pathname: INPUT_DATA_ROUTE, state: { focusInputMethod: 'spreadsheet' } },
        ]}
      >
        <Routes>
          <Route
            path={INPUT_DATA_ROUTE}
            element={
              <>
                <LocationProbe />
                <UploadPage />
              </>
            }
          />
        </Routes>
      </MemoryRouter>,
    );

    expect(await screen.findByText('No data sources to review yet.')).toBeInTheDocument();

    vi.mocked(getDocuments).mockResolvedValue(savedSpreadsheetDocuments);

    await userEvent.click(screen.getByRole('button', { name: 'Mock spreadsheet save' }));

    expect(screen.getByTestId('location')).toHaveTextContent(INPUT_DATA_ROUTE);
    expect(await screen.findByRole('heading', { level: 2, name: 'Review Data' })).toBeInTheDocument();
    expect(await screen.findByText('carbonlite_needs_review_test.xlsx')).toBeInTheDocument();
    expect(screen.getByText('Spreadsheet import')).toBeInTheDocument();
    expect(screen.getByText('Needs Review')).toBeInTheDocument();
    expect(screen.getByText('9')).toBeInTheDocument();
    expect(await screen.findByRole('heading', { level: 2, name: 'Draft Records Review' })).toBeInTheDocument();
    expect(screen.getByText(/Calculated: 2 · Tracked metrics: 1 · Requires review: 6 · .*Selected for import: 3/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Confirm Import' })).toBeEnabled();
    expect(screen.getByText('Spreadsheet rows saved for review. 3 records ready to import; 6 source rows remain in Input Review.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Clear All' }));
    expect(screen.getAllByLabelText(/Select preview row/).filter(checkbox => (checkbox as HTMLInputElement).checked)).toHaveLength(0);
    expect(screen.getByRole('button', { name: 'Confirm Import' })).toBeDisabled();
    await userEvent.click(screen.getByRole('button', { name: 'Select All' }));
    expect(screen.getAllByLabelText(/Select preview row/).filter(checkbox => (checkbox as HTMLInputElement).checked)).toHaveLength(3);
    expect(screen.getByRole('button', { name: 'Confirm Import' })).toBeEnabled();
    await userEvent.click(screen.getByRole('button', { name: 'Add Row' }));
    expect(screen.getByText('Extracted rows: 10')).toBeInTheDocument();
    const addedRow = screen.getByLabelText('Select preview row 10').closest('tr')!;
    expect(within(addedRow).getByRole('checkbox')).toBeDisabled();
    fireEvent.change(within(addedRow).getByPlaceholderText('Optional site or facility'), { target: { value: 'New facility' } });
    expect(within(addedRow).getByDisplayValue('New facility')).toBeInTheDocument();
    await userEvent.click(within(addedRow).getByRole('button', { name: 'Delete' }));
    expect(screen.getByText('Extracted rows: 9')).toBeInTheDocument();

  });

  it('uses the current Save All source document id when duplicate filenames exist', async () => {
    vi.mocked(getDocuments)
      .mockResolvedValueOnce({
        items: [],
        page: 1,
        pageSize: 20,
        total: 0,
        totalPages: 1,
      })
      .mockResolvedValueOnce({
        items: [
          {
            id: 'old-spreadsheet-source',
            fileName: 'carbonlite_needs_review_test.xlsx',
            fileUrl: 'spreadsheet-import://old-batch',
            type: 'SPREADSHEET',
            status: 'REVIEW_REQUIRED',
            fileSize: null,
            createdAt: '2026-09-28T16:00:00.000Z',
            updatedAt: '2026-09-28T16:00:00.000Z',
            sourceRowCount: 9,
            extractedRowCount: 9,
            importedRecordCount: 0,
          },
          {
            id: 'spreadsheet-source-1',
            fileName: 'carbonlite_needs_review_test.xlsx',
            fileUrl: 'spreadsheet-import://new-batch',
            type: 'SPREADSHEET',
            status: 'REVIEW_REQUIRED',
            fileSize: null,
            createdAt: '2026-09-30T21:05:31.289Z',
            updatedAt: '2026-09-30T21:05:31.289Z',
            sourceRowCount: 9,
            extractedRowCount: 9,
            importedRecordCount: 0,
          },
        ],
        page: 1,
        pageSize: 20,
        total: 2,
        totalPages: 1,
      });
    vi.mocked(getDocumentExtraction).mockResolvedValue({
      documentId: 'spreadsheet-source-1',
      status: 'REVIEW_REQUIRED',
      parsedActivities: Array.from({ length: 6 }, (_, index) => ({
        activityType: 'Electricity',
        recordDate: '2026-03-04',
        quantity: 42,
        unit: 'kWh',
        country: 'Canada',
        province: '',
        sourceReference: `REVIEW-${index + 1}`,
        matchingStatus: 'NEEDS_REVIEW',
        reportTreatment: 'REQUIRES_REVIEW',
        scope: 'SCOPE_2',
        calculationStatus: 'NEEDS_REVIEW',
        calculationMessage: 'Needs review',
        status: 'NEEDS_REVIEW',
        sourceRow: [4, 5, 6, 7, 9, 10][index],
      })) as any,
      sourceRowCount: 9,
      extractedRowCount: 9,
      possibleMissingRows: false,
      warning: null,
    });
    vi.mocked(confirmDocumentImport).mockResolvedValue({
      count: 3,
      createdIds: ['created-electricity', 'created-gas', 'created-water'],
      createdRecordKeys: [
        'spreadsheet-source-1::sheet::Activity Data::row::2',
        'spreadsheet-source-1::sheet::Activity Data::row::3',
        'spreadsheet-source-1::sheet::Activity Data::row::8',
      ],
      importBatchId: 'document-spreadsheet-source-1',
      alreadyImported: false,
    });

    render(
      <MemoryRouter
        initialEntries={[
          { pathname: INPUT_DATA_ROUTE, state: { focusInputMethod: 'spreadsheet' } },
        ]}
      >
        <Routes>
          <Route path={INPUT_DATA_ROUTE} element={<UploadPage />} />
          <Route
            path={DATA_RECORDS_ROUTE}
            element={
              <>
                <div>Data records route</div>
                <LocationStateProbe />
              </>
            }
          />
        </Routes>
      </MemoryRouter>,
    );

    await userEvent.click(await screen.findByRole('button', { name: 'Mock spreadsheet save' }));

    expect(await screen.findByText(/Save All documentId: spreadsheet-source-1/i)).toBeInTheDocument();
    expect(await screen.findByRole('heading', { level: 2, name: 'Draft Records Review' })).toBeInTheDocument();
    expect(getDocumentExtraction).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole('button', { name: 'Confirm Import' }));

    await waitFor(() => {
      expect(confirmDocumentImport).toHaveBeenCalledTimes(1);
    });
    expect(confirmDocumentImport).toHaveBeenCalledWith(
      'spreadsheet-source-1',
      expect.any(Array),
      'document-spreadsheet-source-1',
    );
    expect(await screen.findByText('Data records route')).toBeInTheDocument();
    expect(screen.getByTestId('location-state')).toHaveTextContent(
      JSON.stringify({
        flashMessage:
          'Imported 3 activity record(s). 6 rows were left in draft because they require review. Generated emissions metrics.',
        sourceDocumentIds: ['spreadsheet-source-1'],
        inputReviewDocumentId: 'spreadsheet-source-1',
        inputReviewPath: '/input-data?documentId=spreadsheet-source-1&view=review',
        importedActivityIds: ['created-electricity', 'created-gas', 'created-water'],
        importedCount: 3,
        trackedMetricCount: 1,
        rowsLeftForReview: 6,
      }),
    );
  }, 15000);

  it('redirects the old Input Review URL to the Input data review section', async () => {
    render(
      <MemoryRouter initialEntries={[INPUT_REVIEW_ROUTE]}>
        <Routes>
          <Route path={INPUT_REVIEW_ROUTE} element={<Navigate to={`${INPUT_DATA_ROUTE}?section=review`} replace />} />
          <Route
            path={INPUT_DATA_ROUTE}
            element={
              <>
                <LocationProbe />
                <UploadPage />
              </>
            }
          />
        </Routes>
      </MemoryRouter>,
    );

    expect(await screen.findByRole('heading', { level: 1, name: 'Input data' })).toBeInTheDocument();
    expect(screen.getByTestId('location')).toHaveTextContent(`${INPUT_DATA_ROUTE}?section=review`);
    expect(screen.getByRole('heading', { level: 2, name: 'Review Data' })).toBeInTheDocument();
  });

  it('renders saved activity success destinations as semantic links', async () => {
    render(
      <MemoryRouter
        initialEntries={[
          {
            pathname: INPUT_DATA_ROUTE,
            state: {
              flashMessage:
                'Activity data saved. Review saved records in Data records, Calculation results, or Reports.',
            },
          },
        ]}
      >
        <Routes>
          <Route path={INPUT_DATA_ROUTE} element={<UploadPage />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(await screen.findByText(/Activity data saved/i)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Data records' })).toHaveAttribute('href', DATA_RECORDS_ROUTE);
    expect(screen.getByRole('link', { name: 'Calculation results' })).toHaveAttribute('href', CALCULATION_REVIEW_ROUTE);
    expect(screen.getByRole('link', { name: 'Reports' })).toHaveAttribute('href', REPORTS_ROUTE);
  });

  it('offers calculation results after import without a direct report shortcut', async () => {
    function renderPostImportBanner() {
      return render(
        <MemoryRouter
          initialEntries={[
            {
              pathname: INPUT_DATA_ROUTE,
              state: {
                flashMessage: 'Imported activity records. Generated emissions metrics.',
              },
            },
          ]}
        >
          <Routes>
            <Route
              path={INPUT_DATA_ROUTE}
              element={
                <>
                  <LocationProbe />
                  <UploadPage />
                </>
              }
            />
            <Route path={CALCULATION_REVIEW_ROUTE} element={<LocationProbe />} />
            <Route path={REPORTS_ROUTE} element={<LocationProbe />} />
          </Routes>
        </MemoryRouter>,
      );
    }

    renderPostImportBanner();
    const calculationReviewButton = (await screen.findAllByRole('button', { name: 'View calculation results' }))
      .find((button) => button.classList.contains('input-data-post-import-action'))!;
    expect(calculationReviewButton).toHaveClass('cursor-pointer');
    expect(screen.queryByRole('button', { name: 'View Reports' })).not.toBeInTheDocument();
    await userEvent.click(calculationReviewButton);
    expect(screen.getByTestId('location')).toHaveTextContent(CALCULATION_REVIEW_ROUTE);
  });

  it('renders the Input Review row action menu in a fixed portal', async () => {
    const windowOpenSpy = vi.spyOn(window, 'open').mockReturnValue(null);
    vi.mocked(getDocuments).mockResolvedValue({
      items: [
        {
          id: 'demo-activity-csv',
          fileName: 'pilot-import.xlsx',
          fileUrl: '/demo/sample-activity-data.csv',
          type: 'SPREADSHEET',
          status: 'IMPORTED',
          fileSize: 100,
          createdAt: '2026-07-20T00:00:00.000Z',
          updatedAt: '2026-07-20T00:00:00.000Z',
          importedRecordCount: 10,
        },
      ],
      page: 1,
      pageSize: 20,
      total: 1,
      totalPages: 1,
    });

    render(
      <MemoryRouter>
        <UploadPage />
      </MemoryRouter>,
    );

    Object.defineProperty(window, 'innerWidth', {
      configurable: true,
      value: 1024,
    });
    Object.defineProperty(window, 'innerHeight', {
      configurable: true,
      value: 768,
    });

    const menuButton = await screen.findByRole('button', {
      name: /Open document actions for pilot-import.xlsx/i,
    });
    Object.defineProperty(menuButton, 'getBoundingClientRect', {
      configurable: true,
      value: () => ({
        x: 760,
        y: 120,
        top: 120,
        right: 794,
        bottom: 154,
        left: 760,
        width: 34,
        height: 34,
        toJSON: () => {},
      }),
    });

    await userEvent.click(menuButton);

    const menu = screen.getByRole('menu', {
      name: /More actions for pilot-import.xlsx/i,
    });
    expect(menu).toBeInTheDocument();
    expect(menu).toHaveStyle({
      position: 'fixed',
      top: '160px',
      right: '230px',
      zIndex: '1000',
    });
    expect(within(menu).queryByRole('menuitem', { name: 'View' })).not.toBeInTheDocument();
    expect(within(menu).getByRole('menuitem', { name: 'View details' })).toBeInTheDocument();
    expect(within(menu).getByRole('menuitem', { name: 'Download source file' })).toBeInTheDocument();
    expect(within(menu).getByRole('separator')).toBeInTheDocument();
    expect(within(menu).getByRole('menuitem', { name: 'Delete source document' })).toBeInTheDocument();

    await userEvent.click(within(menu).getByRole('menuitem', { name: 'View details' }));

    expect(await screen.findByRole('dialog', { name: /Document details/i })).toBeInTheDocument();
    expect(screen.getByText('Metadata for pilot-import.xlsx')).toBeInTheDocument();
    expect(screen.getByText('Imported record count')).toBeInTheDocument();
    expect(screen.getByText('10')).toBeInTheDocument();
    expect(windowOpenSpy).not.toHaveBeenCalled();

    await userEvent.keyboard('{Escape}');
    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: /Document details/i })).not.toBeInTheDocument();
    });

    await userEvent.click(menuButton);
    await userEvent.click(
      within(screen.getByRole('menu', { name: /More actions for pilot-import.xlsx/i }))
        .getByRole('menuitem', { name: 'Download source file' }),
    );

    expect(windowOpenSpy).toHaveBeenCalledWith(
      '/demo/sample-activity-data.csv',
      '_blank',
      'noopener,noreferrer',
    );

    await userEvent.keyboard('{Escape}');

    await waitFor(() => {
      expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    });
  });

  it.each(['same trigger', 'outside pointer', 'Escape', 'focus outside', 'scroll'] as const)(
    'keeps menu refs and parent close behavior for %s',
    async (dismissal) => {
      vi.mocked(getDocuments).mockResolvedValue({
        items: [{
          ...failedDocument, id: 'menu-source', fileName: 'menu-source.pdf',
          status: 'IMPORTED', importedRecordCount: 3,
        }],
        page: 1, pageSize: 20, total: 1, totalPages: 1,
      });
      render(<MemoryRouter><UploadPage /></MemoryRouter>);
      const trigger = await screen.findByRole('button', { name: 'Open document actions for menu-source.pdf' });
      expect(trigger).toHaveAttribute('aria-haspopup', 'menu');
      expect(trigger).toHaveAttribute('aria-expanded', 'false');
      await userEvent.click(trigger);
      expect(trigger).toHaveAttribute('aria-expanded', 'true');
      const menu = screen.getByRole('menu', { name: 'More actions for menu-source.pdf' });
      expect(menu.parentElement).toBe(document.body);
      // The parent's ref must recognize both the trigger and portal as inside.
      fireEvent.pointerDown(menu);
      fireEvent.focusIn(within(menu).getByRole('menuitem', { name: 'View details' }));
      expect(screen.getByRole('menu')).toBe(menu);
      if (dismissal === 'same trigger') await userEvent.click(trigger);
      if (dismissal === 'outside pointer') fireEvent.pointerDown(document.body);
      if (dismissal === 'Escape') await userEvent.keyboard('{Escape}');
      if (dismissal === 'focus outside') screen.getByRole('heading', { name: 'Input data' }).focus();
      if (dismissal === 'scroll') fireEvent.scroll(window);
      await waitFor(() => expect(screen.queryByRole('menu')).not.toBeInTheDocument());
      expect(trigger).toHaveAttribute('aria-expanded', 'false');
    },
  );

  it.each(['Close document details', 'Close', 'Escape'])(
    'keeps the parent details close behavior for %s',
    async (closeAction) => {
      vi.mocked(getDocuments).mockResolvedValue({
        items: [{ ...failedDocument, id: 'details-source', fileName: 'details.pdf', status: 'IMPORTED', importedRecordCount: 3 }],
        page: 1, pageSize: 20, total: 1, totalPages: 1,
      });
      render(<MemoryRouter><UploadPage /></MemoryRouter>);
      await userEvent.click(await screen.findByRole('button', { name: 'Open document actions for details.pdf' }));
      await userEvent.click(screen.getByRole('menuitem', { name: 'View details' }));
      const dialog = screen.getByRole('dialog', { name: 'Document details' });
      expect(within(dialog).getAllByRole('term').map(field => field.textContent)).toEqual([
        'File name', 'Type', 'Status', 'Created date', 'Source row count', 'Extracted row count', 'Imported record count',
      ]);
      expect(within(dialog).getByText('Imported record count').nextElementSibling).toHaveTextContent('3');
      expect(within(dialog).getByText('Status').nextElementSibling).toHaveTextContent('Imported');
      expect(within(dialog).getByText('Source row count').nextElementSibling).toHaveTextContent('-');
      if (closeAction === 'Escape') await userEvent.keyboard('{Escape}');
      else await userEvent.click(within(dialog).getByRole('button', { name: closeAction, exact: true }));
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    },
  );

  it('keeps the View Imported Records navigation and document scope in UploadPage', async () => {
    vi.mocked(getDocuments).mockResolvedValue({
      items: [{ ...failedDocument, id: 'records-source', fileName: 'records.pdf', status: 'IMPORTED', importedRecordCount: 3 }],
      page: 1, pageSize: 20, total: 1, totalPages: 1,
    });
    render(<MemoryRouter><UploadPage /><LocationStateProbe /></MemoryRouter>);
    await userEvent.click(await screen.findByRole('button', { name: 'View Imported Records' }));
    expect(screen.getByTestId('location')).toHaveTextContent('/activity-records?documentId=records-source');
    expect(JSON.parse(screen.getByTestId('location-state').textContent!)).toEqual({
      sourceDocumentId: 'records-source', sourceDocumentName: 'records.pdf',
    });
  });

  it('keeps delete pending state and does not add Escape dismissal', async () => {
    let finishDelete!: (result: Awaited<ReturnType<typeof deleteDocument>>) => void;
    vi.mocked(deleteDocument).mockReturnValueOnce(new Promise(resolve => { finishDelete = resolve; }));
    vi.mocked(getDocuments).mockResolvedValue({
      items: [{ ...failedDocument, id: 'pending-delete', fileName: 'pending.pdf', status: 'IMPORTED', importedRecordCount: 3 }],
      page: 1, pageSize: 20, total: 1, totalPages: 1,
    });
    render(<MemoryRouter><UploadPage /></MemoryRouter>);
    await userEvent.click(await screen.findByRole('button', { name: 'Open document actions for pending.pdf' }));
    await userEvent.click(screen.getByRole('menuitem', { name: 'Delete source document' }));
    await userEvent.keyboard('{Escape}');
    expect(screen.getByRole('dialog', { name: 'Delete source document?' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Delete source document', exact: true }));
    expect(deleteDocument).toHaveBeenCalledWith('pending-delete');
    expect(screen.getByRole('button', { name: 'Deleting...' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeDisabled();
    await userEvent.keyboard('{Escape}');
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    finishDelete({ deletedDocument: true, deletedActivityRecords: 0 });
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(await screen.findByText('No data sources to review yet.')).toBeInTheDocument();
    expect(createActivityData).not.toHaveBeenCalled();
  });

  it('deletes an unimported source document after confirmation', async () => {
    vi.mocked(getDocuments).mockResolvedValue({
      items: [
        {
          id: 'doc-ready-delete',
          fileName: 'ready-invoice.pdf',
          fileUrl: '',
          type: 'PDF',
          status: 'REVIEW_REQUIRED',
          fileSize: 100,
          createdAt: '2026-07-20T00:00:00.000Z',
          updatedAt: '2026-07-20T00:00:00.000Z',
        },
      ],
      page: 1,
      pageSize: 20,
      total: 1,
      totalPages: 1,
    });

    render(
      <MemoryRouter>
        <UploadPage />
      </MemoryRouter>,
    );

    await userEvent.click(
      await screen.findByRole('button', { name: /Open document actions for ready-invoice.pdf/i }),
    );
    await userEvent.click(
      within(screen.getByRole('menu', { name: /More actions for ready-invoice.pdf/i }))
        .getByRole('menuitem', { name: 'Delete source document' }),
    );

    expect(await screen.findByRole('dialog', { name: /Delete source document/i })).toBeInTheDocument();
    expect(screen.getByText('This will remove the uploaded file and its extracted review rows.')).toBeInTheDocument();
    expect(screen.getByText('This action cannot be undone.')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: /^Delete$/i }));

    await waitFor(() => {
      expect(deleteDocument).toHaveBeenCalledWith('doc-ready-delete');
    });
    expect(await screen.findByText('No data sources to review yet.')).toBeInTheDocument();
    expect(
      screen.getByText('Upload documents or import a spreadsheet to create reviewable activity data.'),
    ).toBeInTheDocument();
    expect(screen.queryByText('Source document deleted.')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'View calculation results' })).toBeDisabled();
    expect(screen.queryByRole('button', { name: 'View Reports' })).not.toBeInTheDocument();
    expect(screen.queryByText('ready-invoice.pdf')).not.toBeInTheDocument();
  });

  it('warns that imported activity records remain when deleting an imported source document', async () => {
    vi.mocked(deleteDocument).mockResolvedValueOnce({
      deletedDocument: true,
      deletedActivityRecords: 0,
    });
    vi.mocked(getDocuments).mockResolvedValue({
      items: [
        {
          id: 'doc-imported-delete',
          fileName: 'imported-source.xlsx',
          fileUrl: '',
          type: 'SPREADSHEET',
          status: 'IMPORTED',
          fileSize: 100,
          createdAt: '2026-07-20T00:00:00.000Z',
          updatedAt: '2026-07-20T00:00:00.000Z',
          importedAt: '2026-07-20T01:00:00.000Z',
          importedRecordCount: 4,
        },
      ],
      page: 1,
      pageSize: 20,
      total: 1,
      totalPages: 1,
    });
    localStorage.setItem(
      'currentUser',
      JSON.stringify({
        email: 'user@example.com',
        role: 'USER',
        accountType: 'CUSTOMER',
        organizationId: 'org-1',
      }),
    );

    render(
      <MemoryRouter>
        <UploadPage />
      </MemoryRouter>,
    );

    await userEvent.click(
      await screen.findByRole('button', { name: /Open document actions for imported-source.xlsx/i }),
    );
    await userEvent.click(
      within(screen.getByRole('menu', { name: /More actions for imported-source.xlsx/i }))
        .getByRole('menuitem', { name: 'Delete source document' }),
    );

    expect(await screen.findByRole('dialog', { name: /Delete source document/i })).toBeInTheDocument();
    expect(screen.getByText('This source document has already been imported.')).toBeInTheDocument();
    expect(
      screen.getByText(
        'Deleting/removing the source document from Review Data will NOT delete the imported Activity Records.',
      ),
    ).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: /^Delete source document$/i }));

    await waitFor(() => {
      expect(deleteDocument).toHaveBeenCalledWith('doc-imported-delete');
    });
    expect(await screen.findByText('No data sources to review yet.')).toBeInTheDocument();
    expect(
      screen.getByText('Upload documents or import a spreadsheet to create reviewable activity data.'),
    ).toBeInTheDocument();
    expect(
      screen.queryByText('Source document removed from Review Data. Imported records were kept.'),
    ).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'View calculation results' })).toBeDisabled();
    expect(screen.queryByRole('button', { name: 'View Reports' })).not.toBeInTheDocument();
    expect(screen.queryByText('imported-source.xlsx')).not.toBeInTheDocument();
    expect(deleteDocument).toHaveBeenCalledTimes(1);
  });

  it('renders normal Review Data workflow again after deleting the last source and uploading another document', async () => {
    const initialDocument = {
      id: 'doc-imported-delete',
      fileName: 'imported-source.xlsx',
      fileUrl: '',
      type: 'SPREADSHEET',
      status: 'IMPORTED',
      fileSize: 100,
      createdAt: '2026-07-20T00:00:00.000Z',
      updatedAt: '2026-07-20T00:00:00.000Z',
      importedAt: '2026-07-20T01:00:00.000Z',
      importedRecordCount: 4,
    };
    const uploadedDocument = {
      id: 'new-upload-doc',
      fileName: 'new-invoice.pdf',
      fileUrl: '',
      type: 'PDF',
      status: 'UPLOADED',
      fileSize: 100,
      createdAt: '2026-07-21T00:00:00.000Z',
      updatedAt: '2026-07-21T00:00:00.000Z',
    };
    vi.mocked(getDocuments)
      .mockResolvedValueOnce({
        items: [initialDocument],
        page: 1,
        pageSize: 20,
        total: 1,
        totalPages: 1,
      } as any)
      .mockResolvedValue({
        items: [uploadedDocument],
        page: 1,
        pageSize: 20,
        total: 1,
        totalPages: 1,
      } as any);
    vi.mocked(uploadDocument).mockResolvedValue(uploadedDocument as any);
    vi.mocked(extractDocument).mockResolvedValue({
      documentId: 'new-upload-doc',
      status: 'REVIEW_REQUIRED',
      parsedActivities: [
        {
          activityType: 'Electricity',
          recordDate: '2026-07-21',
          quantity: 100,
          unit: 'kWh',
          country: 'Canada',
          province: 'Alberta',
          sourceReference: 'NEW-ELEC-001',
          sourceRow: 2,
        },
      ],
      sourceRowCount: 1,
      extractedRowCount: 1,
      possibleMissingRows: false,
      warning: null,
    } as any);

    render(
      <MemoryRouter>
        <UploadPage />
      </MemoryRouter>,
    );

    await userEvent.click(
      await screen.findByRole('button', { name: /Open document actions for imported-source.xlsx/i }),
    );
    await userEvent.click(
      within(screen.getByRole('menu', { name: /More actions for imported-source.xlsx/i }))
        .getByRole('menuitem', { name: 'Delete source document' }),
    );
    await userEvent.click(await screen.findByRole('button', { name: /^Delete source document$/i }));

    expect(await screen.findByText('No data sources to review yet.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'View calculation results' })).toBeDisabled();
    expect(screen.queryByRole('button', { name: 'View Reports' })).not.toBeInTheDocument();

    const fileInput = document.getElementById('document-upload-input') as HTMLInputElement;
    await userEvent.upload(
      fileInput,
      new File(['new invoice bytes'], 'new-invoice.pdf', { type: 'application/pdf' }),
    );
    expect(screen.getByRole('button', { name: 'Extract data' })).toBeEnabled();
    await userEvent.click(screen.getByRole('button', { name: 'Extract data' }));

    expect(await screen.findByText('new-invoice.pdf')).toBeInTheDocument();
    expect(await screen.findByText('Draft Records Review')).toBeInTheDocument();
    expect(screen.getByDisplayValue('NEW-ELEC-001')).toBeInTheDocument();
    expect(
      screen.queryByText('Source document removed from Review Data. Imported records were kept.'),
    ).not.toBeInTheDocument();
  });

  it('keeps the document when source delete confirmation is cancelled', async () => {
    vi.mocked(getDocuments).mockResolvedValue({
      items: [
        {
          id: 'doc-cancel-delete',
          fileName: 'cancel-delete.pdf',
          fileUrl: '',
          type: 'PDF',
          status: 'UPLOADED',
          fileSize: 100,
          createdAt: '2026-07-20T00:00:00.000Z',
          updatedAt: '2026-07-20T00:00:00.000Z',
        },
      ],
      page: 1,
      pageSize: 20,
      total: 1,
      totalPages: 1,
    });

    render(
      <MemoryRouter>
        <UploadPage />
      </MemoryRouter>,
    );

    await userEvent.click(
      await screen.findByRole('button', { name: /Open document actions for cancel-delete.pdf/i }),
    );
    await userEvent.click(
      within(screen.getByRole('menu', { name: /More actions for cancel-delete.pdf/i }))
        .getByRole('menuitem', { name: 'Delete source document' }),
    );
    await userEvent.click(await screen.findByRole('button', { name: /^Cancel$/i }));

    expect(deleteDocument).not.toHaveBeenCalled();
    expect(screen.getByText('cancel-delete.pdf')).toBeInTheDocument();
  });

  it('hides Delete source document from viewer accounts', async () => {
    localStorage.setItem(
      'currentUser',
      JSON.stringify({
        email: 'viewer@example.com',
        role: 'VIEWER',
        accountType: 'CUSTOMER',
        organizationId: 'org-1',
      }),
    );
    vi.mocked(getDocuments).mockResolvedValue({
      items: [
        {
          id: 'doc-viewer',
          fileName: 'viewer-document.pdf',
          fileUrl: '',
          type: 'PDF',
          status: 'UPLOADED',
          fileSize: 100,
          createdAt: '2026-07-20T00:00:00.000Z',
          updatedAt: '2026-07-20T00:00:00.000Z',
        },
      ],
      page: 1,
      pageSize: 20,
      total: 1,
      totalPages: 1,
    });

    render(
      <MemoryRouter>
        <UploadPage />
      </MemoryRouter>,
    );

    await screen.findByText('viewer-document.pdf');
    const menuButton = screen.queryByRole('button', {
      name: /Open document actions for viewer-document.pdf/i,
    });

    if (menuButton) {
      await userEvent.click(menuButton);
      expect(screen.queryByRole('menuitem', { name: 'Delete source document' })).not.toBeInTheDocument();
    } else {
      expect(screen.queryByRole('button', { name: 'Delete source document' })).not.toBeInTheDocument();
    }
  });

  it('keeps the document visible and shows an error when source delete fails', async () => {
    vi.mocked(deleteDocument).mockRejectedValue(new Error('delete failed'));
    vi.mocked(getDocuments).mockResolvedValue({
      items: [
        {
          id: 'doc-delete-fails',
          fileName: 'delete-fails.pdf',
          fileUrl: '',
          type: 'PDF',
          status: 'UPLOADED',
          fileSize: 100,
          createdAt: '2026-07-20T00:00:00.000Z',
          updatedAt: '2026-07-20T00:00:00.000Z',
        },
      ],
      page: 1,
      pageSize: 20,
      total: 1,
      totalPages: 1,
    });

    render(
      <MemoryRouter>
        <UploadPage />
      </MemoryRouter>,
    );

    await userEvent.click(
      await screen.findByRole('button', { name: /Open document actions for delete-fails.pdf/i }),
    );
    await userEvent.click(
      within(screen.getByRole('menu', { name: /More actions for delete-fails.pdf/i }))
        .getByRole('menuitem', { name: 'Delete source document' }),
    );
    await userEvent.click(await screen.findByRole('button', { name: /^Delete$/i }));

    expect(await screen.findByText('Unable to delete source document. Please try again.')).toBeInTheDocument();
    expect(screen.getAllByText('delete-fails.pdf').length).toBeGreaterThan(0);
  });

  it('selects imported subsets regardless of document status and skips empty files in select-all', async () => {
    vi.mocked(getDocuments).mockResolvedValue({
      items: [
        { id: 'doc-ready', fileName: 'ready-upload.xlsx', status: 'REVIEW_REQUIRED', importedRecordCount: 0 },
        { id: 'doc-partial', fileName: 'partial-upload.xlsx', status: 'REVIEW_REQUIRED', importedRecordCount: 3 },
        { id: 'doc-imported', fileName: 'imported-upload.xlsx', status: 'IMPORTED', importedRecordCount: 5 },
      ].map((doc) => ({ ...doc, fileUrl: '', type: 'SPREADSHEET', fileSize: 100, createdAt: '2026-07-20T00:00:00.000Z', updatedAt: '2026-07-20T00:00:00.000Z' })),
      page: 1, pageSize: 20, total: 3, totalPages: 1,
    });
    render(<MemoryRouter><UploadPage /><LocationStateProbe /></MemoryRouter>);
    expect(await screen.findByText('ready-upload.xlsx')).toBeInTheDocument();
    const empty = screen.getByLabelText('Select document ready-upload.xlsx');
    const partial = screen.getByLabelText('Select document partial-upload.xlsx');
    const imported = screen.getByLabelText('Select document imported-upload.xlsx');
    expect(empty).toBeDisabled();
    expect(empty).toHaveAccessibleDescription('No imported records are available for calculation results yet.');
    expect(partial).toBeEnabled();
    expect(imported).toBeEnabled();
    expect(within(partial.closest('tr')!).getByText('Needs Review')).toBeInTheDocument();
    expect(within(partial.closest('tr')!).getByRole('button', { name: 'Review Rows' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'View calculation results' })).toBeDisabled();
    expect(screen.getByText('Select one or more files with imported records.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Generate Report' })).not.toBeInTheDocument();
    await userEvent.click(partial);
    expect(screen.getByRole('button', { name: 'View calculation results' })).toBeEnabled();
    await userEvent.click(screen.getByLabelText('Select visible documents'));
    expect(empty).not.toBeChecked();
    expect(partial).toBeChecked();
    expect(imported).toBeChecked();
    await userEvent.click(screen.getByRole('button', { name: 'View calculation results' }));
    expect(screen.getByTestId('location')).toHaveTextContent('/metrics-summary');
    expect(JSON.parse(screen.getByTestId('location-state').textContent!)).toEqual({ reportScope: 'selectedDocuments', selectedDocumentIds: ['doc-partial', 'doc-imported'] });
  });

  it('keeps document selection through expanding and collapsing the Review Data list', async () => {
    vi.mocked(getDocuments).mockResolvedValue({
      items: Array.from({ length: 4 }, (_, index) => ({
        id: `scope-${index}`, fileName: `scope-${index}.xlsx`, fileUrl: '', type: 'SPREADSHEET',
        status: 'IMPORTED', importedRecordCount: 3, fileSize: 100,
        createdAt: '2026-07-20T00:00:00.000Z', updatedAt: '2026-07-20T00:00:00.000Z',
      })),
      page: 1, pageSize: 20, total: 4, totalPages: 1,
    });
    render(<MemoryRouter><UploadPage /><LocationStateProbe /></MemoryRouter>);
    await screen.findByText('scope-0.xlsx');
    expect(screen.queryByText('scope-3.xlsx')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Expand document list (4)' }));
    await userEvent.click(screen.getByLabelText('Select document scope-3.xlsx'));
    await userEvent.click(screen.getByRole('button', { name: 'Collapse document list' }));
    expect(screen.queryByText('scope-3.xlsx')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'View calculation results' })).toBeEnabled();
    await userEvent.click(screen.getByRole('button', { name: 'Expand document list (4)' }));
    expect(screen.getByLabelText('Select document scope-3.xlsx')).toBeChecked();
    await userEvent.click(screen.getByRole('button', { name: 'View calculation results' }));
    expect(screen.getByTestId('location')).toHaveTextContent('/metrics-summary');
    expect(JSON.parse(screen.getByTestId('location-state').textContent!)).toEqual({
      reportScope: 'selectedDocuments', selectedDocumentIds: ['scope-3'],
    });
  });

  it('opens Manual Entry when route state requests manual input focus', async () => {
    render(
      <MemoryRouter
        initialEntries={[
          {
            pathname: '/input-data',
            state: { focusInputMethod: 'manual' },
          },
        ]}
      >
        <UploadPage />
      </MemoryRouter>,
    );

    expect(await screen.findByRole('heading', { name: /^Manual Entry$/i })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /Manual Entry/i })).toHaveAttribute('aria-selected', 'true');
    expect(screen.queryByRole('heading', { name: /^Upload Documents$/i })).not.toBeInTheDocument();
    const manualContainer = screen.getByRole('heading', { name: /^Manual Entry$/i }).parentElement!;
    expect(manualContainer).toHaveAttribute('tabindex', '-1');
    expect(manualContainer).toHaveFocus();
    expect(manualContainer.scrollIntoView).toHaveBeenCalledWith({ behavior: 'smooth', block: 'start' });
    expect(screen.getByRole('heading', { name: 'Review Data', level: 2 })).toBeInTheDocument();
  });

  it('keeps manual save feedback and metrics invalidation in UploadPage', async () => {
    render(
      <MemoryRouter initialEntries={[{ pathname: INPUT_DATA_ROUTE, state: { focusInputMethod: 'manual' } }]}>
        <LocationProbe />
        <UploadPage />
      </MemoryRouter>,
    );

    await userEvent.click(await screen.findByRole('button', { name: 'Mock manual save' }));

    expect(sessionStorage.getItem('carbonliteMetricsStale')).toBe('true');
    expect(screen.getByTestId('location')).toHaveTextContent(INPUT_DATA_ROUTE);
    expect(screen.getByText(/Activity data saved\. Review saved records in/)).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Review Data', level: 2 })).toBeInTheDocument();
  });

  it('keeps upload, spreadsheet import, and manual entry mode content distinct', async () => {
    render(
      <MemoryRouter>
        <UploadPage />
      </MemoryRouter>,
    );

    expect(await screen.findByRole('heading', { name: /^Upload Documents$/i })).toBeInTheDocument();
    expect(screen.getByText(/Supported documents: PDF, JPG, JPEG, PNG/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Download CSV template/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Add activity record/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('combobox', { name: /Document Type/i })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Extract data' })).toBeDisabled();

    await userEvent.click(screen.getByRole('tab', { name: /Import Spreadsheet/i }));
    expect(screen.getByRole('heading', { name: /^Import Spreadsheet$/i })).toBeInTheDocument();
    expect(
      screen.getAllByText(/Import structured activity data from CSV or Excel using your existing spreadsheet or a CarbonLite template/i)
        .length,
    ).toBeGreaterThan(0);
    expect(screen.getByRole('button', { name: /Download CSV template/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Download Excel template/i })).toBeInTheDocument();
    expect(screen.getByText('No spreadsheet rows yet.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Add activity record/i })).not.toBeInTheDocument();
    expect(screen.queryByText(/Drop files here or choose files/i)).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('tab', { name: /Manual Entry/i }));
    expect(screen.getByRole('heading', { name: /^Manual Entry$/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Add activity record/i })).toBeInTheDocument();
    expect(screen.getByText('No manual activity rows yet.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Download CSV template/i })).not.toBeInTheDocument();
    expect(screen.queryByText(/Supported documents: PDF, JPG, JPEG, PNG/i)).not.toBeInTheDocument();
  });

  it('downloads the paid-pilot CSV and XLSX templates from the Import Spreadsheet tab', async () => {
    const createObjectURL = vi.fn(() => 'blob:activity-template');
    const revokeObjectURL = vi.fn();
    Object.defineProperty(URL, 'createObjectURL', { configurable: true, value: createObjectURL });
    Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, value: revokeObjectURL });
    const linkClick = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function click() {
      expect(this.download).toMatch(/^carbonlite-activity-data-template\.(?:csv|xlsx)$/);
    });

    render(
      <MemoryRouter>
        <UploadPage />
      </MemoryRouter>,
    );
    await userEvent.click(await screen.findByRole('tab', { name: /Import Spreadsheet/i }));
    await userEvent.click(screen.getByRole('button', { name: /Download CSV template/i }));
    await userEvent.click(screen.getByRole('button', { name: /Download Excel template/i }));

    expect(createObjectURL).toHaveBeenCalledTimes(2);
    expect(createObjectURL.mock.calls[0][0]).toBeInstanceOf(Blob);
    expect(createObjectURL.mock.calls[0][0]).toHaveProperty('type', 'text/csv');
    expect(createObjectURL.mock.calls[1][0]).toHaveProperty(
      'type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    expect(linkClick).toHaveBeenCalledTimes(2);
    expect(revokeObjectURL).toHaveBeenNthCalledWith(1, 'blob:activity-template');
    expect(revokeObjectURL).toHaveBeenNthCalledWith(2, 'blob:activity-template');
  });

  it('keeps sample data visible and functional for an explicit DEMO organization', async () => {
    localStorage.setItem(
      'currentUser',
      JSON.stringify({
        email: 'internal@example.com',
        role: 'ADMIN',
        accountType: 'INTERNAL_TEST',
        status: 'DEMO',
        organizationId: 'internal-org',
      }),
    );

    render(
      <MemoryRouter>
        <UploadPage />
      </MemoryRouter>,
    );

    expect(await screen.findByText('Try sample data')).toBeInTheDocument();
    expect(screen.getByText('Load sample documents and extracted rows for demo purposes.')).toBeInTheDocument();

    await userEvent.click(
      screen.getByRole('button', { name: /load sample data/i }),
    );

    expect(
      screen.getByText(
        'Sample files loaded. You can review, import, edit, and generate reports like a real workflow.',
      ),
    ).toBeInTheDocument();
    expect(screen.getByText('Prairie Logistics - diesel fuel invoice.pdf')).toBeInTheDocument();
    expect(screen.getByText('NorthGrid utility bill - March 2026.pdf')).toBeInTheDocument();
    expect(screen.queryByText(/Demo Mode/i)).not.toBeInTheDocument();
    expect(localStorage.getItem('carbonliteDemoMode')).toBeNull();
  });

  it('keeps document upload focused on documents instead of sample JSON imports', async () => {
    render(
      <MemoryRouter>
        <UploadPage />
      </MemoryRouter>,
    );

    expect(await screen.findByRole('heading', { name: /^Upload Documents$/i })).toBeInTheDocument();
    expect(screen.getAllByText(/Upload utility bills, fuel invoices, hotel receipts, and other source documents/i).length).toBeGreaterThan(0);
    expect(screen.getByText(/Supported documents: PDF, JPG, JPEG, PNG/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Use Sample JSON/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Use Sample CSV/i })).not.toBeInTheDocument();
    expect(screen.queryByText(/CSV, XLSX/i)).not.toBeInTheDocument();
  });

  it('keeps FortisBC comparison chart values out of current draft activities', async () => {
    const fortisbcDocument = {
      id: 'fortisbc-doc',
      fileName: 'PD_064532180789.pdf',
      fileUrl: '',
      type: 'PDF',
      status: 'UPLOADED',
      fileSize: 100,
      createdAt: '2026-09-24T00:00:00.000Z',
      updatedAt: '2026-09-24T00:00:00.000Z',
    } as any;
    vi.mocked(uploadDocument).mockResolvedValueOnce(fortisbcDocument);
    vi.mocked(getDocuments).mockResolvedValue({
      items: [fortisbcDocument],
      page: 1,
      pageSize: 1,
      total: 1,
      totalPages: 1,
    });
    vi.mocked(extractDocument).mockResolvedValueOnce({
      documentId: 'fortisbc-doc',
      status: 'REVIEW_REQUIRED',
      parsedActivities: [
        {
          activityType: 'Natural Gas',
          recordDate: '2026-09-24',
          endDate: '2026-09-24',
          quantity: 2.1,
          unit: 'GJ',
          periodRole: 'CURRENT',
          country: 'Canada',
          province: 'British Columbia',
          sourceReference: 'Gas charges: Aug 25 - Sep 24, 2026',
          sourceTextSnippet: 'Current bill gas charges. Delivery (2.1 GJ x rate).',
          sourcePage: 2,
        },
        {
          activityType: 'Natural Gas',
          recordDate: '2026-09-24',
          endDate: '2026-09-24',
          quantity: 2.2,
          unit: 'GJ',
          periodRole: 'PRIOR_YEAR',
          country: 'Canada',
          province: 'British Columbia',
          sourceReference: null,
          sourceTextSnippet: null,
          sourcePage: 1,
        },
        {
          activityType: 'Natural Gas',
          recordDate: '2026-09-24',
          endDate: '2026-09-24',
          quantity: 0.7,
          unit: 'GJ',
          periodRole: 'PREVIOUS_PERIOD',
          country: 'Canada',
          province: 'British Columbia',
          sourceReference: null,
          sourceTextSnippet: null,
          sourcePage: 1,
        },
        {
          activityType: 'Natural Gas',
          recordDate: '2026-09-24',
          endDate: '2026-09-24',
          quantity: 2.1,
          unit: 'GJ',
          periodRole: 'CURRENT',
          country: 'Canada',
          province: 'British Columbia',
          sourceReference: 'Current meter readings',
          sourceTextSnippet: 'Current meter readings support this bill usage of 2.1 GJ.',
          sourcePage: 2,
        },
      ],
      sourceRowCount: 4,
      extractedRowCount: 4,
      possibleMissingRows: false,
      warning: null,
    });

    render(
      <MemoryRouter>
        <UploadPage />
      </MemoryRouter>,
    );

    expect(await screen.findByRole('heading', { name: /^Upload Documents$/i })).toBeInTheDocument();
    const fileInput = document.getElementById('document-upload-input') as HTMLInputElement;
    await userEvent.upload(
      fileInput,
      new File(['fortisbc bill'], 'PD_064532180789.pdf', { type: 'application/pdf' }),
    );
    await waitFor(() => expect(screen.getByRole('button', { name: 'Extract data' })).toBeEnabled());
    await userEvent.click(screen.getByRole('button', { name: 'Extract data' }));

    await waitFor(() => expect(extractDocument).toHaveBeenCalledWith('fortisbc-doc'));
    expect(await screen.findByText('Draft Records Review')).toBeInTheDocument();
    expect(screen.getAllByDisplayValue('Natural Gas')).toHaveLength(1);
    expect(screen.getByDisplayValue('2.1')).toBeInTheDocument();
    expect(screen.getByDisplayValue('GJ')).toBeInTheDocument();
    expect(screen.getByDisplayValue('2026-09-24')).toBeInTheDocument();
    expect(screen.getByDisplayValue('British Columbia')).toBeInTheDocument();
    expect(screen.queryByDisplayValue('2.2')).not.toBeInTheDocument();
    expect(screen.queryByDisplayValue('0.7')).not.toBeInTheDocument();
    const unitMismatchLabels = screen.getAllByText('Unit needs correction');
    expect(unitMismatchLabels.length).toBeGreaterThan(0);
    expect(unitMismatchLabels.some((label) => Boolean(label.getAttribute('title')))).toBe(true);
  });

  it('keeps distinct current Natural Gas billing periods as separate draft activities', async () => {
    const currentDocument = {
      id: 'multi-period-gas-doc',
      fileName: 'gas-current-periods.pdf',
      fileUrl: '',
      type: 'PDF',
      status: 'UPLOADED',
      fileSize: 100,
      createdAt: '2026-09-24T00:00:00.000Z',
      updatedAt: '2026-09-24T00:00:00.000Z',
    } as any;
    vi.mocked(uploadDocument).mockResolvedValueOnce(currentDocument);
    vi.mocked(getDocuments).mockResolvedValue({
      items: [currentDocument],
      page: 1,
      pageSize: 1,
      total: 1,
      totalPages: 1,
    });
    vi.mocked(extractDocument).mockResolvedValueOnce({
      documentId: 'multi-period-gas-doc',
      status: 'REVIEW_REQUIRED',
      parsedActivities: [
        {
          activityType: 'Natural Gas',
          recordDate: '2026-08-24',
          endDate: '2026-08-24',
          quantity: 1.8,
          unit: 'GJ',
          periodRole: 'CURRENT',
          country: 'Canada',
          province: 'British Columbia',
          sourceReference: 'Gas charges: Jul 25 - Aug 24, 2026',
          sourceTextSnippet: 'Current bill gas charges. Delivery (1.8 GJ x rate).',
          sourcePage: 2,
        },
        {
          activityType: 'Natural Gas',
          recordDate: '2026-09-24',
          endDate: '2026-09-24',
          quantity: 2.1,
          unit: 'GJ',
          periodRole: 'CURRENT',
          country: 'Canada',
          province: 'British Columbia',
          sourceReference: 'Gas charges: Aug 25 - Sep 24, 2026',
          sourceTextSnippet: 'Current bill gas charges. Delivery (2.1 GJ x rate).',
          sourcePage: 3,
        },
      ],
      sourceRowCount: 2,
      extractedRowCount: 2,
      possibleMissingRows: false,
      warning: null,
    });

    render(
      <MemoryRouter>
        <UploadPage />
      </MemoryRouter>,
    );

    expect(await screen.findByRole('heading', { name: /^Upload Documents$/i })).toBeInTheDocument();
    const fileInput = document.getElementById('document-upload-input') as HTMLInputElement;
    await userEvent.upload(
      fileInput,
      new File(['gas bills'], 'gas-current-periods.pdf', { type: 'application/pdf' }),
    );
    await waitFor(() => expect(screen.getByRole('button', { name: 'Extract data' })).toBeEnabled());
    await userEvent.click(screen.getByRole('button', { name: 'Extract data' }));

    expect(await screen.findByText('Draft Records Review')).toBeInTheDocument();
    expect(screen.getAllByDisplayValue('Natural Gas')).toHaveLength(2);
    expect(screen.getByDisplayValue('1.8')).toBeInTheDocument();
    expect(screen.getByDisplayValue('2.1')).toBeInTheDocument();
    expect(screen.getByDisplayValue('2026-08-24')).toBeInTheDocument();
    expect(screen.getByDisplayValue('2026-09-24')).toBeInTheDocument();
  });

  it('blocks duplicate document uploads without offering a separate copy import', async () => {
    vi.mocked(uploadDocument).mockRejectedValue(
      new DuplicateDocumentError({
        id: 'existing-doc',
        fileName: 'carbonlite_needs_review_test.xlsx',
        createdAt: '2026-05-30T10:00:00.000Z',
      }),
    );

    render(
      <MemoryRouter>
        <UploadPage />
      </MemoryRouter>,
    );

    expect(await screen.findByRole('heading', { name: /^Upload Documents$/i })).toBeInTheDocument();
    const fileInput = document.getElementById('document-upload-input') as HTMLInputElement;
    await userEvent.upload(
      fileInput,
      new File(['same invoice bytes'], 'renamed-copy.pdf', {
        type: 'application/pdf',
      }),
    );
    expect(screen.getByRole('button', { name: 'Extract data' })).toBeEnabled();
    await userEvent.click(screen.getByRole('button', { name: 'Extract data' }));

    expect(
      await screen.findByText(
        'carbonlite_needs_review_test.xlsx was already uploaded on 2026-05-30. Duplicate upload blocked.',
      ),
    ).toBeInTheDocument();
    expect(uploadDocument).toHaveBeenCalledTimes(1);
    expect(uploadDocument).toHaveBeenCalledWith(expect.objectContaining({ type: 'PDF' }));
    expect(getDocumentExtraction).not.toHaveBeenCalled();
    expect(screen.queryByText(/Keep separate copy/i)).not.toBeInTheDocument();
  });

  it('shows loading state while retry extraction is running', async () => {
    let resolveExtract!: (value: any) => void;
    vi.mocked(getDocuments).mockResolvedValue({
      items: [failedDocument],
      page: 1,
      pageSize: 1,
      total: 1,
      totalPages: 1,
    });
    vi.mocked(extractDocument).mockReturnValue(
      new Promise((resolve) => {
        resolveExtract = resolve;
      }) as any,
    );

    render(
      <MemoryRouter>
        <UploadPage />
      </MemoryRouter>,
    );

    const retryButton = await screen.findByRole('button', { name: /Retry Extract/i });
    await waitFor(() => expect(retryButton).toBeEnabled());
    await userEvent.click(retryButton);

    expect(screen.getByRole('button', { name: /Extracting/i })).toBeDisabled();

    resolveExtract({
      documentId: 'doc-1',
      status: 'PROCESSED',
      parsedActivities: [
        {
          activityType: 'DIESEL',
          recordDate: '2026-05-01',
          quantity: 100,
          unit: 'L',
          sourceReference: 'failed-invoice.pdf',
        },
      ],
      sourceRowCount: 1,
      extractedRowCount: 1,
      possibleMissingRows: 0,
      warning: null,
    });

    expect(
      await screen.findByText(/Extraction completed. Review the preview below/i),
    ).toBeInTheDocument();
  });

  it('normalizes JSON preview rows and marks electricity records without province for review', async () => {
    vi.mocked(getDocuments).mockResolvedValue({
      items: [
        {
          ...failedDocument,
          id: 'json-doc',
          fileName: 'activity-records.json',
          type: 'SPREADSHEET',
        },
      ],
      page: 1,
      pageSize: 1,
      total: 1,
      totalPages: 1,
    });
    vi.mocked(extractDocument).mockResolvedValue({
      documentId: 'json-doc',
      status: 'REVIEW_REQUIRED',
      parsedActivities: [
        {
          activityType: 'electricity',
          amount: '12500',
          unit: 'kWh',
          country: 'CAN',
          province: '',
          startDate: '2026-01-01',
          endDate: '2026-01-31',
          facilityName: 'Calgary Main Office',
          serviceLocation: 'Calgary, AB',
          notes: 'Optional note',
        },
        {
          activityType: 'Natural Gas',
          amount: '100',
          unit: 'm3',
          country: 'canada',
          province: 'AB',
          date: '2026-02-01',
        },
      ],
      sourceRowCount: 2,
      extractedRowCount: 2,
      possibleMissingRows: 0,
      warning: null,
    });

    render(
      <MemoryRouter>
        <UploadPage />
      </MemoryRouter>,
    );

    const retryButton = await screen.findByRole('button', { name: /Retry Extract/i });
    await waitFor(() => expect(retryButton).toBeEnabled());
    await userEvent.click(retryButton);

    expect((await screen.findAllByText('Province needed')).length).toBeGreaterThan(0);
    expect(screen.getByText('Scroll horizontally to view all columns →')).toBeInTheDocument();
    expect(screen.getByDisplayValue('Electricity')).toBeInTheDocument();
    expect(screen.getByDisplayValue('Natural Gas')).toBeInTheDocument();
    expect(screen.getAllByDisplayValue('Canada').length).toBeGreaterThanOrEqual(2);
    expect(screen.getByDisplayValue('Calgary Main Office')).toBeInTheDocument();
    expect(screen.getByText('Site / Facility')).toBeInTheDocument();
    expect(screen.getByText('2026-01-01 to 2026-01-31')).toBeInTheDocument();
    expect(screen.getByDisplayValue('Optional note')).toBeInTheDocument();
    expect(
      screen.queryByText(
        'Province needed: Electricity records require province before factor matching.',
      ),
    ).not.toBeInTheDocument();

    const electricityRow = screen.getByDisplayValue('Electricity').closest('tr');
    expect(electricityRow).toBeTruthy();
    expect(within(electricityRow!).getByRole('checkbox')).not.toBeChecked();
    expect(within(electricityRow!).getByRole('checkbox')).toBeDisabled();
    expect(within(electricityRow!).getByText('Province required')).toBeInTheDocument();
    expect(
      within(electricityRow!)
        .getAllByText('Province needed')
        .some(
          (element) =>
            element.getAttribute('title') ===
            'Electricity records require province before factor matching.',
        ),
    ).toBe(true);
    expect(within(electricityRow!).queryByText('-')).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: /Select All/i }));
    expect(within(electricityRow!).getByRole('checkbox')).not.toBeChecked();
  });

  it('moves misclassified facility values out of Source Reference into Site / Facility', async () => {
    vi.mocked(getDocuments).mockResolvedValue({
      items: [
        {
          ...failedDocument,
          id: 'facility-doc',
          fileName: 'carbonlite-site-facility-upload-test.xlsx',
          type: 'SPREADSHEET',
        },
      ],
      page: 1,
      pageSize: 1,
      total: 1,
      totalPages: 1,
    });
    vi.mocked(extractDocument).mockResolvedValue({
      documentId: 'facility-doc',
      status: 'REVIEW_REQUIRED',
      parsedActivities: [
        {
          activityType: 'Electricity',
          amount: 8000,
          unit: 'kWh',
          country: 'Canada',
          province: 'AB',
          startDate: '2026-07-20',
          sourceReference: 'Calgary Office',
        },
      ],
      sourceRowCount: 1,
      extractedRowCount: 1,
      possibleMissingRows: 0,
      warning: null,
    });

    render(
      <MemoryRouter>
        <UploadPage />
      </MemoryRouter>,
    );

    const retryButton = await screen.findByRole('button', { name: /Retry Extract/i });
    await waitFor(() => expect(retryButton).toBeEnabled());
    await userEvent.click(retryButton);

    const row = screen.getByDisplayValue('Calgary Office').closest('tr');
    expect(row).toBeTruthy();
    expect(screen.getByText('Site / Facility')).toBeInTheDocument();
    expect(within(row!).getByDisplayValue('Calgary Office')).toBeInTheDocument();
    expect(
      within(row!).getByDisplayValue('carbonlite-site-facility-upload-test.xlsx'),
    ).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Confirm Import' }));
    await waitFor(() => {
      expect(confirmDocumentImport).toHaveBeenCalledTimes(1);
    });

    const importedActivities = vi.mocked(confirmDocumentImport).mock.calls[0][1];
    expect(importedActivities[0]).toMatchObject({
      facility: 'Calgary Office',
      sourceReference: 'carbonlite-site-facility-upload-test.xlsx',
    });
    expect(importedActivities[0].facilityId).toBeUndefined();
  });

  it('enables customer admins to set province on missing-province draft rows', async () => {
    localStorage.setItem(
      'currentUser',
      JSON.stringify({
        email: 'admin@example.com',
        role: 'ADMIN',
        accountType: 'CUSTOMER',
        companyId: 'company-1',
      }),
    );
    vi.mocked(getDocuments).mockResolvedValue({
      items: [
        {
          ...failedDocument,
          id: 'province-doc',
          fileName: 'province-missing.xlsx',
          type: 'SPREADSHEET',
        },
      ],
      page: 1,
      pageSize: 1,
      total: 1,
      totalPages: 1,
    });
    vi.mocked(extractDocument).mockResolvedValue({
      documentId: 'province-doc',
      status: 'REVIEW_REQUIRED',
      parsedActivities: [
        {
          activityType: 'electricity',
          amount: '1000',
          unit: 'kWh',
          country: 'Canada',
          province: '',
          startDate: '2026-01-01',
        },
      ],
      sourceRowCount: 1,
      extractedRowCount: 1,
      possibleMissingRows: 0,
      warning: null,
    });

    render(
      <MemoryRouter>
        <UploadPage />
      </MemoryRouter>,
    );

    await userEvent.click(await screen.findByRole('button', { name: /Retry Extract/i }));

    const row = screen.getByDisplayValue('Electricity').closest('tr');
    expect(row).toBeTruthy();
    expect(within(row!).getByText('Province required')).toBeInTheDocument();

    const setProvinceButton = screen.getByRole('button', { name: 'Set Province' });
    expect(setProvinceButton).toBeDisabled();
    expect(setProvinceButton).toHaveAttribute('title', 'Select a province to apply.');

    await userEvent.selectOptions(screen.getByLabelText('Province'), 'Alberta');
    expect(setProvinceButton).toBeEnabled();

    await userEvent.click(setProvinceButton);

    expect(within(row!).getByDisplayValue('Alberta')).toBeInTheDocument();
    await waitFor(() => {
      expect(within(row!).queryByText('Province required')).not.toBeInTheDocument();
    });
    expect(within(row!).getByText('Calculated')).toBeInTheDocument();
    expect(within(row!).getByRole('checkbox')).toBeEnabled();
    expect(within(row!).getByRole('checkbox')).toBeChecked();
  });

  it('allows customer users to set province on draft rows and import ready rows', async () => {
    localStorage.setItem(
      'currentUser',
      JSON.stringify({
        email: 'user@example.com',
        role: 'USER',
        accountType: 'CUSTOMER',
        organizationId: 'org-1',
      }),
    );
    vi.mocked(getDocuments).mockResolvedValue({
      items: [
        {
          ...failedDocument,
          id: 'province-doc-user',
          fileName: 'province-missing-user.xlsx',
          type: 'SPREADSHEET',
          status: 'REVIEW_REQUIRED',
        },
      ],
      page: 1,
      pageSize: 1,
      total: 1,
      totalPages: 1,
    });
    vi.mocked(getDocumentExtraction).mockResolvedValue({
      documentId: 'province-doc-user',
      status: 'REVIEW_REQUIRED',
      parsedActivities: [
        {
          activityType: 'electricity',
          amount: '1000',
          unit: 'kWh',
          country: 'Canada',
          province: '',
          startDate: '2026-01-01',
        },
      ],
      sourceRowCount: 1,
      extractedRowCount: 1,
      possibleMissingRows: 0,
      warning: null,
    });

    render(
      <MemoryRouter>
        <UploadPage />
      </MemoryRouter>,
    );

    await userEvent.click(await screen.findByRole('button', { name: /Review Rows/i }));

    const row = screen.getByDisplayValue('Electricity').closest('tr');
    expect(row).toBeTruthy();

    const setProvinceButton = screen.getByRole('button', { name: 'Set Province' });
    expect(setProvinceButton).toBeDisabled();
    expect(setProvinceButton).toHaveAttribute('title', 'Select a province to apply.');

    await userEvent.selectOptions(screen.getByLabelText('Province'), 'Alberta');
    expect(setProvinceButton).toBeEnabled();

    await userEvent.click(setProvinceButton);

    expect(within(row!).getByDisplayValue('Alberta')).toBeInTheDocument();
    const confirmImportButton = screen.getByRole('button', { name: /Confirm Import/i });
    expect(confirmImportButton).toBeEnabled();

    await userEvent.click(confirmImportButton);

    await waitFor(() => {
      expect(confirmDocumentImport).toHaveBeenCalledTimes(1);
    });
    expect(vi.mocked(confirmDocumentImport).mock.calls[0][1]).toHaveLength(1);
  });

  it('keeps unsupported electricity provinces in JSON preview for factor validation', async () => {
    vi.mocked(getDocuments).mockResolvedValue({
      items: [
        {
          ...failedDocument,
          id: 'json-doc',
          fileName: 'activity-records.json',
          type: 'SPREADSHEET',
        },
      ],
      page: 1,
      pageSize: 1,
      total: 1,
      totalPages: 1,
    });
    vi.mocked(extractDocument).mockResolvedValue({
      documentId: 'json-doc',
      status: 'REVIEW_REQUIRED',
      parsedActivities: [
        {
          activityType: 'electricity',
          amount: '1000',
          unit: 'kWh',
          country: 'Canada',
          province: 'SK',
          startDate: '2026-01-01',
          notes: 'Unsupported pilot province should be factor-reviewed later.',
        },
      ],
      sourceRowCount: 1,
      extractedRowCount: 1,
      possibleMissingRows: 0,
      warning: null,
    });

    render(
      <MemoryRouter>
        <UploadPage />
      </MemoryRouter>,
    );

    await userEvent.click(await screen.findByRole('button', { name: /Retry Extract/i }));

    const row = screen.getByDisplayValue('Electricity').closest('tr');
    expect(row).toBeTruthy();
    expect(within(row!).getByDisplayValue('Saskatchewan')).toBeInTheDocument();
    expect(within(row!).getAllByText('No applicable factor').length).toBeGreaterThan(0);
    expect(within(row!).getByText('Not included in totals')).toBeInTheDocument();
    expect(
      within(row!)
        .getAllByText('No applicable factor')
        .some(
          (element) =>
            element.getAttribute('title') ===
            'Electricity factor not available for this province in the current pilot.',
        ),
    ).toBe(true);
    expect(within(row!).queryByText('Province needed')).not.toBeInTheDocument();
    expect(within(row!).queryByText('Province required')).not.toBeInTheDocument();
    expect(within(row!).getByRole('checkbox')).not.toBeChecked();
    expect(within(row!).getByRole('checkbox')).toBeDisabled();
  });

  it('keeps unsupported activity rows visible and not importable in the review table', async () => {
    vi.mocked(getDocuments).mockResolvedValue({
      items: [
        {
          ...failedDocument,
          id: 'custom-doc',
          fileName: 'custom-activity.csv',
          type: 'SPREADSHEET',
        },
      ],
      page: 1,
      pageSize: 1,
      total: 1,
      totalPages: 1,
    });
    vi.mocked(extractDocument).mockResolvedValue({
      documentId: 'custom-doc',
      status: 'REVIEW_REQUIRED',
      parsedActivities: [
        {
          activityType: 'CUSTOM',
          amount: '25',
          unit: 'widgets',
          country: 'Canada',
          province: '',
          startDate: '2026-07-25',
          dateEstimated: true,
          notes: 'Unsupported activity should remain readable during review.',
        },
      ],
      sourceRowCount: 1,
      extractedRowCount: 1,
      possibleMissingRows: 0,
      warning: null,
    });

    render(
      <MemoryRouter>
        <UploadPage />
      </MemoryRouter>,
    );

    const retryButton = await screen.findByRole('button', { name: /Retry Extract/i });
    await waitFor(() => expect(retryButton).toBeEnabled());
    await userEvent.click(retryButton);

    const unsupportedSelect = screen.getByDisplayValue('Custom (Unsupported)');
    const row = unsupportedSelect.closest('tr');
    expect(row).toBeTruthy();

    expect(within(row!).getAllByText(/Unsupported Activity/i).length).toBeGreaterThan(0);
    expect(within(row!).getAllByText(/Unsupported Activity Type/i).length).toBeGreaterThan(0);
    expect(within(row!).getByDisplayValue('Custom (Unsupported)')).toBeInTheDocument();
    expect(within(row!).getByDisplayValue('25')).toBeInTheDocument();
    expect(within(row!).getByDisplayValue('widgets')).toBeInTheDocument();
    expect(within(row!).getByDisplayValue('Canada')).toBeInTheDocument();
    expect(within(row!).getByDisplayValue('Unsupported activity should remain readable during review.')).toBeInTheDocument();
    expect(within(row!).getByText('Date estimated: 2026-07-25')).toBeInTheDocument();

    expect(within(row!).getByRole('checkbox')).not.toBeChecked();
    expect(within(row!).getByRole('checkbox')).toBeDisabled();
  });

  it('imports selected ready rows while leaving invalid draft rows for review', async () => {
    vi.mocked(getDocuments).mockResolvedValue({
      items: [
        {
          ...failedDocument,
          id: 'mixed-doc',
          fileName: 'mixed-activity-records.csv',
          type: 'SPREADSHEET',
        },
      ],
      page: 1,
      pageSize: 1,
      total: 1,
      totalPages: 1,
    });
    vi.mocked(extractDocument).mockResolvedValue({
      documentId: 'mixed-doc',
      status: 'REVIEW_REQUIRED',
      parsedActivities: [
        { activityType: 'Electricity', amount: 12500, unit: 'kWh', country: 'Canada', province: 'AB', startDate: '2026-07-20', site: 'Calgary Office' },
        { activityType: 'Electricity', amount: 100, unit: 'kWh', country: 'Canada', province: 'BC', startDate: '2026-07-20', location: 'Red Deer Yard' },
        { activityType: 'Electricity', amount: 1000, unit: 'kWh', country: 'Canada', province: 'ON', startDate: '2026-07-20' },
        { activityType: 'Natural Gas', amount: 1000, unit: 'm3', country: 'Canada', startDate: '2026-07-20' },
        { activityType: 'Gasoline', amount: 500, unit: 'liters', country: 'Canada', startDate: '2026-07-20' },
        { activityType: 'Diesel', amount: 100, unit: 'liters', country: 'Canada', startDate: '2026-07-20' },
        { activityType: 'Air Travel', amount: 5000, unit: 'km', country: 'Canada', startDate: '2026-07-20' },
        { activityType: 'Business Travel - Accommodation', amount: 10, unit: 'nights', country: 'Canada', startDate: '2026-07-20' },
        { activityType: 'Shipping', amount: 50, unit: 'kg', country: 'Canada', startDate: '2026-07-20', dateEstimated: true },
        { activityType: 'Water', amount: 100, unit: 'm3', country: 'Canada', startDate: '2026-07-20' },
        { activityType: 'CUSTOM', amount: 25, unit: 'widgets', country: 'Canada', startDate: '2026-07-20' },
        { activityType: 'Electricity', amount: 500, unit: 'kWh', country: 'Canada', province: '', startDate: '2026-07-20' },
        { activityType: 'Electricity', amount: 700, unit: 'kWh', country: 'Canada', province: 'SK', startDate: '2026-07-20' },
      ],
      sourceRowCount: 13,
      extractedRowCount: 13,
      possibleMissingRows: 0,
      warning: null,
    });

    render(
      <MemoryRouter>
        <UploadPage />
      </MemoryRouter>,
    );

    const retryButton = await screen.findByRole('button', { name: /Retry Extract/i });
    await waitFor(() => expect(retryButton).toBeEnabled());
    await userEvent.click(retryButton);

    expect(screen.getByText('Extracted rows: 13')).toBeInTheDocument();
    expect(screen.getByText(/File: mixed-activity-records\.csv/i)).toBeInTheDocument();
    expect(screen.getByText(/Source type: Spreadsheet import/i)).toBeInTheDocument();
    expect(screen.queryByText(/Document ID:/i)).not.toBeInTheDocument();
    expect(screen.getByDisplayValue('Calgary Office')).toBeInTheDocument();
    expect(screen.getByDisplayValue('Red Deer Yard')).toBeInTheDocument();
    expect(screen.getByText(/Calculated:/i)).toHaveTextContent(/Tracked metrics:/i);
    expect(screen.getByText(/Calculated:/i)).toHaveTextContent(/Requires review:/i);

    const checkboxes = screen.getAllByLabelText(/Select preview row/i) as HTMLInputElement[];
    const importableCheckboxes = checkboxes.filter((checkbox) => !checkbox.disabled);
    const reviewOnlyCheckboxes = checkboxes.filter((checkbox) => checkbox.disabled);
    expect(importableCheckboxes.length).toBeGreaterThan(0);
    expect(reviewOnlyCheckboxes.length).toBeGreaterThan(0);
    const selectedImportableCheckboxes = importableCheckboxes.filter(
      (checkbox) => checkbox.checked,
    );
    expect(selectedImportableCheckboxes.length).toBeGreaterThan(0);
    expect(reviewOnlyCheckboxes.every((checkbox) => !checkbox.checked)).toBe(true);

    const waterRow = checkboxes[9].closest('tr');
    expect(waterRow).toBeTruthy();
    expect(within(waterRow!).getAllByText('Tracked Metric')[0]).toBeInTheDocument();
    expect(within(waterRow!).getAllByText('Tracked Metric')).toHaveLength(2);
    expect(within(waterRow!).getByRole('checkbox')).toBeChecked();

    const confirmButton = screen.getByRole('button', { name: 'Confirm Import' });
    expect(confirmButton).toBeEnabled();

    await userEvent.click(screen.getByRole('button', { name: 'Confirm Import' }));

    await waitFor(() => {
      expect(confirmDocumentImport).toHaveBeenCalledTimes(1);
    });
    const importedActivities = vi.mocked(confirmDocumentImport).mock.calls[0][1];
    expect(importedActivities.length).toBe(selectedImportableCheckboxes.length);
    expect(importedActivities).toHaveLength(8);
    expect(importedActivities.map((activity) => activity.activityType)).toContain('WATER');
    expect(importedActivities).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ facility: 'Calgary Office' }),
        expect.objectContaining({ facility: 'Red Deer Yard' }),
      ]),
    );
    expect(importedActivities.map((activity) => activity.activityType)).not.toContain('CUSTOM');
    expect(importedActivities).not.toEqual(
      expect.arrayContaining([
        expect.objectContaining({ jurisdictionRegion: 'Saskatchewan' }),
      ]),
    );
    expect(
      await screen.findByText(/Imported 8 activity record\(s\).*5 rows were left in draft because they require review/i),
    ).toBeInTheDocument();
    expect(screen.getByText('Extracted rows: 5')).toBeInTheDocument();
    expect(screen.getByDisplayValue('Custom (Unsupported)')).toBeInTheDocument();
    expect(screen.getAllByText('Province needed').length).toBeGreaterThan(0);
    expect(screen.getAllByText('No applicable factor').length).toBeGreaterThan(0);
  });

  it('does not import Diesel 240 kg when the available Diesel factor expects liters', async () => {
    vi.mocked(getAllConversionFactors).mockResolvedValue([
      {
        id: 'factor-electricity-ab-2026',
        name: 'Electricity - Alberta - 2026',
        ...approvedFactorMetadata,
        type: 'EMISSION',
        activityType: 'ELECTRICITY',
        inputUnit: 'kWh',
        unit: 'kWh',
        factorValue: 0.53,
        resultUnit: 'kgCO2e',
        sourceYear: 2026,
        effectiveYear: 2026,
        jurisdictionCountry: 'Canada',
        jurisdictionRegion: 'Alberta',
        isDefault: true,
        isSystemDefault: true,
      },
      {
        id: 'factor-hotel-canada-2025',
        name: 'Business Travel - Accommodation - Canada - 2025',
        ...approvedFactorMetadata,
        type: 'EMISSION',
        activityType: 'HOTEL',
        inputUnit: 'nights',
        unit: 'nights',
        factorValue: 15,
        resultUnit: 'kgCO2e',
        sourceYear: 2025,
        effectiveYear: 2025,
        jurisdictionCountry: 'Canada',
        jurisdictionRegion: 'Canada',
        isDefault: true,
        isSystemDefault: true,
      },
      {
        id: 'factor-diesel-canada-2025',
        name: 'Diesel - Canada - 2025',
        ...approvedFactorMetadata,
        type: 'EMISSION',
        activityType: 'DIESEL',
        inputUnit: 'liters',
        unit: 'liters',
        factorValue: 2.68,
        resultUnit: 'kgCO2e',
        sourceYear: 2025,
        effectiveYear: 2025,
        jurisdictionCountry: 'Canada',
        jurisdictionRegion: 'Canada',
        isDefault: true,
        isSystemDefault: true,
      },
    ] as any);
    vi.mocked(getDocuments).mockResolvedValue({
      items: [
        {
          ...failedDocument,
          id: 'needs-review-doc',
          fileName: 'carbonlite_needs_review_test.xlsx',
          type: 'SPREADSHEET',
        },
      ],
      page: 1,
      pageSize: 1,
      total: 1,
      totalPages: 1,
    });
    vi.mocked(extractDocument).mockResolvedValue({
      documentId: 'needs-review-doc',
      status: 'REVIEW_REQUIRED',
      parsedActivities: [
        {
          activityType: 'Business Travel - Accommodation',
          recordDate: '2026-03-10',
          quantity: 4,
          unit: 'nights',
          country: 'Canada',
          province: 'Ontario',
          sourceRow: 2,
        },
        {
          activityType: 'Water',
          recordDate: '2026-03-07',
          quantity: 18,
          unit: 'm3',
          country: 'Canada',
          province: 'Alberta',
          matchingStatus: 'TRACKED_ONLY',
          reportTreatment: 'TRACKED_ONLY',
          scope: 'TRACKED_METRIC',
          calculationStatus: 'TRACKED_ONLY',
          calculationMessage: 'Water usage is tracked only and excluded from GHG emissions totals.',
          sourceRow: 3,
        },
        {
          activityType: 'Diesel',
          recordDate: '2026-03-06',
          quantity: 240,
          unit: 'kg',
          country: 'Canada',
          province: 'Alberta',
          sourceRow: 4,
        },
        {
          activityType: 'Electricity',
          recordDate: '2026-03-01',
          quantity: 980,
          unit: 'kWh',
          country: 'Canada',
          province: 'Alberta',
          matchingStatus: 'MISSING_FACTOR',
          reportTreatment: 'EXCLUDED',
          calculationStatus: 'MISSING_FACTOR',
          calculationMessage: 'Stale saved status from Save All.',
          sourceRow: 5,
        },
      ],
      sourceRowCount: 4,
      extractedRowCount: 4,
      possibleMissingRows: 0,
      warning: null,
    });

    render(
      <MemoryRouter>
        <UploadPage />
      </MemoryRouter>,
    );

    const retryButton = await screen.findByRole('button', { name: /Retry Extract/i });
    await waitFor(() => expect(retryButton).toBeEnabled());
    await userEvent.click(retryButton);

    expect(screen.getByDisplayValue('Diesel')).toBeInTheDocument();
    const dieselRowBeforeImport = screen.getByDisplayValue('Diesel').closest('tr');
    expect(dieselRowBeforeImport).toBeTruthy();
    expect(within(dieselRowBeforeImport!).getAllByText('Unit needs correction').length).toBeGreaterThan(0);
    expect(within(dieselRowBeforeImport!).queryByText('Ready')).not.toBeInTheDocument();
    expect(within(dieselRowBeforeImport!).getByRole('checkbox')).not.toBeChecked();

    await userEvent.click(screen.getByRole('button', { name: 'Confirm Import' }));

    await waitFor(() => {
      expect(confirmDocumentImport).toHaveBeenCalledTimes(1);
    });
    const importedActivities = vi.mocked(confirmDocumentImport).mock.calls[0][1];
    expect(importedActivities).toHaveLength(3);
    expect(importedActivities.map((activity) => activity.activityType).sort()).toEqual([
      'ELECTRICITY',
      'HOTEL',
      'WATER',
    ]);
    expect(importedActivities).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          activityType: 'ELECTRICITY',
          quantity: 980,
          unit: 'kWh',
          jurisdictionRegion: 'Alberta',
          matchingStatus: 'MATCHED',
          reportTreatment: 'INCLUDED',
          calculationStatus: 'CALCULATED',
          calculatedEmissionsKgCO2e: 519.4,
        }),
        expect.objectContaining({
          activityType: 'HOTEL',
          quantity: 4,
          unit: 'nights',
          matchingStatus: 'MATCHED',
          reportTreatment: 'INCLUDED',
          calculationStatus: 'CALCULATED',
          calculatedEmissionsKgCO2e: 60,
        }),
        expect.objectContaining({
          activityType: 'WATER',
          quantity: 18,
          unit: 'm3',
          matchingStatus: 'TRACKED_ONLY',
          reportTreatment: 'TRACKED_ONLY',
          calculationStatus: 'TRACKED_ONLY',
        }),
      ]),
    );
    expect(importedActivities).not.toEqual(
      expect.arrayContaining([
        expect.objectContaining({ activityType: 'DIESEL' }),
      ]),
    );
    expect(calculateMetrics).toHaveBeenCalledWith(['created-1', 'created-2', 'created-3']);
    expect((await screen.findAllByText('Unit needs correction')).length).toBeGreaterThan(0);
    const remainingDieselRow = screen.getByDisplayValue('Diesel').closest('tr');
    expect(remainingDieselRow).toBeTruthy();
    expect(within(remainingDieselRow!).getAllByText('Unit needs correction').length).toBeGreaterThan(0);
  }, 20000);

  it('imports newly ready rows from a previously partially imported document without duplicating existing rows', async () => {
    vi.mocked(getAllConversionFactors).mockResolvedValue([
      {
        id: 'factor-electricity-ab-2026',
        name: 'Electricity - Alberta - 2026',
        ...approvedFactorMetadata,
        type: 'EMISSION',
        activityType: 'ELECTRICITY',
        inputUnit: 'kWh',
        unit: 'kWh',
        factorValue: 0.53,
        resultUnit: 'kgCO2e',
        sourceYear: 2026,
        effectiveYear: 2026,
        jurisdictionCountry: 'Canada',
        jurisdictionRegion: 'Alberta',
        isDefault: true,
        isSystemDefault: true,
      },
    ] as any);
    vi.mocked(getDocuments).mockResolvedValue({
      items: [
        {
          ...failedDocument,
          id: 'partial-doc',
          fileName: 'partial-import.csv',
          type: 'SPREADSHEET',
        },
      ],
      page: 1,
      pageSize: 1,
      total: 1,
      totalPages: 1,
    });
    vi.mocked(extractDocument).mockResolvedValue({
      documentId: 'partial-doc',
      status: 'REVIEW_REQUIRED',
      parsedActivities: [
        { activityType: 'Electricity', amount: 100, unit: 'kWh', country: 'Canada', province: 'AB', startDate: '2026-07-01', sourceReference: 'EXISTING-ELEC-001', sourceRow: 2 },
        { activityType: 'Electricity', amount: 12500, unit: 'kWh', country: 'Canada', province: 'AB', startDate: '2026-07-20', sourceRow: 4 },
        { activityType: 'Electricity', amount: 500, unit: 'kWh', country: 'Canada', province: '', startDate: '2026-07-21', sourceReference: 'REVIEW-ELEC-005', sourceRow: 5 },
      ],
      sourceRowCount: 3,
      extractedRowCount: 3,
      possibleMissingRows: 0,
      warning: null,
    });
    vi.mocked(getDocumentExtraction).mockResolvedValue({
      documentId: 'partial-doc',
      status: 'REVIEW_REQUIRED',
      parsedActivities: [
        { activityType: 'Electricity', amount: 100, unit: 'kWh', country: 'Canada', province: 'AB', startDate: '2026-07-01', sourceReference: 'EXISTING-ELEC-001', sourceRow: 2 },
        { activityType: 'Electricity', amount: 12500, unit: 'kWh', country: 'Canada', province: 'AB', startDate: '2026-07-20', sourceRow: 4 },
        { activityType: 'Electricity', amount: 500, unit: 'kWh', country: 'Canada', province: '', startDate: '2026-07-21', sourceReference: 'REVIEW-ELEC-005', sourceRow: 5 },
      ],
      sourceRowCount: 3,
      extractedRowCount: 3,
      possibleMissingRows: 0,
      warning: null,
    });
    vi.mocked(confirmDocumentImport).mockRejectedValue(new DuplicateDocumentImportError());
    vi.mocked(getAllActivityData).mockResolvedValue([
      {
        id: 'existing-row-2',
        sourceDocumentId: 'partial-doc',
        sourceRow: 2,
        sourceReference: 'EXISTING-ELEC-001',
        activityType: 'ELECTRICITY',
        recordDate: '2026-07-01',
        quantity: 100,
        unit: 'kWh',
      },
    ] as any);
    vi.mocked(createActivityData).mockResolvedValue({
      id: 'created-row-4',
    } as any);

    render(
      <MemoryRouter>
        <UploadPage />
      </MemoryRouter>,
    );

    await userEvent.click(await screen.findByRole('button', { name: /Retry Extract/i }));
    await userEvent.click(screen.getByRole('button', { name: 'Confirm Import' }));

    await waitFor(() => {
      expect(confirmDocumentImport).toHaveBeenCalledTimes(1);
    });
    await waitFor(() => {
      expect(createActivityData).toHaveBeenCalledTimes(1);
    });

    expect(createActivityData).toHaveBeenCalledWith(
      expect.objectContaining({
        sourceDocumentId: 'partial-doc',
        sourceRow: 4,
        activityType: 'ELECTRICITY',
      }),
    );
    expect(calculateMetrics).toHaveBeenCalledWith(['created-row-4']);

    let importEventCall: Parameters<typeof trackActivityEvent> | undefined;
    await waitFor(() => {
      importEventCall = vi.mocked(trackActivityEvent).mock.calls.find(
        ([event]) => event.eventName === 'RECORDS_IMPORTED',
      ) as Parameters<typeof trackActivityEvent> | undefined;
      expect(importEventCall).toBeTruthy();
    });
    expect(importEventCall?.[0].metadata).toEqual(
      expect.objectContaining({
        totalRowsConsidered: 1,
        includedEmissionsCreated: 1,
        trackedMetricsCreated: 0,
        alreadyImportedSkipped: 0,
        needsReviewSkipped: 0,
        duplicateSkipped: 0,
        otherSkipped: 0,
        rowsNotImported: 0,
        recordsRequiringReview: 0,
      }),
    );
  }, 20000);

  it('auto-applies a default estimated date and imports the row without row-by-row suggestion', async () => {
    const uploadDate = failedDocument.createdAt.slice(0, 10);
    vi.mocked(getDocuments).mockResolvedValue({
      items: [
        {
          ...failedDocument,
          id: 'missing-date-doc',
          fileName: 'missing-date.csv',
          type: 'SPREADSHEET',
        },
      ],
      page: 1,
      pageSize: 1,
      total: 1,
      totalPages: 1,
    });
    vi.mocked(extractDocument).mockResolvedValue({
      documentId: 'missing-date-doc',
      status: 'REVIEW_REQUIRED',
      parsedActivities: [
        {
          activityType: 'Natural Gas',
          amount: 100,
          unit: 'm3',
          country: 'Canada',
          startDate: '/',
        },
      ],
      sourceRowCount: 1,
      extractedRowCount: 1,
      possibleMissingRows: 0,
      warning: null,
    });

    render(
      <MemoryRouter>
        <UploadPage />
      </MemoryRouter>,
    );

    await userEvent.click(await screen.findByRole('button', { name: /Retry Extract/i }));

    const row = screen.getByDisplayValue('Natural Gas').closest('tr');
    expect(row).toBeTruthy();
    expect(within(row!).getByDisplayValue(uploadDate)).toBeInTheDocument();
    expect(within(row!).getByText(`Date estimated: ${uploadDate}`)).toBeInTheDocument();
    expect(within(row!).queryByText(/Use Suggestion/i)).not.toBeInTheDocument();
    expect(within(row!).queryByText('Missing Date')).not.toBeInTheDocument();
    expect(within(row!).getByText('Calculated')).toBeInTheDocument();
    expect(within(row!).getByRole('checkbox')).toBeChecked();
    expect(screen.getByRole('button', { name: 'Confirm Import' })).toBeEnabled();

    await userEvent.click(screen.getByRole('button', { name: 'Confirm Import' }));

    await waitFor(() => {
      expect(confirmDocumentImport).toHaveBeenCalledTimes(1);
    });
    const importedActivities = vi.mocked(confirmDocumentImport).mock.calls[0][1];
    expect(importedActivities).toHaveLength(1);
    expect(importedActivities[0]).toMatchObject({
      activityType: 'NATURAL_GAS',
      recordDate: uploadDate,
      dateEstimated: true,
    });
  });

  it('stays on review rows when confirm returns zero new records', async () => {
    vi.mocked(getDocuments).mockResolvedValue({
      items: [
        {
          ...failedDocument,
          id: 'zero-import-doc',
          fileName: 'already-imported.csv',
          type: 'SPREADSHEET',
        },
      ],
      page: 1,
      pageSize: 1,
      total: 1,
      totalPages: 1,
    });
    vi.mocked(extractDocument).mockResolvedValue({
      documentId: 'zero-import-doc',
      status: 'REVIEW_REQUIRED',
      parsedActivities: [
        {
          activityType: 'Natural Gas',
          amount: 100,
          unit: 'm3',
          country: 'Canada',
          startDate: '2026-07-20',
        },
      ],
      sourceRowCount: 1,
      extractedRowCount: 1,
      possibleMissingRows: 0,
      warning: null,
    });
    vi.mocked(confirmDocumentImport).mockResolvedValueOnce({
      count: 0,
      createdIds: [],
      createdRecordKeys: [],
      importBatchId: 'document-zero-import-doc',
      alreadyImported: true,
    });

    render(
      <MemoryRouter initialEntries={['/input-data']}>
        <Routes>
          <Route
            path="/input-data"
            element={
              <>
                <LocationProbe />
                <UploadPage />
              </>
            }
          />
          <Route path={DATA_RECORDS_ROUTE} element={<div>Data records route</div>} />
        </Routes>
      </MemoryRouter>,
    );

    await userEvent.click(await screen.findByRole('button', { name: /Retry Extract/i }));
    await userEvent.click(screen.getByRole('button', { name: 'Confirm Import' }));

    await waitFor(() => {
      expect(confirmDocumentImport).toHaveBeenCalledTimes(1);
    });
    expect(await screen.findByText('No new records were imported.')).toBeInTheDocument();
    expect(screen.getByTestId('location')).toHaveTextContent('/input-data');
    expect(screen.queryByText('Data records route')).not.toBeInTheDocument();
  });

  it('stays on review rows when confirm fails', async () => {
    vi.mocked(getDocuments).mockResolvedValue({
      items: [
        {
          ...failedDocument,
          id: 'failed-confirm-doc',
          fileName: 'failed-confirm.csv',
          type: 'SPREADSHEET',
        },
      ],
      page: 1,
      pageSize: 1,
      total: 1,
      totalPages: 1,
    });
    vi.mocked(extractDocument).mockResolvedValue({
      documentId: 'failed-confirm-doc',
      status: 'REVIEW_REQUIRED',
      parsedActivities: [
        {
          activityType: 'Natural Gas',
          amount: 100,
          unit: 'm3',
          country: 'Canada',
          startDate: '2026-07-20',
        },
      ],
      sourceRowCount: 1,
      extractedRowCount: 1,
      possibleMissingRows: 0,
      warning: null,
    });
    vi.mocked(confirmDocumentImport).mockRejectedValueOnce(new Error('Confirm failed'));

    render(
      <MemoryRouter initialEntries={['/input-data']}>
        <Routes>
          <Route
            path="/input-data"
            element={
              <>
                <LocationProbe />
                <UploadPage />
              </>
            }
          />
          <Route path={DATA_RECORDS_ROUTE} element={<div>Data records route</div>} />
        </Routes>
      </MemoryRouter>,
    );

    await userEvent.click(await screen.findByRole('button', { name: /Retry Extract/i }));
    await userEvent.click(screen.getByRole('button', { name: 'Confirm Import' }));

    await waitFor(() => {
      expect(confirmDocumentImport).toHaveBeenCalledTimes(1);
    });
    expect(
      await screen.findByText('Import could not be completed. Please review the records and try again.'),
    ).toBeInTheDocument();
    expect(screen.getByTestId('location')).toHaveTextContent('/input-data');
    expect(screen.queryByText('Data records route')).not.toBeInTheDocument();
  });

  it('shows completion, clears draft review, and navigates to Data records after a full successful import', async () => {
    vi.mocked(getDocuments).mockResolvedValue({
      items: [
        {
          ...failedDocument,
          id: 'complete-import-doc',
          fileName: 'complete-import.csv',
          type: 'SPREADSHEET',
        },
      ],
      page: 1,
      pageSize: 1,
      total: 1,
      totalPages: 1,
    });
    vi.mocked(extractDocument).mockResolvedValue({
      documentId: 'complete-import-doc',
      status: 'REVIEW_REQUIRED',
      parsedActivities: [
        {
          activityType: 'Natural Gas',
          amount: 100,
          unit: 'm3',
          country: 'Canada',
          startDate: '2026-07-20',
        },
      ],
      sourceRowCount: 1,
      extractedRowCount: 1,
      possibleMissingRows: 0,
      warning: null,
    });

    render(
      <MemoryRouter initialEntries={['/input-data']}>
        <Routes>
          <Route path="/input-data" element={<UploadPage />} />
          <Route
            path={DATA_RECORDS_ROUTE}
            element={
              <>
                <div>Data records route</div>
                <LocationStateProbe />
              </>
            }
          />
        </Routes>
      </MemoryRouter>,
    );

    await userEvent.click(await screen.findByRole('button', { name: /Retry Extract/i }));

    expect(screen.getByText('Draft Records Review')).toBeInTheDocument();
    expect(screen.getByText('Extracted rows: 1')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Confirm Import' }));

    expect(confirmDocumentImport).toHaveBeenCalledTimes(1);
    expect(calculateMetrics).toHaveBeenCalledWith(['created-1']);

    await waitFor(() => {
      expect(screen.getByText('Data records route')).toBeInTheDocument();
    });
    expect(screen.getByTestId('location-state')).toHaveTextContent(
      JSON.stringify({
        flashMessage:
          'Import completed successfully. The selected records have been saved as Data records. 1 record imported. 0 records need attention. Opening Data records...',
        sourceDocumentIds: ['complete-import-doc'],
        inputReviewDocumentId: 'complete-import-doc',
        inputReviewPath: '/input-data?documentId=complete-import-doc&view=review',
        importedActivityIds: ['created-1'],
        importedCount: 1,
        trackedMetricCount: 0,
        rowsLeftForReview: 0,
      }),
    );
  });

  it('clears preview row selection when an edit makes the row invalid', async () => {
    vi.mocked(getDocuments).mockResolvedValue({
      items: [
        {
          ...failedDocument,
          id: 'json-doc',
          fileName: 'activity-records.json',
          type: 'SPREADSHEET',
        },
      ],
      page: 1,
      pageSize: 1,
      total: 1,
      totalPages: 1,
    });
    vi.mocked(extractDocument).mockResolvedValue({
      documentId: 'json-doc',
      status: 'PROCESSED',
      parsedActivities: [
        {
          activityType: 'Electricity',
          amount: 12500,
          unit: 'kWh',
          country: 'Canada',
          province: 'AB',
          startDate: '2026-01-01',
        },
      ],
      sourceRowCount: 1,
      extractedRowCount: 1,
      possibleMissingRows: 0,
      warning: null,
    });

    render(
      <MemoryRouter>
        <UploadPage />
      </MemoryRouter>,
    );

    await userEvent.click(await screen.findByRole('button', { name: /Retry Extract/i }));

    const row = screen.getByDisplayValue('Electricity').closest('tr');
    expect(row).toBeTruthy();
    expect(within(row!).getByRole('checkbox')).toBeChecked();
    expect(within(row!).getByText('Calculated')).toBeInTheDocument();

    await userEvent.clear(screen.getByDisplayValue('Alberta'));

    await waitFor(() => {
      expect(within(row!).getAllByText('Province needed').length).toBeGreaterThan(0);
    });
    expect(within(row!).getByText('Province required')).toBeInTheDocument();
    expect(
      within(row!)
        .getAllByText('Province needed')
        .some(
          (element) =>
            element.getAttribute('title') ===
            'Electricity records require province before factor matching.',
        ),
    ).toBe(true);
    expect(within(row!).getByRole('checkbox')).not.toBeChecked();
    expect(within(row!).getByRole('checkbox')).toBeDisabled();
  });

  it('shows a friendly error when retry extraction returns 500', async () => {
    vi.mocked(getDocuments).mockResolvedValue({
      items: [failedDocument],
      page: 1,
      pageSize: 1,
      total: 1,
      totalPages: 1,
    });
    vi.mocked(extractDocument).mockRejectedValue(
      new ApiError(
        500,
        'The document could not be processed. Please try again.',
        null,
        'EXTRACTION_FAILED',
        'Internal server error',
      ),
    );

    render(
      <MemoryRouter>
        <UploadPage />
      </MemoryRouter>,
    );

    await userEvent.click(await screen.findByRole('button', { name: /Retry Extract/i }));

    expect(extractDocument).toHaveBeenCalledWith('doc-1');
    expect(
      await screen.findByText('We could not extract data from this file. Please check the file format or try uploading it again.'),
    ).toBeInTheDocument();
    expect(await screen.findByText('Needs Attention')).toBeInTheDocument();
  });

  it('marks retry extraction as file missing when backend returns 404', async () => {
    vi.mocked(getDocuments).mockResolvedValue({
      items: [failedDocument],
      page: 1,
      pageSize: 1,
      total: 1,
      totalPages: 1,
    });
    vi.mocked(extractDocument).mockRejectedValue(
      new ApiError(
        404,
        'The original file is no longer available. Please upload it again.',
        null,
        'FILE_MISSING',
        'Uploaded file is no longer available. Please upload it again.',
      ),
    );

    render(
      <MemoryRouter>
        <UploadPage />
      </MemoryRouter>,
    );

    await userEvent.click(await screen.findByRole('button', { name: /Retry Extract/i }));

    expect(extractDocument).toHaveBeenCalledWith('doc-1');
    expect(
      await screen.findByText('This file is no longer available. Please upload it again.'),
    ).toBeInTheDocument();
    expect((await screen.findAllByText('Re-upload Required')).length).toBeGreaterThan(0);
    expect(screen.getByRole('button', { name: /Upload Again/i })).toBeEnabled();
    expect(screen.getByRole('button', { name: /^Delete source document$/i })).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /Open document actions for failed-invoice.pdf/i }),
    ).not.toBeInTheDocument();
  });

  it('keeps Upload Again in the document workflow even for a legacy spreadsheet source', async () => {
    vi.mocked(getDocuments).mockResolvedValue({
      items: [
        {
          ...failedDocument,
          id: 'spreadsheet-missing-doc',
          fileName: 'carbonlite_needs_review_test.xlsx',
          type: 'SPREADSHEET',
          status: 'FILE_MISSING',
        },
      ],
      page: 1,
      pageSize: 1,
      total: 1,
      totalPages: 1,
    });

    render(
      <MemoryRouter>
        <UploadPage />
      </MemoryRouter>,
    );

    await userEvent.click(await screen.findByRole('button', { name: /Upload Again/i }));

    const fileInput = document.getElementById('document-upload-input') as HTMLInputElement;
    await waitFor(() => expect(fileInput.accept).toContain('.pdf'));
    expect(fileInput.accept).toContain('.jpg');
    expect(fileInput.accept).not.toContain('.xlsx');

    fireEvent.change(fileInput, {
      target: { files: [new File(['workbook bytes'], 'carbonlite_needs_review_test.xlsx')] },
    });
    expect(
      await screen.findByText(
        'Spreadsheet files should be imported using Import spreadsheet. Rejected files: carbonlite_needs_review_test.xlsx.',
      ),
    ).toBeInTheDocument();
    expect(uploadDocument).not.toHaveBeenCalled();
  });

  it('accepts document files selected from Upload Again for a legacy spreadsheet source', async () => {
    vi.mocked(getDocuments).mockResolvedValue({
      items: [
        {
          ...failedDocument,
          id: 'spreadsheet-missing-doc',
          fileName: 'carbonlite_needs_review_test.xlsx',
          type: 'SPREADSHEET',
          status: 'FILE_MISSING',
        },
      ],
      page: 1,
      pageSize: 1,
      total: 1,
      totalPages: 1,
    });

    render(
      <MemoryRouter>
        <UploadPage />
      </MemoryRouter>,
    );

    await userEvent.click(await screen.findByRole('button', { name: /Upload Again/i }));

    const fileInput = document.getElementById('document-upload-input') as HTMLInputElement;
    fireEvent.change(fileInput, {
      target: {
        files: [new File(['pdf bytes'], 'wrong-replacement.pdf', { type: 'application/pdf' })],
      },
    });

    expect(await screen.findByText(/wrong-replacement\.pdf ·/i)).toBeInTheDocument();
    expect(uploadDocument).not.toHaveBeenCalled();
  });

  it('keeps document file types when Upload Again is clicked for a PDF source', async () => {
    vi.mocked(getDocuments).mockResolvedValue({
      items: [
        {
          ...failedDocument,
          status: 'FILE_MISSING',
        },
      ],
      page: 1,
      pageSize: 1,
      total: 1,
      totalPages: 1,
    });

    render(
      <MemoryRouter>
        <UploadPage />
      </MemoryRouter>,
    );

    await userEvent.click(await screen.findByRole('button', { name: /Upload Again/i }));

    const fileInput = document.getElementById('document-upload-input') as HTMLInputElement;
    await waitFor(() => expect(fileInput.accept).toContain('.pdf'));
    expect(fileInput.accept).toContain('.jpg');
    expect(fileInput.accept).toContain('.png');
    expect(fileInput.accept).not.toContain('.heic');
    expect(fileInput.accept).not.toContain('.xlsx');
  });

  it('shows a friendly error when saved extraction preview is missing', async () => {
    vi.mocked(getDocuments).mockResolvedValue({
      items: [
        {
          ...failedDocument,
          status: 'REVIEW_REQUIRED',
        },
      ],
      page: 1,
      pageSize: 1,
      total: 1,
      totalPages: 1,
    });
    vi.mocked(getDocumentExtraction).mockRejectedValue(
      new ApiError(
        404,
        'Preview data is no longer available. Please extract the document again.',
        null,
        'EXTRACTION_NOT_FOUND',
        'Cannot GET /api/document-extraction/doc-1',
      ),
    );

    render(
      <MemoryRouter>
        <UploadPage />
      </MemoryRouter>,
    );

    await userEvent.click(await screen.findByRole('button', { name: /Review Rows/i }));

    expect(getDocumentExtraction).toHaveBeenCalledWith('doc-1');
    expect(
      await screen.findByText('Preview data is no longer available. Please extract the document again.'),
    ).toBeInTheDocument();
    expect(screen.queryByText(/Cannot GET|API 404|document-extraction/i)).not.toBeInTheDocument();
  });

  it('keeps document available and shows no-data message when retry finds no rows', async () => {
    vi.mocked(getDocuments).mockResolvedValue({
      items: [failedDocument],
      page: 1,
      pageSize: 1,
      total: 1,
      totalPages: 1,
    });
    vi.mocked(extractDocument).mockResolvedValue({
      documentId: 'doc-1',
      status: 'NO_DATA_FOUND',
      parsedActivities: [],
      sourceRowCount: 0,
      extractedRowCount: 0,
      possibleMissingRows: 0,
      warning: null,
    });

    render(
      <MemoryRouter>
        <UploadPage />
      </MemoryRouter>,
    );

    await userEvent.click(await screen.findByRole('button', { name: /Retry Extract/i }));

    expect(extractDocument).toHaveBeenCalledWith('doc-1');
    expect(
      await screen.findByText('No emissions data detected. You can view the file or retry extraction.'),
    ).toBeInTheDocument();
    expect(await screen.findByText('Needs Attention')).toBeInTheDocument();
    expect(screen.getByText('failed-invoice.pdf')).toBeInTheDocument();
  });
});
