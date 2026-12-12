shader_type spatial;
render_mode unshaded, blend_add, cull_disabled, depth_draw_never, shadows_disabled;
uniform float phase=0.0;
void fragment(){
	float y=1.-UV.y;
	float x=UV.x-.5;
	float wobble=sin(y*13.0-TIME*8.0+phase)*.07*y + sin(y*24.-TIME*17.+phase)*.027*y;
	x=abs(x+wobble);
	float band=1.-smoothstep(.025,.38,x/(pow(1.-y,.63)+.03));
	float n=sin(2.4*TIME-y*11.5+UV.x*9.0+phase)*sin(TIME*6.9-y*24.0+UV.x*7.0+phase);
	float flame=band * (1.0-smoothstep(.20,.94,y)) * clamp(.71+n*.42,0.,1.);
	vec3 amber=mix(vec3(1.5,.55,.11),vec3(1.37,.14,.015),y);
	ALBEDO = mix(amber,vec3(1.,.95,.34),flame*flame);
	ALPHA = flame * (1.0-smoothstep(.89,1.0,y)) * smoothstep(.0,.13,y);
}
