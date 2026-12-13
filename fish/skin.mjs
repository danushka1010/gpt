// Rest-UV detail for every fish material. The large colour/height atlas owns
// the scale pattern. This finer layer is the interrupted enamel along its
// edges, or the short longitudinal riblets on sharks and rays.
// x = low relief, y = signed reflected light, z = local pigment variation.
export const dermisGLSL=`
float skinResolve(vec2 span){
  return 1.-smoothstep(.16,.69,max(span.x,span.y));
}
vec3 dermalLamina(vec2 st,float style){
  vec2 footprint=fwidth(st);
  float resolved=skinResolve(footprint);
  if(resolved<=0.)return vec3(0.);
  st.x+=.5*mod(floor(st.y),2.);
  // A bounded, stable two-channel cell hash. No high frequency sin on
  // large coordinates: its precision varied across mobile GPUs.
  vec3 h=fract(floor(st).xyx*vec3(.1031,.1030,.0973));
  h+=dot(h,h.yzx+33.33);
  vec2 seed=fract((h.xx+h.yz)*h.zy)-.5;
  vec2 q=fract(st)-.5;
  q+=seed*.12;
  float shark=smoothstep(1.,1.4,style);
  float aa=.40*max(footprint.x,footprint.y);
  float shoulder=1.-smoothstep(.23,.48,abs(q.y));
  float curl=q.x-(.42+.48*style)*q.y*q.y;
  float plate=1.-smoothstep(.13,.43,length(vec2(q.x-.02,1.04*q.y)));
  float rim=1.-smoothstep(.018,.086+aa,abs(curl+.21));
  float groove=1.-smoothstep(.012,.062+aa,abs(curl+.30));
  float keel=1.-smoothstep(.013,.109+aa,abs(q.y+.11*q.x));
  float rib=1.-smoothstep(.012,.053+aa,abs(abs(q.y+.12*q.x)-.155));
  float polish=mix(rim-.50*groove,plate*(keel+.31*rib-.37),shark);
  polish*=shoulder*(.61+.74*seed.x);
  return vec3(.44*plate+.25*polish-.11*groove*shoulder,
              polish,seed.y*plate)*resolved;
}
`;
