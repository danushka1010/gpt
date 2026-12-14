import {makeDuelArena,DUEL_BOUNDS} from "./duel-arena.mjs?v=59";
import {duelTicket,findDuel,duelDepart} from "./duel-transport.mjs?v=59";
import {mobileDevice,createMobileRenderBudget} from "./mobile-render.mjs?v=52";
import {createServerRoster} from "./server-roster.mjs?v=46";
import {HIDE_DIAMETER,hideRules,hideSnapshot,hideMargin,hideDamageRate,makeHideArena} from "./hide-game.mjs?v=28";
import {makeQuake} from "./quake.mjs?v=21";
import {makeGrowthBarrel,speedForSize} from "./barrel.mjs?v=25";
import {makeSharkPack} from "./shark_pack.mjs?v=45";
import {makeFisher,breaksSkiff} from "./fisher.mjs?v=45";
import {createUI} from "./ui.mjs?v=48";
import {createReefProfile} from "./profile.mjs?v=58";
import {makeEvolution,fishUnlockLevel} from "./evolution.mjs?v=59";
import {makePublicMod} from "./admin.mjs?v=53";
import {installOptics} from "./optics.mjs?v=44";
import {makePublicDayCycle} from "./daynight.mjs?v=52";
import {makeSplashes} from "./splash.mjs?v=13";
import {makeSediment} from "./sediment.mjs?v=47";
import {makePredation} from "./predation.mjs?v=11";
import {makeBites} from "./bites.mjs?v=32";
import {makeDischarge,chargeAt,EEL_RANGE,EEL_COOLDOWN} from "./discharge.mjs?v=37";
import {makePredator} from "./predator.mjs?v=36";
import {makeThunderAudio} from "./thunder.mjs?v=10";
import {makeEnergy} from "./energy.mjs?v=10";
import {HIDE_HP,maxHealthFor,healthFraction,wireHealth,transferHealth} from "./health.mjs?v=44";
import {makeContacts} from "./contact.mjs?v=45";
import {makeLobby,SwimmerTimeline,cleanNickname} from "./net.mjs?v=45";
import {PORCUPINE,PUFF_COOLDOWN,puffEnvelope,puffSpeed,puffDamage} from "./puff-state.mjs?v=44";
import {makePuffHud} from "./puff-hud.mjs?v=45";
import {mountTouchControls} from "./touch-controls.mjs?v=45";
import {makeExitCountdown} from "./exit-countdown.mjs?v=33";

import {createNpcDamageTag} from "./npc-damage-fx.mjs?v=39";

const T=globalThis.THREE;
const canvas=document.getElementById("scene");
const KEY="quiet-reef.settings.v1";
const MAKO=8, WHALE=9, SAIL=10, EEL=11, PIRANHA=12, APEX=14, TERRAIN_HURT=16, FISHER_HURT=15, SPECIES_COUNT=14;
const isShark=species=>species===4||species===MAKO||species===WHALE;
// cruise, burst (m/s), propulsion and coasting response, yaw response, clearance, draft
const SWIM=[
  [4.7,8.1,5.5,3.7,7.8,.43,.28],
  [5.4,9.3,4.7,3.35,7.2,.48,.30],
  [4.1,7.4,4.6,4.7,5.5,.51,.39],
  [5.1,8.7,5.1,3.7,7.2,.48,.38],
  [6.3,13,3.15,2.8,4.2,.69,.53],
  [4.5,7.25,3.3,2.35,4.25,.54,.25],
  [5.25,8.9,4.55,3.55,6.3,.51,.37],
  [3.65,6.75,5.15,4.45,7.7,.44,.32],
  [8.25,14.5,3.75,2.12,3.2,.91,.70], // mako: holds speed, wider turns
  [5.7,15,2.74,1.62,1.88,1.16,1.16], // large plankton filter feeder
  [9.45,24,3.55,2.12,3.6,.66,.48], // sailfish: fast in open water
  [4.45,8.75,5.2,4.35,5.25,.22,.18], // eel: manoeuvres both ways on its ribbon fin
  [3.9,8,6.15,4.35,8.5,.076,.056], // piranha: quick pickup, compact hull
  [3.6,6.25,5.05,4.55,7.4,.092,.072], // porcupinefish: compact fin propulsion and elastic drag
];
// nose offset, reach beyond the nose, bite power, cooldown, target body radius
const BITERS=[
  [.30,.92,23,.74,.46],[.43,1.01,26,.73,.52],[.50,1.02,25,.89,.56],[.37,.98,21,.76,.51],
  [.92,1.43,77,1.02,.87],[.55,.94,23,.93,.79],[.68,1.32,36,.78,.67],[.44,1.07,22,.79,.53],
  [2.04,1.15,99,1.19,1.19], // playable mako
  [4.40,.10,0,1.43,2.48], // whale shark: mouth animation, no damage
  [.86,1.16,53,.86,.70], // sailfish bites with its mouth, not its bill tip
  [1.125,EEL_RANGE-1.125,34,EEL_COOLDOWN,.14], // electric field, not a jaw
  [.145,.33,3.80,.51,.047], // piranha: sharp close bite
  [.145,.38,3.10,.72,.078], // porcupinefish: small beak and broader trunk
  [2.62,.88,119,1.63,1.55], // adult white shark, NPC only
];
const REEF_EATERS=new Set([6,7]);
const PORTRAIT=[1,1,1.23,1.10,1.82,1.46,1.35,.86,2.95,5.46,1.94,1.14,.98,1.03];
const CHASE=[3.55,3.55,3.55,3.55,5.55,4.85,4.25,3.65,7.1,11.55,5.25,3.48,3.13,3.30];
const SPRAY_WIDTH=[.45,.49,.55,.48,.83,1.0,.60,.50,1.10,1.95,.71,.25,.167,.18];
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const lerp=(a,b,t)=>a+(b-a)*t;
const easing=(lambda,dt)=>1-Math.exp(-lambda*dt);
const turn=(a,b,w)=>a+Math.atan2(Math.sin(b-a),Math.cos(b-a))*w;
const unitAngle=x=>Math.atan2(Math.sin(x),Math.cos(x));
// Critically damped turn, integrated in seconds. Track angular momentum
// separately from the bank, which is driven by the *accepted* hull pose.
function followAngle(axis,angle,goal,rate,limit,dt){
  let error=unitAngle(goal-angle);
  // Keep the same side through a U-turn despite roundoff around +/- pi.
  if(Math.abs(error)>3.04&&error*axis.v<-.4)error-=Math.sign(error)*2*Math.PI;
  const decay=Math.exp(-rate*dt),slope=axis.v-rate*error;
  const step=error*(1-decay)+slope*dt*decay;
  axis.v=clamp((axis.v-slope*rate*dt)*decay,-limit,limit);
  return angle+clamp(step,-limit*dt,limit*dt);
}
let rigScale=()=>1;
// Piranha geometry is already metric; use the small-fish camera independently.
const framingScale=i=>i===PIRANHA?.172:i===PORCUPINE?.218:rigScale(i);
const chaseScale=i=>Math.max(.085,Math.pow(framingScale(i),.63));
const mobileMode=mobileDevice();
const mobileRendering=createMobileRenderBudget(mobileMode);
let options={fish:7,sound:false,economy:mobileMode,nick:"",showFps:false};
try{const o=JSON.parse(localStorage.getItem(KEY)||"{}");options.sound=o.sound===true;options.showFps=o.showFps===true;if(typeof o.economy==="boolean")options.economy=o.economy;options.nick=cleanNickname(o.nick);}catch{}
let evolution,publicMod,serverRoster,inEvolution=false,menuSpecies=null,joinEvolution=async()=>false;
let duelState=null,duelArena=null,searchDuel=null,openDuel=async()=>false,inDuel=false,duelRendered=0;
const saveOptions=()=>{try{localStorage.setItem(KEY,JSON.stringify({...options,fish:menuSpecies??options.fish}));}catch{}};
// Use actual gameplay draws and real time, not simulation dt or skipped rAF callbacks.
const fpsCounter=document.getElementById("fpsCounter"),fpsValue=document.getElementById("fpsValue");
const fpsSwitches=document.querySelectorAll(".fps-control");
let fpsSince=null,fpsFrames=0;
function resetFps(){
  fpsSince=null;fpsFrames=0;
  if(options.showFps)fpsValue.textContent="…";
}
function setFps(enabled){
  options.showFps=enabled;
  fpsCounter.hidden=!enabled;
  for(const input of fpsSwitches)input.checked=enabled;
  resetFps();
}
for(const input of fpsSwitches)input.onchange=()=>{setFps(input.checked);saveOptions();};
setFps(options.showFps);
document.addEventListener("visibilitychange",resetFps);
function recordDraw(now){
  if(fpsSince===null){fpsSince=now;return;}
  const elapsed=now-fpsSince;
  fpsFrames++;
  if(elapsed<600)return;
  const fps=1000*fpsFrames<elapsed?"<1":String(Math.round(1000*fpsFrames/elapsed));
  if(fps!==fpsValue.textContent)fpsValue.textContent=fps;
  fpsSince=now;fpsFrames=0;
}
let mode="loading",renderer,scene,camera,reef,lobbyDirty=true,peerName="",weather=0;
const weatherNames=["Ясно","Шторм","Светящаяся ночь","Закат","Обычная ночь"];
let selectFish=()=>{}, start=()=>{}, goHome=()=>{}, toggleQuality=()=>{}, toggleAudio=()=>{};
const neutralPowers=()=>({size:1,speed:1,vision:false});
let roomLive=false, inRoom=false, peerGrowth=1, peerPowers=neutralPowers();
let hideActive=false,hideLocked=false,lastRemoteAt=-Infinity;
let beginHide=()=>false,stopHide=()=>false,onHideRound=()=>{},onHideEnd=()=>{},onHideTag=()=>{},onHideParted=()=>{};
let setPowers=()=>false,receivePowers=()=>{},resetPowers=()=>{},syncRoomSize=()=>{};
const keys=new Set();
let touchControls=null,clearMouseDrag=()=>{};
function clearInput(){keys.clear();touchControls?.reset();clearMouseDrag();}
let remotePose=null,timeline=new SwimmerTimeline(),actorStatus=()=>{},onPeerAction=()=>{},resetPeerAction=()=>{};
let stirNow=()=>{},attackNow=()=>{},triggerAdmin=()=>{},triggerQuake=()=>false,visitIsland=()=>false,onIslets=()=>{},onRoomEvent=()=>{},onEcoEvent=()=>{};
const lobby=makeLobby({
  onLobby:(state)=>{ui.setLobby(state);actorStatus();},
  onPresence:(on)=>{roomLive=on;timeline.reset();remotePose=null;lastRemoteAt=-Infinity;peerGrowth=1;peerPowers=neutralPowers();syncRoomSize(1,1);resetPeerAction();if(!on)onHideParted();actorStatus();},
  onRemote:(p,t)=>{
    // A travel waypoint is not swimming. Avoid drawing the friend's fish
    // streaking across 1 km of ocean after they explicitly use the test.
    if(p.active&&remotePose?.active){
      const elapsed=(p.tick-remotePose.tick+0x100000)%0x100000;
      const gap=Math.hypot(p.p[0]-remotePose.p[0],p.p[2]-remotePose.p[2]);
      if(elapsed>0&&elapsed<4800&&gap>Math.max(85,elapsed*.062+12))timeline.reset();
    }
    if(timeline.push(p,t)){
      remotePose=p;lastRemoteAt=t;
      if(Number.isFinite(p.growth))peerGrowth=p.growth;
      if(p.powers){peerPowers=p.powers;if(mode==="lobby")actorStatus();}
      onPeerAction(p);
    }
  },
  onPowers:p=>receivePowers(p),
  onSize:(self,peer)=>syncRoomSize(self,peer),
  onProfile:(name)=>{peerName=name;actorStatus();},
  onWeather:value=>{if(!inEvolution)applyWeather(value);},
  onAdmin:event=>onRoomEvent(event),onIslets:site=>onIslets(site),onEcology:(mark,packet)=>onEcoEvent(mark,packet),
  onAdminAccess:()=>actorStatus(),onHideSupport:()=>actorStatus(),
  onHideRound:cfg=>onHideRound(cfg),onHideEnd:result=>onHideEnd(result),onHideTag:(id,pose)=>onHideTag(id,pose)
});
function switchView(next){
  if(next!=="pause")exitCountdown.dismiss();
  mode=next;lobbyDirty=true;clearInput();
  if(next==="play")resetFps();
  if(next!=="play")publicMod?.close(false);
  publicMod?.sync();
  if(next!=="play"&&document.pointerLockElement===canvas)document.exitPointerLock?.();
  ui.setView(next);profile.setView(next);evolution?.setView(next);serverRoster?.setView(next,inEvolution&&!inDuel);actorStatus();if(next!=="play")captureHint(false);
}
function applyWeather(value,quiet=false){
  const next=clamp(Number(value)|0,0,weatherNames.length-1);
  if(next===weather)return;
  weather=next;reef?.setWeather?.(next);ui.setWeather(next);
  if(!quiet&&mode==="play")ui.notify("Погода · "+weatherNames[next],2450);
}
function hostWeatherAllowed(){
  if(hideActive||inEvolution)return false;
  if(mode==="play"&&!inRoom)return true;
  return (mode==="play"||mode==="lobby")&&lobby.hasRoom()&&lobby.adminAllowed();
}
const captureControl=document.getElementById("captureControl");
const finePointer=()=>matchMedia("(pointer: fine)").matches&&!document.body.hasAttribute("data-touch-input");
let lockPending=false,modUnlock=false;
function captureHint(show){if(captureControl)captureControl.hidden=!show;}
function gameDialogOpen(){return !!searchDuel||duelState?.phase==="result"||ui.weatherOpen()||publicMod?.shown();}
function lockMouse(){
  if(!finePointer()||mode!=="play"||gameDialogOpen())return;
  if(document.pointerLockElement===canvas){captureHint(false);return;}
  if(!canvas.requestPointerLock){captureHint(false);return;}
  if(lockPending)return;
  lockPending=true;
  const needClick=()=>{
    lockPending=false;
    captureHint(mode==="play"&&!gameDialogOpen()&&document.pointerLockElement!==canvas);
  };
  try{
    const result=canvas.requestPointerLock();
    if(result?.catch)result.catch(needClick);
    // Older Chromium builds return void; keep escape/failed capture recoverable.
    setTimeout(()=>{if(lockPending)needClick();},370);
  }catch{needClick();}
}
captureControl?.addEventListener("click",lockMouse);
function powerMenuAllowed(){return !inEvolution&&(mode==="play"||mode==="lobby"&&lobby.hasRoom());}
function toggleWeatherMenu(){
  if(!powerMenuAllowed())return;
  actorStatus();
  clearInput();
  if(ui.toggleWeather(weather)){
    captureHint(false);
    if(document.pointerLockElement===canvas)document.exitPointerLock?.();
  }
}
function setNickname(value){
  options.nick=cleanNickname(value);saveOptions();lobby.nickname(options.nick);ui.setNickname(options.nick);
}
function backFromLobby(){resetPowers();lobby.leave();applyWeather(0,true);switchView("title");}
const exitCountdown=makeExitCountdown({
  canExit:()=>mode==="pause"&&inEvolution,
  onExit:()=>goHome()
});
let preparingInviteRoom=null;
const safeLobbyView=()=>mode==="title"||mode==="lobby";
const canAcceptLobbyInvite=()=>safeLobbyView()&&!evolution?.busy&&!lobby.hasRoom()&&lobby.role()===""&&!preparingInviteRoom;
async function prepareLobbyInvite(){
  if(!safeLobbyView()||evolution?.busy)return null;
  const current=lobby.inviteSeat();
  if(current)return current;
  if(preparingInviteRoom)return preparingInviteRoom;
  if(lobby.hasRoom()||lobby.role())return null;
  preparingInviteRoom=(async()=>{
    const ready=await lobby.create();
    return ready&&safeLobbyView()?lobby.inviteSeat():null;
  })();
  try{return await preparingInviteRoom;}
  finally{preparingInviteRoom=null;}
}
async function acceptLobbyInvite({code}={}){
  if(!canAcceptLobbyInvite()||typeof code!=="string"||!/^[23456789ABCDEFGHJKMNPQRSTUVWXYZ]{8}$/.test(code))return false;
  if(mode==="title")switchView("lobby");
  return await lobby.join(code)===true;
}
let fishLevel=1;
const canSelectFish=id=>{
  const level=fishUnlockLevel(id);
  return level!==null&&level<=fishLevel;
};
function syncFishProgress(level){
  const next=Number.isSafeInteger(level)?Math.max(1,Math.min(SPECIES_COUNT,level)):1;
  if(next===fishLevel)return;
  fishLevel=next;
  queueMicrotask(()=>{
    if((mode==="title"||mode==="lobby")&&!canSelectFish(options.fish))selectFish(7);
    ui.refreshFishAccess();
  });
}
const profile=createReefProfile({
  onFishProgress:syncFishProgress,
  onPrepareLobbyInvite:prepareLobbyInvite,onAcceptLobbyInvite:acceptLobbyInvite,canAcceptLobbyInvite,
  onLobbyInviteSent:()=>{if(mode==="title"&&lobby.inviteSeat())switchView("lobby");},
  onThemeUnlock:names=>ui.notify((names.length===1?"Открыта тема: ":"Открыты темы: ")+names.join(", "),3400),
  onEvolution:token=>joinEvolution(token),
  onDuel:token=>openDuel(token),
  onLogout:()=>{searchDuel?.abort();if(inEvolution)goHome();else evolution?.leave();}
});
let makeCatalogModel;
const ui=createUI({
  fishUnlockLevel,canSelectFish,
  makeCatalogModel:(id,compact)=>makeCatalogModel?.(id,compact),
  onStart:()=>{if(mode==="title"&&!evolution?.busy)start(false);},
  onOpenLobby:()=>{if(mode==="title"&&!evolution?.busy)switchView("lobby");},
  onSpecies:(i)=>{if(!evolution?.busy)selectFish(i);},
  onCreate:()=>{if(mode==="lobby")lobby.create();},
  onJoin:code=>{if(mode==="lobby")lobby.join(code);},
  onEnter:()=>{if(mode==="lobby"&&lobby.isUp())start(true);},
  onLeave:()=>{if(mode==="lobby")backFromLobby();},
  onNickname:setNickname,
  onWeatherMenu:toggleWeatherMenu,
  onPowersApply:(target,values)=>setPowers(target,values),
  onAdminEvent:(kind,target)=>triggerAdmin(kind,target),
  onQuake:strength=>triggerQuake(strength),
  onIsland:()=>visitIsland(),
  onHideStart:role=>beginHide(role),
  onHideStop:()=>stopHide(),
  onAdminGrant:()=>{if(lobby.role()==="host"&&lobby.grantAdmin(!lobby.granted()))actorStatus();},
  onWeatherClosed:()=>{if(mode==="play")lockMouse();},
  onWeather:value=>{if(hostWeatherAllowed()&&((mode==="play"&&!inRoom)||lobby.weather(value)))applyWeather(value);},
  onPause:()=>switchView("pause"),
  onResume:()=>{switchView("play");lockMouse();},
  onMenu:()=>{if(mode==="pause"){if(inEvolution&&!inDuel)exitCountdown.start();else goHome();}},
  onQuality:()=>toggleQuality(),
  onSound:()=>toggleAudio(),
  onClearInput:clearInput,
  onBite:()=>attackNow(),
  onStir:()=>stirNow()
});
if(ui.setView)ui.setView("loading");
profile.setView("loading");
lobby.nickname(options.nick);ui.setNickname(options.nick);
const fail=(message,error)=>{exitCountdown.dismiss();console.error(error);if(ui.fatal)ui.fatal(message);else ui.notify(message);};
let audio, air, pulseFilter=null, catchSound=null;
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
  const reuse=inEvolution&&strength===.27;
  let buf=reuse?catchSound:null;
  if(!buf){
    const duration=.39,n=Math.floor(audio.sampleRate*duration);
    buf=audio.createBuffer(1,n,audio.sampleRate);
    const a=buf.getChannelData(0);
    let prev=0,low=0;
    for(let i=0;i<n;i++){
      const w=Math.random()*2-1,t=i/audio.sampleRate;
      prev=prev*.33+w*.67;low=.91*low+.09*prev;
      a[i]=(prev-low*.60)*Math.min(1,t/.009)*(Math.exp(-t*14)+.24*Math.exp(-t*5));
    }
    if(reuse)catchSound=buf;
  }
  const src=audio.createBufferSource(),f=audio.createBiquadFilter(),g=audio.createGain();
  if(reuse)src.playbackRate.value=.94+.12*Math.random();
  src.buffer=buf;f.type="lowpass";f.frequency.value=1450;g.gain.value=strength*.27;src.connect(f);f.connect(g);g.connect(audio.destination);src.start();
}
async function setup(){
  if(!T||!canvas)throw Error("missing 3D runtime/canvas");
  const [{createReef},{makeFish,makeSchoolFish,prewarmFish,FISH_SPECIES,fishRigScale}]=await Promise.all([import("./reef.mjs?v=47"),import("./fish.mjs?v=45")]);
  rigScale=fishRigScale;
  makeCatalogModel=(id,compact)=>(compact?makeSchoolFish:makeFish)(T,id);
  for(let i=0;i<SPECIES_COUNT;i++){
    const f=rigScale(i);
    SWIM[i][5]*=f;SWIM[i][6]*=f;BITERS[i][0]*=f;BITERS[i][1]*=f;
    SPRAY_WIDTH[i]*=Math.max(.11,Math.sqrt(f));
  }
  ui.setFishStats(FISH_SPECIES.map(({length},id)=>[length,...SWIM[id].slice(0,2),maxHealthFor(id)]));
  renderer=new T.WebGLRenderer({canvas,antialias:!mobileMode,powerPreference:mobileMode?"default":"high-performance",alpha:false});
  if(!renderer.capabilities.isWebGL2)throw Error("WebGL2 unavailable");
  renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.15;
  scene=new T.Scene();camera=new T.PerspectiveCamera(49,1,.08,310);
  reef=createReef(T,scene);
  const hideRockFree=(x,y,z,gap=.025)=>reef.hideRockTop(x,z,y-gap)+gap<y;
  const roundSwimOpen=(x,y,z,pad,gap)=>reef.canSwim(x,y,z,pad,gap)&&
    (!hideActive||hideRockFree(x,y,z,clamp((gap??.10)*.42,.012,.21)));
  const contacts=makeContacts(T,{canSwim:roundSwimOpen}),energy=makeEnergy();
  installOptics(T,scene,reef);
  const dayCycle=makePublicDayCycle(reef);
  const barrel=makeGrowthBarrel(T,scene,reef),quake=makeQuake(T,scene,reef,{context:()=>audio,isAudible:()=>options.sound&&mode==="play"});
  let mutant=1,swimPower=1,selfPowers=neutralPowers(),noticedBarrel=false,noticedGrowth=false;
  function refreshVision(){reef.setFishVision?.(!hideActive&&(mode==="play"||mode==="pause")&&selfPowers.vision);}
  function applyPersonal(values){
    selfPowers={
      size:inRoom||mode==="lobby"?selfPowers.size:Math.round(10*clamp(Number(values?.size)||1,1,3))/10,
      speed:Math.round(10*clamp(Number(values?.speed)||1,1,2))/10,
      vision:values?.vision===true
    };
    refreshVision();
  }
  resetPowers=()=>{selfPowers=neutralPowers();refreshVision();};
  syncRoomSize=(self,peer)=>{
    if(!inRoom&&mode!=="lobby")return;
    const changed=selfPowers.size!==self||peerGrowth!==peer;
    selfPowers.size=self;peerGrowth=peer;peerPowers.size=peer;
    if(changed)actorStatus();
  };
  const confirmScale=(target,size)=>lobby.authorizeScale(target,size).then(ok=>{
    if(lobby.hasRoom()&&!ok)ui.notify("Сервер не подтвердил размер. Попробуй ещё раз.",2500);
  });
  receivePowers=values=>{
    if(!inRoom&&mode!=="lobby")return;
    applyPersonal(values);
    actorStatus();
    ui.notify("Способности изменены в лобби",2350);
  };
  setPowers=(target,values)=>{
    if(hideActive||!powerMenuAllowed())return false;
    if(target==="peer"){
      if(!roomLive||!lobby.adminAllowed()||!lobby.powers(values))return false;
      if(values.size!==peerGrowth)confirmScale("peer",values.size);
      return true;
    }
    if(target!=="self")return false;
    if((inRoom||mode==="lobby")&&values.size!==selfPowers.size&&lobby.adminAllowed())confirmScale("self",values.size);
    applyPersonal(values);actorStatus();return true;
  };
  const splashes=makeSplashes(T,scene,reef),sand=makeSediment(T,scene,reef),bites=makeBites(T,scene,reef);
  const npcDamage=createNpcDamageTag();
  const electric=makeDischarge(T,scene,{sound:()=>options.sound&&mode==="play"?audio:null,listener:()=>camera,limit:bites.pulseLimit});
  if(!scene.background)scene.background=new T.Color(0x195263);
  const v=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
  const p=v(), velocity=v(), vf=v(),side=v(),dir=v(),steer=v(),right=v(),wantedCam=v(),camLook=v(),baseLook=v(),goalLook=v(),lastPosition=v(),q=v(),pivot=v(),camSample=v(),shoulder=v();
  const fishStage=v(0,-4.45,-18), cameraMouse={yaw:0,pitch:.015,length:3.55};
  const defaultSpawn=v(0,-4.60,-18);
  let testIslets=null;
  let fish=null,other=null,otherSpecies=-1,heading=0,pitch=0,roll=0,speed=0,turnRate=0,tick=0,previous=0,stageTime=0;
  const cameraAnchor=v(),cameraStep=v(),camRear=v(),camTrial=v(),camResult=v();
  const stroke=v(),yawMotion={v:0},diveMotion={v:0};
  let backstroke=false;
  function resetMotion(){stroke.set(0,0,0);yawMotion.v=diveMotion.v=0;backstroke=false;}
  let playTime=0,statusTime=0,netTime=0,snapCamera=true,lastStats="",drawFrames=0;
  let grounded=false,sandAtTime=-100,sandLandings=0,shoreCarryX=0,shoreCarryZ=0;
  let restPitch=0,restRoll=0;
  // Sand contact outlives a single hop: the centre can be in water
  // several metres before the caudal fin has cleared the wet slope.
  let onStrand=false,strandFold=0,settlingDraft=false;
  const beachTilt={pitch:0,roll:0},peerBeachTilt={pitch:0,roll:0};
  const touchSand=(x,z)=>reef.height(x,z)+Math.min(.033,.004*lengths[options.fish])*mutant;
  const peerSand=(x,z)=>reef.height(x,z)+Math.min(.033,.004*lengths[otherSpecies])*other.displayedGrowth;
  // Lower body measurements at five longitudinal stations, in model
  // metres, taken from the trunk. Fins do not support the fish's weight.
  const bellies=[
    [.016,.023,.027,.028,.027],[.040,.053,.064,.065,.064],
    [.034,.052,.064,.072,.072],[.037,.062,.071,.071,.063],
    [.089,.1544,.1914,.2204,.2338],[.0801,.1147,.1145,.1199,.1031],
    [.223,.295,.335,.347,.347],[.0073,.0243,.0304,.0323,.0318],
    [.2915,.4166,.493,.4788,.3865],[.5962,.7594,.8352,.8535,.8012],
    [.379,.406,.389,.254,.157],[.070,.078,.085,.092,.098],
    [.025,.052,.066,.056,.031],[.030,.051,.074,.073,.056]
  ];
  const bellyDepths=bellies.map(profile=>Math.max(...profile));
  const widths=[.064,.092,.136,.076,.65,1.10,.59,.078,.88,2.0,.59,.20,.069,.148];
  const sideBellies={
    0:[.009,.0108,.0142,.0165,.0173],1:[.0165,.0206,.0258,.0277,.0263],
    2:[.0232,.0278,.0387,.047,.0541],3:[.0112,.0159,.0199,.0223,.023],
    6:[.1374,.1697,.2216,.2434,.2672],10:[.0873,.1051,.1253,.129,.0994],
    11:[.053,.062,.073,.082,.090],12:[.013,.022,.029,.028,.021],
    13:[.028,.042,.061,.065,.056]
  };
  const restSide=id=>sideBellies[id]?-Math.PI/2:0;
  function inspectBeach(x,z,yaw,species,growth,out){
    const step=clamp(lengths[species]*growth*.195,.065,4.0), wide=clamp(widths[species]*growth*.38,.056,1.9);
    const sn=Math.sin(yaw),cs=Math.cos(yaw);
    const base=(x,z)=>reef.height(x,z)-(reef.beachDelta?.(x,z)??0);
    const front=base(x+sn*step,z+cs*step),back=base(x-sn*step,z-cs*step);
    const sideR=base(x+cs*wide,z-sn*wide),sideL=base(x-cs*wide,z+sn*wide);
    out.pitch=clamp(Math.atan2(front-back,step*2),-.27,.27);
    out.roll=restSide(species)+clamp(Math.atan2(sideR-sideL,wide*2),-.16,.16);
    return out;
  }
  function beachSeat(x,z,yaw,a,b,species,growth){
    const sn=Math.sin(yaw),cs=Math.cos(yaw),dz=lengths[species]*growth*.1;
    const pitchTan=Math.sin(a),pitchCos=Math.cos(a),bankCos=Math.cos(b);
    const core=bellies[species],side=sideBellies[species],bankSin=Math.sin(b);
    let y=-Infinity;
    for(let i=0;i<5;i++){
      const d=(i-2)*dz,foot=reef.height(x+sn*d,z+cs*d);
      const support=side?Math.hypot(core[i]*bankCos,side[i]*bankSin):core[i]*bankCos;
      y=Math.max(y,foot+support*growth*pitchCos-d*pitchTan);
    }
    return y+Math.min(.003,.002*lengths[species]*growth);
  }
  // Sample the actual folded silhouette in a bank of small cross sections.
  // A once-per-mesh bake is enough; no vertex readback or CPU skinning in
  // the game loop. Include the wing roots and the LOWER lobe of the tail.
  const strandShapes=new WeakMap();
  function strandShape(actor,species){
    let hull=strandShapes.get(actor);
    if(hull)return hull;
    const length=lengths[species],wide=widths[species],side=restSide(species);
    const dry=[],wet=[];
    for(const m of actor.root.children){
      if(!m.isMesh)continue;
      const a=m.geometry.attributes,k=actor.baseScale;
      for(const surface of [dry,wet]){
        const onSand=surface===dry,pos=onSand?a.aSandPosition:a.position;
        if(!pos)continue;
        for(let i=0;i<pos.count;i++){
          const x=k*m.scale.x*pos.getX(i),y=k*m.scale.y*pos.getY(i),z=k*m.scale.z*pos.getZ(i);
          const lateral=onSand&&side?y:x,depth=onSand&&side?-x:y;
          const index=7*clamp(Math.floor(15*(.6+z/length)),0,17)+clamp(3+Math.round(lateral*3/wide),0,6);
          if(!surface[index]||surface[index].depth>depth){
            const c=a.aSandContact;
            const flex=onSand&&c&&!side?Math.max(c.getX(i),c.getY(i),c.getZ(i),c.getW(i))*k*m.scale.y:0;
            surface[index]={x,y,z,depth,flex};
          }
        }
      }
    }
    hull={dry:dry.filter(Boolean),wet:wet.filter(Boolean)};
    strandShapes.set(actor,hull);return hull;
  }
  function strandFloor(actor,species,at,yaw,tilt,bank,growth,folded,fit=false){
    // A flexible edge can bend up before it bears any weight. Its shoulder
    // (weight zero) is always solid. Limit flex over the submerged apron.
    const travel=(species===5?.185:species===4?.14:species===8?.31:.44)*growth;
    const hull=strandShape(actor,species),samples=folded?hull.dry:hull.wet;
    const sn=Math.sin(yaw),cs=Math.cos(yaw),sp=Math.sin(tilt),cp=Math.cos(tilt);
    const sr=Math.sin(bank),cr=Math.cos(bank);
    let bottom=-Infinity;
    for(const o of samples){
      const side=(o.x*cr-o.y*sr)*growth,up=(o.y*cr+o.x*sr)*growth;
      const fwd=o.z*cp*growth-up*sp;
      const floor=reef.height(at.x+cs*side+sn*fwd,at.z-sn*side+cs*fwd);
      const lift=Math.min(Math.max(0,floor+.07),o.flex*travel*.54);
      o.y0=floor-up*cp-o.z*sp*growth-lift;o.arm=fwd;
      bottom=Math.max(bottom,o.y0);
    }
    if(fit&&isShark(species)){
      // Fit the resting pitch to the support envelope, not a single
      // ground normal. A giant can span two banks at once. Reuse these
      // heights: the front and back moment arms bracket the stable pose.
      let lo=-.31-tilt,hi=.31-tilt;
      for(let i=0;i<6;i++){
        const a=(lo+hi)*.5;
        let h=-Infinity,arm=0;
        for(const o of samples){const y=o.y0-a*o.arm;if(y>h){arm=o.arm;h=y;}}
        if(arm>0)lo=a;else hi=a;
      }
      const a=clamp(.5*(lo+hi),-.022,.022);
      let next=-Infinity;
      for(const o of samples)next=Math.max(next,o.y0-a*o.arm);
      if(next<bottom-.0005){restPitch+=a;bottom=next;}
    }
    return bottom+Math.min(.024,.003*lengths[species])*growth;
  }
  function beachStamp(position,yaw,species,growth,impact,source){
    if(!reef.pressBeach)return;
    // A continuous oval under the trunk, not under the ends of fins.
    const d=lengths[species]*growth*(species===SAIL?-.055:.043);
    reef.pressBeach(position.x+Math.sin(yaw)*d,position.z+Math.cos(yaw)*d,yaw,
      lengths[species]*growth*.56,(sideBellies[species]?bellyDepths[species]*1.72:widths[species])*growth,impact,source);
  }
  let airborne=false,airCrossed=false,canBreach=true,waitBreach=0,wetEntry=0,breachCount=0,waterEntries=0,remoteWet=true;
  let eventState=null,sharkPack=null,fisher=null,liftHeld=false,deckFatal=false,lastEventAt=-100;
  const eventProbe=v(),eventEye=v(),eventLook=v(),roomAnchor=v(),hitDirection=v(),quakeEpicenter=v();
  let oceanClock=null,roomSignals=null;
  const recentRoom=[],roomHistoryPool=[],roomSignalPair=[null,null];
  const remoteSignal={position:v(),velocity:v(),heading:0},localSignal={position:v(),velocity:v(),heading:0};
  function recycleRoomSample(entry){if(roomHistoryPool.length<420)roomHistoryPool.push(entry);}
  function clearRoomHistory(){while(recentRoom.length)recycleRoomSample(recentRoom.pop());}
  const remoteSchoolDeaths=new Map(),sharedApexDeaths=new Map();
  function hashMark(key,mask,flag){
    let n=2166136261;
    for(let i=0;i<key.length;i++)n=Math.imul(n^key.charCodeAt(i),16777619);
    n^=n>>>16;
    return flag|(n&mask);
  }
  const shoalMark=key=>hashMark(key,32767,32768),apexMark=id=>hashMark(id,16383,16384);
  function resetSharedReef(){streamRoom=false;roomSignals=null;clearRoomHistory();remoteSchoolDeaths.clear();sharedApexDeaths.clear();}
  let streamRoom=false;
  function sampleRoomPlayers(){
    if(oceanClock===null||!inRoom||!roomLive){roomSignals=null;return;}
    streamRoom=true;
    const entry=roomHistoryPool.pop()??{position:v(),velocity:v()};
    entry.t=tick;entry.position.copy(p);entry.velocity.copy(velocity);
    entry.heading=heading;entry.active=health>0&&!airborne&&!liftHeld;
    recentRoom.push(entry);
    while(recentRoom.length>5&&tick-recentRoom[0].t>1.65)recycleRoomSample(recentRoom.shift());
    const desired=tick-clamp((timeline.delay||380)*.001,.29,.61);
    let b=recentRoom.findIndex(q=>q.t>=desired);
    if(b<0)b=recentRoom.length-1;
    const a=recentRoom[Math.max(0,b-1)],z=recentRoom[b],f=clamp((desired-a.t)/Math.max(.001,z.t-a.t),0,1);
    localSignal.position.copy(a.position).lerp(z.position,f);localSignal.velocity.copy(a.velocity).lerp(z.velocity,f);
    localSignal.heading=turn(a.heading,z.heading,f);
    const remote=timeline.display;
    let remoteActive=Boolean(remote?.fresh&&remotePose?.active&&peerHealth>0);
    if(remoteActive){
      remoteSignal.position.fromArray(remote.p);remoteSignal.heading=remote.yaw;
      remoteSignal.velocity.set(remote.vx,remote.vy,remote.vz).clampLength(0,20);
    }
    const us=entry.active?localSignal:null,friend=remoteActive?remoteSignal:null;
    const i=lobby.role()==="host"?0:1;
    roomSignalPair[i]=us;roomSignalPair[1-i]=friend;
    roomSignals=roomSignalPair;
  }
  let publicMaxHP=0,publicSwallowed=false,impactBruise=0,bruiseUntil=0;
  const localMaxHealth=()=>inEvolution&&publicMaxHP>0?publicMaxHP:maxHealthFor(options.fish);
  let health=localMaxHealth(),tiredUntil=0,healAfter=0,lastHurt=-10,biteAt=-10,biteUntil=0,attackYaw=0,attackAim=0,biteSerial=0;
  let stirAt=-10,stirPulseUntil=0,lastWake=-10,stirCount=0,chewCount=0,attackCount=0,damageTaken=0;
  let peerBiteAt=-10,peerBiteSeq=-1,peerStirArmed=true,peerWakeAt=-10,historyAt=-10;
  let shockAt=-10,peerShockAt=-10,shockReady=0,peerShockReady=0;
  let puffAt=-Infinity,puffAmount=0;
  function resetPuff(){puffAt=-Infinity;puffAmount=0;}
  const puffWait=(stamp=performance.now())=>inEvolution?Math.max(0,Number(evolution?.puffWait)||0):
    Math.max(0,(puffAt+PUFF_COOLDOWN-stamp)*.001);
  const localPuff=(stamp=performance.now())=>options.fish===PORCUPINE&&!hideActive&&health>0?
    (inEvolution?clamp(Number(evolution?.puff)||0,0,1):puffEnvelope((stamp-puffAt)*.001)):0;
  const showPuffHud=makePuffHud(document.getElementById("hud"),inflateNow);
  function inflateNow(){
    if(mode!=="play"||options.fish!==PORCUPINE||hideActive||health<=0||airborne||grounded||liftHeld||
      ui.weatherOpen()||publicMod?.shown())return false;
    const stamp=performance.now(),wait=puffWait(stamp);
    if(wait>0){
      ui.actionFeedback?.("Надувание · ещё "+Math.ceil(wait)+" с",720);return false;
    }
    if(p.y>level(p.x,p.z)-.14*mutant||!contacts.canPuff(p,heading,pitch,roll,mutant)){
      ui.actionFeedback?.("Нужно больше места под водой",850);return false;
    }
    if(inEvolution){evolution?.activatePuff?.();return true;}
    puffAt=stamp;
    ui.actionFeedback?.("Шипы подняты · меньше урона",830);
    actorStatus();return true;
  }
  const shockLeft=()=>Math.max(0,Math.ceil((shockReady-performance.now())/100)/10);
  const trail=[],aimVector=v(),biteOrigin=v(),peerPoint=v(),recoil=v();
  // Body size still matters for bite damage. The health pool is a separate
  // species stat and is not changed by growth barrels, admin size, or packets.
  const skin=bites.anatomy;
  const preySet=[],nearShoal=scene.children.find(o=>o.isInstancedMesh&&o.name==="Стаи ставрид");
  const feeding=makePredation(T,scene,nearShoal);
  const shoalSlots=[],eaten=new Map(),shoalMatrix=new T.Matrix4(),shoalCentre=v();
  serverRoster=createServerRoster({
    pause:document.getElementById("pause"),species:FISH_SPECIES,localId:()=>evolution?.selfId,
    fetchPage:(cursor,controller)=>evolution.fetchRoster(cursor,controller),
    portrait:id=>document.getElementById("fishTabs")?.children[id]?.querySelector("svg")
  });
  serverRoster.setView(mode,inEvolution);
  const lengths=FISH_SPECIES.map(k=>k.length);lengths[APEX]=6.0;
  const jawSizes=[.109,.116,.14,.106,.225,.138,.184,.111,.263,0,.19,0,.034,.031,.34].map((r,i)=>r*(i===APEX?1:rigScale(i)));
  const gape=[.243,.255,.245,.25,.369,.28,.302,.25,.444,0,.338,.86,.114,.109,.56].map((r,i)=>r*(i===APEX?1:rigScale(i)));
  let killed=0,damageDealt=0,deathCount=0,protectedUntil=0,deadAt=-10;
  let hurtSerial=0,hurtBy=0,wound=null,peerHealth=100,peerInjury=-1,peerAttack=0,peerWound=-1,peerDeath=false;
  const targetHealth=(species,scale=1)=>Math.max(.0023,Math.pow((lengths[species]??2)*scale*.5,1.35));
  function hitDamage(attacker,target,scale=1){
    return clamp(Math.round(BITERS[attacker][2]*Math.pow(attacker===APEX?1:rigScale(attacker),1.35)/targetHealth(target,scale)),1,100);
  }
  function registerPrey(actor,type,schoolIndex=-1){
    skin.prepare(actor);
    const maxHealth=maxHealthFor(type);
    const state={actor,type,schoolIndex,health:maxHealth,maxHealth,hurt:-100,death:-100,serial:actor.root.userData.life,spot:v(),tilt:new T.Quaternion(),kick:v()};
    preySet.push(state);
    return state;
  }
  if(nearShoal)nearShoal.userData.skipFish=(group,index,t,slot)=>{
    if(inEvolution)return true;
    // Instanced fish change their GPU slot as the camera crosses tile
    // boundaries, so only use a persistent school/member ID to track a kill.
    const key=group.x+":"+group.z+":"+index;
    if((eaten.get(key)??0)>t)return true;
    if(streamRoom&&remoteSchoolDeaths.size){
      const killed=remoteSchoolDeaths.get(shoalMark(key));
      if(killed&&t<killed.until&&(group.x-killed.x)**2+(group.z-killed.z)**2<38*38)return true;
    }
    shoalSlots[slot]=key;return false;
  };
  function resetHunt(){
    killed=damageDealt=deathCount=protectedUntil=hurtSerial=hurtBy=0;deadAt=-10;wound=null;
    feeding.clear();eaten.clear();resetSharedReef();skin.clear(fish);skin.clear(other);
    for(const s of preySet){
      s.health=s.maxHealth;s.hurt=s.death=-100;s.swallowed=false;skin.clear(s.actor);
      if(s.size&&s.type!==APEX)s.actor.root.scale.setScalar(s.size);
      if(s.type!==APEX)s.actor.root.visible=s.schoolIndex<0||!options.economy||s.schoolIndex%2===0;
    }
  }
  function updatePrey(dt){
    for(const s of preySet){
      const {actor,type}=s,r=actor.root;
      if(type===APEX&&s.serial!==r.userData.life){
        s.serial=r.userData.life;s.health=s.maxHealth;s.hurt=s.death=-100;skin.clear(actor);
      }
      if(s.health<=0){
        // The white shark supplies its own death animation and life cycle.
        if(type===APEX)continue;
        const age=tick-s.death;
        if(s.swallowed&&age<27){
          // The catch animation owns the dead body until it clears the lips.
          if(age>=.54)r.visible=false;
        }else if(age<2.55){
          r.position.copy(s.spot).addScaledVector(s.kick,.24*(1-Math.exp(-age*3.2)));
          r.position.y=Math.max(reef.height(r.position.x,r.position.z)+.22,r.position.y-.27*age);
          r.quaternion.copy(s.tilt);r.rotateZ(2.76*(1-Math.exp(-age*2.5)));
          r.scale.setScalar(s.size*(1-clamp((age-1.72)/.83,0,1)));
        }else if(age<27)r.visible=false;
        else{
          r.scale.setScalar(s.size);r.visible=s.schoolIndex<0||!options.economy||s.schoolIndex%2===0;
          s.health=s.maxHealth;s.hurt=s.death=-100;s.swallowed=false;skin.clear(actor);
        }
        continue;
      }
      const age=tick-s.hurt;
      if(s.health<s.maxHealth&&age>9){
        s.health=Math.min(s.maxHealth,s.health+dt*4.8);skin.heal(actor,100*healthFraction(s.health,s.maxHealth));
      }
      if(type!==APEX&&r.visible&&age<1.45){
        // Counterstroke, then a quick return to the shoal. Animate relative
        // to its path, never by repeatedly adding to the previous frame.
        const push=.57*Math.sin(Math.PI*age/1.45)*Math.exp(-.83*age);
        q.copy(r.position).addScaledVector(s.kick,push);
        if(isFree(q.x,q.y,q.z,.23))r.position.copy(q);
        r.rotation.z+=.31*Math.sin(18*age)*Math.exp(-2.5*age);
      }
    }
    feeding.update(tick);
    const now=oceanClock??tick;
    if(eaten.size)for(const [key,end] of eaten)if(end<now)eaten.delete(key);
    if(remoteSchoolDeaths.size)for(const [key,m] of remoteSchoolDeaths)if(m.until<now)remoteSchoolDeaths.delete(key);
    if(sharedApexDeaths.size)for(const [key,m] of sharedApexDeaths)if(m.t+185<now)sharedApexDeaths.delete(key);
  }
  function findTarget(origin,forward,reach,width){
    let chosen=null;
    const consider=(h,s)=>{
      if(h&&(!chosen||h.score<chosen.hit.score))chosen={hit:h,state:s};
    };
    if(inRoom&&other?.root.visible&&timeline.display?.fresh&&peerHealth>0&&other.root.position.y<level(other.root.position.x,other.root.position.z)+.13){
      consider(skin.cast(origin,forward,reach,other,width),{actor:other,type:otherSpecies,peer:true});
    }
    for(const s of preySet){
      const r=s.actor.root;
      if(!r.visible||s.health<=0||r.userData.dead||origin.distanceToSquared(r.position)>(reach+lengths[s.type]*r.scale.x*.84)**2)continue;
      consider(skin.cast(origin,forward,reach,s.actor,width),s);
    }
    if(nearShoal?.visible){
      for(let n=0;n<nearShoal.count;n++){
        const key=shoalSlots[n];if(!key||eaten.has(key))continue;
        nearShoal.getMatrixAt(n,shoalMatrix);
        shoalCentre.setFromMatrixPosition(shoalMatrix);
        if(eyeDistance(nearShoal,shoalCentre,origin)>(reach+.65)**2)continue;
        consider(skin.small(origin,forward,reach,nearShoal,n,width),{key,slot:n});
      }
    }
    return chosen;
  }
  function eyeDistance(mesh,point,origin){return point.applyMatrix4(mesh.matrixWorld).distanceToSquared(origin);}
  function struck(s,hit,idx,forward){
    if(s.key!=null){
      feeding.take(fish.root,idx,null,0,s.slot,shoalMark(s.key),tick,hit.point);
      eaten.set(s.key,(oceanClock??tick)+26);
      if(inRoom&&roomLive)lobby.markEcology(shoalMark(s.key));
      killed++;damageDealt+=maxHealthFor(7);
      ui.actionFeedback?.("Добыча",620);return;
    }
    if(s.peer){
      // The remote player simulates its own HP. Show contact now; sync the
      // actual location and death on the next owner-verified health sample.
      if(idx!==EEL)skin.wound(s.actor,hit,jawSizes[idx]/rigScale(s.type));
      ui.actionFeedback?.(idx===EEL?"Разряд":"Укус",480);return;
    }
    const r=s.actor.root;
    const d=Math.min(Math.ceil(s.health),hitDamage(idx,s.type,r.scale.x));
    s.health=Math.max(0,s.health-d);s.hurt=tick;damageDealt+=d;
    s.kick.copy(forward);
    if(idx!==EEL)skin.wound(s.actor,hit,jawSizes[idx]/rigScale(s.type));
    if(s.health===0){
      killed++;s.death=tick;s.spot.copy(r.position);s.tilt.copy(r.quaternion);s.size=r.scale.x;
      if(s.type===APEX){
        const id=s.actor.inspect?.().sharedId;
        if(inRoom&&oceanClock!==null&&id){
          s.actor.killShared?.(id,oceanClock);lobby.markEcology(apexMark(id));
        }else s.actor.kill?.();
      }else{
        const mark=preySet.indexOf(s)+1;
        s.swallowed=feeding.take(fish.root,idx,r,lengths[s.type]*s.size,null,mark,tick,hit.point);
        if(inRoom&&roomLive)lobby.markEcology(mark);
      }
      ui.actionFeedback?.(s.type===APEX?"Акула побеждена":"Добыча",790);
    }else{
      if(s.type===APEX)s.actor.repel?.();
      ui.actionFeedback?.("−"+d+" · осталось "+Math.ceil(s.health)+" HP",730);
    }
  }
  onEcoEvent=(mark,packet)=>{
    if(!inRoom||!roomLive)return;
    const now=lobby.worldTime()??tick;
    if(mark&32768){
      remoteSchoolDeaths.set(mark,{until:now+26,x:packet.p[0],z:packet.p[2]});
      // Reconstruct the visual from the existing kill mark, never from an
      // unconfirmed attack. No extra damage or motion packets are needed.
      if(other?.root.visible&&otherSpecies===packet.species&&nearShoal?.visible){
        for(let n=0;n<nearShoal.count;n++){
          const key=shoalSlots[n];if(!key||eaten.has(key)||shoalMark(key)!==mark)continue;
          nearShoal.getMatrixAt(n,shoalMatrix);
          if(eyeDistance(nearShoal,shoalCentre.setFromMatrixPosition(shoalMatrix),other.root.position)>25)continue;
          feeding.take(other.root,otherSpecies,null,0,n,mark,tick);break;
        }
      }
      return;
    }
    if(mark&16384){sharedApexDeaths.set(mark,{t:now,applied:false});return;}
    const state=preySet[mark-1];
    if(!state||state.type===APEX||state.health<=0||state.actor.root.position.distanceToSquared(eventProbe.fromArray(packet.p))>2500)return;
    const r=state.actor.root;
    state.health=0;state.death=tick;state.spot.copy(r.position);state.tilt.copy(r.quaternion);state.size=r.scale.x;
    state.kick.set(0,0,0);
    state.swallowed=r.visible&&feeding.take(otherSpecies===packet.species?other?.root:null,packet.species,r,lengths[state.type]*state.size,null,mark,tick,r.position);
  };
  function predatorBite(origin,direction,reach){
    if(mode!=="play"||health===0||airborne||tick<protectedUntil||tick-lastHurt<.40)return false;
    const start=origin.clone().addScaledVector(direction,-.7);
    const hit=skin.cast(start,direction,reach+.7,fish,gape[APEX]);
    return !!hit&&hurtFrom({species:APEX,yaw:Math.atan2(direction.x,direction.z)},hit);
  }
  function readPeerLife(packet){
    if(Number.isFinite(packet.health)){
      const was=peerHealth;
      peerHealth=clamp(Math.ceil(packet.health),0,100);
      peerAttack=packet.hurtBy??0;
      if(other){
        if(peerHealth===100){skin.clear(other);skin.ageScuff(other,0,true);}
        else skin.heal(other,peerHealth);
        // The room already sends the damage source, health and pose. A
        // terrain scrape is not a bite and does not encode a missing chunk.
        if(peerHealth<was&&peerAttack===TERRAIN_HURT&&other.root.visible){
          skin.scuff(other,-Math.sin(packet.yaw),-Math.cos(packet.yaw),1.42);
        }
      }
      if(peerHealth===0&&was>0){
        peerDeath=true;
        if(peerAttack!==FISHER_HURT&&other?.root.visible)feeding.scatter(other.root.position,packet.hurtSerial??0,tick);
        if(peerAttack===options.fish&&tick-biteAt<2.4)killed++;
        ui.actionFeedback?.(peerAttack===FISHER_HURT?"Рыбак поймал друга":"Рыба соперника погибла",1350);
      }
      if(peerHealth>0)peerDeath=false;
      if(packet.hasWound&&packet.hurtSerial!==peerInjury)peerInjury=packet.hurtSerial;
      if(!packet.hasWound){peerInjury=-1;peerWound=-1;}
      if(peerHealth<was&&peerAttack===options.fish&&tick-biteAt<2.4){
        // The owner sends a percent, not exact remaining hit points.
        damageDealt+=(was-peerHealth)*maxHealthFor(packet.species)/100;
        if(peerHealth>0)ui.actionFeedback?.((options.fish===EEL?"Разряд":"Укус")+" · осталось "+peerHealth+"%",690);
      }
    }else if(Number.isInteger(packet.wound)&&peerInjury>=0&&peerInjury!==peerWound&&other&&peerHealth>0){
      skin.restore(other,packet.wound,(jawSizes[peerAttack]??.14)/rigScale(otherSpecies));peerWound=peerInjury;
    }
  }
  function lifeStep(dt){
    if(inEvolution){
      // The public server applies damage, recovery and respawn. A client
      // cannot heal early or send a local death/revival into the ocean.
      if(health>0){
        if(tick>=bruiseUntil)impactBruise=Math.max(0,impactBruise-5.75*dt);
        return true;
      }
      velocity.setScalar(0);stroke.setScalar(0);speed=0;clearInput();
      const age=Math.max(0,tick-deadAt);
      fish.root.visible=!publicSwallowed||age<.25;
      fish.root.position.copy(p);
      fish.root.position.y=Math.max(reef.height(p.x,p.z)+.07,p.y-Math.min(.47,age*.19));
      fish.root.rotation.z=2.49*(1-Math.exp(-age*3.2));
      return false;
    }
    if(health<=0){
      if(tick>=tiredUntil){
        // This is a new life at the lagoon, not a stamina timeout in place.
        spawn(false);health=localMaxHealth();deckFatal=false;fish.root.visible=true;protectedUntil=tick+3.0;healAfter=0;tiredUntil=0;
        wound=null;skin.clear(fish);skin.ageScuff(fish,0,true);trail.length=0;clearInput();lastHurt=-10;
        ui.notify("Снова на рифе · 3 с защиты",2150);actorStatus();
      }else{
        const age=tick-deadAt;
        velocity.set(0,0,0);speed=0;
        // A caught fish lies on deck while the boat leaves. Do not sink it through the hull.
        const onDeck=deckFatal;
        if(!onDeck)p.y=Math.max(reef.height(p.x,p.z)+.31,p.y-dt*.28);
        fish.root.position.copy(p);
        if(!onDeck)fish.root.rotation.z=2.73*(1-Math.exp(-age*2.75));
        // Allow the camera to keep framing the fish without accepting input.
        return false;
      }
    }
    const max=localMaxHealth();
    if(tick>healAfter&&health<max){
      health=Math.min(max,health+dt*5.75);skin.heal(fish,100*healthFraction(health,max));
      if(health===max)wound=null;
    }
    return true;
  }
  function lookVector(yaw,aim,out=aimVector){return out.set(Math.sin(yaw)*Math.cos(aim),Math.sin(aim),Math.cos(yaw)*Math.cos(aim));}
  function mouthAt(position,yaw,aim,idx,size=1){
    const towards=lookVector(yaw,aim);
    return biteOrigin.copy(position).addScaledVector(towards,BITERS[idx][0]*size);
  }
  function biteAnim(age,species=options.fish){
    if(age<0||age>.49)return 0;
    if(species===PIRANHA){
      const open=clamp(age/.066,0,1),snap=clamp((age-.089)/.137,0,1);
      return (open*open*(3-2*open))*(1-snap)*(1-snap);
    }
    return age<.15?Math.sin(age/.15*Math.PI*.5):Math.pow(Math.max(0,1-(age-.15)/.34),2.5);
  }
  function resetActions(){
    deckFatal=false;fish.root.visible=true;skin.ageScuff(fish,0,true);lastScuff=-10;health=localMaxHealth();tiredUntil=0;healAfter=0;lastHurt=-10;biteAt=-10;biteUntil=0;biteSerial=0;stirAt=-10;stirPulseUntil=0;lastWake=-10;
    stirCount=0;chewCount=0;attackCount=0;damageTaken=0;trail.length=0;historyAt=-10;resetPeerAction();
    resetElectric();resetPuff();sand.clear();bites.clear();splashes.clear?.();resetHunt();
  }
  function resetElectric(){
    shockAt=peerShockAt=-10;shockReady=peerShockReady=0;electric.clear();
  }
  resetPeerAction=()=>{peerHealth=100;peerDeath=false;peerWound=peerInjury=-1;skin.clear(other);peerBiteAt=peerShockAt=-10;peerShockReady=0;peerBiteSeq=-1;peerStirArmed=true;peerWakeAt=-10;};
  const level=(x,z,t=tick)=>reef.surface?.(x,z,oceanClock===null?t:oceanClock+(t-tick))??0;
  function splashCrossing(kind,time,dt,strength){
    const a=lastPosition.y-level(lastPosition.x,lastPosition.z,time-dt);
    const b=p.y-level(p.x,p.z,time), denom=a-b;
    const f=Math.abs(denom)>.0001?clamp(a/denom,0,1):1;
    const x=lerp(lastPosition.x,p.x,f),z=lerp(lastPosition.z,p.z,f);
    const t=time-dt*(1-f), y=level(x,z,t);
    splashes.emit(x,y,z,strength,{kind,vx:velocity.x,vy:velocity.y,vz:velocity.z,width:SPRAY_WIDTH[options.fish],
      time:oceanClock===null?t:oceanClock+(t-tick)});
  }
  const thunder=makeThunderAudio({
    context:()=>audio,
    isAudible:()=>options.sound&&mode==="play",
    isSubmerged:()=>camera.position.y<level(camera.position.x,camera.position.z)
  });
  reef.onLightning=event=>thunder.strike(event);
  const isFree=(x,y,z,clear=.48)=>Number.isFinite(x)&&Number.isFinite(z)&&y>reef.height(x,z)+clear&&reef.canSwim(x,y,z);
  // A shallow reef overhang is a place to steer through deliberately. The
  // open-wall helper would otherwise pick a side before the nose even enters.
  function nearArch(q){
    if(Math.abs(q.x)<8.6&&Math.abs(q.z)<4.8&&q.y>-13.5&&q.y<-6.25)return true;
    for(const h of reef.refuges??[]){
      if(Math.abs(q.y-h.y)>1.43)continue;
      const x=q.x-h.x,z=q.z-h.z;
      if(Math.abs(x*h.c-z*h.s)<2.35&&Math.abs(x*h.s+z*h.c)<3.7)return true;
    }
    return false;
  }
  function clearArchLine(x,y,z,dx,dz){
    // In the middle of a pass, retain the actual centre/stone collision
    // but do not let the anticipatory fin/nose envelope stall small fish.
    const along=Math.hypot(dx,dz);
    if(along<.00001||options.fish===WHALE||options.fish===MAKO||options.fish===SAIL)return false;
    if(Math.abs(x)<.95&&Math.abs(z)<3.15&&y>-13.5&&y<-6.25&&Math.abs(dz)>.91*along)return true;
    for(const h of reef.refuges??[]){
      if(Math.abs(y-h.y)>1.37)continue;
      const u=x-h.x,v=z-h.z;
      if(Math.abs(u*h.c-v*h.s)<.75*h.scale&&Math.abs(u*h.s+v*h.c)<2.78&&
        Math.abs(dx*h.s+dz*h.c)>.91*along)return true;
    }
    return false;
  }
  let gliding=false,manualPassage=false,lastScuff=-10;
  let lastImpact=-10,lastSolid=-10;
  // A point query should not reuse the heavier camera/spawn clearance.
  // Body sections check the rest of the fish against the physical geometry.
  const playerGap=clear=>clamp(clear*.45,.16*rigScale(options.fish),.48);
  const playerPad=clear=>clamp(clear*.10,.045*rigScale(options.fish),.105);
  const playerOpen=(x,y,z,clear)=>roundSwimOpen(x,y,z,playerPad(clear),playerGap(clear));
  function strikeSolid(nx,nz,x,z,part){
    // Only a new encounter counts. Pressing against the same wall cannot
    // retrigger the brake or drain HP, even after the damage timer expires.
    const fresh=tick-lastSolid>.58;
    lastSolid=tick;
    if(hideActive||!fresh||tick-lastImpact<1.55||airborne||wetEntry>0||health<=0||liftHeld)return false;
    const vertical=!nx&&!nz,[cruise,burst]=SWIM[options.fish];
    const threshold=Math.min(vertical?6:Infinity,Math.max(5.4,cruise+.72,Math.min(9.4,burst*.65)));
    const pace=velocity.length();
    if(pace<threshold)return false;
    let impact=vertical?Math.abs(velocity.y):-(velocity.x*nx+velocity.z*nz);
    if(!vertical){
      // A 2-D wall normal overestimates the blow when a shallow seabed
      // rises into a fast swimmer. Resolve that contact in 3-D instead.
      const sx=x+(part?.x??0),sz=z+(part?.z??0),gap=part?.h??playerGap(SWIM[options.fish][5]*mutant);
      if(p.y+(part?.y??0)<=reef.height(sx,sz)+gap+.001){
        const gx=(reef.height(sx+.09,sz)-reef.height(sx-.09,sz))/.18;
        const gz=(reef.height(sx,sz+.09)-reef.height(sx,sz-.09))/.18;
        impact=(gx*velocity.x+gz*velocity.z-velocity.y)/Math.hypot(gx,1,gz);
      }
    }
    if(impact<Math.max(threshold,pace*.64))return false;
    const severity=clamp((impact-threshold)/((vertical?7.7:burst)-threshold),0,1);
    lastImpact=lastScuff=tick;
    if(tick>=protectedUntil){
      const damage=2+Math.round(4*severity);
      if(!inEvolution)mildEventHit(damage,"Удар",TERRAIN_HURT);
      else {
        // A short local bruise preserves hard-impact feedback without
        // overriding the public server's death and health ledger.
        const extra=Math.max(0,Math.min(damage,health-1-impactBruise));
        if(extra>.1){
          impactBruise+=extra;bruiseUntil=tick+4.3;
          ui.actionFeedback("Ушиб · −"+Math.ceil(extra)+" HP",680,true);
        }
      }
    }
    skin.scuff(fish,vertical?-Math.sin(heading):nx,vertical?-Math.cos(heading):nz,1.42);
    // Spend the impulse without a sideways turn. The small recoil is
    // integrated by normal swept movement and never pushes through rock.
    stroke.set(0,0,0);
    if(vertical)velocity.multiplyScalar(.22).y=0;
    else velocity.set(nx*(.9+.55*severity),velocity.y*.22,nz*(.9+.55*severity));
    return true;
  }
  function moveHorizontal(dt,clear){
    // Keep the centre test in the narrow passage, where wide fin feelers
    // would otherwise block a visibly clear line.
    // Only dry ground is a shoreline limit. A metre of draw-ahead clearance
    // above the tide used to act like a wall even with water ahead.
    const swimOK=(x,z)=>reef.height(x,z)<level(x,z)-.035&&playerOpen(x,p.y,z,clear)&&
      ((!hideActive&&manualPassage&&clearArchLine(x,p.y,z,x-p.x,z-p.z))||contacts.clearStep(x,p.y,z));
    const was=Math.hypot(velocity.x,velocity.z);
    gliding=contacts.slide(velocity,steer,dt,swimOK,strikeSolid);
    const hit=gliding?contacts.wallNormal?.():null;
    if(hit&&!airborne&&was>1.25&&tick-lastScuff>1.15){
      lastScuff=tick;
      skin.scuff(fish,hit.nx,hit.nz,clamp(was*.13,.36,1));
    }
  }
  function verticalStep(ny,clear){
    const t=contacts.fraction(0,ny-p.y,0);
    const next=p.y+(ny-p.y)*t;
    if(playerOpen(p.x,next,p.z,clear)&&contacts.clearStep(p.x,next,p.z))p.y=next;
    else {strikeSolid(0,0);return false;}
    return t===1;
  }
  function stirAtPoint(position,yaw,power,manual=false){
    const range=manual?2.55:1.58;
    if(position.y>level(position.x,position.z)-.08||!sand.canStir(position.x,position.y,position.z,range))return false;
    return sand.emit(position.x,position.z,yaw,power,{manual})!==false;
  }
  stirNow=()=>{
    if(mode!=="play"||hideLocked||health<=0||gameDialogOpen()||tick-stirAt<.76)return;
    if(!stirAtPoint(p,cameraMouse.yaw,1.33,true)){
      if(tick-stirAt>1.7){ui.notify("Подплыви ближе к песчаному дну",1800);stirAt=tick-.57;}
      return;
    }
    stirAt=tick;stirPulseUntil=tick+.57;stirCount++;
    if(options.sound)splashSound(.31);
  };
  function impactFor(idx,origin,direction,yaw,remoteVisual=false){
    if(!REEF_EATERS.has(idx))return false;
    const start=origin.clone().addScaledVector(direction,-BITERS[idx][0]);
    const hit=bites.pickReef(start,direction,BITERS[idx][1]+BITERS[idx][0]+.29);
    if(!hit)return false;
    bites.impactReef(hit.point,hit.normal,yaw,idx===6?1.22:.73);
    if(!remoteVisual){chewCount++;ui.actionFeedback?.("Риф",540);splashSound(.25);}
    return true;
  }
  // Aimed pulse: reuse the animated skin/occlusion query, not a sphere
  // through a wall. No jaw holes, violent lunge or extra velocity on a miss.
  // Only hugely enlarged fish need extra reach beyond the front of the body.
  const pulseReach=size=>Math.max(EEL_RANGE,1.26*size);
  const pulseWidth=size=>gape[EEL]*Math.min(1.25,Math.sqrt(size));
  function dischargeNow(){
    const now=performance.now();
    if(now<shockReady)return;
    const yaw=cameraMouse.yaw,aim=cameraMouse.pitch;
    const forward=lookVector(yaw,aim);
    const chosen=inEvolution?null:findTarget(p,forward,pulseReach(mutant),pulseWidth(mutant));
    const end=inEvolution?evolution.bite():chosen?.hit.point;
    // Public target selection is run by the Evolution client. Don't spend a
    // cooldown while its guide says out of range or after a lost connection.
    if(inEvolution&&!end)return;
    shockReady=now+1000*EEL_COOLDOWN;shockAt=biteAt=tick;
    attackCount++;attackYaw=yaw;attackAim=aim;
    // The high bit means this pulse already settled on a local NPC. The
    // friend's client should play the effect, not hit a second fish.
    biteSerial=((biteSerial+1)&1)|(chosen&&!chosen.state.peer?2:0);
    biteUntil=tick+.61;
    electric.fire(p,mutant,heading,pitch,tick,end,1,fish?.root);
    if(chosen)struck(chosen.state,chosen.hit,EEL,forward);
    else if(!inEvolution)ui.actionFeedback?.("Разряд",450);
    actorStatus();
  }
  attackNow=()=>{
    if(hideActive){hideTagAction();return;}
    if(mode!=="play"||gameDialogOpen()||liftHeld||airborne||p.y>level(p.x,p.z)-.045||health<=0)return;
    const idx=options.fish,stats=BITERS[idx];
    if(idx===EEL){dischargeNow();return;}
    if(inEvolution){
      if(evolution.bite())attackCount++;
      return;
    }
    if(tick-biteAt<stats[3])return;
    biteAt=tick;biteUntil=tick+.61;biteSerial=(biteSerial+1)&3;attackCount++;
    attackYaw=cameraMouse.yaw;attackAim=cameraMouse.pitch;
    if(idx===WHALE){
      // Its wide mouth filters water and cannot injure another fish.
      ui.actionFeedback?.("Фильтрация воды",700);splashSound(.18);return;
    }
    const lunge=turn(heading,attackYaw,.52);
    if(contacts.clearTurn(idx,lunge,pitch,roll))heading=lunge;
    const origin=mouthAt(p,attackYaw,attackAim,idx,mutant),forward=aimVector;
    const chosen=findTarget(p,forward,(stats[0]+stats[1])*mutant,gape[idx]*mutant);
    const chewed=!chosen&&impactFor(idx,origin,forward,attackYaw);
    if(chosen){
      const {hit,state}=chosen;
      if(!state.peer)biteUntil=tick;
      struck(state,hit,idx,forward);
      bites.impactFish(hit.point,attackYaw,isShark(idx)?1.22:.91);splashSound(.39);
    }
    else if(!chewed)ui.actionFeedback?.("",220);
    if(!chewed)velocity.addScaledVector(forward,isShark(idx)?2.25:idx===PIRANHA?1.12:1.55);
  };
  function hurtFrom(packet,hit){
    if(health<=0||tick<protectedUntil||tick-lastHurt<.39||airborne)return false;
    const shock=packet.species===EEL;
    const raw=Math.min(hitDamage(packet.species,options.fish,mutant),shock?42:100);
    const d=Math.min(Math.ceil(health),shock?raw:Math.max(1,Math.round(puffDamage(raw,localPuff()))));
    health=Math.max(0,health-d);damageTaken+=d;healAfter=tick+6.7;lastHurt=tick;
    hurtSerial=(hurtSerial+1)&15;hurtBy=packet.species;wound=shock?null:skin.wound(fish,hit,jawSizes[hurtBy]/rigScale(options.fish));
    recoil.subVectors(p,hit.point);recoil.y=clamp(recoil.y,-.16,.24);
    if(recoil.lengthSq()<.01)recoil.set(Math.sin(packet.yaw),.03,Math.cos(packet.yaw));
    velocity.addScaledVector(recoil.normalize(),shock?.44:1.3);
    if(!shock){bites.impactFish(hit.point,packet.yaw,1.22);splashSound(.47);}
    if(health===0){
      feeding.scatter(hit.point,hurtSerial,tick);
      deathCount++;deadAt=tick;tiredUntil=tick+3.2;biteUntil=stirPulseUntil=0;clearInput();
      velocity.set(0,0,0);speed=0;ui.actionFeedback?.("Рыба погибла",1850,true);
      ui.notify("Возрождение на рифе через 3 секунды",3060);
    }else ui.actionFeedback?.((shock?"Разряд":localPuff()>.05?"Шипы смягчили укус":"Укус")+" · −"+d,760,true);
    actorStatus();return true;
  }
  onPeerAction=packet=>{
    if(!inRoom||!packet||!Number.isInteger(packet.species)||packet.species<0||packet.species>=SPECIES_COUNT)return;
    readPeerLife(packet);
    if(!packet.active||peerDeath)return;
    peerPoint.fromArray(packet.p);
    if(hideActive)return;
    if(!packet.stir)peerStirArmed=true;
    else if(peerStirArmed&&peerPoint.distanceToSquared(p)<48*48){
      peerStirArmed=false;stirAtPoint(peerPoint,packet.yaw,1.24,true);
    }
    if(!packet.bite){peerBiteSeq=-1;return;}
    if(packet.biteSeq===peerBiteSeq)return;
    peerBiteSeq=packet.biteSeq;peerBiteAt=tick;
    if(packet.species===WHALE)return;
    if(peerPoint.distanceToSquared(p)>48*48||peerPoint.y>level(peerPoint.x,peerPoint.z)+.16)return;
    const origin=mouthAt(peerPoint,packet.yaw,packet.pitch,packet.species,peerGrowth),forward=aimVector;
    if(packet.species===EEL){
      const now=performance.now();
      if(now<peerShockReady)return;
      // Allow minor arrival jitter, never duplicate a packet train. The
      // receiver owns its own HP. Rewinding across a rock would be unfair.
      peerShockReady=now+1000*(EEL_COOLDOWN-.20);peerShockAt=tick;
      const d=peerPoint.distanceTo(p),reach=pulseReach(peerGrowth);
      const hit=!(packet.biteSeq&2)&&d<reach+lengths[options.fish]*mutant*.74&&
        skin.cast(peerPoint,forward,reach,fish,pulseWidth(peerGrowth));
      const r=otherSpecies===EEL&&other?.root.visible?other.root:null;
      electric.fire(r?.position??peerPoint,peerGrowth,r?.rotation.y??packet.yaw,
        r?-r.rotation.x:packet.pitch,tick,hit?.point,clamp(1-d/14,0,.8),r);
      if(hit)hurtFrom(packet,hit);
      return;
    }
    const reach=(BITERS[packet.species][0]+BITERS[packet.species][1])*peerGrowth,radius=lengths[options.fish]*.56*mutant;
    let hit=skin.cast(peerPoint,forward,reach,fish,gape[packet.species]*peerGrowth);
    // Small rewind for both peers' interpolation delay; don't count a
    // fish that has already fled far beyond the range of the jaws.
    if(!hit&&p.distanceToSquared(peerPoint)<(reach+radius+2.25)**2){
      let previous=p;
      for(let i=trail.length-1;i>=0;i--){
        const h=trail[i];if(tick-h.t>.51)break;
        if(previous.distanceToSquared(h.p)<.055)continue;
        previous=h.p;
        hit=skin.cast(peerPoint,forward,reach,fish,gape[packet.species]*peerGrowth,h.p);
        if(hit){hit.point.add(p).sub(h.p);break;}
      }
    }
    if(hit)hurtFrom(packet,hit);
    else impactFor(packet.species,origin,forward,packet.yaw,true);
  };
  const peerBadge=document.getElementById("peerBadge"),peerBadgeName=document.getElementById("peerBadgeName"),peerBadgeInfo=document.getElementById("peerBadgeInfo");
  const badgeSpot=v(),badgeView=v();
  let badgeWidth=0,badgeHeight=0;
  const glowCanvas=document.createElement("canvas");glowCanvas.width=glowCanvas.height=64;
  const glowCtx=glowCanvas.getContext("2d");
  const radial=glowCtx.createRadialGradient(32,32,1,32,32,32);
  radial.addColorStop(0,"rgba(190,255,248,.80)");radial.addColorStop(.21,"rgba(127,243,231,.40)");
  radial.addColorStop(.53,"rgba(108,210,218,.11)");radial.addColorStop(1,"rgba(85,198,215,0)");
  glowCtx.fillStyle=radial;glowCtx.fillRect(0,0,64,64);
  const glowTexture=new T.CanvasTexture(glowCanvas);glowTexture.colorSpace=T.SRGBColorSpace;
  const peerGlow=new T.Sprite(new T.SpriteMaterial({map:glowTexture,transparent:true,depthWrite:false,fog:false,toneMapped:false,blending:T.AdditiveBlending,opacity:0}));
  peerGlow.visible=false;scene.add(peerGlow);
  let lastPeerBadge=null;
  function drawBadge(name,info,far){
    const text=[name,...info].join(" · "),wasHidden=peerBadge.hidden;
    if(text!==lastPeerBadge){
      lastPeerBadge=text;
      peerBadgeName.textContent=name;
      peerBadgeInfo.hidden=!info.length;
      peerBadgeInfo.textContent=info.join(" · ");
      peerBadge.toggleAttribute("data-low",peerHealth<45);
    }
    peerBadge.hidden=false;
    if(wasHidden||text!==peerBadge.dataset.caption||!badgeWidth){
      peerBadge.dataset.caption=text;
      badgeWidth=peerBadge.offsetWidth;badgeHeight=peerBadge.offsetHeight;
    }
    const width=canvas.clientWidth,height=canvas.clientHeight;
    const x=clamp((badgeSpot.x+1)*width*.5,6+badgeWidth*.5,width-6-badgeWidth*.5);
    const y=clamp((1-badgeSpot.y)*height*.5-5,badgeHeight+6,height-6);
    peerBadge.style.transform=`translate3d(${x.toFixed(2)}px,${y.toFixed(2)}px,0) translate(-50%,-100%)`;
    peerBadge.style.opacity=(.96-.18*far).toFixed(2);
  }
  window.addEventListener("resize",()=>{badgeWidth=0;});
  const schoolRoot=new T.Group(), school=[];scene.add(schoolRoot);
  if(makeSchoolFish){for(let i=0;i<20;i++){
    const type=i%2?1:3;
    const individual=makeSchoolFish(T,type);
    if(!individual?.root)continue;
    individual.root.scale.setScalar(.82+(i%7)*.05);schoolRoot.add(individual.root);
    school.push({individual,index:i,life:registerPrey(individual,type,i)});
  }}
  const wildlife=[];
  if(makeSchoolFish)for(const [type,cx,cz,lane,depth] of [[5,-7,-6,7.7,1.36],[6,8.5,6.2,4.8,2.2],[7,3.2,-13,3.2,2.0],[5,3.0,78,8.2,1.8]]){
    const actor=makeSchoolFish(T,type);if(!actor?.root)continue;
    actor.root.scale.setScalar(type===5?.73:type===6?.65:.58);schoolRoot.add(actor.root);
    wildlife.push({actor,type,cx,cz,lane,depth,life:registerPrey(actor,type),placed:false,contact:false});
  }
  const mini=()=>innerWidth<innerHeight;
  function resize(){
    lobbyDirty=true;
    const w=Math.max(300,innerWidth),h=Math.max(260,innerHeight);
    renderer.setPixelRatio(mobileRendering.pixelRatio(devicePixelRatio,options.economy,w,h));
    renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();
    reef.setLowQuality?.(options.economy);sand.setLowQuality(options.economy);quake.setLowQuality?.(options.economy);
    for(const actor of school)actor.individual.root.visible=!options.economy||actor.index%2===0;
  }
  addEventListener("resize",resize);resize();
  function drop(item){if(item?.root)scene.remove(item.root);item?.dispose?.();}
  function pick(i,prepared=null){
    const species=clamp(Number(i)|0,0,SPECIES_COUNT-1);
    options.fish=species;saveOptions();lobbyDirty=true;snapCamera=true;
    const old=fish,item=prepared??makeFish(T,species);fish=item;skin.prepare(fish);
    item.baseScale=item.root.scale.x;item.root.rotation.order="YXZ";item.root.position.copy(old?.root.position??fishStage);
    item.root.rotation.copy(old?.root.rotation??new T.Euler());
    scene.add(item.root);drop(old);
    if(ui.setSpecies)ui.setSpecies(species);
  }
  selectFish=i=>{if(canSelectFish(i))pick(i);};pick(options.fish);
  ui.setLobby({state:"idle",code:"",text:"Создайте комнату или введите код друга.",role:""});
  function safeFishingSpot(pos){
    const sea=level(pos.x,pos.z);
    if(pos.y>sea+.40||pos.y<sea-15||reef.refugeAt?.(pos.x,pos.y,pos.z))return false;
    for(let y=pos.y+.35;y<sea-.1;y+=.65)if(!isFree(pos.x,y,pos.z,.35))return false;
    return true;
  }
  function resetRoomEvent(){
    eventState=null;sharkPack?.clear();fisher?.clear();
    if(liftHeld){
      liftHeld=false;airborne=p.y>level(p.x,p.z);airCrossed=airborne;velocity.y=-.70;
    }
  }
  function startRoomEvent(evt){
    if(hideActive||!evt||!inRoom||!roomLive||(mode!=="play"&&mode!=="pause")||eventState)return false;
    const local=lobby.role()===evt.target;
    const src=local?p:remotePose?.active?eventProbe.fromArray(remotePose.p):null;
    if(!src||!Number.isFinite(src.y))return false;
    const fx=evt.kind===1?(sharkPack??=makeSharkPack(T,scene,reef)):(fisher??=makeFisher(T,scene,reef));
    fx.start(src,evt.seed,tick);
    eventState={...evt,local,fx,started:tick,struck:0};lastEventAt=tick;
    if(ui.weatherOpen())ui.toggleWeather(weather);
    if(mode==="play")ui.notify(evt.kind===1?(local?"Три акулы рядом":"Три акулы у друга"):(local?"Над тобой лодка":"Рыбак вышел за другом"),2100);
    return true;
  }
  function requestRoomEvent(kind,target){
    if(hideActive||!inRoom||!roomLive||mode!=="play"||!lobby.adminAllowed()||!(kind===1||kind===2)||eventState||tick-lastEventAt<1)return;
    if(target!=="host"&&target!=="guest")return;
    const src=target===lobby.role()?p:remotePose?.active?eventProbe.fromArray(remotePose.p):null;
    if(!src){ui.notify("Игрок ещё не в воде",1900);return;}
    if(kind===2&&!safeFishingSpot(src)){ui.notify("Для рыбака нужен открытый участок воды недалеко от поверхности",2300);return;}
    const localTarget=target===lobby.role();
    const overload=kind===2&&lobby.role()==="host"?breaksSkiff(localTarget?options.fish:remotePose?.species??0,localTarget?mutant:peerGrowth):undefined;
    const evt=lobby.admin(kind,target,overload);
    if(!evt)return;
    // The host admits requests so that no two events disagree between clients.
    if(lobby.role()==="host")startRoomEvent(evt);
    else ui.notify("Запрос отправлен хозяину",1450);
    actorStatus();
  }
  function playQuake(seed,center=p,strength=2){
    if(inEvolution||mode!=="play"||quake.active)return false;
    quakeEpicenter.copy(center);
    quake.start(quakeEpicenter,seed,lobby.worldTime()??tick,strength);
    ui.notify("Подводное землетрясение · "+({1:"слабое",2:"среднее",3:"сильное"}[strength]??"среднее"),2700);actorStatus();return true;
  }
  triggerQuake=(strength=2)=>{
    if(hideActive||mode!=="play"||quake.active)return false;
    if(!inRoom)return playQuake((Math.random()*0x100000000)>>>0,p,strength);
    if(!roomLive||!lobby.adminAllowed())return false;
    const evt=lobby.admin(3,"host",strength);
    if(!evt){ui.notify("Подожди несколько секунд после прошлого события",2250);return false;}
    if(lobby.role()==="host")return playQuake(evt.seed,p,evt.level);
    ui.notify("Запрос на землетрясение отправлен хозяину",2000);return true;
  };
  triggerAdmin=requestRoomEvent;
  onRoomEvent=evt=>{
    if(evt.kind===3){
      if(lobby.role()==="host")triggerQuake(evt.level);
      else playQuake(evt.seed,remotePose?.active?eventProbe.fromArray(remotePose.p):p,evt.level);
      return;
    }
    if(lobby.role()==="host")requestRoomEvent(evt.kind,evt.target);
    else startRoomEvent(evt);
  };
  function mildEventHit(amount,label,cause=APEX){
    if(health<=1||amount<=0)return;
    const d=Math.min(health-1,cause===APEX?puffDamage(amount,localPuff()):amount);
    health-=d;lastHurt=tick;healAfter=tick+4.3;damageTaken+=d;
    hurtSerial=(hurtSerial+1)&15;hurtBy=cause;wound=null;
    ui.actionFeedback?.(label+" · −"+Math.ceil(d),850,true);
    splashSound(.31);
  }
  function deckDeath(){
    if(health<=0)return;
    damageTaken+=health;health=0;deckFatal=true;lastHurt=deadAt=tick;hurtSerial=(hurtSerial+1)&15;
    hurtBy=FISHER_HURT;wound=null;deathCount++;tiredUntil=tick+3.2;
    biteUntil=stirPulseUntil=0;clearInput();velocity.set(0,0,0);resetMotion();speed=0;
    ui.actionFeedback?.("Рыбак поймал тебя",1850,true);
    ui.notify("Возрождение на рифе через 3 секунды",3060);
    actorStatus();
  }
  function stepRoomEvent(dt){
    const evt=eventState;
    if(!evt)return;
    if(!inRoom||!roomLive){resetRoomEvent();return;}
    const confirmedCatch=evt.kind===2&&!evt.local&&peerHealth<=0&&peerAttack===FISHER_HURT;
    const target=evt.local?p:other?.root.visible?other.root.position:(remotePose?.active||confirmedCatch&&remotePose?.p)?eventProbe.fromArray(remotePose.p):null;
    const idx=evt.local?options.fish:otherSpecies>=0?otherSpecies:remotePose?.species??0;
    const alive=!!target&&(evt.local?health>0:peerHealth>0);
    // The dead player still sends an inactive pose. Keep the boat alive through its outro.
    if(!alive&&evt.kind!==2){resetRoomEvent();return;}
    if(evt.kind===1)evt.fx.update(dt,tick,{target,alive,species:idx,heading:evt.local?heading:other?.root.rotation.y??remotePose?.yaw??0,pitch:evt.local?pitch:-(other?.root.rotation.x??0),
      onBite:({damage=5}={})=>{
        if(evt.local&&!airborne&&tick>=protectedUntil){mildEventHit(clamp(damage,1,5),"Укус");evt.struck++;}
        return true;
      }});
    else{
      const actorYaw=evt.local?heading:other?.root.rotation.y??remotePose?.yaw??0;
      const actorPitch=evt.local?pitch:-(other?.root.rotation.x??0);
      const actorRoll=evt.local?roll:other?.root.rotation.z??0;
      evt.fx.update(dt,tick,{
        target:target?{position:target,yaw:actorYaw,headOffset:BITERS[idx]?.[0]??.38,species:idx,pitch:actorPitch,roll:actorRoll,scale:evt.local?mutant:peerGrowth}:null,
        alive:alive||confirmedCatch&&!evt.fatal,breakHull:evt.breakHull,
        species:idx,yaw:actorYaw,pitch:actorPitch,
        onLift:(point,yaw,raise=.23,bank=0)=>{
          if(!point)return;
          if(!evt.local){
            if(other?.root){
              other.root.visible=true;other.root.position.copy(point);
              other.root.rotation.set(-raise,yaw,bank,"YXZ");
              other.update(dt,0,tick,{turn:.12,pitch:raise,outOfWater:point.y>level(point.x,point.z),bite:0});
              evt.deckPose??={position:v(),rotation:new T.Euler()};
              evt.deckPose.position.copy(point);evt.deckPose.rotation.copy(other.root.rotation);
            }
            return;
          }
          liftHeld=true;clearInput();velocity.set(0,0,0);resetMotion();speed=0;
          p.copy(point);airborne=p.y>level(p.x,p.z);heading=Number.isFinite(yaw)?yaw:heading;
          pitch=Number.isFinite(raise)?raise:0;roll=Number.isFinite(bank)?bank:0;
          fish.root.position.copy(p);fish.root.rotation.set(-pitch,heading,roll,"YXZ");
          fish.update(dt,0,tick,{turn:.14,pitch,outOfWater:airborne,bite:0});
        },
        onStrike:({fatal=false}={})=>{
          evt.struck++;
          if(fatal){evt.fatal=tick;if(evt.local){deckDeath();splashSound(.30);}}
          else if(evt.local)mildEventHit(7,"Удар на палубе");
        },
        onBreak:point=>{
          if(!point)return;
          const sea=level(point.x,point.z);
          splashes.emit(point.x,sea,point.z,1.94,{kind:"entry",vy:-7.8,width:1.65,time:oceanClock??tick});
          splashSound(.80);
          if(evt.local)ui.notify("Лодка не выдержала. Ты снова в воде",2550);
        },
        onRelease:({landed=false,broken=false}={})=>{
          if(!evt.local)return;
          liftHeld=false;
          if(!landed){
            const sea=level(p.x,p.z);
            airborne=p.y>sea;airCrossed=airborne;velocity.y=-.64;
            if(!airborne&&!broken){splashes.emit(p.x,sea,p.z,1.12);splashSound(.48);}
          }
        }
      });
      if(evt.fatal){
        const pose=evt.fx.deckPose?.(),shown=tick-evt.fatal<1.18;
        if(evt.local&&deckFatal){
          fish.root.visible=shown;
          if(pose){
            p.copy(pose.position);fish.root.position.copy(p);
            fish.root.rotation.set(-pose.pitch,pose.yaw,pose.roll,"YXZ");
          }
        }else if(!evt.local&&other&&evt.deckPose){
          // Render the settled pose even if the peer's health packet
          // arrives before our scene finishes the animation.
          other.root.visible=shown;
          if(pose){
            other.root.position.copy(pose.position);
            other.root.rotation.set(-pose.pitch,pose.yaw,pose.roll,"YXZ");
          }else{
            other.root.position.copy(evt.deckPose.position);
            other.root.rotation.copy(evt.deckPose.rotation);
          }
        }
      }
    }
    if(!evt.fx.inspect().active||tick-evt.started>17)resetRoomEvent();
  }
  function spawn(withFriend){
    energy.reset();
    const from=(withFriend&&lobby.role()==="guest"?-1:1)*1.5;
    const x=withFriend?from:0;
    let at=isFree(x,defaultSpawn.y,defaultSpawn.z)?v(x,defaultSpawn.y,defaultSpawn.z):defaultSpawn;
    if(withFriend&&lobby.role()==="guest"&&remotePose?.active){
      const [rx,ry,rz]=remotePose.p;
      for(let i=0;i<10;i++){
        const a=remotePose.yaw+Math.PI*.5+i*2.39,rad=2.2+(i>>2)*1.1,xx=rx+rad*Math.sin(a),zz=rz+rad*Math.cos(a);
        const yy=Math.min(level(xx,zz)-.85,Math.max(ry,reef.height(xx,zz)+1.4));
        if(isFree(xx,yy,zz,.7)){at=v(xx,yy,zz);break;}
      }
    }
    p.copy(at);lastPosition.copy(p);velocity.set(0,0,0);heading=0;pitch=0;roll=0;speed=0;turnRate=0;
    lastImpact=lastSolid=lastScuff=-10;contacts.resetWall();
    resetMotion();
    cameraMouse.yaw=0;cameraMouse.pitch=.015;cameraMouse.length=CHASE[options.fish];snapCamera=true;
    airborne=false;airCrossed=false;grounded=false;sandAtTime=-100;onStrand=settlingDraft=false;strandFold=0;shoreCarryX=shoreCarryZ=restPitch=restRoll=0;canBreach=true;waitBreach=wetEntry=0;breachCount=0;waterEntries=0;sandLandings=0;
  }
  function placeNearbyIslets(site,announce=true,remote=false){
    if(!site||!reef.placeTestIslets)return false;
    const {x,z,yaw}=site;
    if(![x,z,yaw].every(Number.isFinite))return false;
    const depthHint=Number.isFinite(site.y)?site.y:inRoom?undefined:p.y;
    if(testIslets&&testIslets.x===x&&testIslets.z===z&&testIslets.yaw===yaw&&testIslets.depthHint===depthHint)return true;
    if(reef.placeTestIslets(x,z,yaw,depthHint)===false)return false;
    testIslets={x,z,yaw,depthHint};
    if(announce)ui.notify(remote?"Друг создал островки · "+Math.round(Math.hypot(p.x-x,p.z-z))+" м":"Островки впереди · 10 м. W + пробел — выпрыгнуть на песок",3450);
    actorStatus();return true;
  }
  visitIsland=()=>{
    if(hideActive||inEvolution)return false;
    if(mode!=="play"||health<=0||liftHeld||airborne&&!grounded||eventState?.local){
      ui.notify("Попробуй, когда рыба свободно плывёт",2450);
      return false;
    }
    const yaw=unitAngle(cameraMouse.yaw);
    const site={x:p.x+Math.sin(yaw)*10,z:p.z+Math.cos(yaw)*10,yaw};
    if(!inRoom)return placeNearbyIslets(site);
    if(!lobby.adminAllowed())return false;
    const synced=lobby.islets?.(site.x,site.z,site.yaw);
    if(!synced){ui.notify("Не удалось обновить островки в лобби",2100);return false;}
    return placeNearbyIslets(synced);
  };
  onIslets=site=>{
    if(!hideActive&&(inRoom||mode==="lobby")&&lobby.hasRoom())placeNearbyIslets(site,mode==="play",true);
  };
  const hideArena=makeHideArena(T,scene);
  const tagSelf=v(),tagVector=v(),tagDirection=v();
  const hideSides=Object.freeze(["host","guest"]);
  let hideRound=null,hideSerial=0,hidePost=null,hideAimUntil=-Infinity,hideAimYaw=0,hideAimPitch=0;
  const hideReady=()=>mode==="play"&&inRoom&&roomLive&&remotePose?.active&&health>0&&!liftHeld&&peerHealth>0&&
    performance.now()-lastRemoteAt<2600&&lobby.hideSupported?.()===true;
  function hideSafeSeat(cfg,role,species){
    const direction=role===cfg.hider?1:-1;
    const clear=clamp(.60+lengths[species]*.12,.65,2.0);
    for(let i=0;i<49;i++){
      const reach=i?2.55*Math.sqrt(i):0,angle=i*2.399963;
      const dx=reach*Math.sin(angle),dz=direction*9.25+reach*Math.cos(angle);
      if(Math.hypot(dx,dz)>HIDE_DIAMETER*.40)continue;
      const x=cfg.x+dx,z=cfg.z+dz,sea=level(x,z),floor=reef.height(x,z);
      const y=Math.max(sea-4.3,floor+clear+1.28);
      if(y<sea-.78&&isFree(x,y,z,clear)&&hideRockFree(x,y,z,clear))return {x,y,z,yaw:Math.atan2(cfg.x-x,cfg.z-z)};
    }
    return null;
  }
  function showHideStatus(){
    const netRole=lobby.role(),cfg=hideRound?.cfg,showPost=hidePost&&performance.now()<hidePost.until;
    const q=hideRound?.state;
    ui.setHideAndSeek?.({
      connected:roomLive&&(inRoom||mode==="lobby"),supported:lobby.hideSupported?.()===true,host:netRole==="host",
      eligible:!!hideReady(),active:hideActive,phase:q?.phase??(showPost?"end":undefined),
      role:cfg?(netRole===cfg.hider?"hider":"seeker"):showPost?hidePost.role:undefined,
      remaining:q?.remaining,side:q?.size,nextShrink:q?.nextShrink,
      outside:hideActive&&(hideRound.localRate??0)>0,damageRate:hideRound?.localRate??0,hp:hideRound?.hp[netRole]??HIDE_HP,
      winner:showPost?hidePost.winner:null,reason:showPost?hidePost.reason:null,blind:hideRound?.blind??false,
      hiderRole:cfg?.hider,peerName,selfLength:lengths[options.fish],peerLength:lengths[remotePose?.species]
    });
  }
  function completeHide(result){
    const round=hideRound;
    if(!round||result.roundId!==round.cfg.roundId)return false;
    const role=lobby.role()===round.cfg.hider?"hider":"seeker";
    hideRound=null;hideActive=hideLocked=false;hideAimUntil=-Infinity;hideArena.clear();clearInput();refreshVision();
    barrel.root.visible=!!(round.barrelVisible&&barrel.inspect().active);
    hidePost={...result,role,until:performance.now()+7100};
    lastStats="";showHideStatus();actorStatus();return true;
  }
  function endHide(winner,reason,send=true){
    if(!hideRound)return false;
    const evt={roundId:hideRound.cfg.roundId,winner,reason};
    if(send&&lobby.role()==="host")lobby.hideEnd?.(evt);
    return completeHide(evt);
  }
  onHideEnd=evt=>completeHide(evt);
  onHideParted=()=>endHide("none","left",false);
  stopHide=()=>lobby.role()==="host"&&endHide("none","cancel");
  function openHide(cfg){
    if(!cfg||hideRound||!inRoom||!roomLive||(mode!=="play"&&mode!=="pause"))return false;
    const netRole=lobby.role(),seat=hideSafeSeat(cfg,netRole,options.fish);
    if(!seat)return false;
    const rules=hideRules(lengths[cfg.species]??lengths[options.fish]);
    const now=lobby.worldTime()??cfg.startAt;
    hidePost=null;hideActive=hideLocked=true;
    hideRound={cfg,rules,hp:{host:HIDE_HP,guest:HIDE_HP},localRate:0,lastT:null,
      state:{phase:"ready",remaining:Math.max(1,Math.ceil(cfg.startAt-now)),size:HIDE_DIAMETER,nextShrink:null},
      blind:netRole!==cfg.hider,tagAt:-Infinity,barrelVisible:barrel.root.visible};
    hideArena.update(cfg.x,cfg.z,HIDE_DIAMETER,now);
    refreshVision();
    resetRoomEvent();quake.clear();apex.clear();sand.clear();splashes.clear?.();
    energy.reset();clearInput();p.set(seat.x,seat.y,seat.z);lastPosition.copy(p);velocity.set(0,0,0);resetMotion();contacts.resetWall();
    heading=cameraMouse.yaw=seat.yaw;cameraMouse.pitch=0;pitch=roll=speed=turnRate=0;
    grounded=airborne=airCrossed=onStrand=settlingDraft=false;strandFold=restPitch=restRoll=shoreCarryX=shoreCarryZ=0;
    waitBreach=wetEntry=0;canBreach=true;fish.root.position.copy(p);fish.root.rotation.set(0,heading,0,"YXZ");
    resetElectric();resetPuff();biteAt=biteUntil=stirPulseUntil=-100;hideAimUntil=-Infinity;mutant=swimPower=1;fish.root.scale.setScalar(fish.baseScale);
    timeline.reset();trail.length=0;clearRoomHistory();netTime=.06;snapCamera=true;lastStats="";
    actorStatus();return true;
  }
  onHideRound=cfg=>{if(lobby.role()!=="guest")return;openHide(cfg);};
  beginHide=hider=>{
    if(!hideReady()||hideActive||lobby.role()!=="host"||!hideSides.includes(hider)){
      ui.notify("Откройте одну и ту же актуальную версию и оба войдите в воду",2500);return false;
    }
    const now=lobby.worldTime();
    if(now===null){ui.notify("Ждём общий таймер лобби",2200);return false;}
    const cfg={roundId:hideSerial%255+1,hider,species:hider==="host"?options.fish:remotePose.species,x:0,z:0,startAt:now+5.2};
    if(!Number.isInteger(cfg.species)||!lengths[cfg.species])return false;
    let viable=false;
    for(let i=0;i<8;i++){
      const d=i?8.9*Math.sqrt(i):0,angle=i*2.399963;
      cfg.x=Math.round(p.x+d*Math.sin(angle));cfg.z=Math.round(p.z+d*Math.cos(angle));
      if(hideSafeSeat(cfg,"host",options.fish)&&hideSafeSeat(cfg,"guest",remotePose.species)){viable=true;break;}
    }
    if(!viable){ui.notify("Для зоны диаметром 100 м нужен свободный участок воды",2450);return false;}
    const sent=lobby.hideRound?.(cfg);
    if(!sent){ui.notify("Не удалось запустить раунд. Попробуй ещё раз",2200);return false;}
    hideSerial=sent.roundId;
    if(openHide(sent))return true;
    lobby.hideEnd?.({roundId:sent.roundId,winner:"none",reason:"cancel"});return false;
  };
  function stepHide(ocean){
    const r=hideRound,netRole=lobby.role();
    if(!r){if(hidePost&&performance.now()>=hidePost.until){hidePost=null;showHideStatus();}return;}
    if(!inRoom||!roomLive){endHide("none","left",false);return;}
    const now=ocean??lobby.worldTime();
    if(!Number.isFinite(now))return;
    const before=r.state.phase;
    const pending=now<r.cfg.startAt;
    r.state=pending?{phase:"ready",remaining:Math.max(1,Math.ceil(r.cfg.startAt-now)),size:HIDE_DIAMETER,nextShrink:null}:hideSnapshot(r.rules,r.cfg.startAt,now);
    const phase=r.state.phase;
    r.blind=netRole!==r.cfg.hider&&(phase==="hide"||pending);
    const locked=pending||r.blind||phase==="end"||r.hp[netRole]<=0;
    if(locked&&!hideLocked)clearInput();
    hideLocked=locked;
    if(before!==phase){lastStats="";clearInput();showHideStatus();}
    const elapsed=r.lastT===null?0:clamp(now-r.lastT,0,.26);r.lastT=now;
    const rock=reef.hideRockTop(p.x,p.z,p.y);
    if(rock>p.y+.012){
      p.y=rock+.045;lastPosition.copy(p);
      velocity.y=Math.max(0,velocity.y);stroke.y=Math.max(0,stroke.y);
    }
    const signed=hideMargin(p.x,p.z,r.cfg.x,r.cfg.z,r.state.size);
    const prev=r.localRate??0;r.localRate=pending||phase==="end"?0:hideDamageRate(signed);
    if(r.localRate!==prev)showHideStatus();
    if(!pending&&phase!=="end"&&elapsed>0){
      r.hp[netRole]=Math.max(0,r.hp[netRole]-elapsed*r.localRate);
      if(netRole==="host"&&remotePose?.active&&performance.now()-lastRemoteAt<2000){
        const [x,,z]=remotePose.p;
        const rate=hideDamageRate(hideMargin(x,z,r.cfg.x,r.cfg.z,r.state.size));
        r.hp.guest=Math.max(0,r.hp.guest-elapsed*rate);
      }
    }
    const rival=netRole==="host"?"guest":"host";
    if(netRole==="host"){
      if(phase==="end"){endHide("hider","timeout");return;}
      if(r.hp.host<=0||r.hp.guest<=0){
        const seeker=r.cfg.hider==="host"?"guest":"host";
        endHide(r.hp[seeker]<=0?"hider":"seeker","zone");return;
      }
      r.peerInactive=remotePose?.active?null:(r.peerInactive??now);
      if(performance.now()-lastRemoteAt>8500||r.peerInactive!==null&&now-r.peerInactive>2.8||
          remotePose?.active&&r.cfg.hider===rival&&remotePose.species!==r.cfg.species){
        endHide("none","left");return;
      }
    }
    if(r.hp[netRole]<=0)hideLocked=true;
    hideArena.update(r.cfg.x,r.cfg.z,r.state.size,now);
  }
  function canHideTag(origin,yaw,angle,target){
    if(!hideRound||!Number.isFinite(yaw)||!Number.isFinite(angle))return false;
    const r=hideRound;
    tagVector.subVectors(target,origin);
    const d=tagVector.length(),radius=clamp(.14*r.rules.length,.13,1.35),reach=r.rules.catchReach;
    if(d>reach+radius||hideMargin(target.x,target.z,r.cfg.x,r.cfg.z,r.state.size)<-.12||hideMargin(origin.x,origin.z,r.cfg.x,r.cfg.z,r.state.size)<-.12)return false;
    lookVector(yaw,angle,tagDirection);
    const forward=tagVector.dot(tagDirection),side=Math.sqrt(Math.max(0,d*d-forward*forward));
    if(d>.72&&(forward<.03||side>radius+.43+forward*.19))return false;
    const steps=Math.max(2,Math.ceil(d/.19));
    for(let i=1;i<steps;i++){
      const f=i/steps;
      if(!roundSwimOpen(origin.x+tagVector.x*f,origin.y+tagVector.y*f,origin.z+tagVector.z*f,.03,.045))return false;
    }
    return true;
  }
  function hideTagAction(){
    const r=hideRound,netRole=lobby.role();
    if(!r||mode!=="play"||ui.weatherOpen()||hideLocked||r.state.phase!=="seek"||netRole===r.cfg.hider||tick-r.tagAt<.46)return;
    r.tagAt=tick;
    if(!remotePose?.active||!other?.root.visible||!canHideTag(p,cameraMouse.yaw,cameraMouse.pitch,other.root.position)){
      ui.actionFeedback?.("Наведись на рыбу и подплыви ближе",730);return;
    }
    if(netRole==="host"){endHide("seeker","tag");return;}
    hideAimYaw=cameraMouse.yaw;hideAimPitch=cameraMouse.pitch;hideAimUntil=tick+1.2;
    lobby.pose({p:p.toArray(),yaw:hideAimYaw,pitch:hideAimPitch,speed,species:options.fish,active:true,growth:1,health:wireHealth(health,localMaxHealth())});
    if(lobby.hideTag?.(r.cfg.roundId))ui.actionFeedback?.("Отметка отправлена",680);
  }
  onHideTag=(id,packet)=>{
    const r=hideRound,remote=packet??remotePose;
    if(!r||lobby.role()!=="host"||r.cfg.hider!=="host"||r.cfg.roundId!==id||r.state.phase!=="seek"||!remote?.active)return;
    tagSelf.fromArray(remote.p);
    if(canHideTag(tagSelf,remote.yaw,remote.pitch,p))endHide("seeker","tag");
  };
  // Public swimming uses the same reef, camera and controls, never the
  // private room's powers or its local prey. The menu keeps its own fish.
  const correction=v(),correctionApplied=v(),correctionPoint=v(),correctionStep=v();
  let stageCameraTime=-10,stageCameraStart=0;
  // Rest-space lips, not the much shorter gameplay cone origin. Mesh scale
  // is carried by the children for the small reef fish, root for the whale.
  const lips=[
    [.876,-.010],[.981,-.068],[1.023,.014],[.954,-.094],[1.60,-.151],[.638,-.111],
    [1.14,-.126],[.774,-.192],[1.93,-.218],[3.34,-.126],[.86,-.025],[1.125,-.010],[.14423,-.00525],[.145,-.0169]
  ];
  function mouthOn(out,species,r){
    const [z,y]=lips[species];
    return out.set(0,y,z).multiplyScalar(rigScale(species)*r.scale.x)
      .applyQuaternion(r.quaternion).add(r.position);
  }
  function visibleMouth(out){return mouthOn(out,options.fish,fish.root);}
  const feedNose=v(),feedDirection=v(),feedMouth=v();
  function swimIntoBite(point,budget,strokeWeight,dt){
    if(!inEvolution||mode!=="play"||airborne||grounded||health<=0||liftHeld)return 0;
    // Swim the real fish a short, hull-checked stroke. No pointer/camera
    // change, teleport, automatic input lock, or extra network position.
    feedNose.copy(point).sub(p);
    const h=Math.hypot(feedNose.x,feedNose.z);
    if(h>1e-6){
      const yawGoal=Math.atan2(feedNose.x,feedNose.z);
      const yawNext=heading+clamp(unitAngle(yawGoal-heading),-dt*10.5,dt*10.5);
      const yGoal=Math.atan2(feedNose.y+.06*lengths[options.fish]*mutant,h);
      const pitchNext=clamp(lerp(pitch,yGoal,easing(11,dt)),-1.32,1.32);
      contacts.begin(p);contacts.pose(options.fish,heading,pitch,roll,mutant,puffAmount);
      if(contacts.clearTurn(options.fish,yawNext,pitchNext,roll)){
        turnRate=lerp(turnRate,clamp(unitAngle(yawNext-heading)/Math.max(.005,dt),-2.1,2.1),.16);
        heading=yawNext;pitch=pitchNext;
        contacts.pose(options.fish,heading,pitch,roll,mutant,puffAmount);
      }
      fish.root.rotation.set(-pitch,heading,roll,"YXZ");
    }
    feedDirection.copy(point).sub(visibleMouth(feedMouth));
    const d=feedDirection.length();
    if(budget<=.0001||d<=.0001||strokeWeight<=0)return 0;
    feedDirection.divideScalar(d);
    // Respect normal swim credit when already speeding through a shoal.
    // If the player presses the opposite direction, don't drag them back.
    const along=velocity.dot(feedDirection);
    if(along<-.36)return 0;
    const burst=SWIM[options.fish][1]*puffSpeed(puffAmount);
    const cap=Math.max(0,burst*.93-velocity.length());
    const step=Math.min(budget,d,dt*strokeWeight*Math.min(cap,2.5+.40*lengths[options.fish]*mutant));
    if(step<.00001)return 0;
    feedNose.copy(p).addScaledVector(feedDirection,step);
    if(feedNose.y>level(feedNose.x,feedNose.z)-.067||!contacts.clearStep(feedNose.x,feedNose.y,feedNose.z))return 0;
    p.copy(feedNose);fish.root.position.copy(p);
    return step;
  }
  function publicSpawn(me){
    stageCameraTime=-10;
    p.set(me.x,me.y,me.z);lastPosition.copy(p);fish.root.position.copy(p);
    velocity.setScalar(0);speed=0;turnRate=0;resetMotion();correction.setScalar(0);correctionApplied.setScalar(0);
    heading=cameraMouse.yaw=Number.isFinite(me.yaw)?unitAngle(me.yaw):0;
    pitch=Number.isFinite(me.pitch)?clamp(me.pitch,-1.3,1.3):0;
    roll=0;fish.root.rotation.set(-pitch,heading,0,"YXZ");
    cameraMouse.pitch=pitch;cameraMouse.length=CHASE[options.fish];snapCamera=true;
    mutant=me.scale;fish.root.scale.setScalar(fish.baseScale*mutant);
  }
  function updateAccount({xp,rating,level,species,scale,levelXp,nextXp,unlockedThemes}){
    profile.updateEvolution?.({xp,rating,level,species,scale,levelXp,nextXp,unlockedThemes});
  }
  function publicStage(me,prepared){
    if(!inEvolution||me.species===options.fish){prepared?.dispose?.();return;}
    const zoom=clamp(cameraMouse.length/CHASE[options.fish],.78,1.55);
    stageCameraStart=cameraMouse.length*(.21+.79*mutant)*chaseScale(options.fish);
    stageCameraTime=tick;
    if(!publicMaxHP)health=transferHealth(health,options.fish,me.species);
    pick(me.species,prepared);
    cameraMouse.length=CHASE[me.species]*zoom;
    mutant=me.scale;fish.root.scale.setScalar(fish.baseScale*mutant);
    contacts.resetWall();trail.length=0;wound=null;lastScuff=-10;
    biteAt=biteUntil=-10;shockAt=-10;shockReady=0;
    snapCamera=false;
    ui.notify("Уровень "+me.level+" · "+FISH_SPECIES[me.species].name,2450);
  }
  function publicVitals(hp,max,hurt,respawned){
    if(!inEvolution)return;
    const was=health;
    publicMaxHP=max;health=hp;
    if(respawned||was<=0&&hp>0){
      publicSwallowed=false;impactBruise=bruiseUntil=0;npcDamage.clear();fish.root.visible=true;
      return;
    }
    if(hp===0&&was>0){
      if(!inDuel)profile.recordCombatResult?.();
      publicSwallowed=!!hurt?.swallowed;
      deathCount++;deadAt=tick;lastHurt=tick;
      velocity.setScalar(0);stroke.setScalar(0);clearInput();
      fish.root.visible=true;biteAt=biteUntil=-10;
      if(!inDuel)ui.notify((publicSwallowed?"Тебя съели.":"Рыба погибла.")+" Возрождение через 3 секунды. XP сохранён.",3350);
    }
    if(hurt){
      damageTaken+=hurt.damage;lastHurt=tick;
      if(hp>0&&mode==="play"){
        if(!npcDamage.show(hurt))ui.actionFeedback("Тебя укусили · −"+hurt.damage+" HP",780,true);
        if(hurt.kind!=="shock")splashSound(.27);
      }
    }
    if(was!==hp)actorStatus();
  }
  function publicSnapshot(me,old,sent){
    if(!inEvolution)return;
    if(!inDuel&&(me.xp!==old.xp||me.level!==old.level||JSON.stringify(me.unlockedThemes)!==JSON.stringify(old.unlockedThemes)))updateAccount(me);
    if(me.respawned===true||old.hp===0&&me.hp>0){
      // The one-shot respawn flag may be in a packet that timed out.
      // Seeing authoritative HP return is also sufficient to reseat the fish.
      spawn(false);publicSpawn(me);clearInput();fish.root.visible=true;
      skin.clear(fish);skin.ageScuff(fish,0,true);lastHurt=-10;wound=null;trail.length=0;
      ui.notify("Снова в океане · 3 секунды защиты",2200);
      return;
    }
    if(health<=0)return;
    if(!sent){
      spawn(false);publicSpawn(me);clearInput();
      ui.notify("Связь восстановлена · ты снова в океане",2000);
    }else if(me.corrected){
      // Interpret each ACK against its sent pose and subtract correction
      // already applied during that RTT. Do not roll the camera or the
      // locally predicted swimmer back to an earlier packet.
      correction.set(me.x-sent.x-(correctionApplied.x-sent.fixX),
        me.y-sent.y-(correctionApplied.y-sent.fixY),
        me.z-sent.z-(correctionApplied.z-sent.fixZ));
    }else correction.setScalar(0);
  }
  function stepPublicCorrection(dt){
    const error=correction.length();
    if(error<=.021)return;
    const maxSpeed=Math.min(12,2.1+error*.7);
    correctionStep.copy(correction).multiplyScalar(Math.min(easing(7,dt),dt*maxSpeed/error));
    correctionPoint.copy(p).add(correctionStep);
    contacts.begin(p);
    contacts.pose(options.fish,heading,pitch,roll,mutant,puffAmount);
    if(!contacts.clearStep(correctionPoint.x,correctionPoint.y,correctionPoint.z)){
      // At a reef wall keep the tangential component. Never inject a
      // position through solid geometry to catch up to a server snapshot.
      const x=correctionStep.x,y=correctionStep.y,z=correctionStep.z;
      correctionStep.setScalar(0);
      if(Math.abs(x)>=Math.abs(z)){
        if(contacts.clearStep(p.x+x,p.y,p.z))correctionStep.x=x;
        if(contacts.clearStep(p.x+correctionStep.x,p.y,p.z+z))correctionStep.z=z;
      }else{
        if(contacts.clearStep(p.x,p.y,p.z+z))correctionStep.z=z;
        if(contacts.clearStep(p.x+x,p.y,p.z+correctionStep.z))correctionStep.x=x;
      }
      if(contacts.clearStep(p.x+correctionStep.x,p.y+y,p.z+correctionStep.z))correctionStep.y=y;
    }
    p.add(correctionStep);
    correction.sub(correctionStep);correctionApplied.add(correctionStep);
  }
  duelArena=makeDuelArena(T,scene,{camera,onLeave:()=>goHome()});
  const leaveButton=document.getElementById("menu"),leaveText=leaveButton?.lastChild;
  const labelDuelExit=(forfeit)=>{
    if(leaveText?.nodeType===3)leaveText.nodeValue=forfeit?"Сдаться и выйти":"В меню";
    if(forfeit)leaveButton?.setAttribute("title","Сопернику засчитаются победа и убийство.");
    else leaveButton?.removeAttribute("title");
  };
  const duelQueue=document.createElement("dialog");
  duelQueue.id="duelQueue";
  duelQueue.className="reef-dialog";
  duelQueue.setAttribute("aria-labelledby","duelQueueHeading");
  duelQueue.innerHTML=`<div class="exit-kicker">Борьба · 1 на 1</div>
    <h2 id="duelQueueHeading">Поиск соперника</h2><p role="status">Как только подключится второй игрок, начнётся отсчёт.</p>
    <progress aria-label="Поиск соперника"></progress><button class="action" id="duelQueueCancel" type="button" autofocus>Отменить поиск</button>`;
  document.body.append(duelQueue);
  duelQueue.querySelector("button").onclick=()=>searchDuel?.abort();
  duelQueue.addEventListener("cancel",event=>{event.preventDefault();searchDuel?.abort();});
  duelQueue.addEventListener("keydown",event=>event.stopPropagation());
  evolution=makeEvolution({
    T,scene,camera,renderer,species:FISH_SPECIES,makeFish,makeSchoolFish,prewarmFish,ui,
    readActor:()=>fish,prepareAvatar:actor=>skin.prepare(actor),
    readPose:()=>({x:p.x,y:p.y,z:p.z,yaw:heading,pitch,speed,lookYaw:cameraMouse.yaw,lookPitch:cameraMouse.pitch,
      fixX:correctionApplied.x,fixY:correctionApplied.y,fixZ:correctionApplied.z,arenaReady:duelRendered>=2}),
    readMouth:visibleMouth,onStrikeStep:swimIntoBite,
    readPeerMouth:(entry,out)=>mouthOn(out,entry.species,entry.actor.root),
    onVitals:publicVitals,
    onNpcHit:(hurt,source,target)=>{
      if(!inEvolution||mode!=="play"||!target||camera.position.distanceToSquared(target)>25**2)return;
      const origin=hurt.origin,root=source?.actor?.root;
      if(hurt.kind==="shock"){
        // Anchor the electric field to the visible eel when its smoothed
        // position still corresponds to the server's actual strike.
        const anchor=root?.visible&&(!origin||root.position.distanceToSquared(origin)<1.7**2)?root:null;
        const at=anchor?.position??origin;
        if(!at)return;
        const deltaX=target.x-at.x,deltaZ=target.z-at.z;
        const yaw=anchor?.rotation.y??origin?.yaw??Math.atan2(deltaX,deltaZ);
        const tilt=anchor?-anchor.rotation.x:origin?.pitch??0;
        const volume=clamp(1-p.distanceTo(at)/14,0,.64);
        electric.fire(at,source?.scale??.74,yaw,tilt,tick,target,volume,anchor);
      }else if(target.y<level(target.x,target.z)){
        const yaw=origin?Math.atan2(target.x-origin.x,target.z-origin.z):heading;
        bites.impactFish(target,yaw,hurt.kind==="piranhas"?.18:.26);
      }
    },
    onPlayerHit:(hit,nick,swallowed,point)=>{
      if(!hit)return;
      damageDealt+=hit.damage;
      if(hit.killed){killed++;if(!inDuel)profile.recordCombatResult?.();}
      if(mode!=="play")return;
      const text=swallowed?"Ты съел рыбу игрока «"+nick+"»":
        hit.killed?"Рыба игрока «"+nick+"» повержена":(options.fish===EEL?"Разряд":"Укус")+" · −"+hit.damage+" HP";
      ui.actionFeedback(text,swallowed||hit.killed?1700:820);
      const at=point??visibleMouth(biteOrigin);
      bites.impactFish(at,heading,.26);
      splashSound(.27);
    },
    openWater:(x,y,z,pad=.035,gap=.06)=>reef.canSwim(x,y,z,pad,gap),
    groundHeight:(x,z)=>reef.height(x,z),
    clearPulse:(from,to)=>!bites.pulseLimit(from,to),
    onRemotePulse:(at,size,yaw=0,tilt=0,root=null)=>{
      if(!inEvolution||mode!=="play")return;
      const d=p.distanceTo(at),r=root?.visible?root:null;
      if(d<30)electric.fire(r?.position??at,size,r?.rotation.y??yaw,r?-r.rotation.x:tilt,tick,null,clamp(1-d/14,0,.74),r);
    },
    onState:publicSnapshot,onStage:publicStage,
    onDuelSnapshot:(state,serverNow,me,rival)=>{
      if(!inDuel||!state)return;
      const last=duelState;
      duelState={...state,swim:me.swim,attack:me.attack,hp:me.hp,maxHp:me.maxHp,
        enemyHp:rival?.hp,enemyMaxHp:rival?.maxHp,opponentPos:rival?{x:rival.x,y:rival.y,z:rival.z}:null};
      if(last?.phase!==state.phase)labelDuelExit(state.phase==="fight");
      if(state.phase==="result"&&last?.phase!=="result"){
        clearInput();captureHint(false);
        if(document.pointerLockElement===canvas){modUnlock=true;document.exitPointerLock?.();}
        if(state.result==="win"||state.result==="loss")profile.recordCombatResult?.();
      }
      duelArena.update(duelState,serverNow);
    },
    onClock:dayCycle.onClock,
    onCatch:gain=>{
      killed++;
      if(mode!=="play")return;
      ui.xpReward(gain);
      const spot=visibleMouth(biteOrigin);
      bites.impactFish(spot,heading,clamp(.39*lengths[options.fish]*mutant,.20,1.15));
      splashSound(.27);
    },
    onDisconnect:(reason,connectedSession)=>{
      goHome();
      if(reason==="session"){profile.expired?.(connectedSession);return;}
      if(reason==="moderated"){ui.notify("Доступ к общему океану ограничен. XP сохранён.",6200);return;}
      ui.notify(({version:"Вышла новая версия. Обнови страницу.",full:"Сейчас океан заполнен. Зайди чуть позже.",
        arena:"Связь с ареной прервалась.",replaced:"Этот профиль вошёл в океан в другой вкладке."})[reason]||"Связь с океаном прервалась. Подтверждённый прогресс сохранён.",4500);
    }
  });
  publicMod=makePublicMod({
    available:()=>inEvolution&&!inDuel&&mode==="play"&&evolution.role==="admin",
    read:()=>evolution.inspect(),send:(id,password)=>evolution.moderate(id,password),
    willOpen:()=>{
      clearInput();captureHint(false);
      if(document.pointerLockElement===canvas){
        modUnlock=true;document.exitPointerLock?.();
      }
    },
    afterClose:restoreFocus=>{
      if(restoreFocus&&inEvolution&&mode==="play")lockMouse();
    }
  });
  joinEvolution=async token=>{
    if(mode!=="title"||!token||inRoom||evolution.busy||searchDuel)return false;
    const me=await evolution.join(token);
    if(!me)return false;
    if(mode!=="title"||token!==profile.session()){evolution.leave();return false;}
    menuSpecies=options.fish;inEvolution=true;schoolRoot.visible=false;
    if(nearShoal)nearShoal.userData.suspendPublic=true;
    try{
      dayCycle.enter();
      if(options.fish!==me.species)pick(me.species);
      start(false,me);
      if(Number.isSafeInteger(me.hp)&&Number.isSafeInteger(me.maxHp)&&me.maxHp>0)publicVitals(me.hp,me.maxHp,null,false);
      updateAccount(me);
      return true;
    }catch(err){goHome();console.error("Не удалось открыть общий океан",err);return false;}
  };
  openDuel=async token=>{
    if(mode!=="title"||!token||inRoom||evolution.busy||searchDuel||lobby.hasRoom())return false;
    const ticket=duelTicket(), ctrl=searchDuel=new AbortController();
    const cancel=()=>duelDepart(token,ticket,"cancel");
    ctrl.signal.addEventListener("abort",cancel,{once:true});
    const unpage=()=>ctrl.abort();
    addEventListener("pagehide",unpage,{once:true});
    let entered=false;
    try{
      duelQueue.showModal();
      const initial=await findDuel(token,ticket,ctrl.signal);
      if(ctrl.signal.aborted||profile.session()!==token||mode!=="title")return false;
      duelQueue.close();
      menuSpecies=options.fish;duelRendered=0;inDuel=inEvolution=true;schoolRoot.visible=false;
      if(nearShoal)nearShoal.userData.suspendPublic=true;
      const me=await evolution.join(token,ticket,initial);
      if(!me||ctrl.signal.aborted||profile.session()!==token||mode!=="title")return false;
      if(options.fish!==me.species)pick(me.species);
      start(false,me);
      publicVitals(me.hp,me.maxHp,null,false);
      ui.notify("Собирай ресурсы на своей стороне до начала боя.",2700);
      entered=true;return true;
    }catch(err){
      if(err.message==="session")profile.expired?.(token);
      else if(!ctrl.signal.aborted)ui.notify(({wait:"Соперник не нашёлся. Попробуй ещё раз.",
        replaced:"Поиск уже открыт в другой вкладке. Отмени его там или подожди.",
        version:"Обнови страницу, чтобы играть в «Борьбу».",
        cancelled:"Соперник отменил поиск. Попробуй ещё раз."})[err.message]??"Не удалось подключиться к арене. Попробуй ещё раз.",4300);
      return false;
    }finally{
      removeEventListener("pagehide",unpage);
      if(searchDuel===ctrl)searchDuel=null;
      if(duelQueue.open)duelQueue.close();
      if(!entered){if(inDuel)goHome();if(!ctrl.signal.aborted)cancel();}
      else lockMouse();
    }
  };
  addEventListener("pagehide",()=>{if(inEvolution)goHome();else evolution.leave();});
  document.addEventListener("visibilitychange",()=>{
    if(document.hidden&&inEvolution&&mode==="play")switchView("pause");
  });
  start=(withFriend,publicMe=null)=>{
    if(withFriend&&!roomLive)return;
    if(!publicMe&&!canSelectFish(options.fish))pick(7);
    if(!withFriend){testIslets=null;reef.clearTestIslets?.();}
    apex.clear();resetRoomEvent();quake.clear();lastEventAt=-100;
    wakeSound();inRoom=withFriend;
    reef.clearBeach?.();barrel.reset();noticedBarrel=noticedGrowth=false;mutant=swimPower=1;fish.root.scale.setScalar(fish.baseScale);
    if(!withFriend)resetPowers();
    if(!withFriend){lobby.leave(false);timeline.reset();remotePose=null;applyWeather(0,true);}
    playTime=0;netTime=0;statusTime=0;lastStats="";remoteWet=true;
    resetActions();spawn(withFriend);
    if(publicMe)publicSpawn(publicMe);
    switchView("play");refreshVision();lockMouse();
    if(options.fish===PORCUPINE)ui.notify(finePointer()?"G · надуться и отразить часть урона.":"Кнопка с шипами · надуться и отразить часть урона.",3550);
    else if(options.fish===EEL)ui.notify(finePointer()?"ЛКМ или X · разряд до 3 м. S · плыть хвостом вперёд.":"Кнопка с молнией · разряд до 3 м",3600);
    else if(publicMe&&!inDuel)ui.notify(finePointer()?"Следуй за меткой. ЛКМ или X — съесть добычу.":"Подплыви к метке и нажми кнопку укуса.",3300);
    else if(!inDuel)ui.notify(finePointer()?"Мышь — смотреть, W — плыть, Esc — пауза.":"Проведи по экрану, чтобы осмотреться.");
  };
  goHome=()=>{
    if(inEvolution){
      npcDamage.clear();
      const forfeiting=inDuel&&duelState?.phase==="fight",exitingSession=profile.session();
      const goodbye=evolution.leave();
      if(forfeiting)goodbye?.then(ok=>{if(ok&&profile.session()===exitingSession)profile.recordCombatResult?.();});
      inEvolution=false;publicMaxHP=0;publicSwallowed=false;impactBruise=bruiseUntil=0;schoolRoot.visible=true;
      if(nearShoal)nearShoal.userData.suspendPublic=false;
      if(inDuel){duelArena.clear();duelState=null;inDuel=false;labelDuelExit(false);}else dayCycle.leave();
      const restore=menuSpecies;menuSpecies=null;
      const selected=canSelectFish(restore)?restore:7;
      if(selected!==options.fish)pick(selected);
      ui.actionFeedback("",1);
    }
    if(hideActive)endHide("none","left");hidePost=null;showHideStatus();
    testIslets=null;reef.clearTestIslets?.();
    apex.clear();resetRoomEvent();quake.clear();reef.setQuakeStrength?.(0);
    reef.clearBeach?.();barrel.reset();noticedBarrel=noticedGrowth=false;mutant=peerGrowth=swimPower=1;selfPowers=neutralPowers();reef.setFishVision?.(false);fish.root.scale.setScalar(fish.baseScale);
    inRoom=false;lobby.leave();drop(other);other=null;otherSpecies=-1;applyWeather(0,true);
    timeline.reset();remotePose=null;resetActions();stageTime=0;snapCamera=true;switchView("title");
  };
  toggleQuality=()=>{options.economy=!options.economy;mobileRendering.userChanged();resize();saveOptions();lastStats="";actorStatus();ui.notify(options.economy?"Облегчённый режим графики":"Высокое качество графики");};
  toggleAudio=()=>{options.sound=!options.sound;saveOptions();wakeSound();lastStats="";actorStatus();};
  actorStatus=()=>{
    showPuffHud(mode==="play"&&options.fish===PORCUPINE&&!hideActive&&health>0,puffAmount,puffWait());
    publicMod?.sync();
    const visibleRemote=inRoom&&roomLive&&remotePose?.active;
    showHideStatus();
    ui.setWeatherAccess(hostWeatherAllowed(),inRoom||mode==="lobby",lobby.role());
    ui.setIslandAccess?.(!inEvolution&&!hideActive&&mode==="play"&&(!inRoom||lobby.adminAllowed()),!!testIslets);
    ui.setQuakeAccess?.(!inEvolution&&!hideActive&&mode==="play"&&(!inRoom||roomLive&&lobby.adminAllowed()),quake.active);
    ui.setPowers?.({self:{...selfPowers,barrel:noticedGrowth},peer:{...peerPowers,barrel:peerGrowth>peerPowers.size+.04},canGive:!inEvolution&&!hideActive&&roomLive&&lobby.adminAllowed(),canSize:!inEvolution&&(!inRoom&&mode!=="lobby"||lobby.adminAllowed()),peerName});
    ui.setAdminEvents(!hideActive&&mode==="play"&&inRoom&&roomLive&&lobby.adminAllowed(),Boolean(visibleRemote),peerName,Boolean(eventState),lobby.role(),
      (mode==="play"||mode==="lobby")&&roomLive&&lobby.role()==="host",lobby.granted());
    const depth=Math.max(0,level(p.x,p.z)-p.y);
    const cover=reef.refugeAt?.(p.x,p.y,p.z);
    const region=reef.region?.(p.x,p.z)||reef.zoneAt?.(p.x,p.z)||"Открытый риф";
    let goal=grounded?"WASD · Подпрыгивать к воде":cover?"Укрытие в рифе":region;
    if(mode==="play"&&!grounded&&!cover&&depth<5.5&&goal!=="Песчаный остров"){
      const nearby=reef.islandsNear?.(p.x,p.z,57)?.[0];
      if(nearby){
        const bearing=unitAngle(Math.atan2(nearby.x-p.x,nearby.z-p.z)-cameraMouse.yaw);
        const arrow="→↘↓↙←↖↑↗"[(14-Math.round(bearing*4/Math.PI))%8];
        goal=arrow+" Песчаный остров · "+Math.round(Math.hypot(nearby.x-p.x,nearby.z-p.z))+" м";
      }
    }
    if(mode==="play"&&barrel.root.visible){
      const spot=barrel.pos,dist=p.distanceTo(spot);
      if(dist<46){
        const relative=unitAngle(Math.atan2(spot.x-p.x,spot.z-p.z)-cameraMouse.yaw);
        const arrow="↑↗→↘↓↙←↖"[(8+Math.round(relative/(Math.PI/4)))%8];
        goal=arrow+" Бочка · "+Math.max(1,Math.round(dist))+" м"+(p.y>spot.y+3?" · нырни":"");
      }
    }else if(mutant>1.007||swimPower>1.007){
      const shown=x=>x.toFixed(2).replace(".",",").replace(/,?0+$/,"");
      if(mutant>1.007)goal+=" · размер ×"+shown(mutant);
      if(swimPower>1.007)goal+=" · скорость ×"+shown(swimPower);
    }
    if(hideActive)goal=hideRound.localRate>0?"Вернись в безопасную зону":"";
    const maxHealth=hideActive?HIDE_HP:localMaxHealth();
    const snapshot={depth,speed,maxHealth,habitat:grounded?"На берегу":region==="Песчаный остров"?"Песчаный берег":"Открытый океан",health:Math.ceil(hideActive?(hideRound?.hp[lobby.role()]??HIDE_HP):health),energy:Math.round(energy.amount),boosting:energy.boosting,recharging:energy.recharging,filter:options.fish===WHALE,canStir:mode==="play"&&sand.canStir(p.x,p.y,p.z,2.55),canChew:REEF_EATERS.has(options.fish),peer:hideActive?"Прятки":inRoom?(peerDeath?"Друг возрождается":visibleRemote?(peerName||"Друг")+" в воде":roomLive?(peerName||"Друг")+" ещё в меню":"Друг отключился"):"Свободное плавание",goal,quality:options.economy?"Плавнее":"Высокое",sound:options.sound};
    if(inEvolution){
      snapshot.peer=inDuel?"Борьба · 1 на 1":"Эволюция · В сети: "+evolution.online+" · Прогресс сохранён";
      if(health>0&&impactBruise>0)snapshot.health=Math.max(1,Math.ceil(health-impactBruise));
      snapshot.canChew=snapshot.filter=false;
    }
    if(options.fish===EEL&&!hideActive)snapshot.sparkWait=shockLeft();
    const sig=JSON.stringify({...snapshot,depth:Math.round(depth*10),speed:Math.round(speed*10)});
    if(sig!==lastStats){lastStats=sig;ui.setStatus(snapshot);}
  };
  function positionActor(dt,time){
    manualPassage=nearArch(p);
    const key=k=>keys.has(k)||touchControls?.held(k);
    const kz=(key("KeyW")||key("ArrowUp")?1:0)-(key("KeyS")||key("ArrowDown")?1:0);
    const kx=(key("KeyD")||key("ArrowRight")?1:0)-(key("KeyA")||key("ArrowLeft")?1:0);
    const z=kz||touchControls?.z||0, x=kx||touchControls?.x||0;
    const rise=key("Space"), dive=key("KeyC")||key("ControlLeft")||key("ControlRight");
    const vertical=(rise?1:0)-(dive?1:0), shark=isShark(options.fish);
    const requestBoost=key("ShiftLeft")||key("ShiftRight"), aim=cameraMouse.pitch;
    const boost=energy.step(dt,requestBoost,!airborne&&!!(x||z||vertical));
    const [cruise,burst,thrust,coast,yawRate,baseClear,baseDepth]=SWIM[options.fish];
    const puffDrag=puffSpeed(puffAmount);
    const clearance=(baseClear+puffAmount*.026)*mutant,floatDepth=(baseDepth+puffAmount*.049)*(.56+.44*mutant);
    const gain=(boost?burst:cruise)*swimPower*puffDrag;
    if(!rise)canBreach=true;
    waitBreach=Math.max(0,waitBreach-dt);wetEntry=Math.max(0,wetEntry-dt);
    vf.set(Math.sin(cameraMouse.yaw)*Math.cos(aim),Math.sin(aim),Math.cos(cameraMouse.yaw)*Math.cos(aim));
    side.set(-Math.cos(cameraMouse.yaw),0,Math.sin(cameraMouse.yaw));
    steer.set(0,0,0).addScaledVector(vf,z).addScaledVector(side,x);
    if(vertical)steer.y=vertical*Math.max(.83,Math.abs(steer.y));
    if(steer.lengthSq()>1)steer.normalize();
    // A short recovery, not a steering lock. Keep input direction intact
    // while thrust ramps back up, independently of frame rate.
    steer.multiplyScalar(gain*clamp((tick-lastImpact)/.28,.04,1));
    lastPosition.copy(p);
    contacts.pose(options.fish,heading,pitch,roll,mutant,puffAmount);
    // The existing hull is used underwater. Above it, let the trajectory
    // carry across the shoreline; resolve land contact against the beach.
    const species=options.fish, belly=bellyDepths[species]*mutant;
    if(grounded){
      const floor=reef.height(p.x,p.z),sea=level(p.x,p.z);
      const exposed=floor>sea-Math.min(.14,belly*.22)-.034;
      velocity.set(0,0,0);stroke.set(0,0,0);
      if(!exposed){
        grounded=false;shoreCarryX=shoreCarryZ=0;velocity.y=-.12;
        velocity.x=Math.sin(heading)*1.35;velocity.z=Math.cos(heading)*1.35;
      }
      else if((x||z||rise)&&time-sandAtTime>.31){
        const h=Math.hypot(steer.x,steer.z);
        if(h>.002){velocity.x=steer.x/h*1.8;velocity.z=steer.z/h*1.8;}
        else {velocity.x=Math.sin(cameraMouse.yaw)*.58;velocity.z=Math.cos(cameraMouse.yaw)*.58;}
        velocity.y=1.95;grounded=false;shoreCarryX=shoreCarryZ=0;
        // Heading follows the impulse over the arc, not in one frame.
        yawMotion.v=0;
        airCrossed=true;
      }else{
        // The initial horizontal impulse is spent in a short skid, with
        // exponential friction so faster landings leave longer grooves.
        const decay=Math.exp(-dt*7.8),slide=(1-decay)/7.8;
        const dx=shoreCarryX*slide,dz=shoreCarryZ*slide;
        if(Math.abs(dx)+Math.abs(dz)>.00025){
          const tx=p.x+dx,tz=p.z+dz,h=reef.height(tx,tz);
          if(h>sea-.16&&Math.abs(h-floor)<.17){p.x=tx;p.z=tz;}
          shoreCarryX*=decay;shoreCarryZ*=decay;
        }
        inspectBeach(p.x,p.z,heading,species,mutant,beachTilt);
        restPitch=lerp(restPitch,beachTilt.pitch,easing(12,dt));restRoll=lerp(restRoll,beachTilt.roll,easing(12,dt));
        beachStamp(p,heading,species,mutant,.32,0);
        p.y=beachSeat(p.x,p.z,heading,restPitch,restRoll,species,mutant);
      }
    }
    if(!airborne){
      // A fin stroke ramps into propulsion instead of stepping acceleration
      // on every key edge. Solve both response stages together so 30/60/144
      // Hz share a speed curve. Contacts still sweep the real velocity.
      // Add the water's drag over the first few body lengths. The moment
      // the body crosses y=surface is not a hard brake on tangential motion.
      const flooding=clamp(wetEntry/.34,0,1);
      const loading=thrust*3.75,drive=(steer.lengthSq()>0?thrust:coast)*1.16*(1-.53*flooding);
      const loadDecay=Math.exp(-loading*dt),drag=Math.exp(-drive*dt);
      const carry=drive*(drag-loadDecay)/(loading-drive);
      velocity.multiplyScalar(drag).addScaledVector(stroke,carry).addScaledVector(steer,1-drag-carry);
      stroke.lerp(steer,1-loadDecay);
      const yCap=(boost?7.7:5.6)*swimPower*puffDrag, downCap=lerp(yCap,9.15*swimPower*puffDrag,flooding);
      velocity.y=clamp(velocity.y,-downCap,yCap);
      moveHorizontal(dt,clearance);
      const sea=level(p.x,p.z), threshold=sea-floatDepth;
      const ny=p.y+velocity.y*dt;
      if(settlingDraft&&p.y<=threshold+.001)settlingDraft=false;
      if((settlingDraft||onStrand)&&p.y>threshold){
        // Shoreline draft is reached by settling, never by snapping to the
        // full ocean draft as soon as a single hull test becomes possible.
        settlingDraft=true;
        const drop=Math.min(p.y-threshold,dt*clamp(1.6*floatDepth,1.2,3.5));
        verticalStep(Math.min(p.y-drop,ny),clearance);
        velocity.y=Math.min(0,velocity.y);
        if(p.y<=threshold+.001)settlingDraft=false;
      }else if(flooding>0&&p.y>threshold){
        // Still crossing the immersion band. Integrate the fall; an
        // immediate clamp to sea-draft used to teleport the camera and fish.
        if(velocity.y>0)velocity.y=0;
        else if(!verticalStep(p.y+velocity.y*dt,clearance))velocity.y*=.30;
      }else if(ny>=threshold){
        if(rise&&!dive&&velocity.y>.10&&canBreach&&waitBreach===0&&isFree(p.x,sea+1,p.z,clearance)
            &&contacts.fraction(0,ny-p.y,0)===1&&contacts.clearStep(p.x,ny,p.z)){
          p.y=Math.min(threshold,p.y);airborne=true;airCrossed=false;canBreach=false;breachCount++;
          stroke.set(0,0,0);
          velocity.y=clamp(5.92+velocity.y*.26+(boost?.43:0)+(shark?.89:0),6.35,8.8);
          const hs=Math.hypot(velocity.x,velocity.z), launchCap=(options.fish===SAIL?16.2:options.fish===WHALE?11.8:options.fish===MAKO?12.2:shark?8.95:8.2)*(.40+.60*swimPower);
          if(hs>launchCap){velocity.x*=launchCap/hs;velocity.z*=launchCap/hs;}
          if(hs<1.4){velocity.x=Math.sin(heading)*1.4;velocity.z=Math.cos(heading)*1.4;}
        }else{
          // A tide crossing cannot snap a fish to the top of a ledge.
          verticalStep(threshold,clearance);
          velocity.y=Math.min(0,velocity.y);
        }
      }else if(!verticalStep(ny,clearance))velocity.y*=.20;
    }else if(!grounded){
      if(onStrand&&reef.height(p.x,p.z)<level(p.x,p.z)-.065){
        // Paddling resumes progressively in the wash, even for a giant
        // straddling two neighbouring sandbars. Keep the player's direction.
        const h=Math.hypot(steer.x,steer.z);
        const drift=h>.01?clamp(1.8+.28*belly*belly,1.8,4.6):1.35;
        const rate=easing(4,dt);
        velocity.x=lerp(velocity.x,drift*(h>.01?steer.x/h:Math.sin(heading)),rate);
        velocity.z=lerp(velocity.z,drift*(h>.01?steer.z/h:Math.cos(heading)),rate);
      }
      const fall=velocity.y*dt-.5*10.1*dt*dt,travel=contacts.fraction(0,fall,0);
      const tx=p.x+velocity.x*dt,tz=p.z+velocity.z*dt,ny=p.y+fall*travel;
      const floor=reef.height(tx,tz),shore=level(tx,tz);
      if(p.y>level(p.x,p.z)-.08){
        // Reject a steep wall, not a shore. A shallow slope can be touched
        // on the way down; the remainder of the impulse is absorbed by sand.
        if(floor+(onStrand?Math.abs(Math.cos(restRoll))*belly:belly)>Math.max(p.y,ny)+.22){velocity.x*=.25;velocity.z*=.25;}
        else if(floor<shore-.16||reef.canSwim(tx,Math.max(p.y,ny,floor+belly)+.06,tz,playerPad(clearance),.015)){
          p.x=tx;p.z=tz;gliding=false;
        }else {velocity.x*=.36;velocity.z*=.36;}
      }else moveHorizontal(dt,clearance);
      if(hideActive&&!hideRockFree(p.x,ny,p.z,Math.min(.21,belly))){
        p.copy(lastPosition);velocity.multiplyScalar(.40);velocity.y=0;airborne=false;
      }else {p.y=ny;velocity.y=travel<1?-.1:velocity.y-10.1*dt;}
      velocity.x*=Math.exp(-.09*dt);velocity.z*=Math.exp(-.09*dt);
      const sea=level(p.x,p.z),terrain=reef.height(p.x,p.z);
      let stripBottom=-Infinity;
      if(onStrand){
        inspectBeach(p.x,p.z,heading,species,mutant,beachTilt);
        if(!isShark(species))restPitch=lerp(restPitch,beachTilt.pitch,easing(10,dt));
        restRoll=lerp(restRoll,beachTilt.roll,easing(10,dt));
        stripBottom=strandFloor(fish,species,p,heading,restPitch,restRoll,mutant,true,true);
      }
      if(velocity.y<0&&airCrossed&&terrain>sea-.11&&(onStrand||p.y<=terrain+belly+.065)){
        inspectBeach(p.x,p.z,heading,species,mutant,beachTilt);
        let seat=beachSeat(p.x,p.z,heading,beachTilt.pitch,beachTilt.roll,species,mutant);
        if(onStrand)seat=Math.max(seat,stripBottom);
        if(p.y<=seat+.015){
          const cameFromWater=time-sandAtTime>1.6, fallSpeed=Math.abs(velocity.y);
          grounded=onStrand=true;settlingDraft=false;sandAtTime=time;sandLandings++;
          if(cameFromWater){
            restPitch=beachTilt.pitch;restRoll=restSide(species)?clamp(roll,-.21,.21):beachTilt.roll;
          }
          shoreCarryX=clamp(velocity.x*.39,-3.2,3.2);shoreCarryZ=clamp(velocity.z*.39,-3.2,3.2);
          beachStamp(p,heading,species,mutant,clamp(.22+fallSpeed*.13,.42,1.42),0);
          p.y=beachSeat(p.x,p.z,heading,restPitch,restRoll,species,mutant);velocity.set(0,0,0);
          if(cameFromWater)ui.notify("На песке! WASD — короткими прыжками обратно к воде",2600);
        }
      }
      if(onStrand&&!grounded){
        const bottom=stripBottom;
        // Glide down the swash under the remaining impulse. Gravity does
        // not build an invisible free-fall velocity while touching sand.
        if(p.y<bottom){p.y=bottom;velocity.y=Math.max(velocity.y,-1.3);}
      }
      const relative=p.y-sea;
      if(!airCrossed&&relative>=0){
        airCrossed=true;splashCrossing("exit",time,dt,shark?1.16:.72);splashSound(shark?.75:.43);
      }
      if(!grounded&&relative<=0&&velocity.y<0){
        const landed=airCrossed;
        airborne=false;airCrossed=false;waitBreach=.55;wetEntry=landed?.34:0;waterEntries++;
        settlingDraft=onStrand;
        if(landed){splashCrossing("entry",time,dt,shark?1.65:1.10);splashSound(shark?1:.70);}
      }
      if(airborne&&!grounded&&relative>.07){
        splashes.trackAir?.(p,velocity,SPRAY_WIDTH[options.fish],dt,oceanClock===null?time:oceanClock+(time-tick));
      }
    }
    const hspeed=Math.hypot(velocity.x,velocity.z), yawBefore=heading;
    // Reverse the travelling fin wave instead of turning an eel through
    // 180°. Retain that pose while it coasts after releasing S.
    if(species!==EEL||airborne||grounded)backstroke=false;
    else if(z||x||vertical||hspeed<.03)backstroke=z<0;
    if(grounded){yawMotion.v=0;}
    else if(species===EEL&&!airborne){
      const sign=backstroke?-1:1;
      if((x||z)&&Math.hypot(steer.x,steer.z)>.001){
        heading=followAngle(yawMotion,heading,Math.atan2(sign*steer.x,sign*steer.z),yawRate*2,5.35,dt);
      }else if(vertical)heading=followAngle(yawMotion,heading,cameraMouse.yaw,4,3.1,dt);
      else yawMotion.v=0;
    }else if(!inEvolution&&!gliding&&tick-biteAt<.18){
      yawMotion.v=0;heading=turn(heading,attackYaw,easing(13,dt));
    }else if(manualPassage||gliding||tick-lastImpact<.42||(!x&&!z&&tick-lastImpact<1.15)){
      // A tight arch can clip one component of velocity. Never mistake that
      // collision response for a request to turn into the side of the arch.
      if(x||z)heading=followAngle(yawMotion,heading,Math.atan2(steer.x,steer.z),yawRate*2,Math.min(6.5,1.7+yawRate*.77),dt);
      else yawMotion.v=0;
    }else if(hspeed>.23){
      const goal=Math.atan2(velocity.x,velocity.z);
      heading=followAngle(yawMotion,heading,goal,yawRate*2,Math.min(6.5,1.7+yawRate*.77),dt);
    }else if(vertical)heading=followAngle(yawMotion,heading,cameraMouse.yaw,4,3.1,dt);
    else yawMotion.v=0;
    // Turning or diving in place also sweeps a long snout. Try each axis
    // separately if the combined turn would lever a fin through the wall.
    const nextPitch=followAngle(diveMotion,pitch,clamp(Math.atan2(backstroke?-velocity.y:velocity.y,Math.max(.9,hspeed)),-1.36,1.36),airborne?20:14,airborne?8:5,dt);
    if(contacts.clearTurn(options.fish,heading,nextPitch,roll))pitch=nextPitch;
    else{
      if(!contacts.clearTurn(options.fish,heading,pitch,roll)){
        heading=yawBefore;yawMotion.v=0;
      }
      if(contacts.clearTurn(options.fish,heading,nextPitch,roll))pitch=nextPitch;
      else diveMotion.v=0;
    }
    turnRate=lerp(turnRate,clamp(unitAngle(heading-yawBefore)/Math.max(dt,.002),-2.6,2.6),easing(9,dt));
    const bank=lerp(roll,clamp(-turnRate*(shark?.20:.15),-.44,.44),easing(7,dt));
    if(onStrand){
      // Tiny hops should not point a long shark straight at the sky or
      // drive its head into the slope. Carry the slope normal through the
      // arc and unfold only when an open fin would actually fit.
      if(!airborne){
        const length=lengths[species]*mutant;
        const clear=p.y-strandFloor(fish,species,p,heading,restPitch,0,mutant,false);
        if(clear>Math.min(.55,.037*length)||strandFold<1)strandFold=Math.max(0,strandFold-dt*3.4);
        restRoll=lerp(restRoll,0,easing(10,dt));
        if(!strandFold){onStrand=false;diveMotion.v=0;}
      }else strandFold=Math.min(1,strandFold+dt*10);
      pitch=restPitch;roll=restRoll;diveMotion.v=0;
      if(onStrand&&(grounded||!airborne)){
        const bottom=strandFloor(fish,species,p,heading,pitch,roll,mutant,true,true);
        p.y=Math.max(p.y,bottom);pitch=restPitch;
      }
    }
    else if(contacts.clearTurn(options.fish,heading,pitch,bank))roll=bank;
    if(inDuel&&duelState){
      const a=DUEL_BOUNDS,dx=p.x-a.x,dz=p.z-a.z,r=Math.hypot(dx,dz);
      if(r>a.radius-.06){
        const nx=dx/r,nz=dz/r,outer=Math.max(0,velocity.x*nx+velocity.z*nz);
        p.x=a.x+nx*(a.radius-.06);p.z=a.z+nz*(a.radius-.06);
        velocity.x-=outer*nx;velocity.z-=outer*nz;
      }
      if(duelState.phase==="prep"&&p.x*duelState.side<.86){
        p.x=duelState.side*.86;if(velocity.x*duelState.side<0)velocity.x=0;
      }
      if(p.y<a.yMin||p.y>a.yMax){p.y=clamp(p.y,a.yMin,a.yMax);velocity.y=0;airborne=false;}
    }
    speed=lerp(speed,p.distanceTo(lastPosition)/Math.max(dt,.0001),easing(11,dt));
    fish.root.rotation.set(-pitch,heading,roll,"YXZ");fish.root.position.copy(p);
    const dry=p.y>level(p.x,p.z)+.07;
    fish.update(dt,grounded?0:speed,time,{
      turn:grounded?0:turnRate,pitch,outOfWater:dry||grounded,grounded:onStrand?strandFold:false,
      sandHeight:onStrand?touchSand:null,reverse:backstroke,charge:species===EEL?chargeAt(tick-shockAt):0,puff:puffAmount,
      bite:inEvolution?evolution.jaw():Math.max(species===EEL?0:biteAnim(tick-biteAt),feeding.jaw(fish.root,tick)),
      feeding:inEvolution,throat:inEvolution?evolution.throat():0
    });
    if(!dry&&speed>1.80&&!airborne&&tick-lastWake>.24){
      lastWake=tick;stirAtPoint(p,heading,clamp(.15+speed*.032,.20,.45));
    }
    if(options.sound&&pulseFilter&&audio){
      const squall=reef.storm||0;
      pulseFilter.frequency.setTargetAtTime((dry?700+700*squall:154+54*squall)+speed*12,audio.currentTime,.25);
    }
  }
  function updateRemote(dt,t,now=performance.now()){
    if(inRoom&&roomLive){
      const m=timeline.sample(now,dt);
      if(m?.visible){
        if(!other||otherSpecies!==m.species){
          drop(other);other=makeFish(T,m.species);other.baseScale=other.root.scale.x;other.displayedGrowth=1;skin.prepare(other);otherSpecies=m.species;
          other.root.rotation.order="YXZ";scene.add(other.root);
          other.signalMats=[];
          other.root.traverse(node=>{
            const mat=node.material;
            if(mat?.emissive&&!other.signalMats.some(x=>x.mat===mat)){
              other.signalMats.push({mat,tint:mat.emissive.clone(),intensity:mat.emissiveIntensity});
            }
          });
        }
        if(!other.root.visible){other.bendRate=0;other.reversing=false;}
        other.displayedGrowth=lerp(other.displayedGrowth,hideActive?1:peerGrowth,easing(4,dt));
        other.root.scale.setScalar(other.baseScale*other.displayedGrowth);
        const along=m.vx*Math.sin(m.yaw)+m.vz*Math.cos(m.yaw);
        const reverse=other.reversing=m.species===EEL&&m.speed>.09&&along<(other.reversing?.13:-.23);
        other.root.visible=true;other.root.position.fromArray(m.p);other.root.rotation.set(-m.pitch,m.yaw,0,"YXZ");
        const sea=level(m.p[0],m.p[2]),wet=m.p[1]<sea+(remoteWet?.14:-.075);
        if(remoteWet!==wet&&other.root.position.distanceToSquared(p)<54*54){
          const horizontal=Math.cos(m.pitch)*m.speed;
          splashes.emit(m.p[0],sea,m.p[2],wet?1.0:.65,{kind:wet?"entry":"exit",
            vx:Math.sin(m.yaw)*horizontal,vy:Math.sin(m.pitch)*m.speed,vz:Math.cos(m.yaw)*horizontal,width:SPRAY_WIDTH[m.species]??.55});
        }
        remoteWet=wet;
        // Interpolation already owns the peer's position. Filter only the
        // derivative driving fins and roll, not the shared contact point.
        const rawTurn=clamp(m.turn,-2.6,2.6);
        const turnOther=other.bendRate=lerp(other.bendRate??0,rawTurn,easing(15,dt));
        other.root.rotation.z=-.11*turnOther;
        const scale=other.displayedGrowth;
        let nearDry=false;
        const nearby=other.root.position.distanceToSquared(p)<110*110;
        if(m.p[1]>=sea-.09&&m.speed<2.8&&nearby&&reef.height(m.p[0],m.p[2])>sea-.16){
          inspectBeach(m.p[0],m.p[2],m.yaw,m.species,scale,peerBeachTilt);
          const bottom=beachSeat(m.p[0],m.p[2],m.yaw,peerBeachTilt.pitch,peerBeachTilt.roll,m.species,scale);
          nearDry=Math.abs(m.p[1]-bottom)<clamp(.075+.045*scale*lengths[m.species],.09,.25);
          if(nearDry){
            beachStamp(other.root.position,m.yaw,m.species,scale,other.onDry?.32:1,1);
            // A peer transmits the fitted pitch and actual hop height.
            // Do not snap each small hop back down to the dry resting pose.
            other.root.position.y=Math.max(m.p[1],beachSeat(m.p[0],m.p[2],m.yaw,m.pitch,peerBeachTilt.roll,m.species,scale));
            other.root.rotation.set(-m.pitch,m.yaw,peerBeachTilt.roll,"YXZ");
          }
        }
        if(nearDry)other.strandFold=1;
        else if(other.strandFold){
          // No extra packet or position correction. Carry the same folded
          // silhouette until the interpolated tail has cleared the bank.
          const at=other.root.position;
          const clear=at.y-strandFloor(other,m.species,at,m.yaw,m.pitch,0,scale,false);
          if(!nearby||!Number.isFinite(clear))other.strandFold=0;
          else if(other.strandFold<1||clear>Math.min(.55,.037*lengths[m.species]*scale)&&at.y<sea)
            other.strandFold=Math.max(0,other.strandFold-dt*3.4);
          if(other.strandFold)other.root.rotation.z=lerp(other.root.rotation.z,restSide(m.species),other.strandFold);
        }
        other.onDry=nearDry;
        skin.ageScuff(other,dt);
        other.update(dt,nearDry?0:m.speed,t,{
          turn:nearDry?0:turnOther,pitch:m.pitch,outOfWater:nearDry||!wet,grounded:other.strandFold||false,
          sandHeight:other.strandFold?peerSand:null,reverse,charge:m.species===EEL?chargeAt(tick-peerShockAt):0,puff:hideActive?0:m.puff??0,
          bite:m.species===EEL?0:Math.max(biteAnim(tick-peerBiteAt,m.species),feeding.jaw(other.root,tick))
        });
        if(wet&&m.speed>1.9&&tick-peerWakeAt>.31&&other.root.position.distanceToSquared(p)<32*32){peerWakeAt=tick;stirAtPoint(other.root.position,m.yaw,.26);}
      }else if(other)other.root.visible=false;
    }else if(other)other.root.visible=false;
  }
  function drawPeerSignal(){
    peerGlow.visible=false;
    if(hideActive||!inRoom||!other?.root.visible||peerHealth<=0||mode!=="play"){
      peerBadge.hidden=true;return;
    }
    const loc=other.root.position,d=loc.distanceTo(p),far=clamp((d-16)/22,0,1);
    const lift=otherSpecies===PORCUPINE?.24+.12*(timeline.display?.puff??0):otherSpecies===PIRANHA?.23:otherSpecies===SAIL?1.24:otherSpecies===WHALE?2.16:otherSpecies===MAKO?1.27:otherSpecies===4?1.01:otherSpecies===5?.50:.76;
    badgeSpot.copy(loc);badgeSpot.y+=lift*(other.displayedGrowth??1)+far*.19;
    camera.updateMatrixWorld();
    badgeView.copy(badgeSpot).applyMatrix4(camera.matrixWorldInverse);
    badgeSpot.project(camera);
    if(d<289&&badgeView.z<-.38&&Math.abs(badgeSpot.x)<1.035&&Math.abs(badgeSpot.y)<1.075&&badgeSpot.z<1){
      const info=[];
      if(peerHealth<100)info.push(Math.ceil(peerHealth)+"%");
      if(d>19)info.push((d<45?Math.round(d):Math.round(d/5)*5)+" м");
      drawBadge(peerName||"Друг",info,far);
    }else peerBadge.hidden=true;
    if(far>.001&&d<269){
      const w=clamp(1.7+d*.051,2.2,12);
      peerGlow.position.copy(loc);peerGlow.scale.set(w,w,1);
      peerGlow.material.opacity=far*(.36-.12*clamp((d-70)/160,0,1));
      peerGlow.visible=true;
    }
    for(const {mat,tint,intensity} of other.signalMats??[]){
      mat.emissive.copy(tint);
      mat.emissive.r+=.023*far;mat.emissive.g+=.15*far;mat.emissive.b+=.175*far;
      mat.emissiveIntensity=Math.max(.85,intensity);
    }
  }
  function animatePortrait(dt,t){
    fish.root.position.copy(fishStage);
    fish.root.position.y+=.10*rigScale(options.fish)*Math.sin(t*1.19);
    fish.root.rotation.set(-.03,-.19+Math.sin(t*.33)*.28,.038*Math.sin(t*1.11),"YXZ");
    fish.update(dt,1.65,t,{turn:.13*Math.sin(t),pitch:0,menu:true});
  }
  function drawCamera(dt,t){
    const chase=mode==="play"||mode==="pause";
    const size=framingScale(options.fish),bodyCam=chaseScale(options.fish),small=size<.5;
    const near=small?(chase?Math.max(.004,.08*bodyCam):Math.max(.002,.08*size)):.08;
    camera.near=near;
    const camGap=small?.57*bodyCam:.57, camPad=small?.14*bodyCam:.14;
    const camMargin=Math.max(.008,.027*bodyCam);
    let floorRestricted=false;
    const cameraSafe=(point,gap=camGap)=>reef.canSwim(point.x,point.y,point.z,camPad,gap);
    function scanArm(end,out,steps){
      out.copy(pivot);
      for(let i=1;i<=steps;i++){
        camSample.copy(pivot).lerp(end,i/steps);
        if(!cameraSafe(camSample)){
          return camSample.y<=reef.height(camSample.x,camSample.z)+camGap;
        }
        out.copy(camSample);
      }
      return false;
    }
    // Fit a straight line, not just its end, over the seabed. This is
    // only called for seabed contact; reefs/arches still use the same
    // solid collision query and can legitimately shorten the camera.
    function fitTerrainLine(end,steps){
      let rise=0;
      for(let i=1;i<=steps;i++){
        const t=i/steps;
        camSample.copy(pivot).lerp(end,t);
        const bed=reef.height(camSample.x,camSample.z)+camGap+camMargin;
        rise=Math.max(rise,(bed-camSample.y)/t);
      }
      return rise;
    }
    if(chase){
      const a=cameraMouse.yaw,e=cameraMouse.pitch;
      let dist=cameraMouse.length*(.21+.79*mutant)*bodyCam;
      if(inEvolution&&tick-stageCameraTime<.48){
        const u=clamp((tick-stageCameraTime)/.48,0,1);
        dist=lerp(stageCameraStart,dist,u*u*(3-2*u));
      }
      const whale=options.fish===WHALE,shark=isShark(options.fish);
      const aimWeight=(whale?1.65:options.fish===SAIL?1.12:options.fish===MAKO?1.04:shark?.88:.64)*mutant*bodyCam;
      const back=Math.cos(e);
      dir.set(-Math.sin(a)*back+.105*Math.cos(a),-.89*Math.sin(e)+.14,-Math.cos(a)*back-.105*Math.sin(a)).normalize();
      // Sweep from the swimmer, never from the aim point beyond a wall.
      // Beach and seabed both need a short lift: the fish's own hull
      // fits closer to the sand than the camera's clipping clearance.
      pivot.copy(p);
      pivot.y+=.16*bodyCam;
      const bed=reef.height(p.x,p.z);
      const lifted=Math.max(pivot.y,bed+camGap+(grounded?.14:camMargin));
      if(lifted>pivot.y){
        // Only step to the raised anchor through free 3-D space.
        // Near the fish allow its smaller floor gap, not a smaller wall.
        let open=true;
        const lowGap=Math.max(.001,Math.min(.028*bodyCam,(pivot.y-bed)*.6));
        for(let i=1;i<=3;i++){
          camSample.set(pivot.x,lerp(pivot.y,lifted,i/3),pivot.z);
          if(!cameraSafe(camSample,lowGap)){open=false;break;}
        }
        if(open){pivot.y=lifted;floorRestricted=true;}
      }
      // Water is not a wall and does not affect the camera arm.
      if(whale){
        // Keep the original wide rear view, nudging its anchor just 34 cm
        // toward the head while keeping the wider rear frame.
        shoulder.set(.34*Math.sin(heading),0,.34*Math.cos(heading));
        baseLook.copy(pivot).add(shoulder);
        q.copy(pivot);
        for(let i=1;i<=3;i++){
          camSample.copy(q).lerp(baseLook,i/3);
          if(!cameraSafe(camSample))break;
          pivot.copy(camSample);
        }
      }
      goalLook.copy(p);
      if(whale){goalLook.x=pivot.x;goalLook.z=pivot.z;}
      goalLook.x+=Math.sin(a)*Math.cos(e)*aimWeight;
      goalLook.y+=(grounded?.075:.30)*bodyCam+Math.sin(e)*aimWeight;
      goalLook.z+=Math.cos(a)*Math.cos(e)*aimWeight;
      camTrial.copy(pivot).addScaledVector(dir,dist);
      const ranIntoBed=scanArm(camTrial,wantedCam,16);
      if(ranIntoBed&&wantedCam.distanceToSquared(pivot)<dist*dist*.95){
        floorRestricted=true;
        // Looking steeply up throws the nominal arm down into the sand.
        // Keep its yaw and usable rear spacing, and use only the modest
        // lift needed by the actual slope. Don't vault a cliff to get it.
        const horizontal=Math.hypot(dir.x,dir.z);
        camRear.set(dir.x,0,dir.z).multiplyScalar(1/Math.max(.0001,horizontal));
        camTrial.copy(pivot).addScaledVector(camRear,dist*Math.max(horizontal,.84));
        camTrial.y+=Math.max(dir.y*dist,.034*dist);
        const rise=fitTerrainLine(camTrial,16);
        if(rise<=Math.max(.045,dist*.40)){
          camTrial.y+=rise;
          scanArm(camTrial,camResult,16);
          if(camResult.distanceToSquared(pivot)>wantedCam.distanceToSquared(pivot)){
            wantedCam.copy(camResult);
          }
        }
      }
      camera.fov=mini()?56:51;
    }else{
      const facing=.45+Math.sin(t*.53)*.28, x=mini()?2.20:2.65,z=mini()?1.23:1.70;
      const portraitScale=(mini()?clamp(.83/camera.aspect,1.10,2.10):1.0)*PORTRAIT[options.fish]*size;
      animatePortrait(dt,t);
      wantedCam.copy(fishStage).add(v(x*Math.cos(facing)*.9*portraitScale,options.fish===WHALE?3.15:options.fish===SAIL?1.37:options.fish===5?1.72:.45*size,(z+Math.sin(facing)*.88)*portraitScale));
      baseLook.copy(fish.root.position);
      dir.subVectors(baseLook,wantedCam).normalize();
      right.crossVectors(dir,T.Object3D.DEFAULT_UP).normalize();
      goalLook.copy(baseLook).addScaledVector(right,mini()?0:-.91*PORTRAIT[options.fish]*.91*size);
      if(mini()||small)goalLook.y-=(mini()?.34:.20)*portraitScale;
      camera.fov=mini()?55:42;
    }
    camera.updateProjectionMatrix();
    // A centimetre-scale model must remain framed even if it moves several
    // body lengths in one frame. Follow translation before smoothing aim.
    if(chase&&small&&!snapCamera){
      cameraStep.subVectors(p,cameraAnchor);
      if(cameraStep.lengthSq()<36){camera.position.add(cameraStep);camLook.add(cameraStep);}
    }
    cameraAnchor.copy(p);
    if(snapCamera||camera.position.lengthSq()===0){snapCamera=false;camera.position.copy(wantedCam);camLook.copy(goalLook);}
    else{
      q.copy(camera.position).lerp(wantedCam,easing(mode==="play"?12.5:7,dt));
      let clear=true;
      if(chase){
        if(floorRestricted){
          // A smoothed point near the bed may be a few centimetres too
          // low even when the endpoints are valid. Keep the eased rear
          // distance instead of alternately snapping to the full arm.
          const rise=fitTerrainLine(q,7);
          if(rise<=Math.max(.033,.24*bodyCam))q.y+=rise;
        }
        for(let i=1;i<=7;i++){
          camSample.copy(pivot).lerp(q,i/7);
          if(!cameraSafe(camSample)){clear=false;break;}
        }
      }
      camera.position.copy(clear?q:wantedCam);
      camLook.lerp(goalLook,easing(12,dt));
    }
    if(eventState?.kind===2&&eventState.local&&fisher?.camera&&chase){
      const weight=fisher.camera(eventEye,eventLook,camera.aspect);
      if(weight>0){camera.position.lerp(eventEye,weight);camLook.lerp(eventLook,weight);}
    }
    camera.lookAt(camLook);
  }
  // Shy small fish give the approaching player space, then ease back onto
  // their old shoal path. Integrate from the rendered location (including a
  // contact correction from last frame), never jump to the offset target.
  function shySwim(entry,actor,px,py,pz,yaw,pace,dt,phase){
    const r=actor.root.position;
    const a=entry.shy??(entry.shy={x:0,z:0,vx:0,vz:0,set:false,yaw:{v:0},pace});
    if(!a.set){
      a.set=true;r.set(px,py,pz);actor.root.rotation.y=yaw;
      return pace;
    }
    let threat=p,vel=speed,course=heading;
    if(roomSignals){
      let best=null;
      for(const actor of roomSignals)if(actor&&(!best||r.distanceToSquared(actor.position)<r.distanceToSquared(best.position)))best=actor;
      if(best){threat=best.position;vel=best.velocity.length();course=best.heading;}
    }
    const dx=r.x-threat.x,dz=r.z-threat.z,dy=(r.y-threat.y)*1.28;
    const distance=Math.hypot(dx,dz,dy),flat=Math.hypot(dx,dz);
    const reach=2.28+Math.min(1.97,vel*.19)+(roomSignals?.25:isShark(options.fish)?.63:0);
    const awake=mode==="play"&&(roomSignals?roomSignals.some(Boolean):health>0&&!airborne);
    const ahead=flat>.001?(dx*Math.sin(course)+dz*Math.cos(course))/flat:1;
    const panic=mode==="play"&&quake.active?(quake.intensityAt?.(r.x,r.z)??quake.strength)*(1-clamp(r.distanceTo(camera.position)/80,0,1)):0;
    const alert=panic>.12||awake&&distance<reach&&(ahead>-.31||distance<1.28)&&(vel>.24||distance<1.13);
    let vx=-a.x*.93,vz=-a.z*.93;
    if(alert){
      const angle=flat>.001?Math.atan2(dx,dz):course+(Math.sin(phase)>0?1:-1)*1.57;
      let flee=panic>.12?phase*2.39996+Math.atan2(r.x-quakeEpicenter.x,r.z-quakeEpicenter.z)*.28:angle+.48*Math.sin(phase*1.618);
      const nook=reef.findRefuge?.(r.x,r.y,r.z,3.35);
      if(panic<=.12&&nook&&(nook.x-r.x)*dx+(nook.z-r.z)*dz>0)flee=turn(flee,Math.atan2(nook.x-r.x,nook.z-r.z),.72);
      const urgency=panic>.12?1.2+2.9*panic:smoothPanic(distance,reach);
      vx=Math.sin(flee)*urgency-a.x*.14;vz=Math.cos(flee)*urgency-a.z*.14;
    }
    a.vx=lerp(a.vx,vx,easing(alert?7.2:2.6,dt));a.vz=lerp(a.vz,vz,easing(alert?7.2:2.6,dt));
    a.x+=a.vx*dt;a.z+=a.vz*dt;
    const spread=Math.hypot(a.x,a.z);
    if(spread>3.6){a.x*=3.6/spread;a.z*=3.6/spread;}
    const mx=px+a.x-r.x,mz=pz+a.z-r.z;
    const scale=Math.min(1,(pace+(alert?2.52:.99))*dt/Math.max(.001,Math.hypot(mx,mz)));
    const xx=r.x+mx*scale,zz=r.z+mz*scale,ox=r.x,oz=r.z;
    if(isFree(xx,r.y,zz,.24)){r.x=xx;r.z=zz;}
    else{
      if(isFree(xx,r.y,r.z,.24))r.x=xx;
      if(isFree(r.x,r.y,zz,.24))r.z=zz;
    }
    // Rejoin the orbit slowly even if the desired route lies above a wall.
    const yy=r.y+clamp(py-r.y,-.85*dt,.85*dt);
    if(isFree(r.x,yy,r.z,.24))r.y=yy;
    const sx=r.x-ox,sz=r.z-oz,moved=Math.hypot(sx,sz);
    // Keep the last bearing when blocked instead of flicking between the
    // orbit tangent and a barely measurable push away from the wall.
    const actual=moved/Math.max(.001,dt);
    if(actual>.055)actor.root.rotation.y=followAngle(a.yaw,actor.root.rotation.y,Math.atan2(sx,sz),alert?15:9.4,alert?7.5:4.8,dt);
    else a.yaw.v=0;
    a.pace=lerp(a.pace,actual,easing(alert?13:9,dt));
    return a.pace;
  }
  function smoothPanic(distance,reach){return .98+2.56*Math.pow(clamp(1-distance/reach,0,1),.64);}
  function animateProps(t,dt=.016){
    for(const entry of school){
      const {individual:k,index:i,life}=entry;
      if(life.health<=0)continue;
      const cluster=i<10?0:1, dx=cluster?-11:9,dz=cluster?9:-4,cy=cluster?-8.6:-6.25;
      const a=t*(cluster?.17:.2)+i*.268, r=3.15+(i%5)*.78;
      const px=dx+Math.sin(a)*r,pz=dz+Math.cos(a)*r;
      k.root.visible=(!options.economy||i%2===0)&&(px-camera.position.x)**2+(pz-camera.position.z)**2<((options.economy?52:61)+13*(reef.visionStrength??0))**2;
      if(!k.root.visible)continue;
      const py=clamp(cy+.67*Math.sin(a*1.66)+.16*(i%4),reef.height(px,pz)+1.0,-1.3);
      const pace=shySwim(entry,k,px,py,pz,Math.atan2(Math.cos(a),-Math.sin(a)),.99,dt,i+.71);
      k.root.rotation.z=.06*Math.sin(a);
      k.update(dt,pace,t+i*.17,{});
    }
    for(const [i,entry] of wildlife.entries()){
      const {actor,type,cx,cz,lane,depth,life}=entry;
      if(life.health<=0)continue;
      const visible=(cx-camera.position.x)**2+(cz-camera.position.z)**2<((options.economy?52:61)+13*(reef.visionStrength??0))**2;
      actor.root.visible=visible;if(!visible)continue;
      const w=(type===5?.24:type===7?.37:.31),a=t*w+i*1.64;
      const px=cx+Math.sin(a)*lane,pz=cz+Math.cos(a)*lane*.67,floor=reef.height(px,pz);
      if(type===5){
        const r=actor.root.position;
        if(!entry.placed){
          r.set(px,Math.min(-1.72,floor+depth),pz);
          entry.bearing={v:0};actor.root.rotation.y=Math.atan2(Math.cos(a),-.67*Math.sin(a));
          entry.placed=true;continue;
        }
        const ox=r.x,oy=r.y,oz=r.z;
        const len=Math.hypot(px-ox,pz-oz),stride=Math.min(1,2.8*dt/Math.max(.001,len));
        const xx=ox+(px-ox)*stride,zz=oz+(pz-oz)*stride;
        const open=(x,z)=>isFree(x,oy,z,.71);
        entry.contact=!open(xx,zz);
        if(!entry.contact){r.x=xx;r.z=zz;}
        else{
          if(open(xx,r.z))r.x=xx;
          if(open(r.x,zz))r.z=zz;
        }
        const bed=reef.height(r.x,r.z), cruise=Math.min(-1.72,bed+depth+.22*Math.sin(t*.87+i));
        // Only follow the sand under the ray, never the cliff ahead. Its
        // vertical correction is capped even if several frames are missed.
        const rise=clamp(cruise-oy,-.61*dt,.64*dt);
        if(isFree(r.x,oy+rise,r.z,.65))r.y+=rise;
        const vx=r.x-ox,vz=r.z-oz,dist=Math.hypot(vx,vz);
        if(dist>.06*dt)actor.root.rotation.y=followAngle(entry.bearing,actor.root.rotation.y,Math.atan2(vx,vz),6.8,3.5,dt);
        else entry.bearing.v=0;
        const slope=-clamp(Math.atan2(r.y-oy,12*dt+dist),-.19,.19);
        actor.root.rotation.x=lerp(actor.root.rotation.x,slope,easing(7,dt));
        actor.root.rotation.z=.052*Math.sin(a);
        actor.update(dt,dist/Math.max(.001,dt),t+i*.83,{pitch:-actor.root.rotation.x,turn:.13,outOfWater:false});
        continue;
      }
      const py=clamp(floor+depth+.38*Math.sin(t*.87+i),floor+.88,-1.72);
      const pace=shySwim(entry,actor,px,py,pz,Math.atan2(Math.cos(a),-.67*Math.sin(a)),lane*w,dt,i+3.1);
      actor.root.rotation.x=.040*Math.sin(t*.9+i);actor.root.rotation.z=.07*Math.sin(a);
      actor.update(dt,pace,t+i*.83,{pitch:-actor.root.rotation.x,turn:.18,outOfWater:false});
    }
  }
  let drag=null,hadMouseLock=false;
  clearMouseDrag=()=>{
    const id=drag?.id;drag=null;
    try{if(id!=null&&canvas.hasPointerCapture?.(id))canvas.releasePointerCapture(id);}catch{}
  };
  document.addEventListener("pointerlockchange",()=>{
    const locked=document.pointerLockElement===canvas;
    // Pointer lock is asynchronous. A quick reopen can arrive while the
    // previous dialog's resume request is still settling. Don't let the
    // canvas capture clicks intended for a newly opened panel.
    if(locked&&gameDialogOpen()){
      lockPending=false;
      if(publicMod?.shown())modUnlock=true;
      document.exitPointerLock?.();return;
    }
    const deliberateUnlock=!locked&&modUnlock;
    if(!locked)modUnlock=false;
    lockPending=false;
    captureHint(!locked&&finePointer()&&mode==="play"&&!gameDialogOpen()&&(!hadMouseLock||deliberateUnlock));
    if(hadMouseLock&&!locked&&mode==="play"&&!gameDialogOpen()&&!deliberateUnlock)switchView("pause");
    hadMouseLock=locked;
  });
  function lookBy(dx,dy,gain=1){
    if(hideLocked)return;
    cameraMouse.yaw=unitAngle(cameraMouse.yaw-clamp(dx,-115,115)*.0041*gain);
    cameraMouse.pitch=clamp(cameraMouse.pitch-clamp(dy,-110,110)*.0041*gain,-1.29,1.28);
  }
  touchControls=mountTouchControls({canvas,stick:document.getElementById("stick"),
    buttons:document.querySelectorAll("#touch [data-key]"),
    allowed:()=>mode==="play"&&!hideLocked&&!gameDialogOpen()&&health>0&&!liftHeld,
    onLook:lookBy});
  canvas.addEventListener("pointerdown",e=>{
    if(e.pointerType!=="mouse"||mode!=="play"||hideLocked||gameDialogOpen())return;
    if(document.pointerLockElement!==canvas&&finePointer()&&canvas.requestPointerLock){lockMouse();return;}
    if(e.button===0)attackNow();
    if(document.pointerLockElement===canvas)return;
    drag={id:e.pointerId,x:e.clientX,y:e.clientY};try{canvas.setPointerCapture?.(e.pointerId);}catch{}
  });
  document.addEventListener("pointermove",e=>{
    if(mode!=="play"||e.pointerType!=="mouse"||gameDialogOpen())return;
    if(document.pointerLockElement===canvas||(e.target===canvas&&drag?.id!==e.pointerId))lookBy(e.movementX,e.movementY);
  });
  canvas.addEventListener("pointermove",e=>{
    if(mode!=="play"||gameDialogOpen()||document.pointerLockElement===canvas||drag?.id!==e.pointerId)return;
    const dx=e.clientX-drag.x,dy=e.clientY-drag.y;drag.x=e.clientX;drag.y=e.clientY;lookBy(dx,dy);
  });
  for(const n of ["pointerup","pointercancel","lostpointercapture"])
    canvas.addEventListener(n,e=>{if(drag?.id===e.pointerId)clearMouseDrag();});
  canvas.addEventListener("wheel",e=>{if(mode==="play"&&!hideLocked&&!gameDialogOpen()){e.preventDefault();cameraMouse.length=clamp(cameraMouse.length*Math.exp(e.deltaY*.0011),options.fish===WHALE?8.35:options.fish===SAIL?3.85:options.fish===MAKO?4.5:isShark(options.fish)?3.3:1.9,options.fish===WHALE?21:options.fish===SAIL?11.5:options.fish===MAKO?12:isShark(options.fish)?10:7.3);}},{passive:false});
  canvas.addEventListener("contextmenu",e=>e.preventDefault());
  canvas.addEventListener("webglcontextlost",e=>{e.preventDefault();evolution.leave();profile.setView("fatal");fail("Потеряна связь с видеокартой. Обнови страницу, чтобы вернуться на риф.",e);});
  addEventListener("keydown",e=>{
    if(publicMod?.shown()){
      const typing=e.target?.matches?.("input,textarea");
      if((e.code==="Escape"||e.code==="KeyY"&&!typing)&&!e.repeat){e.preventDefault();publicMod.close();}
      return;
    }
    if(e.code==="Escape"&&!e.repeat&&ui.weatherOpen()){e.preventDefault();ui.toggleWeather(weather);return;}
    const typing=e.target?.matches?.('input:not([type="range"]):not([type="checkbox"]),textarea');
    if(e.code==="KeyY"&&!e.repeat&&inEvolution&&mode==="play"&&!typing&&publicMod?.open()){
      e.preventDefault();return;
    }
    if(e.code==="KeyY"&&!e.repeat&&powerMenuAllowed()&&!typing){e.preventDefault();toggleWeatherMenu();return;}
    if(e.target?.matches?.("input,textarea,select"))return;
    if(e.code==="Escape"&&!e.repeat){
      if(mode==="play"){e.preventDefault();switchView("pause");}
      else if(mode==="pause"){e.preventDefault();switchView("play");lockMouse();}
      else if(mode==="lobby"){e.preventDefault();backFromLobby();}
      return;
    }
    if(e.code==="F1"&&!e.repeat){e.preventDefault();toggleQuality();return;}
    if(mode==="play"&&!hideLocked){
      if(e.code==="KeyG"&&options.fish===PORCUPINE){e.preventDefault();if(!e.repeat)inflateNow();return;}
      if(e.code==="KeyF"||e.code==="KeyX"){
        e.preventDefault();
        if(!e.repeat)(e.code==="KeyF"?stirNow:attackNow)();
        return;
      }
      if(["KeyW","KeyS","KeyA","KeyD","KeyC","Space","ShiftLeft","ShiftRight","ControlLeft","ControlRight","ArrowUp","ArrowDown","ArrowLeft","ArrowRight","KeyQ","KeyE"].includes(e.code)){e.preventDefault();keys.add(e.code);}
    }
  });
  addEventListener("keyup",e=>keys.delete(e.code));addEventListener("blur",clearInput);
  const apex=makePredator(T,scene,reef);
  registerPrey(apex,APEX);
  function render(now){
    requestAnimationFrame(render);
    if(mobileRendering.sample(now,mode==="play"&&!document.hidden)){
      renderer.setPixelRatio(mobileRendering.pixelRatio(devicePixelRatio,options.economy,
        Math.max(300,innerWidth),Math.max(260,innerHeight)));
    }
    if(mode==="title"&&ui.fishCatalogOpen())return;
    if(mode==="lobby"){
      if(roomLive)lobby.pose({p:fishStage.toArray(),yaw:0,pitch:0,speed:0,species:options.fish,active:false,growth:1,powers:selfPowers});
      if(ui.fishCatalogOpen())return; // Network stays active behind the catalogue.
      // Hold the camera and water phase: animate fish, not menu parallax.
      // Cap idle redraws without making the model or the network stand still.
      const delta=previous?(now-previous)*.001:.03;
      if(!lobbyDirty&&delta<.029)return;
      const dt=clamp(delta,0,.073);
      previous=now;stageTime+=dt;
      if(lobbyDirty){
        lobbyDirty=false;snapCamera=true;drawCamera(dt,stageTime);
        reef.setSwimmer?.(null);reef.update(0,tick,camera);
      }else animatePortrait(dt,stageTime);
      animateProps(stageTime,dt);reef.animateLobbyFauna?.(dt,stageTime,camera);
      renderer.render(scene,camera);drawFrames++;return;
    }
    if(previous&&mode==="pause"&&now-previous<65)return;
    const dt=previous?clamp((now-previous)*.001,.001,.089):.016;previous=now;tick+=dt;stageTime+=dt;
    if(inEvolution&&!inDuel)dayCycle.frame(now);
    oceanClock=inRoom&&roomLive?lobby.worldTime():null;
    const oceanTime=oceanClock??tick;
    stepHide(oceanClock);
    if(mode==="play"){
      if(keys.has("KeyQ"))cameraMouse.yaw+=dt*1.60;
      if(keys.has("KeyE"))cameraMouse.yaw-=dt*1.60;
      playTime+=dt;
      puffAmount=localPuff();
      const living=hideActive?true:lifeStep(dt);skin.ageScuff(fish,dt);
      const size=inEvolution||hideActive||inRoom?1:barrel.update(dt,oceanTime,p,cameraMouse.yaw,living&&!airborne&&!liftHeld,lengths[options.fish]*.42*mutant,heading);
      if(inEvolution||hideActive||inRoom)barrel.root.visible=false;
      if(barrel.root.visible&&!noticedBarrel){noticedBarrel=true;ui.notify("На дне редкая бочка. Нырни за ней",2650);}
      if(size>1.001&&!noticedGrowth){noticedGrowth=true;ui.notify("Мутация началась. Рыба постепенно растёт",3150);}
      const targetSize=inEvolution?evolution.scale:hideActive?1:Math.max(size,selfPowers.size),targetSpeed=inDuel?duelState?.swim??1:inEvolution||hideActive?1:Math.max(speedForSize(size),selfPowers.speed);
      if(inEvolution&&living&&correction.lengthSq()>.00044)stepPublicCorrection(dt);
      mutant=lerp(mutant,targetSize,easing(5.2,dt));swimPower=lerp(swimPower,targetSpeed,easing(5.2,dt));
      if(Math.abs(mutant-targetSize)<.0001)mutant=targetSize;
      if(Math.abs(swimPower-targetSpeed)<.0001)swimPower=targetSpeed;
      fish.root.scale.setScalar(fish.baseScale*mutant);
      if(living&&inRoom&&tick-historyAt>.052){
        trail.push({p:p.clone(),t:tick});historyAt=tick;if(trail.length>9)trail.shift();
      }
      const substeps=living&&!liftHeld&&!hideLocked&&(!inDuel||duelState?.phase==="prep"||duelState?.phase==="fight")?Math.ceil(dt*58*(.65+.35*swimPower)):0;
      if(living)contacts.begin(p,preySet,inRoom&&roomLive&&timeline.display?.fresh&&peerHealth>0?other?.root:null,otherSpecies,nearShoal,shoalSlots,eaten);
      for(let i=1;i<=substeps;i++)positionActor(dt/substeps,tick-dt*(1-i/substeps));
      if(inEvolution&&living)evolution.strikeStep(dt);
    }
    if(inRoom&&roomLive){
      netTime+=dt;
      if(netTime>=.050){netTime=0;lobby.pose({p:p.toArray(),yaw:tick<hideAimUntil?hideAimYaw:tick<biteUntil?attackYaw:heading,pitch:tick<hideAimUntil?hideAimPitch:tick<biteUntil?attackAim:pitch,speed:mode==="play"?speed:0,species:options.fish,active:health>0&&(mode==="play"||mode==="pause"),growth:mutant,powers:selfPowers,health:wireHealth(health,localMaxHealth()),hurtSerial,hurtBy,wound,stir:tick<stirPulseUntil,bite:!hideActive&&tick<biteUntil,biteSeq:biteSerial,puff:options.fish===PORCUPINE&&!hideActive&&health>0?localPuff():0});}
    }
    updateRemote(dt,tick,now);stepRoomEvent(dt);sampleRoomPlayers();drawCamera(dt,stageTime);
    if(inRoom&&!roomLive&&quake.active)quake.clear();
    const shake=quake.update(dt,oceanTime,camera,mode==="play"||mode==="pause"?camera.position.distanceTo(p):3.55);
    if(shake)camera.position.add(shake);
    reef.setQuakeStrength?.(quake.active?(quake.intensityAt?.(quakeEpicenter.x,quakeEpicenter.z)??quake.strength):0,quakeEpicenter);
    reef.setSwimmer?.(mode==="play"&&health>0&&!airborne?p:null,velocity,heading,options.fish,pitch);
    reef.setRoomShoal?.(roomSignals);
    if(reef.setPlanktonSwimmers){
      const live=mode==="play"&&health>0&&!grounded&&!liftHeld&&p.y<level(p.x,p.z)+.05;
      reef.setPlanktonSwimmers(
        live?{position:p,yaw:heading,pitch,length:lengths[options.fish]*mutant,speed}:null,
        mode==="play"&&inRoom&&other?.root.visible&&peerHealth>0&&remoteWet&&!other.onDry?
          {position:other.root.position,yaw:other.root.rotation.y,pitch:-other.root.rotation.x,length:lengths[otherSpecies]*other.displayedGrowth,speed:remotePose?.speed??0}:null
      );
    }
    reef.update(dt,oceanTime,camera);
    if(mode==="play"&&!inEvolution&&!hideActive){
      const opts={position:p,velocity,heading:cameraMouse.yaw,species:options.fish,alive:health>0&&!airborne&&!liftHeld,
        camera,onBite:predatorBite,onWarn:()=>ui.notify("Белая акула рядом. Уходи в сторону или на мелководье.",2500)};
      if(inRoom){
        if(oceanClock!==null){
          const host=roomSignals?.[0]?.position??(lobby.role()==="host"?p:remotePose?.p?roomAnchor.fromArray(remotePose.p):null);
          if(host)apex.updateShared?.(dt,oceanClock,{...opts,anchor:host});
          const id=apex.inspect().sharedId,death=id?sharedApexDeaths.get(apexMark(id)):null;
          if(id&&death&&!death.applied){death.applied=true;apex.killShared?.(id,death.t);}
        }
      }else apex.update(dt,tick,opts);
    }
    if(inEvolution)evolution.frame(dt,tick);
    else{animateProps(oceanTime,dt);updatePrey(dt);}
    if(inDuel)duelArena.frame(dt,tick,p);
    if(mode==="play"&&health>0){
      contacts.pose(options.fish,heading,pitch,roll,mutant,puffAmount);
      contacts.finish(dt,timeline.display?.fresh?other?.root:null);

    }
    splashes.update(dt,oceanTime,camera);sand.update(dt,tick,camera);bites.update(dt,tick);electric.update(tick);
    drawPeerSignal();
    statusTime+=dt;if(statusTime>.145){statusTime=0;actorStatus();}
    renderer.render(scene,camera);drawFrames++;
    if(inDuel&&duelRendered<2)duelRendered++;
    if(options.showFps&&mode==="play"&&!document.hidden)recordDraw(now);
    if(shake)camera.position.sub(shake);
  }
  switchView("title");actorStatus();drawCamera(.001,0);reef.update(.001,0,camera);animateProps(0);renderer.render(scene,camera);
  splashes.warm?.(renderer,camera);
  console.log("QUIET_REEF_SHOALS_READY fish="+(FISH_SPECIES?.length??SPECIES_COUNT)+" streaming=open");
  if(/^(?:localhost|127\.0\.0\.1)$/.test(location.hostname)&&new URLSearchParams(location.search).get("qa")==="1"){
    globalThis.reefTest={
      state:()=>({mode,drawFrames,duel:duelState,evolution:evolution.inspect(),hide:hideRound?{...hideRound.state,...hideRound.cfg,blind:hideRound.blind,hp:{...hideRound.hp},localRate:hideRound.localRate}:hidePost?{phase:"end",...hidePost}:null,onStrand,strandFold,settlingDraft,testIslets:testIslets?{...testIslets}:null,grounded,sandLandings,beachDelta:reef.beachDelta?.(p.x,p.z)??0,restPitch,restRoll,quake:quake.inspect(),growth:mutant,swimPower,fishVision:reef.fishVision,powers:{...selfPowers},peerGrowth,peerPowers:{...peerPowers},barrel:barrel.inspect(),weather,peerName,nickname:options.nick,netRole:lobby.role(),species:options.fish,peer:roomLive,position:p.toArray(),velocity:velocity.toArray(),camera:camera.position.toArray(),remote:other?.root.visible?other.root.position.toArray():null,remoteSpecies:other?.root.visible?otherSpecies:null,keys:[...keys],touch:touchControls?.inspect(),speed,pitch,aim:cameraMouse.pitch,heading,lookYaw:cameraMouse.yaw,pointerLocked:document.pointerLockElement===canvas,airborne,water:level(p.x,p.z),breachCount,waterEntries,region:reef.region?.(p.x,p.z),floor:reef.height(p.x,p.z),triangles:renderer.info.render.triangles,seconds:playTime,health,energy:energy.amount,boosting:energy.boosting,recharging:energy.recharging,puff:puffAmount,remotePuff:timeline.display?.puff??0,puffWait:puffWait(),damageTaken,damageDealt,killed,deathCount,protected:tick<protectedUntil,peerHealth,wounds:skin.marks(fish),otherWounds:skin.marks(other),chewCount,stirCount,attackCount,sediment:sand.inspect(),impacts:bites.inspect()}),
      setPosition:(x,y,z)=>{if(!isFree(x,y,z))return false;p.set(x,y,z);velocity.set(0,0,0);resetMotion();airborne=grounded=onStrand=settlingDraft=false;strandFold=0;canBreach=true;waitBreach=wetEntry=0;snapCamera=true;return true;},
      look:(yaw,y)=>{cameraMouse.yaw=yaw;cameraMouse.pitch=y;},
      dropOnBeach:(x,y,z,yaw=0)=>{
        if(!isFree(x,y,z)||y<=level(x,z))return false;
        p.set(x,y,z);velocity.set(Math.sin(yaw)*1.2,-.5,Math.cos(yaw)*1.2);resetMotion();
        heading=cameraMouse.yaw=yaw;cameraMouse.pitch=0;airborne=airCrossed=true;grounded=onStrand=settlingDraft=false;strandFold=0;snapCamera=true;return true;
      },
      rockTop:(x,z)=>reef.hideRockTop(x,z),
      sandAt:(x,z)=>({level:reef.height(x,z),sand:reef.sandAt(x,z)}),
      usableSand:(x,z)=>{const y=reef.height(x,z)+.89;return isFree(x,y,z)&&sand.canStir(x,y,z,1.6)?[x,y,z]:null;},
      reefHit:(origin,direction,reach)=>bites.pickReef(origin,direction,reach),
      renderRemote:(packet)=>{remotePose=packet;if(timeline.push(packet,performance.now()))onPeerAction(packet);},
      timeline:()=>timeline,
      thunder:()=>thunder.played,
      splashes:()=>splashes.inspect?.(),
      passage:()=>({manual:nearArch(p),gliding}),
      admin:()=>({allowed:lobby.adminAllowed(),granted:lobby.granted(),worldTime:lobby.worldTime(),event:eventState?{kind:eventState.kind,target:eventState.target,local:eventState.local,struck:eventState.struck,phase:eventState.fx.inspect().phase}:null,held:liftHeld}),
      peerSignal:()=>({glow:peerGlow.visible,label:!peerBadge.hidden,opacity:peerGlow.material.opacity,text:lastPeerBadge}),
      feeding:()=>feeding.inspect(fish.root,tick),
      discharge:()=>({...electric.inspect(),cooldown:shockLeft(),charge:chargeAt(tick-shockAt),backstroke}),
      dayCycle:()=>dayCycle.inspect(),
      fauna:()=>preySet.map(s=>({species:s.type,visible:s.actor.root.visible,hp:s.health,pos:s.actor.root.position.toArray(),marks:skin.marks(s.actor)})),
      shy:()=>school.map(({index,individual,shy})=>({index,position:individual.root.position.toArray(),offset:[shy?.x??0,shy?.z??0]})),
      shoal:()=>Array.from({length:nearShoal?.count??0},(_,n)=>{nearShoal.getMatrixAt(n,shoalMatrix);return {id:shoalSlots[n],pos:shoalCentre.setFromMatrixPosition(shoalMatrix).toArray()};}),
      predator:()=>apex.inspect()
    };
  }
  requestAnimationFrame(render);
  if(typeof prewarmFish==="function"){
    let i=0;
    const prewarmOne=async()=>{if(mode==="play"||mode==="lobby"||i>=SPECIES_COUNT)return;
      const which=i++;
      if(which!==options.fish)try{await prewarmFish(T,which);}catch{}
      if(i<SPECIES_COUNT)setTimeout(prewarmOne,160);
    };
    setTimeout(prewarmOne,620);
  }
}
setup().catch(error=>fail("Риф не загрузился. Открой игру в Chrome или Edge с аппаратным ускорением.",error));
