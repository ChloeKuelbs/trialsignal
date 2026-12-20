// Offline audit only: never invokes provider APIs or changes the input file.
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
const {compile}=require(path.join(root,'web/tests/server-test-helpers.cjs'));
const {presentWorkspace}=compile(path.join(root,'web/lib/evidence-presentation.ts'));
const input=process.argv[2];
if(!input) { console.error('Usage: node scripts/audit_recorded_evidence.cjs <recorded-result.json>'); process.exit(1); }
const record=JSON.parse(fs.readFileSync(input,'utf8'));
const workspace=record.research || record;
const original=JSON.stringify(workspace);
const presentation=presentWorkspace(workspace);
if(JSON.stringify(workspace)!==original) throw new Error('Presentation changed retained evidence');
console.log(JSON.stringify({recorded_sources:workspace.sources.length,normalized_company_count:presentation.companyCount,attribute_gaps:presentation.attributeGaps,raw_evidence_unchanged:true,provider_requests:0,candidates:presentation.candidates.map(candidate=>({candidate:candidate.row.candidate,group:candidate.group,attribute_coverage:`${candidate.coverage}/10`,primary:candidate.primary?.text,source:candidate.primary?.source.url,withheld_legacy_fields:candidate.withheld,unresolved_attributes:candidate.gaps}))},null,2));
