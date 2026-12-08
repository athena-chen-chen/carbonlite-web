import type { ActivityEventItem } from '../../../src/services/activityEvents';
import type { Page, Route } from '@playwright/test';

const now = '2026-06-13T16:00:00.000Z';

type TestDocument = {
  id: string;
  organizationId?: string | null;
  fileName: string;
  fileUrl: string;
  mimeType: string;
  fileSize: number;
  type: string;
  status: string;
  fileHash?: string | null;
  createdAt: string;
  updatedAt: string;
};

type TestActivity = {
  [key: string]: unknown;
  id: string;
  organizationId: string;
  documentId: string;
  sourceDocumentId: string;
  sourceFileName: string;
  sourceSheetName?: string | null;
  importBatchId: string;
  sourceRow?: string | number | null;
  activityType: string;
  recordDate: string;
  facilityId?: unknown;
  facilityName?: unknown;
  costCad?: unknown;
  quantity: number;
  unit: string;
  jurisdictionCountry: string;
  jurisdictionRegion: string;
  sourceType: string;
  sourceReference: string;
  notes: string;
  createdAt: string;
  updatedAt: string;
};

type TestConversionFactor = {
  id: string;
  organizationId: string | null;
  name: string;
  type: string;
  activityType: string;
  jurisdiction: string;
  unit: string;
  factorValue: number;
  resultUnit: string;
  sourceName: string;
  sourceReference: string;
  sourceAuthority: string;
  sourceDocument: string;
  sourceYear: number;
  sourceUrl: string;
  methodology: string;
  confidenceLevel: string;
  verificationStatus: string;
  verified: boolean;
  applicability?: string;
  emissionBasis?: string;
  notes: string;
  isDefault: boolean;
  isSystemDefault: boolean;
  defaultScope: string;
  createdAt: string;
  updatedAt: string;
};

export type CarbonLiteApiState = {
  workflowEvents: ActivityEventItem[];
  documents: TestDocument[];
  activities: TestActivity[];
  conversionFactors: TestConversionFactor[];
  extractionResults: Record<string, unknown>;
  calculationSummaryOverride?: unknown;
  extractionResponseOverride?: Record<string, unknown>;
  uploadRequests: number;
  extractionRequests: number;
  importRequests: number;
  metricGenerationRequests: number;
  summaryRequests: number;
  documentDeleteRequests: number;
  activityDeleteRequests: number;
  factorCreateRequests: number;
  factorDeleteRequests: number;
  unexpectedRequests: string[];
  // Organization AI authorization, as GET /ai-authorization/status returns it.
  // Answers in aiStatusQueue are used first, one per request, then aiStatus.
  aiStatus: TestAiStatus;
  aiStatusQueue: TestAiStatus[];
  aiStatusRequests: number;
  // POST /ai-authorization/legacy-consent calls; a call enables AI with the legacy basis.
  legacyConsentRequests: number;
  releaseExtraction: () => void;
  extractionResponseGate: Promise<void>;
};

export type TestAiStatus = {
  enabled: boolean;
  status: 'NOT_CONFIGURED' | 'DISABLED' | 'ENABLED' | 'WITHDRAWN';
  provider: 'OPENAI';
  processingScope: 'DOCUMENT_EXTRACTION';
  effectiveAt: string | null;
  expiresAt: string | null;
  withdrawnAt: string | null;
  basis?: 'CUSTOMER_AUTHORIZATION' | 'LEGACY_SELF_SERVICE' | null;
  legacyConsentAvailable?: boolean;
};

export const AI_STATUS_ENABLED: TestAiStatus = {
  enabled: true,
  status: 'ENABLED',
  provider: 'OPENAI',
  processingScope: 'DOCUMENT_EXTRACTION',
  effectiveAt: '2026-11-11T00:00:00.000Z',
  expiresAt: null,
  withdrawnAt: null,
};

export const AI_STATUS_NOT_CONFIGURED: TestAiStatus = {
  enabled: false,
  status: 'NOT_CONFIGURED',
  provider: 'OPENAI',
  processingScope: 'DOCUMENT_EXTRACTION',
  effectiveAt: null,
  expiresAt: null,
  withdrawnAt: null,
};

export function createCarbonLiteApiState(): CarbonLiteApiState {
  let releaseExtraction = () => {};
  const extractionResponseGate = new Promise<void>((resolve) => {
    releaseExtraction = resolve;
  });

  return {
    workflowEvents: [],
    documents: [],
    activities: [],
    conversionFactors: buildSystemConversionFactors(),
    extractionResults: {},
    calculationSummaryOverride: undefined,
    uploadRequests: 0,
    extractionRequests: 0,
    importRequests: 0,
    metricGenerationRequests: 0,
    summaryRequests: 0,
    documentDeleteRequests: 0,
    activityDeleteRequests: 0,
    factorCreateRequests: 0,
    factorDeleteRequests: 0,
    unexpectedRequests: [],
    aiStatus: AI_STATUS_ENABLED,
    aiStatusQueue: [],
    aiStatusRequests: 0,
    legacyConsentRequests: 0,
    releaseExtraction,
    extractionResponseGate,
  };
}

export async function installCarbonLiteApiMock(
  page: Page,
  state: CarbonLiteApiState,
) {
  await page.route('**/api/**', async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname.replace(/^.*\/api/, '');
    const method = request.method();

    if (method === 'OPTIONS') {
      await route.fulfill({ status: 204 });
      return;
    }

    if (method === 'GET' && path === '/documents') {
      await fulfillJson(route, paginated(state.documents));
      return;
    }

    if (method === 'GET' && (path === '/activity-events' || path === '/activity-events/workflow')) {
      const workflowNames = new Set(['DOCUMENT_UPLOADED', 'ACTIVITY_RECORD_IMPORTED', 'REPORT_GENERATED', 'REPORT_EXPORTED_PDF', 'REPORT_EXPORTED_CSV']);
      const items = state.workflowEvents.filter((event) => event.organizationId === 'organization-1' && (path !== '/activity-events/workflow' || workflowNames.has(event.eventName))).sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id));
      await fulfillJson(route, paginated(items));
      return;
    }

    if (method === 'POST' && path === '/ai-authorization/legacy-consent') {
      state.legacyConsentRequests += 1;
      if (!state.aiStatus.legacyConsentAvailable) {
        await fulfillJson(route, { message: 'AI document extraction consent is not available for this organization.' }, 403);
        return;
      }
      state.aiStatus = {
        ...state.aiStatus,
        enabled: true,
        status: 'ENABLED',
        basis: 'LEGACY_SELF_SERVICE',
        effectiveAt: new Date().toISOString(),
        legacyConsentAvailable: false,
      };
      await fulfillJson(route, state.aiStatus);
      return;
    }

    if (method === 'GET' && path === '/ai-authorization/status') {
      state.aiStatusRequests += 1;
      await fulfillJson(route, state.aiStatusQueue.shift() ?? state.aiStatus);
      return;
    }

    if (method === 'GET' && path === '/organization-profile') {
      await fulfillJson(route, {});
      return;
    }

    if (method === 'POST' && path === '/documents/upload') {
      state.uploadRequests += 1;
      const formData = request.postData() ?? '';
      const fileHash = getMultipartField(formData, 'fileHash');
      const uploadedFileName = getMultipartFileName(formData) ?? 'enmax-electricity.csv';
      const existingDocument = fileHash
        ? state.documents.find((document) => document.fileHash === fileHash)
        : undefined;
      if (existingDocument) {
        await fulfillJson(route, {
          duplicate: true,
          existingDocumentId: existingDocument.id,
          existingDocument: {
            id: existingDocument.id,
            fileName: existingDocument.fileName,
            createdAt: existingDocument.createdAt,
            fileHash: existingDocument.fileHash,
          },
          message: 'This file has already been uploaded.',
        }, 409);
        return;
      }
      const document: TestDocument = {
        id: `document-${state.documents.length + 1}`,
        organizationId: 'organization-1',
        fileName: uploadedFileName,
        fileUrl: `/storage/${uploadedFileName}`,
        mimeType: getMimeTypeForFileName(uploadedFileName),
        fileSize: 113,
        type: getDocumentTypeForFileName(uploadedFileName),
        status: 'UPLOADED',
        fileHash,
        createdAt: now,
        updatedAt: now,
      };
      state.documents = [document, ...state.documents];
      appendWorkflowEvent(state, { eventName: 'DOCUMENT_UPLOADED', entityType: 'Document', entityId: document.id, metadata: { sourceFileName: document.fileName } });
      await fulfillJson(route, document, 201);
      return;
    }

    if (method === 'DELETE' && path.startsWith('/documents/')) {
      state.documentDeleteRequests += 1;
      const documentId = path.split('/').pop();
      const document = state.documents.find((item) => item.id === documentId);
      const preservesImportedRecords = document?.status === 'IMPORTED';
      const relatedActivities = state.activities.filter(
        (activity) => activity.sourceDocumentId === documentId,
      );
      const deletedActivityRecords = preservesImportedRecords
        ? 0
        : relatedActivities.length;
      state.documents = state.documents.filter(
        (document) => document.id !== documentId,
      );
      if (!preservesImportedRecords) {
        state.activities = state.activities.filter(
          (activity) => activity.sourceDocumentId !== documentId,
        );
      }
      await fulfillJson(route, {
        deletedDocument: true,
        deletedActivityRecords,
      });
      return;
    }

    if (method === 'POST' && path === '/admin/demo-data/reset') {
      const activityRecordsDeleted = state.activities.length;
      const uploadedDocumentsDeleted = state.documents.length;
      const stagedRowsDeleted = Object.values(state.extractionResults).reduce(
        (total, extraction) => {
          const rows = (extraction as { parsedActivities?: unknown[] }).parsedActivities;
          return total + (Array.isArray(rows) ? rows.length : 0);
        },
        0,
      );
      const importBatchesDeleted = new Set(
        state.activities
          .map((activity) => activity.importBatchId)
          .filter(Boolean),
      ).size;

      state.activities = [];
      state.documents = [];
      state.extractionResults = {};

      await fulfillJson(route, {
        activityRecordsDeleted,
        importBatchesDeleted,
        uploadedDocumentsDeleted,
        stagedRowsDeleted,
        metricsCacheCleared: activityRecordsDeleted,
        resetReports: 0,
      });
      return;
    }

    if (method === 'POST' && path === '/document-extraction/extract') {
      state.extractionRequests += 1;
      await state.extractionResponseGate;
      const input = request.postDataJSON() as { documentId?: string };
      const documentId = String(input.documentId ?? 'document-1');
      const document =
        state.documents.find((item) => item.id === documentId) ??
        state.documents[0];

      if (!document) {
        await fulfillJson(route, { message: 'Document not found.' }, 404);
        return;
      }

      state.documents = state.documents.map((item) =>
        item.id === document.id
          ? {
              ...item,
              status: 'REVIEW_REQUIRED',
              updatedAt: now,
            }
          : item,
      );
      const response = state.extractionResponseOverride ? { ...state.extractionResponseOverride, documentId: document.id } : buildExtractionResponse(document);
      state.extractionResults[document.id] = response;
      await fulfillJson(route, response);
      return;
    }

    if (method === 'GET' && path.startsWith('/document-extraction/')) {
      const documentId = path.split('/').pop() ?? '';
      const result = state.extractionResults[documentId];
      if (!result) {
        await fulfillJson(route, {
          message: 'No extraction results found for this document.',
        }, 404);
        return;
      }
      await fulfillJson(route, result);
      return;
    }

    if (method === 'POST' && path === '/document-extraction/confirm') {
      state.importRequests += 1;
      const input = request.postDataJSON() as {
        documentId?: string;
        importBatchId?: string;
        activities?: Array<Record<string, unknown>>;
      };
      const documentId = String(input.documentId ?? 'document-1');
      const importBatchId = String(input.importBatchId ?? `document-${documentId}`);
      const activities = input.activities?.length ? input.activities : [buildImportedActivity()];
      const existingKeys = new Set(
        state.activities.map((activity) =>
          getActivityRecordImportKey(activity, state.documents),
        ),
      );
      const created: TestActivity[] = [];

      activities.forEach((activity, index) => {
        const normalized = normalizeImportedActivity(activity, {
          id: `activity-${state.activities.length + created.length + 1}`,
          documentId,
          importBatchId,
          index,
        });
        const key = getActivityRecordImportKey(normalized, state.documents);
        if (existingKeys.has(key)) return;
        existingKeys.add(key);
        created.push(normalized);
      });

      state.activities = [...state.activities, ...created];
      if (created.length) appendWorkflowEvent(state, { eventName: 'ACTIVITY_RECORD_IMPORTED', entityType: 'Document', entityId: documentId, metadata: { sourceDocumentId: documentId, sourceFileName: state.documents.find((doc) => doc.id === documentId)?.fileName, importBatchId, createdRecordCount: created.length, trackedMetricCount: created.filter((row) => row.activityType === 'WATER').length, unresolvedRowCount: 0 } });
      state.documents = state.documents.map((document) => ({
        ...document,
        status: created.length > 0 ? 'IMPORTED' : document.status,
        updatedAt: now,
      }));
      await fulfillJson(route, {
        count: created.length,
        createdIds: created.map((activity) => activity.id),
        importBatchId,
        alreadyImported: created.length === 0,
        skippedCount: activities.length - created.length,
        message: created.length === 0 ? 'No new Ready records to import.' : undefined,
      });
      return;
    }

    if (method === 'POST' && path === '/metrics/calculate') {
      state.metricGenerationRequests += 1;
      await fulfillJson(route, {
        count: 1,
        items: [
          {
            activityDataId: 'activity-1',
            metricType: 'CARBON_EMISSION',
            metricResultId: 'metric-1',
            factorId: 'factor-electricity-bc-2026',
            value: '85.6',
            unit: 'kgCO2e',
          },
        ],
      });
      return;
    }

    if (method === 'GET' && path === '/activity-data') {
      await fulfillJson(route, paginated(state.activities));
      return;
    }

    if (method === 'GET' && path === '/spreadsheet-import/review-rows') {
      await fulfillJson(route, { items: [] });
      return;
    }

    if (method === 'DELETE' && path.startsWith('/activity-data/')) {
      state.activityDeleteRequests += 1;
      const activityId = path.split('/').pop();
      const beforeCount = state.activities.length;
      state.activities = state.activities.filter((activity) => activity.id !== activityId);
      await fulfillJson(route, {
        deletedCount: beforeCount - state.activities.length,
      });
      return;
    }

    if (method === 'POST' && path === '/activity-data/bulk-delete') {
      state.activityDeleteRequests += 1;
      const input = request.postDataJSON() as { ids?: unknown[] };
      const ids = new Set((input.ids ?? []).map((id) => String(id)));
      const beforeCount = state.activities.length;
      state.activities = state.activities.filter((activity) => !ids.has(activity.id));
      await fulfillJson(route, {
        deletedCount: beforeCount - state.activities.length,
      });
      return;
    }

    if (
      method === 'GET' &&
      (path === '/metrics/summary' || path === '/metrics/calculation-summary')
    ) {
      state.summaryRequests += 1;
      await fulfillJson(
        route,
        state.calculationSummaryOverride ?? buildCalculationSummary(state.activities, url.searchParams),
      );
      return;
    }

    if (method === 'GET' && path === '/conversion-factors') {
      await fulfillJson(route, paginated(state.conversionFactors));
      return;
    }

    if (method === 'POST' && path === '/conversion-factors') {
      state.factorCreateRequests += 1;
      const input = request.postDataJSON() as Record<string, unknown>;
      const created: TestConversionFactor = {
        id: `factor-custom-${state.factorCreateRequests}`,
        organizationId: 'organization-1',
        name: String(input.name),
        type: String(input.type),
        activityType: String(input.activityType),
        jurisdiction: String(input.jurisdiction ?? ''),
        unit: String(input.unit),
        factorValue: Number(input.factorValue),
        resultUnit: String(input.resultUnit),
        sourceName: String(input.sourceName ?? ''),
        sourceReference: String(input.sourceReference ?? ''),
        sourceAuthority: String(input.sourceAuthority ?? ''),
        sourceDocument: String(input.sourceDocument ?? ''),
        sourceYear: Number(input.sourceYear || 2026),
        sourceUrl: String(input.sourceUrl ?? ''),
        methodology: String(input.methodology ?? ''),
        confidenceLevel: String(input.confidenceLevel ?? ''),
        verificationStatus: String(input.verificationStatus ?? ''),
        verified: Boolean(input.verified),
        notes: String(input.notes ?? ''),
        isDefault: Boolean(input.isDefault),
        isSystemDefault: false,
        defaultScope: String(input.defaultScope ?? ''),
        createdAt: now,
        updatedAt: now,
      };
      state.conversionFactors = [...state.conversionFactors, created];
      await fulfillJson(route, created, 201);
      return;
    }

    if (method === 'DELETE' && path.startsWith('/conversion-factors/')) {
      state.factorDeleteRequests += 1;
      const factorId = path.split('/').pop();
      const deleted = state.conversionFactors.find(
        (factor) => factor.id === factorId,
      );
      state.conversionFactors = state.conversionFactors.filter(
        (factor) => factor.id !== factorId,
      );
      await fulfillJson(route, deleted ?? { id: factorId });
      return;
    }

    if (
      method === 'POST' &&
      (path === '/activity-events' || path === '/audit-logs/client-event')
    ) {
      const input = request.postDataJSON();
      const event = appendWorkflowEvent(state, input);
      await fulfillJson(route, event, 201);
      return;
    }

    state.unexpectedRequests.push(`${method} ${path}`);
    await fulfillJson(route, {
      message: `Unexpected E2E API request: ${method} ${path}`,
    }, 404);
  });
}

function buildImportedActivity(): TestActivity {
  return {
    id: 'activity-1',
    organizationId: 'organization-1',
    documentId: 'document-1',
    sourceDocumentId: 'document-1',
    sourceFileName: 'enmax-electricity.csv',
    importBatchId: 'document-document-1',
    activityType: 'ELECTRICITY',
    recordDate: '2026-05-31',
    quantity: 4280,
    unit: 'kWh',
    jurisdictionCountry: 'Canada',
    jurisdictionRegion: 'British Columbia',
    sourceType: 'AI_EXTRACTION',
    sourceReference: 'enmax-electricity.csv',
    sourceRow: 2,
    notes: 'Imported from document extraction.',
    createdAt: now,
    updatedAt: now,
  };
}

function buildEnmaxActivity(
  id: string,
  activityType: string,
  quantity: number,
  unit: string,
): TestActivity {
  return {
    id,
    organizationId: 'organization-1',
    documentId: 'document-enmax',
    sourceDocumentId: 'document-enmax',
    sourceFileName: 'enmax-utility-bill.csv',
    importBatchId: 'document-document-enmax',
    activityType,
    recordDate: '2025-08-01',
    quantity,
    unit,
    jurisdictionCountry: 'Canada',
    jurisdictionRegion: 'Alberta',
    sourceType: 'AI_EXTRACTION',
    sourceReference: `ENMAX ${activityType.toLowerCase().replace(/_/g, ' ')}`,
    sourceRow: null,
    notes: 'Imported from ENMAX document extraction.',
    createdAt: now,
    updatedAt: now,
  };
}

function buildEnmaxMissingCostSummary() {
  const activities = [
    buildEnmaxActivity('enmax-electricity', 'ELECTRICITY', 358, 'kWh'),
    buildEnmaxActivity('enmax-natural-gas', 'NATURAL_GAS', 3, 'GJ'),
    buildEnmaxActivity('enmax-water', 'WATER', 6, 'm3'),
  ];
  const calculationDetails = [
    buildEnmaxCalculationDetail({
      activityDataId: 'enmax-electricity',
      activityType: 'ELECTRICITY',
      quantity: 358,
      unit: 'kWh',
      emissions: 189.74,
      status: 'CALCULATED',
      costCad: null,
    }),
    buildEnmaxCalculationDetail({
      activityDataId: 'enmax-natural-gas',
      activityType: 'NATURAL_GAS',
      quantity: 3,
      unit: 'GJ',
      emissions: 148.32,
      status: 'CALCULATED',
      costCad: null,
    }),
    buildEnmaxCalculationDetail({
      activityDataId: 'enmax-water',
      activityType: 'WATER',
      quantity: 6,
      unit: 'm3',
      emissions: null,
      status: 'TRACKED_ONLY',
      costCad: null,
    }),
  ];

  return {
    totalsByMetric: [
      {
        metricType: 'CARBON_EMISSION',
        unit: 'kgCO2e',
        totalValue: '338.06',
        count: 2,
      },
    ],
    totalsByFacility: [],
    totalEstimatedEmissionsKgCO2e: 338.06,
    totalRecordsFound: 3,
    recordsInScope: 3,
    recordsCalculated: 2,
    recordsIncluded: 2,
    processedRecords: 2,
    skippedRecords: 1,
    missingFactorCount: 0,
    missingFactorRecords: 0,
    invalidRecordCount: 0,
    dataQualityCoverage: 100,
    skippedReasons: {
      missingFactor: 0,
      invalidQuantity: 0,
      invalidUnit: 0,
      outsideScope: 0,
      outsideDateRange: 0,
      invalidData: 0,
    },
    usageTotals: {
      fuel: 3,
      electricity: 358,
      fuelUnitLabel: 'Grouped by type and unit',
      electricityUnitLabel: 'kWh',
      fuelUsageBreakdown: [
        { activityType: 'NATURAL_GAS', total: 3, unit: 'GJ' },
      ],
    },
    missingFactors: [],
    activities: activities.map((activity) => ({
      ...activity,
      costCad: null,
      costCurrency: null,
    })),
    matchedActivityEmissions: [],
    conversionFactorsUsed: [],
    calculationDetails,
    records: calculationDetails,
  };
}

function buildEnmaxCalculationDetail(input: {
  activityDataId: string;
  activityType: string;
  quantity: number;
  unit: string;
  emissions: number | null;
  status: 'CALCULATED' | 'TRACKED_ONLY';
  costCad: number | null;
}) {
  const trackedOnly = input.status === 'TRACKED_ONLY';
  return {
    activityDataId: input.activityDataId,
    activityType: input.activityType,
    recordDate: '2025-08-01',
    dateEstimated: false,
    reportingYear: 2025,
    jurisdiction: 'Alberta, Canada',
    jurisdictionCountry: 'Canada',
    jurisdictionRegion: 'Alberta',
    activityQuantity: input.quantity,
    activityUnit: input.unit,
    factorId: trackedOnly ? null : `factor-${input.activityType.toLowerCase()}`,
    factorName: trackedOnly ? 'Water usage tracked only' : `${input.activityType} factor`,
    factorValue: trackedOnly ? null : input.emissions && input.quantity ? input.emissions / input.quantity : null,
    factorInputUnit: trackedOnly ? null : input.unit,
    factorResultUnit: trackedOnly ? null : `kgCO2e/${input.unit}`,
    calculatedEmissionsKgCO2e: input.emissions,
    calculationStatus: input.status,
    matchingStatus: trackedOnly ? 'TRACKED_ONLY' : 'MATCHED',
    status: input.status,
    sourceType: 'AI_EXTRACTION',
    sourceReference: `ENMAX ${input.activityType.toLowerCase().replace(/_/g, ' ')}`,
    sourceFileName: 'enmax-utility-bill.csv',
    sourceDocumentId: 'document-enmax',
    costCad: input.costCad,
    costCurrency: null,
  };
}

function normalizeImportedActivity(
  activity: Record<string, unknown>,
  defaults: { id: string; documentId: string; importBatchId: string; index: number },
): TestActivity {
  return {
    ...activity,
    id: defaults.id,
    organizationId: 'organization-1',
    documentId: String(activity.sourceDocumentId ?? activity.documentId ?? defaults.documentId),
    sourceDocumentId: String(activity.sourceDocumentId ?? activity.documentId ?? defaults.documentId),
    sourceFileName: String(activity.sourceFileName ?? 'enmax-electricity.csv'),
    sourceSheetName: activity.sourceSheetName === undefined ? null : String(activity.sourceSheetName),
    importBatchId: String(activity.importBatchId ?? defaults.importBatchId),
    sourceRow: activity.sourceRow as string | number | null | undefined ?? null,
    activityType: String(activity.activityType ?? 'ELECTRICITY'),
    recordDate: String(activity.recordDate ?? '2026-05-31'),
    quantity: Number(activity.quantity ?? 4280),
    unit: String(activity.unit ?? 'kWh'),
    jurisdictionCountry: String(activity.jurisdictionCountry ?? 'Canada'),
    jurisdictionRegion: String(activity.jurisdictionRegion ?? 'Alberta'),
    sourceType: String(activity.sourceType ?? 'AI_EXTRACTION'),
    sourceReference: String(activity.sourceReference ?? activity.sourceFileName ?? 'enmax-electricity.csv'),
    facilityId: activity.facilityId ?? null,
    facilityName: activity.facilityName ?? activity.facility ?? null,
    costCad: activity.costCad ?? null,
    notes: String(activity.notes ?? 'Imported from document extraction.'),
    createdAt: now,
    updatedAt: now,
  };
}

function getActivityRecordImportKey(activity: TestActivity, documents: TestDocument[] = []) {
  const sourceDocument = documents.find((document) => document.id === activity.sourceDocumentId);
  const fileHash = String(sourceDocument?.fileHash ?? '').trim();
  const sourceRow = String(activity.sourceRow ?? '').trim();
  const sourceSheetName = String(activity.sourceSheetName ?? '').trim();
  if (fileHash && sourceRow) return `${fileHash}::sheet:${sourceSheetName}::row:${sourceRow}`;
  if (sourceRow) return `${activity.sourceDocumentId}::sheet:${sourceSheetName}::row:${sourceRow}`;

  return [
    activity.sourceDocumentId,
    activity.sourceReference,
    activity.activityType,
    activity.recordDate,
    activity.quantity,
    activity.unit,
  ].join('::');
}

function buildSystemConversionFactors(): TestConversionFactor[] {
  return [
    buildSystemConversionFactor('BC', 'British Columbia', 0.02),
    buildSystemConversionFactor('ON', 'Ontario', 0.12),
    {
      id: 'factor-ground-transport-ca-2025',
      organizationId: null,
      name: 'Ground Transport - Canada - 2025',
      type: 'EMISSION',
      activityType: 'GROUND_TRANSPORT',
      jurisdiction: 'Canada - National',
      unit: 'km',
      factorValue: 0.2,
      resultUnit: 'kgCO2e',
      sourceName: 'CarbonLite Pilot Estimate',
      sourceReference: 'CarbonLite pilot ground transport estimate',
      sourceAuthority: 'CarbonLite',
      sourceDocument: 'CarbonLite Pilot Ground Transport Estimate 2025',
      sourceYear: 2025,
      sourceUrl: '',
      methodology:
        'Pilot estimate for taxi, rideshare, rental car, mileage, and local business travel distance. Internal review required before formal reporting.',
      confidenceLevel: 'Pilot Estimate',
      verificationStatus: 'Internal Review Required',
      verified: false,
      notes: 'Pilot estimate for Scope 3 ground transport.',
      isDefault: true,
      isSystemDefault: true,
      defaultScope: 'SCOPE_3',
      createdAt: now,
      updatedAt: now,
    },
  ];
}

function buildSystemConversionFactor(
  code: 'BC' | 'ON',
  province: string,
  factorValue: number,
): TestConversionFactor {
  return {
    id: `factor-electricity-${code.toLowerCase()}-2026`,
    organizationId: null,
    name: `Electricity - ${province} - 2026`,
    type: 'EMISSION',
    activityType: 'ELECTRICITY',
    jurisdiction: `${province}, Canada`,
    unit: 'kWh',
    factorValue,
    resultUnit: 'kgCO2e',
    sourceName: 'Example inventory agency',
    sourceReference: 'Published inventory factors',
    sourceAuthority: 'Example inventory agency',
    sourceDocument: 'Published inventory factors',
    sourceYear: 2026,
    sourceUrl: '',
    methodology: 'Quantity multiplied by factor value.',
    confidenceLevel: 'high',
    verificationStatus: 'VERIFIED',
    verified: true,
    applicability: 'CORPORATE_INVENTORY',
    emissionBasis: 'DIRECT_CO2E',
    notes: `Reviewed corporate-inventory factor for ${code}.`,
    isDefault: true,
    isSystemDefault: true,
    defaultScope: 'SCOPE_2',
    createdAt: now,
    updatedAt: now,
  };
}

export function seedImportedDocument(state: CarbonLiteApiState) {
  state.documents = [
    {
      id: 'document-1',
      fileName: 'enmax-electricity.csv',
      fileUrl: '/storage/enmax-electricity.csv',
      mimeType: 'text/csv',
      fileSize: 113,
      type: 'SPREADSHEET',
      status: 'IMPORTED',
      createdAt: now,
      updatedAt: now,
    },
  ];
  state.activities = [buildImportedActivity()];
}

export function seedEnmaxMissingCostReport(state: CarbonLiteApiState) {
  state.documents = [
    {
      id: 'document-enmax',
      fileName: 'enmax-utility-bill.csv',
      fileUrl: '/storage/enmax-utility-bill.csv',
      mimeType: 'text/csv',
      fileSize: 512,
      type: 'SPREADSHEET',
      status: 'IMPORTED',
      createdAt: now,
      updatedAt: now,
    },
  ];
  state.activities = [
    buildEnmaxActivity('enmax-electricity', 'ELECTRICITY', 358, 'kWh'),
    buildEnmaxActivity('enmax-natural-gas', 'NATURAL_GAS', 3, 'GJ'),
    buildEnmaxActivity('enmax-water', 'WATER', 6, 'm3'),
  ];
  state.calculationSummaryOverride = buildEnmaxMissingCostSummary();
}

export function seedFailedDocument(state: CarbonLiteApiState) {
  state.documents = [
    {
      id: 'document-1',
      fileName: 'enmax-electricity.csv',
      fileUrl: '/storage/enmax-electricity.csv',
      mimeType: 'text/csv',
      fileSize: 113,
      type: 'SPREADSHEET',
      status: 'EXTRACTION_FAILED',
      createdAt: now,
      updatedAt: now,
    },
  ];
}

export function seedMissingFileDocument(state: CarbonLiteApiState) {
  state.documents = [
    {
      id: 'document-1',
      fileName: 'old-enmax-electricity.csv',
      fileUrl: '/storage/old-enmax-electricity.csv',
      mimeType: 'text/csv',
      fileSize: 113,
      type: 'SPREADSHEET',
      status: 'FILE_MISSING',
      createdAt: now,
      updatedAt: now,
    },
  ];
}

function buildCalculationSummary(
  allActivities: TestActivity[],
  searchParams = new URLSearchParams(),
) {
  const periodStart = searchParams.get('periodStart');
  const periodEnd = searchParams.get('periodEnd');
  const activities = allActivities.filter((activity) => {
    const date = activity.recordDate.slice(0, 10);
    if (periodStart && date < periodStart) return false;
    if (periodEnd && date > periodEnd) return false;
    return true;
  });
  const hasRecords = activities.length > 0;
  const totalRecordsFound = allActivities.length;
  const records = hasRecords ? activities.length : 0;
  const emissions = hasRecords ? 85.6 : 0;
  const electricity = hasRecords ? 4280 : 0;
  const outsideDateRange = totalRecordsFound - records;

  return {
    totalsByMetric: hasRecords
      ? [
          {
            metricType: 'CARBON_EMISSION',
            unit: 'kgCO2e',
            totalValue: String(emissions),
            count: records,
          },
          {
            metricType: 'ELECTRICITY',
            unit: 'kWh',
            totalValue: String(electricity),
            count: records,
          },
        ]
      : [],
    totalsByFacility: [],
    totalEstimatedEmissionsKgCO2e: emissions,
    totalRecordsFound,
    recordsInScope: records,
    recordsCalculated: records,
    recordsIncluded: records,
    processedRecords: records,
    skippedRecords: outsideDateRange,
    missingFactorCount: 0,
    missingFactorRecords: 0,
    invalidRecordCount: 0,
    dataQualityCoverage: hasRecords ? 100 : 0,
    skippedReasons: {
      missingFactor: 0,
      invalidQuantity: 0,
      invalidUnit: 0,
      outsideScope: 0,
      outsideDateRange,
      invalidData: 0,
    },
    usageTotals: {
      fuel: 0,
      electricity,
      fuelUnitLabel: 'Grouped by type and unit',
      electricityUnitLabel: 'kWh',
      fuelUsageBreakdown: [],
    },
    missingFactors: [],
    activities,
    matchedActivityEmissions: hasRecords
      ? [
          {
            activityDataId: 'activity-1',
            activityType: 'ELECTRICITY',
            quantity: 4280,
            unit: 'kWh',
            estimatedEmissionsKgCO2e: emissions,
            sourceType: 'AI_EXTRACTION',
            sourceReference: 'enmax-electricity.csv',
            notes: 'Imported from document extraction.',
            factorId: 'factor-electricity-bc-2026',
          },
        ]
      : [],
    conversionFactorsUsed: hasRecords
      ? [
          {
            factorId: 'factor-electricity-bc-2026',
            activityType: 'ELECTRICITY',
            factorName: 'Electricity - British Columbia - 2026',
            factorValue: 0.02,
            inputUnit: 'kWh',
            resultUnit: 'kgCO2e',
            jurisdiction: 'British Columbia, Canada',
            reportingYear: 2026,
            sourceAuthority: 'Example inventory agency',
            sourceDocument: 'Published inventory factors',
            sourceUrl: null,
            sourceYear: 2026,
            factorType: 'System',
            verified: true,
            priority: 'VERIFIED_SYSTEM',
          },
        ]
      : [],
    calculationDetails: hasRecords
      ? [
          {
            activityDataId: 'activity-1',
            activityType: 'ELECTRICITY',
            recordDate: '2026-05-31',
            dateEstimated: false,
            reportingYear: 2026,
            jurisdiction: 'British Columbia, Canada',
            jurisdictionCountry: 'Canada',
            jurisdictionRegion: 'British Columbia',
            activityQuantity: 4280,
            activityUnit: 'kWh',
            factorId: 'factor-electricity-bc-2026',
            factorName: 'Electricity - British Columbia - 2026',
            factorValue: 0.02,
            factorInputUnit: 'kWh',
            factorResultUnit: 'kgCO2e',
            factorPriority: 'VERIFIED_SYSTEM',
            factorSource: 'Example inventory agency',
            sourceAuthority: 'Example inventory agency',
            sourceDocument: 'Published inventory factors',
            sourceYear: 2026,
            factorVerified: true,
            factorType: 'System',
            factorDefaultScope: 'SCOPE_2',
            calculatedEmissionsKgCO2e: emissions,
            status: 'CALCULATED',
            sourceType: 'AI_EXTRACTION',
            sourceReference: 'enmax-electricity.csv',
            sourceFileName: 'enmax-electricity.csv',
            sourceDocumentId: 'document-1',
            notes: 'Imported from document extraction.',
          },
        ]
      : [],
  };
}

function paginated<T>(items: T[]) {
  return {
    items,
    page: 1,
    pageSize: 100,
    total: items.length,
    totalPages: 1,
  };
}

function getMultipartField(body: string, fieldName: string) {
  const match = body.match(
    new RegExp(`name="${fieldName}"\\r?\\n\\r?\\n([^\\r\\n-]+)`),
  );
  return match?.[1]?.trim() || null;
}

function getMultipartFileName(body: string) {
  const match = body.match(/name="file";\s*filename="([^"]+)"/);
  return match?.[1]?.trim() || null;
}

function getMimeTypeForFileName(fileName: string) {
  if (/\.pdf$/i.test(fileName)) return 'application/pdf';
  if (/\.csv$/i.test(fileName)) return 'text/csv';
  if (/\.xlsx$/i.test(fileName)) {
    return 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
  }
  if (/\.xls$/i.test(fileName)) return 'application/vnd.ms-excel';
  if (/\.(png)$/i.test(fileName)) return 'image/png';
  if (/\.(jpe?g)$/i.test(fileName)) return 'image/jpeg';
  return 'application/octet-stream';
}

function getDocumentTypeForFileName(fileName: string) {
  if (/\.pdf$/i.test(fileName)) return 'PDF';
  if (/\.(csv|xlsx|xls)$/i.test(fileName)) return 'SPREADSHEET';
  if (/\.(png|jpe?g)$/i.test(fileName)) return 'IMAGE';
  return 'OTHER';
}

function buildExtractionResponse(document: TestDocument) {
  const fileName = document.fileName;
  const lowerFileName = fileName.toLowerCase();
  const parsedActivities =
    lowerFileName.includes('validation-a')
      ? [
          buildExtractedActivity(document, {
            activityType: 'ELECTRICITY',
            quantity: 100,
            unit: 'kWh',
            jurisdictionRegion: '',
            sourceReference: 'FILE-A-ROW',
            sourceRow: 1,
          }),
        ]
      : lowerFileName.includes('validation-b')
      ? [
          buildExtractedActivity(document, {
            activityType: 'NATURAL_GAS',
            quantity: 0,
            unit: 'GJ',
            jurisdictionRegion: 'Alberta',
            sourceReference: 'FILE-B-ROW',
            sourceRow: 1,
          }),
        ]
      : lowerFileName.includes('validation-clean')
      ? [
          buildExtractedActivity(document, {
            activityType: 'ELECTRICITY',
            quantity: 980,
            unit: 'kWh',
            jurisdictionRegion: 'Alberta',
            sourceReference: 'FILE-C-ROW',
            sourceRow: 1,
          }),
        ]
      : [
          buildExtractedActivity(document, {
            activityType: 'ELECTRICITY',
            quantity: 4280,
            unit: 'kWh',
            jurisdictionRegion: 'British Columbia',
            sourceReference: fileName,
            sourceRow: 2,
          }),
        ];

  return {
    documentId: document.id,
    status: 'REVIEW_REQUIRED',
    parsedActivities,
    detectedSourceItems: lowerFileName.includes('enmax')
      ? [
          {
            id: 'detected-waste-recycling',
            type: 'WASTE_AND_RECYCLING',
            label: 'Waste & Recycling',
            classification: 'DETECTED_SOURCE_ITEM',
            importEligibility: 'NOT_IMPORTABLE',
            reason: 'INSUFFICIENT_ACTIVITY_QUANTITY',
            reasonDetail: 'No supported waste quantity was provided.',
            sourceFileName: 'enmax-utility-bill.pdf',
            sourceDocumentId: document.id,
            sourceReference: 'Waste and Recycling',
            servicePeriodStart: '2025-06-17',
            servicePeriodEnd: '2025-07-16',
            serviceDays: 30,
            sourceCostCad: 19.54,
            sourceCostCurrency: 'CAD',
            potentialCategory: 'Waste generated in operations',
            sourceDetails: [
              { label: 'Blue Cart', amountCad: 2.17 },
              { label: 'Black Cart', amountCad: 7.39 },
              { label: 'Green Cart', amountCad: 9.98 },
            ],
          },
        ]
      : [],
    sourceRowCount: parsedActivities.length,
    extractedRowCount: parsedActivities.length,
    possibleMissingRows: 0,
    warning: null,
    extractedAt: now,
  };
}

function buildExtractedActivity(
  document: TestDocument,
  input: {
    activityType: string;
    quantity: number;
    unit: string;
    jurisdictionRegion: string;
    sourceReference: string;
    sourceRow: number;
  },
) {
  return {
    activityType: { value: input.activityType, confidence: 'high' },
    recordDate: { value: '2026-05-31', confidence: 'high' },
    quantity: { value: input.quantity, confidence: 'high' },
    unit: { value: input.unit, confidence: 'high' },
    jurisdictionCountry: { value: 'Canada', confidence: 'high' },
    jurisdictionRegion: { value: input.jurisdictionRegion, confidence: 'high' },
    sourceType: 'AI_EXTRACTION',
    sourceReference: {
      value: input.sourceReference,
      confidence: 'high',
    },
    sourceDocumentId: document.id,
    sourceFileName: document.fileName,
    sourceRow: input.sourceRow,
    notes: { value: '', confidence: 'medium' },
  };
}

async function fulfillJson(route: Route, body: unknown, status = 200) {
  await route.fulfill({
    status,
    contentType: 'application/json',
    body: JSON.stringify(body),
  });
}

function appendWorkflowEvent(state: CarbonLiteApiState, input: Partial<ActivityEventItem>) {
  const event: ActivityEventItem = { ...input, id: `event-${String(state.workflowEvents.length + 1).padStart(5, '0')}`, createdAt: now, organizationId: 'organization-1', userId: 'user-1', eventName: input.eventName ?? 'CLIENT_EVENT' };
  state.workflowEvents.push(event);
  return event;
}
