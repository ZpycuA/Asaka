// Coordinates are percentages of the playable viewport. Sizes use the short edge.
export const layout = {
  actions:[22,9], zoomCycle:[26,21], lean_left:[16,43], lean_right:[23,43],
  fire_left:[12,60,17], bag:[4,69], throwWheel:[23,68,12], medWheel:[28,81,12],
  skill1:[76,32],skill2:[83,32],ads:[86,49,11], fire:[81,67,19],
  prone:[96,60],crouch:[78,89],reload:[70,80],jump:[94,74],interact:[69,65],
  switchWeapon:[60,81],holdBreath:[78,48],hazardAction:[35,69],
  slide:[43,81],roll:[51,81],throw:[31,55],tailStrike:[69,47],
  allyCare:[36,82],droneControl:[34,20],exoVisor:[41,20],exoJet:[48,20],exoAuto:[55,20],
  fireMode:[62,20],sideSight:[69,20],inspectWeapon:[30,9],laserToggle:[75,9],lightToggle:[82,9]
};
export function positions(map) {
  let next=0;
  return Object.fromEntries(Object.entries(map).filter(([,v])=>v.mobile).map(([id])=>
    [id, layout[id] || [34+7*next++,32]]));
}
export function place(el, pos) {
  const [x,y,size=9,alpha=70]=pos;
  const d='clamp(30px,'+size+'vmin,124px)';
  Object.entries({position:'absolute',width:d,height:d,left:'clamp(0px, calc('+x+'% - '+d+' / 2), calc(100% - '+d+'))',
    top:'clamp(0px, calc('+y+'% - '+d+' / 2), calc(100% - '+d+'))',bottom:'auto',right:'auto',
    opacity:alpha/100,background:'rgba(15,20,24,.45)',border:'1px solid #ffffff99',color:'white',
    'border-radius':'50%','pointer-events':'auto','font-size':'clamp(10px,1.7vmin,15px)',
    'box-shadow':'none','text-align':'center','touch-action':'none'}).forEach(([k,v])=>el.style.setProperty(k,v,'important'));
}
export function bindings(map, profile) {
  const keys=profile.get('input.bindings',{}) || {};
  return Object.fromEntries(Object.entries(map).map(([id,cfg])=>[id, keys[id]?{...cfg,keys:[keys[id]]}:cfg]));
}
const panels={
  'nearby-list':['附近物品',66,63,67],
  'top-left':['任务',15,14,60],
  'world-clock':['时间',50,5,68],
  'bottom-left':['状态',15,79,65],
  'training-settings-btn':['靶场设置',59,8,90]
};
export function placePanels(profile){
  const saved=profile.get('input.layout',{}) || {};
  for(const [id,[,x,y,opacity]] of Object.entries(panels)){
    const el=document.getElementById(id);
    if(!el)continue;
    const point=saved[id] || [x,y,9,opacity];
    el.style.opacity=point[3]/100;
    if(!saved[id] && !['nearby-list','training-settings-btn'].includes(id))continue;
    for(const [key,value] of Object.entries({left:point[0]+'%',top:point[1]+'%',right:'auto',bottom:'auto',transform:'translate(-50%,-50%)'}))
      el.style.setProperty(key,value,'important');
  }
}
export function editControls(app,map) {
  map={...map};
  for(const [id,[label,x,y,alpha]] of Object.entries(panels)){
    map[id]={label,mobile:true};
    layout[id]=[x,y,9,alpha];
  }
  const profile=app.engine.profile;
  let points={...positions(map),...profile.get('input.layout',{})};
  for(const id of Object.keys(points))if(!map[id]?.mobile)delete points[id];
  let keys={...profile.get('input.bindings',{})};
  const ui=document.createElement('dialog');
  ui.className='control-editor';
  ui.innerHTML='<div></div><section><select></select><button id="assign"></button><label>尺寸<input type="range" min="5" max="24"></label><label>不透明度<input type="range" min="15" max="100"></label><button id="reset">恢复默认</button><button id="save">保存</button><button id="cancel">取消</button></section>';
  document.body.append(ui);
  ui.showModal();
  const select=ui.querySelector('select'), [size,alpha]=ui.querySelectorAll('input'), assign=ui.querySelector('#assign');
  const buttons={};
  const label=id=>map[id].label || ({skill1:'技能一',skill2:'技能二',fire_left:'副开火'})[id] || id;
  for(const id of Object.keys(map)){
    select.add(new Option(label(id),id));
    if(!points[id])continue;
    const b=buttons[id]=document.createElement('button');
    b.textContent=label(id);
    ui.firstChild.append(b);
    b.onpointerdown=e=>{
      b.setPointerCapture(e.pointerId);
      select.value=id;
      sync();
    };
    b.onpointermove=e=>{
      if(!b.hasPointerCapture(e.pointerId))return;
      const p=points[id];
      p[0]=Math.max(0,Math.min(100,e.clientX/innerWidth*100));
      p[1]=Math.max(0,Math.min(100,e.clientY/innerHeight*100));
      place(b,p);
    };
  }
  function sync(){
    const id=select.value,p=points[id];
    const cfg=bindings(map,{get:()=>keys})[id];
    assign.textContent='按键 '+(cfg.keys?.join('/')||cfg.mouse||'未设');
    assign.disabled=id==='fire_left'||!!panels[id];
    size.disabled=!p||!!panels[id];alpha.disabled=!p;
    size.value=p?.[2]??9;
    alpha.value=p?.[3]??70;
    for(const [k,b] of Object.entries(buttons)){
      place(b,points[k]);
      b.style.outline=k===id?'2px solid white':'none';
    }
  }
  points=structuredClone(points);
  select.onchange=sync;
  size.oninput=alpha.oninput=()=>{
    const id=select.value;
    points[id]=[...points[id].slice(0,2),+size.value,+alpha.value];
    place(buttons[id],points[id]);
  };
  let listening=false;
  assign.onclick=()=>{listening=true;assign.textContent='请按键';};
  ui.onkeydown=e=>{
    e.stopPropagation();
    if(!listening || e.key==='Escape')return;
    e.preventDefault();
    const k=e.key.toLowerCase();
    const conflict=Object.entries(bindings(map,{get:()=>keys})).find(([id,c])=>id!==select.value&&c.keys?.includes(k));
    if(conflict || ['alt','backspace','f1'].includes(k)){
      assign.textContent=conflict?'已用于'+label(conflict[0]):'保留键';
      return;
    }
    keys[select.value]=k;
    listening=false;
    sync();
  };
  ui.querySelector('#reset').onclick=()=>{points=structuredClone(positions(map));keys={};sync();};
  ui.querySelector('#save').onclick=()=>{
    profile.set('input.layout',points);
    profile.set('input.bindings',keys);
    app.world?._registerInputActions();
    for(const [id,b] of Object.entries(app._mobileButtons||{}))if(points[id])place(b,points[id]);
    placePanels(profile);
    app._persistActiveSettings();
    ui.close();
  };
  ui.querySelector('#cancel').onclick=()=>ui.close();
  ui.onclose=()=>ui.remove();
  sync();
}
