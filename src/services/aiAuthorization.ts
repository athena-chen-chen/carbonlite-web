import { apiFetch } from './api';

// Version of the in-app AI consent offered to organizations that existed before the AI
// authorization policy. Synthetic or test documents only; must match the backend constant.
export const LEGACY_AI_CONSENT_VERSION = 'legacy-ai-synthetic-v1';

export type OrganizationAiStatus = {
  enabled: boolean;
  status: 'NOT_CONFIGURED' | 'DISABLED' | 'ENABLED' | 'WITHDRAWN';
  provider: 'OPENAI';
  processingScope: 'DOCUMENT_EXTRACTION';
  effectiveAt: string | null;
  expiresAt: string | null;
  withdrawnAt: string | null;
  // Present from the legacy AI entitlement release onward; older backends omit them.
  basis?: 'CUSTOMER_AUTHORIZATION' | 'LEGACY_SELF_SERVICE' | null;
  legacyConsentAvailable?: boolean;
};

export function getOrganizationAiStatus() {
  return apiFetch<OrganizationAiStatus>('/ai-authorization/status', { cache: 'no-store' });
}

// Records the signed-in user's consent for their own organization and returns its new status.
export function acceptLegacyAiConsent() {
  return apiFetch<OrganizationAiStatus>('/ai-authorization/legacy-consent', {
    method: 'POST',
    body: JSON.stringify({ consentVersion: LEGACY_AI_CONSENT_VERSION, acknowledged: true }),
  });
}
