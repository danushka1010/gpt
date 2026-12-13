import {retainWildAsset,coatMealPlane} from "./wildlife-kit.mjs?v=36";
import {dermisGLSL} from "./skin.mjs?v=25";
// Белая акула · Carcharodon carcharias. Local +Z is the nose.
// One resident hunter is streamed at a time. Its jaws, eyes, dentition,
// gill flaps and foils share the same material, spine and draw call.
const {sin,cos,atan2,hypot,abs,sqrt,exp,PI,min,max}=Math;
const clamp=(x,a=0,b=1)=>min(b,max(a,x)),mix=(a,b,t)=>a+(b-a)*t;
function smooth(a,b,x){const t=clamp((x-a)/(b-a));return t*t*(3-2*t)}
const phase=x=>atan2(sin(x),cos(x));
const tint=(a,b,k)=>[mix(a[0],b[0],k),mix(a[1],b[1],k),mix(a[2],b[2],k)];
const white=[1,1,1];
// Monotone Hermite loft. Cross-sections are measured perpendicular to the
// centreline, and the keel narrows into the crescent-shaped tail.
function loft(keys){
  const n=keys.length, slope=(i,k)=>(keys[i+1][k]-keys[i][k])/(keys[i+1][0]-keys[i][0]);
  const deltas=keys.map((row,i)=>row.map((_,k)=>{
    if(i===0)return slope(0,k);
    if(i===n-1)return slope(i-1,k);
    const a=slope(i-1,k),b=slope(i,k);
    return a*b<=0?0:2*a*b/(a+b);
  }));
  return x=>{
    let i=0;while(i<n-2&&x>keys[i+1][0])i++;
    const a=keys[i],b=keys[i+1],dx=b[0]-a[0],t=clamp((x-a[0])/dx),r=1-t;
    return a.slice(1).map((v,j)=>mix(v,b[j+1],t*t*(3-2*t))+dx*t*r*(r*deltas[i][j+1]-t*deltas[i+1][j+1]));
  };
}
function anatomy(T,mako=false,small=false){
  const position=[],color=[],rig=[],index=[],vert=(x,y,z,col,part=0,jaw=0,cross=0)=>{
    position.push(x,y,z);color.push(...col);rig.push(part,jaw,cross);return position.length/3-1;
  };
  function quad(a,b,c,d){index.push(a,c,b,b,c,d)}
  function grid(nx,ny,point,loop=false){
    const stride=nx+(loop?0:1),start=position.length/3;
    for(let row=0;row<=ny;row++){
      for(let i=0;i<stride;i++)point(i/nx,row/ny,i,row);
      if(!row)continue;
      for(let i=0;i<nx;i++){
        const a=start+(row-1)*stride+i,b=start+(row-1)*stride+(i+1)%stride;
        quad(a,b,a+stride,b+stride);
      }
    }
  }
  // A sequence of elliptical sections from the tail base to the rostrum.
  const shape=loft([
    [-2.72,.018,.04,.03],[-2.55,.081,.11,.034],[-2.34,.115,.118,.018],
    [-2.10,.15,.145,.015],[-1.72,.20,.225,.024],[-1.32,.275,.332,.02],
    [-.93,.357,.445,.008],[-.42,.48,.566,-.012],[.01,.537,.622,-.015],
    [.42,.553,.632,-.008],[.81,.55,.595,.012],[1.1,.537,.538,.029],
    [1.42,.518,.473,.038],[1.65,.493,.423,.036],[1.84,.457,.374,.037],
    [2.06,.398,.307,.042],[2.23,.328,.245,.049],[2.39,.237,.16,.052],
    [2.53,.133,.079,.058],[2.588,.058,.033,.066],[2.605,.001,.001,.068]
  ]);
  const line=z=>-.18-.397*smooth(1.375,1.943,z)-.176*smooth(1.95,2.315,z)-.247*smooth(2.31,2.42,z);
  function section(z,y,extra=0){
    const [a,b,c]=shape(z);
    return a*sqrt(max(0,1-((y-c)/b)**2))+extra;
  }
  function rim(z){
    const [a,b,c]=shape(z),d=line(z);
    return [a*sqrt(max(0,1-d*d)),c+b*d];
  }
  // Keep the upper and lower mouth surfaces separate, with their lateral
  // edges anchored to the same moving arch as the lips and tooth sockets.
  const stations=[],bodyRows=small?28:46,lipRows=small?23:36,tipRows=small?5:7,join=bodyRows+lipRows;
  for(let j=0;j<=bodyRows;j++)stations.push(mix(-2.72,1.39,j/bodyRows));
  for(let j=1;j<=lipRows;j++)stations.push(mix(1.39,2.42,j/lipRows));
  for(let j=1;j<=tipRows;j++)stations.push(mix(2.42,2.605,j/tipRows));
  const seam=[];
  for(const lower of [false,true]){
    const last=lower?join:stations.length-1,rings=lower?(small?12:17):(small?23:31);
    const start=position.length/3;
    grid(rings,last,(u,v,i,j)=>{
      const z=stations[j],[a,b,c]=shape(z),A=Math.acos(clamp(line(z),-1,1));
      const theta=lower?mix(A,2*PI-A,u):mix(-A,A,u);
      const y=cos(theta),x=sin(theta),h=c+b*y;
      // Keep the lateral line flush below the gill covers.
      const plate=.009*sin(47*z+1.1*y)*smooth(.65,1.08,z)*(1-smooth(1.32,1.5,z))*(1-abs(y));
      vert((a+plate)*x,h,z,white,1,lower?smooth(1.37,1.56,z):0,y);
    });
    for(let j=0;j<=join;j++)seam.push([start+j*(rings+1),start+j*(rings+1)+rings]);
  }
  // Parametric trims: varying the radius at each ring tapers scars and
  // flaps right into the skin. Transport the local frame along the curve.
  function tube(n,k,path,col,radius,jaw=0,part=0){
    const points=Array.from({length:n+1},(_,i)=>new T.Vector3(...path(i/n)));
    let a,b;
    grid(k,n,(u,t,i,j)=>{
      if(!i){
        const dir=points[min(j+1,n)].clone().sub(points[max(0,j-1)]).normalize();
        if(!a)a=abs(dir.x)<.92?new T.Vector3(1,0,0):new T.Vector3(0,1,0);
        b=new T.Vector3().crossVectors(dir,a).normalize();
        a=new T.Vector3().crossVectors(b,dir).normalize();
      }
      const h=radius(t),x=h*sin(2*PI*u),y=h*cos(2*PI*u),p=points[j];
      vert(p.x+a.x*x+b.x*y,p.y+a.y*x+b.y*y,p.z+a.z*x+b.z*y,
        typeof col==='function'?col(t,u):col,part,typeof jaw==='function'?jaw(t):jaw);
    },true);
  }
  function ellipsoid(x,y,z,a,b,c,col,part=0,k=14,n=10,skew=0){
    grid(k,n,(u,t)=>{
      const q=(t-.5)*PI,rx=cos(2*PI*u)*cos(q),rz=sin(2*PI*u)*cos(q);
      vert(x+a*rx+rz*skew,y+b*sin(q),z+c*rz,col,part);
    },true);
  }
  // Dark palate, inner mandible and a pair of thick lips. A separate
  // tapered row of triangular teeth is rooted on each side of both jaws.
  for(const lower of [false,true]){
    const s=lower?1:-1;
    grid(12,32,(u,t)=>{
      const z=mix(1.395,2.419,t),[w,h]=rim(z),v=2*u-1;
      const deep=(1-v*v)*sin(t*PI),[,radius,mid]=shape(z);
      const col=tint([.022,.005,.006],[.275,.097,.084],.18+.54*v*v*t+.19*t*t+.08*cos(t*65)*deep);
      vert(w*v,h+.001*s-s*deep*(lower?min(.094,.65*(h+radius-mid)):.157),z,col,0,lower?smooth(1.37,1.56,z):0);
    });
    for(const side of [-1,1]){
      const edge=t=>{const z=mix(1.38,2.419,t),[w,h]=rim(z);return [side*w,h+.002*s,z]};
      tube(35,8,edge,lower?[.29,.206,.179]:[.081,.055,.05],u=>.002+.016*sin(PI*u)**.58,lower?t=>smooth(1.37,1.56,mix(1.38,2.419,t)):0);
      // Teeth laid by arclength to avoid stretching the front of the mouth.
      const outline=Array.from({length:121},(_,i)=>new T.Vector3(...edge(i/120)));
      const along=[0];for(let i=1;i<outline.length;i++)along.push(along[i-1]+outline[i-1].distanceTo(outline[i]));
      function toothPos(s){
        const d=along[120]*s;
        let i=1;while(i<120&&along[i]<d)i++;
        const v=outline[i-1].clone().lerp(outline[i],(d-along[i-1])/(along[i]-along[i-1]));
        v.x*=lower?.858:.919;v.z-=lower?.059:.031;
        return v;
      }
      for(let j=0;j<13;j++){
        const t=(j+.45)/13,arc=.061+.939*t;
        const r=(.40+.65*smooth(.09,.68,t))*(.94+.07*sin(103*t));
        const w=(lower?.026:.034)*r, len=(lower?.069:.084)*r;
        const a=toothPos(arc),d=toothPos(arc+.012).sub(toothPos(arc-.012)).normalize();
        const f=new T.Vector3(side*abs(d.z),0,abs(d.x));
        grid(6,3,(u,q)=>{
          const tx=w*(1-q)*sin(u*2*PI)-.013*q*(1-t),tz=.012*(1-q)*cos(u*2*PI)-q*.014;
          vert(a.x+d.x*tx+f.x*tz,a.y+d.y*tx+s*(len*q-.007),a.z+d.z*tx+f.z*tz,
            tint([.54,.436,.323],[1,.965,.845],q**.6),5,lower?1:0,s*len*q);
        },true);
      }
    }
  }
  // Foils have an asymmetric chord, a rounded leading edge and a knife
  // edge at the trailing margin. Each section: span, rear, front, depth, offset.
  function fin(keys,axis,side,dark,tip,shade,part=2,steps=20){
    const base=loft(keys);
    grid(14,steps,(u,t)=>{
      const s=mix(keys[0][0],keys[keys.length-1][0],t),[rear,front,w,off]=base(s);
      const a=2*PI*u,q=(cos(a)+1)*.5,z=mix(rear,front,q),d=w*sin(a)*(.31+.73*q);
      const col=tint(dark,tip,.10+.87*smooth(.66,1,t)+.10*(1-q));
      const c=shade?shade(col,q,t,d,s):col;
      if(axis==='y')vert(off+d,s*side,z,c,part,0,t);
      else vert(s*side,off+d,z,c,part,0,t);
    },true);
  }
  const dorsal=[.069,.092,.109],lead=[.031,.048,.062],pelvic=[.163,.193,.215];
  fin([[.42,-.94,.43,.145,.0],[.54,-.907,.33,.137,.0],[.615,-.665,.259,.116,0],[.692,-.601,.157,.103,0],[.815,-.568,.004,.093,0],[1,-.562,-.183,.064,0],[1.164,-.611,-.381,.038,0],[1.286,-.64,-.554,.017,0],[1.31,-.625,-.623,.002,0]],'y',1,dorsal,lead);
  fin([[.176,-1.915,-1.45,.068,.0],[.23,-1.793,-1.499,.061,.0],[.337,-1.746,-1.63,.026,.0],[.396,-1.772,-1.765,.001,0]],'y',1,dorsal,lead,null,2,10);
  fin([[.135,-2.077,-1.562,.046,0],[.213,-1.897,-1.69,.033,0],[.337,-1.897,-1.89,.002,0]],'y',-1,pelvic,dorsal,null,2,10);
  for(const side of [-1,1]){
    fin([[.324,-.32,.84,.126,-.256],[.505,-.35,.763,.128,-.255],[.789,-.417,.49,.121,-.297],
      [1.034,-.568,.215,.092,-.365],[1.331,-.811,-.184,.07,-.453],[1.517,-.942,-.526,.051,-.52],
      [1.672,-1.049,-.891,.025,-.56],[1.711,-1.029,-1.027,.001,-.577]],
    'x',side,[.109,.137,.154],[.024,.031,.037],(col,q,t,d)=>{
      if(d<0)col=tint([.651,.675,.625],lead,smooth(.68,.98,t));
      return tint(col,[.017,.022,.028],(1-smooth(.08,.32,t))*(1-smooth(.38,.85,q))*.72);
    });
    fin([[.13,-1.51,-.787,.068,-.316],[.24,-1.455,-.937,.064,-.316],[.376,-1.413,-1.11,.034,-.363],[.496,-1.484,-1.48,.002,-.422]],
      'x',side,pelvic,dorsal,null,2,11);
    // Caudal keels.
    fin([[.02,-2.74,-1.70,.042,.035],[.125,-2.461,-1.979,.029,.028],[.168,-2.305,-2.275,.002,.029]],'x',side,dorsal,pelvic,null,2,9);
  }
  fin([[-.991,-3.142,-3.14,.002,0],[-.929,-3.135,-3.011,.025,0],[-.73,-3.014,-2.715,.051,0],
    [-.438,-2.874,-2.459,.079,0],[-.124,-2.772,-2.288,.101,0],[.015,-2.762,-2.224,.111,0],
    [.235,-2.782,-2.423,.098,0],[.48,-2.908,-2.561,.084,0],[.734,-3.083,-2.779,.073,0],
    [.971,-3.267,-3.005,.04,0],[1.017,-3.256,-3.051,.038,0],[1.055,-3.305,-3.085,.034,0],
    [1.219,-3.416,-3.337,.02,0],[1.238,-3.401,-3.399,.001,0]],
    'y',1,dorsal,lead,(col,q,t)=>tint(col,pelvic,.23*(1-q)+.21*(1-t)),2,38);
  // Eye folds, inky corneas and nostrils just behind the snout.
  for(const side of [-1,1]){
    const h=.106,z=1.896,x=side*section(z,h,.003);
    ellipsoid(x,h,z,.021,.056,.076,[.076,.106,.122],0,18,12,-side*.023);
    ellipsoid(x+side*.011,h,z,.029,.048,.055,[.005,.008,.012],4,18,12,-side*.016);
    ellipsoid(x+side*.031,h+.019,z+.004,.006,.005,.010,[.361,.522,.563],3,10,8);
    const nY=.004,nZ=2.331,nX=section(nZ,nY,.002);
    ellipsoid(nX*side,nY,nZ,.011,.012,.043,[.018,.029,.033],0,14,7,-side*.031);
    // Five distinct, fan-shaped gill slits and a glancing highlight on
    // each moving outer flap. Slits are set against the actual cross-section.
    for(let j=0;j<5;j++){
      function gill(t,dz=0,offset=.003){
        const y=mix(-.234+.007*j,.285-.013*j,t);
        const z=1.287-.107*j-.032*sin(t*PI)+.04*t+.022*j*(t-.5)+dz;
        return [side*section(z,y,offset),y,z];
      }
      tube(16,7,t=>gill(t),[.033,.044,.048],t=>.001+(.0135-.00064*j)*sin(t*PI)**.67);
      tube(16,7,t=>gill(t,.015,.004),[.171,.203,.216],t=>.001+.007*sin(t*PI)**.64);
    }
    // Faint scratches in the hide, not stickers against the silhouette.
    for(let j=0;j<4;j++){
      const seed=side<0?-1.06:.17;
      tube(13,4,t=>{
        const z=seed-.054*j+t*(.32-.035*j);
        const y=.126+.023*j+(.121-.012*j)*t+.023*sin(6*t+j*.3);
        return [side*section(z,y,.0014),y,z];
      },[.272,.341,.348],t=>.0002+.0067*sin(t*PI));
    }
  }
  if(mako)for(let i=0;i<position.length;i+=3){
    // Narrow tapered rostrum, swept-back short pectorals and a stronger
    // crescent keel. Teeth and lips receive the same profile transform.
    const z=position[i+2], tip=smooth(1.52,2.61,z);
    position[i]*=1-.38*tip;
    position[i+1]*=1-.15*tip;
    if(rig[i]===2&&abs(position[i])>.57){
      const wing=smooth(.57,1.61,abs(position[i]));
      position[i]*=1-.19*wing;
      position[i+2]-=.10*wing;
    }
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(position,3));
  g.setAttribute('color',new T.Float32BufferAttribute(color,3));
  g.setAttribute('apexRig',new T.Float32BufferAttribute(rig,3));
  g.setIndex(index);g.computeVertexNormals();
  const N=g.attributes.normal;
  // Rejoin normal fans at the split section, except around the open mouth.
  for(let j=0;j<=bodyRows;j++)for(let i=0;i<2;i++){
    const a=seam[j][i],b=seam[j+join+1][1-i];
    const n=new T.Vector3().fromBufferAttribute(N,a).add(new T.Vector3().fromBufferAttribute(N,b)).normalize();
    N.setXYZ(a,n.x,n.y,n.z);N.setXYZ(b,n.x,n.y,n.z);
  }
  g.boundingSphere=new T.Sphere(new T.Vector3(),3.91);
  return g;
}

function whiteShark(T,mako=false,small=false){
  const root=new T.Group();root.name=mako?'Акула-мако':'Большая белая акула';root.rotation.order='YXZ';
  root.userData.life=0;root.userData.dead=false;root.userData.biteHull=true;root.visible=mako;
  const spine=Array.from({length:25},()=>new T.Vector4());
  const pose=new T.Vector4();
  const {geometry,noise:flecks,release}=retainWildAsset(T,mako?(small?"wild-mako":"hero-mako"):"white-shark",()=>{
    const texels=new Uint8Array(128*128*4);
    let seed=1985023;
    for(let i=0;i<texels.length;i++)texels[i]=(seed=(Math.imul(seed,1664525)+1013904223)>>>0)>>>24;
    const flecks=new T.DataTexture(texels,128,128,T.RGBAFormat);
    flecks.generateMipmaps=true;flecks.magFilter=T.LinearFilter;flecks.minFilter=T.LinearMipmapLinearFilter;
    flecks.wrapS=flecks.wrapT=T.RepeatWrapping;flecks.needsUpdate=true;
    return {geometry:anatomy(T,mako,small),noise:flecks};
  });
  const material=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.54,metalness:.025});
  material.name='Акула • плакоидная чешуя';
  material.customProgramCacheKey=()=>mako?'pelagic-mako-v25':'pelagic-white-v25';
  material.onBeforeCompile=s=>{
    Object.assign(s.uniforms,{uApexBones:{value:spine},uApexPose:{value:pose},uApexNoise:{value:flecks}});
    const common=`
      uniform vec4 uApexPose;
      varying vec3 apexPart;
      varying vec3 apexLocal;
      varying vec3 apexWorld;
    `;
    s.vertexShader=common+`
      attribute vec3 apexRig;
      uniform vec4 uApexBones[25];
    `+s.vertexShader.replace('#include <beginnormal_vertex>',`
      #include <beginnormal_vertex>
      float joint=clamp((position.z+3.5)*4.,.0,23.999);
      int idx=int(joint);
      vec4 pose=mix(uApexBones[idx],uApexBones[idx+1],fract(joint));
      float a=pose.w;
      float h=apexRig.y*uApexPose.x*.648;
      mat3 hinge=mat3(1.,0.,0.,0.,cos(h),sin(h),0.,-sin(h),cos(h));
      mat3 sweep=mat3(cos(a),.0,-sin(a),.0,1.,.0,sin(a),.0,cos(a));
      objectNormal=sweep*hinge*objectNormal;
    `).replace('#include <begin_vertex>',`
      #include <begin_vertex>
      apexLocal=position;
      apexPart=apexRig;
      // Teeth sit behind the lip at rest. Keep covered parts from
      // passing through the opposite gum as the mandible closes.
      if(abs(apexPart.x-5.)<.25)transformed.y-=apexRig.z*(1.-smoothstep(.07,.29,uApexPose.x));
      vec3 anchor=vec3(.0,-.05,1.396);
      transformed=hinge*(transformed-anchor)+anchor;
      transformed=pose.xyz+sweep*vec3(transformed.xy,transformed.z-position.z)+vec3(.0,.0,position.z);
      float wing=pow(max(0.,abs(position.x)-.48),1.62);
      transformed.y+=wing*(.035*sin(1.34*uApexPose.y)+.067*sign(position.x)*uApexPose.z);
      apexWorld=(modelMatrix*vec4(transformed,1.)).xyz;
    `);
    s.fragmentShader=common+`
      #define MAKO ${mako?'1':'0'}
      uniform sampler2D uApexNoise;
    `+`
${dermisGLSL}
`+s.fragmentShader.replace('#include <map_fragment>',`
      #include <map_fragment>
      float part=apexPart.x;
      float eye=1.-step(.25,abs(part-4.));
      float body=1.-step(.25,abs(part-1.));
      float fin=1.-step(.25,abs(part-2.));
      vec2 projected=apexLocal.zy+apexLocal.x*vec2(.041,.19);
      // Continue the hide across the paired fins, following their span
      // instead of squashing the whole texture into the foil thickness.
      float span=fin*smoothstep(.24,.73,abs(apexLocal.x));
      projected.y+=span*.89*abs(apexLocal.x);
      // Irregular countershading, shoulder patches and lateral stippling.
      vec4 mottling=texture2D(uApexNoise,projected*vec2(.045,.102));
      vec4 hide=texture2D(uApexNoise,projected*vec2(.21,.35));
      vec4 skin=texture2D(uApexNoise,(projected+hide.rg*.00072)*vec2(2.1,3.1));
      vec3 sharkHide=dermalLamina(projected*vec2(133.,108.)+.20*hide.rg,1.55);
      float wetSheen=.082*(body+fin);
      float reliefMask=0.;
      if(body>.5) {
        float side=apexPart.z;
        float sideNoise=sin(15.6*apexLocal.z+3.*side)*.044+.169*(mottling.r-.5)+.073*(hide.b-.5);
        float tide=side+.255+sideNoise+.12*smoothstep(1.28,2.51,apexLocal.z);
        float light=1.-smoothstep(-.036,.036,tide);
        float flank=1.-smoothstep(-.27,.96,side+.06*mottling.g);
        vec3 pigment=mix(vec3(.038,.057,.074),vec3(.219,.253,.258),flank);
        #if MAKO == 1
          pigment=mix(vec3(.010,.047,.120),vec3(.183,.355,.441),flank)*(.84+.26*mottling.g);
        #endif
        float current=sin(31.*apexLocal.z+11.*side+4.*mottling.g)*sin(24.*side-7.*apexLocal.z+3.*hide.b);
        pigment*=.82+.23*mottling.g+.132*hide.r+.076*current;
        pigment+=vec3(.009,.024,.035)*smoothstep(.33,.92,current)*smoothstep(-.12,.36,side);
        vec2 pores=projected*vec2(54.,47.)+hide.gb*.45;
        float pore=(1.-smoothstep(.08,.21,length(fract(pores)-.5)))*skinResolve(fwidth(pores));
        pore*=smoothstep(.53,.77,hide.r)*smoothstep(1.73,2.22,apexLocal.z);
        float canal=side-.09-.043*sin(3.2*apexLocal.z)-.012*(hide.r-.5);
        float lineMask=(1.-smoothstep(.44,1.4,apexLocal.z))*smoothstep(-2.36,-1.91,apexLocal.z);
        float blur=.53*fwidth(canal);
        float furrow=lineMask*(1.-smoothstep(.004,.035+blur,abs(canal)));
        float glint=lineMask*(1.-smoothstep(.0,.022+blur,abs(canal+.031)));
        pigment*=1.-.14*furrow-.40*pore;
        pigment+=vec3(.025,.039,.044)*glint*(.41+hide.r);
        wetSheen+=.04*flank+.09*glint-.035*furrow;
        reliefMask=.12*glint-.32*furrow-.33*pore;
        vec3 belly=vec3(.766,.806,.757)*(.88+.095*hide.g+.141*mottling.r);
        float shoulder=smoothstep(.43,.82,apexLocal.z)*(1.-smoothstep(.83,1.05,apexLocal.z));
        pigment*=1.-.47*shoulder*(1.-smoothstep(-.28,-.068,side));
        diffuseColor.rgb*=mix(pigment,belly,light);
      }else if(fin>.5){
        // Faint bundled collagen, with a colour transition into the
        // steel-blue dorsal surface. Leave the pale underside pale.
        // map_fragment precedes color_fragment: read the authored fin
        // colour directly to distinguish the dorsal and ventral faces.
        float tintMask=1.-smoothstep(.22,.57,vColor.g);
        float cord=projected.x*33.+apexPart.z*11.+.24*(mottling.g-.5);
        float rib=(1.-smoothstep(.0,.22,abs(fract(cord)-.5))-.22)
                   *(1.-smoothstep(.15,.64,fwidth(cord)));
        float rim=smoothstep(.81,.99,apexPart.z);
        #if MAKO == 1
          diffuseColor.rgb*=mix(vec3(1.),vec3(.49,.90,1.48),tintMask);
        #endif
        diffuseColor.rgb*=.86+.17*mottling.b+.122*hide.b+.115*rib-.16*rim;
        diffuseColor.rgb+=vec3(.008,.021,.032)*tintMask*(1.-apexPart.z);
        reliefMask=.26*rib;
        wetSheen+=.05*rim;
      }
      diffuseColor.rgb*=1.+(body+fin)*(.18*(skin.g-.5)+.083*(hide.g-.5)+.25*sharkHide.z+.17*sharkHide.y);
      diffuseColor.rgb+=vec3(.016,.031,.039)*sharkHide.y*(body+.78*fin);
      // Dither out only fragments almost touching the camera on a close pass.
      float coverage=smoothstep(.14,.65,length(vViewPosition))*uApexPose.w;
      if(coverage<1. && coverage<fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005839)))))discard;
    `).replace('#include <roughnessmap_fragment>',`
      #include <roughnessmap_fragment>
      roughnessFactor=mix(clamp(roughnessFactor-wetSheen+.11*(skin.r-.5)+.081*(hide.b-.5)-.12*sharkHide.y,.219,.78),.092,eye);
    `).replace('#include <normal_fragment_maps>',`
      #include <normal_fragment_maps>
      vec3 px=dFdx(-vViewPosition),py=dFdy(-vViewPosition);
      vec3 xy=cross(py,normal),yx=cross(normal,px);
      float det=dot(px,xy);
      float textureHeight=(.63*skin.b+.35*hide.g+.44*sharkHide.x+reliefMask)*(body+fin);
      vec3 grad=dFdx(textureHeight)*xy+dFdy(textureHeight)*yx;
      vec3 groove=grad*(.00091*sign(det)/max(abs(det),1.e-7));
      normal=normalize(normal-groove*min(1.,.23/max(.00001,length(groove))));
    `).replace('#include <opaque_fragment>',`
      float edge=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),3.4);
      float t=uApexPose.y;
      vec2 waterUV=apexWorld.xz+apexWorld.y*vec2(.42,-.26);
      float band=.5*sin(waterUV.x*5.1+waterUV.y*2.6+1.26*sin(3.6*waterUV.y+.61*t)+.84*t)
                 +.5*sin(5.85*waterUV.y-waterUV.x*.8+1.71*sin(4.*waterUV.x-.49*t)-.52*t);
      outgoingLight*=1.+.67*smoothstep(.671,1.,band)*smoothstep(-19.,-2.,apexWorld.y);
      outgoingLight+=edge*vec3(.045,.094,.127)+.045*diffuseColor.rgb;
      outgoingLight+=.53*vec3(.395,.621,.687)*(1.-step(.25,abs(part-3.)));
      outgoingLight*=mix(vec3(.225,.45,.65),vec3(1.),exp(-max(0.,-apexWorld.y-7.)*.032));
      #include <opaque_fragment>
    `);
  };
  const showUntilMouth=coatMealPlane(T,material,"apexWorld");
  const mesh=new T.Mesh(geometry,material);mesh.name='Body';if(mako)mesh.scale.set(.71,.77,.80);root.add(mesh);
  let cycle=1.17,flex=0,drive=0;
  function animate(dt,t,speed,yawRate,gape,opacity,live=1,sharedPhase){
    const wantDrive=clamp((speed-1)/(mako?13.2:8.7)),wantFlex=clamp(yawRate*.85,-1,1);
    drive=sharedPhase==null?mix(drive,wantDrive,1-exp(-dt*8)):wantDrive;
    flex=sharedPhase==null?mix(flex,wantFlex,1-exp(-dt*6)):wantFlex;
    // Keep both halves of the slower vertical cycle continuous.
    cycle=(sharedPhase??(cycle+dt*2*PI*live*(.42+(mako?1.65:1.18)*drive**.78)*(1+.08*sin(1.31*t))))%(4*PI);
    const a=live*(.293+.417*drive**.61)*(.88+.12*sin(1.41*t));
    const sweep=((mako?.225:.19)+.09*(1-drive))*(1-.56*abs(flex));
    // Integrating joint tangents rather than translating the tail keeps
    // its arc length fixed, even in a tight bank or a full-speed strike.
    for(let j=0;j<25;j++){
      const u=1-j/24,z=.25*j-3.5;
      const beat=sin(cycle-5.26*u+.073*sin(cycle));
      const wave=beat*(1+smooth(.42,.74,u)*(sweep+.10*(1-beat*beat)));
      const yaw=a*(u**2.52*wave-.058*(1-u)*sin(cycle-4.32))+flex*(-.52*u*u+.147);
      const bone=spine[j],y=.019*live*sin(cycle*.5+z*.47)*u;
      if(!j){bone.set(0,y,0,yaw);continue;}
      const prev=spine[j-1],s=.5*(prev.w+yaw),span=sqrt(.0625-(y-prev.y)**2);
      bone.set(prev.x+span*sin(s),y,prev.z+span*cos(s)-.25,yaw);
    }
    const {x,y,z}=spine[14];for(const b of spine){b.x-=x;b.y-=y;b.z-=z;}
    pose.set(gape,t,flex,opacity);
  }
  // Match skin pose on demand for the bite raycaster, including the head
  // hinge. Allocate a single scratch array rather than a collider every tick.
  let scratch;
  mesh.userData.poseForBite=()=>{
    const src=geometry.attributes.position.array,rig=geometry.attributes.apexRig.array;
    const dst=scratch??=new Float32Array(src.length);
    for(let i=0;i<src.length;i+=3){
      const x=src[i],y=src[i+1],z=src[i+2],joint=clamp((z+3.5)*4,0,23.999);
      const j=joint|0,k=joint-j,m=spine[j],n=spine[j+1];
      const a=mix(m.w,n.w,k),h=rig[i+1]*pose.x*.648;
      const dy=y+.05-(rig[i]===5?rig[i+2]*(1-smooth(.07,.29,pose.x)):0),dz=z-1.396,Y=cos(h)*dy-sin(h)*dz-.05,Z=sin(h)*dy+(cos(h)-1)*dz;
      dst[i]=mix(m.x,n.x,k)+cos(a)*x+sin(a)*Z;
      dst[i+1]=mix(m.y,n.y,k)+Y+max(0,abs(x)-.48)**1.62*(.035*sin(1.34*pose.y)+.067*Math.sign(x)*pose.z);
      dst[i+2]=mix(m.z,n.z,k)+z-sin(a)*x+cos(a)*Z;
    }
    return dst;
  };
  function dispose(){mesh.removeFromParent();release();material.dispose();root.removeFromParent();}
  return {root,animate,dispose,showUntilMouth};
}

// The playable mako uses the same articulated swim rig, but is a distinct
// silhouette, profile, and coating; it never runs the NPC state machine.
export function makeMako(T,small=false){
  const built=whiteShark(T,true,small);
  function update(dt,speed,t,opts={}){
    const jaw=clamp(.028+.022*sin(t*3.87)+(opts.bite||0)*.81);
    built.animate(dt,t,opts.menu?2.7:speed,opts.turn||0,jaw,1,1);
  }
  update(.016,0,0);
  return {root:built.root,update,dispose:built.dispose,showUntilMouth:built.showUntilMouth};
}

// A fixed chart, independent of frame rate, tile loading order and re-entry.
// Each 80 m territory covers five reef tiles on a side. The nursery and
// the route out to the first sinkhole are naturally outside hunting grounds.
const GROUND_SIZE=80, OCCUPANCY=.16, APPROACH_DELAY=1.75;
function residentHash(i,j){
  let s=(Math.imul(i,0x9e3779b1)+Math.imul(j,0x85ebca77)+0xaca1f00d)|0;
  s=Math.imul(s^(s>>>16),0x7feb352d);
  s=Math.imul(s^(s>>>15),0x846ca68b);
  return (s^(s>>>16))>>>0;
}
const hasResident=(i,j)=>residentHash(i,j)<4294967296*OCCUPANCY;

// A co-op territory has an authored-by-seed route rather than a private
// chase. The chart consults the permanent seabed, not each camera's
// streamed coral/collision grid. Both clients choose the same clear route.
function sharedRoute(reef,i,j){
  const h=residentHash(i,j);
  if(h>=4294967296*OCCUPANCY)return null;
  const angle=(h&1023)/1024*2*PI,c=cos(angle),s=sin(angle);
  const turn=(h&1024)?1:-1, phase0=(h>>>11)%1024/1024*2*PI;
  const cx=i*GROUND_SIZE,cz=j*GROUND_SIZE;
  for(let k=0;k<9;k++){
    const offset=(k?8+(k>4?6:0):0),bearing=angle+(k-1)*PI*.64;
    const x=cx+offset*sin(bearing),z=cz+offset*cos(bearing);
    const rx=k>4?9.8:12.6,rz=k>4?7.7:10.3;
    let highest=-Infinity;
    for(let n=0;n<48;n++){
      const a=n*PI/24,u=rx*sin(a),v=rz*cos(a),X=x+c*u-s*v,Z=z+s*u+c*v;
      // Include a strip around the centreline for the nose and fins.
      highest=max(highest,reef.height(X,Z),reef.height(X+(X-x)*.22,Z+(Z-z)*.22));
      if(highest> -9.3)break;
    }
    if(highest<= -9.3)return {x,y:max(-6.8,highest+3.55),z,rx,rz,c,s,turn,phase0};
  }
  return null;
}
const SHARED_SINK=5.12,SHARED_REST=180,TWO_PI=2*PI;

// Predation is local fauna, not another network peer. A charge locks its
// bearing; moving across its path after the tell is a reliable dodge.
export function makePredator(T,scene,reef){
  const shark=whiteShark(T),{root}=shark;scene.add(root);
  const pos=root.position,v=()=>new T.Vector3(),home=v(),forward=v(),jawOrigin=v(),move=v(),goal=v(),runOut=v();
  let state='absent',age=0,time=0,yaw=0,pitch=0,bank=0,jaw=0,speed=0;
  let side=1,bites=0,passes=0,rest=0,warn=0,wait=0,clearance=0,opacity=0,stuck=0,turnBias=0;
  let signed=1,pursuit=0,deathRoll=0;
  let ground=null,resident=null,elapsed=0,dwell=0;
  const quietUntil=new Map();
  let shared=false,sharedId=null,route=null,showing=false,sharedNow=0,lastHit='',lastWarn=-Infinity;
  const sharedDeaths=new Map();
  function locate(p){
    const i=Math.floor(p.x/GROUND_SIZE+.5),j=Math.floor(p.z/GROUND_SIZE+.5);
    if(ground?.i===i&&ground.j===j)return;
    for(const [key,end] of quietUntil)if(end<=elapsed)quietUntil.delete(key);
    const id=i+':'+j;
    ground={i,j,id,occupied:hasResident(i,j),spent:quietUntil.has(id)};
    dwell=0;
  }
  function leave(seconds){
    root.visible=false;set('absent');wait=seconds;
    // Rest the original range and the end of a chase. Remain quiet if
    // the player stays there, even after the return cooldown has elapsed.
    quietUntil.set(resident,elapsed+180);
    quietUntil.set(ground.id,elapsed+180);
    ground.spent=true;resident=null;dwell=0;
  }
  const water=(x,z)=>reef.surface?.(x,z,time)??0;
  const bottom=(x,z)=>reef.height(x,z);
  function free(x,y,z,h=.91){
    return y>bottom(x,z)+h&&y<water(x,z)-.77&&reef.canSwim(x,y,z)&&!reef.refugeAt?.(x,y,z);
  }
  function course(a,b,vector=forward){
    return vector.set(sin(a)*cos(b),sin(b),cos(a)*cos(b));
  }
  // Sonar at the snout and the approached ledge, not just at the centre.
  function corridor(p,a,b,len){
    const ax=sin(a)*cos(b),az=cos(a)*cos(b),ay=sin(b);
    const step=len>4?1.22:.87;
    for(let d=min(.78,len);;d=min(d+step,len)){
      if(!free(p.x+ax*d,p.y+ay*d,p.z+az*d,d>1.4?.77:.92))return false;
      if(d>=len)return true;
    }
  }
  function set(s){state=s;age=0}
  function clear(){
    root.visible=false;root.userData.dead=false;set('absent');
    rest=wait=warn=speed=jaw=bank=pitch=yaw=bites=passes=pursuit=stuck=opacity=0;
    turnBias=0;side=signed=1;
    ground=resident=null;elapsed=dwell=0;quietUntil.clear();
    shared=false;sharedId=route=null;showing=false;sharedNow=0;lastHit='';lastWarn=-Infinity;sharedDeaths.clear();
  }
  function enter(p,heading){
    // Pick a submerged approach from outside close view. On a shelf
    // separated by rock, prefer a lower scoring approach with line of sight.
    let best=-Infinity;
    const angle=Number.isFinite(heading)?heading:0;
    for(let i=0;i<14;i++){
      const a=angle+side*(i%2?-1:1)*(.45+.428*(i>>1)),r=21.2+1.67*(i%3);
      const x=p.x+sin(a)*r,z=p.z+cos(a)*r,floor=bottom(x,z),sea=water(x,z);
      if(floor>sea-5.2)continue;
      const y=clamp(p.y-1.16,floor+2.16,sea-2.6);
      goal.set(x,y,z);
      const face=a+PI,tilt=atan2(p.y-y,r);
      if(!free(x,y,z,1.25)||!corridor(goal,face,tilt,3.5)||!corridor(goal,a,0,3.36))continue;
      const score=(corridor(goal,face,tilt,r-1.4)?12:0)-abs(y-p.y)*.31-i*.53;
      if(score>best){pos.copy(goal);best=score;}
      if(score>10.1)break;
    }
    if(!Number.isFinite(best))return false;
    root.visible=true;root.userData.life++;root.userData.dead=false;
    speed=2.25;bank=jaw=stuck=turnBias=opacity=pursuit=0;
    yaw=atan2(p.x-pos.x,p.z-pos.z)+side*.45;pitch=0;
    home.copy(pos);home.lerp(p,.42);home.y=pos.y;
    runOut.copy(pos).addScaledVector(course(yaw,pitch),8.5);
    set('patrol');return true;
  }
  function retreat(fear=false){
    side=-side;
    runOut.copy(pos).addScaledVector(course(yaw+side*(fear?.94:.5),pitch*.26),fear?17:13);
    rest=max(rest,fear?6.5:5.3);pursuit=0;
    set('recover');
  }
  function repel(){
    if(!root.visible||root.userData.dead)return false;
    // A local bite must not bend the shared route on only one screen.
    if(shared)return true;
    retreat(true);speed=max(speed,4.7);return true;
  }
  function kill(){
    if(!root.visible||root.userData.dead)return false;
    if(shared)return killShared(sharedId,sharedNow);
    root.userData.dead=true;deathRoll=bank;set('dead');return true;
  }
  function killShared(id,at){
    if(typeof id!=='string'||!/^[-]?\d{1,9}:[-]?\d{1,9}$/.test(id)||!Number.isFinite(at))return false;
    const old=sharedDeaths.get(id);
    // Repeated packets may be late or reordered; use the first impact.
    if(old!=null&&(at<=old-SHARED_REST||(at>=old&&at-old<SHARED_REST)))return false;
    if(sharedDeaths.size>=96&&!sharedDeaths.has(id))sharedDeaths.delete(sharedDeaths.keys().next().value);
    sharedDeaths.set(id,at);
    if(shared&&sharedId===id&&at<=sharedNow){root.userData.dead=true;set('dead');}
    return true;
  }
  function applySharedPose(t){
    const q=t*.224+route.phase0,w=sin(q);
    const a=route.turn*(q-.56*cos(q)),rate=route.turn*.224*(1+.56*w);
    const u=route.rx*sin(a),v=route.rz*cos(a);
    const du=route.rx*cos(a),dv=-route.rz*sin(a);
    const drift=2*a+route.phase0,dy=1.86*cos(drift)*rate;
    pos.set(route.x+route.c*u-route.s*v,route.y+.93*sin(drift),route.z+route.s*u+route.c*v);
    // The vertical motion also has to close seamlessly each orbit.
    yaw=atan2((route.c*du-route.s*dv)*rate,(route.s*du+route.c*dv)*rate);
    pitch=atan2(dy,abs(rate)*hypot(du,dv));
    course(yaw,pitch);
    speed=hypot(rate*du,rate*dv,dy);
    const angular=rate*route.rx*route.rz/(du*du+dv*dv);
    bank=clamp(-angular*.55,-.38,.38)+.035*sin(t*.96);
    const strike=smooth(.67,.93,w);
    jaw=.041+.025*sin(t*2.3)+.76*strike;
    return {angular,phase:t*4.37-1.48*cos(q)+route.phase0,strike,lap:Math.floor((q+PI*.5)/TWO_PI)};
  }
  function updateShared(dt,t,opts){
    if(!Number.isFinite(t)||!Number.isFinite(dt)||dt<=0)return;
    shared=true;sharedNow=t;time=t;
    const a=opts?.anchor,p=opts?.position;
    const x=a?.x??a?.[0],z=a?.z??a?.[2];
    if(!Number.isFinite(x)||!Number.isFinite(z)){
      root.visible=false;root.userData.dead=false;set('absent');return;
    }
    const i=Math.floor(x/GROUND_SIZE+.5),j=Math.floor(z/GROUND_SIZE+.5),id=i+':'+j;
    if(id!==sharedId){
      sharedId=id;route=sharedRoute(reef,i,j);showing=false;lastHit='';lastWarn=-Infinity;
      root.userData.dead=false;
    }
    const deathAt=sharedDeaths.get(id);
    const since=deathAt==null||t<deathAt?-1:t-deathAt;
    const resting=since>=SHARED_SINK&&since<SHARED_REST;
    if(!route||resting){
      if(state!=='absent')set('absent');
      root.visible=false;root.userData.dead=resting;showing=false;return;
    }
    const dead=since>=0&&since<SHARED_SINK;
    const next=applySharedPose(dead?deathAt:t);
    if(!showing){root.userData.life++;showing=true;}
    const edge=GROUND_SIZE*.5-max(abs(x-i*GROUND_SIZE),abs(z-j*GROUND_SIZE));
    const reveal=smooth(0,5,edge);
    root.visible=reveal>.01;root.userData.dead=dead;opacity=reveal;
    let live=1;
    if(dead){
      if(state!=='dead')set('dead');
      age=since;
      const coast=exp(-since*1.82),drift=(1-coast)/1.82;
      pos.addScaledVector(forward,drift*speed);
      speed*=coast;
      pos.y=max(reef.height(pos.x,pos.z)+1.05,pos.y-(.11+.19*smooth(.2,1.7,since))*since);
      pitch=mix(pitch,-.154,smooth(0,1.6,since));
      bank=mix(bank,route.turn*2.74,smooth(0,2.4,since));
      jaw=mix(jaw,.31,smooth(0,.74,since));opacity*=1-smooth(3,SHARED_SINK,since);
      live=exp(-since*3);
    }else{
      const attack=next.strike>.28;
      const nextState=attack?'lunge':'patrol';
      if(state!==nextState){set(nextState);if(attack)passes++;}
      age+=dt;
      if(reveal>.55&&p&&opts.alive){
        const distance=pos.distanceToSquared(p);
        if(distance<196&&t-lastWarn>12){lastWarn=t;opts.onWarn?.();}
        const key=id+':'+next.lap;
        if(attack&&distance<23.04&&key!==lastHit&&!reef.refugeAt?.(p.x,p.y,p.z)){
          jawOrigin.copy(pos).addScaledVector(forward,1.72);jawOrigin.y-=.04;
          if(opts.onBite?.(jawOrigin,forward,.99+speed*min(.04,dt)*.86)){lastHit=key;bites++;}
        }
      }
    }
    clearance=pos.y-bottom(pos.x,pos.z);
    root.rotation.set(-pitch,yaw,bank,'YXZ');
    shark.animate(dt,t,speed,next.angular,jaw,opacity,live,next.phase);
  }
  function step(dt,opts){
    const p=opts.position,V=opts.velocity;
    wait-=dt;warn-=dt;rest-=dt;age+=dt;
    if(state==='absent'&&(wait>0||!ground.occupied||ground.spent))return;
    const shelter=p.x*p.x+(p.z+18)*(p.z+18);
    const active=shelter>23*23||p.y< -13.5;
    const target=!!opts.alive&&!reef.refugeAt?.(p.x,p.y,p.z)&&(shelter>30*30||p.y< -14)&&p.y<water(p.x,p.z)-1.23
      &&bottom(p.x,p.z)<water(p.x,p.z)-3.92;
    if(state==='dead'){
      speed*=exp(-dt*1.82);pitch=mix(pitch,-.154,1-exp(-dt*2));
      bank=mix(deathRoll,side*2.74,smooth(0,2.4,age));
      pos.y=min(pos.y,max(bottom(pos.x,pos.z)+.95,pos.y-dt*(.11+.42*smooth(.2,1.7,age))));
      move.copy(pos).addScaledVector(course(yaw,pitch),speed*dt);
      if(free(move.x,move.y,move.z))pos.copy(move);
      jaw=mix(jaw,.31,1-exp(-dt*2));opacity=1-smooth(3,5.12,age);
      if(age>=5.12)leave(90);
      return;
    }
    if(state==='absent'){
      if(!active||!target){dwell=0;return;}
      dwell+=dt;
      if(dwell<APPROACH_DELAY)return;
      dwell=0;
      if(!enter(p,opts.heading)){wait=1.15;return;}
      resident=ground.id;
    }
    const dist=p.distanceTo(pos);
    if(dist>46||(!active&&dist>35)){
      leave(45);side=-side;return;
    }
    opacity=min(1,opacity+dt*.88,1-smooth(36,45.7,dist));
    if(!opts.alive&&state==='recover'&&age<.45&&bites>0)rest=max(rest,25);
    if(!target&&(state==='stalk'||state==='windup'||state==='lunge'))retreat();
    if(state==='patrol'&&age>1.23&&target&&dist<27&&rest<=0)set('stalk');
    if(state==='recover'&&age>2.9){
      home.copy(pos).lerp(p,.48);home.y=pos.y;set('patrol');
    }
    let turn=1.05,rise=.62,pace=2.15,opening=.048+.036*sin(time*2.4),wantedYaw,wantedPitch;
    if(state==='patrol'){
      if(age<1.4)goal.copy(runOut);
      else {
        const a=side*age*.27+yaw*.02;
        goal.set(home.x+10.8*sin(a),home.y+.65*sin(.51*time),home.z+10.2*cos(a));
      }
      pace=2.28+.36*sin(time*.71);
    }else if(state==='recover'){
      goal.copy(runOut);turn=1.29;pace=2.36+3.26*exp(-age*.71);
      opening=.05+.04*exp(-age*4);
    }else if(state==='stalk'||state==='windup'){
      pursuit+=dt;
      const bearing=atan2(p.x-pos.x,p.z-pos.z);
      if(state==='stalk'){
        if(dist>36||pursuit>16.5){retreat();goal.copy(runOut);}
        else{
          const lead=clamp((dist-4)*.10,0,.91);
          goal.copy(p);if(V)goal.addScaledVector(V,lead*.6);
          const hook=side*smooth(8,19,dist)*3.1;
          goal.x+=cos(bearing)*hook;goal.z-=sin(bearing)*hook;
          goal.y-=smooth(8,16,dist)*1.04;
          pace=3.72+smooth(7,19,dist)*1.34;
          if(dist<14.4&&warn<=0){opts.onWarn?.();warn=6.75;}
          const facing=abs(phase(bearing-yaw));
          if(dist<10.62&&facing<.61&&abs(atan2(p.y-pos.y,hypot(p.x-pos.x,p.z-pos.z))-pitch)<.33){
            set('windup');
          }
        }
      }
      if(state==='windup'){
        goal.copy(p);if(V)goal.addScaledVector(V,.21);
        pace=1.72;turn=1.21;opening=.06+.34*smooth(.23,1.02,age);
        if(dist>15.58||abs(phase(bearing-yaw))>1.57)retreat();
        else if(age>1.1){set('lunge');passes++;}
      }
    }
    if(state==='lunge'){
      // A committed charge may pass harmlessly by a dodging fish.
      goal.copy(p);turn=.14;rise=.14;pace=10.6;
      opening=.4+.60*smooth(0,.31,age);
      if(age>1.45)retreat();
    }
    wantedYaw=atan2(goal.x-pos.x,goal.z-pos.z);
    wantedPitch=clamp(atan2(goal.y-pos.y,hypot(goal.x-pos.x,goal.z-pos.z)),-.85,.82);
    const probe=clamp(3.52+.53*speed,3.7,8.3);
    const unsafe=!corridor(pos,yaw,pitch,probe);
    if(unsafe){
      if(state==='lunge'&&!corridor(pos,yaw,pitch,3.15))retreat();
      // Hold the chosen side of a rock rather than flipping on every frame.
      let cost=Infinity,avoidYaw=yaw,avoidPitch=pitch;
      if(!turnBias)signed=side;
      for(const a of [0,.39,-.39,.84,-.84,1.49,-1.49,2.16,-2.16,PI]){
        for(const b of [wantedPitch,.48,.84,-.42,0]){
          const test=yaw+a*signed;
          const score=abs(a)+.45*abs(b-pitch)+.27*abs(phase(test-wantedYaw))+(a<0?.13:0);
          if(score>=cost||!corridor(pos,test,b,probe))continue;
          cost=score;avoidYaw=test;avoidPitch=b;
        }
      }
      if(cost<Infinity){
        if(!turnBias&&abs(phase(avoidYaw-yaw))>.1)signed=Math.sign(phase(avoidYaw-yaw));
        turnBias=.82;wantedYaw=avoidYaw;wantedPitch=avoidPitch;
      }else{wantedYaw=yaw+signed*1.93;wantedPitch=pitch*.56;}
      pace=min(pace,3.22);turn=max(turn,1.15);rise=max(rise,.84);
    }
    turnBias=max(0,turnBias-dt);
    const angular=clamp(phase(wantedYaw-yaw)*3.6,-turn,turn);
    const nextYaw=phase(yaw+angular*dt),nextPitch=pitch+clamp((wantedPitch-pitch)*3,-rise,rise)*dt;
    bank=mix(bank,clamp(-angular*.274,-.35,.35)+.034*sin(.96*time),1-exp(-3.4*dt));
    speed=mix(speed,pace,1-exp(-dt*(state==='lunge'?7.1:2.54)));
    yaw=nextYaw;pitch=nextPitch;
    course(yaw,pitch);
    move.copy(pos).addScaledVector(forward,speed*dt);
    if(free(move.x,move.y,move.z)&&corridor(move,yaw,pitch,2.49)){
      pos.copy(move);stuck=0;
    }else{
      speed*=exp(-9*dt);stuck+=dt;
      if(stuck>2.6&&state!=='recover')retreat();
      if(stuck>4.3&&dist>20){leave(45);return;}
    }
    if(state==='lunge'&&target&&dist<4.8){
      jawOrigin.copy(pos).addScaledVector(forward,1.72);
      jawOrigin.y-=.04;
      const reach=.99+speed*dt*.86;
      if(opts.onBite?.(jawOrigin,forward,reach)){
        bites++;retreat();opening=.01;speed*=.71;
      }
    }
    jaw=mix(jaw,opening,1-exp(-dt*(opening>jaw?14:26)));
    clearance=pos.y-bottom(pos.x,pos.z);
  }
  function update(dt,t,opts){
    if(!opts?.position||!Number.isFinite(dt)||dt<=0)return;
    if(shared)clear();
    dt=min(.12,dt);time=t;elapsed+=dt;locate(opts.position);
    const steps=Math.ceil(dt*31),before=yaw;
    for(let i=0;i<steps;i++)step(dt/steps,opts);
    if(!root.visible)return;
    root.rotation.set(-pitch,yaw,bank,'YXZ');
    shark.animate(dt,t,speed,phase(yaw-before)/dt,jaw,opacity,state==='dead'?exp(-age*3):1);
  }
  function inspect(){
    return {state,age,visible:root.visible,position:pos.toArray(),yaw,pitch,bank,speed,jaw,life:root.userData.life,
      dead:root.userData.dead,passes,bites,clearance,stuck,opacity,ground:ground&&{...ground},resident,
      dwell,wait:max(0,wait),sharedId:shared&&route?sharedId:null};
  }
  return {root,update,updateShared,clear,repel,kill,killShared,inspect,dispose:shark.dispose};
}
