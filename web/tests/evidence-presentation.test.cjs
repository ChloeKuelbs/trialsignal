const {test}=require('node:test');
const assert=require('node:assert/strict');
const path=require('node:path');
const {compile}=require('./server-test-helpers.cjs');
const {presentWorkspace,candidateSpecific,sourceSentences}=compile(path.resolve(__dirname,'../lib/evidence-presentation.ts'));
const {normalizeEvidenceText,evidenceSections}=compile(path.resolve(__dirname,'../lib/source-text.ts'));
const {answerFromWorkspace}=compile(path.resolve(__dirname,'../lib/evidence-demo.ts'));
const {generateIntelligenceBrief}=compile(path.resolve(__dirname,'../lib/intelligence-brief.ts'));
const recorded=require('./fixtures/recorded-attribution.json');

test('safe display normalization removes HTML/Markdown syntax without mutating evidence or erasing superscripts',()=>{
 const raw='## Results\n<p>Drug &beta; reduced events by 27%<sup>14</sup>; m<sup>2</sup>.</p><script>alert(1)</script>\n[Source](https://example.com)';
 const source={text:raw};
 const display=normalizeEvidenceText(source.text);
 assert.doesNotMatch(display,/<\/?\w|##|alert\(|\]\(/);
 assert.match(display,/β/);assert.match(display,/27%¹⁴/);assert.match(display,/m²/);
 assert.equal(source.text,raw);
 assert.doesNotMatch(normalizeEvidenceText('&lt;script&gt;bad()&lt;/script&gt;<b>Safe</b>'),/script|bad\(/);
});
test('registry headings and data become readable sections, retaining identifiers',()=>{
 const sections=evidenceSections('# Trial NCT123\nClinical trial · Phase 3 · Active, not recruiting\n## Summary\nAn explicit study description.\n## Participants\nAdults with disease.');
 assert.deepEqual(Array.from(sections,section=>section.heading),['Trial NCT123','Summary','Participants']);
 assert.equal(sections[0].paragraphs[0],'Clinical trial · Phase 3 · Active, not recruiting');
 assert.doesNotMatch(normalizeEvidenceText('Intro ## Summary Details ## Conditions Adults'),/##/);
});
test('a shared lecanemab paragraph is never a donanemab result',()=>{
 const paragraph='Lecanemab and donanemab have been investigated. Lecanemab slowed cognitive decline by 27% versus placebo.';
 const data={question:'Alzheimer research',sources:[{id:'S1',url:'https://example.com/shared',title:'Research',text:paragraph}],output:{content:{competitive_landscape:[{candidate:'Lecanemab'},{candidate:'Donanemab',fields:{efficacy:{value:paragraph,status:'supported',citations:[{url:'https://example.com/shared'}]}}}],actionable_findings:[{headline:'Lecanemab',detail:paragraph},{headline:'Donanemab',detail:paragraph}]}}};
 const p=presentWorkspace(data),leca=p.candidates[0],dona=p.candidates[1];
 assert.match(leca.fields.efficacy.text,/27%/);
 assert.equal(dona.fields.efficacy,undefined);assert.equal(dona.primary,undefined);assert.ok(dona.gaps.includes('efficacy'));
 const demo=answerFromWorkspace(data,'Show donanemab efficacy',[]);
 assert.equal(demo.statements.filter(statement=>statement.kind==='finding').length,0);
 data.finding_reviews={'finding-0':{note:'',flagged:false,included:false}};
 const brief=generateIntelligenceBrief(data);
 assert.doesNotMatch(brief,/slowed cognitive decline by 27%/);
});
test('candidate-specific recorded results replace duplicate legacy findings and preserve original source bytes',()=>{
 const before=JSON.stringify(recorded);
 const p=presentWorkspace(recorded);
 const leca=p.candidates.find(c=>c.row.candidate==='Lecanemab');
 const dona=p.candidates.find(c=>c.row.candidate==='Donanemab');
 assert.match(leca.fields.efficacy.text,/CLARITY AD/);assert.match(leca.fields.efficacy.text,/27%/);
 assert.match(dona.fields.efficacy.text,/TRAILBLAZER-ALZ 2/);assert.match(dona.fields.efficacy.text,/29%/);assert.doesNotMatch(dona.fields.efficacy.text,/lecanemab|27%/i);
 assert.equal(new Set(p.candidates.filter(c=>c.primary).map(c=>c.primary.quote)).size,p.candidates.filter(c=>c.primary).length);
 assert.equal(JSON.stringify(recorded),before);
 assert.equal(p.candidates.find(c=>c.row.candidate==='Remternetug').fields.efficacy,undefined);
});
test('approved therapies are grouped by reported approval, not classified as investigational Phase 3',()=>{
 const p=presentWorkspace(recorded);
 for(const name of ['Lecanemab','Donanemab']) {
  const c=p.candidates.find(c=>c.row.candidate===name);
  assert.equal(c.group,'Approval reported');assert.ok(c.fields.phase);assert.ok(c.regulatory.source.url);
 }
});
test('existing PSP findings are not displayed as Alzheimer efficacy',()=>{
 const p=presentWorkspace(recorded),c=p.candidates.find(c=>c.row.candidate==='Bepranemab');
 assert.match(c.fields.efficacy.text,/no beneficial effect/);
 assert.doesNotMatch(c.fields.efficacy.text,/80\.41/);
 assert.doesNotMatch(c.fields.efficacy.source.title,/progressive supranuclear palsy/i);
});
test('normalized company count merges Eli Lilly legal-name variants and excludes missing names',()=>{
 const p=presentWorkspace(recorded);
 assert.equal(p.companyCount,4);
 assert.equal(p.candidates.length,5);
 assert.ok(p.attributeGaps>0);
});
test('sentence extraction preserves comparators and rejects mixed drug sentences',()=>{
 const parts=sourceSentences('Lecanemab reduced progression by 36% vs. Placebo over the trial. Donanemab was studied separately.');
 assert.match(parts[0],/vs\. Placebo over the trial/);
 assert.equal(candidateSpecific('Donanemab','Unlike donanemab, lecanemab reduced decline by 27%.',['Lecanemab','Donanemab']),false);
});
