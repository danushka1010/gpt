class_name PrehistoricGiant
extends Node3D
## Sculpted adult anatomy, a skinned hide wrap and procedural two-bone plant-and-lift gait.

const SCULPT := preload("res://character_assets/PrehistoricGiant.glb")
const DEFAULT := {
	"skin":"#b58063", "hair":"#3a271f", "eyes":"#79908a",
	"hairstyle":1, "beard":2, "accessory":0
}
const B_ONE := Vector3.DOWN
const UPPER_LEN := 1.73
const LOWER_LEN := 1.63
const FULL_LEG := UPPER_LEN + LOWER_LEN
const HIP_X := 0.755
const WALK_MPS := 5.15
const RUN_MPS := 8.6
var step_index := 0
var step_side := 0
var rig: Skeleton3D
var sculpt: Node3D
var _look: Dictionary = DEFAULT.duplicate()
var _bones: Dictionary = {}
var _materials: Dictionary = {}
var _appear_nodes: Dictionary = {"hairstyle":[null,null,null,null], "beard":[null,null,null,null], "accessory":[null,null,null,null]}
var _phase := 0.0
var _stride_speed := 0.0
var _phase_has_audio := false
var _breath := 0.0
var _body_rot := Quaternion.IDENTITY
var _body_pos := Vector3(0.0, 3.5, 0.0)
var _leg_bones: Array = []
var _arm_bones: Array = []

func _ready() -> void:
	sculpt = SCULPT.instantiate() as Node3D
	add_child(sculpt)
	_scan(sculpt)
	if not is_instance_valid(rig):
		push_error("Missing skeletal rig in the caveperson")
		return
	for index in range(rig.get_bone_count()):
		_bones[rig.get_bone_name(index)] = index
	for side in ["L", "R"]:
		_leg_bones.append([int(_bones["Thigh"+side]),int(_bones["Knee"+side]),int(_bones["Ankle"+side])])
		_arm_bones.append([int(_bones["Shoulder"+side]),int(_bones["Elbow"+side]),int(_bones["Wrist"+side])])
	_apply_selected()
	update_pose(0.0, 0.0, 0.0)

func _scan(node: Node) -> void:
	if node is Skeleton3D:
		rig = node as Skeleton3D
	elif node is MeshInstance3D:
		var mesh_node := node as MeshInstance3D
		var n := String(mesh_node.name)
		for prefix: String in ["Hair", "Beard", "Acc"]:
			if n.begins_with(prefix) and n.length() == prefix.length() + 1:
				var group: String = {"Hair":"hairstyle", "Beard":"beard", "Acc":"accessory"}[prefix]
				var idx := n.right(1).to_int()
				if idx > 0 and idx < 4:
					_appear_nodes[group][idx] = mesh_node
		for i in range(mesh_node.mesh.get_surface_count()):
			var original := mesh_node.mesh.surface_get_material(i) as StandardMaterial3D
			if original == null:
				continue
			original.vertex_color_use_as_albedo = true
			match original.resource_name:
				"EditableSkin": original.normal_scale = 0.17
				"EditableHair": original.normal_scale = 0.22
				"AnimalHide": original.normal_scale = 0.29
				"HideTear": original.normal_scale = 0.32
				"BastTwine": original.normal_scale = 0.35
			var channel: String = {"EditableSkin":"skin", "EditableHair":"hair", "EditableIris":"eyes"}.get(original.resource_name,"")
			if channel.is_empty():
				continue
			if not _materials.has(channel):
				_materials[channel] = original.duplicate()
			mesh_node.set_surface_override_material(i, _materials[channel] as Material)
		mesh_node.extra_cull_margin = 2.5
	for child in node.get_children():
		_scan(child)

func set_appearance(appearance: Dictionary) -> void:
	for channel: String in ["skin", "hair", "eyes"]:
		if appearance.has(channel):
			var value: Variant = appearance[channel]
			if value is Color:
				_look[channel] = value.to_html(false)
			else:
				var hex := String(value)
				if Color.html_is_valid(hex):
					_look[channel] = hex
	for channel: String in ["hairstyle", "beard", "accessory"]:
		if appearance.has(channel):
			_look[channel] = clampi(int(appearance[channel]), 0, 3)
	if is_instance_valid(sculpt):
		_apply_selected()

func _apply_selected() -> void:
	for channel: String in _materials:
		var mat := _materials[channel] as StandardMaterial3D
		mat.albedo_color = Color.html(String(_look[channel]))
	for channel: String in _appear_nodes:
		var selected := int(_look[channel])
		for i in range(1,4):
			var opt := _appear_nodes[channel][i] as Node3D
			if is_instance_valid(opt):
				opt.visible = selected == i

func _s(t: float) -> float:
	var q := clampf(t, 0.0, 1.0)
	return q * q * (3.0 - 2.0 * q)

func _apply_rotation(n: String, euler: Vector3) -> void:
	rig.set_bone_pose_rotation(int(_bones[n]), Quaternion.from_euler(euler))

func _ankle_goal(p: float, support: float, stride: float, moving: float, run: float, side: float) -> Vector4:
	var half_span := stride * support * 0.5
	var lift := 0.0
	var advance := half_span - stride * p
	var pitch := -0.126 * (1.0 - _s(p / 0.133)) + (0.247 + 0.226 * run) * _s((p - support + 0.147) / 0.147)
	if p > support:
		var q := clampf((p - support) / (1.0 - support), 0.0, 1.0)
		var h := sin(PI * q)
		advance = lerpf(-half_span, half_span, _s(q)) - stride * (1.0 - support) * q * (q - 1.0) * (2.0 * q - 1.0)
		lift = pow(h, 2.0) * (0.521 + 0.659 * run)
		pitch = (0.247 + 0.226 * run) * (1.0 - q) + (0.07 + 0.137 * run) * h - 0.126 * q * q
	pitch *= moving
	var sole := 0.221 * cos(pitch) + (0.914 if pitch >= 0.0 else -0.493) * sin(pitch)
	return Vector4((HIP_X + 0.084 - 0.037 * moving) * side, sole + moving * lift + 0.004, advance * moving, pitch)

func update_pose(delta: float, speed: float, gait_time: float) -> void:
	if not is_instance_valid(rig):
		return
	delta = clampf(delta, 0.0, 0.13)
	_stride_speed = lerpf(_stride_speed, clampf(absf(speed), 0.0, 10.0), 1.0 - exp(-17.0 * delta))
	var movement := _s(_stride_speed / 4.07)
	var run := _s((_stride_speed - WALK_MPS) / (RUN_MPS - WALK_MPS))
	var stride := lerpf(lerpf(2.69, 4.59, movement), 5.74, run)
	var support := lerpf(0.601, 0.398, run)
	var old := _phase
	_phase = fposmod(_phase + _stride_speed * delta / stride, 1.0)
	var half_before := int(floor(old * 2.0))
	var half_after := int(floor(_phase * 2.0))
	if _stride_speed > 1.2 and half_before != half_after:
		if _phase_has_audio:
			step_index += 1
			step_side = 1 if half_after == 0 else -1
		else:
			_phase_has_audio = true
	elif _stride_speed < 0.22:
		_phase_has_audio = false

	var t := gait_time if is_finite(gait_time) else _breath + delta
	_breath = t
	var cycle := _phase * TAU
	var breathing := sin(1.87 * t)
	var rock := cos(cycle - PI * support) * movement
	var bob := -cos(2.0 * (cycle - PI * (support - 0.52)))
	var aims := [
		_ankle_goal(fposmod(_phase + 0.5, 1.0), support, stride, movement, run, -1.0),
		_ankle_goal(_phase, support, stride, movement, run, 1.0)
	]
	var hips_y := 3.526 + movement * (lerpf(-0.135, 0.014, run) + bob * lerpf(0.058, 0.213, run))
	# Place pelvis below its maximal reachable height whenever a planted foot calls for it.
	for i in range(2):
		var f := fposmod(_phase + (0.5 if i == 0 else 0.0), 1.0)
		if f <= support:
			var aim: Vector4 = aims[i]
			hips_y = minf(hips_y, aim.y + sqrt(maxf(0.2, (FULL_LEG - 0.024) * (FULL_LEG - 0.024) - pow(absf(aim.z) + 0.083 * movement, 2.0))))
	_body_pos = Vector3(-0.091 * rock + .028 * sin(t * .71) * (1.0 - movement), hips_y, 0.0)
	var body_euler := Vector3(0.0, 0.094 * cos(cycle) * movement, -0.028 * rock)
	_body_rot = Quaternion.from_euler(body_euler)
	rig.set_bone_pose_position(int(_bones["Hips"]), _body_pos)
	rig.set_bone_pose_rotation(int(_bones["Hips"]), _body_rot)
	_apply_rotation("Abdomen", Vector3(lerpf(0.005, 0.117, run) + 0.023 * movement, -0.028 * cos(cycle) * movement, 0.019 * rock))
	_apply_rotation("Chest", Vector3(0.009 + 0.009 * breathing + 0.027 * movement + 0.101 * run, -0.179 * cos(cycle - 0.16) * movement + 0.031 * sin(t * 0.76) * (1.0 - movement), 0.018 * rock + 0.013 * sin(t * 1.31)))
	rig.set_bone_pose_scale(int(_bones["Chest"]), Vector3(1.0 + 0.009 * breathing, 1.0 + 0.004 * breathing, 1.0 + 0.012 * breathing))
	_apply_rotation("Head", Vector3(0.023 * sin(t * 1.38) - 0.031 * movement - 0.152 * run, 0.064 * cos(cycle - 0.21) * movement + 0.083 * sin(t * 0.643) * (1.0 - movement), 0.01 * sin(t * 1.29) - 0.014 * rock))
	var blink := absf(fposmod(t + 1.1, 4.136) - 2.068)
	var open := 0.043 + 0.957 * _s((blink - 0.01) / 0.097)
	rig.set_bone_pose_scale(int(_bones["BlinkL"]), Vector3(1.0, open, 1.0))
	rig.set_bone_pose_scale(int(_bones["BlinkR"]), Vector3(1.0, open, 1.0))

	for i in range(2):
		var side := -1.0 if i == 0 else 1.0
		var swing := cos(cycle-0.144) * side * movement
		var arm: Array = _arm_bones[i]
		rig.set_bone_pose_rotation(arm[0], Quaternion.from_euler(Vector3(0.015 + swing * (0.42 + 0.29 * run) + 0.015 * breathing, side * (0.054 + 0.041 * movement), -side * (0.351 - 0.026 * movement - 0.046 * run))))
		rig.set_bone_pose_rotation(arm[1], Quaternion.from_euler(Vector3(-0.108 - 0.146 * movement - 0.551 * run + 0.157 * swing, -side * (0.048 + 0.119 * movement), -side * (0.148 - 0.059 * run))))
		rig.set_bone_pose_rotation(arm[2], Quaternion.from_euler(Vector3(0.03 + 0.179 * swing, side * 0.12, 0.011 * sin(t * 1.44))))
		_solve_leg(i, aims[i], side, movement)

func _solve_leg(i: int, atm: Vector4, side: float, movement: float) -> void:
	var leg: Array = _leg_bones[i]
	var target := Vector3(atm.x, atm.y, atm.z)
	var dest := _body_rot.inverse() * (target - _body_pos) - Vector3(HIP_X * side, 0.0, 0.0)
	var length := clampf(dest.length(), 0.697, FULL_LEG - .0006)
	var axis := dest.normalized()
	var p := Vector3(side * 0.115, 0.0, 1.0)
	var knee_out := (p - axis * axis.dot(p)).normalized()
	var h := (UPPER_LEN * UPPER_LEN - LOWER_LEN * LOWER_LEN + length * length) / (2.0 * length)
	var knee := h * axis + sqrt(maxf(0.0, UPPER_LEN * UPPER_LEN - h * h)) * knee_out
	var qr := Quaternion(B_ONE, knee.normalized())
	var qs := Quaternion(B_ONE, (qr.inverse() * (axis * length - knee)).normalized())
	var want := Quaternion.from_euler(Vector3(atm.w, side * lerpf(0.169, 0.082, movement), 0.0))
	var qf := (_body_rot * qr * qs).inverse() * want
	rig.set_bone_pose_rotation(leg[0], qr)
	rig.set_bone_pose_rotation(leg[1], qs)
	rig.set_bone_pose_rotation(leg[2], qf)
