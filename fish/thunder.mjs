// Rumbling thunder with pressure, several staggered echoes, and no media
// download. A storm reuses the same short buffer with fractional rate.
export function thunderWave(rate=27000,seconds=4.75){
  const signal=new Float32Array(Math.ceil(rate*seconds));
  let random=0x71af43d9, low=0,mid=0,sub=0;
  const arrivals=[[0,1,7.2],[.31,.61,4.6],[.78,.81,3],[1.33,.29,2.3],[1.91,.36,1.63],[2.66,.19,1.64]];
  // Build the eco envelope once per ~120 samples and interpolate it.
  const block=120, env=[];
  for(let i=0;i<=signal.length+block;i+=block){
    const t=i/rate;
    let rumble=0;
    for(const [arrival,amp,decay] of arrivals){
      const age=t-arrival;
      if(age>=0)rumble+=amp*(1-Math.exp(-age*45))*Math.exp(-age*decay);
    }
    env.push(rumble);
  }
  const alpha=(hz)=>1-Math.exp(-2*Math.PI*hz/rate);
  const a=alpha(338),b=alpha(77),c=alpha(28);
  for(let i=0;i<signal.length;i++){
    random=(Math.imul(random,1664525)+1013904223)>>>0;
    const n=random/2147483648-1,t=i/rate,pos=i/block,k=pos|0;
    low+=a*(n-low);mid+=b*(n-mid);sub+=c*(n-sub);
    const echo=env[k]+(env[k+1]-env[k])*(pos-k);
    const snap=(n-low)*.30*Math.min(t/.006,1)*Math.exp(-t*17);
    const rumble=echo*(low*.67+mid*1.64+sub*.93);
    signal[i]=Math.tanh(snap+rumble)*(1-((i/signal.length)**6));
  }
  return signal;
}
export function makeThunderAudio({context,isAudible,isSubmerged}){
  let buffer=null,owner=null,lastClock=-Infinity,played=0;
  function strike(event={}){
    const ctx=context();
    if(!ctx||ctx.state!=="running"||!isAudible()||ctx.currentTime-lastClock<1.5)return;
    const distance=Math.min(1250,Math.max(12,Number(event.distance)||85));
    const energy=Math.min(1.35,Math.max(.20,Number(event.energy)||.75));
    lastClock=ctx.currentTime;
    // Delay sound instead of aligning it to the visual flash. Playback
    // still observes mute state if the player disabled sound while waiting.
    setTimeout(()=>{
      if(!isAudible()||ctx.state!=="running")return;
      if(!buffer||ctx!==owner){
        const rate=27000,samples=thunderWave(rate);
        buffer=ctx.createBuffer(1,samples.length,rate);buffer.copyToChannel(samples,0);owner=ctx;
      }
      const src=ctx.createBufferSource(),filter=ctx.createBiquadFilter(),gen=ctx.createGain();
      src.buffer=buffer;src.playbackRate.value=.87+.17*energy;
      filter.type="lowpass";filter.frequency.value=isSubmerged()?175:Math.max(380,2250-distance*4.2);
      const wet=isSubmerged();
      gen.gain.value=(wet?.47:.64)*(.70+.3*energy)/(1+distance*.0038);
      src.connect(filter);filter.connect(gen);gen.connect(ctx.destination);src.start();played++;
    },Math.max(130,distance*1000/343));
  }
  return {strike,get played(){return played;}};
}
