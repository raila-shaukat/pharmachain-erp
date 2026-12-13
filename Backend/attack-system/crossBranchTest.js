// Confirms a Branch Admin/User token from one branch cannot see another branch's data.
const axios = require('axios');

const BASE_URL = 'http://localhost:3000/api';

(async () => {
  const tokenBranchA = process.env.TOKEN_BRANCH_A;
  if (!tokenBranchA) {
    console.error('Set TOKEN_BRANCH_A to a valid Branch Admin/User JWT for the isolated lab.');
    process.exit(2);
  }
  console.log('Running cross-branch isolation test...');
  const res = await axios.get(`${BASE_URL}/stock`, {
    headers: { Authorization: `Bearer ${tokenBranchA}` },
    validateStatus: () => true,
  });
  console.log('Status:', res.status);
  if (res.status !== 200 || !Array.isArray(res.data.stock)) {
    console.error('Test inconclusive: expected HTTP 200 and a stock array.');
    process.exit(2);
  }
  const payload = JSON.parse(Buffer.from(tokenBranchA.split('.')[1], 'base64url').toString('utf8'));
  const expectedBranchId = Number(payload.branch_id);
  if (res.data.stock.length === 0) {
    console.error('Test inconclusive: this lab branch has no stock rows to verify.');
    process.exit(2);
  }
  const branchIds = new Set(res.data.stock.map((row) => Number(row.branch_id)));
  console.log('Expected branch:', expectedBranchId, 'Visible branches:', [...branchIds]);
  if (!expectedBranchId || [...branchIds].some((id) => id !== expectedBranchId)) {
    console.error('FAIL: response contains data outside the JWT branch, or token has no branch.');
    process.exitCode = 1;
  } else {
    console.log('PASS: every returned stock row belongs to the token branch.');
  }
})();
