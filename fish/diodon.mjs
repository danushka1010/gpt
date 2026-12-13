/**
 * Diodon holocanthus — procedural longspined porcupinefish.
 * Adult pattern/anatomy references: Florida Museum and Smithsonian STRI.
 * +Z is the head, +Y dorsal. No photographic assets and no dependencies
 * outside the shared Three.js instance and the existing meal clipping hook.
 */
import {coatMealPlane} from './wildlife-kit.mjs?v=36';

export const DIODON_LENGTH=.34;
const {abs, sin, cos, atan2, sqrt, exp, pow, floor, PI, max, min, hypot, imul}=Math, TAU=PI*2;
const clamp=(x,a=0,b=1)=>min(b,max(a,x)),mix=(a,b,t)=>a+(b-a)*t;
const smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a));return t*t*(3-2*t);};
const bell=x=>exp(-x*x);
const v=(x,y,z)=>[x,y,z],add=(a,b)=>v(a[0]+b[0],a[1]+b[1],a[2]+b[2]);
const mul=(a,s)=>v(a[0]*s,a[1]*s,a[2]*s),sub=(a,b)=>add(a,mul(b,-1));
const cross=(a,b)=>v(a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]);
const unit=a=>mul(a,1/(hypot(...a)||1)),vm=(a,b,t)=>v(mix(a[0],b[0],t),mix(a[1],b[1],t),mix(a[2],b[2],t));
const hex=n=>[(n>>>16)/255,(n>>>8&255)/255,(n&255)/255];
const linear=x=>x<.04045?x/12.92:pow((x+.055)/1.055,2.4);
const white=[1,1,1], c=n=>hex(n).map(linear);
const H=(a,b,s=0)=>{
  let h=(imul(a,0x1f123bb5)^imul(b,0x5f356495)^s)|0;
  h=imul(h^(h>>>16),0x7feb352d);h=imul(h^(h>>>15),0x846ca68b);
  return ((h^(h>>>16))>>>0)/4294967296;
};

// z, half-width, half-height, centre y (both states), inflated z.
const table=[
 [-.450,.026,.038,.008,.029,.039,.009,-.456],
 [-.391,.052,.059,.009,.079,.074,.003,-.411],
 [-.336,.101,.105,.012,.201,.198,-.027,-.369],
 [-.270,.157,.155,.014,.332,.324,-.059,-.317],
 [-.198,.209,.205,.014,.420,.419,-.078,-.248],
 [-.109,.247,.246,.012,.467,.486,-.089,-.159],
 [-.010,.274,.276,.008,.491,.524,-.094,-.053],
 [ .087,.286,.288,.005,.480,.514,-.091, .060],
 [ .177,.287,.279,.000,.447,.470,-.079, .154],
 [ .266,.278,.260,-.004,.384,.387,-.059, .256],
 [ .344,.263,.234,-.010,.321,.294,-.038, .340],
 [ .411,.240,.197,-.021,.264,.222,-.024, .410],
 [ .466,.198,.153,-.033,.213,.165,-.036, .469],
 [ .514,.148,.107,-.047,.163,.114,-.052, .518],
 [ .548,.102,.071,-.051,.107,.076,-.057, .552],
 [ .573,.046,.033,-.055,.046,.033,-.060, .575],
 [ .578,.002,.002,-.060,.002,.002,-.066, .580]
];
const MINZ=table[0][0], MAXZ=table.at(-1)[0], pcol=(row,k)=>row[k];
function ring(z){
  let i=1;while(i<table.length-1&&z>table[i][0])i++;
  const b=table[i-1],d=table[i],a=table[max(0,i-2)],e=table[min(i+1,table.length-1)],span=d[0]-b[0],t=clamp((z-b[0])/span);
  return [1,2,3,4,5,6,7].map(j=>{
    const m=(pcol(d,j)-pcol(a,j))*span/(d[0]-a[0]),n=(pcol(e,j)-pcol(b,j))*span/(e[0]-b[0]);
    return b[j]+t*(m+t*(3*(d[j]-b[j])-2*m-n+t*(m+n-2*(d[j]-b[j]))));
  });
}
function hide(z,angle){
  const [w,h,y,W,B,Y,Z]=ring(z),s=sin(angle),n=cos(angle);
  const keel=1-.062*n,stern=1-.041*n;
  return [v(w*s*keel,y+h*n,z),v(W*s*stern,Y+B*n,Z)];
}
function surfBasis(z,a){
  const [r,p]=hide(z,a), z0=hide(max(MINZ,z-.0012),a),z1=hide(min(MAXZ,z+.0012),a),a0=hide(z,a-.006),a1=hide(z,a+.006);
  const bz=z1.map((q,i)=>unit(sub(q,z0[i]))),ba=a1.map((q,i)=>unit(sub(q,a0[i])));
  return {p:r,q:p,n:cross(bz[0],ba[0]),N:cross(bz[1],ba[1]),along:bz[0],Along:bz[1],a:ba[0],A:ba[1]};
}

class Loft {
  constructor(){this.pos=[];this.puff=[];this.swing=[];this.tint=[];this.uv=[];this.fin=[];this.idx=[];this.seams=[];}
  put(p,q,tone=white,uv=[0,0,0,0],fin=[0,0,0,0],mid=[0,0,0]){
    const i=this.pos.length/3;this.pos.push(...p);this.puff.push(...q);this.swing.push(...mid);
    this.tint.push(...tone);this.uv.push(...uv);this.fin.push(...fin);return i;
  }
  grid(rings,steps,point,{reverse=false,join=false}={}){
    const i=this.pos.length/3;
    for(let j=0;j<=rings;j++){
      for(let k=0;k<=steps;k++)this.put(...point(j/rings,k/steps,j,k));
      if(join)this.seams.push([i+j*(steps+1),i+j*(steps+1)+steps]);
    }
    for(let j=0;j<rings;j++)for(let k=0;k<steps;k++){
      const a=i+j*(steps+1)+k,b=a+1,d=a+steps+1,e=d+1;
      if(reverse)this.idx.push(a,b,d,b,e,d);else this.idx.push(a,d,b,b,d,e);
    }
  }
  geometry(T){
    const g=new T.BufferGeometry(),full=new T.BufferGeometry();
    const a=(x,n)=>new T.Float32BufferAttribute(x,n);
    g.setAttribute('position',a(this.pos,3));g.setAttribute('color',a(this.tint,3));
    g.setAttribute('uvDio',a(this.uv,4));g.setAttribute('finDio',a(this.fin,4));
    g.setAttribute('puffedDio',a(this.puff,3));g.setAttribute('swingDio',a(this.swing,3));
    g.setIndex(this.idx);g.computeVertexNormals();
    full.setAttribute('position',g.attributes.puffedDio);full.setIndex(g.index);full.computeVertexNormals();
    for(const attr of [g.attributes.normal,full.attributes.normal]){
      for(const [i,j] of this.seams){
        const p=unit(v(attr.getX(i)+attr.getX(j),attr.getY(i)+attr.getY(j),attr.getZ(i)+attr.getZ(j)));
        attr.setXYZ(i,...p);attr.setXYZ(j,...p);
      }
    }
    g.setAttribute('normalDio',full.attributes.normal);full.dispose();
    g.computeBoundingBox();
    g.userData.restBounds=g.boundingBox.clone();
    const bounds=new T.Box3().setFromArray(this.puff);
    g.userData.puffedBounds=bounds.clone();
    g.boundingBox.union(bounds).expandByScalar(.058);
    g.boundingSphere=g.boundingBox.getBoundingSphere(new T.Sphere());return g;
  }
}

// Skin is laid in rest-space along the spine; markings stretch with the
// stomach rather than drifting on the inflated world-space model.
function atlas(T){
  const w=512,h=256,data=new Uint8Array(w*h*4),ny=32,nx=21;
  const spots=Array.from({length:nx*ny},(_,i)=>{
    const x=i%nx,y=i/nx|0;
    return {cx:x+.15+.70*H(x,y,431),cy:y+.15+.70*H(x,y,982),
      a:TAU*H(x,y,327),r:.112+.139*H(x,y,165),st:.74+.27*H(x,y,413),
      warm:.50+.50*H(x,y,514),omit:H(x,y,109)>.81};
  });
  const tan=hex(0xb69d80),pale=hex(0xe4e1cb),olive=hex(0x93866a),brown=hex(0x59463a),black=hex(0x25201b),umber=hex(0x775944);
  for(let y=0;y<h;y++){
    const t=(y+.5)/h,a=t*TAU,up=cos(a),ys=t*ny;
    const belly=smooth(-.20,-.82,up),back=smooth(.14,.94,up);
    for(let x=0;x<w;x++){
      const s=(x+.5)/w,xs=s*nx,xx=xs|0,yy=ys|0;
      const sw=s+.014*sin(a*7.0+s*29+.31*cos(a*4))+.009*sin(a*13.0-s*18)+.005*sin(a*23.0+s*43);
      const warp=up+.049*sin(a*9.0+s*39)+.043*sin(a*14+s*42)+.028*sin(a*23-s*43);
      const shoulder=bell((sw-.587+.024*sin(4*a+1.9)+.013*cos(9*a))/.092)*smooth(-.38,.47,warp);
      const crown=bell((sw-.813+.026*cos(2*a)+.015*sin(3*a))/.047)*smooth(-.65,-.07,warp)*smooth(.966,.76,sw);
      const dorsal=bell((sw-.228-.021*sin(a*6.3))/.088)*smooth(.36,.75,warp);
      const flank=bell((sw-.477-.024*sin(8*a))/.087)*bell((warp-.30-.11*sin(a*3.0))/.26)*.82;
      const saddles=clamp(max(.91*shoulder,crown,.91*dorsal,.90*flank));
      const cloud=.50+.18*sin(a*5+34*s+.51*sin(a*17-15*s))+.12*cos(a*12-46*s)+.13*sin(a*23+107*s);
      const curl=.51+.20*sin(5*a+62*s+1.64*cos(a*4.0+17.0*s))+.16*cos(a*11.0-s*43.6)+.11*sin(a*19.0+76.2*s);
      const cloud2=.50+.20*sin(a*38.0+s*171.1+sin(a*6.0+s*28.2))+.17*cos(a*26.0-s*215.5)+.13*sin(a*58.0-155.9*s);
      let q=vm(vm(tan,olive,back*(.59+.31*curl)),pale,belly*(.88+.07*cloud));
      q=vm(q,umber,(.13+.13*curl+.12*cloud2)*(1-.91*belly));
      q=vm(q,umber,smooth(.085,.62,saddles)*(.38+.10*curl));
      q=vm(q,brown,smooth(.28,.76,saddles)*(.65+.27*curl));
      const faceMask=bell((sw-.857)/.063)*bell((warp-.39)/.31);
      q=vm(q,umber,faceMask*.37);
      let dot=0;
      if(up>-.70&&s>.06&&s<.969){
        for(let j=-1;j<=1;j++)for(let i=-1;i<=1;i++){
          const a0=xx+i,b0=yy+j;if(a0<0||a0>=nx)continue;
          const p=spots[((b0+ny)%ny)*nx+a0];if(p.omit)continue;
          const dx=xs-p.cx,dy=ys-p.cy+(b0<0?ny:b0>=ny?-ny:0);
          if(abs(dx)>.38||abs(dy)>.38)continue;
          const u=cos(p.a)*dx+sin(p.a)*dy,w0=(cos(p.a)*dy-sin(p.a)*dx)/p.st;
          const ang=atan2(w0,u),d=hypot(u,w0)*(1+.16*sin(ang*3+p.a)+.067*sin(ang*5+.4*p.a)+.032*cos(ang*7));
          dot=max(dot,(1-smooth(p.r*.67,p.r*1.13,d))*p.warm);
        }
        dot*=smooth(-.73,-.36,up)*smooth(.065,.15,s)*smooth(.97,.91,s);
      }
      const hash=H(x,y,721),silt=H(x>>2,y>>2,731),grain=H(x>>1,y>>1,739);
      const pore=(1-smooth(.17,.35,grain))*(.34+.66*H(x>>1,y>>1,715));
      const grit=.923+.053*cloud+.035*cloud2+.046*hash+.023*silt-.038*pore;
      q=vm(q,black,dot*(.86+.07*cloud2));
      const j=4*(y*w+x);data[j]=min(255,(q[0]*grit*255+.5)|0);data[j+1]=min(255,(q[1]*grit*255+.5)|0);
      data[j+2]=min(255,(q[2]*grit*255+.5)|0);
      data[j+3]=clamp(132+26*(hash-.5)+25*(silt-.5)+27*(cloud2-.5)-34*pore-8*dot,0,255);
    }
  }
  const t=new T.DataTexture(data,w,h,T.RGBAFormat,T.UnsignedByteType);
  // sRGB conversion is explicit only for the colour channels, retaining
  // alpha as a linear relief channel and compatibility with reef renderer.
  t.wrapT=T.RepeatWrapping;t.magFilter=T.LinearFilter;t.minFilter=T.LinearMipmapLinearFilter;
  t.generateMipmaps=true;t.anisotropy=4;t.needsUpdate=true;t.name='Diodon • dermal pigment, pores and brown bars';return t;
}

function shell(B,small){
  B.grid(small?30:66,small?30:60,(u,t)=>{
    const z=mix(MINZ,MAXZ,u),[a,b]=hide(z,t*TAU);
    return [a,b,white,[u,t,0,0]];
  },{join:true});
}

function needles(B,small){
  const count=small?12:15;
  for(let i=0;i<count;i++){
    const m=small?max(5,12-((i<2||i>9)?4:0)):max(6,16-((i<2||i>12)?5:0));
    for(let j=0;j<m;j++){
      const rand=H(i,j,531),ray=H(i,j,325),offset=rand-.5;
      const a=TAU*(j+.265*(i%2)+.27*offset)/m;
      const zz=mix(.495,-.300,i/(count-1));
      const z=zz+.026*(H(i,j,714)-.5)+.014*cos(a+.6);
      // Lips and orbit are bare. The peduncle also carries no spines.
      const aa=acosSafe(cos(a));
      if(z>.430&&aa>1.35||z>.331&&z<.492&&aa>.76&&aa<1.69||
         z>.043&&z<.202&&abs(aa-1.59)<.29||
         z<-.197&&z>-.325&&(aa<.21||aa>2.93)||
         z>.433&&aa>2.06||H(i,j,993)>.96)continue;
      const o=surfBasis(z,a), nr=unit(o.n),nq=unit(o.N);
      const nr1=unit(add(mul(o.along,-1.07),add(mul(nr,.114+.120*ray),mul(o.a,offset*.32))));
      const nq1=unit(add(mul(nq,1.10),add(mul(o.A,offset*.34),mul(o.Along,-.19-.20*ray))));
      const radius=(.0061+.0034*ray)*(small?1.15:1);
      const length=(.108+.071*pow(rand,.69)+.025*ray)*(1+.172*bell((z-.32)*5.5)-.25*smooth(-.12,-.31,z));
      const base=sub(o.p,mul(nr,.005)),infl=sub(o.q,mul(nq,.0065));
      const mid=vm(base,infl,.5),md=unit(vm(nr1,nq1,.5)),tint=H(i,j,345);
      const uFor=d=>unit(cross(d,abs(d[1])>.88?v(1,0,0):v(0,1,0)));
      const u0=uFor(nr1),u1=uFor(nq1),uM=uFor(md), f0=cross(nr1,u0),f1=cross(nq1,u1),fM=cross(md,uM);
      const k0=vm(c(0x685442),c(0xa18a6a),tint),k1=vm(c(0xad9473),c(0xded0b4),tint),k2=vm(c(0x867961),c(0xd6c6a8),rand);
      const point=(p,d,u,v0,t,r0,r1,fall)=>[
        p[0]+d[0]*length*t+u[0]*(r0+.014*t*t*offset)+v0[0]*r1+nr[0]*fall,
        p[1]+d[1]*length*t+u[1]*(r0+.014*t*t*offset)+v0[1]*r1+nr[1]*fall,
        p[2]+d[2]*length*t+u[2]*(r0+.014*t*t*offset)+v0[2]*r1+nr[2]*fall
      ];
      B.grid(small?3:5,small?5:7,(t,s)=>{
        const ang=s*TAU,r=radius*(.063+.937*pow(1-t,1.29))*(1+.37*bell((t-.095)*10));
        const w=r*cos(ang),h=r*.76*sin(ang),fall=-.016*t*t;
        const p=point(base,nr1,u0,f0,t,w,h,fall),q=point(infl,nq1,u1,f1,t,w,h,0),half=point(mid,md,uM,fM,t,w,h,fall*.50);
        let tone=vm(k0,k1,smooth(.035,.48,t));tone=vm(tone,k2,smooth(.64,1,t)*(.66+.26*ray));
        tone=vm(tone,k0,bell((t-.23-.04*rand)*5.9)*(.30+.19*ray));
        return [p,q,tone,[t,s,1,tint],[0,0,0,0],sub(half,vm(p,q,.5))];
      },{reverse:true,join:true});
    }
  }
}
const acosSafe=Math.acos;

function eyes(B,small){
  for(const side of [-1,1]){
    const anchor=surfBasis(.390,1.085*side), axis=unit(v(side*.945,.151,.286)), horiz=unit(cross(v(0,1,0),axis)),vertical=unit(cross(axis,horiz));
    const eyeBase=(p,n)=>add(p,mul(n,-.0062));
    const cp=eyeBase(anchor.p,axis),cq=eyeBase(anchor.q,axis),r=.0872;
    const point=(center,x,y,z)=>add(center,add(mul(horiz,x),add(mul(vertical,y),mul(axis,z))));
    B.grid(small?9:15,small?20:42,(r0,t)=>{
      const a=t*TAU,X=cos(a)*r0,Y=sin(a)*r0,x0=X*r,y0=Y*r*.89;
      const dome=.029*pow(max(0,1-.97*r0*r0),.76)-.007*r0*r0;
      const c0=r0>.96?c(0x45392d):c(0xffffff);
      return [point(cp,x0,y0,dome),point(cq,x0,y0,dome),c0,[X,Y,3,side]];
    },{join:true,reverse:true});
    B.grid(small?6:10,small?20:42,(r0,t)=>{
      const a=t*TAU,d=mix(.935,1.26,r0),x=cos(a)*r*d,y=sin(a)*r*.89*d;
      const tube=.0017+.0071*bell((r0-.27)*4.2)-.049*smooth(.40,1,r0);
      const dark=c(0x796251), grey=c(0x9f8868),shadow=c(0x46372c);
      const k=.42+.23*sin(a*2+.4)+.12*sin(a*7.0+.6)+.11*sin(a*11.0);
      const tone=vm(vm(dark,grey,k),shadow,smooth(.41,1,r0)*(.52+.34*sin(a)));
      return [point(cp,x,y,tube),point(cq,x,y,tube),tone,[d,t,4,.8]];
    },{join:true,reverse:true});
  }
}
// The maxillary rim follows the actual loft. The shader opens the matching
// oval in the skin, revealing attached tissue and two smooth dental plates,
// not a separate funnel stuck onto the front of the fish.
function facialZ(x,y,inflated){
  let lo=.402,hi=MAXZ;
  for(let i=0;i<15;i++){
    const z=(lo+hi)*.5,s=ring(z);
    const w=inflated?s[3]:s[0],h=inflated?s[4]:s[1],dy=(y-(inflated?s[5]:s[2]))/(h||1);
    const dx=x/(w*(1-.060*dy)||1);
    if(dx*dx+dy*dy<1.)lo=z;else hi=z;
  }
  return inflated?ring(lo)[6]:lo;
}
function mouth(B,small){
  const pale=c(0xad997b),wet=c(0x8f7763),rim=c(0x765749),oral=c(0x1f1515),palate=c(0x442322);
  function shape(r,a,depth=0){
    const u=cos(a),x=.099*r*u,y=-.065+.0158*r*sin(a)+.0058*pow(abs(u)*r,1.78),yf=y-.005;
    const z=facialZ(x,y,false)+depth,Z=facialZ(x,yf,true)+depth;
    return [v(x,y,z),v(x,yf,Z)];
  }
  B.grid(small?5:10,small?23:44,(u,t)=>{
    const a=t*TAU,s=sin(a),r=mix(.654,1.47,u);
    const lip=.0062*bell((u-.34)*5.8)-.0029*smooth(.71,1,u);
    const [p,q]=shape(r,a,lip);
    let tone=vm(rim,wet,smooth(.05,.39,u));
    tone=vm(tone,pale,smooth(.28,1,u)*.85);
    tone=vm(tone,c(0xc1a98a),.16*bell((u-.45)*5.)*smooth(-.95,.70,s));
    const role=mix(-.96,.28,smooth(-.39,.40,s))*(1-smooth(.24,.90,u));
    return [p,q,tone,[u,t,5,.29],[5,1,0,role]];
  },{join:true,reverse:true});
  B.grid(small?4:8,small?23:44,(r,t)=>{
    const a=t*TAU,s=sin(a),[p,q]=shape(r*.91,a,-.013+.011*pow(r,.75));
    const j=mix(-.87,.26,smooth(-.62,.53,s));
    return [p,q,vm(oral,palate,pow(r,.89)*(.41+.12*s)),[r,t,5,.093],[5,1,0,j*r]];
  },{join:true,reverse:true});
  for(const upper of [-1,1]){
    B.grid(small?4:7,small?14:22,(u,t)=>{
      const k=2*t-1,roll=sqrt(max(0,1-k*k)),x=.062*k*(.83+.17*sin(PI*u));
      const y=-.065+upper*(.004+.019*(u-.39)*roll)+.011*k*k;
      const z=facialZ(x,y,false)-.020+.005*sin(PI*u)-.023*k*k;
      const Z=facialZ(x,y-.005,true)-.020+.005*sin(PI*u)-.023*k*k;
      const pigment=vm(c(0xa9977d),c(0xddd0af),.29+.55*sin(PI*u)*(1-.28*abs(k)));
      return [v(x,y,z),v(x,y-.005,Z),pigment,[u,t,5,.19],[6,1,0,upper<0?-.96:.28]];
    },{reverse:upper>0});
  }
  for(const side of [-1,1]){
    // Two small, paired olfactory openings in a flat fleshy flap.
    const n=surfBasis(.506,.92*side),d=unit(n.n),D=unit(n.N),ux=unit(cross(v(0,1,0),d)),uq=unit(cross(v(0,1,0),D));
    B.grid(4,small?12:18,(r,t)=>{
      const a=t*TAU,x=.0134*r*cos(a),y=.0084*r*sin(a);
      const h=.0010+.0033*bell((r-.65)*5),p=add(n.p,add(mul(ux,x),add(mul(cross(d,ux),y),mul(d,h))));
      const q=add(n.q,add(mul(uq,x),add(mul(cross(D,uq),y),mul(D,h))));
      const pore1=bell((x-.0047)*220)*bell((y+.001)*360),pore2=bell((x+.0049)*230)*bell((y-.001)*340);
      return [p,q,vm(c(0xa89574),c(0x35291f),max(pore1,pore2)*.8),[r,t,4,1]];
    },{reverse:true,join:true});
    const b=surfBasis(.516,2.70*side);
    B.grid(small?3:7,small?6:9,(t,o)=>{
      const a=o*TAU,r=.0064*pow(max(.015,1-t),.74),d=v(side*.005*t+r*sin(a),-.018*t,-.009*t*t+r*cos(a));
      return [add(b.p,d),add(b.q,d),vm(c(0x9c886c),c(0xbcab8e),t),[t,o,4,.5]];
    },{join:true});
  }
}
function gills(B,small){
  for(const s of [-1,1]){
    B.grid(small?12:22,small?4:8,(u,t)=>{
      const a=(1.213+.666*u)*s,shade=pow(sin(u*PI),.76),area=(2*t-1);
      const z=.165+.033*bell((u-.18)*2.4)+.012*u+.0097*area*shade;
      const f=surfBasis(z,a),lip=.0024+.0056*bell((area-.54)*3.8)*shade;
      const tone=vm(c(0xa48f72),c(0x36271f),bell((area+.16)*3.48)*shade*.88);
      return [add(f.p,mul(unit(f.n),lip)),add(f.q,mul(unit(f.N),lip)),tone,[u,t,4,.9]];
    },{reverse:s<0});
  }
}

function fins(B,small){
  const finColor=(u,t,i)=>{
    const tone=vm(c(0x88795d),c(0xbab29b),smooth(.065,.92,t));
    const base=vm(tone,c(0x8c7c65),u*.27+.22);
    return vm(base,c(0xc4bfaa),smooth(.57,1,t)*(.40+.15*sin(i*.97+u)));
  };
  for(const side of [-1,1]){
    B.grid(small?9:18,small?20:43,(t,u)=>{
      const z=.126+.071*u,angle=(1.42+.36*u)*side,base=surfBasis(z,angle);
      const T=sin(u*PI),span=.052+.151*pow(T,.82)+.018*u;
      const d=v(side*span*t,(-.023+.033*cos(PI*u))*t-.030*pow(t,1.7)*T,-(.150+.096*u)*t+.016*sin(PI*t));
      const D=v(d[0]*.89,d[1]-.023*t,d[2]*.91);
      const p=add(sub(base.p,mul(unit(base.n),.016)),d),q=add(sub(base.q,mul(unit(base.N),.020)),D);
      return [p,q,finColor(u,t,1),[t,u,2,1],[1,t,side,u]];
    },{reverse:side<0});
  }
  for(const up of [-1,1]){
    B.grid(small?7:15,small?15:32,(t,u)=>{
      const z=mix(up>0?-.056:-.126,up>0?-.327:-.376,u),angle=up>0?0:PI;
      const f=hide(z,angle),arc=pow(sin(PI*u),.77);
      const height=up>0?.022+.108*arc:.018+.090*arc;
      const p=add(f[0],v(0,up*(height*t-.013),-(.061+.075*u)*t));
      const q=add(f[1],v(0,up*(height*.81*t-.016),-(.058+.073*u)*t));
      const mode=up>0?2:3;
      return [p,q,finColor(u,t,mode),[t,u,2,mode],[mode,t,up,u]];
    },{reverse:up<0});
  }
  B.grid(small?10:21,small?18:40,(t,u)=>{
    const arc=pow(sin(PI*u),.62),y=(2*u-1)*.041;
    const ey=(2*u-1)*(.128+.056*arc),z=mix(-.413,-.746+.099*(1-arc),t);
    const x=.018*sin(PI*t)*cos(PI*u)+.006*t*t*sin(u*PI);
    const p=v(x,mix(y,ey,t),z),q=v(x*.74,mix(y+.003,ey*.93,t),z-.0016*(1-t));
    return [p,q,finColor(u,t,4),[t,u,2,4],[4,t,1,u]];
  },{reverse:true});
}

const cache=new WeakMap();
function library(T){
  let l=cache.get(T);
  if(!l){
    l={atlas:atlas(T),geometries:[]};
    cache.set(T,l);
  }
  return l;
}
function model(T,small){
  const l=library(T),j=small?1:0;
  if(!l.geometries[j]){
    const b=new Loft();shell(b,small);needles(b,small);eyes(b,small);mouth(b,small);gills(b,small);fins(b,small);
    l.geometries[j]=b.geometry(T);
  }
  return {g:l.geometries[j],map:l.atlas};
}

// Warming is deferred until the first catalog paint. Synchronous selection
// still works if the player reaches the picker before the queue does.
export function prewarmDiodon(T,school=false){
  const j=school?1:0;
  if(cache.get(T)?.geometries[j])return Promise.resolve();
  return new Promise((resolve,reject)=>{
    const build=()=>{try{model(T,school);resolve();}catch(error){reject(error);}};
    if(globalThis.requestIdleCallback)globalThis.requestIdleCallback(build,{timeout:760});else setTimeout(build,0);
  });
}

const vary=`
  varying vec4 vDioTex;
  varying vec3 vDioWorld;
  varying vec3 vDioOral;
`;
const vertex=`
  attribute vec4 uvDio;
  attribute vec4 finDio;
  attribute vec3 puffedDio;
  attribute vec3 swingDio;
  attribute vec3 normalDio;
  uniform vec4 uDioPose;
  uniform vec4 uDioMotion;
  uniform float uDioT;
`+vary+`
  vec3 dioMove(vec3 p){
    float q=uDioPose.x, m=uDioPose.y, g=uDioPose.z, jaw=uDioPose.w;
    float steer=uDioMotion.x,rest=uDioMotion.y, air=uDioMotion.z;
    float mode=finDio.x,a=finDio.y,s=finDio.z,w=finDio.w;
    float swim=(1.-.82*rest)*(1.-.72*air),quiet=1.-.49*q;
    float throat=(p.z-.185)*7.8;
    p.x*=1.+.018*(1.-.76*q)*swim*(.46+.54*sin(m*.49-.51))*exp(-throat*throat);
    if(mode>4.5){
      p.y+=jaw*w*.064;
      p.z+=jaw*.019*(.40+.60*step(0.,w))*abs(w);
      if(mode>5.5)p.z+=smoothstep(.17,.76,jaw)*.039;
    } else if(mode>.5&&mode<1.5){
      float phase=m*.93+s*.211+a*.96+.39*w;
      float flap=(sin(phase)+.18*sin(2.52*phase+1.28))*a*a;
      p.y+=flap*(.052+.052*g)*swim*quiet;
      p.x+=s*a*a*(.039*cos(phase)*swim*quiet-rest*.103);
      p.z+=flap*.064*swim*quiet;
    } else if(mode<3.5&&mode>1.5){
      p.x+=a*a*sin(m*1.08+a*1.24+s*.69)*(.022+.035*g)*swim*quiet;
      p.y-=s*rest*.039*a*a;
    }
    float tail=smoothstep(.160,.744,-p.z);
    float wave=sin(m*.431+tail*1.75)+.15*sin(m*.865+.7);
    p.x+=(wave*(.022+.106*g)*swim*quiet-steer*.095)*tail*tail;
    p.z+=.024*tail*tail*abs(wave)*g*swim+.009*rest*tail;
    p.x+=sin(uDioT*4.3)*.0030*rest*tail;
    return p;
  }
`;
const frag=vary+`
  uniform sampler2D uDioMap;
  uniform float uDioT;
  uniform vec4 uDioPose;
  vec3 dioLinear(vec3 c){
    return pow((max(vec3(0.),c)+vec3(.055))/1.055,vec3(2.4));
  }
`;
const mapColor=`
  float dioKind=vDioTex.z;
  vec2 dioUV=vDioTex.xy;
  vec4 dioSkin=vec4(1.,1.,1.,.5);
  float dioGloss=.43;
  float finHair=0.;
  float finRelief=0.;
  if(dioKind<.5){
    if(vDioOral.z>.498){
      float mouthX=vDioOral.x/.0973;
      float mouthY=(vDioOral.y+.065+.005*uDioPose.x+
                    .022*uDioPose.w-.0055*pow(abs(mouthX),1.78))/
                    (.0128+.035*uDioPose.w);
      if(mouthX*mouthX+mouthY*mouthY<.91)discard;
    }
    dioSkin=texture2D(uDioMap,dioUV);
    diffuseColor.rgb *= dioLinear(dioSkin.rgb);
    dioGloss=.38+.23*(1.-dioSkin.a)-.079*uDioPose.x;
  }else if(dioKind<1.5){
    float fluted=.50+.50*sin(dioUV.y*28.2+1.82*dioUV.x+3.0*vDioTex.w);
    float collagen=sin(dioUV.x*129.+dioUV.y*17.);
    diffuseColor.rgb*=mix(.89,1.00,uDioPose.x)+.09*fluted-.044*collagen;
    diffuseColor.rgb*=.83+.12*smoothstep(.0,.58,dioUV.x)+.06*fluted;
    dioGloss=.42-.12*dioUV.x;
  }else if(dioKind<2.5){
    float radial=dioUV.y*mix(14.,23.,step(abs(vDioTex.w-1.),.2));
    radial+=.11*sin(2.6*dioUV.x+vDioTex.w)+.095*sin(19.*dioUV.y)*dioUV.x;
    float rayPhase=6.283185*radial+dioUV.x*.51;
    float rays=pow(.50+.50*cos(rayPhase),2.63);
    float branches=pow(.5+.5*cos(2.*rayPhase+.53*sin(13.*dioUV.x)),4.);
    float aa=1.-smoothstep(.16,.57,fwidth(radial));
    finHair=(rays+branches*.28*smoothstep(.45,.91,dioUV.x))*aa;
    finRelief=finHair*.66;
    float crosscut=.50+.50*sin(dioUV.x*119.+2.6*sin(radial*2.38));
    diffuseColor.rgb *= .79+.28*finHair+.063*crosscut;
    dioGloss=.37+.21*(1.-finHair);
  }else if(dioKind<3.5){
    float r=length(dioUV),p=atan(dioUV.y,dioUV.x),a=max(.003,fwidth(r));
    float pupilAt=.757+.009*sin(p*3.0+.3)+.007*cos(p*7.0);
    float iris=(.46+.17*sin(p*44.+r*5.196152)+.17*sin(p*66.+r*19.3)+.135*sin(p*157.-r*15.6));
    vec3 amber=mix(vec3(.078,.051,.029),vec3(.36,.247,.124),clamp(iris,0.,1.)*smoothstep(.67,.90,r)+.13);
    float edge=1.-smoothstep(.914,.988,r);
    float corona=exp(-pow((r-.823)/.046,2.))*edge;
    vec3 inside=mix(vec3(.0050,.0092,.0092),vec3(.013,.022,.023),smoothstep(.19,.69,r));
    vec3 pig=mix(vec3(.049,.035,.026),amber+vec3(.034,.026,.016)*corona,edge);
    diffuseColor.rgb *= mix(inside,pig,smoothstep(pupilAt-a,pupilAt+a,r));
    dioGloss=mix(.131,.249,smoothstep(.67,.97,r));
  }else{
    dioGloss=dioKind<4.5?.42:.33+vDioTex.w*.24;
  }
`;
const shade=`
  if(dioKind<.5||(dioKind>1.5&&dioKind<2.5)){
    float dioHeight=dioKind<.5?dioSkin.a:finRelief;
    vec3 q0=dFdx(-vViewPosition),q1=dFdy(-vViewPosition);
    vec3 w0=cross(q1,normal),w1=cross(normal,q0);
    float det=dot(q0,w0);
    if(abs(det)>1.e-16){
      vec3 perturb=-(w0*dFdx(dioHeight)+w1*dFdy(dioHeight))*sign(det);
      normal=normalize(normal*abs(det)+perturb*(dioKind<.5?.000068:.000073));
    }
  }
`;
const optical=`
  vec3 ocean=vDioWorld;
  float ray=.50+.27*sin(22.1*ocean.x+9.5*ocean.z+1.85*uDioT+sin(19.0*ocean.z-uDioT))+
               .23*cos(ocean.x*16.3-ocean.z*13.5-1.48*uDioT);
  float water=1.-smoothstep(-.02,.14,ocean.y);
  float caustic=pow(clamp(ray,0.,1.),6.2)*exp(min(0.,ocean.y)*.09)*water;
  if(dioKind<2.5)outgoingLight *= 1.+.083*caustic;
  if(dioKind>1.5&&dioKind<2.5){
    float thin=smoothstep(.12,.86,dioUV.x)*(.45+.55*(1.-finHair));
    vec3 membrane=outgoingLight*.68+diffuseColor.rgb*vec3(.139,.194,.166);
    membrane+=vec3(.060,.116,.111)*water;
    outgoingLight=mix(outgoingLight,membrane,thin*.58);
  }
  if(dioKind>2.5&&dioKind<3.5){
    vec2 fp=(dioUV-vec2(-.19*vDioTex.w,.326))*vec2(9.4,12.0);
    vec2 fb=(dioUV-vec2(.195,-.075))*vec2(7.4,14.5);
    float sparkle=exp(-dot(fp,fp)*3.35)*.20+exp(-dot(fb,fb)*1.11)*.027;
    outgoingLight+=vec3(.71,.82,.91)*sparkle;
  }
  #include <opaque_fragment>
`;

function surface(T,map,pose,motion,time,small){
  const mat=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,metalness:.0,roughness:.47});
  mat.name='Diodon • spotted hide, ivory spines, amber eyes';mat.customProgramCacheKey=()=>small?'diodon-low-v45':'diodon-hero-v45';
  mat.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,{uDioMap:{value:map},uDioPose:{value:pose},uDioMotion:{value:motion},uDioT:time});
    shader.vertexShader=vertex+shader.vertexShader
      .replace('#include <beginnormal_vertex>',`
        #include <beginnormal_vertex>
        objectNormal=normalize(mix(objectNormal,normalDio,uDioPose.x));
        if(finDio.x>.5&&finDio.x<4.5){
          float a=finDio.y*finDio.y*sin(uDioPose.y)*.21*(1.-uDioMotion.y);
          objectNormal=normalize(vec3(objectNormal.x,objectNormal.y*cos(a)-objectNormal.z*sin(a),objectNormal.z*cos(a)+objectNormal.y*sin(a)));
        }
      `)
      .replace('#include <begin_vertex>',`#include <begin_vertex>
        vDioTex=uvDio;
        float dioPuff=uDioPose.x;
        transformed=dioMove(transformed+(puffedDio-position)*dioPuff+swingDio*(4.*dioPuff*(1.-dioPuff)));
        vDioOral=transformed;
        vDioWorld=(modelMatrix*vec4(transformed,1.)).xyz;
      `);
    shader.fragmentShader=frag+shader.fragmentShader
      .replace('#include <map_fragment>',mapColor)
      .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\nroughnessFactor=dioGloss;')
      .replace('#include <normal_fragment_maps>','#include <normal_fragment_maps>\n'+shade)
      .replace('#include <opaque_fragment>',optical);
  };
  return mat;
}

let rigNumber=0;
export function makeDiodon(T,{school=false}={}){
  const {g,map}=model(T,school),b=g.userData.restBounds,mScale=DIODON_LENGTH/(b.max.z-b.min.z);
  const root=new T.Group();root.name='Длинноиглый диодон';root.rotation.order='YXZ';
  const pose=new T.Vector4(),motion=new T.Vector4(),time={value:0};
  const mat=surface(T,map,pose,motion,time,school),mesh=new T.Mesh(g,mat);
  mesh.name='Длинноиглый диодон · skin, spines and fins';mesh.scale.setScalar(mScale);root.add(mesh);
  root.userData.mouth=new T.Vector3(0,-.063,.583).multiplyScalar(mScale);
  root.userData.rigMetres=DIODON_LENGTH;
  const showUntilMouth=coatMealPlane(T,mat,'vDioWorld');
  let phase=TAU*(.318309886*(rigNumber++)%1),drive=0,gape=0,steer=0,rest=0,air=0,closed=false,cachePose=null;
  const pAttr=g.attributes.position.array,qAttr=g.attributes.puffedDio.array,mAttr=g.attributes.swingDio.array,fAttr=g.attributes.finDio.array;
  function update(dt,speed,t,opt={}){
    const delta=clamp(Number.isFinite(dt)?dt:0,0,.17),damp=k=>1-exp(-delta*k);
    t=Number.isFinite(t)?t:0;
    const target=clamp(Number.isFinite(opt.puff)?opt.puff:0);
    const inflation=smooth(0,1,target);
    drive=mix(drive,opt.menu?.108:clamp((abs(speed||0)-.16)/5.91),damp(9.2));
    steer=mix(steer,clamp(opt.turn||0,-1,1),damp(13));
    air=mix(air,opt.outOfWater?1:0,damp(15));
    rest=typeof opt.grounded==='number'?clamp(opt.grounded):mix(rest,opt.grounded?1:0,damp(18));
    gape=mix(gape,max(clamp(opt.bite||0)*.88,clamp(opt.throat||0)*.50),damp(34));
    const breath=.014+.013*sin(phase*.47-.8), gulp=2.6*target*(1-target)*(.40+.42*sin(phase*.85+1));
    const mouth=clamp((gape+.16*gulp+breath)*(1-.90*rest));
    phase=(phase+delta*TAU*(2.2+3.5*drive+.48*gulp)*(1-.32*inflation)*(1-.70*rest))%(TAU*2048);
    // Use continuous animation time rather than the server's countdown
    // clock for fin phase, but let the authoritative puff state set shape.
    pose.set(inflation,phase,drive,mouth);motion.set(steer,rest,air,0);time.value=t%900;
  }
  // No frame-by-frame CPU skinning. A close bite requests the same posed
  // vertices as the GPU skin, including the moving inflation envelope.
  mesh.userData.poseForBite=()=>{
    const out=cachePose??=new Float32Array(pAttr.length),q=pose.x,m=pose.y,g=pose.z,jaw=pose.w;
    const steer=motion.x,rest=motion.y,air=motion.z,swim=(1-.82*rest)*(1-.72*air),quiet=1-.49*q,middle=4*q*(1-q);
    for(let i=0,j=0;i<out.length;i+=3,j+=4){
      let x=mix(pAttr[i],qAttr[i],q)+mAttr[i]*middle,y=mix(pAttr[i+1],qAttr[i+1],q)+mAttr[i+1]*middle,z=mix(pAttr[i+2],qAttr[i+2],q)+mAttr[i+2]*middle;
      const mode=fAttr[j],a=fAttr[j+1],s=fAttr[j+2],w=fAttr[j+3],throat=(z-.185)*7.8;
      x*=1+.018*(1-.76*q)*swim*(.46+.54*sin(m*.49-.51))*exp(-throat*throat);
      if(mode>4.5){y+=jaw*w*.064;z+=jaw*.019*(.40+.60*(w>=0?1:0))*abs(w);if(mode>5.5)z+=smooth(.17,.76,jaw)*.039;}
      else if(mode>.5&&mode<1.5){
        const phase=m*.93+s*.211+a*.96+.39*w,flap=(sin(phase)+.18*sin(2.52*phase+1.28))*a*a;
        y+=flap*(.052+.052*g)*swim*quiet;x+=s*a*a*(.039*cos(phase)*swim*quiet-rest*.103);z+=flap*.064*swim*quiet;
      }else if(mode>1.5&&mode<3.5){
        x+=a*a*sin(m*1.08+a*1.24+s*.69)*(.022+.035*g)*swim*quiet;y-=s*rest*.039*a*a;
      }
      const tail=smooth(.160,.744,-z),wave=sin(m*.431+tail*1.75)+.15*sin(m*.865+.7);
      x+=(wave*(.022+.106*g)*swim*quiet-steer*.095)*tail*tail+sin(time.value*4.3)*.0030*rest*tail;
      z+=.024*tail*tail*abs(wave)*g*swim+.009*rest*tail;
      out[i]=x;out[i+1]=y;out[i+2]=z;
    }
    return out;
  };
  update(0,0,0);
  return {root,update,showUntilMouth,dispose(){
    if(closed)return;closed=true;root.removeFromParent();root.clear();mat.dispose();cachePose=null;
    // The two bounded geometry LODs and one 512×256 atlas are immutable
    // and cached by the shared renderer; all per-actor state is released.
  }};
}
