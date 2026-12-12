shader_type spatial;
render_mode diffuse_burley, specular_schlick_ggx, cull_back;

uniform sampler2D meadow : source_color, repeat_enable, filter_linear_mipmap_anisotropic;
uniform sampler2D cliff : source_color, repeat_enable, filter_linear_mipmap_anisotropic;
uniform sampler2D gravel : source_color, repeat_enable, filter_linear_mipmap_anisotropic;
uniform sampler2D sand : source_color, repeat_enable, filter_linear_mipmap_anisotropic;
uniform sampler2D snow : source_color, repeat_enable, filter_linear_mipmap_anisotropic;
uniform sampler2D meadow_n : hint_normal, repeat_enable, filter_linear_mipmap_anisotropic;
uniform sampler2D cliff_n : hint_normal, repeat_enable, filter_linear_mipmap_anisotropic;
uniform sampler2D gravel_n : hint_normal, repeat_enable, filter_linear_mipmap_anisotropic;
uniform float planet_radius = 180.0;
uniform int quality = 1;
varying vec3 pos;
varying vec3 normal_world;
varying float orbit_view;

void vertex(){
	pos=(MODEL_MATRIX*vec4(VERTEX,1.0)).xyz;
	vec3 n=normalize(pos);
	orbit_view=smoothstep(35.,191.,length(CAMERA_POSITION_WORLD)-planet_radius);
	normal_world=normalize(mix(MODEL_NORMAL_MATRIX*NORMAL,n,orbit_view*.81));
	VERTEX-=n*(length(pos)-planet_radius)*orbit_view*.89;
}

vec3 rgb_tri(sampler2D tx, vec3 q, vec3 w){
	vec3 col=vec3(0.);
	if(w.x>.007)col+=w.x*texture(tx,q.zy).rgb;
	if(w.y>.007)col+=w.y*texture(tx,q.xz).rgb;
	if(w.z>.007)col+=w.z*texture(tx,q.xy).rgb;
	return col;
}

vec3 n_tri(sampler2D tx, vec3 q, vec3 w){
	vec3 g=vec3(0.);
	if(w.x>.007){vec2 r=texture(tx,q.zy).rg*2.-1.;g+=vec3(0.,r.y,r.x)*w.x;}
	if(w.y>.007){vec2 r=texture(tx,q.xz).rg*2.-1.;g+=vec3(r.x,0.,r.y)*w.y;}
	if(w.z>.007){vec2 r=texture(tx,q.xy).rg*2.-1.;g+=vec3(r.x,r.y,0.)*w.z;}
	return g;
}

float trail(vec2 p, vec2 a, vec2 b){
	vec2 d=b-a;
	return length(p-a-d*clamp(dot(p-a,d)/dot(d,d),0.0,1.0));
}

void fragment(){
	vec3 world_n=normalize(normal_world);
	vec3 n=normalize(pos);
	vec3 up=n;
	float local_top=step(planet_radius-0.6,pos.y)*(1.-smoothstep(27.,35.,length(pos.xz)));
	up=normalize(mix(up,vec3(0.,1.,0.),local_top));
	float slope=1.-clamp(dot(up,world_n),0.,1.);
	float alt=UV.x;
	float wet=UV.y;
	float cloud=sin(dot(pos,vec3(.147,-.209,.071))+sin(pos.z*.17)*.9)*.52+sin(dot(pos,vec3(.246,.233,-.314)))*.27;
	float mini=sin(pos.x*1.27+sin(pos.z*.9))+sin(pos.z*1.84+pos.y*.9);
	float day_bleaching=1.-abs(n.y);
	float raw_rock=slope*1.15+.012*alt+cloud*.072+mini*.011;
	float stone=smoothstep(.09,.38,raw_rock-.08)*(1.-orbit_view*.62);
	float frost=smoothstep(16.6,23.2,alt+cloud*2. + abs(n.y)*2.7-day_bleaching*5.-slope*17.);
	float coast=1.-smoothstep(-1.70,1.3,alt+cloud*.76);
	float darkwet=1.-smoothstep(-2.47,-1.39,alt);
	float camp_clay=local_top*max(1.-smoothstep(6.,9.0,length(pos.xz)+mini*.27),
		(1.-smoothstep(.64,2.1,trail(pos.xz,vec2(3.9,5.6),vec2(13.9,14.8))+mini*.26))*.96);
	camp_clay=max(camp_clay,local_top*(1.-smoothstep(1.25,3.0,trail(pos.xz,vec2(10.,11.),vec2(16.,16.))+mini*.28))*.67);
	vec3 w=pow(abs(world_n),vec3(4.0));
	w/=max(dot(w,vec3(1.)),.0001);
	float dist=length(VERTEX);
	float detail=1.-smoothstep(quality==2?34.:45.,quality==2?91.:118.,dist);
	float norm_fade=1.-smoothstep(quality==0?17.:12.,quality==0?54.:39.,dist);
	vec3 ads=mix(vec3(.204,.263,.148),vec3(.342,.363,.205),smoothstep(-.30,.42,wet+cloud*.21));
	ads=mix(ads,mix(vec3(.118,.215,.134),vec3(.325,.339,.191),smoothstep(-.29,.40,wet+cloud*.31)),orbit_view);
	vec3 bas=vec3(.39,.39,.344)*(1.+cloud*.104+mini*.016);
	vec3 dir=vec3(.34,.297,.245);
	vec3 sh=vec3(.52,.48,.386);
	vec3 ice=vec3(.755,.804,.825);
	if(detail>.015){
		if(stone<.998 && coast<.998 && frost<.998 && camp_clay<.998)
			ads=mix(ads,rgb_tri(meadow,pos*.63,w)*vec3(.864,1.17,.74)*(1.+wet*.30+cloud*.16),detail*.93);
		if(stone>.006)
			bas=mix(bas,rgb_tri(cliff,pos*.385,w)*vec3(1.27,1.26,1.18)*(1.+cloud*.16),detail*.94);
		if(camp_clay>.006)
			dir=mix(dir,rgb_tri(gravel,pos*.84,w)*vec3(1.09,1.00,.89),detail*.94);
		if(coast>.006)
			sh=mix(sh,rgb_tri(sand,pos*.943,w)*vec3(.97,.94,.86),detail*.83);
		if(frost>.006)
			ice=mix(ice,rgb_tri(snow,pos*.60,w)*vec3(.94,.985,1.0),detail*.64);
	}
	vec3 land=mix(mix(ads,bas,stone),dir,camp_clay);
	land=mix(land,sh*(1.-darkwet*.47),coast);
	land=mix(land,ice,frost);
	vec3 ts=vec3(.0);
	if(quality<2 && norm_fade>.005 && frost<.96 && coast<.985){
		vec3 m=vec3(0.),k=vec3(0.),b=vec3(0.);
		if(stone<.997 && camp_clay<.997)m=n_tri(meadow_n,pos*.63,w)*.63;
		if(stone>.006)k=n_tri(cliff_n,pos*.385,w)*.87;
		if(camp_clay>.006)b=n_tri(gravel_n,pos*.84,w)*.75;
		ts=mix(mix(m,k,stone),b,camp_clay)*norm_fade*(1.-frost)*(1.-coast*.75);
	}
	world_n=normalize(world_n+ts-world_n*dot(ts,world_n));
	NORMAL=normalize(mat3(VIEW_MATRIX)*world_n);
	ALBEDO=land;
	ROUGHNESS=clamp(.91-stone*.13-frost*.15-darkwet*coast*.34,0.2,1.);
	SPECULAR=.27+coast*darkwet*.11;
	AO=clamp(.98-slope*.16-cloud*.036,0.74,1.);
}
