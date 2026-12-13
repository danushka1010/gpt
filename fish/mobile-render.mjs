// Canvas budget only: input, physics, networking and game time stay unchanged.
export function mobileDevice(win=window){
  const coarse=Boolean(win.matchMedia?.("(pointer: coarse)").matches);
  return coarse||((win.navigator?.maxTouchPoints??0)>0&&Math.min(win.innerWidth,win.innerHeight)<=760);
}
export function createMobileRenderBudget(touch){
  // Step between the sharper starting point and the old minimum. The
  // art/scene quality switch is independent of this drawing-buffer scale.
  const steps=[1,.84,.66,.49,.32,.15,0];
  let tier=0,stamp=null,elapsed=0,count=0,slow=0,fast=0,initial=true;
  const reset=()=>{stamp=null;elapsed=0;count=0;slow=0;fast=0;};
  function pixelRatio(dpr,low,width,height){
    const native=dpr||1;
    if(!touch)return Math.min(native,low?.74:1.35);
    const area=Math.max(1,width*height),budget=low?640000:1050000;
    const capped=Math.min(native,Math.sqrt(budget/area));
    const baseline=Math.min(capped,low?1.15:1.62);
    if(tier===0)return baseline;
    const oldBaseline=Math.min(capped,low?.80:1.18);
    const floor=Math.min(oldBaseline,Math.max(.45,oldBaseline*.65));
    return floor+(baseline-floor)*steps[tier];
  }
  function sample(now,active){
    if(!touch||!active||!Number.isFinite(now)){reset();return false;}
    if(stamp===null){stamp=now;return false;}
    const dt=now-stamp;stamp=now;
    // Skip resumes and background-tab throttling. Render slowdowns under
    // ordinary play still contribute, even if well below 30fps.
    if(dt<1||dt>350){elapsed=0;count=0;slow=0;fast=0;return false;}
    elapsed+=dt;count++;
    if(elapsed<1450||count<6)return false;
    const mean=elapsed/count;elapsed=0;count=0;
    slow=mean>36.2?slow+1:0;fast=mean<25.8?fast+1:0;
    const heavy=mean>54;
    if(slow>=(initial||heavy?1:2)&&tier<steps.length-1){
      // Quickly reach the old light budget on weak GPUs; don't keep a
      // low-framerate phone at the new starting resolution for many seconds.
      const jump=mean>83?3:heavy?2:1;
      initial=false;tier=Math.min(steps.length-1,tier+jump);reset();return true;
    }
    initial=false;
    // Recover much more slowly, to avoid resolution bouncing on a phone.
    if(fast>=5&&tier>0){tier--;reset();return true;}
    return false;
  }
  function userChanged(){tier=0;initial=true;reset();}
  return {pixelRatio,sample,userChanged,get tier(){return tier;}};
}
