const WAIT = 5_000;

export function makeExitCountdown({ canExit, onExit }) {
  const trigger = document.getElementById("menu");
  const dialog = document.createElement("dialog");
  dialog.id = "evoExit";
  dialog.className = "reef-dialog";
  dialog.setAttribute("aria-labelledby", "evoExitTitle");
  dialog.setAttribute("aria-describedby", "evoExitHelp");
  dialog.innerHTML = `
    <div class="exit-kicker"><svg class="icon" aria-hidden="true"><use href="#oceanMark"/></svg>Эволюция</div>
    <h2 id="evoExitTitle">Выход из океана</h2>
    <p id="evoExitHelp">Через 5 секунд ты вернёшься в главное меню. Накопленный XP сохранится.</p>
    <div class="exit-dial" role="timer" aria-label="До выхода">
      <svg viewBox="0 0 110 110" aria-hidden="true">
        <circle class="exit-track" cx="55" cy="55" r="49" pathLength="100"/>
        <circle class="exit-arc" cx="55" cy="55" r="49" pathLength="100"/>
      </svg>
      <span class="exit-count"><strong id="evoExitSecond">5</strong><small>с</small></span>
    </div>
    <button class="action primary" id="evoExitCancel" type="button" autofocus>Отменить выход</button>`;
  document.body.append(dialog);
  const second = dialog.querySelector("#evoExitSecond");
  const arc = dialog.querySelector(".exit-arc");
  const cancel = dialog.querySelector("#evoExitCancel");
  let pending = null, timer = 0, animation;

  function dismiss(restoreFocus = false) {
    // A delayed tick must never leave a newer visit or dispatch exit twice.
    if (!pending) return;
    pending = null;
    clearTimeout(timer);
    animation?.cancel();
    animation = undefined;
    trigger.disabled = false;
    if (dialog.open) dialog.close();
    if (restoreFocus) trigger.focus({ preventScroll: true });
  }

  function update(job) {
    if (job !== pending) return;
    if (!dialog.open || !canExit()) { dismiss(); return; }
    const left = job.until - performance.now();
    if (left <= 0) {
      dismiss();
      onExit();
      return;
    }
    const n = Math.ceil(left / 1000);
    if (second.textContent !== String(n)) second.textContent = String(n);
    timer = setTimeout(() => update(job), Math.ceil(left - (n - 1) * 1000));
  }

  function start() {
    if (pending || dialog.open || !canExit()) return;
    dialog.showModal();
    trigger.disabled = true;
    const job = pending = { until: performance.now() + WAIT };
    if (!matchMedia("(prefers-reduced-motion: reduce)").matches) {
      animation = arc.animate?.([{ strokeDashoffset: 0 }, { strokeDashoffset: 100 }],
        { duration: WAIT, fill: "forwards" });
    }
    update(job);
  }

  cancel.addEventListener("click", () => dismiss(true));
  dialog.addEventListener("cancel", event => { event.preventDefault(); dismiss(true); });
  dialog.addEventListener("close", () => { if (!dialog.open) dismiss(); });
  // Keep Escape and other shortcuts inside the modal. Escape's browser
  // default still fires 'cancel', so it won't resume the dive behind it.
  dialog.addEventListener("keydown", event => event.stopPropagation());
  return { start, dismiss };
}
