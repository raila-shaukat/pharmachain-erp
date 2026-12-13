// Shared date rules (same rules are enforced again in the React forms).
//  - A start date can never be in the future.
//  - An end date can never be before its start date, and never in the future
//    for history filters (audit logs / reports).
//  - A stock expiry date can never be in the past (expired stock cannot be added).

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function pad(n) { return String(n).padStart(2, '0'); }

// Today's date in the SERVER's local timezone as YYYY-MM-DD.
function todayStr() {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function isValidDateStr(value) {
  if (typeof value !== 'string' || !DATE_RE.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

// Returns an error message string, or null when the range is fine.
function validateDateRange(start, end) {
  const today = todayStr();
  if (start && !isValidDateStr(start)) return 'Start date is not a valid date (use YYYY-MM-DD).';
  if (end && !isValidDateStr(end)) return 'End date is not a valid date (use YYYY-MM-DD).';
  if (start && start > today) return 'Start date cannot be in the future.';
  if (end && end > today) return 'End date cannot be in the future.';
  if (start && end && end < start) return 'End date cannot be before the start date.';
  return null;
}

// Expiry must be a valid date that is today or later.
function validateExpiry(value) {
  if (!value) return null; // expiry is optional
  if (!isValidDateStr(value)) return 'Expiry date is not a valid date (use YYYY-MM-DD).';
  if (value < todayStr()) return 'Expiry date cannot be in the past. Expired stock cannot be added.';
  return null;
}

// A record date (e.g. finance entry) cannot be in the future.
function validateNotFuture(value, label = 'Date') {
  if (!value) return null;
  if (!isValidDateStr(value)) return `${label} is not a valid date (use YYYY-MM-DD).`;
  if (value > todayStr()) return `${label} cannot be in the future.`;
  return null;
}

module.exports = { todayStr, isValidDateStr, validateDateRange, validateExpiry, validateNotFuture };
