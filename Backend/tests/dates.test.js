const test = require('node:test');
const assert = require('node:assert/strict');
const { validateDateRange, validateExpiry, validateNotFuture, todayStr } = require('../utils/dates');

function shift(days) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

test('accepts an empty range and a normal past range', () => {
  assert.equal(validateDateRange('', ''), null);
  assert.equal(validateDateRange(shift(-10), shift(-1)), null);
  assert.equal(validateDateRange(shift(-3), todayStr()), null);
});

test('rejects a start date in the future', () => {
  assert.match(validateDateRange(shift(2), ''), /Start date cannot be in the future/);
});

test('rejects an end date before the start date', () => {
  assert.match(validateDateRange(shift(-1), shift(-5)), /before the start date/);
});

test('rejects an end date in the future and invalid dates', () => {
  assert.match(validateDateRange('', shift(3)), /End date cannot be in the future/);
  assert.match(validateDateRange('2026-02-31', ''), /not a valid date/);
});

test('expiry must be today or later', () => {
  assert.equal(validateExpiry(''), null);
  assert.equal(validateExpiry(todayStr()), null);
  assert.equal(validateExpiry(shift(30)), null);
  assert.match(validateExpiry(shift(-1)), /cannot be in the past/);
});

test('record date cannot be in the future', () => {
  assert.equal(validateNotFuture(shift(-1)), null);
  assert.match(validateNotFuture(shift(1), 'Record date'), /Record date cannot be in the future/);
});
