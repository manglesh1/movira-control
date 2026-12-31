import AiSelect from "../AiSelect";
import { useState } from "react";
import { buildGuidedQuestionEditor } from "./questionEditor";

export default function Questions({ state, run, onDirty }) {
  const [editor, setEditor] = useState(null);
  const [preview, show] = useState(null);
  const [search, filter] = useState("");
  const [status, setStatus] = useState("");
  const [topic, setTopic] = useState("");
  const rows = state.questions;
  function open(item, duplicate = false) {
    setEditor(buildGuidedQuestionEditor(item, { duplicate }));
    onDirty(true);
    show(null);
  }
  function edit(values) { setEditor({ ...editor, ...values }); show(null); }
  function payload() {
    const { label, canonicalQuestion, topic, answer, priority, enabled, phrasesText, actionLabel, actionUrl, nextQuestionIds } = editor;
    return { label, canonicalQuestion, topic, answer, priority: Number(priority), enabled, actionLabel, actionUrl, nextQuestionIds,
      phrases: phrasesText.split("\n").map(s => s.trim()).filter(Boolean) };
  }
  function move(index, delta) {
    const questionIds = rows.map(q => q.publicId);
    const to = index + delta;
    [questionIds[index], questionIds[to]] = [questionIds[to], questionIds[index]];
    run("/reorder", { questionIds }, { message: "Draft order saved." });
  }
  function field(name, title, limit, lines) {
    const Tag = lines ? "textarea" : "input";
    return <label>{title}<Tag maxLength={limit} rows={lines} value={editor[name]} onChange={e => edit({ [name]: e.target.value })}/></label>;
  }
  if (editor) return <div className="knowledge-stack">
    <h3>{editor.publicId ? "Edit guided question" : "New guided question"}</h3>
    <div className="ai-columns">{field("label","Button label",100)}{field("topic","Topic",60)}</div>
    {field("canonicalQuestion","Guest question",240)}
    {field("answer","Answer",2000,5)}
    {field("phrasesText","Alternative phrases · one per line, up to 10",2410,3)}
    <div className="ai-columns">{field("actionLabel","Link label (optional)",80)}{field("actionUrl","Link URL (optional)",2000)}</div>
    <div className="ai-columns"><label>Priority<input type="number" min="0" max="1000" value={editor.priority} onChange={e => edit({ priority:e.target.value })}/></label>
      <label><input type="checkbox" checked={editor.enabled} onChange={e => edit({ enabled:e.target.checked })}/> Enabled for publication</label></div>
    <strong>Follow-up choices</strong>
    {[0,1,2].map(n => <AiSelect aria-label={"Follow-up " + (n+1)} key={n} value={editor.nextQuestionIds[n] || ""} disabled={n > editor.nextQuestionIds.length}
      onChange={e => { const ids = [...editor.nextQuestionIds]; if (e.target.value) ids[n]=e.target.value; else ids.splice(n,1); edit({ nextQuestionIds:ids }); }}>
      <option value="">No follow-up</option>
      {rows.filter(q => q.publicId !== editor.publicId).map(q => <option key={q.publicId} value={q.publicId}
        disabled={editor.nextQuestionIds.includes(q.publicId) && editor.nextQuestionIds[n] !== q.publicId}>{q.label}</option>)}
    </AiSelect>)}
    {preview && <div className="knowledge-note"><strong>{preview.canonicalQuestion}</strong><p>{preview.answer}</p>
      {preview.choices?.map(c => <small key={c.questionId}>{rows.find(r => r.publicId === c.questionId)?.label}</small>)}
      {preview.actionUrl && <small>{preview.actionLabel} · {preview.actionUrl}</small>}</div>}
    <div className="knowledge-actions">
      <button onClick={() => { setEditor(null); onDirty(false); }}>Cancel</button>
      <button onClick={async () => show(await run("/preview",payload(),{preview:true}))}>Preview</button>
      <button className="primary" onClick={() => run(editor.publicId ? "/"+encodeURIComponent(editor.publicId) : "",payload(),
        {method: editor.publicId ? "PUT" : "POST",message:"Guided question saved to draft."})}>Save question</button>
    </div>
  </div>;
  const filtered = rows.filter(q => (!status || q.status === status) && (!topic || q.topic === topic) &&
    [q.label,q.canonicalQuestion,q.answer].join(" ").toLowerCase().includes(search.toLowerCase()));
  return <div className="knowledge-stack">
    <div className="ai-title"><strong>{rows.length} of 50 questions · {state.publishedCount} published</strong>
      <div className="knowledge-actions">
        {!rows.length && <button onClick={() => run("/starter",{}, {confirm:"Add starter questions as drafts"})}>Add starter questions</button>}
        <button disabled={rows.length>=50} onClick={() => open(null)}>New question</button>
      </div></div>
    <p>Use these for repeat questions. Live prices, hours, booking links and availability come from the catalog.</p>
    <div className="knowledge-filter ac-grid ac-grid-three">
      <input type="search" aria-label="Search questions" placeholder="Search questions" value={search} onChange={e=>filter(e.target.value)}/>
      <AiSelect aria-label="Topic" value={topic} onChange={e=>setTopic(e.target.value)}><option value="">All topics</option>{[...new Set(rows.map(q=>q.topic))].map(t=><option key={t}>{t}</option>)}</AiSelect>
      <AiSelect aria-label="Status" value={status} onChange={e=>setStatus(e.target.value)}><option value="">All statuses</option>{[...new Set(rows.map(q=>q.status))].map(t=><option key={t}>{t}</option>)}</AiSelect>
    </div>
    {!filtered.length && <p className="kb-empty">{rows.length ? "No questions match these filters." : "Add a guided question to give guests a quick way to start a conversation."}</p>}
    {filtered.map(q => { const i=rows.indexOf(q); return <div className="ai-title knowledge-item" key={q.publicId}>
      <div><strong>{q.label}</strong><p>{q.canonicalQuestion}</p><small>{q.topic} · {q.status} · {q.enabled ? "Enabled" : "Disabled"}</small></div>
      <div className="knowledge-actions">
        <button aria-label={"Move up "+q.label} disabled={!i || filtered.length!==rows.length} onClick={()=>move(i,-1)}>↑</button>
        <button aria-label={"Move down "+q.label} disabled={i===rows.length-1 || filtered.length!==rows.length} onClick={()=>move(i,1)}>↓</button>
        <button onClick={()=>open(q)}>Edit</button><button disabled={rows.length>=50} onClick={()=>open(q,true)}>Duplicate</button>
        <button onClick={()=>run("/"+encodeURIComponent(q.publicId),undefined,{method:"DELETE",confirm:"Remove “"+q.label+"” from the draft"})}>Remove</button>
      </div></div>; })}
    <div className="knowledge-actions kb-footer"><button className="primary" disabled={!state.hasUnpublishedChanges}
      onClick={()=>run("/publish",{},{confirm:"Publish all enabled guided questions and removals",message:"Guided questions published."})}>Publish questions</button>
      {state.publishedAt && <small>Last published {new Date(state.publishedAt).toLocaleString()}</small>}</div>
  </div>;
}
