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
  battery:'s10',valuables:{gold:'s11',gold_bar:'s11',cash_stack:'s12',military_docs:'s13',bank_bond:'s13',cash:'s12',chip:'s14',lens:'s15',intel_folder:'s13',encrypted_ssd:'s14',hard_drive:'s14',vintage_camera:'s15',blueprint:'s13',bank_ledger:'s13',old_letter:'s13'}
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
  if(!spec){
    const art=illustration(table,def?.id);
    return art?`<span class="item-art">${art}</span>`:fallback;
  }
  const url=escapeURL(spec.url);
  const picture=spec.rect
    ? `<svg viewBox="${spec.rect.join(' ')}" aria-hidden="true"><svg x="${spec.rect[0]}" y="${spec.rect[1]}" width="${spec.rect[2]}" height="${spec.rect[3]}" overflow="hidden"><image x="-${spec.rect[0]}" y="-${spec.rect[1]}" href="${url}" width="1254" height="1254"/></svg></svg>`
    : `<img alt="" src="${url}">`;
  return `<span class="item-art">${picture}<span>${fallback||'◇'}</span></span>`;
}

// Compact two-tone illustrations. Paths use a 64-unit tile with a common
// upper-left light and recessed engraving. No dependency on a loaded 3D scene.
const designs={
  asce_core:['68efff','M32 4L55 18V46L32 60L9 46V18Z','M32 13L46 32L32 51L18 32ZM9 18L18 32M55 18L46 32'],
  praze_core:['d19aff','M32 3L42 19L59 31L42 45L32 61L22 45L5 31L22 19Z','M32 15L40 32L32 48L24 32ZM6 31H58'],
  gold_chain:['ffd574','M8 7Q11 46 32 47Q53 46 56 7L50 7Q46 38 32 39Q18 38 14 7ZM32 41L40 50L32 60L24 50Z','M11 13L16 12M13 20L18 19M47 19L52 21M16 27L21 25M43 26L49 28M31 49H33'],
  rolex:['ffcd79','M23 3H41L44 21V43L41 61H23L20 43V21Z','M32 15A17 17 0 1 0 32.1 15ZM24 9H40M24 55H40M23 26L32 32L39 23'],
  silver_cutlery:['c5daed','M12 5H26V23L22 28V59H16V28L12 23ZM46 5Q34 10 36 34H43V59H50V5Z','M17 5V19M21 5V19M39 30H46'],
  jade_figurine:['72d4aa','M10 53L18 46L15 34L24 25L21 11L30 16L40 8L43 22L51 27L41 34L48 53Z','M16 39Q33 26 33 45L29 52M31 21H34M24 30L39 33M8 57H52'],
  cigarette_case:['c9955e','M14 10L47 6L52 54L19 58Z','M16 24L48 20M26 36L33 28L43 35L36 44ZM23 52L48 49'],
  dogtag:['bed1d6','M12 20L30 10L39 14L55 43L51 50L33 60L25 57L9 28Z','M22 21Q8 0 32 6L41 12M20 30L35 22M24 37L39 29M28 44L37 39'],
  gold_tooth:['f9bc5a','M9 21Q10 6 32 13Q56 5 54 24L44 54Q39 62 35 43Q32 33 28 43Q21 61 18 51Z','M15 21Q24 27 33 22L46 19M20 31L23 39'],
  ceremonial_coin:['efbd53','M32 5A27 27 0 1 0 32.1 5Z','M32 11A21 21 0 1 0 32.1 11ZM32 16L36 28L45 32L36 36L32 48L28 36L19 32L28 28Z'],
  fuel_can:['b5ba77','M10 18L24 6H48L54 16V59H10Z','M26 12H45M16 24L47 52M16 52L47 24M17 21H46'],
  diamond:['8ce1ff','M4 24L16 10H48L60 24L32 56Z','M5 24H59M16 10L22 24L32 54L42 24L48 10M22 24L32 10L42 24'],
  military_medal:['ffba5d','M14 4H50V20L32 33L14 20ZM32 25L38 36L52 38L42 47L44 60L32 54L20 60L22 47L12 38L26 36Z','M23 5V25M41 5V25M32 36L36 43L32 48L28 43Z'],
  laptop:['94b2d3','M9 10H55V42L62 53H2L9 42Z','M14 15H50V36H14ZM9 42H55M21 48H43M20 24L25 27L20 30'],
  field_radio:['92aa91','M15 16H50V59H15ZM20 3H24V16H20Z','M21 22H44V33H21ZM22 41H42M22 47H42M22 53H33'],
  silver_bar:['d4e2ec','M6 38L35 12L54 17L59 29L29 55L6 49Z','M6 38L27 43L54 17M27 43L29 55M26 31L36 22'],
  sandglass:['efb770','M12 6H52Q52 21 36 32Q52 43 52 58H12Q12 43 28 32Q12 21 12 6Z','M12 11H52M12 53H52M19 20H45M22 51L32 44L42 51'],
  sketchbook:['c49770','M12 7H52V57H12Z','M21 7V57M9 15H16M9 26H16M9 37H16M9 48H16M26 41L35 29L45 41Z'],
  cat_bell:['ffce68','M27 14V6H37V14C65 20 58 58 32 58C6 58 0 20 27 14Z','M10 34H54M32 58V47M28 46L32 42L36 46L32 50Z'],
  praze_charm:['f098a3','M12 12L25 20H39L52 12V39L32 54L12 39Z','M25 19Q32 0 39 19M21 29L25 32M43 29L39 32M28 39L32 41L36 39M32 54V61']
};
function illustration(table,id){
  let drawing=table==='valuables'?designs[id]:null;
  if(table==='armor')drawing=['97b7cb','M17 6H25L32 16L39 6H47L54 26L49 58H15L10 26Z','M22 22H42V48H22ZM22 32H42'];
  if(table==='weapons')drawing=['98aebc','M2 23H47V26H62V30H46V33H32L35 44H27L24 33H19L15 43H9L12 31L2 35Z','M25 23V18H38V23M34 28H42'];
  if(table==='melee')drawing=['b7cfdd','M5 48L23 30L20 27L55 8L47 26L29 38L25 35L10 54Z','M18 27L33 42M31 30L47 18'];
  if(table==='nade')drawing=['aeb481','M21 9H43V19L51 28V48L43 58H21L13 48V28L21 19Z','M25 14H47L57 36M14 32H50M14 44H50M26 25V55M38 25V55'];
  if(table==='attach')drawing=id.startsWith('mag_')?['95acba','M13 7H42L51 51L25 58Z','M16 16H43M24 23L31 48M34 23L41 45']:['95acba','M5 18H15L22 24H38L45 18H59V43H45L38 37H22L15 43H5Z','M12 20V41M50 20V41M26 24V18H35V24M27 38V46H36V38'];
  if(!drawing)return '';
  const [tone,shape,detail]=drawing;
  return `<svg viewBox="0 0 64 64" aria-hidden="true" stroke="#14212b" stroke-width="2.4" stroke-linejoin="round"><path fill="#${tone}" d="${shape}"/><path fill="none" stroke="#fff" stroke-opacity=".48" transform="translate(0 1.6)" d="${detail}"/><path fill="none" d="${detail}"/></svg>`;
}
