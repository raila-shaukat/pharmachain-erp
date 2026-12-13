const jwt = require('jsonwebtoken');
require('dotenv').config();

function getSecret() {
  const secret = process.env.JWT_SECRET;
  if (!secret || secret.length < 32 || secret === 'change_this_to_a_long_random_string') {
    throw new Error('JWT_SECRET must be set to a unique random value of at least 32 characters');
  }
  return secret;
}

function signToken(payload) {
  return jwt.sign(payload, getSecret(), { expiresIn: '8h' });
}

function verifyToken(token) {
  return jwt.verify(token, getSecret());
}

module.exports = { signToken, verifyToken };
