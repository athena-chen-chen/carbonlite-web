import { describe, expect, it } from 'vitest';
import { ApiError } from '../../../services/api';
import { getAiUnavailableMessage, getExtractionIssue } from './extractionAvailability';

describe('document extraction feedback', () => {
  it.each([
    [429, 'REQUEST_FAILED', 'EXTRACTION_CONCURRENCY_EXCEEDED', '', 'usage or processing limit'],
    [400, 'BAD_REQUEST', undefined, 'Unsupported file type.', 'format is not supported'],
    [503, 'EXTRACTION_FAILED', 'AI_PROVIDER_NOT_CONFIGURED', '', 'provider is unavailable'],
    [503, 'EXTRACTION_FAILED', 'EXTRACTION_OUTCOME_UNCERTAIN', '', 'outcome could not be confirmed'],
    [0, 'REQUEST_FAILED', undefined, 'sensitive connection payload', 'connection was interrupted'],
    [500, 'EXTRACTION_FAILED', undefined, 'sensitive provider payload', 'Extraction did not complete'],
    [403, 'FORBIDDEN', undefined, '', 'not allowed to extract'],
  ] as const)('uses safe feedback for HTTP %s (%s, %s)', (status, code, backendCode, details, expected) => {
    const issue = getExtractionIssue(new ApiError(status, 'unused', { code: backendCode }, code, details));
    expect(issue.message).toContain(expected);
    expect(issue.message).not.toContain('sensitive');
    expect(issue.message).not.toContain('No document was sent');
  });

  it('distinguishes an expired grant from a status lookup failure', () => {
    expect(getAiUnavailableMessage({
      enabled: false, status: 'ENABLED', provider: 'OPENAI', processingScope: 'DOCUMENT_EXTRACTION',
      effectiveAt: '2000-01-01T00:00:00Z', expiresAt: '2001-01-01T00:00:00Z', withdrawnAt: null,
    })).toContain('has expired');
    expect(getAiUnavailableMessage(null)).toContain('could not be checked');
  });
});
