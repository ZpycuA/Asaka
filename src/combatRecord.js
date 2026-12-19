// Keep replay snapshots independent of the rolling frame buffer. Enemy slots
// are shared by allies and opponents, the local player is stored in frame.p.
export function deathRecord(world,victim,source){
  const victimIdx=world.enemies.indexOf(victim);
  const killerIdx=source===victim?-1:world.enemies.indexOf(source);
  const killer=world.enemies[killerIdx];
  const frames=world._replayBuf.slice();
  const last=frames.at(-1);
  if(last){
    const fall={...last,t:Math.max(world.time,last.t)+.28,p:{...last.p},enemies:last.enemies.map(e=>({...e}))};
    const actor=victim===world.player?fall.p:fall.enemies[victimIdx];
    if(actor)Object.assign(actor,{alive:false,downed:true,hp:0});
    frames.push(fall);
  }
  return {victimIdx,killerIdx,killerName:killer?.allyName || (killer?.spec?world.engine.i18n.t(killer.spec.name):
    source===world.player?'玩家':'未知来源'),killerFaction:killer?.spec?.faction||'',
    frames:frames.length>=2?frames:[],shots:world._replayShots.slice(-120),fx:world._replayFx.slice(-160),time:world.time};
}

export function inLootReach(body,loot,radius){
  const height=loot.floorY??0;
  const foot=body.position.y-(body.halfH??.9);
  return Math.abs(foot-height)<1.45 && Math.hypot(body.position.x-loot.x,body.position.z-loot.z)<radius;
}

export function dropFloor(physics,x,z,foot){
  let top=0;
  for(const b of physics.staticBodies){
    if(!b.alive||b.shape!=='aabb'||b.yMax>foot+.24||b.yMax<=top)continue;
    if(Math.abs(x-b.position.x)<=b.halfW && Math.abs(z-b.position.z)<=b.halfD)top=b.yMax;
  }
  return top;
}
