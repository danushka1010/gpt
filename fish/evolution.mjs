import {DUEL_ENDPOINT,duelBody,duelDepart} from "./duel-transport.mjs?v=59";
import {PORCUPINE,puffEnvelope} from "./puff-state.mjs?v=44";
import {createPiranhaNight} from "./piranha.mjs?v=39";
import {wildHealth,wildStrike} from "./wildlife-kit.mjs?v=36";
import {avatarId,healthOf,strikeAck,hurtEvent,untilLocal,TRUNK_WIDTH,hitRadius,hitKey} from "./pvp.mjs?v=44";
import {EEL,PIRANHA,piranhaSnap,STRIKE_TIME,RELEASE_AT,SWALLOW_TIME,strokeReach,preyRadius,strikeGape,swallowGape,throatPose,easeFeed,
        wildContactReach,WILD_CONTACT_AGE,WILD_MEMORY_AGE,WILD_MEMORY_EDGE} from "./feed-animation.mjs?v=38";
import {makeGrowthFlow,FLOW_SECONDS,FORM_CHANGE} from "./growth-fx.mjs?v=44";
import {REEF_BUILD} from "./build.mjs?v=44";
import {makePoseClock,EvolutionTrack} from "./evolution-motion.mjs?v=54";

import {recentNpcHurt,makeNpcFxLedger} from "./npc-damage-fx.mjs?v=39";
import {WildSwimmer,keepWildSlot,WILD_GRACE} from "./wild-swim.mjs?v=42";

// One public ocean, independent of invite-code sessions. The service owns
// the roster, the catch ledger and the player's stage; none are saved here.
const ENDPOINT="https://stone-cradle-lobbies.zestytern16384.chatgpt.site/api/reef/evolve";
const STAGES=REEF_BUILD>=44?[7,0,PORCUPINE,3,1,2,PIRANHA,11,6,5,10,4,8,9]:REEF_BUILD>=37?[7,0,3,1,2,PIRANHA,11,6,5,10,4,8,9]:[7,0,3,1,2,11,6,5,10,4,8,9];
// The catalog and the live Evolution HUD use the same stage order.
export function fishUnlockLevel(id){
  const stage=STAGES.indexOf(id);
  return stage<0?null:stage+1;
}
const clamp=(n,a,b)=>Math.min(b,Math.max(a,n));
const unit=n=>Math.atan2(Math.sin(n),Math.cos(n));
const mix=(a,b,t)=>a+(b-a)*t;
const damp=(k,dt)=>1-Math.exp(-k*dt);
const validPoint=r=>r&&[r.x,r.y,r.z].every(Number.isFinite)&&
  Math.abs(r.x)<=1000000&&Math.abs(r.z)<=1000000&&Math.abs(r.y)<=320;
const validFish=r=>validPoint(r)&&Number.isInteger(r.species)&&r.species>=0&&
  r.species<STAGES.length&&Number.isFinite(r.scale)&&r.scale>0&&r.scale<=(r.species===PIRANHA?3.83:3);
const validKey=id=>typeof id==="string"&&id.length>0&&id.length<=96||Number.isSafeInteger(id);
const now=()=>performance.now();
const biteStroke=(length,species)=>{
  const base=strokeReach(length,species);
  return REEF_BUILD>=42?base+Math.min(.22,.18*base):base;
};
const formatRating=new Intl.NumberFormat("ru-RU");
const titles=Object.freeze({creator:"Создатель",admin:"Админ",developer:"Разработчик",player:"Игрок",fisher:"Рыбак"});
const ratingText=n=>(Number.isSafeInteger(n)&&n>=0?formatRating.format(n):"—")+" MMR";
// Account nicks can be 18 characters, unlike invite-room aliases. Neither an
// account nickname nor a server-issued title is interpreted as HTML.
const accountNick=s=>typeof s==="string"?[...s.replace(/[^\p{L}\p{N}\p{M} ._\-]/gu,"").trim()].slice(0,18).join(""):"";
const subtitle=s=>typeof s==="string"&&Object.hasOwn(titles,s)?s:"";

async function request(data,controller,ticket=null){
  const timer=setTimeout(()=>controller.abort(),data.a==="join"?12500:6500);
  try{
    const response=await fetch(ticket?DUEL_ENDPOINT:ENDPOINT,{
      method:"POST",credentials:"omit",cache:"no-store",redirect:"error",
      referrerPolicy:"no-referrer",headers:{"Content-Type":"text/plain;charset=UTF-8"},
      body:JSON.stringify(ticket?duelBody({...data,build:REEF_BUILD},ticket):{...data,build:REEF_BUILD}),signal:controller.signal
    });
    const result=await response.json();
    if(!response.ok||result?.error){
      if(data.a==="moderate"){
        const reason=result?.error;
        throw Error(["auth","invalid","forbidden","moderated","player_left","rate","session","version"].includes(reason)?reason:
          response.status===401?"session":response.status===403?"forbidden":response.status===429?"rate":"network");
      }
      if(response.status===401||response.status===403)throw Error("session");
      throw Error(["session","rejoin","replaced","version","full","moderated"].includes(result?.error)?result.error:"network");
    }
    if(data.a==="moderate"){
      if(result?.ok===true)return {ok:true};
      throw Error("network");
    }
    if(data.a==="roster"){
      if(!Array.isArray(result.players)||!Number.isSafeInteger(result.online)||
        (result.nextCursor!=null&&!/^[a-f0-9]{16}$/.test(result.nextCursor)))throw Error("snapshot");
      return result;
    }
    const m=result.me;
    if(!validFish(m)||!Number.isSafeInteger(m.level)||m.level<1||m.level>STAGES.length||
       ![m.xp,m.levelXp,m.rating,m.reach].every(Number.isFinite)||m.reach<=0||
       (m.nextXp!=null&&!Number.isFinite(m.nextXp))||
       (data.a==="join"&&!validKey(m.visit))||!Array.isArray(result.players)||!Array.isArray(result.prey))
      throw Error("snapshot");
    return result;
  }finally{clearTimeout(timer);}
}
function depart(session,visit,ticket=null){
  if(ticket)return duelDepart(session,ticket);
  if(!session||!validKey(visit))return;
  // A late leave from tab A must never disconnect the new visit in tab B.
  fetch(ENDPOINT,{method:"POST",credentials:"omit",redirect:"error",keepalive:true,
    referrerPolicy:"no-referrer",headers:{"Content-Type":"text/plain;charset=UTF-8"},
    body:JSON.stringify({a:"leave",build:REEF_BUILD,session,visit})}).catch(()=>{});
}

function makeDisplay(species){
  const hud=document.getElementById("hud");
  const style=document.createElement("style");
  style.textContent=`
    body[data-evolution] :is(.mission,#peer,#weatherBtn){display:none}
    #evoHud{position:absolute;z-index:1;top:var(--hud-v);left:max(env(safe-area-inset-left),var(--hud-h));width:min(258px,calc(100vw - 112px));
      color:#eafbf8;background:linear-gradient(123deg,#032533ee,#063949c9);padding:11px 13px 12px;border:1px solid #aff4ea55;
      box-shadow:0 4px 20px #0018211c;border-radius:15px;font-size:12px;text-shadow:none;line-height:1.25}
    #evoHud header,#evoHud .evo-row{display:flex;align-items:center;justify-content:space-between;gap:5px}
    #evoHud header{font-weight:600;color:#9de4da}
    #evoHud header>span{display:flex;align-items:center;gap:5px}
    #evoHud .icon{width:19px;height:15px}
    #evoHud .evo-name{display:flex;align-items:center;gap:8px;margin:7px 0 8px}
    #evoSpecies{font-size:16px;font-weight:650;letter-spacing:-.01em}
    #evoLevel{border-radius:6px;text-align:center;color:#092935;background:#ffdfa0;min-width:24px;padding:3px 5px;font-weight:750;font-size:13px}
    #evoXP{font-weight:600;color:#fdf4de}
    #evoBar{height:5px;border-radius:9px;background:#effffe2b;overflow:hidden;margin:6px 0 7px}
    #evoFill{height:100%;background:linear-gradient(90deg,#79e4c1,#ffe1a4);transform-origin:left center;transition:transform .35s ease;border-radius:9px}
    #evoNext{font-size:11.5px;color:#c1e7e8}
    #evoOnline{white-space:nowrap}
    #evoOnline::before{content:"";display:inline-block;background:#84f8ce;border-radius:50%;width:6px;height:6px;margin-right:4px;vertical-align:middle}
    #evoOnline[data-retry]{color:#ffd09a}#evoOnline[data-retry]::before{background:#ffc779}
    #evoConnecting{position:fixed;inset:0;margin:auto;color:#efffff;background:#052b38;border:1px solid #96eee655;
      padding:22px 26px;border-radius:20px;font-size:16px}
    #evoConnecting::backdrop{background:#011621aa;backdrop-filter:blur(5px)}
    #evoConnecting >div{display:flex;align-items:center;gap:10px}
    #evoConnecting progress{width:100%;height:5px;accent-color:#9cf6df;display:block;margin-top:16px}
    #evoGuide,.evo-nick{position:absolute;top:0;left:0;display:flex;align-items:center;justify-content:center;
      font-size:11.5px;font-weight:600;border-radius:24px;white-space:nowrap;line-height:1.2;will-change:transform;pointer-events:none}
    .evo-nick{color:#f2ffff;background:linear-gradient(168deg,#073742ee,#031e30e8);border:1px solid #b0e6e26b;
      flex-direction:column;gap:1px;padding:4px 8px 5px;border-radius:9px;min-width:65px;max-width:160px;
      box-shadow:0 2px 8px #00202c55;text-shadow:none}
    .evo-nick-name,#evoSelfNick{display:block;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    .evo-nick-rating,#evoRating{color:#a9eee2;font-size:10px;font-weight:650;line-height:1.2;font-variant-numeric:tabular-nums}
    .evo-nick-title,#evoSelfTitle{color:#aad7d3;font-size:9px;font-weight:650;line-height:1.25}
    :is(.evo-nick,#evoIdentity)[data-title=creator]{--title-ink:#ffdfab}
    :is(.evo-nick,#evoIdentity)[data-title=admin]{--title-ink:#dfcafb}
    :is(.evo-nick,#evoIdentity)[data-title=developer]{--title-ink:#a9dfff}
    :is(.evo-nick,#evoIdentity)[data-title=fisher]{--title-ink:#a2eace}
    .evo-nick[data-title]{border-color:var(--title-ink,#b0e6e26b)}
    :is(.evo-nick-title,#evoSelfTitle){color:var(--title-ink,#aad7d3)}
    #evoHud .evo-row{align-items:flex-start}
    #evoIdentity{min-width:0;display:grid;grid-template-columns:minmax(0,1fr);justify-items:end;text-align:right;row-gap:1px}
    #evoSelfNick{font-size:11px;font-weight:650;color:#ecfcf7}
    #evoXP{flex:none;white-space:nowrap}
    #evoGuide{padding:4px 8px;gap:5px;color:#fff0cc;background:#081f31b8;border:1px solid #ffedb863}
    .evo-hit-points{padding-left:5px;margin-left:2px;border-left:1px solid #fff2b947;color:#d3ecde;font-size:10px;font-variant-numeric:tabular-nums}
    #evoGuide .icon{color:#ffdf9f;width:14px;height:14px;stroke-width:2.4}
    #evoGuide[data-ready]{background:#073b37e8;color:#f1fff3;border-color:#96f7c8}
    #evoGuide[data-ready] .icon{color:#92fdc3}
    #evoGuide[data-pvp][data-ready]{color:#fff1d6;background:#422d25de;border-color:#f6ba86}
    #evoGuide[data-pvp][data-ready] .icon{color:#ffd19f}
    body[data-evolution] #biteBtn[data-ready]{background:#145a4eab;border-color:#9cfec8;color:#c5ffdb}
    body[data-evolution] #reefActionHint{max-width:38vw;white-space:normal;text-align:center}
    @media(max-width:590px),(max-height:520px){
      #evoHud{left:max(10px,env(safe-area-inset-left));top:max(10px,env(safe-area-inset-top));padding:7px 9px 8px;font-size:11px;width:min(224px,calc(100vw - 68px))}
      #evoHud header{gap:3px}
      #evoHud #evoClock .cycleName{display:none}
      #evoOnline{font-size:10px}
      #evoOnline::before{margin-right:3px}
      #evoHud .evo-name{margin:5px 0;gap:5px}#evoLevel{font-size:12px;padding:2px 4px;min-width:19px}
      #evoSpecies{font-size:13px}#evoNext{font-size:10.5px}#evoBar{margin:4px 0 5px;height:4px}
      #evoGuide,.evo-nick{font-size:10.5px}
    }
    @media(max-width:600px) and (pointer:fine){body[data-evolution] #reefActionHint{bottom:calc(var(--hud-v) + 58px);max-width:80vw}}
    @media(max-height:410px){#evoNext{display:none}#evoBar{margin-bottom:0}}
    @media(prefers-reduced-motion:reduce){#evoFill{transition:none}}
  `;
  document.head.append(style);
  const panel=document.createElement("section");
  panel.id="evoHud";panel.hidden=true;panel.setAttribute("aria-label","Эволюция");
  // Markup is constant. User names and server fields are text, never HTML.
  panel.innerHTML=`<header><span><svg class="icon" aria-hidden="true"><use href="#school"/></svg>Эволюция</span><b id="evoOnline"></b></header>
    <div class="evo-name"><b id="evoLevel"></b><span id="evoSpecies"></span></div>
    <div class="evo-row"><span id="evoXP"></span>
      <span id="evoIdentity"><b id="evoRating"></b><span id="evoSelfNick" hidden></span><small id="evoSelfTitle" hidden></small></span>
    </div>
    <div id="evoBar" role="progressbar" aria-label="Опыт до следующего вида"><div id="evoFill"></div></div>
    <div id="evoNext"></div>
    <div id="evoReward" hidden role="status" aria-live="polite" aria-atomic="true">
      <div class="xp-card" aria-hidden="true">
        <span class="xp-medal">
          <svg class="icon" viewBox="0 0 24 24" fill="none"><path d="M11 3.2 12.9 9l5.8 2-5.8 1.9L11 19l-2-6.1L3.2 11 9 9l2-5.8Z"/><path d="M19.4 3.3V7m-1.9-1.9h3.8M17.9 16l1 2.2 2.3 1-2.3 1-1 2.2-1-2.2-2.2-1 2.2-1z"/></svg>
        </span>
        <div><div class="xp-earned"><strong id="evoRewardAmount"></strong><span>XP</span></div><span class="xp-caption">Добыча съедена</span></div>
      </div>
      <span id="evoRewardAnnounce"></span>
    </div>`;
  const guide=document.createElement("div");
  guide.id="evoGuide";guide.hidden=true;guide.setAttribute("aria-hidden","true");
  guide.innerHTML='<svg class="icon evo-direction" viewBox="0 0 16 16"><path d="m6.2 4 4 4-4 4"/></svg><span class="evo-value"></span><span class="evo-xp-unit" hidden>XP</span><small class="evo-hit-points" hidden></small>';
  const [guideDirection,guideValue,guideUnit,guideHealth]=guide.children;
  const pending=document.createElement("dialog");
  pending.id="evoConnecting";
  pending.innerHTML='<div role="status"><svg class="icon" aria-hidden="true"><use href="#fish"/></svg>Входим в общий океан…</div><progress aria-label="Подключение"></progress>';
  hud.append(guide,panel);document.body.append(pending);
  const $=id=>document.getElementById(id);
  const button=$("biteBtn"),bar=$("evoBar");
  const put=(id,value)=>{if($(id).textContent!==String(value))$(id).textContent=value;};
  let previous=-1,previousLevel=-1,selfName=undefined,selfTitle=undefined;
  function setTitle(node,caption,key){
    caption.hidden=!key;
    if(key){node.dataset.title=key;caption.textContent=titles[key];}
    else {delete node.dataset.title;caption.textContent="";}
  }
  function progress(me,online,lost){
    put("evoOnline",lost?"Нет связи":"В сети: "+online);
    $("evoOnline").toggleAttribute("data-retry",lost);
    put("evoRating",ratingText(me.rating));
    if(me.nick!==selfName){
      selfName=me.nick;
      const nick=accountNick(selfName);
      put("evoSelfNick",nick);$("evoSelfNick").hidden=!nick;
    }
    if(me.title!==selfTitle){
      selfTitle=me.title;setTitle($("evoIdentity"),$("evoSelfTitle"),subtitle(selfTitle));
    }
    if(me.xp===previous&&me.level===previousLevel)return;
    previous=me.xp;previousLevel=me.level;
    put("evoSpecies",species[me.species].name);
    put("evoLevel",me.level);
    $("evoLevel").setAttribute("aria-label","Уровень "+me.level);
    put("evoXP",me.xp+(me.nextXp!=null?" / "+me.nextXp:"")+" XP");
    const next=species[me.nextSpecies??STAGES[me.level]];
    put("evoNext",next&&me.nextXp!=null?"Дальше: "+next.name:"Последний вид · копи рейтинг");
    const amount=me.nextXp==null?1:clamp((me.xp-me.levelXp)/Math.max(1,me.nextXp-me.levelXp),0,1);
    bar.setAttribute("aria-valuenow",Math.round(100*amount));
    bar.setAttribute("aria-valuetext",$("evoXP").textContent);
    $("evoFill").style.transform="scaleX("+amount+")";
  }
  function active(enabled){
    document.body.toggleAttribute("data-evolution",enabled);
    panel.hidden=!enabled;
    if(!enabled){
      previous=previousLevel=-1;guide.hidden=true;
      selfName=selfTitle=undefined;
      put("evoSelfNick","");$("evoSelfNick").hidden=true;
      setTitle($("evoIdentity"),$("evoSelfTitle"),"");
      button.removeAttribute("data-ready");
    }
  }
  function mark(target,ready,x,y,angle,showXP=ready){
    button.toggleAttribute("data-ready",!!ready);
    guide.hidden=!target;
    if(!target)return;
    guide.toggleAttribute("data-ready",ready);
    guide.toggleAttribute("data-pvp",!target.npc);
    guideDirection.style.transform="rotate("+angle.toFixed(3)+"rad)";
    guideUnit.hidden=!showXP||!target.npc;
    const showsHp=showXP&&target.npc&&target.hp!=null&&target.maxHp>0;
    guideHealth.hidden=!showsHp;
    if(showsHp){
      const hpText=target.hp+"/"+target.maxHp+" HP";
      if(guideHealth.textContent!==hpText)guideHealth.textContent=hpText;
    }
    const text=showXP?(target.npc?"+"+target.value:"Укусить · "+target.hp+" HP"):
      (target.distance<10?target.distance.toFixed(1).replace(".",","):Math.round(target.distance))+" м";
    if(guideValue.textContent!==text)guideValue.textContent=text;
    guide.style.transform="translate3d("+x.toFixed(1)+"px,"+y.toFixed(1)+"px,0) translate(-50%,-50%)";
  }
  function tag(){
    const tag=document.createElement("div");
    tag.className="evo-nick";tag.hidden=true;
    tag.innerHTML='<span class="evo-nick-rating"></span><strong class="evo-nick-name"></strong><small class="evo-nick-title" hidden></small>';
    hud.prepend(tag);
    return tag;
  }
  function updateTag(entry,row){
    if(entry.rawNick===row.nick&&entry.rawRating===row.rating&&entry.rawTitle===row.title&&entry.nick)return;
    entry.rawNick=row.nick;entry.rawRating=row.rating;entry.rawTitle=row.title;
    const [rating,nick,title]=entry.label.children;
    const nextName=accountNick(row.nick)||"Игрок";
    const nextRating=Number.isSafeInteger(row.rating)&&row.rating>=0?row.rating:null;
    if(entry.nick!==nextName){entry.nick=nextName;nick.textContent=nextName;entry.tagDirty=true;}
    if(entry.rating!==nextRating){entry.rating=nextRating;rating.textContent=ratingText(nextRating);entry.tagDirty=true;}
    const key=subtitle(row.title);
    if(entry.title!==key){entry.title=key;setTitle(entry.label,title,key);entry.tagDirty=true;}
  }
  return {active,progress,mark,tag,updateTag,pending,panel};
}

// Render snapshots with a bounded prediction window. Bodies continue to
// undulate between packets; no local death/level is ever decided by a mesh.
export function makeEvolution({T,scene,camera,renderer,species,makeFish,makeSchoolFish,prewarmFish,ui,
                               readPose,readActor,prepareAvatar,readMouth,openWater,onState,onStage,
                               onCatch,onDisconnect,onStrikeStep,clearPulse,onRemotePulse=()=>{},onClock,onDuelSnapshot,
                               onVitals=()=>{},onPlayerHit=()=>{},onNpcHit=()=>{},readPeerMouth,groundHeight}){
  const display=makeDisplay(species),v=()=>new T.Vector3();
  const players=new Map(),prey=new Map(),caught=[],fallen=[],alive=new Map(),wildQueue=new Map();
  const wildWarm=new Uint8Array(STAGES.length);
  let wildBakers=0;
  const projectedTags=[],tagBoxes=[],tagLanes=[0,-.4,.4,-.82,.82];
  let tagViewportW=0,tagViewportH=0,tagHud=null;
  if(typeof ResizeObserver==="function")new ResizeObserver(()=>{tagHud=null;}).observe(display.panel);
  // Reuse the complete swimmer, with its cached uniforms and WebGL material.
  // The captured body remains checked out until its tail clears the lips.
  const schools=STAGES.map(()=>[]);
  const oldPos=v(),from=v(),aim=v(),delta=v(),projected=v(),mouth=v();
  const poseClock=makePoseClock(),remoteGoal={},wildGoal={},wildPosture={},wildDead=new Set();
  let previousMotionFrame=null;
  const lipTarget=v(),preyAxis=v(),hunterAxis=v(),bone=v(),curl=new T.Quaternion(),angles=new T.Euler(0,0,0,"YXZ");
  const lipPoint=v(),combatDirection=v(),hunterLip=v(),biteFacing=v(),biteLine=v();
  const sweepMouth=v(),sweepPrey=v(),sweepGap=v(),sweepTravel=v();
  const collections=[prey,players];
  const world=new T.Group();
  world.name="Эволюция · общий океан";scene.add(world);
  const flow=makeGrowthFlow(T,world,scene,renderer,camera);
  const nightPacks=createPiranhaNight(T,world,{maxSchools:5,maxHigh:12,minYAt:groundHeight,openWater});
  let visiting=null,pending=null,focused=null,phase=0;
  const npcImpacts=[],npcHitSeen=makeNpcFxLedger();
  function queueNpcHit(h,row,victim,own=false){
    if(recentNpcHurt(h,visiting.serverNow))npcImpacts.push({h,row,victim,own});
  }
  function playNpcHits(stamp){
    for(const {h,row,victim,own} of npcImpacts){
      if(!npcHitSeen.accept(hitKey(h)))continue;
      const source=prey.get(h.source),root=own?readActor?.()?.root:victim?.actor?.root;
      const position=root?.visible?root.position:row;
      if(h.kind==="piranhas")nightPacks.confirmStrike(h.source,position);
      else if(source){
        if(h.kind==="shock"&&source.species===EEL)source.pulseAt=stamp;
        else if(h.kind==="wild_bite")source.biteAge=0;
      }
      onNpcHit(h,source,position,own);
    }
    npcImpacts.length=0;
  }

  function retire(entry,retain=true){
    if(entry.warm)cancelWarm(entry);
    flow.end(entry.change);entry.change=null;
    if(entry.actor){
      entry.actor.showUntilMouth?.();
      entry.actor.root.removeFromParent();
      if(retain&&entry.npc&&schools[entry.species].length<(species[entry.species].length>=2?2:4)){
        schools[entry.species].push(entry);
        return;
      }
      entry.actor.dispose?.();
      entry.actor=null;
    }
    entry.label?.remove();
  }
  function removeAll(holdPeers=false){
    for(const group of holdPeers?[prey]:[players,prey]){
      group.forEach(e=>retire(e,false));group.clear();
    }
    for(const entry of caught){
      if(holdPeers&&!entry.npc&&players.get(entry.id)===entry){
        entry.actor.showUntilMouth?.();
        entry.inMeal=false;entry.hunter=null;entry.result=null;
        entry.hiddenByMeal=entry.hp===0;
      }else retire(entry,false);
    }
    for(const entry of fallen)retire(entry,false);
    fallen.length=0;wildQueue.clear();wildDead.clear();wildPendingSight.clear();
    for(const pool of schools){for(const e of pool)retire(e,false);pool.length=0;}
    caught.length=0;focused=null;alive.clear();flow.reset();previousMotionFrame=null;
  }

  // Work a level ahead. Build the next skin in small slices; prepare the
  // landed pose, jaw shader and program before the reveal, NOT in the bite
  // callback. Cancellation hands a compiling material back only when safe.
  function cancelWarm(owner){
    const task=owner.warm;
    owner.warm=null;
    if(!task)return;
    clearTimeout(task.timer);
    if(task.idle!==undefined)globalThis.cancelIdleCallback?.(task.idle);
    task.actor?.dispose?.();
  }
  function warmNext(owner,id=STAGES[owner.me.level]){
    const local=owner===visiting;
    const urgent=!local||owner.me.nextXp-owner.me.xp<=13;
    if(id===undefined||owner.warm?.id===id||!prewarmFish||!onStage)return;
    cancelWarm(owner);
    const task=owner.warm={id};
    const current=()=>owner.warm===task&&(local?visiting===owner:players.get(owner.id)===owner);
    async function bake(){
      if(!current())return;
      let actor;
      try{
        actor=makeFish(T,id);
        if(local)prepareAvatar?.(actor);
        if(renderer?.compileAsync)await renderer.compileAsync(actor.root,camera,scene);
        if(current()){task.actor=actor;actor=null;}
      }catch{
        // A driver may not support shader precompilation. The visible
        // avatar path can still construct it normally when the time comes.
      }finally{
        actor?.dispose?.();
      }
    }
    task.timer=setTimeout(async()=>{
      if(!current())return;
      try{await prewarmFish(T,id);}catch{return;}
      if(!current())return;
      if(globalThis.requestIdleCallback)task.idle=requestIdleCallback(bake,{timeout:urgent?160:950});
      else task.timer=setTimeout(bake,urgent?12:54);
    },urgent?15:220);
  }
  function takeWarm(owner,id){
    const actor=owner.warm?.id===id?owner.warm.actor:null;
    if(actor)owner.warm.actor=null;
    cancelWarm(owner);
    return actor??null;
  }

  function changeForm(from,to,oldScale,nextScale,local){
    const event={from,to,oldScale,oldLength:species[from].length*oldScale,
      newLength:species[to].length*nextScale,age:0,swapped:false};
    flow.begin(event,local);
    return event;
  }
  function advanceLocal(run,dt){
    const c=run.change;
    if(!c)return;
    if(c.delay>0){c.delay-=dt;return;}
    c.age+=dt;
    if(!c.swapped&&c.age>=FORM_CHANGE){
      c.swapped=true;
      const me=run.me;
      // The new body starts at exactly the old length, not its destination
      // size. main's continuous growth and camera easing take over from here.
      onStage({...me,scale:c.oldLength/species[c.to].length},takeWarm(run,c.to));
      warmNext(run);
    }
    if(c.age>=FLOW_SECONDS){flow.end(c);run.change=null;}
    else flow.draw(c,readActor?.()?.root);
  }
  function advanceRemote(e,dt){
    const c=e.change;
    if(!c)return;
    c.age+=dt;
    if(!c.swapped&&c.age>=FORM_CHANGE){
      c.swapped=true;
      const old=e.actor,r=old.root;
      e.actor=takeWarm(e,c.to)??makeFish(T,c.to);e.species=c.to;
      const next=e.actor.root;
      e.base=next.scale.x;
      next.position.copy(r.position);next.rotation.copy(r.rotation);
      next.scale.setScalar(e.base*c.oldLength/species[c.to].length);
      world.add(next);r.removeFromParent();old.dispose?.();
    }
    if(c.age>=FLOW_SECONDS){flow.end(c);e.change=null;}
  }
  function spawnEntry(r,npc,stamp,yaw,pitch,epoch=null){
    let e=npc?schools[r.species].pop():null;
    if(!e){
      const actor=(npc?makeSchoolFish:makeFish)(T,r.species);
      e={actor,species:r.species,base:actor.root.scale.x,npc,at:v(),velocity:v(),state:{},
        label:npc?null:display.tag(),phase:(phase++*.618%1)*5.5};
      e.origin=v();e.tilt=new T.Quaternion();
      e.checkEye=v();e.checkEnd=v();
    }
    const root=e.actor.root;
    e.id=r.id;e.at.set(r.x,r.y,r.z);e.velocity.setScalar(0);
    e.stamp=stamp;e.scale=r.scale;e.speed=e.turn=0;e.yaw=yaw;e.pitch=pitch;
    e.puffAt=0;
    e.interval=.25;e.startle=0;e.checkAt=-Infinity;e.biteAge=2;e.gain=0;
    e.hurtKey=null;e.hp=e.maxHp=null;e.wildClock=0;e.orbitAt=e.serverAt=0;
    if(npc){
      if(e.wildReveal)e.wildReveal.value=1;
      e.wildRevealAt=null;e.wildInWater=true;
      if(e.wild)e.wild.reset(r,stamp,epoch,poseClock);
      else e.wild=new WildSwimmer(r,stamp,epoch,poseClock);
      e.wildSeen=stamp;e.wildGhost=false;
    }else{
      e.motion=new EvolutionTrack(r,stamp,yaw,pitch,poseClock);
      e.missingAt=null;e.graceStamp=r.graceUntil??0;
    }
    root.position.copy(e.at);root.rotation.set(-pitch,yaw,0,"YXZ");
    root.scale.setScalar(e.base*r.scale);world.add(root);
    return e;
  }
  function syncWild(entry,row,stamp,epoch=null){
    entry.serverAt=Number.isSafeInteger(epoch)?epoch:visiting.serverNow;
    if(!entry.orbitAt)entry.orbitAt=entry.serverAt;
    const hp=wildHealth(row);
    entry.hp=hp;entry.maxHp=hp==null?null:row.maxHp;
    entry.value=Number.isSafeInteger(row.value)&&row.value>0?row.value:6;
    const h=hurtEvent(row.hurt);
    if(h&&h.at!==entry.hurtKey&&visiting.serverNow-h.at<1550){
      entry.hurtKey=h.at;entry.startle=.32;entry.wild.hurt(stamp);
    }
  }
  const wildMountSpot=v(),wildMountProjection=v(),wildPendingSight=new Map();
  const WILD_REVEAL_LIMIT=2300,WILD_REVEAL_TIME=470;
  function canMountWild(r){
    // The authoritative slot and pose are unchanged: this only chooses
    // when the local renderer first reveals a newly mounted body.
    // Nursery fish already visible on entry are never delayed.
    if(REEF_BUILD<42||r.shelter!==true)return true;
    const p=wildMountSpot.set(r.x,r.y,r.z),eye=camera.position;
    const d=p.distanceTo(eye),big=species[r.species].length*r.scale>2.4;
    if(d>(big?58:42))return true;
    const q=wildMountProjection.copy(p).project(camera);
    if(q.z< -1||q.z>1||Math.abs(q.x)>1.09||Math.abs(q.y)>1.09)return true;
    // A mid-sized rock may hide a novice-sized swimmer. Sample a few
    // fixed probes conservatively; if the water between camera and fish
    // could be clear, keep the body out of its visible first frame.
    let blocks=0;
    for(const t of [.15,.32,.50,.68,.86])
      if(!openWater(mix(eye.x,p.x,t),mix(eye.y,p.y,t),mix(eye.z,p.z,t),.012,.029))blocks++;
    return blocks>=(big?2:1);
  }
  function beginWildReveal(entry,stamp){
    if(!entry.wildReveal){
      const uniforms=entry.wildReveal={value:0},wired=new Set();
      entry.actor.root.traverse(child=>{
        if(!child.isMesh)return;
        for(const mat of Array.isArray(child.material)?child.material:[child.material]){
          if(!mat||wired.has(mat)||typeof mat.onBeforeCompile!=="function")continue;
          wired.add(mat);
          const compile=mat.onBeforeCompile,key=mat.customProgramCacheKey();
          mat.customProgramCacheKey=()=>key+"-covered-reveal42";
          mat.onBeforeCompile=function(shader,renderer){
            compile.call(this,shader,renderer);
            shader.uniforms.uWildReveal42=uniforms;
            shader.fragmentShader="uniform float uWildReveal42;\n"+shader.fragmentShader.replace("#include <opaque_fragment>", `
              if(uWildReveal42<1.){
                float coverNoise=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
                if(coverNoise>=uWildReveal42)discard;
              }
              #include <opaque_fragment>
            `);
          };
          mat.needsUpdate=true;
        }
      });
    }
    entry.wildReveal.value=0;entry.wildRevealAt=stamp;entry.clear=false;
  }
  function drainWild(){
    // Network ACKs never synthesize skins or compile a pile of new rigs.
    // Warm the next maps in small idle slices, then mount at most two nearby
    // new fish per frame, preferentially in the server's nearest-first order.
    if(!wildQueue.size)return;
    const start=now();let mounted=0,checked=0;
    for(const [id,item] of wildQueue){
      const {row:r,stamp,epoch}=item,k=r.species;
      let mist=false;
      if(r.shelter===true&&REEF_BUILD>=42){
        if(item.deferUntil>start)continue;
        if(checked++>=5)break;
        const pending=wildPendingSight.get(id)??{first:start,last:start};
        pending.last=start;wildPendingSight.set(id,pending);
        // Keep the first timestamp across network snapshots. A player
        // who never turns the camera still sees a gentle appearance, not
        // a permanently missing fish or one popping into a clear view.
        if(!canMountWild(r)){
          if(start-pending.first<WILD_REVEAL_LIMIT){item.deferUntil=start+105;continue;}
          mist=true;
        }
      }
      if(!schools[k].length&&wildWarm[k]!==2&&prewarmFish){
        if(!wildWarm[k]&&wildBakers<2){
          wildWarm[k]=1;wildBakers++;
          Promise.resolve().then(()=>prewarmFish(T,k,true)).catch(()=>{}).finally(()=>{
            wildWarm[k]=2;wildBakers--;
          });
        }
        continue;
      }
      wildQueue.delete(id);
      if(!openWater(r.x,r.y,r.z)||wildHealth(r)===0)continue;
      wildPendingSight.delete(id);
      const yaw=Number.isFinite(r.yaw)?unit(r.yaw):0,tilt=Number.isFinite(r.pitch)?clamp(r.pitch,-1.57,1.57):0;
      const entry=spawnEntry(r,true,stamp,yaw,tilt,epoch);
      entry.clear=true;entry.wildInWater=true;entry.actor.root.visible=true;
      if(mist)beginWildReveal(entry,start);
      syncWild(entry,r,stamp,epoch);prey.set(id,entry);
      if(++mounted>=2||now()-start>=4.5)break;
    }
  }
  function syncActors(group,rows,stamp,me,epoch=null){
    const npc=group===prey;
    alive.clear();
    if(npc){
      wildQueue.clear();
      for(const [id,pending] of wildPendingSight)if(stamp-pending.last>5700)wildPendingSight.delete(id);
    }
    let retained=0;
    for(let i=0,n=Math.min(rows.length,npc?32:48);i<n;i++){
      const r=rows[i];
      if(!validFish(r)||!validKey(r.id)||alive.has(r.id)||(!npc&&r.id===me.id))continue;
      if(npc&&wildHealth(r)===0){wildDead.add(r.id);continue;}
      // The service sees beyond the ocean's fog. Don't allocate a distant rig.
      const dx=r.x-me.x,dy=r.y-me.y,dz=r.z-me.z,range=group.has(r.id)?98:86;
      if(dx*dx+dy*dy+dz*dz>range*range)continue;
      alive.set(r.id,r);
    }
    // Continue drawing a bounded coast during a brief roster gap without
    // admitting unconfirmed targets to combat. Real kills still retire immediately.
    for(const [id,e] of group)if(!alive.has(id)){
      if(!npc&&!e.inMeal&&e.hp!==0){
        e.missingAt??=stamp;
        e.clear=false;
        if(stamp-e.missingAt<2350)continue;
      }
      if(npc&&!e.inMeal&&!wildDead.has(id)&&retained<16&&keepWildSlot(e,stamp,me)){
        e.clear=false;e.wildGhost=true;retained++;continue;
      }
      if(e.inMeal){e.left=true;e.label?.remove();}
      else retire(e);
      group.delete(id);
    }
    for(const [id,r] of alive){
      let entry=group.get(id);
      if(npc&&entry&&entry.species!==r.species){retire(entry);entry=null;}
      const yaw=Number.isFinite(r.yaw)?unit(r.yaw):0,pitch=Number.isFinite(r.pitch)?clamp(r.pitch,-1.57,1.57):0;
      if(!entry){
        if(npc){
          wildQueue.set(id,{row:r,stamp,epoch});
          continue;
        }
        entry=spawnEntry(r,npc,stamp,yaw,pitch);
        group.set(id,entry);
      }else{
        // Snapshot repetition never restarts a reveal. Joining an existing
        // swimmer also never fabricates a level-up.
        if(!npc&&r.species!==(entry.change?.to??entry.species)){
          flow.end(entry.change);
          entry.change=r.species===entry.species?null:changeForm(entry.species,r.species,
            entry.actor.root.scale.x/entry.base,r.scale,false);
          if(entry.change)warmNext(entry,r.species);
          else cancelWarm(entry);
        }
        if(!npc){
          entry.motion.push(r,stamp,yaw,pitch,poseClock);
        }else{
          entry.wild.push(r,stamp,epoch,poseClock);
          entry.wildSeen=stamp;entry.wildGhost=false;
        }
        entry.yaw=yaw;entry.pitch=pitch;entry.scale=r.scale;
      }
      if(!npc)display.updateTag(entry,r);
      if(!npc)entry.missingAt=null;
      if(!npc)entry.role=r.role==="admin"?"admin":"player";
      if(!npc)syncFighter(entry,r,stamp);
      else syncWild(entry,r,stamp,epoch);
      if(!npc&&Number.isSafeInteger(r.bite)&&r.bite!==entry.bite){
        entry.bite=r.bite;entry.biteAge=0;
      }
      if(!npc)entry.puffAt=r.species===PORCUPINE&&Number.isSafeInteger(r.puffAt)?r.puffAt:0;
      if(!npc&&r.species===11&&Number.isSafeInteger(r.pulse)&&r.pulse!==entry.pulse){
        entry.pulse=r.pulse;entry.pulseAt=stamp;
        onRemotePulse({x:r.x,y:r.y,z:r.z},r.scale,yaw,pitch,entry.species===11?entry.actor.root:null);
      }
      if(npc){
        entry.wildInWater=openWater(r.x,r.y,r.z);
        entry.clear=entry.wildInWater&&(entry.wildReveal?.value??1)>=.83;
      }else entry.clear=true;
      if(npc){
        // Keep the model on its last navigable side of a rock instead of
        // vanishing and reappearing each time the orbit skirts that rock.
        if(!entry.hiddenByMeal&&!entry.inMeal)entry.actor.root.visible=true;
      }else entry.actor.root.visible=entry.clear&&(!entry.hiddenByMeal||entry.inMeal);
    }
  }
  function animateActor(entry,dt,t,stamp,motionDt){
    if(entry.inMeal)return;
    if(!entry.npc&&entry.hp===0){
      const r=entry.actor.root;
      if(entry.hiddenByMeal||!entry.deathAt){r.visible=false;return;}
      const age=Math.min(3.4,Math.max(0,(stamp-entry.deathAt)*.001));
      if(age>=3.24){r.visible=false;return;}
      r.position.copy(entry.origin);r.position.y-=Math.min(.51,age*.19);
      r.quaternion.copy(entry.tilt);
      r.rotateZ(2.31*(1-Math.exp(-age*3.4)));
      return;
    }
    const lock=entry.npc&&entry.hp==null&&visiting.attack?.held&&(REEF_BUILD<42||visiting.attack.anchored)&&visiting.attack.target===entry?visiting.attack:null;
    if(lock){
      poseMeal(entry,Math.min(.20,lock.heldAge),t,dt,false);
      return;
    }
    if(entry.change)advanceRemote(entry,dt);
    const {actor,npc,state}=entry,r=actor.root;
    let yaw=entry.yaw,pitch=entry.pitch,effort=0,urgency=0;
    oldPos.copy(r.position);
    if(npc){
      if(entry.wildRevealAt!=null){
        const u=clamp((stamp-entry.wildRevealAt)/WILD_REVEAL_TIME,0,1);
        entry.wildReveal.value=u*u*(3-2*u);
        entry.clear=entry.wildInWater&&!entry.wildGhost&&entry.wildReveal.value>=.83;
        if(u===1)entry.wildRevealAt=null;
      }
      const goal=entry.wild.sample(stamp,poseClock,wildGoal);
      entry.wild.follow(r.position,goal,motionDt,species[entry.species].length*entry.scale,openWater);
      const posture=entry.wild.posture(motionDt,stamp,goal,entry.speed,wildPosture);
      effort=posture.energy;urgency=posture.urgency;
      yaw=posture.yaw;pitch=posture.pitch;
      if(entry.wild.blocked){
        const x=r.position.x-oldPos.x,z=r.position.z-oldPos.z,dy=r.position.y-oldPos.y;
        if(x*x+z*z>.000001){
          yaw=Math.atan2(x,z);pitch=clamp(Math.atan2(dy,Math.hypot(x,z)),-.44,.44);
        }else{yaw=r.rotation.y;pitch=0;}
      }
      entry.orbitAt=entry.wild.renderEpoch??entry.serverAt;
    }else{
      const goal=entry.motion.sample(stamp,poseClock,remoteGoal);
      entry.motion.follow(r.position,goal,motionDt);
      yaw=goal.yaw;pitch=goal.pitch;
    }
    const frameDt=motionDt;
    const turnStep=unit(yaw-r.rotation.y)*damp(npc?10+3*urgency:12,frameDt);
    const turnLimit=npc?3.9+2.2*urgency:5.2;
    const turn=clamp(turnStep,-turnLimit*frameDt,turnLimit*frameDt);
    r.rotation.y+=turn;
    entry.turn=mix(entry.turn,clamp(turn/Math.max(.005,frameDt),-2.6,2.6),damp(8,frameDt));
    entry.startle=Math.max(0,entry.startle-dt);
    const flinch=entry.startle>0?Math.sin(Math.PI*entry.startle/.32):0;
    r.rotation.z=-(npc?.17+.034*urgency:.13)*entry.turn+flinch*.28;
    r.rotation.x=mix(r.rotation.x,-pitch,damp(12,frameDt));
    const scale=entry.change&&!entry.change.swapped?entry.change.oldScale:entry.scale;
    r.scale.setScalar(mix(r.scale.x,entry.base*scale,damp(6,dt)));
    entry.speed=mix(entry.speed,clamp(oldPos.distanceTo(r.position)/Math.max(.005,frameDt),0,npc?9:25),damp(9,frameDt));
    state.pitch=-r.rotation.x;state.turn=entry.turn+flinch*.93;state.outOfWater=r.position.y>.1;
    state.reverse=!npc&&entry.species===11&&(entry.motion.vx*Math.sin(yaw)+entry.motion.vz*Math.cos(yaw)<-.12)&&entry.motion.speed>.12;
    state.puff=entry.species===PORCUPINE&&entry.puffAt>0?
      puffEnvelope((serverMoment(visiting,stamp)-entry.puffAt)*.001):0;
    state.charge=entry.species===11&&Number.isFinite(entry.pulseAt)?clamp(1-(stamp-entry.pulseAt)/400,0,1):0;
    state.bite=entry.species===PIRANHA?piranhaSnap(entry.biteAge):swallowGape(entry.biteAge);
    state.throat=entry.species===PIRANHA?0:throatPose(entry.biteAge);
    state.feeding=entry.biteAge<(entry.species===PIRANHA?.228:SWALLOW_TIME);entry.biteAge+=dt;
    const cadence=npc&&camera.position.distanceToSquared(r.position)>44**2?.066:0;
    entry.wildClock+=dt;
    if(entry.wildClock>=cadence){
      actor.update(Math.min(.105,entry.wildClock),(npc?Math.max(entry.speed,effort):entry.speed)+flinch*1.35,t+entry.phase,state);
      entry.wildClock=0;
    }
    if(entry.change)flow.draw(entry.change,r);
  }

  function syncFighter(e,row,stamp){
    const hp=healthOf(row),prior=e.hp;
    e.hp=hp;e.maxHp=hp==null?null:row.maxHp;
    e.safeUntil=untilLocal(row.graceUntil,visiting.serverNow,stamp);
    const grace=Number.isSafeInteger(row.graceUntil)?row.graceUntil:0;
    // Under packet loss the dead snapshot itself may be missed. A brand new
    // server-issued grace window at the known lagoon still reveals respawn.
    const born=grace>e.graceStamp&&Math.hypot(row.x,row.y+4.6,row.z+18)<3;
    e.graceStamp=Math.max(e.graceStamp??0,grace);
    if(hp>0&&(prior===0||born)){
      e.motion=new EvolutionTrack(row,stamp,e.yaw,e.pitch,poseClock);
      if(e.inMeal){
        const i=caught.indexOf(e);if(i>=0)caught.splice(i,1);
        e.inMeal=false;
      }
      e.hiddenByMeal=false;e.deathAt=0;e.hunter=null;
      e.actor.showUntilMouth?.();
      e.actor.root.position.set(row.x,row.y,row.z);
      e.actor.root.rotation.set(-(Number.isFinite(row.pitch)?row.pitch:0),Number.isFinite(row.yaw)?row.yaw:0,0,"YXZ");
      e.velocity.setScalar(0);e.turn=e.speed=0;
    }
    const hurt=hurtEvent(row.hurt);
    if(!hurt||e.hurtKey===hitKey(hurt))return;
    e.hurtKey=hitKey(hurt);
    queueNpcHit(hurt,row,e);
    if(hp===0){
      if(!e.inMeal&&!e.hiddenByMeal){
        e.deathAt=stamp-clamp((visiting.serverNow||hurt.at)-hurt.at,0,3400);
        e.origin.copy(e.actor.root.position);e.tilt.copy(e.actor.root.quaternion);
        if(hurt.swallowed&&hurt.by!==visiting.me.id&&visiting.serverNow-hurt.at<1100)e.pendingMeal=hurt.by;
      }
    }else if(!visiting.serverNow||visiting.serverNow-hurt.at<1100)e.startle=.32;
  }
  function jaw(){
    const run=visiting;
    if(run?.ticket){const age=(now()-(run.duelBiteAt??-1e6))*.001;return age<.34?Math.sin(age/.34*Math.PI):0;}
    if(!run)return 0;
    if(run.gulpAge<SWALLOW_TIME)return mix(run.gapeAtAck,swallowGape(run.gulpAge),easeFeed(0,.105,run.gulpAge));
    if(run.attack)return strikeGape(run.attack.age,run.attack.held?run.attack.heldAge:undefined,run.attack.species);
    if(run.me.species===PIRANHA&&Number.isFinite(run.snapAt))return piranhaSnap((now()-run.snapAt)*.001);
    return run.releaseJaw*easeFeed(0,.17,run.releaseAge);
  }
  const throat=()=>visiting?throatPose(visiting.gulpAge):0;
  const strikeLength=run=>species[run.me.species].length*run.me.scale;
  const targetLength=e=>species[e.species].length*e.scale;
  function strikePoint(entry){
    const r=entry.actor.root,L=targetLength(entry);
    preyAxis.set(0,0,1).applyQuaternion(r.quaternion);
    // Bite the accessible flank, not necessarily the prey's centre. Keeping
    // the contact just aft of the head lets the tail stay visible in the grip.
    const fore=entry.species===10?.29:.41; // a sailfish's bill is not its trunk
    const along=clamp(bone.copy(mouth).sub(r.position).dot(preyAxis),REEF_BUILD>=42?-.34*L:-.15*L,
      (REEF_BUILD>=42?fore:.33)*L);
    lipTarget.copy(r.position).addScaledVector(preyAxis,along);
    if(REEF_BUILD>=42||!entry.npc||L>1.1){
      combatDirection.subVectors(mouth,lipTarget);
      combatDirection.addScaledVector(preyAxis,-combatDirection.dot(preyAxis));
      const taper=REEF_BUILD>=42?1-.47*(Math.abs(along)/(L*.42))**2:1;
      combatDirection.clampLength(0,(TRUNK_WIDTH[entry.species]??.09)*L*.88*taper);
      lipTarget.add(combatDirection);
    }
    return lipTarget;
  }
  function beginGrip(e,point,hunter=e.hunter?.actor.root??readActor?.()?.root){
    const r=e.actor.root;
    e.origin.copy(r.position);e.tilt.copy(r.quaternion);
    e.length=targetLength(e);e.size=r.scale.x;
    e.attach=clamp(bone.copy(point).sub(r.position).dot(preyAxis),-.15*e.length,.33*e.length);
    if(hunter)bone.copy(r.position).sub(hunter.position).applyQuaternion(curl.copy(hunter.quaternion).invert());
    e.side=bone.x<0?-1:1;
  }
  function rejectStrike(run,why,notify=true){
    run.releaseJaw=jaw();run.releaseAge=.17;
    run.attack=null;
    if(notify&&!run.paused)ui.actionFeedback(why,880);
  }
  function wildLine(r,point){
    if(r&&biteFacing.set(0,0,1).applyQuaternion(r.quaternion)
      .dot(biteLine.copy(point).sub(r.position))<=0)return false;
    return openWater((mouth.x+point.x)*.5,(mouth.y+point.y)*.5,(mouth.z+point.z)*.5,.006,.012)&&
      (!clearPulse||clearPulse(mouth,point));
  }
  const assisted=e=>REEF_BUILD>=38&&e.npc;
  function contactTime(e,stamp){
    if(!assisted(e)||!Number.isFinite(e.orbitAt)||!e.orbitAt)return undefined;
    return Math.round(Math.min(e.orbitAt,poseClock.epoch(stamp)??e.orbitAt));
  }
  function biteEnvelope(entry,body){
    const length=targetLength(entry);
    const base=entry.npc&&length<=1.1?preyRadius(length,body):hitRadius(length,body);
    const reach=assisted(entry)?wildContactReach(base,length,body):base;
    return REEF_BUILD>=42?reach+Math.min(.18,.18*reach+.035*Math.min(2.4,body)):reach;
  }
  function biteLineClear(lips,point,pose){
    const h=Math.cos(pose.pitch),dx=point.x-pose.x,dy=point.y-pose.y,dz=point.z-pose.z;
    if(dx*Math.sin(pose.yaw)*h+dy*Math.sin(pose.pitch)+dz*Math.cos(pose.yaw)*h<=0)return false;
    return openWater((lips.x+point.x)*.5,(lips.y+point.y)*.5,(lips.z+point.z)*.5,.006,.012)&&
      (!clearPulse||clearPulse(lips,point));
  }
  function rememberContact(entry,pose,stamp,orbital=contactTime(entry,stamp)){
    const at=poseClock.epoch(stamp);
    return {strikeAt:orbital,contact:at==null?null:{at:Math.round(at),x:pose.x,y:pose.y,z:pose.z,
      yaw:unit(pose.yaw),pitch:pose.pitch}};
  }
  function armBite(run,a,entry,proof,anchored){
    if(anchored){beginGrip(entry,lipTarget);entry.hunterLength=a.body;}
    a.held=true;a.heldAge=0;a.anchored=anchored;
    const stamp=now();run.readyAt=stamp+580;
    run.queued={id:entry.id,time:stamp,peer:!entry.npc,...proof};
    schedule(run,0);
  }
  function strikeStep(dt){
    const run=visiting?.paused?null:visiting;
    const a=run?.attack;
    if(!a)return;
    const {target:e}=a;
    a.age+=dt;
    if(a.held){
      a.heldAge+=dt;
      // Long packets should not tow a fish across the map in the mouth.
      // Resume interpolation while the server may still finish its ledger.
      if(a.heldAge>.72){rejectStrike(run,"",false);}
      return;
    }
    if((e.npc?prey:players).get(e.id)!==e||!e.clear||(!e.npc&&(e.hp<=0||e.safeUntil>now()))){
      rejectStrike(run,e.npc?"Добыча ускользнула":"Игрок ушёл из-под укуса");return;
    }
    readMouth(mouth);
    const d=mouth.distanceTo(strikePoint(e));
    const wild=assisted(e),reach=biteEnvelope(e,a.body);
    const strikeTime=(a.species===PIRANHA?.357:STRIKE_TIME)+(REEF_BUILD>=42?.035:0);
    if(REEF_BUILD>=42){
      const stamp=now(),pose=readPose(),orbital=contactTime(e,stamp),before=a.previous;
      const current=d<=reach&&biteLineClear(mouth,lipTarget,pose);
      if(current&&!a.contact)a.contact=rememberContact(e,pose,stamp,orbital);
      if(!a.contact&&before&&stamp-before.stamp<=84){
        // Test the closest approach of the moving jaw and moving flank
        // over this drawn interval. No artificial extra radius at low FPS.
        sweepGap.subVectors(before.mouth,before.point);
        sweepTravel.subVectors(mouth,lipTarget).sub(sweepGap);
        const step=sweepTravel.lengthSq();
        if(step>.000001&&step<=2.25){
          const f=clamp(-sweepGap.dot(sweepTravel)/step,0,1);
          if(f>0&&f<1&&sweepGap.addScaledVector(sweepTravel,f).lengthSq()<=reach*reach){
            sweepMouth.copy(before.mouth).lerp(mouth,f);sweepPrey.copy(before.point).lerp(lipTarget,f);
            const earlier=before.pose,between={x:mix(earlier.x,pose.x,f),y:mix(earlier.y,pose.y,f),
              z:mix(earlier.z,pose.z,f),yaw:earlier.yaw+unit(pose.yaw-earlier.yaw)*f,pitch:mix(earlier.pitch,pose.pitch,f)};
            if(biteLineClear(sweepMouth,sweepPrey,between)){
              const at=before.orbital!=null&&orbital!=null?Math.round(mix(before.orbital,orbital,f)):orbital;
              a.contact=rememberContact(e,between,mix(before.stamp,stamp,f),at);
            }
          }
        }
      }
      if(a.contact){
        // Contact at keypress or inside a frame is enough. The jaw animation
        // may start a frame later; don't require the fish to remain there.
        armBite(run,a,e,a.contact,current);return;
      }
      if(d>reach*.6&&a.age<=strikeTime){
        const rhythm=easeFeed(0,.055,a.age)*(1-easeFeed(a.species===PIRANHA?.29:.38,strikeTime,a.age));
        a.travel+=onStrikeStep?.(lipTarget,Math.min(a.limit-a.travel,Math.max(0,d-reach*.60)),rhythm,dt)??0;
        readMouth(mouth);strikePoint(e);
        const next=readPose();
        if(mouth.distanceToSquared(lipTarget)<=reach*reach&&biteLineClear(mouth,lipTarget,next)){
          armBite(run,a,e,rememberContact(e,next,stamp,orbital),true);return;
        }
      }
      if(a.age>=strikeTime){rejectStrike(run,e.npc?"Не достал до добычи":"Не достал до рыбы");return;}
      const saved=a.previous??={mouth:v(),point:v()};
      saved.mouth.copy(mouth);saved.point.copy(lipTarget);saved.pose=readPose();saved.stamp=stamp;saved.orbital=orbital;
      return;
    }
    if(d>reach*(wild?.76:.62)&&a.age<=strikeTime){
      // Finish the short closing stroke even at the visual edge of the
      // jaw; don't stop at a larger broad-phase detection radius.
      const rhythm=easeFeed(0,.075,a.age)*(1-easeFeed(a.species===PIRANHA?.268:.345,strikeTime,a.age));
      a.travel+=onStrikeStep?.(lipTarget,Math.min(a.limit-a.travel,Math.max(0,d-reach*.60)),rhythm,dt)??0;
      readMouth(mouth);
      strikePoint(e);
    }
    const r=readActor?.()?.root;
    const centerGap=mouth.distanceToSquared(lipTarget);
    const witness=wild&&a.witness&&a.age<=WILD_MEMORY_AGE&&centerGap<=(reach+WILD_MEMORY_EDGE)**2;
    if(a.age>(wild?WILD_CONTACT_AGE:.057)&&(centerGap<=reach*reach||witness)&&
       (wild?wildLine(r,lipTarget)&&(!witness||centerGap<=reach*reach||wildLine(r,a.witness)):
        (!r||hunterAxis.set(0,0,1).applyQuaternion(r.quaternion).dot(bone.copy(lipTarget).sub(r.position))>0)&&
        // A thin line between lips and prey, not a second collision hull.
        openWater((mouth.x+lipTarget.x)*.5,(mouth.y+lipTarget.y)*.5,(mouth.z+lipTarget.z)*.5,.006,.012)&&
        (a.species!==PIRANHA||!clearPulse||clearPulse(mouth,lipTarget)))){
      beginGrip(e,lipTarget);e.hunterLength=a.body;a.held=true;a.heldAge=0;
      const stamp=now();run.readyAt=stamp+580;
      run.queued={id:e.id,time:stamp,peer:!e.npc,strikeAt:witness?a.witnessAt??contactTime(e,stamp):contactTime(e,stamp)};
      schedule(run,0);
    }else if(a.age>=strikeTime){
      rejectStrike(run,e.npc?(wild?"Не достал до добычи":"Добыча увернулась. Подплыви ближе"):"Не достал до рыбы");
    }
  }
  function capture(entry,gain){
    const run=visiting,a=run.attack;
    run.gapeAtAck=jaw();run.attack=null;run.gulpAge=0;
    if(!entry){onCatch(gain);return;}
    prey.delete(entry.id);
    if(entry===focused)focused=null;
    const r=entry.actor.root;
    readMouth(mouth);
    const length=targetLength(entry),L=strikeLength(run),reach=REEF_BUILD>=42?biteEnvelope(entry,L):preyRadius(length,L);
    const held=a?.target===entry&&a.held&&(REEF_BUILD<42||a.anchored)&&
      (REEF_BUILD<42||mouth.distanceToSquared(strikePoint(entry))<=(reach+.12)**2);
    if(!entry.clear||(!held&&mouth.distanceToSquared(strikePoint(entry))>reach*reach)){
      // A very long reply or a ranged electric hit can succeed after the
      // eater has passed the target. Don't vacuum a distant prey into it.
      retire(entry);onCatch(gain);return;
    }
    if(!held||entry.hp!=null)beginGrip(entry,strikePoint(entry));
    else{
      // Continue directly from the predicted grip; the ACK never restarts
      // the prey's catch pose or yanks it from its last rendered position.
      entry.origin.copy(r.position);entry.tilt.copy(r.quaternion);
    }
    entry.heldAge=held&&entry.hp==null?a.heldAge:0;
    entry.age=0;entry.gain=gain;entry.hunterLength=held?a.body:L;
    entry.hunterSpecies=held?a.species:run.me.species;
    caught.push(entry);
  }
  function wildResult(hit,gain){
    const run=visiting,e=prey.get(hit.target);
    if(!hit.killed){
      rejectStrike(run,"",false);
      if(e){
        e.hp=hit.hp;e.maxHp=hit.maxHp;e.startle=.32;e.hurtKey=hit.at;e.wild.hurt(now());
      }
      if(!run.paused)ui.actionFeedback("Укус · −"+hit.damage+" HP · Осталось "+hit.hp+"/"+hit.maxHp,900);
      return;
    }
    if(hit.swallowed){
      // This is the same mouth-driven animation as the earlier small prey.
      // The authoritative HP result is the first point it may be swallowed.
      capture(e,gain);
      return;
    }
    rejectStrike(run,"",false);
    if(e){
      prey.delete(e.id);if(e===focused)focused=null;
      e.age=0;e.origin.copy(e.actor.root.position);e.tilt.copy(e.actor.root.quaternion);e.gain=gain;
      if(fallen.length>=3){
        const old=fallen.shift();if(old.gain>0)onCatch(old.gain);
        retire(old);
      }
      fallen.push(e);
    }else if(gain>0)onCatch(gain);
  }
  function settleWild(dt,t){
    for(let i=fallen.length-1;i>=0;i--){
      const e=fallen[i],r=e.actor.root,a=e.age+=dt;
      if(a>=.87){
        if(e.gain>0)onCatch(e.gain);
        retire(e);fallen.splice(i,1);continue;
      }
      const y=e.origin.y-.19*a;
      r.position.copy(e.origin);r.position.y=Math.max(y,Math.min(e.origin.y,groundHeight?groundHeight(r.position.x,r.position.z)+.16:y));
      r.quaternion.copy(e.tilt);r.rotateZ(1.68*easeFeed(0,.74,a));
      e.state.pitch=-r.rotation.x;e.state.turn=.6*(1-easeFeed(0,.43,a));
      e.actor.update(dt,1-easeFeed(0,.75,a),t+e.phase,e.state);
    }
  }
  function poseMeal(e,a,t,dt,committed){
    const root=e.actor.root,hunter=e.hunter?.actor?.root??readActor?.()?.root;
    if(!hunter)return;
    if(e.hunter&&readPeerMouth)readPeerMouth(e.hunter,mouth);else readMouth(mouth);
    hunterAxis.set(0,0,1).applyQuaternion(hunter.quaternion);
    const shown=committed?a+Math.min(.18,e.heldAge):a;
    const lock=easeFeed(0,.16,shown),feed=committed?easeFeed(.421,.735,a):0;
    const tail=(1-feed)*Math.sin(25*shown+.63);
    const s=e.side,L=e.length;
    // Primary hinge is near a gill or shoulder. The body arcs round it,
    // then the head is drawn past the lips and the tail goes in last.
    const turnToHead=easeFeed(.21,.58,a)*Number(committed);
    curl.setFromEuler(angles.set(-.115+.065*tail,Math.PI+s*(.87-.76*turnToHead),s*(.56-.36*turnToHead+.17*tail),"YXZ"))
      .premultiply(hunter.quaternion);
    root.quaternion.copy(e.tilt).slerp(curl,lock);
    const joint=mix(e.attach,-.57*L,feed);
    preyAxis.set(0,0,joint).applyQuaternion(root.quaternion);
    const gape=e.hunter?swallowGape(a):jaw();
    // Bite point remains between the two lips as the lower jaw moves.
    const dip=clamp(.087*(e.hunterLength??.45)*gape,.0017,.092);
    lipPoint.copy(mouth).add(bone.set(0,-dip,.009).applyQuaternion(hunter.quaternion));
    root.position.copy(e.origin).lerp(bone.copy(lipPoint).sub(preyAxis),lock);
    root.scale.setScalar(e.size);
    // No miniature/fade for the entire fish: discard only geometry that
    // has genuinely crossed the jawplane. Leave the tail full-size.
    const depth=clamp(.055*(e.hunterLength??.45),.011,.105);
    if(committed&&a>.42)e.actor.showUntilMouth?.(hunterAxis,lipPoint,depth);
    e.state.pitch=-root.rotation.x;e.state.turn=s*(.95+.52*tail)*(1-feed);
    e.actor.update(dt,.82+2.32*Math.abs(tail),t+e.phase,e.state);
  }
  function animateCatch(dt,t){
    for(let i=caught.length-1;i>=0;i--){
      const e=caught[i],h=e.hunter?e.hunter.actor?.root:readActor?.()?.root;
      e.age+=dt;
      if(e.age>=RELEASE_AT||!h?.visible){
        if(e.npc){
          if(e.gain>0)onCatch(e.gain);
          retire(e);
        }else{
          if(!e.hunter)onPlayerHit(e.result,e.nick,true,null);
          e.actor.showUntilMouth?.();e.actor.root.visible=false;
          e.inMeal=false;e.hiddenByMeal=true;e.hunter=null;e.result=null;
          if(e.left)retire(e,false);
        }
        caught.splice(i,1);continue;
      }
      poseMeal(e,e.age,t,dt,true);
    }
  }
  // A player is never pulled in on press or for a non-lethal response.
  // Only a verified meal gets a borrowed visual pose, detached from its
  // interpolation data until the tail clears the mouth.
  function swallowPlayer(e,hunter,result){
    const h=hunter?.actor?.root??readActor?.()?.root;
    if(!e?.actor.root.visible||!h?.visible||e.inMeal||e.hiddenByMeal)return false;
    if(hunter&&readPeerMouth)readPeerMouth(hunter,mouth);else readMouth(mouth);
    const L=hunter?targetLength(hunter):strikeLength(visiting);
    const d=mouth.distanceTo(strikePoint(e));
    if(d>hitRadius(targetLength(e),L)+.18+.075*L)return false;
    e.hunter=hunter;e.hunterLength=L;e.hunterSpecies=hunter?.species??visiting.me.species;
    beginGrip(e,lipTarget,h);e.heldAge=0;e.age=0;e.gain=0;e.inMeal=true;e.result=result;
    e.hp=0;e.deathAt=now();e.label.hidden=true;
    if(hunter)hunter.biteAge=.025;
    else {visiting.gapeAtAck=jaw();visiting.gulpAge=0;}
    caught.push(e);
    return true;
  }
  function acceptPlayerHit(hit){
    const run=visiting,e=players.get(hit.target);
    const renderMeal=hit.swallowed&&swallowPlayer(e,null,hit);
    if(e){
      e.startle=.32;
      if(hit.killed&&!renderMeal){
        e.hp=0;e.deathAt=now();e.origin.copy(e.actor.root.position);e.tilt.copy(e.actor.root.quaternion);
      }
    }
    rejectStrike(run,"",false);
    if(!renderMeal)onPlayerHit(hit,e?.nick??"Игрок",false,e?.actor.root.position??null);
  }
  function joinObservedMeals(){
    for(const e of players.values())if(e.pendingMeal){
      const hunter=players.get(e.pendingMeal);
      e.pendingMeal=null;
      if(hunter)swallowPlayer(e,hunter,null);
    }
  }
  function selectTarget(pose,confirm=false){
    const stamp=now();
    const run=visiting;
    if(!run||run.losses||healthOf(run.me)===0)return null;
    from.set(pose.x,pose.y,pose.z);
    const a=pose.lookYaw??pose.yaw,b=pose.lookPitch??pose.pitch;
    aim.set(Math.sin(a)*Math.cos(b),Math.sin(b),Math.cos(a)*Math.cos(b));
    const body=strikeLength(run),eel=run.me.species===EEL;
    readMouth(mouth);
    const nose=mouth.distanceTo(from);
    let best=null,score=Infinity;
    for(const group of collections)for(const entry of group.values()){
      const npc=entry.npc;
      if(!entry.clear||npc&&entry.hp===0||(!npc&&(!avatarId(entry.id)||!(entry.hp>0)||entry.safeUntil>stamp||
        run.protectedUntil>stamp||entry.inMeal||entry.actor.root.position.y>-.08)))continue;
      delta.copy(entry.actor.root.position).sub(from);
      const distance=delta.length(),front=aim.dot(delta)/Math.max(.001,distance);
      // Deliberately aim at a player: a nearby friend outside the reticle
      // cone is never auto-picked in place of the shoal.
      if(!npc&&front<(distance<.5?.68:.83))continue;
      const wild=assisted(entry);
      const length=targetLength(entry);
      const shared=run.me.reach;
      const hardLimit=npc?shared+Math.min(1.4,.20*length):run.me.species===PIRANHA?
        shared+Math.min(1.1,.21*length):
        Math.min(shared+Math.min(2,.25*length),Math.max(1.34,1.05+.62*body+.24*length));
      const limit=eel||!onStrikeStep?shared:
        REEF_BUILD>=42?hardLimit+Math.min(.55,.18*hardLimit):
          Math.min(shared,nose+strokeReach(body,run.me.species)+.26*length+(wild?.115:.048));
      const gap=REEF_BUILD>=42&&!eel&&distance<=limit?mouth.distanceTo(strikePoint(entry)):Infinity;
      const inReach=run.ticket?distance<=.94+.42*(run.me.scale+entry.scale):distance<=limit&&(eel||front>(wild?.13:-.06))&&
        (REEF_BUILD<42||eel||!onStrikeStep||gap<=biteEnvelope(entry,body)+biteStroke(body,run.me.species));
      if(!npc&&!inReach)continue;
      if((eel||wild||REEF_BUILD>=42)&&inReach&&clearPulse){
        // Test the exact flank seen from the lips, not the coordinate at the
        // centre of a fish. The glow and keypress use the same obstruction.
        const melee=REEF_BUILD>=42&&!eel,eye=melee?mouth:from,end=melee?strikePoint(entry):entry.actor.root.position;
        if(confirm||stamp-entry.checkAt>75||entry.checkEye.distanceToSquared(eye)>.012||
           entry.checkEnd.distanceToSquared(end)>.012){
          entry.pathClear=clearPulse(eye,end);entry.checkAt=stamp;
          entry.checkEye.copy(eye);entry.checkEnd.copy(end);
        }
        if(!entry.pathClear)continue;
      }
      entry.distance=distance;entry.inReach=inReach;
      // In reach beats far away. Prefer the reticle, with a small sticky
      // margin so equally near members of a shoal don't flicker on aim.
      const cost=(inReach?0:1000)+distance*(1.25-.64*front)*(entry===focused?.9:1)*(npc?1:.68);
      if(cost<score){best=entry;score=cost;}
    }
    return best;
  }
  function placeTag(entry,w,h){
    const {tagW,tagH,tagX,tagY}=entry,space=5,half=tagW*.5;
    const lo=tagH+space,hi=h-space;
    const anchorX=clamp(tagX,half+space,w-half-space),anchorY=clamp(tagY,lo,hi);
    let x=anchorX,y=anchorY,cost=Infinity;
    for(const lane of tagLanes){
      const lx=clamp(anchorX+tagW*lane,half+space,w-half-space);
      let up=anchorY,down=anchorY,again;
      // Grow around a stable insertion order, not distance-sorted peers;
      // two swimmers crossing each other won't swap their labels every frame.
      do{
        again=false;
        for(const box of tagBoxes){
          if(lx+half+space<=box.left||lx-half-space>=box.right)continue;
          if(up>=lo&&up>box.top-space&&up-tagH<box.bottom+space){up=box.top-space;again=true;}
          if(down<=hi&&down>box.top-space&&down-tagH<box.bottom+space){down=box.bottom+tagH+space;again=true;}
        }
      }while(again&&(up>=lo||down<=hi));
      const wide=Math.abs(lx-anchorX)*1.18;
      if(up>=lo&&wide+anchorY-up<cost){x=lx;y=up;cost=wide+anchorY-up;}
      if(down<=hi&&wide+(down-anchorY)*1.13<cost){x=lx;y=down;cost=wide+(down-anchorY)*1.13;}
      if(cost===0)break;
    }
    const box=entry.tagBox??={};
    box.left=x-half;box.right=x+half;box.top=y-tagH;box.bottom=y;tagBoxes.push(box);
    const transform="translate3d("+x.toFixed(1)+"px,"+y.toFixed(1)+"px,0) translate(-50%,-100%)";
    const opacity=clamp((66-entry.tagD)*.045,0,1).toFixed(2);
    if(transform!==entry.tagTransform){entry.tagTransform=transform;entry.label.style.transform=transform;}
    if(opacity!==entry.tagOpacity){entry.tagOpacity=opacity;entry.label.style.opacity=opacity;}
  }
  function labels(stamp){
    const run=visiting;
    const w=innerWidth,h=innerHeight;
    camera.updateMatrixWorld();
    projectedTags.length=tagBoxes.length=0;
    for(const entry of players.values()){
      const r=entry.actor.root;
      if(entry.hp===0||!r.visible){entry.label.hidden=true;continue;}
      projected.copy(r.position);
      const d=camera.position.distanceTo(projected);
      projected.y+=.07+species[entry.species].length*r.scale.x/entry.base*.22;
      projected.project(camera);
      const x=(1+projected.x)*w*.5,y=(1-projected.y)*h*.5-10;
      const hidden=d>66||projected.z>1||projected.z<-1||x<24||x>w-24||y<20||y>h-8;
      if(entry.label.hidden!==hidden)entry.label.hidden=hidden;
      if(!hidden){entry.tagX=x;entry.tagY=y;entry.tagD=d;projectedTags.push(entry);}
    }
    const resized=w!==tagViewportW||h!==tagViewportH;
    tagViewportW=w;tagViewportH=h;
    if(projectedTags.length){
      // Batch the layout reads first; label motion itself only translates.
      if(resized||!tagHud||!tagHud.width)tagHud=display.panel.getBoundingClientRect();
      tagBoxes.push(tagHud,{left:w*.5-11,right:w*.5+11,top:h*.5-11,bottom:h*.5+11});
      for(const entry of projectedTags){
        if(resized||entry.tagDirty||!entry.tagW){
          entry.tagW=entry.label.offsetWidth;entry.tagH=entry.label.offsetHeight;entry.tagDirty=false;
        }
      }
      for(const entry of projectedTags)placeTag(entry,w,h);
    }
    focused=selectTarget(readPose());
    if(!focused){display.mark(null,false);return;}
    projected.copy(focused.actor.root.position).applyMatrix4(camera.matrixWorldInverse);
    const behind=projected.z>=-.001;
    const depth=Math.max(.001,Math.abs(projected.z));
    projected.z=-depth;projected.applyMatrix4(camera.projectionMatrix);
    let dx=projected.x*w/2,dy=-projected.y*h/2;
    if(behind){
      if(Math.abs(dx)+Math.abs(dy)<1)dx=1;
      // Give a stable left/right cue even when the target is directly aft.
      const len=Math.max(w,h)*2/Math.max(.001,Math.hypot(dx,dy));dx*=len;dy*=len;
    }
    const ratio=Math.max(1,Math.abs(dx)/Math.max(45,w*.5-52),Math.abs(dy)/Math.max(45,h*.5-70));
    const edge=ratio>1;
    if(edge){dx/=ratio;dy/=ratio;}
    const canCatch=ready(run,stamp)&&focused.inReach;
    const inReach=!edge&&canCatch;
    const px=w/2+dx,py=h/2+dy;
    // Keep text clear of a close fish's silhouette and the fixed reticle.
    // The chevron still points toward the fish if its label moves.
    const apparent=species[focused.species].length*focused.scale*.13*h*camera.projectionMatrix.elements[5]/depth;
    let x=px,y=py-(edge?0:inReach?clamp(30+apparent,43,78):clamp(.028*h+14,24,46));
    const avoidTop=Math.min(158,h*.4),avoidLeft=Math.min(326,w*.6);
    const occupied=x<avoidLeft&&y<avoidTop&&(inReach||py<avoidTop);
    if(occupied){
      if(inReach&&px-avoidLeft>-50&&avoidLeft+53<w){x=avoidLeft+43;y=Math.max(30,py-25);}
      else y=avoidTop+(inReach?35:0);
    }
    if(!edge&&Math.abs(x-w/2)<66&&Math.abs(y-h/2)<38)y=h/2+(y>py?44:-44);
    x=clamp(x,44,w-44);y=clamp(y,26,h-26);
    const angle=edge?Math.atan2(dy,dx):Math.atan2(py-y,px-x);
    display.mark(focused,canCatch,x,y,angle,inReach);
  }
  function frame(dt,time){
    if(!visiting)return;
    const stamp=now();
    // Remote time still follows the server. Limit the visual step after a
    // stalled renderer; it does not borrow motion from frames never drawn.
    const elapsedDraw=previousMotionFrame===null?dt:(stamp-previousMotionFrame)*.001;
    const motionDt=clamp(elapsedDraw,.001,elapsedDraw>.13?.037:.068);
    // People swim on the server's clock, not the viewing device's frame
    // rate. At 7–10 fps the old frame cap made a friend's fish move at
    // a fraction of its speed and accumulate seconds of display lag.
    // Cap only after a genuine stall. Leave NPC and animation timing alone.
    const peerDt=clamp(elapsedDraw,.001,elapsedDraw>.70?.22:.46);
    previousMotionFrame=stamp;
    nightPacks.update(dt,time,camera.position);
    drainWild();
    for(const entry of players.values())animateActor(entry,dt,time,stamp,peerDt);
    for(const [id,entry] of prey){
      if(entry.wildGhost&&stamp-entry.wildSeen>=WILD_GRACE&&!entry.inMeal){
        retire(entry);prey.delete(id);continue;
      }
      animateActor(entry,dt,time,stamp,motionDt);
    }
    if(!visiting.paused){
      visiting.gulpAge+=dt;visiting.releaseAge=Math.max(0,visiting.releaseAge-dt);
      animateCatch(dt,time);settleWild(dt,time);
      advanceLocal(visiting,dt);
      labels(stamp);
    }
  }
  function ingest(run,result,action,pose=null,sentAt=null){
    npcImpacts.length=0;
    const stamp=now(),me=result.me,old=run.me;
    if(sentAt!==null){
      poseClock.observe(result.serverNow,sentAt,stamp);
      if(!run.ticket)onClock?.(result.serverNow,sentAt,stamp);
    }
    if(action==="join"){
      run.visit=me.visit;run.seq=run.ticket?me.seq??0:0;
      if(old){
        // Reconnects are replacement snapshots, not another level-up.
        const previous=run.change&&!run.change.swapped?run.change.from:old.species;
        removeAll(true);
        if(previous!==me.species)onStage?.(me,takeWarm(run,me.species));
        else cancelWarm(run);
      }
      run.change=null;run.queued=null;run.gulpAge=2;
      run.attack=null;run.releaseAge=run.releaseJaw=0;
    }
    run.me=me;run.losses=0;run.lastReply=stamp;
    if(run.ticket)run.duelPhase=result.duel?.phase;
    run.serverNow=Number.isSafeInteger(result.serverNow)?result.serverNow:0;
    const hp=healthOf(me),h=hurtEvent(me.hurt);
    run.protectedUntil=untilLocal(me.graceUntil,run.serverNow,stamp);
    // The hurt timestamp gives the scheduled deadline while dead. The
    // persistent me.respawnAt is the last actual birth and survives a lost ACK.
    run.respawnAt=hp===0?untilLocal(h?.respawnAt,run.serverNow,stamp):0;
    if(old&&hp>0&&Number.isSafeInteger(me.respawnAt)&&me.respawnAt>0&&me.respawnAt!==old.respawnAt)
      me.respawned=true;
    const fresh=h&&run.hurtKey!==hitKey(h)&&(hp===0||!run.serverNow||run.serverNow-h.at<2000);
    if(fresh){run.hurtKey=hitKey(h);queueNpcHit(h,me,null,true);}
    if(hp===0){
      run.attack=null;run.queued=null;run.gulpAge=2;run.releaseJaw=run.releaseAge=0;
    }
    if(hp!=null)onVitals(hp,me.maxHp,fresh?h:null,me.respawned===true);
    const hit=action==="bite"?strikeAck(result.hit):null;
    const wild=action==="bite"?wildStrike(result.preyHit):null;
    run.online=Number.isSafeInteger(result.online)?Math.max(1,result.online):result.players.length+1;
    if(hit)acceptPlayerHit(hit);
    else if(wild)wildResult(wild,Number.isFinite(result.gain)&&result.gain>0?result.gain:0);
    else if(action==="bite"&&Number.isFinite(result.gain)&&result.gain>0){
      const eaten=prey.get(result.ate);
      capture(eaten,result.gain);
    }else if(action==="bite")rejectStrike(run,run.ticket?"Соперник ушёл из-под укуса":run.attack&&!run.attack.target.npc?"Игрок ушёл из-под укуса":
      REEF_BUILD>=38?"Укус не подтверждён":"Добыча ускользнула");
    if(action==="join"&&!run.ticket)warmNext(run);
    else if(old&&me.species!==old.species&&onStage){
      flow.end(run.change);
      run.change=changeForm(old.species,me.species,old.scale,me.scale,true);
      run.change.delay=caught.length?RELEASE_AT-.09:fallen.length?.77:0;
      run.queued=null;
    }
    if(old)onState(me,old,pose);
    syncActors(players,result.players,stamp,me);
    wildDead.clear();
    if(Array.isArray(result.killedWild))for(let i=0,n=Math.min(64,result.killedWild.length);i<n;i++){
      const id=result.killedWild[i];if(validKey(id))wildDead.add(id);
    }
    syncActors(prey,result.prey,stamp,me,result.preyAt);
    nightPacks.setSchools(result.piranhas);
    playNpcHits(stamp);
    joinObservedMeals();
    display.progress(me,run.online,false);
    if(run.ticket)onDuelSnapshot?.(result.duel,result.serverNow,me,result.players[0]);
  }
  function schedule(run,delay){
    if(visiting!==run||run.inFlight||run.duelPhase==="result")return;
    clearTimeout(run.timer);
    run.timer=setTimeout(()=>pump(run),Math.max(0,delay));
  }
  async function pump(run){
    if(run!==visiting||run.inFlight)return;
    const stamp=now();
    const queued=run.queued;run.queued=null;
    const pose=readPose();
    const action=run.rejoin?"join":!run.paused&&queued&&stamp-queued.time<900?"bite":
      !run.paused&&run.puffQueued&&stamp-run.puffQueued<1050?"puff":"tick";
    if(action==="puff"||run.paused||run.rejoin||stamp-run.puffQueued>=1050)run.puffQueued=0;
    const payload={a:action,session:run.session};
    if(action!=="join"){
      const {x,y,z,yaw,pitch,speed}=pose;
      Object.assign(payload,{x,y,z,yaw:unit(yaw),pitch,speed:run.paused?0:speed,visit:run.visit,seq:++run.seq});
      if(run.ticket)payload.ready=pose.arenaReady===true;
      if(action==="bite"){
        payload[queued.peer?"target":"preyId"]=queued.id;
        if(run.ticket)payload.aim=unit(pose.lookYaw??pose.yaw);
        if(REEF_BUILD>=42&&queued.contact&&stamp-queued.time<660)payload.contact=queued.contact;
        if(!queued.peer&&Number.isSafeInteger(queued.strikeAt)){
          // The last tick may finish during this bite. Carry the temporal
          // hint, but don't send an arbitrarily stale display sample from
          // behind the already bounded relay rewind window.
          const sentEpoch=poseClock.epoch(stamp);
          payload.strikeAt=Math.round(sentEpoch===null||REEF_BUILD>=42?queued.strikeAt:
            clamp(queued.strikeAt,sentEpoch-280,sentEpoch));
        }
      }
    }
    const ctrl=run.inFlight=new AbortController();
    run.claiming=action==="bite";
    try{
      const result=await request(payload,ctrl,run.ticket);
      if(visiting!==run){
        if(action==="join")depart(payload.session,result.me.visit,run.ticket);
        return;
      }
      run.rejoin=false;
      ingest(run,result,action,action==="join"?null:pose,stamp);
    }catch(e){
      if(visiting!==run)return;
      const code=e?.message;
      if(["session","version","full","replaced","moderated"].includes(code)){onDisconnect(code,run.session);return;}
      if(code==="rejoin"&&run.ticket){onDisconnect("arena",run.session);return;}
      if(code==="rejoin"&&!run.rejoin)run.rejoin=true;
      else if(++run.losses>=6||stamp-run.lastReply>32000){
        onDisconnect("network",run.session);return;
      }
      run.queued=null;
      if(run.attack)rejectStrike(run,"",false);
      display.progress(run.me,run.online,true);
    }finally{
      run.inFlight=null;run.claiming=false;
      if(visiting===run){
        // Only one request in flight. Missed frames or a slow link cannot
        // produce a burst of old positions behind the newest one.
        if(run.ticket&&run.duelPhase==="result")return;
        const cadence=run.losses?Math.min(4200,360*2**run.losses):
          run.rejoin||run.queued||run.puffQueued?0:run.ticket?(run.paused?480:155):run.paused||document.hidden?1650:
          // Match peer polling to visible swimmers. Never queue overlapping
          // authoritative actions, and don't hammer a busy/slow endpoint.
          players.size>0&&poseClock.rtt<225?170:250;
        schedule(run,Math.max(run.losses?350:run.ticket?82:12,cadence-(now()-stamp)));
      }
    }
  }
  async function join(session,ticket=null,initial=null){
    if(!session||pending||visiting)return false;
    const ctrl=pending=new AbortController();
    try{
      if(!ticket){display.pending.showModal();flow.warm();}
      const sentAt=now();
      const result=ticket&&initial?initial:await request({a:"join",session},ctrl,ticket);
      if(!ticket&&result.piranhas?.length)await nightPacks.prewarm(renderer,camera);
      else if(!ticket&&!nightPacks.inspect().prepared){
        const warm=()=>{if(visiting)nightPacks.prewarm(renderer,camera);};
        if(globalThis.requestIdleCallback)globalThis.requestIdleCallback(warm,{timeout:1350});
        else setTimeout(warm,350);
      }
      if(ctrl!==pending||ctrl.signal.aborted){depart(session,result.me.visit,ticket);return false;}
      const run=visiting={session,ticket,seq:0,readyAt:0,losses:0,paused:false};
      display.active(true);
      ingest(run,result,"join",null,sentAt);
      schedule(run,200);
      return run.me;
    }catch(error){
      if(visiting)leave();
      if(["session","version","full","moderated"].includes(error?.message))throw error;
      return false;
    }finally{
      if(pending===ctrl){
        pending=null;display.pending.close();
      }
    }
  }
  function ready(run,stamp){
    return (!run.ticket||run.duelPhase==="fight")&&healthOf(run.me)!==0&&!run.paused&&stamp>=run.readyAt&&!run.queued&&!run.attack&&!run.claiming&&
      run.gulpAge>=SWALLOW_TIME&&(!run.change||run.change.swapped);
  }
  function bite(){
    const run=visiting,stamp=now();
    if(!run||!ready(run,stamp))return;
    if(run.losses||stamp-run.lastReply>5500){
      ui.actionFeedback("Восстанавливаем связь…",1000);return;
    }
    const pose=readPose(),target=selectTarget(pose,true);
    if(!target?.inReach){
      ui.actionFeedback("Подплыви ближе к добыче",720);
      if(run.ticket){run.duelBiteAt=stamp;run.readyAt=stamp+310;return true;}
      if(run.me.species===PIRANHA){run.snapAt=stamp;run.readyAt=stamp+500;return true;}
      return;
    }
    if(target.npc&&!assisted(target))target.startle=.32;
    if(run.ticket||run.me.species===EEL||!onStrikeStep){
      if(run.ticket)run.duelBiteAt=stamp;
      run.readyAt=stamp+(run.ticket?650:run.me.species===EEL?2800:580);
      run.queued={id:target.id,time:stamp,peer:!target.npc,strikeAt:contactTime(target,stamp)};
      schedule(run,0);
      if(run.me.species===EEL)return target.actor.root.position.clone();
    }else{
      const body=strikeLength(run);
      const a=run.attack={target,age:0,travel:0,held:false,body,species:run.me.species,limit:biteStroke(body,run.me.species)};
      if(REEF_BUILD>=42){
        readMouth(mouth);strikePoint(target);
        if(mouth.distanceToSquared(lipTarget)<=biteEnvelope(target,body)**2&&biteLineClear(mouth,lipTarget,pose))
          a.contact=rememberContact(target,pose,stamp);
        a.previous={mouth:mouth.clone(),point:lipTarget.clone(),pose,stamp,orbital:contactTime(target,stamp)};
      }else if(assisted(target)){
        readMouth(mouth);
        const L=targetLength(target),reach=wildContactReach(L<=1.1?preyRadius(L,body):hitRadius(L,body),L,body);
        const point=strikePoint(target);
        if(mouth.distanceToSquared(point)<=reach*reach&&wildLine(readActor?.()?.root,point)){
          a.witness=point.clone();a.witnessAt=contactTime(target,stamp);
        }
      }
      run.releaseAge=0;
    }
    return true;
  }
  function setView(view){
    if(!visiting)return;
    visiting.paused=view!=="play";
    if(visiting.paused){visiting.queued=null;visiting.attack=null;}
    else schedule(visiting,0);
  }
  function liveRole(){
    return visiting?.me.role==="admin"&&!visiting.losses&&now()-visiting.lastReply<6000?"admin":"player";
  }
  async function moderate(target,password){
    const run=visiting;
    // The roster and role are taken from the current authenticated snapshot.
    // Server verifies both again; the client cannot assign any privileges.
    if(!run||liveRole()!=="admin")return {error:"forbidden"};
    if(run.moderating)return {error:"rate"};
    const length=typeof password==="string"?[...password].length:0;
    if(length<8||length>128||!password.trim())return {error:"auth"};
    const entry=typeof target==="string"&&/^[0-9a-f]{16}$/.test(target)?players.get(target):null;
    if(!entry?.actor.root.visible||entry.role==="admin")return {error:"player_left"};
    const ctrl=run.moderating=new AbortController();
    try{return await request({a:"moderate",session:run.session,visit:run.visit,target,password},ctrl);}
    catch(err){return {error:err.message};}
    finally{if(run.moderating===ctrl)run.moderating=null;}
  }
  function leave(){
    if(pending){pending.abort();pending=null;display.pending.close();}
    const run=visiting;
    if(!run)return;
    visiting=null;
    npcImpacts.length=0;npcHitSeen.clear();
    clearTimeout(run.timer);run.inFlight?.abort();run.moderating?.abort();cancelWarm(run);
    const goodbye=depart(run.session,run.visit,run.ticket);
    nightPacks.setSchools([]);
    nightPacks.update(.2,0);nightPacks.update(.2,0);
    removeAll();poseClock.reset();display.active(false);
    return goodbye;
  }
  display.pending.addEventListener("cancel",()=>pending?.abort());
  function inspect(){
    if(!visiting)return null;
    const {online,me,losses,seq,paused}=visiting;
    const visible=group=>Array.from(group.values()).filter(e=>e.actor.root.visible).map(e=>{
      const {x,y,z}=e.actor.root.position;
      return {id:e.id,x,y,z,species:e.species,scale:e.scale,...(e.npc?{value:e.value,hp:e.hp,maxHp:e.maxHp,ghost:e.wildGhost,yaw:e.actor.root.rotation.y,
        pitch:-e.actor.root.rotation.x,speed:e.speed,flee:e.wild.fear,blocked:e.wild.blocked}:{
        nick:e.nick??e.label.textContent,rating:e.rating??null,role:e.role??"player",
        hp:e.hp,maxHp:e.maxHp})};
    });
    const {xp,rating,level,species,scale,reach}=me;
    return {online,xp,rating,level,species,scale,reach,seq,losses,paused,role:liveRole(),piranhas:nightPacks.inspect(),
      hp:healthOf(me),maxHp:me.maxHp??null,respawnIn:Math.max(0,(visiting.respawnAt-now())*.001),
      players:visible(players),prey:visible(prey),targetId:focused?.id??null,targetIsPlayer:!!focused&&!focused.npc,
      canBite:ready(visiting,now())&&!losses&&!!focused&&focused.inReach,
      strike:visiting.attack?{age:visiting.attack.age,travel:visiting.attack.travel,
        held:visiting.attack.held,target:visiting.attack.target.id}:null,
      meal:caught.map(e=>({age:e.age,scale:e.actor.root.scale.x,initialScale:e.size,id:e.id,player:!e.npc})),
      swallowing:caught.length,fallen:fallen.length,unloadedWild:wildQueue.size,jaw:jaw(),nextReady:!!visiting.warm?.actor,
      transforming:visiting.change?{from:visiting.change.from,to:visiting.change.to,
        age:visiting.change.age,swapped:visiting.change.swapped}:null,
      remoteFlows:Array.from(players.values()).filter(e=>e.change).length,networkMotion:poseClock.inspect()};
  }
  function serverMoment(run,stamp=now()){
    return poseClock.epoch(stamp)??((run?.serverNow||0)+Math.max(0,stamp-(run?.lastReply||stamp)));
  }
  function activatePuff(){
    const run=visiting,stamp=now();
    if(!run||run.paused||run.losses||run.me.species!==PORCUPINE||healthOf(run.me)===0||run.puffQueued||
      (run.me.puffReadyAt||0)>serverMoment(run,stamp)||readPose().y>-.20)return false;
    run.puffQueued=stamp;
    schedule(run,0);
    return true;
  }
  async function fetchRoster(cursor,controller=new AbortController()){
    const run=visiting;
    if(!run)throw Error("rejoin");
    return request({a:"roster",session:run.session,visit:run.visit,
      ...(cursor?{cursor}:{})},controller);
  }
  return {join,leave,bite,jaw,throat,strikeStep,setView,frame,inspect,moderate,fetchRoster,activatePuff,
    get puff(){
      const run=visiting;
      return run?.me.species===PORCUPINE&&run.me.puffAt>0?
        puffEnvelope((serverMoment(run)-run.me.puffAt)*.001):0;
    },
    get puffWait(){
      const run=visiting;
      if(!run||run.me.species!==PORCUPINE)return 0;
      return Math.max(0,((run.me.puffReadyAt||0)-serverMoment(run))*.001);
    },
    get selfId(){return visiting?.me.id??null;},
    get role(){return liveRole();},
    get respawnIn(){return visiting?Math.max(0,(visiting.respawnAt-now())*.001):0;},
    get protection(){return visiting?Math.max(0,(visiting.protectedUntil-now())*.001):0;},
    get scale(){
      const c=visiting?.change;
      return c&&!c.swapped?c.oldScale:visiting?.me.scale??1;
    },
    get online(){return visiting?.online??0;},
    get busy(){return !!(pending||visiting);}
  };
}
