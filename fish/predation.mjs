// Presentation only. Hit tests, HP, respawn and room authority stay in main.
// Coordinates here are model-space lip positions, not the wider combat cone.
const mouths={4:[1.60,-.151,.94],8:[1.93,-.218,1.53]};
function smooth(a,b,x){const t=Math.min(1,Math.max(0,(x-a)/(b-a)));return t*t*(3-2*t);}
export function makePredation(T,scene,school){
  const active=[],spare=[],traces=[],jaws=new Map();
  const tip=new T.Vector3(),offset=new T.Vector3(),turn=new T.Quaternion();
  const prop=new T.Object3D(),matrix=new T.Matrix4(),ink=new T.Color();
  const capacity=32,flakes=new T.InstancedMesh(new T.IcosahedronGeometry(1,0),
    new T.MeshPhongMaterial({shininess:25,specular:0x5c5652}),capacity);
  flakes.name='След укуса';flakes.frustumCulled=false;flakes.visible=false;flakes.count=0;
  flakes.instanceMatrix.setUsage(T.DynamicDrawUsage);scene.add(flakes);
  // Keep the exact shoal mesh, but no longer sample the next occupant's
  // stroke attribute: the original GPU slot can be reused on the next frame.
  const silver=new T.MeshPhongMaterial({vertexColors:true,side:T.DoubleSide,shininess:55,specular:0x799fb0});
  let captures=0,casts=0,lastCount=0;
  function scatter(point,stamp,now){
    // Consistent spread on both clients, including clean catches.
    let seed=(stamp^0x2545d9b7)>>>0;
    function rand(){seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;return (seed>>>0)/4294967296;}
    rand();rand();
    const u=rand();lastCount=u<.32?0:u<.59?1:2+Math.floor(rand()*4);
    for(let i=0;i<lastCount;i++){
      const phase=rand()*Math.PI*2,j=.35+.65*rand(),light=rand()<.28;
      if(traces.length===capacity)traces.shift();
      traces.push({point:point.clone(),phase,t:now,life:.95+rand()*1.58,
        velocity:new T.Vector3(Math.sin(phase)*j,(rand()-.44)*.78,Math.cos(phase)*j),
        drift:light?.04:-.11-rand()*.09,spin:2+rand()*6,size:.013+.026*rand(),
        color:light?0xf4e1c4:rand()<.5?0xbb6862:0x91413c});
    }
  }
  function jaw(root,t){
    const since=jaws.get(root);if(since===undefined)return 0;
    const a=t-since;
    // Open, hold the catch, close, then one small throat contraction.
    return smooth(0,.13,a)*(1-smooth(.33,.55,a))+.28*smooth(.53,.63,a)*(1-smooth(.63,.80,a));
  }
  function take(hunter,species,body,length,slot,stamp,now,point){
    const pooled=Number.isInteger(slot);
    if(pooled){
      if(!school||slot<0||slot>=school.count)return false;
      body=spare.pop()||new T.Mesh(school.geometry,silver);
      school.getMatrixAt(slot,matrix);matrix.premultiply(school.matrixWorld);
      matrix.decompose(body.position,body.quaternion,body.scale);
      body.visible=true;scene.add(body);length=.611*body.scale.x;
    }
    const mouth=mouths[species];
    const swallow=!!(mouth&&hunter?.visible&&length<=mouth[2]&&hunter.position.distanceToSquared(body.position)<25);
    if(swallow){captures++;jaws.set(hunter,now);}
    else{
      scatter(point??body.position,stamp,now);
      if(!pooled)return false;
    }
    casts++;
    offset.copy(body.position);if(hunter)offset.sub(hunter.position).applyQuaternion(turn.copy(hunter.quaternion).invert());
    active.push({hunter,body,pooled,stamp,t:now,length,mouth:swallow?mouth:null,side:offset.x<0?-1:1,
      origin:body.position.clone(),size:body.scale.clone(),tilt:body.quaternion.clone(),released:false});
    return swallow;
  }
  function retire(c){
    c.body.visible=false;c.body.scale.copy(c.size);
    if(c.pooled){c.body.removeFromParent();spare.push(c.body);}
  }
  function update(now){
    for(const [who,when] of jaws)if(now-when>.81)jaws.delete(who);
    for(let i=active.length-1;i>=0;i--){
      const c=active[i],a=now-c.t,{body:b,hunter:h,mouth:m}=c;
      if(m){
        if(!h.parent||!h.visible){retire(c);active.splice(i,1);continue;}
        const catchUp=smooth(0,.212,a),swallow=smooth(.26,.54,a),grip=1-swallow;
        tip.set(0,m[1],m[0]).applyQuaternion(h.quaternion).add(h.position);
        // Guide the head in first, leaving the tail projecting past the lip.
        // The changing target follows the actual predator even in a bank.
        const d=.46*c.length*grip;
        offset.set(c.side*(d*.78+.09*Math.sin(catchUp*Math.PI)),-d*.17,d*.63-.33*swallow)
          .applyQuaternion(h.quaternion).add(tip);
        b.position.copy(c.origin).lerp(offset,catchUp);
        turn.setFromEuler(prop.rotation.set(-.17,Math.PI+c.side*.9,c.side*(1.14+.16*Math.sin(29*a)*grip),'YXZ')).premultiply(h.quaternion);
        b.quaternion.copy(c.tilt).slerp(turn,catchUp);
        const taper=1-.35*smooth(.12,.33,a);
        b.scale.copy(c.size).multiplyScalar(grip);b.scale.x*=taper;b.scale.y*=taper;
        if(!c.released&&a>=.36){c.released=true;scatter(tip,c.stamp,now);}
      }else{
        b.position.copy(c.origin);b.position.y-=.24*a;b.position.x+=.16*c.side*(1-Math.exp(-a*2));
        b.quaternion.copy(c.tilt);b.rotateZ(c.side*2.8*(1-Math.exp(-a*2.55)));
        b.scale.copy(c.size).multiplyScalar(1-smooth(1.65,2.55,a));
      }
      if(a>=(m?.54:2.55)){retire(c);active.splice(i,1);}
    }
    let n=0;
    for(let i=traces.length-1;i>=0;i--){
      const f=traces[i],a=now-f.t;
      if(a>=f.life){traces.splice(i,1);continue;}
      const size=f.size*(1-smooth(f.life*.56,f.life,a)),spin=f.phase+a*f.spin;
      prop.position.copy(f.point).addScaledVector(f.velocity,(1-Math.exp(-a*2.1))*.56);
      prop.position.y+=a*f.drift;prop.position.x+=.032*Math.sin(a*3.5);
      prop.rotation.set(spin*.62,spin*.77,spin);prop.scale.set(size*.59,size*1.44,size*.32);
      prop.updateMatrix();flakes.setMatrixAt(n,prop.matrix);flakes.setColorAt(n++,ink.setHex(f.color));
    }
    flakes.visible=n>0;flakes.count=n;
    if(n){flakes.instanceMatrix.needsUpdate=true;flakes.instanceColor.needsUpdate=true;}
  }
  function clear(){
    for(const c of active)retire(c);
    active.length=traces.length=flakes.count=captures=casts=lastCount=0;flakes.visible=false;jaws.clear();
  }
  const inspect=(root,t)=>({captures,casts,active:active.length,jaw:jaw(root,t),fragments:flakes.count,lastCount,
    prey:active.map(c=>({pos:c.body.position.toArray(),scale:c.body.scale.z/c.size.z,pooled:c.pooled,swallowed:!!c.mouth}))});
  return {take,scatter,jaw,update,clear,inspect};
}
