const { test } = require('node:test');
const assert = require('node:assert/strict');
const { sessions } = require('./server-test-helpers.cjs');
function request(origin, url = 'http://localhost:3000/api/research', fetchSite = 'same-origin') {
  return new Request(url, { headers: { origin, 'sec-fetch-site': fetchSite } });
}
test('Next dev loopback canonicalization accepts the browser origin on the same port', () => {
  assert.equal(sessions.sameOrigin(request('http://127.0.0.1:3000')), true);
  assert.equal(sessions.sameOrigin(request('http://localhost:3000', 'http://127.0.0.1:3000/api/research')), true);
  assert.equal(sessions.sameOrigin(request('http://[::1]:3000')), true);
});
test('loopback compatibility does not authorize external origins, ports, schemes or cross-site requests', () => {
  for (const origin of ['https://foreign.example', 'http://localhost:4000', 'https://localhost:3000', 'http://localhost.attacker.example:3000', 'null', 'http://localhost:3000/path']) {
    assert.equal(sessions.sameOrigin(request(origin)), false, origin);
  }
  assert.equal(sessions.sameOrigin(request('http://127.0.0.1:3000', undefined, 'cross-site')), false);
  assert.equal(sessions.sameOrigin(request('http://127.0.0.1:3000', 'https://trialsignal.example/api/research')), false);
});
