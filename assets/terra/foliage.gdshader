shader_type spatial;
render_mode cull_disabled,diffuse_lambert_wrap,specular_disabled;
uniform sampler2D flora : source_color,repeat_disable,filter_linear_mipmap;
uniform float tip_distance=64.;
varying float far_layer;
varying vec3 basepoint;
varying vec3 leaf_position;
float hash21(vec2 q){
	q=fract(q*vec2(123.76,345.58));
	q+=dot(q,q+45.32);
	return fract(q.x*q.y);
}
void vertex(){
	basepoint=MODEL_MATRIX[3].xyz;
	leaf_position=VERTEX;
	float flexibility=UV2.x;
	far_layer=UV2.x;
	if(flexibility>0.){
		float wave=sin(TIME*1.02+basepoint.x*.113+basepoint.z*.062);
		float flutter=sin(TIME*2.93+VERTEX.z*.53+VERTEX.y*1.5);
		VERTEX.x+=(.10*wave+.048*flutter)*flexibility*(.27+VERTEX.y*.045);
		VERTEX.z+=.085*wave*flexibility;
	}
	NORMAL=normalize(NORMAL+vec3(0.,.27,0.));
}
void fragment(){
	float dist=distance(CAMERA_POSITION_WORLD,basepoint);
	if(dist>169.)discard;
	float m=hash21(FRAGCOORD.xy);
	float trans=smoothstep(tip_distance-8.,tip_distance+9.,dist);
	if(far_layer<0.){
		if(m>trans)discard;
	}else if(m<trans)discard;
	vec4 c=texture(flora,UV);
	if(c.a<.281)discard;
	float variation=hash21(basepoint.xz+.017);
	vec3 hue=mix(vec3(.82,.92,.87),vec3(1.09,1.02,.90),variation);
	vec3 tint=c.rgb*COLOR.rgb*hue*1.16;
	float sh=clamp(.779+.133*length(leaf_position.xz)+.025*leaf_position.y,.70,1.06);
	if(far_layer<0.)sh=.97;
	ALBEDO=tint*sh;
	EMISSION=tint*vec3(.041,.05,.034);
	ROUGHNESS=.96;
}
