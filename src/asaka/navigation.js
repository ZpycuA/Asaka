// Stacked one-metre floor grids. Only a stair edge can change storeys.
// The same static bodies that block movement carve the grid, including doors.
const levels=[0,3.68,7.08];
const storey=y=>y>5.38?2:y>1.84?1:0;
export function floorGraph(size,bodies,flights,radius=.5){
  const n=size+1,half=size/2,area=n*n,total=area*3;
  const open=new Uint8Array(total),links=new Map();
  open.fill(1,0,area);
  const key=(x,z,k)=>k*area+(Math.round(z)+half)*n+Math.round(x)+half;
  const point=id=>({x:id%n-half,z:Math.floor(id%area/n)-half,y:levels[Math.floor(id/area)]});
  function paint(b,k,pad,v){
    const hw=(b.halfW||b.radius)+pad,hd=(b.halfD||b.radius)+pad;
    const lo=Math.max(-half+1,Math.ceil(b.position.x-hw)),hi=Math.min(half-1,Math.floor(b.position.x+hw));
    if(hi<lo)return;
    for(let z=Math.max(-half+1,Math.ceil(b.position.z-hd));z<=Math.min(half-1,b.position.z+hd);z++)
      open.fill(v,key(lo,z,k),key(hi,z,k)+1);
  }
  for(const b of bodies){
    if(!b.alive || !['roof','platform'].includes(b.surface))continue;
    const k=storey(b.yMax);
    if(Math.abs(b.yMax-levels[k])<.1)paint(b,k,0,1);
  }
  for(const b of bodies){
    if(!b.alive || b.surface==='step'||b.userData?.vehicle)continue;
    for(let k=0;k<3;k++){
      const floor=levels[k];
      if((b.yMin??b.position.y-b.halfH)<floor+2.35 && (b.yMax??b.position.y+b.halfH)>floor+.23)
        paint(b,k,radius+.04,0);
    }
  }
  // Prevent a horizontal path running across a flight. Align the approach
  // with the centre of the first tread before moving onto it.
  for(const [x,z,X,Z,width,low,high] of flights){
    const dx=Math.sign(X-x),dz=Math.sign(Z-z);
    const lower=storey(low),upper=storey(high);
    paint({position:{x:(X+x)/2,z:(Z+z)/2},halfW:dx?Math.abs(X-x)/2-.1:width/2+radius,
      halfD:dz?Math.abs(Z-z)/2-.1:width/2+radius},lower,0,0);
    const a=key(x-dx,z-dz,lower),b=key(X+dx,Z+dz,upper);
    if(!open[a]||!open[b])continue;
    links.set(a,b);links.set(b,a);
  }
  const previous=new Int32Array(total),queue=new Int32Array(total);
  function snap(p){
    const k=storey(p.y);
    let best=-1,d=Infinity;
    for(let r=0;r<=5;r++){
      for(let x=-r;x<=r;x++)for(let z=-r;z<=r;z++){
        if(Math.max(Math.abs(x),Math.abs(z))!==r)continue;
        const id=key(p.x+x,p.z+z,k);
        if(open[id] && x*x+z*z<d && Math.abs(p.x+x)<half && Math.abs(p.z+z)<half){best=id;d=x*x+z*z;}
      }
      if(best>=0)break;
    }
    return best;
  }
  function path(from,to){
    const start=snap(from),end=snap(to);
    if(start<0||end<0)return [];
    previous.fill(-1);previous[start]=start;
    let head=0,tail=1;
    queue[0]=start;
    const visit=(i,j)=>{
      if(open[j] && previous[j]===-1){previous[j]=i;queue[tail++]=j;}
    };
    while(head<tail && previous[end]===-1){
      const i=queue[head++];
      if(links.has(i))visit(i,links.get(i));
      if(i%n===0||i%n===size||i%area<n||i%area>=area-n)continue;
      for(const dx of [-1,1]){
        visit(i,i+dx);visit(i,i+dx*n);
        if(open[i+dx]){
          if(open[i+n])visit(i,i+dx+n);
          if(open[i-n])visit(i,i+dx-n);
        }
      }
    }
    if(previous[end]===-1)return [];
    const route=[];
    for(let i=end;i!==start;i=previous[i]){
      const p=point(i);
      if(links.get(previous[i])===i)p.flight=true;
      route.push(p);
    }
    return route.reverse();
  }
  return {path,links,point};
}

export function guide(world,actor,x,z,y,speed){
  const b=actor.body,now=world.time;
  const pos={x:b.position.x,z:b.position.z,y:b.footY};
  const goal={x,z,y:y??pos.y};
  const wide=b.radius>.6;
  const cache=world._floors??=new Map();
  let graph=cache.get(wide);
  const version=world.physics.staticBodies.length;
  if(!graph||graph.version!==version){
    graph=floorGraph(world.layout.size,world.physics.staticBodies,world.layout.transfer.flights,wide?.85:.5);
    graph.version=version;cache.set(wide,graph);
  }
  let nav=actor._floorRoute;
  const flight=nav?.route[nav.index]?.flight;
  if(!nav||nav.graph!==graph||(!flight && now>=nav.retry &&
    (Math.hypot(nav.goal.x-x,nav.goal.z-z)>2 || storey(nav.goal.y)!==storey(goal.y) || now>nav.expire))){
    const route=graph.path(pos,goal);
    nav=actor._floorRoute={route,index:0,goal,graph,retry:now+.55,expire:now+(route.length?6:1.8),last:now,best:Infinity};
  }
  let next=nav.route[nav.index];
  while(next && Math.hypot(next.x-pos.x,next.z-pos.z)<.36 && Math.abs(pos.y-next.y)<.42){
    next=nav.route[++nav.index];nav.last=now;nav.best=Infinity;
  }
  if(!next){
    b.velocity.x=b.velocity.z=0;
    return false;
  }
  const dx=next.x-pos.x,dz=next.z-pos.z,d=Math.hypot(dx,dz);
  if(d< nav.best-.09){nav.best=d;nav.last=now;}
  if(now-nav.last>1.4){actor._floorRoute=null;return false;}
  const scale=Math.min(speed,next.flight?4.6:7,d*12)/Math.max(d,.001);
  b.velocity.x=dx*scale;b.velocity.z=dz*scale;b.wake();
  if(!actor.targetEntity?.alive)actor.angle=Math.atan2(dz,dx);
  actor._guidedAt=now;
  return true;
}
