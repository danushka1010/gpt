import {fishRigScale} from "./fish.mjs?v=45";
import {PORCUPINE} from "./puff-state.mjs?v=44";
// Solid core in local metres [forward +Z, coral radius, floor clearance,
// lateral offset, up]. This is a movement envelope, NOT bite or camera range.
// Keep the head and trunk; the animated tail, fins, ray wings, sail and bill
// may brush past a branch without arresting the swimmer. The broadest bodies
// use a few inset shoulder samples, not a ball around the whole model.
const profiles=[
  [[-.32,.085,.10],[-.12,.11,.16],[.14,.13,.20],[.38,.12,.18],[.59,.08,.11]],
  [[-.38,.08,.10],[-.17,.10,.17],[.05,.11,.22],[.28,.11,.23],[.49,.10,.18],[.66,.07,.11]],
  [[-.34,.08,.09],[-.12,.11,.14],[.10,.14,.19],[.35,.15,.20],[.56,.13,.16],[.70,.08,.10]],
  [[-.29,.07,.12],[-.10,.09,.23],[.12,.10,.26],[.34,.10,.20],[.52,.08,.12],[.66,.06,.08]],
  [[-.80,.085,.09],[-.55,.10,.10],[-.28,.12,.12],[.02,.15,.14],[.34,.17,.16],[.65,.17,.16],[.96,.16,.14],[1.21,.12,.11],[1.42,.08,.07]],
  [[-.40,.085,.07],[-.16,.10,.08],[.08,.11,.09],[.33,.10,.08],[.54,.075,.06],[.02,.08,.06,-.32],[.02,.08,.06,.32]],
  [[-.43,.08,.10],[-.20,.11,.16],[.07,.15,.20],[.36,.16,.21],[.62,.14,.16],[.81,.09,.11]],
  [[-.20,.10,.11],[.04,.16,.18],[.31,.16,.19],[.51,.10,.14]],
  [[-1.24,.10,.12],[-.97,.13,.15],[-.67,.17,.19],[-.31,.19,.26],[.06,.20,.29],[.45,.20,.29],[.84,.20,.26],[1.20,.18,.21],[1.52,.13,.15],[1.74,.09,.09]],
  [[-2.06,.11,.14],[-1.77,.15,.18],[-1.42,.20,.25],[-1.02,.22,.32],[-.60,.23,.37],[-.15,.24,.39],[.32,.24,.39],[.79,.24,.38],[1.26,.24,.36],[1.73,.24,.34],[2.18,.24,.30],[2.58,.20,.23],[2.86,.13,.15]],
  [[-.78,.05,.07],[-.57,.06,.09],[-.36,.075,.11],[-.14,.085,.13],[.09,.09,.14],[.32,.085,.13],[.52,.07,.10],[.70,.055,.07]],
  // Electric eel: the rear half tapers quickly. The long ribbon brushes
  // coral without becoming a broad invisible fin-shaped collider.
  [[-.73,.031,.045],[-.54,.042,.055],[-.34,.048,.061],[-.13,.055,.068],[.09,.062,.074],[.30,.069,.078],[.51,.075,.085],[.72,.079,.092],[.91,.074,.081],[1.06,.046,.056]],
  // Piranha: narrow, centimetre-scale core, with breathing room around fins.
  [[-.091,.012,.025],[-.054,.019,.049],[-.012,.023,.060],[.037,.026,.067],[.082,.023,.050],[.113,.019,.028],[.133,.011,.018]],
  // Porcupinefish: broad soft trunk, with clear space for fin/spine tips.
  [[-.098,.025,.035],[-.068,.044,.051],[-.024,.060,.066],[.026,.065,.071],[.072,.058,.067],[.112,.041,.049],[.138,.027,.029]],
];
const puffPads=[.021,.035,.049,.046,.034,.016,.003],puffDrafts=[.032,.046,.060,.058,.044,.026,.009];
for(const sign of [-1,1]){
  for(const z of [-.1,.45,.94])profiles[8].push([z,.09,.14,sign*.18]);
  for(const z of [-.86,-.25,.4,1.06,1.72,2.32])profiles[9].push([z,.135,.17,sign*.29]);
}
// Whale shark rig is authored at 7.5 m, now rendered at 10 m. Scale the
// inset core (including its shoulder offsets), not the old fin envelope.
profiles[9]=profiles[9].map(section=>section.map(d=>d*(10/7.5)));
// The small species use centimetre-sized bodies. Scale all offsets and
// radii together; growing / resetting an actor can never rescale them twice.
for(let type=0;type<profiles.length;type++){
  const unit=fishRigScale(type);
  if(unit!==1)profiles[type]=profiles[type].map(section=>section.map(d=>d*unit));
}
// Angular sweep length is measured to the furthest *solid* sample.
const reach=profiles.map(parts=>Math.max(...parts.map(([z,r,,x=0])=>Math.hypot(z,x)+r)));
const directions=Array.from({length:16},(_,i)=>[Math.sin(i*Math.PI/8),Math.cos(i*Math.PI/8)]);
const deflections=[5,12,22,36,52,69,81,90,94].map(a=>[Math.sin(a*Math.PI/180),Math.cos(a*Math.PI/180)]);
function hull(){return {parts:[],n:0};}
function orient(h,type,f,r,growth=1,puff=0){
  const list=profiles[type];
  h.n=list.length;
  const ux=f.y*r.z-f.z*r.y,uy=f.z*r.x-f.x*r.z,uz=f.x*r.y-f.y*r.x;
  for(let i=0;i<list.length;i++){
    const [z,w,y,x=0,u=0]=list[i],s=h.parts[i]??(h.parts[i]={});
    s.x=growth*(f.x*z+r.x*x+ux*u);s.y=growth*(f.y*z+r.y*x+uy*u);s.z=growth*(f.z*z+r.z*x+uz*u);
    const broaden=type===PORCUPINE?puff:0;
    if(broaden){
      s.x-=.026*ux*broaden*growth;s.y-=.026*uy*broaden*growth;s.z-=.026*uz*broaden*growth;
    }
    s.w=(w+(broaden?puffPads[i]*broaden:0))*growth;
    s.h=(y+(broaden?puffDrafts[i]*broaden:0))*growth;
  }
}
export function makeContacts(T,reef){
  const f=new T.Vector3(),r=new T.Vector3();
  const skin=hull(),trial=hull(),wall={nx:0,nz:0,contact:false,hold:0,tx:0,tz:0,ax:0,az:0,speed:0,x:0,z:0};
  let origin,posedType=-1,posedYaw=0,posedPitch=0,posedRoll=0,posedGrowth=1,posedPuff=0;
  let stepLimit=.13,normalRadius=.104;
  // The bisection and tangent search can re-check the same original hull
  // point many times. Its clearance is constant at a given pose and origin.
  const escapeCache=new Uint8Array(Math.max(...profiles.map(parts=>parts.length)));
  let escapeX=NaN,escapeY=0,escapeZ=0;
  function expireEscape(){escapeX=NaN;}
  function axes(yaw,pitch,roll){
    const sy=Math.sin(yaw),cy=Math.cos(yaw),sp=Math.sin(pitch),cp=Math.cos(pitch);
    const sr=Math.sin(roll),cr=Math.cos(roll);
    f.set(sy*cp,sp,cy*cp);r.set(cy*cr-sy*sp*sr,cp*sr,-sy*cr-cy*sp*sr);
  }
  function pose(type,yaw,pitch,roll=0,growth=1,puff=0){
    puff=type===PORCUPINE?puff:0;
    if(type===posedType&&yaw===posedYaw&&pitch===posedPitch&&roll===posedRoll&&growth===posedGrowth&&puff===posedPuff)return;
    posedType=type;posedYaw=yaw;posedPitch=pitch;posedRoll=roll;posedGrowth=growth;posedPuff=puff;
    expireEscape();
    // Preserve contact through narrow branch tips even when a minnow
    // travels several body lengths in a frame. A fixed 13 cm chord could
    // jump a whole coral, and a wide normal probe would see both banks.
    const small=type===PORCUPINE||fishRigScale(type)<1;
    stepLimit=small?Math.max(.016,Math.min(.054,.32*reach[type]*growth)):.13;
    normalRadius=small?Math.max(.008,Math.min(.070,.46*reach[type]*growth)):.104;
    axes(yaw,pitch,roll);
    orient(skin,type,f,r,posedGrowth,posedPuff);
  }
  function canPuff(p,yaw,pitch,roll,growth){
    axes(yaw,pitch,roll);orient(trial,PORCUPINE,f,r,growth,1);
    for(let i=0;i<trial.n;i++){
      const s=trial.parts[i];
      if(!reef.canSwim(p.x+s.x,p.y+s.y,p.z+s.z,s.w,s.h))return false;
    }
    return true;
  }
  // Schools already flee using the swim controller. They and the remote
  // player never own the local movement budget, even at spawn or mid-leap.
  // Keep the legacy hooks for clients with an older cached main module:
  // accept every dynamic step and leave network interpolation untouched.
  function begin(p){origin=p;expireEscape();}
  function fraction(){return 1;}
  function finish(){}
  // All checks use the same floor triangles, arch, wreck and coral lookup
  // as the camera. The old pose is only tested on failure: spawning beside
  // a newly visible branch must allow a withdrawal without ejection.
  function obstruction(x,y,z,h=skin){
    for(let i=0;i<h.n;i++){
      const s=h.parts[i],pad=s.w,gap=s.h;
      if(!reef.canSwim(x+s.x,y+s.y,z+s.z,pad,gap)){
        if(origin.x!==escapeX||origin.y!==escapeY||origin.z!==escapeZ){
          escapeX=origin.x;escapeY=origin.y;escapeZ=origin.z;escapeCache.fill(0);
        }
        let state=escapeCache[i];
        if(!state){
          const old=skin.parts[i];
          state=reef.canSwim(escapeX+old.x,escapeY+old.y,escapeZ+old.z,pad,gap)?2:1;
          escapeCache[i]=state;
        }
        if(state===2)return s;
      }
    }
    return null;
  }
  function clearStep(x,y,z){
    const dx=x-origin.x,dy=y-origin.y,dz=z-origin.z;
    if(!(dx||dy||dz))return true;
    const count=Math.ceil(Math.sqrt(dx*dx+dy*dy+dz*dz)/stepLimit);
    for(let i=1;i<count;i++){
      const a=i/count;
      if(obstruction(origin.x+dx*a,origin.y+dy*a,origin.z+dz*a))return false;
    }
    return !obstruction(x,y,z);
  }
  function clearTurn(type,yaw,pitch,roll){
    if(!origin||posedType!==type)return true;
    const dy=Math.atan2(Math.sin(yaw-posedYaw),Math.cos(yaw-posedYaw)),dp=pitch-posedPitch,dr=roll-posedRoll;
    if(!(dy||dp||dr))return true;
    // A bite can turn faster than a normal swimming substep. Sweep the
    // turn in short arcs too, so a snout can't pass across a thin branch.
    const count=Math.max(1,Math.ceil(reach[type]*posedGrowth*Math.hypot(dy,dp,dr*.55)/(stepLimit<.13?stepLimit:.17)));
    for(let i=1;i<=count;i++){
      const a=i/count;
      axes(posedYaw+dy*a,posedPitch+dp*a,posedRoll+dr*a);
      orient(trial,type,f,r,posedGrowth,posedPuff);
      if(obstruction(origin.x,origin.y,origin.z,trial))return false;
    }
    return true;
  }
  // Estimate the outward normal at the first *contact*, never from a long
  // look-ahead probe. The ring sees thin coral, pillars and sloping rock.
  function findNormal(x,z,ux,uz,held,swimOK){
    const s=obstruction(x,origin.y,z);
    let nx=0,nz=0;
    {
      // The shore/draft check belongs to the game and can be tighter
      // than any of the hull samples. Query the same predicate then.
      const blocked=s?(a,b)=>!reef.canSwim(x+s.x+a*normalRadius,origin.y+s.y,z+s.z+b*normalRadius,s.w,s.h)
                     :(a,b)=>!swimOK(x+a*normalRadius,z+b*normalRadius);
      // Sum each blocked arc, refining its end points. A raw 16-way normal
      // would be off by as much as 11 degrees on a nearly flat surface:
      // that points the tangent back inside the rock every few frames.
      let previous=blocked(0,1),edges=0;
      for(let j=1;j<=16;j++){
        const [a,b]=directions[j%16],now=blocked(a,b);
        if(previous===now)continue;
        let lo=(j-1)*Math.PI/8,hi=j*Math.PI/8;
        for(let k=0;k<6;k++){
          const mid=.5*(lo+hi);
          if(blocked(Math.sin(mid),Math.cos(mid))===previous)lo=mid;
          else hi=mid;
        }
        const mid=.5*(lo+hi),sign=now?-1:1;
        nx+=Math.cos(mid)*sign;nz-=Math.sin(mid)*sign;
        previous=now;edges++;
      }
      if(!edges){nx=0;nz=0;}
    }
    const n=Math.hypot(nx,nz);
    if(n<.01||nx*ux+nz*uz>.06*n){
      if(held&&wall.nx*ux+wall.nz*uz<.05&&wall.nx*wall.nx+wall.nz*wall.nz>.9){nx=wall.nx;nz=wall.nz;}
      else{nx=-ux;nz=-uz;}
    }else{nx/=n;nz/=n;}
    if(held&&wall.nx*nx+wall.nz*nz>.87){
      nx+=wall.nx*1.5;nz+=wall.nz*1.5;
      const l=Math.hypot(nx,nz);nx/=l;nz/=l;
    }
    wall.nx=nx;wall.nz=nz;
    return s;
  }
  function resetWall(){
    wall.hold=wall.speed=wall.tx=wall.tz=0;wall.contact=false;
  }
  function wallNormal(){return wall.contact?wall:null;}

  // Advance to a measured first contact. A hard strike can absorb this
  // step's remaining impulse; ordinary brushes spend it on a free tangent.
  // No stand-off distance or heading correction. Every chord is swept.
  function slide(v,steer,dt,swimOK,onContact){
    const px=origin.x,pz=origin.z,raw=Math.hypot(v.x,v.z);
    wall.contact=false;
    if(raw<1e-7||dt<=0){resetWall();return false;}
    const dx=v.x*dt,dz=v.z*dt;
    if(swimOK(px+dx,pz+dz)){
      origin.x=px+dx;origin.z=pz+dz;
      wall.hold=Math.max(0,wall.hold-dt);
      return false;
    }
    const ux=v.x/raw,uz=v.z/raw,request=Math.hypot(steer.x,steer.z);
    const ax=request>.05?steer.x/request:ux,az=request>.05?steer.z/request:uz;
    const held=wall.hold>0&&wall.ax*ax+wall.az*az>.91&&wall.tx*ax+wall.tz*az>=-.095&&
      Math.abs(px-wall.x)<1&&Math.abs(pz-wall.z)<1;
    let safe=0,limit=1;
    for(let i=0;i<5;i++){
      const mid=(limit+safe)*.5;
      if(swimOK(px+dx*mid,pz+dz*mid))safe=mid;
      else limit=mid;
    }
    const bx=px+dx*limit,bz=pz+dz*limit;
    const part=findNormal(bx,bz,ux,uz,held,swimOK);
    wall.contact=true;
    const firstX=dx*safe,firstZ=dz*safe;
    if(onContact?.(wall.nx,wall.nz,bx,bz,part)){
      // Do not convert an absorbed head-on impulse into a sideways dash.
      // Any recoil is velocity for the *next* sweep, never a position jump.
      origin.x=px+firstX;origin.z=pz+firstZ;
      wall.hold=wall.speed=wall.tx=wall.tz=0;
      return true;
    }
    // Consecutive steering impulses into a face must not drain the
    // tangential speed every frame. Rebuild it gently from *current*
    // input; coasting or releasing sprint never receives a new impulse.
    let pace=raw;
    if(held&&request>.05&&wall.speed>0){
      const drive=request*(.57+.43*Math.max(0,ax*wall.tx+az*wall.tz));
      const carry=wall.speed+(drive-wall.speed)*(1-Math.exp(-dt*5.8));
      pace=Math.max(raw,Math.min(request,carry,raw+request*dt*8));
    }
    const remaining=(1-safe)*pace*dt;
    let tx=0,tz=0,travelX=firstX,travelZ=firstZ;
    function tryTangent(x,z){
      // Do not take a backwards route around blocked scenery. A corner
      // with no clear tangent is a hard limit until the player steers out.
      if(x*ax+z*az<-.095||x*ux+z*uz<-.22||
          (held&&wall.tx*x+wall.tz*z<-.06))return false;
      const mx=firstX+x*remaining,mz=firstZ+z*remaining;
      if(!swimOK(px+mx,pz+mz))return false;
      tx=x;tz=z;travelX=mx;travelZ=mz;
      return true;
    }
    let found=held&&wall.speed>0&&wall.tx*ux+wall.tz*uz>.58&&tryTangent(wall.tx,wall.tz);
    if(!found){
      const d=ax*wall.nz-az*wall.nx;
      const side=Math.abs(d)>.004?Math.sign(d):(ux*wall.nz-uz*wall.nx>.004?1:-1);
      const x=side*wall.nz,z=-side*wall.nx;
      found=tryTangent(x,z)||tryTangent((x+.004*wall.nx)*.999992,(z+.004*wall.nz)*.999992);
    }
    if(!found){
      // Curved walls and the edges of coral branches:
      // search toward the closest free tangent, retaining the last side
      // across adjacent faces instead of flipping from left to right.
      const bias=held?wall.tx*uz-wall.tz*ux:ax*uz-az*ux;
      const side=bias<-.001?-1:1;
      for(const [s,c] of deflections){
        const x=uz*s*side,z=-ux*s*side;
        if(tryTangent(ux*c+x,uz*c+z)||tryTangent(ux*c-x,uz*c-z)){found=true;break;}
      }
    }
    origin.x=px+travelX;origin.z=pz+travelZ;
    wall.x=origin.x;wall.z=origin.z;wall.hold=.115;
    wall.ax=ax;wall.az=az;
    if(found){
      wall.tx=tx;wall.tz=tz;wall.speed=pace;
      v.x=tx*pace;v.z=tz*pace;
    }else{
      // Only a sealed corner or reversing input can consume the whole
      // tangent. Keep the previous side so this never becomes ping-pong.
      if(!held)wall.tx=wall.tz=0;
      v.x=v.z=wall.speed=0;
    }
    return true;
  }
  return {begin,pose,canPuff,fraction,clearStep,clearTurn,slide,wallNormal,finish,resetWall};
}
