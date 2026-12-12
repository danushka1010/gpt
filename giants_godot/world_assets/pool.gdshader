shader_type spatial;
render_mode unshaded, blend_add, cull_disabled, shadows_disabled, depth_draw_never;
void fragment() {
	vec2 q = 2.0*(UV-0.5);
	float r = dot(q,q);
	float flicker = .93 + .046*sin(TIME*8.8)+.031*sin(TIME*19.3);
	ALBEDO = vec3(.94,.40,.14);
	ALPHA = .21*pow(max(0.,1.-r),2.20)*flicker;
}
