// Shared by the bank functions. Lives outside netlify/functions so it isn't deployed as one.
const { createHash, timingSafeEqual } = require('crypto');

const sha256 = (s) => createHash('sha256').update(String(s)).digest();

// Every reply, errors included, is marked no-store: these carry bank data.
const reply = (statusCode, body) => ({
  statusCode,
  headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  body: JSON.stringify(body),
});

// True only when LEDGERLY_KEY is set and the x-ledgerly-key header matches it.
// Hashing first gives equal lengths, which timingSafeEqual needs.
const isAuthorised = (event) => {
  const expected = process.env.LEDGERLY_KEY;
  const given = event?.headers?.['x-ledgerly-key'];
  if (!expected || !given) return false;
  return timingSafeEqual(sha256(given), sha256(expected));
};

const unauthorised = () => reply(401, { error: 'unauthorised' });

module.exports = { reply, isAuthorised, unauthorised };
