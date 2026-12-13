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
