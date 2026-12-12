extends Node3D
var mount:Node3D
var head:Node3D
var blade_mat:StandardMaterial3D
var tier:int=-1
var stroke:float=0.
var stride_phase:float=0.
var wood:StandardMaterial3D
var metal:StandardMaterial3D
var glove:StandardMaterial3D
var seam:StandardMaterial3D
var rubber:StandardMaterial3D
var lamp:OmniLight3D
func _mat(c:Color, m:float=0., r:float=.5)->StandardMaterial3D:
 var out:=StandardMaterial3D.new()
 out.albedo_color=c
 out.metallic=m
 out.roughness=r
 return out
func setup()->void:
 blade_mat=_mat(Color("#aab1b4"),.66,.43)
 wood=_mat(Color("#906848"),.02,.61)
 metal=_mat(Color("#655f59"),.54,.43)
 glove=_mat(Color("#363b35"),0.,.80)
 seam=_mat(Color("#706f54"),0.,.78)
 rubber=_mat(Color("#202627"),.03,.63)
 mount=Node3D.new();add_child(mount)
 _pipe(mount,Vector3(0,-.15,0),Vector3(0,.89,0),.027,.020,wood,14)
 _pipe(mount,Vector3(0,.735,0),Vector3(0,.946,0),.034,.033,metal,14)
 _pipe(mount,Vector3(0,-.18,0),Vector3(0,.22,0),.036,.036,rubber,12)
 for i in range(16):
  var y:float=-.172+float(i)*.023
  _pipe(mount,Vector3(0,y,0),Vector3(0,y+.009,0),.037,.037,metal if i%5==0 else rubber,12)
 _pipe(mount,Vector3(0,-.165,0),Vector3(-.078,-.276,0),.018,.021,metal,12)
 _pipe(mount,Vector3(0,-.165,0),Vector3(.078,-.276,0),.018,.021,metal,12)
 _pipe(mount,Vector3(-.078,-.276,0),Vector3(.078,-.276,0),.025,.025,rubber,12)
 _mitt(Vector3(-.025,.117,.037),-.32)
 _mitt(Vector3(-.010,.430,.024),.23)
 head=Node3D.new();head.position.y=.843;mount.add_child(head)
 _blade()
 lamp=OmniLight3D.new();lamp.position=Vector3(-.23,.33,.30);lamp.omni_range=1.32
 lamp.light_color=Color("#a9c1de");lamp.light_energy=.38;lamp.shadow_enabled=false
 add_child(lamp)
func _mesh(parent:Node3D,m:Mesh,s:Material)->MeshInstance3D:
 var x:=MeshInstance3D.new()
 x.mesh=m;x.material_override=s;x.cast_shadow=GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
 parent.add_child(x)
 return x
func _pipe(parent:Node3D,a:Vector3,b:Vector3,r1:float,r2:float,s:Material,n:int=14)->MeshInstance3D:
 var m:=CylinderMesh.new()
 m.radial_segments=n;m.rings=1;m.bottom_radius=r1;m.top_radius=r2;m.height=a.distance_to(b)
 var x:=_mesh(parent,m,s)
 x.position=(a+b)*.5
 x.quaternion=Quaternion(Vector3.UP,(b-a).normalized())
 return x
func _ball(parent:Node3D,pos:Vector3,scale_value:Vector3,mat:Material)->MeshInstance3D:
 var s:=SphereMesh.new();s.radial_segments=14;s.rings=6;s.radius=1.;s.height=2.
 var n:=_mesh(parent,s,mat);n.position=pos;n.scale=scale_value
 return n
func _mitt(pos:Vector3,angle:float)->void:
 var n:=Node3D.new();mount.add_child(n);n.position=pos;n.rotation.z=angle
 _ball(n,Vector3(.02,0,.034),Vector3(.076,.091,.052),glove)
 _ball(n,Vector3(.039,-.075,.050),Vector3(.066,.115,.054),seam)
 _pipe(n,Vector3(.032,-.066,.053),Vector3(.146,-.514,.123),.063,.083,glove,12)
 for j in range(4):
  _ball(n,Vector3(-.036,.057-float(j)*.029,.008),Vector3(.040,.023,.035),seam if j==0 else glove)
func _blade()->void:
 var s:=SurfaceTool.new()
 s.begin(Mesh.PRIMITIVE_TRIANGLES)
 const X:int=14
 const Y:int=15
 for y in range(Y):
  for x in range(X):
   var a:Vector3=_point(float(x)/X,float(y)/Y)
   var b:Vector3=_point(float(x+1)/X,float(y)/Y)
   var c:Vector3=_point(float(x+1)/X,float(y+1)/Y)
   var d:Vector3=_point(float(x)/X,float(y+1)/Y)
   for v in [a,b,c,a,c,d]:s.add_vertex(v)
 s.generate_normals()
 blade_mat.cull_mode=BaseMaterial3D.CULL_DISABLED
 _mesh(head,s.commit(),blade_mat)
 for lr in [-1.,1.]:
  for j in range(12):
   var a:Vector3=_point(0. if lr<0. else 1.,float(j)/12)
   var b:Vector3=_point(0. if lr<0. else 1.,float(j+1)/12)
   _pipe(head,a,b,.008,.008,metal,6)
 _pipe(head,Vector3(0,-.015,.010),Vector3(0,.215,.019),.038,.021,metal,10)
 for i in range(2):
  _ball(head,Vector3(0,.089+.057*float(i),.054),Vector3(.013,.013,.008),rubber)
func _point(u:float,v:float)->Vector3:
 var from_mid:float=2.*u-1.
 var wide:float=lerpf(.116,.184,smoothstep(.0,.42,v))*(1.-.43*smoothstep(.64,1.,v))
 return Vector3(from_mid*wide,v*(.47-.065*from_mid*from_mid),.008+.066*from_mid*from_mid*(1.-v*.45)+.039*v*v)
func set_tier(i:int,c:Color)->void:
 if i==tier:return
 tier=i
 blade_mat.albedo_color=c.lerp(Color("#a6afb3"),.41)
 blade_mat.roughness=lerpf(.51,.28,float(i)/5.)
 head.scale=Vector3(1.+float(i)*.145,1.+float(i)*.075,1.)
func strike()->void:
 stroke=1.
func animate(dt:float,speed:float,enabled:bool)->void:
 visible=enabled
 if not enabled:return
 stride_phase+=dt*minf(speed,9.)*1.9
 stroke=maxf(0.,stroke-dt*3.1)
 var amount:float=minf(speed/6.,1.)
 var swing:float=sin(stroke*PI)
 position=Vector3(.54+sin(stride_phase*.61)*.023*amount+swing*.06,-.53+sin(stride_phase*1.2)*.032*amount-.13*swing,-1.01-.45*swing)
 rotation=Vector3(-.53+swing*.81+sin(stride_phase)*.017*amount,.11+swing*.34,-.63+swing*.45)
