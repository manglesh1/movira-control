import React,{useCallback,useEffect,useMemo,useRef,useState} from 'react';
import {FiCheckCircle,FiInfo} from 'react-icons/fi';
import './TransactionalSectionEditor.css';
import TransactionalFieldPicker,{useTransactionalFields} from './TransactionalFieldPicker.jsx';
import TransactionalAppearance from './TransactionalAppearance.jsx';
import TransactionalEmailSettings from './TransactionalEmailSettings.jsx';
import TransactionalTemplatePanels from './TransactionalTemplatePanels.jsx';
import TransactionalBookingPanels from './TransactionalBookingPanels.jsx';
import TransactionalEmailPreview,{TransactionalPreviewControls} from './TransactionalEmailPreview.jsx';

export default function TransactionalSectionEditor({design,onChange,onRender,templateKey,readOnly=false,branding,sampleKey='',context='location',previewMode='design',renderLabel='Guest email preview',subject='',onSubjectChange,onListFiles,onUploadFile}){
 const editorRoot=useRef(null);
 const insertion=useTransactionalFields(editorRoot,readOnly);
 const [activePanel,setActivePanel]=useState(null);
 const previewCache=useRef(new Map());
 const refreshPreview=useCallback(()=>{previewCache.current.clear();setRefresh(value=>value+1);},[]);
 const changeRef=useRef(onChange);changeRef.current=onChange;
 const changeDesign=useCallback(next=>changeRef.current(next),[]);
 const [tab,setTab]=useState('content'),[mobileTab,setMobileTab]=useState('edit'),[device,setDevice]=useState('desktop'),[error,setError]=useState(''),[rendered,setRendered]=useState(''),[loading,setLoading]=useState(true),[refresh,setRefresh]=useState(0);
 const renderRef=useRef(onRender);renderRef.current=onRender;
 const signature=useMemo(()=>JSON.stringify(design),[design]);
 const designRef=useRef(design);designRef.current=design;
 useEffect(()=>{
  let current=true;const controller=new AbortController();const key=JSON.stringify([signature,sampleKey]);
  const cached=previewCache.current.get(key);
  if(cached){setRendered(cached);setError('');setLoading(false);return;}
  const timer=setTimeout(async()=>{
   setLoading(true);
   try{
    const response=await renderRef.current(designRef.current,{signal:controller.signal});
    if(!current)return;
    const html=response.htmlBody||response.html||response.body||'';
    previewCache.current.set(key,html);if(previewCache.current.size>5)previewCache.current.delete(previewCache.current.keys().next().value);
    setRendered(previous=>previous===html?previous:html);setError('');setLoading(false);
   }catch(error){if(current&&!controller.signal.aborted){setError(error?.data?.error||error?.data?.message||error.message||'Could not update the email preview.');setLoading(false);}}
  },450);
  return()=>{current=false;clearTimeout(timer);controller.abort();};
 },[signature,sampleKey,refresh]);

 return <div className="txn-editor" ref={editorRoot} onFocusCapture={insertion.capture} onSelectCapture={insertion.capture} onKeyUpCapture={insertion.capture} onMouseUpCapture={insertion.capture} onDragOverCapture={insertion.dragOver} onDropCapture={insertion.drop}><nav className="txn-editor-tabs" aria-label="Transactional template editing"><div>{[['content','Message'],['style','Appearance'],['settings','Settings']].map(([key,label])=><button key={key} type="button" aria-pressed={tab===key} className={tab===key?'active':''} onClick={()=>{setTab(key);setMobileTab('edit');}}>{label}</button>)}<TransactionalFieldPicker insertion={insertion} readOnly={readOnly}/></div><div className="txn-editor-tools"><span><FiCheckCircle/> {context==='master'?'Movira master template':'Location template'}</span><TransactionalPreviewControls device={device} onDevice={setDevice} onRefresh={refreshPreview} loading={loading}/></div></nav><div className="txn-mobile-switch"><button type="button" aria-pressed={mobileTab==='edit'} onClick={()=>setMobileTab('edit')}>Edit sections</button><button type="button" aria-pressed={mobileTab==='preview'} onClick={()=>setMobileTab('preview')}>Email preview</button></div><main className="txn-editor-workspace"><aside className={`txn-editor-sidebar ${mobileTab==='edit'?'is-mobile-active':''}`}>
 {tab==='content'&&templateKey==='bookingConfirmation'&&<TransactionalBookingPanels design={design} onChange={changeDesign} readOnly={readOnly} onActivePanelChange={setActivePanel}/>}
 {tab==='content'&&templateKey!=='bookingConfirmation'&&<TransactionalTemplatePanels design={design} onChange={changeDesign} readOnly={readOnly} templateKey={templateKey} onActivePanelChange={setActivePanel}/>}
 {tab==='style'&&<section className="txn-style-panel"><TransactionalAppearance design={design} onChange={changeDesign} branding={branding} readOnly={readOnly}/>{['sys_header','sys_hero'].every(id=>design.sections?.some(section=>section.id===id))?<div className="txn-editor-note"><FiInfo/><p><strong>Georgia</strong> for headings. <strong>Arial</strong> for message text, booking details and buttons.</p></div>:<label className="txn-editor-field"><span>Font family</span><select disabled={readOnly} value={design.settings?.fontFamily||'Arial, Helvetica, sans-serif'} onChange={event=>onChange({...design,settings:{...design.settings,fontFamily:event.target.value}})}>{[...new Set([design.settings?.fontFamily,'Arial, Helvetica, sans-serif',"'Segoe UI', Arial, sans-serif",'Georgia, serif'].filter(Boolean))].map(font=><option key={font}>{font}</option>)}</select></label>}<label className="txn-editor-field"><span>Email width</span><select value={design.settings?.contentWidth||600} disabled={readOnly} onChange={event=>onChange({...design,settings:{...design.settings,contentWidth:Number(event.target.value)}})}>{[...new Set([design.settings?.contentWidth||600,560,600,640])].map(width=><option key={width} value={width}>{width} px</option>)}</select></label><div className="txn-editor-note"><FiInfo/><p>Location branding stays consistent in previews, test emails and actual sends.</p></div></section>}
 {tab==='settings'&&<TransactionalEmailSettings design={design} onChange={changeDesign} subject={subject} onSubjectChange={onSubjectChange} readOnly={readOnly} context={context} templateKey={templateKey} onListFiles={onListFiles} onUploadFile={onUploadFile}/>}
 </aside><TransactionalEmailPreview refreshKey={refresh} html={rendered} previewMode={previewMode} activePanel={activePanel} device={device} onRefresh={refreshPreview} loading={loading} error={error} renderLabel={renderLabel} mobileTab={mobileTab}/></main>

 </div>;
}
