(function (){
  "use strict";
  const find=id=>document.getElementById(id);
  const dialog=find('lobby'), stateText=find('lobby-state'), roomField=find('room-code'), bar=find('lobby-bar'), joinInput=find('join-code'), joinForm=find('join-form');
  const API='https://stone-cradle-lobbies.zestytern16384.chatgpt.site/api/room';
  const validCode=v=>typeof v==='string'&&/^[23456789ABCDEFGHJKMNPQRSTUVWXYZ]{8}$/.test(v);
  const normalize=v=>(v||'').toUpperCase().replace(/[\s-]+/g,'');
  const queue=[];
  let role='',code='',state='idle',timer=0,revision=0,conn=null,failures=0;
  let localFrame={p:null,e:[]}, cursor=0, epoch='', seen=0, wasConnected=false;
  const push=(n)=>{
    if(n.k==='pose')for(let i=queue.length-1;i>=0;i--)if(queue[i].k==='pose'){queue.splice(i,1);break;}
    if(queue.length>=120)queue.splice(0,4);
    queue.push(n);
  };
  const keep=(n,lo,hi)=>typeof n==='number'&&Number.isFinite(n)&&n>=lo&&n<=hi;
  const safeId=n=>Number.isSafeInteger(n)&&n>=0&&n<12000;
  const vec=(v,lim)=>Array.isArray(v)&&v.length===3&&v.every(n=>keep(n,-lim,lim));
  function filtered(payload){
    if(!payload||typeof payload!=='object'||Array.isArray(payload))return null;
    if(payload.k==='pose'){
      if(!vec(payload.p,420)||!keep(payload.y,-10,10)||!keep(payload.g,1,2.01)||!keep(payload.s,0,20)||typeof payload.a!=='boolean'||!Array.isArray(payload.l)||payload.l.length!==7)return null;
      if(!payload.l.slice(0,3).every(v=>typeof v==='string'&&/^#[0-9a-f]{6}$/i.test(v))||!payload.l.slice(3).every(v=>[0,1,2,3].includes(v)))return null;
      return {k:'pose',p:payload.p,y:payload.y,g:payload.g,s:payload.s,a:payload.a,l:payload.l};
    }
    if((payload.k==='eat'||payload.k==='damage')&&safeId(payload.id))return {k:payload.k,id:payload.id};
    if(payload.k==='tree'&&vec(payload.p,420)&&vec(payload.d,1.01))return {k:'tree',p:payload.p,d:payload.d};
    if(payload.k==='sync'&&Array.isArray(payload.p)&&Array.isArray(payload.d)&&payload.p.length<=512&&payload.d.length<=1024&&payload.p.every(safeId)&&payload.d.every(safeId))return {k:'sync',p:payload.p,d:payload.d};
    return null;
  }
  // A room code identifies a map as well as a connection. This hash is
  // deterministic in every browser and sends no additional account data.
  function seedOfRoom(){
    if(!validCode(code))return 0;
    let seed=2166136261;
    for(const c of 'velikany-map-v4:'+code)seed=Math.imul(seed^c.charCodeAt(0),16777619);
    return (seed>>>1)||1;
  }
  function display(next,msg,error=false){
    state=next;
    stateText.textContent=msg;
    stateText.dataset.error=String(error);
    roomField.textContent=code;
    roomField.parentElement.hidden=!(validCode(code)&&role==='host'&&state!=='idle'&&state!=='error');
    joinForm.hidden=state==='connected'||state==='waiting';
    find('choose-host').hidden=state==='waiting'||state==='connected';
    find('leave-room').hidden=state==='idle'||state==='error';
    find('start-room').hidden=state!=='connected';
    bar.hidden=!(state==='connected'||state==='waiting');
    bar.textContent=state==='connected'?'●  Лобби · двое':'◌  Лобби · '+code;
  }

  const friendly={
    missing:'Лобби не найдено. Проверь код и попроси друга оставить игру открытой.',
    full:'В лобби уже два игрока.',
    busy:'Все комнаты заняты. Попробуй создать лобби ещё раз чуть позже.',
    closed:'Лобби закрылось. Попроси хозяина создать новое.',
    service:'Служба лобби пока не отвечает. Попробуй ещё раз.',
    code:'Проверь код лобби.'
  };
  async function call(body,keepalive=false){
    const ctl=keepalive?null:new AbortController();
    const timeout=ctl?setTimeout(()=>ctl.abort(),6500):0;
    try {
      const response=await fetch(API,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),cache:'no-store',mode:'cors',credentials:'omit',keepalive,signal:ctl?.signal});
      const data=await response.json();
      if(!response.ok){const e=new Error(data.error||'service');e.type=data.error||'service';throw e;}
      return data;
    } finally {clearTimeout(timeout);}
  }
  function schedule(ms,id=revision){
    clearTimeout(timer);timer=setTimeout(()=>{if(id===revision)tick(id);},ms);
  }
  function depart(inform=true){
    ++revision;clearTimeout(timer);
    const old=conn;conn=null;code='';role='';failures=0;seen=cursor=0;epoch='';localFrame={p:null,e:[]};wasConnected=false;
    if(old)call({...old,a:'leave'},true).catch(()=>{});
    if(inform)push({k:'link',on:false});
  }
  function fail(reason){depart();display('error',reason,true);}
  async function start(request,key=''){
    depart();const id=revision;
    role=request==='create'?'host':'guest';
    display('connecting',role==='host'?'Создаю лобби…':'Подключаюсь к лобби…');
    try {
      const result=await call(request==='create'?{a:'create'}:{a:'join',code:key});
      if(id!==revision){
        if(result.token)call({...result,a:'leave'},true).catch(()=>{});
        return;
      }
      if(!validCode(result.code)||typeof result.token!=='string'||result.role!==role)throw Error('invalid response');
      conn={code:result.code,token:result.token,role:result.role};
      code=result.code;
      if(role==='host')display('waiting','Передай код другу. Он введёт его на этом же сайте.');
      schedule(0,id);
    } catch(e){if(id===revision)fail(friendly[e?.type]||'Не удалось связаться со службой лобби. Проверь сеть и попробуй ещё раз.');}
  }
  async function tick(id){
    if(id!==revision||!conn)return;
    try{
      const data=await call({...conn,a:'tick',f:localFrame});
      if(id!==revision||!conn)return;
      failures=0;
      const peer=Boolean(data.connected);
      if(peer!==wasConnected){
        wasConnected=peer;
        push({k:'link',on:peer,role});
        if(!peer){seen=0;epoch='';localFrame.e=[];}
      }
      if(peer){
        if(state!=='connected')display('connected',role==='host'?'Друг подключился. Теперь вы можете зайти в игру.':'Ты подключился. Нажми «Войти в игру».');
        if(data.epoch!==epoch){epoch=data.epoch;seen=0;}
        const frame=data.frame;
        const pose=filtered(frame?.p);if(pose?.k==='pose')push(pose);
        if(Array.isArray(frame?.e))for(const item of frame.e){
          if(!Number.isSafeInteger(item?.n)||item.n<=seen)continue;
          seen=item.n;
          if(item.body?.k==='begin'){push({k:'friend-start'});continue;}
          const message=filtered(item.body);if(message&&message.k!=='pose')push(message);
        }
      }else if(role==='host'&&state!=='waiting'){
        display('waiting','Друг отключился. Код комнаты по-прежнему действует.');
      }
      schedule(peer?190:1000,id);
    }catch(e){
      if(id!==revision)return;
      if(e?.type==='closed'||e?.type==='token'||++failures>=5){fail(friendly[e?.type]||'Связь с лобби прервалась. Попробуй подключиться снова.');return;}
      schedule(failures*650,id);
    }
  }
  function sendEvent(data){
    localFrame.e.push({n:++cursor,body:data});
    if(localFrame.e.length>24)localFrame.e.shift();
  }
  function show(){
    if(!dialog.open){if(typeof dialog.showModal==='function')dialog.showModal();else dialog.setAttribute('open','');}
  }
  function close(){
    if(dialog.open){if(typeof dialog.close==='function')dialog.close();else dialog.removeAttribute('open');}
    document.querySelector('iframe')?.focus();
  }
  find('choose-host').onclick=()=>start('create');
  joinForm.onsubmit=e=>{e.preventDefault();const key=normalize(joinInput.value);if(!validCode(key)){stateText.textContent='Введи код из 8 знаков.';stateText.dataset.error='true';joinInput.focus();return;}start('join',key);};
  find('copy-code').onclick=async()=>{try{await navigator.clipboard.writeText(code);stateText.textContent='Код скопирован. Отправь его другу.';}catch{const range=document.createRange();range.selectNodeContents(roomField);const s=getSelection();s?.removeAllRanges();s?.addRange(range);stateText.textContent='Код выделен. Нажми Ctrl+C.';}};
  find('close-room').onclick=close;
  find('leave-room').onclick=()=>{depart();display('idle','Создай комнату или введи код друга.');};
  find('start-room').onclick=()=>{if(state!=='connected')return;sendEvent({k:'begin'});push({k:'start'});close();};
  bar.onclick=show;
  window.addEventListener('pagehide',()=>depart(false));
  window.GiantsNet=Object.freeze({
    show,close,
    modalOpen:()=>dialog.open,
    take:()=>JSON.stringify(queue.splice(0,queue.length)),
    status:()=>state,
    worldSeed:seedOfRoom,
    send(source){
      if(state!=='connected'||typeof source!=='string'||source.length>11000)return false;
      let data;try{data=filtered(JSON.parse(source));}catch{return false;}
      if(!data)return false;
      if(data.k==='pose')localFrame.p=data;
      else sendEvent(data);
      return true;
    }
  });
  display('idle','Создай комнату или введи код друга.');
})();
