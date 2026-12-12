shader_type spatial;
render_mode unshaded, cull_back, fog_disabled, shadows_disabled, depth_draw_never;

// The survey view sees a thin, drifting cloud deck without ground-scale height exaggeration.
uniform sampler3D clouds : repeat_enable, filter_linear;
uniform vec3 eye;
uniform vec3 sun_dir;
uniform float clock_s;
uniform float veil_strength;
varying vec3 world_p;

void vertex() {
	world_p = (MODEL_MATRIX * vec4(VERTEX,1.0)).xyz;
}

void fragment() {
	vec3 n = normalize(world_p);
	float mu = dot(n,normalize(eye-world_p));
	float lit = dot(n,sun_dir);
	float terminator = smoothstep(-.082,.19,lit);
	vec3 q = n*.48+vec3(.265+clock_s*.0011,.415,.62+clock_s*.0004);
	vec3 circs = texture(clouds,q).rgb;
	float turbulence = texture(clouds,n*1.28+q*1.57).r;
	vec3 form = texture(clouds,n*1.84+vec3(q.y+circs.g*.17,q.z,q.x+turbulence*.12)).rgb;
	float weather = (circs.r+.25*turbulence)*.7 + (form.r*.70+form.g*.30)*.41;
	float coverage = smoothstep(.598,.744,weather) * (.5+.5*smoothstep(.24,.72,form.b));
	float limb = smoothstep(.105,.36,mu);
	float lighting = mix(.56,1.0,smoothstep(.063,.79,lit));
	vec3 cloud_tone = mix(vec3(.11,.145,.25),vec3(.95,.969,1.0),terminator) * lighting;
	ALBEDO = OUTPUT_IS_SRGB ? cloud_tone : pow(cloud_tone,vec3(2.2));
	ALPHA = coverage*limb*veil_strength*(.36+terminator*.46);
}
