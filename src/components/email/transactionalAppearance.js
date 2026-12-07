const DEFAULT_PRIMARY='#7220E6',DEFAULT_SECONDARY='#480D9A';
function validColor(value,fallback){
 const color=String(value||'').trim();
 if(/^#[a-f\d]{6}$/i.test(color))return color.toUpperCase();
 if(/^#[a-f\d]{3}$/i.test(color))return '#'+[...color.slice(1)].map(part=>part+part).join('').toUpperCase();
 return fallback;
}
function resolveAppearanceColors(settings={},branding={}){
 // Branding is resolved by the white-label entitlement service for preview and sends.
 // Ignore the retired per-template palette toggle, including old saved values.
 let primary=validColor(branding.emailBrandPrimaryColor||branding.primaryColor,DEFAULT_PRIMARY);
 let secondary=validColor(branding.emailBrandSecondaryColor||branding.secondaryColor,DEFAULT_SECONDARY);
 if(settings?.swapColors===true)[primary,secondary]=[secondary,primary];
 return {emailBrandPrimaryColor:primary,emailBrandSecondaryColor:secondary};
}
function updateAppearance(design,patch){
 return {...design,settings:{...design.settings,transactionalAppearance:{...design.settings?.transactionalAppearance,...patch}}};
}
export {resolveAppearanceColors,updateAppearance};
