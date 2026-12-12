extends CanvasLayer
## Native Godot interface for the expedition. No gameplay/scene references.
signal action(name: String, arg: String)

const BODY: Font = preload("res://assets/Interface_Regular.ttf")
const BOLD: Font = preload("res://assets/Interface_Bold.ttf")
const DISPLAY: Font = preload("res://assets/hud/Oswald-Bold.ttf")
const GOLD := Color("#ffc46f")
const GOLD_BRIGHT := Color("#ffda98")
const TXT := Color("#f0f1e9")
const SECOND := Color("#bac7cb")
const MUTE := Color("#889b9e")
const GOOD := Color("#9bdbc3")
const WARN := Color("#ffd39f")
const INK := Color("#131b1b")
const DARK := Color("#111919")
const EDGE := Color("#475652")
const CARD := Color("#202a2a")
const VIEW := Vector2(1280, 720)
const CORE_DEPTH := 6371.0
const TOOL_NAMES := ["Ручная", "Крот", "Скат", "Титан", "Магма", "Зенит"]
const TOOL_COLORS := ["#aeb4b5", "#bb8754", "#61a5af", "#8c8eac", "#bc694e", "#e1ac69"]
const CHIP_SPREAD := {"WASD": 50, "ЛКМ": 43, "Мышь": 51, "Shift": 48, "Пробел": 66, "Esc": 39, "F1": 39}

var mode := "start"
var state: Dictionary = {}
var screens: Dictionary = {}
var widgets: Dictionary = {}
var glyph_cache: Dictionary = {}
var market_cards: Dictionary = {}
var market_previous: Dictionary = {}
var _root: Control
var _stage: Control
var _shade: ColorRect
var _shade_fx: ShaderMaterial
var _confirmation: Control
var _confirmation_open := false
var _cancel_reset_btn: Button
var _confirm_reset_btn: Button
var _toast_box: Control
var _toast_icon: TextureRect
var _toast_label: Label
var _toast_tween: Tween
var _ui_tween: Tween
var _view_scale := 1.0
var _last_stats: Array = []
var _last_target: Array = []
var _last_level := -1


func _ready() -> void:
	setup()


func setup() -> void:
	if is_instance_valid(_root):
		return
	process_mode = Node.PROCESS_MODE_ALWAYS
	layer = 5
	_root = Control.new()
	_root.name = "ExpeditionInterface"
	_root.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(_root)
	_root.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	_shade = ColorRect.new()
	_shade.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_root.add_child(_shade)
	_shade.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	var vignette := Shader.new()
	vignette.code = """
shader_type canvas_item;
render_mode unshaded;
uniform int kind = 0;
void fragment(){
	vec2 p=UV;
	float rim = smoothstep(.28, .80, length((p-.5)*vec2(1.,1.18)));
	if (kind==1){
		float a = .86*(1.0-smoothstep(.05,.67,p.x));
		a=max(a,.18 + .59*pow(p.y,6.) + rim*.22);
		vec3 c = mix(vec3(.035,.062,.064),vec3(.037,.043,.044),p.y);
		COLOR=vec4(c,a);
	}else if (kind==2){
		COLOR=vec4(.025,.043,.047,.65+.23*rim);
	}else if (kind==3){
		COLOR=vec4(.055+.035*(1.-rim),.030,.027,.76 + rim*.15);
	}else{
		COLOR=vec4(.008,.018,.019,.24*smoothstep(.77,1.,p.y)+rim*.05);
	}
}
"""
	_shade_fx = ShaderMaterial.new()
	_shade_fx.shader = vignette
	_shade.material = _shade_fx
	_stage = _group(_root, "Frame", Rect2(Vector2.ZERO, VIEW))
	for screen_name in ["start", "game", "shop", "pause", "win"]:
		var view := _group(_stage, screen_name, Rect2(Vector2.ZERO, VIEW))
		screens[screen_name] = view
		if screen_name != "game":
			view.mouse_filter = Control.MOUSE_FILTER_STOP
	_build_start(screens.start)
	_build_ingame(screens.game)
	_build_shop(screens.shop)
	_build_pause(screens.pause)
	_build_win(screens.win)
	_build_toast()
	_build_confirm()
	get_viewport().size_changed.connect(_resized)
	_resized()
	set_mode(mode)


func set_mode(next_mode: String) -> void:
	mode = next_mode if next_mode in ["start", "game", "shop", "pause", "win"] else "game"
	if not is_instance_valid(_root):
		return
	dismiss_confirmation()
	for screen_name: String in screens:
		screens[screen_name].visible = screen_name == mode
	_shade_fx.set_shader_parameter("kind", 1 if mode == "start" else (0 if mode == "game" else (3 if mode == "win" else 2)))
	_toast_place()
	if is_instance_valid(_ui_tween):
		_ui_tween.kill()
	for s: Control in screens.values():
		s.modulate = Color.WHITE
	if mode in ["shop", "pause", "win"]:
		var menu: Control = screens[mode]
		menu.modulate.a = 0.5
		_ui_tween = create_tween()
		_ui_tween.tween_property(menu, "modulate:a", 1., 0.16).set_trans(Tween.TRANS_CUBIC).set_ease(Tween.EASE_OUT)
	_last_stats = []
	_apply_state()


func is_confirming() -> bool:
	return _confirmation_open


func dismiss_confirmation() -> void:
	_confirmation_open = false
	if is_instance_valid(_confirmation):
		_confirmation.hide()


func _confirm() -> void:
	_confirmation_open = true
	_confirmation.show()
	_cancel_reset_btn.grab_focus()


func _input(event: InputEvent) -> void:
	if not _confirmation_open or not event is InputEventKey:
		return
	var key := event as InputEventKey
	if key.pressed and (key.keycode == KEY_ESCAPE or key.physical_keycode == KEY_ESCAPE):
		dismiss_confirmation()
		get_viewport().set_input_as_handled()
	elif key.pressed and not key.keycode in [KEY_ENTER, KEY_KP_ENTER, KEY_SPACE, KEY_TAB, KEY_UP, KEY_DOWN, KEY_LEFT, KEY_RIGHT]:
		get_viewport().set_input_as_handled()


func update_state(next_state: Dictionary) -> void:
	state.merge(next_state, true)
	if is_instance_valid(_root):
		_apply_state()


func show_toast(text: String, tone: String = "info") -> void:
	if not is_instance_valid(_toast_box):
		return
	if is_instance_valid(_toast_tween):
		_toast_tween.kill()
	var color: Color = GOLD_BRIGHT
	var glyph_name := "signal"
	if tone in ["good", "success"]:
		color = GOOD
		glyph_name = "check"
	elif tone in ["warn", "warning", "error"]:
		color = WARN
		glyph_name = "warning"
	_toast_label.text = text
	_toast_icon.texture = _glyph(glyph_name)
	_toast_icon.modulate = color
	_toast_label.add_theme_color_override("font_color", color)
	_toast_box.modulate.a = 0.0
	_toast_box.show()
	_toast_place()
	_toast_tween = create_tween()
	_toast_tween.tween_property(_toast_box, "modulate:a", 1.0, 0.12)
	_toast_tween.tween_interval(2.65)
	_toast_tween.tween_property(_toast_box, "modulate:a", 0.0, 0.22)
	_toast_tween.tween_callback(_toast_box.hide)


func _toast_place() -> void:
	_toast_box.position = Vector2(360, 25 if mode in ["game", "start"] else 649)


func _resized() -> void:
	var win := get_viewport().get_visible_rect().size
	_view_scale = minf(win.x / VIEW.x, win.y / VIEW.y)
	_stage.scale = Vector2.ONE * _view_scale
	_stage.position = ((win - VIEW * _view_scale) * 0.5).round()


func _fmt(value: Variant, decimals: int = 0) -> String:
	var v := maxf(0., float(value))
	var text: String = ("%.*f" % [decimals, v]).replace(".", ",")
	var parts := text.split(",")
	var integer := parts[0]
	var out := ""
	while integer.length() > 3:
		out = " " + integer.right(3) + out
		integer = integer.left(integer.length() - 3)
	out = integer + out
	if parts.size() > 1:
		var fract := parts[1]
		while fract.ends_with("0"):
			fract = fract.left(fract.length() - 1)
		if not fract.is_empty():
			out += "," + fract
	return out


func _apply_state() -> void:
	var money := int(state.get("money", 0))
	var depth := float(state.get("depth", 0))
	var record := maxf(depth, float(state.get("max_depth", 0)))
	var load_now := float(state.get("load", 0))
	var capacity := maxf(0.01, float(state.get("capacity", 26)))
	var layer_text := str(state.get("layer", "Поверхность"))
	var shovel := str(state.get("shovel", "Ручная"))
	var near_base := bool(state.get("near_base", false))
	var has_mark := bool(state.get("has_mark", false))
	var saved := bool(state.get("saved", state.get("resumed", false)))
	var value := int(state.get("value", 0))
	var quality_index := int(state.get("quality", 1))
	var quality_name := str(state.get("quality_name", ["Высокая", "Средняя", "Быстро"][clampi(quality_index, 0, 2)]))
	var bag_full := load_now + 0.00001 >= capacity
	var muted := bool(state.get("muted", false))
	var lamp_on := bool(state.get("lamp", true))
	var level := clampi(TOOL_NAMES.find(shovel.strip_edges()), 0, 5)
	for o: Variant in state.get("offers", []):
		if o is Dictionary and o.get("id", "") == "shovel":
			level = clampi(int(o.get("level", level)), 0, 5)
	var stats := [money, depth, record, load_now, capacity, layer_text, shovel, near_base, has_mark, saved, value, quality_index, quality_name, level, muted, lamp_on, str(state.get("status", ""))]
	if _last_stats != stats:
		_last_stats = stats
		_text("depth", _fmt(depth) + " км")
		_text("depth_band", layer_text)
		_text("depth_record", "Рекорд  %s км" % _fmt(record))
		_text("money", _fmt(money))
		_text("load", "%s / %s кг" % [_fmt(load_now, 1), _fmt(capacity, 1)])
		var mass: Label = widgets.load
		mass.add_theme_color_override("font_color", GOLD if bag_full else TXT)
		var fill: ColorRect = widgets.load_fill
		fill.color = GOLD if bag_full else GOOD
		fill.size.x = clampf(load_now / capacity, 0., 1.) * 190.0
		var df: ColorRect = widgets.depth_fill
		df.size.x = clampf(record / CORE_DEPTH, 0., 1.) * 237.0
		_text("shovel", shovel)
		_text("gear_code", "ЛОПАТА    %02d / 06" % (level + 1))
		_text("quality", quality_name)
		_text("start_record", "Рекорд спуска: %s км" % _fmt(record) if saved else "До центра Земли: 6 371 км")
		widgets.start_button.text = "Продолжить экспедицию" if saved else "Начать спуск"
		widgets.camp_hint.visible = near_base
		widgets.remote_hint.visible = not near_base
		widgets.lift_hint.visible = not near_base or has_mark
		widgets.hike_hint.visible = near_base and not has_mark
		_text("lift_hint_text", "В шахту" if near_base else "На базу")
		_text("lamp_hint_text", "Фонарь" if lamp_on else "Вкл. свет")
		var help_text := str(state.get("status", ""))
		if help_text.begins_with("ЛКМ"):help_text = "Смотри на породу и копай. Q копает под собой."
		if help_text.is_empty() and bag_full:
			help_text = "Рюкзак полон. Сдай породу в лагере."
		_text("game_status", help_text)
		widgets.status.visible = not help_text.is_empty()
		_text("shop_money", _fmt(money))
		_text("shop_gear", shovel)
		_text("sell_title", "Груз: %s кг" % _fmt(load_now, 1) if load_now > 0.00001 else "Рюкзак пуст")
		_text("sell_desc", "В рюкзаке вмещается %s кг" % _fmt(capacity, 1) if load_now > 0.00001 else "Принеси породу, чтобы получить монеты")
		widgets.sell_btn.text = "Сдать за " + _fmt(value) if load_now > 0.00001 else "Сдать породу"
		widgets.sell_btn.disabled = load_now <= 0.00001
		widgets.lift_btn.visible = has_mark
		widgets.close_shop.position.x = 456 if has_mark else 657
		widgets.quality_btn.text = "Графика   ·   " + quality_name
		widgets.start_quality.text = "Графика   ·   " + quality_name
		widgets.start_audio.icon = _glyph("silent" if muted else "sound")
		widgets.pause_audio.icon = widgets.start_audio.icon
		widgets.start_audio.tooltip_text = "Включить звук" if muted else "Выключить звук"
		widgets.pause_audio.tooltip_text = widgets.start_audio.tooltip_text
		if _last_level != level:
			_last_level = level
			widgets.shovel_art.texture = _glyph("tool" + str(level))
		var chart: Control = widgets.chart_marker
		chart.position.y = 17.0 + 258.0 * clampf(depth / CORE_DEPTH, 0., 1.)
		var record_line: Control = widgets.chart_record
		record_line.position.y = 23.0 + 258.0 * clampf(record / CORE_DEPTH, 0., 1.)
		var win_detail := "Кампания завершена. Можно дальше исследовать шахту."
		if state.has("blocks"):
			win_detail = "Выемок: %s   ·   Всего заработано: %s" % [_fmt(state.blocks), _fmt(state.get("earned", 0))]
		_text("win_detail", win_detail)
	if mode == "game":
		var target_name := str(state.get("target", ""))
		var target_color: Color = state.get("target_color", GOLD_BRIGHT) if state.get("target_color", GOLD_BRIGHT) is Color else GOLD_BRIGHT
		var hp := clampf(float(state.get("target_progress", 0.0)), 0., 1.)
		var key := [target_name, target_color, hp]
		if key != _last_target:
			_last_target = key
			widgets.target.visible = not target_name.is_empty()
			_text("target_label", target_name)
			widgets.reticle.modulate = Color(1., 1., 1., 0.8) if target_name.is_empty() else target_color
			widgets.target_fill.size.x = 158. * hp
			widgets.target_fill.color = target_color
	if mode == "shop":
		_apply_offers(state.get("offers", []), money)


func _apply_offers(offers: Array, money: int) -> void:
	for o: Variant in offers:
		if not o is Dictionary:
			continue
		var id := str(o.get("id", ""))
		if not market_cards.has(id):
			continue
		var price := int(o.get("cost", 0))
		var level := int(o.get("level", 0))
		var max_level := int(o.get("max", 1))
		var done := level >= max_level
		var can_buy := bool(o.get("available", money >= price)) and not done
		var key := [str(o.get("title", "")), str(o.get("desc", "")), price, level, max_level, can_buy, money] 
		if key == market_previous.get(id, []):
			continue
		market_previous[id] = key
		var parts: Dictionary = market_cards[id]
		parts.title.text = str(o.get("title", ""))
		var detail := str(o.get("desc", "")).replace(".", ",")
		if id == "yield" and not detail.contains("кг"):
			detail += " за один удар"
		elif id == "sale" and not detail.contains("кг"):
			detail += " за килограмм"
		parts.desc.text = detail
		var button: Button = parts.buy
		button.disabled = not can_buy
		button.text = "Максимум" if done else "Купить  ·  " + _fmt(price)
		button.icon = _glyph("check" if done else "coin")
		button.tooltip_text = "Установлено" if done else ("" if can_buy else "Не хватает %s монет" % _fmt(maxi(0, price - money)))
		parts.tier.text = "%02d / %02d" % [level + (1 if id == "shovel" else 0), max_level + (1 if id == "shovel" else 0)]
		if id == "shovel":
			parts.art.texture = _glyph("tool" + str(clampi(level + 1, 0, 5)))
		var count: int = clampi(max_level + (1 if id == "shovel" else 0), 1, 8)
		for i: int in range(8):
			var seg: ColorRect = parts.steps[i]
			seg.visible = i < count
			seg.color = GOLD if i < level + (1 if id == "shovel" else 0) else Color("#475650")


func _group(parent: Node, group_name: String, r: Rect2) -> Control:
	var c := Control.new()
	c.name = group_name
	_place(parent, c, r)
	return c


func _place(parent: Node, control: Control, r: Rect2) -> void:
	control.mouse_filter = Control.MOUSE_FILTER_IGNORE
	parent.add_child(control)
	control.position = r.position
	control.size = r.size


func _label(parent: Node, text: String, r: Rect2, px: int = 18, color: Color = TXT, font: Font = BODY, align: HorizontalAlignment = HORIZONTAL_ALIGNMENT_LEFT) -> Label:
	var value := Label.new()
	value.add_theme_color_override("font_color", color)
	value.add_theme_font_override("font", font)
	value.add_theme_font_size_override("font_size", px)
	value.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	value.horizontal_alignment = align
	value.clip_text = true
	value.text = text
	_place(parent, value, r)
	return value


func _text(id: String, content: String) -> void:
	var label: Label = widgets[id]
	if label.text != content:
		label.text = content


func _flat(color: Color, border: Color, radius: int = 7, shadow: int = 0) -> StyleBoxFlat:
	var sb := StyleBoxFlat.new()
	sb.bg_color = color
	sb.border_color = border
	sb.set_border_width_all(1 if border.a > 0.0 else 0)
	sb.set_corner_radius_all(radius)
	sb.anti_aliasing = true
	sb.anti_aliasing_size = 0.7
	sb.shadow_size = shadow
	sb.shadow_offset = Vector2(0, 2)
	sb.shadow_color = Color(0.015, 0.022, 0.02, 0.25)
	return sb


func _panel(parent: Node, r: Rect2, color: Color = DARK, border: Color = EDGE, roundness: int = 8, shadow: int = 3) -> Panel:
	var p := Panel.new()
	p.add_theme_stylebox_override("panel", _flat(color, border, roundness, shadow))
	_place(parent, p, r)
	return p


func _rect(parent: Node, r: Rect2, c: Color) -> ColorRect:
	var rect := ColorRect.new()
	rect.color = c
	_place(parent, rect, r)
	return rect


func _icon(parent: Node, id: String, r: Rect2, tint: Color = Color.WHITE) -> TextureRect:
	var p := TextureRect.new()
	p.texture = _glyph(id)
	p.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	p.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
	p.modulate = tint
	_place(parent, p, r)
	return p


func _button(parent: Node, text: String, r: Rect2, action_name: String, arg: String = "", style: String = "dark", glyph_name: String = "", font_size: int = 18) -> Button:
	var b := Button.new()
	b.add_theme_font_override("font", BOLD)
	b.add_theme_font_size_override("font_size", font_size)
	b.add_theme_constant_override("icon_max_width", 20)
	b.add_theme_constant_override("h_separation", 9)
	b.clip_text = true
	b.text = text
	if not glyph_name.is_empty():
		b.icon = _glyph(glyph_name)
	var fill := Color("#2b3634")
	var over := Color("#3b4e48")
	var down := Color("#202f2b")
	var border := Color("#4f6059")
	var color := TXT
	if style == "gold":
		fill = GOLD
		over = Color("#ffda92")
		down = Color("#e4a54b")
		border = Color("#ffdca4")
		color = Color("#21180d")
	elif style == "sell":
		fill = Color("#614d29")
		over = Color("#785e30")
		down = Color("#4e3f27")
		border = Color("#ad8247")
		color = GOLD_BRIGHT
	elif style == "danger":
		fill = Color("#a34736")
		over = Color("#c45d47")
		down = Color("#723b32")
		border = Color("#d38367")
		color = TXT
	elif style == "bare":
		fill = Color("#13191800")
		over = Color("#2a3936")
		down = Color("#3b3830")
		border = Color("#49595500")
	for key in ["font_color", "font_hover_color", "font_focus_color", "font_pressed_color", "font_hover_pressed_color"]:
		b.add_theme_color_override(key, color)
	if style in ["gold", "sell"]:
		for key in ["icon_normal_color", "icon_hover_color", "icon_focus_color", "icon_pressed_color"]:
			b.add_theme_color_override(key, color)
	b.add_theme_color_override("font_disabled_color", Color("#a2afaa"))
	b.add_theme_color_override("icon_disabled_color", Color("#98a7a2"))
	b.add_theme_stylebox_override("normal", _button_style(fill, border))
	b.add_theme_stylebox_override("hover", _button_style(over, border.lightened(0.3)))
	b.add_theme_stylebox_override("pressed", _button_style(down, border))
	b.add_theme_stylebox_override("disabled", _button_style(Color("#24312e"), Color("#40504a")))
	var focus := _flat(Color(0, 0, 0, 0), GOLD_BRIGHT, 5)
	focus.set_border_width_all(2)
	b.add_theme_stylebox_override("focus", focus)
	b.pressed.connect(func() -> void:
		match action_name:
			"_confirm": _confirm()
			"_cancel": dismiss_confirmation()
			"reset":
				if _confirmation_open:
					dismiss_confirmation()
					action.emit("reset", "")
			_: action.emit(action_name, arg)
	)
	_place(parent, b, r)
	b.mouse_filter = Control.MOUSE_FILTER_STOP
	b.mouse_default_cursor_shape = Control.CURSOR_POINTING_HAND
	return b


func _button_style(fill: Color, edge: Color) -> StyleBoxFlat:
	var sb := _flat(fill, edge, 5)
	sb.content_margin_left = 11.0
	sb.content_margin_right = 11.0
	return sb


func _eyebrow(parent: Node, text: String, x: float, y: float, w: float = 180, color: Color = GOLD, px: int = 12) -> Label:
	return _label(parent, text, Rect2(x, y, w, 20), px, color, BOLD)


func _chip(parent: Node, code: String, caption: String, x: float, y: float, w: float) -> Label:
	var button_w := float(CHIP_SPREAD.get(code, 28))
	var key := _panel(parent, Rect2(x, y, button_w, 28), Color("#273332"), Color("#546664"), 4, 0)
	_label(key, code, Rect2(0, 0, button_w, 27), 14, TXT, BOLD, HORIZONTAL_ALIGNMENT_CENTER)
	return _label(parent, caption, Rect2(x + button_w + 8.0, y, w - button_w - 8.0, 27), 15, SECOND, BODY)


func _build_start(parent: Control) -> void:
	_icon(parent, "strata", Rect2(64, 42, 44, 44), GOLD)
	_eyebrow(parent, "П О Л Е В А Я   Э К С П Е Д И Ц И Я", 120, 45, 470, GOLD, 15)
	_label(parent, "Трёхмерный симулятор раскопок", Rect2(120, 64, 440, 23), 16, SECOND, BODY)
	_rect(parent, Rect2(64, 205, 38, 3), GOLD)
	_eyebrow(parent, "ЗАДАЧА   /   0 1", 112, 196, 280, GOLD_BRIGHT, 13)
	var title_pos := Vector2(57, 201)
	_label(parent, "ДО", Rect2(title_pos, Vector2(220, 152)), 114, TXT, DISPLAY)
	var spacing := DISPLAY.get_string_size("ДО ", HORIZONTAL_ALIGNMENT_LEFT, -1, 114).x
	_label(parent, "ЯДРА", Rect2(title_pos + Vector2(spacing, 0), Vector2(460, 152)), 114, GOLD_BRIGHT, DISPLAY)
	widgets.start_record = _label(parent, "До центра Земли: 6 371 км", Rect2(64, 360, 570, 32), 23, GOLD_BRIGHT, BOLD)
	_label(parent, "Прокладывай тоннели в породе.\nСдавай добычу и покупай лопаты побольше.", Rect2(64, 405, 540, 72), 20, TXT)
	widgets.start_button = _button(parent, "Начать спуск", Rect2(64, 500, 322, 59), "start", "", "gold", "down", 22)
	widgets.start_audio = _button(parent, "", Rect2(1176, 39, 40, 40), "sound", "", "dark", "sound")
	widgets.start_quality = _button(parent, "Графика", Rect2(64, 572, 247, 39), "quality", "", "dark", "gear", 15)
	_rect(parent, Rect2(64, 657, 1152, 1), Color(0.68, 0.73, 0.69, 0.38))
	_chip(parent, "WASD", "Движение", 64, 669, 171)
	_chip(parent, "Мышь", "Обзор", 236, 669, 133)
	_chip(parent, "ЛКМ", "Копать", 370, 669, 121)
	_chip(parent, "E", "Магазин", 492, 669, 118)
	_chip(parent, "R", "Лифт", 611, 669, 97)
	_label(parent, "ЭКСПЕДИЦИЯ    /    6 371 КМ", Rect2(890, 669, 325, 27), 13, GOLD, BOLD, HORIZONTAL_ALIGNMENT_RIGHT)


func _build_ingame(parent: Control) -> void:
	var depth := _panel(parent, Rect2(24, 23, 284, 106), Color("#122020eb"))
	_icon(depth, "strata", Rect2(13, 22, 43, 43), GOLD)
	_eyebrow(depth, "Г Л У Б И Н А", 71, 8, 164)
	widgets.depth = _label(depth, "", Rect2(69, 21, 168, 42), 33, TXT, DISPLAY)
	widgets.depth_band = _label(depth, "", Rect2(71, 67, 202, 26), 16, SECOND, BODY)
	_rect(depth, Rect2(23, 100, 237, 2), Color("#455450"))
	widgets.depth_fill = _rect(depth, Rect2(23, 100, 0, 2), GOLD)
	widgets.depth_record = _label(parent, "", Rect2(32, 134, 232, 22), 14, TXT, BODY)
	widgets.depth_record.add_theme_color_override("font_shadow_color", Color("#111b19"))
	widgets.depth_record.add_theme_constant_override("shadow_offset_y", 1)
	var bag := _panel(parent, Rect2(879, 23, 222, 79), Color("#122020eb"))
	_icon(bag, "bag", Rect2(13, 12, 24, 24), SECOND)
	_eyebrow(bag, "Р Ю К З А К", 47, 13, 166, SECOND)
	widgets.load = _label(bag, "", Rect2(16, 34, 192, 31), 23, TXT, BOLD)
	_rect(bag, Rect2(16, 69, 190, 4), Color("#40544e"))
	widgets.load_fill = _rect(bag, Rect2(16, 69, 0, 4), GOOD)
	var balance := _panel(parent, Rect2(1111, 23, 145, 79), Color("#122020eb"))
	_icon(balance, "coin", Rect2(12, 12, 22, 22), GOLD_BRIGHT)
	_eyebrow(balance, "М О Н Е Т Ы", 43, 12, 92, SECOND, 11)
	widgets.money = _label(balance, "", Rect2(14, 35, 120, 31), 25, GOLD_BRIGHT, DISPLAY)
	var gear := _panel(parent, Rect2(24, 625, 249, 70), Color("#122020ed"))
	widgets.shovel_art = _icon(gear, "tool0", Rect2(10, 8, 55, 55))
	widgets.gear_code = _eyebrow(gear, "ЛОПАТА", 77, 10, 164, SECOND, 11)
	widgets.shovel = _label(gear, "", Rect2(76, 26, 162, 36), 24, TXT, BOLD)
	widgets.reticle = _icon(parent, "reticle", Rect2(623, 343, 34, 34), Color(1., 1., 1., 0.8))
	widgets.target = _panel(parent, Rect2(552, 386, 176, 32), Color("#10201de6"), Color("#48665b"), 5, 2)
	widgets.target_label = _label(widgets.target, "", Rect2(8, 0, 160, 28), 14, TXT, BOLD, HORIZONTAL_ALIGNMENT_CENTER)
	widgets.target_fill = _rect(widgets.target, Rect2(9, 29, 0, 2), GOLD)
	widgets.target.hide()
	
	var guide := _panel(parent, Rect2(304, 651, 680, 44), Color("#152120f0"))
	widgets.camp_hint = _group(guide, "Camp", Rect2(141, 0, 156, 44))
	_chip(widgets.camp_hint, "E", "Магазин", 0, 8, 152)
	widgets.remote_hint = _group(guide, "Remote", Rect2(141, 0, 151, 44))
	_chip(widgets.remote_hint, "Shift", "Бег", 0, 8, 150)
	widgets.lift_hint = _group(guide, "Lift", Rect2(415, 0, 206, 44))
	widgets.lift_hint_text = _chip(widgets.lift_hint, "R", "На базу", 0, 8, 206)
	_chip(guide, "ЛКМ", "Копать", 12, 8, 124)
	_chip(guide, "Q", "Копать вниз", 266, 8, 145)
	widgets.hike_hint = _group(guide, "Hike", Rect2(415, 0, 145, 44))
	_chip(widgets.hike_hint, "Shift", "Бег", 0, 8, 145)
	widgets.lamp_hint_text = _chip(guide, "F", "Фонарь", 570, 8, 109)
	var options := _panel(parent, Rect2(1015, 625, 241, 70), Color("#122020ed"))
	_chip(options, "F1", "Графика", 12, 10, 120)
	_chip(options, "Esc", "Пауза", 127, 10, 112)
	widgets.quality = _label(options, "", Rect2(12, 40, 215, 24), 13, MUTE)
	widgets.status = _panel(parent, Rect2(350, 595, 580, 38), Color("#182623f2"), Color("#627970"), 5)
	widgets.game_status = _label(widgets.status, "", Rect2(10, 0, 560, 37), 16, GOLD_BRIGHT, BOLD, HORIZONTAL_ALIGNMENT_CENTER)
	widgets.status.hide()
	_build_chart(parent)
	

func _build_chart(parent: Control) -> void:
	var box := _panel(parent, Rect2(1212, 174, 43, 320), Color("#122020ba"), Color("#52615b88"), 5)
	_label(box, "0", Rect2(1, 7, 17, 25), 11, SECOND, BOLD, HORIZONTAL_ALIGNMENT_CENTER)
	_label(box, "6,4", Rect2(0, 268, 19, 25), 11, SECOND, BOLD, HORIZONTAL_ALIGNMENT_CENTER)
	_label(box, "ТЫС.\nКМ", Rect2(0, 286, 43, 28), 8, SECOND, BOLD, HORIZONTAL_ALIGNMENT_CENTER)
	# Exact vertical fractions of the game's compressed geological column.
	var heat := ["#86ab98", "#b9a471", "#979d9d", "#9b838e", "#8a778e", "#b66a55", "#d88a61", "#f4c58d"]
	var slices := [17.20, 34.40, 55.90, 55.88, 48.74, 28.68, 7.95, 9.25]
	var sy := 23.0
	for i in range(heat.size()):
		_rect(box, Rect2(20, sy, 11, slices[i] - 1.0), Color(heat[i]))
		sy += slices[i]
	var marker := _group(box, "Position", Rect2(15, 17, 28, 14))
	_icon(marker, "indicator", Rect2(0, 0, 28, 14), TXT)
	widgets.chart_marker = marker
	widgets.chart_record = _rect(box, Rect2(32, 23, 7, 1), GOLD)


func _build_shop(parent: Control) -> void:
	var panel := _panel(parent, Rect2(204, 69, 872, 553), Color("#172221"), Color("#67786d"), 11, 10)
	_eyebrow(panel, "Л А Г Е Р Ь   /   С Н А Б Ж Е Н И Е", 24, 15, 470, GOLD, 12)
	_label(panel, "Магазин", Rect2(23, 32, 337, 54), 44, TXT, DISPLAY)
	_icon(panel, "coin", Rect2(651, 34, 23, 23), GOLD)
	widgets.shop_money = _label(panel, "", Rect2(679, 27, 105, 37), 25, GOLD_BRIGHT, DISPLAY)
	_button(panel, "", Rect2(800, 23, 47, 47), "close", "", "dark", "close", 18).tooltip_text = "Выйти из магазина"
	var sell := _panel(panel, Rect2(24, 95, 824, 73), Color("#3a3324"), Color("#836a41"))
	_icon(sell, "bag", Rect2(14, 17, 42, 42), GOLD_BRIGHT)
	widgets.sell_title = _label(sell, "", Rect2(68, 9, 426, 32), 23, TXT, BOLD)
	widgets.sell_desc = _label(sell, "", Rect2(68, 41, 426, 23), 15, Color("#dfcba8"))
	widgets.sell_btn = _button(sell, "Сдать породу", Rect2(584, 13, 223, 47), "sell", "", "gold", "coin", 18)
	_add_offer_panel(panel, "shovel", "ЛОПАТА", Rect2(24, 180, 405, 140))
	_add_offer_panel(panel, "yield", "МАССА ДОБЫЧИ", Rect2(443, 180, 405, 140))
	_add_offer_panel(panel, "sale", "ВЫРУЧКА", Rect2(24, 333, 405, 140))
	_add_offer_panel(panel, "bag", "ВМЕСТИМОСТЬ", Rect2(443, 333, 405, 140))
	_eyebrow(panel, "В РУКАХ", 25, 483, 372, MUTE)
	widgets.shop_gear = _label(panel, "", Rect2(24, 503, 412, 31), 20, TXT, BOLD)
	widgets.close_shop = _button(panel, "К игре", Rect2(456, 490, 191, 45), "close", "", "dark", "", 18)
	widgets.lift_btn = _button(panel, "В шахту", Rect2(657, 490, 191, 45), "lift", "", "gold", "lift", 18)


func _add_offer_panel(parent: Control, id: String, caption: String, r: Rect2) -> void:
	var tile := _panel(parent, r, CARD, Color("#425752"), 7, 0)
	var panorama := _panel(tile, Rect2(11, 11, 113, 118), Color("#192423"), Color("#394a41"), 5, 1)
	_icon(panorama, "guide", Rect2(6, 7, 101, 100), Color(0.7, 0.76, 0.69, 0.34))
	var art := _icon(panorama, "tool1" if id == "shovel" else ("art_" + id), Rect2(5, 7, 103, 103))
	var section := _eyebrow(tile, caption, 135, 9, 220, GOLD_BRIGHT, 10)
	section.tooltip_text = {
		"shovel": "Больше породы за взмах",
		"yield": "Больше добычи с одного места",
		"sale": "Больше монет за ту же породу",
		"bag": "Больше добычи до подъёма",
	}[id]
	var title: Label = _label(tile, "", Rect2(134, 30, 255, 27), 23, TXT, BOLD)
	var desc: Label = _label(tile, "", Rect2(135, 59, 253, 23), 15, SECOND)
	var segments: Array[ColorRect] = []
	for i in range(8):
		segments.append(_rect(tile, Rect2(135 + i * 13, 85, 10, 4), Color("#45574b")))
	var tier: Label = _label(tile, "", Rect2(325, 9, 65, 20), 12, MUTE, BOLD, HORIZONTAL_ALIGNMENT_RIGHT)
	var buy := _button(tile, "Купить", Rect2(134, 97, 255, 33), "buy", id, "sell", "coin", 16)
	market_cards[id] = {"title": title, "desc": desc, "steps": segments, "art": art, "buy": buy, "tier": tier}


func _build_pause(parent: Control) -> void:
	var panel := _panel(parent, Rect2(381, 85, 518, 526), Color("#182322"), Color("#67786e"), 11, 10)
	_eyebrow(panel, "Д О   Я Д Р А    /    0 1", 28, 22, 260)
	_label(panel, "Пауза", Rect2(27, 40, 335, 58), 48, TXT, DISPLAY)
	widgets.pause_audio = _button(panel, "", Rect2(392, 25, 46, 46), "sound", "", "dark", "sound")
	_button(panel, "", Rect2(445, 25, 46, 46), "resume", "", "dark", "close")
	_rect(panel, Rect2(28, 108, 462, 1), Color("#495d54"))
	_chip(panel, "WASD", "Движение", 28, 122, 207)
	_chip(panel, "Мышь", "Осмотреться", 257, 122, 230)
	_chip(panel, "ЛКМ", "Копать", 28, 157, 207)
	_chip(panel, "Пробел", "Прыжок", 257, 157, 230)
	_chip(panel, "Shift", "Бег", 28, 192, 207)
	_chip(panel, "F", "Фонарь", 257, 192, 230)
	_chip(panel, "R", "Лифт", 28, 227, 207)
	_chip(panel, "E", "Магазин на базе", 257, 227, 230)
	_chip(panel, "Q", "Копать вниз", 28, 262, 207)
	_chip(panel, "M", "Звук", 257, 262, 230)
	_rect(panel, Rect2(28, 304, 462, 1), Color("#495d54"))
	widgets.quality_btn = _button(panel, "Графика", Rect2(28, 325, 462, 42), "quality", "", "dark", "gear", 16)
	_label(panel, "F1 в игре меняет качество графики", Rect2(27, 371, 464, 22), 14, MUTE, BODY, HORIZONTAL_ALIGNMENT_CENTER)
	_button(panel, "Продолжить", Rect2(28, 408, 462, 50), "resume", "", "gold", "play", 20)
	_button(panel, "Начать заново", Rect2(28, 469, 462, 33), "_confirm", "", "bare", "", 15)


func _build_win(parent: Control) -> void:
	var panel := _panel(parent, Rect2(374, 96, 532, 528), Color("#251f1a"), Color("#9b724e"), 12, 12)
	var diagram := _icon(panel, "core", Rect2(172, 27, 188, 188))
	diagram.tooltip_text = "Центр Земли"
	_label(panel, "6 371 КМ     /     ЦЕЛЬ ДОСТИГНУТА", Rect2(16, 232, 500, 22), 14, GOLD_BRIGHT, BOLD, HORIZONTAL_ALIGNMENT_CENTER)
	_label(panel, "Ты в центре Земли!", Rect2(20, 251, 492, 69), 47, TXT, DISPLAY, HORIZONTAL_ALIGNMENT_CENTER)
	widgets.win_detail = _label(panel, "", Rect2(14, 332, 504, 34), 17, SECOND, BODY, HORIZONTAL_ALIGNMENT_CENTER)
	_button(panel, "Продолжить исследование", Rect2(28, 392, 476, 51), "close", "", "gold", "play", 19)
	_button(panel, "Новая экспедиция", Rect2(28, 458, 476, 42), "_confirm", "", "bare", "", 16)


func _build_toast() -> void:
	_toast_box = _panel(_stage, Rect2(360, 25, 560, 42), Color("#11201df4"), Color("#617b6c"), 6, 6)
	_toast_icon = _icon(_toast_box, "signal", Rect2(14, 8, 24, 24), GOLD_BRIGHT)
	_toast_label = _label(_toast_box, "", Rect2(49, 0, 494, 40), 16, GOLD_BRIGHT, BOLD)
	_toast_box.hide()


func _build_confirm() -> void:
	_confirmation = _group(_stage, "Reset", Rect2(Vector2.ZERO, VIEW))
	_confirmation.mouse_filter = Control.MOUSE_FILTER_STOP
	var shade := _rect(_confirmation, Rect2(Vector2.ZERO, VIEW), Color(0.02, 0.029, 0.027, .76))
	shade.mouse_filter = Control.MOUSE_FILTER_STOP
	var panel := _panel(_confirmation, Rect2(376, 232, 528, 260), Color("#222d2a"), Color("#8a5e4b"), 11, 10)
	_eyebrow(panel, "Н О В А Я   Э К С П Е Д И Ц И Я", 25, 20, 471, GOLD_BRIGHT)
	_label(panel, "Начать заново?", Rect2(24, 34, 480, 61), 43, TXT, DISPLAY)
	_label(panel, "Текущая шахта, добыча и купленные\nулучшения будут потеряны.", Rect2(25, 107, 472, 59), 20, SECOND)
	_cancel_reset_btn = _button(panel, "Отмена", Rect2(25, 188, 228, 47), "_cancel")
	_confirm_reset_btn = _button(panel, "Сбросить прогресс", Rect2(261, 188, 241, 47), "reset", "", "danger")
	for node: Button in [_cancel_reset_btn, _confirm_reset_btn]:
		var other := _cancel_reset_btn if node == _confirm_reset_btn else _confirm_reset_btn
		var path := node.get_path_to(other)
		node.focus_next = path
		node.focus_previous = path
		node.focus_neighbor_left = path
		node.focus_neighbor_right = path
		node.focus_neighbor_top = path
		node.focus_neighbor_bottom = path
	_confirmation.hide()


func _glyph(id: String) -> Texture2D:
	if glyph_cache.has(id):
		return glyph_cache[id]
	var art := ""
	var vb := "0 0 32 32"
	var stroke := 'fill="none" stroke="#fff" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"'
	match id:
		"strata":
			art = '<path d="m2 14 14-7 14 7-14 7Z"/><path d="m2 19 14 7 14-7m-28 5 14 7 14-7" opacity=".48"/><path d="M16 1v12m-4-4 4 4 4-4"/>'
		"bag":
			art = '<path d="M10 7h12l5 5v15q0 2-2 2H7q-2 0-2-2V12ZM12 7V5q0-2 2-2h4q2 0 2 2v2M10 29V17h12v12m-12-8h12m-8-9h4"/>'
		"coin":
			art = '<circle cx="16" cy="16" r="11"/><circle cx="16" cy="16" r="8" opacity=".42"/><path d="m16 9 5 7-5 7-5-7Z" fill="#fff" stroke="none"/>'
		"reticle":
			art = '<circle cx="16" cy="16" r="3" fill="#040d0d" opacity=".33"/><path d="M16 5v6m0 10v6m-11-11h6m10 0h6" stroke="#122019" stroke-width="3.4" opacity=".63"/><path d="M16 5v6m0 10v6m-11-11h6m10 0h6" stroke-width="1.6" opacity=".91"/><circle cx="16" cy="16" r="1.4" fill="#fff" stroke="none"/>'
		"indicator":
			art = '<path d="M2 16 13 5v9h15v4H13v9Z" fill="#faf6df" stroke="#14291d" stroke-width="1.3"/>'
		"gear":
			art = '<path d="m13 4-.5 4-3 1.5-3.5-1.5-3 5 3 2v3l-3 2 3 5 3.5-1.5 3 1.5.5 4h6l.5-4 3-1.5L26 25l3-5-3-2v-3l3-2-3-5-3.5 1.5-3-1.5L19 4Z"/><circle cx="16" cy="16" r="4"/>'
		"lift":
			art = '<path d="M4 5v22M28 5v22M9 13l7-6 7 6m-14 6 7 6 7-6"/>'
		"down":
			art = '<path d="M16 4v24m-8-7 8 7 8-7" stroke-width="2.8"/>'
		"play":
			art = '<path d="M10 6v20l16-10Z" fill="#fff"/>'
		"close":
			art = '<path d="m8 8 16 16m0-16L8 24" stroke-width="2.2"/>'
		"signal":
			art = '<circle cx="16" cy="16" r="12"/><path d="M16 14v8m0-12h.1" stroke-width="2.8"/>'
		"warning":
			art = '<path d="M16 4 30 27H2Z"/><path d="M16 13v6m0 4h.1" stroke-width="2.3"/>'
		"check":
			art = '<path d="m6 15 7 8 14-15" stroke-width="2.9"/>'
		"sound":
			art = '<path d="M4 12h5l7-5v18l-7-5H4Zm17-2q6 6 0 12m3-15q9 9 0 18"/>'
		"silent":
			art = '<path d="M4 12h5l7-5v18l-7-5H4Zm17 0 7 8m0-8-7 8"/>'
		"guide":
			vb = "0 0 128 128"
			art = '<circle cx="64" cy="64" r="43" stroke-dasharray="2 4"/><circle cx="64" cy="64" r="51" opacity=".54"/><path d="M4 1h18M1 4v18m123-21h-18m21 3v18M4 127h18m-21-3v-18m123 21h-18m21-3v-18M4 64h14m106 0h-14M64 4v14m0 106v-14" stroke-width="1"/>'
		"core":
			vb = "0 0 200 200"
			art = _core_art()
		_:
			vb = "0 0 120 120"
			art = _equipment_art(id)
	var image := Image.new()
	var svg := '<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="%s"><g %s>%s</g></svg>' % [vb, stroke, art]
	if image.load_svg_from_string(svg, 1.25) != Error.OK:
		push_warning("HUD icon invalid: " + id)
		return null
	var result := ImageTexture.create_from_image(image)
	glyph_cache[id] = result
	return result


func _equipment_art(id: String) -> String:
	if id.begins_with("tool"):
		var tier := clampi(int(id.trim_prefix("tool")), 0, 5)
		var metal := Color(TOOL_COLORS[tier])
		var size_mult := 0.80 + 0.06 * tier
		return ('''<defs>
<linearGradient id="steel" x1="0" x2="1" y1="0" y2=".65"><stop stop-color="#eeeade"/><stop offset=".3" stop-color="#%s"/><stop offset=".53" stop-color="#%s"/><stop offset=".72" stop-color="#%s"/><stop offset="1" stop-color="#1c2424"/></linearGradient>
<linearGradient id="wood" x1="0" x2="1" y1="0" y2=".2"><stop stop-color="#5a3b2c"/><stop offset=".25" stop-color="#dcb682"/><stop offset=".5" stop-color="#b98e60"/><stop offset=".79" stop-color="#88623e"/><stop offset="1" stop-color="#594333"/></linearGradient>
<linearGradient id="dark" x1="0" x2="1" y1="0" y2="0"><stop stop-color="#192724"/><stop offset=".42" stop-color="#53655c"/><stop offset="1" stop-color="#18231e"/></linearGradient>
</defs><g stroke="none" transform="rotate(37 60 60)">
<path d="M55 19h10v66H55Z" fill="url(#wood)" stroke="#211c12" stroke-width="1.2"/>
<path d="M55 60h10v29H55Z" fill="url(#dark)"/>
<path d="M45 4h30v16l-9 12H54l-9-12Zm6 5v9l5 8h8l5-8V9Z" fill="url(#steel)" stroke="#172320" stroke-width="1.5" fill-rule="evenodd"/>
<path d="M48 5h24v6H48Z" fill="url(#dark)"/>
<path d="M50 6h20m-20 3h20m-18 2h17" stroke="#a7a69c" opacity=".43" stroke-width=".75"/>
<g transform="translate(60 86) scale(%.3f)">
<path d="M-5-22H5v8l23 5-2 21Q17 25 0 33-17 25-26 12L-28-9l23-5Z" fill="#121816" opacity=".55" transform="translate(1.8 2.9)"/>
<path d="M-5-22H5v8l23 5-2 21Q17 25 0 33-17 25-26 12L-28-9l23-5Z" fill="url(#steel)" stroke="#17201b" stroke-width="1.5"/>
<path d="M-4-19H4v12L0 13-4 8Z" fill="#b3cac0" stroke="#434b48" stroke-width=".5"/>
<path d="m-26-8 8 18L0 30-22 15Zm51 0-7 18L0 30 22 15Z" fill="#d6d5c1" opacity=".52"/>
<path d="m-25 10 8 10L0 32l16-12 10-10" fill="none" stroke="#e8e7cf" stroke-width="1.6" opacity=".86"/>
<path d="M-19 4l8 3m4 11L9 5m7-11 4 1M-15-4l7 1m20 16 6-6" stroke="#f6e1c1" opacity=".32" stroke-width=".7"/>
</g></g>''') % [metal.lightened(.12).to_html(false), metal.darkened(.24).to_html(false), metal.to_html(false), size_mult]
	match id:
		"art_yield":
			return '''<defs><linearGradient id="rock" x1="0" y1="0" x2=".3" y2="1"><stop stop-color="#ce9c69"/><stop offset=".45" stop-color="#8f6c55"/><stop offset="1" stop-color="#594237"/></linearGradient><linearGradient id="ore"><stop stop-color="#4e817a"/><stop offset=".5" stop-color="#b6dfbe"/><stop offset="1" stop-color="#45615e"/></linearGradient></defs>
<g stroke="none"><path d="M12 76l14-24 29-13 27 3 29 39-20 24-51 4-23-11Z" fill="url(#rock)"/>
<path d="m12 76 30 6-2 27-23-11Zm44-36 26 2 24 32-38 11-25-18Z" fill="#c29473" opacity=".4"/>
<path d="M42 82 60 68l19 15-3 17-21 6Zm-26-2 14-17 12 10-10 13Z" fill="url(#ore)"/>
<path d="M65 55l13-9 12 7-4 12-16 2Zm18 35 8-7 13-5-2 10-8 9Z" fill="url(#ore)"/>
<path d="m51 78 9-10 16 12-17 4m7-27 11-8 6 1" stroke="#c1f0cc" stroke-width="1.2" opacity=".67"/>
<path d="m21 88 5 5h8m47-19 8-4 4-9m-59-5 7-3 8 2m45 47 5-4m-49 4 5-8m38-48 8 8" stroke="#272827" stroke-width="1.5" opacity=".68"/>
<path d="M15 36l7-9 9 3-5 11Zm79-11 7 2 4 8-8 3Z" fill="#a07b57"/>
<path d="M45 36l16-22 16 22H67v17H55V36Z" fill="#9fc8a8" stroke="#263c30" stroke-width="2"/>
<path d="m47 33 14-19v28h-5v-9Z" fill="#d4edd0" opacity=".53"/>
</g>'''
		"art_bag":
			return '''<defs><linearGradient id="cloth" x1="0" x2=".9" y1="0" y2="1"><stop stop-color="#d6c59c"/><stop offset=".39" stop-color="#8c9a75"/><stop offset=".67" stop-color="#637662"/><stop offset="1" stop-color="#3a4e44"/></linearGradient><linearGradient id="roll" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#9aaeb3"/><stop offset=".47" stop-color="#708d93"/><stop offset="1" stop-color="#344b50"/></linearGradient></defs>
<g stroke="none"><path d="M46 27q0-18 14-18t14 18h-6q0-12-8-12t-8 12Z" fill="#9b9b7c"/>
<path d="M21 52q-7 7-7 35l10 12 9-6V53Zm66-2h12l7 25-3 21-14 6Z" fill="#354738"/>
<path d="M34 22q26-9 49 0 9 4 12 23l-2 51q-3 14-23 16H41q-17-2-17-17V52q1-24 10-30Z" fill="url(#cloth)"/>
<path d="M28 29q28-11 58-1l9 24-17 7H41l-17-8Z" fill="url(#cloth)" stroke="#42584a" stroke-width="1.2"/>
<path d="M29 30q26-10 56-1l8 22-15 4H41l-13-5Z" fill="none" stroke="#d2d3a7" stroke-width=".8" stroke-dasharray="1.6 1.4"/>
<path d="M31 66h57v23q-6 14-19 16H45q-13-2-14-14Z" fill="#536657" stroke="#36463b" stroke-width="1.7"/>
<path d="M35 70h48l-2 14H38Z" fill="#829283"/>
<path d="M36 83h46" stroke="#c2ac75" stroke-width="2" stroke-dasharray="2 1"/>
<path d="M40 21h8v42h-8Zm31 0h8v42h-8Z" fill="#3d4237"/>
<path d="M39 50h10v8H39Zm31 0h10v8H70Z" fill="#c4d1b8" stroke="#444c3e"/>
<path d="M18 68h82q6 0 6 12t-6 13H18q-8 0-8-12t8-13Z" fill="url(#roll)" stroke="#425853" stroke-width="1.3"/>
<ellipse cx="18" cy="80.5" rx="8" ry="12" fill="#7d989b" stroke="#aac2bd" stroke-width="1.2"/>
<path d="M30 68h7v25h-7Zm52 0h7v25h-7Z" fill="#c29864"/>
<path d="m15 76 4-2 3 4-2 7-4-1m34-11 26-2" fill="none" stroke="#cad5be" stroke-width="1.1" opacity=".58"/>
</g>'''
		"art_sale":
			return '''<defs><linearGradient id="mint" x1=".2" x2=".8" y1=".1" y2=".96"><stop stop-color="#fff1b7"/><stop offset=".52" stop-color="#c18539"/><stop offset=".79" stop-color="#ffa953"/><stop offset="1" stop-color="#986c2e"/></linearGradient></defs><g transform="translate(6 6)" stroke="#735129" stroke-width="1.2">
<path d="M7 52v37q0 13 30 13t30-13V52Z" fill="#7f5228"/><path d="M9 52v31q2 17 28 17t28-17V52Z" fill="url(#mint)"/>
<path d="M8 60q30 21 58 0M8 69q30 21 58 0M8 78q30 21 58 0M8 87q28 21 58 0" fill="none" stroke="#8f5527" stroke-width="2"/>
<ellipse cx="37" cy="52" rx="29" ry="11" fill="url(#mint)" stroke="#ffe3a0" stroke-width="1.6"/>
<ellipse cx="37" cy="52" rx="23" ry="7" fill="#aa7640" stroke="#d0a571"/>
<path d="m37 47 11 5-11 5-11-5Z" fill="#e3bc77" stroke="none"/>
<circle cx="74" cy="68" r="28" fill="#78461e"/><circle cx="77" cy="64" r="28" fill="url(#mint)" stroke="#f7cc93" stroke-width="2.2"/>
<circle cx="77" cy="64" r="22" fill="#b28041" stroke="#d8a858" stroke-width="2"/>
<circle cx="77" cy="64" r="19" fill="none" stroke="#edb56d" stroke-dasharray="1 2.2"/>
<path d="m77 48 11 16-11 16-11-16Z" fill="#e9bd70"/><path d="m77 48 11 16-11 3-11-3Z" fill="#ffe9a0"/>
<path d="m67 29-4-5-5-2 5-2 3-6 2 6 6 2-6 2Zm25 5-2-6-7-3 7-3 3-8 2 8 7 3-7 3Z" fill="#fff1bf" stroke="none"/></g>'''
	return ""


func _core_art() -> String:
	return '''<defs><radialGradient id="sun" cx=".39" cy=".34" r=".64"><stop stop-color="#ffe6b2"/><stop offset=".35" stop-color="#cb7f49"/><stop offset=".72" stop-color="#914333"/><stop offset="1" stop-color="#471f22"/></radialGradient><radialGradient id="seed"><stop stop-color="#fff6c1"/><stop offset=".37" stop-color="#f9c470"/><stop offset=".63" stop-color="#fb8d4e"/><stop offset="1" stop-color="#672d2c"/></radialGradient></defs>
<g stroke="#ffc887" stroke-width=".75"><circle cx="100" cy="100" r="95" opacity=".42"/><circle cx="100" cy="100" r="90" opacity=".54" stroke-dasharray="1 5"/><path d="M100 0v20m0 161v19M0 100h20m161 0h19" opacity=".86"/><circle cx="100" cy="100" r="74" fill="url(#sun)" stroke="#da9559" stroke-width="1.6"/></g>
<g fill="none" stroke="#f6bf85" opacity=".4" stroke-width=".6"><ellipse cx="100" cy="100" rx="56" ry="74"/><ellipse cx="100" cy="100" rx="30" ry="74"/><path d="M45 55q55 17 107 1M33 76q64 19 135 1m-134 47q62 8 135-2M47 145q52 12 104-2M27 100h147m-74-74v147"/></g>
<g stroke-width="1.3"><path d="M100 100H174A74 74 0 0 1 100 174Z" fill="#523137" stroke="#db8561"/><path d="M100 100h68a68 68 0 0 1-68 68Z" fill="#863d33" stroke="#ba6946"/><path d="M100 100h56a56 56 0 0 1-56 56Z" fill="#b85c3b" stroke="#de945b"/><path d="M100 100h41a41 41 0 0 1-41 41Z" fill="#da8c49" stroke="#ffc073"/><path d="M100 100h28a28 28 0 0 1-28 28Z" fill="url(#seed)" stroke="#ffd197"/><circle cx="100" cy="100" r="6" fill="#fff3c2" stroke="#d69864" stroke-width="1.4"/></g>'''
