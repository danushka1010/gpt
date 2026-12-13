/* Тихий риф — short-range bite queries + bounded, purely cosmetic effects.
 * Gameplay and networking belong to the caller. All coordinates are world metres.
 * The reef renderer batches rock, coral, grass and sand into a single mesh.
 * Query the same drawn triangles and interpolated material channel as its shader:
 * a seabed height test cannot distinguish arches, overhangs or loose seagrass.
 */
import {makeAnatomy} from './anatomy.mjs?v=13';
export function makeBites(T, scene, reef) {
  const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(x,b));
  const vec=(x,y,z)=>new T.Vector3(x,y,z);
  const up=vec(0,1,0), right=vec(1,0,0);
  const random=Math.random, tau=2*Math.PI;
  function read(p){
    if(!p)return null;
    const x=p.x??p[0],y=p.y??p[1],z=p.z??p[2];
    return Number.isFinite(x)&&Number.isFinite(y)&&Number.isFinite(z)?vec(x,y,z):null;
  }
  function unit(v){
    const dir=read(v);
    return dir&&dir.lengthSq()>1e-12?dir.normalize():null;
  }
  function headingVector(h){
    if(Number.isFinite(h))return vec(Math.sin(h),0,Math.cos(h));
    return unit(h)||vec(0,0,1);
  }
  function strength(p){return Number.isFinite(p)?clamp(p,0,2):1;}

  // Geometry is in world space in both the home reef and streamed tiles. Support
  // local transforms too. Never include fish skins, weather, particles or decals.
  // Cache tight boxes for neighboring runs of triangles. These immutable
  // reef batches can be very large (100k+ triangles each), and a network
  // bite may check several recent poses. A WeakMap lets streamed tiles go.
  const boxes=new WeakMap(),batchSize=3*96;
  function sections(g){
    let list=boxes.get(g);
    if(list)return list;
    const p=g.attributes.position,index=g.index?.array,end=index?index.length:p.count;
    list=[];
    for(let from=0;from<end;from+=batchSize){
      const to=Math.min(from+batchSize,end);
      let x0=Infinity,y0=Infinity,z0=Infinity,x1=-Infinity,y1=-Infinity,z1=-Infinity;
      for(let i=from;i<to;i++){
        const j=index?index[i]:i,x=p.getX(j),y=p.getY(j),z=p.getZ(j);
        if(x<x0)x0=x;if(y<y0)y0=y;if(z<z0)z0=z;
        if(x>x1)x1=x;if(y>y1)y1=y;if(z>z1)z1=z;
      }
      list.push({from,to,box:new T.Box3(vec(x0,y0,z0),vec(x1,y1,z1))});
    }
    boxes.set(g,list);return list;
  }
  const bounds=new T.Sphere(),worldRay=new T.Ray(),ray=new T.Ray(),query=new T.Box3();
  const inv=new T.Matrix4(),normMat=new T.Matrix3(),endPoint=vec(),localEnd=vec();
  const aa=vec(),bb=vec(),cc=vec(),contact=vec(),bary=vec();
  const groundName=/^(?:Риф · песчаные протоки|Шельф ·)/,woodName=/шхуна/i;
  function trace(p,d,reach){
    worldRay.set(p,d);worldRay.at(reach,endPoint);
    let best=reach,result=null;
    for(const o of scene.children){
      if(!o.isMesh||!o.visible||!o.geometry.attributes.kind||!o.geometry.drawRange.count)continue;
      const g=o.geometry,pos=g.attributes.position,k=g.attributes.kind,idx=g.index?.array;
      if(!g.boundingSphere)g.computeBoundingSphere();
      bounds.copy(g.boundingSphere).applyMatrix4(o.matrixWorld);
      if(bounds.center.distanceToSquared(p)>(bounds.radius+best)**2||!worldRay.intersectsSphere(bounds))continue;
      inv.copy(o.matrixWorld).invert();
      ray.origin.copy(p).applyMatrix4(inv);
      localEnd.copy(endPoint).applyMatrix4(inv);
      query.set(ray.origin,ray.origin).expandByPoint(localEnd);
      ray.direction.subVectors(localEnd,ray.origin);
      const units=ray.direction.length()/reach;
      if(!(units>0))continue;
      ray.direction.normalize();
      const start=g.drawRange.start,end=start+g.drawRange.count;
      for(const b of sections(g)){
        if(b.from>=end)break;
        if(b.to<=start||!b.box.intersectsBox(query)||!ray.intersectsBox(b.box))continue;
        const stop=Math.min(b.to,end);
        for(let i=Math.max(b.from,start);i+2<stop;i+=3){
          const ia=idx?idx[i]:i,ib=idx?idx[i+1]:i+1,ic=idx?idx[i+2]:i+2;
          const ka=k.getX(ia);
          if(ka>2.65&&ka<3.5)continue; // soft kelp / grass blades
          aa.fromBufferAttribute(pos,ia);bb.fromBufferAttribute(pos,ib);cc.fromBufferAttribute(pos,ic);
          if(!ray.intersectTriangle(aa,bb,cc,false,contact))continue;
          const dist=ray.origin.distanceTo(contact)/units;
          if(dist<.0001||dist>best)continue;
          T.Triangle.getBarycoord(contact,aa,bb,cc,bary);
          const mat=ka*bary.x+k.getX(ib)*bary.y+k.getX(ic)*bary.z;
          const q=worldRay.at(dist,vec());
          const sand=mat<.51||(groundName.test(o.name)&&
            typeof reef?.sandAt==='function'&&reef.sandAt(q.x,q.z)>.7);
          const normal=T.Triangle.getNormal(aa,bb,cc,vec()).applyNormalMatrix(normMat.getNormalMatrix(o.matrixWorld));
          if(normal.dot(d)>0)normal.negate();
          best=dist;
          result={point:q,normal,distance:dist,object:o,kind:sand?'sand':woodName.test(o.name)?'wreck':'reef'};
        }
      }
    }
    return result;
  }
  let lastReef=null;
  // Unlike a reef bite, a discharge is blocked by all solid surfaces,
  // including rock, wood, sand and coral. The visual uses the same limit.
  const axis=vec();
  function pulseLimit(from,to){
    axis.subVectors(to,from);
    const length=axis.length();
    if(length<.01)return null;
    return trace(from,axis.divideScalar(length),length-.008)?.point??null;
  }
  function pickReef(origin,direction,reach){
    const p=read(origin),d=unit(direction);
    if(!p||!d||!Number.isFinite(reach)||reach<=0)return null;
    const h=trace(p,d,reach);
    if(!h||h.kind!=='reef')return null;
    lastReef=h;
    return {point:h.point.clone(),normal:h.normal.clone(),distance:h.distance,kind:'reef'};
  }
  function pickFish(origin,direction,reach,target,radius){
    const p=read(origin),d=unit(direction),centre=read(target?.position??target);
    if(!p||!d||!centre||!Number.isFinite(reach)||reach<=0||!Number.isFinite(radius)||radius<=0)return null;
    const offset=centre.clone().sub(p),len=offset.length(),along=offset.dot(d);
    if(len>reach+radius||along<0)return null;
    const side2=Math.max(0,len*len-along*along);
    // A modest (~10°) jaw aperture accounts for animation and interpolation
    // without extending reach. Keep the contact on the actual body sphere.
    const aperture=radius+Math.min(.28,.055+.17*along);
    if(side2>aperture*aperture)return null;
    const direct=along-Math.sqrt(Math.max(0,radius*radius-side2));
    const centreDir=len>1e-6?offset.divideScalar(len):d;
    const aim=side2<=radius*radius&&direct<=reach?d:centreDir;
    const distance=Math.max(0,aim===d?direct:len-radius);
    if(distance>reach)return null;
    const behind=trace(p,centreDir,len);
    if(behind&&behind.distance<len-.012)return null;
    if(aim!==centreDir&&distance>.01&&trace(p,aim,distance-.005))return null;
    const point=p.clone().addScaledVector(aim,distance);
    const normal=point.clone().sub(centre);
    if(normal.lengthSq()<1e-10)normal.copy(d).negate();else normal.normalize();
    return {point,normal,distance,kind:'fish'};
  }

  // Crop the impacted mesh by a small local box, then draw a pair of scalloped,
  // irregular scuffs on its own triangles. No floating flat plane on curved rock.
  const root=new T.Group();root.name='Риф · следы укусов';scene.add(root);
  const marks=[],maxMarks=14;
  const scarVertex=`
    attribute vec3 stamp;
    varying vec3 st;
    varying float distanceToEye;
    void main(){
      st=stamp;
      vec4 q=modelViewMatrix*vec4(position,1.);
      distanceToEye=-q.z;
      gl_Position=projectionMatrix*q;
    }`;
  const scarFragment=`
    varying vec3 st;
    varying float distanceToEye;
    uniform float visibility;
    float grit(vec2 p){return fract(sin(dot(floor(p),vec2(91.341,47.619)))*1298.39);}
    void main(){
      vec2 p=st.xy;
      float grain=.32*grit(p*34.)+.68*grit(p*119.);
      p+=.018*sin(p.yx*19.+sin(p.xy*7.))+.009*(grain-.5);
      float edge=length(p*vec2(1.,1.33));
      if(edge>1.08||abs(st.z)>.68)discard;
      // Paired mineral gouges with a dark leading cut and a light, crushed lip.
      float tooth=fract(p.x*3.55+.11*sign(p.y))-.5;
      float grooves=smoothstep(.27,.49,abs(tooth));
      float arc=abs(p.y+.027*sin(11.*p.x))-.48+.40*p.x*p.x+.068*grooves;
      float dist=abs(arc)-.145+.071*grooves+.065*p.x*p.x;
      float aa=clamp(fwidth(dist)*.6,.015,.085);
      float rim=1.-smoothstep(.065-aa,.065+aa,dist);
      float core=1.-smoothstep(-.018-aa,-.018+aa,dist);
      float body=(1.-smoothstep(.32,.94,edge))*(.21+.32*grain);
      float a=max(body,rim)*(1.-smoothstep(.74,.99,abs(p.x)));
      a*=visibility*(1.-smoothstep(.30,.68,abs(st.z)))*(1.-smoothstep(6.,15.,distanceToEye));
      if(a<.01)discard;
      vec3 base=vec3(.032,.21,.225);
      vec3 fresh=mix(vec3(.30,.51,.45),vec3(.82,.88,.74),.16+.53*grain+.28*smoothstep(-.1,.1,arc));
      gl_FragColor=vec4(mix(base,fresh,core),a*.84);
    }`;
  function dropMark(i){
    const m=marks[i].mesh;
    root.remove(m);m.geometry.dispose();m.material.dispose();
    marks.splice(i,1);
  }
  function stamp(p,n,dir,power){
    let hit=lastReef;
    if(!hit||hit.point.distanceToSquared(p)>.0004||!hit.object.parent||!hit.object.visible){
      hit=trace(p.clone().addScaledVector(n,.095),n.clone().negate(),.19);
      if(hit?.kind!=='reef')return false;
    }
    const obj=hit.object,g=obj.geometry,k=g.attributes.kind,pos=g.attributes.position,idx=g.index;
    const size=.13+.11*power,span=size*1.3;
    // A stable horizontal bite axis, projected onto the local tangent plane.
    const u=vec().crossVectors(dir,up);
    u.addScaledVector(n,-n.dot(u));
    if(u.lengthSq()<.001)u.crossVectors(n,Math.abs(n.y)<.9?up:right);
    u.normalize();
    const v=vec().crossVectors(n,u).normalize();
    const points=[],uvz=[],start=g.drawRange.start,end=Math.min(idx?idx.count:pos.count,start+g.drawRange.count);
    const min=Math.min,max=Math.max;
    const matrix=obj.matrixWorld;
    query.set(p,p).expandByScalar(span).applyMatrix4(inv.copy(matrix).invert());
    for(const block of sections(g)){
      if(block.from>=end||points.length>=9216)break;
      if(block.to<=start||!block.box.intersectsBox(query))continue;
      const stop=Math.min(block.to,end);
      for(let i=Math.max(start,block.from);i+2<stop;i+=3){
        const a=idx?idx.getX(i):i,b=idx?idx.getX(i+1):i+1,c=idx?idx.getX(i+2):i+2;
        const mat=k.getX(a);
        if((mat>2.65&&mat<3.5)||max(mat,k.getX(b),k.getX(c))<.51)continue;
        aa.fromBufferAttribute(pos,a).applyMatrix4(matrix).sub(p);
        bb.fromBufferAttribute(pos,b).applyMatrix4(matrix).sub(p);
        cc.fromBufferAttribute(pos,c).applyMatrix4(matrix).sub(p);
        if(min(aa.x,bb.x,cc.x)>span||max(aa.x,bb.x,cc.x)<-span||
           min(aa.y,bb.y,cc.y)>span||max(aa.y,bb.y,cc.y)<-span||
           min(aa.z,bb.z,cc.z)>span||max(aa.z,bb.z,cc.z)<-span)continue;
        for(const q of [aa,bb,cc]){
          points.push(q.x,q.y,q.z);
          uvz.push(q.dot(u)/size,q.dot(v)/size,q.dot(n)/size);
        }
        if(points.length>=9216)break;
      }
    }
    if(!points.length)return false;
    for(let i=marks.length-1;i>=0;i--)
      if(marks[i].mesh.position.distanceToSquared(p)<(size*.54)**2)dropMark(i);
    if(marks.length>=maxMarks)dropMark(0);
    const geometry=new T.BufferGeometry();
    geometry.setAttribute('position',new T.Float32BufferAttribute(points,3));
    geometry.setAttribute('stamp',new T.Float32BufferAttribute(uvz,3));
    const material=new T.ShaderMaterial({
      uniforms:{visibility:{value:1}},vertexShader:scarVertex,fragmentShader:scarFragment,
      transparent:true,side:T.DoubleSide,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2
    });
    material.forceSinglePass=true;
    const mesh=new T.Mesh(geometry,material);mesh.position.copy(p);mesh.renderOrder=1;
    mesh.name='Свежий след на рифе';root.add(mesh);marks.push({mesh,life:33,source:obj});
    return true;
  }

  // A single instanced batch for calcite flakes, a single point buffer for
  // air pearls. Pools recycle the oldest slots even during repeated attacks.
  const maxChip=112,maxFoam=352;
  const stone=new T.IcosahedronGeometry(1,1);
  // Uneven split shell, rather than an intact, faceted sphere. The deformation
  // is a function of each vertex's position so seams remain watertight.
  const verts=stone.attributes.position;
  for(let i=0;i<verts.count;i++){
    const x=verts.getX(i),y=verts.getY(i),z=verts.getZ(i);
    const r=.86+.23*Math.sin(5*x+7*y-3*z)+.14*Math.cos(9*x-z);
    verts.setXYZ(i,x*r,y*r+.2*x,z*r-.25*y);
  }
  stone.computeVertexNormals();
  const flakes=new T.InstancedMesh(stone,new T.MeshStandardMaterial({flatShading:true,roughness:.98}),maxChip);
  flakes.name='Крошка коралла';flakes.instanceMatrix.setUsage(T.DynamicDrawUsage);
  flakes.count=0;flakes.frustumCulled=false;flakes.visible=false;root.add(flakes);
  const palette=[0xb8cfb8,0xd7c198,0xa48b68,0xdbba90,0x93afa2].map(x=>new T.Color(x));
  const xf=new T.Object3D();
  const xyz=new T.BufferAttribute(new Float32Array(3*maxFoam),3).setUsage(T.DynamicDrawUsage);
  const ra=new T.BufferAttribute(new Float32Array(2*maxFoam),2).setUsage(T.DynamicDrawUsage);
  const foamGeo=new T.BufferGeometry();foamGeo.setAttribute('position',xyz);foamGeo.setAttribute('ra',ra);foamGeo.setDrawRange(0,0);
  const foam=new T.Points(foamGeo,new T.ShaderMaterial({
    transparent:true,depthWrite:false,
    vertexShader:`
      attribute vec2 ra;
      varying float alpha;
      void main(){
        vec4 p=modelViewMatrix*vec4(position,1.);
        gl_Position=projectionMatrix*p;
        alpha=ra.y*(1.-smoothstep(6.,19.,-p.z));
        gl_PointSize=clamp(ra.x*850./max(.6,-p.z),1.2,34.);
      }`,
    fragmentShader:`
      varying float alpha;
      void main(){
        vec2 q=gl_PointCoord*2.-1.;
        float d=length(q);
        float shell=smoothstep(.40,.82,d);
        float glint=1.-smoothstep(.07,.39,length(q+vec2(.36,.37)));
        float a=(1.-smoothstep(.72,1.,d))*alpha*(.27+.67*shell+.61*glint);
        if(a<.012)discard;
        gl_FragColor=vec4(mix(vec3(.30,.78,.85),vec3(.93,1.,1.),clamp(.35+.64*shell+glint,0.,1.)),a);
      }`
  }));
  foam.name='Воздушный шлейф';foam.visible=false;foam.frustumCulled=false;foam.renderOrder=5;root.add(foam);
  const pool=n=>Array.from({length:n},()=>({p:vec(),v:vec(),life:0}));
  const chips=pool(maxChip),bubbles=pool(maxFoam);
  let nextChip=0,nextFoam=0,reefHits=0,fishHits=0;
  function burst(p,n,power,rock){
    const u=vec().crossVectors(n,Math.abs(n.y)<.92?up:right).normalize(),v=vec().crossVectors(n,u);
    const count=Math.round((rock?11:34)*(power*.52+.65));
    for(let i=0;i<count;i++){
      const b=bubbles[nextFoam];nextFoam=(nextFoam+1)%maxFoam;
      const a=tau*(i+random()*.85)/count,c=Math.cos(a),s=Math.sin(a);
      const offset=rock?.075*random():.04+.09*random();
      const speed=(rock?.30:1.65)*(.48+.8*random())*(.68+.35*power);
      b.p.copy(p).addScaledVector(n,rock?.025:random()*.13-.06).addScaledVector(u,c*offset).addScaledVector(v,s*offset);
      b.v.copy(n).multiplyScalar(rock?.12+random()*.52:(random()-.35)*1.6);
      b.v.addScaledVector(u,c*speed).addScaledVector(v,s*speed);
      b.phase=a;b.size=(rock?.012:.017)+random()**2*(rock?.022:.041);
      b.max=b.life=.30+random()**1.35*(rock?.76:1.08);
    }
    if(!rock)return;
    for(let i=0;i<Math.round(8+8*power);i++){
      const b=chips[nextChip];nextChip=(nextChip+1)%maxChip;
      const a=random()*tau,c=Math.cos(a),s=Math.sin(a),r=random()*.12;
      b.size=(.010+.037*random()**2)*(.75+.24*power);
      b.narrow=.24+random()*.38;b.length=.45+random()*.61;
      b.p.copy(p).addScaledVector(n,.023).addScaledVector(u,c*r).addScaledVector(v,s*r);
      b.v.copy(n).multiplyScalar(.25+.85*random()).addScaledVector(u,c*random()).addScaledVector(v,s*random());
      b.v.y+=.14+random()*.35;b.life=1.05+random()*1.64;b.spin=1+random()*6;b.phase=a;
      b.tint=palette[(random()*palette.length)|0];
      b.rest=false;
    }
  }
  function impactReef(point,normal,heading=0,power=1){
    const p=read(point),n=unit(normal);power=strength(power);
    if(!p||!n||!power)return false;
    stamp(p,n,headingVector(heading),power);
    burst(p,n,power,true);reefHits++;return true;
  }
  function impactFish(point,heading=0,power=1){
    const p=read(point);power=strength(power);
    if(!p||!power)return false;
    burst(p,headingVector(heading),power,false);fishHits++;return true;
  }
  function update(dt,t){
    if(!Number.isFinite(dt)||dt<0)return;
    for(let i=marks.length-1;i>=0;i--){
      const mark=marks[i];mark.life-=dt;
      if(mark.life<=0||!mark.source.parent)dropMark(i);
      else{
        mark.mesh.visible=mark.source.visible;
        mark.mesh.material.uniforms.visibility.value=clamp(mark.life/7);
      }
    }
    if(lastReef&&!lastReef.object.parent)lastReef=null;
    let nc=0,nb=0;
    const drag=Math.exp(-2.25*dt),damp=Math.exp(-4.3*dt);
    for(const b of chips){
      if(b.life<=0||(b.life-=dt)<=0)continue;
      if(!b.rest){
        b.v.multiplyScalar(drag);b.v.y-=.64*(1-drag);
        const old=b.p.y;b.p.addScaledVector(b.v,dt);b.phase+=dt*b.spin;
        if(b.v.y<0&&reef?.height){
          const h=reef.height(b.p.x,b.p.z)+b.size*.48;
          if(h<=old+.012&&b.p.y<=h){b.p.y=h;b.rest=true;}
        }
      }
      xf.position.copy(b.p);xf.rotation.set(b.phase*.71,b.phase,b.phase*.36);
      const r=b.size*clamp(b.life*2.8);
      xf.scale.set(r,b.narrow*r,b.length*r);xf.updateMatrix();
      flakes.setMatrixAt(nc,xf.matrix);flakes.setColorAt(nc,b.tint);nc++;
    }
    flakes.count=nc;flakes.visible=nc>0;
    if(nc){flakes.instanceMatrix.needsUpdate=true;flakes.instanceColor.needsUpdate=true;}
    for(const b of bubbles){
      if(b.life<=0||(b.life-=dt)<=0)continue;
      b.v.multiplyScalar(damp);b.v.y+=(.21+6*b.size)*(1-damp);
      b.p.addScaledVector(b.v,dt);
      const age=b.max-b.life;
      xyz.setXYZ(nb,b.p.x+.016*Math.sin(b.phase+age*8),b.p.y,b.p.z+.01*Math.cos(b.phase+age*9));
      ra.setXY(nb,b.size*clamp(b.life*6),clamp(b.life*3)*(.89-.27*age));nb++;
    }
    foamGeo.setDrawRange(0,nb);foam.visible=nb>0;
    if(nb){xyz.needsUpdate=true;ra.needsUpdate=true;}
  }
  function clear(){
    while(marks.length)dropMark(marks.length-1);
    for(const b of chips)b.life=0;
    for(const b of bubbles)b.life=0;
    flakes.visible=false;flakes.count=0;foam.visible=false;foamGeo.setDrawRange(0,0);
    lastReef=null;nextChip=nextFoam=reefHits=fishHits=0;
  }
  function inspect(){
    return {marks:marks.length,chips:chips.filter(b=>b.life>0).length,
      bubbles:bubbles.filter(b=>b.life>0).length,reefHits,fishHits};
  }
  function dispose(){
    clear();scene.remove(root);flakes.dispose();stone.dispose();flakes.material.dispose();
    foamGeo.dispose();foam.material.dispose();
  }
  return {pickReef,pickFish,pulseLimit,impactReef,impactFish,update,clear,inspect,dispose,anatomy:makeAnatomy(T,trace)};
}
