// Soft sand on a cay. Refine only the *touched* triangles, not the ocean.
// Unpressed cells stay in the streamed shelf batch. The fine surface replaces
// its two parent triangles (no z-fighting, painted-on decals or extra shaders).
const SIDE=16, N=28, STRIDE=N+1, SUB=12, W=SUB+1, SAMPLES=W*W;
const STEP=SIDE/N, H=STEP/SUB, INDICES=6*SUB*SUB;
const clamp=(x,a,b)=>Math.max(a,Math.min(x,b));
function fade(a,b,x){const f=clamp((x-a)/(b-a),0,1);return f*f*(3-2*f);}
function tileKey(i,j){return i+j*4194304;}
// Each parent quad has the same diagonal as the global height sampler.
function tri(a,k,n,x,z,stride=1){
  if(x+z<=1)return a[k]+x*(a[k+stride]-a[k])+z*(a[k+n]-a[k]);
  const b=a[k+n+stride];
  return b+(1-x)*(a[k+n]-b)+(1-z)*(a[k+stride]-b);
}

export function makeBeachSand(T){
  const beds=new Map(), temporary=new Map(), history=new Map(), tracks=new Map();
  const owners=new WeakMap(), dirty=new Set();
  let time=0;
  // Contact shade is temporary and follows the two swimmers. The actual
  // impression and its rims remain after they jump back into the water.
  const uniforms={uTrunkA:{value:new T.Vector4()},uPressA:{value:new T.Vector3()},
    uTrunkB:{value:new T.Vector4()},uPressB:{value:new T.Vector3()}};
  function contact(id,trunk,press){
    const v=tracks.get(id);
    if(!v||time-v.at>=.23){press.value.z=0;return;}
    trunk.value.set(v.x,v.z,Math.sin(v.yaw),Math.cos(v.yaw));
    press.value.set(1/Math.max(.078,.735*v.l),1/Math.max(.064,.71*v.w),.52*(1-fade(.075,.23,time-v.at)));
  }
  function bind(mesh,i,j,test=false){
    const pos=mesh.geometry.attributes.position.array;
    let land=false;
    for(let k=1;k<STRIDE*STRIDE*3;k+=3)if(pos[k]>0){land=true;break;}
    if(!land)return;
    const key=tileKey(i,j),map=test?temporary:beds, saved=test?null:history.get(key);
    const tile={x:i*SIDE,z:j*SIDE,key,mesh,map,cells:saved||new Map(),changes:new Set(),
      refined:null,capacity:0,base:null};
    map.set(key,tile);owners.set(mesh,tile);
    if(saved){
      history.delete(key);
      for(const cell of saved.values())tile.changes.add(cell);
      dirty.add(tile);
    }
  }
  function restore(tile){
    const {mesh,refined,base}=tile;
    if(refined){mesh.remove(refined);refined.geometry.dispose();}
    if(base){mesh.geometry.index.array.set(base);mesh.geometry.index.needsUpdate=true;}
    tile.refined=tile.base=null;tile.capacity=0;tile.changes.clear();
    dirty.delete(tile);
  }
  function unbind(mesh,erase=false){
    const t=owners.get(mesh);if(!t)return;
    restore(t);owners.delete(mesh);t.map.delete(t.key);
    if(erase)tracks.clear();
    // Reloaded natural islands keep their tracks. Only compact scalar grids
    // survive unloading, never old THREE meshes or their parent geometry.
    if(!erase&&t.map===beds&&t.cells.size){
      history.set(t.key,t.cells);
      if(history.size>10)history.delete(history.keys().next().value);
    }
  }
  function clear(){
    for(const map of [beds,temporary])for(const t of map.values()){
      restore(t);t.cells.clear();
    }
    history.clear();tracks.clear();
    uniforms.uPressA.value.z=uniforms.uPressB.value.z=0;
  }
  function tileDelta(t,x,z){
    if(!t||!t.cells.size)return 0;
    const u=(x-t.x)/STEP,v=(z-t.z)/STEP,i=Math.min(N-1,u|0),j=Math.min(N-1,v|0);
    const c=t.cells.get(i+j*N);if(!c)return 0;
    const a=SUB*(u-i),b=SUB*(v-j),k=Math.min(SUB-1,a|0),l=Math.min(SUB-1,b|0);
    return tri(c.d,k+l*W,W,a-k,b-l);
  }
  function baseY(t,x,z){
    const u=(x-t.x)/STEP,v=(z-t.z)/STEP,i=Math.min(N-1,u|0),j=Math.min(N-1,v|0);
    return tri(t.mesh.geometry.attributes.position.array,3*(i+j*STRIDE)+1,3*STRIDE,u-i,v-j,3);
  }
  function delta(x,z){
    const id=tileKey(Math.floor(x/SIDE),Math.floor(z/SIDE));
    const dry=beds.get(id),test=temporary.get(id);
    if(!dry||!test)return tileDelta(dry||test,x,z);
    // A summoned sandbar can meet a natural one. Follow the actual top
    // surface at the point of contact, even within their shared 16 m tile.
    const a=baseY(dry,x,z),b=baseY(test,x,z);
    return Math.max(a+tileDelta(dry,x,z),b+tileDelta(test,x,z))-Math.max(a,b);
  }

  // A thick trunk presses a shallow, flattened trough. Sand is squeezed up
  // just outside it. New passes cut old rims; resting does not drill a hole.
  function stamp(x,z,yaw,length,width,impact){
    const sn=Math.sin(yaw),cs=Math.cos(yaw);
    const a=Math.max(.093,length*.542),b=Math.max(.078,width*.590);
    const rx=1.49*(Math.abs(sn)*a+Math.abs(cs)*b)+.001;
    const rz=1.49*(Math.abs(cs)*a+Math.abs(sn)*b)+.001;
    const depth=Math.min(.255,(.003+width*.080+length*.0055)*(.46+.54*impact));
    for(let tz=Math.floor((z-rz)/SIDE);tz<=Math.floor((z+rz)/SIDE);tz++){
      for(let tx=Math.floor((x-rx)/SIDE);tx<=Math.floor((x+rx)/SIDE);tx++){
        const id=tileKey(tx,tz),natural=beds.get(id),test=temporary.get(id);
        for(let t=natural||test;t;t=t===natural?test:null){
        const pos=t.mesh.geometry.attributes.position.array;
        const l=Math.max(0,Math.floor((x-rx-t.x)/STEP)),r=Math.min(N-1,Math.floor((x+rx-t.x)/STEP));
        const f=Math.max(0,Math.floor((z-rz-t.z)/STEP)),h=Math.min(N-1,Math.floor((z+rz-t.z)/STEP));
        for(let j=f;j<=h;j++)for(let i=l;i<=r;i++){
          const k=i+j*N,p=3*(i+j*STRIDE)+1;
          if(Math.max(pos[p],pos[p+3],pos[p+3*STRIDE],pos[p+3*STRIDE+3])<=0)continue;
          const X=t.x+i*STEP-x,Z=t.z+j*STEP-z;
          if(Math.abs((X+STEP*.5)*cs-(Z+STEP*.5)*sn)>b*1.49+STEP*.71)continue;
          let cell=t.cells.get(k),changed=false;
          for(let v=0;v<=SUB;v++)for(let u=0;u<=SUB;u++){
            const dx=X+u*H,dz=Z+v*H;
            const s=(dx*sn+dz*cs)/a;
            if(Math.abs(s)>1.35)continue;
            const cross=(dx*cs-dz*sn)/(b*(1+.105*s));
            const q=s*s*(.67+.33*s*s)+cross*cross;
            if(q>1.68)continue;
            const y=tri(pos,p,3*STRIDE,u/SUB,v/SUB,3);
            if(y<=0)continue; // above mean tide only; the seabed stays intact
            if(natural&&test&&y+depth<baseY(t===natural?test:natural,dx+x,dz+z))continue;
            const bowl=(1-.30*q)*(1-fade(.33,1.02,q));
            const rim=fade(.77,1.16,q)*(1-fade(1.16,1.68,q));
            const shake=1+.115*Math.sin((dx+x)*32.74+(dz+z)*14.43)+.079*Math.cos((dz+z)*42.23-(dx+x)*8.17);
            const d=depth*fade(0,.168,y)*(.185*rim*shake-bowl);
            if(Math.abs(d)<.000015)continue;
            if(!cell){
              cell={i,j,d:new Float32Array(SAMPLES),slot:t.cells.size};
              t.cells.set(k,cell);
            }
            const m=u+v*W,old=cell.d[m];
            if(d<0?d<old-.00001:old>=0&&d>old+.00001){
              cell.d[m]=d;changed=true;
            }
          }
          if(changed){t.changes.add(cell);dirty.add(t);}
        }
        }
      }
    }
  }

  function press(x,z,yaw,length,width,impact=1,source=0){
    if(!Number.isFinite(x+z+yaw+length+width+impact)||!(width>0&&length>0))return 0;
    length=Math.min(24,length);width=Math.min(8,width);impact=clamp(impact,0,1.45);
    const last=tracks.get(source);
    if(last&&time-last.at<.56&&Math.abs(last.w-width)<.01&&Math.abs(last.l-length)<.01){
      const d=Math.hypot(x-last.x,z-last.z),da=Math.atan2(Math.sin(yaw-last.yaw),Math.cos(yaw-last.yaw));
      const move=d+Math.abs(da)*length*.48;
      // Limit writes independent of frame rate; a renewed impact may deepen a print.
      if(move<Math.max(.013,width*.056)&&impact<=last.impact+.032){
        last.at=time;return delta(x,z);
      }
      if(d<Math.min(2.8,.82+width*1.2)&&Math.abs(da)<1.64){
        const count=Math.min(7,Math.ceil(move/Math.max(.045,width*.24)));
        for(let i=1;i<count;i++){
          const f=i/count;
          stamp(last.x+(x-last.x)*f,last.z+(z-last.z)*f,last.yaw+da*f,length,width,.26);
        }
      }
    }
    stamp(x,z,yaw,length,width,impact);
    tracks.set(source,{x,z,yaw,w:width,l:length,impact,at:time});
    if(tracks.size>12)tracks.delete(tracks.keys().next().value);
    return delta(x,z);
  }

  function grow(t){
    const count=t.cells.size;
    if(t.capacity>=count)return;
    let cap=Math.max(8,t.capacity);
    while(cap<count)cap=Math.min(N*N,cap*2);
    const g=new T.BufferGeometry(),v=cap*SAMPLES;
    const idx=new (v>65535?Uint32Array:Uint16Array)(cap*INDICES);
    let a=0;
    for(let s=0;s<cap;s++)for(let z=0;z<SUB;z++)for(let x=0;x<SUB;x++){
      const k=s*SAMPLES+x+z*W;
      idx[a++]=k;idx[a++]=k+W;idx[a++]=k+1;
      idx[a++]=k+W;idx[a++]=k+W+1;idx[a++]=k+1;
    }
    g.setIndex(new T.BufferAttribute(idx,1));
    g.setAttribute('band',new T.BufferAttribute(new Uint8Array(v),1));
    for(const name of ['position','normal','ink','kind']){
      const att=new T.BufferAttribute(new Float32Array(v*3),3).setUsage(T.DynamicDrawUsage);
      if(t.refined)att.array.set(t.refined.geometry.attributes[name].array);
      g.setAttribute(name,att);
    }
    if(t.refined){t.refined.geometry.dispose();t.refined.geometry=g;}
    else{
      t.refined=new T.Mesh(g,t.mesh.material);t.refined.name='Остров · след на песке';
      t.refined.frustumCulled=false;t.mesh.add(t.refined);
      t.base=t.mesh.geometry.index.array.slice(0,N*N*6);
    }
    t.capacity=cap;
  }
  function write(t,c){
    const {i,j,d,slot}=c,src=t.mesh.geometry.attributes,out=t.refined.geometry.attributes;
    const p=src.position.array,n=src.normal.array,color=src.ink.array,kind=src.kind.array;
    const P=out.position.array,L=out.normal.array,C=out.ink.array,K=out.kind.array;
    const k=3*(i+j*STRIDE),row=3*STRIDE,X=t.x+i*STEP,Z=t.z+j*STEP;
    const offset=slot*SAMPLES;
    for(let v=0;v<=SUB;v++)for(let u=0;u<=SUB;u++){
      const a=u/SUB,b=v/SUB,q=u+v*W,m=3*(offset+q),h=d[q];
      const x=X+u*H,z=Z+v*H;
      P[m]=x;P[m+1]=tri(p,k+1,row,a,b,3)+h;P[m+2]=z;
      const sx=((u===SUB?delta(x+H,z):d[q+1])-(u===0?delta(x-H,z):d[q-1]))/(2*H);
      const sz=((v===SUB?delta(x,z+H):d[q+W])-(v===0?delta(x,z-H):d[q-W]))/(2*H);
      const up=tri(n,k+1,row,a,b,3);
      L[m]=tri(n,k,row,a,b,3)-sx*up;L[m+1]=up;L[m+2]=tri(n,k+2,row,a,b,3)-sz*up;
      // Damp, densely packed sand darkens; loose grains catch the light on the lip.
      const wet=Math.sqrt(Math.max(0,-h)/(.016+Math.max(0,-h)));
      const gain=1-.335*wet+.14*fade(0,.018,h);
      for(let e=0;e<3;e++){
        C[m+e]=tri(color,k+e,row,a,b,3)*gain*(1-e*.041*wet);
        K[m+e]=tri(kind,k+e,row,a,b,3);
      }
    }
  }
  function flush(dt){
    time+=Math.min(.25,Math.max(0,dt||0));
    contact(0,uniforms.uTrunkA,uniforms.uPressA);
    contact(1,uniforms.uTrunkB,uniforms.uPressB);
    if(!dirty.size)return;
    for(const t of dirty){
      grow(t);
      const g=t.refined.geometry,base=t.mesh.geometry.index;
      let first=Infinity,last=0,hide=false;
      for(const c of t.changes){
        write(t,c);
        const start=6*(c.i+c.j*N);
        if(base.array[start+1]!==0){
          base.array.fill(0,start,start+6);hide=true;
        }
        first=Math.min(first,c.slot);last=Math.max(last,c.slot);
      }
      if(hide)base.needsUpdate=true;
      for(const name of ['position','normal','ink','kind']){
        const attr=g.attributes[name];
        // Off-camera meshes may not upload for several frames.
        const pending=attr.updateRanges[0];
        let a=3*first*SAMPLES,b=3*(last+1)*SAMPLES;
        if(pending){a=Math.min(a,pending.start);b=Math.max(b,pending.start+pending.count);}
        attr.clearUpdateRanges();
        attr.addUpdateRange(a,b-a);attr.needsUpdate=true;
      }
      g.setDrawRange(0,t.cells.size*INDICES);
      t.changes.clear();
    }
    dirty.clear();
  }
  return {bind,unbind,press,delta,clear,flush,uniforms};
}
