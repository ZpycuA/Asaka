// Local +Z faces forward. Use the same transform for part meshes and their hit volumes.
export function stanceTransform(actor) {
  const move = actor.maneuver;
  const roll = move?.kind === 'roll' ? move.progress : 0;
  const slide = move?.kind === 'slide' ? Math.sin(Math.PI*move.progress) : 0;
  const fold = Math.sin(Math.PI*roll);
  const bend = actor.prone ? 0 : (actor.isCrouching ? 1.26 : 0);
  const tilt = actor.prone ? Math.PI/2 : roll*2*Math.PI + .24*bend - slide*.85;
  const lean = (actor.leanAmount || 0) * .4;
  const hip = actor.prone ? .31 : 1-.94*(1-Math.cos(bend)) + fold*.46 + .51*Math.max(0,-Math.cos(tilt));
  return {tilt,lean,hip,bend,slide,fold};
}

export function startMove(actor, kind, time, explicit = false) {
  let {x,z} = actor.body.velocity;
  if (explicit && Math.hypot(x,z) < 4) {
    const len = Math.hypot(x,z);
    const yaw = actor.angle || 0;
    x = 5 * (len > .3 ? x/len : Math.sin(yaw));
    z = 5 * (len > .3 ? z/len : -Math.cos(yaw));
  }
  const speed = Math.hypot(x,z);
  const cost = kind === 'slide' ? 9 : 15;
  if (actor.maneuver || actor.prone || actor.isCrouching || speed < 3 ||
      time < (actor.recoverAt || 0) || !(actor.stamina >= cost)) return false;
  actor.stamina -= cost;
  actor.maneuver = {kind, progress:0, start:time, duration:kind === 'slide' ? .72 : .64,
    x, z};
  actor.isCrouching = true;
  actor._leanDir = 0;
  actor._adsToggled = false;
  actor.recoverAt = time+1.35;
  return true;
}

export function advanceMove(actor,time,cancel) {
  const m = actor.maneuver;
  if (!m) return;
  m.progress = Math.min(1,(time-m.start)/m.duration);
  if (cancel || m.progress >= 1 || !actor.body.grounded) {
    actor.isCrouching = !cancel && m.kind === 'slide';
    actor.maneuver = null;
    return;
  }
  const k = (1-.72*m.progress);
  actor.body.velocity.x = m.x*k;
  actor.body.velocity.z = m.z*k;
  actor.fireCd = Math.max(actor.fireCd || 0,.12);
  actor._adsBlockedUntil = time+.12;
}

