import {REEF_BUILD} from "./build.mjs?v=31";
import {cleanNickname} from "./net.mjs?v=31";

// One public ocean, independent of invite-code sessions. The service owns
// the roster, the catch ledger and the player's stage; none are saved here.
const ENDPOINT="https://stone-cradle-lobbies.zestytern16384.chatgpt.site/api/reef/evolve";
const STAGES=[7,0,3,1,2,6,5,10,4,8,9];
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
      if(response.status===401||response.status===403)throw Error("session");
      throw Error(["session","rejoin","replaced","version","full"].includes(result?.error)?result.error:"network");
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
    #evoOnline::before,.evo-nick::before{content:"";display:inline-block;background:#84f8ce;border-radius:50%;width:6px;height:6px;margin-right:4px;vertical-align:middle}
    #evoOnline[data-retry]{color:#ffd09a}#evoOnline[data-retry]::before{background:#ffc779}
    #evoConnecting{position:fixed;inset:0;margin:auto;color:#efffff;background:#052b38;border:1px solid #96eee655;
      padding:22px 26px;border-radius:20px;font-size:16px}
    #evoConnecting::backdrop{background:#011621aa;backdrop-filter:blur(5px)}
    #evoConnecting >div{display:flex;align-items:center;gap:10px}
    #evoConnecting progress{width:100%;height:5px;accent-color:#9cf6df;display:block;margin-top:16px}
    #evoGuide,.evo-nick{position:absolute;top:0;left:0;display:flex;align-items:center;justify-content:center;
      font-size:11.5px;font-weight:600;border-radius:24px;white-space:nowrap;line-height:1.2;will-change:transform;pointer-events:none}
    .evo-nick{color:#ecfffc;background:#022337c7;border:1px solid #adf1e34d;gap:4px;padding:3px 9px;max-width:158px}
    .evo-nick span{overflow:hidden;text-overflow:ellipsis;max-width:130px}
    #evoGuide{padding:4px 8px;gap:5px;color:#fff0cc;background:#081f31b8;border:1px solid #ffedb863}
    #evoGuide .icon{color:#ffdf9f;width:14px;height:14px;stroke-width:2.4}
    #evoGuide[data-ready]{background:#073b37e8;color:#f1fff3;border-color:#96f7c8}
    #evoGuide[data-ready] .icon{color:#92fdc3}
    body[data-evolution] #biteBtn[data-ready]{background:#145a4eab;border-color:#9cfec8;color:#c5ffdb}
    body[data-evolution] #reefActionHint{max-width:38vw;white-space:normal;text-align:center}
    @media(max-width:590px),(max-height:520px){
      #evoHud{left:max(10px,env(safe-area-inset-left));top:max(10px,env(safe-area-inset-top));padding:7px 9px 8px;font-size:11px;width:min(224px,calc(100vw - 90px))}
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
    <div class="evo-row"><span id="evoXP"></span><span id="evoRating"></span></div>
    <div id="evoBar" role="progressbar" aria-label="Опыт до следующего вида"><div id="evoFill"></div></div>
    <div id="evoNext"></div>`;
  const guide=document.createElement("div");
  guide.id="evoGuide";guide.hidden=true;guide.setAttribute("aria-hidden","true");
  guide.innerHTML='<svg class="icon"><use href="#next"/></svg><span></span>';
  const pending=document.createElement("dialog");
  pending.id="evoConnecting";
  pending.innerHTML='<div role="status"><svg class="icon" aria-hidden="true"><use href="#fish"/></svg>Входим в общий океан…</div><progress aria-label="Подключение"></progress>';
  hud.append(guide,panel);document.body.append(pending);
  const $=id=>document.getElementById(id);
  const button=$("biteBtn"),bar=$("evoBar");
  const put=(id,value)=>{if($(id).textContent!==String(value))$(id).textContent=value;};
  let previous=-1,previousLevel=-1;
  function progress(me,online,lost){
    put("evoOnline",lost?"Нет связи":"В сети: "+online);
    $("evoOnline").toggleAttribute("data-retry",lost);
    if(me.xp===previous&&me.level===previousLevel)return;
    previous=me.xp;previousLevel=me.level;
    put("evoSpecies",species[me.species].name);
    put("evoLevel",me.level);
    $("evoLevel").setAttribute("aria-label","Уровень "+me.level);
    put("evoXP",me.xp+(me.nextXp!=null?" / "+me.nextXp:"")+" XP");
    put("evoRating",me.rating+" MMR");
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
      button.removeAttribute("data-ready");
    }
  }
  function mark(target,ready,x,y,angle){
    button.toggleAttribute("data-ready",!!ready);
    guide.hidden=!target;
    if(!target)return;
    guide.toggleAttribute("data-ready",ready);
    guide.firstChild.style.transform="rotate("+angle.toFixed(3)+"rad)";
    const text=ready?"+"+target.value+" XP":(target.distance<10?target.distance.toFixed(1).replace(".",","):Math.round(target.distance))+" м";
    if(guide.lastChild.textContent!==text)guide.lastChild.textContent=text;
    guide.style.transform="translate3d("+x.toFixed(1)+"px,"+y.toFixed(1)+"px,0) translate(-50%,-50%)";
  }
  function tag(name){
    const tag=document.createElement("div"),caption=document.createElement("span");
    caption.textContent=cleanNickname(name)||"Игрок";tag.className="evo-nick";
    tag.hidden=true;tag.append(caption);hud.prepend(tag);
    return tag;
  }
  return {active,progress,mark,tag,pending};
}

// Render snapshots with a bounded prediction window. Bodies continue to
// undulate between packets; no local death/level is ever decided by a mesh.
export function makeEvolution({T,scene,camera,species,makeFish,makeSchoolFish,ui,readPose,
                               readMouth,openWater,onState,onCatch,onDisconnect}){
  const display=makeDisplay(species),v=()=>new T.Vector3();
  const players=new Map(),prey=new Map(),caught=[];
  const targetPos=v(),oldPos=v(),from=v(),aim=v(),delta=v(),projected=v(),mouth=v();
  const world=new T.Group();
  world.name="Эволюция · общий океан";scene.add(world);
  let visiting=null,pending=null,focused=null,phase=0;

  function retire(entry){
    if(entry.actor){
      entry.actor.root.removeFromParent();
      entry.actor.dispose?.();
      entry.actor=null;
    }
    entry.label?.remove();
  }
  function removeAll(){
    for(const group of [players,prey]){
      group.forEach(retire);group.clear();
    }
    for(const entry of caught)retire(entry);
    caught.length=0;focused=null;
  }
  function syncActors(group,rows,stamp,me){
    const npc=group===prey,alive=new Set();
    for(const r of rows.slice(0,npc?32:48)){
      if(!validFish(r)||!validKey(r.id)||alive.has(r.id)||(!npc&&r.id===me.id))continue;
      if(npc&&![0,1,2,3,7].includes(r.species))continue;
      // The room reports players in a wider radius than the ocean's fog.
      // Don't allocate a costly hero rig until it can be seen.
      const distance=Math.hypot(r.x-me.x,r.y-me.y,r.z-me.z);
      let entry=group.get(r.id);
      if(distance>(entry?98:86))continue;
      alive.add(r.id);
      if(entry&&entry.species!==r.species){retire(entry);entry=null;}
      const yaw=Number.isFinite(r.yaw)?unit(r.yaw):0,pitch=Number.isFinite(r.pitch)?clamp(r.pitch,-1.57,1.57):0;
      if(!entry){
        const actor=(npc?makeSchoolFish:makeFish)(T,r.species);
        const root=actor.root;
        root.position.set(r.x,r.y,r.z);
        root.rotation.set(-pitch,yaw,0,"YXZ");
        const base=root.scale.x;
        root.scale.setScalar(base*r.scale);
        world.add(root);
        entry={actor,species:r.species,id:r.id,base,npc,at:v().copy(root.position),velocity:v(),
          label:npc?null:display.tag(r.nick),phase:(phase++*.618%1)*5.5,
          stamp,scale:r.scale,speed:0,turn:0,yaw,pitch,interval:.25};
        group.set(r.id,entry);
      }else{
        const interval=clamp((stamp-entry.stamp)*.001,.04,3);
        delta.set(r.x,r.y,r.z).sub(entry.at);
        if(interval>=2||delta.length()>(npc?3:10)+interval*(npc?5:32)){
          // A new spawn must not race through the ocean from the old one.
          entry.actor.root.position.set(r.x,r.y,r.z);entry.velocity.setScalar(0);
        }else{
          delta.divideScalar(interval).clampLength(0,npc?4.2:26);
          entry.velocity.lerp(delta,delta.lengthSq()<.007?1:.78);
        }
        entry.at.set(r.x,r.y,r.z);entry.stamp=stamp;
        entry.interval=mix(entry.interval,interval,.44);
        entry.yaw=yaw;entry.pitch=pitch;entry.scale=r.scale;
      }
      entry.value=Number.isFinite(r.value)?r.value:10;
      entry.clear=!npc||openWater(r.x,r.y,r.z);
      entry.actor.root.visible=entry.clear;
    }
    for(const [id,entry] of group)if(!alive.has(id)){
      retire(entry);group.delete(id);
    }
  }
  function animateActor(entry,dt,t,stamp){
    const {actor,npc,at,velocity,scale}=entry,r=actor.root;
    if(!entry.clear)return;
    const age=Math.max(0,(stamp-entry.stamp)*.001);
    const predict=Math.min(age+.035,clamp(entry.interval*.88,.12,.31));
    targetPos.copy(at).addScaledVector(velocity,predict);
    oldPos.copy(r.position);
    r.position.lerp(targetPos,damp(npc?16:11,dt));
    const diff=unit(entry.yaw-r.rotation.y),turn=diff*damp(12,dt);
    r.rotation.y+=turn;
    entry.turn=mix(entry.turn,clamp(turn/Math.max(.005,dt),-2.6,2.6),damp(8,dt));
    r.rotation.z=-.13*entry.turn;
    r.rotation.x=mix(r.rotation.x,-entry.pitch,damp(12,dt));
    r.scale.setScalar(mix(r.scale.x,entry.base*scale,damp(6,dt)));
    entry.speed=mix(entry.speed,clamp(oldPos.distanceTo(r.position)/Math.max(.005,dt),0,npc?4:25),damp(9,dt));
    actor.update(dt,Math.max(npc?.36:0,entry.speed),t+entry.phase,{
      pitch:-r.rotation.x,turn:entry.turn,outOfWater:r.position.y>.1
    });
  }
  function capture(entry){
    if(!entry)return;
    prey.delete(entry.id);
    entry.origin=entry.actor.root.position.clone();
    entry.age=0;
    caught.push(entry);
  }
  function animateCatch(dt,t){
    if(!caught.length)return;
    readMouth(mouth);
    for(let i=caught.length-1;i>=0;i--){
      const e=caught[i],r=e.actor.root;
      e.age+=dt;
      const f=clamp(e.age/.31,0,1);
      if(f>=1||mouth.distanceToSquared(e.origin)>85){
        retire(e);caught.splice(i,1);continue;
      }
      r.position.lerpVectors(e.origin,mouth,1-(1-f)**3);
      r.scale.setScalar(e.base*e.scale*(1-f*f));
      e.actor.update(dt,1.4,t+e.phase,{turn:.3,pitch:0});
    }
  }
  function selectTarget(pose){
    const run=visiting;
    if(!run||run.losses)return null;
    from.set(pose.x,pose.y,pose.z);
    const a=pose.lookYaw??pose.yaw,b=pose.lookPitch??pose.pitch;
    aim.set(Math.sin(a)*Math.cos(b),Math.sin(b),Math.cos(a)*Math.cos(b));
    let best=null,score=Infinity;
    for(const entry of prey.values()){
      if(!entry.clear)continue;
      delta.copy(entry.actor.root.position).sub(from);
      const distance=delta.length(),front=aim.dot(delta)/Math.max(.001,distance);
      entry.distance=distance;
      // In reach beats far away. Prefer the reticle, with a small sticky
      // margin so equally near members of a shoal don't flicker on aim.
      const cost=(distance>run.me.reach?1000:0)+distance*(1.25-.64*front)*(entry===focused?.9:1);
      if(cost<score){best=entry;score=cost;}
    }
    return best;
  }
  function labels(stamp){
    const run=visiting;
    const w=innerWidth,h=innerHeight;
    camera.updateMatrixWorld();
    for(const entry of players.values()){
      const r=entry.actor.root;
      projected.copy(r.position);
      const d=camera.position.distanceTo(projected);
      projected.y+=.07+species[entry.species].length*entry.scale*.22;
      projected.project(camera);
      const x=(1+projected.x)*w*.5,y=(1-projected.y)*h*.5-10;
      const hidden=d>66||projected.z>1||projected.z<-1||x<24||x>w-24||y<20||y>h-8;
      entry.label.hidden=hidden;
      if(!hidden){
        entry.label.style.transform="translate3d("+clamp(x,72,w-72).toFixed(1)+"px,"+y.toFixed(1)+"px,0) translate(-50%,-100%)";
        entry.label.style.opacity=clamp((66-d)*.045,0,1).toFixed(2);
      }
    }
    focused=selectTarget(readPose());
    if(!focused){display.mark(null,false);return;}
    projected.copy(focused.actor.root.position).applyMatrix4(camera.matrixWorldInverse);
    const behind=projected.z>=-.001;
    projected.z=-Math.max(.001,Math.abs(projected.z));projected.applyMatrix4(camera.projectionMatrix);
    let dx=projected.x*w/2,dy=-projected.y*h/2;
    if(behind){
      if(Math.abs(dx)+Math.abs(dy)<1)dx=1;
      // Give a stable left/right cue even when the target is directly aft.
      const len=Math.max(w,h)*2/Math.max(.001,Math.hypot(dx,dy));dx*=len;dy*=len;
    }
    const ratio=Math.max(1,Math.abs(dx)/Math.max(45,w*.5-52),Math.abs(dy)/Math.max(45,h*.5-70));
    const edge=ratio>1;
    if(edge){dx/=ratio;dy/=ratio;}
    const angle=edge?Math.atan2(dy,dx):Math.PI/2;
    let x=w/2+dx,y=h/2+dy-(edge?0:clamp(.028*h+14,24,46));
    if(y<Math.min(158,h*.4)&&x<Math.min(326,w*.6))y=Math.min(158,h*.4);
    display.mark(focused,focused.distance<=run.me.reach&&stamp>=run.readyAt,x,Math.max(28,y),angle);
  }
  function frame(dt,time){
    if(!visiting)return;
    const stamp=now();
    for(const group of [players,prey])for(const entry of group.values())animateActor(entry,dt,time,stamp);
    animateCatch(dt,time);
    if(!visiting.paused)labels(stamp);
  }
  function ingest(run,result,action,pose=null){
    const stamp=now(),me=result.me,old=run.me;
    if(action==="join"){
      run.visit=me.visit;run.seq=0;
      if(old)removeAll();
    }
    run.me=me;run.losses=0;run.lastReply=stamp;
    run.online=Number.isSafeInteger(result.online)?Math.max(1,result.online):result.players.length+1;
    if(action==="bite"&&Number.isFinite(result.gain)&&result.gain>0){
      const eaten=prey.get(result.ate);
      capture(eaten);
      onCatch(result.gain);
    }else if(action==="bite"&&!run.paused)ui.actionFeedback("Добыча ускользнула",840);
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
    try{
      const result=await request(payload,ctrl);
      if(visiting!==run){
        if(action==="join")depart(payload.session,result.me.visit);
        return;
      }
      run.rejoin=false;
      ingest(run,result,action,action==="join"?null:pose);
    }catch(e){
      if(visiting!==run)return;
      const code=e?.message;
      if(["session","version","full","replaced"].includes(code)){onDisconnect(code);return;}
      if(code==="rejoin"&&!run.rejoin)run.rejoin=true;
      else if(++run.losses>=6||stamp-run.lastReply>32000){
        onDisconnect("network");return;
      }
      run.queued=null;
      display.progress(run.me,run.online,true);
    }finally{
      run.inFlight=null;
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
      const result=await request({a:"join",session},ctrl);
      if(ctrl!==pending||ctrl.signal.aborted){depart(session,result.me.visit);return false;}
      const run=visiting={session,seq:0,readyAt:0,losses:0,paused:false};
      display.active(true);
      ingest(run,result,"join");
      schedule(run,200);
      return run.me;
    }catch(error){
      if(visiting)leave();
      if(["session","version","full"].includes(error?.message))throw error;
      return false;
    }finally{
      if(pending===ctrl){
        pending=null;display.pending.close();
      }
    }
  }
  function bite(){
    const run=visiting,stamp=now();
    if(!run||run.paused||stamp<run.readyAt||run.queued)return;
    if(run.losses||stamp-run.lastReply>5500){
      ui.actionFeedback("Восстанавливаем связь…",1000);return;
    }
    const target=selectTarget(readPose());
    if(!target||target.distance>run.me.reach){ui.actionFeedback("Подплыви ближе к добыче",720);return;}
    run.readyAt=stamp+580;
    run.queued={id:target.id,time:stamp};
    schedule(run,0);
  }
  function setView(view){
    if(!visiting)return;
    visiting.paused=view!=="play";
    if(visiting.paused)visiting.queued=null;
    else schedule(visiting,0);
  }
  function leave(){
    if(pending){pending.abort();pending=null;display.pending.close();}
    const run=visiting;
    if(!run)return;
    visiting=null;
    clearTimeout(run.timer);run.inFlight?.abort();
    depart(run.session,run.visit);
    removeAll();display.active(false);
  }
  display.pending.addEventListener("cancel",()=>pending?.abort());
  function inspect(){
    if(!visiting)return null;
    const {online,me,losses,seq,paused}=visiting;
    const visible=group=>Array.from(group.values()).filter(e=>e.actor.root.visible).map(e=>{
      const {x,y,z}=e.actor.root.position;
      return {id:e.id,x,y,z,species:e.species,scale:e.scale,...(e.npc?{value:e.value}:{nick:e.label.textContent})};
    });
    const {xp,rating,level,species,scale,reach}=me;
    return {online,xp,rating,level,species,scale,reach,seq,losses,paused,
      players:visible(players),prey:visible(prey),targetId:focused?.id??null,
      canBite:!paused&&!losses&&!!focused&&focused.distance<=reach&&now()>=visiting.readyAt};
  }
  return {join,leave,bite,setView,frame,inspect,
    get scale(){return visiting?.me.scale??1;},
    get online(){return visiting?.online??0;},
    get busy(){return !!(pending||visiting);}
  };
}
