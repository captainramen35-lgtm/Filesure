# A company's story — FileSure

A one-page React + Vite site that turns raw Indian company filing records (JSON) into a readable, honest year-by-year story a business owner, CA, or lawyer can understand in about a minute — with no instructions.

The built-in sample (`Tarangini Packaging Private Limited`) is **made-up data**. Every company name, person, loan, and number in `src/data/filings.json` is fictional.

## What it answers

1. **Who is this company and how is it doing now?** — Header and current snapshot (`Facts`): company name, made-up data note, generated one-sentence headline, latest revenue, latest profit/loss, current directors, and latest shareholder count with its annual return year.
2. **What happened to it, year by year?** — The **growth line** combines the chart and timeline into one view. Events without a `financial_year` are assigned to Indian financial years (April to March) from their filed date and shown directly under that year.
3. **How did revenue and profit change?** — Shared-scale cobalt revenue bars made with plain HTML/CSS sit alongside profit or `"Loss ₹..."`, with year-over-year revenue growth %.
4. **What in this data can't be fully trusted, and how was it handled?** — Tappable marigold flags on affected years/events plus a **Data checks** section listing **What we found** and **What we did** for every issue.

## Stack & design rules

- React 19 + Vite 6 (plain JavaScript, no TypeScript)
- Plain CSS with CSS custom properties (`src/styles/tokens.css`, `src/styles/app.css`) — no Tailwind or UI library
- Pure HTML/CSS bars (no chart library)
- Fonts: Bricolage Grotesque (headings) and IBM Plex Sans (body)
- No backend, no database — uploaded JSON files are read entirely in the browser
- Light warm-cream editorial dossier: outer linen `#EFE7D8`, ivory-cream reading sheet `#FBF8F1`, deeper cream upload band `#EFE8DA`, warm taupe ledger rules `#D8CEBC`, fountain-pen ink `#181E2B`, deep cobalt `#1F44C9` (revenue bars on `#E9E1D2` track), green `#0F8A5F` (profit, with `#0A6343` text companion — `6.88:1`), red `#D64533` (loss, with `#A82E1F` text companion — `6.44:1`), marigold `#E8A623` (data flags only, with `#5E3D00` text on `#F8EBD0` — `8.30:1`)
- Connected growth-line spine linking every year node, revenue bar (with `₹0` / midpoint / max scale ticks), and event log; numbered **Data checks** dossier index
- Single motion: revenue bars grow once on load (subtle stagger capped at `320ms`), respecting `prefers-reduced-motion`
- Accessible: skip link, `44px` minimum tap targets, visible `:focus-visible` outlines, `"Loss"` written out so colour is never the only signal, `overflow-wrap: anywhere`, and no horizontal scroll at `390px`

## File structure

```text
filesure/
  index.html
  package.json
  vite.config.js
  README.md
  filings.json                  original input file (kept untouched)
  test-data/                    9 fixtures for upload and edge-case testing
  src/
    main.jsx                    loads tokens.css, app.css, and App
    App.jsx                     holds story, source label, and upload error state
    data/filings.json           copy of filings.json imported by the app
    lib/clean.js                validates, deduplicates, normalises to lakhs, flags issues
    lib/format.js               lakh/crore, profit/loss, growth %, and date formatting
    lib/story.js                derives FYs (Apr–Mar), plain-English sentences, and year rows
    components/
      Header.jsx                brand line, load link, company name, note, headline
      Facts.jsx                 latest revenue, profit/loss, directors, shareholders
      GrowthLine.jsx            shared-scale legend, headers, year list, extra events
      YearRow.jsx               bar row, dashed missing year, expandable flags, events
      DataIssues.jsx            "What we found" / "What we did" ordered by impact
      Upload.jsx                client-side JSON uploader with safe error recovery
    styles/
      tokens.css                colours, type scale, spacing, motion tokens
      app.css                   layout, components, responsive and a11y rules
```

> **Note on `src/lib/clean.js`:** The original `clean.js` was not present in the workspace, so this implementation was authored to match the contract `clean(data) -> { company, years, events, issues } | { error, issues }` with all money normalised to lakhs. It also includes optional `note`, `id`, `filed`, and `assumedFrom` metadata so explanations never hardcode numbers.

## Data problems and decisions (sample dataset)

| Problem | What we found | How we handled it |
|---|---|---|
| **Possible wrong unit (`2023-24`)** | `S1239` lists `revenue: 8.91`, `profit: 0.77` labelled `"lakhs"`, which would be a >95% crash followed by a >125× jump. | Detected generically against neighbouring years (>95% drop where `×100` aligns within `0.2×–5×`), converted to lakhs assuming crores (`₹8.91 crore`, `₹77 lakh`), marked `assumed`, and added a tappable flag + `*` on growth % that uses it. |
| **Loan date mismatch (`S1190`)** | Loan repayment (`S1190`) is dated `2019-06-30`, nearly 7 months before the matching loan registration (`S1102`, `2020-01-20`). | Placed under its derived FY (`2019-20`), flagged as a date mismatch, and **never marked the loan as closed**. |
| **Revised accounts (`2021-22`)** | Two filings exist: `S1166` (original, rev `402.9L`, profit `31.5L`) and `S1171` (revised, rev `412.9L`, profit `29.8L`). | Used the latest filing (`S1171`) on the bar, stored `S1166` in `previous`, and exposed both in the tappable **Revised** note. |
| **Missing accounts (`2020-21`)** | No `Accounts` record exists for `2020-21`, though two director changes occurred on `2 Dec 2020`. | Rendered a dashed row saying `"No accounts for this year in this data"`, kept both director events underneath, and hid growth % for `2021-22` across the gap. |
| **Partial first year (`2016-17`)** | Incorporated `11 Jul 2016` (mid-year). | Labelled `2016-17` as a partial year and suppressed growth % on both `2016-17` and `2017-18`. |
| **Duplicate filing (`S1081`)** | `S1081` appears twice with identical figures and the same date written two ways (`29/10/2019` and `2019-10-29`). | Normalised dates to ISO `YYYY-MM-DD`, deduplicated to one copy, and logged both issues. |
| **Mixed money units** | `2016-17` is in `rupees`, `2022-23` is in `crores`, others in `lakhs`. | Converted everything to lakhs internally. Display uses lakh below `100` lakh and crore at `100` lakh and above. |
| **Absent annual returns** | `2018-19`, `2019-20`, `2020-21`, `2021-22`, `2023-24`, `2024-25` have no annual return in this file. | Described strictly as **"not in this data"** (never "not filed"), and Facts labels shareholders as `From 2022-23 annual return`. |

### Additional formatting & safety rules

- **No hardcoded names or figures:** Headline, facts, partial-year detection, flags, and issues are all derived from the loaded JSON.
- **No blank page on bad input:** Invalid JSON, empty files, files over `5 MB`, missing `company`/`filings`, or files with zero valid `Accounts` rows show a clear error telling the user what to fix while keeping the last valid dataset on screen.

## Test fixtures (`test-data/`)

Upload any of these via **Try another filing file** on the page:

| File | Scenario | Expected result |
|---|---|---|
| `empty.json` | 0-byte empty file | Error explaining the file is empty; keeps previous company |
| `broken.json` | Invalid JSON syntax | Syntax error message telling you to check commas/quotes/brackets; keeps previous company |
| `no-filings.json` | `"filings": []` | Error explaining at least one filing is required; keeps previous company |
| `no-accounts.json` | Filings without `Accounts` | Error explaining at least one `Accounts` record is required; keeps previous company |
| `one-year.json` | Single full year (incorporated 1 Apr) | Clean 1-year story, 0 data issues |
| `missing-fields-and-unknown.json` | Missing `profit`, bad date, unknown `"Board resolution"` form | Skips invalid/unknown rows safely, renders valid year, logs 4 issues |
| `forty-plus-years.json` | 42 financial years (`1983-84` to `2024-25`) | Smooth shared-scale timeline with gap row (`1991-92`) and loss years |
| `very-long-names.json` | Unbroken long company name & long director/lender names | Wraps cleanly with no horizontal scroll at `390px` |
| `sahyadri-solar.json` | Second full fictional company (`Sahyadri Solar Systems Pvt Ltd`), latest year is a loss | Triggers all 9 issue types, flips Snapshot to **Latest loss**, downward revision, 3 directors |

## Run locally

```bash
npm install
npm run dev
```

Open the local URL printed by Vite (default: `http://localhost:5173/`).

To verify a production build locally:

```bash
npm run build
npm run preview
```

## Deploy on Vercel

### Option A — GitHub / Vercel Dashboard (recommended)
1. Push this folder to a GitHub repository.
2. Go to [vercel.com/new](https://vercel.com/new) and import the repository.
3. Confirm the detected build settings:
   - **Framework Preset:** `Vite`
   - **Root Directory:** `./` (the repo root containing `package.json`)
   - **Build Command:** `npm run build`
   - **Output Directory:** `dist`
4. Click **Deploy**. No environment variables are needed.

### Option B — Vercel CLI
```bash
npm i -g vercel
vercel
# Follow the prompts (accept Vite defaults), then deploy production:
vercel --prod
```
