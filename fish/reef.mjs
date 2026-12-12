// Thalassa • a shared, deterministic lagoon. All quantities are metres and seconds.
// No downloaded textures: two small, repeatable wave / limestone maps bake on load.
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
uniform float uTime;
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
  vec3 T=exp(-vec3(.094,.057,.052)*d);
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
uniform float uTime;
varying vec3 P,N,C,K;
void main(){
  P=position;
  if(kind.z>.001){
    float f=.93*uTime+P.z*.41+P.x*.63-P.y*.81;
    P.x+=kind.z*(.29*sin(f)+.14*sin(f*1.63));
    P.z+=kind.z*(.12*cos(f*.84)-.06);
  }
  N=normal; C=ink; K=kind;
  gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);
}
`;
const reefFragment=waterGLSL+`
uniform sampler2D shadowAtlas;
varying vec3 P,N,C,K;
vec4 mineral(vec3 p,vec3 w){
  if(uLow){
    vec4 flatTex=texture2D(strata,p.xz);
    vec4 wallTex=texture2D(strata,vec2(p.x*.70+p.z*.70,p.y));
    return mix(wallTex,flatTex,smoothstep(.17,.93,abs(w.y)));
  }
  w=pow(abs(w),vec3(4.));
  w/=max(.001,w.x+w.y+w.z);
  return texture2D(strata,p.yz)*w.x+texture2D(strata,p.xz)*w.y+texture2D(strata,p.xy)*w.z;
}
void main(){
  vec3 delta=P-cameraPosition;
  float d=max(.001,length(delta));
  vec3 ray=delta/d;
  vec3 n=normalize(N+vec3(.000001));
  vec3 albedo=C;
  float shade=K.y;
  float sand=1.-smoothstep(.10,.9,K.x);
  float surface=1.-smoothstep(1.1,1.5,K.x);
  vec4 pores=mineral(P*.35,n);
  float rim=0.;
  if(surface>.0) {
    vec4 wide=mineral(P*.105,n);
    float silt=texture2D(shadowAtlas,P.xz/128.+.5).r;
    float wet=clamp(.22+wide.r*.76+pores.a*.31,.0,1.);
    vec3 rock=mix(vec3(.042,.039,.031),vec3(.29,.25,.15),smoothstep(.23,.77,wide.r));
    rock=mix(rock,vec3(.109,.17,.068),smoothstep(.46,.68,wide.a)*wet);
    rock*=.41+.45*pores.r+.42*pores.b+.6*pores.g;
    float crevice=smoothstep(.06,.42,abs(.48-pores.r)+.48*pores.g);
    rock*=.51+.69*crevice;
    // Chipped limestone, red encrusting algae and calcareous speckles.
    float bands=sin(P.y*22.+wide.g*3.+pores.r*4.+.94*P.z);
    rock*=.79+.22*smoothstep(-.58,.33,bands+pores.g);
    rock=mix(rock,vec3(.32,.105,.085),smoothstep(.59,.83,pores.a+wide.r*.23)*.53);
    float pitting=smoothstep(.0,.77,pores.g*.43+.78*pores.b);
    rock*=.68+pitting*.52;
    float phase=P.x*6.6+P.z*14.1+wide.a*7.+pores.r*.82+sin(P.z*1.7);
    float ridge=sin(phase)+.25*sin(2.*phase+.92);
    float lines=1.-smoothstep(14.,32.,d);
    vec3 grit=vec3(.90,.81,.55)*(.62+.44*wide.r+.17*pores.b+.075*lines*ridge);
    n=normalize(n+vec3(-.063,0.,-.116)*cos(phase)*sand*lines+(pores.rga-.5)*mix(.24,.73,1.-sand));
    if(!uLow){
      vec3 px=dFdx(P),py=dFdy(P);
      vec3 xg=cross(py,n),yg=cross(n,px);
      float relief=.014*pores.g+.038*pores.r+.024*wide.r;
      float det=dot(px,xg);
      vec3 slope=(xg*dFdx(relief)+yg*dFdy(relief))*sign(det);
      n=normalize(n-max(.0,.62-sand)*slope/max(.000001,abs(det)));
    }
    albedo*=mix(rock,grit,sand);
    shade*=silt;
  }else{
    float polyp=smoothstep(.23,.61,pores.b+.19*pores.g);
    albedo*=.45+.26*pores.r+.31*pores.g+.32*polyp;
    albedo*=vec3(1.16,.94,.96);
    n=normalize(n+(pores.gbr-.5)*.34);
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
function bathymetry(){
  const size=224,W=size+1,step=128/size,r=rng(74873);
  const Y=new Float32Array(W*W), M=new Float32Array(W*W);
  const mesas=shoals.slice();
  for(let i=0;i<36;i++){
    const a=tau*i/36,t=r(39.,54.);
    mesas.push([cos(a)*t,sin(a)*t,r(6.,10.),r(6.,11.),r(-10.,-3.9),r(-1,1)]);
  }
  const transforms=mesas.map(([x,z,w,d,h,a])=>[x,z,w,d,h,sin(a),cos(a)]);
  for(let j=0;j<=size;j++)for(let i=0;i<=size;i++){
    const x=i*step-64,z=j*step-64;
    const wx=x+.72*sin(z*.44+x*.21)+.36*sin(x*1.33-z*.71)+.18*sin(3.6*x+1.2*z);
    const wz=z+.54*cos(x*.66-z*.22)+.32*sin(z*1.51+x*.87)+.14*cos(1.34*x+4.53*z);
    const base=-17.68+.65*sin(x*.16+z*.21)+.55*cos(z*.30-x*.124)+.34*sin(z*.59+x*.47)
      +6.22*Math.exp(-((x/15)**2+((z+14)/16)**2))+2.05*Math.exp(-((x/8.1)**2+(z/17.)**2));
    let y=base, rock=0;
    for(const [cx,cz,rx,rz,h,s,c] of transforms){
      const dx=wx-cx,dz=wz-cz;
      if(Math.abs(dx)>14||Math.abs(dz)>14)continue;
      const q=((dx*c+dz*s)/rx)**2+((dz*c-dx*s)/rz)**2;
      if(q>1.5)continue;
      const w=(1.-smooth(.04,1.39,q))**1.49;
      const candidate=mix(base,h,w);
      if(candidate>y){y=candidate;rock=smooth(.037,.49,w)}
    }
    const rough=.41*sin(x*1.34+cos(z*2.3))+.37*sin(z*2.3+x*.83)+r(-.24,.24);
    const n=i+j*W;
    Y[n]=y+rock*rough+r(-.026,.026);
    M[n]=clamp(rock+.16*rough);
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
    this.p=[];this.n=[];this.c=[];this.k=[];this.layers=[[],[],[],[]];this.i=this.layers[0];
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
  build(T,material){
    const g=new T.BufferGeometry();
    for(const [key,arr] of [['position',this.p],['normal',this.n],['ink',this.c],['kind',this.k]])
      g.setAttribute(key,new T.Float32BufferAttribute(arr,3));
    let total=0;
    const cut=this.layers.map(a=>total+=a.length);
    g.userData.cut=cut;
    const Index=this.p.length/3>65535?Uint32Array:Uint16Array;
    const index=new Index(total);
    let offset=0;
    for(const layer of this.layers){index.set(layer,offset);offset+=layer.length;}
    g.setIndex(new T.BufferAttribute(index,1));g.computeBoundingSphere();this.layers=null;
    this.p=this.n=this.c=this.k=this.i=null;
    return new T.Mesh(g,material);
  }
}

function buildWorld(T,scene,sun,mat){
  const rand=rng(3810016),pick=a=>a[Math.floor(rand()*a.length)],angle=()=>rand(0,tau);
  const {size,W,step,Y,M,mesas,ground,kind}=bathymetry(), O=new Batch(), white=[1,1,1];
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
  const terrain=O.build(T,mat),terrainTiles=[];
  const width=size/4;
  for(let row=0;row<4;row++)for(let col=0;col<4;col++){
    const indices=new Uint16Array(width*width*6),t=new T.BufferGeometry();
    for(let z=0;z<width;z++){
      const start=((row*width+z)*size+col*width)*6;
      indices.set(terrain.geometry.index.array.subarray(start,start+width*6),z*width*6);
    }
    t.setIndex(new T.BufferAttribute(indices,1));
    for(const k in terrain.geometry.attributes)t.setAttribute(k,terrain.geometry.attributes[k]);
    t.boundingSphere=new T.Sphere(new T.Vector3(col*32-48,-10,row*32-48),25);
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
  const obstacles=new Map();
  function mark(x,y,z,rx,rz,h){
    for(let i=Math.floor((x-rx)/4);i<=Math.floor((x+rx)/4);i++)for(let j=Math.floor((z-rz)/4);j<=Math.floor((z+rz)/4);j++){
      const id=i+128*j;
      if(!obstacles.has(id))obstacles.set(id,[]);
      obstacles.get(id).push([x,z,rx,rz,y,h]);
    }
  }
  function height(x,z){
    let y=ground(x,z);
    const nearby=obstacles.get(Math.floor(x/4)+128*Math.floor(z/4));
    if(nearby)for(const [cx,cz,w,d,base,h] of nearby){
      const r=((x-cx)/w)**2+((z-cz)/d)**2;
      if(r<1)y=Math.max(y,base+h*(1.-.56*r*r));
    }
    return y;
  }
  function canSwim(x,y,z){
    if(!(x*x+z*z<46*46 && y<-.45 && y>height(x,z)+.50))return false;
    if(Math.abs(z)<2.35&&y>-10.8){
      const radial=Math.hypot(x,(y+10.40)*.94);
      if(((radial-5.66)/1.74)**2+((z-.21*sin(x*.6))/2.25)**2<1.)return false;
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
        const x=ca*(5.66+1.25*cv*r),y=-10.40+sa*(6.04+1.37*cv*r),z=sv*r*1.71+.21*sin(x*.6);
        b.add(x,y,z,ca*cv,sa*cv,sv,white,rand(.84,1.22),1,.67+.33*sa*cv);
        if(sa*cv>.47&&rand()<.41)ledges.push([x,y-.085,z,rand(.35,.89)]);
      }
      if(i)b.join(prev,start,sides);
      prev=start;
      const aY=-10.4+6.04*sa,x=ca*5.66,s=Math.max(0,aY-ground(x,0));
      if(i%3===0)imprint(x-s*sunX,-s*sunZ,1.88,2.32,.27);
    }
  }
  const rockPalette=[0xeadbbe,0xccc299,0xb6ae8b,0xe0b2a3,0xe0dbce].map(rgb);
  function boulder(x,y,z,w,h,d,large){
    const b=cell(x,z),sides=large?9:6,phase=angle(),stone=pick(rockPalette);
    b.i=b.layers[large?0:3];
    const rings=large?[[0,.78],[.46,1],[.78,.83],[.92,.49]]:[[0,.84],[.64,1]];
    let prev;
    const tilt=rand(-.16,.16),ax=rand(-.12,.12);
    for(const [ty,rad] of rings){
      const base=b.p.length/3;
      for(let i=0;i<sides;i++){
        const a=phase+tau*i/sides,c=cos(a),s=sin(a),r=rad*rand(.84,1.13);
        const px=x+w*(c*r+ty*tilt),pz=z+d*(s*r+ty*ax);
        const py=y+h*(ty+rand(-.07,.07));
        b.add(px,py,pz,c*rad,(ty-.28)*1.41,s*rad,stone,rand(.94,1.37),1,.52+ty*.45);
      }
      if(prev!==undefined)b.join(prev,base,sides);
      prev=base;
    }
    b.cap(prev,b.add(x+w*tilt,y+h,z+d*ax,0,1,0,stone,1.13,1),sides);
    if(large){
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
      const rad=rand(.35,1.25),h=Math.min(rand(.45,1.65)*rad,-2.4-y);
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
  function stalk(b,x,y,z,x1,y1,z1,r,s,c,end,tip,light=1){
    const w=x1-x,v=y1-y,u=z1-z,h=Math.hypot(w,u)||1,len=Math.hypot(w,v,u)||1;
    const ax=u/h,az=-w/h,bx=-w*v/(len*h),by=h/len,bz=-u*v/(len*h);
    const first=b.p.length/3,n=4;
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
    stalk(b,x,y-.045,z,ax,y+h*.29,az,.098*h,.055*h,base,base,false,.71);
    const count=flat?7:6;
    for(let i=0;i<count;i++){
      const phi=tau*i/count+a+rand(-.31,.31),span=h*rand(.25,.55);
      const bx=ax+(flat?dx*(i/(count-1)-.5)*1.3*h:cos(phi)*span);
      const bz=az+(flat?dz*(i/(count-1)-.5)*1.3*h:sin(phi)*span);
      const by=y+h*rand(.50,.79);
      stalk(b,ax,y+h*.25,az,bx,by,bz,h*.055,h*.034,base,base,false);
      for(let j=-1;j<=1;j++){
        const t=j===0?.99:rand(.63,.98),sp=h*rand(.099,.19)*j,a2=flat?a+rand(-.3,.3):phi+1.42;
        const tx=bx+sp*cos(a2)+rand(-.06,.06)*h,ty=by+rand(.09,.33)*h,tz=bz+sp*sin(a2)+rand(-.06,.06)*h;
        stalk(b,mix(ax,bx,t),mix(y+h*.24,by,t),mix(az,bz,t),tx,ty,tz,.032*h,.022*h,base,iv,true,1.12);
      }
    }
  }
  function plates(b,x,y,z,h){
    const base=pick(plateInk),rim=tint(base,ivory,.27),a0=angle();
    const count=3+Math.floor(rand()*3);
    for(let j=0;j<count;j++){
      const phi=a0+2.4*j,r=rand(.44,.72)*h*(1-.34*j/count),off=j===0?0:.32*h;
      const px=x+off*cos(phi),pz=z+off*sin(phi),py=y+h*j*.108;
      const first=b.add(px,y-.08,pz,0,-1,0,base,.35),n=15;
      const apex=b.add(px,py+.16*h,pz,0,1,0,base,.76);
      const aa=b.p.length/3,phase=angle();
      for(let k=0;k<3;k++)for(let i=0;i<n;i++){
        const a=tau*i/n,c=cos(a),s=sin(a),ratio=[.81,1,.924][k];
        const radius=r*(1+.082*sin(5*a+phase)+.085*sin(3*a-2*phase))*ratio;
        const ly=py+h*(.26+.053*sin(4*a+phase)+.03*sin(7*a+phase)+.062*cos(a+phi));
        b.add(px+radius*c,ly-(k===0?.055*h:k===2?.018*h:0),pz+radius*s,c*.13,k===0?-.85:1,s*.13,
          k===1?rim:base,k===0?.63:(k===1?1.18:1.15));
      }
      b.cap(aa,first,n);b.join(aa,aa+n,n);b.join(aa+n,aa+n*2,n);b.cap(aa+n*2,apex,n);
    }
  }
  function chimney(b,x,y,z,h){
    const c=pick(tubeInk),edge=tint(c,ivory,.32),n=8;
    const count=rand(4,7);
    for(let j=0;j<count;j++){
      const a=j*2.4,dh=h*rand(.46,1.05),r=h*rand(.082,.131),dx=cos(a)*h,dz=sin(a)*h;
      const f=j===0?0:rand(.14,.34);
      const x0=x+dx*f,z0=z+dz*f,tilt=rand(.03,.16);
      let prev;
      for(const [v,w,gain,lip] of [[-.15,.92,.43,false],[.79,1.,.94,false],[1,1.15,1.32,true],[.97,.74,.92,true],[.55,.6,.08,false]]){
        const top=b.p.length/3;
        for(let i=0;i<n;i++){
          const u=tau*i/n+2.05,cx=cos(u),cz=sin(u),t=w<.8?-1:1;
          b.add(x0+dx*v*tilt+r*w*cx,y+v*dh+.1*r*sin(3*u+a),z0+dz*v*tilt+r*w*cz,cx*t,lip?.67:.095,cz*t,lip?edge:c,gain);
        }
        if(prev!==undefined)b.join(prev,top,n);prev=top;
      }
      b.cap(prev,b.add(x0+dx*.55*tilt,y+dh*.39,z0+dz*.55*tilt,0,1,0,c,.04),n);
    }
  }
  function grass(b,x,y,z,h,tall=false){
    const base=pick(weedInk),tip=tint(base,ivory,tall?.12:.21),n=tall?9:5;
    const count=tall?9:7;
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
          col,.39+f*.92,3,1,f*(tall?.52:.32)*len);
        if(j){
          const p=from+j*2;b.i.push(p-2,p,p+1,p-2,p+1,p-1);
        }
      }
    }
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
    const m=batch.build(T,mat);
    m.name='Риф · коралловый сад';m.geometry.boundingSphere.radius+=1.6;
    scene.add(m);details.push(m);
  }
  const sites=[
    [0,-8.7,.18,'Каменная арка'],
    [19,-9.4,-11,'Лес ламинарий'],
    [15.7,-12.5,17.3,'Голубые ключи'],
    [-21.4,-8.2,9.6,'Сад горгонарий'],
    [-16.3,-6.8,-18.7,'Янтарная отмель'],
    [0,-9.1,29.5,'Бирюзовый пролив']
  ].map(([x,y,z,label])=>({x,y:Math.max(y,height(x,z)+1.6),z,label}));
  return {height,canSwim,sites,details,terrainTiles};
}

// Motes are anchored in world space and wrap beyond their visibility range.
// Bubble streams have a moving rim, a tiny specular lobe and a hollow centre.
function plankton(T,scene,uniforms,height){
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
  const {wave,stone}=textures(T);
  const uniforms={uLow:{value:false},uTime:{value:0},waves:{value:wave},strata:{value:stone},toSun:{value:sun},shadowAtlas:{value:null}};
  const water=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
    vertexShader:waterVertex,fragmentShader:waterFragment,uniforms,side:T.FrontSide,
    depthWrite:false,depthFunc:T.LessEqualDepth
  }));
  water.name='Риф · окно Снеллиуса';water.frustumCulled=false;water.renderOrder=99;scene.add(water);
  const mat=new T.ShaderMaterial({vertexShader:reefVertex,fragmentShader:reefFragment,side:T.DoubleSide,uniforms});
  const {height,canSwim,sites,details,terrainTiles}=buildWorld(T,scene,sun,mat);
  const dust=plankton(T,scene,uniforms,height);
  function setLowQuality(low){
    uniforms.uLow.value=!!low;
    dust.geometry.setDrawRange(low?1100:0,Infinity);
  }
  function update(dt,t,camera){
    uniforms.uTime.value=t;
    if(!camera)return;
    const low=uniforms.uLow.value;
    for(const mesh of details){
      const g=mesh.geometry,dist=g.boundingSphere.center.distanceTo(camera.position);
      mesh.visible=dist<(low?30:42);
      const lod=low?(dist<11?2:dist<19?1:0):(dist<22?3:dist<28?2:dist<35?1:0);
      g.setDrawRange(0,g.userData.cut[lod]);
    }
    for(const m of terrainTiles){
      m.visible=m.geometry.boundingSphere.center.distanceToSquared(camera.position)<(low?4900:8100);
    }
  }
  return {height,canSwim,update,sites,setLowQuality};
}
