// Air / sea crossings. Two shared draws for the whole lobby, none when dry.
// Wake ribbons follow the same travelling surface as the fish, including storms.
const TAU=2*Math.PI, RIMS=6, SIDES=44, CAPACITY=576;
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
const clip=x=>clamp(x,0,1);
const R=Math.random;
const common=`
  uniform vec3 uMood;
  uniform float uCloudFire,submerged;
  vec3 lightWater(vec3 c){
    vec3 fill=vec3(1.)-vec3(.63,.52,.42)*uMood.x-vec3(.94,.78,.66)*uMood.y
      +vec3(.29,-.27,-.52)*uMood.z+vec3(.54,.63,.74)*uCloudFire;
    return c*mix(fill,fill*vec3(.34,.85,.99),submerged);
  }
`;
const finish=`
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

// The existing wave map provides irregular specular breaks and foam patches.
// Each ribbon has its own cross-section: aerated centre, ripples, thrown lip.
const wakeVertex=`
  attribute vec4 fx;
  varying vec4 vFX;
  varying vec2 st;
  void main(){
    st=uv;
    vec4 p=modelViewMatrix*vec4(position,1.);
    vFX=fx;
    vFX.x*=smoothstep(.11,.57,-p.z)*(1.-smoothstep(20.,55.,-p.z));
    gl_Position=projectionMatrix*p;
  }`;
const wakeFragment=common+`
  varying vec2 st;
  varying vec4 vFX;
  uniform sampler2D waves;
  void main(){
    float t=vFX.w, u=vFX.z, alpha=vFX.x;
    vec4 n=texture2D(waves,st*.43+vec2(.015,-.021)*t);
    vec3 c;
    if(vFX.y<.5){
      vec3 s=texture2D(waves,st*1.72+.12*n.xy+vec2(-.045,.03)*t).rgb;
      float edge=u+.39*(n.a-.5)+.15*(s.r-.5);
      float fleck=.56*n.r+.44*s.g+.26*(s.b-.5);
      float froth=smoothstep(.35,.72,fleck);
      float lace=1.-smoothstep(.016,.10,abs(fleck-.49));
      float breakup=1.-smoothstep(.47,.985,edge);
      // Open a temporary centre where the body passed, then close the cavity.
      float hole=smoothstep(.01,.44,edge+min(.55,t*.94));
      alpha*=breakup*hole*(.17+.65*froth+.20*lace);
      c=mix(vec3(.15,.54,.62),vec3(.95,1.14,1.20),.23+.77*froth);
    }else if(vFX.y<1.5){
      float d=u+.33*(n.g-.5);
      float flake=smoothstep(.23,.79,n.a+.19*(n.r-.5));
      float lip=1.-smoothstep(.015,.40,abs(d-.15));
      float trough=1.-smoothstep(.01,.64,abs(d+.31));
      c=mix(vec3(.008,.14,.22),vec3(.67,1.04,1.13),lip);
      alpha*=max(.61*trough,lip)*(.22+.78*flake);
    }else{
      float glint=smoothstep(.31,.76,n.r+.16*(n.g-.5));
      float strand=1.-smoothstep(.4,1.,u+.46*(n.g-.68));
      alpha*=mix(.37,.94,glint)*strand;
      c=mix(vec3(.13,.53,.63),vec3(1.2,1.44,1.55),glint*.61+u*.38);
    }
    if(alpha<.008)discard;
    gl_FragColor=vec4(lightWater(c),alpha);
`+finish;

// World-size instanced drops. The long axis follows *projected* velocity, so
// a sideways leap leaves short filaments, not vertical rain or round pixels.
const dropVertex=`
  attribute vec4 centre;
  attribute vec4 motion;
  attribute float phase;
  varying vec2 vUV;
  varying vec2 vDrop;
  void main(){
    vec4 p=modelViewMatrix*vec4(centre.xyz,1.);
    vec3 v=mat3(modelViewMatrix)*motion.xyz;
    vec2 screen=v.xy+v.z*p.xy/max(.2,-p.z);
    float speed=length(screen);
    vec2 axis=speed>.0001 ? screen/speed : vec2(0.,1.);
    float r=centre.w;
    float streak=phase>.5 ? 0. : min(5.*r,speed*(phase<-.5?.015:.010));
    p.xy+=axis*position.y*(r+streak)+vec2(axis.y,-axis.x)*position.x*r;
    gl_Position=projectionMatrix*p;
    vUV=position.xy;
    vDrop=vec2(motion.w*smoothstep(.14,.53,-p.z)*(1.-smoothstep(22.,55.,-p.z)),phase);
  }`;
const dropFragment=common+`
  varying vec2 vUV;
  varying vec2 vDrop;
  uniform sampler2D waves;
  void main(){
    float rr=dot(vUV,vUV);
    if(rr>1.)discard;
    float rim=smoothstep(.25,.83,rr);
    float sheen=max(0.,1.-5.8*dot(vUV-vec2(-.25,.38),vUV-vec2(-.25,.38)));
    vec3 c;
    float a=(1.-smoothstep(.63,1.,rr))*vDrop.x;
    if(vDrop.y>1.5){
      // Fine spray is a porous veil, close to transparent between the drops.
      vec3 n=texture2D(waves,vUV*.54+fract(vDrop.y)).rgb;
      float froth=smoothstep(.26,.79,.54*n.x+.24*n.y+.22*n.z);
      a*=(1.-rr)*(.28+1.28*froth);
      c=mix(vec3(.57,.98,1.06),vec3(1.16,1.25,1.34),froth);
    }else if(vDrop.y>.5){
      c=mix(vec3(.12,.62,.80),vec3(1.36,1.46,1.52),.53*rim+.42*sheen)+1.46*sheen*sheen;
      a*=.13+.75*rim+.85*sheen;
    }else{
      float stripe=max(0.,1.-4.7*abs(vUV.x+.23));
      c=mix(vec3(.40,.76,.91),vec3(1.34,1.52,1.57),.31*rim+.62*stripe)+2.2*sheen;
      a*=.49+.26*rim+.37*stripe+.37*sheen;
    }
    gl_FragColor=vec4(lightWater(c),min(.96,a));
`+finish;

export function makeSplashes(T,scene,reef){
  const ocean=scene.getObjectByName('Солнечная зыбь')?.material?.uniforms;
  // The fallback is only used when running without the optional sea renderer.
  let waves=ocean?.waves;
  if(!waves){
    const bytes=Uint8Array.from({length:64*64*4},()=>R()*256);
    const tex=new T.DataTexture(bytes,64,64,T.RGBAFormat);
    tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.magFilter=tex.minFilter=T.LinearFilter;
    tex.needsUpdate=true;waves={value:tex};
  }
  const uniforms={waves,uMood:ocean?.uMood??{value:new T.Vector3()},uCloudFire:ocean?.uCloudFire??{value:0},submerged:{value:0}};
  const low=()=>!!ocean?.uLow?.value;
  function dynamic(g,name,items,n,instance=false){
    const Buffer=instance?T.InstancedBufferAttribute:T.BufferAttribute;
    const attr=new Buffer(new Float32Array(items*n),n);
    attr.setUsage(T.DynamicDrawUsage);g.setAttribute(name,attr);return attr.array;
  }
  function dirty(attr,n){
    if(attr.clearUpdateRanges){
      attr.clearUpdateRanges();attr.addUpdateRange(0,n*attr.itemSize);
    }
    attr.needsUpdate=true;
  }
  function layer(g,vertexShader,fragmentShader,name,order){
    const mat=new T.ShaderMaterial({uniforms,vertexShader,fragmentShader,transparent:true,side:T.DoubleSide,depthWrite:false});
    mat.forceSinglePass=true;
    const mesh=new T.Mesh(g,mat);
    mesh.name=name;mesh.visible=false;mesh.frustumCulled=false;mesh.renderOrder=order;scene.add(mesh);
    return mesh;
  }
  // Up to seven foam rows, three three-row ripples and four crown rows.
  const g=new T.BufferGeometry(), max=RIMS*SIDES*20;
  const pos=dynamic(g,'position',max,3),uv=dynamic(g,'uv',max,2),fx=dynamic(g,'fx',max,4);
  const indices=new Uint16Array(max*6);
  g.setIndex(new T.BufferAttribute(indices,1).setUsage(T.DynamicDrawUsage));
  const wake=layer(g,wakeVertex,wakeFragment,'Всплеск · гребни и пена',5);

  const sprayG=new T.InstancedBufferGeometry();
  sprayG.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,1,-1,0,1,1,0,-1,1,0],3));
  sprayG.setIndex([0,1,2,0,2,3]);
  const centre=dynamic(sprayG,'centre',CAPACITY,4,true),motion=dynamic(sprayG,'motion',CAPACITY,4,true);
  const phase=dynamic(sprayG,'phase',CAPACITY,1,true);
  const spray=layer(sprayG,dropVertex,dropFragment,'Всплеск · капли и пузырьки',6);

  const surface=(x,z,t,y)=>reef?.surface?.(x,z,t)??y;
  const events=Array.from({length:RIMS},()=>({life:0,age:0}));
  const particles=Array.from({length:CAPACITY},()=>({}));
  const dx=new Float32Array(SIDES),dz=new Float32Array(SIDES),rim=new Float32Array(SIDES),lip=new Float32Array(SIDES);
  let next=0,n=0,clock=0,lastAir=-Infinity,shed=0,wetness=0;
  let exits=0,entries=0,drips=0,active=0,rings=0,crowns=0,bubbles=0;
  let vertex=0,index=0;
  function drop(x,y,z,vx,vy,vz,r,opacity,life,sea,bubble=false,style=bubble?1:0){
    if(n===CAPACITY)return;
    const p=particles[n++];
    p.x=x;p.y=y;p.z=z;p.vx=vx;p.vy=vy;p.vz=vz;
    p.r=r;p.alpha=opacity;p.life=life;p.sea=sea;p.age=0;p.bubble=bubble;p.style=style;
  }
  function emit(x,y,z,strength=1,opts={}){
    const {kind='entry',vx=0,vy=-5,vz=0,width=.69,time=clock}=opts;
    const exit=kind==='exit';
    if(exit)exits++;else entries++;
    const w=clamp(width,.25,2),speed=Math.hypot(vx,vz),lift=Math.min(11,Math.abs(vy));
    const impulse=clamp(.46*strength+.051*lift+.014*speed+.22*w,.47,1.91);
    const dirX=speed>.05?vx/speed:0,dirZ=speed>.05?vz/speed:1;
    const a=events[next];next=(next+1)%RIMS;
    Object.assign(a,{x,y,z,exit,w,impulse,dirX,dirZ,speed,age:0,seed:R()*TAU,
      life:(exit?1.58:1.96)+.45*w+.23*impulse});
    const count=Math.round((22+30*impulse+18*w)*(exit?.93:1.18)*(low()?.72:1));
    const size=Math.sqrt(w);
    for(let j=0;j<count;j++){
      const angle=TAU*(j+R())/count,ux=Math.cos(angle),uz=Math.sin(angle);
      const radial=w*(.19+.37*R()),u=x+ux*radial,v=z+uz*radial;
      const side=1-Math.abs(dirX*ux+dirZ*uz);
      const fan=(.36+2.19*R())*Math.sqrt(impulse)*(exit?.68:1.13)*(.85+.4*side);
      const carry=exit?.20+.49*R():.03+.22*R();
      const throwUp=(.75+2.7*R()**.73+.20*lift)*Math.sqrt(impulse)*(exit?.85:1);
      drop(u,surface(u,v,time,y)+.021+.072*R(),v,ux*fan+vx*carry,throwUp,uz*fan+vz*carry,
        (.009+.033*R()**2)*size,.49+.46*R(),1.13+.57*R(),y);
    }
    // The finest spray hangs near the torn sheets of water rather than
    // travelling as far as the heavier drops. A few soft, textured instances
    // replace thousands of subpixel particles on modest GPUs.
    const mist=Math.ceil(count*.22);
    for(let j=0;j<mist;j++){
      const theta=TAU*(j+R())/mist,r=w*(.24+.22*R()),ux=Math.cos(theta),uz=Math.sin(theta);
      const u=x+r*ux,v=z+r*uz,carry=exit?.20+.21*R():.13*R();
      const water=surface(u,v,time,y);
      const out=(exit?.84:1.33)*(.7+R())*Math.sqrt(impulse);
      drop(u,water+.04,v,ux*out+vx*carry,(1.55+2.14*R())*Math.sqrt(impulse),uz*out+vz*carry,
        (.11+.13*R())*size,.21+.27*R(),.42+.37*R(),y,false,2+R());
      if(!exit)drop(u,water-.12,v,ux*out+vx*.23,-1.3-.67*lift*R(),uz*out+vz*.23,
        (.12+.17*R())*size,.22+.26*R(),.64+.54*R(),y,true,3+R());
    }
    // Entrained air plunges into the breach channel, slows, then rises back.
    const air=Math.floor(count*(exit?.28:.90));
    for(let j=0;j<air;j++){
      const theta=TAU*R(),r=w*(.10+.47*R()),ux=Math.cos(theta),uz=Math.sin(theta);
      const u=x+r*ux,v=z+r*uz,carry=exit?.035:.08+.40*R();
      const plunge=(exit?.55:1.7+lift*.55)*(.33+.67*R());
      drop(u,surface(u,v,time,y)-.06-.28*R()*w,v,ux*R()+vx*carry,-plunge,uz*R()+vz*carry,
        (.014+.047*R()**2)*size,.61+.35*R(),.75+1.43*R(),y,true);
    }
  }

  // Shed water from the flanks and tail. Inertia carries drops forward while
  // gravity separates them from the rising fish. The film drains over time.
  function trackAir(p,v,width,dt,time=clock){
    const gap=time-lastAir;
    if(gap<0||gap>.16){wetness=1;shed=0;}
    lastAir=time;
    const w=clamp(width,.25,2), horizontal=Math.hypot(v.x,v.z);
    const hx=horizontal>.01?v.x/horizontal:0,hz=horizontal>.01?v.z/horizontal:1;
    const norm=Math.max(.01,Math.hypot(horizontal,v.y));
    const rate=(26+52*w)*(.09+.91*wetness)*(low()?.72:1);
    shed+=rate*clamp(dt,0,.11);wetness*=Math.exp(-2.2*dt);
    while(shed>=1){
      shed--;
      const along=(.28-1.88*R())*w,side=(R()<.5?-1:1)*w*(.22+.31*R());
      const span=along*horizontal/norm;
      const x=p.x+span*hx+hz*side,z=p.z+span*hz-hx*side;
      const y=p.y+along*v.y/norm-w*(.13+.17*R());
      const sea=surface(x,z,time,0);
      if(y<sea+.016||n===CAPACITY)continue;
      const retain=.53+.42*R();
      drop(x,y,z,v.x*retain+hz*side,v.y*retain-.48-1.1*R(),v.z*retain-hx*side,
        (.009+.018*R())*Math.sqrt(w),.62+.36*R(),1.55,sea,false,-1);
      drips++;
    }
  }

  // Build one packed mesh for every active surface disturbance. Sample the CPU
  // wave field at the actual ribbon vertices, never a flat disc at launch Y.
  function row(a,x,z,t,r,type,u,opacity,height,join){
    const start=vertex;
    for(let j=0;j<SIDES;j++,vertex++){
      const radius=r*rim[j];
      const px=dx[j]*radius,pz=dz[j]*radius;
      const wx=x+px,wz=z+pz;
      const sea=surface(wx,wz,t,a.y);
      const y=type===2?height*lip[j]:height;
      pos[3*vertex]=wx;pos[3*vertex+1]=sea+y;pos[3*vertex+2]=wz;
      uv[2*vertex]=px;uv[2*vertex+1]=pz;
      fx[4*vertex]=opacity;fx[4*vertex+1]=type;
      fx[4*vertex+2]=u;fx[4*vertex+3]=a.age;
      if(join){
        const b=j+1===SIDES?start:vertex+1;
        indices[index++]=vertex-SIDES;indices[index++]=vertex;indices[index++]=b;
        indices[index++]=b;indices[index++]=b-SIDES;indices[index++]=vertex-SIDES;
      }
    }
  }
  function drawWake(a,t,below){
    const age=a.age,fade=1-age/a.life,w=a.w,impulse=a.impulse;
    const drift=a.speed*(a.exit?.076:.057)*(1-Math.exp(-3*age));
    const x=a.x+a.dirX*drift,z=a.z+a.dirZ*drift;
    const stretch=Math.min(.46,a.speed*.041)*Math.exp(-age*1.71);
    for(let j=0;j<SIDES;j++){
      const angle=TAU*j/SIDES,c=Math.cos(angle),s=Math.sin(angle),b=angle+a.seed;
      const along=stretch*(c*a.dirX+s*a.dirZ);
      dx[j]=c+along*a.dirX;dz[j]=s+along*a.dirZ;
      rim[j]=1+.035*Math.sin(5*b)+.019*Math.cos(9*b+age*1.5)+.013*Math.sin(15*b-age*2);
      lip[j]=.68+.17*Math.cos(7*b)+.21*Math.sin(17*b)+.155*Math.sin(11*b+age*9);
    }
    const side=below?-1:1,offset=side*.022;
    const gain=clamp(.51+.25*impulse,.48,.98)*fade*(below?.69:1);
    const foam=(.57*w+.24+Math.sqrt(age)*(.48+.26*impulse));
    // Non-uniform rows keep the foam attached to a moving wave face.
    for(let k=0;k<=6;k++)row(a,x,z,t,foam*k/6,0,k/6,gain*fade,offset,k>0);
    for(let i=0;i<3;i++){
      const elapsed=age-i*(.16+.04*w);
      if(elapsed<=0)continue;
      const r=.36*w+.15+(1.64+.48*impulse)*elapsed/(1+.15*elapsed);
      const half=.075+.04*w+.035*age;
      const weight=gain*(1-.19*i)*Math.min(1,elapsed*12);
      for(let k=-1;k<=1;k++)row(a,x,z,t,r+half*k,1,k,weight,offset+side*(1-k*k)*weight*.047,k>-1);
      rings++;
    }
    if(below)return;
    const duration=(a.exit?.33:.51)+.095*w,span=age/duration;
    if(span>=1)return;
    const h=(a.exit?.36:.58)*impulse*4*span*(1-span);
    const base=.32*w+.06+age*(a.exit?.76:1.1);
    for(let k=0;k<=3;k++){
      const u=k/3,sweep=(a.exit?-.15:.34)*u*span+.092*u*u;
      row(a,x,z,t,base+sweep,2,u,gain*(1-span*span),.012+u*h,k>0);
    }
    crowns++;
  }
  let prewarmed=false;
  function warm(renderer,camera){
    if(prewarmed||typeof renderer.compileAsync!=='function')return;
    prewarmed=true;
    // Compile hidden particle/crown programs off the first impact frame.
    const staging=new T.Scene();
    staging.add(new T.Mesh(g,wake.material),new T.Mesh(sprayG,spray.material));
    renderer.compileAsync(staging,camera,scene).catch(()=>{}).finally(()=>staging.clear());
  }
  function update(dt,time=clock+dt,camera){
    clock=time;
    vertex=index=active=rings=crowns=bubbles=0;
    const eye=camera?.position;
    const below=!!eye&&eye.y<surface(eye.x,eye.z,time,0);
    uniforms.submerged.value=below?1:0;
    for(const a of events){
      if(a.age>=a.life)continue;
      a.age+=dt;
      if(a.age>=a.life)continue;
      if(eye&&(eye.x-a.x)**2+(eye.z-a.z)**2>56**2)continue;
      active++;drawWake(a,time,below);
    }
    wake.visible=index>0;g.setDrawRange(0,index);
    if(index){
      dirty(g.attributes.position,vertex);dirty(g.attributes.uv,vertex);dirty(g.attributes.fx,vertex);
      dirty(g.index,index);
    }
    // Three shared drag profiles; none depends on the individual drop.
    const decayAir=Math.exp(-.86*dt),decayMist=Math.exp(-2.25*dt),decayBubble=Math.exp(-3.6*dt);
    const advanceAir=(1-decayAir)/.86,advanceMist=(1-decayMist)/2.25,advanceBubble=(1-decayBubble)/3.6;
    for(let i=0;i<n;){
      const p=particles[i];
      p.age+=dt;
      const mist=p.style>1.5;
      const gravity=mist?-6.55:-9.81;
      const decay=p.bubble?decayBubble:mist?decayMist:decayAir,advance=p.bubble?advanceBubble:mist?advanceMist:advanceAir;
      p.x+=p.vx*advance;p.z+=p.vz*advance;
      p.vx*=decay;p.vz*=decay;
      if(p.bubble){
        const rise=.24+(mist?.62:5)*p.r;
        p.y+=rise*dt+(p.vy-rise)*advance;
        p.vy=rise+(p.vy-rise)*decay;
      }else{
        p.y+=dt*(p.vy+.5*gravity*dt);p.vy+=gravity*dt;
      }
      const gap=p.y-surface(p.x,p.z,time,p.sea);
      if(p.age>=p.life||(p.bubble?gap>=0:gap<=0)){
        particles[i]=particles[--n];particles[n]=p;continue;
      }
      const j=4*i;
      centre[j]=p.x;centre[j+1]=p.y;centre[j+2]=p.z;centre[j+3]=mist?p.r*(.64+1.25*p.age):p.r;
      motion[j]=p.vx;motion[j+1]=p.vy;motion[j+2]=p.vz;
      motion[j+3]=p.alpha*clip((p.life-p.age)*3.5)*clip(Math.abs(gap)*20);
      phase[i]=p.style;if(p.bubble)bubbles++;
      i++;
    }
    spray.visible=n>0;sprayG.instanceCount=n;
    if(n){
      dirty(sprayG.attributes.centre,n);dirty(sprayG.attributes.motion,n);dirty(sprayG.attributes.phase,n);
    }
  }
  function clear(){
    for(const a of events)a.life=a.age=0;
    exits=entries=drips=active=rings=crowns=bubbles=n=next=shed=wetness=0;
    lastAir=-Infinity;
    wake.visible=spray.visible=false;g.setDrawRange(0,0);sprayG.instanceCount=0;
  }
  function inspect(){
    return {exits,entries,drips,active,rings,crowns,spray:n-bubbles,bubbles,particles:n,
      capacity:CAPACITY,draws:Number(wake.visible)+Number(spray.visible)};
  }
  clear();
  return {emit,trackAir,update,clear,inspect,warm};
}
