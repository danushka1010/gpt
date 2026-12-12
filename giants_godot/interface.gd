class_name GiantInterface
extends CanvasLayer
## All inventory state belongs to the game. The UI retains only temporary
## previews and never grants purchases or writes a save of its own.

signal appearance_changed(key: String, value: Variant)
signal preview_changed(close: bool, walking: bool)
signal preview_accessory(id: int)
signal purchase_requested(id: int)
signal start_requested
signal resume_requested
signal editor_requested
signal open_editor_requested
signal shuffle_requested
signal sound_toggled(enabled: bool)
signal pause_requested
signal quality_toggled
signal move_input(stick: Vector2, sprint: bool)

const INK := Color("#161c1e")
const PANEL := Color("#172023fa")
const INNER := Color("#101719df")
const IVORY := Color("#f6f1e6")
const MUTED := Color("#c3c5b9")
const EDGE := Color("#4a5351")
const GOLD := Color("#edb666")
const BRIGHT := Color("#ffda96")
const PINE := Color("#88c5ad")
const PRICES := [0,45,90,140]
const HAIR := ["Налысо", "Зачёс назад", "Пучок", "Грива"]
const BEARD := ["Гладко", "Щетина", "Пышная", "Две косы"]
const ITEMS := ["Без украшений", "Зуб на шнурке", "Костяные бусины", "Венок из перьев"]
const KEYS := ["skin", "hair", "eyes"]
const COLORS := [
	["#e2ae91", "#b58063", "#a2664d", "#80513c", "#563a2d"],
	["#231c1a", "#3a271f", "#944b31", "#ad854f", "#a9a29a"],
	["#79908a", "#638cab", "#808953", "#946632", "#706084"]
]
const CAPTIONS := ["Кожа", "Цвет волос", "Глаза"]
const TYPEFACE := "res://ui_assets/Plex-Regular.ttf"
const HEADLINE := "res://ui_assets/Playfair-Bold.ttf"

# Small illustrated marks are vectors in Godot's own canvas, not font glyphs.
class Mark extends Control:
	var glyph: String
	var ink: Color
	func _init(id: String, color: Color) -> void:
		glyph = id
		ink = color
		mouse_filter = Control.MOUSE_FILTER_IGNORE
	func _path(points: Array, width: float = 1.5) -> void:
		draw_polyline(PackedVector2Array(points), ink, width, true)
	func _draw() -> void:
		var s := minf(size.x, size.y) / 24.0
		draw_set_transform(size * 0.5 - Vector2.ONE * (12 * s), 0.0, Vector2.ONE * s)
		var mid := Vector2(12,12)
		match glyph:
			"mark":
				draw_arc(mid, 11, 0.0, TAU, 48, ink, 0.65, true)
				_path([Vector2(3,16), Vector2(8.2,8.5), Vector2(10,11), Vector2(13,5.7), Vector2(21,16)],1.05)
				_path([Vector2(7,16), Vector2(11,12.7), Vector2(13.5,16), Vector2(17,12.8)],1.05)
				draw_circle(Vector2(12,18.6), 0.9, ink, true, -1.0, true)
			"coin":
				draw_circle(mid, 10.5, ink, true, -1, true)
				draw_arc(mid, 8.4, 0.0, TAU, 44, Color("#815022"), 1.0, true)
				draw_colored_polygon(PackedVector2Array([Vector2(12,5.2), Vector2(16.5,12), Vector2(12,18.8), Vector2(7.5,12)]), Color("#805125"))
				draw_line(Vector2(12,7),Vector2(12,17),ink,1.2,true)
			"sound","muted":
				_path([Vector2(3,9), Vector2(6.5,9), Vector2(11,5), Vector2(11,19), Vector2(6.5,15), Vector2(3,15), Vector2(3,9)])
				if glyph == "sound":
					draw_arc(Vector2(12,12),5,-0.98,0.98,18,ink,1.5,true)
					draw_arc(Vector2(12,12),9,-0.98,0.98,18,ink,1.5,true)
				else:
					draw_line(Vector2(15,9),Vector2(21,15),ink,1.6,true)
					draw_line(Vector2(15,15),Vector2(21,9),ink,1.6,true)
			"pause":
				draw_rect(Rect2(6,5,3.5,14),ink)
				draw_rect(Rect2(14.5,5,3.5,14),ink)
			"back","next","go":
				var dr := -1 if glyph == "back" else 1
				var x := 15 if glyph == "go" else 12
				if glyph == "go":
					draw_line(Vector2(2,12),Vector2(19,12),ink,1.7,true)
				_path([Vector2(x-dr*3,6), Vector2(x+dr*3,12), Vector2(x-dr*3,18)],1.8)
			"shuffle":
				_path([Vector2(2,7), Vector2(7,7), Vector2(16,17), Vector2(22,17)])
				_path([Vector2(2,17), Vector2(7,17), Vector2(16,7), Vector2(22,7)])
				_path([Vector2(18,3), Vector2(22,7), Vector2(18,11)])
				_path([Vector2(18,13), Vector2(22,17), Vector2(18,21)])
			"look":
				_path([Vector2(1,12),Vector2(6,7),Vector2(12,5.4),Vector2(18,7),Vector2(23,12),Vector2(18,17),Vector2(12,18.6),Vector2(6,17),Vector2(1,12)],1.45)
				draw_arc(mid,3.3,0,TAU,20,ink,1.7,true)
			"gem":
				_path([Vector2(7,2),Vector2(17,2),Vector2(22,9),Vector2(12,22),Vector2(2,9),Vector2(7,2)],1.4)
				_path([Vector2(7,2),Vector2(9,9),Vector2(12,22),Vector2(15,9),Vector2(17,2)],1.0)
				draw_line(Vector2(2,9),Vector2(22,9),ink,1.1,true)
			"tree":
				_path([Vector2(12,2),Vector2(6,10),Vector2(9,10),Vector2(4,17),Vector2(20,17),Vector2(15,10),Vector2(18,10),Vector2(12,2)])
				draw_line(Vector2(12,17),Vector2(12,22),ink,1.5,true)
			"bare":
				draw_arc(mid,8.5,0,TAU,32,ink,1.4,true)
				draw_line(Vector2(6,18),Vector2(18,6),ink,1.5,true)
			"rings":
				for x in [6,18]:
					draw_arc(Vector2(x,12),4.3,-1.45,4.07,30,ink,2.1,true)
					draw_circle(Vector2(x,5),1.4,ink,true,-1.0,true)
			"circlet":
				_path([Vector2(2,8),Vector2(8,10),Vector2(12,6),Vector2(16,10),Vector2(22,8),Vector2(21,15),Vector2(12,18),Vector2(3,15),Vector2(2,8)])
				_path([Vector2(12,6),Vector2(16,10),Vector2(12,15),Vector2(8,10),Vector2(12,6)])
			"horns":
				_path([Vector2(7,15),Vector2(3,11),Vector2(2,4),Vector2(6,9),Vector2(12,11),Vector2(18,9),Vector2(22,4),Vector2(21,11),Vector2(17,15),Vector2(17,19),Vector2(7,19),Vector2(7,15)])
				draw_line(Vector2(7,15),Vector2(17,15),ink,1.5,true)
			"palette":
				for a in range(24):
					draw_arc(mid,8.1,TAU*a/24.0,TAU*(a+1.13)/24.0,3,Color.from_hsv(a/24.0,0.6,0.94),3.0,true)
				draw_line(Vector2(8,12),Vector2(16,12),ink,1.4,true)
				draw_line(Vector2(12,8),Vector2(12,16),ink,1.4,true)
			"wheel":
				draw_arc(Vector2(12,8.7),6.7,PI,TAU,20,ink,1.5,true)
				draw_arc(Vector2(12,15.3),6.7,0,PI,20,ink,1.5,true)
				for x in [5.3,18.7]:
					draw_line(Vector2(x,8.7),Vector2(x,15.3),ink,1.5,true)
				draw_line(Vector2(12,5),Vector2(12,11),ink,2.4,true)

var _root: Control
var _shade: ColorRect
var _stage: Control
var _top: Control
var _wallet: Label
var _sound_icon: Mark
var _pause_button: Button
var _editor: Control
var _panel: Panel
var _intro: Control
var _views: Array[Button] = []
var _tabs: Array[Button] = []
var _appearance: Control
var _shop: Control
var _pickers: Dictionary = {}
var _selection: Dictionary = {}
var _style_names: Dictionary = {}
var _buy: Array[Button] = []
var _try: Array[Button] = []
var _shop_hint: Label
var _guide: Control
var _hud: Control
var _zone: Label
var _amber: Label
var _trees: Label
var _bar: ColorRect
var _enter: Button
var _keys: Control
var _pad: Control
var _knob: Panel
var _pad_caption: Label
var _touch_mode := false
var _finger := -1
var _paused: Control
var _dialog: Panel
var _toast: Panel
var _toast_label: Label
var _tween: Tween
var _zoom: Label
var _zoom_tween: Tween
var _mode := "editor"
var _tab := 0
var _preview := -1
var _view := 0
var _sound_on := true
var _font: Font
var _head: Font
var _heavy: Font
var _data: Dictionary = {
	"money":25, "owned":[0], "sound":true,
	"appearance":{"skin":"#b58063","hair":"#3a271f","eyes":"#79908a","hairstyle":1,"beard":2,"accessory":0}
}
var _last_progress: Array = []


func _ready() -> void:
	process_mode = Node.PROCESS_MODE_ALWAYS
	layer = 8
	# Resource fallback keeps this script testable on a first headless import.
	_font = load(TYPEFACE) if ResourceLoader.exists(TYPEFACE) else ThemeDB.fallback_font
	_head = load(HEADLINE) if ResourceLoader.exists(HEADLINE) else ThemeDB.fallback_font
	var bold := FontVariation.new()
	bold.base_font = _font
	bold.variation_embolden = 0.66
	_heavy = bold
	_root = Control.new()
	_root.name = "GiantUI"
	_root.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(_root)
	_root.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	_shade = ColorRect.new()
	_shade.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_root.add_child(_shade)
	_shade.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	var shade := Shader.new()
	shade.code = """
shader_type canvas_item;
render_mode unshaded;
uniform int stage = 0;
void fragment() {
	vec2 p = UV;
	float v = 0.55*pow(abs(p.y-0.5)*2.0, 6.0);
	float a = v * 0.74;
	if (stage==0) {
		a = max(v,0.75*(1.0-smoothstep(0.02,0.36,p.x)));
		a = max(a,0.50*smoothstep(0.73,1.0,p.x));
	} else if (stage==2) {
		a = 0.72;
	}
	COLOR = vec4(0.018,0.032,0.037,a);
}
"""
	var matte := ShaderMaterial.new()
	matte.shader = shade
	_shade.material = matte
	_stage = _group(_root,"Canvas",Rect2(0,0,1280,720))
	_build_header()
	_build_editor()
	_build_hud()
	_build_pause()
	_build_toast()
	_layout()
	_root.resized.connect(_layout)
	set_profile(_data)
	set_mode(_mode)
	set_progress(0,14,0,true,false)


func _group(parent: Node, title: String, r: Rect2) -> Control:
	var group := Control.new()
	group.name = title
	group.mouse_filter = Control.MOUSE_FILTER_IGNORE
	parent.add_child(group)
	group.position = r.position
	group.size = r.size
	return group


func _style(bg: Color, border: Color, radius: int, width: int = 1, shadow: int = 0) -> StyleBoxFlat:
	var box := StyleBoxFlat.new()
	box.bg_color = bg
	box.border_color = border
	box.set_corner_radius_all(radius)
	box.set_border_width_all(width)
	box.shadow_size = shadow
	if shadow > 0:
		box.shadow_color = Color(0,0,0,0.28)
		box.shadow_offset = Vector2(0,5)
	return box


func _box(parent: Control,title: String,r: Rect2,bg: Color,edge: Color,radius: int,shadow: int = 0,stop: bool = false) -> Panel:
	var plate := Panel.new()
	plate.name = title
	plate.mouse_filter = Control.MOUSE_FILTER_STOP if stop else Control.MOUSE_FILTER_IGNORE
	plate.mouse_force_pass_scroll_events = false
	plate.add_theme_stylebox_override("panel",_style(bg,edge,radius,1,shadow))
	parent.add_child(plate)
	plate.position = r.position
	plate.size = r.size
	return plate


func _flat(parent: Control, r: Rect2, color: Color) -> ColorRect:
	var mark := ColorRect.new()
	mark.mouse_filter = Control.MOUSE_FILTER_IGNORE
	mark.color = color
	parent.add_child(mark)
	mark.position = r.position
	mark.size = r.size
	return mark


func _label(parent: Control, txt: String, r: Rect2, pt: int = 15, color: Color = IVORY, font: Font = null, align: HorizontalAlignment = HORIZONTAL_ALIGNMENT_LEFT, shadow: bool = false) -> Label:
	var lab := Label.new()
	lab.text = txt
	lab.mouse_filter = Control.MOUSE_FILTER_IGNORE
	lab.add_theme_font_override("font",font if font != null else _font)
	lab.add_theme_font_size_override("font_size",pt)
	lab.add_theme_color_override("font_color",color)
	if shadow:
		lab.add_theme_color_override("font_shadow_color",Color(0,0,0,0.46))
		lab.add_theme_constant_override("shadow_offset_x",1)
		lab.add_theme_constant_override("shadow_offset_y",1)
	lab.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	lab.horizontal_alignment = align
	parent.add_child(lab)
	lab.position = r.position
	lab.size = r.size
	return lab


func _icon(parent: Control, what: String, tint: Color, r: Rect2) -> Mark:
	var symbol := Mark.new(what,tint)
	parent.add_child(symbol)
	symbol.position = r.position
	symbol.size = r.size
	return symbol


func _btn(parent: Control,title: String,caption: String,r: Rect2,action: Callable,pt: int = 15) -> Button:
	var b := Button.new()
	b.name = title
	b.text = caption
	b.mouse_default_cursor_shape = Control.CURSOR_POINTING_HAND
	b.focus_mode = Control.FOCUS_CLICK
	b.mouse_force_pass_scroll_events = false
	b.add_theme_font_override("font",_heavy)
	b.add_theme_font_size_override("font_size",pt)
	b.add_theme_stylebox_override("focus",StyleBoxEmpty.new())
	b.pressed.connect(action)
	parent.add_child(b)
	b.position = r.position
	_skin_button(b,false)
	b.size = r.size
	return b


func _skin_button(b: Button, active: bool, primary: bool = false) -> void:
	var foreground := INK if primary else (BRIGHT if active else IVORY)
	var background := GOLD if primary else (Color("#443522") if active else Color("#202a2d"))
	var border := BRIGHT if primary else (Color("#ad7d43") if active else EDGE)
	var over := Color("#f5c887") if primary else Color("#364143")
	b.add_theme_stylebox_override("normal",_style(background,border,7))
	b.add_theme_stylebox_override("hover",_style(over,GOLD,7))
	b.add_theme_stylebox_override("pressed",_style(Color("#d89c51") if primary else Color("#51412e"),BRIGHT,7))
	b.add_theme_stylebox_override("disabled",_style(Color("#1a2728"),Color("#364845"),7))
	b.add_theme_color_override("font_color",foreground)
	b.add_theme_color_override("font_hover_color",INK if primary else BRIGHT)
	b.add_theme_color_override("font_pressed_color",INK if primary else BRIGHT)
	b.add_theme_color_override("font_disabled_color",PINE)


func _build_header() -> void:
	_top = _group(_stage,"Header",Rect2(0,0,1280,72))
	_icon(_top,"mark",GOLD,Rect2(34,23,43,43))
	_label(_top,"В Е Л И К А Н Ы",Rect2(90,21,215,27),18,IVORY,_heavy,0,true)
	_label(_top,"КАМЕННАЯ КОЛЫБЕЛЬ",Rect2(90,47,220,16),12,MUTED,_font,0,true)
	var wallet := _box(_top,"Wallet",Rect2(0,23,116,42),Color("#10181aed"),Color("#736142"),9)
	_icon(wallet,"coin",GOLD,Rect2(11,9,24,24))
	_wallet = _label(wallet,"$ 25",Rect2(38,4,66,34),17,BRIGHT,_heavy,HORIZONTAL_ALIGNMENT_CENTER)
	var audio := _btn(_top,"Sound","",Rect2(0,23,42,42),_on_sound)
	_sound_icon = _icon(audio,"sound",IVORY,Rect2(10,10,22,22))
	_pause_button = _btn(_top,"Pause","",Rect2(0,23,42,42),func():pause_requested.emit())
	_pause_button.tooltip_text = "Пауза  ·  Esc"
	_icon(_pause_button,"pause",IVORY,Rect2(10,10,22,22))


func _build_editor() -> void:
	_editor = _group(_stage,"Editor",Rect2(0,0,1280,720))
	_intro = _group(_editor,"Legend",Rect2(38,194,310,286))
	_flat(_intro, Rect2(0,11,24,2),GOLD)
	_label(_intro,"ГЛАВА I    /    ПЕЩЕРА",Rect2(34,0,245,25),13,GOLD,_heavy,0,true)
	_label(_intro,"Первый",Rect2(-2,33,300,64),49,IVORY,_head,0,true)
	_label(_intro,"великан",Rect2(-2,86,300,64),49,IVORY,_head,0,true)
	_label(_intro,"Подбери облик и выйди в лес.\nДеревья не преградят тебе путь.",Rect2(0,166,320,50),16,IVORY,_font,0,true)
	for j in range(3):
		var captions := ["В полный рост","Лицо","Походка"]
		var positions := [0,132,208]
		var widths := [124,68,91]
		var option := _btn(_intro,"View%d" % j,captions[j],Rect2(positions[j],240,widths[j],37),_view_selected.bind(j),14)
		_views.append(option)
	_guide = _group(_editor,"Guide",Rect2(36,658,512,38))
	_icon(_guide,"wheel",GOLD,Rect2(0,6,23,23))
	_label(_guide,"Потяни мышью, чтобы повернуть. Колесо меняет масштаб.",Rect2(29,0,486,35),14,IVORY,_font,0,true)
	_panel = _box(_editor,"Workshop",Rect2(896,89,350,557),PANEL,Color("#806945"),14,17,true)
	_flat(_panel,Rect2(23,0,68,3),GOLD)
	_label(_panel,"ПЕЩЕРНАЯ МАСТЕРСКАЯ",Rect2(23,16,296,19),12,GOLD,_heavy)
	_label(_panel,"Твой облик",Rect2(22,34,312,46),32,IVORY,_head)
	for i in range(2):
		_tabs.append(_btn(_panel,["AppearanceTab","ShopTab"][i],["Внешность","Лавка"][i],Rect2(22+156*i,94,150,37),_switch_tab.bind(i),15))
	_appearance = _group(_panel,"Appearance",Rect2(22,145,306,322))
	_shop = _group(_panel,"Shop",Rect2(22,145,306,322))
	_build_colors()
	_build_shop()
	_flat(_panel, Rect2(22,468,306,1),EDGE)
	var enter := _btn(_panel,"Start","Выйти в лес",Rect2(22,486,306,50),_on_start,19)
	_skin_button(enter,false,true)
	_icon(enter,"go",INK,Rect2(264,13,24,24))
	_switch_tab(0)
	_select_view_style()


func _build_colors() -> void:
	for i in range(3):
		var key: String = KEYS[i]
		var y := i*42
		_label(_appearance,CAPTIONS[i],Rect2(0,y,97,35),15)
		for j in range(5):
			var hue: String = COLORS[i][j]
			var dot := _btn(_appearance,"%s_%d" % [key,j],"",Rect2(100+35*j,y+3,29,29),_pick.bind(key,hue),12)
			dot.tooltip_text = "%s: %s" % [CAPTIONS[i],hue]
			dot.add_theme_stylebox_override("normal",_style(Color(hue),Color("#88918d"),15,1))
			dot.add_theme_stylebox_override("hover",_style(Color(hue),BRIGHT,15,2))
			dot.add_theme_stylebox_override("pressed",_style(Color(hue),IVORY,15,3))
		var cp := ColorPickerButton.new()
		cp.name = key+"Custom"
		cp.edit_alpha = false
		cp.self_modulate = Color.TRANSPARENT
		cp.custom_minimum_size = Vector2(29,29)
		cp.add_theme_stylebox_override("normal",_style(INNER,EDGE,15,1))
		cp.add_theme_stylebox_override("hover",_style(INNER,GOLD,15,1))
		cp.add_theme_stylebox_override("pressed",_style(INNER,BRIGHT,15,1))
		cp.add_theme_stylebox_override("focus",StyleBoxEmpty.new())
		cp.mouse_default_cursor_shape = Control.CURSOR_POINTING_HAND
		cp.tooltip_text = "%s: свой цвет" % CAPTIONS[i]
		cp.mouse_force_pass_scroll_events = false
		_appearance.add_child(cp)
		cp.position = Vector2(275,y+3)
		cp.size = Vector2(29,29)
		var overlay := _box(cp,"CustomShade",Rect2(0,0,29,29),INK,EDGE,15)
		_icon(overlay,"palette",IVORY,Rect2(1,1,27,27))
		cp.color_changed.connect(_custom_color.bind(key))
		_pickers[key] = cp
		var picker := cp.get_picker()
		picker.color_mode = ColorPicker.MODE_RGB
		picker.picker_shape = ColorPicker.SHAPE_OKHSL_CIRCLE
		picker.hex_visible = true
		picker.presets_visible = false
		picker.sliders_visible = false
		picker.color_modes_visible = false
		picker.sampler_visible = false
		var ring := _box(_appearance,key+"Ring",Rect2(97,y,35,35),Color.TRANSPARENT,GOLD,18)
		_selection[key] = ring
	_flat(_appearance,Rect2(0,132,306,1),EDGE)
	for j in range(2):
		var key: String = ["hairstyle","beard"][j]
		var y := 151+49*j
		_label(_appearance,["Причёска","Борода"][j],Rect2(0,y,97,36),15)
		var prev := _btn(_appearance,key+"Prev","",Rect2(99,y,33,36),_cycle.bind(key,-1))
		_icon(prev,"back",IVORY,Rect2(6,7,21,21))
		_style_names[key] = _label(_appearance,"",Rect2(132,y,141,36),15,BRIGHT,_heavy,HORIZONTAL_ALIGNMENT_CENTER)
		var next := _btn(_appearance,key+"Next","",Rect2(273,y,33,36),_cycle.bind(key,1))
		_icon(next,"next",IVORY,Rect2(6,7,21,21))
	var shuffle := _btn(_appearance,"Shuffle","Случайный облик",Rect2(0,263,306,42),func():shuffle_requested.emit())
	_icon(shuffle,"shuffle",GOLD,Rect2(24,10,22,22))


func _build_shop() -> void:
	_shop_hint = _label(_shop,"",Rect2(0,0,306,47),14,MUTED)
	for j in range(4):
		var y := 54 + j*64
		_flat(_shop,Rect2(0,y,306,1),EDGE)
		_icon(_shop,["bare","rings","circlet","horns"][j],GOLD,Rect2(0,y+18,27,27))
		_label(_shop,ITEMS[j],Rect2(36,y+10,151,43),15,IVORY,_heavy)
		var trying := _btn(_shop,"Try%d" % j,"",Rect2(179,y+14,34,35),_try_item.bind(j))
		_icon(trying,"look",IVORY,Rect2(7,7,20,20))
		trying.tooltip_text = "Примерить: "+ITEMS[j]
		_try.append(trying)
		_buy.append(_btn(_shop,"Buy%d" % j,"",Rect2(219,y+14,87,35),_buy_item.bind(j),14))


func _build_hud() -> void:
	_hud = _group(_stage,"Travel",Rect2(0,0,1280,720))
	var meter := _box(_hud,"Expedition",Rect2(35,87,252,118),Color("#111c20e8"),Color("#786948"),11,6)
	_zone = _label(meter,"ПЕЩЕРА",Rect2(18,11,218,22),13,GOLD,_heavy)
	_icon(meter,"gem",GOLD,Rect2(17,38,22,22))
	_amber = _label(meter,"Янтарь: 0 / 14",Rect2(47,34,188,29),17,IVORY,_heavy)
	_icon(meter,"tree",PINE,Rect2(17,69,22,22))
	_trees = _label(meter,"Деревья: 0",Rect2(47,65,188,29),16,MUTED,_font)
	_flat(meter,Rect2(18,99,216,3),EDGE)
	_bar = _flat(meter,Rect2(18,99,0,3),GOLD)
	_enter = _btn(_hud,"WorkshopButton","В мастерскую    E",Rect2(0,90,178,39),func():open_editor_requested.emit(),15)
	_skin_button(_enter,true)
	_keys = _group(_hud,"Keys",Rect2(36,657,1055,45))
	var x := 0.0
	for item in [["WASD",57,"Идти",48],["Shift",47,"Бег",34],["Мышь",63,"Осмотр",65],["Колесо",65,"Камера",64],["Esc",39,"Пауза",52],["F1",32,"Графика",64]]:
		var key_width: int = item[1]
		var desc_width: int = item[3]
		var plate := _box(_keys,"Key"+item[0],Rect2(x,5,key_width,29),Color("#0d1618de"),Color("#8e8f80"),6)
		_label(plate,item[0],Rect2(0,0,key_width,29),14,IVORY,_heavy,HORIZONTAL_ALIGNMENT_CENTER)
		x += key_width + 8
		_label(_keys,item[2],Rect2(x,1,desc_width,36),15,IVORY,_font,0,true)
		x += desc_width + 15


	_pad = _group(_hud,"Joystick",Rect2(34,480,172,206))
	_box(_pad,"Ring",Rect2(0,0,172,172),Color("#131c1fb8"),Color("#bda16bb5"),86)
	_box(_pad,"Guide",Rect2(20,20,132,132),Color.TRANSPARENT,Color("#bda16b68"),66)
	_knob = _box(_pad,"Knob",Rect2(52,52,68,68),Color("#d2a45cd4"),BRIGHT,34)
	_pad_caption = _label(_pad,"Дальше от центра — бег",Rect2(-15,174,200,29),15,IVORY,_heavy,HORIZONTAL_ALIGNMENT_CENTER,true)
	_touch_mode = DisplayServer.is_touchscreen_available() or OS.has_feature("mobile")
	_pad.visible = _touch_mode
	_keys.visible = not _touch_mode


func _input(event: InputEvent) -> void:
	if _mode != "play" or not is_instance_valid(_pad):
		return
	if event is InputEventScreenTouch:
		if not _touch_mode:
			_touch_mode = true
			_pad.show()
			_keys.hide()
		if event.pressed and _finger < 0:
			var local: Vector2 = _pad.get_global_transform_with_canvas().affine_inverse() * event.position
			if local.distance_to(Vector2(86,86)) < 92:
				_finger = event.index
				_pad_steer(local)
				get_viewport().set_input_as_handled()
		elif not event.pressed and _finger == event.index:
			_pad_reset()
			get_viewport().set_input_as_handled()
	elif event is InputEventScreenDrag and event.index == _finger:
		var local: Vector2 = _pad.get_global_transform_with_canvas().affine_inverse() * event.position
		_pad_steer(local)
		get_viewport().set_input_as_handled()


func _pad_steer(local: Vector2) -> void:
	var diff := local - Vector2(86,86)
	var sprint := diff.length() > 74.0
	_knob.position = Vector2(52,52) + diff.limit_length(57)
	var amount := clampf((diff.length() - 7) / 48.0,0.0,1.0)
	move_input.emit(diff.normalized() * amount * Vector2(1,-1), sprint)
	_pad_caption.text = "Бег" if sprint else "Шаг"


func _pad_reset() -> void:
	if _finger == -1:
		return
	_finger = -1
	_knob.position = Vector2(52,52)
	_pad_caption.text = "Дальше от центра — бег"
	move_input.emit(Vector2.ZERO,false)


func _notification(what: int) -> void:
	if what == NOTIFICATION_WM_WINDOW_FOCUS_OUT and _finger >= 0:
		_pad_reset()


func _build_pause() -> void:
	_paused = _group(_stage,"Paused",Rect2(0,0,1280,720))
	_paused.mouse_filter = Control.MOUSE_FILTER_STOP
	_paused.mouse_force_pass_scroll_events = false
	_dialog = _box(_paused,"Dialog",Rect2(0,0,374,328),PANEL,Color("#93754a"),13,20,true)
	_icon(_dialog,"mark",GOLD,Rect2(166,20,42,42))
	_label(_dialog,"Передышка",Rect2(20,63,334,58),35,IVORY,_head,HORIZONTAL_ALIGNMENT_CENTER)
	var resume := _btn(_dialog,"Resume","Продолжить",Rect2(26,138,322,48),func():resume_requested.emit(),18)
	_skin_button(resume,false,true)
	_btn(_dialog,"Return","Вернуться в пещеру",Rect2(26,197,322,44),func():editor_requested.emit(),16)
	_btn(_dialog,"Quality","Сменить качество    F1",Rect2(26,251,322,44),func():quality_toggled.emit(),16)


func _build_toast() -> void:
	_toast = _box(_stage,"Toast",Rect2(0,0,400,48),Color("#0d191afa"),Color("#ae864d"),10,7)
	_toast_label = _label(_toast,"",Rect2(12,0,376,48),16,BRIGHT,_heavy,HORIZONTAL_ALIGNMENT_CENTER)
	_toast_label.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	_toast.visible = false
	_zoom = _label(_stage,"",Rect2(0,0,172,38),15,IVORY,_heavy,HORIZONTAL_ALIGNMENT_RIGHT,true)
	_zoom.visible = false


func _layout() -> void:
	if not is_instance_valid(_dialog) or not is_instance_valid(_zoom):
		return
	var viewport := _root.size
	if viewport.x < 1 or viewport.y < 1:
		return
	var scale_factor := minf(viewport.x / 1140.0, viewport.y / 720.0)
	var area := (viewport / scale_factor).round()
	_stage.scale = Vector2.ONE * scale_factor
	for g in [_stage,_editor,_hud,_paused]:
		g.size = area
	_top.size.x = area.x
	_panel.position = Vector2(area.x-384, (area.y-557)*0.5+6).round()
	_intro.position.y = roundf((area.y-286)*0.5)
	_guide.position.y = area.y - 60
	_keys.position.y = area.y - 63
	_pad.position.y = area.y - 230
	_dialog.position = ((area-_dialog.size)*0.5).round()
	_enter.position.x = area.x - 212
	_toast.position = Vector2(roundf((area.x-400)*0.5),area.y-128)
	_zoom.position = Vector2(area.x-207,area.y-61)
	var right_x := 34 if _mode != "play" else 84
	_top.get_node("Wallet").position.x = area.x - right_x - 166
	_top.get_node("Sound").position.x = area.x - right_x - 42
	_pause_button.position.x = area.x - 76


func set_mode(mode: String) -> void:
	if mode not in ["editor","play","pause"]:
		return
	var changed := _mode != mode
	_mode = mode
	if not is_instance_valid(_editor):
		return
	if changed:
		_pad_reset()
		_clear_preview()
		if mode == "editor":
			_view = 0
			_select_view_style()
		_zoom.hide()
		_toast.hide()
	_top.visible = mode != "pause"
	_pause_button.visible = mode == "play"
	_editor.visible = mode == "editor"
	_hud.visible = mode == "play"
	_paused.visible = mode == "pause"
	(_shade.material as ShaderMaterial).set_shader_parameter("stage",["editor","play","pause"].find(mode))
	_layout()


func set_profile(data: Dictionary) -> void:
	_data = data.duplicate(true)
	_sound_on = bool(_data.get("sound",true))
	if not is_instance_valid(_wallet):
		return
	_wallet.text = "$ %d" % int(_data.get("money",0))
	_refresh_sound()
	var look: Dictionary = _data.get("appearance",{})
	for i in range(3):
		_update_color(i,look)
	_style_names.hairstyle.text = HAIR[clampi(int(look.get("hairstyle",1)),0,3)]
	_style_names.beard.text = BEARD[clampi(int(look.get("beard",2)),0,3)]
	_refresh_shop()


func _update_color(i: int, look: Dictionary) -> void:
	var key: String = KEYS[i]
	var shade := Color.from_string(str(look.get(key, COLORS[i][0])),Color.WHITE)
	var selected: int = COLORS[i].find("#" + shade.to_html(false))
	var ring: Panel = _selection[key]
	ring.position.x = 97.0 + 35.0 * (5 if selected < 0 else selected)
	var picker: ColorPickerButton = _pickers[key]
	if not picker.get_popup().visible and not picker.color.is_equal_approx(shade):
		picker.color = shade
	var cover: Panel = picker.get_node("CustomShade")
	cover.add_theme_stylebox_override("panel",_style(shade if selected < 0 else INK,EDGE,15))
	cover.get_child(0).visible = selected >= 0


func set_progress(found: int, total: int, trees: int, near_editor: bool, in_forest: bool) -> void:
	var state := [found,total,trees,near_editor,in_forest]
	if _last_progress == state or not is_instance_valid(_zone):
		return
	_last_progress = state
	_zone.text = "ЛЕСНАЯ ЧАША" if in_forest else "ПЕЩЕРА"
	_amber.text = "Янтарь: %d / %d" % [found,total]
	_trees.text = "Снесено деревьев: %d" % trees
	_enter.visible = near_editor
	_bar.size.x = 216.0 * clampf(float(found) / maxf(float(total),1),0.0,1.0)


func set_zoom(distance: float) -> void:
	if not is_instance_valid(_zoom) or _mode == "pause":
		return
	_zoom.text = "Камера   %.1f м" % distance
	_zoom.visible = true
	_zoom.modulate.a = 1.0
	if _zoom_tween != null:
		_zoom_tween.kill()
	_zoom_tween = create_tween()
	_zoom_tween.tween_interval(1.1)
	_zoom_tween.tween_property(_zoom,"modulate:a",0.0,0.25)
	_zoom_tween.tween_callback(_zoom.hide)


func notify(message: String) -> void:
	if not is_instance_valid(_toast) or message.is_empty():
		return
	if _tween != null:
		_tween.kill()
	_toast_label.text = message
	_toast.size.y = 68.0 if message.length()>40 else 48.0
	_toast_label.size.y = _toast.size.y
	_toast.visible = true
	_toast.modulate.a = 0.0
	_tween = create_tween()
	_tween.tween_property(_toast,"modulate:a",1.0,0.10)
	_tween.tween_interval(2.20)
	_tween.tween_property(_toast,"modulate:a",0.0,0.22)
	_tween.tween_callback(_toast.hide)


func _on_sound() -> void:
	_sound_on = not _sound_on
	_refresh_sound()
	sound_toggled.emit(_sound_on)


func _refresh_sound() -> void:
	_sound_icon.glyph = "sound" if _sound_on else "muted"
	_sound_icon.queue_redraw()
	_sound_icon.get_parent().tooltip_text = "Выключить звук" if _sound_on else "Включить звук"


func _pick(key: String, hue: String) -> void:
	_data.appearance[key] = hue
	_update_color(KEYS.find(key),_data.appearance)
	appearance_changed.emit(key,hue)


func _custom_color(color: Color, key: String) -> void:
	_pick(key,"#"+color.to_html(false))


func _cycle(key: String, direction: int) -> void:
	var current := int(_data.get("appearance",{}).get(key,0))
	var next := posmod(current + direction,4)
	_data.appearance[key] = next
	_style_names[key].text = HAIR[next] if key == "hairstyle" else BEARD[next]
	appearance_changed.emit(key,next)


func _view_selected(id: int) -> void:
	_view = id if id != 2 or _view != 2 else 0
	_select_view_style()
	preview_changed.emit(_view==1,_view==2)


func _select_view_style() -> void:
	for j in range(_views.size()):
		_skin_button(_views[j],_view==j)


func _switch_tab(tab: int) -> void:
	_tab = tab
	_appearance.visible = tab == 0
	_shop.visible = tab == 1
	if _tab == 0:
		_clear_preview()
	for j in range(_tabs.size()):
		_skin_button(_tabs[j],j==_tab)
	_refresh_shop()


func _refresh_shop() -> void:
	var equipped := int(_data.get("appearance",{}).get("accessory",0))
	var owned: Array = _data.get("owned",[0])
	for j in range(_buy.size()):
		var free := j == 0 or owned.has(j)
		_buy[j].disabled = equipped == j
		_buy[j].text = "Надето" if equipped == j else ("Надеть" if free else "$ %d" % PRICES[j])
		_buy[j].tooltip_text = _buy[j].text if free else "Купить за $ %d" % PRICES[j]
		_skin_button(_buy[j],not free)
		_skin_button(_try[j],_preview==j)
	if _preview >= 0:
		_shop_hint.text = "Примерка: %s.\nНажми на глаз ещё раз, чтобы снять." % ITEMS[_preview]
	else:
		_shop_hint.text = "Собирай янтарь в лесу и получай $.\nНажми на глаз, чтобы примерить."


func _clear_preview() -> void:
	if _preview != -1:
		_preview = -1
		preview_accessory.emit(-1)
		_refresh_shop()


func _try_item(id: int) -> void:
	if _preview == id:
		_clear_preview()
		return
	_preview = id
	preview_accessory.emit(id)
	_view_selected(1)
	_refresh_shop()


func _buy_item(id: int) -> void:
	_clear_preview()
	purchase_requested.emit(id)
	_view_selected(1)


func _on_start() -> void:
	_clear_preview()
	start_requested.emit()
