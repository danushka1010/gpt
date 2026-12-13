import {coatMealPlane} from "./wildlife-kit.mjs?v=36";
// Pygocentrus nattereri: original procedural model; not a scan.
// Reference: Smithsonian National Zoo · red-bellied piranha; Schartl et
// al., Genome Biol. Evol. 2019 fig. 1. Its presence in the reef is fiction.
// Coordinates are metres in the scene. +Z points toward the chin.
const {PI,sin,cos,exp,min,max,abs,hypot,atan2,sqrt,imul}=Math,TAU=PI*2;
const clamp=(x,a=0,b=1)=>min(b,max(a,x)),mix=(a,b,t)=>a+(b-a)*t;
function ease(a,b,x){const q=clamp((x-a)/(b-a));return q*q*(3-2*q)}
const bell=x=>exp(-x*x), WHITE=[1,1,1], LENGTH=.309;
const color=(a,b,t)=>[mix(a[0],b[0],t),mix(a[1],b[1],t),mix(a[2],b[2],t)];
const jawStart=.303;

// [z, width, back, belly, lateral line]. Dense stations describe the
// steep skull and heavy protruding jaw while keeping a slender peduncle.
const shape=[
  [-.396,.005,.017,-.023,-.003],[-.379,.02,.040,-.038,-.003],
  [-.354,.031,.051,-.045,-.005],[-.316,.038,.054,-.047,-.008],
  [-.272,.044,.068,-.083,-.010],[-.210,.055,.103,-.132,-.012],
  [-.146,.066,.148,-.170,-.012],[-.068,.073,.186,-.206,-.014],
  [.016,.086,.214,-.223,-.020],[.096,.091,.223,-.226,-.026],
  [.167,.093,.210,-.209,-.033],[.227,.091,.194,-.187,-.040],
  [.279,.087,.175,-.170,-.064],[.318,.085,.149,-.151,-.077],
  [.35,.081,.122,-.135,-.075],[.377,.076,.095,-.117,-.064],
  [.405,.067,.072,-.089,-.043],[.426,.056,.053,-.066,-.025],
  [.444,.041,.036,-.044,-.018],[.457,.025,.022,-.026,-.0093],
  [.466,.0006,-.0024,-.0032,-.0028]
];
function spline(points,x){
  const n=points.length;
  let i=0;while(i<n-2&&x>points[i+1][0])i++;
  const p=points[i],q=points[i+1],d=q[0]-p[0],t=clamp((x-p[0])/d),f=1-t;
  const tan=(a,j)=>{
    const p=points[max(0,a-1)],q=points[a],r=points[min(n-1,a+1)];
    let u=(q[j]-p[j])/(q[0]-p[0]),v=(r[j]-q[j])/(r[0]-q[0]);
    if(a===0)return v;if(a===n-1)return u;
    return u*v>0?2*u*v/(u+v):0;
  };
  return p.slice(1).map((v,j)=>mix(v,q[j+1],t*t*(3-2*t))+d*t*f*(f*tan(i,j+1)-t*tan(i+1,j+1)));
}
function shell(z,t,lower,sect=spline(shape,z)){
  const [w,up,down,centre]=sect,side=sin(t),arch=cos(t);
  const base=centre+((lower?down:up)-centre)*arch;
  const face=ease(.218,.349,z),tip=ease(.405,.466,z);
  const orbit=lower?0:bell((z-.375)*46)*bell((base-.057)*35);
  const crest=lower?0:bell((z-.353)*21)*bell((base-.110)*28);
  const operculum=bell((z-.252+(base+.013)*.15)*20)*bell((base-.027)*5.7);
  const groove=bell((z-(.210+.32*(base+.015)**2-.031*cos(base*11.2)))*51)*bell(base*3.73);
  const breadth=w*(1+(.065-.036*face)*arch*(lower?-1:1))+.019*operculum+.009*crest-.006*orbit-.0048*groove;
  const x=side*breadth*(1-.04*tip),y=base-(lower?.0015:0)*tip;
  return [x,y,z-(lower?0:.0048*tip)];
}
const hinge=z=>ease(jawStart,.405,z);
function atlas(T,small,playable=false){
  const positions=[],pigment=[],ink=[],rig=[],indices=[],joins=[];
  function put(v,col=WHITE,k=0,u=0,w=0,a=0,jaw=0,fan=0,gill=0){
    positions.push(...v);pigment.push(...col);ink.push(k,u,w,a);rig.push(jaw,fan,gill);
  }
  function grid(n,m,fn,closed=false,flip=false){
    const start=positions.length/3,stride=closed?n:n+1;
    for(let j=0;j<=m;j++){
      for(let i=0;i<stride;i++)fn(i/n,j/m,i,j);
      if(!j)continue;
      const off=start+(j-1)*stride;
      for(let i=0;i<n;i++){
        const a=off+i,b=off+(i+1)%stride;
        if(flip)indices.push(a,b,a+stride,b,b+stride,a+stride);
        else indices.push(a,a+stride,b,b,a+stride,b+stride);
      }
    }
    return start;
  }
  function seam(n,m,path){
    const data=Array.from({length:n+1},(_,i)=>path(i/n));
    const u=new T.Vector3(1,0,0),v=new T.Vector3(),d=new T.Vector3(),p=new T.Vector3(),q=new T.Vector3();
    grid(m,n,(a,t,i,j)=>{
      const k=data[j];
      if(!i){
        d.fromArray(data[min(n,j+1)].p).sub(q.fromArray(data[max(0,j-1)].p)).normalize();
        if(abs(d.dot(u))>.95)u.set(0,1,0);
        v.crossVectors(d,u).normalize();u.crossVectors(v,d).normalize();
      }
      p.fromArray(k.p).addScaledVector(u,k.r*sin(a*TAU)).addScaledVector(v,k.r*cos(a*TAU));
      put(p.toArray(),k.c,0,0,0,0,k.jaw||0,0,k.gill||0);
    },true);
  }
  function wing(edge,root,rays,tonal,pose,n=2*rays){
    n=small?max(7,n>>1):n;
    grid(n,small?4:8,(u,v)=>{
      const [frontY,frontZ]=spline(edge,u);
      const [x,y,z,wo]=root(u),t=v*(.990+.010*cos(rays*TAU*u));
      const a = (typeof pose==='function'?pose(u,t):pose);
      const wav=.005*sin(PI*v)*sin(u*PI);
      const p=[x+(wo||0)*t+wav*sin(4.3*u),mix(y,frontY,t)+wav,mix(z,frontZ,t)+wav];
      put(p,WHITE,2,rays*u,v,tonal,0,a);
    });
  }

  const half=small?12:22,body=small?23:42,face=small?12:24;
  for(const lower of [false,true]){
    let v;
    const start=grid(half,body+face,(u,t,i,j)=>{
      const z=j<=body?mix(-.396,.307,j/body):mix(.307,.466,1-((body+face-j)/face)**1.56);
      if(i===0)v=spline(shape,z);
      const a=(u-.5)*PI,p=shell(z,a,lower,v),jW=lower?hinge(z):0;
      put(p,WHITE,1,z,cos(a)*(lower?-1:1),sin(a),jW,0,
        (sin(a)**2)*bell((p[2]-.233)*12.3));
    },false,lower);
    if(lower)for(let j=0;j<=body;j++){
      joins.push([j*(half+1),start+j*(half+1)],[j*(half+1)+half,start+j*(half+1)+half]);
    }
    // The lined mouth connects to the lip instead of revealing a hole.
    grid(small?7:14,face,(u,v)=>{
      const z=mix(jawStart,.466,v),ang=(u-.5)*PI,[w,,,y]=spline(shape,z);
      const a=sin(ang),f=hinge(z);
      const p=[w*a,y+(lower?-1:1)*.020*cos(ang)*f*(1-ease(.446,.466,z)),z-(lower?0:.0048*ease(.405,.466,z))];
      put(p,[.034+.037*v,.006+.010*v,.011+.004*v],6,u,v,0,lower?f:0);
    },false,lower);
  }

  // Lip surfaces meet without a dark triangular sprite. The crest stays
  // closed except for a brief click, when the ivory tips become visible.
  function lip(t,low){
    const u=2*t-1,f=abs(u),z=.466-.141*f**1.73;
    const p=shell(z,Math.sign(u)*PI/2,low);
    if(f<.001)p[0]=0;
    p[1]+=low?-.0017:.00125;
    return {p,z};
  }
  for(const low of [false,true]){
    seam(small?21:41,small?5:8,u=>{
      const {p,z}=lip(u,low),t=sin(PI*u);
      const c=low?color([.113,.036,.026],[.198,.064,.032],t):color([.030,.038,.037],[.089,.034,.023],t);
      return {p,r:.0002+(.0036+.00155*Number(low))*t**.72,c,jaw:low?hinge(z):0};
    });
    if(playable)seam(small?24:42,5,u=>{
      const {p,z}=lip(u,low),f=sin(PI*u),s=low?1:-1;
      p[0]*=.95;p[1]+=s*(.003+.0033*f);p[2]-=.007+.0049*f;
      return {p,r:.0007+.0027*f,c:color([.064,.025,.022],[.097,.031,.026],f),jaw:low?hinge(z):0};
    });
    if(playable){
      // Sharpened enamel crowns taper to an off-centre edge rather than
      // looking like pegs. Broad roots sit flush inside the firm gum.
      const n=small?11:17,step=.754/(n-.57);
      for(let i=0;i<n;i++){
        const u=.12+(i+(low?.52:.19))*step,{p,z}=lip(u,low);
        const a=lip(u-step*.38,low).p,b=lip(u+step*.38,low).p;
        const len=hypot(b[0]-a[0],b[2]-a[2]),dx=(b[0]-a[0])/(len||1),dz=(b[2]-a[2])/(len||1);
        const tangent=[dx,0,dz],normal=[-dz,0,dx],front=1-abs(2*u-1),sgn=low?1:-1;
        if(normal[2]>0){normal[0]*=-1;normal[2]*=-1;}
        const width=max(.0033,len*.49),height=(low?.0227:.0189)*(.67+.33*front)*(1+.08*sin(i*2.41+(low?.4:0)));
        const sharp=[.95,.81,.586,.365,.128,.013];
        const zRoot=z-.0065-.0034*front;
        const pivot=[p[0]*.962,p[1]+sgn*.00215,zRoot];
        grid(4,small?3:5,(u,t,k,j)=>{
          const theta=u*TAU,w=sharp[small?[0,2,4,5][j]:j];
          const y=t*height*sgn,side=cos(theta),inset=sin(theta);
          // Sharp convex outer face, concave blade towards the throat.
          const fluting=small?0:((j&1)?.0012:0)*t*(1-t);
          const cut=side*(width*w+fluting)-.255*width*t*t;
          const h=inset*(.0011+(.0051+.0021*front)*(1-t)*w)+.0035*t*(2-t);
          const xyz=[pivot[0]+cut*tangent[0]+h*normal[0],pivot[1]+y,pivot[2]+cut*tangent[2]+h*normal[2]];
          const pigment=color([.364,.302,.221],[.816,.794,.668],ease(.024,.81,t));
          put(xyz,pigment,5,u,t,low?1:0,low?hinge(z):0);
        },true,low);
      }
    }else{
    // Small interlocking cusps, hidden behind both lips at rest.
    const n=small?9:15;
    for(let a=0;a<n;a++){
      const u=.135+.73*(a+.35*Number(low))/(n-.65),{p,z}=lip(u,low);
      const base=p.slice(),dx=(u-.5)*.017;
      base[0]*=.90;base[2]-=.010+.014*abs(2*u-1);
      const d=(low?1:-1)*(.0085+.004*cos(a*2.6)),w=.0032;
      const corners=[[base[0]-w,base[1],base[2]-.003],[base[0]+w,base[1],base[2]-.003],
        [base[0]+dx,base[1]+d,base[2]+.0015],[base[0],base[1],base[2]+.003]];
      const j=positions.length/3;
      for(const [i,v] of corners.entries())put(v,i===2?[.66,.649,.53]:[.359,.31,.235],5,0,0,0,low?hinge(z):0);
      indices.push(j,j+1,j+2,j,j+2,j+3,j+1,j+3,j+2,j,j+3,j+1);
    }
    }

  }

  for(const s of [-1,1]){
    // Continuous outer orbit and inset gold/charcoal iris. Reflections
    // are shading on the cornea, never little white objects or LEDs.
    const p=shell(.369,s*.806,false);
    p[0]-=s*.0076;
    const rings=small?
      [[1.57,-.37,[.115,.124,.112]],[1.06,.046,[.088,.081,.057]],[.82,.277,[.26,.134,.056]],[.56,.490,[.010,.010,.011]],[0,.544,[.004,.006,.008]]]:
      [[1.55,-.49,[.091,.110,.105]],[1.29,-.11,[.069,.088,.079]],[1.098,.020,[.112,.119,.090]],
      [1.044,.134,[.087,.081,.065]],[.945,.229,[.039,.033,.025]],[.863,.291,[.268,.087,.039]],
      [.747,.395,[.344,.150,.066]],[.644,.446,[.220,.098,.045]],[.60,.469,[.061,.042,.026]],
      [.55,.492,[.012,.009,.012]],[.41,.523,[.004,.006,.008]],[0,.548,[.003,.004,.006]]];
    grid(small?12:28,rings.length-1,(t,v,i,j)=>{
      const [r,h,colour]=rings[j],u=r*cos(TAU*t),b=r*sin(TAU*t),R=.0265;
      const fit=playable?.0114*ease(.972,1.55,r):0;
      const q=[p[0]+s*(R*(h-.29*u-.14*b)-fit),p[1]+R*(b+.13*h),p[2]+R*(u+.29*h)];
      put(q,colour,3,u,b,0);
    },true,s>0);
    if(!small){
      // Dorsal opercular hinge, rolled branchial edge and small nasal
      // slits are seated on the same morph as the main cheek shell.
      for(let ridge=0;ridge<2;ridge++)seam(22,5,u=>{
        const t=u*PI,a=s*(.29+2.50*u),z=.220-.045*sin(t)+.044*u*u+.0044*ridge;
        const p=shell(z,a>0?s*(PI/2-abs(a-PI/2)):s*(PI/2-abs(-a-PI/2)),abs(a)>PI/2);
        p[0]+=s*(ridge?-.0004:.00030);
        return {p,r:.00016+(.0011+.0006*ridge)*sin(t),c:ridge?color([.099,.122,.122],[.164,.052,.022],u):[.044,.052,.048]};
      });
      seam(13,6,u=>{
        const z=.416+.015*u,a=s*(1.032+.16*u),p=shell(z,a,false);
        p[0]+=s*.00075;
        return {p,r:.0004+.0026*sin(PI*u),c:[.028,.031,.028]};
      });
    }

    // Pectoral fins: dark translucent struts over rust-coloured membrane.
    const edge=[[0,-.039,.166],[.14,-.071,.112],[.31,-.115,.051],[.51,-.145,.005],
      [.68,-.151,-.004],[.85,-.152,.064],[1,-.163,.137]];
    wing(edge,u=>{
      const z=.178-.019*u,a=s*(PI/2-.24+.035*u),p=shell(z,a,true);
      return [p[0]-s*.003,p[1]-.015*u,p[2],s*(.039+.033*sin(PI*u))];
    },small?11:15,.32,(u,t)=>s*t*t);
    const pelvic=[[0,-.158,.094],[.21,-.219,.064],[.44,-.258,.023],[.69,-.243,-.023],[1,-.196,-.025]];
    wing(pelvic,u=>{
      const z=.107-.121*u,p=shell(z,s*.362,true);
      return [p[0],p[1]+.028,p[2],s*.035];
    },small?8:10,.56,(u,t)=>s*t*t*.37);
  }
  // Tall raked dorsal and small adipose fin; long, separate anal web.
  const dorsal=[[0,.185,.185],[.12,.272,.126],[.24,.326,.055],[.34,.302,.023],
    [.49,.254,-.046],[.65,.213,-.105],[.81,.184,-.152],[1,.149,-.177]];
  wing(dorsal,u=>{
    const z=mix(.191,-.178,u),p=shell(z,.013,false);return [0,p[1]-.011,z,0];
  },small?13:18,.10,0);
  const adipose=[[0,.066,-.274],[.24,.105,-.286],[.55,.119,-.312],[.80,.092,-.339],[1,.047,-.350]];
  wing(adipose,u=>{
    const z=mix(-.272,-.349,u);return [0,shell(z,0,false)[1]-.006,z,0];
  },small?7:8,.96,0);
  const anal=[[0,-.209,.019],[.12,-.280,-.044],[.24,-.285,-.093],
    [.39,-.256,-.164],[.55,-.22,-.212],[.71,-.188,-.249],[.83,-.136,-.281],[1,-.056,-.31]];
  wing(anal,u=>{
    const z=mix(.021,-.311,u);return [0,shell(z,.027,true)[1]+.010,z,0];
  },small?17:25,.61,0);
  // Forked rounded lobes with a dark terminal band. Curved trailing edge
  // and stronger insertion under the skin at the centre rays.
  const tail=[[0,-.141,-.449],[.052,-.173,-.493],[.131,-.166,-.518],[.207,-.137,-.534],
    [.324,-.078,-.514],[.42,-.045,-.493],[.51,-.003,-.483],[.62,.048,-.491],
    [.73,.098,-.512],[.84,.146,-.534],[.934,.168,-.513],[1,.132,-.469]];
  wing(tail,u=>[.0008,.035*(2*u-1)-.003,-.362-.023*sin(PI*u),.003*sin(PI*u)],small?16:22,.80,0);

  const g=new T.BufferGeometry();
  for(const [name,data,k] of [['position',positions,3],['color',pigment,3],['piraInk',ink,4],['piraRig',rig,3]])
    g.setAttribute(name,new T.Float32BufferAttribute(data,k));
  g.setIndex(indices);g.computeVertexNormals();
  const norm=g.attributes.normal,v=new T.Vector3(),w=new T.Vector3();
  for(const [a,b] of joins){
    v.fromBufferAttribute(norm,a).add(w.fromBufferAttribute(norm,b)).normalize();
    norm.setXYZ(a,v.x,v.y,v.z);norm.setXYZ(b,v.x,v.y,v.z);
  }
  if(playable){
    const base=g.attributes.position,land=base.clone(),tag=g.attributes.piraRig;
    for(let j=0;j<land.count;j++){
      const x=base.getX(j),y=base.getY(j),z=base.getZ(j),s=x<0?-1:1;
      const wing=ease(.05,.92,abs(tag.getY(j)));
      const fold=wing*max(0,abs(x)-.052);
      const tail=ease(-.205,-.521,z),drape=.071*tail*(.83+.17*cos(y*8.3));
      land.setXYZ(j,x-s*fold*(x>0?.84:.65)+drape,y+.025*wing*wing,z-fold*.55);
    }
    const temp=new T.BufferGeometry();
    temp.setAttribute('position',land);temp.setIndex(g.index);temp.computeVertexNormals();
    const normal=temp.attributes.normal;
    for(const [a,b] of joins){
      v.fromBufferAttribute(normal,a).add(w.fromBufferAttribute(normal,b)).normalize();
      normal.setXYZ(a,v.x,v.y,v.z);normal.setXYZ(b,v.x,v.y,v.z);
    }
    g.setAttribute('aSandPosition',land);g.setAttribute('piraSandNormal',normal);
    temp.dispose();
  }
  g.computeBoundingBox();g.boundingSphere=new T.Sphere(new T.Vector3(),.65);
  return g;
}

const vary=`
  varying vec4 vPiraInk;
  varying vec4 vPiraPose;
  varying vec3 vPiraRest;
  varying vec3 vPiraWorld;
`;
const vertex=`
  ${vary}
  uniform vec4 uPiraPose;
  uniform float uPiraTime;
  attribute vec4 piraInk;
  attribute vec3 piraRig;
  #ifdef USE_INSTANCING
    attribute vec4 piraPose;
  #endif
`;
const bend=`
  #include <beginnormal_vertex>
  vec4 piPose=uPiraPose;
  #ifdef USE_INSTANCING
    piPose=piraPose;
  #endif
  float t=clamp((.179-position.z)/.713,0.,1.);
  float bendPhase=piPose.x-t*7.7-.56*t*t;
  float kick=(.115+.04*piPose.y)*sin(bendPhase)*t*t;
  kick+=.016*sin(2.*bendPhase-.35)*t*t*t;
  float piraYaw=atan((-1.404)*(.115+.04*piPose.y)*(2.*t*sin(bendPhase)-(7.7+1.12*t)*t*t*cos(bendPhase)));
  float gape=piPose.y*.57*piraRig.x;
  mat3 hinging=mat3(1.,0.,0.,0.,cos(gape),sin(gape),0.,-sin(gape),cos(gape));
  mat3 piraTurn=mat3(cos(piraYaw),0.,-sin(piraYaw),0.,1.,0.,sin(piraYaw),0.,cos(piraYaw));
  objectNormal=normalize(piraTurn*hinging*objectNormal);
`;
const deform=`
  #include <begin_vertex>
  vPiraInk=piraInk;vPiraPose=piPose;vPiraRest=position;
  vec3 hingePoint=vec3(0.,-.080,.303);
  transformed=hingePoint+hinging*(transformed-hingePoint);
  transformed.x+=kick;
  transformed.z-=.33*abs(kick)*t*t;
  float scull=sin(piPose.x*.63+3.4*position.z+sign(piraRig.y)*1.14);
  transformed.x+=piraRig.y*(.011*scull-.012*piPose.y);
  transformed.y+=abs(piraRig.y)*(.014*cos(piPose.x*.63+4.9*position.z)-.013*piPose.y);
  transformed.z-=.016*abs(piraRig.y)*(.62+.38*scull);
  transformed.xy*=1.+.012*piraRig.z*(.52+.48*sin(uPiraTime*3.47+.24*piPose.x));
  #ifdef USE_INSTANCING
    vPiraWorld=(modelMatrix*instanceMatrix*vec4(transformed,1.)).xyz;
  #else
    vPiraWorld=(modelMatrix*vec4(transformed,1.)).xyz;
  #endif
`;
const playerHeader=`
  uniform vec4 uPiraBones[17];
  uniform vec4 uPiraLive;  // opercular pulse, thrust, air, throat squeeze
  uniform vec4 uPiraFan;   // wing sweep, lift, roll and phase
  uniform float uPiraGround;
  attribute vec3 aSandPosition,piraSandNormal;
`;
const playerBend=`
  #include <beginnormal_vertex>
  vec4 piPose=uPiraPose;
  float piWing=abs(piraRig.y);
  float piJointPos=mix(position.z,.161,piWing*.78);
  float piJoint=clamp((piJointPos+.55)*(16./1.022),0.,15.99999);
  int piIndex=int(piJoint);
  vec4 piBone=mix(uPiraBones[piIndex],uPiraBones[piIndex+1],fract(piJoint));
  float piYaw=piBone.w;
  float piJaw=piPose.y*.745*piraRig.x;
  float piS=sin(piYaw),piC=cos(piYaw),piJS=sin(piJaw),piJC=cos(piJaw);
  mat3 piSpine=mat3(piC,0.,-piS,0.,1.,0.,piS,0.,piC);
  mat3 piMandible=mat3(1.,0.,0.,0.,piJC,piJS,0.,-piJS,piJC);
  objectNormal=normalize(mix(piSpine* piMandible*objectNormal,piraSandNormal,uPiraGround));
`;
const playerSkin=`
  #include <begin_vertex>
  vPiraInk=piraInk;vPiraPose=piPose;vPiraRest=position;
  vec3 piPivot=vec3(0.,-.080,.303);
  transformed=piPivot+piMandible*(transformed-piPivot);
  float face=smoothstep(.337,.467,position.z)*(1.-min(1.,1.31*piraRig.x));
  float opening=face*pow(max(0.,piPose.y),.81);
  transformed.y+=.026*opening;
  transformed.z+=.018*opening;
  transformed.x*=1.+piraRig.z*(.026*uPiraLive.x+.018*piPose.y);
  float throat=exp(-pow((position.z-.189)*8.3,2.))*smoothstep(.053,.162,-position.y);
  transformed.y+=.013*uPiraLive.w*throat;
  transformed.x+=piraRig.y*uPiraFan.x;
  transformed.y+=piWing*uPiraFan.y+piraRig.y*uPiraFan.z;
  transformed.z-=piWing*uPiraFan.w;
  transformed=vec3(0.,0.,piJointPos)+piBone.xyz+piSpine*(transformed-vec3(0.,0.,piJointPos));
  // Lower pectoral folds backwards. The unsupported tail and opposite
  // side settle separately onto a single interleaved silhouette.
  vec3 resting=aSandPosition;
  resting.x-=.006*piraRig.z*uPiraLive.x*smoothstep(.015,.075,aSandPosition.x);
  transformed=mix(transformed,resting,uPiraGround);
  vPiraWorld=(modelMatrix*vec4(transformed,1.)).xyz;
`;

const helpers=`
  float piraBell(float x){return exp(-x*x);}
  vec2 piraHash(vec2 p){
    vec3 h=fract(p.xyx*vec3(.1031,.1030,.0973));h+=dot(h,h.yzx+33.33);
    return fract((h.xx+h.yz)*h.zy);
  }
  float piraResolve(vec2 w){return 1.-smoothstep(.19,.69,max(w.x,w.y));}
  float piraRim(float d,float s, float a){return 1.-smoothstep(.12*s,s+a,abs(d));}
`;
const wetHide=`
  #include <map_fragment>
  float piPart=vPiraInk.x,piGloss=.49,piReflect=0.,piRelief=.0,piFilm=.0,piNacre=.0,piGlint=.0;
  vec3 piTransmit=vec3(0.);
  if(piPart>.5&&piPart<1.5){
    float z=vPiraInk.y,v=vPiraInk.z,u=vPiraInk.w;
    vec2 uv=vec2(z+.083*abs(u)+.049*v,v*.217+.026*u);
    vec4 cloud=texture2D(uPiraGrain,uv*vec2(.093,.179));
    vec4 mid=texture2D(uPiraGrain,uv*vec2(.27,.56)+.0048*cloud.rg);
    vec4 fine=texture2D(uPiraGrain,uv*vec2(2.22,3.75)+.0018*mid.bg);
    float flank=(1.-smoothstep(.16,.96,abs(v)))*(.74+.26*abs(u));
    float face=smoothstep(.176,.412,z);
    float spine=smoothstep(.43,.89,v+.044*cloud.b);
    float copper=1.-smoothstep(-.57,-.163,v-.134*face+.082*sin(4.2*z));
    copper*=smoothstep(-.355,-.17,z);
    float ore=.31*cloud.r+.42*mid.b+.27*fine.b;
    vec3 slate=mix(vec3(.151,.169,.147),vec3(.049,.065,.056),spine);
    slate*=.70+.41*ore+.21*mid.r;
    slate+=vec3(.082,.083,.061)*flank*(.31+.72*ore);
    slate*=1.-.13*face;
    vec3 belly=mix(vec3(.274,.040,.014),vec3(.694,.159,.027),.41+.44*smoothstep(.298,.682,ore));
    belly*=.86+.31*mid.r+.14*vPiraPose.w;
    belly=mix(belly,vec3(.43,.14,.047),smoothstep(.34,.87,face)*.42);
    slate=mix(slate,belly,copper*(.76+.23*smoothstep(-.67,-.24,v)));
    float throat=face*piraBell((v+.23)*4.15);
    slate+=vec3(.022,.015,.011)*throat;
    float rightCheek=piraBell((z-.285)*8.73)*piraBell((v+.013)*1.97);
    slate=mix(slate,vec3(.185,.198,.169)*(.61+.74*ore),rightCheek*.38*(1.-copper));
    // Overlapping silver-edged scales. The skewed grid fans toward the
    // tail, becoming smooth cheek skin at the gill-cover border.
    vec2 tile=vec2(71.3*(z-.057*v*v+.014*sin(9.*z+2.1*v)),28.6*(v+.037*sin(7.*z)+.017*sin(11.*v+2.*z)));
    vec2 span=fwidth(tile);
    tile.x+=.50*mod(floor(tile.y),2.);
    vec2 seeds=piraHash(floor(tile)),q=fract(tile)-.5-.235*(seeds-.5);
    float row=piraResolve(span)*(1.-smoothstep(.186,.276+.036*v*v,z))*smoothstep(-.385,-.318,z);
    float aa=.27*max(span.x,span.y);
    float plate=1.-smoothstep(.18,.53,length(vec2(.95*q.x,1.08*q.y)));
    float arc=q.x+.76*q.y*q.y;
    float enamel=piraRim(arc+.181,.043,aa);
    float fold=piraRim(arc+.326,.089,aa);
    float jewel=piraRim(length(vec2(1.20*q.x+.055,.86*q.y)),.09+.132*seeds.y,aa)
         *smoothstep(.48,.85,seeds.x)*(.33+.67*flank);
    float pores=piraRim(length(fract(vec2(z*114.+.17*mid.r,v*24.+.16*mid.b))-.5),.132,.029)
          *piraResolve(fwidth(vec2(z*114.,v*24.)))*face;
    float canal=v-.096-.073*sin(5.16*z)-.019*(mid.a-.5);
    float thread=piraRim(canal,.024,.33*fwidth(canal))*smoothstep(-.365,-.267,z)*(1.-face);
    float gill=v+.25;float cut=z-(.173-.034*sin(2.8*v)+.021*v*v);
    float hinge=piraRim(cut,.009,.37*fwidth(cut))*piraBell(gill*1.57);
    slate*=1.+row*(.061*plate+.037*enamel-.074*fold-.119*(seeds.y-.5))-.15*thread-.194*pores-.21*hinge;
    slate+=vec3(.191,.197,.161)*jewel*row+.012*row*enamel*(1.-copper);
    float soot=smoothstep(.68,.93,mid.a)*smoothstep(.04,.29,v)*(.70+.30*cloud.r);
    slate*=1.-.21*soot;
    diffuseColor.rgb*=slate;
    piRelief=row*(.18*plate+.091*enamel-.16*fold-.121*thread)+.114*(fine.g-.5)-.28*pores-.31*hinge;
    piGloss=.392+.095*spine+.12*pores+.048*copper-.10*row*enamel+.068*(mid.r-.5);
    piReflect=.19+.51*flank+.11*throat;
    piNacre=(.56*jewel+.39*enamel+.22*plate)*row*flank*(1.-.58*copper);
  }else if(piPart>1.5&&piPart<2.5){
    float u=vPiraInk.y,s=vPiraInk.z,sheet=vPiraInk.w;
    vec4 haze=texture2D(uPiraGrain,vec2(u*.016,s*.174));
    float curve=u+.104*sin(5.2*s+.23*u)+.11*s*s;
    float w=.45*fwidth(curve);
    float rib=piraRim(fract(curve+.5)-.5,.094,w)*(1.-smoothstep(.15,.49,w));
    float dist=abs(fract(curve+.5)-.5);
    float stem=piraRim(dist-.24*smoothstep(.36,1.,s),.047,w)*(1.-smoothstep(.15,.46,w));
    float link=piraRim(fract(s*22.8+u*.017)-.5,.12,fwidth(s*22.8));
    float seam=1.-smoothstep(.032,.105,abs(dist-.17));
    float tip=smoothstep(.7,.93,s),dark=smoothstep(.67,.80,sheet);
    float annulus=.62*(1.-smoothstep(.08,.73,s))*smoothstep(.19,.53,sheet)*(1.-dark);
    vec3 web=mix(vec3(.045,.052,.048),vec3(.254,.079,.024),annulus);
    web+=vec3(.037,.042,.031)*rib*(.35+.65*s);
    web*=.77+.42*haze.g+.11*stem-.23*link*rib+.09*seam;
    web*=1.-.46*tip*(.67+.33*dark);
    diffuseColor.rgb*=web;
    diffuseColor.a*=.873-.35*s+.27*rib+.048*stem-.087*smoothstep(.87,.99,s);
    piReflect=.42*tip+.028*stem;piRelief=.19*rib+.146*stem-.12*rib*link;
    piFilm=smoothstep(.14,.92,s)*(1.-.62*rib);
    piTransmit=mix(vec3(.059,.067,.056),vec3(.102,.039,.016),annulus);
    piGloss=.42-.13*rib+.13*haze.r;
  }else if(piPart>2.5&&piPart<3.5){
    vec2 uv=vPiraInk.yz;float r=length(uv),a=atan(uv.y,uv.x);
    float b=smoothstep(.62,.77,r)*(1.-smoothstep(.84,1.09,r));
    float spoke=sin(a*37.+2.3*sin(9.*r))*.68+.31*sin(57.*a+20.*r);
    float tune=1.-smoothstep(.033,.116,fwidth(a));
    diffuseColor.rgb*=1.+(.37*spoke-.08)*b*tune;
    diffuseColor.rgb+=vec3(.063,.027,.005)*b*tune*(.62+.38*spoke);
    piReflect=.44*(1.-smoothstep(.61,1.22,r));
    float gleam=length((uv-vec2(-.145,.275))*vec2(8.3,13.9));
    piGlint=(.58*piraBell(gleam)+.18*piraBell((uv.y-.162+.39*uv.x*uv.x)*9.8))*(1.-smoothstep(.53,.73,r));
    piGloss=mix(.178,.402,smoothstep(.59,1.19,r));
  }else if(piPart>4.5&&piPart<5.5){
    // Occlude the teeth until the jaws have actually parted.
    #ifdef PIRA_PLAYABLE
      if(vPiraPose.y<.159)discard;
      piGloss=.285-.060*vPiraInk.z;piReflect=.19+.23*vPiraInk.z;
    #else
      if(vPiraPose.y<.215)discard;
      piGloss=.29;
    #endif
  }else if(piPart>5.5){
    float folds=piraBell(fract(vPiraInk.y*17.)-.5);
    diffuseColor.rgb*=.61+.50*folds;
    piGloss=.41;
  }
  diffuseColor.a*=vPiraPose.z;
  if(diffuseColor.a<.015)discard;
`;
const normal=`
  #include <normal_fragment_maps>
  #ifndef PIRA_SCHOOL
    vec3 piDX=dFdx(-vViewPosition),piDY=dFdy(-vViewPosition);
    vec3 piRX=cross(piDY,normal),piRY=cross(normal,piDX);
    float piDet=dot(piDX,piRX);
    vec3 piNormal=(piRX*dFdx(piRelief)+piRY*dFdy(piRelief))*(.00016*sign(piDet)/max(abs(piDet),.00000001));
    normal=normalize(normal-piNormal*min(1.,.136/max(.00001,length(piNormal))));
  #endif
`;
const light=`
  float piraGrazing=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),3.28);
  float h=vPiraWorld.y;
  vec2 wave=vPiraWorld.xz+h*vec2(.38,-.30);
  float ribbon=.5*sin(4.8*wave.x+3.9*wave.y+uPiraTime*.74)+.5*sin(6.1*wave.y-1.82*wave.x-uPiraTime*.53);
  float glow=smoothstep(-20.,-3.6,h)*(1.-smoothstep(-.52,.05,h));
  outgoingLight*=1.+.23*smoothstep(.58,.89,ribbon)*glow;
  outgoingLight+=vec3(.045,.075,.097)*piraGrazing*piReflect;
  outgoingLight+=vec3(.057,.103,.117)*(.22+.47*piraGrazing)*piNacre;
  outgoingLight+=piTransmit*piFilm*(.325+.59*piraGrazing)*(.55+.45*glow);
  outgoingLight+=vec3(.098,.161,.183)*piGlint*(.40+.60*glow);
  outgoingLight+=diffuseColor.rgb*.092;
  outgoingLight*=mix(vec3(.32,.52,.62),vec3(1.),exp(-max(0.,-h-5.)*.047));
  #include <opaque_fragment>
`;

const stores=new WeakMap();
function lease(T){
  let lib=stores.get(T);
  if(!lib){
    const size=128,bytes=new Uint8Array(size*size*4);let seed=33514711;
    for(let i=0;i<bytes.length;i++){seed=(imul(seed,1664525)+1013904223)>>>0;bytes[i]=seed>>>24;}
    const noise=new T.DataTexture(bytes,size,size,T.RGBAFormat);
    noise.name='Pygocentrus · enamel, collagen and tissue';
    noise.wrapS=noise.wrapT=T.RepeatWrapping;noise.generateMipmaps=true;
    noise.minFilter=T.LinearMipmapLinearFilter;noise.magFilter=T.LinearFilter;noise.needsUpdate=true;
    lib={noise,hero:null,school:null,player:null,playerSmall:null,refs:0};stores.set(T,lib);
  }
  lib.refs++;
  return {lib,release(){
    if(!--lib.refs){lib.noise.dispose();for(const name of ['hero','school','player','playerSmall'])lib[name]?.dispose();stores.delete(T);}
  }};
}
function skin(T,lib,small=false,player=null){
  const phase={value:new T.Vector4(.1,0,1,.5)},time={value:0},grain={value:lib.noise};
  const mat=new T.MeshStandardMaterial({side:T.DoubleSide,transparent:true,depthWrite:true,
    roughness:.42,metalness:.015,vertexColors:true});
  mat.forceSinglePass=true;
  mat.name='Pygocentrus · silver scales and wet fins';
  mat.customProgramCacheKey=()=>player?(small?'piranha-player-lite-v37':'piranha-player-v37'):(small?'piranha-school-v35':'piranha-near-v35');
  mat.onBeforeCompile=(s)=>{
    Object.assign(s.uniforms,{uPiraPose:phase,uPiraTime:time,uPiraGrain:grain});
    if(player)Object.assign(s.uniforms,player);
    s.vertexShader=vertex+(player?playerHeader:'')+s.vertexShader
      .replace('#include <beginnormal_vertex>',player?playerBend:bend)
      .replace('#include <begin_vertex>',player?playerSkin:deform);
    s.fragmentShader=(player?'#define PIRA_PLAYABLE 1\n':'')+(small?'#define PIRA_SCHOOL 1\n':'')+vary+helpers+'uniform sampler2D uPiraGrain;\nuniform float uPiraTime;\n'+
      s.fragmentShader.replace('#include <map_fragment>',wetHide)
        .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\nroughnessFactor=clamp(piGloss,.14,.78);')
        .replace('#include <normal_fragment_maps>',normal).replace('#include <opaque_fragment>',light);
  };
  return {mat,phase,time};
}

// Runtime player/distant actor. The triangles are immutable and shared;
// pose, bites, damage, meal cut plane and orientation are per-instance.
let swimmerSerial=0;
const PLAYER_STEP=1.022/16, PLAYER_FRONT=.472, PLAYER_START=-.55;
export function makePiranha(T,{school=false}={}){
  const {lib,release}=lease(T),asset=school?'playerSmall':'player';
  const geometry=lib[asset]??=atlas(T,school,true);
  const parts=geometry.attributes,bones=Array.from({length:17},()=>new T.Vector4());
  const live=new T.Vector4(),fan=new T.Vector4(),ground={value:0};
  const {mat,phase,time}=skin(T,lib,school,{
    uPiraBones:{value:bones},uPiraLive:{value:live},uPiraFan:{value:fan},uPiraGround:ground
  });
  const root=new T.Group();root.name='Краснобрюхая пиранья';root.rotation.order='YXZ';
  const mesh=new T.Mesh(geometry,mat);
  mesh.name='Body';mesh.renderOrder=2;
  const b=geometry.boundingBox,scale=.3100/(b.max.z-b.min.z);
  mesh.scale.setScalar(scale);root.add(mesh);
  // The renderer's material still participates in existing combat and
  // feeding cuts. Rest mouth coordinates are usable without a GPU read.
  const showUntilMouth=coatMealPlane(T,mat,'vPiraWorld');
  const mouth=new T.Vector3(0,-.017,b.max.z*.992).multiplyScalar(scale);
  root.userData.mouth=mouth;
  let p=(swimmerSerial++*.61803398875%1)*TAU,drive=0,gape=0,steer=0,pitch=0,air=0,cough=0,dead=false,posed=null;
  function update(dt,speed,t,opt={}){
    dt=clamp(Number.isFinite(dt)?dt:0,0,.17);
    t=Number.isFinite(t)?t:0;
    const damp=rate=>1-exp(-rate*dt),aim=clamp((opt.turn||0)*.75,-1,1);
    const want=opt.menu?.13:clamp((abs(speed||0)-.42)/7.7);
    drive=mix(drive,want,damp(8.5));steer=mix(steer,aim,damp(10.2));
    pitch=mix(pitch,clamp(opt.pitch||0,-1,1),damp(8.9));
    air=mix(air,opt.outOfWater?1:0,damp(10.8));
    const rest=typeof opt.grounded==='number'?clamp(opt.grounded):opt.grounded?1:0;
    ground.value=typeof opt.grounded==='number'?rest:mix(ground.value,rest,damp(rest?22:16));
    if(abs(ground.value-rest)<.0006)ground.value=rest;
    const depth=1-ground.value;
    const request=clamp(opt.bite||0),viseme=request<.012?0:request**.77;
    // Open quickly, then close like a snap instead of trailing a long
    // interpolation. Raised chin, flared opercula and tucked fins are
    // coordinated with the same jaw envelope. No facial gore.
    gape=mix(gape,viseme*depth,damp(viseme>gape?38:54));
    if(gape<.008&&request===0)gape=0;
    cough=mix(cough,clamp(opt.throat||0)*depth,damp(31));
    p=(p+dt*TAU*(1.29+2.98*drive**.77+.86*gape)*(1-.64*air))%(TAU*100);
    const qa=.070+.463*drive**.60+.168*gape;
    for(let i=0;i<17;i++){
      const z=PLAYER_START+PLAYER_STEP*i;
      const s=clamp((.183-z)/.733),tip=ease(.47,.98,s);
      const u=p-4.11*s-1.73*tip;
      const stroke=sin(u)+.16*sin(2*u-.43);
      const twirl=sin(p*.51-2.9*s);
      const yaw=qa*s*s*stroke*(1-.64*air)-.72*steer*s*s+.046*twirl*s*(1-tip);
      const y=(.029*twirl+.059*pitch-.012*gape)*s*s;
      const b=bones[i];
      if(!i){b.set(0,y,0,yaw);continue;}
      const last=bones[i-1],average=(last.w+yaw)*.5,d=Math.sqrt(max(0,PLAYER_STEP*PLAYER_STEP-(last.y-y)**2));
      b.set(last.x+d*sin(average),y,last.z+d*cos(average)-PLAYER_STEP,yaw);
    }
    const centre=bones[9],x=centre.x,y=centre.y,z=centre.z;
    for(const bone of bones){bone.x-=x;bone.y-=y;bone.z-=z;}
    const breath=.53+.47*sin(t*3.01+.20*sin(t*1.29));
    live.set(breath,drive,air,cough);
    const flutter=(sin(p*.71-.43)+.135*sin(p*1.39))*depth;
    fan.set(.018*flutter-.037*drive-.027*gape-.026*air,
      .023*cos(p*.71-.81)*depth-.017*pitch,
      .021*steer,.013+.028*drive+.022*gape);
    phase.value.set(p,gape+.0105*breath*depth,1,.55);time.value=t%450;
  }
  // Exactly the same hinge and flex equations as the vertex shader.
  // No CPU skinning during frames; only a close bite query uses them.
  mesh.userData.poseForBite=()=>{
    const src=parts.position.array,weights=parts.piraRig.array,rest=parts.aSandPosition.array;
    const out=posed??=new Float32Array(src.length),d=ground.value;
    for(let j=0;j<src.length;j+=3){
      const x=src[j],y=src[j+1],z=src[j+2],w=weights[j],s=weights[j+1],g=weights[j+2],wing=abs(s);
      const shoulder=mix(z,.161,wing*.78);
      const k=clamp((shoulder+.55)*16/1.022,0,15.99999),i=k|0,t=k-i,a=bones[i],b=bones[i+1];
      const theta=mix(a.w,b.w,t),c=cos(theta),v=sin(theta);
      const jaw=phase.value.y*.745*w,cj=cos(jaw),sj=sin(jaw);
      const open=ease(.337,.467,z)*(1-min(1.,1.31*w))*max(0,phase.value.y)**.81;
      const throat=bell((z-.189)*8.3)*ease(.053,.162,-y);
      const X=x*(1+g*(.026*live.x+.018*phase.value.y))+s*fan.x;
      const Y=-.080+cj*(y+.080)-sj*(z-.303)+.026*open+
        .013*live.w*throat+wing*fan.y+s*fan.z;
      const Z=.303+sj*(y+.080)+cj*(z-.303)+.018*open-wing*fan.w-shoulder;
      out[j]=mix(mix(a.x,b.x,t)+c*X+v*Z,rest[j]-.006*g*live.x*ease(.015,.075,rest[j]),d);
      out[j+1]=mix(mix(a.y,b.y,t)+Y,rest[j+1],d);
      out[j+2]=mix(mix(a.z,b.z,t)+shoulder+c*Z-v*X,rest[j+2],d);
    }
    return out;
  };
  update(0,0,0);
  return {root,update,showUntilMouth,dispose(){
    if(dead)return;dead=true;root.removeFromParent();root.clear();mat.dispose();release();posed=null;
  }};
}

function hash(text){
  let h=2166136261;
  for(let i=0;i<text.length;i++)h=imul(h^text.charCodeAt(i),16777619);
  return h>>>0;
}
function members(seed){
  let h=seed;
  const unit=()=>((h=(imul(h,1664525)+1013904223)>>>0)/4294967296);
  return Array.from({length:8},(_,i)=>{
    const rank=(i>>1)+1,lane=i%2===0?-1:1;
    return {
      x:lane*(.29+.27*rank)+.21*(unit()-.5),
      y:.61*(unit()-.5)+.17*sin(i*3.77),
      z:(1.2-rank)*.51+.27*(unit()-.5)+.22*lane,
      lag:unit()*TAU,freq:.87+.30*unit(),colour:unit(),
      age:unit(),size:LENGTH*(.83+.22*unit()),lane
    };
  });
}
function renderBatch(T,lib,scene,small,capacity){
  const asset=small?'school':'hero',geometry=(lib[asset]??=atlas(T,small)).clone(),{mat,time}=skin(T,lib,small);
  const values=new T.InstancedBufferAttribute(new Float32Array(capacity*4),4).setUsage(T.DynamicDrawUsage);
  geometry.setAttribute('piraPose',values);
  const mesh=new T.InstancedMesh(geometry,mat,capacity);
  mesh.name=small?'Пираньи · стая':'Пираньи · крупный план';
  mesh.count=0;mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
  mesh.frustumCulled=false;mesh.renderOrder=small?2:3;
  scene.add(mesh);
  return {mesh,values,time,capacity,dispose(){
    mesh.removeFromParent();mesh.dispose();geometry.dispose();mat.dispose();
  }};
}

// Server-driven packs. Stable offsets and jaw rhythms depend on the
// public room clock and pack seeds, not on the viewer or packet cadence.
// Only the server controls the centre, target choice and damage.
export function createPiranhaNight(T,scene,{maxSchools=24,close=6.0,visibility=68,maxHigh=12,minYAt,openWater}={}){
  maxSchools=clamp(maxSchools|0,1,40);maxHigh=clamp(maxHigh|0,1,32);
  const state=new Map(),visible=[],dummy=new T.Object3D(),root=new T.Group();
  root.name='Ночные стаи краснобрюхих пираний';scene.add(root);
  dummy.rotation.order='YXZ';
  let batches=null,promise=null,dead=false,drawHi=0,drawLo=0,activePacks=0,swarmPeak=0,localClock=0,confirmedStrikes=0;
  function ensure(){
    if(dead||batches)return batches;
    const {lib,release}=lease(T);
    batches={
      hi:renderBatch(T,lib,root,false,maxHigh),
      lo:renderBatch(T,lib,root,true,maxSchools*8),
      release
    };
    return batches;
  }
  // Call in idle time after lighting is set up. This compiles the model's
  // normal-mapped and school shaders against the live reef light rig.
  function prewarm(renderer,camera){
    if(dead||!renderer||!camera)return Promise.resolve(false);
    if(promise)return promise;
    promise=Promise.resolve().then(async()=>{
      if(dead)return false;ensure();
      let lighting=scene;
      while(lighting.parent&&!lighting.isScene)lighting=lighting.parent;
      if(renderer.compileAsync)await renderer.compileAsync(root,camera,lighting);
      else renderer.compile(root,camera,lighting);
      return !dead;
    }).catch(()=>false);
    return promise;
  }
  function setSchools(rows){
    if(dead)return;
    for(const p of state.values())p.seen=false;
    if(Array.isArray(rows)&&rows.length){
      let accepted=0;
      for(const r of rows){
        if(!r||(typeof r.id!=='string'&&typeof r.id!=='number')||!Number.isFinite(r.x)||!Number.isFinite(r.y)||!Number.isFinite(r.z))continue;
        if(++accepted>maxSchools)break;
        const id=String(r.id).slice(0,64),seed=Number.isFinite(r.seed)?r.seed>>>0:hash(id);
        const x=r.x,y=r.y,z=r.z,a=Number.isFinite(r.yaw)?r.yaw:0,pitch=Number.isFinite(r.pitch)?clamp(r.pitch,-1.4,1.4):0;
        const n=Number.isFinite(r.count)?clamp(r.count|0,5,8):6;
        let p=state.get(id);
        if(!p){
          if(state.size>=maxSchools*2){
            const gone=[...state].find(([,q])=>!q.seen);
            if(gone)state.delete(gone[0]);else break;
          }
          p={id,x,y,z,a,pitch,n,alpha:0,swarm:0,member:members(seed),seen:true};state.set(id,p);
        }
        p.u=x;p.v=y;p.w=z;p.yaw=a;p.aim=pitch;p.n=n;p.seen=true;
        p.opacity=Number.isFinite(r.alpha)?clamp(r.alpha):1;
        p.hunt=clamp(Number.isFinite(r.swarm)?r.swarm:Number.isFinite(r.attack)?r.attack:0);
        p.snap=clamp(Number.isFinite(r.snap)?r.snap:0);
        if(r.target&&Number.isFinite(r.target.x)&&Number.isFinite(r.target.y)&&Number.isFinite(r.target.z))p.target={x:r.target.x,y:r.target.y,z:r.target.z};
        else p.target=null;
      }
    }
  }
  function confirmStrike(id,point){
    const pack=state.get(id);
    if(!pack||!point||![point.x,point.y,point.z].every(Number.isFinite))return false;
    pack.strike={x:point.x,z:point.z,at:localClock};
    confirmedStrikes++;
    return true;
  }
  function update(dt,t,eye){
    if(dead)return;
    dt=clamp(Number.isFinite(dt)?dt:0,0,.2);
    t=Number.isFinite(t)?t:0;localClock+=dt;
    const cam=eye?.position||eye,hasEye=Number.isFinite(cam?.x)&&Number.isFinite(cam?.y)&&Number.isFinite(cam?.z);
    const track=1-exp(-dt*7.7),fade=1-exp(-dt*12.3),turn=1-exp(-dt*8.8);
    drawHi=drawLo=activePacks=swarmPeak=0;visible.length=0;
    for(const p of state.values()){
      p.alpha=mix(p.alpha,p.seen?p.opacity:0,fade);
      if(!p.seen&&p.alpha<.009){state.delete(p.id);continue;}
      if(p.alpha<.015)continue;
      activePacks++;
      p.swarm=mix(p.swarm,p.hunt,turn);
      p.x=mix(p.x,p.u,track);p.y=mix(p.y,p.v,track);p.z=mix(p.z,p.w,track);
      p.a+=atan2(sin(p.yaw-p.a),cos(p.yaw-p.a))*turn;
      p.pitch=mix(p.pitch,p.aim,turn);
      const d=hasEye?hypot(p.x-cam.x,p.y-cam.y,p.z-cam.z):Infinity;
      if(!hasEye||d<visibility+2.6){p.d=d;visible.push(p);}
      swarmPeak=max(swarmPeak,p.swarm);
    }
    if(!batches&&!visible.length)return;
    const {hi,lo}=ensure();
    if(hasEye)visible.sort((a,b)=>a.d-b.d);
    const shortTime=t%120,settle=t%450;let probesLeft=12;
    for(const p of visible){
      const a=p.a,sn=sin(a),cs=cos(a),vx=p.swarm;
      const hit=p.strike,hitAge=hit?localClock-hit.at:Infinity;
      if(hitAge>.56)p.strike=null;
      for(let i=0;i<p.n;i++){
        const q=p.member[i];
        // Staggered ranks shear on turns. Looking along the water column
        // reveals separate, slower dorsal and caudal rhythms.
        const slow=t*.91*q.freq+q.lag,needle=t*(.72+.13*q.freq)+q.lag*.34;
        const cyc=needle-floorFast(needle);
        const beat=hitAge-.042*i;
        const commit=i<4&&beat>=0&&beat<.28?ease(0,.054,beat)*(1-ease(.09,.27,beat)):0;
        const attack=max(ease(.42,.8,vx),commit*.83);
        const jolt=max((ease(.06,.20,cyc)-ease(.20,.43,cyc))*attack,commit);
        const snap=max(ease(.13,.205,cyc)-ease(.232,.34,cyc),0)*attack;
        const ahead=mix(1.04,.82,attack)*q.z+.14*sin(slow*1.3)+.24*jolt;
        const side=q.x*(1-.22*attack)+.14*sin(slow)+q.lane*.085*jolt;
        let x=p.x+cs*side+sn*ahead,z=p.z-sn*side+cs*ahead;
        let y=p.y+q.y+.104*sin(slow*1.63+.34)+.091*jolt*cos(q.lag);
        // Local visual obstacle safety. Server owns each pack's route;
        // probe only the members close enough to see a fin touch stone.
        // Limit and stagger probes instead of burning a floor search per
        // instance each rendered frame.
        if((minYAt||openWater)&&(!hasEye||p.d<15)&&probesLeft>0&&localClock>(q.probe??0)){
          q.probe=localClock+.145+.097*q.age;
          let floorLift=0,blocked=false;
          if(minYAt){
            probesLeft--;
            const floor=minYAt(x,z);
            if(Number.isFinite(floor))floorLift=max(0,floor+.149-y);
          }
          if(openWater&&probesLeft>0){
            const at=yy=>{probesLeft--;return openWater(x,yy,z,.045,.082)!==false;};
            if(!at(min(-.1,y+floorLift))){
              if(probesLeft>0&&at(min(-.1,y+floorLift+.30)))floorLift+=.30;
              else if(probesLeft>0&&at(min(-.1,y+floorLift+.58)))floorLift+=.58;
              else blocked=true;
            }
          }
          q.hop=floorLift;q.occluded=blocked?0:1;
        }
        q.lift=mix(q.lift||0,q.hop||0,track);
        q.clear=mix(q.clear??1,q.occluded??1,fade);
        y=min(-.10,y+q.lift);
        const d=hasEye?hypot(x-cam.x,y-cam.y,z-cam.z):Infinity;
        let alpha=p.alpha*q.clear*(hasEye?1-ease(visibility-7,visibility,d):1);
        if(alpha<.021)continue;
        const detailed=d<close&&drawHi<maxHigh;
        const group=detailed?hi:lo,c=detailed?drawHi:drawLo;
        if(c>=group.capacity)continue;
        if(d<.24)alpha*=ease(.08,.24,d);
        const yaw=a+.19*sin(slow+.3)*(.47+.53*vx);
        const mark=commit>.05?hit:p.target;
        const aim=mark&&attack>.35?atan2(mark.x-x,mark.z-z):yaw;
        const follow=atan2(sin(aim-yaw),cos(aim-yaw))*attack*(.18+.35*jolt);
        dummy.position.set(x,y,z);dummy.rotation.set(p.pitch*(-1)+.087*cos(1.39*slow)-.109*jolt,yaw+follow,.104*sin(slow)+q.lane*.09*attack);
        dummy.scale.setScalar(q.size);dummy.updateMatrix();
        group.mesh.setMatrixAt(c,dummy.matrix);
        const phase=t*TAU*q.freq*(1.43+2.76*q.age)+q.lag+q.freq*2.8*attack*sin(shortTime*.91+q.lag);
        group.values.setXYZW(c,phase%TAU,max(snap,.68*p.snap*attack,commit),alpha,q.colour);
        if(detailed)drawHi++;else drawLo++;
      }
    }
    for(const [group,n] of [[hi,drawHi],[lo,drawLo]]){
      group.mesh.count=n;group.time.value=settle;
      if(n){group.mesh.instanceMatrix.needsUpdate=true;group.values.needsUpdate=true;}
    }
  }
  return {
    root,setSchools,update,prewarm,confirmStrike,
    inspect:()=>({schools:activePacks,near:drawHi,far:drawLo,peck:swarmPeak,strikes:confirmedStrikes,prepared:!!batches}),
    dispose(){
      if(dead)return;dead=true;state.clear();visible.length=0;
      if(batches){batches.hi.dispose();batches.lo.dispose();batches.release();batches=null;}
      root.removeFromParent();root.clear();
    }
  };
}
const floorFast=Math.floor;
