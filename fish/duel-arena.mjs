// The duel service owns pickups and scoring. This layer is deliberately visual:
// collecting a gem or winning is only shown after an authoritative snapshot.
export const DUEL_BOUNDS=Object.freeze({x:0,z:-32,radius:22,yMin:-6,yMax:-.95});
const B=DUEL_BOUNDS, capacity=24;
const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));
const moving=()=>!globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
const put=(node,value)=>{if(node.textContent!==String(value))node.textContent=value;};
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
const valid=p=>p&&Number.isFinite(p.x)&&Number.isFinite(p.y)&&Number.isFinite(p.z);
const prepCue=ms=>Number.isFinite(ms)&&ms>0
  ?"На сбор кристаллов: "+Math.ceil(ms/1000)+" с."
  :"Собирай кристаллы до начала боя";
const stats=[
  ["Размер","#d4b4ff","M3 8 8 3h8l5 5-9 13ZM3 8h18M8 3l-1 5 5 13 5-13-1-5"],
  ["Скорость","#ffda80","m4 11 8-7 8 7m-16 8 8-7 8 7"],
  ["Укус","#ff9680","M3 7 8 4l-2 13ZM10 6l6-3-6 18ZM17 7l5-3-6 13Z"],
  ["Здоровье","#7cf6c1","M12 21 3.8 12.7C-1.6 6.3 6.4.1 12 6.2 17.6.1 25.6 6.3 20.2 12.7Z"]
];
const glyph=i=>'<svg aria-hidden="true" viewBox="0 0 24 24" class="icon"><path d="'+stats[i][2]+'"/></svg>';

// A soft moving current, not an opaque force field. Only the outside rim and
// the temporary separator are rendered. The seabed and sky remain untouched.
function current(T,group,split){
  const depth=B.yMax-B.yMin;
  const geometry=split?new T.PlaneGeometry(B.radius*2,depth):
    new T.CylinderGeometry(B.radius,B.radius,depth,128,1,true);
  const uniforms={clock:{value:0},span:{value:split?12:40},wall:{value:split?1:0}};
  const mesh=new T.Mesh(geometry,new T.ShaderMaterial({
    uniforms,transparent:true,side:T.DoubleSide,forceSinglePass:true,
    depthTest:true,depthWrite:false,toneMapped:false,
    vertexShader:`
      varying vec2 chart;
      varying float sight;
      void main(){
        chart=uv;
        vec4 eye=modelViewMatrix*vec4(position,1.);
        sight=-eye.z;gl_Position=projectionMatrix*eye;
      }`,
    fragmentShader:`
      varying vec2 chart;
      varying float sight;
      uniform float clock,span,wall;
      void main(){
        float u=chart.x*span*6.2831853,v=chart.y;
        float wave=sin(u+sin(v*8.+clock)*.58+clock*.45);
        float wake=sin(u*2.-v*4.+clock*.85);
        float h=v+.015*wave+.009*wake;
        float lace=1.-smoothstep(.002,.009,abs(fract(h*2.+.15)-.5));
        float foam=1.-smoothstep(.001,.032,min(v,1.-v));
        float silk=.5+.5*sin(u*.5+v*4.-clock*.38+wave*.6);
        float sheen=.5+.5*wave;
        float sun=.52*silk+.2*sheen+.16*lace+.12*foam;
        vec3 lo=mix(vec3(.021,.13,.24),vec3(.24,.14,.065),wall);
        vec3 hi=mix(vec3(.33,.91,.89),vec3(1.,.81,.46),wall);
        float a=.072+.054*silk+.034*sheen+.31*foam+.14*lace;
        a*=.17+.83*smoothstep(.12,1.45,sight);
        gl_FragColor=vec4(mix(lo,hi,sun),a);
        #include <colorspace_fragment>
      }`
  }));
  mesh.name=split?"Борьба · течение между соперниками":"Борьба · граница рифа";
  mesh.position.set(B.x,(B.yMax+B.yMin)/2,B.z);
  if(split)mesh.rotation.y=Math.PI/2;
  mesh.renderOrder=3;group.add(mesh);return mesh;
}

// Each gem has a real bevel and a different silhouette. The HUD repeats those
// shapes, so selecting an upgrade never requires distinguishing colour alone.
function gemGeometry(T,kind){
  const polygon=xy=>{
    const shape=new T.Shape();
    xy.forEach(([x,y],i)=>i?shape.lineTo(x*.016,y*.016):shape.moveTo(x*.016,y*.016));
    shape.closePath();
    return shape;
  };
  let faces;
  if(!kind)faces=[polygon([[-10,3],[-5,8],[5,8],[10,3],[0,-9]])];
  else if(kind===1)faces=[-3.5,4.2].map(y=>polygon([[-8,y], [0,y+6],[8,y+0],[8,y-4],[0,y+2],[-8,y-4]]));
  else if(kind===2)faces=[polygon([[-9,5],[-5,8],[-8,-5]]),polygon([[-2,6],[3,9],[-3,-9]]),polygon([[6,5],[10,8],[3,-5]])];
  else faces=[polygon([[0,5],[-3,7.6],[-6,7.8],[-8.5,6.4],[-9.4,3.6],[-8.9,.7],[-7.3,-1.7],
    [0,-8.5],[7.3,-1.7],[8.9,.7],[9.4,3.6],[8.5,6.4],[6,7.8],[3,7.6]])];
  const g=new T.ExtrudeGeometry(faces,{depth:.042,bevelThickness:.018,bevelSize:.009,bevelSegments:2,steps:1});
  g.center();return g;
}
function buildWorld(T,scene){
  const group=new T.Group();group.name="Борьба · арена";group.visible=false;scene.add(group);
  const rim=current(T,group,false),divider=current(T,group,true);
  const pools=stats.map(([name,color],i)=>{
    const material=new T.MeshPhongMaterial({color,emissive:color,emissiveIntensity:.38,
      specular:0xd4fff8,shininess:29,toneMapped:false});
    const mesh=new T.InstancedMesh(gemGeometry(T,i),material,capacity);
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);mesh.frustumCulled=false;
    mesh.name="Борьба · "+name;mesh.count=0;group.add(mesh);
    return mesh;
  });
  // Shared translucent pearl envelopes, independent of the gem's roll. One
  // extra draw for all the caustic rims and glints instead of N point lights.
  const halo=new T.InstancedMesh(new T.PlaneGeometry(.69,.69),new T.ShaderMaterial({
    uniforms:{clock:{value:0}},transparent:true,depthWrite:false,toneMapped:false,
    vertexShader:`
      varying vec2 p;
      varying vec3 dye;
      varying float angle;
      void main(){
        p=uv*2.-1.;
        dye=instanceColor;
        vec4 pos=instanceMatrix*vec4(0.,0.,0.,1.);
        angle=pos.x*.6+pos.z*.8;
        vec4 view=modelViewMatrix*pos;
        view.xy+=position.xy;
        gl_Position=projectionMatrix*view;
      }`,
    fragmentShader:`
      varying vec2 p;
      varying vec3 dye;
      varying float angle;
      uniform float clock;
      void main(){
        float r=length(p);
        float rim=1.-smoothstep(.008,.032,abs(r-.68));
        float roll=.5+.5*sin(angle+clock*1.25+2.*p.x+4.*p.y);
        float gleam=1.-smoothstep(.02,.13,length(p-vec2(-.38,.49)));
        float energy=(1.-smoothstep(.20,.99,r))*.42+rim*(.24+.48*roll)+gleam*.82;
        vec3 tint=mix(dye,vec3(1.),gleam*.88+rim*.12);
        gl_FragColor=vec4(tint,min(energy,.95));
        #include <colorspace_fragment>
      }`
  }),capacity);
  halo.count=0;halo.frustumCulled=false;halo.name="Борьба · сияние жемчуга";halo.renderOrder=4;
  halo.instanceMatrix.setUsage(T.DynamicDrawUsage);
  const colors=stats.map(s=>new T.Color(s[1])),stamp=new T.Object3D();
  halo.setColorAt(0,colors[0]);group.add(halo);
  function draw(items,at,player,camera){
    for(const pool of pools)pool.count=0;
    halo.count=0;
    for(const item of items){
      const {id,kind,x,y,z}=item,pool=pools[kind];
      const t=at+id*2.38;
      stamp.position.set(x,y+.043*Math.sin(1.32*t),z);
      if(camera)stamp.quaternion.copy(camera.quaternion);
      else stamp.rotation.set(0,Math.atan2(player.x-x,player.z-z),0);
      stamp.rotateY(.55*Math.sin(t*.86));
      stamp.rotateX(.09*Math.cos(t*.83));stamp.rotateZ(.075*Math.sin(t*.65));stamp.updateMatrix();
      pool.setMatrixAt(pool.count++,stamp.matrix);
      halo.setColorAt(halo.count,colors[kind]);halo.setMatrixAt(halo.count++,stamp.matrix);
    }
    for(const pool of pools)if(pool.count)pool.instanceMatrix.needsUpdate=true;
    if(halo.count){halo.instanceMatrix.needsUpdate=halo.instanceColor.needsUpdate=true;}
    halo.material.uniforms.clock.value=at;
    rim.material.uniforms.clock.value=at;
    divider.material.uniforms.clock.value=at;
  }
  function show(phase,side){
    group.visible=phase!=="result";
    divider.visible=phase==="ready"||phase==="prep";
    divider.position.x=B.x+side*.8;
    halo.visible=phase==="prep";
    for(const pool of pools)pool.visible=halo.visible;
  }
  function dispose(){
    scene.remove(group);
    for(const mesh of group.children){mesh.geometry.dispose();mesh.material.dispose();mesh.dispose?.();}
  }
  return {draw,show,dispose,hide(){group.visible=false;}};
}

const glyphDuel='<svg aria-hidden="true" class="icon" viewBox="0 0 24 24"><path d="M2 8.5c4-4.5 7-4 11-.5l3-2.5v6L13 9c-4 3-7 4-11-.5Zm20 7c-4 4.5-7 4-11 .5l-3 2.5v-6l3 2.5c4-3 7-4 11 .5Z"/><path d="M6 8.3h.2m11.6 7.4h.2"/></svg>';
function overlay(onLeave,animate){
  const hud=document.createElement("section");
  hud.id="duelHud";hud.hidden=true;hud.setAttribute("aria-label","Борьба один на один");
  hud.innerHTML='<header>'+glyphDuel+'<strong id="duelPhase"></strong><time id="duelTime" role="timer"></time></header>'+
    '<div class="duel-slots">'+stats.map(([name,color],i)=>
      '<div class="duel-slot" style="--gem:'+color+'">'+glyph(i)+'<span>'+name+'</span><b></b><i><s></s></i></div>'
    ).join("")+'</div>'+
    '<div class="duel-rival"><div><strong></strong><span></span></div><i><s></s></i></div>'+
    '<div class="duel-way"><svg class="icon" viewBox="0 0 20 20" aria-hidden="true"><path d="m10 2 6.5 15-6.5-4-6.5 4Z"/></svg><span></span><b></b></div>';
  const cue=document.createElement("div");
  cue.id="duelCue";cue.hidden=true;cue.setAttribute("role","status");
  cue.innerHTML='<strong></strong><span></span>';
  document.getElementById("hud").append(hud,cue);
  const modal=document.createElement("dialog");
  modal.id="duelResult";modal.className="reef-dialog";modal.setAttribute("aria-labelledby","duelVerdict");
  modal.innerHTML=`
    <header>Борьба · 1 на 1</header>
    <svg viewBox="0 0 100 60" class="duel-medal" aria-hidden="true">
      <path d="M21 44q7-5 14 0t15 0 15 0 14 0M30 51q6-4 13 0t14 0 13 0"/>
      <path class="duel-cup" d="M35 12h30q-2 20-15 20T35 12Zm0 3H24q1 10 15 11m26-11h11q-1 10-15 11M50 32v9m-8-3h16M50 16l1.7 3.5 3.8.5-2.8 2.6.7 3.9-3.4-1.8-3.4 1.8.7-3.9-2.8-2.6 3.8-.5Z"/>
      <path class="duel-fin" d="M33 42q3-20 32-28-11 12 2 29M41 36q1-6 10-11"/>
      <path d="M14 31h5m-2.5-2.5v5M77 8h5m-2.5-2.5v5M80 34h6m-3-3v6M21 6h3m-1.5-1.5v3"/>
    </svg>
    <h2 id="duelVerdict"></h2>
    <p id="duelSummary"></p>
    <div id="duelReward"><b>+1 победа</b><b>+1 убийство</b></div>
    <button type="button" class="action primary" autofocus id="duelLeave">В главное меню</button>`;
  document.body.append(modal);
  const find=selector=>hud.querySelector(selector);
  const phase=find("#duelPhase"),clock=find("#duelTime"),slots=[...hud.querySelectorAll(".duel-slot")];
  const rival=find(".duel-rival"),way=find(".duel-way"),direction=way.children[0];
  const btn=modal.querySelector("button");
  btn.onclick=()=>onLeave?.();
  modal.addEventListener("keydown",e=>e.stopPropagation());
  modal.addEventListener("cancel",e=>{e.preventDefault();onLeave?.();});
  function result(state){
    const {result,opponent,reason}=state;
    const win=result==="win",loss=result==="loss";
    modal.dataset.outcome=win?"win":loss?"loss":"draw";
    const verdict=win?"Ты победил!":loss?"Ты проиграл":reason==="time"?"Ничья":"Бой прерван";
    const summary=reason==="forfeit"&&win?"Соперник покинул начавшийся бой.":
      reason==="forfeit"&&loss?"Ты покинул начавшийся бой. Победа и убийство засчитаны сопернику.":
      win||loss?"Соперник: "+opponent:
      reason==="time"?"Время вышло. Обе рыбы выжили.":
      reason==="left"?"Один из игроков вышел из матча.":"Связь с соперником прервалась.";
    put(modal.querySelector("#duelVerdict"),verdict);
    put(modal.querySelector("#duelSummary"),summary);
    modal.querySelector("#duelReward").hidden=!win;
    if(!modal.open)modal.showModal();
  }
  function refresh(state,previous){
    const {phase:stage,up,opponent}=state;
    if(previous?.phase!==stage||previous.waiting!==state.waiting){
      document.body.dataset.duel=stage;
      hud.hidden=stage==="result";cue.hidden=true;
      if(stage==="result"){result(state);return;}
      put(phase,state.waiting?"Подключение к арене":stage==="fight"?"Бой 1 на 1":stage==="ready"?"До старта":"Подготовка");
      find(".duel-slots").hidden=stage==="fight";
      rival.hidden=stage!=="fight";way.hidden=stage==="ready";
      if(stage==="fight"||stage==="ready"){
        put(cue.firstChild,stage==="ready"?"Соперник: "+opponent:"Бой!");
        put(cue.lastChild,stage==="ready"?prepCue(state.prepMs):
          document.body.hasAttribute("data-touch-input")?"Подплыви и нажми кнопку укуса":"Подплыви и нажми ЛКМ или X");
        cue.hidden=false;
      }
    }else if(stage==="ready"&&state.prepMs!==previous?.prepMs){
      put(cue.lastChild,prepCue(state.prepMs));
    }
    if(stage==="fight"){
      put(rival.querySelector("strong"),opponent);
      const hp=state.enemyHp??state.opponentPos?.hp,max=state.enemyMaxHp??state.opponentPos?.maxHp;
      const known=Number.isFinite(hp)&&Number.isFinite(max)&&max>0;
      put(rival.querySelector("span"),known?hp+" / "+max+" HP":"");
      rival.querySelector("i").hidden=!known;
      if(known)rival.querySelector("s").style.transform="scaleX("+clamp(hp/max,0,1)+")";
      return;
    }
    if(stage==="result")return;
    const values=[Math.round((state.scale??(1+.15*up[0]))*100)+"%",
      Math.round((state.swim??(1+.105*up[1]))*100)+"%",state.attack??16+4*up[2],state.maxHp??76+12*up[3]];
    for(let i=0;i<4;i++){
      if(previous?.up?.[i]===up[i]&&previous?.phase===stage)continue;
      const slot=slots[i];
      put(slot.querySelector("b"),values[i]);slot.querySelector("s").style.transform="scaleX("+up[i]/4+")";
      slot.setAttribute("aria-label",stats[i][0]+" "+values[i]+", улучшений: "+up[i]+" из 4");
      if(animate&&previous?.up?.[i]<up[i])slot.animate?.(
        [{backgroundColor:stats[i][1]+"55",transform:"scale(1.04)"},{backgroundColor:"transparent",transform:"scale(1)"}],
        {duration:570,easing:"ease-out"});
    }
  }
  function point(target,angle,range,diff,all){
    direction.hidden=!target;
    if(!target){put(way.children[1],all?"Все улучшения собраны":"Найди соперника");put(way.children[2],"");return;}
    const kind=target.kind;
    const label=kind==null?"Соперник":stats[kind][0];
    const color=kind==null?"#ffbd9a":stats[kind][1];
    direction.style.color=color;
    direction.style.transform="rotate("+angle.toFixed(2)+"rad)";
    put(way.children[1],label+(Math.abs(diff)>.9?(diff>0?" выше":" ниже"):""));
    put(way.children[2],Math.round(range)+" м");
  }
  function count(remaining){
    if(remaining===Infinity){put(clock,"…");clock.removeAttribute("data-ending");return;}
    const secs=Math.max(0,Math.ceil((remaining-.0001)*.001));
    const label=Math.floor(secs/60)+":"+String(secs%60).padStart(2,"0");
    if(clock.textContent===label)return;
    put(clock,label);clock.toggleAttribute("data-ending",secs<=5);
  }
  function clear(){
    delete document.body.dataset.duel;hud.hidden=cue.hidden=true;
    if(modal.open)modal.close();
  }
  return {refresh,count,point,clear,hideCue(){cue.hidden=true;},dispose(){clear();modal.remove();hud.remove();cue.remove();}};
}

export function makeDuelArena(T,scene,{onLeave,camera}={}){
  const animate=moving(),face=new T.Vector3();
  let world=null,hud=null,state=null,unseenAt=0,nextAim=0,deadline=0;
  function update(data,serverNow){
    if(!data){clear();return;}
    const stamp=performance.now();
    const phase=data.phase;
    if(!["ready","prep","fight","result"].includes(phase))return;
    if(state?.phase==="result")return;
    const up=stats.map((s,i)=>clamp(Number(data.up?.[i])|0,0,4));
    const items=phase==="prep"&&Array.isArray(data.items)?data.items.slice(0,capacity).filter(
      p=>valid(p)&&Number.isInteger(p.id)&&Number.isInteger(p.kind)&&p.kind>=0&&p.kind<4):[];
    const next={...data,up,items,waiting:phase==="ready"&&data.waiting===true,opponent:String(data.opponent||"Игрок").slice(0,40)};
    if(!hud)hud=overlay(onLeave,animate);
    if(!world&&phase!=="result")world=buildWorld(T,scene);
    world?.show(phase,data.side<0?-1:1);
    const until=next.waiting?Infinity:stamp+Math.max(0,(data.endsAt-serverNow)||0);
    if(state?.phase!==phase||state.waiting!==next.waiting){
      deadline=until;nextAim=0;
      unseenAt=phase==="fight"?stamp+1800:Infinity;
    }else{
      // Packet jitter must not tick the countdown backwards. The server, not
      // this display clock, starts combat or awards the final point.
      deadline=Math.min(deadline,until);
    }
    hud.refresh(next,state);state=next;
    hud.count(deadline-stamp);
  }
  function frame(dt,t,playerPos){
    if(!state||state.phase==="result"||!valid(playerPos))return;
    const stamp=performance.now();
    hud.count(deadline-stamp);
    if(stamp>=unseenAt){hud.hideCue();unseenAt=Infinity;}
    world.draw(state.items,animate?t:0,playerPos,camera);
    if(state.phase==="ready"||stamp<nextAim)return;
    nextAim=stamp+90;
    if(camera)camera.getWorldDirection(face);
    else face.set(-state.side,0,0);
    let target=null,range=Infinity;
    if(state.phase==="fight"){
      if(valid(state.opponentPos)){target=state.opponentPos;range=distance(target,playerPos);}
    }else for(const item of state.items){
      const d=distance(item,playerPos);
      if(d<range){range=d;target=item;}
    }
    if(!target){hud.point(null,0,0,0,state.phase==="prep");return;}
    const dx=target.x-playerPos.x,dz=target.z-playerPos.z;
    const angle=Math.atan2(face.x*dz-face.z*dx,face.x*dx+face.z*dz);
    hud.point(target,angle,range,target.y-playerPos.y);
  }
  function clear(){
    state=null;world?.hide();hud?.clear();
  }
  function dispose(){
    clear();world?.dispose();hud?.dispose();world=hud=null;
  }
  return {update,frame,clear,dispose};
}
