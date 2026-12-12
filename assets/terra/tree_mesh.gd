extends RefCounted
## Eight Mediterranean ecotypes; branch fans are three-dimensional, far crowns share cutouts.
const Kit=preload("res://assets/terra/mesh_kit.gd")
const UP=Vector3.UP
const X=Vector3.RIGHT
const Z=Vector3.BACK
const RADIUS=[5.3,1.22,4.23,3.06,5.84,2.37,4.23,1.54]
const HEIGHT=[11.2,13.6,15.9,6.32,12.84,2.55,9.77,1.43]
const STEM=[.306,.149,.257,.287,.413,.043,.236,.042]
const COLLIDABLE=[true,true,true,true,true,false,true,false]
const PINE=Color("#d4d2bd")
var seed:=RandomNumberGenerator.new()

func _r(a:float,b:float)->float:return seed.randf_range(a,b)
func _curv(k:int,i:float)->Vector3:
	var s:float=[.88,.088,.174,.84,1.16,.30,.921,.18][k]
	return Vector3(s*(sin(i*4.11)*.95+i*.55),HEIGHT[k]*i,s*(sin(i*8.44)*.41+i*.71))

func tile(k:int,far:bool=false)->Rect2:
	return Rect2((float(k)+.006)*.125,.502 if far else .003,.1235,.495)

func make(k:int,mat:ShaderMaterial,foliage:ShaderMaterial)->Array:
	var trunk:=Kit.new()
	var leaves:=Kit.new()
	var bill:=Kit.new()
	seed.seed=1082887+k*511
	var h:float=HEIGHT[k]
	var w:float=RADIUS[k]
	var s:float=STEM[k]
	var begin:float=[.64,.085,.16,.35,.37,.10,.52,.08][k]
	var thick:float=[.242,.862,.787,.57,.608,.807,.43,.851][k]
	var maxtrunk:float=[.8,.81,.92,.69,.71,.63,.75,.66][k]
	var style:Color=[PINE,PINE,PINE,Color("#aaaa92"),Color("#bfb3a0"),PINE,PINE,PINE][k]
	if COLLIDABLE[k]:
		for j in 7:
			var a:=float(j)/7.*maxtrunk
			var b:=float(j+1)/7.*maxtrunk
			var v:=_curv(k,a);var w0:=_curv(k,b)
			if j==0:v.y=-.46
			var r:=s*(1.-float(j)/7.*.82)
			var r2:=r-s*.099
			if j==0:r*=1.38
			trunk.rod(v,w0,r,maxf(.016,r2),style,8 if j<3 else 6,7.)
		for l in (6 if k==3 or k==4 else 4):
			var a:=float(l)*TAU/(6. if k==3 or k==4 else 4.)
			var o:=Vector3(cos(a),0.,sin(a))
			trunk.rod(o*s*_r(1.64,2.97)-UP*.196,_curv(k,.045)+o*s*.31,s*.475,s*.462,style,6,7.)
	var rings:int=[7,11,11,6,9,4,7,4][k]
	for layer in rings:
		var u:=float(layer)/float(rings-1)
		var nominal:=begin+thick*u
		var wide:float=[.97-.47*u,.78+.18*sin(PI*u)-.68*pow(u,1.41),.941-.87*pow(u,.875),.73+.182*sin(PI*u)-.48*pow(u,1.48),.88+.093*sin(PI*u)-.52*pow(u,1.42),.81-.54*pow(u,1.53),.911-.64*pow(u,1.25),.79-.49*pow(u,1.88)][k]
		var branches:int=[5,4,5,6,5,5,6,4][k]
		if layer==rings-1:branches=2
		elif layer==0 and k in [1,3,4,7]:branches-=1
		for j in branches:
			var angle:=float(j)*TAU/branches+layer*2.39996+_r(-.274,.274)
			var dir:=Vector3(cos(angle),0,sin(angle))
			var lean:=_curv(k,nominal)
			var horizon:=wide*_r(.71,1.08)*w
			var yoff:=_r(-.059,.039)*h
			if k==2:yoff+=.13*wide*w
			var end:=lean+dir*horizon+UP*yoff
			if k==3:
				end+=dir*(_r(-.11,.19)*w)+UP*_r(-.34,.29)
			var start:=_curv(k,maxf(nominal-[.22,.07,.09,.29,.25,.16,.22,.16][k]*wide,.035))
			var bent:=start.lerp(end,.56)+dir.cross(UP)*(.139*wide*w*sin(angle*3.21))+UP*(.17*h*wide*(.07 if k==2 else .28))
			if COLLIDABLE[k] and (j+layer)%4!=0 and layer<rings-2:
				var branch:float=s*[.38,.22,.39,.533,.40,.48,.44,.19][k]*wide
				trunk.rod(start,bent,branch,branch*.47,style,5,7.)
				trunk.rod(bent,end,branch*.48,maxf(branch*.104,.008),style,5,7.)
			var coverage:float=[.338,.65,.369,.297,.316,.421,.328,.444][k]
			var wh:=w*coverage*(.74+wide*.26)*_r(.77,1.19)
			var mh:float=h*[.125,.094,.102,.163,.126,.311,.151,.33][k]*_r(.79,1.21)
			var axis:Vector3=(UP*(_r(.67,1.18) if k not in [0,6] else _r(.25,.51))+dir*_r(.24,.95)).normalized()*mh
			var across:=UP.cross(dir)*wh
			var density:float=.77+.17*_r(.0,1.)+.071*u
			var tint:=Color(density,density,density,1.)
			var norm:Vector3=(dir*.44+UP).normalized()
			var tu:=tile(k)
			leaves.quad(end-across+axis,end+across+axis,end+across-axis,end-across-axis,tint,.54+wide*.33,tu,norm)
			var other:Vector3=dir*wh*.94+UP*.17*mh
			var slope:Vector3=axis+UP*.14*mh
			leaves.quad(end-other+slope,end+other+slope,end+other-slope,end-other-slope,tint.darkened(.08),.64+u*.31,tu,norm)
			if k in [0,3,4,6] and (j+layer)%3==0:
				var q:Vector3=end.lerp(start,.31)+UP*(mh*.435)
				leaves.quad(q-across*.84+dir*mh,q+across*.84+dir*mh,q+across*.84-dir*mh,q-across*.84-dir*mh,tint.lightened(.035),.62,tu,UP)
	var tall:=UP*(h*1.073)
	for v in 2:
		var x:Vector3=X.rotated(UP,float(v)*PI*.5)*(w*[1.14,1.42,1.13,1.31,1.12,1.12,1.24,1.31][k])
		bill.quad(-x+tall,x+tall,x-UP*.18,-x-UP*.18,Color("#dedbcb"),-.5,tile(k,true),UP)
	var collider:CylinderShape3D=null
	if COLLIDABLE[k]:
		collider=CylinderShape3D.new()
		collider.height=5.15
		collider.radius=s*1.03
	return [leaves.finish(foliage),trunk.finish(mat),bill.finish(foliage),collider]
