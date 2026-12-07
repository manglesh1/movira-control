import React, {memo,useMemo,useState} from 'react';
import {FiChevronDown, FiChevronRight, FiArrowUp, FiArrowDown, FiTrash2, FiPlus} from 'react-icons/fi';
import TransactionalRichText from './TransactionalRichText.jsx';
import {isFixedBookingPanel,bookingPanelEntries,moveBookingPanel,removeBookingPanel,restoreBookingPanel,standardPanels,isReferenceBookingLayout} from './bookingPanelLayout.js';
import {changeBlock, sectionBlocks, sectionLabel, isBrandSection, isRuntimeBlock, createSection, insertSection, setSectionHeading} from './transactionalSections.js';

const defaults = {
 header:{title:'{{locationName}}',showBookingName:true,bookingNameLabel:'Booking name',showReference:true,referenceLabel:'Booking reference'},
 summary:{heading:'',bookingName:true,bookingNameLabel:'Booking name',activity:true,activityLabel:'Activities',status:true,statusLabel:'Booking status',dateLabel:'Visit date',timeLabel:'Session time',guestsLabel:'Guests',referenceLabel:'Booking reference'},
 instructions:{heading:'Before your visit'},
 event: {heading:'',date:true,dateLabel:'When',location:true,locationLabel:'Where to find us',directions:true,directionsLabel:'Get directions',manage:true,manageLabel:'Manage booking'},
 order: {heading:'Order items',inclusionsLabel:'Included in your package',includedLabel:'Included',reservedAreasLabel:'Reserved areas',subtotalLabel:'Subtotal',totalLabel:'Total',discounts:true,discountsLabel:'Discounts',delivery:true,deliveryLabel:'Delivery',fees:true,feesLabel:'Fees',tax:true,taxLabel:'Tax',paidLabel:'Total paid',statusLabel:'Payment status',referenceLabel:'Payment reference',receivedOnLabel:'Received on',bookedOnLabel:'Booked on',paymentLabel:'Charged',cardLabel:'Payment method',amountDue:true,amountDueLabel:'Amount due',bookingIdLabel:'Booking ID',receipt:true,receiptLabel:'Download receipt',tip:true,tipLabel:'Tip',feesTax:true,feesTaxLabel:'Fees tax'},

 invitation:{heading:'Invite your party guests',paragraph:'Send invitations and manage guest responses for your party.',button:'Manage party invitations'},
 waiver:{heading:'Get ready to join us',paragraph:'Save time at check-in by completing a waiver for each participant before your visit.',button:'Sign a waiver',shareLabel:'Share waiver link',sharing:'Share this link with the other participants:'},
 additional:{heading:'Useful information',paragraph:''},terms:{heading:'Terms of entry',paragraph:''},
 venue:{logo:false,locationHeading:'Your location',supportHeading:'Help & support',supportLinkLabel:'Help center',paragraph:'<strong>{{locationName}}</strong><br>{{locationAddress}}',supportParagraph:'<a href="mailto:{{supportEmail}}">{{supportEmail}}</a><br>{{supportPhone}}<br><a href="{{supportUrl}}">Help center</a>'}
};
export function panelValues(design,key){
 const blocks=(design.sections||[]).flatMap(section=>sectionBlocks(section));
 const inherited={};
 if(key==='header'){
  if(design.settings?.transactionalPanels?.summary?.bookingNameLabel!==undefined)inherited.bookingNameLabel=design.settings.transactionalPanels.summary.bookingNameLabel;
  if(design.settings?.transactionalPanels?.summary?.referenceLabel!==undefined)inherited.referenceLabel=design.settings.transactionalPanels.summary.referenceLabel;
 }
 if(key==='event'){
  const facts=design.sections?.find(section=>section.id==='sys_facts');
  for(const column of facts?.columns||[]){
   const content=JSON.stringify(column);const label=column.blocks?.[0]?.content;
   if(label&&content.includes('{{bookingDate}}'))inherited.dateLabel=label;
   if(label&&content.includes('{{locationName}}'))inherited.locationLabel=label;
  }
  const action=blocks.find(block=>block.id==='sys_action');if(action)inherited.manageLabel=action.content;
 }
 if(key==='venue'){
  const location=blocks.find(block=>block.id==='sys_footer_location_label');if(location)inherited.locationHeading=location.content;
  const support=blocks.find(block=>block.id==='sys_footer_support_label');if(support)inherited.supportHeading=String(support.content).replace(/&amp;/g,'&');
 }
 if(key==='order'){
  const content=blocks.find(block=>block.id==='sys_main_card')?.content||'';
  const heading=content.match(/>(Order items|Articles de la commande)</)?.[1];if(heading)inherited.heading=heading;
 }
 const resolved={...defaults[key],...inherited,...design.settings?.transactionalPanels?.[key]};
 if(key==='waiver'&&resolved.heading==='Before your visit')resolved.heading='Get ready to join us';
 return resolved;
}
export function updatePanel(design,key,patch){return {...design,settings:{...design.settings,transactionalPanels:{...design.settings?.transactionalPanels,[key]:{...panelValues(design,key),...patch}}}};}
const escapeText=value=>String(value||'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
function Field({label,value,onChange,disabled,hideTitle=false}){return <label className="txn-editor-field"><span className={hideTitle?'txn-visually-hidden':undefined}>{label}</span><input value={value??''} disabled={disabled} onChange={e=>onChange(e.target.value)}/></label>;}
function Toggle({label,checked,onChange,disabled}){return <label className="txn-panel-toggle"><span>{label}</span><input type="checkbox" role="switch" checked={checked} disabled={disabled} onChange={e=>onChange(e.target.checked)}/></label>;}
export function EmailAccordion({id,title,description,open,onToggle,children,actions}){return <section className={`txn-accordion ${open?'is-open':''}`}><div className="txn-accordion-heading"><button type="button" aria-expanded={open} aria-controls={`panel-${id}`} onClick={onToggle}>{open?<FiChevronDown/>:<FiChevronRight/>}<span>{title}</span></button>{actions}</div>{open&&<div className="txn-accordion-body" id={`panel-${id}`}>{description&&<p className="txn-panel-description">{description}</p>}{children}</div>}</section>;}
function TransactionalBookingPanels({design,onChange,readOnly,onActivePanelChange}){
 const [open,setOpen]=useState('greeting'),[insert,setInsert]=useState('');
 const reference=isReferenceBookingLayout(design);
 const sections=design.sections||[],all=useMemo(()=>sections.flatMap(section=>sectionBlocks(section).map(block=>({section,block}))),[sections]);
 const resolved=useMemo(()=>Object.fromEntries(Object.keys(defaults).map(key=>[key,panelValues(design,key)])),[design]);
 const find=id=>all.find(entry=>entry.block.id===id);
 const setBlock=(id,patch)=>{const entry=find(id);if(entry&&!readOnly)onChange(changeBlock(design,entry.section.id,id,patch));};
 const update=(key,patch)=>{if(!readOnly)onChange(updatePanel(design,key,patch));};
 const values=key=>resolved[key]||design.settings?.transactionalPanels?.[key]||{};
 const field=(key,name,label)=> <Field key={name} label={label} value={values(key)[name]} disabled={readOnly} onChange={value=>update(key,{[name]:value})}/>;
 const rich=(key,name,label)=> <TransactionalRichText label={label} value={values(key)[name]} disabled={readOnly} onChange={value=>update(key,{[name]:value})}/>;
 const optional=(key,name,label)=> <div key={name}><Toggle label={label} checked={values(key)[name]!==false} disabled={readOnly} onChange={value=>update(key,{[name]:value})}/>{values(key)[name]!==false&&<Field label={`${label} label`} hideTitle value={values(key)[`${name}Label`]} disabled={readOnly} onChange={value=>update(key,{[`${name}Label`]:value})}/>}</div>;
 const entries=useMemo(()=>bookingPanelEntries(design),[design]);
 const accordion=(id,title,description,children)=>{
  const index=entries.findIndex(([key])=>key===id);if(index<0)return null;
  const actions=readOnly||isFixedBookingPanel(id)?null:<div className="txn-section-actions"><button type="button" aria-label={`Move ${title} up`} disabled={index<=1} onClick={()=>{onChange(moveBookingPanel(design,id,-1));onActivePanelChange?.(id);}}><FiArrowUp/></button><button type="button" aria-label={`Move ${title} down`} disabled={index>=entries.length-2} onClick={()=>{onChange(moveBookingPanel(design,id,1));onActivePanelChange?.(id);}}><FiArrowDown/></button><button type="button" aria-label={`Delete ${title}`} onClick={()=>{onChange(removeBookingPanel(design,id));if(open===id){setOpen(null);onActivePanelChange?.(null);}}}><FiTrash2/></button></div>;
  return <EmailAccordion key={id} id={id} title={title} description={description} open={open===id} onToggle={()=>{setOpen(open===id?null:id);onActivePanelChange?.(id);}} actions={actions}>{children}</EmailAccordion>;
 };
 const panels=[];
 const collect=panel=>{if(Array.isArray(panel))panel.forEach(collect);else if(panel)panels.push(panel);};
 const ordered=children=>{React.Children.forEach(children.props.children,collect);return entries.map(([id])=>panels.find(panel=>panel.key===id)).filter(Boolean);};
 const custom=sections.filter(section=>!isBrandSection(section)&&!String(section.id).startsWith('booking_form_')&&section.settings?.bookingPanelId!=='form'&&!['sys_hero','sys_facts','sys_main','booking_booking_action','booking_visit_instructions','booking_guest_waiver'].includes(section.id));
 return <div className="txn-booking-panels">{ordered(<>
 {accordion('header','Header','Source: location branding settings. The same logo and brand colours are used in preview and sent emails.',<>{field('header','title','Location title')}<Toggle label="Show booking name" checked={values('header').showBookingName!==false} disabled={readOnly} onChange={showBookingName=>update('header',{showBookingName})}/>{field('header','bookingNameLabel','Booking name label')}<Toggle label="Show booking reference" checked={values('header').showReference!==false} disabled={readOnly} onChange={showReference=>update('header',{showReference})}/>{field('header','referenceLabel','Booking reference label')}<p className="txn-panel-note">The location name fills automatically. Update the logo and brand colors in location settings.</p></>)}
 {accordion('greeting','Welcome message','Welcome your guests and confirm that their booking is ready.',<>
  <Field label="Heading" value={String(find('sys_heading')?.block.content||'').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&amp;/g,'&')} disabled={readOnly||!find('sys_heading')} onChange={content=>setBlock('sys_heading',{content:escapeText(content)})}/>
  <TransactionalRichText label="Paragraph" value={find('sys_intro')?.block.content||''} disabled={readOnly||!find('sys_intro')} onChange={content=>setBlock('sys_intro',{content})}/>
  <Toggle label="Entry QR code" checked={values('greeting').qr!==false} disabled={readOnly} onChange={qr=>update('greeting',{qr})}/>
  <Field label="QR check-in message" value={String(find('sys_qr_hint')?.block.content||'').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&amp;/g,'&')} disabled={readOnly||!find('sys_qr_hint')||values('greeting').qr===false} onChange={content=>setBlock('sys_qr_hint',{content:escapeText(content)})}/>
  <Field label="Optional ticket button" value={values('greeting').ticketLabel||''} disabled={readOnly} onChange={ticketLabel=>update('greeting',{ticketLabel})}/>
 </>)}
 {accordion('summary','Booking summary','Values come from the booking. These labels are shared by preview and sent emails.',<>{field('summary','heading','Section heading')}{optional('summary','activity','Activities')}{field('summary','dateLabel','Visit date label')}{field('summary','timeLabel','Session time label')}{field('summary','guestsLabel','Guests label')}{optional('summary','status','Booking status')}</>)}
 {accordion('event','Visit details','Source: the booking management link and location map link. Your button wording is used in preview and sent emails.',<>{field('event','heading','Section heading')}{optional('event','date','Date')}{!reference&&optional('event','location','Location')}{!reference&&optional('event','directions','Directions button')}{optional('event','manage','Manage booking button')}</>)}
 {accordion('directions','Location & directions','Source: the location address and map link in location settings. This follows your saved section order.',<>{optional('event','location','Location')}{optional('event','directions','Directions button')}</>)}
 {accordion('instructions','Activity instructions','Source: instructions saved on the booked activities. Shown only when those activities provide instructions.',<>{field('instructions','heading','Section heading')}<p className="txn-panel-note">Activity names and instructions come from the booked activities. This heading appears only when relevant instructions exist.</p></>)}
 {accordion('order','Order summary','Source: booked activities, quantities, package inclusions, totals and payment records. Your labels and row settings apply to preview and real emails.',<>{field('order','heading','Heading')}{field('order','inclusionsLabel','Package inclusions heading')}{field('order','includedLabel','Included item label')}{field('order','reservedAreasLabel','Reserved areas label')}{field('order','subtotalLabel','Subtotal')}{field('order','totalLabel','Total')}{optional('order','discounts','Discounts')}{optional('order','delivery','Delivery cost')}{optional('order','fees','Fees')}{optional('order','tax','Tax')}{field('order','paymentLabel','Payment label')}{field('order','paidLabel','Total paid label')}{field('order','cardLabel','Payment method label')}{field('order','statusLabel','Payment status label')}{field('order','referenceLabel','Payment reference label')}{field('order','receivedOnLabel','Received on label')}{field('order','bookedOnLabel','Booked on label')}{optional('order','amountDue','Amount due')}{field('order','bookingIdLabel','Booking ID label')}{optional('order','receipt','Receipt download')}{optional('order','tip','Tip')}{optional('order','feesTax','Fees tax')}<p className="txn-panel-note">Optional rows, recurring notes and receipt links appear only when the order provides that data.</p></>)}

 {accordion('invitation','Party invitation','Shown when the booking has a party invitation page.',<>{field('invitation','heading','Heading')}{rich('invitation','paragraph','Short description')}{field('invitation','button','Button label')}</>)}
 {accordion('waiver','Waiver','Shown when participants need to complete a waiver.',<>{field('waiver','heading','Heading')}{rich('waiver','paragraph','Short description')}{field('waiver','button','Button label')}{field('waiver','sharing','Sharing instructions')}{field('waiver','shareLabel','Share-link label')}</>)}
 {accordion('additional','Additional information','Source: the text you enter here. The same content appears in every email using this template. Leave it blank to omit this section from both preview and sent emails.',<>{field('additional','heading','Heading')}{rich('additional','paragraph','Paragraph')}</>)}
 {accordion('terms','Terms of entry','Source: the entry requirements you enter here. The same content appears in preview and sent emails. A blank section is omitted from both.',<>{field('terms','heading','Heading')}{rich('terms','paragraph','Paragraph')}</>)}
 {custom.map(section=>accordion(section.id,sectionLabel(section),'',<><Field label="Section heading" value={sectionBlocks(section).find(block=>block.type==='heading')?.content||''} disabled={readOnly} onChange={content=>onChange(setSectionHeading(design,section.id,escapeText(content)))}/>{sectionBlocks(section).filter(block=>block!==sectionBlocks(section).find(item=>item.type==='heading')).map(block=>block.type==='text'?<TransactionalRichText key={block.id} label="Paragraph" value={block.content} disabled={readOnly} onChange={content=>onChange(changeBlock(design,section.id,block.id,{content}))}/>:['heading','button'].includes(block.type)?<Field key={block.id} label={block.type==='heading'?'Heading':'Button label'} value={block.content} disabled={readOnly} onChange={content=>onChange(changeBlock(design,section.id,block.id,{content}))}/>:block.type==='image'?<React.Fragment key={block.id}><Field label="Image URL" value={block.settings?.src||''} disabled={readOnly} onChange={src=>onChange(changeBlock(design,section.id,block.id,{settings:{src}}))}/><Field label="Image description" value={block.settings?.alt||''} disabled={readOnly} onChange={alt=>onChange(changeBlock(design,section.id,block.id,{settings:{alt}}))}/></React.Fragment>:<p key={block.id} className="txn-panel-note">{isRuntimeBlock(block)?'Automatic event content is preserved.':'Use Advanced layout to edit this content.'}</p>)}</>))}
 {accordion('venue','Location information','Your location details stay at the bottom of the email.',<><Toggle label="Show location logo in footer" checked={values('venue').logo!==false} disabled={readOnly} onChange={logo=>update('venue',{logo})}/>{field('venue','locationHeading','Location heading')}{rich('venue','paragraph','Location details')}{field('venue','supportHeading','Support heading')}{rich('venue','supportParagraph','Support details')}{field('venue','supportLinkLabel','Help link label')}</>)}
 </>)}
 {!readOnly&&<div className="txn-insert-panel"><label htmlFor="txn-insert-panel">Add a section</label><div><select id="txn-insert-panel" value={insert} onChange={e=>setInsert(e.target.value)}><option value="">Choose a section</option>{[...standardPanels,...custom.map(section=>[section.id,sectionLabel(section)])].filter(([id])=>!isFixedBookingPanel(id)&&(!['additional','terms'].includes(id)||String(design.settings?.transactionalPanels?.[id]?.paragraph||'').replace(/<[^>]*>|&nbsp;/g,'').trim())&&design.settings?.bookingPanelLayout?.removed?.includes(id)).map(([id,title])=><option key={id} value={`restore:${id}`}>{title}</option>)}<option value="message">Custom message</option><option value="action">Action button</option><option value="image">Image</option><option value="divider">Divider</option></select><button type="button" disabled={!insert} onClick={()=>{if(insert.startsWith('restore:')){const id=insert.slice(8);onChange(restoreBookingPanel(design,id));setOpen(id);onActivePanelChange?.(id);setInsert('');return;}const section=createSection(insert,'bookingConfirmation');onChange(insertSection(design,section));setOpen(section.id);onActivePanelChange?.(section.id);setInsert('');}}><FiPlus/> Add section</button></div></div>}
 </div>;
}

export default memo(TransactionalBookingPanels);
