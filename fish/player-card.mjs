// Account customization only. The service owns saved settings and wins.
const FALLBACK_FISH = 7, FISH_COUNT = 13;
const names = Object.freeze([
  "Рыба-клоун","Голубой хирург","Крылатка","Мавританский идол","Рифовая акула",
  "Синепятнистый скат","Рыба-попугай","Жёлтый кузовок","Акула-мако","Китовая акула",
  "Парусник","Электрический угорь","Краснобрюхая пиранья"
]);
export const REEF_CARD_THEMES = Object.freeze({
  lagoon:Object.freeze({label:"Лагуна",color:"#8eebd9"}),
  coral:Object.freeze({label:"Коралл",color:"#ffb098"}),
  violet:Object.freeze({label:"Сумерки",color:"#d1b8ff"}),
  gold:Object.freeze({label:"Янтарь",color:"#f9d58c"})
});
const number = new Intl.NumberFormat("ru-RU");
const validFish = value => Number.isInteger(value) && value >= 0 && value < FISH_COUNT;
const fishIndex = (value, fallback = FALLBACK_FISH) => validFish(value) ? value : validFish(fallback) ? fallback : FALLBACK_FISH;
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
export function reefSpeciesBadge(index) {
  // Only clone the first-party plates. The requested species selects an index,
  // never markup, an image URL or a styling value from another player.
  const svg = fishTab(index)?.querySelector("svg")?.cloneNode(true);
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
      '<div class="rpc-preview"><div class="rpc-portrait"></div><div class="rpc-preview-copy"><span class="rpc-eyebrow">КАРТОЧКА ИГРОКА</span>' +
        '<strong class="rpc-name"></strong><span class="rpc-favorite"></span><span class="rpc-kills" hidden></span></div>' +
        '<span class="rpc-preview-shine" aria-hidden="true"></span>' +
      '</div>' +
      '<form class="rpc-form">' +
        '<div class="rpc-switch" role="group" aria-label="Что изменить">' +
          '<button type="button" data-target="avatar" aria-pressed="true">Аватар</button>' +
          '<button type="button" data-target="favorite" aria-pressed="false">Любимая рыба</button>' +
        '</div>' +
        '<fieldset class="rpc-species"><legend class="rpc-legend">Выбери рыбу для аватара</legend><div class="rpc-species-grid"></div></fieldset>' +
        '<fieldset class="rpc-theme"><legend class="rpc-legend">Цвет карточки</legend><div class="rpc-theme-grid"></div></fieldset>' +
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
  let target = "avatar", disabled = false, pending = false, generation = 0, paintedArt = -1, hasFavorite = false;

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
    if (swatch) thumb.style.setProperty("--rpc-swatch",swatch);
    label.append(thumb,caption); host.append(label);
    return input;
  }
  for (const [theme,{label,color}] of Object.entries(REEF_CARD_THEMES)) {
    const input = radio(themeGrid,"theme",theme,label,null,color);
    input.onchange = () => { if (input.checked) change("theme",theme); };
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
    for (const input of themeInputs) input.checked = input.value === draft.theme;
  }
  function change(field,value) {
    if (disabled || pending || !profileId) return;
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
    if (disabled || pending || !profileId || sameChoice(saved,draft)) return;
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
    nick = typeof next?.nick === "string" ? next.nick : "";
    if (next?.card || accountChanged) {
      saved = normalizePlayerCard(next?.card,next?.evolution?.species);
      hasFavorite = validFish(next?.card?.favorite);
    }
    if (accountChanged || !wasEdited) draft = {...saved};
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

