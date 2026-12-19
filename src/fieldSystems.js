import {configureTarget} from './rangeVehicle.js';
import * as T from 'three';

function block(parent,color,x,y,z,w,h,d,opacity=1){
  const material=new T.MeshStandardMaterial({color,roughness:.62,metalness:.25,
    transparent:opacity<1,opacity,depthWrite:opacity===1});
  const mesh=new T.Mesh(new T.BoxGeometry(w,h,d),material);
  mesh.position.set(x,y,z);
  parent.add(mesh);
  return mesh;
}

function disposeGroup(group){
  group.removeFromParent();
  group.traverse(o=>{o.material?.dispose();o.geometry?.dispose();});
}

export function buildStation(world,config){
  const root=new T.Group();
  root.position.set(config.x,config.y,config.z);
  world.engine.renderer.scene.add(root);
  block(root,0x394550,0,.28,0,.12,.64,.12);
  const head=new T.Group();
  root.add(head);
  block(head,0xc3cbd1,0,0,0,.45,.34,.8);
  block(head,0x142334,0,0,.41,.34,.22,.06);
  const led=block(head,0x6ef6bb,.14,-.12,.45,.06,.05,.02);
  return {head,led};
}

// Range targets use kinematic obstacle bodies. Keep the body and its visual together on reset.
export function rangeVehicle(w,type){
  const old=w.rangeVehicle;
  if(old){
    w.physics.remove(old.body);
    const i=w.obstacles.indexOf(old);
    if(i!==-1)w.obstacles.splice(i,1);
    disposeGroup(old.mesh);
    w.rangeVehicle=null;
  }
  if(!type)return;
  const p=w.player;
  w.rangeVehicle=createVehicle(w,type,p.body.position.x+Math.sin(p.angle)*16,p.body.position.z-Math.cos(p.angle)*16,type==='heli'?7:0);
}

export function createVehicle(w,type,x,z,base=0){
  const air=type==='heli',tank=type==='tank';

  const width=tank?3.6:2.6, length=tank?7:6;
  w._buildFromLayout({obstacles:[{x,z,w:width,d:length,yMin:base,yMax:base+2.6,noMesh:true,noPoi:true}]});
  const target=w.obstacles.at(-1);
  Object.assign(target,{width,length,wheels:[]});
  const root=target.mesh=new T.Group();
  root.position.set(x,base,z);
  w.engine.renderer.scene.add(root);
  target.body.userData.vehicle=target;
  target.hp=tank?60000:18000;
  configureTarget(target,type);
  const metal=0x4e5c4b,trim=0x273532,rubber=0x181f22,glass=0x26465c;
  const part=(c,...args)=>block(root,c,...args);
  if(air){
    part(metal,0,1.3,0,2.3,2,4.6);
    part(glass,0,1.4,2.4,2.1,1.25,1).rotation.x=-.24;
    part(metal,0,1.55,-4,.5,.55,4.2).rotation.x=.12;
    part(trim,0,2.2,-5.8,.14,1.7,.85);
    part(rubber,0,2.52,0,.23,.74,.23);
    target.tailRotor=new T.Group();
    root.add(target.tailRotor);target.tailRotor.position.set(.13,2.47,-5.8);
    for(let i=0;i<3;i++)block(target.tailRotor,rubber,0,0,0,.055,1.47,.085).rotation.x=i*Math.PI/3;
    part(trim,0,1.43,2.93,.07,1.29,.075).rotation.x=-.24;
    for(const side of [-1,1]){
      part(metal,side*1.31,1.23,-.42,.47,.64,1.9);
      part(trim,side*1.18,1.86,0,.09,.9,.09);
      part(trim,side*.68,2.32,-.72,.61,.44,1.7);
      part(side>0?0x6cdd94:0xf35d43,side*1.55,1.36,-.35,.07,.08,.14);
    }
    target.rotor=new T.Group();
    root.add(target.rotor);
    for(let i=0;i<2;i++)block(target.rotor,trim,0,2.93,0,.25,.06,11).rotation.y=i*Math.PI/2;
    for(const s of [-1,1]){
      part(trim,s,0,0,.12,.12,4);
      part(trim,s,.22,0,.1,.5,.15);
      part(glass,s*1.16,1.65,.2,.05,.73,2.7);
    }
  }else{
    part(trim,0,.84,0,width-.2,.56,length);
    for(const s of [-1,1]){
      if(tank)part(rubber,s*1.46,.55,0,.68,1.05,6.95);
      const count=tank?7:3;
      for(let j=0;j<count;j++){
        const wheel=new T.Mesh(new T.CylinderGeometry(.47,.47,.48,16),new T.MeshStandardMaterial({color:tank?metal:rubber}));
        wheel.position.set(s*(width/2-.20),.48,-2.65+5.1*j/(count-1));
        wheel.rotation.z=Math.PI/2;
        root.add(wheel);target.wheels.push(wheel);
      }
    }
    if(tank){
      part(metal,0,1.3,0,3.55,.52,6.6);
      target.turret=new T.Group();root.add(target.turret);
      const top=(color,...args)=>block(target.turret,color,...args);
      top(trim,0,1.94,0,2.68,.83,3.4);
      target.cannon=new T.Group();target.turret.add(target.cannon);
      target.cannon.position.y=2.14;
      const tube=(radius,len,z,color)=>{
        const m=new T.Mesh(new T.CylinderGeometry(radius,radius,len,16),new T.MeshStandardMaterial({color,metalness:.67,roughness:.39}));
        m.rotation.x=Math.PI/2;m.position.z=z;target.cannon.add(m);
      };
      tube(.117,5.7,3.5,metal);tube(.16,.5,4.2,trim);tube(.153,.32,6.21,trim);tube(.105,.035,6.37,0x090b0a);
      top(metal,0,2.09,1.68,.81,.52,.65);
      top(rubber,-.94,2.66,-1.17,.024,1.62,.024);
      top(trim,-.62,2.34,.83,.54,.29,.43);
      top(glass,-.62,2.37,1.06,.38,.13,.04);
      top(metal,.67,2.44,-.4,.82,.2,.86);
      for(const s of [-1,1])for(let i=0;i<5;i++)top(metal,s*1.38,2,-1.4+i*.68,.22,.56,.57).rotation.z=s*.18;
    }else{
      part(metal,0,1.83,1.94,2.5,1.7,2);
      part(glass,0,2.1,2.96,2.24,.69,.05);
      for(const s of [-1,1]){
        part(0xffdb91,s*.93,1.3,2.96,.36,.22,.08);
        part(metal,s*1.22,1.62,-1,.12,1.03,3.84);
        for(let i=0;i<4;i++)part(trim,s*1.29,1.58,-2.68+i*1.1,.08,.96,.11);
      }
      part(metal,0,1.6,-2.91,2.4,1,.13);
      part(trim,0,2.09,3.01,.064,.74,.05);
      for(let i=0;i<5;i++)part(rubber,0,1.21+.09*i,3.01,1.32,.05,.06);
      for(const side of [-1,1]){
        part(glass,side*1.26,2.08,1.98,.035,.65,1.65);
        part(trim,side*1.34,2.04,2.48,.21,.065,.05);
        part(trim,side*1.47,2.1,2.48,.12,.32,.15);
        part(0xc33723,side*.94,1.25,-3,.32,.14,.05);
      }
    }
  }
  if(!w.training){
    // Viewport and occupant are positioned in the same local frame as crewImpact.
    const z=air?3.04:tank?3.34:3.06,y=air?1.64:tank?1.35:2.09;
    target.port={z,y,w:tank?.36:.87,h:tank?.13:.32};
    target.glassHP=tank?3200:air?900:640;
    const {w:hw,h:hh}=target.port;
    part(0x101820,0,y,z,hw*2+.08,hh*2+.07,.042);
    const occupant=target.occupant=new T.Group();
    root.add(occupant);occupant.visible=false;
    block(occupant,trim,0,y-.14,z+.054,.54,.14,.05);
    block(occupant,0xbd9676,0,y,z+.058,.245,.24,.055);
    block(occupant,metal,0,y+.092,z+.062,.29,.113,.078);
    block(occupant,rubber,0,y+.007,z+.089,.248,.054,.032);
    target.glass=part(0x83bdd2,0,y,z+.136,hw*2,hh*2,.014,.32);
    const cabin=target.cabin=new T.Group();
    w.engine.renderer.scene.add(cabin);cabin.visible=false;
    const inside=(color,...args)=>block(cabin,color,...args);
    inside(trim,0,-.47,.92,2.4,.32,.51);
    inside(rubber,0,-.309,.91,2.35,.048,.52);
    inside(metal,0,tank?.32:.57,.89,2.35,.11,.34);
    for(const s of [-1,1]){
      inside(trim,s*.87,.02,.88,.075,1.34,.095).rotation.x=-.22;
      inside(rubber,s*.99,-.49,0,.23,.57,1.85);
      inside(metal,s*.75,-.39,.614,.31,.13,.064);
      for(let j=0;j<4;j++)inside(j===3?0xc97f38:0x69878b,s*(.65+.063*j),-.375,.574,.041,.052,.025);
      inside(0x060f13,s*.28,-.36,.618,.43,.133,.055);
      for(let j=0;j<9;j++)inside(j===8?0xd99946:0x53c6bc,s*(.117+.04*j),-.35,.587,.027,.036,.008);
    }
    if(!air&&!tank){
      target.wheel=new T.Mesh(new T.TorusGeometry(.192,.016,8,32),new T.MeshStandardMaterial({color:rubber}));
      cabin.add(target.wheel);target.wheel.position.set(0,-.382,.486);
      for(let i=0;i<3;i++){
        const a=i*Math.PI*2/3;
        block(target.wheel,trim,.096*Math.sin(a),-.096*Math.cos(a),0,.025,.19,.022).rotation.z=a;
      }
    }else{
      for(const s of [-1,1]){
        inside(rubber,s*.29,-.35,.476,.05,.237,.065).rotation.x=.19;
        inside(0xc06235,s*.29,-.229,.496,.032,.018,.037);
      }
    }
  }
  return target;
}

// Dimensions follow buildHumanoid, in metres above the actor's local origin.
export function syncProtection(mesh,armor,lift=false,mount=null,travel=0,stowed=false){
  if(!mesh || !armor)return;
  const shell=armor.shell?.dur>0?armor.shell.lv:0;
  const visor=armor.visor?.dur>0&&!lift;
  const fiber=armor.fiber?.dur>0?armor.fiber.lv:0;
  const plate=armor.plate?.dur>0?armor.plate.lv:0;
  const shield=armor.shield?.dur>0;
  const pane=armor.shield?.windowDur>0;
  const exo=!!armor.exo;
  const thermal=!!(shell && (mount||armor.shell.item?.subSlots?.helmetMount));
  const key=[shell,visor,fiber,plate,shield,pane,exo,thermal,stowed].join('/');
  if(mesh._protection?.name===key){
    if(mesh._thermalPivot)mesh._thermalPivot.rotation.x=-1.92*(1-travel);
    return;
  }
  mesh._thermalPivot=null;
  if(mesh._protection)disposeGroup(mesh._protection);
  const g=mesh._protection=new T.Group();
  g.name=key;
  mesh.add(g);
  const dark=0x28353c,olive=0x525b4b;
  const layer=(id)=>{
    const child=new T.Group();
    child.name=id;
    g.add(child);
    return child;
  };
  if(shell){
    const shellGroup=layer('shell');
    const cap=new T.Mesh(new T.SphereGeometry(.252,18,10,0,Math.PI*2,0,1.28),
      new T.MeshStandardMaterial({color:shell>=4?dark:olive,side:T.DoubleSide}));
    cap.position.y=2.11;shellGroup.add(cap);
    block(shellGroup,dark,0,2.09,-.181,.39,.22,.13);
    if(shell>=4)for(const s of [-1,1])block(shellGroup,dark,s*.223,2.13,-.048,.062,.194,.21);
  }
  if(thermal){
    const pivot=mesh._thermalPivot=layer('thermal');
    pivot.position.set(0,2.265,.236);
    pivot.rotation.x=-1.92*(1-travel);
    block(g,dark,0,2.268,.18,.12,.09,.12);
    block(pivot,olive,0,-.068,.043,.061,.156,.063);
    block(pivot,dark,.04,-.154,.082,.17,.105,.16);
    for(const side of [-1,1]){
      const barrel=new T.Mesh(new T.CylinderGeometry(.043,.048,.17,16),new T.MeshStandardMaterial({color:dark}));
      barrel.rotation.x=Math.PI/2;
      barrel.position.set(.04+side*.055,-.16,.105);
      pivot.add(barrel);
      const lens=new T.Mesh(new T.CircleGeometry(.032,16),new T.MeshStandardMaterial({color:0x27505d,roughness:.16,metalness:.74}));
      lens.position.set(barrel.position.x,-.16,.193);pivot.add(lens);
    }
  }
  if(visor){
    const glassGroup=layer('visor');
    block(glassGroup,0x7edfea,0,2.058,.245,.421,.224,.034,.36);
    block(glassGroup,dark,0,2.18,.231,.43,.031,.05);
  }
  if(fiber){
    const vestGroup=layer('fiber');
    block(vestGroup,olive,0,1.49,0,.565,.64,.341);
    for(const s of [-1,1])block(vestGroup,dark,s*.166,1.82,0,.085,.169,.324);
  }
  if(plate){
    const panel=layer('plate');
    for(const s of [-1,1])block(panel,dark,0,1.574,s*.191,.43,.436,.047);
  }
  if(exo)for(const s of [-1,1]){
    block(g,0x87969a,s*.31,1.58,0,.12,.65,.26);
    block(g,dark,s*.36,1.85,0,.25,.16,.4);
    block(g,dark,s*.18,.63,-.14,.124,.88,.14);
  }
  if(shield){
    const riot=layer('riot');
    if(stowed)riot.rotation.y=Math.PI;
    block(riot,dark,0,1.105,.52,.84,1.68,.076);
    block(riot,dark,0,2.247,.52,.84,.16,.076);
    for(const s of [-1,1])block(riot,dark,s*.341,2.056,.52,.158,.222,.076);
    if(pane)block(riot,0x6fc1d2,0,2.056,.52,.524,.222,.04,.45);
  }
}

export function buildPatrol(w,route,Body){
  const mesh=new T.Group();
  const dark=0x20282b, yellow=0xb99a52;
  block(mesh,dark,0,.61,0,.53,.29,1.01);
  block(mesh,0x667478,0,.775,0,.48,.09,.85);
  block(mesh,dark,0,.84,.31,.36,.18,.34);
  block(mesh,dark,.11,.87,.54,.09,.09,.39);
  const led=block(mesh,0x54cec5,-.06,.86,.49,.13,.052,.018);
  const legs=[];
  for(const side of [-1,1])for(const end of [-1,1]){
    const hip=new T.Group(),knee=new T.Group();
    hip.position.set(side*.28,.6,end*.33);
    knee.position.set(0,-.31,0);
    mesh.add(hip);
    hip.add(knee);
    block(hip,yellow,0,-.145,0,.104,.33,.127);
    block(knee,dark,0,-.135,0,.08,.3,.085);
    block(knee,0x151a1e,0,-.28,.015,.1,.075,.152);
    legs.push({hip,knee,offset:side===end?0:Math.PI});
  }
  const body=w.physics.add(new Body({...route[0],y:.47,height:.94,radius:.45,
    allowSleep:false,mass:42,userData:{type:'obstacle'}}));
  mesh.position.set(route[0].x,0,route[0].z);
  w.engine.renderer.scene.add(mesh);
  const unit={mesh,body,route,index:1,legs,led,phase:0,hp:4400,lock:0,
    name:'厂区巡逻机',spec:{name:'厂区巡逻机',faction:'nipsel'}};
  body.userData.machine=unit;
  return unit;
}

export function removeMachine(w,unit){
  if(unit.body)w.physics.remove(unit.body);
  const mesh=unit.mesh||unit.head?.parent;
  if(mesh)disposeGroup(mesh);
}

// Evaluate against the rendered equipment in the same pose as the actor hit.
// Body zones are padded by .028 m in buildHumanoid.
const armorRay=new T.Raycaster();
const contacts=[];
export function armorContact(mesh,part,x,y,z,dx,dy,dz,distance){
  const equipment=mesh?._protection;
  if(!equipment)return null;
  const coverage={shell:false,visor:false,plate:false,fiber:false};
  if(part!=='head' && part!=='thorax' && part!=='abdomen')return coverage;
  armorRay.ray.origin.set(x,y,z);
  armorRay.ray.direction.set(dx,dy,dz).normalize();
  armorRay.far=distance+.034;
  equipment.updateWorldMatrix(true,true);
  for(const layer of equipment.children){
    if(!layer.isGroup || !Object.hasOwn(coverage,layer.name))continue;
    if((part==='head')!==(layer.name==='shell'||layer.name==='visor'))continue;
    contacts.length=0;
    armorRay.intersectObject(layer,true,contacts);
    coverage[layer.name]=contacts.length>0;
  }
  contacts.length=0;
  return coverage;
}

export function shieldView(camera){
  const g=new T.Group(), frame=0x222c31, ceramic=0x354244;
  camera.add(g);
  block(g,ceramic,0,-.39,0,.84,.56,.043);
  block(g,frame,0,.177,0,.84,.134,.048);
  const glass=block(g,0x87cbd9,0,0,0,.53,.22,.014,.16);
  g.userData.pane=glass;
  for(const sign of [-1,1]){
    block(g,frame,sign*.343,0,0,.154,.22,.048);
    block(g,0x707d79,0,sign*.113,.024,.56,.009,.009);
    block(g,0x11191c,sign*.27,0,.026,.015,.24,.008);
    block(g,frame,sign*.21,-.29,.04,.042,.26,.047);
    for(const y of [-.15,-.08,.08,.15]){
      const bolt=new T.Mesh(new T.CylinderGeometry(.008,.008,.01,6),new T.MeshStandardMaterial({color:0x82908e,metalness:.74}));
      bolt.rotation.x=Math.PI/2;bolt.position.set(sign*.291,y,.027);g.add(bolt);
    }
    for(let i=0;i<4;i++)block(g,frame,sign*(.045+.03*i),-.18,.024,.017,.062,.007);
  }
  return g;
}
