import {createUI} from "./ui.mjs";
import {makeLobby,SwimmerTimeline} from "./net.mjs";

const T=globalThis.THREE;
const canvas=document.getElementById("scene");
const KEY="quiet-reef.settings.v1";
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const lerp=(a,b,t)=>a+(b-a)*t;
const easing=(lambda,dt)=>1-Math.exp(-lambda*dt);
const turn=(a,b,w)=>a+Math.atan2(Math.sin(b-a),Math.cos(b-a))*w;
const unitAngle=x=>Math.atan2(Math.sin(x),Math.cos(x));
let options={fish:0,sound:false,economy:false};
try{const o=JSON.parse(localStorage.getItem(KEY)||"{}");if(Number.isInteger(o.fish))options.fish=clamp(o.fish,0,3);options.sound=o.sound===true;options.economy=o.economy===true;}catch{}
const saveOptions=()=>{try{localStorage.setItem(KEY,JSON.stringify(options));}catch{}};
let mode="loading", renderer, scene, camera, reef;
let selectFish=()=>{}, start=()=>{}, goHome=()=>{}, toggleQuality=()=>{}, toggleAudio=()=>{};
let roomLive=false, inRoom=false, roomCollect=new Set(), beaconComplete=false;
let keys=new Set(), player, remotePose=null, timeline=new SwimmerTimeline(), shellCollect=new Set(), actorStatus=()=>{};
const lobby=makeLobby({
  onLobby:(state)=>ui.setLobby(state),
  onPresence:(on)=>{roomLive=on;timeline.reset();remotePose=null;if(on&&inRoom)lobby.sync(shellCollect);actorStatus();},
  onRemote:(p,t)=>{remotePose=p;timeline.push(p,t);},
  onCollect:(id)=>{roomCollect.add(id);if(inRoom)shellCollect.add(id);actorStatus();},
  onSync:(ids)=>{for(const id of ids)roomCollect.add(id);if(inRoom)for(const id of ids)shellCollect.add(id);actorStatus();},
  onBeacon:(id)=>{if(id===200&&inRoom&&!beaconComplete){beaconComplete=true;ui.notify("Маяки зажглись. Риф ответил!");actorStatus();}}
});
function switchView(next){mode=next;keys.clear();ui.setView(next);actorStatus();}
const ui=createUI({
  onStart:()=>start(false),
  onOpenLobby:()=>switchView("lobby"),
  onSpecies:(i)=>selectFish(i),
  onCreate:()=>{roomCollect.clear();lobby.create();},
  onJoin:(code)=>{roomCollect.clear();lobby.join(code);},
  onEnter:()=>{if(lobby.isUp())start(true);},
  onLeave:()=>{lobby.leave();switchView("title");},
  onPause:()=>switchView("pause"),
  onResume:()=>switchView("play"),
  onMenu:()=>goHome(),
  onQuality:()=>toggleQuality(),
  onSound:()=>toggleAudio(),
  onTouch:(key,on)=>on?keys.add(key):keys.delete(key)
});
if(ui.setView)ui.setView("loading");
const fail=(message,error)=>{console.error(error);if(ui.fatal)ui.fatal(message);else ui.notify(message);};
let audio, air, pulseFilter=null;
function wakeSound(){
  if(!options.sound){if(air&&audio)air.gain.setTargetAtTime(0,audio.currentTime,.09);return;}
  try{
    if(!audio){
      audio=new (window.AudioContext||window.webkitAudioContext)();
      const len=audio.sampleRate*3, buf=audio.createBuffer(1,len,audio.sampleRate), data=buf.getChannelData(0);
      let brown=0, slow=0;
      for(let i=0;i<len;i++){brown=.93*brown+(Math.random()-.5)*.19;slow=.996*slow+brown*.004;data[i]=(brown*.18+slow*3)*(Math.sin(Math.PI*i/len)**.38);}
      const src=audio.createBufferSource();src.buffer=buf;src.loop=true;
      pulseFilter=audio.createBiquadFilter();pulseFilter.type="lowpass";pulseFilter.frequency.value=170;
      air=audio.createGain();air.gain.value=0;
      src.connect(pulseFilter);pulseFilter.connect(air);air.connect(audio.destination);src.start();
    }
    audio.resume().catch(()=>{});air.gain.setTargetAtTime(.68,audio.currentTime,.22);
  }catch{}
}
function chime(complete=false){
  if(!options.sound||!audio||audio.state!=="running")return;
  for(const [i,note] of (complete?[392,523.25,659.25,783.99]:[523.25,783.99,1046.50]).entries()){
    const t=audio.currentTime+i*(complete?.17:.09),osc=audio.createOscillator(),gain=audio.createGain();
    osc.type="sine";osc.frequency.value=note;gain.gain.setValueAtTime(.001,t);gain.gain.exponentialRampToValueAtTime(complete?.046:.036,t+.035);gain.gain.exponentialRampToValueAtTime(.001,t+.34);osc.connect(gain);gain.connect(audio.destination);osc.start(t);osc.stop(t+.37);
  }
}
async function setup(){
  if(!T||!canvas)throw Error("missing 3D runtime/canvas");
  const [{createReef},{makeFish,makeSchoolFish,prewarmFish,FISH_SPECIES}]=await Promise.all([import("./reef.mjs"),import("./fish.mjs")]);
  renderer=new T.WebGLRenderer({canvas,antialias:true,powerPreference:"high-performance",alpha:false});
  if(!renderer.capabilities.isWebGL2)throw Error("WebGL2 unavailable");
  renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.15;
  scene=new T.Scene();camera=new T.PerspectiveCamera(49,1,.07,175);
  reef=createReef(T,scene);
  if(!scene.background)scene.background=new T.Color(0x195263);
  const v=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
  const p=v(), velocity=v(), vf=v(),side=v(),diff=v(),dir=v(),right=v(),wantedCam=v(), camLook=v(), baseLook=v(), goalLook=v(), lastPosition=v(), q=v();
  const fishStage=v(0,-4.45,-18), cameraMouse={yaw:0,pitch:.07,length:3.55};
  const defaultSpawn=v(0,-4.60,-18);
  let fish=null, other=null, otherSpecies=-1, heading=0, pitch=0, roll=0, speed=0, turnRate=0, tick=0, previous=0, stageTime=0;
  let playTime=0, statusTime=0, netTime=0, snapCamera=true, targetedMarker=-1,lastStats="", alignment=0, beaconLock=false;
  const markerRoot=new T.Group();scene.add(markerRoot);
  const isFree=(x,y,z)=>Math.hypot(x,z)<44&&y<-.66&&y>reef.height(x,z)+.66&&reef.canSwim(x,y,z);
  function safePoint(x,y,z,preferred=1){
    if(isFree(x,y,z))return v(x,y,z);
    for(let j=0;j<=7;j++){
      const r=j*preferred;
      for(let i=0;i<10;i++){
        const a=i*Math.PI/5,px=x+Math.cos(a)*r,pz=z+Math.sin(a)*r;
        if(Math.hypot(px,pz)>43)continue;
        const floor=reef.height(px,pz);
        for(const py of [y,clamp(y,floor+1.05,-.83),floor+1.45,floor+2.70,-4.3,-8.0]){
          if(isFree(px,py,pz))return v(px,py,pz);
        }
      }
    }
    return null;
  }
  const markers=[{x:0,y:-5.2,z:-11,label:"Вход в лагуну"},{x:-8,y:-8.2,z:-5,label:"Сад актиний"},{x:9,y:-7.2,z:-1,label:"Бирюзовая отмель"},
    {x:-19,y:-10,z:7,label:"Голубая стена"},{x:15,y:-11,z:11,label:"Коралловый гребень"},{x:25,y:-8.5,z:20,label:"Восточная заводь"},{x:-31,y:-9.5,z:-12,label:"Сад губок"},
    {x:-17,y:-13,z:23,label:"Солнечный грот"},{x:24,y:-6,z:-11,label:"Песчаный язык"},{x:4,y:-10,z:29,label:"Северный склон"},{x:-18,y:-6.5,z:-24,label:"Риф у входа"},
    {x:12,y:-11,z:-23,label:"Розовая банка"},{x:-29,y:-9,z:19,label:"Укрытие крылаток"},{x:26,y:-11,z:-1,label:"Жемчужный залив"}];
  const preferred=Array.isArray(reef.sites)?reef.sites.filter(x=>x&&Number.isFinite(x.x)&&Number.isFinite(x.y)&&Number.isFinite(x.z)):[];
  for(let i=0;i<Math.min(preferred.length,5);i++)markers[4+i]=preferred[i];
  const glowCanvas=document.createElement("canvas");glowCanvas.width=glowCanvas.height=64;
  const g=glowCanvas.getContext("2d"),ramp=g.createRadialGradient(32,32,0,32,32,31);
  ramp.addColorStop(0,"rgba(221,255,245,0.87)");ramp.addColorStop(.23,"rgba(121,249,211,0.59)");ramp.addColorStop(.63,"rgba(62,210,180,0.12)");ramp.addColorStop(1,"rgba(0,140,125,0)");
  g.fillStyle=ramp;g.fillRect(0,0,64,64);
  const haloMap=new T.CanvasTexture(glowCanvas);haloMap.colorSpace=T.SRGBColorSpace;
  const shellGeom=new T.SphereGeometry(.34,18,10), pearlGeom=new T.SphereGeometry(.17,16,10);
  const pearlMat=new T.MeshStandardMaterial({color:0xffe9b8,emissive:0xf0b478,emissiveIntensity:1.2,roughness:.24});
  const shellMat=new T.MeshStandardMaterial({color:0x8df7dd,emissive:0x22caa6,emissiveIntensity:.31,roughness:.38,metalness:.21});
  const markerPoints=[];
  for(const m of markers){
    const at=safePoint(m.x,m.y,m.z,1.3);
    if(!at)continue;
    const root=new T.Group(),shell=new T.Mesh(shellGeom,shellMat),pearl=new T.Mesh(pearlGeom,pearlMat);
    shell.scale.set(1.24,.33,.90);shell.rotation.x=-.28;pearl.position.y=.12;
    const glow=new T.Sprite(new T.SpriteMaterial({map:haloMap,transparent:true,opacity:.62,blending:T.AdditiveBlending,depthWrite:false}));
    glow.scale.set(2.25,2.25,1);root.add(shell,pearl,glow);root.position.copy(at);markerRoot.add(root);
    markerPoints.push({root,glow,at,label:String(m.label||"Мерцающий гребень")});
  }
  const beaconRoot=new T.Group();scene.add(beaconRoot);
  const beacons=[];
  const peerFlagCanvas=document.createElement("canvas");
  peerFlagCanvas.width=160;peerFlagCanvas.height=48;
  const pc=peerFlagCanvas.getContext("2d");
  pc.fillStyle="rgba(4,35,46,0.88)";pc.beginPath();pc.roundRect(12,2,136,41,18);pc.fill();
  pc.lineWidth=1.8;pc.strokeStyle="#78dfdc";pc.stroke();
  pc.font="600 22px system-ui";pc.textAlign="center";pc.textBaseline="middle";pc.fillStyle="#ecfff8";pc.fillText("Друг",80,22);
  const peerTex=new T.CanvasTexture(peerFlagCanvas);peerTex.colorSpace=T.SRGBColorSpace;
  const peerFlag=new T.Sprite(new T.SpriteMaterial({map:peerTex,transparent:true,depthWrite:false,opacity:.94}));
  peerFlag.scale.set(1.12,.34,1);peerFlag.visible=false;scene.add(peerFlag);
  for(const x of [-3.25,3.25]){
    const at=safePoint(x,-6.8,7.0,.9);
    if(!at)continue;
    const structure=new T.Group(), energy=new T.Mesh(new T.TorusGeometry(.76,.038,8,26),new T.MeshBasicMaterial({color:0x69d9d0,transparent:true,opacity:.62}));
    energy.rotation.x=-Math.PI/2;
    const face=new T.Mesh(new T.OctahedronGeometry(.18,0),new T.MeshBasicMaterial({color:0x83f6e2}));
    structure.add(energy,face);structure.position.copy(at);beaconRoot.add(structure);beacons.push({at,structure,energy,face});
  }
  const schoolRoot=new T.Group(), school=[];scene.add(schoolRoot);
  if(makeSchoolFish){for(let i=0;i<20;i++){
    const type=i%2?1:3;
    const individual=makeSchoolFish(T,type);
    if(!individual?.root)continue;
    individual.root.scale.setScalar(.31+(i%7)*.018);schoolRoot.add(individual.root);
    school.push({individual,index:i});
  }}
  const mini=()=>innerWidth<innerHeight;
  function resize(){
    const w=Math.max(300,innerWidth),h=Math.max(260,innerHeight);
    renderer.setPixelRatio(Math.min(devicePixelRatio||1,options.economy?.74:1.35));
    renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();
    reef.setLowQuality?.(options.economy);
    for(const actor of school)actor.individual.root.visible=!options.economy||actor.index%2===0;
  }
  addEventListener("resize",resize);resize();
  function drop(item){if(item?.root)scene.remove(item.root);item?.dispose?.();}
  function pick(i){
    const species=clamp(Number(i)|0,0,3);
    options.fish=species;saveOptions();
    const old=fish, item=makeFish(T,species);fish=item;player=item;
    item.root.rotation.order="YXZ";item.root.position.copy(old?.root.position??fishStage);
    item.root.rotation.copy(old?.root.rotation??new T.Euler());
    scene.add(item.root);drop(old);
    if(ui.setSpecies)ui.setSpecies(species);
  }
  selectFish=pick;pick(options.fish);
  ui.setLobby({state:"idle",code:"",text:"Создайте комнату или введите код друга.",role:""});
  function spawn(withFriend){
    const from=(withFriend&&lobby.role()==="guest"?-1:1)*1.5;
    const at=safePoint(withFriend?from:0,defaultSpawn.y,defaultSpawn.z,.45)||defaultSpawn;
    p.copy(at);lastPosition.copy(p);velocity.set(0,0,0);heading=0;pitch=0;roll=0;speed=0;turnRate=0;cameraMouse.yaw=0;cameraMouse.pitch=.07;cameraMouse.length=3.55;snapCamera=true;
  }
  start=(withFriend)=>{
    if(withFriend&&!roomLive)return;
    wakeSound();
    inRoom=withFriend;
    if(!withFriend){lobby.leave(false);timeline.reset();remotePose=null;beaconComplete=false;roomCollect.clear();}
    shellCollect=new Set(withFriend?roomCollect:[]);
    beaconComplete=false;beaconLock=false;alignment=0;playTime=0;netTime=0;statusTime=0;lastStats="";
    spawn(withFriend);switchView("play");
    if(withFriend)lobby.sync(shellCollect);
    ui.notify(withFriend?"Ныряйте вместе. Светящиеся ракушки общие.":"Плыви за свечением. Первые ракушки прямо впереди.");
  };
  goHome=()=>{
    inRoom=false;lobby.leave();drop(other);other=null;otherSpecies=-1;
    timeline.reset();remotePose=null;stageTime=0;snapCamera=true;switchView("title");
  };
  toggleQuality=()=>{options.economy=!options.economy;resize();saveOptions();lastStats="";actorStatus();ui.notify(options.economy?"Облегчённый режим графики":"Высокое качество графики");};
  toggleAudio=()=>{options.sound=!options.sound;saveOptions();wakeSound();lastStats="";actorStatus();};
  function nearest(){
    let best=-1,d=1e10;
    for(const [i,m] of markerPoints.entries()){
      if(shellCollect.has(i))continue;
      const length=m.at.distanceToSquared(p);
      if(length<d){best=i;d=length;}
    }return best;
  }
  const arrow=["↑","↗","→","↘","↓","↙","←","↖"];
  actorStatus=()=>{
    const visibleRemote=inRoom&&roomLive&&remotePose?.active;
    let goal="Ракушки зовут с глубины";
    if(mode==="play"||mode==="pause"){
      targetedMarker=nearest();
      if(targetedMarker>=0){
        const m=markerPoints[targetedMarker],delta=m.at.clone().sub(p),r=Math.hypot(delta.x,delta.z);
        const a=unitAngle(Math.atan2(delta.x,delta.z)-cameraMouse.yaw),sideOri=((-Math.round(a/(Math.PI/4))%8)+8)%8;
        goal=`${arrow[sideOri]}  ${Math.round(delta.length())} м · ${m.label}`;
        if(r<3.4&&Math.abs(delta.y)>1.4)goal=(delta.y>0?"Поднимись выше":"Нырни глубже")+" · ракушка рядом";
      }else if(inRoom&&!beaconComplete){
        if(beacons.length===2){
          const at=beacons[0].at.clone().lerp(beacons[1].at,.5).sub(p);
          const turnBy=unitAngle(Math.atan2(at.x,at.z)-cameraMouse.yaw), idx=((-Math.round(turnBy/(Math.PI/4))%8)+8)%8;
          goal=at.length()<6?"Займите по одному кругу":`${arrow[idx]}  ${Math.round(at.length())} м · Два маяка`;
        }else goal="Ракушки собраны. Риф исследован!";
      }else{
        goal=inRoom?"Маяки зажглись. Риф исследован!":"Все ракушки собраны. Лагуна открыта.";
      }
    }
    const snapshot={depth:Math.max(0,-p.y),speed,score:shellCollect.size,total:markerPoints.length,peer:inRoom?(visibleRemote?"Друг в лагуне":roomLive?"Друг ещё в меню":"Друг отключился"):"Одиночная игра",goal,quality:options.economy?"Плавнее":"Высокое",sound:options.sound};
    const sig=JSON.stringify({...snapshot,depth:Math.round(snapshot.depth*10),speed:Math.round(snapshot.speed*10)});
    if(sig!==lastStats){lastStats=sig;ui.setStatus(snapshot);}
  };
  function positionActor(dt,time){
    const key=k=>keys.has(k), z=(key("KeyW")||key("ArrowUp")?1:0)-(key("KeyS")||key("ArrowDown")?1:0);
    const x=(key("KeyD")||key("ArrowRight")?1:0)-(key("KeyA")||key("ArrowLeft")?1:0);
    const y=(key("Space")?1:0)-(key("KeyC")||key("ControlLeft")||key("ControlRight")?1:0);
    vf.set(Math.sin(cameraMouse.yaw),0,Math.cos(cameraMouse.yaw));side.set(-vf.z,0,vf.x);
    dir.set(0,0,0).addScaledVector(vf,z).addScaledVector(side,x).addScaledVector(T.Object3D.DEFAULT_UP,y*.77);
    if(dir.lengthSq()>1)dir.normalize();
    const boost=key("ShiftLeft")||key("ShiftRight");
    dir.multiplyScalar(boost?9.1:5.3);
    velocity.lerp(dir,easing(dir.lengthSq()>0?4.85:3.65,dt));velocity.y=clamp(velocity.y,-5.1,5.1);
    lastPosition.copy(p);const step=velocity.clone().multiplyScalar(dt);
    const nx=p.x+step.x,nz=p.z+step.z,ny=p.y+step.y;
    if(isFree(nx,p.y,nz)){p.x=nx;p.z=nz;}
    else{if(isFree(nx,p.y,p.z))p.x=nx;else velocity.x*=.31;if(isFree(p.x,p.y,nz))p.z=nz;else velocity.z*=.31;}
    if(isFree(p.x,ny,p.z))p.y=ny;else velocity.y*=.27;
    speed=lerp(speed,p.distanceTo(lastPosition)/Math.max(dt,.0001),easing(11,dt));
    const hspeed=Math.hypot(velocity.x,velocity.z);
    let yawBefore=heading;
    if(hspeed>.24)heading=turn(heading,Math.atan2(velocity.x,velocity.z),easing(6.7,dt));
    else if(Math.abs(y)>.05)heading=turn(heading,cameraMouse.yaw,easing(1.7,dt));
    turnRate=lerp(turnRate,clamp(Math.atan2(Math.sin(heading-yawBefore),Math.cos(heading-yawBefore))/Math.max(dt,.002),-2.6,2.6),easing(9,dt));
    pitch=lerp(pitch,clamp(Math.atan2(velocity.y,Math.max(.9,hspeed)),-1.12,1.12),easing(6,dt));
    roll=lerp(roll,clamp(-turnRate*.135,-.38,.38),easing(7,dt));
    fish.root.rotation.set(-pitch,heading,roll,"YXZ");fish.root.position.copy(p);
    fish.update(dt,speed,time,{turn:turnRate,pitch});
    if(options.sound&&pulseFilter&&audio)pulseFilter.frequency.setTargetAtTime(154+speed*12,audio.currentTime,.28);
  }
  function tryPearls(dt){
    for(const [i,m] of markerPoints.entries()){
      if(shellCollect.has(i))continue;
      if(p.distanceToSquared(m.at)<.73){
        shellCollect.add(i);
        if(inRoom){roomCollect.add(i);lobby.collect(i);}
        const all=shellCollect.size===markerPoints.length;
        chime(all);ui.notify(all?(inRoom?"Ракушки собраны. Найдите два маяка.":"Все светящиеся ракушки найдены!"):`Ракушка найдена · ${shellCollect.size}/${markerPoints.length}`);
        actorStatus();
      }
    }
    if(!inRoom||beacons.length!==2||beaconComplete||shellCollect.size<markerPoints.length||!remotePose?.active)return;
    q.fromArray(remotePose.p);
    const both=(p.distanceToSquared(beacons[0].at)<2.1&&q.distanceToSquared(beacons[1].at)<2.4)||(p.distanceToSquared(beacons[1].at)<2.1&&q.distanceToSquared(beacons[0].at)<2.4);
    alignment=both?alignment+dt:Math.max(0,alignment-dt*2.5);
    if(alignment>.65&&!beaconLock){
      beaconLock=true;beaconComplete=true;lobby.beacon(200);chime(true);ui.notify("Маяки зажглись. Риф ответил!");actorStatus();
    }
  }
  function updateRemote(dt,t){
    peerFlag.visible=false;
    if(inRoom&&roomLive){
      const m=timeline.sample(performance.now(),dt);
      if(m?.visible){
        if(!other||otherSpecies!==m.species){
          drop(other);other=makeFish(T,m.species);otherSpecies=m.species;
          other.root.rotation.order="YXZ";scene.add(other.root);
        }
        other.root.visible=true;other.root.position.fromArray(m.p);other.root.rotation.set(-m.pitch,m.yaw,0,"YXZ");
        other.update(dt,m.speed,t,{turn:0,pitch:m.pitch});
        peerFlag.position.copy(other.root.position);peerFlag.position.y+=.87;
        peerFlag.visible=other.root.position.distanceToSquared(p)<345&&mode!=="title";
      }else if(other)other.root.visible=false;
    }else if(other)other.root.visible=false;
  }
  function drawCamera(dt,t){
    if(mode==="play"||mode==="pause"){
      const a=cameraMouse.yaw,e=cameraMouse.pitch,dist=cameraMouse.length;
      goalLook.copy(p);
      goalLook.y+=.30+Math.sin(e)*.35;goalLook.x+=Math.sin(a)*.27;goalLook.z+=Math.cos(a)*.27;
      dir.set(-Math.sin(a)*Math.cos(e)+.145*Math.cos(a),Math.sin(e),-Math.cos(a)*Math.cos(e)-.145*Math.sin(a)).normalize();
      let free=dist;
      for(let i=1;i<=9;i++){
        q.copy(goalLook).addScaledVector(dir,dist*i/9);
        if(!isFree(q.x,q.y,q.z)){free=Math.max(1.12,dist*(i-1)/9);break;}
      }
      wantedCam.copy(goalLook).addScaledVector(dir,free);wantedCam.y=clamp(wantedCam.y,reef.height(wantedCam.x,wantedCam.z)+.91,-.68);
      camera.fov=mini()?56:51;
    }else{
      const facing=.45+Math.sin(t*.53)*.28, x=mini()?2.20:2.65,z=mini()?1.23:1.70;
      const portraitScale=(mini()?clamp(.83/camera.aspect,1.10,2.10):1.0)*(options.fish===2?1.23:options.fish===3?1.10:1.0);
      fish.root.position.copy(fishStage);fish.root.position.y+=.10*Math.sin(t*1.19);
      fish.root.rotation.set(-.03, -.19+Math.sin(t*.33)*.28, .038*Math.sin(t*1.11),"YXZ");
      fish.update(dt,1.65,t,{turn:.13*Math.sin(t),pitch:0,menu:true});
      wantedCam.copy(fishStage).add(v(x*Math.cos(facing)*.9*portraitScale,.45,(z+Math.sin(facing)*.88)*portraitScale));
      baseLook.copy(fish.root.position);
      dir.subVectors(baseLook,wantedCam).normalize();
      right.crossVectors(dir,T.Object3D.DEFAULT_UP).normalize();
      goalLook.copy(baseLook).addScaledVector(right,mini()?0:-.91);
      if(mini())goalLook.y-=.34*portraitScale;
      camera.fov=mini()?55:42;
    }
    camera.updateProjectionMatrix();
    if(snapCamera||camera.position.lengthSq()===0){snapCamera=false;camera.position.copy(wantedCam);camLook.copy(goalLook);}
    else{camera.position.lerp(wantedCam,easing(mode==="play"?12.5:7,dt));camLook.lerp(goalLook,easing(12,dt));}
    camera.position.y=Math.min(camera.position.y,-.66);
    camera.lookAt(camLook);
  }
  function animateProps(t){
    markerRoot.visible=mode==="play"||mode==="pause";
    beaconRoot.visible=markerRoot.visible&&inRoom&&shellCollect.size>=markerPoints.length;
    for(const [i,m] of markerPoints.entries()){
      m.root.visible=!shellCollect.has(i);m.root.position.y=m.at.y+.18*Math.sin(t*2.2+i*1.17);
      m.root.rotation.y=t*.64+i*.82;m.glow.material.opacity=(i===targetedMarker?.72:.48)+.14*Math.sin(t*1.68+i);
    }
    for(const [i,b] of beacons.entries()){
      const charge=beaconComplete?.96:.52+Math.sin(t*2.3+i)*.14;
      b.energy.material.opacity=charge;b.energy.material.color.setHex(beaconComplete?0xffdfa7:0x69d9d0);
      b.face.rotation.y=t*1.5;b.face.position.y=.1+Math.sin(t*1.6+i)*.16;
    }
    for(const {individual:k,index:i} of school){
      const cluster=i<10?0:1, dx=cluster?-11:9,dz=cluster?9:-4,cy=cluster?-8.6:-6.25;
      const a=t*(cluster?.17:.2)+i*.268, r=3.15+(i%5)*.78;
      const px=dx+Math.sin(a)*r,pz=dz+Math.cos(a)*r;
      k.root.position.set(px,clamp(cy+.67*Math.sin(a*1.66)+.16*(i%4),reef.height(px,pz)+1.0,-1.3),pz);
      k.root.rotation.y=Math.atan2(Math.cos(a),-Math.sin(a));k.root.rotation.z=.06*Math.sin(a);
      k.update(.016,.95,t+i*.17,{});
    }
  }
  let drag=null;
  canvas.addEventListener("pointerdown",e=>{
    if(mode!=="play")return;drag={id:e.pointerId,x:e.clientX,y:e.clientY};canvas.setPointerCapture?.(e.pointerId);
  });
  canvas.addEventListener("pointermove",e=>{
    if(mode!=="play"||drag?.id!==e.pointerId)return;
    const dx=e.clientX-drag.x,dy=e.clientY-drag.y;drag.x=e.clientX;drag.y=e.clientY;
    cameraMouse.yaw-=dx*.0065;cameraMouse.pitch=clamp(cameraMouse.pitch+dy*.005,-.48,.61);
  });
  for(const n of ["pointerup","pointercancel","lostpointercapture"])canvas.addEventListener(n,()=>drag=null);
  canvas.addEventListener("wheel",e=>{if(mode==="play"){e.preventDefault();cameraMouse.length=clamp(cameraMouse.length*Math.exp(e.deltaY*.0011),1.9,7.3);}},{passive:false});
  canvas.addEventListener("contextmenu",e=>e.preventDefault());
  canvas.addEventListener("webglcontextlost",e=>{e.preventDefault();fail("Потеряна связь с видеокартой. Обнови страницу, чтобы вернуться на риф.",e);});
  addEventListener("keydown",e=>{
    if(e.target?.matches?.("input,textarea,select"))return;
    if(e.code==="Escape"&&!e.repeat){
      if(mode==="play"){e.preventDefault();switchView("pause");}
      else if(mode==="pause"){e.preventDefault();switchView("play");}
      else if(mode==="lobby"){e.preventDefault();lobby.leave();switchView("title");}
      return;
    }
    if(e.code==="F1"&&!e.repeat){e.preventDefault();toggleQuality();return;}
    if(mode==="play"){
      if(["KeyW","KeyS","KeyA","KeyD","KeyC","Space","ShiftLeft","ShiftRight","ControlLeft","ControlRight","ArrowUp","ArrowDown","ArrowLeft","ArrowRight","KeyQ","KeyE"].includes(e.code)){e.preventDefault();keys.add(e.code);}
    }
  });
  addEventListener("keyup",e=>keys.delete(e.code));addEventListener("blur",()=>{keys.clear();drag=null;});
  function render(now){
    requestAnimationFrame(render);
    if(previous&&(mode==="lobby"||mode==="pause")&&now-previous<(mode==="lobby"?95:65))return;
    const dt=previous?clamp((now-previous)*.001,.001,.050):.016;previous=now;tick+=dt;stageTime+=dt;
    if(mode==="play"){
      if(keys.has("KeyQ"))cameraMouse.yaw+=dt*1.60;
      if(keys.has("KeyE"))cameraMouse.yaw-=dt*1.60;
      playTime+=dt;positionActor(dt,tick);tryPearls(dt);
    }
    if(inRoom&&roomLive){
      netTime+=dt;
      if(netTime>=.050){netTime=0;lobby.pose({p:p.toArray(),yaw:heading,pitch,speed:mode==="play"?speed:0,species:options.fish,active:mode==="play"||mode==="pause"});}
    }
    updateRemote(dt,tick);drawCamera(dt,stageTime);reef.update(dt,tick,camera);animateProps(tick);
    statusTime+=dt;if(statusTime>.145){statusTime=0;actorStatus();}
    renderer.render(scene,camera);
  }
  switchView("title");actorStatus();drawCamera(.001,0);reef.update(.001,0,camera);animateProps(0);renderer.render(scene,camera);
  console.log("QUIET_REEF_WEB_READY pearls="+markerPoints.length+" fish="+(FISH_SPECIES?.length??4));
  if(new URLSearchParams(location.search).get("qa")==="1"){
    globalThis.reefTest={
      state:()=>({mode,score:shellCollect.size,markers:markerPoints.length,species:options.fish,peer:roomLive,position:p.toArray(),remote:other?.root.visible?other.root.position.toArray():null,keys:[...keys],speed,free:isFree(p.x,p.y,p.z+.1), floor:reef.height(p.x,p.z), triangles:renderer.info.render.triangles, seconds:playTime}),
      renderRemote:(packet)=>{remotePose=packet;timeline.push(packet,performance.now());},
      timeline:()=>timeline
    };
  }
  requestAnimationFrame(render);
  if(typeof prewarmFish==="function"){
    let i=0;
    const prewarmOne=async()=>{if(mode==="play"||i>=4)return;
      const which=i++;
      if(which!==options.fish)try{await prewarmFish(T,which);}catch{}
      if(i<4)setTimeout(prewarmOne,160);
    };
    setTimeout(prewarmOne,620);
  }
}
setup().catch(error=>fail("Риф не загрузился. Открой игру в Chrome или Edge с аппаратным ускорением.",error));
