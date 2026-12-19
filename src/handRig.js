import * as T from 'three';
import {ease,interactionPose} from './interactions.js';

const up=new T.Vector3(0,1,0);
const axis=new T.Vector3();

function block(group,mat,x,y,z,w,h,d){
  const m=new T.Mesh(new T.BoxGeometry(w,h,d),mat);
  m.position.set(x,y,z);
  group.add(m);
  return m;
}
export function cardModel(bank=false){
  const card=new T.Group();
  const base=new T.MeshStandardMaterial({color:bank?0xf5ebd5:0x464f57,roughness:.45});
  const gold=new T.MeshStandardMaterial({color:0xe1b86d,metalness:.42,roughness:.3});
  const band=new T.MeshBasicMaterial({color:bank?0x8741b1:0x54d4dc});
  block(card,base,0,0,0,.136,.085,.003);
  block(card,gold,-.04,.009,.002,.024,.019,.001);
  block(card,band,0,-.018,0,.136,.009,.004);
  for(let i=0;i<8;i++)block(card,gold,.009+i*.006,.012,.002,.002,.015,.001);
  block(card,band,0,.033,0,.024,.003,.004);
  return card;
}

export function fitSleeve(group,hand,side){
  const sleeve=new T.Group();
  const cloth=new T.MeshStandardMaterial({color:0x454c40,roughness:.96});
  const cuff=new T.MeshStandardMaterial({color:0x242c28,roughness:.9});
  const shape=new T.LatheGeometry([[.043,0],[.047,.055],[.047,.1],[.056,.12],[.06,.22],
    [.057,.245],[.063,.29],[.069,.39],[.065,.42],[.075,.55],[.081,.79],[.087,1]].map(([x,y])=>new T.Vector2(x,y)),14);
  sleeve.add(new T.Mesh(shape,cloth));
  for(const [height,r] of [[.07,.049],[.17,.061],[.43,.069]]){
    const seam=new T.Mesh(new T.CylinderGeometry(r,r,.025,14),cuff);
    seam.position.y=height;
    sleeve.add(seam);
  }
  group.add(sleeve);
  hand.userData.sleeve=sleeve;
  hand.userData.side=side;
}

// Both ends of the sleeve follow their respective anchors. The elbow is
// specified in camera space, so the wrist can turn without rotating the arm.
export function updateSleeve(g,hand){
  const {sleeve,side}=hand.userData;
  sleeve.position.set(0,0,.081).applyQuaternion(hand.quaternion).add(hand.position);
  axis.set(side*.36,-.4,-.085).sub(g.position);
  axis.applyQuaternion(g.userData.inverse.copy(g.quaternion).invert()).sub(sleeve.position);
  sleeve.scale.y=Math.max(.01,axis.length());
  sleeve.quaternion.setFromUnitVectors(up,axis.normalize());
}

function medicalModel(kind){
  const g=new T.Group();
  const soft=new T.MeshStandardMaterial({color:0xe6dec7,roughness:.89});
  const trim=new T.MeshStandardMaterial({color:0x8f3833,roughness:.72});
  const black=new T.MeshStandardMaterial({color:0x293531});
  const cylinder=(mat,r,h,y)=>{
    const m=new T.Mesh(new T.CylinderGeometry(r,r,h,18),mat);
    m.position.y=y;g.add(m);return m;
  };
  if(kind==='bandage'){
    cylinder(soft,.041,.082,0);
    cylinder(black,.016,.084,0);
    for(const y of [-.03,-.025,.024,.029])cylinder(trim,.0415,.002,y);
    block(g,soft,.046,-.039,0,.08,.002,.045);
  }else if(kind==='painkiller'){
    cylinder(new T.MeshStandardMaterial({color:0xbf7624}),.032,.077,0);
    cylinder(soft,.033,.039,0);
    cylinder(soft,.034,.018,.044);
    block(g,trim,0,0,.033,.018,.008,.002);
  }else if(kind==='stim'){
    cylinder(soft,.016,.105,0);
    cylinder(black,.017,.029,.044);
    cylinder(trim,.017,.02,-.056);
  }else if(kind==='blood'){
    block(g,soft,0,0,0,.081,.134,.021);
    block(g,trim,0,-.016,0,.071,.086,.024);
    cylinder(black,.009,.03,-.075);
  }else{
    block(g,black,0,0,0,.126,.086,.048);
    block(g,soft,0,0,.025,.05,.013,.003);
    block(g,soft,0,0,.025,.013,.05,.003);
    for(const x of [-.045,.045])block(g,trim,x,0,0,.009,.09,.05);
  }
  return g;
}

export function fitProps(p){
  const g=p.weaponGroup;
  g.userData.inverse=new T.Quaternion();
  fitSleeve(g,p._grip,-1);
  fitSleeve(g,p._triggerHand,1);
  p._activeMedProp=null;
  p._medicalProps=new Map();
  p._card=cardModel();
  p._bankCard=cardModel(true);
  p._paper=new T.Group();
  const paper=new T.MeshStandardMaterial({color:0xe5dabe});
  const ink=new T.MeshStandardMaterial({color:0x51545c});
  block(p._paper,paper,0,0,0,.16,.21,.005);
  for(let i=0;i<8;i++)block(p._paper,ink,-.013,.072-i*.012,.003,i%3?.094:.12,.002,.001);
  for(const obj of [p._card,p._bankCard,p._paper]){
    obj.visible=false;
    g.add(obj);
  }
}

export function fitMechanism(p,def,cfg,front,center,dark,metal){
  const g=p.weaponGroup;
  const track=new T.Group();
  if(def.cycle==='pump'){
    track.position.set(0,-.046,front+.16);
    block(track,dark,0,0,0,cfg.bodyW*1.22,.063,.193);
    for(let i=0;i<9;i++)block(track,metal,0,0,-.078+i*.019,cfg.bodyW*1.31,.07,.008);
    p._grip.position.set(-.046,-.076,track.position.z);
    p._grip.userData.rest.copy(p._grip.position);
  }else if(def.cycle==='bolt'){
    track.position.set(.035,.018,center+.106);
    block(track,metal,.043,0,0,.116,.018,.018);
    const knob=new T.Mesh(new T.SphereGeometry(.021,12,9),dark);
    knob.position.x=.104;track.add(knob);
    block(g,dark,.048,.018,center+.166,.01,.041,.16);
    block(track,metal,.018,0,-.054,.016,.024,.118);
  }else return;
  g.add(track);
  track.userData.home=track.position.z;
  p._mechanism=track;
}

export function isHandling(id){
  return !!id && (id.startsWith('raid_')||['clear_fault','bank_card','bank_pickup','reach_loot','medical','search_corpse'].includes(id));
}

export function poseHands(p,action,cycle,balance,eyes){
  const g=p.weaponGroup,left=p._grip,right=p._triggerHand;
  const id=action?.id;
  const track=p._mechanism;
  const t=action?Math.min(1,action.elapsed/action.duration):0;
  let curl=.97,trigger=.95;
  p._card.visible=p._bankCard.visible=p._paper.visible=false;
  if(p._activeMedProp)p._activeMedProp.visible=false;
  if(track){
    track.position.z=track.userData.home;
    track.rotation.z=0;
  }
  if(eyes>0||balance>0)curl=.08;
  else if(id==='clear_fault'){
    const raised=ease(t/.24)*(1-ease((t-.77)/.23));
    const pull=ease((t-.32)/.25)*(1-ease((t-.59)/.075));
    g.rotation.set(.15*raised,-.16*raised,-.84*raised);
    g.position.set(.24-.08*raised,-.21+.055*raised,-.4+.08*raised);
    left.position.lerp(axis.set(-.07,.055,-.21+.115*pull),raised);
    left.rotation.set(-.24*raised,.46*raised,.9-.7*raised);
    if(track)track.position.z+=.085*pull;
    curl=.35+.6*pull;trigger=.1;
  }
  else if(isHandling(id)){
    const take=id==='bank_pickup';
    const {reach,lift,slide,grip,show}=interactionPose(take?'raid_keycard':id,t);
    const raised=ease(t/.21)*(1-ease((t-.79)/.21));
    const medical=id==='medical',bank=id==='bank_card'||take;
    const pickup=id==='raid_keycard'||take||id==='raid_intel';
    const swipe=id.startsWith('raid_card_') || id==='bank_card';
    const prop=bank?p._bankCard:id==='raid_intel'?p._paper:p._card;
    g.rotation.set(-.38*raised,.08*raised,-.37*raised);
    g.position.set(.25+.095*raised,-.2-.087*raised,-.4+.11*raised);
    const target=axis.set(-.14+(swipe?.21*slide:.096*reach),
      medical?-.13+.034*Math.sin(t*19):pickup?-.235+.22*lift:-.075+.06*reach,
      -.44-.18*reach+.12*lift);
    target.sub(g.position).applyQuaternion(g.userData.inverse.copy(g.quaternion).invert());
    left.position.lerp(target,raised);
    left.rotation.set((.4+.5*reach)*raised,-.27*raised,1.1-.85*raised);
    curl=1-raised+grip*(medical?.6:.46);
    if(show || (id==='raid_intel' && t>.34 && t<.94)){
      prop.visible=true;
      prop.position.copy(left.position);
      prop.position.x+=.081;
      prop.position.y+=id==='raid_intel'?.07:.026;
      prop.position.z-=.04;
      prop.rotation.set(.26+.13*reach,-.2+.48*slide,.46+.13*Math.sin(t*6));
    }
    if(medical){
      const kind=action.visualKind || 'kit';
      if(!p._medicalProps.has(kind)){
        const obj=medicalModel(kind);
        g.add(obj);
        p._medicalProps.set(kind,obj);
      }
      const obj=p._activeMedProp=p._medicalProps.get(kind);
      obj.visible=t>.08 && t<.94;
      obj.position.copy(left.position);
      obj.position.x+=.05;
      obj.position.y+=.024;
      obj.position.z-=.05;
      obj.rotation.set(.18*reach,.32*reach,.4+Math.sin(t*12)*.47);
      right.position.x-=.11*raised;right.position.y+=.15*raised;
      right.rotation.z=.82*raised;
    }
  }else if(cycle && !action && p._inspectT===undefined && track){
    const u=Math.min(1,cycle.elapsed/cycle.duration);
    const reach=ease(u/.19)*(1-ease((u-.81)/.19));
    const stroke=ease((u-.26)/.22)*(1-ease((u-.51)/.22));
    g.rotation.z+=.38*reach;
    g.rotation.x-=.105*reach;
    track.position.z+=stroke*(cycle.kind==='pump'?.135:.115);
    if(cycle.kind==='pump')left.position.z=track.position.z;
    else{
      track.rotation.z=.99*ease((u-.15)/.12)*(1-ease((u-.74)/.1));
      axis.set(.105,0,0).applyQuaternion(track.quaternion).add(track.position);
      axis.z+=.025;
      right.position.lerp(axis,reach);
      right.rotation.z=track.rotation.z;
      right.rotation.x=.32-.74*stroke;
      trigger=1-.68*Math.abs(Math.sin(Math.PI*reach));
    }
  }else if(id==='extinguish')curl=.14;
  else if(id==='reload'||id==='loadmag')curl=.96-.56*Math.sin(t*Math.PI*2)**4;
  left.userData.curl(curl,1);
  right.userData.curl(trigger,Math.min(1,p._vmRecoil||0));
  updateSleeve(g,left);
  updateSleeve(g,right);
}
