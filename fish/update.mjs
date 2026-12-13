import { REEF_BUILD } from "./build.mjs?v=34";

// The version of the running game, not the bookmark's ?v=, determines compatibility.
const root = new URL("./", import.meta.url);
const notice = document.getElementById("releaseNotice");
const link = document.getElementById("releaseLink");
const hint = document.getElementById("releaseHint");
let checking = false;
let announced = 0;

function showRelease(latest) {
  if (!Number.isSafeInteger(latest) || latest < 1 || latest > 9999) return;
  const next = latest > REEF_BUILD ? latest : 0;
  if (next === announced) return;
  announced = next;
  if (next) {
    // Never accept a navigation target from a manifest or the current query string.
    const url = new URL(root);
    url.searchParams.set("v", String(next));
    url.searchParams.set("refresh", String(Date.now()));
    link.href = url.href;
    link.setAttribute("aria-label", "Обновить игру до версии " + next);
    document.getElementById("releaseText").textContent = "Доступна версия " + next;
  } else {
    link.removeAttribute("href");
  }
  document.body.toggleAttribute("data-update", Boolean(next));
  notice.hidden = hint.hidden = !next;
}

async function checkRelease() {
  if (checking || document.hidden) return;
  checking = true;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 7000);
  try {
    const manifest = new URL("release.json", root);
    manifest.searchParams.set("t", String(Date.now()));
    const response = await fetch(manifest, {
      mode: "same-origin", credentials: "omit", cache: "no-store",
      redirect: "error", signal: controller.signal
    });
    if (response.ok) showRelease((await response.json())?.latest);
  } catch {
    // Offline, timeout, or a partial deploy: leave the last verified state alone.
  } finally {
    clearTimeout(timeout);
    checking = false;
  }
}

if (root.origin === location.origin && /^https?:$/.test(root.protocol)) {
  checkRelease();
  window.addEventListener("focus", checkRelease);
  window.addEventListener("online", checkRelease);
  window.addEventListener("pageshow", event => { if (event.persisted) checkRelease(); });
  document.addEventListener("visibilitychange", checkRelease);
  setInterval(checkRelease, 60000);
}
