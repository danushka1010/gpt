class_name GiantSoundscape
extends Node
## All textures were synthesised at authoring time, including the wood fibres,
## stone reverb, drops, wind and bird calls. No downloads or runtime PCM loops.
## Use two softly blended stereo beds, plus bounded pools of one-shot voices.

const GROTTO: AudioStreamOggVorbis = preload("res://sound_assets/grotto.ogg")
const CANOPY: AudioStreamOggVorbis = preload("res://sound_assets/canopy.ogg")
const STONE := [preload("res://sound_assets/stone_l.ogg"), preload("res://sound_assets/stone_r.ogg")]
const LOAM := [preload("res://sound_assets/loam_l.ogg"), preload("res://sound_assets/loam_r.ogg")]
const SPLINTER := [preload("res://sound_assets/break_l.ogg"), preload("res://sound_assets/break_r.ogg")]
const AMBER: AudioStreamOggVorbis = preload("res://sound_assets/amber.ogg")
const CLASP: AudioStreamOggVorbis = preload("res://sound_assets/clasp.ogg")

var _cave: AudioStreamPlayer
var _woods: AudioStreamPlayer
var _feet: Array[AudioStreamPlayer] = []
var _branches: Array[AudioStreamPlayer] = []
var _items: Array[AudioStreamPlayer] = []
var _rng := RandomNumberGenerator.new()
var _enabled := false
var _forest := false
var _blend := 0.0
var _speed := 0.0
var _gain := 0.0
var _phase := 0.57
var _step_index := 0
var _tree_index := 0
var _tree_cooldown := 0.0
var _item_cooldown := 0.0


func _ready() -> void:
	_rng.randomize()
	_cave = _make_player("CaveAir")
	_woods = _make_player("Canopy")
	# These locally owned resources are also registered as looping samples by
	# Godot's WebAudio backend, even on websites without threaded audio support.
	var cavern: AudioStreamOggVorbis = GROTTO
	var wood: AudioStreamOggVorbis = CANOPY
	cavern.loop = true
	wood.loop = true
	_cave.stream = cavern
	_woods.stream = wood
	for i in 2:
		_feet.append(_make_player("Foot%d" % i))
		_items.append(_make_player("Item%d" % i))
	for i in 3:
		_branches.append(_make_player("Timber%d" % i))
	_apply_state()


func _make_player(label: String) -> AudioStreamPlayer:
	var p := AudioStreamPlayer.new()
	p.name = label
	p.volume_db = -80.0
	add_child(p)
	return p


func set_enabled(enabled: bool) -> void:
	if enabled == _enabled:
		return
	_enabled = enabled
	if is_node_ready():
		_apply_state()


func _apply_state() -> void:
	set_process(_enabled)
	_gain = 0.0
	_blend = 1.0 if _forest else 0.0
	_tree_cooldown = 0.0
	_item_cooldown = 0.0
	_phase = 0.57
	if not _enabled:
		for p: AudioStreamPlayer in get_children():
			p.stop()
		return
	# Called after the Start gesture, never on a page's first load.
	_cave.volume_db = -80.0
	_woods.volume_db = -80.0
	_cave.play()
	_woods.play()


func set_context(in_forest: bool, moving_speed: float) -> void:
	_forest = in_forest
	_speed = clampf(moving_speed, 0.0, 12.0) if is_finite(moving_speed) else 0.0


func _process(delta: float) -> void:
	if not _enabled:
		return
	var dt := minf(delta, 0.10)
	_gain = move_toward(_gain, 1.0, dt * 2.8)
	_blend = move_toward(_blend, 1.0 if _forest else 0.0, dt * 0.62)
	var angle := _blend * PI * 0.5
	_cave.volume_db = -15.8 + linear_to_db(maxf(0.001, cos(angle) * _gain))
	_woods.volume_db = -17.8 + linear_to_db(maxf(0.001, sin(angle) * _gain))
	_tree_cooldown = maxf(0.0, _tree_cooldown - dt)
	_item_cooldown = maxf(0.0, _item_cooldown - dt)
	if _speed < 0.32:
		_phase = 0.57
		return
	var run := smoothstep(5.0, 8.2, _speed)
	_phase += _speed * dt / lerpf(2.15, 2.875, run)
	if _phase >= 1.0:
		_phase = fmod(_phase, 1.0)
		var side := _step_index & 1
		var floor_sound: AudioStream = LOAM[side] if _forest else STONE[side]
		_hit(_feet[side], floor_sound, -5.8 + 1.65 * run, _rng.randf_range(0.935, 1.05) - run * 0.033)
		_step_index += 1


func _hit(player: AudioStreamPlayer, stream: AudioStream, level: float, pitch: float) -> void:
	if player.playing:
		player.stop()
	if player.stream != stream:
		player.stream = stream
	player.pitch_scale = pitch
	player.volume_db = level
	player.play()


func tree_fell(count: int) -> void:
	if not _enabled or count <= 0 or _tree_cooldown > 0.0 or _branches.is_empty():
		return
	# Several trunks can cross the character's swept segment in one tick.
	# One broader, lower crack for a cluster rather than N phase-aligned blasts.
	_tree_cooldown = 0.105
	var cluster := minf(2.0, float(count - 1))
	var channel := _tree_index % _branches.size()
	var variant := _tree_index & 1
	_hit(_branches[channel], SPLINTER[variant], -2.15 + cluster * 0.43, _rng.randf_range(0.958, 1.051) - cluster * 0.021)
	_tree_index += 1


func play_pickup() -> void:
	if _enabled and _item_cooldown <= 0.0 and not _items.is_empty():
		_hit(_items[0], AMBER, -6.45, _rng.randf_range(0.978, 1.08))
		_item_cooldown = 0.095


func play_equip() -> void:
	if _enabled and _item_cooldown <= 0.0 and not _items.is_empty():
		_hit(_items[1], CLASP, -6.0, _rng.randf_range(0.945, 1.055))
		_item_cooldown = 0.095
