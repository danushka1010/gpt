import {REEF_BUILD,formatInvite,readInvite,versionMessage} from "./build.mjs?v=44";
import {PORCUPINE,puffWire} from "./puff-state.mjs?v=44";
const CODE=/^[23456789ABCDEFGHJKMNPQRSTUVWXYZ]{8}$/;
const GATEWAY="https://stone-cradle-lobbies.zestytern16384.chatgpt.site/api/reef/room";
const PLAIN_NIGHT=4,NIGHT_WIRE=2,NIGHT_FLAG=2;
const sign="#f263bc", sharkSign="#80acb6", WRAP=0x100000, WORLD_SCALE=4, SECTOR_SIZE=384, SECTOR_BIAS=2048, POSITION_LIMIT=786625, TIME_TAG=0xe00000, MAKO_TAG=0xf00000, WHALE_TAG=0xc00000, SAIL_TAG=0xb00000, ACTION_MASK=15;
const bound=(x,a,b)=>Math.max(a,Math.min(b,x)), mix=(a,b,t)=>a+(b-a)*t;
const valid=(x,a,b)=>typeof x==="number"&&Number.isFinite(x)&&x>=a&&x<=b;
const unitAngle=(x)=>Math.atan2(Math.sin(x),Math.cos(x));
const angleMix=(a,b,t)=>a+unitAngle(b-a)*t;
// Leave the relay schema unchanged; use its existing six-digit color slot.
const encoder=new TextEncoder(), decoder=new TextDecoder('utf-8',{fatal:true});
const fmtHex=(n)=>"#"+n.toString(16).padStart(6,"0");
export function cleanNickname(name){
  const str=String(name??"").normalize("NFC").replace(/[^\p{L}\p{N}\p{M} ._\-]/gu,"").replace(/ +/g," ").trim();
  let out="", bytes=0;
  for(const c of Array.from(str).slice(0,16)){
    const n=encoder.encode(c).length;if(bytes+n>48)break;
    out+=c;bytes+=n;
  }
  return out.trim();
}
function crc16(bytes){
  let v=0xffff;
  for(const b of bytes){v^=b<<8;for(let j=0;j<8;j++)v=(v<<1)^((v&0x8000)?0x1021:0);}
  return v&0xffff;
}
export function profileChunks(nick){
  const bytes=encoder.encode(cleanNickname(nick)||"Игрок"), out=[crc16(bytes)];
  for(let i=0;i<=bytes.length;i+=2)out.push(((bytes[i]??0)<<8)|(bytes[i+1]??0));
  return out;
}
export class ProfileIn{
  constructor(){this.reset();}
  reset(){this.digest=-1;this.parts=[];this.name="";}
  push(meta){
    if(!meta||meta.i>25)return this.name;
    if(meta.i===0){
      if(meta.value!==this.digest){this.digest=meta.value;this.parts=[];}
    }else this.parts[meta.i]=meta.value;
    if(this.digest<0)return this.name;
    const bytes=[];
    for(let i=1;i<=25;i++){
      const v=this.parts[i];
      if(v===undefined)return this.name;
      for(const b of [v>>>8,v&255]){
        if(b===0){
          if(crc16(bytes)!==this.digest)return this.name;
          try{const n=decoder.decode(Uint8Array.from(bytes));if(n===cleanNickname(n))this.name=n;}catch{}
          return this.name;
        }
        bytes.push(b);
      }
    }
    return this.name;
  }
}
function decodeMeta(color,modern=false){
  if(!/^#[0-9a-f]{6}$/i.test(color??"")||(!modern&&(color===sharkSign||color==="#ffffff")))return null;
  const n=parseInt(color.slice(1),16);
  return {shark:!!(n&0x800000),weather:(n>>>21)&3,i:(n>>>16)&31,value:n&65535};
}
function encodeMeta(x,m){
  if(!m)return x.species===4?sharkSign:"#ffffff";
  const sky=m.weather===PLAIN_NIGHT?NIGHT_WIRE:m.weather&3;
  return fmtHex((((x.species|0)>=4?1:0)<<23)|(sky<<21)|((m.i&31)<<16)|(m.value&65535));
}

// Profile indices 0..25 are reserved by V3/4. Multiplex occasional
// owner-verified health and a quantised *skin* location in unused metadata
// slots 26/27. No extra messages or new fields go to the lobby service.
function lifeMeta(x,coordinate=false) {
  if(coordinate&&Number.isInteger(x.wound))return {i:27,value:x.wound&65535};
  const hp=bound(Math.ceil(x.health),0,100);
  return {i:26,value:hp|((x.hurtSerial&15)<<7)|((x.hurtBy&15)<<11)|(Number.isInteger(x.wound)?32768:0)};
}
function lifeFrom(m){
  if(m?.i===26&&(m.value&127)<=100)return {health:m.value&127,hurtSerial:(m.value>>>7)&15,hurtBy:(m.value>>>11)&15,hasWound:!!(m.value&32768)};
  if(m?.i===27)return {wound:m.value&65535};
  return {};
}
// Values below ecology's reserved flag bits carry a growing fish's scale
// through the existing relay, with no added transport fields.
const GROWTH_NOTE=2048,MAX_GROWTH_NOTE=GROWTH_NOTE+2000;
const noteGrowth=m=>m?.i===31&&m.value>=GROWTH_NOTE&&m.value<=MAX_GROWTH_NOTE?1+(m.value-GROWTH_NOTE)/1000:undefined;
// Two bounded notes in the same metadata field. The note below 8192
// describes the sender; the note starting at 8192 targets the other seat.
const POWER_STATE=4096,POWER_GIVE=8192;
const bitsPowers=p=>Math.round(bound((Number(p?.size)||1)-1,0,2)*10)
  |(Math.round(bound((Number(p?.speed)||1)-1,0,1)*10)<<5)|(p?.vision?512:0);
function fromPowerBits(b){
  if((b&31)>20||((b>>>5)&15)>10)return null;
  return {size:1+(b&31)/10,speed:1+((b>>>5)&15)/10,vision:!!(b&512)};
}
const notePowers=m=>m?.i===31&&m.value>=POWER_STATE&&m.value<POWER_STATE+1024?fromPowerBits(m.value-POWER_STATE):undefined;
// Whole sectors ride in a color field kept by the same relay; coordinates
// within each sector retain the original four-centimetre precision.
function decode(v){
  if(!v||v.k!=="pose"||!Array.isArray(v.l)||v.l.length!==7||
    !/^#[0-9a-f]{6}$/i.test(v.l[0])||!/^#[0-9a-f]{6}$/i.test(v.l[1])||
    !v.l.slice(3).every(q=>Number.isInteger(q)&&q>=0&&q<=3)||
    !Array.isArray(v.p)||v.p.length!==3||!v.p.every(a=>valid(a,-64,64))||
    !valid(v.y,-10,10)||!valid(v.g,1,2)||!valid(v.s,0,16)||typeof v.a!=="boolean")return null;
  // One additional model without changing the relay's accepted pose shape.
  const stamp=parseInt(v.l[1].slice(1),16),tag=stamp>>>20;
  const porcupine=REEF_BUILD>=44&&tag===4;
  const extended=porcupine||(tag>=6&&tag<=10)||(REEF_BUILD>=37&&tag===5);
  const piranha=REEF_BUILD>=37&&tag===5;
  const eel=tag===13||tag===6;
  const mako=tag===(MAKO_TAG>>>20)||tag===9,whale=tag===(WHALE_TAG>>>20)||tag===8,sail=tag===(SAIL_TAG>>>20)||tag===7;
  const withActions=tag===(TIME_TAG>>>20)||extended||mako||whale||sail||eel,sectorized=withActions;
  const action=withActions?stamp&ACTION_MASK:0;
  if(!sectorized&&v.l[0]!==sign)return null;
  const meta=decodeMeta(v.l[2],sectorized);
  // The same two-bit legacy mode reads as glowing night on older clients.
  // l[6] bit 0 stays reserved for the existing terrain damage source.
  const plainNight=REEF_BUILD>=44&&sectorized&&!!(v.l[6]&NIGHT_FLAG);
  if(plainNight&&meta?.weather===NIGHT_WIRE)meta.weather=PLAIN_NIGHT;
  const packed=parseInt(v.l[0].slice(1),16),pp=v.p.map(n=>n*WORLD_SCALE);
  if(sectorized){
    pp[0]+=((packed>>>12)-SECTOR_BIAS)*SECTOR_SIZE;
    pp[2]+=((packed&4095)-SECTOR_BIAS)*SECTOR_SIZE;
  }
  const life=lifeFrom(meta);
  // The distinct terrain source needs one extra bit once there are
  // fourteen playable species plus both apex and boat hazards.
  if(REEF_BUILD>=44&&life.hurtBy!==undefined&&(v.l[6]&1)&&life.hurtBy===0)life.hurtBy=16;
  const puff=porcupine&&v.a?(v.l[4]|(v.l[5]<<2))/15:0;
  return {p:pp,yaw:v.y,pitch:(v.g-1.5)*Math.PI,speed:extended?v.s*3.25:sail?v.s/.60:whale?v.s*1.25:v.s,extended,species:porcupine?PORCUPINE:piranha?12:eel?11:sail?10:whale?9:mako?8:v.l[3]+((meta?.shark||(!withActions&&v.l[2]===sharkSign))?4:0),tick:stamp&(WRAP-1)&(withActions?~ACTION_MASK:-1),active:v.a,meta,
    stir:!!(action&1),bite:!!(action&2),biteSeq:(action>>>2)&3,growth:noteGrowth(meta),powers:notePowers(meta),puff,plainNight,...life};
}
function encode(x,clock,m=null){
  if(!m&&Number.isFinite(x.health))m=lifeMeta(x);
  const local=x.p.slice(), sid=axis=>{
    const i=Math.floor((local[axis]+SECTOR_SIZE*.5)/SECTOR_SIZE);
    local[axis]-=SECTOR_SIZE*i;return i+SECTOR_BIAS;
  };
  const sx=sid(0),sz=sid(2);
  if(sx<0||sx>4095||sz<0||sz>4095)return null;
  const actions=(x.stir?1:0)|(x.bite?2:0)|((x.biteSeq&3)<<2);
  const basic=x.species===10?.60:x.species===9?.8:1;
  const standard=x.species===10?25.7:x.species===9?16.2:x.species===8?15.7:x.species===4?14.1:11.2;
  const piranha=REEF_BUILD>=37&&x.species===12;
  const porcupine=REEF_BUILD>=44&&x.species===PORCUPINE;
  const fast=porcupine||piranha||x.speed>standard||x.speed*basic>16;
  const puff=porcupine&&x.active?puffWire(x.puff):0;
  const tag=fast?(porcupine?4:piranha?5:x.species===11?6:x.species===10?7:x.species===9?8:x.species===8?9:10)<<20
       :(x.species===11?0xd00000:x.species===10?SAIL_TAG:x.species===9?WHALE_TAG:x.species===8?MAKO_TAG:TIME_TAG);
  const skyFlag=REEF_BUILD>=44&&(m?.weather===PLAIN_NIGHT||m?.i===30&&m?.plainNight)?NIGHT_FLAG:0;
  const terrainFlag=REEF_BUILD>=44&&x.hurtBy===16?1:0;
  const v={k:"pose",p:local.map(n=>Math.round((n/WORLD_SCALE)*100)/100),y:unitAngle(x.yaw),g:1.5+bound(x.pitch,-Math.PI/2,Math.PI/2)/Math.PI,
    // Reuse the established 0–16 speed field, reserving new pose tags for bursts.
    s:bound(x.speed*(fast?1/3.25:basic),0,16),a:!!x.active,l:[fmtHex((sx<<12)|sz),fmtHex(tag|(Math.floor(clock)&(WRAP-1)&~ACTION_MASK)|actions),encodeMeta(x,m??{i:31,value:0,weather:0}),(x.species>=8?0:bound(x.species|0,0,7)&3),puff&3,puff>>>2,terrainFlag|skyFlag]};
  return decode(v)?v:null;
}
// Monotone cubic tangents, shared by both adjacent segments. Choppy arrival
// times never change these derivatives: samples live on the sender's clock.
function monotoneTangent(left,right,lms,rms){
  if(left*right<=0)return 0;
  const w1=2*rms+lms,w2=rms+2*lms;
  return (w1+w2)/(w1/left+w2/right);
}
const swimmerPace=m=>m.species===PORCUPINE?7.05:m.species===12?8.65:m.species===10?25.7:m.species===9?16.2:m.species===8?15.7:m.species===4?14.1:11.2;
export class SwimmerTimeline {
  constructor(){
    this.goal=[0,0,0];this.heading=[0,0,0];
    this.reset();
  }
  reset(){
    this.samples=[];this.lastTick=-1;this.lastArrival=0;this.stream=0;this.offset=0;
    this.delay=118;this.cadence=155;this.jitter=0;this.lastDraw=null;this.playhead=NaN;
    this.display=null;this.duplicates=0;this.recoverAt=-Infinity;
  }
  push(s,at){
    if(!s||!Number.isFinite(at)||!Number.isInteger(s.tick)||s.tick<0||s.tick>=WRAP||
       ![s.yaw,s.pitch,s.speed].every(Number.isFinite)||!Array.isArray(s.p)||s.p.length!==3||
       !s.p.every((n,k)=>valid(n,k===1?-250:-POSITION_LIMIT,k===1?250:POSITION_LIMIT)))return false;
    let last=this.samples.at(-1);
    const delta=this.lastTick<0?0:((s.tick-this.lastTick+WRAP/2+WRAP)%WRAP)-WRAP/2;
    if(last&&delta<=0){this.duplicates++;return false;}
    // A new spawn is deliberate. A silent relay is not. Hold the last
    // displayed position while getting a fresh clock after a long outage.
    if(last&&s.active&&!last.active){
      this.reset();last=null;
    }else if(last&&(at-this.lastArrival>1050||delta>1800)){
      this.samples.length=0;this.playhead=NaN;
      this.recoverAt=at;last=null;
    }
    if(!last){this.stream=0;this.offset=at;}
    else{
      this.stream+=delta;
      const gap=Math.max(1,at-this.lastArrival);
      this.cadence=mix(this.cadence,bound(delta,72,470),delta>this.cadence*1.55?.095:.22);
      this.jitter=mix(this.jitter,bound(Math.abs(gap-delta)-9,0,290),.18);
      // Slow and asymmetric PLL: a fast delivery reveals a smaller clock
      // offset, but a one-off slow delivery doesn't move the whole stream.
      const residual=at-(this.stream+this.offset);
      this.offset+=residual<0?Math.max(-38,.29*residual):Math.min(gap*.0035,residual*.032);
      const buffer=bound(25+this.cadence*.57+this.jitter*.68,80,295);
      this.delay=mix(this.delay,buffer,buffer>this.delay?.30:.13);
    }
    let time=this.stream;
    if(last?.active&&s.active&&delta<370&&s.speed>1&&Math.abs(last.speed-s.speed)<.065+s.speed*.026){
      // Action flags quantize the sender clock in 16 ms steps. For an
      // almost constant velocity, resolve some of that uncertainty from
      // distance. Never move a timestamp by more than half a wire tick.
      const travel=Math.hypot(s.p[0]-last.p[0],s.p[1]-last.p[1],s.p[2]-last.p[2]);
      const duration=2000*travel/(last.speed+s.speed);
      if(Math.abs(duration-delta)<17)time+=bound((last.t+duration-time)*.89,-7.5,7.5);
    }
    this.samples.push({...s,p:s.p.slice(),t:time});
    if(this.samples.length>38)this.samples.shift();
    this.lastTick=s.tick;this.lastArrival=at;
    return true;
  }
  sample(now,dt){
    const b=this.samples,latest=b.at(-1);
    if(!latest)return null;
    if(!latest.active){
      if(this.display){this.display.fresh=false;this.display.visible=false;}
      return {...latest,visible:false};
    }
    const q=this.display??={p:b[0].p.slice(),yaw:b[0].yaw,pitch:b[0].pitch,speed:0,vx:0,vy:0,vz:0,turn:0,puff:b[0].puff??0};
    const elapsedDraw=this.lastDraw===null?1000*dt:now-this.lastDraw;
    const ms=bound(elapsedDraw,.1,380),seconds=bound(elapsedDraw,.1,68)*.001;
    if(elapsedDraw>190)this.recoverAt=now;
    this.lastDraw=now;
    const sourceNow=now-this.offset,want=sourceNow-this.delay;
    if(!Number.isFinite(this.playhead))this.playhead=want;
    else{
      const diverge=want-(this.playhead+ms);
      // No time reversals from bursty requests. On a sleeping/tabbed
      // connection the position still catches up through the speed bound.
      this.playhead=Math.max(want-170,this.playhead+ms*bound(1+diverge/215,.72,1.36));
    }
    const draw=this.playhead,goal=this.goal,motion=this.heading;
    const standard=swimmerPace(latest),pace=latest.extended?bound(latest.speed*1.14,standard,55):standard;
    let yaw=latest.yaw,pitch=latest.pitch,speed=latest.speed,puff=latest.puff??0;
    motion[0]=motion[1]=motion[2]=0;
    let i=b.length-1;
    while(i>0&&b[i-1].t>draw)i--;
    if(draw<b[0].t){
      for(let j=0;j<3;j++)goal[j]=b[0].p[j];
      yaw=b[0].yaw;pitch=b[0].pitch;speed=b[0].speed;puff=b[0].puff??0;
    }else if(draw<latest.t&&i>0){
      const a=b[i-1],z=b[i],prev=b[i-2]??a,next=b[i+1]??z;
      const d=Math.max(16,z.t-a.t),p=bound((draw-a.t)/d,0,1),p2=p*p,p3=p*p2;
      const head=Math.max(16,a.t-prev.t),tail=Math.max(16,next.t-z.t);
      for(let j=0;j<3;j++){
        const start=a.p[j],end=z.p[j],v=(end-start)/d;
        const v0=a===prev?v:monotoneTangent((start-prev.p[j])/head,v,head,d);
        const v1=z===next?v:monotoneTangent(v,(next.p[j]-end)/tail,d,tail);
        goal[j]=start+(-2*p3+3*p2)*(end-start)+(p3-2*p2+p)*v0*d+(p3-p2)*v1*d;
        motion[j]=1000*((-6*p2+6*p)*(end-start)/d+(3*p2-4*p+1)*v0+(3*p2-2*p)*v1);
      }
      yaw=angleMix(a.yaw,z.yaw,p);pitch=mix(a.pitch,z.pitch,p);speed=mix(a.speed,z.speed,p);puff=mix(a.puff??0,z.puff??0,p);
    }else{
      for(let j=0;j<3;j++)goal[j]=latest.p[j];
      const prev=b.at(-2);
      if(prev){
        const d=Math.max(48,latest.t-prev.t),ahead=draw-latest.t;
        const coast=bound(this.cadence*.88,66,210),fade=bound(this.cadence*.84+60,125,280);
        const e=bound((ahead-coast)/fade,0,1),e2=e*e,e3=e2*e;
        // Integral of a smoothstep fade. Constant close prediction avoids
        // slowing down every frame during ordinary 150–300 ms packet gaps.
        const travel=Math.min(ahead,coast)+fade*(e-e3+.5*e3*e),rest=1-3*e2+2*e3;
        let vx=(latest.p[0]-prev.p[0])*1000/d,vy=(latest.p[1]-prev.p[1])*1000/d,vz=(latest.p[2]-prev.p[2])*1000/d;
        let cap=pace+.55;
        if(latest.speed<.1&&prev.speed<.12)cap=.21;
        const shrink=Math.min(1,cap/(Math.hypot(vx,vy,vz)||1));
        vx*=shrink;vy*=shrink;vz*=shrink;
        yaw+=bound(unitAngle(latest.yaw-prev.yaw)*Math.min(1.32,travel/d),-.41,.41);
        pitch=bound(pitch+bound((latest.pitch-prev.pitch)*Math.min(1.15,travel/d),-.23,.23),-Math.PI/2,Math.PI/2);
        // Small turn prediction avoids both an angular freeze on the last
        // packet and wildly extrapolated turns through the terrain.
        const half=.5*unitAngle(yaw-latest.yaw),c=Math.cos(half),s=Math.sin(half);
        const dx=vx*c+vz*s,dz=vz*c-vx*s;
        goal[0]+=dx*travel*.001;goal[1]+=vy*travel*.001;goal[2]+=dz*travel*.001;
        motion[0]=dx*rest;motion[1]=vy*rest;motion[2]=dz*rest;
        speed*=rest;
      }
    }
    let dx=goal[0]-q.p[0],dy=goal[1]-q.p[1],dz=goal[2]-q.p[2];
    const travelSpeed=Math.hypot(...motion);
    if(travelSpeed>.95){
      // Recover from a small prediction error without a backwards snap
      // while fresh position samples still agree the swimmer goes forward.
      const project=(dx*motion[0]+dy*motion[1]+dz*motion[2])/travelSpeed;
      if(project<0&&project>-Math.min(1.8,.24+.11*pace)&&latest.speed>.65){
        const gently=.81*project/travelSpeed;
        dx-=motion[0]*gently;dy-=motion[1]*gently;dz-=motion[2]*gently;
      }
    }
    const d=Math.hypot(dx,dy,dz),smoothing=1-Math.exp(-seconds*(19+Math.min(10,this.jitter*.19)));
    // Real time advances the stream; it cannot buy a large on-screen step
    // on the very first frame after a stalled renderer or relay.
    const recover=bound((now-this.recoverAt)/230,0,1);
    const qrate=.49+.51*recover;
    const correction=bound((d-pace*.115)*1.74,0,7.1);
    const share=Math.min(smoothing,(pace+correction)*qrate*seconds/(d||1));
    q.p[0]+=dx*share;q.p[1]+=dy*share;q.p[2]+=dz*share;
    const stepX=dx*share/seconds,stepY=dy*share/seconds,stepZ=dz*share/seconds;
    const deriv=1-Math.exp(-seconds*13);
    q.vx=mix(q.vx,stepX,deriv);q.vy=mix(q.vy,stepY,deriv);q.vz=mix(q.vz,stepZ,deriv);
    const maxTurn=7.35*seconds,yawStep=bound(unitAngle(yaw-q.yaw)*smoothing,-maxTurn,maxTurn);
    q.yaw+=yawStep;q.turn=mix(q.turn,yawStep/seconds,deriv);
    q.pitch+=bound((pitch-q.pitch)*smoothing,-maxTurn*.8,maxTurn*.8);
    q.speed=mix(q.speed,speed,smoothing);
    q.species=latest.species;q.fresh=now-this.lastArrival<1700;q.visible=now-this.lastArrival<7600;
    q.puff=mix(q.puff??0,q.fresh&&latest.species===PORCUPINE?puff:0,1-Math.exp(-seconds*15));
    while(b.length>4&&b[2].t<draw-480)b.shift();
    return q;
  }
}

// A test archipelago is a room snapshot, not a change to a swimmer's
// position. Pack it in the unused upper ranges of slots 29/30. Seven
// numbered 11-bit fragments cover two 28-bit coordinates, 11-bit bearing
// and checksum. Never apply a partial snapshot or replay a completed one.
const ISLET_BIAS=1<<27,BEARING=Math.PI/1024;
function siteDigest(words,seq){
  return crc16(encoder.encode([seq,...words].join('/')))&1023;
}
function siteFrom(words){
  const X=words[0]|words[1]<<11|(words[4]&63)<<22;
  const Z=words[2]|words[3]<<11|(words[4]>>>6)<<22|(words[6]&1)<<27;
  return {x:(X-ISLET_BIAS)/128,z:(Z-ISLET_BIAS)/128,yaw:(words[5]>=1024?words[5]-2048:words[5])*BEARING};
}
function sitePacket(x,z,yaw,seq){
  if(!valid(x,-786660,786660)||!valid(z,-786660,786660)||!Number.isFinite(yaw))return null;
  const X=ISLET_BIAS+Math.round(x*128),Z=ISLET_BIAS+Math.round(z*128);
  const words=[X&2047,(X>>>11)&2047,Z&2047,(Z>>>11)&2047,(X>>>22)|((Z>>>22)&31)<<6,
    Math.round(unitAngle(yaw)/BEARING)&2047,Z>>>27];
  const digest=siteDigest(words,seq);
  words[6]|=digest<<1;
  return {words,seq,site:siteFrom(words),ack:32768|(seq<<10)|digest,sent:0,done:false};
}
// Hide & seek uses only unused metadata values. Slot 28: 8192..16383
// cannot be admin commands; 40960+ is above all islet ACKs. Slot 30:
// 57344+ is past islet #7. Guest receipts and tags occupy the gap between
// self powers and grants in 31. The relay and regular pose cadence stay put.
const HIDE_PARITY=8192,HIDE_RESULT=12288,HIDE_HELLO=0x3f1c,HIDE_ECHO=0x3f1d,
      HIDE_WORD=40960,HIDE_TAIL=57344,HIDE_ACK=5120,HIDE_DONE=5632,HIDE_MISSING=5888,HIDE_TAG=6144;
const HIDE_WINNERS=["seeker","hider","none"],HIDE_REASONS=["tag","timeout","cancel","left","zone"];
const hideChecksum=w=>crc16(encoder.encode("round-ring/"+w.slice(0,7).join("/")))&32767;
const hideReceipt=(id,digest)=>HIDE_ACK+id+((digest&1)<<8);
function hidePacket(cfg,now){
  const {roundId,hider,species,x,z,startAt}=cfg??{};
  if(!Number.isInteger(roundId)||roundId<1||roundId>255||(hider!=="host"&&hider!=="guest")||
     !Number.isInteger(species)||species<0||species>(REEF_BUILD>=44?PORCUPINE:11)||!valid(x,-POSITION_LIMIT,POSITION_LIMIT)||
     !valid(z,-POSITION_LIMIT,POSITION_LIMIT)||!valid(startAt,Math.max(0,now-1),now+30))return null;
  const X=Math.round(x*32)+0x2000000,Z=Math.round(z*32)+0x2000000,T=Math.round(startAt*62.5);
  const words=[X&4095,(X>>>12)&4095,Z&4095,(Z>>>12)&4095,(X>>>24)|((Z>>>24)<<2)|((T&255)<<4),
    ((T>>>8)&255)|(species<<8),roundId|(hider==="guest"?256:0)];
  const digest=hideChecksum(words);
  words[6]|=(digest&7)<<9;words[7]=digest>>>3;
  // Any eight of the nine words suffice. A skipped poll usually costs
  // one tick, not a whole extra pass. Never apply a partial/mixed snapshot.
  words[8]=words.reduce((a,b)=>a^b,0);
  return {words,ack:hideReceipt(roundId,digest),sent:0,missing:0,
    cfg:{roundId,hider,species,x:(X-0x2000000)/32,z:(Z-0x2000000)/32,startAt:T*.016}};
}
function hideUnpack(parts,now){
  const w=parts.slice(0,8);
  const missing=w.indexOf(-1);
  if(missing!==-1){
    if(parts[8]===-1||w.lastIndexOf(-1)!==missing)return null;
    w[missing]=0;w[missing]=w.reduce((a,b)=>a^b,parts[8]);
  }
  const digest=(w[7]<<3)|(w[6]>>>9);
  w[6]&=511;
  if(hideChecksum(w)!==digest)return null;
  const roundId=w[6]&255,hider=w[6]&256?"guest":"host",species=w[5]>>>8;
  const x=((w[0]|(w[1]<<12)|((w[4]&3)<<24))-0x2000000)/32;
  const z=((w[2]|(w[3]<<12)|(((w[4]>>>2)&3)<<24))-0x2000000)/32;
  // Match the nearest local epoch, including rooms older than one wire cycle.
  const stamp=((w[4]>>>4)|((w[5]&255)<<8))*16;
  const startAt=(stamp+Math.round((now*1000-stamp)/WRAP)*WRAP)*.001;
  if(!roundId||species>(REEF_BUILD>=44?PORCUPINE:11)||Math.max(Math.abs(x),Math.abs(z))>POSITION_LIMIT||!valid(startAt,now-300,now+32))return null;
  return {cfg:{roundId,hider,species,x,z,startAt},ack:hideReceipt(roundId,digest)};
}
function freshHide(){
  return {supported:false,echo:false,hello:0,parts:Array(9).fill(-1),lastAt:-Infinity,lastEnd:0,
    cfg:null,out:null,result:null,receipt:null,missing:0,tag:null,tagSeq:0,tagSeen:-1,tagSerialAt:-Infinity,
    peerActive:false,lastTick:-1,lastAtMs:-Infinity};
}
const messages={version:versionMessage,missing:"Комната не найдена. Проверьте код и оставьте вкладку хозяина открытой.",full:"В комнате уже два игрока.",busy:"Сервер занят. Попробуйте ещё раз.",closed:"Хозяин закрыл комнату. Создайте новую.",service:"Не удалось связаться с сервером лобби."};
export function makeLobby({onLobby=()=>{},onRemote=()=>{},onPresence=()=>{},onProfile=()=>{},onWeather=()=>{},onAdmin=()=>{},onAdminAccess=()=>{},onEcology=()=>{},onPowers=()=>{},onIslets=()=>{},
    onSize=()=>{},onHideSupport=()=>{},onHideRound=()=>{},onHideEnd=()=>{},onHideTag=()=>{}}={}){
  let room=null, mode="idle", role="", linked=false, peerEpoch="", serial=0, timer=0, fails=0, lastTick="";
  let outbound=null, weather=0, remoteWeather=-1, nick="", chunks=profileChunks(""), chunkNo=0, remoteNick="";
  let lifeFrame=0,lifeKey="",woundDue=false;
  let adminOut=null,adminSerial=0,lastAdmin=-1,powersOut=null,powersSerial=0,lastPowers=-1;
  let grant=false,leased=false,grantSent=0,grantEpoch=0;
  let guestWeatherOut=null,guestWeatherSeq=0,lastGuestWeather=-1,metaFrame=0;
  let roomZero=0,worldOffset=null,worldTarget=null,worldRead=0,lastWorldStamp=-1,unwrapped=0;
  let siteOut=null,siteIn=null,siteAck=0,siteSeq=0;
  let hide=freshHide();
  const ecologyOut=[],seenEcology=new Map();
  const incoming=new ProfileIn();
  const restPose={p:[0,-4.6,-18],yaw:0,pitch:0,speed:0,species:0,active:false};
  function resetPeer(){
    const wasSupported=hide.supported;hide=freshHide();
    if(wasSupported)onHideSupport(false);
    siteIn=null;siteAck=0;
    // Keep the host's latest layout for a late swimmer, never another room.
    if(role==="host"&&siteOut){siteOut.done=false;siteOut.sent=0;}
    else siteOut=null;
    lastTick="";remoteWeather=-1;incoming.reset();lifeFrame=0;lifeKey="";woundDue=false;adminOut=null;lastAdmin=-1;powersOut=null;lastPowers=-1;
    const hadAdmin=grant||leased;
    grant=leased=false;grantSent=metaFrame=grantEpoch=0;guestWeatherOut=null;lastGuestWeather=-1;
    ecologyOut.length=0;seenEcology.clear();worldOffset=worldTarget=null;worldRead=0;lastWorldStamp=-1;unwrapped=0;
    if(hadAdmin)onAdminAccess(false);
    if(remoteNick){remoteNick="";onProfile("");}
  }
  function setNickname(input){
    const value=cleanNickname(input);if(value===nick)return;
    nick=value;chunks=profileChunks(nick);chunkNo=0;
  }
  function setWeather(mode){
    if(!room)return false;
    const next=bound(Number(mode)|0,0,REEF_BUILD>=44?PLAIN_NIGHT:3);
    if(role==="host"){weather=next;return true;}
    if(role!=="guest"||!linked||!leased)return false;
    guestWeatherSeq=guestWeatherSeq%1023+1;
    const plainNight=next===PLAIN_NIGHT;
    guestWeatherOut={value:(guestWeatherSeq<<2)|(plainNight?NIGHT_WIRE:next),plainNight,until:performance.now()+2400,frames:0};
    return true;
  }
  function grantAdmin(on){
    if(role!=="host"||!room||!linked)return false;
    if(!on){siteIn=null;siteAck=0;}
    const source=room,epoch=peerEpoch,allow=!!on;
    if(!epoch)return false;
    scaleOrder=scaleOrder.then(async()=>{
      if(room!==source||peerEpoch!==epoch)return;
      try{
        const answer=await ask({...source,a:"scale_grant",epoch,allow});
        if(answer.ok===true&&room===source&&peerEpoch===epoch){
          if(!allow){siteIn=null;siteAck=0;}
          grant=allow;grantEpoch=grantEpoch%2047+1;grantSent=0;onAdminAccess(grant);
        }
      }catch{}
    }).catch(()=>{});
    return true;
  }
  function sendIslets(x,z,yaw){
    if(!room||!(role==="host"||role==="guest"&&linked&&leased))return null;
    const next=sitePacket(x,z,yaw,(siteSeq+1)&7);
    if(!next)return null;
    siteOut=next;siteSeq=next.seq;
    return next.site;
  }
  function siteNote(){
    if(siteAck){const value=siteAck;siteAck=0;return {i:28,value};}
    if(!siteOut||siteOut.done||!linked)return null;
    // After two passes leave ample metadata space for legacy clients,
    // including a peer who doesn't understand this snapshot at all.
    if(siteOut.sent>=14&&metaFrame%3!==0)return null;
    const j=siteOut.sent++%7,n=(7*siteOut.seq+j)*2048+siteOut.words[j];
    return {i:n<61440?29:30,value:4096+n%61440};
  }
  function readSite(m){
    if(!m)return;
    if(m.i===28&&siteOut&&m.value===siteOut.ack){siteOut.done=true;return;}
    if(!(role==="guest"||role==="host"&&grant)||m.value<4096||(m.i!==29&&m.i!==30))return;
    const n=(m.i-29)*61440+m.value-4096,j=(n>>>11)%7,seq=Math.floor(n/(7*2048));
    if(seq>7)return;
    if(!siteIn||siteIn.seq!==seq)siteIn={seq,words:[],mask:0,ack:0};
    if(siteIn.ack){siteAck=siteIn.ack;return;}
    siteIn.words[j]=n&2047;siteIn.mask|=1<<j;
    if(siteIn.mask!==127)return;
    const words=siteIn.words.slice(),digest=words[6]>>>1;
    words[6]&=1;
    if(siteDigest(words,seq)!==digest)return;
    const site=siteFrom(words);
    if(Math.max(Math.abs(site.x),Math.abs(site.z))>786660)return;
    siteAck=siteIn.ack=32768|(seq<<10)|digest;
    // Only a currently delegated guest can request placement. The owner
    // publishes the accepted layout as its authoritative reconnect state.
    if(role==="host")sendIslets(site.x,site.z,site.yaw);
    onIslets(site);
  }
  function adminCommand(value){
    const seq=value&1023,kind=(value>>>10)&3,target=(value&4096)?"guest":"host";
    if(!seq||(kind!==1&&kind!==2&&kind!==3)||(value&32768)||kind!==2&&(value&24576)||((value&8192)&&!(value&16384)))return null;
    let seed=2166136261^Math.imul(seq+kind,0x9e3779b9);
    for(const glyph of room.code)seed=Math.imul(seed^glyph.charCodeAt(0),16777619);
    // A quake has a shared epicentre, not an individual victim. V20 sent
    // the host target bit (0) and ignored it on receipt. Preserve that as
    // medium. With the spare bit set, odd/even serials mean weak/strong.
    // Old peers still recognise a normal quake, without relay changes.
    if(kind===3)return {seq,kind,target:"host",seed:seed>>>0,level:value&4096?(seq&1?1:3):2};
    return {seq,kind,target,seed:seed>>>0,breakHull:kind===2&&(value&16384)?!!(value&8192):undefined};
  }
  function sendAdmin(kind,target,option){
    if(!room||!linked||(role!=="host"&&!(role==="guest"&&leased))||(kind!==1&&kind!==2&&kind!==3)||(target!=="host"&&target!=="guest"))return null;
    if(adminOut&&performance.now()<adminOut.until)return null;
    const level=kind===3&&option!==undefined?option:2;
    if(!Number.isInteger(level)||level<1||level>3)return null;
    adminSerial=adminSerial%1023+1;
    const graded=level!==2;
    if(graded)while((adminSerial&1)!==(level===1?1:0))adminSerial=adminSerial%1023+1;
    const decision=kind===2&&role==="host"&&typeof option==="boolean"?16384|(option?8192:0):0;
    const flag=kind===3?graded:target==="guest";
    const value=adminSerial|(kind<<10)|(flag?4096:0)|decision;
    adminOut={value,until:performance.now()+4350,frames:0};
    return adminCommand(value);
  }
  function sendPowers(change){
    if(!room||!linked||(role!=="host"&&!(role==="guest"&&leased)))return false;
    powersSerial=(powersSerial+1)&7;
    powersOut={value:POWER_GIVE+(powersSerial<<10)+bitsPowers(change),until:performance.now()+3600,next:0};
    return true;
  }
  let scaleOrder=Promise.resolve();
  function authorizeScale(target,size){
    if(!room||!(role==="host"||leased)||!["self","peer"].includes(target)||!Number.isFinite(size))return Promise.resolve(false);
    const source=room;
    const request=scaleOrder.then(async()=>{
      if(room!==source)return false;
      try{return (await ask({...source,a:"scale",target,size:Math.round(size*10)})).ok===true&&room===source;}catch{return false;}
    });
    scaleOrder=request.catch(()=>false);
    return request;
  }
  function observeWorldClock(stamp,now){
    if(lastWorldStamp<0)unwrapped=stamp;
    else{
      const delta=((stamp-lastWorldStamp+WRAP/2+WRAP)%WRAP)-WRAP/2;
      if(delta<0)return;
      unwrapped+=delta;
    }
    lastWorldStamp=stamp;
    const guess=unwrapped+72-now;
    if(worldOffset===null){worldOffset=worldTarget=guess;worldRead=now;}
    else worldTarget+=bound((guess-worldTarget)*.17,-28,28);
  }
  function worldTime(){
    if(!room)return null;
    const now=performance.now();
    if(role==="host")return Math.max(0,now-roomZero)*.001;
    if(worldOffset===null)return null;
    // A new packet may move the time estimate, not the water in one frame.
    // This bound also makes the visible clock monotone through RTT spikes.
    const dt=Math.max(0,now-worldRead);worldRead=now;
    worldOffset+=bound((worldTarget-worldOffset)*(1-Math.exp(-dt*.0058)),-.135*dt,.135*dt);
    return Math.max(0,now+worldOffset)*.001;
  }
  function hideSupported(){return !!(room&&linked&&hide.supported);}
  function hideRound(cfg){
    if(role!=="host"||!hideSupported()||hide.cfg||!outbound?.active||!hide.peerActive)return false;
    const packet=hidePacket(cfg,worldTime());
    if(!packet||packet.cfg.roundId===hide.lastEnd||packet.cfg.startAt<=hide.lastAt)return false;
    hide.out=packet;hide.cfg=packet.cfg;hide.lastAt=packet.cfg.startAt;hide.tagSeen=-1;
    return {...packet.cfg};
  }
  function hideEnd(result){
    const {roundId,winner,reason}=result??{};
    if(role!=="host"||!room||!linked||!hide.cfg||hide.cfg.roundId!==roundId)return false;
    const w=HIDE_WINNERS.indexOf(winner),r=HIDE_REASONS.indexOf(reason);
    if(w<0||r<0)return false;
    hide.result={value:HIDE_RESULT+((r*3+w)<<8)+roundId,sent:0,ack:HIDE_DONE+roundId};
    hide.out=hide.cfg=null;hide.lastEnd=roundId;
    return true;
  }
  function hideTag(roundId){
    if(role!=="guest"||!hideSupported()||!outbound?.active||!hide.peerActive||
       hide.cfg?.hider!=="host"||hide.cfg.roundId!==roundId)return false;
    const now=performance.now();
    if(now-hide.tagSerialAt<300)return false;
    hide.tagSerialAt=now;hide.tagSeq=(hide.tagSeq+1)&7;
    hide.tag={value:HIDE_TAG+(hide.tagSeq<<8)+roundId,left:4,until:now+1050};
    return true;
  }
  function hideNote(now){
    if(!linked)return null;
    if(hide.tag?.left>0&&hide.tag.until>now&&outbound?.active){hide.tag.left--;return {i:31,value:hide.tag.value};}
    if(hide.receipt?.left>0){hide.receipt.left--;return {i:31,value:hide.receipt.value};}
    if(hide.missing){const value=HIDE_MISSING+hide.missing;hide.missing=0;return {i:31,value};}
    // Flush the last result first on an instant rematch. Fall back to
    // occasional repeats so losing the ACK cannot starve ordinary play.
    const end=hide.result;
    if(end&&(end.sent<3||!hide.out&&end.sent<8||metaFrame%11===0)){end.sent++;return {i:28,value:end.value};}
    const p=hide.out;
    if(p&&(p.sent<18||metaFrame%3!==0)){
      // Change word order on each pass to survive periodic skipped poses.
      const n=p.sent++;
      let j=((n%9)*([1,4,7][Math.floor(n/9)%3])+Math.floor(n/9))%9;
      // A guest may hint which words were missed. Never rely on feedback
      // alone: cycle all words too, to recover from corruption or lost ACKs.
      if(n>=9&&p.missing&&n%4!==0){
        j=31-Math.clz32(p.missing&-p.missing);p.missing&=~(1<<j);
      }
      if(j===8)return {i:28,value:HIDE_PARITY+p.words[j]};
      return j<6?{i:28,value:HIDE_WORD+(j<<12)+p.words[j]}:{i:30,value:HIDE_TAIL+((j-6)<<12)+p.words[j]};
    }
    if(hide.echo){hide.echo=false;return {i:28,value:HIDE_ECHO};}
    if(!hide.supported&&(hide.hello++<2||hide.hello%11===0))return {i:28,value:HIDE_HELLO};
    return null;
  }
  function readHide(a,now){
    // The relay's seat and epoch determine authority, not the grant flag or
    // any field a player may set. Discard out-of-order/duplicate tick data.
    if(hide.lastTick!==-1&&now-hide.lastAtMs<WRAP/2&&
       ((a.tick-hide.lastTick+WRAP*1.5)%WRAP)-WRAP/2<=0)return;
    hide.lastTick=a.tick;hide.lastAtMs=now;hide.peerActive=a.active;
    const m=a.meta;if(!m)return;
    const {i,value:v}=m;
    if(i===28&&(v===HIDE_HELLO||v===HIDE_ECHO)){
      if(v===HIDE_HELLO)hide.echo=true;
      // A waiting host polls slowly. Its first cached pose may be nearly
      // a second old. This is our first known post-connection clock sample.
      if(!hide.supported&&role==="guest"&&lastWorldStamp===a.tick)
        worldTarget=Math.max(worldTarget,unwrapped+72-now);
      if(!hide.supported){hide.supported=true;onHideSupport(true);}
      return;
    }
    if(role==="host"){
      if(i!==31)return;
      if(v===hide.out?.ack){hide.out=null;hide.result=null;return;}
      if(v===hide.result?.ack){hide.result=null;return;}
      if(hide.out&&v>=HIDE_MISSING&&v<HIDE_TAG){hide.out.missing=v&255;return;}
      const id=v&255;
      if(v>=HIDE_TAG&&v<POWER_GIVE&&hide.cfg?.hider==="host"&&hide.cfg.roundId===id&&
          hide.tagSeen!==v&&outbound?.active&&a.active&&a.p.every((x,j)=>Math.abs(x)<=(j===1?250:POSITION_LIMIT))){
        hide.tagSeen=v;onHideTag(id,a);
      }
      return;
    }
    if(role!=="guest")return;
    if(i===28&&v>=HIDE_RESULT&&v<HIDE_RESULT+15*256){
      const roundId=v&255,k=(v-HIDE_RESULT)>>>8;
      if(!roundId||hide.cfg&&hide.cfg.roundId!==roundId)return;
      hide.receipt={value:HIDE_DONE+roundId,left:2};
      if(hide.lastEnd===roundId&&!hide.cfg)return;
      hide.lastEnd=roundId;hide.parts.fill(-1);hide.tag=null;hide.missing=0;
      if(!hide.cfg)return;
      hide.cfg=null;
      onHideEnd({roundId,winner:HIDE_WINNERS[k%3],reason:HIDE_REASONS[Math.floor(k/3)]});
      return;
    }
    if(i===28&&v>=HIDE_WORD)hide.parts[(v-HIDE_WORD)>>>12]=v&4095;
    else if(i===30&&v>=HIDE_TAIL)hide.parts[6+((v-HIDE_TAIL)>>>12)]=v&4095;
    else if(i===28&&v>=HIDE_PARITY&&v<HIDE_RESULT)hide.parts[8]=v&4095;
    else return;
    const next=hideUnpack(hide.parts,worldTime());
    hide.missing=0;
    if(!next){
      for(let j=0;j<8;j++)if(hide.parts[j]<0)hide.missing|=1<<j;
      return;
    }
    if(next.cfg.roundId===hide.lastEnd||next.cfg.startAt<hide.lastAt)return;
    const {cfg,ack}=next;
    if(!a.active||!outbound?.active)return;
    if(!hide.supported){hide.supported=true;onHideSupport(true);}
    hide.receipt={value:ack,left:2};
    if(cfg.startAt===hide.lastAt)return;
    if(hide.cfg)onHideEnd({roundId:hide.cfg.roundId,winner:"none",reason:"cancel"});
    hide.cfg=cfg;hide.lastAt=cfg.startAt;hide.tag=null;
    onHideRound({...cfg});
  }
  function markEcology(mark){
    if(!room||!linked||!Number.isInteger(mark)||mark<=0||mark>65535)return false;
    if(ecologyOut.some(s=>s.mark===mark))return true;
    if(ecologyOut.length===8)ecologyOut.shift();
    ecologyOut.push({mark,until:performance.now()+3300,next:0});
    return true;
  }
  function packet(){
    // Advance on transport ticks, not animation frames: every fragment really gets sent.
    const x=outbound??restPose;
    const key=(x.hurtSerial??0)+"/"+(x.health===0)+"/"+(x.health===100);
    let m=null;
    if(Number.isFinite(x.health)){
      // Send new contacts immediately, then repeat the pair to survive loss.
      if(key!==lifeKey||lifeFrame%4===0||x.health===0){
        m=lifeMeta(x);lifeKey=key;woundDue=Number.isInteger(x.wound);
      }else if(woundDue){
        m=lifeMeta(x,true);woundDue=false;
      }
      lifeFrame++;
    }
    // Use one existing metadata slot. Health, weather and names still
    // interleave; repeats survive a skipped relay sample, not replayed damage.
    metaFrame++;
    const now=performance.now();
    for(let i=ecologyOut.length-1;i>=0;i--)if(ecologyOut[i].until<=now)ecologyOut.splice(i,1);
    const eco=ecologyOut.find(s=>s.next<=now);
    if(eco&&metaFrame%3===0){m={i:31,value:eco.mark};eco.next=now+500;}
    if(adminOut&&performance.now()<adminOut.until&&adminOut.frames++%4===0)m={i:28,value:adminOut.value};
    if(role==="guest"&&guestWeatherOut&&performance.now()<guestWeatherOut.until&&guestWeatherOut.frames++%4===0){
      m={i:30,value:guestWeatherOut.value,plainNight:guestWeatherOut.plainNight};
    }
    if(role==="host"&&grantEpoch>0&&(grantSent<3||metaFrame%10===0)){
      m={i:29,value:(grantEpoch<<1)|Number(grant)};grantSent++;
    }
    // If another command took this slot, retry on the next free poll;
    // otherwise a simultaneous admin event can mask every power repeat.
    if(powersOut&&performance.now()<powersOut.until&&(role==="host"||leased)&&metaFrame>=powersOut.next&&(!m||m.i===26&&x.health>0)){
      m={i:31,value:powersOut.value};powersOut.next=metaFrame+4;
    }
    if(!m||m.i===26&&x.health===0&&metaFrame%2===0)m=hideNote(now)??m;
    if(!m&&(siteAck||siteOut&&!siteOut.done))m=siteNote();
    if(!m&&metaFrame%7===0&&x.powers)m={i:31,value:POWER_STATE+bitsPowers(x.powers)};
    if(!m){const i=chunkNo++%chunks.length;m={i,value:chunks[i]};}
    return {p:encode(x,Math.max(0,performance.now()-roomZero),{...m,weather:role==="host"?weather:0}),e:[]};
  }
  function tell(state,text){mode=state;onLobby({state,text,role,code:room?formatInvite(room.code):""});}
  function updatePresence(state){if(state!==linked){linked=state;onPresence(state);}}
  async function ask(payload,keepalive=false){
    const c=keepalive?null:new AbortController();
    const t=c?setTimeout(()=>c.abort(),6800):0;
    try{
      const r=await fetch(GATEWAY,{method:"POST",headers:{"Content-Type":"text/plain;charset=UTF-8"},mode:"cors",credentials:"omit",cache:"no-store",keepalive,signal:c?.signal,body:JSON.stringify({...payload,build:REEF_BUILD})});
      const a=await r.json();
      if(!r.ok)throw Object.assign(new Error(a?.error||"service"),{code:a?.error});
      return a;
    }finally{clearTimeout(t);}
  }
  function leave(user=true){
    serial++;clearTimeout(timer);const old=room;room=null;role="";peerEpoch="";chunkNo=0;fails=0;outbound=null;weather=0;resetPeer();updatePresence(false);
    if(old)ask({...old,a:"leave"},true).catch(()=>{});
    if(user)tell("idle","Создайте комнату или введите код друга.");
  }
  function fail(txt){leave(false);tell("error",txt);}
  function timerFor(id,time){clearTimeout(timer);timer=setTimeout(()=>step(id),time);}
  async function start(task,key=""){
    if(task==="join"){
      const invite=readInvite(key);
      if(invite.error)return tell("error",invite.error==="version"?versionMessage:"Введи код лобби целиком, например "+formatInvite("ABCD2345")+".");
      key=invite.code;
    }
    leave(false);const id=serial;
    role=task==="create"?"host":"guest";tell("connecting",role==="host"?"Открываю комнату…":"Ищу комнату…");
    try{
      const v=await ask(task==="create"?{a:"create"}:{a:"join",code:key});
      if(id!==serial){if(v.token)ask({...v,a:"leave"},true).catch(()=>{});return;}
      if(!CODE.test(v.code)||typeof v.token!=="string"||v.role!==role)throw Error("invalid");
      if(v.build!==REEF_BUILD)throw Object.assign(Error("version"),{code:"version"});
      room={code:v.code,token:v.token,role};roomZero=performance.now();
      if(role==="host")tell("waiting","Передайте код другу. Он зайдёт по этой же ссылке.");
      timerFor(id,0);return true;
    }catch(e){if(id===serial)fail(messages[e.code]||"Не удалось связаться с сервером. Проверьте интернет и попробуйте ещё раз.");}
  }
  async function step(id){
    if(id!==serial||!room)return;
    const started=performance.now();
    try{
      const v=await ask({...room,a:"tick",f:packet()});
      if(id!==serial||!room)return;
      fails=0;
      const connected=Boolean(v.connected);
      if(connected&&peerEpoch&&peerEpoch!==v.epoch){updatePresence(false);resetPeer();}
      const confirmedSize=n=>Number.isInteger(n)&&n>=10&&n<=30?n/10:1;
      const syncSize=()=>onSize(confirmedSize(v.scale?.self),connected?confirmedSize(v.scale?.peer):1);
      if(!connected){
        if(linked){resetPeer();peerEpoch="";}
        updatePresence(false);syncSize();
        if(role==="host"&&mode!=="waiting")tell("waiting","Друг покинул комнату. Код всё ещё действует.");
      }else{
        peerEpoch=v.epoch;
        updatePresence(true);syncSize();
        if(mode!=="connected")tell("connected","Друг подключился. Теперь можно нырять вместе.");
        const a=decode(v.frame?.p);
        if(a){
          a.growth=confirmedSize(v.scale?.peer);
          if(a.powers)a.powers.size=a.growth;
          if(Number.isInteger(v.peerSpecies)&&v.peerSpecies>=0&&v.peerSpecies<=(REEF_BUILD>=44?PORCUPINE:REEF_BUILD>=37?12:11)){
            a.species=v.peerSpecies;
            if(a.species!==PORCUPINE)a.puff=0;
          }
        }
        if(a&&(`${a.tick}/${a.active}`!==lastTick)){
          lastTick=`${a.tick}/${a.active}`;
          const now=performance.now();
          if(role==="guest")observeWorldClock(a.tick,now);
          const name=incoming.push(a.meta);
          if(name!==remoteNick){remoteNick=name;onProfile(name);}
          // Only the relay's host peer may set weather. Guest packets never change the host's world.
          if(role==="guest"&&a.meta&&a.meta.weather!==remoteWeather){
            remoteWeather=a.meta.weather;onWeather(remoteWeather);
          }
          onRemote(a,now);
          readHide(a,now);
          readSite(a.meta);
          if((role==="guest"||role==="host"&&grant)&&a.meta?.i===28){
            const event=adminCommand(a.meta.value);
            if(event&&event.seq!==lastAdmin){lastAdmin=event.seq;onAdmin(event);}
          }
          if(role==="guest"&&a.meta?.i===29&&a.meta.value>=2&&a.meta.value<4096){
            const next=!!(a.meta.value&1);
            if(leased!==next){leased=next;if(!leased){guestWeatherOut=null;adminOut=null;siteOut=null;}onAdminAccess(leased);}
          }
          if(role==="host"&&grant&&a.meta?.i===30&&a.meta.value>=4&&a.meta.value<4096){
            const id=a.meta.value>>>2;
            if(id!==lastGuestWeather){
              lastGuestWeather=id;
              const mode=a.meta.value&3;
              weather=a.plainNight&&mode===NIGHT_WIRE?PLAIN_NIGHT:mode;onWeather(weather);
            }
          }
          if((role==="guest"||role==="host"&&grant)&&a.meta?.i===31&&a.meta.value>=POWER_GIVE&&a.meta.value<16384){
            const value=a.meta.value-POWER_GIVE,change=fromPowerBits(value);
            if(change&&value!==lastPowers){lastPowers=value;onPowers(change);}
          }
          if(a.meta?.i===31&&a.meta.value>=16384){
            const mark=a.meta.value,prior=seenEcology.get(mark)??-Infinity;
            if(now-prior>5000){seenEcology.set(mark,now);onEcology(mark,a);}
            if(seenEcology.size>160)seenEcology.delete(seenEcology.keys().next().value);
          }
        }
      }
      // Keep one request in flight. RTT counts as part of the poll period;
      // do not spend another full period waiting after a slow response.
      const rtt=performance.now()-started;
      timerFor(id,connected?(outbound?.active?bound(148-rtt,26,125):180):920);
    }catch(e){
      if(id!==serial)return;
      if(e.code==="closed"||e.code==="version"||++fails>=5){fail(messages[e.code]||"Связь с комнатой прервалась.");return;}
      timerFor(id,Math.min(1600,300*fails));
    }
  }
  addEventListener("pagehide",()=>leave(false));
  return {create:()=>start("create"),join:v=>start("join",v),
    leave,isUp:()=>linked,role:()=>role,hasRoom:()=>!!room,
    inviteSeat:()=>room&&role==="host"&&room.role==="host"?{code:room.code,hostToken:room.token}:null,
    nickname:setNickname,weather:setWeather,admin:sendAdmin,powers:sendPowers,
    grantAdmin,authorizeScale,worldTime,markEcology,islets:sendIslets,hideSupported,hideRound,hideEnd,hideTag,
    adminAllowed:()=>role==="host"||role==="guest"&&leased,granted:()=>role==="host"?grant:leased,
    pose:x=>{outbound=x;}};
}

export const poseWire={encode,decode,profileChunks};
