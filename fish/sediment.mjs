// Underwater fin wash. All distances in metres. Only the compact stimulus
// (xz, heading, power, seed) needs to cross the network, never the particles.
const TAU=Math.PI*2;
const clamp=(v,a=0,b=1)=>Math.min(b,Math.max(a,v));
const ease=v=>(v=clamp(v),v*v*(3-2*v));
function randomSource(seed){
  let s=seed|0;
  return ()=>{s=(Math.imul(1664525,s)+1013904223)|0;return (s>>>0)/4294967296};
}

// Periodic multi-octave silt density, independent warp, and grain detail.
// Created once, mipmapped; the fragment shader only samples it twice.
function mineralNoise(T){
  const n=128, p=new Uint8Array(n*n*4), rand=randomSource(62109);
  const grid=new Float32Array(n*n);
  for(let i=0;i<grid.length;i++)grid[i]=rand();
  const cell=(i,j,k)=>grid[(i&(k-1))+n*(j&(k-1))];
  function value(x,y,k){
    x*=k;y*=k;
    const i=Math.floor(x),j=Math.floor(y),a=ease(x-i),b=ease(y-j);
    return (cell(i,j,k)*(1-a)+cell(i+1,j,k)*a)*(1-b)
           +(cell(i,j+1,k)*(1-a)+cell(i+1,j+1,k)*a)*b;
  }
  for(let j=0,q=0;j<n;j++)for(let i=0;i<n;i++){
    const x=i/n,y=j/n;
    let density=0,warp=0,w=.51;
    for(let k=4;k<=128;k*=2,w*=.51){
      density+=w*value(x,y,k);warp+=w*value(1-y,x+.37,k);
    }
    p[q++]=255*clamp((density-.5)*1.24+.5);
    p[q++]=255*clamp(warp);p[q++]=rand()*256;p[q++]=255;
  }
  const m=new T.DataTexture(p,n,n);
  m.wrapS=m.wrapT=T.RepeatWrapping;m.magFilter=T.LinearFilter;
  m.minFilter=T.LinearMipmapLinearFilter;m.generateMipmaps=true;m.needsUpdate=true;
  return m;
}

const light=`
  uniform vec3 mood;
  uniform sampler2D shadowMapBed;
  varying vec3 lit;
  vec3 waterLight(vec3 p){
    // Sand's long-wavelength albedo is lost first, on BOTH optical paths.
    float viewD=length(cameraPosition-p);
    float shadow=mix(texture2D(shadowMapBed,p.xz/128.+.5).r,1.,
                     smoothstep(58.,63.,max(abs(p.x),abs(p.z))));
    vec3 tint=vec3(1.)-mood.x*vec3(.62,.53,.46)-mood.y*vec3(.95,.84,.69)
                       +mood.z*vec3(.50,-.18,-.57);
    vec3 beam=vec3(1.13,1.,.71)*max(tint,vec3(.02))*(.26+.74*shadow);
    beam*=exp(-max(0.,-p.y)*vec3(.047,.026,.017));
    return mix(vec3(.012,.113,.184)*(1.-.69*mood.y),beam,
               exp(-viewD*vec3(.098,.056,.049)));
  }
`;
const finish=`
  if(opacity<.003)discard;
  gl_FragColor=vec4(max(col,vec3(.0)),opacity);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  }
`;
const cloudVertex=light+`
  attribute vec4 sizeAlpha;
  attribute vec2 corner;
  varying vec2 local;varying vec3 cloud;
  void main(){
    vec4 p=modelViewMatrix*vec4(position,1.);
    local=corner;
    float fade=smoothstep(.10,.61+sizeAlpha.x*.55,-p.z);
    cloud=vec3(sizeAlpha.z*fade,sizeAlpha.w,sizeAlpha.y);
    lit=waterLight(position);
    p.xy+=corner*sizeAlpha.x*vec2(1.,.7+.1*sin(sizeAlpha.w*91.));
    gl_Position=projectionMatrix*p;
  }
`;
const cloudFragment=`
  uniform sampler2D mineral;
  varying vec3 lit,cloud;varying vec2 local;
  void main(){
    // A coherent, rolling interior and a second curl eroding the outer rim.
    float life=cloud.z;
    vec2 uv=local*.33+vec2(cloud.y*8.+life*.053,cloud.y*3.-life*.149);
    vec2 eddy=texture2D(mineral,uv).rg-.5;
    vec3 fine=texture2D(mineral,uv*1.93+eddy*.39+vec2(.15*life,.13*life)).rgb;
    float radius=length(local+eddy*.26);
    float edge=1.-smoothstep(.07,.96,radius+.27*(fine.r-.5));
    float density=clamp(.57+.96*eddy.r+.69*(fine.r-.5),.05,1.);
    float opacity=clamp(cloud.x*edge*density,0.,.91);
    // Turbid centre self-shadows. The upper rolls catch the surface light.
    float scattering=.43+.44*local.y+.47*eddy.g+.33*(fine.g-.5);
    float glow=smoothstep(.51,.90,radius)*.26+.08*life;
    vec3 col=lit*(vec3(1.33,.96,.64)*max(.12,scattering)+glow);
`+finish;
const patchVertex=light+`
  attribute vec3 mark;
  attribute vec3 timing;
  uniform float now;
  varying vec3 scar;varying float fade;
  void main(){
    float age=(now-timing.x)/max(timing.y,.001);
    fade=timing.z*smoothstep(0.,.036,age)*(1.-smoothstep(.20,1.,age));
    if(age>=1.||timing.y==0.){
      scar=vec3(0.);lit=vec3(0.);gl_Position=vec4(2.,2.,2.,1.);return;
    }
    scar=mark;
    lit=waterLight(position);
    gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
  }
`;
const patchFragment=`
  uniform sampler2D mineral;
  varying vec3 scar,lit;varying float fade;
  void main(){
    vec2 p=scar.xy;
    vec3 grit=texture2D(mineral,p*.46+scar.z).rgb-.5;
    vec3 fines=texture2D(mineral,p*1.96+scar.z).rgb-.5;
    p+=.32*grit.xy+.079*fines.xy;
    // Shallow scalloped fan with slivers of displaced grains on either side.
    p.x=(p.x+.24*p.y*p.y)*(1.+p.y*.38);
    float r=length(p)+.08*grit.y;
    float bed=1.-smoothstep(.13,.78,r);
    float lip=1.-smoothstep(.006,.16,abs(r-.59-.035*sin(9.*p.x)));
    float ridge=.5+.5*sin(p.y*16.+7.*p.x*p.x+grit.g*5.);
    float streak=sin((p.x+.23*p.x*p.y)*36.+grit.x*8.+fines.y*1.6);
    float cut=bed*(.63+.15*streak+.73*grit.g-.24*ridge);
    float bank=lip*(.42+.78*abs(p.x)+.83*grit.r)+.32*ridge*bed;
    float opacity=fade*clamp(max(bank,cut)*(.88+.86*fines.b),0.,1.)*(1.-smoothstep(.67,.96,length(scar.xy)));
    vec3 col=lit*mix(.10,2.2,smoothstep(-.02,.34,bank-cut));
`+finish;
const grainVertex=light+`
  attribute vec3 grain;
  uniform float scalePx;
  varying float grainAlpha;
  void main(){
    vec4 p=modelViewMatrix*vec4(position,1.);
    gl_Position=projectionMatrix*p;
    float size=scalePx*grain.x/max(.45,-p.z);
    gl_PointSize=clamp(size,1.,7.);
    grainAlpha=grain.y*min(1.,size)*smoothstep(.08,.4,-p.z);
    lit=waterLight(position)*grain.z;
  }
`;
const grainFragment=`
  varying vec3 lit;varying float grainAlpha;
  void main(){
    vec2 q=gl_PointCoord*2.-1.;
    float opacity=grainAlpha*(1.-smoothstep(.33,1.,dot(q,q)));
    vec3 col=lit*(.99-.5*q.y-.13*q.x);
`+finish;

export function makeSediment(T,scene,reef){
  // Three draw calls regardless of the number of swimmers. The bed meshes
  // are static between emissions. No scene objects are allocated on a kick.
  const bedN=42,mistN=120,grainN=1200,side=9,bedVerts=side*side;
  const beds=Array.from({length:bedN},()=>({life:0}));
  const mist=Array.from({length:mistN},()=>({life:0}));
  const sand=Array.from({length:grainN},()=>({life:0}));
  const mineral=mineralNoise(T);
  const sea=scene.getObjectByName('Риф · окно Снеллиуса')?.material?.uniforms;
  const white=new T.DataTexture(new Uint8Array([255,255,255,255]),1,1);
  white.needsUpdate=true;
  const uniforms={
    mineral:{value:mineral},now:{value:0},scalePx:{value:720},
    mood:sea?.uMood||{value:new T.Vector3()},
    shadowMapBed:sea?.shadowAtlas?.value?sea.shadowAtlas:{value:white}
  };
  let low=false,time=0,emitted=0,bedHead=0,mistHead=0,sandHead=0,awake=false;
  const vertex=(g,key,n,stride,stream=true)=>{
    const a=new T.BufferAttribute(new Float32Array(n*stride),stride);
    if(stream)a.setUsage(T.DynamicDrawUsage);
    g.setAttribute(key,a);return a;
  };
  function build(name,g,vert,frag,order,points=false,patch=false){
    const mat=new T.ShaderMaterial({
      uniforms,vertexShader:vert,fragmentShader:frag,transparent:true,depthWrite:false,
      side:T.FrontSide,polygonOffset:patch,polygonOffsetFactor:-1,polygonOffsetUnits:-1
    });
    const obj=points?new T.Points(g,mat):new T.Mesh(g,mat);
    obj.frustumCulled=false;obj.name=name;obj.renderOrder=order;
    obj.visible=false;scene.add(obj);return obj;
  }
  const floor=new T.BufferGeometry(), puffs=new T.BufferGeometry(), grains=new T.BufferGeometry();
  const bedPos=vertex(floor,'position',bedN*bedVerts,3);
  const bedMark=vertex(floor,'mark',bedN*bedVerts,3);
  const bedAge=vertex(floor,'timing',bedN*bedVerts,3);
  const bedIdx=[];
  for(let k=0;k<bedN;k++)for(let j=0;j<side-1;j++)for(let i=0;i<side-1;i++){
    const a=k*bedVerts+j*side+i;
    bedIdx.push(a,a+side,a+1,a+1,a+side,a+side+1);
  }
  floor.setIndex(bedIdx);
  const mistPos=vertex(puffs,'position',mistN*4,3);
  const mistShape=vertex(puffs,'sizeAlpha',mistN*4,4);
  const corners=vertex(puffs,'corner',mistN*4,2,false);
  const puffIdx=[];
  for(let k=0;k<mistN*4;k+=4){
    corners.setXY(k,-1,-1);corners.setXY(k+1,1,-1);
    corners.setXY(k+2,1,1);corners.setXY(k+3,-1,1);
    puffIdx.push(k,k+1,k+2,k,k+2,k+3);
  }
  puffs.setIndex(puffIdx);
  const grainPos=vertex(grains,'position',grainN,3),grainStyle=vertex(grains,'grain',grainN,3);
  const bed=build('Песок · бороздки на дне',floor,patchVertex,patchFragment,5,false,true);
  const wash=build('Песок · облака взвеси',puffs,cloudVertex,cloudFragment,6);
  const dust=build('Песок · оседающие крупинки',grains,grainVertex,grainFragment,7,true);
  const vp=new T.Vector2(),forward=new T.Vector3();
  dust.onBeforeRender=(renderer,_,camera)=>{
    renderer.getDrawingBufferSize(vp);
    uniforms.scalePx.value=vp.y*.5*camera.projectionMatrix.elements[5];
  };

  // Reuse measurements of the seabed normal for the impulse direction.
  let slopeX=0,slopeZ=0;
  function loose(x,z,y){
    const bedKind=reef.sandAt?.(x,z)??1;
    if(!(bedKind>=.35))return false;
    const h=.30;
    const xp=reef.height(x+h,z)-y,xm=y-reef.height(x-h,z);
    const zp=reef.height(x,z+h)-y,zm=y-reef.height(x,z-h);
    slopeX=(xp+xm)/(2*h);slopeZ=(zp+zm)/(2*h);
    return Math.max(Math.abs(xp),Math.abs(xm),Math.abs(zp),Math.abs(zm))<.31
      &&slopeX*slopeX+slopeZ*slopeZ<.61;
  }
  function canStir(x,y,z,range=1.6){
    if(!Number.isFinite(x+y+z))return false;
    const bottom=reef.height(x,z),clearance=y-bottom;
    return clearance>=-.03&&clearance<=range&&loose(x,z,bottom);
  }

  function mark(x,y,z,s,c,power,rand){
    // Sample the true triangles, including the streamed outer shelf. Collapse
    // opacity at ledges instead of stretching a footprint up a rock.
    // Repeated kicks in one spot refresh the mark rather than stacking
    // dozens of translucent black stamps on the same grains.
    let k=-1;
    for(let i=0;i<beds.length;i++){
      const old=beds[i];
      if(old.life&&(x-old.x)**2+(z-old.z)**2<(.12+.16*power)**2){
        if(old.power>power*1.5&&time-old.start<old.life*.7)return;
        k=i;break;
      }
    }
    const refresh=k>=0;
    if(!refresh){k=bedHead;bedHead=(bedHead+1)%(low?24:bedN);}
    const b=beds[k],w=.27+.46*power,l=.46+.61*power,seed=rand()*3;
    b.x=x;b.z=z;b.power=power;b.life=4.1+6.35*power;b.start=time-(refresh ? .034*b.life : 0);
    const alpha=.13+.21*power;
    for(let j=0,q=k*bedVerts;j<side;j++)for(let i=0;i<side;i++,q++){
      const u=i*2/(side-1)-1,v=j*2/(side-1)-1;
      const dx=c*w*u+s*l*v,dz=-s*w*u+c*l*v;
      const plane=y+slopeX*dx+slopeZ*dz;
      const h=reef.height(x+dx,z+dz);
      const fit=1-ease((Math.abs(h-plane)-.075)/.17);
      bedPos.setXYZ(q,x+dx,plane+(h-plane)*fit+.015,z+dz);
      bedMark.setXYZ(q,u,v,seed);
      bedAge.setXYZ(q,b.start,b.life,alpha*fit);
    }
    bedPos.needsUpdate=bedMark.needsUpdate=bedAge.needsUpdate=true;
  }
  function emit(x,z,heading=0,power=1,options={}){
    if(!(power>0)||!Number.isFinite(x+z+heading+power))return false;
    const y=reef.height(x,z);
    if(!Number.isFinite(y)||!loose(x,z,y))return false;
    const p=clamp(power,.08,1.4),kick=Math.sqrt(p);
    const s=Math.sin(heading),c=Math.cos(heading);
    const rand=randomSource(options?.seed??(Math.random()*4294967296));
    emitted++;awake=true;
    if(p>.72){
      // The fresh jet entrains and dilutes the old, already suspended silt.
      // This also leaves some visibility when two swimmers spam the same spot.
      for(const a of mist)if(a.life&&(a.x-x)**2+(a.z-z)**2<1.16)a.alpha*=.62;
    }
    mark(x,y,z,s,c,p,rand);
    const puffsCount=Math.max(2,Math.round((2+7*p)*(low ? .63 : 1)));
    const grainCount=Math.round((12+115*p)*(low ? .50 : 1));
    for(let i=0;i<puffsCount;i++){
      const a=mist[mistHead];mistHead=(mistHead+1)%(low?64:mistN);
      const angle=TAU*((i+.53*rand())/puffsCount);
      const across=Math.cos(angle),along=Math.sin(angle);
      const dx=c*across+s*along,dz=-s*across+c*along;
      const start=(.035+.19*rand())*kick;
      const lift=rand();
      const baseRoll=i%3===0;
      a.x=x+dx*start;a.z=z+dz*start;
      a.y=y+(slopeX*dx+slopeZ*dz)*start+.035;
      const out=(.22+.47*rand())*kick,back=(.19+.48*rand())*kick;
      a.vx=dx*out-s*back;a.vz=dz*out-c*back;
      a.rise=(baseRoll ? .17+.23*lift : .38+.87*lift)*kick;
      a.radius=(.69+.53*rand())*kick;
      a.life=(2.15+1.76*lift)*(.65+.60*kick);
      a.start=time+rand()*.12;a.phase=rand();
      a.alpha=(.69+.27*rand())*(.21+.79*kick)*(low?1.23:1);
    }
    for(let i=0;i<grainCount;i++){
      const a=sand[sandHead];sandHead=(sandHead+1)%(low?600:grainN);
      const angle=TAU*rand(),dx=Math.cos(angle),dz=Math.sin(angle),offset=.28*kick*rand();
      const out=(.33+2.46*rand())*kick,back=(.33+1.7*rand())*kick;
      a.x=x+dx*offset;a.z=z+dz*offset;
      a.y=y+(slopeX*dx+slopeZ*dz)*offset+.024;
      a.vx=dx*out-s*back;a.vz=dz*out-c*back;
      const size=rand();
      a.fall=.19+.65*size*size;
      a.drag=1.96+rand()*1.26;
      a.vy=(.37+3.33*rand()**1.48)*kick+a.fall;
      a.life=(1.56+2.7*(1-size))*(.58+.46*kick);
      a.start=time+.1*rand();a.width=.0044+.0105*size;
      a.brightness=rand()<.42 ? .065+.28*rand() : .82+1.39*rand();
      a.swirl=rand()*TAU;
      a.ground=y;a.originX=x;a.originZ=z;a.sx=slopeX;a.sz=slopeZ;
    }
    return true;
  }

  // Each update packs a fresh prefix. Keep the persistent bed stamps
  // separate: unlike the particles they are not rewritten every frame.
  function upload(attr,vertices){
    attr.clearUpdateRanges();
    if(vertices<attr.count)attr.addUpdateRange(0,vertices*attr.itemSize);
    attr.needsUpdate=true;
  }
  function update(dt,t,camera){
    if(!awake)return;
    if(Number.isFinite(dt))time+=Math.max(0,dt);
    uniforms.now.value=time;
    let bedCount=0,mCount=0,gCount=0;
    const eye=camera?.position;
    const gaze=eye&&camera.getWorldDirection?.(forward);
    awake=false;
    for(let i=0;i<beds.length;i++){
      const a=beds[i];if(!a.life)continue;
      if(time>=a.start+a.life){a.life=0;continue;}
      bedCount=i+1;awake=true;
    }
    bed.visible=bedCount>0;
    if(bedCount)floor.setDrawRange(0,bedCount*(side-1)**2*6);
    for(const a of mist){
      if(!a.life)continue;
      const age=time-a.start;
      if(age>=a.life){a.life=0;continue;}
      awake=true;if(age<0)continue;
      const f=age/a.life,advance=1-Math.exp(-1.57*age);
      const spin=TAU*a.phase+age*1.53;
      const x=a.x+a.vx*advance+age*(.075+.045*Math.cos(spin));
      const z=a.z+a.vz*advance+age*(.038+.049*Math.sin(spin));
      const y=a.y+a.rise*(1-Math.exp(-2.71*age))*(1-.72*f*f);
      if(eye&&(x-eye.x)**2+(z-eye.z)**2+(y-eye.y)**2>32*32)continue;
      const r=a.radius*(.22+.63*advance+.46*f);
      const alpha=a.alpha*ease(age/.19)*(1-ease((f-.08)/.92));
      if(alpha<.006)continue;
      if(gaze&&gaze.x*(x-eye.x)+gaze.y*(y-eye.y)+gaze.z*(z-eye.z)<.13)continue;
      for(let v=0;v<4;v++){
        const q=mCount*4+v;
        mistPos.setXYZ(q,x,y,z);mistShape.setXYZW(q,r,f,alpha,a.phase);
      }
      mCount++;
    }
    for(const a of sand){
      if(!a.life)continue;
      const age=time-a.start;
      if(age>=a.life){a.life=0;continue;}
      awake=true;if(age<0)continue;
      // Analytic drag and terminal settling speed, stable through dropped frames.
      const advance=(1-Math.exp(-a.drag*age))/a.drag;
      const spin=a.swirl+age*2.71;
      const x=a.x+a.vx*advance+age*(.044+.027*Math.sin(spin));
      const z=a.z+a.vz*advance+age*(.032+.034*Math.cos(spin));
      const y=a.y+a.vy*advance-a.fall*age;
      const clearance=y-a.ground-a.sx*(x-a.originX)-a.sz*(z-a.originZ);
      if(clearance<-.015&&age>.15){a.life=0;continue;}
      if(eye&&(x-eye.x)**2+(z-eye.z)**2+(y-eye.y)**2>16*16)continue;
      const fade=ease(age/.063)*ease((a.life-age)/.58)*ease((clearance+.013)/.085);
      grainPos.setXYZ(gCount,x,y,z);grainStyle.setXYZ(gCount++,a.width,.9*fade,a.brightness);
    }
    wash.visible=mCount>0;dust.visible=gCount>0;
    if(mCount){puffs.setDrawRange(0,mCount*6);upload(mistPos,mCount*4);upload(mistShape,mCount*4);}
    if(gCount){grains.setDrawRange(0,gCount);upload(grainPos,gCount);upload(grainStyle,gCount);}
  }
  function setLowQuality(value){
    low=!!value;
    if(low){bedHead%=24;mistHead%=64;sandHead%=600;}
  }
  function clear(){
    for(const pool of [mist,sand,beds])for(const a of pool)a.life=0;
    bedAge.array.fill(0);bedAge.needsUpdate=true;
    bed.visible=wash.visible=dust.visible=false;
    bedHead=mistHead=sandHead=emitted=time=uniforms.now.value=0;awake=false;
  }
  function inspect(){
    const count=pool=>pool.reduce((n,a)=>n+(a.life>0),0);
    const patches=count(beds),clouds=count(mist),grains=count(sand);
    return {active:patches+clouds+grains,patches,clouds,grains,emitted,low};
  }
  return {canStir,emit,update,setLowQuality,clear,inspect};
}
