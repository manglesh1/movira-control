import React from 'react';
import {resolveAppearanceColors,updateAppearance} from './transactionalAppearance.js';
export default function TransactionalAppearance({design,onChange,branding,readOnly=false}){
 const options=design.settings?.transactionalAppearance||{};
 const colors=resolveAppearanceColors(options,branding);
 const update=patch=>{if(!readOnly)onChange(updateAppearance(design,patch));};
 return <div className="txn-appearance-colors"><h2>Email palette</h2><p>Your white-label settings determine this email’s colors. Without white-label branding, Movira colors are used. You can swap the primary and secondary roles.</p>
 <label className="txn-panel-toggle"><span>Swap color roles</span><input type="checkbox" role="switch" checked={options.swapColors===true} disabled={readOnly} onChange={event=>update({swapColors:event.target.checked})}/></label>
 <div className="txn-brand-swatches">{[['Primary',colors.emailBrandPrimaryColor],['Secondary',colors.emailBrandSecondaryColor]].map(([label,color])=><div key={label}><span style={{background:color}}/><div><strong>{label}</strong><small>{color}</small></div></div>)}</div>
 <p className="txn-panel-note">Primary colors the main banner, headings and buttons. Secondary colors the action area and contact footer. Text contrast adjusts automatically.</p>
 <p className="txn-panel-note">The powered-by strip keeps Movira branding.</p></div>;
}
