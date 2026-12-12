class_name GiantCity
extends Node3D
## Two places in the valley. Roads, footpaths and breakable props share the
## same coordinate system. Stable ordinals let peers replay changes only once.

signal city_damage(id:int)

const CityArt:=preload("res://city_art.gd")
const Map:=preload("res://world.gd")
const FONT:=preload("res://ui_assets/Plex-Regular.ttf")
const SHOP_NAMES:=["ПЕКАРНЯ","АПТЕКА","КНИГИ","МОРОЖЕНОЕ","ПОЧТА","КОФЕ","РЫНОК","ФРУКТЫ","ЦВЕТЫ","СЫРНАЯ"]
const PAVEMENT:=.148
const ROAD:=.048
const HOME:="Кедровск"
const HAMLET:="Сосновка"
const CITY:=0
const CAR:=1
const LAMP:=2
const STREET:=3
const SIGN:=4

class Prop extends RefCounted:
	var node:MeshInstance3D
	var id:int
	var type:int
	var half:Vector2
	var broken:=false
	var roof:float
	var shop_name:=""

class Actor extends RefCounted:
	var node:MeshInstance3D
	var route:PackedVector2Array
	var leg:=0
	var speed:=0.
	var id:=-1
	var panic:=0.
	var prop:Prop
	var taken:=false
	var running:=false

class Patrol extends RefCounted:
	var node:MeshInstance3D
	var red:MeshInstance3D
	var blue:MeshInstance3D
	var at:Vector2
	var to:Vector2
	var id:int
	var cooldown:=0.
	var driving:=false

var world:Node3D
var art:=CityArt.new()
var props:Array[Prop]=[]
var shops:Array[Prop]=[]
var civilians:Array[Actor]=[]
var traffic:Array[Actor]=[]
var patrols:Array[Patrol]=[]
var network:=AStar2D.new()
var intersections:Dictionary={}
var _dust:Mesh
var _ring:Mesh
var _foot:=Vector2.ZERO
var _size:=1.
var _moving:=false
var _vel:=Vector2.DOWN
var _zone:="Пещера"
var _town:=""
var _news:=""
var _news_t:=0.
var _spotted:Dictionary={}
var _heat:=0.
var _calm:=0.
var _level:=0
var _clock:=0.
var _arrival:=0.
var _pulse:=0.
var _stun:=0.
var _sound:=true
var _siren:AudioStreamPlayer
var _clatter:AudioStreamPlayer
var _up:=false
var _live:=true
var _consumed:=PackedInt32Array()
var _damage:=PackedInt32Array()
var last_consumed_id:=-1

func setup(surface:Node3D)->void:
	if _up:return
	var start:=Time.get_ticks_msec()
	world=surface
	position=Vector3.UP*Map.MUNICIPALITY_HEIGHT
	_paving()
	_buildings()
	_actors()
	_fx()
	set_active(true)
	_up=true
	print("VALLEY_OK houses=",shops.size()," citizens=",civilians.size()," traffic=",traffic.size()," effects=",props.size()," ms=",Time.get_ticks_msec()-start)

func set_active(on:bool)->void:
	_live=on
	set_process(on)
	if not on and _siren:
		_siren.stop()
		_clatter.stop()
		_stun=0.

func set_sound_enabled(on:bool)->void:
	_sound=on
	if not on and _siren:
		_siren.stop()
		_clatter.stop()

func _xz(p:Vector3)->Vector2:
	return Vector2(p.x,p.z)

func _at(p:Vector2,y:float)->Vector3:
	return Vector3(p.x,y,p.y)

func _mesh(m:Mesh,p:Vector3,title:String,owner_:Node3D=self,shadow:bool=true)->MeshInstance3D:
	var node:=MeshInstance3D.new()
	node.name=title
	node.mesh=m
	node.position=p
	if not shadow:node.cast_shadow=GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	owner_.add_child(node)
	return node

func _label(parent:Node3D,s:String,p:Vector3,meters:float)->void:
	var t:=Label3D.new()
	t.font=FONT
	t.position=p
	t.font_size=48
	t.pixel_size=meters/48.
	t.outline_size=2
	t.modulate=Color("fff1ce")
	t.outline_modulate=Color("ffd397")
	t.text=s
	t.double_sided=false
	t.cast_shadow=GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	parent.add_child(t)

func _prop(mesh:Mesh,p:Vector2,extent:Vector2,kind:int,yaw:float=0.,caption:String="")->Prop:
	var q:=Prop.new()
	q.id=props.size()
	q.node=_mesh(mesh,_at(p,ROAD if kind==CAR else PAVEMENT),["House","Car","Street lamp","Planter","Sign"][kind])
	q.node.rotation.y=yaw
	q.type=kind
	q.half=Vector2(extent.y,extent.x) if absf(sin(yaw))>.5 else extent
	q.roof=mesh.get_aabb().end.y
	q.shop_name=caption
	props.append(q)
	if kind==CITY:
		shops.append(q)
		if not caption.is_empty():_label(q.node,caption,Vector3(0,2.789,2.751),.443)
	elif kind==SIGN:
		_label(q.node,caption,Vector3(0,2.624,.203),.595 if caption.length()>8 else .68)
	return q

func _cross(p:Vector2)->int:
	if not intersections.has(p):
		var idx:=network.get_available_point_id()
		network.add_point(idx,p)
		intersections[p]=idx
	return intersections[p]

func _road(a:Vector2,c:Vector2)->void:
	network.connect_points(_cross(a),_cross(c))
	var mid:=(a+c)*.5
	var length:=a.distance_to(c)
	var d:=a.direction_to(c)
	var n:=d.orthogonal()
	var spin:=Basis(Vector3.UP,atan2(d.x,d.y))
	art.box(mid.x,.019,mid.y,5.93,.048,length+.06,Color("424850"),spin)
	for sign_:float in [-1.,1.]:
		var q:=mid+n*sign_*2.76
		art.box(q.x,ROAD,q.y,.072,.01,length-6.04,Color("dcd7bd"),spin)
		var r:=mid+n*sign_*3.87
		art.box(r.x,.071,r.y,1.83,.136,length-6.,Color("aa9984"),spin)
		var curb:=mid+n*sign_*3.08
		art.box(curb.x,.078,curb.y,.235,.14,length-6.,Color("c8bba5"),spin)
		for k in range(0,int((length-6.)*.57)):
			var seam:=a+d*(3.+float(k)*1.75)+n*sign_*3.89
			art.box(seam.x,.14,seam.y,1.80,.007,.04,Color("998f7d"),spin)
	var count:=maxi(1,floori((length-8.)/3.))
	for k in count:
		var q:=mid+d*((k-(count-1)*.5)*3.)
		art.box(q.x,ROAD,q.y,.123,.008,1.56,Color("ffe19b"),spin)
	if length>=19:
		for s:float in [-1.,1.]:
			for i in range(-3,4):
				var q:=mid+d*(length*.5-3.97)*s+n*(i*.708)
				art.box(q.x,ROAD,q.y,.413,.009,1.49,Color("e8e1ca"),spin)

func _paving()->void:
	for x:int in [-21,0,21]:
		_road(Vector2(x,90),Vector2(x,111))
		_road(Vector2(x,111),Vector2(x,132))
	for z:int in [90,111,132]:
		_road(Vector2(-21,z),Vector2(0,z))
		_road(Vector2(0,z),Vector2(21,z))
	_road(Vector2(0,78),Vector2(0,90))
	_road(Vector2(21,90),Vector2(48,90))
	for x:int in [48,72]:
		_road(Vector2(x,78),Vector2(x,90))
		_road(Vector2(x,90),Vector2(x,102))
	for z:int in [78,90,102]:
		_road(Vector2(48,z),Vector2(72,z))
	for p:Vector2 in intersections:
		art.box(p.x,.021,p.y,6.035,.049,6.035,Color("424850"))
	for x in [-10.5,10.5]:
		for z in [100.5,121.5]:
			art.box(x,.059,z,14.58,.117,14.58,Color("ae9d86"))
		art.box(x,.059,136.12,14.58,.117,2.46,Color("a49581"))
		art.box(x,.059,83.9,14.58,.117,5.68,Color("ae9d86"))
	for z in [84.,96.]:
		art.box(60,.059,z,17.85,.117,5.76,Color("b9a98e"))
	# A curved gravel trail meets the pavement on the forest side.
	for i in 8:
		var z:=76.2-i*.36
		var x:=3.-i*.098
		art.box(0,.019,z,x*2.,.037,.36,Color("8b806b").lerp(Color("d3aa68"),float(i)*.124))
	_mesh(art.finish(),Vector3.ZERO,"Crossroads and sidewalks",self,false)

func _buildings()->void:
	var nr:=0
	for x in [-10.5,10.5]:
		for z in [100.5,121.5]:
			for dx in [-2.88,2.88]:
				for dz in [-2.85,2.85]:
					var tower:bool=x>0 and dx<0 and dz<0 and z>110
					var market:bool=nr%3!=1 and not tower
					var caption:String=SHOP_NAMES[(nr+2)%10] if market else ""
					var h:=2 if tower else [2,3,2,1,2,2,3][nr%7] as int
					var yaw:=PI if dz<0 else .0
					var gate:bool=absf(x+dx)<9. and nr%2==1
					if gate:yaw=-signf(x)*PI*.5
					_prop(art.shop(nr%6,h,market,tower),Vector2(x+dx,z+dz),Vector2(2.54,2.32),CITY,yaw,caption)
					nr+=1
		# The entrance frames the main avenue; leave the ridge visible beyond.
		_prop(art.shop(2 if x<0 else 1,1,true),Vector2(x,83.76),Vector2(2.54,2.32),CITY,PI,"ПЕКАРНЯ" if x<0 else "КОФЕ")
		for dz in [95.,107.,116.,128.]:
			_prop(art.lamp(),Vector2(x*.307,dz),Vector2(.24,.24),LAMP)
			_prop(art.flowerbox(),Vector2(x*1.49,dz),Vector2(.83,.39),STREET)
		for dz in [86.25,107.25,128.25]:
			_prop(art.lamp(),Vector2(x*1.677,dz),Vector2(.24,.24),LAMP)
	for x in [53.9,60.,66.1]:
		for z in [84.,96.]:
			var village_shop:bool=x==60.
			var label:="ПОЧТА" if z<90. else "РЫНОК"
			_prop(art.shop(nr%6,1,village_shop),Vector2(x,z),Vector2(2.54,2.32),CITY,.0 if z<90. else PI,label if village_shop else "")
			nr+=1
	for x in [51.46,68.54]:
		for z in [86.31,93.69]:
			_prop(art.lamp(),Vector2(x,z),Vector2(.24,.24),LAMP)
	_prop(art.signboard(),Vector2(6.48,80.15),Vector2(2.51,.21),SIGN,PI,"КЕДРОВСК")
	_prop(art.signboard(),Vector2(43.7,95.48),Vector2(2.51,.21),SIGN,-PI*.5,"СОСНОВКА")

func _route(nodes:PackedVector2Array,variant:int,offset:float,car:bool=false)->Actor:
	var a:=Actor.new()
	a.route=nodes
	a.speed=4.3+(variant%3)*.76 if car else 1.16+(variant%4)*.117
	if car:
		a.prop=_prop(art.car(variant),nodes[0],Vector2(.86,1.86),CAR)
		a.node=a.prop.node
		traffic.append(a)
	else:
		a.id=civilians.size()
		a.node=_mesh(art.pedestrian(variant),_at(nodes[0],PAVEMENT),"Resident")
		a.node.scale*=.9+float(a.id%5)*.039
		civilians.append(a)
	_advance(a,offset,1.)
	return a

func _loop(x:float,z:float,w:float,h:float)->PackedVector2Array:
	return PackedVector2Array([Vector2(x,z),Vector2(x+w,z),Vector2(x+w,z+h),Vector2(x,z+h)])

func _actors()->void:
	# Distinct routes and deterministic IDs. The first two residents walk
	# across the city gate so a player coming through the woods can try F.
	var gate:=_loop(-3.5,82.,7.,4.42)
	_route(gate,0,3.57)
	_route(gate,1,15.03)
	for side:float in [-1.,1.]:
		_route(PackedVector2Array([Vector2(3.76*side,78.4),Vector2(3.76*side,91.5)]),5 if side>0. else 6,1.15)
		_route(PackedVector2Array([Vector2(16.5*side,86.3),Vector2(3.81*side,86.3)]),3 if side>0. else 2,5.1)
	for x in [-17.27,3.73]:
		for z in [93.73,114.73]:
			var walk:=_loop(x,z,13.54,13.54)
			for i in 6:
				_route(walk,civilians.size()%7,(9.005*i)+1.3)
	for z in [81.69,93.69]:
		var walk:=_loop(51.69,z,16.62,4.62)
		for i in 5:_route(walk,civilians.size()%7,8.44*i)
	_route(PackedVector2Array([Vector2(18.,93.85),Vector2(51.55,93.85)]),4,18.)
	_route(PackedVector2Array([Vector2(18.,86.15),Vector2(51.66,86.15)]),1,10.)
	var outer:=_loop(-22.42,88.58,44.84,44.84)
	for i in 4:_route(outer,i,7.+i*44.84,true)
	var inner:=_loop(-1.42,91.42,21.,39.16)
	inner.reverse()
	for i in 3:_route(inner,4-i,4.+i*40.1,true)
	_route(_loop(-19.58,109.58,21.,21.),1,11.,true)
	_route(_loop(46.58,76.58,26.84,26.84),0,27.,true)
	_route(_loop(46.58,76.58,26.84,26.84),4,79.,true)
	_route(_loop(19.58,88.58,53.84,2.84),2,11.,true)

	# Facing the approach, +X lies to the left from the player's perspective.
	_prop(art.signboard(),Vector2(6.59,93.37),Vector2(2.51,.21),SIGN,PI,"← СОСНОВКА")

func _advance(a:Actor,left:float,dt:float)->void:
	var current:=_xz(a.node.position)
	var aim:=a.route[(a.leg+1)%a.route.size()]
	while left>0.:
		var dist:=current.distance_to(aim)
		if dist>left:
			current=current.move_toward(aim,left)
			break
		left-=dist
		current=aim
		a.leg=(a.leg+1)%a.route.size()
		aim=a.route[(a.leg+1)%a.route.size()]
	var dir:=current.direction_to(aim)
	if dir!=Vector2.ZERO:
		a.node.rotation.y=lerp_angle(a.node.rotation.y,atan2(dir.x,dir.y),minf(1.,dt*(6.5 if a.prop else 12.)))
	a.node.position=_at(current,ROAD if a.prop else PAVEMENT)

func _fx()->void:
	# Shared meshes and short generated PCM samples keep web exports small.
	art.tube(Vector3.DOWN*.49,Vector3.UP*.31,.47,.64,Color("e7c892"),6)
	art.tube(Vector3.UP*.304,Vector3.UP*.58,.64,.17,Color("f8dea4"),6)
	_dust=art.finish()
	for n in 32:
		var t:float=n*TAU/32.
		art.box(cos(t),0,sin(t),.039,.094,.185,Color("63e0ff"),Basis(Vector3.UP,-t))
	_ring=art.finish(art.lantern)
	for i in range(3):
		var p:=Patrol.new()
		p.id=i
		p.node=_mesh(art.car(-1),Vector3.ZERO,"Patrol")
		art.box(0,0,0,.56,.213,.276,Color("ff3541"))
		p.red=_mesh(art.finish(art.lantern),Vector3(.32,1.79,0),"Red",p.node,false)
		art.box(0,0,0,.56,.213,.276,Color("2c88ff"))
		p.blue=_mesh(art.finish(art.lantern),Vector3(-.32,1.79,0),"Blue",p.node,false)
		p.node.hide()
		patrols.append(p)
	_siren=_audio(true)
	_clatter=_audio(false)

func _audio(loop:bool)->AudioStreamPlayer:
	var speaker:=AudioStreamPlayer.new()
	var wav:=AudioStreamWAV.new()
	wav.format=AudioStreamWAV.FORMAT_16_BITS
	wav.mix_rate=12000
	var n:=18000 if loop else 4800
	var pcm:=PackedByteArray()
	pcm.resize(n*2)
	var rng:=RandomNumberGenerator.new()
	rng.seed=807
	var phase:=0.
	for i in n:
		var t:=float(i)/n
		var y:=0.
		if loop:
			phase+=TAU*(570.+154.*sin(TAU*t))/wav.mix_rate
			y=(sin(phase)+.15*sin(2.*phase)+.09*sin(3.*phase))*.48
		else:
			y=(.52*sin(t*TAU*(50.-21.*t))+.46*rng.randf_range(-1.,1.))*exp(-t*5.2)
		pcm.encode_s16(i*2,int(y*27000.))
	wav.data=pcm
	if loop:
		wav.loop_mode=AudioStreamWAV.LOOP_FORWARD
		wav.loop_end=n
	speaker.stream=wav
	speaker.volume_db=-22. if loop else -9.
	add_child(speaker)
	return speaker

func _release_cloud(at:Vector3,count:int,spread:float)->void:
	for k in count:
		var a:=float(k)*2.39996+_clock
		var step:=Vector3(sin(a),.32+float(k%3)*.25,cos(a))*spread
		var q:=_mesh(_dust,at+step*.09,"Poof",self,false)
		q.scale=Vector3.ONE*.08
		var t:=q.create_tween()
		t.tween_property(q,"scale",Vector3.ONE*spread*.51,.16)
		t.tween_property(q,"scale",Vector3.ONE*.01,.43)
		t.parallel().tween_property(q,"position",at+step,.43).set_trans(Tween.TRANS_QUAD).set_ease(Tween.EASE_OUT)
		t.tween_callback(q.queue_free)

func _intact_between(a:Vector2,c:Vector2)->bool:
	var distance:=a.distance_to(c)
	for h in shops:
		if h.broken:continue
		var p:=_xz(h.node.position)
		if p.distance_squared_to(c)>(distance+4.)*(distance+4.):continue
		var r:=(Geometry2D.get_closest_point_to_segment(p,a,c)-p).abs()
		if r.x<h.half.x and r.y<h.half.y:return true
	return false

func _spot()->void:
	if _town.is_empty() or _spotted.has(_town) or _level>0:return
	for a in civilians:
		if a.taken:continue
		var pos:=_xz(a.node.position)
		if pos.distance_squared_to(_foot)<24.*24. and not _intact_between(pos,_foot):
			_spotted[_town]=true
			_report(_town+": жители заметили великана!")
			_noise(1.0,"")
			return

func _report(headline:String)->void:
	if headline.is_empty():return
	_news=headline
	_news_t=6.

func _set_level()->void:
	var old:=_level
	_level=3 if _heat>=5. else (2 if _heat>=2. else (1 if _heat>.0 else 0))
	if old==0 and _level>0:_arrival=2.5
	if _level>old and _level>=2:_arrival=minf(_arrival,1.)
	if _level==0 and old>0:
		_report("В долине снова спокойно")
		for p in patrols:
			p.node.hide()
			p.driving=false
		_siren.stop()
		_spotted.clear()

func _noise(amount:float,event:String)->void:
	_heat=minf(8.,_heat+amount)
	_calm=0.
	_set_level()
	_report(event)

func _start_patrol(p:Patrol)->void:
	var options:=[Vector2(-21,132),Vector2(21,132),Vector2(72,102),Vector2(72,78),Vector2(-21,90)]
	var start:Vector2=options[p.id]
	var best:=INF
	for n in range(options.size()):
		var at:Vector2=options[(p.id*2+n)%options.size()]
		var score:=absf(at.distance_to(_foot)-33.)+n*.48
		for other in patrols:
			if other.driving and other.at==at:score+=22.
		if score<best:
			best=score
			start=at
	p.driving=true
	p.at=start
	p.to=start
	p.node.position=_at(start,ROAD)
	p.node.show()
	if _clock>1. and _news_t<3.8:
		_report("Полиция вышла на улицы" if p.id==0 else "В город прибыло подкрепление")

func _pursue(p:Patrol,dt:float)->float:
	var a:=_xz(p.node.position)
	if a.distance_squared_to(p.to)<.04:
		p.at=p.to
		var path:=network.get_point_path(_cross(p.at),network.get_closest_point(_foot))
		if path.size()>1:p.to=path[1]
	# On the last street approach the giant's projection between crossroads.
	var aim:=p.to
	if p.to!=p.at:
		var projection:=Geometry2D.get_closest_point_to_segment(_foot,p.at,p.to)
		if projection.distance_squared_to(_foot)<9.:
			aim=projection
	var dir:=a.direction_to(aim)
	var d:=a.distance_to(_foot)
	if d>3.75+_size or dir.dot(_foot-a)<0.:
		a=a.move_toward(aim,dt*(6.4+1.28*_level))
	if dir.length_squared()>.1:
		p.node.rotation.y=lerp_angle(p.node.rotation.y,atan2(dir.x,dir.y),minf(1.,dt*8.))
	p.node.position=_at(a,ROAD)
	p.red.visible=fmod(_clock*3.78+p.id*.125,1.)<.53
	p.blue.visible=not p.red.visible
	if _level>=2 and d<11. and _pulse<=0. and not _intact_between(a,_foot):
		var ring:=_mesh(_ring,p.node.position+Vector3.UP*.31,"Echo",self,false)
		var t:=ring.create_tween()
		t.tween_property(ring,"scale",Vector3(11.,2.,11.),.45)
		t.tween_callback(ring.queue_free)
		_stun=.79
		_pulse=5.2 if _level==2 else 3.6
	return d

func _police(dt:float)->void:
	_pulse=maxf(0.,_pulse-dt)
	_stun=maxf(0.,_stun-dt)
	if _level==0:return
	_calm+=dt
	_arrival-=dt
	var distance:=INF
	for p in patrols:
		p.cooldown-=dt
		if p.id>=_level:
			p.node.hide()
			p.driving=false
			continue
		if not p.driving and _arrival<=0. and p.cooldown<=0.:
			_start_patrol(p)
			_arrival=1.72
		if p.driving:
			distance=minf(distance,_pursue(p,dt))
			if _moving and distance<.89+_size:
				p.driving=false
				p.cooldown=9.
				p.node.hide()
				_release_cloud(p.node.position+Vector3.UP*.63,6,2.2)
				_noise(1.4,"Великан сбил патрульную машину!")
				if _sound:_clatter.play()
	if distance<45. and _sound:
		_siren.volume_db=lerpf(-20.,-48.,clampf(distance/45.,0.,1.))
		if not _siren.playing:_siren.play()
	else:_siren.stop()
	var outside:=_town.is_empty() and distance>19.
	if _calm>(3. if outside else 18.):
		_heat=maxf(0.,_heat-dt*(.82 if outside else .29))
		_set_level()

func _smash(p:Prop,local:bool)->void:
	if p.broken:return
	p.broken=true
	_damage.append(p.id)
	var hit:=p.node.position
	if local:
		city_damage.emit(p.id)
		if p.type==CITY:
			var headline:="Великан разрушил дом" if p.shop_name.is_empty() else "Великан разгромил магазин «"+p.shop_name.capitalize()+"»"
			_noise(2.,headline)
		elif p.type==CAR:_noise(1.3,"На дороге перевернулся автомобиль!")
		else:_noise(.51,"Великан громит улицы!")
		if _sound:_clatter.play()
	var node:=p.node
	node.show()
	var impulse:=_vel if local else Vector2.DOWN
	var t:=node.create_tween().set_parallel(true)
	if p.type==CITY:
		for c in node.get_children():c.hide()
		t.tween_property(node,"scale",Vector3(1.04,.094,1.04),.51).set_trans(Tween.TRANS_QUAD).set_ease(Tween.EASE_IN)
		t.tween_property(node,"rotation:x",.105,.51)
		_release_cloud(hit+Vector3.UP*.69,10,3.61)
	elif p.type==CAR:
		var end:=hit+_at(impulse*3.1,1.46)
		t.tween_property(node,"position",hit.lerp(end,.5)+Vector3.UP*2.4,.33).set_trans(Tween.TRANS_QUAD).set_ease(Tween.EASE_OUT)
		t.tween_property(node,"rotation:z",PI,.67)
		t.chain().tween_property(node,"position",end,.33).set_trans(Tween.TRANS_QUAD).set_ease(Tween.EASE_IN)
		_release_cloud(hit,5,1.86)
	else:
		t.tween_property(node,"rotation:x",PI*.48,.43).set_trans(Tween.TRANS_BOUNCE).set_ease(Tween.EASE_OUT)
		_release_cloud(hit,4,1.32)

func _collide()->void:
	for p in props:
		if p.broken:continue
		var delta:=_foot-_xz(p.node.position)
		if delta.length_squared()>45.:continue
		if p.type==CAR:delta=delta.rotated(p.node.rotation.y)
		var outside:=(delta.abs()-p.half).max(Vector2.ZERO)
		var radius:=(.69 if p.type!=CITY else 1.05)*_size
		if outside.length_squared()<=radius*radius:_smash(p,true)

func _eat(a:Actor,local:bool,forward:Vector2)->void:
	if a.taken:return
	a.taken=true
	_consumed.append(a.id)
	var node:=a.node
	if local:
		_noise(2.35,"Великан съел жителя и растёт!")
		var to:=_at(_foot+forward*(1.03*_size),7.42*_size)
		var t:=node.create_tween().set_parallel(true)
		t.tween_property(node,"position",to,.41).set_trans(Tween.TRANS_SINE)
		t.tween_property(node,"scale",Vector3.ONE*.06,.41).set_trans(Tween.TRANS_QUAD).set_ease(Tween.EASE_IN)
		t.tween_property(node,"rotation:x",.71,.39)
		t.chain().tween_callback(node.hide)
	else:
		node.hide()
	_release_cloud(node.position+Vector3.UP*.94,5,1.28)

func try_consume(origin:Vector3,forward:Vector3,reach:float)->bool:
	last_consumed_id=-1
	if not _live or not origin.is_finite() or not forward.is_finite() or reach<=0.:return false
	var start:=_xz(origin)
	var facing:=_xz(forward).normalized()
	if facing.is_zero_approx():return false
	var best:=INF
	var meal:Actor
	for a in civilians:
		if a.taken:continue
		var pos:=_xz(a.node.position)
		var v:=pos-start
		var dist:=v.length()
		if dist>reach:continue
		var dot:=v.normalized().dot(facing)
		if dot<.13 and dist>1.32:continue
		var score:=dist+1.38*(1.-dot)
		if score<best and not _intact_between(start,pos):
			best=score
			meal=a
	if not meal:return false
	_foot=start
	last_consumed_id=meal.id
	_eat(meal,true,facing)
	return true

func apply_remote_consume(id:int)->void:
	if id>=0 and id<civilians.size():_eat(civilians[id],false,Vector2.ZERO)

func apply_remote_damage(id:int)->void:
	if id>=0 and id<props.size():_smash(props[id],false)

func export_damage()->PackedInt32Array:
	return _damage.duplicate()

func export_consumed()->PackedInt32Array:
	return _consumed.duplicate()

func update_giant(pos:Vector3,size:float,moving:bool)->void:
	if not pos.is_finite():return
	var next:=_xz(pos)
	if next.distance_squared_to(_foot)>.001:_vel=_foot.direction_to(next)
	_foot=next
	_size=clampf(size,1.,2.)
	_moving=moving
	_town=""
	if Map.TOWN.grow(13.).has_point(next):_town=HOME
	elif Map.VILLAGE.grow(11.).has_point(next):_town=HAMLET
	if Map.TOWN.grow(1.7).has_point(next):_zone=HOME
	elif Map.VILLAGE.grow(2.).has_point(next):_zone=HAMLET
	elif Map.HIGHWAY.has_point(next):_zone="Лесное шоссе"
	elif pos.z<20.:_zone="Пещера"
	elif next.distance_to(Vector2(-51.,86.))<30.:_zone="Озеро"
	else:_zone="Лес великанов"
	if _live and _moving and not _town.is_empty():_collide()
	if _live:_spot()
	if pos.z<35.:
		for h in shops:
			if not h.broken:h.node.show()
	if pos.z<20. and _level>0:
		_heat=0.
		_set_level()

func get_status()->Dictionary:
	return {"zone":_zone,"wanted":_level,"news":_news,"stunned":_stun>0.,"population":civilians.size()-_consumed.size()}

func _process(delta:float)->void:
	if not _up or not _live:return
	var dt:=minf(.10,delta)
	_clock+=dt
	_news_t-=dt
	if _news_t<=0.:_news=""
	_police(dt)
	if _foot.y<23. and _level==0:return
	for a in civilians:
		if a.taken:continue
		var dist:=_xz(a.node.position).distance_squared_to(_foot)
		var fleeing:=dist<135. and _level>0
		if fleeing and not a.running:
			var dir:=a.route[(a.leg+1)%a.route.size()]-_xz(a.node.position)
			if dir.dot(_foot-_xz(a.node.position))>0.:
				a.route.reverse()
				a.leg=posmod(a.route.size()-2-a.leg,a.route.size())
		a.running=fleeing
		a.panic=1.42 if fleeing else maxf(0.,a.panic-dt)
		_advance(a,a.speed*dt*(2.02 if a.panic>0. else 1.),dt)
	for a in traffic:
		if not a.prop.broken:_advance(a,a.speed*dt,dt)
	# Cut away the one opaque facade that would cover the player's torso.
	var camera:=get_viewport().get_camera_3d()
	if camera and _foot.y>32.:
		var eye:=camera.global_position
		var target:=_at(_foot,world.height_at(_foot.x,_foot.y)+4.7*_size)
		for h in shops:
			if h.broken:continue
			var center:=h.node.global_position
			var box:=AABB(center-_at(h.half,.1),_at(h.half*2.,h.roof+.22))
			h.node.visible=not box.intersects_segment(eye,target)
