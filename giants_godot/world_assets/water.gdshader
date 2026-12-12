shader_type spatial;
render_mode unshaded, cull_disabled;
varying vec3 world_point;
void vertex(){
	world_point=(MODEL_MATRIX*vec4(VERTEX,1.)).xyz;
}
void fragment(){
	vec3 eye=normalize(CAMERA_POSITION_WORLD-world_point);
	vec2 q=world_point.xz;
	q.y+=.33*sin(q.x*1.4+TIME*.34)+.195*cos(dot(q,vec2(1.82,2.85))+TIME*.4);
	q.x+=.23*sin(q.y*2.9+TIME*.25)+.3*cos(dot(q,vec2(2.28,4.98))-TIME*.62);
	float r=.35*sin(q.x*2.4+sin(q.y*.4+TIME*.75)+TIME*.7)+.32*sin(q.y*6.6-q.x*.5+TIME*1.4)+.23*sin(dot(q,vec2(.88,13.9))+TIME*2.5)+.10*sin(q.y*16.+q.x*6.2-TIME*1.1);
	float edge=pow(1.-clamp(eye.y+.12*r,0.,1.),3.);
	vec3 c=mix(vec3(.137,.369,.407),vec3(.636,.756,.768),edge)+vec3(.166,.118,.106)*r;
	float sun=smoothstep(.724,.949,r);
	c+=vec3(.57,.51,.42)*sun;
	ALBEDO=c;
}
