export function Upload({
  sourceLabel,
  isCustomFile,
  error,
  onSelectFile,
  onReset,
}) {
  const handleChange = (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (file) onSelectFile(file);
  };

  return (
    <section
      id="upload-section"
      className="section upload-section"
      aria-labelledby="upload-heading"
    >
      <h2 id="upload-heading">Try another filing file</h2>
      <p className="section-intro">
        Upload a JSON file in the same format to replace this view in your browser. Nothing leaves your device.
      </p>

      <div className="upload-controls">
        <div className="upload-btn-wrap">
          <input
            id="json-upload-input"
            type="file"
            accept=".json,application/json"
            className="upload-input"
            onChange={handleChange}
          />
          <label htmlFor="json-upload-input" className="upload-btn">
            Choose JSON file
          </label>
        </div>

        {isCustomFile && (
          <button
            type="button"
            className="upload-reset-btn"
            onClick={onReset}
          >
            Reset to sample data
          </button>
        )}
      </div>

      <p className="upload-status" aria-live="polite">
        Currently showing: <strong>{sourceLabel}</strong>
      </p>

      {error && (
        <div className="upload-error" role="alert">
          <div className="upload-error-title">{error.title}</div>
          <p className="upload-error-body">{error.message}</p>
          <p className="upload-error-keep">
            Kept showing the last valid data ({sourceLabel}).
          </p>
        </div>
      )}
    </section>
  );
}
