export function Header({ company, note, headline, yearSpan, yearCount, issueCount }) {
  const isMadeUp = /made[\s-]?up|fictional|sample/i.test(note || '');

  return (
    <header className="record-header">
      <div className="record-top">
        <div className="brand-group">
          <span className="brand-mark">FileSure</span>
          <span className="brand-divider" aria-hidden="true" />
          <span className="brand-sub">Company record</span>
        </div>
        <a href="#upload-section" className="header-jump">
          Load JSON file
        </a>
      </div>

      <div className="header-meta-row tabular">
        {isMadeUp && <span className="record-pill">Made-up data</span>}
        {yearSpan && (
          <span>
            {yearSpan} · {yearCount} {yearCount === 1 ? 'year' : 'years'}
          </span>
        )}
        {issueCount > 0 && (
          <span>
            {issueCount} data {issueCount === 1 ? 'check' : 'checks'}
          </span>
        )}
      </div>

      <h1 className="company-name">{company}</h1>

      {headline && <p className="headline">{headline}</p>}

      {note && (
        <p className="data-note">
          <span>{note}</span>
        </p>
      )}

      <nav className="section-nav" aria-label="Jump to section">
        <a href="#growth-section">Growth line</a>
        <a href="#issues-section">Data checks</a>
        <a href="#upload-section">Upload JSON</a>
      </nav>
    </header>
  );
}
