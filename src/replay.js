// Snapshots use simulation time. The renderer can skip samples on slow devices.
export function replayWindow(frames) {
  const end = frames.at(-1).t;
  const start = Math.max(frames[0].t, end - 12);
  return { start, duration: end - start };
}

export function replayPair(frames, time) {
  let lo = 0, hi = frames.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (frames[mid].t <= time) lo = mid;
    else hi = mid;
  }
  const A = frames[lo], B = frames[hi];
  const span = B.t - A.t;
  const a = span > 0 ? Math.max(0, Math.min(1, (time - A.t) / span)) : 1;
  return { A, B, a };
}

export function replayAngle(from, to, a) {
  const d = to - from;
  return from + a * Math.atan2(Math.sin(d), Math.cos(d));
}

// Keep only plain values. Never hold a live inventory item or camera in a frame.
export function actorFrame(actor) {
  const visor = actor.armor?.visor;
  return {
    halfH: actor.body.halfH,
    speed:Math.min(8,Math.hypot(actor.body.velocity?.x||0,actor.body.velocity?.z||0)),
    isCrouching: !!actor.isCrouching,
    ads: !!actor.ads && !actor._isReloading,
    reload: actor._isReloading ? Math.max(0,Math.min(1,1-actor._reloadTimer/(actor._reloadDuration||2))) : null,
    state: actor.state,
    prone: !!actor.prone,
    leanAmount: actor.leanAmount || 0,
    maneuver: actor.maneuver ? {kind:actor.maneuver.kind, progress:actor.maneuver.progress} : null,
    visorMax: visor?.max || 0,
    visorLift: actor._shieldLift ?? (actor._shieldOpen ? 1 : 0),
    fov: actor.ads && !actor._isReloading ? Math.max(15,60/Math.max(1.2,actor.weapon?.mods?.zoom||1)) : (actor.fov || (actor.isCrouching ? 55 : 60)),
    weaponId: actor.weapon?.def?.id || actor.weapon?.item?.defId || null,
    modelMods: (actor.weapon?.mods?.list || []).map(m => [m.slot,m.def?.id]),
    modelCapacity: actor.weapon?.magCap,
    modelColor: actor.weapon?.def?.color ?? null,
  };
}
