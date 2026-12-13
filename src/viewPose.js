// Poses are visual only. The inventory owns all state changes.
const smooth = (v,a,b) => {
  const t=Math.max(0,Math.min(1,(v-a)/(b-a)));
  return t*t*(3-2*t);
};
const windowed = (v,a,b,c,d) => smooth(v,a,b)*(1-smooth(v,c,d));

export function finish(id,kind) {
  let code=17;
  for (const c of String(id)) code=(code*31+c.charCodeAt(0))>>>0;
  const palette=[0xb18b56,0x5c899b,0x9f6040,0x869071,0xc4bfc0,0x655a80];
  return {
    tint:palette[code%palette.length],
    panels:2+(code%4),
    taper:.7+(code%6)*.045,
    tilt:kind==='pistol'?.32:kind==='sniper'?.65:.46,
    tempo:1+(code%5)*.05,
  };
}

export function inspectPose(group, u, look, blade) {
  const up=windowed(u,0,.23,.77,1);
  const first=windowed(u,.05,.25,.39,.61);
  const second=windowed(u,.4,.64,.77,.97);
  const turn=first-second;
  const catchLight=Math.sin(u*Math.PI*5)*up;
  const yaw=turn*(blade?1.05:.95)+.05*catchLight;
  const pitch=(blade?.43:.08)*up+.09*catchLight;
  const roll=blade?up*1.25+turn*.85:up*.16+turn*look.tilt;
  group.rotation.set(pitch,yaw,roll,'XYZ');
  // Orbit around the visible centre, not around the origin near the camera.
  const anchor=blade?.22:.39;
  group.position.set(0,0,anchor).applyQuaternion(group.quaternion);
  group.position.x=group.position.x*up+.25*(1-up);
  group.position.y=group.position.y*up-.20+.15*up;
  group.position.z=-.4+up*(group.position.z-anchor-(blade?.02:.08));
}

export function reloadPose(group, u, look, part, stacking) {
  const lift=windowed(u,0,.16,.83,1);
  const sweep=stacking ? 0 : windowed(u,.17,.39,.52,.79);
  const settle=windowed(u,.68,.78,.8,.93);
  const pulse=stacking ? Math.sin(u*Math.PI*10)*lift : 0;
  group.rotation.set(.21*lift-.08*settle+.025*pulse, .34*lift,-look.tilt*lift-.16*sweep);
  group.position.set(.25+.015*lift,-.2+.19*lift-.052*sweep+.02*settle,-.40-.06*lift);
  if(part) {
    part.position.y=part.userData.restY-.41*sweep;
    part.position.x=-.16*sweep;
    part.rotation.z=-.35*sweep;
  }
}

export function resetProp(part) {
  if (!part) return;
  part.position.y=part.userData.restY;
  part.position.x=0;
  part.rotation.z=0;
}
