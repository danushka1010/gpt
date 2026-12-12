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
	vec3 col=mix(vec3(.78,.83,.79),vec3(.29,.57,.71),smoothstep(.0,.64,h));
	col=mix(col,vec3(.21,.42,.67),smoothstep(.52,1.,h));
	vec2 p=ray.xz/(h+.18)*1.43;
	float f=.56*val(p)+.27*val(p*2.07+8.)+.12*val(p*4.14)+.05*val(p*8.32+8.);
	float cloud=smoothstep(.41,.71,f)*smoothstep(.03,.33,h);
	vec3 light_dir=normalize(vec3(-.49,.40,1.));
	float s=max(0.,dot(ray,light_dir));
	col=mix(col,mix(vec3(.78,.81,.75),vec3(.99,.97,.87),f),cloud*.56);
	col+=vec3(.085,.062,.021)*(.51*pow(s,5.)+.9*pow(s,120.)+1.3*pow(s,800.));
	COLOR=col;
}
