import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const config=JSON.parse(fs.readFileSync(new URL('../infra/support-upload-waf.json',import.meta.url),'utf8'));
test('only the two explicitly approved managed body rules are counted',()=>{
 assert.equal(config.managedRuleGroup.Name,'AWSManagedRulesCommonRuleSet');
 assert.deepEqual(config.managedRuleGroup.RuleActionOverrides.map(r=>r.Name).sort(),['CrossSiteScripting_BODY','SizeRestrictions_BODY']);
 for(const rule of config.managedRuleGroup.RuleActionOverrides)assert.deepEqual(rule.ActionToUse,{Count:{}});
});
test('both guards block labelled requests except the exact multipart POST scope',()=>{
 assert.equal(config.enforcementRules.length,2);
 const labels=[];
 for(const rule of config.enforcementRules){
  assert.deepEqual(rule.Action,{Block:{}});
  const [label,exception]=rule.Statement.AndStatement.Statements;
  labels.push(label.LabelMatchStatement.Key);
  const allowed=exception.NotStatement.Statement.AndStatement.Statements.map(s=>s.RegexMatchStatement);
  assert.equal(allowed.length,3);
  const fields=allowed.map(s=>Object.keys(s.FieldToMatch)[0]);assert.deepEqual(fields,['Method','UriPath','SingleHeader']);
  assert.equal(allowed[2].FieldToMatch.SingleHeader.Name,'content-type');
  function matches(method,path,type){return [method,path,type].every((value,i)=>new RegExp(allowed[i].RegexString).test(allowed[i].TextTransformations[0].Type==='LOWERCASE'?value.toLowerCase():value));}
  assert.equal(matches('POST','/api/control/saas/support/tickets/46/messages','multipart/form-data; boundary=qa'),true);
  for(const args of [['GET','/api/control/saas/support/tickets/46/messages','multipart/form-data'],['PUT','/api/control/saas/support/tickets/46/messages','multipart/form-data'],['POST','/api/control/saas/support/tickets/46/messages','application/json'],['POST','/api/control/saas/support/tickets/46','multipart/form-data'],['POST','/api/control/saas/support/tickets/other/messages','multipart/form-data']])assert.equal(matches(...args),false);
 }
 assert.deepEqual(labels.sort(),['awswaf:managed:aws:core-rule-set:CrossSiteScripting_Body','awswaf:managed:aws:core-rule-set:SizeRestrictions_Body']);
});
