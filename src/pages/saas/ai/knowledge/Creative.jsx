import ReferenceLibrary from "./ReferenceLibrary";
import AiSelect from "../AiSelect";
import { useState } from "react";

import { useCreativeQuery, useSaveCreativeMutation } from "./knowledgeApi";



const categories = {session:"Session passes",party:"Party bundles",membership:"Memberships",gift:"Gift cards",addon:"Add-ons",voucher:"Voucher packs",stock:"Inventory"};
const names = {"gpt-image-2":"GPT Image 2","gpt-image-2.5-sunburst":"Sunburst"};
const fields = [

  ["image", "Image guidelines", "Use a clear central subject and a clean background."],

  ["imageSample", "Example design brief", "Birthday party with teal balloons and warm light"],

  ["text", "Formatting guidelines", "Group inclusions as bullets. Emphasize arrival reminders."],

  ["textSample", "Example layout", "Short heading, welcome paragraph, then three steps."]

];



export default function Creative({ scope, busy, onDirty, onBusy }) {

  const query = useCreativeQuery(scope, {refetchOnMountOrArgChange:true});

  const [save] = useSaveCreativeMutation();

  const [draft, setDraft] = useState(null);

  const [message, notify] = useState("");

  function change(next) {

    setDraft(next);

    onDirty(Boolean(next));

    notify("");

  }

  async function submit() {

    onBusy(true);

    try {

      await save({...scope, body:draft}).unwrap();

      change(null);

      await query.refetch();

      notify("Guidelines saved.");

    } catch { notify("Could not save. Review your changes and try again."); }

    finally { onBusy(false); }

  }

  if (query.isError) return <button onClick={query.refetch}>Retry loading guidelines</button>;

  if (!query.currentData) return <p>Loading guidelines…</p>;

  return <section className="ai-box space-y-4 text-sm">

    <h3>Product images and text formatting</h3>

    <p>Set defaults for all locations or customize individual fields for {scope.name}. Clear a local field to restore its default.</p>

    <div className="ac-grid kb-scopes">

      {["global","location"].map(level => {

        const editing = draft?.scope === level;

        const values = editing ? draft.values : query.currentData[level];

        return <section key={level} className="space-y-3 rounded-xl border p-4">

          <h4 className="font-semibold">{level === "global" ? "Global defaults · all locations" : "Location #" + scope.locationId}</h4>

          <div>
            <strong>Image model</strong>
            <AiSelect aria-label={level + " image model"} value={values.model || "inherit"} disabled={!editing || busy}
              onChange={({target}) => change({...draft, values:{...values, model:target.value === "inherit" ? "" : target.value}})}>
              <option value="inherit">{level === "global" ? "Platform default" : query.currentData.global.model || "Use global default"}</option>
              <option value="gpt-image-2">GPT Image 2</option>
              <option value="gpt-image-2.5-sunburst">GPT Image 2.5 Sunburst</option>
            </AiSelect>
          </div>
          <details className="rounded-lg border p-3">
            <summary className="cursor-pointer font-semibold">Models by product ({Object.keys(values.models || {}).length}/7)</summary>
            <p className="my-2">A product selection takes priority over this section's default.</p>
            {Object.entries(categories).map(([type,label])=><div key={type} className="my-2">
              <span>{label}</span>
              <AiSelect aria-label={level+" "+label} disabled={!editing || busy} value={values.models?.[type] || "inherit"}
                onChange={({target})=>{
                  const models = {...values.models};
                  if (target.value === "inherit") delete models[type];
                  else models[type] = target.value;
                  change({...draft, values:{...values,models}});
                }} options={[{value:"inherit",label:"Use default"}, ...Object.entries(names).map(([value,label])=>({value,label}))]}/>
            </div>)}
            {editing && <button type="button" className="a-btn a-btn--ghost" disabled={busy}
              onClick={()=>change({...draft,values:{...values,models:Object.fromEntries(Object.keys(categories).map(type=>[type,
                ["gift","membership","voucher"].includes(type)?"gpt-image-2.5-sunburst":"gpt-image-2"]))}})}>Apply suggested models</button>}
            {editing && <button type="button" className="a-btn a-btn--ghost" disabled={busy || !Object.keys(values.models || {}).length}
              onClick={()=>change({...draft,values:{...values,models:{}}})}>Clear product overrides</button>}
          </details>
          <p>Describe what must stay accurate and what can change. A manual photo replaces the automatic match.</p>
          {editing && <button type="button" className="a-btn a-btn--ghost" disabled={busy || !!values.image}
            onClick={() => change({...draft, values:{...values, image:"Preserve the real product, equipment and layout. Improve lighting and framing only. Do not add attractions, guests or promotional claims."}})}>Use sample image rules</button>}
          {fields.map(([key,label,sample]) => <label className="block" key={key}>{label}

            <textarea className="mt-1 block w-full rounded-lg border p-2" rows={3} placeholder={level === "location" && query.currentData.global[key] ? "Inherited: " + query.currentData.global[key] : editing ? sample : level === "global" ? "Built-in defaults" : "Inherited"}

              maxLength={800} value={values[key] || ""} disabled={!editing || busy}

              onChange={e => change({...draft, values:{...values,[key]:e.target.value}})} />

          </label>)}

          {editing ? <div className="flex gap-2">

            <button className="a-btn" disabled={busy} onClick={submit}>{level === "global" ? "Save for all locations" : "Save location"}</button>

            <button className="a-btn a-btn--ghost" disabled={busy} onClick={()=>change(null)}>Cancel</button>

          </div> : <button className="a-btn a-btn--ghost" disabled={busy || !!draft} onClick={()=>change({scope:level,values:{models:values.models || {},model:values.model || "", ...Object.fromEntries(fields.map(([key])=>[key,values[key] || ""]))}})}>Edit {level} guidelines</button>}

        </section>;

      })}

    </div>

    <section className="kb-routing">
      <h4>Active image models for {scope.name}</h4>
      <p>Location product, then location default, global product, global default and finally the platform model. Variations follow their product type.</p>
      <div className="grid grid-cols-3 gap-2 py-2"><strong>Product</strong><strong>Model</strong><strong>Source</strong></div>
      {Object.entries(query.currentData.routes || {}).map(([type,route])=>
        <div key={type} className="grid grid-cols-3 gap-2 border-b py-2">
          <strong>{categories[type]}</strong><span>{names[route.model] || "Platform default"}</span><span>{route.model ? route.source : "FastAPI"}</span>
        </div>)}
    </section>
    <ReferenceLibrary scope={scope} items={query.currentData.references || []} disabled={busy || !!draft} reload={query.refetch} onBusy={onBusy}/>
    <p role="status">{message}</p>

  </section>;

}

