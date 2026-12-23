const ISSUE_PRIORITY = {
  'unit-assumed': 1,
  'loan-date-mismatch': 2,
  'revised-accounts': 3,
  'missing-accounts': 4,
  duplicate: 5,
  'invalid-record': 6,
  'unknown-form': 7,
  'mixed-units': 8,
  'mixed-date': 9,
  'missing-annual-returns': 10,
};

function sortIssues(issues) {
  return [...issues].sort((a, b) => {
    const rankA = ISSUE_PRIORITY[a.type] ?? 99;
    const rankB = ISSUE_PRIORITY[b.type] ?? 99;
    return rankA - rankB;
  });
}

export function DataIssues({ issues = [] }) {
  const ordered = sortIssues(issues);

  return (
    <section
      id="issues-section"
      className="section issues-section"
      aria-labelledby="data-issues-heading"
    >
      <h2 id="data-issues-heading">
        Data checks
        {ordered.length > 0 && (
          <span className="issues-count tabular"> ({ordered.length})</span>
        )}
      </h2>
      <p className="section-intro">
        Problems found in this file and how each one was handled before building the story.
      </p>

      {ordered.length === 0 ? (
        <p className="issues-empty">
          No data issues were found in this file.
        </p>
      ) : (
        <ol className="issues-list">
          {ordered.map((issue, index) => (
            <li key={issue.id} className="issue-item">
              <div className="issue-index tabular" aria-hidden="true">
                {String(index + 1).padStart(2, '0')}
              </div>
              <div className="issue-content">
                <div className="issue-head">
                  <span className="flag-dot issue-dot" aria-hidden="true" />
                  <h3 className="issue-title">{issue.title}</h3>
                </div>
                <dl className="issue-details">
                  <div className="issue-row">
                    <dt className="issue-label">What we found</dt>
                    <dd className="issue-text">{issue.found}</dd>
                  </div>
                  <div className="issue-row">
                    <dt className="issue-label">What we did</dt>
                    <dd className="issue-text">{issue.did}</dd>
                  </div>
                </dl>
              </div>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
