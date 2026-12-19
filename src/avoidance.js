import { sites, radii, length, wormAt, wormVisible } from './sandworm.js';

// Conservative spherical aircraft bound, including articulated blades.
const aircraftRadius = 16;
const radius = i => aircraftRadius + 19 * radii[i];
const routeNear = (p,i) => Math.hypot(p.x-sites[i+2][0],p.z-sites[i+2][1]) < 850;

// Closest point on a continuous body segment, not just a sampled ring.
export function closestPoint(p,a,b) {
  const d=b.map((v,k)=>v-a[k]);
  const q=[p.x-a[0],p.y-a[1],p.z-a[2]];
  const t=Math.max(0,Math.min(1,q.reduce((s,v,k)=>s+v*d[k],0)/(d.reduce((s,v)=>s+v*v,0)||1)));
  return a.map((v,k)=>v+t*d[k]);
}
export function nearestBody(p,i,time,ground) {
  let best=null, distance=Infinity;
  let a=wormAt(i,time,-3);
  for(let s=1;s<=length+5;s+=4) {
    const b=wormAt(i,time,s), c=closestPoint(p,a,b); a=b;
    if(c[1]+19*radii[i]<ground(c[0],c[2])-1) continue;
    const d=Math.hypot(p.x-c[0],p.y-c[1],p.z-c[2]);
    if(d<distance){distance=d;best=c;}
  }
  return {point:best,distance};
}
export function predictEncounter(p,time,ground,velocity) {
  const v=velocity || {x:Math.sin(p.yaw)*p.speed,z:Math.cos(p.yaw)*p.speed,y:p.climb};
  const horizon=2.8+Math.min(1.2,p.speed/80);
  for(let t=0;t<=horizon;t+=0.12){
    const q={x:p.x+v.x*t,z:p.z+v.z*t,y:p.y+v.y*t};
    q.y=Math.max(q.y,ground(q.x,q.z)+2.6);
    for(let i=0;i<radii.length;i++){
      if(!routeNear(q,i)||!wormVisible(i,time+t)||q.y>100+radius(i)+12)continue;
      const hit=nearestBody(q,i,time+t,ground);
      if(hit.distance<radius(i)+12){
        const [x,,z]=hit.point;
        return {i,t,side:(q.x-x)*Math.cos(p.yaw)-(q.z-z)*Math.sin(p.yaw)>=0?1:-1};
      }
    }
  }
  return null;
}
// Emergency clearance is a fallback, not the normal steering mechanism.
export function keepClear(p,time,ground){
  let moved=false;
  for(let pass=0;pass<12;pass++){
    let changed=false;
    for(let i=0;i<radii.length;i++){
      if(!routeNear(p,i)||!wormVisible(i,time))continue;
      const hit=nearestBody(p,i,time,ground), safe=radius(i)+1;
      if(hit.distance>=safe)continue;
      const [x,y,z]=hit.point, dx=p.x-x,dz=p.z-z,dy=p.y-y;
      const h=Math.hypot(dx,dz);
      if(dy>=0 && h<safe*.8) p.y=y+Math.sqrt(safe*safe-h*h)+.1;
      else {const step=Math.sqrt(Math.max(0,safe*safe-dy*dy))-h+.1;p.x+=step*(h?dx/h:1);p.z+=step*(h?dz/h:0);}
      changed=moved=true;
    }
    if(!changed)break;
  }
  return moved;
}
export function createAssist(){
  let nextScan=0,until=0,side=1,weight=0;
  return (p,time,dt,ground,previous)=>{
    if(time>=nextScan){
      nextScan=time+.08;
      const velocity=previous&&dt>0?{x:(p.x-previous.x)/dt,y:(p.y-previous.y)/dt,z:(p.z-previous.z)/dt}:undefined;
      const risk=predictEncounter(p,time,ground,velocity);
      if(risk){if(time>=until)side=risk.side;until=time+1.1;}
    }
    const active=time<until;
    weight+=((active?1:0)-weight)*(1-Math.exp(-dt*(active?12:5)));
    if(weight>.01){
      const turn=side*weight;
      p.yaw+=turn*dt*(.65+Math.min(.75,p.speed*.012));
      p.roll+=(-side*.55-p.roll)*(1-Math.exp(-10*weight*dt));
      p.speed=Math.max(0,p.speed-60*weight*dt);
      p.x+=Math.cos(p.yaw)*turn*26*dt;p.z-=Math.sin(p.yaw)*turn*26*dt;
      const old=p.climb;p.climb+=(35-p.climb)*(1-Math.exp(-12*weight*dt));p.y+=(p.climb-old)*dt;
    }
    const corrected=keepClear(p,time,ground);
    if(corrected)until=time+1.1;
    return {active:active||corrected,weight,corrected};
  };
}
