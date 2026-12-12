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
	paint.albedo_color=Color(.873,.868,.853)
	paint.albedo_texture=preload("res://world_assets/paint_grain.png")
	paint.uv1_triplanar=true
	paint.uv1_scale=Vector3(.42,.8,.42)
	paint.uv1_triplanar_sharpness=4.
	paint.texture_filter=BaseMaterial3D.TEXTURE_FILTER_LINEAR_WITH_MIPMAPS_ANISOTROPIC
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

const Vehicle=preload("res://settlement_vehicle.gd")
func car(variant:int)->Mesh:
	var key:="car"+str(variant)
	if not cache.has(key):cache[key]=Vehicle.new().build(self,variant)
	return cache[key]

func _oval(center:Vector3,radii:Vector3,colour:Color,n:int=10)->void:
	# Shared normals keep faces, ears and caps soft at low triangle counts.
	var base:=b.verts.size()
	for i in 7:
		var a:=PI*(float(i)/6.-.5)
		for k in n:
			var lon:=TAU*k/n
			var v:=Vector3(cos(a)*sin(lon),sin(a),cos(a)*cos(lon))
			var index:=b.vertex(center+v*radii,(v/radii).normalized(),colour,uv_mark)
			var next:=base+i*n+(k+1)%n
			if i<6:
				if i>0:b.triangle(index,next+n,next)
				if i<5:b.triangle(index,index+n,next+n)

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
	_oval(Vector3(0,1.611,.016),Vector3(.193,.234,.184),skin,12)
	_oval(Vector3(0,1.748,-.019),Vector3(.217,.15,.209),hair)
	_oval(Vector3(0,1.634,-.098),Vector3(.193,.176,.119),hair)
	_oval(Vector3(0.,1.572,.187),Vector3(.042,.044,.057),skin,6)
	if variant%2==0:
		_oval(Vector3(0,1.776,.135),Vector3(.212,.027,.198),top)
		_oval(Vector3(0,1.799,0),Vector3(.229,.143,.228),top)
	if variant%3==1: box(0,1.09,-.239,.393,.49,.19,Color("8b483a"))
	for s:float in [-1.,1.]:
		_oval(Vector3(.077*s,1.617,.184),Vector3(.021,.028,.014),INK,6)
		_oval(Vector3(.178*s,1.586,.007),Vector3(.043,.066,.036),skin,6)
		uv_mark=Vector2(.44*s,.79)
		var knee:=Vector3(.126*s,.449,.027)
		tube(knee,Vector3(.121*s,.787,0.),.106,.124,pants,7)
		tube(Vector3(.13*s,.104,-.016),knee,.076,.107,pants,7)
		tube(Vector3(.13*s,.069,-.089),Vector3(.13*s,.069,.141),.095,.081,INK,7)
		uv_mark=Vector2(-.58*s,1.26)
		var elbow:=Vector3(.322*s,.996,-.079)
		tube(elbow,Vector3(.219*s,1.295,0.),.083,.119,top,7)
		tube(Vector3(.333*s,.759,.053),elbow,.059,.079,skin,7)
		tube(Vector3(.333*s,.694,.093),Vector3(.333*s,.786,.049),.062,.076,skin,7)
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

# The hamlets have a different vocabulary from the shop-lined towns: steep
# shingled roofs, painted shutters, exposed gables, stacked wood and low fences.
const SIDING:=[Color("d6a66b"),Color("b56841"),Color("e7cfa2"),Color("94a88a"),Color("d79354"),Color("b98058")]
const SHINGLE:=[Color("a1482d"),Color("385858"),Color("704638"),Color("8f4331"),Color("3d4d55"),Color("536359")]
const POST:=Color("593a2b")
const OAK:=Color("98633a")
const PINE:=Color("d2a46c")

func _gable(x:float,y:float,z:float,w:float,h:float,col:Color)->void:
	var normal:=Vector3.BACK*signf(z)
	var start:=b.vertex(Vector3(x-w,y,z),normal,col,Vector2.ZERO)
	b.vertex(Vector3(x,y+h,z),normal,col,Vector2(.5,1.))
	b.vertex(Vector3(x+w,y,z),normal,col,Vector2.RIGHT)
	if z>0.: b.triangle(start,start+1,start+2)
	else: b.triangle(start,start+2,start+1)

func _roof(y:float,w:float,d:float,h:float,col:Color,detail:bool)->void:
	var slope:=Vector2(w,h).length()
	for side:float in [-1.,1.]:
		var rot:=Basis(Vector3.FORWARD,side*atan2(h,w))
		box(side*w*.5,y+h*.5,0,slope+.086,.137,d,POST,rot)
		var count:=7 if detail else 3
		for r in count:
			var center:=Vector3(0,y+h,0)+rot.x*side*(r+.5)*slope/count+rot.y*(.116+r*.002)
			var wood:=col.lightened(.058*(r%3)-.036)
			box(center.x,center.y,0,slope/count+.021,.109,d-.04,wood,rot)
			if detail:
				# Stagger the slate seams; keep enough width to read from above.
				for k in range(-3,4):
					var c:=center+rot.y*.056
					box(c.x,c.y,(k+.5*(r%2))*d/8.,slope/count-.008,.009,.024,col.darkened(.14),rot)
		for z:float in [-.5,.5]:
			box(side*w*.5,y+h*.5+.034,d*z,slope+.17,.218,.112,PINE,rot)
		box(side*w,y-.025,0,.109,.211,d+.109,POST)
	tube(Vector3(0,y+h+.088,-d*.512),Vector3(0,y+h+.088,d*.512),.145,.145,col.lightened(.14),8)

func cottage(variant:int)->Mesh:
	var key:="hut"+str(variant)
	if cache.has(key):return cache[key]
	var siding:Color=SIDING[variant%6]
	var tiles:Color=SHINGLE[variant%6]
	var shutter:Color=SHINGLE[(variant+1)%6]
	var h:=2.669+.17*(variant%3)
	var gable:=1.493+.166*(variant%3)
	box(0,h*.5-.052,0,5.02,h+.11,4.52,siding)
	box(0,.15,0,5.276,.449,4.726,Color("756350"))
	for k in 9:
		var y:=.39+(k+.5)*(h-.39)/9.
		var tint:=siding.darkened(.041*(k%3))
		box(0,y,0,5.146,(h-.39)*.105,4.58,tint)
	for s:float in [-1.,1.]:
		_gable(0,h-.01,s*2.281,2.61,gable+.015,siding)
		for t:float in [-1.,1.]:
			box(s*2.503,h*.5,t*2.275,.209,h+.06,.202,POST)
			box(s*1.16,h+.67,t*2.315,.144,1.36,.105,OAK)
		box(0,h,s*2.305,5.296,.194,.18,POST)
		box(0,h+gable*.5,s*2.319,.172,gable,.156,OAK)
		box(2.516*s,h-.08,0,.161,.194,4.91,POST)
		var pane:=Vector3(s*1.511,1.561,2.337)
		_pane(pane.x,pane.y,1.026,1.07,IVORY)
		_pane(s*1.037,1.49,.899,1.038,IVORY,true)
		for t:float in [-1.,1.]:
			box(pane.x+t*.722,pane.y,2.367,.289,1.156,.079,shutter)
			for yy:float in [-.358,.358]:
				box(pane.x+t*.722,pane.y+yy,2.421,.294,.078,.046,POST)
		if variant%2==0:
			box(pane.x,.948,2.551,1.269,.233,.289,OAK)
			for k in 4:
				var foot:=Vector3(pane.x-.45+.299*k,1.055,2.589)
				tube(foot,foot+Vector3.UP*.162,.123,.148,LIME,5)
				tube(foot+Vector3.UP*.155,foot+Vector3.UP*.235,.127,.089,TENTS[(variant+k)%4],6)
	_roof(h-.133,2.96,5.529,gable+.224,tiles,true)
	tube(Vector3(0,h+.6,2.31),Vector3(0,h+.6,2.458),.383,.37,IVORY,12)
	tube(Vector3(0,h+.6,2.448),Vector3(0,h+.6,2.497),.275,.275,GLASS,12)
	box(0,h+.6,2.507,.514,.053,.026,IVORY)
	box(0,h+.6,2.507,.062,.514,.026,IVORY)
	box(0,1.199,2.357,1.249,2.316,.183,POST)
	box(0,1.243,2.459,.952,2.111,.098,shutter)
	for j in 4:box((j-1.5)*.226,.749,2.519,.199,.926,.029,shutter.lightened(.061*(j%2)))
	box(0,1.762,2.534,.689,.695,.045,IVORY)
	box(0,1.766,2.559,.552,.55,.043,GLASS)
	box(.347,1.139,2.583,.099,.159,.11,BRASS)
	box(0,.088,2.945,1.972,.245,.958,Color("ab9e80"))
	box(0,.222,2.621,1.819,.176,.736,Color("bda886"))
	box(0,2.47,2.878,2.087,.163,1.247,tiles,Basis(Vector3.RIGHT,.193))
	for s:float in [-1.,1.]:
		box(.823*s,1.22,3.257,.127,2.33,.128,POST)
		tube(Vector3(.823*s,1.817,3.254),Vector3(.441*s,2.322,3.259),.061,.054,OAK,6)
	var chimney:=Vector3(-1.598,h+gable-.33,-1.218)
	box(chimney.x,chimney.y,chimney.z,.603,2.147,.56,Color("a25138"))
	for k in 6:
		box(chimney.x,chimney.y+.941-k*.255,chimney.z,.619,.02,.578,PINE)
	box(chimney.x,chimney.y+1.037,chimney.z,.751,.172,.709,POST)
	box(chimney.x,chimney.y+1.128,chimney.z,.47,.019,.443,INK)
	# Split firewood under the eaves.
	for row in 3:
		for col in (5-row):
			var p:=Vector3(-2.47,.176+row*.27,(col-2+row*.5)*.333)
			tube(p,p+Vector3.LEFT*.626,.166,.162,POST,7)
			tube(p+Vector3.LEFT*.623,p+Vector3.LEFT*.64,.136,.138,PINE.darkened(col%2*.13),7)
	cache[key]=finish()
	return cache[key]

func farmyard(variant:int)->Mesh:
	var key:="farm"+str(variant)
	if cache.has(key):return cache[key]
	# Fence front faces the lane. Two ends are kept open for the villagers.
	for x in range(-2,3):
		box(x*1.17,.522,1.117,.159,1.123,.167,OAK)
		tube(Vector3(x*1.17,1.056,1.117),Vector3(x*1.17,1.212,1.117),.113,.022,PINE,4,PI*.25)
	for y:float in [.399,.893]:box(0,y,1.209,4.845,.131,.089,PINE)
	if variant==0:
		for j in 3:
			var p:=Vector3((j-1)*1.438,.622,-.408)
			var forward:=Vector3.BACK*.626
			tube(p-forward,p+forward,.665,.665,Color("dca552"),14)
			for s:float in [-1.,1.]:
				tube(p+forward*s*.511,p+forward*s*.626,.676,.676,OAK,14)
				tube(p+forward*s,p+forward*s*1.024,.455,.454,Color("bf8845"),14)
				tube(p+forward*s*1.021,p+forward*s*1.036,.268,.258,Color("eac273"),14)
	else:
		for k in range(-1,2):
			box(k*1.42,.112,-.121,1.2,.228,1.805,OAK)
			box(k*1.42,.221,-.121,1.101,.059,1.694,POST)
			for j in range(-1,2):
				for s:float in [-1.,1.]:
					var p:=Vector3(k*1.42+s*.226,.252,j*.519-.127)
					var leaf:=Color("668443") if variant==1 else Color("94a44b")
					tube(p,p+Vector3.UP*.219,.123,.259,leaf,6)
					tube(p+Vector3.UP*.194,p+Vector3.UP*.379,.23,.135,Color("dc762d") if variant==1 else LIME,6)
	cache[key]=finish()
	return cache[key]

func well()->Mesh:
	if cache.has("well"):return cache.well
	for j in 3:
		for k in 12:
			var a:=(k+.5*(j%2))*TAU/12.
			box(.945*sin(a),.143+j*.297,.945*cos(a),.493,.285,.316,Color("968e76").lightened(.064*((k+j)%3)),Basis(Vector3.UP,a))
	tube(Vector3.ZERO,Vector3.UP*.398,.882,.854,Color("254752"),12)
	for s:float in [-1.,1.]: box(s*.958,1.332,0,.186,2.709,.189,OAK)
	tube(Vector3(-1.158,1.882,0),Vector3(1.286,1.882,0),.121,.121,POST)
	tube(Vector3(-.196,1.882,0),Vector3(.196,1.882,0),.159,.159,PINE)
	tube(Vector3(0,1.876,.144),Vector3(0,.482,.144),.029,.026,PINE,5)
	_roof(2.486,1.387,1.912,.821,SHINGLE[0],false)
	cache.well=finish()
	return cache.well

func mill()->Mesh:
	if cache.has("mill"):return cache.mill
	tube(Vector3.DOWN*.17,Vector3.UP*5.437,1.983,1.186,Color("e7cca1"),12)
	tube(Vector3.DOWN*.16,Vector3.UP*.532,2.068,1.964,POST,12)
	tube(Vector3.UP*3.957,Vector3.UP*4.101,1.509,1.509,OAK,12)
	tube(Vector3.UP*5.341,Vector3.UP*5.568,1.734,1.734,POST,12)
	tube(Vector3.UP*5.534,Vector3.UP*7.298,1.68,.101,SHINGLE[0],12)
	box(0,.993,1.85,1.092,2.153,.222,POST)
	box(0,.99,1.981,.843,1.869,.093,SHINGLE[1])
	for j in 5:
		var a:=TAU*(j+.5)/5.
		box(1.596*sin(a),2.774,1.596*cos(a),.639,.958,.143,IVORY,Basis(Vector3.UP,a))
		box(1.667*sin(a),2.774,1.667*cos(a),.47,.826,.063,GLASS,Basis(Vector3.UP,a))
	tube(Vector3(0,4.376,1.188),Vector3(0,4.376,2.129),.268,.192,POST)
	cache.mill=finish()
	return cache.mill

func sails()->Mesh:
	if cache.has("sails"):return cache.sails
	for k in 4:
		var rot:=Basis(Vector3.BACK,TAU*k*.25)
		var p:=rot.y*1.776
		box(p.x,p.y,0,.133,3.612,.129,POST,rot)
		p=rot.y*2.174+rot.x*.383
		box(p.x,p.y,-.032,.714,2.564,.059,Color("efddaa"),rot)
		for j in 8:
			p=rot.y*(.895+j*.365)+rot.x*.377
			box(p.x,p.y,.029,.762,.057,.079,OAK,rot)
	tube(Vector3.FORWARD*.13,Vector3.BACK*.159,.261,.196,BRASS,12)
	cache.sails=finish()
	return cache.sails
