import * as THREE from 'three';

// Palette and silhouettes taken from the four supplied character sheets.
export const looks = {
  kate:   { hair:0xef94a7, light:0xffd4df, coat:0x313447, trim:0xbd4658, iris:0xffbb65, fall:.86, plume:1 },
  lingna: { hair:0xe68745, light:0xffdd9e, coat:0xe9e5d8, trim:0xf17028, iris:0xfc759e, fall:.68, plume:1.32 },
  buwen:  { hair:0xc7b57e, light:0xffebc3, coat:0xe5e0cd, trim:0x75804b, iris:0x92ba74, fall:1.25, mantle:true },
  yukino: { hair:0x72514c, light:0xb08b77, coat:0x413239, trim:0xc59a58, iris:0x7ba8ea, fall:1.12, plume:1.12, mantle:true }
};

// Pack strips of varying elliptical cross-section together per moving joint.
// A section is [height, width radius, depth radius, x, z].
class Sections {
  constructor(sides) {
    this.sides=sides;
    this.vertices=[]; this.colors=[]; this.triangles=[];
  }
  add(tint, rows) {
    const c=new THREE.Color(tint);
    const n=this.sides;
    let offset=this.vertices.length/3;
    rows.forEach(([y,rx,rz,x=0,z=0],j)=>{
      for(let i=0;i<n;i++) {
        const t=i*Math.PI*2/n;
        this.vertices.push(x+rx*Math.sin(t),y,z+rz*Math.cos(t));
        this.colors.push(c.r,c.g,c.b);
        if(j) {
          const a=offset+i, b=offset+(i+1)%n;
          this.triangles.push(a-n,b-n,a, a,b-n,b);
        }
      }
      offset+=n;
    });
    return this;
  }
  oval(color,x,y,z,w,h,d) {
    return this.add(color,[-1,-.68,0,.68,1].map(t=>{
      const k=Math.sqrt(1-t*t);
      return [y+h*t,w*k,d*k,x,z];
    }));
  }
  mount(parent,name) {
    const geo=new THREE.BufferGeometry();
    geo.setAttribute('position',new THREE.Float32BufferAttribute(this.vertices,3));
    geo.setAttribute('color',new THREE.Float32BufferAttribute(this.colors,3));
    geo.setIndex(this.triangles);
    geo.computeVertexNormals();
    const mesh=new THREE.Mesh(geo,new THREE.MeshStandardMaterial({
      vertexColors:true, roughness:.74, side:THREE.DoubleSide,
    }));
    mesh.name=name;
    mesh.userData.characterSurface=true;
    parent.add(mesh);
    return mesh;
  }
}

const dark=0x252635, ivory=0xfff4e1, brass=0xe6bc73;
export function dressActor(group,spec,bones,detail) {
  const {head,thorax,abdomen,larm,rarm,lleg,rleg}=bones;
  const style=looks[spec.charId];
  const n=spec.studio?32:detail?12:7;
  const skin=style?0xffd8c1:head.material.color.getHex();
  const coat=style?.coat ?? thorax.material.color.getHex();
  const trim=style?.trim ?? 0x607180;
  const hair=style?.hair ?? spec.furColor ?? 0x453d40;
  const pale=style?.light ?? 0x857877;
  const fur=spec.prazer && spec.charId!=='buwen';
  head.material.color.setHex(skin);
  head.geometry.scale(.89,1,.92);
  const pos=head.geometry.attributes.position;
  for(let i=0;i<pos.count;i++) {
    const y=pos.getY(i);
    if(y<-.035) pos.setX(i,pos.getX(i)*(1+(y+.035)*1.5));
  }
  head.geometry.computeVertexNormals();
  const eyes=new Sections(n), crown=new Sections(n), torso=new Sections(n);
  for(const side of [-1,1]) {
    const x=side*.075;
    eyes.oval(ivory,x,0,.188,.043,.033,.014)
      .oval(style?.iris ?? 0x483d39,x,0,.201,.024,.031,.009)
      .oval(0x302335,x,.005,.207,.015,.022,.006)
      .oval(0xffffff,x-.009,.012,.214,.008,.009,.004)
      .oval(dark,x,.028,.196,.046,.008,.007);
    crown.oval(hair,x,.037,.19,.042,.007,.007)
      .oval(skin,side*.19,-.027,.002,.026,.046,.027);
  }
  const lids=eyes.mount(head,'eyes');
  lids.position.y=-.021;
  crown.oval(0x9d5852,0,-.114,.18,.028,.004,.004)
    .oval(skin,0,-.071,.197,.012,.013,.012);
  crown.add(hair,[[.075,.211,.216],[.14,.189,.185],[.198,.134,.138],[.24,.043,.05],[.242,0,0]]);
  const locks=spec.studio?32:detail?17:9;
  for(let i=0;i<locks;i++){
    const x=(i/(locks-1)-.5)*.38;
    const side=x<0?-1:1;
    const z=Math.sqrt(.046-x*x);
    const w=spec.studio?.022:detail?.035:.059;
    const end=Math.abs(x)>.145?-.21:.025+.026*Math.sin(i*4);
    crown.add(i%5===2?pale:hair,[
      [end,0,0,x+side*.015,z+.012],[.079,w,.027,x,z],
      [.158,w*.98,.042,x*.72,z*.76],[.225,0,0,x*.19,.035]
    ]);
  }
  if (spec.studio && style) {
    // Curved lids, catchlights, lower lashes and small temple braids.
    for (const side of [-1,1]) {
      const cx = side*.075;
      for (let i=0;i<15;i++) {
        const t = (i-7)/7;
        eyes.oval(dark,cx+side*t*.043,.029-.012*t*t+.004*t,.203,.005,.0045,.003);
        eyes.oval(0x834f54,cx+side*t*.041,-.032+.012*t*t,.199,.004,.0015,.002);
      }
      eyes.oval(pale,cx+.009,-.013,.214,.005,.004,.002);
      for (let i=0;i<9;i++) {
        const a = i*.58;
        crown.add(i%3===1 ? pale : hair,[
          [-.29+.045*Math.sin(a),0,0,side*(.18+.02*Math.cos(a)),.094],
          [-.132,.016,.015,side*(.193+i*.003),.103+i*.005],
          [.019,.021,.021,side*(.18+i*.003),.112+i*.003],
          [.16,.014,.015,side*.133,.12],[.207,0,0,side*.065,.068]
        ]);
      }
    }
  }
  crown.mount(head,'fringe');
  const fall=style?.fall ?? .26;
  const back=new Sections(spec.studio?20:detail?8:5);
  for(let i=0;i<11;i++){
    const t=(i-5)/5;
    const y=-(fall*(.85+.13*Math.cos(i*8)));
    const drape=Math.abs(t)>.79;
    back.add(i%4===0?pale:hair,[
      [y,0,0,t*.36,drape?.17:-.35],
      [y*.69,.084,.062,t*.295,drape?.14:-.27],
      [-.13,.077,.09,t*.197,drape?.037:-.145],
      [.081,.074,.087,t*.164,-.119],[.205,0,0,t*.1,-.073]
    ]);
  }
  const locksMesh=back.mount(head,'back-hair');
  if (!style && spec.silhouette === 1) {
    new Sections(n).add(dark,[[1.66,.32,.23],[1.82,.34,.26],[1.97,.23,.21]])
      .mount(group,'storm-collar');
  } else if (!style && spec.silhouette === 2) {
    new Sections(n).add(coat,[[1.13,.28,.14,0,-.25],[1.68,.31,.18,0,-.26],[1.95,.19,.12,0,-.23]])
      .mount(group,'field-pack');
  }
  const ears=[];
  if(fur) for(const side of [-1,1]){
    const h=spec.charId==='lingna'?.276:.217;
    const ear=new Sections(8)
      .add(hair,[[0,.094,.061],[.08,.083,.05,side*.032],[h,.002,.002,side*.105]])
      .add(0xffc1aa,[[.045,.053,.011,side*.021,.055],[h*.82,0,0,side*.086,.017]])
      .add(pale,[[.002,.052,.026,0,.049],[.118,.002,.002,side*.02,.069]])
      .mount(head,side<0?'ear-left':'ear-right');
    ear.position.set(side*.132,.145,0);
    ears.push(ear);
  }
  if(spec.charId==='buwen'){
    const petals=new Sections(6);
    for(let i=0;i<5;i++){
      for(let k=0;k<5;k++){
        const a=k*Math.PI*2/5;
        petals.oval(ivory,.022*i+.015*Math.cos(a),.029*i+.015*Math.sin(a),0,.012,.012,.007);
      }
      petals.oval(brass,.022*i,.029*i,.01,.009,.009,.005);
    }
    petals.mount(head,'blossom').position.set(-.195,.054,.114);
  }
  if(style?.mantle) {
    for(const side of [-1,1]) {
      const knot=new Sections(8);
      for(const k of [-1,1]) knot.oval(spec.charId==='yukino'?0x314d86:trim,k*.035,.01,.012,.038,.025,.015);
      knot.oval(brass,0,0,.03,.016,.016,.014).mount(head,'ribbon').position.set(side*.18,.109,.105);
    }
  }
  // Shape the coat as one continuous surface across the two torso hit zones.
  thorax.geometry.scale(.72,.89,.76);
  abdomen.geometry.scale(.82,.93,.82);
  thorax.material.color.setHex(coat);
  for(const bone of [larm,rarm,lleg,rleg,larm.children[0],rarm.children[0],lleg.children[0],rleg.children[0]]){
    bone.material=new THREE.MeshStandardMaterial({color:bone===lleg||bone===rleg?dark:coat,roughness:.8});
  }
  torso.add(skin,[[1.79,.105,.096],[2.02,.105,.095]])
    .add(coat,[[1.02,.23,.159],[1.15,.247,.16],[1.33,.197,.143],[1.5,.217,.158],[1.68,.27,.183],[1.81,.285,.146],[1.87,.21,.13],[1.91,.108,.11]])
    .add(dark,[[1.233,.231,.168],[1.3,.22,.159]])
    .add(trim,[[1.273,.226,.165],[1.289,.224,.164]])
    .add(dark,[[1.855,.17,.143],[1.945,.132,.132]])
    .oval(brass,0,1.27,.169,.044,.034,.012);
  for(const side of [-1,1]){
    torso.add(style?.mantle?trim:dark,[[1.28,.028,.019,.121*side,.13],[1.66,.034,.024,.156*side,.155],[1.85,.036,.024,.182*side,.093]]);
    torso.oval(trim,side*.212,1.185,.061,.068,.093,.074);
    if(style?.mantle) torso.add(coat,[[.53,0,0,side*.415,-.21],[.85,.14,.061,side*.344,-.143],[1.51,.102,.102,side*.243,-.083],[1.85,.114,.128,side*.22,0]]);
  }
  if(style){
    torso.add(style.mantle?coat:dark,[[.994,.292,.209],[1.12,.258,.179],[1.236,.225,.159]])
      .add(trim,[[.98,.298,.211],[1.008,.29,.208]]);
    for(let i=0;i<4;i++) torso.oval(brass,0,1.4+i*.11,.16+(i*.009),.012,.012,.01);
    torso.oval(trim,0,1.829,.148,.052,.048,.026);
  }
  if (style) {
    const sash=spec.charId==='kate'?ivory:trim;
    for(const side of [-1,1]){
      const offset=side*.177;
      torso.add(sash,[[1.52,0,0,side*.07,.179],[1.64,.038,.018,side*.101,.184],
        [1.83,.073,.032,offset,.137],[1.89,.056,.045,offset,.069]]);
      torso.add(style.mantle?brass:dark,[[1.04,.016,.012,side*.2,.145],[1.235,.029,.018,side*.163,.132]]);
    }
    if(spec.charId==='kate'){
      torso.add(ivory,[[1.81,.154,.172],[1.89,.193,.164],[1.94,.155,.151]]);
      torso.add(ivory,[[1.33,.012,.02,-.42,-.29],[1.54,.094,.021,-.337,-.19],[1.89,.088,.031,-.112,-.11]]);
    }
    if(spec.charId==='lingna') {
      torso.add(dark,[[1.286,.226,.166],[1.39,.214,.159]]);
      torso.add(trim,[[1.406,.019,.01,-.114,.159],[1.64,.019,.01,.12,.177],[1.85,.027,.025,.226,.117]]);
    }
  }
  if (spec.studio && style) {
    // Piping follows the uniform contours. Keep it in one vertex-colour mesh.
    for (const side of [-1,1]) {
      for (let j=0;j<3;j++) {
        const x = j*.011;
        torso.add(j===1?brass:trim,[[1.32,.006,.006,side*(.058+x),.15],
          [1.53,.008,.008,side*(.08+x),.162],[1.72,.008,.008,side*(.118+x),.162],
          [1.835,.009,.008,side*(.173+x),.115]]);
      }
      for(let j=0;j<6;j++) torso.oval(brass,side*.043,1.385+j*.071,.183,.012,.012,.006);
      torso.add(trim,[[1.71,.012,.01,side*.05,.176],[1.83,.052,.026,side*.101,.139],
        [1.924,.046,.027,side*.10,.082],[1.962,0,0,side*.094,.067]]);
    }
  }
  torso.mount(group,'uniform');
  for(const side of [-1,1]){
    const arm=side<0?larm:rarm, leg=side<0?lleg:rleg;
    const glove=new Sections(8);
    if(style){
      const sleeve=new Sections(9);
      sleeve.add(coat,[[-.28,.09,.09],[-.14,.112,.116],[-.04,.114,.122],[.036,.074,.075],[.052,0,0]])
        .add(trim,[[-.25,.105,.105],[-.22,.107,.107]])
        .oval(brass,side*.104,-.139,.007,.012,.036,.035)
        .mount(arm,'shoulder');
      arm.rotation.z=side*.075;
      arm.children[0].rotation.z=-side*.15;
      arm.children[0].rotation.x=side<0 ? -.54 : -.25;
      leg.rotation.z=side*.04;
    }
    glove.add(dark,[[-.39,.055,.067],[-.25,.074,.079]])
      .add(trim,[[-.28,.076,.082],[-.257,.076,.081]])
      .oval(dark,0,-.402,.012,.053,.085,.066)
      .oval(dark,-side*.043,-.39,.051,.023,.048,.024);
    if(detail) for(let i=0;i<4;i++) glove.oval(dark,0,-.464+.006*Math.abs(i-2),-.032+i*.029,.027,.05,.014);
    glove.mount(arm.children[0],'glove');
    const boot=new Sections(9);
    boot.add(dark,[[-.465,.103,.126],[-.30,.096,.10],[-.11,.11,.112]])
      .add(trim,[[-.154,.112,.115],[-.132,.112,.115]])
      .oval(dark,0,-.427,.058,.107,.074,.181)
      .add(0x171a22,[[-.518,.111,.181,0,.061],[-.475,.111,.183,0,.061]])
      .mount(leg.children[0],'boot').userData.thermalHeat=.39;
  }
  const tail=[];
  if(fur){
    const scale=style?.plume || 1;
    let parent=group;
    const radii=spec.charId==='kate' ? [.039,.047,.051,.05,.046,.042,.01] :
      [.052,.09,.119,.137,.14,.096,.009];
    for(let j=0;j<6;j++){
      const a=radii[j]*scale,b=radii[j+1]*scale;
      const tufts=new Sections(detail?16:8);
      const color=j>=4?pale:hair;
      tufts.add(color,[[-.165,b*.92,b*.92],[-.135,b,b],[-.067,(a+b)*.52,(a+b)*.52],[0,a,a],[.018,.9*a,.9*a]]);
      if(detail) for(let i=0;i<13;i++){
        const phi=i*2.4+j, x=Math.sin(phi), z=Math.cos(phi);
        const tip=j===5?.002:b*1.18;
        tufts.add(j===3&&i%3===0?pale:color,[
          [-.19+.022*Math.sin(i*7),.0005,.0005,tip*x,tip*z],
          [-.097,.23*a,.21*a,(a+b)*.46*x,(a+b)*.46*z],
          [0,.12*a,.13*a,a*.81*x,a*.81*z]]);
      }
      const joint=tufts.mount(parent,'tail-'+j);
      joint.position.set(0,j===0?1.086:-.15,j===0?-.133:0);
      tail.push(joint);
      parent=joint;
    }
  }
  let clock=(spec.charId?.length||1)*.72, speed=0;
  group.animateCast=(dt,motion=0,react=0)=>{
    clock+=Math.min(.1,dt);
    speed+=(motion-speed)*(1-Math.exp(-dt*8));
    if(style) {
      const breath=Math.sin(clock*1.94)*(1-speed);
      larm.rotation.z=-.075-.025*breath;
      rarm.rotation.z=.075+.022*breath;
      larm.children[0].rotation.x=-.54+.18*speed+.055*breath;
      rarm.children[0].rotation.x=-.25-.16*speed-.03*breath;
    }
    const blink=(clock%4.31);
    const weights=lids.morphTargetInfluences;
    if(weights?.length){
      lids.scale.y=1;
      const keys=lids.morphTargetDictionary;
      const expression=group.userData.expression;
      const smile=expression==='smiling'||expression==='relieved';
      const angry=expression==='angry'||expression==='serious';
      const relax=1-Math.exp(-Math.max(0,dt)*14);
      weights[keys.blink]=Math.max(expression==='tired'?.4:0,1-Math.abs(blink-.085)/.085);
      weights[keys.smile]+=((smile?1:Math.min(1,react+(spec.charId==='kate'?.46:.13)))-weights[keys.smile])*relax;
      weights[keys.anger]+=((angry?1:expression==='worried'?-.8:0)-weights[keys.anger])*relax;
      weights[keys.talk]+=((group.userData.speaking?Math.abs(Math.sin(clock*13))*.82:0)-weights[keys.talk])*relax;
    } else lids.scale.y=blink<.17?Math.max(.04,Math.abs(blink-.085)/.085):1;
    if(locksMesh.morphTargetInfluences?.length)
      locksMesh.morphTargetInfluences[0]=(.24+.58*speed)*Math.sin(clock*2.1);
    locksMesh.rotation.x=.024*Math.sin(clock*1.65)+speed*.092;
    for(let i=0;i<ears.length;i++){
      const flutter=Math.pow(Math.max(0,Math.cos(clock*1.7+i*.6)),22);
      ears[i].rotation.z=(i?1:-1)*(.07+.155*flutter+.19*react);
      ears[i].rotation.x=.045*Math.sin(clock*2.2+i)+.12*speed;
    }
    for(let i=0;i<tail.length;i++){
      const j=tail[i];
      j.rotation.x=(i===0?1.22:-.17)+.10*Math.sin(clock*2.45-i*.58)+.08*speed+.13*react;
      j.rotation.z=(i===0?.42:.12)*Math.sin(clock*1.62-i*.48)+.08*speed*Math.sin(clock*6-i*.7);
    }
  };
  group.animateCast(0);
}
