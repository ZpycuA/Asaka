const config={
  truck:{name:'装载车',mobility:2800,armor:1},
  tank:{name:'主战坦克',mobility:6500,armor:.28},
  heli:{name:'直升机',mobility:3600,armor:.85}
};

export function configureTarget(unit,type){
  const spec=config[type];
  Object.assign(unit,{type,name:spec.name,originX:unit.mesh.position.x,direction:1,
    mobility:spec.mobility,radar:type==='heli'?1500:0,armor:spec.armor});
}

export function hitTarget(v,point,energy){
  const p=v.mesh.position;
  const height=point.y-p.y;
  const air=v.type==='heli';
  const c=Math.cos(v.yaw||0),s=Math.sin(v.yaw||0);
  const localX=(point.x-p.x)*c-(point.z-p.z)*s;
  const localZ=(point.x-p.x)*s+(point.z-p.z)*c;
  const radar=air && height>1.36 && localZ>1.6;
  const drive=air?height>2.16:height<.98 && Math.abs(localX)>.87;
  const part=radar?'radar':drive?'mobility':null;
  const label=radar?'雷达':air?'旋翼传动':v.type==='tank'?'履带':'车轮';
  if(part && v[part]>0){
    v[part]=Math.max(0,v[part]-energy);
    if(!v[part])return label+'失效';
    return label+'　'+Math.ceil(v[part]);
  }
  v.hp=Math.max(0,v.hp-energy*v.armor);
  if(!v.hp){
    v.mesh.traverse(o=>o.material?.color.multiplyScalar(.25));
    return v.name+'失能';
  }
  return v.name+' · 结构 '+Math.ceil(v.hp);
}

function obstructed(w,v,x){
  const b=v.body;
  const z=b.position.z;
  for(const o of w.physics.bodies){
    if(o===b || !o.alive)continue;
    const low=o.yMin??o.position.y-o.halfH;
    const high=o.yMax??o.position.y+o.halfH;
    if(low>=b.yMax || high<=b.yMin)continue;
    if(Math.abs(x-o.position.x)<b.halfW+(o.halfW||o.radius)+.1 &&
      Math.abs(z-o.position.z)<b.halfD+(o.halfD||o.radius)+.1)return true;
  }
  return false;
}

export function advanceTarget(w,v,dt){
  if(!v.hp)return;
  const position=v.mesh.position;
  if(v.mobility>0){
    if(v.rotor)v.rotor.rotation.y+=dt*21;
    if(w.rangeMoving){
      const delta=v.direction*dt*(v.rotor?5:2.7);
      const x=position.x+delta;
      if(Math.abs(x-v.originX)>6 || obstructed(w,v,x))v.direction*=-1;
      else position.x=v.body.position.x=x;
    }
  }
  if(v.radar<=0 || v.radarAt>w.time || v.jammedUntil>w.time || !w.player?.alive)return;
  v.radarAt=w.time+1;
  const t=w.player.body.position;
  const dx=t.x-position.x,dy=t.y-position.y-1.6,dz=t.z-position.z;
  const d=Math.hypot(dx,dy,dz);
  if(d>75 || w.physics.raycast(position.x,position.y+1.6,position.z,dx,dy,dz,d,
    b=>b!==v.body && b.userData?.type==='obstacle'))return;
  v.radarAt=w.time+8;
  w.addAlert(1,'位置暴露：直升机搜索雷达照射',3);
}

// Measure blast distance from the hull surface, including the underside.
// Apply a pressure load even when the closest point is a wheel or a track.
export function blastVehicles(world,origin,radius,energy,effect,owner){
  if(!(radius>0&&energy>0)||!['he','frag','thermo'].includes(effect))return;
  const vehicles=new Set(world.fleet||[]);
  if(world.rangeVehicle)vehicles.add(world.rangeVehicle);
  for(const v of vehicles){
    if(!(v.hp>0))continue;
    const p=v.mesh.position,b=v.body;
    const near=(n,c,r)=>Math.max(c-r,Math.min(c+r,n));
    const x=near(origin.x,p.x,b.halfW),z=near(origin.z,p.z,b.halfD);
    const y=Math.max(p.y,Math.min(p.y+(b.height||2.4),origin.y));
    const dx=x-origin.x,dy=y-origin.y,dz=z-origin.z;
    const d=Math.hypot(dx,dy,dz);
    if(d>=radius)continue;
    const wall=d>.1&&world.physics.raycast(origin.x,origin.y,origin.z,dx/d,dy/d,dz/d,d-.05,
      obstacle=>obstacle!==b&&obstacle.userData?.type==='obstacle');
    const load=energy*(1-d/radius)**1.55*(wall?.12:1);
    const tank=v.type==='tank';
    const pressure=effect==='he'?(tank?3.35:2.2):effect==='thermo'?1.3:1;
    const loss=load*pressure*(tank?.78:1);
    v.hp=Math.max(0,v.hp-loss);
    const localX=(x-p.x)*Math.cos(v.yaw||0)-(z-p.z)*Math.sin(v.yaw||0);
    if(y-p.y<1.1||v.type==='heli'){
      const exposed=Math.abs(localX)>.8||v.type==='heli';
      v.mobility=Math.max(0,v.mobility-load*(exposed?.85:.22));
    }
    if(!v.hp){
      v.mesh.traverse(o=>o.material?.color?.multiplyScalar(.25));
      const a=v.driver||v.crew;
      if(a?.alive){
        const shock=Math.min(1650,load*.32);
        if(a===world.player)world._damagePlayer(a,shock,0,'thorax',origin.x,origin.z,owner,'blast');
        else world._damageEnemy(a,shock,0,'thorax',owner===world.player,'blast',owner);
      }
    }
    if((owner===world.player||v.driver===world.player)&&loss>=1)
      world._hint?.(v.name+' · 结构 −'+Math.round(loss)+' · '+(v.hp?Math.ceil(v.hp):'摧毁'),v.hp?'y':'r');
  }
}
