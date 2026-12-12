shader_type spatial;
render_mode cull_disabled, diffuse_lambert, specular_disabled;

// Inputs are masks, not sRGB pictures. Each channel is a different material:
// red = moss and straw, green = eroded path & gravel, blue = fractured shale.
uniform sampler2D pigment : filter_linear_mipmap_anisotropic, repeat_enable;
uniform sampler2D wash : filter_linear_mipmap, repeat_enable;
varying vec2 terrain_pos;
varying float brush_detail;
void vertex() {
	vec3 wp = (MODEL_MATRIX * vec4(VERTEX,1.0)).xyz;
	terrain_pos = wp.xz;
	// Reduce high-frequency paint beyond its readable scale, not visibility.
	brush_detail = 1.0 - .83 * smoothstep(52.,182.,distance(CAMERA_POSITION_WORLD,wp));
}
void fragment() {
	// Shared world coordinates keep the irregular edges continuous at chunk seams.
	vec2 p = terrain_pos;
	vec3 pools = texture(wash, p * .0391).rgb - vec3(.5);
	vec2 swatch = p*.162 + pools.yz*.16;
	vec3 fine = texture(pigment, swatch).rgb - vec3(.51);
	vec3 broad = texture(pigment, vec2(-p.y + p.x*.36, p.x + p.y*.36)*.076 + pools.zy*.15).rgb - vec3(.51);
	float path = smoothstep(.11,.90, UV.x + pools.r*.26 + fine.r*.24);
	float flint = smoothstep(.14,.87, UV.y + pools.g*.30 + fine.b*.19);
	vec3 weights = vec3((1.0-path)*(1.0-flint),path*(1.0-flint),flint);
	float relief = dot(weights, fine*vec3(.46,.55,.49) + broad*vec3(.23,.19,.28));
	// Keep the HTML's sunlit yellow-green turf, umber tracks and cool stone;
	// shadow and elevation palettes remain baked into COLOR by the world builder.
	vec3 grass = vec3(.985,1.025,.934) + pools.b*vec3(.17,.056,-.14);
	vec3 clay = vec3(1.058,1.019,.966) + fine.g*vec3(-.063,.018,.112);
	vec3 rock = vec3(.970,.998,1.032) + pools.g*vec3(-.066,.004,.11);
	vec3 tint = COLOR.rgb * (grass*weights.x + clay*weights.y + rock*weights.z);
	tint *= 1.044 + brush_detail*(relief + .114*pools.r + .11*pools.g);
	ALBEDO = tint*.39;
	EMISSION = tint*.62;
	ROUGHNESS = 1.;
}
