shader_type spatial;
render_mode unshaded, blend_add, depth_draw_never, cull_disabled, shadows_disabled;
void vertex() {
	MODELVIEW_MATRIX = VIEW_MATRIX * mat4(vec4(INV_VIEW_MATRIX[0].xyz,0.0),vec4(INV_VIEW_MATRIX[1].xyz,0.0),vec4(INV_VIEW_MATRIX[2].xyz,0.0),MODEL_MATRIX[3]);
}
void fragment() {
	float r = length(2.0*UV - 1.0);
	ALBEDO = mix(vec3(1.0,.213,.022), vec3(1.0,.66,.18), 1.0-smoothstep(.15,.59,r));
	ALPHA = exp(-4.1*r*r) * (1.0-smoothstep(.63,1.0,r)) * (.43 + .065*sin(TIME*2.3));
}
