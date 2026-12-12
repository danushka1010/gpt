shader_type spatial;
render_mode unshaded, cull_front, fog_disabled, shadows_disabled, depth_draw_never;

// Near-surface sky in a camera-centered shell. The cloud volume itself is fixed to
// the planet, so two views moving across the landscape see the same cloud bank.
uniform sampler3D clouds : repeat_enable, filter_linear;
uniform vec3 eye = vec3(13.0,182.0,13.0);
uniform vec3 sun_dir = vec3(.629,.622,-.465);
uniform float planet_radius = 180.0;
uniform float clock_s = 0.0;
uniform float buried = 0.0;
uniform int quality = 0;
varying vec3 dome_world;

void vertex() {
	dome_world = (MODEL_MATRIX * vec4(VERTEX,1.0)).xyz;
}

vec2 hits(vec3 org, vec3 ray, float rad) {
	float u = dot(org,ray);
	float dd = u*u - dot(org,org) + rad*rad;
	if (dd < 0.0) { return vec2(-1.0); }
	float k = sqrt(dd);
	return vec2(-u-k,-u+k);
}

vec2 cloud_interval(vec3 org, vec3 ray, float inner, float outer, float eye_len) {
	vec2 a = hits(org,ray,outer);
	vec2 b = hits(org,ray,inner);
	float near_t = max(0.0,a.x);
	float far_t = a.y;
	if (eye_len <= inner) {
		near_t = max(near_t,b.y);
	} else if (b.x >= 0.0) {
		far_t = min(far_t,b.x);
	}
	return vec2(near_t,far_t);
}

float cld_density(vec3 p, float h, vec3 drift, bool use_detail) {
	vec3 v = texture(clouds,p*.00585+drift).rgb;
	float cap = .67 + .28 * smoothstep(.43,.72,v.r);
	float profile = smoothstep(.018,.218,h) * (1.0 - smoothstep(cap,.994,h));
	// Form cloud banks with a broad coherent field; erode edges with cellular detail.
	float d = v.r*.79+v.g*.21 - .523;
	d += (v.b-.51)*(.17+.12*h);
	if (use_detail && d>-.05) {
		float edge_billowing = texture(clouds,p*.01877+drift*.81+vec3(.73,.13,.41)).g;
		d += (edge_billowing-.53)*.133*(1.0-smoothstep(.02,.22,d));
	}
	return max(0.0,d*6.25)*profile;
}

float star_hash(vec3 p) {
	p = fract(p*.31781+vec3(.082,.197,.413));
	p += dot(p,p.yzx+17.31);
	return fract((p.x+p.y)*p.z);
}

vec3 tone(vec3 v) {
	return OUTPUT_IS_SRGB ? v : pow(max(v,vec3(0.0)),vec3(2.2));
}

void fragment() {
	vec3 ray = normalize(dome_world-eye);
	float r = max(1e-3,length(eye));
	vec3 up = (r>5.0) ? eye/r : vec3(0.0,1.0,0.0);
	float view_el = dot(ray,up);
	float sun_el = dot(up,sun_dir);
	float sun_dot = clamp(dot(ray,sun_dir),0.0,1.0);
	float day = smoothstep(-.16,.22,sun_el);
	float golden = exp(-11.7*abs(sun_el-.019))*smoothstep(-.20,-.035,sun_el);
	float alt = max(r-planet_radius,0.0);
	float ratio = min(1.0,planet_radius / max(1.0,r));
	float dip = sqrt(max(0.0,1.0-ratio*ratio));
	float h = max(view_el + dip*.73,0.0);
	float sky_h = (1.0-exp(-h*4.35))*.96;
	float thin_air = smoothstep(4.0,78.0,alt);
	float orbital = smoothstep(20.0,120.0,alt);
	float cloudfade = 1.0-smoothstep(20.0,86.0,alt);
	float toward_sun = pow(sun_dot,8.0);
	vec3 clear_hz = mix(vec3(.64,.755,.84),vec3(.88,.79,.66),toward_sun*.57);
	vec3 clear_top = mix(vec3(.130,.342,.621),vec3(.235,.441,.678),golden*.57);
	vec3 dusk_hz = mix(vec3(.114,.191,.319),vec3(.830,.439,.238),golden*.87);
	vec3 dusk_top = vec3(.027,.066,.157);
	vec3 clr = mix(mix(dusk_hz,dusk_top,sky_h),mix(clear_hz,clear_top,sky_h),day);
	float mie = min(.32,(.028/pow(max(.061,1.0-sun_dot),.93)));
	vec3 rim_tint = mix(vec3(1.0,.607,.309),vec3(1.0,.885,.654),smoothstep(.02,.56,sun_el));
	clr = mix(clr,rim_tint,day*mie*(.84+.16*exp(-h*3.0)));
	clr = mix(clr,vec3(.004,.008,.022),orbital);
	float silhouette = planet_radius > 1.0 ? max(dip,.023) : .02;
	float limb = exp(-abs(view_el+silhouette)*(16.0+175.0*orbital)) * thin_air;
	clr += mix(vec3(.080,.175,.312),vec3(.178,.293,.436),day)*limb*.66;
	// Tiny sun disk with analytical forward scatter rather than an enormous sprite.
	vec2 ground = hits(eye,ray,max(planet_radius-.8,1.0));
	float planetary_occlusion = (ground.x>0.0 && ground.y>0.0) ? 0.0 : 1.0;
	clr += rim_tint*planetary_occlusion * (smoothstep(.999973,.999989,sun_dot)*1.38
		+ pow(sun_dot,88.0)*.164*(1.0-orbital) + pow(sun_dot,630.0)*.135);

	// Shadowed half of the planet and the scenic orbit can reveal a sparse starfield.
	if (quality < 2 && (day < .62 || orbital > .36)) {
		vec3 p = ray*225.0;
		vec3 id = floor(p);
		float s = star_hash(id);
		float dotspot = 1.0-smoothstep(.027,.172,length(fract(p)-vec3(.5)));
		float stars = dotspot * smoothstep(.986,1.0,s) * max(1.0-day*1.72,orbital*.91);
		clr += vec3(.675,.764,.886)*stars*planetary_occlusion;
	}

	if (buried<.987 && cloudfade>.001 && (planetary_occlusion > 0.0 || view_el>-.12)) {
		// Thin high cirrus: anisotropic fibers drift independently of the lower deck.
		float t_high = hits(eye,ray,planet_radius+71.0).y;
		if (t_high>=0.0 && r<planet_radius+115.0) {
			vec3 p = eye+ray*t_high;
			vec3 wispy = vec3(p.x-p.z*.30,p.y*.42,p.z+p.x*.19)*vec3(.0068,.009,.019);
			vec3 w = texture(clouds,wispy+vec3(.39+clock_s*.0034,.13,.91-clock_s*.00067)).rgb;
			float cirrus = smoothstep(.548,.739,.68*w.r+.32*w.g)*(.33 + .09*toward_sun);
			float cirrus_sky = 1.0-smoothstep(34.0,360.0,t_high)*.52;
			vec3 cir_tint = mix(vec3(.22,.23,.329),vec3(.884,.917,.955),day);
			clr = mix(clr,cir_tint,cirrus*cirrus_sky*cloudfade);
		}

		float c0 = planet_radius+30.0;
		float c1 = planet_radius+53.0;
		vec2 seg = cloud_interval(eye,ray,c0,c1,r);
		float len = seg.y-seg.x;
		if (len>0.0) {
			float T = 1.0;
			vec3 C = vec3(0.0);
			int count = (quality==0) ? 10 : ((quality==1)?6:4);
			float dl = len/float(count);
			float horizon_fade = 1.0-smoothstep(62.0,185.0,seg.x)*.70;
			vec3 drift = vec3(.207+clock_s*.00146,.071,.619+clock_s*.00039);
			vec3 cloud_dark = mix(vec3(.093,.108,.154),vec3(.461,.555,.665),day);
			vec3 cloud_bright = mix(vec3(.35,.274,.263),vec3(1.0,.976,.921),day);
			cloud_bright = mix(cloud_bright,vec3(1.0,.718,.475),golden*.56*toward_sun);
			for (int i=0; i<10; i++) {
				if (i>=count || T < .017) { break; }
				float t = seg.x + (float(i)+.53)*dl;
				vec3 p = eye+ray*t;
				float h_local = clamp((length(p)-c0)/(c1-c0),0.0,1.0);
				float dens = cld_density(p,h_local,drift,quality==0);
				if (dens>.006) {
					float shade;
					if (quality<2) {
						vec3 toward = p+sun_dir*5.8;
						float h_light = (length(toward)-c0)/(c1-c0);
						float sun_density = cld_density(toward,h_light,drift,false);
						shade = clamp(.16+.62*exp(-sun_density*1.38)+.27*h_local+.18*toward_sun-.14*dens,0.0,1.0);
					} else {
						shade = clamp(.54+.31*h_local+.16*toward_sun-.20*dens,0.0,1.0);
					}
					vec3 lit = mix(cloud_dark,cloud_bright,shade);
					lit = mix(clr,lit,horizon_fade);
					float da = 1.0-exp(-dens*dl*.273);
					C += lit*T*da;
					T *= 1.0-da;
				}
			}
			clr = mix(clr,clr*T + C,cloudfade);
		}
	}

	// Let the headlamp do the work below the surface; don't turn distant gaps solid black.
	vec3 cavity_color = mix(vec3(.018,.025,.034),vec3(.030,.040,.056),max(view_el,0.0));
	clr = mix(clr,cavity_color,buried);
	float dither = fract(52.9829189*fract(dot(FRAGCOORD.xy,vec2(.06711056,.00583715))))-.5;
	ALBEDO = tone(max(clr+vec3(dither*.0032),vec3(0.0)));
	// Render sky after depth-writing geometry, before other blended effects.
	ALPHA = 1.0;
}
