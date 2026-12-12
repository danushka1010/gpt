extends Node3D

const WORLD := preload("res://world.gd")
const GIANT := preload("res://giant.gd")
const CONTROLLER := preload("res://controller.gd")
const INTERFACE := preload("res://interface.gd")
const SOUND := preload("res://soundscape.gd")
const IMPACTS := preload("res://impact_fx.gd")
const SAVE := "user://giant_profile_v2.json"
const SAVE_TMP := "user://giant_profile_v2.tmp"
const OLD_HTML_KEY := "stone_cradle:v1"
const PRICE := [0, 45, 90, 140]
const DEFAULT_APPEARANCE := {"skin": "#b58063", "hair": "#3a271f", "eyes": "#79908a", "hairstyle": 1, "beard": 2, "accessory": 0}
const PALETTES := {
	"skin": ["#e2ae91", "#b58063", "#a2664d", "#80513c", "#563a2d"],
	"hair": ["#231c1a", "#3a271f", "#944b31", "#ad854f", "#a9a29a"],
	"eyes": ["#79908a", "#638cab", "#808953", "#946632", "#706084"],
}

var world: Node3D
var hero: Node3D
var controller: Node3D
var panel: CanvasLayer
var sound: Node
var impact: Node3D
var active_mode := "editor"
var appearance: Dictionary = DEFAULT_APPEARANCE.duplicate(true)
var wallet := 25
var owned: Array[int] = [0]
var found: Array[String] = []
var sound_enabled := true
var trees := 0
var preview_item := -1
var ui_time := 0.0
var near_cave := true
var forest := false
var amber: Array = []
var save_delay := -1.0
var view_initialized := false
var economy_graphics := false
var portrait_light: Node3D

func _ready() -> void:
	read_profile()
	world = WORLD.new()
	world.name = "CaveAndForest"
	add_child(world)
	amber = world.amber
	# Restore only IDs from this world, then hide collected amber.
	var actual: Array[String] = []
	for pickup: Dictionary in amber:
		var id := String(pickup.get("id", ""))
		if found.has(id):
			pickup["mesh"].hide()
			actual.append(id)
	found = actual

	hero = GIANT.new()
	hero.name = "CavePerson"
	add_child(hero)
	hero.set_appearance(appearance.duplicate())
	_create_portrait_light()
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
	panel = INTERFACE.new()
	panel.name = "Hud"
	add_child(panel)
	panel.appearance_changed.connect(_set_appearance)
	panel.preview_changed.connect(_set_preview)
	panel.preview_accessory.connect(_try_accessory)
	panel.purchase_requested.connect(_purchase)
	panel.start_requested.connect(_start)
	panel.resume_requested.connect(_resume)
	panel.editor_requested.connect(_return_to_cave)
	panel.open_editor_requested.connect(_open_near_editor)
	panel.shuffle_requested.connect(_shuffle)
	if panel.has_signal("sound_toggled"):
		panel.connect("sound_toggled", _sound_toggled)
	if panel.has_signal("move_input") and controller.has_method("set_move_input"):
		panel.connect("move_input", controller.set_move_input)
	if panel.has_signal("pause_requested"):
		panel.connect("pause_requested", _toggle_pause)
	if panel.has_signal("quality_toggled"):
		panel.connect("quality_toggled", _toggle_quality)
	if panel.has_method("set_zoom"):
		controller.zoom_changed.connect(panel.set_zoom)
	if controller.has_method("set_framing"):
		controller.set_framing(0.48, 0.49)
	controller.set_mode("editor")
	panel.set_mode("editor")
	_refresh_profile()
	_refresh_progress()
	view_initialized = true
	print("GIANTS_GODOT_BOOT_OK trees_ready=true amber=", amber.size())

func _create_portrait_light() -> void:
	# Directional key and rim reveal sculpted features without bleaching the cave.
	portrait_light = Node3D.new()
	portrait_light.name = "PortraitKeyAndRim"
	add_child(portrait_light)
	for item: Node in hero.find_children("*", "MeshInstance3D", true, false):
		item.layers |= 8
	var key := DirectionalLight3D.new()
	key.light_cull_mask = 8
	key.light_color = Color("#ffdfb9")
	key.light_energy = 1.20
	key.light_specular = 0.53
	key.rotation_degrees = Vector3(-29.0, -34.0, 0.0)
	portrait_light.add_child(key)
	var rim := DirectionalLight3D.new()
	rim.light_cull_mask = 8
	rim.light_color = Color("#9fccef")
	rim.light_energy = 0.72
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
	ui_time += delta
	if ui_time < 0.115:
		return
	ui_time = 0.0
	if active_mode != "play":
		return
	var pos: Vector3 = controller.get_hero_position()
	var home: Vector3 = world.editor_origin
	near_cave = Vector2(pos.x - home.x, pos.z - home.z).length() < 6.2
	forest = pos.z > 19.0 or absf(pos.x) > 21.0
	var speed: float = float(controller.get_speed()) if controller.has_method("get_speed") else 0.0
	sound.set_context(forest, speed)
	_collect_at(pos)
	_refresh_progress()

func _collect_at(pos: Vector3) -> void:
	var amber_bonus := 0
	for pickup: Dictionary in amber:
		var id := String(pickup.get("id", ""))
		if found.has(id):
			continue
		var dest: Vector3 = pickup.get("position", Vector3.INF)
		if Vector2(pos.x - dest.x, pos.z - dest.z).length_squared() > 3.8 or absf(pos.y - dest.y) > 6.0:
			continue
		var value := int(pickup.get("value", 20))
		found.append(id)
		wallet += value
		amber_bonus += value
		pickup["mesh"].hide()
	if amber_bonus > 0:
		sound.play_pickup()
		panel.notify("Янтарь найден · + $ %d" % amber_bonus)
		_refresh_profile()
		save_profile()

func _on_trees_felled(count: int) -> void:
	if count <= 0:
		return
	trees += count
	sound.tree_fell(count)
	var dir := hero.global_transform.basis.z
	var hit_at := hero.global_position + Vector3(dir.x, 0, dir.z) * 1.6
	var exact: Variant = world.get("last_hit_position")
	if exact is Vector3 and exact.is_finite():
		hit_at = exact
	impact.trigger(hit_at, dir, count)
	_refresh_progress()

func _start() -> void:
	preview_item = -1
	_apply_look()
	_set_mode("play")
	near_cave = true
	forest = false
	_refresh_progress()
	sound.set_enabled(sound_enabled)

func _resume() -> void:
	_set_mode("play")
	sound.set_enabled(sound_enabled)

func _toggle_pause() -> void:
	if active_mode == "play":
		_set_mode("pause")
	elif active_mode == "pause":
		_resume()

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
	_refresh_progress()
	save_profile()

func _open_near_editor() -> void:
	var h: Vector3 = world.editor_origin
	var p: Vector3 = controller.get_hero_position()
	if active_mode == "play" and Vector2(p.x - h.x, p.z - h.z).length() <= 6.3:
		_return_to_cave()

func _set_mode(mode: String) -> void:
	active_mode = mode
	portrait_light.visible = mode == "editor"
	controller.set_mode(mode)
	panel.set_mode(mode)
	if mode != "play":
		sound.set_context(false if mode == "editor" else forest, 0.0)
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
	elif key in ["hairstyle", "beard"]:
		appearance[key] = clampi(int(value), 0, 3)
	else:
		return
	_apply_look()
	save_delay = 0.33

func _try_accessory(id: int) -> void:
	if active_mode != "editor":
		return
	preview_item = clampi(id, -1, 3)
	_apply_look()

func _purchase(id: int) -> void:
	if active_mode != "editor" or id < 0 or id >= PRICE.size():
		return
	var price: int = PRICE[id]
	if not owned.has(id):
		if wallet < price:
			panel.notify("Нужно ещё $ %d. В лесу есть янтарь." % (price - wallet))
			return
		wallet -= price
		owned.append(id)
		panel.notify("Украшение куплено")
	appearance["accessory"] = id
	preview_item = -1
	_apply_look()
	sound.play_equip()
	_refresh_profile()
	save_profile()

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
	panel.set_profile({"appearance": appearance.duplicate(), "money": wallet, "owned": owned.duplicate(), "sound": sound_enabled})

func _refresh_progress() -> void:
	panel.set_progress(found.size(), amber.size(), trees, near_cave, forest)

func _unhandled_key_input(event: InputEvent) -> void:
	if not event is InputEventKey or not event.pressed or event.echo:
		return
	if event.physical_keycode == KEY_F1:
		_toggle_quality()
		get_viewport().set_input_as_handled()
	elif event.physical_keycode == KEY_F11:
		var fullscreen := DisplayServer.window_get_mode() == DisplayServer.WINDOW_MODE_FULLSCREEN
		DisplayServer.window_set_mode(DisplayServer.WINDOW_MODE_WINDOWED if fullscreen else DisplayServer.WINDOW_MODE_FULLSCREEN)
		get_viewport().set_input_as_handled()

func _toggle_quality() -> void:
	economy_graphics = not economy_graphics
	get_viewport().scaling_3d_scale = 0.74 if economy_graphics else 1.0
	panel.notify("Графика: выше плавность" if economy_graphics else "Графика: полное разрешение")

func _sound_toggled(enabled: bool) -> void:
	sound_enabled = enabled
	sound.set_enabled(enabled)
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
		# Import only the previous edition's game state, never read unrelated browser storage.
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
		for key: String in ["hairstyle", "beard"]:
			var n: Variant = old_look.get(key, 0)
			if n is float or n is int:
				appearance[key] = clampi(int(n), 0, 3)
	var n_money: Variant = raw.get("money", 25)
	if n_money is float or n_money is int:
		wallet = clampi(int(n_money), 0, 999999)
	var stash: Variant = raw.get("owned", [])
	if stash is Array:
		for item: Variant in stash:
			if item is float or item is int:
				var n := int(item)
				if n in [1, 2, 3] and not owned.has(n):
					owned.append(n)
	if old_look is Dictionary:
		var a: Variant = old_look.get("accessory", 0)
		if (a is float or a is int) and owned.has(int(a)):
			appearance["accessory"] = int(a)
	var ids: Variant = raw.get("found", [])
	if ids is Array:
		for item: Variant in ids:
			if item is String and item.length() < 64 and found.size() < 100 and not found.has(item):
				found.append(item)
	if raw.get("sound") is bool:
		sound_enabled = raw["sound"]

func save_profile() -> void:
	save_delay = -1.0
	var file := FileAccess.open(SAVE_TMP, FileAccess.WRITE)
	if file == null:
		return
	file.store_string(JSON.stringify({"appearance": appearance, "money": wallet, "owned": owned, "found": found, "sound": sound_enabled}))
	file.close()
	DirAccess.rename_absolute(ProjectSettings.globalize_path(SAVE_TMP), ProjectSettings.globalize_path(SAVE))

func _notification(what: int) -> void:
	if (what == NOTIFICATION_WM_CLOSE_REQUEST or what == NOTIFICATION_APPLICATION_PAUSED) and view_initialized and save_delay >= 0.0:
		save_profile()
