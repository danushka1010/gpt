class_name GiantCity
extends Node3D
## Seeded districts are independent streaming units. Each one gets a reserved
## range of network IDs, so a late joiner can restore even unseen settlements.
signal city_damage(id:int)

const CityArt:=preload("res://city_art.gd")
const Map:=preload("res://world.gd")
const FONT:=preload("res://ui_assets/Plex-Regular.ttf")
const SHOP_NAMES:=["ПЕКАРНЯ","АПТЕКА","КНИГИ","МОРОЖЕНОЕ","ПОЧТА","КОФЕ","РЫНОК","ФРУКТЫ","ЦВЕТЫ","СЫРНАЯ"]
const PAVEMENT:=.148
const ROAD:=.048
const Plan:=preload("res://settlement_plan.gd")
const SITE_STRIDE:=Plan.SITE_STRIDE
const VILLAGE_PROPS:=9
const URBAN_PROPS:=31
const ROAD_RADIUS:=17.44
const CITY:=0
const CAR:=1
const LAMP:=2
const STREET:=3
const SIGN:=4

class District extends RefCounted:
	var id:int
	var node:Node3D
	var center:Vector2
	var urban:bool
	var roads:=AStar2D.new()
	var crossings:Dictionary={}
	var property_count:=0
	var citizen_count:=0
	var blades:MeshInstance3D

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
	var ground:=0.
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
	var district:=-1
	var cooldown:=0.
	var driving:=false

var world:Node3D
var art:=CityArt.new()
var props:Array[Prop]=[]
var shops:Array[Prop]=[]
var civilians:Array[Actor]=[]
var traffic:Array[Actor]=[]
var patrols:Array[Patrol]=[]
var sites:Array[Dictionary]=[]
var _loaded:Dictionary={}
var _discovered:Dictionary={}
var _by_resident:Dictionary={}
var _by_prop:Dictionary={}
var _gone:Dictionary={}
var _ruined:Dictionary={}
var _building:District
var _near:=-1
var _route_id:=0
var _population:=0
var _prepare:=0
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
	world=surface
	position=Vector3.UP*Map.MUNICIPALITY_HEIGHT
	var available:Variant=world.get("settlements")
	if available is Array and not available.is_empty():
		sites.assign(available)
	else:
		sites=Plan.generate(int(world.get("world_seed")) if world.get("world_seed")!=null else 0)
	for spec in sites:_population+=int(spec.residents)
	_fx()
	set_active(true)
	_up=true
	print("VALLEY_OK sites=",sites.size()," residents=",_population," active=",_loaded.size())

func _warm_one()->void:
	# Spread mesh creation over the walk out of the cave. This builds only
	# reusable meshes; a district does not exist until it reaches the horizon.
	if _prepare<6:art.cottage(_prepare)
	elif _prepare<12:art.car(_prepare-6)
	elif _prepare<18:
		var v:=_prepare-12
		art.shop(v,2 if v%3 else 1,v%3!=1)
	elif _prepare==18:art.shop(3,1,false,true)
	elif _prepare==19:art.farmyard(1)
	elif _prepare==20:art.mill()
	elif _prepare==21:art.well()
	else:return
	_prepare+=1

func _mount(spec:Dictionary)->void:
	_building=District.new()
	var block:=_building
	block.center=spec.center
	block.id=spec.id
	block.urban=spec.kind=="city"
	block.node=Node3D.new()
	block.node.name=("Town_" if block.urban else "Hamlet_")+str(block.id)
	add_child(block.node)
	_loaded[block.id]=block
	if block.urban:_townscape(spec)
	else:_village(spec)
	assert(block.property_count==(URBAN_PROPS if block.urban else VILLAGE_PROPS))
	assert(block.citizen_count==spec.residents)
	_building=null

func _unmount(id:int)->void:
	# Only compact ID sets persist after unloading. There are no hidden
	# simulation loops or traffic nodes ticking in faraway places.
	var block:District=_loaded[id]
	for patrol in patrols:
		if patrol.district==id:
			patrol.driving=false
			patrol.node.hide()
			patrol.district=-1
	for n in range(civilians.size()-1,-1,-1):
		var a:=civilians[n]
		if a.id/SITE_STRIDE==id:
			_by_resident.erase(a.id)
			civilians.remove_at(n)
	for n in range(traffic.size()-1,-1,-1):
		if traffic[n].prop.id/SITE_STRIDE==id:traffic.remove_at(n)
	for n in range(shops.size()-1,-1,-1):
		if shops[n].id/SITE_STRIDE==id:shops.remove_at(n)
	for n in range(props.size()-1,-1,-1):
		if props[n].id/SITE_STRIDE==id:
			_by_prop.erase(props[n].id)
			props.remove_at(n)
	_loaded.erase(id)
	remove_child(block.node)
	block.node.queue_free()

func _stream()->void:
	var best:=INF
	var wanted:=-1
	for spec in sites:
		var d:=_foot.distance_squared_to(spec.center)
		var radius:=121. if spec.kind=="city" else 100.
		if _loaded.has(spec.id):
			if d>(radius+30.)*(radius+30.):_unmount(spec.id)
		elif d<radius*radius and d<best:
			wanted=spec.id
			best=d
	# A teleport can cross several radii at once. The nearest plot always
	# loads before collision and F checks; newly visible neighbours follow.
	if wanted>=0:_mount(sites[wanted])

func _discover(id:int)->void:
	if _discovered.has(id):return
	_discovered[id]=true
	# Along the main trail: Сосновка -> Заречье -> Кедровск. Off the
	# beaten track, prefer an undiscovered child of the current trail.
	var best:=INF
	var selected:=-1
	for spec in sites:
		if _discovered.has(spec.id):continue
		var priority:=_foot.distance_to(spec.center)
		if spec.parent==id:priority-=500.
		if id<2 and spec.id==id+1:priority-=1000.
		if priority<best:
			best=priority
			selected=spec.id
	_route_id=selected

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
	t.visibility_range_end=66.
	t.cast_shadow=GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	parent.add_child(t)

func _prop(mesh:Mesh,p:Vector2,extent:Vector2,kind:int,yaw:float=0.,caption:String="")->Prop:
	var q:=Prop.new()
	q.id=_building.id*SITE_STRIDE+_building.property_count
	_building.property_count+=1
	var base:=ROAD if kind==CAR else (PAVEMENT if _building.urban else .007)
	q.node=_mesh(mesh,_at(p+_building.center,base),["House","Car","Street lamp","Garden","Sign"][kind],_building.node)
	q.node.rotation.y=yaw
	q.node.visibility_range_end=146. if kind==CITY else 91.
	q.type=kind
	q.half=Vector2(extent.y,extent.x) if kind!=CAR and absf(sin(yaw))>.5 else extent
	q.roof=mesh.get_aabb().end.y
	q.shop_name=caption
	props.append(q)
	_by_prop[q.id]=q
	if kind==CITY:
		shops.append(q)
		if not caption.is_empty():_label(q.node,caption,Vector3(0,2.789,2.751),.417)
	elif kind==SIGN:
		_label(q.node,caption,Vector3(0,2.624,.203),.535 if caption.length()>8 else .633)
	if _ruined.has(q.id):_restore_prop(q)
	return q

func _restore_prop(q:Prop)->void:
	q.broken=true
	for detail in q.node.get_children():detail.hide()
	if q.type==CITY:
		q.node.scale=Vector3(1.04,.094,1.04)
		q.node.rotation.x=.105
	elif q.type==CAR:
		q.node.position.y+=1.45
		q.node.rotation.z=PI
	else:q.node.rotation.x=PI*.48

func _cross(local:Vector2)->int:
	var p:=local+_building.center
	if not _building.crossings.has(p):
		var idx:=_building.roads.get_available_point_id()
		_building.roads.add_point(idx,p)
		_building.crossings[p]=idx
	return _building.crossings[p]

func _road(a:Vector2,c:Vector2)->void:
	_building.roads.connect_points(_cross(a),_cross(c))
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

func _route(points:PackedVector2Array,variant:int,offset:float,car:bool=false)->Actor:
	var a:=Actor.new()
	for point in points:a.route.append(point+_building.center)
	a.speed=4.03+(variant%3)*.76 if car else 1.105+(variant%4)*.116
	a.ground=ROAD if car else (PAVEMENT if _building.urban else .035)
	if car:
		a.prop=_prop(art.car(variant),points[0],Vector2(.91,2.08),CAR)
		a.node=a.prop.node
		traffic.append(a)
	else:
		a.id=_building.id*SITE_STRIDE+_building.citizen_count
		_building.citizen_count+=1
		a.node=_mesh(art.pedestrian(variant),_at(a.route[0],a.ground),"Resident",_building.node)
		a.node.scale*=.9+float(a.id%5)*.039
		a.node.visibility_range_end=79.
		civilians.append(a)
		_by_resident[a.id]=a
		if _gone.has(a.id):
			a.taken=true
			a.node.hide()
	if a.prop and a.prop.broken:
		# Recreate an overturned vehicle at its own route offset rather than
		# piling all abandoned cars at the first node of their loops.
		a.ground+=1.45
	_advance(a,offset,1.)
	return a

func _loop(x:float,z:float,w:float,h:float)->PackedVector2Array:
	return PackedVector2Array([Vector2(x,z),Vector2(x+w,z),Vector2(x+w,z+h),Vector2(x,z+h)])

func _drive_loop(half:float,bend:float)->PackedVector2Array:
	# Curved turns avoid a sudden right-angle pivot at an intersection.
	var nodes:=PackedVector2Array()
	var corners:=_loop(bend-half,bend-half,(half-bend)*2.,(half-bend)*2.)
	for j in 4:
		for k in 6:
			var angle:=PI+(j+k*.2)*PI*.5
			nodes.append(corners[j]+Vector2.from_angle(angle)*bend)
	return nodes

func _townscape(spec:Dictionary)->void:
	var center:Vector2=spec.center
	var v:int=spec.variation
	var r:=ROAD_RADIUS
	for x:float in [-r,0.,r]:_road(Vector2(x,-r),Vector2(x,r))
	for z:float in [-r,r]:
		_road(Vector2(-r,z),Vector2(0.,z))
		_road(Vector2(0.,z),Vector2(r,z))
	for x:float in [-r,0.,r]:
		for z:float in [-r,r]:art.box(x,.021,z,6.035,.049,6.035,Color("424850"))
	for s:float in [-1.,1.]:
		art.box(s*r*.5,.059,0,r-9.23,.117,r*2.-9.03,Color("bbaa91"))
		# The avenue continues into the forest trails at both ends.
		art.box(0,.017,s*(r+3.47),5.926,.048,2.133,Color("494e50"))
	_mesh(art.finish(),_at(center,0.),"The avenue",_building.node,false)
	var index:=0
	for side:float in [-1.,1.]:
		for k in 4:
			var z:=(k-1.5)*6.176
			var b:=(index+v)%6
			var tower:=index==1+(v%2)*4
			var facing:=-side*PI*.5
			var market:=b%3!=1 and not tower
			var market_name:String=SHOP_NAMES[(index+v)%SHOP_NAMES.size()] if market else ""
			var model:=art.shop(3,1,false,true) if tower else art.shop(b,2 if b%3 else 1,market)
			_prop(model,Vector2(side*r*.5,z),Vector2(2.54,2.32),CITY,facing,market_name)
			_prop(art.lamp(),Vector2(side*3.265,z-1.98),Vector2(.216,.216),LAMP)
			_prop(art.flowerbox(),Vector2(side*(r-3.312),z+1.96),Vector2(.823,.39),STREET,facing)
			index+=1
	_prop(art.signboard(),Vector2(6.912,-21.596),Vector2(2.51,.23),SIGN,PI,String(spec.name).to_upper())
	for s:float in [-1.,1.]:
		var square:=_loop(3.928 if s>0. else -13.514,-13.556,9.586,27.112)
		if s<0.:square.reverse()
		for i in 8:_route(square,(v+_building.citizen_count)%7,9.11*i+float(v%9))
	var gate:=_loop(-3.52,-18.64,7.04,4.17)
	_route(gate,v%7,3.01)
	_route(gate,(v+1)%7,14.362)
	var outer:=_drive_loop(r+1.19,3.57)
	var inner:=_drive_loop(r-1.19,2.866)
	inner.reverse()
	for i in 3:
		_route(outer,(v+i)%6,7.7+i*47.81,true)
		_route(inner,(v+i+3)%6,14.7+i*40.412,true)

func _lane(z:float)->float:
	return .712*sin(z*.209)

func _trails(variation:int)->void:
	# The lane is a strip of broken earth with two fine wheel tracks. Its
	# edges curl down into the same meadow as the connecting forest trail.
	var rng:=RandomNumberGenerator.new()
	rng.seed=variation
	var rows:Array[PackedVector3Array]=[]
	var shades:=[Color("756443"),Color("867456"),Color("987f5c"),Color("806f4d"),Color("967c58"),Color("887353"),Color("746248")]
	for step in 25:
		var z:=-16.7+step*33.4/24.
		var x:=_lane(z)
		var taper:=smoothstep(12.5,16.61,absf(z))
		var row:=PackedVector3Array()
		for offset:float in [-2.665,-1.953,-1.172,-.824,.824,1.172,1.953,2.665]:
			var edge:=absf(offset)>2.4
			var north:=rng.randf_range(-.329,.329) if edge else 0.
			var xx:=x+offset+rng.randf_range(-.31,.31) if edge else x+offset
			row.append(Vector3(lerpf(xx,x,taper*.38),-.026 if edge else .035-.065*taper,z+north))
		rows.append(row)
		if step%6==0:
			var p:=Vector2(x,z)
			if step>0:
				var other:=Vector2(_lane(z-8.35),z-8.35)
				var last:=_building.roads.get_closest_point(_building.center+other)
				_building.roads.connect_points(last,_cross(p))
			else:_cross(p)
	for i in rows.size()-1:
		var a:=rows[i]
		var c:=rows[i+1]
		for j in a.size()-1:
			var hue:Color=shades[j]
			hue=hue.lerp(Color("806c4f"),smoothstep(9.1,16.5,absf(a[j].z)))
			art.b.face(a[j],a[j+1],c[j+1],c[j],hue.darkened(rng.randf_range(0.,.046)))
			# Feather the edges into the forest path instead of leaving a
			# straight-edged patch across the trail at each village gate.
			for idx in range(art.b.cols.size()-4,art.b.cols.size()):
				var pt:Vector3=art.b.verts[idx]
				var color:Color=art.b.cols[idx]
				color.a=(1.-smoothstep(9.4,14.5,absf(pt.z)))*(1.-smoothstep(1.212,2.197,absf(pt.x-_lane(pt.z))))
				art.b.cols[idx]=color
	# Irregular tufts and small stones follow both verges and the gaps
	# between the farms; never make a squared off plaza in a hamlet.
	for k in 147:
		var s:=1. if k%2 else -1.
		var z:=rng.randf_range(-16.,16.)
		var x:=s*rng.randf_range(2.19,4.346)+_lane(z)
		if k%4==0:
			var pebble:=rng.randf_range(.043,.139)
			art.box(x,.039,z,pebble,.064,pebble*1.256,Color("b59973"),Basis(Vector3.UP,z))
		else:
			var blade:=Vector3(x,-.023,z)
			for j in 3:
				var angle:=z+j*2.41
				var out:=Vector3(cos(angle),0.,sin(angle))
				var tint:=Color("85923e").lerp(Color("dabe6b"),rng.randf())
				var base:=blade+out*.064
				var crest:=base+out*.189+Vector3.UP*rng.randf_range(.122,.479)
				art.b.face(base+Vector3.RIGHT*.051,base-Vector3.RIGHT*.051,crest-Vector3.RIGHT*.014,crest+Vector3.RIGHT*.014,tint)
	var earth:=art.paint.duplicate() as StandardMaterial3D
	earth.transparency=BaseMaterial3D.TRANSPARENCY_ALPHA
	_mesh(art.finish(earth),_at(_building.center,0.),"Cart tracks & verges",_building.node,false)

func _village(spec:Dictionary)->void:
	var v:int=spec.variation
	var rng:=RandomNumberGenerator.new()
	rng.seed=v
	var side:=1. if v%2==0 else -1.
	_trails(v)
	# Loose rows are intentionally staggered. The sixth plot is always
	# communal: a little well, or a turning flour mill on the grain trail.
	var lots:=[Vector2(-1,-1),Vector2(1,0),Vector2(-1,1),Vector2(1,-1),Vector2(1,1)]
	for k in lots.size():
		var slot:Vector2=lots[k]
		var sx:=slot.x*side
		var center:=Vector2(sx*rng.randf_range(8.03,9.466),slot.y*8.643+rng.randf_range(-.65,.65))
		var yaw:=-sx*PI*.5+rng.randf_range(-.114,.114)
		if k<spec.houses:
			_prop(art.cottage((k+v)%6),center,Vector2(2.558,2.386),CITY,yaw)
		else:
			_prop(art.farmyard((v+k)%3),center,Vector2(2.355,1.222),STREET,yaw)
	var commons:=Vector2(-side*9.482,0.)
	if spec.id==1 or (spec.id>1 and v%3==1):
		var tower:=_prop(art.mill(),commons,Vector2(1.854,1.854),CITY,PI-side*.537)
		if not tower.broken:
			_building.blades=_mesh(art.sails(),Vector3(0.,4.376,2.107),"Turning sails",tower.node)
			_building.blades.rotation.z=v*.087
	else:_prop(art.well(),commons,Vector2(1.057,1.057),STREET,side*PI*.5)
	_prop(art.farmyard(v%3),Vector2(side*7.589,14.02),Vector2(2.355,1.222),STREET,PI)
	_prop(art.car((v+2)%6),Vector2(-side*5.629,-.184),Vector2(.914,2.078),CAR,side*.157+(PI if v%2 else 0.))
	var signpost:=_prop(art.signboard(),Vector2(-side*5.74,-14.13),Vector2(1.97,.212),SIGN,PI-side*.115,String(spec.name).to_upper())
	signpost.node.scale*=.791
	# Aim the first two residents across the entrance so F works on arrival.
	var welcome:=_loop(-3.342,-12.92,6.68,3.128)
	_route(welcome,v%7,3.027)
	_route(welcome,(v+1)%7,11.594)
	var walk:=PackedVector2Array()
	for n in range(-2,3):
		var z:=n*5.33
		walk.append(Vector2(_lane(z)+2.803,z))
	for n in range(2,-3,-1):
		var z:=n*5.33
		walk.append(Vector2(_lane(z)-2.803,z))
	for i in range(2,int(spec.residents)):
		_route(walk,(i+v)%7,(i-2)*54.31/(spec.residents-2)+rng.randf_range(0.,2.3))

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
	a.node.position=_at(current,a.ground)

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
		p.red=_mesh(art.finish(art.lantern),Vector3(.307,1.711,0),"Red",p.node,false)
		art.box(0,0,0,.56,.213,.276,Color("2c88ff"))
		p.blue=_mesh(art.finish(art.lantern),Vector3(-.307,1.711,0),"Blue",p.node,false)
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
	if not _loaded.has(_near):return
	var block:District=_loaded[_near]
	var options:=block.crossings.keys()
	if options.is_empty():return
	p.district=_near
	var start:Vector2=options[0]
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
		_report("Полиция вышла на улицы" if p.id==0 else "Прибыло подкрепление")

func _pursue(p:Patrol,dt:float)->float:
	var a:=_xz(p.node.position)
	if a.distance_squared_to(p.to)<.04:
		p.at=p.to
		var block:District=_loaded[p.district]
		var network:=block.roads
		var path:=network.get_point_path(network.get_closest_point(p.at),network.get_closest_point(_foot))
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
		if p.driving and _near!=-1 and p.district!=_near:
			p.driving=false
			p.node.hide()
		if not p.driving and _arrival<=0. and p.cooldown<=0. and _near!=-1:
			_start_patrol(p)
			_arrival=1.72
		if p.driving:
			var nearby:=_pursue(p,dt)
			distance=minf(distance,nearby)
			if _moving and nearby<.89+_size:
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
	_ruined[p.id]=true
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
	_gone[a.id]=true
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

func _valid_id(id:int,resident:bool)->bool:
	if id<0 or id>=sites.size()*SITE_STRIDE:return false
	var spec:Dictionary=sites[id/SITE_STRIDE]
	var count:int=spec.residents if resident else (URBAN_PROPS if spec.kind=="city" else VILLAGE_PROPS)
	return id%SITE_STRIDE<count

func apply_remote_consume(id:int)->void:
	if _gone.has(id) or not _valid_id(id,true):return
	if _by_resident.has(id):_eat(_by_resident[id],false,Vector2.ZERO)
	else:
		_gone[id]=true
		_consumed.append(id)

func apply_remote_damage(id:int)->void:
	if _ruined.has(id) or not _valid_id(id,false):return
	if _by_prop.has(id):_smash(_by_prop[id],false)
	else:
		_ruined[id]=true
		_damage.append(id)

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
	_stream()
	_town=""
	_near=-1
	var cave:=absf(next.x)<17. and next.y>=-20. and next.y<16.
	_zone="Пещера" if cave else "Лес великанов"
	if not cave and world.has_method("is_lakeside") and world.is_lakeside(next.x,next.y):_zone="Озеро"
	for spec in sites:
		var area:Rect2=spec.area
		if not area.grow(12.).has_point(next):continue
		_near=spec.id
		_town=spec.name
		if area.grow(1.).has_point(next):
			_zone=_town
			if _live:_discover(_near)
		break
	if _live and _moving and _near>=0:_collide()
	if _live:_spot()
	if cave and _level>0:
		_heat=0.
		_set_level()

func get_status()->Dictionary:
	var label:="Пещера"
	var target:=Vector3.ZERO
	if _route_id>=0 and _route_id<sites.size():
		var goal:Dictionary=sites[_route_id]
		label=goal.name
		target=_at(goal.center,Map.MUNICIPALITY_HEIGHT)
	return {"zone":_zone,"wanted":_level,"news":_news,"stunned":_stun>0.,
		"population":_population-_consumed.size(),"route_label":label,"route_target":target,
		"discovered":_discovered.size()}

func _process(delta:float)->void:
	if not _up or not _live:return
	var dt:=minf(.10,delta)
	_clock+=dt
	_news_t-=dt
	if _news_t<=0.:_news=""
	_police(dt)
	_warm_one()
	for block:District in _loaded.values():
		if block.blades and block.blades.is_visible_in_tree():block.blades.rotation.z+=dt*.49
	for a in civilians:
		if a.taken:continue
		var dist:=_xz(a.node.position).distance_squared_to(_foot)
		if dist>81.*81.:continue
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
		if not a.prop.broken and _foot.distance_squared_to(_xz(a.node.position))<96.*96.:_advance(a,a.speed*dt,dt)
	# Cut away the one opaque facade that would cover the player's torso.
	var camera:=get_viewport().get_camera_3d()
	if camera:
		var eye:=camera.global_position
		var target:=_at(_foot,world.height_at(_foot.x,_foot.y)+4.7*_size)
		for h in shops:
			if h.broken:continue
			var center:=h.node.global_position
			var box:=AABB(center-_at(h.half,.1),_at(h.half*2.,h.roof+.22))
			h.node.visible=not box.intersects_segment(eye,target)
