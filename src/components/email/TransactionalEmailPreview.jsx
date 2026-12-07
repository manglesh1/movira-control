import React,{memo,useCallback,useEffect,useRef,useState} from 'react';
import {FiRefreshCw,FiMonitor,FiSmartphone} from 'react-icons/fi';
import {previewTargets,panelNames} from './transactionalPreview.js';
const Frame=memo(function Frame({html,activePanel,onMissing}){
 const frame=useRef(null);
 const checkContent=useCallback(()=>{
  const document=frame.current?.contentDocument;
  if(!document?.body?.childElementCount)return;
  onMissing(Boolean(activePanel)&&!previewTargets(document,activePanel).length);
 },[activePanel,onMissing]);
 useEffect(()=>{checkContent();},[checkContent,html]);
 const onLoad=()=>{
  // Scrollbar chrome belongs to the editor, not the outbound email markup.
  const document=frame.current?.contentDocument;
  if(document?.head&&!document.getElementById('txn-preview-scrollbars')){
   const style=document.createElement('style');style.id='txn-preview-scrollbars';
   style.textContent='html,body,body>table:not(.mframe){background:transparent!important}html,body,*{scrollbar-width:none!important}*::-webkit-scrollbar{display:none!important;width:0!important;height:0!important}';
   document.head.appendChild(style);
  }
  checkContent();
 };
 // Same-origin DOM access checks section availability. Scripts, forms,
 // popups and top navigation remain blocked by the iframe sandbox.
 return <iframe ref={frame} title="Rendered transactional email" sandbox="allow-same-origin" srcDoc={html} onLoad={onLoad}/>;
});
export const TransactionalPreviewControls=memo(function TransactionalPreviewControls({device,onDevice,onRefresh,loading}){
 return <div className="txn-preview-controls"><button type="button" aria-label="Refresh email preview" onClick={onRefresh} disabled={loading}><FiRefreshCw/></button><button type="button" aria-label="Desktop email preview" aria-pressed={device==='desktop'} onClick={()=>onDevice('desktop')}><FiMonitor/></button><button type="button" aria-label="Mobile email preview" aria-pressed={device==='mobile'} onClick={()=>onDevice('mobile')}><FiSmartphone/></button></div>;
});
export default memo(function TransactionalEmailPreview({refreshKey=0,html,activePanel,device,onRefresh,loading,error,renderLabel,mobileTab}){
 const [missing,setMissing]=useState(false);
 const label=panelNames[activePanel]||'This section';
 const missingReason=['additional','terms'].includes(activePanel)?'Add text in this section to include it in both the preview and sent emails.':activePanel==='form'?'This section appears when a booked activity has a linked form.':activePanel==='instructions'?'This section appears when booked activities have saved instructions.':activePanel==='waiver'?'This section appears when the booking supplies a waiver or party invitation link.':'This section is empty or disabled for the current booking data.';
 return <section className={`txn-preview-panel ${mobileTab==='preview'?'is-mobile-active':''}`} aria-label={renderLabel}>
 <div className="txn-preview-main">

 {error&&<div role="alert" className="txn-preview-error">{error} <button type="button" onClick={onRefresh}>Retry</button></div>}{loading&&<div className="txn-preview-progress" role="status">Updating email preview…</div>}
 {missing&&activePanel&&!loading&&<p role="status" className="txn-preview-notice">{label}: {missingReason}</p>}
 <div className="txn-preview-scroll"><div className={`txn-preview-frame ${device==='mobile'?'mobile':''}`}>{html?<Frame key={refreshKey} html={html} activePanel={activePanel} onMissing={setMissing}/>:<div role="status" className="txn-preview-empty">{error?'Preview unavailable. Your edits are still here.':'Preparing your email…'}</div>}</div></div>
 </div>

 </section>;
});
