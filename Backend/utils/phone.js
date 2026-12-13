// Pakistani phone number rules (same rules are applied again in the React forms).
//   Mobile   : 03XX-XXXXXXX  (11 digits)   or  +92 3XX XXXXXXX  (12 digits with country code)
//   Landline : 0 + area code + number, 9 to 11 digits in total, e.g. 051-1234567, 021-35761234
// Spaces, dashes and brackets are ignored while checking.

function digitsOf(value) {
  return String(value).replace(/[\s\-()]/g, '');
}

function isMobile(value) {
  return /^(03\d{9}|\+?923\d{9})$/.test(digitsOf(value));
}

function isLandline(value) {
  const d = digitsOf(value);
  if (isMobile(d)) return false;
  // normal landline, or a company UAN number such as 021-111-438-901
  return /^0[1-9]\d{7,9}$/.test(d) || /^\+?92[1-9]\d{8,9}$/.test(d) || /^0[1-9]\d{1,2}111\d{6}$/.test(d);
}

// Mobile numbers are stored in one tidy shape: 0300-1234567
function tidyMobile(value) {
  let d = digitsOf(value).replace(/^\+?92/, '0');
  if (!d.startsWith('0')) d = `0${d}`;
  return `${d.slice(0, 4)}-${d.slice(4)}`;
}

const MOBILE_MSG = 'Mobile number must be a valid Pakistani number of 11 digits, e.g. 0300-1234567 (or +92 300 1234567).';
const ANY_MSG = 'Phone number must be a valid Pakistani mobile (0300-1234567) or landline (051-1234567) number.';

// Returns { value } (cleaned number) or { error }. Empty input -> { value: null }.
function checkMobile(raw) {
  if (raw === undefined || raw === null || String(raw).trim() === '') return { value: null };
  if (!/^[0-9+\-\s()]+$/.test(String(raw))) return { error: MOBILE_MSG };
  return isMobile(raw) ? { value: tidyMobile(raw) } : { error: MOBILE_MSG };
}

function checkAnyPhone(raw) {
  if (raw === undefined || raw === null || String(raw).trim() === '') return { value: null };
  const text = String(raw).trim();
  if (!/^[0-9+\-\s()]+$/.test(text)) return { error: ANY_MSG };
  if (isMobile(text)) return { value: tidyMobile(text) };
  return isLandline(text) ? { value: text.replace(/\s+/g, ' ') } : { error: ANY_MSG };
}

// Supplier "contact" may be a phone number OR an email / name. Only phone-looking values are checked.
function checkContact(raw) {
  if (raw === undefined || raw === null || String(raw).trim() === '') return { value: null };
  const text = String(raw).trim();
  if (/^[0-9+\-\s()]+$/.test(text)) return checkAnyPhone(text);
  return { value: text };
}

module.exports = { isMobile, isLandline, checkMobile, checkAnyPhone, checkContact, MOBILE_MSG, ANY_MSG };
