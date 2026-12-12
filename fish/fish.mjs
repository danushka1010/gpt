// Reef fish. Measured in game metres; forward +Z, dorsal +Y.
// One shared loft and albedo/relief map per species and LOD. The caller owns
// the root transform; only the skin and fin membranes move in the shader.
export const FISH_SPECIES = Object.freeze([
  {id:0, name:'Рыба-клоун',     color:'#ff7622', length:1.88, latin:'Amphiprion ocellaris'},
  {id:1, name:'Голубой хирург', color:'#3586ff', length:2.16, latin:'Paracanthurus hepatus'},
  {id:2, name:'Крылатка',        color:'#c55c38', length:2.14, latin:'Pterois volitans'},
  {id:3, name:'Мавританский идол', color:'#ffcc32', length:1.94, latin:'Zanclus cornutus'}
].map(Object.freeze));

const {sin,cos,pow,abs,sqrt,PI,max,min,floor,exp}=Math, TAU=2*PI;
const limit=(x,a=0,b=1)=>min(b,max(a,x)), mix=(a,b,t)=>a+(b-a)*t;
const smooth=(a,b,v)=>{const t=limit((v-a)/(b-a));return t*t*(3-2*t)};
const gauss=x=>exp(-x*x);
const curveJoin=(a,b,k)=>{const d=max(0,k-abs(a-b));return max(a,b)+.25*d*d/k};
const vadd=(a,b)=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]];
const vsub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
const mul=(a,k)=>[a[0]*k,a[1]*k,a[2]*k];
const nrm=a=>mul(a,1/(Math.hypot(...a)||1));
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const vmix=(a,b,t)=>[mix(a[0],b[0],t),mix(a[1],b[1],t),mix(a[2],b[2],t)];
const linear=x=>x<=.04045?x/12.92:pow((x+.055)/1.055,2.4);
const palette=new Map();
function rgb(hex) {
  if(Array.isArray(hex))return hex;
  let c=palette.get(hex);
  if(!c){c=[linear((hex>>>16)/255),linear((hex>>>8&255)/255),linear((hex&255)/255)];palette.set(hex,c)}
  return c;
}
const tint=(a,b,t)=>vmix(rgb(a),rgb(b),limit(t));
function ramp(stops,t){
  let i=1;while(i+1<stops.length&&stops[i][0]<t)i++;
  const a=stops[i-1],b=stops[i];return tint(a[1],b[1],(t-a[0])/(b[0]-a[0]));
}
const WHITE=0xffffff;
// The sections are [z, half-width, half-height, centre y]. Close-spaced
// sections at the lips and tail root preserve their shape under subdivision.
const plans=[
  {eye:[.608,.084,.077],iris:[0xf49219,0xfcdc74],lip:0x6c2716, gill:.35,
   scale:.036,profile:[[-.616,.006,.021,.009],[-.596,.040,.084,.008],[-.544,.051,.089,.008],[-.474,.062,.105,.006],[-.36,.091,.170,.006],[-.185,.136,.264,.007],[.025,.181,.334,.005],[.202,.207,.358,.006],[.360,.210,.338,.012],[.51,.194,.289,.013],[.618,.165,.233,.007],[.70,.136,.172,-.005],[.78,.098,.101,-.021],[.837,.063,.055,-.018],[.868,.033,.035,-.012],[.876,.001,.001,-.010]]},
  {eye:[.676,.112,.064],iris:[0x1078bc,0xd9edcd],lip:0x102152,gill:.485,
   scale:.028,profile:[[-.69,.004,.018,.002],[-.655,.035,.075,.002],[-.575,.048,.093,.006],[-.49,.069,.144,.007],[-.35,.099,.24,.011],[-.162,.134,.329,.017],[.085,.166,.401,.013],[.260,.170,.417,.016],[.434,.159,.378,.014],[.577,.137,.317,.004],[.711,.112,.235,-.011],[.82,.085,.145,-.037],[.918,.055,.076,-.066],[.97,.038,.034,-.069],[.981,.002,.001,-.068]]},
  {eye:[.643,.155,.086],iris:[0x864128,0xffefa3],lip:0x582424,gill:.381,
   scale:.035,profile:[[-.672,.004,.012,.020],[-.65,.038,.079,.017],[-.552,.061,.098,.015],[-.43,.083,.141,.013],[-.286,.121,.205,.014],[-.073,.178,.278,.007],[.117,.220,.338,.008],[.291,.245,.365,.001],[.490,.251,.343,-.016],[.639,.226,.296,-.023],[.735,.204,.230,-.030],[.813,.169,.152,-.035],[.913,.103,.091,-.029],[.99,.062,.047,-.008],[1.023,.001,.002,.014]]},
  {eye:[.507,.132,.057],iris:[0xbf8425,0xffe8a9],lip:0x30202a,gill:.301,
   scale:.028,profile:[[-.56,.004,.017,.023],[-.541,.032,.070,.022],[-.477,.043,.090,.015],[-.392,.058,.163,.009],[-.304,.083,.256,.005],[-.173,.111,.384,.001],[.014,.138,.485,.003],[.168,.154,.513,.022],[.293,.153,.468,.029],[.424,.141,.380,.013],[.565,.120,.266,-.022],[.668,.093,.147,-.080],[.739,.073,.089,-.122],[.816,.060,.066,-.125],[.884,.049,.061,-.110],[.938,.039,.039,-.098],[.954,.002,.002,-.094]]}
];
function spline(points,t){
  const k=limit(t)*(points.length-1),i=min(points.length-2,floor(k));
  const a=points[max(0,i-1)],b=points[i],c=points[i+1],d=points[min(i+2,points.length-1)],u=k-i;
  return b.map((p,j)=>p+.5*u*(c[j]-a[j]+u*(2*a[j]-5*p+4*c[j]-d[j]+u*(3*(p-c[j])+d[j]-a[j]))));
}
function section(plan,z){
  const p=plan.profile;let end=1;
  while(end<p.length-1&&z>p[end][0])end++;
  const a=p[max(0,end-2)],b=p[end-1],c=p[end],d=p[min(end+1,p.length-1)];
  const span=c[0]-b[0],t=limit((z-b[0])/span);
  const axis=j=>{
    const m=(c[j]-a[j])*span/(c[0]-a[0]),n=(d[j]-b[j])*span/(d[0]-b[0]);
    return b[j]+t*(m+t*(3*(c[j]-b[j])-2*m-n+t*(m+n-2*(c[j]-b[j]))));
  };
  return [max(0,axis(1)),max(0,axis(2)),axis(3)];
}
function halfWidth(plan,z,y){
  const [w,h,c]=section(plan,z),v=(y-c)/(h||1);
  return w*sqrt(max(0,1-v*v))*(1-.082*v);
}
function noise(x,y){
  let a=Math.imul(x,134775813)^Math.imul(y,104395301);
  a=Math.imul(a^(a>>>16),0x7feb352d);
  return ((a^(a>>>15))&65535)/65535;
}
// Packed sRGB for the small hand-painted procedural skin atlas. Alpha is
// micro-height, not opacity. The scale grid follows the curve of the flank.
function paint(a,b,t){
  const u=limit(t),v=1-u;
  return (((a>>16)*v+(b>>16)*u+.5)|0)<<16|((((a>>8)&255)*v+((b>>8)&255)*u+.5)|0)<<8|(((a&255)*v+(b&255)*u+.5)|0);
}
function albedo(id,z,y,dust){
  const wing=abs(y),f=z+.0027*sin(y*74+sin(z*53))+.0015*dust;
  if(id===0){
    let c=paint(0xff8520,0xfb4e08,smooth(-.21,.17,y));
    c=paint(c,0xb93810,smooth(.15,.39,y)*.75);
    c=paint(c,0xffc972,smooth(-.15,-.36,y)*.8);
    c=paint(c,0xff9723,smooth(.52,.84,z)*.75);
    const head=.418+.045*sin(7.4*y+.35)+.014*cos(15*y-.3);
    const middle=-.125+.118*gauss((y-.010)*10)+.028*sin(y*8);
    const m=min(abs(f-head)-(.070+.016*sin(14*y)),abs(f-middle)-(.083+.024*gauss(y*11)),abs(f+.486-y*.28)-.046);
    c=paint(c,0x201c27,smooth(.028,.009,m));
    const pale=paint(0xfff5df,0xbce9f6,smooth(.0,.29,wing)*.72);
    c=paint(c,pale,smooth(.004,-.004,m));
    return c;
  }
  if(id===1){
    let c=paint(0x2450ec,0x148cfe,smooth(-.32,.19,y));
    c=paint(c,0x83d8f1,smooth(-.14,-.43,y)*.74);
    const neck=.13+.14*gauss((z-.12)*3.15)+.027*sin(6*z);
    const lower=-.011+.113*smooth(.14,.63,z)-.082*gauss((z+.24)*4.0);
    const top=neck-.176*smooth(.362,.63,z)-.205*smooth(-.17,-.62,z);
    const shape=min(y-lower,top-y,.58-f);
    const loop=(1-pow((f-.036)/.284,2)-pow((y-.104-.032*sin(4*z))/.087,2))*.042;
    const stripe=.052-abs(y-.114-.057*gauss((z-.401)*6)+.032*smooth(.645,.77,z));
    const chain=curveJoin(shape,min(stripe,f-.24,.715-f),.072);
    const line=min(-loop,curveJoin(chain,min(.067-abs(y+.033),-.186-f),.066));
    c=paint(c,0x07152f,smooth(-.008,.008,line));
    c=paint(c,0x172449,smooth(.253,.400,y)*.52);
    const wedge=-.365-f-(abs(y-.004)*2.75);
    return paint(c,0xffcf1e,smooth(-.008,.010,wedge));
  }
  if(id===2){
    const lean=f-.29*y-.041*sin(9*y+2*f)-.115*sin(9*y-.9)*smooth(.374,.84,z);
    const cadence=(lean+.87)*5.2+.135*sin(17.4*lean)+.031*sin(58*y+z*9);
    const wave=abs(cadence-floor(cadence)-.5);
    const margin=wave-.205-.047*cos(15*z+.8)-.02*sin(22*y);
    let c=paint(0xf3c496,0xffead1,smooth(.14,-.263,y));
    c=paint(c,0xb45a34,smooth(.114,.078,abs(margin-.129))*smooth(.038,.063,margin));
    c=paint(c,0x67251b,smooth(.028,-.002,margin));
    c=paint(c,0xad4827,smooth(-.037,-.102,margin)*(.64+.19*sin(y*20+z*57)));
    c=paint(c,0x531f22,smooth(.09,.315,y)*.23);
    const fleck=sin(64*z+2.3*sin(y*18))*sin(65*y+4*sin(z*31));
    return paint(c,0xffebcc,smooth(.88,.99,fleck)*.46);
  }
  let c=paint(0xfbf5e4,0xc9e5f0,smooth(.114,.46,wing)*.61);
  const front=f-.502-.116*sin(5*y-.14)+.009*sin(13*y);
  const back=f+.126+.214*y+.071*sin(y*4.1);
  const dark=min(abs(front)-(.074+.019*cos(11*y)),abs(back)-(.126+.058*cos(6.5*y)));
  c=paint(c,0xffc20b,smooth(-.006,.007,back-.083+.011*sin(y*19))*smooth(.280,.266,f-.14*y)*smooth(.381,.12,y));
  c=paint(c,0xffbc09,smooth(-.32,-.417,f)*.93);
  c=paint(c,0x171d2b,smooth(.005,-.006,dark));
  c=paint(c,0xf2a316,smooth(.102,.085,Math.hypot(z-.731,(y+.075)*1.12)));
  return paint(c,0x151522,smooth(.872,.879,z+.15*y));
}
function prepareSkin(T,id) {
  const plan=plans[id], w=768,h=480, data=new Uint8Array(w*h*4),z0=plan.profile[0][0],z1=plan.profile.at(-1)[0];
  let column=0;
  function paintColumn(x){
    const z=mix(z0,z1,(x+.5)/w);
    const gain=smooth(plan.gill+.07,plan.gill-.04,z)*smooth(z0,z0+.12,z);
    const lateral=.032+.045*sin(4*z+.9);
    for(let y0=0;y0<h;y0++){
      const y=1.2*((y0+.5)/h-.5),salt=noise(x,y0)-.5;
      const v=(y-lateral*.54)/plan.scale, row=floor(v),oy=v-row-.5;
      const u=(z+.045*gauss(z*6)-.19*y*y)/plan.scale*.81+.5*(row&1),col=floor(u),ox=u-col;
      const seam=ox+.97*oy*oy+.035*salt,dist=seam-floor(seam);
      const groove=smooth(.805,.96,dist),flake=smooth(.0,.16,dist)*smooth(.57,.13,dist);
      const cell=noise(col,row)-.5, side=smooth(.014,.004,abs(y-lateral));
      const relief=(.28*flake-.35*groove+.19*cell-.12*side)*gain;
      const base=albedo(id,z,y,salt),wave=sin(42*z+16*y)*sin(50*y-42*z);
      const shade=1+.14*relief+.045*salt+.009*wave+.022*cell*gain;
      const i=(y0*w+x)*4;
      data[i]=limit((base>>16)*shade+.5,0,255);
      data[i+1]=limit((base>>8&255)*shade+1.1*side*gain+.5,0,255);
      data[i+2]=limit((base&255)*shade+max(0,flake*5*gain)+.5,0,255);
      data[i+3]=limit((.5+relief+.04*salt)*255,0,255);
    }
  }
  const tex=new T.DataTexture(data,w,h,T.RGBAFormat,T.UnsignedByteType);
  tex.colorSpace=T.SRGBColorSpace;tex.generateMipmaps=true;
  tex.magFilter=T.LinearFilter;tex.minFilter=T.LinearMipmapLinearFilter;tex.anisotropy=4;
  tex.name='Flank • '+FISH_SPECIES[id].latin;
  return {
    tex,
    get ready(){return column===w},
    advance(n=w){
      if(column===w)return;
      const last=min(w,column+n);
      while(column<last)paintColumn(column++);
      if(column===w)tex.needsUpdate=true;
    }
  };
}
// A network peer can arrive with a species we have never selected. Warm the
// missing maps a few columns at a time while the menu runs, rather than
// spending a long frame synthesizing a skin when that peer first appears.
function entryFor(T,id){
  if(!libraries.has(T))libraries.set(T,[]);
  const list=libraries.get(T);
  return list[id]??=prepareSkin(T,id);
}
export function prewarmFish(THREE,species=0){
  const id=limit(Number(species)|0,0,3),skin=entryFor(THREE,id);
  if(skin.hero)return Promise.resolve();
  return skin.task??=new Promise((resolve,reject)=>{
    function step(){
      try{
        if(skin.ready){
          skin.hero??=makeGeometry(THREE,id,false);
          resolve();return;
        }
        const end=performance.now()+2.25;
        do{skin.advance(4)}while(!skin.ready&&performance.now()<end);
        setTimeout(step,15);
      }catch(error){reject(error)}
    }
    setTimeout(step,0);
  });
}

// Each batch is one indexed draw, including the eyes, gill covers and rays.
// rig = (paired fin weight, flexibility, material region). Never duplicate a
// seam in the section loft: normals and highlights then wrap continuously.
function batch(T) {
  const positions=[],uv=[],colors=[],rig=[],indices=[];
  function vertex(p,c=WHITE,coord=[0,0],tag=[0,0,0],alpha=1){
    const col=rgb(c);positions.push(...p);colors.push(col[0],col[1],col[2],alpha);
    uv.push(...coord);rig.push(...tag);
  }
  function grid(n,m,fn,wrap=false,reverse=false){
    const start=positions.length/3,stride=wrap?m:m+1;
    for(let i=0;i<=n;i++)for(let j=0;j<stride;j++)fn(i/n,j/m,i,j);
    for(let i=0;i<n;i++)for(let j=0;j<m;j++){
      const a=start+i*stride+j,b=start+i*stride+(j+1)%stride,c=b+stride,d=a+stride;
      if(reverse)indices.push(a,d,c,a,c,b);else indices.push(a,b,c,a,c,d);
    }
  }
  function finish(){
    const g=new T.BufferGeometry();
    for(const [name,arr,k] of [['position',positions,3],['uv',uv,2],['color',colors,4],['aFishRig',rig,3]])
      g.setAttribute(name,new T.Float32BufferAttribute(arr,k));
    g.setIndex(indices);g.computeVertexNormals();g.computeBoundingSphere();
    g.boundingSphere.radius+=.35;return g;
  }
  return {vertex,grid,finish};
}
function makeGeometry(T,id,small){
  const plan=plans[id],p=plan.profile, z0=p[0][0], z1=p.at(-1)[0];
  const solid=batch(T),filmy=small?solid:batch(T);
  const pressure=id===2?.024:.011;
  const [ez,ey,r]=plan.eye;
  solid.grid(small?21:80,small?10:44,(u,a)=>{
    const z=mix(z0,z1,.5-.5*cos(PI*u)),[w,h,c]=section(plan,z);
    const v=sin(a*TAU),y=c+h*v;
    const relief=pressure*gauss((z-plan.gill-.06+.16*v*v)*22)*gauss((v-.014)*1.71);
    const orbit=.276*r*gauss((z-ez)/(r*1.45))*gauss((y-ey)/(r*1.36));
    const x=(w+relief+orbit)*(1-.082*v)*cos(a*TAU);
    solid.vertex([x,y,z],WHITE,[(z-z0)/(z1-z0),.5+y/1.2],[0,0,1]);
  },true);
  // Project a contour or raised scale onto the curved cheek.
  function side(z,y,s,h=0){
    const [,r,c]=section(plan,z),v=(y-c)/(r||1);
    return [s*(halfWidth(plan,z,y)+h+pressure*gauss((z-plan.gill-.06+.16*v*v)*22)*gauss((v-.014)*1.71)*sqrt(max(0,1-v*v))),y,z];
  }
  function tube(path,rad,col,steps=12,ring=5,rigfn=null){
    const pts=Array.from({length:steps+1},(_,i)=>path(i/steps));
    let x;
    solid.grid(steps,ring,(u,a,i,j)=>{
      const point=pts[i],axis=nrm(vsub(pts[min(i+1,steps)],pts[max(0,i-1)]));
      if(!x)x=nrm(cross(axis,abs(axis[1])>.9?[1,0,0]:[0,1,0]));
      if(!j)x=nrm(vsub(x,mul(axis,x[0]*axis[0]+x[1]*axis[1]+x[2]*axis[2])));
      const y=cross(axis,x),r=rad(u);
      const v=vadd(point,mul(vadd(mul(x,cos(a*TAU)),mul(y,sin(a*TAU))),r));
      solid.vertex(v,typeof col==='function'?col(u):col,[0,0],rigfn?rigfn(u):[0,0,0]);
    },true);
  }
  for(const s of [-1,1]){
    const center=side(ez,ey,s,-r*.20);
    const axis=nrm([s,.22,id===3?.32:.43]);
    const along=nrm(cross(axis,[0,1,0])).map(v=>v*s);
    const up=nrm(cross(along,axis)).map(v=>v*s);
    function lens(x,y,h){
      return vadd(center,mul(vadd(mul(axis,h),vadd(mul(along,x),mul(up,y))),r));
    }
    const rings=small?[[1.04,.03],[.89,.48],[.69,.65],[.60,.715],[0,.83]]:
      [[1.128,-.24],[1.096,.080],[1.031,.245],[.947,.405],[.886,.514],[.837,.56],[.747,.64],[.629,.690],[.605,.700],[.580,.718],[.526,.742],[.279,.805],[0,.830]];
    const rim=[0xd95111,0x192854,0x9c4724,0x362819][id];
    solid.grid(rings.length-1,small?9:48,(u,v,i,j)=>{
      const a=v*TAU,[radius,d]=rings[i],daylight=.5+.5*sin(a);
      const striations=noise(j,7),iris=tint(plan.iris[0],plan.iris[1],.12+.47*striations+.26*daylight);
      const pupil=tint(0x030510,0x0e2130,.44*daylight+.04);
      const color=small?[rim,iris,iris,pupil,pupil][i]:
        [rim,rim,0x3d2422,0x100f16,0x10101b,iris,mul(iris,.37+.50*striations),iris,0x543525,pupil,pupil,pupil,pupil][i];
      solid.vertex(lens(radius*cos(a),radius*sin(a),d),color,[0,0],[0,0,2]);
    },true,s<0);
    if(small)continue;
    // Two asymmetric reflections on a shallow convex cornea.
    for(const [xx,yy,sz] of [[.203,.30,.124],[-.25,.119,.045]]){
      solid.grid(1,11,(t,v)=>{
        const x=xx+cos(TAU*v)*sz*t,y=yy+sin(TAU*v)*sz*t;
        solid.vertex(lens(x,y,.855-.39*(x*x+y*y)),tint(0xc8efff,0xffffff,1-t),[0,0],[0,0,3]);
      },true,s>0);
    }
    const g=plan.gill,gh=section(plan,g)[1];
    const contour=u=>[g-.051+.109*pow(2*u-1,2)+.011*sin(5*u+.45),gh*(.613-1.34*u)];
    for(let i=0;i<2;i++){
      tube(u=>{const [z,y]=contour(u);return side(z+.0102*i,y,s,.001)},
        u=>.0008+(.0031+i*.0011)*sin(PI*u),i?[0xf5b978,0x4275d7,0xe4b984,0xefe8dd][id]:[0x993d19,0x1a367d,0x682921,0x8a8469][id],19);
    }
    // Fine lips and the nostril anterior to each eye.
    const snout=p.at(-1)[3],mouth=id===2?.235:id===3?.081:.12;
    function mouthLine(u,offset){
      const z=z1-.00001-mouth*u*u;
      const q=snout+(id===2?-.108:-.019)*u+(id===2?.047:.009)*u*u;
      const pt=side(z,q+offset*sin(PI*u),s,.002);
      pt[0]*=smooth(0,.063,u);return pt;
    }
    tube(u=>mouthLine(u,-.010),t=>.001+.007*(1-t),[0xff923d,0x3582da,0xf4cc9b,0x8d7654][id],13,6);
    tube(u=>mouthLine(u,0),t=>.002+.007*(1-t),plan.lip,17,6);
    const nz=ez+(id===3?.164:.137),ny=ey-(id===3?.17:.045);
    tube(u=>side(nz-.012*u,ny-.013*u,s,.0011),u=>.002+.005*sin(PI*u),plan.lip,7);
    if(id===2){
      for(let i=0;i<2;i++){
        const anchors=i===0?[side(.644,.197,s),[.211*s,.315,.603],[.231*s,.377,.591],[.232*s,.435,.551],[.245*s,.466,.57]]:
          [side(.907,-.098,s),[.124*s,-.166,.903],[.130*s,-.213,.867],[.103*s,-.251,.845]];
        tube(u=>spline(anchors,u),u=>.001+.018*(1-u)*(1+.36*sin(u*19.3)),u=>tint(0x752613,0xffdaac,.25+.43*sin(u*23)),17,6,u=>[0,u*.57,0]);
      }
    }
  }
  // Paired pectorals, median fins and tail use the same elastic membrane
  // constructor. Every vertex carries true radial coordinates for the rays.
  function web(spec){
    const {n=28,m=11,rays=17,point,color,wing=0,opacity=.93,flex=1}=spec;
    const columns=small?max(5,Math.round(n*.218)):n,rows=small?max(3,Math.round(m*.28)):m;
    filmy.grid(columns,rows,(u,t)=>{
      const p=point(u,t),c=color(u,t,p),alpha=typeof opacity==='function'?opacity(u,t):opacity;
      const live=typeof flex==='function'?flex(u,t):flex*t;
      filmy.vertex(p,c,[u*rays,t],[wing*t*t,live,4],small?1:alpha);
    });
  }
  const caudal=[
    [[-.749,-.192],[-.85,-.218],[-.939,-.207],[-.985,-.151],[-1.005,-.021],[-.999,.119],[-.955,.213],[-.889,.243],[-.819,.231],[-.731,.204]],
    [[-1.17,-.31],[-1.133,-.256],[-1.066,-.179],[-1.02,-.085],[-1.008,.006],[-1.027,.109],[-1.064,.17],[-1.141,.266],[-1.17,.326]],
    [[-.827,-.212],[-.946,-.250],[-1.052,-.219],[-1.095,-.131],[-1.111,-.012],[-1.10,.12],[-1.055,.229],[-.952,.272],[-.821,.242]],
    [[-.870,-.265],[-.949,-.218],[-.979,-.136],[-.962,-.006],[-.986,.153],[-.968,.244],[-.893,.328]]
  ][id];
  const tail=(u,t)=>{
    const [z,y]=spline(caudal,u),b=(u-.5)*2,offset=.005*sin(17*TAU*u)*t*t;
    return [(.013*cos(PI*u)+.003*sin(17*TAU*u))*sin(PI*t), mix(.012+b*.075,y,t)+.014*b*sin(PI*t),mix(z0+.109,z,t)+offset];
  };
  const warm=[[0,0xe46114],[.34,0xff8224],[.60,0xff9524],[.70,0xf76613],[.785,0x201926],[.92,0x101423],[.962,0xe7ded2],[1,0xf8fbf6]];
  const midnight=[[0,0x2038b1],[.48,0x252dab],[.74,0x142c8d],[.86,0x0b152f],[.932,0x0b1430],[1,0x659aea]];
  const fanSpots=(u,t,scale=1)=>{
    const a=sin((u*9.3+.11*sin(19*t))*TAU),b=sin((t*4.45+.12*sin(51*u))*TAU);
    return tint(tint(0xc8986b,0xffefca,t),0x632b24,smooth(.34,.82,a*b)*scale);
  };
  web({n:48,m:20,rays:17,point:tail,color:(u,t)=>{
    if(id===0)return ramp(warm,t+.16*pow(2*u-1,4));
    if(id===1){
      const edge=abs(2*u-1)+.19*t;
      return tint(tint(0xffab0a,0xffed39,t),0x101b34,smooth(.918,.992,edge));
    }
    if(id===2)return fanSpots(u,t);
    return ramp([[0,0xfaf7e8],[.117,0xffecad],[.16,0x19232b],[.780,0x121925],[.87,0x141921],[.933,0xf1f3ec],[1,0xfefefb]],t+pow(2*u-1,4)*.094);
  },opacity:(u,t)=>id===2?.93-.39*t:.985-.09*t,flex:.42});
  // Dorsal and anal membranes are rooted directly inside the sampled body
  // outline instead of a rectangle at the centre of the fish.
  function median(edge,front,back,sign,style,settings={}){
    const rays=settings.rays||22;
    const point=(u,t)=>{
      const [z,y]=spline(edge,u);
      const bz=mix(front,back,u),[,h,c]=section(plan,bz);
      const scallop=.0037*(cos(u*rays*TAU)-1)*t*t;
      return [.005*sin(5*u)*t+.002*sin(TAU*u*rays)*t,
        mix(c+sign*(h-.025),y,t)+sign*scallop, mix(bz,z,t)-.018*t*(1-t)];
    };
    web({point,n:settings.n||46,m:settings.m||14,rays,
      color:(u,t,p)=>style(u,t,p),opacity:settings.opacity||.957,flex:settings.flex||.47});
    return point;
  }
  if(id===0){
    median([[.484,.281],[.446,.363],[.375,.427],[.285,.451],[.174,.453],[.058,.439],[-.045,.406],[-.13,.364],[-.213,.347],[-.306,.344],[-.408,.303],[-.484,.236],[-.481,.154],[-.469,.097]],.475,-.467,1,(u,t)=>ramp(warm,t+.035*sin(20*u)));
    median([[-.063,-.29],[-.155,-.315],[-.241,-.301],[-.354,-.271],[-.427,-.23],[-.469,-.172],[-.472,-.096]],-.063,-.455,-1,(u,t)=>ramp(warm,t));
  }else if(id===1){
    median([[.65,.257],[.542,.373],[.355,.474],[.157,.504],[-.03,.491],[-.198,.437],[-.373,.343],[-.503,.238],[-.562,.099]],.652,-.546,1,(u,t)=>ramp(midnight,t));
    median([[.314,-.352],[.147,-.451],[-.067,-.452],[-.25,-.393],[-.444,-.278],[-.543,-.167],[-.549,-.098]],.317,-.53,-1,(u,t)=>ramp(midnight,t));
  }else if(id===2){
    const count=12;
    function spine(u,t) {
      const z=.452-.79*u,[,h,c]=section(plan,z);
      const height=.155+.385*pow(max(0,sin(PI*pow(u,.65))),.8)+.041*cos(27*u);
      const lean=.076+u*.243;
      return [.018*sin(38*u)*t,c+h-.031+t*height,z-t*lean*(.74+.26*t)];
    }
    web({n:66,m:11,rays:count-1,
      point:(u,t)=>spine(u,t*(.38+.44*pow(abs(cos(PI*u*(count-1))),3))),
      color:(u,t)=>tint(0x853d1f,0xffdbb0,.48+.45*sin(42*u+13*t)),opacity:.73,flex:.52});
    for(let i=0;i<count;i++){
      const u=i/(count-1);
      tube(t=>spine(u,t),t=>.001+.019*(1-t),t=>tint(0x6f261a,0xffdfb4,.55+.56*sin(22*t+u*14)),small?3:18,small?3:6,t=>[0,t*.52,0]);
    }
    median([[-.267,.213],[-.442,.315],[-.584,.324],[-.695,.278],[-.708,.173],[-.583,.098]],-.267,-.56,1,(u,t)=>fanSpots(u,t),{opacity:.78,n:41,m:18});
    median([[-.076,-.237],[-.239,-.355],[-.447,-.363],[-.538,-.313],[-.646,-.225],[-.59,-.109]],-.076,-.51,-1,(u,t)=>fanSpots(u,t),{opacity:.78,n:38,m:19});
  }else{
    const idol=(u,t,p)=>{
      const z=p[2]+p[1]*.37;
      if(p[1]>.517)return tint(0xffedc3,0xfffff1,t);
      const band=abs(z+.131);
      let c=tint(0xffbd15,0xfbf7de,smooth(.035,.28,z));
      c=tint(c,0x131d29,smooth(.188,.146,band));
      return tint(c,0xfbf4d1,smooth(.882,.965,t));
    };
    median([[.399,.367],[.33,.512],[.194,.648],[.046,.723],[-.059,.75],[-.112,.728],[-.095,.651],[-.125,.541],[-.209,.464],[-.326,.393],[-.433,.294],[-.523,.197],[-.478,.080]],.401,-.46,1,idol,{n:52});
    const stream=[[0,.553,.228],[0,.687,.116],[.009,.788,-.049],[.014,.819,-.209],[.04,.776,-.406],[.071,.746,-.586],[.048,.786,-.757],[.024,.828,-.886]];
    web({n:36,m:4,rays:8,point:(u,t)=>{
      const [x,y,z]=spline(stream,u),width=.12*(1-u)**1.5+.002;
      return [x,y-width*(1-t),z+.045*t*(1-u)];
    },color:(u,t)=>tint(0xffe9b0,0xfffff4,.26+.65*t),opacity:.94,flex:u=>u*1.92});
    median([[.183,-.427],[.125,-.537],[.014,-.561],[-.124,-.53],[-.311,-.413],[-.454,-.263],[-.500,-.154],[-.47,-.084]],.18,-.457,-1,idol);
  }
  for(const s of [-1,1]){
    // Sculling blades insert just behind the operculum; the lionfish has
    // fingered, striped rays extending past the scalloped translucent fan.
    const giant=id===2, hinge=plan.gill-.084;
    const span=giant?.723:id===0?.202:.163;
    const wingEnd=giant?
      [[-.316,.188],[-.426,.103],[-.482,-.035],[-.460,-.201],[-.354,-.355],[-.190,-.442],[-.031,-.474],[.106,-.425],[.177,-.357]]:
      id===0?[[.002,.028],[-.079,.012],[-.114,-.037],[-.121,-.109],[-.083,-.183],[.005,-.215],[.120,-.202]]:
      id===1?[[-.073,.041],[-.109,.02],[-.060,-.058],[.0,-.125],[.089,-.186],[.201,-.204]]:
      [[-.024,.031],[-.096,.020],[-.092,-.066],[-.033,-.135],[.060,-.196],[.108,-.179]];
    const count=giant?13:14;
    function wing(u,t){
      const by=mix(.024,-.141,u),bz=hinge+.028*sin(u*PI);
      const base=side(bz,by,s,-.011);
      const [z,y]=spline(wingEnd,u),w=span*(.59+.41*sin(PI*(u+.08)))*(1-.13*u);
      return [base[0]+s*(w*t+.057*sin(PI*t)),mix(by,y,t)-.017*sin(PI*t),mix(bz,z,t)-.014*sin(PI*t)];
    }
    web({n:giant?65:34,m:giant?23:15,rays:count,wing:s,point:(u,t)=>wing(u,t*(giant?.831+.124*cos(TAU*count*u):.989+.011*cos(TAU*count*u))),color:(u,t)=>{
      if(id===0)return ramp(warm,t+.032*cos(TAU*u));
      if(id===1)return ramp([[0,0x023597],[.18,0x141f47],[.49,0x101527],[.57,0xeda721],[.86,0xffef51],[1,0xf4ca21]],t);
      if(id===2){
        const spotted=fanSpots(u,t);
        return tint(spotted,0x913221,smooth(.58,.21,t)*.75+.23*sin(28*t-6*u));
      }
      return tint(0xc0af60,0xf1ebce,t);
    },opacity:(u,t)=>giant?.84-.20*t:id===3?.56:.945-.12*t,flex:.43});
    if(giant){
      for(let i=0;i<=count;i++){
        const u=i/count;
        const stripe=t=>tint(0x682519,0xffdeae,smooth(-.25,.32,sin(28*t+u*4.45)));
        tube(t=>wing(u,t),t=>.0012+.013*(1-t),stripe,small?3:17,small?3:5,t=>[s*t*t,t*.43,0]);
      }
    }
    const finishZ=id===3?.037:id===2?-.058:.089;
    const baseZ=hinge+.02;
    const pelvic=(u,t)=>{
      const z=baseZ-.099*u, [w,h,c]=section(plan,z);
      const x=w*(.36+.17*u),y=c-.80*h;
      return [s*(x+.085*t),mix(y,y-(id===2?.191:.14)*(.77+.29*sin(4.63*u)),t),mix(z,finishZ-.168*u,t)-.037*sin(u*PI)*t];
    };
    web({n:16,m:9,rays:7,wing:s*.24,point:pelvic,color:(u,t)=>
      id===0?ramp(warm,t):id===1?ramp(midnight,t):id===2?fanSpots(u,t):tint(0xe5ad21,0x121b26,smooth(.44,.77,t)),opacity:.959,flex:.34});
  }
  return small?[solid.finish()]:[solid.finish(),filmy.finish()];
}
// The travelling curvature wave is evaluated in object space and applied to
// all connected pieces. Its derivative also tilts the normal, so specular
// reflections travel along the flexing peduncle instead of staying frozen.
const vertexRig=`
attribute vec3 aFishRig;
uniform vec4 uFish;   // phase, cruise ratio, turn, ascent
uniform float uWaterClock;
varying vec3 vFishRig;
varying vec3 vFishWorld;
float bendFish(float z){
  float b=clamp((.72-z)*.54,0.,1.06);
  float reach=b*b*(.89+.14*b);
  float amp=(.113+.226*uFish.y)*reach;
  return amp*sin(uFish.x-b*4.57)-reach*.25*uFish.z+.014*sin(uFish.x-.85)*(1.-b);
}
`;
const moveVertex=`
vFishRig=aFishRig;
float tail=clamp((.45-position.z)*.63,0.,1.);
float stroke=sin(uFish.x*.76+position.z*3.8+position.y*1.74);
float fan=sin(uFish.x*1.37+position.z*6.8+position.y*4.7);
float fanning=abs(aFishRig.x);
float flex=aFishRig.y;
transformed.x+=bendFish(position.z)+aFishRig.x*(stroke*.082-.041*uFish.y)
              +flex*.023*fan;
transformed.y+=tail*tail*(.024*sin(uFish.x-2.)-.11*uFish.w)+fanning*(.044*stroke+.013*fan);
transformed.z+=tail*tail*(.019+.052*uFish.y)*(.5+.5*cos(uFish.x*2.-tail*7.8))
              +fanning*.026*stroke;
vFishWorld=(modelMatrix*vec4(transformed,1.)).xyz;
`;
const fragHeader=`
uniform float uWaterClock;
varying vec3 vFishRig;
varying vec3 vFishWorld;
`;
const fishColor=`
float fishBody=1.-step(.45,abs(vFishRig.z-1.));
float fishEye=1.-step(.45,abs(vFishRig.z-2.));
float fishFlash=1.-step(.45,abs(vFishRig.z-3.));
float fishWing=step(3.51,vFishRig.z);
vec4 fishTex=texture2D(map,vMapUv);
diffuseColor.rgb*=mix(vec3(1.),fishTex.rgb,fishBody);
if(fishWing>.5){
  float radial=vMapUv.x+.035*sin(vMapUv.y*7.+vMapUv.x*.75);
  float converge=clamp(1.-fwidth(radial)*1.64,0.,1.);
  float rib=pow(max(0.,cos(6.2831853*radial)),6.);
  float fork=.5+.5*cos(radial*12.5663706);
  diffuseColor.rgb*=1.+converge*(rib*.22+fork*.075-.093);
  diffuseColor.rgb+=vec3(.066,.066,.042)*rib*converge;
}
`;
const relief=`
float micro=fishTex.a;
vec3 posDx=dFdx(-vViewPosition),posDy=dFdy(-vViewPosition);
vec3 tangentY=cross(posDy,normal),tangentX=cross(normal,posDx);
float det=dot(posDx,tangentY);
vec3 grad=dFdx(micro)*tangentY+dFdy(micro)*tangentX;
normal=normalize(normal-sign(det)*grad*(.00081*fishBody/max(abs(det),.00000001)));
`;
const optical=`
float grazing=1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.);
float glimmer=pow(grazing,3.1);
float sX=vFishWorld.x+.35*vFishWorld.y;
float sZ=vFishWorld.z-.32*vFishWorld.y;
float waterA=sin(sX*5.3+sZ*2.1+sin(sZ*4.+uWaterClock*.64)*1.43+uWaterClock*.85);
float waterB=sin(sZ*6.1-sX*.7+sin(sX*4.7-uWaterClock*.51)*1.5-uWaterClock*.49);
float sunWeb=smoothstep(.771,.991,waterA*.52+waterB*.48);
outgoingLight*=1.+sunWeb*.23;
outgoingLight+=diffuseColor.rgb*(.106+.081*fishWing)+fishFlash*vec3(1.8,2.0,2.1);
outgoingLight+=vec3(.18,.36,.42)*glimmer*(.17+.23*fishBody+.25*fishEye);
`;
function material(T,tex,uniforms,fin,small){
  const m=new T.MeshStandardMaterial({map:tex,vertexColors:true,side:T.DoubleSide,roughness:fin?.57:.49,metalness:.035,
    transparent:fin,depthWrite:!fin});
  m.forceSinglePass=true;
  m.customProgramCacheKey=()=>small?'reef-school-v2':'reef-hero-v2';
  m.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,uniforms);
    shader.vertexShader=vertexRig+shader.vertexShader
      .replace('#include <beginnormal_vertex>','#include <beginnormal_vertex>\nobjectNormal.z-=objectNormal.x*(bendFish(position.z+.008)-bendFish(position.z-.008))*62.5;')
      .replace('#include <begin_vertex>','#include <begin_vertex>\n'+moveVertex);
    shader.fragmentShader=fragHeader+shader.fragmentShader
      .replace('#include <map_fragment>',fishColor)
      .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor,.178,fishEye);')
      .replace('#include <normal_fragment_maps>','#include <normal_fragment_maps>\n'+(small?'':relief))
      .replace('#include <opaque_fragment>',(small?'outgoingLight+=diffuseColor.rgb*.136;':optical)+'\n#include <opaque_fragment>');
  };
  return m;
}
const libraries=new WeakMap();
let serial=0;
function spawn(T,value,small){
  const id=limit(Number(value)|0,0,3);
  const entry=entryFor(T,id);
  entry.advance();
  const geoKey=small?'school':'hero',geometries=entry[geoKey]??=makeGeometry(T,id,small);
  const root=new T.Group();root.name=FISH_SPECIES[id].name;
  const state=new T.Vector4(((serial++*.61803398875)%1)*TAU,0,0,0);
  const uniforms={uFish:{value:state},uWaterClock:{value:0}};
  const materials=[];
  geometries.forEach((geo,i)=>{
    const mat=material(T,entry.tex,uniforms,i>0,small);
    const child=new T.Mesh(geo,mat);child.name=i?'Fin membranes':'Body';child.renderOrder=i?2:0;
    materials.push(mat);root.add(child);
  });
  const rate=[1.01,1.04,.76,.89][id];
  let elapsed=0;
  function update(dt,speed,t,options={}){
    dt=limit(Number(dt)||0,0,.12);
    elapsed+=dt;
    const time=Number.isFinite(t)?t:elapsed;
    const target=limit((Math.abs(speed)||0)/11);
    state.y+=(target-state.y)*(1-exp(-6.75*dt));
    state.z+=(limit(Number(options.turn)||0,-1,1)-state.z)*(1-exp(-8.2*dt));
    state.w+=(limit(Number(options.pitch)||0,-1,1)-state.w)*(1-exp(-5.7*dt));
    state.x+=dt*rate*(3.78+11.49*state.y+.46*sin(time*1.2)+.49*abs(state.z));
    // 100 whole cycles avoid losing floating-point phase precision in long sessions.
    if(state.x>TAU*100)state.x-=TAU*100;
    uniforms.uWaterClock.value=time;
  }
  function dispose(){
    root.removeFromParent();
    for(const m of materials)m.dispose();
    root.clear();
  }
  return {root,update,dispose};
}
export function makeFish(THREE,species=0){return spawn(THREE,species,false)}
export function makeSchoolFish(THREE,species=0){return spawn(THREE,species,true)}
