// shared/pageLog.ts: the agent browser's console and network log as the agent reads it, its secrets redacted
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { BODY_MAX, logSays, netFailed, redactBody, redactHeaders, redactUrl } from '../src/shared/pageLog.ts'

test('page log: cookies, auth and a body’s secret fields redacted; other text as it is, cut long', () => {
  assert.deepEqual(redactHeaders({ Cookie: 'sid=1', authorization: 'Bearer fake-secret', 'Set-Cookie': 'a=b', 'Content-Type': 'application/json', 'X-Api-Key': 'k' }), {
    Cookie: '[redacted]',
    authorization: '[redacted]',
    'Set-Cookie': '[redacted]',
    'Content-Type': 'application/json',
    'X-Api-Key': '[redacted]',
  })
  assert.equal(redactBody('{"email":"a@b.co","password":"hunter2","user":{"api_key":"k","name":"Ann","author":"Bo"}}', 'application/json'), '{"email":"a@b.co","password":"[redacted]","user":{"api_key":"[redacted]","name":"Ann","author":"Bo"}}')
  assert.equal(redactBody('[{"token":"t","n":1}]'), '[{"token":"[redacted]","n":1}]', 'JSON by its look too')
  assert.equal(redactBody('{"api_keys":["sk-1"],"session":{"id":3},"ok":[1],"token":null}'), '{"api_keys":["[redacted]"],"session":{"id":"[redacted]"},"ok":[1],"token":null}', 'under a secret key: in a list or deeper too')
  assert.deepEqual(redactHeaders({ 'x-goog-api-key': 'k', 'api-key': 'k', 'x-amz-security-token': 't', Accept: '*/*' }), { 'x-goog-api-key': '[redacted]', 'api-key': '[redacted]', 'x-amz-security-token': '[redacted]', Accept: '*/*' })
  assert.equal(redactBody('email=a%40b.co&password=x+y&name=Ann+Lee', 'application/x-www-form-urlencoded'), 'email=a@b.co&password=[redacted]&name=Ann Lee')
  assert.equal(redactBody('{not json', 'application/json'), '{not json')
  assert.equal(redactBody('plain text'), 'plain text')
  assert.equal(redactBody(undefined), undefined)
  assert.match(redactBody('x'.repeat(BODY_MAX + 5))!, /… \(5 more characters\)$/)
  assert.equal(redactUrl('http://localhost:3000/cb?code=1&access_token=abc'), 'http://localhost:3000/cb?code=1&access_token=%5Bredacted%5D')
  assert.equal(redactUrl('http://localhost:3000/a?q=1'), 'http://localhost:3000/a?q=1')
})

test('page log: network lines as a table, --failed’s rule, one request whole, the console by level', () => {
  const network = [
    { n: 14, page: 2, method: 'POST', url: 'http://localhost:3000/api/signup', status: 500, ms: 212 },
    { n: 19, page: 2, method: 'GET', url: 'http://localhost:3000/avatars/me.png', status: 404, ms: 18 },
    { n: 20, page: 2, method: 'GET', url: 'http://localhost:3000/app.js', failed: 'net::ERR_CONNECTION_REFUSED', ms: 3 },
    { n: 21, page: 2, method: 'GET', url: 'http://localhost:3000/slow' },
  ]
  assert.deepEqual(network.map(netFailed), [true, true, true, false])
  assert.equal(
    logSays('network', { url: 'http://localhost:3000/signup', network }),
    [
      '#14  POST  /api/signup      500     212 ms',
      '#19  GET   /avatars/me.png  404     18 ms',
      '#20  GET   /app.js          failed  3 ms    net::ERR_CONNECTION_REFUSED',
      '#21  GET   /slow            …',
    ].join('\n'),
  )
  assert.equal(logSays('network', { network: [] }), '(no requests on this page)')
  const one = logSays('network', { request: { ...network[0], reqHeaders: { Cookie: '[redacted]' }, reqBody: '{"password":"[redacted]"}', resHeaders: {}, resBody: '{"error":"duplicate key"}', mime: 'application/json' } })
  assert.equal(one, ['#14 POST http://localhost:3000/api/signup', '500 in 212 ms · application/json', 'request headers:', '  Cookie: [redacted]', '→ {"password":"[redacted]"}', 'response headers:', '← {"error":"duplicate key"}'].join('\n'))
  assert.equal(logSays('console', { console: [{ page: 1, level: 'warning', text: 'old API', src: '/app.js:3' }, { page: 1, level: 'info', text: 'hi' }], more: 2 }), '(2 earlier gone: 500 at most)\nwarning old API  (/app.js:3)\ninfo    hi')
  assert.equal(logSays('console', {}), '(nothing in the console on this page)')
})
