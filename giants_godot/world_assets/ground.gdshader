shader_type spatial;
render_mode cull_disabled, diffuse_burley;
uniform sampler2D needles_floor : source_color, filter_linear_mipmap_anisotropic, repeat_enable;
uniform sampler2D stone_floor : source_color, filter_linear_mipmap_anisotropic, repeat_enable;
uniform sampler2D trail_floor : source_color, filter_linear_mipmap_anisotropic, repeat_enable;
uniform sampler2D floor_detail : hint_normal, filter_linear_mipmap_anisotropic, repeat_enable;
varying vec3 local_point;
void vertex() {
	local_point = VERTEX;
}
void fragment() {
	vec2 p = local_point.xz;
	float d = length(VERTEX);
	vec3 turf = texture(needles_floor, UV * .235 + sin(p.yx*.068)*.09).rgb;
	vec3 coarse = texture(needles_floor, UV * .072 + vec2(.37,.22)).rgb;
	turf = mix(turf, coarse * .86, smoothstep(10.0,109.0,d)*.78);
	vec3 path = texture(trail_floor, UV*.246 + cos(p*.06)*.051).rgb * vec3(1.06,.95,.80);
	vec3 rock = texture(stone_floor, UV*.184).rgb * vec3(.83,.94,1.02);
	float mask = clamp(COLOR.r + (turf.g+.2)*sin(p.x*.7+p.y*.3)*.12, 0., 1.);
	vec3 soil=mix(turf * vec3(.90,1.01,.78), path, mask);
	ALBEDO = mix(rock, soil, COLOR.b) * COLOR.g;
	ROUGHNESS = .97 - (1.0-COLOR.b)*.22;
	SPECULAR = .25;
	NORMAL_MAP = texture(floor_detail, UV*.265).rgb;
	NORMAL_MAP_DEPTH = mix(.45,.18,smoothstep(15.0,75.0,d));
}
