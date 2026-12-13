import {coatMealPlane} from "./wildlife-kit.mjs?v=36";
// Electrophorus electricus. Metres, +Z at the snout, +Y at the back.
// A scaleless knifefish, not a moray: no dorsal/pelvic fins, no forked tail.
// The ventral ribbon, not the spine, supplies most of the swimming stroke.
const {PI,sin,cos,min,max,exp,sqrt,abs}=Math, TAU=2*PI, HALF=1.125;
const sat=(x,a=0,b=1)=>min(b,max(a,x)), mix=(a,b,t)=>a+(b-a)*t;
const smooth=(a,b,x)=>{const t=sat((x-a)/(b-a));return t*t*(3-2*t)};
const bell=x=>exp(-x*x), white=[1,1,1], hinge=.974;

// Width, back height, belly height and lateral axis at each station.
// Flatten and broaden the end of the skull. The lower jaw protrudes a
// little, ending in the wide U characteristic of this species.
const form=[
  [-1.125,.0001,.016,.015,.0155],[-1.116,.002,.023,.006,.015],
  [-1.085,.006,.032,-.006,.014],[-1.03,.010,.039,-.019,.012],
  [-.956,.017,.046,-.030,.009],[-.806,.029,.057,-.046,.006],
  [-.635,.042,.066,-.060,.003],[-.45,.053,.072,-.070,.002],
  [-.225,.062,.077,-.078,.001],[0,.073,.085,-.085,0],
  [.225,.082,.093,-.092,0],[.45,.090,.101,-.098,0],
  [.64,.096,.105,-.101,0],[.780,.098,.102,-.098,-.001],
  [.868,.098,.094,-.092,-.003],[.903,.099,.089,-.090,-.008],
  [.952,.097,.078,-.084,-.014],[hinge,.095,.073,-.080,-.016],
  [1.010,.090,.064,-.074,-.0156],[1.048,.085,.052,-.067,-.0144],
  [1.079,.076,.040,-.061,-.0113],[1.098,.064,.031,-.055,-.009],
  [1.114,.046,.020,-.045,-.007],[1.121,.031,.012,-.036,-.0078],
  [1.124,.016,.003,-.024,-.008],[1.125,.0001,-.0079,-.0081,-.008]
];
function slope(i,j){return (form[i+1][j]-form[i][j])/(form[i+1][0]-form[i][0])}
const tangents=form.map((p,i)=>p.map((v,j)=>{
  if(!i||i===form.length-1)return slope(i?i-1:0,j);
  const a=slope(i-1,j),b=slope(i,j);
  return a*b>0?2*a*b/(a+b):0;
}));
function crossSection(z){
  let i=0;
  while(i<form.length-2&&form[i+1][0]<z)i++;
  const a=form[i],b=form[i+1],span=b[0]-a[0],t=sat((z-a[0])/span),u=1-t;
  const v=j=>mix(a[j],b[j],t*t*(3-2*t))+span*t*u*(u*tangents[i][j]-t*tangents[i+1][j]);
  return [v(1),v(2),v(3),v(4)];
}
function surface(z,a,lower,section=crossSection(z)){
  const [w,top,bottom,y]=section;
  const head=smooth(.82,1.08,z),tip=smooth(1.056,1.125,z);
  const u=sin(a),v=cos(a);
  const jaw=lower?smooth(hinge,1.012,z):0;
  // Depressed cranium, low orbit and rising paired olfactory ridges.
  // Hollow out the eyes instead of setting a glass ball on the cheek.
  const area=abs(a),face=lower?0:smooth(.886,.984,z)*(1-tip);
  const pit=face*bell((z-1.044)/.013)*bell((area-1.157)/.205);
  const brow=face*bell((z-1.043)/.034)*bell((area-.854)/.153);
  const bridge=face*bell((area-.39)/.151)*.0022;
  const cheek=lower?0:smooth(.844,.958,z)*(1-tip)*bell((area-1.24)/.27);
  const x=w*u*(1+.153*head*v*v+.063*(1-head)*v*(lower?-1:1))+
    u*(.0018*brow-.0035*pit-.0008*cheek);
  const h=y+((lower?bottom:top)-y)*v*(1+.159*head*u*u)
     +bridge+.0025*brow-.0021*pit;
  return [x,h-jaw*.0011*(1-v),z-(lower?0:.0022*tip)];
}
const gillAt=z=>bell((z-.914)/.050);
function sculpt(T,small){
  const xyz=[],col=[],ink=[],rig=[],tris=[],seams=[];
  // Ink: kind, u, v, local pigment. Rig: jaw, gill, pectoral, ribbon span.
  function put(p,shade=white,kind=0,u=0,v=0,k=0,jaw=0,gill=0,wing=0,span=0){
    xyz.push(...p);col.push(...shade);ink.push(kind,u,v,k);rig.push(jaw,gill,wing,span);
  }
  function grid(n,m,fn,closed=false,flip=false){
    const start=xyz.length/3,stride=closed?n:n+1;
    for(let j=0;j<=m;j++){
      for(let i=0;i<stride;i++)fn(i/n,j/m,i,j);
      if(!j)continue;
      const row=start+stride*(j-1);
      for(let i=0;i<n;i++){
        const a=row+i,b=row+(i+1)%stride;
        if(flip)tris.push(a,b,a+stride,b,b+stride,a+stride);
        else tris.push(a,a+stride,b,b,a+stride,b+stride);
      }
    }
    return start;
  }
  function cord(n,sides,curve){
    const path=Array.from({length:n+1},(_,i)=>curve(i/n));
    const d=new T.Vector3(),u=new T.Vector3(1,0,0),v=new T.Vector3(),p=new T.Vector3();
    grid(sides,n,(t,s,i,j)=>{
      const node=path[j];
      if(!i){
        d.fromArray(path[min(j+1,n)].p).sub(p.fromArray(path[max(j-1,0)].p)).normalize();
        if(abs(d.dot(u))>.97)u.set(0,1,0);
        v.crossVectors(d,u).normalize();u.crossVectors(v,d).normalize();
      }
      p.fromArray(node.p).addScaledVector(u,node.r*sin(t*TAU)).addScaledVector(v,node.r*cos(t*TAU));
      put(p.toArray(),node.c,0,0,0,0,node.jaw,node.gill);
    },true);
  }
  // Spheroids in the cheek's tangent frame. Iris, pupil and glint never
  // billboard towards the viewer when a player orbits around the fish.
  function bead(face,side,lift,w,h,r,shade,kind=0,n=12,jaw=0){
    const x=face[0]+side*lift,y=face[1],z=face[2];
    grid(n,small?4:8,(u,v)=>{
      const angle=(v-.5)*PI,f=cos(angle),a=f*sin(u*TAU),b=f*cos(u*TAU);
      const depth=w*sin(angle);
      put([x+side*(depth-.30*r*b-.33*h*a),y+h*a+.33*depth,z+r*b+.30*depth],shade,kind,0,0,0,jaw);
    },true,side<0);
  }

  // Upper and lower skin meet with matched normals right up to the hinge.
  // Farther forward they part into articulated lips and a lined oral cavity.
  const half=small?8:32,body=small?31:85,head=small?12:45;
  let section;
  for(const lower of [false,true]){
    const start=grid(half,body+head,(u,t,i,j)=>{
      const z=j<=body?mix(-HALF,hinge,j/body):HALF-(HALF-hinge)*((body+head-j)/head)**1.77;
      if(!i)section=crossSection(z);
      const a=(u-.5)*PI;
      const p=surface(z,a,lower,section),y=(lower?-1:1)*cos(a);
      // The two components of the section direction interpolate without
      // a seam on the back, flank or belly, even across the jaw hinge.
      put(p,white,1,z,sin(a),y,lower?smooth(hinge,1.012,z):0,gillAt(z)*sin(a)**2);
    },false,lower);
    if(lower)for(let i=0;i<=body;i++){
      const a=i*(half+1);
      seams.push([a,start+a],[a+half,start+a+half]);
    }
    grid(small?5:16,head,(u,t)=>{
      const z=HALF-(HALF-hinge)*(1-t)**1.77;
      const [w,,,y]=crossSection(z),r=sin(PI*u),f=smooth(hinge,1.012,z);
      const arch=.012*r*smooth(HALF,1.107,z)*f;
      const p=[w*(2*u-1),y-(lower?.0011*f+arch:-arch),z-(lower?0:.0022*smooth(1.056,HALF,z))];
      put(p,[.034+.059*t,.005+.018*t,.008+.011*t],6,u,t,lower?1:0,lower?f:0);
    },false,!lower);
  }
  // Each lip is one continuous sweep around the snout. Two half-sweeps
  // would leave pinholes at the centre of the face when the jaw opens.
  for(const low of [false,true]){
    cord(small?24:62,small?5:9,s=>{
      const t=1-abs(2*s-1),z=HALF-(HALF-hinge)*(1-t)**1.76;
      const p=surface(z,Math.sign(s-.5)*PI/2,low),f=smooth(hinge,1.012,z);
      if(s===.5){p[0]=0;p[1]=low?-.0091:-.008;}
      p[1]+=low?-.0011:.0002;
      const shade=.72+.15*t+.086*sin(57*s)+.048*cos(145*s+.34);
      // A muted rolled lip, thin at the corner and interrupted by the
      // paired anterior nasal pads. No painted smile or rounded cord ends.
      const r=.00008+(.0011+.00114*t)*smooth(0,.26,t)*(.94+.09*cos(81*s));
      return {p,r,c:low?[.26*shade,.17*shade,.098*shade]:[.036*shade,.030*shade,.022*shade],jaw:low?f:0};
    });
  }
  for(const side of [-1,1]){
    // Thin commissure tissue between the two lips. Its lower border
    // rides the mandible; the upper border stays on the cheek.
    grid(3,small?5:10,(u,t)=>{
      const z=hinge+.068*t,ang=side*PI/2;
      const upper=surface(z,ang,false),lower=surface(z,ang,true);
      const f=smooth(hinge,1.012,z);
      put([side*(abs(upper[0])-.0006-.004*u*(1-u)),mix(upper[1],lower[1],u),mix(upper[2],lower[2],u)],
        [.056,.023,.015],0,0,0,0,u*f);
    },false,side<0);
    if(!small){
      // Short branchial opening behind the cheek. The lip and inset slit
      // respond to the same breath as the skin under the pectoral base.
      for(const ridge of [false,true])cord(19,6,t=>{
        const z=.878+.039*(t-.51)**2+(ridge?.003:0),a=side*(.85+.59*t);
        const p=surface(z,a,true);p[0]+=side*.00025;
        return {p,r:.0001+sin(t*PI)**.65*(ridge?.0014:.00175),
          c:ridge?[.107,.077,.044]:[.017,.013,.010],gill:gillAt(z)*sin(a)**2};
      });
    }
    // Smaller, almost flush eye. The outer orbital lid, translucent
    // grey-blue iris and recessed pupil are fitted to the socket above.
    const eye=surface(1.044,side*1.157,false);
    bead(eye,side,-.0004,.0024,.0081,.0093,[.036,.038,.038],0,small?8:20);
    bead(eye,side,.00064,.00224,.0059,.0063,[.142,.161,.162],0,small?8:20);
    bead(eye,side,.00198,.00185,.0034,.00388,[.021,.032,.039],4,small?8:20);
    if(!small){
      const glint=[eye[0],eye[1]+.0018,eye[2]+.00113];
      bead(glint,side,.00339,.00064,.00072,.00096,[.33,.44,.45],5,8);
      // Small anterior nasal tubules partly hidden by a pale folded rim.
      for(const [z,a] of [[1.083,.933],[1.111,1.248]]){
        const nostril=surface(z,side*a,false);
        const front=z>1.1;
        bead(nostril,side,-.0002,.00244,.00334,.00381,front?[.24,.192,.106]:[.076,.069,.053]);
        bead(nostril,side,.00105,.0019,.00165,.00235,[.019,.018,.014]);
      }
    }
    // Rounded paired fans with 34 radii per side. The attachment is buried
    // just inside the skin so it stays sealed even at maximum yaw.
    grid(small?12:68,small?4:12,(u,v)=>{
      const a=PI*(u-.5),chord=cos(a),curve=sin(a);
      const ribs=cos(34*TAU*u),scallop=.0017*(1-ribs)*v*v;
      const z=.868+.006*curve-v*(.069+.072*chord-.018*curve)+scallop;
      const x=.087+.002*curve+v*(.036+.029*chord+.009*curve)+.00029*ribs*v;
      const y=-.026+.009*curve+v*(.030*curve+.010*chord+.003)-.021*v*(1-v);
      put([side*x,y,z],white,3,u,v,curve,0,gillAt(z),side*v);
    },false,side>0);
  }
  // Continuous ribbon from the throat to the caudal tip. Rays are
  // swept aft; span, not distance to the spine, drives the rolling wave.
  grid(small?68:438,small?4:9,(u,t)=>{
    const zRoot=.812-1.937*u,edge=smooth(0,.082,u)*smooth(1,.930,u);
    const rib=cos(219*TAU*u);
    const z=zRoot-(.023+.024*u)*edge*t;
    const h=(.040+.021*sin(PI*u)+.007*u)*smooth(0,.104,u)*smooth(1,.946,u);
    const scallop=.00105*h/.061*(1-rib)*t*t;
    const span=t*h-scallop;
    const y=crossSection(z)[2]+(.0045-.005*t)*edge-span;
    put([edge*(.00040*sin(u*118.32)+.00022*rib*t),y,z],white,2,u,t,h,0,0,0,span);
  });

  // Fit the lip bevel into the nominal length while retaining the exact
  // shoulder and hinge coordinates used by collision and attack logic.
  let lip=0;
  for(let i=2;i<xyz.length;i+=3)lip=max(lip,xyz[i]);
  for(let i=2;i<xyz.length;i+=3)if(xyz[i]>hinge)xyz[i]=hinge+(xyz[i]-hinge)*(HALF-hinge)/(lip-hinge);
  const g=new T.BufferGeometry();
  for(const [name,data,size] of [['position',xyz,3],['color',col,3],['eelInk',ink,4],['eelRig',rig,4]])g.setAttribute(name,new T.Float32BufferAttribute(data,size));
  g.setIndex(tris);g.computeVertexNormals();
  const normals=g.attributes.normal,v=new T.Vector3(),w=new T.Vector3();
  for(const [a,b] of seams){
    v.fromBufferAttribute(normals,a).add(w.fromBufferAttribute(normals,b)).normalize();
    for(const i of [a,b])normals.setXYZ(i,v.x,v.y,v.z);
  }
  g.computeBoundingBox();g.boundingSphere=new T.Sphere(new T.Vector3(),1.34);
  return g;
}

const header=`
  varying vec4 vEE;
  varying vec3 vEEWorld;
  uniform vec4 uEEFace;  // jaw, breathing, time, external field strength
`;
const frame=`
  #include <beginnormal_vertex>
  float eeU=clamp((position.z+1.125)*(32./2.25),0.,31.99999);
  int eeI=int(eeU);
  vec4 eeBone=mix(uEEBones[eeI],uEEBones[eeI+1],fract(eeU));
  float eeAngle=eeBone.w,eeJaw=uEEFace.x*eelRig.x;
  float eeC=cos(eeAngle),eeS=sin(eeAngle),eeCJ=cos(eeJaw),eeSJ=sin(eeJaw);
  mat3 eeYaw=mat3(eeC,0.,-eeS,0.,1.,0.,eeS,0.,eeC);
  mat3 eeGape=mat3(1.,0.,0.,0.,eeCJ,eeSJ,0.,-eeSJ,eeCJ);
  vec2 eeFin=vec2(0.,1.);
  if(eelRig.w>0.){
    // Two opposed waves meet near the middle at hover. Their meeting
    // point slides off the appropriate end for forward / reverse swimming.
    float uu=eelInk.y,span=eelRig.w;
    float flow=uEEWave.z+.036*sin(.94*uEEFace.z);
    float lead=smoothstep(flow-.074,flow+.074,uu);
    float sweep=19.65*uu-.66*eelInk.z;
    vec2 ph=vec2(uEEWave.x-sweep,uEEWave.x+sweep-19.65);
    float wave=mix(sin(ph.x),sin(ph.y),lead);
    float angle=wave*uEEWave.y+uEEWave.w;
    eeFin=vec2(sin(angle),cos(angle));
    float slope=span*10.07*uEEWave.y*mix(cos(ph.x),-cos(ph.y),lead);
    objectNormal=normalize(vec3(eeFin.y*objectNormal.x-eeFin.x*objectNormal.y,
      eeFin.x*objectNormal.x+eeFin.y*objectNormal.y,objectNormal.z-slope*objectNormal.x));
  }
  objectNormal=eeYaw*eeGape*objectNormal;
`;
const warp=`
  #include <begin_vertex>
  vEE=eelInk;
  vec3 eePivot=vec3(0.,-.014,.974);
  transformed=eePivot+eeGape*(transformed-eePivot);
  transformed.x*=1.+eelRig.y*uEEFace.y;
  transformed.xy+=vec2(eeFin.x,1.-eeFin.y)*eelRig.w;
  float eeWing=eelRig.z;
  transformed.x+=uEEFan.x*eeWing;
  transformed.y+=abs(eeWing)*uEEFan.y+eeWing*uEEFan.z;
  transformed.z+=abs(eeWing)*uEEFan.w;
  transformed=eeBone.xyz+eeYaw*vec3(transformed.xy,transformed.z-position.z)+vec3(0.,0.,position.z);
  vEEWorld=(modelMatrix*vec4(transformed,1.)).xyz;
`;
// The acuity of a pore is bounded by the projected pixel footprint.
// Each channel has independent spacing, ellipticity, depth and falloff.
// x = occlusion, y = low rolled rim, z = dimple relief, w = shadow skirt.
const pits=`
  vec4 eePits(vec2 st,float radius,float side){
    vec2 pix=fwidth(st);
    float aa=max(.005,.32*max(pix.x,pix.y));
    vec3 p=fract(vec3(floor(st.x)+side*21.4,floor(st.x),7.7)*vec3(.1031,.1030,.0973));
    p+=dot(p,p.yzx+33.33);
    vec3 dice=fract((p.xxy+p.yzz)*p.zyx);
    vec2 q=vec2(fract(st.x)-.5,st.y)-vec2(.22,.16)*(dice.rg-.5);
    q.x=q.x*(.94+.29*dice.y)+q.y*(.22-.37*dice.r);
    float d=length(q);
    float r=radius*(.69+.61*dice.b);
    float well=1.-smoothstep(.29*r-aa,r+aa,d);
    float lip=1.-smoothstep(.04*r,.47*r+aa,abs(d-1.13*r));
    float skirt=1.-smoothstep(.47*r,2.24*r+aa,d);
    float mask=(1.-smoothstep(radius*.63,radius*2.02,aa))*(.64+.36*dice.y);
    return mask*vec4(well,lip*(.54-.44*q.y/(.001+d)),.22*lip-.91*well-.22*skirt,skirt);
  }
`;
const pigment=`
  #include <map_fragment>
  float eeKind=vEE.x,eeHeight=0.,eeFilm=0.,eeGloss=.47;
  if(eeKind>.5&&eeKind<1.5){
    // Two continuous mappings across the dorsal midline. Mips replace
    // unresolved granulation by its mean rather than pixel noise.
    float s=vEE.y,x=vEE.z,y=vEE.w;
    // Local orthogonal nose and tail projections collapse smoothly
    // at the poles. Cylindrical coordinates alone make a radial star
    // at the tip of the snout, especially obvious during a close bite.
    float width=sqrt(clamp((1.125-abs(s))/.079,0.,1.));
    float ux=x*width,uy=y*width;
    vec2 uv=vec2(s+.053*ux,.094*uy+.016*ux);
    vec2 uv2=vec2(s-.044*uy,.083*ux-.062*uy);
    // A low-frequency warp breaks up the raster axes on the projected
    // cylinder; nested layers keep cranial freckles in place at all zooms.
    vec4 wide=texture2D(uEENoise,uv*vec2(.037,.061));
    vec4 stone=texture2D(uEENoise,uv2*.119+.007*wide.gb);
    vec4 mid=texture2D(uEENoise,uv*.294+.009*stone.ba);
    vec4 grain=texture2D(uEENoise,uv2*1.033+.005*mid.gb);
    vec4 fine=texture2D(uEENoise,uv*5.77+.0017*grain.rb);
    float head=smoothstep(.768,1.031,s);
    float temperament=.42*wide.r+.29*stone.g+.18*mid.b+.11*grain.g;
    float v=uy+.21*(temperament-.5)+.12*(mid.r-.5)+.08*(grain.g-.5);
    float back=smoothstep(-.28,.95,v);
    float ochre=smoothstep(-.39,1.05,s);
    float chest=1.-smoothstep(-.97+.49*head,-.50+.43*head,v);
    float lip=1.-smoothstep(.020,.103,abs(uy));
    float muscle=.37*wide.g+.29*stone.a+.23*mid.g+.11*fine.b;
    float stain=smoothstep(.51,.766,muscle);
    float cloudy=smoothstep(.43,.796,temperament);
    float fleck=smoothstep(.636,.84,.32*mid.a+.42*grain.r+.26*fine.g);
    float soot=smoothstep(.62,.84,.18*stone.g+.37*mid.b+.31*grain.b+.14*fine.b);
    // Blue-black back, smoked green flanks and a warm copper underside
    // near the head. The side band breaks up into irregular islands.
    vec3 color=mix(vec3(.135,.119,.083),vec3(.036,.053,.061),back);
    color+=vec3(.092,.092,.060)*cloudy;
    color=mix(color,vec3(.035,.061,.056),.48*stain);
    float flank=1.-smoothstep(.025,.32,abs(v+.21));
    color+=vec3(.066,.041,.014)*flank*(.23+.74*wide.g)*(.23+.77*mid.a);
    vec3 bronze=mix(vec3(.178,.125,.084),vec3(.625,.306,.083),ochre);
    color=mix(color,bronze,chest*(.82+.18*cloudy));
    color=mix(color,vec3(.095,.081,.062),lip*head*.62);
    color*=.64+.69*muscle+.17*(mid.a-.5)+.18*(fine.r-.5)-.40*soot;
    color+=vec3(.106,.094,.061)*fleck*(.67+.55*ochre);
    // The pores are depressions, not a row of beads. Irregular dark
    // canals continue onto the two branches along the cheek and chin.
    float shift=.086+.081*sin(2.34*s+.92)+.043*head+.014*sin(s*26.1);
    float delta=(uy-shift)*(.67+.33*smoothstep(-1.,.31,s));
    float extent=smoothstep(-1.08,-.985,s)*(1.-smoothstep(.859,.913,s));
    float canal=extent*(1.-smoothstep(.0,.053+.37*fwidth(delta),abs(delta)));
    vec4 wells=eePits(vec2((s+1.065)*49.16,delta*4.15),.087,sign(x))*extent;
    float faceMask=smoothstep(.870,.919,s)*(1.-smoothstep(1.098,1.119,s));
    if(s>.828){
      float lower=y+.23+.051*cos(s*49.6);
      float cheek=y-.107-.043*sin(33.*s);
      float arch=abs(x)-.40-.056*sin(34.6*s);
      float temple=y-.444+.088*cos(62.*s);
      float row=smoothstep(.938,.98,s);
      wells+=faceMask*(eePits(vec2(s*53.7,cheek*4.7),.116,sign(x))+
             row*eePits(vec2(s*46.9,lower*3.52),.109,sign(x))+
             smoothstep(.62,.78,y)*eePits(vec2(s*73.1,arch*6.25),.087,sign(x))+
             (1.-smoothstep(.971,1.024,s))*eePits(vec2(s*56.7,temple*4.6),.072,sign(x)));
      float orbital=length(vec2((s-1.044)/.012,(y-.402)/.16));
      color*=1.-.29*(1.-smoothstep(.46,1.49,orbital));
      float eyelid=1.-smoothstep(.07,.28,abs(orbital-1.17));
      color+=vec3(.019,.015,.012)*eyelid;
    }
    float grainPit=smoothstep(.68,.84,.32*mid.b+.43*grain.a+.25*fine.g);
    color*=1.-.11*canal-.42*grainPit;
    color*=1.-clamp(.77*wells.r+.22*wells.a,0.,.94);
    color+=vec3(.080,.076,.063)*wells.g;
    // The granules catch a thin layer of water; light relief, no scales.
    eeHeight=.16*mid.g+.16*grain.b+.115*fine.g+.76*wells.b-.092*canal-.29*grainPit+.21*fleck;
    eeGloss=.396+.083*(grain.a-.5)+.065*(wide.b-.5)+.028*chest+.046*head+.095*wells.r;
    eeFilm=.53+.33*back+.22*fleck;
    diffuseColor.rgb*=max(color,vec3(.0001));
  }else if(eeKind>1.5&&eeKind<3.5){
    float u=vEE.y,h=vEE.z;
    bool ribbon=eeKind<2.5;
    float spokes=ribbon?u*219.:u*34.;
    float trace=spokes+.126*sin(5.8*h+2.4*u)+.08*h*h;
    float blur=fwidth(trace);
    float clear=1.-smoothstep(.16,.79,blur);
    vec4 webNoise=texture2D(uEENoise,vec2(.005*spokes,h*.093));
    float rib=.5+.5*cos(6.283185*trace);
    rib=mix(.22,rib*rib*rib,clear);
    float split=trace*2.+(.176+.23*webNoise.b)*h;
    float fork=(.5+.5*cos(6.283185*split))*(1.-smoothstep(.25,.88,fwidth(split)))*smoothstep(.28,.75,h);
    float edge=smoothstep(.914,.993,h);
    float veins=sin(112.*h+1.7*sin(6.283185*trace));
    float tissue=.052*veins*(1.-smoothstep(.04,.16,fwidth(h)))*clear;
    vec3 rootTone=ribbon?mix(vec3(.30,.152,.059),vec3(.050,.054,.045),smoothstep(.04,.65,u)):vec3(.083,.072,.054);
    vec3 web=mix(rootTone,vec3(.052,.049,.047),smoothstep(.044,.807,h));
    web+=vec3(.098,.082,.049)*rib*(.62+.34*h)+vec3(.067,.046,.028)*fork;
    web+=vec3(.176,.151,.103)*edge*(.60+.46*webNoise.a);
    web*=.78+.47*webNoise.g+tissue;
    diffuseColor.rgb*=web;
    // Laminae transmit background colour between the denser rays. Fade
    // the exposed rim into the water but retain the silhouette in motion.
    diffuseColor.a*=clamp(.952-.43*smoothstep(.08,.92,h)+.24*rib+.094*fork-.115*edge+.093*webNoise.b,.44,1.);
    eeHeight=.27*rib+.14*edge+.089*fork+tissue;
    eeFilm=.31+.51*edge;eeGloss=.445-.074*edge;
  }else if(eeKind>5.5){
    float lip=abs(2.*vEE.y-1.);
    float folds=vEE.z*12.+.51*lip;
    float ridge=(.5+.5*cos(folds*6.283185))*(1.-smoothstep(.15,.58,fwidth(folds)));
    float arch=smoothstep(.50,.85,lip);
    diffuseColor.rgb*=.71+.53*arch+.23*ridge;
    eeHeight=.21*ridge;eeFilm=.25;eeGloss=.355;
  }else if(eeKind>3.5){
    eeFilm=.37;eeGloss=.265;
  }
`;
const relief=`
  #include <normal_fragment_maps>
  vec3 eeDx=dFdx(-vViewPosition),eeDy=dFdy(-vViewPosition);
  vec3 eeR=cross(eeDy,normal),eeT=cross(normal,eeDx);
  float eeDet=dot(eeDx,eeR);
  vec3 eeGradient=(eeR*dFdx(eeHeight)+eeT*dFdy(eeHeight))*(.00048*sign(eeDet)/max(abs(eeDet),1.e-9));
  normal=normalize(normal-eeGradient*min(1.,.215/max(.000001,length(eeGradient))));
`;
const water=`
  float eeFresnel=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),2.75);
  vec2 eeProjection=vEEWorld.xz+vEEWorld.y*vec2(.38,-.30);
  vec2 eePath=vec2(dot(eeProjection,vec2(4.8,1.7)),dot(eeProjection,vec2(-1.3,6.5)));
  eePath+=1.36*sin(eePath.yx*.85+uEEFace.z*vec2(.62,-.57));
  float eePattern=.5*sin(eePath.x+uEEFace.z*.79)+.5*sin(eePath.y-uEEFace.z*.55);
  float eeDay=smoothstep(-22.,-1.9,vEEWorld.y)*(1.-smoothstep(-.51,.05,vEEWorld.y));
  outgoingLight*=1.+.68*eeDay*smoothstep(.62,.98,eePattern);
  outgoingLight+=diffuseColor.rgb*.125;
  if(eeKind>1.5&&eeKind<3.5){
    float eeWeb=smoothstep(.085,.96,vEE.z);
    outgoingLight+=vec3(.031,.034,.026)*eeWeb*(.22+.78*eeDay);
  }
  outgoingLight+=vec3(.045,.108,.132)*eeFresnel*eeFilm;
  // Brief blue reflection from the surrounding discharge, never an
  // illuminated stripe or permanently glowing organ.
  outgoingLight+=vec3(.026,.085,.12)*eeFilm*uEEFace.w*(.08+.92*eeFresnel);
  outgoingLight*=mix(vec3(.33,.58,.75),vec3(1.),exp(-max(.0,-vEEWorld.y-5.)*.050));
  #include <opaque_fragment>
`;

// A single indexed draw per actor. Both LODs use the same 64 KiB source of
// mipmapped detail, but every actor owns its pose and wound uniforms.
const libraries=new WeakMap();
function acquire(T,small){
  let lib=libraries.get(T);
  if(!lib){
    const texels=new Uint8Array(128*128*4);
    let state=810281;
    for(let i=0;i<texels.length;i++){
      state=(Math.imul(1664525,state)+1013904223)>>>0;
      texels[i]=state>>>24;
    }
    const texture=new T.DataTexture(texels,128,128,T.RGBAFormat);
    texture.name='Electrophorus · skin grain';
    texture.wrapS=texture.wrapT=T.RepeatWrapping;
    texture.generateMipmaps=true;texture.minFilter=T.LinearMipmapLinearFilter;
    texture.magFilter=T.LinearFilter;texture.needsUpdate=true;
    lib={texture,refs:0,forms:[null,null]};libraries.set(T,lib);
  }
  const index=small?1:0;
  const model=lib.forms[index]??={geometry:sculpt(T,small),refs:0};
  model.refs++;lib.refs++;
  return {geometry:model.geometry,noise:lib.texture,release(){
    if(!--model.refs){model.geometry.dispose();lib.forms[index]=null;}
    if(!--lib.refs){lib.texture.dispose();libraries.delete(T);}
  }};
}
let sequence=0;
export function makeEel(T,small=false){
  const {geometry,noise,release}=acquire(T,small);
  const root=new T.Group();root.name='Электрический угорь';root.rotation.order='YXZ';
  const bones=Array.from({length:33},()=>new T.Vector4()),face=new T.Vector4(),fan=new T.Vector4(),wave=new T.Vector4();
  // Transparent for the webs only. Opaque skin still writes depth and
  // all portions share a single indexed pass, including the near-side fan.
  const mat=new T.MeshStandardMaterial({side:T.DoubleSide,vertexColors:true,roughness:.38,metalness:.008,transparent:true,depthWrite:true});
  mat.forceSinglePass=true;
  mat.name='Электрический угорь · влажная кожа';
  mat.customProgramCacheKey=()=>small?'eel-school-v32':'eel-hero-v32';
  mat.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,{uEEBones:{value:bones},uEEFace:{value:face},uEEFan:{value:fan},uEEWave:{value:wave},uEENoise:{value:noise}});
    shader.vertexShader=header+`
      uniform vec4 uEEBones[33],uEEFan,uEEWave;
      attribute vec4 eelRig,eelInk;
    `+shader.vertexShader.replace('#include <beginnormal_vertex>',frame).replace('#include <begin_vertex>',warp);
    shader.fragmentShader=header+pits+'uniform sampler2D uEENoise;\n'+shader.fragmentShader
      .replace('#include <map_fragment>',pigment)
      .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\nroughnessFactor=eeGloss;')
      .replace('#include <normal_fragment_maps>',small?'#include <normal_fragment_maps>':relief)
      .replace('#include <opaque_fragment>',water);
  };
  const showUntilMouth=coatMealPlane(T,mat,"vEEWorld");
  const mesh=new T.Mesh(geometry,mat);mesh.name='Body';mesh.renderOrder=1;root.add(mesh);
  let drive=0,steer=0,dive=0,air=0,flow=.5,shock=0;
  let phase=small?(sequence++*.618033989%1)*TAU:.78,thrust=phase;
  function update(dt,speed,t,options={}){
    dt=sat(dt,0,.17);
    const slew=1-exp(-7.6*dt),reverse=options.reverse||speed<-.001;
    const desired=options.menu?.161:sat(abs(speed)/8.75);
    drive=mix(drive,desired,slew);
    flow=mix(flow,.5+(reverse?-.64:.64)*smooth(.006,.375,desired),slew);
    steer=mix(steer,sat((options.turn||0)*.51,-1,1),slew);
    dive=mix(dive,sat(options.pitch||0,-1,1),slew);
    air=mix(air,options.outOfWater?1:0,slew);
    shock=max(sat(options.charge||0),shock*exp(-13.6*dt));
    const lift=sqrt(drive),gulp=sat(options.bite||0);
    phase=(phase+dt*TAU*(.265+.75*drive)*(1-.49*air))%(TAU*100);
    thrust=(thrust+dt*TAU*(1.32+2.16*lift+shock*1.69)*(1-.88*air))%(TAU*100);
    const bend=((options.menu?.59:.35)+.26*drive)*(1-.65*air)*(1-.41*shock);
    const crest=.42*sin(phase*.37)+.15*cos(.71*t);
    // Arc-length preserving integration. The skull is rigid; most of the
    // turn trails behind the shoulder instead of swinging the bite point.
    const step=2*HALF/32;
    for(let i=0;i<33;i++){
      const k=sat((.86-(i-16)*step)/1.985);
      const u=6.86*k+crest*(.46+.64*k);
      const undulation=mix(sin(phase+u),sin(phase-u),smooth(-.14,.51,flow));
      const yaw=bend*undulation*k*(.58+.51*k)-.95*steer*k*k+.035*sin(phase-.2)*(1-k)
        +shock*.125*sin(11.57*k-.54)*k;
      // The portrait includes a slight roll of the travelling bend so the
      // animal stays sinuous from the menu camera's near-perfect side view.
      const arc=options.menu?.036*k*(2-k)*sin(phase-6.1*k+.21):0;
      const y=arc+((options.menu?.108:.053)*sin(.77*phase-4.68*k)+.12*dive)*k*k;
      if(!i){bones[i].set(0,y,0,yaw);continue;}
      const prev=bones[i-1],a=.5*(prev.w+yaw),span=sqrt(max(0,step*step-(y-prev.y)**2));
      bones[i].set(prev.x+span*sin(a),y,prev.z+span*cos(a)-step,yaw);
    }
    const {x,y,z}=bones[16];
    for(const bone of bones){bone.x-=x;bone.y-=y;bone.z-=z;}
    const breath=.5+.5*cos(2.49*t+.38*sin(.88*t));
    face.set(.001+.007*breath+.46*gulp,.013*(1-breath)+.022*gulp,t,shock);
    const fold=(.031*drive+.033*shock+.024*air);
    fan.set(.011*sin(1.65*phase)-fold,.022*cos(1.65*phase)-.017*dive,.018*steer,-fold*.45);
    wave.set(thrust,(.565+.34*lift)*(1-.91*air),flow,.19*steer+.12*shock*sin(2*thrust));
  }
  // Exact CPU counterpart for the game's sparse bite queries. Normal play
  // never touches the vertex arrays or allocates a new copy of the mesh.
  let posed=null,disposed=false;
  mesh.userData.poseForBite=()=>{
    const src=geometry.attributes.position.array,weights=geometry.attributes.eelRig.array;
    const marks=geometry.attributes.eelInk.array,out=posed??=new Float32Array(src.length);
    const seam=wave.z+.036*sin(.94*face.z);
    for(let j=0,k=0;j<src.length;j+=3,k+=4){
      const x=src[j],y=src[j+1],z=src[j+2],s=sat((z+HALF)*16/HALF,0,31.99999);
      const i=s|0,f=s-i,a=bones[i],b=bones[i+1],yaw=mix(a.w,b.w,f);
      const jaw=weights[k]*face.x,w=weights[k+2],span=weights[k+3];
      let X=x*(1+weights[k+1]*face.y)+w*fan.x;
      let Y=cos(jaw)*(y+.014)-sin(jaw)*(z-hinge)-.014+abs(w)*fan.y+w*fan.z;
      const Z=sin(jaw)*(y+.014)+(cos(jaw)-1)*(z-hinge)+abs(w)*fan.w;
      if(span>0){
        const u=marks[k+1],sweep=19.65*u-.66*marks[k+2];
        const angle=wave.y*mix(sin(wave.x-sweep),sin(wave.x+sweep-19.65),smooth(seam-.074,seam+.074,u))+wave.w;
        X+=span*sin(angle);Y+=span*(1-cos(angle));
      }
      out[j]=mix(a.x,b.x,f)+cos(yaw)*X+sin(yaw)*Z;
      out[j+1]=mix(a.y,b.y,f)+Y;
      out[j+2]=mix(a.z,b.z,f)+z-sin(yaw)*X+cos(yaw)*Z;
    }
    return out;
  };
  update(0,0,0);
  return {root,update,showUntilMouth,dispose(){
    if(disposed)return;disposed=true;
    root.removeFromParent();root.clear();mat.dispose();release();posed=null;
  }};
}
