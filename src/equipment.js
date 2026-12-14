// Inventory reserves a free square before detaching the equipped item.
export function stowShield(inv, uid) {
  if (!uid || inv?.equipped.helmetVisor !== uid) return null;
  for (const slot of ['bag','chest','pocket','safe']) {
    if (inv.addToContainer(slot, uid, { noMerge:true }).ok) return slot;
  }
  return null;
}

export function levelDroneCamera(p, camera) {
  p._leanDir = p.leanAmount = p.leanOffset = 0;
  camera.setBob(0, 0);
  camera.setHurtOffset(0, 0);
}

export function signedTurn(from, to) {
  return Math.atan2(Math.sin(to - from), Math.cos(to - from));
}

// Ignore isolated reversals from alternating navigation and look targets.
export function stableFacing(actor, target, dt) {
  const yaw = actor._visYaw;
  const delta = signedTurn(yaw, target);
  if (Math.abs(delta) > 1.1) {
    if (actor._turnGoal == null || Math.abs(signedTurn(actor._turnGoal,target)) > .55) {
      actor._turnAge = 0;
      actor._turnSign = Math.sign(delta);
    }
    actor._turnGoal = target;
    actor._turnAge += dt;
    if (actor._turnAge < .10) return yaw;
  } else {
    actor._turnGoal = null;
  }
  const direction = Math.abs(delta) > 2.9 ? actor._turnSign : Math.sign(delta);
  return signedTurn(0, yaw + direction * Math.min(Math.abs(delta), 5.4 * dt));
}
