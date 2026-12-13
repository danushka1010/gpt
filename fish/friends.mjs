const maybeKey=v=>typeof v==="string"&&/^[a-f0-9]{32}$/.test(v);
const groups=["friends","incoming","outgoing"];
const info={
  invalid_nick:"Укажи полный публичный ник: от 2 до 18 символов.",
  friend_not_found:"Такого публичного ника не найдено. Проверь написание.",
  friend_self:"Себя добавить в друзья нельзя.",
  friend_exists:"Этот игрок уже у тебя в друзьях.",
  friend_sent:"Ты уже отправил этому игроку заявку.",
  friend_received:"Этот игрок уже прислал тебе заявку. Она во входящих.",
  friend_unavailable:"Действие сейчас недоступно. Обнови список и попробуй позже.",
  invalid_friend:"Не удалось прочитать заявку. Обнови список.",
  session:"Войди заново, чтобы увидеть друзей.",
  version:"Обнови игру до последней версии.",
  rate:"Слишком много действий подряд. Подожди немного.",
  offline:"Нет связи с сервером. Попробуй обновить список.",
  service:"Список друзей временно недоступен."
};
const emptyText={
  friends:["Пока никого","Введи точный ник друга и дождись, пока он примет заявку."],
  incoming:["Нет входящих заявок","Здесь появятся приглашения от других игроков."],
  outgoing:["Нет отправленных заявок","Здесь можно посмотреть и отменить свои приглашения."]
};
const saved={
  send:"Заявка отправлена. Друг появится в списке после подтверждения.",
  accept:"Заявка принята. Игрок добавлен в друзья.",
  reject:"Заявка отклонена.",
  cancel:"Заявка отозвана.",
  remove:"Игрок удалён из друзей."
};
const el=(name,cls,text)=>{
  const n=document.createElement(name);
  if(cls)n.className=cls;if(text)n.textContent=text;return n;
};
const cleanNick=nick=>typeof nick==="string"?nick.normalize("NFKC").trim().replace(/ +/g," "):"";
const validNick=nick=>typeof nick==="string"&&/^[a-zа-яё0-9 ._-]{2,18}$/iu.test(nick);
function readRoster(data){
  const answer={};const seen=new Set();
  for(const key of groups){
    if(!Array.isArray(data?.[key])||data[key].length>96)throw Error("service");
    answer[key]=[];
    for(const row of data[key]){
      if(!maybeKey(row?.key)||!validNick(row?.nick)||seen.has(row.key))continue;
      seen.add(row.key);answer[key].push({key:row.key,nick:row.nick});
    }
  }
  return answer;
}

export function createFriendsPane({request,session,current,openAccount,expired}){
  const pane=document.getElementById("friendsPane"),$=id=>document.getElementById(id);
  const account=$("friendSignin"),guest=$("friendGuest"),content=$("friendMember");
  const form=$("friendForm"),input=$("friendNick"),send=$("sendFriend"),refresh=$("friendRefresh");
  const status=$("friendStatus"),list=$("friendRows"),empty=$("friendEmpty");
  const filters=Array.from(pane.querySelectorAll("button[data-friend-group]"));
  let active=false,busy=false,generation=0,roster=null,tab="friends",confirm=null,owned="";
  function message(text="",warning=false){
    status.textContent=text;status.toggleAttribute("data-error",warning);
  }
  const member=()=>Boolean(session()&&current());
  function controls(){
    if(busy)pane.setAttribute("aria-busy","true");else pane.removeAttribute("aria-busy");
    [guest.hidden,content.hidden]=[member(),!member()];
    refresh.hidden=!member();
    refresh.disabled=send.disabled=busy;
    input.readOnly=busy;
    for(const b of list.querySelectorAll("button"))b.disabled=busy;
  }
  function button(name,work,strong=false){
    const b=el("button",strong?"friend-action friend-primary":"friend-action",name);
    b.type="button";b.addEventListener("click",work);return b;
  }
  function render(){
    for(const b of filters){
      const g=b.dataset.friendGroup,n=roster?.[g].length??0;
      b.setAttribute("aria-pressed",String(g===tab));
      b.querySelector("span").textContent=String(n);
      b.querySelector("span").hidden=!n;
    }
    const items=roster?.[tab]??[],bio=emptyText[tab];
    empty.hidden=Boolean(items.length)||busy&&!roster;
    empty.firstElementChild.textContent=bio[0];empty.lastElementChild.textContent=bio[1];
    const entries=[];
    for(const row of items){
      const li=el("li","friend-row");li.dataset.relation=row.key;
      const portrait=el("span","friend-initial",row.nick[0]?.toUpperCase()??"•");
      portrait.setAttribute("aria-hidden","true");
      const name=el("strong","friend-nick",row.nick);
      const actions=el("div","friend-actions");
      if(tab==="incoming"){
        actions.append(button("Принять",()=>run("accept",row.key),true),
          button("Отклонить",()=>run("reject",row.key)));
      }else if(tab==="outgoing")actions.append(button("Отозвать",()=>run("cancel",row.key)));
      else if(confirm!==row.key)actions.append(button("Удалить",()=>{
        confirm=row.key;render();list.querySelector("[data-confirm-cancel]")?.focus({preventScroll:true});
      }));
      else {
        const keep=button("Отмена",()=>{
          confirm=null;render();list.querySelector('[data-relation="'+row.key+'"] button')?.focus({preventScroll:true});
        });keep.dataset.confirmCancel="";
        actions.append(button("Да, удалить",()=>run("remove",row.key),true),keep);
      }
      for(const b of actions.children)b.setAttribute("aria-label",b.textContent+" · "+row.nick);
      li.append(portrait,name,actions);entries.push(li);
    }
    list.replaceChildren(...entries);
    controls();
  }
  function select(next){if(!groups.includes(next)||next===tab)return;tab=next;confirm=null;render();}
  async function run(op,key=null){
    const token=session();
    if(!active||!member()||busy||!token)return;
    const nick=op==="send"?cleanNick(input.value):"";
    if(op==="send"&&!validNick(nick)){
      message(info.invalid_nick,true);input.setAttribute("aria-invalid","true");input.focus();return;
    }
    if(!["list","send"].includes(op)&&!maybeKey(key))return;
    const step=++generation;
    const stillHere=()=>active&&step===generation&&token===session();
    busy=true;input.removeAttribute("aria-invalid");
    message(op==="list"?"Обновляем список…":"Сохраняем…");
    if(roster)controls();else render();
    try{
      const data=await request({a:"friend",op,session:token,...(op==="send"?{nick}:key?{key}:{})});
      if(!stillHere())return;
      roster=readRoster(data);confirm=null;
      if(op==="send"){input.value="";tab="outgoing";}
      else if(op==="accept")tab="friends";
      message(saved[op]??"");
    }catch(error){
      if(!stillHere())return;
      if(error.message==="session"){expired(token);return;}
      message(info[error.message]??info.service,true);
      if(["friend_received","friend_exists","friend_sent","friend_unavailable"].includes(error.message)){
        // A pending request may have arrived since the last manual refresh.
        // Read the latest view; do not turn a duplicate or crossing invite into acceptance.
        try{
          const next=await request({a:"friend",op:"list",session:token});
          if(stillHere()){
            roster=readRoster(next);confirm=null;
            if(error.message==="friend_received")tab="incoming";
          }
        }catch{}
      }
      if(op==="send"&&["invalid_nick","friend_not_found","friend_self"].includes(error.message))
        input.setAttribute("aria-invalid","true");
    }finally{
      if(stillHere()){
        busy=false;render();
        if(op==="send"&&input.hasAttribute("aria-invalid"))input.focus({preventScroll:true});
      }
    }
  }
  function clear(){
    generation++;busy=false;roster=null;confirm=null;tab="friends";input.value="";
    input.removeAttribute("aria-invalid");message();render();
  }
  function identityChanged(){
    const key=member()?session():"";
    if(key===owned){controls();return;}
    owned=key;clear();
    if(active&&key)run("list");
  }
  function show(visible){
    if(active===visible){if(active)identityChanged();return;}
    active=visible;owned=member()?session():"";clear();
    if(active&&owned)run("list");
  }
  for(const b of filters)b.addEventListener("click",()=>select(b.dataset.friendGroup));
  input.addEventListener("input",()=>{input.removeAttribute("aria-invalid");if(!busy)message();});
  form.addEventListener("submit",event=>{event.preventDefault();run("send");});
  refresh.addEventListener("click",()=>run("list"));
  account.addEventListener("click",()=>openAccount());
  return {show,identityChanged};
}
