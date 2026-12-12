// Solid trunks only. Offsets are [fore, half-width, half-height, lateral]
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
  [[-2.04,.23,.20],[-1.67,.27,.26],[-1.20,.34,.39],[-.61,.52,.55],[.13,.62,.66],[1.02,.62,.58],[1.79,.52,.42],[2.29,.32,.24]],
  [[-.11,.10,.08],[.025,.10,.09],[.16,.09,.08]] // streamed horse mackerel
];
function hull(){return {parts:[],n:0};}
function orient(h,type,scale,f,r){
  const list=sections[type];h.n=list.length;
  for(let i=0;i<list.length;i++){
    const [z,w,y,x=0]=list[i],s=h.parts[i]??(h.parts[i]={});
    s.x=scale*(f.x*z+r.x*x);s.y=scale*(f.y*z+r.y*x);s.z=scale*(f.z*z+r.z*x);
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
  let origin,serial=0,shoal,slots;
  function pose(type,yaw,pitch,roll=0){
    const sy=Math.sin(yaw),cy=Math.cos(yaw),sp=Math.sin(pitch),cp=Math.cos(pitch);
    const sr=Math.sin(roll),cr=Math.cos(roll);
    f.set(sy*cp,sp,cy*cp);r.set(cy*cr-sy*sp*sr,cp*sr,-sy*cr-cy*sp*sr);
    orient(player,type,1,f,r);
  }
  function add(key,root,type,scale,point){
    if(point.distanceToSquared(origin)>8*8)return;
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
      add(key,null,10,1,sample);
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
  function coralFree(x,y,z){
    if(!reef.coralBlocked)return true;
    for(let i=0;i<player.n;i++){
      const s=player.parts[i],pad=Math.min(.39,s.w,s.h);
      if(reef.coralBlocked(x+s.x,y+s.y,z+s.z,pad)&&
        !reef.coralBlocked(origin.x+s.x,origin.y+s.y,origin.z+s.z,pad))return false;
    }
    return true;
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
      if(b.held)t=Math.min(t,(movingPeer?17:b.type===9?11:3.75)*dt/Math.max(.00001,Math.hypot(dx,dy,dz)));
      b.held=t<1;if(t>=1)continue;
      sample.lerpVectors(last,sample,t);
      if(!reef.canSwim(sample.x,sample.y,sample.z))sample.copy(last);
      if(b.root)b.root.position.copy(sample);
      else{matrix.setPosition(sample);shoal.setMatrixAt(index,matrix);shoal.instanceMatrix.needsUpdate=true;}
    }
  }
  return {begin,pose,fraction,coralFree,finish};
}
