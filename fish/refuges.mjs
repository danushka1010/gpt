// Low coral refuges along the shelf. Small holes follow the real seabed;
// each stone has a matching capsule path for the actor wall solver.
const sites=[
  [-11.5,-24.5,.61],[9.3,-32,-.48],[14.6,-4.9,.7],[-11.7,8.6,-.84],
  [21.6,16,.34],[-22.9,28.6,.57],[-17.4,-43.1,-.73],[40.8,-36.7,1.09],
  [-49.4,36.1,.38],[57.6,-46.3,-.82],
];
const clamp=(v,a=0,b=1)=>Math.min(b,Math.max(a,v));
export function makeRefuges({Batch,ground,solid,commit,decorate}){
  const places=[];
  for(const [id,[cx,cz,yaw]] of sites.entries()){
    const c=Math.cos(yaw),s=Math.sin(yaw);
    const floor=ground(cx,cz), samples=[];
    for(let j=-2;j<=2;j++)for(let i=-2;i<=2;i++)samples.push(ground(cx+i*.8,cz+j*.8));
    if(floor> -5||floor< -25||Math.max(...samples)-Math.min(...samples)>1.37)continue;
    const model=new Batch();
    // A little more shoulder and head room; the visible rock lip and its
    // capsules widen together, so a clean approach needs no forced braking.
    const scale=.90+.15*Math.sin(id*2.46+.7), span=1.80*scale;
    const approach=Math.max(ground(cx+s*3.2,cz+c*3.2),ground(cx-s*3.2,cz-c*3.2));
    const lift=Math.max(2.09*scale,1.61+clamp(approach-floor,0,.81));
    const tint=[.83+.08*Math.sin(id),.90+.05*Math.sin(id+.9),.87];
    for(let row=0;row<2;row++){
      const at=(row-.5)*1.29;
      let prev=-1,last=null;
      const rings=31,sides=16;
      for(let k=0;k<=rings;k++){
        const a=k*Math.PI/rings, co=Math.cos(a),si=Math.sin(a);
        const stagger=.15*Math.sin(3*a+id+row);
        const u=span*co*(1+.047*Math.sin(a*9+id)),w=at+stagger;
        const X=cx+c*u+s*w,Z=cz-s*u+c*w;
        const bed=ground(X,Z),Y=floor+(.08+lift*si)+.33*(bed-floor)*(1-si);
        const r=(.44+.09*Math.sin(5*a+id+row)+.04*Math.cos(9*a-row))*scale;
        const start=model.p.length/3;
        for(let j=0;j<sides;j++){
          const t=j*Math.PI*2/sides,n=Math.cos(t),z=Math.sin(t);
          const rough=1+.095*Math.sin(5*t+11*a+id)+.065*Math.cos(8*t-16*a);
          const nx=c*co*n+s*z,ny=si*n,nz=-s*co*n+c*z;
          const x=X+nx*r*rough,y=Y+ny*r*rough*.91,zz=Z+nz*r*rough*1.16;
          model.add(x,y,zz,nx,ny,nz,tint,.84+.18*Math.cos(t+7*a+row),1,.69+.25*clamp(ny));
        }
        if(prev>=0)model.join(prev,start,sides);
        const P=[X,Y,Z];
        if(last)solid(last,P,r*.94);
        prev=start;last=P;
      }
    }
    for(const side of [-1,1]){
      const x=cx+c*(span+.17)*side+s*.08,z=cz-s*(span+.17)*side+c*.08;
      decorate?.(model,x,ground(x,z),z,scale,id+side);
    }
    commit(model,"Риф-укрытие");
    places.push({x:cx,z:cz,y:floor+.78*scale,c,s,scale});
  }
  function at(x,y,z){
    for(const p of places){
      const dx=x-p.x,dz=z-p.z;
      const width=Math.abs(dx*p.c-dz*p.s),depth=Math.abs(dx*p.s+dz*p.c);
      if(width<.96*p.scale&&depth<1.21&&y>p.y-.34&&y<p.y+.81)return p;
    }
    return null;
  }
  function closest(x,y,z,radius=4){
    let best,b=radius*radius;
    for(const p of places){
      const d=(p.x-x)**2+(p.y-y)**2*1.43+(p.z-z)**2;
      if(d<b){b=d;best=p;}
    }
    return best??null;
  }
  return {at,closest,locations:places};
}
