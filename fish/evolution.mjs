import {EEL,STRIKE_TIME,RELEASE_AT,SWALLOW_TIME,strokeReach,preyRadius,strikeGape,swallowGape,throatPose,easeFeed} from "./feed-animation.mjs?v=33";
import {makeGrowthFlow,FLOW_SECONDS,FORM_CHANGE} from "./growth-fx.mjs?v=32";
import {REEF_BUILD} from "./build.mjs?v=34";

// One public ocean, independent of invite-code sessions. The service owns
// the roster, the catch ledger and the player's stage; none are saved here.
const ENDPOINT="https://stone-cradle-lobbies.zestytern16384.chatgpt.site/api/reef/evolve";
const STAGES=[7,0,3,1,2,11,6,5,10,4,8,9];
const clamp=(n,a,b)=>Math.min(b,Math.max(a,n));
const unit=n=>Math.atan2(Math.sin(n),Math.cos(n));
const mix=(a,b,t)=>a+(b-a)*t;
const damp=(k,dt)=>1-Math.exp(-k*dt);
const validPoint=r=>r&&[r.x,r.y,r.z].every(Number.isFinite)&&
  Math.abs(r.x)<=1000000&&Math.abs(r.z)<=1000000&&Math.abs(r.y)<=320;
const validFish=r=>validPoint(r)&&Number.isInteger(r.species)&&r.species>=0&&
  r.species<STAGES.length&&Number.isFinite(r.scale)&&r.scale>0&&r.scale<=3;
const validKey=id=>typeof id==="string"&&id.length>0&&id.length<=96||Number.isSafeInteger(id);
const now=()=>performance.now();
const formatRating=new Intl.NumberFormat("ru-RU");
const titles=Object.freeze({creator:"Создатель",admin:"Админ",developer:"Разработчик",player:"Игрок"});
const ratingText=n=>(Number.isSafeInteger(n)&&n>=0?formatRating.format(n):"—")+" MMR";
// Account nicks can be 18 characters, unlike invite-room aliases. Neither an
// account nickname nor a server-issued title is interpreted as HTML.
const accountNick=s=>typeof s==="string"?[...s.replace(/[^\p{L}\p{N}\p{M} ._\-]/gu,"").trim()].slice(0,18).join(""):"";
const subtitle=s=>typeof s==="string"&&Object.hasOwn(titles,s)?s:"";

async function request(data,controller){
  const timer=setTimeout(()=>controller.abort(),data.a==="join"?12500:6500);
  try{
    const response=await fetch(ENDPOINT,{
      method:"POST",credentials:"omit",cache:"no-store",redirect:"error",
      referrerPolicy:"no-referrer",headers:{"Content-Type":"text/plain;charset=UTF-8"},
      body:JSON.stringify({...data,build:REEF_BUILD}),signal:controller.signal
    });
    const result=await response.json();
    if(!response.ok||result?.error){
      if(data.a==="moderate"){
        const reason=result?.error;
        throw Error(["forbidden","moderated","player_left","rate","session","version"].includes(reason)?reason:
          response.status===401?"session":response.status===403?"forbidden":response.status===429?"rate":"network");
      }
      if(response.status===401||response.status===403)throw Error("session");
      throw Error(["session","rejoin","replaced","version","full","moderated"].includes(result?.error)?result.error:"network");
    }
    if(data.a==="moderate"){
      if(result?.ok===true)return {ok:true};
      throw Error("network");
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
function depart(session,visit){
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
    .evo-nick[data-title]{border-color:var(--title-ink,#b0e6e26b)}
    :is(.evo-nick-title,#evoSelfTitle){color:var(--title-ink,#aad7d3)}
    #evoHud .evo-row{align-items:flex-start}
    #evoIdentity{min-width:0;display:grid;grid-template-columns:minmax(0,1fr);justify-items:end;text-align:right;row-gap:1px}
    #evoSelfNick{font-size:11px;font-weight:650;color:#ecfcf7}
    #evoXP{flex:none;white-space:nowrap}
    #evoGuide{padding:4px 8px;gap:5px;color:#fff0cc;background:#081f31b8;border:1px solid #ffedb863}
    #evoGuide .icon{color:#ffdf9f;width:14px;height:14px;stroke-width:2.4}
    #evoGuide[data-ready]{background:#073b37e8;color:#f1fff3;border-color:#96f7c8}
    #evoGuide[data-ready] .icon{color:#92fdc3}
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
  guide.innerHTML='<svg class="icon evo-direction" viewBox="0 0 16 16"><path d="m6.2 4 4 4-4 4"/></svg><span class="evo-value"></span><span class="evo-xp-unit" hidden>XP</span>';
  const [guideDirection,guideValue,guideUnit]=guide.children;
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
    guide.toggleAttribute("data-ready",showXP);
    guideDirection.style.transform="rotate("+angle.toFixed(3)+"rad)";
    guideUnit.hidden=!showXP;
    const text=showXP?"+"+target.value:(target.distance<10?target.distance.toFixed(1).replace(".",","):Math.round(target.distance))+" м";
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
                               onCatch,onDisconnect,onStrikeStep,clearPulse,onRemotePulse=()=>{},onClock}){
  const display=makeDisplay(species),v=()=>new T.Vector3();
  const players=new Map(),prey=new Map(),caught=[],alive=new Map();
  const projectedTags=[],tagBoxes=[],tagLanes=[0,-.4,.4,-.82,.82];
  let tagViewportW=0,tagViewportH=0,tagHud=null;
  if(typeof ResizeObserver==="function")new ResizeObserver(()=>{tagHud=null;}).observe(display.panel);
  // Reuse the complete swimmer, with its cached uniforms and WebGL material.
  // The captured body remains checked out until its tail clears the lips.
  const schools=STAGES.map(()=>[]);
  const targetPos=v(),oldPos=v(),from=v(),aim=v(),delta=v(),projected=v(),mouth=v();
  const lipTarget=v(),preyAxis=v(),hunterAxis=v(),bone=v(),curl=new T.Quaternion(),angles=new T.Euler(0,0,0,"YXZ");
  const lipPoint=v();
  const world=new T.Group();
  world.name="Эволюция · общий океан";scene.add(world);
  const flow=makeGrowthFlow(T,world,scene,renderer,camera);
  let visiting=null,pending=null,focused=null,phase=0;

  function retire(entry,retain=true){
    if(entry.warm)cancelWarm(entry);
    flow.end(entry.change);entry.change=null;
    if(entry.actor){
      entry.actor.showUntilMouth?.();
      entry.actor.root.removeFromParent();
      if(retain&&entry.npc&&schools[entry.species].length<4){
        schools[entry.species].push(entry);
        return;
      }
      entry.actor.dispose?.();
      entry.actor=null;
    }
    entry.label?.remove();
  }
  function removeAll(){
    for(const group of [players,prey]){
      group.forEach(e=>retire(e,false));group.clear();
    }
    for(const entry of caught)retire(entry,false);
    for(const pool of schools){for(const e of pool)retire(e,false);pool.length=0;}
    caught.length=0;focused=null;alive.clear();flow.reset();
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
  function spawnEntry(r,npc,stamp,yaw,pitch){
    let e=npc?schools[r.species].pop():null;
    if(!e){
      const actor=(npc?makeSchoolFish:makeFish)(T,r.species);
      e={actor,species:r.species,base:actor.root.scale.x,npc,at:v(),velocity:v(),state:{},
        label:npc?null:display.tag(),phase:(phase++*.618%1)*5.5};
      if(npc){
        e.origin=v();e.tilt=new T.Quaternion();
        e.checkEye=v();e.checkEnd=v();
      }
    }
    const root=e.actor.root;
    e.id=r.id;e.at.set(r.x,r.y,r.z);e.velocity.setScalar(0);
    e.stamp=stamp;e.scale=r.scale;e.speed=e.turn=0;e.yaw=yaw;e.pitch=pitch;
    e.interval=.25;e.startle=0;e.checkAt=-Infinity;e.biteAge=2;e.gain=0;
    root.position.copy(e.at);root.rotation.set(-pitch,yaw,0,"YXZ");
    root.scale.setScalar(e.base*r.scale);world.add(root);
    return e;
  }
  function syncActors(group,rows,stamp,me){
    const npc=group===prey;
    alive.clear();
    for(let i=0,n=Math.min(rows.length,npc?32:48);i<n;i++){
      const r=rows[i];
      if(!validFish(r)||!validKey(r.id)||alive.has(r.id)||(!npc&&r.id===me.id))continue;
      if(npc&&![0,1,2,3,7].includes(r.species))continue;
      // The service sees beyond the ocean's fog. Don't allocate a distant rig.
      const distance=Math.hypot(r.x-me.x,r.y-me.y,r.z-me.z);
      if(distance>(group.has(r.id)?98:86))continue;
      alive.set(r.id,r);
    }
    // Return vanished slots BEFORE renting for the new snapshot.
    for(const [id,e] of group)if(!alive.has(id)){
      retire(e);group.delete(id);
    }
    for(const [id,r] of alive){
      let entry=group.get(id);
      if(npc&&entry&&entry.species!==r.species){retire(entry);entry=null;}
      const yaw=Number.isFinite(r.yaw)?unit(r.yaw):0,pitch=Number.isFinite(r.pitch)?clamp(r.pitch,-1.57,1.57):0;
      if(!entry){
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
        const interval=clamp((stamp-entry.stamp)*.001,.04,3);
        delta.set(r.x,r.y,r.z).sub(entry.at);
        if(interval>=2||delta.length()>(npc?3:10)+interval*(npc?5:32)){
          // A new spawn must not race through the ocean from the old one.
          entry.actor.root.position.set(r.x,r.y,r.z);entry.velocity.setScalar(0);
        }else{
          delta.divideScalar(interval).clampLength(0,npc?4.2:26);
          // Catch replies may arrive just after a tick. Do not amplify the
          // short inter-packet interval into a one-frame speed spike.
          entry.velocity.lerp(delta,delta.lengthSq()<.007?1:damp(npc?6.8:8.5,interval));
        }
        entry.at.set(r.x,r.y,r.z);entry.stamp=stamp;
        entry.interval=mix(entry.interval,interval,.44);
        entry.yaw=yaw;entry.pitch=pitch;entry.scale=r.scale;
      }
      if(!npc)display.updateTag(entry,r);
      if(!npc)entry.role=r.role==="admin"?"admin":"player";
      if(!npc&&Number.isSafeInteger(r.bite)&&r.bite!==entry.bite){
        entry.bite=r.bite;entry.biteAge=0;
      }
      if(!npc&&r.species===11&&Number.isSafeInteger(r.pulse)&&r.pulse!==entry.pulse){
        entry.pulse=r.pulse;entry.pulseAt=stamp;
        onRemotePulse({x:r.x,y:r.y,z:r.z},r.scale,yaw,pitch);
      }
      entry.value=Number.isFinite(r.value)?r.value:6;
      entry.clear=!npc||openWater(r.x,r.y,r.z);
      entry.actor.root.visible=entry.clear;
    }
  }
  function animateActor(entry,dt,t,stamp){
    if(!entry.clear)return;
    const lock=entry.npc&&visiting.attack?.held&&visiting.attack.target===entry?visiting.attack:null;
    if(lock){
      poseMeal(entry,Math.min(.20,lock.heldAge),t,dt,false);
      return;
    }
    if(entry.change)advanceRemote(entry,dt);
    const {actor,npc,at,velocity,state}=entry,r=actor.root;
    const age=Math.max(0,(stamp-entry.stamp)*.001);
    const predict=Math.min(age+.035,clamp(entry.interval*.88,.12,.31));
    targetPos.copy(at).addScaledVector(velocity,predict);
    oldPos.copy(r.position);
    r.position.lerp(targetPos,damp(npc?16:11,dt));
    const diff=unit(entry.yaw-r.rotation.y),turn=diff*damp(12,dt);
    r.rotation.y+=turn;
    entry.turn=mix(entry.turn,clamp(turn/Math.max(.005,dt),-2.6,2.6),damp(8,dt));
    entry.startle=Math.max(0,entry.startle-dt);
    const flinch=entry.startle>0?Math.sin(Math.PI*entry.startle/.32):0;
    r.rotation.z=-.13*entry.turn+flinch*.28;
    r.rotation.x=mix(r.rotation.x,-entry.pitch,damp(12,dt));
    const scale=entry.change&&!entry.change.swapped?entry.change.oldScale:entry.scale;
    r.scale.setScalar(mix(r.scale.x,entry.base*scale,damp(6,dt)));
    entry.speed=mix(entry.speed,clamp(oldPos.distanceTo(r.position)/Math.max(.005,dt),0,npc?4:25),damp(9,dt));
    state.pitch=-r.rotation.x;state.turn=entry.turn+flinch*.93;state.outOfWater=r.position.y>.1;
    state.reverse=entry.species===11&&(velocity.x*Math.sin(entry.yaw)+velocity.z*Math.cos(entry.yaw)<-.12);
    state.charge=entry.species===11&&Number.isFinite(entry.pulseAt)?clamp(1-(stamp-entry.pulseAt)/400,0,1):0;
    state.bite=swallowGape(entry.biteAge);state.throat=throatPose(entry.biteAge);
    state.feeding=entry.biteAge<SWALLOW_TIME;entry.biteAge+=dt;
    actor.update(dt,Math.max(npc?.36:0,entry.speed)+flinch*1.35,t+entry.phase,state);
    if(entry.change)flow.draw(entry.change,r);
  }

  function jaw(){
    const run=visiting;
    if(!run)return 0;
    if(run.gulpAge<SWALLOW_TIME)return mix(run.gapeAtAck,swallowGape(run.gulpAge),easeFeed(0,.105,run.gulpAge));
    if(run.attack)return strikeGape(run.attack.age,run.attack.held?run.attack.heldAge:undefined);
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
    const along=clamp(bone.copy(mouth).sub(r.position).dot(preyAxis),-.15*L,.33*L);
    return lipTarget.copy(r.position).addScaledVector(preyAxis,along);
  }
  function beginGrip(e,point){
    const r=e.actor.root,hunter=readActor?.()?.root;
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
    if(prey.get(e.id)!==e||!e.clear){rejectStrike(run,"Добыча ускользнула");return;}
    readMouth(mouth);
    const d=mouth.distanceTo(strikePoint(e));
    const reach=preyRadius(targetLength(e),a.body);
    if(d>reach*.62&&a.age<=STRIKE_TIME){
      // Finish the short closing stroke even at the visual edge of the
      // jaw; don't stop at a larger broad-phase detection radius.
      const rhythm=easeFeed(0,.075,a.age)*(1-easeFeed(.345,STRIKE_TIME,a.age));
      a.travel+=onStrikeStep?.(lipTarget,Math.min(a.limit-a.travel,Math.max(0,d-reach*.60)),rhythm,dt)??0;
      readMouth(mouth);
      strikePoint(e);
    }
    const r=readActor?.()?.root;
    if(mouth.distanceToSquared(lipTarget)<=reach*reach&&a.age>.057&&
       (!r||hunterAxis.set(0,0,1).applyQuaternion(r.quaternion).dot(bone.copy(lipTarget).sub(r.position))>0)&&
       // A thin line between lips and prey, not a second collision hull.
       openWater((mouth.x+lipTarget.x)*.5,(mouth.y+lipTarget.y)*.5,(mouth.z+lipTarget.z)*.5,.006,.012)){
      beginGrip(e,lipTarget);e.hunterLength=a.body;a.held=true;a.heldAge=0;
      const stamp=now();run.readyAt=stamp+580;run.queued={id:e.id,time:stamp};
      schedule(run,0);
    }else if(a.age>=STRIKE_TIME){rejectStrike(run,"Добыча увернулась. Подплыви ближе");}
  }
  function capture(entry,gain){
    const run=visiting,a=run.attack;
    run.gapeAtAck=jaw();run.attack=null;run.gulpAge=0;
    if(!entry){onCatch(gain);return;}
    prey.delete(entry.id);
    if(entry===focused)focused=null;
    const r=entry.actor.root;
    readMouth(mouth);
    const length=targetLength(entry),L=strikeLength(run),reach=preyRadius(length,L);
    const held=a?.target===entry&&a.held;
    if(!entry.clear||(!held&&mouth.distanceToSquared(strikePoint(entry))>reach*reach)){
      // A very long reply or a ranged electric hit can succeed after the
      // eater has passed the target. Don't vacuum a distant prey into it.
      retire(entry);onCatch(gain);return;
    }
    if(!held)beginGrip(entry,lipTarget);
    else{
      // Continue directly from the predicted grip; the ACK never restarts
      // the prey's catch pose or yanks it from its last rendered position.
      entry.origin.copy(r.position);entry.tilt.copy(r.quaternion);
    }
    entry.heldAge=held?a.heldAge:0;
    entry.age=0;entry.gain=gain;entry.hunterLength=held?a.body:L;
    entry.hunterSpecies=held?a.species:run.me.species;
    caught.push(entry);
  }
  function poseMeal(e,a,t,dt,committed){
    const root=e.actor.root,hunter=readActor?.()?.root;
    if(!hunter)return;
    readMouth(mouth);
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
    const gape=jaw();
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
      const e=caught[i],h=readActor?.()?.root;
      e.age+=dt;
      if(e.age>=RELEASE_AT||!h?.visible){
        if(e.gain>0)onCatch(e.gain);
        retire(e);caught.splice(i,1);continue;
      }
      poseMeal(e,e.age,t,dt,true);
    }
  }
  function selectTarget(pose,confirm=false){
    const stamp=now();
    const run=visiting;
    if(!run||run.losses)return null;
    from.set(pose.x,pose.y,pose.z);
    const a=pose.lookYaw??pose.yaw,b=pose.lookPitch??pose.pitch;
    aim.set(Math.sin(a)*Math.cos(b),Math.sin(b),Math.cos(a)*Math.cos(b));
    const body=strikeLength(run),eel=run.me.species===EEL;
    readMouth(mouth);
    const nose=mouth.distanceTo(from);
    let best=null,score=Infinity;
    for(const entry of prey.values()){
      if(!entry.clear)continue;
      delta.copy(entry.actor.root.position).sub(from);
      const distance=delta.length(),front=aim.dot(delta)/Math.max(.001,distance);
      const limit=eel||!onStrikeStep?run.me.reach:
        Math.min(run.me.reach,nose+strokeReach(body)+.26*targetLength(entry)+.048);
      const inReach=distance<=limit&&(eel||front>-.06);
      if(eel&&inReach&&clearPulse){
        // Re-use very recent, stationary line-of-sight probes for the guide;
        // gameplay always re-checks the exact path on the actual keypress.
        const end=entry.actor.root.position;
        if(confirm||stamp-entry.checkAt>75||entry.checkEye.distanceToSquared(from)>.014||
           entry.checkEnd.distanceToSquared(end)>.014){
          entry.pathClear=clearPulse(from,end);entry.checkAt=stamp;
          entry.checkEye.copy(from);entry.checkEnd.copy(end);
        }
        if(!entry.pathClear)continue;
      }
      entry.distance=distance;entry.inReach=inReach;
      // In reach beats far away. Prefer the reticle, with a small sticky
      // margin so equally near members of a shoal don't flicker on aim.
      const cost=(inReach?0:1000)+distance*(1.25-.64*front)*(entry===focused?.9:1);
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
    for(const group of [players,prey])for(const entry of group.values())animateActor(entry,dt,time,stamp);
    if(!visiting.paused){
      visiting.gulpAge+=dt;visiting.releaseAge=Math.max(0,visiting.releaseAge-dt);
      animateCatch(dt,time);
      advanceLocal(visiting,dt);
      labels(stamp);
    }
  }
  function ingest(run,result,action,pose=null,sentAt=null){
    const stamp=now(),me=result.me,old=run.me;
    if(sentAt!==null)onClock?.(result.serverNow,sentAt,stamp);
    if(action==="join"){
      run.visit=me.visit;run.seq=0;
      if(old){
        // Reconnects are replacement snapshots, not another level-up.
        const previous=run.change&&!run.change.swapped?run.change.from:old.species;
        removeAll();
        if(previous!==me.species)onStage?.(me,takeWarm(run,me.species));
        else cancelWarm(run);
      }
      run.change=null;run.queued=null;run.gulpAge=2;
      run.attack=null;run.releaseAge=run.releaseJaw=0;
    }
    run.me=me;run.losses=0;run.lastReply=stamp;
    run.online=Number.isSafeInteger(result.online)?Math.max(1,result.online):result.players.length+1;
    if(action==="bite"&&Number.isFinite(result.gain)&&result.gain>0){
      const eaten=prey.get(result.ate);
      capture(eaten,result.gain);
    }else if(action==="bite")rejectStrike(run,"Добыча ускользнула");
    if(action==="join")warmNext(run);
    else if(old&&me.species!==old.species&&onStage){
      flow.end(run.change);
      run.change=changeForm(old.species,me.species,old.scale,me.scale,true);
      run.change.delay=caught.length?RELEASE_AT-.09:0;
      run.queued=null;
    }
    if(old)onState(me,old,pose);
    syncActors(players,result.players,stamp,me);
    syncActors(prey,result.prey,stamp,me);
    display.progress(me,run.online,false);
  }
  function schedule(run,delay){
    if(visiting!==run||run.inFlight)return;
    clearTimeout(run.timer);
    run.timer=setTimeout(()=>pump(run),Math.max(0,delay));
  }
  async function pump(run){
    if(run!==visiting||run.inFlight)return;
    const stamp=now();
    const queued=run.queued;run.queued=null;
    const pose=readPose();
    const action=run.rejoin?"join":!run.paused&&queued&&stamp-queued.time<900?"bite":"tick";
    const payload={a:action,session:run.session};
    if(action!=="join"){
      const {x,y,z,yaw,pitch,speed}=pose;
      Object.assign(payload,{x,y,z,yaw:unit(yaw),pitch,speed:run.paused?0:speed,visit:run.visit,seq:++run.seq});
      if(action==="bite")payload.preyId=queued.id;
    }
    const ctrl=run.inFlight=new AbortController();
    run.claiming=action==="bite";
    try{
      const result=await request(payload,ctrl);
      if(visiting!==run){
        if(action==="join")depart(payload.session,result.me.visit);
        return;
      }
      run.rejoin=false;
      ingest(run,result,action,action==="join"?null:pose,stamp);
    }catch(e){
      if(visiting!==run)return;
      const code=e?.message;
      if(["session","version","full","replaced","moderated"].includes(code)){onDisconnect(code);return;}
      if(code==="rejoin"&&!run.rejoin)run.rejoin=true;
      else if(++run.losses>=6||stamp-run.lastReply>32000){
        onDisconnect("network");return;
      }
      run.queued=null;
      if(run.attack)rejectStrike(run,"",false);
      display.progress(run.me,run.online,true);
    }finally{
      run.inFlight=null;run.claiming=false;
      if(visiting===run){
        // Only one request in flight. Missed frames or a slow link cannot
        // produce a burst of old positions behind the newest one.
        const cadence=run.losses?Math.min(4200,360*2**run.losses):
          run.rejoin||run.queued?0:run.paused||document.hidden?1650:250;
        schedule(run,Math.max(run.losses?350:12,cadence-(now()-stamp)));
      }
    }
  }
  async function join(session){
    if(!session||pending||visiting)return false;
    const ctrl=pending=new AbortController();
    try{
      display.pending.showModal();
      flow.warm();
      const sentAt=now();
      const result=await request({a:"join",session},ctrl);
      if(ctrl!==pending||ctrl.signal.aborted){depart(session,result.me.visit);return false;}
      const run=visiting={session,seq:0,readyAt:0,losses:0,paused:false};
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
    return !run.paused&&stamp>=run.readyAt&&!run.queued&&!run.attack&&!run.claiming&&
      run.gulpAge>=SWALLOW_TIME&&(!run.change||run.change.swapped);
  }
  function bite(){
    const run=visiting,stamp=now();
    if(!run||!ready(run,stamp))return;
    if(run.losses||stamp-run.lastReply>5500){
      ui.actionFeedback("Восстанавливаем связь…",1000);return;
    }
    const target=selectTarget(readPose(),true);
    if(!target?.inReach){ui.actionFeedback("Подплыви ближе к добыче",720);return;}
    target.startle=.32;
    if(run.me.species===EEL||!onStrikeStep){
      run.readyAt=stamp+(run.me.species===EEL?2800:580);
      run.queued={id:target.id,time:stamp};
      schedule(run,0);
      if(run.me.species===EEL)return target.actor.root.position.clone();
    }else{
      const body=strikeLength(run);
      run.attack={target,age:0,travel:0,held:false,body,species:run.me.species,limit:strokeReach(body)};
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
  async function moderate(target){
    const run=visiting;
    // The roster and role are taken from the current authenticated snapshot.
    // Server verifies both again; the client cannot assign any privileges.
    if(!run||liveRole()!=="admin")return {error:"forbidden"};
    if(run.moderating)return {error:"rate"};
    const entry=typeof target==="string"&&/^[0-9a-f]{16}$/.test(target)?players.get(target):null;
    if(!entry?.actor.root.visible||entry.role==="admin")return {error:"player_left"};
    const ctrl=run.moderating=new AbortController();
    try{return await request({a:"moderate",session:run.session,target},ctrl);}
    catch(err){return {error:err.message};}
    finally{if(run.moderating===ctrl)run.moderating=null;}
  }
  function leave(){
    if(pending){pending.abort();pending=null;display.pending.close();}
    const run=visiting;
    if(!run)return;
    visiting=null;
    clearTimeout(run.timer);run.inFlight?.abort();run.moderating?.abort();cancelWarm(run);
    depart(run.session,run.visit);
    removeAll();display.active(false);
  }
  display.pending.addEventListener("cancel",()=>pending?.abort());
  function inspect(){
    if(!visiting)return null;
    const {online,me,losses,seq,paused}=visiting;
    const visible=group=>Array.from(group.values()).filter(e=>e.actor.root.visible).map(e=>{
      const {x,y,z}=e.actor.root.position;
      return {id:e.id,x,y,z,species:e.species,scale:e.scale,...(e.npc?{value:e.value}:{
        nick:e.nick??e.label.textContent,rating:e.rating??null,role:e.role??"player"})};
    });
    const {xp,rating,level,species,scale,reach}=me;
    return {online,xp,rating,level,species,scale,reach,seq,losses,paused,role:liveRole(),
      players:visible(players),prey:visible(prey),targetId:focused?.id??null,
      canBite:ready(visiting,now())&&!losses&&!!focused&&focused.inReach,
      strike:visiting.attack?{age:visiting.attack.age,travel:visiting.attack.travel,
        held:visiting.attack.held,target:visiting.attack.target.id}:null,
      meal:caught.map(e=>({age:e.age,scale:e.actor.root.scale.x,initialScale:e.size,id:e.id})),
      swallowing:caught.length,jaw:jaw(),nextReady:!!visiting.warm?.actor,
      transforming:visiting.change?{from:visiting.change.from,to:visiting.change.to,
        age:visiting.change.age,swapped:visiting.change.swapped}:null,
      remoteFlows:Array.from(players.values()).filter(e=>e.change).length};
  }
  return {join,leave,bite,jaw,throat,strikeStep,setView,frame,inspect,moderate,
    get role(){return liveRole();},
    get scale(){
      const c=visiting?.change;
      return c&&!c.swapped?c.oldScale:visiting?.me.scale??1;
    },
    get online(){return visiting?.online??0;},
    get busy(){return !!(pending||visiting);}
  };
}
