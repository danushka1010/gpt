// Local water displacement, not a solid collider. Each ribbon or stipe has
// its own damped bending mode. Only moving tufts upload small buffer ranges;
// the reef's static positions, LOD index and collision data stay untouched.
const shapes=[
  // nose, tail, lateral & vertical brush radii in the model's +Z rest space
  [.68,.57,.29,.39],[.79,.62,.28,.47],[.79,.59,.34,.41],[.75,.56,.25,.53],
  [1.47,1.08,.43,.35],[.56,.48,1.02,.26],[.95,.62,.35,.43],[.62,.39,.33,.36],
  [1.79,1.72,.64,.57],[2.94,2.67,1.02,.79]
];
const clamp=(x,l,h)=>Math.max(l,Math.min(h,x));
const scale=32767/4;
const pack=x=>Math.round(clamp(x*scale,-32767,32767));

// Exact damped-oscillator step. Pressing against a fish is much faster
// than returning against the drag of the water, even after a slow frame.
function coefficients(c,dt,drag,w){
  const e=Math.exp(-drag*dt),a=e*Math.cos(w*dt),b=e*Math.sin(w*dt)/w;
  c.xx=a+drag*b;c.xv=b;c.vx=-(drag*drag+w*w)*b;c.vv=a-drag*b;
}
function flex(s,x,z,at,dt,c){
  const u=s.x-x,v=s.z-z;
  s.x=x+u*c.xx+s.vx*c.xv;s.z=z+v*c.xx+s.vz*c.xv;
  s.vx=u*c.vx+s.vx*c.vv;s.vz=v*c.vx+s.vz*c.vv;
  s.at+=(at-s.at)*(1-Math.exp(-dt*17));
  if(Math.abs(s.x)+Math.abs(s.z)+.1*(Math.abs(s.vx)+Math.abs(s.vz))<.0006){
    s.x=s.z=s.vx=s.vz=0;
    return false;
  }
  return true;
}

export function makeKelpBrush(T){
  const plots=new Set(),press={},rest={};
  const last=new T.Vector3();
  let active=false,time=0,dt=0,prev=-1;
  let px,py,pz,fx,fy,fz,rx,rz,dx,dy,dz,inv,nose,tail,rad,height,range,reach,drive;
  function attach(mesh,tufts){
    if(!tufts?.length)return;
    const g=mesh.geometry;
    const bend=new T.BufferAttribute(new Int16Array(g.attributes.position.count*3),3,true);
    bend.setUsage(T.DynamicDrawUsage);g.setAttribute('frondBend',bend);
    const plot={sphere:g.boundingSphere,tufts,bend,p:g.attributes.position.array,k:g.attributes.kind.array,awake:false};
    plots.add(plot);
    g.addEventListener('dispose',()=>plots.delete(plot));
  }

  // A single force shared by all edges of a blade prevents it from tearing
  // across the fish's centre line. Take samples along the actual swaying curve.
  function brush(a,b,s,first,n,width,parent,near){
    const pos=a.p,k=a.k,off=a.bend.array;
    const start=first*3,stride=width*3,leaf=parent>=0;
    let pressure=0,sx=0,sz=0,where=0,sum=0;
    if(near)for(let j=1;j<=n;j++){
      const i=start+j*stride,mid=i+(width===3?3:0);
      const x=width===2?(pos[i]+pos[i+3])*.5:pos[mid];
      const y=pos[mid+1],z=width===2?(pos[i+2]+pos[i+5])*.5:pos[mid+2];
      let qx=x-px,qy=y-py,qz=z-pz;
      if(Math.abs(qy)>reach||Math.abs(qx)>reach+1.4||Math.abs(qz)>reach+1.4)continue;
      const phase=.93*time+.41*z+.63*x-.81*y;
      qx+=k[i+2]*(.29*Math.sin(phase)+.14*Math.sin(1.63*phase));
      qz+=k[i+2]*(.12*Math.cos(.84*phase)-.06);
      // Sweep through the last frame, so a 19 m/s shark or a dive still
      // makes contact. Never draw a wake between two respawn positions.
      const along=clamp((qx*dx+qy*dy+qz*dz)*inv,-1,0);
      qx-=along*dx;qy-=along*dy;qz-=along*dz;
      const u=clamp(qx*fx+qy*fy+qz*fz,-tail,nose);
      qx-=fx*u;qy-=fy*u;qz-=fz*u;
      const v=qy*(rad+.29)/(height+.29);
      const dist=Math.sqrt(qx*qx+v*v+qz*qz);
      if(dist>=range)continue;
      const f=clamp((range-dist)/(range-rad*.33),0,1);
      const w=f*f*(3-2*f),side=(qx*rx+qz*rz)/(.14+.28*rad);
      const sidePush=side/Math.sqrt(.62+side*side);
      const forward=.32+.39*drive;
      sx+=w*(rx*sidePush+fx*forward+.22*qx/range);
      sz+=w*(rz*sidePush+fz*forward+.22*qz/range);
      pressure=Math.max(w,pressure);where+=w*j/n;sum+=w;
    }
    let tx=0,tz=0,at=s.at;
    if(sum>0){
      at=clamp(where/sum+.11,.26,1);
      const push=pressure*(rad+.34)*(.79+.61*drive)*(leaf?.68:1)/sum;
      tx=sx*push;tz=sz*push;
    }
    if(!sum&&s.pressed){s.vx*=.34;s.vz*=.34;}
    s.pressed=sum>0;
    const moving=flex(s,tx,tz,at,dt,sum?press:rest);

    // Reconstruct from the root outwards: preserve segment lengths and the
    // ribbon width. Palm leaves inherit their stipe ring's translation.
    let ox=leaf?off[parent]/scale:0,oy=leaf?off[parent+1]/scale:0,oz=leaf?off[parent+2]/scale:0;
    const bx=ox,bz=oz;
    if(!moving&&!ox&&!oy&&!oz){
      if(s.dirty)off.fill(0,start,start+(n+1)*stride);
      s.dirty=false;return false;
    }
    s.dirty=true;
    for(let j=0;j<=n;j++){
      const i=start+j*stride;
      if(j&&moving){
        const u=Math.min(1,j/(n*s.at)),bend=u*u*(2.45-1.45*u);
        const x=bx+s.x*bend-ox,z=bz+s.z*bend-oz;
        const m=i+(width===3?3:0);
        const lx=pos[m]-pos[m-stride],ly=pos[m+1]-pos[m+1-stride],lz=pos[m+2]-pos[m+2-stride];
        const len=Math.sqrt(lx*lx+ly*ly+lz*lz);
        const cap=Math.min(1,.84*len/Math.sqrt(x*x+z*z+1e-8));
        const vx=lx+x*cap,vz=lz+z*cap;
        const vy=ly-(leaf?.24:0)*cap*Math.sqrt(x*x+z*z);
        const r=len/Math.sqrt(vx*vx+vy*vy+vz*vz+1e-12);
        ox+=vx*r-lx;oy+=vy*r-ly;oz+=vz*r-lz;
      }
      const x=pack(ox),y=pack(oy),z=pack(oz);
      for(let q=i;q<i+stride;q+=3){off[q]=x;off[q+1]=y;off[q+2]=z;}
    }
    return true;
  }
  function update(swimmer,delta,t){
    time=t;dt=clamp(delta,0,.12);
    const p=swimmer.position;
    active=!!p;
    if(active){
      [nose,tail,rad,height]=shapes[swimmer.species]||shapes[0];
      px=p.x;py=p.y;pz=p.z;
      rx=Math.cos(swimmer.heading);rz=-Math.sin(swimmer.heading);
      const slope=Math.cos(swimmer.pitch||0);
      fx=-rz*slope;fz=rx*slope;fy=Math.sin(swimmer.pitch||0);
      dx=px-last.x;dy=py-last.y;dz=pz-last.z;
      const travel=dx*dx+dy*dy+dz*dz;
      inv=prev===swimmer.species&&travel>1e-7&&travel<5?1/travel:0;
      last.copy(p);prev=swimmer.species;
      const vel=swimmer.velocity;
      drive=vel?Math.min(1,Math.sqrt(vel.x*vel.x+vel.y*vel.y+vel.z*vel.z)/9):0;
      range=rad+.34+.19*drive;
      reach=nose+Math.max(rad,height)+.55+(inv?Math.sqrt(travel):0);
    }else prev=-1;
    coefficients(press,dt,26,12);coefficients(rest,dt,5.3,6.1);
    for(const a of plots){
      const near=active&&a.sphere.center.distanceToSquared(p)<(a.sphere.radius+reach+1.5)**2;
      if(!near&&!a.awake)continue;
      a.awake=false;
      let lo=Infinity,hi=0;
      for(const b of a.tufts){
        const radius=reach+(b.palm?4.3:.96*b.h+.23);
        const close=near&&Math.abs(px-b.x)<radius&&Math.abs(pz-b.z)<radius&&
          py>b.y-reach-.24&&py<b.y+reach+(b.palm?b.h+2.4:b.h*1.24);
        if(!close&&!b.awake)continue;
        const states=b.states??=Array.from({length:b.count},()=>({x:0,z:0,vx:0,vz:0,at:.75}));
        let first=b.first,changed=false;
        for(let l=0;l<b.count;l++){
          const n=b.palm&&l?6:b.n,width=b.palm?(l?3:4):2;
          const parent=b.palm&&l?(b.first+(l+1)*4)*3:-1;
          if(brush(a,b,states[l],first,n,width,parent,close))changed=true;
          first+=(n+1)*width;
        }
        if(changed||b.awake){lo=Math.min(lo,b.first*3);hi=Math.max(hi,b.end*3);}
        b.awake=changed;
        if(changed)a.awake=true;
      }
      if(hi){
        // A culled mesh may not have uploaded a previous range yet.
        const attr=a.bend,r=attr.updateRanges[0];
        if(r){hi=Math.max(hi,r.start+r.count);lo=Math.min(lo,r.start);attr.clearUpdateRanges();}
        attr.addUpdateRange(lo,hi-lo);attr.needsUpdate=true;
      }
    }
  }
  return {attach,update};
}
