// One rare personal collectible per swim. The spill is an arcade power-up.
// Spawn and growth timers use active swim time, never the lobby or pause clock.
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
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
  const w=512,h=224,pixels=new Uint8Array(w*h*4),grain=new Float32Array(w*h);
  let seed=739405;
  for(let i=0;i<grain.length;i++)grain[i]=(seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296;
  function noise(x,y,s){
    const a=x/s,b=y/s,i=a|0,j=b|0,k=(i+1)%(w/s),u=a-i,v=b-j;
    const lo=j*w,hi=lo+w;
    return (grain[lo+i]*(1-u)+grain[lo+k]*u)*(1-v)+(grain[hi+i]*(1-u)+grain[hi+k]*u)*v;
  }
  for(let y=0;y<h;y++){
    const v=Math.abs((y+.5)/h-.5)*.93;
    const seam=Math.exp(-55*Math.min(Math.abs(v-.263),Math.abs(v-.448)));
    for(let x=0;x<w;x++){
      const i=x+y*w,p=i*4,d=grain[i]-.5;
      const fleck=noise(x,y,3.2)-.5,spot=noise(x,y,8)-.5,stain=noise(x,y,32)-.5;
      const oxide=clamp((stain*.52+spot*.58+fleck*.39+d*.28+seam*.32-.28)*9,0,1);
      const light=stain*34+spot*20+fleck*17+d*39+seam*24;
      pixels[p]=74+light+oxide*(66+fleck*38);
      pixels[p+1]=119+light-oxide*51;
      pixels[p+2]=57+light*.72-oxide*24;
      pixels[p+3]=255;
    }
  }
  const map=new T.DataTexture(pixels,w,h,T.RGBAFormat);
  map.colorSpace=T.SRGBColorSpace;map.wrapS=T.RepeatWrapping;
  map.magFilter=T.LinearFilter;map.minFilter=T.LinearMipmapLinearFilter;
  map.generateMipmaps=true;map.needsUpdate=true;return map;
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
  const steel=mat(0xffffff,.38,.67),end=mat(0xb0af9b,.51,.72),rim=mat(0x565b40,.51,.53);
  steel.map=steel.bumpMap=end.map=enamel(T);steel.bumpScale=.002;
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
