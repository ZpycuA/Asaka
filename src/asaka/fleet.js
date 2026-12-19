// Positions are measured from the road / landing skid. Physics and render
// transforms are committed together only after clearance checks pass.
const clamp=(x,a,b)=>Math.max(a,Math.min(x,b));
const moveToward=(n,target,step)=>n+clamp(target-n,-step,step);
export function setupVehicle(v,slot){
  const air=v.type==='heli',tank=v.type==='tank';
  Object.assign(v,{field:true,slot,yaw:slot.yaw||0,speed:0,lift:0,fuel:100,ammo:tank?18:air?120:0,
    hpMax:v.hp,driveMax:v.mobility,hostile:!!slot.hostile,nextShot:0,waypoint:0});
  v.mass=air?3900:tank?41000:6700;
  const ammoType=tank?'he':'m62';
  v.loaded={ammoType,qty:v.ammo,queue:Array(v.ammo).fill(ammoType)};
  v.magCap=v.ammo;
  v.control=new Set();
  v.contacts=new WeakMap();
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
  const impacts=[];
  for(const b of w.physics.bodies){
    if(!b.alive||b===v.body||b===v.driver?.body||b===v.crew?.body)continue;
    if(b.userData?.ref?.vehicleSeat)continue;
    const lo=b.yMin??b.position.y-b.halfH,hi=b.yMax??b.position.y+b.halfH;
    if(y>=hi-.01||y+2.65<=lo)continue;
    if(Math.abs(x-b.position.x)>=hw+(b.halfW||b.radius)||Math.abs(z-b.position.z)>=hd+(b.halfD||b.radius))continue;
    const a=b.userData?.ref;
    if(!a?.alive||!['player','enemy'].includes(b.userData.type)||Math.abs(v.speed)<1.2)return false;
    impacts.push(a);
  }
  for(const a of impacts){
    if((v.contacts.get(a)??-1)>w.time)continue;
    v.contacts.set(a,w.time+.85);
    const b=a.body,dx=Math.sin(yaw),dz=Math.cos(yaw);
    const rel=v.speed-b.velocity.x*dx-b.velocity.z*dz;
    const impulse=rel*v.mass/(v.mass+85);
    if(impulse*v.speed<=0)continue;
    b.velocity.x+=dx*impulse;b.velocity.z+=dz*impulse;
    b.velocity.y=Math.max(b.velocity.y,Math.min(4,Math.abs(impulse)*.35));b.wake();
    const energy=Math.min(5400,.5*85*impulse**2*.63);
    const source=v.driver||v.crew;
    if(a===w.player)w._damagePlayer(a,energy,0,'legs',x,z,source,'impact');
    else w._damageEnemy(a,energy,0,'legs',source===w.player,'impact',source);
    v.speed-=85*impulse/v.mass;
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
  if(v.crew)releaseCrew(v);
  v.driver=p;v.hostile=false;w.riding=v;p.vehicleSeat=v;
  v.control.clear();
  if(v.cabin){v.mesh.visible=false;v.cabin.visible=true;}
  w.engine.cameraCtl.pitch=clamp(w.engine.cameraCtl.pitch||0,-.16,.16);
  if(w.drivePanel){w.drivePanel.hidden=false;w.drivePanel.dataset.type=v.type;}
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
  if(w.actionProcess?.isRunning?.('vehicle_reload'))w.actionProcess.cancel('离车');
  b.mask=v.seat.mask;b.ignoreGravity=v.seat.gravity;
  Object.assign(b.position,spot||{x:pos.x,z:pos.z},{y:pos.y+b.halfH+(spot ? .08 : 2.7)});
  b.wake();v.speed=0;v.driver=w.riding=p.vehicleSeat=null;
  v.control.clear();v.mesh.visible=true;
  if(v.cabin)v.cabin.visible=false;
  if(w.drivePanel)w.drivePanel.hidden=true;
  if(p.weaponGroup)p.weaponGroup.visible=true;
  if(w.fleetHud)w.fleetHud.hidden=true;
  return true;
}
export function reloadVehicle(w){
  const v=w.riding,inv=w.engine.app?.inventory;
  if(!v||!inv||v.type!=='heli'||!v.hp||v.ammo>=v.magCap||w.actionProcess.isRunning())return;
  const weapon=w.engine.content.get('weapons','saw762');
  const bins=['chest','pocket','bag'];
  w.actionProcess.start({id:'vehicle_reload',label:'更换机枪弹链',duration:weapon.reload,cancelable:true,
    onComplete(){
      if(w.riding!==v||!v.hp||!v.driver?.alive)return;
      const count=inv.consumeCompatibleAmmo(weapon,v.magCap-v.ammo,bins,v.loaded.queue);
      v.loaded.ammoType=v.loaded.queue[0]||'m62';
      v.ammo=v.loaded.qty=v.loaded.queue.length;
      w._hint(count?'补充 '+count+' 发':'随身没有 7.62×51 弹药',count?'p':'y');
    }});
}
function fire(w,v,target){
  if(v.driver && w.actionProcess?.isRunning?.('vehicle_reload'))return;
  if(!v.loaded.queue.length||v.nextShot>w.time||v.jammedUntil>w.time)return;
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
  const hit=w.physics.raycast(p.x,y,p.z,dx,dy,dz,145,b=>b!==v.body && b!==v.driver?.body && b!==v.crew?.body,true);
  if(target && hit?.body!==target.body && !(w.riding && hit?.body===w.riding.body))return;
  const t=Math.min(hit?.t??145,dy<-.001?-y/dy:145),x=p.x+dx*t,z=p.z+dz*t,h=y+dy*t;
  const ammo=v.loaded.queue.shift();
  v.loaded.ammoType=v.loaded.queue[0]||ammo;
  v.nextShot=w.time+(air ? .16:3.8);
  v.ammo=v.loaded.qty=v.loaded.queue.length;
  const owner=v.driver||v.crew||v;
  if(v.driver)w.combatLog?.push({type:'shot_fired',t:w.time,weapon:v.name,pellets:1,ammo});
  w.emitSound?.('malignant',1,120,p.x,p.z,v.driver?'player':'enemy',owner.spec?.faction||'player');
  if(air){
    const round=w.engine.content.get('ammo',ammo);
    w._playSFXAt('shot',p.x,p.z,{volume:.8});
    const weapon=w.engine.content.get('weapons','saw762');
    w._raycastBullet(owner,p.x,y,p.z,dx,dy,dz,.0005*round.massG*round.v0**2,145,weapon,round,!!v.driver,1,
      round.glassfiber?{exposed:new Set(),burst:0,dragon:false}:null);
    return;
  }
  if(v.crew)w._recordReplayShot?.(owner,x,h,z,hit?.body===w.player.body);
  w._playSFXAt('shot',p.x,p.z,{volume:.8});
  w._spawnTracerFlight(p.x,y,p.z,x,h,z,0xffba5d,Math.max(.04,t/160),()=>{
    if(!w.running||w.replayMode)return;
    w._spawnSpark(x,h,z);
    w._explodeProjectile({pos:{x,y:h,z},owner,effect:'he',def:{effect:'he'},radius:5,damage:5400});
  });
}
export function fleetTick(w,dt){
  for(const v of w.fleet){
    const p=v.mesh.position,air=v.type==='heli',pilot=v.driver;
    const live=v.hp>0&&v.fuel>0&&v.mobility>0;
    const online=live && !(air && v.hostile && (w.raidDirector?.radar||w.raidDirector?.powered)) && !(v.jammedUntil>w.time);
    if(v.crew){
      const a=v.crew;
      if(!a.alive||a.isDownedState||a.status.isDowned()||!v.hp)releaseCrew(v);
      else if(a.status.isDead())w._killEnemy(a,0,0,a._lastDamageSource===w.player);
    }
    if(pilot&&!pilot.alive){dismount(w,true);continue;}
    if(!online)v.lockAt=null;
    let throttle=0,turn=0,lift=0;
    if(pilot && !pilot.status?.isDowned()){
      const input=w.engine.input,m=input.getMoveVector();
      const key=id=>Number(v.control.has(id));
      throttle=key('forward')-key('back')||-m.z;
      turn=key('right')-key('left')||m.x;
      if(key('brake')){v.speed=moveToward(v.speed,0,dt*16);throttle=0;}
      lift=(input.isActive('jump')?1:0)-(input.isActive('crouch')?1:0);
      lift=key('rise')-key('descend')||lift;
      if((input.isActive('fire')||key('fire'))&&v.hp)fire(w,v);
      if(v.turret)v.turret.rotation.y=Math.PI-w.engine.cameraCtl.yaw-v.yaw;
    }else if(v.hostile && online && (w.raidDirector?.alarmSent || !air)){
      const path=v.slot.route,[x,z]=path[v.waypoint];
      const error=Math.atan2(x-p.x,z-p.z)-v.yaw;
      turn=-clamp(Math.atan2(Math.sin(error),Math.cos(error))*2,-1,1);
      throttle=Math.cos(error)>.7?.45:0;
      if(Math.hypot(x-p.x,z-p.z)<4)v.waypoint=(v.waypoint+1)%path.length;
      if(air)lift=clamp((14-p.y)*.5,-1,1);
      const dist=Math.hypot(w.player.body.position.x-p.x,w.player.body.position.z-p.z);
      const target=w.player.body.position;
      const dy=target.y-p.y-1.8,len=Math.hypot(dist,dy);
      const sees=w.player.alive && dist<(air&&!v.radar?16:48) && len>.1 &&
        !w.physics.raycast(p.x,p.y+1.8,p.z,(target.x-p.x)/len,dy/len,(target.z-p.z)/len,len,
          b=>b!==v.body && b!==w.riding?.body && b.userData?.type==='obstacle');
      if(sees){
        if(v.lockAt==null){
          v.lockAt=w.time+(air?1.7:2.4);
          w._hint(v.name+'正在瞄准 · 寻找遮挡','r');
        }
        if(w.time>=v.lockAt)fire(w,v,w.player);
      }else v.lockAt=null;
    }
    const active=pilot || v.hostile&&(!air||w.raidDirector?.alarmSent);
    v.speed=moveToward(v.speed,online?throttle*(air?17:v.type==='tank'?8:13):0,dt*(throttle?5:9));
    const yaw=v.yaw-(online?turn:0)*dt*(v.type==='truck'?Math.min(1,Math.abs(v.speed)/3)*Math.sign(v.speed):1.18);
    const oldYaw=v.yaw;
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
    if(pilot){
      w.engine.cameraCtl.yaw-=v.yaw-oldYaw;
      if(v.wheel)v.wheel.rotation.z=turn*1.12;
    }
    if(v.crew){
      const b=v.crew.body;
      Object.assign(b.position,{x:p.x,y:p.y+b.halfH,z:p.z});
      b.velocity.x=b.velocity.y=b.velocity.z=0;v.crew.angle=Math.PI/2-v.yaw;
    }
    if(v.tailRotor&&live&&active)v.tailRotor.rotation.x-=dt*37;
    if(v.cannon){
      v.cannon.position.z=-.42*clamp((v.nextShot-w.time-3.4)/.4,0,1);
      if(pilot)v.cannon.rotation.x=-clamp(w.engine.cameraCtl.pitch,-.22,.46);
    }
    if(!pilot)continue;
    if(!v.hp && (!air || p.y<=.3 || v.lift===0 && !canDrive(w,v,p.x,p.y-.1,p.z,v.yaw))){
      dismount(w,true);
      w._hint?.('载具结构损毁，已撤离','r');
      continue;
    }
    seat(w,v);
    if(!w.fleetHud){
      w.fleetHud=document.createElement('button');
      w.fleetHud.className='fleet-hud';w.fleetHud.onclick=()=>dismount(w);
      document.getElementById('hud').append(w.fleetHud);
      installControls(w);
    }
    const text=[v.name,Math.round(v.speed*3.6)+' km/h',air?Math.round(p.y)+' m':'',
      '结构 '+Math.ceil(v.hp/v.hpMax*100)+'%','油 '+Math.ceil(v.fuel)+'%',v.type==='truck'?'':(air?v.loaded.ammoType.toUpperCase()+' ':'HE ')+v.ammo,
      !v.hp?'车体失能':!live?'传动失效':!online?'干扰':v.nextShot>w.time?'装填 '+(v.nextShot-w.time).toFixed(1):'','离车'].filter(Boolean).join(' · ');
    if(w.fleetHud.textContent!==text)w.fleetHud.textContent=text;
    w.fleetHud.hidden=false;
  }
}
export function vehicleCamera(w,ctl){
  const v=w.riding,p=v.mesh.position;
  const height=v.type==='tank'?2.14:v.type==='heli'?1.74:2.05;
  const offset=v.type==='truck'?1.87:v.type==='heli'?1.35:.3;
  const x=p.x+Math.sin(v.yaw)*offset,z=p.z+Math.cos(v.yaw)*offset;
  ctl.setBob?.(0,0);
  ctl.follow(x,p.y+height,z);
  if(v.cabin){
    v.cabin.position.set(x,p.y+height,z);
    v.cabin.rotation.y=v.type==='tank'?Math.PI-ctl.yaw:v.yaw;
  }
}

function installControls(w){
  const el=w.drivePanel=document.createElement('div');
  el.className='drive-pad';el.dataset.type=w.riding.type;
  for(const [key,label] of Object.entries({load:'装填',left:'左转',right:'右转',forward:'前进',back:'倒车',brake:'刹车',rise:'升空',descend:'下降',fire:'开火'})){
    const b=document.createElement('button');
    b.textContent=label;b.dataset.act=key;
    b.onpointerdown=e=>{
      e.preventDefault();e.stopPropagation();
      if(!w.riding)return;
      if(key==='load'){reloadVehicle(w);return;}
      b.setPointerCapture(e.pointerId);w.riding.control.add(key);
    };
    b.onpointerup=b.onpointercancel=b.onlostpointercapture=e=>{
      e.stopPropagation();w.riding?.control.delete(key);
    };
    el.append(b);
  }
  document.getElementById('hud').append(el);
  const release=()=>w.riding?.control.clear();
  window.addEventListener('blur',release);
  w.removeDrivePanel=()=>{window.removeEventListener('blur',release);el.remove();};
}

export function mountCrew(v,a){
  v.crew=a;a.vehicleSeat=v;
  a.seatMask=a.body.mask;a.body.mask=0;a.body.ignoreGravity=true;
  a.mesh.visible=false;
  if(v.occupant)v.occupant.visible=true;
}
export function releaseCrew(v){
  const a=v.crew;
  if(!a)return;
  if(v.occupant)v.occupant.visible=false;
  v.crew=a.vehicleSeat=null;v.hostile=false;
  a.body.mask=a.seatMask;a.body.ignoreGravity=false;
  a.body.position.x=v.mesh.position.x+v.body.halfW+1.4;
  a.body.position.z=v.mesh.position.z;
  a.body.wake();a.mesh.visible=true;
}

// Intersect the actual viewing slit in vehicle space, independent of the
// axis-aligned hull used for navigation. Only residual energy reaches the crew.
export function crewImpact(w,v,origin,dir,energy,pen,owner){
  const a=v.driver||v.crew;
  if(!a?.alive||a===owner)return false;
  if(!v.hp && v.driver){
    w._damagePlayer(a,energy,pen,'thorax',origin.x,origin.z,owner);
    return true;
  }
  if(!v.port)return false;
  const c=Math.cos(v.yaw),s=Math.sin(v.yaw),p=v.mesh.position;
  const forward=dir.x*s+dir.z*c;
  if(forward>=-.05)return false;
  const t=(v.port.z-(origin.x-p.x)*s-(origin.z-p.z)*c)/forward;
  if(t<0)return false;
  const x=(origin.x+dir.x*t-p.x)*c-(origin.z+dir.z*t-p.z)*s;
  const y=origin.y+dir.y*t-p.y;
  if(Math.abs(x)>v.port.w||Math.abs(y-v.port.y)>v.port.h)return false;
  const cost=Math.min(v.glassHP,energy);
  v.glassHP-=cost;
  if(!v.glassHP && v.glass)v.glass.visible=false;
  if(energy<=cost)return true;
  if(Math.abs(x)>.30)return false;
  const part=y>v.port.y-.09?'head':'thorax';
  if(a===w.player)w._damagePlayer(a,energy-cost,pen,part,origin.x,origin.z,owner);
  else w._damageEnemy(a,energy-cost,pen,part,owner===w.player,'ballistic',owner);
  return true;
}
