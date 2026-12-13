// The public ocean alone follows this UTC cycle. Independent browser joins,
// reconnects and pauses neither restart the cycle nor accumulate frame drift.
export const DAY_MS=240_000, NIGHT_MS=60_000, CYCLE_MS=DAY_MS+NIGHT_MS;
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const smooth=(a,b,x)=>{
  const u=clamp((x-a)/(b-a),0,1);
  return u*u*(3-2*u);
};

export function cycleLight(epoch,out={}){
  const phase=((epoch%CYCLE_MS)+CYCLE_MS)%CYCLE_MS, seconds=phase/1000;
  // Keep the established gradients and sun path, retiming only the old
  // 120-second night segment onto the new 60-second clock.
  const t=(phase<=DAY_MS?phase:DAY_MS+2*(phase-DAY_MS))/1000;
  const aroundDawn=t>300?t-360:t;
  const sunset=smooth(212,226,t)*(1-smooth(239,257,t));
  const sunrise=smooth(-24,-8,aroundDawn)*(1-smooth(6,24,aroundDawn));
  const night=(t>300||t<24)?1-smooth(-13,12,aroundDawn):smooth(228,252,t);
  out.night=night;
  out.twilight=(1-night)*(sunset+sunrise);
  out.dawn=sunrise>0?1:0;
  out.phase=phase<DAY_MS?"day":"night";
  out.remaining=(phase<DAY_MS?DAY_MS:CYCLE_MS)-phase;
  const rising=aroundDawn>=-13&&aroundDawn<22,setting=t>=220&&t<252;
  out.sky=rising?"sunrise":setting?"sunset":out.phase;
  out.skyRemaining=rising
    ?(seconds>=293.5?CYCLE_MS-phase+22_000:22_000-phase)
    :setting?246_000-phase:out.remaining;
  // A tilted great circle: the sun still travels under the horizon during
  // night, so the visual direction never wraps abruptly at 0:00.
  const angle=Math.PI*(t<=240?t/240:1+(t-240)/120);
  const zenith=Math.sin(angle),east=Math.cos(angle),south=.48*zenith;
  out.sunX=.8*east-.6*south;
  out.sunY=.8772684879784524*zenith;
  out.sunZ=.6*east+.8*south;
  out.position=phase;
  return out;
}

// Shallow NTP-style estimate. The edge samples one server timestamp during
// processing; its most likely instant is halfway between send and receipt.
// A monotonic anchor advances through frame stalls; local UTC is only for
// older/standalone servers without an authoritative clock field.
export function makeOceanClock({time=()=>performance.now(),utc=()=>Date.now()}={}){
  let synced=false,offset=0,target=0,step=0,best=Infinity,bestAt=0;
  const read=stamp=>{
    const dt=Math.max(0,stamp-step);
    // Corrections never run the visual clock backwards during ordinary play.
    offset+=clamp(target-offset,-.12*dt,.12*dt)*(1-Math.exp(-dt/95)+.07);
    step=stamp;
    return stamp+offset;
  };
  function reset(){
    synced=false;best=Infinity;bestAt=0;step=time();offset=target=utc()-step;
  }
  reset();
  function observe(epoch,sent,arrived=time()){
    if(!Number.isSafeInteger(epoch)||epoch<946684800000||epoch>8.6e15||
      !Number.isFinite(sent)||!Number.isFinite(arrived)||sent>arrived)return false;
    const latency=arrived-sent;
    if(latency>2800)return false;
    const proposal=epoch-(sent+arrived)*.5;
    if(!synced){
      offset=target=proposal;step=arrived;synced=true;best=latency;bestAt=arrived;return true;
    }
    if(arrived<bestAt||arrived<step)return false;
    // Forget a good historical RTT after routing changes, but not each spike.
    const adjusted=best+clamp((arrived-bestAt-3500)*.028,0,475);
    if(latency>adjusted+Math.max(28,adjusted*.32))return false;
    read(arrived);
    if(latency<=adjusted){best=latency;bestAt=arrived;}
    // Resume/routing changes can offset the anchor by seconds. Optical
    // smoothing then recovers across that exceptional resync, not per tick.
    if(Math.abs(proposal-offset)>2100){offset=target=proposal;return true;}
    const weight=latency<=best+10?.38:.15;
    target+=(proposal-target)*weight;
    return true;
  }
  return {reset,observe,read:(stamp=time())=>read(Math.max(stamp,step)),get synced(){return synced;}};
}

const style=`
#evoHud #evoClock{display:inline-flex;align-items:center;gap:3px;margin-inline-start:auto;
  white-space:nowrap;font:600 10.5px/1.25 system-ui;font-variant-numeric:tabular-nums;
  color:#ffe7ab;background:#ffd78512;border:1px solid #ffd78542;
  border-radius:20px;padding:2px 5px;box-shadow:inset 0 0 6px #ffd78509}
#evoClock[data-phase=night]{color:#c9d7ff;background:#a2a9f01b;border-color:#acaff15c}
#evoClock[data-sky=sunrise]{color:#ffdbeb;background:#f49bc622;border-color:#ffc1de7a}
#evoClock[data-sky=sunset]{color:#ffdea7;background:#ef771b22;border-color:#ffba7480}
#evoClock .cycleIcon{width:10px;height:10px;flex:none;fill:currentColor}
#evoClock .cycleMoon,#evoClock .cycleHorizon,#evoClock[data-phase=night] .cycleSun{display:none}
#evoClock[data-phase=night] .cycleMoon{display:block}
#evoClock:is([data-sky=sunrise],[data-sky=sunset]) :is(.cycleSun,.cycleMoon){display:none}
#evoClock:is([data-sky=sunrise],[data-sky=sunset]) .cycleHorizon{display:block}
@media(max-width:342px){#evoClock .cycleName{display:none}}
`;
const symbols='<svg class="cycleIcon cycleSun" viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="3.2"/><path d="M8 1v2m0 10v2M1 8h2m10 0h2M3 3l1.4 1.4m7.2 7.2L13 13M13 3l-1.4 1.4m-7.2 7.2L3 13" stroke="currentColor" stroke-width="1.2" stroke-linecap="round"/></svg><svg class="cycleIcon cycleMoon" viewBox="0 0 16 16" aria-hidden="true"><path d="M9 1.2a6.9 6.9 0 1 0 6 10.1 6.1 6.1 0 0 1 -6 -10.1z"/></svg>';
export function makePublicDayCycle(reef){
  const clock=makeOceanClock(),light={};
  let active=false,hud=null,shownPhase="",shownSky="",shownSecond=-1,caption=null,timeLabel=null;
  function attachHUD(){
    const header=document.querySelector("#evoHud header");
    if(!header)return;
    if(!document.getElementById("evoClockStyles")){
      const css=document.createElement("style");css.id="evoClockStyles";css.textContent=style;document.head.append(css);
    }
    hud=document.createElement("span");hud.id="evoClock";hud.setAttribute("role","timer");
    // No live region: don't announce a speech update every second.
    const horizon='<svg class="cycleIcon cycleHorizon" viewBox="0 0 16 16" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="round" d="M1.2 11h13.6M4.15 10.8a3.85 3.85 0 0 1 7.7 0M8 3v2M2.7 5.9l1.2 1.2m9.4-1.2-1.2 1.2M4.5 14h7"/></svg>';
    hud.innerHTML=symbols+horizon+'<span class="cycleName"></span><time></time>';
    caption=hud.querySelector(".cycleName");timeLabel=hud.querySelector("time");
    header.insertBefore(hud,header.lastElementChild);
  }
  function frame(stamp,instant=false){
    if(!active)return;
    cycleLight(clock.read(stamp),light);
    reef.setEvolutionSky?.(light,instant);
    if(!hud)return;
    const left=Math.ceil(light.skyRemaining/1000),phase=light.phase,sky=light.sky;
    if(left===shownSecond&&phase===shownPhase&&sky===shownSky)return;
    const digits=Math.floor(left/60)+":"+String(left%60).padStart(2,"0"),
      tag=sky==="sunrise"?"Рассвет":sky==="sunset"?"Закат":phase==="day"?"День":"Ночь";
    shownSecond=left;shownPhase=phase;shownSky=sky;
    hud.dataset.phase=phase;hud.dataset.sky=sky;caption.textContent=tag;timeLabel.textContent=digits;
    timeLabel.dateTime="PT"+left+"S";
    const moving=sky==="sunrise"||sky==="sunset";
    hud.title=moving?(sky==="sunrise"?"Солнце поднимается":"Солнце уходит за горизонт")+". До конца перехода "+digits
      :(phase==="day"?"Ночь":"День")+" через "+digits;
    hud.setAttribute("aria-label",tag+". "+hud.title);
  }
  function enter(){
    active=true;
    if(!hud)attachHUD();
    frame(performance.now(),true);
  }
  function leave(){
    active=false;clock.reset();shownPhase=shownSky="";shownSecond=-1;
    reef.setEvolutionSky?.(null,true);
  }
  return {enter,leave,frame,onClock:clock.observe,inspect:()=>active?{...light,synced:clock.synced}:null};
}
