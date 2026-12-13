// Tests whether the login endpoint is vulnerable to classic SQL injection.
// Run this AFTER starting the server with: node app.js
const axios = require('axios');

const BASE_URL = 'http://localhost:3000/api/auth/login';

const payloads = [
  { email: "' OR '1'='1", password: "' OR '1'='1" },
  { email: "admin' --", password: 'anything' },
  { email: "' UNION SELECT NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL FROM dual--", password: 'x' },
];

(async () => {
  console.log('Running SQL injection test against', BASE_URL);
  for (const payload of payloads) {
    try {
      const res = await axios.post(BASE_URL, payload, { validateStatus: () => true });
      console.log(`Payload: ${JSON.stringify(payload)} -> Status: ${res.status}`, res.data);
      if (res.status === 200) {
        console.log('  WARNING: payload returned a successful login! Possible SQL injection vulnerability.');
      } else {
        console.log('  OK: payload was rejected.');
      }
    } catch (err) {
      console.log('  Request failed:', err.message);
    }
  }
})();
