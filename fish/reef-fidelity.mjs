// An optical/anatomical detail pass over the production swim rigs. All
// coordinates are in the fish's rest frame: spots, pores and laminae
// move with the skin, never with the camera, water or illumination.
// Use the existing single mesh (or skin + fins), no new draw calls.
const {abs,exp,sin,cos,hypot,min,max}=Math;
const sat=(x,a=0,b=1)=>min(b,max(a,x));
function ease(a,b,x){const t=sat((x-a)/(b-a));return t*t*(3-2*t);}
const bell=x=>exp(-x*x);
const kernel=(a,b,c)=>a*bell(b)*bell(c);

const geometryDone=new WeakSet();
const isPart=(x,p)=>abs(x-p)<.33;

// Skin and all overlays share the same small smooth morph. Keep the
// longitudinal extent: authoritative collision, XP and gameplay sizes
// remain unchanged. Neither a new skeleton nor a new hitbox is needed.
function refineGeometry(g,id){
  if(geometryDone.has(g))return;
  const a=g.attributes, pos=a.position,tag=a.aFishRig??a.apexRig??a.whaleRig??a.sailInk;
  if(!pos||!tag)return;
  const part=i=>id<8?tag.getZ(i):tag.getX(i);
  for(let i=0;i<pos.count;i++){
    const k=part(i),X=pos.getX(i),Y=pos.getY(i),Z=pos.getZ(i);
    const s=X<0?-1:1,p=abs(X);
    let x=X,y=Y,z=Z;
    if(id===0){
      // The operculum is fuller than the short rounded face, and flows
      // into the concavity at the pectoral root.
      x*=1+kernel(.055,(Z-.40)*4.5,(Y+.018)*5.6)-kernel(.039,(Z-.73)*7.4,(Y-.087)*8.9);
    }else if(id===1){
      // Thin blue tang. Only the forehead and peduncle keep their mass.
      x*=1-kernel(.072,(Z-.18)*1.87,(Y+.03)*3.39)+kernel(.067,(Z-.663)*7.43,(Y-.108)*10.3);
      if(isPart(k,4)&&Z<-.77&&abs(X)<.055){
        const trailing=ease(-.78,-1.14,Z),fork=1-ease(.0,.18,abs(Y));
        z-=.080*fork*trailing;
        y*=1-.034*trailing;
      }
    }else if(id===2){
      // Firm gill basket, sharper clean border on its cranial crest.
      x*=1+kernel(.049,(Z-.383)*3.32,(Y-.145)*6.45)-kernel(.064,(Z-.75)*6.9,(Y+.077)*9.1);
    }else if(id===3){
      // The compressed idol has a narrow raised snout, not a thick mask.
      x*=1-kernel(.103,(Z-.04)*2.47,(Y+.02)*3.14)-kernel(.061,(Z-.812)*8.94,(Y+.106)*16.3);
    }else if(id===4){
      const crest=kernel(.031,(Z-1.39)*4.28,(Y-.057)*9.5),sidewall=kernel(.035,(Z-.884)*4.6,(Y+.028)*7.3);
      y-=Y*kernel(.075,(Z-1.52)*5.7,(p-.044)*6.1);
      x*=1+crest+sidewall;
    }else if(id===5){
      // Flatten the metallic edge into a soft leathery ribbon; raise
      // two gently converging muscular roots instead of a hard wheel arch.
      const rim=ease(.52,.97,p),root=kernel(.0074,(p-.38)*6.3,(Z-.09)*3.1);
      y=(y+.008)*(.97-.16*rim)-.008+root;
      y+=.007*rim*sin(5.19*Z+.42)*ease(.400,.88,p);
    }else if(id===6){
      // A massive muscular cheek behind a short fused dentary beak.
      x*=1+kernel(.089,(Z-.81)*3.34,(Y+.094)*5.9)-kernel(.094,(Z-.61)*5.17,(Y-.151)*10.6);
    }else if(id===7){
      // Convex rhomboid scutes on reasonably flat faces, peripherally
      // bevelled, with a flexible peduncle beyond the rigid carapace.
      const hard=ease(-.326,-.155,Z)*ease(.662,.426,Z);
      const blends=hard*bell((p-.220)*14.7);
      x+=s*(.013-.035*(Y+.052))*blends;
      y+=(Y+.05)*.028*hard;
    }else if(id===8){
      // Subtle two-sided keel shape and a narrower pointed crown.
      x*=1-kernel(.081,(Z-2.10)*3.35,(Y-.041)*6.91);
    }else if(id===9){
      // Low broad skull: a very gentle widening of the suspensorial
      // cartilage behind the terminal mouth, with no growth to length.
      x*=1+kernel(.027,(Z-2.34)*1.73,(Y-.031)*3.68);
    }else if(id===10){
      // The billfish head is strong in section at the eye, less at the
      // bony rostrum. Sculpt the hollow ahead of the basal gill basket.
      x*=1-kernel(.066,(Z-.817)*6.01,(Y-.002)*11.);
      if(isPart(k,2))x+=.00315*sin(18.1*Z)*ease(.18,.78,max(0,Y))*bell((Z+.26)*1.63);
    }
    // A small change to bony/cartilage geometry must never shift the
    // nose or tail used for metre conversion and existing wound tests.
    pos.setXYZ(i,x,y,z);
  }
  // Continuous surfaces are closed; the one material split is at fin
  // roots already embedded in the opaque skin. No extra geometry added.
  pos.needsUpdate=true;
  g.computeVertexNormals();g.computeBoundingBox();
  geometryDone.add(g);
}

const details=new WeakMap();
function grainFor(T){
  let grain=details.get(T);
  if(!grain){
    // A small shared repeat/mip tile. Independent channels are used as
    // controls for flow, pigment, roughness and local reflection, not
    // simply added as grain over everything.
    const h=128,bytes=new Uint8Array(h*h*4);let seed=195918;
    for(let i=0;i<bytes.length;i++){
      seed=(Math.imul(1664525,seed)+1013904223)|0;
      bytes[i]=seed>>>24;
    }
    grain=new T.DataTexture(bytes,h,h,T.RGBAFormat);
    grain.wrapS=grain.wrapT=T.RepeatWrapping;grain.magFilter=T.LinearFilter;
    grain.minFilter=T.LinearMipmapLinearFilter;grain.generateMipmaps=true;grain.needsUpdate=true;
    grain.name='Reef · shared microscopic pigment & tissue';details.set(T,grain);
  }
  return grain;
}

const header=`
varying vec3 vRFRest;
uniform vec2 uRFVariant; // authoring species and metres per author unit
uniform sampler2D uRFGranule;
`;
const lib=`
float rfBell(float x){return exp(-x*x);}
float rfBar(float x,float width,float blur){return 1.-smoothstep(.12*width,width+blur,abs(x));}
vec2 rfHash(vec2 p){
  vec3 h=fract(p.xyx*vec3(.1031,.1030,.0973));h+=dot(h,h.yzx+33.33);
  return fract((h.xx+h.yz)*h.zy);
}
float rfFurrow(vec2 uv,float size){
  vec2 w=fwidth(uv);float aa=.34*max(w.x,w.y);
  vec2 seed=rfHash(floor(uv));vec2 pt=fract(uv)-.5-.42*(seed-.5);
  pt.x+=.20*pt.y;
  float cavity=rfBar(length(pt*vec2(1.+.27*seed.x,.95)),size*(.64+.74*seed.y),aa);
  return cavity*(1.-smoothstep(.09,.29,aa));
}
`;
const look=`
  float rfId=uRFVariant.x;
  vec3 rfPos=vRFRest;
  float rfBody=0.,rfMembrane=0.,rfFoil=0.,rfEye=0.;
  vec2 rfUV=vec2(1.,0.);
  #if RF_MESH == 0
    rfBody=fishBody;
    rfEye=fishEye;
    rfMembrane=fishWing;
    rfFoil=fishFoil;
    if (fishFlash>.5) discard;
    rfUV=vMapUv;
  #elif RF_MESH == 1
    rfBody=body;rfEye=eye;rfFoil=fin;
    if(abs(part-3.)<.25)discard;
    rfUV=projected;
  #elif RF_MESH == 2
    rfBody=whaleBody;rfFoil=whaleFin;rfEye=whaleEye;rfUV=skinUV;
    if(abs(whaleKind-4.)<.25)discard;
  #else
    rfBody=1.-step(.36,abs(sfKind-1.));
    rfMembrane=1.-step(.36,abs(sfKind-2.));
    rfFoil=1.-step(.36,abs(sfKind-3.));
    rfEye=1.-step(.36,abs(sfKind-4.));
    rfUV=sfUV;
    if(abs(sfKind-5.)<.25)discard;
  #endif
  float rfWet=0.,rfFins=0.,rfSliver=0.,rfHeight=0.;
  vec3 rfOil=vec3(.016,.025,.026),rfTransmission=vec3(0.);
  #if RF_LITE == 0
  if(rfBody>.5){
    vec2 lay=vec2(rfPos.z+.135*abs(rfPos.x),rfPos.y+.063*rfPos.x);
    vec4 broad=texture2D(uRFGranule,lay*vec2(.028,.049));
    vec4 midcut=texture2D(uRFGranule,lay*vec2(.168,.235)+.0047*broad.rg);
    vec4 speck=texture2D(uRFGranule,lay*vec2(1.18,1.49)+.0028*midcut.bg);
    float flank=smoothstep(.019,.18,abs(rfPos.x));
    float wave=sin(10.7*lay.x+7.9*lay.y+2.3*broad.b);
    float rfPatch=clamp(.46*broad.r+.35*midcut.g+.19*speck.b,0.,1.);
    float micro=.47*(speck.g-.5)+.42*(midcut.a-.5)+.11*wave;
    float belly=1.-smoothstep(-.18,.06,rfPos.y);
    float thread=1.-smoothstep(.048,.182,abs(wave-.81));
    float value=dot(diffuseColor.rgb,vec3(.2126,.7152,.0722));
    #if RF_MESH == 0
      // Teleost layouts: different pigment cells, jaw creases and
      // sensory canal scales. The black/white bands remain anatomically
      // anchored to the new quiet pigments from the atlas.
      if(rfId<.5){
        float snout=smoothstep(.578,.83,rfPos.z),eyeBand=1.-smoothstep(.08,.25,abs(rfPos.y+.032));
        float lip=snout*rfBell((rfPos.y+.027)*33.);
        float gillAt=.344-.046*cos(rfPos.y*7.7)+.139*rfPos.y*rfPos.y;
        float sulcus=rfBar(rfPos.z-gillAt,.018,.007)*eyeBand;
        float whiteMark=smoothstep(.24,.63,value);
        diffuseColor.rgb*=1.+.29*micro-.34*sulcus-.17*lip;
        diffuseColor.rgb+=vec3(.069,.030,.011)*snout*(.21+.64*rfPatch)*(1.-whiteMark);
        diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.92,.95,1.04),whiteMark*.72);
        rfHeight=.27*micro-.39*sulcus-.25*lip;
        rfWet=.53+.16*thread+.18*whiteMark-.19*snout;rfOil=vec3(.031,.041,.033);
      }else if(rfId<1.5){
        float cheek=smoothstep(.53,.71,rfPos.z);
        float groove=rfPos.y-.095-.048*sin(3.46*rfPos.z);
        float organ=rfBar(groove,.020,.015)*smoothstep(-.62,-.37,rfPos.z)*(1.-cheek);
        float indigo=1.-smoothstep(.031,.12,value);
        diffuseColor.rgb*=1.+.22*micro-.29*organ;
        diffuseColor.rgb+=vec3(.013,.041,.059)*flank*(.37+.63*thread)*(1.-indigo);
        diffuseColor.rgb+=vec3(.012,.018,.027)*cheek*(.35+.61*rfPatch);
        rfHeight=.37*micro-.39*organ;
        rfWet=.62+.19*indigo-.19*cheek;rfOil=vec3(.027,.086,.138)*(.48+.52*flank);
      }else if(rfId<2.5){
        float grain=rfFurrow(lay*vec2(42.,78.)+.08*midcut.rg,.104);
        float chin=smoothstep(.52,.84,rfPos.z)*(1.-smoothstep(-.039,.10,rfPos.y));
        diffuseColor.rgb*=1.+.17*micro-.36*grain-.26*chin;
        diffuseColor.rgb+=vec3(.069,.037,.015)*chin*(.63+.24*rfPatch);
        rfHeight=.37*micro-.21*grain;
        rfWet=.38+.23*belly+.14*thread;rfOil=vec3(.055,.045,.034);
      }else if(rfId<3.5){
        float forehead=smoothstep(.341,.573,rfPos.z);
        float slit=rfBar((rfPos.z-.419)+.093*sin(10.7*rfPos.y),.026,.007)*rfBell((rfPos.y+.017)*4.7);
        float frost=smoothstep(.125,.58,value);
        diffuseColor.rgb*=1.+.22*micro-.20*slit;
        diffuseColor.rgb+=vec3(.028,.047,.043)*flank*(.22+.49*frost)*thread;
        rfHeight=.19*micro-.34*slit;
        rfWet=.5+.19*frost-.21*forehead;rfOil=vec3(.032,.052,.068);
      }else if(rfId<4.5){
        // Short flow-aligned denticles and the pore rows around the
        // underside of the rostrum. No engraved scales on a shark.
        float nose=smoothstep(1.22,1.66,rfPos.z);
        float pit=rfFurrow(lay*vec2(78.,116.)+.125*midcut.gb,.116)*nose;
        float silky=1.-smoothstep(.06,.26,abs(rfPos.y-.014));
        float saddle=rfBell((rfPos.z-.214)*2.4)*flank;
        diffuseColor.rgb*=1.+.16*micro-.57*pit-.075*saddle;
        diffuseColor.rgb+=vec3(.023,.025,.016)*silky*rfPatch;
        rfHeight=.17*micro-.91*pit;
        rfWet=.45+.22*silky-.22*pit+.15*saddle;rfOil=vec3(.019,.037,.045);
      }else if(rfId<5.5){
        // Flat chromatophores and radial collagen, not luminous rings.
        float blue=smoothstep(.024,.125,diffuseColor.b-diffuseColor.r);
        float turn=abs(rfPos.x);
        float skinRim=smoothstep(.39,.96,turn);
        float braid=(sin(49.*rfPos.z-33.1*turn*turn+.56*wave)+sin(67.*rfPos.z-54.*turn)*.35);
        float g=skinResolve(fwidth(rfPos.xz*vec2(8.,13.)));
        float ray=braid*skinRim*g;
        float dust=rfFurrow(vec2(rfPos.x,rfPos.z)*63.,.121)*(1.-blue);
        diffuseColor.rgb*=1.+.27*micro-.34*dust+.059*ray;
        rfHeight=.17*micro-.29*dust+.08*ray;
        rfWet=.33+.17*blue+.18*rfPatch-.18*skinRim;rfOil=mix(vec3(.031,.038,.028),vec3(.022,.073,.113),blue);
      }else if(rfId<6.5){
        float face=smoothstep(.438,.70,rfPos.z);
        float organ=rfBar(rfPos.y-.039-.044*cos(5.8*rfPos.z),.017,.007)*smoothstep(-.67,-.49,rfPos.z)*(1.-face);
        float pore=rfFurrow(lay*vec2(61.,89.),.10)*face;
        float pink=smoothstep(-.01,.14,diffuseColor.r-diffuseColor.b);
        diffuseColor.rgb*=1.+.21*micro-.24*organ-.30*pore;
        diffuseColor.rgb+=vec3(.022,.029,.038)*thread*flank*(1.-pink);
        rfHeight=.19*micro-.20*organ-.39*pore;
        rfWet=.44+.17*flank-.18*pore;rfOil=mix(vec3(.024,.045,.043),vec3(.039,.029,.047),pink);
      }else{
        // The boxfish's scute armour has a warm enamel on a pebbled
        // surface. Ocelli are pigmented, not holes in the plates.
        float join=1.-smoothstep(.41,.58,fishTex.a);
        float eyeMask=smoothstep(.393,.61,rfPos.z);
        float plume=rfFurrow(lay*vec2(66.,56.)+.2*broad.rg,.111)*(1.-eyeMask);
        diffuseColor.rgb*=1.+.31*micro-.14*join-.21*plume;
        diffuseColor.rgb+=vec3(.023,.016,.006)*rfPatch*smoothstep(.08,.39,value);
        rfHeight=.17*micro-.23*join-.29*plume;
        rfWet=.28+.37*rfPatch+.20*eyeMask;rfOil=vec3(.064,.052,.024);
      }
    #elif RF_MESH == 1
      // Mako: smooth metallic blue with a narrow light band and tiny
      // pores on the pointed white snout. Don't paint mottling on teeth.
      float nose=smoothstep(1.52,2.38,rfPos.z);
      float nasal=rfFurrow(lay*vec2(41.,112.)+.092*broad.rg,.105)*nose;
      float midline=rfBar(apexPart.z-.014-.065*sin(rfPos.z*1.45),.048,.014);
      diffuseColor.rgb*=1.+.156*micro-.45*nasal-.083*midline*(1.-nose);
      rfHeight=.24*micro-.59*nasal;
      rfWet=.54+.09*thread+.21*midline-.18*nasal;rfOil=vec3(.022,.061,.101);
    #elif RF_MESH == 2
      // Whisper-fine pitting on the broad skull and muted raised ridges
      // down the shoulders. No relief applied to the white spots.
      float head=smoothstep(2.35,3.16,rfPos.z);
      float pore=rfFurrow(lay*vec2(34.,52.)+.14*broad.rg,.107)*head;
      float trough=rfBar(abs(vWhaleInk.y)-.45+.034*sin(vWhaleInk.x*1.78),.063,.033);
      diffuseColor.rgb*=1.+.19*micro-.41*pore-.13*trough;
      rfHeight=.32*micro-.47*pore-.20*trough;
      rfWet=.45+.21*rfPatch-.26*pore;rfOil=vec3(.025,.037,.052);
    #else
      // Sailfish countershading follows the fusiform body. Little
      // mineral flashes fade towards the bill and thin tail stalk.
      float bare=smoothstep(.48,1.11,rfPos.z);
      float inlet=rfFurrow(lay*vec2(44.,93.),.083)*(1.-bare);
      diffuseColor.rgb*=1.+.14*micro-.28*inlet;
      rfHeight=.16*micro-.32*inlet;
      rfWet=.52+.18*thread-.26*bare;rfOil=vec3(.021,.051,.093);
    #endif
  }
  if(rfMembrane>.5){
    // Each sheet already stores UVs in its own fan coordinates.
    // Cartilaginous joints have two offset filaments, fading into
    // the translucent inter-ray tissue under bright back lighting.
    float ray=rfUV.x,span=rfUV.y;
    vec4 c=texture2D(uRFGranule,vec2(ray*.0031,span*.073));
    float curve=ray+.17*sin(span*3.21+.18*ray)+.07*span*span;
    float aa=.42*fwidth(curve);
    float ribs=rfBar(fract(curve+.5)-.5,.092,aa)*(1.-smoothstep(.14,.41,aa));
    float tissues=sin(6.283185*(curve+.33*smoothstep(.34,.66,span)));
    float bifurcation=.5+.5*cos(6.283185*curve*2.+2.2*span);
    float bodyWeight=smoothstep(.07,.54,span);
    float pigment=sin(ray*.848)*sin(19.4*span+.31*ray+.37*c.r);
    float nonRay=bodyWeight*(1.-.84*ribs);
    float notch=1.-smoothstep(.025,.18+fwidth(tissues),abs(tissues+.34));
    float pigmentDye=.13,opacity=.33;
    #if RF_MESH == 0
      rfTransmission=vec3(.062,.039,.021);
      if(rfId<.5){rfTransmission=vec3(.10,.040,.009);pigmentDye=.164;opacity=.39;}
      else if(rfId<1.5){rfTransmission=vec3(.048,.082,.094);pigmentDye=.13;opacity=.30;}
      else if(rfId<2.5){rfTransmission=vec3(.099,.064,.038);pigmentDye=.28;opacity=.47;}
      else if(rfId<3.5){rfTransmission=vec3(.084,.084,.052);pigmentDye=.22;opacity=.35;}
      else if(rfId<5.5){rfTransmission=vec3(.059,.056,.025);pigmentDye=.17;}
      else if(rfId<6.5){rfTransmission=vec3(.037,.085,.103);pigmentDye=.16;opacity=.38;}
      else{rfTransmission=vec3(.100,.075,.034);pigmentDye=.12;opacity=.48;}
    #else
      rfTransmission=vec3(.018,.067,.109);
      pigmentDye=.16;opacity=.47;
    #endif
    float sliver=smoothstep(.89,.98,span)*(.53+.47*c.r);
    diffuseColor.rgb*=1.+.055*ribs-.12*nonRay+(pigmentDye*pigment+.12*bifurcation+.087*notch)*bodyWeight;
    rfFins=nonRay*(.74+.18*sliver);rfSliver=sliver;
    rfWet=.46+.16*ribs+.10*sliver;rfHeight=.084*ribs+.089*bifurcation-.12*notch*nonRay;
    diffuseColor.a*=1.-opacity*rfFins;
  }
  if(rfFoil>.5){
    float xb=abs(rfPos.x),yb=rfPos.y;
    vec2 uv=vec2(rfPos.z,rfPos.y+rfPos.x*.16);
    float ripple=sin(107.*uv.x+33.*uv.y+2.*sin(19.*uv.y));
    float aa=.04*fwidth(uv.x*107.);
    float b=.045*ripple*(1.-smoothstep(.08,.6,aa));
    float edge=abs(.031+.062*xb-yb)*2.8;
    rfHeight=.14*b;
    rfWet=.29+.23*edge;
    rfOil=vec3(.031,.046,.062);
    diffuseColor.rgb*=1.+b;
  }
  #endif
  // Soft reflection on a convex cornea. Separate real wet skin from
  // hard dry fins, with stronger surface scatter only at grazing view.
  roughnessFactor=mix(roughnessFactor,clamp(roughnessFactor-.117*rfWet,.16,.72),max(rfBody,max(rfMembrane,rfFoil)));
  roughnessFactor=mix(roughnessFactor,.237,rfEye);
`;
const relief=`
#if RF_LITE == 0
  float rfStrength=uRFVariant.y*.00057;
  vec3 rfDx=dFdx(-vViewPosition),rfDy=dFdy(-vViewPosition);
  vec3 rfT=cross(rfDy,normal),rfB=cross(normal,rfDx);
  float rfDet=dot(rfDx,rfT);
  vec3 rfNormal=(rfT*dFdx(rfHeight)+rfB*dFdy(rfHeight))*(rfStrength*sign(rfDet)/max(.000000001,abs(rfDet)));
  normal=normalize(normal-rfNormal*min(1.,.093/max(.000001,length(rfNormal))));
#endif
`;
const scatter=`
#if RF_LITE == 0
  float rfIncidence=clamp(dot(normal,normalize(vViewPosition)),0.,1.);
  float rfGrazing=pow(1.-rfIncidence,4.);
  vec3 rfIndirect=diffuseColor.rgb*(.17*rfGrazing*rfWet);
  // Add only small, soft contributions. Sail and fin edges transmit
  // warm light; scales and pores get an achromatic wet sheen.
  outgoingLight+=rfOil*(rfGrazing*rfWet*.52)+rfIndirect;
  outgoingLight+=rfTransmission*rfFins*(.57+.37*rfGrazing)+.043*rfSliver*rfTransmission;
#endif
`;

export function refineFish(T,actor,id,small){
  if(id>=11)return actor;
  // The game's ambient bait shoals use their independent instancing
  // shader. Don't attach costly hero effects to those; common remote fish
  // retain the modest atlas improvements instead.
  const list=[];
  actor.root.traverse(m=>{if(m.isMesh)list.push(m)});
  for(const mesh of list){
    const mat=mesh.material;
    if(!mat?.isMeshStandardMaterial||!mat.onBeforeCompile)continue;
    refineGeometry(mesh.geometry,id);
    if(small)continue;
    const oldCompile=mat.onBeforeCompile,oldKey=mat.customProgramCacheKey();
    const family=id<8?0:id-7;
    const attrs=mesh.geometry.attributes;
    // Sail fins have real mesh alpha, just like the eel. Webs only are
    // translucent; the body writes depth and remains opaque.
    if(id===10){
      mat.transparent=true;mat.forceSinglePass=true;
      mesh.renderOrder=Math.max(1,mesh.renderOrder);
    }
    const ratio=new T.Vector2(id,(mesh.scale.x+mesh.scale.y+mesh.scale.z)/3);
    mat.customProgramCacheKey=()=>oldKey+'-fish-fidelity33';
    mat.onBeforeCompile=function(shader,renderer){
      oldCompile.call(this,shader,renderer);
      shader.uniforms.uRFVariant={value:ratio};
      shader.uniforms.uRFGranule={value:grainFor(T)};
      shader.vertexShader='varying vec3 vRFRest;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvRFRest=position;');
      let f=shader.fragmentShader;
      // Reduce the earlier exaggerated scale engravings and fake painted
      // catchlights. Every species still has its own layered optical
      // shader, so existing muzzle masks, wounds and fog remain intact.
      if(family===0){
        f=f.replace('.16*lamina.y+.24*lamina.z-.049*lamina.x','.070*lamina.y+.130*lamina.z-.025*lamina.x')
           .replace('.00150*uRigScale','.00092*uRigScale')
           .replace('.36/max(.00001,length(scatterN))','.145/max(.00001,length(scatterN))')
           .replace('fishFlash*vec3(1.36,1.56,1.69)','fishFlash*vec3(.39,.46,.48)')
           .replace('(.92*exp(','(.47*exp(').replace('.72*highlight+.28*reflected','.38*highlight+.155*reflected');
      }else if(family===1){
        f=f.replace('vec3(.010,.047,.120),vec3(.183,.355,.441)','vec3(.012,.027,.074),vec3(.125,.243,.316)')
          .replace('float tide=side+.255+sideNoise','float tide=side+.255+sideNoise*.37')
          .replace('float light=1.-smoothstep(-.036,.036,tide)','float light=1.-smoothstep(-.078,.084,tide)')
          .replace('float current=sin(31.*apexLocal.z+11.*side+4.*mottling.g)*sin(24.*side-7.*apexLocal.z+3.*hide.b);',
                   'float current=sin(19.4*apexLocal.z+9.*side+2.3*mottling.g)*sin(11.*side-4.6*apexLocal.z+1.8*hide.b);')
          .replace('.132*hide.r+.076*current','.121*hide.r+.036*current')
          .replace('.82+.23*mottling.g','.89+.167*mottling.g')
          .replace('vec3(.766,.806,.757)','vec3(.713,.729,.695)')
          .replace('vec3(.025,.039,.044)*glint','vec3(.015,.022,.031)*glint')
          .replace('vec3(.009,.024,.035)','vec3(.008,.011,.018)')
          .replace('vec3(.016,.031,.039)*sharkHide.y','vec3(.006,.013,.018)*sharkHide.y')
          .replace('vec3(.49,.90,1.48)','vec3(.61,.856,1.11)')
          .replace('vec3(.045,.094,.127)+.045*diffuseColor.rgb','vec3(.024,.057,.091)+.048*diffuseColor.rgb')
          .replace('(.00091*sign(det)','(.00061*sign(det)');
      }else if(family===2){
        f=f.replace('.033*sin(5.*v+1.86*s)+.053*abs(v)+.028*sin(4.12*s)+.017*sin(8.3*s)',
                    '.036*sin(5.*v+1.86*s)+.073*abs(v)+.042*sin(4.12*s)+.027*sin(8.3*s)')
          .replace('(.49-.126*lattice)','(.61-.148*lattice)')
          .replace('(.111+.106*variation.b)','(.080+.108*variation.b)')
          .replace('.24*(variation.g-.5)*delta.y','.39*(variation.g-.5)*delta.y')
          .replace('length(delta)+.046*(fleck.g-.5)+.018*(tooth.b-.5)',
                    'length(delta)+.032*(fleck.g-.5)+.011*(tooth.b-.5)')
          .replace('float weight=max(stripes,dots*(.65+.35*variation.a))*vWhaleInk.w;',
                    'float weight=max(stripes,dots*(.55+.41*variation.a))*vWhaleInk.w;\n    weight*=1.-.24*smoothstep(.46,.91,abs(vWhaleInk.z-.34));')
          .replace('vec3(.015,.047,.082),vec3(.110,.172,.195)','vec3(.019,.034,.053),vec3(.098,.127,.140)')
          .replace('.157*shadeCloud+.189*(fleck.g-.5)','.092*shadeCloud+.127*(fleck.g-.5)')
          .replace('vec3(.624,.686,.638),vec3(.795,.806,.708)','vec3(.498,.531,.463),vec3(.701,.715,.627)')
          .replace('vec3(.62,.68,.63)','vec3(.582,.627,.601)')
          .replace('+.058*weight','+.027*weight')
          .replace('=.058*weight','=.027*weight')
          .replace('(.00130*sign(detW)','(.00079*sign(detW)')
          .replace('vec3(.21,.39,.43)','vec3(.10,.17,.21)');
      }else{
        f=f.replace('vec3(.010,.119,.249)','vec3(.020,.080,.161)')
          .replace('vec3(.14,.355,.45)','vec3(.172,.267,.329)')
          .replace('vec3(.615,.724,.714)','vec3(.59,.654,.642)')
          .replace('vec3(.103,.751,.99),pigment*(.47+.41*flecks+.12*sfCloud.r)',
                   'vec3(.133,.484,.615),pigment*(.31+.51*flecks+.15*sfCloud.r)')
          .replace('vec3(.009,.132,.388)','vec3(.022,.095,.230)')
          .replace('vec3(.001,.028,.082)','vec3(.012,.035,.066)')
          .replace('vec3(.021,.31,.56)','vec3(.017,.177,.299)')
          .replace('vec3(.013,.31,.392),vec3(.058,.108,.413)','vec3(.036,.176,.254),vec3(.061,.117,.271)')
          .replace('outgoingLight+=vec3(.21,.31,.37)','outgoingLight+=vec3(.098,.185,.227)');
      }
      shader.fragmentShader=['#define RF_MESH '+family,'#define RF_LITE 0',header,lib,
        f.replace('#include <metalnessmap_fragment>','#include <metalnessmap_fragment>\n'+look)
         // Match the original normals, then apply the small second
         // gradient; the old relief string is part of the same method.
         .replace('#include <clearcoat_normal_fragment_begin>',relief+'\n#include <clearcoat_normal_fragment_begin>')
         .replace('#include <opaque_fragment>',scatter+'\n#include <opaque_fragment>')
      ].join('\n');
    };
  }
  return actor;
}
