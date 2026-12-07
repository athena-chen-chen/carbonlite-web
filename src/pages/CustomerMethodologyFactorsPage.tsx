import { useEffect, useId, useState } from 'react';
import { LinearLoadingIndicator } from '../components/LinearLoadingIndicator';
import { PageHeader } from '../components/PageHeader';
import {
  getCustomerMethodologyFactors,
  type CustomerMethodologyFactor,
} from '../services/conversionFactors';
import { getActivityTypeLabel } from '../utils/activityType';
import { getUserFriendlyErrorMessage } from '../utils/userFriendlyErrors';

export function CustomerMethodologyFactorsPage() {
  const [items, setItems] = useState<CustomerMethodologyFactor[]>([]);
  const [expandedKeys, setExpandedKeys] = useState<Set<string>>(() => new Set());
  const detailsPrefix = useId();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    getCustomerMethodologyFactors()
      .then((response) => {
        if (active) setItems(response.items ?? []);
      })
      .catch((loadError) => {
        if (active) setError(getUserFriendlyErrorMessage(loadError, 'conversionFactors'));
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  return (
    <div style={pageStyle}>
      <PageHeader
        title="Methodology & emission factors"
        subtitle="Review the approved factors CarbonLite may use for normal customer calculations."
      />

      <section style={summaryStyle} aria-label="Approved factor summary">
        <div style={summaryLabelStyle}>Approved factors</div>
        <div style={summaryValueStyle}>{loading ? '—' : items.length}</div>
        <div style={summaryHelpStyle}>Read-only methodology reference</div>
      </section>

      {loading ? (
        <div style={{ marginBottom: 16 }}>
          <LinearLoadingIndicator label="Loading approved emission factors" />
        </div>
      ) : null}
      {error ? <div style={errorStyle}>{error}</div> : null}

      {!loading && !error && items.length === 0 ? (
        <p style={emptyStyle}>No approved emission factors are available.</p>
      ) : null}
      {items.length > 0 ? (
        <>
          <div role="group" aria-label="Factor detail controls" style={controlsStyle}>
            <button type="button" style={controlStyle} onClick={() => setExpandedKeys(new Set(items.map(factorRowKey)))}>
              Expand all
            </button>
            <button type="button" style={controlStyle} onClick={() => setExpandedKeys(new Set())}>
              Collapse all
            </button>
          </div>
          <ul aria-label="Approved emission factors" style={listStyle}>
            {items.map((item, index) => {
              const key = factorRowKey(item);
              const expanded = expandedKeys.has(key);
              const detailsId = `${detailsPrefix}-${index}`;

              return (
                <li key={key} style={cardStyle}>
                  <button
                    type="button"
                    aria-expanded={expanded}
                    aria-controls={detailsId}
                    style={toggleStyle}
                    onClick={() => setExpandedKeys((current) => {
                      const next = new Set(current);
                      if (next.has(key)) next.delete(key);
                      else next.add(key);
                      return next;
                    })}
                  >
                    <span aria-hidden="true">{expanded ? '▾' : '▸'}</span>
                    <span style={nameStyle}>
                      <span style={activityTypeStyle}>{getActivityTypeLabel(item.activityType)}</span>
                      <strong>{item.displayName}</strong>
                    </span>
                    <span>{item.geography} · {item.applicabilityYear ?? '—'}</span>
                    <strong>{formatValue(item.factorValue)} {item.resultUnit}/{item.inputUnit}</strong>
                    <span style={approvedBadgeStyle}>{item.status}</span>
                  </button>
                  <div id={detailsId} hidden={!expanded} style={detailsStyle}>
                    <dl style={detailListStyle}>
                      <dt>Source</dt>
                      <dd style={detailValueStyle}>
                        {item.sourceUrl ? (
                          <a href={item.sourceUrl} target="_blank" rel="noopener noreferrer">{item.source}</a>
                        ) : item.source}
                      </dd>
                      <dt>Accounting basis</dt>
                      <dd style={detailValueStyle}>{item.accountingBasis}</dd>
                      <dt>Methodology</dt>
                      <dd style={detailValueStyle}>{item.methodology}</dd>
                      {item.assumptions ? (
                        <>
                          <dt>Assumptions and provenance</dt>
                          <dd style={detailValueStyle}>{item.assumptions}</dd>
                        </>
                      ) : null}
                    </dl>
                  </div>
                </li>
              );
            })}
          </ul>
        </>
      ) : null}
    </div>
  );
}

function factorRowKey(item: CustomerMethodologyFactor) {
  return [item.activityType, item.displayName, item.geography, item.applicabilityYear, item.inputUnit].join('|');
}

function formatValue(value: number) {
  return new Intl.NumberFormat('en-CA', { maximumFractionDigits: 10 }).format(value);
}

const pageStyle: React.CSSProperties = { padding: '24px 24px 88px', maxWidth: 1200, margin: '0 auto' };
const summaryStyle: React.CSSProperties = { width: 240, maxWidth: '100%', padding: 16, marginBottom: 20, border: '1px solid #BBF7D0', borderRadius: 12, background: '#F0FDF4' };
const summaryLabelStyle: React.CSSProperties = { color: '#166534', fontSize: 13, fontWeight: 800 };
const summaryValueStyle: React.CSSProperties = { color: '#14532D', fontSize: 26, fontWeight: 800, marginTop: 4 };
const summaryHelpStyle: React.CSSProperties = { color: '#15803D', fontSize: 12, marginTop: 3 };
const controlsStyle: React.CSSProperties = { display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 12 };
const controlStyle: React.CSSProperties = { padding: '8px 12px', border: '1px solid #CBD5E1', borderRadius: 8, background: '#FFF', color: '#0F172A', fontWeight: 600, cursor: 'pointer' };
const listStyle: React.CSSProperties = { display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 8, listStyle: 'none', margin: 0, padding: 0 };
const cardStyle: React.CSSProperties = { border: '1px solid #E2E8F0', borderRadius: 12, background: '#FFF', minWidth: 0 };
const toggleStyle: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  flexWrap: 'wrap',
  gap: '6px 14px',
  width: '100%',
  padding: '12px 16px',
  background: '#F8FAFC',
  color: '#0F172A',
  border: 0,
  borderRadius: 12,
  textAlign: 'left',
  cursor: 'pointer',
  overflowWrap: 'anywhere',
};
const nameStyle: React.CSSProperties = { display: 'grid', gap: 2, flex: '1 1 15rem', minWidth: 0 };
const activityTypeStyle: React.CSSProperties = { color: '#475569', fontSize: 12 };
const detailsStyle: React.CSSProperties = { padding: '12px 16px', overflowWrap: 'anywhere' };
const detailListStyle: React.CSSProperties = { display: 'grid', gap: 4, margin: 0, fontWeight: 700, color: '#334155' };
const detailValueStyle: React.CSSProperties = { margin: '0 0 8px', fontWeight: 400, lineHeight: 1.5 };
const approvedBadgeStyle: React.CSSProperties = { display: 'inline-flex', padding: '3px 8px', borderRadius: 999, color: '#166534', background: '#DCFCE7', fontWeight: 800, fontSize: 12 };
const emptyStyle: React.CSSProperties = { padding: 24, textAlign: 'center', color: '#64748B' };
const errorStyle: React.CSSProperties = { padding: 12, marginBottom: 16, border: '1px solid #FECACA', borderRadius: 8, background: '#FEF2F2', color: '#B91C1C' };
