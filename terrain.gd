extends Node3D
## A welded, chunked cube-sphere with a planar surveying camp at the north pole.
## One height field defines geometry, PBR material inputs, ocean shoreline and query API.

const TILE := 24
const GRID := 96
const CAMP_CUT_0 := 36
const CAMP_CUT_1 := 60
const APERTURE := 5.5
const SEA := -1.85
const SUN := Vector3(.629, .622, -.465)
const EARTH_SHADER := preload("res://assets/terra/earth.gdshader")
const WATER_SHADER := preload("res://assets/terra/water.gdshader")
const BARK_SHADER := preload("res://assets/terra/bark.gdshader")
const FOLIAGE_SHADER := preload("res://assets/terra/foliage.gdshader")
const TUFT_SHADER := preload("res://assets/terra/tuft.gdshader")
const STONE_SHADER := preload("res://assets/terra/stone.gdshader")
const TREE_MESH := preload("res://assets/terra/tree_mesh.gd")
const MESH_KIT := preload("res://assets/terra/mesh_kit.gd")
const TEX_PATH := "res://assets/terra/"
const FACES: Array[Vector3] = [
	Vector3.UP, Vector3.RIGHT, Vector3.BACK,
	Vector3.DOWN, Vector3.RIGHT, Vector3.FORWARD,
	Vector3.RIGHT, Vector3.UP, Vector3.FORWARD,
	Vector3.LEFT, Vector3.UP, Vector3.BACK,
	Vector3.BACK, Vector3.RIGHT, Vector3.DOWN,
	Vector3.FORWARD, Vector3.LEFT, Vector3.DOWN,
]

var _radius := 180.0
var _continent := FastNoiseLite.new()
var _large := FastNoiseLite.new()
var _detail := FastNoiseLite.new()
var _wet := FastNoiseLite.new()
var _land_mat: ShaderMaterial
var _water_mat: ShaderMaterial
var _built := false
var _quality := 1
var _land_group: Node3D
var _water_group: Node3D
var _tree_group: Node3D
var _foliage_mat: ShaderMaterial
var _apron_grid := PackedVector2Array()
var _apron_vertices := PackedVector3Array()
const APRON_STEPS := 30
var _ground_tris := 0

func _noise(n: FastNoiseLite, seed_value: int, f: float, octaves: int, gain: float) -> void:
	n.seed = seed_value
	n.noise_type = FastNoiseLite.TYPE_SIMPLEX_SMOOTH
	n.frequency = f
	n.fractal_type = FastNoiseLite.FRACTAL_FBM
	n.fractal_octaves = octaves
	n.fractal_gain = gain

func _textures() -> void:
	_land_mat = ShaderMaterial.new()
	_land_mat.shader = EARTH_SHADER
	_land_mat.set_shader_parameter("planet_radius", _radius)
	var files := {
		"meadow": "grass_ground_diff",
		"meadow_n": "grass_ground_nor",
		"cliff": "rock_face_04_diff",
		"cliff_n": "rock_face_04_nor",
		"gravel": "stony_dirt_path_diff",
		"gravel_n": "stony_dirt_path_nora",
		"sand": "coast_sand_03_diff",
		"snow": "snow_powder",
	}
	for k: String in files:
		_land_mat.set_shader_parameter(k, load(TEX_PATH + files[k] + ".webp"))
	_water_mat = ShaderMaterial.new()
	_water_mat.shader = WATER_SHADER
	_water_mat.set_shader_parameter("planet_radius", _radius)

func _child(key: String, parent: Node) -> Node3D:
	var n := Node3D.new()
	n.name = key
	parent.add_child(n)
	return n

func build(radius: float = 180.0) -> void:
	if _built:
		return
	_radius = radius
	_noise(_continent, 51219013, 0.0112, 3, .53)
	_noise(_large, 891069, .028, 3, .41)
	_noise(_detail, 62203451, .107, 2, .48)
	_noise(_wet, 185078, .022, 2, .59)
	_textures()
	_land_group = _child("Geology", self)
	_water_group = _child("Ocean and tarns", self)
	_tree_group = _child("Treeline", self)
	# Direction, increasing u, increasing v. Positions match at every shared edge.
	for f in range(6):
		var d := FACES[f * 3]
		var u := FACES[f * 3 + 1]
		var v := FACES[f * 3 + 2]
		for z in range(4):
			for x in range(4):
				_make_square(d, u, v, x * TILE, z * TILE)
	_make_apron()
	_build_scenery()
	_built = true
	set_quality(_quality)

func height_at(dir: Vector3) -> float:
	if dir.length_squared() <= .000001:
		return _radius
	var n := dir.normalized()
	var d := n.abs()
	var face: int = 0 if n.y > 0.0 else 1
	if d.x > d.y and d.x >= d.z:
		face = 2 if n.x > 0.0 else 3
	elif d.z > d.y and d.z > d.x:
		face = 4 if n.z > 0.0 else 5
	var axis := FACES[face * 3]
	var across := FACES[face * 3 + 1]
	var along := FACES[face * 3 + 2]
	var up := axis.dot(n)
	var q := Vector2(across.dot(n), along.dot(n)) / up
	if face == 0:
		if q.length_squared() * _radius * _radius <= 31.0 * 31.0:
			return _radius / n.y
		if q.abs().x <= .25 and q.abs().y <= .25 and _apron_grid.size() > 0:
			var r := _apron_at(q,n)
			if r > 0.0:
				return r
	var st := (q + Vector2.ONE) * (float(GRID) * .5)
	var x := clampi(floori(st.x), 0, GRID-1)
	var z := clampi(floori(st.y), 0, GRID-1)
	var a := _cube_vertex(axis, across, along, x, z)
	var b := _cube_vertex(axis, across, along, x + 1, z)
	var c := _cube_vertex(axis, across, along, x, z + 1)
	if st.x-float(x) + st.y-float(z) <= 1.0:
		return _ray_plane(n,a,b,c)
	return _ray_plane(n,b,c,_cube_vertex(axis,across,along,x+1,z+1))

func _cube_vertex(axis: Vector3, across: Vector3, along: Vector3, x: int, z: int) -> Vector3:
	var u := float(x) * 2.0 / float(GRID) - 1.0
	var v := float(z) * 2.0 / float(GRID) - 1.0
	var n := (axis + across * u + along * v).normalized()
	return n * _radius_for(n)

func _ray_plane(n: Vector3, a: Vector3, b: Vector3, c: Vector3) -> float:
	var k := (b - a).cross(c - a)
	var dot := n.dot(k)
	return a.dot(k) / dot if absf(dot) > .00001 else _radius_for(n)

func _in_triangle(q: Vector2, a: Vector2, b: Vector2, c: Vector2) -> bool:
	var s := (b-a).cross(q-a)
	var t := (c-b).cross(q-b)
	var u := (a-c).cross(q-c)
	return (s >= -.0000001 and t >= -.0000001 and u >= -.0000001) or (s <= .0000001 and t <= .0000001 and u <= .0000001)

func _apron_at(q: Vector2, n: Vector3) -> float:
	var edge := maxf(absf(q.x), absf(q.y))
	if edge < .0001:
		return _radius / n.y
	var k := q * (.25 / edge)
	var steps := CAMP_CUT_1 - CAMP_CUT_0
	var i := 0
	if k.y < -.249999:
		i = floori((k.x + .25) * 2.0 * steps)
	elif k.x > .249999:
		i = steps + floori((k.y + .25) * 2.0 * steps)
	elif k.y > .249999:
		i = 2 * steps + floori((.25 - k.x) * 2.0 * steps)
	else:
		i = 3 * steps + floori((.25 - k.y) * 2.0 * steps)
	var count := steps*4
	var j := clampi(floori((q.length() - APERTURE/_radius)/(k.length()-APERTURE/_radius)*APRON_STEPS),0,APRON_STEPS-1)
	for sr in range(maxi(0,j-1),mini(APRON_STEPS-1,j+1)+1):
		for c0 in range(i-1,i+2):
			var u := posmod(c0,count)
			var v := posmod(c0+1,count)
			var a := sr * count + u
			var b := (sr+1) * count + u
			var c := sr * count + v
			var d := (sr+1) * count + v
			if _in_triangle(q,_apron_grid[a],_apron_grid[b],_apron_grid[c]):
				return _ray_plane(n,_apron_vertices[a],_apron_vertices[b],_apron_vertices[c])
			if _in_triangle(q,_apron_grid[b],_apron_grid[d],_apron_grid[c]):
				return _ray_plane(n,_apron_vertices[b],_apron_vertices[d],_apron_vertices[c])
	return 0.0

func _crested_hill(q: Vector2, centre: Vector2, x_size: float, z_size: float, phi: float) -> float:
	var p := (q - centre).rotated(phi)
	var a := absf(p.x / x_size)
	var b := absf(p.y / z_size)
	return exp(-pow(a, 1.4) - pow(b, 1.85))

func _radius_for(n: Vector3) -> float:
	if n.y > .96:
		var tangent_xz := Vector2(n.x, n.z) * (_radius / n.y)
		if tangent_xz.length_squared() <= 32.0 * 32.0:
			return _radius / n.y
	var p := n * _radius
	var land := _continent.get_noise_3dv(p)
	var slopes := _large.get_noise_3dv(p)
	var crags := _detail.get_noise_3dv(p)
	var shelf := smoothstep(-.24, .23, land)
	var spine := smoothstep(.02, .58, slopes * .83 + land * .55)
	var ridges := pow(clampf(1.0 - absf(crags * 1.72), 0.0, 1.0), 2.45)
	var relief := -7.4 + 12.2 * shelf + (spine * (7.6 + ridges * 1.2) + 3.0 * slopes + .59 * crags) * shelf
	# Rounded coastal coves disappear into broad deep-water basins; mountains have
	# a second slightly sharper field, not uniform radial noise.
	if n.y > .77:
		var q := Vector2(n.x, n.z) * (_radius / n.y)
		var r := q.length()
		var peak := maxf(_crested_hill(q, Vector2(-20., -53.), 18.5, 13.0, -.43) * 25.0,
			_crested_hill(q, Vector2(.0, -62.), 16.0, 17.0, .37) * 28.0)
		peak = maxf(peak, _crested_hill(q, Vector2(28., -62.), 17.0, 13.0, -.28) * 19.0)
		peak = maxf(peak, _crested_hill(q, Vector2(42., 9.), 18.5, 17.0, -.15) * 13.0)
		peak = maxf(peak, _crested_hill(q, Vector2(-58., 14.), 23., 12., .56) * 18.0)
		var tarn := _crested_hill(q, Vector2(25.0, -42.0), 12.5, 14.3, .62)
		var fjord := _crested_hill(q, Vector2(53.0, -27.0), 19.5, 13.7, -.63)
		var local := 2.3 + peak + slopes * 3.2 + crags * (1.3 + peak * .068) - tarn * 10.3 - fjord * 13.1
		relief = lerpf(relief, local, 1.0 - smoothstep(61.0, 121.0, r))
		relief = lerpf(_radius / n.y - _radius, relief, smoothstep(32.0, 46.0, r))
	return _radius + clampf(relief, -11.0, 30.5)

func _surface_normal(n: Vector3) -> Vector3:
	var pole := Vector3.UP if absf(n.y) < .94 else Vector3.RIGHT
	var t := pole.cross(n).normalized()
	var b := n.cross(t)
	var dp := .0041
	var h0 := _radius_for((n + t * dp).normalized()) - _radius_for((n - t * dp).normalized())
	var h1 := _radius_for((n + b * dp).normalized()) - _radius_for((n - b * dp).normalized())
	return (n - (h0 * t + h1 * b) / (2.0 * _radius * dp)).normalized()

func _indices_to_mesh(coords: PackedVector3Array, normals: PackedVector3Array, tex: PackedVector2Array, ids: PackedInt32Array) -> ArrayMesh:
	var arrays: Array = []
	arrays.resize(Mesh.ARRAY_MAX)
	arrays[Mesh.ARRAY_VERTEX] = coords
	arrays[Mesh.ARRAY_NORMAL] = normals
	arrays[Mesh.ARRAY_TEX_UV] = tex
	arrays[Mesh.ARRAY_INDEX] = ids
	var m := ArrayMesh.new()
	m.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arrays)
	return m

func _mesh_node(mesh: Mesh, material: Material, parent: Node3D, mat_name: String, shadow: bool) -> void:
	var obj := MeshInstance3D.new()
	obj.mesh = mesh
	obj.name = mat_name
	obj.material_override = material
	obj.gi_mode = GeometryInstance3D.GI_MODE_DISABLED
	if not shadow:
		obj.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	parent.add_child(obj)
	if shadow:
		_ground_tris += floori(mesh.surface_get_array_index_len(0) / 3.0)
		var body := StaticBody3D.new()
		body.collision_layer = 1
		body.collision_mask = 0
		var col := CollisionShape3D.new()
		col.shape = mesh.create_trimesh_shape()
		obj.add_child(body)
		body.add_child(col)

func _make_square(axis: Vector3, across: Vector3, along: Vector3, begin_x: int, begin_z: int) -> void:
	var water := PackedVector3Array()
	var water_uv := PackedVector2Array()
	var vertices := PackedVector3Array()
	var normals := PackedVector3Array()
	var uv := PackedVector2Array()
	var sides := TILE + 1
	for iz in range(sides):
		var v := float(begin_z + iz) / float(GRID) * 2.0 - 1.0
		for ix in range(sides):
			var u := float(begin_x + ix) / float(GRID) * 2.0 - 1.0
			var d := (axis + across * u + along * v).normalized()
			var rad := _radius_for(d)
			vertices.append(d * rad)
			normals.append(_surface_normal(d))
			uv.append(Vector2(rad - _radius, _wet.get_noise_3dv(d * _radius)))
			water.append(d * (_radius + SEA))
			water_uv.append(Vector2(_radius + SEA - rad, 0.0))
	var idx := PackedInt32Array()
	var wid := PackedInt32Array()
	var reverse := across.cross(along).dot(axis) > 0.0
	var north := axis == Vector3.UP
	for iz in range(TILE):
		for ix in range(TILE):
			var x := begin_x + ix
			var z := begin_z + iz
			if north and x >= CAMP_CUT_0 and x < CAMP_CUT_1 and z >= CAMP_CUT_0 and z < CAMP_CUT_1:
				continue
			var a := ix + iz * sides
			var b := a + 1
			var c := a + sides
			var d := c + 1
			var tr := [a, c, b, b, c, d] if reverse else [a, b, c, b, d, c]
			idx.append_array(PackedInt32Array(tr))
			if maxf(maxf(water_uv[a].x, water_uv[b].x), maxf(water_uv[c].x, water_uv[d].x)) > -.15:
				wid.append_array(PackedInt32Array(tr))
	_mesh_node(_indices_to_mesh(vertices, normals, uv, idx), _land_mat, _land_group, "Lithosphere", true)
	if not wid.is_empty():
		var water_norm := PackedVector3Array()
		for p: Vector3 in water:
			water_norm.append(p.normalized())
		_mesh_node(_indices_to_mesh(water, water_norm, water_uv, wid), _water_mat, _water_group, "OpenWater", false)

func _make_apron() -> void:
	# Replace the central square of the northern cube face with an annulus.
	# The exterior loop matches the adjacent faces exactly, while the interior
	# loop lies at xz=5.5 m, y=180 m: no triangle or collision face caps the mine.
	var ring := PackedVector2Array()
	var edge := float(CAMP_CUT_1) * 2.0 / float(GRID) - 1.0
	for j in range(CAMP_CUT_1 - CAMP_CUT_0):
		var k := -edge + 2.0 * float(j) / float(GRID)
		ring.append(Vector2(k, -edge))
	for j in range(CAMP_CUT_1 - CAMP_CUT_0):
		var k := -edge + 2.0 * float(j) / float(GRID)
		ring.append(Vector2(edge, k))
	for j in range(CAMP_CUT_1 - CAMP_CUT_0):
		var k := edge - 2.0 * float(j) / float(GRID)
		ring.append(Vector2(k, edge))
	for j in range(CAMP_CUT_1 - CAMP_CUT_0):
		var k := edge - 2.0 * float(j) / float(GRID)
		ring.append(Vector2(-edge, k))
	var steps := APRON_STEPS
	var verts := PackedVector3Array()
	var normals := PackedVector3Array()
	var uv := PackedVector2Array()
	var water := PackedVector3Array()
	var water_uv := PackedVector2Array()
	var water_norm := PackedVector3Array()
	var idx := PackedInt32Array()
	var wid := PackedInt32Array()
	for s in range(steps + 1):
		var blend := float(s) / float(steps)
		for p: Vector2 in ring:
			var q := (p.normalized() * (APERTURE / _radius)).lerp(p, blend)
			var d := Vector3(q.x, 1.0, q.y).normalized()
			var rad := _radius_for(d)
			verts.append(d * rad)
			_apron_grid.append(q)
			normals.append(_surface_normal(d))
			uv.append(Vector2(rad - _radius, _wet.get_noise_3dv(d * _radius)))
			water.append(d * (_radius + SEA))
			water_uv.append(Vector2(_radius + SEA - rad, 0.0))
			water_norm.append(d)
	var count := ring.size()
	_apron_vertices = verts
	for s in range(steps):
		for i in range(count):
			var a := s * count + i
			var b := (s + 1) * count + i
			var c := s * count + (i + 1) % count
			var d := (s + 1) * count + (i + 1) % count
			var tr := PackedInt32Array([a, b, c, b, d, c])
			idx.append_array(tr)
			if maxf(maxf(water_uv[a].x, water_uv[b].x), maxf(water_uv[c].x, water_uv[d].x)) > -.15:
				wid.append_array(tr)
	_mesh_node(_indices_to_mesh(verts, normals, uv, idx), _land_mat, _land_group, "CampApron", true)
	if not wid.is_empty():
		_mesh_node(_indices_to_mesh(water, water_norm, water_uv, wid), _water_mat, _water_group, "GlacialTarn", false)

func set_quality(level: int) -> void:
	_quality = clampi(level, 0, 2)
	if _land_mat != null:
		_land_mat.set_shader_parameter("quality", _quality)
	if _water_mat != null:
		_water_mat.set_shader_parameter("quality", _quality)
	if _foliage_mat != null:
		_foliage_mat.set_shader_parameter("tip_distance", [78.,64.,42.][_quality])
	if _tree_group != null:
		for obj: Node3D in _tree_group.get_children():
			if obj.name.begins_with("Grass"):
				obj.visible = _quality < 2

func _build_scenery() -> void:
	var bark := ShaderMaterial.new()
	bark.shader = BARK_SHADER
	bark.set_shader_parameter("bark", load(TEX_PATH + "bark.jpg"))
	_foliage_mat = ShaderMaterial.new()
	_foliage_mat.shader = FOLIAGE_SHADER
	_foliage_mat.set_shader_parameter("flora", load(TEX_PATH + "botany.webp"))
	var kit := TREE_MESH.new()
	var models := [kit.make(2,bark,_foliage_mat), kit.make(3,bark,_foliage_mat), kit.make(5,bark,_foliage_mat)]
	var rnd := RandomNumberGenerator.new()
	rnd.seed = 4701814
	var trees := {}
	for i in range(2750):
		var yy := (float(i)+.5) * 2.0 / 2750.0 - 1.0
		var era := float(i) * 2.3999632297 + rnd.randf() * .16
		var size := sqrt(1.0-yy*yy)
		var n := Vector3(cos(era)*size, yy, sin(era)*size)
		if n.y > .94:
			continue
		var h := height_at(n)
		var wet := _wet.get_noise_3dv(n * _radius)
		if h - _radius < -.18 or h - _radius > 17.6 or _surface_normal(n).dot(n) < .82 or wet + rnd.randf_range(-.24,.37) < -.047:
			continue
		var form := 2 if rnd.randf() < .12 else (1 if absf(n.y) < .73 and wet > .1 else 0)
		var scale0 := rnd.randf_range(.28,.49) if form == 0 else rnd.randf_range(.44,.84)
		var p := n * (h - .09)
		_collect(trees, form, _placed(p,n,scale0,rnd.randf()*TAU), 53.0)
	# The field site is in a clearing, and no trees grow into its equipment or
	# block the approach from the exchange window to the mine marker.
	var planted: Array[Vector2] = [
		Vector2(-12.,12.),Vector2(-18.,15.),Vector2(-15.,3.6),Vector2(-20.,-4.0),
		Vector2(-13.,-7.1),Vector2(-6.9,-12.0),Vector2(4.2,-15.5),
		Vector2(20.9,-7.2),Vector2(14.,-12.),Vector2(5.3,24.7),Vector2(-5.5,24.8),
		Vector2(25.5,21.0),Vector2(28.7,17.7),Vector2(-19.8,24.1),Vector2(-31.7,4.0)
	]
	for xy: Vector2 in planted:
		var p := _from_planar(xy)
		var normal := Vector3.UP if xy.length() < 29.0 else p.normalized()
		var n := 1 if rnd.randf() < .15 else 0
		_collect(trees,n,_placed(p-Vector3.UP*.07,normal,rnd.randf_range(.257,.384) if n==0 else .8,rnd.randf()*TAU), 53.0)
	for j in range(330):
		var xy := Vector2(rnd.randf_range(-88.,88.),rnd.randf_range(-82.,81.))
		if xy.length() < 24.5 or xy.length() > 103. or _forbidden(xy,2.4):
			continue
		var d := Vector3(xy.x,_radius,xy.y).normalized()
		var p := d * height_at(d)
		var slope := _surface_normal(d)
		var alt := p.length() - _radius
		if alt > 17.5 or alt < -.8 or slope.dot(d)<.86 or _wet.get_noise_3dv(p)*1.2+rnd.randf_range(-.3,.3)<-.15:
			continue
		var n := Vector3.UP if xy.length() < 31.0 else d
		var form := 2 if rnd.randf() < .26 else 0
		_collect(trees,form,_placed(p-n*.085,n,rnd.randf_range(.19,.46) if form==0 else rnd.randf_range(.305,.84),rnd.randf()*TAU), 53.0)
	for key: Vector4i in trees:
		var entries: Array = trees[key]
		var data: Array = models[key.w]
		_draw_batch("Canopy",data[0],entries,true,122.)
		if data[1] != null:
			_draw_batch("Trunks",data[1],entries,true,98.)
		_draw_batch("DistantCanopy",data[2],entries,false,167.)
	# Cutout trees use a narrow cylinder collider at the trunk. Shrubs and
	# short meadow vegetation never stop the player.
	for key: Vector4i in trees:
		if key.w == 2:
			continue
		for xf: Transform3D in trees[key]:
			_trunk_collider(xf, .25 if key.w == 0 else .28)
	var stones := {}
	for i in range(460):
		var xy := Vector2(rnd.randf_range(-67.,67.),rnd.randf_range(-74.,53.))
		if xy.length_squared() < 7.85*7.85 or _forbidden(xy,.9):
			continue
		var p := _from_planar(xy)
		if p.length() < _radius + SEA - .4:
			continue
		var s := rnd.randf_range(.075,.29)
		if rnd.randf() < .105:
			s *= rnd.randf_range(1.5,3.68)
		var n := Vector3.UP if xy.length() < 30.0 else p.normalized()
		_collect(stones,0,_placed(p-n*(s*.12),n,s,rnd.randf()*TAU))
	var stone_mat := ShaderMaterial.new()
	stone_mat.shader = STONE_SHADER
	stone_mat.set_shader_parameter("cliff", _land_mat.get_shader_parameter("cliff"))
	stone_mat.set_shader_parameter("cliff_n", _land_mat.get_shader_parameter("cliff_n"))
	var rock := _stone_mesh(stone_mat)
	for key: Vector4i in stones:
		_draw_batch("Scree",rock,stones[key],true,96.)
		for xf: Transform3D in stones[key]:
			if xf.basis.y.length() >= .55:
				_trunk_collider(xf, .67, .87)
	var tufts := {}
	var grass := ShaderMaterial.new()
	grass.shader = TUFT_SHADER
	var patch := _grass_mesh(grass)
	for i in range(3810):
		var xy := Vector2(rnd.randf_range(-38.,38.),rnd.randf_range(-41.,35.))
		if xy.length_squared() < 7.95*7.95 or _forbidden(xy,0.1):
			continue
		if _detail.get_noise_2d(xy.x*.88,xy.y*.88) + rnd.randf_range(-.19,.26) < -.08:
			continue
		var p := _from_planar(xy)
		if p.length() < _radius + SEA + .15:
			continue
		var n := Vector3.UP if xy.length() < 30.0 else p.normalized()
		var s := rnd.randf_range(.41,1.02)
		_collect(tufts,0,_placed(p-n*.028,n,s,rnd.randf()*TAU))
	for key: Vector4i in tufts:
		_draw_batch("Grass",patch,tufts[key],false,41.)

func _from_planar(xz: Vector2) -> Vector3:
	var n := Vector3(xz.x,_radius,xz.y).normalized()
	return n * height_at(n)

func _forbidden(xz: Vector2, pad: float) -> bool:
	var d := Vector2(10.0, 9.0)
	var from := Vector2(3.95, 6.1)
	var dist := (xz - from - d * clampf((xz-from).dot(d)/d.length_squared(), 0.0, 1.0)).length()
	return Rect2(Vector2(7.,.8),Vector2(16.5,17.8)).grow(pad).has_point(xz) or dist < 1.35+pad

func _placed(p: Vector3, up: Vector3, size: float, spin: float) -> Transform3D:
	var tangent := up.cross(Vector3.BACK if absf(up.z)<.92 else Vector3.UP).normalized()
	var b := Basis(tangent,up,tangent.cross(up)).rotated(up,spin)
	return Transform3D(b.scaled(Vector3.ONE*size),p)

func _collect(groups: Dictionary, kind: int, xf: Transform3D, patch: float = 23.0) -> void:
	var p := xf.origin / patch
	var k := Vector4i(floori(p.x),floori(p.y),floori(p.z),kind)
	var entries: Array = groups.get(k,[])
	entries.append(xf)
	groups[k] = entries

func _draw_batch(label: String, mesh: Mesh, xforms: Array, shadow: bool, blend_distance: float) -> void:
	if mesh == null or xforms.is_empty():
		return
	var centre := Vector3.ZERO
	for xf: Transform3D in xforms:
		centre += xf.origin
	centre /= xforms.size()
	var batch := MultiMesh.new()
	batch.transform_format = MultiMesh.TRANSFORM_3D
	batch.mesh = mesh
	batch.instance_count = xforms.size()
	for i in range(xforms.size()):
		var xf: Transform3D = xforms[i]
		xf.origin -= centre
		batch.set_instance_transform(i,xf)
	var obj := MultiMeshInstance3D.new()
	obj.name = label + str(_tree_group.get_child_count())
	obj.position = centre
	obj.multimesh = batch
	obj.gi_mode = GeometryInstance3D.GI_MODE_DISABLED
	if not shadow:
		obj.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	obj.visibility_range_end = blend_distance
	obj.visibility_range_end_margin = 4.0
	_tree_group.add_child(obj)

func _trunk_collider(xf: Transform3D, width: float, tall: float = 2.6) -> void:
	var s := xf.basis.y.length()
	var ob := StaticBody3D.new()
	ob.collision_layer = 1
	ob.collision_mask = 0
	ob.transform = Transform3D(xf.basis.orthonormalized(),xf.origin)
	var col := CollisionShape3D.new()
	var cylinder := CylinderShape3D.new()
	cylinder.radius = width * s
	cylinder.height = tall * s
	col.shape = cylinder
	col.position = Vector3.UP * (tall * .46 * s)
	ob.add_child(col)
	_tree_group.add_child(ob)

func _grass_mesh(mat: Material) -> ArrayMesh:
	var kit := MESH_KIT.new()
	var rnd := RandomNumberGenerator.new()
	rnd.seed = 671521
	for i in range(13):
		var theta := rnd.randf()*TAU
		var side := Vector3(cos(theta),0.0,sin(theta))
		var bend := side.cross(Vector3.UP)
		var centre := bend * rnd.randf_range(.01,.21)
		var top := rnd.randf_range(.10,.51)
		var tip := centre + Vector3.UP*top + bend*rnd.randf_range(.025,.16)
		var width := rnd.randf_range(.008,.024)
		var mid := centre.lerp(tip,.57) + Vector3.UP*.021
		var color := Color("#93a65c").lerp(Color("#506b35"),rnd.randf())
		var n := (bend+Vector3.UP*.9).normalized()
		kit.uv_tri(centre-side*width,centre+side*width,mid+side*width*.51,color,0.,Vector2(0,0),Vector2(1,0),Vector2(1,.57),n)
		kit.uv_tri(centre-side*width,mid+side*width*.51,mid-side*width*.51,color,0.,Vector2(0,0),Vector2(1,.57),Vector2(0,.57),n)
		kit.uv_tri(mid-side*width*.51,mid+side*width*.51,tip,color.lightened(.065),0.,Vector2(0,.57),Vector2(1,.57),Vector2(.5,1),n)
	return kit.finish(mat)

func _stone_mesh(mat: Material) -> ArrayMesh:
	var base := SphereMesh.new()
	base.radius = 1.0
	base.height = 2.0
	base.radial_segments = 9
	base.rings = 5
	var arr := base.get_mesh_arrays()
	var verts: PackedVector3Array = arr[Mesh.ARRAY_VERTEX]
	var norms: PackedVector3Array = arr[Mesh.ARRAY_NORMAL]
	var cols := PackedColorArray()
	for i in range(verts.size()):
		var p := verts[i]
		var a := 1.0 + .16*sin(p.x*6.8+p.y*9.7)*cos(p.z*4.6+p.x)
		a *= .88 + .16*cos(p.z*4.8-p.x*p.y*6.0)
		verts[i] = Vector3(p.x*1.27,p.y*.73,p.z*.91) * a
		norms[i] = Vector3(p.x*.85,p.y*1.27,p.z).normalized()
		cols.append(Color("#b2ac9a").lerp(Color("#8b8f69"),clampf(p.y+.37,.0,1.)*.39))
	arr[Mesh.ARRAY_VERTEX] = verts
	arr[Mesh.ARRAY_NORMAL] = norms
	arr[Mesh.ARRAY_COLOR] = cols
	var m := ArrayMesh.new()
	m.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES,arr)
	m.surface_set_material(0,mat)
	return m
