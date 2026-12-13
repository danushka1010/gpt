// The event travels as (origin, seed, start time, level), not a stream of particles.
// Closed-form paths let a late peer reconstruct the right stage immediately.
// Deliberately relative levels, not invented Richter magnitudes. A larger
// footprint energises more bed sites, lifts the plume and strengthens later
// arrivals. Level 2 preserves the original scene and timings exactly.
const GRADES=[
  null,
  {sites:24,extent:23,range:62,amplitude:.40,echo:.64,silt:.66,lift:.52,gas:.70,rumble:.82,kick:.93},
  {sites:48,extent:33,range:100,amplitude:1,echo:1,silt:1,lift:1,gas:1,rumble:1,kick:1},
  {sites:72,extent:41,range:134,amplitude:1.53,echo:1.26,silt:1.32,lift:1.40,gas:1.22,rumble:1.27,kick:1.17},
];
const DURATION=24, TAU=2*Math.PI, SITES=GRADES[3].sites, VEILS=6, STONES=4, GAS=7;
const unit=x=>x<=0?0:x>=1?1:x;
const soft=x=>(x=unit(x),x*x*(3-2*x));
const random=s=>()=>((s=(Math.imul(s,1664525)+1013904223)>>>0)/4294967296);
const pulse=(t,attack,fade)=>t<=0?0:soft(t/attack)*Math.exp(-Math.max(0,t-attack)/fade);
function envelope(t,echoGain=1){
  if(t<=0||t>=17)return 0;
  // An initial nudge, a rolling main train, then two fading responses.
  const early=.19*pulse(t,.19,.81)+.095*pulse(t-.52,.09,.37);
  const main=.91*pulse(t-1.20,.60,2.14)+.48*pulse(t-3.13,.30,1.45)+.36*pulse(t-4.78,.42,1.29);
  const echo=.48*pulse(t-8.6,.21,.93)+.26*pulse(t-12.6,.33,.90);
  return unit((early+main+echo*echoGain)*(.91+.09*Math.sin(8.39*t+.7*Math.cos(t*3.15))))*soft((17-t)/2);
}

// One reusable, quiet, band-limited bed of pressure and grit. The local
// envelope follows game time; no new AudioContext, timers or autoplay.
function rumble({context,isAudible}){
  let owner=null,buffer=null,voice=null,failed=false;
  function close(){
    if(!voice)return;
    const {source,gain}=voice;voice=null;
    try{
      gain.gain.setTargetAtTime(0,owner.currentTime,.028);
      source.stop(owner.currentTime+.15);
    }catch{}
  }
  function update(age,volume){
    if(failed||!context||!isAudible)return;
    try{
      const ctx=context();
      if(!ctx||ctx.state!=='running'||!isAudible()||age<0||age>18||volume<.0001){close();return;}
      if(ctx!==owner){
        close();
        const rate=12000,rnd=random(76599);
        owner=ctx;buffer=ctx.createBuffer(1,rate*6,rate);
        const a=buffer.getChannelData(0);
        let low=0,mid=0,sub=0,click=0;
        for(let i=0;i<a.length;i++){
          const r=rnd()*2-1;
          low+=.044*(r-low);mid+=.123*(r-mid);sub+=.011*(r-sub);
          click=rnd()<.00095?rnd():click*.996;
          const signal=2.7*(low-sub)+(.25+1.7*click)*(mid-low);
          a[i]=Math.tanh(signal)*Math.min(1,i/200,(a.length-i-1)/200);
        }
      }
      if(!voice){
        const source=ctx.createBufferSource(),gain=ctx.createGain(),v={source,gain};
        source.buffer=buffer;source.loop=true;gain.gain.value=0;
        source.connect(gain);gain.connect(ctx.destination);
        source.onended=()=>{source.disconnect();gain.disconnect();if(voice===v)voice=null;};
        source.start(0,age%6);source.stop(ctx.currentTime+18.1-age);voice=v;
      }
      voice.gain.gain.setTargetAtTime(.28*volume,ctx.currentTime,.076);
    }catch{close();failed=true;}
  }
  return {update,close,get playing(){return !!voice;}};
}

const waterLight=`
uniform vec3 mood,seaFog;
uniform float vision;
uniform sampler2D shade;
varying vec3 lit;
vec3 illuminate(vec3 world,vec3 pigment){
  float d=length(cameraPosition-world)*(1.-.60*vision);
  float sh=mix(texture2D(shade,world.xz/128.+.5).r,1.,smoothstep(58.,63.,max(abs(world.x),abs(world.z))));
  vec3 light=max(vec3(.015),vec3(1.)-mood.x*vec3(.59,.52,.44)-mood.y*vec3(.97,.86,.74)+mood.z*vec3(.46,-.18,-.56));
  light*=exp(-max(0.,-world.y)*vec3(.055,.031,.022))*(.32+.68*sh);
  return mix(seaFog,light*pigment,exp(-d*vec3(.098,.056,.049)));
}`;
const finish=`
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
const cloudV=waterLight+`
attribute vec4 centre;
attribute vec4 detail;
varying vec2 q;
varying vec4 body;
void main(){
  vec4 p=modelViewMatrix*vec4(centre.xyz,1.);
  q=position.xy;
  float nearFade=smoothstep(.14,.6+centre.w*.54,-p.z);
  body=vec4(detail.x*nearFade,detail.yzw);
  p.xy+=q*centre.w*vec2(1.,detail.w);
  lit=illuminate(centre.xyz,vec3(.95,.76,.50));
  gl_Position=projectionMatrix*p;
}`;
const cloudF=`
uniform sampler2D strata;
varying vec2 q;
varying vec4 body;
varying vec3 lit;
void main(){
  vec2 at=q*.31+vec2(body.z*7.1+body.y*.11,body.z*4.7-body.y*.19);
  vec2 drag=texture2D(strata,at).ra-.5;
  vec2 rolls=texture2D(strata,mat2(.84,.54,-.54,.84)*at*1.74+.22*drag+body.y*.17).ra-.5;
  vec2 grain=texture2D(strata,at*4.7+rolls*.27).rg-.5;
  float r=length(q+.27*drag+.15*rolls);
  float edge=1.-smoothstep(.17,.98,r+grain.x*.12);
  float density=clamp(.61+1.03*drag.x+.79*rolls.x+.41*grain.x,.04,1.);
  float alpha=body.x*edge*density;
  if(alpha<.003)discard;
  float light=max(.13,.65+.33*q.y+.46*drag.y+.24*rolls.y+.12*grain.y);
  gl_FragColor=vec4(lit*(light+.16*smoothstep(.47,.88,r)),min(.89,alpha));
`+finish;
const stoneV=waterLight+`
void main(){
  vec3 w=(instanceMatrix*vec4(position,1.)).xyz;
  vec3 n=normalize(mat3(instanceMatrix)*normal);
  lit=illuminate(w,instanceColor*(.26+.74*max(0.,dot(n,vec3(-.44,.788,.431)))));
  gl_Position=projectionMatrix*modelViewMatrix*vec4(w,1.);
}`;
const stoneF=`varying vec3 lit;
void main(){
  gl_FragColor=vec4(lit,1.);
`+finish;
const bubbleV=waterLight+`
uniform float pixels;
attribute vec2 sizeAlpha;
varying float opacity;
void main(){
  vec4 p=modelViewMatrix*vec4(position,1.);
  float d=sizeAlpha.x*pixels/max(.15,-p.z);
  opacity=sizeAlpha.y*min(1.,d*.8)*smoothstep(.06,.63,-p.z);
  gl_PointSize=clamp(d,1.,21.);
  gl_Position=projectionMatrix*p;
  lit=illuminate(position,vec3(1.6,2.4,2.9));
}`;
const bubbleF=`
varying float opacity;
varying vec3 lit;
void main(){
  vec2 p=gl_PointCoord*2.-1.;
  float r=dot(p,p);
  float glint=1.-smoothstep(.02,.22,dot(p+vec2(.28,.52),p+vec2(.28,.52)));
  float edge=smoothstep(.18,.77,r)*(1.-smoothstep(.69,1.,r));
  gl_FragColor=vec4(lit*(1.+glint),opacity*(.61*edge+glint));
`+finish;

export function makeQuake(T,scene,reef,audio={}){
  const center=new T.Vector3(),shake=new T.Vector3(),sound=rumble(audio);
  const still=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
  let active=false,low=false,prepared=false,seed=0,epoch=0,age=0,strength=0;
  let level=2,grade=GRADES[2];
  const sea=scene.getObjectByName('Риф · окно Снеллиуса')?.material?.uniforms;
  const white=new T.DataTexture(new Uint8Array([255,255,255,255]),1,1);white.needsUpdate=true;
  const uniforms={strata:sea?.strata??{value:white},shade:sea?.shadowAtlas?.value?sea.shadowAtlas:{value:white},
    seaFog:{value:scene.fog?.color??new T.Color(0x12687e)},mood:sea?.uMood??{value:new T.Vector3()},
    vision:sea?.uVision??{value:0},pixels:{value:600}};
  function material(vertexShader,fragmentShader,transparent=true){
    return new T.ShaderMaterial({uniforms,vertexShader,fragmentShader,transparent,depthWrite:!transparent});
  }
  function add(object,name,order=0){
    object.visible=false;object.frustumCulled=false;object.name='Землетрясение · '+name;
    object.renderOrder=order;scene.add(object);return object;
  }
  const attribute=(g,name,count,n,instanced=false)=>{
    const A=instanced?T.InstancedBufferAttribute:T.BufferAttribute;
    const a=new A(new Float32Array(count*n),n);
    g.setAttribute(name,a.setUsage(T.DynamicDrawUsage));return a;
  };
  // No extra draw calls at rest; a fixed upper bound of three while active.
  const sheet=new T.InstancedBufferGeometry(),grains=new T.BufferGeometry();
  sheet.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,1,-1,0,1,1,0,-1,1,0],3));
  sheet.setIndex([0,1,2,0,2,3]);
  const centres=attribute(sheet,'centre',SITES*VEILS,4,true),detail=attribute(sheet,'detail',SITES*VEILS,4,true);
  const points=attribute(grains,'position',SITES*GAS,3),glints=attribute(grains,'sizeAlpha',SITES*GAS,2);
  const clouds=add(new T.Mesh(sheet,material(cloudV,cloudF)),'взвесь',6);
  const bubbles=add(new T.Points(grains,material(bubbleV,bubbleF)),'выход газа',7);
  const stones=add(new T.InstancedMesh(new T.IcosahedronGeometry(1,0),material(stoneV,stoneF,false),SITES*STONES),'галька');
  stones.instanceMatrix.setUsage(T.DynamicDrawUsage);
  const transform=new T.Object3D(),color=new T.Color(),vp=new T.Vector2();
  bubbles.onBeforeRender=(renderer,_,camera)=>{
    renderer.getDrawingBufferSize(vp);uniforms.pixels.value=vp.y*.5*camera.projectionMatrix.elements[5];
  };
  const fans=[],rocks=[],vents=[],queue=[];
  function hide(){
    sheet.instanceCount=stones.count=0;grains.setDrawRange(0,0);
    clouds.visible=stones.visible=bubbles.visible=false;
  }
  function clear(){
    active=prepared=false;age=epoch=strength=seed=0;level=2;grade=GRADES[2];
    fans.length=rocks.length=vents.length=queue.length=0;
    shake.set(0,0,0);center.set(0,0,0);sound.close();hide();
  }
  hide();

  function start(position,s,t,intensity=2){
    if(!Number.isInteger(intensity)||!GRADES[intensity])return false;
    const x=position?.x??position?.[0],z=position?.z??position?.[2];
    if(!Number.isFinite(x)||!Number.isFinite(z)||!Number.isFinite(s)||!Number.isFinite(t))return false;
    clear();active=true;epoch=t;seed=s>>>0;level=intensity;grade=GRADES[level];
    center.set(x,position?.y??position?.[1]??0,z);
    return true;
  }
  function prepare(){
    // Seed independent of view/quality. Each veil, pebble and vent samples
    // the actual streamed floor. Keep heavier debris against its slope.
    prepared=true;
    const rnd=random(seed^0x8216a43b),rotation=rnd()*TAU;
    center.y=reef.height(center.x,center.z);
    for(let i=0;i<grade.sites;i++){
      const angle=rotation+i*2.39996+.36*rnd(),d=grade.extent*((i+rnd())/grade.sites)**.89;
      const x=center.x+d*Math.sin(angle),z=center.z+d*Math.cos(angle),y=reef.height(x,z);
      if(!Number.isFinite(y)||y>-.88)continue;
      const sand=unit(reef.sandAt?.(x,z)??1),delay=.018*d+rnd()*.22;
      const dx=reef.height(x+.4,z)-reef.height(x-.4,z),dz=reef.height(x,z+.4)-reef.height(x,z-.4);
      const slope=1/Math.max(1,Math.hypot(dx,dz));
      for(let j=0;j<VEILS;j++){
        const a=TAU*rnd(),r=.92*rnd(),u=Math.sin(a),v=Math.cos(a);
        const px=x+u*r,pz=z+v*r,py=reef.height(px,pz);
        const late=j>=4,force=(.82+.28*rnd())*(.66+.34*sand)*(late?(j===4?.69:.48):1);
        if(py>-.82)continue;
        fans.push({x:px,y:py,z:pz,j,phase:rnd(),birth:delay+[1.24,1.76,3.21,4.87,8.6,12.6][j]+rnd()*.45,
          life:late?6.1+rnd()*4:9+rnd()*5,alpha:(.64+.31*rnd())*force*Math.sqrt(grade.silt),radius:(2.75+1.9*rnd())*force*grade.silt,
          up:Math.min(-py*.50,(j===1||j===3?2.18+rnd()*2.45:.50+rnd()*1.08)*force*grade.lift),
          dx:u*(.47+1.04*rnd())-dx*slope*1.8,dz:v*(.56+1.07*rnd())-dz*slope*1.8});
      }
      for(let j=0;j<STONES;j++){
        const sx=x+rnd()*2.5-1.25,sz=z+rnd()*2.5-1.25,sy=reef.height(sx,sz);
        const ex=sx-dx*slope*.69+.55*(rnd()-.5),ez=sz-dz*slope*.69+.55*(rnd()-.5);
        const ey=reef.height(ex,ez);
        if(sy>-.67||ey>-.67||Math.abs(sy-ey)>.55||Math.abs(reef.height((sx+ex)/2,(sz+ez)/2)-(sy+ey)/2)>.11)continue;
        rocks.push({sx,sy,sz,ex,ey,ez,j,delay:delay+rnd()*.24,angle:rnd()*TAU,
          radius:(.035+.145*rnd()**2)*(1-.27*sand),tone:.18+.39*rnd(),ratio:.45+rnd()*.41});
      }
      if(i%3===0)for(let j=0;j<GAS;j++){
        vents.push({x,y,z,j,phase:rnd()*TAU,birth:delay+1.41+rnd()*5.2,
          speed:(.37+rnd()*.54)*Math.sqrt(grade.gas),width:(.023+.047*rnd())*grade.gas,life:5.5+rnd()*5});
      }
    }
  }
  function intensityAt(x,z){
    if(!active)return 0;
    const distance=Math.hypot(x-center.x,z-center.z);
    return unit(envelope(age-.006*distance,grade.echo)*grade.amplitude)*(1-soft((distance-8)/(grade.range-8)));
  }
  const farFirst=(a,b)=>b.dist-a.dist;
  function particles(eye){
    queue.length=0;
    for(const f of fans){
      if(low&&(f.j===1||f.j===3))continue;
      const t=age-f.birth,k=t/f.life;
      if(t<=0||k>=1)continue;
      const a=f.phase*TAU+t*1.05,drift=1-Math.exp(-t*.57);
      const x=f.x+f.dx*drift+t*(.16+.044*Math.cos(a));
      const z=f.z+f.dz*drift+t*(.063+.049*Math.sin(a));
      const y=f.y+.045+f.up*(1-Math.exp(-t*.94))*(1-.82*k*k);
      if((f.dist=(eye.x-x)**2+(eye.y-y)**2+(eye.z-z)**2)>52*52)continue;
      f.alphaNow=f.alpha*soft(t/.46)*soft((1-k)*1.32)*soft((52-Math.sqrt(f.dist))/22)*(low?1.26:1);
      if(f.alphaNow<.007)continue;
      f.cx=x;f.cy=y;f.cz=z;f.k=k;
      f.r=Math.min(f.radius*(.12+.66*drift+.69*k),(-y-.19)/.72);
      if(f.r>.04)queue.push(f);
    }
    queue.sort(farFirst);
    for(let n=0;n<queue.length;n++){
      const f=queue[n];
      centres.setXYZW(n,f.cx,f.cy,f.cz,f.r);
      detail.setXYZW(n,f.alphaNow,f.k,f.phase,.50+.22*f.phase);
    }
    sheet.instanceCount=queue.length;
    clouds.visible=queue.length>0;
    if(clouds.visible)centres.needsUpdate=detail.needsUpdate=true;

    let count=0;
    const burial=soft((age-15)/7);
    for(const r of rocks){
      if(low&&r.j>=2)continue;
      if((eye.x-r.sx)**2+(eye.y-r.sy)**2+(eye.z-r.sz)**2>28*28)continue;
      const t=age-r.delay;
      if(t<=.35||burial>=1)continue;
      const tremor=envelope(t,grade.echo)*grade.lift,vibrate=t*19+r.angle,slide=.72*soft((t-1.2)/4.7)+.19*soft((t-8.6)/1.02)+.09*soft((t-12.6)/1.2);
      const a=r.radius,above=soft((t-.35)/1.45)-burial;
      const lift=tremor*(.35+.65*Math.abs(Math.sin(vibrate)))*(.10+.74*a);
      const x=r.sx+(r.ex-r.sx)*slide+.08*tremor*Math.sin(vibrate*.72);
      const z=r.sz+(r.ez-r.sz)*slide+.09*tremor*Math.cos(vibrate*.57);
      const y=r.sy+(r.ey-r.sy)*slide+lift+a*(1.48*above-1.07);
      transform.position.set(x,y,z);
      transform.scale.set(a,r.ratio*a,.78*a);
      transform.rotation.set(.81*slide+.29*tremor*Math.cos(vibrate),r.angle+2.8*slide,.57*Math.sin(r.angle+slide*6));
      transform.updateMatrix();stones.setMatrixAt(count,transform.matrix);
      color.setRGB(r.tone,r.tone*.87,r.tone*.68);stones.setColorAt(count++,color);
    }
    stones.visible=(stones.count=count)>0;
    if(count)stones.instanceMatrix.needsUpdate=stones.instanceColor.needsUpdate=true;

    let gas=0;
    for(const b of vents){
      if(low&&b.j>=4)continue;
      const t=age-b.birth;
      if(t<0||t>=b.life)continue;
      const x=b.x+t*.16+.105*Math.cos(b.phase+3*t),z=b.z+t*.065+.14*Math.sin(b.phase+2.68*t),y=b.y+.09+t*b.speed;
      if(y>-.29||(eye.x-x)**2+(eye.y-y)**2+(eye.z-z)**2>31*31)continue;
      points.setXYZ(gas,x,y,z);glints.setXY(gas++,b.width,.81*soft(t/.33)*soft((b.life-t)/1.4)*soft(-y-.29));
    }
    grains.setDrawRange(0,gas);bubbles.visible=gas>0;
    if(gas)points.needsUpdate=glints.needsUpdate=true;
  }

  function update(dt,t,camera,viewDistance=3.55){
    shake.set(0,0,0);
    if(!active)return shake;
    age=Number.isFinite(t)?t-epoch:age+Math.max(0,dt||0);
    if(age>=DURATION){clear();return shake;}
    const eye=camera?.position??center,dist=Math.hypot(eye.x-center.x,eye.z-center.z);
    strength=intensityAt(eye.x,eye.z);
    if(age<0||dist>=grade.range){hide();sound.close();return shake;}
    // Delayed, band-limited lateral motion; no camera rotation, FOV change,
    // heading correction or movement of the player's physical hitbox.
    const w=age-dist*.006,p=(seed%997)*.02,wet=soft((.48-eye.y)/.87);
    // A centimetre-scale portrait boom cannot safely absorb the same
    // absolute displacement as the large shark's camera.
    const scale=Number.isFinite(viewDistance)?unit(viewDistance/3.55):1;
    const gain=strength*grade.kick*scale*(still?.13:1)*(.24+.76*wet);
    const x=.058*Math.sin(18.3*w+p)+.027*Math.cos(37.2*w-p)+.046*Math.sin(7.72*w+p);
    const y=.044*Math.cos(26.89*w+p)+.029*Math.sin(11.83*w-p);
    const z=.049*Math.sin(22.32*w-p)+.025*Math.sin(9.7*w+p);
    shake.set(x*gain,y*gain*soft(Math.abs(eye.y)/.27),z*gain);
    sound.update(age,strength*grade.rumble*(.18+.82*wet));
    if(dist>grade.extent+51||eye.y>.32){hide();return shake;}
    if(!prepared)prepare();
    particles(eye);return shake;
  }
  function inspect(){
    const phase=!active?'idle':age<0?'waiting':age<1.2?'onset':age<7.7?'main':age<14.8?'aftershocks':'settling';
    return {active,phase,age,seed,level,range:grade.range,center:center.toArray(),strength,low,clouds:sheet.instanceCount,
      stones:stones.count,bubbles:grains.drawRange.count,rumble:sound.playing};
  }
  return {start,update,clear,inspect,center,duration:DURATION,intensityAt,setLowQuality:v=>{low=!!v;},
    get active(){return active;},get strength(){return strength;}};
}
