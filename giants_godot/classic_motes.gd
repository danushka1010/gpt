extends Node3D
## Small batched motes, inspired by the original cave. No light or shadow pass.
const N := 56

var _particles: MultiMesh
var _draw_batch: MultiMeshInstance3D
var _base: Array[Vector3] = []
var _phase := PackedFloat32Array()
var _sizes := PackedFloat32Array()
var _time := 0.0

func _ready() -> void:
	var seed_key := RandomNumberGenerator.new()
	seed_key.seed = 304502
	var orb := SphereMesh.new()
	orb.radius = 1.0
	orb.height = 2.0
	orb.radial_segments = 6
	orb.rings = 3
	var luminous := StandardMaterial3D.new()
	luminous.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	luminous.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	luminous.blend_mode = BaseMaterial3D.BLEND_MODE_ADD
	luminous.vertex_color_use_as_albedo = true
	luminous.vertex_color_is_srgb = true
	luminous.depth_draw_mode = BaseMaterial3D.DEPTH_DRAW_DISABLED
	orb.material = luminous
	_particles = MultiMesh.new()
	_particles.transform_format = MultiMesh.TRANSFORM_3D
	_particles.use_colors = true
	_particles.mesh = orb
	_particles.instance_count = N
	_particles.custom_aabb = AABB(Vector3(-13,0,-12),Vector3(26,14,26))
	_draw_batch = MultiMeshInstance3D.new()
	_draw_batch.multimesh = _particles
	_draw_batch.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(_draw_batch)
	for k in N:
		_base.append(Vector3(seed_key.randf_range(-11.2,11.2),seed_key.randf_range(1.4,10.5),seed_key.randf_range(-11.5,12.7)))
		_phase.append(seed_key.randf_range(0,TAU))
		_sizes.append(seed_key.randf_range(.018,.049))
	_process(0)

func set_active(show_dust: bool) -> void:
	if _draw_batch.visible == show_dust:
		return
	_draw_batch.visible = show_dust
	set_process(show_dust)

func _process(delta: float) -> void:
	_time += minf(delta,0.05)
	for k in N:
		var q := _phase[k]
		var travel := Vector3(sin(_time*.29+q)*.42, cos(_time*.31+q*1.22)*.53, sin(_time*.25+q*2.1)*.43)
		var tint := Color("#b1dcdd") if k%7 < 2 else Color("#f3cd8d")
		tint.a = .17 + .21 * pow(sin(q + _time * .78 + 1.0),2.0)
		_particles.set_instance_transform(k,Transform3D(Basis().scaled(Vector3.ONE * _sizes[k]),_base[k]+travel))
		_particles.set_instance_color(k,tint)
