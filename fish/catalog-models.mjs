// Reuse the game's rigs, but share one small transparent render surface.
// The card canvases are ordinary 2D layers and retain the latest frame.
export function mountCatalogModels({dialog,scroll,makeModel}){
  const selected=()=>dialog.querySelector(".fc-card[data-picked]");
  const mini=dialog.querySelector(".fc-mini canvas");
  const reduced=matchMedia("(prefers-reduced-motion: reduce)");
  const touch=matchMedia("(hover: none)");
  const cached=new Map(), shots=new WeakMap(), failed=new WeakSet();
  let backend, waiting=0, last=0, cursor=0, miniFrom=null, contextLost=false;
  const baseYaw=-1.17;
  function setup(){
    if(backend)return backend;
    const T=globalThis.THREE;
    if(!T)throw Error("Missing 3D runtime");
    const renderer=new T.WebGLRenderer({alpha:true,antialias:true,powerPreference:"low-power"});
    renderer.setPixelRatio(1);
    renderer.setClearColor(0,0);
    renderer.outputColorSpace=T.SRGBColorSpace;
    renderer.toneMapping=T.ACESFilmicToneMapping;
    renderer.toneMappingExposure=1.12;
    const scene=new T.Scene(),camera=new T.OrthographicCamera(-1,1,1,-1,.005,100);
    scene.add(new T.HemisphereLight(0xe4f8ff,0x7b97a9,1.62));
    for(const [color,power,pos] of [
      [0xffefd4,2.48,[-3,4,5]],[0x74cbff,1.25,[3,2,-4]],[0xa9ebff,.55,[2,-2,4]]
    ]){
      const light=new T.DirectionalLight(color,power);
      light.position.set(...pos);scene.add(light);
    }
    renderer.domElement.addEventListener("webglcontextlost",event=>{
      event.preventDefault();contextLost=true;
    });
    renderer.domElement.addEventListener("webglcontextrestored",()=>{
      contextLost=false;last=0;
    });
    backend={T,renderer,scene,camera,box:new T.Box3(),center:new T.Vector3(),span:new T.Vector3()};
    return backend;
  }
  function copy(layer,frame){
    const ctx=layer.getContext("2d");
    if(!ctx)return false;
    if(layer.width!==frame.width||layer.height!==frame.height){
      layer.width=frame.width;layer.height=frame.height;
    }
    ctx.clearRect(0,0,layer.width,layer.height);
    ctx.drawImage(frame,0,0);
    return true;
  }
  function syncMini(){
    const card=selected(), layer=card?.querySelector("canvas");
    if(!mini||miniFrom===layer)return;
    miniFrom=layer;
    if(layer&&shots.has(card)&&copy(mini,layer))mini.parentElement.dataset.modelReady="";
    else delete mini.parentElement.dataset.modelReady;
  }
  function draw(card,now,live){
    const layer=card.querySelector("canvas"), previous=shots.get(card);
    const id=Number(card.dataset.fishCard), {renderer,scene,camera,box,center,span}=backend;
    const yaw=id===5?-1.09:baseYaw,pitch=id===5?.63:.035;
    let rig=cached.get(id);
    if(!rig){
      const actor=makeModel(id,touch.matches);
      if(!actor)return;
      const root=actor.root;
      root.rotation.set(pitch,yaw,.026,"YXZ");
      box.setFromObject(root);box.getCenter(center);box.getSize(span);
      if(box.isEmpty()||!Number.isFinite(span.length()))throw Error("Fish model has no bounds");
      rig={actor,center:center.clone(),span:span.clone()};
      cached.set(id,rig);
    }
    const {actor,center:origin,span:size}=rig;
    const t=now*.001+id*.27, phase=live?t:0;
    const w=touch.matches?284:400,h=touch.matches?146:186;
    if(renderer.domElement.width!==w||renderer.domElement.height!==h)renderer.setSize(w,h,false);
    const aspect=w/h;
    // A margin for moving tail/fins, including the ray's wide disc and sailfish bill.
    const halfH=Math.max(size.y*.64,size.x*.59/aspect,.01)*(id===13?.72:1);
    camera.left=-halfH*aspect;camera.right=halfH*aspect;camera.top=halfH;camera.bottom=-halfH;
    camera.position.set(origin.x,origin.y,origin.z+Math.max(size.z,size.x,size.y)*2.7+.1);
    camera.updateProjectionMatrix();camera.lookAt(origin);
    actor.root.rotation.set(pitch+.027*Math.sin(phase*.97),yaw+.19*Math.sin(phase*.83),.026+.054*Math.sin(phase*.92),"YXZ");
    actor.update?.(previous?Math.min(.083,(now-previous)*.001):.035,1.45,t,{menu:true,turn:.11*Math.sin(phase)});
    scene.add(actor.root);
    try{
      renderer.render(scene,camera);
      if(!contextLost&&copy(layer,renderer.domElement)){
        shots.set(card,now);card.dataset.modelReady="";
        if(card===selected()&&mini&&copy(mini,layer)){
          miniFrom=layer;mini.parentElement.dataset.modelReady="";
        }
      }
    }finally{actor.root.removeFromParent();}
  }
  function frame(now){
    waiting=0;
    if(!dialog.open||document.hidden)return;
    waiting=requestAnimationFrame(frame);
    if(contextLost||now-last<(touch.matches?45:34))return;
    last=now;syncMini();
    const clip=scroll.getBoundingClientRect();
    const visible=Array.from(scroll.querySelectorAll(".fc-card:not([hidden])")).filter(card=>{
      if(failed.has(card))return false;
      const rect=card.querySelector(".fc-art").getBoundingClientRect();
      return rect.bottom>clip.top+4&&rect.top<clip.bottom-4;
    });
    // Prioritize cards without an image. Only the selected/pointed/focused
    // models keep animating after the first pass; scrolling reveals more.
    let card=visible.find(card=>!shots.has(card)),live=false;
    if(!card&&!reduced.matches){
      const current=selected(), active=visible.filter(card=>card===current||card.matches(":hover,:focus-within"));
      if(active.length){card=active[cursor++%active.length];live=true;}
    }
    if(!card)return;
    try{setup();}
    catch{
      stop();blocked=true;return;
    }
    try{draw(card,now,live);}
    catch(error){failed.add(card);console.warn("Catalog model unavailable",card.dataset.fishCard,error);}
  }
  let blocked=false;
  function start(){
    if(!blocked&&!waiting&&dialog.open&&!document.hidden)waiting=requestAnimationFrame(frame);
  }
  function stop(){if(waiting)cancelAnimationFrame(waiting);waiting=0;}
  dialog.addEventListener("close",()=>{if(!dialog.open)stop();});
  document.addEventListener("visibilitychange",()=>document.hidden?stop():start());
  return {start,stop,syncMini};
}
