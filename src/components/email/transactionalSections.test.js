import test from 'node:test';
import assert from 'node:assert/strict';
import {canOrganizeBookingSections,organizeBookingSections,changeBlock,createSection,duplicateSection,insertSection,isHidden,moveSection,removeSection,setSectionVisible,setSectionHeading} from './transactionalSections.js';
const fixture=()=>({schemaVersion:1,settings:{contentWidth:600},sections:[{id:'sys_header',columns:[{id:'brand',blocks:[{id:'logo',type:'image',settings:{src:'{{moviraLogoUrl}}'}}]}]},{id:'sys_hero',settings:{hideOnMobile:false},columns:[{id:'copy',width:'72%',blocks:[{id:'heading',type:'heading',content:'Confirmed!',settings:{fontSize:28}},{id:'copy',type:'text',content:'Hi <strong>{{guestName}}</strong>!'}]},{id:'qr',width:'28%',blocks:[{id:'qr_block',type:'image',settings:{src:'{{qrCodeUrl}}'}}]}]},{id:'sys_main',columns:[{id:'main',blocks:[{id:'runtime',type:'code',content:'{{confirmationLineItemsHtml}}{{confirmationPricingRowsHtml}}'}]}]},{id:'sys_footer',columns:[{id:'support',blocks:[{id:'support_block',type:'footer',content:'{{supportEmail}}'}]}]}]});
test('editing a greeting keeps QR columns, variables, settings and runtime order HTML intact',()=>{const before=fixture();const next=changeBlock(before,'sys_hero','heading',{content:'See you soon!',settings:{fontSize:26}});assert.equal(next.sections[1].columns[0].blocks[0].settings.fontSize,26);assert.equal(before.sections[1].columns[0].blocks[0].content,'Confirmed!');assert.deepEqual(next.sections[1].columns[1],before.sections[1].columns[1]);assert.deepEqual(next.sections[2],before.sections[2]);assert.equal(next.sections[1].columns[0].blocks[1].content,'Hi <strong>{{guestName}}</strong>!');});
test('custom sections insert before brand footers and keep dynamic booking links',()=>{const section=createSection('action','bookingConfirmation','fixed');const next=insertSection(fixture(),section);assert.equal(next.sections.at(-2).id,section.id);assert.equal(next.sections.at(-1).id,'sys_footer');assert.equal(section.columns[0].blocks.at(-1).settings.href,'{{ticketsUrl}}');assert.equal(createSection('waiver','bookingConfirmation','waiver').columns[0].blocks.at(-1).settings.href,'{{waiverShareUrl}}');});
test('branding and required action sections cannot be hidden or removed',()=>{const original=fixture();assert.deepEqual(removeSection(original,'sys_header'),original);assert.deepEqual(setSectionVisible(original,'sys_footer',false),original);const auth={id:'reset',columns:[{blocks:[{type:'button',content:'Reset',settings:{href:'{{resetUrl}}'}}]}]};const d={...original,sections:[...original.sections,auth]};assert.deepEqual(removeSection(d,'reset'),d);assert.deepEqual(setSectionVisible(d,'reset',false),d);});
test('section visibility is honored on both devices without deleting its data',()=>{const next=setSectionVisible(fixture(),'sys_main',false);assert.equal(isHidden(next.sections[2]),true);assert.equal(next.sections[2].columns[0].blocks[0].content,'{{confirmationLineItemsHtml}}{{confirmationPricingRowsHtml}}');assert.equal(isHidden(setSectionVisible(next,'sys_main',true).sections[2]),false);});
test('reordering cannot displace branding and duplicates get unique nested identities',()=>{const d=fixture();assert.deepEqual(moveSection(d,'sys_hero',-1),d);assert.equal(moveSection(d,'sys_main',-1).sections[1].id,'sys_main');const copy=duplicateSection(d,'sys_hero','copy').sections[2];assert.notEqual(copy.id,d.sections[1].id);assert.notEqual(copy.columns[0].id,d.sections[1].columns[0].id);assert.notEqual(copy.columns[0].blocks[0].id,d.sections[1].columns[0].blocks[0].id);assert.equal(copy.columns[1].blocks[0].settings.src,'{{qrCodeUrl}}');});

test('organizing confirmation sections is lossless and leaves other templates or custom HTML untouched',()=>{
 const d=fixture();d.sections[2].columns[0].blocks=[{id:'sys_guest_action',type:'code',content:'{{confirmationWaiverHtml}}'},{id:'sys_action',type:'button',content:'View order details',settings:{href:'{{ticketsUrl}}'}},{id:'sys_visit_prep',type:'code',content:'{{confirmationVisitHtml}}{{confirmationInstructionsHtml}}{{confirmationArrivalHtml}}'},{id:'sys_main_card',type:'code',content:'{{confirmationLineItemsHtml}}{{confirmationPricingRowsHtml}}'}];
 assert.equal(canOrganizeBookingSections(d,'bookingConfirmation'),true);
 const next=organizeBookingSections(d,'bookingConfirmation');
 assert.equal(canOrganizeBookingSections(next,'bookingConfirmation'),false);
 const original=d.sections[2].columns[0].blocks;
 const moved=next.sections.flatMap(section=>(section.columns||[]).flatMap(column=>column.blocks||[]));
 for(const block of original)assert.deepEqual(moved.find(item=>item.id===block.id),block);
 assert.deepEqual(next.sections[0],d.sections[0]);assert.deepEqual(next.sections.at(-1),d.sections.at(-1));
 assert.deepEqual(organizeBookingSections(d,'paymentLink'),d);
 d.sections[2].columns[0].blocks.push({id:'customer_code',type:'code',content:'Customer HTML'});
 assert.equal(canOrganizeBookingSections(d,'bookingConfirmation'),false);
});

test('optional panels can be deleted and restored losslessly across transactional templates',async()=>{
 const {archiveEmailSection,restoreEmailSection}=await import('./transactionalSections.js');
 const d=fixture();const archived=archiveEmailSection(d,'sys_main');
 assert.equal(archived.sections.some(section=>section.id==='sys_main'),false);
 assert.deepEqual(archived.settings.removedEmailSections,[d.sections[2]]);
 const restored=restoreEmailSection(archived,'sys_main');
 assert.deepEqual(restored.sections.find(section=>section.id==='sys_main'),d.sections[2]);
 assert.equal(restored.sections.at(-1).id,'sys_footer');
 assert.deepEqual(restored.settings.removedEmailSections,[]);
 assert.deepEqual(archiveEmailSection(d,'sys_header'),d);
 const auth={id:'secure',columns:[{blocks:[{type:'button',content:'Reset password',settings:{href:'{{resetUrl}}'}}]}]};
 const secured={...d,sections:[...d.sections,auth]};assert.deepEqual(archiveEmailSection(secured,'secure'),secured);
});

test('custom image sections can gain, edit and clear a heading without losing their content',()=>{
 const section=createSection('image','bookingConfirmation','image-demo');section.columns[0].blocks[0].settings.src='https://park.ca/photo.png';
 const before={settings:{},sections:[section]},added=setSectionHeading(before,section.id,'Our venue');
 assert.equal(before.sections[0].columns[0].blocks.length,1);
 const edited=setSectionHeading(added,section.id,'Your venue');
 assert.equal(edited.sections[0].columns[0].blocks.filter(block=>block.type==='heading').length,1);
 assert.equal(edited.sections[0].columns[0].blocks[0].content,'Your venue');
 assert.equal(edited.sections[0].columns[0].blocks[1].settings.src,'https://park.ca/photo.png');
 assert.equal(setSectionHeading(edited,section.id,'').sections[0].columns[0].blocks[0].content,'');
});
