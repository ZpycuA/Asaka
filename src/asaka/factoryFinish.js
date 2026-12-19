import * as T from 'three';

// Generated once per raid. UVs use metres so a 64 m wall keeps the same
// panel pitch as the end of a loading bay.
function surface(kind){
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=256;
  const c=canvas.getContext('2d');
  const rect=(color,...box)=>{c.fillStyle=color;c.fillRect(...box);};
  rect('#dadfe1',0,0,256,256);
  if(kind==='deck'){
    for(let y=0;y<256;y+=16)for(let x=0;x<256;x+=16){
      c.save();c.translate(x+8,y+8);c.rotate((x+y)%32?.78:-.78);
      rect('#90979b',-6,-2,12,4);rect('#fff',-6,-2,12,1);c.restore();
    }
  }else if(kind==='rail'){
    for(let i=-64;i<256;i+=64){
      c.fillStyle='#3a4146';c.beginPath();c.moveTo(i,0);c.lineTo(i+33,0);
      c.lineTo(i+97,256);c.lineTo(i+64,256);c.fill();
    }
  }else{
    for(let x=0;x<256;x+=kind==='cargo'?32:64){
      rect('#98a2a9',x,0,8,256);rect('#f5fafc',x+8,0,3,256);
    }
    for(const y of [0,242]){
      rect('#838e95',0,y,256,14);
      rect('#edf3f7',0,y,256,2);
      for(let x=16;x<256;x+=32)rect('#49535a',x,y+5,4,4);
    }
  }
  let seed=2389;
  const random=()=>((seed=(seed*16807)%2147483647)/2147483647);
  for(let i=0;i<1700;i++)rect('#17222d18',random()*256,random()*256,1,random()*6);
  const map=new T.CanvasTexture(canvas);
  map.wrapS=map.wrapT=T.RepeatWrapping;
  map.colorSpace=T.SRGBColorSpace;
  return map;
}

export function factoryFinish(scene,layout){
  const textures=new Map(),parts=[];
  function beam(color,x,y,z,w,h,d,angle=0){
    parts.push({color,x,y,z,w,h,d,angle});
  }
  for(const o of layout.obstacles){
    if(o.type==='step'){
      const h=o.yMax-o.yMin;
      beam(o.color,o.x,o.yMin+h/2,o.z,o.w,h,o.d);
      beam(0xffbb47,o.x,o.yMax+.006,o.z,o.w>o.d?o.w:.06,.012,o.w>o.d?.06:o.d);
    }
  }
  // Alternating diagonal braces on the undersides, clear of the road.
  for(const x of [-8.68,-5.32]){
    for(let i=0;i<10;i++)beam(0x53707a,x,6.02,6.65+i*2.1,.15,.16,2.54,i%2?.59:-.59);
    beam(0x2d434c,x,5.29,16.1,.2,.22,21);
  }
  for(const [x,z,w,d,h] of layout.transfer.plant){
    for(let i=0;i<8;i++)beam(0x263841,x,h+.38+i*.135,z+d/2+.025,w*.83,.064,.065);
    beam(0x34454e,x,h+1.7,z,w+.08,.07,d+.08);
  }
  for(const x of [-29,-23,-17,-11,-5,5,11,17,23,29]){
    beam(0x304755,x,4.85,5.34,5.4,1.66,.1);
    for(let i=-2;i<=2;i++)beam(0x6395aa,x+i*1.04,4.85,5.4,.93,1.44,.04);
    beam(0x475965,x,4.8,5.44,5.4,.08,.04);
    beam(0xb4753b,x,3.65,5.37,5.98,.28,.1);
  }
  for(const x of [-10,10]){
    beam(0x273c46,x,1.68,55,.78,3.34,.78);
    for(const y of [.6,1,2.9])beam(0xf3a62d,x,y,55,.79,.19,.79);
  }
  const steel=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshStandardMaterial({roughness:.67,metalness:.33}),parts.length);
  const matrix=new T.Matrix4();
  parts.forEach(({color,x,y,z,w,h,d,angle},i)=>{
    matrix.makeRotationX(angle).scale(new T.Vector3(w,h,d)).setPosition(x,y,z);
    steel.setMatrixAt(i,matrix);steel.setColorAt(i,new T.Color(color));
  });
  scene.add(steel);
  steel.geometry.addEventListener('dispose',()=>{
    steel.dispose();
    textures.forEach(tex=>tex.dispose());
  });
  return (mesh,o,w,h,d)=>{
    const kind=o.type==='crate'?'cargo':o.type==='lowWall'?'rail':
      o.type==='platform'||o.type==='roof'?'deck':'panel';
    if(!textures.has(kind))textures.set(kind,surface(kind));
    mesh.material.map=textures.get(kind);
    const {normal,uv}=mesh.geometry.attributes;
    const pitch=kind==='rail'?1:kind==='deck'?1.8:3.2;
    for(let i=0;i<uv.count;i++){
      uv.setXY(i,uv.getX(i)*(normal.getX(i)?d:w)/pitch,uv.getY(i)*(normal.getY(i)?d:h)/pitch);
    }
  };
}
