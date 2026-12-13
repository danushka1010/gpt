// A local visual interpretation of an electric field, not airborne lightning.
// Hit, visibility and cooldown still come from the unchanged attacks/relay.
const LIFE=.68, FIELD_END=.29, MAX_PULSES=5, SEGMENTS=15, STRANDS=11, MOTES=9;
const {sin,cos,PI,sqrt,exp,min,max,hypot,abs}=Math;
export const EEL_RANGE=3, EEL_COOLDOWN=2.8;
const clamp=(x,a,b)=>max(a,min(b,x));
const smooth=x=>(x=clamp(x,0,1),x*x*(3-2*x));
export const chargeAt=age=>age<0?0:1-smooth(age/.40);

const fieldVertex=`
  attribute vec3 axis;
  attribute vec4 strand;
  attribute vec2 field;
  uniform vec3 uFollow;
  uniform mat3 uTurn;
  varying vec4 vRibbon;
  varying float vGroup;
  void main(){
    vec3 offset=mix(position,uTurn*position+uFollow,field.x);
    vec4 p=modelViewMatrix*vec4(offset,1.);
    vec3 d=mat3(modelViewMatrix)*mix(axis,uTurn*axis,field.x);
    vec2 tangent=d.xy*(-p.z)+d.z*p.xy;
    vec2 normal=vec2(-tangent.y,tangent.x)/max(.001,length(tangent));
    p.xy+=normal*strand.x*max(strand.z,-p.z*.00125);
    float water=exp(-.072*max(0.,-p.z));
    vRibbon=vec4(strand.xy,strand.w*water,field.y);
    vGroup=field.x;
    gl_Position=projectionMatrix*p;
  }
`;
const fieldFragment=`
  uniform float uAge;
  uniform float uGentle;
  varying vec4 vRibbon;
  varying float vGroup;
  float beat(float x,float rise,float tail){
    return smoothstep(-rise,0.,x)*(1.-smoothstep(0.,tail,x));
  }
  void main(){
    float x=abs(vRibbon.x),s=vRibbon.y;
    float t=uAge-vRibbon.w*.025-s*.015;
    float bursts=.75*beat(t-.028,.024,.038)+.63*beat(t-.106,.022,.039)+.45*beat(t-.178,.021,.047);
    float low=.18*smoothstep(0.,.042,t)*(1.-smoothstep(.045,.23,t));
    float soft=.48*smoothstep(0.,.056,t)*(1.-smoothstep(.057,.229,t));
    float env=mix(bursts+low,soft,uGentle);
    float width=clamp(fwidth(x)*.53,.045,.30);
    float core=1.-smoothstep(.045,.19+width,x);
    float veil=max(0.,1.-x);
    float end=smoothstep(0.,.10,s)*(1.-smoothstep(.83,1.,s));
    float opacity=(.24*pow(veil,2.4)+.44*core)*end*env*vRibbon.z;
    vec3 color=mix(vec3(.13,.53,.65),vec3(.62,.84,.91),core);
    gl_FragColor=vec4(color,opacity*mix(.66,1.,vGroup));
  }
`;
const motesVertex=`
  attribute vec3 puff;
  uniform float uAge;
  uniform float uGentle;
  varying vec2 vPuff;
  void main(){
    float t=max(0.,uAge-.105-puff.y);
    vec3 drift=vec3(.043*sin(t*5.+puff.z),t*puff.x,.025*cos(t*6.+puff.z))*mix(1.,.35,uGentle);
    vec4 p=modelViewMatrix*vec4(position+drift,1.);
    float fade=smoothstep(0.,.087,t)*(1.-smoothstep(.22,.51,t))*exp(-.11*max(0.,-p.z));
    vPuff=vec2(fade,puff.z);
    gl_PointSize=clamp((9.+4.*puff.z)/max(-p.z,2.5),1.25,4.2);
    gl_Position=projectionMatrix*p;
  }
`;
const motesFragment=`
  varying vec2 vPuff;
  void main(){
    vec2 uv=2.*gl_PointCoord-1.;
    float r=length(uv);
    float rim=smoothstep(.28,.66,r)*(1.-smoothstep(.67,1.,r)),
      glint=exp(-21.*dot(uv-vec2(-.26,-.29),uv-vec2(-.26,-.29)));
    gl_FragColor=vec4(.48,.73,.79,(rim*.21+glint*.34)*vPuff.x);
  }
`;

const soundBuffers=new WeakMap();
function pulseBuffer(audio){
  let buffer=soundBuffers.get(audio);
  if(buffer)return buffer;
  const hz=audio.sampleRate;
  buffer=audio.createBuffer(1,Math.floor(.29*hz),hz);
  const data=buffer.getChannelData(0);
  let rng=0x391d3f29,low=0,slow=0;
  for(let i=0;i<data.length;i++){
    const t=i/hz;
    rng^=rng<<13;rng^=rng>>>17;rng^=rng<<5;
    low+=((rng>>>0)/2147483648-1-low)*.14;
    slow+=(low-slow)*.024;
    let y=0;
    for(let j=0;j<3;j++){
      const u=t-[.015,.093,.165][j];
      if(u<=0||u>.115)continue;
      const hit=min(1,u/.004)*exp(-u*41),damp=min(1,u/.011)*exp(-u*31);
      y+=(1-.194*j)*(hit*(low-slow)*.56+damp*.18*sin(2*PI*(94*u-31*u*u)));
    }
    data[i]=y*min(1,(.29-t)*80);
  }
  soundBuffers.set(audio,buffer);
  return buffer;
}
function electricSound(audio,origin,listener,strength){
  if(!audio||audio.state!=="running"||strength<.035)return false;
  try{
    const source=audio.createBufferSource(),gain=audio.createGain();
    const filter=audio.createBiquadFilter(),panner=audio.createStereoPanner?.();
    let pan=0,d=0;
    if(listener?.position){
      const dx=origin.x-listener.position.x,dy=origin.y-listener.position.y,dz=origin.z-listener.position.z;
      d=hypot(dx,dy,dz);
      const b=listener.matrixWorld?.elements;
      if(b)pan=clamp((dx*b[0]+dy*b[1]+dz*b[2])/max(d,1),-.78,.78)*.68;
    }
    source.buffer=pulseBuffer(audio);filter.type="lowpass";filter.frequency.value=1380/(1+.055*d);
    gain.gain.value=.46*clamp(strength,0,1)/(1+.018*d*d);
    source.connect(filter);filter.connect(gain);
    if(panner){panner.pan.value=pan;gain.connect(panner);panner.connect(audio.destination);}
    else gain.connect(audio.destination);
    source.onended=()=>{source.disconnect();filter.disconnect();gain.disconnect();panner?.disconnect();};
    source.start();
    return true;
  }catch{return false;}
}

export function makeDischarge(T,scene,{sound=()=>null,listener=()=>null,limit,
  gentle=()=>typeof matchMedia==="function"&&matchMedia("(prefers-reduced-motion: reduce)").matches}={}){
  const pool=[],v=()=>new T.Vector3();
  const fore=v(),side=v(),up=v(),reach=v(),endpoint=v(),follow=v(),turn=new T.Quaternion(),rot=new T.Matrix4();
  const path=Array.from({length:SEGMENTS+1},v);
  let stamp=0,total=0,audible=0;
  function reserve(){
    const g=new T.BufferGeometry(),idx=[],n=2*(SEGMENTS+1)*STRANDS;
    const add=(key,stride)=>{
      const a=new T.BufferAttribute(new Float32Array(n*stride),stride);
      a.setUsage(T.DynamicDrawUsage);g.setAttribute(key,a);return a;
    };
    const pos=add("position",3),axis=add("axis",3),strand=add("strand",4),field=add("field",2);
    for(let k=0;k<STRANDS;k++)for(let i=0;i<SEGMENTS;i++){
      const j=2*(k*(SEGMENTS+1)+i);idx.push(j,j+1,j+2,j+2,j+1,j+3);
    }
    g.setIndex(idx);
    const age={value:0},offset={value:v()},rotation={value:new T.Matrix3()},gentleTime={value:0};
    const mat=new T.ShaderMaterial({
      uniforms:{uAge:age,uFollow:offset,uTurn:rotation,uGentle:gentleTime},
      vertexShader:fieldVertex,fragmentShader:fieldFragment,transparent:true,depthWrite:false,depthTest:true,
      side:T.DoubleSide,blending:T.AdditiveBlending,toneMapped:false
    });
    mat.forceSinglePass=true;
    const mesh=new T.Mesh(g,mat);mesh.name="Электрическое поле · короткие импульсы";
    mesh.frustumCulled=false;mesh.renderOrder=4;mesh.visible=false;scene.add(mesh);

    const suspended=new T.BufferGeometry();
    const particle=new T.BufferAttribute(new Float32Array(MOTES*3),3),puff=new T.BufferAttribute(new Float32Array(MOTES*3),3);
    particle.setUsage(T.DynamicDrawUsage);puff.setUsage(T.DynamicDrawUsage);
    suspended.setAttribute("position",particle);suspended.setAttribute("puff",puff);
    const moteMat=new T.ShaderMaterial({uniforms:{uAge:age,uGentle:gentleTime},
      vertexShader:motesVertex,fragmentShader:motesFragment,
      transparent:true,depthWrite:false,depthTest:true,toneMapped:false});
    const motes=new T.Points(suspended,moteMat);motes.name="Взвесь после разряда";
    motes.frustumCulled=false;motes.renderOrder=4;motes.visible=false;scene.add(motes);
    const slot={mesh,motes,age,offset,rotation,gentleTime,pos,axis,strand,field,particle,puff,start:0,
      anchor:null,anchorStart:v(),anchorTurn:new T.Quaternion(),alive:false};
    pool.push(slot);
    return slot;
  }
  function fire(origin,scale,yaw,pitch,time,target=null,volume=1,anchor=null){
    if(!origin||![origin.x,origin.y,origin.z,yaw,pitch,time,scale].every(Number.isFinite))return;
    const s=clamp(scale,.28,3.8),reduced=!!gentle();
    const slot=pool.find(a=>!a.alive)??(pool.length<MAX_PULSES?reserve():pool.reduce((a,b)=>a.start<b.start?a:b));
    const {mesh,motes,age,pos,axis,strand,field,particle,puff}=slot;
    let seed=(++stamp*0x448f1af5)|0;
    const noise=()=>{seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;return (seed>>>0)/2147483648-1;};
    fore.set(sin(yaw)*cos(pitch),sin(pitch),cos(yaw)*cos(pitch));
    side.set(cos(yaw),0,-sin(yaw));
    up.crossVectors(fore,side);
    const targetGood=target&&Number.isFinite(target.x)&&Number.isFinite(target.y)&&Number.isFinite(target.z);
    const contact=targetGood&&!limit?.(origin,target);
    if(contact)reach.subVectors(target,origin);
    const volt=clamp(sqrt(s),.66,1.37);
    const join=contact&&reach.lengthSq()<Math.max(3.45,s*1.5)**2;
    let cursor=0;
    for(let k=0;k<STRANDS;k++){
      const flank=k<9,cluster=k%3;
      const length=(.43+.085*noise())*s,center=(cluster-1)*.57*s+.062*s*noise();
      const a0=k*2.39996+noise()*.24,twist=(1.7+.50*noise())*(k%2?1:-1);
      const bulk=(.14+.032*noise())*s,sway=(.15+.03*noise())*volt;
      const width=(flank?.016:.011)*volt*(.88+.09*noise());
      const bright=(flank?(k%2?.94:.68):join?.76:0)*(.86+.10*noise())*(reduced?.79:1);
      const delay=(cluster+noise()*.33)*.47;
      for(let i=0;i<=SEGMENTS;i++){
        const t=i/SEGMENTS,arc=sin(PI*t),theta=a0+(t-.5)*twist,radial=bulk+sway*arc;
        const p=path[i];
        if(flank){
          // Short, overlapping field lines flow over head, trunk, and tail.
          p.copy(fore).multiplyScalar(center+(2*t-1)*length)
            .addScaledVector(side,cos(theta)*radial+.032*volt*arc*noise())
            .addScaledVector(up,sin(theta)*radial+.028*volt*arc*noise());
        }else{
          // Tiny highlights at a confirmed contact, not a lightning beam
          // travelling through the whole screen on every empty-water miss.
          p.copy(join?reach:endpoint).multiplyScalar(join?.94+.066*t:0)
            .addScaledVector(side,cos(theta)*.104*volt*arc+noise()*.017*volt*arc)
            .addScaledVector(up,sin(theta)*.097*volt*arc+noise()*.018*volt*arc);
        }
      }
      for(let i=0;i<=SEGMENTS;i++){
        const p=path[i],a=path[max(0,i-1)],b=path[min(SEGMENTS,i+1)];
        for(let sign=-1;sign<=1;sign+=2){
          pos.setXYZ(cursor,p.x,p.y,p.z);
          axis.setXYZ(cursor,b.x-a.x,b.y-a.y,b.z-a.z);
          strand.setXYZW(cursor,sign,i/SEGMENTS,width,bright);
          field.setXY(cursor++,flank?1:0,delay);
        }
      }
    }
    for(let n=0;n<MOTES;n++){
      const a=n*2.39996+noise()*.2;
      endpoint.copy(fore).multiplyScalar(noise()*.94*s)
        .addScaledVector(side,cos(a)*volt*.19).addScaledVector(up,sin(a)*volt*.22+noise()*.08);
      particle.setXYZ(n,endpoint.x,endpoint.y,endpoint.z);
      puff.setXYZ(n,.22+.11*noise(),.07+.058*noise(),.5+.49*noise());
    }
    pos.needsUpdate=axis.needsUpdate=strand.needsUpdate=field.needsUpdate=true;
    particle.needsUpdate=puff.needsUpdate=true;
    mesh.position.copy(origin);motes.position.copy(origin);
    mesh.visible=true;motes.visible=false;age.value=0;slot.start=time;slot.alive=true;
    slot.gentleTime.value=reduced?1:0;slot.offset.value.set(0,0,0);slot.rotation.value.identity();
    slot.anchor=anchor?.isObject3D?anchor:null;
    if(slot.anchor){slot.anchorStart.copy(anchor.position);slot.anchorTurn.copy(anchor.quaternion).invert();}
    total++;if(electricSound(sound(),origin,listener(),volume))audible++;
  }
  function update(time){
    for(const slot of pool){
      if(!slot.alive)continue;
      const t=time-slot.start;
      slot.alive=t<LIFE&&t>=0;
      slot.mesh.visible=slot.alive&&t<FIELD_END;
      slot.motes.visible=slot.alive&&t>.14;
      slot.age.value=t;
      if(slot.mesh.visible&&slot.anchor?.parent&&slot.anchor.visible){
        follow.subVectors(slot.anchor.position,slot.anchorStart);
        if(follow.lengthSq()<5.29){
          slot.offset.value.copy(follow);
          turn.multiplyQuaternions(slot.anchor.quaternion,slot.anchorTurn);
          slot.rotation.value.setFromMatrix4(rot.makeRotationFromQuaternion(turn));
        }else slot.anchor=null;
      }
      if(!slot.mesh.visible)slot.anchor=null;
    }
  }
  function clear(){
    for(const slot of pool){slot.mesh.visible=slot.motes.visible=slot.alive=false;slot.anchor=null;}
    total=audible=0;
  }
  const inspect=()=>{
    let active=0,field=0,residue=0,tracking=0;
    for(const s of pool){if(s.alive)active++;if(s.mesh.visible)field++;if(s.motes.visible)residue++;if(s.anchor)tracking++;}
    return {total,active,capacity:pool.length,field,residue,tracking,audible};
  };
  return {fire,update,clear,inspect};
}
