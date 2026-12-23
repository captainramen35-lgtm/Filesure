import { useState } from 'react';

function FlagButton({ flag, contextLabel, isOpen, onToggle }) {
  const panelId = `flag-panel-${flag.id}`;
  const ariaLabel = `${flag.label} (${contextLabel}): ${isOpen ? 'hide details' : 'show details'}`;

  return (
    <button
      type="button"
      className="flag-btn"
      aria-expanded={isOpen}
      aria-controls={panelId}
      aria-label={ariaLabel}
      onClick={onToggle}
    >
      <span className="flag-dot" aria-hidden="true" />
      <span>{flag.label}</span>
      <span className="flag-action" aria-hidden="true">
        {isOpen ? 'Hide' : 'Details'}
      </span>
    </button>
  );
}

function FlagPanel({ flag }) {
  const panelId = `flag-panel-${flag.id}`;
  return (
    <div id={panelId} className="flag-panel" role="note">
      <div className="flag-panel-title">{flag.title}</div>
      <p className="flag-panel-body">{flag.body}</p>
    </div>
  );
}

function EventList({ events, year, openFlagId, onToggleFlag }) {
  if (!events || events.length === 0) return null;

  return (
    <ul className="event-list">
      {events.map((event) => {
        const eventFlag = event.flag
          ? { ...event.flag, id: `event-${event.id}` }
          : null;
        const isOpen = eventFlag ? openFlagId === eventFlag.id : false;

        return (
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

            {eventFlag && (
              <div className="event-flag-wrap">
                <FlagButton
                  flag={eventFlag}
                  contextLabel={`${year} filing`}
                  isOpen={isOpen}
                  onToggle={() => onToggleFlag(eventFlag.id)}
                />
                {isOpen && <FlagPanel flag={eventFlag} />}
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

export function YearRow({ row, isLatest = false, barDelayMs = 0 }) {
  const [openFlagId, setOpenFlagId] = useState(null);

  const toggleFlag = (id) => {
    setOpenFlagId((current) => (current === id ? null : id));
  };

  if (row.isMissing) {
    return (
      <li className="year-row year-row-missing">
        <div className="year-label-wrap">
          <span className="spine-node spine-node-missing" aria-hidden="true" />
          <div className="year-label tabular">{row.year}</div>
        </div>
        <div className="year-missing-body">
          <div className="year-missing-box">
            No accounts for this year in this data
          </div>
          <EventList
            events={row.events}
            year={row.year}
            openFlagId={openFlagId}
            onToggleFlag={toggleFlag}
          />
        </div>
      </li>
    );
  }

  const openRowFlag = row.flags.find((flag) => flag.id === openFlagId) || null;
  const hasFlag = row.flags.length > 0 || row.events.some((e) => Boolean(e.flag));

  return (
    <li className="year-row">
      <div className="year-grid">
        <div className="year-label-wrap">
          <span
            className={`spine-node ${hasFlag ? 'spine-node-flag' : ''}`}
            aria-hidden="true"
          />
          <div className="year-label-stack">
            <span className="year-label tabular">{row.year}</span>
            {isLatest && <span className="latest-badge">Latest</span>}
          </div>
        </div>

        <div className="year-bar-cell">
          <div className="bar-track" aria-hidden="true">
            <span className="bar-mid-guide" />
            {row.barWidthPercent > 0 && (
              <div
                className={`bar-fill ${row.assumed ? 'bar-fill-assumed' : ''}`}
                style={{
                  width: `${row.barWidthPercent}%`,
                  '--bar-delay': `${barDelayMs}ms`,
                }}
              />
            )}
          </div>
        </div>

        <div className="year-figures">
          <div className="year-revenue tabular">
            <span className="mobile-figure-label">Revenue </span>
            {row.revenueText}
          </div>

          <div
            className={`year-profit tabular ${
              row.profitInfo.isLoss ? 'is-loss' : 'is-profit'
            }`}
          >
            {row.profitInfo.isLoss ? (
              row.profitInfo.text
            ) : (
              <>
                <span className="mobile-figure-label">Profit </span>
                <span>{row.profitInfo.text}</span>
                <span className="desktop-profit-tag">Profit</span>
              </>
            )}
          </div>
        </div>

        <div className="year-details">
          <div className="year-meta-row">
            {row.growth ? (
              <span className="year-growth tabular">
                {row.growth.formatted}
                {row.growth.usesAssumed ? '*' : ''} vs {row.growth.vsYear}
              </span>
            ) : (
              <span className="year-growth-note">{row.growthNote}</span>
            )}

            {row.flags.length > 0 && (
              <div className="year-flags">
                {row.flags.map((flag) => (
                  <FlagButton
                    key={flag.id}
                    flag={flag}
                    contextLabel={row.year}
                    isOpen={openFlagId === flag.id}
                    onToggle={() => toggleFlag(flag.id)}
                  />
                ))}
              </div>
            )}
          </div>

          {openRowFlag && <FlagPanel flag={openRowFlag} />}

          <EventList
            events={row.events}
            year={row.year}
            openFlagId={openFlagId}
            onToggleFlag={toggleFlag}
          />
        </div>
      </div>
    </li>
  );
}
