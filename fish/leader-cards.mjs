// The public leaderboard reply is deliberately enough for the whole view.
// There is no account lookup by name, account ID, or other private key.
import {REEF_CARD_THEMES, isReefCardSpecies, reefSpeciesName, reefSpeciesBadge, normalizePlayerCard} from "./player-card.mjs?v=46";

const count = new Intl.NumberFormat("ru-RU");
const validCount = n => Number.isSafeInteger(n) && n >= 0;
const medals = [null,
  ["Королевская", "#784314","#ce8828","#ffde70","#fff9ca","#14b497"],
  ["Серебряная", "#415575","#7f9fb8","#d0e3ec","#fbffff","#3988ef"],
  ["Бронзовая", "#69301c","#b7643d","#f2ab70","#ffe4bd","#ee7643"]
];
let sequence=0;

// A three-layer chased-metal bezel with its own bevel, leaves, crown and gem.
// SVG gradient IDs must remain unique between the table and the open card.
function bezel(rank){
  const [,shadow,mid,face,shine,jewel]=medals[rank], id="reefMedal"+(++sequence);
  const metal="url(#"+id+")";
  const leaf='<path d="M18 75Q4 62 7 48M14 69Q3 65 3 56Q10 58 14 69M10 59Q1 53 4 44Q10 50 10 59M9 50Q3 41 9 33Q12 40 9 50M11 40Q10 29 16 25Q17 36 11 40M22 79Q11 81 6 72Q15 71 22 79Z"/>';
  const crest=rank===1
    ? '<path d="M30 20L24 7L39 13L50 1L61 13L76 7L70 20Q50 14 30 20Z"/><path d="M33 17L30 12L41 15L50 5L59 15L70 12L67 17Q50 13 33 17Z" fill="'+shadow+'" opacity=".63"/><path d="M31 21Q50 16 69 21" fill="none" stroke="'+shine+'" stroke-width="2"/><path d="M50 5L55 11L50 17L45 11Z" fill="'+jewel+'" stroke="'+shine+'"/><circle cx="24" cy="7" r="1.9"/><circle cx="76" cy="7" r="1.9"/>'
    : rank===2
    ? '<path d="M50 20Q29 18 24 6Q39 7 50 15Q61 7 76 6Q71 18 50 20ZM50 5L57 13L50 21L43 13Z"/><path d="M50 8L54 13L50 18L46 13Z" fill="'+jewel+'" stroke="'+shine+'"/>'
    : '<path d="M38 16L50 7L62 16L50 22Z"/><path d="M50 10L56 15L50 19L44 15Z" fill="'+jewel+'" stroke="'+shine+'"/>';
  const svg=document.createElementNS("http://www.w3.org/2000/svg","svg");
  svg.setAttribute("viewBox","0 0 100 100");svg.setAttribute("class","lb-bezel");
  svg.setAttribute("aria-hidden","true");svg.setAttribute("focusable","false");
  svg.innerHTML='<defs><linearGradient id="'+id+'" x1=".14" y1="0" x2=".84" y2="1">'+
    [shine,face,mid,shine,face,mid,shadow,face,shine].map((c,i)=>'<stop offset="'+(i/8)+'" stop-color="'+c+'"/>').join("")+
    '</linearGradient></defs>'+
    '<g fill="none"><circle cx="50" cy="52" r="37.7" stroke="'+shadow+'" stroke-width="9"/>'+
    '<circle cx="50" cy="52" r="38" stroke="'+metal+'" stroke-width="6.4"/>'+
    '<circle cx="50" cy="52" r="33.5" stroke="'+shine+'" stroke-width="1.2"/>'+
    '<circle cx="50" cy="52" r="38.2" stroke="'+shadow+'" opacity=".64" stroke-width="1.6" stroke-dasharray="1.3 5.35"/></g>'+
    '<g fill="'+metal+'" stroke="'+shadow+'" stroke-width="1.1" stroke-linejoin="round">'+
    leaf+'<g transform="translate(100 0) scale(-1 1)">'+leaf+'</g>'+crest+
    '<path d="M22 81Q31 86 43 86L50 82L57 86Q69 86 78 81L66 92L58 91L50 98L42 91L34 92Z"/>'+
    '<path d="M50 85L55 89L50 95L45 89Z" fill="'+jewel+'" stroke="'+shine+'"/>'+
    '<path d="M20 21L22 26L27 28L22 30L20 35L18 30L13 28L18 26Z" fill="'+shine+'" stroke="none"/></g>';
  return svg;
}

// Original miniature seascapes, cached once per palette. Only fixed drawing
// commands enter the data image. The user's nick and stats are plain text.
const artCache=new Map();
const palettes={
  lagoon:["#083746","#13959a","#022a3f","#87f6dd"],
  kelp:["#112f32","#4c9356","#082733","#c2ea79"],
  coral:["#411f37","#bc5355","#301733","#ffb080"],
  gold:["#3b2630","#c38339","#311f30","#ffd18a"],
  abyss:["#091538","#214685","#071029","#37cbe8"],
  pearl:["#283857","#8ba5cf","#1a3049","#feefea"],
  violet:["#211e49","#79549f","#111834","#c2b0fc"],
  sunset:["#482549","#e67745","#261739","#ffcf7d"]
};
function scenery(theme) {
  if(artCache.has(theme))return artCache.get(theme);
  const [deep,water,ink,light]=palettes[theme];
  const sky=theme==="sunset"||theme==="violet",night=theme==="violet";
  let drawing="";
  const dots=(n,from,to)=>Array.from({length:n},(_,i)=>
    '<circle cx="'+(i*83%400)+'" cy="'+(from+(i*37)%(to-from))+'" r="'+(.4+i%7*.125)+'" fill="'+light+'" opacity="'+(.24+i%5*.12)+'"/>').join("");
  if(sky){
    drawing+=dots(night?50:12,0,39)+
      '<circle cx="284" cy="32" r="18" fill="'+light+'" opacity=".14"/><circle cx="284" cy="32" r="13" fill="'+light+'"/>'+
      (night?'<circle cx="289" cy="28" r="11.5" fill="#8159a4"/>':'')+
      '<path d="M0 34L72 37L140 26L195 35L228 32L260 42L308 42L331 32L350 35L374 20L400 24V80H0Z" fill="'+ink+'" opacity=".53"/>'+
      '<path d="M0 41Q70 37 135 41T270 41T400 41V80H0Z" fill="'+ink+'" opacity=".8"/>'+
      Array.from({length:9},(_,i)=>'<path d="M'+(263+i*11%20)+' '+(43+i*3.5)+'h'+(35-i*3)+'" stroke="'+light+'" stroke-width="1.3" opacity="'+(.67-i*.06)+'"/>').join("")+
      '<path d="M0 54Q75 51 144 57T273 55T400 49M0 64Q60 60 120 63T251 62T400 59" stroke="'+light+'" opacity=".28" fill="none"/>';
  }else{
    drawing+='<path d="M202 0L143 80H104L195 0M266 0L219 80H239L272 0M353 0L280 80H313L362 0M394 0L366 80H379L398 0" fill="'+light+'" opacity=".1"/>'+dots(26,3,74);
    drawing+='<path d="M0 41Q40 51 63 67T178 76T283 63T400 38V80H0Z" fill="'+ink+'" opacity=".5"/>';
    if(theme==="coral"||theme==="gold"){
      for(const [x,y,s] of [[0,76,1.1],[244,88,.75],[279,78,1],[378,85,1.3],[404,73,.98]]){
        drawing+='<g transform="translate('+x+' '+y+') scale('+s+')" fill="none" stroke="'+light+'" opacity=".6" stroke-width="3" stroke-linecap="round"><path d="M0 4Q-7 -14 3 -25L0 -34M-2 -9Q-18 -12 -18 -26M-17 -19L-24 -26M0 -16Q12 -14 15 -27L14 -34M13 -20L24 -27M2 -26L6 -31M-20 -20L-12 -31"/></g>';
      }
    }else if(theme==="kelp"){
      for(const x of [2,14,43,205,236,254,272,293,332,356,371,399]){
        drawing+='<path transform="translate('+x+' 80) scale(1 '+(.34+(x%19)*.04)+')" fill="'+light+'" opacity=".42" d="M0 0Q-22 -27 -12 -40Q-8 -22 0 -15C-16 -57 13 -42 10 -76C22 -55 -5 -40 4 -21Q7 -36 21 -41Q16 -23 6 -19L4 0Z"/>';
      }
    }else if(theme==="pearl"){
      for(const [x,y,r] of [[20,20,17],[224,66,9],[259,49,18],[291,14,9],[378,26,26],[399,72,17]]){
        drawing+='<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="url(#pearl)" stroke="#e6fffd" stroke-opacity=".44"/>';
      }
    }else if(theme==="abyss"){
      for(const [x,y,s] of [[17,34,.8],[271,28,1],[375,17,.75],[332,53,.5]]){
        drawing+='<g transform="translate('+x+' '+y+') scale('+s+')" stroke="'+light+'" stroke-opacity=".7"><path d="M-15 0C-14 -22 14 -22 15 0Q5 6 -15 0Z" fill="#53b6ea" fill-opacity=".42"/><path d="M-10 1Q-15 12 -8 17T-9 34M-4 1Q1 8 -3 13T2 41M6 1Q4 9 10 19T8 31M10 1Q15 11 12 15" fill="none"/></g>';
      }
    }else{
      for(const [x,y,s] of [[230,13,.8],[252,22,1],[279,18,1.3],[271,37,.65],[299,30,.7],[342,11,.65],[388,51,1.2]]){
        drawing+='<path transform="translate('+x+' '+y+') scale('+s+')" d="M0 0Q8 -7 16 -1L22 -5L21 5L16 1Q7 6 0 0Z" fill="'+ink+'" opacity=".78"/>';
      }
    }
    drawing+='<path d="M0 54Q54 80 127 71T243 76Q278 63 311 73Q358 70 400 54V80H0Z" fill="'+ink+'" opacity=".72"/>';
  }
  const picture='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 80" preserveAspectRatio="none">'+
    '<defs><linearGradient id="sea" x2=".92" y2=".45"><stop stop-color="'+deep+'"/><stop offset=".57" stop-color="'+deep+'"/><stop offset="1" stop-color="'+water+'"/></linearGradient>'+
    '<radialGradient id="pearl" cx=".3" cy=".24" r=".78"><stop stop-color="white" stop-opacity=".87"/><stop offset=".38" stop-color="#d1f8fd" stop-opacity=".27"/><stop offset=".85" stop-color="#d8a6ff" stop-opacity=".15"/><stop offset="1" stop-color="#edf9ff" stop-opacity=".57"/></radialGradient>'+
    '<linearGradient id="shade"><stop stop-color="'+ink+'" stop-opacity=".18"/><stop offset=".42" stop-color="'+ink+'" stop-opacity=".6"/><stop offset=".7" stop-color="'+ink+'" stop-opacity="0"/><stop offset="1" stop-color="'+ink+'" stop-opacity=".55"/></linearGradient></defs>'+
    '<path fill="url(#sea)" d="M0 0H400V80H0Z"/>'+drawing+'<path fill="url(#shade)" d="M0 0H400V80H0Z"/></svg>';
  const result='url("data:image/svg+xml,'+encodeURIComponent(picture)+'")';
  artCache.set(theme,result);
  return result;
}
function eligible(row,rank,metric) {
  if(metric==="deaths")return 0;
  const score=metric==="kills"?(row.fishKills??row.stats?.fishKills):metric==="xp"?row.xp:row.playMs;
  if(!medals[rank]||!validCount(score)||score===0)return 0;
  if(row.stats&&(!Array.isArray(row.stats.frames)||!row.stats.frames.includes(rank)))return 0;
  return rank;
}
function buildAvatar(id,rank,button=false){
  const el=document.createElement(button?"button":"span");
  el.className="leader-avatar lb-portrait";
  if(button)el.type="button";
  if(isReefCardSpecies(id))el.append(reefSpeciesBadge(id));
  else el.innerHTML='<svg class="icon" aria-hidden="true"><use href="#fish"/></svg>';
  if(medals[rank]){
    el.dataset.medal=rank;
    el.append(bezel(rank));
  }
  return el;
}
function cells(container,term,value) {
  const dt=document.createElement("dt"), dd=document.createElement("dd");
  dt.textContent=term;dd.append(value);
  container.append(dt,dd);
}
function framePrizes(container, frames, awarded=false){
  container.replaceChildren();
  if(!frames)return;
  for(let rank=1;rank<=3;rank++){
    const prize=document.createElement("div"),name=document.createElement("span");
    const earned=frames.has(rank);
    prize.toggleAttribute("data-locked",!earned);
    name.textContent=medals[rank][0];
    prize.append(bezel(rank),name);
    prize.setAttribute("role","img");
    prize.setAttribute("aria-label",name.textContent+" · "+(awarded?"открыта":rank+" место · "+(earned?"открыта":"закрыта")));
    prize.title=prize.getAttribute("aria-label");
    container.append(prize);
  }
}

// This comes from the signed-in account response, never from local storage
// or a guessed identity. Ranking appearances still depend on actual place.
export function mountBonusFrames(anchor){
  const section=document.createElement("section");
  section.id="reefBonusFrames";section.hidden=true;
  section.setAttribute("aria-labelledby","reefBonusFramesTitle");
  section.dataset.cardTheme="lagoon";
  section.innerHTML='<div class="lb-bonus-top"><h3 id="reefBonusFramesTitle">Коллекция рамок</h3><span></span></div><div class="lb-prizes"></div><p>В таблице лидеров рамка соответствует текущему месту.</p>';
  anchor.before(section);
  const tally=section.querySelector(".lb-bonus-top span"),prizes=section.querySelector(".lb-prizes");
  let previous="";
  return values=>{
    const frames=new Set([1,2,3].filter(rank=>Array.isArray(values)&&values.includes(rank)));
    const key=Array.from(frames).join(",");
    section.hidden=!frames.size;
    if(key===previous)return;
    previous=key;
    tally.textContent=frames.size+" из 3 открыто";
    framePrizes(prizes,frames.size?frames:null,true);
  };
}
export function makeLeaderCards({account, duration, titles}) {
  // Kept inside #reefAccount for its shared theme palette, promoted to the
  // top layer by showModal so a long table never crops the detail view.
  const panel=document.createElement("dialog");
  panel.id="reefLeaderCard";panel.className="reef-dialog";
  panel.setAttribute("aria-labelledby","lbPlayerName");
  panel.innerHTML='<header class="lb-cover"><div class="lb-head">'+
    '<span class="lb-ranking"></span><button type="button" class="lb-close" aria-label="Закрыть карточку игрока" autofocus><svg class="icon"><use href="#close"/></svg></button>'+
    '</div><div class="lb-main"><div class="lb-port"></div><div class="lb-byline"><h2 id="lbPlayerName" dir="auto"></h2><span class="lb-title"></span><p class="lb-fish"></p></div></div></header>'+
    '<div class="lb-info"><dl class="lb-stats"></dl><div class="lb-frames"><h3>Открытые рамки</h3><span class="lb-tally"></span></div>'+
    '<div class="lb-prizes"></div><p class="lb-note">Рамка в таблице показывает текущее место в выбранном рейтинге. В «Эволюции» учтены победы в PvP и дикие рыбы, пойманные с этого обновления.</p></div>';
  account.append(panel);
  const find=s=>panel.querySelector(s);
  const close=()=>{if(panel.open)panel.close();};
  find(".lb-close").onclick=close;
  panel.addEventListener("click",e=>{
    if(e.target!==panel)return;
    const r=panel.getBoundingClientRect();
    if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)close();
  });
  account.addEventListener("close",close);
  const display=(row,rank,metric,theme)=>{
    if(panel.open||!account.open)return;
    panel.dataset.cardTheme=theme;
    panel.style.setProperty("--lb-art",scenery(theme));
    find(".lb-ranking").textContent=rank+" место · "+(metric==="xp"?"По XP":metric==="kills"?"По убийствам":metric==="deaths"?"По смертям":"По времени");
    find(".lb-note").textContent=metric==="deaths"?"За места по смертям рамки не выдаются. Ранее открытые рамки сохранены."
      :"Рамка в таблице показывает текущее место в выбранном рейтинге. В «Эволюции» учтены победы в PvP и дикие рыбы, пойманные с этого обновления.";
    find(".lb-port").replaceChildren(buildAvatar(row.card?.avatar,eligible(row,rank,metric)));
    find("#lbPlayerName").textContent=row.nick;
    const title=Object.hasOwn(titles,row.title)?titles[row.title]:"";
    find(".lb-title").textContent=title;
    find(".lb-title").hidden=!title;
    const fav=row.card?.favorite;
    find(".lb-fish").textContent=isReefCardSpecies(fav)?"Любимая рыба: "+reefSpeciesName(fav):"Любимая рыба не выбрана";
    const stats=find(".lb-stats"), time=row.stats?.playMs??row.playMs;
    stats.replaceChildren();
    cells(stats,"Рыб убито",validCount(row.stats?.fishKills)?count.format(row.stats.fishKills):"—");
    if(metric==="deaths")cells(stats,"Смерти",validCount(row.deaths)?count.format(row.deaths):"—");
    cells(stats,"Время в игре",validCount(time)?duration(time):"—");
    cells(stats,"Оформление",REEF_CARD_THEMES[theme].label);
    const ranks=row.stats?.frames;
    const frames=Array.isArray(ranks)?new Set(ranks.filter(n=>Number.isInteger(n)&&n>=1&&n<=3)):null;
    find(".lb-tally").textContent=frames?frames.size+" из 3":"Нет данных";
    const prizes=find(".lb-prizes");
    framePrizes(prizes,frames);
    prizes.hidden=!frames;
    panel.showModal();
    panel.scrollTop=0;
  };
  function add(row,tr,rank,metric){
    const theme=normalizePlayerCard(row.card).theme;
    tr.dataset.cardStyle=theme;
    tr.style.setProperty("--lb-art",scenery(theme));
    const medal=eligible(row,rank,metric);
    const el=buildAvatar(row.card?.avatar,medal,true);
    el.title="Профиль игрока "+row.nick;
    el.setAttribute("aria-label",el.title+(medals[medal]?" · "+medals[medal][0]+" рамка":""));
    el.setAttribute("aria-haspopup","dialog");
    el.setAttribute("aria-controls",panel.id);
    el.onclick=()=>display(row,rank,metric,theme);
    return el;
  }
  return {add,close};
}
