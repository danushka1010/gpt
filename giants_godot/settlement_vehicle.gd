extends RefCounted
## Hand-drawn body lines, section lofts and turned wheels. One reusable mesh
## per livery; the front is +Z. The wheel wells are cut out of the body itself.
const RUBBER:=Color("161b21")
const BLACK:=Color("16232c")
const CHROME:=Color("b9c6c7")
const NAVY:=Color("19569a")
const WHITE:=Color("fff4cd")
const LIVERIES:=[Color("c74437"),Color("e7a03c"),Color("247870"),Color("3567ad"),Color("e7dfc5"),Color("4d685c")]
const AXLE:=1.235
const TIRE:=.346
const LEN:=2.06
var art
var police:=false
var estate:=false
var sport:=false
var tint:Color
var roof_y:float

func _section_mesh(rings:Array,colour:Color)->void:
	# Shared vertices give continuous paint highlights around curved panels.
	var b=art.b
	var n:int=rings[0].size()
	var start:int=b.verts.size()
	for i in rings.size():
		var a:PackedVector3Array=rings[i]
		var prev:PackedVector3Array=rings[maxi(0,i-1)]
		var next:PackedVector3Array=rings[mini(i+1,rings.size()-1)]
		for k in n:
			var tangent:=a[(k+1)%n]-a[posmod(k-1,n)]
			var norm:=(next[k]-prev[k]).cross(tangent).normalized()
			var point:int=b.vertex(a[k],norm,colour,Vector2.ZERO)
			if i<rings.size()-1:
				var q:=start+i*n+(k+1)%n
				b.quad(point,q,q+n,point+n)
	for i:int in [0,rings.size()-1]:
		var points:PackedVector3Array=rings[i]
		var center:=Vector3.ZERO
		for p in points:center+=p
		center/=float(n)
		var norm:=Vector3.FORWARD if i==0 else Vector3.BACK
		var k:int=b.vertex(center,norm,colour,Vector2.ZERO)
		for j in n: b.vertex(points[j],norm,colour,Vector2.ZERO)
		for j in n:
			var a:=k+j+1
			var c:=k+(j+1)%n+1
			if i==0:b.triangle(k,c,a)
			else:b.triangle(k,a,c)

func _shell()->void:
	var sections:=[]
	# z, half width, bonnet/deck line. Extra samples follow the arches.
	var stations:=[-2.06,-2.028,-1.96,-1.84,-1.72,-1.66,-1.647,-1.60,-1.53,-1.43,
		-1.31,-1.235,-1.16,-1.04,-.94,-.87,-.823,-.81,-.64,-.34,.0,.39,.66,.81,.823,
		.87,.94,1.04,1.16,1.235,1.31,1.43,1.53,1.60,1.647,1.66,1.72,1.84,1.96,2.028,2.06]
	for z:float in stations:
		var edge:=smoothstep(1.54,2.13,absf(z))
		var w:=.886+.032*exp(-pow((absf(z)-AXLE)*2.7,2))-.225*edge*edge-.038*pow(edge,8.)
		var arch:=absf(absf(z)-AXLE)
		var floor_y:=.208+.085*edge
		if arch<.423:floor_y=TIRE+sqrt(.423*.423-arch*arch)
		var top:=.987-.119*smoothstep(.63,2.,z)-.067*edge
		var band:=lerpf(floor_y,top,.48)
		sections.append(PackedVector3Array([
			Vector3(-w*.86,floor_y,z),Vector3(-w*.962,floor_y+.021,z),
			Vector3(-w*.99,band,z),Vector3(-w,lerpf(band,top,.42),z),
			Vector3(-w*.984,top-.076,z),Vector3(-w*.93,top-.033,z),
			Vector3(-w*.81,top-.011,z), Vector3(0,top,z),
			Vector3(w*.81,top-.011,z),Vector3(w*.93,top-.033,z),
			Vector3(w*.984,top-.076,z),Vector3(w,lerpf(band,top,.42),z),
			Vector3(w*.99,band,z),Vector3(w*.962,floor_y+.021,z),Vector3(w*.86,floor_y,z),
		]))
	_section_mesh(sections,tint)
	# Undertray visible through the wheel wells and during a rollover.
	art.box(0,.29,0,1.29,.18,3.44,RUBBER)

func _glass()->void:
	var back:float=-1.84 if estate else (-1.52 if sport else -1.47)
	var c:float=-1.52 if estate else (-.62 if sport else -.84)
	var a:float=.23 if sport else .37
	var front:float=1.06 if sport else 1.015
	var hh:=roof_y
	var lower:=.946
	var frames:=[]
	var spec:=[
		[back,.734,.976],[back+.095,.755,1.035],[c-.11,.752,hh-.106],[c,.761,hh-.048],
		[c+.12,.763,hh-.025],[-.24,.764,hh],[a-.16,.767,hh-.006],[a,.766,hh-.04],
		[a+.089,.769,hh-.088],[front-.112,.779,1.04],[front,.776,.975]
	]
	for segment in spec:
		var z:float=segment[0]
		var half:float=segment[1]
		var y:float=segment[2]
		var taper:=half-.18*(y-lower)
		var bevel:=minf((y-lower)*.33,.06)
		frames.append(PackedVector3Array([
			Vector3(-half,lower-.026,z),Vector3(-half,lower,z),
			Vector3(-taper,y-bevel,z),Vector3(-taper+.032,y-.32*bevel,z),
			Vector3(-taper+.14,y-.12*bevel,z),Vector3(0,y,z),Vector3(taper-.14,y-.12*bevel,z),
			Vector3(taper-.032,y-.32*bevel,z),Vector3(taper,y-bevel,z),
			Vector3(half,lower,z),Vector3(half,lower-.026,z)
		]))
	_section_mesh(frames,Color("335667"))
	var roof_sections:=[]
	for segment in spec.slice(2,9):
		var z:float=segment[0]
		var y:float=segment[2]+.032
		var w:float=segment[1]-.18*(y-lower)+.024
		roof_sections.append(PackedVector3Array([
			Vector3(-w,y-.061,z),Vector3(-w,y-.026,z),Vector3(-w+.058,y-.005,z),
			Vector3(0,y+.009,z),Vector3(w-.058,y-.005,z),Vector3(w,y-.026,z),Vector3(w,y-.061,z)
		]))
	_section_mesh(roof_sections,NAVY if police else tint)
	for side:float in [-1.,1.]:
		var edge:=side*.774
		var peak:=side*(.778-(hh-lower)*.18)
		art.tube(Vector3(edge,.952,front-.018),Vector3(peak,hh-.071,a+.036),.044,.042,tint,6)
		art.tube(Vector3(side*.745,.952,back),Vector3(peak,hh-.089,c-.053),.08,.054,tint,6)
		for z:float in ([-.13,-.932] if estate else [-.16]):
			art.tube(Vector3(edge,.958,z),Vector3(peak,hh-.032,z-.06),.036,.037,BLACK,5)
		art.tube(Vector3(edge,.968,back+.03),Vector3(edge,.96,front-.009),.019,.023,CHROME,6)
		art.tube(Vector3(.764*side,1.024,.695),Vector3(.927*side,1.069,.664),.035,.037,BLACK,6)
		# Door mirrors with chrome rear faces.
		art.tube(Vector3(.92*side,1.077,.65),Vector3(1.034*side,1.077,.65),.084,.065,tint,10)
		art.tube(Vector3(.962*side,1.08,.585),Vector3(.962*side,1.08,.561),.055,.045,CHROME,8)
		if estate:
			art.tube(Vector3(.49*side,hh+.019,c+.04),Vector3(.49*side,hh+.079,c+.185),.028,.029,BLACK)
			art.tube(Vector3(.49*side,hh+.079,c+.185),Vector3(.49*side,hh+.079,a-.16),.029,.029,CHROME)
			art.tube(Vector3(.49*side,hh+.079,a-.16),Vector3(.49*side,hh+.006,a-.027),.029,.027,BLACK)
	if police:
		art.box(0,hh+.085,0,1.23,.089,.265,BLACK)

func _wheel(side:float,z:float)->void:
	var center:=Vector3(side*.80,TIRE,z)
	var axis:=Vector3.RIGHT*side
	# A turned tyre with a soft sidewall, recessed casting and five spokes.
	var profile:=[[-.117,.224],[-.117,.305],[-.096,.34],[-.078,TIRE],[.067,TIRE],[.094,.339],[.116,.317],[.127,.267],[.117,.223]]
	for i in 20:
		var a:=TAU*i/20.
		var b:=TAU*(i+1)/20.
		var p:=Vector3(0.,cos(a),sin(a)*side)
		var q:=Vector3(0.,cos(b),sin(b)*side)
		for j in profile.size()-1:
			var u:Vector3=center+axis*profile[j][0]
			var v:Vector3=center+axis*profile[j+1][0]
			var r:float=profile[j][1]
			var s:float=profile[j+1][1]
			art.b.face(u+p*r,v+p*s,v+q*s,u+q*r,RUBBER)
	art.tube(center-axis*.125,center+axis*.117,.238,.236,CHROME,20)
	art.tube(center+axis*.117,center+axis*.121,.211,.211,Color("37434b"),20)
	for j in 5:
		var angle:=j*TAU/5.+.19
		var v:=Vector3(0.,cos(angle),sin(angle))
		var p:=center+axis*.127+v*.119
		art.box(p.x,p.y,p.z,.022,.176,.049,CHROME,Basis(Vector3.RIGHT,angle))
	art.tube(center+axis*.114,center+axis*.149,.094,.064,CHROME,10)
	art.tube(center+axis*.148,center+axis*.154,.045,.039,BLACK,8)

func _details()->void:
	for s:float in [-1.,1.]:
		for z:float in [-AXLE,AXLE]:_wheel(s,z)
		art.box(s*.87,.274,0,.054,.059,1.674,BLACK)
		art.box(s*.892,.31,0,.022,.031,1.69,CHROME)
		art.box(s*.884,.6,-.18,.017,.57,.012,tint.darkened(.34))
		for z:float in [-.659,-.006]:
			art.box(s*.891,.803,z,.038,.047,.185,CHROME)
		if police:
			art.box(.89*s,.668,0,.026,.188,1.69,NAVY)
			art.tube(Vector3(s*.891,.66,.28),Vector3(s*.916,.66,.28),.158,.14,Color("efb848"),6)
		var lamp:Vector3=Vector3(.537*s,.662,2.056)
		var tail:Vector3=Vector3(.536*s,.783,-2.053)
		art.box(lamp.x,lamp.y,lamp.z,.376,.149,.06,BLACK,Basis(Vector3.UP,s*.28))
		art.box(tail.x,tail.y,tail.z,.398,.155,.067,Color("631f29"),Basis(Vector3.UP,-s*.27))
		for i in 2:
			var p:=lamp+Vector3(s*(i-.5)*.159,0,.047-(i-.5)*.045)
			art.tube(p-Vector3.BACK*.025,p+Vector3.BACK*.016,.063,.057,WHITE,10)
			var q:=tail+Vector3(s*(i-.5)*.168,0,-.048+(i-.5)*.046)
			art.tube(q+Vector3.BACK*.028,q-Vector3.BACK*.014,.063,.058,Color("f23c24") if i==0 else Color("ff9934"),10)
		art.box(s*.545,.451,2.054,.211,.037,.06,WHITE,Basis(Vector3.UP,.3*s))
		art.tube(Vector3(s*.577,.277,-1.948),Vector3(s*.577,.28,-2.092),.067,.067,CHROME)
		art.tube(Vector3(s*.577,.28,-2.089),Vector3(s*.577,.28,-2.095),.051,.052,BLACK)
	art.box(0,.623,2.067,.673,.225,.034,BLACK)
	for k in 3: art.box(0,.566+k*.06,2.09,.624,.013,.022,CHROME)
	art.box(0,.406,2.069,.85,.089,.036,RUBBER)
	art.box(0,.457,-2.057,1.252,.052,.037,RUBBER)
	art.box(0,.644,-2.066,.455,.13,.028,Color("f2e4b5"))
	art.box(0,.626,-2.083,.295,.034,.013,BLACK)
	art.tube(Vector3(0,.77,-2.053),Vector3(0,.778,-2.083),.044,.049,CHROME)
	art.tube(Vector3(0,.642,2.074),Vector3(0,.642,2.12),.052,.046,CHROME)

func build(brush,variant:int)->Mesh:
	art=brush
	police=variant<0
	estate=variant in [2,5]
	sport=variant in [0,3]
	tint=Color("f1eee1") if police else LIVERIES[variant%LIVERIES.size()]
	roof_y=1.607 if estate else (1.387 if sport else 1.497)
	_shell()
	_glass()
	_details()
	var material:=StandardMaterial3D.new()
	material.vertex_color_use_as_albedo=true
	material.vertex_color_is_srgb=true
	material.metallic=.19
	material.metallic_specular=.63
	material.roughness=.293
	material.cull_mode=BaseMaterial3D.CULL_DISABLED
	return art.finish(material)
