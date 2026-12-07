import React,{useId,useLayoutEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {FiMoreHorizontal,FiCheck} from 'react-icons/fi';
import './TransactionalEditorOptions.css';
export default function TransactionalEditorOptions({value,onChange,status,advancedLabel='Advanced layout'}){
 const [open,setOpen]=useState(false),[position,setPosition]=useState({top:0,left:0});
 const trigger=useRef(null),menu=useRef(null),id=useId();
 useLayoutEffect(()=>{
  if(!open)return;
  const place=()=>{const rect=trigger.current.getBoundingClientRect(),theme=getComputedStyle(trigger.current),height=menu.current?.offsetHeight||170;setPosition({top:rect.bottom+height+8>window.innerHeight?Math.max(8,rect.top-height-8):rect.bottom+8,left:Math.max(8,Math.min(rect.right-260,window.innerWidth-268)),'--txn-option-accent':theme.getPropertyValue('--admin-accent').trim()||'#7220e6','--txn-option-soft':theme.getPropertyValue('--crm-action-soft').trim()||theme.getPropertyValue('--admin-active-soft').trim()||'#f3edfc'});};
  place();menu.current?.querySelector('[aria-checked="true"]')?.focus();
  const outside=event=>{if(!trigger.current?.contains(event.target)&&!menu.current?.contains(event.target))setOpen(false);};
  const escape=event=>{if(event.key==='Escape'){event.preventDefault();setOpen(false);trigger.current?.focus();}};
  document.addEventListener('pointerdown',outside);document.addEventListener('keydown',escape);window.addEventListener('resize',place);window.addEventListener('scroll',place,true);
  return()=>{document.removeEventListener('pointerdown',outside);document.removeEventListener('keydown',escape);window.removeEventListener('resize',place);window.removeEventListener('scroll',place,true);};
 },[open]);
 const choose=mode=>{if(mode!==value)onChange(mode);setOpen(false);trigger.current?.focus();};
 return <><button type="button" ref={trigger} className="txn-options-trigger" aria-label="Editor options" title="Editor options" aria-haspopup="menu" aria-expanded={open} aria-controls={open?id:undefined} onClick={()=>setOpen(current=>!current)}><FiMoreHorizontal/></button>{open&&createPortal(<div id={id} ref={menu} role="menu" aria-label="Editor options" className="txn-options-popover" style={position} onKeyDown={event=>{
  const items=[...menu.current.querySelectorAll('[role="menuitemradio"]')],index=items.indexOf(document.activeElement);
  if(['ArrowDown','ArrowUp','Home','End','Tab'].includes(event.key)){
   if(event.key==='Tab'){setOpen(false);trigger.current?.focus();return;}
   event.preventDefault();items[event.key==='Home'?0:event.key==='End'?items.length-1:(index+(event.key==='ArrowDown'?1:-1)+items.length)%items.length]?.focus();
  }
 }}><span className="txn-options-label">Editing mode</span>{[['sections','Visual editor'],['advanced',advancedLabel]].map(([key,label])=><button key={key} type="button" role="menuitemradio" aria-checked={value===key} tabIndex={-1} onClick={()=>choose(key)}><span>{label}</span>{value===key&&<FiCheck/>}</button>)}{status&&<p>{status}</p>}</div>,document.body)}</>;
}
