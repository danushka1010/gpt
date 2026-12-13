// Тихий риф • wind chop, the air–sea boundary and suspended-light scattering.
// All lengths are in metres. The simulation and renderer share one wave table.
const swell=[
 [ .067, .64, 1.04,2.81, .74],
 [ .046,-1.61,.49,3.78,2.62],
 [ .031, 1.92,1.80,5.02,4.34],
 [ .014,-2.81,3.57,6.49,5.65],
 [ .009, 4.09,5.30,8.16,1.32]
];
// The extra long waves have a coherent wind direction with a crossing sea.
// Each coefficient enters exactly the same sum on CPU and in the vertex stage.
const front=[
 [ .505, .24, .42,2.22, 2.1],
 [ .296, .49, .61,2.76, -.62],
 [ .157,-.60, .77,3.09, 1.7],
 [ .112, .96,-.44,3.26,2.48],
 [ .071,1.09,1.79,4.53,3.44],
 [ .035,3.31,1.73,5.93,1.41],
];
export function seaLevel(x,z,t=0,storm=0,night=0){
 let s=0;
 for(let i=0;i<swell.length;i++){const a=swell[i];s+=a[0]*Math.sin(x*a[1]+z*a[2]-t*a[3]+a[4]);}
 s*=1.-night*.51;
 if(storm>.0001)for(let i=0;i<front.length;i++){
   const a=front[i];s+=storm*a[0]*Math.sin(x*a[1]+z*a[2]-t*a[3]+a[4]);
 }
 return s;
}
function waveCode(waves){
 return waves.map(([a,x,z,w,p])=>`
 {const vec2 k=vec2(${x.toFixed(4)},${z.toFixed(4)});
 float q=dot(k,p)-${w.toFixed(4)}*time+(${p.toFixed(4)});
 h+=${a.toFixed(4)}*vec3(sin(q),k*cos(q));}`).join('');
}
const swellField=`
uniform vec3 uMood;
vec3 chop(vec2 p,float time){
 vec3 h=vec3(0.);
 ${waveCode(swell)}
 vec3 sea=h*(1.-uMood.y*.51);
 if(uMood.x>.0001){
  h=vec3(0.);
  ${waveCode(front)}
  sea+=h*uMood.x;
 }
 return sea;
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
// Tileable short wind waves. Integer wave numbers keep the slopes continuous
// across mip levels; their principal direction is along the wind, with a
// broader spread at short wavelengths. RG = slopes, B = crest compression,
// A = air pockets. Compute once, not per-frame/per-fragment wave loops.
function windRipples(T){
 const n=256,m=n-1,count=n*n,bytes=new Uint8ClampedArray(4*count);
 const sx=new Float32Array(count),sz=new Float32Array(count),heave=new Float32Array(count);
 const sine=Float32Array.from({length:n},(_,i)=>Math.sin(2*Math.PI*i/n));
 let seed=470218;
 const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
 for(let k=0;k<24;k++){
  const f=k/24,r=6+39*f*f,ang=1.04+(random()-.5)*(.89+1.37*f);
  const x=Math.round(r*Math.cos(ang)),z=Math.round(r*Math.sin(ang));
  const a=(.96-.49*f)*(.72+.4*random()),ax=a*x/r,az=a*z/r;
  const phase=random()*n|0;
  for(let j=0;j<n;j++)for(let i=0,p=n*j,q=phase+j*z;i<n;i++,p++,q+=x){
   const slope=sine[q&m];
   sx[p]+=ax*slope;sz[p]+=az*slope;
   heave[p]+=a*sine[(q+64)&m];
  }
 }
 for(let i=0;i<count;i++){
  bytes[4*i]=127.5+sx[i]*25;bytes[4*i+1]=127.5+sz[i]*25;
  bytes[4*i+2]=127.5+heave[i]*22;
  bytes[4*i+3]=random()*82;
 }
 // Irregular wreaths of foam around transparent bubble centres.
 for(let k=0;k<1960;k++){
  const x=random()*n,y=random()*n,r=1.02+6.7*random()**4,w=Math.ceil(r);
  const a=120+135*random(),inv=1/(r*r);
  for(let j=-w;j<=w;j++)for(let i=-w;i<=w;i++){
   const u=i+.5-x%1,v=j+.5-y%1,d=(u*u+v*v)*inv;
   if(d>=1)continue;
   const p=4*(((i+(x|0))&m)+n*((j+(y|0))&m))+3;
   const edge=Math.max(0,1-Math.abs(d-.58)*2.4);
   bytes[p]=Math.max(bytes[p],a*(.28+.72*edge));
  }
 }
 const map=new T.DataTexture(new Uint8Array(bytes.buffer),n,n,T.RGBAFormat);
 map.wrapS=map.wrapT=T.RepeatWrapping;
 map.generateMipmaps=true;map.minFilter=T.LinearMipmapLinearFilter;
 map.magFilter=T.LinearFilter;map.needsUpdate=true;
 return map;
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
uniform float uTime, uWaterDepth, uCloudFire, uVision, uDawn, uBioGlow, uPlainNight;
uniform vec3 uMood;
uniform bool uPublicSky;
uniform vec3 uCycleSun, uCycleMoon;
vec3 palette(vec3 daylight,vec3 storm,vec3 night,vec3 bronze){
  return daylight+uMood.x*(storm-daylight)+uMood.y*(night-daylight)+uMood.z*(bronze-daylight);
}
vec3 reefTint(){
 vec3 warm=mix(vec3(1.29,.81,.47),vec3(1.26,.94,.74),uDawn);
 if(uPublicSky)warm=mix(vec3(1.37,.76,.46),vec3(1.19,.86,1.02),uDawn);
 return palette(vec3(1.),vec3(.31,.42,.51)+uCloudFire*.13,mix(vec3(.135,.247,.429),vec3(.140,.188,.254),uPlainNight),
   warm);
}
float sunGain(){ return max(.03,1.-dot(uMood,vec3(.91,.96,.37)))*(1.-smoothstep(.72,.998,uMood.x)); }

uniform sampler2D waves, strata, uBraid, uStreak;
uniform bool uLow;
uniform vec3 toSun;
const mat2 R=mat2(.80,.60,-.60,.80);
vec3 airSun(){
 vec2 v=toSun.xz*1.333;
 return vec3(v.x,sqrt(max(1.-dot(v,v),.001)),v.y);
}
vec3 skySun(){return uPublicSky?uCycleSun:airSun();}
float sunAbove(){return uPublicSky?smoothstep(-.014,.077,uCycleSun.y):1.;}
vec3 medium(vec3 col,vec3 dir,float dist,float visibility){
  // Exclude the part of the camera ray in air, especially during a leap.
  float enter=clamp(-uWaterDepth/max(.0001,-dir.y),0.,dist);
  float d=dist-enter;
  // Cliff faces and beaches can cross the waterline. Absorb only the
  // underwater length, never the part of a ray in the open sky.
  if(uWaterDepth>0.&&dir.y>.0001)d=min(d,uWaterDepth/dir.y);
  if(d<.0001)return col;
  vec3 eye=cameraPosition+dir*enter;
  float eyeDepth=max(0.,-eye.y);
  float depth=exp(-eyeDepth*.048);
  float twilight=1.-smoothstep(29.,107.,eyeDepth);
  float up=clamp(.24+.82*dir.y,.0,1.);
  float sun=max(0.,dot(dir,toSun)), s2=sun*sun;
  vec3 nearSea=mix(vec3(.001,.008,.038),vec3(.002,.103,.188),depth);
  vec3 brightSea=mix(vec3(.003,.087,.208),vec3(.026,.49,.71),depth);
  vec3 haze=mix(nearSea,brightSea,up)+vec3(.037,.165,.179)*s2;
  haze*=.71+.39*depth;
  haze=mix(vec3(.0013,.006,.017),haze,.095+.905*twilight);
  // Surface glow reads from the trench without lighting its entire water column.
  haze+=vec3(.002,.025,.044)*pow(max(.0,dir.y),4.)*exp(-eyeDepth*.018);
  vec3 nocturne=vec3(.003,.012,.032)+(.085+.9*up)*vec3(.009,.036,.083)*depth;
  nocturne+=vec3(.020,.046,.066)*s2*s2*depth;
  vec3 moonlit=vec3(.0028,.0075,.014)+(.05+.95*up)*vec3(.010,.021,.038)*depth;
  moonlit+=vec3(.025,.035,.052)*s2*s2*depth;
  nocturne=mix(nocturne,moonlit,uPlainNight);
  vec3 warm=mix(haze*mix(vec3(1.63,.62,.35),vec3(1.30,.85,.78),uDawn),
                mix(vec3(.21,.138,.051),vec3(.24,.167,.133),uDawn),.17+.23*up);
  if(uPublicSky&&uMood.z>.0001){
    vec3 shoreGlow=mix(vec3(.29,.139,.085),vec3(.195,.107,.212),uDawn);
    warm=mix(haze*mix(vec3(1.6,.65,.53),vec3(1.45,.65,.96),uDawn),shoreGlow,.27+.27*up);
  }
  haze=palette(haze,mix(haze*.26,vec3(.032,.061,.076),.31)+vec3(.032,.069,.114)*uCloudFire*(.39+up),
      nocturne,warm);
  // Fish vision resolves more contrast through the water, not through
  // walls. Retain wavelength-dependent absorption and the weather palette.
  float path=d*(1.-.60*uVision);
  vec3 trans=exp(-vec3(.098,.056,.049)*path*(1.+uMood.x*.38))*visibility;
  vec3 result=col*trans+haze*(1.-trans);
  // The cloud deck occludes the direct sun. Do not integrate five shaft
  // samples, a polar projection and a streak lookup for every pixel in rain.
  if(uMood.x>=.998)return max(vec3(0.),result);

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
  vec3 beamColor=palette(vec3(.432,.94,1.),vec3(.38,.69,1.),mix(vec3(.14,.45,.96),vec3(.23,.35,.52),uPlainNight),
    mix(vec3(1.64,.883,.422),uPublicSky?vec3(1.49,.90,1.19):vec3(1.36,1.06,.82),uDawn));
  return max(vec3(.0),result+beamColor*light*sunGain()*(1.-.47*uVision));
}
vec3 medium(vec3 col,vec3 dir,float dist){return medium(col,dir,dist,1.);}
`;
const atmosphere=`
uniform sampler2D uLightning;
uniform vec4 uCell;
// Project both the view ray and the sea's reflected/refracted ray onto the
// same storm cell. This keeps the channel attached to the horizon during a
// turn and breaks it up naturally through the moving Snell window below.
vec3 discharge(vec3 D,float cloud){
  float along=dot(D.xz,uCell.xy);
  float p=max(.0,along+.29*D.y);
  float corona=p*p;p=corona*corona;
  vec3 haze=vec3(.31,.47,.82)*(.095+.46*p*p)*(1.-.44*cloud);
  if(along>.42 && D.y>-.018){
    vec2 ray=vec2(dot(D.xz,vec2(uCell.y,-uCell.x)),D.y);
    vec2 uv=ray*(uCell.z/along)*vec2(1.333333,1.)+vec2(.5,uCell.w);
    if(uv.x>0. && uv.y>=0. && uv.x<1. && uv.y<1.){
      float arc=textureLod(uLightning,uv,.7).r;
      haze+=vec3(.51,.72,1.)*arc*(1.9+arc*14.)*(1.-smoothstep(.80,1.,uv.y));
    }
  }
  return haze*uCloudFire;
}
float starHash(vec2 p){
 vec3 a=fract(vec3(p.xyx)*vec3(.1091,.1337,.1093));
 a+=dot(a,a.yzx+19.19);return fract((a.x+a.y)*a.z);
}
vec3 skyColor(vec3 D,bool detail){
  vec3 lightDir=skySun();
  float m=clamp(dot(D,lightDir),0.,1.),y=max(.0,D.y);
  vec3 sky=mix(vec3(.028,.192,.586),vec3(.76,.995,1.21),exp(-y*6.2));
  vec2 uv=D.xz*.17/(y+.085)+vec2(1.,.41)*uTime*(.0034);
  float n=.54;
  if(detail||uMood.x>.001||uMood.z>.001){
    vec4 vapour=texture2D(strata,uv);
    n=.79*vapour.r+.21*texture2D(strata,uv*2.19+.13*vapour.g).r;
    if(uMood.x<.998){
      float clouds=smoothstep(.51,.77,n)*smoothstep(.0,.16,y);
      vec3 cloud=mix(vec3(.69,.85,1.),vec3(2.25,2.41,2.60),smoothstep(.46,.82,n)+.17*m);
      sky=mix(sky,cloud,clouds);
    }
  }
  if(uMood.x<.998)sky+=sunAbove()*vec3(1.,.798,.533)*(.25*pow(m,7.)+1.81*pow(m,92.)+23.*pow(m,1430.)+76.*smoothstep(.99974,.99996,m));
  vec3 blue=sky;
  if(uMood.x>.0001){
    float cloudBank=texture2D(strata,uv*.58+vec2(.61,-.12)+uTime*vec2(.006,.002)).g;
    float ragged=texture2D(strata,uv*1.72+vec2(.1,.75)+uTime*vec2(.013,.005)).r;
    n+=.29*(ragged-.5);
    float turbulence=clamp((n-.29)*1.91+cloudBank*.25,0.,1.);
    vec3 anvil=mix(vec3(.121,.171,.203),vec3(.017,.028,.054),smoothstep(.16,.88,turbulence));
    anvil+=vec3(.050,.072,.115)*max(.0,1.-abs(n-.52)*13.)*.39;
    vec3 silver=mix(vec3(.103,.159,.207),anvil,smoothstep(.00,.19,y));
    if(uCloudFire>.001)silver+=discharge(D,turbulence);
    if(uMood.x>=.998)return silver;
    sky+=uMood.x*(silver-blue);
  }
  if(uMood.y>.0001){
    vec3 night=mix(vec3(.002,.005,.019),vec3(.022,.054,.103),exp(-y*4.8));
    night=mix(night,mix(vec3(.003,.006,.014),vec3(.028,.042,.067),exp(-y*4.8)),uPlainNight);
    float veil=smoothstep(.49,.84,n)*smoothstep(.0,.17,y);
    if(detail){
      vec2 g=D.xz/(.54+y)*80.;
      vec2 cell=floor(g);
      float seed=starHash(cell);
      vec2 diff=fract(g)-.25-.5*fract(seed*vec2(537.,833.));
      float star=1.-smoothstep(.001,.019+.035*fract(seed*139.),dot(diff,diff));
      star*=smoothstep(.931,.999,seed)*smoothstep(.08,.36,y)*(1.-veil);
      night+=mix(vec3(.45,.61,.87),vec3(.87,.74,.61),fract(seed*937.))*star;
    }
    // The moon, its halo and the silver lining of passing clouds use the
    // same direction as the reflection and the refracted shafts below.
    float moonDot=clamp(dot(D,uCycleMoon),0.,1.);
    float moon=uPublicSky?moonDot:mix(m,moonDot,uPlainNight);
    float halo=pow(moon,29.);
    night+=vec3(.026,.044,.070)*veil*(.32+1.28*halo);
    night+=vec3(.68,.81,1.)*(.093*halo+.43*pow(moon,957.))*(1.-.56*veil);
    night+=vec3(1.90,2.03,2.18)*smoothstep(.99972,.99981,moon)*(1.-.80*veil);
    sky+=uMood.y*(night-blue);
  }
  if(uMood.z>.0001){
    float band=exp(-max(0.,y)*4.9);
    vec3 gold=mix(mix(vec3(.069,.087,.228),vec3(.085,.114,.29),uDawn),
                  mix(vec3(1.69,.57,.193),vec3(1.42,.77,.52),uDawn),band);
    float sheet=smoothstep(.49,.73,n)*smoothstep(.0,.2,y);
    gold=mix(gold,mix(mix(vec3(.105,.062,.108),vec3(.118,.094,.178),uDawn),
                      mix(vec3(.88,.31,.128),vec3(.89,.51,.42),uDawn),m),sheet*.75);
    if(uPublicSky){
      // One low, warm arc; tinted undersides of passing clouds and a muted
      // opposite horizon. This is the same sky seen through Snell's window.
      vec2 az=normalize(D.xz+vec2(.0001));
      float ahead=clamp(dot(az,normalize(lightDir.xz)),0.,1.);
      float front=.38+.62*ahead*ahead;
      float low=exp(-y*5.1), blush=exp(-abs(y-.19)*6.4);
      vec3 horizon=mix(vec3(1.48,.42,.129),vec3(1.12,.43,.63),uDawn);
      vec3 zenith=mix(vec3(.059,.090,.199),vec3(.101,.105,.282),uDawn);
      vec3 streak=mix(vec3(.53,.147,.085),vec3(.47,.173,.363),uDawn);
      gold=mix(zenith,horizon*front,low)+streak*blush*(.37+.63*ahead)*.62;
      gold=mix(gold,mix(zenith*.60,streak*(.83+.65*ahead),
        smoothstep(.47,.79,n)),sheet*.75);
      gold+=horizon*(.35*pow(ahead,8.)*low+
        sunAbove()*(.86*pow(m,92.)+15.*smoothstep(.99957,.99990,m)));
    }else{
      gold+=mix(vec3(1.,.42,.092),vec3(1.,.65,.43),uDawn)*(.84*pow(m,9.)+2.4*pow(m,176.)+38.*smoothstep(.9992,.99987,m));
    }
    sky+=uMood.z*(gold-blue);
  }
  return max(vec3(0.),sky);
}
`;
const finish=`
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
const dome=column+atmosphere+`
varying vec3 dir;
void main(){
 vec3 D=normalize(dir), light=skySun();
 if(uWaterDepth<0.){
   vec3 sky=skyColor(D,!uLow);
   vec3 horizon=mix(vec3(.008,.167,.224),vec3(.11,.39,.52),smoothstep(-.23,.0,D.y));
   horizon+=sunAbove()*vec3(2.,1.5,.71)*pow(max(.0,dot(D.xz,normalize(light.xz))),89.)*smoothstep(-.12,0.,D.y);
   horizon=palette(horizon,vec3(.060,.104,.14),vec3(.009,.032,.065),horizon*vec3(2.16,.698,.301));
   gl_FragColor=vec4(mix(horizon,sky,smoothstep(-.005,.0005,D.y)),1.);
 } else {
   float range=min(111.,uWaterDepth/max(.000001,D.y));
   vec3 lightTop=mix(vec3(.001,.061,.109),vec3(.049,.51,.63),smoothstep(-.14,.32,D.y));
   gl_FragColor=vec4(medium(lightTop*reefTint(),D,range),1.);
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
uniform sampler2D uShallows,uRipples;
uniform vec2 uShoreOrigin;
uniform bool uHasShore;
float shoreAt(vec2 p){
  vec2 uv=(p-uShoreOrigin)/128.;
  if(!uHasShore||any(lessThan(uv,vec2(.004)))||any(greaterThan(uv,vec2(.996))))return -4.;
  return texture2D(uShallows,uv).r*7.-4.;
}
// Impact crowns expand in the water plane, not in screen space. The falloff
// removes thin rings as soon as their angular size cannot resolve the width.
float impact(in vec2 p,inout vec2 slope){
  vec2 k=p*2.55,cell=floor(k);
  float a=starHash(cell+vec2(.11,.4));
  // The largest ring and its jitter stay inside the source cell.
  vec2 offset=.32*(vec2(a,starHash(cell.yx+52.4))-.5);
  vec2 q=fract(k)-.5-offset;
  float radius=length(q),phase=fract((1.3+.87*a)*uTime+53.08*a);
  float x=radius-phase*(.20+.19*a);
  float intensity=(1.-phase)*smoothstep(.0,.075,phase)*(1.-smoothstep(.21,.33,radius));
  float ring=1.-smoothstep(.011,.063,abs(x));
  slope+=q*(ring*intensity*.83*sin(x*67.));
  return ring*intensity*(.25+.46*a);
}
void main(){
  bool seenAbove=gl_FrontFacing;
  if((uWaterDepth>.08&&seenAbove)||(uWaterDepth<-.08&&!seenAbove))discard;
  vec3 delta=vSeaPosition-cameraPosition;
  float d=length(delta);
  vec3 D=delta/max(d,.0001);
  vec2 st=vSeaPosition.xz;
  // The long axis of a pixel's footprint on the sea grows much faster
  // than range towards the horizon. Filter on that axis before reflection.
  vec2 fx=dFdx(st),fy=dFdy(st);
  float footprint=sqrt(max(dot(fx,fx),dot(fy,fy)));
  float resolved=1.-smoothstep(.023,.151,footprint);
  float closeBand=1.-smoothstep(.010,.055,footprint);
  vec2 drift=uTime*vec2(.0095,-.0051);
  vec4 swell=texture2D(waves,.046*st+drift);
  vec2 n0=swell.xy-.5;
  vec2 n1=texture2D(waves,R*st*.088-drift*.76+.044*n0).xy-.5;
  vec4 shortSea=texture2D(waves,st*.258+drift*.63-.09*n1);
  vec2 n2=(shortSea.xy-.5)*(.38+.62*resolved);
  vec2 slope=.48*n0+.34*R*n1+.238*n2;
  // Small ripples bunch on windward faces and stretch in the lee.
  // Use two time scales and a slowly varying warp, never a screen decal.
  vec4 ripple=vec4(.5,.5,shortSea.a,shortSea.b);
  if(!uLow){
    ripple=texture2D(uRipples,st*.762-uTime*vec2(.088,.149)+.091*n1+.054*n2);
    float exposure=.69+.64*smoothstep(.24,.82,shortSea.a+.25*n0.y);
    slope+=(ripple.xy-.5)*(.20+.120*closeBand)*exposure*resolved;
  }
  slope*=1.+uMood.x*.56-uMood.y*.33;
  float spindrift=0.;
  if(uMood.x>.001 && !uLow && d<14.){
    vec2 waveslope=vec2(.0);
    float drop=impact(st+uTime*vec2(.014,.009),waveslope);
    float amount=uMood.x*(1.-smoothstep(5.,14.,d));
    spindrift=drop*amount;
    slope+=waveslope*amount;
  }
  slope*=seenAbove?.74:.95;
  slope-=vSeaSlope;
  float capillaryWeight=0.,crestLine=0.;
  if(!seenAbove && d<35.){
    // Near the underside, normal variation comes from intersecting
    // capillary ripples, not a tiled white pattern pasted onto the waves.
    vec3 capillary=texture2D(waves,R*st*vec2(.82,1.47)+drift*2.7+.096*n2).xyz;
    capillaryWeight=resolved*(1.-smoothstep(7.2,35.,d))*smoothstep(.075,.58,D.y);
    float crossings=capillary.z*.48+ripple.z*.52;
    crestLine=smoothstep(.53,.77,crossings);
    slope+=capillaryWeight*(.078+.113*closeBand)*R*(capillary.xy-.5);
  }
  vec3 N=normalize(vec3(slope.x,1.,slope.y));
  // Short-lived light on moving wave crests, not a glowing caustic
  // texture laid over the entire surface. Both sides see the same patch.
  float bloom=0.;
  if(uBioGlow>.001){
    float compress=smoothstep(.015,.060,vSeaPosition.y+.018*(swell.a-.5));
    float flecks=smoothstep(.18,.68,swell.b+.42*length(n2));
    bloom=uBioGlow*compress*flecks*(.28+.72*smoothstep(.31,.79,swell.a))*(uPublicSky?1.:.27);
  }
  if(seenAbove){
    float shore=shoreAt(st);
    float shoal=smoothstep(-3.4,-.64,shore);
    float beachDistance=vSeaPosition.y-shore;
    float shoreline=0.;
    if(shore> -1.8){
      // Narrow aerated lip, then a broken lace trail as the swash recedes.
      float backwash=sin(shore*11.6+uTime*2.1+swell.a*4.5+1.3*shortSea.a);
      float foamEdge=beachDistance+.152*(shortSea.a-.5)+.071*(ripple.z-.5);
      float fringe=1.-smoothstep(.056,.241,foamEdge);
      float wake=(1.-smoothstep(.20,.87,foamEdge))*smoothstep(-.42,.89,backwash);
      float pockets=smoothstep(.15,.73,ripple.w+.36*shortSea.b+.28*ripple.z);
      shoreline=(fringe*.71+wake*.49)*(.17+.83*pockets)*smoothstep(-.29,-.025,beachDistance);
    }
    // Dielectric interface. The transmitted colour comes directly from the
    // submerged scene in the framebuffer, so a breaching fish stays visible.
    float cosView=clamp(dot(-D,N),.001,1.);
    vec3 r=reflect(D,N);
    vec3 air=skySun();
    float F=.02037+.97963*pow(1.-cosView,5.);
    F=mix(F,.99,smoothstep(52.,220.,d));
    vec3 refl=skyColor(r,false)*vec3(.45,.70,.87);
    // Refraction shortens sightlines across a grazing water surface.
    float grazing=1.-smoothstep(.007,.23,-D.y);
    F=mix(F,1.,grazing*.69);
    vec3 body=mix(vec3(.004,.159,.223),vec3(.021,.457,.44),.19+.69*swell.a);
    float gleam=clamp(dot(r,air),0.,1.);
    // Conserve the glint's energy as subpixel waves become unresolved.
    float focus=.17+.42*resolved+.41*closeBand;
    float spec=sunAbove()*(pow(gleam,340.*focus)*3.9+pow(gleam,1420.*focus)*42.)*focus*max(.0,1.-uMood.x-.95*uMood.y);
    body=palette(body,body*vec3(.37,.29,.34)+vec3(.003,.011,.016),body*vec3(.056,.106,.253),body*vec3(2.76,.50,.28));
    float white=smoothstep(.25,.64,vSeaPosition.y+.21*swell.b+length(vSeaSlope)*.45)*uMood.x;
    float froth=white*smoothstep(.34,.76,swell.a+.19*n0.y+.31*n2.x+.38*(shortSea.a-.5));
    froth*=.53+.47*smoothstep(.11,.79,ripple.w+.3*ripple.z);
    body=mix(body,body*vec3(1.09,1.27,1.12)+vec3(.015,.058,.041),shoal*.67);
    float turb=(.26+.65*smoothstep(1.,17.,d))*(1.-.38*shoal);
    float a=turb+(1.-turb)*F;
    vec3 sea=(refl*F+body*(1.-F)*turb)/a+mix(vec3(1.,.80,.49),vec3(.62,.81,1.),uMood.y)*spec;
    float silver=uPublicSky?uMood.y:uPlainNight;
    if(silver>.001){
      float moon=max(0.,dot(r,uCycleMoon));
      vec3 lunar=mix(vec3(.36,.52,.78),vec3(.43,.53,.67),uPlainNight);
      sea+=lunar*silver*F*focus*(.14*pow(moon,190.*focus)+.42*pow(moon,810.*focus));
    }
    // Light scattered through thin, backlit crest edges. Draw the veil
    // beneath white water, not across the view of the shallows.
    float rim=resolved*smoothstep(.51,.80,ripple.b+.24*shortSea.b);
    float backlight=smoothstep(.49,.94,gleam)*(.41+.59*(1.-cosView));
    sea+=rim*(.22+.78*backlight)*palette(vec3(.036,.23,.25),vec3(.029,.062,.070),
      vec3(.002,.018,.032),vec3(.23,.094,.022));
    sea=mix(sea,vec3(.65,.83,.92),min(.91,froth*.87+spindrift*.14));
    sea+=vec3(.005,.35,.50)*bloom;
    vec3 farwater=palette(vec3(.12,.42,.58),vec3(.056,.092,.114),vec3(.009,.026,.062),vec3(.44,.151,.07));
    farwater+=vec3(.034,.060,.093)*uCloudFire;
    sea=mix(sea,farwater,smoothstep(25.,119.,d)*.94);
    float biolume=uBioGlow/max(uMood.y,.0001)*(uPublicSky?1.:.23);
    vec3 foamNight=mix(vec3(.034,.104,.163),vec3(.067,.083,.105),uPlainNight);
    vec3 shoreFoam=palette(vec3(.78,.89,.87),vec3(.57,.68,.71),
      foamNight+vec3(.002,.41,.58)*biolume*smoothstep(.14,.62,swell.b+.29*length(n2)),vec3(.89,.66,.47));
    sea=mix(sea,shoreFoam,shoreline*.81);
    gl_FragColor=vec4(sea,clamp(a+spec+shoreline*.36,.0,1.));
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
    float slopeRim=smoothstep(.14,.38,length(slope));
    float glints=capillaryWeight*crestLine*(.16+.84*slopeRim)*(.31+.69*pow(max(.0,dot(skyRay,airSun())),4.));
    sea+=glints*vec3(.057,.26,.30)*(1.+.56*uMood.x);
    sea=palette(sea,sea*vec3(.283,.272,.301)+vec3(.012,.018,.028),sea*vec3(.06,.093,.19),sea*vec3(3.8,.74,.37));
    float foam=max(0.,vSeaPosition.y+.52*length(vSeaSlope));
    sea+=uMood.x*vec3(.107,.185,.21)*smoothstep(.13,.81,foam)*(.54+.58*swell.a);
    // Integrate the critical angle over the footprint, so Snell's window
    // still breaks into little facets without crawling single-pixel holes.
    float critical=.032+.044*(1.-resolved)+min(.091,.29*fwidth(k));
    float trans=smoothstep(-critical,critical,k)*(.98-.58*pow(1.-sqrt(max(.0,k)),5.));
    sky+=glints*palette(vec3(.11,.19,.21),vec3(.052,.083,.105),vec3(.013,.048,.076),vec3(.236,.146,.069));
    gl_FragColor=vec4(medium(mix(sea,sky,trans)+spindrift*vec3(.05,.16,.22)+vec3(.003,.18,.27)*bloom,D,d),.985-.21*trans);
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

// One small single-channel map is reused for all flashes. Midpoint
// displacement creates a connected stepped leader with much finer forks.
// Unlike a screen overlay this also reaches the sea's optical paths without
// any extra scene pass, transparent meshes or per-frame geometry uploads.
function makeThunderstorm(T,reef,uniforms){
 const w=384,h=512,cell=new T.Vector4(0,1,1,0),forward=new T.Vector3();
 const pixels=new Uint8Array(w*h),trunk=new Float32Array(h);
 const map=new T.DataTexture(pixels,w,h,T.RedFormat,T.UnsignedByteType);
 map.magFilter=T.LinearFilter;map.minFilter=T.LinearMipmapLinearFilter;
 map.generateMipmaps=true;map.needsUpdate=true;
 uniforms.uCell={value:cell};uniforms.uLightning={value:map};
 let seed=0x9d2cba7d;
 const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
 function channel(x,y,x1,y1,brightness,main){
   const span=y1-y;
   if(span>3){
     const mid=(y+y1)>>1,k=(x+x1)*.5+(random()-.5)*(.48*span+2.);
     const xx=Math.max(11,Math.min(w-12,k));
     channel(x,y,xx,mid,brightness,main);
     channel(xx,mid,x1,y1,brightness,main);
     return;
   }
   for(let row=y;row<y1;row++){
     const centre=x+(x1-x)*((row-y)/span);
     if(main)trunk[row]=centre;
     const ix=Math.floor(centre),gain=brightness*(.88+.12*random());
     for(let i=ix-9;i<=ix+9;i++){
       const r2=(i-centre)**2*(main?1:2),index=i+row*w;
       const glow=202/(1+r2*.84)+46/(1+r2*.13)+7;
       pixels[index]=Math.max(pixels[index],Math.min(255,glow*gain));
     }
   }
 }
 function drawChannel(){
   pixels.fill(0);
   channel(w/2,0,(.33+.34*random())*w,h,1,true);
   for(let i=0;i<15;i++){
     const y=Math.floor(h*(.19+random()*.77));
     const span=Math.floor(Math.min(y-3,(.065+random()*.31)*h));
     const x=trunk[y],side=random()>.5?1:-1;
     const tip=Math.max(12,Math.min(w-13,x+side*span*(.32+.77*random())));
     channel(tip,y-span,x,y,.13+.31*random(),false);
   }
   map.needsUpdate=true;
 }
 // Seeded timing is independent of the player's movement and the number of
 // rendered frames. Pick a bearing only at inception, then pin it in space.
 let x=0,z=0,height=1,energy=0,age=2,due=2.3;
 return function update(dt,camera){
   const active=reef.weather===1;
   age+=dt;
   if(!active)due=2.3;
   else if((due-=dt)<=0){
     camera.getWorldDirection(forward);
     const azimuth=Math.atan2(forward.x,forward.z)+(random()-.5)*.73*Math.min(1,camera.aspect||1);
     const radius=420+860*random(),eye=camera.position;
     x=eye.x+radius*Math.sin(azimuth);z=eye.z+radius*Math.cos(azimuth);
     height=radius*(.38+.23*random());
     energy=.70+.29*random();
     due+=6+7*random();age=0;
     drawChannel();
     reef.onLightning?.({distance:Math.hypot(radius,eye.y),energy});
   }
   if(age>1.16)return 0;
   const eye=camera.position,dx=x-eye.x,dz=z-eye.z,r=Math.max(1,Math.hypot(dx,dz));
   cell.set(dx/r,dz/r,r/height,eye.y/height);
   // A single return stroke with a softer afterglow, not repeated strobes.
   return energy*(.77*Math.exp(-age*7.8)+.23*Math.exp(-age*3.85));
 };
}
export function installOptics(T,scene,reef){
 if(reef.setWeather&&reef.seaLevel)return reef;
 const sky=scene.getObjectByName('Риф · окно Снеллиуса');
 if(!sky?.material?.uniforms)throw new Error('No ocean sky for optics');
 const uniforms=sky.material.uniforms;
 const patches=lightPatches(T);
 const mood=new T.Vector3();
 const solar=new T.Vector3(.8,0,.6),lunar=new T.Vector3(.15,.72,-.71).normalize();
 uniforms.uMood={value:mood};uniforms.uCloudFire={value:0};
 uniforms.uDawn={value:0};uniforms.uBioGlow={value:0};uniforms.uPlainNight={value:0};
 uniforms.uPublicSky={value:false};uniforms.uCycleSun={value:solar};uniforms.uCycleMoon={value:lunar};
 uniforms.uStreak={value:patches.table};
 uniforms.uBraid={value:shafts(T)};
 uniforms.uWaterDepth={value:1.};
 uniforms.uShallows={value:reef.shallows||uniforms.waves.value};
 uniforms.uRipples={value:windRipples(T)};
 uniforms.uShoreOrigin={value:reef.shoreOrigin||new T.Vector2()};
 uniforms.uHasShore={value:!!reef.shallows};
 const seen=new Set();
 scene.traverse(o=>{
  const m=o.material;
  if(!m||seen.has(m))return;
  seen.add(m);
  if(o===sky){m.fragmentShader=dome;m.needsUpdate=true;return;}
  if(!m.fragmentShader?.includes('vec3 medium('))return;
  const start=m.fragmentShader.indexOf('uniform sampler2D shadowAtlas;');
  if(start<0)return;
  m.uniforms.uMood=uniforms.uMood;m.uniforms.uCloudFire=uniforms.uCloudFire;m.uniforms.uVision=uniforms.uVision;
  m.uniforms.uDawn=uniforms.uDawn;m.uniforms.uBioGlow=uniforms.uBioGlow;m.uniforms.uPlainNight=uniforms.uPlainNight;
  m.uniforms.uPublicSky=uniforms.uPublicSky;m.uniforms.uCycleSun=uniforms.uCycleSun;m.uniforms.uCycleMoon=uniforms.uCycleMoon;
  m.uniforms.uStreak=uniforms.uStreak;m.uniforms.uBraid=uniforms.uBraid;m.uniforms.uWaterDepth=uniforms.uWaterDepth;
  m.fragmentShader=column+m.fragmentShader.slice(start)
    .replace('float direct=(.80+1.87*ripple)*facing;',`
    float direct=(.75+2.33*ripple)*facing;
    float beam=texture2D(uBraid,(P.xz-P.y*toSun.xz/toSun.y)/26.+vec2(.0038,-.0021)*uTime).r;
    float waterDepth=max(0.,-P.y);
    float diffuseSky=exp(-waterDepth*.035);
    float waterline=smoothstep(-.55,.18,P.y);
    direct=mix(direct*(.77+.88*beam)*max(.21,1.-.49*uMood.x-.65*uMood.y)*diffuseSky,
      .91*max(.16,facing),waterline);`)
    .replace('color*=exp(-depth*vec3(.047,.026,.017));',`
      color*=mix(vec3(.045,.085,.17),vec3(1.),exp(-depth*vec3(.054,.036,.025)*(1.-.26*uVision))); `)
    .replace('gl_FragColor=vec4(medium(color,ray,d),1.);',`
      float deepColor=1.-exp(-max(0.,-P.y-8.)*.028);
      // The blue-green band is the last natural illumination to reach
      // rock at depth. Preserve readable nearby topography, not neon sand.
      color*=mix(reefTint(),reefTint()*vec3(.205,.43,.66),deepColor);
      if(uBioGlow>.0001 && K.x>1.4 && K.x<2.6){
        vec2 coralUV=(P.xz+.37*P.y)*.47;
        float coralNoise=texture2D(strata,coralUV).r;
        float glowing=smoothstep(uPublicSky?.50:.67,uPublicSky?.865:.93,coralNoise)*(.42+.58*max(0.,n.y));
        float glimmer=uPublicSky?.86+.14*sin(.67*uTime+.64*P.x+.81*P.z):.79+.08*sin(.38*uTime+.64*P.x+.81*P.z);
        vec3 phosphor=mix(vec3(.029,.47,.54),vec3(.24,.15,.40),smoothstep(.07,.57,C.r-C.b));
        color+=phosphor*glowing*glimmer*uBioGlow*(uPublicSky?1.:.25)*exp(-max(0.,-P.y-11.)*.048);
      }
      gl_FragColor=vec4(medium(color,ray,d,transmission),1.);`);
  m.needsUpdate=true;
 });
 const hi=sheetGrid(T,138),lo=sheetGrid(T,86);
 const sheet=new T.Mesh(hi,new T.ShaderMaterial({uniforms,transparent:true,side:T.DoubleSide,depthWrite:true,
  vertexShader:sheetVertex,fragmentShader:sheetFragment}));
 sheet.frustumCulled=false;sheet.renderOrder=3;sheet.name='Солнечная зыбь';
 sheet.material.forceSinglePass=true;
 scene.add(sheet);
 const tick=reef.update;
 const dust=scene.getObjectByName('Риф · живой планктон');
 if(dust?.material?.fragmentShader?.includes('gl_FragColor=vec4(.64,1.,1.,a*lit);')){
   // Suspended sand/bubbles still exist at night, but their old additive
   // daylight sprite should not read as another light source.
   const shader=dust.material;
   shader.uniforms.uPlainNight=uniforms.uPlainNight;shader.uniforms.uBioGlow=uniforms.uBioGlow;
   shader.uniforms.uPublicSky=uniforms.uPublicSky;
   shader.fragmentShader='uniform float uPlainNight,uBioGlow;uniform bool uPublicSky;'+shader.fragmentShader
     .replace('gl_FragColor=vec4(.64,1.,1.,a*lit);',`
       vec3 tint=mix(vec3(.64,1.,1.),vec3(.56,.63,.70),uPlainNight);
       float ambient=(1.-.83*uPlainNight)*(uPublicSky?1.:1.-.49*uBioGlow);
       gl_FragColor=vec4(tint,a*lit*ambient);`);
   shader.needsUpdate=true;
 }
 const fog=scene.fog;
 const defaultSun=uniforms.toSun.value.clone();
 const lowSun=new T.Vector3(-.342,.671,.658).normalize();
 const coldMoon=new T.Vector3(-.303,.78,.548).normalize();
 const sunTarget=solar.clone(),moonWater=lunar.clone();
 moonWater.x*=.75;moonWater.z*=.75;
 moonWater.y=Math.sqrt(1.-moonWater.x*moonWater.x-moonWater.z*moonWater.z);
 const domeLight=scene.children.find(l=>l.isHemisphereLight);
 const beams=scene.children.filter(l=>l.isDirectionalLight);
 const gust=makeRainAndGlow(T,scene,uniforms);
 const wake=makePlanktonWake(T,scene,uniforms);
 reef.setPlanktonSwimmers=wake.set;
 const thunderstorm=makeThunderstorm(T,reef,uniforms);
 const original=scene.children.filter(l=>l.isLight).map(light=>({light,energy:light.intensity,rgb:light.color.clone()}));
 const normalFog=fog?.color.clone();
 const desired=new T.Vector3(),publicSky=new T.Vector3();
 let evolvingSky=false,dawnTarget=0;
 const bioAmount=()=>evolvingSky?publicSky.y:+(reef.weather===2);
 const plainAmount=()=>evolvingSky?0:+(reef.weather===4);
 reef.weather=0;reef.storm=0;reef.cloudGlow=0;
 reef.setWeather=function(id){
   if(!Number.isInteger(id)||id<0||id>4)return false;
   reef.weather=id;
   desired.set(+(id===1),+(id===2||id===4),+(id===3));return true;
 };
 // A separate channel from manually selected presets. Clearing it must not
 // leave a public-ocean tint in the single-player title or private rooms.
 reef.setEvolutionSky=function(light,instant=false){
   evolvingSky=uniforms.uPublicSky.value=!!light;
   dawnTarget=light?.dawn??0;
   if(light){
     publicSky.set(0,light.night,light.twilight);
     sunTarget.set(light.sunX,light.sunY,light.sunZ);
   }
   if(instant){
     mood.copy(evolvingSky?publicSky:desired);uniforms.uDawn.value=dawnTarget;
     uniforms.uBioGlow.value=bioAmount();uniforms.uPlainNight.value=plainAmount();
     solar.copy(sunTarget);
   }
 };
 reef.surface=reef.seaLevel=(x,z,t=0)=>seaLevel(x,z,t,mood.x,mood.y);
 reef.update=function(dt,t,camera){
  tick.call(this,dt,t,camera);
  if(!camera)return;
  // Continuous rates keep frame-to-frame transitions smooth across all tiers.
  const factor=1.-Math.exp(-Math.max(0.,dt)*(evolvingSky?3.3:1.63));
  const aim=evolvingSky?publicSky:desired;
  mood.lerp(aim,factor);
  if(mood.distanceToSquared(aim)<1e-7)mood.copy(aim);
  const dawn=uniforms.uDawn.value+=(dawnTarget-uniforms.uDawn.value)*factor;
  const storm=mood.x,dusk=mood.z,night=mood.y;
  const glowTarget=bioAmount(),plainTarget=plainAmount();
  const glow=uniforms.uBioGlow.value=evolvingSky?night:
    Math.max(0,Math.min(night,uniforms.uBioGlow.value+(glowTarget-uniforms.uBioGlow.value)*factor));
  const plain=uniforms.uPlainNight.value=evolvingSky?0:
    uniforms.uPlainNight.value+(plainTarget-uniforms.uPlainNight.value)*factor;
  const e=camera.position,depth=reef.surface(e.x,e.z,t)-e.y;
  reef.storm=storm;
  const fire=storm*thunderstorm(Math.max(0.,dt),camera)*Math.exp(-.036*Math.max(0,depth));
  reef.cloudGlow=uniforms.uCloudFire.value=fire;
  const s=uniforms.toSun.value;
  if(evolvingSky){
    solar.lerp(sunTarget,factor).normalize();
    // Snell's law: a low sun remains about 42° from vertical underwater,
    // and moves the caustics in the same direction as its surface reflection.
    const x=.75*solar.x,z=.75*solar.z;
    s.set(x,Math.sqrt(Math.max(.001,1.-x*x-z*z)),z).lerp(moonWater,night).normalize();
  }else{
    s.copy(defaultSun).multiplyScalar(1.-dusk-night).addScaledVector(lowSun,dusk)
      .addScaledVector(coldMoon,night*(1.-plain)).addScaledVector(moonWater,night*plain).normalize();
  }
  for(const {light,energy,rgb} of original){
    const fill=light===domeLight||light===beams[1];
    const daylight=Math.exp(-Math.max(0,depth-7)*(fill?.023:.040));
    const spectral=1-daylight;
    light.intensity=energy*(1.-(fill?.34:.69)*storm-(fill?.58:.79)*night-.10*dusk+.17*fire)*(fill?.37+.63*daylight:.09+.91*daylight);
    const rose=evolvingSky?.21*dawn:0;
    light.color.setRGB(rgb.r*(1.-.22*storm-.32*night+(.29-.05*dawn)*dusk)*(1-.61*spectral),rgb.g*(1.-.079*night-(.18-.10*dawn)*dusk)*(1-.25*spectral),rgb.b*(1.+.14*storm+.28*night-(.40-.21*dawn-rose)*dusk));
  }
  if(beams[0])beams[0].position.copy(s).multiplyScalar(16);
  if(fog){
    const deep=1.-Math.exp(-Math.max(0,depth-12)*.033);
    const rose=evolvingSky?.43*dawn:0;
    fog.color.setRGB(normalFog.r*(1.-night*.4+(4.81-1.18*dawn)*dusk)*(1-.74*deep),normalFog.g*(1.-night*.79-storm*.52-(.30-.19*dawn)*dusk)*(1-.86*deep),normalFog.b*(1.-night*.52-storm*.42-(.69-.34*dawn-rose)*dusk)*(1-.63*deep));
  }
  gust.update(storm,glow,depth,uniforms.uLow.value,evolvingSky);
  wake.update(dt,glow,depth,uniforms.uLow.value,e,evolvingSky);
  if(storm<.998)patches.update(e.x-e.y*s.x/s.y,e.z-e.y*s.z/s.y,t);
  uniforms.uWaterDepth.value=depth;
  if(reef.shallows){uniforms.uHasShore.value=true;uniforms.uShallows.value=reef.shallows;if(reef.shoreOrigin)uniforms.uShoreOrigin.value=reef.shoreOrigin;}
  sheet.geometry=uniforms.uLow.value?lo:hi;
  if(fog){
    const immersed=Math.min(1,Math.max(0,depth+.1)*2.25);
    fog.density=(.004+.006*storm+(.046+.010*storm)*immersed)*(1-.60*uniforms.uVision.value*immersed);
  }
  if(dust)dust.visible=depth>-.09;
 };
 return reef;
}

// World-space precipitation and drifting dinoflagellate clusters. The local
// 20 m volumes wrap their particles only where opacity is already zero.
function makeRainAndGlow(T,scene,uniforms){
 let state=0x265ca683;
 const rand=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296);
 const rainCount=2240,glowCount=3240;
 const drop=[],salt=[];
 for(let j=0;j<rainCount;j++){
  // Keep fract(phase) bit-identical at both ends in float32. A tiny speed
  // mismatch otherwise accumulates into stretched lines in long sessions.
  const x=rand(),z=rand(),phase=Math.fround(2+rand())-2;
  drop.push(x,phase,z,x,phase+2,z);
 }
 state=0x5c8b63c1; // preserve the original night sky/plankton distribution
 for(let j=0;j<glowCount;j++)salt.push(rand(),rand(),rand());
 const lineGeometry=new T.BufferGeometry(),dotGeometry=new T.BufferGeometry();
 lineGeometry.setAttribute('position',new T.Float32BufferAttribute(drop,3));
 dotGeometry.setAttribute('position',new T.Float32BufferAttribute(salt,3));
 const rain=new T.LineSegments(lineGeometry,new T.ShaderMaterial({
  uniforms,transparent:true,depthTest:true,depthWrite:false,
  vertexShader:`
   uniform float uTime,uWaterDepth;
   ${swellField}
   varying float alpha;
   void main(){
    float tail=step(1.,position.y);
    float seed=fract(position.y),wind=.217+.071*sin(uTime*.4+seed);
    float across=fract(seed*117.19+position.z*731.64);
    float base=fract(seed-uTime*(1.81+.76*across))*9.9,height=base+.36*tail;
    vec2 lean=vec2(wind,.082);
    // Wrap both ends at once, outside the fade radius. A tighter volume
    // keeps the same local density while shedding distant, invisible drops.
    vec2 center=mod(position.xz*22.8-cameraPosition.xz+11.4+vec2(.43,-.16)*uTime-lean*base,22.8)-11.4;
    vec2 pos=center-lean*(height-base)+cameraPosition.xz;
    vec4 point=viewMatrix*vec4(pos.x,height-1.,pos.y,1.);
    gl_Position=projectionMatrix*point;
    float d=length(point.xyz);
    float opacity=smoothstep(.46,1.9,d)*(1.-smoothstep(5.5,11.25,d));
    // No wave can reach this high. Evaluate the full moving surface only
    // for drops in the splash zone, not every visible and off-screen drop.
    if(height<2.56 && opacity>.0)opacity*=smoothstep(-.12,.20,height-1.-chop(pos,uTime).x);
    alpha=(.20+.23*across)*opacity*uMood.x*(1.-tail*.76);
   }`,
  fragmentShader:`varying float alpha;void main(){gl_FragColor=vec4(.84,.922,1.,alpha);}`
 }));
 rain.name='Ливень • косой дождь';rain.frustumCulled=false;rain.renderOrder=4;
 const plankton=new T.Points(dotGeometry,new T.ShaderMaterial({
  uniforms,transparent:true,blending:T.AdditiveBlending,depthWrite:false,
  vertexShader:`
   uniform float uTime,uBioGlow;uniform bool uPublicSky;
   varying float alpha,tone;
   void main(){
    float seed=position.x*262.3+position.y*16.71;
    vec3 origin=position*24.,p=origin;
    p.x+=.54*sin(seed+.28*uTime)+uTime*.071;
    p.y+=.41*cos(seed*2.71+.44*uTime)+uTime*.048;
    p.z+=.27*sin(seed*.76+.69*uTime);
    p=mod(p-cameraPosition+12.,24.)-12.+cameraPosition;
    vec4 eye=viewMatrix*vec4(p,1.);
    float d=length(eye.xyz),pulse=.5+.5*sin(seed+uTime*(.6+1.15*position.z));
    float cluster=smoothstep(-1.25,.41,cos(p.z*1.22+sin(p.y))+.61*cos(p.x*1.91+p.y*.9));
    float flash=pulse*pulse*pulse*pulse;
    float signal=uPublicSky?.026+.57*flash*flash:.009+.285*pow(smoothstep(.39,.98,flash),2.);
    alpha=uBioGlow*signal*(.11+.89*cluster)*smoothstep(.2,1.5,d)*(1.-smoothstep(6.,11.,d))*(1.-smoothstep(-.65,-.05,p.y));
    tone=fract(37.217*seed);
    gl_Position=projectionMatrix*eye;
    float grain=(uPublicSky?18.+49.*flash:5.1+13.*flash)*(.63+.57*tone)/max(1.,-eye.z);
    gl_PointSize=clamp(grain,uPublicSky?2.:1.1,uPublicSky?33.:9.5);
   }`,
  fragmentShader:`uniform bool uPublicSky;varying float alpha,tone;
   void main(){
    vec2 st=gl_PointCoord*2.-1.;float d2=dot(st,st);
    float core=1.-smoothstep(.0001,.035,d2);
    float glow=max(0.,exp(-3.7*d2)-.025);
    vec3 col=mix(vec3(.048,1.18,1.24),vec3(.24,.38,1.),smoothstep(.58,.93,tone));
    if(!uPublicSky)col=mix(vec3(.072,.49,.50),vec3(.127,.35,.56),smoothstep(.58,.93,tone));
    gl_FragColor=vec4(col+core*(uPublicSky?vec3(.41,.24,.11):vec3(.145,.19,.17)),alpha*((uPublicSky?.47:.27)*glow+core));
   }`
 }));
 plankton.name='Ночное сияние • планктон';plankton.frustumCulled=false;plankton.renderOrder=4;
 rain.visible=false;plankton.visible=false;scene.add(rain,plankton);
 return {update(storm,glow,depth,low,sharedSky){
   rain.visible=storm>.004&&depth<.13;
   plankton.visible=glow>.004&&depth>-.02;
   if(rain.visible)lineGeometry.setDrawRange(0,low?1920:rainCount*2);
   if(plankton.visible)dotGeometry.setDrawRange(0,sharedSky?(low?1290:glowCount):(low?720:1780));
 }};
}

// The fish stir a trail of tiny light pulses; the water, not the fish or
// camera, owns each one after activation. A single ring serves both players.
// Its clock is local so a lobby clock correction cannot replay old pulses.
function makePlanktonWake(T,scene,uniforms){
 const capacity=384,geo=new T.BufferGeometry();
 const xyz=new T.BufferAttribute(new Float32Array(capacity*3),3).setUsage(T.DynamicDrawUsage);
 const pulse=new T.BufferAttribute(new Float32Array(capacity*4),4).setUsage(T.DynamicDrawUsage);
 geo.setAttribute('position',xyz);geo.setAttribute('pulse',pulse);geo.setDrawRange(0,0);
 const clock={value:0},resolution={value:640},dims=new T.Vector2();
 const points=new T.Points(geo,new T.ShaderMaterial({
   transparent:true,depthTest:true,depthWrite:false,blending:T.AdditiveBlending,
   uniforms:{uBioGlow:uniforms.uBioGlow,uPublicSky:uniforms.uPublicSky,elapsed:clock,screenHeight:resolution},
   vertexShader:`
     uniform float elapsed,screenHeight,uBioGlow;
     uniform bool uPublicSky;
     attribute vec4 pulse;
     varying float power,tone,haze;
     void main(){
       float age=elapsed-pulse.x;
       tone=pulse.z;
       haze=step(.82,tone);
       float phase=age/((uPublicSky?.42:.30)+(uPublicSky?.50:.32)*fract(tone*17.8));
       if(phase>=1. || phase<=0.){
         power=0.;gl_Position=vec4(-2.,0.,0.,1.);gl_PointSize=1.;return;
       }
       // Sheared water spreads and loses momentum; most cells flash once
       // with a fast attack, then decay into the passing wake.
       float arc=6.283185*tone,spread=pulse.y*phase*(1.-.52*phase);
       vec3 p=position+spread*vec3(cos(arc),.44*sin(3.*arc),sin(arc));
       p.xz+=age*vec2(.058,-.019);
       vec4 eye=viewMatrix*vec4(p,1.);
       float d=length(eye.xyz);
       float fade=smoothstep(.04,.16+pulse.y*.9,d)*(1.-smoothstep(12.,36.,d));
       float flash=smoothstep(0.,.084,phase)*(1.-smoothstep(.14,1.,phase))*exp(-1.82*phase);
       power=uBioGlow*pulse.w*flash*fade*(1.-smoothstep(-.09,.005,p.y))*(uPublicSky?1.:.66);
       gl_Position=projectionMatrix*eye;
       float width=pulse.y*mix(.82,2.36,haze)*(.78+.51*phase);
       gl_PointSize=clamp(.5*screenHeight*projectionMatrix[1][1]*width/max(.08,-eye.z),uPublicSky?3.:1.2,uPublicSky?64.:17.);
     }`,
   fragmentShader:`
     uniform bool uPublicSky;
     varying float power,tone,haze;
     void main(){
       vec2 uv=2.*gl_PointCoord-1.;
       float r2=dot(uv,uv);
       float soft=max(.0,exp(-4.8*r2)-.0083);
       float dotLight=(1.-smoothstep(.0001,.028,r2))*(1.-haze);
       vec3 cyan=mix(vec3(.028,.60,1.),vec3(.040,.97,.82),fract(tone*7.));
       if(!uPublicSky)cyan=mix(vec3(.070,.49,.61),vec3(.061,.63,.56),fract(tone*7.));
       gl_FragColor=vec4(cyan+(uPublicSky?vec3(.405,.173,.084):vec3(.10,.20,.18))*dotLight,
         power*(dotLight+mix(.31,.175,haze)*soft*(uPublicSky?1.:.58)));
     }`
 }));
 points.name='Ночное сияние • след';points.frustumCulled=false;points.visible=false;
 points.onBeforeRender=renderer=>{resolution.value=renderer.getDrawingBufferSize(dims).y;};
 scene.add(points);
 let head=0,count=0,until=0,seed=0x44a0d9f;
 const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
 const stream=()=>({pose:null,prev:new T.Vector3(),ready:false,carry:0});
 const players=[stream(),stream()];
 function advect(s,dt,eye,low,sharedSky){
   const pose=s.pose;s.pose=null;
   const p=pose?.position;
   if(!p||p.y>.05||p.distanceToSquared(eye)>42*42){
     s.ready=false;s.carry=0;return;
   }
   const old=s.prev,step=p.distanceTo(old);
   // No bright straight lines after a teleport, respawn or packet catch-up.
   if(!s.ready||step>dt*60+.28){
     old.copy(p);s.ready=true;s.carry=0;return;
   }
   const v=Math.min(step/dt,pose.speed);
   if(!(v>.23)){old.copy(p);return;}
   const len=Math.min(30,Math.max(.12,pose.length));
   const speed=Math.min(1,(v-.23)/(4.2+.58*len));
   const rate=(sharedSky?(low?83:174):(low?48:97))*Math.sqrt(speed);
   const n=Math.floor(s.carry+=dt*rate);s.carry-=n;
   const sn=Math.sin(pose.yaw),cs=Math.cos(pose.yaw),up=Math.sin(pose.pitch),flat=Math.cos(pose.pitch);
   const width=Math.min(.78,.018+.091*Math.sqrt(len)+.014*len)*(sharedSky?1:.69);
   for(let i=0;i<n;i++){
     const f=(i+rand())/n,birth=clock.value-dt*(1-f);
     const flank=rand()<.32;
     const back=(flank?rand()*.38-.16:.36+rand()*.21)*len;
     const swing=.080*Math.sin(11.8*birth+back*.53);
     const lateral=len*(flank?(rand()<.5?-1:1)*(.093+.126*rand()):swing+.25*(rand()-.5));
     const down=(rand()-.5)*len*(flank?.132:.22);
     const x=old.x+(p.x-old.x)*f-sn*(back*flat-down*up)+cs*lateral;
     const y=old.y+(p.y-old.y)*f-up*back-flat*down;
     const z=old.z+(p.z-old.z)*f-cs*(back*flat-down*up)-sn*lateral;
     if(y>-.018)continue;
     xyz.setXYZ(head,x,y,z);
     pulse.setXYZW(head,birth,width*(.71+rand()*.66),rand(),(.35+.79*rand())*(.46+.54*speed));
     head=(head+1)%capacity;
     count=Math.min(count+1,capacity);
     until=clock.value+(sharedSky?.93:.63);
   }
   old.copy(p);
 }
 return {
   set(local,remote){players[0].pose=local;players[1].pose=remote;},
   update(dt,glow,depth,low,eye,sharedSky){
     if(glow<.005||!(dt>0)){
       if(count){geo.setDrawRange(0,0);head=count=until=0;clock.value=0;}
       for(const s of players){s.pose=null;s.ready=false;s.carry=0;}
       points.visible=false;return;
     }
     clock.value+=dt;
     const start=head;
     for(const s of players)advect(s,dt,eye,low,sharedSky);
     if(head!==start){
       xyz.needsUpdate=pulse.needsUpdate=true;
       geo.setDrawRange(0,count);
     }
     points.visible=clock.value<until;
     // Above water, draw before the refracting sheet so it filters the
     // light. Below, the surface depth clips emissions behind the waves.
     points.renderOrder=depth<0?2:4;
   }
 };
}
