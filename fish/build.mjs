// Increment for every shipped Reef build: this is the room version, not a URL cache key.
export const REEF_BUILD=32;
const CODE=/^[23456789ABCDEFGHJKMNPQRSTUVWXYZ]{8}$/;
export const formatInvite=code=>"F"+REEF_BUILD+"-"+code;
export const versionMessage="Версии игры не совпадают. Оба откройте свежую страницу (Ctrl+F5), затем создайте новое лобби.";
export function readInvite(value){
  const latin="QWERTYUIOPASDFGHJKLZXCVBNM",russian="ЙЦУКЕНГШЩЗФЫВАПРОЛДЯЧСМИТЬ";
  const raw=String(value??"").toUpperCase().replace(/[ЙЦУКЕНГШЩЗФЫВАПРОЛДЯЧСМИТЬ]/g,
    ch=>latin[russian.indexOf(ch)]).replace(/[\s\u2010-\u2015\u2212-]/g,"");
  if(CODE.test(raw))return {code:raw};
  const tagged=/^F(\d{0,4})(.{8})$/.exec(raw);
  if(!tagged||!CODE.test(tagged[2]))return {error:"code"};
  return tagged[1]===String(REEF_BUILD)?{code:tagged[2]}:{error:"version"};
}
