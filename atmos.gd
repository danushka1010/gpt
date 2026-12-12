extends Node3D
## Planet atmosphere, sky illumination, and camera-relative aerial perspective.

const SKY_SHADER := preload("res://atmos_sky.gdshader")
const ORBIT_SHADER := preload("res://atmos_orbit.gdshader")
const DUST_SHADER := preload("res://atmos_dust.gdshader")
const CLOUD_ATLAS := preload("res://assets/atmos_cloud_volume.png")
const SUN_DIRECTION := Vector3(0.629, 0.622, -0.465)
const SUN_BASE := Color(1.0, 0.915, 0.784)
const DAY_AMBIENT := Color(0.76, 0.84, 0.97)
const NIGHT_AMBIENT := Color(0.47, 0.60, 0.85)
const MINE_AMBIENT := Color(0.458, 0.505, 0.576)
const DAY_HAZE := Color(0.64, 0.73, 0.808)
const NIGHT_HAZE := Color(0.067, 0.103, 0.153)
const MINE_HAZE := Color(0.035, 0.046, 0.061)
const CORE_HAZE := Color(0.107, 0.045, 0.035)

var sun: DirectionalLight3D
var environment: Environment
var _dome: MeshInstance3D
var _orbital: MeshInstance3D
var _sky_material: ShaderMaterial
var _orbital_material: ShaderMaterial
var _dust: MultiMeshInstance3D
var _dust_material: ShaderMaterial
var _lamp: SpotLight3D
var _camera: Camera3D
var _radius: float = 180.0
var _quality: int = 0
var _dim: float = 0.0
var _time: float = -100.0
var _eye: Vector3 = Vector3(14.0, 181.7, 13.0)
var _fwd_effects := false
var _is_ready := false
var _last_lighting := Vector4(-10.0, -10.0, -10.0, -10.0)

func _create_cloud_volume() -> ImageTexture3D:
	var atlas: Image = CLOUD_ATLAS.get_image()
	if atlas.is_compressed():
		atlas.decompress()
	atlas.convert(Image.FORMAT_RGB8)
	var images: Array[Image] = []
	for z in 64:
		images.append(atlas.get_region(Rect2i((z % 8) * 64, (z >> 3) * 64, 64, 64)))
	var volume := ImageTexture3D.new()
	volume.create(Image.FORMAT_RGB8, 64, 64, 64, false, images)
	return volume

func build(radius: float = 180.0) -> void:
	if _is_ready:
		return
	_radius = maxf(1.0, radius)
	_fwd_effects = RenderingServer.get_current_rendering_method() == "forward_plus"
	var lighting := WorldEnvironment.new()
	lighting.name = "AtmosphereEnvironment"
	environment = Environment.new()
	environment.background_mode = Environment.BG_SKY

	# Use a small STATIC radiance map for material reflections. The visible moving
	# sky is a different mesh, so animation and camera movement don't rebake IBL.
	var reflected_sky := ProceduralSkyMaterial.new()
	reflected_sky.sky_top_color = Color(0.23, 0.43, 0.69)
	reflected_sky.sky_horizon_color = Color(0.63, 0.71, 0.83)
	reflected_sky.sky_curve = 0.24
	reflected_sky.sky_energy_multiplier = 0.84
	reflected_sky.ground_bottom_color = Color(0.14, 0.13, 0.095)
	reflected_sky.ground_horizon_color = Color(0.49, 0.54, 0.59)
	reflected_sky.ground_curve = 0.095
	reflected_sky.ground_energy_multiplier = 0.66
	reflected_sky.sun_angle_max = 13.0
	reflected_sky.sun_curve = 0.14
	reflected_sky.use_debanding = true
	var radiance := Sky.new()
	radiance.radiance_size = Sky.RADIANCE_SIZE_64
	radiance.process_mode = Sky.PROCESS_MODE_INCREMENTAL
	radiance.sky_material = reflected_sky
	environment.sky = radiance
	environment.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	environment.ambient_light_sky_contribution = 0.0
	environment.reflected_light_source = Environment.REFLECTION_SOURCE_SKY
	environment.tonemap_mode = Environment.TONE_MAPPER_FILMIC if _fwd_effects else Environment.TONE_MAPPER_LINEAR
	environment.tonemap_exposure = 1.1 if _fwd_effects else 1.0
	environment.tonemap_white = 1.85
	environment.fog_enabled = true
	environment.fog_light_energy = 1.0
	environment.fog_sky_affect = 0.0
	if _fwd_effects:
		environment.ssao_radius = 1.35
		environment.ssao_intensity = 1.23
		environment.ssao_detail = 0.47
		environment.ssao_horizon = 0.155
		environment.glow_hdr_threshold = 1.20
		environment.glow_strength = 0.75
		environment.glow_intensity = 0.21
		environment.glow_bloom = 0.018
		environment.glow_blend_mode = Environment.GLOW_BLEND_MODE_SOFTLIGHT
	lighting.environment = environment
	add_child(lighting)

	sun = DirectionalLight3D.new()
	sun.name = "LateAfternoonSun"
	sun.transform.basis = Basis.looking_at(-SUN_DIRECTION.normalized(), Vector3.UP)
	sun.light_color = SUN_BASE
	sun.light_specular = 0.64
	sun.light_angular_distance = 0.50
	sun.shadow_bias = 0.125
	sun.shadow_normal_bias = 1.53
	sun.shadow_blur = 0.88
	sun.directional_shadow_split_1 = 0.085
	sun.directional_shadow_split_2 = 0.26
	sun.directional_shadow_split_3 = 0.58
	sun.directional_shadow_blend_splits = true
	sun.directional_shadow_fade_start = 0.79
	add_child(sun)

	_dome = MeshInstance3D.new()
	_dome.name = "AtmosphericSkyDome"
	var sphere := SphereMesh.new()
	sphere.radius = 1.0
	sphere.height = 2.0
	sphere.radial_segments = 24
	sphere.rings = 12
	_dome.mesh = sphere
	_dome.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	_dome.gi_mode = GeometryInstance3D.GI_MODE_DISABLED
	_dome.physics_interpolation_mode = Node.PHYSICS_INTERPOLATION_MODE_OFF
	_dome.ignore_occlusion_culling = true
	_sky_material = ShaderMaterial.new()
	_sky_material.shader = SKY_SHADER
	_sky_material.render_priority = -125
	var cloud_volume := _create_cloud_volume()
	_sky_material.set_shader_parameter("clouds", cloud_volume)
	_sky_material.set_shader_parameter("sun_dir", SUN_DIRECTION.normalized())
	_sky_material.set_shader_parameter("planet_radius", _radius)
	_dome.material_override = _sky_material
	add_child(_dome)

	_orbital = MeshInstance3D.new()
	_orbital.name = "SurveyCloudLayer"
	var layer := SphereMesh.new()
	layer.radius = _radius+6.4
	layer.height = layer.radius*2.0
	layer.radial_segments = 60
	layer.rings = 28
	_orbital.mesh = layer
	_orbital.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	_orbital.gi_mode = GeometryInstance3D.GI_MODE_DISABLED
	_orbital_material = ShaderMaterial.new()
	_orbital_material.shader = ORBIT_SHADER
	_orbital_material.render_priority = -120
	_orbital_material.set_shader_parameter("clouds",cloud_volume)
	_orbital_material.set_shader_parameter("sun_dir",SUN_DIRECTION.normalized())
	_orbital.material_override = _orbital_material
	_orbital.visible = false
	add_child(_orbital)

	_create_dust()

	_is_ready = true
	set_quality(_quality)
	_place_dome(_eye, 2300.0)
	_update_lighting(_eye, 0.0)

func _create_dust() -> void:
	_dust = MultiMeshInstance3D.new()
	_dust.name = "SuspendedDustInTheHeadlamp"
	_dust.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	_dust.gi_mode = GeometryInstance3D.GI_MODE_DISABLED
	_dust.ignore_occlusion_culling = true
	_dust.visible = false
	_dust_material = ShaderMaterial.new()
	_dust_material.shader = DUST_SHADER
	_dust_material.render_priority = -6
	_dust.material_override = _dust_material
	var dust_rnd := RandomNumberGenerator.new()
	dust_rnd.seed = 913089
	var particles := MultiMesh.new()
	particles.transform_format = MultiMesh.TRANSFORM_3D
	var quad := QuadMesh.new()
	quad.size = Vector2.ONE
	particles.mesh = quad
	particles.instance_count = 196
	# Quad positions are camera-relative in the shader. Don't let CPU frustum
	# culling reject the batch while the camera is deep inside the planet.
	particles.custom_aabb = AABB(Vector3.ONE * -(_radius + 56.0), Vector3.ONE * (2.0 * (_radius + 56.0)))
	for i in particles.instance_count:
		var point := Vector3(
			dust_rnd.randf_range(-9.0,9.0),dust_rnd.randf_range(-9.0,9.0),dust_rnd.randf_range(-9.0,9.0)
		)
		particles.set_instance_transform(i,Transform3D(Basis.IDENTITY,point))
	_dust.multimesh = particles
	add_child(_dust)

func _place_dome(point: Vector3, dome_radius: float) -> void:
	_dome.global_transform = Transform3D(Basis.IDENTITY.scaled(Vector3.ONE * dome_radius), point)
	_sky_material.set_shader_parameter("eye", point)

func set_quality(i: int) -> void:
	_quality = clampi(i, 0, 2)
	if not _is_ready:
		return
	_sky_material.set_shader_parameter("quality", _quality)
	sun.directional_shadow_mode = DirectionalLight3D.SHADOW_PARALLEL_4_SPLITS if _quality == 0 else DirectionalLight3D.SHADOW_PARALLEL_2_SPLITS
	sun.directional_shadow_max_distance = [123.0, 82.0, 47.0][_quality]
	sun.shadow_blur = [1.15, 0.88, 0.48][_quality]
	sun.directional_shadow_split_1 = [0.10, 0.18, 0.22][_quality]
	sun.shadow_bias = [0.115, 0.135, 0.12][_quality]
	sun.shadow_normal_bias = [1.53, 1.73, 1.67][_quality]
	_dust.multimesh.visible_instance_count = [196, 148, 94][_quality]
	if _fwd_effects:
		environment.ssao_enabled = _quality == 0
		environment.glow_enabled = _quality < 2

func update_view(camera: Camera3D, now: float, underground: bool, depth_fraction: float) -> void:
	if not _is_ready or camera == null:
		return
	var point := camera.global_position
	var dt := clampf(now - _time, 0.0, 0.20)
	var depth := clampf(depth_fraction, 0.0, 1.0)
	var target_dim: float = 1.0 if underground else 0.0
	if _time < -10.0 or point.distance_squared_to(_eye) > 36.0 * 36.0:
		_dim = target_dim
	else:
		_dim = lerpf(_dim, target_dim, 1.0 - exp(-dt * 6.6))
	if absf(_dim-target_dim) < 0.0004:
		_dim = target_dim
	_time = now
	_eye = point
	_place_dome(point, maxf(camera.far * 0.83, 7.0))
	_sky_material.set_shader_parameter("clock_s", now)
	_sky_material.set_shader_parameter("buried", _dim)
	var orbit_clouds := smoothstep(37.0,79.0,point.length()-_radius)*(1.0-_dim)
	_orbital.visible = orbit_clouds > 0.002
	if _orbital.visible:
		_orbital_material.set_shader_parameter("eye",point)
		_orbital_material.set_shader_parameter("clock_s",now)
		_orbital_material.set_shader_parameter("veil_strength",orbit_clouds)
	if _camera != camera:
		_camera = camera
		_lamp = camera.get_node_or_null("Headlamp") as SpotLight3D
	var glint := smoothstep(0.50,0.93,_dim) * (1.0 - smoothstep(0.80,0.965,depth)) * 0.44
	_dust.visible = glint > 0.006 and (_lamp == null or _lamp.visible)
	if _dust.visible:
		_dust_material.set_shader_parameter("eye",point)
		_dust_material.set_shader_parameter("gaze",-camera.global_basis.z.normalized())
		_dust_material.set_shader_parameter("radial_up",point.normalized() if point.length_squared()>0.1 else Vector3.UP)
		_dust_material.set_shader_parameter("clock_s",now)
		_dust_material.set_shader_parameter("dust_amount",glint)
		_dust_material.set_shader_parameter("heat",depth)
	_update_lighting(point, depth)

func _update_lighting(point: Vector3, depth: float) -> void:
	var rad := point.length()
	var up := point / rad if rad > 0.01 else Vector3.UP
	var sun_el := up.dot(SUN_DIRECTION.normalized())
	var day := smoothstep(-0.18, 0.25, sun_el)
	var golden := 1.0 - smoothstep(0.035, 0.31, absf(sun_el - 0.035))
	var orbit := smoothstep(20.0, 130.0, rad - _radius)
	var bright := 1.0 - _dim
	var heat := smoothstep(0.84, 1.0, depth) * _dim
	var lighting_state := Vector4(day,orbit,_dim,heat)
	if (lighting_state-_last_lighting).length_squared() < 0.000002:
		return
	_last_lighting = lighting_state
	# Real shadows from the sun; an unobtrusive cool diffuse fill in shade.
	sun.light_energy = 1.05 * bright
	sun.visible = bright > 0.004
	sun.shadow_enabled = bright > 0.18
	var am := NIGHT_AMBIENT.lerp(DAY_AMBIENT, day)
	environment.ambient_light_color = am.lerp(MINE_AMBIENT.lerp(Color(0.69, 0.38, 0.235), heat), _dim)
	environment.ambient_light_energy = lerpf(0.093 + 0.281 * day, 0.113 + 0.027 * heat, _dim)
	environment.reflected_light_source = Environment.REFLECTION_SOURCE_SKY if bright > 0.14 else Environment.REFLECTION_SOURCE_DISABLED
	var sky_haze := NIGHT_HAZE.lerp(DAY_HAZE.lerp(Color(0.85, 0.65, 0.48), golden * 0.48), day)
	environment.fog_light_color = sky_haze.lerp(MINE_HAZE.lerp(CORE_HAZE, heat), _dim)
	environment.fog_density = lerpf(lerpf(0.0037, 0.00040, orbit), 0.036 + 0.017 * heat, _dim)
	environment.fog_sun_scatter = (0.16+0.22*golden) * day * bright
