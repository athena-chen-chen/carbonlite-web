import { useId, useState } from 'react';
import {
  dataHandlingNoticeStyle,
  errorStyle,
  primaryButtonStyle,
} from '../../UploadPage.styles';

// The Founder-confirmed, monitored address for withdrawal requests (2026-12-08). A constant on
// purpose: getSupportEmail() can be overridden by build settings and falls back to another address.
export const LEGACY_AI_SUPPORT_EMAIL = 'carbonliteai@gmail.com';

type Props = {
  organizationName: string | null;
  disabled: boolean;
  onAccept: () => Promise<boolean>;
};

// One-time consent for organizations that existed before the AI authorization policy.
// Accepting records the consent on the server for this organization only; until then no
// document is sent to the AI provider.
export function LegacyAiConsentCard({ organizationName, disabled, onAccept }: Props) {
  const checkboxId = useId();
  const [confirmed, setConfirmed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  const organizationLabel = organizationName?.trim() || 'this organization';

  async function accept() {
    if (!confirmed || saving || disabled) return;
    setSaving(true);
    setFailed(false);
    const accepted = await onAccept().catch(() => false);
    setSaving(false);
    if (!accepted) setFailed(true);
  }

  return (
    <section
      id="document-ai-availability"
      aria-labelledby="legacy-ai-consent-title"
      style={{ ...dataHandlingNoticeStyle, marginBottom: 20 }}
    >
      <strong id="legacy-ai-consent-title">{`Turn on AI document extraction for ${organizationLabel}`}</strong>
      <span>
        <strong>Synthetic or test documents only.</strong> For now, AI extraction may be used only
        with synthetic or test documents. Do not extract real bills, invoices or any document that
        contains personal, customer or confidential business information.
      </span>
      <span>
        <strong>What is sent.</strong> When you choose <em>Extract data</em>, CarbonLite sends the
        whole document you selected (its contents, including text, images and any hidden metadata,
        and its file name) to OpenAI, an AI provider based in the United States, to read activity
        data such as energy or fuel use. Processing may take place outside Canada.
      </span>
      <span>
        <strong>Storage.</strong> CarbonLite sends each request with OpenAI&apos;s storage option
        turned off. OpenAI may still keep request data for a limited time under its own API data
        policies.
      </span>
      <span>
        <strong>AI extraction limits.</strong>{` ${organizationLabel} can make up to 20 AI extraction attempts in each 30-day period and up to 5 per day, one at a time, for files up to 10 MiB. `}
        Every attempt counts, including attempts that fail and retries of the same document.
        Uploading documents, manual entry and spreadsheet import do not use this allowance.
      </span>
      <span>
        <strong>Spreadsheet imports.</strong> Once AI extraction is turned on, each spreadsheet
        import is limited to 500 rows. This limit stays in place if AI extraction is later turned off.
      </span>
      <span>
        <strong>Your choice.</strong> AI extraction is optional. Manual entry, document upload and
        spreadsheet import stay available, including when the AI allowance is used up.
        {` To turn AI extraction off for ${organizationLabel}, email `}
        <a href={`mailto:${LEGACY_AI_SUPPORT_EMAIL}`}>{LEGACY_AI_SUPPORT_EMAIL}</a>.
        {' '}Turning it off stops new AI requests and does not change your documents or data in
        CarbonLite. It cannot recall documents already sent. Once turned off, it cannot be turned
        back on from this page.
      </span>
      <label htmlFor={checkboxId} style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}>
        <input
          id={checkboxId}
          type="checkbox"
          checked={confirmed}
          disabled={saving || disabled}
          onChange={(event) => setConfirmed(event.target.checked)}
        />
        <span>
          {`I am allowed to turn this on for ${organizationLabel}. I understand that documents I extract are sent to OpenAI, and I will use only synthetic or test documents.`}
        </span>
      </label>
      {failed ? (
        <span role="alert" style={errorStyle}>
          AI extraction could not be turned on. Nothing was sent to the AI provider. Try again later.
        </span>
      ) : null}
      <div>
        <button
          type="button"
          style={primaryButtonStyle(!confirmed || saving || disabled)}
          disabled={!confirmed || saving || disabled}
          aria-busy={saving}
          onClick={() => void accept()}
        >
          {saving ? 'Turning on…' : 'Turn on AI extraction'}
        </button>
      </div>
    </section>
  );
}
