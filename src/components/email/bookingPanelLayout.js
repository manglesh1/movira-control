import {isBrandSection, sectionLabel} from './transactionalSections.js';
const legacyPanels=[['header','Header'],['greeting','Welcome message'],['event','Visit details'],['instructions','Activity instructions'],['order','Order summary'],['waiver','Waiver'],['additional','Additional information'],['terms','Terms of entry'],['venue','Location information']];
export const standardPanels=[['header','Header'],['greeting','Welcome message'],['summary','Entry pass & booking details'],['event','Booking actions'],['invitation','Party invitation'],['waiver','Waiver'],['instructions','Activity instructions'],['order','Order summary'],['additional','Additional information'],['directions','Location & directions'],['terms','Terms of entry'],['venue','Location information']];
export const isReferenceBookingLayout=design=>!design.settings?.bookingPanelLayout||[2,3].includes(design.settings.bookingPanelLayout.version);
export const isFixedBookingPanel=id=>id==='header'||id==='venue';
const internal=new Set(['sys_hero','sys_facts','sys_main','booking_booking_action','booking_visit_instructions','booking_guest_waiver']);
export function bookingPanelEntries(design){
 const custom=(design.sections||[]).filter(section=>!isBrandSection(section)&&!internal.has(section.id)&&!String(section.id).startsWith('booking_form_')&&section.settings?.bookingPanelId!=='form').map(section=>[section.id,sectionLabel(section)]);
 const panels=(isReferenceBookingLayout(design)?standardPanels:legacyPanels).filter(([id])=>!['additional','terms'].includes(id)||String(design.settings?.transactionalPanels?.[id]?.paragraph||'').replace(/<[^>]*>|&nbsp;/g,'').trim());
 const all=[...panels.slice(0,-1),...custom,panels.at(-1)];
 const layout=design.settings?.bookingPanelLayout;
 const byId=new Map(all.map(entry=>[entry[0],entry]));
 const previous=['header','greeting','summary','event','instructions','order','waiver','additional','directions','terms','venue'];
 const previousActionOrder=['header','greeting','summary','event','instructions','waiver','order','additional','directions','terms','venue'];
 const previousSeparateOrder=['header','greeting','summary','event','waiver','instructions','order','additional','directions','terms','venue'];
 const savedOrder=Array.isArray(layout?.order)?layout.order.filter(id=>id!=='form'):[];
 const order=layout?.version===3&&[previous,previousActionOrder,previousSeparateOrder].some(previous=>JSON.stringify(savedOrder)===JSON.stringify(previous))?standardPanels.map(([id])=>id):savedOrder;
 if(!order.includes('invitation')){const at=order.indexOf('waiver');if(at>=0)order.splice(at,0,'invitation');}
 const ids=[...new Set([...order,...all.map(entry=>entry[0])])];
 const removed=new Set(layout?.removed||[]);
 return ['header',...ids.filter(id=>!isFixedBookingPanel(id)&&byId.has(id)&&!removed.has(id)),'venue'].map(id=>byId.get(id));
}
export function moveBookingPanel(design,id,direction){
 const entries=bookingPanelEntries(design),ids=entries.map(([key])=>key),from=ids.indexOf(id),to=from+direction;
 if(isFixedBookingPanel(id)||from<0||to<0||to>=ids.length||isFixedBookingPanel(ids[to]))return design;
 [ids[from],ids[to]]=[ids[to],ids[from]];
 return {...design,settings:{...design.settings,bookingPanelLayout:{...design.settings?.bookingPanelLayout,...(isReferenceBookingLayout(design)?{version:design.settings?.bookingPanelLayout?.version||3}:{}),order:ids}}};
}
export function removeBookingPanel(design,id){
 if(isFixedBookingPanel(id)||!bookingPanelEntries(design).some(([key])=>key===id))return design;
 const old=design.settings?.bookingPanelLayout;
 return {...design,settings:{...design.settings,bookingPanelLayout:{...old,...(isReferenceBookingLayout(design)?{version:design.settings?.bookingPanelLayout?.version||3}:{}),order:bookingPanelEntries(design).map(([key])=>key),removed:[...new Set([...(old?.removed||[]),id])]}}};
}
export function restoreBookingPanel(design,id){
 const old=design.settings?.bookingPanelLayout;
 if(!old?.removed?.includes(id))return design;
 return {...design,settings:{...design.settings,bookingPanelLayout:{...old,removed:old.removed.filter(key=>key!==id)}}};
}
