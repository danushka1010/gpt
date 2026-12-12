extends RefCounted
## Hand assembled facades: one indexed surface per building or moving prop.
## All pieces are modelled in metres. Local street-facing direction is +Z.
const Brush=preload("res://world.gd").Batch
const IVORY:=Color("ffe4b8")
const INK:=Color("283747")
const GLASS:=Color("38606a")
const PAVING:=Color("c7b392")
const WALNUT:=Color("814938")
const LIME:=Color("92ac59")
const BRASS:=Color("e5ad56")
const ROOFS:=[Color("24605d"),Color("a04732"),Color("3e5366"),Color("924539"),Color("45505a")]
const WALLS:=[Color("dea156"),Color("c5daba"),Color("ce7157"),Color("719fa5"),Color("edc986"),Color("dad0ac")]
const TENTS:=[Color("c94132"),Color("187773"),Color("d18026"),Color("195579")]
var paint:=StandardMaterial3D.new()
var walker:=ShaderMaterial.new()
var lantern:=StandardMaterial3D.new()
var cache:Dictionary={}
var b:=Brush.new()
var uv_mark:=Vector2.ZERO
func _init()->void:
	paint.vertex_color_use_as_albedo=true
	paint.vertex_color_is_srgb=true
	paint.roughness=.96
	paint.metallic_specular=.06
	paint.albedo_color=Color(.845,.845,.845)
	paint.cull_mode=BaseMaterial3D.CULL_DISABLED
	lantern.vertex_color_use_as_albedo=true
	lantern.vertex_color_is_srgb=true
	lantern.shading_mode=BaseMaterial3D.SHADING_MODE_UNSHADED
	var gait:=Shader.new()
	gait.code="""shader_type spatial;
render_mode cull_disabled, diffuse_lambert;
void vertex(){
	float pivot=UV.y;
	float a=UV.x*sin(TIME*9.4+MODEL_MATRIX[3].x*.27+MODEL_MATRIX[3].z*.32);
	vec2 leg=VERTEX.yz-vec2(pivot,0.0);
	VERTEX.yz=vec2(pivot,0.)+mat2(vec2(cos(a),sin(a)),vec2(-sin(a),cos(a)))*leg;
}
void fragment(){
	ALBEDO=COLOR.rgb;
	ROUGHNESS=.97;
}"""
	walker.shader=gait

func finish(mat:Material=null)->ArrayMesh:
	var m:=ArrayMesh.new()
	b.add_surface(m,mat if mat else paint)
	b=Brush.new()
	return m

func _plane(c:Vector3,u:Vector3,v:Vector3,col:Color)->void:
	b.face(c-u-v,c-u+v,c+u+v,c+u-v,col,Rect2(uv_mark,Vector2.ZERO))

func box(x:float,y:float,z:float,w:float,h:float,d:float,col:Color,spin:Basis=Basis.IDENTITY)->void:
	var p:=Vector3(x,y,z)
	var r:=spin.x*w*.5
	var a:=spin.y*h*.5
	var f:=spin.z*d*.5
	_plane(p+f,r,a,col)
	_plane(p-f,-r,a,col)
	_plane(p+r,-f,a,col)
	_plane(p-r,f,a,col)
	_plane(p+a,r,-f,col)
	_plane(p-a,r,f,col)

func tube(p:Vector3,q:Vector3,rb:float,rt:float,col:Color,n:int=8,phase:float=.0)->void:
	var axis:=(q-p).normalized()
	var r:=(axis.cross(Vector3.FORWARD if absf(axis.z)<.8 else Vector3.RIGHT)).normalized()
	var s:=axis.cross(r)
	for i in n:
		var a:=TAU*float(i)/n+phase
		var c:=a+TAU/n
		var l:=r*cos(a)+s*sin(a)
		var m:=r*cos(c)+s*sin(c)
		b.face(p+l*rb,q+l*rt,q+m*rt,p+m*rb,col,Rect2(uv_mark,Vector2.ZERO))
		var k:=b.vertex(p,-axis,col,uv_mark)
		b.vertex(p+l*rb,-axis,col,uv_mark)
		b.vertex(p+m*rb,-axis,col,uv_mark)
		b.triangle(k,k+1,k+2)
		k=b.vertex(q,axis,col,uv_mark)
		b.vertex(q+m*rt,axis,col,uv_mark)
		b.vertex(q+l*rt,axis,col,uv_mark)
		b.triangle(k,k+1,k+2)

func _pane(x:float,y:float,w:float,h:float,frame:Color,side:bool=false)->void:
	if side:
		for sign_:float in [-1.,1.]:
			box(sign_*2.571,y,x,.068,h+.17,w+.15,frame)
			box(sign_*2.612,y,x,.045,h,w,GLASS)
			box(sign_*2.637,y+.13,x,.046,.065,w,frame)
			box(sign_*2.635,y-h*.5,x,.18,.105,w+.29,IVORY)
	else:
		box(x,y,2.329,w+.18,h+.2,.092,frame)
		box(x,y,2.392,w,h,.050,GLASS)
		box(x,y+h*.12,2.433,w,.062,.06,frame)
		box(x,y,2.434,.055,h,.06,frame)
		box(x,y-h*.5,2.478,w+.31,.106,.23,IVORY)
		box(x,y,-2.334,w,h,.08,GLASS)
		box(x,y+h*.19,-2.385,w,.055,.026,IVORY)
		box(x,y-h*.5,-2.385,w+.24,.119,.19,frame)

func _spire(y:float)->void:
	# A carved copper clock house and steep roof on the central guildhall.
	tube(Vector3(0,y,0),Vector3(0,y+2.3,0),1.95,1.74,IVORY,4,PI/4.)
	for k in 4:
		var f:=Vector3.BACK.rotated(Vector3.UP,k*PI*.5)
		var pos:=f*1.31+Vector3.UP*(y+1.17)
		tube(pos-f*.14,pos+f*.04,.83,.83,INK,16)
		tube(pos+f*.03,pos+f*.08,.69,.69,IVORY,16)
		var mid:=pos+f*.105
		tube(mid,mid+Vector3.UP*.56,.055,.048,INK,5)
		tube(mid,mid+Vector3.UP*.19+f.cross(Vector3.UP)*.30,.071,.065,INK,5)
		tube(mid,mid+f*.1,.09,.09,BRASS,6)
	tube(Vector3.UP*(y+2.29),Vector3.UP*(y+2.55),2.1,2.12,WALNUT,4,PI/4.)
	tube(Vector3.UP*(y+2.52),Vector3.UP*(y+5.79),2.25,.03,ROOFS[0],4,PI/4.)
	tube(Vector3.UP*(y+5.54),Vector3.UP*(y+6.81),.085,.06,BRASS)
	tube(Vector3.UP*(y+5.63),Vector3.UP*(y+5.9),.21,.07,BRASS)
	box(.66,y+6.48,0,1.29,.56,.044,Color("da5542"))

func shop(variant:int,levels:int,market:bool,tower:bool=false)->Mesh:
	var key:=Vector4i(variant,levels,int(market),int(tower))
	if cache.has(key): return cache[key]
	var facade:Color=WALLS[variant%WALLS.size()]
	var roof:Color=ROOFS[(variant+1)%ROOFS.size()]
	var awning:Color=TENTS[variant%4]
	var frame:=IVORY if variant%2==0 else Color("764530")
	var h:=2.96+2.36*(levels-1)
	box(0,h*.5,0,5.08,h,4.61,facade)
	box(0,.27,0,5.22,.49,4.74,WALNUT)
	box(0,.51,0,5.24,.12,4.77,IVORY)
	for side:float in [-1.,1.]:
		for z:float in [-2.26,2.26]:
			box(side*2.475,h*.5,z,.21,h,.2,IVORY)
	for i in range(1,levels):
		var base:=2.91+(i-1)*2.36
		box(0,base,0,5.28,.15,4.79,IVORY)
		for j in [-1,0,1]: _pane(j*1.52,base+1.17,.86,1.27,frame)
		for j in [-1,1]: _pane(j*1.08,base+1.17,.95,1.22,frame,true)
		if i==1 and variant%2:
			box(0,base+.09,2.72,3.96,.19,.98,IVORY)
			box(0,base+.79,3.16,3.96,.082,.085,WALNUT)
			for r in range(-6,7): box(r*.31,base+.39,3.16,.048,.74,.048,WALNUT)
	for j in [-1,1]:
		_pane(j*1.06,1.5,1.01,1.33,frame,true)
		_pane(j*1.45,1.35,1.41,1.46,IVORY)
	box(0,1.17,2.37,1.15,2.37,.18,frame)
	box(0,1.12,2.48,.91,2.20,.09,INK)
	box(0,1.54,2.544,.75,1.08,.04,GLASS.lightened(.24))
	box(.29,.90,2.59,.11,.25,.12,BRASS)
	box(0,.128,2.64,1.46,.256,.72,IVORY)
	if market:
		# White striped canvas, a faceted scalloped edge and shop sign.
		for i in 11:
			var color:=awning if i%2==0 else IVORY
			var x:float=(i-5)*.428
			box(x,2.28,2.90,.43,.096,1.25,color,Basis(Vector3.RIGHT,.32))
			box(x,1.994,3.484,.429,.236,.09,color)
		box(0,2.785,2.526,4.54,.62,.27,frame)
		box(0,2.79,2.688,4.41,.51,.09,INK)
	else:
		box(0,2.49,2.74,1.87,.18,.92,roof,Basis(Vector3.RIGHT,.26))
		box(0,1.53,-2.32,1.13,1.32,.14,GLASS)
	box(0,h-.13,0,5.39,.17,4.82,IVORY)
	box(0,h+.04,0,5.61,.17,5.1,WALNUT)
	if tower:
		_spire(h+.06)
	elif variant%3!=1:
		for sign_:float in [-1.,1.]:
			var f:=Vector3(0,0,sign_*2.29)
			b.face(f+Vector3(-2.54,h,0),f+Vector3(0,h+1.8,0),f+Vector3(2.54,h,0),f+Vector3(0,h,0),facade)
			box(sign_*1.38,h+.87,0,3.37,.217,5.32,roof,Basis(Vector3.FORWARD,sign_*.573))
			for j in range(-3,4):
				box(sign_*1.39,h+1.003,j*.73,3.37,.065,.066,roof.lightened(.11),Basis(Vector3.FORWARD,sign_*.573))
		box(0,h+1.825,0,.24,.23,5.43,roof.lightened(.15))
		tube(Vector3(0,h+.65,2.27),Vector3(0,h+.65,2.35),.31,.31,IVORY,8)
		tube(Vector3(0,h+.65,2.33),Vector3(0,h+.65,2.37),.236,.236,GLASS,8)
		box(-1.71,h+1.35,-1.56,.54,1.84,.56,WALNUT)
		box(-1.71,h+2.23,-1.56,.68,.18,.70,IVORY)
	else:
		box(0,h+.21,0,5.37,.28,4.97,roof)
		box(0,h+.35,0,4.81,.077,4.47,INK)
		box(-1.3,h+.62,-1.43,1.33,.52,1.02,PAVING)
		tube(Vector3(-1.3,h+.83,-1.43),Vector3(-1.3,h+.92,-1.43),.39,.39,INK)
		box(1.34,h+.82,.95,.71,1.04,.72,WALNUT)
		box(1.34,h+1.35,.95,.79,.14,.83,IVORY)
	cache[key]=finish()
	return cache[key]

func car(variant:int)->Mesh:
	var key:="car"+str(variant)
	if cache.has(key): return cache[key]
	var police:=variant==-1
	var tint:=Color("efeae2") if police else ([Color("b93632"),Color("ffbf39"),Color("2b847a"),Color("276ab2"),Color("ebe2c0")][variant%5] as Color)
	box(0,.43,0,1.6,.27,3.52,INK)
	box(0,.752,0,1.75,.51,3.62,tint)
	box(0,.69,0,1.775,.18,3.65,Color("254ca2") if police else tint.darkened(.2))
	box(0,.458,0,1.78,.124,3.764,Color("a7a99d"))
	box(0,1.19,-.19,1.51,.58,1.93,INK)
	box(0,1.189,.794,1.49,.68,.131,GLASS,Basis(Vector3.RIGHT,-.46))
	box(0,1.204,-1.175,1.49,.607,.145,GLASS,Basis(Vector3.RIGHT,.34))
	box(0,1.507,-.21,1.53,.121,1.84,Color("143270") if police else tint)
	for sign_:float in [-1.,1.]:
		box(sign_*.768,1.23,-.19,.055,.548,.105,tint)
		box(sign_*.84,1.113,.67,.272,.116,.13,tint)
		box(sign_*.565,.796,1.82,.43,.154,.114,Color("fffbd8"))
		box(sign_*.565,.796,-1.822,.408,.175,.111,Color("e34525"))
		for z:float in [-1.15,1.16]:
			tube(Vector3(sign_*.68,.39,z),Vector3(sign_*.927,.39,z),.351,.351,Color("1e262d"),10)
			tube(Vector3(sign_*.925,.39,z),Vector3(sign_*.939,.39,z),.194,.18,Color("b8c1be"),8)
		if police:
			if sign_>0.:box(0,1.66,0,1.33,.161,.29,INK)
			box(sign_*.925,.735,.09,.04,.302,.36,BRASS)
	box(0,.71,1.83,.53,.189,.08,INK)
	cache[key]=finish()
	return cache[key]

func pedestrian(variant:int)->Mesh:
	var key:="person"+str(variant)
	if cache.has(key): return cache[key]
	var top:Color=[Color("fb633c"),Color("26b2a5"),Color("f2b32b"),Color("4058a3"),Color("b3486f"),Color("ecdec9"),Color("6cab46")][variant%7]
	var skin:Color=[Color("ecc29e"),Color("b36c46"),Color("955332"),Color("e6ab80")][variant%4]
	var hair:Color=[WALNUT,Color("4c2925"),Color("e8aa4c")][variant%3]
	var pants:=INK if variant%3 else Color("325680")
	tube(Vector3.UP*.721,Vector3.UP*1.34,.23,.263,top,7)
	tube(Vector3.UP*1.27,Vector3.UP*1.405,.25,.138,top,7)
	tube(Vector3.UP*1.34,Vector3.UP*1.49,.103,.104,skin,6)
	tube(Vector3.UP*1.435,Vector3.UP*1.77,.161,.196,skin,8)
	tube(Vector3.UP*1.69,Vector3.UP*1.84,.218,.164,hair,8)
	box(0,1.631,-.145,.286,.234,.12,hair)
	if variant%2==0:
		box(0,1.769,.10,.403,.071,.451,top)
		tube(Vector3.UP*1.76,Vector3.UP*1.913,.218,.167,top,8)
	if variant%3==1: box(0,1.09,-.239,.393,.49,.19,Color("8b483a"))
	for s:float in [-1.,1.]:
		box(.077*s,1.62,.168,.032,.045,.032,INK)
		uv_mark=Vector2(.44*s,.79)
		box(.126*s,.45,0,.174,.69,.207,pants)
		box(.126*s,.098,.045,.184,.166,.31,INK)
		uv_mark=Vector2(-.58*s,1.26)
		box(.288*s,1.091,0,.162,.412,.184,top)
		box(.297*s,.785,.042,.129,.274,.158,skin)
	uv_mark=Vector2.ZERO
	cache[key]=finish(walker)
	return cache[key]

func lamp()->Mesh:
	if cache.has("lamp"): return cache.lamp
	tube(Vector3.ZERO,Vector3.UP*.54,.207,.157,INK)
	tube(Vector3.UP*.48,Vector3.UP*3.39,.095,.063,INK)
	tube(Vector3.UP*3.32,Vector3.UP*3.44,.245,.179,BRASS)
	tube(Vector3.UP*3.43,Vector3.UP*3.96,.157,.244,IVORY,6)
	tube(Vector3.UP*3.96,Vector3.UP*4.16,.32,.075,INK,6)
	tube(Vector3.UP*4.12,Vector3.UP*4.32,.088,.023,BRASS,6)
	cache.lamp=finish()
	return cache.lamp

func flowerbox()->Mesh:
	if cache.has("flowers"): return cache.flowers
	box(0,.29,0,1.65,.55,.79,WALNUT)
	box(0,.51,0,1.72,.12,.86,BRASS)
	for n in 4:
		var p:=Vector3(n*.4-.61,.55,sin(n)*.13)
		tube(p,p+Vector3.UP*.32,.238,.29,LIME.darkened(.22*(n%2)),6)
		tube(p+Vector3.UP*.29,p+Vector3.UP*.48,.29,.15,LIME,6)
		box(p.x,p.y+.45,p.z,.228,.19,.23,TENTS[(2*n)%3])
	cache.flowers=finish()
	return cache.flowers

func signboard()->Mesh:
	if cache.has("board"): return cache.board
	for x in [-2,2]:
		box(x,1.688,0,.21,3.435,.212,WALNUT)
		box(x,.31,0,.357,.59,.353,INK)
	box(0,2.617,0,5.015,1.45,.217,IVORY)
	box(0,2.617,.112,4.84,1.276,.123,Color("1b5556"))
	box(0,3.41,0,5.25,.217,.45,WALNUT)
	cache.board=finish()
	return cache.board
