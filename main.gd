extends Node3D
const Economy=preload("res://economy.gd")
const ToolModel=preload("res://tool.gd")
const RADIUS:float=180.
const BASE:Vector3=Vector3(13.9,180.06,14.8)
const BASE_DIR:Vector3=Vector3(-.31,0.,-.95)
const SAVE:String="user://do_yadra_3d_v1.save"
var terrain:Node3D
var mine:Node3D
var atmos:Node3D
var camp:Node3D
var walker:CharacterBody3D
var hud:CanvasLayer
var orbit_cam:Camera3D
var econ:RefCounted
var tool:Node3D
var dig_target:Dictionary={}
var station:Vector3=BASE
var remembered:Vector3=Vector3.INF
var remembered_forward:Vector3=Vector3.FORWARD
var win:bool=false
var elapsed:float=0.
var depth_record:int=0
var blocks:int=0
var quality:int=1
var lamp_on:bool=true
var mute:bool=false
var ready_game:bool=false
var opened_game:bool=false
var autosave:float=0.
var flash_wait:float=0.
var dig_wait:float=0.
var market_wait:float=0.
var state_wait:float=0.
var win_mode:bool=false
var mode:String="start"
var current_layer:String=""
var orbit_angle:float=1.18
var started_pos:Vector3=BASE
var screen_fx:ColorRect
var sfx_root:Node3D
var globe_mark:Label3D
var cap_path:String=""
var cap_mode:String="surface"
var cap_frame:int=48
var frame:int=0
var headless:bool=false
var qa_no_save:bool=false
var has_save:bool=false
var suspended_until:float=0.
var particles:Array[Dictionary]=[]
var progress_trigger:int=-1
var samples:Dictionary={}
var ambience:AudioStreamPlayer
var hum:AudioStreamPlayer
func _ready()->void:
 headless=DisplayServer.get_name()=="headless"
 for argument:String in OS.get_cmdline_user_args():
  if argument.begins_with("--capture="):cap_path=argument.trim_prefix("--capture=")
  elif argument.begins_with("--scene="):cap_mode=argument.trim_prefix("--scene=")
  elif argument.begins_with("--frame="):cap_frame=clampi(int(argument.trim_prefix("--frame=")),7,300)
  elif argument=="--qa":qa_no_save=true
 qa_no_save=qa_no_save or not cap_path.is_empty()
 _input_map()
 if not headless:await get_tree().process_frame
 _build()
func _module(path:String)->Node:
 if not ResourceLoader.exists(path):
  push_error("Module not found: "+path)
  return null
 var gs:Script=load(path) as Script
 if gs==null or not gs.can_instantiate():
  push_error("Could not initialize "+path)
  return null
 var n:Node=gs.new() as Node
 if n!=null:add_child(n)
 return n
func _build()->void:
 econ=Economy.new()
 terrain=_module("res://terrain.gd") as Node3D
 mine=_module("res://mine.gd") as Node3D
 camp=_module("res://camp.gd") as Node3D
 atmos=_module("res://atmos.gd") as Node3D
 walker=_module("res://walker.gd") as CharacterBody3D
 hud=_module("res://hud.gd") as CanvasLayer
 if terrain==null or mine==null or camp==null or atmos==null or walker==null or hud==null:
  if qa_no_save:get_tree().quit(7)
  return
 terrain.call("build",RADIUS)
 mine.call("build",RADIUS)
 camp.call("build",RADIUS,terrain)
 atmos.call("build",RADIUS)
 walker.call("setup",BASE,RADIUS)
 walker.call("teleport",BASE,BASE_DIR)
 if camp.get("market_pos") is Vector3:station=camp.get("market_pos")
 var camera:Camera3D=_camera()
 camera.current=true
 camera.far=2500.
 camera.near=.050
 tool=ToolModel.new()
 camera.add_child(tool)
 tool.call("setup")
 _equip()
 orbit_cam=Camera3D.new()
 orbit_cam.name="Survey camera";orbit_cam.near=.3;orbit_cam.far=3000.;orbit_cam.fov=49.
 add_child(orbit_cam)
 hud.call("setup")
 hud.connect("action",Callable(self,"_action"))
 var overlay:=CanvasLayer.new()
 overlay.layer=1
 add_child(overlay)
 screen_fx=ColorRect.new();screen_fx.mouse_filter=Control.MOUSE_FILTER_IGNORE
 screen_fx.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT);screen_fx.color=Color(1.,.72,.42,0.)
 overlay.add_child(screen_fx)
 sfx_root=Node3D.new();sfx_root.name="Local feedback";add_child(sfx_root)
 _make_audio()
 if walker.has_signal("footstep"):walker.connect("footstep",Callable(self,"_footstep"))
 if walker.has_signal("landed"):walker.connect("landed",Callable(self,"_landed"))
 _make_sign()
 if not qa_no_save:_restore()
 _quality(quality)
 ready_game=true
 _mode("start")
 print("PLANET_BOOT_OK radius=",RADIUS," camp=",station)
 if not cap_path.is_empty():_cap_setup()
func _camera()->Camera3D:
 return walker.get("camera") as Camera3D
func _feet()->Vector3:
 return walker.call("get_feet") as Vector3
func _base_near(pos:Vector3)->bool:
 return pos.y>RADIUS-.78 and pos.distance_to(station)<7.2
func _mining(pos:Vector3)->bool:
 return pos.y<RADIUS-.87 and pos.y>=-2. and Vector2(pos.x,pos.z).length_squared()<72.
func _depth(pos:Vector3)->int:
 return (6371 if win and pos.y<3.0 else clampi(int(mine.call("depth_km",pos.y)),0,6371)) if _mining(pos) else 0
func _layer(pos:Vector3)->String:
 if not _mining(pos):return "Поверхность"
 return str(mine.call("layer_at",pos.y))
func _input_map()->void:
 _key("move_forward",KEY_W)
 _key("move_forward",KEY_UP)
 _key("move_back",KEY_S)
 _key("move_back",KEY_DOWN)
 _key("move_left",KEY_A)
 _key("move_left",KEY_LEFT)
 _key("move_right",KEY_D)
 _key("move_right",KEY_RIGHT)
 _key("sprint",KEY_SHIFT)
 _key("jump",KEY_SPACE)
 _key("dig_down",KEY_Q)
 if not InputMap.has_action("dig"):
  InputMap.add_action("dig")
  var e:=InputEventMouseButton.new();e.button_index=MOUSE_BUTTON_LEFT;InputMap.action_add_event("dig",e)
func _key(a:String,key:Key)->void:
 if not InputMap.has_action(a):InputMap.add_action(a)
 var e:=InputEventKey.new()
 e.physical_keycode=key
 InputMap.action_add_event(a,e)
func _make_sign()->void:
 globe_mark=Label3D.new()
 globe_mark.text="ШАХТА"
 globe_mark.position=Vector3(-.12,181.95,6.87)
 globe_mark.modulate=Color("#f0c18d")
 globe_mark.outline_modulate=Color("#13202a")
 globe_mark.outline_size=11
 globe_mark.font_size=46
 globe_mark.pixel_size=.009
 globe_mark.billboard=BaseMaterial3D.BILLBOARD_ENABLED
 globe_mark.no_depth_test=false
 globe_mark.visibility_range_end=43.
 add_child(globe_mark)
func _mode(n:String)->void:
 if n!="orbit":hud.show()
 mode=n
 var active:bool=n=="game"
 walker.call("set_paused",not active)
 Input.mouse_mode=Input.MOUSE_MODE_CAPTURED if active and not headless and cap_path.is_empty() else Input.MOUSE_MODE_VISIBLE
 hud.call("set_mode",n if n!="orbit" else "game")
 if n=="orbit":
  hud.hide()
  orbit_cam.current=true
 elif orbit_cam.current:_camera().current=true
 _update_hud()
func _equip()->void:
 var t:Dictionary=econ.stats()
 tool.call("set_tier",int(t.tier),t.color)
func _quality(q:int)->void:
 quality=posmod(q,3)
 get_viewport().msaa_3d=Viewport.MSAA_2X if quality==0 else Viewport.MSAA_DISABLED
 if RenderingServer.get_current_rendering_method()!="gl_compatibility":
  get_viewport().scaling_3d_scale=[1.0,.86,.72][quality]
 for n in [atmos,terrain,camp,mine]:
  if n!=null and n.has_method("set_quality"):n.call("set_quality",quality)
func _toast(text:String,tone:String="info")->void:
 if hud!=null:hud.call("show_toast",text,tone)
func _action(n:String,arg:String="")->void:
 if not ready_game:return
 match n:
  "start","resume","close":
   opened_game=true
   _mode("game")
  "pause":
   _mode("pause")
  "shop":
   if _base_near(_feet()):_mode("shop")
   else:_toast("Приём породы в лагере. R — подъём на базу.")
  "lift","return":
   _lift()
  "sell":
   if not _base_near(_feet()):return
   var amt:int=econ.sell()
   if amt>0:
    _play("sale",_feet()+Vector3.UP)
    _toast("Порода сдана · +%s"%str(amt),"good")
    _save()
   else:_toast("Рюкзак пуст.")
   _update_hud()
  "buy":
   if not _base_near(_feet()):return
   if econ.buy(arg):
    _equip();_play("buy",_feet()+Vector3.UP)
    _toast("Новая лопата в руках." if arg=="shovel" else "Улучшение установлено.","good")
    _save()
   else:_toast("Не хватает монет или достигнут предел.","warn")
   _update_hud()
  "quality":
   _quality(quality+1);_update_hud()
   _toast("Графика: "+["Высокая","Средняя","Быстро"][quality])
  "sound","mute":
   mute=not mute;_update_hud();_save()
  "lamp":
   lamp_on=not lamp_on;_lamp();_update_hud()
  "reset":
   _reset()
  "quit":
   _save()
   get_tree().quit()
func _lamp()->void:
 if walker.has_method("set_lamp"):walker.call("set_lamp",lamp_on)
func _lift()->void:
 if market_wait>.00:return
 market_wait=.38
 var pos:Vector3=_feet()
 if _base_near(pos) and remembered.is_finite():
  var dest:=remembered
  dest.y+=.095
  walker.call("teleport",dest,remembered_forward)
  flash_wait=.44
  _mode("game")
  _play("lift",dest+Vector3.UP)
  _toast("Вернулся к шахте.")
 else:
  if _mining(pos):
   remembered=pos
   remembered_forward=-_camera().global_basis.z
  walker.call("teleport",BASE,BASE_DIR)
  _play("lift",BASE+Vector3.UP)
  flash_wait=.44
  _mode("shop")
  _toast("Породу можно сдать здесь.")
 _save()
func _unhandled_input(event:InputEvent)->void:
 if not ready_game or not (event is InputEventKey):return
 var k:InputEventKey=event as InputEventKey
 if not k.pressed or k.echo:return
 var code:Key=k.physical_keycode
 match code:
  KEY_ENTER:
   if mode=="start" and not (get_viewport().gui_get_focus_owner() is Button):_action("start")
  KEY_ESCAPE:
   if hud.has_method("is_confirming") and bool(hud.call("is_confirming")):return
   if mode=="game":_mode("pause")
   elif mode!="start" and mode!="win":_mode("game")
   get_viewport().set_input_as_handled()
  KEY_E:
   if mode=="shop":_mode("game")
   elif mode=="game":_action("shop")
  KEY_R:
   if mode in ["game","shop","win"]:_action("lift")
  KEY_F:
   if mode=="game":_action("lamp")
  KEY_F1:
   _action("quality")
  KEY_M:
   _action("sound")
  KEY_F3:
   if mode=="game":_mode("orbit")
   elif mode=="orbit":_mode("game")
func _state()->Dictionary:
 var pos:Vector3=_feet()
 var s:Dictionary=econ.stats()
 var name:String=str(dig_target.get("name",""))
 var col:Color=dig_target.get("color",Color("#e3c29e"))
 return {"money":econ.money,"load":econ.load_mass,"capacity":s.capacity,"depth":_depth(pos),"max_depth":depth_record,"layer":_layer(pos),"shovel":s.name,"value":econ.inventory_value(),"near_base":_base_near(pos),"has_mark":remembered.is_finite(),"offers":econ.offers(),"quality":quality,"muted":mute,"lamp":lamp_on,"saved":has_save,"target":name,"target_color":col,"status":_hint(pos),"blocks":blocks,"earned":econ.earned,"won":win}
func _hint(pos:Vector3)->String:
 if not _can_scoop():return "Рюкзак полон · R — на базу"
 if _base_near(pos):return "E — приём породы  /  Спуск отмечен указателем"
 if Vector2(pos.x,pos.z).length()<8.5:return "ЛКМ — копать  /  Q — прокопаться вниз  /  R — лифт"
 return "WASD — идти  /  R — вернуться в лагерь"
func _update_hud()->void:
 if hud!=null:hud.call("update_state",_state())
func _ray(down:bool=false)->Dictionary:
 var pos:Vector3=_feet()
 var st:Dictionary=econ.stats()
 var start:Vector3=_camera().global_position
 var aim:Vector3=-_camera().global_basis.z
 if down:
  start=pos+walker.up_direction*.44
  aim=-walker.up_direction
 var rq:=PhysicsRayQueryParameters3D.create(start,start+aim*float(st.reach),1,[walker.get_rid()])
 rq.hit_back_faces=false
 var space:=get_world_3d().direct_space_state
 var r:Dictionary=space.intersect_ray(rq)
 if down and Vector2(pos.x,pos.z).length()<5.91 and pos.y<=RADIUS+2.:
  var alt:Dictionary={}
  for j:int in range(9):
   var offset:=Vector3.ZERO if j==8 else Vector3(cos(TAU*float(j)/8.),0.,sin(TAU*float(j)/8.))*.30
   var q2:=PhysicsRayQueryParameters3D.create(start+offset,start+offset+aim*float(st.reach),1,[walker.get_rid()])
   q2.hit_back_faces=false
   var hit:Dictionary=space.intersect_ray(q2)
   if hit.is_empty():continue
   var owned:bool=bool(mine.call("owns_hit",hit)) if mine.has_method("owns_hit") else true
   if owned and (alt.is_empty() or float(hit.position.y)>float(alt.position.y)):alt=hit
  if not alt.is_empty():r=alt
 if r.is_empty():return r
 var pix:Vector3=r.position
 var ok:bool=Vector2(pix.x,pix.z).length()<=6.8 and pix.y<=RADIUS+.26 and pix.y>=-.3
 if mine.has_method("owns_hit"):
  ok=bool(mine.call("owns_hit",r))
 if not ok:return {}
 var out:Dictionary={"position":pix,"normal":r.normal,"name":_layer(pix-Vector3.UP*.6),"color":Color("#e7bb80")}
 if mine.has_method("describe"):
  var info:Variant=mine.call("describe",pix-r.normal*.10)
  if info is Dictionary:out.merge(info,true)
 return out
func _can_scoop()->bool:
 var a:Dictionary=econ.stats()
 return float(a.capacity)-econ.load_mass>=float(a["yield"])-.00002
func _strike(r:Dictionary)->bool:
 if r.is_empty():return false
 if not _can_scoop():
  if flash_wait<=0.:
   _toast("Рюкзак полон. R — подъём к приёму породы.","warn");flash_wait=.4
  return false
 var st:Dictionary=econ.stats()
 st["normal"]=r.normal
 st["max_raw"]=(float(st.capacity)-econ.load_mass)/maxf(1.,float(st["yield"]))
 st["player_feet"]=_feet()
 st["player_capsule_radius"]=.34
 var impact:Vector3=r.position-Vector3(r.normal)*.087
 var out:Variant=mine.call("dig",impact,st)
 var broken:int=0
 var lifted:float=0.
 var material:Color=r.get("color",Color("#ae8066"))
 if out is Array:
  for sample:Variant in out:
   if not (sample is Dictionary):continue
   if bool(sample.get("broken",true)):
    broken+=1
    lifted+=econ.add(int(sample.get("id",1)),float(sample.get("amount",0.)),float(sample.get("value",1.)))
   var tmp:Variant=sample.get("color",material)
   if tmp is Color:material=tmp
 if out is Array and out.is_empty():return false
 blocks+=broken
 tool.call("strike")
 _play("rock" if material.v<.59 or float(st.power)>4. else "soil",impact)
 if not headless:_debris(impact,material,Vector3(r.normal),mini(13,4+broken*2))
 if lifted>.2 and not qa_no_save:progress_trigger=1
 return true
func _physics_process(delta:float)->void:
 if not ready_game:return
 market_wait=maxf(0.,market_wait-delta);flash_wait=maxf(0.,flash_wait-delta)
 if mode!="game":return
 var p:Vector3=_feet()
 var km:int=_depth(p)
 depth_record=maxi(depth_record,km)
 if km>0:
  var next:String=_layer(p)
  if next!=current_layer:
   if not current_layer.is_empty() and not qa_no_save:_toast("Новый слой · "+next,"good")
   current_layer=next
 if not win and p.y<=3.0 and _mining(p) and cap_path.is_empty():
  win=true;win_mode=true;depth_record=6371
  _play("win",p+Vector3.UP);_save();_mode("win")
  print("PLANET_CORE_REACHED ",p)
  return
 if p.length()>RADIUS+300. or p.y<-350.:
  _lift();return
 dig_wait=maxf(0.,dig_wait-delta)
 if dig_wait<=0. and (Input.is_action_pressed("dig") or Input.is_action_pressed("dig_down")) and (opened_game or qa_no_save):
  dig_target=_ray(Input.is_action_pressed("dig_down"))
  var did:bool=_strike(dig_target)
  dig_wait=float(econ.stats().cooldown) if did else .08
 autosave+=delta
 if autosave>6.:
  autosave=0.;_save()
func _process(delta:float)->void:
 if not ready_game:return
 elapsed+=delta
 var pos:Vector3=_feet()
 if mode=="orbit":
  orbit_angle+=delta*.09
  orbit_cam.position=RADIUS*2.90*Vector3(sin(orbit_angle)*.89,.54,cos(orbit_angle)*.89)
  orbit_cam.look_at(Vector3.ZERO,Vector3.UP)
 var c:Camera3D=orbit_cam if mode=="orbit" else _camera()
 var under:bool=_mining(pos) and mode!="orbit"
 atmos.call("update_view",c,elapsed,under,float(_depth(pos))/6371.)
 if is_instance_valid(ambience):
  ambience.volume_db=lerpf(ambience.volume_db,(-70. if mute else (-44. if under else -17.)),minf(1.,delta*3.4))
  hum.volume_db=lerpf(hum.volume_db,(-70. if mute else ((-46.+float(_depth(pos))*.004) if under else -65.)),minf(1.,delta*3.4))
 tool.call("animate",delta,walker.velocity.length(),mode=="game")
 globe_mark.visible=pos.y>RADIUS-7 and mode!="orbit"
 screen_fx.color.a=clampf(flash_wait*.37,0.,.25)
 _step_debris(delta)
 state_wait+=delta
 if state_wait>.095 and mode!="orbit":
  state_wait=0.
  if mode=="game" and not Input.is_action_pressed("dig"):dig_target=_ray(false)
  _update_hud()
 if not cap_path.is_empty() and not headless:
  frame+=1
  if frame==cap_frame:_capture()
func _save()->void:
 if qa_no_save or not opened_game:return
 var f:=FileAccess.open(SAVE+".tmp",FileAccess.WRITE)
 if f==null:return
 var q:Dictionary={"ver":1,"econ":econ.export_data(),"mine":mine.call("export_data"),"pos":_feet(),"dir":-_camera().global_basis.z,"mark":remembered,"m_dir":remembered_forward,"quality":quality,"mute":mute,"lamp":lamp_on,"depth":depth_record,"blocks":blocks,"won":win}
 f.store_var(q);f.close()
 DirAccess.rename_absolute(ProjectSettings.globalize_path(SAVE+".tmp"),ProjectSettings.globalize_path(SAVE))
 has_save=FileAccess.file_exists(SAVE)
func _restore()->void:
 if not FileAccess.file_exists(SAVE):return
 var f:=FileAccess.open(SAVE,FileAccess.READ)
 if f==null:return
 var v:Variant=f.get_var(false);f.close()
 if not (v is Dictionary) or int(v.get("ver",0))!=1:return
 if not (v.get("econ") is Dictionary):return
 if not econ.import_data(v.econ):return
 var j:Variant=v.get("mine",{})
 if j is Dictionary or j is Array:mine.call("import_data",j)
 var p:Variant=v.get("pos",BASE)
 var d:Variant=v.get("dir",BASE_DIR)
 if p is Vector3 and p.is_finite() and p.length_squared()<RADIUS*RADIUS*2. and d is Vector3 and d.is_finite():
  walker.call("teleport",p,d)
 remembered=v.get("mark",Vector3.INF)
 remembered_forward=v.get("m_dir",BASE_DIR)
 quality=clampi(int(v.get("quality",1)),0,2)
 mute=bool(v.get("mute",false));lamp_on=bool(v.get("lamp",true))
 depth_record=clampi(int(v.get("depth",0)),0,6371)
 blocks=clampi(int(v.get("blocks",0)),0,100000000)
 win=bool(v.get("won",false))
 has_save=true
 _equip();_lamp()
func _reset()->void:
 if not qa_no_save and FileAccess.file_exists(SAVE):DirAccess.remove_absolute(ProjectSettings.globalize_path(SAVE))
 econ=Economy.new()
 mine.call("import_data",{"v":1,"removed":[],"damage":[]})
 remembered=Vector3.INF;remembered_forward=BASE_DIR
 blocks=0;depth_record=0;win=false;win_mode=false;has_save=false;current_layer=""
 walker.call("teleport",BASE,BASE_DIR)
 _equip();_mode("game");_save()
func _notification(what:int)->void:
 if what==NOTIFICATION_WM_CLOSE_REQUEST and ready_game:_save()
func _footstep(sprinting:bool)->void:
 if mode=="game":_play("step" if not sprinting else "jog",_feet())
func _landed(speed:float)->void:
 if mode=="game" and speed>3.5:_play("jog",_feet())
func _make_audio()->void:
 if headless or not cap_path.is_empty():return
 for cue:String in ["soil","rock","step","jog","sale","buy","lift","win"]:
  var duration:float={"soil":.18,"rock":.25,"step":.10,"jog":.135,"sale":.38,"buy":.42,"lift":.75,"win":1.45}[cue]
  var data:=PackedByteArray()
  var count:int=int(duration*22050.)
  data.resize(count*2)
  var filtered:float=0.
  var rng:=RandomNumberGenerator.new();rng.seed=23455+cue.hash()
  for i:int in range(count):
   var t:float=float(i)/22050.
   filtered=filtered*.79+rng.randf_range(-1.,1.)*.21
   var low:float=sin(t*TAU*(102.-t*63.))*exp(-t*29.)
   var signal_value:float=0.
   if cue=="soil" or cue=="rock":
    signal_value=(filtered*.43+low*.19)*exp(-t*(18. if cue=="soil" else 12.))+sin(t*TAU*1397.)*.081*exp(-t*39.)*(.23 if cue=="soil" else 1.)
   elif cue=="step" or cue=="jog":
    var weight:float=.17 if cue=="step" else .26
    signal_value=(filtered*.46+low*weight)*exp(-t*33.)
   elif cue=="lift":
    signal_value=(sin(t*TAU*(68.+t*53.))*.105+filtered*.30)*sin(clampf(t/duration,0.,1.)*PI)
   else:
    var chime:Array=[444.,666.,889.] if cue!="win" else [196.,294.,392.,493.,587.]
    for j:int in range(chime.size()):
     var u:float=t-float(j)*(.14 if cue=="win" else .052)
     if u>=0.:
      signal_value+=sin(u*TAU*float(chime[j]))*exp(-u*(4.5 if cue=="win" else 11.))*smoothstep(0.,.018,u)*.102
   signal_value*=smoothstep(0.,.008,t)*(1.-smoothstep(duration-.045,duration,t))
   data.encode_s16(i*2,clampi(int(signal_value*32500.),-30000,30000))
  var wave:=AudioStreamWAV.new();wave.format=AudioStreamWAV.FORMAT_16_BITS;wave.mix_rate=22050;wave.data=data;samples[cue]=wave
 ambience=_make_bed(false)
 hum=_make_bed(true)
func _make_bed(deep:bool)->AudioStreamPlayer:
 var sample:=AudioStreamWAV.new()
 sample.format=AudioStreamWAV.FORMAT_16_BITS
 sample.mix_rate=16000
 sample.loop_mode=AudioStreamWAV.LOOP_FORWARD
 sample.loop_begin=0
 sample.loop_end=96000
 var data:=PackedByteArray()
 data.resize(192000)
 var rng:=RandomNumberGenerator.new();rng.seed=21239 if deep else 62953
 var x:float=0.
 for i:int in range(96000):
  var t:float=float(i)/16000.
  x=lerpf(x,rng.randf_range(-1.,1.),.026 if deep else .11)
  var mix_v:float=(x*.87+sin(t*TAU*37.)*.08+sin(t*TAU*53.5)*.055) if deep else (x*(.64+.19*cos(t*TAU/6.))+.022*sin(t*TAU*91.))
  data.encode_s16(i*2,clampi(int(mix_v*28700.),-30000,30000))
 sample.data=data
 var pl:=AudioStreamPlayer.new();add_child(pl)
 pl.stream=sample;pl.volume_db=-66.;pl.play()
 return pl
func _play(cue:String,pos:Vector3)->void:
 if mute or not samples.has(cue):return
 var pl:=AudioStreamPlayer3D.new();sfx_root.add_child(pl)
 pl.position=pos;pl.stream=samples[cue];pl.unit_size=1.1;pl.max_distance=29.;pl.pitch_scale=randf_range(.93,1.05)
 pl.finished.connect(pl.queue_free)
 pl.play()
func _debris(at:Vector3,mat:Color,n:Vector3,count:int)->void:
 var rock:=SphereMesh.new();rock.radial_segments=5;rock.rings=2
 var m:=StandardMaterial3D.new();m.albedo_color=mat*.92;m.roughness=.87
 for i:int in range(count):
  if particles.size()>68:break
  var x:=MeshInstance3D.new();x.mesh=rock;x.material_override=m;x.cast_shadow=GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
  sfx_root.add_child(x);x.position=at+n*.10
  x.scale=Vector3.ONE*randf_range(.037,.093)
  var velocity:Vector3=n*randf_range(.72,2.13)+Vector3(randf_range(-1.,1.),randf_range(.1,1.7),randf_range(-1.,1.))
  particles.append({"mesh":x,"v":velocity,"t":randf_range(.25,.70)})
func _step_debris(dt:float)->void:
 for i:int in range(particles.size()-1,-1,-1):
  var x:Dictionary=particles[i]
  x.t=float(x.t)-dt
  if x.t<=0.:
   x.mesh.queue_free();particles.remove_at(i)
  else:
   x.v=Vector3(x.v)-Vector3.UP*dt*7.
   x.mesh.position+=Vector3(x.v)*dt
   x.mesh.rotate_x(dt*2.4)
func _cap_setup()->void:
 opened_game=true
 _mode("game")
 walker.call("set_paused",true)
 match cap_mode:
  "orbit":
   _mode("orbit")
  "mine","core":
   var y:float=155. if cap_mode=="mine" else 3.5
   if mine.has_method("qa_gallery"):mine.call("qa_gallery",y)
   if cap_mode=="core":
    walker.call("teleport",Vector3(-1.8,y,1.38),Vector3(.75,0.,-.65))
    if walker.has_method("set_view"):walker.call("set_view",Vector3(.75,0.,-.65),-17.)
   else:
    walker.call("teleport",Vector3(0.,y,0.),Vector3.FORWARD)
   walker.call("set_paused",true)
  "survey":
   walker.call("teleport",Vector3(16.6,180.1,23.1),Vector3(-.19,0.,-.98))
   walker.call("set_paused",true)
  "shop":
   _mode("shop")
  "title":
   _mode("start")
 Input.mouse_mode=Input.MOUSE_MODE_VISIBLE
func _capture()->void:
 await RenderingServer.frame_post_draw
 var img:Image=get_viewport().get_texture().get_image()
 if img==null or img.save_png(cap_path)!=OK:
  push_error("PLANET_CAPTURE_FAIL")
  get_tree().quit(8)
 else:
  print("PLANET_CAPTURE_OK ",cap_path)
  get_tree().quit()
