import {retainWildAsset,coatMealPlane} from "./wildlife-kit.mjs?v=36";
import {dermisGLSL} from "./skin.mjs?v=25";
// Istiophorus platypterus • original sailfish. Measurements in metres, +Z forward.
// The 0.74 m bill and the feeding jaw are separate. All foils, skin and eyes
// are one indexed draw, with markings bound to unfolded, unbent skin.
const {sin,cos,exp,min,max,sqrt,abs,PI}=Math,TAU=PI*2;
const clamp=(x,l=0,h=1)=>max(l,min(h,x)), mix=(a,b,t)=>a+(b-a)*t;
function smooth(a,b,x){const u=clamp((x-a)/(b-a));return u*u*(3-2*u);}
const gauss=x=>exp(-x*x), white=[1,1,1];

// Shape-preserving Hermite sections. In particular the fine fillets of the
// bill and caudal keels cannot overshoot to negative radii.
function loft(points){
  const N=points.length;
  const slope=(i,k)=>(points[i+1][k]-points[i][k])/(points[i+1][0]-points[i][0]);
  const tangent=points.map((p,i)=>p.map((v,k)=>{
    if(!i||i===N-1)return slope(i?i-1:0,k);
    const a=slope(i-1,k),b=slope(i,k);
    return a*b>0?2*a*b/(a+b):0;
  }));
  return x=>{
    let i=0;while(i<N-2&&points[i+1][0]<x)i++;
    const a=points[i],b=points[i+1],span=b[0]-a[0],u=clamp((x-a[0])/span),v=1-u;
    return a.slice(1).map((y,k)=>mix(y,b[k+1],u*u*(3-2*u))+span*u*v*(v*tangent[i][k+1]-u*tangent[i+1][k+1]));
  };
}
// z, breadth radius, back, belly, jaw seam / lateral axis.
const sections=loft([
  [-1.168,.002,.004,-.004,0],[-1.124,.023,.026,-.024,.001],[-1.026,.035,.034,-.033,.001],
  [-.94,.042,.044,-.042,.002],[-.79,.056,.069,-.067,.003],[-.60,.075,.107,-.104,.005],
  [-.34,.101,.157,-.151,.006],[-.09,.118,.189,-.184,.004],[.15,.129,.205,-.197,0],
  [.32,.128,.201,-.19,-.004],[.43,.121,.188,-.165,-.016],[.54,.109,.163,-.132,-.026],
  [.614,.095,.142,-.10,-.028],[.73,.065,.1,-.060,-.019],[.832,.033,.066,-.030,-.007],
  [.893,.021,.049,-.013,.003],[.98,.015,.041,.003,.012],[1.34,.0097,.044,.020,.025],
  [1.509,.006,.046,.024,.034],[1.588,.0027,.046,.035,.041],[1.6,.0001,.044,.041,.0439]
]);
const hinge=.54,chin=.886;
function skin(z,a,lower){
  const [w,back,belly,axis]=sections(z),u=sin(a),v=abs(cos(a)),lip=smooth(hinge,.82,z);
  const taper=1-smooth(.836,chin,z);
  const top=axis-.002*lip, bottom=mix(top-.007,belly,taper);
  const y=lower?mix(top,bottom,v):mix(axis,back,v);
  return [w*u*(lower?taper:1),y,z];
}
const crown=loft([[0,.787],[.018,.813],[.047,.761],[.087,.754],[.16,.805],[.25,.865],[.38,.90],
  [.54,.872],[.70,.802],[.80,.747],[.88,.653],[.937,.538],[.976,.337],[1,.093]]);

function model(T,small=false){
  const xyz=[],rgb=[],ink=[],weights=[],fold=[],indices=[];
  // ink: kind and stable skin parameters. weights: jaw, gill, wing, sail.
  // fold is the exact change in position of each ray when lowered.
  const point=(p,col=white,kind=0,s=0,t=0,r=0,jaw=0,gill=0,wing=0,sail=0,fy=0,fz=0)=>{
    xyz.push(...p);rgb.push(...col);ink.push(kind,s,t,r);weights.push(jaw,gill,wing,sail);fold.push(fy,fz);
  };
  function grid(n,m,fn,wrap=false){
    const start=xyz.length/3,step=n+(wrap?0:1);
    for(let j=0;j<=m;j++){
      for(let i=0;i<step;i++)fn(i/n,j/m,i,j);
      if(!j)continue;
      for(let i=0;i<n;i++){
        const k=start+(j-1)*step,a=k+i,b=k+(i+1)%step;
        indices.push(a,a+step,b,b,a+step,b+step);
      }
    }
  }
  function filament(n,fn,sides=6){
    const path=Array.from({length:n+1},(_,j)=>fn(j/n));
    const axis=new T.Vector3(1,0,0),cross=new T.Vector3(),d=new T.Vector3(),base=new T.Vector3();
    grid(sides,n,(u,v,i,j)=>{
      const {p,col,r,jaw,gill,wing,sail,fy,fz}=path[j];
      if(!i){
        d.fromArray(path[min(n,j+1)].p).sub(base.fromArray(path[max(0,j-1)].p)).normalize();
        if(abs(axis.dot(d))>.99)axis.set(0,1,0);
        cross.crossVectors(d,axis).normalize();axis.crossVectors(cross,d).normalize();
      }
      base.fromArray(p).addScaledVector(axis,r*sin(u*TAU)).addScaledVector(cross,r*cos(u*TAU));
      point(base.toArray(),col,0,0,0,0,jaw,gill,wing,sail,fy,fz);
    },true);
  }
  function bead(x,y,z,w,h,l,col,kind=0,res=12){
    grid(res,8,(u,t)=>{
      const a=PI*(t-.5),dy=cos(a)*sin(TAU*u),dz=cos(a)*cos(TAU*u);
      point([x+w*sin(a)-Math.sign(x)*.23*dz*l,y+dy*h,z+dz*l],col,kind);
    },true);
  }

  // Continuous tapered spindle with a split lower jaw and a solid upper bill.
  const breathe=(z,a)=>gauss((z-.416)/.076)*sin(a)**2;
  const bodyRows=small?43:64;
  for(const low of [false,true]){
    const forward=low?(small?16:22):(small?26:38);
    grid(small?19:24,bodyRows+forward,(u,t,i,j)=>{
      const a=PI*(u-.5)*(low?-1:1),f=max(0,(j-bodyRows)/forward);
      const z=j<=bodyRows?mix(-1.168,hinge,j/bodyRows):low?mix(hinge,chin,f):mix(hinge,1.6,.42*f+.58*f*f);
      const p=skin(z,a,low),q=(low?-1:1)*cos(a);
      point(p,white,1,z,q,p[1],low?smooth(.54,.60,z):0,breathe(z,a));
    });
    const end=low?chin:1.6;
    grid(10,forward,(u,v)=>{
      const z=mix(hinge,end,low?v:.42*v+.58*v*v),[w,back,belly,axis]=sections(z);
      const x=w*(u*2-1)*(low?1-smooth(.836,chin,z):1),k=sin(PI*u);
      const y=axis+(low?-.002*smooth(hinge,.82,z)-.0015*k:-min(.74*w,.021)*k);
      const shift=smooth(.859,.936,z);
      point([x,y,z],[.069+.19*shift,.026+.29*shift,.024+.29*shift],0,0,0,0,low?smooth(.54,.60,z):0);
    });
  }
  for(const side of [-1,1]){
    for(const low of [false,true])filament(25,u=>{
      const z=mix(.529,low?chin:.929,u),p=skin(z,side*PI/2,low);
      return {p,col:low?[.43,.457,.409]:[.017,.037,.059],r:.00028+.0034*sin(PI*u)**.6,jaw:low?smooth(.54,.60,z):0};
    });
    // A rounded operculum, dark opening and a second fine fold on the cheek.
    for(const offset of [0,.009,.046])filament(23,u=>{
      const z=.485-.089*sin(PI*u)+.048*u+offset,a=side*mix(2.58,.69,u);
      const p=skin(z,a,a*side>PI*.5);
      p[0]+=side*.0004;
      return {p,r:.00015+(offset===.046?.0015:.0045)*sin(PI*u)**.6,
        col:!offset?[.006,.020,.042]:offset>.02?[.045,.103,.145]:[.227,.36,.442],gill:breathe(z,a)};
    });
    const [x,y,z]=skin(.616,side*1.17,false);
    bead(x,y,z,.013,.045,.049,[.018,.035,.051],0,20);
    bead(x+side*.008,y,z,.013,.0355,.038,[.68,.546,.242],0,20);
    bead(x+side*.013,y,z,.012,.032,.034,[.078,.19,.237],0,20);
    bead(x+side*.020,y,z+.002,.011,.025,.026,[.002,.006,.012],4,20);
    bead(x+side*.03,y+.010,z+.007,.0023,.0051,.0053,[.703,.949,1],5);
    const nostril=skin(.731,side*.97,false);
    bead(...nostril,.004,.005,.011,[.006,.016,.025]);
    for(const row of [-1,1])filament(13,u=>{
      const z=-1.138+.24*u,ang=side*(PI/2+.30*row),p=skin(z,ang,row>0);
      p[0]+=side*.014*sin(PI*u);
      return {p,col:row>0?[.14,.246,.29]:[.012,.07,.14],r:.00055+.0085*sin(PI*u)};
    });
  }

  // The first dorsal: 46 fluted rays scallop the margin. Folding uses a
  // tip shear plus compression in back-relative space, not a scaled-down
  // child mesh; every attachment stays embedded in the moving spine.
  function ray(u,v){
    const count=45*u,flute=cos(TAU*count),root=.446-1.214*u;
    const z=root-v*(.074+.125*sin(PI*u)+.084*u)-.062*v*v;
    const b=sections(z)[1],peak=crown(u)[0]-.0054*(1-flute);
    const lift=v*(peak-sections(root-.136-.125*sin(PI*u)-.084*u)[1])-.013*(1-v);
    const x=(.0026*flute+.004*sin(9*u+3*v))*(.52+.48*v),y=b+lift;
    const fz=-(.60-.49*u)*max(0,lift),fy=sections(z+fz)[1]-b-.89*max(0,lift);
    return {p:[x,y,z],sail:v,fy,fz};
  }
  grid(180,17,(u,v)=>{
    const {p,sail,fy,fz}=ray(u,v);
    point(p,white,2,45*u,v,p[1],0,0,0,sail,fy,fz);
  });
  filament(30,v=>({...ray(0,v),col:[.018,.18,.35],r:.0027+.008*(1-v)}),8);
  filament(180,u=>({...ray(u,1),col:[.025,.263,.46],r:.00175}),5);

  // Cross section around each foil is thicker at the leading edge; separate
  // tips are tapered to sharp points, not triangulated flat cards.
  function foil(keys,type,side,n=18){
    const plan=loft(keys),wing=type==='wing',tail=type==='tail',lobes=tail?38:wing?18:8;
    grid(14,n,(a,t)=>{
      const span=mix(keys[0][0],keys[keys.length-1][0],t);
      const [rear,lead,r,level]=plan(span),u=.5+.5*cos(a*TAU);
      const z=mix(rear,lead,u),depth=r*sin(a*TAU)*(.51+.67*u)*side;
      const p=wing?[span*side,level+depth,z]:[-depth,side*span,z];
      const extent=tail?abs(2*t-1):t;
      point(p,white,3,u,extent,tail?lobes*(t+.028*u*(1-extent)):lobes*u,0,0,wing?side*smooth(.105,.445,span):0);
    },true);
  }
  foil([[-.404,-1.574,-1.573,.0004],[-.393,-1.568,-1.535,.004],[-.334,-1.485,-1.433,.007],
    [-.236,-1.350,-1.286,.012],[-.146,-1.267,-1.176,.018],[-.07,-1.213,-1.096,.024],
    [0,-1.193,-1.050,.029],[.07,-1.208,-1.095,.025],[.146,-1.262,-1.17,.018],
    [.26,-1.368,-1.31,.012],[.35,-1.488,-1.434,.007],[.422,-1.592,-1.561,.004],[.432,-1.6,-1.599,.00035]],'tail',1,48);
  foil([[.051,-.797,-.444,.018],[.107,-.701,-.498,.015],[.154,-.626,-.555,.009],[.196,-.659,-.611,.006],[.224,-.694,-.693,.0004]],'anal',-1);
  for(const side of [-1,1]){
    foil([[.026,-1.004,-.797,.008],[.064,-.958,-.849,.009],[.093,-.937,-.9,.005],[.109,-.966,-.965,.0002]],'finlet',side,10);
    foil([[.087,.207,.39,.014,-.032],[.134,.173,.366,.017,-.038],[.209,.115,.290,.016,-.053],
      [.324,.021,.126,.011,-.084],[.410,-.074,-.036,.007,-.119],[.45,-.145,-.144,.0004,-.141]],'wing',side,22);
    // The long paired pelvic streamers trail behind the pectorals.
    for(let strand=0;strand<2;strand++)filament(30,u=>{
      const z=mix(.31,-.665+.06*strand,u),s=sin(u*PI);
      return {p:[side*(.035+.053*s+.096*u+strand*.011),-.168-.153*s-.108*u+.033*sin(2*PI*u),z],
        col:strand?[.015,.073,.151]:[.007,.029,.082],r:.00048+(.009-.003*strand)*(1-u**1.56),wing:side*.48*u};
    });
  }
  const g=new T.BufferGeometry();
  for(const [name,data,n] of [['position',xyz,3],['color',rgb,3],['sailInk',ink,4],['sailWeight',weights,4],['sailFold',fold,2]]){
    g.setAttribute(name,new T.Float32BufferAttribute(data,n));
  }
  g.setIndex(indices);g.computeVertexNormals();g.computeBoundingBox();
  g.boundingSphere=new T.Sphere(new T.Vector3(),1.85);
  return g;
}

const shaderIO=`
  varying vec4 vSF;
  varying vec3 vSFWorld;
  uniform vec4 uSFSwim; // jaw opening, clock, branchial breathing, sail fold
  uniform vec4 uSFFin;  // sweep, lift, roll, travelling wave
`;
const normalStage=`
  #include <beginnormal_vertex>
  float sfStation=clamp((position.z+sailFold.y*uSFSwim.w+1.6)*10.,0.,31.9999);
  int sfJoint=int(sfStation);
  vec4 sfBone=mix(uSFBones[sfJoint],uSFBones[sfJoint+1],fract(sfStation));
  float sfAngle=sfBone.w, sfJaw=sailWeight.x*uSFSwim.x;
  mat3 sfTurn=mat3(cos(sfAngle),0.,-sin(sfAngle),0.,1.,0.,sin(sfAngle),0.,cos(sfAngle));
  mat3 sfGape=mat3(1.,0.,0.,0.,cos(sfJaw),sin(sfJaw),0.,-sin(sfJaw),cos(sfJaw));
  objectNormal=sfTurn*sfGape*objectNormal;
`;
const vertexStage=`
  #include <begin_vertex>
  vSF=sailInk;
  float wingSF=sailWeight.z, fanSF=sailWeight.w;
  vec3 hingeSF=vec3(0.,-.026,.54);
  transformed=hingeSF+sfGape*(transformed-hingeSF);
  transformed.x*=1.+sailWeight.y*uSFSwim.z;
  transformed.x-=wingSF*uSFFin.x;
  transformed.y+=abs(wingSF)*uSFFin.y+wingSF*uSFFin.z;
  transformed.z-=abs(wingSF)*uSFFin.x*.69;
  transformed.yz+=sailFold*uSFSwim.w;
  transformed.x+=fanSF*fanSF*(1.-.87*uSFSwim.w)*(.026*sin(uSFFin.w+6.1*position.z-2.1*fanSF)+.011*sin(uSFSwim.y*2.2+10.*position.z));
  float axisSF=position.z+sailFold.y*uSFSwim.w;
  transformed=sfBone.xyz+sfTurn*vec3(transformed.xy,transformed.z-axisSF)+vec3(0.,0.,axisSF);
  vSFWorld=(modelMatrix*vec4(transformed,1.)).xyz;
`;

// Analytically anti-aliased chevrons, flank bars and ocelli. Noise has
// mipmaps; the tiny silver scales blend to their mean as the fish recedes.
const colorStage=`
  #include <map_fragment>
  float sfKind=vSF.x;
  vec2 sfUV=vSF.yz;
  float sfGloss=0.,sfShine=0.,sfRelief=0.;
  vec2 sfSpace=(sfKind<1.5)?vec2(sfUV.x,vSF.w):vec2(.038*sfUV.x,sfUV.y*.66);
  vec4 sfCloud=texture2D(uSFNoise,sfSpace*.092);
  vec4 sfGrain=texture2D(uSFNoise,sfSpace*vec2(1.3,1.99));
  if(sfKind>.5&&sfKind<1.5){
    float s=sfUV.x, v=sfUV.y+.031*(sfCloud.g-.5);
    float band=v-.29*exp(-pow(abs((s-.27)/.269),2.))-.016;
    float flank=1.-smoothstep(.05,.67,v);
    vec3 scales=mix(vec3(.006,.021,.061),vec3(.010,.119,.249),1.-smoothstep(.25,.90,v));
    scales=mix(scales,vec3(.14,.355,.45),flank*.89);
    scales=mix(scales,vec3(.615,.724,.714),1.-smoothstep(-.58,.028,v));
    float bars=(s+.994)*13.65+.17*v+.16*sin(5.*s)+.085*sfCloud.r+.038*sfGrain.b;
    float profile=abs(fract(bars)-.5);
    float aa=.56*fwidth(bars)+.014;
    float bar=(1.-smoothstep(.045-aa,.145+aa,profile))*(1.-smoothstep(.17,.64,aa));
    float shade=smoothstep(-1.05,-.815,s)*(1.-smoothstep(.325,.492,s));
    float wave=(vSF.w-.067*band)*17.8+.032*sin(12.*s)+.242*sin(46.*s);
    float flecks=.5+.5*cos(6.283185*wave)*(1.-smoothstep(.14,.63,fwidth(wave)));
    float pigment=bar*shade*smoothstep(-.56,-.04,v)*(1.-smoothstep(.52,.935,v));
    scales=mix(scales,vec3(.103,.751,.99),pigment*(.47+.41*flecks+.12*sfCloud.r));
    // A pale change of hue behind the gill plate and intermittent silver
    // dashes beside the sensory line, picked out by the angle of the light.
    float tissue=shade*smoothstep(-.40,.0,v)*(1.-smoothstep(.05,.68,v));
    scales+=vec3(.028,.052,.065)*tissue*(.54+.92*sfCloud.a);
    float line=1.-smoothstep(.006,.020+.39*fwidth(band),abs(band));
    scales*=1.-.35*line*shade;
    scales+=vec3(.048,.074,.08)*shade*(1.-smoothstep(.0,.033,abs(band+.036)));
    vec2 grain=vec2(111.*s+65.*vSF.w,154.*vSF.w);
    vec2 footprint=fwidth(grain);
    grain.x+=.5*mod(floor(grain.y),2.);
    vec2 tile=fract(grain)-.5;
    float shingle=length(vec2(tile.x-.21+.88*tile.y*tile.y,tile.y));
    float resolved=skinResolve(footprint);
    float thread=1.-smoothstep(.012,.082+.30*max(footprint.x,footprint.y),abs(shingle-.44));
    float face=smoothstep(.40,.84,s);
    scales=mix(scales,vec3(.028,.041,.058)+vec3(.124,.132,.131)*(1.-smoothstep(.035,.96,v)),smoothstep(.803,1.02,s));
    scales*=.924+.152*sfCloud.b+.127*(sfGrain.r-.5)+(.27*thread+.22*tile.x-.07)*resolved*(1.-face);
    sfShine=clamp((1.-.64*face)*(.29+.56*flank+.35*pigment+.19*thread*resolved),0.,1.);
    vec3 crystal=dermalLamina(vec2(s,vSF.w)*vec2(212.,184.)+.11*sfGrain.rg,.77);
    scales*=1.+(.22*crystal.y+.31*crystal.z)*(1.-face);
    scales+=vec3(.026,.075,.096)*crystal.y*flank;
    sfRelief=(thread-.14)*resolved*.51+.29*(sfGrain.r-.5)+.37*crystal.x*(1.-face)-.125*line*shade;
    sfGloss=.79+.34*thread*resolved+.08*sfCloud.g;
    diffuseColor.rgb*=scales;
  }else if(sfKind>1.5&&sfKind<2.5){
    float u=sfUV.x,v=sfUV.y;
    float h=u/45.;
    float blur=.61*fwidth(u)+.012;
    float spine=1.-smoothstep(.0,.102+blur,abs(fract(u+.5)-.5));
    spine=mix(spine,.096,smoothstep(.18,.59,blur));
    float rim=smoothstep(.959,.994,v);
    vec2 cell=vec2(u*.493,v*(7.47-4.6*pow(h,4.))+.452*sin(.17*u)+.341*h);
    vec2 width=fwidth(cell);
    cell.x+=.5*mod(floor(cell.y),2.);
    vec4 sfDots=texture2D(uSFNoise,(floor(cell)+.5)/64.,-12.);
    vec2 center=fract(cell)-.5-.41*(sfDots.rg-.5);
    center.x+=.049*(sfGrain.a-.5)+.15*center.y;
    float d=length(center*vec2(.83+.19*sfDots.b,1.10+.27*sfDots.r));
    float sz=.09+.092*sfDots.a;
    float fuzz=.013+.38*max(width.x,width.y);
    float spot=(1.-smoothstep(sz-fuzz,sz+fuzz,d))*smoothstep(.09,.30,sfDots.b);
    float halo=(1.-smoothstep(.0,.052+fuzz,abs(d-sz-.041)))*.71;
    float halfTone=smoothstep(.14,.57,fuzz);
    float membrane=smoothstep(.08,.24,v)*(1.-smoothstep(.85,.99,v))*(1.-halfTone);
    vec3 albedo=mix(vec3(.004,.020,.072),vec3(.009,.132,.388),smoothstep(.0,.73,v));
    albedo*=.76+.43*sfCloud.b+.08*sfGrain.g+.32*sin(.26*u+2.39*v);
    albedo+=vec3(.001,.028,.082)*pow(max(0.,sin(3.4*v+.13*u)),4.);
    albedo+=vec3(.008,.093,.143)*halo*membrane;
    albedo=mix(albedo,vec3(.0009,.003,.014),.96*spot*membrane);
    float veinAxis=2.62*u+v*(2.8+.45*sin(.29*u))+.55*sin(9.2*v);
    float crossVein=(1.-smoothstep(.035,.138+.30*fwidth(veinAxis),abs(fract(veinAxis+.5)-.5)));
    crossVein*=1.-smoothstep(.35,.88,fwidth(veinAxis));
    albedo+=vec3(.009,.052,.087)*crossVein*membrane;
    albedo+=vec3(.012,.118,.208)*(.44+.55*v)*spine;
    albedo=mix(albedo,vec3(.021,.31,.56),.84*rim);
    float chord=65.*v+.81*sin(.27*u+6.*v);
    float joins=(1.-smoothstep(.07,.23+fwidth(chord),abs(fract(chord+.5)-.5)))*(1.-smoothstep(.27,.83,fwidth(chord)));
    albedo*=1.-.24*spine*joins;
    albedo+=vec3(.007,.043,.069)*joins*membrane*(.31+.69*spine);
    sfRelief=.61*spine+.076*sfGrain.r+(.096*joins+.18*crossVein)*membrane;
    sfGloss=.39+.47*spine+.13*halo*membrane;
    sfShine=.20+.47*rim+.255*spine;
    diffuseColor.rgb*=albedo;
  }else if(sfKind>2.5&&sfKind<3.5){
    float edge=smoothstep(.848,1.,sfUV.x)+.72*(1.-smoothstep(.005,.1,sfUV.x));
    float stripe=(.5+.5*cos(vSF.w*6.283185))*(1.-smoothstep(.19,.63,fwidth(vSF.w)));
    vec3 blade=mix(vec3(.01,.063,.125),vec3(.004,.015,.036),smoothstep(.05,.89,sfUV.y));
    blade+=vec3(.015,.087,.16)*(.50+.50*edge)*stripe;
    blade+=vec3(.012,.082,.108)*edge;
    blade*=.87+.22*sfCloud.b+.099*sfGrain.r;
    diffuseColor.rgb*=blade;
    sfRelief=.28*stripe;
    sfGloss=.53;
    sfShine=.29+.39*edge;
  }
`;
const bumpStage=`
  #include <normal_fragment_maps>
  vec3 sfDX=dFdx(-vViewPosition),sfDY=dFdy(-vViewPosition);
  vec3 sfRX=cross(sfDY,normal),sfRY=cross(normal,sfDX);
  float sfDet=dot(sfDX,sfRX);
  vec3 sfGrad=(dFdx(sfRelief)*sfRX+dFdy(sfRelief)*sfRY)*(.00058*sign(sfDet)/max(.00000001,abs(sfDet)));
  normal=normalize(normal-sfGrad*min(1.,.19/max(.00001,length(sfGrad))));
`;
const shimmerStage=`
  float atEdge=1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.);
  float sfIris=pow(atEdge,2.3)*sfShine;
  outgoingLight+=mix(vec3(.013,.31,.392),vec3(.058,.108,.413),.5+.5*sin(12.*atEdge+vSF.z*2.4))*sfIris;
  outgoingLight+=.067*diffuseColor.rgb;
  if(sfKind>4.5)outgoingLight+=vec3(.21,.31,.37);
  vec2 sfCaustic=vSFWorld.xz+vSFWorld.y*vec2(.52,-.30);
  vec2 sfWaves=vec2(dot(sfCaustic,vec2(4.26,1.83)),dot(sfCaustic,vec2(.81,5.59)));
  sfWaves+=1.48*sin(sfWaves.yx*.79+uSFSwim.y*vec2(.7,-.42));
  float sfFlash=.5*sin(sfWaves.x+.76*uSFSwim.y)+.5*sin(sfWaves.y-.61*uSFSwim.y);
  outgoingLight*=1.+.72*smoothstep(.69,1.,sfFlash)*smoothstep(-19.,-2.,vSFWorld.y)*(1.-smoothstep(-.65,.0,vSFWorld.y));
  outgoingLight*=mix(vec3(.23,.47,.66),vec3(1.),exp(-max(.0,-vSFWorld.y-7.)*.033));
  #include <opaque_fragment>
`;

export function makeSailfish(T,small=false){
  const root=new T.Group();
  root.name='Парусник';root.rotation.order='YXZ';
  const swim=new T.Vector4(),fin=new T.Vector4();
  const bones=Array.from({length:33},()=>new T.Vector4());
  const {geometry,noise,release}=retainWildAsset(T,small?"wild-sail":"hero-sail",()=>{
    const bytes=new Uint8Array(64*64*4);
    let seed=7619781;
    for(let i=0;i<bytes.length;i++)bytes[i]=(seed=(Math.imul(1664525,seed)+1013904223)>>>0)>>>24;
    const noise=new T.DataTexture(bytes,64,64,T.RGBAFormat);
    noise.wrapS=noise.wrapT=T.RepeatWrapping;noise.generateMipmaps=true;
    noise.minFilter=T.LinearMipmapLinearFilter;noise.magFilter=T.LinearFilter;noise.needsUpdate=true;
    return {geometry:model(T,small),noise};
  });
  const mat=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.57,metalness:.067});
  mat.name='Парусник • синий шёлк';
  mat.customProgramCacheKey=()=> 'sailfish-v25';
  mat.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,{uSFBones:{value:bones},uSFSwim:{value:swim},uSFFin:{value:fin},uSFNoise:{value:noise}});
    shader.vertexShader=shaderIO+`
      uniform vec4 uSFBones[33];
      attribute vec4 sailInk;
      attribute vec4 sailWeight;
      attribute vec2 sailFold;
    `+shader.vertexShader.replace('#include <beginnormal_vertex>',normalStage).replace('#include <begin_vertex>',vertexStage);
    shader.fragmentShader=shaderIO+`
${dermisGLSL}
`+'uniform sampler2D uSFNoise;\n'+shader.fragmentShader
      .replace('#include <map_fragment>',colorStage)
      .replace('#include <roughnessmap_fragment>',`
        #include <roughnessmap_fragment>
        roughnessFactor=mix(roughnessFactor-.149*sfGloss+.084*(sfGrain.g-.5),.087,1.-step(.2,abs(sfKind-4.)));
      `).replace('#include <normal_fragment_maps>',bumpStage)
      .replace('#include <opaque_fragment>',shimmerStage);
  };
  const showUntilMouth=coatMealPlane(T,mat,"vSFWorld");
  const mesh=new T.Mesh(geometry,mat);
  mesh.name='Body';root.add(mesh);
  let phase=.59,drive=0,steer=0,dive=0,air=0,fold=0;
  function update(dt,speed,t,options={}){
    const slew=1-exp(-6.4*dt);
    const desired=options.menu?.124:clamp(abs(speed)/24);
    drive=mix(drive,desired,slew);
    steer=mix(steer,clamp((options.turn||0)*.54,-1,1),slew);
    dive=mix(dive,clamp(options.pitch||0,-1,1),slew);
    air=mix(air,options.outOfWater?1:0,slew);
    const closed=options.menu?0:max(.75*air,.22*smooth(.10,.47,desired)+.78*smooth(.52,.94,desired));
    fold=mix(fold,closed,1-exp(-(closed>fold?6.35:3.65)*dt));
    phase=(phase+dt*TAU*(.464+2.09*drive**.87)*(1-.52*air)*(1+.052*cos(1.06*t)))%(TAU*100);
    const thrust=(.34+.59*sqrt(drive))*(1-.48*air)*(1-.23*abs(steer));
    const nod=-.032*sin(phase-.9)+steer*.112;
    // Integrate tangent angles on 10 cm links. A rigid rostrum, stiff trunk
    // and flexible peduncle feed the delay into an independently feathering tail.
    for(let i=0;i<bones.length;i++){
      const z=(i-16)/10,k=clamp((.45-z)/1.59),tip=smooth(-1.12,-1.6,z);
      const beat=sin(phase-4.93*k-1.1*tip);
      const yaw=nod*(1-.89*k)+thrust*beat*k**2.28*(1-.34*tip)-.75*steer*k*k;
      const y=(.021*sin(.5*phase-2.28*k)+.092*dive)*k*k;
      if(!i){bones[i].set(0,y,0,yaw);continue;}
      const prev=bones[i-1],a=.5*(prev.w+yaw),span=sqrt(max(0,.01-(y-prev.y)**2));
      bones[i].set(prev.x+span*sin(a),y,prev.z+span*cos(a)-.1,yaw);
    }
    const {x,y,z}=bones[16];
    for(const p of bones){p.x-=x;p.y-=y;p.z-=z;}
    const gulp=clamp(options.bite||0),breath=.5+.5*cos(2.77*t+.18*sin(.48*t));
    swim.set(.011+.018*breath+.39*gulp,t,.025*(1-breath)+.025*gulp,fold);
    fin.set(.119*fold+.022*(1+sin(phase*.66)),.043*cos(phase*.66)-.044*dive-.025*air,.085*steer,phase*.5);
  }
  // Mirror the GPU rig only for an actual bite query. A mark in the open
  // sail therefore closes down with the same ray, not a point in mid-water.
  let posed;
  mesh.userData.poseForBite=()=>{
    const src=geometry.attributes.position.array,rig=geometry.attributes.sailWeight.array,finFold=geometry.attributes.sailFold.array;
    const out=posed??=new Float32Array(src.length);
    for(let i=0,k=0,l=0;i<src.length;i+=3,k+=4,l+=2){
      const x=src[i],y=src[i+1],z=src[i+2],wing=rig[k+2],fan=rig[k+3];
      const axis=z+finFold[l+1]*swim.w,station=clamp((axis+1.6)*10,0,31.9999);
      const j=station|0,r=station-j,a=bones[j],b=bones[j+1],yaw=mix(a.w,b.w,r),h=rig[k]*swim.x;
      const X=x*(1+rig[k+1]*swim.z)-wing*fin.x+fan*fan*(1-.87*swim.w)*(.026*sin(fin.w+6.1*z-2.1*fan)+.011*sin(swim.y*2.2+10*z));
      const Y=cos(h)*(y+.026)-sin(h)*(z-.54)-.026+abs(wing)*fin.y+wing*fin.z+finFold[l]*swim.w;
      const Z=sin(h)*(y+.026)+(cos(h)-1)*(z-.54)-abs(wing)*fin.x*.69;
      out[i]=mix(a.x,b.x,r)+cos(yaw)*X+sin(yaw)*Z;
      out[i+1]=mix(a.y,b.y,r)+Y;
      out[i+2]=mix(a.z,b.z,r)+axis-sin(yaw)*X+cos(yaw)*Z;
    }
    return out;
  };
  update(0,0,0);
  return {root,update,showUntilMouth,dispose(){
    root.removeFromParent();mesh.removeFromParent();release();mat.dispose();posed=null;
  }};
}
