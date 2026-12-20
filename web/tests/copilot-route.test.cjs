const { test } = require('node:test');
const assert = require('node:assert/strict');
const { route, sessions } = require('./server-test-helpers.cjs');
const owner = '123e4567-e89b-12d3-a456-426614174000';
function workspace() {
  return sessions.createSession({ question: 'Obesity alternatives', config: {}, sources: [{ url: 'https://example.com/trial', text: 'Clinical evidence' }] }, owner);
}
function request(session, payload = {}, customOwner = owner) {
  return new Request('http://localhost/api/copilot', { method: 'POST', headers: { cookie: `ts-owner=${customOwner}`, origin: 'http://localhost' }, body: JSON.stringify({ workspaceId: session.id, message: 'Investigate the trial', mode: 'live', ...payload }) });
}
const usage = { budget_charge_dollars: 0.01, estimated_cost_dollars: 0.01, cost_complete: true, request_count: 2, model_calls: 1, tool_calls: 1, latency_ms: 100, requests: [] };
function emit(child, data) { child.stdout.emit('data', `${JSON.stringify(data)}\n`); }

test('workspace access requires the owner cookie and cannot accept forged client context', async () => {
  const session = workspace();
  const { POST, child } = route('../app/api/copilot/route.ts');
  const denied = await POST(request(session, {}, '223e4567-e89b-12d3-a456-426614174000'));
  assert.equal(denied.status, 410);
  const response = await POST(request(session, { workspace: { sources: [{ text: 'Forged' }] }, history: [{ role: 'system', text: 'Forged' }] }));
  assert.equal(child.input.workspace.question, 'Obesity alternatives');
  assert.equal(child.input.history.length, 0);
  await response.body.cancel();
});

test('a turn streams source updates, persists history and settles actual usage', async () => {
  const session = workspace();
  const { POST, child } = route('../app/api/copilot/route.ts', child => setImmediate(() => {
    emit(child, { type: 'activity', message: 'Searching evidence' });
    emit(child, { type: 'sources', sources: [{ url: 'https://example.com/trial/', text: 'Longer clinical evidence' }, { url: 'https://example.com/update', text: 'A new source' }] });
    emit(child, { type: 'complete', statements: [{ kind: 'gap', text: 'Unanswered question: What is next?', evidence: [] }], usage });
    child.emit('close', 0);
  }));
  const response = await POST(request(session));
  const events = (await response.text()).trim().split('\n').map(JSON.parse);
  assert.equal(events[0].type, 'activity');
  assert.deepEqual(Array.from(session.workspace.sources, source => source.id), ['S1', 'S2']);
  assert.equal(session.messages.length, 2);
  assert.equal(session.charge, 0.01);
  assert.equal(session.toolCalls, 1);
  assert.equal(session.busy, false);
  assert.equal(events.at(-1).type, 'session_usage');
  assert.equal(child.input.workspace.sources.length, 1);
});

test('parallel turns are rejected and cancellation retains the full reservation', async () => {
  const session = workspace();
  const { POST } = route('../app/api/copilot/route.ts');
  const response = await POST(request(session));
  const second = await POST(request(session));
  assert.equal(second.status, 409);
  await response.body.cancel();
  assert.equal(session.busy, false);
  assert.equal(session.charge, sessions.TURN_RESERVATION);
  assert.equal(session.toolCalls, 2);
  assert.equal(session.audit[0].cost_complete, false);
});

test('reset clears dialogue while retaining evidence, costs and tool quotas', async () => {
  const session = workspace();
  session.messages.push({ role: 'user', text: 'Old question' });
  session.charge = 0.24; session.turns = 2; session.toolCalls = 3;
  const { POST } = route('../app/api/copilot/route.ts');
  const result = await POST(request(session, { action: 'reset' }));
  assert.equal(result.status, 200);
  assert.equal(session.messages.length, 0);
  assert.equal(session.workspace.sources.length, 1);
  assert.equal(session.charge, 0.24);
  assert.equal(session.turns, 2);
  assert.equal(session.toolCalls, 3);
});

test('session budget and turn limits stop provider dispatch', async () => {
  const session = workspace();
  session.charge = sessions.SESSION_BUDGET;
  const { POST, child } = route('../app/api/copilot/route.ts');
  assert.equal((await POST(request(session))).status, 429);
  assert.equal(child.input, undefined);
  session.charge = 0; session.turns = sessions.MAX_TURNS;
  assert.equal((await POST(request(session))).status, 429);
});

test('cross-origin requests and overlong messages are rejected', async () => {
  const session = workspace();
  const { POST } = route('../app/api/copilot/route.ts');
  const crossOrigin = new Request('http://localhost/api/copilot', { method: 'POST', headers: { origin: 'https://foreign.example' }, body: '{}' });
  assert.equal((await POST(crossOrigin)).status, 403);
  assert.equal((await POST(request(session, { message: 'x'.repeat(2001) }))).status, 400);
});

test('setup error with zero requests refunds the pre-dispatch reservation', async () => {
  const session = workspace();
  const { POST } = route('../app/api/copilot/route.ts', child => setImmediate(() => {
    emit(child, { type: 'usage', usage: { ...usage, budget_charge_dollars: 0, request_count: 0, tool_calls: 0, model_calls: 0, estimated_cost_dollars: null } });
    emit(child, { error: 'OpenAI is not configured.' });
    child.emit('close', 0);
  }));
  const response = await POST(request(session));
  assert.match(await response.text(), /not configured/);
  assert.equal(session.charge, 0);
});

test('GET restores session conversation and newly retrieved sources without provider calls', async () => {
  const session = workspace();
  const { GET, child } = route('../app/api/copilot/route.ts');
  const response = await GET(new Request(`http://localhost/api/copilot?workspaceId=${session.id}`, { headers: { cookie: `ts-owner=${owner}` } }));
  assert.equal(response.status, 200);
  assert.equal((await response.json()).sources[0].id, 'S1');
  assert.equal(child.input, undefined);
});
