const { test } = require('node:test');
const assert = require('node:assert/strict');
const { route: loadRoute } = require('./server-test-helpers.cjs');
function route(onInput) {
  const loaded = loadRoute('../app/api/research/route.ts', onInput);
  return { post: loaded.POST, child: loaded.child };
}
const request = () => new Request('http://localhost/api/research', { method: 'POST', body: JSON.stringify({ question: 'Obesity candidates' }) });

test('forwards progress before the terminal result and handles split JSON records', async () => {
  const { post, child } = route(child => setImmediate(() => child.stdout.emit('data', '{"type":"progress","stage":"discovery"}\n')));
  const response = await post(request());
  assert.equal(response.headers.get('Content-Type'), 'application/x-ndjson');
  const reader = response.body.getReader();
  const first = await reader.read();
  assert.equal(JSON.parse(new TextDecoder().decode(first.value)).stage, 'discovery');
  child.stdout.emit('data', '{"type":"res');
  child.stdout.emit('data', 'ult","result":{"sources":[]}}\n');
  child.emit('close', 0);
  const next = await reader.read();
  assert.equal(JSON.parse(new TextDecoder().decode(next.value)).type, 'result');
  assert.equal((await reader.read()).done, true);
});

test('cancellation terminates the child without closing an already closed stream', async () => {
  const { post, child } = route();
  const response = await post(request());
  await response.body.cancel();
  assert.equal(child.kills, 1);
});

test('an incomplete bridge response produces a terminal error', async () => {
  const { post, child } = route();
  const response = await post(request());
  child.emit('close', 1);
  const event = JSON.parse(await response.text());
  assert.match(event.error, /before a complete result/);
});

test('rejects invalid questions before starting research', async () => {
  const { post } = route();
  const response = await post(new Request('http://localhost/api/research', { method: 'POST', body: '{}' }));
  assert.equal(response.status, 400);
});

test('completed research issues an owner-scoped workspace with stable source IDs', async () => {
  const { post } = route(child => setImmediate(() => {
    child.stdout.emit('data', JSON.stringify({ type: 'result', result: { question: 'Obesity', sources: [{ url: 'https://example.com/trial', text: 'Evidence' }] } })+'\n');
    child.emit('close', 0);
  }));
  const response = await post(request());
  assert.match(response.headers.get('Set-Cookie'), /HttpOnly; SameSite=Strict/);
  const result = JSON.parse((await response.text()).trim()).result;
  assert.ok(result.workspace_id);
  assert.equal(result.sources[0].id, 'S1');
});
