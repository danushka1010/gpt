import {SwimPlayhead,SwimSpring,coastDistance,coastSpeed,glideBetween} from "./swim-smoothing.mjs?v=42";

// Public-world presentation only. Server timestamps are authoritative;
// the camera still uses the local swimmer, and hits still use server poses.
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
const unit=x=>Math.atan2(Math.sin(x),Math.cos(x));
const lerp=(a,b,t)=>a+(b-a)*t;
const speedLimit=[8.1,9.3,7.4,8.7,13,7.25,8.9,6.75,14.5,15,24,8.75,8,6.25];
const validTime=x=>Number.isSafeInteger(x)&&x>=946684800000&&x<8640000000000000;

export function makePoseClock(){
  let offset=null,minRTT=Infinity,bestAt=0,lastAt=0,latency=85;
  function reset(){offset=null;minRTT=Infinity;bestAt=lastAt=0;latency=85;}
  function observe(server,sent,arrived){
    if(!validTime(server)||!Number.isFinite(sent)||!Number.isFinite(arrived))return;
    const age=arrived-sent;
    if(age<1||age>3200)return;
    // serverNow is stamped at the end of Worker processing. The midpoint
    // is a good conservative estimate at the fastest RTT; a spike isn't a
    // reason to shift everybody in the room to a different playhead.
    const proposal=server-(sent+arrived)*.5;
    if(offset===null||Math.abs(offset-proposal)>1650){
      offset=proposal;minRTT=latency=age;bestAt=lastAt=arrived;return;
    }
    latency=lerp(latency,age,.16);
    const limit=minRTT+Math.min(200,Math.max(0,arrived-bestAt-3600)*.038);
    if(age<=limit+22){
      if(age<=limit){bestAt=arrived;minRTT=age;}
      offset+=clamp((proposal-offset)*.22,-9,9);
    }
    lastAt=arrived;
  }
  const epoch=stamp=>offset===null?null:stamp+offset;
  return {reset,observe,epoch,get rtt(){return latency;},get delay(){
    // Low delay on direct links. Leave a small cushion on asymmetric
    // links without adding a full extra polling period.
    return clamp(35+Math.max(0,latency-minRTT-25)*.30,35,78);
  },inspect:()=>({synchronized:offset!==null,rtt:latency,age:lastAt})};
}

function packetTime(row,stamp,clock){
  const server=clock.epoch(stamp);
  return validTime(row.poseAt)&&server!==null&&Math.abs(row.poseAt-server)<12500?row.poseAt:null;
}

export class EvolutionTrack {
  constructor(row,stamp,yaw,pitch,clock){
    this.frames=[];
    this.haveServer=false;
    this.cadence=250;
    this.jitter=0;
    this.poseAge=0;
    this.lastReceive=stamp;
    this.timeline=new SwimPlayhead();
    this.spring=new SwimSpring();
    this.vx=this.vy=this.vz=this.vYaw=this.vPitch=this.curve=0;
    this.speed=0;
    this.push(row,stamp,yaw,pitch,clock);
  }
  push(row,stamp,yaw,pitch,clock){
    let a=this.frames.at(-1);
    const packet=packetTime(row,stamp,clock);
    if(packet===null&&this.haveServer&&stamp-this.lastReceive<1300)return null;
    if(this.haveServer!==(packet!==null)){
      // Older relays fall back to local timestamps. Never subtract one
      // clock from the other, including during a rolling deployment.
      this.frames.length=0;a=null;this.haveServer=packet!==null;
      this.vx=this.vy=this.vz=this.vYaw=this.vPitch=this.curve=0;
      this.cadence=250;this.jitter=0;this.poseAge=0;
      this.timeline.reset();
    }
    const t=packet??stamp;
    if(a&&(t<=a.t||packet===null&&
      row.x===a.rawX&&row.y===a.rawY&&row.z===a.rawZ&&yaw===a.yaw&&pitch===a.pitch))return null;
    const b={x:row.x,y:row.y,z:row.z,rawX:row.x,rawY:row.y,rawZ:row.z,t,yaw,pitch};
    const late=stamp-this.lastReceive;
    if(packet!==null)this.poseAge=lerp(this.poseAge,clamp(clock.epoch(stamp)-packet,0,640),a ? .20 : 1);
    this.lastReceive=stamp;
    this.species=row.species;
    if(a){
      const span=t-a.t;
      const dt=.001*span;
      let vx=(b.x-a.rawX)/dt,vy=(b.y-a.rawY)/dt,vz=(b.z-a.rawZ)/dt;
      const body=speedLimit[row.species]??16,raw=Math.hypot(vx,vy,vz);
      const turnAngle=unit(yaw-a.yaw),turnRate=turnAngle/dt;
      // A pose chord between two snapshots is not the tangent of a bend.
      // Apply this correction only when the hull actually follows its
      // heading (forwards or backwards); don't curve lateral coasting.
      const midYaw=a.yaw+turnAngle*.5;
      const alignment=Math.abs(vx*Math.sin(midYaw)+vz*Math.cos(midYaw))/Math.max(.001,Math.hypot(vx,vz));
      const curve=raw>.22&&alignment>.76&&Math.abs(turnRate)>.27&&Math.abs(turnRate)<3.5&&span<925?
        turnRate*clamp((alignment-.76)/.16,.35,1):0;
      if(curve){
        const angle=curve*dt*.5,c=Math.cos(angle),s=Math.sin(angle),old=vx;
        vx=old*c+vz*s;vz=vz*c-old*s;
      }
      // An implausible chord is not a valid predicted velocity. The actor
      // still follows; only the authoritative health stream says respawn.
      if(raw*dt>Math.max(22,9+dt*(1.9*body+14))){
        this.frames.length=0;
        this.vx=this.vy=this.vz=this.vYaw=this.vPitch=this.curve=0;
      }else if(span>1250||late>1525){
        // Don't invent a velocity from a straight chord across seconds of
        // unknown steering. Keep the displayed position; the next couple of
        // packets restore directional prediction.
        this.frames.length=0;
        this.vx=this.vy=this.vz=this.vYaw=this.vPitch=this.curve=0;
      }else{
        const occasional=span>this.cadence*1.54;
        this.cadence=lerp(this.cadence,clamp(span,135,570),occasional ? .105 : .25);
        this.jitter=lerp(this.jitter,clamp(Math.abs(late-span)-10,0,440),.22);
        const cap=Math.min(1,(body*1.24+2.3)/(raw||1));
        let px=this.vx,pz=this.vz,dx=px*dt,dz=pz*dt;
        if(this.curve){
          const a=this.curve*dt,c=Math.cos(a),s=Math.sin(a);
          dx=(px*s+pz*(1-c))/this.curve;dz=(pz*s-px*(1-c))/this.curve;
          const X=px*c+pz*s;pz=pz*c-px*s;px=X;
        }
        const oldSpeed=Math.hypot(px,this.vy,pz),along=vx*px+vy*this.vy+vz*pz;
        const aligned=oldSpeed>.15&&raw>.16&&along>.79*raw*oldSpeed;
        if(aligned&&span<710){
          const x=a.x+dx,y=a.y+this.vy*dt,z=a.z+dz;
          const error=Math.hypot(x-b.x,y-b.y,z-b.z);
          // Worker timestamps include upstream jitter. Do not inject that
          // entire phase error as a new swimming velocity each tick.
          const keep=clamp(.70-error*.26,.14,.70);
          b.x=lerp(b.x,x,keep);b.y=lerp(b.y,y,keep);b.z=lerp(b.z,z,keep);
        }
        const blend=aligned?clamp(.19+span*.00056,.26,.59):1;
        this.vx=lerp(px,vx*cap,blend);this.vy=lerp(this.vy,vy*cap,blend);this.vz=lerp(pz,vz*cap,blend);
        this.curve=curve;
        this.vYaw=clamp(turnAngle/span,-.0045,.0045);
        this.vPitch=clamp((pitch-a.pitch)/span,-.0032,.0032);
      }
    }
    b.vx=this.vx;b.vy=this.vy;b.vz=this.vz;
    this.frames.push(b);
    if(this.frames.length>8)this.frames.shift();
  }
  sample(stamp,clock,out){
    const rows=this.frames,last=rows.at(-1);
    // Keep under a normal 250 ms poll, adding a small cushion on jittery
    // connections instead of injecting the measured delay into every pose.
    const buffer=this.haveServer?clamp(22+.26*this.cadence+.24*this.poseAge+.30*this.jitter+
      Math.max(0,clock.delay-35)*.35,74,226):88;
    const timestamp=this.haveServer?(clock.epoch(stamp)??last.t):stamp;
    const t=this.timeline.read(stamp,timestamp-buffer);
    if(t>=last.t){
      const ahead=t-last.t;
      const coast=clamp(135+.47*this.cadence+.38*this.poseAge,235,560);
      const fade=clamp(.56*this.cadence+98,200,350);
      const lead=.001*coastDistance(ahead,coast,fade),rest=coastSpeed(ahead,coast,fade);
      let dx=this.vx*lead,dz=this.vz*lead,vx=this.vx,vz=this.vz;
      if(this.curve){
        const step=this.curve*lead,s=Math.sin(step),c=Math.cos(step),bend=1-c;
        dx=(this.vx*s+this.vz*bend)/this.curve;dz=(this.vz*s-this.vx*bend)/this.curve;
        vx=this.vx*c+this.vz*s;vz=this.vz*c-this.vx*s;
      }
      out.x=last.x+dx;out.y=last.y+this.vy*lead;out.z=last.z+dz;
      out.vx=vx*rest;out.vy=this.vy*rest;out.vz=vz*rest;
      const angular=coastDistance(ahead,112,126);
      out.yaw=last.yaw+this.vYaw*angular;out.pitch=clamp(last.pitch+this.vPitch*angular,-1.57,1.57);
    }else{
      let i=1;
      while(i<rows.length&&rows[i].t<t)i++;
      const a=rows[i-1],b=rows[i]??a;
      const ms=Math.max(1,b.t-a.t),u=clamp((t-a.t)/ms,0,1);
      glideBetween(a,b,ms*.001,u,out);
      out.yaw=a.yaw+unit(b.yaw-a.yaw)*u;out.pitch=lerp(a.pitch,b.pitch,u);
    }
    this.speed=Math.hypot(out.vx,out.vy,out.vz);
    return out;
  }
  follow(position,target,dt){
    const speed=speedLimit[this.species]??16,m=this.spring;
    const gap=Math.hypot(position.x-target.x,position.y-target.y,position.z-target.z);
    // Catch up from a stalled frame or a late snapshot gradually. Keep
    // the ordinary speed cap near the target and bound every correction.
    const catchup=clamp((gap-Math.max(.55,speed*.16))*1.8,0,speed*.70+1.4);
    const step=clamp(dt,.001,dt>.70?.22:.46);
    m.propose(position,target,step,18,speed*1.16+2.7+catchup);
    position.set(position.x+m.dx,position.y+m.dy,position.z+m.dz);
  }
}
