// Presentation only. Retaliation targets and HP come from the relay.
const title=Object.freeze({
  piranhas:"Стая пираний",
  shock:"Разряд угря",
  wild_bite:"Укус хищника"
});
const wireId=/^[a-z0-9._:-]{1,96}$/i;
const point=(p)=>p&&[p.x,p.y,p.z].every(Number.isFinite)&&Math.abs(p.x)<=1e6&&Math.abs(p.y)<=320&&Math.abs(p.z)<=1e6;
const angle=(a,max)=>Number.isFinite(a)?Math.min(max,Math.max(-max,a)):0;
export function npcHurtSource(raw){
  const {kind,source}=raw??{};
  if(typeof kind!=="string"||!Object.hasOwn(title,kind)||typeof source!=="string"||!wireId.test(source))return null;
  const origin=point(raw)?{x:raw.x,y:raw.y,z:raw.z,yaw:angle(raw.yaw,Math.PI),pitch:angle(raw.pitch,1.58)}:null;
  return {kind,source,origin};
}
export function recentNpcHurt(h,serverNow){
  if(!h?.kind)return false;
  const age=serverNow-h.at;
  return serverNow===0||Number.isFinite(age)&&age>=-130&&age<1320;
}
export function makeNpcFxLedger(limit=48){
  const seen=new Set();
  return {
    accept(key){
      if(seen.has(key))return false;
      seen.add(key);
      if(seen.size>limit)seen.delete(seen.keys().next().value);
      return true;
    },
    clear:()=>seen.clear()
  };
}

export function createNpcDamageTag(hud=document.getElementById("combatHud")){
  if(!hud)return {show:()=>false,clear:()=>{}};
  const style=document.createElement("style");
  style.textContent=`
    #npcDamageTag {
      --accent:#ffd3bf; position:absolute; bottom:calc(100% + 7px); right:0;
      display:flex; align-items:center; gap:6px; max-width:min(92vw,225px); width:max-content;
      pointer-events:none; padding:5px 7px 5px 8px; border:1px solid #f0b3a673; border-radius:9px;
      background:linear-gradient(155deg,#442e39ee,#162d3bed); color:#fff4e6;
      font:600 11px/1.2 system-ui,sans-serif; text-shadow:none; box-shadow:0 3px 12px #051b2a58;
    }
    #npcDamageTag[data-kind=shock] {
      --accent:#b7e9ff; border-color:#aec8ff88;
      background:linear-gradient(155deg,#28365eee,#142438ed);
    }
    #npcDamageTag b { white-space:nowrap; color:var(--accent); font-variant-numeric:tabular-nums; }
    #npcDamageTag[hidden],body:not([data-evolution]) #npcDamageTag {display:none}
    @media(max-height:440px),(max-width:560px) {
      #npcDamageTag { gap:4px; padding:4px 6px; font-size:10px; }
    }
  `;
  document.head.append(style);
  const node=document.createElement("div"),name=document.createElement("span"),damage=document.createElement("b");
  node.id="npcDamageTag";node.setAttribute("role","status");node.setAttribute("aria-atomic","true");node.hidden=true;
  node.append(name,damage);hud.append(node);
  let timer=0,motion;
  function clear(){
    clearTimeout(timer);motion?.cancel();motion=null;
    node.hidden=true;name.textContent=damage.textContent="";
  }
  return {clear,show(h){
    const label=h?.kind&&Object.hasOwn(title,h.kind)?title[h.kind]:null;
    if(!label||!Number.isSafeInteger(h.damage)||h.damage<1)return false;
    clear();
    node.dataset.kind=h.kind;
    name.textContent=label;damage.textContent="−"+h.damage+" HP";node.hidden=false;
    if(!matchMedia("(prefers-reduced-motion: reduce)").matches)
      motion=node.animate?.([{opacity:0,transform:"translateY(3px)"},{opacity:1,transform:"translateY(0)"}],{duration:155,easing:"ease-out"});
    timer=setTimeout(clear,1400);
    return true;
  }};
}
