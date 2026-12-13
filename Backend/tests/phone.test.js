const test = require('node:test');
const assert = require('node:assert/strict');
const { checkMobile, checkAnyPhone, checkContact } = require('../utils/phone');

test('valid mobile numbers are accepted and tidied', () => {
  assert.equal(checkMobile('03001234567').value, '0300-1234567');
  assert.equal(checkMobile('0300-1234567').value, '0300-1234567');
  assert.equal(checkMobile('+92 300 1234567').value, '0300-1234567');
  assert.equal(checkMobile('923451234567').value, '0345-1234567');
  assert.equal(checkMobile('').value, null);
});

test('wrong-length or wrong-format mobiles are rejected', () => {
  for (const bad of ['030012345678', '0300123456789', '0300123456', '12345678901', '04001234567', '+923001234', 'abcdefghijk', '0300-123-4567-89']) {
    assert.ok(checkMobile(bad).error, `should reject ${bad}`);
  }
});

test('landline or mobile accepted for branches', () => {
  assert.ok(checkAnyPhone('051-1111111').value);
  assert.ok(checkAnyPhone('042-35761234').value);
  assert.ok(checkAnyPhone('0300-1234567').value);
  assert.ok(checkAnyPhone('12345').error);
  assert.ok(checkAnyPhone('051-12345678901').error);
});

test('supplier contact: phones are checked, emails/names are allowed', () => {
  assert.ok(checkContact('0300123456789').error);
  assert.equal(checkContact('sales@getz.com').value, 'sales@getz.com');
  assert.ok(checkContact('021-111-438-901').value);
});
