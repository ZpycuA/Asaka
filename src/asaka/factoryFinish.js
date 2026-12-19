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

// Group decorative steel by geometry; only the plant footprints in transferLayout
// block movement. Markings and painted signs are intentionally unlit.
export function industrialPlant(scene,layout){
  const plant=layout.plant;
  if(!plant)return;
  const steel=[],round=[],glow=[],iron=0x364854,paint=0xe3a134,pipe=0xb5bfc1;
  const slab=(...v)=>steel.push(v);
  const drum=(tone,x,y,z,r,h,axis=0)=>round.push([tone,x,y,z,r,h,r,axis]);
  for(const [x,z,r,h] of plant.tanks){
    drum(0x8fa3aa,x,h/2,z,r,h);
    for(const y of [.25,h*.35,h*.7,h-.3])drum(iron,x,y,z,r+.07,.14);
    drum(paint,x,h*.74,z,r+.05,.52);
    drum(iron,x,h+.25,z,r*.28,.5);
    for(let i=0;i<16;i++){
      const a=i*Math.PI/8;
      slab(iron,x+Math.sin(a)*r,h+.5,z+Math.cos(a)*r,.08,1,.08);
    }
    for(let i=0;i<h;i+=.45)slab(paint,x,i,z+r+.08,.76,.06,.15);
    for(const s of [-1,1])slab(iron,x+s*.4,h/2,z+r+.07,.07,h+.4,.12);
  }
  for(const [x,z,h] of plant.stacks){
    drum(0x9eaaa9,x,h/2,z,1.52,h);
    for(let i=0;i<3;i++)drum(0xa14432,x,h-i*4-1,z,1.54,2);
    drum(iron,x,h+.09,z,1.6,.2);
    glow.push([0xff5738,x,h+.3,z,.36,.3,.36]);
  }
  for(const [x,z] of plant.cranes){
    for(const dx of [-8,8]){
      slab(paint,x+dx,6,z,.94,12,1.6);
      slab(iron,x+dx,.45,z,2,.9,4.5);
    }
    slab(paint,x,11.8,z,23,1.6,1.8);
    slab(iron,x,10.88,z,23,.24,2);
    slab(iron,x-3,10.38,z,3,.9,2.6);
    for(const s of [-1,1])slab(iron,x-3+s*.5,8.5,z,.05,4,.05);
    slab(paint,x-3,6.55,z,1.4,.45,.74);
    slab(0x416579,x+6,10,z,2.35,1.76,2.5);
  }
  for(const z of [-88,-81]){
    for(let i=-78;i<=78;i++)slab(0x51443a,i,.035,z,.22,.07,2.7);
    for(const s of [-1,1])slab(iron,0,.09,z+s*.82,158,.09,.09);
  }
  for(const [x,z,w] of plant.conveyors){
    slab(iron,x,.62,z,w,1.24,2);
    for(let i=-w/2+.2;i<w/2;i+=.38)drum(pipe,x+i,1.26,z,.15,2,1);
    for(let i=-4;i<=4;i+=4){
      slab(paint,x+i,3.4,z,.6,.58,3.6);
      slab(iron,x+i,4.95,z,.25,2.9,.25);
      glow.push([0x98edf2,x+i,3.085,z,.18,.09,2]);
    }
  }
  for(const z of [-37,-26,-13,-2]){
    for(const offset of [0,.55,1.1])drum(offset?pipe:paint,0,5.82,z+offset,.18,63,2);
    for(let x=-27;x<32;x+=9)slab(iron,x,6.15,z+.5,.24,1.2,2.1);
  }
  for(const x of [-16,16])for(let i=0;i<10;i++)slab(0xf5d67f,x,.025,71-i*6,.15,.04,3);
  for(const x of [67,73])slab(0xf6edc4,x,.02,82,.7,.04,8);
  slab(0xf6edc4,70,.02,82,6,.04,.7);
  // Inspection galleries, trunk pipes and bay markings match the physical decks.
  for(const side of [-1,1]){
    const x=112*side;
    for(let z=-54;z<=54;z+=9){
      slab(paint,x+side*12.6,6.8,z,.34,6.2,.38);
      glow.push([0xc7f5ff,x+side*12.3,7.6,z,.18,.18,5.8]);
      for(const offset of [-1,1]){
        slab(iron,x+offset*5.7,6.44,z,.38,.55,.62);

        slab(0xf7be54,x+offset*2.4,.018,z,.12,.025,4);
      }
    }
    for(let k=0;k<3;k++){
      drum(k===1?paint:pipe,x+side*(10+k),9.2,0,.29,114,1);
      for(let z=-54;z<=54;z+=9)drum(iron,x+side*(10+k),9.2,z,.36,.22,1);
    }
    for(const sign of [-1,1]){
      for(const y of [3.22,6.54])slab(iron,x+sign*5.75,y,0,.21,.29,51);
      for(const z of [-48,48])slab(iron,x+sign*9.6,3.18,z,.29,.38,20);
    }
    for(let z=-126;z<132;z+=6)slab(0xe4e1b9,side*132,.02,z,.14,.03,3);
    for(let i=0;i<20;i++)slab(0xe5b138,side*(i*3+3),.02,-96,1.8,.03,.14);
  }
  for(let x=-38;x<=38;x+=4)glow.push([0x8ddfe5,x,3.26,-107,.99,.08,.19]);
  for(const t of layout.raid.terminals){
    slab(iron,t.x,t.y+.76,t.z,1,1.52,.52);
    glow.push([0x60faca,t.x,t.y+1.16,t.z+.27,.78,.42,.04]);
    slab(paint,t.x,t.y+.68,t.z+.28,.86,.08,.05);
  }
  function batch(list,geo,material){
    const mesh=new T.InstancedMesh(geo,material,list.length),m=new T.Matrix4();
    list.forEach(([color,x,y,z,w,h,d,axis],i)=>{
      if(axis===1)m.makeRotationX(Math.PI/2);
      else if(axis===2)m.makeRotationZ(Math.PI/2);
      else m.identity();
      m.scale(new T.Vector3(w,h,d)).setPosition(x,y,z);
      mesh.setMatrixAt(i,m);mesh.setColorAt(i,new T.Color(color));
    });
    scene.add(mesh);geo.addEventListener('dispose',()=>mesh.dispose());return mesh;
  }
  batch(steel,new T.BoxGeometry(),new T.MeshStandardMaterial({roughness:.66,metalness:.36}));
  batch(round,new T.CylinderGeometry(1,1,1,24),new T.MeshStandardMaterial({roughness:.58,metalness:.41}));
  const lights=batch(glow,new T.BoxGeometry(),new T.MeshBasicMaterial());
  for(const [x,y,z,text,w] of [[0,5.45,5.56,'A1   /   总装车间',9],[58,2.48,64.38,'E1   /   成品仓',8],
    [-57,4.5,61.39,'W1   /   机修库',9],[4,4.25,56.16,'S2   /   高架转运',6],[-52,11.8,-84.06,'N1   /   北线',7],
    [112,3,58.02,'E4   /   电芯封装线',8],[-112,3,58.02,'W4   /   循环水处理厂',8],
    [0,2.85,-106.95,'N2   /   自动分拣站',8],[0,11.8,113.1,'S3   /   南部物资集散地',9]]){
    const c=document.createElement('canvas');c.width=768;c.height=128;
    const g=c.getContext('2d');g.fillStyle='#142730';g.fillRect(0,0,768,128);
    g.fillStyle='#f9b03c';g.fillRect(0,0,16,128);g.font='bold 68px sans-serif';g.fillStyle='#f5f6e8';g.fillText(text,40,88);
    const tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace;
    const panel=new T.Mesh(new T.PlaneGeometry(w,w/6),new T.MeshBasicMaterial({map:tex}));
    panel.position.set(x,y,z);panel.geometry.addEventListener('dispose',()=>tex.dispose());scene.add(panel);
  }
  return lights;
}
