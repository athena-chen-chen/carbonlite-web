import { readFileSync } from 'node:fs';
import { LEGITIMATE_OFFICIAL_FACTOR } from '../test/legitimateFactorMetadata';
import { resolve, join } from 'node:path';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import * as XLSX from 'xlsx';
import { ExcelInputTable, normalizeSpreadsheetDate } from './ExcelInputTable';
import { AppDialogProvider } from './AppDialog';
import { ToastProvider } from './Toast';
import { createActivityData, updateActivityData } from '../services/activityData';
import { getAllConversionFactors } from '../services/conversionFactors';
import { getFacilities } from '../services/facilities';
import { saveSpreadsheetReviewRows } from '../services/spreadsheetReviewRows';
import { ACTIVITY_DATA_TEMPLATE_HEADERS } from '../pages/input-data/activityDataTemplate';

vi.mock('../services/activityData', () => ({
  createActivityData: vi.fn(),
  updateActivityData: vi.fn(),
}));

vi.mock('../services/spreadsheetReviewRows', () => ({
  saveSpreadsheetReviewRows: vi.fn(),
}));

vi.mock('../services/conversionFactors', () => ({
  getAllConversionFactors: vi.fn(),
}));

vi.mock('../services/facilities', () => ({
  getFacilities: vi.fn(),
}));

vi.mock('../services/auth', () => ({
  getCurrentUser: vi.fn(() => ({
    id: 'user-1',
    organizationId: 'org-1',
    allowDemoFactorsForCalculations: false,
  })),
  getOrganizationId: vi.fn(() => 'org-1'),
}));

vi.mock('../utils/permissions', () => ({
  canImportActivityRecords: vi.fn(() => true),
}));

describe('ExcelInputTable empty activity row UX', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getAllConversionFactors).mockResolvedValue([
        {
          id: 'factor-diesel',
          name: 'Diesel factor',
          type: 'EMISSION',
          activityType: 'DIESEL',
          inputUnit: 'liters',
          unit: 'liters',
          factorValue: 2.68,
          resultUnit: 'kgCO2e',
          ...LEGITIMATE_OFFICIAL_FACTOR,
          sourceYear: 2025,
          isSystemDefault: true,
          isDefault: true,
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
        {
          id: 'factor-electricity-ab-2025',
          name: 'Electricity - Alberta - 2025',
          type: 'EMISSION',
          activityType: 'ELECTRICITY',
          inputUnit: 'kWh',
          unit: 'kWh',
          factorValue: 0.53,
          resultUnit: 'kgCO2e/kWh',
          ...LEGITIMATE_OFFICIAL_FACTOR,
          sourceYear: 2025,
          jurisdictionCountry: 'Canada',
          jurisdictionRegion: 'Alberta',
          isSystemDefault: true,
          isDefault: true,
          verified: true,
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
        {
          id: 'factor-electricity-bc-2025',
          name: 'Electricity - British Columbia - 2025',
          type: 'EMISSION',
          activityType: 'ELECTRICITY',
          inputUnit: 'kWh',
          unit: 'kWh',
          factorValue: 0.02,
          resultUnit: 'kgCO2e/kWh',
          ...LEGITIMATE_OFFICIAL_FACTOR,
          sourceYear: 2025,
          jurisdictionCountry: 'Canada',
          jurisdictionRegion: 'British Columbia',
          isSystemDefault: true,
          isDefault: true,
          verified: true,
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
        {
          id: 'factor-electricity-on-2025',
          name: 'Electricity - Ontario - 2025',
          type: 'EMISSION',
          activityType: 'ELECTRICITY',
          inputUnit: 'kWh',
          unit: 'kWh',
          factorValue: 0.12,
          resultUnit: 'kgCO2e/kWh',
          ...LEGITIMATE_OFFICIAL_FACTOR,
          sourceYear: 2025,
          jurisdictionCountry: 'Canada',
          jurisdictionRegion: 'Ontario',
          isSystemDefault: true,
          isDefault: true,
          verified: true,
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
        {
          id: 'factor-natural-gas-volume-alberta-2026',
          name: 'Natural gas combustion - Alberta - 2026 - volume',
          type: 'EMISSION',
          activityType: 'NATURAL_GAS',
          inputUnit: 'm3',
          unit: 'm3',
          factorValue: 1.972311,
          resultUnit: 'kgCO2e',
          ...LEGITIMATE_OFFICIAL_FACTOR,
          sourceYear: 2026,
          jurisdictionCountry: 'Canada',
          jurisdictionRegion: 'Alberta',
          isSystemDefault: true,
          isDefault: true,
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
        {
          id: 'factor-natural-gas-gj-alberta-2026',
          name: 'Natural gas combustion - Alberta - 2026',
          type: 'EMISSION',
          activityType: 'NATURAL_GAS',
          inputUnit: 'GJ',
          unit: 'GJ',
          factorValue: 51.3756446991404,
          resultUnit: 'kgCO2e',
          jurisdictionCountry: 'Canada',
          jurisdictionRegion: 'Alberta',
          sourceAuthority: 'Environment and Climate Change Canada',
          sourceDocument: 'Emission factors and reference values',
          sourceUrl: 'https://www.canada.ca/en/environment-climate-change/services/climate-change/pricing-pollution-how-it-will-work/output-based-pricing-system/federal-greenhouse-gas-offset-system/emission-factors-reference-values.html',
          sourceYear: 2026,
          ...LEGITIMATE_OFFICIAL_FACTOR,
          isSystemDefault: true,
          isDefault: true,
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
        {
          id: 'factor-gasoline',
          name: 'Gasoline factor',
          type: 'EMISSION',
          activityType: 'GASOLINE',
          inputUnit: 'liters',
          unit: 'liters',
          factorValue: 2.31,
          resultUnit: 'kgCO2e',
          ...LEGITIMATE_OFFICIAL_FACTOR,
          sourceYear: 2026,
          isSystemDefault: true,
          isDefault: true,
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
        {
          id: 'factor-air-travel',
          name: 'Business travel flight factor',
          type: 'EMISSION',
          activityType: 'AIR_TRAVEL',
          inputUnit: 'passenger-km',
          unit: 'passenger-km',
          factorValue: 0.16,
          resultUnit: 'kgCO2e',
          ...LEGITIMATE_OFFICIAL_FACTOR,
          sourceYear: 2026,
          isSystemDefault: true,
          isDefault: true,
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
        {
          id: 'factor-hotel',
          name: 'Business Travel - Accommodation factor',
          type: 'EMISSION',
          activityType: 'HOTEL',
          inputUnit: 'nights',
          unit: 'nights',
          factorValue: 18,
          resultUnit: 'kgCO2e',
          ...LEGITIMATE_OFFICIAL_FACTOR,
          sourceYear: 2026,
          isSystemDefault: true,
          isDefault: true,
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
        {
          id: 'factor-ground-transport',
          name: 'Ground Transport - Canada - 2025',
          type: 'EMISSION',
          activityType: 'GROUND_TRANSPORT',
          inputUnit: 'km',
          unit: 'km',
          factorValue: 0.2,
          resultUnit: 'kgCO2e',
          ...LEGITIMATE_OFFICIAL_FACTOR,
          sourceYear: 2025,
          jurisdictionCountry: 'Canada',
          jurisdictionRegion: 'Canada',
          verificationStatus: 'VERIFIED',
          verified: true,
          isSystemDefault: true,
          isDefault: true,
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
      ]);
    vi.mocked(getFacilities).mockResolvedValue([]);
    vi.mocked(createActivityData).mockImplementation(async (input) => ({ ...input, id: 'activity-1' } as any));
    vi.mocked(updateActivityData).mockResolvedValue({ id: 'activity-1' } as any);
    vi.mocked(saveSpreadsheetReviewRows).mockImplementation(async (input) => ({
      savedCount: input.rows.length,
      readyCount: input.rows.filter((row) => row.status === 'READY').length,
      needsReviewCount: input.rows.filter((row) => row.status === 'NEEDS_REVIEW').length,
      trackedOnlyCount: input.rows.filter((row) => row.status === 'TRACKED_ONLY').length,
    }));
    vi.spyOn(window, 'alert').mockImplementation(() => {});
  });

  function renderTable(mode: 'manual' | 'spreadsheet' = 'manual') {
    return render(
      <ToastProvider>
        <AppDialogProvider>
          <ExcelInputTable mode={mode} onSuccess={vi.fn()} />
        </AppDialogProvider>
      </ToastProvider>,
    );
  }

  function renderSpreadsheetTableWithSourceChange(onSourceChange = vi.fn()) {
    render(
      <ToastProvider>
        <AppDialogProvider>
          <ExcelInputTable mode="spreadsheet" onSuccess={vi.fn()} onSourceChange={onSourceChange} />
        </AppDialogProvider>
      </ToastProvider>,
    );
    return onSourceChange;
  }

  function buildWorkbookFile(fileName: string, sourceReference: string) {
    const workbook = XLSX.utils.book_new();
    const worksheet = XLSX.utils.aoa_to_sheet([
      ['Date', 'Activity Type', 'Quantity', 'Unit', 'Country', 'Province', 'Source Reference'],
      ['2026-03-01', 'Electricity', 980, 'kWh', 'Canada', 'Alberta', sourceReference],
    ]);
    XLSX.utils.book_append_sheet(workbook, worksheet, 'March');
    return new File(
      [XLSX.write(workbook, { bookType: 'xlsx', type: 'array' })],
      fileName,
      { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' },
    );
  }

  async function getActivityRow(rowNumber: number) {
    return screen.findByRole('group', { name: `Activity row ${rowNumber}` });
  }

  async function addEmptyRow(rowNumber = 1) {
    await userEvent.click(
      await screen.findByRole('button', { name: /Add activity record|Add another manual row/i }),
    );
    return getActivityRow(rowNumber);
  }

  function getUnitControl(row: HTMLElement) {
    return within(row).getByRole('combobox', { name: /^Unit$/i }) as HTMLSelectElement;
  }

  function getUnitOptions(unitSelect: HTMLElement) {
    return Array.from(unitSelect.querySelectorAll('option'))
      .map((option) => option.getAttribute('value') ?? '')
      .filter(Boolean);
  }

  async function addValidDieselRow(quantity = '100') {
    const row = await addEmptyRow(screen.queryAllByRole('group', { name: /Activity row/i }).length + 1);
    await userEvent.selectOptions(within(row).getByRole('combobox', { name: /Activity type/i }), 'DIESEL');
    await userEvent.type(within(row).getByPlaceholderText('Quantity'), quantity);
    await waitFor(() => {
      expect(within(row).getByText('Diesel factor')).toBeInTheDocument();
      expect(within(row).getByText(/kg CO₂e\/L/)).toBeInTheDocument();
      expect(within(row).queryByText(/kg CO₂e\/liters/)).not.toBeInTheDocument();
    });
    return row;
  }

  it('starts with a clear empty state and disabled Save all', async () => {
    renderTable();

    await waitFor(() => {
      expect(getAllConversionFactors).toHaveBeenCalledWith();
    });
    expect(await screen.findByText('No manual activity rows yet.')).toBeInTheDocument();
    expect(screen.getByText('Click "Add activity record" to begin.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save all' })).toBeDisabled();
    expect(screen.queryByRole('button', { name: /Remove row/i })).not.toBeInTheDocument();
    expect(screen.queryByText('No matching factor')).not.toBeInTheDocument();
  });

  it('shows spreadsheet import guidance without manual add-row controls in spreadsheet mode', async () => {
    renderTable('spreadsheet');

    expect(await screen.findByText('Spreadsheet rows')).toBeInTheDocument();
    expect(screen.getByText('Import a CSV/XLSX file or paste rows from Excel.')).toBeInTheDocument();
    expect(screen.getByText('File import')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Choose spreadsheet file' })).toBeInTheDocument();
    expect(document.querySelector('input[type="file"]')).toHaveAttribute(
      'accept',
      '.csv,.xlsx,.xls,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel',
    );
    expect(screen.getByText('Select a CSV or XLSX file from your computer.')).toBeInTheDocument();
    expect(screen.getByText('To paste copied rows, use the paste area below.')).toBeInTheDocument();
    expect(screen.getByLabelText('Paste spreadsheet rows')).toBeInTheDocument();
    expect(screen.getByText('Paste rows copied from Excel here.')).toBeInTheDocument();
    expect(screen.getByText('No spreadsheet rows yet.')).toBeInTheDocument();
    expect(screen.getByText('Choose a spreadsheet file above or paste rows from Excel.')).toBeInTheDocument();
    expect(screen.queryByText('Paste spreadsheet rows into this area.')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Add activity record/i })).not.toBeInTheDocument();
  });

  it('normalizes spreadsheet dates from Date objects, Excel serials, and ISO strings without shifting days', () => {
    expect(normalizeSpreadsheetDate(new Date('2026-03-01T00:00:00.000Z'))).toBe('2026-03-01');
    expect(normalizeSpreadsheetDate(46082)).toBe('2026-03-01');
    expect(normalizeSpreadsheetDate('2026-03-01')).toBe('2026-03-01');
    expect(normalizeSpreadsheetDate('2026-03-01T00:00:00.000Z')).toBe('2026-03-01');
    expect(normalizeSpreadsheetDate('TOTAL')).toBe('');
    expect(normalizeSpreadsheetDate('unknown')).toBe('');
  });

  it('imports Excel date serials as activity dates and does not mark real rows as missing date', async () => {
    renderTable('spreadsheet');

    const workbook = XLSX.utils.book_new();
    const worksheet = XLSX.utils.aoa_to_sheet([
      ['Date', 'Activity Type', 'Quantity', 'Unit', 'Country', 'Province'],
      [46082, 'Diesel', 100, 'L', 'Canada', 'Alberta'],
      [46083, 'Water', 20, 'm3', 'Canada', 'British Columbia'],
    ]);
    worksheet.A2.z = 'yyyy-mm-dd';
    worksheet.A3.z = 'yyyy-mm-dd';
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Import');
    const file = new File(
      [XLSX.write(workbook, { bookType: 'xlsx', type: 'array' })],
      'carbonlite_needs_review_test.xlsx',
      { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' },
    );

    fireEvent.change(document.querySelector('input[type="file"]') as HTMLInputElement, {
      target: { files: [file] },
    });

    expect(await screen.findByDisplayValue('2026-03-01')).toBeInTheDocument();
    expect(screen.getByDisplayValue('2026-03-02')).toBeInTheDocument();
    expect(screen.getByText('2 records found')).toBeInTheDocument();
    expect(screen.getByText('0 records missing date')).toBeInTheDocument();
    expect(screen.getByText('1 tracked metric')).toBeInTheDocument();
  });

  it.each(['1900', '1904'])('F22 imports the real %s XLSX fixture with correct dates and backend parity', async system => {
    const fixtureRoot = resolve('test-fixtures/xlsx-date-systems');
    const expected = JSON.parse(readFileSync(join(fixtureRoot, 'expected.json'), 'utf8'));
    const bytes = readFileSync(join(fixtureRoot, `dates-${system}.xlsx`));
    const workbook = XLSX.read(bytes, { type: 'buffer', cellDates: false });
    expect(workbook.Workbook?.WBProps?.date1904).toBe(system === '1904');
    expect(workbook.Sheets.Dates.B2.v).toBe(system === '1904' ? 44575 : 46037);
    vi.mocked(getAllConversionFactors).mockResolvedValue([2022, 2026].map(sourceYear => ({
      id: `f22-electricity-${sourceYear}`, name: `Electricity - Alberta - ${sourceYear}`, type: 'EMISSION',
      activityType: 'ELECTRICITY', inputUnit: 'kWh', unit: 'kWh', factorValue: 0.53,
      resultUnit: 'kgCO2e/kWh', ...LEGITIMATE_OFFICIAL_FACTOR, sourceYear,
      jurisdictionCountry: 'Canada', jurisdictionRegion: 'Alberta',
      isSystemDefault: true, isDefault: true, verified: true,
      createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z',
    })));
    renderTable('spreadsheet');
    const file = new File([new Uint8Array(bytes)], `dates-${system}.xlsx`, {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    fireEvent.change(document.querySelector('input[type="file"]') as HTMLInputElement, { target: { files: [file] } });
    expect(await screen.findByText('9 records found')).toBeInTheDocument();
    expect(screen.getByText('0 records missing date')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Save all' }));
    await waitFor(() => expect(saveSpreadsheetReviewRows).toHaveBeenCalledTimes(1));
    const payload = vi.mocked(saveSpreadsheetReviewRows).mock.calls[0][0];
    const actual = payload.rows.map(row => Object.fromEntries(Object.keys(expected[0]).map(key => [key, (row as any)[key]])));
    expect(actual).toEqual(expected);
    expect(payload.rows.find(row => row.sourceReference === 'modern')).toMatchObject({
      recordDate: '2026-01-15', matchedFactorId: 'f22-electricity-2026', matchedFactorSourceYear: 2026,
    });
    // The cross-repository runner supplies output from the actual backend parser
    // for these same bytes. Ordinary frontend runs still use the independent oracle.
    if (process.env.F22_BACKEND_RESULTS) {
      const backend = JSON.parse(readFileSync(process.env.F22_BACKEND_RESULTS, 'utf8'));
      expect(actual).toEqual(backend[system]);
    }
  });

  it('F22 preserves dates and Gasoline calculation in the actual Field Mapping workbook', async () => {
    const bytes = readFileSync(resolve('apps/web-e2e/fixtures/carbonlite_field_mapping_original.xlsx'));
    renderTable('spreadsheet');
    const file = new File([new Uint8Array(bytes)], 'carbonlite_field_mapping_test.xlsx', {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    fireEvent.change(document.querySelector('input[type="file"]') as HTMLInputElement, { target: { files: [file] } });
    expect(await screen.findByText('5 records found')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Save all' }));
    await waitFor(() => expect(saveSpreadsheetReviewRows).toHaveBeenCalledTimes(1));
    const rows = vi.mocked(saveSpreadsheetReviewRows).mock.calls[0][0].rows;
    const dates = rows.map(row => row.recordDate);
    expect(dates).toEqual(['2026-01-15', '2026-01-31', '2026-02-05', '2026-02-10', '2026-02-18']);
    expect(rows.find(row => row.activityType === 'GASOLINE')).toMatchObject({
      quantity: 350, unit: 'L', calculatedEmissionsKgCO2e: 808.5, scope: 'SCOPE_1',
    });
    if (process.env.F22_BACKEND_RESULTS) {
      const backend = JSON.parse(readFileSync(process.env.F22_BACKEND_RESULTS, 'utf8'));
      expect(dates).toEqual(backend.fieldMappingDates);
    }
  });

  it('keeps Save all available for mixed-quality spreadsheet rows and preserves review issues', async () => {
    renderTable('spreadsheet');

    const workbook = XLSX.utils.book_new();
    const worksheet = XLSX.utils.aoa_to_sheet([
      ['Date', 'Activity Type', 'Quantity', 'Unit', 'Country', 'Province', 'Notes'],
      [46082, 'Diesel', 100, 'L', 'Canada', 'Alberta', 'ready row'],
      [46083, 'Electricity', 500, 'kWh', 'Canada', '', 'needs province'],
      [46084, 'Water', 20, 'm3', 'Canada', 'British Columbia', 'tracked row'],
      [46085, 'Natural Gas', 12.4, '', 'Canada', 'Alberta', 'missing unit'],
      [46086, 'Gasoline', 'approx 500', 'L', 'Canada', 'Alberta', 'bad quantity'],
      [46087, 'Air Travel', '', 'km', 'Canada', 'Alberta', 'missing quantity'],
    ]);
    ['A2', 'A3', 'A4', 'A5', 'A6', 'A7'].forEach((cell) => {
      worksheet[cell].z = 'yyyy-mm-dd';
    });
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Mixed Rows');
    const file = new File(
      [XLSX.write(workbook, { bookType: 'xlsx', type: 'array' })],
      'carbonlite_needs_review_test.xlsx',
      { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' },
    );

    fireEvent.change(document.querySelector('input[type="file"]') as HTMLInputElement, {
      target: { files: [file] },
    });

    expect(await screen.findByText('6 records found')).toBeInTheDocument();
    expect(screen.getByText('0 records missing date')).toBeInTheDocument();
    expect(screen.getByText('2 records missing quantity')).toBeInTheDocument();
    expect(screen.getByText('1 missing province')).toBeInTheDocument();
    expect(screen.getByText('1 tracked metric')).toBeInTheDocument();

    const saveAllButton = screen.getByRole('button', { name: 'Save all' });
    expect(saveAllButton).toBeEnabled();

    await userEvent.click(saveAllButton);

    await waitFor(() => {
      expect(saveSpreadsheetReviewRows).toHaveBeenCalledTimes(1);
    });
    expect(createActivityData).not.toHaveBeenCalled();
    expect(saveSpreadsheetReviewRows).toHaveBeenCalledWith(
      expect.objectContaining({
        sourceType: 'EXCEL',
        sourceFileName: 'carbonlite_needs_review_test.xlsx',
        rows: expect.arrayContaining([
          expect.objectContaining({
            activityType: 'DIESEL',
            status: 'READY',
            recordDate: '2026-03-01',
            quantity: 100,
            sourceFileName: 'carbonlite_needs_review_test.xlsx',
            sourceSheetName: 'Mixed Rows',
            sourceRow: 2,
          }),
          expect.objectContaining({
            activityType: 'ELECTRICITY',
            status: 'NEEDS_REVIEW',
            calculationStatus: 'MISSING_PROVINCE',
            reportTreatment: 'EXCLUDED',
            sourceRow: 3,
            issues: expect.arrayContaining([
              expect.objectContaining({ code: 'MISSING_PROVINCE' }),
            ]),
          }),
          expect.objectContaining({
            activityType: 'WATER',
            status: 'TRACKED_ONLY',
            calculationStatus: 'TRACKED_ONLY',
            reportTreatment: 'TRACKED_ONLY',
            sourceRow: 4,
          }),
          expect.objectContaining({
            activityType: 'NATURAL_GAS',
            status: 'NEEDS_REVIEW',
            quantity: 12.4,
            unit: '',
            sourceRow: 5,
            issues: expect.arrayContaining([
              expect.objectContaining({ code: 'MISSING_UNIT' }),
            ]),
          }),
          expect.objectContaining({
            activityType: 'GASOLINE',
            status: 'NEEDS_REVIEW',
            quantity: null,
            rawQuantity: 'approx 500',
            sourceRow: 6,
            matchingStatus: 'MATCHED',
            calculationStatus: 'INVALID_QUANTITY',
            reportTreatment: 'EXCLUDED',
            calculatedEmissionsKgCO2e: null,
            issues: expect.arrayContaining([
              expect.objectContaining({ code: 'INVALID_QUANTITY' }),
            ]),
          }),
          expect.objectContaining({
            activityType: 'AIR_TRAVEL',
            status: 'NEEDS_REVIEW',
            quantity: null,
            rawQuantity: '',
            sourceRow: 7,
            matchingStatus: 'UNIT_MISMATCH',
            calculationStatus: 'MISSING_QUANTITY',
            reportTreatment: 'EXCLUDED',
            calculatedEmissionsKgCO2e: null,
            issues: expect.arrayContaining([
              expect.objectContaining({ code: 'MISSING_QUANTITY' }),
            ]),
          }),
        ]),
      }),
    );
    expect(await screen.findByText(/6 spreadsheet rows saved for review/i)).toBeInTheDocument();
    expect(screen.getAllByText(/Missing unit/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Enter a quantity greater than 0./i).length).toBeGreaterThan(0);
  });

  it('parses structured Air Travel columns and preserves canonical metadata in the review payload', async () => {
    renderTable('spreadsheet');
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet([
      ['Date', 'Activity Type', 'Origin Airport', 'Destination Airport', 'Passengers', 'Trip Type'],
      ['2026-04-10', 'Air Travel', 'yyc', 'yyz', 1, 'round_trip'],
    ]), 'Travel');
    const file = new File([XLSX.write(workbook, { bookType: 'xlsx', type: 'array' })], 'travel.xlsx', {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });

    fireEvent.change(document.querySelector('input[type="file"]') as HTMLInputElement, { target: { files: [file] } });
    expect(await screen.findByDisplayValue('YYC')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Save all' }));
    await waitFor(() => expect(saveSpreadsheetReviewRows).toHaveBeenCalledTimes(1));

    expect(vi.mocked(saveSpreadsheetReviewRows).mock.calls[0][0].rows[0]).toMatchObject({
      status: 'READY',
      activityType: 'AIR_TRAVEL',
      activityMetadata: {
        schemaVersion: 1,
        type: 'AIR_TRAVEL',
        originAirport: 'YYC',
        destinationAirport: 'YYZ',
        passengerCount: 1,
        tripType: 'ROUND_TRIP',
      },
    });
  });

  it('imports current paid-pilot template columns for electricity, gas, hotel, and air travel', async () => {
    renderTable('spreadsheet');
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet([
      ACTIVITY_DATA_TEMPLATE_HEADERS,
      ['Electricity', 1250, 'kWh', '2026-01-15', 'Canada', 'Alberta'],
      ['Natural Gas', 8.5, 'GJ', '2026-01-31', 'Canada', 'Alberta'],
      ['Natural Gas', 100, 'm3', '2026-01-31', 'Canada', 'Alberta'],
      ['Business Travel - Accommodation', '', '', '2026-02-01', 'Canada', 'Alberta', '', 2, 3],
      ['Air Travel', '', '', '2026-02-05', 'Canada', '', '', '', '', 'YYC', 'YYZ', 1, 'ROUND_TRIP'],
    ]), 'Activity Data');
    const file = new File([XLSX.write(workbook, { bookType: 'xlsx', type: 'array' })], 'paid-pilot-template.xlsx', {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });

    fireEvent.change(document.querySelector('input[type="file"]') as HTMLInputElement, { target: { files: [file] } });
    expect(await screen.findByText('5 records found')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Save all' }));
    await waitFor(() => expect(saveSpreadsheetReviewRows).toHaveBeenCalledTimes(1));

    const rows = vi.mocked(saveSpreadsheetReviewRows).mock.calls[0][0].rows;
    expect(rows[0]).toMatchObject({
      activityType: 'ELECTRICITY', quantity: 1250, unit: 'kWh', recordDate: '2026-01-15', jurisdictionRegion: 'Alberta',
    });
    expect(rows[1]).toMatchObject({ activityType: 'NATURAL_GAS', quantity: 8.5, unit: 'GJ' });
    expect(rows[2]).toMatchObject({ activityType: 'NATURAL_GAS', quantity: 100, unit: 'm3' });
    expect(rows[3]).toMatchObject({
      activityType: 'HOTEL',
      quantity: 6,
      unit: 'room-night',
      rawSourceRow: expect.objectContaining({ Rooms: 2, Nights: 3 }),
    });
    expect(rows[4]).toMatchObject({
      activityType: 'AIR_TRAVEL',
      activityMetadata: {
        schemaVersion: 1,
        type: 'AIR_TRAVEL',
        originAirport: 'YYC',
        destinationAirport: 'YYZ',
        passengerCount: 1,
        tripType: 'ROUND_TRIP',
      },
    });
  });

  it('repairs a generic Air Travel km row with editable route metadata without replacing its source quantity', async () => {
    renderTable('spreadsheet');
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet([
      ['Date', 'Activity Type', 'Quantity', 'Unit'],
      ['2026-04-10', 'Air Travel', 4280, 'km'],
    ]), 'Travel');
    const file = new File([XLSX.write(workbook, { bookType: 'xlsx', type: 'array' })], 'legacy-travel.xlsx', {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });

    fireEvent.change(document.querySelector('input[type="file"]') as HTMLInputElement, { target: { files: [file] } });
    expect((await screen.findAllByText('Unit needs correction')).length).toBeGreaterThan(0);
    await userEvent.type(screen.getByLabelText('Origin airport'), 'yyc');
    await userEvent.type(screen.getByLabelText('Destination airport'), 'lhr');
    await userEvent.type(screen.getByLabelText('Passengers'), '2');
    await userEvent.selectOptions(screen.getByLabelText('Trip type'), 'ROUND_TRIP');
    await userEvent.click(screen.getByRole('button', { name: 'Save all' }));
    await waitFor(() => expect(saveSpreadsheetReviewRows).toHaveBeenCalledTimes(1));

    expect(vi.mocked(saveSpreadsheetReviewRows).mock.calls[0][0].rows[0]).toMatchObject({
      status: 'READY',
      quantity: 4280,
      unit: 'km',
      activityMetadata: {
        originAirport: 'YYC',
        destinationAirport: 'LHR',
        passengerCount: 2,
        tripType: 'ROUND_TRIP',
      },
    });
  });

  it('preserves Cost CAD from spreadsheet rows into review-row payloads', async () => {
    renderTable('spreadsheet');

    const workbook = XLSX.utils.book_new();
    const worksheet = XLSX.utils.aoa_to_sheet([
      ['Date', 'Type', 'Quantity', 'Unit', 'Province', 'Site', 'Source Reference', 'Cost CAD', 'Notes'],
      [46082, 'Electricity', 980, 'kWh', 'Alberta', 'Calgary HQ', 'MARCH-ELEC-001', 214.55, 'Valid row'],
      [46088, 'Water', 18, 'm3', 'Alberta', 'Calgary HQ', 'MARCH-WATER-007', 0, 'Tracked-only candidate'],
    ]);
    worksheet.A2.z = 'yyyy-mm-dd';
    worksheet.A3.z = 'yyyy-mm-dd';
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Messy_Operations');
    const file = new File(
      [XLSX.write(workbook, { bookType: 'xlsx', type: 'array' })],
      'carbonlite_needs_review_test.xlsx',
      { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' },
    );

    await userEvent.upload(document.querySelector('input[type="file"]') as HTMLInputElement, file);

    expect(await screen.findByText('2 records found')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Save all' }));

    await waitFor(() => {
      expect(saveSpreadsheetReviewRows).toHaveBeenCalledTimes(1);
    });
    const payload = vi.mocked(saveSpreadsheetReviewRows).mock.calls[0][0];
    expect(payload.rows).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          sourceReference: 'MARCH-ELEC-001',
          facilityName: 'Calgary HQ',
          costCad: 214.55,
          costCurrency: 'CAD',
        }),
        expect.objectContaining({
          sourceReference: 'MARCH-WATER-007',
          facilityName: 'Calgary HQ',
          costCad: 0,
          costCurrency: 'CAD',
        }),
      ]),
    );
  });

  it('maps Location Name to facilityName without inventing missing cost data', async () => {
    renderTable('spreadsheet');

    const workbook = XLSX.utils.book_new();
    const worksheet = XLSX.utils.aoa_to_sheet([
      ['Service Date', 'Record Category', 'Consumption', 'UOM', 'Region', 'Location Name', 'Original Document'],
      [46082, 'Electricity', 1250, 'kWh', 'AB', 'Calgary HQ', 'ENMAX_Jan_2026.pdf'],
      [46083, 'Gasoline', 350, 'L', 'British Columbia', 'Vancouver Fleet', 'fuel_card_feb.csv'],
    ]);
    worksheet.A2.z = 'yyyy-mm-dd';
    worksheet.A3.z = 'yyyy-mm-dd';
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Operations_2026');
    const file = new File(
      [XLSX.write(workbook, { bookType: 'xlsx', type: 'array' })],
      'carbonlite_field_mapping_test.xlsx',
      { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' },
    );

    await userEvent.upload(document.querySelector('input[type="file"]') as HTMLInputElement, file);

    expect(await screen.findByText('2 records found')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Save all' }));

    await waitFor(() => {
      expect(saveSpreadsheetReviewRows).toHaveBeenCalledTimes(1);
    });
    const payload = vi.mocked(saveSpreadsheetReviewRows).mock.calls[0][0];
    expect(payload.rows).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          sourceReference: 'ENMAX_Jan_2026.pdf',
          facilityName: 'Calgary HQ',
          costCad: undefined,
          costCurrency: undefined,
        }),
        expect.objectContaining({
          sourceReference: 'fuel_card_feb.csv',
          facilityName: 'Vancouver Fleet',
          costCad: undefined,
          costCurrency: undefined,
        }),
      ]),
    );
  });

  it('saves the needs-review workbook rows with Electricity ready, Water tracked, Accommodation ready, and Diesel blocked', async () => {
    renderTable('spreadsheet');

    const workbook = XLSX.utils.book_new();
    const worksheet = XLSX.utils.aoa_to_sheet([
      ['Date', 'Activity Type', 'Quantity', 'Unit', 'Country', 'Province', 'Source Reference'],
      ['2026-03-01', 'Electricity', 980, 'kWh', 'Canada', 'Alberta', 'ELEC-001'],
      ['2026-03-06', 'Diesel', 240, 'kg', 'Canada', 'Alberta', 'DIESEL-001'],
      ['2026-03-07', 'Water', 18, 'm3', 'Canada', 'Alberta', 'WATER-001'],
      ['2026-03-10', 'Business Travel - Accommodation', 4, 'nights', 'Canada', 'Ontario', 'HOTEL-001'],
    ]);
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Needs Review');
    const file = new File(
      [XLSX.write(workbook, { bookType: 'xlsx', type: 'array' })],
      'carbonlite_needs_review_test.xlsx',
      { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' },
    );

    await userEvent.upload(document.querySelector('input[type="file"]') as HTMLInputElement, file);

    expect(await screen.findByText('4 records found')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Save all' }));

    await waitFor(() => {
      expect(saveSpreadsheetReviewRows).toHaveBeenCalledTimes(1);
    });

    const payload = vi.mocked(saveSpreadsheetReviewRows).mock.calls[0][0];
    const rowsByType = new Map(payload.rows.map((row) => [row.activityType, row]));

    expect(rowsByType.get('ELECTRICITY')).toEqual(
      expect.objectContaining({
        status: 'READY',
        quantity: 980,
        unit: 'kWh',
        jurisdictionCountry: 'Canada',
        jurisdictionRegion: 'Alberta',
        matchingStatus: 'MATCHED',
        reportTreatment: 'INCLUDED',
        calculationStatus: 'CALCULATED',
        matchedFactorName: 'Electricity - Alberta - 2025',
        matchedFactorValue: 0.53,
        calculatedEmissionsKgCO2e: 519.4,
      }),
    );
    expect.soft(rowsByType.get('ELECTRICITY')?.matchedFactorUnit).toBe('kgCO2e/kWh');
    expect(rowsByType.get('DIESEL')).toEqual(
      expect.objectContaining({
        status: 'NEEDS_REVIEW',
        quantity: 240,
        unit: 'kg',
        jurisdictionRegion: 'Alberta',
        matchingStatus: 'UNIT_MISMATCH',
        reportTreatment: 'EXCLUDED',
        calculationStatus: 'UNIT_MISMATCH',
      }),
    );
    expect(rowsByType.get('DIESEL')?.issues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ code: 'UNIT_MISMATCH', field: 'unit' }),
      ]),
    );
    expect(rowsByType.get('WATER')).toEqual(
      expect.objectContaining({
        status: 'TRACKED_ONLY',
        quantity: 18,
        unit: 'm3',
        matchingStatus: 'TRACKED_ONLY',
        reportTreatment: 'TRACKED_ONLY',
        calculationStatus: 'TRACKED_ONLY',
      }),
    );
    expect(rowsByType.get('HOTEL')).toEqual(
      expect.objectContaining({
        status: 'READY',
        quantity: 4,
        unit: 'nights',
        jurisdictionCountry: 'Canada',
        jurisdictionRegion: 'Ontario',
        matchingStatus: 'MATCHED',
        reportTreatment: 'INCLUDED',
        calculationStatus: 'CALCULATED',
        matchedFactorName: 'Business Travel - Accommodation factor',
        matchedFactorValue: 18,
        matchedFactorUnit: 'kgCO2e/nights',
        calculatedEmissionsKgCO2e: 72,
      }),
    );
  }, 40000);

  it('does not send obvious spreadsheet total rows as review rows', async () => {
    renderTable('spreadsheet');

    const workbook = XLSX.utils.book_new();
    const worksheet = XLSX.utils.aoa_to_sheet([
      ['Date', 'Activity Type', 'Quantity', 'Unit', 'Country', 'Province'],
      [46082, 'Diesel', 100, 'L', 'Canada', 'Alberta'],
      [46083, 'Electricity', 500, 'kWh', 'Canada', 'Alberta'],
      ['TOTAL', '', 600, '', '', ''],
    ]);
    worksheet.A2.z = 'yyyy-mm-dd';
    worksheet.A3.z = 'yyyy-mm-dd';
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Totals');
    const file = new File(
      [XLSX.write(workbook, { bookType: 'xlsx', type: 'array' })],
      'carbonlite_totals_test.xlsx',
      { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' },
    );

    await userEvent.upload(document.querySelector('input[type="file"]') as HTMLInputElement, file);

    expect(await screen.findByText('2 records found')).toBeInTheDocument();
    expect(screen.getByText('0 records missing date')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Save all' }));

    await waitFor(() => {
      expect(saveSpreadsheetReviewRows).toHaveBeenCalledTimes(1);
    });
    expect(saveSpreadsheetReviewRows).toHaveBeenCalledWith(
      expect.objectContaining({
        rows: [
          expect.objectContaining({
            activityType: 'DIESEL',
            recordDate: '2026-03-01',
            sourceRow: 2,
          }),
          expect.objectContaining({
            activityType: 'ELECTRICITY',
            recordDate: '2026-03-02',
            sourceRow: 3,
          }),
        ],
      }),
    );
    const payload = vi.mocked(saveSpreadsheetReviewRows).mock.calls[0][0];
    expect(payload.rows).toHaveLength(2);
    expect(payload.rows).not.toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          rawRecordDate: 'TOTAL',
        }),
      ]),
    );
  });

  it('shows the error modal for technical spreadsheet review-row save failures', async () => {
    vi.mocked(saveSpreadsheetReviewRows).mockRejectedValueOnce(
      Object.assign(new Error('Database unavailable'), {
        status: 500,
        technicalMessage: 'spreadsheet review rows insert failed',
      }),
    );
    renderTable('spreadsheet');

    const workbook = XLSX.utils.book_new();
    const worksheet = XLSX.utils.aoa_to_sheet([
      ['Date', 'Activity Type', 'Quantity', 'Unit', 'Country', 'Province'],
      [46082, 'Diesel', 100, 'L', 'Canada', 'Alberta'],
    ]);
    worksheet.A2.z = 'yyyy-mm-dd';
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Import');
    const file = new File(
      [XLSX.write(workbook, { bookType: 'xlsx', type: 'array' })],
      'technical_failure.xlsx',
      { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' },
    );

    await userEvent.upload(document.querySelector('input[type="file"]') as HTMLInputElement, file);
    await userEvent.click(await screen.findByRole('button', { name: 'Save all' }));

    const dialog = await screen.findByRole('dialog', { name: 'Unable to save records' });
    expect(within(dialog).getByText('We could not save these records. Please review the information and try again.')).toBeInTheDocument();
    expect(within(dialog).getByText('Technical details')).toBeInTheDocument();
    expect(within(dialog).getByText(/HTTP 500.*spreadsheet review rows insert failed/i)).toBeInTheDocument();
    expect(screen.getByDisplayValue('2026-03-01')).toBeInTheDocument();
    expect(screen.queryByText(/spreadsheet rows saved for review/i)).not.toBeInTheDocument();
  });

  it('adds an empty row without showing remove or missing factor warnings', async () => {
    renderTable();

    const row = await addEmptyRow();

    expect(within(row).getByRole('combobox', { name: /Activity type/i })).toHaveValue('');
    expect(within(row).getByPlaceholderText('Quantity')).toHaveValue(null);
    expect(screen.queryByText('No manual activity rows yet.')).not.toBeInTheDocument();
    expect(screen.queryByText('No matching factor')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Remove row/i })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save all' })).toBeDisabled();
    expect(within(row).getByRole('region', { name: 'Calculation preview' })).toBeInTheDocument();
    for (const title of ['Scope', 'Factor status', 'Matched factor', 'Report treatment']) {
      expect(within(row).queryByText(title, { exact: true })).not.toBeInTheDocument();
    }
    expect(screen.queryByText('Import review summary')).not.toBeInTheDocument();
    expect(screen.queryByText(/Bulk set province for selected imported rows/i)).not.toBeInTheDocument();
  });

  it('shows a compact Diesel preview and one warning, with provenance disclosed on demand', async () => {
    vi.mocked(getAllConversionFactors).mockResolvedValueOnce([{
      id: 'reviewed-diesel-preview-control', name: 'Diesel combustion', type: 'EMISSION', activityType: 'DIESEL',
      unit: 'L', inputUnit: 'L', factorValue: 2.68, resultUnit: 'kgCO2e', sourceYear: 2025,
      jurisdictionCountry: 'Canada', jurisdictionRegion: 'Alberta', assumptions: 'Review combustion assumptions before formal reporting.',
      ...LEGITIMATE_OFFICIAL_FACTOR, factorVersion: 'synthetic-approved-v1', sourceAuthority: 'Customer measurement laboratory', sourceDocument: 'Diesel methodology', confidenceLevel: 'MEDIUM', isSystemDefault: true, isDefault: true,
    } as any]);
    renderTable();
    const row = await addEmptyRow();
    await userEvent.selectOptions(within(row).getByLabelText('Activity type'), 'DIESEL');
    await userEvent.selectOptions(within(row).getByLabelText('Province'), 'Alberta');
    await userEvent.type(within(row).getByLabelText('Quantity'), '100');
    const preview = within(row).getByRole('region', { name: 'Calculation preview' });
    expect(within(preview).getByText('Scope 1')).toBeVisible();
    expect(within(preview).getByText('Estimated emissions: 268 kg CO₂e')).toBeVisible();
    expect(within(preview).getByText('Diesel combustion')).toBeVisible();
    expect(within(preview).getByText(/Factor:.*2025/)).toBeVisible();
    expect(within(preview).getAllByText('Factor needs validation')).toHaveLength(1);
    expect(within(preview).getByText('Included in totals')).toBeVisible();
    expect(within(preview).getByText('Ready to save')).toBeVisible();
    expect(within(row).queryByText('Calculated', { exact: true })).not.toBeInTheDocument();
    for (const title of ['Factor status', 'Matched factor', 'Report treatment']) {
      expect(within(row).queryByText(title, { exact: true })).not.toBeInTheDocument();
    }
    const provenance = within(preview).getByText('Source: Customer measurement laboratory');
    expect(provenance).not.toBeVisible();
    expect(within(preview).getByText('VERIFIED')).not.toBeVisible();
    expect(within(preview).getByText('Medium Confidence')).not.toBeVisible();
    expect(within(preview).getByText('Source document: Diesel methodology')).not.toBeVisible();
    expect(createActivityData).not.toHaveBeenCalled();
    expect(updateActivityData).not.toHaveBeenCalled();
    await userEvent.click(within(preview).getByText('View calculation details'));
    expect(provenance).toBeVisible();
    expect(within(preview).getByText('Source document: Diesel methodology')).toBeVisible();
    expect(within(preview).getByText(/Factor value: 2.68 kg CO₂e\/L/)).toBeVisible();
    expect(within(preview).getByText('VERIFIED')).toBeVisible();
    expect(within(preview).getByText('Review combustion assumptions before formal reporting.')).toBeVisible();
    expect(createActivityData).not.toHaveBeenCalled();
    await userEvent.click(within(row).getByRole('button', { name: /Save row 1/i }));
    expect(await within(row).findByRole('status', { name: 'Manual entry saved' })).toBeVisible();
    expect(createActivityData).toHaveBeenCalledTimes(1);
    expect(createActivityData).toHaveBeenCalledWith(expect.objectContaining({
      quantity: 100, unit: 'L', scope: 'SCOPE_1', calculatedEmissionsKgCO2e: 268,
      matchingStatus: 'MATCHED', calculationStatus: 'CALCULATED', reportTreatment: 'INCLUDED', matchedFactorValue: 2.68,
    }));
  });

  it('does not calculate with the unapproved Diesel preview specimen', async () => {
    vi.mocked(getAllConversionFactors).mockResolvedValueOnce([{
      id: 'diesel-combustion', name: 'Diesel combustion', type: 'EMISSION', activityType: 'DIESEL',
      unit: 'L', inputUnit: 'L', factorValue: 2.68, resultUnit: 'kgCO2e', sourceYear: 2025,
      jurisdictionCountry: 'Canada', jurisdictionRegion: 'Alberta', sourceAuthority: 'Customer measurement laboratory',
      sourceDocument: 'Diesel methodology', assumptions: 'Review combustion assumptions before formal reporting.',
      verificationStatus: 'INTERNAL_REVIEW_REQUIRED', confidenceLevel: 'MEDIUM', isSystemDefault: true, isDefault: true,
    } as any]);
    renderTable();
    const row = await addEmptyRow();
    await userEvent.selectOptions(within(row).getByLabelText('Activity type'), 'DIESEL');
    await userEvent.selectOptions(within(row).getByLabelText('Province'), 'Alberta');
    await userEvent.type(within(row).getByLabelText('Quantity'), '100');
    const preview = within(row).getByRole('region', { name: 'Calculation preview' });
    expect(within(preview).getByText('Not included in totals')).toBeVisible();
    expect(within(preview).queryByText(/268 kg/)).not.toBeInTheDocument();
    expect(within(row).queryByText('Ready to save')).not.toBeInTheDocument();
    expect(createActivityData).not.toHaveBeenCalled();
  });

  it('shows No applicable factor without a valid emissions estimate', async () => {
    vi.mocked(getAllConversionFactors).mockResolvedValueOnce([]);
    renderTable();
    const row = await addEmptyRow();
    await userEvent.selectOptions(within(row).getByLabelText('Activity type'), 'GASOLINE');
    await userEvent.type(within(row).getByLabelText('Quantity'), '50');
    const preview = within(row).getByRole('region', { name: 'Calculation preview' });
    expect(within(preview).getByText('No applicable factor')).toBeVisible();
    expect(within(preview).getByText('Not included in totals')).toBeVisible();
    expect(within(preview).queryByText('Ready to save')).not.toBeInTheDocument();
    expect(within(preview).queryByText(/Estimated emissions:.*kg/)).not.toBeInTheDocument();
    expect(createActivityData).not.toHaveBeenCalled();
  });

  it('withholds a valid estimate for invalid quantities and missing dates without changing factor matching', async () => {
    renderTable();
    const row = await addEmptyRow();
    await userEvent.selectOptions(within(row).getByLabelText('Activity type'), 'DIESEL');
    fireEvent.change(within(row).getByLabelText('Quantity'), { target: { value: '-1' } });
    const preview = within(row).getByRole('region', { name: 'Calculation preview' });
    expect(within(preview).getByText('Quantity must be greater than 0')).toBeVisible();
    expect(within(preview).getByText('Diesel factor')).toBeVisible();
    expect(within(preview).queryByText(/Estimated emissions:.*kg/)).not.toBeInTheDocument();
    fireEvent.change(within(row).getByLabelText('Quantity'), { target: { value: '100' } });
    fireEvent.change(within(row).getByLabelText('Date'), { target: { value: '' } });
    expect(within(preview).getByText('Missing date')).toBeVisible();
    expect(within(preview).queryByText('Ready to save')).not.toBeInTheDocument();
    expect(within(preview).queryByText(/Estimated emissions:.*kg/)).not.toBeInTheDocument();
    await userEvent.click(within(row).getByRole('button', { name: /Save row 1/i }));
    expect(createActivityData).not.toHaveBeenCalled();
  });

  it('sets the default unit when activity type changes in manual entry', async () => {
    renderTable();

    const row = await addEmptyRow();
    const activityTypeSelect = within(row).getByRole('combobox', { name: /Activity type/i });

    await userEvent.selectOptions(activityTypeSelect, 'ELECTRICITY');
    const unitInput = getUnitControl(row);
    expect(unitInput).toHaveValue('kWh');

    await userEvent.selectOptions(activityTypeSelect, 'GASOLINE');
    expect(unitInput).toHaveValue('L');

    await userEvent.selectOptions(activityTypeSelect, 'DIESEL');
    expect(unitInput).toHaveValue('L');

    await userEvent.selectOptions(activityTypeSelect, 'AIR_TRAVEL');
    expect(unitInput).toHaveValue('passenger-km');

    await userEvent.selectOptions(activityTypeSelect, 'HOTEL');
    expect(unitInput).toHaveValue('nights');

    await userEvent.selectOptions(activityTypeSelect, 'WATER');
    expect(unitInput).toHaveValue('m3');
  });

  it('exposes Natural Gas m3 and GJ unit options without changing other activity unit options', async () => {
    renderTable();

    const row = await addEmptyRow();
    const activityTypeSelect = within(row).getByRole('combobox', { name: /Activity type/i });

    await userEvent.selectOptions(activityTypeSelect, 'NATURAL_GAS');
    const unitInput = getUnitControl(row);
    expect(getUnitOptions(unitInput)).toEqual(['m3', 'GJ']);

    await userEvent.selectOptions(activityTypeSelect, 'ELECTRICITY');
    expect(getUnitOptions(unitInput)).toEqual(['kWh']);

    await userEvent.selectOptions(activityTypeSelect, 'WATER');
    expect(getUnitOptions(unitInput)).toEqual(['m3']);

    await userEvent.selectOptions(activityTypeSelect, 'HOTEL');
    expect(getUnitOptions(unitInput)).toEqual(['room-night', 'nights']);
  });

  it('shows activity-aware Natural Gas guidance and an actionable province reason', async () => {
    renderTable();

    const row = await addEmptyRow();
    await userEvent.selectOptions(within(row).getByLabelText('Activity type'), 'NATURAL_GAS');

    expect(within(row).getByText('Natural gas records require province, activity year, quantity and a supported unit.')).toBeVisible();
    expect(within(row).queryByText(/Electricity records require province/)).not.toBeInTheDocument();

    const preview = within(row).getByRole('region', { name: 'Calculation preview' });
    expect(preview).toHaveTextContent('Enter a quantity greater than 0.');
    expect(within(preview).queryByText('Select a province to find an approved Natural Gas factor.')).not.toBeInTheDocument();

    await userEvent.type(within(row).getByLabelText('Quantity'), '100');
    expect(within(preview).getAllByText('Select a province to find an approved Natural Gas factor.').length).toBeGreaterThan(0);
  });

  it('calculates the reviewed Natural Gas volume factor and preserves GJ behavior', async () => {
    vi.mocked(getAllConversionFactors).mockResolvedValueOnce([
      {
        id: 'factor-natural-gas-volume-alberta-2026', name: 'Natural gas combustion - Alberta - 2026 - volume',
        type: 'EMISSION', activityType: 'NATURAL_GAS', inputUnit: 'm3', unit: 'm3', factorValue: 1.972311,
        resultUnit: 'kgCO2e', ...LEGITIMATE_OFFICIAL_FACTOR, sourceYear: 2026,
        jurisdictionCountry: 'Canada', jurisdictionRegion: 'Alberta', isSystemDefault: true, isDefault: true,
        createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z',
      },
      {
        id: 'factor-natural-gas-gj-alberta-2026', name: 'Natural gas combustion - Alberta - 2026',
        type: 'EMISSION', activityType: 'NATURAL_GAS', inputUnit: 'GJ', unit: 'GJ', factorValue: 51.3756446991404,
        resultUnit: 'kgCO2e', ...LEGITIMATE_OFFICIAL_FACTOR, sourceYear: 2026,
        jurisdictionCountry: 'Canada', jurisdictionRegion: 'Alberta', isSystemDefault: true, isDefault: true,
        createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z',
      },
    ] as any);
    renderTable();

    const volumeRow = await addEmptyRow();
    await userEvent.selectOptions(within(volumeRow).getByLabelText('Activity type'), 'NATURAL_GAS');
    await userEvent.type(within(volumeRow).getByLabelText('Quantity'), '100');
    await userEvent.selectOptions(within(volumeRow).getByLabelText('Province'), 'Alberta');
    expect(within(volumeRow).getByText('Estimated emissions: 197.2311 kg CO₂e')).toBeVisible();

    await userEvent.click(screen.getByRole('button', { name: 'Add another manual row' }));
    const rows = screen.getAllByRole('group', { name: /Activity row/ });
    const gjRow = rows[1];
    await userEvent.selectOptions(within(gjRow).getByLabelText('Activity type'), 'NATURAL_GAS');
    await userEvent.clear(within(gjRow).getByLabelText('Quantity'));
    await userEvent.type(within(gjRow).getByLabelText('Quantity'), '8.5');
    await userEvent.selectOptions(getUnitControl(gjRow), 'GJ');
    await userEvent.selectOptions(within(gjRow).getByLabelText('Province'), 'Alberta');
    expect(within(gjRow).getByText('Estimated emissions: 436.693 kg CO₂e')).toBeVisible();
  });

  it('preserves manual unit edits until activity type changes again', async () => {
    renderTable();

    const row = await addEmptyRow();
    const activityTypeSelect = within(row).getByRole('combobox', { name: /Activity type/i });

    await userEvent.selectOptions(activityTypeSelect, 'NATURAL_GAS');
    const unitInput = getUnitControl(row);
    expect(unitInput).toHaveValue('m3');

    await userEvent.selectOptions(unitInput, 'GJ');
    expect(unitInput).toHaveValue('GJ');

    await userEvent.type(within(row).getByPlaceholderText('Quantity'), '3');
    await userEvent.selectOptions(within(row).getByLabelText('Province'), 'Alberta');
    await waitFor(() => {
      expect(within(row).getByText('Ready to save')).toBeInTheDocument();
    });
    expect(unitInput).toHaveValue('GJ');

    await userEvent.selectOptions(activityTypeSelect, 'ELECTRICITY');
    expect(unitInput).toHaveValue('kWh');
  });

  it('uses the current pilot province dropdown for manual input', async () => {
    renderTable();

    const row = await addEmptyRow();
    const activityTypeSelect = within(row).getByRole('combobox', { name: /Activity type/i });
    const provinceSelect = within(row).getByRole('combobox', { name: /^Province$/i });

    expect(within(activityTypeSelect).getByRole('option', { name: 'Electricity' })).toHaveValue('ELECTRICITY');
    expect(within(activityTypeSelect).getByRole('option', { name: 'Natural Gas' })).toHaveValue('NATURAL_GAS');
    expect(within(activityTypeSelect).getByRole('option', { name: 'Air Travel' })).toHaveValue('AIR_TRAVEL');
    expect(within(activityTypeSelect).queryByRole('option', { name: 'ELECTRICITY' })).not.toBeInTheDocument();
    expect(within(activityTypeSelect).queryByRole('option', { name: 'BUSINESS_TRAVEL' })).not.toBeInTheDocument();
    expect(within(activityTypeSelect).queryByRole('option', { name: 'CUSTOM' })).not.toBeInTheDocument();
    expect(within(activityTypeSelect).queryByRole('option', { name: 'WASTE' })).not.toBeInTheDocument();
    expect(provinceSelect).toHaveDisplayValue('Select province');
    expect(within(provinceSelect).getByRole('option', { name: 'Alberta' })).toBeInTheDocument();
    expect(
      within(provinceSelect).getByRole('option', { name: 'British Columbia' }),
    ).toBeInTheDocument();
    expect(within(provinceSelect).getByRole('option', { name: 'Ontario' })).toBeInTheDocument();
    expect(within(provinceSelect).queryByRole('option', { name: 'Quebec' })).not.toBeInTheDocument();
    expect(within(provinceSelect).queryByRole('option', { name: 'Saskatchewan' })).not.toBeInTheDocument();
    expect(within(provinceSelect).queryByRole('option', { name: 'Nunavut' })).not.toBeInTheDocument();
  });

  it('shows Clear draft after a type is selected and returns to empty state after clearing', async () => {
    renderTable();

    const row = await addEmptyRow();
    await userEvent.selectOptions(within(row).getByRole('combobox', { name: /Activity type/i }), 'DIESEL');

    const clearDraftButton = await screen.findByRole('button', { name: /Clear draft row 1/i });
    expect(clearDraftButton).toHaveTextContent('Clear draft');
    expect(screen.queryByRole('button', { name: /Remove row 1/i })).not.toBeInTheDocument();

    await userEvent.click(clearDraftButton);

    expect(screen.getByText('No manual activity rows yet.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Remove row/i })).not.toBeInTheDocument();
  });

  it('updates factor matching when type and unit are valid', async () => {
    renderTable();

    const row = await addEmptyRow();
    await userEvent.selectOptions(within(row).getByRole('combobox', { name: /Activity type/i }), 'DIESEL');

    await waitFor(() => {
      expect(within(row).getByText('Diesel factor')).toBeInTheDocument();
    });
    expect(screen.queryByText('No matching factor')).not.toBeInTheDocument();
  });

  it('shows tracked metric guidance for water rows', async () => {
    renderTable();

    const row = await addEmptyRow();
    await userEvent.selectOptions(within(row).getByRole('combobox', { name: /Activity type/i }), 'WATER');

    expect(within(row).getAllByText('Tracked Metric').length).toBeGreaterThan(0);
    expect(within(row).getAllByText('Tracked Metric')).toHaveLength(1);
    expect(within(row).getByText('Not included in totals')).toBeInTheDocument();
    expect(within(row).queryByText('Included in totals')).not.toBeInTheDocument();
    expect(within(row).queryByText('Included in totals.')).not.toBeInTheDocument();
  });

  it('saves water rows as tracked metrics and excluded from GHG totals', async () => {
    renderTable();

    const row = await addEmptyRow();
    await userEvent.selectOptions(
      within(row).getByRole('combobox', { name: /Activity type/i }),
      'WATER',
    );
    await userEvent.type(within(row).getByPlaceholderText('Quantity'), '10');
    await userEvent.click(within(row).getByRole('button', { name: /Save row 1/i }));

    await waitFor(() => {
      expect(createActivityData).toHaveBeenCalledWith(
        expect.objectContaining({
          activityType: 'WATER',
          quantity: 10,
          matchingStatus: 'TRACKED_ONLY',
          reportTreatment: 'TRACKED_ONLY',
          scope: 'TRACKED_METRIC',
          calculationStatus: 'TRACKED_ONLY',
          calculatedEmissionsKgCO2e: undefined,
        }),
      );
    });
    expect(within(row).getByText('Saved · Tracked Metric')).toBeInTheDocument();
    expect(within(row).getAllByText('Tracked Metric').length).toBeGreaterThan(0);
    expect(within(row).getByText('Not included in totals')).toBeInTheDocument();
    expect(within(row).queryByText('Included in totals.')).not.toBeInTheDocument();
  });

  it.each([
    ['ELECTRICITY', 'British Columbia', 'Scope 2', 'Electricity - British Columbia - 2025'],
    ['NATURAL_GAS', 'Alberta', 'Scope 1', 'Natural gas combustion - Alberta - 2026 - volume'],
    ['GASOLINE', '', 'Scope 1', 'Gasoline factor'],
    ['DIESEL', '', 'Scope 1', 'Diesel factor'],
    ['HOTEL', '', 'Scope 3', 'Business Travel - Accommodation factor'],
    ['GROUND_TRANSPORT', '', 'Scope 3', 'Ground Transport - Canada - 2025'],
  ])('assigns scope and appropriate eligibility for %s rows', async (activityType, province, scopeLabel, factorName) => {
    if (activityType === 'GROUND_TRANSPORT') {
      vi.mocked(getAllConversionFactors).mockResolvedValueOnce([{
        id: 'reviewed-ground-scope-control', name: factorName, type: 'EMISSION', activityType,
        unit: 'km', inputUnit: 'km', factorValue: .2, resultUnit: 'kgCO2e',
        ...LEGITIMATE_OFFICIAL_FACTOR, sourceYear: 2025, jurisdictionCountry: 'Canada',
        jurisdictionRegion: 'Canada', isSystemDefault: true,
      } as any]);
    }
    renderTable();

    const row = await addEmptyRow();
    await userEvent.selectOptions(
      within(row).getByRole('combobox', { name: /Activity type/i }),
      activityType,
    );
    await userEvent.type(within(row).getByPlaceholderText('Quantity'), '10');


    if (province) {
      await userEvent.selectOptions(
        within(row).getByRole('combobox', {
          name: activityType === 'ELECTRICITY' ? /Province required for electricity records/i : /^Province$/i,
        }),
        province,
      );
    }

    expect(within(row).getByRole('region', { name: 'Calculation preview' })).toBeInTheDocument();
    expect(within(row).getByText(scopeLabel)).toBeInTheDocument();
    if (activityType === 'AIR_TRAVEL') {
      // Manual input has no route metadata: preserve the scientific denial rather than invent a match.
      expect(within(row).getAllByText('Unit needs correction').length).toBeGreaterThan(0);
      expect(within(row).getByText('Not included in totals')).toBeInTheDocument();
      expect(within(row).queryByText(factorName)).not.toBeInTheDocument();
      expect(within(row).queryByText('Ready to save')).not.toBeInTheDocument();
      return;
    }
    expect(within(row).getByText('Ready to save')).toBeInTheDocument();
    expect(within(row).getByText('Included in totals')).toBeInTheDocument();
    expect(within(row).getByText(factorName)).toBeInTheDocument();
  });

  it('keeps electricity province requirements concise until province is selected', async () => {
    renderTable();

    const row = await addEmptyRow();
    await userEvent.selectOptions(within(row).getByRole('combobox', { name: /Activity type/i }), 'ELECTRICITY');
    const provinceSelect = within(row).getByRole('combobox', {
      name: /Province required for electricity records/i,
    });

    expect(within(row).queryByText('Province *')).not.toBeInTheDocument();
    expect(provinceSelect).toHaveDisplayValue('Select province');
    expect(provinceSelect).toBeRequired();
    expect(within(provinceSelect).getByRole('option', { name: 'Alberta' })).toBeInTheDocument();
    expect(
      within(provinceSelect).getByRole('option', { name: 'British Columbia' }),
    ).toBeInTheDocument();
    expect(within(provinceSelect).getByRole('option', { name: 'Ontario' })).toBeInTheDocument();
    expect(within(provinceSelect).queryByRole('option', { name: 'Quebec' })).not.toBeInTheDocument();
    expect(within(provinceSelect).queryByRole('option', { name: 'Nunavut' })).not.toBeInTheDocument();
    expect(within(row).getByText('Province needed')).toBeInTheDocument();
    expect(within(row).getAllByText('Select a province before this electricity record can be calculated.').length).toBeGreaterThan(0);
    expect(within(row).getByText('Not included in totals')).toBeInTheDocument();
    expect(within(row).getByText('Current pilot coverage supports AB, BC, and ON.')).toBeInTheDocument();
    expect(
      screen.queryByText(
        'Imported electricity rows require province-specific factors. Use the bulk action above or edit each imported row before saving.',
      ),
    ).not.toBeInTheDocument();
    expect(screen.queryByText('Import review summary')).not.toBeInTheDocument();
    expect(screen.queryByText(/Bulk set province for selected imported rows/i)).not.toBeInTheDocument();
    expect(within(row).getByText('Electricity records require province and activity year to select the correct location-based factor.')).toBeVisible();
    expect(within(row).getByText('Not included in totals')).toBeInTheDocument();
    expect(within(row).getAllByText('Select a province before this electricity record can be calculated.').length).toBeGreaterThan(0);
  });

  it('shows import review summary and bulk province only for pasted imported rows', async () => {
    renderTable('spreadsheet');

    fireEvent.paste(await screen.findByText('No spreadsheet rows yet.'), {
      clipboardData: {
        getData: () => 'ELECTRICITY\t2026-07-20\t100\tkWh\tCanada\t',
      },
    });

    expect(await screen.findByText('Import review summary')).toBeInTheDocument();
    expect(screen.getByText('1 record found')).toBeInTheDocument();
    expect(screen.getByText('1 missing province')).toBeInTheDocument();
    expect(screen.getByText('Bulk set province for selected imported rows')).toBeInTheDocument();
    expect(
      screen.getByText(
        'Apply a province to selected imported electricity rows that need province-specific factor matching.',
      ),
    ).toBeInTheDocument();

    await userEvent.click(await screen.findByRole('button', { name: /Expand rows needing attention/i }));
    const row = await getActivityRow(1);
    const bulkProvinceSelect = screen.getByRole('combobox', {
      name: /Province to apply to selected electricity records/i,
    });

    expect(within(bulkProvinceSelect).getByRole('option', { name: 'Alberta' })).toBeInTheDocument();
    expect(within(bulkProvinceSelect).getByRole('option', { name: 'Ontario' })).toBeInTheDocument();
    expect(within(bulkProvinceSelect).queryByRole('option', { name: 'Quebec' })).not.toBeInTheDocument();

    await userEvent.selectOptions(
      bulkProvinceSelect,
      'British Columbia',
    );
    await userEvent.click(screen.getByRole('button', { name: 'Apply province' }));

    expect(screen.getByRole('status')).toHaveTextContent('Province applied to imported electricity rows.');
    expect(
      within(row).getByRole('combobox', { name: /Province required for electricity records/i }),
    ).toHaveDisplayValue('British Columbia');
    expect(within(row).queryByText('Province needed')).not.toBeInTheDocument();
    expect(within(row).getByText('Calculated')).toBeInTheDocument();
    expect(
      within(row).getByText('British Columbia electricity factor matched. Using latest available factor year: 2025.'),
    ).toBeInTheDocument();
    expect(within(row).getByText('Electricity - British Columbia - 2025')).toBeInTheDocument();
    expect(within(row).getByText('Scope 2')).toBeInTheDocument();
    expect(within(row).getByText('Included in totals')).toBeInTheDocument();
  });

  it('matches a valid manual electricity row with a legitimate Alberta factor', async () => {
    vi.mocked(getAllConversionFactors).mockResolvedValueOnce([
        {
          id: 'test-approved-electricity-ab',
          name: 'Electricity - Alberta',
          type: 'EMISSION',
          activityType: 'ELECTRICITY',
          inputUnit: 'kWh',
          unit: 'kWh',
          factorValue: 0.12,
          resultUnit: 'kgCO2e',
          ...LEGITIMATE_OFFICIAL_FACTOR,
          sourceYear: 2026,
          jurisdictionCountry: 'Canada',
          jurisdictionRegion: 'Alberta',
          isSystemDefault: true,
          isDefault: true,
          verified: true,
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
      ]);
    renderTable();

    const row = await addEmptyRow();
    await userEvent.selectOptions(
      within(row).getByRole('combobox', { name: /Activity type/i }),
      'ELECTRICITY',
    );
    await userEvent.type(within(row).getByPlaceholderText('Quantity'), '500');
    await userEvent.selectOptions(
      within(row).getByRole('combobox', { name: /Province required for electricity records/i }),
      'Alberta',
    );

    await waitFor(() => {
      expect(within(row).getByText('Ready to save')).toBeInTheDocument();
    });
    expect(within(row).getByText('Electricity - Alberta')).toBeInTheDocument();
    expect(within(row).getByText('Scope 2')).toBeInTheDocument();
    expect(within(row).getByText('Included in totals')).toBeInTheDocument();
    expect(within(row).queryByText('Province needed')).not.toBeInTheDocument();
  });

  it.each([
    ['Alberta', 'Electricity - Alberta - 2025', 'Estimated emissions: 6,625 kg CO₂e'],
    ['British Columbia', 'Electricity - British Columbia - 2025', 'Estimated emissions: 250 kg CO₂e'],
    ['Ontario', 'Electricity - Ontario - 2025', 'Estimated emissions: 1,500 kg CO₂e'],
  ])('uses the 2025 %s electricity factor for a 2026 manual row', async (province, factorName, emissionsText) => {
    renderTable();

    const row = await addEmptyRow();
    await userEvent.selectOptions(
      within(row).getByRole('combobox', { name: /Activity type/i }),
      'ELECTRICITY',
    );
    await userEvent.clear(within(row).getByLabelText('Date'));
    await userEvent.type(within(row).getByLabelText('Date'), '2026-07-20');
    await userEvent.selectOptions(getUnitControl(row), 'kWh');
    await userEvent.type(within(row).getByPlaceholderText('Quantity'), '12500');
    await userEvent.selectOptions(
      within(row).getByRole('combobox', { name: /Province required for electricity records/i }),
      province,
    );

    expect(within(row).getByText('Ready to save')).toBeInTheDocument();
    expect(within(row).getByText(factorName)).toBeInTheDocument();
    expect(within(row).getAllByText(/Using latest available factor year: 2025/i).length).toBeGreaterThan(0);
    expect(within(row).getByText(emissionsText)).toBeInTheDocument();
    expect(within(row).getByText('Included in totals')).toBeInTheDocument();
    expect(within(row).queryByText('No applicable factor')).not.toBeInTheDocument();
  });

  it('matches manually selected Alberta electricity with the latest prior-year factor before quantity is entered', async () => {
    renderTable();

    const row = await addEmptyRow();
    await userEvent.selectOptions(within(row).getByRole('combobox', { name: /Activity type/i }), 'ELECTRICITY');
    await userEvent.selectOptions(
      within(row).getByRole('combobox', { name: /Province required for electricity records/i }),
      'Alberta',
    );

    expect(within(row).getByText('Estimated emissions: Waiting for quantity')).toBeInTheDocument();
    expect(within(row).getByText('Electricity - Alberta - 2025')).toBeInTheDocument();
    expect(within(row).getAllByText(/Using latest available factor year: 2025/i).length).toBeGreaterThan(0);
    expect(within(row).getByText('Estimated emissions: Waiting for quantity')).toBeInTheDocument();
    expect(within(row).getByText('Not included in totals')).toBeInTheDocument();
    expect(within(row).queryByText('No applicable factor')).not.toBeInTheDocument();
    expect(within(row).queryByText('No factor found')).not.toBeInTheDocument();
  });

  it.each(['2025-07-20', '2026-07-20'])('rejects the demo Manual Entry Alberta diagnostic factor for %s without authorization', async (recordDate) => {
    vi.mocked(getAllConversionFactors).mockResolvedValueOnce([
      {
        id: 'factor-electricity-sk-2026',
        name: 'Electricity - Saskatchewan - 2026',
        type: 'EMISSION',
        activityType: 'ELECTRICITY',
        unit: 'kWh',
        value: 0.64,
        resultUnit: 'kgCO2e/kWh',
        sourceAuthority: 'Example inventory agency',
        sourceYear: 2026,
        jurisdiction: 'Saskatchewan',
        isSystemDefault: true,
        isDefault: true,
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
      },
      {
        id: 'cmr75gv6l0007gdjbs0bz4d3j',
        name: 'Electricity - Alberta',
        type: 'EMISSION',
        activityType: 'ELECTRICITY',
        unit: 'kWh',
        factorValue: 0.53,
        resultUnit: 'kgCO2e/kWh',
        ...LEGITIMATE_OFFICIAL_FACTOR,
        sourceYear: 2025,
        jurisdiction: 'Alberta',
        isSystemDefault: true,
        isDefault: true,
        confidenceLevel: 'Demo / Placeholder',
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
      },
    ] as any);
    renderTable();

    const row = await addEmptyRow();
    await userEvent.selectOptions(within(row).getByRole('combobox', { name: /Activity type/i }), 'ELECTRICITY');
    await userEvent.clear(within(row).getByLabelText('Date'));
    await userEvent.type(within(row).getByLabelText('Date'), recordDate);
    await userEvent.selectOptions(getUnitControl(row), 'kWh');
    await userEvent.type(within(row).getByPlaceholderText('Quantity'), '100');
    await userEvent.selectOptions(
      within(row).getByRole('combobox', { name: /Province required for electricity records/i }),
      'Alberta',
    );

    expect(within(row).getByText('No applicable factor', { exact: true })).toBeInTheDocument();
    expect(within(row).queryByText('Ready to save')).not.toBeInTheDocument();
    expect(within(row).queryByText('Estimated emissions: 53 kg CO₂e')).not.toBeInTheDocument();
    // Manual entries may be saved for review, but never as calculated emissions.
    await userEvent.click(within(row).getByRole('button', { name: /Save row 1/i }));
    await waitFor(() => expect(createActivityData).toHaveBeenCalledTimes(1));
    expect(createActivityData).toHaveBeenCalledWith(expect.objectContaining({
      matchingStatus: 'MISSING_FACTOR', calculationStatus: 'MISSING_FACTOR',
      reportTreatment: 'EXCLUDED', calculatedEmissionsKgCO2e: undefined, matchedFactorId: undefined,
    }));
  });

  it('matches exact-year Alberta electricity when factor data uses display labels, province code, and spaced unit text', async () => {
    vi.mocked(getAllConversionFactors).mockResolvedValueOnce([
      {
        id: 'factor-electricity-ab-display',
        name: 'Electricity - Alberta - 2025',
        type: 'EMISSION',
        activityType: 'Electricity',
        unit: ' kWh ',
        factorValue: 0.53,
        resultUnit: 'kgCO2e/kWh',
        ...LEGITIMATE_OFFICIAL_FACTOR,
        sourceYear: 2025,
        jurisdictionCountry: 'Canada',
        jurisdictionRegion: 'AB',
        isSystemDefault: true,
        isDefault: true,
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
      },
    ]);
    renderTable();

    const row = await addEmptyRow();
    await userEvent.selectOptions(
      within(row).getByRole('combobox', { name: /Activity type/i }),
      'ELECTRICITY',
    );
    await userEvent.clear(within(row).getByLabelText('Date'));
    await userEvent.type(within(row).getByLabelText('Date'), '2025-07-20');
    await userEvent.selectOptions(getUnitControl(row), 'kWh');
    await userEvent.selectOptions(
      within(row).getByRole('combobox', { name: /Province required for electricity records/i }),
      'Alberta',
    );

    expect(within(row).getByText('Estimated emissions: Waiting for quantity')).toBeInTheDocument();
    expect(within(row).getByText('Electricity - Alberta - 2025')).toBeInTheDocument();
    expect(within(row).getByText('Estimated emissions: Waiting for quantity')).toBeInTheDocument();
    expect(within(row).getByText('Not included in totals')).toBeInTheDocument();
    expect(within(row).queryByText('No applicable factor')).not.toBeInTheDocument();
  });

  it('saves matched BC electricity records with factor metadata and calculated emissions', async () => {
    vi.mocked(getAllConversionFactors).mockResolvedValueOnce([
      {
        id: 'factor-electricity-bc-2025',
        name: 'Electricity - British Columbia - 2025',
        type: 'EMISSION',
        activityType: 'ELECTRICITY',
        inputUnit: 'kWh',
        unit: 'kWh',
        factorValue: 0.02,
        resultUnit: 'kgCO2e/kWh',
        ...LEGITIMATE_OFFICIAL_FACTOR,
        sourceYear: 2025,
        jurisdictionCountry: 'Canada',
        jurisdictionRegion: 'British Columbia',
        isSystemDefault: true,
        isDefault: true,
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
      },
    ]);
    renderTable();

    const row = await addEmptyRow();
    await userEvent.selectOptions(
      within(row).getByRole('combobox', { name: /Activity type/i }),
      'ELECTRICITY',
    );
    await userEvent.clear(within(row).getByLabelText('Date'));
    await userEvent.type(within(row).getByLabelText('Date'), '2026-07-20');
    await userEvent.type(within(row).getByPlaceholderText('Quantity'), '100');
    await userEvent.selectOptions(
      within(row).getByRole('combobox', { name: /Province required for electricity records/i }),
      'British Columbia',
    );
    await userEvent.click(within(row).getByRole('button', { name: /Save row 1/i }));

    await waitFor(() => {
      expect(createActivityData).toHaveBeenCalledWith(
        expect.objectContaining({
          activityType: 'ELECTRICITY',
          recordDate: '2026-07-20',
          quantity: 100,
          unit: 'kWh',
          jurisdictionRegion: 'British Columbia',
          matchingStatus: 'MATCHED',
          reportTreatment: 'INCLUDED',
          scope: 'SCOPE_2',
          matchedFactorId: 'factor-electricity-bc-2025',
          matchedFactorName: 'Electricity - British Columbia - 2025',
          matchedFactorSourceYear: 2025,
          calculatedEmissionsKgCO2e: 2,
          calculationStatus: 'CALCULATED',
          calculationMessage: 'Proxy factor · Review recommended. No exact 2026 factor was available. The nearest available factor was used for internal review only.',
          notes: expect.stringContaining('Calculated emissions: 2 kgCO2e.'),
        }),
      );
    });
    expect(String(vi.mocked(createActivityData).mock.calls[0][0].notes)).not.toMatch(/No applicable factor|No conversion factor/i);
  });

  it('rejects the Ground Transport pilot estimate without demo authorization', async () => {
    vi.mocked(getAllConversionFactors).mockResolvedValueOnce([{
      id: 'factor-ground-transport', name: 'Ground Transport - Canada - 2025',
      type: 'EMISSION', activityType: 'GROUND_TRANSPORT', unit: 'km', inputUnit: 'km',
      factorValue: 0.2, resultUnit: 'kgCO2e', sourceAuthority: 'CarbonLite', sourceYear: 2025,
      jurisdictionCountry: 'Canada', jurisdictionRegion: 'Canada', confidenceLevel: 'Pilot Estimate',
      verificationStatus: 'Internal Review Required', isSystemDefault: true, isDefault: true,
    } as any]);
    renderTable();

    const row = await addEmptyRow();
    await userEvent.selectOptions(
      within(row).getByRole('combobox', { name: /Activity type/i }),
      'GROUND_TRANSPORT',
    );
    await userEvent.type(within(row).getByPlaceholderText('Quantity'), '100');

    expect(within(row).getByText('No applicable factor', { exact: true })).toBeInTheDocument();
    expect(within(row).queryByText('Ready to save')).not.toBeInTheDocument();
    expect(within(row).queryByText('Estimated emissions: 20 kg CO₂e')).not.toBeInTheDocument();
    // Manual entries may be saved for review, but never as calculated emissions.
    await userEvent.click(within(row).getByRole('button', { name: /Save row 1/i }));
    await waitFor(() => expect(createActivityData).toHaveBeenCalledTimes(1));
    expect(createActivityData).toHaveBeenCalledWith(expect.objectContaining({
      matchingStatus: 'MISSING_FACTOR', calculationStatus: 'MISSING_FACTOR',
      reportTreatment: 'EXCLUDED', calculatedEmissionsKgCO2e: undefined, matchedFactorId: undefined,
    }));
  });

  it('calculates Natural Gas GJ with the reviewed Alberta ECCC factor', async () => {
    renderTable();

    const row = await addEmptyRow();
    await userEvent.clear(within(row).getByLabelText('Date'));
    await userEvent.type(within(row).getByLabelText('Date'), '2026-08-01');
    await userEvent.selectOptions(
      within(row).getByRole('combobox', { name: /Activity type/i }),
      'NATURAL_GAS',
    );
    await userEvent.type(within(row).getByPlaceholderText('Quantity'), '3');
    await userEvent.selectOptions(getUnitControl(row), 'GJ');
    await userEvent.selectOptions(within(row).getByLabelText('Province'), 'Alberta');

    await waitFor(() => {
      expect(within(row).getByText('Ready to save')).toBeInTheDocument();
    });
    expect(within(row).getByText('Natural gas combustion - Alberta - 2026')).toBeInTheDocument();
    expect(within(row).getByText('Scope 1')).toBeInTheDocument();
    expect(within(row).getByText('Included in totals')).toBeInTheDocument();
    expect(within(row).getByText('Estimated emissions: 154.1269 kg CO₂e')).toBeInTheDocument();
    expect(within(row).queryByText('Unit needs correction')).not.toBeInTheDocument();

    await userEvent.click(within(row).getByRole('button', { name: /Save row 1/i }));

    await waitFor(() => {
      expect(createActivityData).toHaveBeenCalledWith(
        expect.objectContaining({
          activityType: 'NATURAL_GAS',
          quantity: 3,
          unit: 'GJ',
          matchingStatus: 'MATCHED',
          calculationStatus: 'CALCULATED',
          reportTreatment: 'INCLUDED',
          scope: 'SCOPE_1',
          matchedFactorName: 'Natural gas combustion - Alberta - 2026',
          matchedFactorValue: 51.3756446991404,
          matchedFactorUnit: 'kgCO2e/GJ',
          factorSelectionReason: 'EXACT_MATCH',
          calculatedEmissionsKgCO2e: 154.1269340974212,
        }),
      );
    });
  });

  it('saves electricity rows missing province as needing attention', async () => {
    renderTable();

    const row = await addEmptyRow();
    await userEvent.selectOptions(within(row).getByRole('combobox', { name: /Activity type/i }), 'ELECTRICITY');
    await userEvent.type(within(row).getByPlaceholderText('Quantity'), '100');
    await userEvent.click(within(row).getByRole('button', { name: /Save row 1/i }));

    await waitFor(() => {
      expect(createActivityData).toHaveBeenCalledWith(
        expect.objectContaining({
          activityType: 'ELECTRICITY',
          quantity: 100,
          jurisdictionRegion: undefined,
          notes: expect.stringContaining('Select a province before this electricity record can be calculated.'),
        }),
      );
    });
    await waitFor(() => {
      expect(within(row).getByText('Requires Review')).toBeInTheDocument();
    });
    const savedPayload = vi.mocked(createActivityData).mock.calls.at(-1)?.[0];
    expect(savedPayload?.notes).not.toContain('MISSING_PROVINCE');
    expect(savedPayload?.notes).not.toContain('excludedFromTotals=true');
    expect(within(row).getAllByText('Select a province before this electricity record can be calculated.').length).toBeGreaterThan(0);
  });

  it('shows activity-specific repair guidance without internal status terminology', async () => {
    vi.mocked(getAllConversionFactors).mockResolvedValueOnce([] as any);
    renderTable();
    const hotelRow = await addEmptyRow();
    await userEvent.selectOptions(within(hotelRow).getByLabelText('Activity type'), 'HOTEL');
    await userEvent.type(within(hotelRow).getByLabelText('Quantity'), '2');
    expect(within(hotelRow).getAllByText('Use room-night, or provide Rooms and Nights.').length).toBeGreaterThan(0);
    expect(hotelRow).not.toHaveTextContent('MISSING_FACTOR');

    const airRow = await addEmptyRow();
    await userEvent.selectOptions(within(airRow).getByLabelText('Activity type'), 'AIR_TRAVEL');
    expect(within(airRow).getAllByText('Provide origin, destination, passengers, and trip type.').length).toBeGreaterThan(0);
    expect(airRow).not.toHaveTextContent('UNIT_MISMATCH');
  });

  it('requires a valid date and positive amount before save', async () => {
    renderTable();

    const row = await addEmptyRow();
    await userEvent.selectOptions(within(row).getByRole('combobox', { name: /Activity type/i }), 'DIESEL');
    await userEvent.clear(within(row).getByPlaceholderText('Quantity'));
    await userEvent.type(within(row).getByPlaceholderText('Quantity'), '0');
    await userEvent.clear(within(row).getByLabelText('Date'));
    await userEvent.click(within(row).getByRole('button', { name: /Save row 1/i }));

    expect(await within(row).findByText(/Quantity must be greater than 0/i)).toBeInTheDocument();
    expect(createActivityData).not.toHaveBeenCalled();
    // Only the primary validation issue is shown. Resolve quantity to exercise the independent date guard.
    await userEvent.clear(within(row).getByPlaceholderText('Quantity'));
    await userEvent.type(within(row).getByPlaceholderText('Quantity'), '10');
    await userEvent.click(within(row).getByRole('button', { name: /Save row 1/i }));
    expect(await within(row).findByText(/Missing date/i)).toBeInTheDocument();
    expect(createActivityData).not.toHaveBeenCalled();
  });

  it('saves a single row from the row action', async () => {
    const onSuccess = vi.fn();
    render(
      <ToastProvider>
        <AppDialogProvider>
          <ExcelInputTable onSuccess={onSuccess} />
        </AppDialogProvider>
      </ToastProvider>,
    );

    const row = await addValidDieselRow('100');
    await userEvent.click(within(row).getByRole('button', { name: /Save row 1/i }));

    await waitFor(() => {
      expect(createActivityData).toHaveBeenCalledWith(
        expect.objectContaining({
          activityType: 'DIESEL',
          quantity: 100,
          unit: 'L',
          sourceType: 'MANUAL',
        }),
      );
    });
    await waitFor(() => {
      expect(within(row).getAllByText('Saved').length).toBeGreaterThan(0);
    });
    expect(within(row).getByRole('button', { name: /Save row 1/i })).toBeDisabled();
    expect(within(row).queryByRole('button', { name: /Remove row 1/i })).not.toBeInTheDocument();
    expect(within(row).getByRole('button', { name: 'Add another entry' })).toBeInTheDocument();
    expect(within(row).getByRole('link', { name: 'View in data records' })).toBeInTheDocument();
    expect(onSuccess).toHaveBeenCalledTimes(1);
  });

  it('confirms the persisted gasoline result and links to the saved record, then clears only that form', async () => {
    vi.mocked(createActivityData).mockImplementationOnce(async (input) => ({
      ...input, id: 'gasoline-50', calculatedEmissionsKgCO2e: '115.50', calculationStatus: 'CALCULATED',
    } as any));
    renderTable();
    const row = await addEmptyRow();
    await userEvent.selectOptions(within(row).getByLabelText('Activity type'), 'GASOLINE');
    await userEvent.type(within(row).getByLabelText('Quantity'), '50');
    expect(within(row).getByRole('region', { name: 'Calculation preview' })).toHaveTextContent('Scope 1');
    expect(within(row).getByText('Estimated emissions: 115.50 kg CO₂e')).toBeVisible();
    expect(within(row).queryByText('Calculated', { exact: true })).not.toBeInTheDocument();
    await userEvent.click(within(row).getByRole('button', { name: /Save row 1/i }));
    const confirmation = await within(row).findByRole('status', { name: 'Manual entry saved' });
    expect(within(confirmation).getByText('Gasoline')).toBeInTheDocument();
    expect(within(confirmation).getByText('50 L')).toBeInTheDocument();
    expect(within(confirmation).getByText('Canada')).toBeInTheDocument();
    expect(within(confirmation).getByText('Calculated')).toBeInTheDocument();
    expect(within(confirmation).getByText('115.50 kgCO2e')).toBeInTheDocument();
    expect(within(confirmation).getByRole('link', { name: 'View in data records' }))
      .toHaveAttribute('href', '/activity-records?recordId=gasoline-50');
    expect(createActivityData).toHaveBeenCalledWith(expect.objectContaining({
      quantity: 50, unit: 'L', scope: 'SCOPE_1', calculatedEmissionsKgCO2e: 115.5,
    }));
    expect(within(row).getByLabelText('Quantity')).toHaveValue(50);
    const otherDraft = await addValidDieselRow('200');
    await userEvent.click(within(confirmation).getByRole('button', { name: 'Add another entry' }));
    expect(screen.queryByRole('status', { name: 'Manual entry saved' })).not.toBeInTheDocument();
    const cleanRow = await getActivityRow(1);
    expect(within(cleanRow).getByLabelText('Quantity')).toHaveValue(null);
    expect(within(cleanRow).getByLabelText('Activity type')).toHaveValue('');
    expect(within(otherDraft).getByLabelText('Quantity')).toHaveValue(200);
    expect(createActivityData).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['MISSING_FACTOR', 'Needs Attention'], ['TRACKED_ONLY', 'Tracked Metric'], ['READY', 'Ready for Calculation'],
  ])('shows persisted %s without inventing emissions', async (calculationStatus, label) => {
    vi.mocked(createActivityData).mockImplementationOnce(async (input) => ({
      ...input, id: 'pending-1', calculationStatus, matchingStatus: null, reportTreatment: null,
      calculatedEmissionsKgCO2e: null, calculatedEmission: null,
    } as any));
    renderTable();
    const row = await addValidDieselRow('100');
    await userEvent.click(within(row).getByRole('button', { name: /Save row 1/i }));
    const confirmation = await within(row).findByRole('status', { name: 'Manual entry saved' });
    expect(within(confirmation).getByText(label)).toBeInTheDocument();
    expect(within(confirmation).queryByText(/kgCO2e/)).not.toBeInTheDocument();
  });

  it('preserves failed input and confirms only the eventual successful retry', async () => {
    vi.mocked(createActivityData).mockRejectedValueOnce(new Error('API unavailable'));
    renderTable();
    const row = await addValidDieselRow('100');
    await userEvent.click(within(row).getByRole('button', { name: /Save row 1/i }));
    await waitFor(() => expect(within(row).getByRole('button', { name: /Save row 1/i })).toBeEnabled());
    expect(screen.queryByRole('status', { name: 'Manual entry saved' })).not.toBeInTheDocument();
    expect(within(row).getByLabelText('Quantity')).toHaveValue(100);
    await userEvent.click(within(row).getByRole('button', { name: /Save row 1/i }));
    expect(await within(row).findByRole('status', { name: 'Manual entry saved' })).toBeInTheDocument();
    expect(createActivityData).toHaveBeenCalledTimes(2); // One rejection, one persisted record.
  });

  it('blocks repeated row saves and Save all while a row request is in flight', async () => {
    let resolveSave!: (record: any) => void;
    vi.mocked(createActivityData).mockImplementationOnce(() => new Promise((resolve) => { resolveSave = resolve; }));
    renderTable();
    const row = await addValidDieselRow('100');
    const save = within(row).getByRole('button', { name: /Save row 1/i });
    fireEvent.click(save);
    fireEvent.click(save);
    fireEvent.click(screen.getByRole('button', { name: 'Save all' }));
    expect(createActivityData).toHaveBeenCalledTimes(1);
    resolveSave({ ...vi.mocked(createActivityData).mock.calls[0][0], id: 'once' });
    expect(await within(row).findByRole('status', { name: 'Manual entry saved' })).toBeInTheDocument();
    expect(screen.getAllByRole('status', { name: 'Manual entry saved' })).toHaveLength(1);
    expect(createActivityData).toHaveBeenCalledTimes(1);
  });

  it('blocks repeated Save all and row saves during a batch request', async () => {
    let resolveSave!: (record: any) => void;
    vi.mocked(createActivityData).mockImplementationOnce(() => new Promise((resolve) => { resolveSave = resolve; }));
    renderTable();
    const row = await addValidDieselRow('100');
    const saveAll = screen.getByRole('button', { name: 'Save all' });
    fireEvent.click(saveAll);
    fireEvent.click(saveAll);
    fireEvent.click(within(row).getByRole('button', { name: /Save row 1/i }));
    expect(createActivityData).toHaveBeenCalledTimes(1);
    resolveSave({ ...vi.mocked(createActivityData).mock.calls[0][0], id: 'batch-once' });
    expect(await within(row).findByRole('status', { name: 'Manual entry saved' })).toBeInTheDocument();
    expect(createActivityData).toHaveBeenCalledTimes(1);
  });

  it('keeps a successful record saved if the summary refresh fails', async () => {
    render(
      <ToastProvider><AppDialogProvider>
        <ExcelInputTable onSuccess={vi.fn().mockRejectedValue(new Error('Refresh unavailable'))} />
      </AppDialogProvider></ToastProvider>,
    );
    const row = await addValidDieselRow('100');
    await userEvent.click(screen.getByRole('button', { name: 'Save all' }));
    expect(await within(row).findByRole('status', { name: 'Manual entry saved' })).toBeInTheDocument();
    expect(await screen.findByRole('dialog', { name: 'Entry saved' })).toBeInTheDocument();
    expect(within(row).getByRole('button', { name: /Save row 1/i })).toBeDisabled();
    expect(createActivityData).toHaveBeenCalledTimes(1);
  });

  it('retains successful Save all rows when a later request fails and skips them on retry', async () => {
    vi.mocked(createActivityData)
      .mockImplementationOnce(async (input) => ({ ...input, id: 'first-saved' } as any))
      .mockRejectedValueOnce(new Error('API unavailable'));
    renderTable();
    const firstRow = await addValidDieselRow('100');
    await addValidDieselRow('200');
    await userEvent.click(screen.getByRole('button', { name: 'Save all' }));
    const dialog = await screen.findByRole('dialog', { name: 'Unable to save records' });
    expect(await within(firstRow).findByRole('status', { name: 'Manual entry saved' })).toBeInTheDocument();
    expect(createActivityData).toHaveBeenCalledTimes(2);
    await userEvent.click(within(dialog).getByRole('button', { name: /OK|Close|Got it/i }));
    await userEvent.click(screen.getByRole('button', { name: 'Save all' }));
    await waitFor(() => expect(screen.getAllByRole('status', { name: 'Manual entry saved' })).toHaveLength(2));
    expect(createActivityData).toHaveBeenCalledTimes(3);
    expect(vi.mocked(createActivityData).mock.calls.map(([input]) => input.quantity)).toEqual([100, 200, 200]);
  });

  it('saves a valid spreadsheet row as an import source while preserving spreadsheet metadata', async () => {
    renderTable('spreadsheet');

    const workbook = XLSX.utils.book_new();
    const worksheet = XLSX.utils.aoa_to_sheet([
      ['Date', 'Activity Type', 'Quantity', 'Unit', 'Country', 'Province', 'Source Reference'],
      [46082, 'Electricity', 980, 'kWh', 'Canada', 'Alberta', 'MARCH-ELEC-001'],
    ]);
    worksheet.A2.z = 'yyyy-mm-dd';
    XLSX.utils.book_append_sheet(workbook, worksheet, 'March');
    const file = new File(
      [XLSX.write(workbook, { bookType: 'xlsx', type: 'array' })],
      'carbonlite_needs_review_test.xlsx',
      { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' },
    );

    await userEvent.upload(document.querySelector('input[type="file"]') as HTMLInputElement, file);
    await userEvent.click(await screen.findByRole('button', { name: /Row 1 · Electricity/i }));
    const row = await screen.findByRole('group', { name: 'Activity row 1' });
    await userEvent.click(within(row).getByRole('button', { name: /Save row 1/i }));

    await waitFor(() => {
      expect(createActivityData).toHaveBeenCalledWith(
        expect.objectContaining({
          activityType: 'ELECTRICITY',
          quantity: 980,
          unit: 'kWh',
          jurisdictionRegion: 'Alberta',
          sourceType: 'IMPORT',
          sourceReference: 'MARCH-ELEC-001',
          sourceFileName: 'carbonlite_needs_review_test.xlsx',
          sourceRow: 2,
        }),
      );
    });
    expect(vi.mocked(createActivityData).mock.calls[0][0].sourceType).not.toBe('EXCEL');
  });

  it('keeps all imported workbook review rows visible before Save all and factor reloads', async () => {
    renderTable('spreadsheet');

    const workbook = XLSX.utils.book_new();
    const worksheet = XLSX.utils.aoa_to_sheet([
      ['CarbonLite March electricity review'],
      [],
      ['Date', 'Type', 'Quantity', 'Unit', 'Province', 'Site', 'Source Reference'],
      ['2026-03-01', 'Electricity', 980, 'kWh', 'Alberta', 'Calgary HQ', 'MARCH-ELEC-001'],
      ['2026-03-02', 'Electricity', 760, 'kWh', '', 'Calgary Warehouse', 'MARCH-ELEC-002'],
    ]);
    XLSX.utils.book_append_sheet(workbook, worksheet, 'March');
    const file = new File(
      [XLSX.write(workbook, { bookType: 'xlsx', type: 'array' })],
      'carbonlite_needs_review_test.xlsx',
      { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' },
    );

    fireEvent.change(document.querySelector('input[type="file"]') as HTMLInputElement, {
      target: { files: [file] },
    });

    await userEvent.click(await screen.findByRole('button', { name: 'Expand all' }));
    const rowA = await screen.findByRole('group', { name: 'Activity row 1' });
    const rowB = await screen.findByRole('group', { name: 'Activity row 2' });
    expect(screen.getAllByRole('group', { name: /Activity row/i })).toHaveLength(2);

    expect(within(rowA).getByDisplayValue('MARCH-ELEC-001')).toBeInTheDocument();
    expect(within(rowB).getByDisplayValue('MARCH-ELEC-002')).toBeInTheDocument();
    expect(within(rowA).getByRole('combobox', { name: /Activity type/i })).toHaveValue('ELECTRICITY');
    expect(within(rowA).getByPlaceholderText('Quantity')).toHaveValue(980);
    expect(within(rowA).getByRole('combobox', { name: /Province required for electricity records/i })).toHaveValue('Alberta');

    await waitFor(() => {
      expect(within(rowA).getByText('Calculated')).toBeInTheDocument();
    });
    expect(within(rowB).getAllByText('Province needed').length).toBeGreaterThan(0);
    expect(within(rowA).queryByText('No applicable factor')).not.toBeInTheDocument();
    expect(within(rowB).queryByText('No applicable factor')).not.toBeInTheDocument();
    expect(saveSpreadsheetReviewRows).not.toHaveBeenCalled();
  });

  it('summarizes collapsed rows, exposes issues, and preserves edits through keyboard and bulk toggles', async () => {
    renderTable('spreadsheet');
    const user = userEvent.setup();
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet([
      ['Date', 'Activity Type', 'Quantity', 'Unit', 'Country', 'Province'],
      ['2026-03-01', 'Electricity', 980, 'kWh', 'Canada', 'Alberta'],
      ['2026-03-02', 'Electricity', 760, 'kWh', 'Canada', ''],
    ]), 'March');
    const file = new File([XLSX.write(workbook, { bookType: 'xlsx', type: 'array' })], 'review.xlsx');
    await user.upload(document.querySelector('input[type="file"]') as HTMLInputElement, file);

    const first = await screen.findByRole('button', { name: /Row 1 · Electricity/i });
    const second = screen.getByRole('button', { name: /Row 2 · Electricity/i });
    expect(first).toHaveTextContent(/980 kWh.*2026-03-01.*Calculated/);
    expect(second).toHaveTextContent(/760 kWh.*2026-03-02.*Province needed/);
    expect(first).toHaveAttribute('aria-expanded', 'false');
    expect(second).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('group', { name: /Activity row/i })).not.toBeInTheDocument();
    expect(within(second.closest('article')!).getByRole('list')).toHaveTextContent(/province/i);

    await user.click(screen.getByRole('button', { name: 'Expand rows needing attention' }));
    expect(second).toHaveAttribute('aria-expanded', 'true');
    expect(first).toHaveAttribute('aria-expanded', 'false');

    first.focus();
    await user.keyboard('{Enter}');
    expect(first).toHaveAttribute('aria-expanded', 'true');
    const quantity = within(await getActivityRow(1)).getByPlaceholderText('Quantity');
    await user.clear(quantity);
    await user.type(quantity, '1000');
    await user.click(screen.getByRole('button', { name: 'Collapse all' }));
    expect(first).toHaveTextContent('1000 kWh');
    expect(first).toHaveAttribute('aria-expanded', 'false');
    expect(second).toHaveAttribute('aria-expanded', 'false');
    await user.click(screen.getByRole('button', { name: 'Expand all' }));
    expect(within(await getActivityRow(1)).getByPlaceholderText('Quantity')).toHaveValue(1000);
    expect(second).toHaveAttribute('aria-expanded', 'true');
    expect(createActivityData).not.toHaveBeenCalled();
  });

  it('ignores stale spreadsheet file parses after a newer file is selected', async () => {
    const onSourceChange = renderSpreadsheetTableWithSourceChange();
    const input = document.querySelector('input[type="file"]') as HTMLInputElement;
    const slowFile = buildWorkbookFile('file-a.xlsx', 'FILE-A-ROW');
    const fastFile = buildWorkbookFile('file-b.xlsx', 'FILE-B-ROW');
    let resolveSlowFile!: (value: ArrayBuffer) => void;
    const slowRead = new Promise<ArrayBuffer>((resolve) => {
      resolveSlowFile = resolve;
    });

    vi.spyOn(slowFile, 'arrayBuffer').mockReturnValue(slowRead);

    fireEvent.change(input, { target: { files: [slowFile] } });
    expect(onSourceChange).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('group', { name: 'Activity row 1' })).not.toBeInTheDocument();

    fireEvent.change(input, { target: { files: [fastFile] } });
    expect(onSourceChange).toHaveBeenCalledTimes(2);
    await userEvent.click(await screen.findByRole('button', { name: /Row 1 · Electricity/i }));
    const currentRow = await screen.findByRole('group', { name: 'Activity row 1' });
    expect(within(currentRow).getByDisplayValue('FILE-B-ROW')).toBeInTheDocument();

    resolveSlowFile(await buildWorkbookFile('file-a.xlsx', 'FILE-A-ROW').arrayBuffer());
    await Promise.resolve();

    expect(screen.queryByDisplayValue('FILE-A-ROW')).not.toBeInTheDocument();
    expect(screen.getByDisplayValue('FILE-B-ROW')).toBeInTheDocument();
  });

  it('marks spreadsheet subtotal rows as ignored and prevents ActivityData creation', async () => {
    renderTable('spreadsheet');

    const workbook = XLSX.utils.book_new();
    const worksheet = XLSX.utils.aoa_to_sheet([
      ['Date', 'Activity Type', 'Quantity', 'Unit', 'Country', 'Province', 'Source Reference', 'Notes'],
      ['TOTAL', '', 2277.4, '', 'Canada', '', 'MARCH-SUBTOTAL-009', 'Subtotal/header-like row - should not kill import'],
    ]);
    XLSX.utils.book_append_sheet(workbook, worksheet, 'March');
    const file = new File(
      [XLSX.write(workbook, { bookType: 'xlsx', type: 'array' })],
      'carbonlite_subtotal_test.xlsx',
      { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' },
    );

    await userEvent.upload(document.querySelector('input[type="file"]') as HTMLInputElement, file);
    await userEvent.click(await screen.findByRole('button', { name: /Row 1 · .*Ignored/i }));
    const row = await screen.findByRole('group', { name: 'Activity row 1' });

    expect(within(row).getByText('Ignored')).toBeInTheDocument();
    expect(within(row).getAllByText('Non-activity row').length).toBeGreaterThan(0);
    expect(within(row).getByRole('button', { name: /Save row 1/i })).toBeDisabled();

    await userEvent.click(screen.getByRole('button', { name: 'Save all' }));
    expect(createActivityData).not.toHaveBeenCalled();
    expect(saveSpreadsheetReviewRows).not.toHaveBeenCalled();
  });

  it('saves multiple rows individually', async () => {
    renderTable();

    const firstRow = await addValidDieselRow('100');
    const secondRow = await addValidDieselRow('200');

    await userEvent.click(within(firstRow).getByRole('button', { name: /Save row 1/i }));
    await userEvent.click(within(secondRow).getByRole('button', { name: /Save row 2/i }));

    await waitFor(() => {
      expect(createActivityData).toHaveBeenCalledTimes(2);
    });
    expect(within(firstRow).getAllByText('Saved').length).toBeGreaterThan(0);
    expect(within(secondRow).getAllByText('Saved').length).toBeGreaterThan(0);
  });

  it('Save all saves unsaved rows and skips already saved rows', async () => {
    renderTable();

    const firstRow = await addValidDieselRow('100');
    await userEvent.click(within(firstRow).getByRole('button', { name: /Save row 1/i }));
    await waitFor(() => {
      expect(createActivityData).toHaveBeenCalledTimes(1);
    });

    await addValidDieselRow('200');
    await userEvent.click(screen.getByRole('button', { name: 'Save all' }));

    await waitFor(() => {
      expect(createActivityData).toHaveBeenCalledTimes(2);
    });
    expect(createActivityData).toHaveBeenLastCalledWith(
      expect.objectContaining({
        activityType: 'DIESEL',
        quantity: 200,
      }),
    );
  });

  it('shows a centered error dialog when Save all fails', async () => {
    vi.mocked(createActivityData).mockRejectedValueOnce(new Error('API unavailable'));
    renderTable();

    await addValidDieselRow('100');
    await userEvent.click(screen.getByRole('button', { name: 'Save all' }));

    const dialog = await screen.findByRole('dialog', { name: 'Unable to save records' });
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(within(dialog).getByText('We could not save these records. Please review the information and try again.')).toBeInTheDocument();
    expect(within(dialog).getByText('Technical details')).toBeInTheDocument();
    expect(window.alert).not.toHaveBeenCalled();
  });

  it('removes an unsaved row', async () => {
    renderTable();

    const row = await addValidDieselRow('100');
    await userEvent.click(within(row).getByRole('button', { name: /Clear draft row 1/i }));

    expect(screen.getByText('No manual activity rows yet.')).toBeInTheDocument();
    expect(createActivityData).not.toHaveBeenCalled();
  });

  it('warns when navigating away with unsaved activity rows', async () => {
    renderTable();

    await addValidDieselRow('100');

    const event = new Event('beforeunload', { cancelable: true });
    const allowed = window.dispatchEvent(event);

    expect(allowed).toBe(false);
  });
});
