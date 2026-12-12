extends RefCounted
## Paint and understorey for Stone Cradle. Scatter points are world coordinates,
## with a repeatable per-chunk seed independent of gameplay, trees and town RNG.
const INK = preload("res://world_assets/valley_ink.png")
const WASH = preload("res://world_assets/valley_wash.png")
const SHALE = preload("res://world_assets/alpine_flint.png")
const BARK = preload("res://world_assets/pine_scales.png")
const FAN = preload("res://world_assets/fir_spray.png")
const LEAVES = preload("res://world_assets/undergrowth.gdshader")

enum { GRASS, BLOOM, FERN, SHRUB, GRAVEL, MOON, IVY, REED }
const LABELS := ["Bent grass","Starflowers","Bracken","Bilberry","Scree","Mooncaps","Ivy","Bulrushes"]
const REACH := [54.,66.,65.,79.,44.,58.,71.,64.]
var prototypes: Array[ArrayMesh] = []
var brush := ShaderMaterial.new()

# A handful of sculpted miniatures are uploaded once per world. Their UVs
# describe bending weight and the local fade distance instead of image space.
class Form:
	var vertices := PackedVector3Array()
	var colours := PackedColorArray()
	var uv := PackedVector2Array()
	var ix := PackedInt32Array()
	var reach := 0.0

	func _init(length_:float):
		reach=length_

	func point(p:Vector3,c:Color,flex:float=0.0) -> int:
		vertices.append(p)
		colours.append(Color(c.r,c.g,c.b,1.))
		uv.append(Vector2(flex,reach))
		return vertices.size()-1

	func tri(a:int,b:int,c:int) -> void:
		ix.append(a)
		ix.append(b)
		ix.append(c)

	func quad(a:int,b:int,c:int,d:int) -> void:
		tri(a,b,c)
		tri(a,c,d)

	func leaf(p:Vector3,q:Vector3,side:Vector3,c:Color,flex:float=1.0) -> void:
		var mid := p.lerp(q,.47) + Vector3.UP*side.length()*.64
		var v := point(p,c*.54,flex*.18)
		point(mid-side,c*.87,flex*.56)
		point(q,c*1.21,flex)
		point(mid+side,c,flex*.56)
		quad(v,v+1,v+2,v+3)

	func finish(material:Material) -> ArrayMesh:
		var a:=[]
		a.resize(Mesh.ARRAY_MAX)
		a[Mesh.ARRAY_VERTEX]=vertices
		a[Mesh.ARRAY_COLOR]=colours
		a[Mesh.ARRAY_TEX_UV]=uv
		a[Mesh.ARRAY_INDEX]=ix
		var mesh:=ArrayMesh.new()
		mesh.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES,a)
		mesh.surface_set_material(0,material)
		return mesh

func bind(soil:ShaderMaterial,stone:StandardMaterial3D,wood:StandardMaterial3D,needles:ShaderMaterial) -> void:
	soil.set_shader_parameter("pigment",INK)
	soil.set_shader_parameter("wash",WASH)
	needles.set_shader_parameter("fan",FAN)
	stone.albedo_texture=SHALE
	stone.albedo_color=Color(.889,.936,.981)
	stone.uv1_scale=Vector3(.149,.216,.149)
	stone.metallic_specular=.16
	wood.albedo_texture=BARK
	wood.uv1_scale=Vector3(1.,.57,1.)
	wood.metallic_specular=.18
	brush.shader=LEAVES
	if prototypes.is_empty():
		for i in LABELS.size():
			var shape:=Form.new(REACH[i])
			match i:
				GRASS: _grass(shape)
				BLOOM: _blossom(shape)
				FERN: _bracken(shape)
				SHRUB: _shrub(shape)
				GRAVEL: _scree(shape)
				MOON: _moon(shape)
				IVY: _ivy(shape)
				REED: _reed(shape)
			prototypes.append(shape.finish(brush))

func _rad(a:float) -> Vector3:
	return Vector3(cos(a),0.,sin(a))

func _grass(b:Form) -> void:
	for j in 3:
		var foot:=_rad(j*2.51)*(.008+j*.168) - Vector3.UP*(.069+j*.022)
		var height:=.502-j*.089
		for k in range(7-j):
			var axis:=_rad(k*2.4+j*1.76)
			var width:=axis.cross(Vector3.UP)*(.042+.011*cos(float(k)))
			var tint:=Color("#768c38").lerp(Color("#d4ca61"),.52+.39*cos(k*3.7+j))
			var root:=foot+axis*.059
			var tip:=root+(axis*(.21+.19*absf(cos(k*3.7)))+Vector3.UP*(.83+.22*cos(k*4.2)))*height
			var v:=b.point(root-width,tint*.29)
			b.point(root+width,tint*.46)
			b.point(tip,tint*1.25,1.)
			b.tri(v,v+1,v+2)

func _stem(b:Form,p:Vector3,q:Vector3,width:float,c:Color,flex:float) -> void:
	# A triangular stem remains visible from all directions.
	var v:=b.vertices.size()
	for k in 3:
		var d:=_rad(k*TAU/3.)*width
		b.point(p+d,c*(.58+.11*k))
		b.point(q+d*.63,c*(.91+.08*k),flex)
	for k in 3:
		var l:=v+2*k
		var r:=v+2*((k+1)%3)
		b.quad(l,l+1,r+1,r)

func _blossom(b:Form) -> void:
	for i in 3:
		var root:=_rad(i*2.09)*.119-Vector3.UP*.063
		var axis:=_rad(2.09*i+.13)
		var crown:=root+axis*.11+Vector3.UP*(.49+.117*i)
		_stem(b,root,crown,.014,Color("#86a346"),.84)
		var flower:Color=[Color("#fff1c9"),Color("#ffb64c"),Color("#fff6d9")][i]
		for k in 5:
			var d:=_rad(1.257*k+.65*i)
			var w:=d.cross(Vector3.UP)*.039
			var raised:=crown+d*.095+Vector3.UP*(.035+.025*sin(k*2.1))
			var v:=b.point(crown,Color("#f69730"),.84)
			b.point(raised-w,flower*.96,.93)
			b.point(raised+d*.034,flower,1.)
			b.point(raised+w,flower*1.04,.93)
			b.quad(v,v+1,v+2,v+3)
		for k in 3:
			var d:=_rad(i*2.09+k*1.51)
			b.leaf(root+Vector3.UP*.03,root+d*.198+Vector3.UP*(.27+.034*k),d.cross(Vector3.UP)*.056,Color("#a7bd5c"),.57)

func _bracken(b:Form) -> void:
	for i in 6:
		var d:=_rad(i*2.4)
		var w:=d.cross(Vector3.UP)
		var size:=.77+.16*cos(1.69*i)
		var tint:=Color("#427054").lerp(Color("#8cb449"),.44+.43*cos(2.6*i))
		var p:=Vector3.DOWN*.068
		var q:=p+(d*.762+Vector3.UP*.76)*size
		b.leaf(p,q,w*.049,tint,.94)
		for j in 5:
			var t:=.25+.124*j
			var knot:=p.lerp(q,t)
			var width:=(.21-.025*j)*size
			for side in [-1.,1.]:
				var end:=knot+(w*float(side)+d*.59+Vector3.UP*.40)*width
				var a:=b.point(knot,tint*(.56+.27*t),t)
				b.point(end,tint*(1.13+.11*t),t+.09)
				b.point(knot+(q-p)*.114,tint*(.83+.17*t),t+.12)
				b.tri(a,a+1,a+2)

func _shrub(b:Form) -> void:
	for i in 7:
		var d:=_rad(2.4*i)
		var side:=d.cross(Vector3.UP)
		var base:=Vector3.DOWN*.095+d*.1
		var tip:=base+d*(.39+.15*cos(i*1.92))+Vector3.UP*(.81+.23*cos(i*2.26))
		var tint:=Color("#38684b").lerp(Color("#80a35f"),.46+.35*cos(i*1.56))
		_stem(b,base,tip,.025,Color("#654832"),.52)
		for k in 6:
			var t:=.24+k*.129
			var leafbase:=base.lerp(tip,t)
			var branch:=side*(1. if k%2 else -1.)
			b.leaf(leafbase,leafbase+branch*.274+d*.14+Vector3.UP*.118,d*.154,tint*(.77+.44*t),t*.68)
		b.leaf(tip-d*.06,tip+d*.201+Vector3.UP*.142,side*.106,tint*1.17,.76)

func _scree(b:Form) -> void:
	var base:=Color("#92836f")
	for i in 4:
		var r:=.157-.030*i
		var centre:=_rad(2.47*i)*(.135*i)
		var tint:=base.lerp(Color("#bab7a4"),.29*i)
		var start:=b.vertices.size()
		for k in 6:
			var d:=_rad(k*TAU/6.+i*.29)
			var root:=centre+d*Vector3(1.,0.,.74)*r*(.92+.128*cos(k*3.6))
			b.point(root-Vector3.UP*(.048+i*.012),tint*.24)
			b.point(centre.lerp(root,.72)+Vector3.UP*r*(.405+.137*cos(k*2.097)),tint*(.835+.15*d.z-.183*d.x))
		var pivot:=b.point(centre+Vector3.UP*r*.68,tint*1.215)
		for k in 6:
			var j:=start+2*k
			var l:=start+2*((k+1)%6)
			b.quad(j,l,l+1,j+1)
			b.tri(j+1,l+1,pivot)

func _reed(b:Form) -> void:
	# A few ochre seed heads break the shoreline silhouette. Stems and
	# their tips use identical wind weights where the pieces meet.
	for i in 4:
		var axis:=_rad(2.4*i)
		var foot:=axis*(i*.126)-Vector3.UP*.16
		var tip:=foot+axis*.143+Vector3.UP*(1.23-i*.109)
		_stem(b,foot,tip,.017,Color("#98a950"),.84)
		var seed:=b.vertices.size()
		for j in 5:
			var offset:=_rad(TAU*j/5.)*.038
			var tint:=Color("#9b602f")*(1.+.23*sin(j*1.257))
			b.point(tip+offset,tint*.76,.84)
			b.point(tip+offset*.87+Vector3.UP*.195,tint,1.)
		var apex:=b.point(tip+Vector3.UP*.23,Color("#e0ad68"),1.)
		for j in 5:
			var first:=seed+j*2
			var next:=seed+((j+1)%5)*2
			b.quad(first,next,next+1,first+1)
			b.tri(first+1,next+1,apex)
		for j in 5:
			var d:=_rad(j*2.4+i*.46)
			var w:=d.cross(Vector3.UP)*.049
			var top:=foot+d*(.30+.10*cos(j*2.3))+Vector3.UP*(.53+j*.116)
			b.leaf(foot,top,w,Color("#93a044"),.78)

func _moon(b:Form) -> void:
	for k in 4:
		var p:=_rad(k*2.47)*(.115*k)-Vector3.UP*.061
		var centre:=p+Vector3.UP*(.57-.081*k)
		var r:=.226-.036*k
		_stem(b,p,centre,.041,Color("#79a9a5"),.0)
		var v:=b.vertices.size()
		for j in 9:
			var d:=_rad(TAU*j/9.)
			b.point(centre+d*r*.93+Vector3.DOWN*.032,Color("#4aaca5"))
			b.point(centre+d*r,Color("#adf7d9"))
			b.point(centre+d*r*.51+Vector3.UP*r*.51,Color("#48b6b7"))
		var top:=b.point(centre+Vector3.UP*r*.571,Color("#87ebd5"))
		for j in 9:
			var t:=v+3*j
			var n:=v+3*((j+1)%9)
			b.quad(t,n,n+1,t+1)
			b.quad(t+1,n+1,n+2,t+2)
			b.tri(t+2,n+2,top)

func _ivy(b:Form) -> void:
	var p:=Vector3.ZERO
	for k in 23:
		var t:=(k+1.)/23.
		var q:=Vector3(sin(t*9.)*.22,-7.1*t,.17*sin(14.*t))
		var w:=Vector3.RIGHT*.026
		var v:=b.point(p-w,Color("#44573b"),t*.91)
		b.point(p+w,Color("#44573b"),t*.91)
		b.point(q+w,Color("#657a3e"),t)
		b.point(q-w,Color("#657a3e"),t)
		b.quad(v,v+1,v+2,v+3)
		if k>=4:
			var d:=Vector3(.33*(1. if k%2 else -1.),.28*cos(k*1.3),.21*sin(k*1.95))
			b.leaf(q,q+d,Vector3.UP*.159,Color("#437f64").lerp(Color("#9caa61"),.47+.39*cos(k*.97)),t)
		p=q

func _group(parent:Node3D,kind:int,points:PackedVector3Array,rand:RandomNumberGenerator,scale_min:float,scale_max:float,cool:bool=false) -> void:
	if points.is_empty():
		return
	var mm:=MultiMesh.new()
	mm.transform_format=MultiMesh.TRANSFORM_3D
	mm.use_colors=true
	mm.mesh=prototypes[kind]
	mm.instance_count=points.size()
	for i in points.size():
		var s:=rand.randf_range(scale_min,scale_max)
		var v:=s*rand.randf_range(.87,1.14)
		var yaw:=rand.randf_range(0.,TAU) if kind!=IVY else rand.randf_range(-.65,.65)
		mm.set_instance_transform(i,Transform3D(Basis(Vector3.UP,yaw).scaled_local(Vector3(s,v,s)),points[i]))
		var hue:=rand.randf()
		var c:=Color(.70,.934,1.).lerp(Color(1.,.91,.61),hue)
		if kind==BLOOM:
			c=Color("#ffeed1") if hue<.68 else Color("#b2a3ff")
		if cool:
			c=Color("#4291cc").lerp(Color("#7fb2ea"),hue)
		if kind==GRAVEL:
			c=Color("#b4cad7").lerp(Color("#fff0d8"),hue)
		mm.set_instance_color(i,c)
	var group:=MultiMeshInstance3D.new()
	group.name=LABELS[kind]
	group.multimesh=mm
	group.cast_shadow=GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	group.visibility_range_end=REACH[kind]+34.
	group.extra_cull_margin=.21
	parent.add_child(group)

func scatter(parent:Node3D,sites:PackedVector3Array,chunk_seed:int,pebbles:PackedVector3Array=PackedVector3Array()) -> void:
	var rand:=RandomNumberGenerator.new()
	rand.seed=chunk_seed^0x48d7a21
	var grass:=PackedVector3Array()
	var flowers:=PackedVector3Array()
	var bracken:=PackedVector3Array()
	var shrubs:=PackedVector3Array()
	for p in sites:
		# Pools of species rather than a uniform confetti of flowers.
		var patch:=.5+.25*sin(p.x*.238+p.z*.107)+.25*cos(p.z*.361-p.x*.089)
		var roll:=rand.randf()
		if roll<.141*patch: shrubs.append(p)
		elif roll<.302*patch+.051: bracken.append(p)
		elif roll<.32*patch+.216: flowers.append(p)
		else: grass.append(p)
	_group(parent,GRASS,grass,rand,.74,1.48)
	_group(parent,BLOOM,flowers,rand,.81,1.37)
	_group(parent,FERN,bracken,rand,.67,1.53)
	_group(parent,SHRUB,shrubs,rand,.64,1.32)
	var reeds:=PackedVector3Array()
	var gravel:=PackedVector3Array()
	for p in pebbles:
		# The terrain generator clamps inland paths to -0.19 or above.
		if p.y<-.23 and rand.randf()<.79:
			reeds.append(p)
		else:
			gravel.append(p)
	_group(parent,GRAVEL,gravel,rand,.67,1.28)
	_group(parent,REED,reeds,rand,.86,1.34)

func shelter(cave:Node3D) -> void:
	# Cave-space coordinates: the cave itself can be scaled without moving
	# these clusters beyond the crystalline ledges.
	var rand:=RandomNumberGenerator.new()
	rand.seed=905401
	var mushrooms:=PackedVector3Array()
	var ivy:=PackedVector3Array()
	var leaves:=PackedVector3Array()
	for sign_ in [-1.,1.]:
		var s:=float(sign_)
		for j in 14:
			var p:=Vector3(s*rand.randf_range(7.61,12.32),0.,rand.randf_range(-12.2,-8.35))
			mushrooms.append(p)
			leaves.append(p+Vector3(s*.42,0.,-.35))
		for j in 29:
			var x:=s*rand.randf_range(9.44,13.97)
			var z:=rand.randf_range(9.86,20.11)
			leaves.append(Vector3(x,0.,z))
			if j%4==1: mushrooms.append(Vector3(x-s*.48,0.,z+.36))
		for j in 12:
			var a:=rand.randf_range(.47,1.53)
			ivy.append(Vector3(s*19.06*cos(a),18.1*sin(a),rand.randf_range(17.63,19.19)))
	_group(cave,MOON,mushrooms,rand,.61,1.54)
	_group(cave,FERN,leaves,rand,.92,2.03,true)
	_group(cave,IVY,ivy,rand,.53,.91)
