import AiSelect from "../AiSelect";
import { useConfirmAction } from "../useConfirmAction";
import { useState } from "react";

const kinds = ["policy", "faq", "safety", "waiver", "accessibility", "other"];
export default function Documents({ state, run, dirty, onDirty }) {
  const ask = useConfirmAction();
  const [docs, setDocs] = useState(state.documents);
  const [active, select] = useState(docs[0]?.id);
  const [search, filter] = useState("");
  const [question, setQuestion] = useState("");
  const [result, setResult] = useState(null);
  const [mode, setMode] = useState("text");
  const [url, setUrl] = useState("");
  const [error, setError] = useState("");
  const [reading, setReading] = useState(false);
  async function preview() {
    setResult(null);
    const data = await run("/preview", { query: question.trim(), version: state.publishedVersion }, { preview: true });
    if (data) setResult(data);
  }
  const matches = docs.filter(d => (d.title+" "+d.kind+" "+d.content).toLowerCase().includes(search.trim().toLowerCase()));
  const doc = docs.find(d => d.id === active);
  function update(items) { setDocs(items); onDirty(true); }
  function edit(values) { update(docs.map(d => d.id === active ? { ...d, ...values } : d)); }
  function add(values = {}) {
    const id = "guidance_" + crypto.randomUUID();
    update([...docs, { id, title: "", content: "", sourceUrl: "", kind: "faq", ...values }]);
    select(id);
    filter("");
    setUrl("");
    setError("");
  }
  async function importSource(file) {
    setError("");
    if (mode === "map") {
      if (!/^https:\/\/(?:(?:www\.)?google\.com\/maps\/|maps\.google\.com\/|maps\.app\.goo\.gl\/|maps\.apple\.com\/)\S+$/i.test(url.trim()))
        return setError("Use a Google Maps or Apple Maps HTTPS link for this location.");
      return add({ title: "Directions", kind: "other", sourceUrl: url.trim(),
        content: "Open the map for directions to this location." });
    }
    if (file && file.size > 3000000) return setError("Choose a PDF up to 3 MB.");
    setReading(true);
    try {
      let body = { kind: "web", url: url.trim() };
      if (file) {
        const data = await new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result);
          reader.onerror = reject;
          reader.readAsDataURL(file);
        });
        body = { kind: "pdf", content: data.split(",")[1] };
      }
      const extracted = await run("/import", body, { preview: true });
      if (extracted) add({ content: extracted.content, sourceUrl: body.url || "",
        title: file ? file.name.replace(/\.pdf$/i, "").slice(0,160) : "" });
    } catch {
      setError("Unable to read this source.");
    } finally { setReading(false); }
  }
  async function remove() {
    if (!await ask("Remove this document from the draft?", "Remove document", "Cancel")) return;
    const items = docs.filter(d => d.id !== active);
    update(items);
    select(items[0]?.id);
  }
  function save() {
    const documents = docs.map(({ id, title, kind, content, sourceUrl }) => ({ id, title, kind, content, sourceUrl }));
    return run("", { documents, expectedDraftVersion: state.draftVersion }, { method: "PUT", message: "Draft saved. Live answers are unchanged." });
  }
  const invalid = docs.some(d => !d.title.trim() || d.content.trim().length < 20 || d.content.length > 10000);
  return <div className="knowledge-stack">
    <div className="ai-title"><div><strong>{docs.length} of 30 documents · {state.publishedCount} published</strong>
      <small>{dirty ? "Unsaved edits" : state.hasUnpublishedChanges ? "Draft ready for review" : "No unpublished changes"}</small></div>
      </div>
    <fieldset disabled={reading || docs.length >= 30} className="knowledge-stack">
      <nav className="kb-sources" aria-label="Add location knowledge">
        {Object.entries({text:"Text",web:"Website",map:"Map link",pdf:"PDF"}).map(([key,label]) =>
          <button type="button" key={key} aria-pressed={mode === key} onClick={()=>{setMode(key);setError("");setUrl("");}}>{label}</button>)}
      </nav>
      {mode === "text" ? <div><button type="button" onClick={()=>add()}>Add document</button></div>
        : mode === "pdf" ? <label>Upload PDF · up to 3 MB<input type="file" accept="application/pdf,.pdf"
            onChange={e=>{const file=e.target.files[0];e.target.value="";if(file) importSource(file);}}/></label>
        : <div className="knowledge-actions">
          <label style={{flex:1}}>{mode==="web" ? "Public page URL" : "Google Maps or Apple Maps URL"}
            <input type="url" maxLength={1500} value={url} onChange={e=>setUrl(e.target.value)} placeholder="https://"/></label>
          <button type="button" disabled={!url.trim()} onClick={()=>importSource()}>{mode==="web" ? "Import text" : "Add map"}</button>
        </div>}
      <small>Review each draft before publishing. Website and PDF imports are snapshots. Use one map per location.</small>
      {error && <p role="alert">{error}</p>}
    </fieldset>
    {docs.length ? <div className="knowledge-grid">
      <aside><input type="search" aria-label="Search documents" placeholder="Search documents" value={search} onChange={e => filter(e.target.value)}/>
        {!matches.length && <p className="kb-empty">No documents match your search.</p>}
        {matches.map(d =>
          <button key={d.id} aria-pressed={active === d.id} onClick={() => select(d.id)}>{d.title || "Untitled document"}<small>{d.kind} · {!dirty && !state.hasUnpublishedChanges && d.status === "draft" ? "matches published content" : d.status || "new"}</small></button>)}</aside>
      {doc && <div className="knowledge-stack">
        <div className="ai-columns">
          <label>Title<input maxLength={160} value={doc.title} onChange={e => edit({ title: e.target.value })}/></label>
          <label>Type<AiSelect aria-label="Type" value={doc.kind} onChange={e => edit({ kind: e.target.value })}>{kinds.map(k => <option key={k}>{k}</option>)}</AiSelect></label>
        </div>
        <label>Public guidance<textarea rows={9} maxLength={10000} value={doc.content} onChange={e => edit({ content: e.target.value })}/><small>{doc.content.length} / 10,000 characters · Minimum 20</small></label>
        <label>Source URL (optional)<input type="url" value={doc.sourceUrl || ""} onChange={e => edit({ sourceUrl: e.target.value })}/></label>
        <div><button onClick={remove}>Remove from draft</button></div>
      </div>}
    </div> : <p>Add the policies, FAQs and safety guidance guests should receive. Only publish information suitable for the public.</p>}
    {invalid && <small>Each document needs a title and at least 20 characters of guidance.</small>}
    <div className="knowledge-actions kb-footer"><button className={dirty ? "primary" : ""} disabled={!dirty || invalid} onClick={save}>Save draft</button>
      <button className={dirty ? "" : "primary"} disabled={dirty || !state.hasUnpublishedChanges} onClick={() => run("/publish", { expectedDraftVersion: state.draftVersion }, { confirm: "Publish the saved set of " + docs.length + " documents, including removals" })}>Publish saved documents</button></div>
    {state.publishedAt && <small>Last published {new Date(state.publishedAt).toLocaleString()} · {state.publishedVersion?.slice(7,19)}</small>}
    {state.publishedCount > 0 && <section className="knowledge-stack kb-preview">
      <strong>Test published documents</strong>
      <p>Search the published version only. This may use embedding tokens. Draft edits stay private.</p>
      <label>Test question<input maxLength={500} value={question} onChange={e => { setQuestion(e.target.value); setResult(null); }}/></label>
      <div><button disabled={!question.trim() || dirty} onClick={preview}>Search published guidance</button></div>
      {result && <div role="status">
        <p>{result.count} indexed {result.count === 1 ? "passage" : "passages"} · {result.hits.length} {result.hits.length === 1 ? "match" : "matches"}</p>
        {!result.hits.length && <p>No published guidance matched this question.</p>}
        {result.hits.map(hit => <details key={hit.id}><summary>{hit.title}</summary><p>{hit.content}</p></details>)}
      </div>}
    </section>}
  </div>;
}
