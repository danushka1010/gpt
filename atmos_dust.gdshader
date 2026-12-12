shader_type spatial;
render_mode unshaded, cull_disabled, fog_disabled, shadows_disabled, depth_draw_never;

uniform vec3 eye;
uniform vec3 gaze;
uniform vec3 radial_up;
uniform float clock_s;
uniform float dust_amount;
uniform float heat;
varying float visibility;
varying float amber;

void vertex() {
	// Wrap motion well past the visible range; the points do not stick to the camera.
	vec3 seed = MODEL_MATRIX[3].xyz;
	float chance = fract(dot(seed,vec3(.471,.218,.617)));
	vec3 drift = radial_up*(.102+.054*chance)*clock_s;
	drift += .17*vec3(sin(seed.x+clock_s*.81),sin(seed.z+clock_s*.29),sin(seed.y+clock_s*.67));
	vec3 rel = mod(seed+drift-eye+vec3(9.0),vec3(18.0))-vec3(9.0);
	float dist = max(.001,length(rel));
	float aim = dot(rel/dist,gaze);
	float beam = smoothstep(.77,.995,aim);
	float range_fade = smoothstep(.43,1.12,dist) * (1.0-smoothstep(3.7,8.9,dist));
	visibility = beam*range_fade*dust_amount*(.30+.70*chance);
	amber = heat*.42+chance*.35;
	float size = mix(.010,.036,chance*chance) * (.89+.11*sin(clock_s*2.0+seed.x));
	vec3 right = INV_VIEW_MATRIX[0].xyz;
	vec3 up = INV_VIEW_MATRIX[1].xyz;
	vec3 p = eye+rel + size*(right*VERTEX.x+up*VERTEX.y);
	POSITION = PROJECTION_MATRIX * VIEW_MATRIX * vec4(p,1.);
}

void fragment() {
	float r = length(UV-vec2(.5));
	float mote = (1.0-smoothstep(.172,.50,r))*.64 + (1.0-smoothstep(.064,.195,r))*.36;
	vec3 luminance = mix(vec3(.95,.938,.869),vec3(.99,.671,.40),amber);
	ALBEDO = OUTPUT_IS_SRGB ? luminance : pow(luminance,vec3(2.2));
	ALPHA = mote*visibility;
}
