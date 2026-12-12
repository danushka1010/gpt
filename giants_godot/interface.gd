class_name GiantInterface
extends CanvasLayer
## Four views over the real 3D scene. Progress, cosmetics and saves belong to Main.

signal appearance_changed(key: String, value: Variant)
signal preview_changed(close: bool, walking: bool)
signal customize_requested
signal menu_requested
signal multiplayer_requested
signal new_world_requested
signal consume_requested
signal start_requested
signal resume_requested
signal editor_requested
signal open_editor_requested
signal shuffle_requested
signal sound_toggled(enabled: bool)
signal pause_requested
signal quality_toggled
signal move_input(stick: Vector2, sprint: bool)

const INK := Color("#231a14")
const PANEL := Color("#202219ed")
const INNER := Color("#171a13df")
const IVORY := Color("#f0e7d5")
const MUTED := Color("#c8bc9f")
const EDGE := Color("#74684c")
const GOLD := Color("#ecc17e")
const BRIGHT := Color("#ffe0a5")
const PINE := Color("#88c5ad")
const HAIR := ["Налысо", "Зачёс назад", "Пучок", "Грива"]
const BEARD := ["Гладко", "Щетина", "Пышная", "Две косы"]
const ITEMS := ["Без украшений", "Зуб на шнурке", "Костяные бусины", "Перо в волосах"]
const HIDES := ["Охра", "Малахит", "Киноварь", "Север"]
const DYES := ["#b86a36","#227567","#a93937","#ccbd9e"]
const KEYS := ["skin", "hair", "eyes"]
const COLORS := [
	["#e5b294", "#bc805d", "#a96747", "#77472e", "#563827"],
	["#231d1c", "#563126", "#9b4a29", "#a88750", "#aeb0ae"],
	["#63a999", "#6293b3", "#888d58", "#95612f", "#705a92"]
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
	func draw_rounded_sigilline() -> void:
		var path := [Vector2(6,1), Vector2(18,1), Vector2(22,3), Vector2(23,6), Vector2(23,18), Vector2(21,22), Vector2(18,23), Vector2(6,23), Vector2(3,22), Vector2(1,18), Vector2(1,6), Vector2(3,2), Vector2(6,1)]
		_path(path,0.65)
	func _draw() -> void:
		var s := minf(size.x, size.y) / 24.0
		draw_set_transform(size * 0.5 - Vector2.ONE * (12 * s), 0.0, Vector2.ONE * s)
		var mid := Vector2(12,12)
		match glyph:
			"mark":
				draw_rounded_sigilline()
				_path([Vector2(7,7),Vector2(12,13),Vector2(17,7)],1.15)
				_path([Vector2(12,18),Vector2(12,6)],1.15)
			"play":
				draw_colored_polygon(PackedVector2Array([Vector2(5,3), Vector2(21,12), Vector2(5,21)]),ink)
			"edit":
				for i in range(3):
					var x := [8,16,10][i] as int
					var y := 5 + 7*i
					draw_line(Vector2(2,y),Vector2(x-2.5,y),ink,1.65,true)
					draw_line(Vector2(x+2.5,y),Vector2(22,y),ink,1.65,true)
					draw_arc(Vector2(x,y),2.5,0,TAU,24,ink,1.5,true)
			"people":
				draw_arc(Vector2(9,8),3.7,0,TAU,26,ink,1.65,true)
				draw_arc(Vector2(9,19),6.6,PI,TAU,26,ink,1.65,true)
				draw_arc(Vector2(16,8),3.5,-1.75,1.7,24,ink,1.65,true)
				draw_arc(Vector2(16,19),6.5,-1.5,0,22,ink,1.65,true)
			"star":
				var points := PackedVector2Array()
				for j in range(10):
					points.append(mid+Vector2.UP.rotated(j*PI/5.0)*(11.4 if j%2==0 else 5.4))
				draw_colored_polygon(points,ink)
			"broadcast":
				draw_circle(mid,2.6,ink)
				for j in [1,-1]:
					var offset := PI if j < 0 else 0.0
					for r in [6,10]:
						draw_arc(mid,r,offset-0.93,offset+0.93,20,ink,1.5,true)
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
			"tree":
				_path([Vector2(12,2),Vector2(6,10),Vector2(9,10),Vector2(4,17),Vector2(20,17),Vector2(15,10),Vector2(18,10),Vector2(12,2)])
				draw_line(Vector2(12,17),Vector2(12,22),ink,1.5,true)
			"bare":
				draw_arc(mid,8.5,0,TAU,32,ink,1.4,true)
				draw_line(Vector2(6,18),Vector2(18,6),ink,1.5,true)
			"tooth":
				_path([Vector2(2,3),Vector2(12,9),Vector2(22,3)])
				_path([Vector2(8,9),Vector2(16,9),Vector2(15,15),Vector2(10,22),Vector2(10,15),Vector2(8,9)])
				draw_line(Vector2(8,12), Vector2(15,12),ink,1.2,true)
			"beads":
				draw_arc(Vector2(12,9),9,0,PI,30,ink,1.5,true)
				for i in range(5):
					draw_circle(Vector2(12,9)+Vector2.RIGHT.rotated(i*PI/4)*9,2.6 if i==2 else 2.1,ink,true,-1,true)
			"feather":
				_path([Vector2(4,20),Vector2(18,5)],1.7)
				_path([Vector2(8,16),Vector2(8,12),Vector2(10,7),Vector2(16,3),Vector2(21,3),Vector2(20,9),Vector2(16,13),Vector2(13,13),Vector2(14,15),Vector2(8,16)])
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
var _brand: Control
var _title: Control
var _sound_icon: Mark
var _pause_button: Button
var _editor: Control
var _panel: Panel
var _intro: Control
var _views: Array[Button] = []
var _tabs: Array[Button] = []
var _appearance: Control
var _wardrobe: Control
var _pickers: Dictionary = {}
var _selection: Dictionary = {}
var _style_names: Dictionary = {}
var _gear: Array[Button] = []
var _hides: Array[Button] = []
var _guide: Control
var _hud: Control
var _zone: Label
var _guide_box: Panel
var _route_text: Label
var _height: Label
var _eaten: Label
var _stars: Array[Mark] = []
var _wanted: Label
var _alert: Panel
var _headline: Label
var _population: Label
var _news_tween: Tween
var _stunned: Panel
var _consume: Button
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
var _mode := "title"
var _tab := 0
var _view := 0
var _sound_on := true
var _font: Font
var _head: Font
var _heavy: Font
var _data: Dictionary = {
	"sound":true,
	"appearance":{"skin":"#bc805d","hair":"#563126","eyes":"#63a999","hairstyle":1,"beard":2,"accessory":0,"wrap":0}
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
		a = max(v,0.64*(1.0-smoothstep(0.02,0.32,p.x)));
		a = max(a,0.30*smoothstep(0.74,1.0,p.x));
	} else if (stage==2) {
		a = 0.72;
	} else if (stage==3) {
		a = max(v,0.84*(1.0-smoothstep(0.05,0.48,p.x)));
		a = max(a,0.22*smoothstep(0.81,1.0,p.x));
	}
	COLOR = vec4(0.040,0.046,0.027,a);
}
"""
	var matte := ShaderMaterial.new()
	matte.shader = shade
	_shade.material = matte
	_stage = _group(_root,"Canvas",Rect2(0,0,1280,720))
	_build_header()
	_build_title()
	_build_editor()
	_build_hud()
	_build_pause()
	_build_toast()
	_layout()
	_root.resized.connect(_layout)
	set_profile(_data)
	set_mode(_mode)
	set_city_status({},1.0,0,0,true)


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
	var background := GOLD if primary else (Color("#443522") if active else Color("#22251be8"))
	var border := BRIGHT if primary else (Color("#ad7d43") if active else EDGE)
	var over := Color("#f5c887") if primary else Color("#41382a")
	b.add_theme_stylebox_override("normal",_style(background,border,7))
	b.add_theme_stylebox_override("hover",_style(over,GOLD,7))
	b.add_theme_stylebox_override("pressed",_style(Color("#d89c51") if primary else Color("#51412e"),BRIGHT,7))
	b.add_theme_stylebox_override("disabled",_style(Color("#22281d"),Color("#4b5239"),7))
	b.add_theme_color_override("font_color",foreground)
	b.add_theme_color_override("font_hover_color",INK if primary else BRIGHT)
	b.add_theme_color_override("font_pressed_color",INK if primary else BRIGHT)
	b.add_theme_color_override("font_disabled_color",PINE)


func _build_header() -> void:
	_top = _group(_stage,"Header",Rect2(0,0,1280,72))
	_brand = _group(_top,"Legend",Rect2(0,0,304,72))
	_icon(_brand,"mark",GOLD,Rect2(34,23,43,43))
	_label(_brand,"В Е Л И К А Н Ы",Rect2(90,21,215,27),18,IVORY,_heavy,0,true)
	_label(_brand,"КАМЕННАЯ КОЛЫБЕЛЬ",Rect2(90,47,220,16),12,MUTED,_font,0,true)
	var audio := _btn(_top,"Sound","",Rect2(0,23,42,42),_on_sound)
	_sound_icon = _icon(audio,"sound",IVORY,Rect2(10,10,22,22))
	_pause_button = _btn(_top,"Pause","",Rect2(0,23,42,42),func():pause_requested.emit())
	_pause_button.tooltip_text = "Пауза  ·  Esc"
	_icon(_pause_button,"pause",IVORY,Rect2(10,10,22,22))


func _build_title() -> void:
	_title = _group(_stage,"Title",Rect2(65,145,420,430))
	var letters := _label(_title,"Великаны",Rect2(-4,0,405,118),80,IVORY,_head,0,true)
	letters.add_theme_constant_override("shadow_outline_size",3)
	_flat(_title,Rect2(1,129,46,1),GOLD)
	_label(_title,"К А М Е Н Н А Я    К О Л Ы Б Е Л Ь",Rect2(50,110,277,38),14,GOLD,_heavy,HORIZONTAL_ALIGNMENT_CENTER,true)
	_flat(_title,Rect2(330,129,46,1),GOLD)
	var actions := [
		["Start","Играть","play",func(): start_requested.emit()],
		["Customize","Настроить","edit",func(): customize_requested.emit()],
		["Multiplayer","Мультиплеер","people",func(): multiplayer_requested.emit()]
	]
	var reroll := _btn(_title,"Reroll","Создать новую карту",Rect2(0,437,374,47),func():new_world_requested.emit(),16)
	reroll.tooltip_text = "Изменит рельеф и поселения. Облик и рост сохранятся."
	for i in range(actions.size()):
		var record: Array = actions[i]
		var button := _btn(_title,record[0],record[1],Rect2(0,195+i*76,374,62),record[3],21)
		_skin_button(button,false,i==0)
		_icon(button,record[2],INK if i==0 else GOLD,Rect2(23,18,26,26))
		var arrow := _icon(button,"go",INK if i==0 else GOLD,Rect2(320,19,24,24))
		arrow.modulate.a = 1.0 if i==0 else 0.0
		button.mouse_entered.connect(func(): arrow.modulate.a = 1.0)
		if i!=0:
			button.mouse_exited.connect(func(): arrow.modulate.a = 0.0)


func _build_editor() -> void:
	_editor = _group(_stage,"Editor",Rect2(0,0,1280,720))
	_intro = _group(_editor,"Legend",Rect2(38,194,310,286))
	_flat(_intro, Rect2(0,11,24,2),GOLD)
	_label(_intro,"ГЛАВА I    /    ПЕЩЕРА",Rect2(34,0,245,25),13,GOLD,_heavy,0,true)
	_label(_intro,"Каменная",Rect2(-3,35,329,65),52,IVORY,_head,0,true)
	_label(_intro,"колыбель",Rect2(-3,89,329,65),52,IVORY,_head,0,true)
	_label(_intro,"Выбери облик и примерь украшения.\nИзменения сохранятся автоматически.",Rect2(0,166,320,50),16,IVORY,_font,0,true)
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
	_label(_panel,"Твой великан",Rect2(22,34,312,46),32,IVORY,_head)
	for i in range(2):
		_tabs.append(_btn(_panel,["AppearanceTab","WardrobeTab"][i],["Внешность","Одежда"][i],Rect2(22+156*i,94,150,37),_switch_tab.bind(i),15))
	_appearance = _group(_panel,"Appearance",Rect2(22,145,306,322))
	_wardrobe = _group(_panel,"Wardrobe",Rect2(22,145,306,322))
	_build_colors()
	_build_wardrobe()
	_flat(_panel, Rect2(22,468,306,1),EDGE)
	var menu := _btn(_panel,"Back","Меню",Rect2(22,486,106,50),func():menu_requested.emit(),16)
	_icon(menu,"back",GOLD,Rect2(4,14,20,22))
	var enter := _btn(_panel,"Start","Играть",Rect2(140,486,188,50),func():start_requested.emit(),18)
	_skin_button(enter,false,true)
	_icon(enter,"go",INK,Rect2(146,13,24,24))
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


func _build_wardrobe() -> void:
	_label(_wardrobe,"Поясная накидка",Rect2(0,0,180,24),15,IVORY,_heavy)
	_style_names.wrap = _label(_wardrobe,"",Rect2(179,0,127,24),15,GOLD,_heavy,HORIZONTAL_ALIGNMENT_RIGHT)
	for i in range(HIDES.size()):
		var dye := _btn(_wardrobe,"Hide%d" % i,"",Rect2(i*78,33,71,42),_choose.bind("wrap",i))
		dye.tooltip_text = HIDES[i]
		_box(dye,"Swatch",Rect2(6,6,59,30),Color(DYES[i]),Color("#ffe9b860"),4)
		for j in range(4):
			var thread := _flat(dye,Rect2(10+j*13,21,12,3),Color("#ffe4ad"))
			thread.rotation = -0.46
		_hides.append(dye)
	_flat(_wardrobe, Rect2(0,93,306,1),EDGE)
	_label(_wardrobe,"Украшение",Rect2(0,106,306,25),15,IVORY,_heavy)
	for i in range(ITEMS.size()):
		var gear := _btn(_wardrobe,"Accessory%d" % i,ITEMS[i],Rect2(0,139+i*43,306,36),_choose.bind("accessory",i),15)
		_icon(gear,["bare","tooth","beads","feather"][i],GOLD,Rect2(13,7,22,22))
		_gear.append(gear)


func _choose(key: String, id: int) -> void:
	_data.appearance[key] = id
	_refresh_wardrobe()
	appearance_changed.emit(key,id)
	if key == "wrap" and _view == 1:
		_view_selected(0)


func _refresh_wardrobe() -> void:
	var wrap := clampi(int(_data.appearance.get("wrap",0)),0,3)
	var item := clampi(int(_data.appearance.get("accessory",0)),0,3)
	_style_names.wrap.text = HIDES[wrap]
	for i in range(4):
		_skin_button(_gear[i],i == item)
		_skin_button(_hides[i],false,i == wrap)


func _build_hud() -> void:
	_hud = _group(_stage,"Travel",Rect2(0,0,1280,720))
	var meter := _box(_hud,"Expedition",Rect2(34,23,237,132),Color("#151b16dc"),Color("#786948"),11,6)
	_zone = _label(meter,"ПЕЩЕРА",Rect2(16,9,142,23),14,GOLD,_heavy)
	_zone.clip_text = true
	_zone.text_overrun_behavior = TextServer.OVERRUN_TRIM_ELLIPSIS
	_height = _label(meter,"9,0 м",Rect2(16,27,102,36),24,IVORY,_heavy)
	_wanted = _label(meter,"Розыск",Rect2(132,17,87,24),13,MUTED,_font,HORIZONTAL_ALIGNMENT_RIGHT)
	for i in range(3):
		_stars.append(_icon(meter,"star",EDGE,Rect2(152+i*24,41,20,20)))
	_flat(meter,Rect2(16,72,205,3),EDGE)
	_bar = _flat(meter,Rect2(16,72,0,3),PINE)
	_icon(meter,"people",GOLD,Rect2(16,88,23,23))
	_eaten = _label(meter,"0",Rect2(46,85,65,28),16,IVORY,_heavy)
	_icon(meter,"tree",PINE,Rect2(121,88,23,23))
	_trees = _label(meter,"0",Rect2(151,85,70,28),16,IVORY,_heavy)
	_enter = _btn(_hud,"WorkshopButton","В мастерскую    E",Rect2(34,166,192,41),func():open_editor_requested.emit(),15)
	_skin_button(_enter,true)
	_guide_box = _box(_hud,"RouteGuide",Rect2(480,83,320,40),Color("#1a1d15ec"),Color("#7d6a46"),9,4)
	_route_text = _label(_guide_box,"",Rect2(3,1,314,38),15,BRIGHT,_heavy,HORIZONTAL_ALIGNMENT_CENTER)
	_guide_box.hide()
	_alert = _box(_hud,"Bulletin",Rect2(0,80,333,100),Color("#191918e9"),Color("#887355"),11,5)
	_icon(_alert,"broadcast",GOLD,Rect2(15,11,20,20))
	_label(_alert,"МЕСТНЫЕ НОВОСТИ",Rect2(45,8,164,25),13,GOLD,_heavy)
	_population = _label(_alert,"",Rect2(200,8,118,25),13,MUTED,_font,HORIZONTAL_ALIGNMENT_RIGHT)
	_headline = _label(_alert,"",Rect2(15,36,303,51),15,IVORY,_font)
	_headline.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	_alert.hide()
	_stunned = _box(_hud,"Stunned",Rect2(0,0,190,40),Color("#60291eed"),Color("#ea975f"),8,6)
	_label(_stunned,"Оглушён",Rect2(0,0,190,40),17,IVORY,_heavy,HORIZONTAL_ALIGNMENT_CENTER)
	_stunned.hide()
	_keys = _group(_hud,"Keys",Rect2(36,657,1055,45))
	var x := 0.0
	for item in [["WASD",57,"Идти",48],["Shift",47,"Бег",34],["F",32,"Съесть",61],["Мышь",63,"Осмотр",65],["Колесо",65,"Камера",64],["Esc",39,"Пауза",52],["F1",32,"Графика",64]]:
		var key_width: int = item[1]
		var desc_width: int = item[3]
		var plate := _box(_keys,"Key"+item[0],Rect2(x,5,key_width,29),Color("#0d1618de"),Color("#8e8f80"),6)
		_label(plate,item[0],Rect2(0,0,key_width,29),14,IVORY,_heavy,HORIZONTAL_ALIGNMENT_CENTER)
		x += key_width + 8
		_label(_keys,item[2],Rect2(x,1,desc_width,36),15,IVORY,_font,0,true)
		x += desc_width + 15
	_consume = _btn(_hud,"Consume","Съесть",Rect2(0,0,148,68),func():consume_requested.emit(),20)
	_skin_button(_consume,false,true)
	_pad = _group(_hud,"Joystick",Rect2(34,480,172,206))
	_box(_pad,"Ring",Rect2(0,0,172,172),Color("#131c1fb8"),Color("#bda16bb5"),86)
	_box(_pad,"Guide",Rect2(20,20,132,132),Color.TRANSPARENT,Color("#bda16b68"),66)
	_knob = _box(_pad,"Knob",Rect2(52,52,68,68),Color("#d2a45cd4"),BRIGHT,34)
	_pad_caption = _label(_pad,"Дальше от центра — бег",Rect2(-15,174,200,29),15,IVORY,_heavy,HORIZONTAL_ALIGNMENT_CENTER,true)
	_touch_mode = DisplayServer.is_touchscreen_available() or OS.has_feature("mobile")
	_consume.visible = _touch_mode
	_pad.visible = _touch_mode
	_keys.visible = not _touch_mode


func _input(event: InputEvent) -> void:
	if _mode != "play" or not is_instance_valid(_pad):
		return
	if event is InputEventScreenTouch:
		if not _touch_mode:
			_touch_mode = true
			_consume.show()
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
	_dialog = _box(_paused,"Dialog",Rect2(0,0,374,382),PANEL,Color("#93754a"),13,20,true)
	_icon(_dialog,"mark",GOLD,Rect2(166,20,42,42))
	_label(_dialog,"Передышка",Rect2(20,63,334,58),35,IVORY,_head,HORIZONTAL_ALIGNMENT_CENTER)
	var resume := _btn(_dialog,"Resume","Продолжить",Rect2(26,138,322,48),func():resume_requested.emit(),18)
	_skin_button(resume,false,true)
	_btn(_dialog,"Return","Вернуться в пещеру",Rect2(26,197,322,44),func():editor_requested.emit(),16)
	_btn(_dialog,"Quality","Сменить качество    F1",Rect2(26,251,322,44),func():quality_toggled.emit(),16)
	_btn(_dialog,"Menu","Главное меню",Rect2(26,305,322,44),func():menu_requested.emit(),16)


func _build_toast() -> void:
	_toast = _box(_stage,"Toast",Rect2(0,0,400,48),Color("#221b11f0"),Color("#ae864d"),10,7)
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
	_panel.scale = Vector2.ONE * 0.91
	_panel.position = Vector2(area.x-353, (area.y-557*0.91)*0.5+10).round()
	_intro.position.y = roundf((area.y-286)*0.5-5)
	_guide.position.y = area.y - 60
	_keys.position.y = area.y - 63
	_pad.position.y = area.y - 230
	_dialog.position = ((area-_dialog.size)*0.5).round()
	_title.position = Vector2(roundf(area.x*0.055), roundf(area.y*0.5-225))
	_alert.position.x = area.x - 367
	_stunned.position = Vector2(roundf((area.x-190)*0.5),area.y-186)
	_consume.position = Vector2(area.x-188,area.y-129)
	_toast.position = Vector2(roundf((area.x-400)*0.5),area.y-128)
	_zoom.position = Vector2(area.x-207,area.y-61)
	var right_x := 34 if _mode != "play" else 84
	_top.get_node("Sound").position.x = area.x - right_x - 42
	_pause_button.position.x = area.x - 76


func set_mode(mode: String) -> void:
	if mode not in ["title","editor","play","pause"]:
		return
	var changed := _mode != mode
	_mode = mode
	if not is_instance_valid(_editor):
		return
	if changed:
		_pad_reset()
		if mode == "editor":
			_switch_tab(0)
			_view = 0
			_select_view_style()
		_zoom.hide()
		_toast.hide()
	_top.visible = mode != "pause"
	_brand.visible = mode == "editor"
	_title.visible = mode == "title"
	_pause_button.visible = mode == "play"
	_editor.visible = mode == "editor"
	_hud.visible = mode == "play"
	_paused.visible = mode == "pause"
	(_shade.material as ShaderMaterial).set_shader_parameter("stage",["editor","play","pause","title"].find(mode))
	_layout()


func set_profile(data: Dictionary) -> void:
	_data = data.duplicate(true)
	_sound_on = bool(_data.get("sound",true))
	if not is_instance_valid(_sound_icon):
		return
	_refresh_sound()
	var look: Dictionary = _data.get("appearance",{})
	for i in range(3):
		_update_color(i,look)
	_style_names.hairstyle.text = HAIR[clampi(int(look.get("hairstyle",1)),0,3)]
	_style_names.beard.text = BEARD[clampi(int(look.get("beard",2)),0,3)]
	_refresh_wardrobe()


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


func set_city_status(data: Dictionary, growth: float, people: int, trees: int, can_edit: bool) -> void:
	var zone := str(data.get("zone","Пещера"))
	var wanted := clampi(int(data.get("wanted",0)),0,3)
	var news := str(data.get("news","")).strip_edges()
	var stunned := bool(data.get("stunned",false))
	var height_dm := roundi(growth * 90.0)
	var population := int(data.get("population",-1))
	var state := [zone,wanted,news,stunned,height_dm,people,trees,can_edit,population]
	if _last_progress == state or not is_instance_valid(_zone):
		return
	_last_progress = state
	_zone.text = zone.to_upper()
	_height.text = ("%.1f м" % (height_dm*0.1)).replace(".",",")
	_eaten.text = str(people)
	_trees.text = str(trees)
	_population.text = ("Жителей: %d" % population) if population >= 0 else ""
	_enter.visible = can_edit
	_bar.size.x = 205.0 * clampf(growth-1.0,0.0,1.0)
	_stunned.visible = stunned
	_consume.disabled = stunned
	for i in range(3):
		var star := _stars[i]
		var color: Color = [EDGE,GOLD,Color("#ff9865"),Color("#ff6655")][wanted] if i < wanted else EDGE
		if star.ink != color:
			star.ink = color
			star.queue_redraw()
	if _headline.text != news:
		if _news_tween != null:
			_news_tween.kill()
		_headline.text = news
		_alert.visible = not news.is_empty()
		if _alert.visible:
			var lines := maxi(2,_headline.get_line_count())
			_headline.size.y = maxf(51,lines*22)
			_alert.size.y = _headline.size.y + 46.0
			_alert.modulate.a = 0.0
			_news_tween = create_tween()
			_news_tween.tween_property(_alert,"modulate:a",1.0,0.19)
			_news_tween.tween_interval(7.0)
			_news_tween.tween_property(_alert,"modulate:a",0.0,0.4)
			_news_tween.tween_callback(_alert.hide)


func show_route(label: String, distance: float, turn: float) -> void:
	if not is_instance_valid(_guide_box):
		return
	_guide_box.visible = not label.is_empty() and distance > 7.0
	if not _guide_box.visible:
		return
	var arrows := ["↑","↗","→","↘","↓","↙","←","↖"]
	var side := posmod(roundi(turn/(PI/4.0)),8)
	_route_text.text = "%s   %s   ·   %d м" % [arrows[side],label,roundi(distance)]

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
	_wardrobe.visible = tab == 1
	if tab == 1 and _view != 0:
		_view_selected(0)
	for j in range(_tabs.size()):
		_skin_button(_tabs[j],j==_tab)
	_refresh_wardrobe()
