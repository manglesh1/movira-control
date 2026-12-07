// Wording overrides only. Event values, HTML structure and secure URLs are retained.
const own=(object,key)=>Object.prototype.hasOwnProperty.call(object||{},key);
const escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const plain=value=>String(value??'').replace(/<[^>]*>/g,'').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&nbsp;/g,' ').replace(/&quot;/g,'"').replace(/&#39;/g,"'").replace(/&amp;/g,'&');
const runtimeCopy={
 reminderActionHtml:{button:'Visit action button label'},
 confirmationWaiverHtml:{heading:'Waiver section heading',button:'Waiver / party button label'},
 confirmationArrivalHtml:{heading:'Location section heading',button:'Directions link label'},
 confirmationInstructionsHtml:{heading:'Activity instructions heading'},
 giftCardDeliveryHtml:{heading:'Gift card message heading',button:'Gift card button label'},
 ownerAccessHtml:{heading:'Account access heading',button:'Account access button label'},
};
const blocks=section=>(section.columns||[]).flatMap(column=>column.blocks||[]);
function normalizeCopyHeadings(html){
 return String(html||'').replace(/<div\b([^>]*)>([^<>]+)<\/div>/gi,(all,attributes,content)=>{
  if(/\{\{/.test(content)||!content.trim())return all;
  return /class=["'][^"']*\btxn-value\b|font-weight:\s*800/i.test(attributes)?'<h2>'+content+'</h2>':all;
 });
}
function htmlCopyFields(html,prefix){
 const fields=[];let headings=0,links=0;
 normalizeCopyHeadings(html).replace(/<style\b[^>]*>[\s\S]*?<\/style>|<script\b[^>]*>[\s\S]*?<\/script>|<(h[1-6]|a)\b[^>]*>([\s\S]*?)<\/\1>/gi,(all,tag,content)=>{
  if(!tag)return all;
  const type=tag.toLowerCase()==='a'?'button':'heading',index=type==='heading'?headings++:links++;
  // Addresses and record values are not button wording.
  if(type==='button'&&/^\s*\{\{[^{}]+\}\}\s*$/.test(content))return all;
  fields.push({id:`${prefix}:${type}:${index}`,type,index,value:plain(content),label:type==='heading'?'Section heading':'Button / link label'});
  return all;
 });
 return fields;
}
function sectionCopyFields(section){
 const fields=[];
 for(const block of blocks(section)){
  if(['heading','button'].includes(block.type)||block.type==='text'&&/_label$/.test(block.id)){
   fields.push({id:`${block.id}:content`,blockId:block.id,native:true,type:block.type==='button'?'button':block.type==='heading'?'heading':'label',label:block.type==='button'?'Button label':block.type==='heading'?'Section heading':block.id==='sys_footer_location_label'?'Location heading':block.id==='sys_footer_support_label'?'Support heading':/^sys_fact_\d+_label$/.test(block.id)?`Detail ${Number(block.id.match(/\d+/)[0])+1} label`:'Section label',value:plain(block.content)});
  }
  if(['code','footer','text'].includes(block.type)){
   fields.push(...htmlCopyFields(block.content,block.id).map(field=>({...field,blockId:block.id})));
   for(const token of Object.keys(runtimeCopy))if(new RegExp(`\\{\\{\\s*${token}\\s*\\}\\}`).test(block.content||'')){
    for(const [type,label]of Object.entries(runtimeCopy[token]))fields.push({id:`${block.id}:${token}:${type}:0`,blockId:block.id,token,type,index:0,runtime:true,label,value:''});
   }
  }
 }
 if(!fields.some(field=>field.type==='heading'&&!field.runtime))fields.unshift({id:'sectionHeading',type:'heading',label:'Section heading',value:'',optional:true});
 return fields.map(field=>({...field,value:own(section.settings?.emailCopy,field.id)?String(section.settings.emailCopy[field.id]):field.value}));
}
function updateSectionCopy(design,sectionId,fieldId,value){
 return {...design,sections:(design.sections||[]).map(section=>section.id!==sectionId?section:{...section,settings:{...section.settings,emailCopy:{...section.settings?.emailCopy,[fieldId]:String(value??'')}}})};
}
function replaceHtmlCopy(html,prefix,copy){
 let headings=0,links=0;
 return normalizeCopyHeadings(html).replace(/<style\b[^>]*>[\s\S]*?<\/style>|<script\b[^>]*>[\s\S]*?<\/script>|<(h[1-6]|a)\b[^>]*>[\s\S]*?<\/\1>/gi,(all,tag)=>{
  if(!tag)return all;
  const type=tag.toLowerCase()==='a'?'button':'heading',index=type==='heading'?headings++:links++,id=`${prefix}:${type}:${index}`;
  if(!own(copy,id))return all;
  if(type==='button'&&!String(copy[id]).trim())return all;
  const opening=all.match(/^<[^>]+>/)[0],closing=all.match(/<\/[^>]+>$/)[0];
  return type==='heading'&&!copy[id]?'':opening+escape(copy[id])+closing;
 });
}
function applyTransactionalCopy(design,payload){
 if(!(design.sections||[]).some(section=>Object.keys(section.settings?.emailCopy||{}).length))return design;
 const next=JSON.parse(JSON.stringify(design));
 for(const section of next.sections||[]){
  const copy=section.settings?.emailCopy;if(!copy)continue;
  for(const block of blocks(section)){
   const native=`${block.id}:content`;
   if(own(copy,native)&&(block.type!=='button'||String(copy[native]).trim()))block.content=escape(copy[native]);
   if(!['code','footer','text'].includes(block.type))continue;
   block.content=replaceHtmlCopy(block.content,block.id,copy);
   for(const token of Object.keys(runtimeCopy)){
    const prefix=`${block.id}:${token}`;
    if(!Object.keys(copy).some(key=>key.startsWith(prefix+':')))continue;
    block.content=String(block.content||'').replace(new RegExp(`\\{\\{\\s*${token}\\s*\\}\\}`,'g'),()=>{
     const fragment=String(payload[token]||'');if(!fragment.trim())return '';
     let html=replaceHtmlCopy(fragment,prefix,copy);
     if(own(copy,prefix+':heading:0')&&copy[prefix+':heading:0']&&!/<h[1-6]\b/i.test(fragment))html='<h2>'+escape(copy[prefix+':heading:0'])+'</h2>'+html;
     return html;
    });
   }
  }
  if(own(copy,'sectionHeading')&&copy.sectionHeading&&section.columns?.length)section.columns[0].blocks.unshift({id:`${section.id}_copy_heading`,type:'heading',content:escape(copy.sectionHeading),settings:{fontSize:26,fontWeight:700,padding:{top:0,right:0,bottom:12,left:0}}});
 }
 return next;
}
export {sectionCopyFields,updateSectionCopy,applyTransactionalCopy,normalizeCopyHeadings};
