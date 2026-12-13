import {refineFish} from "./reef-fidelity.mjs?v=33";
import {dermisGLSL} from "./skin.mjs?v=25";
// Reef fish. Measured in game metres; forward +Z, dorsal +Y.
// One shared loft and albedo/relief map per species and LOD. The caller owns
// the root transform; only the skin and fin membranes move in the shader.
import {makeDiodon,DIODON_LENGTH,prewarmDiodon} from "./diodon.mjs?v=45";
import {makePiranha} from "./piranha.mjs?v=39";
import {makeEel} from "./eel.mjs?v=36";
import {makeMako} from "./predator.mjs?v=36";
import {makeSailfish} from "./sailfish.mjs?v=36";
import {makeWhaleShark} from "./whale.mjs?v=36";

export const FISH_SPECIES = Object.freeze([
  {id:0, name:'Рыба-клоун',     color:'#ff7622', length:.35, latin:'Amphiprion ocellaris'},
  {id:1, name:'Голубой хирург', color:'#3586ff', length:.55, latin:'Paracanthurus hepatus'},
  {id:2, name:'Крылатка',        color:'#c55c38', length:.62, latin:'Pterois volitans'},
  {id:3, name:'Мавританский идол', color:'#ffcc32', length:.48, latin:'Zanclus cornutus'},
  {id:4, name:'Рифовая акула', color:'#8fa7b2', length:3.51, latin:'Carcharhinus melanopterus'},
  {id:5, name:'Синепятнистый скат', color:'#39caff', length:2.51, latin:'Taeniura lymma'},
  {id:6, name:'Рыба-попугай', color:'#39dcaf', length:2.31, latin:'Scarus quoyi'},
  {id:7, name:'Жёлтый кузовок', color:'#ffce26', length:.35, latin:'Ostracion cubicus'},
  {id:8, name:'Акула-мако', color:'#538cc5', length:4.80, latin:'Isurus oxyrinchus'},
  {id:9, name:'Китовая акула', color:'#7aa6b0', length:10, latin:'Rhincodon typus'},
  {id:10, name:'Парусник', color:'#2fa8cf', length:3.20, latin:'Istiophorus platypterus'},
  {id:11, name:'Электрический угорь', color:'#daa45f', length:2.25, latin:'Electrophorus electricus'},
  {id:12,name:'Краснобрюхая пиранья',color:'#d96849',length:.31,latin:'Pygocentrus nattereri'},
  {id:13,name:'Рыба-ёж',color:'#c9a773',length:DIODON_LENGTH,latin:'Diodon holocanthus'}
].map(Object.freeze));

// Total rest length in authoring units, from the tip of the caudal fin
// to the lips. LODs differ slightly at both ends. Keep their skin, jaws,
// animation and rest-space wound coordinates in the original rig frame,
// and put the metre conversion on each mesh, *not* on the actor's root:
// network growth and the prey lifecycle both own the latter.
// These are unscaled geometry extents. Both LODs take their final length
// from FISH_SPECIES; leave artist-authored proportions and animation intact.
const heroExtent=[1.89553708,2.16132766,2.14700282,1.95374137,0,0,0,1.60323000];
const schoolExtent=[1.88200003,2.15099996,2.13399994,1.94293892,0,0,0,1.59567577];
export function fishRigScale(id,school=false){
  const nominal=(school?schoolExtent:heroExtent)[id];
  return nominal?FISH_SPECIES[id].length/nominal:1;
}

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
  if(id===6)return quoyPigment(z,y,dust);
  const wing=abs(y),f=z+.0027*sin(y*74+sin(z*53))+.0015*dust;
  if(id===0){
    let c=paint(0xe47b26,0xd24a15,smooth(-.21,.17,y));
    c=paint(c,0x9e3821,smooth(.15,.39,y)*.68);
    c=paint(c,0xeeb66b,smooth(-.15,-.36,y)*.75);
    c=paint(c,0xdf8636,smooth(.52,.84,z)*.66);
    const head=.418+.045*sin(7.4*y+.35)+.014*cos(15*y-.3);
    const middle=-.125+.118*gauss((y-.010)*10)+.028*sin(y*8);
    const m=min(abs(f-head)-(.070+.016*sin(14*y)),abs(f-middle)-(.083+.024*gauss(y*11)),abs(f+.486-y*.28)-.046);
    c=paint(c,0x201c27,smooth(.028,.009,m));
    const pale=paint(0xece7d9,0x9baeb1,smooth(.015,.34,wing)*.75);
    c=paint(c,pale,smooth(.004,-.004,m));
    return c;
  }
  if(id===1){
    let c=paint(0x264fba,0x1877cf,smooth(-.32,.19,y));
    c=paint(c,0x689cc4,smooth(-.15,-.45,y)*.68);
    const neck=.13+.14*gauss((z-.12)*3.15)+.027*sin(6*z);
    const lower=-.011+.113*smooth(.14,.63,z)-.082*gauss((z+.24)*4.0);
    const top=neck-.176*smooth(.362,.63,z)-.205*smooth(-.17,-.62,z);
    const shape=min(y-lower,top-y,.58-f);
    const loop=(1-pow((f-.036)/.284,2)-pow((y-.104-.032*sin(4*z))/.087,2))*.042;
    const stripe=.052-abs(y-.114-.057*gauss((z-.401)*6)+.032*smooth(.645,.77,z));
    const chain=curveJoin(shape,min(stripe,f-.24,.715-f),.072);
    const line=min(-loop,curveJoin(chain,min(.067-abs(y+.033),-.186-f),.066));
    c=paint(c,0x07152f,smooth(-.008,.008,line));
    c=paint(c,0x172541,smooth(.253,.400,y)*.63);
    const wedge=-.365-f-(abs(y-.004)*2.75);
    return paint(c,0xeaba2f,smooth(-.008,.010,wedge));
  }
  if(id===2){
    const lean=f-.29*y-.041*sin(9*y+2*f)-.115*sin(9*y-.9)*smooth(.374,.84,z);
    const cadence=(lean+.87)*5.2+.135*sin(17.4*lean)+.031*sin(58*y+z*9);
    const wave=abs(cadence-floor(cadence)-.5);
    const margin=wave-.205-.047*cos(15*z+.8)-.02*sin(22*y);
    let c=paint(0xd7a77e,0xedcfb5,smooth(.14,-.263,y));
    c=paint(c,0xb45a34,smooth(.114,.078,abs(margin-.129))*smooth(.038,.063,margin));
    c=paint(c,0x683828,smooth(.028,-.002,margin));
    c=paint(c,0x8f4c39,smooth(-.037,-.102,margin)*(.64+.19*sin(y*20+z*57)));
    c=paint(c,0x531f22,smooth(.09,.315,y)*.23);
    const fleck=sin(64*z+2.3*sin(y*18))*sin(65*y+4*sin(z*31));
    return paint(c,0xffebcc,smooth(.88,.99,fleck)*.46);
  }
  let c=paint(0xeaeadf,0x9aabaf,smooth(.114,.46,wing)*.60);
  const front=f-.502-.116*sin(5*y-.14)+.009*sin(13*y);
  const back=f+.126+.214*y+.071*sin(y*4.1);
  const dark=min(abs(front)-(.074+.019*cos(11*y)),abs(back)-(.126+.058*cos(6.5*y)));
  c=paint(c,0xd5a82c,smooth(-.006,.007,back-.083+.011*sin(y*19))*smooth(.280,.266,f-.14*y)*smooth(.381,.12,y));
  c=paint(c,0xd0aa31,smooth(-.32,-.417,f)*.91);
  c=paint(c,0x171d2b,smooth(.005,-.006,dark));
  c=paint(c,0xcf922a,smooth(.093,.070,Math.hypot(z-.731,(y+.075)*1.12)));
  return paint(c,0x151522,smooth(.872,.879,z+.15*y));
}
// Tapered cheek creases, lateral-line pores and scale pigments are baked
// into the shared antialiased surface map; they do not flicker at a distance.
const fine=x=>{const q=x*x;return q>10.?0.:1./(1.+q*(1.+q*(.5+q*(.16667+.056*q))))};
const eyeFalloff=[0x894023,0x162b5f,0x663328,0x21212c];
const glintTint=[0xffdfa0,0x83d8fe,0xffedbd,0xffeabf];
// Scarus quoyi: tall forehead, broad grinding plates and stocky peduncle.
const quoy={eye:[.727,.137,.073],iris:[0x257874,0xf8a153],gill:.456,scale:.052,
  profile:[[-.766,.001,.003,.018],[-.748,.048,.08,.018],[-.683,.066,.105,.023],
    [-.562,.082,.135,.018],[-.417,.115,.209,.018],[-.229,.167,.275,.009],
    [-.032,.214,.315,.003],[.211,.239,.351,.007],[.406,.249,.353,.009],
    [.575,.243,.331,.007],[.712,.222,.301,-.004],[.828,.194,.26,-.026],
    [.923,.166,.207,-.044],[1.003,.135,.137,-.072],[1.052,.100,.091,-.094],
    [1.077,.053,.054,-.101],[1.082,.002,.001,-.105]]};
// Large chevron-edged scales, turquoise streaks around the mouth and eye,
// and an unscaled cheek. Pigment and relief share the same curved lattice.
function quoyPigment(z,y,dust){
  const k=y+.005*sin(z*12+13*y)+.0015*dust;
  let c=paint(0x396278,0x369985,smooth(.32,.003,k));
  c=paint(c,0x7a9a92,smooth(.14,-.12,k)*.58);
  c=paint(c,0xa57482,smooth(-.092,-.365,k)*.83);
  c=paint(c,0x3a5668,smooth(.16,.341,k)*.55);
  c=paint(c,0x1e847c,smooth(-.46,-.77,z));
  const g=.454+.128*(k*2.7)**2+.004*sin(40*k);
  const face=smooth(g-.048,g+.042,z);
  if(face>0){
    let cheek=paint(0x279d83,0x4d586e,smooth(-.012,.27,k));
    cheek=paint(cheek,0xa77883,smooth(-.14,-.32,k));
    const stripe=k+.175-.045*sin(8.5*z-1.77)-.016*sin(24*z-4.82);
    const jaw=smooth(.032,.008,abs(stripe))*.89;
    const cheekband=k-.013-.058*sin(9*z-.96)+.19*(z-.55);
    const brow=k-.146-.037*sin(11*z+1.29)+.64*(z-.69);
    const arc=k-.21+.5*(z-.688);
    const ribbon=min(abs(cheekband)-.016,abs(brow)-.018,abs(arc)-.013,abs(stripe+.064)-.013);
    cheek=paint(cheek,0x564977,smooth(.023,-.01,ribbon)*.72);
    cheek=paint(cheek,0xb4566d,smooth(.006,-.007,ribbon));
    cheek=paint(cheek,0xd19375,smooth(-.009,-.018,ribbon)*.66);
    const ear=fine((z-g-.039)*11)*fine((k-.145)*6.4);
    cheek=paint(cheek,0xc58253,.65*ear);
    cheek=paint(cheek,0x60bfa7,jaw);
    const orbit=Math.hypot(z-.727,k-.137);
    cheek=paint(cheek,0x214b65,smooth(.107,.067,orbit));
    cheek=paint(cheek,0x77af9b,fine((orbit-.096)*115)*.52);
    const beak=Math.hypot(z-1.078,(k+.102)*.84);
    cheek=paint(cheek,0x168279,smooth(.176,.103,beak));
    cheek=paint(cheek,0x52ab91,smooth(.114,.101,beak));
    c=paint(c,cheek,face);
  }
  return c;
}
const rayPlan={profile:[
  [-.622,.001,0,0],[-.60,.138,0,0],[-.55,.317,0,0],[-.452,.583,0,0],
  [-.318,.826,0,0],[-.159,.978,0,0],[0,1.024,0,0],[.137,.992,0,0],
  [.274,.886,0,0],[.443,.704,0,0],[.621,.515,0,0],[.764,.319,0,0],
  [.822,.178,0,0],[.849,.049,0,0],[.851,.001,0,0]
]};
const boxPlan={profile:[
  [-.482,.001,.002,.014],[-.475,.046,.041,.015],[-.433,.052,.054,.013],
  [-.374,.054,.061,.009],[-.293,.079,.093,.002],[-.219,.153,.169,-.019],
  [-.133,.204,.226,-.039],[-.034,.244,.264,-.048],[.117,.273,.294,-.048],
  [.25,.275,.299,-.044],[.378,.261,.292,-.042],[.469,.239,.265,-.057],
  [.561,.198,.206,-.093],[.618,.159,.158,-.136],[.678,.099,.102,-.177],
  [.718,.069,.061,-.185],[.738,.047,.039,-.185],[.743,.001,.001,-.186]
]};
// Spots are centred in a jittered triangular lattice, then rasterized
// in tiles. This keeps them separated and lets small specks resolve under
// magnification without evaluating the whole field at each texel.
function spotLattice(step,isRay){
  const cells=new Map(),d=step*.897;
  for(let v=-10;v<=10;v++)for(let u=-10;u<=10;u++){
    const x=(u+.4*(v&1)+.71*(noise(u,77+v)-.5))*step;
    const y=(v+.64*(noise(u,200+v)-.5))*d;
    const sz=noise(u+11,91+v);
    if(isRay){
      if(abs(x)<.21&&y>.335&&y<.676 || abs(x)>min(section(rayPlan,y-.036)[0],section(rayPlan,y+.036)[0])-.052)continue;
    }else{
      if(Math.hypot(x-.501,y-.139)<.114 || x>.623 || x<-.251)continue;
    }
    const r=isRay?.011+.043*sz**1.17:.011+.024*sz;
    for(let i=u-1;i<=u+1;i++)for(let j=v-1;j<=v+1;j++){
      const key=i+j*64;
      if(!cells.has(key))cells.set(key,[]);
      cells.get(key).push([x,y,1/(r*r)]);
    }
  }
  return (x,y)=>{
    const local=cells.get(floor(x/step+.5)+64*floor(y/d+.5));
    if(!local)return 3;
    let dist=9;
    for(let n=0;n<local.length;n++){
      const p=local[n],dx=p[0]-x,dy=p[1]-y;
      dist=min(dist,(dx*dx+dy*dy)*p[2]);
    }
    return sqrt(dist);
  };
}
function spottedSkin(T,id){
  const ray=id===5,w=ray?832:560,h=ray?608:456;
  const data=new Uint8Array(w*h*4),spots=spotLattice(ray?.154:.131,ray);
  const tex=new T.DataTexture(data,w,h,T.RGBAFormat,T.UnsignedByteType);
  tex.name=FISH_SPECIES[id].latin+' • ocelli & dermal relief';
  tex.colorSpace=T.SRGBColorSpace;tex.generateMipmaps=true;
  tex.magFilter=T.LinearFilter;tex.minFilter=T.LinearMipmapLinearFilter;tex.anisotropy=4;
  let column=0;
  function stripe(i){
    const x=ray?mix(-1.04,1.04,(i+.5)/w):mix(-.482,.743,(i+.5)/w);
    for(let j=0;j<h;j++){
      const y=ray?mix(-.633,.865,(j+.5)/h):mix(-.456,.456,(j+.5)/h);
      const grain=noise(i,j)-.5,fleck=noise(i>>1,j>>1)-.5;
      const warp=sin(27*x+22*y)*sin(33*y-14*x);
      const dot=spots(x,y)+.014*grain+.022*sin(63*x+.96*sin(28*y))+.021*warp;
      let c,k,relief;
      if(ray){
        const edge=abs(x),spine=fine(x*5.1);
        const band=fine((edge-.139-.105*gauss(y*3))*26);
        const speck=smooth(.84,.999,noise(i>>1,j>>2))*.074;
        c=paint(0xb48e61,0x6f5239,.235+.315*spine+.19*warp+.158*sin(x*9-y*7));
        const channels=sin(28*x+3.17*sin(7.3*y+1.04*sin(3.42*x)))*sin(23*y+1.2*sin(7*x));
        c=paint(c,0x765933,.113*smooth(.502,1.,channels));
        c=paint(c,0xc3ad76,smooth(.589,1.05,edge)*.65);
        c=paint(c,0x917040,.42*band);
        c=paint(c,0xc9ad79,smooth(1.54,1.16,dot)*.22);
        c=paint(c,0x244985,smooth(1.071,.921,dot));
        c=paint(c,0x216fc2,smooth(.994,.721,dot));
        c=paint(c,0x45aed8,smooth(.892,.24,dot)*(.65+.24*warp));
        const streak=abs(x)-(.072+.29*(y+.574));
        c=paint(c,0x0fb7e5,fine(streak*91)*smooth(-.285,-.586,y)*.825);
        const lines=sin(edge*75+103*y+1.9*sin(x*7-y*3.5));
        const nerve=sin(31.*edge-17*y+.83*sin(10*y+4*edge));
        const membrane=fine(nerve*3.7)*smooth(.17,.81,edge);
        const clusters=smooth(.12,.74,sin(29*x+sin(y*17))*sin(25*y-x*23));
        const rim=fine((dot-.91)*15),blueTissue=smooth(1.05,.67,dot);
        // Bands of cartilage fan out to the wing margin, underneath the
        // ocelli. Pigment in the blue rings varies independently of the sand.
        const web=smooth(.17,.82,edge)*(1-.71*blueTissue);
        const spoke=sin(91*y-17*x*x+12*edge*y+.31*warp);
        const cords=fine((spoke-.85)*4.6)*web;
        c=paint(c,0x74b3d3,(.067*rim+.37*clusters)*blueTissue*(.65+.35*warp));
        c=paint(c,0x104499,.39*fine((dot-.885)*12)*(.55+.45*channels));
        c=paint(c,0x896232,.21*cords+.28*spine*(1-blueTissue));
        c=paint(c,0xa9784c,clusters*smooth(.98,1.32,dot)*.21);
        c=paint(c,0xe9c98f,.21*membrane*smooth(.97,1.4,dot));
        k=1+.068*grain+.061*fleck+.063*warp+.032*lines*web+.043*spoke*web-speck;
        relief=.49+.094*grain+.063*fleck+.051*spoke*web-.056*cords+.009*rim+.077*membrane;
      }else{
        // Hexagonal scutes in a staggered array, with a raised pale bevel.
        const b=(y+.007*sin(15*x))/.0508,a=(x+.016*y*y)/.0586;
        let jb=floor(b),ja=floor(a+.5*(jb&1));
        let dx=abs(a+.5*(jb&1)-ja-.5),dy=abs(b-jb-.5);
        // At the point of a hex, the nearest plate belongs to the next
        // row. Follow it across the boundary instead of clipping it flat.
        if(.5*dx+.75*dy>.5){
          jb+=b>jb+.5?1:-1;ja=floor(a+.5*(jb&1));
          dx=.5-dx;dy=1-dy;
        }
        const edge=max(dx,.5*dx+.75*dy);
        const chisel=fine((edge-.5)*34),lip=fine((edge-.439)*31);
        const row=noise(ja,jb)-.5;
        const pores=smooth(.865,.99,noise(i>>1,j>>1))*(1-smooth(.28,.467,edge));
        c=paint(0xd59928,0xf0c94b,smooth(-.36,.24,y));
        c=paint(c,0xc57831,.42*smooth(.339,.70,x));
        c=paint(c,0xf0d789,smooth(-.296,-.455,y));
        c=paint(c,0xf3c537,smooth(-.183,-.36,x));
        c=paint(c,0xe4cc70,smooth(1.35,1.08,dot)*.45);
        c=paint(c,0x936334,smooth(1.17,.91,dot));
        c=paint(c,0x161b28,smooth(1.024,.76,dot));
        c=paint(c,0x152023,smooth(.71,.26,dot));
        const armor=smooth(-.262,-.128,x)*smooth(.638,.406,x);
        c=paint(c,0xc5751f,armor*(.16*chisel+.14*pores)*smooth(.89,1.2,dot));
        c=paint(c,0xfff4a7,armor*.14*lip*smooth(.89,1.2,dot));
        k=1+.045*grain+.024*fleck+.032*warp+(.092*row-.075*chisel+.044*lip)*armor;
        relief=.51+.068*grain+(.133*row-.224*chisel+.146*lip-.121*pores)*armor;
      }
      const offset=4*(i+j*w);
      data[offset]=limit((c>>16)*k+.5,0,255);
      data[offset+1]=limit((c>>8&255)*k+.5,0,255);
      data[offset+2]=limit((c&255)*k+.5,0,255);
      data[offset+3]=limit(relief*255,0,255);
    }
  }
  return {tex,get ready(){return column===w},advance(n=w){
    if(column===w)return;
    const last=min(w,column+n);
    while(column<last)stripe(column++);
    if(column===w)tex.needsUpdate=true;
  }};
}

function prepareSkin(T,id) {
  if(id===4)return blacktipSkin(T);
  if(id===5||id===7)return spottedSkin(T,id);
  const plan=id===6?quoy:plans[id], w=768,h=480, data=new Uint8Array(w*h*4),z0=plan.profile[0][0],z1=plan.profile.at(-1)[0];
  // Only the parrotfish has broad, highly visible overlapping plates.
  const pitch=plan.scale*([.68,.55,.52,.57][id]??.93);
  const strength=[.39,.31,.33,.29][id]??.48;
  let column=0;
  function paintColumn(x){
    const z=mix(z0,z1,(x+.5)/w);
    const scaleArea=smooth(plan.gill+.07,plan.gill-.04,z)*smooth(z0,z0+.12,z);
    const outline=id===6?section(plan,z):null;
    const lateral=.032+.045*sin(4*z+.9);
    const [ez,ey,er]=plan.eye,face=smooth(plan.gill-.06,ez,z),ridge=gauss((z-plan.gill+.021)*31);
    const arange=(z-ez)/er, fold=gauss((z-plan.gill+.091)*17);
    const cPlate=id===6?0x29565e:eyeFalloff[id],glint=id===6?0x78efd0:glintTint[id];
    const cheekY=ey-.104+.029*sin(z*11.7), chevron=gauss((z-plan.gill-.021)*19);
    for(let y0=0;y0<h;y0++){
      const y=1.2*((y0+.5)/h-.5),salt=noise(x,y0)-.5;
      const gain=outline?scaleArea*smooth(.996,.746,abs((y-outline[2])/(outline[1]||1))):scaleArea;
      const v=(y-lateral*.54+.0073*sin(z*11.8+12.*y)+.0061*sin(y*15.-z*5.6))/pitch, row=floor(v),oy=v-row-.5;
      const u=(z+.045*gauss(z*6)-.26*y*y+.006*cos(y*28.)+.009*sin(15*z+6*y))*0.82/pitch+.5*(row&1),col=floor(u),ox=u-col;
      const seam=ox+(.75+.32*noise(col,row))*oy*oy+.027*salt,dist=seam-floor(seam);
      const groove=smooth(.805,.96,dist),flake=smooth(.0,.16,dist)*smooth(.57,.13,dist);
      const cell=noise(col,row)-.5, side=smooth(.014,.004,abs(y-lateral));
      const crown=fine((dist-.185)*8.2)*smooth(.51,.32,abs(oy)),edge=fine((dist-.89)*25.);
      // Pigment, shadows and surface relief follow ONE overlapping scale
      // lattice. The exposed growth rim catches light; the near edge
      // tucks under the preceding scale. Do not cover the smooth cheek.
      const mantle=gain*smooth(.508,.31,abs(oy));
      const curl=fine((dist-.086-.019*cell)*20)*mantle;
      const barb=fine((dist-.94)*18)*mantle;
      const sheen=mantle*fine((dist-.3)*3.4)*(.5+cell);
      const bead=fine((dist-.293)*16)*fine(oy*6.8)*gain;
      const pit=fine((y-lateral)*180)*smooth(.56,.99,sin(175*z))*gain;
      const freckle=(noise(x>>1,y0>>1)-.5)*.86+.25*salt;
      let relief=(.29*flake-.325*groove+.21*cell-.168*side+.065*crown-.088*edge)*gain-.14*pit;
      relief=(relief+.106*curl-.087*barb+.052*sheen)*strength;
      let base=albedo(id,z,y,salt);
      const nacre=id===6?0x9afad4:glint;
      base=paint(base,nacre,(.104*curl+.042*sheen)*(.88+.38*cell)*strength);
      if(id===6){
        const ring=smooth(.594,.895,dist)*smooth(.999,.931,dist);
        const center=fine((dist-.474)*4.8)*fine(oy*2.69);
        const scaleEdge=gain*smooth(.498,.286,abs(oy));
        const cap=fine(oy*4.9)*fine((dist-.641)*15);
        base=paint(base,0x713e5b,scaleEdge*ring*(.34+.23*cell));
        base=paint(base,0xc6847d,scaleEdge*smooth(.871,.999,dist)*(.61+.25*cell));
        base=paint(base,0x83b9a9,gain*center*.23);
        base=paint(base,0xccac86,gain*cap*.15);
        base=paint(base,0x507990,gain*side*.5);
        relief=relief*smooth(.56,.264,abs(oy))+gain*(.039*center-.038*ring);
      }
      const wave=sin(42*z+16*y)*sin(50*y-42*z);
      const panel=fine((y+0.052)*7.1);
      const temporal=fine((y-ey+.022)*13.2);
      let shade=1+.198*relief+.032*salt+.023*wave+.086*cell*gain
        +.043*crown*gain+.019*freckle-.20*pit-.16*panel*fold-.083*ridge*panel
        +(.041*curl-.071*barb)*strength;
      if(face>.001){
        const orbital=sqrt(arange*arange+((y-ey)/er)**2);
        const grade=fine((orbital-1.04)*2.35),waterline=fine((orbital-1.22)*8.6);
        base=paint(base,cPlate,.43*grade);
        base=paint(base,glint,.104*waterline*smooth(ey-.076,ey+.038,y));
        const fold=fine((orbital-1.31)*21)*face;
        relief+=.066*waterline-.134*fold;
        shade+=.054*waterline-.055*fold;
        const dots=smooth(.922,.995,noise(x>>2,y0>>2))*(.54+.41*sin(35*y+24*z));
        const patch=face*fine((y-cheekY)*7.3);
        shade+=patch*(.070*freckle-.11*dots);
        if(id===1||id===2){
          const script=sin(83*y+sin(z*34)+6.1*z)*sin(87*z+sin(y*17.7));
          base=paint(base,id===1?0x3ce1fc:0xfde1b9,patch*smooth(.78,.99,script)*.54);
        }else if(id===0){
          base=paint(base,0xffbd66,patch*smooth(.841,.999,sin((y-.28*z)*128)+.25*freckle)*.127);
        }else{
          base=paint(base,0xf3c771,patch*smooth(.90,.995,sin((y-.34*z)*164))*.134);
        }
      }
      if(cell>.04)base=paint(base,id===1?0x8fcaff:id===2?0xfde9bb:0xffe8ad,bead*(.121+.076*cell));
      const bars=.40*fine((y-lateral+.006)*211.)*gain;
      shade+=bars*(.12+.08*cell);
      relief+=.078*bars+.022*chevron*temporal;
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
export function prewarmFish(THREE,species=0,small=false){
  const id=limit(Number(species)|0,0,FISH_SPECIES.length-1);
  if(id===13)return prewarmDiodon(THREE,small);
  if(id>=8)return Promise.resolve();
  const skin=entryFor(THREE,id);
  const geoKey=small?"school":"hero",taskKey=small?"schoolTask":"task";
  if(skin[geoKey])return Promise.resolve();
  return skin[taskKey]??=new Promise((resolve,reject)=>{
    function step(){
      try{
        if(skin.ready){
          skin[geoKey]??=makeGeometry(THREE,id,small);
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
// Carcharhinus melanopterus. Fractional flank coordinates follow the curved
// body, so the countershading and the fine denticles taper with the tail.
const blacktip={profile:[
  [-1.147,.001,.002,.070],[-1.13,.019,.030,.062],[-1.095,.043,.054,.047],
  [-1.034,.070,.079,.031],[-.933,.075,.086,.022],[-.81,.078,.091,.018],
  [-.71,.09,.094,.014],[-.56,.107,.119,.008],[-.37,.135,.149,.006],
  [-.14,.168,.185,.004],[.091,.192,.204,.009],[.39,.222,.238,.017],
  [.597,.237,.245,.012],[.77,.244,.237,.005],[.945,.233,.221,-.004],
  [1.12,.222,.194,-.009],[1.25,.211,.170,-.016],[1.343,.189,.153,-.015],
  [1.417,.177,.125,-.015],[1.50,.152,.094,-.011],[1.557,.139,.081,-.009],
  [1.605,.124,.07,-.005],[1.669,.102,.054,-.005],[1.73,.062,.031,-.005],
  [1.747,.026,.013,-.008],[1.754,.0001,.0002,-.009]
]};
function blacktipSkin(T){
  const w=1024,h=256,data=new Uint8Array(w*h*4);
  const tex=new T.DataTexture(data,w,h,T.RGBAFormat,T.UnsignedByteType);
  tex.name='Blacktip • countershade & dermal denticles';
  tex.colorSpace=T.SRGBColorSpace;tex.generateMipmaps=true;
  tex.magFilter=T.LinearFilter;tex.minFilter=T.LinearMipmapLinearFilter;tex.anisotropy=4;
  let column=0;
  const z0=blacktip.profile[0][0],z1=blacktip.profile.at(-1)[0];
  function stripe(x){
    const z=mix(z0,z1,(x+.5)/w);
    const line=-.207+.054*sin(z*3.8)+.118*gauss((z-.038)*3.6)+.073*gauss((z-1.54)*7)+.102*gauss((z+.9)*5);
    const lateral=.133-.046*sin(z*4.5)-.071*gauss((z-.79)*4.2);
    const shade=gauss((z-.773)*13),nose=smooth(1.26,1.58,z);
    const mask=smooth(-1.08,-.49,z)*smooth(1.47,1.035,z);
    const peduncle=gauss((z+.91)*5.25),ridge=gauss((z-.236)*3.88);
    const behind=gauss((z-1.16)*10.6),poral=gauss((z-1.595)*10.3);
    const gutter=gauss((z-1.323)*10.56),crest=gauss((z-1.364)*18.5);
    const marking=gauss((z+.468)*6.6),fore=gauss((z-1.468)*9.67);
    const jut=gauss((z-.5)*9.83),fray=gauss((z-.506)*25.3);
    for(let j=0;j<h;j++){
      const t=-1+2*(j+.5)/h,salt=noise(x,j)-.5;
      const grain=(sin(186*z+sin(43*t)*2.1)*sin(56*t+sin(41*z)))*.16+salt;
      const mottling=(sin(z*33+2.04*sin(9*t+z*7.4))*sin(22*t+z*13.8)+.57*sin(19*t+z*39.3))*.5;
      const seam=line+.007*mottling+.008*grain+.011*sin(29*z);
      const band=gauss((t-lateral)*75)*smooth(1.15,.51,z)*smooth(-1.11,-.87,z);
      const dorsum=paint(0x839699,0x454c4e,smooth(-.15,.82,t));
      let c=paint(dorsum,0x6b6551,.49*smooth(.15,.89,t)+.13*mottling);
      c=paint(c,0x3e504f,.15*shade*gauss((t+.27)*3.9));
      c=paint(c,0xe6e9e2,.34*smooth(seam+.17,seam-.007,t));
      c=paint(c,0xdee4da,smooth(seam+.033,seam-.065,t)*.98);
      const barb=fine((t+.61+.14*cos(z*4))*6.4)*smooth(.69,.541,z)*smooth(.05,.47,z);
      c=paint(c,0x97a6a7,.34*barb);
      c=paint(c,0x748a92,.87*smooth(-.804,-1.145,z));
      // Sensory pores become visible by the tip of the snout.
      const pore=nose*smooth(.935,.998,noise(x>>1,j>>1))*smooth(.77,.56,abs(t));
      // A broken silver sensory line, darker caudal keel, pale net of
      // denticles, and a reef shark's characteristic muted shoulder saddle.
      const marks=sin(17.14*z+2.9*t+.52*sin(19.4*t-13*z))*.21+sin(25*z-6.1*t)*.17+.62*mottling;
      const dent=sin(z*295.+t*6.+1.5*sin(t*10.2+z*22.7))*sin(t*99.-7.6*z);
      const neck=fine((t-.16)*2.21), orbit=fine((t-.24)*5.35);
      const darts=fine((t-lateral+.036)*38.)*mask;
      const sensory=smooth(.53,.985,sin(125.*z))*fine((t-lateral)*99.)*mask;
      const keel=fine((t-.055)*8.26)*peduncle, back=fine((t-.68)*3.)*mask;
      const poreTrail=fine((t+.012+.25*sin(11.7*z+.8))*30.)*(.46+.54*cos(186*z))*nose;
      const noseDots=smooth(.912,.991,noise(x>>1,j>>2))*nose;
      const cart=fine((t+.22)*6.)*behind;
      const streak=fine((t-.347+1.21*(z+.498)+.031*mottling)*69.)*marking;
      const streak2=fine((t-.398+1.12*(z+.512)+.018*mottling)*86.)*marking;
      const crease=fine((t-.496+1.39*(z-.471)+.019*mottling)*68.)*fray;
      const field=smooth(-.28,.31,t);
      c=paint(c,0x3a4c4d,.22*ridge*back+.24*gutter*orbit+.16*behind*neck+.10*jut*field+.23*keel);
      c=paint(c,0x46545b,smooth(.18,.8,marks)*.099*field);
      c=paint(c,0xcadae0,limit((.28*streak+.19*streak2+.17*crease)+.19*keel*fine(t*26.)));
      const freckle=fine((t+.03)*2.83)*fore*smooth(.85,.992,noise(x>>1,j>>1));
      const swirls=sin(41.*z+7.2*t+.89*sin(18*z-12*t))*sin(39.*t-8.*z);
      const shoulderGrain=smooth(.26,.92,swirls)*smooth(.10,.59,t)*mask;
      c=paint(c,0x59615a,.16*shoulderGrain);
      c=paint(c,0xc3d1d7,.15*band*(.46+.54*swirls*swirls));
      const k=1+.083*grain+.092*mottling+.046*dent+.092*marks*field+.17*band-.22*sensory-.15*darts
          -.341*pore-.178*freckle-.086*noseDots-.135*poreTrail-.086*cart+.16*crest*fine((t-.45)*12.);
      const i=(j*w+x)*4;
      data[i]=limit((c>>16)*k+.5,0,255);
      data[i+1]=limit((c>>8&255)*k+.5,0,255);
      data[i+2]=limit((c&255)*k+.5,0,255);
      data[i+3]=limit((.5+.16*grain+.092*dent+.037*mottling-.144*band-.18*pore-.11*poreTrail-.22*sensory+.04*streak)*255,0,255);
    }
  }
  return {tex,get ready(){return column===w},advance(n=w){
    if(column===w)return;
    const end=min(column+n,w);while(column<end)stripe(column++);
    if(column===w)tex.needsUpdate=true;
  }};
}
function makeBlacktip(T,small){
  const skin=batch(T),plan=blacktip;
  const z0=plan.profile[0][0],z1=plan.profile.at(-1)[0];
  const eyeZ=1.362,eyeY=.023;
  function body(z,t,s,delta=0){
    const [w,h,c]=section(plan,z),y=c+h*t,cs=sqrt(max(0,1-t*t));
    // The flattened rostrum blends into a rounder gill basket. Brow ridges
    // sit in front of the five branchial slits, not on a bony gill cover.
    let x=w*(1-.062*t+smooth(1.15,1.65,z)*(.086-.124*t*t));
    x+=gauss((z-eyeZ)*12)*(.022*gauss((y-eyeY-.027)*24)-.007*gauss((y-eyeY)*40));
    x+=.004*gauss((z-.796)*9)*gauss((t+.25)*3);
    return [s*(x+delta)*cs,y+t*delta,z];
  }
  const at=(z,y,s,d=0)=>{const [,h,c]=section(plan,z);return body(z,limit((y-c)/h,-1,1),s,d)};
  skin.grid(small?34:116,small?16:52,(u,a)=>{
    const z=mix(z0,z1,.5-.5*cos(u*PI)),t=sin(a*TAU);
    skin.vertex(body(z,t,cos(a*TAU)<0?-1:1),WHITE,[(z-z0)/(z1-z0),.5+.5*t],[0,0,1]);
  },true);
  // Every hydrofoil has a rounded thick leading edge and a fine trailing
  // edge. The unequal caudal lobes share one continuous cross-section.
  function foil(nodes,width,paired,style,flap=0){
    const count=nodes.length-1,side=paired||1;
    const descending=nodes[0][0]>nodes.at(-1)[0];
    const reverse=paired?side>0:descending;
    const rings=small?count:count*4;
    skin.grid(rings,small?7:20,(u,v)=>{
      const [span,front,back,thick,d=0]=spline(nodes,u);
      const t=.5+.5*cos(v*TAU),k=sin(v*TAU),z=mix(back,front,t);
      const camber=max(.0001,thick)*k*(.44+.75*t);
      const pos=paired?[side*span,d+camber+.012*sin(PI*t)*(1-u),z]:[camber,span,z];
      const albedo=style(u,t,k,pos);
      const leading=1.-.115*gauss((t-.74)*4.2)+.078*smooth(.63,.93,t)-.071*gauss((t-.088)*16);
      skin.vertex(pos,mul(albedo,leading),[u,t],[flap*paired*u*u,u*width,5]);
    },true,reverse);
  }
  function tip(c,u,t,edge,blend=.81){
    const sweep=u+.043*(1-t)+.014*sin(t*6.11);
    c=tint(c,0xe9eadc,smooth(edge-.091,edge-.035,sweep)*blend);
    return tint(c,0x101d26,smooth(edge-.019,edge+.014,sweep));
  }
  const dorsal=(u,t)=>tip(tint(0x495f68,0x8e9b9e,.23*u+.32*smooth(.36,.01,t)),u,t,.658,.96);
  const dark=(u,t)=>tip(tint(0x596e76,0xaababa,.39*(1-t)+.13*u),u,t,.774,.43);
  const low=(u,t)=>tip(tint(0x92a5a6,0xd6e0d9,.48+.42*(1-t)),u,t,.772,.57);
  foil([[.156,.522,-.154,.049],[.226,.454,-.165,.044],[.256,.415,-.122,.04],
    [.302,.35,-.068,.034],[.397,.265,-.054,.028],[.512,.161,-.079,.021],
    [.614,.061,-.114,.014],[.681,-.045,-.153,.009],[.694,-.112,-.155,.004],
    [.689,-.154,-.158,.0004]],.12,0,dorsal);
  foil([[.072,-.459,-.773,.027],[.116,-.491,-.761,.022],[.141,-.54,-.702,.017],
    [.179,-.594,-.692,.010],[.218,-.652,-.720,.005],[.224,-.72,-.724,.0003]],.15,0,dark);
  foil([[-.058,-.559,-.821,.025],[-.103,-.584,-.788,.018],[-.132,-.63,-.753,.013],
    [-.169,-.694,-.761,.009],[-.19,-.778,-.781,.0003]],.16,0,low);
  foil([[-.414,-1.45,-1.454,.0002],[-.407,-1.401,-1.451,.006],[-.376,-1.334,-1.437,.012],
    [-.293,-1.249,-1.412,.022],[-.188,-1.167,-1.374,.032],[-.105,-1.097,-1.323,.042],
    [-.045,-1.015,-1.269,.057],[.005,-.972,-1.243,.067],[.058,-.95,-1.207,.062],
    [.134,-1.066,-1.237,.047],[.217,-1.135,-1.33,.041],[.303,-1.237,-1.46,.033],
    [.383,-1.344,-1.578,.026],[.424,-1.413,-1.558,.022],[.45,-1.452,-1.624,.016],
    [.503,-1.531,-1.689,.01],[.548,-1.635,-1.737,.006],[.566,-1.711,-1.751,.003],
    [.567,-1.756,-1.758,.0002]],.43,0,(u,t,k,p)=>{
      const height=p[1],dorsal=height>=0;
      const c=tint(0x596e76,0xa9b9bc,.45*(1-t)+.31*smooth(.16,-.3,height));
      return tip(c,abs(height)/(dorsal?.567:.414),t,dorsal?.877:.706,.55);
    });
  for(const s of [-1,1]){
    const pec=(u,t,k)=>{const top=tint(0x5a707b,0x9caeb6,.21+.21*(1-t)+.13*u);
      return tip(tint(0xe2e6dc,top,smooth(-.3,.15,k)),u,t,.784,.69)};
    foil([[.139,.808,.337,.05,-.098],[.219,.735,.328,.048,-.112],[.284,.658,.308,.041,-.126],
      [.374,.558,.277,.032,-.142],[.481,.431,.222,.026,-.164],[.585,.296,.142,.019,-.183],
      [.686,.144,.041,.013,-.207],[.762,-.007,-.066,.009,-.218],
      [.784,-.081,-.106,.004,-.221],[.794,-.132,-.135,.0003,-.219]],.071,s,pec,1);
    foil([[.035,-.092,-.393,.032,-.137],[.087,-.116,-.411,.031,-.155],[.166,-.206,-.403,.025,-.173],
      [.222,-.306,-.423,.017,-.19],[.256,-.375,-.456,.009,-.202],[.264,-.455,-.457,.0002,-.204]],.12,s,low,.24);
    // Recessed lateral mouth, lips and nasal valves on underside of snout.
    function line(path,size,color,n=17,m=6,rig=null){
      const pts=Array.from({length:n+1},(_,i)=>path(i/n));
      skin.grid(n,m,(u,v,i)=>{
        const axis=nrm(vsub(pts[min(i+1,n)],pts[max(i-1,0)]));
        const a=nrm(cross(axis,[0,1,0])),b=cross(axis,a);
        const p=vadd(pts[i],mul(vadd(mul(a,cos(TAU*v)),mul(b,sin(TAU*v))),size(u)));
        skin.vertex(p,typeof color==='function'?color(u):color,[0,0],rig?rig(u):[0,0,0]);
      },true);
    }
    const jaw=(u,tweak=0)=>{
      const z=1.548-.327*u*u,t=-cos(1.045*u)+tweak*sin(PI*u)-.018*gauss((u-.89)*12);
      return body(z,t,s,.0029);
    };
    const hinge=u=>1-u*u;
    // A shark's jaw opens on the underside of its rostrum. The two hinged
    // strips meet on the ventral midline; the lip remains attached in turns.
    skin.grid(small?11:29,small?2:6,(u,v)=>{
      const color=tint(0x301e29,0xb77165,smooth(.19,.49,abs(v-.48)));
      skin.vertex(jaw(u),color,[0,0],[0,v*hinge(u),6]);
    },false,s>0);
    skin.grid(small?11:29,small?3:10,(u,v)=>{
      const p=jaw(u),z=p[2]-(.362-.186*u)*v;
      const edge=body(z,-cos(1.045*u*(1-.26*v)),s,-.016);
      const pt=vmix(p,edge,v);
      pt[1]+=.006*v;
      skin.vertex(pt,tint(0xe8dfd6,0xdfebe6,v),[0,0],[0,hinge(u)*(1-v*v),6]);
    },false,s<0);
    if(!small)for(const lower of [true,false]){
      // Pairs of short tapering enamel cusps become visible only as the
      // jaw opens. Their bases follow the curved dental arcade.
      skin.grid(28,1,(u,v,i)=>{
        const t=u*.91,p=jaw(t),fraction=(i%2)*v*(.089+.033*noise(i,91));
        p[0]+=s*.0018*t;p[2]+=.0017*(1-t);
        skin.vertex(p,tint(0xe7d5ae,0xfff7ea,v),[0,0],[0,hinge(t)*(lower?1-fraction:fraction),6]);
      },false,s>0);
    }
    line(u=>jaw(u),u=>.0025+.002*(1-u),0xe4ded0,small?10:30,small?4:6,u=>[0,hinge(u),6]);
    line(u=>jaw(u),u=>.004-.001*u+.005*sin(PI*u),0x252831,small?10:30,small?4:6);
    if(!small){
      line(u=>body(1.573+.035*u,-.747+.136*u,s,.0015),u=>.001+.006*sin(u*PI),0x253339,9);
      line(u=>body(1.573+.035*u,-.82+.135*u,s,.002),u=>.001+.0037*sin(u*PI),0xd9d5c9,9);
      // Pleats just behind each labial corner follow the jaw and
      // disappear towards the lower side rather than a painted outline.
      line(u=>body(1.298-.129*u,-.59-.143*u,s,.003),u=>.0008+.0035*sin(u*PI),0x93a09d,12);
      line(u=>body(1.32-.101*u,-.59-.107*u,s,.0038),u=>.0005+.0023*sin(u*PI),0x4c5352,12);
      // Recessed nasal valves and raised, fine sensory canals.
      line(u=>body(1.557+.061*u,-.823+.205*u,s,.002),u=>.0004+.0026*sin(u*PI),0xa1b5b0,11);
      line(u=>body(1.06-.283*u,-.432+.075*sin(PI*u),s,.0023),u=>.0002+.0033*sin(PI*u),0xb1c4c1,16);
      // Two pale cartilaginous ridges along the caudal peduncle.
      for(let n=0;n<2;n++){
        line(u=>body(-1.049+.44*u,.04-.108*n+.042*sin(Math.PI*u),s,.0014),
            u=>.0002+.0037*sin(PI*u),n?0x61767c:0xa4b6b7,14,4);
      }
      // The flattened orbital shelf follows the eye's actual arc.
      const lid=(u,d)=>{const a=.045+u*3.03;
        return at(eyeZ+.042*cos(a),eyeY+.0373*sin(a)+d,s,.0031)};
      line(u=>lid(u,-.001),u=>.0002+.0047*sin(Math.PI*u),0x30444f,19,5);
      line(u=>lid(u,.004),u=>.0004+.0033*sin(Math.PI*u),0x8b9fa4,19,5);
      // Gills are folded strips embedded in the curved surface: a narrow
      // charcoal cleft, bevel, then a soft glint on the leading edge.
      for(let i=0;i<5;i++){
        skin.grid(20,5,(u,v,j,k)=>{
          const f=i/4, z=1.078-.0611*i+.032*(2*u-1)**2+.031*u;
          const t=mix(.456-.137*f,-.656+.108*f,u);
          const w=.013*sin(u*PI)**.74;
          const pt=body(z+(v-.45)*w*2,t,s,.0016+sin(PI*u)*[.002,.003,.003,.009,.006,.0004][k]);
          const ink=[0x778f99,0x29353b,0x192b31,0x40515a,0xb2bfbf,0x98aab2][k];
          skin.vertex(pt,tint(ink,0xd7dfd5,smooth(-.17,-.27,t)*(k<1||k>3?.95:.43)));
        },false,s>0);
      }
    }
    const r=.0362,axis=nrm([s,.132,.344]);
    const along=nrm(cross(axis,[0,1,0])).map(v=>s*v);
    const up=nrm(cross(along,axis)).map(v=>s*v);
    const center=at(eyeZ,eyeY,s,-.0095);
    function lens(x,y,d){return vadd(center,mul(vadd(mul(axis,d),vadd(mul(along,x*1.08),mul(up,y*.92))),r))}
    const rings=small?[[1.16,-.05,0x46565b],[.77,.42,0x99acb1],[.58,.59,0x09151f],[0,.72,0x06101a]]:
      [[1.30,-.47,0x577175],[1.21,.046,0x72888b],[1.11,.229,0x49585d],[.98,.33,0x1c2e34],[.85,.428,0xb6b7a2],
      [.753,.497,0x818e84],[.704,.531,0x495d5d],[.663,.55,0x0b161f],[.342,.674,0x06111a],[0,.724,0x0c1721]];
    skin.grid(rings.length-1,small?10:42,(u,v,i,j)=>{
      const a=v*TAU,[rad,d,c]=rings[i];
      const shade=mul(rgb(c),i>=4&&i<=6?.64+.59*noise(j,974):1);
      skin.vertex(lens(rad*cos(a),rad*sin(a),d),shade,[rad*cos(a),rad*sin(a)],[0,0,2]);
    },true,s<0);
    if(!small){
      skin.grid(1,13,(t,v)=>{
        const x=.241+t*.107*cos(TAU*v),y=.32+t*.071*sin(TAU*v);
        skin.vertex(lens(x,y,.758-.346*(x*x+y*y)),0xe2fbff,[0,0],[0,0,3]);
      },true,s>0);
    }
  }
  return [skin.finish()];
}

// The new fish share small construction primitives, not a rescaled body.
// rig.z = 6 is a hinged lower jaw. rig.y on that region is its hinge weight.
function makeReefDweller(T,id,small){
  const solid=batch(T),film=small||id===5?solid:batch(T);
  const ray=id===5,parrot=id===6,box=id===7;
  const detail=(high,low)=>small?low:high;
  const tag=w=>[0,w,6];
  function seam(path,width,color,n=18,m=6,rig=null){
    const N=detail(n,max(4,Math.round(n*.37))),M=detail(m,4);
    const pts=Array.from({length:N+1},(_,i)=>path(i/N));
    let a;
    solid.grid(N,M,(u,v,i,j)=>{
      const axis=nrm(vsub(pts[min(N,i+1)],pts[max(0,i-1)]));
      if(!a)a=nrm(cross(axis,abs(axis[1])>.92?[1,0,0]:[0,1,0]));
      if(!j)a=nrm(cross(cross(axis,a),axis));
      const b=cross(axis,a),d=mul(vadd(mul(a,cos(v*TAU)),mul(b,sin(v*TAU))),width(u));
      solid.vertex(vadd(pts[i],d),typeof color==='function'?color(u):color,[0,0],rig?rig(u):[0,0,0]);
    },true);
  }
  function lens(center,vector,size,rim,iris,stretch=1){
    const axis=nrm(vector),along=nrm(cross(axis,[0,1,0])),up=cross(along,axis);
    const at=(a,b,c)=>vadd(center,mul(vadd(mul(axis,c),vadd(mul(along,a*stretch),mul(up,b))),size));
    const rings=small?[[1.16,-.16,rim],[.95,.32,rim],[.77,.49,iris],[.58,.610,0x0d1926],[0,.65,0x030917]]:
      [[1.53,-1.06,rim],[1.39,-.365,rim],[1.19,-.014,rim],[1.066,.144,rim],[.984,.232,0x493425],[.934,.306,0x10242d],
      [.866,.403,iris],[.752,.49,iris],[.661,.529,0xadb265],[.627,.568,0x2a3936],[.582,.591,0x07151b],
      [.449,.629,0x040a1a],[.236,.649,0x06111a],[0,.669,0x031125]];
    solid.grid(rings.length-1,detail(44,11),(u,v,i,j)=>{
      const [r,h,c]=rings[i],x=r*cos(v*TAU),y=r*sin(v*TAU);
      const color=c===iris?mul(rgb(iris),.52+.63*noise(j,47)+.19*y):
        c===rim?tint(c,ray?0xe5bd73:box?0xffdc47:0x47d7ad,.71*smooth(.97,1.5,r)):c;
      solid.vertex(at(x,y,h),color,[x,y],[0,0,2]);
    },true);
    if(!small){
      for(const [dx,dy,w] of [[.22,.283,.105],[-.28,.117,.039]]){
        solid.grid(1,11,(u,v)=>{
          const x=dx+w*u*cos(v*TAU),y=dy+.8*w*u*sin(v*TAU);
          solid.vertex(at(x,y,.834-.305*(x*x+y*y)),0xe8ffff,[0,0],[0,0,3]);
        },true,true);
      }
      // The orb's low rolled edge is part of its continuous outer lens
      // rings. No separate lifted eyebrow against the curved face.

    }
  }
  function web(edge,color,rays,wing=0,flex=.5,opacity=.93){
    const cols=detail(3*rays,max(6,Math.round(rays*.59))),rows=detail(12,3);
    film.grid(cols,rows,(u,v)=>{
      const t=v*(.993+.007*cos(u*rays*TAU));
      const p=edge(u,t);
      film.vertex(p,color(u,t,p),[u*rays,t],[wing*t*t,flex*t,4],small?1:opacity*(1-.15*t));
    });
  }
  function rayFish(){
    const profile=rayPlan;
    // One continuous surface: no silhouette gap where the wings meet the
    // gill basket, even at full undulation.
    function wing(z,x,up=true){
      const w=section(profile,z)[0],a=abs(x),c=sqrt(max(0,1-(x/w)**2));
      const keel=gauss(a*4.7),crown=gauss((z-.285)*1.9);
      const taper=sqrt(max(0,1-((z-.1145)/.7365)**2));
      const hull=.016+.029*crown+.117*keel*(.59+.41*crown)+.028*gauss(a*12.4);
      const orbit=.049*gauss((a-.139)*13.1)*gauss((z-.522)*11.1);
      const fold=.006*sin(62*z+22*a)*smooth(.46,.98,a);
      const base=-.01+.041*a*a-.023*gauss((z+.364)*5)+.021*gauss((z-.719)*9);
      const y=up?base+(hull+orbit+fold)*c*taper:base-(.017+hull*.498)*c*taper;
      return [x,y,z];
    }
    solid.grid(detail(83,28),detail(76,24),(u,v)=>{
      const z=mix(-.622,.851,.5-.5*cos(PI*u)),w=section(profile,z)[0];
      const a=v*TAU,x=w*cos(a),dorsal=sin(a)>=-.0000001;
      const p=wing(z,x,dorsal),edge=smooth(.899,1,abs(cos(a)));
      const top=tint(0xffffff,0xffebbd,edge);
      const under=tint(0xf6ebd0,0xe0be7d,.68*edge+.16*gauss((abs(x)-.19)*11));
      solid.vertex(p,dorsal?top:under,[(x+1.04)/2.08,(z+.633)/1.498],[0,0,dorsal?1:0]);
    },true);
    // Long tapering tail with blue keels running along both edges.
    const cord=t=>[0,-.011+.054*sin(t*3.42)-.054*t,-.302-1.353*t];
    const radius=t=>.004+.061*(1-t)**1.32+.022*gauss((t-.125)*9);
    solid.grid(detail(44,16),detail(24,10),(u,v)=>{
      const a=TAU*v,s=sin(a),c=cos(a),p=cord(u),r=radius(u);
      const top=tint(0xb9934e,0x735740,u);
      let ink=tint(0xf7edce,top,smooth(-.53,-.21,s));
      const streak=smooth(.643,.903,abs(c))*smooth(.031,.237,u);
      ink=tint(ink,0x0b4164,.91*streak);
      ink=tint(ink,0x16cfff,streak*smooth(.753,.912,abs(c)));
      solid.vertex([c*r,p[1]+s*r*.785,p[2]],ink);
    },true,true);
    if(!small){
      for(const sign of [-1,1]){
        solid.grid(27,4,(u,v)=>{
          const f=.32+.66*u,p=cord(f),r=radius(f),low=sign<0;
          const h=(low?.041:.014)*sin(PI*u)**.7;
          solid.vertex([.0009*sin(u*19),p[1]+sign*(r*.52+h*v),p[2]],
            tint(low?0xe6d4a0:0x9e7d46,0x7fbaac,v*.59));
        });
      }
      // A low, folded ridge immediately behind the pelvic lobes.
      seam(t=>{const q=.254+.195*t,p=cord(q);p[1]+=.78*radius(q)+.017*sin(t*2.43);return p},
        t=>.0121*(1-t)+.00045,t=>tint(0xa38453,0x5a533d,t),17);
    }
    for(const s of [-1,1]){
      const eye=wing(.531,.144*s);
      eye[1]-=.0158;
      lens(eye,[s*.689,.84,.533],.051,0x927553,0xa58d5b,1.096);
      if(!small){
        // Eyelid and recessed oval spiracle trailing each eye.
        const spir=(u,r,h)=>{
          const a=u*TAU,z=.408+.067*r*cos(a),x=s*(.148+.040*r*sin(a)-.012*cos(a));
          const p=wing(z,x);p[1]+=h;return p;
        };
        const lip=[[0,.003,0x352c20],[.60,.004,0x403325],[.75,.009,0x735731],[.867,.015,0xc7a067],[1,.009,0xe2ba79],[1.29,-.003,0x9c773e]];
        solid.grid(lip.length-1,28,(u,v,i)=>{
          const [r,h,c]=lip[i];solid.vertex(spir(v,r,h),c);
        },true,s>0);
        for(let i=0;i<5;i++){
          const channel=t=>{
            const z=.416-.061*i+.028*sin(PI*t),x=s*(.073+.121*t-.006*i);
            const p=wing(z,x,false);p[1]-=.0015;return p;
          };
          seam(channel,t=>.0005+.0055*sin(PI*t),0x957854,13,4);
        }
      }
      const lobe=[[.025,-.404],[.244,-.441],[.27,-.56],[.194,-.659],[.063,-.706]];
      web((u,t)=>{const [x,z]=spline(lobe,u);return [s*mix(.061,x,t),-.044-.039*sin(t*PI),mix(-.34,z,t)]},
        (u,t)=>tint(0xab874c,0xe9c983,t),8,s*.16,.28,.97);
    }
    const lips=u=>{const p=wing(.638-.035*(2*u-1)**2,.113*(2*u-1),false);p[1]-=.005;return p};
    solid.grid(detail(22,9),3,(u,v)=>solid.vertex(lips(u),0x4a312d,[0,0],tag(v*sin(PI*u))));
    seam(lips,t=>.002+.006*sin(t*PI),0x8a6756);
    seam(lips,t=>.001+.007*sin(t*PI),0xedcc9f,18,5,t=>tag(sin(PI*t)));
  }
  function armoredOrParrot(){
    const plan=parrot?quoy:boxPlan,z0=plan.profile[0][0],z1=plan.profile.at(-1)[0];
    const eyeZ=parrot?.727:.493,eyeY=parrot?.137:.110,eyeR=parrot?.055:.0527;
    const press=(z,y)=>parrot?.014*gauss((z-.47+.14*y*y)*25)*gauss((y-.019)*6):0;
    const exponent=z=>2+2.65*smooth(-.35,-.045,z)*smooth(.676,.423,z);
    const flare=(y,z)=>parrot?1-.082*y:1-.113*y*smooth(-.37,.023,z)*smooth(.701,.347,z);
    function side(z,y,s,h=0){
      const [w,r,c]=section(plan,z),b=(y-c)/(r||1),q=parrot?2:exponent(z);
      const x=(w+press(z,y))*max(0,1-abs(b)**q)**(1/q)*flare(b,z);
      return [s*(x+h),y,z];
    }
    solid.grid(detail(82,23),detail(48,14),(u,v)=>{
      const z=mix(z0,z1,.5-.5*cos(PI*u)),[w,r,c]=section(plan,z);
      const ca=cos(TAU*v),sa=sin(TAU*v),q=parrot?2:exponent(z);
      const radius=parrot?1:(abs(ca)**q+abs(sa)**q)**(-1/q);
      const y=c+r*sa*radius,theta=Math.atan2(sa,abs(ca));
      const x=(w+press(z,y))*ca*radius*flare(sa*radius,z);
      const vMap=parrot?.5+y/1.2:.5+theta/PI;
      solid.vertex([x,y,z],WHITE,[(z-z0)/(z1-z0),vMap],[0,0,1]);
    },true);
    for(const s of [-1,1]){
      const center=side(eyeZ,eyeY,s,-eyeR*(box?.248:.19));
      lens(center,[s,box?.39:.278,box?.476:.346],eyeR,box?0xf6b232:0x168780,box?0x8c743b:0xcc9c59);
      if(!small){
        if(box){
          const gill=t=>side(.289+.030*sin(PI*t),.037-.169*t,s,.001);
          seam(gill,t=>.0007+.008*sin(PI*t),0x7a451f);
          seam(t=>vadd(gill(t),[0,0,.008]),t=>.001+.004*sin(PI*t),0xffe867);
          for(const sign of [-1,1]){
            const keel=t=>{
              const z=.556-.826*t,[,h,c]=section(plan,z);
              return side(z,c+sign*(.74+.044*sin(5*t))*h,s,.0009);
            };
            seam(keel,t=>.0004+.0036*sin(PI*t),t=>tint(0xffb92c,0xffef90,t),27,5);
          }
        }else{
          for(let i=0;i<3;i++){
            const path=t=>{
              const y=.242-.489*t;
              return side(.424+.098*(2*t-1)**2+.017*sin(t*5.9)+i*.011,y,s,.0017);
            };
            seam(path,t=>.0006+(.003+i*.001)*sin(PI*t),[0x10363e,0x59debb,0x906263][i],23,5);
          }
          seam(t=>side(.91-.293*t,-.157-.047*sin(PI*t),s,.0018),t=>.0002+.0043*sin(PI*t),0x4ce7c9,23,5);
        }
        const nostril=t=>side(eyeZ+(box?.091:.149)-.014*t,eyeY-(box?.094:.046)-.011*t,s,.002);
        seam(nostril,t=>.001+.0056*sin(PI*t),box?0x714523:0x1c5547,7,5);
      }
      // Broad rowing paddles for Scarus; much quicker, nearly transparent
      // fans for a boxfish, whose rigid carapace cannot drive a tail beat.
      const ends=parrot?[[.111,.079],[-.015,.057],[-.103,-.027],[-.078,-.119],[.028,-.183],[.149,-.214]]:
        [[.128,.037],[.039,.005],[.024,-.074],[.054,-.125],[.105,-.158],[.194,-.178]];
      web((u,t)=>{
        const by=box?.012-.107*u:.033-.127*u,bz=box?.260+.017*sin(u*PI):.382+.021*sin(PI*u);
        const base=side(bz,by,s,-.012),[z,y]=spline(ends,u);
        return [base[0]+s*((box?.203:.242)*(.73+.31*sin(PI*u))*t+.046*sin(t*PI)),
          mix(by,y,t)-.021*sin(t*PI),mix(bz,z,t)-.016*sin(PI*t)];
      },(u,t)=>parrot?ramp([[0,0x387864],[.11,0x142e43],[.25,0x293d5d],[.39,0x23988b],
          [.66,0x38c9b4],[.83,0x42d3ab],[.914,0xde7777],[1,0x7bdfd9]],t+.043*sin(u*5)):
          tint(0xffb522,0xfff09c,.29+.70*t),box?10:14,s,box?.44:.25,box?.65:.961);
      if(parrot){
        web((u,t)=>{
          const z=.351-.146*u,[w,r,c]=section(plan,z);
          return [s*(w*.39+.087*t),mix(c-.84*r,-.426+.051*u-.021*sin(u*PI),t),mix(z,.061-.163*u,t)];
        },(u,t)=>tint(0x0e968c,0xefa59a,.41*t+.31*u),8,s*.22,.36);
      }
    }
    function median(edge,front,back,sign,rays){
      web((u,t)=>{
        const [z,y]=spline(edge,u),baseZ=mix(front,back,u),[,h,c]=section(plan,baseZ);
        return [.005*sin(u*9.31)*t,mix(c+sign*(h-.019),y,t),mix(baseZ,z,t)-.037*sin(t*PI)];
      },(u,t)=>parrot?ramp([[0,0x38626b],[.18,0x167b82],[.46,0x2aa9a9],[.598,0xda7874],[.71,0xe38082],
        [.776,0xaf686d],[.857,0x118685],[1,0x4ee2c4]],t+.047*sin(u*19.1)):
        tint(0xf5a41e,0xfff1a0,.13+.87*t),rays,0,box?1.18:.47,box?.69:.935);
    }
    if(parrot){
      median([[.566,.315],[.468,.429],[.386,.468],[.236,.46],[.022,.429],[-.191,.391],[-.378,.351],[-.548,.314],[-.621,.244],[-.572,.123]],.567,-.562,1,23);
      median([[.097,-.301],[-.05,-.353],[-.18,-.381],[-.371,-.351],[-.56,-.283],[-.637,-.182],[-.575,-.104]],.097,-.531,-1,13);
    }else{
      median([[-.132,.174],[-.141,.276],[-.186,.32],[-.266,.30],[-.331,.236],[-.323,.141],[-.274,.078]],-.132,-.27,1,9);
      median([[-.152,-.246],[-.174,-.286],[-.25,-.298],[-.339,-.24],[-.371,-.179],[-.327,-.117],[-.269,-.094]],-.128,-.281,-1,9);
    }
    const trail=parrot?[[-1.158,-.313],[-1.111,-.239],[-1.059,-.131],[-1.041,.012],[-1.069,.149],[-1.117,.281],[-1.152,.349]]:
      [[-.581,-.115],[-.675,-.151],[-.755,-.138],[-.814,-.058],[-.815,.057],[-.762,.146],[-.681,.181],[-.567,.148]];
    web((u,t)=>{
      const [z,y]=spline(trail,u),b=(2*u-1)*(box?.043:.089);
      return [.014*cos(u*PI)*sin(t*PI),mix(.015+b,y,t),mix(z0+(box?.067:.107),z,t)];
    },(u,t)=>parrot?ramp([[0,0x146d76],[.25,0x219786],[.52,0x28b99c],[.618,0xe38782],[.731,0xd57377],
      [.852,0x665474],[.942,0x17868c],[1,0x67e3c9]],t+.11*pow(abs(2*u-1),3)):
      ramp([[0,0xdda123],[.49,0xffc530],[.747,0xffdc70],[.914,0xe0a459],[1,0xffec94]],t),box?12:17,0,.49,box?.83:.969);
    // Paired upper and lower dental plates. The dark inner palate joins
    // them at all bite fractions; no detached jaw or exterior black sprite.
    const k=box?.543:1,cy=box?-.185:-.101,cz=box?.722:1.041;
    function beak(u,t,lower){
      const a=2*u-1,arch=sqrt(max(0,1-a*a)),jaw=lower?-1:1;
      const radius=(lower?.096:.108)*k,hang=parrot?.023:.006;
      const z=cz+k*((lower?.087:.11)*arch-.045*a*a-.073*t**1.46);
      const y=cy-hang*arch+.008*k*a*a+jaw*k*((lower?.006:.003)+t*(.041+.043*arch));
      return [radius*a*(1+.19*t),y,z];
    }
    const weight=(u,t=0)=>limit((1-(2*u-1)**2)*(.985-.27*t));
    for(const lower of [false,true]){
      solid.grid(detail(30,12),detail(9,4),(u,t)=>{
        const p=beak(u,t,lower),tooth=sin(u*126)*.024;
        const colors=box?[[0,0x71311e],[.12,0xb15721],[.32,0xff9921],[.63,0xfab621],[1,0xe78921]]:
          [[0,0xfbf6db],[.32,0xcfebc6],[.44,0x889a78],[.52,0x743955],[.66,0xb95563],[.77,0xec9682],[1,0x35af9e]];
        solid.vertex(p,ramp(colors,t+tooth),[0,0],lower?tag(weight(u,t)):[0,0,0]);
      },false,!lower);
    }
    solid.grid(detail(30,12),detail(6,3),(u,t)=>{
      const p=vmix(beak(u,0,false),beak(u,0,true),t);p[2]-=.006*k*sin(PI*t);
      solid.vertex(p,tint(0x331826,0x843847,t*t),[0,0],tag(t*weight(u)));
    });
    if(!small&&parrot){
      for(let i=1;i<14;i++){
        const u=i/14;
        seam(t=>vadd(beak(u,.385*t,false),[0,0,.0008]),t=>.00025+.00087*(1-t),0xa9ac85,4,4);
      }
    }
  }
  if(ray)rayFish();else armoredOrParrot();
  return ray||small?[solid.finish()]:[solid.finish(),film.finish()];
}

function makeGeometry(T,id,small){
  if(id>=5)return makeReefDweller(T,id,small);
  if(id===4)return makeBlacktip(T,small);
  const plan=plans[id],p=plan.profile, z0=p[0][0], z1=p.at(-1)[0];
  const solid=batch(T),filmy=small?solid:batch(T);
  const pressure=id===2?.024:.011;
  const [ez,ey,r0]=plan.eye,r=r0*[.87,.87,.91,.87][id];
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
    const center=side(ez,ey,s,-r*.267);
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
      solid.vertex(lens(radius*cos(a),radius*sin(a),d),color,[radius*cos(a),radius*sin(a)],[0,0,2]);
    },true,s<0);
    if(small)continue;
    // Two asymmetric reflections on a shallow convex cornea.
    for(const [xx,yy,sz] of [[.203,.30,.096],[-.25,.119,.031]]){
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
    // Recess the operculum seam into a second, broken bone relief.
    for(let j=0;j<2;j++){
      tube(u=>{const [z,y]=contour(.17+u*.62);return side(z+.028+j*.007+.02*sin(PI*u),y-.013,s,.0022)},
        u=>.00025+.00225*sin(PI*u),j?[0xd9571a,0x0b4991,0x522021,0x746142][id]:[0xf2bb8c,0x4f9cfc,0xf2c392,0xffe6c7][id],15,4);
    }
    // A fine raised ridge nestles the cornea in the orbit.
    tube(u=>{const a=PI*(.046+.91*u);return lens(cos(a)*1.021,sin(a)*1.012,.305+.085*sin(a))},
      u=>r*(.012+.054*sin(PI*u)),[0x9a3615,0x0c2f64,0x572124,0x473744][id],17,5);
    // Fine lips and the nostril anterior to each eye.
    const snout=p.at(-1)[3],mouth=id===2?.235:id===3?.081:.12;
    function mouthLine(u,offset){
      const z=z1-.00001-mouth*u*u;
      const q=snout+(id===2?-.108:-.019)*u+(id===2?.047:.009)*u*u;
      const pt=side(z,q+offset*sin(PI*u),s,.002);
      pt[0]*=smooth(0,.063,u);return pt;
    }
    solid.grid(14,3,(u,v)=>{
      solid.vertex(mouthLine(u,-.010*v),plan.lip,[0,0],[0,v*(1-u*u),6]);
    },false,s>0);
    tube(u=>mouthLine(u,-.010),t=>.001+.007*(1-t),[0xff923d,0x3582da,0xf4cc9b,0x8d7654][id],13,6,u=>[0,1-u*u,6]);
    tube(u=>mouthLine(u,0),t=>.002+.007*(1-t),plan.lip,17,6);
    const nz=ez+(id===3?.164:.137),ny=ey-(id===3?.17:.045);
    tube(u=>side(nz-.012*u,ny-.013*u,s,.0011),u=>.002+.005*sin(PI*u),plan.lip,7);
    if(id===1){
      // An Acanthurid's raised, sheathed caudal peduncle spine.
      const patch=(u,b)=>side(-.639+.256*u,.002+.008*u+b*sin(PI*u),s,.0018+.0027*sin(PI*u));
      tube(u=>patch(u,0),u=>.0005+.0091*sin(PI*u),0x9d5312,19,6);
      tube(u=>patch(u,.0058),u=>.001+.0066*sin(PI*u),0xffe29e,19,5);
      tube(u=>patch(u,-.006),u=>.0007+.0027*sin(PI*u),0xebb027,16,4);
    }
    if(id===2){
      // Small fringed dermal tabs above the eyes, with stripes on both
      // their raised stems and the paired tips.
      for(let i=0;i<2;i++){
        const root=side(.559-i*.053,.21-i*.014,s,-.005);
        const apex=vadd(root,[s*(.061-i*.02),.078,-.036]);
        const end=vadd(apex,[s*.03,.034,-.018]);
        tube(u=>spline([root,apex,end],u),u=>.001+.011*(1-u),u=>tint(0x763344,0xffce9a,.5+.47*sin(14*u+2*i)),10,5,u=>[0,u*.45,0]);
      }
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
// The fin and body rhythms are not phase-locked. Tang and idol use broad
// paired-fin strokes at low speed, while a reef shark powers nearly every
// stroke with its tail. Rates are cycles/s, all delays use game seconds.
const swimStyles=[
 // head, tail, shoulder, gill, rest Hz, fast Hz, resting bend, tail bend, phase lag, wing reach, wing Hz, gill Hz, powered interval
 [ .876,-1.01,.266,.35,.59,2.65,.139,.925,5.54,.115,1.13,1.24,2.54],
 [ .981,-1.17,.401,.485,.49,2.29,.119,.84,4.89,.153,1.46,1.01,3.4],
 [1.023,-1.12,.297,.381,.27,1.72,.083,.728,5.21,.207,.53,.75,4.3],
 [ .954,-1.01,.217,.301,.42,2.04,.105,.791,4.82,.143,1.36,1.04,3.14],
 [1.754,-1.758,.708,.944,.32,1.54,.237,.716,5.92,.031,.33,.61,5.47],
 [ .851,-1.655,.021,.339,.32,1.13,.21,.64,4.41,.026,.75,.63,5.13],
 [1.151,-1.158,.383,.456,.49,2.03,.13,.79,5.22,.171,1.29,.94,3.66],
 [ .747,-.82,.251,.282,.64,2.2,.13,.67,5.35,.157,2.52,1.35,2.8]
];
function swimRig(T,id,seed){
  const [head,tail,hinge,gill,slow,fast,idleBend,fullBend,lag,throwWidth,scullRate,gillRate,period]=swimStyles[id];
  const shark=id===4,lion=id===2,disk=id===1||id===3,ray=id===5,box=id===7;
  const spine=Array.from({length:17},()=>new T.Vector4());
  const ds=(head-tail)/16,mid=Math.round(head/ds),timescale=1+.071*cos(seed*2.3);
  // Carry the extra wave down the flexible back, not through the snout.
  // The boxfish's free tail starts behind its carapace; rays use the disc.
  const driveShape=spine.map((_,i)=>{
    const u=i/16;
    return u**(shark?1.58:lion?2.63:disk?2.37:1.93);
  });
  const sweep=spine.map((_,i)=>smooth(box?.63:ray?.48:.39,box?.87:shark?.72:.67,i/16));
  const power=box?.19:ray?.16:lion?.24:shark?.21:disk?.22:.20;
  // Spine entries are x/y/z displacements relative to the undeformed
  // centreline and the tangent yaw. Pitch lag is reconstructed in shader.
  const shape=new T.Vector4(head,1/ds,hinge,gill);
  const swim=new T.Vector4(),fin=new T.Vector4(),detail=new T.Vector4();
  const uniforms={uSpine:{value:spine},uShape:{value:shape},uSwim:{value:swim},
    uFin:{value:fin},uFishDetail:{value:detail},uWaterClock:{value:0},uBite:{value:0},uFeed:{value:new T.Vector2()},uMealPlane:{value:new T.Vector4()}};
  let travel=seed,fan=seed*.813,breathPhase=seed*1.7,cycle=seed,elapsed=0;
  let cruise=0,steer=0,tilt=0,active=0,flight=0,lastCruise=0,bank=0;
  function update(dt,speed,t,options={}){
    dt=limit(Number(dt)||0,0,.12);
    elapsed+=dt;
    const follow=rate=>1-exp(-rate*dt);
    const request=limit((abs(Number(speed))||0)/(shark?10.7:9.25));
    const acceleration=limit((request-lastCruise)/max(.001,dt)*.27,-1,1);
    lastCruise=request;
    cruise+=(request-cruise)*follow(request>cruise?7.8:3.96);
    active+=(acceleration-active)*follow(acceleration>active?9.31:4.05);
    uniforms.uBite.value=limit(Number(options.bite)||0);
    uniforms.uFeed.value.set(options.feeding?1:0,limit(Number(options.throat)||0));
    const turn=limit((Number(options.turn)||0)*.63,-1,1);
    steer+=(turn-steer)*follow(shark?5.2:7.87);
    const pitch=limit(Number(options.pitch)||0,-1.5,1.5);
    tilt+=(pitch-tilt)*follow(shark?4.7:6.9);
    const vertical=limit(pitch-tilt,-.65,.65);
    flight+=(limit(+options.outOfWater||0)-flight)*follow(13.9);
    // The slow modulation below runs at 69/100 of the glide cycle.
    cycle=(cycle+dt*TAU/period*timescale*(.84+.47*cruise))%(100*TAU);
    const flutter=.5+.5*sin(cycle+.32*sin(cycle*.69+seed));
    const glide=smooth(.63,.993,flutter)*(shark?.43:lion?.85:.65)*(1-.81*cruise);
    const drive=limit(1-glide+.47*active+.32*abs(steer),.19,1.25);
    // Deceleration creates a stretched glide; re-enter the next power
    // stroke continuously, so a stopped player never snaps back to neutral.
    const load=limit(cruise+.32*max(0,active)+.142*abs(steer));
    const frequency=mix(slow,fast,load**.77)*timescale*(.65+.35*drive);
    travel=(travel+dt*TAU*frequency*(1-.44*flight))%TAU;
    fan=(fan+dt*TAU*scullRate*timescale*(1+.48*load+.15*abs(steer))*(1-.68*flight))%TAU;
    breathPhase=(breathPhase+dt*TAU*gillRate*timescale*(1+.33*cruise)*(1-.71*flight))%TAU;
    const amp=(idleBend+(fullBend-idleBend)*load**.72)*drive*(1-.54*flight);
    const headSwing=-amp*(shark?.114:.086)*sin(travel-lag*.79);
    const strokeGain=(power+.09*(1-load))*(1-.48*abs(steer));
    const lagPitch=vertical*.94+(shark?.014:.021)*sin(travel-.4)+.026*flight*sin(travel+1.2);
    const turnFlex=steer*(shark?.81:.69)*(1-.49*flight);
    const antiRoll=-(turn-steer)*.095;
    bank+=(antiRoll+.024*(1-.86*cruise)*sin(fan+1.1)+sin(travel)*amp*.04-bank)*follow(7.68);
    for(let n=0;n<=16;n++){
      const u=n*.0625;
      // The peduncle leads the tip of the caudal fin. The upper skull
      // counter-yaws at a much smaller amplitude than the tail.
      // A boxfish's plates are rigid, and a ray steers with its entire
      // disc. In both, delay axial yaw until the free tail begins.
      const tailMask=ray?smooth(.48,.97,u):box?smooth(.63,.975,u):1;
      // The peduncle accelerates through neutral and lingers at reversal.
      // Back off in sharp turns; the turning arc already bends the tail.
      const beat=sin(travel-lag*u);
      const kick=beat*(1+sweep[n]*(strokeGain+.12*(1-beat*beat)));
      const target=tailMask*(headSwing+amp*driveShape[n]*kick+turnFlex*(.44-u));
      const theta=abs(target)>1.18?Math.sign(target)*(1.18+.34*Math.tanh((abs(target)-1.18)/.34)):target;
      const point=spine[n];point.w=theta;
      if(!n){point.x=point.y=point.z=0;continue}
      const before=spine[n-1],yaw=.5*(before.w+theta),angle=lagPitch*(.45-(n-.5)*.0625)*tailMask;
      const projected=ds*cos(angle);
      point.x=before.x-projected*sin(yaw);
      point.y=before.y-ds*sin(angle);
      point.z=before.z+ds-projected*cos(yaw);
    }
    const {x:cx,y:cy,z:cz}=spine[mid];
    for(const v of spine){v.x-=cx;v.y-=cy;v.z-=cz}
    swim.set(travel,ray||box?0:lagPitch,bank,steer);
    const paddle=throwWidth*(1-(shark?.63:.50)*cruise)*(1-.86*flight);
    const tuck=(shark?.012:lion?.207:.075)*limit(cruise*.79+.92*flight);
    fin.set(fan,paddle,tuck,tilt);
    const breath=(box?.003:ray?.009:shark?.011:.034)*(1-flight)*(.54*sin(breathPhase)+.21*sin(2*breathPhase-.57)+.42);
    detail.set(breath,flight,cruise,shark?2:lion?1:0);
    uniforms.uWaterClock.value=Number.isFinite(t)?t:elapsed;
  }
  update(0,0,0);
  return {uniforms, update};
}
const vertexRig=`
attribute vec3 aFishRig;
uniform vec4 uSpine[17];
uniform vec4 uShape;   // anatomical limits and gill/pectoral placement
uniform vec4 uSwim;    // phase, pitch lag, bank, cornering
uniform vec4 uFin;     // sculling phase, stroke width, tuck, angle of attack
uniform vec4 uFishDetail; // breathing, air fraction, cruise, morphology
uniform float uWaterClock;
uniform float uBite;
uniform vec2 uFeed;
uniform float uSpecies;
varying vec3 vFishRig;
varying vec3 vFishWorld;
`;
const alignVertex=`
float wing=abs(aFishRig.x);
float shoulder=mix(position.z,uShape.z,wing);
float station=clamp((uShape.x-shoulder)*uShape.y,0.,16.);
int jointIdx=int(min(15.,floor(station)));
vec4 jointPose=mix(uSpine[jointIdx],uSpine[jointIdx+1],station-float(jointIdx));
float theta=jointPose.w;
float pitchLag=uSwim.y*(.45-station*.0625);
float bankAngle=uSwim.z*(1.-.56*station*.0625);
vec3 cR=cos(vec3(theta,pitchLag,bankAngle)),sR=sin(vec3(theta,pitchLag,bankAngle));
mat3 fishRot=mat3(cR.x,0.,-sR.x,0.,1.,0.,sR.x,0.,cR.x)
            *mat3(1.,0.,0.,0.,cR.y,-sR.y,0.,sR.y,cR.y)
            *mat3(cR.z,sR.z,0.,-sR.z,cR.z,0.,0.,0.,1.);
vec3 finDelta=vec3(0.);
if(abs(uSpecies-5.)<.4){
  // A travelling wave from the leading edge to the trailing edge. Its
  // derivative rotates the normals, so glints move with each crest.
  float lateral=abs(position.x);
  float outer=max(0.,lateral-.17);
  float phase=uSwim.x+4.52*position.z-2.24*outer;
  float drive=(.279+.218*uFishDetail.z)*(1.-.72*uFishDetail.y);
  drive*=1.-.24*uSwim.w*sign(position.x);
  float strength=drive*outer*outer;
  float wave=sin(phase)+.106*sin(2.*phase+.15);
  float deriv=cos(phase)+.212*cos(2.*phase+.15);
  float slopeX=sign(position.x)*(2.*outer*drive*wave-2.24*strength*deriv);
  float slopeZ=4.52*strength*deriv;
  finDelta.y=strength*wave;
  finDelta.x=-sign(position.x)*strength*.32*wave*wave;
  objectNormal=normalize(objectNormal-vec3(slopeX,0.,slopeZ)*objectNormal.y);
}
objectNormal=fishRot*objectNormal;
`;
const moveVertex=`
vFishRig=aFishRig;
float mandible=step(5.5,aFishRig.z);
float membrane=aFishRig.y*(1.-mandible);
float handed=sign(aFishRig.x);
float shark=1.-step(.5,abs(uFishDetail.w-2.));
float lion=1.-step(.49,abs(uFishDetail.w-1.));
float cadence=uFin.x+2.2*position.z+position.y*(1.6+1.9*lion)+.22*handed;
float stroke=sin(cadence),recovery=cos(cadence);
float flutter=sin(2.*uFin.x+4.2*position.z+6.7*position.y);
float tension=1.-.27*uSwim.w*handed;
float gliding=uFishDetail.z;
float swing=uFin.y*tension;
float gills=(position.z-uShape.w)*8.1;
float ventilate=uFishDetail.x*exp(-gills*gills);
transformed.x*=1.+ventilate;
transformed.y*=1.+.47*ventilate;
transformed.x+=aFishRig.x*(swing*(.75*stroke+.12*flutter)-uFin.z)
              +membrane*(.013+.015*lion)*flutter*(1.-.63*shark);
transformed.y+=wing*(swing*(.57*recovery+.105*flutter)-(.036+.045*shark)*uFin.w
              +handed*uSwim.w*(.036+.051*shark)-uFishDetail.y*(.058+.045*lion));
transformed.z+=wing*(swing*(.44*recovery-.07*stroke)-uFin.z*.65);
transformed+=finDelta;
if(uBite>0.){
  float jawScale=shark>.5?.147:abs(uSpecies-6.)<.5?.106:abs(uSpecies-7.)<.5?.045:.061;
  float ray=1.-step(.5,abs(uSpecies-5.));
  float box=1.-step(.5,abs(uSpecies-7.));
  // The skull keeps it closed in a resting pose. During feeding, articulate
  // the mandible and the lower snout together, not the painted lips alone.
  jawScale*=1.+uFeed.x*(.78+.36*box-.45*shark-.18*ray);
  float lipY=abs(uSpecies-2.)<.5?.014:abs(uSpecies-1.)<.5?-.068:abs(uSpecies-3.)<.5?-.094:-.010;
  float snout=smoothstep(uShape.x-.26,uShape.x-.005,position.z)
    *(1.-smoothstep(lipY-.065,lipY-.005,position.y))
    *(1.-step(.45,abs(aFishRig.z-1.)))*(1.-shark)*(1.-ray)*(1.-box)
    *(1.-step(.5,abs(uSpecies-6.)));
  float open=uBite*(aFishRig.y*mandible+.51*snout*uFeed.x);
  transformed.y-=jawScale*open;
  transformed.z+=jawScale*open*(shark>.5?.18:-.19);
  float reach=smoothstep(-.24,uShape.x,position.z);
  transformed.z+=uBite*reach*(.039+shark*.041);
  transformed.y+=uBite*reach*(.016+shark*.016);
}
if(uFeed.y>0.){
  float join=(position.z-uShape.w+.095)*7.9;
  float throat=uFeed.y*exp(-join*join)*(1.-smoothstep(-.15,.14,position.y));
  transformed.y-=.055*throat;
  transformed.x*=1.+.12*throat;
}
// Rotation about the sampled centreline (rather than independently
// waving each membrane) keeps fin bases, cornea and mouth attached.
transformed=fishRot*(transformed-vec3(0.,0.,shoulder))
  +vec3(0.,0.,shoulder)+jointPose.xyz;
vFishWorld=(modelMatrix*vec4(transformed,1.)).xyz;
`;
const fragHeader=`
uniform float uRigScale;
${dermisGLSL}

uniform float uWaterClock;
uniform float uSpecies;
uniform vec4 uMealPlane;
varying vec3 vFishRig;
varying vec3 vFishWorld;
`;
const fishColor=`
if(dot(uMealPlane.xyz,uMealPlane.xyz)>.2&&dot(uMealPlane.xyz,vFishWorld)<uMealPlane.w)discard;
float fishBody=1.-step(.45,abs(vFishRig.z-1.));
float fishEye=1.-step(.45,abs(vFishRig.z-2.));
float fishFlash=1.-step(.45,abs(vFishRig.z-3.));
float fishWing=1.-step(.45,abs(vFishRig.z-4.));
float fishFoil=1.-step(.45,abs(vFishRig.z-5.));
vec4 fishTex=texture2D(map,vMapUv);
diffuseColor.rgb*=mix(vec3(1.),fishTex.rgb,fishBody);
float membraneRelief=0.;
float patchLum=0.;
vec3 lamina=vec3(0.);
float pearlescent=0.;
if(fishBody>.5){
  float sharkTex=1.-step(.48,abs(uSpecies-4.));
  float rayTex=1.-step(.48,abs(uSpecies-5.));
  float boxTex=1.-step(.48,abs(uSpecies-7.));
  float parrotTex=1.-step(.48,abs(uSpecies-6.));
  vec2 flow=vMapUv;
  flow.y+=.027*sin(flow.x*5.7)+.007*sin(flow.x*13.+flow.y*8.);
  vec2 density=mix(vec2(191.,149.),vec2(307.,179.),sharkTex+rayTex);
  density=mix(density,vec2(201.,154.),boxTex);
  density=mix(density,vec2(183.,121.),parrotTex);
  lamina=dermalLamina(flow*density,mix(.58,1.47,sharkTex+rayTex)+.23*boxTex);
  float flank=(.51+.49*(1.-smoothstep(.25,.49,abs(vMapUv.y-.50))));
  float plates=1.-sharkTex-rayTex-boxTex;
  float flankScale=1.-.81*smoothstep(.61,.732,vMapUv.x);
  float texStrength=flank*(.83-.27*rayTex-.34*boxTex+.15*sharkTex)*mix(1.,flankScale,plates);
  float rim=smoothstep(.49,.77,fishTex.a)*(.32+.68*smoothstep(.03,.38,dot(diffuseColor.rgb,vec3(.31,.51,.18))));
  diffuseColor.rgb*=1.+texStrength*(.16*lamina.y+.24*lamina.z-.049*lamina.x);
  // Colour is tied to the atlas height rather than the scale grid, so
  // warm and cold gleams slide over the same shape as it turns.
  diffuseColor.rgb+=vec3(.011,.024,.035)*rim*flank*plates;
  pearlescent=(.59*lamina.y*texStrength+.46*rim*flank)*(1.-.68*sharkTex-.49*rayTex-.36*boxTex);
  lamina.x*=texStrength;
}
if(fishWing>.5){
  // The primary struts fork into two tapering rays over the last third.
  // Suppress the fine bifurcation once a branch gets sub-pixel.
  float lengthwise=vMapUv.y;
  float radial=vMapUv.x+.035*sin(lengthwise*7.+vMapUv.x*.75);
  float fanWidth=fwidth(radial);
  float converge=1.-smoothstep(.08,.54,fanWidth);
  float distal=smoothstep(.38,.89,lengthwise);
  float fork=abs(fract(radial+.5)-.5)-.216*distal;
  float ridge=1.-smoothstep(.025,.138+.42*fanWidth,abs(fork));
  float ray=1.-smoothstep(.004,.046+.29*fanWidth,abs(fork));
  float strands=sin(radial*25.13274+sin(lengthwise*6.3)*.8)*(1.-smoothstep(.055,.184,fanWidth));
  float meshTone=sin(lengthwise*51.+radial*.59);
  float edge=smoothstep(.921,.996,lengthwise);
  float segments=.57+.43*smoothstep(-.82,-.26,meshTone);
  float rib=(ridge*.53+ray*.47)*segments;
  float jointU=19.5*lengthwise+.39*sin(radial*4.1)+.35*fork;
  float jointMask=(1.-smoothstep(.035,.135+fwidth(jointU),abs(fract(jointU+.5)-.5)))*max(0.,1.-fwidth(jointU));
  membraneRelief=converge*(.92*rib+.079*strands-.073*meshTone-.135-.16*jointMask*ridge);
  diffuseColor.rgb*=1.+converge*(.51*rib+.06*strands-.105+.042*meshTone);
  diffuseColor.rgb+=vec3(.159,.171,.118)*(.45+distal*.55)*rib*converge
                  +vec3(.027,.029,.023)*edge*converge
                  -diffuseColor.rgb*.075*jointMask*ray*converge;
}
if(fishFoil>.5){
  // Low contrast bundled collagen beneath the shark's skin follows
  // the hydrofoil chord and becomes finer near its trailing margin.
  float falloff=1.-smoothstep(.18,.8,vMapUv.y);
  float bundle=vMapUv.x*(26.5+3.9*vMapUv.y)+vMapUv.y*1.9+.095*sin(56.*vMapUv.x+vMapUv.y*6.7);
  float f=(1.-smoothstep(.11,.58,fwidth(bundle)))*(.31+.69*falloff);
  float c=cos(bundle*6.2831853);
  float line=smoothstep(.46,.99,c);
  float streaks=sin(bundle*2.2+2.4*sin(vMapUv.y*8.));
  diffuseColor.rgb*=1.+f*(.18*line-.068+.096*streaks);
  diffuseColor.rgb+=vec3(.033,.041,.046)*f*line;
  membraneRelief=f*(.51*line+.17*streaks);
}
if(fishEye>.5){
  vec2 uvEye=vMapUv.xy;
  float radius=length(uvEye);
  float angle=atan(uvEye.y,uvEye.x);
  float darkRim=1.-smoothstep(.48,.83,radius);
  float band=smoothstep(.606,.68,radius)*(1.-smoothstep(.81,.9,radius));
  float resolve=1.-smoothstep(.019,.103,fwidth(angle));
  float corona=sin(46.*angle+2.*sin(26.*radius))+sin(31.*angle+3.*cos(17.*radius))*.55;
  diffuseColor.rgb*=1.+.36*corona*resolve*band;
  diffuseColor.rgb+=vec3(.06,.07,.044)*band*smoothstep(.48,.86,corona)*resolve;
  patchLum=(.92*exp(-pow(abs(uvEye.y-.296+.19*uvEye.x+.37*uvEye.x*uvEye.x)*11.,2.))
          +.15*smoothstep(-.07,.4,uvEye.y))*darkRim;
  // Partial reflection of the bright surface on a glossy convex cornea.
  patchLum*=.68+.32*cos(uvEye.x*14.5+uWaterClock*.82);
  float crypt=sin(73.*angle+18.*radius+2.*sin(11.*angle));
  float irisFibres=(.57*corona+.43*crypt)*resolve*band;
  float limbus=smoothstep(.79,.87,radius)*(1.-smoothstep(.87,.98,radius));
  diffuseColor.rgb*=1.+.32*irisFibres-.23*limbus;
  diffuseColor.rgb+=vec3(.043,.028,.009)*band*smoothstep(.33,.86,crypt)*resolve;
  float highlight=exp(-dot((uvEye-vec2(-.23,.32))*vec2(8.4,12.5),(uvEye-vec2(-.23,.32))*vec2(8.4,12.5)));
  float reflected=exp(-dot((uvEye-vec2(.28,-.18))*vec2(15.1,19.),(uvEye-vec2(.28,-.18))*vec2(15.1,19.)));
  patchLum+=.72*highlight+.28*reflected;
}
`;
const schoolColor=`
if(dot(uMealPlane.xyz,uMealPlane.xyz)>.2&&dot(uMealPlane.xyz,vFishWorld)<uMealPlane.w)discard;
vec4 fishTex=texture2D(map,vMapUv);
float fishBody=1.-step(.45,abs(vFishRig.z-1.));
float fishEye=1.-step(.45,abs(vFishRig.z-2.));
float fishWing=1.-step(.45,abs(vFishRig.z-4.));
float fishFoil=1.-step(.45,abs(vFishRig.z-5.));
diffuseColor.rgb*=mix(vec3(1.),fishTex.rgb,fishBody);
float blip=clamp(1.-fwidth(vMapUv.x)*2.1,0.,1.);
diffuseColor.rgb+=fishWing*vec3(.074,.069,.051)*blip*smoothstep(.53,.98,cos(vMapUv.x*6.283185));
// School fish share the same mipmapped skin. Reuse its height as the
// sheen rather than laying a second pattern over the scales at distance.
float retain=skinResolve(fwidth(vMapUv*vec2(35.,24.)));
diffuseColor.rgb+=vec3(.018,.028,.032)*smoothstep(.52,.73,fishTex.a)*retain*fishBody;
`;
const relief=`
float micro=fishTex.a*fishBody+.38*membraneRelief+.41*lamina.x;
vec3 posDx=dFdx(-vViewPosition),posDy=dFdy(-vViewPosition);
vec3 tangentY=cross(posDy,normal),tangentX=cross(normal,posDx);
float det=dot(posDx,tangentY);
vec3 grad=dFdx(micro)*tangentY+dFdy(micro)*tangentX;
// Height relief follows the same local-unit conversion as the skin.
// Otherwise the pores of a 4 cm fish read as centimetre-deep cavities.
vec3 scatterN=grad*(sign(det)*.00150*uRigScale/max(abs(det),.00000002*uRigScale*uRigScale));
normal=normalize(normal-scatterN*min(1.,.36/max(.00001,length(scatterN))));
`;
const optical=`
float grazing=1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.);
float glimmer=pow(grazing,3.1);
float sX=vFishWorld.x+.35*vFishWorld.y;
float sZ=vFishWorld.z-.32*vFishWorld.y;
float waterA=sin(sX*5.3+sZ*2.1+sin(sZ*4.+uWaterClock*.64)*1.43+uWaterClock*.85);
float waterB=sin(sZ*6.1-sX*.7+sin(sX*4.7-uWaterClock*.51)*1.5-uWaterClock*.49);
float sunWeb=smoothstep(.711,.991,waterA*.52+waterB*.48);
float shallow=(1.-smoothstep(-.22,.06,vFishWorld.y))*smoothstep(-26.,-2.3,vFishWorld.y);
outgoingLight*=1.+sunWeb*.38*shallow;
outgoingLight+=diffuseColor.rgb*(.082+.071*fishWing+.24*step(5.5,vFishRig.z))+fishFlash*vec3(1.36,1.56,1.69);
outgoingLight+=vec3(.148,.31,.36)*glimmer*(.15+.27*fishBody+.24*fishEye);
outgoingLight+=vec3(.129,.257,.33)*patchLum*(.48+.52*shallow);
float irid=smoothstep(.58,.898,fishTex.a)*fishBody
        *(.31+.69*smoothstep(.04,.4,dot(diffuseColor.rgb,vec3(.33,.57,.10))));
float vivid=1.-step(3.51,uSpecies);
vec3 mineral=mix(vec3(.15,.23,.24),vec3(.112,.154,.315),vivid);
if(uSpecies<.5 || abs(uSpecies-2.)<.25)mineral=vec3(.236,.163,.079);
outgoingLight+=mineral*(irid*(.064+.110*shallow+.25*glimmer)
  +pearlescent*(.106+.23*shallow+.63*glimmer));
`;
function material(T,tex,uniforms,fin,small){
  // The sea surface is composited after the fins. Keep their depth so
  // a wave behind a translucent membrane cannot erase its silhouette.
  const m=new T.MeshStandardMaterial({map:tex,vertexColors:true,side:T.DoubleSide,roughness:fin?.57:.49,metalness:.035,
    transparent:fin,depthWrite:true});
  m.forceSinglePass=true;
  m.customProgramCacheKey=()=>small?'reef-school-feed-v33':'reef-hero-feed-v33';
  m.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,uniforms);
    shader.vertexShader=vertexRig+shader.vertexShader
      .replace('#include <beginnormal_vertex>','#include <beginnormal_vertex>\n'+alignVertex)
      .replace('#include <begin_vertex>','#include <begin_vertex>\n'+moveVertex);
    shader.fragmentShader=fragHeader+shader.fragmentShader
      .replace('#include <map_fragment>',small?schoolColor:fishColor)
      .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor,.155,fishEye);roughnessFactor=clamp(roughnessFactor-.34*(fishTex.a-.415)*fishBody-.099*fishWing-.086*fishFoil,.135,.78);')
      .replace('#include <normal_fragment_maps>','#include <normal_fragment_maps>\n'+(small?'':relief))
      .replace('#include <opaque_fragment>',(small?'outgoingLight+=diffuseColor.rgb*.136;':optical)+'\n#include <opaque_fragment>');
  };
  return m;
}
const libraries=new WeakMap();
let serial=0;
function spawn(T,value,small){
  const id=limit(Number(value)|0,0,FISH_SPECIES.length-1);
  if(id===8)return makeMako(T,small);
  if(id===9)return makeWhaleShark(T,small);
  if(id===10)return makeSailfish(T,small);
  if(id===11)return makeEel(T,small);
  const entry=entryFor(T,id);
  entry.advance();
  const geoKey=small?'school':'hero',geometries=entry[geoKey]??=makeGeometry(T,id,small);
  const root=new T.Group();root.name=FISH_SPECIES[id].name;root.userData.biteHull=id===4;
  const {uniforms,update}=swimRig(T,id,((serial++*.61803398875)%1)*TAU);
  uniforms.uSpecies={value:id};
  const scale=fishRigScale(id,small);
  uniforms.uRigScale={value:scale};
  const materials=[];
  geometries.forEach((geo,i)=>{
    const mat=material(T,entry.tex,uniforms,i>0,small);
    const child=new T.Mesh(geo,mat);child.name=i?'Fin membranes':'Body';child.renderOrder=i?2:0;
    child.scale.setScalar(scale);
    materials.push(mat);root.add(child);
  });
  function dispose(){
    root.removeFromParent();
    for(const m of materials)m.dispose();
    root.clear();
  }
  const plane=uniforms.uMealPlane.value;
  // Only an authoritative captured school fish is clipped. Shared
  // geometries, untouched meshes and solo fish always have a zero plane.
  function showUntilMouth(normal,point,depth=0){
    if(!normal||!point){plane.set(0,0,0,0);return;}
    plane.set(normal.x,normal.y,normal.z,normal.dot(point)-depth);
  }
  return {root,update,dispose,showUntilMouth};
}
// Dry poses belong to a landed actor, not to every fish above sea level.
// Bake the relaxed silhouette and its normals once into each hero mesh.
// The land blend is individual, even when several actors share one skin.
// This avoids a CPU mesh update on every frame or a second, duplicate draw.
function bakeStrand(T,g,id){
  const a=g.attributes;
  if(a.aSandPosition)return;
  const shark=id===4||id===8||id===9,side=!shark&&id!==5&&id!==7;
  // Measurements in the authoring frame (root and mesh scale are external).
  const length=heroExtent[id]||[0,0,0,0,3.51,2.51,2.31,0,6.02,7.50,3.2,2.25][id];
  const depth=[.219,.171,.276,.160,.234,.120,.267,.345,.640,.640,.129,.099][id];
  const high=[.35,.415,.36,.51,0,0,.355,0,0,0,.202,.105][id];
  const pos=a.position.clone(),breathing=new Float32Array(pos.count);
  const contact=new T.BufferAttribute(new Float32Array(pos.count*4),4);
  const probes=[];
  function weight(i,channel,w,y){
    contact.array[i*4+channel]=w;
    if(w>.83&&(!probes[channel]||y<probes[channel].y))probes[channel]={i,y,w};
  }
  for(let i=0;i<pos.count;i++){
    let x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i);
    const s=Math.sign(x),ax=abs(x),station=z/length;
    if(shark){
      // Fold pectorals aft around their shoulders. This is a sweep, not a
      // scale: the chord and rounded leading edge keep their thickness.
      const h=id===9?.59:id===4?.20:.48,span=id===9?1.852:id===4?.794:1.387;
      const pivot=id===9?.53:id===4?.47:.10;
      const wing=id===9?a.whaleRig.getZ(i):id===4?a.aFishRig.getX(i):a.apexRig.getX(i)===2;
      if(wing&&ax>h){
        const q=smooth(h,span,ax),sweep=q*(id===9?.52:id===4?.39:.34);
        x=s*(h+cos(sweep)*(ax-h)+sin(sweep)*(z-pivot));
        z=pivot+cos(sweep)*(z-pivot)-sin(sweep)*(ax-h);
        y-=q*(id===9?.115:id===4?.007:.038);
        weight(i,s>0?0:1,smooth(h,h+.76*(span-h),ax),y);
      }
      // A shark rests belly-down; the much deeper lower caudal lobe would
      // otherwise pierce the beach. Twist the *whole* flexible peduncle
      // progressively, laying the blade over instead of cutting off its tip.
      const tail=smooth(.176,id===4?.375:.441,-station),twist=(id===4?1.30:1.24)*tail;
      const u=cos(twist)*x-sin(twist)*y;
      y=sin(twist)*x+cos(twist)*y-depth*tail*(id===4?.412:.455);
      x=u;
      y-=depth*.28*smooth(id===4?.275:.20,.451,station);
      if(station<-.18)weight(i,2,smooth(.18,.437,-station),y);
      if(station>.20)weight(i,3,smooth(.20,.346,station),y);
    }else if(id===5){
      // A ray's wings settle from the keel outward onto the wet sand.
      const sag=.139*smooth(.12,.99,ax)+.035*smooth(.51,1.55,-z);
      if(sag)y-=min(sag,max(0,y+.116)*.985);
      if(ax>.10)weight(i,s>0?0:1,smooth(.10,.57,ax),y);
      if(z<-.5)weight(i,2,smooth(.50,1.38,-z),y);
      if(z>.46)weight(i,3,smooth(.46,.81,z),y);
    }else if(id===7){
      // Boxfish have a rigid, flat-bottomed carapace.
      if(a.aFishRig.getX(i)){
        const excess=max(0,ax-.27);
        x-=s*excess*.73;z-=excess*.68;y-=excess*.37;
      }
      y-=.135*smooth(.23,.50,-station);
    }else{
      // Thin-bodied fish rest on the right flank (root roll -PI/2).
      // The lower paired fin flattens into the sand and the exposed fin
      // folds aft. Lionfish bones and membranes follow the same mapping.
      if(a.sailFold){
        y+=a.sailFold.getX(i)*.90;z+=a.sailFold.getY(i)*.90;
      }
      const paired=id===10?a.sailWeight.getZ(i):id===11?a.eelRig.getZ(i):a.aFishRig.getX(i);
      if(paired){
        const hinge=depth*.90,beyond=max(0,ax-hinge);
        const range=depth*(s>0?.086:.27);
        const folded=range*Math.tanh(beyond/range);
        x-=s*(beyond-folded); z-=(beyond-folded)*(id===2?.44:.58);
      }
      // The fin edges and the free tail drape toward the beach without
      // bending the skull or moving the attachment points off the body.
      const drop=smooth(.13,.43,-station),fringe=smooth(.79,1.62,abs(y)/high);
      const sag=depth*(.84*drop+.66*fringe*(1-drop));
      x+=min(sag,max(0,depth-x)*.95);
    }
    // A subtle, local pulse at the operculum only. No resting tail beat,
    // and no breathing into the ground on the weight-bearing flank.
    if(!side||x<0)breathing[i]=x*.009*gauss((station-(id===9?.23:.17))*14);
    pos.setXYZ(i,x,y,z);
  }
  const temp=new T.BufferGeometry();
  temp.setAttribute('position',pos);temp.setIndex(g.index);temp.computeVertexNormals();
  // Preserve smoothed seams and authored eye normals on the rigid trunk.
  const normal=temp.attributes.normal;
  for(let i=0;i<pos.count;i++)if(pos.getX(i)===a.position.getX(i)&&pos.getY(i)===a.position.getY(i)&&pos.getZ(i)===a.position.getZ(i))
    normal.copyAt(i,a.normal,i);
  g.setAttribute('aSandContact',contact);g.userData.sandProbes=probes;
  g.setAttribute('aSandPosition',pos);g.setAttribute('aSandNormal',normal);
  g.setAttribute('aSandBreath',new T.BufferAttribute(breathing,1));
}

function shoreRig(T,actor,id){
  const pose=new T.Vector2(),bend=new T.Vector4(0,0,0,0),point=new T.Vector3(),update=actor.update;
  for(const mesh of actor.root.children){
    if(!mesh.isMesh)continue;
    const mat=mesh.material,compile=mat.onBeforeCompile,key=mat.customProgramCacheKey();
    bakeStrand(T,mesh.geometry,id);
    mat.customProgramCacheKey=()=>key+'-shore-v24';
    mat.onBeforeCompile=function(shader,renderer){
      compile.call(this,shader,renderer);
      shader.uniforms.uSandPose={value:pose};
      shader.uniforms.uSandBend={value:bend};
      // anatomy.mjs inserts the displacement just after begin_vertex.
      // Keep that displacement, rather than erasing bite marks on landing.
      shader.vertexShader=`
        attribute vec4 aSandContact;
        uniform vec4 uSandBend;
        attribute vec3 aSandPosition;
        attribute vec3 aSandNormal;
        attribute float aSandBreath;
        uniform vec2 uSandPose;
      `+shader.vertexShader
        .replace('#include <defaultnormal_vertex>',`
          if(uSandPose.x>0.)objectNormal=mix(objectNormal,aSandNormal,uSandPose.x);
          #include <defaultnormal_vertex>
        `)
        .replace('#include <begin_vertex>','#include <begin_vertex>\nvec3 sandMark=transformed-position;')
        .replace('#include <morphtarget_vertex>',`
          if(uSandPose.x>0.){
            vec3 resting=aSandPosition+sandMark;
            resting.x+=uSandPose.y*aSandBreath;
            resting.y+=dot(aSandContact,uSandBend);
            transformed=mix(transformed,resting,uSandPose.x);
          }
          #include <morphtarget_vertex>
        `);
    };
    const mirror=mesh.userData.poseForBite;
    if(mirror)mesh.userData.poseForBite=()=>{
      const out=mirror();
      if(pose.x>0){
        const {aSandPosition:p,aSandBreath:b,aSandContact:{array:c}}=mesh.geometry.attributes;
        for(let k=0,i=0;k<out.length;k+=3,i++){
          out[k]=mix(out[k],p.array[k]+pose.y*b.array[i],pose.x);
          const j=4*i;
          out[k+1]=mix(out[k+1],p.array[k+1]+c[j]*bend.x+c[j+1]*bend.y+c[j+2]*bend.z+c[j+3]*bend.w,pose.x);
          out[k+2]=mix(out[k+2],p.array[k+2],pose.x);
        }
      }
      return out;
    };
  }
  actor.update=(dt,speed,t,state={})=>{
    update(dt,speed,t,state);
    const down=state.grounded;
    if(typeof down==='number')pose.x=limit(down);
    else {
      const target=down?1:0;
      pose.x=mix(pose.x,target,1-exp(-(down?22:15)*limit(dt,0,.15)));
      if(abs(target-pose.x)<.0007)pose.x=target;
    }
    pose.y=pose.x?sin(t*2.52+.16*sin(.9*t)):0;
    // Four small, local terrain probes flex the two wing tips, tail and
    // chin independently. Never force an overhanging fin down to the seabed.
    const m=actor.root.children[0],probes=m?.geometry?.userData.sandProbes;
    if(down&&state.sandHeight&&probes?.length){
      m.updateWorldMatrix(true,false);
      const vertical=m.matrixWorld.elements[5];
      if(vertical>.001)for(let k=0;k<4;k++){
        const probe=probes[k];if(!probe)continue;
        point.fromBufferAttribute(m.geometry.attributes.aSandPosition,probe.i).applyMatrix4(m.matrixWorld);
        const floor=state.sandHeight(point.x,point.z);
        const travel=id===5?.185:id===4?.14:id===8?.31:.44;
        const gap=(floor-point.y)/vertical;
        const goal=floor<-.10?0:limit(gap/probe.w+.003,-travel*(k===3?.46:.85),travel);
        bend.setComponent(k,mix(bend.getComponent(k),goal,1-exp(-26*dt)));
      }
    }else if(!pose.x)bend.set(0,0,0,0);
  };
  return actor;
}
export function makeFish(THREE,species=0){
  const id=limit(Number(species)|0,0,FISH_SPECIES.length-1);
  if(id===13)return makeDiodon(THREE);
  return id===12?makePiranha(THREE):shoreRig(THREE,refineFish(THREE,spawn(THREE,id,false),id,false),id);
}
export function makeSchoolFish(THREE,species=0){
  const id=limit(Number(species)|0,0,FISH_SPECIES.length-1);
  if(id===13)return makeDiodon(THREE,{school:true});
  return id===12?makePiranha(THREE,{school:true}):refineFish(THREE,spawn(THREE,id,true),id,true);
}
