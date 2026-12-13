// Short, close-contact animation for the public ocean. Distances are metres
// after mesh + growth scale. Gameplay authority still belongs to the relay.
export const STRIKE_TIME=.475, RELEASE_AT=.738, SWALLOW_TIME=.865;
export const EEL=11;
export const clampFeed=(x,a=0,b=1)=>Math.min(b,Math.max(a,x));
export function easeFeed(a,b,x){
  const k=clampFeed((x-a)/(b-a));
  return k*k*(3-2*k);
}
export const strokeReach=length=>clampFeed(.94*length+.155,.26,1.18);
export const preyRadius=(length,huntLength)=>clampFeed(.24*length+.034*huntLength+.026,.055,.253);

export function strikeGape(age,contactAge){
  // Open on approach. Hold the prey in the jaw while the server confirms
  // the first claim. Returning from an unsuccessful bite settles softly.
  if(contactAge!==undefined)
    return .90-.57*easeFeed(0,.108,contactAge);
  return .83*easeFeed(.034,.126,age);
}
export function swallowGape(t){
  // The lower jaw closes once, loosens to place the prey, then closes on
  // the tail. The last subtle throat pulse completes the swallow.
  return .36+.53*(1-easeFeed(0,.116,t))
    +.27*(easeFeed(.234,.312,t)-easeFeed(.312,.396,t))
    +.36*(easeFeed(.44,.52,t)-easeFeed(.533,.665,t))
    -.36*easeFeed(.585,.739,t)+.13*(easeFeed(.725,.794,t)-easeFeed(.794,.865,t));
}
export function throatPose(t){return easeFeed(.60,.74,t)-easeFeed(.75,.86,t);}
