import test from 'node:test';
import assert from 'node:assert/strict';

process.env.SESSION_SECRET='videogo-test-secret-with-at-least-32-characters';
const {createTotpSecret,totpAt,verifyTotp,encryptTotpSecret,decryptTotpSecret}=await import('../src/services/totp.js');

test('matches RFC 6238 SHA-1 six-digit vector',()=>{
  const secret='GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ';
  assert.equal(totpAt(secret,59000),'287082');
  assert.equal(verifyTotp(secret,'287082',59000),true);
  assert.equal(verifyTotp(secret,'287083',59000),false);
});

test('generates secrets and encrypts them at rest',()=>{
  const secret=createTotpSecret(),encrypted=encryptTotpSecret(secret);
  assert.match(secret,/^[A-Z2-7]{32}$/);
  assert.notEqual(encrypted,secret);
  assert.equal(decryptTotpSecret(encrypted),secret);
});
