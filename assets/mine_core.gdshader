shader_type spatial;
render_mode unshaded, cull_back;
varying vec3 iron_surface;

float hash(vec3 p) {
	p = fract(p * vec3(.3183,.3678,.2545) + vec3(.81,.58,.24));
	p += dot(p, p.zxy + 19.19);
	return fract((p.x + p.y) * p.z);
}
float noise3(vec3 p) {
	vec3 a = floor(p);
	vec3 f = fract(p);
	f = f*f*(3.0-2.0*f);
	return mix(
		mix(mix(hash(a),hash(a+vec3(1,0,0)),f.x),
		    mix(hash(a+vec3(0,1,0)),hash(a+vec3(1,1,0)),f.x),f.y),
		mix(mix(hash(a+vec3(0,0,1)),hash(a+vec3(1,0,1)),f.x),
		    mix(hash(a+vec3(0,1,1)),hash(a+vec3(1,1,1)),f.x),f.y),f.z);
}

void vertex() {
	float k = noise3(VERTEX*6.8+TIME*.061);
	VERTEX *= .97 + k*.063 + cos(TIME*2.3)*.019;
	iron_surface = VERTEX;
}
void fragment() {
	float time = TIME*.20;
	vec3 p = iron_surface;
	vec3 drift = vec3(noise3(p*3.4 + vec3(0.0,-time,0.0)),
		noise3(p*3.35 + vec3(4.0,0.0,time)),
		noise3(p*3.67 + vec3(time,-1.6,2.6)));
	float first = noise3(p*6.3 + drift*1.92 - vec3(0.0,time*.7,0.0));
	float second = noise3(p*18.4 + drift*.56 + vec3(0.0,time,0.0));
	float third = noise3(p*67.0 - vec3(0.0,time*.93,0.0));
	float result = abs(first-.528 + .055*(second-.5));
	float crust = smoothstep(.026,.097,result);
	float heat = 1.0-smoothstep(.011,.097,result);
	float spots = smoothstep(.62,.96,third) * .67 + second*.39;
	vec3 tempered = mix(vec3(.13,.020,.008),vec3(1.0,.217,.021),.38 + .55 * spots);
	vec3 liquid = mix(vec3(1.0,.317,.046), vec3(1.0,.90,.49),pow(heat,.8));
	float fresnel = pow(clamp(1.0-dot(normalize(NORMAL),normalize(VIEW)),0.0,1.0),2.6);
	ALBEDO = mix(liquid,tempered,crust) * (.95 + third*.13);
	EMISSION = liquid * (heat*1.85 + fresnel*.71 + .14) * (.95 + .17 * sin(TIME*2.3));
}
