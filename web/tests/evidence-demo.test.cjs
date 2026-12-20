const { test } = require('node:test');
const assert = require('node:assert/strict');
const { route, sessions } = require('./server-test-helpers.cjs');
const owner = '123e4567-e89b-12d3-a456-426614174000';
const quote = 'Candidate A was studied in a Phase 2 trial with adults.';
function workspace() {
  return sessions.createSession({ question: 'Clinical landscape', sources: [{ url: 'https://example.com/trial', title: 'Trial', text: quote }], output: { content: { competitive_landscape: [{ candidate: 'Candidate A', fields: { phase: { value: quote, status: 'supported', citations: [{ url: 'https://example.com/trial' }] } } }], intelligence_gaps: ['Candidate A: upcoming milestones not retrieved.'] } } }, owner);
}
function request(session, message, mode) {
  return new Request('http://localhost/api/copilot', { method: 'POST', headers: { cookie: `ts-owner=${owner}` }, body: JSON.stringify({ workspaceId: session.id, message, ...(mode ? { mode } : {}) }) });
}
test('default mode returns valid saved evidence with no Python process or provider requests', async () => {
  const session = workspace();
  const { POST, child } = route('../app/api/copilot/route.ts');
  const response = await POST(request(session, 'Show the phase evidence for Candidate A'));
  const events = (await response.text()).trim().split('\n').map(JSON.parse);
  const answer = events.find(event => event.type === 'complete');
  assert.equal(answer.mode, 'evidence');
  assert.equal(answer.statements[0].text, quote);
  assert.equal(answer.statements[0].evidence[0].source_id, 'S1');
  assert.equal(answer.usage.request_count, 0);
  assert.equal(answer.usage.estimated_cost_dollars, 0);
  assert.equal(session.charge, 0);
  assert.equal(session.turns, 0);
  assert.equal(session.demoTurns, 1);
  assert.equal(child.input, undefined);
});
test('evidence-only follow-ups remain available after live budget is exhausted', async () => {
  const session = workspace(); session.charge = sessions.SESSION_BUDGET;
  const { POST, child } = route('../app/api/copilot/route.ts');
  const response = await POST(request(session, 'Show the phase evidence for Candidate A', 'evidence'));
  assert.equal(response.status, 200);
  await response.text();
  assert.equal(session.charge, sessions.SESSION_BUDGET);
  assert.equal(child.input, undefined);
});
test('missing information stays a gap, not an invented model answer', async () => {
  const session = workspace();
  const { POST, child } = route('../app/api/copilot/route.ts');
  const events = (await (await POST(request(session, 'Find NICE reimbursement information for Candidate A'))).text()).trim().split('\n').map(JSON.parse);
  const answer = events.find(event => event.type === 'complete');
  assert.equal(answer.statements.every(statement => statement.kind === 'gap'), true);
  assert.equal(child.input, undefined);
});
test('saved intelligence gaps are available without an API call', async () => {
  const session = workspace();
  const { POST } = route('../app/api/copilot/route.ts');
  const events = (await (await POST(request(session, 'Which evidence gaps could we investigate?'))).text()).trim().split('\n').map(JSON.parse);
  const answer = events.find(event => event.type === 'complete');
  assert.match(answer.statements[0].text, /upcoming milestones not retrieved/);
});
