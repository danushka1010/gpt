// A short, seeded lobby encounter. Both clients run the choreography against
// their displayed fish. Only the target's game applies any damage.
import {makeFish} from './fish.mjs?v=39';

const {sin,cos,min,max,atan2,hypot,abs,PI,exp}=Math;
const clamp=(x,l=0,h=1)=>max(l,min(h,x));
const smooth=x=>{x=clamp(x);return x*x*(3-2*x);};
const phase=x=>atan2(sin(x),cos(x));
const valid=p=>p&&Number.isFinite(p.x)&&Number.isFinite(p.y)&&Number.isFinite(p.z);
// Offsets of the solid trunk, excluding the flexible tail lobes.
// [nose, tail, contact radius] in metres, +Z facing forward.
const trunks={4:[1.24,.65,.43],8:[1.44,1.1,.65],9:[2.52,1.84,.88],11:[1.02,.69,.112],12:[.117,.08,.045]};
const offsets=[0,.34,-.34,.66,-.66,1.12,-1.12,1.66,-1.66,2.22,-2.22,PI];

export function makeSharkPack(T,scene,reef){
  const school=[],v=()=>new T.Vector3(),last=v(),motion=v(),velocity=v(),focus=v(),aim=v(),step=v(),jaw=v(),forward=v(),normal=v();
  const axis=v(),point=v();
  let active=false,age=0,bites=0,clock=0,lastBite=-2,nose=0,tail=0;
  function nearest(pos,target){
    if(!nose)return target;
    const u=clamp(point.subVectors(pos,target).dot(axis),-tail,nose);
    return point.copy(target).addScaledVector(axis,u);
  }
  const sea=(x,z)=>reef.surface?.(x,z,clock)??0;
  function free(x,y,z,gap=.28){
    return y<sea(x,z)-.11&&(reef.canSwim?reef.canSwim(x,y,z,.2,gap):y>reef.height(x,z)+gap)
      && !reef.refugeAt?.(x,y,z);
  }
  function ray(p,yaw,tilt,d){
    const r=d*cos(tilt);
    return free(p.x+r*sin(yaw),p.y+d*sin(tilt),p.z+r*cos(yaw));
  }
  function allocate(){
    if(school.length)return;
    for(let i=0;i<3;i++){
      const actor=makeFish(T,4),root=actor.root,scale=[.73,.68,.76][i];
      root.name='Стая · чернопёрая акула '+(i+1);
      root.visible=false;root.scale.setScalar(scale);
      root.traverse(node=>{
        if(!node.material)return;
        node.material.color.setHex([0xb4cbd9,0xaac7cb,0xc0c9d0][i]);
        node.material.transparent=true;
      });
      scene.add(root);
      school.push({actor,root,i,p:root.position,scale,launch:1.2+i*1.42,state:'idle'});
    }
  }
  // Find three separated bearings in open water. Prefer a direct route;
  // an obstacle never becomes a shortcut to the fish on its other side.
  function spawn(s,target,angle,side){
    let best=-Infinity;
    for(const r of [10+s.i*.8,6.6,13.4,4.7]){
      for(const offset of offsets){
        const a=angle+offset*side,x=target.x+sin(a)*r,z=target.z+cos(a)*r;
        const floor=reef.height(x,z),top=sea(x,z)-.85;
        if(top<floor+.85)continue;
        const y=clamp(target.y+[-.65,.64,-1.14][s.i],floor+.85,top);
        step.set(x,y,z);
        if(!free(x,y,z)||school.some(b=>b.root.visible&&b.p.distanceToSquared(step)<12))continue;
        const face=a+PI,pitch=atan2(target.y-y,r);
        if(!ray(step,face,pitch,1.6)||!ray(step,a,0,1.3))continue;
        let direct=true;
        for(let d=1;d<r-.4;d+=.67){
          if(!free(x-d*sin(a),y+(target.y-y)*d/r,z-d*cos(a))){direct=false;break;}
        }
        const score=(direct?12:0)-abs(offset)*.8-abs(y-target.y)*.42-abs(10-r)*.19;
        if(score>best){best=score;s.p.copy(step);s.yaw=face;s.pitch=pitch;}
        if(score>10.4)break;
      }
      if(best>7)break;
    }
    if(!Number.isFinite(best))return false;
    Object.assign(s,{side,hit:false,retreat:-1,speed:2.25,bank:0,opening:0,turn:0,stuck:0,state:'circle'});
    s.root.rotation.set(-s.pitch,s.yaw,0,'YXZ');s.root.visible=true;
    for(const child of s.root.children)child.material.opacity=0;
    return true;
  }
  function clear(){
    active=false;age=bites=0;lastBite=-2;
    for(const s of school){s.root.visible=false;s.state='idle';s.hit=false;}
  }
  function start(target,seed=1,time=0){
    clear();
    if(!valid(target))return false;
    allocate();clock=Number.isFinite(time)?time:0;
    last.copy(target);velocity.set(0,0,0);
    const key=Math.imul(seed|0,0x9e3779b1)>>>0,side=key&1?1:-1;
    for(const s of school){
      const angle=2*PI*(key/4294967296+s.i/3);
      if(spawn(s,target,angle,side))active=true;
    }
    return active;
  }
  function peel(s){
    if(s.retreat>=0)return;
    s.retreat=age;s.state='leave';s.exit=s.yaw+s.side*(s.hit?1.88:1.02);
    if(s.hit)s.speed=1.15;
  }
  function swim(s,dt,target,wet,radius,onBite){
    const p=s.p,d=p.distanceTo(target),t=age-s.launch;
    const range=nose?p.distanceTo(nearest(p,target)):d;
    if(t>2.65||d>44||s.stuck>.78)peel(s);
    const leaving=s.retreat>=0,away=age-s.retreat;
    if(leaving&&away>2.75){s.root.visible=false;s.state='idle';return;}
    let yaw,pitch,speed,open=.04,rate=2.4;
    if(leaving){
      yaw=s.exit+s.side*.13*away;pitch=-.06+.13*sin(away+s.i);
      speed=1.2+5.7*smooth(away/.8);rate=4.35;
    }else{
      // Circle with lopsided depth and cadence, turn in, then accelerate.
      // Lead falls off near the snout so a late sidestep really can evade.
      const wind=smooth((t+.65)/.6),charge=t>=0;
      s.state=charge?'charge':wind>0?'windup':'circle';
      aim.copy(target).addScaledVector(velocity,clamp((d-1.3)*.078,0,.48));
      aim.y=min(sea(target.x,target.z)-.22,aim.y+.10+(1-wind)*.73*sin(age*1.1+s.i*2.37));
      const dx=aim.x-p.x,dz=aim.z-p.z;
      const arc=clamp(1.33+(7.6-d)*.19,.09,2.35);
      yaw=atan2(dx,dz)+s.side*arc*(1-wind);
      pitch=atan2(aim.y-p.y,hypot(dx,dz));
      speed=charge?clamp(7.8+(d-4)*.54+velocity.length()*.36,5.2,13.5)
        :clamp(2.3+.68*(d-8)-wind*.96,1.3,10.4);
      rate=charge?3.3:wind>0?3.88:2.05;
      open=.042+.19*wind+.75*smooth((5.2-range)/2.94)*wind;
      if(charge&&d<3.7&&abs(phase(yaw-s.yaw))>1.72)peel(s);
    }
    pitch=clamp(pitch,-.92,.92);
    // Sight beyond the nose and steer around shelves before the body
    // reaches them. A second, shorter probe guards the actual substep.
    const length=1.8*s.scale,probe=length+.42+s.speed*.28;
    if(!ray(p,s.yaw,s.pitch,probe)||!ray(p,s.yaw,s.pitch,length+.34)){
      let best=Infinity,az=yaw,el=pitch;
      for(const a of offsets)for(const b of [pitch,.53,-.49,.02]){
        const candidate=s.yaw+a*s.side,cost=abs(a)*.67+abs(b-s.pitch)*.6+abs(phase(yaw-candidate))*.43;
        if(cost>=best||!ray(p,candidate,b,probe)||!ray(p,candidate,b,length))continue;
        best=cost;az=candidate;el=b;
      }
      yaw=az;pitch=el;rate=max(3.4,rate);speed=min(3.15,speed);
    }
    s.turn=clamp(phase(yaw-s.yaw)*7.6,-rate,rate);
    const a=s.yaw+s.turn*dt,b=s.pitch+clamp((pitch-s.pitch)*8,-2.35,2.35)*dt;
    s.speed+=(speed-s.speed)*(1-exp(-dt*6.5));
    forward.set(sin(a)*cos(b),sin(b),cos(a)*cos(b));
    step.copy(p).addScaledVector(forward,s.speed*dt);
    // Glance off the target rather than slicing straight through it, even
    // when it turns into a shark. The long axis and narrow flank have
    // different clearances; the mouth still reaches the near surface.
    const body=nearest(step,target);
    if(step.distanceToSquared(body)<5.76){
      normal.subVectors(step,body).normalize();
      const facing=-normal.dot(forward);
      const guard=radius+.065+s.scale*(.29+1.02*facing*facing);
      if(step.distanceToSquared(body)<guard*guard){
        if(normal.lengthSq()<.1)normal.set(s.side*cos(a),0,-s.side*sin(a));
        step.copy(body).addScaledVector(normal,guard);
      }
    }
    if(free(step.x,step.y,step.z)&&ray(step,a,b,length)&&ray(step,a,b,length*.52)&&ray(step,a,b,-1.45*s.scale)){
      s.yaw=a;s.pitch=b;p.copy(step);s.stuck=0;
    }else{
      s.stuck+=dt;s.speed*=exp(-11*dt);
      if(ray(p,a,b,length)&&ray(p,a,b,-1.45*s.scale)){s.yaw=a;s.pitch=b;}
      else s.turn=0;
      return;
    }
    s.bank+=(-clamp(s.turn*.145,-.52,.52)-s.bank)*(1-exp(-dt*7.4));
    s.opening+=(open-s.opening)*(1-exp(-dt*(open>s.opening?15:27)));
    if(s.state!=='charge'||!wet||age-lastBite<.52||range>3.2)return;
    jaw.copy(p).addScaledVector(forward,1.62*s.scale);
    jaw.y-=.10*s.scale;
    const impact=nearest(jaw,target);
    if(jaw.distanceToSquared(impact)>radius*radius||!free(jaw.x,jaw.y,jaw.z,.14))return;
    step.copy(jaw).lerp(impact,.5);
    if(!free(step.x,step.y,step.z,.10))return;
    s.hit=true;peel(s);bites++;lastBite=age;
    onBite?.({position:jaw.clone(),yaw:s.yaw,damage:5,index:s.i});
  }
  function update(dt,time,{target,alive=true,onBite,species=0,heading,pitch=0}={}){
    if(!active)return;
    if(!alive||!valid(target)){clear();return;}
    if(!(dt>0)||!Number.isFinite(dt))return;
    dt=min(.12,dt);clock=Number.isFinite(time)?time:clock+dt;
    motion.subVectors(target,last);
    if(motion.lengthSq()>16){last.copy(target);motion.set(0,0,0);velocity.set(0,0,0);}
    velocity.lerp(step.copy(motion).multiplyScalar(1/dt).clampLength(0,20),1-exp(-dt*11));
    const wet=target.y<sea(target.x,target.z)-.13&&!reef.refugeAt?.(target.x,target.y,target.z);
    const trunk=trunks[species],radius=trunk?trunk[2]:species===5?.58:.43;
    nose=tail=0;
    if(trunk&&Number.isFinite(heading)&&Number.isFinite(pitch)){
      nose=trunk[0];tail=trunk[1];
      axis.set(sin(heading)*cos(pitch),sin(pitch),cos(heading)*cos(pitch));
    }
    const n=Math.ceil(dt*48);
    for(let j=0;j<n;j++){
      age+=dt/n;focus.copy(last).addScaledVector(motion,(j+1)/n);
      for(const s of school)if(s.root.visible)swim(s,dt/n,focus,wet,radius,onBite);
    }
    last.copy(target);
    for(const s of school)if(s.root.visible){
      const alpha=smooth(age/.54)*(s.retreat<0?1:1-smooth((age-s.retreat-1.7)/1.05));
      for(const child of s.root.children)child.material.opacity=alpha;
      s.root.rotation.set(-s.pitch,s.yaw,s.bank,'YXZ');
      s.actor.update(dt,s.speed,clock,{turn:s.turn,pitch:s.pitch,bite:s.opening});
    }
    active=school.some(s=>s.root.visible);
  }
  function inspect(){
    return {active,age,bites,count:school.filter(s=>s.root.visible).length,
      sharks:school.map(s=>({state:s.state,visible:s.root.visible,hit:!!s.hit,position:s.p.toArray(),
        yaw:s.yaw,pitch:s.pitch,bank:s.bank,speed:s.speed,jaw:s.opening}))};
  }
  function dispose(){clear();for(const s of school)s.actor.dispose();school.length=0;}
  return {start,update,clear,inspect,dispose};
}
