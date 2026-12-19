// Local orders and dialogue use observed positions and live inventories only.
export function areaName(map, pos) {
  const zone=map?.zones?.find(q=>Math.abs(q.x-pos.x)<=q.w/2 && Math.abs(q.z-pos.z)<=q.d/2);
  let nearest = null, range = Infinity;
  for (const place of [...Object.values(map?.objectives || {}), ...(map?.sideDoors || [])]) {
    const d = Math.hypot(pos.x - place.x, pos.z - place.z);
    if (place.label && d < range && d <= Math.max(12, place.r || 0)) {
      nearest = place;
      range = d;
    }
  }
  const x = pos.x - (nearest?.x || 0), z = pos.z - (nearest?.z || 0);
  const bearing = (Math.abs(x) > 4 ? x > 0 ? '东' : '西' : '')
    + (Math.abs(z) > 4 ? z > 0 ? '南' : '北' : '');
  if (nearest) return nearest.label.split(' · ')[0] + (bearing ? bearing + '侧' : '');
  if(zone)return zone.name;
  return bearing ? bearing + '区' : '中央区';
}

export function reportContact(w, ally, target) {
  if (!target?.body || w.replayMode || w._betrayedByPlayer || w.time < (w._radioUntil || 0)) return;
  if (w.time < (target._reportedUntil || 0)) return;
  const pos = target.body.position, p = w.player.body.position;
  const meters = Math.round(Math.hypot(p.x - pos.x, p.z - pos.z));
  w._radioUntil = w.time + 4;
  target._reportedUntil = w.time + 18;
  w._squadSay(ally.allyName, areaName(w.raidDirector?.cfg, pos) + '有人，离你约' + meters + '米。');
}

function bandages(inv) {
  return Array.from(inv.items.values()).filter(it => it.table === 'medical'
    && it.defId === 'bandage' && inv.isCarried(it.uid));
}

export function shareBandage(w, requested = false, recipient = null) {
  const p = w.player, inv = w.engine.app?.inventory;
  if (!inv || !p?.body || p.status?.isDowned() || w.replayMode || w._betrayedByPlayer) return false;
  if (!requested) {
    if (w.time < (w._checkSupplyAt || 0)) return false;
    w._checkSupplyAt = w.time + 2;
    if (!p.status?.effectiveBleedLevel() || bandages(inv).length) return false;
  }
  const pos = p.body.position;
  for (const ally of w.allies || []) {
    if (recipient && ally !== recipient) continue;
    if (!ally.alive || !ally.lootInv || ally.status?.isDowned() || ally.state === 'selfaid'
      || ally.state === 'aid' || (!requested && ally.targetEntity)) continue;
    const q = ally.body.position;
    if (Math.hypot(pos.x-q.x, pos.z-q.z, (pos.y || 0)-(q.y || 0)) > 4) continue;
    if (!w._canHandOver(ally)) continue;
    const available = bandages(ally.lootInv);
    if (available.length < (requested ? 1 : 2)) continue;
    for (const slot of ['pocket', 'chest', 'bag']) {
      const result = ally.lootInv.transferItem(inv, available[0].uid, slot);
      if (!result.ok) continue;
      inv.items.get(result.newUid).belongsTo = 'captain';
      w._squadSay(ally.allyName, (requested ? '给，绷带放你' : '你在流血。绷带放你')
        + ({ pocket:'口袋', chest:'胸挂', bag:'背包' })[slot] + '里了。');
      w._checkSupplyAt = w.time + 25;
      return true;
    }
    w._checkSupplyAt = w.time + 12;
    w._hint('绷带没能放进随身容器，检查空位和负重。', 'y');
    return false;
  }
  if (requested) w._hint('靠近有绷带的队友，保持四米内无遮挡。', 'y');
  return false;
}

// Multiple listeners can hear the same event over several simulation frames.
export function noticeSound(world, sound) {
  if (world._momentHunt || sound.momentHeard) return;
  sound.momentHeard = true;
  if (world._momentHunting) world._momentCatCatch('听到新的动静', sound.x, sound.z);
  else world._momentHuntingStart('听到可疑声音', sound.x, sound.z);
}

// Lock formation to actual travel. Idle camera turns do not move followers.
export function travelHeading(ally, player, dt) {
  const v=player.body.velocity;
  const yaw=player.angle || 0;
  if (ally._formationHeading==null) ally._formationHeading=yaw;
  if (v && Math.hypot(v.x,v.z)>.85) {
    const d=Math.atan2(v.x,-v.z)-ally._formationHeading;
    ally._formationHeading+=Math.atan2(Math.sin(d),Math.cos(d))*(1-Math.exp(-4*dt));
  }
  return ally._formationHeading;
}
