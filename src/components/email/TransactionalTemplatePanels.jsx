import React,{memo,useMemo,useState} from 'react';
import {organizeTransactionalSections} from './transactionalSectionOrder.js';
import {FiArrowUp,FiArrowDown,FiTrash2,FiPlus,FiLock} from 'react-icons/fi';
import {EmailAccordion} from './TransactionalBookingPanels.jsx';
import TransactionalRichText from './TransactionalRichText.jsx';
import {changeBlock,createSection,insertSection,isBrandSection,isHidden,isProtectedSection,isRuntimeBlock,moveSection,sectionBlocks,sectionLabel,sectionLibrary,setSectionVisible,archiveEmailSection,restoreEmailSection} from './transactionalSections.js';
import {sectionCopyFields,updateSectionCopy} from './transactionalCopy.js';
const internal=new Set(['sys_brand_rail','sys_powered']);
const plain=value=>String(value||'').replace(/<[^>]*>/g,'').replace(/&amp;/g,'&').replace(/&lt;/g,'<').replace(/&gt;/g,'>');
const escape=value=>String(value||'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
function titleFor(section){return section.name||({sys_header:'Header',sys_hero:'Welcome message',sys_facts:'Event summary',sys_main:'Details & next steps',sys_footer:'Brand & contact information'})[section.id]||sectionLabel(section);}
function Field({label,value,onChange,disabled,hint}){return <label className="txn-editor-field"><span>{label}</span><input aria-label={label} value={value||''} disabled={disabled} onChange={event=>onChange(event.target.value)}/>{hint&&<small>{hint}</small>}</label>;}
function TemplatePanels({design:sourceDesign,onChange,readOnly,templateKey,onActivePanelChange}){
 const design=useMemo(()=>organizeTransactionalSections(sourceDesign,templateKey),[sourceDesign,templateKey]);
 const visible=useMemo(()=>(design.sections||[]).filter(section=>!internal.has(section.id)),[design.sections]);
 const [open,setOpen]=useState(()=>visible.find(section=>!isBrandSection(section))?.id||visible[0]?.id),[insert,setInsert]=useState('');
 const archived=design.settings?.removedEmailSections||[];
 const select=id=>{setOpen(current=>current===id?null:id);onActivePanelChange?.(id);};
 const update=(section,block,patch)=>{if(!readOnly&&!isBrandSection(section))onChange(changeBlock(design,section.id,block.id,patch));};
 const blockField=(section,block,index)=>{
  const content=String(block.content||'');
  const label=({heading:'Heading',text:'Paragraph',button:'Button label',image:'Image URL'})[block.type]||'Content';
  const key=`${section.id}-${block.id}-${index}`;
  if(block.type==='heading'||block.type==='text'&&/_label$/.test(block.id))return null;
  if(isRuntimeBlock(block)||/^\s*\{\{[^{}]+\}\}\s*$/.test(content))return <div className="txn-editor-note" key={key}><FiLock/><p>These details are filled automatically from the event. Values and secure links stay connected to the original record.</p></div>;
  const detail=String(block.id||'').match(/^sys_fact_(\d+)_(label|value)$/);
  if(block.type==='text'&&(block.id==='sys_event_label'||block.id==='sys_qr_hint'||detail))return <Field key={key} label={detail?`Detail ${Number(detail[1])+1} ${detail[2]==='label'?'label':'text'}`:block.id==='sys_qr_hint'?'QR instructions':'Section label'} value={plain(content)} disabled={readOnly} onChange={content=>update(section,block,{content:escape(content)})}/>;
  if(block.type==='text')return <TransactionalRichText key={key} label={label} value={content} disabled={readOnly} onChange={content=>update(section,block,{content})}/>;
  if(block.type==='heading')return <Field key={key} label={label} value={plain(content)} disabled={readOnly} onChange={content=>update(section,block,{content:escape(content)})}/>;
  if(block.type==='button'){
   const href=block.settings?.href||block.settings?.url||'';
   return <div key={key}>{href.includes('{{')?<p className="txn-panel-note"><FiLock/> The destination is added automatically for this event.</p>:<Field label="Button URL" value={href} disabled={readOnly} onChange={href=>update(section,block,{settings:{href,url:undefined}})} hint="Use a complete https:// URL."/>}</div>;
  }
  if(block.type==='image'){
   const src=block.settings?.src||'';
   return <div key={key}>{src.includes('{{')?<div className="txn-editor-note"><FiLock/><p>This image or QR code comes from the event.</p></div>:<Field label={label} value={src} disabled={readOnly} onChange={src=>update(section,block,{settings:{src}})}/>}<Field label="Image description" value={block.settings?.alt||''} disabled={readOnly} onChange={alt=>update(section,block,{settings:{alt}})}/></div>;
  }
  return <p key={key} className="txn-panel-note">{block.type==='divider'?'A divider separates this part of the email.':'This content keeps its existing layout. Use Advanced layout for detailed changes.'}</p>;
 };
 return <div className="txn-booking-panels txn-template-panels">{visible.map((section,index)=>{
  const title=titleFor(section),fixed=isBrandSection(section),required=isProtectedSection(section);
  const up=index>0&&!isBrandSection(visible[index-1]),down=index<visible.length-1&&!isBrandSection(visible[index+1]);
  const actions=readOnly||fixed?null:<div className="txn-section-actions"><button type="button" aria-label={`Move ${title} up`} disabled={!up} onClick={()=>{onChange(moveSection(design,section.id,-1));onActivePanelChange?.(section.id);}}><FiArrowUp/></button><button type="button" aria-label={`Move ${title} down`} disabled={!down} onClick={()=>{onChange(moveSection(design,section.id,1));onActivePanelChange?.(section.id);}}><FiArrowDown/></button><button type="button" aria-label={`Delete ${title}`} disabled={required} title={required?'This section contains a required secure action.':`Delete ${title}`} onClick={()=>{onChange(archiveEmailSection(design,section.id));if(open===section.id)setOpen(null);onActivePanelChange?.(null);}}><FiTrash2/></button></div>;
  return <EmailAccordion key={section.id} id={section.id} title={title} open={open===section.id} onToggle={()=>select(section.id)} actions={actions}>
   {sectionCopyFields(section).map(field=><Field key={field.id} label={field.label} value={field.value} disabled={readOnly} onChange={value=>{if(!readOnly)onChange(updateSectionCopy(design,section.id,field.id,value));}} hint={field.runtime?(field.type==='button'?'Leave empty to use event wording. The action appears when the event supplies it.':'Uses the event heading until customized. Clear your custom heading to hide it.'):field.type==='button'?'Leave empty to use the original label. The destination stays connected.':field.optional?'Optional. Leave empty to keep this section without an extra heading.':undefined}/>)}
   {fixed?<div className="txn-editor-note"><FiLock/><p>{section.id==='sys_header'?'The header follows your branding and event reference.':'Brand and contact details follow your location or workspace settings.'} This section stays in its fixed position.</p></div>:<>
    {required&&<p className="txn-panel-note">This section includes a required secure action. Its destination and required content are preserved.</p>}
    {!required&&<label className="txn-panel-toggle"><span>Show this section</span><input type="checkbox" role="switch" checked={!isHidden(section)} disabled={readOnly} onChange={event=>onChange(setSectionVisible(design,section.id,event.target.checked))}/></label>}
    {sectionBlocks(section).map((block,index)=>blockField(section,block,index))}
   </>}
  </EmailAccordion>;
 })}{!readOnly&&<div className="txn-insert-panel"><label htmlFor="txn-template-insert">Add a section</label><div><select id="txn-template-insert" value={insert} onChange={event=>setInsert(event.target.value)}><option value="">Choose a section</option>{archived.map(section=><option key={section.id} value={`restore:${section.id}`}>Restore {titleFor(section)}</option>)}{sectionLibrary.filter(item=>item.type!=='waiver').map(item=><option key={item.type} value={item.type}>{item.name}</option>)}</select><button type="button" disabled={!insert} onClick={()=>{
  if(insert.startsWith('restore:')){const id=insert.slice(8);onChange(restoreEmailSection(design,id));setOpen(id);onActivePanelChange?.(id);}
  else{const section=createSection(insert,templateKey);onChange(insertSection(design,section));setOpen(section.id);onActivePanelChange?.(section.id);}
  setInsert('');
 }}><FiPlus/> Add section</button></div></div>}</div>;
}
export default memo(TemplatePanels);
