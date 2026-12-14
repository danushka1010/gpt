export const DUEL_ENDPOINT="https://stone-cradle-lobbies.zestytern16384.chatgpt.site/api/reef/duel";
const headers={"Content-Type":"text/plain;charset=UTF-8"};
export const duelBody=(data,ticket)=>({...data,duelVersion:1,ticket});
export const duelTicket=()=>crypto.randomUUID().replaceAll("-","");
export function duelDepart(session,ticket,a="leave"){
  if(!session||!ticket)return;
  return fetch(DUEL_ENDPOINT,{method:"POST",credentials:"omit",redirect:"error",keepalive:true,
    referrerPolicy:"no-referrer",headers,body:JSON.stringify(duelBody({a,session,build:44},ticket))}).then(r=>r.ok,()=>false);
}
const pause=(ms,signal)=>new Promise((resolve,reject)=>{
  if(signal.aborted){reject(signal.reason);return;}
  const cancel=()=>{clearTimeout(id);reject(signal.reason);};
  const id=setTimeout(()=>{signal.removeEventListener("abort",cancel);resolve();},ms);
  signal.addEventListener("abort",cancel,{once:true});
});
export async function findDuel(session,ticket,signal){
  const cutoff=performance.now()+120000;
  let missed=0;
  while(performance.now()<cutoff){
    try{
      const reply=await fetch(DUEL_ENDPOINT,{method:"POST",credentials:"omit",cache:"no-store",redirect:"error",
        referrerPolicy:"no-referrer",headers,signal:AbortSignal.any([signal,AbortSignal.timeout(6000)]),
        body:JSON.stringify(duelBody({a:"search",session,build:44},ticket))});
      const data=await reply.json();
      if(!reply.ok){
        const known=["session","replaced","version"];
        throw Error(known.includes(data?.error)?data.error:"network");
      }
      if(data.waiting!==true){
        if(data?.duel?.phase==="result")throw Error("cancelled");
        if(!data?.duel||!data?.me?.visit)throw Error("network");
        return data;
      }
      missed=0;
    }catch(err){
      if(signal.aborted||["session","replaced","version","cancelled"].includes(err.message)||++missed>=4)throw err;
    }
    await pause(missed?1000:650,signal);
  }
  throw Error("wait");
}
