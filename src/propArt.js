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
}
