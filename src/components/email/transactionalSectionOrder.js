// Pure layout policy shared with both visual editors. Never interpolate or rebuild event HTML here.
const profiles = {
 paymentRequest:{order:['summary','action','details'],summary:'Payment summary',details:'Invoice & payment details',action:'Make payment'},
 paymentReceipt:{order:['details','summary','action'],summary:'Payment summary',details:'Payment receipt',action:'Receipt download'},
 reminder:{order:['summary','details','action','instructions','directions'],summary:'Booking summary',details:'Your visit',action:'Waiver / visit action'},
 cancellation:{order:['summary','details','action'],summary:'Booking summary',details:'Cancellation & refund details',action:'Booking action'},
 agreement:{order:['summary','action','details'],summary:'Booking summary',details:'Agreement details',action:'Review agreement'},
 agreementSigned:{order:['summary','details','action'],summary:'Booking summary',details:'Signed agreement',action:'Agreement action'},
 invitation:{order:['summary','details','action'],summary:'Party date & location',details:'Party invitation details',action:'RSVP action'},
 reply:{order:['details','summary','action'],summary:'Party summary',details:'RSVP response',action:'Open party page'},
 waiverRequest:{order:['action','details','summary'],summary:'Waiver summary',details:'Waiver instructions',action:'Sign waiver'},
 waiverComplete:{order:['details','summary','action'],summary:'Waiver validity',details:'Signed waiver confirmation',action:'Waiver action'},
 gift:{order:['details','action','summary'],summary:'Gift card summary',details:'Gift card & redemption details',action:'Use gift card'},
 membershipAction:{order:['summary','action','details'],summary:'Membership status',details:'Membership & billing details',action:'Membership action'},
 membership:{order:['summary','details','action'],summary:'Membership summary',details:'Membership details',action:'Open membership'},
 security:{order:['details','action','summary'],summary:'Request details',details:'Verification / access details',action:'Secure account action'},
 feedbackRequest:{order:['details','action','summary'],summary:'Visit summary',details:'Feedback & rating',action:'Submit feedback'},
 feedbackReceived:{order:['details','summary','action'],summary:'Guest summary',details:'Customer feedback',action:'View feedback'},
 onboarding:{order:['details','action','summary'],summary:'Workspace status',details:'Workspace & access details',action:'Open workspace'},
 reward:{order:['details','action','summary'],summary:'Reward summary',details:'Reward & redemption details',action:'Use reward'},
 general:{order:['summary','details','action'],summary:'Event summary',details:'Details & next steps',action:'Next step'},
};
function sectionProfile(key='') {
 const value=String(key).toLowerCase();
 if(/password|otp|waiver-code|credentials|verification|reset/.test(value))return 'security';
 if(/party-invitation|rsvp-reminder/.test(value))return 'invitation';
 if(/rsvp-received|rsvp-confirmed|guest-list-update/.test(value))return 'reply';
 if(/waiver-complete/.test(value))return 'waiverComplete';
 if(/waiverlink|waiver-reminder|waiverexpiry/.test(value))return 'waiverRequest';
 if(/booking-reminder/.test(value))return 'reminder';
 if(/cancelled|canceled-tentative/.test(value)&&!value.includes('membership'))return 'cancellation';
 if(/signed-booking-agreement/.test(value))return 'agreementSigned';
 if(/booking-agreement/.test(value))return 'agreement';
 if(/gift.?card/.test(value))return 'gift';
 if(/membership|payment-details-update/.test(value))return /failed|suspended|renewal|payment-details-update/.test(value)?'membershipAction':'membership';
 if(/payment-receipt|invoicepaid|invoicerefunded/.test(value))return 'paymentReceipt';
 if(/paymentlink|invoice-email|invoicepaymentlink|invoicereminder|billingpastdue|billingsuspended/.test(value))return 'paymentRequest';
 if(/feedbackrequest/.test(value))return 'feedbackRequest';
 if(/feedbackreceived/.test(value))return 'feedbackReceived';
 if(/reward|promo-code/.test(value))return 'reward';
 if(/onboarding|parkgolive|employeewelcome|employeeparkinvitation/.test(value))return 'onboarding';
 return 'general';
}
const defaultIds=['sys_brand_rail','sys_header','sys_hero','sys_facts','sys_main','sys_footer','sys_powered'];
const groupFor=id=>({sys_header:'header',sys_hero:'greeting',sys_facts:'summary',sys_main:'details',txn_action:'action',txn_instructions:'instructions',txn_directions:'directions',sys_footer:'footer',sys_brand_rail:'rail',sys_powered:'powered'})[id]||'custom';
function hasSavedCustomOrder(design) {
 if(design.settings?.transactionalSectionLayout?.customOrder)return true;
 const layout=design.settings?.transactionalSectionLayout;
 if(layout?.version===1){
  if(!Array.isArray(layout.order))return false;
  const ids=(design.sections||[]).map(section=>section.id);
  const expected=layout.order.filter(id=>ids.includes(id));
  return ids.some((id,index)=>id!==expected[index]);
 }
 // Legacy designs with added panels already have a customer-defined placement.
 if((design.sections||[]).some(section=>!defaultIds.includes(section.id)))return true;
 const ids=(design.sections||[]).map(section=>section.id).filter(id=>defaultIds.includes(id));
 const expected=defaultIds.filter(id=>ids.includes(id));
 return ids.some((id,index)=>id!==expected[index]);
}
function organizeTransactionalSections(design,key) {
 if(!design||!Array.isArray(design.sections)||key==='bookingConfirmation'||hasSavedCustomOrder(design))return design;
 if(!design.sections.some(section=>section.id==='sys_hero')||!design.sections.some(section=>section.id==='sys_header'))return design;
 const profileName=sectionProfile(key),profile=profiles[profileName];
 const sections=[];
 for(const section of design.sections){
  if(section.id!=='sys_main'){sections.push(section);continue;}
  const columns=section.columns||[];
  const actions=columns.flatMap(column=>(column.blocks||[]).filter(block=>block.id==='sys_action'));
  // Split an independent existing CTA; never split arbitrary customer HTML.
  const details={...section,columns:columns.map(column=>({...column,blocks:(column.blocks||[]).filter(block=>block.id!=='sys_action')})).filter(column=>column.blocks.length)};
  if(profileName==='reminder'){
   details.columns=details.columns.map(column=>({...column,blocks:column.blocks.map(block=>{
    const content=String(block.content||'');
    if(block.id!=='sys_main_card'||!/\{\{reminderActionHtml\}\}\s*\{\{confirmationInstructionsHtml\}\}\s*\{\{confirmationArrivalHtml\}\}\s*<\/div>\s*$/.test(content))return block;
    for(const [id,token,name] of [['txn_action','reminderActionHtml',profile.action],['txn_instructions','confirmationInstructionsHtml','Activity instructions'],['txn_directions','confirmationArrivalHtml','Location & directions']]){
     if(design.sections.some(item=>item.id===id))continue;
     sections.push({...section,id,name,columns:[{id:`${id}_column`,width:'100%',blocks:[{...block,id:`${id}_content`,content:`{{${token}}}`}]}]});
    }
    return {...block,content:content.replace(/\{\{(?:reminderActionHtml|confirmationInstructionsHtml|confirmationArrivalHtml)\}\}/g,'')};
   })}));
  }
  if(details.columns.length)sections.push(details);
  if(actions.length&&!design.sections.some(item=>item.id==='txn_action'))sections.push({...section,id:'txn_action',name:profile.action,columns:columns.map((column,index)=>({...column,id:`txn_action_column_${index}`,blocks:(column.blocks||[]).filter(block=>block.id==='sys_action')})).filter(column=>column.blocks.length)});
 }
 const titles={summary:profile.summary,details:profile.details,action:profile.action};
 const ordered=['rail','header','greeting',...profile.order,'custom','footer','powered'];
 const rank=id=>{const value=ordered.indexOf(groupFor(id));return value<0?ordered.indexOf('custom'):value;};
 const output=sections.map((section,index)=>({section:{...section,...(!section.name&&titles[groupFor(section.id)]?{name:titles[groupFor(section.id)]}:{})},index})).sort((a,b)=>rank(a.section.id)-rank(b.section.id)||a.index-b.index).map(item=>item.section);
 return {...design,settings:{...design.settings,transactionalSectionLayout:{...design.settings?.transactionalSectionLayout,version:1,profile:profileName,customOrder:false,order:output.map(section=>section.id)}},sections:output};
}
export {profiles,sectionProfile,organizeTransactionalSections,hasSavedCustomOrder};
