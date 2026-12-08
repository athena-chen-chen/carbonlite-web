import { describe, expect, it } from 'vitest';
import { ApiError } from '../../../services/api';
import { getAiUnavailableDetail, getAiUnavailableMessage, getExtractionIssue } from './extractionAvailability';

describe('document extraction feedback', () => {
  it.each([
    [429, 'HTTP_ERROR', 'EXTRACTION_CONCURRENCY_EXCEEDED', '', 'usage or processing limit'],
    [429, 'HTTP_ERROR', undefined, '', 'usage or processing limit'],
    [429, 'HTTP_ERROR', 'AI_EXTRACTION_DAILY_QUOTA_EXCEEDED', '', 'daily AI extraction limit'],
    [429, 'HTTP_ERROR', 'AI_EXTRACTION_PERIOD_QUOTA_EXCEEDED', '', 'limit for the current quota period'],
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

  it('distinguishes the daily and period AI quota by backend code', () => {
    const daily = getExtractionIssue(new ApiError(429, 'unused', { code: 'AI_EXTRACTION_DAILY_QUOTA_EXCEEDED' }, 'HTTP_ERROR'));
    const period = getExtractionIssue(new ApiError(429, 'unused', { code: 'AI_EXTRACTION_PERIOD_QUOTA_EXCEEDED' }, 'HTTP_ERROR'));
    expect(daily.message).toContain('daily');
    expect(daily.message).not.toContain('quota period');
    expect(period.message).toContain('quota period');
    expect(period.message).not.toContain('daily');
    for (const issue of [daily, period]) {
      expect(issue.message).not.toMatch(/connect|connection/i);
    }
  });

  it('recognizes the Production backend AI denial (403 with message and no code)', () => {
    const productionDenial = 'AI document extraction is not enabled for this organization. Use manual entry or spreadsheet import instead.';
    const issue = getExtractionIssue(new ApiError(
      403,
      'unused',
      { statusCode: 403, message: productionDenial, error: 'Forbidden' },
      'FORBIDDEN',
      productionDenial,
    ));
    expect(issue).toEqual({
      message: 'AI document extraction is not currently authorized for this organization.',
      authorization: true,
    });
  });

  it('describes withdrawn, disabled and not-configured statuses', () => {
    const base = { provider: 'OPENAI', processingScope: 'DOCUMENT_EXTRACTION', effectiveAt: null, expiresAt: null, withdrawnAt: null } as const;
    expect(getAiUnavailableMessage({ ...base, enabled: false, status: 'WITHDRAWN', withdrawnAt: '2026-12-01T00:00:00Z' })).toContain('was withdrawn');
    expect(getAiUnavailableMessage({ ...base, enabled: false, status: 'DISABLED' })).toContain('is not enabled');
    expect(getAiUnavailableMessage({ ...base, enabled: false, status: 'NOT_CONFIGURED' })).toContain('is not enabled');
  });

  it('does not call a recorded but inactive authorization "not enabled"', () => {
    const recorded = {
      enabled: false, status: 'ENABLED', provider: 'OPENAI', processingScope: 'DOCUMENT_EXTRACTION',
      effectiveAt: '2000-01-01T00:00:00Z', expiresAt: null, withdrawnAt: null,
    } as const;
    expect(getAiUnavailableMessage(recorded)).toBe('AI document extraction is not active for this organization yet.');
    expect(getAiUnavailableMessage({ ...recorded, effectiveAt: '2999-01-01T00:00:00Z' }))
      .toBe('AI document extraction is not active for this organization yet.');
  });

  describe('reason and next step', () => {
    const base = { provider: 'OPENAI', processingScope: 'DOCUMENT_EXTRACTION', effectiveAt: null, expiresAt: null, withdrawnAt: null } as const;
    const customer = { platformAdmin: false };
    const admin = { platformAdmin: true };

    it('explains a missing authorization and who can set it up', () => {
      const status = { ...base, enabled: false, status: 'NOT_CONFIGURED' } as const;
      expect(getAiUnavailableDetail(status, customer)).toBe(
        'AI extraction has not been set up for this organization. Contact your CarbonLite administrator.',
      );
      expect(getAiUnavailableDetail(status, admin)).toBe(
        'AI extraction has not been set up for this organization. Platform administrators can review it under Admin → Pilot reviewers.',
      );
    });

    it('explains a disabled authorization', () => {
      expect(getAiUnavailableDetail({ ...base, enabled: false, status: 'DISABLED' }, customer)).toBe(
        'AI extraction is turned off for this organization. Contact your CarbonLite administrator.',
      );
    });

    it('gives the effective date of an authorization that has not started', () => {
      const detail = getAiUnavailableDetail({
        ...base, enabled: false, status: 'ENABLED', effectiveAt: '2999-03-04T12:00:00Z',
      }, customer);
      expect(detail).toMatch(/^The recorded authorization takes effect on .*2999.*\. Contact your CarbonLite administrator\.$/);
    });

    it('explains a recorded authorization that the backend does not accept yet', () => {
      expect(getAiUnavailableDetail({
        ...base, enabled: false, status: 'ENABLED', effectiveAt: '2000-01-01T00:00:00Z',
      }, admin)).toBe(
        'An authorization is recorded, but it is not active. The organization must be an active customer with a complete authorization. Platform administrators can review it under Admin → Pilot reviewers.',
      );
    });

    it('asks for a new authorization after withdrawal or expiry', () => {
      expect(getAiUnavailableDetail({ ...base, enabled: false, status: 'WITHDRAWN', withdrawnAt: '2026-12-01T00:00:00Z' }, customer))
        .toBe('A new authorization is needed before documents can be extracted. Contact your CarbonLite administrator.');
      expect(getAiUnavailableDetail({
        ...base, enabled: false, status: 'ENABLED', effectiveAt: '2000-01-01T00:00:00Z', expiresAt: '2001-01-01T00:00:00Z',
      }, customer)).toBe('A new authorization is needed before documents can be extracted. Contact your CarbonLite administrator.');
    });

    it('adds nothing when the status could not be read or AI is available', () => {
      expect(getAiUnavailableDetail(null, customer)).toBeNull();
      expect(getAiUnavailableDetail({ ...base, enabled: true, status: 'ENABLED', effectiveAt: '2000-01-01T00:00:00Z' }, customer)).toBeNull();
    });
  });

  it('distinguishes an expired grant from a status lookup failure', () => {
    expect(getAiUnavailableMessage({
      enabled: false, status: 'ENABLED', provider: 'OPENAI', processingScope: 'DOCUMENT_EXTRACTION',
      effectiveAt: '2000-01-01T00:00:00Z', expiresAt: '2001-01-01T00:00:00Z', withdrawnAt: null,
    })).toContain('has expired');
    expect(getAiUnavailableMessage(null)).toContain('could not be checked');
  });
});
