shader_type spatial;
render_mode diffuse_burley, specular_schlick_ggx;

uniform float plateau = 180.0;
uniform sampler2D grain: filter_linear_mipmap_anisotropic, repeat_enable;
varying vec3 mine_pos;
varying vec3 mine_norm;

float cellhash(vec3 p) {
	p = fract(p * vec3(.3183099, .3678794, .2545437) + vec3(.137,.529,.799));
	p += dot(p, p.yzx + 19.19);
	return fract((p.x + p.y) * p.z);
}

float texture3(vec3 p) {
	vec3 b = floor(p);
	vec3 q = fract(p);
	q = q*q*(3.0-2.0*q);
	return mix(
		mix(mix(cellhash(b),cellhash(b+vec3(1,0,0)),q.x),
		    mix(cellhash(b+vec3(0,1,0)),cellhash(b+vec3(1,1,0)),q.x),q.y),
		mix(mix(cellhash(b+vec3(0,0,1)),cellhash(b+vec3(1,0,1)),q.x),
		    mix(cellhash(b+vec3(0,1,1)),cellhash(b+vec3(1,1,1)),q.x),q.y),q.z);
}

void vertex() {
	mine_pos = (MODEL_MATRIX * vec4(VERTEX,1.0)).xyz;
	mine_norm = normalize(MODEL_NORMAL_MATRIX * NORMAL);
}

vec3 grains(vec3 p,vec3 n) {
	vec3 b = pow(abs(n),vec3(4.0));
	b /= max(0.001,b.x+b.y+b.z);
	return texture(grain,p.zy).rgb*b.x + texture(grain,p.xz).rgb*b.y + texture(grain,p.xy).rgb*b.z;
}

void fragment() {
	vec3 p = mine_pos + vec3(1.143,31.54,-.724);
	float broad = texture3(p * 1.28);
	float mid = texture3(p * vec3(4.8,8.7,4.8) + broad * .78);
	vec3 detail = grains(p*vec3(.64,.78,.64) + vec3(broad*.035,0.0,mid*.045), normalize(mine_norm));
	float pebble = detail.g;
	float sand = detail.b;
	float coarsegrain = detail.r;
	float fine_vis = 1.0 - smoothstep(.013,.082,length(fwidth(p)));
	sand = mix(.5,sand,fine_vis);
	float row = p.y * 3.45 + .5 * broad + .35 * sin(p.x * .74 + p.z * .45) + .13 * sin(p.z*2.17+p.x*1.58);
	float lamina = 1.0 - smoothstep(.015,.148,abs(fract(row) - .5));
	float aeon = .86 + (sin(TAU*(row*.57 + mid*.17))*.096 - lamina*.071) * (1.0 - abs(mine_norm.y)*.67);
	float coarse = .63 + broad * .235 + mid * .18 + (sand-.48) * .19 + pebble*.28;
	float facet = smoothstep(.57,.72,pebble*.70 + mid*.30);
	float fracture = (1.0 - smoothstep(.027,.085,abs(.5-mid + .115 * broad))) * .38 + .62*(1.0-smoothstep(.30,.53,coarsegrain));
	vec3 ore = COLOR.rgb;
	ALBEDO = ore * aeon * coarse + facet*.035*vec3(1.0,.76,.58);
	float lip = smoothstep(plateau-.16,plateau-.014,mine_pos.y) * smoothstep(.62,.87,mine_norm.y);
	float dirt = smoothstep(.35,.67,broad*.68+.32*pebble);
	vec3 turf = mix(vec3(.182,.159,.091),vec3(.230,.245,.092),dirt);
	turf = mix(turf,vec3(.246,.225,.184),smoothstep(3.7,5.55,length(mine_pos.xz))*.82);
	turf *= .88 + sand * .15 + facet * .37;
	ALBEDO = mix(ALBEDO, turf, lip * .88);
	ROUGHNESS = clamp(.952 - COLOR.a * .85 - facet*.16 + sand*.085,.37,.98);
	METALLIC = COLOR.a * .36;
	float hot = 1.0 - smoothstep(6.0,13.0,mine_pos.y);
	float molten = 1.0 - smoothstep(.016,.063,abs(.51-broad + (mid-.5)*.26));
	molten *= smoothstep(.43,.66,coarsegrain + .12 * (mid-.5)) * (.32 + .68*mid);
	vec3 ember = mix(vec3(1.0,.14,.012),vec3(1.0,.52,.11),facet);
	EMISSION = ore * COLOR.a * (.028 + facet*.41 + fracture*.22) * (1.0-hot) + ember * (fracture * facet * .19 + lamina * .035 + molten * .74) * hot;
	float height_gradient = broad*.027 + mid*.009 + coarsegrain*.020 + sand*.0011*fine_vis - lamina*.002;
	vec3 ddx = dFdx(VERTEX);
	vec3 ddy = dFdy(VERTEX);
	vec3 v0 = cross(ddy,NORMAL);
	vec3 v1 = cross(NORMAL,ddx);
	float det = dot(ddx,v0);
	vec3 slope = dFdx(height_gradient)*v0 + dFdy(height_gradient)*v1;
	vec3 perturb = sign(det) * slope / max(abs(det), .00001);
	NORMAL = normalize(NORMAL - perturb * min(1.0,.84/max(.001,length(perturb))));
}
