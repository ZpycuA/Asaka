// Both character rigs use the same local wrist origin. Meshes follow their parent joints.
// Wrist local axes match the existing character and viewmodel mounts.
export function glove(T,side,detailed=false){
  const hand=new T.Group();
  const fabric=new T.MeshStandardMaterial({color:0x505344,roughness:.92});
  const pad=new T.MeshStandardMaterial({color:0x202529,roughness:.68});
  const trim=new T.MeshStandardMaterial({color:0x998866,roughness:.71});
  const sphere=new T.SphereGeometry(1,detailed?12:7,detailed?9:5);
  const cube=new T.BoxGeometry(1,1,1);
  function piece(parent,geo,mat,x,y,z,w,h,d){
    const m=new T.Mesh(geo,mat);
    m.position.set(x,y,z);m.scale.set(w,h,d);parent.add(m);
    return m;
  }
  piece(hand,sphere,fabric,0,0,0,.032,.054,.064);
  piece(hand,sphere,pad,side*.018,.003,-.012,.019,.049,.041);
  piece(hand,sphere,fabric,-side*.024,.035,-.014,.024,.02,.042).rotation.y=side*.66;
  piece(hand,sphere,pad,-side*.045,.041,-.036,.015,.015,.021).rotation.y=side*.78;
  piece(hand,sphere,fabric,0,-.004,.067,.037,.045,.05);
  piece(hand,cube,pad,side*.003,0,.06,.074,.083,.026);
  if(detailed){
    piece(hand,cube,trim,side*.041,.005,.06,.003,.029,.012);
    for(let i=0;i<3;i++)piece(hand,cube,trim,side*.033,-.018+.017*i,.012,.004,.009,.002);
  }
  hand.userData.fingers=[];
  for(let i=0;i<4;i++){
    const base=new T.Group();
    base.position.set(0,.033-i*.022,-.038+Math.abs(i-1)*.004);
    hand.add(base);
    const len=[.036,.04,.037,.032][i];
    piece(base,sphere,fabric,0,0,-len*.4,.014,.0125,len*.76);
    if(detailed)piece(base,sphere,pad,side*.01,0,-.006,.009,.011,.015);
    const tip=new T.Group();
    tip.position.z=-len*.91;
    base.add(tip);
    piece(tip,sphere,pad,0,0,-len*.42,.012,.011,len*.67);
    hand.userData.fingers.push([base,tip]);
  }
  hand.userData.curl=(grip,trigger=0)=>{
    hand.userData.fingers.forEach(([base,tip],i)=>{
      const amount=i===0?grip*(.68+trigger*.32):grip;
      base.rotation.y=side*(.08+amount*(1.04+.065*i));
      tip.rotation.y=side*(.11+amount*1.22);
    });
  };
  hand.userData.curl(1);
  return hand;
}

// Single bounded instance buffer. Recycle expired slots without per-frame geometry allocation.
export class CombatParticles {
  constructor(T,scene){
    this.pool=Array.from({length:240},()=>({life:0}));
    this.next=0;
    this.obj=new T.Object3D();
    this.color=new T.Color();
    const mesh=this.mesh=new T.InstancedMesh(new T.IcosahedronGeometry(1,0),
      new T.MeshBasicMaterial({transparent:true,opacity:.76,depthWrite:false}),this.pool.length);
    mesh.frustumCulled=false;
    mesh.count=0;
    scene.add(mesh);
  }
  emit(x,y,z,kind){
    const fire=kind==='fire',thermo=kind==='thermo';
    const count=fire?3:thermo?40:28;
    for(let i=0;i<count;i++){
      const a=Math.random()*Math.PI*2;
      const smoke=i%4===0;
      const spark=!fire&&!thermo&&i%2;
      const speed=fire ? .45:spark?13:thermo?5:4;
      const p=this.pool[this.next++%this.pool.length];
      p.x=x;p.y=y;p.z=z;
      p.dx=Math.cos(a)*speed;p.dz=Math.sin(a)*speed;
      p.dy=fire?2+Math.random():spark?Math.random()*8:1+Math.random()*3;
      p.life=p.max=(smoke?1.15:fire ? .5:thermo ? .74:.34)*(.65+.6*Math.random());
      p.size=fire ? .24:spark ? .045:thermo ? .87:.6;
      p.smoke=smoke;p.spark=spark;
    }
  }
  update(dt){
    const {mesh,obj,color}=this;
    let n=0;
    for(const p of this.pool){
      if(p.life<=0 || (p.life-=dt)<=0)continue;
      const t=1-p.life/p.max;
      p.x+=p.dx*dt;p.z+=p.dz*dt;p.y+=p.dy*dt;
      if(p.spark)p.dy-=dt*15;
      obj.position.set(p.x,p.y,p.z);
      obj.rotation.set(t,t*4,p.dx*.1);
      const r=p.size*Math.sin(Math.PI*(.16+.84*t));
      obj.scale.set(r,r*(p.spark?3:1.35),r);
      obj.updateMatrix();
      mesh.setMatrixAt(n,obj.matrix);
      mesh.setColorAt(n++,color.setHex(p.smoke?0x535050:t<.25?0xffefae:t<.6?0xff882a:0xa53612));
    }
    mesh.count=n;
    if(n){mesh.instanceMatrix.needsUpdate=true;mesh.instanceColor.needsUpdate=true;}
  }
  dispose(){
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.mesh.dispose();
  }
}
