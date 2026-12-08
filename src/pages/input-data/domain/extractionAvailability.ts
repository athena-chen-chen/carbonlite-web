import type { OrganizationAiStatus } from '../../../services/aiAuthorization';
import { ApiError } from '../../../services/api';

function isWithdrawn(status: OrganizationAiStatus) {
  return status.status === 'WITHDRAWN' || Boolean(status.withdrawnAt);
}

function isExpired(status: OrganizationAiStatus) {
  return Boolean(status.expiresAt && Date.parse(status.expiresAt) <= Date.now());
}

export function getAiUnavailableMessage(status: OrganizationAiStatus | null) {
  if (!status) return 'AI authorization could not be checked. Check your connection and try again.';
  if (isWithdrawn(status)) {
    return 'AI document extraction authorization was withdrawn for this organization.';
  }
  if (isExpired(status)) {
    return 'AI document extraction authorization has expired for this organization.';
  }
  // The backend reports the recorded status separately from whether it is valid now
  // (active customer organization, complete evidence, effective date reached).
  if (status.status === 'ENABLED') {
    return 'AI document extraction is not active for this organization yet.';
  }
  return 'AI document extraction is not enabled for this organization.';
}

// Explains why AI is unavailable and who can change it. Re-checking cannot change any of
// these outcomes without an administrator recording or updating the authorization.
export function getAiUnavailableDetail(
  status: OrganizationAiStatus | null,
  viewer: { platformAdmin: boolean },
) {
  if (!status || status.enabled) return null;
  const nextStep = viewer.platformAdmin
    ? 'Platform administrators can review it under Admin → Pilot reviewers.'
    : 'Contact your CarbonLite administrator.';
  if (isWithdrawn(status) || isExpired(status)) {
    return `A new authorization is needed before documents can be extracted. ${nextStep}`;
  }
  if (status.status === 'ENABLED') {
    const effectiveAt = status.effectiveAt ? Date.parse(status.effectiveAt) : Number.NaN;
    if (Number.isFinite(effectiveAt) && effectiveAt > Date.now()) {
      const date = new Date(effectiveAt).toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' });
      return `The recorded authorization takes effect on ${date}. ${nextStep}`;
    }
    return `An authorization is recorded, but it is not active. The organization must be an active customer with a complete authorization. ${nextStep}`;
  }
  if (status.status === 'DISABLED') {
    return `AI extraction is turned off for this organization. ${nextStep}`;
  }
  return `AI extraction has not been set up for this organization. ${nextStep}`;
}

export function getExtractionIssue(error: unknown) {
  if (!(error instanceof ApiError)) {
    return { message: 'Extraction did not complete. Check the document before retrying.' };
  }
  const response = error.data as { code?: string } | null;
  if (error.status === 403 && (
    response?.code === 'AI_AUTHORIZATION_REQUIRED' ||
    error.technicalMessage === 'AI document extraction is not enabled for this organization. Use manual entry or spreadsheet import instead.'
  )) {
    return { message: 'AI document extraction is not currently authorized for this organization.', authorization: true };
  }
  if (error.status === 403) {
    return { message: 'Your account or organization is not allowed to extract this document.' };
  }
  if (error.code === 'TIMEOUT' || error.status === 504) {
    return { message: 'Extraction timed out. Check the document status before retrying.' };
  }
  if (error.status === 0) {
    return { message: 'The connection was interrupted. Check the document status before retrying.' };
  }
  if (response?.code === 'FILE_SIZE_QUOTA_EXCEEDED' || error.status === 413) {
    return { message: 'This document exceeds the upload size limit. Choose a smaller document.' };
  }
  if (response?.code === 'EXTRACTION_ALREADY_RUNNING') {
    return { message: 'Extraction is already running for this document. Wait for it to finish.' };
  }
  if (response?.code === 'AI_EXTRACTION_DAILY_QUOTA_EXCEEDED') {
    return { message: 'Your organization has reached its daily AI extraction limit. Try again after the daily limit resets, or ask your workspace administrator.' };
  }
  if (response?.code === 'AI_EXTRACTION_PERIOD_QUOTA_EXCEEDED') {
    return { message: 'Your organization has reached its AI extraction limit for the current quota period. Ask your workspace administrator.' };
  }
  if (error.status === 429) {
    return { message: 'A document usage or processing limit was reached. Wait and try again or ask your workspace administrator.' };
  }
  if (error.status === 415 || (error.status === 400 && /unsupported file type/i.test(error.technicalMessage ?? ''))) {
    return { message: 'This document format is not supported. Use a PDF, JPG or PNG, or use spreadsheet import.' };
  }
  if (response?.code === 'AI_PROVIDER_NOT_CONFIGURED') {
    return { message: 'The AI extraction provider is unavailable. Try again later or use a manual workflow.' };
  }
  if (response?.code === 'EXTRACTION_OUTCOME_UNCERTAIN') {
    return { message: 'The extraction outcome could not be confirmed. Check the document status before retrying.' };
  }
  if (error.code === 'FILE_MISSING') {
    return { message: 'The original file is no longer available. Use Upload Again on the document or enter the data manually.' };
  }
  return { message: 'Extraction did not complete. Check the document before retrying.' };
}
