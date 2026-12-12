class_name GiantController
extends Node3D
## Authoritative motion uses a short swept segment per tick. Rendering uses a
## one-tick interpolated pose, so camera and giant stay in sync at any refresh.

signal request_editor
signal request_pause
signal trees_felled(count: int)
signal zoom_changed(distance: float)

const WALK := 5.15
const RUN := 8.60
const EDITOR_RADIUS := 6.2
const DEFAULT_ZOOM := 16.5
const MIN_ZOOM := 5.35
const MAX_ZOOM := 41.0
const FULL_DISTANCE := 14.5
const FACE_DISTANCE := 5.65
const EDITOR_CENTER := 4.66
const FACE_CENTER := 7.98

var camera: Camera3D
var mode := "editor"
var _world: Node3D
var _hero: Node3D
var _camera_test := false
var _position := Vector3.ZERO
var _last_position := Vector3.ZERO
var _speed := 0.0
var _velocity := Vector3.ZERO
var _heading := 0.0
var _last_heading := 0.0
var _gait_time := 0.0
var _stride_speed := 0.0
var _walk_preview := false
var _play_zoom := DEFAULT_ZOOM
var _editor_zoom := FULL_DISTANCE
var _framing := Vector2(0.48, 0.5)
var _yaw := 0.0
var _pitch := 0.05
var _wanted_yaw := 0.0
var _wanted_pitch := 0.05
var _radius := FULL_DISTANCE
var _distance := FULL_DISTANCE
var _aim_height := EDITOR_CENTER
var _drag_button := 0
var _drag_finger := -1
var _pinch_finger := -1
var _touch_a := Vector2.ZERO
var _touch_b := Vector2.ZERO
var _active := false
var _movement_multiplier := 1.0
var _stick := Vector2.ZERO
var _stick_run := false


func setup(world: Node3D, hero: Node3D) -> void:
	_world = world
	_hero = hero
	_camera_test = _world.has_method("camera_distance")
	if camera == null:
		camera = Camera3D.new()
		camera.name = "OrbitCamera"
		camera.near = 0.075
		camera.far = 1450.0
		camera.keep_aspect = Camera3D.KEEP_HEIGHT
		add_child(camera)
	camera.current = true
	# We interpolate the swept position and camera together in _process.
	camera.physics_interpolation_mode = Node.PHYSICS_INTERPOLATION_MODE_OFF
	_hero.physics_interpolation_mode = Node.PHYSICS_INTERPOLATION_MODE_OFF
	_active = true
	mode = ""
	set_mode("editor")


func set_mode(next: String) -> void:
	if not _active or next == mode or not next in ["editor", "play", "pause"]:
		return
	var previous := mode
	mode = next
	_reset_drag()
	if next == "pause":
		return
	if previous == "pause" and next == "play":
		return
	var editing := next == "editor"
	_position = _world.get("editor_origin") if editing else _world.get("spawn")
	_position.y = _world.height_at(_position.x, _position.z)
	_last_position = _position
	_heading = 0.0
	_last_heading = 0.0
	_velocity = Vector3.ZERO
	_speed = 0.0
	_stride_speed = 0.0
	_walk_preview = false
	_editor_zoom = FULL_DISTANCE
	_wanted_yaw = 0.0 if editing else PI
	_wanted_pitch = 0.05 if editing else 0.24
	_hero.global_position = _position
	_hero.rotation.y = 0.0
	_update_camera(0.0, true)


func set_preview(close: bool, walk: bool) -> void:
	if mode != "editor":
		return
	_walk_preview = walk and not close
	_editor_zoom = FACE_DISTANCE if close else FULL_DISTANCE
	_wanted_yaw = 0.65 if _walk_preview else 0.0
	_wanted_pitch = 0.028 if close else 0.05


## Optional normalized location of the giant's center inside the editor UI.
func set_framing(screen_x: float, screen_y: float = 0.5) -> void:
	_framing = Vector2(clampf(screen_x, 0.18, 0.82), clampf(screen_y, 0.18, 0.82))


## On-screen joystick: positive x is right, positive y is forward.
func set_move_input(stick: Vector2, sprint: bool = false) -> void:
	_stick = stick.limit_length(1.0) if mode == "play" else Vector2.ZERO
	_stick_run = sprint and not _stick.is_zero_approx()


func spawn_companion_side() -> void:
	if mode != "play":
		return
	var alternate := _position + Vector3(3.75,0,1.1)
	if not _world.can_move(alternate.x,alternate.z):
		return
	alternate.y = _world.height_at(alternate.x,alternate.z)
	_position = alternate
	_last_position = _position
	_hero.global_position = _position
	_update_camera(0.0, true)


func get_hero_position() -> Vector3:
	return _position


func set_movement_multiplier(value: float) -> void:
	_movement_multiplier = clampf(value, 0.35, 1.0)


func get_speed() -> float:
	return _speed if mode == "play" else 0.0


## Ground-plane forward, also used by the movement keys.
func get_view_direction() -> Vector3:
	return Vector3(-sin(_yaw), 0.0, -cos(_yaw))


func get_zoom() -> float:
	return _editor_zoom if mode == "editor" else _play_zoom


func can_edit() -> bool:
	var home: Vector3 = _world.get("editor_origin")
	return Vector2(_position.x - home.x, _position.z - home.z).length_squared() < EDITOR_RADIUS * EDITOR_RADIUS


func _reset_drag() -> void:
	_stick = Vector2.ZERO
	_stick_run = false
	_drag_button = 0
	_drag_finger = -1
	_pinch_finger = -1


func _notification(what: int) -> void:
	if what == NOTIFICATION_WM_WINDOW_FOCUS_OUT:
		_reset_drag()
		_velocity = Vector3.ZERO


func _input(event: InputEvent) -> void:
	# A drag may end over a widget. Observe releases there without taking any
	# GUI events; only a press on free canvas can initiate an orbit.
	if event is InputEventMouseButton and not event.pressed and event.button_index == _drag_button:
		_drag_button = 0
	elif event is InputEventScreenTouch and not event.pressed:
		if event.index == _drag_finger:
			_drag_finger = _pinch_finger
			_touch_a = _touch_b
			_pinch_finger = -1
		elif event.index == _pinch_finger:
			_pinch_finger = -1


func _unhandled_input(event: InputEvent) -> void:
	if not _active:
		return
	if event is InputEventKey:
		if not event.pressed or event.echo:
			return
		if event.keycode == KEY_ESCAPE and mode != "editor":
			request_pause.emit()
		elif mode == "play" and (event.physical_keycode == KEY_E or event.keycode == KEY_E) and can_edit():
			request_editor.emit()
		elif mode != "pause" and event.keycode in [KEY_EQUAL, KEY_PLUS, KEY_KP_ADD]:
			_zoom_by(-1.0)
		elif mode != "pause" and event.keycode in [KEY_MINUS, KEY_KP_SUBTRACT]:
			_zoom_by(1.0)
		else:
			return
		get_viewport().set_input_as_handled()
		return
	if mode == "pause":
		return
	if event is InputEventMouseButton and event.pressed:
		match event.button_index:
			MOUSE_BUTTON_WHEEL_UP, MOUSE_BUTTON_WHEEL_DOWN:
				var clicks: float = event.factor if event.factor > 0.0 else 1.0
				_zoom_by(-clicks if event.button_index == MOUSE_BUTTON_WHEEL_UP else clicks)
			MOUSE_BUTTON_LEFT, MOUSE_BUTTON_RIGHT, MOUSE_BUTTON_MIDDLE:
				_drag_button = event.button_index
			_:
				return
	elif event is InputEventMouseMotion and _drag_button != 0 and _drag_finger < 0:
		_orbit(event.relative)
	elif event is InputEventScreenTouch and event.pressed:
		if _drag_finger == -1:
			_drag_finger = event.index
			_touch_a = event.position
		elif _pinch_finger == -1:
			_pinch_finger = event.index
			_touch_b = event.position
	elif event is InputEventScreenDrag and _drag_finger != -1:
		var before := _touch_a.distance_to(_touch_b)
		if event.index == _drag_finger:
			_touch_a = event.position
		elif event.index == _pinch_finger:
			_touch_b = event.position
		else:
			return
		if _pinch_finger < 0:
			_orbit(event.relative)
		else:
			var after := _touch_a.distance_to(_touch_b)
			if before > 5.0 and after > 5.0:
				_zoom_by(log(before / after) / 0.15)
	elif event is InputEventMagnifyGesture and event.factor > 0.0:
		_zoom_by(-log(event.factor) / 0.15)
	else:
		return
	get_viewport().set_input_as_handled()


func _zoom_by(clicks: float) -> void:
	var factor := exp(clampf(clicks, -8.0, 8.0) * 0.15)
	if mode == "editor":
		_editor_zoom = clampf(_editor_zoom * factor, 3.45, 22.5)
	else:
		_play_zoom = clampf(_play_zoom * factor, MIN_ZOOM, MAX_ZOOM)
	zoom_changed.emit(get_zoom())


func _orbit(pixels: Vector2) -> void:
	var scale := PI / maxf(390.0, get_viewport().get_visible_rect().size.y * 0.82)
	_wanted_yaw = wrapf(_wanted_yaw - pixels.x * scale, -PI, PI)
	_wanted_pitch = clampf(_wanted_pitch + pixels.y * scale, -0.16 if mode == "play" else -0.29, 1.02 if mode == "play" else 0.72)


func _physics_process(delta: float) -> void:
	if mode != "play" or not _active:
		return
	_last_position = _position
	_last_heading = _heading
	var forward := get_view_direction()
	var right := Vector3(-forward.z, 0.0, forward.x)
	var along := float(Input.is_physical_key_pressed(KEY_W) or Input.is_key_pressed(KEY_UP)) - float(Input.is_physical_key_pressed(KEY_S) or Input.is_key_pressed(KEY_DOWN))
	var across := float(Input.is_physical_key_pressed(KEY_D)) - float(Input.is_physical_key_pressed(KEY_A))
	var sprint := _stick_run or Input.is_physical_key_pressed(KEY_SHIFT) or Input.is_key_pressed(KEY_SHIFT)
	var wish := (forward * (along + _stick.y) + right * (across + _stick.x)).limit_length(1.0)
	var target_velocity := wish * (RUN if sprint else WALK) * _movement_multiplier
	var braking := wish.is_zero_approx() or _velocity.dot(wish) < 0.0
	_velocity = _velocity.move_toward(target_velocity, (35.0 if braking else 24.0) * delta)
	if not wish.is_zero_approx():
		_heading = lerp_angle(_heading, atan2(wish.x, wish.z), 1.0 - exp(-14.0 * delta))
	if _velocity.is_zero_approx():
		_speed = 0.0
		return
	var travel := _velocity * delta
	var substeps := maxi(1, ceili(travel.length() / 0.22))
	var step := travel / substeps
	for i in substeps:
		var x := _position.x + step.x
		var z := _position.z + step.z
		if _world.can_move(x, z):
			_position.x = x
			_position.z = z
		elif not is_zero_approx(step.x) and _world.can_move(x, _position.z):
			_position.x = x
		elif not is_zero_approx(step.z) and _world.can_move(_position.x, z):
			_position.z = z
	_position.y = _world.height_at(_position.x, _position.z)
	var actual := (_position - _last_position) / delta
	actual.y = 0.0
	_speed = actual.length()
	if _speed > 0.001:
		# Never feed tree hits back into motion; they belong to the scenery.
		var hits: int = _world.knock_trees(_last_position, _position, actual)
		if hits > 0:
			trees_felled.emit(hits)


func _process(delta: float) -> void:
	if not _active or mode == "pause":
		return
	var dt := minf(delta, 0.1)
	if mode == "play":
		var axis := float(Input.is_key_pressed(KEY_LEFT)) - float(Input.is_key_pressed(KEY_RIGHT))
		_wanted_yaw = wrapf(_wanted_yaw + axis * dt * 1.84, -PI, PI)
		var fraction := Engine.get_physics_interpolation_fraction()
		_hero.global_position = _last_position.lerp(_position, fraction)
		_hero.rotation.y = lerp_angle(_last_heading, _heading, fraction)
	var pose_speed := _speed if mode == "play" else (WALK if _walk_preview else 0.0)
	_stride_speed = lerpf(_stride_speed, pose_speed, 1.0 - exp(-23.0 * dt))
	_gait_time += dt
	_hero.update_pose(dt, _stride_speed / maxf(1.0, _hero.scale.y), _gait_time)
	_update_camera(dt, false)


func _update_camera(dt: float, snap: bool) -> void:
	var editor := mode == "editor"
	var orbit_weight := 1.0 if snap else 1.0 - exp(-19.0 * dt)
	var zoom_weight := 1.0 if snap else 1.0 - exp(-10.0 * dt)
	_yaw = lerp_angle(_yaw, _wanted_yaw, orbit_weight)
	_pitch = lerpf(_pitch, _wanted_pitch, orbit_weight)
	var height_scale := clampf(_hero.scale.y, 1.0, 2.0)
	var desired_radius := get_zoom() * height_scale
	_radius = lerpf(_radius, desired_radius, zoom_weight)
	var local_radius := _radius / height_scale
	var close_up := 1.0 - smoothstep(5.5, 13.7, local_radius)
	var aim := lerpf(5.0, 6.65, close_up)
	if editor:
		aim = lerpf(EDITOR_CENTER, FACE_CENTER, 1.0 - smoothstep(FACE_DISTANCE, FULL_DISTANCE, local_radius))
	aim *= height_scale
	var focus := _hero.global_position
	if snap:
		_aim_height = focus.y + aim
	else:
		_aim_height = lerpf(_aim_height, focus.y + aim, 1.0 - exp(-12.5 * dt))
	focus.y = _aim_height
	var direction := Vector3(sin(_yaw) * cos(_pitch), sin(_pitch), cos(_yaw) * cos(_pitch))
	var free := _radius
	if _camera_test:
		free = clampf(_world.camera_distance(focus, direction, _radius), 0.85, _radius)
	else:
		for i in range(1, ceili(_radius / 0.45) + 1):
			var probe := focus + direction * minf(_radius, i * 0.45)
			if _world.height_at(probe.x, probe.z) > probe.y - 0.45:
				free = maxf(0.85, i * 0.45 - 0.52)
				break
	# Pull in immediately at a wall, ease back out to the chosen distance.
	if snap or _distance >= free:
		_distance = free
	else:
		var advance := (_radius - _distance) * (1.0 - exp(-13.5 * dt))
		_distance = minf(free, _distance + advance)
	var fov := lerpf(39.8, 43.0, close_up) if editor else 50.0
	# A cave wall may limit physical travel. Widen the lens a little rather
	# than letting the camera pass through rock or cut off the giant's head.
	var compensation := minf(1.42, pow(_radius / free, 0.7))
	camera.fov = rad_to_deg(2.0 * atan(tan(deg_to_rad(fov) * 0.5) * compensation))
	var view_basis := Basis.looking_at(-direction, Vector3.UP)
	var center := _framing if editor else Vector2(0.5 - 0.14 * close_up, 0.5)
	if center != Vector2(0.5, 0.5):
		var window := get_viewport().get_visible_rect().size
		var half_y := tan(deg_to_rad(camera.fov) * 0.5)
		var half_x := half_y * window.x / maxf(1.0, window.y)
		var offset := Vector3((2.0 * center.x - 1.0) * half_x, (1.0 - 2.0 * center.y) * half_y, -1.0)
		view_basis *= Basis(Quaternion(offset.normalized(), Vector3.FORWARD))
	camera.global_transform = Transform3D(view_basis, focus + direction * _distance)
