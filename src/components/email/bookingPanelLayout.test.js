import test from 'node:test';import assert from 'node:assert/strict';
import {bookingPanelEntries,moveBookingPanel,removeBookingPanel,restoreBookingPanel} from './bookingPanelLayout.js';
const design=()=>({settings:{},sections:[{id:'sys_header',columns:[]},{id:'sys_main',columns:[]},{id:'section_custom',name:'Special message',columns:[{blocks:[{content:'Keep this text'}]}]},{id:'sys_footer',columns:[]}]});
test('editable panels move within fixed header and location boundaries',()=>{const before=design();const next=moveBookingPanel(before,'greeting',1);const ids=bookingPanelEntries(next).map(([id])=>id);assert.ok(ids.indexOf('summary')<ids.indexOf('greeting'));assert.equal(next.settings.bookingPanelLayout.version,3);assert.deepEqual(next.sections,before.sections);assert.equal(moveBookingPanel(before,'header',-1),before);assert.equal(moveBookingPanel(before,'header',1),before);assert.equal(moveBookingPanel(before,'greeting',-1),before);assert.equal(moveBookingPanel(before,'venue',-1),before);assert.equal(removeBookingPanel(before,'header'),before);assert.equal(removeBookingPanel(before,'venue'),before);});
test('delete applies to standard and custom panels; restoring preserves saved text',()=>{const d=design();const removed=removeBookingPanel(removeBookingPanel(d,'instructions'),'section_custom');assert.ok(!bookingPanelEntries(removed).some(([id])=>['instructions','section_custom'].includes(id)));assert.deepEqual(removed.sections,d.sections);assert.ok(bookingPanelEntries(restoreBookingPanel(removed,'instructions')).some(([id])=>id==='instructions'));assert.deepEqual(restoreBookingPanel(removed,'section_custom').sections,d.sections);});

test('stale metadata cannot remove or reposition fixed panels',()=>{const d=design();d.settings.bookingPanelLayout={order:['venue','greeting','header'],removed:['header','venue']};const ids=bookingPanelEntries(d).map(([id])=>id);assert.equal(ids[0],'header');assert.equal(ids.at(-1),'venue');});

test('default panel order matches confirmation reference and legacy saved order remains unchanged',()=>{
 const d=design();const ids=bookingPanelEntries(d).map(([id])=>id);
 assert.deepEqual(ids.slice(0,9),['header','greeting','summary','event','invitation','waiver','instructions','order','directions']);
 d.settings.bookingPanelLayout={order:['header','greeting','order','event','waiver','venue']};
 const saved=bookingPanelEntries(d).map(([id])=>id);
 assert.ok(saved.indexOf('order')<saved.indexOf('event'));
 assert.ok(!saved.includes('summary'));assert.ok(!saved.includes('directions'));
});

test('unsupported and empty example panels stay out while authored messages remain editable',()=>{
 const d=design();d.settings.bookingPanelLayout={version:3,order:['form','terms','additional','header','venue']};
 assert.ok(!bookingPanelEntries(d).some(([id])=>['form','additional','terms'].includes(id)));
 d.settings.transactionalPanels={additional:{heading:'Parking',paragraph:'Use the north car park.'}};
 assert.ok(bookingPanelEntries(d).some(([id])=>id==='additional'));
 assert.ok(!bookingPanelEntries(d).some(([id])=>id==='terms'));
});
