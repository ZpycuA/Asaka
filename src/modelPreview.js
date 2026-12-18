// Orthographic inventory portraits use the live meshes, without creating
// another WebGL context or changing the play camera. Cache finished portraits.
import * as T from 'three';
const cache = new Map();
const lamp=new T.Vector3(-.33,.81,.5).normalize();

export function projectMesh(group) {
  group.rotation.set(.13,-1.43,.035,'YXZ');
  group.position.set(0,0,0);
  group.updateMatrixWorld(true);
  const bounds=new T.Box3().setFromObject(group);
  const size=bounds.getSize(new T.Vector3()), center=bounds.getCenter(new T.Vector3());
  if(!size.x || !size.y)return null;
  const scale=380/Math.max(size.x,size.y);
  const width=Math.ceil(size.x*scale)+14, height=Math.ceil(size.y*scale)+14;
  const faces=[],normal=new T.Vector3(),edge=new T.Vector3();
  group.traverse(mesh=>{
    if(!mesh.isMesh)return;
    const {attributes,index}=mesh.geometry;
    const color=mesh.material.color.clone().convertLinearToSRGB();
    const points=Array.from({length:attributes.position.count},(_,i)=>
      new T.Vector3().fromBufferAttribute(attributes.position,i).applyMatrix4(mesh.matrixWorld).sub(center).multiplyScalar(scale));
    const vertex=i=>points[index?index.getX(i):i];
    for(let i=0;i<(index?.count??points.length);i+=3){
      const a=vertex(i),b=vertex(i+1),c=vertex(i+2);
      normal.subVectors(b,a).cross(edge.subVectors(c,a)).normalize();
      if(normal.z<=0)continue;
      const light=.64+Math.max(0,lamp.dot(normal))*.86;
      const rim=10+27*(1-normal.z)**2;
      const rgb=[color.r,color.g,color.b].map(v=>Math.min(255,Math.round(v*255*light+rim)));
      faces.push({a,b,c,rgb});
    }
  });

  return {width,height,faces};
}

// A shallow depth buffer keeps long panels and small trim in the right order.
export function raster({width,height,faces}){
  const depth=new Float32Array(width*height).fill(-Infinity);
  const pixels=new Uint8ClampedArray(width*height*4);
  for(const {a,b,c,rgb} of faces){
    const x0=a.x+width*.5,y0=height*.5-a.y;
    const bx=b.x-a.x,by=a.y-b.y,cx=c.x-a.x,cy=a.y-c.y;
    const det=bx*cy-by*cx;
    if(Math.abs(det)<.001)continue;
    const left=Math.max(0,Math.floor(x0+Math.min(0,bx,cx)));
    const right=Math.min(width-1,Math.ceil(x0+Math.max(0,bx,cx)));
    const top=Math.max(0,Math.floor(y0+Math.min(0,by,cy)));
    const bottom=Math.min(height-1,Math.ceil(y0+Math.max(0,by,cy)));
    for(let y=top;y<=bottom;y++)for(let x=left;x<=right;x++){
      const dx=x+.5-x0,dy=y+.5-y0;
      const u=(dx*cy-dy*cx)/det,v=(dy*bx-dx*by)/det;
      if(u<0||v<0||u+v>1)continue;
      const z=a.z+(b.z-a.z)*u+(c.z-a.z)*v;
      const i=y*width+x;
      if(z<depth[i])continue;
      depth[i]=z;
      pixels[i*4]=rgb[0];pixels[i*4+1]=rgb[1];pixels[i*4+2]=rgb[2];pixels[i*4+3]=255;
    }
  }
  for(let i=width;i<depth.length-width;i++){
    if(!pixels[i*4+3])continue;
    const edge=depth[i]-depth[i-width];
    const k=edge>2?1.36:edge<-2?.62:1;
    for(let c=0;c<3;c++)pixels[i*4+c]=pixels[i*4+c]*k+(edge>2?18:0);
  }
  return pixels;
}

function portrait(group){
  const view=projectMesh(group);
  if(!view)return null;
  const canvas=document.createElement('canvas');
  canvas.width=view.width;canvas.height=view.height;
  const ctx=canvas.getContext('2d');
  if(!ctx)return null;
  ctx.putImageData(new ImageData(raster(view),view.width,view.height),0,0);
  return canvas.toDataURL();
}

function smallProp(g,table,d){
  const dark=0x262e35,edge=0x59646a,brass=0xb59854;
  function add(geometry,color,x,y,z){
    const mesh=new T.Mesh(geometry,new T.MeshStandardMaterial({color}));
    mesh.position.set(x,y,z);g.add(mesh);return mesh;
  }
  const box=(color,h,w,y=0,z=0,depth=.5)=>add(new T.BoxGeometry(depth,h,w),color,0,y,z);
  const barrel=(color,r,w,z=0)=>{const m=add(new T.CylinderGeometry(r,r,w,16),color,0,0,z);m.rotation.x=Math.PI/2;};
  if(table==='nade'){
    const color=({flash:0xc6cec8,smoke:0x8ba48a,emp:0x386581,fire:0x823729,thermo:0xb47e50})[d.effect]||0x535d38;
    if(d.effect==='frag')add(new T.SphereGeometry(.62,14,10),color,0,0,0);
    else add(new T.CylinderGeometry(.44,.44,1.32,16),color,0,0,0);
    box(edge,.2,.44,.7);box(dark,.15,.87,.84,-.16);
    box(dark,.91,.1,.46,-.64).rotation.x=-.27;
    add(new T.TorusGeometry(.23,.038,6,18),brass,.24,.7,.37).rotation.y=1.45;
    for(const y of [-.35,0,.35])box(y===0?brass:dark,.062,.96,y,0,1.05);
  }else if(d.slot==='mag'){
    const wide=d.capacity>=50;
    box(dark,1.55,wide?1.42:.78);box(edge,.13,wide?1.5:.81,-.8);
    for(let i=-1;i<=1;i++)box(edge,1.08,.05,-.06,i*.17,.56);
    box(brass,.13,.59,.79);
  }else if(['grip','stock','sideTactical'].includes(d.slot)){
    const length=d.slot==='stock'?1.95:.72;
    box(edge,.25,length,.52);box(dark,.95,length,0).rotation.x=.21;
    for(let i=0;i<4;i++)box(edge,.035,length*.85,-.36+i*.18,0,.57);
  }else{
    const optic=['sight','sideSight'].includes(d.slot);
    barrel(dark,.29,1.8);
    for(const z of [-.78,-.59,.62,.79])barrel(edge,optic?.4:.32,.1,z);
    if(optic){barrel(0x4d9ba5,.34,.05,-.88);box(edge,.35,.42,.27);box(edge,.28,.8,-.32);}
  }
}

export function modelPreview(builder,table,def,item,inv){
  if(!def || typeof document==='undefined')return null;
  const mods=item?.attachments && inv?.getAttachmentStats?.(item);
  const key=[table,def.id,...(mods?.list||[]).map(x=>x.slot+'='+x.def.id)].join('|');
  if(cache.has(key))return cache.get(key);
  const group=new T.Group();
  try{
    if(table==='weapons'||table==='melee'){
      const p={weaponGroup:group,portrait:true,activeWeapon:{def,mods,item}};
      builder._populateViewmodel(p);
    }else smallProp(group,table,def);
    const url=portrait(group);
    if(cache.size>=96)cache.delete(cache.keys().next().value);
    cache.set(key,url);
    return url;
  }catch(error){
    console.warn('物品预览失败',key,error);
    cache.set(key,null);
    return null;
  }finally{builder._clearViewmodel(group);}
}
