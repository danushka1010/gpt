// Bite contact and healing are per individual, never per shared fish geometry.
// The marked coordinates are in the skin's rest frame. This keeps the tooth
// marks on the *same scales* as the tail, spine, gills and fins move in GLSL.
const MAX=4;
const clamp=(x,a,b)=>Math.max(a,Math.min(x,b));
const header=`
varying vec3 vJawRest;
uniform vec4 uJawCentres[${MAX}];
uniform vec4 uJawNormals[${MAX}];
uniform int uJawCount;
uniform float uJawHull;
uniform vec4 uScuffPoint;
uniform vec4 uScuffNormal;
vec3 jawFrame(vec3 q,vec3 n){
  vec3 u=normalize(cross(abs(n.y)>.89?vec3(1.,0.,0.):vec3(0.,1.,0.),n));
  vec3 v=cross(n,u);
  return vec3(dot(q,u),dot(q,v),dot(q,n));
}
float jawCavity(vec2 xy){
  // Broad jaw-shaped cut, with scallops left by individual teeth.
  xy.y+=.07*xy.x;
  float teeth=.044*cos(24.*xy.x+.4*sign(xy.y))+.020*sin(13.*xy.y-8.*xy.x);
  return length(xy*vec2(.89,1.23))+teeth;
}
`;
const dent=`
vJawRest=position;
for(int j=0;j<${MAX};j++){
  if(j>=uJawCount)break;
  vec3 q=(position-uJawCentres[j].xyz)/uJawCentres[j].w;
  float footprint=dot(q,q);
  if(uJawHull>.5&&footprint<1.96){
    vec3 n=uJawNormals[j].xyz, shell=jawFrame(q,n);
    float shape=jawCavity(shell.xy);
    float side=1.-smoothstep(.27,.71,abs(shell.z));
    float bowl=(1.-smoothstep(.40,.94,shape))*(.62+.38*(1.-smoothstep(.04,.57,shape)));
    float carved=min(.285,uJawCentres[j].w*.62)*bowl*side*uJawNormals[j].w;
    // Move the skin into the body before the tail and jaw rig is applied.
    // The closed interior stays attached and reads in silhouette.
    transformed-=n*carved;
  }else if(footprint<1.){
    float bevel=1.-smoothstep(.11,.88,footprint);
    transformed-=uJawNormals[j].xyz*bevel*uJawNormals[j].w*uJawCentres[j].w*.095;
  }
}
`;
const paint=`
if(uScuffNormal.w>.003){
  vec3 q=(vJawRest-uScuffPoint.xyz)/uScuffPoint.w;
  vec3 frame=jawFrame(q,uScuffNormal.xyz);
  float lineY=frame.y+.13*frame.x+.018*sin(9.*frame.x);
  float tip=1.-smoothstep(.42,1.,abs(frame.x));
  float edge=1.-smoothstep(.22,.56,abs(frame.z));
  float aa=max(fwidth(lineY),.011);
  float a=(1.-smoothstep(.027,.027+aa,abs(lineY)))*tip*edge;
  float b=(1.-smoothstep(.018,.018+aa,abs(lineY-.104+.035*frame.x)))*tip*edge*.36;
  vec3 abrasion=outgoingLight*.90+vec3(.096,.096,.085);
  outgoingLight=mix(outgoingLight,abrasion,(a+.48*b)*uScuffNormal.w);
}
for(int j=0;j<${MAX};j++){
  if(j>=uJawCount)break;
  vec3 q=(vJawRest-uJawCentres[j].xyz)/uJawCentres[j].w;
  if(dot(q,q)>(uJawHull>.5?1.96:1.35))continue;
  vec3 n=uJawNormals[j].xyz, shell=jawFrame(q,n);
  vec2 xy=shell.xy;
  if(uJawHull>.5){
    float dentShape=jawCavity(xy), facing=1.-smoothstep(.22,.70,abs(shell.z));
    float inside=1.-smoothstep(.83,.96,dentShape);
    float rim=(1.-smoothstep(.025,.094,abs(dentShape-.89)))*facing;
    float striation=.53+.22*sin(28.*xy.x+10.*xy.y)+.18*sin(45.*xy.y);
    vec3 cavity=mix(vec3(.184,.048,.039),outgoingLight*.32,clamp(striation,.0,1.)*.6);
    cavity*=.45+.55*smoothstep(.21,.9,dentShape);
    cavity*=.72+.32*smoothstep(-.61,.42,xy.y);
    outgoingLight=mix(outgoingLight,cavity,inside*facing*uJawNormals[j].w*.84);
    outgoingLight=mix(outgoingLight,vec3(.378,.213,.155)+outgoingLight*.23,rim*uJawNormals[j].w*.7);
    continue;
  }
  // Opposing jaw arcs with individual punctures, scale chips and a raised lip.
  xy.y-=.12*xy.x+.037*sin(8.*xy.x+float(j)*1.6);
  float grain=.43*sin(xy.x*42.+sin(xy.y*73.))+.57*sin(xy.y*61.+xy.x*19.);
  float x=xy.x, y=xy.y;
  float tooth=abs(fract(3.95*x+.09*sign(y)+.075*grain)-.5);
  float gap=smoothstep(.25,.5,tooth);
  float edge=.51-.515*x*x-.084*gap+.013*grain;
  float arc=abs(y)-edge;
  float capsule=abs(arc)-.132+.064*gap+.043*x*x;
  float wear=1.-smoothstep(.74,.985,abs(x));
  float press=wear*(1.-smoothstep(.25,.62,abs(dot(q,n))));
  float border=1.-smoothstep(.016,.085,capsule);
  float cut=1.-smoothstep(-.032,.008,capsule);
  float toothMark=1.-smoothstep(.061,.12,length(vec2(tooth*.47,arc+.044)));
  float bed=(1.-smoothstep(-.12,.05,arc))*(.22+.12*grain);
  vec3 matte=mix(outgoingLight*.32,vec3(.134,.041,.031),.59);
  vec3 lip=mix(vec3(.35,.225,.124),vec3(.98,.78,.55),.68+.26*grain);
  vec3 inner=mix(vec3(.074,.012,.015),vec3(.46,.066,.047),.48+.24*grain+.29*sign(arc));
  vec3 injured=mix(mix(outgoingLight,matte,bed),lip,border);
  injured=mix(injured,inner,cut);
  injured=mix(injured,vec3(.042,.009,.013),toothMark*.82);
  outgoingLight=mix(outgoingLight,injured,press*uJawNormals[j].w);
}
`;
const cavityNormal=`
if(uJawHull>.5&&uJawCount>0){
  float amount=0.;
  for(int j=0;j<${MAX};j++){
    if(j>=uJawCount)break;
    vec3 q=(vJawRest-uJawCentres[j].xyz)/uJawCentres[j].w;
    vec3 shell=jawFrame(q,uJawNormals[j].xyz);
    amount=max(amount,(1.-smoothstep(.76,1.06,jawCavity(shell.xy)))*
      (1.-smoothstep(.25,.70,abs(shell.z)))*uJawNormals[j].w);
  }
  vec3 facet=cross(dFdx(-vViewPosition),dFdy(-vViewPosition));
  if(dot(facet,facet)>1.e-12){
    facet=normalize(facet);
    if(dot(facet,normal)<0.)facet=-facet;
    normal=normalize(mix(normal,facet,.88*amount));
  }
}
`;

export function makeAnatomy(T,trace){
  const info=new WeakMap(),scratch=new WeakMap(),v=()=>new T.Vector3();
  const eye=v(),dir=v(),a=v(),b=v(),c=v(),q=v(),p=v(),normal=v(),line=v();
  const ray=new T.Ray(),inv=new T.Matrix4(),world=new T.Matrix4(),tmp=new T.Matrix4();
  const tri=new T.Triangle(),lambda=v(),box=new T.Box3();
  const mats=new WeakMap(),scuffRay=v(),scuffQ=new T.Quaternion();
  function prepare(actor){
    let data=info.get(actor);if(data)return data;
    const centres=Array.from({length:MAX},()=>new T.Vector4(0,0,0,.1));
    const normals=Array.from({length:MAX},()=>new T.Vector4(0,1,0,0));
    const count={value:0};
    const hull=actor.root.userData.biteHull===true;
    data={centres,normals,count,hull,meshes:[],box:new T.Box3(),scuffPoint:new T.Vector4(0,0,0,1),scuffNormal:new T.Vector4(0,1,0,0)};info.set(actor,data);
    actor.root.traverse(child=>{
      const mat=child.material,g=child.geometry;
      if(!child.isMesh||!g?.attributes.position||!mat||Array.isArray(mat))return;
      if(!mat.isMeshStandardMaterial&&!mat.isMeshPhongMaterial)return;
      data.meshes.push(child);
      if(!g.boundingBox)g.computeBoundingBox();
      data.box.union(g.boundingBox);
      if(mats.has(mat))return;
      const previous=mat.onBeforeCompile,key=mat.customProgramCacheKey();
      mats.set(mat,{});
      mat.customProgramCacheKey=()=>key+'-jaw-v5';
      mat.onBeforeCompile=function(shader,renderer){
        previous.call(this,shader,renderer);mats.set(this,shader.uniforms);
        Object.assign(shader.uniforms,{uJawCentres:{value:centres},uJawNormals:{value:normals},uJawCount:count,uJawHull:{value:hull?1:0},uScuffPoint:{value:data.scuffPoint},uScuffNormal:{value:data.scuffNormal}});
        shader.vertexShader=header+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n'+dent);
        shader.fragmentShader=header+shader.fragmentShader
          .replace('#include <normal_fragment_maps>','#include <normal_fragment_maps>\n'+cavityNormal)
          .replace('#include <opaque_fragment>',paint+'\n#include <opaque_fragment>');
      };
      mat.needsUpdate=true;
    });
    return data;
  }
  function clear(actor){if(actor&&info.has(actor))info.get(actor).count.value=0;}
  function heal(actor,health){
    if(!actor||!info.has(actor))return;
    if(health>=100){clear(actor);return;}
    const {normals,count}=info.get(actor);
    for(let i=0;i<count.value;i++)normals[i].w=clamp((100-health)*.074,0,1);
  }
  function wound(actor,hit,size){
    if(!actor||!hit?.rest||!hit?.localNormal)return null;
    const {centres,normals,count,hull,box:bb}=prepare(actor);
    const s=clamp(size*(hull?1.57:1)/(Math.abs(actor.root.scale.x)||1),hull?.13:.067,(bb.max.z-bb.min.z)*.166);
    for(let i=0;i<count.value;i++){
      const z=centres[i];
      if((z.x-hit.rest.x)**2+(z.y-hit.rest.y)**2+(z.z-hit.rest.z)**2<.105*s*s){
        centres.splice(i,1);normals.splice(i,1);centres.push(z);normals.push(new T.Vector4());count.value--;break;
      }
    }
    if(count.value===MAX){centres.push(centres.shift());normals.push(normals.shift());count.value--;}
    const i=count.value++,r=hit.rest,n=hit.localNormal;
    centres[i].set(r.x,r.y,r.z,s);normals[i].set(n.x,n.y,n.z,1);
    // A bounded, body-relative coordinate independent of world coordinates.
    bb.getParameter(r,q);
    return (clamp(Math.round(q.x*31),0,31)<<11)|(clamp(Math.round(q.y*31),0,31)<<6)|clamp(Math.round(q.z*63),0,63);
  }
  function scuff(actor,nx,nz,strength=1){
    if(!actor?.root.visible||Math.hypot(nx,nz)<.5)return false;
    const data=prepare(actor),r=actor.root;
    // Cosmetic rub, not a bite cast. Search only fixed skin coordinates so
    // the first brush against a rock never runs the full animated raycast.
    scuffRay.set(-nx,0,-nz).normalize().applyQuaternion(scuffQ.copy(r.quaternion).invert());
    const [ux,uy,uz]=scuffRay.toArray();
    let score=Infinity,px=0,py=0,pz=0,dx=ux,dy=uy,dz=uz;
    for(const {geometry:g} of data.meshes){
      const pos=g.attributes.position.array,normal=g.attributes.normal?.array;
      if(!normal)continue;
      for(let i=0;i<pos.length;i+=3){
        const x=pos[i],y=pos[i+1],z=pos[i+2],ahead=x*ux+y*uy+z*uz;
        if(ahead<.014)continue;
        const n=normal[i]*ux+normal[i+1]*uy+normal[i+2]*uz;
        if(n<.18)continue;
        const cost=Math.max(0,x*x+y*y+z*z-ahead*ahead)*3.9-.15*ahead-.024*n;
        if(cost>=score)continue;
        score=cost;px=x;py=y;pz=z;dx=normal[i];dy=normal[i+1];dz=normal[i+2];
      }
    }
    if(!Number.isFinite(score))return false;
    const length=Math.hypot(dx,dy,dz)||1;
    data.scuffPoint.set(px,py,pz,clamp((data.box.max.z-data.box.min.z)*.085,.11,.32));
    data.scuffNormal.set(dx/length,dy/length,dz/length,clamp(.48*strength,.18,.68));
    return true;
  }
  function ageScuff(actor,dt,reset=false){
    const n=info.get(actor)?.scuffNormal;
    if(n)n.w=reset?0:n.w*Math.exp(-dt*.34);
  }
  function marks(actor){
    const d=info.get(actor);
    return d?d.centres.slice(0,d.count.value).map(x=>x.toArray()):[];
  }

  // Mirror the swim rig only for a nearby click. A ray against a rigid T.Mesh
  // otherwise bites thin air where a turning tail was before the fin stroke.
  function deform(mesh){
    if(mesh.userData?.poseForBite)return mesh.userData.poseForBite();
    const g=mesh.geometry,attr=g.attributes,src=attr.position.array;
    const u=mats.get(mesh.material);
    if(!attr.aFishRig||!u?.uSpine)return src;
    let out=scratch.get(g);if(!out){out=new Float32Array(src.length);scratch.set(g,out);}
    const rig=attr.aFishRig.array,joints=u.uSpine.value,s=u.uShape.value,
      swim=u.uSwim.value,fin=u.uFin.value,detail=u.uFishDetail.value,
      species=u.uSpecies.value,attack=u.uBite.value,shark=species===4,lion=species===2;
    const {sin,cos,abs,sign,exp}=Math;
    for(let i=0;i<src.length;i+=3){
      const x=src[i],y=src[i+1],z=src[i+2];
      const side=rig[i],wing=abs(side),flex=rig[i+1],jaw=rig[i+2]>=5.5,
        shoulder=z+(s.z-z)*wing,station=clamp((s.x-shoulder)*s.y,0,16),j=Math.min(15,station|0),
        f=station-j,j0=joints[j],j1=joints[j+1],theta=j0.w+(j1.w-j0.w)*f,
        pitch=swim.y*(.45-station*.0625),bank=swim.z*(1-.56*station*.0625),
        gill=(z-s.w)*8.1,breath=detail.x*exp(-gill*gill);
      let X=x*(1+breath),Y=y*(1+.47*breath),Z=z;
      if(wing||(flex&&!jaw)){
        const hand=sign(side),swing=fin.y*(1-.27*swim.w*hand),
          cadence=fin.x+2.2*z+y*(lion?3.5:1.6)+.22*hand,
          stroke=sin(cadence),recover=cos(cadence),flutter=sin(2*fin.x+4.2*z+6.7*y);
        X+=side*(swing*(.75*stroke+.12*flutter)-fin.z)+(jaw?0:flex)*(lion?.028:.013)*flutter*(shark?.37:1);
        Y+=wing*(swing*(.57*recover+.105*flutter)-(shark?.081:.036)*fin.w+hand*swim.w*(shark?.087:.036)-detail.y*(lion?.103:.058));
        Z+=wing*(swing*(.44*recover-.07*stroke)-fin.z*.65);
      }
      if(species===5&&abs(x)>.17){
        const o=abs(x)-.17,ph=swim.x+4.52*z-2.24*o,w=sin(ph)+.106*sin(2*ph+.15),
          lift=(.279+.218*detail.z)*(1-.72*detail.y)*(1-.24*swim.w*sign(x))*o*o;
        X-=sign(x)*lift*.32*w*w;Y+=lift*w;
      }
      if(attack>0){
        const open=(shark?.147:species===6?.106:species===7?.045:.061)*attack*(jaw?flex:0);
        const r=clamp((z+.24)/(s.x+.24),0,1),lunge=attack*r*r*(3-2*r);
        Y-=open;Z+=open*(shark?.18:-.19);Y+=lunge*(shark?.032:.016);Z+=lunge*(shark?.08:.039);
      }
      const X1=cos(bank)*X-sin(bank)*Y,Y1=sin(bank)*X+cos(bank)*Y,Z1=Z-shoulder;
      const Y2=cos(pitch)*Y1+sin(pitch)*Z1,Z2=-sin(pitch)*Y1+cos(pitch)*Z1;
      out[i]=cos(theta)*X1+sin(theta)*Z2+j0.x+(j1.x-j0.x)*f;
      out[i+1]=Y2+j0.y+(j1.y-j0.y)*f;
      out[i+2]=-sin(theta)*X1+cos(theta)*Z2+shoulder+j0.z+(j1.z-j0.z)*f;
    }
    return out;
  }

  // The same per-member stroke as roamingShoals, only for nearby bites.
  function deformShoal(g,index){
    const src=g.attributes.position.array,stroke=g.attributes.aShoalStroke;
    if(!stroke)return src;
    let out=scratch.get(g);if(!out){out=new Float32Array(src.length);scratch.set(g,out);}
    const phase=stroke.getX(index),amplitude=stroke.getY(index),fin=.25*Math.cos(phase);
    for(let i=0;i<src.length;i+=3){
      const x=src[i],z=src[i+2],u=clamp((z+.34)/.43,0,1);
      const tail=(1-u*u*(3-2*u))*Math.sin(phase+z*7);
      out[i]=x+tail*amplitude;
      out[i+1]=src[i+1]+Math.max(0,Math.abs(x)-.053)*fin;
      out[i+2]=z+tail*tail*.016;
    }
    return out;
  }

  // A small, widening bite volume assists the player with fast little fish.
  // A direct skin hit always wins over a nearby scale at the same distance.
  function pickMesh(mesh,m,p0,d,reach,width,which=null){
    const g=mesh.geometry;
    inv.copy(m).invert();
    eye.copy(p0).applyMatrix4(inv);dir.copy(d).transformDirection(inv);
    const units=inv.getMaxScaleOnAxis(),limit=reach*units;
    if(!g.boundingSphere)g.computeBoundingSphere();
    ray.set(eye,dir);
    const reachR=g.boundingSphere.radius*1.25+width*units;
    if(ray.distanceSqToPoint(g.boundingSphere.center)>reachR*reachR||
       eye.distanceToSquared(g.boundingSphere.center)>(reachR+limit)**2)return null;
    const pos=which==null?deform(mesh):deformShoal(g,which),index=g.index?.array;
    const max=index?index.length:pos.length/3;
    let best=Infinity,face=-1,nearest=-1,bestSide=Infinity;
    const rest=()=>g.attributes.position.array;
    let aa,bb,cc;
    for(let i=0;i<max;i+=3){
      const ia=index?index[i]:i,ib=index?index[i+1]:i+1,ic=index?index[i+2]:i+2;
      a.fromArray(pos,3*ia);b.fromArray(pos,3*ib);c.fromArray(pos,3*ic);
      if(!ray.intersectTriangle(a,b,c,false,q))continue;
      const along=eye.distanceTo(q);
      if(along>limit||along>=best)continue;
      best=along;face=i;aa=ia;bb=ib;cc=ic;p.copy(q);
    }
    if(face<0&&width>0){
      // The nearest reachable vertex is still a real material point, not
      // an approximation on an invisible spherical hitbox.
      for(let i=0;i<pos.length;i+=3){
        a.fromArray(pos,i);b.subVectors(a,eye);
        const along=dir.dot(b);
        if(along<=0||along>limit||b.lengthSq()>limit*limit)continue;
        const side=Math.max(0,b.lengthSq()-along*along);
        const jaw=width*units*(.66+.34*along/limit);
        const cost=side+.0028*along*along;
        if(side>jaw*jaw||cost>=bestSide)continue;
        nearest=i/3;bestSide=cost;best=b.length();p.copy(a);
      }
      if(nearest<0)return null;
    }
    const pt=p.clone().applyMatrix4(m),binding=v(),n=v();
    if(face>=0){
      a.fromArray(pos,3*aa);b.fromArray(pos,3*bb);c.fromArray(pos,3*cc);
      T.Triangle.getBarycoord(p,a,b,c,lambda);
      a.fromArray(rest(),3*aa);b.fromArray(rest(),3*bb);c.fromArray(rest(),3*cc);
      binding.copy(a).multiplyScalar(lambda.x).addScaledVector(b,lambda.y).addScaledVector(c,lambda.z);
      T.Triangle.getNormal(a,b,c,n);
    }else{
      binding.fromArray(rest(),3*nearest);
      if(g.attributes.normal)n.fromBufferAttribute(g.attributes.normal,nearest);
    }
    if(n.lengthSq()<.001)n.copy(dir).negate();
    if(n.dot(dir)>0)n.negate();
    const distance=pt.distanceTo(p0);
    return {distance,point:pt,rest:binding,localNormal:n.normalize(),score:distance+(face>=0?0:Math.sqrt(bestSide)/units*.72),kind:'fish',direct:face>=0};
  }
  function cast(origin,direction,reach,actor,width=.25,rewind=null){
    if(!actor?.root||!actor.root.visible)return null;
    const r=actor.root;
    r.updateWorldMatrix(true,true);
    let best=null;
    for(const child of prepare(actor).meshes){
      if(!child.visible)continue;
      world.copy(child.matrixWorld);
      if(rewind)world.setPosition(q.setFromMatrixPosition(world).sub(r.position).add(rewind));
      const h=pickMesh(child,world,origin,direction,reach,width);
      if(h&&(!best||h.score<best.score))best=h;
    }
    return best&&clearPath(origin,best)?best:null;
  }
  function small(origin,direction,reach,mesh,idx,width){
    mesh.getMatrixAt(idx,tmp);world.multiplyMatrices(mesh.matrixWorld,tmp);
    const h=pickMesh(mesh,world,origin,direction,reach,width,idx);
    return h&&clearPath(origin,h)?h:null;
  }
  function clearPath(origin,hit){
    line.subVectors(hit.point,origin);
    return hit.distance<=.01||!trace(origin,line.normalize(),hit.distance-.008);
  }
  function restore(actor,key,size){
    // The peer owns its health. A compact rest-coordinate traverses the
    // existing relay; snap it back onto the closest skin triangle.
    if(!Number.isInteger(key)||key<0||key>65535)return false;
    const {box:bb,meshes}=prepare(actor);
    bb.getSize(p).multiply(q.set((key>>>11)/31,((key>>>6)&31)/31,(key&63)/63)).add(bb.min);
    const rest=v(),n=v();let min=Infinity;
    for(const {geometry:g} of meshes){
      const idx=g.index?.array,pos=g.attributes.position.array;
      const end=idx?idx.length:pos.length/3;
      for(let j=0;j<end;j+=3){
        const ia=idx?idx[j]:j,ib=idx?idx[j+1]:j+1,ic=idx?idx[j+2]:j+2;
        tri.a.fromArray(pos,ia*3);tri.b.fromArray(pos,ib*3);tri.c.fromArray(pos,ic*3);
        tri.closestPointToPoint(p,q);
        const d=q.distanceToSquared(p);
        if(d<min){min=d;rest.copy(q);tri.getNormal(n);}
      }
    }
    if(!Number.isFinite(min))return false;
    if(n.dot(p.sub(bb.getCenter(q)))<0)n.negate();
    if(n.lengthSq()<.5)n.set(1,0,0);
    wound(actor,{rest,localNormal:n},size);return true;
  }
  return {prepare,clear,heal,wound,cast,small,marks,restore,scuff,ageScuff};
}
