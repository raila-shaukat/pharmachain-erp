const test = require('node:test');
const assert = require('node:assert/strict');
const { toCSV } = require('../utils/csv');

test('CSV escapes commas, quotes and formula injection', () => {
  const out = toCSV([{ key: 'a', label: 'A' }, { key: 'b', label: 'B' }], [{ a: 'x,"y"', b: '=SUM(1,2)' }, { a: 5, b: null }]);
  assert.ok(out.includes('"x,""y"""'));
  assert.ok(out.includes("'=SUM(1,2)"));
  assert.ok(out.includes('\r\n5,'));
});
