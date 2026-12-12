shader_type sky;
float hash(vec2 p){
	vec3 p3=fract(vec3(p.xyx)*.1031);
	p3+=dot(p3,p3.yzx+33.33);
	return fract((p3.x+p3.y)*p3.z);
}
float val(vec2 p){
	vec2 i=floor(p),f=fract(p);
	f=f*f*(3.-2.*f);
	return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+vec2(1.)),f.x),f.y);
}
void sky() {
	vec3 ray=normalize(EYEDIR);
	float h=max(.0,ray.y);
	vec3 col=mix(vec3(.901,.932,.94),vec3(.308,.590,.782),smoothstep(.0,.55,h));
	col=mix(col,vec3(.178,.375,.676),smoothstep(.50,1.,h));
	vec2 p=ray.xz/(h+.125)*1.69;
	float f=.54*val(p)+.27*val(p*2.07+8.)+.13*val(p*4.14)+.06*val(p*8.32+8.);
	float cloud=smoothstep(.395,.71,f)*smoothstep(.035,.26,h);
	vec3 light_dir=normalize(vec3(-.5,.43,1.));
	float s=max(0.,dot(ray,light_dir));
	col=mix(col,mix(vec3(.75,.822,.907),vec3(1.19,1.16,1.068),f),cloud*.89);
	col+=vec3(.223,.172,.101)*(.46*pow(s,5.)+1.19*pow(s,120.)+3.3*pow(s,1450.));
	COLOR=col;
}
