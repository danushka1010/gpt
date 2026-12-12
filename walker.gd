extends CharacterBody3D
## First-person controller. Body origin is the center of the boot soles.
## Shaft gravity is plumb; the rest of the planet uses a radial frame.

signal footstep(sprinting: bool)
signal landed(speed: float)

const BODY_HEIGHT: float = 1.80
const BODY_RADIUS: float = 0.34
const EYE_HEIGHT: float = 1.61
const SHAFT_RADIUS: float = 8.0
const MAX_PITCH: float = 1.548
const COYOTE_WINDOW: float = 0.11
const JUMP_BUFFER: float = 0.125
const MAX_FALL_SPEED: float = 28.0

@export_range(0.00025, 0.008, 0.00005) var mouse_sensitivity: float = 0.0022
@export_range(1.0, 12.0, 0.1) var walk_speed: float = 5.1
@export_range(1.0, 18.0, 0.1) var sprint_speed: float = 8.4
@export_range(4.0, 30.0, 0.1) var gravity_strength: float = 18.0
@export_range(55.0, 105.0, 1.0) var view_fov: float = 72.0
@export_range(0.0, 1.0, 0.05) var head_motion: float = 1.0

var camera: Camera3D
var headlamp: SpotLight3D
var is_sprinting: bool = false
var ground_speed: float = 0.0
var landing_speed: float = 0.0

var _planet_radius: float = 180.0
var _paused: bool = false
var _frame_up: Vector3 = Vector3.UP
var _facing: Vector3 = Vector3.FORWARD
var _pitch: float = 0.0
var _skip_floor: bool = true
var _jump_held: bool = false
var _jump_buffer: float = 0.0
var _coyote: float = 0.0
var _grounded: bool = false
var _strafe: float = 0.0
var _bob_phase: float = 0.0
var _bob_weight: float = 0.0
var _breath_phase: float = 0.0
var _sprint_weight: float = 0.0
var _roll: float = 0.0
var _mouse_sway: float = 0.0
var _land_kick: float = 0.0
var _lamp_on: bool = true
var _lamp_brightness: float = 1.0
var _eye_offset: Vector3 = Vector3(0.0, EYE_HEIGHT, 0.0)


func _ready() -> void:
	if camera == null:
		setup(global_position)
	camera.make_current()


func setup(spawn_feet: Vector3, radius: float = 180.0) -> void:
	_planet_radius = maxf(radius, 9.0)
	if camera == null:
		_make_rig()
	teleport(spawn_feet)


func _make_rig() -> void:
	motion_mode = CharacterBody3D.MOTION_MODE_GROUNDED
	collision_layer = 2
	collision_mask = 1
	floor_block_on_wall = true
	floor_stop_on_slope = true
	floor_constant_speed = true
	floor_max_angle = deg_to_rad(51.0)
	floor_snap_length = 0.38
	safe_margin = 0.012
	max_slides = 8

	var collider := CollisionShape3D.new()
	collider.name = "Capsule"
	var capsule := CapsuleShape3D.new()
	capsule.radius = BODY_RADIUS
	capsule.height = BODY_HEIGHT
	collider.shape = capsule
	collider.position.y = BODY_HEIGHT * 0.5
	add_child(collider)

	camera = Camera3D.new()
	camera.name = "Eyes"
	# Sample the interpolated body once per render frame; mouse aim stays live.
	# The camera's own interpolation would otherwise add an input frame of lag.
	camera.top_level = true
	camera.physics_interpolation_mode = Node.PHYSICS_INTERPOLATION_MODE_OFF
	camera.fov = view_fov
	camera.near = 0.045
	camera.far = 1800.0
	add_child(camera)

	headlamp = SpotLight3D.new()
	headlamp.name = "Headlamp"
	headlamp.position = Vector3(0.11, -0.065, -0.055)
	headlamp.light_color = Color(1.0, 0.91, 0.77)
	headlamp.spot_range = 34.0
	headlamp.spot_angle = 36.0
	headlamp.spot_angle_attenuation = 1.75
	headlamp.spot_attenuation = 1.25
	headlamp.shadow_enabled = true
	headlamp.shadow_bias = 0.038
	headlamp.shadow_normal_bias = 0.7
	camera.add_child(headlamp)
	set_lamp(_lamp_on, _lamp_brightness)


func get_feet() -> Vector3:
	return global_position if is_inside_tree() else position


func set_paused(value: bool) -> void:
	# Root owns mouse capture and menu navigation. Keep air momentum on pause.
	if _paused != value:
		_jump_buffer = 0.0
		_jump_held = _strength(&"jump") > 0.5
	_paused = value


func set_lamp(enabled: bool, brightness: float = 1.0) -> void:
	_lamp_on = enabled
	_lamp_brightness = clampf(brightness, 0.0, 3.0)
	if headlamp != null:
		headlamp.visible = _lamp_on
		headlamp.light_energy = 4.0 * _lamp_brightness


func teleport(feet: Vector3, facing: Vector3 = Vector3.FORWARD) -> void:
	if not feet.is_finite():
		return
	_frame_up = _wanted_up(feet)
	up_direction = _frame_up
	_facing = _tangent(facing, _frame_up)
	_pitch = 0.0
	var pose := Transform3D(_basis(), feet)
	if is_inside_tree():
		global_transform = pose
		reset_physics_interpolation()
	else:
		transform = pose
	velocity = Vector3.ZERO
	_skip_floor = true
	_grounded = false
	ground_speed = 0.0
	landing_speed = 0.0
	is_sprinting = false
	_jump_buffer = 0.0
	_coyote = 0.0
	_jump_held = _strength(&"jump") > 0.5
	_bob_phase = 0.0
	_bob_weight = 0.0
	_sprint_weight = 0.0
	_strafe = 0.0
	_roll = 0.0
	_mouse_sway = 0.0
	_land_kick = 0.0
	_eye_offset = Vector3(0.0, EYE_HEIGHT, 0.0)
	if camera != null:
		camera.fov = view_fov
		_apply_eye_transform()


func set_view(facing: Vector3, pitch_degrees: float = 0.0) -> void:
	# Also useful for a curated starting shot. Pitch is positive when looking up.
	_facing = _tangent(facing, _frame_up)
	_pitch = clampf(deg_to_rad(pitch_degrees), -MAX_PITCH, MAX_PITCH)
	if camera != null:
		_apply_eye_transform(true)


func _input(event: InputEvent) -> void:
	if _paused or camera == null or Input.mouse_mode != Input.MOUSE_MODE_CAPTURED:
		return
	if event is InputEventMouseMotion:
		# Prefer raw screen-relative deltas over resolution-stretched deltas.
		var delta: Vector2 = event.screen_relative
		if not delta.is_finite():
			return
		_facing = _facing.rotated(_frame_up, -delta.x * mouse_sensitivity).normalized()
		_pitch = clampf(_pitch - delta.y * mouse_sensitivity, -MAX_PITCH, MAX_PITCH)
		_mouse_sway = clampf(_mouse_sway - delta.x * 0.00028, -0.037, 0.037)
		_apply_eye_transform(true)


func _physics_process(delta: float) -> void:
	if _paused or camera == null or delta <= 0.0:
		return
	var feet := get_feet()
	var grounded_before: bool = not _skip_floor and is_on_floor()
	_skip_floor = false

	# Parallel-transport the tangent direction; no Euler singularity at either pole.
	var goal_up := _wanted_up(feet)
	if goal_up.dot(_frame_up) < 0.9999999:
		var frame_turn := _swing(_frame_up, goal_up, delta)
		_frame_up = (frame_turn * _frame_up).normalized()
		_facing = _tangent(frame_turn * _facing, _frame_up)
		if grounded_before:
			velocity = frame_turn * velocity
	var axes := _basis()
	global_basis = axes
	up_direction = _frame_up

	var input := Vector2(
		_strength(&"move_right") - _strength(&"move_left"),
		_strength(&"move_forward") - _strength(&"move_back")
	).limit_length()
	var has_motion: bool = input.length_squared() > 0.0004
	_strafe = input.x
	var sprint_pressed: bool = _strength(&"sprint") > 0.5 and input.y > 0.15
	var target_speed := sprint_speed if sprint_pressed else walk_speed
	var desired_motion: Vector3 = (axes.x * input.x - axes.z * input.y) * target_speed
	var side := velocity.slide(_frame_up)
	var accel := 32.0 if grounded_before else 8.2
	if not has_motion:
		accel = 42.0 if grounded_before else 1.8
	side = side.move_toward(desired_motion, accel * delta)

	_coyote = COYOTE_WINDOW if grounded_before else maxf(0.0, _coyote - delta)
	_jump_buffer = maxf(0.0, _jump_buffer - delta)
	var jump_pressed: bool = _strength(&"jump") > 0.5
	if jump_pressed and not _jump_held:
		_jump_buffer = JUMP_BUFFER
	_jump_held = jump_pressed
	var pull := _gravity_at(feet)
	var climb := velocity.dot(_frame_up)
	var taking_off := _jump_buffer > 0.0 and _coyote > 0.0
	if taking_off:
		_coyote = 0.0
		_jump_buffer = 0.0
		climb = sqrt(2.0 * pull * 1.22)
	elif grounded_before:
		climb = -0.65
	else:
		if not jump_pressed and climb > 3.7:
			climb = move_toward(climb, 3.7, 27.0 * delta)
		climb = maxf(climb - pull * delta, -MAX_FALL_SPEED)
	velocity = side + _frame_up * climb
	move_and_slide()

	_grounded = is_on_floor()
	ground_speed = get_real_velocity().slide(_frame_up).length() if _grounded else 0.0
	is_sprinting = sprint_pressed and _grounded and ground_speed > walk_speed * 1.035
	landing_speed = maxf(0.0, -climb) if not grounded_before and _grounded else 0.0
	if landing_speed > 2.4:
		_land_kick = -minf(0.13, (landing_speed - 2.0) * 0.009)
		landed.emit(landing_speed)
	if _grounded and ground_speed > 0.65:
		var prior := int(floor(_bob_phase / PI))
		var step_length := 1.72 if not is_sprinting else 2.17
		_bob_phase += (ground_speed * delta / step_length) * PI
		if int(floor(_bob_phase / PI)) > prior:
			footstep.emit(is_sprinting)
		_bob_phase = fposmod(_bob_phase, TAU)
	_apply_eye_transform()


func _process(delta: float) -> void:
	if _paused or camera == null:
		return
	var rate := minf(delta, 0.1)
	_breath_phase = fposmod(_breath_phase + rate * 1.65, TAU)
	var weight := clampf(ground_speed / walk_speed, 0.0, 1.0) if _grounded else 0.0
	_bob_weight = lerpf(_bob_weight, weight, 1.0 - exp(-10.0 * rate))
	_sprint_weight = lerpf(_sprint_weight, 1.0 if is_sprinting else 0.0, 1.0 - exp(-6.8 * rate))
	_roll = lerpf(_roll, -_strafe * _bob_weight * 0.023, 1.0 - exp(-8.0 * rate))
	_mouse_sway *= exp(-15.0 * rate)
	_land_kick *= exp(-13.0 * rate)

	var sway_width := lerpf(0.025, 0.044, _sprint_weight)
	var gait_height := lerpf(0.036, 0.058, _sprint_weight)
	var sway := sin(_bob_phase) * sway_width * _bob_weight
	var bounce := -sin(_bob_phase) * sin(_bob_phase) * gait_height * _bob_weight
	var breath := sin(_breath_phase) * 0.0045 * (1.0 - _bob_weight)
	_eye_offset = Vector3(sway * head_motion, EYE_HEIGHT + (bounce + breath + _land_kick) * head_motion, 0.0)
	camera.fov = view_fov + 6.0 * _sprint_weight
	_apply_eye_transform(true)


func _apply_eye_transform(render_pose: bool = false) -> void:
	var pose: Transform3D = transform
	if is_inside_tree():
		pose = get_global_transform_interpolated() if render_pose else global_transform
	var up: Vector3 = pose.basis.y.normalized()
	var facing := _tangent(_facing, up)
	var eye_axes := Basis(facing.cross(up), up, -facing)
	var sway := _roll + _mouse_sway + sin(_bob_phase) * _bob_weight * 0.008
	var eye_pose := Transform3D(eye_axes * Basis.from_euler(Vector3(_pitch, 0.0, sway * head_motion)), pose * _eye_offset)
	if is_inside_tree():
		camera.global_transform = eye_pose
	else:
		camera.transform = eye_pose


func _in_shaft(feet: Vector3) -> bool:
	return feet.y >= 0.0 and feet.y < _planet_radius - 2.0 and feet.x * feet.x + feet.z * feet.z < SHAFT_RADIUS * SHAFT_RADIUS


func _wanted_up(feet: Vector3) -> Vector3:
	if _in_shaft(feet):
		return Vector3.UP
	if feet.length_squared() < 0.0001:
		return _frame_up
	return feet.normalized()


func _gravity_at(feet: Vector3) -> float:
	if _in_shaft(feet):
		var depth := 1.0 - clampf(feet.y / _planet_radius, 0.0, 1.0)
		return gravity_strength * lerpf(1.0, 0.68, smoothstep(0.25, 1.0, depth))
	var radius_fraction := _planet_radius / maxf(_planet_radius, feet.length())
	return maxf(gravity_strength * radius_fraction * radius_fraction, 2.2)


func _basis() -> Basis:
	return Basis(_facing.cross(_frame_up).normalized(), _frame_up, -_facing).orthonormalized()


static func _tangent(vector: Vector3, normal: Vector3) -> Vector3:
	var tangent := vector.slide(normal) if vector.is_finite() else Vector3.ZERO
	if tangent.length_squared() < 0.000001:
		var stable := Vector3.FORWARD if absf(normal.dot(Vector3.FORWARD)) < 0.85 else Vector3.RIGHT
		tangent = stable.slide(normal)
	return tangent.normalized()


static func _swing(from_up: Vector3, to_up: Vector3, delta: float) -> Quaternion:
	var axis := from_up.cross(to_up)
	var align := clampf(from_up.dot(to_up), -1.0, 1.0)
	if axis.length_squared() < 0.00000001:
		axis = _tangent(Vector3.RIGHT, from_up)
	else:
		axis = axis.normalized()
	var angle := acos(align) * (1.0 - exp(-18.0 * delta))
	return Quaternion(axis, angle)


static func _strength(action: StringName) -> float:
	return Input.get_action_strength(action) if InputMap.has_action(action) else 0.0
