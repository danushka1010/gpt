// Solid trunks only. Offsets are [fore, half-width, half-height, lateral, up]
// in the same +Z rest space as fish.mjs; trailing fins and barbels can bend.
const sections=[
  [[-.43,.16,.15],[-.16,.20,.28],[.15,.24,.37],[.48,.23,.32],[.73,.15,.16]],
  [[-.52,.16,.16],[-.25,.18,.31],[.03,.21,.40],[.31,.21,.43],[.60,.19,.34],[.86,.13,.17]],
  [[-.48,.17,.14],[-.19,.20,.26],[.13,.26,.35],[.49,.29,.36],[.81,.22,.19]],
  [[-.39,.16,.23],[-.12,.19,.45],[.15,.20,.52],[.42,.18,.40],[.66,.15,.19],[.86,.11,.13]],
  [[-.91,.18,.13],[-.61,.18,.15],[-.31,.20,.18],[.01,.23,.22],[.37,.26,.25],[.76,.29,.26],[1.15,.26,.22],[1.46,.19,.13],[1.66,.11,.10]],
  [[.10,.74,.17],[.02,.44,.115,-.58],[.02,.44,.115,.58]],
  [[-.56,.17,.16],[-.27,.21,.28],[.07,.27,.36],[.45,.29,.38],[.80,.25,.29],[.96,.14,.18]],
  [[-.25,.18,.17],[.04,.30,.32],[.39,.29,.34],[.61,.15,.23]],
  [[-1.63,.18,.17],[-1.33,.21,.23],[-.99,.26,.30],[-.55,.34,.40],[.01,.45,.49],[.67,.46,.49],[1.30,.42,.36],[1.82,.27,.21]],
  [[-3,.17,.14],[-2.75,.19,.18],[-2.5,.21,.22],[-2.0,.30,.32],[-1.5,.42,.44],[-.88,.55,.55],[-.18,.66,.64],[.6,.69,.64],[1.34,.72,.60],[2.08,.755,.51],[2.69,.74,.38],[3.03,.40,.28,-.32],[3.03,.40,.28,.32],[3.23,.20,.17]],
  [[-1.06,.055,.075],[-.82,.079,.116],[-.56,.105,.162],[-.26,.13,.20],[.07,.144,.222],[.38,.145,.205],[.65,.102,.15],[.83,.077,.09],[1.14,.028,.039],[1.46,.02,.026]],
  [[-2.04,.23,.20],[-1.67,.27,.26],[-1.20,.34,.39],[-.61,.52,.55],[.13,.62,.66],[1.02,.62,.58],[1.79,.52,.42],[2.29,.32,.24]],
  [[-.11,.10,.08],[.025,.10,.09],[.16,.09,.08]] // streamed horse mackerel
];
// The sweep against other swimmers uses solid tissue. For scenery we can
// anticipate with the snout, shoulders and fin edges, before the eye or the
// centre of mass gets there. Numbers are in the *scaled* model's local frame.
const ends=[[.91,-.82],[1.03,-.95],[1.07,-.91],[1,-.81],[1.83,-1.47],
  [.89,-.94],[1.20,-.93],[.80,-.64],[2.20,-2.20],[3.54,-3.25],[1.61,-1.55]];
const profiles=ends.map(([nose,tail],id)=>{
  const skin=[[nose,.09,.10],[tail,.1,.12],...sections[id]];
  for(const [z,w,h,x=0] of sections[id]){
    if(w<.18)continue;
    for(const side of [-1,1])skin.push([z,.055,.62*h,x+side*(w+.037)]);
    // A bridge has a ceiling as well as a floor. Its stone capsules are
    // tested at points, so probe the crown of the trunk separately.
    if(h>.30)skin.push([z,.065,.065,x,.82*h]);
  }
  for(const side of [-1,1]){
    if(id===4)skin.push([-.31,.09,.16,side*.75,-.18]);
    if(id===8)skin.push([-.20,.12,.15,side*.78,-.26],[-.81,.09,.10,side*1.05,-.38]);
    if(id===9)skin.push([.14,.16,.14,side*1.31,-.39],[-.39,.11,.10,side*1.76,-.46],[3.40,.12,.18,side*.53,-.04]);
  }
  if(id===8)skin.push([-.47,.09,.10,0,.93]);
  if(id===9)skin.push([-.32,.09,.10,0,1.15]);
  if(id===10)skin.push([.04,.055,.08,0,.84],[-.12,.06,.07,-.38,-.08],[-.12,.06,.07,.38,-.08]);
  return skin;
});
const directions=Array.from({length:16},(_,i)=>[Math.sin(i*Math.PI/8),Math.cos(i*Math.PI/8)]);
// A schooling fish, a small reef fish or a player of that size can yield
// to a shark. Rays, sailfish, other sharks and the apex predator are solid.
const isSmall=type=>type>=0&&type<=3||type===6||type===7||type===12;
const isShark=type=>type===4||type===8||type===9;
const deflections=[5,12,22,36,52,69,81,90,94].map(a=>[Math.sin(a*Math.PI/180),Math.cos(a*Math.PI/180)]);
function hull(){return {parts:[],n:0};}
function orient(h,type,scale,f,r,list=sections[type]){
  h.n=list.length;
  const ux=f.y*r.z-f.z*r.y,uy=f.z*r.x-f.x*r.z,uz=f.x*r.y-f.y*r.x;
  for(let i=0;i<list.length;i++){
    const [z,w,y,x=0,u=0]=list[i],s=h.parts[i]??(h.parts[i]={});
    s.x=scale*(f.x*z+r.x*x+ux*u);s.y=scale*(f.y*z+r.y*x+uy*u);s.z=scale*(f.z*z+r.z*x+uz*u);
    s.w=scale*w;s.h=scale*y;
  }
}
// Sweep the entire relative step through the Minkowski radii. Requiring
// only an end-point test lets a fast swimmer tunnel through a solid body.
function sweep(a,b,x,y,z,dx,dy,dz){
  if(!(dx||dy||dz))return 1;
  let t=1,overlap=false;
  for(let i=0;i<a.n;i++){
    const s=a.parts[i];
    for(let j=0;j<b.n;j++){
      const q=b.parts[j],w=s.w+q.w+.018,h=s.h+q.h+.018;
      const Y=y+s.y-q.y;
      if(Math.abs(Y)>h+Math.abs(dy))continue;
      const X=x+s.x-q.x,Z=z+s.z-q.z;
      if(Math.abs(X)>w+Math.abs(dx)||Math.abs(Z)>w+Math.abs(dz))continue;
      const v=w*w/(h*h),c=X*X+v*Y*Y+Z*Z-w*w;
      if(c< -1e-6)overlap=true;
      const m=X*dx+v*Y*dy+Z*dz;
      if(m>=0)continue;
      const k=dx*dx+v*dy*dy+dz*dz,d=m*m-k*c;
      if(d>0)t=Math.min(t,Math.max(0,(-m-Math.sqrt(d))/k-.0001));
    }
  }
  // Joining, respawning and turning in place can begin with intersecting
  // sections. Never eject either fish: allow a retreat or a tangent.
  if(overlap&&x*dx+y*dy+z*dz>=-1e-9)return 1;
  return t;
}
export function makeContacts(T,reef){
  const player=hull(),active=[],near=new Map(),f=new T.Vector3(),r=new T.Vector3();
  const matrix=new T.Matrix4(),sample=new T.Vector3(),last=new T.Vector3();
  const skin=hull(),trial=hull(),wall={nx:0,nz:0,contact:false,hold:0,tx:0,tz:0,ax:0,az:0,speed:0,x:0,z:0};
  const centre={x:0,y:0,z:0,w:.14,h:.5};
  let origin,serial=0,shoal,slots,posedType=-1,posedYaw=0,posedPitch=0,posedRoll=0;
  function axes(yaw,pitch,roll){
    const sy=Math.sin(yaw),cy=Math.cos(yaw),sp=Math.sin(pitch),cp=Math.cos(pitch);
    const sr=Math.sin(roll),cr=Math.cos(roll);
    f.set(sy*cp,sp,cy*cp);r.set(cy*cr-sy*sp*sr,cp*sr,-sy*cr-cy*sp*sr);
  }
  function pose(type,yaw,pitch,roll=0){
    posedType=type;posedYaw=yaw;posedPitch=pitch;posedRoll=roll;
    axes(yaw,pitch,roll);
    orient(player,type,1,f,r);
    orient(skin,type,1,f,r,profiles[type]);
  }
  function add(key,root,type,scale,point){
    if(point.distanceToSquared(origin)>9*9)return;
    let b=near.get(key);
    if(!b){b=hull();b.key=key;near.set(key,b);}
    b.root=root;b.type=type;b.serial=serial;b.x=point.x;b.y=point.y;b.z=point.z;
    if(root){
      f.set(0,0,1).applyQuaternion(root.quaternion);
      r.set(1,0,0).applyQuaternion(root.quaternion);
    }else{
      f.setFromMatrixColumn(matrix,2);scale=f.length();if(scale<.001)return;
      f.multiplyScalar(1/scale);r.set(1,0,0);
    }
    orient(b,type,scale,f,r);active.push(b);
  }
  function begin(p,prey,peer,peerSpecies,school,ids,eaten){
    origin=p;active.length=0;serial++;shoal=school;slots=ids;
    for(const s of prey){
      const root=s.actor.root;
      if(s.health>0&&root.visible&&!root.userData.dead)add(root,root,s.type,root.scale.x,root.position);
    }
    if(peer?.visible)add(peer,peer,peerSpecies,peer.scale.x,peer.position);
    if(shoal?.visible)for(let n=0;n<shoal.count;n++){
      const key=ids[n];if(!key||eaten.has(key))continue;
      // The instanced mesh is a scene child with identity transform.
      shoal.getMatrixAt(n,matrix);sample.setFromMatrixPosition(matrix);
      add(key,null,12,1,sample);
    }
    for(const [key,b] of near)if(b.serial!==serial)near.delete(key);
  }
  function fraction(dx,dy,dz){
    let t=1;
    const shark=isShark(posedType);
    for(const b of active){
      // Apply the same priority on all substeps, including vertical travel
      // and leap/landing tests. Never truncate the shark's velocity here.
      if(shark&&isSmall(b.type))continue;
      t=Math.min(t,sweep(player,b,origin.x-b.x,origin.y-b.y,origin.z-b.z,dx,dy,dz));
      if(!t)break;
    }
    return t;
  }
  // All checks use the same floor triangles, arch, wreck and coral lookup
  // as the camera. The old pose is only tested on failure: spawning beside
  // a newly visible branch must allow a withdrawal without ejection.
  function obstruction(x,y,z,h=skin,preview=false){
    if(preview&&!reef.canSwim(x,y,z,.14,centre.h+.045)
       &&reef.canSwim(origin.x,origin.y,origin.z,.14,centre.h+.045))return centre;
    for(let i=0;i<h.n;i++){
      const s=h.parts[i],pad=Math.min(.39,s.w,s.h),gap=s.h+.045;
      if(!reef.canSwim(x+s.x,y+s.y,z+s.z,pad,gap)){
        const old=skin.parts[i];
        if(reef.canSwim(origin.x+old.x,origin.y+old.y,origin.z+old.z,pad,gap))return s;
      }
    }
    return null;
  }
  function clearStep(x,y,z){
    const dx=x-origin.x,dy=y-origin.y,dz=z-origin.z;
    if(!(dx||dy||dz))return true;
    const count=Math.ceil(Math.sqrt(dx*dx+dy*dy+dz*dz)/.13);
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
    const count=Math.max(1,Math.ceil(ends[type][0]*Math.hypot(dy,dp,dr*.55)/.17));
    for(let i=1;i<=count;i++){
      const a=i/count;
      axes(posedYaw+dy*a,posedPitch+dp*a,posedRoll+dr*a);
      orient(trial,type,1,f,r,profiles[type]);
      if(obstruction(origin.x,origin.y,origin.z,trial))return false;
    }
    return true;
  }
  // Estimate the outward normal at the first *contact*, never from a long
  // look-ahead probe. The ring sees thin coral, pillars and sloping rock.
  function findNormal(x,z,ux,uz,held,swimOK){
    const s=obstruction(x,origin.y,z,skin,true);
    let nx=0,nz=0;
    {
      const pad=s?Math.min(.39,s.w,s.h):.14;
      // The shore/draft check belongs to the game and can be tighter
      // than any of the hull samples. Query the same predicate then.
      const blocked=s?(a,b)=>!reef.canSwim(x+s.x+a*.104,origin.y+s.y,z+s.z+b*.104,pad,s.h+.045)
                     :(a,b)=>!swimOK(x+a*.104,z+b*.104);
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
  }
  function resetWall(){
    wall.hold=wall.speed=wall.tx=wall.tz=0;wall.contact=false;
  }
  function wallNormal(){return wall.contact?wall:null;}

  // No stand-off distance, side-flipping timer, reverse kick or heading
  // correction. Advance to a measured first contact, then spend the rest
  // of this *same step* sliding on a free tangent. No path can exceed its
  // time budget; every chord is tested against both stone and swimmers.
  function slide(v,steer,dt,swimOK){
    const px=origin.x,pz=origin.z,raw=Math.hypot(v.x,v.z);
    wall.contact=false;
    if(raw<1e-7||dt<=0){resetWall();return false;}
    const dx=v.x*dt,dz=v.z*dt,hit=fraction(dx,0,dz);
    const stone=!swimOK(px+dx*hit,pz+dz*hit);
    if(hit===1&&!stone){
      origin.x=px+dx;origin.z=pz+dz;
      wall.hold=Math.max(0,wall.hold-dt);
      return false;
    }
    const ux=v.x/raw,uz=v.z/raw,request=Math.hypot(steer.x,steer.z);
    const ax=request>.05?steer.x/request:ux,az=request>.05?steer.z/request:uz;
    const held=wall.hold>0&&wall.ax*ax+wall.az*az>.91&&wall.tx*ax+wall.tz*az>=-.095&&
      Math.abs(px-wall.x)<1&&Math.abs(pz-wall.z)<1;
    let safe=hit;
    if(stone){
      let limit=hit;safe=0;
      for(let i=0;i<5;i++){
        const mid=(limit+safe)*.5;
        if(swimOK(px+dx*mid,pz+dz*mid))safe=mid;
        else limit=mid;
      }
      findNormal(px+dx*limit,pz+dz*limit,ux,uz,held,swimOK);
      wall.contact=true;
    }
    const firstX=dx*safe,firstZ=dz*safe;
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
      if(fraction(mx,0,mz)<1||!swimOK(px+mx,pz+mz))return false;
      tx=x;tz=z;travelX=mx;travelZ=mz;
      return true;
    }
    let found=held&&wall.speed>0&&wall.tx*ux+wall.tz*uz>.58&&tryTangent(wall.tx,wall.tz);
    if(!found&&stone){
      const d=ax*wall.nz-az*wall.nx;
      const side=Math.abs(d)>.004?Math.sign(d):(ux*wall.nz-uz*wall.nx>.004?1:-1);
      const x=side*wall.nz,z=-side*wall.nx;
      found=tryTangent(x,z)||tryTangent((x+.004*wall.nx)*.999992,(z+.004*wall.nz)*.999992);
    }
    if(!found){
      // Curved walls, the edge of a coral branch and passing large fish:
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
  // The player moved first. Now sweep interpolated peers, wildlife and the
  // predator back against the final player pose, not against a network sample.
  // Only constrain rendered transforms, never rewrite a remote packet.
  function finish(dt,peer){
    const shark=isShark(posedType);
    for(const b of active){
      // Let the existing flight/avoidance animation finish. In co-op the
      // small player's view must not pin a moving shark to the last contact
      // either, or that shark freezes on screen and then has to catch up.
      if((shark&&isSmall(b.type))||(b.root===peer&&isShark(b.type)&&isSmall(posedType))){
        b.held=false;
        continue;
      }
      let index=-1;
      if(b.root){
        if(!b.root.visible||b.root.userData.dead)continue;
        sample.copy(b.root.position);
      }else{
        if(!shoal.visible)continue;
        index=slots.indexOf(b.key);if(index<0||index>=shoal.count)continue;
        shoal.getMatrixAt(index,matrix);sample.setFromMatrixPosition(matrix);
      }
      last.set(b.x,b.y,b.z);
      const dx=sample.x-b.x,dy=sample.y-b.y,dz=sample.z-b.z;
      const movingPeer=b.root===peer;
      let t=sweep(b,player,b.x-origin.x,b.y-origin.y,b.z-origin.z,dx,dy,dz);
      // After a blockage, rejoin the path at swimming speed, not in one frame.
      if(b.held)t=Math.min(t,(movingPeer?(b.type===10?26:17):b.type===11?11:3.75)*dt/Math.max(.00001,Math.hypot(dx,dy,dz)));
      b.held=t<1;if(t>=1)continue;
      sample.lerpVectors(last,sample,t);
      if(!reef.canSwim(sample.x,sample.y,sample.z))sample.copy(last);
      if(b.root)b.root.position.copy(sample);
      else{matrix.setPosition(sample);shoal.setMatrixAt(index,matrix);shoal.instanceMatrix.needsUpdate=true;}
    }
  }
  return {begin,pose,fraction,clearStep,clearTurn,slide,wallNormal,finish,resetWall};
}
