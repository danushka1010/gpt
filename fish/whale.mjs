import {retainWildAsset,coatMealPlane} from "./wildlife-kit.mjs?v=36";
import {dermisGLSL} from "./skin.mjs?v=25";
// Китовая акула · Rhincodon typus. An original 7.50 m filter feeder.
// +Z points at the mouth. Body, gills, eyes, jaw and foils form one mesh.
// Pigmentation is laid out in metres of rest skin, never in world space.
const {abs,cos,sin,exp,PI,min,max,sign,sqrt}=Math;
const clamp=(x,a=0,b=1)=>max(a,min(b,x)),mix=(a,b,t)=>a+t*(b-a);
function smooth(a,b,v){const t=clamp((v-a)/(b-a));return t*t*(3-2*t)}
const bell=x=>exp(-x*x),tau=PI*2;
const rgb=(a,b,t)=>a.map((c,i)=>mix(c,b[i],t));
const white=[1,1,1];

// Monotonic Hermite curves retain the rounded leading edges, without
// turning the tiny sections near a fin's tip inside out.
function profile(keys){
  const n=keys.length;
  function slope(i,k){return (keys[i+1][k]-keys[i][k])/(keys[i+1][0]-keys[i][0])}
  const derivatives=keys.map((point,i)=>point.map((_,k)=>{
    if(!i)return slope(0,k);
    if(i===n-1)return slope(i-1,k);
    const a=slope(i-1,k),b=slope(i,k);
    return a*b>0?2*a*b/(a+b):0;
  }));
  return x=>{
    let i=0;while(i<n-2&&keys[i+1][0]<x)i++;
    const a=keys[i],b=keys[i+1],d=b[0]-a[0],t=clamp((x-a[0])/d),s=1-t;
    return a.slice(1).map((y,j)=>mix(y,b[j+1],t*t*(3-2*t))+
      t*s*d*(s*derivatives[i][j+1]-t*derivatives[i+1][j+1]));
  };
}

// Station, half breadth, half depth and elevation of the centreline.
// A broad, flat rostrum, with the mouth at its front rather than below it.
const trunk=profile([
  [-3.20,.012,.018,.10],[-3.06,.115,.136,.067],[-2.86,.151,.160,.017],
  [-2.50,.19,.216,.002],[-2.0,.272,.314,-.002],[-1.50,.396,.431,.003],
  [-.88,.530,.556,.011],[-.18,.631,.631,.012],[.60,.674,.640,.000],
  [1.34,.704,.605,-.004],[2.08,.745,.505,-.003],[2.49,.752,.439,-.007],
  [2.79,.747,.369,-.008],[3.07,.729,.290,-.012],[3.24,.697,.218,-.023],
  [3.32,.666,.155,-.029],[3.36,.643,.112,-.031],[3.376,.622,.068,-.034]
]);
function surface(z,theta){
  const [w,h,c]=trunk(z),v=sin(theta),u=cos(theta),side=abs(theta),head=smooth(1.25,3.24,z);
  // Three raised longitudinal ridges wrap toward one another and meet
  // at the lateral keel. They change the silhouette as well as albedo.
  const taper=1-smooth(-2.79,-.82,z),strength=smooth(-3.05,-2.6,z)*(1-smooth(.55,1.54,z));
  const angle=(side-1.508*taper*.66)/(1-.66*taper);
  const crest=strength*(bell((angle-.68)/.087)+.91*bell((angle-1.07)/.090)+.88*bell((angle-1.46)/.096));
  const cheek=1+.19*head*v*v;
  const x=v*(w+.030*crest)*(1-.066*u*(1-head));
  const y=c+u*(h+.023*crest)*cheek-.026*head*v*v;
  const fore=z-.236*head*v**4;
  const arc=.5*(w+h)*theta+.25*(w-h)*sin(2*theta);
  const jaw=smooth(2.58,3.365,z)*smooth(.0,.33,-u)*(.21+.79*clamp(-u)**.92);
  return {x,y,z:fore,arc,jaw,crest};
}
function geometryFor(T,small=false){
  const points=[],rgbArray=[],ink=[],rig=[],tri=[];
  // ink.xy: laid-flat hide; ink.z: countershade; ink.w: pigment weight.
  // rig: surface kind, lower-jaw influence, flexible fin, breathing gill.
  function add(x,y,z,color,kind=0,jaw=0,wing=0,gill=0,u=z,v=y,shade=0,pigment=0){
    points.push(x,y,z);rgbArray.push(...color);
    ink.push(u,v,shade,pigment);rig.push(kind,jaw,wing,gill);
  }
  function rows(n,m,point,closed=true){
    const start=points.length/3,stride=n+(closed?0:1);
    for(let j=0;j<=m;j++){
      for(let i=0;i<stride;i++)point(i/n,j/m,i,j);
      if(!j)continue;
      for(let i=0;i<n;i++){
        const a=start+(j-1)*stride+i,b=start+(j-1)*stride+(i+1)%stride;
        tri.push(a,a+stride,b,b,a+stride,b+stride);
      }
    }
  }
  function tube(n,m,curve){
    const path=Array.from({length:n+1},(_,i)=>curve(i/n));
    for(const p of path)p.pos=new T.Vector3(...p.xyz);
    let axis,cross;
    rows(m,n,(u,t,i,j)=>{
      const p=path[j];
      if(!i){
        const dir=path[min(n,j+1)].pos.clone().sub(path[max(0,j-1)].pos).normalize();
        axis??=abs(dir.x)>.87?new T.Vector3(0,1,0):new T.Vector3(1,0,0);
        cross=new T.Vector3().crossVectors(dir,axis).normalize();
        axis.crossVectors(cross,dir).normalize();
      }
      const s=p.radius*sin(tau*u),c=p.radius*cos(tau*u);
      add(p.pos.x+s*axis.x+c*cross.x,p.pos.y+s*axis.y+c*cross.y,p.pos.z+s*axis.z+c*cross.z,
        p.col,0,p.jaw||0,0,p.gill||0);
    });
  }
  function oval(x,y,z,w,h,l,skew,col,kind=0){
    rows(16,9,(u,t)=>{
      const q=(t-.5)*PI,dy=sin(tau*u)*cos(q),dz=cos(tau*u)*cos(q);
      add(x+w*sin(q)+skew*dz,y+h*dy,z+l*dz,col,kind);
    });
  }

  const stations=[],bodyRows=small?48:84,mouthRows=small?12:20;
  for(let j=0;j<=bodyRows;j++)stations.push(mix(-3.2,2.79,j/bodyRows));
  for(let j=1;j<=mouthRows;j++)stations.push(3.376-.586*(1-j/mouthRows)**1.62);
  rows(small?54:80,stations.length-1,(u,t,i,j)=>{
    const theta=(u-.5)*tau,z=stations[j],p=surface(z,theta),side=cos(theta);
    const dusk=1+.058*p.crest;
    const breath=bell((z-1.776)*2.3)*sin(theta)**2;
    add(p.x,p.y,p.z,[dusk,dusk,dusk],1,p.jaw,0,breath,
      p.z,p.arc,side+.337-.19*smooth(1.55,3.3,z),1-.96*smooth(3.14,3.38,z));
  });

  // The lips, throat and inner folds move with the same jaw weights as the
  // body rings. A dark recessed palate remains behind the opening at full gape.
  function mouth(u,t){
    const a=PI*(u-.5),top=surface(3.376,a),bottom=surface(3.376,PI-a);
    const depth=.419*cos(a)**.72*sin(PI*t);
    return {xyz:[top.x*(1-.05*depth),mix(top.y,bottom.y,t),top.z-depth],
      jaw:t*bottom.jaw};
  }
  rows(small?30:40,small?11:18,(u,t)=>{
    const p=mouth(u,t),r=abs(2*t-1),f=abs(2*u-1);
    const glow=.03+.58*r**5+.13*f**3+.082*sin(PI*24*u)**2*r;
    add(...p.xyz,rgb([.005,.002,.004],[.19,.089,.075],glow),5,p.jaw,0,0,u,t);
  },false);
  for(const lower of [0,1]){
    tube(48,9,t=>{
      const p=mouth(t,lower),k=sin(PI*t);
      return {...p,radius:.012+(lower?.018:.012)*sqrt(k),
        col:rgb([.135,.161,.169],lower?[.447,.446,.384]:[.167,.202,.199],k**.36)};
    });
    tube(36,6,t=>{
      const p=mouth(t,lower?.925:.075);
      return {...p,radius:.003+.007*sin(t*PI),col:[.222,.14,.125]};
    });
  }
  for(const side of [-1,1]){
    // Small laterally mounted eyes in a proud socket, iris, cornea and glint.
    const eye=surface(2.947,side*1.365);
    const x=eye.x,y=eye.y,z=eye.z;
    oval(x,y,z,.027,.069,.090,-side*.012,[.048,.071,.081]);
    oval(x+side*.013,y,z,.029,.052,.066,-side*.009,[.211,.187,.117]);
    oval(x+side*.025,y,z,.027,.043,.051,-side*.008,[.005,.009,.015],3);
    oval(x+side*.049,y+.015,z+.008,.005,.006,.008,0,[.71,.92,.95],4);
    const naris=surface(3.299,side*1.198);
    oval(naris.x,naris.y,naris.z,.020,.017,.043,-side*.025,[.02,.027,.03]);
    tube(9,6,t=>({xyz:[naris.x+side*(.011+.012*t),naris.y-.004-.021*t,naris.z+.012+.018*sin(1.86*t)],
      col:[.089,.098,.083],radius:.012*(1-t**4)}));

    // Five long slits on each side. Recessed openings, a raised opercular
    // edge and the cheek beneath them inhale and relax together.
    for(let i=0;i<5;i++){
      const gill=(t,offset)=>{
        const theta=side*mix(2.289-.028*i,.83+.027*i,t);
        const station=2.127-.162*i-.053*sin(PI*t)+(.074+.006*i)*(t-.5)+offset;
        const s=surface(station,theta),gill=bell((station-1.776)*2.3)*sin(theta)**2;
        return {xyz:[s.x-side*(offset?.001:.006),s.y,s.z],gill};
      };
      tube(18,7,t=>({...gill(t,0),radius:.002+(.019-.0008*i)*sin(PI*t)**.56,col:[.021,.029,.037]}));
      tube(18,7,t=>({...gill(t,.021),radius:.002+.013*sin(PI*t)**.69,
        col:rgb([.281,.314,.307],[.076,.118,.128],smooth(.02,.61,t))}));
    }
    // Ventral creases run along the feeding sac, fading into the shoulder.
    for(let j=0;j<3;j++){
      tube(18,5,t=>{
        const theta=side*(2.25+.233*j+.165*t);
        const s=surface(2.21+1.037*t,theta);
        return {xyz:[s.x,s.y-.001,s.z],jaw:s.jaw,gill:bell((2.21+1.037*t-1.776)*2.3)*sin(theta)**2,
          radius:.0004+.007*sin(PI*t),col:[.377,.425,.392]};
      });
    }
  }

  // Fins use asymmetric hydrofoil sections. Each row in a plan defines
  // the span coordinate, trailing and leading edges, thickness and offset.
  function foil(plan,axis,direction,n,kind){
    const section=profile(plan),horizontal=axis==='x',main=kind==='pectoral';
    rows(18,n,(u,t)=>{
      const span=mix(plan[0][0],plan[plan.length-1][0],t);
      const [rear,front,depth,offset]=section(span),q=(1+cos(tau*u))*.5;
      const z=mix(rear,front,q),d=direction*depth*sin(tau*u)*(.44+.71*q);
      const x=horizontal?span*direction:offset-d,y=horizontal?offset+d:span*direction;
      const edge=(1-smooth(.012,.072,q)),tip=smooth(.69,.995,t);
      const shade=(horizontal?sin(tau*u)*direction+.12:kind==='anal'?-.32:1);
      const lift=main?smooth(.60,1.86,span):0;
      const k=1-.25*tip+.22*edge;
      add(x,y,z,[k,k,k],2,0,direction*lift,0,z,span*direction+(!horizontal?2.7:0),
        shade,(.81-.26*tip)*(1-.68*edge));
    });
  }
  foil([[.413,-1.08,.26,.121,0],[.54,-1.033,.17,.134,0],[.603,-.862,.098,.123,0],
    [.696,-.776,-.044,.106,0],[.83,-.746,-.192,.089,0],[1,-.75,-.381,.067,0],
    [1.17,-.804,-.592,.049,0],[1.254,-.801,-.717,.023,0],[1.268,-.776,-.774,.001,0]],
    'y',1,26,'dorsal');
  foil([[.214,-2.36,-1.81,.060,0],[.30,-2.27,-1.92,.05,0],[.453,-2.23,-2.11,.036,0],
    [.495,-2.251,-2.249,.001,0]],'y',1,12,'second');
  foil([[.180,-2.5,-1.99,.050,0],[.235,-2.392,-2.046,.046,0],[.338,-2.357,-2.208,.029,0],
    [.396,-2.392,-2.391,.001,0]],'y',-1,12,'anal');
  for(const side of [-1,1]){
    foil([[.386,.135,1.572,.156,-.219],[.61,.084,1.451,.153,-.253],
      [.83,.036,1.22,.134,-.274],[1.104,-.089,.793,.11,-.302],
      [1.353,-.273,.362,.088,-.363],[1.604,-.455,-.041,.064,-.429],
      [1.761,-.503,-.287,.041,-.471],[1.836,-.5,-.431,.022,-.481],
      [1.852,-.472,-.471,.001,-.483]],'x',side,26,'pectoral');
    foil([[.174,-1.806,-.984,.079,-.348],[.337,-1.728,-1.135,.076,-.34],
      [.508,-1.665,-1.444,.045,-.378],[.616,-1.726,-1.724,.002,-.401]],'x',side,13,'pelvic');
    foil([[.064,-3.21,-2.19,.040,.044],[.17,-3.074,-2.415,.031,.022],
      [.237,-2.864,-2.728,.018,.009],[.246,-2.808,-2.807,.002,.009]],'x',side,8,'keel');
  }
  // Taller upper lobe, small terminal notch and a curved lower blade.
  foil([[-.944,-3.831,-3.83,.002,0],[-.918,-3.847,-3.763,.018,0],[-.801,-3.794,-3.536,.041,0],
    [-.482,-3.55,-3.133,.083,0],[-.221,-3.422,-2.949,.113,0],[.032,-3.405,-2.851,.139,0],
    [.257,-3.453,-3.032,.123,0],[.55,-3.635,-3.295,.093,0],[.91,-3.901,-3.626,.066,0],
    [1.038,-4.017,-3.765,.05,0],[1.07,-3.97,-3.804,.049,0],[1.108,-4.022,-3.845,.044,0],
    [1.212,-4.097,-4.001,.027,0],[1.251,-4.099,-4.098,.001,0]],'y',1,44,'tail');
  const g=new T.BufferGeometry();
  for(const [name,data,n] of [['position',points,3],['color',rgbArray,3],['whaleRig',rig,4],['whaleInk',ink,4]]){
    g.setAttribute(name,new T.Float32BufferAttribute(data,n));
  }
  g.setIndex(tri);g.computeVertexNormals();
  g.boundingSphere=new T.Sphere(new T.Vector3(0,0,-.25),4.32);
  return g;
}

const common=`
  varying vec4 vWhaleInk;
  varying vec4 vWhalePart;
  varying vec3 vWhaleWorld;
  uniform vec4 uWhalePose;
`;
const joints=`
  #include <beginnormal_vertex>
  float knot=clamp((position.z+4.25)*4.,0.,30.9999);
  int jWhale=int(knot);
  vec4 vertebra=mix(uWhaleBones[jWhale],uWhaleBones[jWhale+1],fract(knot));
  float aWhale=vertebra.w, hWhale=whaleRig.y*uWhalePose.x;
  mat3 yawWhale=mat3(cos(aWhale),0.,-sin(aWhale),0.,1.,0.,sin(aWhale),0.,cos(aWhale));
  mat3 jawWhale=mat3(1.,0.,0.,0.,cos(hWhale),sin(hWhale),0.,-sin(hWhale),cos(hWhale));
  objectNormal=yawWhale*jawWhale*objectNormal;
`;
const vertex=`
  #include <begin_vertex>
  vWhalePart=whaleRig;
  vWhaleInk=whaleInk;
  vec3 pivotWhale=vec3(0.,-.07,2.625);
  transformed=jawWhale*(transformed-pivotWhale)+pivotWhale;
  transformed.x*=1.+whaleRig.w*uWhalePose.w;
  transformed.y+=abs(whaleRig.z)*uWhaleFin.x+whaleRig.z*uWhaleFin.y;
  transformed=vertebra.xyz+yawWhale*vec3(transformed.xy,transformed.z-position.z)+vec3(0.,0.,position.z);
  vWhaleWorld=(modelMatrix*vec4(transformed,1.)).xyz;
`;
const pigment=`
  #include <map_fragment>
  float whaleKind=vWhalePart.x;
  float whaleBody=1.-step(.25,abs(whaleKind-1.));
  float whaleFin=1.-step(.25,abs(whaleKind-2.));
  float whaleEye=1.-step(.25,abs(whaleKind-3.));
  vec2 skinUV=vWhaleInk.xy;
  vec4 cloud=texture2D(uWhaleNoise,skinUV*vec2(.051,.066));
  vec4 fleck=texture2D(uWhaleNoise,skinUV*vec2(.32,.38));
  vec4 tooth=texture2D(uWhaleNoise,skinUV*vec2(1.88,2.96)+.0006*fleck.xy);
  vec3 toothLamina=dermalLamina((skinUV+.0018*fleck.rg)*vec2(103.,91.),1.50);
  float whalePolish=0.,whaleRelief=0.;
  if(whaleKind>4.5){
    float rib=skinUV.x+.017*sin(3.14*skinUV.y)*cos(skinUV.x*6.28);
    diffuseColor.rgb*=.91+.131*sin(rib*213.)+.17*cloud.b;
  }
  if(whaleBody+whaleFin>.5){
    // The live hide keeps a broken pale lattice and staggered polka dots
    // between bars. Aliasing is suppressed analytically, including in fog.
    float head=smoothstep(1.44,2.29,skinUV.x)*whaleBody;
    float lattice=(1.-head)*whaleBody;
    float s=skinUV.x,v=skinUV.y;
    vec2 p=skinUV+.027*(cloud.rg-.5)+.005*(fleck.rg-.5);
    p.x+=.033*sin(5.*v+1.86*s)+.053*abs(v)+.028*sin(4.12*s)+.017*sin(8.3*s);
    p.y+=.029*sin(4.7*s+1.3*v)+.019*sin(3.84*v-1.84*s);
    vec2 tile=vec2(p.x*1.80,p.y*2.16);
    vec2 band=abs(fract(tile+.5)-.5);
    vec2 blur=min(.17*vec2(1.),.012+.6*fwidth(tile));
    vec2 line=1.-smoothstep(vec2(.0),vec2(.044,.034)+blur,band);
    float stripes=lattice*(line.x*(.012+.25*cloud.g)+line.y*(.014+.103*cloud.b));
    stripes*=.71+.47*fleck.a;
    // Smaller marks on the broad head and the outer edges of the foils.
    vec2 cell=tile*vec2(4.,3.);
    cell.x+=max(0.,s-1.53)*2.68*whaleBody;
    cell.y+=1.84*head*v;
    cell+=whaleFin*vec2(2.2*s,2.1*v);
    vec2 footprint=fwidth(cell);
    vec2 id=floor(cell);
    vec4 variation=texture2D(uWhaleNoise,(id+.5)/128.,-9.);
    vec2 centre=.50+(variation.rg-.5)*(.49-.126*lattice);
    vec2 delta=(fract(cell)-centre)*mix(vec2(1.02,.98),vec2(1.,1.10),lattice);
    // Broken pearls: subtly elliptical, with a contracted pigment rim
    // and occasional pinpricks beside a larger spot. Filtering converges
    // to constant coverage as a mark becomes smaller than a pixel.
    delta.x+=.24*(variation.g-.5)*delta.y;
    delta.y*=.88+.24*variation.r;
    float size=(.111+.106*variation.b)*(.84+.29*cloud.b);
    float d=length(delta)+.046*(fleck.g-.5)+.018*(tooth.b-.5);
    float aa=.019+.41*max(footprint.x,footprint.y);
    float dots=1.-smoothstep(size-aa,size+aa,d);
    float micro=skinResolve(footprint);
    float border=(1.-smoothstep(.0,.042+aa,abs(d-size-.016)))*micro;
    float chip=length(delta-vec2(.239*(1.-2.*step(.5,variation.r)),.24*(variation.b-.5)));
    float fleckMask=(1.-smoothstep(.04-aa,.063+aa,chip))*smoothstep(.64,.92,variation.a)*micro;
    dots=max(dots,.82*fleckMask);
    dots=mix(dots,.086,smoothstep(.40,1.26,aa*2.));
    float weight=max(stripes,dots*(.65+.35*variation.a))*vWhaleInk.w;
    float side=vWhaleInk.z+.122*(cloud.r-.5)+.043*(fleck.g-.5);
    float pale=1.-smoothstep(-.14,.108,side);
    float edge=1.-smoothstep(-.08,.91,side);
    vec3 slate=mix(vec3(.015,.047,.082),vec3(.110,.172,.195),edge);
    slate*=.67+.43*cloud.g+.24*fleck.b;
    float whiteMarble=.61*fleck.b+.39*cloud.r;
    float shadeCloud=sin(17.3*s+6.1*v+1.1*cloud.r)*sin(13.7*v-5.2*s+2.*cloud.b);
    slate*=1.+.157*shadeCloud+.189*(fleck.g-.5);
    slate+=vec3(.015,.032,.032)*smoothstep(.48,.9,cloud.b+.23*(fleck.r-.5));
    // Soft creases at the five gill covers. These follow the skin
    // coordinates and breathe with the cheek rather than being decals.
    float cheek=whaleBody*smoothstep(1.26,1.43,s)*(1.-smoothstep(2.10,2.26,s));
    float cheekY=side-.29;
    float aperture=cheek*(1.-smoothstep(.37,.68,abs(cheekY)));
    float plates=(s-2.075-.079*cheekY-.134*cheekY*cheekY)*6.176;
    float fold=fract(plates+.5)-.5;
    float soft=aperture*(1.-smoothstep(.09,.54,fwidth(plates)));
    float pocket=soft*(1.-smoothstep(.015,.36,abs(fold+.061)));
    float ridge=soft*(1.-smoothstep(.04,.26,abs(fold-.179)));
    float canal=abs(side-.453-.034*sin(s*3.53)-.011*(cloud.b-.5));
    float seam=whaleBody*(1.-smoothstep(-.67,1.52,s))*(1.-smoothstep(.002,.022+fwidth(side),canal));
    slate*=1.+.17*ridge-.42*pocket-.21*border*vWhaleInk.w;
    vec3 pearl=mix(vec3(.624,.686,.638),vec3(.795,.806,.708),whiteMarble);
    pearl*=.84+.17*cloud.r+.16*fleck.r+.071*smoothstep(.014,.16,size-d);
    vec3 hide=mix(slate,pearl,min(.97,weight));
    hide=mix(hide,vec3(.62,.68,.63)*(.881+.18*cloud.g+.056*fleck.r),pale);
    float freckles=toothLamina.z*(.27+.11*head);
    float nacre=toothLamina.y*(.19+.21*weight);
    hide*=1.+freckles+nacre-.13*seam-.09*pocket;
    hide+=vec3(.011,.031,.040)*toothLamina.y*(1.-.60*weight);
    whalePolish=.058*weight+.038*ridge-.067*pocket+.097*(fleck.a-.5);
    whaleRelief=.18*ridge-.42*pocket-.17*seam-.071*border*vWhaleInk.w;
    diffuseColor.rgb*=hide*(.919+.162*tooth.r);
  }
  float coverage=smoothstep(.15,.67,length(vViewPosition));
  if(coverage<1.&&coverage<fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005839)))))discard;
`;
const relief=`
  #include <normal_fragment_maps>
  vec3 pxW=dFdx(-vViewPosition),pyW=dFdy(-vViewPosition);
  vec3 rxW=cross(pyW,normal),ryW=cross(normal,pxW);
  float detW=dot(pxW,rxW);
  float bumpW=(.67*tooth.g+.53*fleck.r+.48*toothLamina.x+whaleRelief)*(whaleBody+whaleFin);
  vec3 gradW=(dFdx(bumpW)*rxW+dFdy(bumpW)*ryW)*(.00130*sign(detW)/max(1.e-8,abs(detW)));
  normal=normalize(normal-gradW*min(1.,.22/max(.0001,length(gradW))));
`;
const light=`
  float rimW=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),3.8);
  float timeW=uWhalePose.y;
  vec2 seaW=vWhaleWorld.xz+vWhaleWorld.y*vec2(.52,-.30);
  vec2 wavesW=vec2(dot(seaW,vec2(4.26,1.83)),dot(seaW,vec2(.81,5.59)));
  wavesW+=1.48*sin(wavesW.yx*.79+timeW*vec2(.7,-.42));
  float causticW=.5*sin(wavesW.x+.76*timeW)+.5*sin(wavesW.y-.61*timeW);
  outgoingLight*=1.+.73*smoothstep(.69,1.,causticW)*smoothstep(-19.,-2.,vWhaleWorld.y)*(1.-smoothstep(-.65,.0,vWhaleWorld.y));
  outgoingLight+=rimW*vec3(.031,.076,.095)+.055*diffuseColor.rgb;
  if(whaleKind>4.5)outgoingLight*=.13+.71*pow(abs(vWhaleInk.y*2.-1.),2.);
  outgoingLight+=vec3(.21,.39,.43)*(1.-step(.25,abs(whaleKind-4.)));
  outgoingLight*=mix(vec3(.23,.47,.66),vec3(1.),exp(-max(.0,-vWhaleWorld.y-7.)*.033));
  #include <opaque_fragment>
`;

export function makeWhaleShark(T,small=false){
  const root=new T.Group();
  root.scale.setScalar(4/3);
  root.name='Китовая акула';root.rotation.order='YXZ';root.userData.biteHull=true;
  const bones=Array.from({length:32},()=>new T.Vector4()),pose=new T.Vector4(),fin=new T.Vector2();
  const {geometry,noise,release}=retainWildAsset(T,small?"wild-whale":"hero-whale",()=>{
    const pixels=new Uint8Array(128*128*4);
    let seed=709063;
    for(let i=0;i<pixels.length;i++)pixels[i]=(seed=(Math.imul(seed,1664525)+1013904223)>>>0)>>>24;
    const noise=new T.DataTexture(pixels,128,128,T.RGBAFormat);
    noise.generateMipmaps=true;noise.magFilter=T.LinearFilter;noise.minFilter=T.LinearMipmapLinearFilter;
    noise.wrapS=noise.wrapT=T.RepeatWrapping;noise.needsUpdate=true;
    return {geometry:geometryFor(T,small),noise};
  });
  const material=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.58,metalness:.018});
  material.name='Китовая акула · звёздный узор';
  material.customProgramCacheKey=()=> 'whale-shark-v25';
  material.onBeforeCompile=s=>{
    Object.assign(s.uniforms,{uWhaleNoise:{value:noise},uWhaleBones:{value:bones},
      uWhalePose:{value:pose},uWhaleFin:{value:fin}});
    s.vertexShader=common+`
      attribute vec4 whaleInk;
      attribute vec4 whaleRig;
      uniform vec4 uWhaleBones[32];
      uniform vec2 uWhaleFin;
    `+s.vertexShader.replace('#include <beginnormal_vertex>',joints).replace('#include <begin_vertex>',vertex);
    s.fragmentShader=common+`
${dermisGLSL}
`+'uniform sampler2D uWhaleNoise;\n'+s.fragmentShader
      .replace('#include <map_fragment>',pigment)
      .replace('#include <roughnessmap_fragment>',`
        #include <roughnessmap_fragment>
        float whaleWet=(whaleBody+whaleFin)*(.078+.064*smoothstep(-.25,.38,vWhaleWorld.y));
        roughnessFactor=mix(clamp(roughnessFactor-whaleWet-whalePolish+.14*(tooth.r-.5)-.11*toothLamina.y,.22,.75),.087,whaleEye);
      `).replace('#include <normal_fragment_maps>',relief).replace('#include <opaque_fragment>',light);
  };
  const showUntilMouth=coatMealPlane(T,material,"vWhaleWorld");
  const mesh=new T.Mesh(geometry,material);
  mesh.name='Body';root.add(mesh);
  let phase=2.87,drive=0,bend=0,dive=0,dry=0;
  function update(dt,speed,t,options={}){
    const ease=1-exp(-dt*5.7);
    drive=mix(drive,clamp((options.menu?3.48:speed)/15.2),ease);
    bend=mix(bend,clamp((options.turn||0)*.73,-1,1),ease);
    dive=mix(dive,clamp(options.pitch||0,-1,1),ease);
    dry=mix(dry,options.outOfWater?1:0,ease);
    // .5 and .71 harmonics share a 100-beat period. A one-beat wrap
    // snaps the pectorals and tail vertically every time the tail resets.
    phase=(phase+dt*tau*(.205+.61*drive**.83)*(1+.079*sin(.846*t))*(1-.43*dry))%(100*tau);
    const amplitude=(.332+.445*sqrt(drive))*(.93+.07*cos(1.093*t));
    const sweep=(.19+.09*(1-drive))*(1-.60*abs(bend))*(1-.65*dry);
    // Integrate tangents along the centreline. This keeps the length of
    // the tail constant when it sweeps, even halfway into a turn.
    for(let j=0;j<bones.length;j++){
      const bone=bones[j],u=1-j/31;
      const beat=sin(phase-5.72*u);
      const wave=beat*(1+smooth(.45,.73,u)*(sweep+.095*(1-beat*beat)));
      const angle=amplitude*(u**2.14*wave-.044*(1-u)*sin(phase-3.7))
        +bend*(.102-.633*u*u);
      // The tip participates in the dive too. Project the link onto the
      // horizontal plane so vertical flex cannot stretch the last joint.
      const y=.036*sin(phase*.5-3.23*u)*u+.112*dive*u*u;
      if(!j){bone.set(0,y,0,angle);continue;}
      const prev=bones[j-1],a=.5*(angle+prev.w),span=sqrt(.0625-(y-prev.y)**2);
      bone.set(prev.x+span*sin(a),y,prev.z+span*cos(a)-.25,angle);
    }
    const {x,y,z}=bones[17];for(const bone of bones){bone.x-=x;bone.y-=y;bone.z-=z;}
    const breath=.5+.5*sin(t*1.63+.19*sin(.7*t)),bite=clamp(options.bite||0);
    pose.set(.045+.088*breath+.325*bite,t,bend,.012*(1-breath)+.016*bite);
    fin.set(.067*sin(phase*.71-.36)+.014*sin(phase-1.3)-.070*dive-.096*dry,.123*bend);
  }
  // On-demand CPU mirror used by anatomy.mjs. The same vertex indices
  // identify a bite on the bent mesh and its permanent rest-skin mark.
  let posed;
  mesh.userData.poseForBite=()=>{
    const src=geometry.attributes.position.array,rig=geometry.attributes.whaleRig.array;
    const out=posed??=new Float32Array(src.length);
    for(let i=0,k=0;i<src.length;i+=3,k+=4){
      const x=src[i]*(1+rig[k+3]*pose.w),y=src[i+1],z=src[i+2];
      const knot=clamp((z+4.25)*4,0,30.9999),j=knot|0,r=knot-j,m=bones[j],n=bones[j+1];
      const a=mix(m.w,n.w,r),h=rig[k+1]*pose.x;
      const dy=y+.07,dz=z-2.625,Y=cos(h)*dy-sin(h)*dz-.07,Z=sin(h)*dy+(cos(h)-1)*dz;
      out[i]=mix(m.x,n.x,r)+cos(a)*x+sin(a)*Z;
      out[i+1]=mix(m.y,n.y,r)+Y+abs(rig[k+2])*fin.x+rig[k+2]*fin.y;
      out[i+2]=mix(m.z,n.z,r)+z-sin(a)*x+cos(a)*Z;
    }
    return out;
  };
  update(0,0,0);
  return {root,update,showUntilMouth,dispose(){
    root.removeFromParent();mesh.removeFromParent();
    release();material.dispose();posed=null;
  }};
}
