class_name GiantImpactFX
extends Node3D
## A trunk tears at the base, flings needles up, then slaps the ground.
## CPU motion / shared low-poly meshes work on WebGL and native Compatibility.
## Three draw calls even if several trees are hit during a single stride.

enum Kind { BARK, SPRIG, DUST }
const WOOD := [Color("70432c"), Color("925834"), Color("b0814e"), Color("c79359"), Color("e5b978")]
const NEEDLES := [Color("2c6050"), Color("526f42"), Color("437152"), Color("789344"), Color("7f9a55")]
const SOIL := [Color("988461"), Color("bd9f76"), Color("b6a281"), Color("c9b48c")]
const CAPACITY := [68, 80, 40]
const DOWN_SPEED := 14.5

class Fragment:
	var position: Vector3
	var velocity: Vector3
	var axis: Vector3
	var floor_y: float
	var scale: float
	var spin: float
	var age: float
	var life: float
	var phase: float
	var color: Color
	var struck_ground: bool

class Batch:
	var pool: Array[Fragment] = []
	var live := 0
	var replace_idx := 0
	var draw := MultiMesh.new()

	func acquire() -> Fragment:
		if live < pool.size():
			live += 1
			return pool[live - 1]
		# In very dense groves reuse a slot instead of allocating a particle.
		var slot := replace_idx
		replace_idx = (replace_idx + 1) % pool.size()
		return pool[slot]

	func release(i: int) -> void:
		live -= 1
		var p := pool[i]
		pool[i] = pool[live]
		pool[live] = p

var _batches: Array[Batch] = []
var _random := RandomNumberGenerator.new()
var _sample := Callable()

func _ready() -> void:
	_random.seed = 0xa837de42
	_build_batch(_piece_mesh(false), Kind.BARK, "Щепки")
	_build_batch(_piece_mesh(true), Kind.SPRIG, "Хвоя")
	_build_batch(_dust_mesh(), Kind.DUST, "Лесная пыль")
	set_process(false)

func set_ground_sampler(sample: Callable) -> void:
	_sample = sample

func clear() -> void:
	for batch in _batches:
		batch.live = 0
		batch.draw.visible_instance_count = 0
	set_process(false)

func _build_batch(mesh: Mesh, kind: int, label: String) -> void:
	var batch := Batch.new()
	batch.draw.transform_format = MultiMesh.TRANSFORM_3D
	batch.draw.use_colors = true
	batch.draw.mesh = mesh
	batch.draw.instance_count = CAPACITY[kind]
	batch.draw.visible_instance_count = 0
	for i in range(CAPACITY[kind]):
		batch.pool.append(Fragment.new())
	var cloud := MultiMeshInstance3D.new()
	cloud.name = label
	cloud.multimesh = batch.draw
	cloud.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	cloud.extra_cull_margin = 2.0
	add_child(cloud)
	_batches.append(batch)

func _face(st: SurfaceTool, a: Vector3, b: Vector3, c: Vector3, gain: float) -> void:
	var normal := (c - a).cross(b - a).normalized()
	st.set_normal(normal)
	st.set_color(Color(gain, gain, gain, 1.0))
	st.add_vertex(a)
	st.add_vertex(b)
	st.add_vertex(c)

func _piece_mesh(is_sprig: bool) -> ArrayMesh:
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	if is_sprig:
		# An asymmetrical fir twig: paired folded needles and a pointed tip.
		_face(st, Vector3(-0.036,-0.48,0), Vector3(0.036,-0.48,0), Vector3(0,0.56,0.04), 0.73)
		for side in [-1.0, 1.0]:
			for i in range(4):
				var y := -0.43 + i * 0.19
				var x: float = side * (0.28 - i * 0.036)
				var a := Vector3(0.0, y, 0.0)
				var b := Vector3(x, y + 0.39, 0.10 - i * 0.05)
				var c := Vector3(0.0, y + 0.195, 0.0)
				var d := Vector3(x * 0.56, y + 0.15, -0.08)
				_face(st, a, d, b, 0.72 + 0.04 * i)
				_face(st, d, c, b, 0.98)
				_face(st, a, c, d, 0.52)
	else:
		# An oblique broken wedge with a light core and dark bark edge.
		var a := Vector3(-0.14, -0.40, -0.048)
		var b := Vector3(0.08, -0.51, -0.051)
		var c := Vector3(0.10, -0.35, 0.096)
		var d := Vector3(-0.12, 0.32, -0.028)
		var e := Vector3(0.07, 0.55, 0.018)
		var f := Vector3(0.043, 0.18, 0.083)
		_face(st, a, b, c, 1.0)
		_face(st, d, f, e, 1.0)
		_face(st, a, d, e, 0.47)
		_face(st, a, e, b, 0.57)
		_face(st, b, e, f, 0.98)
		_face(st, b, f, c, 0.86)
		_face(st, a, c, d, 0.74)
		_face(st, c, f, d, 0.81)
	var mat := StandardMaterial3D.new()
	mat.cull_mode = BaseMaterial3D.CULL_DISABLED
	mat.vertex_color_use_as_albedo = true
	mat.roughness = 0.93
	st.set_material(mat)
	return st.commit()

func _dust_mesh() -> QuadMesh:
	# Soft wisps, not square sprites. Build this tiny alpha texture once.
	const RES := 48
	var tex := Image.create(RES, RES, false, Image.FORMAT_RGBA8)
	var noise := FastNoiseLite.new()
	noise.frequency = 0.102
	noise.fractal_octaves = 3
	noise.seed = 92433
	for y in range(RES):
		for x in range(RES):
			var uv := (Vector2(x, y) + Vector2(0.5, 0.5)) / RES * 2.0 - Vector2.ONE
			var n := noise.get_noise_2d(x, y)
			var a := smoothstep(0.0, 0.86, 1.0 - uv.length() + 0.14 * n)
			tex.set_pixel(x, y, Color(1.0, 1.0, 1.0, clampf(a * (0.61 + 0.9 * n), 0.0, 1.0)))
	tex.generate_mipmaps()
	var mat := StandardMaterial3D.new()
	mat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	mat.vertex_color_use_as_albedo = true
	mat.billboard_mode = BaseMaterial3D.BILLBOARD_ENABLED
	mat.billboard_keep_scale = true
	mat.albedo_texture = ImageTexture.create_from_image(tex)
	var quad := QuadMesh.new()
	quad.size = Vector2.ONE
	quad.material = mat
	return quad

func _random_color(palette: Array) -> Color:
	return palette[_random.randi_range(0, palette.size() - 1)]

func _spawn(kind: int, pos: Vector3, velocity: Vector3, floor_height: float, span: float, lifetime: float, tint: Color, delay: float) -> void:
	var p := _batches[kind].acquire()
	p.position = pos
	p.velocity = velocity
	p.floor_y = floor_height
	p.scale = span
	p.age = -delay
	p.life = lifetime
	p.color = tint
	p.phase = _random.randf_range(-PI, PI)
	p.axis = Vector3(cos(p.phase), _random.randf_range(-0.83, 0.83), sin(p.phase)).normalized()
	p.spin = _random.randf_range(7.0, 18.0) if kind == Kind.BARK else _random.randf_range(3.5, 8.0)
	p.struck_ground = false

func trigger(world_position: Vector3, direction: Vector3, count: int = 1) -> void:
	if count <= 0 or _batches.is_empty() or not world_position.is_finite() or not direction.is_finite():
		return
	var center := to_local(world_position)
	var forward := global_basis.inverse() * direction
	forward.y = 0.0
	forward = forward.normalized() if forward.length_squared() > 0.00001 else Vector3.BACK
	var side := Vector3.UP.cross(forward)
	var factor := clampi(count, 1, 3)
	var landing := center + forward * _random.randf_range(2.9, 3.55)
	if _sample.is_valid():
		var xz := to_global(landing)
		xz.y = float(_sample.call(xz.x, xz.z))
		landing = to_local(xz)
	# First the snapped core. Prefer sideward velocities so fragments read
	# even from behind the giant. Then the green debris gets thrown skyward.
	for i in range(11 + factor * 3):
		var wing := side * (1.0 if i % 2 else -1.0)
		var fire := forward * _random.randf_range(-1.4, 4.1) + wing * _random.randf_range(1.8, 5.8)
		fire.y = _random.randf_range(2.5, 7.2)
		var pos := center + Vector3.UP * _random.randf_range(0.17, 1.42)
		_spawn(Kind.BARK, pos, fire, center.y, _random.randf_range(0.12, 0.53), _random.randf_range(1.0, 1.54), _random_color(WOOD), _random.randf() * 0.056)
	for i in range(12 + factor * 4):
		var wing := side * (1.0 if i % 2 else -1.0)
		var land := i % 4 == 0
		var origin := landing if land else center
		var pos := origin + wing * _random.randf_range(0.14, 1.03)
		pos.y += _random.randf_range(0.18, 0.7) if land else _random.randf_range(1.45, 4.57)
		var fire := forward * _random.randf_range(-0.7, 4.8) + wing * _random.randf_range(1.6, 4.8)
		fire.y = _random.randf_range(1.2, 4.6)
		_spawn(Kind.SPRIG, pos, fire, origin.y, _random.randf_range(0.16, 0.52), _random.randf_range(1.26, 1.98), _random_color(NEEDLES), (0.59 if land else 0.0) + _random.randf() * 0.11)
	for i in range(6 + factor * 2):
		var wing := side * (1.0 if i % 2 else -1.0)
		var land := i >= 4
		var origin := landing if land else center
		var pos := origin + wing * _random.randf_range(0.06, 0.57) + Vector3.UP * 0.15
		var fire := wing * _random.randf_range(1.4, 4.25) + forward * _random.randf_range(0.8, 2.5)
		fire.y = _random.randf_range(0.72, 2.03)
		_spawn(Kind.DUST, pos, fire, origin.y, _random.randf_range(1.6, 3.2), _random.randf_range(0.64, 1.22), _random_color(SOIL), (0.575 if land else 0.0) + _random.randf() * 0.08)
	set_process(true)

func _move(p: Fragment, kind: int, dt: float) -> void:
	if kind == Kind.DUST:
		p.velocity *= exp(-2.0 * dt)
		p.velocity.y += dt * 0.67
	elif kind == Kind.SPRIG:
		var sway := p.phase + p.age * 11.5
		p.velocity *= exp(-dt * 1.68)
		p.velocity += Vector3(7.5 * cos(sway), -6.7, 5.8 * sin(sway)) * dt
	else:
		p.velocity.y -= DOWN_SPEED * dt
	p.position += p.velocity * dt
	if p.position.y < p.floor_y + 0.04:
		p.position.y = p.floor_y + 0.04
		if kind == Kind.BARK and not p.struck_ground:
			p.struck_ground = true
			p.velocity *= Vector3(0.43, -0.24, 0.43)
			p.spin *= 0.4
		else:
			p.age = maxf(p.age, p.life - 0.24)
			p.velocity = Vector3.ZERO
			p.spin = 0.0

func _process(delta: float) -> void:
	var dt := minf(delta, 0.08)
	var remaining := 0
	for kind in range(_batches.size()):
		var batch := _batches[kind]
		var draw := batch.draw
		var visible_count := 0
		var i := 0
		while i < batch.live:
			var p := batch.pool[i]
			p.age += dt
			if p.age >= p.life:
				batch.release(i)
				continue
			i += 1
			if p.age < 0.0:
				continue
			_move(p, kind, minf(dt, p.age))
			var t := p.age / p.life
			var tint := p.color
			var size := p.scale
			var axes := Basis.IDENTITY
			if kind == Kind.DUST:
				size *= 0.28 + 0.82 * sqrt(t)
				tint.a = 0.58 * smoothstep(0.0, 0.10, t) * (1.0 - smoothstep(0.15, 1.0, t))
			else:
				size *= 1.0 - smoothstep(0.75, 1.0, t)
				axes = Basis(p.axis, p.phase + p.spin * p.age)
			draw.set_instance_transform(visible_count, Transform3D(axes.scaled(Vector3.ONE * maxf(0.0001, size)), p.position))
			draw.set_instance_color(visible_count, tint)
			visible_count += 1
		draw.visible_instance_count = visible_count
		remaining += batch.live
	if remaining == 0:
		set_process(false)
