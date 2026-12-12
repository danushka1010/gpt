// One rare personal collectible per swim. The spill is an arcade power-up.
// Spawn and growth timers use active swim time, never the lobby or pause clock.
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
export const BARREL_GROWTH_SECONDS=92,MAX_FISH_GROWTH=1.75;
export function growthAt(age){
  const u=clamp(age/BARREL_GROWTH_SECONDS,0,1);
  return 1+(MAX_FISH_GROWTH-1)*(1-(1-u)**2);
}
export function makeGrowthBarrel(T,scene,reef,random=Math.random){
  const root=new T.Group(),tank=new T.Group(),pos=new T.Vector3();
  root.name="Редкая бочка";root.visible=false;root.add(tank);scene.add(root);
  const mat=(color,metalness,roughness)=>new T.MeshStandardMaterial({color,metalness,roughness});
  const steel=mat(0x42672e,.48,.67),end=mat(0x314223,.61,.72),rim=mat(0x565b40,.51,.53);
  const rust=mat(0x724629,.08,.95),label=mat(0xd9c253,.10,.61),warning=mat(0x252b19,.11,.72);
  const leak=new T.MeshBasicMaterial({color:0x97eb60,transparent:true,depthWrite:false,opacity:.58,blending:T.AdditiveBlending});
  function mesh(g,m,x=0,y=0,z=0,owner=tank){const o=new T.Mesh(g,m);o.position.set(x,y,z);owner.add(o);return o;}
  mesh(new T.LatheGeometry([[0,-.465],[.308,-.465],[.332,-.43],[.345,-.32],[.339,-.294],[.339,-.282],[.352,-.263],[.345,-.247],[.345,.247],[.352,.264],[.339,.285],[.344,.32],[.332,.429],[.307,.463],[0,.464]].map(p=>new T.Vector2(...p)),48),steel);
  for(const y of [-.456,-.263,.263,.451]){
    const r=y===.263||y===-.263?.346:.320;
    mesh(new T.TorusGeometry(r,.018,7,48),rim,0,y).rotation.x=Math.PI/2;
  }
  mesh(new T.CylinderGeometry(.31,.31,.012,48),end,0,.455);
  mesh(new T.CylinderGeometry(.079,.079,.027,18),rim,-.128,.475,.104);
  mesh(new T.CylinderGeometry(.048,.048,.021,10),end,.147,.475,-.116);
  const dummy=new T.Object3D(),patina=new T.InstancedMesh(new T.PlaneGeometry(1,1),rust,25);
  tank.add(patina);
  for(let n=0;n<25;n++){
    const a=n*2.39996323,y=.40*Math.sin(n*14.277),span=.018+.065*(.5+.5*Math.sin(n*71.3));
    dummy.position.set(.347*Math.sin(a),y,.347*Math.cos(a));
    dummy.rotation.set(0,a,0);dummy.rotateZ(.43*Math.sin(n*17.21));
    dummy.scale.set(span,.013+.026*(.5+.5*Math.cos(n*4.1)),1);
    dummy.updateMatrix();patina.setMatrixAt(n,dummy.matrix);
  }
  patina.instanceMatrix.needsUpdate=true;
  for(const face of [0,Math.PI]){
    const sign=face? -1:1,pad=new T.Group();pad.position.set(0,.035,.349*sign);pad.rotation.y=face;tank.add(pad);
    mesh(new T.CircleGeometry(.171,30),label,0,0,0,pad);
    mesh(new T.CircleGeometry(.021,18),warning,0,0,.0015,pad);
    for(let i=0;i<3;i++){
      const m=mesh(new T.RingGeometry(.052,.13,14,1,i*2*Math.PI/3+.39,Math.PI/3),warning,0,0,.002,pad);
      m.name="Игровой знак";
    }
  }
  const motes=new T.InstancedMesh(new T.IcosahedronGeometry(.043,0),leak,14);
  motes.name="Свечение бочки";motes.frustumCulled=false;root.add(motes);
  dummy.rotation.set(0,0,0);
  let age=0,next=16,active=false,claimed=false,phase=0,grewAt=Infinity;
  const beach=(x,z,t)=>reef.surface?.(x,z,t)??0;
  function setAt(x,y,z){
    pos.set(x,y,z);root.position.copy(pos);root.visible=active=true;
    phase=random()*Math.PI*2;
  }
  function placement(p,yaw,t){
    const fx=Math.sin(yaw),fz=Math.cos(yaw);
    for(let n=0;n<21;n++){
      const a=(n===0?0:(n%2?1:-1)*Math.ceil(n/2)*.22),r=8+random()*7+(n>12?3:0);
      const dx=fx*Math.cos(a)+fz*Math.sin(a),dz=fz*Math.cos(a)-fx*Math.sin(a);
      const x=p.x+dx*r,z=p.z+dz*r,floor=reef.height(x,z),sea=beach(x,z,t);
      const y=Math.max(floor+.66,Math.min(sea-1.05,p.y-.9));
      if(y>sea-.64||Math.abs(p.y-y)>8||!reef.canSwim(x,y,z,.30,.38)||reef.refugeAt?.(x,y,z))continue;
      // A short, shallow-water line from the diver prevents a spawn under an overhang.
      let visible=true;
      for(let k=1;k<=5;k++){
        const u=k/6;
        if(!reef.canSwim(p.x+(x-p.x)*u,p.y+(y-p.y)*u,p.z+(z-p.z)*u,.055,.16)){visible=false;break;}
      }
      if(visible){setAt(x,y,z);return true;}
    }
    return false;
  }
  function update(dt,t,p,yaw,eligible=true,forwardReach=0,bodyYaw=yaw){
    if(!(dt>0)||!p)return 1;
    if(!eligible)return claimed?growthAt(age-grewAt):1;
    age+=dt;
    if(!claimed&&!active&&age>=next){
      // Sparse rolls; one assisted roll after 52 seconds prevents a poor
      // random streak from making the first two minutes uneventful.
      const tryNow=age>=52||random()<.12;next=age>=52?age+2.5:Math.min(52,age+7.5);
      if(tryNow)placement(p,yaw,t);
    }
    if(active){
      tank.rotation.set(.18+.033*Math.sin(t*1.8+phase),phase+.038*Math.sin(t*.86),-.19+.07*Math.cos(t*1.05+phase));
      for(let i=0;i<motes.count;i++){
        const w=(t*.68+i*.163)%1,a=i*2.399963+t*.57,far=.39+.42*w;
        dummy.position.set(Math.sin(a)*far,.28+1.15*w,Math.cos(a)*far);
        dummy.scale.setScalar((.62+.32*Math.sin(Math.PI*w))*(.72+i%4*.17));dummy.updateMatrix();
        motes.setMatrixAt(i,dummy.matrix);
      }
      motes.instanceMatrix.needsUpdate=true;
      const dx=pos.x-p.x,dz=pos.z-p.z,dy=pos.y-p.y;
      const hx=Math.sin(bodyYaw),hz=Math.cos(bodyYaw),reach=clamp(dx*hx+dz*hz,0,forwardReach);
      if((dx-reach*hx)**2+dy*dy+(dz-reach*hz)**2<1.37**2){
        active=false;root.visible=false;claimed=true;grewAt=age;
        return 1;
      }
    }
    return claimed?growthAt(age-grewAt):1;
  }
  function reset(){age=0;next=16;active=claimed=false;grewAt=Infinity;root.visible=false;}
  function inspect(){return {active,claimed,age,growthAge:claimed?age-grewAt:0,pos:active?pos.toArray():null};}
  return {root,pos,update,reset,inspect};
}
