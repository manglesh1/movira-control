export const FIELD_MIME='application/x-movira-booking-field';
export const FIELDS=[
 ['Guest','Guest first name','guestFirstName'],['Guest','Guest name','guestName'],
 ['Booking','Booking reference','bookingNumber'],['Booking','Booking name','bookingName'],['Booking','Visit date','bookingDate'],
 ['Location','Location name','locationName'],['Location','Location address','locationAddress'],
 ['Location','Support email','supportEmail'],['Location','Support phone','supportPhone'],['Location','Support website','supportUrl'],
];
export const isField=token=>FIELDS.some(([, ,key])=>token===`{{${key}}}`);
export function textInsertion(value,token,start=value.length,end=start,maxLength=-1){
 if(!isField(token))return null;
 start=Math.max(0,Math.min(value.length,start??value.length));
 end=Math.max(start,Math.min(value.length,end??start));
 const next=value.slice(0,start)+token+value.slice(end);
 return maxLength>=0&&next.length>maxLength?null:{value:next,caret:start+token.length};
}
export function fieldTarget(node){
 const element=node?.nodeType===1?node:node?.parentElement;
 if(!element||element.closest('[data-field-picker]'))return null;
 const target=element.closest('input,textarea,[contenteditable="true"]');
 if(!target||target.disabled||target.readOnly)return null;
 if(target.tagName==='INPUT'&&!['text','search','email','url','tel'].includes(target.type))return null;
 return target;
}
