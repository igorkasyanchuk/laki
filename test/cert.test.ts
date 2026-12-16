// a certificate Chromium refuses, and whether you may trust it (src/shared/cert.ts; main's certificate-error)
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { agentLocal, certAsk, local } from '../src/main/guards.ts'
import { fpHex, loadSays } from '../src/shared/cert.ts'

const cert = { fingerprint: 'sha256/8yu92yv3KFv0CcXMXkMJC7HZEIj2kCJU+e3hQ//g1Ww=', subjectName: 'Demo appliance', issuerName: 'Demo appliance', validStart: 1764720000, validExpiry: 1764892800 }
const AUTH = 'net::ERR_CERT_AUTHORITY_INVALID'

test('a certificate you may trust: an IP address or this Mac, three reasons; pinned to its host, port and fingerprint', () => {
  const c = certAsk('https://192.168.1.20:5173/app', AUTH, cert)!
  assert.equal(c.host, '192.168.1.20:5173')
  assert.equal(c.key, `192.168.1.20:5173|${cert.fingerprint}`)
  assert.equal(c.fp, 'F3:2B:BD:DB:2B:F7:28:5B:F4:09:C5:CC:5E:43:09:0B:B1:D9:10:88:F6:90:22:54:F9:ED:E1:43:FF:E0:D5:6C')
  assert.deepEqual([c.from, c.until], [1764720000000, 1764892800000])
  assert.match(c.why, /signed it itself/)
  for (const u of ['https://10.0.0.1/', 'https://[fe80::1]:8443/', 'https://localhost:5173/', 'https://shop.localhost:3000/', 'https://127.0.0.1/', 'wss://192.168.1.20:5173/hmr']) assert.ok(certAsk(u, AUTH, cert), u)
  assert.equal(certAsk('https://10.0.0.1/', AUTH, cert)!.host, '10.0.0.1:443')
  for (const e of ['net::ERR_CERT_DATE_INVALID', 'net::ERR_CERT_COMMON_NAME_INVALID', 'ERR_CERT_AUTHORITY_INVALID']) assert.ok(certAsk('https://10.0.0.1/', e, cert), e)
  // never a site by its name, nor one Chromium refuses for more than that, nor one with no fingerprint to pin
  for (const u of ['https://example.com/', 'https://10.0.0.1.evil.example/', 'https://localhost.evil.example/', 'https://router.local/', 'http://10.0.0.1/', 'nonsense']) assert.equal(certAsk(u, AUTH, cert), undefined, u)
  for (const e of ['net::ERR_CERT_REVOKED', 'net::ERR_CERT_WEAK_KEY', 'net::ERR_SSL_PINNED_KEY_NOT_IN_CERT_CHAIN']) assert.equal(certAsk('https://10.0.0.1/', e, cert), undefined, e)
  assert.equal(certAsk('https://10.0.0.1/', AUTH, { ...cert, fingerprint: '' }), undefined)
})

test('a failed page in words; the agent browser’s addresses: this Mac’s, over https too', () => {
  assert.match(loadSays(AUTH), /^Not opened\. No authority/)
  assert.match(loadSays('ERR_CERT_REVOKED'), /its certificate isn’t safe \(ERR_CERT_REVOKED\)/)
  assert.equal(loadSays('ERR_CONNECTION_REFUSED'), 'ERR_CONNECTION_REFUSED')
  assert.equal(fpHex('sha256/AQI='), '01:02')
  assert.deepEqual(['https://localhost:5173/', 'http://127.0.0.1:3000/', 'https://192.168.1.20/', 'https://localhost.evil.example/', 'ftp://localhost/'].map(agentLocal), [true, true, false, false, false])
  assert.equal(local('https://localhost:5173/'), false, 'the Preview still starts on http')
})
