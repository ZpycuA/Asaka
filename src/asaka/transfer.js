// One layout for collision, navigation and visible steelwork. Stair ends are
// measured at the deck edges. Keep each rise below PhysicsWorld's 25 cm limit.
export function transferLayout(layout){
  if(!layout.transfer)return layout;
  const obstacles=layout.obstacles.slice();
  const add=(type,x,z,w,d,yMin,yMax,color=0x566b76)=>obstacles.push({
    type,x,z,w,d,yMin,yMax,color,noPoi:yMin>2||type==='step',walkway:true
  });
  for(const [x,z,w,d,top] of layout.transfer.decks){
    add('platform',x,z,w,d,top-.32,top,0x758691);
  }
  for(const [x,z,toX,toZ,width,base,top] of layout.transfer.flights){
    const count=Math.ceil((top-base)/.19),dx=(toX-x)/count,dz=(toZ-z)/count;
    for(let i=0;i<count;i++){
      const h=base+(i+1)*(top-base)/count;
      add('step',x+dx*(i+.5),z+dz*(i+.5),Math.abs(dx)||width,Math.abs(dz)||width,
        base? h-.35:0,h,0x85949d);
    }
  }
  for(const [x,z,h] of layout.transfer.columns){
    add('pillar',x,z,.56,.56,0,h-.32);
  }
  for(const [x,z,w,d,h] of layout.transfer.barriers){
    add('lowWall',x,z,w,d,h,h+.89,0xbd7334);
  }
  for(const [x,z,w,d,h] of layout.transfer.plant){
    add('crate',x,z,w,d,h,h+1.68,0x608282);
  }
  return {...layout,obstacles};
}
