// Presentation for the authenticated owner. Authorization, password checks,
// target binding, and all player state are owned by the account service.
import {REEF_CARD_THEMES} from "./player-card.mjs?v=46";

const normalize=value=>String(value??"").normalize("NFKC").trim().replace(/ +/g," ");
const validNick=value=>/^[a-zа-яё0-9 ._-]{2,18}$/u.test(value.toLowerCase());
const frameNames=[
  null,
  ["Королевская","королевскую","#ffda8a"],
  ["Серебряная","серебряную","#c9e7ff"],
  ["Бронзовая","бронзовую","#edb18f"]
];
const deadlines=Object.freeze({"10m":"10 минут","24h":"24 часа",permanent:"бессрочно"});
const maxBanUntil=Date.UTC(9999,11,31,23,59,59);
const durationUnits=Object.freeze({
  seconds:[1000,"секунду","секунды","секунд"],
  minutes:[60_000,"минуту","минуты","минут"],
  hours:[3_600_000,"час","часа","часов"],
  days:[86_400_000,"день","дня","дней"],
  weeks:[604_800_000,"неделю","недели","недель"]
});
const pluralRu=new Intl.PluralRules("ru");
const numberRu=new Intl.NumberFormat("ru");
const localDate=new Intl.DateTimeFormat("ru-RU",{day:"numeric",month:"short",year:"numeric",hour:"2-digit",minute:"2-digit",second:"2-digit"});
const themes=Object.entries(REEF_CARD_THEMES).filter(([key])=>key!=="lagoon");
const shield='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3 4.5 6v5.1c0 4.2 2.7 7.4 7.5 9.9 4.8-2.5 7.5-5.7 7.5-9.9V6L12 3Z"/><path d="m8.7 11.5 2.2 2.2 4.4-4.5"/></svg>';
const xIcon='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m7 7 10 10m0-10L7 17"/></svg>';
const nextIcon='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m10 6 6 6-6 6"/></svg>';
const frameIcon='<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12.6" r="7"/><path d="m8.4 5 .7-2 2.9 1.2L14.9 3l.7 2m-10 9.7q-.3 4.1 3.6 5M18.4 14.7q.3 4.1-3.6 5M10 19.5l2 2 2-2"/></svg>';
const messages=Object.freeze({
  auth:"Пароль твоего профиля не подошёл. Попробуй ещё раз.",
  forbidden:"Доступ к панели есть только у владельца.",
  rate:"Слишком много запросов. Попробуй чуть позже.",
  invalid_nick:"Введи точный ник игрока, а не его логин.",
  invalid:"Не получилось выполнить это действие. Проверь данные.",
  version:"Обнови страницу игры и попробуй ещё раз.",
  offline:"Нет связи с сервером. Проверь подключение и попробуй ещё раз.",
  service:"Запрос не подтверждён. Попробуй ещё раз."
});
const errorMessage=code=>Object.hasOwn(messages,code)?messages[code]:messages.service;
function unpack(raw){
  if(!raw||typeof raw.ref!=="string"||!raw.ref||raw.ref.length>1024||
     typeof raw.nick!=="string"||!validNick(raw.nick)||!Array.isArray(raw.bonusFrames)||
     !Array.isArray(raw.themeGrants)||!Array.isArray(raw.unlockedThemes)||
     typeof raw.fisherGranted!=="boolean"||typeof raw.fisherUnlocked!=="boolean")throw Error("service");
  const ban=raw.ban;
  if(ban!==null&&(!ban||typeof ban!=="object"||
    (ban.until!==null&&(!Number.isSafeInteger(ban.until)||ban.until<1||ban.until>8.64e15))))throw Error("service");
  return {ref:raw.ref,nick:raw.nick,bonusFrames:[1,2,3].filter(i=>raw.bonusFrames.includes(i)),
    themeGrants:new Set(themes.map(([key])=>key).filter(key=>raw.themeGrants.includes(key))),
    unlockedThemes:new Set(themes.map(([key])=>key).filter(key=>raw.unlockedThemes.includes(key))),
    earnedThemes:Array.isArray(raw.earnedThemes)?new Set(themes.map(([key])=>key).filter(key=>raw.earnedThemes.includes(key))):null,
    fisherGranted:raw.fisherGranted,fisherUnlocked:raw.fisherUnlocked,ban:ban===null?null:{until:ban.until}};
}
const sameNick=(a,b)=>normalize(a).toLowerCase()===normalize(b).toLowerCase();
function report(element,text="",error=false){
  element.textContent=text;
  element.toggleAttribute("data-error",error);
}
export function mountOwnerConsole({account,anchor,allowed,session,request,onExpired,onDenied}){
  let active=false,blocked=false,button=null,consoleView=null;
  function setOwner(value){
    active=value===true;
    if(!active){
      consoleView?.destroy();
      consoleView=null;
      button?.remove();button=null;
    }else if(!button){
      button=document.createElement("button");
      button.className="oc-launch";button.type="button";
      button.setAttribute("aria-haspopup","dialog");
      button.innerHTML='<span class="oc-launch-icon">'+shield+'</span><span class="oc-launch-copy"><strong>Панель владельца</strong><small>Оформление и доступ к «Эволюции»</small></span>'+nextIcon;
      button.onclick=()=>{
        if(!active||blocked||!allowed()||!session())return;
        if(!consoleView)consoleView=build();
        consoleView.open();
      };
      anchor.after(button);
    }
    if(button)button.disabled=blocked;
  }
  function setDisabled(value){
    blocked=Boolean(value);
    if(button)button.disabled=blocked;
    if(blocked)consoleView?.close();
  }
  function build(){
    const panel=document.createElement("dialog");
    panel.className="reef-dialog";panel.id="reefOwnerConsole";
    panel.setAttribute("aria-labelledby","ocTitle");
    panel.setAttribute("aria-describedby","ocIntro");
    button.setAttribute("aria-controls",panel.id);
    panel.innerHTML=`
      <header class="oc-head">
        <div class="oc-heading"><span class="oc-heading-icon">${shield}</span><div><p class="oc-kicker">УПРАВЛЕНИЕ РИФОМ</p><h2 id="ocTitle" tabindex="-1">Панель владельца</h2></div></div>
        <button type="button" class="oc-close" aria-label="Закрыть панель владельца">${xIcon}</button>
      </header>
      <div class="oc-body">
        <div class="oc-work">
          <p id="ocIntro">Найди игрока по публичному нику. Здесь можно выдать оформление или ограничить доступ к «Эволюции».</p>
          <form class="oc-search" method="post" novalidate>
            <label for="ocNick">Публичный ник игрока</label>
            <div class="oc-search-row"><input id="ocNick" type="search" required maxlength="36" placeholder="Точный ник" autocomplete="off" autocapitalize="none" spellcheck="false" enterkeyhint="search">
              <button type="submit" class="oc-btn oc-primary">Найти</button></div>
          </form>
          <p class="oc-status oc-search-status" role="status" aria-live="polite" aria-atomic="true"></p>
          <div class="oc-target" hidden>
            <div class="oc-match">
              <div><p class="oc-kicker">ИГРОК</p><h3 class="oc-found" dir="auto" tabindex="-1"></h3></div>
              <p class="oc-ban-current"></p>
            </div>
            <section class="oc-group" aria-labelledby="ocCosmetics">
              <h3 id="ocCosmetics">Оформление</h3>
              <p class="oc-summary">Ручные выдачи. Рамки за места в рейтинге это не меняет.</p>
              <div class="oc-frames"></div>
              <div class="oc-line-item"><div><b>Подпись «Рыбак»</b><small class="oc-fisher-state"></small></div>
                <button type="button" class="oc-btn oc-fisher">Выдать</button>
              </div>
              <details class="oc-theme-panel">
                <summary><span class="oc-swatches" aria-hidden="true"></span><span><b>Темы профиля</b><small class="oc-theme-count"></small></span>${nextIcon}</summary>
                <p class="oc-summary">«Лагуна» доступна всем. Здесь можно выдать ещё одну тему или отозвать ручную выдачу. Заработанное оформление останется у игрока.</p>
                <div class="oc-themes"></div>
              </details>
              <p class="oc-summary oc-cosmetic-note">Аватар и любимую рыбу каждый игрок выбирает сам. Оформление не открывает игровые виды и не даёт прав администратора.</p>
            </section>
            <section class="oc-group oc-moderation" aria-labelledby="ocModeration">
              <h3 id="ocModeration">Доступ к «Эволюции»</h3>
              <p class="oc-summary">Только общий океан. Одиночная игра и приватные лобби не затрагиваются.</p>
              <div class="oc-ban-form">
                <div class="oc-duration-preset">
                  <label for="ocDuration">Срок</label>
                  <select id="ocDuration"><option value="10m">10 минут</option><option value="24h">24 часа</option><option value="custom">Свой срок</option><option value="permanent">Бессрочно</option></select>
                </div>
                <div class="oc-duration-custom" hidden>
                  <div><label for="ocDurationAmount">Количество</label>
                    <input id="ocDurationAmount" type="text" inputmode="numeric" maxlength="12" value="30" autocomplete="off" aria-describedby="ocDurationError"></div>
                  <div><label for="ocDurationUnit">Единица времени</label>
                    <select id="ocDurationUnit"><option value="seconds">Секунды</option><option value="minutes" selected>Минуты</option>
                      <option value="hours">Часы</option><option value="days">Дни</option><option value="weeks">Недели</option></select></div>
                </div>
                <div class="oc-ban-actions">
                  <button type="button" class="oc-btn oc-warn oc-ban">Заблокировать</button>
                  <button type="button" class="oc-btn oc-unban" hidden>Снять блокировку</button>
                </div>
                <p id="ocDurationError" class="oc-status" role="status" aria-live="polite" aria-atomic="true"></p>
              </div>
            </section>
          </div>
        </div>
        <form class="oc-confirm" method="post" novalidate hidden>
          <p class="oc-kicker">ПОДТВЕРЖДЕНИЕ</p>
          <h3 id="ocAction" tabindex="-1"></h3>
          <p class="oc-confirm-target">Игрок: <b dir="auto"></b></p>
          <p class="oc-confirm-extra"></p>
          <div class="oc-confirm-fields">
            <label for="ocSecret">Пароль твоего профиля</label>
            <input id="ocSecret" type="password" required maxlength="256" autocomplete="off" enterkeyhint="done" aria-describedby="ocSecretHelp">
            <p id="ocSecretHelp">Пароль нужен для каждого действия.</p>
            <label class="oc-agree"><input type="checkbox" required>Подтверждаю действие для этого игрока</label>
          </div>
          <p class="oc-status oc-confirm-status" role="status" aria-live="polite" aria-atomic="true"></p>
          <div class="oc-confirm-actions"><button type="button" class="oc-btn oc-cancel">Назад</button><button type="submit" class="oc-btn oc-primary" disabled>Подтвердить</button></div>
        </form>
      </div>`;
    account.append(panel);
    const find=s=>panel.querySelector(s), heading=find("#ocTitle");
    const work=find(".oc-work"), form=find(".oc-search"), nick=find("#ocNick");
    const searchButton=form.querySelector("button"), status=find(".oc-search-status");
    const match=find(".oc-target"), found=find(".oc-found"), banState=find(".oc-ban-current");
    const duration=find("#ocDuration"), ban=find(".oc-ban"), unban=find(".oc-unban");
    const custom=find(".oc-duration-custom"), amount=find("#ocDurationAmount"), unit=find("#ocDurationUnit"), durationError=find("#ocDurationError");
    const themePanel=find(".oc-theme-panel"), themeCount=find(".oc-theme-count"), themeGrid=find(".oc-themes"), swatches=find(".oc-swatches");
    const save=find(".oc-confirm"), secret=find("#ocSecret"), cancel=find(".oc-cancel");
    const agree=save.querySelector("input[type=checkbox]"), commit=save.querySelector('button[type="submit"]');
    const result=find(".oc-confirm-status"), confirmTitle=find("#ocAction");
    const fisher=find(".oc-fisher"), fisherState=find(".oc-fisher-state");
    let target=null,draft=null,pending=false,sequence=0,returnScroll=0;
    const frames=[1,2,3].map(rank=>{
      const plate=document.createElement("div"),[name,,color]=frameNames[rank];
      plate.className="oc-line-item oc-frame";
      plate.style.setProperty("--oc-frame",color);
      plate.innerHTML='<span class="oc-frame-gem">'+frameIcon+'</span><div><b>'+name+' рамка</b><small></small></div>'+
        '<button type="button" class="oc-btn">Выдать</button>';
      find(".oc-frames").append(plate);
      const action=plate.querySelector("button");
      action.onclick=()=>{
        if(!target)return;
        const allow=!target.bonusFrames.includes(rank);
        review({op:"frame",frame:rank,allow},(allow?"Выдать ":"Отозвать ")+frameNames[rank][1]+" рамку",
          "Меняется только ручная выдача в коллекции игрока.",action);
      };
      return {rank,plate,action,state:plate.querySelector("small")};
    });
    const themeCards=themes.map(([key,{label,color,hint}])=>{
      const dot=document.createElement("i"),card=document.createElement("div"),art=document.createElement("div");
      const title=document.createElement("b"),state=document.createElement("small"),action=document.createElement("button");
      dot.style.setProperty("--oc-swatch",color);swatches.append(dot);
      card.className="oc-theme-card";card.dataset.cardTheme=key;
      art.className="oc-theme-art";art.title=hint;title.textContent=label;
      art.append(title);
      const footer=document.createElement("div");
      footer.className="oc-theme-footer";
      action.type="button";action.className="oc-btn";footer.append(state,action);
      card.append(art,footer);themeGrid.append(card);
      action.onclick=()=>{
        if(!target)return;
        const allow=!target.themeGrants.has(key);
        if(allow&&target.unlockedThemes.has(key))return;
        review({op:"theme",theme:key,allow},(allow?"Выдать":"Отозвать")+" тему «"+label+"»",
          allow?"Тема станет доступна в оформлении профиля. Выбранная у игрока тема не поменяется."
            :"Если игрок уже заработал эту тему, она останется доступной. Иначе профиль вернётся к «Лагуне», если была выбрана эта тема.",action);
      };
      return {key,label,card,action,state};
    });
    function enabled(){
      return panel.open&&active&&!blocked&&allowed()&&!!session();
    }
    function paint(){
      const can=enabled(), got=Boolean(target), confirming=Boolean(draft);
      work.hidden=confirming;save.hidden=!confirming;match.hidden=!got;
      panel.setAttribute("aria-busy",String(pending));
      nick.readOnly=pending;
      searchButton.disabled=pending||!normalize(nick.value);
      custom.hidden=duration.value!=="custom";
      for(const element of [duration,ban,unban,fisher,...frames.map(frame=>frame.action)])element.disabled=!can||pending||!got;
      amount.disabled=unit.disabled=!can||pending||!got||custom.hidden;
      secret.readOnly=agree.disabled=cancel.disabled=pending;
      commit.disabled=!can||pending||!confirming||!secret.value||!agree.checked;
      if(!got)return;
      found.textContent=target.nick;
      banState.toggleAttribute("data-banned",!!target.ban);
      if(!target.ban)banState.textContent="Доступ открыт";
      else if(target.ban.until===null)banState.textContent="Бессрочная блокировка";
      else{
        const date=new Date(target.ban.until), time=document.createElement("time");
        time.dateTime=date.toISOString();time.textContent=localDate.format(date);
        banState.replaceChildren("До ",time);
      }
      unban.hidden=!target.ban;
      ban.textContent=target.ban?"Изменить срок":"Заблокировать";
      fisherState.textContent=target.fisherGranted?"Выдана вручную":target.fisherUnlocked?"Уже открыта за время игры":"Не открыта";
      const fisherAllow=!target.fisherGranted;
      fisher.disabled||=fisherAllow&&target.fisherUnlocked;
      fisher.textContent=fisherAllow?"Выдать":"Отозвать";
      fisher.setAttribute("aria-label",(fisherAllow?"Выдать":"Отозвать")+" подпись «Рыбак»");
      for(const {rank,plate,action,state} of frames){
        const granted=target.bonusFrames.includes(rank);
        plate.toggleAttribute("data-granted",granted);
        state.textContent=granted?"Выдана вручную":"Не выдана вручную";
        action.textContent=granted?"Отозвать":"Выдать";
        action.setAttribute("aria-label",(granted?"Отозвать ":"Выдать ")+frameNames[rank][1]+" рамку");
      }
      const available=themeCards.filter(({key})=>target.themeGrants.has(key)||target.unlockedThemes.has(key)).length;
      themeCount.textContent=available+" из "+themeCards.length+" открыто · "+target.themeGrants.size+" вручную";
      for(const {key,label,card,action,state} of themeCards){
        const granted=target.themeGrants.has(key),earned=target.earnedThemes?.has(key)??(!granted&&target.unlockedThemes.has(key));
        card.dataset.status=granted?"manual":earned?"earned":"locked";
        state.textContent=granted?(earned?"Заработана и выдана":"Выдана вручную"):earned?"Заработана":"Закрыта";
        action.disabled=!can||pending||(!granted&&earned);
        action.textContent=granted?"Отозвать":earned?"Открыта":"Выдать";
        action.setAttribute("aria-label",!granted&&earned?"Тема «"+label+"» уже заработана":(granted?"Отозвать":"Выдать")+" тему «"+label+"»");
      }
    }
    function wipeSecret(){
      secret.value="";agree.checked=false;secret.removeAttribute("aria-invalid");
    }
    function reset(){
      sequence++;target=null;draft=null;pending=false;returnScroll=0;
      form.reset();save.reset();wipeSecret();
      found.textContent="";banState.textContent="";confirmTitle.textContent="";
      find(".oc-confirm-target b").textContent="";
      find(".oc-confirm-extra").textContent="";
      resetOptions();report(result);report(status);
      paint();
    }
    function resetOptions(){
      duration.value="10m";amount.value="30";unit.value="minutes";themePanel.open=false;
      clearDurationError();
    }
    function clearDurationError(){
      amount.removeAttribute("aria-invalid");report(durationError);
    }
    const fresh=(seq,key)=>seq===sequence&&key===session()&&enabled();
    function open(){
      if(panel.open||!active||blocked||!allowed()||!session())return;
      reset();panel.showModal();paint();heading.focus({preventScroll:true});panel.scrollTop=0;
    }
    function close(){
      if(panel.open)panel.close();
      reset();
    }
    function destroy(){
      close();panel.remove();
    }
    function review(action,summary,extra,trigger){
      if(!target||draft||pending||!enabled())return;
      draft={action,summary,trigger,ref:target.ref,nick:target.nick};
      returnScroll=panel.scrollTop;wipeSecret();report(result);
      confirmTitle.textContent=summary;
      find(".oc-confirm-target b").textContent=target.nick;
      find(".oc-confirm-extra").textContent=extra;
      commit.classList.toggle("oc-warn",action.op==="ban");
      paint();panel.scrollTop=0;confirmTitle.focus({preventScroll:true});
    }
    function leaveReview(){
      if(!draft)return;
      const trigger=draft.trigger;
      wipeSecret();draft=null;report(result);
      paint();panel.scrollTop=returnScroll;
      const focus=trigger.disabled||trigger.hidden?found:trigger;
      if(!match.hidden)focus.focus({preventScroll:true});
    }
    function accessError(error,key){
      if(error==="session"){close();onExpired?.(key);return true;}
      if(error==="forbidden"){close();onDenied?.();return true;}
      return false;
    }
    function refreshed(next,action){
      if(action.op==="frame")return next.bonusFrames.includes(action.frame)===action.allow;
      if(action.op==="fisher")return next.fisherGranted===action.allow;
      if(action.op==="theme")return next.themeGrants.has(action.theme)===action.allow;
      if(action.op==="unban")return next.ban===null;
      if(action.op==="ban")return next.ban!==null&&(next.ban.until===null)===(action.duration==="permanent");
      return false;
    }
    function searchChanged(){
      if(pending)return;
      target=null;report(status);nick.removeAttribute("aria-invalid");resetOptions();paint();
    }
    nick.addEventListener("input",searchChanged);
    form.addEventListener("submit",async event=>{
      event.preventDefault();
      if(pending||!enabled())return;
      const value=normalize(nick.value);
      target=null;
      if(!validNick(value)){
        report(status,messages.invalid_nick,true);nick.setAttribute("aria-invalid","true");
        nick.focus();paint();return;
      }
      const key=session(), seq=++sequence;
      pending=true;report(status,"Ищем игрока…");paint();
      try{
        const reply=await request({a:"ownerConsole",op:"lookup",session:key,nick:value});
        if(!fresh(seq,key))return;
        const next=unpack(reply.target);
        if(!sameNick(next.nick,value))throw Error("service");
        target=next;nick.value=next.nick;report(status);resetOptions();
      }catch(err){
        if(!fresh(seq,key)||accessError(err.message,key))return;
        report(status,err.message==="target_unavailable"
          ?"Нет доступного игрока с таким ником. Проверь написание.":errorMessage(err.message),true);
      }finally{
        if(fresh(seq,key)){pending=false;paint();if(target)found.focus({preventScroll:true});}
      }
    });
    fisher.onclick=()=>{
      if(!target)return;
      const allow=!target.fisherGranted;
      if(allow&&target.fisherUnlocked)return;
      review({op:"fisher",allow},(allow?"Выдать":"Отозвать")+" подпись «Рыбак»",
        allow?"Игрок сможет выбрать «Рыбак» в профиле. Эта подпись не даёт прав администратора."
          :"Если игрок уже наиграл 15 минут, подпись останется доступной.",fisher);
    };
    duration.onchange=()=>{clearDurationError();paint();};
    amount.oninput=unit.onchange=clearDurationError;
    ban.onclick=()=>{
      const term=duration.value;
      let action={op:"ban",duration:term},label;
      if(term==="custom"){
        const value=amount.value.trim(), count=Number(value), measure=unit.value;
        if(!Object.hasOwn(durationUnits,measure))return;
        const [factor,one,few,many]=durationUnits[measure], durationMs=count*factor;
        const maximum=Math.floor((maxBanUntil-Date.now())/factor);
        if(!/^[0-9]+$/.test(value)||!Number.isSafeInteger(count)||count<1||count>maximum){
          report(durationError,"Введи целое число от 1 до "+numberRu.format(maximum)+".",true);
          amount.setAttribute("aria-invalid","true");amount.focus();return;
        }
        const form=pluralRu.select(count);
        label="На "+numberRu.format(count)+" "+(form==="one"?one:form==="few"?few:many);
        action={...action,durationMs};
      }else{
        if(!Object.hasOwn(deadlines,term))return;
        label=term==="permanent"?"Бессрочно":"На "+deadlines[term];
      }
      review(action,target?.ban?"Изменить срок блокировки":"Заблокировать вход в «Эволюцию»",
        label+(term==="permanent"?".":" с момента подтверждения.")+" Косметика, профиль и прогресс не меняются.",ban);
    };
    unban.onclick=()=>review({op:"unban"},"Снять блокировку «Эволюции»","Игрок снова сможет зайти в общий океан.",unban);
    cancel.onclick=()=>{if(!pending)leaveReview();};
    for(const el of [secret,agree])el.addEventListener("input",()=>{
      if(!pending){report(result);secret.removeAttribute("aria-invalid");paint();}
    });
    save.addEventListener("submit",async event=>{
      event.preventDefault();
      if(!draft||!enabled()||pending||!secret.value||!agree.checked)return;
      const key=session(), seq=++sequence,{action,ref,nick:expected}=draft;
      pending=true;report(result,"Проверяем пароль и подтверждаем действие…");
      try{
        let task;
        try{task=request({a:"ownerConsole",session:key,ref,password:secret.value,...action});}
        finally{wipeSecret();paint();}
        const reply=await task;
        if(!fresh(seq,key))return;
        const next=unpack(reply.target);
        if(next.ref!==ref||!sameNick(next.nick,expected)||!refreshed(next,action))throw Error("service");
        target=next;pending=false;
        leaveReview();
        report(status,"Готово. Изменения для «"+target.nick+"» сохранены.");
      }catch(err){
        if(!fresh(seq,key)||accessError(err.message,key))return;
        pending=false;
        const code=err.message;
        if(code==="target_unavailable"||code==="service"||code==="offline"){
          target=null;leaveReview();paint();
          report(status,code==="target_unavailable"
            ?"Сведения об игроке устарели. Найди его снова."
            :"Результат не подтверждён. Проверь состояние игрока новым поиском, прежде чем повторить.",true);
          searchButton.focus();
        }else{
          report(result,errorMessage(code),true);
          if(code==="auth")secret.setAttribute("aria-invalid","true");
          secret.focus();
        }
      }finally{
        if(fresh(seq,key)){pending=false;paint();}
      }
    });
    find(".oc-close").onclick=close;
    panel.addEventListener("cancel",event=>{
      event.preventDefault();
      if(draft&&!pending)leaveReview();else close();
    });
    panel.addEventListener("close",()=>{if(!panel.open)reset();});
    panel.addEventListener("click",event=>{
      if(event.target!==panel||pending)return;
      const r=panel.getBoundingClientRect();
      if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)close();
    });
    return {open,close,destroy,clear:()=>{wipeSecret();paint();}};
  }
  function close(){consoleView?.close();}
  function clear(){consoleView?.clear();}
  account.addEventListener("close",()=>{if(!account.open)close();});
  return {setOwner,setDisabled,close,clear};
}
