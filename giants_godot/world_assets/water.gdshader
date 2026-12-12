shader_type spatial;
render_mode cull_disabled, diffuse_burley;
uniform sampler2D water_normal : hint_normal, filter_linear_mipmap_anisotropic, repeat_enable;
uniform vec3 water_color : source_color = vec3(.115,.288,.239);
varying vec3 world_p;
void vertex(){
	vec3 q=(MODEL_MATRIX*vec4(VERTEX,1.)).xyz;
	VERTEX.y += .052*sin(dot(q.xz,vec2(.673,1.144))+TIME*1.35)
			+.028*sin(dot(q.xz,vec2(1.31,.88))+TIME*1.94);
	world_p = q;
}
void fragment(){
	vec2 q=world_p.xz;
	vec3 nm = mix(texture(water_normal, q*.113+TIME*vec2(.017,.025)).xyz, 
	  texture(water_normal, q*.164+TIME*vec2(-.027,.019)).xyz, .47);
	NORMAL_MAP=nm;
	NORMAL_MAP_DEPTH=.76;
	float rough_mod=clamp(nm.r*.27+nm.g*.24-.09,.0,.42);
	ROUGHNESS=.25+rough_mod*.51;
	SPECULAR=.34;
	float fresnel=pow(max(0.,1.-dot(NORMAL,VIEW)),4.5);
	ALBEDO=mix(water_color *(.91+rough_mod*.8),vec3(.54,.63,.60), fresnel*.46);
}
