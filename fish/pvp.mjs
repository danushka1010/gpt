import {npcHurtSource} from "./npc-damage-fx.mjs?v=39";


// Presentation helpers for Evolution. Health, protection, payout and death
// always come from the authenticated relay, never from the client's model.
export const avatarId=id=>typeof id==="string"&&/^[0-9a-f]{16}$/.test(id);
const metric=(value,max)=>Number.isSafeInteger(value)&&value>=0&&value<=max;
const clock=n=>Number.isSafeInteger(n)&&n>=0;
export function healthOf(row){
  return metric(row?.maxHp,500)&&row.maxHp>0&&metric(row.hp,row.maxHp)?row.hp:null;
}
export function strikeAck(hit){
  if(!hit||!avatarId(hit.target)||!metric(hit.damage,500)||hit.damage===0||!clock(hit.at))return null;
  return {target:hit.target,damage:hit.damage,killed:hit.killed===true,swallowed:hit.killed===true&&hit.swallowed===true,at:hit.at};
}
export function hurtEvent(hurt){
  if(!hurt||!metric(hurt.damage,500)||hurt.damage===0||!clock(hurt.at))return null;
  const npc=npcHurtSource(hurt);
  if(!npc&&!avatarId(hurt.by))return null;
  return {...(npc??{by:hurt.by}),damage:hurt.damage,death:hurt.death===true,
    swallowed:!npc&&hurt.death===true&&hurt.swallowed===true,
    at:hurt.at,respawnAt:clock(hurt.respawnAt)?hurt.respawnAt:0};
}
export function untilLocal(at,serverNow,seen,cap=3600){
  if(!clock(at)||!clock(serverNow))return 0;
  return seen+Math.max(0,Math.min(cap,at-serverNow));
}
// The player target is the visible trunk, not tip of a tail, wing or bill.
// Use a tight, yaw-relative contact pad; state and damage remain server-side.
export const TRUNK_WIDTH=[.105,.095,.135,.100,.081,.143,.139,.168,.097,.098,.093,.047,.106,.19];
export const hitRadius=(length,self)=>Math.max(.085,Math.min(.29,.06+.059*length+.057*self));
export const hitKey=event=>event.kind?event.kind+":"+event.source+":"+event.at:event.by+":"+event.at;

