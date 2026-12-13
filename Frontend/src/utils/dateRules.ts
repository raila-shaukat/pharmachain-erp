// Date rules used by every form and filter (the backend enforces the same rules again):
//  - a START date can never be in the future
//  - an END date can never be before its start date, and not in the future for history filters
//  - a stock EXPIRY date can never be in the past

function pad(n: number): string {
  return String(n).padStart(2, '0');
}

/** Today's date (browser's local time) as YYYY-MM-DD, usable directly in <input type="date" min/max>. */
export function todayStr(): string {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Returns an error message, or null when the date range is fine. */
export function validateDateRange(start: string, end: string): string | null {
  const today = todayStr();
  if (start && start > today) return 'Start date cannot be in the future.';
  if (end && end > today) return 'End date cannot be in the future.';
  if (start && end && end < start) return 'End date cannot be before the start date.';
  return null;
}

/** Expiry must be today or later (empty is allowed). */
export function validateExpiry(value: string): string | null {
  if (!value) return null;
  if (value < todayStr()) return 'Expiry date cannot be in the past. Expired stock cannot be added.';
  return null;
}

/** A record date (e.g. an expense) cannot be in the future. */
export function validateNotFuture(value: string, label = 'Date'): string | null {
  if (value && value > todayStr()) return `${label} cannot be in the future.`;
  return null;
}
