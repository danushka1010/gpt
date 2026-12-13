// Authenticated one-to-one lobby inbox. Room seat tokens never enter the DOM
// or storage; the receiver only gets a validated room code after accepting.
const relationKey=value=>typeof value==="string"&&/^[a-f0-9]{32}$/.test(value);
const roomCode=value=>typeof value==="string"&&/^[23456789ABCDEFGHJKMNPQRSTUVWXYZ]{8}$/.test(value);
const publicNick=value=>typeof value==="string"&&/^[a-zа-яё0-9 ._-]{2,18}$/iu.test(value);
const PERIOD=15_000, RETRY=60_000;
const MESSAGES=Object.freeze({
  invalid_invite:"Приглашение больше не открывается. Обнови список.",
  invite_unavailable:"Это приглашение больше не действует. Попроси друга пригласить снова.",
  not_friend:"Пригласить можно только подтверждённого друга.",
  room_unavailable:"Свободного места в лобби нет или лобби уже закрыто. Попробуй снова.",
  invite_sent:"Приглашение уже отправлено. Оно во вкладке «Лобби».",
  rate:"Слишком много действий подряд. Подожди немного.",
  version:"Обнови игру и попробуй ещё раз.",
  offline:"Нет связи с сервером. Попробуй ещё раз.",
  service:"Не удалось обработать приглашение. Попробуй ещё раз."
});
function parseInbox(data){
  const seen=new Set(), result={incoming:[],outgoing:[]};
  for(const kind of ["incoming","outgoing"]){
    const list=data?.[kind];
    if(!Array.isArray(list)||list.length>96)throw Error("service");
    for(const row of list){
      if(!relationKey(row?.key)||!publicNick(row?.nick)||seen.has(row.key))continue;
      seen.add(row.key);result[kind].push({key:row.key,nick:row.nick});
    }
  }
  return result;
}
const livePage=()=>!document.hidden;
const make=(tag,cls,body="")=>{
  const e=document.createElement(tag);
  if(cls)e.className=cls;
  e.textContent=body;
  return e;
};
export function createLobbyInvites({
  request,session,current,eligible,canAccept,prepare,onAccept,onSent,onExpired,
  onChange,onOpen,message,protocol
}){
  const $=id=>document.getElementById(id), banner=$("friendLobbyBanner"), inbox=$("friendLobbyInbox");
  const incoming=$("friendLobbyIncoming"), outgoing=$("friendLobbyOutgoing");
  const inEmpty=$("friendLobbyIncomingEmpty"), outEmpty=$("friendLobbyOutgoingEmpty");
  const inboxNote=$("friendLobbyInboxNote"), dismiss=$("friendLobbyOpen");
  const badge=$("friendLobbyBadge"), lobbyBadge=$("lobbyFriendBadge"), tabBadge=$("friendTabLobbyBadge");
  let state={incoming:[],outgoing:[]}, pending="", timer=0, started=0, generation=0;
  let owner="", retry=null, inboxVisible=false, away=false;
  const keyFor=()=>eligible()&&!away&&current()&&session()||"";
  const count=()=>state.incoming.length;
  const button=(text,descriptor,run,strong=false)=>{
    const b=make("button",strong?"friend-action friend-primary":"friend-action",text);
    b.type="button";b.setAttribute("aria-label",text+" · "+descriptor);b.addEventListener("click",run);
    b.disabled=!!pending;
    return b;
  };
  function inviteRow(row,kind){
    const li=make("li","friend-row friend-lobby-row");
    li.dataset.invite=row.key;
    const initial=make("span","friend-initial",row.nick[0]?.toUpperCase()||"•");
    initial.setAttribute("aria-hidden","true");
    const who=make("span","friend-lobby-who");
    who.append(make("strong","friend-nick",row.nick),make("small","friend-caption",
      kind==="in"?"Приглашает тебя в лобби":kind==="retry"?"Приглашение принято":"Ждём ответа"));
    const actions=make("div","friend-actions");
    if(kind==="in"){
      const join=button("Принять и войти",row.nick,()=>operate("accept",row),true);
      actions.append(join,button("Отклонить",row.nick,()=>operate("decline",row)));
    }else if(kind==="retry")actions.append(button("Подключиться снова",row.nick,()=>operate("retry",row),true));
    else actions.append(button("Отозвать",row.nick,()=>operate("cancel",row)));
    li.append(initial,who,actions);
    return li;
  }
  function render(){
    if(retry&&Date.now()>=retry.until)retry=null;
    const total=count();
    for(const b of [badge,lobbyBadge,tabBadge]){
      b.hidden=!total;
      b.textContent=total>99?"99+":String(total);
    }
    $("accountBtn").toggleAttribute("data-lobby-invited",!!total);
    if(total)$("accountBtn").setAttribute("aria-description","Есть приглашения в лобби: "+total);
    else $("accountBtn").removeAttribute("aria-description");
    inbox.hidden=!inboxVisible;
    banner.hidden=inboxVisible||!total;
    $("friendLobbyCount").textContent=String(total);
    if(inboxVisible){
      incoming.replaceChildren(...state.incoming.map(row=>inviteRow(row,"in")),...(retry?[inviteRow(retry,"retry")]:[]));
      outgoing.replaceChildren(...state.outgoing.map(row=>inviteRow(row,"out")));
      inEmpty.hidden=!!state.incoming.length||!!retry;
      outEmpty.hidden=!!state.outgoing.length;
      const joinBlocked=typeof canAccept==="function"&&!canAccept()&&!retry;
      inboxNote.textContent=joinBlocked&&state.incoming.length
        ?"Ты уже в лобби. Выйди из него, чтобы принять другое приглашение."
        :"Друг подключится по приглашению. Вводить или пересылать код не нужно.";
    }
    onChange?.();
  }
  function reset(next){
    const changed=owner!==next;
    clearTimeout(timer);timer=0;
    if(!changed)return;
    generation++;owner=next;pending="";started=0;retry=null;
    state={incoming:[],outgoing:[]};
    render();
  }
  function schedule(){
    clearTimeout(timer);timer=0;
    if(!owner||!keyFor()||!livePage())return;
    timer=setTimeout(()=>refresh(false),Math.max(1000,PERIOD-(Date.now()-started)));
  }
  function update(){
    const next=keyFor();
    if(next!==owner)reset(next);
    if(!owner||pending||!livePage()){clearTimeout(timer);return;}
    if(Date.now()-started>=PERIOD)refresh(false);
    else schedule();
  }
  function authed(key,epoch){return owner===key&&keyFor()===key&&generation===epoch;}
  async function refresh(showStatus=false){
    const key=keyFor();
    if(!key||pending||!livePage())return;
    if(key!==owner)reset(key);
    const epoch=generation;
    pending="list";started=Date.now();
    if(showStatus)message("Обновляем приглашения…");
    try{
      const data=await request({a:"invite",op:"list",session:key});
      if(!authed(key,epoch))return;
      state=parseInbox(data);
      if(showStatus)message();
    }catch(error){
      if(!authed(key,epoch))return;
      if(error?.message==="session")onExpired?.(key);
      else if(showStatus)message(MESSAGES[error?.message]||MESSAGES.service,true);
    }finally{
      if(authed(key,epoch)){pending="";render();schedule();}
    }
  }
  function applyList(data){
    state=parseInbox(data);
  }
  async function connect(item,key,epoch){
    if(!roomCode(item?.code))throw Error("invalid_invite");
    if(!authed(key,epoch))return;
    retry=item;
    const joined=await onAccept?.({code:item.code,session:key});
    if(!authed(key,epoch))return;
    if(joined!==true)throw Error("room_unavailable");
    retry=null;message("Приглашение принято. Ты в лобби.");
  }
  async function operate(op,row){
    const key=keyFor();
    if(!key||owner!==key||!relationKey(row?.key)||(pending&&pending!=="list"))return;
    const joining=op==="accept"||op==="retry";
    if(joining&&typeof canAccept==="function"&&!canAccept()){
      message("Выйди из текущего лобби, чтобы принять приглашение.",true);
      return;
    }
    const epoch=++generation;
    pending=op;started=Date.now();render();
    message(op==="send"?"Готовим лобби…":joining?"Подключаемся к лобби…":"Обновляем приглашения…");
    try{
      if(op==="retry"){
        if(!retry||retry.key!==row.key||Date.now()>=retry.until)throw Error("invite_unavailable");
        await connect(retry,key,epoch);return;
      }
      let extra={};
      if(op==="send"){
        if(typeof prepare!=="function")throw Error("room_unavailable");
        const ready=await prepare({friend:row.key,session:key});
        if(!authed(key,epoch))return;
        if(!roomCode(ready?.code)||!relationKey(ready?.hostToken))throw Error("room_unavailable");
        extra={code:ready.code,hostToken:ready.hostToken};
        message("Отправляем приглашение…");
      }
      const data=await request({a:"invite",op,key:row.key,session:key,...extra});
      if(!authed(key,epoch))return;
      applyList(data);
      if(op==="send"){
        message("Приглашение отправлено: "+row.nick+".");
        onSent?.({friend:row.key,nick:row.nick});
      }else if(op==="accept"){
        if(data.build!==protocol)throw Error("version");
        await connect({key:row.key,nick:row.nick,code:data.code,until:Date.now()+RETRY},key,epoch);
      }else message(op==="decline"?"Приглашение отклонено.":"Приглашение отозвано.");
    }catch(error){
      if(!authed(key,epoch))return;
      const code=error?.message;
      if(code==="session"){onExpired?.(key);return;}
      message(retry&&joining&&code==="room_unavailable"
        ?"Не удалось войти в лобби. Можно подключиться ещё раз, пока оно открыто."
        :MESSAGES[code]||MESSAGES.service,true);
      if(["invite_unavailable","invite_sent","not_friend"].includes(code)){
        try{
          const data=await request({a:"invite",op:"list",session:key});
          if(authed(key,epoch))applyList(data);
        }catch{}
      }
    }finally{
      if(authed(key,epoch)){pending="";render();schedule();}
    }
  }
  dismiss.addEventListener("click",()=>onOpen?.());
  document.addEventListener("visibilitychange",update);
  window.addEventListener("pagehide",()=>{away=true;update();});
  window.addEventListener("pageshow",()=>{away=false;update();});
  function show(visible){
    const previous=inboxVisible;
    inboxVisible=visible;
    update();render();
    if(visible&&!previous&&!started)refresh(false);
  }
  return {show,update,count,refresh,send:(row)=>operate("send",row),busy:()=>!!pending&&pending!=="list"};
}

