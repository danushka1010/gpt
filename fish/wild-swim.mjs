// One consistent, continuous view of the server's wild swimmers. No mesh
// interpolation, escape animation, or roster grace changes a combat result.
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
const mix=(a,b,t)=>a+(b-a)*t;
const turnAngle=n=>Math.atan2(Math.sin(n),Math.cos(n));
const validEpoch=n=>Number.isSafeInteger(n)&&n>=946684800000&&n<8640000000000000;
const nearNumber=(x,y)=>Number.isFinite(x)&&Math.abs(x-y)<15000;

function derivative(a,b,axis,dt){
  const d=b[axis]-a[axis],u=d/dt;
  if(Math.abs(u)<.001)return 0;
  // Constrain each Hermite tangent to the direction of the endpoint.
  // At the crest of an orbit it cannot overshoot into nearby coral.
  const t=axis==="x"?b.vx:axis==="y"?b.vy:b.vz;
  return t*u>0?Math.sign(u)*Math.min(Math.abs(t),2*Math.abs(u)):0;
}
function interpolate(a,b,axis,dt,t,t2,t3){
  const v="v"+axis,d=b[axis]-a[axis],u=d/dt;
  const first=a[v]*u>0?Math.sign(u)*Math.min(Math.abs(a[v]),2*Math.abs(u)):0;
  const second=derivative(a,b,axis,dt);
  return (2*t3-3*t2+1)*a[axis]+(t3-2*t2+t)*first*dt+(-2*t3+3*t2)*b[axis]+(t3-t2)*second*dt;
}
const band=(age,full,max)=>{
  const d=clamp(age-full,0,max-full);
  return Math.min(age,full)+d*(1-.5*d/(max-full));
};
export const WILD_GRACE=1030;
export const keepWildSlot=(entry,stamp,me)=>{
  const r=entry.actor.root.position;
  return stamp-entry.wildSeen<WILD_GRACE&&((r.x-me.x)**2+(r.y-me.y)**2+(r.z-me.z)**2)<53**2;
};

export class WildSwimmer {
  constructor(row,stamp,epoch,clock){this.frames=[];this.reset(row,stamp,epoch,clock);}
  reset(row,stamp,epoch,clock){
    this.frames.length=0;this.server=false;this.fear=this.chase=0;this.hurtAt=-Infinity;
    this.blocked=false;this.renderEpoch=null;
    this.push(row,stamp,epoch,clock);
  }
  push(row,stamp,epoch,clock){
    const serverNow=clock.epoch(stamp),rawStamp=validEpoch(row.poseAt)?row.poseAt:epoch;
    const timed=validEpoch(rawStamp)&&nearNumber(serverNow,rawStamp);
    if(timed!==this.server){this.server=timed;this.frames.length=0;}
    const at=timed?rawStamp:stamp;
    const past=this.frames.at(-1);
    if(past&&at<=past.at)return false;
    const yaw=Number.isFinite(row.yaw)?row.yaw:0,pitch=Number.isFinite(row.pitch)?clamp(row.pitch,-1.25,1.25):null;
    const behavior=row.behavior==="flee"||row.behavior==="pursue"?row.behavior:"";
    const dt=past?Math.max(.045,(at-past.at)*.001):.25;
    let {vx,vy,vz}=row;
    if(![vx,vy,vz].every(Number.isFinite)){
      vx=past?(row.x-past.x)/dt:0;vy=past?(row.y-past.y)/dt:0;vz=past?(row.z-past.z)/dt:0;
      if(!timed&&past&&!behavior){
        const w=1-Math.exp(-dt*6);
        vx=mix(past.vx,vx,w);vy=mix(past.vy,vy,w);vz=mix(past.vz,vz,w);
      }
    }
    const speed=Math.hypot(vx,vy,vz),f=Math.min(1,10.5/(speed||1));
    this.frames.push({at,x:row.x,y:row.y,z:row.z,yaw,pitch,vx:vx*f,vy:vy*f,vz:vz*f,behavior});
    if(this.frames.length>5)this.frames.shift();
    return true;
  }
  hurt(stamp){if(Number.isFinite(stamp)&&stamp>this.hurtAt)this.hurtAt=stamp;}
  sample(stamp,clock,out){
    const frames=this.frames,b=frames.at(-1),a=frames.at(-2);
    const epoch=this.server?(clock.epoch(stamp)??b.at):stamp;
    // Small latency budget: follow the shared motion clock rather than
    // assigning a new onset each time our HTTP response finally arrives.
    const target=epoch-(this.server?clamp(clock.delay*.44,12,37):22);
    let x=b.x,y=b.y,z=b.z,vx=b.vx,vy=b.vy,vz=b.vz,yaw=b.yaw,pitch=b.pitch,orbitAt=b.at;
    if(target<b.at&&frames.length>1){
      let i=1;
      while(i<frames.length-1&&frames[i].at<target)i++;
      const left=frames[i-1],right=frames[i],dt=Math.max(.025,(right.at-left.at)*.001);
      const t=clamp((target-left.at)/Math.max(1,right.at-left.at),0,1),t2=t*t,t3=t2*t;
      orbitAt=mix(left.at,right.at,t);
      x=interpolate(left,right,"x",dt,t,t2,t3);
      y=interpolate(left,right,"y",dt,t,t2,t3);
      z=interpolate(left,right,"z",dt,t,t2,t3);
      vx=mix(left.vx,right.vx,t);vy=mix(left.vy,right.vy,t);vz=mix(left.vz,right.vz,t);
      yaw=left.yaw+turnAngle(right.yaw-left.yaw)*t;
      pitch=left.pitch!=null&&right.pitch!=null?mix(left.pitch,right.pitch,t):b.pitch;
    }else if(target>b.at){
      const age=(target-b.at)*.001,lead=band(age,.27,.6);
      orbitAt=b.at+lead*1000;
      const dt=a?Math.max(.07,(b.at-a.at)*.001):1;
      // A stable measured orbit bends through the interpolation period.
      // Don't extend a short aggressive sprint past its last known course.
      const curve=a&&!b.behavior&&dt<.75?(this.server?.75:.16):0;
      const ax=curve*clamp((vx-(a?.vx??vx))/dt,-4,4),
        ay=curve*clamp((vy-(a?.vy??vy))/dt,-2,2),
        az=curve*clamp((vz-(a?.vz??vz))/dt,-4,4);
      x+=(vx+ax*lead*.5)*lead;y+=(vy+ay*lead*.5)*lead;z+=(vz+az*lead*.5)*lead;
      const decel=1-clamp((age-.27)/.33,0,1);
      vx=(vx+ax*lead)*decel;vy=(vy+ay*lead)*decel;vz=(vz+az*lead)*decel;
      const angular=a?clamp(turnAngle(b.yaw-a.yaw)/dt,-2.9,2.9):0;
      yaw+=angular*band(age,.14,.39);
    }
    out.x=x;out.y=y;out.z=z;out.vx=vx;out.vy=vy;out.vz=vz;
    out.yaw=yaw;out.pitch=pitch??clamp(Math.atan2(vy,Math.max(.15,Math.hypot(vx,vz))),-.55,.55);
    out.behavior=b.behavior;out.epoch=this.server?orbitAt:null;
    return out;
  }
  follow(root,goal,dt,length,openWater){
    const x=root.x,y=root.y,z=root.z;
    let dx=goal.x-x,dy=goal.y-y,dz=goal.z-z;
    const lengthStep=Math.hypot(dx,dy,dz);
    if(lengthStep<.0002){this.blocked=false;this.renderEpoch=goal.epoch;return false;}
    const pace=Math.min(9,1.65+Math.hypot(goal.vx,goal.vy,goal.vz)*1.36+(goal.behavior?1.2:0));
    const a=Math.min(1-Math.exp(-dt*15),dt*pace/lengthStep);
    dx*=a;dy*=a;dz*=a;
    const probes=Math.max(1,Math.ceil(a*lengthStep/.17));
    const pad=clamp(.033+.016*length,.035,.12),draft=clamp(.046+length*.022,.053,.19);
    let f=0;
    for(let i=1;i<=probes;i++){
      const u=i/probes;
      if(!openWater(x+dx*u,y+dy*u,z+dz*u,pad,draft))break;
      f=u;
    }
    this.blocked=f<1;
    if(f>0){
      root.set(x+dx*f,y+dy*f,z+dz*f);
      // Bite hints describe the actual interpolated picture, not a newer
      // server pose that the swimmer has yet to reach. A clipped route
      // cannot claim an ahead-of-render contact time.
      this.renderEpoch=goal.epoch==null?null:
        this.renderEpoch==null?goal.epoch:mix(this.renderEpoch,goal.epoch,a*f);
      return true;
    }
    // Don't hide/delete a body if its next control point is slightly behind
    // a streamed rock; test tangential slip instead of waiting for the
    // orbit to become visible on the opposite side.
    dx/=probes;dy/=probes;dz/=probes;
    if(Math.abs(dx)>Math.abs(dz)){
      if(Math.abs(dz)>.0003&&openWater(x,y,z+dz,pad,draft)){root.z+=dz;return true;}
      if(Math.abs(dx)>.0003&&openWater(x+dx,y,z,pad,draft)){root.x+=dx;return true;}
    }else{
      if(Math.abs(dx)>.0003&&openWater(x+dx,y,z,pad,draft)){root.x+=dx;return true;}
      if(Math.abs(dz)>.0003&&openWater(x,y,z+dz,pad,draft)){root.z+=dz;return true;}
    }
    if(Math.abs(dy)>.0003&&openWater(x,y+dy,z,pad,draft)){root.y+=dy;return true;}
    return false;
  }
  posture(dt,stamp,goal,actualSpeed,out){
    const moved=Math.hypot(goal.vx,goal.vz);
    this.fear=mix(this.fear,Number(stamp-this.hurtAt<460||goal.behavior==="flee"),1-Math.exp(-dt*7.8));
    this.chase=mix(this.chase,Number(goal.behavior==="pursue"),1-Math.exp(-dt*7.1));
    // Strong tail effort through the escape, supple fluttering near standstill.
    // The shader's real per-species tail stiffness and fin lengths remain.
    out.yaw=goal.yaw;out.pitch=goal.pitch;
    out.energy=Math.max(actualSpeed,.44)+.86*this.fear+.54*this.chase;
    out.urgency=Math.max(this.fear,this.chase);out.moving=moved>.12;
    return out;
  }
}
