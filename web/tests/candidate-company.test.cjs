const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { compile } = require('./server-test-helpers.cjs');
const { candidateCompany } = compile(path.resolve(__dirname, '../lib/candidate-company.ts'));
const source = (text, title='Trial evidence') => ({ id:'S1',url:'https://example.com/trial',title,text });
test('company label requires a retrieved candidate-specific association', () => {
 const row={candidate:'Donanemab'};
 const result=candidateCompany(row,[source('Donanemab (Eli Lilly, Indianapolis, IN, USA) was studied in this trial.')]);
 assert.equal(result.label,'Eli Lilly');
 assert.equal(result.url,'https://example.com/trial');
 assert.equal(candidateCompany(row,[source('Biogen develops an unrelated treatment.')]).label,'Company evidence not retrieved');
});
test('registry sponsor and direct candidate-company titles produce compact labels', () => {
 assert.equal(candidateCompany({candidate:'Remternetug'},[source('Clinical trial · NCT123 · Phase 3 · Eli Lilly and Company · A Study of Remternetug')]).label,'Eli Lilly and Company');
 assert.equal(candidateCompany({candidate:'Bepranemab'},[source('', 'Bepranemab - UCB Biopharma - AdisInsight')]).label,'UCB Biopharma');
});
test('an ended partner relationship is not presented as the current company label', () => {
 const result=candidateCompany({candidate:'Bepranemab'},[source('UCB announced that Roche/Genentech had ended the licensing agreement and returned all rights to bepranemab.'),source('', 'Bepranemab - UCB Biopharma - AdisInsight')]);
 assert.equal(result.label,'UCB Biopharma');
});
