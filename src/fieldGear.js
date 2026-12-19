// Runtime values are kept on the actor, never on shared content definitions.
export function spawnIdentity(spec, spawn, random = Math.random) {
  if (!spec.mixedPopulation || spec.charId || spec.boss || spawn.charId || spawn.isAlly) return spec;
  const prazer = spawn.prazer ?? (random() < .5);
  return {...spec, prazer, A: prazer ? spec.A : 0, silhouette: Math.floor(random()*3)};
}

export function faceCovered(yaw, dx, dz) {
  const distance = Math.hypot(dx,dz);
  return distance > 0 && dx*Math.sin(yaw)-dz*Math.cos(yaw) > distance*.5;
}

export function fractureStage(visor) {
  if (!visor?.max || !Number.isFinite(visor.dur) || Math.round(100*visor.dur/visor.max) >= 100) return 0;
  return visor.dur <= 0 ? 5 : Math.ceil(4*(1-visor.dur/visor.max));
}

export function cracks(stage) {
  if (!stage) return '';
  const paths = [
    'M0 18L10 26 12 25 18 33 21 34 27 44M10 26L11 30 8 37M18 33L19 27 25 22',
    'M100 87L87 79 82 67 77 66 72 60M87 79L84 83 82 94M82 67L89 60 90 49',
    'M72 0L75 11 72 15 73 18 65 32 64 39M73 18L81 27 89 29 100 42M75 11L65 15 60 22',
    'M0 71L16 75 28 64 31 65 41 55M16 75L27 83 31 99M28 64L29 52 27 44 39 33M31 65L40 80',
    'M65 32L58 48 52 51 41 55 37 44 27 44M52 51L63 60 72 60 77 50 89 60M52 51L51 67 42 91 43 100M52 51L47 36 39 33 25 22'
  ];
  return `<svg width="100%" height="100%" viewBox="0 0 100 100" preserveAspectRatio="none" fill="none" stroke="#d4f4ffac" stroke-width=".13" style="filter:drop-shadow(1px 1px 0 #10202e)"><path d="${paths.slice(0,stage).join('')}"/></svg>`;
}

export function updateAim(unit, target, time, visible, ai, distance) {
  const skill = Math.min(1, Math.max(0, ((ai.composure ?? .5)+(unit.spec.acc ?? .5))/2));
  if (!visible || unit._aimTarget !== target || unit._aimWeapon !== unit.weapon) {
    unit._aimSince = time;
    unit._aimTarget = visible ? target : null;
    unit._aimWeapon = unit.weapon;
  }
  unit.ads = !!(visible && target && distance > 5 && !unit.weapon?.def?.melee &&
    !unit._blindFire && time-unit._aimSince >= .85-.68*skill);
  return skill;
}


// Intersect the shield before body-part damage. A missing pane lets the ray
// continue to the normal actor or environment hit behind the opening.
export function shieldContact(actor,ox,oy,oz,dx,dy,dz,maxDistance){
  const shield=actor?.armor?.shield;
  if(!actor?.alive || !(shield?.dur>0))return null;
  const {position:p,halfH}=actor.body;
  const yaw=actor.angle+(actor.shieldStowed?Math.PI:0);
  const sx=Math.sin(yaw),cz=Math.cos(yaw);
  const incidence=dz*cz-dx*sx;
  if(incidence<=0)return null;
  const t=((ox-p.x)*sx-(oz-p.z)*cz-.52)/incidence;
  if(t<=0 || t>maxDistance)return null;
  const x=ox+dx*t,y=oy+dy*t,z=oz+dz*t;
  const lateral=Math.abs((x-p.x)*cz+(z-p.z)*sx);
  const h=(y-p.y+halfH)*1.2/halfH;
  if(lateral>.42 || h<.265 || h>2.327)return null;
  const pane=h>1.945 && h<2.167 && lateral<.262;
  if(pane && !(shield.windowDur>0))return null;
  return {t,point:{x,y,z},shield,key:pane?'windowDur':'dur'};
}

// Local perforation and whole-panel durability are separate. A compromised
// panel can still stop a weaker round on a different impact.
export function shieldAbsorption(item,key,energy,pen){
  const pane=key==='windowDur',max=pane?90:item.durMax||1600;
  const health=Math.min(1,Math.max(0,item[key]/max));
  const limit=(pane?1250:4150)*(.32+.68*health)/(1+Math.max(0,pen-(pane?1:3))*.72);
  const absorbed=Math.min(energy,limit,item[key]*(pane?25:45));
  item[key]=Math.max(0,item[key]-(absorbed+.35*Math.min(energy-absorbed,limit))/(pane?25:45));
  return absorbed;
}
