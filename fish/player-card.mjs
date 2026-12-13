// Account customization only. The service owns saved settings and wins.
const FALLBACK_FISH = 7, FISH_COUNT = 14;
const names = Object.freeze([
  "Рыба-клоун","Голубой хирург","Крылатка","Мавританский идол","Рифовая акула",
  "Синепятнистый скат","Рыба-попугай","Жёлтый кузовок","Акула-мако","Китовая акула",
  "Парусник","Электрический угорь","Краснобрюхая пиранья","Рыба-ёж"
]);
export const REEF_CARD_THEMES = Object.freeze({
  lagoon:Object.freeze({label:"Лагуна",hint:"Стартовая тема",color:"#8eebd9"}),
  coral:Object.freeze({label:"Коралл",hint:"Набери 30 XP в «Эволюции»",color:"#ffb098"}),
  violet:Object.freeze({label:"Сумерки",hint:"Застань ночь в «Эволюции»",color:"#d1b8ff"}),
  gold:Object.freeze({label:"Янтарь",hint:"Набери 800 XP в «Эволюции»",color:"#f9d58c"}),
  abyss:Object.freeze({label:"Бездна",hint:"Нырни на 15 м в «Эволюции»",color:"#a6c8ff"}),
  kelp:Object.freeze({label:"Заросли",hint:"Проведи 5 минут в игре",color:"#bde9a7"}),
  pearl:Object.freeze({label:"Жемчуг",hint:"Встреть рассвет в «Эволюции»",color:"#e1f0f4"}),
  sunset:Object.freeze({label:"Закат",hint:"Встреть закат в «Эволюции»",color:"#ffcbac"})
});
export function earnedReefThemes(value) {
  const list = Array.isArray(value) ? value : [];
  return ["lagoon",...Object.keys(REEF_CARD_THEMES).filter(key=>key!=="lagoon"&&list.includes(key))];
}
const lock = '<svg viewBox="0 0 16 16" aria-hidden="true"><rect x="4" y="7" width="8" height="6" rx="1.4"/><path d="M5.7 7V5a2.3 2.3 0 0 1 4.6 0v2"/></svg>';
const number = new Intl.NumberFormat("ru-RU");
export const isReefCardSpecies = value => Number.isInteger(value) && value >= 0 && value < FISH_COUNT;
const fishIndex = (value, fallback = FALLBACK_FISH) => isReefCardSpecies(value) ? value : isReefCardSpecies(fallback) ? fallback : FALLBACK_FISH;
const normalizeTheme = value =>
  typeof value === "string" && Object.hasOwn(REEF_CARD_THEMES,value) ? value : "lagoon";
const fishTab = id => document.getElementById("fishTabs")?.children[fishIndex(id)];

export function normalizePlayerCard(card, fallback = FALLBACK_FISH) {
  return {
    avatar:fishIndex(card?.avatar,fallback),
    favorite:fishIndex(card?.favorite,fallback),
    theme:normalizeTheme(card?.theme),
    kills:Number.isSafeInteger(card?.kills) && card.kills > 0 ? card.kills : 0
  };
}
export function reefSpeciesName(index) {
  const id = fishIndex(index);
  return fishTab(id)?.getAttribute("aria-label") || names[id];
}
let badgeSequence = 0;
// Hand-drawn Diodon plate, used only when the first-party fish catalogue has
// not yet mounted. All profile, leaderboard and roster SVGs use the same diet
// of static internal shapes, never a player-supplied URL or document.
function hedgehogPlate() {
  const svg = document.createElementNS("http://www.w3.org/2000/svg","svg");
  svg.setAttribute("viewBox","0 0 100 60");
  svg.setAttribute("data-fish-plate","13");
  svg.innerHTML =
    '<defs><linearGradient id="diodonSkin" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#996a3c"/><stop offset=".54" stop-color="#c29d65"/><stop offset="1" stop-color="#fae7ae"/></linearGradient></defs>' +
    '<path d="M28 27 8 21 11 31 8 41 29 37M43 16l4-8 13 8M42 44l10 9 10-8" fill="#bda177" stroke="#624d3e" stroke-width="1.3" stroke-linejoin="round"/>' +
    '<path d="m26 24-6-6 9 2-1-11 7 8 3-13 4 11 8-12 1 12 12-9-5 11 14-4-9 8 14 1-12 4 15 10-13-3 9 10-12-5 4 14-9-10 1 11-6-10-4 13-4-12-9 7 4-10-14 4 7-8-13-1 8-6-11-5 8-3Z" fill="#d2b37e" stroke="#795338" stroke-width=".9" stroke-linejoin="round"/>' +
    '<path d="M20 30q9-17 32-15 21 1 29 12 4 1 8 2l2 5-5 4-8-1Q70 48 50 46q-17-1-30-11Z" fill="url(#diodonSkin)" stroke="#795e47" stroke-width="1.2"/>' +
    '<path d="M34 39q17 8 34-1 7-1 11-4-5 10-24 12-11 1-21-7Z" fill="#fff1cc" opacity=".84"/>' +
    '<path d="M38 19h.2m9 2h.2m7-4h.2m6 6h.2m6-3h.2m-21 6h.2m7 4h.2m-15 3h.2m-6-8h.2m-5 9h.2m34 1h.2m-12 4h.2m-13-4h.2m5 5h.2m22-12h.2" fill="none" stroke="#6e503a" stroke-width="1.9" stroke-linecap="round"/>' +
    '<path d="M47 34q-7 1-12 8l10-2 7-7Z" fill="#c49a66" stroke="#926a4d" stroke-width="1.2"/>' +
    '<circle cx="71" cy="26.5" r="5.3" fill="#151b23" stroke="#e9c988" stroke-width="1.4"/><circle cx="71" cy="26.5" r="2.6" fill="#579eab"/><circle cx="72" cy="25.5" r="1" fill="white"/>' +
    '<path d="m83 34 6-1q0 2-3 3" fill="none" stroke="#78503a" stroke-width="1.3" stroke-linecap="round"/>';
  return svg;
}
export function reefSpeciesBadge(index) {
  // Only clone the first-party plates. The requested species selects an index,
  // never markup, an image URL or a styling value from another player.
  const svg = fishTab(index)?.querySelector("svg")?.cloneNode(true) || (index === 13 ? hedgehogPlate() : null);
  if (!svg) {
    const ns = "http://www.w3.org/2000/svg";
    const icon = document.createElementNS(ns,"svg"), shape = document.createElementNS(ns,"path");
    icon.setAttribute("aria-hidden","true");
    icon.setAttribute("focusable","false");
    icon.setAttribute("viewBox","0 0 100 60");
    shape.setAttribute("d","M12 30Q24 10 46 15Q64 18 72 27L89 17 85 29 89 43 72 33Q63 42 47 45Q24 48 12 30Z");
    shape.setAttribute("fill","currentColor");
    icon.append(shape);
    return icon;
  }
  svg.setAttribute("aria-hidden","true");
  svg.setAttribute("focusable","false");
  const prefix = "reef-card-art-" + (++badgeSequence) + "-";
  for (const def of svg.querySelectorAll("[id]")) {
    const id = def.id;
    def.id = prefix + id;
    for (const part of svg.querySelectorAll("*")) {
      for (const attribute of Array.from(part.attributes)) {
        const value = attribute.value;
        if (value === "url(#" + id + ")") part.setAttribute(attribute.name,"url(#" + def.id + ")");
        else if (value === "#" + id && (attribute.localName === "href"))
          part.setAttributeNS(attribute.namespaceURI,attribute.name,"#" + def.id);
      }
    }
  }
  return svg;
}
const sameChoice = (a,b) => a.avatar === b.avatar && a.favorite === b.favorite && a.theme === b.theme;
const validPaletteCard = card => card && Number.isInteger(card.avatar) && card.avatar === fishIndex(card.avatar) &&
  Number.isInteger(card.favorite) && card.favorite === fishIndex(card.favorite) && card.theme === normalizeTheme(card.theme);
let componentSequence = 0;

export function createPlayerCard({host, before, onSave} = {}) {
  if (!host || !onSave) throw new TypeError("Profile customization needs a host and save callback.");
  const uid = "reef-player-card-" + (++componentSequence);
  const shell = document.createElement("details");
  shell.className = "reef-player-card";
  shell.id = componentSequence === 1 ? "reefPlayerCard" : uid;
  shell.hidden = true;
  shell.innerHTML =
    '<summary class="rpc-summary">' +
      '<span class="rpc-emblem" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M12 3v6m-3-3h6m3 4v5m-2.5-2.5h5M5.5 9.5v4M3.5 11.5h4M5 18q2-2 4 0t4 0t4 0t4 0"/></svg></span>' +
      '<span><strong>Оформление профиля</strong><small>Аватар, любимая рыба и тема</small></span>' +
      '<svg class="rpc-chevron" viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>' +
    '</summary>' +
    '<div class="rpc-body">' +
      '<p class="rpc-caption">Так твоя карточка выглядит для других в «Эволюции». Оформление не меняет твою рыбу.</p>' +
      '<div class="rpc-preview"><div class="rpc-portrait"></div><div class="rpc-preview-copy"><span class="rpc-eyebrow">Карточка игрока</span>' +
        '<strong class="rpc-name"></strong><span class="rpc-favorite"></span><span class="rpc-kills" hidden></span></div><span class="rpc-preview-theme"></span>' +
        '<span class="rpc-preview-shine" aria-hidden="true"></span>' +
      '</div>' +
      '<form class="rpc-form">' +
        '<div class="rpc-switch" role="group" aria-label="Что изменить">' +
          '<button type="button" data-target="avatar" aria-pressed="true">Аватар</button>' +
          '<button type="button" data-target="favorite" aria-pressed="false">Любимая рыба</button>' +
        '</div>' +
        '<fieldset class="rpc-species"><legend class="rpc-legend">Выбери рыбу для аватара</legend><div class="rpc-species-grid"></div></fieldset>' +
        '<fieldset class="rpc-theme"><legend class="rpc-legend">Тема карточки <span class="rpc-theme-count"></span></legend><div class="rpc-theme-grid"></div></fieldset>' +
        '<div class="rpc-actions"><button class="rpc-revert" type="button">Отменить</button>' +
           '<button class="rpc-save tool" type="submit"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12 4.5 4.5L19 7"/></svg>Сохранить</button></div>' +
        '<p class="rpc-status" role="status" aria-live="polite" aria-atomic="true"></p>' +
      '</form>' +
    '</div>';
  if (before?.parentElement === host) host.insertBefore(shell,before); else host.append(shell);
  const child = selector => shell.querySelector(selector);
  const form = child(".rpc-form"), portrait = child(".rpc-portrait"), statement = child(".rpc-favorite");
  const preview = child(".rpc-preview"), kills = child(".rpc-kills"), save = child(".rpc-save");
  const revert = child(".rpc-revert"), status = child(".rpc-status");
  const fishGroup = child(".rpc-species"), fishGrid = child(".rpc-species-grid");
  const themeGroup = child(".rpc-theme"), themeGrid = child(".rpc-theme-grid");
  const targetButtons = Array.from(shell.querySelectorAll("[data-target]"));
  const fishInputs = [], themeInputs = [];
  let profileId = "", nick = "", saved = normalizePlayerCard(null), draft = {...saved};
  let target = "avatar", disabled = false, pending = false, generation = 0, paintedArt = -1, hasFavorite = false, unlocked = new Set(["lagoon"]);

  function radio(host, group, value, name, art, swatch = "") {
    const label = document.createElement("label"), input = document.createElement("input");
    const caption = document.createElement("span");
    caption.className = "rpc-choice-name";
    caption.textContent = name;
    label.title = name;
    input.type = "radio"; input.name = uid + "-" + group; input.value = value;
    label.append(input);
    const thumb = document.createElement("span");
    thumb.className = "rpc-choice-thumb";
    thumb.setAttribute("aria-hidden","true");
    if (art) thumb.append(art);
    if (swatch) {
      // "value" is from the author-owned theme table, not another user's data.
      label.dataset.cardTheme = value;
      thumb.style.setProperty("--rpc-swatch",swatch);
    }
    label.append(thumb,caption); host.append(label);
    return input;
  }
  for (const [theme,{label,color,hint}] of Object.entries(REEF_CARD_THEMES)) {
    const input = radio(themeGrid,"theme",theme,label,null,color);
    input.onchange = () => { if (input.checked) change("theme",theme); };
    const option=input.parentElement;
    const requirement=document.createElement("span");
    requirement.className="rpc-theme-hint";
    requirement.textContent=hint;
    requirement.id=uid+"-theme-"+theme;
    input.setAttribute("aria-describedby",requirement.id);
    const symbol=document.createElement("span");
    symbol.className="rpc-lock";symbol.innerHTML=lock;
    option.querySelector(".rpc-choice-thumb").append(symbol);
    option.append(requirement);
    option.title=hint;
    themeInputs.push(input);
  }
  function prepareFish() {
    if (fishInputs.length) return;
    for (let id = 0; id < FISH_COUNT; id++) {
      const input = radio(fishGrid,"species",String(id),reefSpeciesName(id),reefSpeciesBadge(id));
      input.onchange = () => { if (input.checked) change(target,id); };
      fishInputs.push(input);
    }
  }
  function speak(value = "", error = false) {
    status.textContent = value;
    status.toggleAttribute("data-error",error);
  }
  function render() {
    const blocked = disabled || pending || !profileId, changed = !sameChoice(saved,draft);
    shell.hidden = !profileId;
    save.disabled = revert.disabled = blocked || !changed;
    form.setAttribute("aria-busy",String(pending));
    fishGroup.disabled = themeGroup.disabled = blocked;
    for (const button of targetButtons) {
      button.disabled = blocked;
      button.setAttribute("aria-pressed",String(button.dataset.target === target));
    }
    if (!profileId) return;
    preview.dataset.cardTheme = shell.dataset.cardTheme = draft.theme;
    child(".rpc-preview-theme").textContent = REEF_CARD_THEMES[draft.theme].label;
    child(".rpc-name").textContent = nick;
    statement.textContent = hasFavorite || changed ? "Любимая рыба: " + reefSpeciesName(draft.favorite) : "Любимая рыба не выбрана";
    kills.textContent = "Победы в PvP · " + number.format(saved.kills);
    kills.title = "Победы считаются с этого обновления";
    kills.hidden = false;
    if (paintedArt !== draft.avatar || (!portrait.querySelector("defs") && fishTab(draft.avatar))) {
      portrait.replaceChildren(reefSpeciesBadge(draft.avatar));
      paintedArt = draft.avatar;
    }
    fishGroup.querySelector("legend").textContent = target === "avatar"
      ? "Выбери рыбу для аватара" : "Выбери любимую рыбу";
    for (const input of fishInputs) input.checked = Number(input.value) === draft[target];
    child(".rpc-theme-count").textContent = unlocked.size + " из " + themeInputs.length + " открыто";
    for (const input of themeInputs) {
      const locked=!unlocked.has(input.value);
      input.disabled=locked;
      input.checked=input.value===draft.theme&&!locked;
      input.parentElement.toggleAttribute("data-locked",locked);
      input.parentElement.querySelector(".rpc-theme-hint").textContent=locked
        ? REEF_CARD_THEMES[input.value].hint : input.value==="lagoon" ? "Стартовая тема" : "Открыто";
    }
  }
  function change(field,value) {
    if (disabled || pending || !profileId || (field === "theme" && !unlocked.has(value))) return;
    draft = {...draft,[field]:value};
    speak(); render();
  }
  function resetDraft() {
    if (pending) return;
    draft = {...saved}; target = "avatar";
    speak(); render();
  }
  shell.addEventListener("toggle",() => {
    if (shell.open) { prepareFish(); render(); }
  });
  for (const button of targetButtons) button.onclick = () => {
    if (button.disabled) return;
    target = button.dataset.target;
    render();
  };
  revert.onclick = () => { resetDraft(); targetButtons[0].focus(); };
  form.addEventListener("submit",async event => {
    event.preventDefault();
    if (disabled || pending || !profileId || sameChoice(saved,draft) || !unlocked.has(draft.theme)) return;
    const attempted = {avatar:draft.avatar,favorite:draft.favorite,theme:draft.theme};
    const currentGeneration = generation;
    pending = true; speak("Сохраняем оформление…"); render();
    try {
      const result = await onSave(attempted);
      if (currentGeneration !== generation) return;
      if (!validPaletteCard(result) || !sameChoice(attempted,result)) throw new Error("service");
      saved = normalizePlayerCard(result);
      hasFavorite = true;
      draft = {...saved};
      speak("Оформление сохранено.");
    } catch (error) {
      if (currentGeneration !== generation) return;
      const code = error?.message;
      const warning = code === "offline" ? "Нет связи с сервером. Изменения пока не сохранены."
        : code === "rate" ? "Слишком много изменений. Попробуй чуть позже."
        : code === "theme_locked" ? "Эта тема ещё закрыта. Условие указано на карточке."
        : code === "version" ? "Обнови страницу, чтобы сохранить оформление."
        : "Не удалось сохранить оформление. Попробуй ещё раз.";
      speak(warning,true);
    } finally {
      if (currentGeneration === generation) { pending = false; render(); }
    }
  });
  function setProfile(next) {
    const id = typeof next?.id === "string" ? next.id : "";
    const wasEdited = !sameChoice(saved,draft);
    const accountChanged = id !== profileId;
    if (accountChanged) {
      generation++; pending = false; paintedArt = -1;
      profileId = id; target = "avatar"; shell.open = false;
      speak();
    }
    unlocked = new Set(earnedReefThemes(next?.unlockedThemes));
    nick = typeof next?.nick === "string" ? next.nick : "";
    if (next?.card || accountChanged) {
      saved = normalizePlayerCard(next?.card,next?.evolution?.species);
      if (!unlocked.has(saved.theme)) saved.theme = "lagoon";
      hasFavorite = isReefCardSpecies(next?.card?.favorite);
    }
    if (accountChanged || !wasEdited) draft = {...saved};
    else if (!unlocked.has(draft.theme)) draft.theme = saved.theme;
    if (!profileId) {
      portrait.replaceChildren();
      child(".rpc-name").textContent = statement.textContent = kills.textContent = "";
    }
    render();
  }
  return {
    element:shell,
    setProfile,
    setDisabled(value) { disabled = Boolean(value); render(); },
    resetDraft
  };
}

