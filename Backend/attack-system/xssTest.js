// Tests whether input fields reflect a script payload unescaped.
const axios = require('axios');

const BASE_URL = 'http://localhost:3000/api';
const XSS_PAYLOAD = '<script>alert("xss")</script>';

(async () => {
  console.log('Running XSS test...');
  try {
    const token = process.env.TEST_TOKEN;
    if (!token) {
      console.error('Set TEST_TOKEN to a valid lab JWT.');
      process.exit(2);
    }
    const res = await axios.post(
      `${BASE_URL}/customers`,
      { name: XSS_PAYLOAD, phone: '0000000000' },
      { headers: { Authorization: `Bearer ${token}` }, validateStatus: () => true }
    );
    console.log('Status:', res.status, res.data);
    const stored = JSON.stringify(res.data);
    if (stored.includes('<script>')) {
      console.log('  WARNING: raw script tag was stored/reflected unescaped. Possible XSS.');
    } else {
      console.log('  OK: payload was not reflected as raw HTML/script.');
    }
  } catch (err) {
    console.log('Request failed:', err.message);
  }
})();
