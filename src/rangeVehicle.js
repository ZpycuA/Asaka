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
