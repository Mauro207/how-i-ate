const crypto = require('crypto');

const generateKey = () => `hia_${crypto.randomBytes(32).toString('base64url')}`;
const hashKey = (key) => crypto.createHash('sha256').update(key).digest('hex');

module.exports = { generateKey, hashKey };
