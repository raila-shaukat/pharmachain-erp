// Repeatedly attempts login with wrong passwords to confirm lockout kicks in.
const axios = require('axios');

const BASE_URL = 'http://localhost:3000/api/auth/login';
const TARGET_EMAIL = process.env.TARGET_EMAIL || 'user1@pharmacychain.com';

(async () => {
  console.log(`Running brute-force test against ${TARGET_EMAIL}`);
  for (let i = 1; i <= 8; i++) {
    const res = await axios.post(
      BASE_URL,
      { email: TARGET_EMAIL, password: `wrongpass${i}` },
      { validateStatus: () => true }
    );
    console.log(`Attempt ${i}: Status ${res.status} ->`, res.data);
    if (res.status === 423) {
      console.log('  Account locked as expected. Lockout mechanism is working.');
      break;
    }
  }
})();
