shader_type spatial;
render_mode unshaded, cull_disabled, shadows_disabled;
uniform sampler2D fan : filter_linear_mipmap_anisotropic, repeat_disable;
void vertex(){
	float w=MODEL_MATRIX[3].x*.38+MODEL_MATRIX[3].z*.39;
	float scale = pow(clamp(VERTEX.y/4.85,0.0,1.0),1.55);
	VERTEX.x += scale * (.054*sin(.37*w+TIME*1.67)+.012*sin(w*1.6+TIME*2.35));
	VERTEX.z += scale * (.026*sin(.52*w+TIME*1.49));
}
void fragment(){
	vec4 fan_map = texture(fan, UV);
	if(fan_map.a < .405){discard;}
	ALBEDO = COLOR.rgb * fan_map.rgb;
}
