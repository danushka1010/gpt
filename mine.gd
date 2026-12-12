extends Node3D
## Chunked signed voxel field. World and capsule coordinates stay +Y up.
## The polygonal surface is an averaged isocontour, not individual cubes.

const STEP := 0.5
const HALF := 14
const SIDE := 28
const PLANE := SIDE * SIDE
const CX := 7
const CY := 9
const CZ := 7
const MINE_LAYER := 1
const STOP := 17
const ORE := 9
const PALETTE := [
	Color("#141014"), Color("#85513a"), Color("#a25636"), Color("#596e78"),
	Color("#756477"), Color("#44415a"), Color("#493046"), Color("#813a38"),
	Color("#7e3521"), Color("#352f33"), Color("#ea9462"), Color("#dae5f5"),
	Color("#f4b64f"), Color("#5dd6a0"), Color("#538ee8"), Color("#ef5b78"),
	Color("#aafdeb"), Color("#453c36")
]
const VALUE := [0.0, 1.0, 1.8, 2.8, 4.2, 6.0, 9.0, 13.0, 0.0, 4.2, 7.8, 11.5, 18.0, 30.0, 45.0, 68.0, 108.0, 0.0]
const HARD := [0.0, 1.0, 1.8, 3.1, 4.8, 7.2, 10.5, 15.0, 0.0, 1.0, 1.8, 3.0, 5.2, 7.5, 10.5, 14.0, 17.0, 0.0]
const MINERALS := ["Воздух", "Грунт", "Глина", "Сланец", "Гранит", "Базальт", "Обсидиан",
	"Раскалённая порода", "Внутреннее ядро", "Уголь", "Медь", "Серебро",
	"Золото", "Изумруд", "Сапфир", "Рубин", "Алмаз", "Неразрушаемая порода"]
const NAMES := [
	"Лагерь", "Плодородный грунт", "Глиняный пласт", "Сланцевые пещеры",
	"Гранитный массив", "Базальтовый пояс", "Обсидиановый горизонт",
	"Пояс магмы", "Ядро Земли"
]
const CUBES := [
	Vector3i(0,0,0), Vector3i(1,0,0), Vector3i(0,1,0), Vector3i(1,1,0),
	Vector3i(0,0,1), Vector3i(1,0,1), Vector3i(0,1,1), Vector3i(1,1,1)
]
const EDGES := [
	Vector2i(0,1),Vector2i(2,3),Vector2i(4,5),Vector2i(6,7),
	Vector2i(0,2),Vector2i(1,3),Vector2i(4,6),Vector2i(5,7),
	Vector2i(0,4),Vector2i(1,5),Vector2i(2,6),Vector2i(3,7)
]
const AX := [Vector3i.RIGHT, Vector3i(0,1,0), Vector3i.BACK]
const WORLD_AXIS := [Vector3.RIGHT, Vector3.DOWN, Vector3.BACK]
const SKIP := Vector3i(9999, 9999, 9999)

var top := 180.0
var count_y := 360
var field := PackedByteArray()
var original := PackedByteArray()
var damage: Dictionary = {}
var removed: Dictionary = {}
var exposed: Dictionary = {}
var chunks: Dictionary = {}
var strata := PackedFloat32Array()
var rock_material: ShaderMaterial
var gem_material: ShaderMaterial
var core_visual: Node3D
var _ready_field := false

func build(radius: float = 180.0) -> void:
	top = radius
	count_y = ceili(top / STEP)
	strata = PackedFloat32Array([top, top * 0.9333, top * 0.8, top * 0.5833, top * 0.3667, top * 0.1778, top * 0.0667, 6.45, 1.75])
	if rock_material == null:
		rock_material = ShaderMaterial.new()
		rock_material.shader = load("res://assets/mine_rock.gdshader")
		var detail := Image.new()
		var raw := FileAccess.get_file_as_bytes("res://assets/mine_grain.png")
		# Load generated source as a direct image in the unpacked project.
		if not raw.is_empty() && detail.load_png_from_buffer(raw) == OK:
			detail.generate_mipmaps()
			rock_material.set_shader_parameter("grain", ImageTexture.create_from_image(detail))
		else:
			var imported = load("res://assets/mine_grain.png")
			if imported is Texture2D: rock_material.set_shader_parameter("grain", imported)
		gem_material = ShaderMaterial.new()
		gem_material.shader = load("res://assets/mine_gem.gdshader")
	rock_material.set_shader_parameter("plateau", top)
	_generate()
	_ready_field = true
	_create_core()

func _generate() -> void:
	for key in chunks.keys():
		_free_chunk(key)
	chunks.clear()
	exposed.clear()
	damage.clear()
	removed.clear()
	original = PackedByteArray()
	original.resize(count_y * PLANE)
	var column_types := PackedByteArray()
	column_types.resize(PLANE)
	for z in range(-HALF, HALF):
		for x in range(-HALF, HALF):
			var wx := (x + 0.5) * STEP
			var wz := (z + 0.5) * STEP
			var rr := hypot2(wx, wz)
			var i := (z + HALF) * SIDE + x + HALF
			column_types[i] = 1 if rr < 5.43 + 0.14 * sin(wx * 1.5) * cos(wz * 1.4) else STOP
	var chambers := [
		Vector4(-2.4, top * 0.782, 1.9, 1.5),
		Vector4(1.7, top * 0.543, -1.8, 2.05),
		Vector4(-1.75, top * 0.333, -1.5, 2.25),
		Vector4(0.9, top * 0.124, 2.0, 2.2),
	]
	for j in range(count_y):
		var wy := top - (j + 0.5) * STEP
		var near: Array = []
		for q: Vector4 in chambers:
			if absf(q.y - wy) < q.w + 0.9:
				near.append(q)
		for z in range(-HALF, HALF):
			var wz := (z + 0.5) * STEP
			for x in range(-HALF, HALF):
				var i := j * PLANE + (z + HALF) * SIDE + x + HALF
				var t: int = column_types[(z + HALF) * SIDE + x + HALF]
				if t == STOP:
					original[i] = STOP
					continue
				var wx := (x + 0.5) * STEP
				if wy < 1.74:
					original[i] = 8
					continue
				if wy < 6.65:
					var wang := atan2(wz, wx)
					var rr := hypot2(wx, wz)
					var chamber_r := 4.41 + 0.32 * sin(wang * 4.0) + 0.28 * cos(wang * 7.0)
					var dome := 6.62 - pow(clampf(rr / 4.8, 0.0, 1.0), 1.8) * 1.28 + 0.22 * cos(wang * 5.0)
					if rr < chamber_r && wy < dome:
						continue
				var air := false
				for a: Vector4 in near:
					var dx := (wx - a.x) / (a.w + .17)
					var dz := (wz - a.z) / (a.w * 0.82)
					var dy := (wy - a.y) / (a.w * 1.15)
					if dx * dx + dz * dz + dy * dy + .1 * sin(wx * 4.9 + wy) * cos(wz * 3.8 + wy * 1.6) < 0.99:
						air = true
						break
				if air:
					continue
				var ripple := sin(wx * 0.55 + wz * .17) * 0.86 + cos(wz * .46 + wx * .07) * .74
				t = _band(wy + ripple)
				if j < 1:
					t = 1
				var v := _hash(floori((x + 2) * 0.37), floori((j + 3) * 0.40), floori((z + 7) * 0.36))
				var q := _hash(x + 87, j + 117, z - 17)
				if j >= 3 && (v % 67) < 7 && (q % 110) < 61:
					t = clampi(7 + t + (v % 3), 9, 16)
				if (j == 4 or j == 5) && (Vector2(wx - 0.9, wz + 0.45).length_squared() < .39):
					t = 9
				original[i] = t
	field = original.duplicate()
	# Sparse: seed just the chunks touching sky and pre-existing cavern pockets.
	for kz in range(-2, 2):
		for kx in range(-2, 2):
			exposed[Vector3i(kx, -1, kz)] = true
			for q: Vector4 in chambers:
				var a := floori((top - q.y - q.w - 1.1) / STEP / CY)
				var b := floori((top - q.y + q.w + 1.1) / STEP / CY)
				var xx := clampf(q.x,kx*CX*STEP,(kx+1)*CX*STEP)
				var zz := clampf(q.z,kz*CZ*STEP,(kz+1)*CZ*STEP)
				if (Vector2(xx-q.x,zz-q.z)).length() < q.w + .76:
					for d in range(a, b + 1):
						exposed[Vector3i(kx, d, kz)] = true
			for d in range(floori((top - 7.2) / STEP / CY), floori((top - 1.15) / STEP / CY) + 1):
				exposed[Vector3i(kx, d, kz)] = true
	for key: Vector3i in exposed.keys():
		_remesh(key)

func hypot2(x: float, z: float) -> float:
	return sqrt(x*x + z*z)

func _hash(x: int, y: int, z: int) -> int:
	var h: int = ((x * 73856093) ^ (y * 19349663) ^ (z * 83492791)) & 0x7fffffff
	h = ((h ^ (h >> 13)) * 1274126177) & 0x7fffffff
	return h ^ (h >> 15)

func _band(y: float) -> int:
	if y >= strata[1]: return 1
	if y >= strata[2]: return 2
	if y >= strata[3]: return 3
	if y >= strata[4]: return 4
	if y >= strata[5]: return 5
	if y >= strata[6]: return 6
	if y >= strata[8]: return 7
	return 8

func layer_at(y: float) -> String:
	if y > top - 0.15: return NAMES[0]
	if y <= 6.45: return NAMES[8]
	if strata.is_empty(): return NAMES[1]
	return NAMES[_band(y)]

func depth_km(y: float) -> int:
	return roundi(clampf((top - y) / top, 0.0, 1.0) * 6371.0)

func _index(x: int, y: int, z: int) -> int:
	return y * PLANE + (z + HALF) * SIDE + x + HALF

func _sample(x: int, y: int, z: int) -> int:
	if y < 0: return 0
	if x < -HALF or x >= HALF or z < -HALF or z >= HALF or y >= count_y: return STOP
	return field[_index(x, y, z)]

func _grid(p: Vector3) -> Vector3i:
	return Vector3i(floori(p.x / STEP), floori((top - p.y) / STEP), floori(p.z / STEP))

func _real(v: Vector3) -> Vector3:
	return Vector3((v.x + .5) * STEP, top - (v.y + .5) * STEP, (v.z + .5) * STEP)

func solid_at(p: Vector3) -> bool:
	if not _ready_field: return false
	var q := _grid(to_local(p))
	return _sample(q.x, q.y, q.z) > 0

func mineable_at(p: Vector3, margin: float = 0.0) -> bool:
	var q := to_local(p)
	return q.y <= top + .10 && q.y >= 1.74 && Vector2(q.x, q.z).length() < 5.61 + margin

func owns_hit(hit: Dictionary) -> bool:
	var collider = hit.get("collider")
	if not collider is Node or collider.get_parent() != self or not collider.is_in_group("mine"):
		return false
	var point: Vector3 = hit.get("position", Vector3.INF)
	return mineable_at(point)

func describe(world_point: Vector3) -> Dictionary:
	if not _ready_field:
		return {}
	var p := to_local(world_point)
	var g := _grid(p)
	var cell := g
	var id := _sample(g.x, g.y, g.z)
	if id == 0:
		var distance := .45 * .45
		for j in range(-1,2):
			for k in range(-1,2):
				for i in range(-1,2):
					var q := g + Vector3i(i,j,k)
					var sample := _sample(q.x,q.y,q.z)
					if sample == 0:
						continue
					var d := p.distance_squared_to(_real(Vector3(q)))
					if d < distance:
						distance = d
						cell = q
						id = sample
	var prog := float(damage.get(_index(cell.x,cell.y,cell.z),0.0)) / maxf(HARD[id],1.0)
	return {"name": MINERALS[id], "color": PALETTE[id], "id": id, "progress": prog}

func dig(target: Vector3, stats: Dictionary) -> Array:
	var result: Array = []
	if not _ready_field or not mineable_at(target, .04): return result
	var p := to_local(target)
	var q := _grid(p)
	var power: float = float(stats.get("power", 1.0))
	var budget: float = float(stats.get("max_raw", 1000000.0))
	if not is_finite(power) or power <= 0.0 or is_nan(budget) or budget < .99999: return result
	var rad: float = clampf(float(stats.get("radius", .67)), .67, 2.35)
	if not is_finite(rad): return result
	var normal: Vector3 = stats.get("normal", Vector3.UP)
	normal = (global_transform.basis.inverse() * normal).normalized()
	var assists := false
	var feet := p
	var ring := .73
	var maybe_feet = stats.get("player_feet")
	if maybe_feet is Vector3 && maybe_feet.is_finite():
		feet = to_local(maybe_feet)
		var rel := feet - p
		assists = normal.y > .35 && rel.y >= -.11 && rel.y <= .94 && Vector2(rel.x, rel.z).length() <= .59
		ring = clampf(float(stats.get("player_capsule_radius", .34)), .21, .52) + .394
	var choices: Array[Vector4] = []
	var n := ceili((rad + 0.12) / STEP)
	var primary := SKIP
	var nearest := .5 * .5 + .03
	for j in range(maxi(0, q.y - n), mini(count_y, q.y + n + 1)):
		for z in range(maxi(-HALF, q.z - n), mini(HALF, q.z + n + 1)):
			for x in range(maxi(-HALF, q.x - n), mini(HALF, q.x + n + 1)):
				var id := field[_index(x, j, z)]
				if id == 0 or id == STOP or id == 8: continue
				var a := Vector3i(x, j, z)
				var d := _real(Vector3(a)) - p
				var d2 := d.length_squared()
				if d2 <= nearest:
					nearest = d2
					primary = a
				var g := d.dot(normal)
				var tangential2 := maxf(d2 - g * g, 0.0)
				var r_normal := maxf(.42, rad * .74)
				var bite := tangential2 / (rad * rad) + g * g / (r_normal * r_normal) <= 1.04
				if not bite && assists:
					var f := d + p - feet
					bite = absf(d.y) < .46 && f.y < .08 && f.x*f.x + f.z*f.z < ring*ring 
				if bite:
					choices.append(Vector4(x, j, z, d2))
	# The triangulated rock can be a little outside its sample footprint.
	if choices.is_empty() && primary != SKIP:
		choices.append(Vector4(primary.x, primary.y, primary.z, nearest))
	choices.sort_custom(func(a: Vector4, b: Vector4) -> bool: return a.w < b.w)
	var dirty := {}
	for a: Vector4 in choices:
		if budget < .99999: break
		var cell := Vector3i(int(a.x), int(a.y), int(a.z))
		var i := _index(cell.x, cell.y, cell.z)
		var id: int = field[i]
		var current := float(damage.get(i, 0.0)) + power
		var broken: bool = current >= HARD[id] - 0.00001
		if broken:
			damage.erase(i)
			removed[i] = true
			field[i] = 0
			budget -= 1.0
			_mark(dirty, cell)
		else:
			damage[i] = current
		result.append({"id": id, "amount": 1.0 if broken else 0.0, "value": VALUE[id], "pos": to_global(_real(Vector3(cell))), "broken": broken, "color": PALETTE[id], "progress": clampf(current / HARD[id], 0.0, 1.0)})
	for key: Vector3i in dirty.keys():
		_remesh(key)
	return result

func _key(p: Vector3i) -> Vector3i:
	return Vector3i(floori(float(p.x) / CX), floori(float(p.y) / CY), floori(float(p.z) / CZ))

func _mark(dst: Dictionary, p: Vector3i) -> void:
	var a := _key(p - Vector3i.ONE)
	var b := _key(p + Vector3i.ONE)
	for j in range(a.y, b.y + 1):
		for z in range(maxi(-2, a.z), mini(1, b.z) + 1):
			for x in range(maxi(-2, a.x), mini(1, b.x) + 1):
				var key := Vector3i(x, j, z)
				dst[key] = true
				exposed[key] = true

func export_data() -> Dictionary:
	var ids := removed.keys()
	ids.sort()
	var runs := []
	var start := -1
	var length := 0
	for raw in ids:
		var i := int(raw)
		if start >= 0 && i == start + length:
			length += 1
		else:
			if length > 0: runs.append([start, length])
			start = i
			length = 1
	if length > 0: runs.append([start, length])
	var dents := []
	for i in damage:
		dents.append([i, damage[i]])
	return {"v": 1, "removed": runs, "damage": dents}

func import_data(data) -> void:
	if not _ready_field or not data is Dictionary or int(data.get("v", 1)) != 1: return
	var dirty: Dictionary = exposed.duplicate()
	field = original.duplicate()
	removed.clear()
	damage.clear()
	var runs = data.get("removed", [])
	if runs is Array:
		for row in runs:
			if not row is Array or row.size() != 2: continue
			var a := clampi(int(row[0]), 0, field.size())
			var b := clampi(a + clampi(int(row[1]), 0, field.size()), a, field.size())
			for i in range(a, b):
				if field[i] in [0, 8, STOP]: continue
				removed[i] = true
				field[i] = 0
				_mark(dirty, _decode(i))
	var dents = data.get("damage", [])
	if dents is Array:
		for row in dents:
			if not row is Array or row.size() != 2: continue
			var i := int(row[0])
			var d := float(row[1])
			if i < 0 or i >= field.size() or field[i] in [0,8,STOP]: continue
			if is_finite(d) and d > 0.0 and d < HARD[field[i]]: damage[i] = d
	for key: Vector3i in dirty.keys():
		_remesh(key)

func _decode(i: int) -> Vector3i:
	@warning_ignore("integer_division")
	var y := i / PLANE
	@warning_ignore("integer_division")
	var z := (i % PLANE) / SIDE - HALF
	return Vector3i((i % SIDE) - HALF, y, z)

func _dual(p: Vector3i, cache: Dictionary) -> Dictionary:
	if cache.has(p): return cache[p]
	var values := PackedInt32Array()
	values.resize(8)
	var count := 0
	var col := Color(0,0,0)
	var emissive := 0.0
	var nx := 0
	var ny := 0
	var nz := 0
	var shell := 0
	for i in range(8):
		var q: Vector3i = p + CUBES[i]
		var id := _sample(q.x, q.y, q.z)
		values[i] = id
		if id == 0: continue
		count += 1
		col += PALETTE[id]
		if id == STOP: shell += 1
		if id == 7 or id == 8: emissive += .55
		if id > 9 and id < STOP: emissive += .32
		nx += 1 if (i & 1) == 0 else -1
		ny += -1 if (i & 2) == 0 else 1
		nz += 1 if (i & 4) == 0 else -1
	var offset := Vector3.ZERO
	var hits := 0
	for e: Vector2i in EDGES:
		if (values[e.x] > 0) != (values[e.y] > 0):
			offset += (Vector3(CUBES[e.x]) + Vector3(CUBES[e.y])) * .5
			hits += 1
	if hits > 0: offset /= float(hits)
	var wp := _real(Vector3(p) + offset)
	var n := Vector3(nx, ny, nz).normalized()
	var noise := (sin(wp.x * 11.7 + wp.y * 3.9) * cos(wp.z * 10.4 - wp.y * 6.1) + sin(wp.y * 14.1 + wp.z * 2.9 - wp.x * 3.1) * .48) * .039
	if p.y <= -1:
		# Top surface never floats above the world terrain.
		wp.x += n.x * noise * .35
		wp.z += n.z * noise * .35
		wp.y -= smoothstep(5.13, 6.15, hypot2(wp.x, wp.z)) * .14
	elif count < 8:
		var fissure := sin(wp.y*4.18 + wp.z*2.8 + wp.x*.77) * sin(wp.x*2.63 - wp.z*3.1) * .086
		wp += n * (noise + fissure * (1.0 - absf(n.y) * .67))
	col /= maxf(1.0, count)
	var delta := float(_hash(p.x,p.y,p.z) % 121) / 120.0
	col *= (.87 + .17 * delta) * (1.0 - clampf((count - 4.0) * .036, -.12, .13))
	col.a = clampf(emissive / maxf(1.0, count), 0.0, 1.0)
	var data := {"p": wp, "n": n, "c": col}
	cache[p] = data
	return data

func _free_chunk(key: Vector3i) -> void:
	if chunks.has(key):
		var entry: Array = chunks[key]
		var collider: CollisionShape3D = entry[2]
		collider.shape = null
		var node: Node3D = entry[0]
		if node.get_parent() == self: remove_child(node)
		node.queue_free()
		chunks.erase(key)

func _remesh(key: Vector3i) -> void:
	var p0 := key * Vector3i(CX,CY,CZ)
	var p1 := p0 + Vector3i(CX,CY,CZ)
	var pos := PackedVector3Array()
	var normals := PackedVector3Array()
	var colors := PackedColorArray()
	var idx := PackedInt32Array()
	var gems := SurfaceTool.new()
	gems.begin(Mesh.PRIMITIVE_TRIANGLES)
	var gem_n := 0
	var seen_gems := {}
	var cache := {}
	var start_y := maxi(-1, p0.y)
	var last_y := mini(count_y, p1.y)
	for y in range(start_y, last_y):
		for z in range(p0.z, p1.z):
			for x in range(p0.x, p1.x):
				var p := Vector3i(x,y,z)
				var first := _sample(x,y,z)
				var solid := first > 0
				# Upper perimeter triangles beyond the rocky apron belong to planet.
				if y == -1 && hypot2((x + .5)*STEP, (z + .5)*STEP) > 6.56: continue
				for axis in range(3):
					var other: Vector3i = p + AX[axis]
					var a := _sample(other.x, other.y, other.z)
					if solid == (a > 0): continue
					var u: Vector3i = AX[(axis + 1) % 3]
					var v: Vector3i = AX[(axis + 2) % 3]
					var along: Vector3 = WORLD_AXIS[axis] * (1.0 if solid else -1.0)
					var k := pos.size()
					var corners := [p, p-u, p-u-v, p-v]
					var center := Vector3.ZERO
					for q: Vector3i in corners:
						var t := _dual(q, cache)
						pos.append(t.p)
						normals.append(t.n if t.n.length_squared()>.001 else along)
						colors.append(t.c)
						center += t.p * .25
					var mineral: int = first if solid else a
					var block: Vector3i = p if solid else other
					if mineral >= ORE && mineral < STOP && not seen_gems.has(block):
						seen_gems[block] = true
						_deposit(gems,center,along,mineral,_hash(block.x,block.y,block.z))
						gem_n += 1
					if solid:
						idx.append_array(PackedInt32Array([k, k+1, k+2, k, k+2, k+3]))
					else:
						idx.append_array(PackedInt32Array([k, k+2, k+1, k, k+3, k+2]))
	if pos.is_empty():
		_free_chunk(key)
		return
	var arrays := []
	arrays.resize(Mesh.ARRAY_MAX)
	arrays[Mesh.ARRAY_VERTEX] = pos
	arrays[Mesh.ARRAY_NORMAL] = normals
	arrays[Mesh.ARRAY_COLOR] = colors
	arrays[Mesh.ARRAY_INDEX] = idx
	var mesh := ArrayMesh.new()
	mesh.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arrays)
	var tri := mesh.create_trimesh_shape()
	tri.backface_collision = true
	if not chunks.has(key):
		var body := StaticBody3D.new()
		body.name = "Stratum_%d_%d_%d" % [key.x,key.y,key.z]
		body.collision_layer = MINE_LAYER
		body.collision_mask = 0
		body.add_to_group("mine")
		body.add_to_group("dig_mine")
		var mi := MeshInstance3D.new()
		mi.material_override = rock_material
		body.add_child(mi)
		var col := CollisionShape3D.new()
		body.add_child(col)
		var minerals := MeshInstance3D.new()
		minerals.name = "Mineral inclusions"
		minerals.material_override = gem_material
		minerals.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		body.add_child(minerals)
		add_child(body)
		chunks[key] = [body, mi, col, minerals]
	var data: Array = chunks[key]
	data[1].mesh = mesh
	data[2].shape = tri
	data[3].mesh = gems.commit() if gem_n > 0 else null

func _deposit(st: SurfaceTool, center: Vector3, axis: Vector3, id: int, seed: int) -> void:
	var guess := Vector3.UP if absf(axis.y) < .6 else Vector3.RIGHT
	var left := axis.cross(guess).normalized()
	var forward := axis.cross(left)
	var shards := 3 if id > 12 else (2 if id > 9 else 3)
	for j in range(shards):
		var f: float = float(_hash(seed,j,4)%619)/619.
		var angle: float = float(_hash(seed,j,26)%786)/786.*TAU
		var off := Vector2(cos(angle),sin(angle))*(.028+.091*f)
		var a := center + left*off.x + forward*off.y - axis*(.063 if id >= 13 else .040)
		var b := (axis + left*off.x*3.2 + forward*off.y*3.2).normalized()
		var tip_len := ((.174 + f*.117) if id >= 13 else (.093 + f*.051))
		var radius := ((.042 + f*.029) if id >= 13 else (.048 + f*.027))
		var half_turn := PI/3.0
		var cap_len := tip_len * (.68 if id >= 13 else .41)
		var cap := a + b*cap_len
		var base: Color = PALETTE[id]
		base.a = .83 if id >= 12 else (.58 if id > 9 else .18)
		for side in range(6):
			var ar := angle + half_turn*side
			var br := ar + half_turn
			var u := left*cos(ar)*radius + forward*sin(ar)*radius
			var v := left*cos(br)*radius + forward*sin(br)*radius
			var shade: Color = base * (.68 + (float(_hash(seed,side,j+1)%129)/129.)*.32)
			shade.a = base.a
			var c0 := a + u*.74
			var c1 := a + v*.74
			var c2 := cap + v
			var c3 := cap + u
			_tri(st,c0,c1,c2,shade)
			_tri(st,c0,c2,c3,shade)
			shade = shade.lerp(Color("#fff4da"),.21+.18*f)
			shade.a = base.a
			_tri(st,c3,c2,a+b*tip_len,shade)

func _tri(st: SurfaceTool, a: Vector3, b: Vector3, c: Vector3, tint: Color) -> void:
	var n := (b-a).cross(c-a).normalized()
	st.set_color(tint)
	st.set_normal(n)
	st.add_vertex(a)
	st.add_vertex(c)
	st.add_vertex(b)

func qa_gallery(y: float) -> void:
	# Local capture fixture; the game calls it only when launched with --capture and never saves it.
	if not _ready_field: return
	var dirty := {}
	var show_core: bool = y <= 6.6
	var start := maxi(0, floori((top-y-2.8)/STEP))
	var finish := mini(count_y, ceili((top-y+0.01)/STEP))
	for j in range(start, finish):
		var h := top - (j + .5) * STEP
		for z in range(-8, 4):
			for x in range(-6, 6):
				var wx := (x+.5)*STEP
				var wz := (z+.5)*STEP
				var r := Vector2(wx*.77, (wz+1.17)*.63).length_squared()
				var ceiling := 2.51 - r*.29
				if r > 3.31 or h - y > ceiling or h < y: continue
				var i := _index(x,j,z)
				if field[i] in [0,8,STOP]: continue
				if show_core && (wz < -2.45 || h < 5.7): continue
				field[i] = 0
				removed[i] = true
				damage.erase(i)
				_mark(dirty,Vector3i(x,j,z))
	for key: Vector3i in dirty.keys():
		_remesh(key)

func _create_core() -> void:
	if core_visual != null:
		core_visual.queue_free()
	core_visual = Node3D.new()
	core_visual.name = "EarthCore"
	add_child(core_visual)
	var center := Vector3(0.69, 3.39, -1.34)
	var mesh := SphereMesh.new()
	mesh.radius = 1.03
	mesh.height = 2.06
	mesh.radial_segments = 64
	mesh.rings = 40
	var core := MeshInstance3D.new()
	core.name = "LiquidIron"
	core.mesh = mesh
	core.position = center
	var mat := ShaderMaterial.new()
	mat.shader = load("res://assets/mine_core.gdshader")
	core.material_override = mat
	core.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	core_visual.add_child(core)
	var glow := MeshInstance3D.new()
	var plane := QuadMesh.new()
	plane.size = Vector2(5.0,5.0)
	glow.mesh = plane
	glow.position = center
	glow.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	var radiant := ShaderMaterial.new()
	radiant.shader = load("res://assets/mine_halo.gdshader")
	glow.material_override = radiant
	core_visual.add_child(glow)
	var light := OmniLight3D.new()
	light.position = center + Vector3.UP * .72
	light.light_color = Color("#ff8a40")
	light.light_energy = 4.2
	light.omni_range = 10.8
	light.omni_attenuation = 1.2
	core_visual.add_child(light)
	# Erupting cinders are GPU-driven mesh points, no simulation nodes.
	var ember_shader := load("res://assets/mine_embers.gdshader")
	var ember_mat := ShaderMaterial.new()
	ember_mat.shader = ember_shader
	var ember_mesh := SphereMesh.new()
	ember_mesh.radius = .018
	ember_mesh.height = .036
	ember_mesh.radial_segments = 6
	ember_mesh.rings = 3
	ember_mesh.material = ember_mat
	var instance := MultiMeshInstance3D.new()
	instance.position = center
	var multi := MultiMesh.new()
	multi.transform_format = MultiMesh.TRANSFORM_3D
	multi.use_custom_data = true
	multi.mesh = ember_mesh
	multi.instance_count = 72
	multi.custom_aabb = AABB(Vector3(-4,-1.8,-4), Vector3(8,5.4,8))
	for i in range(multi.instance_count):
		var h := float(_hash(i,13,7) % 997) / 997.0
		var v := float(_hash(i+51,11,74) % 997) / 997.0
		var k := float(_hash(i+91,14,39) % 997) / 997.0
		multi.set_instance_transform(i, Transform3D.IDENTITY)
		multi.set_instance_custom_data(i, Color(h, v, k, 1))
	instance.multimesh = multi
	instance.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	core_visual.add_child(instance)
