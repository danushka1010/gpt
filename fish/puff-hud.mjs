// Only created once; its text is updated on the existing HUD cadence.
export function makePuffHud(parent,onActivate){
  const button=document.createElement("button"),style=document.createElement("style");
  style.textContent=`
    .reef-puff[hidden]{display:none}
    .reef-puff{position:absolute;z-index:2;bottom:calc(max(env(safe-area-inset-bottom),var(--hud-v,16px)) + 105px);right:max(env(safe-area-inset-right),var(--hud-h,16px));
      display:flex;align-items:center;gap:7px;border:1px solid #a4e3c689;border-radius:12px;background:#082c38eb;color:#dcffec;padding:7px 10px;
      font:650 12px/1.2 system-ui,sans-serif;pointer-events:auto;white-space:nowrap;box-shadow:0 3px 10px #00191455}
    .reef-puff svg{width:16px;height:16px;stroke:currentColor;stroke-width:1.3;fill:none}
    .reef-puff kbd{color:#c7e4e4;font:600 11px/1 system-ui,sans-serif;padding:2px 4px;border:1px solid #a7c5cb77;border-radius:4px}
    .reef-puff[data-mode=active]{background:#124837e9;color:#b9ffd5;border-color:#88d697}
    .reef-puff[data-mode=wait]{color:#afc8cc;border-color:#567980;opacity:.9}
    .reef-puff:focus-visible{outline:2px solid #c8ffe5;outline-offset:3px}
    @media(pointer:coarse){.reef-puff{top:calc(max(env(safe-area-inset-top),var(--hud-v,14px)) + 114px);bottom:auto}.reef-puff kbd{display:none}}
    @media(pointer:fine) and (max-height:500px){.reef-puff{bottom:calc(max(env(safe-area-inset-bottom),var(--hud-v,12px)) + 85px);padding:5px 8px}}
  `;
  document.head.append(style);
  button.type="button";button.className="reef-puff";button.hidden=true;
  button.title="Надуться: меньше урона от укусов, но ниже скорость";
  button.setAttribute("aria-keyshortcuts","G");
  button.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 1.5v3m0 15v3M1.5 12h3m15 0h3M4.6 4.6l2.1 2.1m10.6 10.6 2.1 2.1m0-14.8-2.1 2.1M6.7 17.3l-2.1 2.1"/><circle cx="12" cy="12" r="7.1"/></svg><kbd>G</kbd><span>Надуться</span>';
  const text=button.lastElementChild;
  button.addEventListener("pointerdown",e=>e.stopPropagation());
  button.addEventListener("click",e=>{e.stopPropagation();e.preventDefault();onActivate();});
  parent.append(button);
  return (shown,amount,wait)=>{
    if(button.hidden===shown)button.hidden=!shown;
    if(!shown)return;
    const mode=amount>.025?"active":wait>0?"wait":"ready", label=mode==="active"?"Защита":mode==="wait"?"Перезарядка "+Math.ceil(wait)+" с":"Надуться";
    if(button.dataset.mode!==mode)button.dataset.mode=mode;
    if(text.textContent!==label)text.textContent=label;
  };
}
