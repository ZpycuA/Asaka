// Inventory and shop use the same atlas coordinates. A definition's iconUrl
// overrides the atlas, so art can be replaced without changing save data.
const rows = {gear:[0,313,622,932,1254],light:[0,313,576,889,1254],supplies:[0,306,634,940,1254]};
const tiles = {
  helmetShell:{lv2:'g0',lv3:'g1',lv4:'g2',lv5:'g3',lv2_light:'l0',lv3_light:'l1',lv4_light:'l2',lv5_light:'l3'},
  helmetVisor:{lv2:'g6',lv3:'l5',lv4:'l6',lv5:'l7',lv2_light:'l4',lv3_light:'g6',lv4_light:'l5',lv5_light:'l6'},
  helmetEar:'g7',helmetMount:'g15',
  vestFiber:{lv3:'g8',lv4:'g9',lv5:'g10',lv3_light:'l8',lv4_light:'l9',lv5_light:'l10',exo_nipsel:'l11'},
  vestPlate:{lv3:'l12',lv4:'l13',lv5:'g11',lv3_light:'l13',lv4_light:'l12',lv5_light:'g11'},
  chestRig:{small:'g14',large:'l14',heavy:'l14'},backpack:{small:'g12',medium:'g13',large:'g13',heavy:'l15'},
  keycards:{factory_master:'s0',bank_vault:'s1'},
  medical:{bandage:'s4',painkiller:'s7',splint:'s5',blood_pack:'s6',surgical_kit:'s5',stimulant:'s8',tourniquet:'s4',
    quickclot:'s4',morphine:'s8',adrenaline:'s8',saline:'s6',armor_repair_kit:'s9',helmet_repair_kit:'s9'},
  battery:'s10',valuables:{gold:'s11',gold_bar:'s11',cash:'s12',chip:'s14',lens:'s15',intel_folder:'s13',encrypted_ssd:'s14',hard_drive:'s14',vintage_camera:'s15',blueprint:'s13',bank_ledger:'s13',old_letter:'s13'}
};
const escapeURL = url=>String(url).replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;');
export function artSpec(table,def) {
  if(!def)return null;
  const url=def.iconUrl || (/^(?:https?:|data:image|blob:|\.?\.?\/|assets\/)/.test(def.icon||'') && def.icon);
  if(url)return {url};
  const group=tiles[table];
  const key=table==='ammo'?(def.caliber==='12ga'?'s3':'s2'):typeof group==='string'?group:group?.[def.id];
  if(!key)return null;
  const name=({s:'supplies',g:'gear',l:'light'})[key[0]];
  const index=Number(key.slice(1)),y=index>>2,x=index%4;
  return {url:'assets/items/'+name+'.png',rect:[x*313.5+6,rows[name][y]+6,301.5,rows[name][y+1]-rows[name][y]-12]};
}

let preview;
export function setModelPreview(fn){preview=fn;}
if(typeof document!=='undefined')document.addEventListener?.('error',e=>{
  const box=e.target.closest?.('.item-art');
  if(box)box.classList.add('missing');
},true);

export function itemArt(table,def,item=null,inv=null,fallback=''){
  let spec=artSpec(table,def);
  if(preview && (table==='weapons'||table==='melee'||table==='attach'||table==='nade') && (!spec || item?.attachments)){
    const url=preview(table,def,item,inv);
    if(url)spec={url};
  }
  if(!spec)return fallback;
  const url=escapeURL(spec.url);
  const picture=spec.rect
    ? `<svg viewBox="${spec.rect.join(' ')}" aria-hidden="true"><svg x="${spec.rect[0]}" y="${spec.rect[1]}" width="${spec.rect[2]}" height="${spec.rect[3]}" overflow="hidden"><image x="-${spec.rect[0]}" y="-${spec.rect[1]}" href="${url}" width="1254" height="1254"/></svg></svg>`
    : `<img alt="" src="${url}">`;
  return `<span class="item-art">${picture}<span>${fallback||'◇'}</span></span>`;
}
