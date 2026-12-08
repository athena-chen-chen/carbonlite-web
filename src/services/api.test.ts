import {
  FALLBACK_API_BASE_URL,
  getContactEmail,
  getSupportEmail,
  isPublicSignupEnabled,
} from '../config/api';

async function loadApiFetch() {
  vi.resetModules();
  return import('./api');
}

describe('apiFetch authenticated requests', () => {
  beforeEach(() => {
    vi.unstubAllEnvs();
  });

  it('uses VITE_API_BASE_URL when provided', async () => {
    vi.stubEnv('VITE_API_BASE_URL', 'https://carbonlite-api.onrender.com/api');
    const { apiFetch } = await loadApiFetch();
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    await apiFetch('/documents');

    expect(fetchMock).toHaveBeenCalledWith(
      'https://carbonlite-api.onrender.com/api/documents',
      expect.any(Object),
    );
  });

  it('falls back to localhost only when VITE_API_BASE_URL is missing', async () => {
    vi.stubEnv('VITE_API_BASE_URL', '');
    const { apiFetch } = await loadApiFetch();
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    await apiFetch('/documents');

    expect(fetchMock).toHaveBeenCalledWith(
      `${FALLBACK_API_BASE_URL}/documents`,
      expect.any(Object),
    );
  });

  it('attaches Authorization header when token exists', async () => {
    const { apiFetch } = await loadApiFetch();
    localStorage.setItem('accessToken', 'abc123');
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    await apiFetch('/documents');

    expect(fetchMock).toHaveBeenCalledWith(
      `${FALLBACK_API_BASE_URL}/documents`,
      expect.objectContaining({
        headers: expect.objectContaining({
          Authorization: 'Bearer abc123',
          'Content-Type': 'application/json',
        }),
      }),
    );
  });

  it('retains auth and JSON defaults when caller headers include an ingestion mode', async () => {
    const { apiFetch } = await loadApiFetch();
    localStorage.setItem('accessToken', 'mode-token');
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ id: 'activity-1' }), { status: 200 }),
    );

    await apiFetch('/activity-data', {
      method: 'POST',
      body: JSON.stringify({ activityType: 'ELECTRICITY' }),
      headers: { 'X-CarbonLite-Data-Mode': 'REAL_CUSTOMER_DATA' },
    });

    expect(fetchMock).toHaveBeenCalledWith(
      `${FALLBACK_API_BASE_URL}/activity-data`,
      expect.objectContaining({
        method: 'POST',
        headers: {
          Authorization: 'Bearer mode-token',
          'Content-Type': 'application/json',
          'X-CarbonLite-Data-Mode': 'REAL_CUSTOMER_DATA',
        },
      }),
    );
  });

  it('retains auth and caller headers for FormData without forcing JSON content type', async () => {
    const { apiFetch } = await loadApiFetch();
    localStorage.setItem('accessToken', 'upload-token');
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ id: 'document-1' }), { status: 200 }),
    );
    const formData = new FormData();
    formData.append('file', new File(['test'], 'test.pdf', { type: 'application/pdf' }));

    await apiFetch('/documents/upload', {
      method: 'POST',
      body: formData,
      headers: { 'X-CarbonLite-Data-Mode': 'SYNTHETIC_TEST' },
    });

    const [, request] = fetchMock.mock.calls[0];
    expect(request).toMatchObject({ method: 'POST', body: formData });
    expect((request as RequestInit).headers).toEqual({
      Authorization: 'Bearer upload-token',
      'X-CarbonLite-Data-Mode': 'SYNTHETIC_TEST',
    });
    expect((request as RequestInit).headers).not.toHaveProperty('Content-Type');
  });

  it('omits Authorization header when token does not exist', async () => {
    const { apiFetch } = await loadApiFetch();
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    await apiFetch('/documents');

    const [, options] = fetchMock.mock.calls[0];
    expect((options as RequestInit).headers).not.toHaveProperty('Authorization');
  });

  it('uses Bearer token format for protected API calls', async () => {
    const { apiFetch } = await loadApiFetch();
    localStorage.setItem('accessToken', 'protected-token');
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ items: [] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    await apiFetch('/activity-data');

    const [, options] = fetchMock.mock.calls[0];
    expect((options as RequestInit).headers).toMatchObject({
      Authorization: 'Bearer protected-token',
    });
  });

  it('clears auth state and redirects to login on 401', async () => {
    const { apiFetch } = await loadApiFetch();
    localStorage.setItem('accessToken', 'expired-token');
    localStorage.setItem('currentUser', JSON.stringify({ email: 'user@example.com' }));
    const originalLocation = window.location;

    Object.defineProperty(window, 'location', {
      configurable: true,
      value: { href: 'http://localhost/upload' },
    });

    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response('unauthorized', { status: 401 }),
    );

    await expect(apiFetch('/documents')).rejects.toThrow(
      'Your session has expired. Please sign in again.',
    );

    expect(localStorage.getItem('accessToken')).toBeNull();
    expect(localStorage.getItem('currentUser')).toBeNull();
    expect(sessionStorage.getItem('authMessage')).toBe(
      'Your session has expired. Please sign in again.',
    );
    expect(window.location.href).toBe('/login');

    Object.defineProperty(window, 'location', {
      configurable: true,
      value: originalLocation,
    });
  });

  it('shows a friendly error for backend pageSize validation failures', async () => {
    const { apiFetch } = await loadApiFetch();
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response('pageSize must not be greater than 100', { status: 400 }),
    );

    await expect(apiFetch('/activity-data?pageSize=1000')).rejects.toThrow(
      'Too many records were requested. Please refresh and try again.',
    );
  });

  it('does not invalidate the session for non-401 HTTP errors', async () => {
    const { apiFetch } = await loadApiFetch();
    localStorage.setItem('accessToken', 'still-valid-token');
    localStorage.setItem('currentUser', JSON.stringify({ email: 'user@example.com' }));
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ message: 'Validation failed.' }), { status: 400 }),
    );

    await expect(apiFetch('/activity-data')).rejects.toMatchObject({
      status: 400,
      code: 'BAD_REQUEST',
    });

    expect(localStorage.getItem('accessToken')).toBe('still-valid-token');
    expect(localStorage.getItem('currentUser')).toBe(
      JSON.stringify({ email: 'user@example.com' }),
    );
  });

  it('surfaces a safe backend validation message for an ordinary HTTP 400', async () => {
    const { apiFetch } = await loadApiFetch();
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({
          statusCode: 400,
          message: 'Example backend validation message.',
          error: 'Bad Request',
        }),
        { status: 400 },
      ),
    );

    const request = apiFetch('/admin/pilot-reviewers');

    await expect(request).rejects.toMatchObject({
      name: 'ApiError',
      status: 400,
      code: 'BAD_REQUEST',
      message: 'Example backend validation message.',
      technicalMessage: 'Example backend validation message.',
    });
    await expect(request).rejects.not.toThrow(
      'CarbonLite could not connect to the server',
    );
  });

  it('normalizes and surfaces Nest validation-array messages for HTTP 400', async () => {
    const { apiFetch } = await loadApiFetch();
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({
          statusCode: 400,
          message: [
            'property example should not exist',
            'invitationPurpose must be one of the following values: DEMO, CUSTOMER',
          ],
          error: 'Bad Request',
        }),
        { status: 400 },
      ),
    );

    await expect(apiFetch('/admin/pilot-reviewers')).rejects.toMatchObject({
      status: 400,
      code: 'BAD_REQUEST',
      message:
        'property example should not exist, invitationPurpose must be one of the following values: DEMO, CUSTOMER',
    });
  });

  it('does not expose unsafe backend details from an HTTP 400', async () => {
    const { apiFetch } = await loadApiFetch();
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({
          statusCode: 400,
          message: 'Prisma database error with stack trace and token=secret-value',
          error: 'Bad Request',
        }),
        { status: 400 },
      ),
    );

    await expect(apiFetch('/admin/pilot-reviewers')).rejects.toMatchObject({
      status: 400,
      code: 'BAD_REQUEST',
      message:
        'The request could not be completed. Please review the information and try again.',
    });
  });

  it('maps missing extraction previews to a friendly message and internal code', async () => {
    const { apiFetch } = await loadApiFetch();
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response('Cannot GET /api/document-extraction/doc-1', { status: 404 }),
    );

    await expect(apiFetch('/document-extraction/doc-1')).rejects.toMatchObject({
      name: 'ApiError',
      status: 404,
      code: 'EXTRACTION_NOT_FOUND',
      message: 'Preview data is no longer available. Please extract the document again.',
    });
  });

  it('maps missing files to a friendly message and internal code', async () => {
    const { apiFetch } = await loadApiFetch();
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({
          message: 'Uploaded file is no longer available. Please upload it again.',
          error: 'File Missing',
          statusCode: 404,
        }),
        { status: 404 },
      ),
    );

    await expect(apiFetch('/documents/doc-1/download')).rejects.toMatchObject({
      status: 404,
      code: 'FILE_MISSING',
      message: 'The original file is no longer available. Please upload it again.',
    });
  });

  it('maps extraction server errors to a friendly message without endpoint details', async () => {
    const { apiFetch } = await loadApiFetch();
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response('Internal server error at /api/document-extraction/extract', {
        status: 500,
      }),
    );

    await expect(apiFetch('/document-extraction/extract')).rejects.toMatchObject({
      status: 500,
      code: 'EXTRACTION_FAILED',
      message: 'We could not extract data from this file. Please check the file format or try uploading it again.',
    });
  });

  it('maps generic backend 500 errors to a safe user-facing message', async () => {
    const { apiFetch } = await loadApiFetch();
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response('PrismaClientKnownRequestError: Foreign key constraint failed', {
        status: 500,
      }),
    );

    await expect(apiFetch('/activity-data')).rejects.toMatchObject({
      status: 500,
      code: 'SERVER_ERROR',
      message:
        'Something went wrong. Please try again. If the issue continues, contact hello@carbonliteapp.ca.',
      technicalMessage: 'PrismaClientKnownRequestError: Foreign key constraint failed',
    });
  });

  it.each([
    [
      429,
      {
        statusCode: 429,
        code: 'AI_EXTRACTION_DAILY_QUOTA_EXCEEDED',
        message: 'Your organization has reached its daily AI extraction limit.',
        limit: 5,
        remaining: 0,
        resetAt: '2026-12-09T00:00:00.000Z',
      },
      'Your organization has reached its daily AI extraction limit.',
    ],
    [
      429,
      {
        statusCode: 429,
        code: 'AI_EXTRACTION_PERIOD_QUOTA_EXCEEDED',
        message: 'Your organization has reached its AI extraction limit for this quota period.',
        limit: 20,
        remaining: 0,
      },
      'Your organization has reached its AI extraction limit for this quota period.',
    ],
    [
      409,
      { statusCode: 409, message: 'Organization name is ambiguous. Use an email lookup.', error: 'Conflict' },
      'Organization name is ambiguous. Use an email lookup.',
    ],
  ])('does not report an HTTP %s response as a connection failure', async (status, body, expected) => {
    const { apiFetch } = await loadApiFetch();
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify(body), { status }),
    );

    const request = apiFetch('/document-extraction/doc-1/extract');

    await expect(request).rejects.toMatchObject({
      name: 'ApiError',
      status,
      code: 'HTTP_ERROR',
      message: expected,
      data: body,
    });
    await expect(request).rejects.not.toThrow('could not connect');
  });

  it('keeps the quota message through the shared error normalization used by the upload page', async () => {
    const { apiFetch } = await loadApiFetch();
    const { getUserFriendlyErrorMessage } = await import('../utils/userFriendlyErrors');
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({
          statusCode: 429,
          code: 'AI_EXTRACTION_DAILY_QUOTA_EXCEEDED',
          message: 'Your organization has reached its daily AI extraction limit.',
          limit: 5,
          remaining: 0,
        }),
        { status: 429 },
      ),
    );

    const error = await apiFetch('/document-extraction/doc-1/extract').catch((caught: unknown) => caught);

    expect(getUserFriendlyErrorMessage(error, 'dataExtraction')).toBe(
      'Your organization has reached its daily AI extraction limit.',
    );
    expect(getUserFriendlyErrorMessage(error, 'unknown')).not.toMatch(/could not connect/i);
  });

  it('does not expose unsafe backend details from an unclassified HTTP status', async () => {
    const { apiFetch } = await loadApiFetch();
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ statusCode: 409, message: 'Unique constraint failed on prisma table' }), { status: 409 }),
    );

    await expect(apiFetch('/documents')).rejects.toMatchObject({
      status: 409,
      code: 'HTTP_ERROR',
      message: 'The request could not be completed. Please review the information and try again.',
    });
  });

  it('maps failed network requests to the shared connection message', async () => {
    const { apiFetch } = await loadApiFetch();
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('ECONNREFUSED localhost:3333'));

    await expect(apiFetch('/activity-data')).rejects.toMatchObject({
      status: 0,
      code: 'REQUEST_FAILED',
      message: 'CarbonLite could not connect to the server. Please check your connection and try again.',
      technicalMessage: 'ECONNREFUSED localhost:3333',
    });
  });

  it('maps pilot reviewer forbidden responses to the read-only message', async () => {
    const { apiFetch } = await loadApiFetch();
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response('Pilot reviewer accounts are read-only', { status: 403 }),
    );

    await expect(apiFetch('/activity-data/record-1')).rejects.toMatchObject({
      status: 403,
      code: 'FORBIDDEN',
      message: 'This account is read-only for pilot review. Editing actions are disabled.',
    });
  });
});

describe('public signup environment gate', () => {
  it('is disabled by default', () => {
    expect(isPublicSignupEnabled({})).toBe(false);
  });

  it('is enabled only for local when explicitly configured', () => {
    expect(
      isPublicSignupEnabled({
        VITE_APP_ENV: 'local',
        VITE_PUBLIC_SIGNUP_ENABLED: 'true',
      } as Partial<ImportMetaEnv>),
    ).toBe(true);
    expect(
      isPublicSignupEnabled({
        VITE_APP_ENV: 'pilot',
        VITE_PUBLIC_SIGNUP_ENABLED: 'true',
      } as Partial<ImportMetaEnv>),
    ).toBe(false);
    expect(
      isPublicSignupEnabled({
        VITE_APP_ENV: 'production',
        VITE_PUBLIC_SIGNUP_ENABLED: 'true',
      } as Partial<ImportMetaEnv>),
    ).toBe(false);
  });
});

describe('contact email config', () => {
  it('uses configured contact email when present', () => {
    expect(
      getContactEmail({
        VITE_CONTACT_EMAIL: 'help@carbonliteapp.ca',
      } as Partial<ImportMetaEnv>),
    ).toBe('help@carbonliteapp.ca');
  });

  it('falls back to the legacy CarbonLite email when not configured', () => {
    expect(getContactEmail({})).toBe('help@carbonliteapp.ca');
  });
});

describe('support email config', () => {
  it('uses configured support email when present', () => {
    expect(
      getSupportEmail({
        VITE_SUPPORT_EMAIL: 'support@carbonliteapp.ca',
        VITE_CONTACT_EMAIL: 'contact@carbonliteapp.ca',
      } as Partial<ImportMetaEnv>),
    ).toBe('support@carbonliteapp.ca');
  });

  it('falls back to contact email before the default support address', () => {
    expect(
      getSupportEmail({
        VITE_CONTACT_EMAIL: 'contact@carbonliteapp.ca',
      } as Partial<ImportMetaEnv>),
    ).toBe('contact@carbonliteapp.ca');
  });

  it('falls back to the CarbonLite support email when not configured', () => {
    expect(getSupportEmail({})).toBe('hello@carbonliteapp.ca');
  });
});
