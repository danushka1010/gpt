extends Node3D
## Browser transport lives outside the WASM canvas in the same-origin launcher.
## The engine receives bounded gameplay records, never executable input.
const GIANT := preload("res://giant.gd")
const LOOK := ["skin","hair","eyes","hairstyle","beard","accessory","wrap"]
const SEND_STEP := 0.085

signal linked(on: bool)
signal enter_requested
signal friend_entered
signal remote_eaten(id: int)
signal remote_damage(id: int)
signal remote_tree(at: Vector3, direction: Vector3)

var _bridge: JavaScriptObject
var _linked := false
var _guest := false
var _puppet: Node3D
var _name: Label3D
var _buffer := 0.0
var _last_look := ""
var _target_position := Vector3.ZERO
var _target_yaw := 0.0
var _target_scale := 1.0
var _stride := 0.0
var _time := 0.0
var _remote_active := false
var _last_local: Dictionary = {}
var _modal_holds_3d := false

func _ready() -> void:
	if OS.has_feature("web"):
		var web_window := JavaScriptBridge.get_interface("window")
		if web_window != null:
			var container: Variant = web_window.parent
			if container is JavaScriptObject:
				var value: Variant = container.GiantsNet
				if value is JavaScriptObject:
					_bridge = value
					print("GIANTS_LOBBY_BRIDGE_READY")
	set_process(_bridge != null)

func open_panel() -> bool:
	if _bridge == null:
		return false
	_bridge.show()
	return true

func is_linked() -> bool:
	return _linked

func is_guest() -> bool:
	return _guest

func shared_world_seed() -> int:
	if not _linked or _bridge == null or _bridge.worldSeed == null:
		return 0
	var seed: Variant = _bridge.worldSeed()
	return clampi(int(seed),0,2147483647) if seed is int or seed is float else 0

func send_pose(pos: Vector3, rotation_y: float, size: float, speed: float, active: bool, appearance: Dictionary) -> void:
	if _bridge == null:
		return
	var look: Array = []
	for key: String in LOOK:
		look.append(appearance.get(key, 0))
	_last_local = {"k":"pose", "p":_pack(pos), "y":wrapf(rotation_y,-PI,PI), "g":size, "s":speed, "a":active, "l":look}

func publish_eaten(id: int) -> void:
	if id >= 0:
		_send({"k":"eat","id":id})

func publish_damage(id: int) -> void:
	if id >= 0:
		_send({"k":"damage","id":id})

func publish_tree(at: Vector3, direction: Vector3) -> void:
	if at.is_finite() and direction.is_finite():
		_send({"k":"tree","p":_pack(at),"d":_pack(direction.normalized())})

func publish_history(consumed: Array, wrecked: Array) -> void:
	_send({"k":"sync","p":consumed.slice(0,512),"d":wrecked.slice(0,1024)})

func _pack(v: Vector3) -> Array:
	return [snappedf(v.x,.01),snappedf(v.y,.01),snappedf(v.z,.01)]

func _vec(v: Array) -> Vector3:
	return Vector3(float(v[0]),float(v[1]),float(v[2]))

func _send(data: Dictionary) -> void:
	if _linked and _bridge != null:
		_bridge.send(JSON.stringify(data))

func _process(dt0: float) -> void:
	var dt := minf(dt0,0.1)
	_buffer += dt0
	if _buffer > SEND_STEP:
		_buffer = fmod(_buffer,SEND_STEP)
		# The browser dialog is native HTML. While it is open, suspend only
		# the heavy 3D viewport; events, UI, and the lobby keep running.
		var modal_now := bool(_bridge.modalOpen()) if _bridge.modalOpen != null else false
		if modal_now != _modal_holds_3d:
			_modal_holds_3d = modal_now
			get_viewport().disable_3d = modal_now
		var incoming: Variant = _bridge.take()
		if incoming is String and incoming.length() < 85000:
			var events: Variant = JSON.parse_string(incoming)
			if events is Array:
				for event: Variant in events:
					if event is Dictionary:
						_dispatch(event)
		if not _last_local.is_empty():
			_send(_last_local)
	if _puppet == null or not _remote_active:
		return
	_time += dt
	var amount := 1.0 - exp(-15.0*dt)
	if _puppet.position.distance_squared_to(_target_position) > 900.0:
		_puppet.position = _target_position
	else:
		_puppet.position = _puppet.position.lerp(_target_position, amount)
	_puppet.rotation.y = lerp_angle(_puppet.rotation.y,_target_yaw,amount)
	_puppet.scale = _puppet.scale.lerp(Vector3.ONE*_target_scale,amount)
	_puppet.update_pose(dt,_stride/_target_scale,_time)

func _exit_tree() -> void:
	if _modal_holds_3d:
		get_viewport().disable_3d = false

func _dispatch(event: Dictionary) -> void:
	match event.get("k"):
		"link":
			_linked = bool(event.get("on"))
			_guest = _linked and event.get("role") == "guest"
			if not _linked:
				_remote_active = false
				if _puppet != null:
					_puppet.hide()
			linked.emit(_linked)
		"start":
			enter_requested.emit()
		"friend-start":
			friend_entered.emit()
		"pose":
			if _linked:
				_update_remote(event)
		"eat":
			var idx := int(event.get("id",-1))
			if idx >= 0:
				remote_eaten.emit(idx)
				if _puppet != null and _puppet.has_method("begin_bite"):
					_puppet.begin_bite()
		"damage":
			var idx := int(event.get("id",-1))
			if idx >= 0:
				remote_damage.emit(idx)
		"tree":
			var pos: Array = event.get("p",[])
			var dir: Array = event.get("d",[])
			if pos.size()==3 and dir.size()==3:
				remote_tree.emit(_vec(pos),_vec(dir))
		"sync":
			for id: Variant in event.get("p",[]):
				remote_eaten.emit(int(id))
			for id: Variant in event.get("d",[]):
				remote_damage.emit(int(id))

func _update_remote(event: Dictionary) -> void:
	var packet: Array = event.get("p",[])
	var choices: Array = event.get("l",[])
	if packet.size()!=3 or choices.size()!=7:
		return
	_target_position = _vec(packet)
	if not _target_position.is_finite() or _target_position.length_squared() > 630000:
		return
	_target_yaw = clampf(float(event.get("y",0.0)),-PI,PI)
	_target_scale = clampf(float(event.get("g",1.0)),1.0,2.0)
	_stride = clampf(float(event.get("s",0.0)),0.0,10.0)
	var next_active := bool(event.get("a", false))
	if next_active and _puppet == null:
		_puppet = GIANT.new()
		_puppet.name = "SecondGiant"
		print("GIANTS_LOBBY_REMOTE_VISIBLE")
		add_child(_puppet)
		_name = Label3D.new()
		_name.name = "CompanionName"
		_name.text = "Друг"
		_name.billboard = BaseMaterial3D.BILLBOARD_ENABLED
		_name.modulate = Color("#f3d194")
		_name.outline_modulate = Color("#21190f")
		_name.font_size = 42
		_name.outline_size = 10
		_name.pixel_size = 0.012
		_name.position.y = 10.5
		_puppet.add_child(_name)
	if _puppet == null:
		return
	var signature := JSON.stringify(choices)
	if signature != _last_look:
		_last_look = signature
		var appearance := {}
		for i: int in range(LOOK.size()):
			appearance[LOOK[i]] = choices[i] if i<3 else int(choices[i])
		_puppet.set_appearance(appearance)
	if next_active and not _remote_active:
		_puppet.position = _target_position
		_puppet.rotation.y = _target_yaw
		_puppet.scale = Vector3.ONE*_target_scale
	_remote_active = next_active
	_puppet.visible = _remote_active
