// One rare personal collectible per swim. The spill is an arcade power-up.
// Spawn and growth timers use active swim time, never the lobby or pause clock.
const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
export const BARREL_GROWTH_SECONDS=92,MAX_FISH_GROWTH=3,MAX_FISH_SPEED=2;
const FIRST_ROLL=60,ROLL_PERIOD=24,ROLL_CHANCE=.12;
export function growthAt(age){
  const u=clamp(age/BARREL_GROWTH_SECONDS,0,1);
  return 1+(MAX_FISH_GROWTH-1)*(1-(1-u)**2);
}
// Use the barrel's own growth, not a size override from the admin panel.
export function speedForSize(scale){
  return 1+(MAX_FISH_SPEED-1)*clamp((scale-1)/(MAX_FISH_GROWTH-1),0,1);
}

// Periodic enamel, salt and flaking oxide. The artist's noise must not
// consume pickup rolls, and the skin must join across the exposed UV seam.
function enamel(T){
  // One tileable color map and one linear packed surface map: red =
  // height, green = roughness, blue = exposed metallic substrate.
  const w=640,h=256,pixels=new Uint8Array(w*h*4),surface=new Uint8Array(pixels.length);
  function hash(i,j,k){
    let q=Math.imul(i^k,0x45d9f3b)^Math.imul(j+0x7a143595,0x27d4eb2d);
    q=Math.imul(q^(q>>>15),0x85ebca6b);return ((q^(q>>>13))>>>0)/4294967296;
  }
  const fade=x=>x*x*(3-2*x);
  const mix=(a,b,t)=>a+(b-a)*t;
  function noise(u,v,n,m,k){
    const x=u*n,y=v*m,ix=Math.floor(x),iy=Math.floor(y),sx=fade(x-ix),sy=fade(y-iy);
    const a=((ix%n)+n)%n,b=(a+1)%n;
    return mix(mix(hash(a,iy,k),hash(b,iy,k),sx),mix(hash(a,iy+1,k),hash(b,iy+1,k),sx),sy);
  }
  for(let j=0;j<h;j++){
    const v=(j+.5)/h,y=Math.abs(v-.5)*.93;
    const seam=Math.exp(-61*Math.min(Math.abs(y-.263),Math.abs(y-.448)));
    for(let i=0;i<w;i++){
      const u=(i+.5)/w,p=(j*w+i)*4,g=hash(i,j,357)-.5;
      const slow=noise(u,v,7,4,185)-.5,med=noise(u,v,25,12,62)-.5,micro=noise(u,v,132,45,21)-.5;
      const rivulet=noise(u+.014*med,v,39,4,308)-.5;
      const margin=.83*slow+.63*med+.36*micro+.38*rivulet+.34*seam-.33;
      const edge=clamp(1-Math.abs(margin)*63)*.82,oxide=clamp(margin*16);
      const chalk=clamp((noise(u+.022*slow,v,43,19,986)+.54*micro+.36*g-.79)*3.6)*(1-.83*oxide);
      const score=noise(u,v,115,7,151),scrape=clamp((score+.17*micro-.89)*13)*(1-oxide);
      const exposed=clamp(scrape*.84+edge*.34);
      const wear=slow*22+med*18+micro*12+g*6;
      let r=mix(69+wear,127+slow*32+micro*34+g*14,oxide);
      let k=mix(109+wear,68+med*21+g*13,oxide);
      let b=mix(62+wear*.62,44+micro*16+g*8,oxide);
      r=mix(r,167,exposed*.62);k=mix(k,165,exposed*.64);b=mix(b,140,exposed*.62);
      pixels[p]=mix(r,181,chalk*.77);pixels[p+1]=mix(k,177,chalk*.73);pixels[p+2]=mix(b,148,chalk*.72);pixels[p+3]=255;
      surface[p]=Math.max(0,Math.min(255,122+oxide*(29+micro*35+g*53)+chalk*37-exposed*26));
      surface[p+1]=255*clamp(.49+.28*oxide+.26*chalk-.17*exposed+.12*micro);
      surface[p+2]=255*clamp(.48+.36*exposed-.37*oxide-.31*chalk);
      surface[p+3]=255;
    }
  }
  function make(bytes,color){
    const map=new T.DataTexture(bytes,w,h,T.RGBAFormat);
    if(color)map.colorSpace=T.SRGBColorSpace;
    map.wrapS=T.RepeatWrapping;map.magFilter=T.LinearFilter;
    map.minFilter=T.LinearMipmapLinearFilter;map.generateMipmaps=true;map.needsUpdate=true;
    return map;
  }
  return {color:make(pixels,true),surface:make(surface,false)};
}

function glow(T){
  const n=48,pixels=new Uint8Array(n*n*4);
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){
    const p=4*(i+j*n),r=((i+.5)/n*2-1)**2+((j+.5)/n*2-1)**2;
    pixels[p]=pixels[p+1]=pixels[p+2]=255;
    pixels[p+3]=255*(.68*Math.exp(-26*r)+.32*Math.exp(-4*r));
  }
  const map=new T.DataTexture(pixels,n,n,T.RGBAFormat);
  map.magFilter=T.LinearFilter;map.minFilter=T.LinearFilter;map.needsUpdate=true;return map;
}
export function makeGrowthBarrel(T,scene,reef,random=Math.random){
  const root=new T.Group(),tank=new T.Group(),pos=new T.Vector3();
  root.name="Редкая бочка";root.visible=false;root.add(tank);scene.add(root);
  const mat=(color,metalness,roughness)=>new T.MeshStandardMaterial({color,metalness,roughness});
  const steel=mat(0xffffff,.76,1),end=mat(0xc3c0ab,.67,1),rim=mat(0x565b40,.51,.63);
  const aged=enamel(T);
  for(const m of [steel,end]){
    m.map=aged.color;m.bumpMap=m.roughnessMap=m.metalnessMap=aged.surface;
    m.bumpScale=.008;
  }
  const label=mat(0xd9c253,.10,.61),warning=mat(0x252b19,.11,.72);
  const leak=new T.PointsMaterial({map:glow(T),size:.25,color:0x97eb60,transparent:true,depthWrite:false,opacity:.76,blending:T.AdditiveBlending});
  function mesh(g,m,x=0,y=0,z=0,owner=tank){const o=new T.Mesh(g,m);o.position.set(x,y,z);owner.add(o);return o;}
  const shell=new T.LatheGeometry([[0,-.465],[.308,-.465],[.332,-.43],[.345,-.32],[.339,-.294],[.339,-.282],[.352,-.263],[.345,-.247],[.345,.247],[.352,.264],[.339,.285],[.344,.32],[.332,.429],[.307,.463],[0,.464]].map(p=>new T.Vector2(...p)),48);
  for(let i=0;i<shell.attributes.uv.count;i++)shell.attributes.uv.setY(i,.5+shell.attributes.position.getY(i)/.93);
  mesh(shell,steel);
  for(const y of [-.456,-.263,.263,.451]){
    const r=y===.263||y===-.263?.346:.320;
    mesh(new T.TorusGeometry(r,.018,7,48),rim,0,y).rotation.x=Math.PI/2;
  }
  // Planar UVs on the end plates avoid pinching the side texture at the hubs.
  for(const sign of [-1,1]){
    const cap=new T.CircleGeometry(.31,48),uv=cap.attributes.uv;
    for(let i=0;i<uv.count;i++)uv.setXY(i,.31+.30*uv.getX(i),.28+.44*uv.getY(i));
    mesh(cap,end,0,sign*.467).rotation.x=-sign*Math.PI/2;
    mesh(new T.TorusGeometry(.274,.006,6,48),rim,0,sign*.467).rotation.x=Math.PI/2;
  }
  mesh(new T.CylinderGeometry(.079,.079,.027,18),rim,-.128,.475,.104);
  mesh(new T.CylinderGeometry(.048,.048,.021,10),end,.147,.475,-.116);
  mesh(new T.CylinderGeometry(.057,.057,.005,8),end,-.128,.490,.104);
  label.emissive.setHex(0x473b08);
  // Wrap the hazard decal around the drum so the edges don't hover in profile.
  function decal(g){
    const points=g.attributes.position;
    for(let i=0;i<points.count;i++){
      const angle=points.getX(i)/.348;
      points.setXYZ(i,.348*Math.sin(angle),points.getY(i),.348*(Math.cos(angle)-1));
    }
    g.computeVertexNormals();return g;
  }
  for(const face of [0,Math.PI]){
    const sign=face? -1:1,pad=new T.Group();pad.position.set(0,.035,.349*sign);pad.rotation.y=face;tank.add(pad);
    mesh(decal(new T.RingGeometry(0,.171,42,7)),label,0,0,0,pad);
    mesh(new T.CircleGeometry(.021,18),warning,0,0,.0015,pad);
    for(let i=0;i<3;i++){
      const m=mesh(decal(new T.RingGeometry(.052,.13,14,4,i*2*Math.PI/3+.39,Math.PI/3)),warning,0,0,.002,pad);
      m.name="Игровой знак";
    }
  }
  const motes=new T.Points(new T.BufferGeometry(),leak);
  const particles=new T.BufferAttribute(new Float32Array(14*3),3).setUsage(T.DynamicDrawUsage);
  motes.geometry.setAttribute("position",particles);
  motes.name="Свечение бочки";motes.frustumCulled=false;root.add(motes);
  // A small contact shadow conforms to the same triangles as the sand.
  const shadeGeo=new T.PlaneGeometry(2,2,12,10),shadeUV=shadeGeo.attributes.uv;
  const tint=[];
  for(let i=0;i<shadeUV.count;i++){
    const x=2*shadeUV.getX(i)-1,z=2*shadeUV.getY(i)-1;
    tint.push(1,1,1,.54*Math.max(0,1-x**4-z*z)**2);
  }
  shadeGeo.setAttribute("color",new T.Float32BufferAttribute(tint,4));
  const shade=mesh(shadeGeo,new T.MeshBasicMaterial({
    color:0x071e20,vertexColors:true,transparent:true,depthWrite:false,side:T.DoubleSide,
    polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2
  }),0,0,0,root);
  shade.name="Тень на дне";
  const normal=new T.Vector3(),axis=new T.Vector3(),side=new T.Vector3(),basis=new T.Matrix4();
  const prev=new T.Vector3();
  let age=0,next=FIRST_ROLL,active=false,claimed=false,grewAt=Infinity,track=false;
  const beach=(x,z,t)=>reef.surface?.(x,z,t)??0;
  // Radius at the rolled rims, raised hoops and steel skin respectively.
  const profile=[[-.456,.338],[-.34,.344],[-.263,.364],[-.13,.345],[0,.345],
    [.13,.345],[.263,.364],[.34,.344],[.451,.338]];
  function support(x,z,floor,angle){
    const gx=(reef.height(x+.35,z)-reef.height(x-.35,z))/.70;
    const gz=(reef.height(x,z+.35)-reef.height(x,z-.35))/.70;
    if(gx*gx+gz*gz>.31**2)return null;
    normal.set(-gx,1,-gz).normalize();
    const dx=Math.cos(angle),dz=-Math.sin(angle);
    axis.set(dx,dx*gx+dz*gz,dz).normalize();
    side.crossVectors(axis,normal).normalize();
    // The cylinder lies lengthwise in the local tangent plane. Raise it
    // just enough to touch the highest point beneath the curved underside.
    let y=-Infinity;
    for(const [h,r] of profile){
      for(let k=-4;k<=4;k++){
        const u=r*Math.sin(k*.18),v=-r*Math.cos(k*.18);
        const px=x+h*axis.x+u*side.x+v*normal.x,pz=z+h*axis.z+u*side.z+v*normal.z;
        y=Math.max(y,reef.height(px,pz)-h*axis.y-u*side.y-v*normal.y);
      }
    }
    // Avoid ledges, uneven rock spurs and the undersides of arches. Test
    // around both ends, not only at the pivot; leave room to collect it.
    if(!Number.isFinite(y)||Math.abs(y-floor-.364/normal.y)>.038)return null;
    for(const h of [-.43,0,.43])for(const u of [-.30,0,.30]){
      const px=x+h*axis.x+u*side.x,pz=z+h*axis.z+u*side.z;
      const py=y+h*axis.y+u*side.y;
      if(Math.abs(py-reef.height(px,pz)-.364/normal.y)>.075||
          !reef.canSwim(px,py,pz,.3,.16)||!reef.canSwim(px,py+.47,pz,.28,.20))return null;
    }
    return y-.002;
  }
  function setAt(x,y,z){
    pos.set(x,y,z);root.position.copy(pos);root.visible=active=true;
    // Roll the label toward the approaching fish. The steel never bobs.
    tank.quaternion.setFromRotationMatrix(basis.makeBasis(side,axis,normal));
    tank.rotateY(-.58);
    const vertices=shadeGeo.attributes.position;
    for(let i=0;i<shadeUV.count;i++){
      const h=.68*(2*shadeUV.getX(i)-1),u=.49*(2*shadeUV.getY(i)-1);
      const dx=h*axis.x+u*side.x,dz=h*axis.z+u*side.z;
      vertices.setXYZ(i,dx,reef.height(x+dx,z+dz)-y+.009,dz);
    }
    vertices.needsUpdate=true;shadeGeo.computeBoundingSphere();
  }
  function placement(p,yaw,t,forwardReach){
    const fx=Math.sin(yaw),fz=Math.cos(yaw);
    for(let n=0;n<21;n++){
      const a=(n===0?0:(n%2?1:-1)*Math.ceil(n/2)*.22),r=Math.max(8,forwardReach+4)+random()*7+(n>12?3:0);
      const dx=fx*Math.cos(a)+fz*Math.sin(a),dz=fz*Math.cos(a)-fx*Math.sin(a);
      const x=p.x+dx*r,z=p.z+dz*r,floor=reef.height(x,z),sea=beach(x,z,t);
      if(floor>sea-1.8||Math.abs(p.y-floor)>34||(reef.sandAt?.(x,z)??1)<.12)continue;
      const y=support(x,z,floor,yaw+a+(random()-.5)*.85);
      if(y===null||reef.refugeAt?.(x,y,z)||!reef.canSwim(x,y+1.22,z,.30,.38))continue;
      // A swimmer near the surface can still spot a barrel on the shelf.
      let visible=true;
      const steps=Math.ceil(Math.hypot(r,p.y-y)/.64);
      for(let k=1;k<steps;k++){
        const u=k/steps;
        if(!reef.canSwim(p.x+(x-p.x)*u,p.y+(y+.38-p.y)*u,p.z+(z-p.z)*u,.055,.10)){visible=false;break;}
      }
      if(visible){setAt(x,y,z);return true;}
    }
    return false;
  }
  function update(dt,t,p,yaw,eligible=true,forwardReach=0,bodyYaw=yaw){
    if(!(dt>0)||!p||!eligible){track=false;return claimed?growthAt(age-grewAt):1;}
    age+=dt;
    if(!claimed&&!active&&age>=next){
      // No forced spawn or fast retry when the local bed is unsuitable.
      const rolls=1+Math.floor((age-next)/ROLL_PERIOD);next+=rolls*ROLL_PERIOD;
      if(random()<1-(1-ROLL_CHANCE)**rolls)placement(p,yaw,t,forwardReach);
    }
    if(active){
      const dx=pos.x-p.x,dz=pos.z-p.z,dy=pos.y-p.y;
      tank.visible=shade.visible=motes.visible=dx*dx+dy*dy+dz*dz<108**2;
      if(!motes.visible){track=false;return 1;}
      for(let i=0;i<particles.count;i++){
        const w=(t*.68+i*.163)%1,a=i*2.399963+t*.57,far=.39+.42*w;
        particles.setXYZ(i,Math.sin(a)*far,.28+1.15*w,Math.cos(a)*far);
      }
      particles.needsUpdate=true;
      const hx=Math.sin(bodyYaw),hz=Math.cos(bodyYaw),reach=clamp(dx*hx+dz*hz,0,forwardReach);
      // A fast sailfish can cross the entire pickup zone in one slow frame.
      const vx=prev.x-p.x,vy=prev.y-p.y,vz=prev.z-p.z,d2=vx*vx+vy*vy+vz*vz;
      const u=track&&d2>.00001&&d2<6**2?clamp((dx*vx+dy*vy+dz*vz)/d2,0,1):0;
      prev.copy(p);track=true;
      if((dx-reach*hx)**2+dy*dy+(dz-reach*hz)**2<1.37**2||
          (dx-u*vx)**2+(dy-u*vy)**2+(dz-u*vz)**2<1.37**2){
        active=false;root.visible=false;claimed=true;grewAt=age;
        return 1;
      }
    }
    return claimed?growthAt(age-grewAt):1;
  }
  function reset(){age=0;next=FIRST_ROLL;active=claimed=track=false;grewAt=Infinity;root.visible=false;}
  function inspect(){return {active,claimed,age,growthAge:claimed?age-grewAt:0,pos:active?pos.toArray():null};}
  return {root,pos,update,reset,inspect};
}
