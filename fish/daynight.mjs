// The public ocean alone follows this UTC cycle. Independent browser joins,
// reconnects and pauses neither restart the cycle nor accumulate frame drift.
export const DAY_MS=240_000, NIGHT_MS=120_000, CYCLE_MS=DAY_MS+NIGHT_MS;
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const smooth=(a,b,x)=>{
  const u=clamp((x-a)/(b-a),0,1);
  return u*u*(3-2*u);
};

export function cycleLight(epoch,out={}){
  const phase=((epoch%CYCLE_MS)+CYCLE_MS)%CYCLE_MS, t=phase/1000;
  const aroundDawn=t>300?t-360:t;
  const sunset=smooth(218,236,t)*(1-smooth(239,256,t));
  const sunrise=smooth(-20,-4,aroundDawn)*(1-smooth(1,18,aroundDawn));
  const night=t>300?1-smooth(-9,9,aroundDawn)
    :t<20?1-smooth(-9,9,aroundDawn):smooth(234,246,t);
  out.night=night;
  out.twilight=(1-night)*(sunset+sunrise);
  out.dawn=sunrise>0?1:0;
  out.phase=phase<DAY_MS?"day":"night";
  out.remaining=(phase<DAY_MS?DAY_MS:CYCLE_MS)-phase;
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
#evoClock .cycleIcon{width:10px;height:10px;flex:none;fill:currentColor}
#evoClock .cycleMoon,#evoClock[data-phase=night] .cycleSun{display:none}
#evoClock[data-phase=night] .cycleMoon{display:block}
@media(max-width:342px){#evoClock .cycleName{display:none}}
`;
const symbols='<svg class="cycleIcon cycleSun" viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="3.2"/><path d="M8 1v2m0 10v2M1 8h2m10 0h2M3 3l1.4 1.4m7.2 7.2L13 13M13 3l-1.4 1.4m-7.2 7.2L3 13" stroke="currentColor" stroke-width="1.2" stroke-linecap="round"/></svg><svg class="cycleIcon cycleMoon" viewBox="0 0 16 16" aria-hidden="true"><path d="M9 1.2a6.9 6.9 0 1 0 6 10.1 6.1 6.1 0 0 1 -6 -10.1z"/></svg>';
export function makePublicDayCycle(reef){
  const clock=makeOceanClock(),light={};
  let active=false,hud=null,shownPhase="",shownSecond=-1,caption=null,timeLabel=null;
  function attachHUD(){
    const header=document.querySelector("#evoHud header");
    if(!header)return;
    if(!document.getElementById("evoClockStyles")){
      const css=document.createElement("style");css.id="evoClockStyles";css.textContent=style;document.head.append(css);
    }
    hud=document.createElement("span");hud.id="evoClock";
    // No live region: don't announce a speech update every second.
    hud.innerHTML=symbols+'<span class="cycleName"></span><time></time>';
    caption=hud.querySelector(".cycleName");timeLabel=hud.querySelector("time");
    header.insertBefore(hud,header.lastElementChild);
  }
  function frame(stamp,instant=false){
    if(!active)return;
    cycleLight(clock.read(stamp),light);
    reef.setEvolutionSky?.(light,instant);
    if(!hud)return;
    const left=Math.ceil(light.remaining/1000),phase=light.phase;
    if(left===shownSecond&&phase===shownPhase)return;
    const digits=Math.floor(left/60)+":"+String(left%60).padStart(2,"0"),
      tag=phase==="day"?"День":"Ночь",next=phase==="day"?"Закат":"Рассвет";
    shownSecond=left;shownPhase=phase;
    hud.dataset.phase=phase;caption.textContent=tag;timeLabel.textContent=digits;
    timeLabel.dateTime="PT"+left+"S";
    hud.title=next+" через "+digits;hud.setAttribute("aria-label",tag+". "+hud.title);
  }
  function enter(){
    active=true;
    if(!hud)attachHUD();
    frame(performance.now(),true);
  }
  function leave(){
    active=false;clock.reset();shownPhase="";shownSecond=-1;
    reef.setEvolutionSky?.(null,true);
  }
  return {enter,leave,frame,onClock:clock.observe,inspect:()=>active?{...light,synced:clock.synced}:null};
}
