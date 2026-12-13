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

// The storm and the gameplay boundary share one radius. Duplicate the seam
// vertex so the sheet can carry a continuous, repeating current around it.
const veilVertex = `
  uniform float uRadius;
  varying vec2 vCurrent;
  varying vec3 vEye;
  void main(){
    vec3 p=vec3(position.x*uRadius,position.y,position.z*uRadius);
    vCurrent=vec2(uv.x,position.y);
    vec4 eye=modelViewMatrix*vec4(p,1.);
    vEye=eye.xyz;
    gl_Position=projectionMatrix*eye;
  }`;
const veilFragment = `
  uniform sampler2D uClouds;
  uniform float uTime;
  uniform vec3 uMood;
  varying vec2 vCurrent;
  varying vec3 vEye;
  void main(){
    // Integer circumferential repeats and whole-tile offsets make the noise
    // continuous at both the cylinder seam and the shared time wrap.
    float a=vCurrent.x, h=vCurrent.y, t=uTime;
    vec4 current=texture2D(uClouds,vec2(3.*a-t,.021*h-t));
    vec2 bend=(current.ar-.5)*vec2(.068,.122);
    vec4 swell=texture2D(uClouds,vec2(5.*a-2.*t,.029*h+t)+bend);
    vec4 vapour=texture2D(uClouds,vec2(9.*a-5.*t,.058*h-2.*t)+.59*bend+.051*swell.ra);
    // Stretch the smaller eddies along the wind. These torn sheets of mist
    // keep their shape on approach instead of magnifying the broad clouds.
    float d=length(vEye);
    float nearBank=1.-smoothstep(12.,51.,d);
    vec2 trail=vec2(19.*a-6.*t+.019*h,.254*h+4.*t);
    vec4 spray=texture2D(uClouds,trail+.27*bend+.065*vapour.ar);
    float wisp=smoothstep(.39,.80,.66*spray.r+.34*vapour.a);
    float wind=h*.78+6.2831853*(a*4.-3.*t)+2.1*current.a+2.6*swell.r;
    float fold=.5+.5*sin(wind);
    float bank=smoothstep(.22,.78,.49*swell.r+.23*current.r+.18*vapour.r+.10*fold);
    float whorl=smoothstep(.19,.43,abs(swell.r-.49)+.19*vapour.r);
    float streak=smoothstep(.57,.91,fold*.41+swell.a*.32+vapour.r*.27);
    // Directional shading of broad billows and finer wind-torn folds. No
    // flash, emissive edge, additional transparent layers or sprite bursts.
    vec3 colour=mix(vec3(.049,.012,.182),vec3(.296,.058,.532),bank);
    colour=mix(colour,vec3(.560,.243,.794),.46*streak+.20*whorl+.11*vapour.g);
    colour=mix(colour,vec3(.493,.240,.686),nearBank*.33*wisp);
    colour*=.938+.082*fold+.042*streak;
    float surface=1.-smoothstep(0.,8.,abs(h));
    colour*=mix(.69,1.,smoothstep(-31.,-1.,h))+.18*surface;
    colour*=1.-.38*uMood.y-.10*uMood.x;
    // The opening circle is 100 m across: its distant bank must be legible
    // immediately, even when the swimmer faces away from the nearest wall.
    float alpha=.566+.18*bank+.105*streak+.045*surface+nearBank*.045*(wisp-.5);
    alpha*=mix(.67,1.,smoothstep(.3,9.,d));
    alpha*=1.-smoothstep(110.,147.,d);
    alpha*=1.-smoothstep(21.,61.,h+15.*(current.r-.5));
    gl_FragColor=vec4(colour,alpha);
    #include <colorspace_fragment>
  }`;

export function makeHideArena(T,scene){
  // Borrow the shared periodic noise tile used by the weather system. No
  // extra texture generation, external assets or shader loop on each frame.
  const water=scene.getObjectByName?.('Риф · окно Снеллиуса')?.material?.uniforms;
  const uniforms={uRadius:{value:50},uTime:{value:0},
    uClouds:water?.strata??{value:null},uMood:water?.uMood??{value:new T.Vector3()}};
  let mesh=null;
  const segments=256;
  function build(){
    const geo=new T.BufferGeometry(),vertex=new Float32Array((segments+1)*6),
      current=new Float32Array((segments+1)*4),faces=[];
    for(let i=0;i<=segments;i++){
      const s=i/segments,a=s*Math.PI*2,x=Math.cos(a),z=Math.sin(a);
      vertex.set([x,-80,z,x,70,z],i*6);
      current.set([s,0,s,1],i*4);
      if(i<segments){
        const k=i*2,n=k+2;
        faces.push(k,n,k+1,k+1,n,n+1);
      }
    }
    geo.setAttribute('position',new T.BufferAttribute(vertex,3));
    geo.setAttribute('uv',new T.BufferAttribute(current,2));
    geo.setIndex(faces);
    mesh=new T.Mesh(geo,new T.ShaderMaterial({
      uniforms,vertexShader:veilVertex,fragmentShader:veilFragment,
      transparent:true,depthWrite:false,depthTest:true,side:T.DoubleSide,
      toneMapped:false,forceSinglePass:true
    }));
    mesh.name='Прятки · фиолетовая буря';
    mesh.frustumCulled=false;
    mesh.renderOrder=5;
    scene.add(mesh);
  }
  function update(cx,cz,size,time){
    if(!mesh)build();
    mesh.visible=true;
    mesh.position.set(cx,0,cz);
    uniforms.uRadius.value=size*.5;
    uniforms.uTime.value=(time%144)/144;
  }
  function clear(){if(mesh)mesh.visible=false;}
  function dispose(){
    if(!mesh)return;
    scene.remove(mesh);mesh.geometry.dispose();mesh.material.dispose();mesh=null;
  }
  return {update,clear,dispose};
}
