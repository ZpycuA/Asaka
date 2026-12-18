import * as THREE from 'three';

// A bevelled, faceted silhouette with two-tone enamel. Units are view space.
export function enamel(group, profile, width, height, span, start, base) {
  const shape=new THREE.Shape();
  const w=width*.51,h=height*.5;
  shape.moveTo(-w,-h*.62);
  for (const [x,y] of [[-.7,-1],[.7,-1],[1,-.62],[1,.45],[profile.taper,1],[-profile.taper,1],[-1,.45]]) shape.lineTo(w*x,h*y);
  shape.closePath();
  const geo=new THREE.ExtrudeGeometry(shape,{depth:span,bevelThickness:.002,bevelSize:.002,bevelSegments:2});
  const shell=new THREE.Mesh(geo,base);
  shell.position.z=start;
  group.add(shell);
  const paint=new THREE.MeshStandardMaterial({color:profile.tint,roughness:.44,metalness:.24});
  const panel=new THREE.BoxGeometry(.004,height*.38,span*.36);
  const stripe=new THREE.BoxGeometry(.005,height*.46,.009);
  for(const sign of [-1,1]) {
    const inlay=new THREE.Mesh(panel,paint);
    inlay.position.set(sign*(w+.003),0,start+span*.68);
    group.add(inlay);
    for(let i=0;i<profile.panels;i++){
      const accent=new THREE.Mesh(stripe,paint);
      accent.position.set(sign*(w+.003),0,start+span*(.12+.057*i));
      accent.rotation.x=-.32;
      group.add(accent);
    }
  }
}
export function prism(group, long, length) {
  const outline=new THREE.Shape();
  outline.moveTo(0,-.022);
  outline.lineTo(length*.70,-.022);
  outline.quadraticCurveTo(length*.88,-.02,length,long?.035:.022);
  outline.lineTo(length*.76,.024);
  outline.lineTo(0,.026);
  outline.closePath();
  const geo=new THREE.ExtrudeGeometry(outline,{depth:.006,bevelThickness:.004,bevelSize:.004,bevelSegments:2});
  geo.rotateY(Math.PI/2);
  const shell=new THREE.Mesh(geo,new THREE.MeshStandardMaterial({
    color:long?0xaad6ff:0xabb9c6,emissive:0x12212d,roughness:.29,metalness:.56
  }));
  shell.position.set(-.003,.018,-.12);
  group.add(shell);
  const lineMat=new THREE.MeshBasicMaterial({color:long?0x75eaff:0xf1dbc0});
  const line=new THREE.Mesh(new THREE.BoxGeometry(.017,.003,length*.63),lineMat);
  line.position.set(0,.026,-.136-length*.315);
  group.add(line);
  if (!long) return;
  const silver = new THREE.MeshStandardMaterial({color:0xe2f3ff,metalness:.68,roughness:.16});
  const blue = new THREE.MeshStandardMaterial({color:0x3291db,emissive:0x0d3552,roughness:.12,metalness:.45});
  for (const side of [-1,1]) {
    const bevel = new THREE.Mesh(new THREE.BoxGeometry(.002,.009,length*.69),silver);
    bevel.position.set(side*.008,.001,-.12-length*.345);
    bevel.rotation.z = -side*.31;
    group.add(bevel);
    const jewel = new THREE.Mesh(new THREE.OctahedronGeometry(.017),blue);
    jewel.position.set(side*.014,.018,-.139);
    group.add(jewel);
  }
  for(let i=0;i<5;i++){
    const ring = new THREE.Mesh(new THREE.TorusGeometry(.025,.002,5,16), i===4 ? blue : silver);
    ring.position.set(0,-.01,-.069+.025*i);
    ring.rotation.y=.25;
    group.add(ring);
  }
}

// Side outline in local (forward, height) coordinates, extruded along X.
function profileMesh(g,material,path,width,z,y=0){
  const shape=new THREE.Shape(path.map(([f,h])=>new THREE.Vector2(f,h)));
  const geo=new THREE.ExtrudeGeometry(shape,{depth:width,bevelThickness:.002,bevelSize:.002,bevelSegments:1});
  geo.translate(0,0,-width/2);
  geo.rotateY(Math.PI/2);
  const m=new THREE.Mesh(geo,material);
  m.position.set(0,y,z);
  g.add(m);return m;
}

export function furniture(g,def,cfg,front,back,metal,dark,accent){
  const wood=['ak762','vss9','sr762','p45','rev357'].includes(def.id);
  const trim=wood?new THREE.MeshStandardMaterial({color:0x88523a,roughness:.64}):accent;
  const pistol=cfg.len<=.22;
  const low=-cfg.bodyH/2;
  const box=(material,w,h,d,x,y,z)=>{
    const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),material);
    m.position.set(x,y,z);g.add(m);return m;
  };
  if(cfg.stock){
    const l=cfg.stockLen;
    profileMesh(g,trim,[[.02,.034],[-l*.25,.034],[-l*.38,.052],[-l,.052],[-l,-.102],[-l*.88,-.101],[-l*.34,-.033],[.02,-.025]],.062,back);
    box(dark,.074,.164,.022,0,-.026,back+l);
    if(!wood)box(dark,.069,.035,l*.56,0,.036,back+l*.64);
  }
  profileMesh(g,pistol?trim:dark,[[.026,.02],[-.037,.02],[-.065,-.112],[-.074,-.14],[-.004,-.14],[.002,-.105]],.05,back-.034,low);
  box(dark,.061,.015,.082,0,low-.14,back+.005);
  // Trigger guard and locking pins.
  box(metal,.019,.01,.083,0,low-.039,back-.083);
  box(metal,.019,.046,.009,0,low-.018,back-.124);
  box(dark,.015,.026,.009,0,low-.013,back-.079).rotation.x=.31;
  for(const z of [back-.023,back-.117]){
    const pin=new THREE.Mesh(new THREE.CylinderGeometry(.007,.007,cfg.bodyW*1.19,8),dark);
    pin.rotation.z=Math.PI/2;pin.position.set(0,low+.013,z);g.add(pin);
  }
  const r=cfg.bodyH/2;
  if(pistol){
    if(def.id==='rev357'){
      const barrel=new THREE.Mesh(new THREE.CylinderGeometry(.054,.054,.081,12),accent);
      barrel.rotation.x=Math.PI/2;barrel.position.set(0,-.008,back-.096);g.add(barrel);
    }
    for(let i=0;i<6;i++)box(dark,cfg.bodyW*1.13,.046,.004,0,.007,back-.015-i*.008).rotation.x=.18;
    return;
  }
  if(cfg.tube)return;
  const length=cfg.hand;
  box(wood?trim:metal,cfg.bodyW*1.12,.063,length,0,0,front+length*.45);
  for(let i=0;i<7;i++)box(dark,cfg.bodyW*1.15,.016,length*.061,0,.013,front+length*(.04+i*.117));
  for(let i=0;i<11;i++)box(dark,cfg.bodyW*.79,.012,.012,0,r+.026,back-.081-i*.022);
  box(dark,cfg.bodyW*1.16,.031,.087,0,.01,back-.106);
  box(accent,cfg.bodyW*1.19,.012,.05,0,.012,back-.094);
  if(!cfg.pump){
    box(metal,.041,.055,.041,0,.026,front-.06);
    box(dark,.012,.068,.009,0,.06,front-.064);
  }
}

export function magazine(g,def,mod,height,back,low,dark,accent){
  const mag=new THREE.Group();
  const wide=(mod?.def?.capacity||def.mag)>=55;
  const bend=def.id==='ak762'?.083:.024;
  const w=wide?.172:.076,h=wide?.17:height;
  const path=wide?[[0,0],[w,0],[w,-h],[0,-h]]:[[0,0],[w,0],[w+.004,-h*.48],[w+bend,-h],[bend,-h],[.005,-h*.51]];
  profileMesh(mag,dark,path,wide?.124:.044,0);
  mag.position.set(0,low+.012,back-.131);
  for(const f of [.23,.5,.77]){
    const m=new THREE.Mesh(new THREE.BoxGeometry(wide?.131:.052,h*.58,.005),accent);
    m.position.set(0,-h*.56,-w*f-(wide?0:bend*.27));
    m.rotation.x=wide?0:Math.atan2(bend,h);mag.add(m);
  }
  const foot=new THREE.Mesh(new THREE.BoxGeometry(wide?.138:.054,.014,w+.006),accent);
  foot.position.set(0,-h,-w/2-(wide?0:bend));mag.add(foot);
  g.add(mag);return mag;
}
