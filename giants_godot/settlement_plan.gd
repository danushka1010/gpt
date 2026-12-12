extends RefCounted
## Maps the trails, settlements and flat clearings from a private random stream.
## Order is part of the network protocol. Never depend on chunk load order.
## The first trail always leads from the cave through two villages to a town.
const SITES := [
	# name, rough centre, wander radius X/Z, trail from, urban
	["Сосновка",  Vector2(   0,  75), Vector2( 6, 5), -1, false],
	["Заречье",   Vector2(  12, 166), Vector2(24,12),  0, false],
	["Кедровск",  Vector2(   0, 284), Vector2(38,23),  1, true],
	["Ключи",     Vector2( 122,  57), Vector2(22,22),  0, false],
	["Липки",     Vector2(-131,  32), Vector2(20,22),  0, false],
	["Ольховка",  Vector2( 161, 170), Vector2(21,27),  3, false],
	["Борки",     Vector2(-155, 162), Vector2(26,28),  4, false],
	["Рассвет",   Vector2( 254, 258), Vector2(27,25),  5, true],
	["Луговск",   Vector2(-246, 263), Vector2(28,25),  6, true],
	["Выселки",   Vector2( 107, 337), Vector2(28,15),  2, false],
	["Поляны",    Vector2(-110, 335), Vector2(26,16),  2, false],
	["Ивняки",    Vector2( 221, -44), Vector2(27,24),  3, false],
	["Лесное",    Vector2(-226, -63), Vector2(36,24),  4, false],
	["Ветрово",   Vector2(  65,-124), Vector2(26,29), 11, false],
	["Осинки",    Vector2( -75,-119), Vector2(30,31), 12, false],
	["Беловодск", Vector2( 193,-226), Vector2(38,29), 11, true],
	["Рябинск",   Vector2(-193,-222), Vector2(40,28), 12, true],
]
const SITE_STRIDE := 128

static func generate(world_seed:int) -> Array[Dictionary]:
	var plan:Array[Dictionary]=[]
	var rng:=RandomNumberGenerator.new()
	rng.seed=world_seed ^ 0x5A915ABC
	for slot in SITES:
		var spread:Vector2=slot[2]
		var urban:bool=slot[4]
		var bounds:=Vector2(45,45) if urban else Vector2(27,33)
		var center:Vector2=slot[1]
		var best_gap:=-1.
		# Keep some wild ground between settlements, even at the extreme
		# edge of their random wander. A finite search is seed-stable.
		for sample in 16:
			var p:Vector2=slot[1]+Vector2(rng.randf_range(-spread.x,spread.x),rng.randf_range(-spread.y,spread.y))
			var gap:=INF
			for other in plan:
				var delta:Vector2=(p-other.center).abs()-(bounds+other.area.size)*.5
				gap=minf(gap,delta.max(Vector2.ZERO).length())
			if gap>best_gap:
				center=p
				best_gap=gap
			if gap>=33.:break
		var count:=8 if urban else (3 if plan.is_empty() else rng.randi_range(3,5))
		plan.append({
			"id":plan.size(), "area":Rect2(center-bounds*.5,bounds),
			"kind":"city" if urban else "village", "name":slot[0], "center":center,
			"parent":slot[3], "houses":count,
			"residents":18 if urban else count*2, "variation":rng.randi_range(0,9999999)
		})
	return plan
