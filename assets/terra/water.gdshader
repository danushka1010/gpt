shader_type spatial;
render_mode diffuse_burley, specular_schlick_ggx, cull_disabled;
uniform int quality = 1;
uniform float planet_radius = 180.;
varying vec3 point_world;
varying vec3 radial;
varying float bottom;
varying float swell;
varying float orbit_view;

float wave(vec3 p, vec3 vec, float f, float drift) {
	return sin(dot(p,vec)*f-TIME*drift);
}

void vertex(){
	point_world=(MODEL_MATRIX*vec4(VERTEX,1.)).xyz;
	radial=normalize(point_world);
	orbit_view=smoothstep(35.,191.,length(CAMERA_POSITION_WORLD)-planet_radius);
	bottom=UV.x;
	swell=wave(point_world,vec3(.707,.299,-.640),.69,1.46)*.105
	      +wave(point_world,vec3(.204,-.827,-.51),1.31,1.96)*.046
	      +wave(point_world,vec3(-.443,.58,-.67),.41,1.11)*.051;
	VERTEX-=radial*(length(point_world)-planet_radius)*orbit_view*.89;
	VERTEX+=NORMAL*swell*smoothstep(-.15,2.7,bottom)*(1.-orbit_view);
}

vec3 ripple(vec3 p, vec3 vec, float f, float drift, float mag) {
	return vec*cos(dot(p,vec)*f-TIME*drift)*(f*mag);
}

void fragment(){
	vec3 u=normalize(radial);
	vec3 p=point_world;
	vec3 d=ripple(p,vec3(.707,.299,-.640),.69,1.46,.105)
	     +ripple(p,vec3(.204,-.827,-.51),1.31,1.96,.046)
	     +ripple(p,vec3(-.443,.58,-.67),.41,1.11,.051);
	float fade=1.-smoothstep(30.,108.,length(VERTEX));
	if(quality<2 && fade>.005){
		d+=fade*(ripple(p,vec3(.423,.21,.882),5.94,3.61,.011)+
			ripple(p,vec3(.255,-.59,.767),8.57,5.11,.0043)+
			ripple(p,vec3(-.52,-.727,.439),13.4,-4.5,.0027));
	}
	vec3 normal_w=normalize(u+(u*dot(d,u)-d)*(1.-orbit_view));
	vec3 nv=normalize(mat3(VIEW_MATRIX)*normal_w);
	NORMAL=FRONT_FACING?nv:-nv;
	float fresnel=pow(1.-abs(dot(nv,VIEW)),4.4);
	float shallow=1.-smoothstep(-.2,4.8,bottom);
	float flake=sin(dot(p,vec3(2.41,.58,-1.35))+TIME*1.41)*sin(dot(p,vec3(-2.12,-.73,2.34))-TIME*.88);
	float wash=sin(dot(p,vec3(.79,-.24,.51))*1.17-TIME*1.71)+sin(dot(p,vec3(-.67,.6,-.48))-TIME*.93)*.46;
	float fine=sin(p.x*5.63+p.y*4.45+p.z*5.19-TIME*.69)*.16;
	float line=1.-smoothstep(.055,.28,abs(bottom+.11+wash*.19+flake*.136));
	float broken=smoothstep(.14,.74,flake*.31+wash*.19+fine+.39);
	float foam=(line*broken*.72+smoothstep(.69,.96,flake+fine)*shallow*.16)*fade*float(FRONT_FACING);
	vec3 c=mix(mix(vec3(.020,.106,.163),vec3(.028,.103,.218),orbit_view),vec3(.095,.315,.302),shallow);
	c=mix(c,vec3(.235,.38,.445),fresnel*.62);
	if(!FRONT_FACING)c*=.39;
	ALBEDO=mix(c,vec3(.63,.72,.704),foam);
	ROUGHNESS=clamp(mix(.121+abs(swell)*.38,.64,foam)+.085*(1.-fade),.11,.7);
	SPECULAR=.51;
}
