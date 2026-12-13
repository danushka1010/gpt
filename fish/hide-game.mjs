// Hide-and-seek uses the room clock and the hider's original species length.
// No frame deltas, transient growth bonuses or local wall clocks in the rules.
const SMALL_DIAMETERS = [100,87,75,65,57,48,42,37,32,27,23,20];
const EVERY = 10;
export const HIDE_DIAMETER = 100;
const TRANSITION = 6;
const tenth = v => Math.round(v*10)/10;

export function hideRules(lengthMeters){
  const length = Number.isFinite(lengthMeters) ? Math.max(.15,Math.min(10,lengthMeters)) : .15;
  // Log scale leaves meaningful differences among the centimetre-sized fish.
  const blend = Math.log(length/.15)/Math.log(10/.15);
  const seekSeconds = Math.round(120 - 55*blend);
  const sizes = [];
  // Do not shrink at the instant the round ends. The shorter steps near the
  // end avoid pinning the smallest fish in a static ring for a full minute.
  for(let i=0; i*EVERY < seekSeconds; i++){
    const large = Math.max(50,HIDE_DIAMETER-5*i);
    sizes.push(tenth(SMALL_DIAMETERS[i] + blend*(large-SMALL_DIAMETERS[i])));
  }
  return Object.freeze({
    length, hideSeconds:18, seekSeconds, initialSize:HIDE_DIAMETER, shrinkEvery:EVERY,
    sizes:Object.freeze(sizes), shrinkMeters:tenth(sizes[0]-sizes[1]),
    minSize:sizes[sizes.length-1], catchReach:tenth(2+3*(length-.15)/9.85)
  });
}

// Both inputs are seconds on lobby.worldTime(). UI counts up to the nearest
// full second; gameplay changes on the actual shared time boundaries instead.
export function hideSnapshot(rules,startTime,now){
  // Quantise to microseconds only to cancel binary rounding at exact ticks.
  const elapsed = Math.max(0,Math.round((now-startTime)*1e6)/1e6);
  const seeking = elapsed >= rules.hideSeconds;
  const searchTime = elapsed-rules.hideSeconds;
  const timeOver = searchTime >= rules.seekSeconds;
  const seekElapsed = Math.min(rules.seekSeconds,Math.max(0,searchTime));
  const step = Math.min(rules.sizes.length-1,Math.floor(seekElapsed/rules.shrinkEvery));
  const to = rules.sizes[step];
  // Start a shared slow contraction at each 10-second mark.
  const from = rules.sizes[Math.max(0,step-1)];
  const t = Math.min(1,(seekElapsed-step*rules.shrinkEvery)/TRANSITION);
  const size = from+(to-from)*t*t*(3-2*t);
  const nextSize = rules.sizes[step+1] ?? null;
  return {
    phase:timeOver?'end':seeking?'seek':'hide',
    remaining:Math.ceil(seeking ? rules.seekSeconds-seekElapsed : -searchTime),
    seekElapsed, step, size, half:size*.5, timeOver,
    nextShrink:nextSize===null ? null : Math.ceil((step+1)*rules.shrinkEvery-searchTime),
    nextSize
  };
}

// Signed horizontal distance from the visible circle, in metres.
export function hideMargin(x,z,cx,cz,size){
  return size*.5-Math.hypot(x-cx,z-cz);
}

export function hideDamageRate(margin){
  return margin < -3 ? 25 : margin < 0 ? 10 : 0;
}

// One unlit translucent curtain. Geometry and hit boundary share the radius.
// The quiet variations in opacity drift along the current, with no emissive
// rim, additive highlights, or pulse on damage.
const veilVertex = `
  uniform float uRadius;
  varying vec3 vWall;
  varying vec3 vEye;
  void main(){
    vec3 p=vec3(position.x*uRadius,position.y,position.z*uRadius);
    vWall=position;
    vec4 eye=modelViewMatrix*vec4(p,1.);
    vEye=eye.xyz;
    gl_Position=projectionMatrix*eye;
  }`;
const veilFragment = `
  uniform float uTime;
  varying vec3 vWall;
  varying vec3 vEye;
  void main(){
    vec2 dir=normalize(vWall.xz);
    float bend=.72*sin(dot(dir,vec2(5.,7.))+uTime)+.42*cos(dot(dir,vec2(9.,-6.))-2.*uTime);
    float longWave=.5+.5*sin(vWall.y*.34+bend-uTime);
    float drift=.5+.5*sin(vWall.y*.84+bend*2.+dot(dir,vec2(13.,2.))+2.*uTime);
    float layers=smoothstep(.15,.85,longWave)*(.40+.60*drift);
    vec3 colour=mix(vec3(.035,.046,.270),vec3(.198,.065,.312),.18+.78*layers);
    float fade=1.-smoothstep(27.,69.,length(vEye));
    float alpha=(.30+.25*layers+.045*smoothstep(-1.4,.0,vWall.y))*fade;
    gl_FragColor=vec4(colour,alpha);
    #include <colorspace_fragment>
  }`;

export function makeHideArena(T,scene){
  const uniforms={uRadius:{value:50},uTime:{value:0}};
  let mesh=null;
  const segments=256;
  function build(){
    const geo=new T.BufferGeometry(),vertex=new Float32Array(segments*6),faces=[];
    for(let i=0;i<segments;i++){
      const a=i*Math.PI*2/segments,x=Math.cos(a),z=Math.sin(a);
      vertex.set([x,-80,z,x,.02,z],i*6);
      const k=i*2,n=((i+1)%segments)*2;
      faces.push(k,n,k+1,k+1,n,n+1);
    }
    geo.setAttribute('position',new T.BufferAttribute(vertex,3));
    geo.setIndex(faces);
    mesh=new T.Mesh(geo,new T.ShaderMaterial({
      uniforms,vertexShader:veilVertex,fragmentShader:veilFragment,
      transparent:true,depthWrite:false,depthTest:true,side:T.DoubleSide,
      toneMapped:false,forceSinglePass:true
    }));
    mesh.name='Прятки · граница';
    mesh.frustumCulled=false;
    mesh.renderOrder=5;
    scene.add(mesh);
  }
  function update(cx,cz,size,time){
    if(!mesh)build();
    mesh.visible=true;
    mesh.position.set(cx,0,cz);
    uniforms.uRadius.value=size*.5;
    uniforms.uTime.value=(time%48)*(Math.PI*2/48);
  }
  function clear(){if(mesh)mesh.visible=false;}
  function dispose(){
    if(!mesh)return;
    scene.remove(mesh);mesh.geometry.dispose();mesh.material.dispose();mesh=null;
  }
  return {update,clear,dispose};
}
