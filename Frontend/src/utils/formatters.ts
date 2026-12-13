export function formatCurrency(value: number | string | null | undefined): string {
  const num = Number(value ?? 0);
  if (Number.isNaN(num)) return 'PKR 0.00';
  return `PKR ${num.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function formatNumber(value: number | string | null | undefined): string {
  const num = Number(value ?? 0);
  if (Number.isNaN(num)) return '0';
  return num.toLocaleString('en-US');
}

export function formatDateTime(value: string | null | undefined): string {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatDate(value: string | null | undefined): string {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

export function daysUntil(dateValue: string | null | undefined): number | null {
  if (!dateValue) return null;
  const target = new Date(dateValue);
  if (Number.isNaN(target.getTime())) return null;
  const diffMs = target.getTime() - Date.now();
  return Math.ceil(diffMs / (1000 * 60 * 60 * 24));
}

export function normalizeRecord<T>(row: unknown): T {
  if (!row || typeof row !== 'object' || Array.isArray(row)) {
    return row as T;
  }
  const source = row as Record<string, unknown>;
  const normalized: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(source)) {
    const lowerKey = key.toLowerCase();
    if (!(lowerKey in normalized)) {
      normalized[lowerKey] = val;
    }
  }
  return normalized as T;
}

export function unwrapList<T>(payload: unknown, candidateKeys: string[]): T[] {
  if (Array.isArray(payload)) {
    return payload.map((item) => normalizeRecord<T>(item));
  }
  if (payload && typeof payload === 'object') {
    const record = payload as Record<string, unknown>;
    for (const key of [...candidateKeys, 'data', 'rows', 'items', 'results']) {
      const value = record[key];
      if (Array.isArray(value)) {
        return value.map((item) => normalizeRecord<T>(item));
      }
    }
  }
  return [];
}
