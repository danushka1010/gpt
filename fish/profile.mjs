import {mountOwnerConsole} from "./owner-console.mjs?v=57";
import {makeLeaderCards,mountBonusFrames} from "./leader-cards.mjs?v=58";
import {createFriendsPane} from "./friends.mjs?v=45";
import {createPlayerCard,normalizePlayerCard,earnedReefThemes,isReefCardSpecies,REEF_CARD_THEMES,reefSpeciesName,reefSpeciesBadge} from "./player-card.mjs?v=46";
import { REEF_BUILD } from "./build.mjs?v=44";

// The account service owns identity, play time and progression. The page only
// retains an opaque session token for the current tab, never the password.
const endpoint = "https://stone-cradle-lobbies.zestytern16384.chatgpt.site/api/reef/account";
const storageKey = "quietReef.account.session";
const tokenValid = token => typeof token === "string" && /^[0-9a-f]{64}$/.test(token);
const validProfile = p => p && typeof p.nick === "string" && p.nick.length > 0 &&
  typeof p.id === "string" && Number.isFinite(p.playMs) && p.playMs >= 0;
const $ = id => document.getElementById(id);
const normalizeNick = value => value.normalize("NFKC").trim().replace(/ +/g," ");
const validNick = value => /^[a-zа-яё0-9 ._-]{2,18}$/u.test(value.toLowerCase());
const usablePassword = (value, minimum) => {
  const n = [...value].length;
  return n >= minimum && n <= 128 && Boolean(value.trim());
};
const validKillCount=n=>Number.isSafeInteger(n)&&n>=0;
const validCombatRecord=record=>record&&validKillCount(record.deaths)&&
  validKillCount(record.pvpKills)&&validKillCount(record.pvpDeaths)&&record.pvpDeaths<=record.deaths;
const integer = new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 0 });
const ratio = new Intl.NumberFormat("ru-RU", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const leaderboard = Object.freeze({
  xp:{
    title:"Топ-100 по опыту в «Эволюции»",value:"Опыт",
    note:"Учитывается весь накопленный опыт, а не только XP текущего уровня.",
    empty:"Список пока пуст. Поймай рыбу в «Эволюции», чтобы заработать XP.",
    score:row=>row?.xp
  },
  time:{
    title:"Топ-100 по времени в игре",value:"В игре",
    note:"Засчитывается игра во всех режимах после входа в профиль. Пауза и время в меню не учитываются.",
    empty:"Список пока пуст. Сыграй с профилем, чтобы попасть сюда.",
    score:row=>row?.playMs
  },
  kills:{
    title:"Топ-100 по убийствам в «Эволюции»",value:"Убийства",
    note:"Считаются дикие рыбы и победы над игроками в «Эволюции».",
    empty:"Список пока пуст. Победи рыбу в «Эволюции», чтобы попасть сюда.",
    score:row=>row?.fishKills??row?.stats?.fishKills
  },
  deaths:{
    title:"Топ-100 по смертям",value:"Смерти",
    note:"Смерти в «Эволюции» и «Борьбе» с этого обновления. Выход и ничья без гибели не считаются. За места в этом рейтинге рамки не выдаются.",
    empty:"Пока нет учтённых смертей.",
    score:row=>row?.deaths
  }
});
const TITLE_LABELS = Object.freeze({ creator:"Создатель", admin:"Админ", developer:"Разработчик", player:"Игрок", fisher:"Рыбак" });
const FISHER_PLAY_MS = 15 * 60_000;
const canUseTitle = (title, role, playMs, fisherUnlocked = false) => title === "" || title === "player" ||
  (title === "fisher" ? fisherUnlocked || playMs >= FISHER_PLAY_MS : role === "admin" && Object.hasOwn(TITLE_LABELS, title));
const errors = Object.freeze({
  moderated: "Доступ к общему океану ограничен. XP сохранён.",
  invalid_title: "Такой подписи нет. Выбери одну из списка.",
  locked_title: "Титул «Рыбак» открывается после 15 минут в игре.",
  forbidden: "Эта подпись доступна только администратору.",
  invalid_login: "Для логина нужны 3–24 символа: русские или латинские буквы, цифры, точка, дефис или подчёркивание.",
  invalid_password: "Нужен пароль длиной от 12 до 128 символов, не только из пробелов.",
  invalid_login_password: "Проверь введённый пароль.",
  password_same: "Новый пароль должен отличаться от текущего.",
  password_repeat: "Новые пароли не совпадают.",
  current_password: "Текущий пароль не подошёл.",
  invalid_nick: "Выбери ник из 2–18 символов, не совпадающий с логином. Можно использовать буквы, цифры, пробел, точку, дефис и подчёркивание.",
  login_taken: "Этот логин уже занят. Выбери другой или войди в свой профиль.",
  nick_taken: "Этот ник уже занят. Выбери другой.",
  auth: "Неверный логин или пароль. Проверь раскладку и попробуй ещё раз.",
  session: "Срок входа истёк. Войди снова, чтобы продолжить.",
  rate: "Слишком много попыток. Попробуй ещё раз через пару минут.",
  version: "Обнови страницу до последней версии игры и попробуй ещё раз.",
  full: "Общий мир заполнен. Попробуй подключиться чуть позже.",
  offline: "Нет связи с сервером. Проверь интернет и повтори попытку.",
  service: "Сервер профилей временно недоступен. Попробуй ещё раз чуть позже.",
  join: "Не удалось подключиться к общему океану. Попробуй ещё раз."
});
const errorText = (err, fallback = "service") =>
  Object.hasOwn(errors, err?.message) ? errors[err.message] : errors[fallback];

async function request(data, keepalive = false) {
  const abort = new AbortController();
  const timeout = setTimeout(() => abort.abort(), 12_000);
  try {
    const response = await fetch(endpoint, {
      method: "POST", mode: "cors", credentials: "omit", referrerPolicy: "no-referrer",
      cache: "no-store", redirect: "error", headers: { "Content-Type": "text/plain;charset=UTF-8" },
      signal: abort.signal, keepalive, body: JSON.stringify({ ...data, build: REEF_BUILD })
    });
    const result = await response.json().catch(() => null);
    if (!response.ok || !result || result.error) {
      throw new Error(result?.error || (response.status === 429 ? "rate" : "service"));
    }
    return result;
  } catch (err) {
    if (err instanceof TypeError || err.name === "AbortError") throw new Error("offline");
    throw err;
  } finally {
    clearTimeout(timeout);
  }
}
function readToken() {
  try {
    const value = sessionStorage.getItem(storageKey);
    if (tokenValid(value)) return value;
  } catch { /* Storage disabled: in-memory sign-in still works. */ }
  return "";
}
function writeToken(value) {
  try {
    if (value) sessionStorage.setItem(storageKey, value);
    else sessionStorage.removeItem(storageKey);
    return true;
  } catch { return false; }
}
function duration(ms) {
  const seconds = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(seconds / 3600), m = Math.floor(seconds / 60) % 60, s = seconds % 60;
  const t = document.createElement("time");
  t.dateTime = "PT" + seconds + "S";
  t.textContent = [h, m, s].map(n => String(n).padStart(2, "0")).join(":");
  t.setAttribute("aria-label", h + " ч " + m + " мин " + s + " с");
  return t;
}
function experience(xp) {
  const value = document.createElement("span"), unit = document.createElement("small");
  value.className = "acct-score";
  unit.textContent = "XP";
  value.append(integer.format(xp) + " ", unit);
  return value;
}
function message(target, text = "", error = false) {
  target.textContent = text;
  target.toggleAttribute("data-error", error);
}
function paintFish(index) {
  // Reuse the game's own illustrated plates and keep gradient ids unique.
  const source = $("fishTabs")?.children[index]?.querySelector("svg");
  const host = $("accountPortrait");
  if (!source) return;
  if (host.dataset.species === String(index)) return;
  const icon = source.cloneNode(true);
  for (const def of icon.querySelectorAll("[id]")) {
    const oldId = def.id;
    def.id = "account-" + oldId;
    for (const item of icon.querySelectorAll("[fill]")) {
      if (item.getAttribute("fill") === "url(#" + oldId + ")") {
        item.setAttribute("fill", "url(#" + def.id + ")");
      }
    }
  }
  host.dataset.species = String(index);
  host.replaceChildren(icon);
}

export function createReefProfile({
  onFishProgress,onThemeUnlock,onEvolution,onDuel,onLogout,onPrepareLobbyInvite,onLobbyInviteSent,onAcceptLobbyInvite,canAcceptLobbyInvite
} = {}) {
  const dialog = $("reefAccount"), accountTab = $("accountTab"), leadersTab = $("leadersTab");
  const modes = $("gameModes"), modeButton = $("gameModesBtn");
  const form = $("authForm"), login = $("accountLogin"), nick = $("accountNick"), password = $("accountPassword");
  const authStatus = $("accountStatus"), leadersStatus = $("leadersStatus");
  const titleMenu = $("accountTitleSelect"), setTitleButton = $("saveAccountTitle");
  const rename=$("accountRename"), renameForm=$("renameForm"), renameStatus=$("renameStatus");
  const newNick=$("newGameNick"), saveNick=$("saveGameNick");
  const security = $("accountSecurity"), securityForm = $("securityForm"), securityStatus = $("securityStatus");
  const currentPassword = $("oldGamePassword"), newPassword = $("newGamePassword"), repeated = $("repeatGamePassword");
  const securityFields = [currentPassword, newPassword, repeated];
  const cardEditor=createPlayerCard({host:$("authMember"),before:$("titleControl").closest("section"),onSave:savePlayerCard});
  const bonusFrames=mountBonusFrames($("titleControl").closest("section"));
  const identityStatus = $("identityStatus");
  const fisherOption = titleMenu.querySelector('option[value="fisher"]'), titleUnlock = $("titleUnlock");
  const friendsTab=$("friendsTab"),tabs = [accountTab, leadersTab, friendsTab];
  const board = $("leadersPane"), metrics = [$("leadersXp"), $("leadersTime"), $("leadersKills"), $("leadersDeaths")];
  let token = readToken(), user = null, mode = document.body.dataset.view;
  let register = false, busy = false, restoring = false, launching = false;
  let playing = false, away = false, pulseTimer = 0, boardRequest = 0;
  let pendingPlay = false, lastHeartbeatError = "", identityStamp = "", rotatingFrom = "";
  const ownerPanel=mountOwnerConsole({
    account:dialog,anchor:$("enterEvolution"),request,session:()=>token,
    allowed:()=>mode==="title"&&dialog.open&&accountTab.getAttribute("aria-selected")==="true"&&user?.ownerConsole===true&&!busy&&!launching,
    onExpired:key=>expired(key),
    onDenied:()=>{
      if(user)user.ownerConsole=false;
      ownerPanel.setOwner(false);
      message(authStatus,"Панель доступна только владельцу.",true);
    }
  });
  const friends=createFriendsPane({
    request,session:()=>token,current:()=>user,openAccount:()=>open(accountTab),expired,
    canOpenAccount:()=>mode==="title",inviteEligible:()=>mode==="title"||mode==="lobby",
    canAcceptLobbyInvite,onPrepareLobbyInvite,protocol:REEF_BUILD,
    onLobbyInviteSent:info=>{
      if(mode==="title"&&dialog.open&&typeof onLobbyInviteSent==="function")dialog.close();
      onLobbyInviteSent?.(info);
    },
    onAcceptLobbyInvite:async payload=>{
      const ok=await onAcceptLobbyInvite?.(payload);
      if(ok===true&&dialog.open)dialog.close();
      return ok===true;
    }
  });
  function identityControls() {
    titleMenu.disabled = busy;
    setTitleButton.disabled = busy || !user || !canUseTitle(titleMenu.value,user.role,user.playMs,user.fisherUnlocked) || titleMenu.value === user.title;
  }
  function resetIdentityForm() {
    if (user) titleMenu.value = user.title;
    message(identityStatus);
    identityControls();
  }
  function paintIdentity() {
    const isAdmin = user.role === "admin";
    $("accountRole").hidden = !isAdmin;
    if (fisherOption && titleUnlock) {
      const unlocked = canUseTitle("fisher",user.role,user.playMs,user.fisherUnlocked);
      fisherOption.disabled = !unlocked;
      const label = unlocked ? "Рыбак" : "Рыбак · 15 минут в игре";
      if (fisherOption.textContent !== label) fisherOption.textContent = label;
      titleUnlock.hidden = unlocked;
      if (!unlocked) {
        const seconds = Math.ceil((FISHER_PLAY_MS - user.playMs) / 1000);
        const countdown = seconds >= 60 ? Math.floor(seconds/60) + " мин " + seconds%60 + " с" : seconds + " с";
        const info = "До титула «Рыбак»: " + countdown + " в игре.";
        if (titleUnlock.textContent !== info) titleUnlock.textContent = info;
      }
    }
    const stamp = JSON.stringify([user.id,user.role,user.title]);
    if (identityStamp !== stamp) {
      identityStamp = stamp;
      for (const option of titleMenu.options) {
        if (option !== fisherOption) option.disabled = option.hidden = !canUseTitle(option.value,user.role,user.playMs,user.fisherUnlocked);
      }
      titleMenu.value = user.title;
      const subtitle = $("accountDisplayTitle");
      subtitle.textContent = TITLE_LABELS[user.title] ?? "";
      subtitle.hidden = !subtitle.textContent;
    }
    identityControls();
  }

  function clearPassword() {
    password.value = "";
    password.type = "password";
    $("showPassword").setAttribute("aria-pressed", "false");
    $("showPassword").setAttribute("aria-label", "Показать пароль");
  }
  function clearSecurity(collapse = false, resetStatus = false) {
    for (const input of securityFields) {
      input.value = "";
      input.removeAttribute("aria-invalid");
    }
    if (collapse) security.open = false;
    if (resetStatus) message(securityStatus);
  }
  function clearInvalid() {
    for (const input of [login, nick, password]) input.removeAttribute("aria-invalid");
  }
  function setAuthType(signup) {
    register = signup;
    clearPassword();
    clearInvalid();
    nick.required = signup;
    nick.disabled = !signup;
    $("accountNickField").hidden = !signup;
    $("accountPasswordHint").hidden = !signup;
    $("accountLoginHint").hidden = !signup;
    password.autocomplete = signup ? "new-password" : "current-password";
    $("authTitle").textContent = signup ? "Новый профиль" : "Вход в профиль";
    $("authIntro").textContent = signup
      ? "Другие игроки увидят твой ник, опыт и время в игре, но не логин."
      : pendingPlay === "modes" ? "Войди или создай профиль, чтобы выбрать «Эволюцию» или «Борьбу»."
      : pendingPlay ? "Для «Эволюции» нужен профиль. Войди или создай его, чтобы расти в общем океане."
      : "Войди, чтобы играть в «Эволюцию» и «Борьбу» и сохранять прогресс.";
    $("authSubmit").querySelector("span").textContent = signup ? "Создать профиль" : "Войти";
    $("authSwitch").textContent = signup ? "Уже есть профиль? Войти" : "Создать профиль";
  }
  function setBusy(value) {
    busy = value;
    form.setAttribute("aria-busy", String(value));
    for (const id of ["authSubmit","authSwitch","showPassword","logoutBtn","editLobbyNick",
      "leadersTab","friendsTab","retryAccount","forgetAccount"]) $(id).disabled = value;
    for (const input of [login, nick, password]) input.readOnly = value;
    $("enterEvolution").disabled = value || launching;
    modeButton.disabled = $("duelBtn").disabled = $("evolutionBtn").disabled = value || launching;
    cardEditor.setDisabled(value);
    ownerPanel.setDisabled(value||launching);
    securityForm.setAttribute("aria-busy", String(value && Boolean(rotatingFrom)));
    $("saveGamePassword").disabled = value;
    for (const input of securityFields) input.readOnly = value;
    renameControls();
    identityControls();
  }
  function themeNews(before, after) {
    if (!Array.isArray(before)) return;
    const opened=after.filter(theme=>!before.includes(theme));
    if(opened.length)onThemeUnlock?.(opened.map(theme=>REEF_CARD_THEMES[theme].label));
  }
  function updateEvolution(data) {
    if (!user || !data || !Number.isFinite(data.xp)) return;
    if (user.evolution && data.xp < user.evolution.xp) return;
    const before=user.unlockedThemes;
    if(Array.isArray(data.unlockedThemes)){
      const next=earnedReefThemes(data.unlockedThemes);
      user.unlockedThemes=next;
      if(user.card&&!next.includes(user.card.theme))user.card={...user.card,theme:"lagoon"};
      themeNews(before,next);
    }
    const {unlockedThemes,combatRecord, ...progress}=data;
    updateCombatRecord(combatRecord);
    user.evolution = { ...progress };
    onFishProgress?.(user.evolution.level);
    if (dialog.open) paintMember();
  }
  function paintDuel() {
    $("accountDuel").hidden = !validKillCount(user?.duelWins) || !validKillCount(user?.duelKills);
    $("accountDuelWins").textContent = validKillCount(user?.duelWins) ? integer.format(user.duelWins) : "—";
    $("accountDuelKills").textContent = validKillCount(user?.duelKills) ? integer.format(user.duelKills) : "—";
  }
  function paintCombatRecord() {
    const record=user?.combatRecord;
    $("accountRecord").hidden=!validCombatRecord(record);
    if(!validCombatRecord(record)) return;
    $("accountDeaths").textContent=integer.format(record.deaths);
    $("accountKd").textContent=record.pvpDeaths?ratio.format(record.pvpKills/record.pvpDeaths):"—";
    $("accountKd").title=record.pvpDeaths?"Убийства игроков ÷ смерти от игроков":"K/D пока не рассчитан: нет смертей от игроков";
    $("accountRecordKills").textContent=integer.format(record.pvpKills);
    $("accountRecordDeaths").textContent=integer.format(record.pvpDeaths);
  }
  function updateCombatRecord(record) {
    if(!user||!validCombatRecord(record))return;
    const old=user.combatRecord;
    user.combatRecord={
      deaths:Math.max(old?.deaths??0,record.deaths),
      pvpKills:Math.max(old?.pvpKills??0,record.pvpKills),
      pvpDeaths:Math.max(old?.pvpDeaths??0,record.pvpDeaths)
    };
  }
  function updateDuel(profile) {
    if (!user || profile?.id !== user.id) return;
    // Counts are monotonic. Never infer wins from a local hit, a replayed
    // result or an older heartbeat which was sent before the final bite.
    for (const field of ["duelWins","duelKills"]) {
      if (validKillCount(profile[field])) user[field] = Math.max(user[field] ?? 0, profile[field]);
    }
    if (dialog.open) paintDuel();
  }
  async function recordDuelWin() {
    const key=token;
    if (!key || !user) return;
    freshProfileAt=-Infinity;
    try {
      const data=await request({a:"me",session:key});
      if (key===token&&user?.id===data.profile?.id) {
        updateDuel(data.profile);
        updateCombatRecord(data.profile.combatRecord);
        if(dialog.open)paintCombatRecord();
      }
    } catch (err) {
      if (key===token && err.message==="session") expired(key);
      // A temporary failure retries via the ordinary profile refresh.
    }
  }
  function paintMember() {
    if (!user) return;
    $("accountName").textContent = user.nick;
    paintDuel();
    paintCombatRecord();
    paintIdentity();
    $("accountTime").replaceChildren(duration(user.playMs));
    $("accountCombat").hidden=!validKillCount(user.fishKills);
    $("accountFishKills").textContent=validKillCount(user.fishKills)?integer.format(user.fishKills):"—";
    $("accountPvpKills").textContent=validKillCount(user.card?.kills)?integer.format(user.card.kills):"—";
    const evo = user.evolution;
    const levelAvailable = Number.isFinite(evo?.xp) && Number.isFinite(evo?.level);
    $("ratingBlock").hidden = !levelAvailable;
    $("accountProgress").hidden = !levelAvailable;
    $("accountFish").textContent = "Тихий риф";
    if (levelAvailable) {
      const fishName = $("fishTabs").children[evo.species]?.title;
      $("accountFish").textContent = (fishName ? fishName + " · " : "") + "Уровень " + evo.level;
      $("accountRating").textContent = integer.format(evo.rating ?? evo.xp);
      const next = Number.isFinite(evo.nextXp) && evo.nextXp > evo.levelXp;
      const start = evo.levelXp || 0;
      $("evoHint").textContent = next ? "До нового вида" : "Все виды открыты";
      $("accountXp").textContent = next
        ? integer.format(evo.xp - start) + " / " + integer.format(evo.nextXp - start) + " XP"
        : integer.format(evo.xp) + " XP";
      $("evoMeter").max = next ? evo.nextXp - start : 1;
      $("evoMeter").value = next ? evo.xp - start : 1;
      $("memberHint").textContent = next
        ? "Ешь добычу в общем океане. С опытом растёт твоя рыба и повышается рейтинг."
        : "Ты прошёл весь путь до китовой акулы. Продолжай охотиться, чтобы повышать рейтинг.";
    }
    const look=normalizePlayerCard(user.card,levelAvailable?evo.species:7);
    paintFish(look.avatar);
    $("accountPortrait").parentElement.dataset.cardTheme=look.theme;
  }
  function paintState() {
    const waiting = token && !user;
    const unlocked = !!(token && user);
    $("gmLock").toggleAttribute("hidden",unlocked);
    $("gmArrow").toggleAttribute("hidden",!unlocked);
    modeButton.title = unlocked ? "Выбрать режим" : "Войди в профиль, чтобы выбрать режим";
    modeButton.setAttribute("aria-controls",unlocked ? "gameModes" : "reefAccount");
    if (!unlocked && modes.open) modes.close();
    $("authGuest").hidden = !!(waiting || user);
    $("authRestore").hidden = !waiting;
    $("authMember").hidden = !user;
    $("retryAccount").hidden = $("forgetAccount").hidden = restoring;
    onFishProgress?.(user?.evolution?.level);
    cardEditor.setProfile(user);
    renameControls();
    bonusFrames(user?.bonusFrames);
    ownerPanel.setOwner(!!token&&user?.ownerConsole===true);
    $("accountLabel").textContent = user?.nick || "Профиль";
    const label = user ? "Профиль: " + user.nick : "Профиль";
    $("accountBtn").setAttribute("aria-label", label);
    $("accountBtn").title = label;
    if (user && dialog.open) paintMember();
    friends.identityChanged();
  }
  function setCurrent(next, readIdentity = true) {
    if (!token || !validProfile(next) || (user && user.id !== next.id)) return false;
    const previous = user;
    const role = readIdentity && Object.hasOwn(next,"role") ? (next.role === "admin" ? "admin" : "") : previous?.role ?? "";
    const title = readIdentity && Object.hasOwn(next,"title") ? next.title : previous?.title ?? "";
    const playMs = Math.max(previous?.playMs || 0, next.playMs);
    const ownerConsole=next.ownerConsole===true;
    const fisherUnlocked=next.fisherUnlocked===true;
    user = { id: next.id, nick: next.nick, playMs, ownerConsole, fisherUnlocked,
      role, title: typeof title === "string" && canUseTitle(title,role,playMs,fisherUnlocked) ? title : "" };
    user.duelWins=previous?.duelWins;
    user.duelKills=previous?.duelKills;
    updateDuel(next);
    user.combatRecord=previous?.combatRecord;
    updateCombatRecord(next.combatRecord);
    user.fishKills=validKillCount(next.fishKills)
      ?Math.max(previous?.fishKills??0,next.fishKills):previous?.fishKills;
    user.bonusFrames=Array.isArray(next.bonusFrames)?next.bonusFrames:readIdentity?[]:previous?.bonusFrames??[];
    const before=previous?.unlockedThemes;
    user.unlockedThemes=earnedReefThemes(Array.isArray(next.unlockedThemes)?next.unlockedThemes:before);
    const themeChanged=Boolean(before&&(
      before.length!==user.unlockedThemes.length||before.some(theme=>!user.unlockedThemes.includes(theme))));
    if ((readIdentity||themeChanged)&&next.card&&typeof next.card==="object")user.card=next.card;
    else if(previous?.card)user.card={...previous.card,
      kills:Math.max(Number(previous.card.kills)||0,Number(next.card?.kills)||0)};
    if(user.card&&!user.unlockedThemes.includes(user.card.theme))user.card={...user.card,theme:"lagoon"};
    if (previous?.evolution) user.evolution = previous.evolution;
    if (next.evolution) updateEvolution(next.evolution);
    paintState();
    syncTime();
    themeNews(before,user.unlockedThemes);
    return true;
  }
  function clearSession() {
    const wasSignedIn = Boolean(token);
    token = ""; user = null; restoring = false; lastHeartbeatError = ""; identityStamp = "";
    resetIdentityForm(); clearSecurity(true, true); resetRename(true);
    writeToken("");
    syncTime();
    form.reset(); setAuthType(false);
    $("myPlace").hidden = true;
    $("myPlace").replaceChildren();
    $("leaderRows").replaceChildren();
    delete $("accountPortrait").dataset.species;
    delete $("accountPortrait").parentElement.dataset.cardTheme;
    $("accountName").textContent = "";
    paintState();
    if (wasSignedIn) onLogout?.();
  }
  function expired(expected = token) {
    if (!token || expected !== token) return;
    clearSession();
    message(authStatus, errors.session, true);
    if (dialog.open && !board.hidden) loadLeaders(true);
  }
  async function restore() {
    if (restoring || !token) return;
    const key = token;
    restoring = true;
    paintState();
    message(authStatus, "Проверяем вход…");
    try {
      const data = await request({ a: "me", session: key });
      if (token !== key) return;
      if (!setCurrent(data.profile)) throw new Error("service");
      message(authStatus);
      resumeModes();
    } catch (err) {
      if (token !== key) return;
      if (err.message === "session") expired();
      else message(authStatus, errorText(err), true);
    } finally {
      if (key === token) {
        restoring = false;
        paintState();
      }
    }
  }

  // No client-supplied duration. Send the final edge immediately on a pause,
  // hidden tab or navigation; periodic pulses only run during visible play.
  async function heartbeat(live) {
    const key = token;
    if (!key || !user) return;
    try {
      const data = await request({ a: "heartbeat", session: key, live }, !live);
      if (key !== token) return;
      if (!setCurrent(data.profile, false)) throw new Error("service");
      lastHeartbeatError = "";
    } catch (err) {
      if (key !== token) return;
      if (err.message === "session") { if (rotatingFrom !== key) expired(); }
      else lastHeartbeatError = "Не удалось обновить время игры. Проверь подключение.";
    }
  }
  function syncTime() {
    const live = Boolean(token && user && mode === "play" && !document.hidden && !away);
    if (playing === live) return;
    playing = live;
    clearInterval(pulseTimer);
    if (live) pulseTimer = setInterval(() => heartbeat(true), 10_000);
    heartbeat(live);
  }
  function setView(next) {
    mode = next;
    if(mode!=="title"){ownerPanel.close();if(modes.open)modes.close();}
    const inLobby=mode==="lobby";
    accountTab.hidden=leadersTab.hidden=inLobby;
    if(dialog.open&&mode!=="title"&&(!inLobby||friendsTab.getAttribute("aria-selected")!=="true"))dialog.close();
    friends.setView();
    syncTime();
  }
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) { clearPassword(); clearSecurity(); ownerPanel.clear(); }
    syncTime();
  });
  window.addEventListener("pagehide", () => { away = true; clearPassword(); clearSecurity(); ownerPanel.close(); syncTime(); });
  window.addEventListener("pageshow", () => { away = false; syncTime(); });

  const leaderCards=makeLeaderCards({account:dialog,duration,titles:TITLE_LABELS});
  function leaderIdentity(row,cell,tr,rank,metric) {
    const identity=document.createElement("div"), text=document.createElement("div");
    const icon=leaderCards.add(row,tr,rank,metric), nick=document.createElement("span");
    identity.className="leader-identity";text.className="leader-name-group";
    nick.className="leader-nick";
    nick.textContent=row.nick;nick.dir="auto";
    const nameLine=document.createElement("div");
    nameLine.className="leader-name-line";nameLine.append(nick);
    if(typeof row.title==="string"&&Object.hasOwn(TITLE_LABELS,row.title)){
      const tag=document.createElement("span");
      tag.className="leader-profile-tag";tag.textContent=TITLE_LABELS[row.title];
      tag.dataset.title=row.title;
      nameLine.append(tag);
    }
    text.append(nameLine);
    const favorite=row.card?.favorite;
    if(isReefCardSpecies(favorite)){
      const fish=document.createElement("small");
      const name=reefSpeciesName(favorite);
      fish.className="leader-favorite";fish.textContent=name;
      fish.title="Любимая рыба: "+name;fish.setAttribute("aria-label",fish.title);
      text.append(fish);
    }
    identity.append(icon,text);cell.append(identity);
  }
  function renderBoard(data, metric) {
    const {score:value,empty}=leaderboard[metric];
    const score = row => {
      if(metric==="xp")return experience(value(row));
      if(metric==="time")return duration(value(row));
      const badge=document.createElement("span");badge.className="acct-score";
      badge.textContent=integer.format(value(row));return badge;
    };
    const valid = row => row && typeof row.nick === "string" && validKillCount(value(row));
    // Do not silently mistake a response for a different metric for an empty ranking.
    if (!Array.isArray(data.rows) || !data.rows.every(valid) || (data.self && !valid(data.self))) {
      throw new Error("service");
    }
    const body = $("leaderRows"), mine = $("myPlace");
    const rows = data.rows.slice(0, 100), own = token && data.self;
    mine.hidden = !own;
    if (!mine.hidden) {
      const place = own.rank ? "Твоё место: " + integer.format(own.rank) : "Пока без места";
      mine.replaceChildren(place + " ", score(own));
      if (metric==="time" && user && own.nick === user.nick && own.playMs > user.playMs) {
        user.playMs = own.playMs;
        paintMember();
      }
    }
    const list = document.createDocumentFragment();
    for (const [index, row] of rows.entries()) {
      const tr = document.createElement("tr"), num = document.createElement("span");
      const rank=metric==="deaths"&&Number.isSafeInteger(row.rank)&&row.rank>0?row.rank:index+1;
      num.textContent = integer.format(rank);
      tr.insertCell().append(num);
      leaderIdentity(row,tr.insertCell(),tr,rank,metric);
      tr.insertCell().append(score(row));
      if (row.nick === own?.nick) tr.setAttribute("data-me", "");
      list.append(tr);
    }
    body.replaceChildren(list);
    $("leaderScroll").hidden = !rows.length;
    $("leaderScroll").scrollTop = 0;
    message(leadersStatus, rows.length ? "" : empty);
  }
  function selectMetric(button) {
    const metric = button.dataset.metric;
    if (metric === board.dataset.metric) return;
    // Keep the switch under the pointer instead of letting the centred dialog
    // shrink to the height of the loading notice between two responses.
    board.style.minHeight = Math.min(board.clientHeight, dialog.clientHeight - board.offsetTop) + "px";
    board.dataset.metric = metric;
    for (const item of metrics) item.setAttribute("aria-pressed", String(item === button));
    const copy=leaderboard[metric];
    $("leaderTitle").textContent = copy.title;
    $("leaderValue").textContent = copy.value;
    $("leaderNote").textContent = copy.note;
    loadLeaders(true);
  }
  async function loadLeaders(reset = false) {
    const serial = ++boardRequest, key = token, metric = board.dataset.metric;
    if (reset) {
      $("leaderScroll").hidden = $("myPlace").hidden = true;
      $("leaderRows").replaceChildren();
      $("myPlace").replaceChildren();
    }
    const refreshing = !$("leaderScroll").hidden;
    $("leadersRefresh").disabled = true;
    board.setAttribute("aria-busy", "true");
    message(leadersStatus, refreshing ? "" : "Загружаем список…");
    try {
      const data = await request({ a: "leaders", metric, ...(key ? { session: key } : {}) });
      if (serial === boardRequest && key === token) renderBoard(data, metric);
    } catch (err) {
      if (serial !== boardRequest || token !== key) return;
      if (err.message === "session" && key) expired();
      else message(leadersStatus, errorText(err), true);
    } finally {
      if (serial === boardRequest) {
        board.style.minHeight = "";
        $("leadersRefresh").disabled = false;
        board.setAttribute("aria-busy", "false");
      }
    }
  }
  function selectTab(tab) {
    if (tab.disabled||tab.hidden) return;
    if(tab!==accountTab)ownerPanel.close();
    for (const el of tabs) {
      el.setAttribute("aria-selected", String(el === tab));
      el.tabIndex = el === tab ? 0 : -1;
      $(el.getAttribute("aria-controls")).hidden = el !== tab;
    }
    dialog.scrollTop = 0;
    board.style.minHeight = "";
    clearPassword(); clearSecurity(true, true); resetRename(true);
    friends.show(tab===friendsTab);
    if (tab === leadersTab) {
      resetIdentityForm();
      loadLeaders(true);
    } else {
      boardRequest++;
      paintState();
    }
  }
  let freshProfileAt=-Infinity;
  function refreshProfile(){
    const key=token, initial=user, now=performance.now();
    if(!key||!initial||busy||now-freshProfileAt<4500)return;
    freshProfileAt=now;
    request({a:"me", session:key}).then(data=>{
      if(token===key&&user===initial&&!busy&&dialog.open&&mode==="title")setCurrent(data.profile);
    }).catch(err=>{if(token===key&&user===initial&&err.message==="session")expired(key);});
  }
  function open(tab = accountTab, forPlay = false) {
    if ((mode!=="title"&&(mode!=="lobby"||tab!==friendsTab))||launching) return;
    pendingPlay = forPlay;
    if (!user && !token && !busy) setAuthType(false);
    if (user && !busy) message(authStatus, lastHeartbeatError, !!lastHeartbeatError);
    if (!dialog.open) dialog.showModal();
    selectTab(tab);
    if(tab===accountTab)refreshProfile();
    tab.focus({ preventScroll: true });
    if (tab === accountTab && !token && !busy && matchMedia("(pointer:fine)").matches) login.focus();
  }
  function openModes() {
    if (mode!=="title" || busy || launching || modes.open) return;
    if (!user || !token) { open(accountTab,"modes"); return; }
    if (!$("gmOceanArt").childElementCount) {
      $("gmOceanArt").append(reefSpeciesBadge(7),reefSpeciesBadge(9));
      $("gmDuelArt").append(reefSpeciesBadge(0),reefSpeciesBadge(0));
    }
    modes.showModal();
    modes.scrollTop=0;
    $("evolutionBtn").focus({preventScroll:true});
  }
  function resumeModes() {
    if (pendingPlay!=="modes" || !dialog.open || accountTab.getAttribute("aria-selected")!=="true" || !user || !token || mode!=="title") return;
    pendingPlay=false;
    dialog.close();
    openModes();
  }
  async function launchDuel() {
    if (mode!=="title" || busy || launching || !modes.open) return;
    modes.close();
    if (!user || !token) { open(accountTab,"modes"); return; }
    const key=token;
    launching=true; setBusy(false);
    try {
      await onDuel?.(key);
    } catch (err) {
      if (err.message==="session" && token===key) expired(key);
      launching=false;
      if (mode==="title") {
        open(accountTab,"modes");
        message(authStatus, Object.hasOwn(errors,err.message) ? errors[err.message] : "Не удалось найти соперника. Попробуй ещё раз.", true);
      }
    } finally {
      launching=false; setBusy(false);
    }
  }
  async function launch() {
    if (mode !== "title" || busy || launching) return;
    if (modes.open) modes.close();
    if (!user || !token) { open(accountTab, true); return; }
    const key = token;
    if (dialog.open) dialog.close();
    launching = true; setBusy(false);
    try {
      if (!(await onEvolution?.(key))) throw new Error("join");
    } catch (err) {
      if (err.message === "session" && token === key) expired();
      launching = false;
      if (mode === "title") {
        open(accountTab, true);
        message(authStatus, errorText(err, "join"), true);
      }
    } finally {
      launching = false;
      setBusy(false);
    }
  }
  async function logout() {
    if (busy || !token) return;
    const key = token;
    setBusy(true);
    clearSession();
    message(authStatus, "Выходим…");
    try {
      await request({ a: "logout", session: key }, true);
      message(authStatus, "Ты вышел из профиля.");
    } catch (err) {
      if (err.message === "session") message(authStatus, "Ты вышел из профиля.");
      else message(authStatus, "Вход в этой вкладке сброшен. Сервер не подтвердил выход.", true);
    } finally { setBusy(false); }
  }
  function authError(err) {
    const field = ({ invalid_login: login, login_taken: login, invalid_nick: nick, nick_taken: nick,
      invalid_password: password, invalid_login_password: password, auth: password })[err.message];
    if (field instanceof HTMLInputElement) {
      field.setAttribute("aria-invalid", "true");
      if (dialog.open) field.focus({ preventScroll:true });
    }
    message(authStatus, errorText(err), true);
    if (dialog.open) authStatus.scrollIntoView({ block:"nearest" });
  }
  form.addEventListener("submit", async event => {
    event.preventDefault();
    if (busy || token || !dialog.open) return;
    clearInvalid();
    const loginValue = login.value.normalize("NFKC").trim().toLowerCase();
    const nickValue = normalizeNick(nick.value);
    if (!/^[a-zа-яё0-9._-]{3,24}$/u.test(loginValue)) return authError(new Error("invalid_login"));
    if (register && (!validNick(nickValue) || loginValue === nickValue.toLowerCase())) {
      return authError(new Error("invalid_nick"));
    }
    if (!usablePassword(password.value, register ? 12 : 8))
      return authError(new Error(register ? "invalid_password" : "invalid_login_password"));
    setBusy(true);
    message(authStatus, register ? "Создаём профиль…" : "Входим…");
    const pending = request({ a: register ? "register" : "login", login: loginValue, password: password.value,
      ...(register ? { nick: nickValue } : {}) });
    clearPassword();
    try {
      const data = await pending;
      if (!tokenValid(data.session) || !validProfile(data.profile)) throw new Error("service");
      token = data.session;
      const saved = writeToken(token);
      form.reset(); setAuthType(false);
      setCurrent(data.profile);
      message(authStatus, saved ? "" : "Браузер не сохраняет вход. После обновления нужно будет войти снова.", !saved);
      if (dialog.open) {
        dialog.scrollTop = 0;
        $("enterEvolution").disabled = false;
        $("enterEvolution").focus({ preventScroll:true });
      }
    } catch (err) { authError(err); }
    finally { setBusy(false); resumeModes(); }
  });
  titleMenu.addEventListener("change",() => { message(identityStatus); identityControls(); });
  async function savePlayerCard(fields){
    if(busy||!user||!token||!dialog.open)throw Error("session");
    const key=token;
    setBusy(true);
    try{
      const data=await request({a:"setProfile",session:key,...fields});
      if(token!==key||!data.profile?.card||!setCurrent(data.profile))throw Error("service");
      return user.card;
    }catch(error){
      if(token===key&&error.message==="session")expired(key);
      throw error;
    }finally{setBusy(false);}
  }
  async function saveTitle(value) {
    if (busy || !user || !token || !dialog.open) return;
    const key = token;
    setBusy(true);
    message(identityStatus,"Сохраняем подпись…");
    try {
      const data = await request({ a:"setTitle",session:key,title:value });
      if (token !== key) return;
      if (!setCurrent(data.profile) || user.title !== value) throw new Error("service");
      message(identityStatus,value ? "Подпись изменена: " + TITLE_LABELS[value] + "." : "Подпись убрана.");
    } catch (err) {
      if (token !== key) return;
      if (err.message === "session") expired();
      else message(identityStatus,errorText(err),true);
    } finally {
      setBusy(false);
    }
  }
  $("titleControl").addEventListener("submit",event => {
    event.preventDefault();
    if (busy || !user || !canUseTitle(titleMenu.value,user.role,user.playMs,user.fisherUnlocked) || titleMenu.value===user.title) return;
    saveTitle(titleMenu.value);
  });

  function renameControls(){
    newNick.readOnly=busy;
    saveNick.disabled=busy||!user||!token||!rename.open||normalizeNick(newNick.value)===user.nick||!normalizeNick(newNick.value);
  }
  function resetRename(collapse=false){
    if(collapse)rename.open=false;
    newNick.value=user?.nick??"";
    newNick.removeAttribute("aria-invalid");
    message(renameStatus);
    renameControls();
  }
  rename.addEventListener("toggle",()=>{
    if(!rename.open)resetRename();else renameControls();
  });
  newNick.addEventListener("input",()=>{
    newNick.removeAttribute("aria-invalid");
    message(renameStatus);
    renameControls();
  });
  function renameProblem(code){
    const input=["invalid_nick","nick_taken"].includes(code);
    if(input)newNick.setAttribute("aria-invalid","true");
    message(renameStatus,errorText(new Error(code)),true);
    if(input&&dialog.open&&rename.open)newNick.focus({preventScroll:true});
  }
  renameForm.addEventListener("submit",async event=>{
    event.preventDefault();
    if(busy||!user||!token||!dialog.open||!rename.open)return;
    const value=normalizeNick(newNick.value);
    if(value===user.nick)return;
    if(!validNick(value))return renameProblem("invalid_nick");
    const key=token;
    setBusy(true);
    message(renameStatus,"Сохраняем ник…");
    try{
      const data=await request({a:"setNick",session:key,nick:value});
      if(key!==token)return;
      if(data.profile?.nick!==value||!setCurrent(data.profile))throw Error("service");
      newNick.value=user.nick;
      message(renameStatus,"Ник изменён: "+user.nick+".");
    }catch(err){
      if(key!==token)return;
      if(err.message==="session")expired(key);
      else renameProblem(err.message);
    }finally{
      setBusy(false);
    }
  });

  function securityProblem(input, text) {
    message(securityStatus, text, true);
    if (input && dialog.open && security.open) {
      input.setAttribute("aria-invalid", "true");
      input.focus({ preventScroll:true });
    }
  }
  security.addEventListener("toggle", () => {
    if (!security.open) clearSecurity(false, !rotatingFrom);
  });
  for (const input of securityFields) input.addEventListener("input", () => {
    input.removeAttribute("aria-invalid");
    message(securityStatus);
  });
  securityForm.addEventListener("submit", async event => {
    event.preventDefault();
    if (busy || !user || !token || !dialog.open || !security.open) return;
    for (const field of securityFields) field.removeAttribute("aria-invalid");
    if (!usablePassword(currentPassword.value,8)) return securityProblem(currentPassword,"Введи текущий пароль от игры.");
    if (!usablePassword(newPassword.value,12)) return securityProblem(newPassword,errors.invalid_password);
    if (newPassword.value === currentPassword.value) return securityProblem(newPassword,errors.password_same);
    if (repeated.value !== newPassword.value) return securityProblem(repeated,errors.password_repeat);
    const key = token, holder = user.id;
    rotatingFrom = key;
    setBusy(true);
    message(securityStatus,"Меняем пароль…");
    // Keep the action on the current authenticated account. The password
    // fields are immediately cleared; never persist either password.
    const pending = request({ a:"changePassword",session:key,password:currentPassword.value,newPassword:newPassword.value });
    clearSecurity();
    try {
      const data = await pending;
      if (token !== key) return;
      if (!tokenValid(data.session) || data.session === key || !validProfile(data.profile) ||
          data.profile.id !== holder) throw new Error("service");
      token = data.session;
      const saved = writeToken(token);
      if (!saved) writeToken("");
      setCurrent(data.profile);
      const done = saved
        ? "Пароль изменён. Другие входы завершены."
        : "Пароль изменён. Другие входы завершены. После обновления страницы войди снова.";
      message(securityStatus,done);
      if (!dialog.open || !security.open) message(authStatus,done);
    } catch (err) {
      if (token !== key) return;
      if (err.message === "session") { expired(); return; }
      const field = err.message === "auth" ? currentPassword :
        ["invalid_password","password_same"].includes(err.message) ? newPassword : null;
      const warning = err.message === "auth" ? errors.current_password : err.message === "offline"
        ? "Сервер не подтвердил смену. Если вход пропадёт, попробуй войти с новым паролем."
        : errorText(err);
      securityProblem(field,warning);
      if (!dialog.open || !security.open) message(authStatus,warning,true);
    } finally {
      rotatingFrom = "";
      setBusy(false);
      if (securityStatus.hasAttribute("data-error") && dialog.open && security.open)
        securityFields.find(f=>f.getAttribute("aria-invalid")==="true")?.focus({ preventScroll:true });
    }
  });
  $("authSwitch").onclick = () => {
    message(authStatus); setAuthType(!register); dialog.scrollTop = 0;
    if (matchMedia("(pointer:fine)").matches) login.focus();
  };
  $("showPassword").onclick = () => {
    const reveal = password.type === "password";
    password.type = reveal ? "text" : "password";
    $("showPassword").setAttribute("aria-label", reveal ? "Скрыть пароль" : "Показать пароль");
    $("showPassword").setAttribute("aria-pressed", String(reveal));
  };
  $("logoutBtn").onclick = $("forgetAccount").onclick = logout;
  $("retryAccount").onclick = restore;
  modeButton.onclick = openModes;
  $("duelBtn").onclick = launchDuel;
  $("closeModes").onclick = () => modes.close();
  modes.addEventListener("click", e => {
    if (e.target !== modes) return;
    const rect = modes.getBoundingClientRect();
    if (e.clientX < rect.left || e.clientX > rect.right || e.clientY < rect.top || e.clientY > rect.bottom) modes.close();
  });
  $("evolutionBtn").onclick = $("enterEvolution").onclick = launch;
  $("accountBtn").onclick = () => open();
  $("leadersBtn").onclick = () => open(leadersTab);
  $("openLobbyFriends").onclick = () => open(friendsTab);
  $("leadersRefresh").onclick = () => loadLeaders();
  for (const button of metrics) button.onclick = () => selectMetric(button);
  $("editLobbyNick").onclick = () => { dialog.close(); $("profileBtn").click(); };
  $("closeAccount").onclick = () => dialog.close();
  for (const t of tabs) t.onclick = () => selectTab(t);
  dialog.addEventListener("close", () => {
    if (dialog.open) return; // A failed join can reopen the dialog in the same tick.
    boardRequest++; friends.show(false);
    form.reset(); clearPassword(); clearInvalid(); resetIdentityForm(); clearSecurity(true, true); resetRename(true); cardEditor.resetDraft();
    if (!busy && !token && authStatus.textContent !== errors.session) message(authStatus);
  });
  dialog.addEventListener("click", e => {
    if (e.target !== dialog) return;
    const rect = dialog.getBoundingClientRect();
    if (e.clientX < rect.left || e.clientX > rect.right || e.clientY < rect.top || e.clientY > rect.bottom) dialog.close();
  });
  // Capture before the title's fish-selection shortcuts; leave the browser's
  // default input, password manager, Enter, Escape and focus handling intact.
  window.addEventListener("keydown", event => {
    if (modes.open) {
      event.stopImmediatePropagation();
      if (event.key==="ArrowLeft" || event.key==="ArrowRight") {
        event.preventDefault();
        $(event.key==="ArrowLeft"?"evolutionBtn":"duelBtn").focus();
      }
      return;
    }
    if (!dialog.open) return;
    event.stopImmediatePropagation();
    if (!["ArrowLeft","ArrowRight","Home","End"].includes(event.key)) return;
    if (tabs.includes(event.target)) {
      event.preventDefault();
      const visible=tabs.filter(el=>!el.hidden),i=visible.indexOf(event.target),step=event.key==="ArrowLeft"?-1:1;
      const next=event.key==="Home"?visible[0]:event.key==="End"?visible.at(-1):visible[(i+step+visible.length)%visible.length];
      if (!next.disabled) { selectTab(next); next.focus(); }
    } else if (metrics.includes(event.target)) {
      event.preventDefault();
      const i=metrics.indexOf(event.target), step=event.key==="ArrowLeft"?-1:1;
      const next=event.key==="Home"?metrics[0]:event.key==="End"?metrics.at(-1)
        :metrics[(i+step+metrics.length)%metrics.length];
      selectMetric(next); next.focus();
    }
  }, true);
  setAuthType(false);
  paintState();
  if (token) restore();
  return {
    setView, setCurrent, updateEvolution, recordDuelWin, recordCombatResult:recordDuelWin, expired, session: () => token,
    show: () => open(), showFriends: () => open(friendsTab), current: () => user && { ...user }
  };
}
