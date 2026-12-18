// A treatment destination is a short-lived reservation, never a permanent squad slot.
function vacant(world, actor, point) {
  return !(world.enemies || []).some(other => {
    if (other === actor || !other.alive || !other.body) return false;
    const reserved = other._care?.goal;
    return [other.body.position, reserved].some(p => p && Math.hypot(p.x-point.x,p.z-point.z) < 1.65);
  });
}

function screened(world, actor, from, point) {
  if (!world.physics?.raycast) return false;
  const dx = from.x-point.x, dz = from.z-point.z;
  const distance = Math.hypot(dx,dz);
  if (distance < .1) return false;
  const y = (actor.body.footY ?? 0) + 1.25;
  const hit = world.physics.raycast(point.x,y,point.z,dx/distance,0,dz/distance,distance,
    b => b.userData?.type === 'obstacle' || b.userData?.type === 'container');
  return !!hit && hit.t > .05 && hit.t < distance;
}

export function shelter(world, actor, from) {
  const p = actor.body.position;
  const gap = (actor.body.radius || .55) + .35;
  const choices = [];
  for (const {body:b} of world.obstacles || []) {
    if (!b?.position) continue;
    const {x,z} = b.position;
    const w = (b.halfW || .5)+gap, d = (b.halfD || .5)+gap;
    if (Math.abs(x-p.x)>w+14 || Math.abs(z-p.z)>d+14) continue;
    const nearX = Math.max(x-w+gap,Math.min(x+w-gap,p.x));
    const nearZ = Math.max(z-d+gap,Math.min(z+d-gap,p.z));
    for (const [tx,tz] of [[x-w,nearZ],[x+w,nearZ],[nearX,z-d],[nearX,z+d]]) {
      const dist = Math.hypot(tx-p.x,tz-p.z);
      if (dist < .45 || dist > 14) continue;
      if (!actor.isAlly && world.isInSafeZone?.(tx,tz)) continue;
      choices.push({x:tx,z:tz,dist});
    }
  }
  choices.sort((a,b)=>a.dist-b.dist);
  for (const c of choices.slice(0,24)) {
    if (!vacant(world,actor,c) || !screened(world,actor,from,c)) continue;
    if (world._navLineClear?.(p.x,p.z,c.x,c.z) === false) continue;
    return c;
  }
  return null;
}

// No usable obstacle nearby. Keep moving while treating, with a stable direction
// until the goal is reached or the route stops making progress.
function fallback(world, actor, from, side) {
  const p = actor.body.position;
  const angle = from ? Math.atan2(p.z-from.z,p.x-from.x) : (actor.angle || 0)+Math.PI;
  for (const turn of [side*.55,-side*.55,0,side*1.55,-side*1.55]) {
    const x = p.x+4*Math.cos(angle+turn), z = p.z+4*Math.sin(angle+turn);
    if (world._navLineClear?.(p.x,p.z,x,z) === false || !vacant(world,actor,{x,z})) continue;
    if (!actor.isAlly && world.isInSafeZone?.(x,z)) continue;
    return {x,z};
  }
  return null;
}

export function moveForCare(world, actor, dt) {
  const p = actor.body.position, now = world.time;
  const kind = actor.state === 'remove' ? actor._hazardType : 'wound';
  if (actor._care?.kind !== kind) actor._care = {kind, side:1, next:0};
  const plan = actor._care;
  if (Number.isFinite(actor._lastDamageAt) && now-actor._lastDamageAt < 5 &&
      plan.hit !== actor._lastDamageAt && Number.isFinite(actor._lastHitSrcX) && Number.isFinite(actor._lastHitSrcZ)) {
    plan.from = {x:actor._lastHitSrcX,z:actor._lastHitSrcZ};
    plan.hit = actor._lastDamageAt;
    plan.next = 0;
  } else if (!plan.from && actor.targetEntity?.alive && actor.targetEntity.body) {
    const {x,z} = actor.targetEntity.body.position;
    plan.from = {x,z};
    plan.next = 0;
  }
  if (plan.goal && Math.hypot(plan.goal.x-p.x,plan.goal.z-p.z)<.55) plan.next = 0;
  if (now >= plan.next) {
    const blocked = plan.goal && Math.hypot(p.x-plan.x,p.z-plan.z)<.2;
    if (blocked) plan.side *= -1;
    const safe = plan.from && screened(world,actor,plan.from,p);
    const exposed = plan.from || kind !== 'wound' || now-actor._lastDamageAt < 4;
    plan.goal = null;
    if (exposed && !safe) {
      plan.goal = (!blocked && plan.from && shelter(world,actor,plan.from)) ||
        fallback(world,actor,plan.from,plan.side);
    }
    plan.x=p.x; plan.z=p.z;
    plan.next=now+.65;
  }
  if (!plan.goal) return false;
  const speed = (actor.spec.speed || 4.8)*(kind === 'wound' ? .65 : .95);
  return world._aiMoveTo(actor,plan.goal.x,plan.goal.z,speed,dt) !== false;
}
