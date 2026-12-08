import { useId, useState } from 'react';
import {
  dataHandlingNoticeStyle,
  errorStyle,
  primaryButtonStyle,
} from '../../UploadPage.styles';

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
        AI extraction sends the content of documents you choose to OpenAI to read activity data,
        such as energy or fuel use. CarbonLite does not ask OpenAI to store it.
      </span>
      <span>
        <strong>Upload only synthetic or test documents</strong> — not real bills, invoices or
        documents containing personal, customer or confidential business information.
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
          {`I confirm I am allowed to turn this on for ${organizationLabel} and will upload only synthetic or test documents.`}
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
      <span>Manual entry and spreadsheet import remain available.</span>
    </section>
  );
}
