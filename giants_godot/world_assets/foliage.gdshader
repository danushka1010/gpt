shader_type spatial;
render_mode unshaded, cull_disabled, shadows_disabled;
uniform sampler2D fan : filter_linear_mipmap, repeat_disable;

void vertex() {
	vec3 root = MODEL_MATRIX[3].xyz;
	float w = root.x*.38 + root.z*.39;
	float t = clamp(VERTEX.y/4.85,0.,1.);
	float sway = t*t*(.7+.3*UV.y);
	VERTEX.x += sway*(.055*sin(.37*w+TIME*1.67)+.013*sin(w*1.6+TIME*2.35));
	VERTEX.z += sway*.027*sin(.52*w+TIME*1.49);
	// Upper branches pick up warm window light. Lower branches stay cool teal.
	float amber = smoothstep(.018,.146,COLOR.r-COLOR.g);
	float sunny = dot((MODEL_MATRIX*vec4(VERTEX,0.)).xz,vec2(-.66,.75));
	float limb = .956 + .11*t + .076*clamp(sunny,-1.,1.);
	vec3 shade = mix(vec3(.940,.963,1.046),vec3(1.054,.964,.991),amber);
	COLOR.rgb *= limb*shade;
}
void fragment(){
	vec4 bristles = texture(fan, UV);
	if (bristles.a < .392) { discard; }
	ALBEDO = COLOR.rgb * bristles.rgb;
}
