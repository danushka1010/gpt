const CODE=/^[23456789ABCDEFGHJKMNPQRSTUVWXYZ]{8}$/;
const GATEWAY="https://stone-cradle-lobbies.zestytern16384.chatgpt.site/api/room";
const sign="#f263bc", sharkSign="#80acb6", WRAP=0x1000000, WORLD_SCALE=4;
const bound=(x,a,b)=>Math.max(a,Math.min(b,x)), mix=(a,b,t)=>a+(b-a)*t;
const valid=(x,a,b)=>typeof x==="number"&&Number.isFinite(x)&&x>=a&&x<=b;
const unitAngle=(x)=>Math.atan2(Math.sin(x),Math.cos(x));
const angleMix=(a,b,t)=>a+unitAngle(b-a)*t;
const own=(e)=>Number.isSafeInteger(e)&&e>=0&&e<500;

function decode(v){
  if(!v||v.k!=="pose"||!Array.isArray(v.l)||v.l.length!==7||v.l[0]!==sign||
    typeof v.l[1]!=="string"||!/^#[0-9a-f]{6}$/i.test(v.l[1])||
    !Number.isInteger(v.l[3])||v.l[3]<0||v.l[3]>3||
    !Array.isArray(v.p)||v.p.length!==3||!v.p.every(a=>valid(a,-64,64))||
    !valid(v.y,-10,10)||!valid(v.g,1,2)||!valid(v.s,0,16)||typeof v.a!=="boolean")return null;
  return {p:v.p.map(n=>n*WORLD_SCALE), yaw:v.y, pitch:(v.g-1.5)*Math.PI, speed:v.s, species:v.l[2]===sharkSign?4:v.l[3], tick:parseInt(v.l[1].slice(1),16),active:v.a};
}
function encode(x,clock){
  const v={k:"pose",p:x.p.map(n=>Math.round((n/WORLD_SCALE)*100)/100),y:unitAngle(x.yaw),g:1.5+bound(x.pitch, -Math.PI/2,Math.PI/2)/Math.PI,
    s:bound(x.speed,0,16),a:!!x.active,l:[sign,"#"+((Math.floor(clock)&(WRAP-1)).toString(16).padStart(6,"0")),x.species===4?sharkSign:"#ffffff",x.species===4?0:bound(x.species|0,0,3),0,0,0]};
  return decode(v)?v:null;
}
export class SwimmerTimeline {
  constructor(){this.reset();}
  reset(){this.samples=[];this.lastTick=-1;this.lastArrival=0;this.stream=0;this.offset=0;this.delay=390;this.playhead=NaN;this.display=null;this.duplicates=0;}
  push(s,at){
    if(!s||!Array.isArray(s.p)||s.p.length!==3||!s.p.every(n=>valid(n,-250,250)))return false;
    const last=this.samples.at(-1);
    const delta=this.lastTick<0?0:((s.tick-this.lastTick+WRAP/2+WRAP)%WRAP)-WRAP/2;
    if(last&&delta<=0){this.duplicates++;return false;}
    if(last&&delta>12000){this.stream=0;this.offset=at;this.samples.length=0;this.playhead=NaN;}
    if(!last){this.stream=0;this.offset=at;}
    else if(delta<=12000){
      this.stream+=delta;
      const gap=at-this.lastArrival;
      const waiting=bound(Math.abs(gap-delta),0,800);
      this.delay=mix(this.delay,bound(320+waiting*1.30,320,690),0.12);
      const adjustment=at-(this.stream+this.offset);
      this.offset+=bound(adjustment*0.048,-16,11);
    }
    const t=this.samples.length?Math.max(this.samples.at(-1).t+1,this.stream+this.offset):at;
    this.samples.push({...s,p:s.p.slice(),t});
    if(this.samples.length>42)this.samples.shift();
    this.lastTick=s.tick;this.lastArrival=at;
    return true;
  }
  sample(now,dt){
    const b=this.samples;
    if(!b.length)return null;
    const latest=b.at(-1);
    if(!latest.active)return {...latest,visible:false};
    if(!this.display)this.display={p:b[0].p.slice(),yaw:b[0].yaw,pitch:b[0].pitch,speed:0};
    const wantTime=now-this.delay;
    const ms=bound(dt*1000,0.1,80);
    this.playhead=Number.isFinite(this.playhead)?this.playhead+ms*bound(1+(wantTime-this.playhead)/650,.50,1.70):wantTime;
    const drawTime=this.playhead;
    let goal={...b[0],p:b[0].p.slice()};
    let i=1;
    while(i<b.length&&b[i].t<drawTime)i++;
    if(i<b.length && drawTime>=b[i-1].t){
      const a=b[i-1], z=b[i], d=Math.max(1,z.t-a.t), t=bound((drawTime-a.t)/d,0,1);
      const prev=b[i-2]??a, next=b[i+1]??z;
      const time0=Math.max(1,z.t-prev.t),time1=Math.max(1,next.t-a.t);
      goal.p=a.p.map((v,j)=>{
        const jump=z.p[j]-v;
        const safeTangent=x=>jump===0||Math.sign(x)!==Math.sign(jump)?0:Math.sign(jump)*Math.min(Math.abs(x),2*Math.abs(jump));
        const m=safeTangent((z.p[j]-prev.p[j])*d/time0), n=safeTangent((next.p[j]-a.p[j])*d/time1);
        const t2=t*t,t3=t2*t;
        return bound((2*t3-3*t2+1)*v+(t3-2*t2+t)*m+(-2*t3+3*t2)*z.p[j]+(t3-t2)*n,Math.min(v,z.p[j]),Math.max(v,z.p[j]));
      });
      goal.yaw=angleMix(a.yaw,z.yaw,t);goal.pitch=mix(a.pitch,z.pitch,t);goal.speed=mix(a.speed,z.speed,t);
    } else if(i===b.length && drawTime>=latest.t){
      goal={...latest,p:latest.p.slice()};
      const a=b[b.length-2];
      if(a){
        const elapsed=bound(drawTime-latest.t,0,210);
        const d=Math.max(60,latest.t-a.t),e=elapsed*(1-elapsed/420);
        const dv=latest.p.map((p,j)=>(p-a.p[j])*1000/d);
        const scale=Math.min(1,12.2/(Math.hypot(...dv)||1));
        for(let j=0;j<3;j++)goal.p[j]+=dv[j]*scale*e/1000;
        if(elapsed>=209)goal.speed*=Math.exp(-(drawTime-latest.t-209)/160);
      }
    }
    const q=this.display;
    const dx=goal.p.map((v,j)=>v-q.p[j]), d=Math.hypot(...dx);
    // Hard bound applies after initial fade-in even after long losses:
    // never assign a live actor a received position directly.
    const smoothing=1-Math.exp(-bound(dt,0.0001,0.08)*18);
    const maxStep=Math.min(0.78,12.70*bound(dt,.0001,.08));
    const share=Math.min(smoothing,maxStep/(d||1));
    q.p=q.p.map((v,j)=>v+dx[j]*share);
    const maxTurn=7.35*bound(dt,.0001,.08);
    q.yaw+=bound(unitAngle(goal.yaw-q.yaw)*smoothing,-maxTurn,maxTurn);
    q.pitch+=bound((goal.pitch-q.pitch)*smoothing,-maxTurn*.8,maxTurn*.8);
    q.speed=mix(q.speed,goal.speed,smoothing);
    while(b.length>4&&b[2].t<drawTime-500)b.shift();
    return {...q,p:q.p.slice(),species:latest.species,visible:now-this.lastArrival<4800};
  }
}

const messages={missing:"Комната не найдена. Проверьте код и оставьте вкладку хозяина открытой.",full:"В комнате уже два игрока.",busy:"Сервер занят. Попробуйте ещё раз.",closed:"Хозяин закрыл комнату. Создайте новую.",service:"Не удалось связаться с сервером лобби."};
export function makeLobby({onLobby=()=>{},onRemote=()=>{},onPresence=()=>{},onCollect=()=>{},onSync=()=>{},onBeacon=()=>{}}={}){
  let room=null, mode="idle", role="", linked=false, peerEpoch="", serial=0, timer=0, fails=0, lastEvent=0, lastTick="", n=0;
  let outbound={p:null,e:[]};
  function tell(state,text){mode=state;onLobby({state,text,role,code:room?"F-"+room.code:""});}
  function updatePresence(state){if(state!==linked){linked=state;onPresence(state);}}
  async function ask(payload,keepalive=false){
    const c=keepalive?null:new AbortController();
    const t=c?setTimeout(()=>c.abort(),6800):0;
    try{
      const r=await fetch(GATEWAY,{method:"POST",headers:{"Content-Type":"text/plain;charset=UTF-8"},mode:"cors",credentials:"omit",cache:"no-store",keepalive,signal:c?.signal,body:JSON.stringify(payload)});
      const a=await r.json();
      if(!r.ok)throw Object.assign(new Error(a?.error||"service"),{code:a?.error});
      return a;
    }finally{clearTimeout(t);}
  }
  function leave(user=true){
    serial++;clearTimeout(timer);const old=room;room=null;role="";peerEpoch="";lastEvent=0;lastTick="";n=0;fails=0;outbound={p:null,e:[]};updatePresence(false);
    if(old)ask({...old,a:"leave"},true).catch(()=>{});
    if(user)tell("idle","Создайте комнату или введите код друга.");
  }
  function fail(txt){leave(false);tell("error",txt);}
  function timerFor(id,time){clearTimeout(timer);timer=setTimeout(()=>step(id),time);}
  async function start(task,key=""){
    if(task==="join"&&!CODE.test(key))return tell("error","Введите код из восьми символов, например F-ABCD2345.");
    leave(false);const id=serial;
    role=task==="create"?"host":"guest";tell("connecting",role==="host"?"Открываю комнату…":"Ищу комнату…");
    try{
      const v=await ask(task==="create"?{a:"create"}:{a:"join",code:key});
      if(id!==serial){if(v.token)ask({...v,a:"leave"},true).catch(()=>{});return;}
      if(!CODE.test(v.code)||typeof v.token!=="string"||v.role!==role)throw Error("invalid");
      room={code:v.code,token:v.token,role};
      if(role==="host")tell("waiting","Передайте код другу. Он зайдёт по этой же ссылке.");
      timerFor(id,0);
    }catch(e){if(id===serial)fail(messages[e.code]||"Не удалось связаться с сервером. Проверьте интернет и попробуйте ещё раз.");}
  }
  async function step(id){
    if(id!==serial||!room)return;
    try{
      const v=await ask({...room,a:"tick",f:outbound});
      if(id!==serial||!room)return;
      fails=0;
      const connected=Boolean(v.connected);
      if(connected&&peerEpoch&&peerEpoch!==v.epoch){updatePresence(false);lastEvent=0;lastTick="";}
      if(!connected){
        if(linked){lastEvent=0;lastTick="";peerEpoch="";outbound.e.length=0;}
        updatePresence(false);
        if(role==="host"&&mode!=="waiting")tell("waiting","Друг покинул комнату. Код всё ещё действует.");
      }else{
        peerEpoch=v.epoch;
        updatePresence(true);
        if(mode!=="connected")tell("connected","Друг подключился. Теперь можно нырять вместе.");
        const a=decode(v.frame?.p);
        if(a&&(`${a.tick}/${a.active}`!==lastTick)){lastTick=`${a.tick}/${a.active}`;onRemote(a,performance.now());}
        if(Array.isArray(v.frame?.e))for(const e of v.frame.e){
          if(!Number.isSafeInteger(e.n)||e.n<=lastEvent)continue;
          lastEvent=e.n;
          const m=e.body;
          if(m?.k==="eat"&&own(m.id))onCollect(m.id);
          if(m?.k==="damage"&&own(m.id))onBeacon(m.id);
          if(m?.k==="sync"&&Array.isArray(m.p))onSync(m.p.filter(own).slice(0,64));
        }
      }
      timerFor(id,connected?152:960);
    }catch(e){
      if(id!==serial)return;
      if(e.code==="closed"||++fails>=5){fail(messages[e.code]||"Связь с комнатой прервалась.");return;}
      timerFor(id,Math.min(1600,300*fails));
    }
  }
  function event(body){
    if(!linked)return;
    outbound.e.push({n:++n,body});if(outbound.e.length>24)outbound.e.shift();
  }
  addEventListener("pagehide",()=>leave(false));
  return {create:()=>start("create"), join:v=>start("join",String(v).toUpperCase().replace(/[\s-]/g,"").replace(/^F(?=.{8}$)/,"")),
    leave,isUp:()=>linked,role:()=>role,pose:(x)=>{outbound.p=encode(x,performance.now());},
    collect:i=>{if(own(i))event({k:"eat",id:i});},
    beacon:i=>{if(own(i))event({k:"damage",id:i});},
    sync:(ids)=>event({k:"sync",p:[...ids].filter(own).slice(0,64),d:[]})};
}

export const poseWire={encode,decode};
