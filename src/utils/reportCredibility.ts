import { isInventoryFactorEligible, type FactorProvenanceSnapshot } from './factorGovernance';
import type { CalculationAuditDetail } from '../services/metrics';
import { formatEmissionsUnit } from './numberFormatting';
import { getActivityTypeLabel, getFactorDisplayName, normalizeActivityType } from './activityType';
import { formatCredibilityLabel } from './factorCredibility';

export const ELECTRICITY_PILOT_ASSUMPTION =
  'Pilot-stage default electricity factor. Uses jurisdiction-specific electricity factor and latest available prior-year factor where no reporting-year factor exists. Replace with reviewed official factor before formal reporting.';

export const EXACT_YEAR_ELECTRICITY_ASSUMPTION =
  'Jurisdiction-specific electricity factor matched to the activity year; no prior-year fallback was used.';

export const PRIOR_YEAR_ELECTRICITY_ASSUMPTION =
  'Jurisdiction-specific electricity factor from the latest available prior year was used because no exact activity-year factor was available.';

export const REFERENCE_ONLY_RESTRICTION =
  'Reference-only factor; not eligible for corporate-inventory calculation.';

export const SCOPE_3_PILOT_ASSUMPTION =
  'Pilot-stage Scope 3 estimate. Scope 3 calculations can vary by methodology, boundary, and factor source. Consultant review recommended before official reporting.';

export type ReportFactorGovernanceClassification =
  | 'CALCULATION_ELIGIBLE'
  | 'PILOT_STAGE'
  | 'NEEDS_REVIEW';

type ReportFactorGovernanceInput = {
  factorId?: string | null;
  activityType?: string | null;
  jurisdiction?: string | null;
  inputUnit?: string | null;
  resultUnit?: string | null;
  factorVersion?: string | null;
  factorSet?: string | null;
  sourceAuthority?: string | null;
  sourceDocument?: string | null;
  verified?: boolean | null;
  factorStatus?: string | null;
  verificationStatus?: string | null;
  factorProvenance?: FactorProvenanceSnapshot | null;
};

const SCOPE_3_ACTIVITY_TYPES = new Set([
  'AIR_TRAVEL',
  'HOTEL',
  'GROUND_TRANSPORT',
  'SHIPPING',
]);

function normalizeStatus(value?: string | null) {
  return String(value ?? '')
    .trim()
    .replace(/[\s-]+/g, '_')
    .toUpperCase();
}

function cleanText(value?: string | number | null) {
  return String(value ?? '').trim();
}

function normalizeJurisdictionText(value?: string | number | null) {
  return cleanText(value)
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

function isGenericJurisdictionValue(value?: string | number | null) {
  const normalized = normalizeJurisdictionText(value);
  return (
    normalized === 'canada' ||
    normalized === 'national' ||
    normalized === 'canada - national' ||
    normalized === 'canada (generic)' ||
    normalized.includes('generic')
  );
}

function getFileExtension(value?: string | number | null) {
  const text = cleanText(value).toLowerCase();
  const match = text.match(/\.([a-z0-9]+)(?:[?#].*)?$/);
  return match?.[1] ?? '';
}

function sourceLooksLikePdfExtraction(value?: string | number | null) {
  return /pdf\s+extraction|ai\s+extraction/i.test(cleanText(value));
}

function getSafeSourceFileName(value?: string | number | null) {
  const text = cleanText(value);
  if (!text) return '';
  if (/^(undefined|null|not specified)$/i.test(text)) return '';
  if (looksLikeInternalId(text)) return '';

  const fileName = text.split(/[\\/]/).filter(Boolean).pop() ?? text;
  if (looksLikeInternalId(fileName)) return '';

  const embeddedFileName = fileName.match(/([^\\/·]+?\.(?:xlsx|xls|csv|pdf))(?:\b|$)/i)?.[1]?.trim();
  if (embeddedFileName && !looksLikeInternalId(embeddedFileName)) {
    return embeddedFileName;
  }

  return fileName;
}

function isGenericSourceReference(value?: string | number | null) {
  const normalized = cleanText(value)
    .replace(/[\s_-]+/g, ' ')
    .toLowerCase();

  return [
    '',
    'spreadsheet import',
    'ai assisted spreadsheet import',
    'uploaded spreadsheet',
    'uploaded csv import',
    'csv import',
    'pdf extraction',
    'ai extraction',
    'ai assisted pdf extraction',
    'import batch',
    'document import',
  ].includes(normalized);
}

export function looksLikeInternalId(value?: string | number | null) {
  const text = cleanText(value);
  if (!text) return false;

  return (
    /^c[a-z0-9]{20,}$/i.test(text) ||
    /^factor_version_[a-z0-9_-]+$/i.test(text) ||
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(text) ||
    /^(factor|version|fv|cmr)[-_]?[a-z0-9]{10,}$/i.test(text)
  );
}

export type FactorVersionDisplayInput = {
  factorId?: string | null;
  factorVersionId?: string | null;
  factorVersion?: string | number | null;
  sourceDocument?: string | null;
  sourceReference?: string | null;
  sourceAuthority?: string | null;
  methodologyProvenance?: FactorProvenanceSnapshot['methodologyProvenance'];
  factorProvenance?: FactorProvenanceSnapshot | null;
};

/** Legacy keys stored in version fields do not describe a factor revision. */
function isLegacyFactorKey(value: string): boolean {
  // prisma/seed.ts builds this upsert key from source year, unit and region.
  // The ECCC fallback uses its publication/table key as both version and factorSet.
  return /^demo-\d{4}-[a-z0-9]+(?:-[a-z0-9]+)+$/.test(value) || value === 'ECCC_EPR_2025_TABLE_A8';
}

/** Display only: record identifiers and audited legacy keys are never version labels. */
export function getDisplayFactorVersion(input: FactorVersionDisplayInput): string {
  const ids = [input.factorId, input.factorVersionId, input.factorProvenance?.factorId, input.factorProvenance?.factorVersionId];
  for (const candidate of [input.factorVersion, input.factorProvenance?.factorVersion, input.methodologyProvenance?.factorVersion]) {
    const value = String(candidate ?? '').trim();
    if (value && value !== input.sourceDocument && !ids.includes(value) && !looksLikeInternalId(value) && !isLegacyFactorKey(value)) return value;
  }
  return '';
}

export function formatReportFactorVersion(input: FactorVersionDisplayInput) {
  return getDisplayFactorVersion(input) || 'Not specified';
}

export function formatReportFactorSource(input: {
  sourceAuthority?: string | null;
  sourceDocument?: string | null;
}) {
  const sourceDocument = cleanText(input.sourceDocument);
  const sourceAuthority = cleanText(input.sourceAuthority);

  if (sourceDocument && sourceAuthority && sourceDocument !== sourceAuthority) {
    return `${sourceDocument} · ${sourceAuthority}`;
  }

  return sourceDocument || sourceAuthority || 'Source not specified';
}

export function isScope3PilotActivity(activityType?: string | null) {
  const normalized = normalizeActivityType(activityType);
  return Boolean(normalized && SCOPE_3_ACTIVITY_TYPES.has(normalized));
}

function isElectricityActivity(activityType?: string | null) {
  return normalizeActivityType(activityType) === 'ELECTRICITY';
}

export function formatReportAssumptions(input: {
  factorId?: string | null;
  activityType?: string | null;
  assumptions?: string | null;
  factorType?: string | null;
  jurisdiction?: string | null;
  inputUnit?: string | null;
  resultUnit?: string | null;
  factorVersion?: string | null;
  factorSet?: string | null;
  sourceAuthority?: string | null;
  sourceDocument?: string | null;
  factorYear?: number | null;
  sourceYear?: number | null;
  effectiveYear?: number | null;
  reportingYear?: number | null;
  verified?: boolean | null;
  factorStatus?: string | null;
  verificationStatus?: string | null;
  factorSelectionReason?: string | null;
  factorSelectionExplanation?: string | null;
  factorProvenance?: FactorProvenanceSnapshot | null;
}) {
  const direct = cleanText(input.assumptions);

  if (isReferenceOnlyFactor(input)) {
    const methodologyAssumption = direct &&
      !/^none documented$/i.test(direct) &&
      !isLegacyElectricityPilotAssumption(direct)
      ? direct
      : '';
    return methodologyAssumption
      ? `${REFERENCE_ONLY_RESTRICTION} Methodology assumption: ${methodologyAssumption}`
      : REFERENCE_ONLY_RESTRICTION;
  }

  const hasDirectAssumption = direct && !/^none documented$/i.test(direct);
  if (hasDirectAssumption && !isLegacyElectricityPilotAssumption(direct)) return direct;

  if (isElectricityActivity(input.activityType)) {
    if (isExplicitPriorYearMatch(input)) return PRIOR_YEAR_ELECTRICITY_ASSUMPTION;
    if (classifyReportFactorGovernance(input) === 'CALCULATION_ELIGIBLE' && isExactActivityYearMatch(input)) {
      return EXACT_YEAR_ELECTRICITY_ASSUMPTION;
    }
    if (hasDirectAssumption) return direct;
    return ELECTRICITY_PILOT_ASSUMPTION;
  }

  if (isScope3PilotActivity(input.activityType)) {
    return SCOPE_3_PILOT_ASSUMPTION;
  }

  const source = `${input.factorType ?? ''} ${input.sourceAuthority ?? ''} ${input.sourceDocument ?? ''}`.toLowerCase();
  if (source.includes('carbonlite') || source.includes('system')) {
    return 'Pilot-stage CarbonLite default factor. Review source suitability before formal reporting.';
  }

  return 'Assumption not documented. Review recommended before formal reporting.';
}

function isLegacyElectricityPilotAssumption(value: string) {
  const normalized = cleanText(value).replace(/\s+/g, ' ').toLowerCase();
  return normalized === ELECTRICITY_PILOT_ASSUMPTION.toLowerCase() || (
    normalized.includes('pilot-stage default electricity factor') &&
    normalized.includes('prior-year factor') &&
    normalized.includes('replace with reviewed official factor')
  );
}

function getGovernanceApplicability(input: { factorProvenance?: FactorProvenanceSnapshot | null }) {
  return normalizeStatus(input.factorProvenance?.applicability);
}

function isReferenceOnlyFactor(input: { factorProvenance?: FactorProvenanceSnapshot | null; factorStatus?: string | null }) {
  return getGovernanceApplicability(input) === 'REFERENCE_ONLY' || normalizeStatus(input.factorStatus) === 'REFERENCE_ONLY';
}

export function classifyReportFactorGovernance(
  input: ReportFactorGovernanceInput,
): ReportFactorGovernanceClassification {
  const provenance = input.factorProvenance;
  const lifecycle = normalizeStatus(
    input.factorStatus ?? provenance?.factorStatus ?? provenance?.status,
  );
  const verification = normalizeStatus(
    input.verificationStatus ?? provenance?.verificationStatus,
  );
  const explicitlyPilotStage = /(?:^|_)(?:PILOT|DEMO|DRAFT|PLACEHOLDER)(?:_|$)/
    .test(`${lifecycle}_${verification}`);

  if (!provenance) return explicitlyPilotStage ? 'PILOT_STAGE' : 'NEEDS_REVIEW';

  const explicitEligibility = [
    provenance.isCalculationEligible,
    provenance.calculationEligible,
    provenance.isUsableForCalculation,
    provenance.usableForCalculation,
  ];
  // Production backends (ea56547) do not write eligibility flags into the provenance
  // snapshot; like the backend's own inventory rule, only an explicit false excludes.
  const hasCompleteGovernance = Boolean(
    provenance.applicability &&
    provenance.emissionBasis &&
    lifecycle &&
    verification &&
    !explicitEligibility.some((value) => value === false),
  );
  if (!hasCompleteGovernance) return explicitlyPilotStage ? 'PILOT_STAGE' : 'NEEDS_REVIEW';

  const eligible = isInventoryFactorEligible({
    ...provenance,
    factorId: input.factorId ?? provenance.factorId,
    activityType: input.activityType,
    jurisdiction: input.jurisdiction,
    inputUnit: input.inputUnit,
    resultUnit: input.resultUnit,
    factorVersion: input.factorVersion ?? provenance.factorVersion,
    factorSet: input.factorSet,
    sourceAuthority: input.sourceAuthority ?? provenance.sourceAuthority,
    sourceDocument: input.sourceDocument ?? provenance.sourceDocument,
    sourceVersion: provenance.sourceVersion,
    methodologyProvenance: provenance.methodologyProvenance,
    verified: input.verified,
    factorStatus: input.factorStatus ?? provenance.factorStatus ?? provenance.status,
    verificationStatus: input.verificationStatus ?? provenance.verificationStatus,
  });
  if (eligible) return 'CALCULATION_ELIGIBLE';
  return explicitlyPilotStage ? 'PILOT_STAGE' : 'NEEDS_REVIEW';
}

export function reportFactorNeedsReview(input: ReportFactorGovernanceInput) {
  return classifyReportFactorGovernance(input) !== 'CALCULATION_ELIGIBLE';
}

export function isReportFactorPilotStage(input: ReportFactorGovernanceInput) {
  return classifyReportFactorGovernance(input) === 'PILOT_STAGE';
}

function factorYearForReport(input: { factorYear?: number | null; effectiveYear?: number | null; sourceYear?: number | null }) {
  return Number(input.factorYear ?? input.effectiveYear ?? input.sourceYear);
}

function isExplicitPriorYearMatch(input: {
  factorYear?: number | null;
  effectiveYear?: number | null;
  sourceYear?: number | null;
  reportingYear?: number | null;
  factorSelectionReason?: string | null;
  factorSelectionExplanation?: string | null;
}) {
  const factorYear = factorYearForReport(input);
  const reportingYear = Number(input.reportingYear);
  return normalizeStatus(input.factorSelectionReason).includes('PRIOR_YEAR') ||
    (Number.isFinite(factorYear) && Number.isFinite(reportingYear) && factorYear > 0 && factorYear < reportingYear) ||
    /prior[-\s]?year|nearest available|no exact.*year|latest available/i.test(cleanText(input.factorSelectionExplanation));
}

function isExactActivityYearMatch(input: {
  factorYear?: number | null;
  effectiveYear?: number | null;
  sourceYear?: number | null;
  reportingYear?: number | null;
  factorSelectionReason?: string | null;
}) {
  if (normalizeStatus(input.factorSelectionReason).includes('EXACT')) return true;
  const factorYear = factorYearForReport(input);
  const reportingYear = Number(input.reportingYear);
  return Number.isFinite(factorYear) && Number.isFinite(reportingYear) && factorYear > 0 && factorYear === reportingYear;
}

export function formatReportVerification(input: {
  activityType?: string | null;
  verified?: boolean | null;
  factorStatus?: string | null;
  verificationStatus?: string | null;
}) {
  const rawStatus = cleanText(input.factorStatus) || cleanText(input.verificationStatus);
  const normalizedRawStatus = normalizeStatus(rawStatus);

  if (
    isElectricityActivity(input.activityType) &&
    (normalizedRawStatus === 'DRAFT' ||
      normalizedRawStatus.includes('PLACEHOLDER') ||
      normalizedRawStatus.includes('PILOT_DEMO'))
  ) {
    return 'Internal Review Required';
  }

  const status = input.verified
    ? 'Reviewed'
    : formatCredibilityLabel(input.factorStatus) ||
      formatCredibilityLabel(input.verificationStatus) ||
      'Internal Review Required';

  if (isScope3PilotActivity(input.activityType) && !/consultant review recommended/i.test(status)) {
    return `${status} · Consultant Review Recommended`;
  }

  return status;
}

function normalizeFactorDenominator(unit?: string | null) {
  const clean = cleanText(unit);
  const normalized = clean.toLowerCase();

  if (normalized === 'liters' || normalized === 'litres' || normalized === 'liter' || normalized === 'litre') {
    return 'liter';
  }

  if (normalized === 'nights' || normalized === 'night') {
    return 'night';
  }

  if (
    normalized === 'kilometers' ||
    normalized === 'kilometres' ||
    normalized === 'kilometer' ||
    normalized === 'kilometre'
  ) {
    return 'km';
  }

  if (normalized === 'cubic meters' || normalized === 'cubic metres') {
    return 'm3';
  }

  return clean;
}

export function formatReportFactorUnit(resultUnit?: string | null, inputUnit?: string | null) {
  const result = cleanText(resultUnit) || 'kgCO2e';
  const input = normalizeFactorDenominator(inputUnit);

  if (result.includes('/')) {
    const [resultNumerator, resultDenominator] = result.split('/');
    const normalizedDenominator = normalizeFactorDenominator(resultDenominator);
    const displayNumerator = formatEmissionsUnit(resultNumerator);
    return normalizedDenominator ? `${displayNumerator}/${normalizedDenominator}` : displayNumerator;
  }
  if (!input) return formatEmissionsUnit(result);

  return `${formatEmissionsUnit(result)}/${input}`;
}

export function formatReportFactorSummaryVerification(input: {
  activityType?: string | null;
  verified?: boolean | null;
  factorStatus?: string | null;
  verificationStatus?: string | null;
}) {
  const verification = formatReportVerification(input);

  if (/consultant review recommended/i.test(verification)) {
    return 'Consultant Review Recommended';
  }

  return verification;
}

export function formatReportJurisdiction(
  jurisdiction?: string | null,
  country?: string | null,
) {
  const cleanRegion = cleanText(jurisdiction);
  const cleanCountry = cleanText(country);

  if (!cleanRegion && !cleanCountry) return 'Not specified';
  if (!cleanRegion) return cleanCountry;
  if (!cleanCountry) return cleanRegion;
  if (cleanRegion === cleanCountry) return cleanRegion;
  if (cleanRegion.toLowerCase().includes(cleanCountry.toLowerCase())) return cleanRegion;

  return `${cleanRegion}, ${cleanCountry}`;
}

export function isTrackedMetricDetail(
  detail: Pick<
    CalculationAuditDetail,
    | 'activityType'
    | 'status'
    | 'calculationStatus'
    | 'matchingStatus'
    | 'scopeClassification'
    | 'scopeOverride'
    | 'reason'
    | 'notes'
    | 'matchingMessage'
  > & {
    reportTreatment?: string | null;
    scope?: string | null;
    message?: string | null;
  },
) {
  const text = [
    detail.reason,
    detail.notes,
    detail.matchingMessage,
    detail.message,
  ].join(' ');

  return (
    normalizeActivityType(detail.activityType) === 'WATER' ||
    normalizeStatus(detail.status) === 'TRACKED_ONLY' ||
    normalizeStatus(detail.calculationStatus) === 'TRACKED_ONLY' ||
    normalizeStatus(detail.matchingStatus) === 'TRACKED_ONLY' ||
    normalizeStatus(detail.reportTreatment) === 'TRACKED_ONLY' ||
    normalizeStatus(detail.scopeClassification) === 'TRACKED_METRIC' ||
    normalizeStatus(detail.scopeOverride) === 'TRACKED_METRIC' ||
    normalizeStatus(detail.scope) === 'TRACKED_METRIC' ||
    /tracked[-\s]?only|tracked metric|no emission factor required/i.test(text)
  );
}

export function isRecordRequiringCorrection(detail: CalculationAuditDetail) {
  return (
    detail.status !== 'CALCULATED' &&
    detail.status !== 'OUTSIDE_SCOPE' &&
    !isTrackedMetricDetail(detail)
  );
}

export function getCalculationCoverageCounts(calculationDetails: CalculationAuditDetail[] = []) {
  const emissionBearingDetails = calculationDetails.filter(
    (detail) => detail.status !== 'OUTSIDE_SCOPE' && !isTrackedMetricDetail(detail),
  );
  const calculatedRecords = emissionBearingDetails.filter(
    (detail) => detail.status === 'CALCULATED',
  ).length;

  return {
    calculatedRecords,
    eligibleEmissionBearingRecords: emissionBearingDetails.length,
  };
}

export function getTrackedMetricMessage(detail: CalculationAuditDetail) {
  if (normalizeActivityType(detail.activityType) === 'WATER') {
    return 'Water is tracked as an operational metric and excluded from GHG emissions totals unless a reviewed water emissions factor is provided.';
  }

  return `${getActivityTypeLabel(detail.activityType)} is tracked separately and excluded from GHG emissions totals by design.`;
}

export function getTrackedMetricAction() {
  return 'No action required unless emissions factor is provided';
}

export function formatReportSourceType(
  sourceType?: string | null,
  sourceFileName?: string | null,
  sourceReference?: string | null,
) {
  const value = cleanText(sourceType).toUpperCase();
  const extension = getFileExtension(sourceFileName || sourceReference);
  const documentExtracted = value === 'DOCUMENT_AI' || value === 'AI_EXTRACTION';

  if (value === 'MANUAL') return 'Manual Entry';

  if (extension === 'xlsx' || extension === 'xls') return 'Spreadsheet';

  if (extension === 'csv') return 'Spreadsheet';

  if (extension === 'pdf') {
    return 'PDF';
  }

  if (value === 'CSV') return 'Spreadsheet';
  if (value === 'EXCEL' || value === 'SPREADSHEET') return 'Spreadsheet';
  if (value === 'PASTE') return 'Spreadsheet';
  if (value === 'AI-ASSISTED SPREADSHEET IMPORT') return 'Spreadsheet';
  if (value === 'AI-ASSISTED PDF EXTRACTION') return 'PDF';
  if (value === 'AI-ASSISTED IMPORT') return 'Document';
  if (documentExtracted) return 'Document';

  return sourceType ? cleanText(sourceType) : 'Unknown';
}

export function formatReportImportMethod(
  sourceType?: string | null,
  sourceFileName?: string | null,
  sourceReference?: string | null,
) {
  const value = cleanText(sourceType).toUpperCase();
  const extension = getFileExtension(sourceFileName || sourceReference);

  if (value === 'MANUAL') return 'Manual Entry';
  if (
    extension === 'xlsx' ||
    extension === 'xls' ||
    extension === 'csv' ||
    value === 'CSV' ||
    value === 'EXCEL' ||
    value === 'SPREADSHEET' ||
    value === 'AI-ASSISTED SPREADSHEET IMPORT'
  ) {
    return 'File Import';
  }
  if (extension === 'pdf' || value === 'DOCUMENT_AI' || value === 'AI_EXTRACTION' || value === 'AI-ASSISTED PDF EXTRACTION') {
    return 'Document Extraction';
  }
  if (value === 'PASTE') return 'Pasted Spreadsheet Rows';
  if (value === 'AI-ASSISTED IMPORT') return 'Document Extraction';

  return sourceType ? cleanText(sourceType) : 'Unknown';
}

export function formatReportSourceReference(input: {
  sourceReference?: string | null;
  sourceType?: string | null;
  sourceFileName?: string | null;
}) {
  const sourceType = formatReportSourceType(input.sourceType, input.sourceFileName, input.sourceReference);
  if (sourceType === 'Manual Entry') return 'Manual Entry';

  const reference = getSafeSourceFileName(input.sourceReference);
  const sourceFile = getSafeSourceFileName(input.sourceFileName);
  const extension = getFileExtension(sourceFile || reference);

  if (reference && !isGenericSourceReference(reference)) {
    return reference;
  }

  if (sourceFile) {
    return 'Not provided';
  }

  if (sourceType === 'Spreadsheet' || sourceType === 'PDF' || sourceType === 'Document') {
    return 'Not provided';
  }

  if (sourceLooksLikePdfExtraction(input.sourceReference) && (extension === 'xlsx' || extension === 'xls')) {
    return 'Source file unavailable';
  }

  return 'Source information needed';
}

export function getDisplaySourceLabel(input: {
  sourceReference?: string | null;
  sourceType?: string | null;
  sourceFileName?: string | null;
}) {
  const sourceType = formatReportSourceType(input.sourceType, input.sourceFileName, input.sourceReference);
  const sourceFile = getSafeSourceFileName(input.sourceFileName);
  const reference = formatReportSourceReference(input);

  if (sourceType === 'Manual Entry') return 'Manual Entry';
  if (reference && !/^source (file unavailable|review required|information needed)$/i.test(reference)) {
    return `${reference} · ${sourceType}`;
  }
  if (sourceFile) return `${sourceFile} · ${sourceType}`;
  return sourceType;
}

export function formatTraceabilityReviewNote(detail: CalculationAuditDetail) {
  if (isTrackedMetricDetail(detail)) return getTrackedMetricMessage(detail);

  const calculationStatus = normalizeStatus(detail.calculationStatus);
  const matchingStatus = normalizeStatus(detail.matchingStatus);
  const factorSelectionReason = normalizeStatus(detail.factorSelectionReason);
  const factorSelectionExplanation = cleanText(detail.factorSelectionExplanation);
  const recordYear = Number(detail.recordYear ?? detail.reportingYear);
  const factorYear = Number(detail.factorYear ?? detail.sourceYear);
  const usedPriorYear =
    Number.isFinite(recordYear) &&
    Number.isFinite(factorYear) &&
    factorYear > 0 &&
    factorYear < recordYear;
  const activityRegion = cleanText(detail.jurisdictionRegion);
  const factorRegion = cleanText(detail.factorJurisdictionRegion);
  const factorCountry = cleanText(detail.factorJurisdictionCountry);
  const usedGenericJurisdiction =
    factorSelectionReason.includes('GENERIC_JURISDICTION') ||
    (
      Boolean(activityRegion) &&
      !isGenericJurisdictionValue(activityRegion) &&
      (
        isGenericJurisdictionValue(factorRegion) ||
        (!factorRegion && isGenericJurisdictionValue(factorCountry))
      )
    );
  const explanationMentionsPriorYear = /prior[-\s]?year|nearest available|no exact.*year|latest available/i.test(
    factorSelectionExplanation,
  );
  const shouldMentionPriorYear = usedPriorYear || explanationMentionsPriorYear;

  if (matchingStatus === 'MISSING_FACTOR' || detail.status === 'MISSING_FACTOR') {
    if (
      isElectricityActivity(detail.activityType) &&
      /^(alberta|ab)$/i.test(cleanText(detail.jurisdictionRegion))
    ) {
      return 'Not calculated: no approved corporate-inventory electricity factor is available for Alberta. Reference-only factors are not eligible.';
    }
    return 'Factor required before inclusion.';
  }

  if (matchingStatus === 'MISSING_JURISDICTION' || detail.status === 'MISSING_JURISDICTION') {
    return 'Required jurisdiction must be added before inclusion.';
  }

  if (detail.status === 'INVALID_UNIT' || calculationStatus === 'INVALID_UNIT') {
    return 'Unit must match an available factor before inclusion.';
  }

  if (isReferenceOnlyFactor({
    factorProvenance: detail.factorProvenance,
    factorStatus: detail.factorStatus,
  })) {
    return 'Reference-only factor is not eligible for corporate-inventory calculation.';
  }

  if (usedGenericJurisdiction && shouldMentionPriorYear) {
    return 'Canada-generic and prior-year fallback used; review before formal reporting.';
  }
  if (usedGenericJurisdiction) {
    return 'Canada-generic jurisdiction fallback used; review before formal reporting.';
  }
  if (shouldMentionPriorYear) return 'Prior-year factor used; review before formal reporting.';
  if (isScope3PilotActivity(detail.activityType)) {
    return 'Pilot-stage Scope 3 estimate; consultant review recommended before formal reporting.';
  }

  if (factorSourceNeedsReview(detail)) {
    return 'Review factor source before formal reporting.';
  }

  return 'Calculated with matched factor.';
}

function factorSourceNeedsReview(detail: CalculationAuditDetail) {
  return reportFactorNeedsReview({
    factorId: detail.factorId,
    activityType: detail.activityType,
    jurisdiction: detail.jurisdiction,
    inputUnit: detail.factorInputUnit ?? detail.activityUnit,
    resultUnit: detail.factorResultUnit,
    factorVersion: detail.factorVersion,
    factorSet: detail.factorSet,
    sourceAuthority: detail.sourceAuthority ?? detail.factorSource,
    sourceDocument: detail.sourceDocument,
    verified: detail.factorVerified,
    factorStatus: detail.factorStatus,
    verificationStatus: detail.factorVerificationStatus,
    factorProvenance: detail.factorProvenance,
  });
}

export function buildSourceEvidenceNote(input: {
  activity?: {
    sourceTextSnippet?: string | null;
    notes?: string | null;
  };
  detail?: CalculationAuditDetail;
}) {
  const detail = input.detail;
  if (!detail) return input.activity?.sourceTextSnippet || input.activity?.notes || '';

  const calculationStatus = normalizeStatus(detail.calculationStatus);
  const matchingStatus = normalizeStatus(detail.matchingStatus);
  const hasEmissions = Number.isFinite(Number(detail.calculatedEmissionsKgCO2e ?? detail.calculatedEmission));
  const factorName = cleanText(getFactorDisplayName(detail.factorDisplayName || detail.factorName));
  const recordYear = Number(detail.recordYear ?? detail.reportingYear);
  const factorYear = Number(detail.factorYear ?? detail.sourceYear);
  const usedPriorYear =
    Number.isFinite(recordYear) &&
    Number.isFinite(factorYear) &&
    factorYear > 0 &&
    factorYear < recordYear;

  if (
    detail.status === 'CALCULATED' ||
    (calculationStatus === 'CALCULATED' && matchingStatus === 'MATCHED') ||
    (hasEmissions && factorName)
  ) {
    const matched = factorName
      ? `Matched factor: ${factorName}${Number.isFinite(factorYear) && factorYear > 0 ? ` - ${factorYear}` : ''}.`
      : 'Matched to a factor provided by CarbonLite.';
    const yearNote = usedPriorYear
      ? ' Using latest available prior-year factor because no factor was found for the record year.'
      : '';
    return `${matched}${yearNote}`;
  }

  if (isTrackedMetricDetail(detail)) return getTrackedMetricMessage(detail);
  if (matchingStatus === 'MISSING_FACTOR' || detail.status === 'MISSING_FACTOR') {
    return 'No matching emission factor is available for this record.';
  }
  if (matchingStatus === 'MISSING_JURISDICTION' || detail.status === 'MISSING_JURISDICTION') {
    return 'Required jurisdiction information is missing for factor matching.';
  }
  if (detail.status === 'INVALID_UNIT' || calculationStatus === 'INVALID_UNIT') {
    return 'Submitted unit does not match available factor units.';
  }

  return 'Correct this record before calculation.';
}
