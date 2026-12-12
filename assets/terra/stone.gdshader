shader_type spatial;
render_mode diffuse_burley, specular_schlick_ggx;
uniform sampler2D cliff : source_color, repeat_enable, filter_linear_mipmap_anisotropic;
uniform sampler2D cliff_n : hint_normal, repeat_enable, filter_linear_mipmap_anisotropic;
varying vec3 p;
varying vec3 n;
void vertex(){
	p=VERTEX;
	n=NORMAL;
}
void fragment(){
	vec3 w=pow(abs(normalize(n)),vec3(3.4));
	w/=max(dot(w,vec3(1.)),.0001);
	vec3 q=p*.74;
	vec3 c=texture(cliff,q.zy).rgb*w.x+texture(cliff,q.xz).rgb*w.y+texture(cliff,q.xy).rgb*w.z;
	vec2 a=(texture(cliff_n,q.zy).rg*2.-1.)*w.x;
	vec2 b=(texture(cliff_n,q.xz).rg*2.-1.)*w.y;
	vec2 d=(texture(cliff_n,q.xy).rg*2.-1.)*w.z;
	vec3 normal_p=normalize(n+(vec3(0.,a.y,a.x)+vec3(b.x,0.,b.y)+vec3(d.x,d.y,0.))*.80);
	NORMAL=normalize(mat3(VIEW_MATRIX)*MODEL_NORMAL_MATRIX*normal_p);
	ALBEDO=c*COLOR.rgb*1.28;
	SPECULAR=.22;
	AO=.95;
	ROUGHNESS=.91;
}
