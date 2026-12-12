import {createUI} from "./ui.mjs?v=2";
import {installOptics} from "./optics.mjs?v=2";
import {makeSplashes} from "./splash.mjs?v=2";
import {makeLobby,SwimmerTimeline} from "./net.mjs?v=2";

const T=globalThis.THREE;
const canvas=document.getElementById("scene");
const KEY="quiet-reef.settings.v1";
const WORLD_RADIUS=218, SPECIES_COUNT=5;
// cruise, burst (m/s), propulsion and coasting response, yaw response, clearance, draft
const SWIM=[
  [4.7,8.1,5.5,3.7,7.8,.43,.28],
  [5.4,9.3,4.7,3.35,7.2,.48,.30],
  [4.1,7.4,4.6,4.7,5.5,.51,.39],
  [5.1,8.7,5.1,3.7,7.2,.48,.38],
  [6.3,10.9,3.15,2.8,4.2,.69,.53],
];
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const lerp=(a,b,t)=>a+(b-a)*t;
const easing=(lambda,dt)=>1-Math.exp(-lambda*dt);
const turn=(a,b,w)=>a+Math.atan2(Math.sin(b-a),Math.cos(b-a))*w;
const unitAngle=x=>Math.atan2(Math.sin(x),Math.cos(x));
let options={fish:0,sound:false,economy:false};
try{const o=JSON.parse(localStorage.getItem(KEY)||"{}");if(Number.isInteger(o.fish))options.fish=clamp(o.fish,0,SPECIES_COUNT-1);options.sound=o.sound===true;options.economy=o.economy===true;}catch{}
const saveOptions=()=>{try{localStorage.setItem(KEY,JSON.stringify(options));}catch{}};
let mode="loading", renderer, scene, camera, reef;
let selectFish=()=>{}, start=()=>{}, goHome=()=>{}, toggleQuality=()=>{}, toggleAudio=()=>{};
let roomLive=false, inRoom=false;
let keys=new Set(), remotePose=null, timeline=new SwimmerTimeline(), actorStatus=()=>{};
const lobby=makeLobby({
  onLobby:(state)=>ui.setLobby(state),
  onPresence:(on)=>{roomLive=on;timeline.reset();remotePose=null;actorStatus();},
  onRemote:(p,t)=>{remotePose=p;timeline.push(p,t);}
});
function switchView(next){mode=next;keys.clear();if(next!=="play"&&document.pointerLockElement===canvas)document.exitPointerLock?.();ui.setView(next);actorStatus();}
const ui=createUI({
  onStart:()=>start(false),
  onOpenLobby:()=>switchView("lobby"),
  onSpecies:(i)=>selectFish(i),
  onCreate:()=>lobby.create(),
  onJoin:code=>lobby.join(code),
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
function splashSound(strength=1){
  if(!options.sound||!audio||audio.state!=="running")return;
  const duration=.39,n=Math.floor(audio.sampleRate*duration),buf=audio.createBuffer(1,n,audio.sampleRate),a=buf.getChannelData(0);
  let prev=0,low=0;
  for(let i=0;i<n;i++){
    const w=Math.random()*2-1,t=i/audio.sampleRate;
    prev=prev*.33+w*.67;low=.91*low+.09*prev;
    a[i]=(prev-low*.60)*Math.min(1,t/.009)*(Math.exp(-t*14)+.24*Math.exp(-t*5));
  }
  const src=audio.createBufferSource(),f=audio.createBiquadFilter(),g=audio.createGain();
  src.buffer=buf;f.type="lowpass";f.frequency.value=1450;g.gain.value=strength*.27;src.connect(f);f.connect(g);g.connect(audio.destination);src.start();
}
async function setup(){
  if(!T||!canvas)throw Error("missing 3D runtime/canvas");
  const [{createReef},{makeFish,makeSchoolFish,prewarmFish,FISH_SPECIES}]=await Promise.all([import("./reef.mjs?v=2"),import("./fish.mjs?v=2")]);
  renderer=new T.WebGLRenderer({canvas,antialias:true,powerPreference:"high-performance",alpha:false});
  if(!renderer.capabilities.isWebGL2)throw Error("WebGL2 unavailable");
  renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.15;
  scene=new T.Scene();camera=new T.PerspectiveCamera(49,1,.08,310);
  reef=createReef(T,scene);
  installOptics(T,scene,reef);
  const splashes=makeSplashes(T,scene);
  if(!scene.background)scene.background=new T.Color(0x195263);
  const v=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
  const p=v(), velocity=v(), vf=v(),side=v(),dir=v(),steer=v(),right=v(),wantedCam=v(),camLook=v(),baseLook=v(),goalLook=v(),lastPosition=v(),q=v();
  const fishStage=v(0,-4.45,-18), cameraMouse={yaw:0,pitch:.015,length:3.55};
  const defaultSpawn=v(0,-4.60,-18);
  let fish=null,other=null,otherSpecies=-1,heading=0,pitch=0,roll=0,speed=0,turnRate=0,tick=0,previous=0,stageTime=0;
  let playTime=0,statusTime=0,netTime=0,snapCamera=true,lastStats="";
  let airborne=false,airCrossed=false,canBreach=true,waitBreach=0,breachCount=0,waterEntries=0,remoteWet=true;
  const level=(x,z,t=tick)=>reef.surface?.(x,z,t)??0;
  const isFree=(x,y,z,clear=.48)=>Math.hypot(x,z)<WORLD_RADIUS&&y>reef.height(x,z)+clear&&reef.canSwim(x,y,z);
  function moveHorizontal(dx,dz,clear){
    const nx=p.x+dx,nz=p.z+dz;
    if(isFree(nx,p.y,nz,clear)){p.x=nx;p.z=nz;return;}
    if(isFree(nx,p.y,p.z,clear))p.x=nx;else velocity.x*=.25;
    if(isFree(p.x,p.y,nz,clear))p.z=nz;else velocity.z*=.25;
  }
  const peerFlagCanvas=document.createElement("canvas");
  peerFlagCanvas.width=160;peerFlagCanvas.height=48;
  const pc=peerFlagCanvas.getContext("2d");
  pc.fillStyle="rgba(4,35,46,0.88)";pc.beginPath();pc.roundRect(12,2,136,41,18);pc.fill();
  pc.lineWidth=1.8;pc.strokeStyle="#78dfdc";pc.stroke();
  pc.font="600 22px system-ui";pc.textAlign="center";pc.textBaseline="middle";pc.fillStyle="#ecfff8";pc.fillText("Друг",80,22);
  const peerTex=new T.CanvasTexture(peerFlagCanvas);peerTex.colorSpace=T.SRGBColorSpace;
  const peerFlag=new T.Sprite(new T.SpriteMaterial({map:peerTex,transparent:true,depthWrite:false,opacity:.94}));
  peerFlag.scale.set(1.12,.34,1);peerFlag.visible=false;scene.add(peerFlag);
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
    const species=clamp(Number(i)|0,0,SPECIES_COUNT-1);
    options.fish=species;saveOptions();
    const old=fish, item=makeFish(T,species);fish=item;
    item.root.rotation.order="YXZ";item.root.position.copy(old?.root.position??fishStage);
    item.root.rotation.copy(old?.root.rotation??new T.Euler());
    scene.add(item.root);drop(old);
    if(ui.setSpecies)ui.setSpecies(species);
  }
  selectFish=pick;pick(options.fish);
  ui.setLobby({state:"idle",code:"",text:"Создайте комнату или введите код друга.",role:""});
  function spawn(withFriend){
    const from=(withFriend&&lobby.role()==="guest"?-1:1)*1.5;
    const x=withFriend?from:0;
    const at=isFree(x,defaultSpawn.y,defaultSpawn.z)?v(x,defaultSpawn.y,defaultSpawn.z):defaultSpawn;
    p.copy(at);lastPosition.copy(p);velocity.set(0,0,0);heading=0;pitch=0;roll=0;speed=0;turnRate=0;
    cameraMouse.yaw=0;cameraMouse.pitch=.015;cameraMouse.length=options.fish===4?5.55:3.55;snapCamera=true;
    airborne=false;airCrossed=false;canBreach=true;waitBreach=0;breachCount=0;waterEntries=0;
  }
  start=(withFriend)=>{
    if(withFriend&&!roomLive)return;
    wakeSound();inRoom=withFriend;
    if(!withFriend){lobby.leave(false);timeline.reset();remotePose=null;}
    playTime=0;netTime=0;statusTime=0;lastStats="";remoteWet=true;
    spawn(withFriend);switchView("play");
    ui.notify(matchMedia("(pointer: coarse)").matches?"Проведи по экрану, чтобы осмотреться.":"Двигай мышью, чтобы смотреть, и жми W. Клик по воде фиксирует курсор.");
  };
  goHome=()=>{
    inRoom=false;lobby.leave();drop(other);other=null;otherSpecies=-1;
    timeline.reset();remotePose=null;stageTime=0;snapCamera=true;switchView("title");
  };
  toggleQuality=()=>{options.economy=!options.economy;resize();saveOptions();lastStats="";actorStatus();ui.notify(options.economy?"Облегчённый режим графики":"Высокое качество графики");};
  toggleAudio=()=>{options.sound=!options.sound;saveOptions();wakeSound();lastStats="";actorStatus();};
  actorStatus=()=>{
    const visibleRemote=inRoom&&roomLive&&remotePose?.active;
    const depth=Math.max(0,level(p.x,p.z)-p.y);
    const goal=reef.region?.(p.x,p.z)||reef.zoneAt?.(p.x,p.z)||"Открытый риф";
    const snapshot={depth,speed,peer:inRoom?(visibleRemote?"Друг в океане":roomLive?"Друг ещё в меню":"Друг отключился"):"Свободное плавание",goal,quality:options.economy?"Плавнее":"Высокое",sound:options.sound};
    const sig=JSON.stringify({...snapshot,depth:Math.round(depth*10),speed:Math.round(speed*10)});
    if(sig!==lastStats){lastStats=sig;ui.setStatus(snapshot);}
  };
  function positionActor(dt,time){
    const key=k=>keys.has(k), z=(key("KeyW")||key("ArrowUp")?1:0)-(key("KeyS")||key("ArrowDown")?1:0);
    const x=(key("KeyD")||key("ArrowRight")?1:0)-(key("KeyA")||key("ArrowLeft")?1:0);
    const rise=key("Space"), dive=key("KeyC")||key("ControlLeft")||key("ControlRight");
    const vertical=(rise?1:0)-(dive?1:0), shark=options.fish===4;
    const boost=key("ShiftLeft")||key("ShiftRight"), aim=cameraMouse.pitch;
    const [cruise,burst,thrust,coast,yawRate,clearance,floatDepth]=SWIM[options.fish];
    const gain=boost?burst:cruise;
    if(!rise)canBreach=true;
    waitBreach=Math.max(0,waitBreach-dt);
    vf.set(Math.sin(cameraMouse.yaw)*Math.cos(aim),Math.sin(aim),Math.cos(cameraMouse.yaw)*Math.cos(aim));
    side.set(-Math.cos(cameraMouse.yaw),0,Math.sin(cameraMouse.yaw));
    steer.set(0,0,0).addScaledVector(vf,z).addScaledVector(side,x);
    if(vertical)steer.y=vertical*Math.max(.83,Math.abs(steer.y));
    if(steer.lengthSq()>1)steer.normalize();
    steer.multiplyScalar(gain);
    lastPosition.copy(p);
    if(!airborne){
      velocity.lerp(steer,easing(steer.lengthSq()>0?thrust:coast,dt));
      const yCap=boost?7.7:5.6;
      velocity.y=clamp(velocity.y,-yCap,yCap);
      moveHorizontal(velocity.x*dt,velocity.z*dt,clearance);
      const sea=level(p.x,p.z), threshold=sea-floatDepth;
      const ny=p.y+velocity.y*dt;
      if(ny>=threshold){
        if(rise&&!dive&&velocity.y>.10&&canBreach&&waitBreach===0&&isFree(p.x,sea+1,p.z,clearance)){
          p.y=Math.min(threshold,p.y);airborne=true;airCrossed=false;canBreach=false;breachCount++;
          velocity.y=clamp(5.92+velocity.y*.26+(boost?.43:0)+(shark?.89:0),6.35,8.8);
          const hs=Math.hypot(velocity.x,velocity.z), launchCap=shark?8.95:8.2;
          if(hs>launchCap){velocity.x*=launchCap/hs;velocity.z*=launchCap/hs;}
          if(hs<1.4){velocity.x=Math.sin(heading)*1.4;velocity.z=Math.cos(heading)*1.4;}
        }else{
          p.y=threshold;velocity.y=Math.min(0,velocity.y);
        }
      }else if(isFree(p.x,ny,p.z,clearance))p.y=ny;
      else if(velocity.y<0)velocity.y*=.20;
    }else{
      const oldSea=level(p.x,p.z), prev=p.y-oldSea;
      moveHorizontal(velocity.x*dt,velocity.z*dt,clearance);
      p.y+=velocity.y*dt-.5*10.1*dt*dt;velocity.y-=10.1*dt;
      velocity.x*=Math.exp(-.09*dt);velocity.z*=Math.exp(-.09*dt);
      const sea=level(p.x,p.z), relative=p.y-sea;
      if(!airCrossed&&prev<0&&relative>=0){
        airCrossed=true;splashes.emit(p.x,sea,p.z,shark?1.16:.72);splashSound(shark?.75:.43);
      }
      if(airCrossed&&relative<=0&&velocity.y<0){
        airborne=false;airCrossed=false;waitBreach=.55;waterEntries++;
        splashes.emit(p.x,sea,p.z,shark?1.65:1.1);splashSound(shark?1:.70);
        velocity.multiplyScalar(.72);
      }
    }
    speed=lerp(speed,p.distanceTo(lastPosition)/Math.max(dt,.0001),easing(11,dt));
    const hspeed=Math.hypot(velocity.x,velocity.z), yawBefore=heading;
    if(hspeed>.23)heading=turn(heading,Math.atan2(velocity.x,velocity.z),easing(yawRate,dt));
    else if(Math.abs(vertical)>.05)heading=turn(heading,cameraMouse.yaw,easing(2.0,dt));
    turnRate=lerp(turnRate,clamp(unitAngle(heading-yawBefore)/Math.max(dt,.002),-2.6,2.6),easing(9,dt));
    pitch=lerp(pitch,clamp(Math.atan2(velocity.y,Math.max(.9,hspeed)),-1.36,1.36),easing(airborne?10:7,dt));
    roll=lerp(roll,clamp(-turnRate*(shark?.20:.15),-.44,.44),easing(7,dt));
    fish.root.rotation.set(-pitch,heading,roll,"YXZ");fish.root.position.copy(p);
    const dry=p.y>level(p.x,p.z)+.07;
    fish.update(dt,speed,time,{turn:turnRate,pitch,outOfWater:dry});
    if(options.sound&&pulseFilter&&audio)pulseFilter.frequency.setTargetAtTime((dry?700:154)+speed*12,audio.currentTime,.22);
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
        const wet=m.p[1]<level(m.p[0],m.p[2])+.05;
        if(remoteWet!==wet&&other.root.position.distanceToSquared(p)<54*54)splashes.emit(m.p[0],level(m.p[0],m.p[2]),m.p[2],wet?1.0:.65);
        remoteWet=wet;
        const turnOther=clamp(unitAngle((m.yaw)-(other.previousYaw??m.yaw))/Math.max(dt,.005),-2.6,2.6);
        other.previousYaw=m.yaw;other.root.rotation.z=-.11*turnOther;
        other.update(dt,m.speed,t,{turn:turnOther,pitch:m.pitch,outOfWater:!wet});
        peerFlag.position.copy(other.root.position);peerFlag.position.y+=m.species===4?1.17:.87;
        peerFlag.visible=other.root.position.distanceToSquared(p)<345&&mode!=="title";
      }else if(other)other.root.visible=false;
    }else if(other)other.root.visible=false;
  }
  function drawCamera(dt,t){
    if(mode==="play"||mode==="pause"){
      const a=cameraMouse.yaw,e=cameraMouse.pitch,dist=cameraMouse.length,dry=p.y>level(p.x,p.z)+.09;
      const shark=options.fish===4, aimWeight=shark?.88:.64;
      goalLook.copy(p);
      goalLook.x+=Math.sin(a)*Math.cos(e)*aimWeight;
      goalLook.y+=.30+Math.sin(e)*aimWeight;goalLook.z+=Math.cos(a)*Math.cos(e)*aimWeight;
      dir.set(-Math.sin(a)*Math.cos(e)+.105*Math.cos(a),-.89*Math.sin(e)+.14,-Math.cos(a)*Math.cos(e)-.105*Math.sin(a)).normalize();
      if(dry){dir.y=Math.max(.085,dir.y);dir.normalize();}
      let free=dist;
      for(let i=1;i<=12;i++){
        q.copy(goalLook).addScaledVector(dir,dist*i/12);
        if(!isFree(q.x,q.y,q.z,.77)){free=Math.max(.77,dist*(i-1)/12);break;}
      }
      wantedCam.copy(goalLook).addScaledVector(dir,free);
      wantedCam.y=Math.max(wantedCam.y,reef.height(wantedCam.x,wantedCam.z)+.75);
      const camSea=level(wantedCam.x,wantedCam.z);
      wantedCam.y=dry?Math.max(wantedCam.y,camSea+.11):Math.min(wantedCam.y,camSea-.19);
      camera.fov=mini()?56:51;
    }else{
      const facing=.45+Math.sin(t*.53)*.28, x=mini()?2.20:2.65,z=mini()?1.23:1.70;
      const portraitScale=(mini()?clamp(.83/camera.aspect,1.10,2.10):1.0)*(options.fish===4?1.82:options.fish===2?1.23:options.fish===3?1.10:1.0);
      fish.root.position.copy(fishStage);fish.root.position.y+=.10*Math.sin(t*1.19);
      fish.root.rotation.set(-.03, -.19+Math.sin(t*.33)*.28, .038*Math.sin(t*1.11),"YXZ");
      fish.update(dt,1.65,t,{turn:.13*Math.sin(t),pitch:0,menu:true});
      wantedCam.copy(fishStage).add(v(x*Math.cos(facing)*.9*portraitScale,.45,(z+Math.sin(facing)*.88)*portraitScale));
      baseLook.copy(fish.root.position);
      dir.subVectors(baseLook,wantedCam).normalize();
      right.crossVectors(dir,T.Object3D.DEFAULT_UP).normalize();
      goalLook.copy(baseLook).addScaledVector(right,mini()?0:options.fish===4?-1.43:-.91);
      if(mini())goalLook.y-=.34*portraitScale;
      camera.fov=mini()?55:42;
    }
    camera.updateProjectionMatrix();
    if(snapCamera||camera.position.lengthSq()===0){snapCamera=false;camera.position.copy(wantedCam);camLook.copy(goalLook);}
    else{camera.position.lerp(wantedCam,easing(mode==="play"?12.5:7,dt));camLook.lerp(goalLook,easing(12,dt));}
    camera.position.y=Math.max(camera.position.y,reef.height(camera.position.x,camera.position.z)+.58);
    camera.lookAt(camLook);
  }
  function animateProps(t,dt=.016){
    for(const {individual:k,index:i} of school){
      const cluster=i<10?0:1, dx=cluster?-11:9,dz=cluster?9:-4,cy=cluster?-8.6:-6.25;
      const a=t*(cluster?.17:.2)+i*.268, r=3.15+(i%5)*.78;
      const px=dx+Math.sin(a)*r,pz=dz+Math.cos(a)*r;
      k.root.position.set(px,clamp(cy+.67*Math.sin(a*1.66)+.16*(i%4),reef.height(px,pz)+1.0,-1.3),pz);
      k.root.rotation.y=Math.atan2(Math.cos(a),-Math.sin(a));k.root.rotation.z=.06*Math.sin(a);
      k.update(dt,.95,t+i*.17,{});
    }
  }
  let drag=null,hadMouseLock=false;
  document.addEventListener("pointerlockchange",()=>{
    const locked=document.pointerLockElement===canvas;
    if(hadMouseLock&&!locked&&mode==="play")switchView("pause");
    hadMouseLock=locked;
  });
  function lookBy(dx,dy){
    cameraMouse.yaw=unitAngle(cameraMouse.yaw-clamp(dx,-115,115)*.0041);
    cameraMouse.pitch=clamp(cameraMouse.pitch-clamp(dy,-110,110)*.0041,-1.29,1.28);
  }
  canvas.addEventListener("pointerdown",e=>{
    if(mode!=="play")return;
    if(e.pointerType==="mouse"&&document.pointerLockElement!==canvas&&canvas.requestPointerLock){
      try{canvas.requestPointerLock()?.catch?.(()=>{});}catch{}
    }
    drag={id:e.pointerId,x:e.clientX,y:e.clientY};try{canvas.setPointerCapture?.(e.pointerId);}catch{}
  });
  document.addEventListener("pointermove",e=>{
    if(mode!=="play"||e.pointerType!=="mouse")return;
    if(document.pointerLockElement===canvas||(e.target===canvas&&drag?.id!==e.pointerId))lookBy(e.movementX,e.movementY);
  });
  canvas.addEventListener("pointermove",e=>{
    if(mode!=="play"||document.pointerLockElement===canvas||drag?.id!==e.pointerId)return;
    const dx=e.clientX-drag.x,dy=e.clientY-drag.y;drag.x=e.clientX;drag.y=e.clientY;lookBy(dx,dy);
  });
  for(const n of ["pointerup","pointercancel","lostpointercapture"])canvas.addEventListener(n,()=>drag=null);
  canvas.addEventListener("wheel",e=>{if(mode==="play"){e.preventDefault();cameraMouse.length=clamp(cameraMouse.length*Math.exp(e.deltaY*.0011),options.fish===4?3.3:1.9,options.fish===4?10:7.3);}},{passive:false});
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
    const dt=previous?clamp((now-previous)*.001,.001,.089):.016;previous=now;tick+=dt;stageTime+=dt;
    if(mode==="play"){
      if(keys.has("KeyQ"))cameraMouse.yaw+=dt*1.60;
      if(keys.has("KeyE"))cameraMouse.yaw-=dt*1.60;
      playTime+=dt;
      const substeps=Math.ceil(dt*58);
      for(let i=1;i<=substeps;i++)positionActor(dt/substeps,tick-dt*(1-i/substeps));
    }
    if(inRoom&&roomLive){
      netTime+=dt;
      if(netTime>=.050){netTime=0;lobby.pose({p:p.toArray(),yaw:heading,pitch,speed:mode==="play"?speed:0,species:options.fish,active:mode==="play"||mode==="pause"});}
    }
    updateRemote(dt,tick);drawCamera(dt,stageTime);reef.update(dt,tick,camera);animateProps(tick,dt);splashes.update(dt);
    statusTime+=dt;if(statusTime>.145){statusTime=0;actorStatus();}
    renderer.render(scene,camera);
  }
  switchView("title");actorStatus();drawCamera(.001,0);reef.update(.001,0,camera);animateProps(0);renderer.render(scene,camera);
  console.log("QUIET_REEF_OPEN_READY fish="+(FISH_SPECIES?.length??SPECIES_COUNT)+" radius="+WORLD_RADIUS);
  if(/^(?:localhost|127\.0\.0\.1)$/.test(location.hostname)&&new URLSearchParams(location.search).get("qa")==="1"){
    globalThis.reefTest={
      state:()=>({mode,species:options.fish,peer:roomLive,position:p.toArray(),velocity:velocity.toArray(),camera:camera.position.toArray(),remote:other?.root.visible?other.root.position.toArray():null,keys:[...keys],speed,pitch,aim:cameraMouse.pitch,heading,lookYaw:cameraMouse.yaw,airborne,water:level(p.x,p.z),breachCount,waterEntries,region:reef.region?.(p.x,p.z),floor:reef.height(p.x,p.z),triangles:renderer.info.render.triangles,seconds:playTime}),
      setPosition:(x,y,z)=>{if(!isFree(x,y,z))return false;p.set(x,y,z);velocity.set(0,0,0);airborne=false;canBreach=true;waitBreach=0;snapCamera=true;return true;},
      renderRemote:(packet)=>{remotePose=packet;timeline.push(packet,performance.now());},
      timeline:()=>timeline
    };
  }
  requestAnimationFrame(render);
  if(typeof prewarmFish==="function"){
    let i=0;
    const prewarmOne=async()=>{if(mode==="play"||i>=SPECIES_COUNT)return;
      const which=i++;
      if(which!==options.fish)try{await prewarmFish(T,which);}catch{}
      if(i<SPECIES_COUNT)setTimeout(prewarmOne,160);
    };
    setTimeout(prewarmOne,620);
  }
}
setup().catch(error=>fail("Риф не загрузился. Открой игру в Chrome или Edge с аппаратным ускорением.",error));
