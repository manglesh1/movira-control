import test from 'node:test';
import assert from 'node:assert/strict';
import {textInsertion,isField,fieldTarget,FIELDS} from './transactionalFields.js';
test('fields insert at the caret, replace a selection and retain surrounding text',()=>{
 assert.deepEqual(textInsertion('Hello !','{{guestName}}',6,6),{value:'Hello {{guestName}}!',caret:19});
 assert.equal(textInsertion('Hello friend!','{{guestName}}',6,12).value,'Hello {{guestName}}!');
 assert.equal(textInsertion('Title','{{bookingNumber}}').value,'Title{{bookingNumber}}');
});
test('unknown fields and length overflow cannot change the target',()=>{
 assert.equal(textInsertion('Hello','{{unknown}}'),null);
 assert.equal(textInsertion('Hello','{{guestName}}',5,5,6),null);
 assert.equal(textInsertion('Long placeholder','{{guestName}}',0,16,13).value,'{{guestName}}');
 assert.equal(isField('<script>alert(1)</script>'),false);
 assert.equal(new Set(FIELDS.map(row=>row[2])).size,FIELDS.length);
});
test('only editable text controls accept fields, excluding the picker and non-text inputs',()=>{
 const node={nodeType:1,tagName:'INPUT',type:'text',closest:selector=>selector==='[data-field-picker]'?null:node};
 assert.equal(fieldTarget(node),node);
 for(const type of ['checkbox','file','number','password']){node.type=type;assert.equal(fieldTarget(node),null);}
 node.type='text';node.readOnly=true;assert.equal(fieldTarget(node),null);
 node.readOnly=false;node.disabled=true;assert.equal(fieldTarget(node),null);
 node.disabled=false;node.closest=()=>node;assert.equal(fieldTarget(node),null);
});
