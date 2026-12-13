// Each gesture owns its own pointer and never writes into the keyboard set.
const touchPointer=e=>e.pointerType==="touch"||e.pointerType==="pen";
const endTypes=["pointerup","pointercancel","lostpointercapture"];
const clamp=(n,a,b)=>Math.min(b,Math.max(a,n));
const capture=(node,id)=>{try{node.setPointerCapture?.(id);}catch{}};
const uncapture=(node,id)=>{try{if(node.hasPointerCapture?.(id))node.releasePointerCapture(id);}catch{}};

// Native tap clicks may be missing for a secondary finger, or arrive later
// as a compatibility click. Handle the touch action once on contact; keep
// native mouse, keyboard, and assistive-technology click behavior.
// Navigation can opt to wait for finger release rather than changing targets mid-tap.
export function bindTouchAction(button,act,allowed=()=>true,onRelease=false){
  if(!button)return;
  let duplicateUntil=-Infinity,own=null,lastTouch=null;
  button.addEventListener("pointerdown",e=>{
    if(!touchPointer(e)||button.disabled||!allowed()||own!==null)return;
    e.preventDefault();
    own=lastTouch=e.pointerId;duplicateUntil=Infinity;
    if(onRelease)capture(button,e.pointerId);
    else act(e);
  },{passive:false});
  function finish(e){
    if(e.pointerId!==own)return;
    own=null;duplicateUntil=performance.now()+900;
    if(!onRelease||e.type!=="pointerup"||button.disabled||!allowed())return;
    const b=button.getBoundingClientRect();
    // A paused screen must not activate if its finger was dragged away.
    const pad=7;
    if(e.clientX>=b.left-pad&&e.clientX<=b.right+pad&&e.clientY>=b.top-pad&&e.clientY<=b.bottom+pad)act(e);
  }
  for(const type of endTypes)document.addEventListener(type,finish,true);
  const cancel=()=>{own=null;duplicateUntil=performance.now()+900;};
  addEventListener("blur",cancel);addEventListener("pagehide",cancel);
  addEventListener("orientationchange",cancel);
  document.addEventListener("visibilitychange",()=>{if(document.hidden)cancel();});
  button.addEventListener("click",e=>{
    const touchClick=touchPointer(e)||e.sourceCapabilities?.firesTouchEvents===true;
    const duplicate=performance.now()<duplicateUntil;
    const mouseClick=e.pointerType==="mouse"&&e.sourceCapabilities?.firesTouchEvents!==true;
    if(touchClick&&(duplicate||e.pointerId===lastTouch)||
       e.detail>0&&!mouseClick&&duplicate){
      e.preventDefault();e.stopImmediatePropagation();return;
    }
    if(!button.disabled&&allowed())act(e);
  });
}

export function mountTouchControls({canvas,stick,buttons,allowed,onLook}){
  const coarse=matchMedia("(pointer: coarse)");
  const thumb=stick.firstElementChild;
  const actions=new Map(),pointerKeys=new Map(),keyCount=new Map();
  let stickId=null,lookId=null,lookX=0,lookY=0,stickBox=null,x=0,z=0;
  let lastInput="",portrait=innerWidth<=innerHeight;
  function syncMode(){
    document.body.toggleAttribute("data-touch-input",coarse.matches||lastInput==="touch");
  }
  function modality(e){
    if(touchPointer(e)){lastInput="touch";syncMode();}
    else if(e.pointerType==="mouse"&&e.sourceCapabilities?.firesTouchEvents!==true){
      lastInput="mouse";syncMode();
    }
  }
  function releaseStick(){
    const id=stickId;if(id===null)return;
    stickId=null;stickBox=null;x=z=0;
    thumb.style.transform="";
    stick.classList.remove("held");
    uncapture(stick,id);
  }
  function releaseLook(){
    const id=lookId;if(id===null)return;
    lookId=null;
    uncapture(canvas,id);
  }
  function pressControl(id,button){
    const key=button.dataset.key;
    if(!key||pointerKeys.has(id)||actions.has(button))return;
    actions.set(button,id);pointerKeys.set(id,button);
    keyCount.set(key,(keyCount.get(key)||0)+1);
    button.classList.add("held");capture(button,id);
  }
  function releaseControl(id){
    const button=pointerKeys.get(id);if(!button)return;
    pointerKeys.delete(id);actions.delete(button);
    const key=button.dataset.key,remaining=(keyCount.get(key)||0)-1;
    if(remaining>0)keyCount.set(key,remaining);else keyCount.delete(key);
    button.classList.remove("held");uncapture(button,id);
  }
  function reset(){
    releaseStick();releaseLook();
    for(const id of pointerKeys.keys())releaseControl(id);
  }
  function stickAt(e){
    if(!stickBox)return;
    const radius=Math.max(18,stickBox.width*.38);
    const dx=e.clientX-(stickBox.left+stickBox.width*.5),dy=e.clientY-(stickBox.top+stickBox.height*.5);
    const actual=Math.hypot(dx,dy),r=clamp(actual/radius,0,1);
    const f=actual>.0001?Math.pow(clamp((r-.12)/.88,0,1),1.1)/actual:0;
    x=f?dx*f:0;z=f?-dy*f:0;
    const visual=1/Math.max(1,actual/radius);
    thumb.style.transform="translate("+Math.round(dx*visual)+"px,"+Math.round(dy*visual)+"px)";
  }
  function start(e,kind,button=null){
    if(!touchPointer(e)||!allowed()||e.button>0)return;
    // Don't steal either thumb even if a third one lands mid-gesture.
    if(e.pointerId===stickId||e.pointerId===lookId||pointerKeys.has(e.pointerId))return;
    if(kind==="stick"&&stickId===null){
      const box=stick.getBoundingClientRect();
      if(box.width<10)return;
      stickId=e.pointerId;stickBox=box;stickAt(e);stick.classList.add("held");
      capture(stick,e.pointerId);
    }else if(kind==="look"&&lookId===null){
      lookId=e.pointerId;lookX=e.clientX;lookY=e.clientY;capture(canvas,e.pointerId);
    }else if(kind==="button"&&!button.disabled&&!actions.has(button))pressControl(e.pointerId,button);
    else return;
    e.preventDefault();
  }
  function move(e){
    if(e.pointerId!==stickId&&e.pointerId!==lookId)return;
    if(!allowed()){reset();return;}
    if(e.pointerId===stickId)stickAt(e);
    else{
      const dx=e.clientX-lookX,dy=e.clientY-lookY;
      lookX=e.clientX;lookY=e.clientY;
      if(dx||dy){
        // CSS pixels, matching orientation across portrait and landscape.
        const gain=clamp(600/Math.max(280,Math.min(innerWidth,innerHeight)),1.06,1.82);
        onLook(dx,dy,gain);
      }
    }
  }
  function end(e){
    const id=e.pointerId;
    if(id===stickId)releaseStick();
    if(id===lookId)releaseLook();
    releaseControl(id);
  }
  stick.addEventListener("pointerdown",e=>start(e,"stick"),{passive:false});
  canvas.addEventListener("pointerdown",e=>start(e,"look"),{passive:false});
  for(const button of buttons)button.addEventListener("pointerdown",e=>start(e,"button",button),{passive:false});
  document.addEventListener("pointerdown",modality,true);
  // Document-wide moves/end also cover older touch implementations that
  // don't grant capture, or fingers sliding out of their original control.
  document.addEventListener("pointermove",move,{passive:true});
  for(const type of endTypes)document.addEventListener(type,end,true);
  addEventListener("blur",reset);
  addEventListener("pagehide",reset);
  addEventListener("orientationchange",reset);
  addEventListener("resize",()=>{
    const current=innerWidth<=innerHeight;
    if(current!==portrait){portrait=current;reset();}
  });
  document.addEventListener("visibilitychange",()=>{if(document.hidden)reset();});
  coarse.addEventListener?.("change",syncMode);syncMode();
  return {reset, get x(){return x;}, get z(){return z;}, held:key=>keyCount.has(key),
    inspect:()=>({x,z,look:lookId!==null,stick:stickId!==null,held:[...keyCount.keys()]})};
}
