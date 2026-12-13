// Species caps refer to the actual, playable life pool, not a percentage.
export const SPECIES_HP = Object.freeze([
  55, 65, 72, 60, 160, 112, 96, 50, 220, 300, 125, 140, 78, 68, 260
  // clown, blue tang, lionfish, idol, reef shark, ray, parrotfish, boxfish,
  // mako, whale shark, sailfish, electric eel, piranha, porcupinefish, wild great white
]);
export const HIDE_HP = 100;
export function maxHealthFor(species) {
  return Number.isInteger(species) ? SPECIES_HP[species] ?? 100 : 100;
}
export function healthFraction(hp,max) {
  return Math.max(0,Math.min(1,hp/max));
}
// Fit the existing relay's seven-bit field. Only a full life reports 100,
// and a fish with a positive fraction must never register as dead.
export function wireHealth(hp,max) {
  if (hp <= 0) return 0;
  if (hp >= max) return 100;
  return Math.min(99,Math.max(1,Math.round(100*healthFraction(hp,max))));
}
export function transferHealth(hp,from,to) {
  return healthFraction(hp,maxHealthFor(from))*maxHealthFor(to);
}
