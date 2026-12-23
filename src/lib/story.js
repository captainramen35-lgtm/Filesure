import {
  formatCount,
  formatDate,
  formatGrowth,
  formatMoneyFromInr,
  formatMoneyFromLakhs,
  formatMonthYear,
  formatProfitFromLakhs,
  joinList,
} from './format.js';

const FY_PATTERN = /^\d{4}-\d{2}$/;

/**
 * Derives an Indian financial year (April to March) from an ISO date YYYY-MM-DD.
 * Example: "2019-02-15" -> "2018-19", "2016-07-11" -> "2016-17".
 */
export function deriveFinancialYear(isoDate) {
  if (typeof isoDate !== 'string') return null;
  const match = isoDate.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  if (month < 1 || month > 12) return null;

  const startYear = month >= 4 ? year : year - 1;
  const endTwo = String((startYear + 1) % 100).padStart(2, '0');
  return `${startYear}-${endTwo}`;
}

function getEventYear(event) {
  if (typeof event.financial_year === 'string' && FY_PATTERN.test(event.financial_year.trim())) {
    return event.financial_year.trim();
  }
  return deriveFinancialYear(event.filed);
}

function getIncorporationInfo(events) {
  const incEvents = events
    .filter((e) => e.form === 'Incorporation' && e.filed)
    .sort((a, b) => a.filed.localeCompare(b.filed));

  if (incEvents.length === 0) return null;
  const inc = incEvents[0];
  const match = inc.filed.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return null;

  const month = Number(match[2]);
  const day = Number(match[3]);
  const isPartialYear = !(month === 4 && day === 1);

  return {
    filed: inc.filed,
    year: deriveFinancialYear(inc.filed),
    dateLabel: formatDate(inc.filed),
    monthYear: formatMonthYear(inc.filed),
    isPartialYear,
  };
}

function getCurrentDirectors(events) {
  const relevant = events
    .filter(
      (e) =>
        e.form === 'Incorporation' ||
        e.form === 'Director joined' ||
        e.form === 'Director left'
    )
    .map((e, index) => ({ ...e, _index: index }))
    .sort((a, b) => {
      if (a.filed && b.filed && a.filed !== b.filed) {
        return a.filed.localeCompare(b.filed);
      }
      if (a.form === 'Incorporation' && b.form !== 'Incorporation') return -1;
      if (b.form === 'Incorporation' && a.form !== 'Incorporation') return 1;
      return a._index - b._index;
    });

  const directors = [];
  const hasName = (name) =>
    directors.some((existing) => existing.toLowerCase() === name.toLowerCase());

  for (const event of relevant) {
    if (event.form === 'Incorporation' && Array.isArray(event.directors)) {
      for (const rawName of event.directors) {
        if (typeof rawName !== 'string') continue;
        const name = rawName.trim();
        if (name && !hasName(name)) directors.push(name);
      }
    } else if (event.form === 'Director joined' && typeof event.name === 'string') {
      const name = event.name.trim();
      if (name && !hasName(name)) directors.push(name);
    } else if (event.form === 'Director left' && typeof event.name === 'string') {
      const name = event.name.trim().toLowerCase();
      const idx = directors.findIndex((existing) => existing.toLowerCase() === name);
      if (idx !== -1) directors.splice(idx, 1);
    }
  }

  return directors;
}

function getLatestShareholders(events) {
  const returns = events
    .filter(
      (e) =>
        e.form === 'Annual return' &&
        typeof e.shareholders === 'number' &&
        Number.isFinite(e.shareholders) &&
        e.shareholders >= 0
    )
    .map((e) => ({
      count: e.shareholders,
      year: getEventYear(e),
      filed: e.filed || null,
    }))
    .filter((r) => Boolean(r.year));

  if (returns.length === 0) return null;

  returns.sort((a, b) => {
    if (a.year !== b.year) return a.year.localeCompare(b.year);
    return (a.filed || '').localeCompare(b.filed || '');
  });

  return returns[returns.length - 1];
}

function describeEvent(event, index) {
  const derivedYear = getEventYear(event);
  const dateLabel = event.filed ? formatDate(event.filed) : 'Date unknown';
  const base = {
    id: event.id || `${event.form}-${index}`,
    form: event.form,
    year: derivedYear,
    filed: event.filed || null,
    dateLabel,
    flag: null,
  };

  switch (event.form) {
    case 'Incorporation': {
      const parts = [];
      if (typeof event.capital_inr === 'number' && Number.isFinite(event.capital_inr)) {
        parts.push(`Incorporated with ${formatMoneyFromInr(event.capital_inr)} capital`);
      } else {
        parts.push('Company incorporated');
      }
      if (Array.isArray(event.directors) && event.directors.length > 0) {
        parts.push(`directors: ${joinList(event.directors)}`);
      }
      return { ...base, text: parts.join('; ') };
    }

    case 'Annual return': {
      if (typeof event.shareholders === 'number' && Number.isFinite(event.shareholders)) {
        const noun = event.shareholders === 1 ? 'shareholder' : 'shareholders';
        return {
          ...base,
          text: `Annual return recorded ${formatCount(event.shareholders)} ${noun}`,
        };
      }
      return { ...base, text: 'Annual return recorded' };
    }

    case 'Share allotment': {
      const hasShares = typeof event.shares === 'number' && Number.isFinite(event.shares);
      const hasRaised = typeof event.raised_inr === 'number' && Number.isFinite(event.raised_inr);
      if (hasRaised && hasShares) {
        return {
          ...base,
          text: `Raised ${formatMoneyFromInr(event.raised_inr)} by issuing ${formatCount(event.shares)} shares`,
        };
      }
      if (hasRaised) {
        return { ...base, text: `Raised ${formatMoneyFromInr(event.raised_inr)} by issuing shares` };
      }
      if (hasShares) {
        return { ...base, text: `Issued ${formatCount(event.shares)} shares` };
      }
      return { ...base, text: 'Issued new shares' };
    }

    case 'Loan registered': {
      const hasAmount = typeof event.amount_inr === 'number' && Number.isFinite(event.amount_inr);
      const hasLender = typeof event.lender === 'string' && event.lender.trim();
      if (hasAmount && hasLender) {
        return {
          ...base,
          text: `Registered a ${formatMoneyFromInr(event.amount_inr)} loan from ${event.lender.trim()}`,
        };
      }
      if (hasAmount) {
        return { ...base, text: `Registered a ${formatMoneyFromInr(event.amount_inr)} loan` };
      }
      if (hasLender) {
        return { ...base, text: `Registered a loan from ${event.lender.trim()}` };
      }
      return { ...base, text: 'Registered a loan' };
    }

    case 'Loan repaid': {
      const hasAmount = typeof event.amount_inr === 'number' && Number.isFinite(event.amount_inr);
      const lender = typeof event.lender === 'string' && event.lender.trim() ? event.lender.trim() : null;
      const amountPart = hasAmount ? `${formatMoneyFromInr(event.amount_inr)} ` : '';
      const lenderPart = lender ? ` (${lender})` : '';

      if (event.dateMismatch) {
        const regDate = event.matchedRegisteredDate
          ? formatDate(event.matchedRegisteredDate)
          : 'an earlier filing';
        const regId = event.matchedRegisteredId ? ` (${event.matchedRegisteredId})` : '';
        const repId = event.id ? ` (${event.id})` : '';
        return {
          ...base,
          text: `Loan repayment record for ${amountPart}loan${lenderPart} — dates do not match, loan not marked closed`,
          flag: {
            kind: 'date-mismatch',
            label: 'Date mismatch',
            title: 'Repayment date is before loan registration',
            body: `This repayment record${repId} is dated ${dateLabel}, which is before the matching loan registration${regId} dated ${regDate}. Because the dates do not add up, this loan is not marked closed.`,
          },
        };
      }

      return {
        ...base,
        text: `Recorded repayment of ${amountPart}loan${lenderPart}`,
      };
    }

    case 'Director joined': {
      const name = typeof event.name === 'string' && event.name.trim() ? event.name.trim() : 'A director';
      return { ...base, text: `${name} joined as director` };
    }

    case 'Director left': {
      const name = typeof event.name === 'string' && event.name.trim() ? event.name.trim() : 'A director';
      return { ...base, text: `${name} left as director` };
    }

    default:
      return { ...base, text: `${event.form} filing recorded` };
  }
}

function buildFlags(row) {
  const flags = [];

  if (row.assumed) {
    const rawRev = row.assumedFrom?.revenue;
    const rawProf = row.assumedFrom?.profit;
    const rawUnit = row.assumedFrom?.unit || 'lakhs';
    const hasRaw =
      typeof rawRev === 'number' && typeof rawProf === 'number';
    const revText = formatMoneyFromLakhs(row.revenue);
    const profText = formatProfitFromLakhs(row.profit).text;
    const detail = hasRaw
      ? `The filing says "${rawUnit}" with revenue ${rawRev} and profit ${rawProf}. Read literally, revenue would drop over 95% from surrounding years. We assumed the figures were meant to be crores (${revText} revenue, ${profText}) and marked this year clearly.`
      : `The unit in this filing appears to be mislabelled. We converted it to match surrounding years (${revText} revenue, ${profText}) and marked this year as assumed.`;

    flags.push({
      id: `${row.year}-assumed`,
      kind: 'assumed',
      label: 'Assumed unit',
      title: `Assumed unit for ${row.year}`,
      body: detail,
    });
  }

  if (row.previous) {
    const prevRev = formatMoneyFromLakhs(row.previous.revenue);
    const prevProf = formatProfitFromLakhs(row.previous.profit).text;
    const currRev = formatMoneyFromLakhs(row.revenue);
    const currProf = formatProfitFromLakhs(row.profit).text;
    const prevDate = row.previous.filed ? ` (${formatDate(row.previous.filed)})` : '';
    const currDate = row.filed ? ` (${formatDate(row.filed)})` : '';

    flags.push({
      id: `${row.year}-revised`,
      kind: 'revised',
      label: 'Revised',
      title: `Accounts for ${row.year} were revised`,
      body: `Earlier filing${prevDate} reported revenue ${prevRev} and profit ${prevProf}. The latest filing${currDate} reports revenue ${currRev} and profit ${currProf}. The growth line shows the latest figures.`,
    });
  }

  return flags;
}

function buildHeadline(validYears, incorporation) {
  if (validYears.length === 0) return '';
  const first = validYears[0];
  const latest = validYears[validYears.length - 1];
  const latestRevenueText = formatMoneyFromLakhs(latest.revenue);
  const profitInfo = formatProfitFromLakhs(latest.profit);
  const profitClause = profitInfo.isLoss
    ? `with a loss of ${profitInfo.amount}`
    : `with a profit of ${profitInfo.amount}`;
  const assumedTag = latest.assumed ? ' (assumed unit)' : '';

  if (validYears.length === 1) {
    return `In ${latest.year}, revenue was ${latestRevenueText}${assumedTag}, ${profitClause}.`;
  }

  const verb = latest.revenue > first.revenue ? 'reached' : 'stood at';
  if (incorporation && incorporation.monthYear !== 'date unknown') {
    return `Started in ${incorporation.monthYear}, revenue ${verb} ${latestRevenueText}${assumedTag} in ${latest.year}, ${profitClause}.`;
  }

  return `From ${first.year} to ${latest.year}, revenue ${verb} ${latestRevenueText}${assumedTag} in ${latest.year}, ${profitClause}.`;
}

/**
 * Turns output of clean(data) into display-ready headline, facts, and year rows.
 */
export function buildStory(cleaned) {
  if (!cleaned || cleaned.error) {
    return {
      error: cleaned?.error || 'Could not read this company record.',
      issues: cleaned?.issues || [],
    };
  }

  const { company, note = '', years = [], events = [], issues = [] } = cleaned;
  const incorporation = getIncorporationInfo(events);
  const directors = getCurrentDirectors(events);
  const shareholders = getLatestShareholders(events);

  const describedEvents = events.map(describeEvent);
  const eventsByYear = new Map();
  const knownYears = new Set(years.map((y) => y.year));
  const extraEvents = [];

  for (const event of describedEvents) {
    if (event.year && knownYears.has(event.year)) {
      const list = eventsByYear.get(event.year) || [];
      list.push(event);
      eventsByYear.set(event.year, list);
    } else {
      extraEvents.push(event);
    }
  }

  for (const list of eventsByYear.values()) {
    list.sort((a, b) => (a.filed || '').localeCompare(b.filed || ''));
  }

  const validYears = years.filter(
    (y) => typeof y.revenue === 'number' && Number.isFinite(y.revenue)
  );
  const maxRevenue = validYears.reduce(
    (max, y) => (y.revenue > max ? y.revenue : max),
    0
  );

  const rows = [];
  for (let i = 0; i < years.length; i++) {
    const raw = years[i];
    const isMissing = raw.revenue === null || raw.revenue === undefined;
    const isPartial = Boolean(
      incorporation && incorporation.isPartialYear && incorporation.year === raw.year
    );
    const prev = i > 0 ? rows[i - 1] : null;

    let growth = null;
    let growthNote = null;

    if (!isMissing) {
      if (isPartial) {
        growthNote = `Partial year (incorporated ${incorporation.dateLabel}) — no growth %`;
      } else if (!prev) {
        growthNote = 'First year in this data — no growth %';
      } else if (prev.isMissing) {
        growthNote = `No growth % (${prev.year} has no accounts in this data)`;
      } else if (prev.isPartial) {
        growthNote = `No growth % (${prev.year} was a partial year)`;
      } else if (prev.revenue <= 0) {
        growthNote = `No growth % (${prev.year} revenue was zero or negative)`;
      } else {
        const percent = ((raw.revenue - prev.revenue) / prev.revenue) * 100;
        growth = {
          percent,
          formatted: formatGrowth(percent),
          vsYear: prev.year,
          usesAssumed: Boolean(raw.assumed || prev.assumed),
        };
      }
    }

    const barWidthPercent =
      isMissing || maxRevenue <= 0 || raw.revenue <= 0
        ? 0
        : Math.max(0.8, Math.min(100, (raw.revenue / maxRevenue) * 100));

    rows.push({
      year: raw.year,
      isMissing,
      isPartial,
      revenue: raw.revenue,
      revenueText: isMissing ? null : formatMoneyFromLakhs(raw.revenue),
      profit: raw.profit,
      profitInfo: isMissing ? null : formatProfitFromLakhs(raw.profit),
      barWidthPercent,
      assumed: Boolean(raw.assumed),
      revised: Boolean(raw.previous),
      previous: raw.previous || null,
      growth,
      growthNote,
      flags: isMissing ? [] : buildFlags(raw),
      events: eventsByYear.get(raw.year) || [],
    });
  }

  const latestValid = validYears.length > 0 ? validYears[validYears.length - 1] : null;
  const facts = {
    latestRevenue: latestValid
      ? {
          value: latestValid.revenue,
          formatted: formatMoneyFromLakhs(latestValid.revenue),
          year: latestValid.year,
          assumed: Boolean(latestValid.assumed),
          revised: Boolean(latestValid.previous),
        }
      : null,
    latestProfit: latestValid
      ? {
          value: latestValid.profit,
          ...formatProfitFromLakhs(latestValid.profit),
          year: latestValid.year,
          assumed: Boolean(latestValid.assumed),
          revised: Boolean(latestValid.previous),
        }
      : null,
    directors,
    directorsText: directors.length > 0 ? joinList(directors) : 'Not listed in this data',
    shareholders,
  };

  return {
    company,
    note,
    headline: buildHeadline(validYears, incorporation),
    facts,
    maxRevenue,
    maxRevenueText: maxRevenue > 0 ? formatMoneyFromLakhs(maxRevenue) : null,
    incorporation,
    rows,
    extraEvents,
    issues,
  };
}
