// Canonical sections/columns/blocks schema consumed by Movira CRM's renderer.
const labels = {sys_brand_rail:'Brand accent',sys_header:'Brand header',sys_hero:'Welcome message & entry pass',sys_facts:'Booking at a glance',sys_main:'Booking details & next steps',sys_footer:'Location & support',sys_powered:'Movira footer'};
const fixed = new Set(['sys_brand_rail','sys_header','sys_footer','sys_powered']);
const protectedTokens = /\{\{\s*(?:otpCode|lookupCode|resetUrl|paymentLink|waiverLink|waiverShareUrl|reminderActionHtml|agreementUrl|rsvpUrl)\s*\}\}/;
export const sectionBlocks = section => (section?.columns || []).flatMap(column=>column.blocks||[]);
export const sectionLabel = section => section?.name || labels[section?.id] || sectionBlocks(section).find(block=>block.type==='heading')?.content?.replace(/<[^>]*>/g,'').slice(0,90) || 'Custom section';
export const isBrandSection = section => fixed.has(section?.id);
export const isProtectedSection = section => isBrandSection(section) || protectedTokens.test(JSON.stringify(sectionBlocks(section)));
export const isHidden = section => !!section?.settings?.hideOnDesktop && !!section?.settings?.hideOnMobile;
export function changeBlock(design, sectionId, blockId, patch) {
 return {...design,sections:design.sections.map(section=>section.id!==sectionId?section:{...section,columns:section.columns.map(column=>({...column,blocks:(column.blocks||[]).map(block=>block.id===blockId?{...block,...patch,settings:{...block.settings,...patch.settings}}:block)}))})};
}
export function moveSection(design,id,offset) {
 const sections=[...design.sections],from=sections.findIndex(section=>section.id===id),to=from+offset;
 if(from<0||to<0||to>=sections.length||isBrandSection(sections[from])||isBrandSection(sections[to]))return design;
 const [section]=sections.splice(from,1);sections.splice(to,0,section);return {...design,sections,settings:{...design.settings,transactionalSectionLayout:{...design.settings?.transactionalSectionLayout,customOrder:true}}};
}
export function setSectionVisible(design,id,visible) {
 return {...design,sections:design.sections.map(section=>section.id!==id||isProtectedSection(section)?section:{...section,settings:{...section.settings,hideOnDesktop:!visible,hideOnMobile:!visible}})};
}
export function removeSection(design,id){return {...design,sections:design.sections.filter(section=>section.id!==id||isProtectedSection(section))};}
export function duplicateSection(design,id,newId=crypto.randomUUID()) {
 const index=design.sections.findIndex(section=>section.id===id);if(index<0||isBrandSection(design.sections[index]))return design;
 const copy=JSON.parse(JSON.stringify(design.sections[index]));copy.id=`section_${newId}`;copy.name=`${sectionLabel(copy)} (copy)`;
 copy.columns.forEach((column,i)=>{column.id=`${copy.id}_col_${i}`;(column.blocks||[]).forEach((block,j)=>{block.id=`${copy.id}_block_${i}_${j}`;});});
 const sections=[...design.sections];sections.splice(index+1,0,copy);return {...design,sections};
}
export const sectionLibrary=[{type:'message',name:'Message',description:'A heading and a helpful message.'},{type:'action',name:'Action button',description:'A clear next step with a booking link.'},{type:'image',name:'Image',description:'A venue photo or useful visual guide.'},{type:'divider',name:'Divider',description:'A simple break between sections.'},{type:'waiver',name:'Waiver reminder',description:'Help guests arrive ready to participate.'}];
export function createSection(kind,templateKey,id=crypto.randomUUID()) {
 const prefix=`section_${id}`;const block=(suffix,type,content,settings={})=>({id:`${prefix}_${suffix}`,type,content,settings});
 const title=block('heading','heading',kind==='waiver'?'Arrive ready for your visit':'A little more to look forward to',{fontSize:22,fontWeight:700,color:'#000000',padding:{top:0,right:0,bottom:12,left:0}});
 const text=block('text','text',kind==='waiver'?'Please complete a waiver for every participant before you arrive.':'Add a helpful message for your guests.',{fontSize:14,lineHeight:'1.7',color:'#000000'});
 const href=kind==='waiver'?'{{waiverShareUrl}}':templateKey==='bookingConfirmation'?'{{ticketsUrl}}':'{{supportUrl}}';
 const button=block('button','button',kind==='waiver'?'Complete your waiver':'View details',{href,align:'left',radius:9,paddingY:12,paddingX:20,fontSize:14,fontWeight:700,backgroundColor:'#7220E6',color:'#FFFFFF',padding:{top:18,right:0,bottom:0,left:0}});
 const blocks=kind==='divider'?[block('divider','divider','',{height:1,color:'#D1D5DB'})]:kind==='image'?[block('image','image','',{src:'',alt:'',width:520,align:'center'})]:[title,text,...(['action','waiver'].includes(kind)?[button]:[])];
 return {id:prefix,type:'section',name:sectionLibrary.find(item=>item.type===kind)?.name||'Message',layout:'1',settings:{backgroundType:'content',backgroundColor:'#FFFFFF',mobileStack:true,padding:{top:24,right:28,bottom:24,left:28}},columns:[{id:`${prefix}_column`,width:'100%',blocks}]};
}
export function insertSection(design,section) {
 const sections=[...(design.sections||[])];const footer=sections.findIndex(item=>item.id==='sys_footer'||item.id==='sys_powered');sections.splice(footer<0?sections.length:footer,0,section);return {...design,sections};
}
export function blockLabel(block) {return ({sys_heading:'Heading',sys_intro:'Welcome message',sys_qr:'Entry QR code',sys_qr_hint:'QR instructions',sys_action:'Booking action',sys_guest_action:'Waiver instructions',sys_visit_prep:'Visit & arrival instructions',sys_main_card:'Order & payment details'})[block.id]||({heading:'Heading',text:'Message',button:'Button',image:'Image',divider:'Divider',code:'Automatic booking content',footer:'Footer'})[block.type]||'Content';}
export function isRuntimeBlock(block) {return block.type==='code'||block.type==='footer'||protectedTokens.test(block.content||'');}

const bookingMainIds=new Set(['sys_guest_action','sys_action','sys_visit_prep','sys_main_card']);
export function canOrganizeBookingSections(design,templateKey) {
 if(templateKey!=='bookingConfirmation')return false;
 const main=design.sections?.find(section=>section.id==='sys_main');const blocks=sectionBlocks(main);
 return main?.columns?.length===1&&blocks.length>1&&blocks.some(block=>block.id==='sys_main_card')&&blocks.every(block=>bookingMainIds.has(block.id));
}
export function organizeBookingSections(design,templateKey) {
 if(!canOrganizeBookingSections(design,templateKey))return design;
 const main=design.sections.find(section=>section.id==='sys_main');
 const blocks=Object.fromEntries(sectionBlocks(main).map(block=>[block.id,block]));
 const groups=[['booking_action','Booking action','sys_action'],['sys_main','Order summary','sys_main_card'],['visit_instructions','Visit & arrival instructions','sys_visit_prep'],['guest_waiver','Waiver & participants','sys_guest_action']].filter(([, ,blockId])=>blocks[blockId]);
 const organized=groups.map(([suffix,name,blockId])=>({...main,id:suffix==='sys_main'?'sys_main':`booking_${suffix}`,name,settings:{...main.settings},columns:[{...main.columns[0],id:`booking_${suffix}_column`,blocks:[blocks[blockId]]}]}));
 return {...design,sections:design.sections.flatMap(section=>section.id==='sys_main'?organized:[section])};
}

// Keep deleted optional sections in the draft so the same content can be restored.
// They are absent from `sections`, so the real renderer never includes them.
export function archiveEmailSection(design,id){
 const section=design.sections?.find(section=>section.id===id);
 if(!section||isProtectedSection(section))return design;
 return {...removeSection(design,id),settings:{...design.settings,removedEmailSections:[...(design.settings?.removedEmailSections||[]).filter(item=>item.id!==id),section]}};
}
export function restoreEmailSection(design,id){
 const archived=design.settings?.removedEmailSections||[];
 const section=archived.find(section=>section.id===id);
 if(!section||design.sections?.some(item=>item.id===id)||isBrandSection(section))return design;
 const restored=insertSection(design,section);
 return {...restored,settings:{...restored.settings,removedEmailSections:archived.filter(section=>section.id!==id)}};
}

// Every custom section may have an optional heading, including image/divider sections.
export function setSectionHeading(design,sectionId,content){
 const section=design.sections?.find(item=>item.id===sectionId);if(!section)return design;
 const heading=sectionBlocks(section).find(block=>block.type==='heading');
 if(heading)return changeBlock(design,sectionId,heading.id,{content});
 if(!String(content||'').trim()||!section.columns?.length)return design;
 const block={id:`${sectionId}_heading`,type:'heading',content,settings:{fontSize:26,fontWeight:700,padding:{top:0,right:0,bottom:12,left:0}}};
 return {...design,sections:design.sections.map(item=>item.id!==sectionId?item:{...item,columns:item.columns.map((column,index)=>index?column:{...column,blocks:[block,...column.blocks||[]]})})};
}
