extends Node3D

const GRID := 84.0
const ROAD := 22.0
const CITY_RANGE := 5

var rng := RandomNumberGenerator.new()
var player: CharacterBody3D
var player_body: MeshInstance3D
var player_material: StandardMaterial3D
var player_body_mesh: BoxMesh
var player_cabin: MeshInstance3D
var player_cabin_mesh: BoxMesh
var camera_arm: SpringArm3D
var hud: Label
var checkpoint_marker: MeshInstance3D
var checkpoints: Array[Vector3] = [
	Vector3(0, 0.25, -168), Vector3(168, 0.25, -168),
	Vector3(168, 0.25, 168), Vector3(-168, 0.25, 168),
	Vector3(-168, 0.25, -168)
]
var checkpoint_index := 0
var tour_complete := false
var speed := 0.0
var vehicle_index := 0
var camera_far := true
var previous_g := false
var previous_r := false
var previous_c := false
var traffic: Array[Dictionary] = []
var vehicle_names := ["SUPRA STREET", "BAVARIA M", "SILVIA S15", "ROTARY RX", "V8 STREET", "CITY HATCH", "SKYLINE GT-R", "SPORT SUV"]
var vehicle_body_sizes := [Vector3(2.0, 0.62, 4.0), Vector3(2.05, 0.66, 4.45), Vector3(1.95, 0.58, 4.15), Vector3(1.98, 0.60, 4.05), Vector3(2.12, 0.72, 4.55), Vector3(1.86, 0.66, 3.55), Vector3(2.02, 0.64, 4.35), Vector3(2.18, 0.88, 4.35)]
var vehicle_cabin_sizes := [Vector3(1.58, 0.66, 1.95), Vector3(1.62, 0.72, 2.15), Vector3(1.52, 0.62, 1.82), Vector3(1.58, 0.62, 1.9), Vector3(1.68, 0.78, 2.05), Vector3(1.5, 0.66, 1.72), Vector3(1.58, 0.68, 2.0), Vector3(1.72, 0.88, 2.12)]
var vehicle_colors := [
	Color("#16b8f5"), Color("#e6e9ef"), Color("#d84b58"),
	Color("#b0d64c"), Color("#e6a23c")
]

func _ready() -> void:
	rng.seed = 24819
	_build_environment()
	_build_city()
	_build_player()
	_build_route_marker()
	_build_traffic()
	_build_hud()

func _build_environment() -> void:
	var world := WorldEnvironment.new()
	var environment := Environment.new()
	environment.background_mode = Environment.BG_SKY
	var sky := Sky.new()
	var sky_material := ProceduralSkyMaterial.new()
	sky_material.sky_top_color = Color("#071426")
	sky_material.sky_horizon_color = Color("#35516b")
	sky_material.ground_bottom_color = Color("#101b27")
	sky_material.ground_horizon_color = Color("#27394b")
	sky.sky_material = sky_material
	environment.sky = sky
	environment.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	environment.ambient_light_color = Color("#7895b6")
	environment.ambient_light_energy = 0.55
	environment.tonemap_mode = Environment.TONE_MAPPER_FILMIC
	world.environment = environment
	add_child(world)

	var sun := DirectionalLight3D.new()
	sun.rotation_degrees = Vector3(-48, -32, 0)
	sun.light_color = Color("#b7d5ff")
	sun.light_energy = 0.48
	sun.shadow_enabled = true
	add_child(sun)

func _material(color: Color, glow := false) -> StandardMaterial3D:
	var material := StandardMaterial3D.new()
	material.albedo_color = color
	material.roughness = 0.82
	if glow:
		material.emission_enabled = true
		material.emission = color
		material.emission_energy_multiplier = 1.4
	return material

func _add_box(parent: Node3D, size: Vector3, pos: Vector3, color: Color, collision := false) -> MeshInstance3D:
	var host: Node3D = parent
	if collision:
		var body := StaticBody3D.new()
		parent.add_child(body)
		body.position = pos
		host = body
	var mesh_instance := MeshInstance3D.new()
	var mesh := BoxMesh.new()
	mesh.size = size
	mesh_instance.mesh = mesh
	mesh_instance.material_override = _material(color)
	host.add_child(mesh_instance)
	if not collision:
		mesh_instance.position = pos
	if collision:
		var shape := CollisionShape3D.new()
		var box_shape := BoxShape3D.new()
		box_shape.size = size
		shape.shape = box_shape
		host.add_child(shape)
	return mesh_instance

func _build_city() -> void:
	var ground := StaticBody3D.new()
	add_child(ground)
	var ground_mesh := MeshInstance3D.new()
	var ground_box := BoxMesh.new()
	ground_box.size = Vector3(1100, 1, 1100)
	ground_mesh.mesh = ground_box
	ground_mesh.material_override = _material(Color("#182631"))
	ground.position.y = -0.65
	ground.add_child(ground_mesh)
	var ground_shape := CollisionShape3D.new()
	var ground_box_shape := BoxShape3D.new()
	ground_box_shape.size = ground_box.size
	ground_shape.shape = ground_box_shape
	ground.add_child(ground_shape)

	for i in range(-CITY_RANGE, CITY_RANGE + 1):
		var lane := float(i) * GRID
		_add_box(self, Vector3(1100, 0.12, ROAD), Vector3(0, 0.015, lane), Color("#303b48"))
		_add_box(self, Vector3(ROAD, 0.12, 1100), Vector3(lane, 0.02, 0), Color("#303b48"))
		for mark in range(-45, 46):
			if mark % 4 == 0:
				_add_box(self, Vector3(8, 0.035, 0.22), Vector3(float(mark) * 12.0, 0.10, lane), Color("#d4d9d8"))
				_add_box(self, Vector3(0.22, 0.035, 8), Vector3(lane, 0.11, float(mark) * 12.0), Color("#d4d9d8"))

	for x_index in range(-CITY_RANGE, CITY_RANGE):
		for z_index in range(-CITY_RANGE, CITY_RANGE):
			var center_x := (float(x_index) + 0.5) * GRID
			var center_z := (float(z_index) + 0.5) * GRID
			var count := rng.randi_range(1, 2)
			for building_index in range(count):
				var width := rng.randf_range(13.0, 24.0)
				var depth := rng.randf_range(13.0, 24.0)
				var height := rng.randf_range(12.0, 62.0)
				var offset_x := rng.randf_range(-15.0, 15.0)
				var offset_z := rng.randf_range(-15.0, 15.0)
				var color := Color.from_hsv(rng.randf_range(0.54, 0.62), rng.randf_range(0.12, 0.30), rng.randf_range(0.22, 0.48))
				_add_box(self, Vector3(width, height, depth), Vector3(center_x + offset_x, height * 0.5, center_z + offset_z), color, true)
				_add_windows(center_x + offset_x, center_z + offset_z, width, depth, height)

	_add_street_lights()

func _add_windows(x: float, z: float, width: float, depth: float, height: float) -> void:
	var rows := mini(int(height / 12.0), 4)
	for row in range(rows):
		var window_color := Color("#6a9ab8") if rng.randf() > 0.25 else Color("#e4bd70")
		var wy := 3.2 + float(row) * 9.0
		_add_box(self, Vector3(width * 0.68, 0.24, 0.08), Vector3(x, wy, z - depth * 0.5 - 0.06), window_color)
		_add_box(self, Vector3(0.08, 0.24, depth * 0.68), Vector3(x + width * 0.5 + 0.06, wy, z), window_color)

func _add_street_lights() -> void:
	for i in range(-CITY_RANGE, CITY_RANGE + 1, 2):
		for j in range(-CITY_RANGE, CITY_RANGE + 1, 2):
			var px := float(i) * GRID + ROAD * 0.72
			var pz := float(j) * GRID + ROAD * 0.72
			_add_box(self, Vector3(0.24, 7.5, 0.24), Vector3(px, 3.75, pz), Color("#596b7d"))
			_add_box(self, Vector3(1.7, 0.18, 0.22), Vector3(px - 0.65, 7.35, pz), Color("#e8c879"))
			var lamp := OmniLight3D.new()
			lamp.position = Vector3(px - 0.65, 7.0, pz)
			lamp.light_color = Color("#ffc978")
			lamp.light_energy = 0.55
			lamp.omni_range = 11.0
			lamp.shadow_enabled = false
			add_child(lamp)

func _build_player() -> void:
	player = CharacterBody3D.new()
	player.name = "PlayerCar"
	player.position = Vector3(0, 0.9, 8)
	add_child(player)
	var collision := CollisionShape3D.new()
	var shape := BoxShape3D.new()
	shape.size = Vector3(2.1, 1.0, 4.2)
	collision.shape = shape
	collision.position.y = 0.25
	player.add_child(collision)

	player_material = _material(vehicle_colors[vehicle_index])
	player_body = MeshInstance3D.new()
	player_body_mesh = BoxMesh.new()
	player_body_mesh.size = vehicle_body_sizes[vehicle_index]
	player_body.mesh = player_body_mesh
	player_body.material_override = player_material
	player_body.position.y = 0.22
	player.add_child(player_body)

	player_cabin = MeshInstance3D.new()
	player_cabin_mesh = BoxMesh.new()
	player_cabin_mesh.size = vehicle_cabin_sizes[vehicle_index]
	player_cabin.mesh = player_cabin_mesh
	player_cabin.material_override = _material(Color("#132a3c"))
	player_cabin.position = Vector3(0, 0.22 + vehicle_body_sizes[vehicle_index].y * 0.5 + vehicle_cabin_sizes[vehicle_index].y * 0.5 - 0.08, -0.12)
	player.add_child(player_cabin)

	for side in [-1.0, 1.0]:
		for axle in [-1.25, 1.25]:
			var wheel := MeshInstance3D.new()
			var wheel_mesh := CylinderMesh.new()
			wheel_mesh.top_radius = 0.42
			wheel_mesh.bottom_radius = 0.42
			wheel_mesh.height = 0.28
			wheel.mesh = wheel_mesh
			wheel.material_override = _material(Color("#080b10"))
			wheel.rotation_degrees.z = 90
			wheel.position = Vector3(side * 1.04, -0.08, axle)
			player.add_child(wheel)

	for side in [-0.72, 0.72]:
		var headlight := SpotLight3D.new()
		headlight.position = Vector3(side, 0.42, -1.92)
		headlight.light_color = Color("#d9efff")
		headlight.light_energy = 2.2
		headlight.spot_range = 42.0
		headlight.spot_angle = 34.0
		headlight.shadow_enabled = false
		player.add_child(headlight)

	var arm := SpringArm3D.new()
	arm.position = Vector3(0, 3.1, 1.3)
	arm.spring_length = 10.0
	arm.margin = 0.2
	player.add_child(arm)
	camera_arm = arm
	var camera := Camera3D.new()
	camera.position = Vector3.ZERO
	camera.rotation_degrees.x = -12
	arm.add_child(camera)
	camera.current = true

func _build_route_marker() -> void:
	checkpoint_marker = MeshInstance3D.new()
	var ring := CylinderMesh.new()
	ring.top_radius = 4.0
	ring.bottom_radius = 4.0
	ring.height = 0.24
	checkpoint_marker.mesh = ring
	checkpoint_marker.material_override = _material(Color("#25c9ff"), true)
	add_child(checkpoint_marker)
	_update_checkpoint_marker()

func _update_checkpoint_marker() -> void:
	if checkpoint_marker and checkpoint_index < checkpoints.size():
		checkpoint_marker.position = checkpoints[checkpoint_index]

func _build_traffic() -> void:
	for i in range(8):
		var traffic_car := Node3D.new()
		add_child(traffic_car)
		var color: Color = [Color("#d54e58"), Color("#e3e7ed"), Color("#d5a34d"), Color("#6d8ca7")][i % 4]
		_add_box(traffic_car, Vector3(1.8, 0.55, 3.6), Vector3(0, 0.5, 0), color)
		_add_box(traffic_car, Vector3(1.4, 0.45, 1.6), Vector3(0, 0.98, -0.1), Color("#182b3a"))
		traffic_car.position = Vector3(-9.0 + float(i) * 2.5, 0.0, -320.0 + float(i) * 80.0)
		traffic.append({"node": traffic_car, "speed": 9.0 + float(i % 3) * 2.0})

func _build_hud() -> void:
	var layer := CanvasLayer.new()
	add_child(layer)
	hud = Label.new()
	hud.position = Vector2(24, 22)
	hud.add_theme_font_size_override("font_size", 22)
	hud.add_theme_color_override("font_color", Color("#eaf5ff"))
	hud.add_theme_color_override("font_shadow_color", Color("#020711"))
	hud.add_theme_constant_override("shadow_offset_x", 2)
	hud.add_theme_constant_override("shadow_offset_y", 2)
	hud.text = "FRANKFURT LIFE"
	layer.add_child(hud)

	var controls := Label.new()
	controls.position = Vector2(24, 130)
	controls.add_theme_font_size_override("font_size", 15)
	controls.add_theme_color_override("font_color", Color("#b5c9dd"))
	controls.text = "WASD / Pfeile  Fahren und Lenken\nLEERTASTE  Handbremse / Drift\nG  Fahrzeug wechseln   C  Kamera\nR  Fahrzeug zurücksetzen\nFahre zu den blauen Checkpoints"
	layer.add_child(controls)

func _physics_process(delta: float) -> void:
	if not is_instance_valid(player):
		return
	var forward_input := (1.0 if Input.is_key_pressed(KEY_W) or Input.is_key_pressed(KEY_UP) else 0.0)
	var reverse_input := (1.0 if Input.is_key_pressed(KEY_S) or Input.is_key_pressed(KEY_DOWN) else 0.0)
	var steer := (1.0 if Input.is_key_pressed(KEY_D) or Input.is_key_pressed(KEY_RIGHT) else 0.0) - (1.0 if Input.is_key_pressed(KEY_A) or Input.is_key_pressed(KEY_LEFT) else 0.0)
	var handbrake := Input.is_key_pressed(KEY_SPACE)

	if forward_input > 0.0:
		speed = move_toward(speed, 43.0, 25.0 * delta)
	elif reverse_input > 0.0:
		speed = move_toward(speed, -12.0, 31.0 * delta)
	else:
		speed = move_toward(speed, 0.0, (12.0 if handbrake else 5.0) * delta)

	var grip_factor := 1.45 if handbrake else 1.0
	var steering_strength: float = clampf(absf(speed) / 8.0, 0.0, 1.0)
	if abs(speed) > 0.5:
		player.rotate_y(-steer * 1.55 * grip_factor * steering_strength * delta * (1.0 if speed >= 0.0 else -1.0))

	var forward := -player.global_transform.basis.z
	var desired_velocity := forward * speed
	var horizontal_velocity := Vector3(player.velocity.x, 0.0, player.velocity.z)
	var grip := 2.4 if handbrake else 11.0
	horizontal_velocity = horizontal_velocity.lerp(desired_velocity, clamp(grip * delta, 0.0, 1.0))
	player.velocity.x = horizontal_velocity.x
	player.velocity.z = horizontal_velocity.z
	player.velocity.y -= 25.0 * delta
	player.move_and_slide()

	if player.global_position.y < -5.0:
		_reset_car()

func _process(delta: float) -> void:
	if Input.is_key_pressed(KEY_G) and not previous_g:
		_cycle_vehicle()
	previous_g = Input.is_key_pressed(KEY_G)
	if Input.is_key_pressed(KEY_R) and not previous_r:
		_reset_car()
	previous_r = Input.is_key_pressed(KEY_R)
	if Input.is_key_pressed(KEY_C) and not previous_c:
		camera_far = not camera_far
		camera_arm.spring_length = 10.0 if camera_far else 5.8
		camera_arm.position.y = 3.1 if camera_far else 2.2
	previous_c = Input.is_key_pressed(KEY_C)

	for item in traffic:
		var traffic_node: Node3D = item["node"]
		traffic_node.position.z += float(item["speed"]) * delta
		if traffic_node.position.z > 360.0:
			traffic_node.position.z = -360.0

	if not tour_complete and checkpoint_index < checkpoints.size():
		if Vector2(player.global_position.x, player.global_position.z).distance_to(Vector2(checkpoints[checkpoint_index].x, checkpoints[checkpoint_index].z)) < 9.0:
			checkpoint_index += 1
			if checkpoint_index >= checkpoints.size():
				tour_complete = true
			else:
				_update_checkpoint_marker()
	if hud:
		var mission_text := "TOUR ABGESCHLOSSEN" if tour_complete else "CHECKPOINT %d / %d" % [checkpoint_index, checkpoints.size()]
		hud.text = "FRANKFURT LIFE   |   %s   |   %d KM/H\n%s\n%s" % [
			vehicle_names[vehicle_index], int(abs(speed) * 3.6), mission_text,
			"DRIFT" if Input.is_key_pressed(KEY_SPACE) and abs(speed) > 8.0 else "CITY DRIVE"
		]

func _cycle_vehicle() -> void:
	vehicle_index = (vehicle_index + 1) % vehicle_names.size()
	player_material.albedo_color = vehicle_colors[vehicle_index]
	player_body_mesh.size = vehicle_body_sizes[vehicle_index]
	player_cabin_mesh.size = vehicle_cabin_sizes[vehicle_index]
	player_cabin.position.y = 0.22 + vehicle_body_sizes[vehicle_index].y * 0.5 + vehicle_cabin_sizes[vehicle_index].y * 0.5 - 0.08
	player_cabin.position.z = -0.12
	if hud:
		hud.text = "FRANKFURT LIFE   |   %s" % vehicle_names[vehicle_index]

func _reset_car() -> void:
	player.global_position = Vector3(0, 0.9, 8)
	player.rotation = Vector3.ZERO
	player.velocity = Vector3.ZERO
	speed = 0.0
