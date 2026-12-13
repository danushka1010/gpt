// Shared, continuous pressure response for both offline and online swimmers.
export const PORCUPINE=13, PUFF_DURATION=3200, PUFF_COOLDOWN=10000, PUFF_SPEED=.58, PUFF_ARMOR=.55;
const unit=x=>Math.max(0,Math.min(1,x)),smooth=x=>{const a=unit(x);return a*a*(3-2*a);};
export function puffEnvelope(elapsedSeconds){
  if(!Number.isFinite(elapsedSeconds)||elapsedSeconds<=0||elapsedSeconds>=PUFF_DURATION*.001)return 0;
  return smooth(elapsedSeconds/.36)*(1-smooth((elapsedSeconds-2.6)/.60));
}
export const puffSpeed=amount=>1-(1-PUFF_SPEED)*unit(amount);
export const puffDamage=(damage,amount)=>damage*(1-(1-PUFF_ARMOR)*unit(amount));
export const puffWire=amount=>Math.round(15*unit(Number(amount)||0));
