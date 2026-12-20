const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { route, sessions, compile } = require('./server-test-helpers.cjs');
const owner = '123e4567-e89b-12d3-a456-426614174000';
const { generateIntelligenceBrief } = compile(path.resolve(__dirname, '../lib/intelligence-brief.ts'));
const workspace = () => ({ question: 'Competitive evidence', timestamp: '2026-12-20T12:00:00Z', sources: [
  { id: 'S1', url: 'https://example.com/a', title: 'Selected source' }, { id: 'S2', url: 'https://example.com/b', title: 'Unselected source' },
], output: { content: { actionable_findings: [{ headline: 'Candidate A', detail: 'Selected evidence' }, { headline: 'Candidate B', detail: 'UNSELECTED_EVIDENCE' }], competitive_landscape: [
  { candidate: 'Candidate A', fields: { phase: { value: 'Selected phase passage', status: 'supported', citations: [{ url: 'https://example.com/a' }] } } },
  { candidate: 'Candidate B', fields: { phase: { value: 'UNSELECTED_PHASE', status: 'supported', citations: [{ url: 'https://example.com/b' }] } } },
], intelligence_gaps: [] }, grounding: [{ field: 'actionable_findings[0]', citations: [{ url: 'https://example.com/a' }] }, { field: 'actionable_findings[1]', citations: [{ url: 'https://example.com/b' }] }] } });
function request(session, review, findingId = 'finding-0', cookieOwner = owner) {
  return new Request('http://localhost/api/review', { method: 'PATCH', headers: { origin: 'http://localhost', cookie: `ts-owner=${cookieOwner}` }, body: JSON.stringify({ workspaceId: session.id, findingId, review }) });
}

test('analysts can save a note, flag evidence and select export findings without provider calls', async () => {
  const session = sessions.createSession(workspace(), owner);
  const { PATCH, child } = route('../app/api/review/route.ts');
  const review = { note: 'Check population comparability with the medical team.', flagged: true, included: false };
  const response = await PATCH(request(session, review));
  assert.equal(response.status, 200);
  assert.deepEqual(JSON.parse(JSON.stringify(session.workspace.finding_reviews['finding-0'])), review);
  sessions.resetConversation(session);
  assert.equal(session.workspace.finding_reviews['finding-0'].flagged, true);
  assert.equal(child.input, undefined);
});

test('review updates validate finding membership, note bounds and session ownership', async () => {
  const session = sessions.createSession(workspace(), owner);
  const { PATCH } = route('../app/api/review/route.ts');
  const review = { note: 'Context', flagged: false, included: true };
  assert.equal((await PATCH(request(session, review, 'finding-99'))).status, 400);
  assert.equal((await PATCH(request(session, { ...review, note: 'x'.repeat(2001) }))).status, 400);
  assert.equal((await PATCH(request(session, review, 'finding-0', '223e4567-e89b-12d3-a456-426614174000'))).status, 410);
});

test('export honors saved selections, excludes unselected candidate appendices and labels analyst notes', () => {
  const data = workspace();
  data.finding_reviews = { 'finding-0': { note: 'Working hypothesis <not verified>', flagged: true, included: true }, 'finding-1': { note: '', flagged: false, included: false } };
  const brief = generateIntelligenceBrief(data);
  assert.match(brief, /Empowering competitive intelligence teams/);
  assert.match(brief, /Analyst note · working context/);
  assert.match(brief, /Flagged for further investigation/);
  assert.match(brief, /Working hypothesis &lt;not verified&gt;/);
  assert.match(brief, /\[S1\]\(https:\/\/example.com\/a\)/);
  assert.doesNotMatch(brief, /UNSELECTED_EVIDENCE|UNSELECTED_PHASE|Unselected source/);
});

test('an empty selection exports no factual findings or candidate evidence', () => {
  const data = workspace();
  data.finding_reviews = { 'finding-0': { note: '', flagged: false, included: false }, 'finding-1': { note: '', flagged: false, included: false } };
  const brief = generateIntelligenceBrief(data);
  assert.match(brief, /No findings were selected/);
  assert.doesNotMatch(brief, /Selected phase passage|UNSELECTED_PHASE/);
});
