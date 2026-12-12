shader_type spatial;
render_mode cull_disabled, diffuse_burley;
uniform sampler2D leaves : source_color, filter_linear_mipmap_anisotropic, repeat_disable;
varying float grade;
varying vec3 plant_custom;
void vertex(){
	grade = clamp(VERTEX.y/5.0,0.0,1.0);
	plant_custom = COLOR.rgb;
	float w = MODEL_MATRIX[3].x*.413 + MODEL_MATRIX[3].z*.72;
	VERTEX.x += sin(w*.35+TIME*1.23+VERTEX.y*.73) * .085*pow(grade,1.5);
	VERTEX.z += sin(w*.82+TIME*1.33+VERTEX.y*.55) * .059*pow(grade,1.6);
}
void fragment(){
	vec4 leaf = texture(leaves,UV);
	if(leaf.a < .361){ discard; }
	vec3 green = mix(leaf.rgb,vec3(dot(leaf.rgb,vec3(.25,.55,.20))),.21);
	ALBEDO = green*plant_custom * (1.0 + .09*grade);
	ROUGHNESS = .87;
	SPECULAR = .24;
	BACKLIGHT = ALBEDO*.15;
}
