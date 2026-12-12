extends RefCounted
## GL-friendly batch for road furniture, architecture, foliage and structural details.
const UP=Vector3.UP
const X=Vector3.RIGHT
const Z=Vector3.BACK
var p:=PackedVector3Array()
var n:=PackedVector3Array()
var c:=PackedColorArray()
var uv:=PackedVector2Array()
var aux:=PackedVector2Array()
var indices:=PackedInt32Array()
func quad(a:Vector3,b:Vector3,d:Vector3,e:Vector3,color:Color,kind:float=0.,tile:Rect2=Rect2(0,0,1,1),forced:Vector3=Vector3.ZERO)->void:
	var s:=p.size()
	var normal: Vector3=forced if forced!=Vector3.ZERO else (e-a).cross(b-a).normalized()
	p.append_array(PackedVector3Array([a,b,d,e]))
	uv.append_array(PackedVector2Array([tile.position,Vector2(tile.end.x,tile.position.y),tile.end,Vector2(tile.position.x,tile.end.y)]))
	for i in 4:
		n.append(normal)
		c.append(color)
		aux.append(Vector2(kind,0.0))
	indices.append_array(PackedInt32Array([s,s+1,s+2,s,s+2,s+3]))
func tri(a:Vector3,b:Vector3,d:Vector3,color:Color,kind:float=0.)->void:
	var s:=p.size()
	var normal:Vector3=(d-a).cross(b-a).normalized()
	p.append_array(PackedVector3Array([a,b,d]))
	uv.append_array(PackedVector2Array([Vector2(0,1),Vector2(.5,0),Vector2(1,1)]))
	for i in 3:
		n.append(normal)
		c.append(color)
		aux.append(Vector2(kind,0))
	indices.append_array(PackedInt32Array([s,s+1,s+2]))
func uv_tri(a:Vector3,b:Vector3,d:Vector3,color:Color,kind:float,t0:Vector2,t1:Vector2,t2:Vector2,forced:Vector3=Vector3.ZERO)->void:
	var s:=p.size()
	var normal:Vector3=forced if forced!=Vector3.ZERO else (d-a).cross(b-a).normalized()
	p.append_array(PackedVector3Array([a,b,d]))
	uv.append_array(PackedVector2Array([t0,t1,t2]))
	for i in 3:
		n.append(normal)
		c.append(color)
		aux.append(Vector2(kind,0.))
	indices.append_array(PackedInt32Array([s,s+1,s+2]))
func box(centre:Vector3,dim:Vector3,color:Color,kind:float=0.0,rot:Basis=Basis.IDENTITY,skip_bottom:bool=true)->void:
	var x:=rot.x*dim.x*.5
	var y:=rot.y*dim.y*.5
	var z:=rot.z*dim.z*.5
	var a:=centre-x+y+z
	var b:=centre+x+y+z
	var d:=centre+x+y-z
	var e:=centre-x+y-z
	var down:=y*2.0
	quad(a,b,b-down,a-down,color,kind)
	quad(b,d,d-down,b-down,color,kind)
	quad(d,e,e-down,d-down,color,kind)
	quad(e,a,a-down,e-down,color,kind)
	quad(e,d,b,a,color,kind)
	if not skip_bottom:quad(a-down,b-down,d-down,e-down,color,kind)
func rod(a:Vector3,b:Vector3,r0:float,r1:float,color:Color,sides:int=6,kind:float=0.0)->void:
	var v:Vector3=(b-a).normalized()
	var u:Vector3=v.cross(Vector3.RIGHT if absf(v.x)<.9 else Vector3.BACK).normalized()
	var w:Vector3=v.cross(u).normalized()
	for i in sides:
		var angle:float=TAU*float(i)/sides
		var a2:float=TAU*float(i+1)/sides
		var r:Vector3=u*cos(angle)+w*sin(angle)
		var t:Vector3=u*cos(a2)+w*sin(a2)
		quad(b+t*r1,b+r*r1,a+r*r0,a+t*r0,color,kind,Rect2(0,0,1,1),(r+t).normalized())
func finish(mat:Material)->ArrayMesh:
	if p.is_empty(): return null
	var arr:=[]
	arr.resize(Mesh.ARRAY_MAX)
	arr[Mesh.ARRAY_VERTEX]=p
	arr[Mesh.ARRAY_NORMAL]=n
	arr[Mesh.ARRAY_COLOR]=c
	arr[Mesh.ARRAY_TEX_UV]=uv
	arr[Mesh.ARRAY_TEX_UV2]=aux
	arr[Mesh.ARRAY_INDEX]=indices
	var m:=ArrayMesh.new()
	m.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES,arr)
	m.surface_set_material(0,mat)
	return m
