import test from 'node:test';
import assert from 'node:assert/strict';
import {sectionCopyFields,updateSectionCopy,applyTransactionalCopy} from './transactionalCopy.js';
const design=()=>({sections:[{id:'details',columns:[{blocks:[{id:'body',type:'code',content:'<h2>Payment details</h2><a href="{{paymentLink}}">Pay now</a>{{reminderActionHtml}}'}]}]}]});
test('editor discovers inline and event-generated wording without exposing destinations',()=>{
 const fields=sectionCopyFields(design().sections[0]);
 assert.ok(fields.some(field=>field.value==='Payment details'));
 assert.ok(fields.some(field=>field.value==='Pay now'));
 assert.ok(fields.some(field=>field.runtime&&field.type==='button'));
 assert.ok(!fields.some(field=>field.value==='{{paymentLink}}'));
});
test('wording updates remain section-scoped and preserve the source design',()=>{
 const original=design(),before=JSON.stringify(original);
 const edited=updateSectionCopy(original,'details','body:button:0','Continue to payment');
 assert.equal(JSON.stringify(original),before);
 const html=applyTransactionalCopy(edited,{}).sections[0].columns[0].blocks[0].content;
 assert.match(html,/>Continue to payment<\/a>/);assert.match(html,/href="\{\{paymentLink\}\}"/);
});
