import {SwimPlayhead,SwimSpring,coastDistance,coastSpeed,glideBetween} from "./swim-smoothing.mjs?v=42";

// One consistent, continuous view of the server's wild swimmers. No mesh
// interpolation, escape animation, or roster grace changes a combat result.
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
const mix=(a,b,t)=>a+(b-a)*t;
const turnAngle=n=>Math.atan2(Math.sin(n),Math.cos(n));
const validEpoch=n=>Number.isSafeInteger(n)&&n>=946684800000&&n<8640000000000000;
const nearNumber=(x,y)=>Number.isFinite(x)&&Math.abs(x-y)<15000;

export const WILD_GRACE=1420;
export const keepWildSlot=(entry,stamp,me)=>{
  const r=entry.actor.root.position;
  return stamp-entry.wildSeen<WILD_GRACE&&((r.x-me.x)**2+(r.y-me.y)**2+(r.z-me.z)**2)<59**2;
};

export class WildSwimmer {
  constructor(row,stamp,epoch,clock){
    this.frames=[];this.timeline=new SwimPlayhead();this.spring=new SwimSpring();
    this.reset(row,stamp,epoch,clock);
  }
  reset(row,stamp,epoch,clock){
    this.frames.length=0;this.server=false;this.fear=this.chase=0;this.hurtAt=-Infinity;
    this.blocked=false;this.renderEpoch=null;
    this.timeline.reset();this.spring.reset();
    this.push(row,stamp,epoch,clock);
  }
  push(row,stamp,epoch,clock){
    const serverNow=clock.epoch(stamp),rawStamp=validEpoch(row.poseAt)?row.poseAt:epoch;
    const timed=validEpoch(rawStamp)&&nearNumber(serverNow,rawStamp);
    if(timed!==this.server){this.server=timed;this.frames.length=0;this.timeline.reset();}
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
    // These paths carry analytic velocity, so a much smaller cushion than
    // other players' steering suffices, even on a delayed room snapshot.
    const target=this.timeline.read(stamp,epoch-(this.server?clamp(clock.delay*.57,22,55):32));
    let yaw=b.yaw,pitch=b.pitch,orbitAt=b.at;
    out.x=b.x;out.y=b.y;out.z=b.z;out.vx=b.vx;out.vy=b.vy;out.vz=b.vz;
    if(target<b.at&&frames.length>1){
      let i=1;
      while(i<frames.length-1&&frames[i].at<target)i++;
      const left=frames[i-1],right=frames[i],dt=Math.max(.025,(right.at-left.at)*.001);
      const t=clamp((target-left.at)/Math.max(1,right.at-left.at),0,1);
      orbitAt=mix(left.at,right.at,t);
      glideBetween(left,right,dt,t,out);
      yaw=left.yaw+turnAngle(right.yaw-left.yaw)*t;
      pitch=left.pitch!=null&&right.pitch!=null?mix(left.pitch,right.pitch,t):b.pitch;
    }else if(target>=b.at){
      const age=(target-b.at)*.001;
      // Quantized steering affects an aggressive fish more than a stable
      // orbit. Keep prediction shorter for the former.
      const slack=this.server?clamp(((clock.rtt??80)-170)*.001,0,.23):0;
      const coast=b.behavior?.25:.41+slack,fade=b.behavior?.32:.47+slack*.45;
      const lead=coastDistance(age,coast,fade),rest=coastSpeed(age,coast,fade);
      orbitAt=b.at+lead*1000;
      const dt=a?Math.max(.07,(b.at-a.at)*.001):1;
      const curve=a&&!b.behavior&&dt<.88?(this.server?.89:.16):0;
      const ax=curve*clamp((b.vx-(a?.vx??b.vx))/dt,-4,4),
        ay=curve*clamp((b.vy-(a?.vy??b.vy))/dt,-2,2),
        az=curve*clamp((b.vz-(a?.vz??b.vz))/dt,-4,4);
      out.x+=(b.vx+ax*lead*.5)*lead;out.y+=(b.vy+ay*lead*.5)*lead;out.z+=(b.vz+az*lead*.5)*lead;
      out.vx=(b.vx+ax*lead)*rest;out.vy=(b.vy+ay*lead)*rest;out.vz=(b.vz+az*lead)*rest;
      const angular=a?clamp(turnAngle(b.yaw-a.yaw)/dt,-2.9,2.9):0;
      yaw+=angular*coastDistance(age,b.behavior?.11:.24,.23);
    }else{
      out.vx=out.vy=out.vz=0;
    }
    out.yaw=yaw;out.pitch=pitch??clamp(Math.atan2(out.vy,Math.max(.15,Math.hypot(out.vx,out.vz))),-.55,.55);
    out.behavior=b.behavior;out.epoch=this.server?orbitAt:null;
    return out;
  }
  follow(root,goal,dt,length,openWater){
    const x=root.x,y=root.y,z=root.z,m=this.spring;
    const pace=Math.min(9,1.65+Math.hypot(goal.vx,goal.vy,goal.vz)*1.36+(goal.behavior?1.2:0));
    const step=m.propose(root,goal,dt,20,pace);
    if(step<.00002){
      this.blocked=false;
      if(Math.hypot(goal.x-x,goal.y-y,goal.z-z)<.01)this.renderEpoch=goal.epoch;
      return false;
    }
    let {dx,dy,dz}=m;
    const probes=Math.max(1,Math.ceil(step/.17));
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
      if(f<1)m.constrained(dx*f,dy*f,dz*f,dt);
      // Bite hints still use the position actually drawn. Never advance our
      // hint if geometry pinned the body to the other side of a rock.
      const speed2=goal.vx**2+goal.vy**2+goal.vz**2;
      const lag=(goal.vx*(goal.x-root.x)+goal.vy*(goal.y-root.y)+goal.vz*(goal.z-root.z))/Math.max(.05,speed2);
      const confirmed=goal.epoch==null?null:goal.epoch-clamp(lag*1000,0,220);
      this.renderEpoch=confirmed==null?null:this.renderEpoch==null?confirmed:mix(this.renderEpoch,confirmed,1-Math.exp(-dt*22));
      return true;
    }
    // If the proposed course touches streamed rock, allow a tangential
    // slip, but never teleport a body through to a newer sample.
    dx/=probes;dy/=probes;dz/=probes;
    if(Math.abs(dx)>Math.abs(dz)){
      if(Math.abs(dz)>.0003&&openWater(x,y,z+dz,pad,draft)){root.z+=dz;m.constrained(0,0,dz,dt);return true;}
      if(Math.abs(dx)>.0003&&openWater(x+dx,y,z,pad,draft)){root.x+=dx;m.constrained(dx,0,0,dt);return true;}
    }else{
      if(Math.abs(dx)>.0003&&openWater(x+dx,y,z,pad,draft)){root.x+=dx;m.constrained(dx,0,0,dt);return true;}
      if(Math.abs(dz)>.0003&&openWater(x,y,z+dz,pad,draft)){root.z+=dz;m.constrained(0,0,dz,dt);return true;}
    }
    if(Math.abs(dy)>.0003&&openWater(x,y+dy,z,pad,draft)){root.y+=dy;m.constrained(0,dy,0,dt);return true;}
    m.constrained(0,0,0,dt);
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
