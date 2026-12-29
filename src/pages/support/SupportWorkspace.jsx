import {createElement,useEffect,useRef,useState} from 'react';
import {useSearchParams} from 'react-router-dom';
import {FiSettings,FiInbox,FiBell,FiGrid,FiX,FiPaperclip,FiArrowRight,FiDownload,FiUsers} from 'react-icons/fi';
import {useSetTicketOriginalMutation,useSupportDeadlinePolicyQuery,useSaveSupportDeadlinePolicyMutation,useSupportAgentsQuery,useSaveSupportAgentMutation,useDeleteSupportAgentMutation,useSupportLocationsQuery,useSupportReportMutation,useControlTicketsQuery,useControlTicketQuery,useLazyControlTicketQuery,useChangeControlTicketMutation,useReplyControlTicketMutation,useControlNotificationsQuery,useReadControlNotificationMutation,useControlAttachmentMutation} from '../../features/support/supportApi';
import { Select } from '../../paymentConsole/components/ui';
import { REPLY_TIMEOUT_MS, REPLY_TIMEOUT_MESSAGE, withTimeout } from '../../features/support/replyTimeout';
import './support.css';
const reviewStatuses = {qa_recheck:'Internal QA on Test',qa_verified:'QA verified · awaiting production',ready_to_recheck:'Ready to recheck'};
const statuses={...reviewStatuses,open:'Open',in_progress:'In progress',waiting_staff:'Awaiting support',waiting_customer:'Waiting for customer',under_review:'Under review',planned:'Planned',resolved:'Resolved',reopened:'Reopened',re_resolved:'Re-resolved',closed:'Closed',not_planned:'Not planned'};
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
function ReplyForm({id, onNotice}) {
 const [reply,{isLoading:sending}] = useReplyControlTicketMutation();
 const activeReply = useRef(null);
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
  if (activeReply.current) return;
  // Resolving is its own status step (Status dropdown → Resolved), not a side effect of sending.
  const body = new FormData();
  body.append('message',message);
  body.append('internalNote',String(internal));
  files.forEach(file=>body.append('files',file));
  const request = reply({id,body});
  activeReply.current = request;
  try {
   await withTimeout(request.unwrap(), REPLY_TIMEOUT_MS, REPLY_TIMEOUT_MESSAGE, () => request.abort());
   setMessage('');
   setFiles([]);
   setFailure('');
   onNotice(internal?'Internal note saved.':'Reply sent to the client.');
  } catch(cause) { setFailure(cause?.code === 'REPLY_TIMEOUT' ? cause.message : error(cause)); }
  finally { if (activeReply.current === request) activeReply.current = null; }
 }
 return <form onSubmit={submitReply}><Field label={internal?'Internal note':'Public reply'}><textarea disabled={sending} rows="4" maxLength="4000" value={message} onChange={e=>setMessage(e.target.value)} placeholder={internal?'Only your support team can see this note.':'This reply will be visible to the client in Movira.'}/></Field><Field label="Add screenshots or files"><input type="file" multiple disabled={sending} accept="image/png,image/jpeg,image/webp,application/pdf" onChange={pickFiles}/></Field>
  <small>Choose up to 5 files together or add more in another selection. 5 MB each, 10 MB total.</small>
  {files.map((file,index)=><div className="sc-evidence" key={index}><span>{file.name}</span><button type="button" disabled={sending} onClick={()=>setFiles(files.filter((_,i)=>i!==index))}>Remove</button></div>)}
  {failure && <p role="alert">{failure}</p>}
  <label className="sc-check"><input type="checkbox" disabled={sending} checked={internal} onChange={e=>setInternal(e.target.checked)}/> Internal note (not visible to client)</label><button className="primary" disabled={sending||!message.trim()}>{sending?'Sending…':internal?'Save internal note':'Send'}</button></form>;
}
function DeadlineSettings({onNotice}) {
 const settings = useSupportDeadlinePolicyQuery();
 const [save, {isLoading}] = useSaveSupportDeadlinePolicyMutation();
 const [draft, setDraft] = useState(null);
 const value = draft || settings.data?.data;
 if (settings.isError) return <Empty>Deadline settings unavailable. <button onClick={settings.refetch}>Retry</button></Empty>;
 if (!value) return <Empty>Loading deadline settings…</Empty>;
 async function submit(event) {
  event.preventDefault();
  try {
   const result = await save(value).unwrap();
   setDraft(result.data);
   onNotice('Deadline settings saved.');
  } catch (cause) { onNotice(error(cause)); }
 }
 return <form className="sc-card sc-policy" onSubmit={submit}>
  <h2>Ticket deadlines</h2><p>New tickets are due this many hours after creation. You can adjust the due time on any ticket.</p>
  <fieldset disabled={isLoading}><legend>Hours by priority</legend><div className="sc-policy-hours">{priorities.map(priority =>
   <Field key={priority} label={priority}><input type="number" min="1" max="8760" required value={value.hours[priority]} onChange={e=>setDraft({...value,hours:{...value.hours,[priority]:e.target.value === '' ? '' : Number(e.target.value)}})}/></Field>
  )}</div><label className="sc-check"><input type="checkbox" checked={value.emailEnabled} onChange={e=>setDraft({...value,emailEnabled:e.target.checked})}/>Email the assignee a due reminder</label>
  <Field label="Minutes before due"><input type="number" min="0" max="10080" required value={value.leadMinutes} onChange={e=>setDraft({...value,leadMinutes:e.target.value === '' ? '' : Number(e.target.value)})}/></Field>
  <small>Uses the email on the assignee profile. Enter 0 to remind at the due time.</small></fieldset>
  <button className="primary" disabled={isLoading}>{isLoading?'Saving…':'Save settings'}</button>
 </form>;
}

function DuplicateLinks({ticket,onOpen}) {
 const [number,setNumber] = useState('');
 const [message,setMessage] = useState('');
 const [save,{isLoading}] = useSetTicketOriginalMutation();
 const {original,duplicates=[]} = ticket.links || {};
 async function update(value) {
  try {
   await save({id:ticket.supportTicketId,original:value}).unwrap();
   setNumber(''); setMessage(value ? 'Link saved.' : 'Link removed.');
  } catch (cause) { setMessage(error(cause)); }
 }
 return <section className="sc-links"><h3>Linked tickets <small>Internal</small></h3>
  {original && <div>Duplicate of <button onClick={()=>onOpen(original.id)}>{original.number}</button> <button disabled={isLoading} onClick={()=>update(null)}>Unlink</button></div>}
  {duplicates.length > 0 ? <ul aria-label="Duplicates">{duplicates.map(row=><li key={row.id}><button onClick={()=>onOpen(row.id)}>{row.number} · {row.subject}</button></li>)}</ul> :
  !original && <form onSubmit={event=>{event.preventDefault();update(number.trim());}}>
   <Field label="Duplicate of"><input placeholder="Original ticket number" required maxLength={40} value={number} onChange={e=>setNumber(e.target.value)}/></Field>
   <button disabled={isLoading || !number.trim()}>Link</button></form>}
  {message && <small role="status">{message}</small>}
 </section>;
}

function DueEditor({dueAt, disabled, onChange}) {
 const localDate = dueAt ? new Date(dueAt) : null;
 const initial = localDate ? new Date(localDate.getTime() - localDate.getTimezoneOffset()*60000).toISOString().slice(0,16) : '';
 const [value,setValue] = useState(initial);
 return <form className="sc-due-form" onSubmit={event=>{event.preventDefault();onChange(value ? new Date(value).toISOString() : null);}}>
  <Field label="Due time (local)"><input type="datetime-local" disabled={disabled} value={value} onChange={event=>setValue(event.target.value)}/></Field>
  {value!==initial && <button disabled={disabled}>Save due time</button>}
 </form>;
}

const initialFilters = {search:'', type:'all', status:'all', priority:'all', assignee:'all', due:'all', locationId:'', page:1};

function TicketTable({tickets, selectedId, onOpen}) {
 return <div className="sc-queue"><table aria-label="Support tickets">
  <thead><tr><th>Ticket</th><th>Summary</th><th>Status</th><th>Priority</th><th>Assignee</th><th>Due</th><th>Updated</th></tr></thead>
  <tbody>{tickets.map(item => <tr key={item.supportTicketId} data-selected={String(item.supportTicketId) === selectedId}>
   <td>{item.ticketNumber}</td>
   <td><button className="sc-subject" onClick={() => onOpen(item.supportTicketId)}>{item.subject}</button>
    <small>{item.park?.legalBusinessName || `Park ${item.locationId}`} · {label(item.metadata?.type)}</small></td>
   <td><span className="sc-badge" data-status={item.status}>{statuses[item.status] || label(item.status)}</span></td>
   <td className="sc-priority">{item.priority}</td><td>{item.assignee?.name || 'Unassigned'}</td><td className="sc-due">{item.metadata?.dueAt && !['closed','resolved','not_planned','waiting_customer','ready_to_recheck'].includes(item.status) && Date.parse(item.metadata.dueAt)<Date.now() && <small>Overdue</small>}{date(item.metadata?.dueAt)}</td><td>{date(item.lastMessageAt)}</td>
  </tr>)}</tbody>
 </table></div>;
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
 const view=['tickets','notifications','assignees','settings'].includes(requestedView)?requestedView:'overview',id=params.get('ticket');
 const [filters,setFilters]=useState(initialFilters);
 const [moreFilters,setMoreFilters]=useState(false);
 const extraCount = [filters.type !== 'all', filters.priority !== 'all', Boolean(filters.locationId)].filter(Boolean).length;
 const list=useControlTicketsQuery(view==='overview'?{}:filters,{pollingInterval:15000});
 const detail=useControlTicketQuery(id,{skip:!id,pollingInterval:15000});
 const notifications=useControlNotificationsQuery(undefined,{pollingInterval:15000});
 const [change,{isLoading:changing}]=useChangeControlTicketMutation();const [loadTicket]=useLazyControlTicketQuery();const [read]=useReadControlNotificationMutation();
 const [notice,setNotice]=useState('');
 const tickets=list.currentData?.data||[],t=detail.currentData?.data,summary=list.currentData?.summary||{},notes=(notifications.data?.data||[]).filter(note=>!note.read);
 const go=(v,ticket)=>{setParams({...{view:v},...(ticket?{ticket:String(ticket)}:{})});setNotice('')};
 const filter=(key,value)=>setFilters(f=>({...f,[key]:value,page:1}));
 function openQueue(values = {}, ticket) {
  setFilters({...initialFilters, ...values});
  go('tickets', ticket);
 }
 async function pdf(){try{const {url}=await exportReport(reportLocation).unwrap();const a=document.createElement('a');a.href=url;a.download=`movira-support-location-${reportLocation}.pdf`;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);setReportOpen(false);setNotice('Location report downloaded. Internal notes are excluded.')}catch(e){setNotice(error(e))}}
 async function edit(body){try{await change({id,version:t.updatedAt,...body}).unwrap();setNotice('Ticket updated.')}catch(e){setNotice(error(e));detail.refetch()}}
 async function openNotification(note) {
  try {
   await loadTicket(String(note.ticketId)).unwrap();
   go('tickets',note.ticketId);
   await read(note.id).unwrap();
  } catch(cause) { setNotice(error(cause)); }
 }

 return <div className="sc-page"><header className="sc-header"><div><h1>Support</h1></div><button onClick={()=>{list.refetch();notifications.refetch();agents.refetch();if(id)detail.refetch()}}>Refresh</button></header>
 <nav className="sc-tabs" aria-label="Support pages">{[['overview','Overview',FiGrid],['tickets','Tickets',FiInbox],['notifications','Notifications',FiBell],['assignees','Assignees',FiUsers],['settings','Settings',FiSettings]].map(([key,name,Icon])=><button key={key} aria-current={view===key?'page':undefined} className={view===key?'active':''} onClick={()=>go(key)}>{createElement(Icon)}{name}{key==='notifications'&&notes.length>0&&<b>{notes.length}</b>}</button>)}<button onClick={()=>{setReportLocation(filters.locationId||'');setReportOpen(true)}}><FiDownload/> Download PDF</button></nav>
 {notice&&<div role="status" className="sc-notice">{notice}<button aria-label="Dismiss notification" onClick={()=>setNotice('')}><FiX/></button></div>}
 {view==='overview' && <>
  <h2>Needs attention</h2>
  <div className="sc-stats">{[
   ['Awaiting support',summary.awaitingSupport,{status:'waiting_staff'}],
   ['Overdue',summary.overdue,{due:'overdue'}],
   ['Unassigned',summary.unassigned,{assignee:'unassigned'}],
   ['All tickets',summary.total,{}],
  ].map(([name,count,values]) => <button key={name} onClick={() => openQueue(values)}><span>{name}</span><strong>{count ?? '—'}</strong></button>)}</div>
  <section className="sc-card"><div className="sc-heading"><h2>Recent tickets</h2><button onClick={() => openQueue()}>View all <FiArrowRight/></button></div>
   {list.isError ? <Empty>Tickets could not be loaded. Use Refresh to try again.</Empty> : !tickets.length ? <Empty>{list.isFetching?'Loading tickets…':'No tickets yet.'}</Empty> :
    <TicketTable tickets={tickets.slice(0,5)} onOpen={ticket => openQueue({},ticket)}/>}
  </section></>}
 {view==='tickets'&&<>
 <div className="sc-queue-heading"><h2>Tickets</h2><div className="sc-presets" aria-label="Ticket queues">{[
  ['All tickets',{}], ['Overdue',{due:'overdue'}], ['Unassigned',{assignee:'unassigned'}], ['Awaiting support',{status:'waiting_staff'}]
 ].map(([name,values]) => <button key={name} aria-pressed={Object.entries({...initialFilters,...values}).every(([key,value]) => key==='page' || filters[key]===value)} onClick={() => openQueue(values)}>{name}</button>)}</div></div>
 <div className="sc-filters">
  <input aria-label="Search tickets" placeholder="Search tickets…" value={filters.search} onChange={e=>filter('search',e.target.value)}/>
  <Select aria-label="Status" searchPlaceholder="Find a status…" value={filters.status} onChange={e=>filter('status',e.target.value)}>
   <option value="all">All statuses</option>{Object.entries(statuses).map(([k,v])=><option key={k} value={k}>{v}</option>)}
  </Select>
  <Select aria-label="Assignee" searchPlaceholder="Find an assignee…" value={filters.assignee} onChange={e=>filter('assignee',e.target.value)}>
   <option value="all">All assignees</option><option value="unassigned">Unassigned</option>{people.filter(p=>p.active!==false).map(p=><option key={p.key} value={p.key}>{p.name}</option>)}
  </Select>
 {moreFilters && <div id="sc-extra-filters" className="sc-inline-filters">
  <Select aria-label="Task type" value={filters.type} onChange={e=>filter('type',e.target.value)}><option value="all">All task types</option><option value="issue">Issue</option><option value="enhancement">Enhancement</option></Select>
  <Select aria-label="Priority" value={filters.priority} onChange={e=>filter('priority',e.target.value)}><option value="all">All priorities</option>{priorities.map(k=><option key={k} value={k}>{k}</option>)}</Select>
  <Select aria-label="Location" searchPlaceholder="Find a location…" value={filters.locationId} onChange={e=>filter('locationId',e.target.value)}><option value="">All locations</option>{(locations.data?.data||[]).map(p=><option key={p.locationId} value={p.locationId}>{p.legalBusinessName}</option>)}</Select>
 </div>}
  <button aria-expanded={moreFilters} aria-controls="sc-extra-filters" onClick={()=>setMoreFilters(!moreFilters)}>More filters{extraCount ? ` (${extraCount})` : ''}</button>
  {Object.keys(initialFilters).some(k=>k!=='page' && filters[k]!==initialFilters[k]) && <button className="sc-clear" onClick={()=>setFilters(initialFilters)}>Clear filters</button>}
 </div>
 <div className={id?'sc-ticket-grid':'sc-ticket-grid single'}><section className="sc-card sc-list">{list.isError ? <Empty>Could not load tickets. Please refresh.</Empty> : !tickets.length ? <Empty>{list.isFetching?'Loading…':'No tickets match these filters.'}</Empty> :
  <TicketTable tickets={tickets} selectedId={id} onOpen={ticket => go('tickets',ticket)}/>}
 {(filters.page>1 || tickets.length>0) && <div className="sc-heading"><button disabled={filters.page<=1} onClick={()=>setFilters(f=>({...f,page:f.page-1}))}>Previous</button><span>Page {filters.page} · {list.currentData?.pagination?.total ?? '—'} tickets</span><button disabled={filters.page>=(list.currentData?.pagination?.totalPages||1)} onClick={()=>setFilters(f=>({...f,page:f.page+1}))}>Next</button></div>}</section>
 {id&&<section className="sc-card sc-detail">{detail.isError?<Empty>Ticket unavailable. <button onClick={()=>go('tickets')}>Back to queue</button></Empty>:!t?<Empty>Loading ticket…</Empty>:<><div className="sc-heading"><small>{t.ticketNumber}</small><button aria-label="Close ticket" onClick={()=>go('tickets')}><FiX/></button></div><h2>{t.subject}</h2><p><span className="sc-badge">{label(t.metadata?.type)}</span> · {t.park?.legalBusinessName} · {date(t.createdAt)}</p>
 <div className="sc-issue-layout"><aside className="sc-properties"><h3>Ticket details</h3>
 <div><small>Reporter</small><strong>{t.customerName || 'Unknown'}</strong><small>{t.customerEmail}</small></div>
 <Field label="Status"><Select disabled={changing||['resolved','re_resolved','closed'].includes(t.status)} value={t.status} onChange={e=>edit({status:e.target.value})}>{Object.entries(statuses).filter(([k])=>k===t.status||(!reviewStatuses[k]&&!['closed','reopened','re_resolved'].includes(k))).filter(([k])=>t.metadata?.type==='enhancement'||!['planned','not_planned','under_review'].includes(k)).map(([k,v])=><option key={k} value={k}>{v}</option>)}</Select></Field><Field label="Assignee"><Select value={t.metadata?.assigneeKey || ''} disabled={changing || agents.isLoading} onChange={e=>edit({assigneeKey:e.target.value || null})}><option value="">Unassigned</option>{t.metadata?.assigneeKey && !people.some(p=>p.key===t.metadata.assigneeKey) && <option value={t.metadata.assigneeKey}>{t.assignee?.name || 'Previous assignee'}</option>}{people.map(p=><option key={p.key} value={p.key}>{p.name}</option>)}</Select></Field>
 <DuplicateLinks key={id} ticket={t} onOpen={ticket=>go('tickets',ticket)}/>
 <DueEditor key={id + (t.metadata?.dueAt || '')} dueAt={t.metadata?.dueAt} disabled={changing} onChange={dueAt=>edit({dueAt})}/><Field label="Priority"><Select disabled={changing} value={t.priority} onChange={e=>edit({priority:e.target.value})}>{priorities.map(k=><option key={k} value={k}>{k}</option>)}</Select></Field></aside><div className="sc-issue-body"><h3>Description</h3><p className="sc-preserve">{t.description}</p>{[['Module',t.category],['Steps / workaround',t.metadata?.steps],['Expected outcome',t.metadata?.expected],['Business impact',t.metadata?.impact],['Page URL',t.metadata?.pageUrl],['Reference',t.metadata?.reference]].filter(([k,v])=>v && !(k==='Page URL' && /^(null|undefined)$/i.test(v.trim()))).map(([k,v])=><div key={k}><h3>{k}</h3><p className="sc-preserve">{v}</p></div>)}{t.attachments?.some(f=>!f.supportMessageId) && <h3>Attachments</h3>}<div className="sc-files">{(t.attachments||[]).filter(f=>!f.supportMessageId).map(f=><Evidence key={f.attachmentId} file={f}/>)}</div></div></div><h3 className="sc-section-title">Conversation</h3>{(t.messages||[]).map(m=><article className={`sc-message ${m.internalNote?'private':''}`} key={m.supportMessageId}><strong>{m.metadata?.authorName||m.authorType}</strong><small>{date(m.createdAt)} · {m.internalNote?'Internal note — staff only':'Public reply'}</small><p className="sc-preserve">{m.message}</p>{(t.attachments||[]).filter(f=>f.supportMessageId===m.supportMessageId).map(f=><Evidence key={f.attachmentId} file={f}/>)}</article>)}<ReplyForm key={id} id={id} ticket={t} onNotice={setNotice}/><h3>Activity history</h3>{(t.metadata?.events||[]).slice().reverse().map(e=><p key={e.id} className="sc-history">{label(e.text)}<small>{e.actor} · {date(e.at)}</small></p>)}</>}</section>}</div></>}
 {view==='notifications'&&<section className="sc-card"><h2>Notifications</h2><p>Assignments, park requests, replies, and status updates.</p>{notifications.isError?<Empty>Could not load notifications. <button onClick={()=>notifications.refetch()}>Retry</button></Empty>:notifications.isLoading?<Empty>Loading notifications…</Empty>:!notes.length?<Empty>No notifications yet.</Empty>:notes.map(n=><article className={`sc-message ${!n.read?'unread':''}`} key={n.id}><div className="sc-heading"><strong>{n.text}</strong></div><small>{n.parkName} · {n.ticketNumber} · {date(n.createdAt)}</small><div className="sc-heading"><button onClick={()=>openNotification(n)}>Open ticket</button></div></article>)}</section>}

 {view==='settings'&&<DeadlineSettings onNotice={setNotice}/>}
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
 {reportOpen&&<div className="sc-overlay"><section className="sc-modal" role="dialog" aria-modal="true" aria-labelledby="report-title"><div className="sc-heading"><h2 id="report-title">Download support report</h2><button aria-label="Close report" disabled={exporting} onClick={()=>setReportOpen(false)}><FiX/></button></div><p>Download all support tickets and public conversations for one location. Internal notes are excluded.</p><Field label="Report location"><Select value={reportLocation} onChange={e=>setReportLocation(e.target.value)}><option value="">Choose a location</option>{(locations.data?.data||[]).map(p=><option key={p.locationId} value={p.locationId}>{p.legalBusinessName}</option>)}</Select></Field>{locations.isError&&<p role="alert">Locations could not be loaded. Close and refresh.</p>}{notice&&<p role="status">{notice}</p>}<button className="primary" disabled={!reportLocation||exporting} onClick={pdf}><FiDownload/>{exporting?'Preparing PDF…':'Download PDF'}</button></section></div>}
 </div>
}
