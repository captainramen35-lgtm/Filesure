import { formatMoneyFromLakhs } from '../lib/format.js';
import { YearRow } from './YearRow.jsx';

export function GrowthLine({ rows, maxRevenue, maxRevenueText, extraEvents = [] }) {
  const hasAssumedGrowth = rows.some((row) => row.growth?.usesAssumed);
  const midRevenueText =
    maxRevenue > 0 ? formatMoneyFromLakhs(maxRevenue / 2) : null;

  let latestValidYear = null;
  for (let i = rows.length - 1; i >= 0; i--) {
    if (!rows[i].isMissing) {
      latestValidYear = rows[i].year;
      break;
    }
  }

  return (
    <section
      id="growth-section"
      className="section growth-section"
      aria-labelledby="growth-line-heading"
    >
      <div className="section-head">
        <h2 id="growth-line-heading">Growth line</h2>
      </div>
      <p className="section-intro">
        {maxRevenueText
          ? `Revenue bars share one scale (up to ${maxRevenueText}). Profit or loss sits beside each year, with that year's events underneath.`
          : "Each financial year shows revenue, profit or loss, and that year's events underneath."}
      </p>

      <div className="growth-legend" aria-hidden="true">
        <span className="legend-item">
          <span className="legend-swatch swatch-revenue" />
          Revenue
        </span>
        <span className="legend-item">
          <span className="legend-swatch swatch-profit" />
          Profit
        </span>
        <span className="legend-item">
          <span className="legend-swatch swatch-loss" />
          Loss
        </span>
        <span className="legend-item">
          <span className="legend-swatch swatch-flag" />
          Data flag (tap to read)
        </span>
      </div>

      <div className="growth-header" aria-hidden="true">
        <span>Year</span>
        <span className="scale-axis tabular">
          <span>₹0</span>
          {midRevenueText && <span>{midRevenueText}</span>}
          {maxRevenueText && <span>{maxRevenueText}</span>}
        </span>
        <span className="col-right">Revenue</span>
        <span className="col-right">Profit or loss</span>
      </div>

      <ol className="growth-list">
        {rows.map((row, index) => (
          <YearRow
            key={row.year}
            row={row}
            isLatest={row.year === latestValidYear && rows.length > 1}
            barDelayMs={Math.min(index * 35, 320)}
          />
        ))}
      </ol>

      {hasAssumedGrowth && (
        <p className="growth-footnote">
          * Growth percentage uses a year whose unit was assumed. Tap the flag on that year to inspect the original figures.
        </p>
      )}

      {extraEvents.length > 0 && (
        <div className="extra-events">
          <h3>Other filings outside the accounts years</h3>
          <ul className="event-list">
            {extraEvents.map((event) => (
              <li key={event.id} className="event-item">
                <div className="event-line">
                  {event.filed ? (
                    <time className="event-date tabular" dateTime={event.filed}>
                      {event.dateLabel}
                    </time>
                  ) : (
                    <span className="event-date tabular">{event.dateLabel}</span>
                  )}
                  <span className="event-text">{event.text}</span>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
