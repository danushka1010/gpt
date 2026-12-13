import {formatInvite,readInvite,versionMessage} from "./build.mjs?v=44";
import {HIDE_DIAMETER,hideRules} from "./hide-game.mjs?v=28";
import {createFishCatalog,formatFishStats} from "./fish-catalog.mjs?v=44";

// Hand-drawn profile plates follow the mesh order in fish.mjs.
const species = [
  ["Рыба-клоун","Amphiprion ocellaris",`
    <path fill="#f18532" stroke="#382836" stroke-width="2.8" d="M27 21C31 9 51 10 56 15Q69 13 72 25L69 39Q59 49 51 46L29 45Z"/>
    <path fill="#f79837" stroke="#282738" stroke-width="2.8" d="M67 30Q83 16 91 21Q97 31 90 40Q80 43 67 34Z"/>
    <path fill="url(#prism0)" d="M6 32Q20 13 41 16Q59 16 76 29L76 34Q57 46 30 45Q14 43 6 34Z"/>
    <g fill="#fff7de" stroke="#382c3c" stroke-width="2.3"><path d="M22 20Q26 17 33 16Q28 32 36 45L26 44Q17 31 22 20Z"/><path d="M42 16L51 17Q56 21 54 24L58 29Q51 35 55 42L45 44Q44 38 41 33L38 29Q44 22 42 16Z"/><path d="M66 23L72 26Q70 32 74 35L68 38Q64 31 66 23Z"/></g>
    <path fill="#f9a032" stroke="#452d2b" stroke-width="2" d="M31 32Q45 30 43 40Q36 43 31 32Z"/>
    <circle cx="15" cy="30" r="3.1" fill="#22232a"/><circle cx="14.4" cy="29" r="1.1" fill="white"/>`],
  ["Голубой хирург","Paracanthurus hepatus",`
    <path fill="#152335" d="M67 29Q87 20 95 17Q87 31 95 44L66 34Z"/>
    <path fill="#ffdc4c" d="M67 29L91 21Q84 30 91 40L67 34Z"/>
    <path fill="url(#prism1)" stroke="#13243f" stroke-width="1.8" d="M5 32Q13 17 32 12Q58 6 69 22L78 29L77 34Q67 35 62 44Q49 55 25 46Q12 42 5 32Z"/>
    <path fill="#0a203b" fill-rule="evenodd" d="M11 27Q27 13 46 17Q56 16 65 24L77 29L69 34Q56 32 46 34Q36 39 31 33Q29 26 20 26ZM36 21Q37 30 52 28Q58 26 48 22Q42 20 36 21Z"/>
    <path fill="#ffd944" d="M26 32Q35 30 39 38Q31 40 26 32Z"/>
    <circle cx="16" cy="28" r="3.6" fill="#151e32"/><circle cx="15.4" cy="27" r="1.2" fill="#e2f5ff"/>`],
  ["Крылатка","Pterois volitans",`
    <path fill="#da7655" d="M21 22L18 2L28 17L29 0L36 16L40 0L43 17L51 1L50 20L63 4L58 25L71 11L63 33L88 22Q95 32 87 43L62 35Q65 46 74 52L58 44L54 54L36 43Z"/>
    <g stroke="#ffdab8" stroke-width="1.8" stroke-linecap="round"><path d="M26 25L18 2M34 23L29 1M41 23L40 1M47 25L51 1M53 27L63 4M58 31L72 11M67 33L88 23M67 33L92 32M67 33L88 42"/></g>
    <path fill="url(#prism2)" d="M6 36L16 23L15 14L22 21Q46 12 66 28L76 30L76 35Q51 39 41 44Q19 50 6 36Z"/>
    <path fill="none" stroke="#ffe5bc" stroke-width="3" d="M14 27L22 45M23 21L31 45M32 19L40 43M42 19L51 40M52 22L61 38M63 27L70 35"/>
    <path fill="#af452f" d="M27 33Q52 25 67 41L60 52L40 57Z"/>
    <path stroke="#ffdec0" stroke-width="1.6" d="M28 33L67 41M28 33L64 47M28 33L60 52M28 33L50 55M28 33L40 57"/>
    <circle cx="17" cy="29" r="3.6" fill="#2b2325"/><circle cx="16.5" cy="28" r="1.2" fill="white"/>`],
  ["Мавританский идол","Zanclus cornutus",`
    <path fill="#122432" stroke="#f5eeda" d="M60 33L84 23Q78 34 84 46L60 37Z"/>
    <path fill="#fff7db" d="M12 37Q23 33 26 22Q31 13 38 11C48 6 62 3 87 3Q53 7 51 13Q65 19 70 34Q63 45 55 49Q45 53 41 59Q40 49 26 44L13 41Z"/>
    <path fill="#19202a" d="M20 33Q27 21 39 11Q30 31 47 54L41 59Q38 48 26 44Q21 42 20 33ZM51 13Q66 20 70 34Q65 45 55 49Q61 31 51 13Z"/>
    <path fill="url(#prism3)" d="M40 11Q45 9 51 13Q61 31 55 49L49 53Q34 31 40 11Z"/>
    <path fill="#ffcf34" d="M14 38L20 33L23 41Z"/>
    <circle cx="27" cy="30" r="2.8" fill="#091622" stroke="#fabc52" stroke-width="1.2"/><circle cx="26.6" cy="29.6" r=".9" fill="#fffdf1"/>`],
  ["Рифовая акула","Carcharhinus melanopterus",`
    <path fill="#97b4be" d="M31 25Q41 12 51 9Q47 16 50 24L66 28L74 23L73 29L78 29Q85 18 98 14L94 20L91 20L92 22L84 31Q89 37 91 46Q87 46 78 35L68 36L72 41L61 37L44 40L25 39L7 35Q2 35 2 32Q13 25 31 25Z"/>
    <path fill="url(#prism4)" d="M2 32Q18 19 41 22Q54 23 78 29L83 31L78 34Q55 36 30 39Q14 39 7 35Q2 35 2 32Z"/>
    <path fill="#eff5ee" d="M2 33Q17 32 37 34Q53 34 78 32Q65 34 55 37Q20 44 7 35Q2 35 2 33Z"/>
    <path fill="#d4e2df" d="M37 32Q45 37 51 47L47 47L30 35Z"/>
    <path fill="#233541" d="M41 14Q46 10 51 9L49 15Z M88 19Q92 15 98 14L94 20Z M86 41L90 41L91 46Q88 46 86 41Z M44 44L49 44L51 47L47 47Z"/>
    <path fill="none" stroke="#3c5560" stroke-width="1.2" d="M20 28Q24 32 21 35M23 27Q27 31 24 35M26 27Q30 31 27 35M29 27Q33 31 30 35M32 27Q36 31 33 35M7 34Q10 36 14 34"/>
    <circle cx="13" cy="30.5" r="1.95" fill="#132936"/><circle cx="12.7" cy="29.8" r=".67" fill="#f6ffff"/>`],
  ["Синепятнистый скат","Taeniura lymma",`
    <path fill="url(#prism5)" d="M22 28Q27 16 44 12Q61 8 70 20Q76 30 68 40Q61 48 47 46Q31 43 22 35L8 40Q2 40 4 37L20 31Z"/>
    <path fill="#61c9ff" d="M31 26a2.4 2.4 0 1 1 4.8 0 2.4 2.4 0 1 1-4.8 0M42 19a2 2 0 1 1 4 0 2 2 0 1 1-4 0M48 33a2.8 2.8 0 1 1 5.6 0 2.8 2.8 0 1 1-5.6 0M37 36a1.6 1.6 0 1 1 3.2 0 1.6 1.6 0 1 1-3.2 0M61 28a1.7 1.7 0 1 1 3.4 0 1.7 1.7 0 1 1-3.4 0"/>
    <path fill="none" stroke="#fdeda2" stroke-width="2" d="M59 18Q72 22 70 27M63 42Q72 37 72 33"/><circle cx="64.4" cy="23" r="2.1" fill="#161e23"/><circle cx="64.9" cy="23.3" r=".6" fill="#fbffe9"/>`],
  ["Рыба-попугай","Scarus quoyi",`
    <path fill="#e97563" d="M14 30L3 16Q5 30 3 44L17 35Z M29 15L45 9L63 18Z M28 42L48 51L63 40Z"/>
    <path fill="url(#prism6)" d="M12 30Q22 19 41 14Q65 9 87 24Q93 32 86 38Q68 49 45 44Q24 41 12 34Z"/>
    <path d="M35 21q-5 8-1 17M45 18q-5 10-1 22M57 17q-5 10-1 25M69 20q-6 10-2 17" fill="none" stroke="#f4b17b" stroke-width="2.2" opacity=".75"/>
    <path fill="#e5f8c9" d="M84 27Q94 29 94 34L87 38L85 34Z"/>
    <circle cx="79" cy="26" r="3.0" fill="#1b2732" stroke="#ffd989" stroke-width="1.3"/><circle cx="79.9" cy="25.2" r=".75" fill="white"/>`],
  ["Жёлтый кузовок","Ostracion cubicus",`
    <path fill="#e9b741" d="M23 27L7 23V41L24 35Z M46 16L54 9L62 20Z"/>
    <path fill="url(#prism7)" d="M22 21Q28 14 47 15L69 17Q83 20 86 33L79 44L51 48L25 42Q18 34 22 21Z"/>
    <path fill="#2a322a" d="M28 24a2.6 2.6 0 1 1 5.2 0 2.6 2.6 0 1 1-5.2 0M46 23a2.8 2.8 0 1 1 5.6 0 2.8 2.8 0 1 1-5.6 0M59 26a2.4 2.4 0 1 1 4.8 0 2.4 2.4 0 1 1-4.8 0M30 36a2.7 2.7 0 1 1 5.4 0 2.7 2.7 0 1 1-5.4 0M48 39a2.6 2.6 0 1 1 5.2 0 2.6 2.6 0 1 1-5.2 0M65 37a2.4 2.4 0 1 1 4.8 0 2.4 2.4 0 1 1-4.8 0"/>
    <path fill="#d79e2e" d="M48 30Q40 39 54 36Z"/><ellipse cx="86" cy="34" rx="5" ry="3" fill="#f4cd52"/>
    <circle cx="75" cy="26" r="3.3" fill="#202623" stroke="#fbe99b" stroke-width="1.2"/><circle cx="76.1" cy="25" r=".78" fill="white"/>`],
  ["Акула-мако","Isurus oxyrinchus",`
    <path fill="#497895" d="M23 30Q13 21 6 8Q6 21 12 30Q9 37 8 49Q15 41 24 34M46 20Q47 13 56 6L57 18M49 34Q51 37 39 52Q53 49 62 36"/>
    <path fill="url(#prism8)" stroke="#283c60" stroke-width="1.45" d="M13 29Q27 27 38 21Q50 13 64 16Q78 17 99 27L86 34Q70 43 58 40Q43 40 32 36Q23 32 13 33Z"/>
    <path fill="#e0eef0" d="M26 32Q51 31 65 31Q77 31 92 30L85 35Q68 41 58 39Q42 40 26 32Z"/>
    <path fill="none" stroke="#7294b2" stroke-width="1.2" d="M67 23q-4 5-3 10m7-11q-4 6-3 10m7-11q-4 6-3 10"/>
    <circle cx="81" cy="25" r="2.3" fill="#132033"/><circle cx="81.6" cy="24.4" r=".53" fill="white"/>`],
  ["Китовая акула","Rhincodon typus",`
    <path fill="#467082" d="M24 29Q13 23 5 8L7 23L13 31L8 43L9 53Q18 45 24 34M46 21Q49 13 57 8L60 19M47 38Q47 45 39 54Q55 52 64 38"/>
    <path fill="url(#prism9)" stroke="#274452" stroke-width="1.2" d="M14 30Q28 26 41 20Q57 13 78 15Q90 15 97 23L96 33Q84 42 65 42Q50 41 38 38L21 34L14 34Z"/>
    <path fill="#d5ece9" d="M30 32Q54 33 68 34Q80 35 96 29L96 34Q85 42 66 42Q46 41 30 32Z"/>
    <path fill="none" stroke="#c4e3df" stroke-width="2.75" stroke-linecap="round" d="M38 27h.1M44 25h.1M50 23h.1M56 22h.1M62 21h.1M68 21h.1M74 21h.1M80 22h.1M85 22h.1M45 30h.1M51 28h.1M57 28h.1M63 27h.1M69 27h.1M76 27h.1"/>
    <path d="M89 30Q95 28 98 27" stroke="#284b58" stroke-width="1.11" fill="none"/><circle cx="89" cy="24" r="1.8" fill="#172b34"/>`],
  ["Парусник","Istiophorus platypterus",`
    <path fill="#2b619b" stroke="#172d56" d="M24 34Q30 21 42 11Q53 1 68 5L70 21L74 30Z"/>
    <path fill="none" stroke="#5dd7ea" stroke-width="1.15" d="M31 30L43 12L42 26M42 25L54 7L52 25M54 23L65 5L63 25"/>
    <path fill="#255c82" d="M24 36Q14 22 7 15L12 34L6 50Q15 46 24 38M58 37L44 50L66 40Z"/>
    <path fill="url(#prism10)" stroke="#174768" stroke-width="1.3" d="M19 34Q51 22 71 25Q80 26 83 30L100 31L83 34Q54 43 19 37Z"/>
    <path fill="#e0f5eb" d="M22 35Q48 36 65 34L79 31L82 33Q49 43 23 37Z"/>
    <path fill="none" stroke="#3debfa" stroke-width="1.7" d="M41 29l-2 6m9-7l-2 7m9-8l-2 8m9-9l-2 8m9-8l-2 7"/>
    <circle cx="76" cy="29" r="1.65" fill="#172744"/>`],
  ["Электрический угорь","Electrophorus electricus",`
    <path fill="#ac714e" d="M6 18C11 37 24 48 39 44S61 35 78 36L86 29C60 28 46 39 32 38S13 32 6 18Z"/>
    <path fill="none" stroke="#e2ab73" stroke-width=".92" d="M17 34l2 4m3-2 2 5m3-3 2 5m3-5 2 6m2-7 2 6m2-7 2 6m2-7 2 6m2-8 2 6m2-8 2 6m2-7 2 6m2-7 2 6m2-7 2 6m2-7 2 6"/>
    <path fill="url(#prism11)" stroke="#b3ae94" stroke-width="1.5" d="M5 14C11 29 21 37 35 32C52 26 57 14 80 15Q97 16 97 25Q97 32 86 32C56 31 47 41 32 41Q11 42 5 14Z"/>
    <path fill="#f0af63" d="M43 36C59 29 72 24 97 25Q96 32 86 32Q63 31 43 36Z"/>
    <path fill="none" stroke="#dfa970" stroke-width="1.6" stroke-dasharray="1.4 3" stroke-linecap="round" d="M34 36Q56 28 69 23L80 21"/>
    <path fill="#b88359" stroke="#3e3330" stroke-width="1.3" d="M78 25Q69 21 66 28Q71 33 78 25Z"/>
    <path fill="none" stroke="#4d3833" stroke-width="1.2" d="M86 26Q91 28 97 25"/>
    <circle cx="88" cy="21.8" r="2.35" fill="#181718" stroke="#d1ad76" stroke-width=".95"/><circle cx="88.6" cy="21.2" r=".74" fill="white"/>`],
  ["Краснобрюхая пиранья","Pygocentrus nattereri",`
    <path fill="#5d6e6c" stroke="#283c42" stroke-width="1.35" d="M25 30L9 14 13 29 8 46 26 36M41 13L53 5 61 17M42 42L61 53 71 38"/>
    <path fill="url(#prism12)" stroke="#435d5e" stroke-width="1.8" d="M21 29Q31 13 48 13Q63 10 72 19Q78 22 82 30L78 35Q75 42 65 46Q54 49 43 45Q30 42 21 35Z"/>
    <path fill="#d65536" opacity=".94" d="M34 35Q50 43 64 37L80 34 77 40Q73 46 65 46Q47 53 34 40Z"/>
    <path stroke="#c1c7a0" stroke-width="1.6" stroke-dasharray=".9 2.3" stroke-linecap="round" fill="none" d="M31 27Q51 20 64 23M32 31Q45 26 63 28M39 36Q53 33 64 32"/>
    <path fill="#442e2c" d="M68 31Q75 30 82 30L79 37Q73 36 67 34Z"/>
    <path fill="#fff1c9" d="M71 31h2.5l-1 2.5zM75 31h2.4l-1.2 2.8zM78.6 30.5h2.2l-1.1 3z"/>
    <path d="M59 21q-5 8-.7 14" fill="none" stroke="#4b584d" stroke-width="1.5"/>
    <circle cx="70.5" cy="24.4" r="3.1" stroke="#e5ad63" stroke-width="1.2" fill="#211e21"/><circle cx="71.3" cy="23.6" r=".67" fill="#fff8dd"/>`],
  ["Рыба-ёж","Diodon holocanthus",`
    <path d="M78 30Q89 18 96 19L98 42Q90 43 78 35" fill="#aa8e67" stroke="#4a594b" stroke-width="1.5"/>
    <path d="m82 33 13-10m-12 11 13-3m-13 4 12 5M67 23q3-10 12-11l1 11M62 46q8 5 15 3l-4-10" fill="none" stroke="#c9b088" stroke-width="1.25" stroke-linecap="round"/>
    <path d="M15 26Q19 19 25 17L22 9 30 15 35 5 38 14 45 7 47 14 54 8 55 15 64 12 62 18 71 16 69 23 78 25 76 28Q84 28 87 33l-8 3q-7 11-21 15l-7 6-1-5-10 3 1-4-10 3 2-5-9 1 3-5-8 0 2-4q-7-4-8-10Z" fill="url(#prism13)" stroke="#554e44" stroke-width="1.1" stroke-linejoin="round"/>
    <path d="M20 30q3-8 11-11 6 0 17-4l7 2-4 5-8 0-4 3-8-1-6 7zm35-10 10 0 6 4-4 5-8-2-5-4zm13 11 10-3 6 5-6 4-4 2z" fill="#5e5140" opacity=".8"/>
    <path d="M19 37Q35 40 50 34q11-4 19-1l9 4Q63 49 46 49 29 49 19 39Z" fill="#eed9ad" opacity=".91"/>
    <path d="M47 33q3-6 8-3Q62 31 62 38L56 42 50 38Z" fill="#b3976c" stroke="#70664c" stroke-width="1"/>
    <path d="m50 34 9 1m-9 0 8 3m-8-1 6 3" fill="none" stroke="#dac29a" stroke-width=".8" stroke-linecap="round"/>
    <path d="M30 35h.1m5 1h.1m4-7h.1m4 2h.1m6-5h.1m4 2h.1m5-6h.1m5 5h.1m4 4h.1m3 6h.1m-5 4h.1m-8 4h.1m-8 2h.1m-7-5h.1m-5 2h.1m-6-3h.1m-5 0h.1m27-23h.1m-10 7h.1" fill="none" stroke="#514c40" stroke-width="1.55" stroke-linecap="round"/>
    <path d="M25 22q4-7 13-3" fill="none" stroke="#f5dcaa" stroke-width="1.4" opacity=".65"/>
    <circle cx="29.5" cy="26.5" r="6.05" fill="#37383d" stroke="#a17d4c" stroke-width="2"/>
    <circle cx="28.8" cy="26.4" r="3.7" fill="#151e26"/><circle cx="27.35" cy="24.6" r="1.36" fill="#f4f5e8"/><circle cx="31.1" cy="28.2" r=".55" fill="#dae9ea"/>
    <path d="M17 33q-5-2-6 1l.5 2.5q4 4 9-.8l-5-.3" stroke="#624d45" stroke-width="1.4" fill="#c9ab89" stroke-linecap="round" stroke-linejoin="round"/>`]
];
const colors=[["#ffad47","#fa611b"],["#54c9ff","#304ad2"],["#ef7844","#8f2d24"],["#fff76c","#f9b133"],["#638795","#c8dadc"],["#c6a778","#6e776a"],["#52d49f","#2380ad"],["#fff173","#eab535"],["#27395d","#759fba"],["#3c6574","#789e9f"],["#174578","#449ac4"],["#363230","#9f7e57"],["#98bbb9","#ce5237"],["#a8a080","#e6c696"]];
const traits=["Манёвренный пловец","Быстрый рывок","Плавно парит на месте","Лёгкий разворот","Сильный укус","Плывёт взмахами крыльев","Обгрызает каменистый риф","Обгрызает риф","Быстрая охотница","Питается планктоном","Самый быстрый · складывает парус","Разряд до 3 м · перезарядка 2,8 с","Острые зубы · короткий быстрый укус","Раздувается для защиты · G"];
const $=id=>document.getElementById(id);
const setText=(id,value)=>{
  if(value===undefined || value===null) return;
  const el=$(id), next=String(value);
  if(el.textContent!==next) el.textContent=next;
};
const metric=n=>(Number.isFinite(n)?Math.abs(n):0).toFixed(1).replace(".",",");


export function createUI(callbacks={}) {
  let fishStats=[];
  let view="loading", active=-1, phase="idle", toastTimer, sound, grade, mobilePointer=null;
  const pressed=new Set();
  const help=$("help"), input=$("roomInput"), output=$("roomCode");
  const profileDialog=$("profileDialog"), weatherDialog=$("weatherDialog"), nickInput=$("nickInput");
  let savedNick="",actionTimer,rewardTimer=0,rewardMotion=null;
  function clearXpReward(){
    clearTimeout(rewardTimer);
    rewardMotion?.cancel();rewardMotion=null;
    const reward=$("evoReward");if(reward)reward.hidden=true;
  }
  function xpReward(gain){
    if(view!=="play"||!Number.isSafeInteger(gain)||gain<=0||!document.body.hasAttribute("data-evolution"))return;
    const reward=$("evoReward");if(!reward)return;
    clearXpReward();
    $("evoRewardAmount").textContent="+"+gain;
    $("evoRewardAnnounce").textContent="Добыча съедена. Получено опыта: "+gain;
    reward.hidden=false;
    const card=reward.firstElementChild;
    if(card.animate&&!matchMedia("(prefers-reduced-motion: reduce)").matches){
      rewardMotion=card.animate([
        {opacity:0,transform:"translateY(5px) scale(.94)",offset:0},
        {opacity:1,transform:"translateY(0) scale(1)",offset:.14},
        {opacity:1,transform:"translateY(0) scale(1)",offset:.83},
        {opacity:0,transform:"translateY(-3px) scale(.99)",offset:1}
      ],{duration:1560,easing:"cubic-bezier(.19,.69,.43,1)",fill:"forwards"});
    }
    rewardTimer=setTimeout(clearXpReward,1560);
  }
  function actionFeedback(text,duration=450,hurt=false){
    const card=$("actionFeed"),marker=$("reefReticle"),hint=$("actionFeedHint");
    clearTimeout(actionTimer);
    const dismiss=()=>{card.hidden=true;delete marker.dataset.flash;setText("actionFeedText","");hint.hidden=true;setText("actionFeedHint","");};
    if(!text){dismiss();return;}
    const miss=/Подплыви ближе|не достал|Добыча (увернулась|ускользнула)|Игрок уш[ёе]л/i.test(text);
    const guidance=miss&&/^Добыча (увернулась|ускользнула)/i.test(text);
    setText("actionFeedText",guidance?"Добыча ускользнула":text);
    hint.hidden=!guidance;
    if(guidance)setText("actionFeedHint","Подплыви ближе");
    card.dataset.kind=hurt?"hurt":miss?"miss":"hit";card.hidden=false;
    if(miss)delete marker.dataset.flash;else marker.dataset.flash=hurt?"hurt":"hit";
    actionTimer=setTimeout(dismiss,duration);
  }
  $("stirBtn").onclick=()=>callbacks.onStir?.();
  $("biteBtn").onclick=()=>callbacks.onBite?.();
  function setNickname(n){
    savedNick=n||"";
    setText("menuNick",savedNick||"Ник");
    $("profileBtn").title=savedNick?`Изменить ник: ${savedNick}`:"Изменить ник";
  }
  function setWeather(value){
    for(const opt of weatherDialog.querySelectorAll("[data-weather]"))opt.setAttribute("aria-pressed",String(+opt.dataset.weather===value));
  }
  // Weather is shared; the personal settings must stay usable even without admin rights.
  const weatherCards=weatherDialog.querySelectorAll("[data-weather]");
  function setWeatherAccess(allow,shared=false,role=""){
    const label=role==="host"?"ХОЗЯИН ЛОББИ":allow?"АДМИН ЛОББИ":"ИГРА ВДВОЁМ";
    setText("weatherKicker",(shared?label:"ОДИНОЧНАЯ ИГРА")+" · Y");
    setText("weatherHint",shared?(allow?"Погода меняется у обоих игроков.":"Погоду меняет хозяин или админ лобби."):"");
    const disabled=!allow;
    for(const card of weatherCards)if(card.disabled!==disabled)card.disabled=disabled;
  }
  const islandBtn=$("islandBtn");
  function setIslandAccess(allowed,hasIslets){
    if(islandBtn.hidden===allowed)islandBtn.hidden=!allowed;
    setText("islandTitle",hasIslets?"Переставить островки":"Создать островки");
    setText("islandHint","Островки появятся в 10 м перед тобой");
  }
  islandBtn.onclick=()=>{
    if(!islandBtn.hidden&&callbacks.onIsland?.()&&weatherDialog.open)weatherDialog.close();
  };
  const quakeBtn=$("quakeBtn"),quakeControls=$("quakeControls"),quakeLevel=$("quakeLevel");
  let quakeRetryUntil=0;
  function setQuakeAccess(allowed,busy=false){
    const hide=!allowed,disabled=hide||Boolean(busy);
    if(quakeBtn.hidden!==hide)quakeBtn.hidden=hide;
    if(quakeControls.hidden!==hide)quakeControls.hidden=hide;
    if(quakeLevel.disabled!==disabled)quakeLevel.disabled=disabled;
    if(quakeBtn.disabled!==disabled)quakeBtn.disabled=disabled;
    if(disabled)quakeRetryUntil=0;
    setText("quakeLabel",busy?"Толчки уже идут":performance.now()<quakeRetryUntil?"Попробуй через несколько секунд":"Вызвать толчки на дне");
  }
  quakeBtn.onclick=()=>{
    if(quakeBtn.hidden||quakeBtn.disabled||!callbacks.onQuake)return;
    if(callbacks.onQuake(Number(quakeLevel.value))===false){
      quakeRetryUntil=performance.now()+2500;
      setText("quakeLabel","Попробуй через несколько секунд");
    }else if(weatherDialog.open)weatherDialog.close();
  };
  const powerTarget=$("powerTarget"),sizeInput=$("powerSize"),speedInput=$("powerSpeed"),visionInput=$("powerVision");
  const defaults={size:1,speed:1,vision:false};
  const applied={self:{...defaults},peer:{...defaults}};
  // Store only fields actually edited, separately for each player. Network snapshots
  // can refresh the other values without fighting the sliders or changing the target.
  const drafts={self:{},peer:{}};
  let awaitingPeerUntil=0,canChangeSize=true;
  const factor=(value,max)=>Math.min(max,Math.max(1,Math.round((Number(value)||1)*10)/10));
  function writePowerRange(el,value){
    if(el.valueAsNumber!==value)el.value=String(value);
    const text="×"+metric(value);
    setText(el.id+"Value",text);
    el.setAttribute("aria-valuetext",text);
    el.style.setProperty("--power-fill",100*(value-1)/(Number(el.max)-1)+"%");
  }
  function paintPowers(message=""){
    const target=powerTarget.value;
    const values={...applied[target],...drafts[target]};
    sizeInput.disabled=!canChangeSize;
    writePowerRange(sizeInput,values.size);
    writePowerRange(speedInput,values.speed);
    visionInput.checked=values.vision;
    setText("powerApply",target==="peer"?"Выдать":"Применить");
    setText("powerStatus",message||(!canChangeSize?"Размер меняет хозяин лобби или назначенный им админ.":values.barrel?"Эффект бочки действует отдельно.":""));
  }
  function setPowers({self,peer,canGive=false,canSize=true,peerName=""}={}){
    const choosePeer=Boolean(canGive&&peer),hideTarget=!choosePeer;
    let changed=powerTarget.hidden!==hideTarget||canChangeSize!==canSize;
    if(!canSize){delete drafts.self.size;delete drafts.peer.size;}
    canChangeSize=canSize;
    if(changed){
      powerTarget.disabled=powerTarget.hidden=hideTarget;
      if(!choosePeer){powerTarget.value="self";drafts.peer={};awaitingPeerUntil=0;}
    }
    setText("powerPeer",choosePeer&&peerName?peerName:"Друг");
    for(const target of ["self","peer"]){
      const data=target==="self"?self:peer,prev=applied[target];
      const size=factor(data?.size,3),speed=factor(data?.speed,2);
      const vision=!!data?.vision,barrel=!!data?.barrel;
      const same=prev.size===size&&prev.speed===speed&&prev.vision===vision;
      // Do not immediately undo a sent grant with the previous in-flight pose.
      if(target==="peer"&&awaitingPeerUntil){
        if(!same&&performance.now()<awaitingPeerUntil)continue;
        awaitingPeerUntil=0;
      }
      if(same&&prev.barrel===barrel)continue;
      applied[target]={size,speed,vision,barrel};
      if(powerTarget.value===target)changed=true;
    }
    if(changed)paintPowers();
  }
  function editPower(key,value){
    const target=powerTarget.value;
    if(applied[target][key]===value)delete drafts[target][key];
    else drafts[target][key]=value;
    paintPowers();
  }
  sizeInput.oninput=()=>editPower("size",sizeInput.valueAsNumber);
  speedInput.oninput=()=>editPower("speed",speedInput.valueAsNumber);
  visionInput.onchange=()=>editPower("vision",visionInput.checked);
  powerTarget.onchange=()=>paintPowers();
  function applyPowers(reset){
    const target=powerTarget.value;
    if(target!=="self"&&(target!=="peer"||powerTarget.disabled))return;
    const chosen=reset?{...defaults}:{size:sizeInput.valueAsNumber,speed:speedInput.valueAsNumber,vision:visionInput.checked};
    if(!canChangeSize)chosen.size=applied[target].size;
    if(!callbacks.onPowersApply||callbacks.onPowersApply(target,chosen)===false){
      paintPowers("Не удалось применить. Попробуй ещё раз.");
      return;
    }
    drafts[target]={};
    Object.assign(applied[target],chosen);
    if(target==="peer")awaitingPeerUntil=performance.now()+3800;
    paintPowers(reset?(applied[target].barrel?"Сброшено. Эффект бочки остался.":"Способности сброшены.")
      :target==="peer"?"Отправлено игроку.":"Способности применены.");
  }
  $("powerApply").onclick=()=>applyPowers(false);
  $("powerReset").onclick=()=>applyPowers(true);
  paintPowers();
  function setAdminEvents(allow,friend=false,name="",busy=false,role="host",canGrant=false,granted=false){
    const section=$("adminEvents"),target=$("adminTarget");
    const own=role==="guest"?"guest":"host",peer=own==="host"?"guest":"host";
    if(allow&&section.hidden&&friend)target.value=peer;
    section.hidden=!allow;
    $("adminFriend").disabled=!friend&&own==="host";
    $("adminHost").disabled=!friend&&own==="guest";
    setText("adminHost",own==="host"?"Себя":name||"Хозяина");
    setText("adminFriend",own==="guest"?"Себя":name||"Друга");
    if(!friend&&target.value===peer)target.value=own;
    for(const button of section.querySelectorAll("[data-admin-event]"))button.disabled=busy||!allow;
    setText("adminEventStatus",busy?"Событие уже идёт.":"");
    const grant=$("adminGrant");grant.hidden=!canGrant;
    grant.setAttribute("aria-pressed",String(granted));
    setText("adminGrant",granted?"Забрать админку у друга":"Выдать админку другу");
  }
  $("adminGrant").onclick=()=>callbacks.onAdminGrant?.();
  for(const button of $("adminEvents").querySelectorAll("[data-admin-event]")){
    button.onclick=()=>callbacks.onAdminEvent?.(+button.dataset.adminEvent,$("adminTarget").value);
  }
  // The host decides whether a round can begin. The HUD renders the room
  // snapshot directly, so background tabs cannot accumulate local timer drift.
  const hidePanel=$("hidePanel"), hideHider=$("hideHider"), hideStart=$("hideStart"), hideStop=$("hideStop");
  const hideHud=$("hideHud"), hideBlind=$("hideBlind"), hideRule=$("hideRule").textContent;
  const result=$("hideResult"), resultSlot=$("hideResultSlot");
  const hideLocks=weatherDialog.querySelectorAll("#powers,.weather-grid,.reef-settings-actions,#adminEvents");
  const touchQuery=matchMedia("(pointer:coarse)");
  let hideState={}, hideStamp="", blindTotal=18, hideError="";
  const seconds=value=>Math.max(0,Math.ceil(Number(value)||0));
  const clock=value=>Math.floor(seconds(value)/60)+":"+String(seconds(value)%60).padStart(2,"0");
  const diameter=value=>"Ø "+Math.round(value)+" м";
  function hidePreview(){
    const s=hideState;
    if(!s.connected)return;
    const selectable=s.host&&!s.active, playable=selectable&&view==="play"&&s.eligible&&s.supported!==false;
    $("hideLaunch").hidden=!selectable;
    hideHider.disabled=!selectable;
    hideStart.disabled=!playable;
    hideStop.hidden=hideStop.disabled=!(s.active&&s.host);
    setText("hideFriend",s.peerName||"Друг");
    if(s.active){
      setText("hideRule","Оставайся в круге, за его границей буря отнимает здоровье. До конца раунда способности и события отключены.");
      setText("hideStatus",$("hideTask").textContent+" · "+clock(s.remaining));
      return;
    }
    setText("hideRule",hideRule);
    let status=hideError;
    if(!status&&s.phase==="end"&&!s.active&&weatherDialog.open)
      status=$("hideResultTitle").textContent+" · "+$("hideResultDetail").textContent;
    if(!status){
      if(view==="lobby")status="Сначала оба нажмите «Плыть вместе».";
      else if(s.supported===false)status="Проверьте, что у обоих открыта новая версия игры.";
      else if(!s.host)status="Раунд запускает хозяин лобби.";
      else if(!s.eligible)status="Оба игрока должны быть в воде.";
      else{
        const length=hideHider.value==="host"?s.selfLength:s.peerLength;
        if(Number.isFinite(length)){
          const rules=hideRules(length);
          status="Поиск "+clock(rules.seekSeconds)+" · Первое сужение до "+diameter(rules.sizes[1]);
        }
      }
    }
    setText("hideStatus",status);
  }
  hideHider.onchange=()=>{hideError="";hidePreview();};
  hideStart.onclick=()=>{
    const s=hideState;
    if(!weatherDialog.open||view!=="play"||hideStart.disabled||!s.host||!s.connected||
       s.active||!s.eligible||s.supported===false||!callbacks.onHideStart)return;
    hideError="";
    const result=callbacks.onHideStart(hideHider.value);
    if(result===false){
      hideError=$("toast").classList.contains("show")?$("toast").textContent:"Не удалось начать раунд. Попробуй ещё раз.";
      hidePreview();
    }else if(weatherDialog.open)weatherDialog.close();
  };
  hideStop.onclick=()=>{
    if(!weatherDialog.open||hideStop.disabled||!hideState.active||!hideState.host||!callbacks.onHideStop)return;
    if(callbacks.onHideStop()!==false&&weatherDialog.open)weatherDialog.close();
  };
  function setHideAndSeek(s={}){
    const prev=hideState;
    hideState=s;
    if(!s.connected&&!s.active&&s.phase!=="end"&&!prev.connected&&!prev.active&&prev.phase!=="end")return;
    const stamp=[view,s.connected,s.supported,s.host,s.eligible,s.active,s.phase,s.role,s.remaining,
      Math.round(s.side),s.nextShrink,s.outside,s.damageRate,s.winner,s.reason,s.blind,s.hiderRole,
      s.selfLength,s.peerLength,touchQuery.matches,s.peerName].join("|");
    if(hideStamp===stamp)return;
    hideStamp=stamp;
    const running=!!s.active, done=!running&&s.phase==="end", seeker=s.role==="seeker";
    const ready=s.phase==="ready", hiding=s.phase==="hide", blind=running&&(s.blind||seeker&&(ready||hiding));
    const side=diameter(Number.isFinite(s.side)?s.side:HIDE_DIAMETER), time=clock(s.remaining);
    const bite=$("biteBtn"), tag=running&&seeker;
    if(running&&!prev.active){
      if(weatherDialog.open)weatherDialog.close();
      stopTouch(); hideError="";
      if(s.hiderRole==="host"||s.hiderRole==="guest")hideHider.value=s.hiderRole;
    }
    if(!s.connected||s.eligible!==prev.eligible)hideError="";
    if(!s.connected)hideHider.value="guest";
    if(!hideBlind.hidden&&!blind)stopTouch();
    document.body.toggleAttribute("data-hide-active",running);
    document.body.toggleAttribute("data-hide-blind",!!blind);
    document.body.toggleAttribute("data-hide-hud",running||done);
    for(const el of hideLocks)el.inert=running;
    bite.classList.toggle("seek-mode",tag);
    bite.disabled=running&&(!seeker||s.phase!=="seek");
    bite.title=tag?"Поймать рыбу":active===11&&!running?"Дать разряд":"Укусить";
    bite.setAttribute("aria-label",bite.title);
    $("stirBtn").disabled=running&&(ready||!!blind||s.phase==="end");
    hidePanel.hidden=!s.connected;
    hideHud.hidden=!!blind||!running;
    result.hidden=!done;
    document.body.toggleAttribute("data-hide-result",done);
    hideBlind.hidden=!blind;

    setText("hideArea",side);
    setText("hideSize",side);
    setText("hideTime",done?"":time);
    if(running){
      const instruction=ready?(seeker?"Ты ищешь":"Ты прячешься"):
        hiding?(seeker?"Друг прячется":"Прячься"):s.phase==="end"?"Подводим итоги":seeker?"Ищи друга":"Тебя ищут";
      setText("hideTask",instruction);
      const shrink=s.nextShrink!=null?"Сужение через "+seconds(s.nextShrink)+" с":ready?"До старта":"Последняя зона";
      setText("hideShrink",shrink);
      const tagHint=touchQuery.matches?"Подплыви и нажми на прицел":"Подплыви и нажми ЛКМ или X";
      setText("hideHint",ready?"У тебя будет 18 с на укрытие":hiding?"Искатель пока не видит риф":
        s.phase==="end"?"Ждём итог раунда":seeker?tagHint:"Не попадись до конца раунда");
      if(blind){
        // Include the network preparation delay in one continuous countdown.
        const left=seconds(s.remaining)+(ready?18:0);
        if(!prev.active||!prev.blind)blindTotal=Math.max(18,left);
        setText("blindTime",String(left));
        $("blindArc").style.strokeDashoffset=String(100*(1-Math.min(1,left/blindTotal)));
        setText("blindTitle",ready?"Скоро начнём":"Друг прячется");
        setText("blindGuide",touchQuery.matches?
          "Когда откроется риф, подплыви к рыбе друга, наведи на неё прицел и нажми кнопку с прицелом.":
          "Когда откроется риф, подплыви к рыбе друга, наведи на неё прицел и нажми ЛКМ или X.");
      }
    }else if(done){
      // Only an authoritative result decides the outcome. The guest may
      // already have run out of local time while a last-second tag arrives.
      const draw=s.reason==="cancel"||s.reason==="left"||!s.winner||s.winner==="none";
      const won=!draw&&s.role===s.winner;
      const title=draw?"Раунд прерван":won?"Ты выиграл!":"Ты проиграл";
      const detail=s.reason==="tag"?(seeker?"Ты поймал рыбу друга.":"Друг поймал твою рыбу."):
        s.reason==="timeout"||s.reason==="time"?(seeker?"Время на поиск вышло.":"Тебя не нашли до конца раунда."):
        s.reason==="zone"?(won?"Друг не успел уйти из бури.":"Ты не успел уйти из бури."):
        s.reason==="left"?"Связь с другом прервалась.":"Хозяин остановил раунд.";
      result.dataset.outcome=draw?"neutral":won?"win":"loss";
      setText("hideResultTitle",title);
      setText("hideResultDetail",detail);
      setText("hideTask",title);
      setText("hideHint",detail);
    }
    const warning=running&&!!s.outside;
    $("hideWarning").hidden=!warning;
    hideHud.toggleAttribute("data-outside",warning);
    document.body.toggleAttribute("data-in-storm",warning&&!blind);
    if(warning)setText("hideWarning","Вернись в зону · −"+(s.damageRate===25?25:10)+" HP/с");
    hidePreview();
  }
  function toggleWeather(value){
    if(weatherDialog.open){weatherDialog.close();return false;}
    drafts.self={};drafts.peer={};powerTarget.value="self";
    paintPowers();setWeather(value);hideError="";hidePreview();
    weatherDialog.showModal();weatherDialog.scrollTop=0;return true;
  }
  $("profileBtn").onclick=()=>{nickInput.value=savedNick;profileDialog.showModal();nickInput.select();};
  $("closeProfile").onclick=()=>profileDialog.close();
  $("profileForm").addEventListener("submit",event=>{
    event.preventDefault();callbacks.onNickname?.(nickInput.value);profileDialog.close();
  });
  $("closeWeather").onclick=()=>weatherDialog.close();
  weatherDialog.addEventListener("close",()=>callbacks.onWeatherClosed?.());
  $("lobbySettings").onclick=$("weatherBtn").onclick=()=>callbacks.onWeatherMenu?.();
  for(const opt of weatherCards)opt.onclick=()=>callbacks.onWeather?.(+opt.dataset.weather);
  for(const d of [profileDialog,weatherDialog])d.addEventListener("click",e=>{
    if(e.target!==d)return;
    const r=d.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)d.close();
  });
  function notify(text, duration=3300){
    const toast=$("toast");
    clearTimeout(toastTimer);
    setText("toast",text || "");
    toast.classList.toggle("show", Boolean(text));
    if(text) toastTimer=setTimeout(()=>toast.classList.remove("show"),duration);
  }
  function writeFishStats(i){
    const stats=fishStats[i];if(!stats)return;
    const [length,cruise,burst]=formatFishStats(stats);
    setText("fishLength",length);
    setText("fishCruise",cruise);
    setText("fishBurst",burst);
    setText("fishMaxHealth",stats[3]??"");
  }
  function setFishStats(values){fishStats=values;writeFishStats(active);fishCatalog.setStats(values);}
  function setSpecies(index){
    const i=Number(index);
    if(!species[i] || i===active) return;
    active=i;
    const bite=$("biteBtn");
    bite.classList.toggle("electric",i===11);
    bite.removeAttribute("data-charging");
    bite.title=i===11?"Дать разряд":"Укусить";
    bite.setAttribute("aria-label",bite.title);
    setText("species",species[i][0]);
    setText("latin",species[i][1]);setText("fishTrait",traits[i]);writeFishStats(i);
    Array.from($("fishTabs").children).forEach((button,n)=>button.setAttribute("aria-pressed",String(n===i)));
  }
  function choose(index){
    if((view!=="title" && view!=="lobby") || index===active) return;
    setSpecies(index);
    callbacks.onSpecies?.(index);
  }
  function nextFish(direction){ choose((active+direction+species.length)%species.length); }
  for(const [i,[label,,drawing]] of species.entries()){
    const el=document.createElement("button");
    el.type="button";
    el.className="specimen";
    el.setAttribute("aria-label",label);
    el.title=label;
    const [top,bottom]=colors[i];
    el.innerHTML='<svg viewBox="0 0 100 60" aria-hidden="true"><defs><linearGradient id="prism'+i+'" x1="0" y1="0" x2="0" y2="1"><stop stop-color="'+top+'"/><stop offset="1" stop-color="'+bottom+'"/></linearGradient></defs>'+drawing+'</svg>';
    $("fishTabs").append(el);
  }
  const fishCatalog=createFishCatalog({
    trigger:$("chooseFish"),plates:$("fishTabs"),species,traits,
    canOpen:()=>view==="title"||view==="lobby",selected:()=>active,onChoose:choose
  });
  function setLobby({state="idle",code="",text="",role=""}={}){
    phase=state;
    const idle=state==="idle" || state==="error";
    const connected=state==="connected";
    $("lobby").dataset.state=state;
    $("roomActions").hidden=!idle;
    $("roomActive").hidden=idle;
    $("shareCode").hidden=!code;
    $("waiting").hidden=connected;
    $("enter").hidden=!connected;
    if(state==="idle") input.value="";
    output.value=code;
    const readyHint=touchQuery.matches?"Друг в лобби. Прятки появятся в настройках после погружения.":"Друг в лобби. Для пряток нажми Y после погружения.";
    setText("lobbyText",state==="idle"?"Создайте лобби или введите код друга.":connected?readyHint:text);
    const settingsLabel=connected?"Прятки, способности и погода":"Способности и погода";
    $("weatherBtn").setAttribute("aria-label",settingsLabel);
    $("weatherBtn").title=$("lobbySettings").title=settingsLabel+" (Y)";
    setText("waitLabel",state==="connecting"?"Подключение…":role==="guest"?"Ждём ведущего":"Ждём друга");
    if(state==="error" && (view==="play" || view==="pause")) notify(text);
  }
  function setStatus({depth,speed,habitat,score,total,peer,goal,quality,sound:audio,health=null,maxHealth=100,energy=100,boosting=false,recharging=false,filter=false,canStir=false,canChew=false,sparkWait=null}={}){
    $("combatHud").hidden=health==null;
    if(health!=null){
      const bar=$("healthFill");
      if(bar.max!==maxHealth)bar.max=maxHealth;
      bar.value=health;
      bar.setAttribute("aria-valuetext",health+" из "+maxHealth+" HP");
      setText("healthNumber",health+" / "+maxHealth);
      $("hud").dataset.life=health===0?"lost":health<=.28*maxHealth?"low":"steady";
      $("energyFill").value=energy;setText("energyNumber",energy+"%");
      $("energyHud").dataset.mode=energy===0?"empty":boosting?"boost":recharging?"charge":"ready";
    }
    else delete $("hud").dataset.life;
    $("stirBtn").classList.toggle("ready",!!canStir);
    $("reefActionHint").toggleAttribute("data-spark",sparkWait!=null);
    $("biteBtn").toggleAttribute("data-charging",sparkWait>0);
    if(sparkWait>0)$("biteBtn").style.setProperty("--charge-rim",Math.round((1-sparkWait/2.8)*360)+"deg");
    const spark=sparkWait>0?"Разряд через "+metric(sparkWait)+" с":"ЛКМ / X · Разряд";
    setText("reefActionHint",sparkWait!=null?spark:canStir?"F · Взворошить песок":filter?"ЛКМ · Фильтровать воду":canChew?"ЛКМ · Укусить / обгрызть риф":"ЛКМ · Укусить");
    if(depth!=null){
      setText("depth",metric(depth));
      $("hud").dataset.depth=depth>=55?"deep":depth>=23?"slope":"shelf";
    }
    if(speed!=null) setText("speed",metric(speed));
    setText("waterHabitat",habitat);
    setText("score",score);setText("total",total); 
    if(goal!==undefined){
      const direction="→↘↓↙←↖↑↗".indexOf(goal?.[0]);
      const bearing=$("bearing");
      bearing.toggleAttribute("hidden",direction<0);
      if(direction>=0){
        bearing.style.transform="rotate("+(direction*45)+"deg)";
        bearing.setAttribute("aria-label",["Справа","Справа сзади","Сзади","Слева сзади","Слева","Слева впереди","Впереди","Справа впереди"][direction]);
      }
      setText("clue",direction<0?goal:goal.slice(1).trim());
    }
    setText("peer",peer);setText("pausedState",peer);
    if(quality!==undefined && grade!==quality){
      grade=quality;
      const label=quality==="Высокое"?"Высокое качество":quality==="Плавнее"?"Плавная игра":"Качество: "+quality;
      setText("qualityLabel",label);
      $("qualityBtn").title=label+" (F1)";
      $("qualityBtn").setAttribute("aria-label",label+". Сменить качество графики");
    }
    if(audio!==undefined && sound!==audio){
      sound=audio;
      $("soundBtn").setAttribute("aria-pressed",String(audio));
      $("soundBtn").title=audio?"Выключить звук":"Включить звук";
      $("soundGlyph").setAttribute("href",audio?"#sound-on":"#sound-off");
      $("weatherSound").setAttribute("aria-pressed",String(audio));
      $("weatherSoundGlyph").setAttribute("href",audio?"#sound-on":"#sound-off");
      setText("weatherSoundLabel",audio?"Звук включён":"Звук выключен");
    }
  }
  function setView(mode){
    if(mode===view) return;
    fishCatalog.close(false);
    if(mode!=="play"){clearXpReward();actionFeedback("");}
    if(help.open) help.close();
    if(profileDialog.open)profileDialog.close();
    if(weatherDialog.open)weatherDialog.close();
    document.activeElement?.blur?.();
    stopTouch(); notify("");
    // Move the same non-interactive status into the pause panel, rather
    // than covering its resume/menu buttons on a narrow screen.
    if(mode==="pause")$("pausedState").after(resultSlot);
    else if(view==="pause")$("hud").before(resultSlot);
    view=mode;
    $("fatal").hidden=mode!=="fatal";
    document.body.dataset.view=mode;
  }
  function fatal(text){
    setText("fatalText",text);setView("fatal");
  }
  const handlers={
    solo:"onStart",multi:"onOpenLobby",leave:"onLeave",create:"onCreate",enter:"onEnter",
    pauseBtn:"onPause",resume:"onResume",menu:"onMenu",qualityBtn:"onQuality",soundBtn:"onSound",weatherSound:"onSound"
  };
  for(const [id,key] of Object.entries(handlers)){
    $(id).addEventListener("click",()=>{
      if(callbacks[key]) callbacks[key]();
      else if(id==="multi") setView("lobby");
      else if(id==="leave") setView("title");
    });
  }
  if(!callbacks.onSound) $("soundBtn").hidden=true;
  if(!callbacks.onQuality) $("qualityBtn").hidden=true;
  $("retry").onclick=()=>location.reload();
  $("prevFish").onclick=()=>nextFish(-1);
  $("nextFish").onclick=()=>nextFish(1);
  $("joinForm").addEventListener("submit",event=>{
    event.preventDefault();
    if(view!=="lobby" || !["idle","error"].includes(phase)) return;
    const invite=readInvite(input.value);
    if(invite.error){
      setLobby({state:"error",text:invite.error==="version"?versionMessage:"Введи код лобби целиком, например "+formatInvite("ABCD2345")+"."});
      input.focus();input.select();
      return;
    }
    input.value=formatInvite(invite.code);
    input.blur();
    callbacks.onJoin?.(input.value);
  });
  function selectCode(){ output.select();output.setSelectionRange(0,output.value.length); }
  output.addEventListener("click",selectCode);
  $("copyCode").onclick=async()=>{
    if(!output.value) return;
    let copied=false;
    try { await navigator.clipboard.writeText(output.value);copied=true; }
    catch {
      output.focus();selectCode();
      try { copied=document.execCommand("copy"); } catch {}
    }
    notify(copied?"Код скопирован":"Код выделен. Скопируй его и отправь другу.");
  };
  $("helpBtn").onclick=()=>help.showModal();
  $("closeHelp").onclick=()=>help.close();
  help.addEventListener("click",e=>{
    if(e.target!==help) return;
    const box=help.getBoundingClientRect();
    if(e.clientX<box.left || e.clientX>box.right || e.clientY<box.top || e.clientY>box.bottom) help.close();
  });
  window.addEventListener("keydown",event=>{
    if(fishCatalog.open){
      if(event.key==="Escape"||event.code==="F1"){
        event.preventDefault();event.stopImmediatePropagation();
        if(event.key==="Escape"&&!event.repeat)fishCatalog.close();
      }
      return;
    }
    if(profileDialog.open){
      event.stopImmediatePropagation();
      if(event.key==="Escape"){event.preventDefault();profileDialog.close();}
      return;
    }
    if(weatherDialog.open){
      event.stopImmediatePropagation();
      if(event.key==="Escape"||event.code==="KeyY"){event.preventDefault();if(!event.repeat)weatherDialog.close();}
      return;
    }
    if(help.open) {
      event.stopImmediatePropagation();
      if(event.key==="Escape"){event.preventDefault(); help.close();}
      return;
    }
    if(event.target?.matches?.("input,textarea,select")) {
      if(event.key==="Escape" && view==="lobby"){
        event.preventDefault();event.stopImmediatePropagation();
        event.target.blur();
        callbacks.onLeave?.();
      }
      return;
    }
    if(view!=="title" && view!=="lobby") return;
    if(event.altKey||event.ctrlKey||event.metaKey) return;
    if(event.code==="ArrowLeft" || event.code==="ArrowRight"){
      event.preventDefault();
      if(!event.repeat) nextFish(event.code==="ArrowLeft"?-1:1);
    }
  },true);
  if(!document.fullscreenEnabled) $("screenBtn").hidden=true;
  $("screenBtn").onclick=async()=>{
    try {
      if(document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch { notify("Браузер не разрешил полноэкранный режим."); }
  };
  document.addEventListener("fullscreenchange",()=>{
    const full=Boolean(document.fullscreenElement), label=full?"Выйти из полноэкранного режима":"На весь экран";
    $("screenGlyph").setAttribute("href",full?"#collapse":"#expand");
    $("screenBtn").title=label;
    $("screenBtn").setAttribute("aria-label",label);
  });

  // The stick owns only its pointer. A second thumb can still orbit the camera or dive.
  const stick=$("stick"), thumb=stick.firstElementChild;
  function press(key,on){
    on=!!on;
    if(pressed.has(key)===on) return;
    if(on) pressed.add(key);else pressed.delete(key);
    callbacks.onTouch?.(key,on);
  }
  function moveStick(e){
    if(e.pointerId!==mobilePointer) return;
    const b=stick.getBoundingClientRect(), size=b.width*.38;
    const dx=e.clientX-b.x-b.width/2, dy=e.clientY-b.y-b.height/2;
    const scale=Math.max(size,Math.hypot(dx,dy));
    const x=dx/scale, y=dy/scale;
    thumb.style.transform="translate("+x*size+"px,"+y*size+"px)";
    press("KeyW",y<-.31);press("KeyS",y>.31);
    press("KeyA",x<-.31);press("KeyD",x>.31);
  }
  function releaseStick(e){
    if(e && e.pointerId!==mobilePointer) return;
    mobilePointer=null;thumb.style.transform="";
    for(const k of ["KeyW","KeyA","KeyS","KeyD"]) press(k,false);
  }
  stick.addEventListener("pointerdown",e=>{
    if(mobilePointer!==null) return;
    e.preventDefault();stick.setPointerCapture(e.pointerId);mobilePointer=e.pointerId;moveStick(e);
  });
  stick.addEventListener("pointermove",moveStick);
  const end_events=["pointerup","pointercancel","lostpointercapture"];
  for(const type of end_events) stick.addEventListener(type,releaseStick);
  const heldButtons=new Map();
  for(const button of document.querySelectorAll("[data-key]")){
    button.addEventListener("pointerdown",e=>{
      e.preventDefault();
      if(heldButtons.has(button)) return;
      heldButtons.set(button,e.pointerId);button.setPointerCapture(e.pointerId);
      button.classList.add("held");press(button.dataset.key,true);
    });
    for(const type of end_events) button.addEventListener(type,e=>{
      if(heldButtons.get(button)!==e.pointerId) return;
      button.classList.remove("held");heldButtons.delete(button);press(button.dataset.key,false);
    });
  }
  function stopTouch(){
    releaseStick();
    for(const [button] of heldButtons){ button.classList.remove("held");press(button.dataset.key,false); }
    heldButtons.clear();
  }
  window.addEventListener("blur",stopTouch);
  document.addEventListener("visibilitychange",()=>{ if(document.hidden) stopTouch(); });
  setLobby();setSpecies(7);setView("title");
  return {actionFeedback,xpReward,setNickname,setWeather,setWeatherAccess,setQuakeAccess,setIslandAccess,setPowers,setAdminEvents,setHideAndSeek,toggleWeather,weatherOpen:()=>weatherDialog.open,setView,setLobby,setStatus,setSpecies,setFishStats,notify,fatal};
}
