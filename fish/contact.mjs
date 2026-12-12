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
// only an end-point test lets a fast mako tunnel between small fish.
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
  const skin=hull(),trial=hull(),wall={nx:0,nz:0,side:1,hold:0,turning:0,lock:0,ux:0,uz:0,blocked:0,peel:0};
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
    for(const b of active){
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
  // Estimate the horizontal normal of a solid from a small ring around
  // the first contact. Unlike a floor gradient this works on overhangs,
  // bridge pillars, vertical rock faces and the thin branches of a fan.
  function normalAt(x,y,z,s,ux,uz){
    let nx=0,nz=0;
    const pad=Math.min(.39,s.w,s.h);
    for(const [a,b] of directions)if(!reef.canSwim(x+s.x+a*.16,y+s.y,z+s.z+b*.16,pad,s.h+.045)){
      nx+=a;nz+=b;
    }
    const n=Math.hypot(nx,nz);
    if(n<.01||nx*ux+nz*uz<=0){nx=ux;nz=uz;}
    else{nx/=n;nz/=n;}
    if(wall.hold>0&&wall.nx*nx+wall.nz*nz>.68){
      nx+=wall.nx*2;nz+=wall.nz*2;
      const m=Math.hypot(nx,nz);nx/=m;nz/=m;
    }
    wall.nx=nx;wall.nz=nz;
  }
  // Ease the current into the tangent before a collision, never into Y.
  // Use the player's strafe/oblique approach to choose a side; keep that
  // decision over a short gap between samples to avoid a left-right wobble.
  function glide(v,steer,dt,gap){
    const speed=Math.hypot(v.x,v.z),requested=Math.hypot(steer.x,steer.z);
    if(speed<.06){wall.hold=wall.turning=wall.lock=wall.blocked=wall.peel=0;return false;}
    centre.h=gap-.045;
    wall.turning=Math.max(0,wall.turning-dt);
    wall.lock=Math.max(0,wall.lock-dt);
    const aim=requested>.05;
    const ux=aim?steer.x/requested:v.x/speed,uz=aim?steer.z/requested:v.z/speed;
    if(!aim||ux*wall.ux+uz*wall.uz<.989)wall.peel=wall.blocked=0;
    if(wall.peel>0){
      // If the first tangent ends in a second wall, peel out of the
      // corner. This is a steering request, not a position correction;
      // it still passes the exact same rock, coral and swimmer sweeps.
      wall.peel=Math.max(0,wall.peel-dt);
      const lateral=wall.side*requested*.65,back=-requested*.28;
      const a=1-Math.exp(-dt*12);
      v.x+=(uz*lateral+ux*back-v.x)*a;
      v.z+=(-ux*lateral+uz*back-v.z)*a;
      return true;
    }
    const reach=.43+speed*.165,count=Math.ceil(reach/.39);
    let d=0,s=null;
    for(let i=1;i<=count;i++){
      d=i*reach/count;
      s=obstruction(origin.x+ux*d,origin.y,origin.z+uz*d,skin,true);
      if(s)break;
    }
    if(s){
      let lo=d-reach/count;
      for(let i=0;i<4;i++){
        const m=(d+lo)*.5,hit=obstruction(origin.x+ux*m,origin.y,origin.z+uz*m,skin,true);
        if(hit){d=m;s=hit;}else lo=m;
      }
      normalAt(origin.x+ux*d,origin.y,origin.z+uz*d,s,ux,uz);
      wall.hold=.24;
    }else{
      wall.hold=Math.max(0,wall.hold-dt);
      if(!wall.hold)return false;
      d=0;
    }
    const {nx,nz}=wall,into=v.x*nx+v.z*nz,side=v.x*nz-v.z*nx;
    if(into<=0&&!s||aim&&steer.x*nx+steer.z*nz<-.02){wall.hold=0;return false;}
    const wanted=steer.x*nz-steer.z*nx;
    // Changing the gaze/strafe can reverse an avoidance manoeuvre. A new
    // triangle of the same curved wall cannot: it would cause ping-pong.
    if(!wall.lock||ux*wall.ux+uz*wall.uz<.989){
      wall.side=Math.abs(wanted)>requested*.045?Math.sign(wanted):Math.abs(side)>speed*.06?Math.sign(side):1;
      wall.ux=ux;wall.uz=uz;
    }
    if(s)wall.lock=.45;
    // Preserve enough clearance for a long nose to turn past a shoulder
    // in a concave corner. Back off horizontally only while under power.
    const room=wall.turning>0?.66:.29;
    const normal=s?Math.min(into,Math.max(-Math.min(speed*.5,requested*.38),(d-room)*3.1)):0;
    const target=wall.side*Math.max(wall.side*wanted,requested*.78+Math.min(0,wall.side*wanted)*.68);
    const slide=side+(target-side)*(1-Math.exp(-dt*8.4));
    v.x=nx*normal+nz*slide;v.z=nz*normal-nx*slide;
    return true;
  }
  function makeRoom(){wall.turning=.28;}
  function checkProgress(dx,dz,dt,steer){
    if(wall.peel>0)return;
    if(Math.hypot(dx,dz)>.52*dt||Math.hypot(steer.x,steer.z)<1||!wall.hold)wall.blocked=0;
    else if((wall.blocked+=dt)>.13){
      wall.blocked=0;wall.side*=-1;wall.peel=.32;wall.turning=.54;wall.lock=.72;
    }
  }
  // The player moved first. Now sweep interpolated peers, wildlife and the
  // predator back against the final player pose, not against a network sample.
  // Only constrain rendered transforms, never rewrite a remote packet.
  function finish(dt,peer){
    for(const b of active){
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
  function resetWall(){wall.hold=wall.turning=wall.lock=wall.blocked=wall.peel=0;}
  return {begin,pose,fraction,clearStep,clearTurn,glide,makeRoom,checkProgress,finish,resetWall};
}
