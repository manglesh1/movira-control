import test from 'node:test';import assert from 'node:assert/strict';
import {organizeTransactionalSections} from './transactionalSectionOrder.js';

const fixture=()=>({settings:{contentWidth:600},sections:['sys_brand_rail','sys_header','sys_hero','sys_facts','sys_main','sys_footer','sys_powered'].map(id=>({id,settings:{padding:{top:20}},columns:[{id:`${id}_col`,width:'100%',blocks:id==='sys_main'?[{id:'sys_main_card',type:'code',content:'{{amountDue}}'},{id:'sys_action',type:'button',content:'Pay now',settings:{href:'{{paymentLink}}'}}]:[{id:`${id}_text`,type:'text',content:id}]}]}))});
for(const [key,expected] of [
 ['paymentLink',['sys_facts','txn_action','sys_main']],['saasInvoicePaymentLink',['sys_facts','txn_action','sys_main']],
 ['payment-receipt',['sys_main','sys_facts','txn_action']],['waiverLink',['txn_action','sys_main','sys_facts']],
 ['waiverExpiryReminder',['txn_action','sys_main','sys_facts']],['waiver-complete',['sys_main','sys_facts','txn_action']],
 ['party-invitation',['sys_facts','sys_main','txn_action']],['party-rsvp-received',['sys_main','sys_facts','txn_action']],
 ['bookingCancelled',['sys_facts','sys_main','txn_action']],['booking-agreement',['sys_facts','txn_action','sys_main']],
 ['signed-booking-agreement',['sys_facts','sys_main','txn_action']],['giftcard-received',['sys_main','txn_action','sys_facts']],
 ['membership-suspended',['sys_facts','txn_action','sys_main']],['membership-details',['sys_facts','sys_main','txn_action']],
 ['member-password-reset',['sys_main','txn_action','sys_facts']],['party-waiver-code',['sys_main','txn_action','sys_facts']],
 ['customerExperienceFeedbackRequest',['sys_main','txn_action','sys_facts']],['saasOnboardingStarted',['sys_main','txn_action','sys_facts']],
 ['promo-code-issued',['sys_main','txn_action','sys_facts']],['fnb-order-confirmation',['sys_facts','sys_main','txn_action']]
])test(`${key}: purpose-specific default order keeps header and footer anchored`,()=>{
 const before=fixture(),snapshot=JSON.stringify(before),next=organizeTransactionalSections(before,key);
 assert.deepEqual(next.sections.map(s=>s.id),['sys_brand_rail','sys_header','sys_hero',...expected,'sys_footer','sys_powered']);
 assert.equal(JSON.stringify(before),snapshot);
 assert.deepEqual(organizeTransactionalSections(next,key),next);
 const action=next.sections.find(s=>s.id==='txn_action').columns[0].blocks[0];
 assert.deepEqual(action,before.sections.find(s=>s.id==='sys_main').columns[0].blocks[1]);
});
test('manual reorder in either editor, legacy custom panels and raw HTML designs are preserved',()=>{
 const legacy=fixture();[legacy.sections[3],legacy.sections[4]]=[legacy.sections[4],legacy.sections[3]];
 assert.equal(organizeTransactionalSections(legacy,'paymentLink'),legacy);
 const custom=fixture();custom.sections.splice(3,0,{id:'customer_section',columns:[]});assert.equal(organizeTransactionalSections(custom,'paymentLink'),custom);
 const next=organizeTransactionalSections(fixture(),'paymentLink');[next.sections[3],next.sections[4]]=[next.sections[4],next.sections[3]];
 assert.equal(organizeTransactionalSections(next,'paymentLink'),next);
 const raw={sections:[{id:'raw',columns:[{blocks:[{type:'code',content:'<p>Secure {{resetUrl}}</p>'}]}]}]};assert.equal(organizeTransactionalSections(raw,'member-password-reset'),raw);
 assert.equal(organizeTransactionalSections(legacy,'bookingConfirmation'),legacy);
});
test('reminder splits only known visit/action/instructions/directions macros, retaining event data',()=>{
 const before=fixture();before.sections.find(s=>s.id==='sys_main').columns[0].blocks=[{id:'sys_main_card',type:'code',content:'<div><p>{{activityName}} {{sessionTime}}</p>{{reminderActionHtml}}\n {{confirmationInstructionsHtml}}\n {{confirmationArrivalHtml}}</div>'}];
 const next=organizeTransactionalSections(before,'booking-reminder');
 assert.deepEqual(next.sections.map(s=>s.id),['sys_brand_rail','sys_header','sys_hero','sys_facts','sys_main','txn_action','txn_instructions','txn_directions','sys_footer','sys_powered']);
 assert.equal(next.sections.find(s=>s.id==='sys_main').columns[0].blocks[0].content,'<div><p>{{activityName}} {{sessionTime}}</p>\n \n </div>');
 assert.deepEqual(organizeTransactionalSections(next,'booking-reminder'),next);
 before.sections.find(s=>s.id==='sys_main').columns[0].blocks[0].content='<div>Edited {{reminderActionHtml}} after text</div>';
 const edited=organizeTransactionalSections(before,'booking-reminder');assert.equal(edited.sections.some(s=>s.id==='txn_action'),false);
 assert.equal(edited.sections.find(s=>s.id==='sys_main').columns[0].blocks[0].content,'<div>Edited {{reminderActionHtml}} after text</div>');
});
test('deleted sections stay absent and archived content never returns',()=>{
 const d=organizeTransactionalSections(fixture(),'paymentLink');const removed=d.sections.find(s=>s.id==='sys_main');d.sections=d.sections.filter(s=>s!==removed);d.settings.removedEmailSections=[removed];
 const next=organizeTransactionalSections(d,'paymentLink');assert.equal(next.sections.some(s=>s.id==='sys_main'),false);assert.deepEqual(next.settings.removedEmailSections,[removed]);
});
