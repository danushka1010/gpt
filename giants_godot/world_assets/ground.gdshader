shader_type spatial;
render_mode cull_disabled, diffuse_lambert;
uniform sampler2D pigment : filter_linear_mipmap_anisotropic, repeat_enable;
void fragment(){
	vec3 grain = texture(pigment, UV).rgb;
	vec3 tint=COLOR.rgb *(.79+.26*grain);
	// Consider most of the hue baked; retain sunlight and player shadow on top.
	ALBEDO=tint*.37;
	EMISSION=tint*.61;
	ROUGHNESS=1.;
	SPECULAR=0.13;
}
