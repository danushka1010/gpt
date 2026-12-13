import {cleanNickname} from "./net.mjs?v=40";

const peerId=id=>typeof id==="string"&&/^[0-9a-f]{16}$/.test(id);
const decimals=new Intl.NumberFormat("ru-RU");
const errors={
  auth:"Текущий пароль не подошёл. Введи пароль от игрового профиля.",
  invalid:"Не удалось подтвердить игрока. Открой список снова.",
  player_left:"Игрок уже покинул общий океан.",
  forbidden:"Сервер не подтвердил право на это действие.",
  rate:"Слишком много действий подряд. Подожди немного.",
  moderated:"Доступ к общему океану приостановлен на 60 секунд. XP сохранён.",
  session:"Вход в профиль больше не действует.",
  version:"Обнови игру до последней версии.",
  network:"Ответ сервера не получен. Проверь список игроков перед повтором."
};

// Display and confirm only. The server validates the signed-in account's
// role and the target's current visit; nothing here grants authorization.
export function makePublicMod({available,read,send,willOpen,afterClose}){
  const style=document.createElement("style");
  style.textContent=`
    #evoAdminToggle{color:#ffe6aa}
    #evoAdminToggle svg{width:22px;height:22px}
    #evoAdmin{box-sizing:border-box;width:min(92vw,448px);max-height:min(87dvh,540px);
      margin:auto;padding:clamp(17px,4vw,28px);overflow:auto;overscroll-behavior:contain;color:#eafffb;
      border:1px solid #a9e9e048;border-radius:24px;background:
      radial-gradient(at 7% 0%,#82653a32,transparent 65%),linear-gradient(135deg,#092f3e,#041e2c);
      box-shadow:0 22px 95px #00101bc2;font:inherit}
    #evoAdmin::backdrop{background:#031922ad}
    #evoAdmin h2{margin:5px 0 8px;font-size:clamp(21px,4vw,28px);font-weight:690;letter-spacing:-.027em}
    #evoAdmin p{margin:0;color:#bad6de;font-size:13px;line-height:1.45}
    #evoAdmin header{display:flex;justify-content:space-between;gap:12px;padding-bottom:17px;border-bottom:1px solid #beece921}
    #evoAdmin header>div{min-width:0}
    #evoAdmin .mod-kicker{font-size:11px;font-weight:750;letter-spacing:.15em;text-transform:uppercase;color:#ffdb92}
    #evoAdmin .mod-close{align-self:flex-start;border-radius:50%;width:34px;height:34px;padding:0;font-size:20px;flex:none}
    #evoAdmin label{display:block;color:#d3eced;font-size:13px;font-weight:650;margin:16px 0 6px}
    #evoAdmin select{appearance:auto}
    #evoAdmin :is(select,input[type=password]){box-sizing:border-box;width:100%;min-height:44px;color:#e8fffb;
      background:#05212e;border:1px solid #a1ded94d;border-radius:10px;padding:8px 10px;font:inherit;font-size:14px}
    #evoAdmin button{min-height:38px;padding:8px 12px;border-radius:10px;color:#ecfffb;background:#bcefe713;
      border:1px solid #bcefe744;font:inherit;font-size:13px;font-weight:620;cursor:pointer}
    #evoAdmin button:not(:disabled):hover{background:#c0fff022}
    #evoAdmin button:disabled{opacity:.49;cursor:default}
    #evoAdmin :is(button,select,input):focus-visible{outline:2px solid #ffda91;outline-offset:3px}
    #evoAdmin input[aria-invalid=true]{border-color:#ffa97a}
    #evoAdmin .mod-actions{display:flex;flex-wrap:wrap;justify-content:flex-end;gap:8px;margin-top:14px}
    #evoAdmin .mod-confirm{margin-top:12px;background:#ffb16011;border:1px solid #ffca8254;border-radius:12px;padding:10px 12px}
    #evoAdmin .mod-confirm b{color:#fff4d7;overflow-wrap:anywhere}
    #evoAdmin .mod-danger:not(:disabled){border-color:#ffc58287;color:#ffdc9f;background:#ba782737}
    #evoAdmin .mod-danger:not(:disabled):hover{background:#c5884b53}
    #evoAdminStatus{min-height:17px;margin-top:10px!important;color:#a6e5d1!important}
    #evoAdminStatus[data-error]{color:#ffcc91!important}
    #evoAdmin .mod-close{min-height:34px;padding:0}
  `;
  document.head.append(style);

  const dlg=document.createElement("dialog");
  dlg.id="evoAdmin";dlg.setAttribute("aria-labelledby","evoAdminTitle");dlg.setAttribute("aria-describedby","evoAdminInfo");
  // All markup is static. Nicknames and scores are inserted as text.
  dlg.innerHTML=`
    <header>
      <div><div class="mod-kicker">Эволюция · админ</div><h2 id="evoAdminTitle">Модерация океана</h2>
      <p id="evoAdminInfo">Можно на минуту убрать игрока из общего океана. Его профиль и XP сохранятся.</p></div>
      <button class="mod-close" type="button" data-close aria-label="Закрыть" autofocus>×</button>
    </header>
    <label for="evoAdminPlayer">Игроки поблизости</label>
    <select id="evoAdminPlayer"></select>
    <div class="mod-actions"><button type="button" data-prepare disabled>Убрать на 60 секунд…</button></div>
    <form class="mod-confirm" data-confirm-box hidden method="post" novalidate aria-label="Подтверждение">
      <p id="evoModTask">Убрать <b data-target></b> из общего океана на 60 секунд?</p>
      <label for="evoModPassword">Текущий пароль от игры</label>
      <input id="evoModPassword" type="password" autocomplete="off" spellcheck="false" maxlength="256"
        required aria-describedby="evoModTask evoAdminStatus">
      <div class="mod-actions">
        <button type="button" data-cancel>Отмена</button>
        <button class="mod-danger" type="submit" data-confirm disabled>Подтвердить</button>
      </div>
    </form>
    <p id="evoAdminStatus" role="status" aria-live="polite"></p>`;
  document.body.append(dlg);

  const launcher=document.createElement("button");
  launcher.id="evoAdminToggle";launcher.type="button";launcher.className="tool round";launcher.hidden=true;
  launcher.title="Модерация океана (Y)";
  for(const [key,value] of Object.entries({"aria-label":"Модерация океана","aria-haspopup":"dialog","aria-controls":dlg.id,"aria-keyshortcuts":"Y"}))
    launcher.setAttribute(key,value);
  launcher.innerHTML='<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.9 20 6v5.2c0 4-3.2 7.7-8 9.8-4.8-2.1-8-5.8-8-9.8V6l8-3.1Z"/><path d="m8.8 11.9 2.1 2.2 4.5-4.7"/></svg>';
  document.querySelector(".hud-tools")?.insertBefore(launcher,document.getElementById("pauseBtn"));

  const $=q=>dlg.querySelector(q);
  const closeBtn=$("[data-close]"),select=$("#evoAdminPlayer"),prepare=$("[data-prepare]");
  const box=$("[data-confirm-box]"),targetText=$("[data-target]"),confirm=$("[data-confirm]"),cancel=$("[data-cancel]"),status=$("#evoAdminStatus");
  const secret=$("#evoModPassword");
  let peers=new Map(),signature="",target=null,pending=false,generation=0,timer=0,suppressFocus=false;
  function clearSecret(){secret.value="";secret.removeAttribute("aria-invalid");}
  const entered=()=>{const n=[...secret.value].length;return n>=8&&n<=128&&Boolean(secret.value.trim());};
  const writeStatus=(value,warning=false)=>{
    if(status.textContent!==value)status.textContent=value;
    status.toggleAttribute("data-error",warning);
  };
  function controls(){
    box.hidden=!target;
    select.disabled=pending||!!target||!peers.size;
    prepare.disabled=pending||!!target||!peers.has(select.value);
    confirm.disabled=pending||!target||!entered();
    secret.readOnly=pending;
    cancel.disabled=pending;
    dlg.toggleAttribute("aria-busy",pending);
  }
  function dismiss(restoreFocus=true){
    if(!dlg.open)return false;
    suppressFocus=!restoreFocus;
    clearSecret();
    clearInterval(timer);timer=0;
    dlg.close();
    return true;
  }
  function sync(){
    const enabled=!!available();
    if(launcher.hidden===enabled)launcher.hidden=!enabled;
    if(!enabled&&dlg.open)dismiss();
    return enabled;
  }
  function refresh(){
    if(!sync()||!dlg.open)return;
    const snapshot=read();
    if(snapshot?.role!=="admin"){dismiss();return;}
    const previous=select.value,rows=snapshot.players
      .filter(row=>peerId(row.id)&&row.role!=="admin")
      .map(row=>[row.id,cleanNickname(row.nick)||"Игрок",Number.isSafeInteger(row.rating)&&row.rating>=0?row.rating:null]);
    const next=JSON.stringify(rows);
    if(signature!==next){
      signature=next;peers=new Map(rows.map(([id,nick,rating])=>[id,{id,nick,rating}]));
      const placeholder=new Option(peers.size?"Выбери игрока":"Нет игроков поблизости","");
      select.replaceChildren(placeholder,...rows.map(([id,nick,rating])=>new Option(nick+(rating==null?"":" · "+decimals.format(rating)+" MMR"),id)));
      select.value=peers.has(previous)?previous:"";
      if(target&&!pending&&!peers.has(target.id)){target=null;clearSecret();writeStatus(errors.player_left,true);}
    }
    controls();
  }
  function open(){
    if(dlg.open||!sync()||read()?.role!=="admin")return false;
    generation++;suppressFocus=false;target=null;signature="";select.value="";clearSecret();
    writeStatus(pending?"Отправлено. Ждём ответ сервера…":"");
    try{dlg.showModal();}catch{return false;}
    refresh();
    timer=setInterval(refresh,410);
    willOpen?.();
    return true;
  }
  function stage(){
    refresh();
    if(!dlg.open||pending||target)return;
    target=peers.get(select.value)??null;
    if(!target)return;
    targetText.textContent=target.nick;
    clearSecret();
    writeStatus("");
    controls();
    secret.focus({preventScroll:true});
  }
  async function commit(event){
    event.preventDefault();refresh();
    if(!dlg.open||pending||!target||!peers.has(target.id)||read()?.role!=="admin")return;
    if(!entered()){clearSecret();writeStatus("Введи текущий пароль от игры.",true);secret.focus();return;}
    const locked=target,g=generation;
    pending=true;controls();writeStatus("Отправлено. Ждём ответ сервера…");
    let request;
    try{request=send(locked.id,secret.value);}catch{}
    clearSecret();
    let result;
    try{result=await request;}catch{result={error:"network"};}
    pending=false;target=null;
    if(!dlg.open)return;
    refresh();
    if(g!==generation){writeStatus("");return;}
    if(result?.ok){
      writeStatus("Игрок «"+locked.nick+"» удалён из общего океана на 60 секунд.");
      select.value="";
    }else{
      const reason=result?.error;
      writeStatus(Object.hasOwn(errors,reason)?errors[reason]:errors.network,true);
      if(reason==="auth"&&peers.has(locked.id)){
        target=locked;
        secret.setAttribute("aria-invalid","true");
      }
    }
    controls();
    (target?secret:closeBtn).focus({preventScroll:true});
  }
  launcher.addEventListener("click",open);
  closeBtn.addEventListener("click",()=>dismiss());
  dlg.addEventListener("cancel",event=>{event.preventDefault();dismiss();});
  dlg.addEventListener("close",()=>{
    if(dlg.open)return; // A very quick reopen replaces the old focus event.
    clearInterval(timer);timer=0;target=null;signature="";peers.clear();clearSecret();
    afterClose?.(!suppressFocus);suppressFocus=false;
  });
  select.addEventListener("change",()=>{controls();writeStatus("");});
  prepare.addEventListener("click",stage);
  cancel.addEventListener("click",()=>{target=null;clearSecret();writeStatus("");controls();prepare.focus({preventScroll:true});});
  secret.addEventListener("input",()=>{secret.removeAttribute("aria-invalid");writeStatus("");controls();});
  const discard=()=>{clearSecret();controls();};
  document.addEventListener("visibilitychange",()=>{if(document.hidden)discard();});
  globalThis.addEventListener?.("pagehide",discard);
  box.addEventListener("submit",commit);

  return {open,close:dismiss,sync,shown:()=>dlg.open};
}
