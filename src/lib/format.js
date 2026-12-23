const MONTH_SHORT = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

const MONTH_LONG = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

const MINUS = '−';

const lakhNumber = new Intl.NumberFormat('en-IN', {
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});

const croreNumber = new Intl.NumberFormat('en-IN', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const countNumber = new Intl.NumberFormat('en-IN', {
  maximumFractionDigits: 0,
});

function parseIsoParts(isoDate) {
  if (typeof isoDate !== 'string') return null;
  const match = isoDate.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  return { year, month, day };
}

/**
 * Formats an amount given in LAKHS using Indian units:
 * below 100 lakh -> lakh, otherwise -> crore.
 */
export function formatMoneyFromLakhs(lakhs) {
  if (typeof lakhs !== 'number' || !Number.isFinite(lakhs)) return '—';
  const sign = lakhs < 0 ? MINUS : '';
  const abs = Math.abs(lakhs);

  if (abs < 100) {
    return `${sign}₹${lakhNumber.format(abs)} lakh`;
  }
  const crores = abs / 100;
  return `${sign}₹${croreNumber.format(crores)} crore`;
}

/**
 * Formats an amount given in raw Indian rupees (INR).
 */
export function formatMoneyFromInr(inr) {
  if (typeof inr !== 'number' || !Number.isFinite(inr)) return '—';
  return formatMoneyFromLakhs(inr / 100000);
}

/**
 * Formats a profit/loss amount given in lakhs so colour is never the only signal.
 */
export function formatProfitFromLakhs(lakhs) {
  if (typeof lakhs !== 'number' || !Number.isFinite(lakhs)) {
    return { text: '—', isLoss: false, amount: '—' };
  }
  const isLoss = lakhs < 0;
  const amount = formatMoneyFromLakhs(Math.abs(lakhs));
  return {
    text: isLoss ? `Loss ${amount}` : amount,
    amount,
    isLoss,
  };
}

/**
 * Formats an integer count with Indian grouping, e.g. 15000 -> "15,000".
 */
export function formatCount(value) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return '—';
  return countNumber.format(value);
}

/**
 * Formats ISO YYYY-MM-DD as "11 Jul 2016" without timezone shifting.
 */
export function formatDate(isoDate) {
  const parts = parseIsoParts(isoDate);
  if (!parts) return 'date unknown';
  return `${parts.day} ${MONTH_SHORT[parts.month - 1]} ${parts.year}`;
}

/**
 * Formats ISO YYYY-MM-DD as "July 2016" without timezone shifting.
 */
export function formatMonthYear(isoDate) {
  const parts = parseIsoParts(isoDate);
  if (!parts) return 'date unknown';
  return `${MONTH_LONG[parts.month - 1]} ${parts.year}`;
}

/**
 * Formats a percentage change, e.g. 122.7 -> "+123%", -7.6 -> "−8%".
 */
export function formatGrowth(percent) {
  if (typeof percent !== 'number' || !Number.isFinite(percent)) return null;
  const rounded = Math.round(percent);
  if (Object.is(rounded, -0) || rounded === 0) return '0%';
  if (rounded > 0) return `+${rounded}%`;
  return `${MINUS}${Math.abs(rounded)}%`;
}

/**
 * Joins a list of strings in plain English, e.g. ["A", "B"] -> "A and B".
 */
export function joinList(items) {
  const clean = items.filter((item) => typeof item === 'string' && item.trim());
  if (clean.length === 0) return '';
  if (clean.length === 1) return clean[0];
  if (clean.length === 2) return `${clean[0]} and ${clean[1]}`;
  return `${clean.slice(0, -1).join(', ')} and ${clean[clean.length - 1]}`;
}
