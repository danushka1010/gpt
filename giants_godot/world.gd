class_name StoneCradleWorld
extends Node3D
## One repeatable map per game or lobby. Far ground remains visible; detail
## meshes and interactive forests are paged by distance on the main thread.
## No worker threads or special HTTP headers are required in the Web export.

const GRAIN = preload("res://world_assets/paint_grain.png")
const FAN = preload("res://world_assets/spruce_fan.png")
const SKY_SH = preload("res://world_assets/sky.gdshader")
const TERRAIN_SH = preload("res://world_assets/ground.gdshader")
const FOLIAGE_SH = preload("res://world_assets/foliage.gdshader")
const WATER_SH = preload("res://world_assets/water.gdshader")
const HEARTH_SH = preload("res://world_assets/hearth.gdshader")
const SITE_PLAN = preload("res://settlement_plan.gd")
const ART = preload("res://landscape_art.gd")
const START := Vector3.ZERO
const BOUNDS := Rect2(-352.,-308.,704.,704.)
const CHUNK := 44.
const ACROSS := 16
const CELLS := 32
const COARSE := 4
const GRID := CHUNK/CELLS
const NX := CELLS*ACROSS+1
const NZ := NX
const OX := -352.
const OZ := -308.
const LAKE_LEVEL := -.63
const PINE_HEIGHT := 5.02
const TREE_CELL := 4.0
const MUNICIPALITY_HEIGHT := 1.23
const CAVE_SCALE := Vector3(.72,.86,.73)
const TRAIL_TREES := [Vector2(.35,28.27), Vector2(-.62,38.33), Vector2(.78,48.62)]
const DARK_GRASS := Color("#526739")
const LIT_GRASS := Color("#a4ad5b")
const SUN_GRASS := Color("#aeac53")
const RIDGE := Color("#898571")
const EARTH := Color("#c8aa76")
const SHORE := Color("#b4996a")
const COLD_BED := Color("#514d57")
const DARK_BED := Color("#403b3e")
const FIRELIGHT := Color("#eca562")
var world_seed:int = 320117
var settlements:Array[Dictionary] = []
var art = ART.new()
var _streets := {}
var _routes := {}
var _lake_grid := {}
var _lakes:Array[Rect2] = []
var _regions:Array[Sector] = []
var _queue:Array[Sector]=[]
var _stream_at := Vector2.INF
var _trail_phase := 0.
var _ground_job:Sector
var _ground_batch:Batch
var _ground_row := 0
var _canopy:Mesh
var _stone_templates:Array[Mesh]=[]
var _sky_crown:Node3D

class Sector extends RefCounted:
	var key := Vector2i.ZERO
	var center := Vector2.ZERO
	var salt := 0
	var far_ground:MeshInstance3D
	var detail:MeshInstance3D
	var woods:Node3D
	var brush:Node3D
	var sites_ready := false
	var pines:Array[Pine]=[]
	var rocks:Array[Transform3D]=[]
	var level := 0
	var wanted := 0
	var distance := 0.0

var spawn := START
var editor_origin := START
var last_hit_position := Vector3.INF
var pine_count := 0
var felled_count := 0
var random := RandomNumberGenerator.new()
var noise := FastNoiseLite.new()
var heights := PackedFloat32Array()
var ground_shade := PackedFloat32Array()
var tree_map: Dictionary = {}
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
	var species := 0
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
	var started:=Time.get_ticks_msec()
	random.seed=world_seed ^ 0x56d31c
	noise.seed=(world_seed ^ 0x5d214e5a) & 0x7fffffff
	noise.frequency=1.0
	noise.fractal_type=FastNoiseLite.FRACTAL_NONE
	heights.resize(NX*NZ)
	heights.fill(-1000.)
	ground_shade.resize(NX*NZ)
	ground_shade.fill(1.)
	cave=Node3D.new()
	cave.name="The Stone Cradle"
	cave.scale=CAVE_SCALE
	add_child(cave)
	woodland=Node3D.new()
	woodland.name="Valley"
	add_child(woodland)
	_materials()
	art.bind(soil,stone,wood,pine_skin)
	_lighting()
	_plan_map()
	_build_cave()
	art.shelter(cave)
	_forest_library()
	_build_landmarks()
	_build_coarse()
	# The cave and the opening are always ready on the first rendered frame.
	# Further cells are filled in order of distance as the player moves.
	for id in [103,104,119,120]:
		var region:=_regions[id]
		while _register_neighbor(region):pass
		_start_ground(region)
		_continue_ground(0)
		_decorate(region,3)
	# Border shadow sampling already generated these neighbours. Give the
	# entrance a tree line even if the player starts on the very first frame.
	for sector in _regions:
		if sector.sites_ready and sector.level==0:
			_decorate(sector,1)
	update_stream(spawn)
	print("CRADLE_WORLD_OK seed=",world_seed," sectors=",_regions.size()," lakes=",_lakes.size()," build_ms=",Time.get_ticks_msec()-started)

func generation_bounds()->Rect2:
	return BOUNDS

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
	stone=_standard(Color.WHITE,.93)
	stone.albedo_texture=GRAIN
	stone.vertex_color_use_as_albedo=true
	stone.vertex_color_is_srgb=true
	stone.uv1_triplanar=true
	stone.uv1_world_triplanar=true
	stone.uv1_triplanar_sharpness=2.25
	stone.uv1_scale=Vector3(.16,.19,.16)
	bronze=_standard(Color.WHITE,.45,.66)
	bronze.vertex_color_use_as_albedo=true
	crystal=_standard(Color.WHITE,.28,.34)
	crystal.vertex_color_use_as_albedo=true
	crystal.emission_enabled=true
	crystal.emission=Color(0.28,0.49,0.39)
	crystal.emission_energy_multiplier=.27
	wood=_standard(Color.WHITE,.92)
	wood.albedo_texture=GRAIN
	wood.vertex_color_use_as_albedo=true
	wood.uv1_scale=Vector3(2.1,.78,1.)
	snapped=_standard(_vc("#bd8960"),.93)
	snapped.vertex_color_use_as_albedo=true
	pine_skin=_shader(FOLIAGE_SH)
	pine_skin.set_shader_parameter("fan",FAN)
	soil=_shader(TERRAIN_SH)
	soil.set_shader_parameter("pigment",GRAIN)

func _lighting()->void:
	var env := WorldEnvironment.new()
	env.name="Morning light"
	sky_pal=Environment.new()
	sky_pal.background_mode=Environment.BG_SKY
	var sky:=Sky.new()
	var p:=_shader(SKY_SH)
	sky.sky_material=p
	sky.radiance_size=Sky.RADIANCE_SIZE_64
	sky_pal.sky=sky
	sky_pal.sky_rotation=Vector3.ZERO
	sky_pal.ambient_light_source=Environment.AMBIENT_SOURCE_COLOR
	sky_pal.ambient_light_color=_vc("#c0cacc")
	sky_pal.ambient_light_energy=.77
	sky_pal.fog_enabled=false
	sky_pal.volumetric_fog_enabled=false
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

# Fields are indexed on 22m squares. Every sample sees only nearby paths,
# streets and lakes, including in a region nobody has visited yet.
func _cell(x:float,z:float)->Vector2i:
	return Vector2i(floori(x/22.),floori(z/22.))

func _index(field:Dictionary,rect:Rect2,data:Variant)->void:
	var first:=_cell(rect.position.x,rect.position.y)
	var last:=_cell(rect.end.x,rect.end.y)
	for z in range(first.y,last.y+1):
		for x in range(first.x,last.x+1):
			var k:=Vector2i(x,z)
			if not field.has(k):
				field[k]=[]
			field[k].append(data)

func _link(a:Vector2,b:Vector2,strength:float)->void:
	var length:=a.distance_to(b)
	var left:=(b-a).orthogonal().normalized()
	var phase:=_rnd(0.,TAU)
	var steps:=maxi(4,ceili(length/10.))
	var prev:=a
	for i in range(1,steps+1):
		var f:=float(i)/steps
		var p:=a.lerp(b,f)+left*strength*sin(PI*f)*(sin(f*6.1+phase)+.28*cos(f*12.5-phase))
		_index(_routes,Rect2(prev,p-prev).abs().grow(12.),Vector4(prev.x,prev.y,p.x,p.y))
		prev=p

func _plan_map()->void:
	settlements=SITE_PLAN.generate(world_seed)
	random.seed=world_seed ^ 0x761db
	_trail_phase=_rnd(0.,TAU)
	for plot in settlements:
		var area:Rect2=plot.area
		var c:Vector2=plot.center
		_index(_streets,area.grow(25.),area)
		if plot.parent<0:
			_link(Vector2(0,9),Vector2(0,27),.44)
			_link(Vector2(0,27),c,3.1)
		else:
			var source:Vector2=settlements[plot.parent].center
			_link(source,c,minf(source.distance_to(c)*.103,15.))
	# The first water hole sits in the same valley as the cave. Other tarns
	# are seeded independently in distinct sectors and never drown a village.
	var left:=-1. if random.randf()<.5 else 1.
	var hints:=[Vector2(left*57.,97.),Vector2(-left*78.,-29.),
		Vector2(229.,124.),Vector2(-232.,126.),Vector2(6.,-204.),Vector2(-122.,249.)]
	for n in hints.size():
		var r:=Vector2(_rnd(19.,25.5),_rnd(15.,20.2))
		for attempt in 64:
			var scatter:=25. if n==0 and attempt<32 else minf(112.,42.+attempt*1.4)
			var p:Vector2=hints[n]+Vector2(_rnd(-scatter,scatter),_rnd(-scatter,scatter))
			var bounds:=Rect2(p-r,r*2.)
			if not BOUNDS.grow(-25.).encloses(bounds) or p.length()<62.:
				continue
			var ok:=true
			for plot in settlements:
				if bounds.grow(14.).intersects(plot.area):
					ok=false
					break
			if not ok:
				continue
			for lake in _lakes:
				if bounds.grow(24.).intersects(lake):
					ok=false
					break
			if not ok:
				continue
			# Test a ring of samples as well as the centre: a winding path
			# may be outside the centre's spatial-index bucket.
			for j in range(16):
				var a:=j*TAU/16.
				var q:=p+Vector2(cos(a),sin(a))*r
				if _trail(q.x,q.y)<9.0:
					ok=false
					break
			if ok:
				_lakes.append(bounds)
				_index(_lake_grid,bounds.grow(17.),bounds)
				break

func _trail(x:float,z:float)->float:
	var cell:=_cell(x,z)
	if not _routes.has(cell):return 50.
	var p:=Vector2(x,z)
	var best:=2500.
	for v:Vector4 in _routes[cell]:
		var a:=Vector2(v.x,v.y)
		var b:=Vector2(v.z,v.w)
		best=minf(best,p.distance_squared_to(Geometry2D.get_closest_point_to_segment(p,a,b)))
	return sqrt(best)

func street_margin(x:float,z:float)->float:
	var cell:=_cell(x,z)
	if not _streets.has(cell):return 100.
	var best:=100.
	for rect:Rect2 in _streets[cell]:
		var q:=(Vector2(x,z)-rect.get_center()).abs()-rect.size*.5
		best=minf(best,maxf(q.x,q.y))
	return best

func _lake(x:float,z:float)->float:
	var k:=_cell(x,z)
	if not _lake_grid.has(k):return 4.
	var d:=4.
	for rect:Rect2 in _lake_grid[k]:
		d=minf(d,((Vector2(x,z)-rect.get_center())/rect.size).length()*2.)
	if d>1.65:return d
	return d+.074*sin(z*.19+x*.16+_trail_phase)+.058*cos(x*.32-z*.24)

func is_lakeside(x:float,z:float)->bool:
	return _lake(x,z)<1.34

func _ground_formula(x:float,z:float)->float:
	var p:=Vector2(x,z)
	var home:=maxf(absf(x)-19.,absf(z+2.)-19.)
	if home<=0.:return 0.
	var town:=street_margin(x,z)
	if town<=5.6:return MUNICIPALITY_HEIGHT
	var upland:=smoothstep(45.,184.,p.length())
	var rolling:=_grain(x*.011,z*.011)
	var ridge:=smoothstep(.35,.88,rolling)
	var h:=1.5+(ridge-0.29)*(3.4+upland*10.)
	h+=(_grain(x*.026+42.,z*.024)-.5)*(5.1+upland*3.)
	h+=(_grain(x*.062,z*.060)-.5)*1.56+(_grain(x*.18,z*.18)-.5)*.36
	# Eroded rim beyond the last clearings; no vertical wall at the map edge.
	var rim:=maxf(absf(x),absf(z-44.))
	h+=smoothstep(330.,367.,rim)*(7.+13.*_grain(x*.032,z*.032))
	# Gentle pass over high ridges. The colour follows exactly this route.
	var path:=_trail(x,z)
	h=lerpf(MUNICIPALITY_HEIGHT,h,.26+.74*smoothstep(1.,11.4,path))
	h=lerpf(MUNICIPALITY_HEIGHT,maxf(h,-.19),smoothstep(5.6,22.,town))
	var shore:=_lake(x,z)
	if shore<1.56:
		var bank:=lerpf(-2.43,.20,smoothstep(.62,1.10,shore))
		h=lerpf(bank,h,smoothstep(1.03,1.52,shore))
	return h*smoothstep(0.,13.5,home)

# A 1.375 m grid close to the player; far tiles use every fourth sample.
# Extra border vertices interpolate the exact coarse edge, never a skirt.
# This also keeps height queries invariant when adjacent tiles trade LODs.
func _sample(i:int,j:int)->float:
	var k:=j*NX+i
	if heights[k]>-900.:return heights[k]
	var h:float
	if i%CELLS==0 and j%COARSE:
		var f:=j%COARSE
		h=lerpf(_sample(i,j-f),_sample(i,j-f+COARSE),float(f)/COARSE)
	elif j%CELLS==0 and i%COARSE:
		var f:=i%COARSE
		h=lerpf(_sample(i-f,j),_sample(i-f+COARSE,j),float(f)/COARSE)
	else:
		h=_ground_formula(OX+i*GRID,OZ+j*GRID)
	heights[k]=h
	return heights[k]

func height_at(x:float,z:float)->float:
	if heights.is_empty():return 0.
	var dx:=(x-OX)/GRID
	var dz:=(z-OZ)/GRID
	var i:=floori(dx)
	var j:=floori(dz)
	if i<0 or i>=NX-1 or j<0 or j>=NZ-1:
		return _ground_formula(x,z)
	var a:=dx-i
	var b:=dz-j
	if a+b<=1.0:
		return _sample(i,j)*(1.-a-b)+_sample(i+1,j)*a+_sample(i,j+1)*b
	return _sample(i+1,j+1)*(a+b-1.)+_sample(i,j+1)*(1.-a)+_sample(i+1,j)*(1.-b)

func _shade(x:float,z:float,rx:float,rz:float,strength:float)->void:
	var u:=(x-OX)/GRID
	var v:=(z-OZ)/GRID
	for j in range(maxi(0,floori(v-rz/GRID)),mini(NZ,ceili(v+rz/GRID)+1)):
		for i in range(maxi(0,floori(u-rx/GRID)),mini(NX,ceili(u+rx/GRID)+1)):
			var a:=(i-u)*GRID/rx
			var b:=(j-v)*GRID/rz
			var t:=maxf(0.0,1.-a*a-b*b)
			ground_shade[j*NX+i]*=1.0-strength*t*t

func _outside_cave(x:float,z:float)->bool:
	var cx:=maxf(0.,absf(x)-13.9)
	var cz:=maxf(0.,absf(z+2.25)-14.7)
	return cx*cx+cz*cz>4.15*4.15

func can_move(x:float,z:float)->bool:
	if not BOUNDS.has_point(Vector2(x,z)):
		return false
	if not _outside_cave(x,z):
		if z< -10.34 or absf(x)>8.12+smoothstep(12.,17.,z)*1.87:
			return false
		for b in formations:
			if Vector2(x-b.x,z-b.y).length_squared()<b.z*b.z:
				return false
	# Water is shallow at the shore. Stop before a giant is knee deep.
	return not _lake_grid.has(_cell(x,z)) or height_at(x,z)>=-1.58

func camera_distance(target:Vector3,direction:Vector3,distance:float)->float:
	var from_exterior:=_outside_cave(target.x,target.z) and (absf(target.x)>11. or target.z< -10.34)
	for i in range(1,ceili(distance/.52)+1):
		var t:=minf(distance,i*.52)
		var probe:=target+direction*t
		var blocked:=false
		if not _outside_cave(probe.x,probe.z):
			var roof:=14.1-smoothstep(3.9,11.6,absf(probe.x))*5.7
			var tunnel:=probe.z>=-11.49 and absf(probe.x)<9.39 and probe.y<roof
			blocked=probe.y<21. and (from_exterior or not tunnel)
		if blocked or height_at(probe.x,probe.z)>probe.y-.56:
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

func _ground_strip(batch:Batch,sector:Sector,row:int,stride:int)->void:
	var width:=floori(float(CELLS)/stride)+1
	var j:=sector.key.y*CELLS+row*stride
	var z:=OZ+GRID*j
	for col in width:
		var i:=sector.key.x*CELLS+col*stride
		var x:=OX+GRID*i
		var h:=_sample(i,j)
		var n:=Vector3(_sample(maxi(0,i-stride),j)-_sample(mini(NX-1,i+stride),j),
			2.*GRID*stride,_sample(i,maxi(0,j-stride))-_sample(i,mini(NZ-1,j+stride))).normalized()
		var grain:=_grain(x*.081,z*.081)
		var speck:=_grain(x*.27+4.,z*.27)
		var path:=_trail(x,z)+speck*1.3-.67
		var trail:=1.-smoothstep(1.2,3.8,path)
		var sand:=(1.-smoothstep(-.5,.4,h))*(1.-smoothstep(1.10,1.28,_lake(x,z)))
		var pebble:=maxf(trail,sand)
		var rocky:=maxf(smoothstep(9.,18.,h)*.76,1.-smoothstep(.78,.97,n.y))
		var meadow:=DARK_GRASS.lerp(LIT_GRASS,smoothstep(.08,.85,grain))
		var dry:=smoothstep(.46,.88,_grain(x*.012+87.,z*.012))*smoothstep(.28,.72,speck)
		meadow=meadow.lerp(SUN_GRASS,.67*dry).lerp(RIDGE,rocky)
		meadow=meadow.lerp(EARTH,trail*.89).lerp(SHORE,sand*.87)
		var outside:=smoothstep(8.5,17.5,maxf(absf(z+1.),absf(x)*.91))
		if outside<1.:
			var grotto:=COLD_BED.lerp(DARK_BED,(1.-smoothstep(0.,4.7,Vector2(x,z).length()))*.55)
			grotto=grotto.lerp(FIRELIGHT,.7/(1.+.31*Vector2(absf(x)-4.95,z+4.98).length_squared()))
			meadow=grotto.lerp(meadow,outside)
			rocky=maxf(rocky,1.-outside)
		var shade:=ground_shade[j*NX+i] if stride==1 else .94
		var tint:=meadow*((.84+.3*speck)*shade)
		tint.a=1.
		var current:=batch.vertex(Vector3(x,h,z),n,tint,Vector2(pebble*outside,rocky))
		if col>0 and row>0:
			batch.quad(current-1,current,current-width,current-width-1)

func _build_coarse()->void:
	for z in ACROSS:
		for x in ACROSS:
			var sector:=Sector.new()
			sector.key=Vector2i(x,z)
			sector.center=BOUNDS.position+(Vector2(x,z)+Vector2(.5,.5))*CHUNK
			sector.salt=(world_seed*715827883) ^ (x*73856093) ^ (z*19349663)
			_regions.append(sector)
			var base:=Batch.new()
			for row in range(1+floori(float(CELLS)/COARSE)):
				_ground_strip(base,sector,row,COARSE)
			sector.far_ground=_display(base,soil,woodland,"Hills %d,%d" % [x,z])

# Shadows from trees just across a border must already be in the shared
# ground atlas, whichever side was visited first. One region per time slice.
func _register_neighbor(sector:Sector)->bool:
	for j in range(maxi(0,sector.key.y-1),mini(ACROSS,sector.key.y+2)):
		for i in range(maxi(0,sector.key.x-1),mini(ACROSS,sector.key.x+2)):
			var adjacent:=_regions[j*ACROSS+i]
			if not adjacent.sites_ready:
				_register_sites(adjacent)
				return true
	return false

func _start_ground(sector:Sector)->void:
	_ground_job=sector
	_ground_row=0
	_ground_batch=Batch.new()

func _continue_ground(deadline:int)->void:
	while _ground_row<=CELLS:
		_ground_strip(_ground_batch,_ground_job,_ground_row,1)
		_ground_row+=1
		if deadline and Time.get_ticks_usec()>=deadline:
			return
	var under_cave:=_ground_job.center.length_squared()<=32.*32.
	_ground_job.detail=_display(_ground_batch,soil,self if under_cave else woodland,"Meadow %d,%d" % [_ground_job.key.x,_ground_job.key.y])
	_ground_job.far_ground.hide()
	_ground_job=null
	_ground_batch=null

# The near mesh and the collider refer to the same triangulated lattice.
# Streaming only changes drawing detail; seeded objects and their broken state
# live independently of render instances, including remote impacts off screen.
func _sector_at(x:float,z:float)->Sector:
	var i:=clampi(floori((x-OX)/CHUNK),0,ACROSS-1)
	var j:=clampi(floori((z-OZ)/CHUNK),0,ACROSS-1)
	return _regions[j*ACROSS+i]

func update_stream(center:Vector3)->void:
	if _regions.is_empty():return
	var focus:=Vector2(center.x,center.z)
	if _sky_crown!=null:
		_sky_crown.position=Vector3(center.x*.56,0,center.z*.56)
	if _stream_at.distance_squared_to(focus)<49.:
		return
	_stream_at=focus
	_queue.clear()
	for sector in _regions:
		var d:=sector.center.distance_to(focus)
		sector.distance=d
		sector.wanted=0
		if d<260. or (sector.level>=1 and d<280.):sector.wanted=1
		if d<140. or (sector.level>=2 and d<160.):sector.wanted=2
		if d<87. or (sector.level>=3 and d<108.):sector.wanted=3
		if sector.level!=sector.wanted:
			_queue.append(sector)
	_queue.sort_custom(func(a:Sector,b:Sector)->bool:
		return a.distance>b.distance)
	if _ground_job!=null and _ground_job.wanted<2:
		_ground_job=null
		_ground_batch=null

func _pump_stream(micros:int=2250)->void:
	if _queue.is_empty() and _ground_job==null:return
	var deadline:=Time.get_ticks_usec()+micros
	while Time.get_ticks_usec()<deadline:
		if _ground_job!=null:
			_continue_ground(deadline)
			continue
		if _queue.is_empty():break
		var sector:Sector=_queue.back()
		if sector.wanted>=1 and not sector.sites_ready:
			_register_sites(sector)
			continue
		if sector.wanted>=2 and sector.detail==null:
			if _register_neighbor(sector):continue
			_start_ground(sector)
			continue
		_queue.pop_back()
		_decorate(sector,sector.wanted)

func _release(node:Node3D)->void:
	if node!=null:
		node.hide()
		node.queue_free()

func _decorate(sector:Sector,level:int)->void:
	if level<2 and sector.center.length_squared()>32.*32.:
		_release(sector.detail)
		sector.detail=null
		sector.far_ground.show()
	if sector.woods!=null:
		for tree in sector.pines:
			tree.batch=null
		_release(sector.woods)
		sector.woods=null
	if sector.brush!=null:
		_release(sector.brush)
		sector.brush=null
	sector.level=level
	if level==0:return
	sector.woods=Node3D.new()
	sector.woods.name="Forest %d,%d" % [sector.key.x,sector.key.y]
	woodland.add_child(sector.woods)
	_draw_trees(sector)
	if level>=2:
		_draw_rocks(sector)
	if level>=3:
		_scatter(sector)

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

func _build_cave()->void:
	var rock:=Batch.new()
	var vault:=Batch.new()
	var burnished:=Batch.new()
	var gems:=Batch.new()
	var mossed:=Batch.new()
	var S:=[_vc("#354253"),_vc("#454d56"),_vc("#303b4e"),_vc("#54616a"),_vc("#37495a"),_vc("#484a54")]
	var wallcol:=_vc("#3b4857")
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
		formations.append(Vector3(pillar.x*CAVE_SCALE.x,pillar.z*CAVE_SCALE.z,1.75))
		var hearth:=Vector3(s*6.88,.02,-6.83)
		_hearth(hearth,s)
		formations.append(Vector3(hearth.x*CAVE_SCALE.x,hearth.z*CAVE_SCALE.z,1.32))
		_shade(hearth.x*CAVE_SCALE.x,hearth.z*CAVE_SCALE.z,2.7,2.42,.61)
		for j in range(5):
			var x:float=[s*9.24,s*12.1,s*13.4,s*13.15,s*10.4][j]
			var z:float=[-12.37,-2.8,6.2,15.3,20.1][j]
			var spire:=_rnd(1.22,2.58)
			formations.append(Vector3(x*CAVE_SCALE.x,z*CAVE_SCALE.z,1.19))
			_shade(x*CAVE_SCALE.x,z*CAVE_SCALE.z,2.15,2.05,.54)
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
	_pool_light(at+Vector3(0,2.80,0),_vc("#ff9853"),3.58,13.08,true)
	var glow_sheet:=PlaneMesh.new()
	glow_sheet.size=Vector2(9.1,8.7)
	var gold_light:=_shader(preload("res://world_assets/pool.gdshader"))
	glow_sheet.material=gold_light
	var halo_floor:=MeshInstance3D.new()
	halo_floor.mesh=glow_sheet
	halo_floor.cast_shadow=GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	halo_floor.position.y=.020
	base.add_child(halo_floor)

func _fern(b:Batch,p:Vector3,size:float,tint:Color,style:int)->void:
	var angle:=_rnd(0.,TAU)
	for k in range(6):
		var a:=angle+float(k)*2.4
		var side:=Vector3(cos(a),0,sin(a))*size*_rnd(.31,.82)
		var offset:=Vector3(-side.z,0,side.x)*.35
		var peak:=p+Vector3.UP*size*(.57+.05*k)+side
		var base:=p+side*.04
		b.face(base+offset*.39,base-offset*.39,peak-offset,peak+offset,tint,Rect2(0,0,1,1),Vector3.UP)

func _template(kind:int, low:bool=false, trimmed:bool=false)->ArrayMesh:
	var trunk:=Batch.new()
	var needles:=Batch.new()
	var h:=PINE_HEIGHT
	var stem_width:float=[.172,.194,.154][kind]
	var bend:=Vector3(.155*kind-.16,0,.09-.095*kind)
	var tint:=_vc("#795438")
	var palette:=[_vc("#32846a"),_vc("#3c7356"),_vc("#e0a046")]
	var pine_col:Color=palette[kind]
	_rod(trunk,Vector3.UP*(.34 if trimmed else -.16),bend+Vector3.UP*h*.92,stem_width,.038,tint,7)
	for i in range(0 if trimmed or low else 4):
		var a:=float(i)*TAU/4.+kind*.67
		var d:=Vector3(cos(a),0,sin(a))
		_rod(trunk,d*.54-Vector3.UP*.071,d*.108+Vector3.UP*.20,stem_width*.14,stem_width*.58,tint,4,a)
	var whorls:=4 if low else 6
	var w:=1.36 if kind!=2 else 1.27
	for j in range(whorls):
		var t:=float(j)/whorls
		var arms:=(4 if low else 6)-(1 if t>.6 else 0)
		for i in range(arms):
			var a:=float(i)*TAU/arms+j*2.399963+kind*.61+_rnd(-.22,.21)
			var d:=Vector3(cos(a),0,sin(a))
			var span:=w*(1.-.76*t)*_rnd(.84,1.22)
			var side:=d.cross(Vector3.UP)*span*(1.11 if low else .86)
			var p:=bend*t+Vector3.UP*(h*(.39+.59*t+_rnd(-.03,.03)))
			var q:=p+d*span-Vector3.UP*(h*(.215-.11*t)*_rnd(.86,1.31))
			var inner:=pine_col*(.44+.56*t)
			var outer:=pine_col.lerp(_vc("#b5c769"),t*t*.325+maxf(0.,-d.x+d.z)*.048)*_rnd(.88,1.34)
			var k:=needles.vertex(p-side*.6,Vector3.UP,inner,Vector2(0,0))
			needles.vertex(p+side*.6,Vector3.UP,inner,Vector2(1,0))
			needles.vertex(q+side,Vector3.UP,outer,Vector2(1,1))
			needles.vertex(q-side,Vector3.UP,outer,Vector2(0,1))
			needles.quad(k,k+1,k+2,k+3)
	for i in range(2):
		var a:=float(i)*PI*.5
		var side:=Vector3(cos(a),0,sin(a))*w*.36
		var top:=bend+Vector3.UP*(h*1.03)
		var neck:=bend+Vector3.UP*(h*.77)
		var k:=needles.vertex(neck-side,Vector3.UP,pine_col,Vector2(0,0))
		needles.vertex(neck+side,Vector3.UP,pine_col,Vector2(1,0))
		needles.vertex(top+side,Vector3.UP,pine_col.lightened(.27),Vector2(1,1))
		needles.vertex(top-side,Vector3.UP,pine_col.lightened(.27),Vector2(0,1))
		needles.quad(k,k+1,k+2,k+3)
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

func _forest_library()->void:
	random.seed=world_seed ^ 0x21ec6e
	stump_mesh=_template_stump()
	for tier in range(2):
		for kind in range(3):
			var before:=random.state
			available_trees.append(_template(kind,tier==1))
			if tier==0:
				var after:=random.state
				random.state=before
				fallen_trees.append(_template(kind,false,true))
				random.state=after
	_canopy=_canopy_mesh()
	for i in range(4):
		var b:=Batch.new()
		var swatch:Color=[Color("#7d7869"),Color("#817f6d"),Color("#797677"),Color("#72706b")][i]
		_rock(b,Vector3.ZERO,Vector3.ONE,swatch,false,10,_rnd(-.22,.26))
		for n in 2:
			var q:=Vector3(_rnd(-1.,1.),-.09,_rnd(-1.,1.))
			_rock(b,q,Vector3(_rnd(.28,.63),_rnd(.32,.64),_rnd(.31,.68)),swatch,false,7,_rnd(-.13,.32))
		var mesh:=ArrayMesh.new()
		b.add_surface(mesh,stone)
		_stone_templates.append(mesh)

# At skyline distance one instanced material draws the whole stand instead
# of keeping shaded trunk, needles and root meshes for tens of thousands of trees.
func _canopy_mesh()->ArrayMesh:
	var b:=Batch.new()
	for i in 3:
		var angle:=i*PI/3.
		var side:=Vector3(cos(angle),0.,sin(angle))
		for h in 3:
			var root:=Vector3.UP*(.34+h*1.04)
			var top:=root+Vector3.UP*(2.5-h*.02)
			var w:=side*(1.46-h*.343)
			var tint:=Color.WHITE*(.65+.17*h)
			tint.a=1.
			b.face(top-w*.18,top+w*.18,root+w,root-w,tint,Rect2(0.,0.,1.,1.),Vector3.UP)
	var mesh:=ArrayMesh.new()
	b.add_surface(mesh,pine_skin)
	return mesh

func _add_tree_site(sector:Sector,p:Vector3,kind:int,s:float)->void:
	var tree:=Pine.new()
	tree.point=p
	tree.species=kind
	tree.timber=fallen_trees[kind]
	var h:=s*_rnd(.94,1.08)
	var width:=s*_rnd(.86,1.094)
	tree.transform=Transform3D(Basis(Vector3.UP,_rnd(0,TAU)).scaled_local(Vector3(width,h,width)),p)
	tree.tall=PINE_HEIGHT*h
	tree.thickness=width
	tree.tint=Color(_rnd(.89,1.1),_rnd(.91,1.12),_rnd(.84,1.1),1.)
	if random.randf()<.16:tree.tint*=Color("#b4bfaf")
	sector.pines.append(tree)
	pine_count+=1
	var cell:=Vector2i(floori(p.x/TREE_CELL),floori(p.z/TREE_CELL))
	if not tree_map.has(cell):tree_map[cell]=[]
	tree_map[cell].append(tree)
	_shade(p.x,p.z,2.4*s,2.4*s,.49)
	_shade(p.x+1.08*s,p.z-1.54*s,2.4*s,2.34*s,.285)

func _register_sites(sector:Sector)->void:
	if sector.sites_ready:return
	sector.sites_ready=true
	random.seed=sector.salt ^ 0x22af73
	var start:=sector.center-Vector2.ONE*(CHUNK*.5)
	for row in range(11):
		for col in range(11):
			var x:=start.x+(col+_rnd(.085,.915))*4.
			var z:=start.y+(row+_rnd(.085,.915))*4.
			if not _outside_cave(x,z) or street_margin(x,z)<1.4 or _trail(x,z)<2.48:
				continue
			if absf(x)<2.2 and z>=0. and z<54.:continue
			var density:=_grain(x*.027,z*.026)+.28*_grain(x*.069,z*.072)
			if density+.36*random.randf()<.675:continue
			var y:=height_at(x,z)
			if y<-.17 or y>15.:continue
			var red:=.051+.138*smoothstep(.33,.75,_grain(x*.016+62.,z*.016))
			var kind:=2 if random.randf()<red else random.randi_range(0,1)
			var size:=_rnd(.785,1.145)
			if random.randf()<.076:size*=.73
			_add_tree_site(sector,Vector3(x,y,z),kind,size)
	# The first few saplings are on the approach so W alone gives a real
	# sweeping hit, rather than an invisible trigger or a collision slowdown.
	for q:Vector2 in TRAIL_TREES:
		if _sector_at(q.x,q.y)==sector and street_margin(q.x,q.y)>1.38:
			_add_tree_site(sector,Vector3(q.x,height_at(q.x,q.y),q.y),random.randi_range(0,2),_rnd(.89,1.07))
	random.seed=sector.salt ^ 0x630c23
	for j in range(22):
		var x:=start.x+_rnd(.7,CHUNK-.7)
		var z:=start.y+_rnd(.7,CHUNK-.7)
		if not _outside_cave(x,z) or _trail(x,z)<3.7 or street_margin(x,z)<2.1:
			continue
		if absf(x)<3. and z>=0. and z<54.:continue
		var y:=height_at(x,z)
		if y<-.31:continue
		var s:=.29+pow(random.randf(),2.34)*1.39
		if y>6.2:s*=1.35
		var size:=Vector3(s,s*_rnd(.59,1.19),s*_rnd(.68,1.37))
		sector.rocks.append(Transform3D(Basis(Vector3.UP,_rnd(0,TAU)).scaled_local(size),Vector3(x,y-.06,z)))
		_shade(x,z,s*1.63,s*1.33,.48)

func _multi(target:Node3D,mesh:Mesh,count:int,use_tint:bool,shadows:bool,caption:String)->MultiMesh:
	var instance:=MultiMeshInstance3D.new()
	instance.name=caption
	var m:=MultiMesh.new()
	m.transform_format=MultiMesh.TRANSFORM_3D
	m.use_colors=use_tint
	m.mesh=mesh
	m.instance_count=count
	instance.multimesh=m
	instance.cast_shadow=GeometryInstance3D.SHADOW_CASTING_SETTING_ON if shadows else GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	target.add_child(instance)
	return m

func _draw_trees(sector:Sector)->void:
	var far:=sector.level==1
	var by_species:=[[],[],[]]
	for tree in sector.pines:
		if not tree.fallen:by_species[0 if far else tree.species].append(tree)
	for species in (1 if far else 3):
		var group:Array=by_species[species]
		if group.is_empty():continue
		var mesh:Mesh=_canopy if far else available_trees[species+(3 if sector.level==2 else 0)]
		var m:=_multi(sector.woods,mesh,group.size(),true,sector.level==3,"Pine stand")
		for i in group.size():
			var tree:Pine=group[i]
			tree.batch=m
			tree.slot=i
			m.set_instance_transform(i,tree.transform)
			var tint:=tree.tint
			if far:
				var p:Color=[Color("#366f5e"),Color("#427154"),Color("#c68e3e")][tree.species]
				tint=tint*p
			m.set_instance_color(i,tint)

func _draw_rocks(sector:Sector)->void:
	for i in 4:
		var n:=sector.rocks.size()-i
		if n<=0:continue
		var count:=ceili(float(n)*.25)
		var m:=_multi(sector.woods,_stone_templates[i],count,false,sector.level==3,"Mossy outcrops")
		for k in count:
			m.set_instance_transform(k,sector.rocks[k*4+i])

func _scatter(sector:Sector)->void:
	random.seed=sector.salt ^ 0x7895bad
	sector.brush=Node3D.new()
	sector.brush.name="Wild garden"
	woodland.add_child(sector.brush)
	var sites:=PackedVector3Array()
	var pebbles:=PackedVector3Array()
	var start:=sector.center-Vector2.ONE*(CHUNK*.5)
	for i in range(319):
		var x:=start.x+random.randf()*CHUNK
		var z:=start.y+random.randf()*CHUNK
		if not _outside_cave(x,z) or street_margin(x,z)<.55:continue
		var y:=height_at(x,z)
		if y<LAKE_LEVEL+.045:continue
		if absf(height_at(x+.39,z)-y)>.25 or absf(height_at(x,z+.39)-y)>.25:continue
		var pt:=Vector3(x,y,z)
		if _trail(x,z)<2.02 or _lake(x,z)<1.12:
			pebbles.append(pt)
		else:
			sites.append(pt)
	art.scatter(sector.brush,sites,sector.salt,pebbles)

func apply_remote_tree(at:Vector3,direction:Vector3)->int:
	last_hit_position=Vector3.INF
	if not at.is_finite() or not direction.is_finite() or not BOUNDS.grow(.2).has_point(Vector2(at.x,at.z)):
		return 0
	var sector:=_sector_at(at.x,at.z)
	_register_sites(sector)
	var best:=.50*.50
	var found:Pine
	for tree in sector.pines:
		var d:=Vector2(at.x,at.z).distance_squared_to(Vector2(tree.point.x,tree.point.z))
		if d<best:
			found=tree
			best=d
	if found==null or found.fallen:return 0
	var dir:=Vector3(direction.x,0.,direction.z).normalized()
	if dir.is_zero_approx():dir=Vector3.BACK
	_drop(found,dir)
	last_hit_position=found.point
	felled_count+=1
	return 1

func knock_trees(from:Vector3,to:Vector3,velocity:Vector3)->int:
	last_hit_position=Vector3.INF
	var horizontal:=Vector2(velocity.x,velocity.z)
	if horizontal.length_squared()<.035:
		return 0
	var a:=Vector2(from.x,from.z)
	var b:=Vector2(to.x,to.z)
	var direction:=Vector3(velocity.x,0,velocity.z).normalized()
	_register_sites(_sector_at(a.x,a.y))
	_register_sites(_sector_at(b.x,b.y))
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
	if tree.batch!=null:
		tree.batch.set_instance_transform(tree.slot,Transform3D(tiny,tree.point+Vector3.DOWN*60.))
		tree.batch=null
	if _stream_at.distance_squared_to(Vector2(tree.point.x,tree.point.z))>175.*175.:
		return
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

# A broad rocky rim closes the actual map outside its last walkable sample.
# The blue, snow-edged mountain crowns sit much farther out than the roads.
func _build_landmarks()->void:
	random.seed=world_seed ^ 0x33867
	var ledge:=Batch.new()
	var ridge_rocks:=Batch.new()
	var distant:=Batch.new()
	var steps:=floori(float(ACROSS*CELLS)/COARSE)
	var corners:=[BOUNDS.position,Vector2(BOUNDS.end.x,OZ),BOUNDS.end,Vector2(OX,BOUNDS.end.y)]
	var centre:=BOUNDS.get_center()
	for side in range(4):
		var a:Vector2=corners[side]
		var b:Vector2=corners[(side+1)%4]
		var normal:=(b-a).orthogonal().normalized()
		for band in range(6):
			for i in range(steps+1):
				var v:=a.lerp(b,float(i)/steps)
				var p:=v+(v-centre)*(band*.032)
				var h:=_ground_formula(p.x,p.y)
				if band>0:
					var broad:=_grain(p.x*.013,p.y*.013)
					var spur:=_grain(p.x*.021,p.y*.021)
					h=lerpf(h,16.+broad*22.+spur*19.,smoothstep(0.,4.5,band))
				var c:=Color("#64714e").lerp(Color("#708783"),smoothstep(4.,30.,h))
				c=c.lerp(Color("#94a098"),smoothstep(22.,48.,h)*.85)
				var k:=ledge.vertex(Vector3(p.x,h,p.y),Vector3(-normal.x,1.5,-normal.y).normalized(),c,Vector2(.0,smoothstep(4.,18.,h)))
				if band>0 and i>0:ledge.quad(k-steps-2,k-1,k,k-steps-1)
		for i in range(41):
			var v:=a.lerp(b,(i+random.randf())/41.)+normal*_rnd(6.,17.)
			var y:=minf(_ground_formula(v.x,v.y)*.54,11.)
			var size:=Vector3(_rnd(9.,21.),_rnd(18.,36.),_rnd(9.,21.))
			var swatch:=Color("#596e6a").lerp(Color("#798878"),random.randf())
			_rock(ridge_rocks,Vector3(v.x,y-3.5,v.y),size,swatch,false,9,_rnd(-.36,.31))
	# The front rim is part of the same geology as the forest. A low
	# contrast triplanar wash preserves stone relief near the boundary.
	var granite_paint:=stone.duplicate() as StandardMaterial3D
	granite_paint.albedo_color=Color(.57,.63,.72)
	granite_paint.uv1_scale=Vector3(.064,.082,.064)
	granite_paint.emission_enabled=true
	granite_paint.emission=Color(.103,.135,.139)
	granite_paint.emission_energy_multiplier=.35
	_display(ledge,soil,woodland,"Beyond the valley")
	_display(ridge_rocks,granite_paint,woodland,"High passes")
	_sky_crown=Node3D.new()
	_sky_crown.name="Blue ranges"
	woodland.add_child(_sky_crown)
	for ring in range(2):
		var radius:=778. if ring==1 else 691.
		var amplitude:=179. if ring==1 else 119.
		var light:=Color("#b5c5c8") if ring==1 else Color("#8ba3ad")
		var dark:=Color("#839eae") if ring==1 else Color("#637f92")
		var layers:=10
		var segments:=214
		for j in range(layers+1):
			var t:=float(j)/layers
			for i in range(segments+1):
				var angle:=TAU*float(i%segments)/segments
				var u:=cos(angle)
				var v:=sin(angle)
				var rib:=_grain(u*7.5+ring*5.6,v*7.5-2.4)
				var crag:=_grain(u*24.2+13.*ring,v*24.2-2.)
				var peak:=amplitude*(.33+.88*rib+.44*crag+.09*sin(angle*29.0+ring))
				var y:=peak*t-22.+10.*t*_grain(u*34.+t,v*34.-t)
				var d:=radius+51.*t+21.*crag+34.*_grain(u*15.-t,v*15.)
				var c:=dark.lerp(light,.23+.58*_grain(u*19.-2.*t,v*19.-1.8*t))
				var frost:=smoothstep(.72,.89,t)*smoothstep(92.,162.,y+49.*crag-24.)
				c=c.lerp(Color("#ced7d6"),frost)
				var k:=distant.vertex(Vector3(d*u,y,d*v),Vector3(-u,.57,-v).normalized(),c,Vector2(angle,t))
				if j>0 and i>0:
					distant.quad(k-segments-2,k-1,k,k-segments-1)
	var mountain_paint:=_standard(Color.WHITE)
	mountain_paint.shading_mode=BaseMaterial3D.SHADING_MODE_UNSHADED
	mountain_paint.vertex_color_use_as_albedo=true
	mountain_paint.vertex_color_is_srgb=true
	_display(distant,mountain_paint,_sky_crown,"Far mountain silhouettes")
	var water:=_shader(WATER_SH)
	for bounds in _lakes:
		var center:=bounds.get_center()
		var surface:=PlaneMesh.new()
		surface.size=bounds.size*1.34+Vector2.ONE*6.
		surface.subdivide_width=22
		surface.subdivide_depth=22
		surface.material=water
		var lake:=MeshInstance3D.new()
		lake.name="Mountain tarn"
		lake.mesh=surface
		lake.position=Vector3(center.x,LAKE_LEVEL,center.y)
		lake.cast_shadow=GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		woodland.add_child(lake)

func _process(dt:float)->void:
	_pump_stream()
	# A camera looking into the rock chamber cannot see the outside valley.
	# Keep its four floor panels, but cull the forest behind the stone wall.
	var camera:=get_viewport().get_camera_3d()
	if camera!=null:
		var eye:=camera.global_position
		var inside:=eye.z>=0. and eye.z<16. and absf(eye.x)<9.5 and eye.y<13.2
		var closed:=inside and camera.global_basis.z.z>.69 and _stream_at.length_squared()<28.*28.
		if woodland.visible==closed:
			woodland.visible=not closed
	calm_time+=dt
	for i in range(falling.size()-1,-1,-1):
		var tree:=falling[i]
		tree.age+=dt
		_place_falling(tree,tree.age)
		if tree.age>=1.44:
			_finish_drop_at(i)
	for i in range(hearth_lights.size()):
		var lamp:=hearth_lights[i]
		lamp.light_energy=3.58+.26*sin(calm_time*6.02+i)+.082*sin(calm_time*13.72+2.*i)
