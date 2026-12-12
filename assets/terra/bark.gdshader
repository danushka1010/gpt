shader_type spatial;
render_mode diffuse_burley, specular_disabled;
uniform sampler2D bark : source_color, repeat_enable, filter_linear_mipmap_anisotropic;
varying vec3 p;
varying vec3 wn;
void vertex(){
	p=VERTEX;
	wn=NORMAL;
}
void fragment(){
	vec3 f=pow(abs(normalize(wn)),vec3(4.0));
	f/=max(dot(f,vec3(1.)),.001);
	vec3 c=texture(bark,p.zy*vec2(.53,.31)).rgb*f.x+texture(bark,p.xz*.50).rgb*f.y+
		texture(bark,p.xy*vec2(.53,.31)).rgb*f.z;
	ALBEDO=c*COLOR.rgb*vec3(.84,.82,.72);
	ROUGHNESS=.95;
}
