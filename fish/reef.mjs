// Thalassa • a shared, deterministic lagoon. All quantities are metres and seconds.
// Repeatable wave, limestone and corallite micro-structure bake alongside two local scan maps.
const tau = 2*Math.PI, sin = Math.sin, cos = Math.cos;
const clamp = (x,l=0,h=1)=>Math.max(l, Math.min(h, x));
const mix = (a,b,t)=>a+(b-a)*t;
function smooth(l,h,x){const t=clamp((x-l)/(h-l));return t*t*(3-2*t)}
function rng(s){return (l=0,h=1)=>mix(l,h,(s=(Math.imul(s,1664525)+1013904223)>>>0)/4294967296)}
const rgb = c=>[c>>16&255,c>>8&255,c&255].map(v=>(v/255)**2.2);
const tint = (a,b,t)=>[mix(a[0],b[0],t),mix(a[1],b[1],t),mix(a[2],b[2],t)];
const ivory = rgb(0xffedca);
function tex(T,bytes,n,repeat=true){
  const map=new T.DataTexture(bytes,n,n,T.RGBAFormat);
  map.wrapS=map.wrapT=repeat?T.RepeatWrapping:T.ClampToEdgeWrapping;
  map.minFilter=T.LinearMipmapLinearFilter; map.magFilter=T.LinearFilter;
  map.generateMipmaps=true; map.needsUpdate=true;
  return map;
}
import {makeRefuges} from "./refuges.mjs?v=11";
import {makeKelpBrush} from "./kelp.mjs?v=10";
import {makeBeachSand} from "./beach.mjs?v=24";

// Periodic value noise, with independent scales for the long ridges and fine mineral grain.
function noise(n,L,rand){
  const g=Float32Array.from({length:L*L},()=>rand(-1,1)), img=new Float32Array(n*n);
  for(let j=0;j<n;j++){
    const z=j*L/n,iz=z|0,tz=smooth(0,1,z-iz),r=iz*L,s=(iz+1)%L*L;
    for(let i=0;i<n;i++){
      const x=i*L/n,a=x|0,b=(a+1)%L,tx=smooth(0,1,x-a);
      img[i+j*n]=mix(mix(g[r+a],g[r+b],tx),mix(g[s+a],g[s+b],tx),tz);
    }
  }
  return img;
}
// Seamless Rock Face 04, Dimitrios Savva • Poly Haven (CC0).
// https://polyhaven.com/a/rock_face_04 • https://polyhaven.com/license
// Local 1K WebP diffuse + OpenGL tangent normal, no external requests. Samples
// stay in data space: the mineral shader below fits rock colours to luminance.
// Coast Sand 03, Rob Tuytel • Poly Haven (CC0).
// https://polyhaven.com/a/coast_sand_03 • https://polyhaven.com/license
function detailMaps(T){
  const basis={uFace:{value:tex(T,new Uint8Array([89,73,59,255]),1)},
    uRelief:{value:tex(T,new Uint8Array([128,128,255,255]),1)},
    uSand:{value:tex(T,new Uint8Array([126,118,100,255]),1)},
    uSandRelief:{value:tex(T,new Uint8Array([128,128,255,255]),1)}};
  if(typeof document!=='undefined'&&T.TextureLoader){
    const loader=new T.TextureLoader();
    for(const [uniform,name] of [[basis.uFace,'reef-face.webp'],[basis.uRelief,'reef-relief.webp'],
      [basis.uSand,'sand-face.webp'],[basis.uSandRelief,'sand-relief.webp']]){
      loader.load(new URL(name,import.meta.url).href,texture=>{
        texture.wrapS=texture.wrapT=T.RepeatWrapping;
        texture.minFilter=T.LinearMipmapLinearFilter;
        texture.magFilter=T.LinearFilter;
        texture.generateMipmaps=true;texture.anisotropy=4;
        texture.needsUpdate=true;
        uniform.value.dispose(); uniform.value=texture;
      },undefined,()=>{}); // A neutral profile keeps the reef visible offline.
    }
  }
  // Pre-filtered corallites and calcium accretion. Tiled splats are prepared
  // once (not a Voronoi/distance loop in a fragment shader).
  const n=512,m=n-1,R=rng(19896838),pixels=new Uint8Array(n*n*4);
  for(let p=0;p<n*n;p++){
    pixels[p*4]=105+R(0,46);pixels[p*4+1]=R(98,163);
    pixels[p*4+2]=R(40,217);pixels[p*4+3]=116;
  }
  for(let s=0;s<5480;s++){
    const x=R(0,n),y=R(0,n),a=R(0,tau),ca=cos(a),sa=sin(a);
    const polyp=s<4240,r=polyp?R(2.25,5.75):R(2.1,9.5),extent=Math.ceil(r+1);
    const e=R(1,1.68),value=R(.63,1),f=polyp?0:1;
    for(let j=-extent;j<=extent;j++)for(let i=-extent;i<=extent;i++){
      const px=i+.5-x%1,py=j+.5-y%1,u=(px*ca+py*sa)/r,v=(py*ca-px*sa)*e/r;
      let d2=u*u+v*v;if(d2>1)continue;
      const p=4*(((Math.floor(x)+i)&m)+n*((Math.floor(y)+j)&m));
      const d=Math.sqrt(d2),fade=1-smooth(.63,1,d);
      const valve=.39*smooth(.15,.45,d)-.31*smooth(.46,.63,d)-.46*(1-smooth(.0,.24,d));
      const fleck=polyp?.72+.28*cos(6*Math.atan2(v,u)+a):.9+.08*cos(37*d+a);
      pixels[p+f]=clamp(mix(pixels[p+f]/255,.5+valve*fleck,value*fade))*255;
      if(!polyp)pixels[p+3]=clamp(mix(pixels[p+3]/255,.29+.62*value,fade))*255;
    }
  }
  // Radial septa and a recessed centre, slightly irregularly spaced. Bake
  // them into the existing red channel, leaving the limestone mask intact.
  const radial=Float32Array.from({length:64},(_,i)=>cos(i*tau/64));
  for(let j=0;j<32;j++)for(let i=0;i<32;i++){
    const x=16*i+R(-4,4)+(j&1)*8,y=16*j+R(-4,4),r=R(4.5,8.6);
    const angle=R(0,tau),a=cos(angle)/r,b=sin(angle)/r,e=R(.91,1.27);
    const ribs=R(8,16)|0;
    for(let k=-10;k<=10;k++)for(let l=-10;l<=10;l++){
      const u=l*a+k*b,v=(k*a-l*b)*e,d=u*u+v*v;
      if(d>1)continue;
      const at=4*((((x|0)+l)&m)+n*(((y|0)+k)&m));
      const ridge=radial[(Math.atan2(v,u)*ribs*64/tau+angle*9)&63];
      const cup=.238+.41*smooth(.014,.35,d)+.16*ridge*smooth(.03,.22,d);
      pixels[at]=mix(cup*255,pixels[at],smooth(.48,1,d));
    }
  }
  const live=tex(T,pixels,n);live.anisotropy=2;
  basis.uLiving={value:live};
  basis.uTide={value:tideMap(T)};
  return basis;
}

// One extra mipmapped RGBA tile (1.33 MiB including mips) covers fine quartz,
// shell chips with a lit lip, long wood fibres and porous growth bands. All
// local, independent of the world seed; no texture updates on moving frames.
function tideMap(T){
  const n=512,m=n-1,r=rng(0x27ec5a),p=new Uint8Array(n*n*4);
  const a=noise(n,9,r),b=noise(n,30,r),c=noise(n,104,r);
  const grain=Float32Array.from({length:n},()=>r(-1,1));
  for(let y=0,k=0;y<n;y++)for(let x=0;x<n;x++,k++){
    const f=y+4.3*a[k]+1.64*b[k]+.49*c[k],j=Math.floor(f);
    const line=mix(grain[j&m],grain[(j+1)&m],f-j);
    const fine=r(-1,1);
    p[4*k]=clamp(.5+.27*fine+.20*c[k]+.07*b[k])*255;
    p[4*k+1]=128;
    p[4*k+2]=clamp(.50+.23*line+.13*sin(f*tau/13)+.14*b[k]+.04*fine)*255;
    p[4*k+3]=clamp(.51+.35*a[k]+.16*b[k]+.10*c[k])*255;
  }
  // Tilted, broken shell fragments, flecks of dark basalt and tiny stones.
  for(let i=0;i<1350;i++){
    const x=r(0,n)|0,y=r(0,n)|0,angle=r(0,tau),radius=1.16+6.4*r()**4;
    const a=cos(angle)/radius,b=sin(angle)/radius,ratio=r(1.08,2.63);
    const shell=r()<.65,level=shell?r(.70,.94):r(.11,.36),limit=Math.ceil(radius+2);
    for(let j=-limit;j<=limit;j++)for(let k=-limit;k<=limit;k++){
      const u=k*a+j*b,v=(j*a-k*b)*ratio,d=u*u+v*v+.13*sin(5*u+4*v);
      if(d>1.47)continue;
      const at=4*(((x+k)&m)+n*((y+j)&m));
      const lip=1-smooth(.62,1,d);
      const high=level+.15*(j-k)/radius+(shell?.084*cos(14*u+v*3):0);
      p[at+1]=mix(p[at+1],255*clamp(mix(.30,high,lip)),1-smooth(.96,1.47,d));
    }
  }
  const map=tex(T,p,n);map.anisotropy=2;return map;
}

function textures(T){
  const n=256,rand=rng(760002),lim=n*n, wave=new Uint8Array(lim*4),stone=new Uint8Array(lim*4);
  const [n4,n8,n16,n32,n64,n128]=[4,8,16,32,64,128].map(k=>noise(n,k,rand)),m=n-1;
  const rays=new Float32Array(lim);
  for(let p=0;p<lim;p++){

    const f=n4[p]*.6+n8[p]*.4+n16[p]*.3+n32[p]*.22+n64[p]*.15+n128[p]*.08;
    stone[4*p]=clamp(.5+.51*f)*255;
    stone[4*p+1]=clamp(.5+.38*n32[p]+.25*n64[p]+.19*n128[p])*255;
    stone[4*p+2]=rand(0,256);
    stone[4*p+3]=clamp(.5+.37*n8[p]+.32*n16[p])*255;

  }
  // Parallel rays are refracted on a periodic wave train. Splat their hits to
  // a second grid: folds of the projection become moving caustic cusps.
  const swells=[[3,1,1.1,.1],[2,-4,.66,3.4],[1,7,.5,1.5],[5,3,.7,2.5],
    [-3,8,.37,.8],[8,-3,.32,3.1],[-6,-9,.28,1.4],[9,6,.32,6.],
    [11,-2,.19,.2],[5,13,.21,.5],[-12,-9,.14,2.4],[14,-7,.15,5.3],
    [15,6,.11,1.3],[-9,15,.12,5.6]];
  const sine=Float32Array.from({length:n*2},(_,i)=>sin(tau*i/n));
  const slopesX=new Float32Array(lim), slopesZ=new Float32Array(lim);
  for(const [kx,kz,a,phase] of swells){
    for(let j=0;j<n;j++){
      const k=j*kz+Math.round(phase*n/tau);
      for(let i=0;i<n;i++){
        const l=sine[(i*kx+k)&m]*a, p=i+j*n;
        slopesX[p]+=l*kx;slopesZ[p]+=l*kz;
      }
    }
  }
  const idx=(x,z)=>(x&m)+n*(z&m);
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){
    const p=i+j*n;
    const sx=slopesX[p],sz=slopesZ[p];
    wave[p*4]=255*clamp(.5+.037*sx);
    wave[p*4+1]=255*clamp(.5+.037*sz);
    wave[p*4+3]=stone[p*4];
    const x=i+.78*sx+n,z=j+.78*sz+n,a=x|0,b=z|0,dx=x-a,dz=z-b;
    rays[idx(a,b)]+=(1-dx)*(1-dz); rays[idx(a+1,b)]+=dx*(1-dz);
    rays[idx(a,b+1)]+=(1-dx)*dz; rays[idx(a+1,b+1)]+=dx*dz;
  }
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){
    const p=i+j*n;
    const r=(rays[p]*4+rays[idx(i+1,j)]+rays[idx(i-1,j)]+rays[idx(i,j-1)]+rays[idx(i,j+1)])/8;
    wave[p*4+2]=clamp((r-.35)*.22)*255;
  }
  return {wave:tex(T,wave,n),stone:tex(T,stone,n)};
}
const waterGLSL=`
uniform float uTime,uVision;
uniform sampler2D waves, strata;
uniform bool uLow;
uniform vec3 toSun;
const mat2 R = mat2(.80,.60,-.60,.80);
vec3 medium(vec3 col, vec3 ray, float d) {
  float depth = clamp(1.+cameraPosition.y*.045,.14,1.);
  float up = clamp(.25+ray.y*.80,0.,1.);
  float day = max(0.,dot(toSun,ray));
  vec3 nearSea=mix(vec3(.002,.020,.083),vec3(.003,.115,.214),depth);
  vec3 brightSea=mix(vec3(.003,.128,.29),vec3(.019,.46,.62),depth);
  vec3 haze=mix(nearSea,brightSea,up)+vec3(.035,.165,.18)*day*day;
  haze *= .66+.42*depth;
  vec3 T=exp(-vec3(.094,.057,.052)*d*(1.-.60*uVision));
  vec3 outCol = col*T+haze*(1.-T);
  // Project paths into the slanting sunlight plane. These low-frequency
  // shafts are fixed in the water column, not on the camera or the screen.
  vec2 cam=cameraPosition.xz-cameraPosition.y*(toSun.xz/toSun.y);
  vec2 line=ray.xz-ray.y*(toSun.xz/toSun.y);
  float farEnd=min(24.,d);
  vec2 at=cam*.048+vec2(.005,-.003)*uTime;
  vec2 stepUV=line*(farEnd*.0096);
  float weight=0.;
  if(uLow) weight=5.*smoothstep(.28,.88,texture2D(waves,at+2.45*stepUV).a);
  else for(int i=0;i<5;i++){
    vec2 pt=at+(float(i)+.45)*stepUV;
    float pool=texture2D(waves,pt).a;
    weight+=smoothstep(.37,.78,pool);
  }
  float lit=(weight-.95)*(.022+.029*day*day)*depth*(1.-exp(-.09*farEnd));
  return max(vec3(0.),outCol+vec3(.45,1.,.88)*lit);
}
`;
const waterVertex=`
varying vec3 dir;
void main(){
  vec2 f=vec2(projectionMatrix[0][0],projectionMatrix[1][1]);
  dir=vec3(position.xy/f,-1.)*mat3(viewMatrix);
  gl_Position=vec4(position.xy,1.,1.);
}
`;
const waterFragment=waterGLSL+`
varying vec3 dir;
void main(){
  vec3 D=normalize(dir);
  float dist=clamp(-cameraPosition.y,.16,30.)/max(.001,D.y);
  vec3 L=vec3(.007,.22,.29);
  if (dist<148.) {
    vec2 st=cameraPosition.xz+D.xz*dist;
    vec2 drift=vec2(.0095,-.0051)*uTime;
    vec4 swell=texture2D(waves,.046*st+drift);
    vec2 n0=swell.xy-.5;
    vec2 n1=texture2D(waves,R*st*.088-drift*.76+.048*n0).xy-.5;
    vec2 n2=texture2D(waves,st*.258+drift*.63-.09*n1).xy-.5;
    vec2 slope=.82*n0+.59*R*n1+.33*n2;
    if(!uLow){
      vec2 micro=texture2D(waves,vec2(.86,1.47)*st+drift*1.36+.12*n2).xy-.5;
      slope+=micro*.116;
    }
    vec3 N=normalize(vec3(slope.x,1.,slope.y));
    float u=max(.005,dot(N,D));
    float k=1.-1.77778*(1.-u*u);
    vec3 skyRay=normalize(1.333333*D+(sqrt(max(.001,k))-1.333333*u)*N);
    vec3 sunAir=normalize(vec3(toSun.x*1.3333,sqrt(1.-1.77778*dot(toSun.xz,toSun.xz)),toSun.z*1.3333));
    float scatter=max(dot(skyRay,sunAir),0.);
    vec2 skyuv=skyRay.xz/(max(.0,skyRay.y)+.29)*.22+drift*.03;
    float cirrus=smoothstep(.48,.87,texture2D(strata,skyuv).r);
    vec3 sky=mix(vec3(.95,2.55,2.9),vec3(.21,1.19,2.0),max(.0,skyRay.y));
    sky+=cirrus*vec3(.67,.68,.58);
    sky+=vec3(1.,.93,.67)*(pow(scatter,14.)*1.30+pow(scatter,168.)*5.2+pow(scatter,1050.)*26.);
    vec3 reflected=reflect(D,N);
    float sheen=smoothstep(-.83,.1,reflected.y);
    float glitter=pow(max(dot(reflected,toSun),.0),12.);
    vec3 sea=mix(vec3(.001,.015,.049),vec3(.038,.70,.83),sheen*sheen);
    sea+=vec3(.11,.67,.8)*glitter+vec3(.05,.25,.32)*pow(1.-u,3.);
    sea+=vec3(.04,.27,.33)*swell.b*smoothstep(-1.,.0,reflected.y);
    sea+=vec3(.24,.59,.60)*pow(smoothstep(-.28,.19,reflected.y),3.)*smoothstep(.025,.16,length(n2));
    float trans=smoothstep(-.084,.064,k)*(.98-.58*pow(1.-sqrt(max(0.,k)),5.));
    L=mix(sea,sky,trans);
  }
  gl_FragColor=vec4(medium(L,D,min(150.,dist)),1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;
const reefVertex=`
attribute vec3 ink;
attribute vec3 kind;
attribute vec3 frondBend;
attribute float band;
uniform float uTime,uReveal,uHorizon,uVision;
varying float reveal;
varying vec3 P,N,C,K;
void main(){
  P=position;
  N=normal;
  // Continuous bed: the outer ring dissolves inside the water column.
  // Detail: fade only the departing band, not the whole coral garden.
  reveal=band<.5?1.-smoothstep(uHorizon-14.-9.*uVision,uHorizon,length(P-cameraPosition))
                :clamp(uReveal+1.-band,0.,1.);
  if(kind.z>.001){
    float f=.93*uTime+P.z*.41+P.x*.63-P.y*.81;
    P.x+=kind.z*(.29*sin(f)+.14*sin(f*1.63));
    P.z+=kind.z*(.12*cos(f*.84)-.06);
    if(kind.x>2.9){
      vec3 bend=4.*frondBend;
      P+=bend;
      N.y-=dot(normal.xz,bend.xz)/(.44+kind.z*1.75);
    }
  }
  C=ink; K=kind;
  gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);
}
`;
const reefFragment=waterGLSL+`
uniform sampler2D shadowAtlas;
uniform sampler2D uFace,uRelief,uLiving,uSand,uSandRelief,uTide;
uniform vec4 uTrunkA,uTrunkB;
uniform vec3 uPressA,uPressB;
varying float reveal;
varying vec3 P,N,C,K;
float beachContact(vec4 trunk,vec3 pressure){
  if(pressure.z<=0.)return 0.;
  vec2 d=P.xz-trunk.xy;
  vec2 q=vec2(dot(d,trunk.zw),dot(d,vec2(trunk.w,-trunk.z)))*pressure.xy;
  return pressure.z*(1.-smoothstep(.07,1.23,dot(q,q)));
}
// Triplanar mapping uses the undeformed world normal. Thus deposits and
// cracks stay put even when the viewer moves or a wave shadow passes.
vec3 projectionWeight(vec3 n){
  vec3 w=n*n;w*=w;w*=w;
  return w/max(dot(w,vec3(1.)),.00001);
}
vec4 mineral(vec3 p,vec3 w){
  if(uLow) {
    vec4 a=texture2D(strata,p.xz);
    vec4 b=texture2D(strata,vec2(p.x*.70+p.z*.70,p.y));
    return mix(b,a,smoothstep(.17,.93,abs(w.y)));
  }
  vec3 k=projectionWeight(w);
  return texture2D(strata,p.zy)*k.x+texture2D(strata,p.xz)*k.y+texture2D(strata,p.xy)*k.z;
}
vec4 calcite(vec3 p,vec3 weights){
  if(uLow)return texture2D(uLiving,vec2(p.x+p.z*.46,p.y+p.z*.86));
  return texture2D(uLiving,p.zy)*weights.x+texture2D(uLiving,p.xz)*weights.y+texture2D(uLiving,p.xy)*weights.z;
}
void faceMap(vec3 p,vec3 n,vec3 w,out vec3 base,out vec3 ts){
  // Warp the axes gently at the scale of a ledge. Different scale and
  // translation on each axis conceal seams where a cliff rolls onto a shelf.
  vec3 u=vec3(p.x+.207*p.z,p.y+.092*p.x-.135*p.z,p.z-.207*p.x);
  u+=.137*sin(u.yzx*1.82+u.zxy*.46)+.058*sin(u.zxy*3.54-u.xyz*.73);
  vec2 ux=u.zy*vec2(.284,.297)+vec2(.47,.08);
  vec2 uy=u.xz*vec2(.235,.268)+vec2(.62,-.19);
  vec2 uz=u.xy*vec2(.274,.246)+vec2(.14,.15);
  // Macro derivatives are computed before selecting projection. Low mode
  // fetches only one direction with explicit gradients to avoid mip flashing.
  if(uLow){
    vec2 dx0=dFdx(ux),dx1=dFdx(uy),dx2=dFdx(uz),dy0=dFdy(ux),dy1=dFdy(uy),dy2=dFdy(uz);
    bool x=w.x>max(w.y,w.z), y=w.y>=max(w.x,w.z);
    vec2 uv=x?ux:y?uy:uz,dx=x?dx0:y?dx1:dx2,dy=x?dy0:y?dy1:dy2;
    base=textureGrad(uFace,uv,dx,dy).rgb;
    vec2 rel=textureGrad(uRelief,uv,dx,dy).xy*2.-1.;
    ts=(x?vec3(0.,rel.y,rel.x):y?vec3(rel.x,0.,rel.y):vec3(rel,0.));
    float fuse=smoothstep(.32,.86,max(w.x,max(w.y,w.z)));
    base=mix(vec3(.33,.28,.22),base,.28+.72*fuse);
    ts*=fuse;
  }else{
    base=texture2D(uFace,ux).rgb*w.x+texture2D(uFace,uy).rgb*w.y+texture2D(uFace,uz).rgb*w.z;
    vec2 rx=texture2D(uRelief,ux).xy*2.-1., ry=texture2D(uRelief,uy).xy*2.-1., rz=texture2D(uRelief,uz).xy*2.-1.;
    ts=vec3(0.,rx.y,rx.x)*w.x + vec3(ry.x,0.,ry.y)*w.y + vec3(rz,0.)*w.z;
  }
  // Change basis from the oblique local frame, then remove any residual
  // component along the normal (prevents inflated edges on the arches).
  ts=vec3(ts.x+.092*ts.y-.207*ts.z,ts.y,ts.z+.207*ts.x-.135*ts.y);
  ts-=n*dot(n,ts);
}
void main(){
  vec3 delta=P-cameraPosition;
  float d=max(.001,length(delta));
  // In clear water a screen-door fade is conspicuous against bright sand.
  // Keep the distant silhouettes solid longer and transfer their fade to
  // the optical path. Opaque depth testing still occludes fish behind them.
  float transmission=1.;
  if(reveal<1.){
    float cover=mix(reveal,min(1.,8.*reveal),uVision*smoothstep(23.,45.,d));
    if(fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))>=cover)discard;
    transmission=reveal/max(.00001,cover);
  }
  vec3 ray=delta/d;
  vec3 n=normalize(N+vec3(.000001));
  vec3 albedo=C;
  float shade=K.y;
  float sand=1.-smoothstep(.10,.9,K.x);
  float surface=1.-smoothstep(1.1,1.5,K.x);
  vec3 w=projectionWeight(n);
  vec4 pores=mineral(P*.35,n);
  vec4 crust=calcite(P*.765+.026*(pores.agr-.5),w);
  float nearDetail=1.-smoothstep(8.,23.,d);
  float rim=0.;
  float capillary=0.;
  if(surface>.0) {
    vec4 wide=mineral(P*.105,n);
    float silt=mix(texture2D(shadowAtlas,P.xz/128.+.5).r,1.,smoothstep(58.,63.,max(abs(P.x),abs(P.z))));
    // Negative sway marks loose cay sand, never moving foliage. Do not
    // project shadows from the original *submerged* garden onto a new island.
    float bank=clamp(-K.z,0.,1.);
    silt=mix(silt,1.,bank);
    vec3 scan,normalDetail;faceMap(P,n,w,scan,normalDetail);
    float lum=dot(scan,vec3(.36,.56,.08));
    float relief=clamp((lum-.29)*3.85,-.66,1.14);
    float erosion=clamp(.92+.23*(wide.g-.5)+.26*(pores.g-.5)+.33*relief,.55,1.43);
    
    float micros=(crust.b-.5)*.46+(crust.g-.5)*.98;
    float wet=smoothstep(.20,.77,wide.r*.61+pores.a*.39+.31*(lum-.29));
    vec3 rock=mix(vec3(.095,.078,.076),vec3(.262,.227,.177),wet);
    float oxides=smoothstep(.52,.73,.62*wide.a+.38*pores.r+.18*(lum-.23));
    float moss=smoothstep(.36,.70,wide.g*.17+wide.a*.44+pores.g*.42-normalDetail.y*.26);
    rock=mix(rock,vec3(.116,.162,.071),moss*.80);
    rock=mix(rock,vec3(.225,.077,.060),oxides*.53);
    float fault=P.y*24.7+P.z*4.52+P.x*2.68+wide.g*3.2+pores.r*3.65;
    float strataLip=smoothstep(.48,.975,sin(fault))*(1.-smoothstep(.85,2.2,fwidth(fault)));
    float bands=mix(1.,.72+.39*strataLip,clamp(.26+wide.a*.38,.0,1.));
    float barrens=smoothstep(.45,.68,pores.a*.43+wide.g*.48+.21*scan.g);
    // Dark seams, buff limestone and mauve coralline colonies. Use the
    // existing triplanar scan so colour and relief stay aligned on arches.
    float crack=(1.-smoothstep(.145,.305,lum))*(.42+.58*pores.a);
    float litho=smoothstep(.54,.73,.56*wide.r+.44*pores.a-.22*relief);
    rock=mix(rock,vec3(.258,.087,.128)*(.55+.86*pores.g),.69*litho);
    rock*=clamp(vec3(1.)+(scan-vec3(lum))*vec3(1.58,1.26,1.13),vec3(.74),vec3(1.24));
    rock*=erosion*bands*(1.+.72*relief+.42*micros*nearDetail)*(1.-.34*crack);
    rock+=vec3(.16,.15,.10)*smoothstep(.38,.60,lum)*(.22+.78*wide.r);
    float calcium=nearDetail*smoothstep(.51,.79,crust.a)*barrens;
    rock=mix(rock,vec3(.51,.45,.36)*(.18+1.28*crust.g),calcium*.59);
    rock*=1.+.59*(crust.r-.5)*litho*nearDetail;
    rock*=1.+clamp((crust.g-.54)*1.9,-.58,.64)*nearDetail*(.15+.85*barrens);
    // Grain, shell fragments and meandering current ripples on the same
    // material the swimmer can disturb. Use derivatives to filter the short
    // ridges at grazing angles, so swimming doesn't turn the sand into noise.
    vec2 driftUV=vec2(dot(P.xz,vec2(.925,.380)),dot(P.xz,vec2(-.380,.925)));
    vec2 bedUV=driftUV*.434+vec2(.31,.13)+.071*sin(driftUV.yx*1.48+driftUV*.57);
    vec3 deposit=texture2D(uSand,bedUV).rgb;
    vec2 grains=texture2D(uSandRelief,bedUV).xy*2.-1.;
    float phase=driftUV.y*19.5+3.3*sin(driftUV.x*.86+driftUV.y*.7)+1.8*sin(driftUV.x*1.62-driftUV.y*.32)
      +1.38*sin(driftUV.y*3.12+driftUV.x*.39)+2.47*wide.r+.8*pores.r;
    float lines=(1.-smoothstep(10.,26.,d))*(1.-smoothstep(.65,2.45,fwidth(phase)));
    float wetBeach=smoothstep(-1.95,.37,P.y);
    float sorted=smoothstep(.11,.68,wide.a*.71+.29*pores.r);
    float trail=lines*sorted*(1.-.77*wetBeach);
    float crest=(sin(phase)+.31*sin(2.*phase+.54))*trail;
    float sandLuma=dot(deposit,vec3(.28,.58,.14));
    float fleck=smoothstep(.29,.82,.45*wide.g+.55*pores.a);
    // Keep fine detail in the same planar coordinates on the low-poly
    // strand and its subdivided, depressed tracks. No swimming UVs at seams.
    vec4 chips=texture2D(uTide,driftUV*.741+.020*(pores.ra-.5));
    float chip=(chips.g-.502)*nearDetail;
    float salt=(chips.r-.5)*nearDetail;
    float wash=smoothstep(.32,.77,.57*wide.g+.23*pores.r+.20*chips.a);
    vec3 quartz=mix(vec3(.62,.486,.303),vec3(.938,.846,.643),.54*wide.r+.31*wash+.15*wetBeach);
    capillary=chips.a-.5;
    vec3 grainTone=(deposit-vec3(.49,.46,.39))*(.79+.57*fleck)+vec3(1.);
    vec3 grit=quartz*max(grainTone,vec3(.23))*(.76+.25*wide.r+.085*pores.b+.13*crust.b+.145*crest);
    grit*=1.-.20*(1.-smoothstep(.12,.39,sandLuma));
    grit*=max(.15,1.+.72*salt+chip*(1.1+.83*wash)+.19*(chips.a-.5));
    grit+=vec3(.29,.30,.32)*max(.0,chip);
    grit*=mix(vec3(1.),vec3(.91,.874,.839),wetBeach);
    // Pale, shell-rich swash sand. Preserve the scanned grains and shell
    // chips but not broad brown soil stains on top of the dry strand.
    vec3 chalk=mix(vec3(.79,.704,.523),vec3(.94,.863,.702),.44*wide.r+.56*wash);
    float fineSand=clamp(1.+.76*(sandLuma-.46)+.59*salt+chip*(1.03+.49*wash)
                           +.072*(pores.b-.5)+.15*crest,.54,1.52);
    grit=mix(grit,chalk*fineSand,bank*(.42+.50*wetBeach));
    vec2 grainDir=vec2(.925*grains.x-.380*grains.y,.380*grains.x+.925*grains.y);
    vec3 detailN=vec3(grainDir.x,0.,grainDir.y)*(.46+.43*fleck)*(.45+.55*nearDetail);
    detailN+=vec3(.083,0.,-.202)*(cos(phase)+.53*cos(2.*phase+.54))*trail;
    detailN+=vec3(salt,0.,chip)*.33;
    n=normalize(n+(pores.rga-.5)*mix(.085,.27,1.-sand)+mix(normalDetail*1.28,detailN,sand));
    if(!uLow){
      vec3 px=dFdx(P),py=dFdy(P);
      vec3 xg=cross(py,n),yg=cross(n,px);
      float height=.010*pores.g+.016*pores.r+.020*wide.r+.005*sand*chip+
        .0028*nearDetail*(crust.g*.6+crust.a*.72+crust.b*.33)+.002*strataLip;
      float det=dot(px,xg);
      vec3 slope=(xg*dFdx(height)+yg*dFdy(height))*sign(det);
      n=normalize(n-(.87-.67*sand)*clamp(slope/max(.000001,abs(det)),vec3(-.5),vec3(.5)));
    }
    shade*=silt*mix(.75+.27*smoothstep(.09,.31,lum),1.,sand);
    albedo*=mix(max(rock,vec3(.004)),grit,sand);
  }else{
    if(K.x<2.8){
      float polyp=(crust.r-.49)*nearDetail*(.57+.53*pores.a);
      float cup=smoothstep(.59,.79,crust.r)*nearDetail;
      float edge=clamp((K.x-2.13)/.24,0.,1.);
      // Growth rings follow the individual plate, not a flat world grid.
      float ring=edge*58.+3.1*pores.a+.64*pores.g;
      float bands=sin(ring)*(1.-smoothstep(.8,2.7,fwidth(ring)))*edge;
      float tip=smoothstep(.858,1.,edge);
      float shadeCup=smoothstep(.21,.47,crust.r);
      albedo*=.45+.30*pores.r+.25*pores.g+.19*crust.b+1.11*polyp+.135*bands;
      albedo*=vec3(1.13,.957,.955)*(.99-.235*(1.-shadeCup)*nearDetail);
      albedo+=vec3(.235,.161,.094)*cup+vec3(.184,.127,.094)*tip;
      n=normalize(n+(pores.gbr-.5)*.28+(crust.rgb-.5)*.58*nearDetail);
    }else if(K.x>3.9&&K.x<5.9){
      // Longitudinal timber UV is set on each plank, rib, mast or rope.
      // Green patina in crevices, pale salt scars and old barnacles.
      vec4 timber=texture2D(uTide,vec2((K.x-4.)*6.7,K.y*2.65));
      float dry=timber.b-.5,grain=timber.a-.5;
      float fouling=smoothstep(.48,.79,.65*pores.r+.27*timber.a+.08*crust.g);
      albedo=mix(albedo*vec3(1.17,1.07,.96),vec3(.076,.142,.062),fouling*.84);
      albedo*=max(.13,.87+1.46*dry+.49*grain+.22*pores.g+.27*(crust.b-.5));
      albedo+=vec3(.27,.195,.107)*smoothstep(.56,.82,crust.a)*(.36+.64*fouling)*nearDetail;
      shade=.89;
      n=normalize(n+(pores.gbr-.5)*.18+vec3(grain,dry,grain)*.42);
    }else if(K.x>=5.9&&K.x<6.5){
      // Fibrous palm husk with a darker scar under each old leaf base.
      vec4 husk=texture2D(uTide,vec2(P.y*.51,P.x*1.17+P.z*.71));
      albedo*=max(.2,.83+1.32*(husk.b-.5)+.68*(husk.a-.5)+.31*pores.r);
      n=normalize(n+(pores.gbr-.5)*.29);
    }else{
      // The fractional material tag encodes the width of a leaf. K.z
      // remains the original wind weight, also a stable longitudinal UV.
      float blade=K.x-(K.x>6.5?7.:3.),rib=abs(blade-.25)*5.;
      vec4 yarn=texture2D(uTide,vec2(K.z*1.29,blade*.53));
      float vein=(1.-smoothstep(.015,.114,rib))*(1.-smoothstep(.19,1.19,fwidth(rib)));
      float strand=yarn.b-.5;
      float highlight=.41*vein+.19*smoothstep(.86,1.,rib);
      albedo*=mix(vec3(.78,1.,.81),vec3(1.09,.92,.63),yarn.a);
      albedo*=.80+.29*pores.r+.88*strand+.30*(yarn.a-.5)+highlight;
      albedo+=vec3(.031,.042,.011)*vein;
      n=normalize(n+(pores.gbr-.5)*.16+vec3(strand*.28,vein*.19,strand*.14));
    }
    rim=pow(1.-abs(dot(n,ray)),2.)*.105;
  }
  float depth=max(.0,-P.y);
  vec2 uv=(P.xz-P.y*toSun.xz/toSun.y)*.079;
  vec2 shift=vec2(.0088,-.0044)*uTime;
  vec3 focus=texture2D(waves,uv+shift).rgb;
  float caustic=texture2D(waves,R*uv*1.08-shift*.73+.042*(focus.xy-.5)).b;
  float ripple=2.35*(focus.b*caustic)+.57*(focus.b+caustic);
  float facing=max(.0,dot(toSun,n));
  float ambient=.40+.17*n.y;
  float direct=(.80+1.87*ripple)*facing;
  vec3 ambientSea=vec3(.79,.98,1.13)*ambient;
  vec3 sunSea=vec3(1.14,1.10,.96)*direct;
  vec3 color=albedo*(ambientSea+sunSea+rim)*shade;
  // A darker capillary band and a sun glint mark the intertidal zone. A dry
  // cay is lit directly by the sky; it never inherits underwater caustics.
  if(P.y> -1.9 && surface>.01 && sand>.01){
    float exposed=smoothstep(-.57,-.023,P.y)*surface*sand;
    float mare=sin(dot(P.xz,vec2(.64,1.04))-uTime*2.81+.74)*.067
      +.046*sin(dot(P.xz,vec2(-1.61,.49))-uTime*3.78+2.62);
    float tide=P.y-.115*(pores.r-.5)-.048*capillary;
    float strand=1.-smoothstep(.025,.202,tide-.56*mare);
    float swash=1.-smoothstep(.008,.12,tide-mare);
    float film=1.-clamp(dot(-ray,n),0.,1.);
    float sheen=pow(max(0.,dot(toSun,reflect(ray,n))),48.)*swash*.42;
    vec3 beach=albedo*(vec3(.467,.539,.602)+vec3(.982,.904,.766)*facing)*shade;
    beach*=mix(vec3(1.027,.998,.968),vec3(.748,.728,.694),strand);
    beach+=vec3(.32,.58,.73)*swash*(.032+.23*film*film);
    if(P.y>-.1)beach*=1.-max(beachContact(uTrunkA,uPressA),beachContact(uTrunkB,uPressB));
    color=mix(color,beach+sheen,exposed);
  }
  if(K.x>=5.9){
    // Warm fibrous bark and thin, backlit leaves above the waterline.
    float leaf=step(6.5,K.x);
    float fiber=sin(P.y*48.+2.9*pores.a+.7*sin(P.x*19.+P.z*15.));
    float rind=1.-.22*smoothstep(.45,.96,fiber)*(1.-smoothstep(.65,2.7,fwidth(P.y*48.)));
    vec3 air=albedo*mix(.72+.55*pores.g,.79+.44*pores.r,leaf)*mix(rind,1.,leaf);
    color=air*(vec3(.48,.52,.58)+vec3(.93,.84,.63)*(facing+.42*leaf*max(0.,-dot(n,toSun))))*shade;
  }
  color*=exp(-depth*vec3(.047,.026,.017));
  gl_FragColor=vec4(medium(color,ray,d),1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

// Rolling sand, ridges and steep limestone stacks. A sampled field is shared
// by the render mesh, the terrain query, shadow baking and spawn placement.
const shoals = [
  [-7.6,-13.0,4.8,5.8,-4.85,.27],[7.7,-13.6,4.3,4.5,-5.30,-.22],
  [7.9,-7,4.0,5.3,-4.21,-.37],[-8.6,-6.8,4.1,5.3,-7.8,-.6],
  [-7.7,-21.4,5.1,4.3,-6.13,-.15],[6.4,-23.7,5.4,5,-5.9,.45],
  [-12,-25,4.3,5.1,-3.9,.35],[-1.8,-30.,6.7,5.6,-6.3,-.6],
  [-8.2,1.2,5.7,6.4,-5.7,.05],[8.,.9,5.4,5.8,-6.1,-.1],
  [-14.,6.1,6.8,5.8,-3.96,.11],[14,6.,5.4,6.4,-7.,-.2],
  [1.9,15.,7.,6.,-6.25,.3],[-4,18,5.6,6,-4.7,-.1],[9,16,5.8,6.5,-8.1,.3],
  [-23.,17.,7.7,5.3,-7.,.4],[-29,8.,5.4,8.6,-5.3,.2],[-24,-3,5.,6.6,-9.,-.3],
  [-24.,-18.,5.5,7.,-4.7,-.12],[-31.,-23.,6.,5.,-6.4,.1],
  [18.4,-16.4,6.,7.4,-7.63,.65],[22.6,-5.6,6.1,7.,-5.7,.8],[26.,3.1,6.7,6.1,-4.1,-.26],
  [27.3,-22.8,6.2,6.2,-5.7,.55],[30.,18.,6.2,7.3,-7.6,-.39],
  [19.6,25.,6.3,6.6,-5.6,.4],[9.5,30.,6.4,8.4,-8.,.3],[-8.,30.,7.,6.,-6.4,.15],
  [-32.,-5.2,5.1,5.4,-7.4,.3],[-22.,29.,6.4,7.4,-5.2,.32]
];
// Outer shelf. The same bed function feeds the reef mesh, the deterministic
// camera collision query, and each island of plants. Coordinates are metres.
const oceanSpan = 16, oceanSteps = 28, oceanStep = oceanSpan/oceanSteps;
const rockWhite=[1,1,1];
// The lagoon landmark is a small spur in the reef, not a wall in the shallows.
const archBase=-12.0,archRise=4.45,archSpan=5.66,archTube=1.32,archRatio=archSpan/archRise;
// Three small cays off the east shelf double as the Y waypoint. They live
// in the same grid as natural islands: jumping here doesn't re-seed the world.
const palmKeys=[
  {x:264,z:-168,a:8.8,b:5.7,h:1.21,angle:0,phase:1.7,lee:true},
  {x:242.5,z:-141.4,a:6.9,b:4.2,h:1.12,angle:.71,phase:3.9},
  {x:287.4,z:-137.7,a:6.4,b:4.7,h:1.06,angle:-.31,phase:5.4}
];
const markedCays=new Map(palmKeys.map(c=>[Math.floor(c.x/16)+Math.floor(c.z/16)*131072,c]));
function islandDemo(){
  const c=palmKeys[0];
  return {x:c.x,y:-.34,z:c.z-c.b-4.6,yaw:0};
}
// A cay belongs to a 16 m map tile. The coordinate hash, not the order in
// which clients discover tiles, rolls a 1 in 5,000 chance. Leave the
// home lagoon, passages, wreck and active vent mouths open for exploration.
const cayCache=new Map();
function cayAt(i,j){
  const key=i+j*131072;
  if(cayCache.has(key))return cayCache.get(key);
  let s=Math.imul(i^0x5c417d,0x9e3779b1)^Math.imul(j^0x3d1227,0x85ebca77);
  s=Math.imul(s^(s>>>16),0x7feb352d);s=Math.imul(s^(s>>>15),0x846ca68b);s^=s>>>16;
  const marker=markedCays.get(key);
  let island=marker?{...marker,c:cos(marker.angle),s:sin(marker.angle)}:null;
  if(!island&&(s>>>0)<4294967296*.0002){
    const r=rng(s^0x769ca6),x=(i+.5)*16+r(-2.6,2.6),z=(j+.5)*16+r(-2.6,2.6);
    const angle=r(0,tau);
    if(x*x+z*z>155*155&&(x-264)**2+(z+154)**2>59**2&&!(Math.abs(x+85)<32&&Math.abs(z)<25)
      && !(Math.abs(x)<30&&z>50&&z<117)&&!(Math.abs(x-128)<25&&Math.abs(z-86)<24)
      && !(Math.abs(x-5)<51&&(Math.abs(z-150)<25||Math.abs(z+156)<33))
      && !(Math.abs(x+149)<23&&Math.abs(z+10)<23)){
      island={x,z,c:cos(angle),s:sin(angle),a:r(5.9,8.8),b:r(4.1,5.8),h:r(.97,1.34),phase:r(0,tau)};
    }
  }
  if(island){
    const c=island,r=rng(s^0x19f67);
    c.seed=s;
    // Keep the low, sandy approach open. A raised root ball and tufts of
    // salt-tolerant ground cover sit behind the high-tide line.
    const u=c.lee?-1.45:r(-.35,.35)*c.a,v=c.lee?.56:r(-.24,.24)*c.b;
    const a=c.lee?3.4:c.phase+r(-1,1),d=r(.62,1.46);
    c.palm={x:c.x+u*c.c-v*c.s,z:c.z+u*c.s+v*c.c,
      dx:cos(a)*d,dz:sin(a)*d,h:c.lee?3.55:r(2.97,4.22)};
    c.tufts=[];
    for(let k=0;k<6;k++){
      const t=k*tau/6+c.phase+r(-.22,.22),d=r(.30,.66);
      let u=cos(t)*d*c.a,v=sin(t)*d*c.b;
      if(c.lee&&v<-.7)v*=.25;
      c.tufts.push({x:c.x+u*c.c-v*c.s,z:c.z+u*c.s+v*c.c,size:r(.38,.83)});
    }
  }
  if(cayCache.size>=1024)cayCache.delete(cayCache.keys().next().value);
  cayCache.set(key,island);return island;
}
function islandsNear(x,z,radius=64,placed=null){
  const out=[],r=Math.min(384,Math.max(0,radius));
  if(placed)for(const c of placed)if((c.x-x)**2+(c.z-z)**2<=r*r)out.push(c);
  for(let j=Math.floor((z-r)/16);j<=Math.floor((z+r)/16);j++){
    for(let i=Math.floor((x-r)/16);i<=Math.floor((x+r)/16);i++){
      const c=cayAt(i,j); if(c&&(c.x-x)**2+(c.z-z)**2<=r*r)out.push(c);
    }
  }
  const d=c=>(c.x-x)**2+(c.z-z)**2;
  return out.sort((a,b)=>d(a)-d(b));
}
// A low carbonate sandbank, not a limestone pillar. The inner profile is
// tied to the ellipse; the outer face is measured in actual metres so its
// slope is similar on both axes. Grain ridges fade into the deeper shelf.
const cayReach=64;
function cayHeight(c,x,z){
  const dx=x-c.x,dz=z-c.z,r2=dx*dx+dz*dz;
  if(r2>=cayReach*cayReach)return -256;
  const u=dx*c.c+dz*c.s,v=dz*c.c-dx*c.s;
  const lee=c.lee?smooth(1.2,4.6,-v)*(1-smooth(2.5,6.2,Math.abs(u))):0;
  // Shallow meanders around the high-water line, no scalloped vertical
  // fluting at depth. The same field is sampled for foam and contacts.
  const warp=(1-lee)*(1-smooth(7*7,18*18,r2));
  const U=u-.34*warp*sin(v*.64+c.phase);
  const V=v-warp*(.39*sin(u*.44+c.phase)+.11*cos(u*.95+v*.63));
  const q=Math.sqrt((U/c.a)**2+(V/c.b)**2),crown=.746*c.h;
  if(q<=1){
    const dune=smooth(.02,.78,1-q)*(.061*cos(.72*u+.48*v+c.phase)+.036*sin(1.26*v-.32*u));
    return crown*(1-q*q*(1.70-.70*q))+dune;
  }
  // Match the first derivative of the crown at q=1, then an inner
  // sandy flat. The submerged shoulder is the integral of smoothstep:
  // grade blends from 1:5 to 1:1.5 over ten metres, not a cubic drop.
  const r=Math.sqrt(U*U+V*V),radius=r/q,run=r-radius;
  const bars=smooth(.8,12,run)*(1-smooth(22,37,run));
  const d=run-bars*(.97*sin(.18*u+.08*v+c.phase)+.75*cos(.19*v-.10*u+c.phase));
  const beach=1.30*crown/radius;
  const t=clamp((d-3.0)/10);
  const toe=10*t*t*t*(1-.5*t)+Math.max(0,d-13);
  const fall=d*(.215+(beach-.215)/(1+.36*d*d))+.46*toe;
  const ridge=smooth(.4,4,d)*(1-smooth(14,30,d))*
    (.080*sin(.87*d+.25*u+c.phase)+.052*cos(.57*v-.23*u+c.phase));
  return -fall+ridge-3.1*smooth(39,54,d);
}
// A Y test site is centred 10 m ahead of the caller, even in deep water.
// Shape a low spit above the swimmer, with a lightly curved submerged
// ramp whose grade is based on *their* depth, not the distant bottom.
// The fallback for an old X/Z-only room snapshot preserves the full draft.
function approach(c,x,z){
  const dx=x-c.x,dz=z-c.z;
  const side=dx*c.c+dz*c.s,forward=dz*c.c-dx*c.s+10;
  const d=7.76-forward+.28*(Math.sqrt(28+side*side)-Math.sqrt(28));
  if(d<=0)return -.238*d+.083*d*d;
  // Integrate a short easing of the slope at the waterline. The deep
  // guard is limited to the central approach, not the secondary islands.
  const t=clamp(d/2.1),toe=2.1*t*t*t*(1-.5*t)+Math.max(0,d-2.1);
  const throat=1-smooth(1.35,13+.40*c.apron,Math.abs(side));
  const depth=c.apron-(1-throat)*Math.max(0,c.apron-5.8);
  const grade=Math.max(.265,(depth-.238*1.05)/6.71);
  return -.238*d-(grade-.238)*toe;
}
// Soft baked shade follows the tilt of the sun and the crown. Its edge is
// broken up by the long leaves; no shadow pass on phones or older GPUs.
function palmShadow(c,x,z){
  const p=c.palm,dx=x-p.x,dz=z-p.z;
  if(dx*dx+dz*dz>15*15)return 1;
  const sx=p.dx+.558*p.h,sz=p.dz-.547*p.h;
  const t=clamp((dx*sx+dz*sz)/Math.max(.01,sx*sx+sz*sz));
  const stem=1-smooth(.01,.22,(dx-t*sx)**2+(dz-t*sz)**2);
  const u=dx-sx,v=dz-sz;
  const edge=2+.41*sin(Math.atan2(v,u)*9+c.phase);
  const crown=1-smooth(.02,edge*edge,u*u+v*v);
  // Short neutral contact shadows. Vegetation should not paint a patch
  // of brown/green ground around every root, especially after a landing.
  let cover=1-smooth(.012,.43,dx*dx+dz*dz);
  for(const b of c.tufts)cover=Math.max(cover,1-smooth(.004,b.size*b.size*.70,(b.x-x)**2+(b.z-z)**2));
  return (1-.29*cover)*(1-.235*crown)*(1-.19*stem);
}
function plantCay(b,c,floor){
  const p=c.palm,r=rng(c.seed^0x4b2d3),root=floor(p.x,p.z)-.16;
  const bark=rgb(0x96633e),bone=rgb(0xcab97d),stem=rgb(0x849536);
  // Ringed, tapered trunk. The tree grows out over the sea then bends
  // up again at its crown. The old leaf scars are in the silhouette.
  let prev;
  const sides=11;
  for(let i=0;i<=54;i++){
    const t=i/54,lean=t*(1.72-.72*t),arch=.107*sin(Math.PI*t);
    const x=p.x+lean*p.dx-arch*p.dz,z=p.z+lean*p.dz+arch*p.dx;
    const y=root+t*p.h,rad=(.145-.055*t+.14*(1-t)**9+.093*t**11)*(i%2?.949:1.03);
    const a=b.p.length/3;
    for(let j=0;j<sides;j++){
      const q=j*tau/sides+.45*t,ux=cos(q),uz=sin(q),w=rad*(1+.041*sin(3*q+2*t));
      const mark=(i%2?.72:1.12)*r(.84,1.23);
      b.add(x+ux*w,y+.019*sin(q*2+t*28),z+uz*w,ux,.16-.44*t,uz,
        tint(bark,bone,.18+.29*t+.08*sin(2.1*q)),mark,6,.73+.27*smooth(0,.35,t));
    }
    if(i)b.join(prev,a,sides);prev=a;
  }
  const X=p.x+p.dx,Y=root+p.h,Z=p.z+p.dz;
  const light=rgb(0x9eb336),dark=rgb(0x2b662d),dry=rgb(0x9d8336);
  // Long, naturally drooping feather leaves: each leaflet has its own
  // profile and a swept, split tip. A thin rachis connects them to the crown.
  for(let j=0;j<16;j++){
    const angle=j*2.399963+c.phase+r(-.12,.12),ax=cos(angle),az=sin(angle);
    const layer=j/15,L=r(1.95,2.57)*(1-.60*layer**4);
    const arch=r(.52,.83),height=-1.2+2.68*layer+r(-.24,.24),twist=r(-.37,.37);
    const blade=tint(j===0?dry:dark,light,.08+.52*layer+r(0,.19));
    const n=16;
    let last;
    for(let i=0;i<=n;i++){
      const t=i/n,f=t*(1.28-.28*t),bend=twist*f*f,reach=L*f;
      const x=X+ax*reach-az*bend,z=Z+az*reach+ax*bend;
      const y=Y+height*t+4*t*(1-t)*arch-.1;
      const width=.031*(1-.84*t),wind=.025+.235*t*t;
      const a=b.p.length/3;
      for(const sign of [-1,1])b.add(x+az*sign*width,y,z-ax*sign*width,0,1,0,stem,1,7,.79,wind);
      if(i)b.i.push(last,last+1,a,a,last+1,a+1);
      last=a;
      if(i<1||i===n)continue;
      const span=.15+.26*Math.sin(Math.PI*t)**.61;
      for(const side of [-1,1]){
        const wing=span*r(.81,1.1)*(1-.52*t**4);
        const drop=r(.55,1.24)*wing,forward=(.22+.21*t)*L*.63;
        const offset=.065*L*(1-.52*t)*r(.8,1.09),tipLight=r(.83,1.23);
        const ny=.65+.26*layer,nx=-az*side*.49, nz=ax*side*.49;
        const first=b.p.length/3;
        for(let k=0;k<3;k++){
          const u=k*.5,ahead=forward*u;
          const outward=side*wing*u;
          const x1=x+ax*ahead-az*outward,z1=z+az*ahead+ax*outward;
          const y1=y-drop*u*u+.061*sin(u*Math.PI)+.38*height*forward*u/L;
          const half=offset*(k===2?.03:k===1?.44:.51);
          for(const sign of [-1,1]){
            const s=sign*half;
            b.add(x1+ax*s,y1+s*(height+4*(1-2*t)*arch)/L,z1+az*s,
              nx*u,ny,nz*u,blade,(.68+.38*u+.12*sign)*tipLight,7.25+.2*sign,.85+.15*u,wind+.15*u);
          }
        }
        for(let k=0;k<2;k++){const a=first+2*k;b.i.push(a,a+1,a+2,a+2,a+1,a+3);}
      }
    }
  }
  function pebble(x,y,z,w,h,col){
    let prev;
    for(let k=0;k<=5;k++){
      const angle=(k/5-.5)*Math.PI,ring=b.p.length/3;
      for(let j=0;j<7;j++){
        const a=j*tau/7,u=cos(a)*cos(angle),v=sin(a)*cos(angle);
        b.add(x+u*w,y+sin(angle)*h,z+v*w*.84,u,sin(angle),v,col,.80+.18*sin(angle),6);
      }
      if(k)b.join(prev,ring,7);prev=ring;
    }
  }
  for(let i=0;i<6;i++){
    const a=i*tau/6;
    pebble(X+.16*cos(a),Y-r(.13,.31),Z+.16*sin(a),r(.093,.133),.149,tint(stem,dry,r()));
  }
  // Seaside rosettes and small clumps of grass, concentrated at the back
  // of the dry strand. Leave a wide patch of open sand for landing.
  const grass=rgb(0xa6bc57),brush=rgb(0x336739);
  for(const tuft of c.tufts){
    const {x,z,size}=tuft,base=floor(x,z)-.058;
    if(base<.19)continue;
    const main=tint(brush,grass,r(.05,.51));
    for(let j=0;j<19;j++){
      const a=j*2.399963+c.phase,u=cos(a),v=sin(a),t=j/19;
      const len=size*r(.62,1.03)*(1-.51*t),h=size*(.09+.94*t)*r(.74,1.2);
      const w=size*r(.052,.128),leaf=tint(main,grass,r(.02,.47));
      const first=b.p.length/3;
      for(let k=0;k<=4;k++){
        const f=k/4,g=len*f*f,tip=f*h+.29*len*sin(f*Math.PI);
        const width=w*(.09+.91*sin(Math.PI*f));
        for(let side=-1;side<=1;side++){
          const d=width*side;
          b.add(x+g*u-v*d,base+tip+(side===0?.41:0)*width,z+g*v+u*d,
            -u*(1-f)-v*side*.55,.32+.66*f,-v*(1-f)+u*side*.55,leaf,
            .65+.44*f+(side===0?.19:0),7.25+.2*side,.63+.37*f,.11*f*f);
        }
        if(k)for(let side=0;side<2;side++){
          const h=first+(k-1)*3+side;b.i.push(h,h+1,h+3,h+3,h+1,h+4);
        }
      }
    }
    for(let j=0;j<11;j++){
      const a=r(0,tau),u=cos(a),v=sin(a),d=r(.57,1.1)*size,xx=x+u*d,zz=z+v*d;
      const y=floor(xx,zz)-.058;
      if(y<.12)continue;
      if(j===0){pebble(xx,y,zz,.24*size,.18*size,bone);continue;}
      const i=b.p.length/3,l=r(.19,.56)*size;
      b.add(xx-.025*v,y,zz+.025*u,u,.4,v,main,.5,7.05);
      b.add(xx+.025*v,y,zz-.025*u,u,.4,v,main,.5,7.45);
      b.add(xx+.41*l*u,y+l,zz+.41*l*v,u,.4,v,grass,1,7.25,1,.081);
      b.i.push(i,i+1,i+2);
    }
  }
}

function coastCap(x,z,nearby,bed){
  // Commutative union: crossing two banks must not depend on tile order.
  let cap=-256;
  // Beyond the last possible intersection with this depth the entire
  // bank is buried. Cull it before evaluating meanders and slope blends.
  const extent=Math.max(13,(6.48-bed)/.675);
  for(let k=0;k<nearby.length;k++){
    const c=nearby[k],r=c.a+extent;
    if((x-c.x)**2+(z-c.z)**2<r*r)cap=Math.max(cap,cayHeight(c,x,z));
  }
  return cap;
}
function withCoast(y,x,z,nearby,sand=null,key=0,test=false){
  if(!nearby?.length)return y;
  const cap=coastCap(x,z,nearby,y);
  // Taper naturally into the *actual* bottom, not a fixed-depth skirt.
  // A removable test skin ends 4 cm below that bottom to avoid z fighting.
  const base=test?y-.04:y;
  if(cap<=base-1.2)return base;
  const contact=cap-base;
  let h=contact>=1.2?cap:base+(contact+1.2)**2/4.8;
  if(test){
    const limit=approach(nearby[0],x,z);
    // Soft minimum leaves no crease between the inlet and the bank.
    h=Math.max(base,Math.min(h,limit)-.125*Math.max(0,1-2*Math.abs(h-limit))**2);
  }
  if(sand&&h>base)sand[key]=Math.max(1,Math.round(255*smooth(0,2.28,h-base)));
  return h;
}
function coastMap(T,placed){
  // Half-metre cells track the actual 0.57 m shoreline mesh more closely.
  // Keep the same 128 m window, only re-baked when crossing a 16 m tile.
  const n=256,scale=n/128,pixels=new Uint8Array(n*n),origin=new T.Vector2(-1e9,-1e9);
  const map=new T.DataTexture(pixels,n,n,T.RedFormat,T.UnsignedByteType);
  map.wrapS=map.wrapT=T.ClampToEdgeWrapping;
  map.minFilter=map.magFilter=T.LinearFilter;map.generateMipmaps=false;
  function update(x,z){
    const ox=Math.floor(x/16)*16-56,oz=Math.floor(z/16)*16-56;
    if(origin.x===ox&&origin.y===oz)return;
    origin.set(ox,oz);pixels.fill(0);
    for(const c of islandsNear(ox+64,oz+64,116,placed)){
      const x1=Math.min(n,Math.ceil((c.x-ox+22)*scale)),z1=Math.min(n,Math.ceil((c.z-oz+22)*scale));
      const x0=Math.max(0,Math.floor((c.x-ox-22)*scale)),z0=Math.max(0,Math.floor((c.z-oz-22)*scale));
      for(let j=z0;j<z1;j++)for(let i=x0;i<x1;i++){
        const x=ox+(i+.5)/scale,z=oz+(j+.5)/scale,index=i+n*j;
        const h=c.test?api.placedFloor(x,z):cayHeight(c,x,z);
        if(h> -4)pixels[index]=Math.max(pixels[index],Math.round(clamp((h+4)/7)*255));
      }
    }
    map.needsUpdate=true;
  }
  const api={map,origin,update,placedFloor:null};return api;
}
// Two flooded sinkholes sit just outside the nursery. Their shoulders
// descend in two steps, still shallow enough to see the floor from above.
function sinkhole(x,z){
  const r2=x*x+z*z;
  if(r2<31*31)return 0;
  const east=Math.abs(x)<36&&z>25&&z<73;
  const west=x< -28&&x> -76&&z> -64&&z<8;
  if(!east&&!west)return 0;
  const a=east?x:z+28,b=east?z-49:x+52;
  const u=a+1.21*sin(b*.36)+.82*sin(b*.64+a*.17);
  const v=b-.12*a-1.46*sin(a*.24)-.54*sin(a*.64+b*.19);
  const q=(u/28)**2+(v/14.5)**2;
  const bank=1-smooth(.14,1.29,q);
  if(bank<=0)return 0;
  const slot=1-smooth(.032,.49,q);
  const rim=bank*(5.3+.52*sin(.37*a+.21*b)+.31*cos(.49*b-.87*a));
  const bowl=slot*((east?8.6:10.8)+.63*sin(a*.41+b*.83));
  return (rim+bowl)*smooth(31*31,35*35,r2);
}
// Blend between the authored canyons and a rolling continental shelf.
// Each contribution is in metres. No stacking a trench on a second drop,
// and no distance-dependent deepening once the outer shelf is reached.
function shelfDrop(a,b,x,z,r2,offshore,deep,wall){
  if(r2<96*96)return sinkhole(x,z);
  const gorge=(12.4+1.7*cos(a*.031))*deep*(.66+.34*deep);
  const fault=(11.2+1.6*sin(b*.027))*wall*(.64+.36*wall);
  const channel=Math.max(gorge,fault)*smooth(96*96,121*121,r2);
  if(offshore===0)return channel;
  const wx=a+6.2*sin(b*.037)-2.44*cos(b*.117+a*.052);
  const wz=b+5.17*cos(a*.027)+4.92*sin(b*.081-a*.051);
  const field=.54*sin(wx*.027+wz*.012)+.35*cos(wz*.037-wx*.009)+.26*sin(wz*.023-wx*.035);
  const basin=smooth(-.22,.81,field)*(4.1+.8*cos(wx*.035));
  const suture=Math.abs(sin(wx*.019+wz*.013+.63*cos(wz*.026)));
  const trough=(1-smooth(.025,.47,suture))*(2.5+.55*sin(wz*.047));
  return mix(channel,5.6+basin+Math.max(trough,.22*channel),offshore);
}

function outerBed(x,z,nearby,raw=false){
  const a=x+3.37*sin(z*.082)+1.54*cos(z*.216+x*.073)+.34*sin(z*.74+x*.64),
    b=z+3.4*sin(x*.112)+1.38*cos(x*.252-z*.115)+.43*sin(x*.74-z*.54);
  const curl=.51*sin(a*.142+b*.223)+.40*cos(b*.314-a*.067)+.31*sin(a*.389+b*.118);
  const rolling=1.80*sin(a*.052+b*.034)+1.15*cos(b*.090-a*.032)+.55*cos(a*.172-b*.094);
  const shelf=smooth(-.12,.73,curl+.18*sin(x*.416-z*.326));
  const shoal=smooth(60,124,x)*smooth(-36,-96,z);
  const r2=x*x+z*z,offshore=smooth(169*169,255*255,r2);
  const deep=1-smooth(5,26,Math.abs(b-149-8*sin(a*.042)-.17*a));
  const wall=1-smooth(5,23,Math.abs(a+151-13*sin(b*.071)));
  const vent=smooth(-113,-162,b)*smooth(103,23,Math.abs(a-13));
  const floor=-16.6+rolling+1.22*curl+(6.6-4.2*offshore)*shoal-(4.4-2.9*offshore)*vent;
  const ridges=2.1*shelf+.62*smooth(.45,.91,curl)+.54*sin(a*.118)*cos(b*.186);
  let y=floor+ridges*(1-.84*deep)*(1-.87*wall);
  // Southern flats: shallow ripple fields and low outcrops across the shelf.
  if(z< -52 && z> -130 && Math.abs(x)<45){
    const d=(1-smooth(26,42,Math.abs(x)))*(1-smooth(17,36,Math.abs(z+87)));
    const seams=.5*(sin(a*.23)+cos(b*.26-.21*a));
    y=mix(y,-15.6+rolling*.40+1.36*smooth(.03,.86,seams)+.91*shelf,d);
  }
  // Flat slips beneath the ship and the vaulted swimming passage.
  if(x< -60&&x> -112 && Math.abs(z)<23)
    y=mix(y,-13.15+.52*sin(x*.1-z*.32)+.32*cos(z*.84+x*.15),
      1-smooth(.80,1.83,((x+85)/15)**2+(z/11)**2));
  if(z>52&&z<119&&Math.abs(x)<25){
    const level=1-smooth(.83,1.54,(x/17)**2+((z-83)/19)**2);
    y=mix(y,-15.25+1.4*sin(z*.22+x*.16)+1.6*smooth(3.1,12.8,Math.abs(x))+.57*cos(x*.51-z*.39),level);
  }
  if(x>52&&x<144&&Math.abs(z)<59){
    const d=1-smooth(.48,1.27,((x-90)/36)**2+(z/49)**2);
    y=mix(y,-13.18+rolling*.56+shelf*1.66+.42*cos(z*.38+x*.49),d);
  }
  // Irregular weathered teeth frame a navigable surface layer everywhere.
  const worn=.31*sin(x*1.64+cos(z*2.03))+.24*sin(z*2.65+x*.84)+.17*cos(z*1.23-x*3.1);
  y+=worn*(.14+.86*shelf);
  y=-2.42-Math.log1p(Math.exp(-1.26*(y+2.42)))/1.26;
  if(raw)return y;
  y-=shelfDrop(a,b,x,z,r2,offshore,deep,wall);
  return withCoast(y,x,z,nearby);

}
function reefRock(x,z,y){
  if(y>=-2.41)return 0;
  return (1.-smooth(-4.5,-2.41,y))*clamp(.23+.73*sin(x*.256+z*.129+cos(z*.515))+.37*cos(z*.7-x*.318)+.10*sin(x*1.07+z*3.9)+smooth(-9,-4.9,y)*.4);
}
function region(x,z){
  const r=Math.hypot(x,z);
  if(r>48){
    const c=islandsNear(x,z,22)[0];
    if(c&&cayHeight(c,x,z)>-3.3)return 'Песчаный остров';
  }
  if(sinkhole(x,z)>8)return z>0?'Лазурная бездна':'Карстовый провал';
  if(r<43){
    if(Math.abs(z)<5&&Math.abs(x)<10)return 'Каменная арка';
    if(x>12&&z<2)return 'Сад ламинарий';
    if(z>22)return 'Бирюзовый пролив';
    return 'Тихая лагуна';
  }
  if(Math.abs(x+85)<23&&Math.abs(z)<23)return 'Затонувшая шхуна';
  if(Math.abs(x)<24&&z>58&&z<112)return 'Своды прилива';
  if(x>60&&x<125&&Math.abs(z)<47)return 'Изумрудный лес';
  if(Math.abs(x)<43&&z< -55&&z> -121)return 'Каменные отмели';
  if(Math.abs(z-149-8*sin(x*.042)-.17*x)<24)return 'Синий каньон';
  if(Math.abs(x+151-13*sin(z*.071))<24)return 'Западный разлом';
  if(z< -139&&Math.abs(x-13)<85)return 'Дымные ключи';
  if(x>92&&z< -55)return 'Жемчужные отмели';
  if(x< -53&&z< -45)return 'Сад медных вееров';
  if(r>181)return 'Дальний шельф';
  if(x>36&&z>35)return 'Коралловые террасы';
  if(x< -41&&z>30)return 'Багряный склон';
  if(r<66)return 'Край лагуны';
  return 'Открытое море';
}
// Padded tiles allow central differences to agree on shared edges. Keep data
// only for the player's neighbourhood; rebuilding a tile reproduces it exactly.
function outerBath(placed=null,source=null){
  const grids=new Map(), n=oceanSteps, w=n+3;
  function grid(cx,cz){
    const id=cx+cz*65536;
    const found=grids.get(id);
    if(found)return found;
    const Y=new Float32Array(w*w),nearby=placed||islandsNear(cx*16+8,cz*16+8,cayReach+13);
    const sand=nearby.length?new Uint8Array(w*w):null;
    if(sand||placed){
      for(let j=-1;j<=n+1;j++)for(let i=-1;i<=n+1;i++){
        const x=(cx*n+i)*oceanStep,z=(cz*n+j)*oceanStep,k=(j+1)*w+i+1;
        // Padded triangles use metres from the permanent ocean, even when
        // the temporary group overlaps the seam of the original lagoon.
        const bed=placed?source(x,z):outerBed(x,z,null);
        Y[k]=sand?withCoast(bed,x,z,nearby,sand,k,!!placed):bed;
      }
    }else{
      // Each 28-step tile has 31 samples per side. The three shared padded
      // rows/columns are precisely the same world points and Float32 values
      // in neighbouring open-water grids. Keep cays/overlay tiles on the
      // full path because their sand masks depend on their local island list.
      const adjoining=(x,z)=>{
        const g=grids.get(x+z*65536);
        return g&&g.cx===x&&g.cz===z&&!g.sand?g.Y:null;
      };
      const west=adjoining(cx-1,cz),east=adjoining(cx+1,cz),
        north=adjoining(cx,cz-1),south=adjoining(cx,cz+1);
      const x0=west?3:0,x1=east?n:w,j0=north?3:0,j1=south?n:w;
      if(north)Y.set(north.subarray(n*w));if(south)Y.set(south.subarray(0,3*w),n*w);
      for(let j=j0;j<j1;j++){
        const k=j*w,z=(cz*n+j-1)*oceanStep;
        if(west){Y[k]=west[k+n];Y[k+1]=west[k+n+1];Y[k+2]=west[k+n+2];}
        for(let i=x0;i<x1;i++)Y[k+i]=outerBed((cx*n+i-1)*oceanStep,z,null);
        if(east){Y[k+n]=east[k];Y[k+n+1]=east[k+1];Y[k+n+2]=east[k+2];}
      }
    }
    const data={cx,cz,Y,nearby,sand};
    grids.set(id,data);
    return data;
  }
  function floor(x,z,coverage=false){
    const cx=Math.floor(x/oceanSpan),cz=Math.floor(z/oceanSpan),u=(x-cx*oceanSpan)/oceanStep,v=(z-cz*oceanSpan)/oceanStep;
    const i=Math.min(n-1,Math.max(0,Math.floor(u))),j=Math.min(n-1,Math.max(0,Math.floor(v)));
    const q=i+1+(j+1)*w,dx=u-i,dz=v-j,g=grid(cx,cz),A=coverage?g.sand:g.Y;
    if(!A)return 0;
    return dx+dz<1 ? A[q]+(A[q+1]-A[q])*dx+(A[q+w]-A[q])*dz :
      A[q+w+1]+(A[q+w]-A[q+w+1])*(1-dx)+(A[q+1]-A[q+w+1])*(1-dz);
  }
  function trim(x,z){
    if(grids.size>270)for(const [id,b] of grids)if(Math.hypot((b.cx+.5)*oceanSpan-x,(b.cz+.5)*oceanSpan-z)>174)grids.delete(id);
  }
  function seabed(batch,cx,cz){
    const {Y:A,nearby,sand}=grid(cx,cz),col=[1,1,1];
    if(placed&&!sand.some(v=>v>0))return false;
    // The sand imprint system needs all triangle slots on dry tiles.
    // Underwater, omit cells fully hidden by the original seafloor.
    const trim=placed&&!A.some(v=>v>0);
    for(let j=0;j<=n;j++)for(let i=0;i<=n;i++){
      const x=(cx*n+i)*oceanStep,z=(cz*n+j)*oceanStep,q=i+1+(j+1)*w,y=A[q],dx=A[q-1]-A[q+1],dz=A[q-w]-A[q+w];
      const dy=2*oceanStep,f=1/Math.sqrt(dx*dx+dy*dy+dz*dz);
      const bowl=A[q-1]+A[q+1]+A[q-w]+A[q+w]-4*y,k=reefRock(x,z,y);
      let shadow=(1-.45*smooth(.22,1.82,bowl))*(1-.26*smooth(.26,1.1,(dx-dz)*f));
      // Broad contact and slanted penumbrae through the wreck and stone arch.
      if(x< -67&&x> -101&&Math.abs(z)<17){
        const qx=x+85,qz=z;
        const longitudinal=qx*.9323+qz*.36162,side=qz*.9323-qx*.36162;
        const body=((longitudinal-.5)/11.9)**2+((side+1.6)/4.73)**2;
        const keel=(longitudinal/11.5)**2+(side/3.18)**2;
        shadow*=1-.58*(1-smooth(.11,1.28,body));
        shadow*=1-.47*(1-smooth(.05,1.25,keel));
      }else if(Math.abs(x)<22&&z>63&&z<101){
        const d=(z-74-x*.13)*.46;
        const gate=1-smooth(.03,1.21,((x-4)/9.56)**2+d*d);
        shadow*=1-.42*gate;
      }
      const bank=sand?sand[q]/255:0;
      const grain=mix(.88+.065*sin(x*.41+z*.58)+.088*cos(z*.16-x*.271)+.046*cos(z*1.49+x*.97),
                      .90+.023*cos(z*.23-x*.34)+.019*sin(z*1.52+x*.91),bank);
      // Gentle depth tint, not a contour line across the rolling shelf.
      const shade=smooth(-19,-30,y);
      col[0]=1-.18*shade;col[1]=1-.05*shade;col[2]=1+.03*shade;
      if(y>-.35)for(const island of nearby){
        shadow*=palmShadow(island,x,z);
      }
      const kind=clamp(k+.68*(1-dy*f))*(1-bank);
      const a=batch.add(x,y,z,dx*f,dy*f,dz*f,col,grain,kind,shadow,-bank);
      if(i&&j&&(!trim||sand[q]||sand[q-w]||sand[q-1]||sand[q-w-1]))
        batch.i.push(a-n-2,a-1,a-n-1,a-1,a,a-n-1);
    }
    // The palm and brush live in the same streamed GPU batch as their
    // patch of sand. No extra draw call, texture, collider or frame loop.
    if(placed){
      for(const c of placed)if(Math.floor(c.x/16)===cx&&Math.floor(c.z/16)===cz)plantCay(batch,c,floor);
    }else{
      const owner=cayAt(cx,cz);
      if(owner)plantCay(batch,owner,floor);
    }
    return true;
  }
  return {floor,seabed,trim};
}

// A single replaceable cluster, owned by this scene. Reuse the offshore
// tessellation and foliage batches even inside the static home lagoon.
// Sampling the same triangles for rendering and contact prevents a lip
// at a grid boundary or an invisible beach after moving the cluster.
function makeTestIslets(T,scene,mat,shore,placed){
  const tiles=new Map();
  let shelf=null,site=null;
  function clear(){
    if(!shelf)return;
    for(const bed of tiles.values()){
      api.beach?.unbind(bed,true);
      scene.remove(bed);bed.geometry.dispose();
    }
    tiles.clear();placed.length=0;shelf=site=null;
    shore.origin.set(-1e9,-1e9);
  }
  function place(x,z,yaw,depthHint){
    if(![x,z,yaw].every(Number.isFinite)||Math.max(Math.abs(x),Math.abs(z))>786660)return false;
    if(site&&site.x===x&&site.z===z&&site.yaw===yaw&&site.depthHint===depthHint)return true;
    clear();site={x,z,yaw,depthHint};
    const a=cos(yaw),b=sin(yaw);
    for(const [k,u,v] of [[0,0,0],[1,-16.6,12.4],[2,16.3,14.1]]){
      const base=palmKeys[k],src=cayAt(Math.floor(base.x/16),Math.floor(base.z/16));
      const angle=base.angle-yaw,c={...src,test:true,x:x+a*u+b*v,z:z-b*u+a*v,angle,c:cos(angle),s:sin(angle)};
      const move=p=>({...p,x:c.x+a*(p.x-src.x)+b*(p.z-src.z),z:c.z-b*(p.x-src.x)+a*(p.z-src.z)});
      const p=src.palm;
      c.palm={...move(p),dx:a*p.dx+b*p.dz,dz:a*p.dz-b*p.dx};
      c.tufts=src.tufts.map(move);
      placed.push(c);
    }
    if(Number.isFinite(depthHint)){
      placed[0].apron=clamp(2.12-depthHint,2.1,42);
    }else{
      // Cover both halves of the 0.57 m contact cell and the subpixel
      // uncertainty of a quantised lobby bearing. Even in a trench the
      // guard lies under every terrain vertex touching the caller.
      const i=Math.floor((x-b*10)/oceanStep),j=Math.floor((z-a*10)/oceanStep);
      let deep=0;
      for(let iz=j-1;iz<=j+2;iz++)for(let ix=i-1;ix<=i+2;ix++)
        deep=Math.max(deep,-api.ground(ix*oceanStep,iz*oceanStep));
      placed[0].apron=(deep+.3)*1.18;
    }
    shelf=outerBath(placed,api.ground);
    const visited=new Set();
    for(const c of placed){
      for(let j=Math.floor((c.z-cayReach)/16);j<=Math.floor((c.z+cayReach)/16);j++)
        for(let i=Math.floor((c.x-cayReach)/16);i<=Math.floor((c.x+cayReach)/16);i++){
          const key=i+j*131072;
          if(visited.has(key))continue;
          const dx=Math.max(0,Math.abs(c.x-i*16-8)-8),dz=Math.max(0,Math.abs(c.z-j*16-8)-8);
          if(dx*dx+dz*dz>=cayReach*cayReach)continue;
          visited.add(key);
          const batch=new Batch();
          if(!shelf.seabed(batch,i,j))continue;
          const bed=batch.build(T,mat,true);
          bed.name='Островки · песок и пальмы';bed.renderOrder=-1;bed.geometry.computeBoundingBox();
          api.beach?.bind(bed,i,j,true);
          tiles.set(key,bed);scene.add(bed);
        }
    }
    shore.origin.set(-1e9,-1e9);
    return true;
  }
  function floor(x,z,coverage=false){
    const empty=coverage?0:-256;
    if(!shelf||Math.max(Math.abs(x-site.x),Math.abs(z-site.z))>cayReach+23)return empty;
    return tiles.has(Math.floor(x/16)+Math.floor(z/16)*131072)?shelf.floor(x,z,coverage):empty;
  }
  shore.placedFloor=floor;
  function zone(x,z){return shelf&&floor(x,z)>-3.3?'Песчаный остров':region(x,z);}
  function update(eye,reach){
    if(shelf)for(const bed of tiles.values())bed.visible=bed.geometry.boundingBox.distanceToPoint(eye)<reach;
  }
  const api={place,clear,floor,zone,update,beach:null,ground:null};
  return api;
}

function bathymetry(){
  const size=224,W=size+1,step=128/size,r=rng(74873);
  const Y=new Float32Array(W*W), M=new Float32Array(W*W);
  const mesas=shoals.slice(),nearby=islandsNear(0,0,118);
  for(let i=0;i<36;i++){
    const a=tau*i/36,t=r(39.,54.);
    mesas.push([cos(a)*t,sin(a)*t,r(6.,10.),r(6.,11.),r(-10.,-3.9),r(-1,1)]);
  }
  const transforms=mesas.map(([x,z,w,d,h,a])=>[x,z,w,d,h,sin(a),cos(a)]);
  for(let j=0;j<=size;j++)for(let i=0;i<=size;i++){
    const x=i*step-64,z=j*step-64;
    const wx=x+.72*sin(z*.44+x*.21)+.36*sin(x*1.33-z*.71)+.18*sin(3.6*x+1.2*z);
    const wz=z+.54*cos(x*.66-z*.22)+.32*sin(z*1.51+x*.87)+.14*cos(1.34*x+4.53*z);
    const base=-13.8+.38*sin(x*.12+z*.16)+.25*cos(z*.24-x*.124)+.16*sin(z*.49+x*.41)
      +4.23*Math.exp(-((x/22)**2+((z+15)/22)**2))+1.02*Math.exp(-((x/14)**2+(z/22.)**2));
    let y=base, rock=0;
    for(const [cx,cz,rx,rz,h,s,c] of transforms){
      const dx=wx-cx,dz=wz-cz;
      if(Math.abs(dx)>14||Math.abs(dz)>14)continue;
      const q=((dx*c+dz*s)/(rx*1.20))**2+((dz*c-dx*s)/(rz*1.20))**2;
      if(q>1.5)continue;
      const w=(1.-smooth(.0,1.5,q))**1.28;
      const rise=Math.min(2.38,Math.max(0,(h-base)*.25));
      const candidate=base+rise*w;
      if(candidate>y){y=candidate;rock=smooth(.23,.92,w)*.74}
    }
    const rough=.14*sin(x*1.34+cos(z*2.3))+.095*sin(z*2.3+x*.83)+r(-.080,.080);
    const n=i+j*W;
    Y[n]=y+rock*rough+r(-.026,.026);
    M[n]=clamp(rock+.16*rough);
    const fade=smooth(45,61,Math.hypot(x,z));
    if(fade>0){
      Y[n]=mix(Y[n],outerBed(x,z,null,true),fade);
      M[n]=mix(M[n],reefRock(x,z,Y[n]),fade);
    }
    const archChannel=1.24*(1-smooth(.4,1.35,(x/4.8)**2+(z/5.4)**2));
    Y[n]=withCoast(Y[n]-sinkhole(x,z)-archChannel,x,z,nearby);
    M[n]*=1-smooth(-4.5,-2.41,Y[n]);
  }
  // Split each quad along the actual mesh diagonal; no camera/terrain disagreement.
  function sample(a,x,z){
    const u=clamp((x+64)/step,0,size-.00001),v=clamp((z+64)/step,0,size-.00001);
    const i=u|0,j=v|0,q=i+j*W,dx=u-i,dz=v-j;
    return dx+dz<1?a[q]+(a[q+1]-a[q])*dx+(a[q+W]-a[q])*dz:
      a[q+W+1]+(a[q+W]-a[q+W+1])*(1-dx)+(a[q+1]-a[q+W+1])*(1-dz);
  }
  return {size,W,step,Y,M,mesas,ground:(x,z)=>sample(Y,x,z),kind:(x,z)=>sample(M,x,z)};
}

class Batch{
  constructor(){
    this.p=[];this.n=[];this.c=[];this.k=[];this.hard=[];this.layers=[[],[],[],[]];this.i=this.layers[0];
  }
  add(x,y,z,nx,ny,nz,c,gain=1,kind=2,ao=1,sway=0){
    const a=this.p.length/3;
    this.p.push(x,y,z); this.n.push(nx,ny,nz);
    this.c.push(c[0]*gain,c[1]*gain,c[2]*gain);this.k.push(kind,ao,sway);
    return a;
  }
  join(a,b,n){
    for(let q=0;q<n;q++){
      const t=(q+1)%n;
      this.i.push(a+q,b+q,a+t,a+t,b+q,b+t);
    }
  }
  cap(a,b,n){
    for(let q=0;q<n;q++)this.i.push(a+q,b,a+(q+1)%n);
  }
  build(T,material,bed=false){
    const g=new T.BufferGeometry();
    for(const [key,arr] of [['position',this.p],['normal',this.n],['ink',this.c],['kind',this.k]])
      g.setAttribute(key,new T.Float32BufferAttribute(arr,3));
    let total=0;
    const cut=this.layers.map(a=>total+=a.length);
    g.userData.cut=cut;
    const Index=this.p.length/3>65535?Uint32Array:Uint16Array;
    const index=new Index(total);
    const band=new Uint8Array(this.p.length/3);
    let offset=0;
    for(let j=0;j<this.layers.length;j++){
      const layer=this.layers[j];
      index.set(layer,offset);offset+=layer.length;
      if(!bed)for(let k=0;k<layer.length;k++)band[layer[k]]=j+1;
    }
    g.setAttribute('band',new T.BufferAttribute(band,1));
    g.setIndex(new T.BufferAttribute(index,1));g.computeBoundingSphere();this.layers=null;
    this.p=this.n=this.c=this.k=this.i=null;
    const mesh=new T.Mesh(g,material);
    if(!bed)mesh.onBeforeRender=bindDetailLevel;
    // Collider records retain this tiny reveal state, never the full batch.
    if(this.coralLOD)mesh.userData=this.coralLOD;
    return mesh;
  }
}

// Keep the shared reef material: one byte per vertex labels its detail tier.
// Only a single tier transitions at a time. Boundaries are metres from a
// patch, never tied to tile creation time or to a particular frame rate.
function bindDetailLevel(renderer,scene,camera,geometry,material){
  const u=material.uniforms?.uReveal;
  if(u&&u.value!==this.userData.reveal){
    u.value=this.userData.reveal??4;material.uniformsNeedUpdate=true;
  }
}
const homeTiers=[[43,23,15,0],[55,38,30,23]];
const outerTiers=[[46,28,18,0],[59,40,30,20]];
function showGarden(m,eye,tiers,extra){
  const g=m.geometry,s=g.boundingSphere;
  let d=s.center.distanceTo(eye);
  if(s.radius>17.5){
    if(!g.boundingBox)g.computeBoundingBox();
    d=g.boundingBox.distanceToPoint(eye)+4;
  }
  // Only extend the cheapest layer (large silhouettes). Small polyps and
  // close-up details keep their original budget on both quality settings.
  const edge=tiers[0]+extra;
  m.visible=d<edge;
  if(!m.visible){m.userData.reveal=0;return;}
  const k=d<tiers[3]?3:d<tiers[2]?2:d<tiers[1]?1:0;
  m.userData.reveal=k+smooth(0,k===0?10+extra*.5:5,(k===0?edge:tiers[k])-d);
  g.setDrawRange(0,g.userData.cut[k]);
}

function buildWorld(T,scene,sun,mat,kelp,tests){
  let rand=rng(3810016);const pick=a=>a[Math.floor(rand()*a.length)],angle=()=>rand(0,tau);
  const {size,W,step,Y,M,mesas,ground:home,kind:homeKind}=bathymetry(), O=new Batch(), white=[1,1,1];
  const beach=makeBeachSand(T);
  Object.assign(mat.uniforms,beach.uniforms);
  tests.beach=beach;
  const outside=outerBath();
  const ground=(x,z)=>Math.abs(x)<64&&Math.abs(z)<64?home(x,z):outside.floor(x,z);
  tests.ground=ground;
  // The streamed habitat always roots itself on the permanent seabed;
  // only swimmers and the surface sampler use the temporary overlay.
  const contactGround=(x,z)=>{
    const y=Math.max(ground(x,z),tests.floor(x,z));
    return y>0?y+beach.delta(x,z):y;
  };
  const diffuse=512,shadow=new Uint8Array(diffuse*diffuse*4).fill(255),shadeMap=tex(T,shadow,diffuse,false);
  mat.uniforms.shadowAtlas.value=shadeMap;
  const ig=diffuse/128;
  function imprint(x,z,w,d,amount){
    const u=(x+64)*ig,v=(z+64)*ig,a=Math.ceil(w*ig),b=Math.ceil(d*ig);
    for(let i=Math.max(0,(u|0)-a);i<=Math.min(diffuse-1,(u|0)+a);i++)
      for(let j=Math.max(0,(v|0)-b);j<=Math.min(diffuse-1,(v|0)+b);j++){
        const q=((i+.5-u)/(ig*w))**2+((j+.5-v)/(ig*d))**2;
        if(q<1){
          const index=(i+j*diffuse)*4;
          shadow[index]=Math.max(58,shadow[index]*(1.-amount*(1.-smooth(0,1,q))));
        }
      }
  }
  const sunX=sun.x/sun.y,sunZ=sun.z/sun.y;
  for(let j=0;j<=size;j++)for(let i=0;i<=size;i++){
    const index=i+j*W,x=i*step-64,z=j*step-64,y=Y[index];
    const dx=Y[i>0?index-1:index]-Y[i<size?index+1:index];
    const dz=Y[j>0?index-W:index]-Y[j<size?index+W:index];
    const ny=2*step,q=1/Math.sqrt(dx*dx+dz*dz+ny*ny);
    let blocked=0;
    for(let s=.7;s<13;s+=.73){
      const h=ground(x+s*sunX,z+s*sunZ)-y;
      blocked=Math.max(blocked,smooth(-.25,.7,(h-s)/s));
    }
    const bowl=ground(x+1.6,z)+ground(x-1.6,z)+ground(x,z+1.6)+ground(x,z-1.6)-4*y;
    const ao=(1.-.55*blocked)*(1.-.47*smooth(.15,5.,bowl));
    O.add(x,y,z,dx*q,ny*q,dz*q,white,1,clamp(M[index]+.7*(1-ny*q)),ao);
    if(i&&j)O.i.push(index-W-1,index-1,index-W,index-1,index,index-W);
  }
  // Share terrain vertices; separate index tiles allow the frustum to
  // reject whole stretches behind the camera, also on software renderers.
  const terrain=O.build(T,mat,true),terrainTiles=[];
  const width=size/4;
  for(let row=0;row<4;row++)for(let col=0;col<4;col++){
    const indices=new Uint16Array(width*width*6),t=new T.BufferGeometry();
    for(let z=0;z<width;z++){
      const start=((row*width+z)*size+col*width)*6;
      indices.set(terrain.geometry.index.array.subarray(start,start+width*6),z*width*6);
    }
    t.setIndex(new T.BufferAttribute(indices,1));
    for(const k in terrain.geometry.attributes)t.setAttribute(k,terrain.geometry.attributes[k]);
    // The central tiles share attributes; fitting all attributes here would
    // give every tile the bounds of the entire lagoon. Include only its rows.
    let bottom=Infinity,top=-Infinity;
    for(let j=row*width;j<=(row+1)*width;j++)for(let i=col*width;i<=(col+1)*width;i++){
      const y=Y[j*W+i];bottom=Math.min(bottom,y);top=Math.max(top,y);
    }
    t.boundingSphere=new T.Sphere(new T.Vector3(col*32-48,(top+bottom)*.5,row*32-48),
      Math.sqrt(512+(top-bottom)**2*.25)+.05);
    const mesh=new T.Mesh(t,mat);mesh.name='Риф · песчаные протоки';
    scene.add(mesh);terrainTiles.push(mesh);
  }
  // Batched by cell. Static detail can be culled without thousands of scene objects.
  const cells=new Map(),tileWidth=12;
  function cell(x,z){
    const a=Math.floor(x/tileWidth),b=Math.floor(z/tileWidth),id=a+128*b;
    if(!cells.has(id))cells.set(id,new Batch());
    return cells.get(id);
  }
  const obstacles=new Map(),corals=new Map(),coralUnit=2.5,coralStride=2097152;
  // Rubble was decorative in free swim. For hide-and-seek index the same
  // triangles that are drawn, rather than adding oversized invisible spheres.
  const rocksByCell=new Map(),rockCell=2;
  const rockKey=(i,j)=>i+j*4194304;
  function installHideRocks(batch){
    const handles=[];
    for(const r of batch.hideRocks??[]){
      r.lod=(batch.coralLOD??={reveal:4});
      for(let j=Math.floor(r.z0/rockCell);j<=Math.floor(r.z1/rockCell);j++){
        for(let i=Math.floor(r.x0/rockCell);i<=Math.floor(r.x1/rockCell);i++){
          const k=rockKey(i,j);let set=rocksByCell.get(k);
          if(!set)rocksByCell.set(k,set=new Set());
          set.add(r);handles.push([k,r]);
        }
      }
    }
    return handles;
  }
  function hideRockTop(x,z,atY=-Infinity){
    const rocks=rocksByCell.get(rockKey(Math.floor(x/rockCell),Math.floor(z/rockCell)));
    let top=-Infinity;
    if(rocks)for(const r of rocks){
      if(r.lod.reveal<=r.band+.35||atY>r.y1||x<r.x0||x>r.x1||z<r.z0||z>r.z1)continue;
      const b=r.faces;
      for(let i=0;i<b.length;i+=11){
        const dx=x-b[i],dz=z-b[i+1];
        if(Math.abs(dx)>b[i+9]||Math.abs(dz)>b[i+10])continue;
        const u=dx*b[i+3]+dz*b[i+4],v=dx*b[i+5]+dz*b[i+6];
        if(u>=-1e-6&&v>=-1e-6&&u+v<=1.000001)top=Math.max(top,b[i+2]+u*b[i+7]+v*b[i+8]);
      }
    }
    return top;
  }
  function captureHideRock(batch,from,start){
    const p=batch.p,ind=batch.i,faces=[];
    let x0=Infinity,z0=Infinity,x1=-Infinity,z1=-Infinity,y1=-Infinity;
    for(let i=start*3;i<p.length;i+=3){
      x0=Math.min(x0,p[i]);x1=Math.max(x1,p[i]);z0=Math.min(z0,p[i+2]);z1=Math.max(z1,p[i+2]);y1=Math.max(y1,p[i+1]);
    }
    for(let i=from;i<ind.length;i+=3){
      const a=ind[i]*3,b=ind[i+1]*3,c=ind[i+2]*3;
      const ux=p[b]-p[a],uz=p[b+2]-p[a+2],vx=p[c]-p[a],vz=p[c+2]-p[a+2],d=ux*vz-uz*vx;
      if(Math.abs(d)<1e-9)continue;
      faces.push(p[a],p[a+2],p[a+1],vz/d,-vx/d,-uz/d,ux/d,p[b+1]-p[a+1],p[c+1]-p[a+1],
        Math.max(Math.abs(ux),Math.abs(vx)),Math.max(Math.abs(uz),Math.abs(vz)));
    }
    (batch.hideRocks??=[]).push({x0,x1,z0,z1,y1,faces:new Float64Array(faces),band:batch.layers.indexOf(ind)});
  }
  const coralKey=(x,z)=>x+z*coralStride;
  // The swimmer already has multiple body probes. Keep only the inner, rigid
  // tissue of each branch. Soft rims, tapered tips and gaps are not walls.
  function hardTube(batch,x,y,z,X,Y,Z,r,end){
    const dx=X-x,dy=Y-y,dz=Z-z;
    batch.hard.push({x,y,z,dx,dy,dz,inv:1/Math.max(.000001,dx*dx+dy*dy+dz*dz),r,end,
      lo:Math.min(y,Y)-r,hi:Math.max(y,Y)+r,band:batch.layers.indexOf(batch.i)});
  }
  function hardPlate(batch,x,y,z,r,h,base,n){
    // Sample the same uneven rim as the mesh. The rigid part of each cup
    // slopes up from its actual base; don't fill above it with a cylinder.
    const rim=new Float32Array(n*2);
    batch.hard.push({x,y,z,dx:0,dz:0,r,base,top:.13*h,rim,lo:y+Math.min(base,0),
      hi:y+.42*h,band:batch.layers.indexOf(batch.i)});
    return rim;
  }
  function installCoral(batch,removable=false){
    const handles=[];
    for(const s of batch.hard){
      s.lod=(batch.coralLOD??={reveal:4});
      const {x,z,dx,dz,r}=s, extra=r+.09;
      for(let j=Math.floor((Math.min(z,z+dz)-extra)/coralUnit);j<=Math.floor((Math.max(z,z+dz)+extra)/coralUnit);j++){
        for(let i=Math.floor((Math.min(x,x+dx)-extra)/coralUnit);i<=Math.floor((Math.max(x,x+dx)+extra)/coralUnit);i++){
          const k=coralKey(i,j);let bucket=corals.get(k);
          if(!bucket)corals.set(k,bucket=new Set());
          bucket.add(s);
          if(removable)handles.push([k,s]);
        }
      }
    }
    batch.hard.length=0;
    return handles;
  }
  function removeCoral(handles){
    if(handles)for(const [k,s] of handles){const a=corals.get(k);a?.delete(s);if(a?.size===0)corals.delete(k);}
  }
  function coralBlocked(x,y,z,pad=.14){
    const bucket=corals.get(coralKey(Math.floor(x/coralUnit),Math.floor(z/coralUnit)));
    if(!bucket)return false;
    // In economy mode the last tier is never drawn. A culled coral must
    // never obstruct the player; the same holds while a tier fades away.
    const margin=Math.min(.08,Math.max(0,pad)*.45);
    for(const s of bucket){
      if(y<s.lo-margin||y>s.hi+margin||s.lod.reveal<=s.band+.35)continue;
      const ax=x-s.x,ay=y-s.y,az=z-s.z;
      if(s.rim){
        const d2=ax*ax+az*az;
        if(d2>(s.r+margin)**2)continue;
        const n=s.rim.length/2,a=Math.atan2(az,ax),u=(a<0?a+tau:a)*n/tau;
        const i=(u|0)%n,j=(i+1)%n,f=u-(u|0);
        const radius=mix(s.rim[2*i],s.rim[2*j],f),d=Math.sqrt(d2);
        if(d>radius*.79+margin)continue;
        const lip=mix(s.rim[2*i+1],s.rim[2*j+1],f),t=Math.min(.79,d/radius);
        if(ay>=mix(s.base,lip,t)-margin&&ay<=mix(s.top,lip,t)+margin)return true;
      }else{
        const t=clamp((ax*s.dx+ay*s.dy+az*s.dz)*s.inv);
        const rad=mix(s.r,s.end,t);
        if((ax-s.dx*t)**2+(ay-s.dy*t)**2+(az-s.dz*t)**2<(rad+Math.min(margin,rad*.9))**2)return true;
      }
    }
    return false;
  }
  function mark(x,y,z,rx,rz,h){
    for(let i=Math.floor((x-rx)/4);i<=Math.floor((x+rx)/4);i++)for(let j=Math.floor((z-rz)/4);j<=Math.floor((z+rz)/4);j++){
      const id=i+128*j;
      if(!obstacles.has(id))obstacles.set(id,[]);
      obstacles.get(id).push([x,z,rx,rz,y,h]);
    }
  }
  function raisedHeight(x,z,y){
    const nearby=obstacles.get(Math.floor(x/4)+128*Math.floor(z/4));
    if(nearby)for(const [cx,cz,w,d,base,h] of nearby){
      const r=((x-cx)/w)**2+((z-cz)/d)**2;
      if(r<1)y=Math.max(y,base+h*(1.-.56*r*r));
    }
    return y;
  }
  function height(x,z){return raisedHeight(x,z,contactGround(x,z));}
  function sandAt(x,z){
    const y=contactGround(x,z);
    if(raisedHeight(x,z,y)>y+.09)return 0;
    const overlay=tests.floor(x,z)>=y,local=Math.abs(x)<64&&Math.abs(z)<64;
    const bank=(overlay?tests.floor(x,z,true):local?0:outside.floor(x,z,true))/255;
    const bedRock=local&&!overlay?homeKind(x,z):reefRock(x,z,y);
    const gx=contactGround(x-oceanStep,z)-contactGround(x+oceanStep,z),gz=contactGround(x,z-oceanStep)-contactGround(x,z+oceanStep);
    const up=1/Math.sqrt(1+(gx*gx+gz*gz)/(4*oceanStep*oceanStep));
    return 1-smooth(.10,.89,clamp(bedRock+.70*(1-up))*(1-bank));
  }
  function canSwim(x,y,z,coralPad=.14,groundGap=.50){
    if(!(y>height(x,z)+groundGap)||hitLandmark(x,y,z)||coralBlocked(x,y,z,clamp(coralPad,0,.45)))return false;
    if(Math.abs(z)<2.35&&y>archBase-.4){
      const radial=Math.hypot(x,(y-archBase)*archRatio);
      if(((radial-archSpan)/1.71)**2+((z-.21*sin(x*.6))/2.05)**2<1.)return false;
    }
    return true;
  }

  // The Natural Bridge. A continuous ring with a vaulted opening; both faces
  // have real geometry and the swim test keeps the inside of the arch free.
  const ledges=[];
  {
    const b=cell(0,0),sides=22,steps=62;
    let prev;
    for(let i=0;i<=steps;i++){
      const a=Math.PI*i/steps,ca=cos(a),sa=sin(a),start=b.p.length/3;
      for(let k=0;k<sides;k++){
        const v=tau*k/sides,cv=cos(v),sv=sin(v);
        const r=1+.095*sin(7*v+9*a)+.096*cos(21*a-2*v)+rand(-.076,.076);
        const x=ca*(archSpan+archTube*cv*r),y=archBase+sa*(archRise+1.03*cv*r),z=sv*r*1.47+.21*sin(x*.6);
        b.add(x,y,z,ca*cv,sa*cv,sv,white,rand(.84,1.22),1,.67+.33*sa*cv);
        if(sa*cv>.47&&rand()<.41)ledges.push([x,y-.085,z,rand(.35,.89)]);
      }
      if(i)b.join(prev,start,sides);
      prev=start;
      const aY=archBase+archRise*sa,x=ca*archSpan,s=Math.max(0,aY-ground(x,0));
      if(i%3===0)imprint(x-s*sunX,-s*sunZ,1.88,2.32,.27);
    }
  }
  const rockPalette=[0xeadbbe,0xccc299,0xb6ae8b,0xe0b2a3,0xe0dbce].map(rgb);
  // At close range clusters of limpet shells project from the stone itself.
  // Each foot is assembled on one actual rock triangle, not a loose height
  // query, so projecting ledges and steep outcrops can carry them as well.
  const shellRand=rng(741985),shellTint=[0xc4a987,0xe1c6ad,0xa49b84,0xc1b898].map(rgb);
  function encrust(b,from,to){
    if(shellRand()>.42)return;
    const i=b.i,j=from+3*Math.floor(shellRand(.34,.81)*(to-from)/3);
    const va=i[j]*3,vb=i[j+1]*3,vc=i[j+2]*3,p=b.p;
    const x=p[va],y=p[va+1],z=p[va+2];
    const ax=p[vb]-x,ay=p[vb+1]-y,az=p[vb+2]-z;
    const bx=p[vc]-x,by=p[vc+1]-y,bz=p[vc+2]-z;
    let nx=ay*bz-az*by,ny=az*bx-ax*bz,nz=ax*by-ay*bx;
    const size=Math.hypot(nx,ny,nz),len=Math.hypot(ax,ay,az);
    if(size<.038||len<.07)return;
    const inv=(nx*b.n[va]+ny*b.n[va+1]+nz*b.n[va+2]<0?-1:1)/size;
    nx*=inv;ny*=inv;nz*=inv;
    const ux=ax/len,uy=ay/len,uz=az/len;
    const vx=ny*uz-nz*uy,vy=nz*ux-nx*uz,vz=nx*uy-ny*ux;
    const t=shellRand(.18,.44),s=shellRand(.18,.42),ox=x+t*ax+s*bx,oy=y+t*ay+s*by,oz=z+t*az+s*bz;
    const col=shellTint[Math.floor(shellRand(0,4))],r0=clamp(Math.sqrt(size)*shellRand(.048,.088),.018,.051),n=6;
    b.i=b.layers[3];
    const count=2+Math.floor(shellRand(0,4)),yaw=shellRand(0,tau);
    for(let k=0;k<count;k++){
      const shift=k?r0*shellRand(1.45,2.3):0;
      const su=cos(yaw+k*2.4)*shift,sv=sin(yaw+k*2.4)*shift;
      const rx=ox+ux*su+vx*sv,ry=oy+uy*su+vy*sv,rz=oz+uz*su+vz*sv;
      const radius=k?r0*shellRand(.48,.81):r0,h=radius*shellRand(.74,1.43);
      let start=null;
      for(const [level,w,g] of [[-.33,1.09,.49],[.81,.58,1.21],[.89,.33,1.61]]){
        const prev=b.p.length/3;
        for(let l=0;l<n;l++){
          const a=l*tau/n+yaw,co=cos(a),si=sin(a);
          const dx=ux*co+vx*si,dy=uy*co+vy*si,dz=uz*co+vz*si;
          const v=radius*w,flat=level>.86?.88:.31;
          b.add(rx+dx*v+nx*h*level,ry+dy*v+ny*h*level,rz+dz*v+nz*h*level,
            nx*flat+dx*(1-flat),ny*flat+dy*(1-flat),nz*flat+dz*(1-flat),col,g,4);
        }
        if(start!==null)b.join(start,prev,n);
        start=prev;
      }
      b.cap(start,b.add(rx+nx*h*.31,ry+ny*h*.31,rz+nz*h*.31,nx,ny,nz,col,.038,4),n);
    }
  }
  function boulder(x,y,z,w,h,d,large){
    const b=cell(x,z),sides=large?9:6,phase=angle(),stone=pick(rockPalette);
    b.i=b.layers[large?0:3];
    const before=b.i.length;
    const slope=large?0:Math.max(Math.abs(ground(x+w,z)-ground(x-w,z)),Math.abs(ground(x,z+d)-ground(x,z-d)));
    const rings=large?[[0,.78],[.46,1],[.78,.83],[.92,.49]]:[[0,.84],[.64,1]];
    let prev;
    const tilt=rand(-.16,.16),ax=rand(-.12,.12);
    for(const [ty,rad] of rings){
      const base=b.p.length/3;
      for(let i=0;i<sides;i++){
        const a=phase+tau*i/sides,c=cos(a),s=sin(a),r=rad*rand(.84,1.13);
        const px=x+w*(c*r+ty*tilt),pz=z+d*(s*r+ty*ax);
        let py=y+h*(ty+rand(-.07,.07));
        if(ty===0)py=Math.max(py-.43*h,Math.min(py,ground(px,pz)-.036));
        b.add(px,py,pz,c*rad,(ty-.28)*1.41,s*rad,stone,rand(.94,1.37),1,.52+ty*.45);
      }
      if(prev!==undefined)b.join(prev,base,sides);
      prev=base;
    }
    b.cap(prev,b.add(x+w*tilt,y+h,z+d*ax,0,1,0,stone,1.13,1),sides);
    if(!large&&slope>Math.max(w,d)*1.88)b.i.length=before;
    if(large){
      encrust(b,before,b.i.length);
      imprint(x-.26*h*sunX,z-.26*h*sunZ,w*1.4,d*1.35,.63);
      if(h>.64)mark(x,y,z,w,d,h);
      if(y+h< -2.35)ledges.push([x+w*tilt,y+h-.067,z+d*ax,Math.min(w,d)]);
    }
  }
  for(let j=0;j<mesas.length;j++){
    const [cx,cz,w,d]=mesas[j];
    const far=j>=shoals.length;
    for(let i=0;i<(far?8:24);i++){
      const a=angle(),r=Math.sqrt(rand())*1.16;
      const x=cx+w*r*cos(a),z=cz+d*r*sin(a),y=ground(x,z);
      const rad=rand(.28,1.02),h=Math.min(rand(.33,.86)*rad,-2.4-y);
      if(h>.16)boulder(x,y-h*.39,z,rad,h,rad*rand(.72,1.17),true);
    }
  }
  for(let i=0;i<1880;i++){
    const [cx,cz,w,d]=pick(shoals),a=angle(),r=rand(.72,1.42);
    const x=cx+w*r*cos(a),z=cz+d*r*sin(a),y=ground(x,z);
    const rad=.047+rand()**2*.32,h=rad*rand(.49,1.03);
    boulder(x,y-h*.3,z,rad,h,rad*rand(.72,1.17),false);
  }

  const antlerInk=[0xff885e,0xd2679d,0xd3a5fd,0xef9d45,0xffcb7f,0xd54c56,0xe37d89].map(rgb);
  const plateInk=[0xbe4137,0xd45768,0xe67145,0xeca642,0xb5638d,0x9d83bf,0x95b763].map(rgb);
  const tubeInk=[0xe85630,0xee841e,0xeebd3e,0xa163b5,0xd7777d].map(rgb);
  const weedInk=[0x6f9d4e,0x679d38,0x9aac48,0x539863,0x6faf5b,0x6b9858].map(rgb);

  // A strand has a small amount of sway at its tip, so all its forked vertices
  // inherit the same current phase. These are real tubes, not alpha cards.
  function stalk(b,x,y,z,x1,y1,z1,r,s,c,end,tip,light=1,hard=false){
    if(hard)hardTube(b,x,y,z,x1,y1,z1,r*.67,s*.67);
    const w=x1-x,v=y1-y,u=z1-z,h=Math.hypot(w,u)||1,len=Math.hypot(w,v,u)||1;
    const ax=u/h,az=-w/h,bx=-w*v/(len*h),by=h/len,bz=-u*v/(len*h);
    const first=b.p.length/3,n=r>.081?5:4;
    for(let k=0;k<2;k++)for(let i=0;i<n;i++){
      const a=tau*i/n+.4,co=cos(a),si=sin(a),nx=ax*co+bx*si,ny=by*si,nz=az*co+bz*si;
      const rad=k?s:r;
      b.add((k?x1:x)+rad*nx,(k?y1:y)+rad*ny,(k?z1:z)+rad*nz,nx,ny,nz,k?end:c,light*(k?1.12:.82),2);
    }
    b.join(first,first+n,n);
    if(tip)b.cap(first+n,b.add(x1+s*w/len,y1+s*v/len,z1+s*u/len,w,v,u,end,1.3),n);
  }
  function antler(b,x,y,z,h,flat){
    const base=pick(antlerInk),iv=tint(base,ivory,rand(.38,.80));
    const a=angle(),dx=cos(a),dz=sin(a),s0=rand(.05,.15)*h;
    const ax=x+dx*s0,az=z+dz*s0;
    stalk(b,x,y-.045,z,ax,y+h*.29,az,.098*h,.055*h,base,base,false,.71,true);
    const count=flat?7:6;
    for(let i=0;i<count;i++){
      const phi=tau*i/count+a+rand(-.31,.31),span=h*rand(.25,.55);
      const bx=ax+(flat?dx*(i/(count-1)-.5)*1.3*h:cos(phi)*span);
      const bz=az+(flat?dz*(i/(count-1)-.5)*1.3*h:sin(phi)*span);
      const by=y+h*rand(.50,.79);
      stalk(b,ax,y+h*.25,az,bx,by,bz,h*.055,h*.034,base,base,false,1,true);
      for(let j=-1;j<=1;j++){
        const t=j===0?.99:rand(.63,.98),sp=h*rand(.099,.19)*j,a2=flat?a+rand(-.3,.3):phi+1.42;
        const tx=bx+sp*cos(a2)+rand(-.06,.06)*h,ty=by+rand(.09,.33)*h,tz=bz+sp*sin(a2)+rand(-.06,.06)*h;
        stalk(b,mix(ax,bx,t),mix(y+h*.24,by,t),mix(az,bz,t),tx,ty,tz,.032*h,.022*h,base,iv,true,1.12,true);
      }
    }
  }
  function plates(b,x,y,z,h){
    const base=pick(plateInk),rim=tint(base,ivory,.24),a0=angle();
    const count=3+Math.floor(rand()*3);
    for(let j=0;j<count;j++){
      const phi=a0+2.4*j,r=rand(.44,.72)*h*(1-.34*j/count),off=j===0?0:.29*h;
      const px=x+off*cos(phi),pz=z+off*sin(phi),py=y+h*j*.108;
      const first=b.add(px,j?py+.017*h:y-.08,pz,0,-1,0,base,.31,2.13),feature=(Math.abs(x)<6&&z<0&&z>-24)||h>1.72;
      const n=feature?27:h>1.0?19:16,rings=feature?4:3;
      const rimShape=hardPlate(b,px,py,pz,r,h,j?.017*h:-.08,n);
      const apex=b.add(px,py+.13*h,pz,0,1,0,base,.76,2.13);
      const aa=b.p.length/3,phase=angle();
      for(let k=0;k<rings;k++)for(let i=0;i<n;i++){
        const a=tau*i/n,c=cos(a),s=sin(a),ratio=k===0?.84:k===1?1:k===2?.958:.61;
        const f=.075*sin(5*a+phase)+.09*sin(3*a-2*phase)+.025*sin(11*a+2*phase);
        const radius=r*(1+f)*ratio;
        const wave=.049*sin(4*a+phase)+.029*sin(7*a+phase)+.058*cos(a+phi);
        const crest=k===0?.203:k===1?.251:k===2?.264:.166;
        const ly=py+h*(crest+wave*ratio+.011*sin(10*a+phase)*ratio);
        if(k===1){rimShape[i*2]=radius;rimShape[i*2+1]=ly-py;}
        const side=k===0?.28:k===1?.70:k===2?-.37:-.22;
        const g=(k===0?.64:k===1?1.05:k===2?1.08:.87)*(.93+.077*cos(8*a-phase));
        b.add(px+radius*c,ly,pz+radius*s,c*side,k===0?-.79:k===1?.54:.94,s*side,
          k===1?rim:k===2?tint(base,rim,.40):base,g,2.13+.24*ratio);
      }
      b.cap(aa,first,n);
      for(let i=1;i<rings;i++)b.join(aa+(i-1)*n,aa+i*n,n);
      b.cap(aa+n*(rings-1),apex,n);
    }
  }
  function chimney(b,x,y,z,h){
    const c=pick(tubeInk),edge=tint(c,ivory,.31),n=h>1.29?11:9;
    const count=rand(4,7);
    for(let j=0;j<count;j++){
      const a=j*2.4,dh=h*rand(.46,1.05),r=h*rand(.082,.131),dx=cos(a)*h,dz=sin(a)*h;
      const f=j===0?0:rand(.14,.34);
      const x0=x+dx*f,z0=z+dz*f,tilt=rand(.03,.16);
      // Inset the rounded capsule ends inside the chimney, including the
      // opening. A passing belly should not catch on an invisible dome.
      hardTube(b,x0,y,z0,x0+dx*tilt*.88,y+.88*dh,z0+dz*tilt*.88,r*.76,r*.71);
      let prev;
      for(const [v,w,gain,lip] of [[-.15,.92,.43,false],[.79,1.,.94,false],[1,1.15,1.32,true],[.97,.74,.92,true],[.55,.6,.08,false]]){
        const top=b.p.length/3;
        for(let i=0;i<n;i++){
          const u=tau*i/n+2.05,cx=cos(u),cz=sin(u),t=w<.8?-1:1;
          b.add(x0+dx*v*tilt+r*w*cx,y+v*dh+.118*r*sin(3*u+a)+.054*r*sin(5*u-2*a),z0+dz*v*tilt+r*w*cz,cx*t,lip?.67:.095,cz*t,lip?edge:c,gain);
        }
        if(prev!==undefined)b.join(prev,top,n);prev=top;
      }
      b.cap(prev,b.add(x0+dx*.55*tilt,y+dh*.39,z0+dz*.55*tilt,0,1,0,c,.04),n);
    }
  }
  function grass(b,x,y,z,h,tall=false){
    const base=pick(weedInk),tip=tint(base,ivory,tall?.12:.21),n=tall?9:5;
    const count=tall?9:7;
    const first=b.p.length/3;
    for(let i=0;i<count;i++){
      const a=angle(),u=cos(a),v=sin(a),w=rand(.029,.066)*(tall?1.72:.95);
      const len=h*rand(.51,1.23),phase=angle(),reach=rand(.18,.61)*(tall?.59:1);
      const from=b.p.length/3;
      for(let j=0;j<=n;j++){
        const f=j/n,t=f*len,q=reach*Math.pow(f,1.4)*len+.12;
        const centreX=x+u*q+.087*t*sin(f*6+phase),centreZ=z+v*q+.078*t*cos(f*5+phase);
        const twist=a+f*1.4+.33*sin(phase+f*8);
        const dx=cos(twist),dz=sin(twist),rad=w*Math.max(.016,1.-f**3.6)*(.76+.21*sin(f*9+phase));
        const col=tint(base,tip,f);
        for(const s of [-1,1])b.add(centreX+s*dz*rad,y-.065+t,centreZ-s*dx*rad,dx+s*dz*.45,.32+f*.31,dz-s*dx*.45,
          col,.39+f*.92,3.25+.2*s,1,f*(tall?.52:.32)*len);
        if(j){
          const p=from+j*2;b.i.push(p-2,p,p+1,p-2,p+1,p-1);
        }
      }
    }
    (b.weeds??=[]).push({x,y,z,h,first,end:b.p.length/3,n,count});
  }
  let n=0;
  for(const [x,y,z,w] of ledges){
    if(x*x+z*z>44*44 || w<.30 || rand()>(Math.abs(x)<13&&z<8?.95:.72))continue;
    const b=cell(x,z),s=Math.min(-1.45-y,rand(.65,1.52)*Math.min(1.24,w+.23));
    if(s<.23)continue;
    const f=rand();
    b.i=b.layers[n%3===0?0:1];
    if(f<.29)antler(b,x,y,z,s,rand()<.42);
    else if(f<.61)plates(b,x,y,z,s*1.19);
    else if(f<.87)chimney(b,x,y,z,s*.94);
    else grass(b,x,y,z,s*1.15);
    imprint(x,z,s*.78+.13,s*.71+.13,.57);
    n++;
  }
  // Patches follow the outer skirt of each reef, leaving open sandy channels.
  for(let i=0;i<265;i++){
    const [cx,cz,w,d]=pick(shoals),a=angle(),r=rand(.49,1.19);
    const x=cx+w*r*cos(a),z=cz+d*r*sin(a),y=ground(x,z);
    if(y> -2.65||height(x,z)>y+.32)continue;
    const s=rand(.38,1.02),b=cell(x,z);
    b.i=b.layers[2];
    if(rand()<.55)plates(b,x,y,z,s);
    else antler(b,x,y,z,s,rand()<.49);
    imprint(x,z,s*.75,s*.68,.51);
  }
  for(let i=0;i<237;i++){
    const [cx,cz,w,d]=pick(shoals),a=angle(),r=rand(.68,1.4);
    const x=cx+w*r*cos(a),z=cz+d*r*sin(a),s=rand(.31,1.29);
    for(let j=0;j<5;j++){
      const px=x+rand(-1.,1.),pz=z+rand(-1.,1.),y=ground(px,pz);
      if(height(px,pz)>y+.26)continue;
      const b=cell(px,pz);b.i=b.layers[j<2?2:3];
      grass(b,px,y,pz,s*rand(.60,1.2));
      imprint(px,pz,.44,.47,.37);
    }
  }
  for(const [x,z,w,d] of [[21,-12,7.7,5.7],[-16.,.5,3.6,7.1],[-9.4,-19.,2.6,3.1],[14.5,24.,4.3,4.4],[-7.,20.,3.,4.3]]){
    for(let j=0;j<32;j++){
      const px=x+rand(-w,w),pz=z+rand(-d,d),y=ground(px,pz);
      const h=Math.min(-2-y,rand(1.67,4.98));
      const b=cell(px,pz);b.i=b.layers[j%2===0?0:1];
      if(h>.75)grass(b,px,y,pz,h,true);
      imprint(px,pz,.94,.87,.46);
    }
  }
  // Thin shelves growing out of the shaded, inward-facing canyon walls.
  for(const [x,z] of [[-4.78,-14.1],[-4.78,-13.1],[-4.1,-12.5],[4.31,-14.25],[4.65,-13.9],
    [4.56,-13.0],[4.18,-12.27],[-5.1,-21.7],[-4.6,-21.5],[-4.98,-22.3],[5.7,-8.1],
    [-5.7,-8.2],[4.8,-7.6],[-4.3,-1.6],[4.4,1.2],[3.6,1.9]]){
    const y=ground(x,z),b=cell(x,z);
    b.i=b.layers[0];plates(b,x,y-.085,z,rand(.59,1.22));
    imprint(x,z,.85,.82,.55);
  }
  const details=[];
  for(const batch of cells.values()){
    installCoral(batch);
    const m=batch.build(T,mat);
    kelp.attach(m,batch.weeds);
    m.name='Риф · коралловый сад';m.geometry.boundingSphere.radius+=1.6;
    scene.add(m);details.push(m);
  }
  const crimsons=[0xd94742,0xd12950,0xf37243,0xff8f46,0xeb4e68,0xff605c].map(rgb);
  const olives=[0x6d9531,0x45984a,0x75af4d,0x9ab846,0x3f8850,0x71a968].map(rgb);
  const rocks=[0xaeaa91,0x9d9283,0xbc927d,0xb4aa9b,0x979e84].map(rgb);
  const stars=[0xeb532d,0xff952e,0xf63b20,0xc54b2d,0xe6793b].map(rgb);
  // Lateral fan composed of fine tapering twigs plus cross-links and lighter
  // growing tips. This is geometry, not a texture always facing the camera.
  function gorgonia(b,x,y,z,h){
    const c=pick(crimsons),tip=tint(c,ivory,rand(.26,.58)),a=angle(),u=cos(a),v=sin(a),lean=rand(-.14,.14);
    const ox=x+u*lean*h*.18,oz=z+v*lean*h*.18;
    stalk(b,x,y-.06,z,ox,y+h*.2,oz,.042*h,.024*h,c,c,false);
    let last=null;
    for(let i=-4;i<=4;i++){
      const t=i/4,major=(.83-.33*t*t)*h*rand(.87,1.07);
      const reach=t*h*.61,sway=rand(-.09,.09)*h;
      let px=ox,py=y+.18*h,pz=oz;
      const chain=[];
      for(let j=1;j<=4;j++){
        const k=j*.25,r=reach*(1-(1-k)**1.6)+k*h*lean,displace=sway*k+sin(t*3+k*5)*.027*h;
        const nx=ox+u*r-v*displace,ny=y+h*.18+major*k*(.78+.22*k),nz=oz+v*r+u*displace;
        stalk(b,px,py,pz,nx,ny,nz,(.020-.0027*j)*h,(.017-.0026*j)*h,c,j===4?tip:c,j===4,1.18);
        if(j>=2){
          const side=rand()>.5?1:-1,flute=side*rand(.05,.108)*h;
          stalk(b,nx,ny,nz,nx+flute*u,ny+h*rand(.045,.155),nz+flute*v,.010*h,.005*h,c,tip,true,1.23);
          if(last&&rand()<.48){
            const prev=last[j-1];stalk(b,px,py,pz,...prev,.008*h,.006*h,c,c,false,.93);
          }
        }
        chain.push([nx,ny,nz]);px=nx;py=ny;pz=nz;
      }
      last=chain;
    }
  }
  function seaPalm(b,x,y,z,h){
    const c=pick(olives),tip=tint(c,ivory,.22),phase=angle(),stipe=tint(c,rgb(0x796229),.63);
    const vx=rand(-.65,.75),vz=rand(-.58,.72),n=14;
    const first=b.p.length/3;
    const spine=t=>[x+t*vx+.34*sin(t*6.27+phase)*t,y+h*t,z+t*vz+.43*sin(t*4.1+phase)*t];
    // Smooth stipe and hooked leaves share sway weights at their attachment.
    for(let j=0;j<=n;j++){
      const t=j/n,[px,py,pz]=spine(t),r=.039*(1-t*.53)+.016;
      const idx=b.p.length/3;
      for(let q=0;q<4;q++){
        const a=q*Math.PI/2;
        b.add(px+r*cos(a),py,pz+r*sin(a),cos(a),.1,sin(a),stipe,.83+t*.31,3,1,t*1.52);
      }
      if(j)b.join(idx-4,idx,4);
    }
    for(let j=2;j<=n;j++){
      const t=j/n,[px,py,pz]=spine(t),a=j*2.395+phase+rand(-.44,.44),u=cos(a),v=sin(a);
      const l=rand(.71,1.43)*clamp(h*.18,.54,1.65)*(1.3-.43*t),w=rand(.091,.181)*l;
      const twist=rand(.65,1.27),height=rand(.09,.64)+.36*t;
      for(let k=0;k<=6;k++){
        const f=k/6,r=sin(f*Math.PI)**.7*w*(.94+.19*sin(k*2+phase));
        const cx=px+f*u*l+.17*f*f,cy=py+l*(height*f+.20*sin(f*3.66)+.037*sin(9*f+phase)),cz=pz+v*f*l;
        const col=tint(c,tip,f*.77+t*.23),base=b.p.length/3,sw=t*1.52+.48*f;
        const tor=twist*sin(phase+3.3*f)*.64;
        for(const s of [-1,0,1]){
          b.add(cx+s*r*v,cy+(s===0?.39:s*tor)*r,cz-s*r*u,.34*u+s*.53*v,.52,.34*v-s*.53*u,
            col,(s===0?1.15:.86)*(.68+t*.67),3.25+.2*s,1,sw);
        }
        if(k)b.i.push(base-3,base,base+1,base-3,base+1,base-2,base-2,base+1,base+2,base-2,base+2,base-1);
      }
    }
    (b.weeds??=[]).push({x,y,z,h,first,end:b.p.length/3,n,count:n,palm:true});
  }
  function seaStar(b,x,y,z,h){
    const c=pick(stars),ridge=tint(c,ivory,.36),phi=angle();
    const centre=b.add(x,y+h*.22,z,0,1,0,ridge,1.17);
    for(let j=0;j<5;j++){
      const a=phi+j*tau/5;
      let edge=b.p.length/3;
      for(let k=0;k<5;k++){
        const f=k/4,d=h*(.058+.94*f),w=h*(.216-.195*f),u=cos(a+f*f*.15),v=sin(a+f*f*.15);
        for(let s=-1;s<=1;s++){
          const px=x+d*u+s*w*v,pz=z+d*v-s*w*u,py=ground(px,pz)+.034+h*(1-.84*f)*(s===0?.187:.019);
          b.add(px,py,pz,s*v*.52,.95,-s*u*.52,s===0?ridge:c,s===0?1.35:.96);
        }
        if(k){
          const m=edge+k*3;
          b.i.push(m-3,m,m+1,m-3,m+1,m-2,m-2,m+1,m+2,m-2,m+2,m-1);
        }else b.i.push(centre,edge,edge+1,centre,edge+1,edge+2);
      }
    }
  }
  function rubble(b,x,y,z,r,h,tall=false,hideContact=false){
    const from=b.i.length,start=b.p.length/3;
    const ink=pick(rocks),phase=angle(),m=tall?11:7,lean=rand(-.22,.19)*r,tilt=rand(-.24,.16)*r;
    let prev;
    for(const [ty,k] of (tall?[[-.25,1.12],[.09,.94],[.53,.76],[.82,.6],[.97,.55],[1,.32]]:[[-.65,.81],[.17,1],[.65,.76],[.92,.41]])){
      const start=b.p.length/3;
      for(let i=0;i<m;i++){
        const a=tau*i/m+phase,u=cos(a),v=sin(a),d=r*k*(1+.1*sin(3*a)+rand(-.11,.11));
        const rx=x+u*d+lean*ty,rz=z+.81*v*d+tilt*ty;
        const rockY=y+h*(ty+rand(-.04,.046)),ry=ty<0?Math.min(rockY,ground(rx,rz)-.18):rockY;
        b.add(rx,ry,rz,u,(ty-.12)*(tall?.38:1.33),v,
          ink,rand(1.05,1.42),1,.72+.27*ty);
      }
      if(prev!==undefined)b.join(prev,start,m);
      prev=start;
    }
    b.cap(prev,b.add(x+lean,y+h,z+tilt,0,1,0,ink,.82,1,.91),m);
    if(hideContact)captureHideRock(b,from,start);
    return [x+lean,y+h-.05,z+tilt];
  }
  function habitat(cx,cz){
    const id=Math.imul(cx,66038929)^Math.imul(cz,24737383)^0x7acb394;
    rand=rng(id);
    const b=new Batch(),px=cx*oceanSpan,pz=cz*oceanSpan;
    const near=px+8,pole=pz+8;
    const forest=1-smooth(.53,1.53,((near-91)/35)**2+(pole/46)**2);
    const smoke=smooth(-119,-157,pole)*smooth(86,34,Math.abs(near-10));
    const copper=near< -39&&pole< -30;
    const bay=near>74&&pole< -46;
    // Leave spontaneous, natural patches of bare sand between reef colonies.
    const patches=Math.floor(rand(5,9));
    for(let j=0;j<patches;j++){
      const cx0=px+rand(.7,15.3),cz0=pz+rand(.7,15.3);
      const count=3+Math.floor(rand(0,4));
      for(let k=0;k<count;k++){
        const a=angle(),q=rand(.1,3.6),x=cx0+q*cos(a),z=cz0+q*sin(a);
        if(x*x+z*z<40*40)continue;
        const y=ground(x,z);
        if(y> -2.62)continue;
        const steep=Math.abs(ground(x+.55,z)-ground(x-.55,z))+Math.abs(ground(x,z+.55)-ground(x,z-.55));
        if(steep>2.75)continue;
        const s=rand(.53,1.38),wet=reefRock(x,z,y),r=rand();
        b.i=b.layers[k===0?0:k<3?1:k<5?2:3];
        // Rocks are mostly embedded; only the taller mineral stacks are solid.
        if(r<.32||k===0){
          const rad=s*rand(.44,1.25),h=Math.min(-1.65-y,rad*rand(.32,.68));
          const top=rubble(b,x,y-.11,z,rad,h,false,true);
          if(k===0&&h>.25){
            if(copper||rand()<.31)gorgonia(b,...top,s*rand(.83,1.98));
            else if(rand()<.48)plates(b,...top,s*1.28);
            else chimney(b,...top,s);
          }
        }else if(r<.58){
          if(wet>.4&&rand()<.67)antler(b,x,y-.07,z,s,rand()<.55);
          else grass(b,x,y,z,s*rand(.57,1.35));
        }else if(r<.82){
          if(forest>.6)grass(b,x,y,z,s*1.9,true);
          else if(copper||rand()<.27)gorgonia(b,x,y-.087,z,s*1.31);
          else plates(b,x,y-.06,z,s);
        }else if(bay||wet<.42)seaStar(b,x,y,z,s*.38);
        else chimney(b,x,y-.04,z,s*1.3);
      }
    }
    const tall=forest*12+Math.floor(rand(.1,2.6));
    for(let j=0;j<tall;j++){
      const x=px+rand(.3,15.7),z=pz+rand(.3,15.7),y=ground(x,z);
      if(x*x+z*z<44*44||y> -4.42||y< -24)continue;
      if(Math.abs(ground(x+.62,z)-ground(x-.62,z))+Math.abs(ground(x,z+.62)-ground(x,z-.62))>2.37)continue;
      const h=Math.min(-y-1.02,rand(4.1,10.9)*(forest*.45+.69));
      b.i=b.layers[j<5?0:1];
      seaPalm(b,x,y-.145,z,h);
      b.i=b.layers[2];
      for(let k=0;k<2;k++){
        const qx=x+rand(-.85,.85),qz=z+rand(-.84,.84);
        grass(b,qx,ground(qx,qz),qz,rand(.68,2.13),true);
      }
    }
    if(smoke>.24)for(let k=0;k<4;k++){
      const x=px+rand(1,15),z=pz+rand(1,15),y=ground(x,z);
      b.i=b.layers[1];
      if(y< -6.1)chimney(b,x,y-.08,z,rand(.97,2.4));
    }
    return b.p.length?b:null;
  }

  // Persistent landmarks are kept separate from streamed foliage. Collision
  // stays unchanged after a return visit, even in the cheapest graphic mode.
  const solids=new Map(),bubbles=[];
  function solid(a,b,r){
    const [x,y,z]=a,dx=b[0]-x,dy=b[1]-y,dz=b[2]-z,inv=1/Math.max(.00001,dx*dx+dy*dy+dz*dz);
    const seg=[x,y,z,dx,dy,dz,inv,r*r];
    for(let j=Math.floor((Math.min(z,b[2])-r)/5);j<=Math.floor((Math.max(z,b[2])+r)/5);j++)
      for(let i=Math.floor((Math.min(x,b[0])-r)/5);i<=Math.floor((Math.max(x,b[0])+r)/5);i++){
        const id=i+j*8192;
        if(!solids.has(id))solids.set(id,[]);
        solids.get(id).push(seg);
      }
  }
  function hitLandmark(x,y,z){
    const line=solids.get(Math.floor(x/5)+8192*Math.floor(z/5));
    if(line)for(const [a,b,c,u,v,w,q,r] of line){
      const dx=x-a,dy=y-b,dz=z-c,t=clamp((u*dx+v*dy+w*dz)*q);
      if((dx-t*u)**2+(dy-t*v)**2+(dz-t*w)**2<r)return true;
    }
    return false;
  }
  function staticMesh(b,label){
    if(!b.p.length)return;
    installCoral(b);
    const item=b.build(T,mat);
    item.name='Океан · '+label;
    item.geometry.boundingSphere.radius+=1.5;
    scene.add(item);details.push(item);
  }
  const refuges=makeRefuges({Batch,ground,solid,commit:staticMesh,
    decorate:(b,x,y,z,s,variant)=>{
      b.i=b.layers[0];
      if(variant%3===0)gorgonia(b,x,y-.04,z,.59*s);
      else if(variant%3===1)antler(b,x,y-.06,z,.52*s,true);
      else plates(b,x,y-.05,z,.55*s);
    }});
  // Extra sea fans and ochre stars nesting on the lit edge of the home reef.
  rand=rng(430954);
  for(const [x,z] of [[-4.43,-13.9],[4.6,-10.2],[4.52,-16.19],[-4.64,-7.3],[4.36,-5.5],[-5.52,-20.3],[-6.74,1.04],[6.45,-.6],[7,7],[-9,-18.2],[2.51,9.43],[-1.25,12.3]]){
    const b=new Batch(),y=height(x,z);
    if(y< -3.95)gorgonia(b,x,y-.12,z,rand(1.45,2.7));
    for(let k=0;k<3;k++){
      const rx=x+rand(-1,1)*2.12,rz=z+rand(-1.78,1.78);
      const floor=ground(rx,rz);
      if(height(rx,rz)<floor+.1)seaStar(b,rx,floor,rz,rand(.18,.38));
    }
    staticMesh(b,'Сад актиний');
  }
  // Two elongated volcanic bridges. The inside remains open and the crown
  // is nowhere near the surface, so the shark can pass under or over them.
  for(const [cx,cz,depth,span,rise,turn] of [[0,80,-14.8,8.64,5.7,.13],[2,92,-14.7,6.81,5.1,-.42],[128,86,-15.9,8.65,6.10,1.1]]){
    const b=new Batch(),u=cos(turn),v=sin(turn),count=66,m=22;
    let last=null;
    for(let i=0;i<=count;i++){
      const a=Math.PI*i/count,sa=sin(a),ca=cos(a),off=.44*cos(3*a)+.33*sin(9*a),w=1.51+.41*cos(5*a)+.45*ca*ca;
      const x=cx+u*span*ca-v*off,z=cz+v*span*ca+u*off,y=depth+rise*sa;
      const start=b.p.length/3;
      for(let j=0;j<m;j++){
        const t=j*tau/m,st=sin(t),ct=cos(t);
        const rough=1+.14*sin(4*t+12*a)+.11*sin(8*t-18*a)+rand(-.069,.069);
        const nx=ca*ct*u-v*st,ny=sa*ct,nz=ca*ct*v+u*st;
        const px=x+nx*w*rough,py=y+ny*w*rough*.82,pz=z+nz*w*rough;
        b.add(px,py,pz,nx,ny,nz,rockWhite,rand(.81,1.21),1,.73+.26*ny);
      }
      if(last){
        b.join(last[3],start,m);
        solid(last,[x,y,z],w*1.12+.31);
      }
      if(i%3===0&&y>ground(x,z)-.85&&y+w< -1.9){
        b.i=b.layers[i%2?0:1];
        const p=[x+ca*u*w*.84,y+sa*w*.69,z+ca*v*w*.84];
        const h=rand(.63,1.62);
        if(i%4===0)gorgonia(b,...p,h);
        else if(i%3===0&&i%2===0)plates(b,...p,h*1.09);
        else antler(b,...p,h,true);
        b.i=b.layers[0];
      }
      last=[x,y,z,start];
    }
    for(const s of [-1,1]){
      const x=cx+s*span*u,z=cz+s*span*v,floor=ground(x,z);
      if(depth>floor)rubble(b,x,floor-.2,z,2.33,depth-floor+1.29,true);
      const p=[x,floor-.15,z];solid(p,[x,depth+1,z],2.28);
    }
    staticMesh(b,'Своды прилива');
  }
  // Scuttled wooden schooner. Each curved rib and plank is a tapered beam,
  // tied to the same local frame as its collisions and encrusting organisms.
  {
    const b=new Batch(),axis=.37,u=cos(axis),v=sin(axis),origin=-13.31;
    const brown=[0x915431,0x935933,0x8c6646,0x6e3c28,0x764f34,0x7b4429].map(rgb),
      copper=rgb(0xb67a3b),rope=rgb(0x968461),green=rgb(0x528e66),oak=rgb(0x6c442c);
    const frame=(x,y,z)=>[-85+x*u-z*v,origin+y-x*.024-z*.083,x*v+z*u];
    const rail=(a,q,r,h,c,collide=true)=>{
      const A=new T.Vector3(...a),B=new T.Vector3(...q),d=B.clone().sub(A).normalize();
      const first=b.p.length/3;
      const side=d.clone().cross(Math.abs(d.y)<.97?new T.Vector3(0,1,0):new T.Vector3(1,0,0)).normalize();
      const up=side.clone().cross(d).normalize();
      // Fit stable beam-local UVs in the existing material channels; no
      // geometry, extra vertex buffers, draw calls or random seed changes.
      const stain=4.19+.084*sin(A.x*6+A.z*11+A.y*3),along=A.distanceTo(B)*.055;
      for(const end of [A,B])for(const [i,j] of [[1,1],[1,-1],[-1,-1],[-1,1]]){
        const normal=side.clone().multiplyScalar(i).addScaledVector(up,j);
        const pos=end.clone().addScaledVector(side,i*r).addScaledVector(up,j*h);
        b.add(pos.x,pos.y,pos.z,normal.x,normal.y,normal.z,c,rand(.78,1.37),stain+(end===A?0:along),.89+.54*(i*r+1.25*j*h));
      }
      b.join(first,first+4,4);
      b.i.push(first,first+1,first+2,first,first+2,first+3,first+4,first+6,first+5,first+4,first+7,first+6);
      if(collide)solid(a,q,Math.max(r,h)+.26);
    };
    const plank=(...a)=>rail(frame(...a[0]),frame(...a[1]),...a.slice(2));
    const section=(i,k,s)=>{
      const z=(.22+3.29*Math.sqrt(Math.max(.002,1-(i/11.8)**2)))*(1-.21*Math.max(0,i/11));
      return [i,.2+2.84*k*k+Math.pow(Math.abs(i)/11,3)*1.78,s*z*Math.sqrt(k)];
    };
    plank([-11.2,.16,0],[11.7,.25,0],.33,.31,oak);
    for(const s of [-1,1]){
      for(let j=-11;j<=11;j++){
        const broken=Math.abs(j)<5&&s<0&&j%2===0;
        const layers=broken?3:6;
        for(let k=0;k<layers;k++)
          plank(section(j,k/6,s),section(j,(k+1)/6,s),.121,.164,pick(brown),true);
        if((j+11)%3===0){
          const pos=frame(...section(j,layers/6,s));
          if((j&1)===0)chimney(b,...pos,rand(.45,.86));
          else plates(b,...pos,rand(.63,1.16));
        }
      }
      for(let j=-11;j<11;j++){
        for(let k=1;k<=7;k++){
          if(s<0&&j> -6&&j<5&&k>2)continue;
          if(rand()<.09&&k!==7)continue;
          const t=.19+.117*k,a=section(j,t,s),q=section(j+1,t,s);
          a[2]+=.101*s;q[2]+=.101*s;
          plank(a,q,.082,.205,pick(brown),k===7||k===4);
          if(k===6&&j%3===0)plank([a[0],a[1]+.26,a[2]+s*.05],[q[0],q[1]+.26,q[2]+s*.05],.091,.075,copper,false);
        }
      }
      for(const j of [-10,-7,-4,4,7,10]){
        const xyz=section(j,1,s);
        if(j%2===0)gorgonia(b,...frame(...xyz),rand(.74,1.54));
      }
    }
    // Cracked foredeck, diagonal mast, boom and standing rigging.
    for(let j=5;j<=10;j++){
      const width=section(j,1,1)[2]*.95;
      plank([j,3.08,-width],[j,3.08,width],.44,.12,pick(brown));
    }
    plank([1,.4,0],[2.36,10.54,2.71],.17,.168,oak);
    plank([1.85,7.55,-2.47],[2.2,7.31,6.33],.102,.112,pick(brown));
    plank([-6.3,.3,0],[-4.15,5.67,-2.67],.15,.14,pick(brown));
    plank([-8,2.99,-2.1],[2.36,10.54,2.71],.029,.026,rope,false);
    plank([2.36,10.54,2.71],[10.75,4.64,.3],.029,.026,rope,false);
    plank([2.36,10.54,2.71],[2.27,7.31,6.33],.029,.026,rope,false);
    plank([2.36,10.54,2.71],[1.85,7.55,-2.47],.031,.026,rope,false);
    for(let i=0;i<10;i++){
      const a=rand(-9,10),s=rand()<.5?-1:1;
      const [x,y,z]=frame(a,1,s*rand(3.37,6.87)),base=ground(x,z);
      rail([x,base+.05,z],[x+rand(.6,1.86),base+rand(-.2,.51),z+rand(-.7,.7)],.175,.09,i%2?pick(brown):green,false);
    }
    staticMesh(b,'Затонувшая шхуна');
  }
  // Pale vents at the foot of the canyon issue columns of tiny bubbles.
  for(const [cx,cz] of [[-5,-157],[12,-161],[21,-144],[-23,-169],[5,148],[12,155],[-149,-10]]){
    const b=new Batch();
    for(let j=0;j<7;j++){
      const x=cx+rand(-3.7,3.7),z=cz+rand(-3.7,3.7),y=ground(x,z);
      const r=rand(.58,1.49),h=Math.min(-3.6-y,rand(1.85,5.85)*(y> -20?.35:1));
      if(h<.3)continue;
      const top=rubble(b,x,y-.3,z,r,h,true);
      solid([x,y,z],top,r*.75+.27);
      chimney(b,...top,.78*r);
      if(j%3===0)bubbles.push(top);
    }
    staticMesh(b,'Дымные ключи');
  }

  // Prepare a disc around the camera plus a short corridor in its direction
  // of travel. Separate ready/visible bands give the queue time even when a
  // fast mako reverses. Evict dense flora sooner than the inexpensive bed.
  const cache=new Map(),pendingBed=[],pendingLife=[];
  let lastX=NaN,lastZ=NaN,lastLeadX=0,lastLeadZ=0,lastQuality=null;
  function releaseLife(t){
    removeCoral(t.coral);t.coral=null;
    for(const [k,r] of t.hideRocks??[]){
      const set=rocksByCell.get(k);set?.delete(r);if(set?.size===0)rocksByCell.delete(k);
    }
    t.hideRocks=null;
    if(t.life){scene.remove(t.life);t.life.geometry.dispose();t.life=null;}
    t.planted=false;
  }
  function requestTiles(x,z,low,swimmer){
    const vx=swimmer.velocity?.x||0,vz=swimmer.velocity?.z||0;
    const lead=Math.min(1.55,22/Math.max(.1,Math.hypot(vx,vz)));
    const lx=vx*lead,lz=vz*lead;
    const move=(x-lastX)**2+(z-lastZ)**2;
    if(move<16&&(lx-lastLeadX)**2+(lz-lastLeadZ)**2<25&&lastQuality===low)return;
    const initial=!Number.isFinite(move),jump=initial||move>24*24;
    lastQuality=low;lastX=x;lastZ=z;lastLeadX=lx;lastLeadZ=lz;
    pendingBed.length=0;pendingLife.length=0;
    const maxDist=low?116:132,lifeDist=low?72:85;
    const distance=(dx,dz)=>Math.sqrt(Math.min(dx*dx+dz*dz,(dx-lx)**2+(dz-lz)**2));
    for(const [id,t] of cache){
      const d=distance(t.x-x,t.z-z);
      if(d>lifeDist+14&&t.planted)releaseLife(t);
      if(d>maxDist+14){
        if(t.bed){beach.unbind(t.bed);scene.remove(t.bed);t.bed.geometry.dispose();}
        cache.delete(id);
      }
    }
    outside.trim(x,z);
    const x0=Math.floor((x+Math.min(0,lx)-maxDist)/oceanSpan),x1=Math.floor((x+Math.max(0,lx)+maxDist)/oceanSpan);
    const z0=Math.floor((z+Math.min(0,lz)-maxDist)/oceanSpan),z1=Math.floor((z+Math.max(0,lz)+maxDist)/oceanSpan);
    for(let j=z0;j<=z1;j++)for(let i=x0;i<=x1;i++){
      const cx=(i+.5)*oceanSpan,cz=(j+.5)*oceanSpan,dx=cx-x,dz=cz-z,d=distance(dx,dz);
      if(d>maxDist)continue;
      const centre=Math.abs(cx)<64&&Math.abs(cz)<64;
      if(centre&&cx*cx+cz*cz<28*28)continue;
      const id=i+j*65536;
      let t=cache.get(id);
      if(!t){t={i,j,x:cx,z:cz,bed:null,life:null,planted:false};cache.set(id,t);}
      t.dist=Math.sqrt(dx*dx+dz*dz);
      // Prioritise by time left before reveal, without starving the sides.
      t.priority=.60*t.dist+.40*d;
      if(!centre&&!t.bed)pendingBed.push(t);
      if(!t.planted&&d<lifeDist)pendingLife.push(t);
    }
    const farFirst=(a,b)=>b.priority-a.priority;
    pendingBed.sort(farFirst);pendingLife.sort(farFirst);
    if(jump){
      // No prefetch history yet: prepare the first visible ring behind the
      // loading screen. A later respawn needs only the collision corridor.
      const bedMin=initial?(low?83:99):39,lifeMin=initial?(low?59:72):23;
      while(pendingBed.length&&pendingBed.at(-1).priority<bedMin)loadBed(pendingBed.pop());
      while(pendingLife.length&&pendingLife.at(-1).priority<lifeMin)loadLife(pendingLife.pop());
    }
  }
  function loadBed(t){
    const b=new Batch();
    outside.seabed(b,t.i,t.j);t.bed=b.build(T,mat,true);
    t.bed.name='Шельф · '+region(t.x,t.z);
    t.bed.geometry.computeBoundingBox();
    if(t.bed.geometry.boundingBox.max.y>0)beach.bind(t.bed,t.i,t.j);
    scene.add(t.bed);
  }
  function loadLife(t){
    const b=habitat(t.i,t.j);
    t.planted=true;
    if(b){
      t.coral=installCoral(b,true);
      t.hideRocks=installHideRocks(b);
      t.life=b.build(T,mat);t.life.geometry.boundingSphere.radius+=1.3;
      kelp.attach(t.life,b.weeds);
      t.life.name='Сады · '+region(t.x,t.z);
      scene.add(t.life);
    }
  }
  function stream(cam,low,t,dt,swimmer,reach,extra,vision){
    const {x,z}=cam.position;
    requestTiles(x,z,low,swimmer);
    // Limit background work by time as well as job count. At low FPS a
    // little more time is available per frame, but never drain a full queue.
    const budget=clamp(dt*77,1.9,4.3),start=performance.now();
    const tiers=outerTiers[low?0:1];
    for(let n=0;n<4&&(pendingBed.length||pendingLife.length);n++){
      const bed=pendingBed.at(-1),life=pendingLife.at(-1);
      if(!life||bed&&bed.priority-reach-8<=life.priority-tiers[0]-extra)loadBed(pendingBed.pop());
      else loadLife(pendingLife.pop());
      if(performance.now()-start>=budget)break;
    }
    for(const slot of cache.values()){
      if(slot.bed)slot.bed.visible=slot.bed.geometry.boundingBox.distanceToPoint(cam.position)<reach;
      if(slot.life)showGarden(slot.life,cam.position,tiers,extra);
    }
    // Limit the escape acceleration even if an event joins mid-pulse.
    quake.amount+=clamp(quake.target-quake.amount,-1.35*dt,1.75*dt);
    shoalUpdate(cam,t,low,dt,roomShoal?roomShoal[0]:swimmer,roomShoal?roomShoal[1]:undefined,vision);
  }
  let roomShoal=null;
  const quake={x:0,z:0,target:0,amount:0};
  function setQuakeStrength(n,center){
    quake.target=Number.isFinite(n)?clamp(n):0;
    const x=center?.x??center?.[0],z=center?.z??center?.[2]??center?.[1];
    if(quake.target&&Number.isFinite(x)&&Number.isFinite(z)){quake.x=x;quake.z=z;}
  }
  const shoalUpdate=roamingShoals(T,scene,height,canSwim,quake);

  const sites=[
    [0,-8.7,.18,'Каменная арка'],
    [19,-9.4,-11,'Лес ламинарий'],
    [15.7,-12.5,17.3,'Голубые ключи'],
    [-21.4,-8.2,9.6,'Сад горгонарий'],
    [-16.3,-6.8,-18.7,'Янтарная отмель'],
    [0,-9.1,29.5,'Бирюзовый пролив']
  ].map(([x,y,z,label])=>({x,y:Math.max(y,height(x,z)+1.6),z,label}));
  return {height,sandAt,canSwim,coralBlocked,hideRockTop,sites,details,terrainTiles,stream,bubbles,refuges,setQuakeStrength,beach,
    setRoomShoal:(pair)=>{roomShoal=pair;},menuShoals:(cam,t,low,dt)=>shoalUpdate(cam,t,low,dt,null)};
}

// Motes are anchored in world space and wrap beyond their visibility range.
// Bubble streams have a moving rim, a tiny specular lobe and a hollow centre.
// A single instanced mesh for all visible schools, with independent tails and
// banking. Their paths are tied to reef coordinates, not to the chasing camera.
function roamingShoals(T,scene,floor,canSwim,quake){
  const rand=rng(5503823),groups=[],tmp=new T.Object3D();
  for(let j=-4;j<=4;j++)for(let i=-4;i<=4;i++){
    const x=(i+.5)*51+rand(-9,9),z=(j+.5)*51+rand(-9,9);
    if(Math.hypot(x,z)>227||Math.hypot(x,z)<34)continue;
    const seed=rand(0,tau),members=[],n=Math.floor(rand(15,30)),rx=rand(3.65,8.2),rz=rand(3.5,6.9),y=rand(-10.2,-4.04);
    for(let k=0;k<n;k++)members.push([rand(-1.8,1.8),rand(-1.5,1.5),rand(-.6,.6),rand(.52,1.13)]);
    groups.push({x,y,z,seed,rx,rz,members});
  }
  groups.push({x:1,y:-6,z:69,seed:.47,rx:5.5,rz:4.45,members:groups[0].members});
  // Sparse pelagic schools trace the dropoffs at several depths. Their
  // coordinates are persistent identities, independent of the streaming order.
  const openWater=(x,y,z,seed,rx=3.4,rz=1.65)=>{
    const local=rng(seed),members=[];
    for(let k=0;k<16;k++)members.push([local(-.68,.68),local(-1.1,1.1),local(-.81,.81),local(.74,1.29)]);
    return {x,y,z,seed:local(0,tau),members,rx,rz};
  };
  // Fractions of the local water column keep both layers of a school
  // swimming above the actual bed rather than at fixed abyssal depths.
  for(const [x,band,z,key,rx,rz] of [
    [.47,.46,49.3,1702],[1.3,.75,50.5,1703,2.78,1.39],[-52,.73,-28,1704,2.08,3.91],
    [1,.49,149,1705,4.51,2.62],[-2.8,.77,149,1706,2.73,1.81],[-151,.66,.45,1707,2.29,4.29]
  ])groups.push(openWater(x,floor(x,z)*band,z,key,rx,rz));
  // Young fish occupy smaller nurseries between the main shoals. Their
  // separate random stream cannot renumber or move a pre-existing member.
  function nursery(x,y,z,id){
    const r=rng(id),members=[],count=Math.floor(r(10,16));
    for(let k=0;k<count;k++)members.push([r(-.85,.85),r(-.66,.66),r(-.74,.74),r(.39,.74)]);
    return {x,y,z,seed:r(0,tau),members,rx:r(2.15,3.75),rz:r(1.75,3.35)};
  }
  for(const [x,y,z,key] of [
    [.82,-4.82,-10.65,191],[-4.7,-5.61,17.1,192],[-26.1,-4.71,-5.33,193],
    [28.7,-5.8,1.65,194],[5.18,-6.12,-45.9,195],[-39.6,-5.46,36.85,196],
    [46.38,-4.71,-26.02,197],[6.06,-9.10,47.1,198]
  ])groups.push(nursery(x,y,z,key));
  const pos=[],color=[],indices=[],ring=12;
  const ink=[0x264973,0x3b658e,0x5d94a5,0xc8e0e2,0xf4efd2,0xf1e8c3,0xe6dcb2,0xf1e8c3,0xf4efd2,0xc8e0e2,0x5d94a5,0x3b658e].map(rgb);
  for(const [z,k] of [[-.27,.065],[-.228,.13],[-.182,.39],[-.123,.64],[-.050,.91],[.01,1],[.087,.91],[.143,.77],[.194,.45],[.227,.17],[.243,.03]]){
    const a=pos.length/3;
    for(let i=0;i<ring;i++){
      const phase=tau*i/ring;
      pos.push(.052*k*sin(phase),.083*k*cos(phase),z);
      color.push(...ink[i]);
    }
    if(a)for(let i=0;i<ring;i++){
      const b=(i+1)%ring;
      indices.push(a-ring+i,a+i,a+b,a-ring+i,a+b,a-ring+b);
    }
  }
  function fin(a,b,c,ink){
    const start=pos.length/3;
    pos.push(...a,...b,...c);
    const f=rgb(ink);
    for(let i=0;i<3;i++)color.push(...f);
    indices.push(start,start+1,start+2);
  }
  for(const s of [-1,1]){
    fin([0,.015*s,-.181],[0,.097*s,-.368],[0,0,-.304],0xe4b14b);
    fin([s*.041,.008,.085],[s*.111,-.047,-.061],[s*.049,-.034,-.02],0x7aa7b6);
    fin([s*.036,.025,.151],[s*.039,.039,.125],[s*.048,.012,.114],0x1e2936);
  }
  fin([0,.07,.051],[0,.14,-.065],[0,.038,-.139],0x6192ac);
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));geo.setAttribute('color',new T.Float32BufferAttribute(color,3));
  geo.setIndex(indices);geo.computeVertexNormals();
  const capacity=224,visibleGroups=[],look=new T.Vector3();
  // Store the individual beat, not a phase inferred from world position.
  // A fleeing fish can turn or switch instance slots without a tail jerk.
  const stroke=new T.InstancedBufferAttribute(new Float32Array(capacity*2),2);
  stroke.setUsage(T.DynamicDrawUsage);geo.setAttribute('aShoalStroke',stroke);
  const material=new T.MeshPhongMaterial({vertexColors:true,specular:0x799fb0,shininess:55,side:T.DoubleSide});
  material.onBeforeCompile=s=>{
    s.vertexShader='attribute vec2 aShoalStroke; varying vec3 vShoalSkin;\n'+s.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      vShoalSkin=position;
      float tail = (1.-smoothstep(-.34,.09,position.z))*sin(aShoalStroke.x+position.z*7.);
      transformed.x += tail*aShoalStroke.y;
      transformed.z += tail*tail*.016;
      transformed.y += max(0.,abs(position.x)-.053)*.25*cos(aShoalStroke.x);
    `);
    s.fragmentShader='varying vec3 vShoalSkin;\n'+s.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      float z=vShoalSkin.z,y=vShoalSkin.y;
      float body=smoothstep(-.222,-.135,z)*(1.-smoothstep(.205,.228,z));
      float flank=1.-smoothstep(.025,.071,abs(y+.004));
      float gill=(1.-smoothstep(.002,.010,abs(z-.143-.47*y*y)))*smoothstep(.009,.041,abs(vShoalSkin.x));
      float texture=sin(890.*z)*sin(920.*y+470.*z);
      float lod=1.-smoothstep(.10,.58,length(fwidth(vec2(z,y)*128.)));
      diffuseColor.rgb*=1.+body*flank*.21*texture*lod-.34*gill;
      diffuseColor.rgb+=vec3(.047,.074,.085)*body*flank*lod;
    `);
  };
  // Distant schools stream on the same deterministic coordinates as the
  // reef. They aren't tied to the authored lagoon or to the host's camera.
  const farSchools=new Map();
  let farNearby=[],farTile="";
  function nearbyFarSchools(x,z){
    const span=51,i0=Math.floor(x/span),j0=Math.floor(z/span),id=i0+":"+j0;
    if(id===farTile)return farNearby;
    farTile=id;farNearby=[];
    for(let j=j0-2;j<=j0+2;j++)for(let i=i0-2;i<=i0+2;i++){
      const key=i+":"+j;
      if(!farSchools.has(key)){
        const random=rng(Math.imul(i^0x3862ca,19349663)^Math.imul(j^0x487ac9,73856093));
        const xx=(i+.5)*span+random(-10,10),zz=(j+.5)*span+random(-10,10);
        let g=null;
        if(Math.hypot(xx,zz)>220&&random()<.95){
          const seed=random(0,tau),members=[],count=Math.floor(random(15,31));
          const rx=random(4.2,9),rz=random(3.5,7.2),y=random(-15,-4.9);
          for(let k=0;k<count;k++)members.push([random(-2.15,2.15),random(-1.35,1.35),random(-.73,.73),random(.53,1.20)]);
          g={x:xx,z:zz,y,seed,members,rx,rz};
        }
        const local=[];
        if(g){
          local.push(g);
          const bed=outerBed(g.x,g.z,islandsNear(g.x,g.z,cayReach+1));
          if(bed< -24)local.push(openWater(g.x+.28,bed*.73,g.z-.23,
            Math.imul(i,0x1b873593)^Math.imul(j,0x85ebca6b)));
        }
        const id=Math.imul(i^0x42d83,0x7feb352d)^Math.imul(j^0xfac13,0x846ca68b);
        const young=rng(id),u=i*span+young(-10,10),v=j*span+young(-10,10);
        if(Math.hypot(u,v)>58&&young()<.38)local.push(nursery(u,young(-10.9,-3.6),v,id^0xdb531c));
        farSchools.set(key,local);
      }
      farNearby.push(...farSchools.get(key));
    }
    if(farSchools.size>85){
      for(const key of farSchools.keys()){
        const [i,j]=key.split(":").map(Number);
        if(Math.abs(i-i0)>3||Math.abs(j-j0)>3)farSchools.delete(key);
      }
    }
    return farNearby;
  }
  // A pulse pushes away from the epicentre, with a different escape lane
  // for each member. The lane is independent of camera, mesh slot and FPS.
  // Use the normal wall-aware evasive response, never warp a whole group.
  const impulse={};
  function scatter(g,k,x,z,t){
    const dx=x-quake.x,dz=z-quake.z,d2=dx*dx+dz*dz;
    if(d2>=70*70)return null;
    const d=Math.sqrt(d2),a=quake.amount*(1-smooth(9,70,d));
    if(a<.002)return null;
    const id=g.seed*3.27+k*2.39996323,angle=id+.36*sin(1.91*t+id);
    const lane=1.18+.24*cos(2.14*t-id),out=.94/Math.max(2,d);
    impulse.x=(dx*out+lane*cos(angle))*a;
    impulse.z=(dz*out+lane*sin(angle))*a;
    impulse.y=(.31+.57*sin(id*4.17+t*1.68))*a;
    impulse.effort=a;
    return impulse;
  }
  // Escape offsets are local, temporary and stored by school/member, never
  // by a GPU slot. The path itself keeps moving, so the school can reunite
  // after a pass without snapping to a different point in the orbit.
  function avoid(g,k,x,y,z,yaw,pitch,t,dt,swimmer,shock){
    const p=swimmer?.position;
    let s=g.flight?.[k];
    if(!p&&!shock&&!s?.shaken)return null;
    const rx=p?x-p.x:0,ry=p?y-p.y:0,rz=p?z-p.z:0;
    if(!s&&!shock&&rx*rx+ry*ry+rz*rz>36)return null;
    const v=swimmer?.velocity,dx=v?.x||0,dy=v?.y||0,dz=v?.z||0;
    const speed=Math.hypot(dx,dy,dz),lead=Math.min(.12,1.45/Math.max(.01,speed));
    const range=2.95+Math.min(1.05,speed*.105);
    if(!s||t-s.t>.4||t<s.t-.02){
      if(!shock&&(!p||(rx-lead*dx)**2+(ry-lead*dy)**2+(rz-lead*dz)**2>=range*range)){
        if(s)g.flight[k]=null;
        return null;
      }
      const bias=sin(g.seed*4.5+k*7.97);
      s={x,y,z,yaw,pitch,ox:x,oy:y,oz:z,fx:0,fy:0,fz:0,t,
        side:bias>0?.25+.54*bias:-.25+.54*bias,lift:sin(g.seed*13.6+4.16*k)*.44,shaken:!!shock};
      (g.flight??=[])[k]=s;
      return s;
    }
    if(shock)s.shaken=true;
    const ax=p?s.x-p.x-lead*dx:0,ay=p?s.y-p.y-lead*dy:0,az=p?s.z-p.z-lead*dz:0;
    const d=Math.hypot(ax,ay,az),panic=p?smooth(range,.76,d):0;
    const inv=1/Math.max(d,.19),u=ax*inv,w=az*inv;
    const hx=speed>.5?dx/speed:sin(swimmer?.heading??0),hz=speed>.5?dz/speed:cos(swimmer?.heading??0);
    const strength=panic*(3.15+s.side*s.side);
    const goalX=(u+s.side*(.60*w+.75*hz))*strength+(shock?.x??0);
    const goalZ=(w-s.side*(.60*u+.75*hx))*strength+(shock?.z??0);
    const goalY=(.51*ay*inv+s.lift)*strength+(shock?.y??0);
    const body=1-Math.exp(-dt*(panic>.04||shock?12:2.2));
    s.fx+=body*(goalX-s.fx);s.fy+=body*(goalY-s.fy);s.fz+=body*(goalZ-s.fz);
    const turn=1-Math.exp(-dt*5.1);
    const vx=x-s.ox+turn*(s.ox+s.fx-s.x),vz=z-s.oz+turn*(s.oz+s.fz-s.z);
    const vy=clamp(y-s.oy+turn*(s.oy+s.fy-s.y),-1.87*dt,1.87*dt);
    const stride=Math.min(1,dt*4.35/Math.max(.0001,Math.hypot(vx,vy,vz)));
    let nx=s.x+vx*stride,ny=Math.min(-.48,s.y+vy*stride),nz=s.z+vz*stride;
    if(!canSwim(nx,ny,nz,.065,.19)){
      if(canSwim(nx,ny,s.z,.065,.19))nz=s.z;
      else if(canSwim(s.x,ny,nz,.065,.19))nx=s.x;
      else{
        nx=s.x;nz=s.z;
        ny=Math.min(-.48,s.y+1.56*dt);
        if(!canSwim(nx,ny,nz,.065,.19))ny=s.y;
      }
    }
    const move=Math.hypot(nx-s.x,nz-s.z);
    if(move>.0001){
      const aim=Math.atan2(nx-s.x,nz-s.z)-s.yaw;
      const ease=1-Math.exp(-dt*11.5);
      s.yaw+=ease*Math.atan2(sin(aim),cos(aim));
      s.pitch+=ease*(clamp(-Math.atan2(ny-s.y,move),-.69,.69)-s.pitch);
    }
    s.ox=x;s.oy=y;s.oz=z;s.x=nx;s.y=ny;s.z=nz;s.t=t;
    if(!panic&&Math.hypot(s.fx,s.fy,s.fz)<.02&&Math.hypot(nx-x,ny-y,nz-z)<.02){
      const a=yaw-s.yaw;
      s.yaw+=(1-Math.exp(-dt*20))*Math.atan2(sin(a),cos(a));
      s.pitch+=(1-Math.exp(-dt*20))*(pitch-s.pitch);
      if(Math.abs(Math.atan2(sin(a),cos(a)))<.026&&Math.abs(pitch-s.pitch)<.026){
        g.flight[k]=null;return null;
      }
    }
    return s;
  }
  // Room fish are not simulated from the view's last frame: a fish behind
  // one player's camera must take exactly the same path as on the other.
  // Evaluate a short wake from the two shared tracks, including samples
  // before the pass. Camera culling and frame rate then cannot change a
  // member's world position or assign it a different bite identity.
  const offsets=[0,.16,.40,.72,1.0],weights=[.18,.31,.28,.17,.06];
  const hostSamples=offsets.map(()=>({})),guestSamples=offsets.map(()=>({}));
  const roomTracks=[hostSamples,guestSamples];
  const left={},right={},roomPose={};
  function samples(out,swimmer){
    const current=swimmer?.position,v=swimmer?.velocity;
    for(let i=0;i<out.length;i++){
      const age=offsets[i],sample=i?swimmer?.history?.[i-1]:swimmer;
      const position=sample===undefined?current:sample?.position;
      const point=out[i];point.active=!!position;
      if(!position)continue;
      const vel=sample?.velocity??v;
      const dx=vel?.x??0,dy=vel?.y??0,dz=vel?.z??0,speed=Math.hypot(dx,dy,dz);
      const lead=Math.min(.18,1.55/Math.max(.01,speed));
      // Missing history during the first few room packets: a short,
      // bounded backward projection avoids jumping to a full dodge.
      const time=lead-(sample===undefined?Math.min(age,3.75/Math.max(.01,speed)):0);
      point.x=position.x+dx*time;point.y=position.y+dy*time;point.z=position.z+dz*time;
      point.range=3.02+Math.min(1.22,speed*.115);
      point.hx=speed>.5?dx/speed:sin(sample?.heading??swimmer?.heading??0);
      point.hz=speed>.5?dz/speed:cos(sample?.heading??swimmer?.heading??0);
    }
  }
  function alarm(to,swimmer,x,y,z,side,lift){
    to.f=0;
    if(!swimmer.active)return;
    const {hx,hz,range}=swimmer;
    const ax=x-swimmer.x,ay=y-swimmer.y,az=z-swimmer.z,dist2=ax*ax+ay*ay+az*az;
    if(dist2>=range*range)return;
    const dist=Math.sqrt(dist2),u=ax/(dist+.72),v=ay/(dist+.72),w=az/(dist+.72);
    const toward=u*hx+w*hz;
    // When passing through the school, resolve each fish along its own
    // left/right lane instead of flipping the vector at zero distance.
    const pace=3.3/(1+.62*Math.abs(toward)),f=smooth(range,.67,dist);
    to.f=f;to.x=(u*.81+side*(.55*w+1.12*hz))*pace;
    to.y=(v*.52+lift)*pace;to.z=(w*.81-side*(.55*u+1.12*hx))*pace;
  }
  function roomAvoid(g,k,a,x,y,z,bottom,pitch,yaw,spread,dy,da,t,shock){
    // Early reject across both tracks; far shoals pay only a few adds.
    let near=false;
    for(const track of roomTracks){
      for(const s of track)if(s.active&&Math.abs(s.x-x)<9&&Math.abs(s.y-y)<7&&Math.abs(s.z-z)<9){near=true;break;}
      if(near)break;
    }
    if(!near&&!shock)return null;
    const side=sin(g.seed*4.5+k*7.97),lane=(side<0?-.36:.36)+side*.49;
    const lift=sin(g.seed*13.6+4.16*k)*.38;
    let dx=shock?.x??0,dyWake=shock?.y??0,dz=shock?.z??0,effort=shock?.effort??0;
    if(near)for(let i=0;i<offsets.length;i++){
      const lag=offsets[i],past=t-lag;
      const u=a-lag*(.23+.05*sin(g.seed))+da+.05*sin(past*.9+k);
      const bx=i?g.x+cos(u)*(g.rx+spread):x,bz=i?g.z+sin(u)*(g.rz+spread):z;
      const by=i?Math.min(-.68,Math.max(bottom+.8,g.y+dy+.46*sin(2*u+.53*past+k*.27))):y;
      alarm(left,hostSamples[i],bx,by,bz,lane,lift);alarm(right,guestSamples[i],bx,by,bz,lane,lift);
      const f=Math.max(left.f,right.f);
      if(f<=0)continue;
      // The closer swimmer wins smoothly. Both use the same weights on
      // either side of the network; equidistant swimmers don't snap it.
      const l=left.f**3,r=right.f**3,m=weights[i]*f/(l+r);
      dx+=m*((l?left.x*l:0)+(r?right.x*r:0));
      dyWake+=m*((l?left.y*l:0)+(r?right.y*r:0));
      dz+=m*((l?left.z*l:0)+(r?right.z*r:0));
      effort+=weights[i]*f;
    }
    if(effort<.0001)return null;
    const drop=Math.min(1,2.90/Math.max(.001,Math.hypot(dx,dyWake,dz)));
    dx*=drop;dyWake=Math.min(-.48-y,dyWake*drop);dz*=drop;
    // Clip the lateral wake at the first solid instead of moving a
    // frightened member through a coral fan or behind a reef face.
    const size=Math.hypot(dx,dyWake,dz);
    let limit=1;
    if(size>.001){
      const steps=Math.ceil(size/.23);
      for(let j=1;j<=steps;j++){
        const f=j/steps;
        if(canSwim(x+dx*f,y+dyWake*f,z+dz*f,.067,.20))continue;
        let lo=(j-1)/steps,hi=f;
        for(let k=0;k<4;k++){
          const m=(lo+hi)*.5;
          if(canSwim(x+dx*m,y+dyWake*m,z+dz*m,.067,.20))lo=m;else hi=m;
        }
        limit=Math.max(0,lo-.043/size);break;
      }
    }
    const sideways=cos(yaw)*dx-sin(yaw)*dz,forward=sin(yaw)*dx+cos(yaw)*dz;
    const orient=Math.min(1,limit*1.25),tilt=clamp(dyWake*.36,-.52,.52);
    roomPose.x=x+dx*limit;roomPose.y=y+dyWake*limit;roomPose.z=z+dz*limit;
    roomPose.yaw=yaw+orient*Math.atan2(.83*sideways,Math.max(.45,1.2+forward*.62));
    roomPose.pitch=clamp(pitch-tilt*orient,-.67,.67);
    roomPose.effort=Math.min(1,effort);
    return roomPose;
  }
  const school=new T.InstancedMesh(geo,material,capacity);
  school.name='Стаи ставрид';school.count=0;school.frustumCulled=false;
  school.instanceMatrix.setUsage(T.DynamicDrawUsage);
  const streams=[school.instanceMatrix,stroke];
  scene.add(school);
  return (camera,t,low,dt,swimmer,otherSwimmer,vision=0)=>{
    // The public world draws its own server-owned fish and already
    // rejected every member of this local school at the end of the loop.
    if(school.userData.suspendPublic){
      school.visible=false;school.count=0;return;
    }
    let n=0;
    const cam=camera.position,p=swimmer?.position,proj=camera.projectionMatrix?.elements;
    const room=otherSwimmer!==undefined,q=otherSwimmer?.position;
    if(room){samples(hostSamples,swimmer);samples(guestSamples,otherSwimmer);}
    const cone=proj?1/Math.sqrt(1+1/(proj[0]*proj[0])+1/(proj[5]*proj[5])):0;
    if(cone)look.set(0,0,-1).applyQuaternion(camera.quaternion);
    const extra=nearbyFarSchools(cam.x,cam.z),reach=low?40+14*vision:49+20*vision,limit=low?128:capacity;
    visibleGroups.length=0;
    for(let k=0;k<groups.length+extra.length;k++){
      const g=k<groups.length?groups[k]:extra[k-groups.length];
      const d=(cam.x-g.x)**2+(cam.z-g.z)**2+(cam.y-g.y)**2;
      if(d>(reach+15)**2)continue;
      g.dist=d;visibleGroups.push(g);
    }
    // Fill the nearest schools first. Individual fish (not entire schools)
    // dissolve near the fog horizon, well before their source cell expires.
    visibleGroups.sort((a,b)=>a.dist-b.dist);
    for(const g of visibleGroups){
      const a=t*(.23+.05*sin(g.seed))+g.seed;
      for(let k=0;k<g.members.length;k++){
        if(n>=limit||low&&k>=15)break;
        const [spread,dy,da,scale]=g.members[k],u=a+da+.05*sin(t*.9+k),c=cos(u),s=sin(u);
        const x=g.x+c*(g.rx+spread),z=g.z+s*(g.rz+spread),wobble=sin(2*u+.53*t+k*.27);
        const d2=(cam.x-x)**2+(cam.z-z)**2;
        if(d2>(reach+4)**2)continue;
        const bottom=floor(x,z);
        if(bottom> -1.22)continue;
        const y=Math.min(-.68,Math.max(bottom+.8,g.y+dy+.46*wobble));
        // A single instanced mesh has no per-fish hardware frustum cull.
        // Keep a complete interaction sphere, even behind a zoomed camera.
        const dist=Math.sqrt(d2+(cam.y-y)**2);
        if(cone&&dist>18&&(!p||(p.x-x)**2+(p.y-y)**2+(p.z-z)**2>13*13)&&
          (!q||(q.x-x)**2+(q.y-y)**2+(q.z-z)**2>13*13)&&
          (x-cam.x)*look.x+(y-cam.y)*look.y+(z-cam.z)*look.z<dist*cone-3)continue;
        const pitch=-.11*cos(2*u+.53*t+k*.27),yaw=Math.atan2(-(g.rx+spread)*s,(g.rz+spread)*c);
        const shock=quake.amount>0?scatter(g,k,x,z,t):null;
        const f=room?roomAvoid(g,k,a,x,y,z,bottom,pitch,yaw,spread,dy,da,t,shock):
          avoid(g,k,x,y,z,yaw,pitch,t,dt,swimmer,shock);
        const fade=smooth(reach,reach-10,dist)*smooth(-1.22,-1.89,bottom);
        if(fade<.015||school.userData.skipFish?.(g,k,t,n))continue;
        tmp.position.set(f?.x??x,f?.y??y,f?.z??z);tmp.scale.setScalar(scale*fade);
        tmp.rotation.set(f?.pitch??pitch,f?.yaw??yaw,-.18+.08*wobble,'YXZ');
        const effort=f?(room?f.effort:clamp(.38*Math.hypot(f.fx,f.fy,f.fz))):0;
        stroke.setXY(n,(t*(12.2-1.81*scale)+g.seed+2.4*k)%tau,.092+.020*effort);
        tmp.updateMatrix();school.setMatrixAt(n++,tmp.matrix);
      }
    }
    school.count=n;school.visible=n!==0;
    // Slots [0,n) are rebuilt together every frame, even after a skipped
    // render. No draw or bite ever samples the unused end of either array.
    if(n)for(const attr of streams){
      attr.clearUpdateRanges();
      if(n<capacity)attr.addUpdateRange(0,n*attr.itemSize);
      attr.needsUpdate=true;
    }
  };
}

function plankton(T,scene,uniforms,height,bubbles){
  const rand=rng(28745),verts=[],param=[];
  for(let i=0;i<1860;i++){
    verts.push(rand(-15,15),rand(-12,12),rand(-15,15));
    param.push(rand(.32,1.21),rand(0,tau),0);
  }
  for(const [x,z] of [[-4.12,-10.5],[4.1,-20.9],[7.4,7.3],[16.2,18.2],[15.6,16.8],[14.5,17.3],[-20.7,9.2],[-15.3,-18.5],[.1,29.4],[18.7,-11.8]]){
    for(let i=0;i<56;i++){
      const ax=x+rand(-.34,.34),az=z+rand(-.35,.35);
      verts.push(ax,height(ax,az)+.10,az);
      param.push(rand(.29,1.19),rand(0,tau),1);
    }
  }
  for(const [x,y,z] of bubbles){
    for(let i=0;i<36;i++){
      verts.push(x+rand(-.21,.21),y+.16,z+rand(-.21,.21));
      param.push(rand(.45,1.42),rand(0,tau),1);
    }
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(verts,3));
  geo.setAttribute('seed',new T.Float32BufferAttribute(param,3));
  const m=new T.ShaderMaterial({
    uniforms,transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    vertexShader:`
      attribute vec3 seed;
      varying float lit,bubble;
      uniform float uTime;
      void main(){
        vec3 p=position;
        bubble=seed.z;
        if(seed.z>.5){
          float cycle=fract(uTime*(.87+.45*seed.x)/max(.1,-p.y)+seed.y);
          p.y=mix(p.y,-.06,cycle);
          p.x+=sin(p.y*2.6+seed.y+uTime)*.10+.33*cycle;
          p.z+=.17*cos(p.y*2.+seed.y-uTime);
        }else{
          p.x+=uTime*.116+.13*sin(seed.y+uTime*.31);
          p.z+=.09*cos(seed.y+uTime*.28);
          p.y+=uTime*.055*seed.x;
          vec3 box=vec3(30.,24.,30.);
          p=mod(p-cameraPosition+.5*box,box)-.5*box+cameraPosition;
        }
        vec4 viewP=viewMatrix*vec4(p,1.);
        float d=length(viewP.xyz);
        float gain=mix(.45,.94,bubble)*(1.-smoothstep(-.63,-.02,p.y));
        lit=gain*smoothstep(.22,1.5,d)*(1.-smoothstep(2.+bubble*4.,11.5+bubble*15.,d));
        gl_Position=projectionMatrix*viewP;
        gl_PointSize=clamp((11.+bubble*70.)*seed.x/max(1.,-viewP.z),1.,36.);
      }`,
    fragmentShader:`
      varying float lit,bubble;
      void main(){
        vec2 q=gl_PointCoord*2.-1.;
        float d=length(q);
        if(d>1.) discard;
        float a=(1.-smoothstep(.05,1.,d))*.84;
        if(bubble>.5){
          a=.055+.57*smoothstep(.57,.87,d)*(1.-smoothstep(.87,1.,d));
          a+=.85*(1.-smoothstep(.06,.32,length(q-vec2(-.38,-.53))));
          a+=.43*(1.-smoothstep(.04,.17,length(q-vec2(.15,.7))));
        }
        gl_FragColor=vec4(.64,1.,1.,a*lit);
      }`
  });
  const points=new T.Points(geo,m);points.frustumCulled=false;
  points.name='Риф · живой планктон';scene.add(points);return points;
}

export function createReef(THREE,scene){
  const T=THREE;
  const sun=new T.Vector3(-.44,.788,.431).normalize();
  scene.background=new T.Color(0x075373);
  scene.fog=new T.FogExp2(0x12687e,.050);
  const domeLight=new T.HemisphereLight(0xc6f6ff,0x4f8376,1.57);
  const sunlight=new T.DirectionalLight(0xfff5d9,2.45);
  sunlight.position.copy(sun).multiplyScalar(16);
  const bounce=new T.DirectionalLight(0x76dcff,.73);
  bounce.position.set(6,2,-8);
  scene.add(domeLight,sunlight,bounce);
  const placed=[],{wave,stone}=textures(T),shore=coastMap(T,placed);
  const uniforms={uLow:{value:false},uReveal:{value:4},uTime:{value:0},uVision:{value:0},uHorizon:{value:86},
    waves:{value:wave},strata:{value:stone},toSun:{value:sun},shadowAtlas:{value:null},...detailMaps(T)};
  const water=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
    vertexShader:waterVertex,fragmentShader:waterFragment,uniforms,side:T.FrontSide,
    depthWrite:false,depthFunc:T.LessEqualDepth
  }));
  water.name='Риф · окно Снеллиуса';water.frustumCulled=false;water.renderOrder=99;scene.add(water);
  const mat=new T.ShaderMaterial({vertexShader:reefVertex,fragmentShader:reefFragment,side:T.DoubleSide,uniforms});
  mat.defaultAttributeValues.frondBend=[0,0,0];
  const kelp=makeKelpBrush(T),tests=makeTestIslets(T,scene,mat,shore,placed);
  const {height,sandAt,canSwim,coralBlocked,hideRockTop,sites,details,terrainTiles,stream,bubbles,refuges,setRoomShoal,menuShoals,setQuakeStrength,beach}=buildWorld(T,scene,sun,mat,kelp,tests);
  const dust=plankton(T,scene,uniforms,height,bubbles);
  function setLowQuality(low){
    uniforms.uLow.value=!!low;
    dust.geometry.setDrawRange(low?1100:0,Infinity);
  }
  const swimmer={position:null,velocity:null,heading:0,species:0,pitch:0};
  function setSwimmer(position,velocity,heading=0,species=0,pitch=0){
    swimmer.position=position;
    swimmer.velocity=position?velocity:null;
    swimmer.heading=heading;
    swimmer.species=species;
    swimmer.pitch=pitch;
  }
  // A local eye adaptation, not a new weather preset. Use the same factor
  // for foreground fog, seabed absorption, mesh cutoffs and shoal visibility.
  let fishVision=false;
  function setFishVision(active){fishVision=!!active;return fishVision;}
  function update(dt,t,camera){
    uniforms.uTime.value=t;
    if(!camera)return;
    const low=uniforms.uLow.value,eye=camera.position;
    const target=fishVision?smooth(-.10,.46,(api.surface?.(eye.x,eye.z,t)??0)-eye.y):0;
    let vision=target+(uniforms.uVision.value-target)*Math.exp(-Math.max(0,dt)*6.6);
    if(Math.abs(vision-target)<.0005)vision=target;
    uniforms.uVision.value=vision;
    // Reuse the existing preloaded rings; no tile regeneration on toggle.
    const reach=uniforms.uHorizon.value=low?70+14*vision:86+18*vision;
    const extra=(low?10:13)*vision;
    if(!api.surface)scene.fog.density=.05*(1-.60*vision);
    shore.update(camera.position.x,camera.position.z);
    tests.update(eye,reach);
    stream(camera,low,t,dt,swimmer,reach,extra,vision);
    beach.flush(dt);
    kelp.update(swimmer,dt,t);
    const tiers=homeTiers[low?0:1];
    for(const mesh of details)showGarden(mesh,camera.position,tiers,extra);
    for(const m of terrainTiles){
      const sphere=m.geometry.boundingSphere;
      m.visible=sphere.center.distanceToSquared(camera.position)<(sphere.radius+reach)**2;
    }
  }
  const api={height,sandAt,canSwim,coralBlocked,hideRockTop,update,sites,setSwimmer,setRoomShoal,setLowQuality,region:tests.zone,zoneAt:tests.zone,
    pressBeach:beach.press,beachDelta:beach.delta,clearBeach:beach.clear,
    setFishVision,setQuakeStrength,get fishVision(){return fishVision;},get visionStrength(){return uniforms.uVision.value;},
    animateLobbyFauna:(dt,t,camera)=>menuShoals(camera,t,uniforms.uLow.value,dt),
    refugeAt:refuges.at,findRefuge:refuges.closest,refuges:refuges.locations,
    islandsNear:(x,z,r)=>islandsNear(x,z,r,placed),islandDemo,placeTestIslets:tests.place,clearTestIslets:tests.clear,
    shallows:shore.map,shoreOrigin:shore.origin};
  return api;
}
