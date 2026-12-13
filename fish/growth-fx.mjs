// A pressure front skims the nose, separates at the shoulders and trails
// into the wake. Strips, tiny curling threads and bead billboards share an
// indexed draw. No post-processing, scene copies, per-particle JS or lights.
export const FLOW_SECONDS=1.86, FORM_CHANGE=.61;
const vertex=`
uniform float life, radius, spread, motion;
varying vec2 panel;
varying vec4 spray;
varying float alpha;
void main(){
  bool bead=position.z>1.;
  float n=fract(position.z);
  float offset=fract(27.39*n);
  float k=fract(13.51*n);
  float clock=(life-.085*offset)*1.092;
  float cross=0.;
  float water;
  float path;
  if(bead){
    panel=position.xy;
    float t=clamp((clock-.33*k)/(.63+.26*offset),0.,1.);
    path=clamp(1.19*t+.24*offset-.13,0.,1.2);
    water=smoothstep(0.,.15,t)*(1.-smoothstep(.47,1.,t));
    cross=offset-.5;
  }else{
    panel=vec2(position.x,position.y);
    // The nose of each streamline runs out ahead of its translucent tail.
    float reach=smoothstep(-.04,.37+.09*k,clock);
    float drain=smoothstep(.34+.07*k,.97,clock);
    float width=.09+.18*offset;
    cross=position.y*width*(.48+.52*sin(3.141593*position.x));
    path=mix(-.06+.99*drain,1.18*reach,position.x);
    water=smoothstep(.036,.25,clock)*(1.-smoothstep(.48,.92,clock));
    water*=smoothstep(.0,.18,position.x)*(1.-smoothstep(.68,1.,position.x));
  }
  float wake=smoothstep(.40,1.12,path);
  float separation=smoothstep(-.05,.29,path);
  float swell=sin(3.141593*clamp(path,0.,1.));
  float crest=smoothstep(.12,.33,life)*(1.-smoothstep(.37,.73,life));
  float curl=motion*(.10+.37*path+.12*offset);
  float phase=6.2831853*n+cross+curl*(1.23*sin(5.*path+4.6*life+6.*n)
             +1.42*life+.24*sin(12.*path-8.*life+33.*n));
  float dist=(.28+.56*separation+.18*swell+.10*k+.17*crest)
            *(1.+.074*sin(16.*path-9.*life+14.*n));
  dist+=wake*(.34+.41*k)*motion;
  float feather=(bead?.18+.37*offset:.15*offset);
  vec3 p=vec3(cos(phase)*spread,sin(phase),0.)*radius*(dist+feather);
  p.z=.567-path*1.19;
  p.x+=motion*wake*.055*sin(path*9.-life*8.);
  p.y+=bead?(.42*life*life*offset*motion):.08*wake;
  vec4 view=modelViewMatrix*vec4(p,1.);
  float metre=length(modelMatrix[0].xyz);
  if(bead){
    // A modest world-up drift even when the fish is banking or diving.
    view.xyz+=mat3(viewMatrix)*vec3(0.,life*life*k*.13*metre,0.);
    float size=metre*(.0034+.0105*k*k)*(.45+.55*water);
    view.xy+=position.xy*vec2(1.,.91)*size;
  }
  alpha=water*(1.-smoothstep(14.,46.,-view.z))*(.43+.57*motion);
  spray=vec4(bead?1.:0.,path,offset,crest);
  gl_Position=projectionMatrix*view;
}`;
const fragment=`
uniform float life;
varying vec2 panel;
varying vec4 spray;
varying float alpha;
void main(){
  if(alpha<.003)discard;
  if(spray.x>.5){
    float r=length(panel);
    float aa=clamp(.68*fwidth(r),.045,.42);
    float edge=(1.-smoothstep(.94-aa,1.+aa,r));
    float shell=smoothstep(.38,.87,r);
    float pearl=1.-smoothstep(.04,.39+aa,length(panel-vec2(-.37,.43)));
    vec3 ink=mix(vec3(.31,.75,.78),vec3(.90,1.,.986),clamp(shell+.96*pearl,0.,1.));
    gl_FragColor=vec4(ink,alpha*edge*(.125+.43*shell+.54*pearl));
  }else{
    float u=spray.y,n=spray.z;
    float roll=sin(22.*u-16.*life+29.*n);
    float v=panel.y+.064*roll;
    float bank=1.-smoothstep(.52,1.,abs(v));
    float sheet=1.-smoothstep(.05,.94,abs(v));
    float aa=clamp(.68*fwidth(v),.019,.34);
    float crest=1.-smoothstep(.018,.096+aa,abs(v-(.50+.17*roll)));
    float curl=1.-smoothstep(.031,.16+aa,abs(v+.45+.12*sin(13.*u-8.*life)));
    float light=.5+.5*sin(u*21.-life*20.+n*22.+.74*roll);
    float streak=.80*crest+.49*curl;
    vec3 glass=mix(vec3(.075,.56,.66),vec3(.42,.93,.89),.37+.51*light);
    vec3 ink=mix(glass,vec3(.91,1.,1.),clamp(streak+.17*sheet+.16*light,0.,1.));
    float a=bank*(.12+.14*sheet+.53*streak)*(.48+.43*light+.27*spray.w);
    gl_FragColor=vec4(ink,alpha*a);
  }
}`;

function streamline(T){
  const verts=[],tris=[],n=56;
  for(let j=0;j<10;j++){
    const seed=(j+.27)/10;
    for(let i=0;i<=n;i++){
      const k=verts.length/3;
      verts.push(i/n,-1,seed,i/n,1,seed);
      if(i<n)tris.push(k,k+1,k+2,k+1,k+3,k+2);
    }
  }
  for(let i=0;i<96;i++){
    const seed=1+(i+.23)/96,k=verts.length/3;
    verts.push(-1,-1,seed,1,-1,seed,-1,1,seed,1,1,seed);
    tris.push(k,k+1,k+2,k+1,k+3,k+2);
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(verts,3));
  geo.setIndex(tris);
  return geo;
}

// Body lengths are authoritative in evolution.mjs; these are only the optical
// radii of the displaced water. Rays need a wider bow wave, eels a narrow one.
const radii=[.24,.235,.255,.298,.118,.117,.216,.24,.139,.135,.163,.087,.214,.22];
export function makeGrowthFlow(T,world,scene,renderer,camera){
  const geometry=streamline(T),slots=[];
  const motion=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? .22 : 1;
  for(let i=0;i<5;i++){
    const u={life:{value:0},radius:{value:0},spread:{value:1},motion:{value:motion}};
    const mat=new T.ShaderMaterial({uniforms:u,vertexShader:vertex,fragmentShader:fragment,
      transparent:true,depthWrite:false,depthTest:true,side:T.DoubleSide,toneMapped:false});
    mat.forceSinglePass=true;
    const mesh=new T.Mesh(geometry,mat);
    mesh.name='Эволюция · обтекающий поток';
    mesh.frustumCulled=false;mesh.renderOrder=2.5;mesh.visible=false;
    world.add(mesh);slots.push({mesh,u,owner:null});
  }
  let warmed=false;
  function warm(){
    if(warmed||!renderer?.compileAsync)return;
    warmed=true;
    try{renderer.compileAsync(slots[0].mesh,camera,scene).catch(()=>{});}catch{}
  }
  function begin(change,local){
    const s=local?slots[0]:slots.find((slot,i)=>i>0&&!slot.owner);
    if(!s)return;
    s.owner=change;change.sheet=s;
  }
  function draw(change,r){
    const s=change.sheet;
    if(!s||s.owner!==change)return;
    const {mesh,u}=s;
    mesh.visible=!!r?.visible;
    if(!mesh.visible)return;
    const a=Math.min(1,Math.max(0,(change.age-.17)/.92)),w=a*a*(3-2*a);
    const {from,to,oldLength,newLength}=change;
    u.life.value=Math.min(1,change.age/FLOW_SECONDS);
    u.radius.value=radii[from]+(radii[to]-radii[from])*w;
    u.spread.value=1+(from===5?1.95*(1-w):to===5?1.95*w:0);
    mesh.position.copy(r.position);mesh.quaternion.copy(r.quaternion);
    mesh.scale.setScalar(oldLength+(newLength-oldLength)*w);
  }
  function end(change){
    const s=change?.sheet;
    if(!s||s.owner!==change)return;
    s.mesh.visible=false;s.owner=change.sheet=null;
  }
  function reset(){for(const s of slots)if(s.owner)end(s.owner);}
  return {begin,draw,end,warm,reset};
}
