// Immutable geometry and tiling noise are shared; skin/bone uniforms still
// belong to the individual actor. Never modify a picture or anatomical mesh
// when another wild swimmer spawns beside an existing rig.
const assets=new WeakMap();
export function retainWildAsset(T,key,make){
  let library=assets.get(T);
  if(!library){library=new Map();assets.set(T,library);}
  let entry=library.get(key);
  if(!entry){entry={...make(),refs:0};library.set(key,entry);}
  entry.refs++;
  let released=false;
  return {geometry:entry.geometry,noise:entry.noise,release(){
    if(released)return;
    released=true;
    if(--entry.refs===0){library.delete(key);entry.geometry.dispose();entry.noise.dispose();}
  }};
}

// Keep the whole victim full size. Only the part behind the jaw plane is
// hidden, also for the bespoke shark, eel and sailfish rigs.
export function coatMealPlane(T,material,worldPosition){
  const normal=new T.Vector4(),hook=material.onBeforeCompile,programKey=material.customProgramCacheKey();
  material.customProgramCacheKey=()=>programKey+"-meal-v36";
  material.onBeforeCompile=function(shader,renderer){
    hook.call(this,shader,renderer);
    shader.uniforms.uMealCut=new ObjectPlane(normal);
    shader.fragmentShader="uniform vec4 uMealCut;\n"+shader.fragmentShader.replace("#include <clipping_planes_fragment>",
      "#include <clipping_planes_fragment>\nif(dot(uMealCut.xyz,uMealCut.xyz)>.2&&dot(uMealCut.xyz,"+
      worldPosition+")<uMealCut.w)discard;\n");
  };
  return (axis,point,depth=0)=>{
    if(!axis||!point)normal.set(0,0,0,0);
    else normal.set(axis.x,axis.y,axis.z,axis.dot(point)-depth);
  };
}
function ObjectPlane(value){this.value=value;}
export const wildKey=id=>typeof id==="string"&&id.length>0&&id.length<=96||Number.isSafeInteger(id);
const whole=(n,lo,hi)=>Number.isSafeInteger(n)&&n>=lo&&n<=hi;
export function wildHealth(row){
  return whole(row?.maxHp,1,2000)&&whole(row.hp,0,row.maxHp)?row.hp:null;
}
export function wildStrike(value){
  if(!value||!wildKey(value.target)||!whole(value.damage,1,2000)||wildHealth(value)==null||
     !whole(value.at,0,Number.MAX_SAFE_INTEGER))return null;
  const killed=value.killed===true&&value.hp===0;
  return {target:value.target,maxHp:value.maxHp,hp:value.hp,damage:value.damage,at:value.at,killed,swallowed:killed&&value.swallowed===true};
}
