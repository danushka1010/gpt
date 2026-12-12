extends Node3D

const WORLD := preload("res://world.gd")
const GIANT := preload("res://giant.gd")
const CONTROLLER := preload("res://controller.gd")
const INTERFACE := preload("res://interface.gd")
const SOUND := preload("res://soundscape.gd")
const IMPACTS := preload("res://impact_fx.gd")
const MOTES := preload("res://classic_motes.gd")
const LOBBY := preload("res://lobby.gd")
const CITY := preload("res://city.gd")
const SAVE := "user://giant_profile_v2.json"
const SAVE_TMP := "user://giant_profile_v2.tmp"
const OLD_HTML_KEY := "stone_cradle:v1"
const DEFAULT_APPEARANCE := {"skin": "#bc805d", "hair": "#563126", "eyes": "#63a999", "hairstyle": 1, "beard": 2, "accessory": 0, "wrap": 0}
const PALETTES := {
	"skin": ["#e5b294", "#bc805d", "#a96747", "#77472e", "#563827"],
	"hair": ["#231d1c", "#563126", "#9b4a29", "#a88750", "#aeb0ae"],
	"eyes": ["#63a999", "#6293b3", "#888d58", "#95612f", "#705a92"],
}

var world: Node3D
var hero: Node3D
var controller: Node3D
var panel: CanvasLayer
var sound: Node
var impact: Node3D
var city: Node3D
var lobby: Node3D
var active_mode := "title"
var appearance: Dictionary = DEFAULT_APPEARANCE.duplicate(true)
var sound_enabled := true
var trees := 0
var people := 0
var scale_now := 1.0
var scale_goal := 1.0
var action_cooldown := 0.0
var ui_time := 0.0
var near_cave := true
var forest := false
var preview_item := -1
var save_delay := -1.0
var view_initialized := false
var economy_graphics := false
var portrait_light: Node3D
var cave_motes: Node3D
var last_news := ""
var city_status: Dictionary = {}
var solo_world_seed := 0
var current_world_seed := 0
var end_of_stun := 0.0
var stun_latched := false

func _ready() -> void:
	read_profile()
	var new_seed := solo_world_seed == 0
	if new_seed:
		solo_world_seed = _fresh_seed()
	scale_goal = _size_for(people)
	scale_now = scale_goal
	_install_world(solo_world_seed)

	hero = GIANT.new()
	hero.name = "CavePerson"
	add_child(hero)
	hero.scale = Vector3.ONE * scale_now
	hero.set_appearance(appearance.duplicate())
	_create_portrait_light()
	cave_motes = MOTES.new()
	cave_motes.name = "CaveDrift"
	add_child(cave_motes)
	controller = CONTROLLER.new()
	controller.name = "GiantController"
	add_child(controller)
	controller.setup(world, hero)
	controller.request_editor.connect(_open_near_editor)
	controller.request_pause.connect(_toggle_pause)
	controller.trees_felled.connect(_on_trees_felled)

	sound = SOUND.new()
	sound.name = "ForestAndCaveAudio"
	add_child(sound)
	sound.set_enabled(false)
	impact = IMPACTS.new()
	impact.name = "TreeImpactEffects"
	add_child(impact)
	if impact.has_method("set_ground_sampler"):
		impact.set_ground_sampler(Callable(world, "height_at"))
	lobby = LOBBY.new()
	lobby.name = "BrowserLobby"
	add_child(lobby)
	lobby.linked.connect(_lobby_changed)
	lobby.enter_requested.connect(_lobby_enter)
	lobby.friend_entered.connect(func(): panel.notify("Друг вошёл в лес") if active_mode == "play" else null)
	lobby.remote_eaten.connect(_remote_eaten)
	lobby.remote_damage.connect(_remote_damage)
	lobby.remote_tree.connect(_remote_tree)
	if city != null and city.has_signal("city_damage"):
		city.connect("city_damage", latch_local_damage)
	panel = INTERFACE.new()
	panel.name = "Hud"
	add_child(panel)
	panel.appearance_changed.connect(_set_appearance)
	panel.preview_changed.connect(_set_preview)
	panel.start_requested.connect(_start)
	panel.resume_requested.connect(_resume)
	panel.editor_requested.connect(_return_to_cave)
	panel.open_editor_requested.connect(_open_near_editor)
	panel.shuffle_requested.connect(_shuffle)
	_connect_optional("customize_requested", _customize)
	_connect_optional("menu_requested", _main_menu)
	_connect_optional("consume_requested", _consume)
	_connect_optional("multiplayer_requested", _open_lobby)
	_connect_optional("new_world_requested", _new_solo_world)
	_connect_optional("sound_toggled", _sound_toggled)
	_connect_optional("pause_requested", _toggle_pause)
	_connect_optional("quality_toggled", _toggle_quality)
	_connect_optional("preview_accessory", _try_accessory)
	if panel.has_signal("move_input") and controller.has_method("set_move_input"):
		panel.connect("move_input", controller.set_move_input)
	if panel.has_method("set_zoom"):
		controller.zoom_changed.connect(panel.set_zoom)
	_set_mode("title")
	_refresh_status()
	view_initialized = true
	if new_seed:
		save_profile()
	print("GIANTS_GODOT_BOOT_OK procedural_valley seed=", current_world_seed)

func _fresh_seed() -> int:
	return randi_range(1, 2147483646)

func _install_world(seed_value: int) -> void:
	current_world_seed = seed_value
	world = WORLD.new()
	world.name = "CaveAndForest"
	if "world_seed" in world:
		world.set("world_seed", seed_value)
	add_child(world)
	city = CITY.new()
	city.name = "TownsAndNews"
	add_child(city)
	city.setup(world)

func _switch_world(seed_value: int) -> void:
	if seed_value <= 0 or seed_value == current_world_seed:
		return
	if controller != null:
		controller.set_physics_process(false)
	if city != null:
		remove_child(city)
		city.queue_free()
	if world != null:
		remove_child(world)
		world.queue_free()
	_install_world(seed_value)
	if city.has_signal("city_damage"):
		city.connect("city_damage", latch_local_damage)
	if impact != null and impact.has_method("set_ground_sampler"):
		impact.set_ground_sampler(Callable(world, "height_at"))
		impact.clear()
	if controller != null:
		controller.setup(world, hero)
		controller.set_physics_process(true)
	trees = 0
	city_status.clear()
	last_news = ""
	near_cave = true
	forest = false
	stun_latched = false
	end_of_stun = 0.0
	_set_mode("title")
	_refresh_status()

func _new_solo_world() -> void:
	if active_mode != "title":
		return
	if lobby.is_linked():
		panel.notify("Чтобы создать новую карту, сначала покинь лобби")
		return
	var previous := solo_world_seed
	solo_world_seed = _fresh_seed()
	if solo_world_seed == previous:
		solo_world_seed = solo_world_seed % 2147483646 + 1
	_switch_world(solo_world_seed)
	save_profile()
	panel.notify("Новый мир готов. Облик и рост сохранены.")

func _connect_optional(sig: String, target: Callable) -> void:
	if panel.has_signal(sig):
		panel.connect(sig, target)

func _create_portrait_light() -> void:
	portrait_light = Node3D.new()
	portrait_light.name = "PortraitKeyAndRim"
	add_child(portrait_light)
	for item: Node in hero.find_children("*", "MeshInstance3D", true, false):
		item.layers |= 8
	var key := DirectionalLight3D.new()
	key.light_cull_mask = 8
	key.light_color = Color("#ffe1ba")
	key.light_energy = 0.94
	key.light_specular = 0.53
	key.rotation_degrees = Vector3(-29.0, -34.0, 0.0)
	portrait_light.add_child(key)
	var rim := DirectionalLight3D.new()
	rim.light_cull_mask = 8
	rim.light_color = Color("#8fd5eb")
	rim.light_energy = 0.85
	rim.light_specular = 0.4
	rim.rotation_degrees = Vector3(-23.0, 148.0, 0.0)
	portrait_light.add_child(rim)

func _process(delta: float) -> void:
	if not view_initialized:
		return
	if save_delay >= 0.0:
		save_delay -= delta
		if save_delay < 0.0:
			save_profile()
	var active := active_mode == "play"
	lobby.send_pose(hero.global_position,hero.rotation.y,hero.scale.y,controller.get_speed() if active else 0.0,active,appearance)
	if not active:
		return
	action_cooldown = maxf(action_cooldown - delta, 0.0)
	end_of_stun = maxf(end_of_stun - delta, 0.0)
	scale_now = lerpf(scale_now, scale_goal, 1.0 - exp(-1.10 * minf(delta, 0.10)))
	var player_at: Vector3 = controller.get_hero_position()
	if world.has_method("update_stream"):
		world.update_stream(player_at)
	var cave_fit := 2.0
	if absf(player_at.x) < 14.0 and player_at.z > -15.0 and player_at.z < 20.0:
		var openness := maxf(smoothstep(7.5,13.5,absf(player_at.x)),smoothstep(8.5,18.5,player_at.z))
		openness = maxf(openness,smoothstep(8.5,14.5,-player_at.z))
		cave_fit = lerpf(1.26,2.0,openness)
	hero.scale = Vector3.ONE * minf(scale_now, cave_fit)
	ui_time += delta
	if ui_time < 0.12:
		return
	ui_time = 0.0
	var pos: Vector3 = controller.get_hero_position()
	var home: Vector3 = world.editor_origin
	near_cave = Vector2(pos.x - home.x, pos.z - home.z).length() < 6.2
	forest = pos.z > 12.5 or absf(pos.x) > 13.0
	var speed: float = float(controller.get_speed()) if controller.has_method("get_speed") else 0.0
	if city != null:
		city.update_giant(pos, scale_now, speed > 0.55)
		city_status = city.get_status()
	var report := String(city_status.get("news", ""))
	if report != last_news:
		last_news = report
		if not report.is_empty() and not panel.has_method("set_city_status"):
			panel.notify(report)
	var stunned := bool(city_status.get("stunned", false))
	if stunned and not stun_latched:
		stun_latched = true
		end_of_stun = 0.85
		if controller.has_method("set_movement_multiplier"):
			controller.set_movement_multiplier(0.54)
		panel.notify("Великан оглушён на мгновение")
	elif not stunned and end_of_stun < 0.5:
		stun_latched = false
		if controller.has_method("set_movement_multiplier"):
			controller.set_movement_multiplier(1.0)
	if city_status.has("zone"):
		forest = not String(city_status["zone"]).to_lower().contains("пещер")
	cave_motes.set_active(not forest and not economy_graphics)
	sound.set_context(forest, speed)
	_refresh_status()

func _size_for(count: int) -> float:
	return 1.0 + (1.0 - exp(-float(count) * 0.073))

func _consume() -> void:
	if active_mode != "play" or city == null or action_cooldown > 0.0:
		return
	action_cooldown = 0.40
	var head: Vector3 = controller.get_hero_position()
	var direction := hero.global_transform.basis.z
	if controller.has_method("get_view_direction"):
		direction = controller.get_view_direction()
	direction.y = 0.0
	if not city.try_consume(head, direction.normalized(), 5.15 * scale_now):
		panel.notify("Подойди ближе к жителю и повернись к нему")
		return
	action_cooldown = 1.05
	if hero.has_method("begin_bite"):
		hero.begin_bite()
	var idx: Variant = city.get("last_consumed_id")
	if idx is int:
		lobby.publish_eaten(idx)
	people += 1
	scale_goal = _size_for(people)
	sound.play_pickup()
	panel.notify("Великан растёт · %.1f м" % (scale_goal * 9.0))
	save_profile()

func _on_trees_felled(count: int) -> void:
	if count <= 0:
		return
	trees += count
	sound.tree_fell(count)
	var dir := hero.global_transform.basis.z.normalized()
	var hit_at := hero.global_position + Vector3(dir.x, 0, dir.z) * 1.6
	var exact: Variant = world.get("last_hit_position")
	if exact is Vector3 and exact.is_finite():
		hit_at = exact
	impact.trigger(hit_at, dir, count)
	lobby.publish_tree(hit_at, dir)
	_refresh_status()

func _open_lobby() -> void:
	if not lobby.open_panel():
		panel.notify("Сетевое лобби доступно по ссылке на GitHub Pages")

func _lobby_changed(on: bool) -> void:
	if not on:
		return
	var shared: int = lobby.shared_world_seed()
	if shared != 0:
		_switch_world(shared)
	if city != null and city.has_method("export_consumed") and city.has_method("export_damage"):
		lobby.publish_history(Array(city.export_consumed()),Array(city.export_damage()))

func _lobby_enter() -> void:
	if active_mode == "pause":
		_resume()
	elif active_mode != "play":
		_start()
		if lobby.is_guest():
			controller.spawn_companion_side()

func _remote_eaten(id: int) -> void:
	if city != null and city.has_method("apply_remote_consume"):
		city.apply_remote_consume(id)

func _remote_damage(id: int) -> void:
	if city != null and city.has_method("apply_remote_damage"):
		city.apply_remote_damage(id)

func latch_local_damage(id: int) -> void:
	lobby.publish_damage(id)

func _remote_tree(at: Vector3, direction: Vector3) -> void:
	if direction.length_squared() < 0.1:
		return
	var d := Vector3(direction.x,0,direction.z).normalized()
	if world.has_method("apply_remote_tree"):
		var remote_hit: int = world.apply_remote_tree(at,d)
		if remote_hit > 0:
			trees += remote_hit
			if at.distance_squared_to(controller.get_hero_position()) < 650.0:
				sound.tree_fell(remote_hit)
				impact.trigger(at,d,remote_hit)
		return
	var count: int = world.knock_trees(at-d*.31,at+d*.31,d*6.0)
	if count > 0:
		trees += count
		sound.tree_fell(count)
		impact.trigger(at,d,count)

func _start() -> void:
	var shared: int = lobby.shared_world_seed()
	_switch_world(shared if shared != 0 else solo_world_seed)
	preview_item = -1
	_apply_look()
	_set_mode("play")
	near_cave = true
	forest = false
	_refresh_status()
	sound.set_enabled(sound_enabled)

func _resume() -> void:
	_set_mode("play")
	sound.set_enabled(sound_enabled)

func _toggle_pause() -> void:
	if active_mode == "play":
		_set_mode("pause")
	elif active_mode == "pause":
		_resume()

func _customize() -> void:
	if active_mode != "play":
		_set_mode("editor")
		sound.set_enabled(sound_enabled)

func _main_menu() -> void:
	preview_item = -1
	_apply_look()
	_set_mode("title")
	save_profile()

func _return_to_cave() -> void:
	if active_mode == "editor":
		return
	near_cave = true
	forest = false
	preview_item = -1
	_apply_look()
	if impact.has_method("clear"):
		impact.clear()
	_set_mode("editor")
	_refresh_status()
	save_profile()

func _open_near_editor() -> void:
	var h: Vector3 = world.editor_origin
	var p: Vector3 = controller.get_hero_position()
	if active_mode == "play" and Vector2(p.x - h.x, p.z - h.z).length() <= 6.3:
		_return_to_cave()

func _set_mode(mode: String) -> void:
	var last_mode := active_mode
	active_mode = mode
	var showcase := mode == "title" or mode == "editor"
	hero.scale = Vector3.ONE * (1.0 if showcase else scale_now)
	portrait_light.visible = showcase
	cave_motes.set_active(showcase and not economy_graphics)
	controller.set_mode("editor" if showcase else mode)
	if showcase:
		controller.set_preview(false, false)
		controller.set_framing(0.61 if mode == "title" else 0.493, 0.50)
		if world.has_method("update_stream"):
			world.update_stream(world.editor_origin)
	if city != null:
		city.visible = not showcase
	if controller.has_method("set_movement_multiplier") and (mode != "play" or last_mode != "pause"):
		controller.set_movement_multiplier(1.0)
	if city != null and city.has_method("set_active"):
		city.set_active(mode == "play")
	if city != null and city.has_method("set_sound_enabled"):
		city.set_sound_enabled(sound_enabled and mode == "play")
	panel.set_mode(mode)
	if mode != "play":
		sound.set_context(false if showcase else forest, 0.0)
	_refresh_profile()

func _set_preview(close: bool, walking: bool) -> void:
	if active_mode == "editor":
		controller.set_preview(close, walking)

func _set_appearance(key: String, value: Variant) -> void:
	if active_mode != "editor":
		return
	if PALETTES.has(key):
		var color := _checked_hex(value)
		if color.is_empty():
			return
		appearance[key] = color
	elif key in ["hairstyle", "beard", "accessory", "wrap"]:
		appearance[key] = clampi(int(value), 0, 3)
		if key == "accessory":
			preview_item = -1
	else:
		return
	_apply_look()
	save_delay = 0.33

func _try_accessory(id: int) -> void:
	if active_mode != "editor":
		return
	preview_item = clampi(id, -1, 3)
	_apply_look()

func _shuffle() -> void:
	if active_mode != "editor":
		return
	for key: String in PALETTES:
		appearance[key] = PALETTES[key].pick_random()
	for key: String in ["hairstyle", "beard"]:
		appearance[key] = (int(appearance[key]) + randi_range(1, 3)) % 4
	_apply_look()
	_refresh_profile()
	save_profile()

func _apply_look() -> void:
	var look: Dictionary = appearance.duplicate()
	if preview_item != -1:
		look["accessory"] = preview_item
	hero.set_appearance(look)

func _refresh_profile() -> void:
	panel.set_profile({"appearance": appearance.duplicate(), "sound": sound_enabled})

func _refresh_status() -> void:
	var status: Dictionary = city_status.duplicate()
	if String(status.get("zone", "")).is_empty():
		status["zone"] = "ЛЕСНАЯ ЧАША" if forest else "ПЕЩЕРА"
	if panel.has_method("set_city_status"):
		panel.set_city_status(status, scale_now, people, trees, near_cave)
	if panel.has_method("show_route"):
		var label := String(status.get("route_label",""))
		var route: Variant = status.get("route_target")
		if label.is_empty() or not route is Vector3 or not route.is_finite():
			panel.show_route("",0.0,0.0)
		else:
			var here: Vector3 = controller.get_hero_position()
			var diff: Vector3 = route - here
			diff.y = 0.0
			var forward: Vector3 = controller.get_view_direction()
			var right := Vector3(-forward.z,0,forward.x)
			panel.show_route(label,diff.length(),atan2(diff.dot(right),diff.dot(forward)))

func _unhandled_key_input(event: InputEvent) -> void:
	if not event is InputEventKey or not event.pressed or event.echo or not view_initialized:
		return
	var code: Key = event.physical_keycode if event.physical_keycode != 0 else event.keycode
	if code == KEY_F and active_mode == "play":
		_consume()
		get_viewport().set_input_as_handled()
	elif code == KEY_ESCAPE and active_mode == "editor":
		_main_menu()
		get_viewport().set_input_as_handled()
	elif code == KEY_F1:
		_toggle_quality()
		get_viewport().set_input_as_handled()
	elif code == KEY_F11:
		var fullscreen := DisplayServer.window_get_mode() == DisplayServer.WINDOW_MODE_FULLSCREEN
		DisplayServer.window_set_mode(DisplayServer.WINDOW_MODE_WINDOWED if fullscreen else DisplayServer.WINDOW_MODE_FULLSCREEN)
		get_viewport().set_input_as_handled()

func _toggle_quality() -> void:
	economy_graphics = not economy_graphics
	cave_motes.set_active(active_mode != "pause" and (active_mode != "play" or not forest) and not economy_graphics)
	get_viewport().scaling_3d_scale = 0.74 if economy_graphics else 1.0
	panel.notify("Графика: выше плавность" if economy_graphics else "Графика: полное разрешение")

func _sound_toggled(enabled: bool) -> void:
	sound_enabled = enabled
	sound.set_enabled(enabled)
	if city != null and city.has_method("set_sound_enabled"):
		city.set_sound_enabled(enabled)
	_refresh_profile()
	save_profile()

func _checked_hex(value: Variant) -> String:
	if not value is String:
		return ""
	var hex: String = value
	if hex.length() != 7 or not hex.begins_with("#") or not hex.substr(1).is_valid_hex_number(false):
		return ""
	return hex.to_lower()

func read_profile() -> void:
	var raw: Variant = null
	if FileAccess.file_exists(SAVE):
		raw = JSON.parse_string(FileAccess.get_file_as_string(SAVE))
	elif OS.has_feature("web"):
		var old_profile: Variant = JavaScriptBridge.eval("try { localStorage.getItem('" + OLD_HTML_KEY + "'); } catch (_) { null; }")
		if old_profile is String and old_profile.length() < 20000:
			raw = JSON.parse_string(old_profile)
	if not raw is Dictionary:
		return
	var old_look: Variant = raw.get("appearance", {})
	if old_look is Dictionary:
		for key: String in PALETTES:
			var color := _checked_hex(old_look.get(key, ""))
			if not color.is_empty():
				appearance[key] = color
		for key: String in ["hairstyle", "beard", "accessory", "wrap"]:
			var n: Variant = old_look.get(key, appearance[key])
			if n is float or n is int:
				appearance[key] = clampi(int(n), 0, 3)
	var previous: Variant = raw.get("people", 0)
	if previous is int or previous is float:
		people = clampi(int(previous), 0, 9999)
	if raw.get("sound") is bool:
		sound_enabled = raw["sound"]
	var stored_seed: Variant = raw.get("map_seed",0)
	if stored_seed is int or stored_seed is float:
		solo_world_seed = clampi(int(stored_seed),0,2147483647)

func save_profile() -> void:
	save_delay = -1.0
	var file := FileAccess.open(SAVE_TMP, FileAccess.WRITE)
	if file == null:
		return
	file.store_string(JSON.stringify({"appearance": appearance, "sound": sound_enabled, "people": people, "map_seed": solo_world_seed}))
	file.close()
	DirAccess.rename_absolute(ProjectSettings.globalize_path(SAVE_TMP), ProjectSettings.globalize_path(SAVE))

func _notification(what: int) -> void:
	if (what == NOTIFICATION_WM_CLOSE_REQUEST or what == NOTIFICATION_APPLICATION_PAUSED) and view_initialized and save_delay >= 0.0:
		save_profile()
