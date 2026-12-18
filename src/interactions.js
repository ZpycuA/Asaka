// Resolve containment through actual parents, including nested bags in a stash.
export function carriedCard(inv, id, uid) {
  if (!inv?.items || !inv.parentOf) return null;
  for (const it of inv.items.values()) {
    if (it.table !== 'keycards' || it.damaged || (it.durMax>0 && it.dur<=0) ||
        (id && it.defId !== id) || (uid && it.uid !== uid)) continue;
    const seen = new Set();
    let key = it.uid;
    while (key && !seen.has(key)) {
      seen.add(key);
      const parent = inv.parentOf.get(key);
      if (!parent) break;
      if (/^(c:)?(chest|pocket|bag|safe)$/.test(parent)) return it;
      if (parent.startsWith('eq:') && inv.equipped?.[parent.slice(3)] === key) return it;
      key = parent.replace(/^inner:/, '');
      if (!inv.items.has(key)) break;
    }
  }
  return null;
}

export function ease(t) {
  const x=Math.min(1,Math.max(0,t));
  return x*x*(3-2*x);
}

export function interactionPose(id, t) {
  const card=id==='raid_keycard' || id.startsWith('raid_card_') || id==='bank_card';
  const pick=id==='raid_keycard' || id==='raid_intel';
  const reach=ease(t/.34)*(1-ease((t-.64)/.36));
  const lift=ease((t-.32)/.28);
  const slide=card && !pick ? ease((t-.32)/.32) : 0;
  const grip=ease((t-.23)/.16)*(1-ease((t-.8)/.18));
  return {card,pick,reach,lift,slide,grip,show:card && (pick?t>.34:t>.09) && t<.93};
}

