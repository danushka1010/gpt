// The river, its banks, wildlife and water all sample the same world-space
// cross sections. No random numbers depend on load order, player ID or time.
const {sin,cos,abs,sqrt,min,max,floor,imul}=Math;
const cell=1536, tau=Math.PI*2;
const clamp=(x,lo=0,hi=1)=>max(lo,min(hi,x));
const smooth=(a,b,x)=>{const u=clamp((x-a)/(b-a));return u*u*(3-2*u)};
const mix=(a,b,u)=>a+(b-a)*u;
const smin=(a,b,k)=>min(a,b)-.25*k*max(0,1-abs(a-b)/k)**2;
function hash(i,j){
  let h=imul(i^0x746881,0x9e3779b1)^imul(j^0x503b11,0x85ebca77);
  h=imul(h^(h>>>16),0x7feb352d);h=imul(h^(h>>>15),0x846ca68b);
  return (h^(h>>>16))>>>0;
}
const regions=new Map();
function province(i,j){
  const key=i+j*1048576;
  if(regions.has(key))return regions.get(key);
  const demo=i===0&&j===-1;
  let seed=hash(i,j);
  let site=null;
  // Keep the immediate sea and all old landmarks intact. About one in
  // three distant provinces carries land, and only a small part is a mouth.
  if(demo||(i!==0||j!==0)&&seed<.34*4294967296){
    const r=()=>((seed=imul(seed,1664525)+1013904223>>>0)/4294967296);
    const axis=demo?0:floor(r()*4), tx=[0,1,0,-1][axis],tz=[-1,0,1,0][axis];
    const a=r()*tau,b=r()*tau,c=r()*tau,length=demo?1032:850+r()*228;
    const cross=demo?14:(r()-.5)*266,start=length*.5+23;
    const x=i*cell-start*tx-cross*tz,z=j*cell-start*tz+cross*tx;
    site={tx,tz,x,z,a,b,c,length,discharge:78+20*r(),sections:new Map()};
  }
  if(regions.size>=72)regions.delete(regions.keys().next().value);
  regions.set(key,site);
  return site;
}
function at(x,z){
  if(abs(x)<768&&abs(z)<768)return null;
  return province(floor(x/cell+.5),floor(z/cell+.5));
}
// The bank mask has 100 m of feather on the outer shelf. The broad phase
// only rejects areas which cannot overlap it, including when viewed obliquely.
export function nearRiver(x,z,r=0){
  const s=at(x,z);
  if(!s)return false;
  const a=(x-s.x)*s.tx+(z-s.z)*s.tz, b=(z-s.z)*s.tx-(x-s.x)*s.tz;
  return a>=-156-r&&a<s.length+166+r&&abs(b)<348+r;
}
function section(s,a){
  const cache=s.sections;
  if(cache.has(a))return cache.get(a);
  const p=a*.0151+s.a,q=a*.0312+s.b,k=a*.062+s.c;
  const centre=25*sin(p)+6.5*sin(q)+1.7*sin(k);
  const slope=.3775*cos(p)+.2028*cos(q)+.1054*cos(k);
  const bend=clamp((.00570*sin(p)+.00633*sin(q)+.006535*sin(k))*81,-1,1);
  const pool=smooth(s.length-88,s.length-21,a);
  const cap=max(0,a-s.length+15);
  const flare=1-smooth(-30,64,a),length=sqrt(1+slope*slope);
  const width=(13.4+1.7*sin(a*.047+s.a)+1.21*cos(a*.088+s.c)+1.05*sin(a*.028+s.b)
      +12*flare+29*pool)*length;
  const deep=5.86+.62*cos(a*.0964+s.a)+.65*sin(a*.038+s.c)+1.33*abs(bend)
      +1.61*flare+2.24*pool;
  const stripe=174+28*sin(.011*a+s.b)+12*sin(.037*a+s.c)+6*cos(.092*a+s.a);
  const f={centre,slope,bend,pool,cap,flare,width,deep,stripe,length};
  if(cache.size>=1800)cache.delete(cache.keys().next().value);
  cache.set(a,f);
  return f;
}
// Shared work record for scalar field evaluation. Never returned to callers.
const scratch={};
function sample(x,z){
  const s=at(x,z);
  if(!s)return null;
  const a=(x-s.x)*s.tx+(z-s.z)*s.tz, b=(z-s.z)*s.tx-(x-s.x)*s.tz;
  if(a< -156||a>=s.length+166||abs(b)>=348)return null;
  const f=section(s,a), offset=b-f.centre;
  const sinuous=4.3*sin(.116*b+s.a)+1.46*sin(.258*b+s.b)+2.5*cos(.076*a+.142*b);
  const coast=a+12-.00120*b*b+sinuous;
  const lateral=f.stripe-abs(b)+4*sin(.1*b+.045*a)+1.1*cos(.29*a-.13*b);
  const inland=s.length+58-a-.0017*b*b+sinuous;
  const margin=smin(min(coast,inland),lateral,29);
  if(margin<=-94)return null;
  const influence=smooth(-94,-6,margin);
  const scallop=(.44*sin(.324*a+.11*b)+.92*cos(.149*a+s.b)+.29*sin(.54*b-.41*a));
  const width=f.width+scallop;
  const q=offset/width;
  const reach=q*q+(f.cap*.026)**2;
  const v=scratch;
  v.s=s;v.f=f;v.a=a;v.b=b;v.width=width;v.offset=offset;v.q=q;v.reach=reach;
  v.influence=influence;v.margin=margin;
  return v;
}
function depth(v){
  // Point bars protrude on the inside of a bend; the cut bank is deeper.
  const q=v.q,h=v.reach;
  if(h>=1)return 0;
  return v.f.deep*(1-h*(.60+.40*h))*(1+.41*q*v.f.bend);
}
function bed(v){
  const {a,b,q,reach:h,f,margin}=v;
  // The lake at the head of the valley closes with a rounded beach. Ripples
  // run across the local flow; hills climb behind the flat strip of floodplain.
  const ridge=.082*sin(a*1.76+.44*b+sin(.71*b))+.055*sin(b*2.36-.47*a+f.centre*.55)
       +.046*cos(b*1.19+.81*a)+.108*sin(.611*b+.315*a+f.centre*.19);
  const shoal=.19*sin(.62*b-.176*a)+.14*cos(.49*a+.15*b);
  const setback=max(0,(sqrt(h)-1)*v.width/f.length);
  const hills=5.65+1.93*cos(.038*a-.056*b)+1.45*sin(.071*b+.13*a)+.57*cos(.32*b+.13*a);
  const field=1.48+.65*sin(.197*b+.121*a)+.35*cos(.256*b-.13*a);
  const dry=min(setback*(.69+.19*clamp(q,-1,1)*f.bend),1.26+.16*setback);
  const bank=h<1?-depth(v):smin(dry,field+hills*smooth(4,42,setback),.98);
  const beach=margin<0?margin*.195:margin*.18+.0018*margin*margin;
  return smin(bank,beach,1.79)+ridge+shoal*.79;
}
export function riverBed(x,z,ocean){
  const v=sample(x,z);
  return v?mix(ocean,bed(v),v.influence):ocean;
}
// Avoid double sampling during terrain generation. For an ocean-only tile,
// no auxiliary material buffer is needed.
export function riverTerrain(x,z,ocean,out,index){
  const v=sample(x,z);
  if(!v)return ocean;
  out[index]=Math.round(255*v.influence);
  return mix(ocean,bed(v),v.influence);
}
function blend(v,y){
  // Buoyant fresh water forms a thin plume over the denser seawater.
  // The salinity transition moves inland with depth, not along a hard seam.
  const d=clamp(-y,0,10),spread=12+max(0,24-v.a)*.69;
  const cross=1-smooth(0,spread,max(0,abs(v.offset)-v.width));
  const strength=smooth(-66,52,v.a-6.95*d);
  return strength*cross*v.influence*(1-smooth(1.13,1.72,v.f.cap*.026));
}
export function riverFresh(x,z){
  const v=sample(x,z);
  return v?blend(v,0):0;
}
const openSea=Object.freeze({fresh:0,flowX:0,flowZ:0,along:0,halfWidth:0,offset:0,influence:0});
export function riverAt(x,z,y=-1,t=0,out){
  const v=sample(x,z);
  if(!v)return out?Object.assign(out,openSea):openSea;
  const {s,f,a,offset,width}=v;
  const fresh=blend(v,y),widen=1+min(1.6,max(0,13-a)*.014),q=v.q/widen;
  let flowX=0,flowZ=0;
  if(fresh>0&&abs(q)<1&&f.cap<37){
    // Approximate discharge conservation Q=A*v. A is the integral of the
    // wetted section. Bed shear, back eddies and the tidal salt wedge perturb
    // that mean; use metres per second directly, not a per-frame impulse.
    const h=max(.01,depth(v)+max(0,-v.margin*.18));
    const above=clamp(1+y/h);
    const drag=Math.pow(above,1/6)*smooth(0,.07,above);
    const area=1.44*f.deep*f.width/f.length*widen;
    const axis=clamp(q-.155*f.bend,-1,1);
    const jets=(1-.28*axis*axis)*(1-smooth(.72,1,abs(q)));
    const discharge=min(1.68,s.discharge/area*1.38)*jets;
    const pulse=.026*sin(t*.803+.246*a+q*1.27)+.019*cos(.583*t-.407*a+q*2.53);
    const eddy=max(0,-q*f.bend)*smooth(.49,.81,abs(q))*(1-smooth(.8,1,abs(q)));
    const current=discharge*(1+pulse)-.28*eddy;
    const widthGradient=.0799*cos(a*.047+s.a)-.10648*sin(a*.088+s.c)+.0294*cos(a*.028+s.b);
    const lateral=f.slope+q*widthGradient+(1-q*q)*(.027*sin(a*.37+t*.7)+.057*f.bend*(.57-above));
    const rate=(fresh**.56)*drag*(1-.90*f.pool)*(1-smooth(0,37,f.cap))*current/sqrt(1+lateral*lateral);
    flowX=(-s.tx+s.tz*lateral)*rate;
    flowZ=(-s.tz-s.tx*lateral)*rate;
  }
  const result=out||{};
  result.fresh=fresh;result.flowX=flowX;result.flowZ=flowZ;
  result.along=a;result.halfWidth=width;result.offset=offset;result.influence=v.influence;
  return result;
}
export function riverRegion(x,z){
  const v=sample(x,z);
  if(!v||v.influence<.26)return '';
  if(abs(v.offset)>v.width+max(9,-v.a*.80)||v.f.cap>41)
    return v.influence>.54?'Песчаный берег':'';
  return v.a<51?'Устье реки':v.f.pool>.54?'Речной плёс':'Река';
}
function centrePoint(s,a,cross){
  const f=section(s,a),v=f.centre+cross;
  return {x:s.x+s.tx*a-s.tz*v,y:-2.12,z:s.z+s.tz*a+s.tx*v,
    yaw:Math.atan2(s.tx-s.tz*f.slope,s.tz+s.tx*f.slope)};
}
export function riverDemo(a=-18,cross=0){
  const s=province(0,-1),p=centrePoint(s,a,cross);
  if(a<=0){
    const ahead=centrePoint(s,18,0);
    p.yaw=Math.atan2(ahead.x-p.x,ahead.z-p.z);
  }
  return p;
}
// One nursery per 25.5 metres in the river corridor. A group belongs to the
// cell containing its centre, even when the channel bends across a boundary.
export function riverSchool(i,j,span,n,id){
  const x=(i+.5)*span,z=(j+.5)*span,s=at(x,z);
  if(!s)return null;
  const phase=hash(s.tx?i:j,n)/4294967296;
  const a=(x-s.x)*s.tx+(z-s.z)*s.tz+span*((n-.5)*.49+(phase-.5)*.26);
  if(a< -27||a>s.length+12)return null;
  const f=section(s,a),side=n?-.29:.29,p=centrePoint(s,a,side*f.width);
  if(floor(p.x/span)!==i||floor(p.z/span)!==j)return null;
  p.y=-1.42-.24*f.deep+.62*sin(id*.011);
  return p;
}
