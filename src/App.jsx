import { useState } from 'react';
import rawFilings from './data/filings.json';
import { clean } from './lib/clean.js';
import { buildStory } from './lib/story.js';
import { Header } from './components/Header.jsx';
import { Facts } from './components/Facts.jsx';
import { GrowthLine } from './components/GrowthLine.jsx';
import { DataIssues } from './components/DataIssues.jsx';
import { Upload } from './components/Upload.jsx';

const MAX_FILE_BYTES = 5 * 1024 * 1024;
const SAMPLE_LABEL = 'filings.json (sample)';

function loadStoryFromData(data) {
  return buildStory(clean(data));
}

export default function App() {
  const [story, setStory] = useState(() => loadStoryFromData(rawFilings));
  const [sourceLabel, setSourceLabel] = useState(SAMPLE_LABEL);
  const [isCustomFile, setIsCustomFile] = useState(false);
  const [storyKey, setStoryKey] = useState(0);
  const [uploadError, setUploadError] = useState(null);

  const handleSelectFile = async (file) => {
    if (file.size === 0) {
      setUploadError({
        title: `"${file.name}" is empty`,
        message: 'Add a JSON object with a "company" name and a "filings" array, then upload again.',
      });
      return;
    }

    if (file.size > MAX_FILE_BYTES) {
      setUploadError({
        title: `"${file.name}" is too large`,
        message: 'Upload a JSON file smaller than 5 MB so it can be read safely in the browser.',
      });
      return;
    }

    let text;
    try {
      text = await file.text();
    } catch {
      setUploadError({
        title: `Could not read "${file.name}"`,
        message: 'Make sure the file is readable plain text saved as UTF-8 JSON, then try again.',
      });
      return;
    }

    if (!text.trim()) {
      setUploadError({
        title: `"${file.name}" is empty`,
        message: 'The file contains only blank space. Add valid JSON with "company" and "filings", then upload again.',
      });
      return;
    }

    let parsed;
    try {
      parsed = JSON.parse(text);
    } catch (err) {
      const detail = err?.message ? ` Parser detail: ${err.message}.` : '';
      setUploadError({
        title: `"${file.name}" is not valid JSON`,
        message: `Check for missing commas, quotes, or closing brackets, then upload again.${detail}`,
      });
      return;
    }

    const nextStory = loadStoryFromData(parsed);
    if (nextStory.error) {
      setUploadError({
        title: `Could not build a story from "${file.name}"`,
        message: nextStory.error,
      });
      return;
    }

    setStory(nextStory);
    setSourceLabel(file.name);
    setIsCustomFile(true);
    setStoryKey((k) => k + 1);
    setUploadError(null);
  };

  const handleReset = () => {
    setStory(loadStoryFromData(rawFilings));
    setSourceLabel(SAMPLE_LABEL);
    setIsCustomFile(false);
    setStoryKey((k) => k + 1);
    setUploadError(null);
  };

  if (story.error) {
    return (
      <div className="page-wrap">
        <a href="#main-content" className="skip-link">
          Skip to main content
        </a>
        <main id="main-content" className="page" tabIndex={-1}>
          <h1>Could not read this file</h1>
          <p className="section-intro">{story.error}</p>
          <Upload
            sourceLabel={sourceLabel}
            isCustomFile={isCustomFile}
            error={uploadError}
            onSelectFile={handleSelectFile}
            onReset={handleReset}
          />
        </main>
      </div>
    );
  }

  const yearSpan =
    story.rows && story.rows.length > 0
      ? story.rows.length === 1
        ? `FY ${story.rows[0].year}`
        : `FY ${story.rows[0].year} – ${story.rows[story.rows.length - 1].year}`
      : null;

  return (
    <div className="page-wrap">
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>
      <main id="main-content" className="page" tabIndex={-1}>
        <Header
          company={story.company}
          note={story.note}
          headline={story.headline}
          yearSpan={yearSpan}
          yearCount={story.rows.length}
          issueCount={story.issues.length}
        />
        <Facts facts={story.facts} />
        <GrowthLine
          key={storyKey}
          rows={story.rows}
          maxRevenue={story.maxRevenue}
          maxRevenueText={story.maxRevenueText}
          extraEvents={story.extraEvents}
        />
        <DataIssues issues={story.issues} />
        <Upload
          sourceLabel={sourceLabel}
          isCustomFile={isCustomFile}
          error={uploadError}
          onSelectFile={handleSelectFile}
          onReset={handleReset}
        />
        <footer className="colophon">
          <span>FileSure · A company's story</span>
          <span>All parsing happens locally in your browser.</span>
        </footer>
      </main>
    </div>
  );
}
