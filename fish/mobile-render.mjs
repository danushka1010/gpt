// Canvas budget only: input, physics, networking and game time stay unchanged.
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
export function mobileDevice(win=window){
  const coarse=Boolean(win.matchMedia?.("(pointer: coarse)").matches);
  return coarse||((win.navigator?.maxTouchPoints??0)>0&&Math.min(win.innerWidth,win.innerHeight)<=760);
}
export function createMobileRenderBudget(touch){
  const steps=[1,.88,.76,.65];
  let tier=0,stamp=0,elapsed=0,count=0,slow=0,fast=0,initial=true;
  const reset=()=>{stamp=0;elapsed=0;count=0;slow=0;fast=0;};
  function pixelRatio(dpr,low,width,height){
    const original=Math.min(dpr||1,low?.74:1.35);
    if(!touch)return original;
    const area=Math.max(1,width*height),budget=low?640000:1050000;
    const baseline=Math.min(dpr||1,low?.80:1.18,Math.sqrt(budget/area));
    return Math.min(baseline,Math.max(.45,baseline*steps[tier]));
  }
  function sample(now,active){
    if(!touch||!active||!Number.isFinite(now)){reset();return false;}
    if(!stamp){stamp=now;return false;}
    const dt=now-stamp;stamp=now;
    // Skip resumes and background-tab throttling. Render slowdowns under
    // ordinary play still contribute, even if well below 30fps.
    if(dt<1||dt>350){elapsed=0;count=0;return false;}
    elapsed+=dt;count++;
    if(elapsed<1450||count<6)return false;
    const mean=elapsed/count;elapsed=0;count=0;
    slow=mean>36.2?slow+1:0;fast=mean<25.8?fast+1:0;
    if(slow>=(initial?1:2)&&tier<steps.length-1){
      initial=false;tier++;reset();return true;
    }
    initial=false;
    // Recover much more slowly, to avoid resolution bouncing on a phone.
    if(fast>=5&&tier>0){tier--;reset();return true;}
    return false;
  }
  function userChanged(){tier=0;initial=true;reset();}
  return {pixelRatio,sample,userChanged,get tier(){return tier;}};
}
