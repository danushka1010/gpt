# Field station 03. All coordinates are metres relative to the tangent plane.
# Static props are batched per material and zone. Grains and scuffs stay at world scale.
extends Node3D

const TEX := "res://assets/camp/"
var market_pos := Vector3(14.3, 180.03, 11.05)
var _ground_y: float
var _terrain: Node
var _zone: String = "Приёмная"
var _mats: Dictionary = {}
var _meshes: Dictionary = {}
var _groups: Dictionary = {}
var _store_body: StaticBody3D
var _rng := RandomNumberGenerator.new()
var _built := false

func build(radius: float = 180.0, terrain: Node = null) -> void:
	if _built:
		return
	_built = true
	_ground_y = radius
	_terrain = terrain
	_rng.seed = 731691
	position.y = radius
	market_pos = Vector3(14.3, radius + 0.04, 11.05)
	name = "Геологическая станция 03"
	_palette()
	_meshes_init()
	_store_body = StaticBody3D.new()
	_store_body.name = "Препятствия лагеря"
	_store_body.collision_layer = 1
	_store_body.collision_mask = 0
	add_child(_store_body)
	_shop()
	_zone = "Оборудование"
	_work_yard()
	_zone = "Путь к шахте"
	_route()
	_commit()

func _map(id: String) -> Texture2D:
	return load(TEX + id + ".png") as Texture2D

func _paint(id: String, hex: String, texture: String, roughness: float, metal: float, uv_scale: Vector3, normal_strength: float = 1.0) -> void:
	var m := StandardMaterial3D.new()
	m.resource_name = id
	m.albedo_color = Color(hex)
	m.roughness = roughness
	m.metallic = metal
	m.vertex_color_use_as_albedo = true
	m.vertex_color_is_srgb = true
	if not texture.is_empty():
		m.albedo_texture = _map(texture)
		m.normal_enabled = true
		m.normal_texture = _map(texture + "_normal")
		m.normal_scale = normal_strength
		m.uv1_scale = uv_scale
		m.uv1_triplanar = true
		m.uv1_world_triplanar = true
		m.uv1_triplanar_sharpness = 5.0
		m.texture_filter = BaseMaterial3D.TEXTURE_FILTER_LINEAR_WITH_MIPMAPS_ANISOTROPIC
	_mats[id] = m

func _emit(id: String, hex: String, strength: float) -> void:
	_paint(id, hex, "", 0.38, 0.0, Vector3.ONE)
	var m: StandardMaterial3D = _mats[id]
	m.emission_enabled = true
	m.emission = Color(hex)
	m.emission_energy_multiplier = strength

func _palette() -> void:
	_paint("concrete", "#c8c8c1", "concrete", 0.93, 0.0, Vector3.ONE * 0.68)
	_paint("aggregate", "#d2cbb5", "gravel", 0.97, 0.0, Vector3.ONE * 1.35, 0.55)
	_paint("roof", "#a2afb2", "metal", 0.72, 0.39, Vector3.ONE * 0.82, 0.60)
	_paint("frame", "#495955", "enamel", 0.68, 0.32, Vector3.ONE * 1.46, 0.68)
	_paint("siding", "#7b9085", "enamel", 0.64, 0.31, Vector3.ONE * 0.58, 0.63)
	_paint("interior", "#c7c4ae", "enamel", 0.84, 0.07, Vector3.ONE * 0.40)
	_paint("panel", "#9dafa5", "enamel", 0.72, 0.32, Vector3.ONE * 1.17)
	_paint("steel", "#c6c5b5", "metal", 0.46, 0.63, Vector3.ONE * 2.13, 0.64)
	_paint("brass", "#c29763", "metal", 0.51, 0.63, Vector3.ONE * 3.21)
	_paint("amber", "#d0a052", "enamel", 0.58, 0.29, Vector3.ONE * 0.78)
	_paint("oxide", "#a0634d", "enamel", 0.74, 0.30, Vector3.ONE * 1.42)
	_paint("fir", "#e0d0a9", "timber", 0.88, 0.0, Vector3(1.88, 1.67, 0.89), 0.82)
	_paint("rubber", "#2d3634", "", 0.91, 0.0, Vector3.ONE)
	_paint("smoke", "#2f4d4c", "", 0.21, 0.52, Vector3.ONE)
	_paint("paper", "#aebaaa", "", 0.86, 0.0, Vector3.ONE)
	_emit("lamp", "#ffe4ad", 1.25)
	_emit("indicator", "#abd997", 0.76)

func _meshes_init() -> void:
	var box := BoxMesh.new()
	box.size = Vector3.ONE
	_meshes["box"] = box
	_meshes["chamfer"] = _beveled_box()
	for n in [6, 12, 20, 32]:
		var cyl := CylinderMesh.new()
		cyl.top_radius = 0.5
		cyl.bottom_radius = 0.5
		cyl.height = 1.0
		cyl.radial_segments = n
		cyl.rings = 0
		_meshes["cyl" + str(n)] = cyl
	var ball := SphereMesh.new()
	ball.radial_segments = 6
	ball.rings = 2
	ball.radius = 0.5
	ball.height = 1.0
	_meshes["stone"] = ball

func _put(kind: String, mat: String, pos: Vector3, size: Vector3, rot: Basis, tint: Color = Color.WHITE) -> void:
	var key := _zone + "/" + kind + "/" + mat
	if not _groups.has(key):
		_groups[key] = {"zone": _zone, "mesh": _meshes[kind], "mat": _mats[mat], "items": []}
	var batch: Dictionary = _groups[key]
	batch.items.append([Transform3D(rot.scaled_local(size), pos), tint])

func _box(pos: Vector3, size: Vector3, mat: String, bevel: bool = false, rot: Vector3 = Vector3.ZERO, tint: Color = Color.WHITE) -> void:
	_put("chamfer" if bevel else "box", mat, pos, size, Basis.from_euler(rot), tint)

func _cyl(pos: Vector3, width: float, height: float, mat: String, rot: Vector3 = Vector3.ZERO, n: int = 20, tint: Color = Color.WHITE) -> void:
	_put("cyl" + str(n), mat, pos, Vector3(width, height, width), Basis.from_euler(rot), tint)

func _beam(a: Vector3, b: Vector3, xs: float, zs: float, mat: String, round_n: int = 0, tint: Color = Color.WHITE) -> void:
	var d := b - a
	if d.length_squared() < 0.0000001:
		return
	var q := Quaternion(Vector3.UP, d.normalized())
	_put("cyl" + str(round_n) if round_n > 0 else "box", mat, (a + b) * 0.5, Vector3(xs, d.length(), zs), Basis(q), tint)

func _bolt(pos: Vector3, diameter: float = 0.037, direction: Vector3 = Vector3.UP, mat: String = "steel") -> void:
	var q := Quaternion(Vector3.UP, direction)
	_put("cyl12", mat, pos - direction * 0.005, Vector3(diameter * 1.31, diameter * 0.24, diameter * 1.31), Basis(q))
	_put("cyl6", mat, pos + direction * 0.002, Vector3(diameter, diameter * 0.40, diameter), Basis(q) * Basis.from_euler(Vector3(0, _rng.randf_range(0, PI), 0)))

func _collision(pos: Vector3, size: Vector3, yaw: float = 0.0) -> void:
	var c := CollisionShape3D.new()
	var b := BoxShape3D.new()
	b.size = size
	c.shape = b
	c.position = pos
	c.rotation.y = yaw
	_store_body.add_child(c)

func _sign(id: String, pos: Vector3, w: float, h: float, yaw: float = 0.0) -> void:
	var m := StandardMaterial3D.new()
	m.albedo_texture = _map(id)
	m.roughness = 0.86
	m.metallic_specular = 0.21
	if id == "market":
		m.emission_enabled = true
		m.emission = Color(0.62,0.68,0.65)
		m.emission_texture = m.albedo_texture
		m.emission_energy_multiplier = 0.115
	m.texture_filter = BaseMaterial3D.TEXTURE_FILTER_LINEAR_WITH_MIPMAPS_ANISOTROPIC
	var q := QuadMesh.new()
	q.size = Vector2(w, h)
	var card := MeshInstance3D.new()
	card.name = id
	card.mesh = q
	card.material_override = m
	card.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	card.position = pos
	card.rotation.y = yaw
	add_child(card)

func _sconce(p: Vector3, w: float, angle: float = 0.0) -> void:
	var b := Basis(Vector3.UP, angle)
	_box(p, Vector3(w, 0.12, 0.16), "frame", true, Vector3(0, angle, 0))
	_box(p + b * Vector3(0, -0.053, 0.022), Vector3(w * 0.86, 0.019, 0.109), "lamp", false, Vector3(0, angle, 0))
	for k in [-1.0, 1.0]:
		_box(p + b * Vector3(k * w * 0.45, -0.010, 0.068), Vector3(0.021, 0.121, 0.025), "steel", false, Vector3(0, angle, 0))

func _light(pos: Vector3, range_m: float, strength: float) -> void:
	var l := OmniLight3D.new()
	l.position = pos
	l.omni_range = range_m
	l.omni_attenuation = 1.45
	l.light_color = Color("#ffdeb2")
	l.light_energy = strength
	l.light_specular = 0.47
	add_child(l)

func _shop() -> void:
	# Raised slab with saw cuts and low walk-up step. The shop has an open service bay.
	_box(Vector3(14.27, -0.12, 7.42), Vector3(7.55, 0.47, 6.53), "concrete", true)
	_box(Vector3(14.27, 0.020, 10.79), Vector3(6.98, 0.13, 1.14), "concrete", true)
	_box(Vector3(14.27, 0.02, 11.27), Vector3(6.98, 0.080, 0.33), "concrete", true)
	for x in [11.02, 12.62, 14.23, 15.83, 17.48]:
		_box(Vector3(x, 0.086, 10.89), Vector3(0.010, 0.003, 0.90), "frame", false, Vector3.ZERO, Color("#7c8177"))
	_box(Vector3(14.27, 1.47, 4.36), Vector3(7.24, 2.78, 0.18), "siding")
	_box(Vector3(10.71, 1.43, 7.31), Vector3(0.18, 2.77, 5.92), "siding")
	_box(Vector3(17.84, 1.43, 7.31), Vector3(0.18, 2.77, 5.92), "siding")
	_box(Vector3(14.27, 2.71, 7.31), Vector3(7.20, 0.12, 5.93), "interior")
	_box(Vector3(14.27, 0.59, 10.18), Vector3(7.19, 1.00, 0.115), "siding")
	# The window rises out of the front wall; side fragments above its sill are separate.
	_box(Vector3(14.27, 0.70, 10.226), Vector3(7.19, 0.81, 0.025), "siding", false, Vector3.ZERO, Color("#c1c1b1"))
	# Window aperture replaces the central top of the front wall below.
	# A shelf at y=1.047 extends below a 3.8 m open slot.
	_desk_backdrop()
	# Front fascia and door cladding. Consolidates dark plinth across the facade.
	_box(Vector3(14.27, 0.27, 10.308), Vector3(7.33, 0.18, 0.05), "frame")
	_box(Vector3(14.27, 2.69, 10.215), Vector3(7.35, 0.63, 0.18), "panel")
	_box(Vector3(14.27, 2.395, 10.314), Vector3(7.37, 0.056, 0.152), "frame")
	_box(Vector3(14.27, 1.19, 10.30), Vector3(7.34, 0.10, 0.14), "frame")
	_box(Vector3(14.27, 1.29, 10.305), Vector3(7.36, 0.045, 0.11), "steel")
	_box(Vector3(11.30, 1.76, 10.21), Vector3(1.21, 1.42, 0.18), "siding")
	_box(Vector3(17.04, 1.76, 10.21), Vector3(1.58, 1.42, 0.18), "siding")
	# Corrugated wall fins, fasteners and plate overlap seams.
	for i in range(32):
		var z := 4.52 + i * 0.178
		for x in [10.604, 17.945]:
			_box(Vector3(x, 1.40, z), Vector3(0.045, 2.30, 0.037), "siding", true)
		if i % 3 == 1:
			for x in [10.571, 17.978]:
				for y in [0.37, 1.42, 2.60]:
					_bolt(Vector3(x, y, z), 0.021, Vector3(signf(x - 14.0), 0, 0), "roof")
	for i in range(37):
		var x := 10.87 + i * 0.187
		var top := 2.43 if x < 11.84 or x > 15.82 else 1.17
		_box(Vector3(x, (top + 0.34) * 0.5, 10.273), Vector3(0.031, top - 0.34, 0.045), "siding", true)
		if i % 3 == 0:
			for y in [0.39, top - 0.08]:
				_bolt(Vector3(x, y, 10.301), 0.020, Vector3.BACK, "roof")
	for z in [4.41, 10.26]:
		for x in [10.68, 17.86]:
			_box(Vector3(x, 1.46, z), Vector3(0.19, 2.81, 0.17), "frame", true)
	# Weatherproof market fascia: hand-painted sign set into a riveted sheet pan.
	_box(Vector3(14.17, 2.858, 10.646), Vector3(5.57, 0.711, 0.058), "frame", true)
	_sign("market", Vector3(14.17, 2.858, 10.676), 5.50, 0.688)
	for x in [11.447, 16.89]:
		_beam(Vector3(x,2.594,10.224), Vector3(x,2.809,10.628),0.059,0.065,"frame")
		_box(Vector3(x,2.854,10.607),Vector3(0.091,0.753,0.065),"frame",true)
		for dy in [-0.289, 0.289]:
			_bolt(Vector3(x, 2.858 + dy, 10.681), 0.025, Vector3.BACK, "roof")
	_door()
	_roof()
	_shop_service()
	_collision(Vector3(14.27, 1.52, 7.36), Vector3(7.32, 3.12, 5.84))
	_collision(Vector3(13.83, 0.61, 10.37), Vector3(4.05, 1.21, 0.44))
	_light(Vector3(14.07, 2.37, 9.46), 4.45, 0.66)
	_light(Vector3(14.10, 2.83, 10.85), 3.5, 0.22)

func _desk_backdrop() -> void:
	_box(Vector3(13.83, 1.16, 9.184), Vector3(4.09, 2.56, 0.095), "interior")
	_box(Vector3(13.81, 1.029, 9.92), Vector3(4.05, 0.090, 1.56), "fir", true)
	_box(Vector3(13.81, 1.005, 10.655), Vector3(4.12, 0.104, 0.11), "frame", true)
	_box(Vector3(13.82, 1.025, 10.69), Vector3(4.13, 0.039, 0.043), "fir", true)
	_box(Vector3(13.82, 1.120, 10.194), Vector3(4.09, 0.108, 0.045), "frame")
	for x in [11.79, 15.85]:
		_box(Vector3(x, 1.75, 10.267), Vector3(0.127, 1.29, 0.18), "frame", true)
		_bolt(Vector3(x, 1.38, 10.365), 0.032, Vector3.BACK)
		_bolt(Vector3(x, 2.29, 10.365), 0.032, Vector3.BACK)
	# The upper rail forms a recessed light trough in the open bay.
	_box(Vector3(13.82, 2.35, 10.267), Vector3(4.17, 0.128, 0.181), "frame")
	_sconce(Vector3(13.82, 2.263, 10.07), 2.95)
	for x in [12.02, 13.23, 14.44, 15.61]:
		_beam(Vector3(x, 0.43, 10.30), Vector3(x, 0.973, 10.63), 0.074, 0.056, "frame")
	_box(Vector3(12.77, 1.672, 9.39), Vector3(1.66, 0.034, 0.38), "fir", true)
	_box(Vector3(12.77, 2.061, 9.39), Vector3(1.66, 0.034, 0.38), "fir", true)
	for x in [12.05, 13.51]:
		_box(Vector3(x, 1.91, 9.39), Vector3(0.055, 0.55, 0.38), "frame")
	for j in range(8):
		var px := 12.03 + j * 0.194
		var y := 1.670 if j < 5 else 2.058
		var z := 9.53 if j < 5 else 9.42
		var h := _rng.randf_range(0.10, 0.22)
		var s := Vector3(_rng.randf_range(0.10,0.165), h, 0.13)
		_box(Vector3(px, y + 0.017 + h * 0.5, z), s, "panel" if j % 3 == 0 else "interior", true)
		_box(Vector3(px, y + h * 0.64, z + 0.068), Vector3(s.x * 0.63, 0.064, 0.008), "paper", true)
	_sign("chart", Vector3(14.85, 1.84, 9.245), 1.03, 0.891)
	# Counter scale, quartz sample trays and compact terminal with illuminated keys.
	_box(Vector3(12.38,1.135,10.34), Vector3(0.86,0.135,0.58), "frame", true)
	_box(Vector3(12.38,1.214,10.31), Vector3(0.72,0.035,0.42), "steel", true)
	_box(Vector3(12.38,1.218,10.567), Vector3(0.40,0.086,0.079), "rubber", true)
	_box(Vector3(12.38,1.221,10.612), Vector3(0.207,0.033,0.009), "indicator")
	for x in [12.236,12.524]:
		_box(Vector3(x,1.213,10.613), Vector3(0.032,0.026,0.009), "panel", true)
	_box(Vector3(15.03,1.102,10.29), Vector3(0.54,0.047,0.40), "rubber", true)
	_box(Vector3(15.03,1.212,10.18), Vector3(0.12,0.20,0.14), "frame", true)
	_box(Vector3(15.03,1.404,10.22), Vector3(0.55,0.35,0.085), "frame", true, Vector3(0.15,0,0))
	_box(Vector3(15.03,1.410,10.271), Vector3(0.478,0.276,0.013), "smoke", true, Vector3(0.15,0,0))
	for i in range(5):
		_box(Vector3(14.855,1.495 - i * 0.039,10.287 + i * 0.005), Vector3(0.08,0.009,0.003), "indicator", false, Vector3(0.15,0,0), Color("#a1af9c"))
	for i in range(14):
		_box(Vector3(14.85 + (i % 7) * 0.057,1.132,10.45 + floori(float(i) / 7.0) * 0.049), Vector3(0.043,0.014,0.032), "panel", true)
	_box(Vector3(13.62,1.103,10.25), Vector3(0.66,0.055,0.39), "fir", true)
	for i in range(7):
		var d := _rng.randf_range(0.064,0.124)
		_put("stone", "concrete" if i % 2 == 0 else "roof", Vector3(13.37 + float(i%4)*0.146,1.145+d*0.22,10.18 + float(i >> 2)*0.18), Vector3(d, d * 0.70, d*0.84), Basis.from_euler(Vector3(_rng.randf(), _rng.randf()*TAU, 0)), Color("#b7bfad"))

func _door() -> void:
	_box(Vector3(16.88, 1.279, 10.309), Vector3(1.16, 2.075, 0.138), "frame", true)
	_box(Vector3(16.88, 1.28, 10.397), Vector3(1.022, 1.981, 0.082), "panel", true)
	_box(Vector3(16.88, 0.426, 10.442), Vector3(0.946, 0.222, 0.016), "steel", true)
	_box(Vector3(16.88, 1.820, 10.450), Vector3(0.650, 0.380, 0.038), "frame", true)
	_box(Vector3(16.88, 1.82, 10.474), Vector3(0.563, 0.300, 0.015), "smoke")
	for x in [16.72, 16.88, 17.04]:
		_box(Vector3(x,1.814,10.487), Vector3(0.021,0.316,0.013), "frame")
	for y in [0.658, 1.88]:
		_cyl(Vector3(17.401,y,10.470), 0.052, 0.128, "steel", Vector3.ZERO, 12)
		_box(Vector3(17.373,y,10.461), Vector3(0.091,0.070,0.021), "steel", true)
	_box(Vector3(16.482,1.112,10.458), Vector3(0.088,0.188,0.021), "steel", true)
	_cyl(Vector3(16.482,1.13,10.490), 0.040,0.065,"steel",Vector3(PI*0.5,0,0),12)
	_beam(Vector3(16.482,1.13,10.522),Vector3(16.629,1.13,10.522),0.032,0.032,"steel",12)
	_sign("notice",Vector3(11.27,1.78,10.334),0.668,0.38)
	_sconce(Vector3(16.88,2.373,10.370),0.42)

func _roof() -> void:
	var slope := 0.24
	var depth := 3.28
	for side in [-1.0, 1.0]:
		var z: float = 7.31 + side * depth * 0.49
		var ang: float = side * slope
		_box(Vector3(14.27, 3.245, z), Vector3(8.14,0.152,depth), "roof", false, Vector3(ang,0,0))
		_box(Vector3(14.27, 3.229 - depth * 0.49 * sin(slope), 7.31 + side * depth * 0.979), Vector3(8.18,0.148,0.090), "frame")
		for i in range(35):
			var x := 10.272 + i * 0.235
			_box(Vector3(x, 3.333, z), Vector3(0.052,0.049,depth), "roof", true, Vector3(ang,0,0), Color("#c4cccb") if i % 3 == 0 else Color.WHITE)
			if i % 3 == 1:
				var by := 3.33 - sin(slope)*1.25
				_bolt(Vector3(x,by, z + side * 1.21),0.031)
		# Roof overhang braces and the folded drip apron under both eaves.
		for x in [10.49, 11.79, 13.04, 14.28, 15.52, 16.76, 18.01]:
			_beam(Vector3(x, 2.82, 7.31 + side*2.73), Vector3(x, 2.947, 7.31 + side * 3.20), 0.116, 0.092, "frame")
		for x in [10.60,17.94]:
			_beam(Vector3(x,3.616,7.31),Vector3(x,2.805,7.31 + side * 2.99),0.077,0.108,"frame")
	# End-wall triangles close the space under the metal roof.
	for x in [10.675,17.874]:
		for k in range(13):
			var z := 4.53 + k*0.462
			var height := 0.766 - absf(z - 7.31) * 0.236
			_box(Vector3(x,2.805 + height*0.5,z),Vector3(0.145,height,0.466),"siding")
	_box(Vector3(14.27,3.704,7.31), Vector3(8.17,0.091,0.291), "roof", true)
	# Galvanized rain gutter, longitudinal joints, drain piping and clamps.
	_beam(Vector3(10.24,2.886,10.593),Vector3(18.235,2.849,10.593),0.090,0.118,"steel",12)
	for x in [10.51,11.31,12.11,12.91,13.71,14.51,15.31,16.11,16.91,17.71]:
		_bolt(Vector3(x,2.872,10.648),0.026,Vector3.BACK)
	var ds := [Vector3(18.135,2.85,10.567),Vector3(18.135,2.67,10.37),Vector3(18.033,2.499,10.23),Vector3(18.033,0.387,10.23),Vector3(18.218,0.261,10.23),Vector3(18.35,0.223,10.23)]
	for i in range(ds.size() - 1):
		_beam(ds[i],ds[i+1],0.091,0.091,"steel",12)
	for y in [0.68, 1.71, 2.42]:
		_cyl(Vector3(18.033,y,10.23),0.119,0.044,"frame",Vector3.ZERO,12)
	# Roof vents and radio mast. All supports sit on seam risers.
	_box(Vector3(16.63,3.294,6.17),Vector3(0.78,0.82,0.42),"frame",true)
	_box(Vector3(16.63,3.745,6.17),Vector3(0.94,0.10,0.56),"roof",true,Vector3(-0.14,0,0))
	for i in range(6):
		_box(Vector3(16.63,3.383+0.054*i,6.387),Vector3(0.622,0.030,0.040),"steel",false,Vector3(0.28,0,0))
	var mast := Vector3(12.01,3.74,7.32)
	_beam(mast,mast+Vector3(0,1.47,0),0.052,0.052,"steel",12)
	_beam(mast+Vector3(-0.43,0.833,0),mast+Vector3(0.43,0.833,0),0.039,0.04,"frame",12)
	for x in [-0.40,-0.20,0.20,0.40]:
		_beam(mast+Vector3(x,0.833,-0.24),mast+Vector3(x,0.833,0.29),0.017,0.017,"steel",12)
	for dx in [-0.67,0.59]:
		_beam(mast+Vector3(dx,-0.06,0.31),mast+Vector3(0,0.92,0),0.012,0.012,"steel",12)

func _shop_service() -> void:
	var z := 5.61
	_box(Vector3(17.982,1.61,z),Vector3(0.12,0.79,0.68),"frame",true)
	_box(Vector3(18.08,1.60,z),Vector3(0.12,0.73,0.62),"panel",true)
	_sign("electric",Vector3(18.145,1.74,z),0.48,0.16,PI*0.5)
	_box(Vector3(18.153,1.40,z-0.21),Vector3(0.034,0.072,0.083),"steel",true)
	for dz in [-0.281,0.279]:
		for y in [1.29,1.91]:
			_bolt(Vector3(18.151,y,z+dz),0.033,Vector3.RIGHT)
	for i in range(3):
		var zz := z - 0.20 + i*0.179
		_beam(Vector3(18.00,1.24,zz),Vector3(18.00,0.39,zz),0.038,0.038,"rubber",12)
		_beam(Vector3(18.00,0.39,zz),Vector3(18.052,0.05,zz+0.13),0.038,0.038,"rubber",12)
	# A closed, laminated inspection window on the exposed west elevation.
	var wc := Vector3(10.576,1.81,6.12)
	_box(wc,Vector3(0.076,0.97,1.68),"frame",true)
	_box(wc+Vector3(-0.057,0,0),Vector3(0.053,0.81,1.50),"smoke",true)
	_box(wc+Vector3(-0.087,0,0),Vector3(0.017,0.87,0.048),"steel")
	_box(wc+Vector3(-0.122,-0.458,0),Vector3(0.26,0.042,1.76),"steel",true)
	for z1 in [4.65,5.24]:
		_box(Vector3(10.567,2.535,z1),Vector3(0.114,0.226,0.437),"frame",true)
		for i in range(5):
			_box(Vector3(10.495,2.458+i*0.037,z1),Vector3(0.036,0.021,0.359),"steel",false,Vector3(0,0,0.3))


func _work_yard() -> void:
	_winch(Vector3(10.1, 0, 0.86))
	_generator(Vector3(19.86,0,7.45))
	_pallet(Vector3(20.94,0.005, 10.79),-0.10)
	_crate(Vector3(20.64,0.152,10.78),Vector3(0.66,0.55,0.68),-0.10,701)
	_crate(Vector3(21.31,0.152,10.70),Vector3(0.68,0.50,0.63),-0.03,702)
	_crate(Vector3(20.63,0.711,10.83),Vector3(0.57,0.46,0.49),0.07,703)
	_collision(Vector3(20.89,0.33,10.76),Vector3(1.35,0.66,0.84),-0.10)
	_collision(Vector3(20.63,0.94,10.83),Vector3(0.57,0.46,0.49),0.07)
	_pallet(Vector3(9.18,0.005,2.87),0.25)
	_crate(Vector3(9.18,0.152,2.87),Vector3(0.85,0.55,0.70),0.25,803)
	_collision(Vector3(9.18,0.382,2.87),Vector3(1.19,0.766,0.87),0.25)
	# Nest of unused drill pipes on a rack. Open black tube mouths, not solid rods.
	var rack := Vector3(19.42,0.0,3.31)
	for z in [-1.58,1.58]:
		_box(rack+Vector3(0,0.06,z),Vector3(1.44,0.17,0.38),"concrete",true)
		_box(rack+Vector3(0,0.29,z),Vector3(1.52,0.17,0.22),"frame",true)
		for x in [-0.68,0.68]:
			_box(rack+Vector3(x,0.68,z),Vector3(0.116,0.96,0.116),"frame",true)
			_box(rack+Vector3(x,1.174,z),Vector3(0.147,0.059,0.145),"amber",true)
			_bolt(rack+Vector3(x,0.17,z),0.046)
	for layer in range(3):
		for i in range(6-layer):
			var p := rack+Vector3(-0.492 + (i+0.5*layer)*0.193,0.46+layer*0.168,0.04*(i-2))
			var lng := _rng.randf_range(3.66,4.03)
			_cyl(p,0.183,lng,"roof",Vector3(PI*0.5,0,0),20)
			for sg in [-1.0,1.0]:
				_cyl(p+Vector3(0,0,sg*(lng*0.5-0.12)),0.203,0.24,"steel",Vector3(PI*0.5,0,0),20)
				_cyl(p+Vector3(0,0,sg*(lng*0.5+0.003)),0.145,0.010,"rubber",Vector3(PI*0.5,0,0),20)
	_collision(rack+Vector3(0,0.588,0),Vector3(1.44,1.18,3.94))
	_barrel(Vector3(18.79,0.0,11.07),"oxide")
	_barrel(Vector3(19.51,0.0,11.00),"panel")
	# Small open sample bin between winch and shed, deliberately outside the mining mouth.
	var pan := Vector3(13.13,0.0,1.35)
	_box(pan+Vector3(0,0.151,0),Vector3(2.22,0.27,1.52),"frame",true)
	for x in [-1.07,1.07]:
		_box(pan+Vector3(x,0.433,0),Vector3(0.11,0.52,1.59),"panel",true)
		_box(pan+Vector3(x,0.705,0),Vector3(0.153,0.058,1.68),"steel")
	for z in [-0.768,0.768]:
		_box(pan+Vector3(0,0.43,z),Vector3(2.22,0.51,0.095),"panel",true)
		_box(pan+Vector3(0,0.704,z),Vector3(2.30,0.062,0.138),"steel")
	for i in range(26):
		var d := _rng.randf_range(0.18,0.58)
		_put("stone","concrete",pan+Vector3(_rng.randf_range(-0.93,0.91),_rng.randf_range(0.29,0.53),_rng.randf_range(-0.65,0.64)),Vector3(d,d*0.83,d*0.95),Basis.from_euler(Vector3(_rng.randf()*PI,_rng.randf()*TAU,0)),Color("#b3a08d") if i %4 else Color("#7b817d"))
	_collision(pan+Vector3(0,0.35,0),Vector3(2.28,0.73,1.66))

func _winch(o: Vector3) -> void:
	# Four bolted legs and a diagonally-braced steel gantry carry a service block.
	_box(o + Vector3(0,-0.07,0), Vector3(3.45,0.32,2.77), "concrete", true)
	for x in [-1.38,1.38]:
		for z in [-1.025,1.025]:
			var f := o+Vector3(x,0,z)
			_box(f+Vector3(0,0.126,0),Vector3(0.44,0.080,0.404),"steel",true)
			_box(f+Vector3(0,1.568,0),Vector3(0.162,2.9,0.176),"amber",true)
			_box(f+Vector3(0,1.568,z*0.089),Vector3(0.224,2.9,0.049),"amber",true)
			for bx in [-0.145,0.145]:
				for bz in [-0.131,0.131]:
					_bolt(f+Vector3(bx,0.18,bz),0.046)
			for yy in [2.805,2.896]:
				for bz in [-0.080,0.078]:
					_bolt(f+Vector3(signf(x)*0.097,yy,bz),0.034,Vector3(signf(x),0,0))
			_collision(f+Vector3(0,1.48,0),Vector3(0.235,2.97,0.252))
	for z in [-1.025,1.025]:
		_box(o+Vector3(0,2.915,z),Vector3(3.17,0.249,0.18),"amber",true)
		_box(o+Vector3(0,3.059,z),Vector3(3.20,0.052,0.297),"amber")
		_box(o+Vector3(0,2.782,z),Vector3(3.20,0.049,0.297),"amber")
		_box(o+Vector3(0,1.010,z),Vector3(3.01,0.11,0.143),"frame",true)
		for x in [-1.4,1.4]:
			_beam(o+Vector3(x,2.32,z),o+Vector3(x*0.58,2.786,z),0.104,0.105,"frame")
	for x in [-1.38,1.38]:
		_box(o+Vector3(x,2.940,0),Vector3(0.164,0.169,2.09),"amber")
		_box(o+Vector3(x,0.952,0),Vector3(0.164,0.220,2.095),"frame",true)
		_beam(o+Vector3(x,0.218,-0.94),o+Vector3(x,2.83,0.94),0.076,0.076,"frame")
		_box(o+Vector3(x,1.316,0),Vector3(0.147,0.529,1.39),"panel",true)
		_box(o+Vector3(x,1.701,0),Vector3(0.165,0.311,0.42),"frame",true)
	for i in range(12):
		_box(o+Vector3(-1.30+0.236*i,2.919,1.120),Vector3(0.116,0.205,0.024),"rubber",false,Vector3(0,0,-0.46))
	_box(o+Vector3(0,2.577,1.047),Vector3(1.106,0.354,0.073),"frame",true)
	_sign("winch",o+Vector3(0,2.577,1.088),1.057,0.313)
	for x in [-0.50,0.50]:
		for dy in [-0.129,0.129]:
			_bolt(o+Vector3(x,2.577+dy,1.089),0.023,Vector3.BACK)
	var c := o+Vector3(-0.04,1.62,-0.115)
	var ax := Vector3(0,0,PI*0.5)
	_cyl(c,0.708,1.99,"frame",ax,32)
	_cyl(c,0.248,2.98,"steel",ax,20)
	for x in [-1.02,1.02]:
		_cyl(c+Vector3(x,0,0),1.032,0.095,"amber",ax,32)
		_cyl(c+Vector3(x*1.043,0,0),0.436,0.101,"frame",ax,20)
		for k in range(8):
			var a := float(k)*TAU/8.0
			var z := cos(a)*0.375
			var y := sin(a)*0.375
			_bolt(c+Vector3(x*1.055,y,z),0.043,Vector3(signf(x),0,0))
	# Helically wound wire rope. Individual turns are continuous shallow ridges.
	var prev := c + Vector3(-0.93,0.364,0)
	for t in range(1, 24*15+1):
		var a := float(t)*TAU/15.0
		var now := c + Vector3(-0.93 + float(t) / 360.0 * 1.86,cos(a)*0.364,sin(a)*0.364)
		_beam(prev,now,0.047,0.047,"steel",6,Color("#9aa09a"))
		prev = now
	var lead := c+Vector3(0.93,0.364,0.0)
	var pulley := o+Vector3(0.89,2.771,-0.79)
	_beam(lead,pulley,0.036,0.036,"steel",12,Color("#8e968d"))
	_cyl(pulley,0.274,0.089,"steel",ax,20)
	_beam(pulley,pulley+Vector3(0,-0.396,-0.065),0.036,0.036,"steel",12,Color("#8e968d"))
	_box(pulley+Vector3(0,-0.435,-0.065),Vector3(0.286,0.16,0.16),"oxide",true)
	# Geared drive and motor cover. Vent ribs and capped grease points.
	var m := o+Vector3(-0.98,0.78,-0.12)
	_cyl(m,0.57,0.751,"panel",ax,20)
	for i in range(10):
		var a := i*TAU/10.0
		_box(m+Vector3(0,cos(a)*0.295,sin(a)*0.295),Vector3(0.61,0.052,0.031),"panel",true,Vector3(a,0,0))
	_cyl(m+Vector3(-0.41,0,0),0.507,0.114,"frame",ax,20)
	_cyl(m+Vector3(0.397,0,0),0.342,0.121,"steel",ax,20)
	_box(m+Vector3(0.0,0.236,0.201),Vector3(0.37,0.21,0.31),"frame",true)
	_box(o+Vector3(-1.465,1.52,0.865),Vector3(0.202,0.523,0.386),"panel",true)
	_cyl(o+Vector3(-1.578,1.667,0.864),0.103,0.039,"oxide",ax,12)
	_cyl(o+Vector3(-1.575,1.430,0.850),0.052,0.032,"indicator",ax,12)
	_box(o+Vector3(0,0.560,0.12),Vector3(2.55,0.144,1.22),"frame",true)
	_collision(o+Vector3(0,0.97,-0.04),Vector3(2.76,1.82,1.48))

func _generator(o: Vector3) -> void:
	_box(o + Vector3(0,-0.072,0), Vector3(2.31,0.246,1.38), "concrete", true)
	for dz in [-0.445,0.445]:
		_box(o+Vector3(0,0.17,dz),Vector3(2.09,0.17,0.198),"frame",true)
	_box(o+Vector3(0,0.71,0),Vector3(1.93,1.04,1.0),"panel",true)
	_box(o+Vector3(0,0.265,0),Vector3(1.98,0.144,1.05),"frame",true)
	_box(o+Vector3(0,1.26,0),Vector3(1.98,0.102,1.068),"panel",true)
	_box(o+Vector3(0.36,0.77,0.527),Vector3(1.11,0.68,0.06),"frame",true)
	for i in range(10):
		_box(o+Vector3(0.36,0.487+i*0.063,0.567),Vector3(1.01,0.039,0.05),"panel",false,Vector3(0.13,0,0))
	_box(o+Vector3(-0.551,0.798,0.527),Vector3(0.535,0.651,0.069),"panel",true)
	_box(o+Vector3(-0.598,0.895,0.57),Vector3(0.312,0.194,0.030),"frame",true)
	_box(o+Vector3(-0.598,0.914,0.591),Vector3(0.245,0.082,0.013),"smoke",true)
	for j in range(3):
		_cyl(o+Vector3(-0.681 + 0.083*j,0.845,0.597),0.028,0.013,"indicator" if j==0 else "amber",Vector3(PI*0.5,0,0),12)
	for x in [-0.91,0.91]:
		for y in [0.25,1.17]:
			_bolt(o+Vector3(x,y,0.52),0.037,Vector3.BACK,"roof")
	# Work lamp, insulated exhaust and conduit leading to the power board.
	_beam(o+Vector3(0.76,1.23,-0.167),o+Vector3(0.76,1.617,-0.167),0.089,0.089,"steel",12)
	_beam(o+Vector3(0.76,1.617,-0.167),o+Vector3(0.919,1.655,-0.154),0.088,0.088,"steel",12)
	_cyl(o+Vector3(0.76,1.392,-0.167),0.137,0.243,"frame",Vector3.ZERO,20)
	_collision(o+Vector3(0,0.65,0),Vector3(2.0,1.31,1.08))

func _pallet(o: Vector3, yaw: float) -> void:
	var b := Basis(Vector3.UP,yaw)
	for z in [-0.346,0.0,0.346]:
		for x in [-0.502,0.0,0.502]:
			_box(o+b*Vector3(x,0.063,z),Vector3(0.19,0.126,0.155),"fir",true,Vector3(0,yaw,0),Color("#abb1a3"))
		_box(o+b*Vector3(0,0.025,z),Vector3(1.25,0.045,0.148),"fir",true,Vector3(0,yaw,0))
	for i in range(6):
		var x := -0.53 + i * 0.212
		_box(o+b*Vector3(x,0.133,0),Vector3(0.171,0.042,0.905),"fir",true,Vector3(0,yaw,0))
		for z in [-0.339,0.339]:
			_bolt(o+b*Vector3(x,0.159,z),0.014,Vector3.UP,"frame")

func _crate(o: Vector3, s: Vector3, yaw: float, variant: int) -> void:
	var r := Vector3(0,yaw,0)
	var b := Basis(Vector3.UP,yaw)
	var h := s.y
	_box(o+b*Vector3(0,h*0.5,0),s,"fir",true,r,Color("#bbb7a1"))
	for i in range(4):
		var y := h / 4.0 * (i+0.5)
		var c := Color.from_hsv(0.115,0.11,_rng.randf_range(0.76,1.0))
		if i == 0 and variant % 2 == 1:
			c = Color("#83938a")
		for z in [-s.z*0.5,s.z*0.5]:
			_box(o+b*Vector3(0,y,z),Vector3(s.x,h/4.0-0.011,0.012),"fir",false,r,c)
		for x in [-s.x*0.5,s.x*0.5]:
			_box(o+b*Vector3(x,y,0),Vector3(0.012,h/4.0-0.011,s.z),"fir",false,r,c)
	for x in [-s.x*0.38,s.x*0.38]:
		for z in [-s.z*0.5-0.02,s.z*0.5+0.02]:
			_box(o+b*Vector3(x,h*0.5,z),Vector3(0.075,h+0.018,0.036),"fir",true,r,Color("#c4c2aa"))
			for y in [0.044,h-0.043]:
				_bolt(o+b*Vector3(x,y,z+signf(z)*0.019),0.018,b*Vector3(0,0,signf(z)),"frame")
		for y in [0.011,h+0.005]:
			_box(o+b*Vector3(x,y,0),Vector3(0.076,0.019,s.z+0.065),"fir",true,r)
	for j in range(3):
		_box(o+b*Vector3(0.02,(h*0.51)+j*0.029,s.z*0.5+0.012),Vector3(s.x*0.32,0.010,0.004),"frame",false,r,Color("#b9b4a1"))

func _barrel(o: Vector3, mat: String) -> void:
	_cyl(o+Vector3(0,0.445,0),0.574,0.886,mat,Vector3.ZERO,32)
	for y in [0.06,0.27,0.628,0.842]:
		_cyl(o+Vector3(0,y,0),0.603,0.036,"steel" if y < 0.09 or y > 0.83 else mat,Vector3.ZERO,32,Color("#a49d86"))
	_cyl(o+Vector3(0,0.884,0),0.59,0.035,"frame",Vector3.ZERO,32)
	_cyl(o+Vector3(0.143,0.919,0.012),0.089,0.019,"steel",Vector3.ZERO,20)
	_cyl(o+Vector3(-0.139,0.909,-0.032),0.049,0.015,"steel",Vector3.ZERO,12)
	_box(o+Vector3(0,0.491,0.286),Vector3(0.147,0.103,0.013),"paper",true)
	_collision(o+Vector3(0,0.451,0),Vector3(0.57,0.90,0.57))

func _route() -> void:
	var control: Array[Vector2] = [Vector2(14.26,13.94),Vector2(12.1,12.50),Vector2(10.55,10.31),Vector2(8.50,8.45),Vector2(6.91,6.90),Vector2(5.7,5.40)]
	_gravel_ribbon(control, 2.38)
	_gravel_ribbon([Vector2(14.11,11.03),Vector2(15.3,11.65),Vector2(17.36,12.85),Vector2(19.15,12.27),Vector2(21.39,11.62)], 1.94)
	# Small quartz and sandstone clasts irregularly populate the two shoulders.
	for i in range(136):
		var j := _rng.randi_range(0, control.size()-2)
		var p := control[j].lerp(control[j+1],_rng.randf())
		var side := (control[j+1]-control[j]).normalized().orthogonal()
		p += side*_rng.randf_range(1.04,1.79)*(-1.0 if i%2 else 1.0)
		if p.length() < 7.22 or (p.x > 10.1 and p.y < 10.3):
			continue
		var d := _rng.randf_range(0.033,0.151)
		var col := Color.from_hsv(_rng.randf_range(0.084,0.118),_rng.randf_range(0.04,0.24),_rng.randf_range(0.57,0.92))
		_put("stone","concrete",Vector3(p.x,0.020+d*0.17,p.y),Vector3(d,d*0.44,d*0.81),Basis.from_euler(Vector3(_rng.randf()*0.3,_rng.randf()*TAU,0)),col)
	# Waymarker off the walking line. Raised cable buried through a low trench.
	var p := Vector3(7.64,0,9.62)
	var yaw := 0.13
	var b := Basis(Vector3.UP,yaw)
	_box(p+Vector3(0,0.053,0),Vector3(0.55,0.16,0.43),"concrete",true,Vector3(0,yaw,0))
	_box(p+Vector3(0,0.788,0),Vector3(0.107,1.70,0.094),"frame",true,Vector3(0,yaw,0))
	_box(p+Vector3(0,1.466,0)+b*Vector3(0,0,0.072),Vector3(1.37,0.304,0.053),"frame",true,Vector3(0,yaw,0))
	_sign("shaft",p+Vector3(0,1.466,0)+b*Vector3(0,0,0.102),1.326,0.275,yaw)
	for x in [-0.592,0.592]:
		_bolt(p+Vector3(0,1.466,0)+b*Vector3(x,0.092,0.106),0.026,b*Vector3.BACK)
	_collision(p+Vector3(0,0.85,0),Vector3(0.12,1.72,0.13),yaw)
	# Two modest stanchions denote the shoulders, leaving a wide entry clear.
	for q in [Vector3(5.10,0,6.65),Vector3(7.27,0,4.36)]:
		_cyl(q+Vector3(0,0.056,0),0.36,0.131,"concrete",Vector3.ZERO,12)
		_cyl(q+Vector3(0,0.38,0),0.096,0.721,"frame",Vector3.ZERO,12)
		_cyl(q+Vector3(0,0.644,0),0.101,0.113,"amber",Vector3.ZERO,12)
		_cyl(q+Vector3(0,0.756,0),0.118,0.089,"lamp",Vector3.ZERO,12)
		_cyl(q+Vector3(0,0.809,0),0.135,0.029,"frame",Vector3.ZERO,12)
	# A single high lamp marks the equipment, not a visual obstacle at the mouth.
	var anchor := Vector3(12.4,0,3.14)
	_cyl(anchor+Vector3(0,0.071,0),0.379,0.185,"concrete",Vector3.ZERO,12)
	_beam(anchor+Vector3(0,0.06,0),anchor+Vector3(0,3.79,0),0.109,0.109,"frame",12)
	_beam(anchor+Vector3(0,3.71,0),anchor+Vector3(-0.483,3.842,0.045),0.069,0.069,"steel",12)
	_sconce(anchor+Vector3(-0.467,3.747,0.048),0.434)
	_light(anchor+Vector3(-0.466,3.67,0.058),3.94,0.25)

func _ground(p: Vector2) -> float:
	if not is_instance_valid(_terrain) or not _terrain.has_method("height_at"):
		return 0.0
	var ray := Vector3(p.x,_ground_y,p.y).normalized()
	return clampf(float(_terrain.call("height_at",ray)) * ray.y - _ground_y, -0.24,0.24)

func _gravel_ribbon(control: Array[Vector2], width: float) -> void:
	var path := Curve2D.new()
	path.bake_interval = 0.21
	for i in range(control.size()):
		var f := control[mini(i+1,control.size()-1)] - control[maxi(0,i-1)]
		path.add_point(control[i],-f*0.125,f*0.125)
	var center := path.get_baked_points()
	if center.size() < 3: return
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	var points := PackedVector3Array()
	var uv := PackedVector2Array()
	for i in range(center.size()):
		var p := center[i]
		var ahead := center[mini(i+1,center.size()-1)]-center[maxi(i-1,0)]
		var sid := ahead.normalized().orthogonal()
		for j in range(5):
			var u := float(j)*0.25
			var jitter := 1.0+0.13*sin(p.x*1.42+p.y*0.83)+0.11*sin(p.x*2.91-p.y*2.36)
			var q := p + sid*(u-0.5)*width*jitter
			points.append(Vector3(q.x, _ground(q)+0.024+0.003*sin(i*0.31), q.y))
			uv.append(Vector2(u,float(i)/float(center.size()-1)))
	for i in range(center.size()-1):
		for j in range(4):
			var k := i*5+j
			for l in [k,k+1,k+5,k+1,k+6,k+5]:
				st.set_normal(Vector3.UP)
				st.set_uv(uv[l])
				st.add_vertex(points[l])
	var mesh := MeshInstance3D.new()
	mesh.name = "Утрамбованный щебень"
	mesh.mesh = st.commit()
	mesh.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	var sh := Shader.new()
	sh.code = """
shader_type spatial;
render_mode blend_mix, cull_disabled, diffuse_burley, specular_schlick_ggx;
uniform sampler2D gravel_tex: source_color, filter_linear_mipmap_anisotropic, repeat_enable;
varying vec2 uv_world;
void vertex(){
	uv_world=(MODEL_MATRIX*vec4(VERTEX,1.0)).xz;
}
void fragment(){
	vec3 rock=texture(gravel_tex,uv_world*1.41).rgb;
	vec3 scuff=texture(gravel_tex,uv_world*0.34+vec2(3.5)).rgb;
	float edges=smoothstep(0.02,0.18,min(UV.x,1.0-UV.x)+(rock.r-0.42)*0.10);
	float ends=smoothstep(0.0,0.11,min(UV.y,1.0-UV.y));
	ALPHA=0.94*ends*edges;
	float tread=0.94+0.06*cos(27.0*UV.x+scuff.g);
	ALBEDO=rock*tread*mix(vec3(0.92,0.86,0.79),vec3(1.24,1.17,1.09),scuff.r);
	ROUGHNESS=0.94;
	SPECULAR=0.19;
}
"""
	var mat := ShaderMaterial.new()
	mat.shader = sh
	mat.set_shader_parameter("gravel_tex",_map("gravel"))
	mesh.material_override = mat
	add_child(mesh)

func _facet(st: SurfaceTool, n: Vector3, v: Array[Vector3]) -> void:
	var t := n.cross(Vector3.RIGHT if absf(n.y) > 0.92 else Vector3.UP).normalized()
	var b := n.cross(t)
	for j in range(1,v.size()-1):
		var facing := (v[j]-v[0]).cross(v[j+1]-v[0]).dot(n)
		for idx in [0,j+1,j] if facing > 0.0 else [0,j,j+1]:
			st.set_normal(n)
			st.set_uv(Vector2(v[idx].dot(t)+0.5,v[idx].dot(b)+0.5))
			st.add_vertex(v[idx])

func _beveled_box() -> ArrayMesh:
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	var c := 0.481
	for i in range(3):
		for s in [-1.0,1.0]:
			var n := Vector3.ZERO
			n[i] = s
			var vertices: Array[Vector3] = []
			for k in [Vector2(-1,-1),Vector2(1,-1),Vector2(1,1),Vector2(-1,1)]:
				var v := Vector3.ZERO
				v[i] = s*0.5
				v[(i+1)%3] = k.x*c
				v[(i+2)%3] = k.y*c
				vertices.append(v)
			_facet(st,n,vertices)
	for side in range(3):
		var i := (side+1)%3
		var j := (side+2)%3
		for si in [-1.0,1.0]:
			for sj in [-1.0,1.0]:
				var vi := Vector3.ZERO
				vi[i] = si*0.5; vi[j] = sj*c; vi[side] = -c
				var vj := Vector3.ZERO
				vj[i] = si*c; vj[j] = sj*0.5; vj[side] = -c
				var vs := Vector3.ZERO
				vs[side] = 2.0*c
				var n := Vector3.ZERO
				n[i] = si; n[j] = sj
				_facet(st,n.normalized(),[vi,vj,vj+vs,vi+vs])
	for x in [-1.0,1.0]:
		for y in [-1.0,1.0]:
			for z in [-1.0,1.0]:
				_facet(st,Vector3(x,y,z).normalized(),[Vector3(x*0.5,y*c,z*c),Vector3(x*c,y*0.5,z*c),Vector3(x*c,y*c,z*0.5)])
	return st.commit()

func _commit() -> void:
	var zones: Dictionary = {}
	for group in _groups.values():
		var bits: Array = group.items
		var mult := MultiMesh.new()
		mult.transform_format = MultiMesh.TRANSFORM_3D
		mult.use_colors = true
		mult.mesh = group.mesh
		mult.instance_count = bits.size()
		for i in range(bits.size()):
			mult.set_instance_transform(i,bits[i][0])
			mult.set_instance_color(i,bits[i][1])
		var node := MultiMeshInstance3D.new()
		node.name = group.mat.resource_name
		node.material_override = group.mat
		node.multimesh = mult
		if group.mesh == _meshes["stone"]:
			node.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		if not zones.has(group.zone):
			var section := Node3D.new()
			section.name = group.zone
			zones[group.zone] = section
			add_child(section)
		(zones[group.zone] as Node3D).add_child(node)
	_groups.clear()

