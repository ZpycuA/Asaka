// A local controller keeps running on its battery after dispatch. Disconnecting
// the grid before a breach prevents dispatch entirely.
export function damageMachine(unit,joules){
  if(!unit || unit.disabled || !Number.isFinite(joules) || joules<=0)return false;
  unit.hp=Math.max(0,unit.hp-joules);
  if(unit.hp===0){
    unit.disabled=true;
    unit.lock=0;
    if(unit.body)unit.body.alive=false;
    if(unit.led)unit.led.material.color.setHex(0x11191b);
    if(unit.head)unit.head.rotation.x=.96;
    if(unit.mesh){
      unit.mesh.position.y=unit.body.footY-.23;
      unit.mesh.rotation.z=.39;
    }
  }
  return true;
}

export function jamMachines(world,x,y,z,radius,peak){
  for(const s of world.securityStations||[]){
    if(Math.hypot(s.config.x-x,s.config.y-y,s.config.z-z)<radius){
      s.jammedUntil=Math.max(s.jammedUntil||0,world.time+12);
      s.lock=0;
    }
  }
  for(const unit of world.patrolUnits||[]){
    if(unit.disabled)continue;
    const p=unit.body.position;
    const d=Math.hypot(p.x-x,p.y-y,p.z-z);
    if(d>=radius)continue;
    unit.jammedUntil=world.time+12;
    unit.lock=0;
    unit.body.velocity.x=unit.body.velocity.z=0;
    damageMachine(unit,8000*(1-d/radius)*(peak||1));
  }
}

export function patrolTick(w,u,dt){
  if(u.disabled)return;
  const b=u.body,p=w.player;
  const pos=b.position;
  const stop=u.jammedUntil>w.time || !p?.alive;
  u.scan=(u.scan||0)-dt;
  if(!stop && u.scan<=0){
    u.scan=.15;
    const t=p.body.position;
    const dx=t.x-pos.x,dy=t.y-pos.y,dz=t.z-pos.z;
    const d=Math.hypot(dx,dy,dz);
    u.sees=d<25 && !w.physics.raycast(pos.x,pos.y+.19,pos.z,dx,dy-.19,dz,d,
      other=>other!==b && other.userData?.type==='obstacle');
    if(u.sees){
      u.last={x:t.x,z:t.z};
      u.searchUntil=w.time+3;
    }
  }
  if(stop){
    u.sees=false;
    u.lock=0;
    b.velocity.x=b.velocity.z=0;
  }else{
    const path=u.route;
    const seeking=u.searchUntil>w.time;
    const target=seeking?u.last:path[u.index];
    const dx=target.x-pos.x,dz=target.z-pos.z;
    const d=Math.hypot(dx,dz);
    const speed=u.sees?(d<7?0:4.4):2.6;
    if(!seeking && d<1.2)u.index=(u.index+1)%path.length;
    if(d>.15){
      b.velocity.x=speed*dx/d;
      b.velocity.z=speed*dz/d;
      const yaw=Math.atan2(dx,dz);
      const diff=yaw-u.mesh.rotation.y;
      u.mesh.rotation.y+=Math.atan2(Math.sin(diff),Math.cos(diff))*Math.min(1,dt*8);
    }else b.velocity.x=b.velocity.z=0;
    u.lock=u.sees?Math.min(1,u.lock+dt):0;
    if(u.lock>=1 && !(u.fireAt>w.time)){
      u.fireAt=w.time+1.45;
      u.lock=0;
      const t=p.body.position;
      w._raycastBullet(u,pos.x,pos.y+.19,pos.z,t.x-pos.x,t.y-pos.y-.19,t.z-pos.z,
        370,28,{range:22},{v0:320,massG:7,pen:1},false,1);
      w._playSFXAt('fire',pos.x,pos.z);
    }
  }
  u.led.material.color.setHex(stop?0x1b2428:u.sees?0xff592c:0x54cec5);
  const moving=Math.hypot(b.velocity.x,b.velocity.z);
  u.phase+=dt*moving*4.3;
  const amount=Math.min(1,moving/2);
  u.mesh.position.set(pos.x,b.footY+.018*amount*Math.sin(2*u.phase),pos.z);
  for(const leg of u.legs){
    const phase=u.phase+leg.offset;
    leg.hip.rotation.x=.3+.46*amount*Math.sin(phase);
    leg.knee.rotation.x=-.62-.52*amount*Math.max(0,Math.cos(phase));
  }
}
