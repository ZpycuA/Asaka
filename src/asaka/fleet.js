// Positions are measured from the road / landing skid. Physics and render
// transforms are committed together only after clearance checks pass.
const clamp=(x,a,b)=>Math.max(a,Math.min(x,b));
const moveToward=(n,target,step)=>n+clamp(target-n,-step,step);
export function setupVehicle(v,slot){
  const air=v.type==='heli',tank=v.type==='tank';
  Object.assign(v,{field:true,slot,yaw:slot.yaw||0,speed:0,lift:0,fuel:100,ammo:tank?18:air?120:0,
    hpMax:v.hp,driveMax:v.mobility,hostile:!!slot.hostile,nextShot:0,waypoint:0});
  commit(v,v.mesh.position.x,v.mesh.position.y,v.mesh.position.z,v.yaw);
}
function extent(v,yaw){
  const a=Math.abs(Math.cos(yaw)),b=Math.abs(Math.sin(yaw));
  return [(a*v.width+b*v.length)/2,(b*v.width+a*v.length)/2];
}
function commit(v,x,y,z,yaw){
  const body=v.body;
  v.mesh.position.set(x,y,z);v.mesh.rotation.y=yaw;v.yaw=yaw;
  body.position.x=x;body.position.z=z;body.position.y=y+1.3;
  body.yMin=y;body.yMax=y+2.6;
  [body.halfW,body.halfD]=extent(v,yaw);
}
export function canDrive(w,v,x,y,z,yaw){
  const [hw,hd]=extent(v,yaw),edge=w.mapSpec.size/2-1;
  if(Math.abs(x)+hw>edge||Math.abs(z)+hd>edge||y<0||y>32)return false;
  for(const b of w.physics.bodies){
    if(!b.alive||b===v.body||b===v.driver?.body)continue;
    const lo=b.yMin??b.position.y-b.halfH,hi=b.yMax??b.position.y+b.halfH;
    if(y>=hi-.01||y+2.65<=lo)continue;
    if(Math.abs(x-b.position.x)<hw+(b.halfW||b.radius)&&Math.abs(z-b.position.z)<hd+(b.halfD||b.radius))return false;
  }
  return true;
}
export function nearestVehicle(w){
  if(!w.player?.body||!w.fleet)return null;
  const b=w.player.body;
  let best=null,d=3;
  for(const v of w.fleet||[]){
    if(v.driver||!v.hp||v.hostile&&!(v.jammedUntil>w.time))continue;
    const p=v.mesh.position;
    if(Math.abs(p.y-b.footY)>1.1)continue;
    const dist=Math.hypot(Math.max(0,Math.abs(p.x-b.position.x)-v.body.halfW),Math.max(0,Math.abs(p.z-b.position.z)-v.body.halfD));
    if(dist<d){best=v;d=dist;}
  }
  return best;
}
export function board(w,v){
  const p=w.player,b=p.body;
  if(!v||!p.alive||w.riding||p._controllingDrone||p.status?.isDowned()||v!==nearestVehicle(w))return false;
  w.actionProcess.cancel('登车');
  v.driver=p;v.hostile=false;w.riding=v;
  v.seat={mask:b.mask,gravity:b.ignoreGravity};
  b.mask=0;b.ignoreGravity=true;
  p.ads=false;p._adsToggled=false;p._throwAiming=false;
  w.engine.cameraCtl.yaw=Math.PI-v.yaw;
  w._hint(v.type==='heli'?'前后飞行 · 左右偏航 · 跳跃升高 · 蹲下降低 · 落地再离机':'前后加减速 · 左右转向 · 互动离车','p');
  seat(w,v);return true;
}
function seat(w,v){
  const p=v.driver,b=p.body,pos=v.mesh.position;
  Object.assign(b.position,{x:pos.x,y:pos.y+b.halfH,z:pos.z});
  b.velocity.x=b.velocity.y=b.velocity.z=0;
  p.angle=w.engine.cameraCtl.yaw;
  if(p.weaponGroup)p.weaponGroup.visible=false;
}
export function dismount(w,force=false){
  const v=w.riding;
  if(!v)return false;
  const pos=v.mesh.position,p=v.driver,b=p.body;
  if(!force && (pos.y>.3||Math.abs(v.speed)>1.6)){w._hint('落地并停车后离开','y');return false;}
  let spot;
  for(let r=1;r<=5&&!spot;r++){
    for(const [dx,dz] of [[1,0],[-1,0],[0,-1],[0,1]]){
      const x=pos.x+dx*(v.body.halfW+r),z=pos.z+dz*(v.body.halfD+r);
      if(Math.max(Math.abs(x),Math.abs(z))>w.mapSpec.size/2-1)continue;
      if(!w._pointBlocked(x,pos.y+.4,z,.6)&&!w._pointBlocked(x,pos.y+1.6,z,.6)){
        spot={x,z};break;
      }
    }
  }
  if(!spot&&!force){w._hint('出口被挡住了','y');return false;}
  b.mask=v.seat.mask;b.ignoreGravity=v.seat.gravity;
  Object.assign(b.position,spot||{x:pos.x,z:pos.z},{y:pos.y+b.halfH+(spot ? .08 : 2.7)});
  b.wake();v.speed=0;v.driver=w.riding=null;
  if(p.weaponGroup)p.weaponGroup.visible=true;
  if(w.fleetHud)w.fleetHud.hidden=true;
  return true;
}
function fire(w,v,target){
  if(!v.ammo||v.nextShot>w.time||v.jammedUntil>w.time)return;
  const p=v.mesh.position,air=v.type==='heli';
  const y=p.y+(air?1.38:2.13);
  let aim=target?.body.position;
  if(!target){
    // Pick the point under the reticle, then cast from the weapon. A wall
    // between the barrel and the camera target still stops the shot.
    const c=w.engine.cameraCtl,eye=c.camera?.position;
    if(eye){
      const dx=Math.sin(c.yaw)*Math.cos(c.pitch),dy=Math.sin(c.pitch),dz=-Math.cos(c.yaw)*Math.cos(c.pitch);
      const contact=w.physics.raycast(eye.x,eye.y,eye.z,dx,dy,dz,155,b=>b!==v.body&&b!==v.driver?.body,true);
      const d=Math.min(contact?.t??155,dy<-.001?-eye.y/dy:155);
      aim={x:eye.x+dx*d,y:eye.y+dy*d,z:eye.z+dz*d};
    }
  }
  const yaw=aim?Math.atan2(aim.x-p.x,aim.z-p.z):Math.PI-w.engine.cameraCtl.yaw;
  const pitch=aim?Math.atan2(aim.y-y,Math.hypot(aim.x-p.x,aim.z-p.z)):w.engine.cameraCtl.pitch;
  if(v.turret)v.turret.rotation.y=yaw-v.yaw;
  const dx=Math.sin(yaw)*Math.cos(pitch),dz=Math.cos(yaw)*Math.cos(pitch),dy=Math.sin(pitch);
  const hit=w.physics.raycast(p.x,y,p.z,dx,dy,dz,145,b=>b!==v.body && b!==v.driver?.body,true);
  if(target && hit?.body!==target.body && !(w.riding && hit?.body===w.riding.body))return;
  const t=Math.min(hit?.t??145,dy<-.001?-y/dy:145),x=p.x+dx*t,z=p.z+dz*t,h=y+dy*t;
  v.nextShot=w.time+(air?.16:3.8);v.ammo--;
  w._playSFXAt('shot',p.x,p.z,{volume:.8});
  w._spawnTracerFlight(p.x,y,p.z,x,h,z,0xffba5d,Math.max(.04,t/160),()=>{
    if(!w.running||w.replayMode)return;
    w._spawnSpark(x,h,z);
    if(!air)w._explodeProjectile({pos:{x,y:h,z},owner:v.hostile?v:w.player,effect:'he',def:{effect:'he'},radius:5,damage:5400});
    else if(hit?.body===w.player.body)w._damagePlayer(w.player,260,2,'thorax',p.x,p.z,v);
    else if(hit?.body?.userData?.type==='enemy')w._damageEnemy(hit.body.userData.ref,720,3,hit.part||'thorax',!v.hostile,'ballistic',v.hostile?v:w.player);
    else if(hit?.body?.userData?.vehicle)w._vehicleImpact(hit.body.userData.vehicle,hit.point,720);
  });
}
export function fleetTick(w,dt){
  for(const v of w.fleet){
    const p=v.mesh.position,air=v.type==='heli',pilot=v.driver;
    const live=v.hp>0&&v.fuel>0&&v.mobility>0;
    const online=live && !(air && v.hostile && (w.raidDirector?.radar||w.raidDirector?.powered)) && !(v.jammedUntil>w.time);
    if(pilot&&(!pilot.alive||pilot.status?.isDowned()||!v.hp)){dismount(w,true);continue;}
    if(!online)v.lockAt=null;
    let throttle=0,turn=0,lift=0;
    if(pilot){
      const input=w.engine.input,m=input.getMoveVector();
      throttle=-m.z;turn=m.x;
      lift=(input.isActive('jump')?1:0)-(input.isActive('crouch')?1:0);
      if(input.isActive('fire')&&v.hp)fire(w,v);
      if(v.turret)v.turret.rotation.y=Math.PI-w.engine.cameraCtl.yaw-v.yaw;
    }else if(v.hostile && online && w.raidDirector?.alarmSent){
      const path=v.slot.route,[x,z]=path[v.waypoint];
      const error=Math.atan2(x-p.x,z-p.z)-v.yaw;
      turn=-clamp(Math.atan2(Math.sin(error),Math.cos(error))*2,-1,1);
      throttle=Math.cos(error)>.7?.45:0;
      if(Math.hypot(x-p.x,z-p.z)<4)v.waypoint=(v.waypoint+1)%path.length;
      if(air)lift=clamp((14-p.y)*.5,-1,1);
      const dist=Math.hypot(w.player.body.position.x-p.x,w.player.body.position.z-p.z);
      if(w.player.alive && dist<(air&&!v.radar?16:48)){
        if(v.lockAt==null){
          v.lockAt=w.time+(air?1.7:2.4);
          w._hint(v.name+'正在瞄准 · 寻找遮挡','r');
        }
        if(w.time>=v.lockAt)fire(w,v,w.player);
      }else v.lockAt=null;
    }
    const active=pilot || v.hostile&&w.raidDirector?.alarmSent;
    v.speed=moveToward(v.speed,online?throttle*(air?17:v.type==='tank'?8:13):0,dt*(throttle?5:9));
    const yaw=v.yaw-(online?turn:0)*dt*(v.type==='truck'?Math.min(1,Math.abs(v.speed)/3)*Math.sign(v.speed):1.18);
    if(active&&live)v.fuel=Math.max(0,v.fuel-dt*(.025+Math.abs(v.speed)*.012+(air?.19:0)));
    if(v.rotor&&live&&active)v.rotor.rotation.y+=dt*23;
    if(air){
      v.lift=moveToward(v.lift,online?lift*5:-8,dt*6);
      const y=clamp(p.y+v.lift*dt,0,32);
      if(canDrive(w,v,p.x,y,p.z,v.yaw))commit(v,p.x,y,p.z,v.yaw);
      else v.lift=0;
    }
    if(v.speed||yaw!==v.yaw){
      const x=p.x+Math.sin(yaw)*v.speed*dt,z=p.z+Math.cos(yaw)*v.speed*dt;
      if(canDrive(w,v,x,p.y,z,yaw)){
        commit(v,x,p.y,z,yaw);
        for(const wheel of v.wheels||[])wheel.rotation.x+=v.speed*dt/.47;
      }else{
        if(Math.abs(v.speed)>5)v.hp=Math.max(0,v.hp-v.speed**2*3);
        v.speed=0;
        if(!pilot&&v.slot.route)v.waypoint=(v.waypoint+1)%v.slot.route.length;
      }
    }
    if(v.tailRotor&&live&&active)v.tailRotor.rotation.x-=dt*37;
    if(v.cannon){
      v.cannon.position.z=-.42*clamp((v.nextShot-w.time-3.4)/.4,0,1);
      if(pilot)v.cannon.rotation.x=-clamp(w.engine.cameraCtl.pitch,-.22,.46);
    }
    if(!pilot)continue;
    seat(w,v);
    if(!w.fleetHud){
      w.fleetHud=document.createElement('button');
      w.fleetHud.className='fleet-hud';w.fleetHud.onclick=()=>dismount(w);
      document.getElementById('hud').append(w.fleetHud);
    }
    const text=[v.name,Math.round(v.speed*3.6)+' km/h',air?Math.round(p.y)+' m':'',
      '结构 '+Math.ceil(v.hp/v.hpMax*100)+'%','油 '+Math.ceil(v.fuel)+'%',v.type==='truck'?'':'弹 '+v.ammo,
      !live?'传动失效':!online?'干扰':'','离车'].filter(Boolean).join(' · ');
    if(w.fleetHud.textContent!==text)w.fleetHud.textContent=text;
    w.fleetHud.hidden=false;
  }
}
export function vehicleCamera(w,ctl){
  const p=w.riding.mesh.position,dx=-Math.sin(ctl.yaw),dz=Math.cos(ctl.yaw);
  const hit=w.physics.raycast(p.x,p.y+2.7,p.z,dx,.34,dz,10,b=>b.userData?.type==='obstacle'&&b!==w.riding.body);
  const d=Math.max(.1,Math.min(9,(hit?.t??10)*.94-.45));
  ctl.follow(p.x+dx*d,p.y+2.7+.34*d,p.z+dz*d);
}
