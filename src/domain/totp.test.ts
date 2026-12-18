import test from 'node:test';
import assert from 'node:assert/strict';
import { generateTotp, verifyTotp } from './totp';

// Official RFC 6238 SHA-1 test secret ("12345678901234567890" base32-encoded)
const RFC6238_SECRET = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ';

test('matches official RFC 6238 SHA-1 test vector at T=59s', async () => {
  const code = await generateTotp(RFC6238_SECRET, 59_000, 30, 8);
  assert.equal(code, '94287082');
});

test('verifies valid 6-digit TOTP within clock drift window and rejects wrong codes', async () => {
  const now = 1_700_000_000_000;
  const code = await generateTotp(RFC6238_SECRET, now);
  assert.equal(await verifyTotp(RFC6238_SECRET, code, now), true);
  assert.equal(await verifyTotp(RFC6238_SECRET, code, now + 29_000), true);
  assert.equal(await verifyTotp(RFC6238_SECRET, '000000', now), false);
  assert.equal(await verifyTotp(RFC6238_SECRET, 'abc', now), false);
});
