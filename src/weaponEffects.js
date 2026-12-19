// Tuning values per 10,000 attempted shots. They describe the fictional inventory.
const rates={rev357:.4,sr762:.6,sg12:1,ak762:1.2,p9:1.6,p45:2,ar556:2.2,mk18:2.6,smg9:3,smg45:3.4,lmg556:4,vss9:4.6};
export function failureChance(w,heat){
  const {def,item}=w;
  if(!def || def.laserWeapon || def.launcher || def.melee || def.ammoType==='moment_hv')return 0;
  const wear=item?.durMax>0?1-Math.min(1,(item.dur??item.durMax)/item.durMax):0;
  return Math.min(.0018,(rates[item?.defId||def.id]??2)/10000*(1+2*wear**2+Math.max(0,heat-25)/40));
}
export function checkAction(w,states,t,rng=Math.random){
  const key=w.item||w;
  if(key.stoppage)return key.stoppage;
  const state=states.get(key)||{heat:0,t};
  state.heat=Math.max(0,state.heat-Math.max(0,t-state.t)*5);
  state.t=t;
  states.set(key,state);
  if(rng()<failureChance(w,state.heat)){
    key.stoppage=w.def.feed==='cylinder'?'转轮阻滞':rng()<.55?'供弹受阻':'闭锁不到位';
    return key.stoppage;
  }
  state.heat=Math.min(90,state.heat+1);
  return null;
}

// One exposure per shot and actor. Distance is to the nearest point on the body axis.
export function fragmentBurst(w,owner,x,y,z,exposed,rng=Math.random){
  for(const a of [w.player,...w.enemies]){
    if(!a?.alive||!a.body||exposed.has(a))continue;
    const b=a.body,p=b.position,h=b.halfH*.74;
    const dx=p.x-x,dz=p.z-z,dy=Math.max(p.y-h,Math.min(y,p.y+h))-y;
    const d=Math.hypot(dx,dy,dz);
    if(d>=1.85)continue;
    if(d>.08 && w.physics.raycast(x,y,z,dx/d,dy/d,dz/d,d-.04,q=>q.userData?.type==='obstacle'))continue;
    exposed.add(a);
    const scale=1-d/1.85,part=y<p.y-.35?'legs':'larm',energy=18+52*scale;
    if(a===w.player)w._damagePlayer(a,energy,0,part,x,z,owner,'fragment');
    else w._damageEnemy(a,energy,0,part,owner===w.player,'fragment',owner);
    if(a.alive && rng()<.16*scale)a.status?.addWound(part,1);
  }
}

// A fixed ring of camera-facing quads. Motion, drag, gravity, cooling and
// opacity are evaluated in the shaders. No per-particle scene nodes or timers.
export function weaponCloud(T,w){
  const count=512,geo=new T.InstancedBufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,1,-1,0,1,1,0,-1,1,0],3));
  geo.setIndex([0,1,2,2,3,0]);geo.instanceCount=count;
  function attr(id){
    const a=new T.InstancedBufferAttribute(new Float32Array(count*4),4);
    geo.setAttribute(id,a);return a;
  }
  const origin=attr('origin'),motion=attr('motion'),params=attr('params');
  const clock={value:0};
  const mat=new T.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{clock},
    vertexShader:`
    uniform float clock;
    attribute vec4 origin,motion,params;
    varying vec4 data;
    varying vec2 uv0;
    void main(){
      float age=clock-origin.w;
      float t=age/max(.001,motion.w);
      if(motion.w<=0.||t>=1.||t<0.){gl_Position=vec4(2.,2.,2.,1.);return;}
      float kind=params.x;
      bool haze=kind==0.||kind==3.;
      float drag=haze?5.:params.w;
      vec3 p=origin.xyz+motion.xyz*((1.-exp(-drag*age))/drag);
      p.y+=haze?.46*age:-4.9*age*age;
      vec4 v=modelViewMatrix*vec4(p,1.);
      vec2 vel=(modelViewMatrix*vec4(motion.xyz,0.)).xy;
      float a=params.z+age*2.;
      if(!haze && kind!=4.)a=atan(vel.y-9.8*age,vel.x)+params.z*t;
      vec2 q=position.xy;
      if(!haze && kind!=4.)q.y*=kind==1.?.048:.09;
      float r=params.y*(haze?.22+1.5*t:kind==4.?.1+t:1.-.48*t);
      v.xy+=mat2(cos(a),sin(a),-sin(a),cos(a))*q*r;
      gl_Position=projectionMatrix*v;
      uv0=position.xy;data=vec4(t,kind,params.z,1.);
    }`,
    fragmentShader:`
    varying vec4 data;
    varying vec2 uv0;
    void main(){
      float r=length(uv0),t=data.x,k=data.y;
      float alpha=(1.-smoothstep(.08,1.,r))*(1.-t);
      vec3 rgb=vec3(.9,.96,1.);
      if(k==0.||k==3.){
        float swirl=sin(uv0.x*12.+data.z+t*4.)*cos(uv0.y*9.-t*7.);
        alpha*= (.35+.11*swirl)*(1.-t);
        if(k==3.)rgb=mix(vec3(1.,.62,.14),vec3(.22,.21,.2),smoothstep(.0,.52,t));
      }else if(k==2.)rgb=mix(vec3(1.,.97,.67),vec3(1.,.14,.01),sqrt(t));
      else if(k==4.)alpha=(1.-smoothstep(.0,.13,abs(r-.82)))*.47*(1.-t);
      else alpha*=.6+.4*cos(t*19.+data.z);
      gl_FragColor=vec4(rgb,alpha);
      #include <colorspace_fragment>
    }`});
  const mesh=new T.Mesh(geo,mat);
  mesh.frustumCulled=false;mesh.visible=false;
  w.engine.renderer.scene.add(mesh);
  let slot=0,end=0;
  function emit(x,y,z,vx,vy,vz,life,kind,r,drag){
    origin.setXYZW(slot,x,y,z,w.time);
    motion.setXYZW(slot,vx,vy,vz,life);
    params.setXYZW(slot,kind,r,(Math.random()-.5)*6,drag);
    slot=(slot+1)%count;
    end=Math.max(end,w.time+life);
  }
  return {
    burst(x,y,z,nx,ny,nz,dragon,range=20){
      const rand=Math.random;
      if(!dragon)emit(x,y,z,0,.8,0,.125,4,.69,3);
      const speed=dragon?Math.min(65,range*4):1;
      for(let i=0;i<(dragon?86:43);i++){
        const haze=i%4===0;
        const forward=dragon?speed*(.32+.68*rand()):-1;
        const scatter=dragon?forward*.145:haze?4:11;
        const jitter=()=>(rand()-.5)*scatter;
        emit(x,y,z,nx*forward+jitter(),ny*forward+jitter()+(dragon?0:2.4),nz*forward+jitter(),
          haze?.52+rand()*.55:.16+rand()*.36,dragon?haze?3:2:haze?0:1,
          haze?.36+rand()*.55:dragon?.065+rand()*.21:.048+rand()*.105,dragon?4:3);
      }
      origin.needsUpdate=motion.needsUpdate=params.needsUpdate=true;
      mesh.visible=true;clock.value=w.time;
    },
    tick(){clock.value=w.time;mesh.visible=end>w.time&&!w.replayMode;},
    dispose(){mesh.removeFromParent();geo.dispose();mat.dispose();}
  };
}
