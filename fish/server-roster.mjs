// A public-ocean roster, not the vicinity snapshot or private-room users.
// Called only for an active, authenticated visitor from the pause screen.
const TITLES=Object.freeze({creator:"Создатель",admin:"Админ",developer:"Разработчик",player:"Игрок",fisher:"Рыбак"});
import {REEF_CARD_THEMES,reefSpeciesBadge} from "./player-card.mjs?v=44";
const countText=new Intl.NumberFormat("ru-RU",{maximumFractionDigits:0});
const number=n=>Number.isSafeInteger(n)&&n>=0?n:null;
const count=n=>n==null?"—":countText.format(n);
const idOk=id=>typeof id==="string"&&id.length>0&&id.length<=96;
const cursorOk=s=>typeof s==="string"&&s.length>0&&s.length<=512;
const cleanNick=v=>typeof v==="string"?Array.from(v.replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/gu,"").trim()).slice(0,32).join(""):"";
const searchKey=s=>s.normalize("NFKC").toLocaleLowerCase("ru").replace(/ё/g,"е").trim();
const icon=(name,body="")=>'<svg class="sr-svg" aria-hidden="true" viewBox="0 0 24 24">'+(body||'<use href="#'+name+'"/>')+'</svg>';
const svg={
  school:icon("",'<path d="M3 10q4-4 9 0l4-2v4l-4-2Q7 14 3 10m6 6q4-4 9 0l4-2v4l-4-2q-5 4-9 0M6 10h.2m5 6h.2"/>'),
  back:icon("",'<path d="m14 5-7 7 7 7M7 12h13"/>'),
  next:icon("",'<path d="m10 6 6 6-6 6"/>'),
  close:icon("",'<path d="m6 6 12 12M18 6 6 18"/>'),
  finder:icon("",'<circle cx="10.5" cy="10.5" r="5.7"/><path d="m15 15 4.7 4.7"/>'),
  refresh:icon("",'<path d="M20 10a8 8 0 1 0 .1 4M20 4v6h-6"/>'),
  profile:icon("",'<circle cx="12" cy="8" r="3.2"/><path d="M5 20v-1a7 7 0 0 1 14 0v1"/>'),
  star:icon("",'<path d="m12 3 2.64 5.5 6.1.88-4.33 4.28 1 6.06-5.41-2.83-5.41 2.83 1-6.06-4.33-4.28 6.1-.88L12 3z"/>'),
  peak:icon("",'<path d="m5 18 7-6 7 6M5 12l7-6 7 6"/>'),
  bolt:icon("",'<path d="m13 2-8 12h7l-1 8 8-12h-7l1-8z"/>'),
  clock:icon("",'<circle cx="12" cy="12" r="8.9"/><path d="M12 7v5l3.5 2"/>'),
  trophy:icon("",'<path d="M7 4h10v6a5 5 0 0 1-10 0V4zm0 2H3v2a4 4 0 0 0 4 4m10-6h4v2a4 4 0 0 1-4 4m-5 3v5m-4 0h8"/>'),
  fallback:'<svg class="sr-fallback" viewBox="0 0 96 58" aria-hidden="true"><path d="M8 29c13-13 27-18 43-11l11 6 17-8-4 13 6 13-19-8-12 7C31 46 19 40 8 29Z" fill="currentColor" opacity=".86"/><path d="M31 17c-6 9-6 17-.5 26m9-11 11-4" fill="none" stroke="#092935" stroke-width="2.4" stroke-linecap="round"/><circle cx="20" cy="26.5" r="2.6" fill="#092935"/></svg>'
};
const errorMessage={
  session:"Сеанс закончился. Войди в профиль снова.",
  rejoin:"Подключение к серверу закончилось. Войди в «Эволюцию» снова.",
  replaced:"Этот профиль вошёл в океан в другой вкладке.",
  version:"Вышла новая версия. Обнови страницу игры.",
  moderated:"У профиля временно нет доступа к океану.",
  rate:"Слишком частые запросы. Подожди немного и повтори.",
  forbidden:"Список доступен только участникам сервера «Эволюции»."
};
const msg=err=>Object.hasOwn(errorMessage,err?.message)?errorMessage[err.message]:"Не удалось загрузить игроков. Проверь подключение и попробуй снова.";
const byEl=(el,name)=>el.querySelector('[data-sr="'+name+'"]');

function timeValue(ms){
  if(ms==null)return {text:"—",spoken:"Нет данных"};
  const total=Math.floor(ms/1000),h=Math.floor(total/3600),m=Math.floor(total/60)%60,s=total%60;
  return {text:[h,m,s].map(n=>String(n).padStart(2,"0")).join(":"),spoken:h+" ч "+m+" мин "+s+" с"};
}
function rowData(row,species){
  if(!row||!idOk(row.id))return null;
  const known=i=>Number.isInteger(i)&&Boolean(species[i]);
  const current=known(row.species)?row.species:7;
  const avatar=known(row.card?.avatar)?row.card.avatar:current;
  const favoriteSet=known(row.card?.favorite),favorite=favoriteSet?row.card.favorite:current;
  const theme=typeof row.card?.theme==="string"&&Object.hasOwn(REEF_CARD_THEMES,row.card.theme)?row.card.theme:"lagoon";
  const role=row.role==="admin"?"admin":"player";
  const title=role==="admin"&&["creator","developer"].includes(row.title)?TITLES[row.title]+" · Админ":TITLES[role];
  const nick=cleanNick(row.nick)||"Игрок";
  return {id:row.id,nick,key:searchKey(nick),role,title,level:number(row.level),xp:number(row.xp),playMs:number(row.playMs),
    current,avatar,favorite,favoriteSet,theme,kills:number(row.card?.kills)??0};
}
function stat(symbol,key,label,caption=""){
  return '<div class="sr-stat"><div class="sr-stat-icon">'+symbol+'</div><span>'+label+'</span><strong data-sr="'+key+'">—</strong>'+
    (caption?'<small>'+caption+'</small>':"")+'</div>';
}

/** @param {{pause:HTMLElement,fetchPage:(cursor:string|null,controller:AbortController)=>Promise<Object>,species:Array,localId?:()=>string,portrait?:(species:number)=>SVGElement}} options */
export function createServerRoster({pause,fetchPage,species=[],localId=()=>null,portrait}={}){
  if(!pause||!document.body||typeof fetchPage!=="function"){
    return {setView(){},setOnline(){},close(){},isOpen:()=>false};
  }
  const trigger=document.createElement("button");
  trigger.id="serverRosterBtn";trigger.className="action sr-trigger";trigger.hidden=true;trigger.type="button";
  trigger.setAttribute("aria-haspopup","dialog");trigger.setAttribute("aria-controls","serverRoster");
  trigger.innerHTML=svg.school+'<span>Игроки сервера</span><span class="sr-trigger-count" data-sr="triggerCount" hidden></span>'+svg.next;
  const actions=pause.querySelector(".actions")??pause;
  const menu=actions.querySelector("#menu");
  if(menu)menu.before(trigger);else actions.append(trigger);

  const dialog=document.createElement("dialog");
  dialog.id="serverRoster";dialog.className="sr-dialog";
  dialog.setAttribute("aria-labelledby","srTitle");
  dialog.innerHTML=`<section class="sr-shell">
    <header class="sr-head">
      <div><p class="sr-eyebrow">ЭВОЛЮЦИЯ · ОБЩИЙ ОКЕАН</p><h2 id="srTitle">Игроки сервера</h2></div>
      <div class="sr-head-tools">
        <span class="sr-online" data-sr="live" hidden><i></i><b data-sr="online"></b><span>в сети</span></span>
        <button data-sr="close" class="sr-icon-button sr-return" type="button" aria-label="Вернуться в меню паузы" title="Вернуться в меню паузы">${svg.close}<span>К паузе</span></button>
      </div>
    </header>
    <div class="sr-content">
      <section class="sr-players" aria-label="Список игроков">
        <div class="sr-nav">
          <label class="sr-search"><span class="sr-visually-hidden">Поиск по нику</span>${svg.finder}<input type="search" data-sr="search" placeholder="Найти по нику" maxlength="32" autocomplete="off" /></label>
          <button data-sr="refresh" class="sr-icon-button" type="button" aria-label="Обновить список" title="Обновить список">${svg.refresh}</button>
        </div>
        <div class="sr-live-text" data-sr="status" role="status"></div>
        <div class="sr-scroll" data-sr="scroll">
          <ul class="sr-list" data-sr="list"></ul>
          <div class="sr-list-empty" data-sr="empty" hidden></div>
          <button class="sr-more" data-sr="more" type="button" hidden>Загрузить ещё${svg.next}</button>
        </div>
        <footer data-sr="footer" class="sr-foot"></footer>
      </section>
      <section class="sr-card-column">
        <div class="sr-welcome" data-sr="welcome"><div class="sr-welcome-icon">${svg.school}</div><h3>Кого посмотрим?</h3><p>Выбери игрока, чтобы открыть его карточку.</p></div>
        <article class="sr-card" data-sr="card" data-theme="lagoon" aria-labelledby="srCardName" hidden>
          <button class="sr-back" data-sr="back" type="button">${svg.back}К списку</button>
          <header class="sr-card-head">
            <div class="sr-medallion" data-sr="avatar" aria-hidden="true"></div>
            <div class="sr-card-identity">
              <span class="sr-online"><i></i>В сети</span>
              <h3 id="srCardName" data-sr="name" tabindex="-1"></h3>
              <span class="sr-role" data-sr="role"></span><span class="sr-me" data-sr="self" hidden>Ты</span>
            </div>
          </header>
          <div class="sr-favorite">
            <div data-sr="favoriteArt" class="sr-favorite-icon" aria-hidden="true"></div>
            <div><span class="sr-label">Любимая рыба</span><strong data-sr="favorite"></strong><small data-sr="favoriteDefault" hidden>Не выбрана · показан текущий вид</small></div>
            <div class="sr-heart" aria-hidden="true">${svg.star}</div>
          </div>
          <div class="sr-stats">
            ${stat(svg.peak,"level","Уровень")}
            ${stat(svg.bolt,"xp","Опыт")}
            ${stat(svg.trophy,"kills","Победы в PvP","С этого обновления")}
            ${stat(svg.clock,"playTime","Время в игре")}
          </div>
        </article>
      </section>
    </div>
  </section>`;
  document.body.append(dialog);
  const el={};
  for(const k of ["live","online","close","search","refresh","status","scroll","list","empty","more","footer","welcome","card","back",
    "avatar","name","role","self","favoriteArt","favorite","favoriteDefault","level","xp","kills","playTime"])el[k]=byEl(dialog,k);
  const tc=byEl(trigger,"triggerCount");
  let available=false,pending=null,next=null,pages=0,online=null,selected=null,paintKey="",toRestore=null;
  const rows=new Map(),buttons=new Map();
  const small=()=>typeof matchMedia==="function"&&matchMedia("(max-width:680px)").matches;
  const nameOf=i=>species[i]?.name??"Рыба";
  function setOnline(n){
    online=number(n);
    tc.hidden=online==null;el.live.hidden=online==null;
    if(online!=null){
      tc.textContent=count(online);
      el.online.textContent=count(online);
      trigger.setAttribute("aria-label","Игроки сервера, в сети "+online);
    }else trigger.setAttribute("aria-label","Игроки сервера");
  }
  function drawing(host,i){
    let art=null;
    try{
      const source=portrait?.(i);
      if(source?.tagName?.toLowerCase()==="svg"){
        art=source.cloneNode(true);
        const ready=art.querySelectorAll("[id]");
        if(ready.length){
          // Multiple list icons can use the same fish. Remap every paint ID
          // inside this local image, not the source node on the title screen.
          const serial=++paintSerial;
          for(const def of ready){
            const old=def.id,next="srArt"+serial+"-"+old;def.id=next;
            for(const node of art.querySelectorAll("*")){
              for(const attr of ["fill","stroke","filter","clip-path","mask","href","xlink:href"]){
                const val=node.getAttribute(attr);
                if(val==="#"+old)node.setAttribute(attr,"#"+next);
                if(val==="url(#"+old+")")node.setAttribute(attr,"url(#"+next+")");
              }
            }
          }
        }
        art.removeAttribute("role");art.removeAttribute("aria-label");art.setAttribute("aria-hidden","true");
      }
    }catch{ /* No external fetch or broken art if a portrait isn't available. */ }
    if(art)host.replaceChildren(art);else if(i===13)host.replaceChildren(reefSpeciesBadge(i));else host.innerHTML=svg.fallback;
  }
  let paintSerial=0;
  function displayStatus(text,error=false){
    el.status.textContent=text;
    el.status.toggleAttribute("data-error",error);
  }
  function syncCard(){
    const row=selected&&rows.get(selected);
    if(!row){el.card.hidden=true;el.welcome.hidden=false;dialog.removeAttribute("data-card-open");paintKey="";return;}
    el.card.hidden=false;el.welcome.hidden=true;dialog.setAttribute("data-card-open","");
    const self=row.id===localId();
    const key=JSON.stringify([row,self]);
    if(key===paintKey)return;
    paintKey=key;
    el.card.dataset.theme=row.theme;
    el.name.textContent=row.nick;
    el.role.textContent=row.title;
    el.role.dataset.role=row.role;
    el.self.hidden=!self;
    drawing(el.avatar,row.avatar);
    drawing(el.favoriteArt,row.favorite);
    el.favorite.textContent=nameOf(row.favorite);
    el.favoriteDefault.hidden=row.favoriteSet;
    el.level.textContent=count(row.level);
    el.xp.textContent=row.xp==null?"—":count(row.xp)+" XP";
    el.kills.textContent=count(row.kills);
    const span=timeValue(row.playMs);
    el.playTime.textContent=span.text;el.playTime.setAttribute("aria-label",span.spoken);
  }
  function narrowBack(){
    const old=selected;
    selected=null;syncCard();selectRows();
    const target=buttons.get(old)?.button??el.search;
    target.focus({preventScroll:true});
  }
  function choose(id){
    if(!rows.has(id))return;
    selected=id;syncCard();selectRows();
    if(small())el.name.focus({preventScroll:true});
  }
  function selectRows(){
    for(const [id,item] of buttons)item.button.setAttribute("aria-pressed",String(id===selected));
  }
  function makeRow(row){
    const li=document.createElement("li"),button=document.createElement("button");button.type="button";
    button.className="sr-person";button.dataset.theme=row.theme;button.setAttribute("aria-pressed",String(row.id===selected));
    button.innerHTML=`<div class="sr-list-art"></div><span class="sr-person-text"><strong></strong><small></small></span><span class="sr-person-level"></span>${svg.next}`;
    const [art,body,level]=button.children;
    art.dataset.theme=row.theme;
    drawing(art,row.avatar);
    body.firstElementChild.textContent=row.nick;
    body.lastElementChild.textContent=row.id===localId()?"Ты · "+row.title:row.title;
    level.textContent=row.level==null?"—":"Ур. "+count(row.level);
    button.onclick=()=>choose(row.id);
    li.append(button);return {li,button};
  }
  function paintRows(){
    const filter=searchKey(el.search.value);
    const frag=document.createDocumentFragment();
    let matched=0;
    for(const [id] of buttons)if(!rows.has(id))buttons.delete(id);
    const focus=document.activeElement;
    for(const [id,row] of rows){
      if(filter&&!row.key.includes(filter))continue;
      const signature=[row.nick,row.title,row.avatar,row.theme,row.level,row.id===localId()].join("\u0001");
      let item=buttons.get(id);
      if(!item||item.signature!==signature){
        item={...makeRow(row),signature};
        buttons.set(id,item);
      }
      matched++;
      frag.append(item.li);
    }
    el.list.replaceChildren(frag);
    if(focus&&el.list.contains(focus))focus.focus({preventScroll:true});
    el.empty.hidden=!!matched||(!rows.size&&pending&&pages===0);
    el.empty.textContent=filter?
      (next?"Не найдено среди загруженных. Можно загрузить ещё игроков.":"Такого ника нет в этом списке."):
      (pages?"На сервере пока никого нет.":"Список ещё не загружен.");
    el.footer.textContent=filter?"Найдено: "+count(matched):"Загружено: "+count(rows.size)+(online!=null?" из "+count(Math.max(online,rows.size)):"");
    el.more.hidden=!next;
    el.more.disabled=!!pending;
    el.refresh.disabled=!!pending;
    el.scroll.setAttribute("aria-busy",String(!!pending));
    syncCard();selectRows();
  }
  function stop(){
    const req=pending;pending=null;req?.abort();
  }
  async function load(fresh=false){
    if(!available||!dialog.open||pending||!fresh&&!next)return;
    const cursor=fresh?null:next,ctl=new AbortController();
    pending=ctl;
    el.refresh.disabled=el.more.disabled=true;
    el.scroll.setAttribute("aria-busy","true");
    displayStatus(fresh?(rows.size?"Обновляем список…":"Загружаем игроков…"):"Загружаем ещё игроков…");
    try{
      const input=await fetchPage(cursor,ctl);
      if(pending!==ctl||!dialog.open||!available)return;
      if(!input||!Array.isArray(input.players))throw Error("network");
      const pageRows=input.players.slice(0,120);
      if(fresh){rows.clear();pages=0;}
      for(const raw of pageRows){
        const row=rowData(raw,species);if(row)rows.set(row.id,row);
      }
      pages++;
      next=cursorOk(input.nextCursor)&&input.nextCursor!==cursor?input.nextCursor:null;
      if(number(input.online)!=null)setOnline(input.online);
      if(fresh&&selected&&!rows.has(selected))selected=null;
      displayStatus("");
    }catch(error){
      if(pending!==ctl||!dialog.open)return;
      displayStatus(msg(error),true);
    }finally{
      if(pending===ctl){
        pending=null;
        paintRows();
        if(fresh)el.scroll.scrollTop=0;
      }
    }
  }
  function close(){
    stop();
    if(dialog.open)dialog.close();
  }
  function open(){
    if(!available||dialog.open)return;
    rows.clear();buttons.clear();selected=null;next=null;pages=0;el.search.value="";
    toRestore=document.activeElement;
    dialog.showModal();
    paintRows();
    el.close.focus();
    load(true);
  }
  trigger.addEventListener("click",open);
  el.close.addEventListener("click",close);
  el.back.addEventListener("click",narrowBack);
  el.refresh.addEventListener("click",()=>load(true));
  el.more.addEventListener("click",()=>load(false));
  el.search.addEventListener("input",()=>{paintRows();el.scroll.scrollTop=0;});
  dialog.addEventListener("cancel",event=>{
    event.preventDefault();
    if(small()&&selected)narrowBack();else close();
  });
  // A refresh can temporarily disable the focused control, returning
  // activeElement to body. Capture on the window so the game's Escape
  // handler cannot accidentally resume swimming behind the modal.
  window.addEventListener("keydown",event=>{
    if(!dialog.open||event.key!=="Escape")return;
    event.preventDefault();event.stopImmediatePropagation();
    if(event.repeat)return;
    if(small()&&selected)narrowBack();else close();
  },true);
  dialog.addEventListener("click",e=>{
    if(e.target===dialog){
      const b=dialog.getBoundingClientRect();
      if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)close();
    }
  });
  dialog.addEventListener("close",()=>{
    if(dialog.open)return;
    stop();
    if(available)(toRestore?.isConnected&&toRestore!==document.body?toRestore:trigger).focus({preventScroll:true});
    toRestore=null;
  });
  function setView(mode,isEvolution,n){
    const entering=!available&&mode==="pause"&&isEvolution===true;
    available=mode==="pause"&&isEvolution===true;
    trigger.hidden=!available;
    if(!available)close();
    if(n!==undefined)setOnline(n);
    else if(!isEvolution)setOnline(null);
    // Esc enters pause via keyboard or via pointerlockchange. Wait until
    // the current event/view transition finishes; a second setView("pause")
    // can't reopen a roster somebody chose to close.
    if(entering)setTimeout(()=>{if(available&&!dialog.open)open();},0);
  }
  return {setView,setOnline,close,open,isOpen:()=>dialog.open};
}
