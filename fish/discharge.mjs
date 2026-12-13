// A single brief, depth-tested visualisation of the eel's electric field.
// Damage and prey choice stay in main / the public ocean service. The rays
// never decide a hit. One mesh per simultaneous pulse, none while idle.
const LIFETIME=.42, MAX_PULSES=5, SEGMENTS=21, STRANDS=14;
export const EEL_RANGE=3, EEL_COOLDOWN=2.8;
const smooth=x=>(x=Math.max(0,Math.min(1,x)),x*x*(3-2*x));
export const chargeAt=age=>age<0?0:1-smooth(age/.40);
const {sin,cos,PI,sqrt}=Math;

// Each curve has a translucent, feathered sheath and a thin white filament.
// It is generated once and fades continuously, never rerolled every frame.
const vertex=`
  attribute vec3 axis;
  attribute vec4 strand;
  varying vec3 vRibbon;
  void main(){
    vec4 p=modelViewMatrix*vec4(position,1.);
    vec3 d=mat3(modelViewMatrix)*axis;
    vec2 tangent=d.xy*(-p.z)+d.z*p.xy;
    vec2 normal=vec2(-tangent.y,tangent.x)/max(.0001,length(tangent));
    p.xy+=normal*strand.x*max(strand.z,-p.z*.0043);
    vRibbon=vec3(strand.xy,strand.w*(1.-smoothstep(8.,30.,-p.z)));
    gl_Position=projectionMatrix*p;
  }
`;
const fragment=`
  uniform float uAge;
  varying vec3 vRibbon;
  void main(){
    float edge=abs(vRibbon.x), station=vRibbon.y;
    float aa=max(.032,min(.35,fwidth(edge)*.44));
    float core=1.-smoothstep(.035,.12+aa,edge);
    float sheath=max(0.,1.-edge);
    float trail=1.-smoothstep(.12+.13*station,1.,uAge);
    float leading=smoothstep(-.14,.02,5.6*uAge-station);
    float ends=smoothstep(0.,.08,station)*(1.-smoothstep(.88,1.,station));
    float opacity=(.56*pow(sheath,3.)+.67*core)*ends*trail*leading*vRibbon.z;
    gl_FragColor=vec4(mix(vec3(.35,.23,.89),vec3(.80,.89,1.),core),opacity);
  }
`;
function electricSound(audio,strength){
  if(!audio||audio.state!=="running"||strength<.03)return;
  const hz=audio.sampleRate, buffer=audio.createBuffer(1,Math.floor(.28*hz),hz);
  const data=buffer.getChannelData(0);
  let low=0,slow=0;
  for(let i=0;i<data.length;i++){
    const t=i/hz;
    low+=(Math.random()*2-1-low)*.23;
    slow+=(low-slow)*.045;
    const env=Math.min(1,t/.003)*Math.exp(-t*22);
    const tone=sin(2*PI*(94*t+3.4*(1-Math.exp(-27*t))));
    data[i]=strength*((low-slow)*env*(.42+.13*sin(731*t))+.103*tone*env+
      .042*sin(2*PI*(62*t+12*t*t))*Math.min(1,t/.012)*Math.exp(-t*16));
  }
  const src=audio.createBufferSource();
  src.buffer=buffer;src.connect(audio.destination);src.start();
}

export function makeDischarge(T,scene,{sound=()=>null,limit}={}){
  const pool=[];
  const v=()=>new T.Vector3();
  const fore=v(),side=v(),up=v(),reach=v(),endpoint=v();
  const path=Array.from({length:SEGMENTS+1},v);
  let stamp=0,total=0;
  function reserve(){
    const g=new T.BufferGeometry(),idx=[],n=2*(SEGMENTS+1)*STRANDS;
    const add=(key,stride)=>{
      const a=new T.BufferAttribute(new Float32Array(n*stride),stride);
      a.setUsage(T.DynamicDrawUsage);
      g.setAttribute(key,a);return a;
    };
    const pos=add("position",3),axis=add("axis",3),strand=add("strand",4);
    for(let k=0;k<STRANDS;k++)for(let i=0;i<SEGMENTS;i++){
      const j=2*(k*(SEGMENTS+1)+i);
      idx.push(j,j+1,j+2,j+2,j+1,j+3);
    }
    g.setIndex(idx);
    const age={value:0};
    const mat=new T.ShaderMaterial({
      uniforms:{uAge:age},vertexShader:vertex,fragmentShader:fragment,
      transparent:true,depthWrite:false,depthTest:true,side:T.DoubleSide,
      blending:T.AdditiveBlending,toneMapped:false
    });
    mat.forceSinglePass=true;
    const mesh=new T.Mesh(g,mat);
    mesh.name="Электрическое поле · разряд";
    mesh.frustumCulled=false;mesh.renderOrder=4;mesh.visible=false;
    scene.add(mesh);
    const slot={mesh,age,pos,axis,strand,start:0};
    pool.push(slot);
    return slot;
  }
  function fire(origin,scale,yaw,pitch,time,target=null,volume=1){
    if(!origin||![origin.x,origin.y,origin.z,yaw,pitch,time,scale].every(Number.isFinite))return;
    const s=Math.max(.4,Math.min(3,scale));
    const free=pool.find(a=>!a.mesh.visible);
    const slot=free??(pool.length<MAX_PULSES?reserve():pool.reduce((a,b)=>a.start<b.start?a:b));
    const {mesh,age,pos,axis,strand}=slot;
    let seed=(++stamp*0x448f1af5)|0;
    const noise=()=>{seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;return (seed>>>0)/2147483648-1;};
    fore.set(sin(yaw)*cos(pitch),sin(pitch),cos(yaw)*cos(pitch));
    side.set(cos(yaw),0,-sin(yaw));
    up.crossVectors(fore,side);
    if(target)endpoint.copy(target);
    else endpoint.copy(origin).addScaledVector(fore,Math.max(EEL_RANGE,s*1.26));
    // End even cosmetic empty-water streamers at the first rock or sand.
    const stop=limit?.(origin,endpoint);
    reach.subVectors(stop??endpoint,origin);
    const safety=reach.length();
    const root=Math.min(s*.85,safety*.67);
    const volt=Math.min(1.36,sqrt(s));
    const far=stop?0:target?1:.64;
    let cursor=0;
    for(let k=0;k<STRANDS;k++){
      const corona=k<7,branch=k>=11;
      const angle=(k+(stamp%4)*.25)*2.4+.17*noise(),a=cos(angle),b=sin(angle);
      const lead=.70+.19*noise(),tail=-.74+.20*noise();
      const sweep=(.29+.13*noise())*volt;
      const width=(corona?.031:branch?.019:.038)*volt;
      const bright=(corona?.44:branch?.33:.85)*(.87+.13*noise())*(corona?1:far);
      for(let i=0;i<=SEGMENTS;i++){
        const t=i/SEGMENTS, arc=sin(PI*t), u=branch?.18+.55*t:t;
        const p=path[i];
        if(corona){
          // Loops of the dipole field around the flanks, head to tail.
          const radial=.058*s+sweep*arc;
          p.copy(fore).multiplyScalar((lead+(tail-lead)*t)*s)
            .addScaledVector(side,a*radial+.043*volt*arc*noise())
            .addScaledVector(up,b*radial+.040*volt*arc*noise());
        }else{
          // A few inner streamers converge only on a real, selected point.
          // Misses dissipate early and spread out instead of drawing a hit.
          const span=u*(target?1:branch?.57:.67+.052*(k-7));
          const ripple=arc*(branch?.044:.056)*volt;
          const radial=.068*s*(1-span)+sweep*arc+(target?0:.36*u*volt);
          p.copy(fore).multiplyScalar(root*(1-span))
            .addScaledVector(reach,span)
            .addScaledVector(side,a*radial+noise()*ripple)
            .addScaledVector(up,b*radial+noise()*ripple);
        }
      }
      for(let i=0;i<=SEGMENTS;i++){
        const p=path[i],a=path[Math.max(0,i-1)],b=path[Math.min(SEGMENTS,i+1)];
        for(let sign=-1;sign<=1;sign+=2){
          pos.setXYZ(cursor,p.x,p.y,p.z);
          axis.setXYZ(cursor,b.x-a.x,b.y-a.y,b.z-a.z);
          strand.setXYZW(cursor++,sign,i/SEGMENTS,width,bright);
        }
      }
    }
    pos.needsUpdate=axis.needsUpdate=strand.needsUpdate=true;
    mesh.position.copy(origin);mesh.visible=true;
    age.value=0;slot.start=time;total++;
    electricSound(sound(),Math.min(1,volume));
  }
  function update(time){
    for(const slot of pool){
      if(!slot.mesh.visible)continue;
      const age=(time-slot.start)/LIFETIME;
      slot.mesh.visible=age<1&&age>=0;
      slot.age.value=age;
    }
  }
  function clear(){for(const slot of pool)slot.mesh.visible=false;total=0;}
  const inspect=()=>({total,active:pool.filter(s=>s.mesh.visible).length,capacity:pool.length});
  return {fire,update,clear,inspect};
}
