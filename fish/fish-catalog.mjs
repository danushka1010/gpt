// The display selection and the catalog draft are separate: only Apply changes
// the 3D fish, options storage, or private-lobby pose.
import {mountCatalogModels} from "./catalog-models.mjs?v=46";
const number = new Intl.NumberFormat("ru-RU",{maximumFractionDigits:2});
const value = n => Number.isFinite(n) ? number.format(n) : "—";
const normalize = text => String(text).toLocaleLowerCase("ru-RU").replaceAll("ё","е").trim();
const svg = (id,cls="")=>'<svg class="icon '+cls+'" aria-hidden="true"><use href="#'+id+'"/></svg>';
const check = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 12 4 4 8-8"/></svg>';
const labels = ["Длина","Ход","Рывок","Здоровье"];
const accents = ["#ffad6a","#77b6ff","#f1a47d","#f9da71","#9ac8de","#b5c4fa","#78ddba","#ffd87b","#899fee","#9cdbdc","#66c7f3","#f2b5ac","#f59584","#f6c992"];

export function formatFishStats(stats=[]){
  const [length,cruise,sprint,hp]=stats;
  return [
    Number.isFinite(length) ? length<1 ? value(length*100)+" см" : value(length)+" м" : "—",
    Number.isFinite(cruise) ? value(cruise)+" м/с" : "—",
    Number.isFinite(sprint) ? value(sprint)+" м/с" : "—",
    Number.isFinite(hp) ? value(hp)+" HP" : "—"
  ];
}
function portrait(source,prefix){
  const clone=source?.cloneNode(true);
  if(!clone)return null;
  const ids=new Map();
  for(const part of clone.querySelectorAll("[id]")){
    const prior=part.id;
    part.id=prefix+"-"+prior;
    ids.set(prior,part.id);
  }
  for(const part of clone.querySelectorAll("*")){
    for(const a of Array.from(part.attributes)){
      const ref=a.value.match(/^url\(#([^)]*)\)$/)?.[1];
      if(ref&&ids.has(ref))part.setAttribute(a.name,"url(#"+ids.get(ref)+")");
      else if(a.localName==="href"&&a.value[0]==="#"&&ids.has(a.value.slice(1)))part.setAttributeNS(a.namespaceURI,a.name,"#"+ids.get(a.value.slice(1)));
    }
  }
  clone.setAttribute("focusable","false");
  clone.setAttribute("aria-hidden","true");
  return clone;
}

export function createFishCatalog({trigger,plates,species,traits,canOpen,selected,onChoose,makeModel,allowed=()=>true,unlockLevel=()=>null}){
  const dialog=document.createElement("dialog");
  dialog.id="fishCatalog";
  dialog.setAttribute("aria-labelledby","fishCatalogTitle");
  dialog.setAttribute("aria-describedby","fishCatalogIntro");
  dialog.innerHTML=
    '<div class="fc-shell">'+
      '<header class="fc-header"><div class="fc-heading">'+
        '<p class="fc-kicker">'+svg("school")+' <span>КАТАЛОГ РИФА</span></p>'+
        '<h2 id="fishCatalogTitle" tabindex="-1">Выбери рыбу</h2>'+
        '<p id="fishCatalogIntro">Рыбы для одиночной игры и лобби открываются с уровнями в «Эволюции». Открытые виды сохраняются в твоём профиле.</p>'+
      '</div><button class="fc-x" type="button" aria-label="Закрыть каталог"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m7 7 10 10m0-10L7 17"/></svg></button></header>'+
      '<div class="fc-bar">'+
        '<label class="fc-search"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="5.5"/><path d="m15 15 4 4"/></svg>'+
          '<input id="fishCatalogSearch" type="search" aria-label="Найти рыбу по названию" placeholder="Найти по названию" autocomplete="off" maxlength="60" spellcheck="false"></label>'+
        '<p class="fc-count" role="status" aria-live="polite"></p>'+
      '</div>'+
      '<div class="fc-scroll"><div class="fc-grid" role="radiogroup" aria-label="Доступные виды"></div>'+
        '<div class="fc-empty" hidden>'+svg("fish")+'<p>Такая рыба не нашлась</p><button type="button">Очистить поиск</button></div></div>'+
      '<footer class="fc-footer"><div class="fc-current"><span class="fc-mini"><canvas class="fc-model" aria-hidden="true"></canvas></span><div><span>ТВОЙ ВЫБОР</span><strong aria-live="polite"></strong></div></div>'+
        '<div class="fc-actions"><button class="fc-back" type="button">Назад</button><button class="fc-apply" type="button">Подтвердить '+check+'</button></div>'+
      '</footer>'+
    '</div>';
  document.body.append(dialog);
  const $=selector=>dialog.querySelector(selector),
    title=$("#fishCatalogTitle"),search=$("#fishCatalogSearch"),grid=$(".fc-grid"),counter=$(".fc-count"),
    empty=$(".fc-empty"),scroll=$(".fc-scroll"),apply=$(".fc-apply"),current=$(".fc-current strong"),
    mini=$(".fc-mini");
  const models=mountCatalogModels({dialog,scroll,makeModel});
  const cards=[];
  let draft=-1, stats=[];
  const parts=["вид","вида","видов"];
  const plural=n=>n%100>=11&&n%100<=14?parts[2]:n%10===1?parts[0]:n%10>=2&&n%10<=4?parts[1]:parts[2];
  function buildCards(){
    if(cards.length)return;
    const list=document.createDocumentFragment();
    for(const [i,[name,latin]] of species.entries()){
      const card=document.createElement("label");
      card.className="fc-card";card.dataset.fishCard=String(i);
      card.style.setProperty("--fc-accent",accents[i]||"#aaddd3");
      card.innerHTML=
        '<input class="fc-radio" type="radio" name="reef-fish-picked">'+
        '<span class="fc-art"><span class="fc-id"></span><span class="fc-medal" aria-hidden="true">'+check+'</span></span>'+
        '<span class="fc-copy"><span class="fc-fish-name"></span><span class="fc-latin" lang="la"></span><span class="fc-trait"></span>'+
          '<span class="fc-lock-note" hidden></span><span class="fc-stats"></span></span>';
      const find=s=>card.querySelector(s), input=find("input");
      find(".fc-id").textContent=String(i+1).padStart(2,"0");
      if(i===13){
        const badge=document.createElement("span");
        badge.className="fc-new";badge.textContent="Новый вид";
        find(".fc-art").append(badge);
      }
      const drawing=portrait(plates.children[i]?.querySelector("svg"),"fc-plate-"+i);
      if(drawing){drawing.classList.add("fc-drawing");find(".fc-art").append(drawing);}
      const layer=document.createElement("canvas");
      layer.className="fc-model";layer.setAttribute("aria-hidden","true");find(".fc-art").append(layer);
      const nameEl=find(".fc-fish-name");nameEl.id="fc-name-"+i;nameEl.textContent=name;
      find(".fc-latin").textContent=latin;
      const traitEl=find(".fc-trait");traitEl.id="fc-trait-"+i;traitEl.textContent=traits[i]||"";
      input.setAttribute("aria-labelledby",nameEl.id);
      const lockNote=find(".fc-lock-note");
      lockNote.id="fc-lock-"+i;
      input.setAttribute("aria-describedby",traitEl.id+" "+lockNote.id);
      input.value=String(i);
      const metrics=labels.map(label=>{
        const pair=document.createElement("span"), term=document.createElement("span"), amount=document.createElement("b");
        term.textContent=label;pair.append(term,amount);return {pair,amount};
      });
      find(".fc-stats").append(...metrics.map(m=>m.pair));
      cards.push({card,input,lockNote,key:normalize(name+" "+latin),values:metrics.map(m=>m.amount)});
      list.append(card);
    }
    grid.append(list);setStats(stats);
  }
  function setStats(next){
    stats=next;
    cards.forEach(({values},i)=>formatFishStats(stats[i]).forEach((v,k)=>values[k].textContent=v));
  }
  function filter(){
    const query=normalize(search.value), keys=query.split(/\s+/);
    let count=0;
    for(const {card,key,input} of cards){
      card.hidden=query!==""&&!keys.every(token=>key.includes(token));
      input.disabled=card.hidden||!allowed(Number(input.value));
      if(!card.hidden)count++;
    }
    counter.textContent=(query ? count+" / "+cards.length : cards.length+" "+plural(cards.length));
    empty.hidden=count!==0;
    grid.classList.toggle("fc-one",count===1);
    scroll.scrollTop=0;
  }
  function setDraft(i){
    if(!cards[i]||!allowed(i))return;
    draft=i;
    cards.forEach(({card,input},j)=>{
      input.checked=j===i;
      card.toggleAttribute("data-picked",j===i);
    });
    current.textContent=species[i][0];
    const drawing=portrait(plates.children[i]?.querySelector("svg"),"fc-selection");
    mini.querySelector("svg")?.remove();
    if(drawing)mini.prepend(drawing);
    models.syncMini();
  }
  function refreshAccess(){
    for(const [id,{card,input,lockNote}] of cards.entries()){
      const locked=!allowed(id),level=unlockLevel(id);
      card.toggleAttribute("data-locked",locked);
      input.disabled=locked||card.hidden;
      lockNote.hidden=!locked;
      lockNote.textContent=locked?(level===null?"Недоступно в «Эволюции»":"Откроется на уровне "+level):"";
    }
    if(cards.length&&!allowed(draft))setDraft(allowed(selected())?selected():cards.findIndex((_,id)=>allowed(id)));
    apply.disabled=draft<0||!allowed(draft);
  }
  function open(){
    if(dialog.open||!canOpen()||document.querySelector("dialog[open]"))return false;
    buildCards();
    search.value="";filter();setDraft(cards[selected()]?selected():7);refreshAccess();
    dialog.showModal();models.start();
    // Focus the heading rather than the filter: browsing doesn't summon a
    // phone keyboard or jump straight to a card far down the scrolling list.
    title.focus({preventScroll:true});
    return true;
  }
  function close(restore=true){
    if(!dialog.open)return;
    models.stop();dialog.close();
    if(restore&&canOpen())trigger.focus({preventScroll:true});
  }
  function choose(){
    if(!dialog.open||!cards[draft]||!allowed(draft)||!canOpen())return;
    const index=draft;
    close();
    onChoose(index);
  }
  grid.addEventListener("change",event=>{
    if(event.target.matches(".fc-radio:checked"))setDraft(+event.target.value);
  });
  grid.addEventListener("keydown",event=>{
    if(event.key==="Enter"&&event.target.matches(".fc-radio")){
      event.preventDefault();
      setDraft(+event.target.value);choose();
    }
  });
  empty.querySelector("button").addEventListener("click",()=>{search.value="";filter();search.focus();});
  search.addEventListener("input",filter);
  $(".fc-x").addEventListener("click",()=>close());
  $(".fc-back").addEventListener("click",()=>close());
  apply.addEventListener("click",choose);
  dialog.addEventListener("cancel",event=>{event.preventDefault();close();});
  let backdropDown=false;
  dialog.addEventListener("pointerdown",event=>{backdropDown=event.target===dialog;});
  dialog.addEventListener("click",event=>{if(event.target===dialog&&backdropDown)close();backdropDown=false;});
  trigger.addEventListener("click",open);
  return {get open(){return dialog.open;},close,setStats,refreshAccess};
}
