shader_type spatial;
render_mode cull_disabled, diffuse_lambert_wrap, specular_disabled;
varying vec3 basepoint;
varying float blade;
void vertex(){
	basepoint=MODEL_MATRIX[3].xyz;
	blade=UV.y;
	float a=sin(TIME*1.85+basepoint.x*.93+basepoint.z*.85);
	float b=sin(TIME*3.97+basepoint.z*2.45+VERTEX.y*11.2);
	VERTEX.x+=(a*.038+b*.022)*blade*blade;
	VERTEX.z+=.019*a*blade*blade;
}
void fragment(){
	float grain=.91+.09*sin(UV.x*18.+UV.y*29.);
	ALBEDO=COLOR.rgb*grain*mix(vec3(.55,.61,.40),vec3(1.,1.,.82),blade);
	ROUGHNESS=.99;
	EMISSION=ALBEDO*.054;
}
