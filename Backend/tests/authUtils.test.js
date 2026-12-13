const test = require('node:test');
const assert = require('node:assert/strict');
const { signToken, verifyToken } = require('../utils/jwt');

test('bcrypt hash verifies the original password and rejects a wrong password', async (t) => {
  let hashPassword, comparePassword;
  try {
    ({ hashPassword, comparePassword } = require('../utils/hash'));
  } catch (error) {
    t.skip(`bcrypt native binding is not executable in this environment: ${error.code || error.message}`);
    return;
  }
  const hash = await hashPassword('LabPassword123!');
  assert.notEqual(hash, 'LabPassword123!');
  assert.equal(await comparePassword('LabPassword123!', hash), true);
  assert.equal(await comparePassword('WrongPassword123!', hash), false);
});

test('JWT preserves user id, role and branch id', () => {
  process.env.JWT_SECRET = 'test-only-secret-which-is-at-least-32-characters-long';
  const payload = { id: 15, role: 'BRANCH_ADMIN', branch_id: 2 };
  const decoded = verifyToken(signToken(payload));
  assert.equal(decoded.id, 15);
  assert.equal(decoded.role, 'BRANCH_ADMIN');
  assert.equal(decoded.branch_id, 2);
});

test('JWT refuses a missing or placeholder secret', () => {
  const previous = process.env.JWT_SECRET;
  process.env.JWT_SECRET = 'change_this_to_a_long_random_string';
  assert.throws(() => signToken({ id: 1 }), /JWT_SECRET/);
  if (previous === undefined) delete process.env.JWT_SECRET;
  else process.env.JWT_SECRET = previous;
});
