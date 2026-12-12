// Тихий риф • wind chop, the air–sea boundary and suspended-light scattering.
// All lengths are in metres. The simulation and renderer share one wave table.
const swell=[
 [ .067, .64, 1.04,2.81, .74],
 [ .046,-1.61,.49,3.78,2.62],
 [ .031, 1.92,1.80,5.02,4.34],
 [ .014,-2.81,3.57,6.49,5.65],
 [ .009, 4.09,5.30,8.16,1.32]
];
export function seaLevel(x,z,t=0){
 let s=0;
 for(let i=0;i<swell.length;i++){const a=swell[i];s+=a[0]*Math.sin(x*a[1]+z*a[2]-t*a[3]+a[4]);}
 return s;
}
const swellField=`
vec3 chop(vec2 p,float time){
 vec3 h=vec3(0.);
 ${swell.map(([a,x,z,w,p])=>`
 {const vec2 k=vec2(${x.toFixed(4)},${z.toFixed(4)});
 float q=dot(k,p)-${w.toFixed(4)}*time+${p.toFixed(4)};
 h+=${a.toFixed(4)}*vec3(sin(q),k*cos(q));}`).join('')}
 return h;
}
`;
// A periodic surface irradiance atlas. Different wave groups have distinct
// widths and aspect ratios. Blue-green scattering preferentially discloses
// the narrowing caustic bundles, not a projected screen-aligned texture.
function shafts(T) {
  const n=256,m=n-1,field=new Float32Array(n*n);
  let seed=23422835;
  function rnd(){return (seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296;}
  function slit(x,z,theta,w,h,g){
    const c=Math.cos(theta),s=Math.sin(theta),r=Math.ceil(2.65*Math.max(w,h));
    for(let j=-r;j<=r;j++) for(let i=-r;i<=r;i++){
      const u=(i*c-j*s)/w,v=(i*s+j*c)/h,b=u*u+v*v;
      if(b<6.25)field[((x+i)&m)+n*((z+j)&m)]+=g*Math.exp(-.63*b);
    }
  }
  for(let k=0;k<44;k++){
    const x=Math.floor(rnd()*n),z=Math.floor(rnd()*n),a=(rnd()-.5)*2.8,w=3.2+7*rnd(),h=12+21*rnd();
    slit(x,z,a,w,h,.25+.4*rnd());
    slit(x+3,z+3,a,1.8+1.6*rnd(),h,.26+.24*rnd());
    slit(x-8,z-6,a-.14,1.8,h*.8,.14+.28*rnd());
  }
  const data=new Uint8Array(n*n);
  for(let i=0;i<data.length;i++)data[i]=Math.floor(255*(1.-Math.exp(-field[i]*.85)));
  const tex=new T.DataTexture(data,n,n,T.RedFormat,T.UnsignedByteType);
  tex.wrapS=tex.wrapT=T.RepeatWrapping;
  tex.generateMipmaps=true;tex.minFilter=T.LinearMipmapLinearFilter;tex.magFilter=T.LinearFilter;tex.needsUpdate=true;
  return tex;
}
// Polar light-prefix table. Projecting a light shaft onto the sea plane
// collapses it to its generating patch; for each projected ray we integrate
// the patches only up to the nearest opaque surface. This resolves pencil-
// fine rays without 50+ shader texture taps or an expensive depth prepass.
function lightPatches(T){
 const W=1024,H=64,step=.5;
 const data=new Uint8Array(W*H),energy=new Float32Array(W*H);
 const table=new T.DataTexture(data,W,H,T.RedFormat,T.UnsignedByteType);
 table.wrapS=T.RepeatWrapping;table.wrapT=T.ClampToEdgeWrapping;
 table.minFilter=table.magFilter=T.LinearFilter;
 const tau=2*Math.PI,scale=W/tau,period=42,pools=[];
 let seed=594812;
 function r(){return (seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296;}
 for(let i=0;i<62;i++){
   const x=r()*period,z=r()*period,ang=r()*tau,ux=Math.cos(ang),uz=Math.sin(ang),amp=.61+.57*r(),phase=r()*tau;
   pools.push([x,z,.47+r()*.27,.24*amp,phase]);
   for(let k=0;k<5;k++){
    const offset=1.55*(r()-.5);
    pools.push([x+ux*offset,z+uz*offset,.046+r()*.155,amp*(.13+.28*r()),phase+k*1.34]);
   }
 }
 let prevX=1e4,prevZ=1e4,prevT=-1;
 function update(x,z,t){
   if((x-prevX)**2+(z-prevZ)**2<.00005&&Math.abs(t-prevT)<.032)return;
   prevX=x;prevZ=z;prevT=t;energy.fill(0);
   const sx=x+t*.079,sz=z-t*.054;
   const x0=Math.floor(sx/period)*period-sx,z0=Math.floor(sz/period)*period-sz;
   for(let i=0;i<pools.length;i++){
     const a=pools[i],phase=a[4],w=a[2];
     const x=x0+a[0]+.139*Math.sin(.42*t+phase),z=z0+a[1]+.19*Math.sin(.51*t+phase+.8);
     const amp=a[3]*(.78+.22*Math.sin(t*1.46+phase));
     for(let iz=-1;iz<=1;iz++)for(let ix=-1;ix<=1;ix++){
      const X=x+ix*period,Z=z+iz*period,h=X*X+Z*Z;
      if(h>31*31||h<.25)continue;
      const d=Math.sqrt(h),peak=scale*Math.atan2(Z,X),spread=Math.max(.83,w*scale/d);
      const light=amp*Math.min(1,(d-.5)*.33)*Math.exp(-.061*d)*Math.min(1,(31.-d)*.25);
      const row=d/step,base=Math.floor(row),l=row-base;
      const end=Math.ceil(peak+2.42*spread),inv=1./spread;
      for(let j=Math.floor(peak-2.42*spread);j<=end;j++){
        const q=(j-peak)*inv,f=light*Math.exp(-.83*q*q),idx=(j&(W-1))+base*W;
        energy[idx]+=f*(1-l);energy[idx+W]+=f*l;
      }
     }
   }
   for(let i=W;i<energy.length;i++)energy[i]+=energy[i-W];
   for(let i=0;i<energy.length;i++)data[i]=Math.min(255,energy[i]*183);
   table.needsUpdate=true;
 }
 return {table,update};
}
const column=`
uniform float uTime, uWaterDepth;
uniform sampler2D waves, strata, uBraid, uStreak;
uniform bool uLow;
uniform vec3 toSun;
const mat2 R=mat2(.80,.60,-.60,.80);
vec3 airSun(){
 vec2 v=toSun.xz*1.333;
 return vec3(v.x,sqrt(max(1.-dot(v,v),.001)),v.y);
}
vec3 medium(vec3 col,vec3 dir,float dist){
  // Exclude the part of the camera ray in air, especially during a leap.
  float enter=clamp(-uWaterDepth/max(.0001,-dir.y),0.,dist);
  float d=dist-enter;
  if(d<.0001)return col;
  vec3 eye=cameraPosition+dir*enter;
  float depth=exp(-max(0.,-eye.y)*.061);
  float up=clamp(.24+.82*dir.y,.0,1.);
  float sun=max(0.,dot(dir,toSun)), s2=sun*sun;
  vec3 nearSea=mix(vec3(.001,.008,.038),vec3(.002,.103,.188),depth);
  vec3 brightSea=mix(vec3(.003,.087,.208),vec3(.026,.49,.71),depth);
  vec3 haze=mix(nearSea,brightSea,up)+vec3(.037,.165,.179)*s2;
  haze*=.71+.39*depth;
  vec3 trans=exp(-vec3(.098,.056,.049)*d);
  vec3 result=col*trans+haze*(1.-trans);

  // Project the underwater viewing segment onto the plane orthogonal
  // to the refracted sun; each focus bundle follows that slant in 3D.
  vec2 slope=toSun.xz/toSun.y;
  vec2 src=(eye.xz-slope*eye.y)/26.+uTime*vec2(.0038,-.0021);
  vec2 axis=(dir.xz-slope*dir.y)/26.;
  float farD=min(d,24.);
  // Stretch slightly towards the eye, where the radiance matters most.
  float span=farD*length(axis);
  float n=uLow?2.:5.;
  float mip=max(.0,log2(max(.01,span*72./n)));
  float beam=0.;
  for(int i=0;i<5;i++){
    if(uLow&&i==2)break;
    float v=(float(i)+.49)/n;
    float s=v*(.66+.34*v);
    vec2 pos=src+axis*(s*farD);
    float focused=textureLod(uBraid,pos,mip+.62*v).r;
    beam+=focused*(1.29-.58*v);
  }
  beam/=n;
  float scatter=(1.-exp(-farD*.13))*exp(-max(.0,-eye.y-dir.y*farD*.46)*.062);
  
  vec2 projected=dir.xz-slope*dir.y;
  float angular=atan(projected.y,projected.x+.00001)*.15915494309;
  float radial=length(projected)*d;
  float shaft=texture2D(uStreak,vec2(angular+.00048828125,radial*.03125+.0078125)).r;
  float light=max(-.14,beam-.25)*scatter*(.28+.3*s2+.33*up);
  light+=shaft*scatter*(.218+.523*s2+.426*up);
  light*=mix(.074,1.,smoothstep(-.18,.86,uWaterDepth));
  return max(vec3(.0),result+vec3(.432,.94,1.)*light);
}
`;
const atmosphere=`
vec3 skyColor(vec3 D,bool detail){
  vec3 lightDir=airSun();
  float m=max(0.,dot(D,lightDir));
  float y=max(.0,D.y);
  vec3 sky=mix(vec3(.028,.192,.586),vec3(.76,.995,1.21),exp(-y*6.2));
  if(detail){
    vec2 uv=D.xz*.17/(y+.085)+vec2(1.,.41)*uTime*.002;
    vec4 vapour=texture2D(strata,uv);
    float n=.79*vapour.r+.21*texture2D(strata,uv*2.19+.13*vapour.g).r;
    float clouds=smoothstep(.51,.77,n)*smoothstep(.0,.16,y);
    vec3 cloud=mix(vec3(.69,.85,1.),vec3(2.25,2.41,2.60),smoothstep(.46,.82,n)+.17*m);
    sky=mix(sky,cloud,clouds);
  }
  sky+=vec3(1.,.798,.533)*(.25*pow(m,7.)+1.81*pow(m,92.)+23.*pow(m,1430.)+76.*smoothstep(.99974,.99996,m));
  return sky;
}
`;
const finish=`
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
const dome=column+atmosphere+`
varying vec3 dir;
void main(){
 vec3 D=normalize(dir), light=airSun();
 if(uWaterDepth<0.){
   vec3 sky=skyColor(D,!uLow);
   vec3 horizon=mix(vec3(.008,.167,.224),vec3(.11,.39,.52),smoothstep(-.23,.0,D.y));
   horizon+=vec3(2.,1.5,.71)*pow(max(.0,dot(D.xz,normalize(light.xz))),89.)*smoothstep(-.12,0.,D.y);
   gl_FragColor=vec4(mix(horizon,sky,smoothstep(-.005,.0005,D.y)),1.);
 } else {
   float range=min(111.,uWaterDepth/max(.000001,D.y));
   vec3 lightTop=mix(vec3(.001,.061,.109),vec3(.049,.51,.63),smoothstep(-.14,.32,D.y));
   gl_FragColor=vec4(medium(lightTop,D,range),1.);
 }
`+finish;
const sheetVertex=`
uniform float uTime;
varying vec3 vSeaPosition;
varying vec2 vSeaSlope;
`+swellField+`
void main(){
 vec2 st=position.xz+cameraPosition.xz;
 vec3 wave=chop(st,uTime);
 vSeaPosition=vec3(st.x,wave.x,st.y);
 vSeaSlope=wave.yz;
 gl_Position=projectionMatrix*viewMatrix*vec4(vSeaPosition,1.);
}
`;
const sheetFragment=column+atmosphere+`
varying vec3 vSeaPosition;
varying vec2 vSeaSlope;
void main(){
  vec3 delta=vSeaPosition-cameraPosition;
  float d=length(delta);
  vec3 D=delta/max(d,.0001);
  vec2 st=vSeaPosition.xz;
  vec2 drift=uTime*vec2(.0095,-.0051);
  vec4 swell=texture2D(waves,.046*st+drift);
  vec2 n0=swell.xy-.5;
  vec2 n1=texture2D(waves,R*st*.088-drift*.76+.044*n0).xy-.5;
  vec2 n2=texture2D(waves,st*.258+drift*.63-.09*n1).xy-.5;
  vec2 slope=.48*n0+.34*R*n1+.238*n2;
  if(!uLow) slope+=.113*(texture2D(waves,vec2(.89,1.31)*st+drift*1.62+.081*n2).xy-.5);
  bool seenAbove=gl_FrontFacing;
  if((uWaterDepth>.08&&seenAbove)||(uWaterDepth<-.08&&!seenAbove))discard;
  slope*=seenAbove?.66:.95;
  slope-=vSeaSlope;
  vec3 N=normalize(vec3(slope.x,1.,slope.y));
  if(seenAbove){
    // Dielectric interface. The transmitted colour comes directly from the
    // submerged scene in the framebuffer, so a breaching fish stays visible.
    float cosView=clamp(dot(-D,N),.001,1.);
    vec3 r=reflect(D,N);
    vec3 air=airSun();
    float F=.02037+.97963*pow(1.-cosView,5.);
    F=mix(F,.99,smoothstep(52.,220.,d));
    vec3 refl=skyColor(r,false)*vec3(.45,.70,.87);
    // Refraction shortens sightlines across a grazing water surface.
    float grazing=1.-smoothstep(.007,.23,-D.y);
    F=mix(F,1.,grazing*.69);
    vec3 body=mix(vec3(.004,.159,.223),vec3(.021,.457,.44),.19+.69*swell.a);
    float gleam=clamp(dot(r,air),0.,1.);
    float spec=pow(gleam,340.)*3.9+pow(gleam,1420.)*42.;
    float turb=.26+.65*smoothstep(1.,17.,d);
    float a=turb+(1.-turb)*F;
    vec3 sea=(refl*F+body*(1.-F)*turb)/a+vec3(1.,.80,.49)*spec;
    sea=mix(sea,vec3(.12,.42,.58),smoothstep(28.,121.,d)*.94);
    gl_FragColor=vec4(sea,clamp(a+spec,.0,1.));
  }else{
    float u=clamp(dot(N,D),.001,1.);
    float k=1.-1.776889*(1.-u*u);
    vec3 skyRay=normalize(1.333*D+(sqrt(max(.001,k))-1.333*u)*N);
    vec3 sky=skyColor(skyRay,!uLow)*vec3(.80,1.04,1.18);
    vec3 reflected=reflect(D,N);
    float sheen=smoothstep(-.87,.085,reflected.y);
    float glitter=pow(max(.0,dot(reflected,toSun)),17.);
    vec3 sea=mix(vec3(.001,.013,.042),vec3(.032,.61,.78),sheen*sheen);
    sea+=vec3(.12,.78,.81)*glitter+vec3(.048,.23,.31)*pow(1.-u,3.);
    sea+=vec3(.056,.31,.37)*swell.b*smoothstep(-1.,-.03,reflected.y);
    sea+=vec3(.27,.59,.6)*pow(smoothstep(-.24,.2,reflected.y),3.)*smoothstep(.023,.15,length(n2));
    float trans=smoothstep(-.067,.063,k)*(.98-.58*pow(1.-sqrt(max(.0,k)),5.));
    gl_FragColor=vec4(medium(mix(sea,sky,trans),D,d),.985-.21*trans);
  }
`+finish;
// A continuously curved camera-centred grid: sub-decimetre ripple detail
// near the eye and enough reach to meet the haze beyond the open-world edge.
function sheetGrid(T,n){
 const p=[],idx=[],r=n/2;
 function u(i){const s=i/r;return s*(7.2+31*s*s+213*s**8);}
 for(let j=0;j<=n;j++)for(let i=0;i<=n;i++){
   p.push(u(i-r),0,u(j-r));
   if(j&&i){const a=i+j*(n+1);idx.push(a-n-2,a-1,a-n-1,a-n-1,a-1,a);}
 }
 const geo=new T.BufferGeometry();
 geo.setAttribute('position',new T.Float32BufferAttribute(p,3));geo.setIndex(idx);return geo;
}
export function installOptics(T,scene,reef){
 if(reef.surface===seaLevel)return reef;
 const sky=scene.getObjectByName('Риф · окно Снеллиуса');
 if(!sky?.material?.uniforms)throw new Error('No ocean sky for optics');
 const uniforms=sky.material.uniforms;
 const patches=lightPatches(T);
 uniforms.uStreak={value:patches.table};
 uniforms.uBraid={value:shafts(T)};
 uniforms.uWaterDepth={value:1.};
 const seen=new Set();
 scene.traverse(o=>{
  const m=o.material;
  if(!m||seen.has(m))return;
  seen.add(m);
  if(o===sky){m.fragmentShader=dome;m.needsUpdate=true;return;}
  if(!m.fragmentShader?.includes('vec3 medium('))return;
  const start=m.fragmentShader.indexOf('uniform sampler2D shadowAtlas;');
  if(start<0)return;
  m.uniforms.uStreak=uniforms.uStreak;m.uniforms.uBraid=uniforms.uBraid;m.uniforms.uWaterDepth=uniforms.uWaterDepth;
  m.fragmentShader=column+m.fragmentShader.slice(start)
    .replace('float direct=(.80+1.87*ripple)*facing;',`
    float direct=(.75+2.33*ripple)*facing;
    float beam=texture2D(uBraid,(P.xz-P.y*toSun.xz/toSun.y)/26.+vec2(.0038,-.0021)*uTime).r;
    direct*=.77+.88*beam;`);
  m.needsUpdate=true;
 });
 const hi=sheetGrid(T,128),lo=sheetGrid(T,80);
 const sheet=new T.Mesh(hi,new T.ShaderMaterial({uniforms,transparent:true,side:T.DoubleSide,depthWrite:true,
  vertexShader:sheetVertex,fragmentShader:sheetFragment}));
 sheet.frustumCulled=false;sheet.renderOrder=3;sheet.name='Солнечная зыбь';
 sheet.material.forceSinglePass=true;
 scene.add(sheet);
 const tick=reef.update;
 const dust=scene.getObjectByName('Риф · живой планктон');
 const fog=scene.fog;
 reef.surface=reef.seaLevel=seaLevel;
 reef.update=function(dt,t,camera){
  tick.call(this,dt,t,camera);
  if(!camera)return;
  const e=camera.position,depth=seaLevel(e.x,e.z,t)-e.y;
  const s=uniforms.toSun.value;
  patches.update(e.x-e.y*s.x/s.y,e.z-e.y*s.z/s.y,t);
  uniforms.uWaterDepth.value=depth;
  sheet.geometry=uniforms.uLow.value?lo:hi;
  if(fog)fog.density=.004+.046*Math.min(1,Math.max(0,depth+.1)*2.25);
  if(dust)dust.visible=depth>-.09;
 };
 return reef;
}
