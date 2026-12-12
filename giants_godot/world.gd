class_name StoneCradleWorld
extends Node3D
## A deterministic valley. Animated impacts are local scenery, not bodies that
## can push back on the player. Pine hit queries visit only nearby grid cells.

const GRANITE = preload("res://world_assets/granite.webp")
const ROCK_NORMAL = preload("res://world_assets/granite_n.webp")
const MOSS = preload("res://world_assets/moss.webp")
const MOSS_N = preload("res://world_assets/moss_n.webp")
const ROAD = preload("res://world_assets/path.webp")
const BARK = preload("res://world_assets/bark.jpg")
const LEAVES = preload("res://world_assets/needles.webp")
const SKY_PHOTO = preload("res://world_assets/sky.jpg")
const TERRAIN_SH = preload("res://world_assets/ground.gdshader")
const FOLIAGE_SH = preload("res://world_assets/foliage.gdshader")
const WATER_SH = preload("res://world_assets/water.gdshader")
const HEARTH_SH = preload("res://world_assets/hearth.gdshader")
const START := Vector3.ZERO
const GRID := 1.38
const NX := 181
const NZ := 167
const OX := -124.2
const OZ := -41.4
const LAKE_LEVEL := -0.63
const PINE_HEIGHT := 5.02
const TREE_CELL := 4.0
const CLEARINGS: Array[Vector3] = [Vector3(0,20,19),Vector3(0,20,29),Vector3(3,15,44),
	Vector3(-5,25,59),Vector3(9,15,79),Vector3(3,20,103),Vector3(0,25,126),Vector3(-8,30,149),
	Vector3(-37,20,56),Vector3(-61,30,114),Vector3(-31,20,106),Vector3(46,25,60),Vector3(67,30,94),Vector3(48,25,132)]
var spawn := START
var editor_origin := START
var amber: Array[Dictionary] = []
var last_hit_position := Vector3.INF
var pine_count := 0
var felled_count := 0
var random := RandomNumberGenerator.new()
var noise := FastNoiseLite.new()
var heights := PackedFloat32Array()
var ground_shade := PackedFloat32Array()
var tree_map: Dictionary = {}
var trees: Array[Pine] = []
var formations: Array[Vector3] = []
var falling: Array[Pine] = []
var dead: Array[Node3D] = []
var cave: Node3D
var woodland: Node3D
var hearth_lights: Array[OmniLight3D] = []
var sky_pal: Environment
var sun: DirectionalLight3D
var stone: StandardMaterial3D
var bronze: StandardMaterial3D
var soil: ShaderMaterial
var wood: StandardMaterial3D
var snapped: StandardMaterial3D
var pine_skin: ShaderMaterial
var crystal: StandardMaterial3D
var lichen: StandardMaterial3D
var calm_time := 0.0

class Batch extends RefCounted:
	var verts := PackedVector3Array()
	var norms := PackedVector3Array()
	var cols := PackedColorArray()
	var uvs := PackedVector2Array()
	var inds := PackedInt32Array()

	func vertex(point: Vector3, norm: Vector3, tint: Color, uv: Vector2) -> int:
		var n := verts.size()
		verts.append(point)
		norms.append(norm)
		cols.append(tint)
		uvs.append(uv)
		return n

	func triangle(a: int, b: int, c: int) -> void:
		inds.append(a)
		inds.append(b)
		inds.append(c)

	func quad(a: int, b: int, c: int, d: int) -> void:
		triangle(a,b,c)
		triangle(a,c,d)

	func face(a: Vector3,b: Vector3,c: Vector3,d: Vector3,tint: Color, uv_rect: Rect2=Rect2(0,0,1,1),n: Vector3=Vector3.ZERO) -> void:
		var normal := n
		if normal == Vector3.ZERO:
			normal = (c-a).cross(b-a).normalized()
		var i := vertex(a,normal,tint,uv_rect.position)
		vertex(b,normal,tint,uv_rect.position+Vector2(uv_rect.size.x,0))
		vertex(c,normal,tint,uv_rect.end)
		vertex(d,normal,tint,uv_rect.position+Vector2(0,uv_rect.size.y))
		quad(i,i+1,i+2,i+3)

	func add_surface(mesh: ArrayMesh, material: Material) -> void:
		if inds.is_empty():
			return
		var arrays := []
		arrays.resize(Mesh.ARRAY_MAX)
		arrays[Mesh.ARRAY_VERTEX] = verts
		arrays[Mesh.ARRAY_NORMAL] = norms
		arrays[Mesh.ARRAY_COLOR] = cols
		arrays[Mesh.ARRAY_TEX_UV] = uvs
		arrays[Mesh.ARRAY_INDEX] = inds
		mesh.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES,arrays)
		mesh.surface_set_material(mesh.get_surface_count()-1,material)

class Pine extends RefCounted:
	var point := Vector3.ZERO
	var transform := Transform3D.IDENTITY
	var batch: MultiMesh
	var slot := -1
	var mesh: Mesh
	var timber: Mesh
	var tint := Color.WHITE
	var tall := 1.0
	var thickness := 1.0
	var fallen := false
	var fall_node: Node3D
	var age := 0.0
	var direction := Vector3.BACK
	var max_angle := 1.45

func _ready() -> void:
	var start := Time.get_ticks_msec()
	random.seed=320117
	noise.seed=807763
	noise.frequency=1.0
	noise.fractal_type=FastNoiseLite.FRACTAL_NONE
	cave=Node3D.new()
	cave.name="The Stone Cradle"
	add_child(cave)
	woodland=Node3D.new()
	woodland.name="First Weald"
	add_child(woodland)
	_materials()
	_lighting()
	_sample_heights()
	_build_cave()
	_build_forest()
	_build_ground()
	_build_landmarks()
	_build_amber()
	set_process(true)
	print("CRADLE_WORLD_OK pines=",pine_count," amber=",amber.size()," build_ms=",Time.get_ticks_msec()-start)

func _rnd(a:float,b:float) -> float:
	return random.randf_range(a,b)

func _grain(x:float, z:float) -> float:
	return noise.get_noise_2d(x,z)*.5+.5

func _vc(rgb: String) -> Color:
	return Color.html(rgb)

func _shader(shader: Shader) -> ShaderMaterial:
	var material := ShaderMaterial.new()
	material.shader=shader
	return material

func _standard(base:Color, rough:float=1.0, metal:float=0.0) -> StandardMaterial3D:
	var m:=StandardMaterial3D.new()
	m.albedo_color=base
	m.roughness=rough
	m.metallic=metal
	m.cull_mode=BaseMaterial3D.CULL_DISABLED
	m.texture_filter=BaseMaterial3D.TEXTURE_FILTER_LINEAR_WITH_MIPMAPS_ANISOTROPIC
	return m

func _materials()->void:
	stone=_standard(Color.WHITE,.83)
	stone.albedo_texture=GRANITE
	stone.normal_enabled=true
	stone.normal_texture=ROCK_NORMAL
	stone.normal_scale=.79
	stone.vertex_color_use_as_albedo=true
	stone.uv1_triplanar=true
	stone.uv1_world_triplanar=true
	stone.uv1_triplanar_sharpness=2.25
	stone.uv1_scale=Vector3(.184,.204,.184)
	bronze=_standard(Color.WHITE,.45,.66)
	bronze.vertex_color_use_as_albedo=true
	crystal=_standard(Color.WHITE,.28,.34)
	crystal.vertex_color_use_as_albedo=true
	crystal.emission_enabled=true
	crystal.emission=Color(0.28,0.49,0.39)
	crystal.emission_energy_multiplier=.27
	lichen=_standard(Color.WHITE,.94)
	lichen.vertex_color_use_as_albedo=true
	wood=_standard(Color.WHITE,.92)
	wood.albedo_texture=BARK
	wood.vertex_color_use_as_albedo=true
	wood.uv1_scale=Vector3(2.1,.78,1.)
	snapped=_standard(_vc("#bd8960"),.93)
	snapped.vertex_color_use_as_albedo=true
	pine_skin=_shader(FOLIAGE_SH)
	pine_skin.set_shader_parameter("leaves",LEAVES)
	soil=_shader(TERRAIN_SH)
	soil.set_shader_parameter("needles_floor",MOSS)
	soil.set_shader_parameter("stone_floor",GRANITE)
	soil.set_shader_parameter("trail_floor",ROAD)
	soil.set_shader_parameter("floor_detail",MOSS_N)

func _lighting()->void:
	var env := WorldEnvironment.new()
	env.name="Morning light"
	sky_pal=Environment.new()
	sky_pal.background_mode=Environment.BG_SKY
	var sky:=Sky.new()
	var p:=PanoramaSkyMaterial.new()
	p.panorama=SKY_PHOTO
	sky.sky_material=p
	sky.radiance_size=Sky.RADIANCE_SIZE_64
	sky_pal.sky=sky
	sky_pal.sky_rotation=Vector3(0.0,-.63,0.)
	sky_pal.ambient_light_source=Environment.AMBIENT_SOURCE_COLOR
	sky_pal.ambient_light_color=_vc("#c0cacc")
	sky_pal.ambient_light_energy=.77
	sky_pal.fog_enabled=true
	sky_pal.fog_mode=Environment.FOG_MODE_DEPTH
	sky_pal.fog_light_color=_vc("#b0c3c3")
	sky_pal.fog_sky_affect=.10
	sky_pal.fog_sun_scatter=.06
	sky_pal.fog_density=.60
	sky_pal.fog_depth_begin=53.0
	sky_pal.fog_depth_end=262.0
	sky_pal.fog_depth_curve=1.48
	sky_pal.tonemap_mode=Environment.TONE_MAPPER_FILMIC
	env.environment=sky_pal
	add_child(env)
	sun=DirectionalLight3D.new()
	sun.name="Valley morning sun"
	sun.light_color=_vc("#fff0d3")
	sun.light_energy=.98
	sun.shadow_enabled=true
	sun.directional_shadow_max_distance=66.0
	sun.directional_shadow_mode=DirectionalLight3D.SHADOW_PARALLEL_2_SPLITS
	sun.directional_shadow_split_1=.30
	sun.directional_shadow_blend_splits=true
	sun.shadow_bias=.035
	sun.shadow_normal_bias=1.11
	add_child(sun)
	sun.rotation_degrees=Vector3(-38.0,-39.0,0.0)
	_pool_light(Vector3(0,9,9),_vc("#ffddbc"),2.15,23.5,false)
	_pool_light(Vector3(4.6,9.8,-5.4),_vc("#9fcfe4"),1.49,21.0,false)
	_pool_light(Vector3(-8,8,3.8),_vc("#fff1c7"),1.21,19.0,false)

func _pool_light(at: Vector3,col: Color,watt:float,reach:float,flicker:bool)->void:
	var lamp:=OmniLight3D.new()
	lamp.position=at
	lamp.light_color=col
	lamp.light_energy=watt
	lamp.omni_range=reach
	lamp.omni_attenuation=1.3
	lamp.light_specular=.43
	cave.add_child(lamp)
	if flicker:
		hearth_lights.append(lamp)

func _oval(x:float,z:float)->float:
	return Vector2(x/103.,(z-85.)/87.).length()

func _lake(x:float,z:float)->float:
	return Vector2((x+51.)/23.,(z-86.)/18.).length()+.072*sin(z*.19+x*.16)+.058*cos(x*.32-z*.24)

func _trail_x(z:float)->float:
	return smoothstep(20.,53.,z)*(7.3*sin(z*.066-1.8)+3.6*sin(z*.129+.5))

func _trail(x:float,z:float)->float:
	var d:=absf(x-_trail_x(z))
	if z>42.:
		d=minf(d,absf(Vector2((x-6.)*.73,z-100.).length()-47.7)*1.4)
	return d

func _ground_formula(x:float,z:float)->float:
	var o := _oval(x,z)
	var h:=1.6*sin(x*.061+z*.041)+1.34*cos(z*.067+1.4)+.96*sin(x*.049-z*.088)
	h+=2.1*(_grain(x*.054,z*.052)-.5)+.60*(_grain(x*.18,z*.18)-.5)
	h=1.37+h*(.57+.43*smoothstep(1.5,10.,_trail(x,z)))
	h=lerpf(maxf(h,-.41),-2.26,1.-smoothstep(.68,1.44,_lake(x,z)))
	var canyon_gap:=.24+.76*smoothstep(17.,72.,absf(x)+maxf(0.,132.-z)*.61)
	h+=canyon_gap*(smoothstep(.97,1.2,o)*(7.+24.*_grain(x*.041,z*.04))+smoothstep(1.11,1.39,o)*2.7)
	var land:=smoothstep(18.,40.,z)
	h*=land+(1.-land)*smoothstep(21.,36.,absf(x))
	h+=smoothstep(21.,50.,absf(x))*(1.-smoothstep(-15.,37.,z))*16.1
	return h

func _sample_heights()->void:
	heights.resize(NX*NZ)
	ground_shade.resize(NX*NZ)
	ground_shade.fill(1.0)
	for iz in range(NZ):
		var z:=OZ+iz*GRID
		for ix in range(NX):
			heights[iz*NX+ix]=_ground_formula(OX+ix*GRID,z)

func height_at(x:float,z:float)->float:
	if heights.is_empty():
		return 0.
	var dx:=(x-OX)/GRID
	var dz:=(z-OZ)/GRID
	var i:=floori(dx)
	var j:=floori(dz)
	if i<0 or i>=NX-1 or j<0 or j>=NZ-1:
		return _ground_formula(x,z)
	var a:=dx-i
	var b:=dz-j
	var k:=j*NX+i
	if a+b<=1.0:
		return heights[k]*(1.-a-b)+heights[k+1]*a+heights[k+NX]*b
	return heights[k+NX+1]*(a+b-1.)+heights[k+NX]*(1.-a)+heights[k+1]*(1.-b)

func _shade(x:float,z:float,rx:float,rz:float,strength:float)->void:
	var u:=(x-OX)/GRID
	var v:=(z-OZ)/GRID
	for j in range(maxi(0,floori(v-rz/GRID)),mini(NZ,ceili(v+rz/GRID)+1)):
		for i in range(maxi(0,floori(u-rx/GRID)),mini(NX,ceili(u+rx/GRID)+1)):
			var a:=(i-u)*GRID/rx
			var b:=(j-v)*GRID/rz
			var t:=maxf(0.0,1.-a*a-b*b)
			ground_shade[j*NX+i]*=1.0-strength*t*t

func can_move(x:float,z:float)->bool:
	if z<23.8:
		if z< -14.15 or absf(x)>11.3+smoothstep(17,24,z)*2.6:
			return false
	elif _oval(x,z)>.994 or height_at(x,z)< -1.17 or (z<25 and absf(x)>14.2):
		return false
	for b in formations:
		if Vector2(x-b.x,z-b.y).length_squared()<b.z*b.z:
			return false
	return true

func camera_distance(target:Vector3,direction:Vector3,distance:float)->float:
	for i in range(1,ceili(distance/.52)+1):
		var t:=minf(distance,i*.52)
		var probe:=target+direction*t
		var roof:=16.22 - smoothstep(5.1,16.1,absf(probe.x))*6.5
		if height_at(probe.x,probe.z)>probe.y-.56 or (probe.z<20.5 and (probe.z< -16.2 or absf(probe.x)>13.05 or probe.y>roof)):
			return maxf(1.22,t-.59)
	return distance

func _display(batch:Batch,mat:Material,origin:Node3D,label:String,shadows:bool=false)->MeshInstance3D:
	var object:=MeshInstance3D.new()
	var mesh:=ArrayMesh.new()
	batch.add_surface(mesh,mat)
	object.mesh=mesh
	object.cast_shadow=GeometryInstance3D.SHADOW_CASTING_SETTING_ON if shadows else GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	object.name=label
	origin.add_child(object)
	return object

func _build_ground()->void:
	var batch:=Batch.new()
	for j in range(NZ):
		var z:=OZ+j*GRID
		for i in range(NX):
			var x:=OX+i*GRID
			var k:=j*NX+i
			var wy:=heights[k]
			var slope:=Vector3(heights[j*NX+maxi(0,i-1)]-heights[j*NX+mini(NX-1,i+1)],
				2.*GRID,heights[maxi(0,j-1)*NX+i]-heights[mini(NZ-1,j+1)*NX+i]).normalized()
			var path_mask:=1.-smoothstep(1.9,4.5,_trail(x,z)+_grain(x*.24,z*.24)*1.07)
			path_mask=maxf(path_mask,1.-smoothstep(.78,2.16,_lake(x,z))-.39)
			var outside:=smoothstep(14.,29.,z)
			var tint:=lerpf(.82,1.24,outside)*lerpf(.73,1.26,_grain(x*.103,z*.103))*ground_shade[k]
			outside*=1.-smoothstep(7.,25.,wy)*.82
			batch.vertex(Vector3(x,wy,z),slope,Color(path_mask,tint,outside,1.),Vector2(x,z))
			if i>0 and j>0:
				batch.quad(k-1,k,k-NX,k-NX-1)
	_display(batch,soil,self,"Phototextured terrain")

## Smooth irregular tubes, shared normals, and a circumferential UV seam.
func _rod(b:Batch,a:Vector3,z:Vector3,ra:float,rz:float,col:Color,sides:int=7,phase:float=0.)->void:
	var axis:=(z-a).normalized()
	var tangent:=axis.cross(Vector3.FORWARD if absf(axis.z)<.88 else Vector3.RIGHT).normalized()
	var bitangent:=axis.cross(tangent).normalized()
	var base:=b.verts.size()
	var len:=a.distance_to(z)
	for k in range(2):
		for i in range(sides+1):
			var turn:=float(i%sides)/sides*TAU
			var s:=turn+phase
			var radial:=cos(s)*tangent+sin(s)*bitangent
			var r:=(ra if k==0 else rz)*(1.+.075*cos(3.*turn+phase)+.083*sin(5.*turn-.41))
			var p:=(a if k==0 else z)+radial*r
			var c:=col*(.88+.11*sin(turn+.71)+.13*cos(turn*3.))
			c.a=1.
			b.vertex(p,radial,c,Vector2(turn/TAU,float(k)*len*.72+p.y*.22))
			if k==1 and i>0:
				var u:=base+i
				b.quad(u-1,u,u+sides+1,u+sides)

func _rock(b:Batch,at:Vector3,radii:Vector3,col:Color,is_cave:bool=false,n:int=9,lean:float=.26)->void:
	var base:=b.verts.size()
	var stone_yaw:=_rnd(0,TAU)
	var hor:=_rnd(-.24,.24)
	var rings:=[Vector2(.50,-.69),Vector2(.91,-.46),Vector2(1.0,-.17),Vector2(.86,.23),Vector2(.69,.59),Vector2(.37,.77)]
	var roughness:=PackedFloat32Array()
	for i in n:
		roughness.append(_rnd(.82,1.13))
	for row in range(rings.size()):
		var a:Vector2=rings[row]
		for i in range(n):
			var rot:=stone_yaw+float(i)*TAU/n+_rnd(-.072,.072)+row*.022
			var r:=a.x*roughness[i]*_rnd(.88,1.1)
			var x:=r*cos(rot)+a.y*lean
			var z:=r*sin(rot)+a.y*hor
			var y:=a.y+_rnd(-.105,.105)+.14*sin(rot*2.-stone_yaw)
			var norm:=Vector3(cos(rot)*(1.-pow(absf(y),3.)),y*1.08,sin(rot)*(1.-pow(absf(y),3.))).normalized()
			var tint:=col.lerp(_vc("#818560"),minf(.76,smoothstep(.19,.72,y)*(0.21 if is_cave else .63)))
			tint*=((.59+.45*smoothstep(-.65,.70,y)) if is_cave else (.74+.41*smoothstep(-.65,.70,y)))*_rnd(.87,1.11)
			tint.a=1.
			var k:=b.vertex(at+Vector3(x,y,z)*radii,norm,tint,Vector2(float(i)/n,y))
			if row>0:
				var j:=k-i+(i+1)%n
				b.quad(k-n,j-n,j,k)
			if (row==0 or row==rings.size()-1) and i>=2:
				b.triangle(base+row*n,k-1,k)

func _stroke(b:Batch,a:Vector3,c:Vector3,thickness:float,tint:Color,normal:Vector3=Vector3.UP)->void:
	var cross:=(c-a).cross(normal).normalized()*thickness*.5
	b.face(a+cross,c+cross,c-cross,a-cross,tint,Rect2(0,0,1,1),normal)

func _ring(b:Batch,point:Vector3,r:float,w:float,tint:Color,segments:int,lo:float=0.,hi:float=TAU)->void:
	var base:=b.verts.size()
	for i in range(segments+1):
		var a:=lerpf(lo,hi,float(i)/segments)
		var dir:=Vector3(cos(a),0,sin(a))
		b.vertex(point+dir*(r-w*.5),Vector3.UP,tint,Vector2(float(i)/segments,0))
		b.vertex(point+dir*(r+w*.5),Vector3.UP,tint,Vector2(float(i)/segments,1))
		if i>0:
			var k:=base+2*i-2
			b.quad(k,k+1,k+3,k+2)

func _geode(b:Batch,root_pos:Vector3,radius:float,tall:float,lean:Vector3,col:Color)->void:
	var rng:=_rnd(0.,TAU)
	var start:=b.verts.size()
	for j in range(3):
		for i in range(5):
			var a:=rng+float(i)*TAU/5.
			var n:=Vector3(cos(a),.08,sin(a))
			var level:float=[.0,.65,.93][j]
			var radius_factor:float=[.54,1.,.64][j]
			var c:=col.lerp(_vc("#e9ffed"),(.6 if j==2 else .05))*(_rnd(.60,1.21) if j>0 else .47)
			c.a=1.
			b.vertex(root_pos+lean*level+Vector3.DOWN*-level*tall+radius*radius_factor*Vector3(n.x,n.z*.12,n.z),n,c,Vector2(float(i)/5.,level))
			if j>0:
				var q:=start+j*5
				b.quad(q+i-5,q+(i+1)%5-5,q+(i+1)%5,q+i)
	var apex:=b.vertex(root_pos+lean+Vector3.UP*tall,Vector3.UP,_vc("#fcfff1"),Vector2(.5,1.))
	for i in range(5):
		b.triangle(start+10+i,start+10+(i+1)%5,apex)

func _ground_wedge(x:float,z:float)->float:
	return sin(x*.12+z*.08)*.045

func _build_cave()->void:
	var rock:=Batch.new()
	var vault:=Batch.new()
	var burnished:=Batch.new()
	var gems:=Batch.new()
	var mossed:=Batch.new()
	var S:=[_vc("#4f5362"),_vc("#68676a"),_vc("#6d6c68"),_vc("#565c66"),_vc("#646363"),_vc("#606464")]
	var wallcol:=_vc("#676974")
	var sectors:=65
	var profiles:=30
	for row in range(profiles+1):
		var v:=float(row)/profiles
		for i in range(sectors+1):
			var a:=float(i)/sectors*PI
			var noise1:=_grain(cos(a)*6.8+v*7.6,sin(a)*5.2-v*8.4)
			var corr:=_rnd(-.20,.20)+2.64*(noise1-.5)+.68*sin(a*14.8+v*3.2)
			var z:=lerpf(-22.15,18.63,v)+1.42*cos(3.3*a)+.49*sin(v*10.1+a*5.2)
			var x:=cos(a)*(19.8+corr)+.67*cos(v*6.2+.5)
			var y:=sin(a)*(18.38+corr+1.18*v)-.46
			var norm:=Vector3(-cos(a),-sin(a),.06*sin(v*7.)).normalized()
			var col:=wallcol.lerp(S[(i/3+row/2)%S.size()],.43)
			col=col.lerp(_vc("#4b6557"),smoothstep(.39,.74,noise1)*smoothstep(5.,18.,z)*.78)*(.48+.54*noise1)
			col.a=1.
			var k:=vault.vertex(Vector3(x,y,z),norm,col,Vector2(float(i)/sectors,v))
			if i>0 and row>0:
				vault.quad(k-sectors-2,k-1,k,k-sectors-1)
			if row==0 and i>1:
				vault.triangle(0,i,i-1)
	# Angular ledges break up the rings, with overhanging rock and broken strata.
	for j in range(12):
		for i in range(17):
			var a:=float(i)/16.*PI
			var x:=cos(a)*19.57+_rnd(-1.24,1.42)
			var y:=sin(a)*20.34+_rnd(-1.21,.49)
			var z:=-20.0+j*3.22+_rnd(-1.12,.96)
			var sz:=Vector3(_rnd(2.38,4.22),_rnd(1.57,4.95),_rnd(2.39,4.65))
			_rock(rock,Vector3(x,y,z),sz,S[random.randi_range(0,S.size()-1)],true,8,_rnd(-.38,.18))
	for j in range(7):
		for i in range(11):
			var pos:=Vector3((i-5)*3.71+_rnd(-.86,.63),j*3.04-.53+_rnd(-.5,1.12),_rnd(-22.95,-19.3))
			_rock(rock,pos,Vector3(_rnd(2.65,4.69),_rnd(2.63,4.7),_rnd(2.4,4.31)),S[random.randi_range(0,S.size()-1)],true,8)
	# Native rock extends over the cave roof and back into the hill. The opening
	# gets several more irregular trapezoids so daylight has a readable silhouette.
	for j in range(4):
		for i in range(29):
			var a:=float(i)/28.*PI+.07*sin(j*1.8)
			var r:=20.18+_rnd(-1.07,1.81)+j*2.04
			var p:=Vector3(cos(a)*r,sin(a)*(r-1.24),17.54-j*4.73+_rnd(-.92,.84))
			_rock(rock,p,Vector3(_rnd(3.20,4.97),_rnd(3.07,5.84),_rnd(4.22,7.53)),S[random.randi_range(0,S.size()-1)],false,8)
	var metal:=_vc("#c2894d")
	var oxidized:=_vc("#446c5d")
	for i in range(3):
		_ring(burnished,Vector3(0,.023+i*.004,0),5.22-i*.72,.095 if i==0 else .055,metal if i!=1 else oxidized,112)
	for i in range(64):
		var a:=float(i)*TAU/64.
		var d:=Vector3(cos(a),0,sin(a))
		_stroke(burnished,d*5.04+Vector3.UP*.034,d*(4.63 if i%8==0 else 4.84)+Vector3.UP*.034,.068,metal if i%2==0 else oxidized)
	for i in range(12):
		var a:=float(i)*TAU/12.
		var d:=Vector3(cos(a),0,sin(a))
		for k in range(-1,2,2):
			var w:=Vector3(cos(a+k*.076),0,sin(a+k*.076))
			_stroke(burnished,d*3.86+Vector3.UP*.035,w*3.24+Vector3.UP*.035,.045,metal if i%3==0 else oxidized)
	for sign_ in [-1.,1.]:
		var s:=float(sign_)
		# Carved monoliths and slag behind the brazier; inlay is set in front.
		var pillar:=Vector3(s*9.7,4.5,-13.98)
		_rock(rock,pillar,Vector3(1.86,6.47,1.57),_vc("#607179"),true,7)
		for j in range(3):
			_rock(rock,Vector3(pillar.x,.13+j*.37,pillar.z),Vector3(2.46-j*.25,.56,1.84-j*.22),_vc("#7c7971"),true,7)
		var zz:=pillar.z+1.54
		for k in [-1.,1.]:
			var f:=float(k)
			_stroke(burnished,Vector3(pillar.x+f*.76,2.07,zz),Vector3(pillar.x+f*.76,8.12,zz),.065,metal,Vector3.BACK)
			_stroke(burnished,Vector3(pillar.x+f*.76,8.12,zz),Vector3(pillar.x,8.94,zz),.062,metal,Vector3.BACK)
			for j in range(3):
				_stroke(burnished,Vector3(pillar.x,4.34+j*.98,zz+.011),Vector3(pillar.x+f*.535,5.14+j*.98,zz+.011),.093,oxidized.lightened(.24),Vector3.BACK)
		_stroke(burnished,Vector3(pillar.x,2.86,zz+.022),Vector3(pillar.x,8.06,zz+.022),.11,oxidized.lightened(.24),Vector3.BACK)
		formations.append(Vector3(pillar.x,pillar.z,2.43))
		var hearth:=Vector3(s*6.88,.02,-6.83)
		_hearth(hearth,s)
		formations.append(Vector3(hearth.x,hearth.z,1.83))
		_shade(hearth.x,hearth.z,3.7,3.25,.61)
		for j in range(5):
			var x:float=[s*9.24,s*12.1,s*13.4,s*13.15,s*10.4][j]
			var z:float=[-12.37,-2.8,6.2,15.3,20.1][j]
			var spire:=_rnd(1.22,2.58)
			formations.append(Vector3(x,z,1.65))
			_shade(x,z,3.06,2.81,.54)
			if j==0:
				_pool_light(Vector3(x,2.71,z),_vc("#73cdb9"),.68,7.4,false)
			for i in range(9):
				var a:=float(i)*2.39996
				var dist:=sqrt(float(i)/9.)
				var d:=Vector3(cos(a)*dist,0,sin(a)*dist)
				var p:=Vector3(x,0,z)+d*_rnd(.69,1.41)
				_geode(gems,p+Vector3.UP*.14,spire*_rnd(.09,.23),spire*(1.23-.75*dist)*_rnd(.68,1.15),d*_rnd(.43,.99),_vc("#51a593").lerp(_vc("#7cc0a1"),dist))
				_rock(rock,p+Vector3.UP*.14,Vector3(.65,.46,.74),_vc("#5d6467"),true,6)
		for j in range(84):
			var x:=s*_rnd(11.4,18.2)
			var z:=_rnd(-18.7,19.85)
			var r:=_rnd(.25,1.16)
			_rock(rock,Vector3(x,r*.06,z),Vector3(r,r*_rnd(.66,1.75),r*_rnd(.67,1.31)),S[random.randi_range(0,S.size()-1)],true,7)
			if j%2==0:
				_fern(mossed,Vector3(x-s*.62,.04,z),_rnd(.65,1.36),_vc("#879974"),j%3)
		for j in range(15):
			var x:=s*_rnd(1.8,11.2)
			var z:=_rnd(-16.98,-14.1)
			_fern(mossed,Vector3(x,0,z),_rnd(.49,1.58),_vc("#7b976c"),j%3)
	_display(vault,stone,cave,"Bedrock",true)
	_display(rock,stone,cave,"Fractures and strata",true)
	_display(gems,crystal,cave,"Copper salt geodes")
	_display(burnished,bronze,cave,"Carved circle")
	_display(mossed,pine_skin,cave,"Sheltered ferns")

func _hearth(at:Vector3,sign_:float)->void:
	var base:=Node3D.new()
	base.position=at
	base.name="Forge hearth"
	cave.add_child(base)
	var bands:=Batch.new()
	var lithic:=Batch.new()
	_rock(lithic,Vector3(0,.26,0),Vector3(1.43,.73,1.38),_vc("#645d58"),true,10)
	_rock(lithic,Vector3(0,.81,0),Vector3(.89,1.02,.89),_vc("#666463"),true,9)
	var mat:=_vc("#a67742")
	_rod(bands,Vector3(0,.33,0),Vector3(0,.46,0),1.19,1.13,mat,18)
	_rod(bands,Vector3(0,1.04,0),Vector3(0,1.18,0),.83,.83,mat,18)
	_rod(bands,Vector3(0,1.18,0),Vector3(0,1.69,0),.63,1.24,_vc("#a0663c"),22)
	_rod(bands,Vector3(0,1.68,0),Vector3(0,1.81,0),1.25,1.22,mat.lightened(.13),22)
	_rod(bands,Vector3(0,1.80,0),Vector3(0,1.78,0),1.18,.32,_vc("#392e23"),22)
	for i in range(9):
		var r:=_rnd(.16,.38)
		_rock(lithic,Vector3(_rnd(-.58,.58),1.79,_rnd(-.48,.48)),Vector3(r,r*.65,r),_vc("#423a37"),true,6)
	_display(bands,bronze,base,"Hammered fire basin",true)
	_display(lithic,stone,base,"Granite plinth",true)
	var flame:=_shader(HEARTH_SH)
	flame.set_shader_parameter("phase",sign_+2.)
	var fins:=Batch.new()
	for k in range(3):
		var a:=float(k)*TAU/3.+sign_*.3
		var dir:=Vector3(cos(a),0,sin(a))*1.0
		var open:=Vector3.UP*_rnd(3.12,3.49)
		fins.face(open-dir, open+dir, Vector3.UP*1.7+dir,Vector3.UP*1.7-dir,Color.WHITE)
	_display(fins,flame,base,"Fire tongues")
	_pool_light(at+Vector3(0,2.80,0),_vc("#ff9e5b"),2.68,12.08,true)
	var glow_sheet:=PlaneMesh.new()
	glow_sheet.size=Vector2(9.1,8.7)
	var gold_light:=_shader(preload("res://world_assets/pool.gdshader"))
	glow_sheet.material=gold_light
	var halo_floor:=MeshInstance3D.new()
	halo_floor.mesh=glow_sheet
	halo_floor.cast_shadow=GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	halo_floor.position.y=.020
	base.add_child(halo_floor)

func _atlas(id:int,full:bool=false)->Rect2:
	return Rect2((float(id)+.015)*.125,.513 if full else .013,.12125,.471)

func _fern(b:Batch,p:Vector3,size:float,tint:Color,style:int)->void:
	var atlas:=[5,6,7]
	var angle:=_rnd(0.,TAU)
	for k in range(3):
		var a:=angle+float(k)*PI/3.
		var side:=Vector3(cos(a),0,sin(a))*size*_rnd(.71,1.13)
		var offset:=Vector3(-side.z,.71*size,side.x)*_rnd(.37,.74)
		b.face(p-side+offset,p+side+offset,p+side*.36-Vector3.UP*.03,p-side*.36-Vector3.UP*.03,
			tint,_atlas(atlas[style]),Vector3.UP)

func _template(kind:int, low:bool=false, trimmed:bool=false)->ArrayMesh:
	var trunk:=Batch.new()
	var needles:=Batch.new()
	var h:=PINE_HEIGHT
	var stem_width:float=[.172,.194,.154][kind]
	var bend:=Vector3(.155*kind-.16,0,.09-.095*kind)
	var bark_color:=[_vc("#e1cbbb"),_vc("#c5aa94"),_vc("#dbcab5")]
	var tint:Color=bark_color[kind]
	var palette:=[_vc("#c1c6a2"),_vc("#9ba296"),_vc("#c9bea4")]
	var pine_col:Color=palette[kind]
	var leaf:=_atlas(2 if kind!=1 else 0)
	if low:
		for i in range(2):
			var a:=float(i)*PI*.50
			var side:=Vector3(cos(a),0,sin(a))*(1.37+.11*kind)
			needles.face(-side+Vector3.UP*(h+.21),side+Vector3.UP*(h+.21),side,-side,pine_col,_atlas(2,true),Vector3.UP)
	else:
		for j in range(6):
			var t:=float(j)/6.
			var s:=float(j+1)/6.
			var a:=bend*t*t+Vector3.UP*(h*t)
			var p:=bend*s*s+Vector3.UP*(h*s)
			if j==0:
				a.y=.342 if trimmed else -.14
			var r:=stem_width*(1.-.95*t)
			_rod(trunk,a,p,r*(1.19 if j==0 else 1.),stem_width*(1.-.962*s),tint,8 if j<2 else 6,.14)
		for i in range(0 if trimmed else 5):
			var a:=float(i)*TAU/5.+kind*.67
			var d:=Vector3(cos(a),0,sin(a))
			_rod(trunk,d*.71-Vector3.UP*.071,d*.108+Vector3.UP*.22,stem_width*.14, r_roots(stem_width),tint,5,a)
		for j in range(7):
			var t:=float(j)/6.
			var center:=.32+.627*t
			var len:=(1.36+.21*kind)*(1.-.86*pow(t,1.25))
			var branches:=5 if j<=3 else (4 if j<=5 else 3)
			for i in range(branches):
				var a:=float(i)*TAU/branches+j*2.399963+kind*.61+_rnd(-.22,.31)
				var d:=Vector3(cos(a),0,sin(a))
				var branch_len:=len*_rnd(.77,1.15)
				var edge:=d.cross(Vector3.UP)*len*.47
				var y:=h*(center+_rnd(-.023,.021))
				var p:=bend*center*center+Vector3.UP*y
				var rise:=Vector3.UP*(-.25+.32*t)*branch_len
				var q:=p+d*branch_len+rise
				var middle:=p.lerp(q,.64)+Vector3.UP*(.08*branch_len)
				if j<5 and (j+i)%2==0:
					_rod(trunk,p,middle,.068*(1.-t*.7),.024*(1.-t*.58),tint,5)
					_rod(trunk,middle,q,.023*(1.-t*.4),.007,tint,4)
				var up:=Vector3.UP*(.23+len*.239)
				var f:=pine_col*_rnd(.80,1.20)*(1.+.16*t)
				f.a=1.
				# The texture is a branch fan, not a complete tree silhouette.
				# Tilt the edge of each actual branch fan in different planes.
				needles.face(q-edge+up,q+edge+up, p+edge*.19-up*.46,p-edge*.19-up*.46,
					f,leaf,(Vector3.UP+d*.36).normalized())
				var span:=edge*.82
				var axis:=d*.549*branch_len+Vector3.UP*.35*len
				needles.face(middle+axis-span,middle+axis+span,middle-axis*.72+span*.63,middle-axis*.72-span*.63,
					f*.94,leaf,(Vector3.UP+d*.38).normalized())
			if j==6:
				for i in range(2):
					var a:=float(i)*PI*.5
					var side:=Vector3(cos(a),0,sin(a))*.32
					var top:=bend+Vector3.UP*(h+.16)
					var neck:=bend+Vector3.UP*(h-.68)
					needles.face(top-side*.43,top+side*.43,neck+side,neck-side,pine_col.lightened(.14),leaf,Vector3.UP)
	var mesh:=ArrayMesh.new()
	trunk.add_surface(mesh,wood)
	needles.add_surface(mesh,pine_skin)
	if trimmed:
		var cap:=Batch.new()
		for i in range(10):
			var a:=float(i)*TAU/10.
			var d:=Vector3(cos(a),0,sin(a))
			cap.vertex(d*(stem_width*1.062)+Vector3.UP*(.329+.028*sin(a*3.*kind+.4)),Vector3.DOWN,Color.WHITE,Vector2(d.x*.5+.5,d.z*.5+.5))
			if i>=2:
				cap.triangle(0,i-1,i)
		cap.add_surface(mesh,snapped)
	return mesh

func r_roots(radius:float)->float:
	return radius*.64

func _template_stump()->ArrayMesh:
	var mesh:=ArrayMesh.new()
	var fibre:=Batch.new()
	var roots:=Batch.new()
	var at:=Vector3(0,.29,0)
	var center:=fibre.vertex(at+Vector3.UP*.025,Vector3.UP,Color.WHITE,Vector2(.5,.5))
	for i in range(12):
		var a:=float(i)*TAU/12.
		var d:=Vector3(cos(a),0,sin(a))
		var r:=_rnd(.129,.205)
		var h:=_rnd(.016,.123)
		var p:=at+d*r
		var k:=fibre.vertex(p+Vector3.UP*h,(Vector3.UP+d*.43).normalized(),_vc("#dcbea0").lerp(Color.WHITE,_rnd(.28,.83)),Vector2(.5+d.x*.5,.5+d.z*.5))
		fibre.triangle(center,k,1+(i+1)%12)
		if i%3==0:
			_rod(roots,d*.72-Vector3.UP*.06,at+d*.20,.024,.081,_vc("#ccac8a"),5)
	_rod(roots,Vector3(0,-.10,0),at,.206,.176,_vc("#e0c2a9"),9)
	roots.add_surface(mesh,wood)
	fibre.add_surface(mesh,snapped)
	return mesh

var stump_mesh: ArrayMesh
var available_trees: Array[Mesh] = []
var fallen_trees: Array[Mesh] = []

func _add_tree_site(group:Dictionary,p:Vector3,tier:int,kind:int,s:float,spin:float,register:bool)->void:
	var p0:=p
	var k:=Vector3i(floori(p0.x/30.),floori((p0.z+3.)/30.),tier*3+kind)
	var tree:=Pine.new()
	tree.point=p0
	tree.mesh=available_trees[tier*3+kind]
	tree.timber=fallen_trees[kind]
	var h:=s*_rnd(.94,1.08)
	var width:=s*_rnd(.86,1.094)
	tree.transform=Transform3D(Basis(Vector3.UP,spin).scaled_local(Vector3(width,h,width)),p0)
	tree.tall=PINE_HEIGHT*h
	tree.thickness=width
	tree.tint=Color(_rnd(.82,1.13),_rnd(.86,1.15),_rnd(.76,1.05),1.)
	var placement_color:=_vc("#a3a694") if random.randf()<.20 else Color.WHITE
	tree.tint=tree.tint*placement_color
	tree.tint.a=1.
	if not group.has(k):
		group[k]=[]
	group[k].append(tree)
	pine_count+=1
	if register:
		var cell:=Vector2i(floori(p0.x/TREE_CELL),floori(p0.z/TREE_CELL))
		if not tree_map.has(cell):tree_map[cell]=[]
		tree_map[cell].append(tree)
		trees.append(tree)
	_shade(p0.x,p0.z,1.69*s,1.58*s,.55)
	_shade(p0.x+.68*s,p0.z-.82*s,2.13*s,1.96*s,.32)

func _close_to_amber(x:float,z:float,reach:float)->bool:
	for p in CLEARINGS:
		var dx:=p.x-x
		var dz:=p.z-z
		if dx*dx+dz*dz<reach*reach:
			return true
	return false

func _build_forest()->void:
	var bunches:={}
	stump_mesh=_template_stump()
	for tier in range(2):
		for j in range(3):
			var seed_before:=random.state
			available_trees.append(_template(j,tier==1))
			if tier==0:
				var after:=random.state
				random.state=seed_before
				fallen_trees.append(_template(j,false,true))
				random.state=after
	for row in range(38):
		for col in range(57):
			var x:=-113.5+(col+random.randf())*4.
			var z:=23.+(row+random.randf())*4.15
			var o:=_oval(x,z)
			var y:=height_at(x,z)
			var d:=_trail(x,z)
			if o>1.097 or d<2.45 or _close_to_amber(x,z,3.0) or y<-.39 or absf(x)<2.33 or (z<23.9 and absf(x)<15.1):
				continue
			if (_grain(x*.033,z*.032)+random.randf()*.33)<.51:
				continue
			var kind:=random.randi_range(0,2)
			var scale:=_rnd(.79,1.14)
			if random.randf()<.083:
				scale*=.73
			var tier:=1 if o>1.006 else 0
			_add_tree_site(bunches,Vector3(x,y,z),tier,kind,scale,_rnd(0,TAU),tier==0)
	# Saplings scattered across the old track on purpose; those heading straight
	# out with W get a clean contact with actual visible bark after the first gem.
	for q in [Vector2(.35,33.27),Vector2(-.62,40.33),Vector2(.78,52.62),Vector2(-.69,67.5),Vector2(.47,89.6),Vector2(-1.,117.8),Vector2(.77,142.5)]:
		var y:=height_at(q.x,q.y)
		if can_move(q.x,q.y):
			_add_tree_site(bunches,Vector3(q.x,y,q.y),0,random.randi_range(0,2),_rnd(.86,1.06),_rnd(0,TAU),true)
	for key in bunches:
		var b: Array=bunches[key]
		var instance:=MultiMeshInstance3D.new()
		instance.name="Pine stand"
		var m:=MultiMesh.new()
		m.transform_format=MultiMesh.TRANSFORM_3D
		m.use_colors=true
		m.mesh=b[0].mesh
		m.instance_count=b.size()
		for i in range(b.size()):
			var entry:Pine=b[i]
			entry.batch=m
			entry.slot=i
			m.set_instance_transform(i,entry.transform)
			m.set_instance_color(i,entry.tint)
		var sector_origin:=Vector3(float(key.x)*30.-6.,-8.,float(key.y)*30.-8.)
		m.custom_aabb=AABB(sector_origin,Vector3(42.,58.,43.))
		instance.multimesh=m
		instance.cast_shadow=GeometryInstance3D.SHADOW_CASTING_SETTING_OFF if key.z>=3 else GeometryInstance3D.SHADOW_CASTING_SETTING_ON
		woodland.add_child(instance)
	var tufts: Array[Batch]=[]
	for i in range(12):
		tufts.append(Batch.new())
	for i in range(3320):
		var x:=_rnd(-102.,102.)
		var z:=_rnd(20.1,173.)
		var y:=height_at(x,z)
		if _oval(x,z)>.982 or y<-.40 or (_trail(x,z)<1.3 and random.randf()<.987):
			continue
		var ix:=clampi(floori((x+104.)/51.),0,3)
		var iz:=clampi(floori((z-20.)/50.),0,2)
		var tint:=_vc("#88a17a").lerp(_vc("#dac48f"),random.randf())
		var size:=_rnd(.22,.75)*(1.36 if i%9==0 else .75)
		_fern(tufts[iz*4+ix],Vector3(x,y-.045,z),size,tint,i%3)
	for a in tufts:
		_display(a,pine_skin,woodland,"Wild grasses")

func knock_trees(from:Vector3,to:Vector3,velocity:Vector3)->int:
	last_hit_position=Vector3.INF
	var horizontal:=Vector2(velocity.x,velocity.z)
	if horizontal.length_squared()<.035:
		return 0
	var a:=Vector2(from.x,from.z)
	var b:=Vector2(to.x,to.z)
	var direction:=Vector3(velocity.x,0,velocity.z).normalized()
	var margin:=1.10
	var hits:=0
	for iz in range(floori((minf(a.y,b.y)-margin)/TREE_CELL),floori((maxf(a.y,b.y)+margin)/TREE_CELL)+1):
		for ix in range(floori((minf(a.x,b.x)-margin)/TREE_CELL),floori((maxf(a.x,b.x)+margin)/TREE_CELL)+1):
			var key:=Vector2i(ix,iz)
			if not tree_map.has(key):
				continue
			for tree:Pine in tree_map[key]:
				if tree.fallen:
					continue
				var loc:=Vector2(tree.point.x,tree.point.z)
				var near:=Geometry2D.get_closest_point_to_segment(loc,a,b) if a!=b else a
				var miss:=loc-near
				# Contact cylinder is wider than the trunk so shoulders clip it.
				if miss.length_squared()>(.83+tree.thickness*.165)**2:
					continue
				if absf(tree.point.y-lerpf(from.y,to.y,.5))>2.3:
					continue
				var hit_dir:=(direction+Vector3(miss.x,0,miss.y)*.32).normalized()
				_drop(tree,hit_dir)
				last_hit_position=tree.point
				hits+=1
	felled_count+=hits
	return hits

func _drop(tree:Pine,direction:Vector3)->void:
	tree.fallen=true
	var tiny:=Basis.IDENTITY.scaled(Vector3.ONE*.001)
	tree.batch.set_instance_transform(tree.slot,Transform3D(tiny,tree.point+Vector3.DOWN*60.))
	tree.direction=direction
	tree.age=0.
	var tip:=tree.point+direction*(tree.tall*.87)
	var incline:=atan2(height_at(tip.x,tip.z)-tree.point.y,tree.tall)
	tree.max_angle=clampf(PI*.5-incline-.101,1.11,1.76)
	var body:=MeshInstance3D.new()
	body.name="Falling pine"
	body.mesh=tree.timber
	body.transform=tree.transform
	woodland.add_child(body)
	tree.fall_node=body
	falling.append(tree)
	var rest:=MeshInstance3D.new()
	rest.name="Splintered root"
	rest.mesh=stump_mesh
	rest.transform=tree.transform
	woodland.add_child(rest)
	dead.append(rest)
	if dead.size()>344:
		dead.pop_front().queue_free()

func _place_falling(tree:Pine,time:float)->void:
	var origin:=tree.point+Vector3.UP*.247
	var axis:=Vector3.UP.cross(tree.direction).normalized()
	var n:=clampf((time-.065)/.92,0.,1.)
	var angle:=tree.max_angle*pow(n,1.69)+sin(time*28.)*exp(-time*6.4)*.065
	if n>=1.:
		var d:=time-.985
		angle-=sin(d*20.)*exp(-d*8.5)*.093
	var turn:=Basis(axis,angle)
	var separation:=tree.direction*minf(n,.71)*.27+Vector3.UP*(sin(n*PI)*.074-.075*n)
	tree.fall_node.transform=Transform3D(turn*tree.transform.basis,origin+turn*(tree.point-origin)+separation)

func _finish_drop_at(index:int)->void:
	var tree:=falling[index]
	# Freeze and keep fallen logs for this walk, but bound the rendered history.
	_place_falling(tree,1.50)
	dead.append(tree.fall_node)
	if dead.size()>344:
		dead.pop_front().queue_free()
	tree.fall_node=null
	falling.remove_at(index)

func _build_landmarks()->void:
	var cliffs:=Batch.new()
	var landscapes:=Batch.new()
	var windswept:=[_vc("#7d7869"),_vc("#817f6d"),_vc("#776f62"),_vc("#72706b"),_vc("#888170"),_vc("#77776e")]
	for i in range(179):
		var a:=_rnd(0,TAU)
		var d:=_rnd(1.005,1.17)
		var x:=103.*d*cos(a)
		var z:=85.+87.*d*sin(a)
		if z<17 and absf(x)<26:
			continue
		var gy:=height_at(x,z)
		if gy<2.3:
			continue
		var cut:=.42+.58*smoothstep(17.,72.,absf(x)+maxf(0.,132.-z)*.61)
		_rock(cliffs,Vector3(x,gy-2.61,z),Vector3(_rnd(3.30,9.24),_rnd(3.95,15.2)*cut,_rnd(3.43,9.93)),windswept[i%6],false,8,_rnd(-.22,.45))
	for i in range(338):
		var x:=_rnd(-100.,101.)
		var z:=_rnd(24.3,173.)
		var y:=height_at(x,z)
		if _trail(x,z)<2.48 or _oval(x,z)>.99 or y<-.44 or absf(x)<2.19 or _close_to_amber(x,z,3.25):
			continue
		var sz:=pow(random.randf(),2.3)*2.62+.26
		_rock(cliffs,Vector3(x,y+.06,z),Vector3(sz,sz*_rnd(.67,1.27),sz*_rnd(.71,1.14)),windswept[i%6],false,7)
		if sz>1.46:
			formations.append(Vector3(x,z,sz*.72))
	for ring in range(2):
		var height_scale:=62.0 if ring==1 else 44.
		var radius:=246. if ring==1 else 182.
		var neutral:=_vc("#909fa5") if ring==1 else _vc("#849b93")
		var layers:=25
		var segs:=266
		for j in range(layers+1):
			var t:=float(j)/layers
			for i in range(segs+1):
				var a:=float(i%segs)*TAU/segs
				var u:=cos(a)
				var v:=sin(a)
				var m:=_grain(u*4.16+4.69*ring,v*4.16-5.2)+.64*_grain(u*11.1,v*11.1)
				var peak:=height_scale*(.15+1.12*m)*(.71+.24*sin(10.1*a-4.*v)+.24*_grain(u*8.+2.*t,v*7.2+t))
				var y:=(peak*t-15.) + t*.5*sin(19.63*a+t)*_rnd(-1.1,3.2)
				var d:=radius+t*39.+_grain(u*9.17+t,v*9.3)*31.
				var c:=neutral.lerp(_vc("#536d71"),_grain(u*18.7+t,v*19.2)*.70)
				c=c.lerp(_vc("#d9e4db"),smoothstep(35.,52.,y+16.*_grain(u*31.,v*29.+2.4*t)))
				var k:=landscapes.vertex(Vector3(d*u,y,85.+d*v),Vector3(-u,.67,-v).normalized(),c,Vector2(a,t))
				if i>0 and j>0:
					landscapes.quad(k-segs-2,k-segs-1,k,k-1)
	_display(cliffs,stone,woodland,"Rocky ridgeline",true)
	var distant:=_standard(Color.WHITE)
	distant.shading_mode=BaseMaterial3D.SHADING_MODE_UNSHADED
	distant.vertex_color_use_as_albedo=true
	_display(landscapes,distant,woodland,"Far mountains")
	var water:=_shader(WATER_SH)
	water.set_shader_parameter("water_normal",ROCK_NORMAL)
	var surface:=PlaneMesh.new()
	surface.size=Vector2(68.,58.)
	surface.subdivide_width=34
	surface.subdivide_depth=28
	surface.material=water
	var lake:=MeshInstance3D.new()
	lake.name="The tarn"
	lake.mesh=surface
	lake.position=Vector3(-51.,LAKE_LEVEL,86.)
	lake.cast_shadow=GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	woodland.add_child(lake)

func _build_amber()->void:
	var gold:=_standard(Color.WHITE,.34,.48)
	gold.vertex_color_use_as_albedo=true
	gold.emission_enabled=true
	gold.emission=_vc("#ffc46f")
	gold.emission_energy_multiplier=.39
	var b:=Batch.new()
	_geode(b,Vector3(0,-.87,0),.47,1.46,Vector3(.11,0,.09),_vc("#dba94b"))
	_geode(b,Vector3(.29,-.79,.06),.218,.91,Vector3(.37,0,-.14),_vc("#c58037"))
	_geode(b,Vector3(-.21,-.82,.07),.19,.82,Vector3(-.30,0,.07),_vc("#d6a148"))
	_ring(b,Vector3(0,-.874,0),.79,.056,_vc("#e2b35f"),30)
	var gem:=ArrayMesh.new()
	b.add_surface(gem,gold)
	for i in range(CLEARINGS.size()):
		var c:=CLEARINGS[i]
		var pos:=Vector3(c.x,height_at(c.x,c.z)+1.54,c.z)
		var object:=MeshInstance3D.new()
		object.mesh=gem
		object.position=pos
		object.cast_shadow=GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		object.name="Amber "+str(i+1)
		add_child(object)
		var g:=Gradient.new()
		g.set_color(0,Color(1,.76,.30,.37))
		g.set_color(1,Color(1,.49,.12,0))
		g.add_point(.38,Color(1,.59,.24,.113))
		var glow:=GradientTexture2D.new()
		glow.gradient=g
		glow.fill=GradientTexture2D.FILL_RADIAL
		glow.fill_from=Vector2(.5,.5)
		glow.fill_to=Vector2(.5,1.)
		glow.width=48
		glow.height=48
		var halo:=Sprite3D.new()
		halo.name="Amber glow"
		halo.texture=glow
		halo.pixel_size=.079
		halo.billboard=BaseMaterial3D.BILLBOARD_ENABLED
		halo.position=Vector3(0,.11,0)
		object.add_child(halo)
		amber.append({"id":"amber-"+str(i),"position":pos,"mesh":object,"value":int(c.y)})

func _process(dt:float)->void:
	calm_time+=dt
	for i in range(falling.size()-1,-1,-1):
		var tree:=falling[i]
		tree.age+=dt
		_place_falling(tree,tree.age)
		if tree.age>=1.44:
			_finish_drop_at(i)
	for i in range(hearth_lights.size()):
		var lamp:=hearth_lights[i]
		lamp.light_energy=2.68+.26*sin(calm_time*6.02+i)+.082*sin(calm_time*13.72+2.*i)
	for i in range(amber.size()):
		var p:Dictionary=amber[i]
		var mesh:Node3D=p["mesh"]
		if not mesh.visible:
			continue
		var base:Vector3=p["position"]
		mesh.rotation.y=calm_time*.81+i
		mesh.position.y=base.y+.18*sin(calm_time*2.29+i*.85)
