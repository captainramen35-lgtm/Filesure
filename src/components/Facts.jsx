import { formatCount } from '../lib/format.js';

function yearNote(item) {
  if (!item) return null;
  const parts = [`FY ${item.year}`];
  if (item.assumed) parts.push('assumed unit');
  if (item.revised) parts.push('revised');
  return parts.join(' · ');
}

export function Facts({ facts }) {
  const { latestRevenue, latestProfit, directorsText, shareholders } = facts;

  return (
    <section className="section facts-section" aria-label="Current snapshot">
      <dl className="facts-list">
        <div className="fact-item">
          <dt className="fact-label">Latest revenue</dt>
          <dd className="fact-value tabular">
            {latestRevenue ? latestRevenue.formatted : 'Not in this data'}
          </dd>
          {latestRevenue && (
            <dd className="fact-meta tabular">{yearNote(latestRevenue)}</dd>
          )}
        </div>

        <div className="fact-item">
          <dt className="fact-label">
            {latestProfit?.isLoss ? 'Latest loss' : 'Latest profit'}
          </dt>
          <dd
            className={`fact-value tabular ${
              latestProfit
                ? latestProfit.isLoss
                  ? 'is-loss'
                  : 'is-profit'
                : ''
            }`}
          >
            {latestProfit ? latestProfit.text : 'Not in this data'}
          </dd>
          {latestProfit && (
            <dd className="fact-meta tabular">{yearNote(latestProfit)}</dd>
          )}
        </div>

        <div className="fact-item">
          <dt className="fact-label">Current directors</dt>
          <dd className="fact-value fact-value-text">{directorsText}</dd>
          <dd className="fact-meta">From filings in this data</dd>
        </div>

        <div className="fact-item">
          <dt className="fact-label">Shareholders</dt>
          <dd className="fact-value tabular">
            {shareholders ? formatCount(shareholders.count) : 'Not in this data'}
          </dd>
          <dd className="fact-meta tabular">
            {shareholders
              ? `From ${shareholders.year} annual return`
              : 'No annual return in this data'}
          </dd>
        </div>
      </dl>
    </section>
  );
}
