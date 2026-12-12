// Sprint energy is simulation time, not render frames. Coasting, holding the
// key without paddling, and being in the air do not spend the supply.
export function makeEnergy(){
  const full=100, usePerSecond=7.5, recoverPerSecond=10.5, settle=1.2, rearm=12;
  let amount=full,rest=settle,spent=false,boosting=false,locked=false,released=true;
  function reset(){amount=full;rest=settle;spent=boosting=locked=false;released=true;}
  function step(dt,request,swimming){
    dt=Math.max(0,dt);
    if(!request)released=true;
    if(locked&&released&&amount>=rearm)locked=false;
    boosting=!!(request&&swimming&&!locked&&amount>0);
    if(boosting){
      amount=Math.max(0,amount-usePerSecond*dt);rest=0;spent=true;
      if(!amount){locked=true;released=false;}
    }else{
      const before=rest;rest+=dt;
      const recover=Math.max(0,rest-settle)-Math.max(0,before-settle);
      amount=Math.min(full,amount+recover*recoverPerSecond);
      if(amount===full){rest=settle;spent=false;}
    }
    return boosting;
  }
  return {step,reset,get amount(){return amount;},get boosting(){return boosting;},
    get recharging(){return spent&&!boosting&&rest>=settle&&amount<full;}};
}
