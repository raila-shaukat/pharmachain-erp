// Pakistani phone number rules (the server checks the same rules again).
//   Mobile   : 03XX-XXXXXXX (11 digits) or +92 3XX XXXXXXX
//   Landline : 0 + area code + number (9-11 digits), e.g. 051-1234567, or a company UAN like 021-111-438-901

const strip = (v: string) => v.replace(/[\s\-()]/g, '');

export function isPkMobile(value: string): boolean {
  return /^(03\d{9}|\+?923\d{9})$/.test(strip(value));
}

export function isPkLandline(value: string): boolean {
  const d = strip(value);
  if (isPkMobile(d)) return false;
  return /^0[1-9]\d{7,9}$/.test(d) || /^\+?92[1-9]\d{8,9}$/.test(d) || /^0[1-9]\d{1,2}111\d{6}$/.test(d);
}

export const MOBILE_HINT = 'Enter an 11-digit mobile number, e.g. 0300-1234567';
export const ANY_PHONE_HINT = 'Mobile (0300-1234567) or landline (051-1234567)';

/** Returns an error message, or null when the mobile number is fine. Empty is treated as missing by the caller. */
export function validateMobile(value: string): string | null {
  if (!value.trim()) return null;
  return isPkMobile(value) && /^[0-9+\-\s()]+$/.test(value)
    ? null
    : 'Mobile number must be a valid Pakistani number of 11 digits, e.g. 0300-1234567 (not more, not less).';
}

export function validateAnyPhone(value: string): string | null {
  if (!value.trim()) return null;
  const ok = /^[0-9+\-\s()]+$/.test(value) && (isPkMobile(value) || isPkLandline(value));
  return ok ? null : 'Phone number must be a valid Pakistani mobile (0300-1234567) or landline (051-1234567) number.';
}

/** Supplier contact may also be an email / name; only phone-looking text is checked. */
export function validateContact(value: string): string | null {
  const text = value.trim();
  if (!text) return null;
  return /^[0-9+\-\s()]+$/.test(text) ? validateAnyPhone(text) : null;
}

/** Keeps only characters that can be part of a phone number while typing. */
export function cleanPhoneInput(value: string): string {
  return value.replace(/[^0-9+\-\s()]/g, '').slice(0, 16);
}
