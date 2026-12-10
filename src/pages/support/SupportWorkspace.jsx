import {createElement,useEffect,useRef,useState} from 'react';
import {useSearchParams} from 'react-router-dom';
import {FiInbox,FiBell,FiGrid,FiX,FiPaperclip,FiArrowRight,FiDownload,FiUsers} from 'react-icons/fi';
import {useSupportAgentsQuery,useSaveSupportAgentMutation,useDeleteSupportAgentMutation,useSupportLocationsQuery,useSupportReportMutation,useControlTicketsQuery,useControlTicketQuery,useLazyControlTicketQuery,useChangeControlTicketMutation,useReplyControlTicketMutation,useControlNotificationsQuery,useReadControlNotificationMutation,useControlAttachmentMutation} from '../../features/support/supportApi';
import './support.css';
const reviewStatuses = {qa_recheck:'Internal QA on Test',qa_verified:'QA verified · awaiting production',ready_to_recheck:'Ready to recheck'};
const statuses={...reviewStatuses,open:'Open',in_progress:'In progress',waiting_staff:'Awaiting support',waiting_customer:'Waiting for customer',under_review:'Under review',planned:'Planned',resolved:'Resolved',closed:'Closed',not_planned:'Not planned'};
const priorities=['low','medium','high','urgent'];
const date=v=>v?new Date(v).toLocaleString():'—';
const label=v=>String(v||'—').replaceAll('_',' ');
const error=e=>e?.data?.message||'The request could not be completed. Please try again.';
function Empty({children}){return <div className="sc-empty">{children}</div>}
function Field({label:caption,children}){return <label className="sc-field"><span>{caption}</span>{children}</label>}
function Evidence({ file }) {
 const [fetchFile] = useControlAttachmentMutation();
 const [busy, setBusy] = useState(false);
 const [failure, setFailure] = useState('');
 const [url, setUrl] = useState('');
 const dialog = useRef(null);
 const version = useRef(0);
 const previewUrl = useRef('');
 function release() {
  version.current += 1;
  if (previewUrl.current) URL.revokeObjectURL(previewUrl.current);
  previewUrl.current = '';
 }
 useEffect(() => release, []);
 function close() {
  release();
  setUrl('');
  setFailure('');
  setBusy(false);
 }
 async function load(preview) {
  const token = ++version.current;
  setBusy(true);
  setFailure('');
  if (preview) dialog.current.showModal();
  try {
   const {url: source} = await fetchFile(file.attachmentId).unwrap();
   if (token !== version.current) {
    URL.revokeObjectURL(source);
    return;
   }
   if (preview) {
    previewUrl.current = source;
    setUrl(source);
   } else {
    const link = document.createElement('a');
    link.href = source;
    link.download = file.name;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(source), 30000);
   }
  } catch (cause) {
   if (token === version.current) setFailure(error(cause));
  } finally {
   if (token === version.current) setBusy(false);
  }
 }
 const canPreview = ['image/png','image/jpeg','image/webp','application/pdf'].includes(file.mimeType);
 return <div className="sc-evidence">
  <FiPaperclip aria-hidden="true"/><span>{file.name}<small>{Math.ceil(file.size / 1024)} KB</small></span>
  <div>{canPreview && <button disabled={busy} onClick={()=>load(true)}>Preview</button>} <button disabled={busy} onClick={()=>load(false)}>Download</button></div>
  {failure && !dialog.current?.open && <small role="alert">{failure}</small>}
  <dialog ref={dialog} className="sc-preview" aria-label={file.name} onClose={close}>
   <header className="sc-heading"><strong>{file.name}</strong><button onClick={()=>dialog.current.close()}>Close</button></header>
   {failure ? <p role="alert">{failure}</p> : busy ? <p role="status">Loading attachment…</p> : url && (
    file.mimeType === 'application/pdf' ? navigator.pdfViewerEnabled === false ? <p>Download this PDF to open it.</p> :
     <object data={url} type="application/pdf" aria-label={file.name}><p>Download this PDF to open it.</p></object> :
     <img src={url} alt={file.name} onError={()=>setFailure('Preview unavailable. Download the file to open it.')}/>
   )}
   {url && <a href={url} download={file.name}>Download {file.name}</a>}
  </dialog>
 </div>;
}
function ReplyForm({id, ticket, onNotice}) {
 const [reply,{isLoading:sending}] = useReplyControlTicketMutation();
 const [message,setMessage] = useState('');
 const [internal,setInternal] = useState(false);
 const [files,setFiles] = useState([]);
 const [failure,setFailure] = useState('');
 function pickFiles(event) {
  const next = [...files,...event.target.files];
  event.target.value = '';
  if (next.length > 5 || next.reduce((sum,file)=>sum+file.size,0) > 10*1024*1024)
   return setFailure('Choose up to 5 files, at most 10 MB total.');
  if (next.some(file=>!file.size || file.size > 5*1024*1024 || !['image/png','image/jpeg','image/webp','application/pdf'].includes(file.type)))
   return setFailure('Choose PNG, JPEG, WebP or PDF files up to 5 MB each.');
  setFailure('');
  setFiles(next);
 }
 async function submitReply(event) {
  event.preventDefault();
  const body = new FormData();
  const resolve = event.nativeEvent.submitter?.value === 'resolve';
  if (resolve) {
   body.append('resolve', 'true');
   body.append('version', ticket.updatedAt);
  }
  body.append('message',message);
  body.append('internalNote',String(internal));
  files.forEach(file=>body.append('files',file));
  try {
   await reply({id,body}).unwrap();
   setMessage('');
   setFiles([]);
   setFailure('');
   onNotice(resolve?'Ticket resolved and returned to the park.':internal?'Internal note saved.':'Reply sent to the client.');
  } catch(cause) { setFailure(error(cause)); }
 }
 return <form onSubmit={submitReply}><Field label={internal?'Internal note':'Public reply'}><textarea disabled={sending} rows="4" maxLength="4000" value={message} onChange={e=>setMessage(e.target.value)} placeholder={internal?'Only your support team can see this note.':'This reply will be visible to the client in Movira.'}/></Field><Field label="Add screenshots or files"><input type="file" multiple disabled={sending} accept="image/png,image/jpeg,image/webp,application/pdf" onChange={pickFiles}/></Field>
  <small>Choose up to 5 files together or add more in another selection. 5 MB each, 10 MB total.</small>
  {files.map((file,index)=><div className="sc-evidence" key={index}><span>{file.name}</span><button type="button" disabled={sending} onClick={()=>setFiles(files.filter((_,i)=>i!==index))}>Remove</button></div>)}
  {failure && <p role="alert">{failure}</p>}
  <label className="sc-check"><input type="checkbox" disabled={sending} checked={internal} onChange={e=>setInternal(e.target.checked)}/> Internal note (not visible to client)</label><button className="primary" disabled={sending||!message.trim()}>{sending?'Saving…':internal?'Save internal note':'Send reply'}</button>
  {!['resolved','closed','not_planned'].includes(ticket.status) && <button type="submit" value="resolve" disabled={sending||internal}>Resolve and return to park</button>}</form>;
}
export default function SupportWorkspace(){
 const locations=useSupportLocationsQuery();
 const agents=useSupportAgentsQuery();
 const [saveAgent,{isLoading:savingAgent}]=useSaveSupportAgentMutation();
 const [deleteAgent,{isLoading:deletingAgent}]=useDeleteSupportAgentMutation();
 const profileBusy = savingAgent || deletingAgent;
 const [profile,setProfile]=useState(null);
 const people=agents.data?.data||[];
 async function removeProfile(){
  const person = people.find(agent => agent.key === profile.key);
  if (!person || !window.confirm(`Delete ${person.name} from available assignees? Existing tickets will keep their assignment history.`)) return;
  try {
   await deleteAgent(person.key).unwrap();
   setProfile(null);
   setNotice('Assignee deleted.');
  } catch (cause) { setNotice(error(cause)); }
 }
 async function submitAgent(event){
  event.preventDefault();
  try{
   await saveAgent(profile).unwrap();
   setProfile(null);
   setNotice('Assignee profile saved.');
  }catch(e){setNotice(error(e))}
 }
 const [reportOpen,setReportOpen]=useState(false),[reportLocation,setReportLocation]=useState('');
 const [exportReport,{isLoading:exporting}]=useSupportReportMutation();
 const [params,setParams]=useSearchParams();const requestedView=params.get('view');
 const view=['tickets','notifications','assignees'].includes(requestedView)?requestedView:'overview',id=params.get('ticket');
 const [filters,setFilters]=useState({search:'',type:'all',status:'all',priority:'all',locationId:'',page:1});
 const list=useControlTicketsQuery(view==='overview'?{}:filters,{pollingInterval:15000});
 const detail=useControlTicketQuery(id,{skip:!id,pollingInterval:15000});
 const notifications=useControlNotificationsQuery(undefined,{pollingInterval:15000});
 const [change,{isLoading:changing}]=useChangeControlTicketMutation();const [loadTicket]=useLazyControlTicketQuery();const [read]=useReadControlNotificationMutation();
 const [notice,setNotice]=useState('');
 const tickets=list.data?.data||[],t=detail.currentData?.data,summary=list.data?.summary||{},notes=(notifications.data?.data||[]).filter(note=>!note.read);
 const go=(v,ticket)=>{setParams({...{view:v},...(ticket?{ticket:String(ticket)}:{})});setNotice('')};
 const filter=(key,value)=>setFilters(f=>({...f,[key]:value,page:1}));
 async function pdf(){try{const {url}=await exportReport(reportLocation).unwrap();const a=document.createElement('a');a.href=url;a.download=`movira-support-location-${reportLocation}.pdf`;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);setReportOpen(false);setNotice('Location report downloaded. Internal notes are excluded.')}catch(e){setNotice(error(e))}}
 async function edit(body){try{await change({id,version:t.updatedAt,...body}).unwrap();setNotice('Ticket updated.')}catch(e){setNotice(error(e));detail.refetch()}}
 async function openNotification(note) {
  try {
   await loadTicket(String(note.ticketId)).unwrap();
   go('tickets',note.ticketId);
   await read(note.id).unwrap();
  } catch(cause) { setNotice(error(cause)); }
 }

 return <div className="sc-page"><header className="sc-header"><div><small>CLIENT OPERATIONS</small><h1>Support</h1><p>Issues, enhancements, and conversations across your parks.</p></div><button onClick={()=>{list.refetch();notifications.refetch();agents.refetch();if(id)detail.refetch()}}>Refresh</button></header>
 <nav className="sc-tabs" aria-label="Support pages">{[['overview','Overview',FiGrid],['tickets','Tickets',FiInbox],['notifications','Notifications',FiBell],['assignees','Assignees',FiUsers]].map(([key,name,Icon])=><button key={key} className={view===key?'active':''} onClick={()=>go(key)}>{createElement(Icon)}{name}{key==='notifications'&&notes.length>0&&<b>{notes.length}</b>}</button>)}<button onClick={()=>{setReportLocation(filters.locationId||'');setReportOpen(true)}}><FiDownload/> Download PDF</button></nav>
 {notice&&<div role="status" className="sc-notice">{notice}<button aria-label="Dismiss notification" onClick={()=>setNotice('')}><FiX/></button></div>}
 {view==='overview'&&<><div className="sc-stats">{[['Total tickets',summary.total],['Active',summary.active],['Waiting for customer',summary.waiting],['Resolved',summary.resolved]].map(([name,value])=><div className="sc-card" key={name}><span>{name}</span><strong>{value??'—'}</strong></div>)}</div><div className="sc-columns"><section className="sc-card"><div className="sc-heading"><h2>Recent tickets</h2><button onClick={()=>go('tickets')}>View all <FiArrowRight/></button></div>{list.isError?<Empty>Tickets could not be loaded. Use Refresh to try again.</Empty>:!tickets.length?<Empty>{list.isLoading?'Loading tickets…':'No tickets yet. Requests submitted from Movira will appear here.'}</Empty>:tickets.slice(0,5).map(item=><button className="sc-recent" key={item.supportTicketId} onClick={()=>go('tickets',item.supportTicketId)}><span><strong>{item.subject}</strong><small>{item.park?.legalBusinessName} · {item.ticketNumber}</small></span><span className="sc-badge">{statuses[item.status]}</span></button>)}</section><section className="sc-card"><h2>New updates</h2><p>{notifications.isError ? 'Notifications unavailable' : notifications.isLoading ? 'Loading notifications…' : `${notes.length} unread notifications`}</p><button onClick={()=>go('notifications')}>View notifications</button></section></div></>}
 {view==='tickets'&&<><div className="sc-filters"><input aria-label="Search tickets" placeholder="Search title, ticket number, requester" value={filters.search} onChange={e=>filter('search',e.target.value)}/><select aria-label="Task type" value={filters.type} onChange={e=>filter('type',e.target.value)}><option value="all">All task types</option><option value="issue">Issue</option><option value="enhancement">Enhancement</option></select><select aria-label="Status" value={filters.status} onChange={e=>filter('status',e.target.value)}><option value="all">All statuses</option>{Object.entries(statuses).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select><select aria-label="Priority" value={filters.priority} onChange={e=>filter('priority',e.target.value)}><option value="all">All priorities</option>{priorities.map(k=><option key={k}>{k}</option>)}</select><select aria-label="Location" value={filters.locationId} onChange={e=>filter('locationId',e.target.value)}><option value="">All locations</option>{(locations.data?.data||[]).map(p=><option key={p.locationId} value={p.locationId}>{p.legalBusinessName}</option>)}</select><button onClick={()=>setFilters({search:'',type:'all',status:'all',priority:'all',locationId:'',page:1})}>Clear filters</button></div>
 <div className={id?'sc-ticket-grid':'sc-ticket-grid single'}><section className="sc-card sc-list"><h2>Ticket inbox <small>({list.data?.pagination?.total||0})</small></h2>{list.isError?<Empty>Could not load tickets. Please refresh.</Empty>:!tickets.length?<Empty>{list.isLoading?'Loading…':'No matching tickets.'}</Empty>:tickets.map(item=><button className={`sc-recent ${String(item.supportTicketId)===id?'selected':''}`} key={item.supportTicketId} onClick={()=>go('tickets',item.supportTicketId)}><span><small>{item.ticketNumber} · {label(item.metadata?.type)}</small><strong>{item.subject}</strong><small>{item.park?.legalBusinessName||`Park ${item.locationId}`}</small><small>{date(item.lastMessageAt)}</small></span><span><span className="sc-badge">{statuses[item.status]}</span><small>{item.priority}</small></span></button>)}<div className="sc-heading"><button disabled={filters.page<=1} onClick={()=>setFilters(f=>({...f,page:f.page-1}))}>Previous</button><span>Page {filters.page}</span><button disabled={filters.page>=(list.data?.pagination?.totalPages||1)} onClick={()=>setFilters(f=>({...f,page:f.page+1}))}>Next</button></div></section>
 {id&&<section className="sc-card sc-detail">{detail.isError?<Empty>Ticket unavailable. Refresh to try again.</Empty>:!t?<Empty>Loading ticket…</Empty>:<><div className="sc-heading"><small>{t.ticketNumber}</small><button aria-label="Close ticket" onClick={()=>go('tickets')}><FiX/></button></div><h2>{t.subject}</h2><p><span className="sc-badge">{label(t.metadata?.type)}</span> · {t.park?.legalBusinessName} · {date(t.createdAt)}</p>
 <div className="sc-issue-layout"><aside className="sc-properties"><h3>Ticket details</h3>
 <div><small>Reporter</small><strong>{t.customerName || 'Unknown'}</strong><small>{t.customerEmail}</small></div>
 <Field label="Status"><select disabled={changing||['resolved','closed'].includes(t.status)} value={t.status} onChange={e=>edit({status:e.target.value})}>{Object.entries(statuses).filter(([k])=>k===t.status||(!reviewStatuses[k]&&!['closed','resolved'].includes(k))).filter(([k])=>t.metadata?.type==='enhancement'||!['planned','not_planned','under_review'].includes(k)).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></Field><div><small>Assignee</small><strong>{t.assignee?.name || "Unassigned"}</strong></div><Field label="Priority"><select disabled={changing} value={t.priority} onChange={e=>edit({priority:e.target.value})}>{priorities.map(k=><option key={k}>{k}</option>)}</select></Field></aside><div className="sc-issue-body"><h3>Description</h3><p className="sc-preserve">{t.description}</p>{[['Module',t.category],['Steps / workaround',t.metadata?.steps],['Expected outcome',t.metadata?.expected],['Business impact',t.metadata?.impact],['Page URL',t.metadata?.pageUrl],['Reference',t.metadata?.reference]].filter(([k,v])=>v && !(k==='Page URL' && /^(null|undefined)$/i.test(v.trim()))).map(([k,v])=><div key={k}><h3>{k}</h3><p className="sc-preserve">{v}</p></div>)}{t.attachments?.some(f=>!f.supportMessageId) && <h3>Attachments</h3>}<div className="sc-files">{(t.attachments||[]).filter(f=>!f.supportMessageId).map(f=><Evidence key={f.attachmentId} file={f}/>)}</div></div></div><h3 className="sc-section-title">Conversation</h3>{(t.messages||[]).map(m=><article className={`sc-message ${m.internalNote?'private':''}`} key={m.supportMessageId}><strong>{m.metadata?.authorName||m.authorType}</strong><small>{date(m.createdAt)} · {m.internalNote?'Internal note — staff only':'Public reply'}</small><p className="sc-preserve">{m.message}</p>{(t.attachments||[]).filter(f=>f.supportMessageId===m.supportMessageId).map(f=><Evidence key={f.attachmentId} file={f}/>)}</article>)}<ReplyForm key={id} id={id} ticket={t} onNotice={setNotice}/><h3>Activity history</h3>{(t.metadata?.events||[]).slice().reverse().map(e=><p key={e.id} className="sc-history">{label(e.text)}<small>{e.actor} · {date(e.at)}</small></p>)}</>}</section>}</div></>}
 {view==='notifications'&&<section className="sc-card"><h2>Notifications</h2><p>Assignments, park requests, replies, and status updates.</p>{notifications.isError?<Empty>Could not load notifications. <button onClick={()=>notifications.refetch()}>Retry</button></Empty>:notifications.isLoading?<Empty>Loading notifications…</Empty>:!notes.length?<Empty>No notifications yet.</Empty>:notes.map(n=><article className={`sc-message ${!n.read?'unread':''}`} key={n.id}><div className="sc-heading"><strong>{n.text}</strong></div><small>{n.parkName} · {n.ticketNumber} · {date(n.createdAt)}</small><div className="sc-heading"><button onClick={()=>openNotification(n)}>Open ticket</button></div></article>)}</section>}

 {view==='assignees'&&<section className="sc-card">
  <div className="sc-heading"><h2>Assignees</h2><button className="primary" onClick={()=>setProfile({name:'',position:'',email:'',phone:''})}>Add assignee</button></div>
  {agents.isError?<Empty>Assignees could not be loaded. Use Refresh to try again.</Empty>:agents.isLoading?<Empty>Loading assignees…</Empty>:!people.length?<Empty>No assignees yet.</Empty>:<div className="sc-table-wrap"><table><thead><tr><th>Name</th><th>Position</th><th>Email</th><th>Phone</th><th></th></tr></thead><tbody>{people.map(person=><tr key={person.key}><td>{person.name}</td><td>{person.position||'—'}</td><td>{person.email||'—'}</td><td>{person.phone||'—'}</td><td><button onClick={()=>setProfile({key:person.key,name:person.name,position:person.position||'',email:person.email||'',phone:person.phone||''})}>Edit</button></td></tr>)}</tbody></table></div>}
 </section>}
 {profile&&<div className="sc-overlay"><section className="sc-modal" role="dialog" aria-modal="true" aria-labelledby="assignee-title">
  <div className="sc-heading"><h2 id="assignee-title">{profile.key?'Edit assignee':'Add assignee'}</h2><button aria-label="Close assignee profile" disabled={profileBusy} onClick={()=>setProfile(null)}><FiX/></button></div>
  <form onSubmit={submitAgent}>
   <Field label="Name"><input required minLength={2} maxLength={120} value={profile.name} onChange={e=>setProfile({...profile,name:e.target.value})}/></Field>
   <Field label={profile.key ? "Position (optional)" : "Position"}><input required={!profile.key} maxLength={120} value={profile.position} onChange={e=>setProfile({...profile,position:e.target.value})}/></Field>
   {profile.key && profile.position && <button type="button" disabled={profileBusy} onClick={()=>setProfile({...profile,position:''})}>Clear position</button>}
   <Field label="Email address"><input type="email" required={!profile.key || Boolean(people.find(agent => agent.key === profile.key)?.email)} maxLength={180} value={profile.email} onChange={e=>setProfile({...profile,email:e.target.value})}/></Field>
   <Field label="Phone number (optional)"><input type="tel" maxLength={40} value={profile.phone} onChange={e=>setProfile({...profile,phone:e.target.value})}/></Field>
   {notice&&<p role="status">{notice}</p>}
   <button className="primary" disabled={profileBusy}>{savingAgent?'Saving…':'Save assignee'}</button>
   {profile.key && <button type="button" disabled={profileBusy} onClick={removeProfile}>{deletingAgent ? 'Deleting…' : 'Delete assignee'}</button>}
  </form>
 </section></div>}
 {reportOpen&&<div className="sc-overlay"><section className="sc-modal" role="dialog" aria-modal="true" aria-labelledby="report-title"><div className="sc-heading"><h2 id="report-title">Download support report</h2><button aria-label="Close report" disabled={exporting} onClick={()=>setReportOpen(false)}><FiX/></button></div><p>Download all support tickets and public conversations for one location. Internal notes are excluded.</p><Field label="Report location"><select value={reportLocation} onChange={e=>setReportLocation(e.target.value)}><option value="">Choose a location</option>{(locations.data?.data||[]).map(p=><option key={p.locationId} value={p.locationId}>{p.legalBusinessName}</option>)}</select></Field>{locations.isError&&<p role="alert">Locations could not be loaded. Close and refresh.</p>}{notice&&<p role="status">{notice}</p>}<button className="primary" disabled={!reportLocation||exporting} onClick={pdf}><FiDownload/>{exporting?'Preparing PDF…':'Download PDF'}</button></section></div>}
 </div>
}
