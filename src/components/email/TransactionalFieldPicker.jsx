import React,{useEffect,useId,useRef,useState} from 'react';
import {FiCode,FiSearch,FiX} from 'react-icons/fi';
import {FIELDS,FIELD_MIME,isField,fieldTarget,textInsertion} from './transactionalFields.js';

export function useTransactionalFields(root,readOnly){
 const target=useRef(null),selection=useRef(null);
 const [targetName,setTargetName]=useState(''),[message,setMessage]=useState('');
 const capture=event=>{
  const node=fieldTarget(event.target);
  if(!node||!root.current?.contains(node))return;
  target.current=node;
  setTargetName(node.getAttribute('aria-label')||node.closest('label')?.querySelector('span')?.textContent||node.closest('fieldset')?.querySelector('legend')?.textContent||'Selected text field');
  if(node.isContentEditable){
   const current=node.ownerDocument.getSelection();
   if(current?.rangeCount&&node.contains(current.getRangeAt(0).commonAncestorContainer))selection.current=current.getRangeAt(0).cloneRange();
  }else selection.current=[node.selectionStart,node.selectionEnd];
 };
 const insert=(token,node=target.current,point=null)=>{
  if(readOnly||!isField(token)||!node?.isConnected||!root.current?.contains(node)||fieldTarget(node)!==node){setMessage('Select an editable text field first.');return;}
  const doc=node.ownerDocument;
  if(node.isContentEditable){
   let range=selection.current?.cloneRange?.();
   if(point){
    const caret=doc.caretPositionFromPoint?.(point.x,point.y);
    if(caret){range=doc.createRange();range.setStart(caret.offsetNode,caret.offset);range.collapse(true);}
    else range=doc.caretRangeFromPoint?.(point.x,point.y);
   }
   if(!range||!node.contains(range.commonAncestorContainer)){range=doc.createRange();range.selectNodeContents(node);range.collapse(false);}
   node.focus();const current=doc.getSelection();current.removeAllRanges();current.addRange(range);
   let emitted=false;const observe=()=>{emitted=true;};
   node.addEventListener('input',observe);
   doc.execCommand('insertText',false,token);
   node.removeEventListener('input',observe);
   if(!emitted)node.dispatchEvent(new Event('input',{bubbles:true}));
  }else{
   const caret=node===target.current&&Array.isArray(selection.current)?selection.current:[node.value.length,node.value.length];
   const next=textInsertion(node.value,token,...caret,node.maxLength);
   if(!next){setMessage('This field has reached its character limit.');return;}
   const prototype=node.tagName==='TEXTAREA'?doc.defaultView.HTMLTextAreaElement.prototype:doc.defaultView.HTMLInputElement.prototype;
   Object.getOwnPropertyDescriptor(prototype,'value').set.call(node,next.value);
   node.dispatchEvent(new Event('input',{bubbles:true}));
   node.focus();try{node.setSelectionRange(next.caret,next.caret);}catch{/* Email and URL inputs may not expose selection APIs. */}
  }
  capture({target:node});setMessage('Field inserted.');
 };
 const dragOver=event=>{
  if(readOnly||!Array.from(event.dataTransfer.types).includes(FIELD_MIME))return;
  if(fieldTarget(event.target)){event.preventDefault();event.dataTransfer.dropEffect='copy';}
 };
 const drop=event=>{
  const token=event.dataTransfer.getData(FIELD_MIME);
  if(!isField(token))return;
  event.preventDefault();event.stopPropagation();
  if(readOnly)return;
  const node=fieldTarget(event.target);
  if(node)insert(token,node,{x:event.clientX,y:event.clientY});
 };
 return {capture,dragOver,drop,insert,targetName,message};
}
export default function TransactionalFieldPicker({insertion,readOnly}){
 const [open,setOpen]=useState(false),[query,setQuery]=useState(''),[dragging,setDragging]=useState(false);
 const trigger=useRef(null),search=useRef(null),id=useId();
 useEffect(()=>{if(open)search.current?.focus();},[open]);
 const close=()=>{setOpen(false);trigger.current?.focus();};
 const fields=FIELDS.filter(row=>row.join(' ').toLowerCase().includes(query.toLowerCase().trim()));
 return <div className="txn-common-fields" data-field-picker onKeyDown={event=>{if(event.key==='Escape'){event.stopPropagation();close();}}}>
  <button ref={trigger} type="button" className="txn-field-trigger" aria-label="Insert fields" title="Insert fields" aria-expanded={open} aria-controls={id} disabled={readOnly} onMouseDown={event=>event.preventDefault()} onClick={()=>setOpen(value=>!value)}><FiCode aria-hidden="true"/></button>
  {open&&<section id={id} className={`txn-field-popover${dragging?' is-dragging':''}`} aria-label="Insert fields">
   <header><strong>Personalize your email</strong><button type="button" aria-label="Close fields" onClick={close}><FiX/></button></header>
   <p>Drag a field into any text input, or select an input and click a field.</p>
   <label className="txn-field-search"><FiSearch aria-hidden="true"/><input ref={search} type="search" aria-label="Search fields" placeholder="Search fields" value={query} onChange={event=>setQuery(event.target.value)}/></label>
   <div className="txn-common-field-list">{fields.map(([group,label,key])=><button key={key} type="button" draggable={!readOnly} onClick={()=>insertion.insert(`{{${key}}}`)} onDragEnd={()=>setDragging(false)} onDragStart={event=>{setDragging(true);event.dataTransfer.setData(FIELD_MIME,`{{${key}}}`);event.dataTransfer.setData('text/plain',`{{${key}}}`);event.dataTransfer.effectAllowed='copy';}}><span><strong>{label}</strong><small>{group}</small></span><code>{`{{${key}}}`}</code></button>)}{!fields.length&&<p>No matching fields.</p>}</div>
   <footer role="status">{insertion.message|| (insertion.targetName?`Insert into: ${insertion.targetName}`:'Select a text field or drag a field into it.')}</footer>
  </section>}
 </div>;
}
