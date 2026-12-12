shader_type spatial;
render_mode unshaded, cull_disabled, shadows_disabled;
// UV.x is flex at the tip; UV.y encodes the near-detail fade distance.
// Chunk removal happens beyond this fade, so flowers do not pop on the skyline.
void vertex(){
	vec3 root = MODEL_MATRIX[3].xyz;
	float radial = distance(root, CAMERA_POSITION_WORLD);
	float reach = UV.y;
	float size = 1.0-smoothstep(reach*.69, reach, radial);
	float wind = .48*root.x+.77*root.z;
	float breeze = sin(wind*.68+TIME*1.79)+.37*sin(wind*1.8-TIME*2.43);
	VERTEX.xz += vec2(.052,.019)*breeze*UV.x;
	VERTEX *= size;
}
void fragment(){
	ALBEDO = COLOR.rgb;
}
