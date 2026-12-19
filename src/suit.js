export function suitTick(p,dt,time){
  const s=p.suit??={heat:0,trip:false,target:null};
  const battery=p.exo?.battery;
  s.heat=Math.max(0,s.heat-dt*9);
  if(s.heat>=96)s.trip=true;
  if(s.heat<38)s.trip=false;
  s.reserve=!(battery?.dur>(battery?.durMax||300)*.1);
  s.ready=!!(p.exoVisor && !s.reserve && !s.trip && time>=(p._exoBootUntil||0));
  if(!s.ready||!p.exoAutoFire || time-s.seen>.15)s.target=null;
  return s;
}
export function trackSuitTarget(p,target,time){
  const s=p.suit;
  if(target!==s.target){s.target=target;s.since=time;}
  s.seen=time;
  return !!target && time-s.since>=.23;
}
export function frontContact(p,e){
  const x=e.body.position.x-p.body.position.x,z=e.body.position.z-p.body.position.z;
  return x*Math.sin(p.angle)-z*Math.cos(p.angle)>.55*Math.hypot(x,z);
}
