// NOTE: The original src/lib/clean.js was not present in the workspace, so this
// implementation was written to match the contract:
//   clean(data) -> { company, note, years, events, issues } | { error, issues }
// All monetary values in `years` are normalised to LAKHS.
// years[i] = { year, revenue, profit, previous, assumed, assumedFrom }

const KNOWN_FORMS = new Set([
  'Incorporation',
  'Accounts',
  'Annual return',
  'Share allotment',
  'Loan registered',
  'Loan repaid',
  'Director joined',
  'Director left',
]);

const MAX_FY_SPAN = 150;

function roundNum(value) {
  return Math.round(value * 10000) / 10000;
}

function isValidCalendarDate(year, month, day) {
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

function parseDate(raw) {
  if (typeof raw !== 'string') return null;
  const text = raw.trim();

  const isoMatch = text.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (isoMatch) {
    const year = Number(isoMatch[1]);
    const month = Number(isoMatch[2]);
    const day = Number(isoMatch[3]);
    if (!isValidCalendarDate(year, month, day)) return null;
    return { iso: text, format: 'iso' };
  }

  const slashMatch = text.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (slashMatch) {
    const day = Number(slashMatch[1]);
    const month = Number(slashMatch[2]);
    const year = Number(slashMatch[3]);
    if (!isValidCalendarDate(year, month, day)) return null;
    const mm = String(month).padStart(2, '0');
    const dd = String(day).padStart(2, '0');
    return { iso: `${year}-${mm}-${dd}`, format: 'slash' };
  }

  return null;
}

function parseFYStart(fy) {
  if (typeof fy !== 'string') return null;
  const match = fy.trim().match(/^(\d{4})-(\d{2})$/);
  if (!match) return null;
  const start = Number(match[1]);
  const endTwo = Number(match[2]);
  if ((start + 1) % 100 !== endTwo) return null;
  return start;
}

function formatFY(startYear) {
  const endTwo = String((startYear + 1) % 100).padStart(2, '0');
  return `${startYear}-${endTwo}`;
}

function normalizeUnit(unit) {
  if (typeof unit !== 'string') return null;
  const u = unit.trim().toLowerCase();
  if (u === 'rupee' || u === 'rupees' || u === 'inr' || u === 'rs') return 'rupees';
  if (u === 'lakh' || u === 'lakhs') return 'lakhs';
  if (u === 'crore' || u === 'crores') return 'crores';
  return null;
}

function toLakhs(value, unit) {
  if (unit === 'rupees') return roundNum(value / 100000);
  if (unit === 'lakhs') return roundNum(value);
  if (unit === 'crores') return roundNum(value * 100);
  return null;
}

function duplicateFingerprint(filing, isoDate) {
  return JSON.stringify({
    id: filing.id,
    form: filing.form,
    filed: isoDate,
    financial_year: filing.financial_year ?? null,
    unit: normalizeUnit(filing.unit) ?? filing.unit ?? null,
    revenue: filing.revenue ?? null,
    profit: filing.profit ?? null,
    shareholders: filing.shareholders ?? null,
    shares: filing.shares ?? null,
    raised_inr: filing.raised_inr ?? null,
    capital_inr: filing.capital_inr ?? null,
    lender: filing.lender ?? null,
    amount_inr: filing.amount_inr ?? null,
    name: filing.name ?? null,
    directors: filing.directors ?? null,
  });
}

function detectAssumedCrores(records) {
  // Check each valid accounts record labelled "lakhs" against immediate
  // non-null neighbours. Only trigger on an extreme >95% drop where scaling
  // by 100 puts revenue cleanly within 0.2x..5x of neighbouring years.
  const issues = [];
  const validIndices = records
    .map((row, idx) => (row.revenue !== null ? idx : -1))
    .filter((idx) => idx !== -1);

  for (let pos = 0; pos < validIndices.length; pos++) {
    const idx = validIndices[pos];
    const row = records[idx];
    if (row.rawUnit !== 'lakhs' || row.revenue <= 0) continue;

    const prev = pos > 0 ? records[validIndices[pos - 1]] : null;
    const next = pos < validIndices.length - 1 ? records[validIndices[pos + 1]] : null;
    const neighbours = [prev, next].filter((n) => n && n.revenue > 0);
    if (neighbours.length === 0) continue;

    const scaled = row.revenue * 100;
    const looksLikeHundredFoldDrop = neighbours.every((n) => {
      const ratio = row.revenue / n.revenue;
      const scaledRatio = scaled / n.revenue;
      return ratio < 0.05 && scaledRatio >= 0.2 && scaledRatio <= 5;
    });

    if (looksLikeHundredFoldDrop) {
      const originalRevenue = row.revenue;
      const originalProfit = row.profit;
      row.assumed = true;
      row.assumedFrom = {
        unit: row.rawUnit,
        revenue: originalRevenue,
        profit: originalProfit,
      };
      row.revenue = roundNum(originalRevenue * 100);
      row.profit = roundNum(originalProfit * 100);

      issues.push({
        id: `assumed-unit-${row.year}`,
        type: 'unit-assumed',
        year: row.year,
        title: `Possible wrong unit in ${row.year} accounts`,
        found: `${row.year} accounts (${row.id || 'no ID'}) are labelled "lakhs" with revenue ${originalRevenue} and profit ${originalProfit}. Read literally, revenue would drop over 95% from the surrounding years.`,
        did: `Treated ${originalRevenue} and ${originalProfit} as crores (${row.revenue} lakh revenue, ${row.profit} lakh profit) so the trend is readable, and flagged ${row.year} as assumed. Confirm against the original filing before relying on it.`,
      });
    }
  }

  return issues;
}

export function clean(data) {
  const issues = [];

  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    return {
      error: 'The file must be a JSON object with a "company" name and a "filings" list.',
      issues,
    };
  }

  const company = typeof data.company === 'string' ? data.company.trim() : '';
  if (!company) {
    return {
      error: 'Missing company name. Add a non-empty "company" field to the JSON file.',
      issues,
    };
  }

  if (!Array.isArray(data.filings)) {
    return {
      error: 'Missing "filings" list. Add a "filings" array to the JSON file.',
      issues,
    };
  }

  if (data.filings.length === 0) {
    return {
      error: 'This file has no filings yet. Add at least one record inside "filings".',
      issues,
    };
  }

  const note = typeof data.note === 'string' ? data.note.trim() : '';

  const seenById = new Map();
  const deduped = [];
  const mixedDateFilings = [];
  const unknownForms = [];
  const mixedUnitYears = [];

  data.filings.forEach((raw, index) => {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      issues.push({
        id: `invalid-entry-${index}`,
        type: 'invalid-record',
        year: null,
        title: `Skipped unreadable filing #${index + 1}`,
        found: `Entry #${index + 1} in "filings" is not a JSON object.`,
        did: 'Ignored this entry so the rest of the record can still be shown.',
      });
      return;
    }

    const parsedDate = parseDate(raw.filed);
    if (parsedDate && parsedDate.format === 'slash') {
      mixedDateFilings.push({
        id: raw.id || `entry #${index + 1}`,
        original: raw.filed,
        iso: parsedDate.iso,
      });
    } else if (raw.filed && !parsedDate) {
      issues.push({
        id: `bad-date-${raw.id || index}`,
        type: 'invalid-record',
        year: typeof raw.financial_year === 'string' ? raw.financial_year : null,
        title: `Unreadable filed date on ${raw.id || `entry #${index + 1}`}`,
        found: `Filing date "${raw.filed}" could not be parsed as YYYY-MM-DD or DD/MM/YYYY.`,
        did: 'Kept the filing without a parsed date; it will be skipped from date-based year assignment.',
      });
    }

    const id = typeof raw.id === 'string' && raw.id.trim() ? raw.id.trim() : null;
    const isoDate = parsedDate ? parsedDate.iso : null;

    if (id) {
      const fingerprint = duplicateFingerprint(raw, isoDate);
      const existing = seenById.get(id);
      if (existing) {
        if (existing.fingerprint === fingerprint) {
          issues.push({
            id: `duplicate-${id}-${index}`,
            type: 'duplicate',
            year: typeof raw.financial_year === 'string' ? raw.financial_year : null,
            title: `Duplicate filing ${id} removed`,
            found: `Filing ${id} (${raw.form || 'unknown form'}) appears more than once with the same figures and date (${existing.originalDate} and ${raw.filed}).`,
            did: 'Kept one copy so it is not double-counted.',
          });
          return;
        }
        issues.push({
          id: `id-conflict-${id}-${index}`,
          type: 'invalid-record',
          year: typeof raw.financial_year === 'string' ? raw.financial_year : null,
          title: `Conflicting records share ID ${id}`,
          found: `More than one filing uses ID ${id}, but the figures or details do not match.`,
          did: 'Kept both entries so no differing figures are silently hidden.',
        });
      } else {
        seenById.set(id, { fingerprint, originalDate: raw.filed });
      }
    }

    if (typeof raw.form !== 'string' || !raw.form.trim()) {
      issues.push({
        id: `missing-form-${id || index}`,
        type: 'unknown-form',
        year: typeof raw.financial_year === 'string' ? raw.financial_year : null,
        title: `Missing form type on ${id || `entry #${index + 1}`}`,
        found: `Filing ${id || `#${index + 1}`} has no "form" field.`,
        did: 'Skipped it from the timeline and noted it here.',
      });
      return;
    }

    const form = raw.form.trim();
    if (!KNOWN_FORMS.has(form)) {
      unknownForms.push({ id: id || `#${index + 1}`, form });
      return;
    }

    deduped.push({
      ...raw,
      id,
      form,
      filed: isoDate,
      rawFiled: raw.filed ?? null,
      _index: index,
    });
  });

  if (mixedDateFilings.length > 0) {
    const sample = mixedDateFilings
      .map((item) => `${item.id} (${item.original} → ${item.iso})`)
      .join(', ');
    issues.push({
      id: 'mixed-date-format',
      type: 'mixed-date',
      year: null,
      title: 'Mixed date formats',
      found: `Some filings used DD/MM/YYYY instead of ISO YYYY-MM-DD: ${sample}.`,
      did: 'Converted all dates to YYYY-MM-DD internally before checking duplicates and assigning financial years.',
    });
  }

  if (unknownForms.length > 0) {
    const list = unknownForms.map((item) => `${item.id} (${item.form})`).join(', ');
    issues.push({
      id: 'unknown-forms',
      type: 'unknown-form',
      year: null,
      title: 'Unknown form types skipped',
      found: `This file contains form types the page does not recognise yet: ${list}.`,
      did: 'Ignored those entries safely so the rest of the company story still loads.',
    });
  }

  // Group Accounts by financial_year
  const accountsByYear = new Map();
  const events = [];

  for (const item of deduped) {
    if (item.form === 'Accounts') {
      const fyStart = parseFYStart(item.financial_year);
      const unit = normalizeUnit(item.unit);
      const hasValidNumbers =
        typeof item.revenue === 'number' &&
        Number.isFinite(item.revenue) &&
        typeof item.profit === 'number' &&
        Number.isFinite(item.profit);

      if (fyStart === null || !unit || !hasValidNumbers) {
        issues.push({
          id: `invalid-accounts-${item.id || item._index}`,
          type: 'invalid-record',
          year: typeof item.financial_year === 'string' ? item.financial_year : null,
          title: `Incomplete accounts filing ${item.id || `#${item._index + 1}`}`,
          found: `Accounts filing ${item.id || `#${item._index + 1}`} is missing a valid financial_year, unit, revenue, or profit.`,
          did: 'Skipped this record instead of guessing missing numbers.',
        });
        continue;
      }

      if (unit !== 'lakhs') {
        mixedUnitYears.push({ year: item.financial_year, unit });
      }

      const entry = {
        id: item.id,
        year: item.financial_year.trim(),
        fyStart,
        filed: item.filed,
        note: typeof item.note === 'string' ? item.note.trim() : '',
        rawUnit: unit,
        revenue: toLakhs(item.revenue, unit),
        profit: toLakhs(item.profit, unit),
        _index: item._index,
      };

      const bucket = accountsByYear.get(entry.year) || [];
      bucket.push(entry);
      accountsByYear.set(entry.year, bucket);
    } else {
      const { _index, rawFiled, ...cleanEvent } = item;
      events.push(cleanEvent);
    }
  }

  if (accountsByYear.size === 0) {
    return {
      error: 'No valid "Accounts" filings were found. Add at least one Accounts record with financial_year, unit, revenue, and profit.',
      issues,
    };
  }

  if (mixedUnitYears.length > 0) {
    const details = mixedUnitYears.map((m) => `${m.year} (${m.unit})`).join(', ');
    issues.push({
      id: 'mixed-units',
      type: 'mixed-units',
      year: null,
      title: 'Mixed money units',
      found: `Accounts filings do not all use the same unit: ${details}. Other accounts are in lakhs.`,
      did: 'Converted all figures to lakhs internally so every year shares one scale.',
    });
  }

  // Resolve revised accounts (latest filed date wins per year)
  const fyStarts = [...accountsByYear.values()].map((rows) => rows[0].fyStart);
  const minStart = Math.min(...fyStarts);
  const maxStart = Math.max(...fyStarts);

  if (maxStart - minStart > MAX_FY_SPAN) {
    return {
      error: `Financial years span ${maxStart - minStart + 1} years (${formatFY(minStart)} to ${formatFY(maxStart)}), which looks like a typo. Keep the span within ${MAX_FY_SPAN} years.`,
      issues,
    };
  }

  const years = [];
  const missingAccountYears = [];

  for (let start = minStart; start <= maxStart; start++) {
    const fy = formatFY(start);
    const bucket = accountsByYear.get(fy);

    if (!bucket) {
      missingAccountYears.push(fy);
      years.push({
        year: fy,
        revenue: null,
        profit: null,
        previous: null,
        assumed: false,
      });
      continue;
    }

    bucket.sort((a, b) => {
      if (a.filed && b.filed && a.filed !== b.filed) {
        return a.filed.localeCompare(b.filed);
      }
      const aRev = a.note.toLowerCase() === 'revised' ? 1 : 0;
      const bRev = b.note.toLowerCase() === 'revised' ? 1 : 0;
      if (aRev !== bRev) return aRev - bRev;
      return a._index - b._index;
    });

    const latest = bucket[bucket.length - 1];
    let previous = null;

    if (bucket.length > 1) {
      const earlier = bucket[bucket.length - 2];
      previous = {
        id: earlier.id,
        filed: earlier.filed,
        revenue: earlier.revenue,
        profit: earlier.profit,
      };
      issues.push({
        id: `revised-${fy}`,
        type: 'revised-accounts',
        year: fy,
        title: `Revised accounts for ${fy}`,
        found: `${fy} has ${bucket.length} accounts filings. Earlier (${earlier.id || 'original'}, filed ${earlier.filed || 'unknown date'}): revenue ${earlier.revenue} lakh, profit ${earlier.profit} lakh. Latest (${latest.id || 'revised'}, filed ${latest.filed || 'unknown date'}): revenue ${latest.revenue} lakh, profit ${latest.profit} lakh.`,
        did: 'Used the latest filing on the growth line and kept the earlier figures so you can compare both.',
      });
    }

    years.push({
      year: fy,
      revenue: latest.revenue,
      profit: latest.profit,
      previous,
      assumed: false,
      rawUnit: latest.rawUnit,
      id: latest.id,
      filed: latest.filed,
    });
  }

  if (missingAccountYears.length > 0) {
    issues.push({
      id: 'missing-accounts',
      type: 'missing-accounts',
      year: missingAccountYears.length === 1 ? missingAccountYears[0] : null,
      title: `No accounts for ${missingAccountYears.join(', ')}`,
      found: `There are no accounts records for ${missingAccountYears.join(', ')} in this file.`,
      did: 'Left a dashed gap row on the growth line and hid growth % across the gap.',
    });
  }

  // Flag suspected unit typos (e.g. crores typed as lakhs)
  issues.push(...detectAssumedCrores(years));

  // Strip internal helper rawUnit from final year objects
  const cleanYears = years.map(({ rawUnit, ...rest }) => rest);

  // Check loan date mismatches (repaid filed before registered)
  const registeredLoans = events.filter((e) => e.form === 'Loan registered');
  const repaidLoans = events.filter((e) => e.form === 'Loan repaid');

  for (const repaid of repaidLoans) {
    if (!repaid.filed) continue;
    const repaidLender = typeof repaid.lender === 'string' ? repaid.lender.trim().toLowerCase() : '';
    const match = registeredLoans.find((reg) => {
      if (!reg.filed) return false;
      const regLender = typeof reg.lender === 'string' ? reg.lender.trim().toLowerCase() : '';
      const sameLender = repaidLender && regLender && repaidLender === regLender;
      const sameAmount =
        typeof repaid.amount_inr === 'number' &&
        typeof reg.amount_inr === 'number' &&
        repaid.amount_inr === reg.amount_inr;
      return sameLender && sameAmount;
    });

    if (match && repaid.filed < match.filed) {
      repaid.dateMismatch = true;
      repaid.matchedRegisteredDate = match.filed;
      repaid.matchedRegisteredId = match.id;
      issues.push({
        id: `loan-date-mismatch-${repaid.id || repaid.filed}`,
        type: 'loan-date-mismatch',
        year: null,
        title: `Loan dates do not match (${repaid.lender || 'loan'})`,
        found: `Loan repayment (${repaid.id || 'no ID'}) is dated ${repaid.filed}, which is before the loan registration (${match.id || 'no ID'}) dated ${match.filed}.`,
        did: 'Did not mark this loan as closed and kept the repayment record flagged until the date is verified.',
      });
    }
  }

  // Check which years have no Annual return in this data
  const returnYears = new Set(
    events
      .filter((e) => e.form === 'Annual return' && typeof e.financial_year === 'string')
      .map((e) => e.financial_year.trim())
  );
  const yearsWithoutReturn = cleanYears
    .map((y) => y.year)
    .filter((fy) => !returnYears.has(fy));

  if (yearsWithoutReturn.length > 0) {
    issues.push({
      id: 'missing-annual-returns',
      type: 'missing-annual-returns',
      year: null,
      title: 'Annual returns not in this data',
      found: `Annual return filings for ${yearsWithoutReturn.join(', ')} are not in this data. Shareholder counts are only known for years that have a return here.`,
      did: 'Showed the most recent shareholder count alongside the year of that return, without assuming anything about missing years.',
    });
  }

  return {
    company,
    note,
    years: cleanYears,
    events,
    issues,
  };
}
