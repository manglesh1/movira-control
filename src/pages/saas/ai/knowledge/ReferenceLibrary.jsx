import { useState } from "react";
import AiSelect from "../AiSelect";
import { useSaveCreativeMutation } from "./knowledgeApi";

const types = {session:"Session pass",party:"Party bundle",gift:"Gift card",membership:"Membership",stock:"Inventory",addon:"Add-on",voucher:"Voucher pack"};

export default function ReferenceLibrary({scope, items, disabled, reload, onBusy}) {
  const [save] = useSaveCreativeMutation();
  const [type,setType] = useState("session");
  const [label,setLabel] = useState("");
  const [photo,setPhoto] = useState("");
  const [message,setMessage] = useState("");
  const [confirm,setConfirm] = useState("");
  function choose(file) {
    if (!file) return;
    setMessage("");
    setPhoto("");
    if (file.size > 2097152 || !["image/png","image/jpeg","image/webp"].includes(file.type)) {
      setMessage("Choose a JPEG, PNG or WebP up to 2 MB.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => setPhoto(reader.result);
    reader.readAsDataURL(file);
  }
  async function update(remove) {
    onBusy(true);
    try {
      await save({...scope,body:{scope:"reference",...(remove ? {remove} : {type,label,photo:photo.split(",")[1]})}}).unwrap();
      if (!remove) { setPhoto(""); setLabel(""); }
      setConfirm("");
      await reload();
      setMessage(remove ? "Reference removed." : "Reference added.");
    } catch { setMessage("Check for duplicate phrases or unsupported photos. Refresh and retry."); }
    finally { onBusy(false); }
  }
  return <section className="kb-library space-y-3 text-sm">
    <h3>Reference photos <span className="uq-pill">{items.length} / 20</span></h3>
    <p>Use approved images without identifiable guests. Matching photos are sent to OpenAI on generation. Enter a distinctive phrase found in the product name or description.</p>
    <div className="ac-grid ac-fields"><div><strong>Product type</strong>
      <AiSelect aria-label="Reference product type" value={type} disabled={disabled} onChange={e=>setType(e.target.value)}
        options={Object.entries(types).map(([value,label])=>({value,label}))}/>
      </div><label>Match phrase<input className="block w-full rounded-lg border p-2" aria-label="Match phrase" placeholder="Match phrase, e.g. Hexa Quest" maxLength={70} disabled={disabled} value={label} onChange={e=>setLabel(e.target.value)}/></label>
    </div>
    <div role="group" aria-label="Paste library photo" tabIndex={0} className="rounded-lg border border-dashed p-3"
      onPaste={e=>{if(!disabled) choose(e.clipboardData.files[0]);}}>
      Choose or paste a photo - JPEG, PNG or WebP up to 2 MB
      <input type="file" className="block my-2" accept="image/jpeg,image/png,image/webp" disabled={disabled} onChange={e=>{choose(e.target.files[0]);e.target.value="";}}/>
      {photo && <img src={photo} alt="New reference" className="h-28 rounded-lg"/>}
    </div>
    <button className="a-btn" disabled={disabled || !photo || label.trim().length<3 || items.length>=20} onClick={()=>update()}>Add reference</button>
    <p role="status">{message}</p>
    <div className="grid gap-3 md:grid-cols-3">{items.map(i=><article key={i.id} className="rounded-lg border p-3">
      <img src={"data:image/jpeg;base64,"+i.photo} className="h-32 w-full object-contain" alt={i.label}/>
      <strong>{i.label}</strong><p>{types[i.type]}</p>
      <button disabled={disabled} className="a-btn a-btn--ghost" onClick={()=>confirm===i.id?update(i.id):setConfirm(i.id)}>{confirm===i.id?"Confirm removal":"Remove"}</button>
      {confirm===i.id && <button onClick={()=>setConfirm("")}>Cancel</button>}
    </article>)}</div>
  </section>;
}
