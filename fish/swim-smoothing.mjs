// Visual playback only. A late HTTP response cannot rewind the playhead or
// move a swimmer by a full packet's distance in a single rendered frame.
const clamp=(n,a,b)=>Math.min(b,Math.max(a,n));
const axes=[["x","vx"],["y","vy"],["z","vz"]];
export class SwimPlayhead {
  reset(){this.t=null;this.stamp=null;}
  constructor(){this.reset();}
  read(stamp,desired){
    if(this.t===null){this.stamp=stamp;return this.t=desired;}
    const delta=Math.max(0,stamp-this.stamp);
    this.stamp=stamp;
    if(delta>310){this.t=Math.max(this.t,desired);return this.t;}
    const next=this.t+delta;
    this.t+=delta*clamp(1+(desired-next)/225,.67,1.42);
    return this.t;
  }
}

// Integral and derivative of a smoothstep braking envelope. Consecutive
// samples remain continuous at the starts and ends of bounded prediction.
export function coastDistance(age,coast,fade){
  const u=clamp((age-coast)/fade,0,1);
  return Math.min(age,coast)+fade*(u-u*u*u*(1-.5*u));
}
export function coastSpeed(age,coast,fade){
  const u=clamp((age-coast)/fade,0,1);
  return 1-u*u*(3-2*u);
}

function tangent(v,chord){
  return v*chord>0?Math.sign(chord)*Math.min(Math.abs(v),2*Math.abs(chord)):0;
}
export function glideBetween(a,b,seconds,u,out){
  const u2=u*u,u3=u2*u;
  for(const [k,v] of axes){
    const d=b[k]-a[k],q=d/seconds,m=tangent(a[v],q),n=tangent(b[v],q);
    out[k]=a[k]+(-2*u3+3*u2)*d+((u3-2*u2+u)*m+(u3-u2)*n)*seconds;
    out[v]=(-6*u2+6*u)*q+(3*u2-4*u+1)*m+(3*u2-2*u)*n;
  }
}

// Critically damped tracking around a moving goal. Using goal velocity
// directly avoids adding another full out-of-date position buffer. Damping
// settles corrections as actual acceleration rather than a positional jump.
export class SwimSpring {
  constructor(){this.reset();}
  reset(){this.vx=this.vy=this.vz=0;this.dx=this.dy=this.dz=0;}
  propose(position,goal,dt,rate,pace){
    const decay=Math.exp(-rate*dt);
    const speed=Math.hypot(goal.vx,goal.vy,goal.vz),factor=Math.min(1,pace/(speed||1));
    for(const [k,v] of axes){
      const feed=factor*goal[v];
      const d=position[k]-goal[k]+feed*dt;
      const relative=this[v]-feed, impulse=relative+rate*d;
      const forward=goal[k]+(d+impulse*dt)*decay-position[k];
      this["d"+k]=forward;
      this[v]=feed+(relative-rate*impulse*dt)*decay;
    }
    const distance=Math.hypot(this.dx,this.dy,this.dz);
    const step=Math.min(1,pace*dt/(distance||1));
    this.dx*=step;this.dy*=step;this.dz*=step;
    const energy=Math.hypot(this.vx,this.vy,this.vz);
    const speedClamp=Math.min(1,pace/(energy||1));
    this.vx*=speedClamp;this.vy*=speedClamp;this.vz*=speedClamp;
    return distance*step;
  }
  // Derivative stays tangential when a physical probe rejects one axis.
  constrained(dx,dy,dz,dt){this.vx=dx/dt;this.vy=dy/dt;this.vz=dz/dt;}
}
