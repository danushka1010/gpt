shader_type spatial;
render_mode cull_back, diffuse_burley, specular_schlick_ggx;
void fragment() {
	float shine = max(.0, dot(normalize(NORMAL),normalize(VIEW)));
	float flash = pow(max(0.0,dot(reflect(-normalize(VIEW),normalize(NORMAL)), normalize(vec3(.63,.31,.69)))),8.0);
	ALBEDO = COLOR.rgb*(.83 + .17*shine + .26*flash);
	ROUGHNESS = .55 - .37*COLOR.a;
	METALLIC = .12 + .38*COLOR.a;
	EMISSION = COLOR.rgb*COLOR.a*(.04 + .055*flash + .071*pow(1.0-shine,2.));
}
