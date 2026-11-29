import type { OrganizationAiStatus } from '../../../services/aiAuthorization';
import { ApiError } from '../../../services/api';

export function getAiUnavailableMessage(status: OrganizationAiStatus | null) {
  if (!status) return 'AI authorization could not be checked. Check your connection and try again.';
  if (status.status === 'WITHDRAWN' || status.withdrawnAt) {
    return 'AI document extraction authorization was withdrawn for this organization.';
  }
  if (status.expiresAt && Date.parse(status.expiresAt) <= Date.now()) {
    return 'AI document extraction authorization has expired for this organization.';
  }
  return 'AI document extraction is not enabled for this organization.';
}

export function getExtractionIssue(error: unknown) {
  if (!(error instanceof ApiError)) {
    return { message: 'Extraction did not complete. Check the document before retrying.' };
  }
  const response = error.data as { code?: string } | null;
  if (error.status === 403 && (
    response?.code === 'AI_AUTHORIZATION_REQUIRED' ||
    response?.code === 'AI_REAL_DATA_CONSENT_REQUIRED' ||
    response?.code === 'AI_REAL_DATA_PROCESSING_DISABLED' ||
    response?.code === 'AI_RUNTIME_CONSENT_VERSION_REQUIRED' ||
    response?.code === 'AI_RUNTIME_CONSENT_VERSION_MISMATCH' ||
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
