// Hide-and-seek uses the room clock and the hider's original species length.
// No frame deltas, transient growth bonuses or local wall clocks in the rules.
const SMALL_SIDES = [60,52,45,39,34,29,25,22,19,16,14,12];
const EVERY = 10;
const tenth = v => Math.round(v*10)/10;

export function hideRules(lengthMeters){
  const length = Number.isFinite(lengthMeters) ? Math.max(.15,Math.min(10,lengthMeters)) : .15;
  // Log scale leaves meaningful differences among the centimetre-sized fish.
  const blend = Math.log(length/.15)/Math.log(10/.15);
  const seekSeconds = Math.round(120 - 55*blend);
  const sizes = [];
  // Do not shrink at the instant the round ends. The shorter steps near the
  // end avoid pinning the smallest fish in a static square for a full minute.
  for(let i=0; i*EVERY < seekSeconds; i++){
    const large = Math.max(30,60-3*i);
    sizes.push(tenth(SMALL_SIDES[i] + blend*(large-SMALL_SIDES[i])));
  }
  return Object.freeze({
    length, hideSeconds:18, seekSeconds, initialSize:60, shrinkEvery:EVERY,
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
  const size = rules.sizes[step];
  const nextSize = rules.sizes[step+1] ?? null;
  return {
    phase:timeOver?'end':seeking?'seek':'hide',
    remaining:Math.ceil(seeking ? rules.seekSeconds-seekElapsed : -searchTime),
    seekElapsed, step, size, half:size*.5, timeOver,
    nextShrink:nextSize===null ? null : Math.ceil((step+1)*rules.shrinkEvery-searchTime),
    nextSize
  };
}

// Nearest signed distance to the square, not a circle. Outside a corner,
// use the distance to the corner itself, not just one of the two axes.
export function hideMargin(x,z,cx,cz,size){
  const dx = size*.5 - Math.abs(x-cx), dz = size*.5 - Math.abs(z-cz);
  return dx<0 && dz<0 ? -Math.hypot(dx,dz) : Math.min(dx,dz);
}

export function hideDamageRate(margin){
  return margin < -3 ? 25 : margin < 0 ? 10 : 0;
}

// A single two-sided ribbon following the seabed. Only the outside contour is
// drawn: no volume, postprocessing pass, texture lookups or CPU particle pool.
const veilVertex = `
  uniform float uTime;
  varying vec3 vWall;
  varying vec2 vFlow;
  void main(){
    vWall=vec3(uv.x,position.y,uv.y);
    vFlow=vec2(
      .33*sin(.68*uv.x+uTime*.62831853)+.17*cos(1.16*uv.x-uTime*.9424778),
      .5+.5*sin(1.24*uv.x-uTime*.78539816)
    );
    gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
  }`;
const veilFragment = `
  uniform float uSide,uTime,uWarning,uFlare;
  varying vec3 vWall;
  varying vec2 vFlow;
  void main(){
    // Rim just below the waterline, base tracing the bed, four corner beams.
    float corner=min(vWall.x,uSide-vWall.x);
    float rim=min(abs(vWall.y+.17),abs(vWall.z-.21));
    float edge=min(corner,rim);
    float aa=max(.018,min(.12,.8*fwidth(edge)));
    float filament=1.-smoothstep(.018,.038+aa,edge);
    float halo=1.-smoothstep(.0,.64,edge);
    // Subtle moving bands read as a boundary even at eye level in deep
    // water. Waviness is computed on the vertices, not for every pixel.
    float tide=vWall.y+vFlow.x-.45*uTime;
    float pulse=abs(fract(tide/4.5)-.5)*2.;
    float lace=1.-smoothstep(.0,.055+fwidth(pulse),pulse);
    float wave=1.-smoothstep(.0,.58,pulse);
    float light=vFlow.y*(.5+.5*wave);
    vec3 violet=mix(vec3(.035,.009,.97),vec3(.48,.006,1.),light*.77+.23*uWarning);
    vec3 colour=mix(violet,vec3(.15,.26,1.),.25*wave+.36*lace);
    colour=mix(colour,vec3(.42,.035,1.),.72*halo);
    colour=mix(colour,vec3(.34,.91,1.),.96*filament);
    float alpha=.100+.10*light+.100*wave+.20*lace+.44*filament+.40*halo;
    alpha+=.10*uWarning+.065*uFlare;
    gl_FragColor=vec4(colour,min(.96,alpha));
    #include <colorspace_fragment>
  }`;

export function makeHideArena(T,scene,reef){
  const uniforms={uTime:{value:0},uSide:{value:0},uWarning:{value:0},uFlare:{value:0}};
  let mesh=null, cx0, cz0, lastChange=-Infinity;
  // Constant buffers; at most 260 heights are queried per ten-second step.
  const segments=64;
  function build(){
    const count=4*(segments+1)*2;
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.BufferAttribute(new Float32Array(count*3),3));
    geo.setAttribute('uv',new T.BufferAttribute(new Float32Array(count*2),2));
    const faces=[];
    for(let side=0;side<4;side++){
      for(let i=0;i<segments;i++){
        const k=(side*(segments+1)+i)*2;
        faces.push(k,k+1,k+2,k+2,k+1,k+3);
      }
    }
    geo.setIndex(faces);
    const material=new T.ShaderMaterial({
      uniforms,vertexShader:veilVertex,fragmentShader:veilFragment,
      transparent:true,depthWrite:false,depthTest:true,side:T.DoubleSide,
      toneMapped:false,forceSinglePass:true
    });
    mesh=new T.Mesh(geo,material);
    mesh.name='Прятки · периметр';
    mesh.frustumCulled=false;
    // Optics paints the sea surface at order 3 with depth writes. Draw
    // immediately after it so the upper half is not cut off at the horizon.
    mesh.renderOrder=5;
    scene.add(mesh);
  }
  function reshape(cx,cz,size){
    const {position,uv}=mesh.geometry.attributes;
    const half=size*.5;
    let k=0;
    for(let side=0;side<4;side++){
      const x0=side===0||side===3?-half:half;
      const z0=side<2?-half:half;
      for(let i=0;i<=segments;i++){
        const along=i*size/segments;
        const x=x0+(side===0?along:side===2?-along:0);
        const z=z0+(side===1?along:side===3?-along:0);
        const floor=Math.min(-.65,reef.height(cx+x,cz+z));
        position.setXYZ(k,x,floor-1.2,z);uv.setXY(k++,along,-1.2);
        position.setXYZ(k,x,.08,z);uv.setXY(k++,along,.08-floor);
      }
    }
    position.needsUpdate=uv.needsUpdate=true;
    mesh.position.set(cx,0,cz);
    cx0=cx;cz0=cz;uniforms.uSide.value=size;
  }
  function update(cx,cz,size,time,warning=false){
    if(!mesh)build();
    if(!mesh.visible||size!==uniforms.uSide.value||cx!==cx0||cz!==cz0){
      reshape(cx,cz,size);
      lastChange=time;
    }
    mesh.visible=true;
    // Wrapped at the common period to keep GLSL precision on long sessions.
    uniforms.uTime.value=time%40;
    uniforms.uWarning.value=warning ? .75+.25*Math.cos(5*time) : 0;
    uniforms.uFlare.value=Math.max(0,1-Math.max(0,time-lastChange)*1.5);
  }
  function clear(){if(mesh)mesh.visible=false;}
  function dispose(){
    if(!mesh)return;
    scene.remove(mesh);mesh.geometry.dispose();mesh.material.dispose();
    mesh=null;uniforms.uSide.value=0;
  }
  return {update,clear,dispose};
}
