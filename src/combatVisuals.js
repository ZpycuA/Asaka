// Both character rigs use the same local wrist origin. Meshes follow their parent joints.
export function glove(T,side){
  const hand=new T.Group();
  const mat=new T.MeshStandardMaterial({color:0x353936,roughness:.91});
  function part(x,y,z,w,h,d,tilt=0){
    const piece=new T.Mesh(new T.BoxGeometry(w,h,d),mat);
    piece.position.set(x,y,z);
    piece.rotation.z=tilt;
    hand.add(piece);
    return piece;
  }
  part(0,0,0,.05,.095,.091);
  part(-side*.026,.032,-.031,.039,.032,.071,side*.55);
  for(let i=0;i<4;i++)part(-side*.034,.03-.022*i,-.043,.064-.005*i,.019,.03,side*.09);
  part(side*.006,-.012,.087,.07,.081,.11);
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
