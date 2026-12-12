shader_type spatial;
render_mode unshaded, cull_disabled, shadows_disabled;
varying float enabled;

void vertex() {
	float progress = fract(INSTANCE_CUSTOM.y + TIME * (.19 + .26 * INSTANCE_CUSTOM.z));
	float spin = INSTANCE_CUSTOM.x * TAU + progress * 1.7;
	float radii = INSTANCE_CUSTOM.z * 1.8 + .491;
	vec3 o = vec3(cos(spin)*radii,(progress-.49)*2.9,sin(spin)*radii);
	enabled = sin(PI*progress) * (.65 + .35*sin(TIME*14.53+INSTANCE_CUSTOM.x*37.0));
	VERTEX *= max(.03,enabled) * (.42 + INSTANCE_CUSTOM.z*1.45);
	VERTEX += o;
}
void fragment() {
	ALBEDO = vec3(1.0,.36,.032);
	EMISSION = vec3(1.0,.49,.122)*(1.49*enabled + .28);
}
