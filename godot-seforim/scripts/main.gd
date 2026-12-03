## "מסע הספרים" desktop edition – vertical slice: Riga & Otwock.
## The level is built in code so it stays readable and easy to change:
## snowy terrain (FastNoiseLite heights, HeightMapShape3D collision), a small town with
## warm windows and chimney smoke, a steam train, falling snow, volumetric fog,
## books to collect and labelled crates to push onto the train in volume order.
##
## Optional plugins (install from the AssetLib tab on your computer):
##   Terrain3D, EffekseerForGodot4 – see README.md for how they will be wired in.
extends Node3D

const SIZE := 160.0            # terrain size in metres
const RES := 128               # heightmap resolution (cells per side)
const TOWN := Vector3(0, 0, 0)
const TRAIN_Z := 26.0

var lang := "he"
var noise := FastNoiseLite.new()
var heights := PackedFloat32Array()
var player: CharacterBody3D
var hud: CanvasLayer
var books_left := 5
var books_total := 5
var next_volume := 0
var crates: Array[RigidBody3D] = []
var wagon_zone: Area3D
var state := "intro"          # intro | playing | fact | done
var start_time := 0.0
var snow: GPUParticles3D
var font_regular: FontVariation
var font_bold: FontVariation
var blocked: Array = []      # [Vector3 centre, radius] of houses etc. – keeps items out of them


func _ready() -> void:
	randomize()
	_setup_input()
	_setup_fonts()
	_build_environment()
	_build_terrain()
	_build_town()
	_build_train()
	_build_forest()
	_spawn_player()
	_spawn_books()
	_spawn_crates()
	_build_snow()
	_build_hud()
	_show_intro()
	# automated smoke test: godot --path . -- --capture=/some/dir
	for arg in OS.get_cmdline_user_args():
		if arg.begins_with("--capture="):
			var cap := Node.new()
			cap.set_script(load("res://scripts/dev_capture.gd"))
			cap.out_dir = arg.trim_prefix("--capture=")
			add_child(cap)


# ------------------------------------------------------------------ setup
func _setup_input() -> void:
	var keys := {
		"move_forward": [KEY_W, KEY_UP], "move_back": [KEY_S, KEY_DOWN],
		"move_left": [KEY_A, KEY_LEFT], "move_right": [KEY_D, KEY_RIGHT],
		"jump": [KEY_SPACE], "run": [KEY_SHIFT], "cam_left": [KEY_Q], "cam_right": [KEY_E],
		"confirm": [KEY_ENTER, KEY_KP_ENTER], "toggle_lang": [KEY_L],
	}
	for action in keys:
		if not InputMap.has_action(action):
			InputMap.add_action(action)
		for k in keys[action]:
			var ev := InputEventKey.new()
			ev.physical_keycode = k
			InputMap.action_add_event(action, ev)
	# gamepad
	_add_joy("jump", JOY_BUTTON_A)
	_add_joy("confirm", JOY_BUTTON_A)
	_add_joy("run", JOY_BUTTON_RIGHT_SHOULDER)
	_add_axis("move_left", JOY_AXIS_LEFT_X, -1.0)
	_add_axis("move_right", JOY_AXIS_LEFT_X, 1.0)
	_add_axis("move_forward", JOY_AXIS_LEFT_Y, -1.0)
	_add_axis("move_back", JOY_AXIS_LEFT_Y, 1.0)
	_add_axis("cam_left", JOY_AXIS_RIGHT_X, -1.0)
	_add_axis("cam_right", JOY_AXIS_RIGHT_X, 1.0)


func _add_joy(action: String, button: JoyButton) -> void:
	var ev := InputEventJoypadButton.new()
	ev.button_index = button
	InputMap.action_add_event(action, ev)


func _add_axis(action: String, axis: JoyAxis, value: float) -> void:
	var ev := InputEventJoypadMotion.new()
	ev.axis = axis
	ev.axis_value = value
	InputMap.action_add_event(action, ev)


func _setup_fonts() -> void:
	# Heebo (OFL) carries the Hebrew glyphs; Latin falls back to Heebo latin.
	var he_r: FontFile = load("res://assets/fonts/heebo-hebrew-400-normal.woff2")
	var la_r: FontFile = load("res://assets/fonts/heebo-latin-400-normal.woff2")
	var he_b: FontFile = load("res://assets/fonts/heebo-hebrew-800-normal.woff2")
	var la_b: FontFile = load("res://assets/fonts/heebo-latin-800-normal.woff2")
	he_r.fallbacks = [la_r]
	he_b.fallbacks = [la_b]
	font_regular = FontVariation.new()
	font_regular.base_font = he_r
	font_bold = FontVariation.new()
	font_bold.base_font = he_b


func _build_environment() -> void:
	var env := Environment.new()
	var sky_mat := ProceduralSkyMaterial.new()
	sky_mat.sky_top_color = Color(0.36, 0.48, 0.68)
	sky_mat.sky_horizon_color = Color(0.86, 0.80, 0.78)
	sky_mat.ground_horizon_color = Color(0.86, 0.80, 0.78)
	sky_mat.ground_bottom_color = Color(0.55, 0.58, 0.64)
	sky_mat.sun_angle_max = 20.0
	sky_mat.sun_curve = 0.08
	var sky := Sky.new()
	sky.sky_material = sky_mat
	env.background_mode = Environment.BG_SKY
	env.sky = sky
	env.ambient_light_source = Environment.AMBIENT_SOURCE_SKY
	env.ambient_light_energy = 0.9
	env.tonemap_mode = Environment.TONE_MAPPER_FILMIC
	env.tonemap_exposure = 1.0
	env.ssao_enabled = true
	env.ssao_intensity = 1.4
	env.glow_enabled = true
	env.glow_intensity = 0.6
	env.glow_bloom = 0.08
	env.glow_hdr_threshold = 1.1
	env.volumetric_fog_enabled = true
	env.volumetric_fog_density = 0.012
	env.volumetric_fog_albedo = Color(0.86, 0.9, 1.0)
	env.volumetric_fog_emission = Color(0.12, 0.14, 0.18)
	env.volumetric_fog_emission_energy = 0.6
	env.volumetric_fog_length = 120.0
	env.adjustment_enabled = true
	env.adjustment_saturation = 1.08
	var we := WorldEnvironment.new()
	we.environment = env
	add_child(we)

	# low winter sun, warm against the cold sky
	var sun := DirectionalLight3D.new()
	sun.light_color = Color(1.0, 0.86, 0.7)
	sun.light_energy = 1.6
	sun.rotation_degrees = Vector3(-22, -35, 0)
	sun.shadow_enabled = true
	sun.directional_shadow_max_distance = 120.0
	sun.light_volumetric_fog_energy = 1.5
	add_child(sun)


# ------------------------------------------------------------------ terrain
func height_at(x: float, z: float) -> float:
	var h := (noise.get_noise_2d(x, z) * 0.5 + 0.5) * 6.0
	var d := Vector2(x, z).length()
	# flat town in the middle, hills rising towards the edge
	var town := 1.0 - smoothstep(26.0, 44.0, d)
	h = lerp(h, 0.6, town)
	h += smoothstep(55.0, 78.0, max(abs(x), abs(z))) * 14.0
	return h


func _build_terrain() -> void:
	noise.seed = randi()
	noise.frequency = 0.018
	noise.fractal_octaves = 4
	var n := RES + 1
	var step := SIZE / RES
	heights.resize(n * n)
	for j in n:
		for i in n:
			heights[j * n + i] = height_at(-SIZE / 2 + i * step, -SIZE / 2 + j * step)

	# render mesh with a snow shader
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	for j in RES:
		for i in RES:
			var p := []
			for c in [[i, j], [i + 1, j], [i, j + 1], [i + 1, j + 1]]:
				p.append(Vector3(-SIZE / 2 + c[0] * step, heights[c[1] * n + c[0]], -SIZE / 2 + c[1] * step))
			for v in [p[0], p[1], p[2], p[1], p[3], p[2]]:
				st.set_uv(Vector2(v.x, v.z) * 0.25)
				st.add_vertex(v)
	st.generate_normals()
	var mesh := MeshInstance3D.new()
	mesh.mesh = st.commit()
	mesh.material_override = _snow_material()
	add_child(mesh)

	# collision
	var body := StaticBody3D.new()
	var shape := CollisionShape3D.new()
	var hm := HeightMapShape3D.new()
	hm.map_width = n
	hm.map_depth = n
	hm.map_data = heights
	shape.shape = hm
	shape.scale = Vector3(step, 1, step)
	body.add_child(shape)
	add_child(body)

	# lets falling snow settle on the ground
	var hf := GPUParticlesCollisionHeightField3D.new()
	hf.size = Vector3(SIZE, 40, SIZE)
	hf.position.y = 10
	hf.resolution = GPUParticlesCollisionHeightField3D.RESOLUTION_512
	add_child(hf)


func _snow_material() -> ShaderMaterial:
	var sh := Shader.new()
	sh.code = """
shader_type spatial;
uniform vec3 snow_color : source_color = vec3(0.93, 0.95, 1.0);
uniform vec3 shade_color : source_color = vec3(0.70, 0.78, 0.92);
uniform vec3 rock_color : source_color = vec3(0.42, 0.42, 0.46);
varying vec3 world_n;
varying vec3 world_p;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
void vertex() {
	world_n = (MODEL_MATRIX * vec4(NORMAL, 0.0)).xyz;
	world_p = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
}
void fragment() {
	float up = clamp(normalize(world_n).y, 0.0, 1.0);
	float rock = smoothstep(0.80, 0.66, up);
	vec3 base = mix(shade_color, snow_color, smoothstep(0.6, 1.0, up));
	ALBEDO = mix(base, rock_color, rock);
	ROUGHNESS = mix(0.55, 0.95, rock);
	// sparkles: tiny bright flecks that catch the light from some angles
	vec2 cell = floor(world_p.xz * 18.0);
	float s = step(0.985, hash(cell)) * (1.0 - rock);
	float view = pow(clamp(dot(normalize(VIEW), normalize(NORMAL)), 0.0, 1.0), 6.0);
	EMISSION = vec3(s * view * 2.5);
	SPECULAR = 0.6;
}
"""
	var m := ShaderMaterial.new()
	m.shader = sh
	return m


# ------------------------------------------------------------------ town
func _mat(color: Color, rough := 0.85, emission := Color.BLACK, energy := 0.0) -> StandardMaterial3D:
	var m := StandardMaterial3D.new()
	m.albedo_color = color
	m.roughness = rough
	if energy > 0.0:
		m.emission_enabled = true
		m.emission = emission
		m.emission_energy_multiplier = energy
	return m


func _box(size: Vector3, pos: Vector3, mat: Material, parent: Node3D = self, collide := true) -> MeshInstance3D:
	var mi := MeshInstance3D.new()
	var bm := BoxMesh.new()
	bm.size = size
	mi.mesh = bm
	mi.material_override = mat
	mi.position = pos
	parent.add_child(mi)
	if collide:
		var sb := StaticBody3D.new()
		var cs := CollisionShape3D.new()
		var bs := BoxShape3D.new()
		bs.size = size
		cs.shape = bs
		sb.add_child(cs)
		mi.add_child(sb)
	return mi


func _house(pos: Vector3, size: Vector3, wall: Color, roof: Color, rot := 0.0, is_library := false) -> void:
	blocked.append([pos, max(size.x, size.z) * 0.75 + 2.0])
	var h := Node3D.new()
	h.position = pos
	h.rotation.y = rot
	add_child(h)
	var ground := height_at(pos.x, pos.z)
	h.position.y = ground - 0.2
	_box(size, Vector3(0, size.y / 2, 0), _mat(wall), h)
	# pitched roof with snow on top
	var roof_mi := MeshInstance3D.new()
	var pm := PrismMesh.new()
	pm.size = Vector3(size.x + 0.8, size.y * 0.7, size.z + 0.8)
	roof_mi.mesh = pm
	roof_mi.material_override = _mat(roof)
	roof_mi.position.y = size.y + size.y * 0.35
	h.add_child(roof_mi)
	var snow_roof := MeshInstance3D.new()
	var sp := PrismMesh.new()
	sp.size = Vector3(size.x + 0.9, size.y * 0.25, size.z + 0.9)
	snow_roof.mesh = sp
	snow_roof.material_override = _mat(Color(0.95, 0.97, 1.0), 0.6)
	snow_roof.position.y = size.y + size.y * 0.62
	h.add_child(snow_roof)
	# warm windows
	var win := _mat(Color(1.0, 0.85, 0.55), 0.4, Color(1.0, 0.72, 0.38), 2.2)
	for x in [-size.x / 3.2, size.x / 3.2]:
		_box(Vector3(0.9, 0.9, 0.08), Vector3(x, size.y * 0.55, size.z / 2 + 0.03), win, h, false)
	_box(Vector3(1.1, 2.0, 0.1), Vector3(0, 1.0, size.z / 2 + 0.04), _mat(Color(0.32, 0.2, 0.1)), h, false)
	var lamp := OmniLight3D.new()
	lamp.light_color = Color(1.0, 0.72, 0.4)
	lamp.light_energy = 1.4
	lamp.omni_range = 6.0
	lamp.position = Vector3(0, 1.8, size.z / 2 + 1.2)
	h.add_child(lamp)
	# chimney with smoke
	_box(Vector3(0.6, 1.6, 0.6), Vector3(size.x / 3, size.y + size.y * 0.55, 0), _mat(Color(0.45, 0.3, 0.25)), h, false)
	var smoke := _smoke()
	smoke.position = Vector3(size.x / 3, size.y + size.y * 0.55 + 0.9, 0)
	h.add_child(smoke)
	if is_library:
		var sign := Label3D.new()
		sign.text = "ספרייה · Library"
		sign.font = font_bold
		sign.font_size = 72
		sign.outline_size = 12
		sign.modulate = Color(1, 0.95, 0.8)
		sign.position = Vector3(0, size.y + 0.2, size.z / 2 + 0.2)
		h.add_child(sign)


func _smoke() -> GPUParticles3D:
	var p := GPUParticles3D.new()
	p.amount = 40
	p.lifetime = 5.0
	var pm := ParticleProcessMaterial.new()
	pm.direction = Vector3(0.3, 1, 0)
	pm.spread = 12.0
	pm.initial_velocity_min = 0.6
	pm.initial_velocity_max = 1.1
	pm.gravity = Vector3(0.25, 0.15, 0)
	pm.scale_min = 0.6
	pm.scale_max = 1.4
	var curve := CurveTexture.new()
	var c := Curve.new()
	c.add_point(Vector2(0, 0.4))
	c.add_point(Vector2(1, 2.2))
	curve.curve = c
	pm.scale_curve = curve
	var grad := Gradient.new()
	grad.set_color(0, Color(0.85, 0.85, 0.88, 0.55))
	grad.set_color(1, Color(0.9, 0.9, 0.95, 0.0))
	var gt := GradientTexture1D.new()
	gt.gradient = grad
	pm.color_ramp = gt
	p.process_material = pm
	var quad := QuadMesh.new()
	quad.size = Vector2(1, 1)
	var m := StandardMaterial3D.new()
	m.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	m.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	m.billboard_mode = BaseMaterial3D.BILLBOARD_PARTICLES
	m.vertex_color_use_as_albedo = true
	m.albedo_texture = _soft_dot()
	quad.material = m
	p.draw_pass_1 = quad
	return p


func _soft_dot() -> GradientTexture2D:
	var g := Gradient.new()
	g.set_color(0, Color(1, 1, 1, 1))
	g.set_color(1, Color(1, 1, 1, 0))
	var t := GradientTexture2D.new()
	t.gradient = g
	t.fill = GradientTexture2D.FILL_RADIAL
	t.fill_from = Vector2(0.5, 0.5)
	t.fill_to = Vector2(1.0, 0.5)
	t.width = 64
	t.height = 64
	return t


func _build_town() -> void:
	_house(Vector3(-12, 0, -10), Vector3(9, 4, 7), Color(0.88, 0.8, 0.66), Color(0.5, 0.14, 0.12), 0.0, true)
	var spots := [Vector3(14, 0, -14), Vector3(20, 0, 2), Vector3(-24, 0, 6), Vector3(4, 0, -26), Vector3(-30, 0, -18), Vector3(28, 0, -26)]
	var walls := [Color(0.82, 0.72, 0.58), Color(0.74, 0.62, 0.5), Color(0.86, 0.82, 0.74)]
	var roofs := [Color(0.32, 0.36, 0.3), Color(0.45, 0.2, 0.15), Color(0.3, 0.26, 0.24)]
	for i in spots.size():
		var s: Vector3 = spots[i]
		_house(s, Vector3(randf_range(5.5, 7.5), randf_range(3.2, 4.2), randf_range(5, 6.5)), walls[i % 3], roofs[i % 3], atan2(-s.x, -s.z))


func _build_train() -> void:
	var y := height_at(0, TRAIN_Z)
	# rails + sleepers
	var steel := _mat(Color(0.35, 0.35, 0.38), 0.3)
	steel.metallic = 0.8
	for z in [TRAIN_Z - 0.8, TRAIN_Z + 0.8]:
		_box(Vector3(150, 0.15, 0.15), Vector3(0, y + 0.25, z), steel, self, false)
	var wood := _mat(Color(0.36, 0.24, 0.15))
	for x in range(-74, 75, 2):
		_box(Vector3(0.5, 0.15, 2.4), Vector3(x, y + 0.12, TRAIN_Z), wood, self, false)
	# locomotive
	var black := _mat(Color(0.08, 0.08, 0.09), 0.4)
	black.metallic = 0.5
	var red := _mat(Color(0.55, 0.08, 0.08), 0.5)
	var loco := Node3D.new()
	loco.position = Vector3(9, y, TRAIN_Z)
	add_child(loco)
	var boiler := MeshInstance3D.new()
	var cyl := CylinderMesh.new()
	cyl.top_radius = 1.0
	cyl.bottom_radius = 1.0
	cyl.height = 5.0
	boiler.mesh = cyl
	boiler.material_override = black
	boiler.rotation.z = PI / 2
	boiler.position = Vector3(1.5, 2.0, 0)
	loco.add_child(boiler)
	_box(Vector3(2.4, 3.0, 2.4), Vector3(-1.8, 2.3, 0), red, loco)
	_box(Vector3(8, 1.2, 2.4), Vector3(0, 1.0, 0), black, loco)
	var stack := MeshInstance3D.new()
	var sc := CylinderMesh.new()
	sc.top_radius = 0.5
	sc.bottom_radius = 0.35
	sc.height = 1.4
	stack.mesh = sc
	stack.material_override = black
	stack.position = Vector3(3.3, 3.4, 0)
	loco.add_child(stack)
	var steam := _smoke()
	steam.amount = 70
	steam.position = Vector3(3.3, 4.2, 0)
	loco.add_child(steam)
	var head := SpotLight3D.new()
	head.light_color = Color(1.0, 0.9, 0.7)
	head.light_energy = 6.0
	head.spot_range = 30.0
	head.rotation.y = -PI / 2
	head.position = Vector3(4.2, 2.0, 0)
	loco.add_child(head)
	# open wagon (the loading area is in front of it)
	var plank := _mat(Color(0.5, 0.33, 0.18))
	var wagon := Node3D.new()
	wagon.position = Vector3(-1.5, y, TRAIN_Z)
	add_child(wagon)
	_box(Vector3(7, 0.4, 2.8), Vector3(0, 1.0, 0), plank, wagon)
	_box(Vector3(7, 1.2, 0.2), Vector3(0, 1.8, 1.3), plank, wagon)
	_box(Vector3(0.2, 1.2, 2.8), Vector3(-3.4, 1.8, 0), plank, wagon)
	_box(Vector3(0.2, 1.2, 2.8), Vector3(3.4, 1.8, 0), plank, wagon)
	for x in [-2.5, 2.5]:
		for z in [-1.2, 1.2]:
			var w := MeshInstance3D.new()
			var wc := CylinderMesh.new()
			wc.top_radius = 0.5
			wc.bottom_radius = 0.5
			wc.height = 0.25
			w.mesh = wc
			w.material_override = black
			w.rotation.x = PI / 2
			w.position = Vector3(x, 0.55, z)
			wagon.add_child(w)
	# loading area (glowing rectangle) in front of the wagon
	wagon_zone = Area3D.new()
	var zs := CollisionShape3D.new()
	var zb := BoxShape3D.new()
	zb.size = Vector3(6, 3, 2.6)
	zs.shape = zb
	wagon_zone.add_child(zs)
	wagon_zone.position = Vector3(-1.5, y + 1.2, TRAIN_Z - 3.0)
	add_child(wagon_zone)
	var glow := MeshInstance3D.new()
	var pl := PlaneMesh.new()
	pl.size = Vector2(6, 2.6)
	glow.mesh = pl
	var gm := _mat(Color(1.0, 0.85, 0.3, 0.35), 1.0, Color(1.0, 0.75, 0.2), 1.2)
	gm.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	glow.material_override = gm
	glow.position = Vector3(-1.5, height_at(-1.5, TRAIN_Z - 3.0) + 0.05, TRAIN_Z - 3.0)
	add_child(glow)
	wagon_zone.body_entered.connect(_on_wagon_body)


func _build_forest() -> void:
	var models := ["res://assets/models/tree_pine.glb", "res://assets/models/tree_pine_tall.glb"]
	var props := ["res://assets/models/rock_large.glb", "res://assets/models/rock_small.glb", "res://assets/models/log.glb", "res://assets/models/stump.glb"]
	var placed := 0
	var tries := 0
	while placed < 90 and tries < 3000:
		tries += 1
		var x := randf_range(-72, 72)
		var z := randf_range(-72, 72)
		var d := Vector2(x, z).length()
		if d < 30 or abs(z - TRAIN_Z) < 5:
			continue
		var t: Node3D = load(models[randi() % 2]).instantiate()
		t.scale = Vector3.ONE * randf_range(4.0, 6.5)
		t.position = Vector3(x, height_at(x, z) - 0.1, z)
		t.rotation.y = randf() * TAU
		add_child(t)
		_trunk_collider(t.position)
		placed += 1
	for i in 26:
		var x := randf_range(-40, 40)
		var z := randf_range(-40, 40)
		if Vector2(x, z).length() < 8 or abs(z - TRAIN_Z) < 4:
			continue
		var p: Node3D = load(props[randi() % props.size()]).instantiate()
		p.scale = Vector3.ONE * randf_range(1.0, 2.0)
		p.position = Vector3(x, height_at(x, z) - 0.05, z)
		p.rotation.y = randf() * TAU
		add_child(p)


func _trunk_collider(pos: Vector3) -> void:
	var sb := StaticBody3D.new()
	var cs := CollisionShape3D.new()
	var cyl := CylinderShape3D.new()
	cyl.radius = 0.4
	cyl.height = 4.0
	cs.shape = cyl
	cs.position.y = 2.0
	sb.add_child(cs)
	sb.position = pos
	add_child(sb)


# ------------------------------------------------------------------ actors
func _spawn_player() -> void:
	player = CharacterBody3D.new()
	player.set_script(load("res://scripts/player.gd"))
	add_child(player)
	player.setup("res://assets/models/mini_male_a.glb")
	player.position = Vector3(2, height_at(2, 6) + 0.5, 6)
	player.cam_yaw = 0.0


func _spawn_books() -> void:
	var spots := []
	var tries := 0
	while spots.size() < books_total and tries < 500:
		tries += 1
		var x := randf_range(-36, 36)
		var z := randf_range(-36, 20)
		var ok := Vector2(x, z).length() > 9 and _free(Vector3(x, 0, z), 1.5)
		for s in spots:
			if Vector2(x - s.x, z - s.z).length() < 12:
				ok = false
		if ok:
			spots.append(Vector3(x, height_at(x, z) + 1.3, z))
	for i in spots.size():
		_book(spots[i], i)


func _book(pos: Vector3, index: int) -> void:
	var a := Area3D.new()
	a.position = pos
	var cs := CollisionShape3D.new()
	var sp := SphereShape3D.new()
	sp.radius = 1.1
	cs.shape = sp
	a.add_child(cs)
	var colors := [Color(0.11, 0.3, 0.85), Color(0.72, 0.1, 0.1), Color(0.02, 0.47, 0.34), Color(0.48, 0.17, 0.07), Color(0.42, 0.16, 0.85)]
	var book := Node3D.new()
	book.name = "Book"
	a.add_child(book)
	var cover := _mat(colors[index % colors.size()], 0.5, colors[index % colors.size()], 0.6)
	_box(Vector3(0.62, 0.82, 0.2), Vector3.ZERO, cover, book, false)
	_box(Vector3(0.56, 0.76, 0.21), Vector3(0.04, 0, 0), _mat(Color(1, 0.97, 0.88)), book, false)
	var gold := _mat(Color(1.0, 0.8, 0.3), 0.3, Color(1.0, 0.65, 0.1), 2.5)
	gold.metallic = 0.7
	for y in [0.2, -0.2]:
		_box(Vector3(0.64, 0.06, 0.22), Vector3(0, y, 0), gold, book, false)
	var light := OmniLight3D.new()
	light.light_color = Color(1.0, 0.82, 0.4)
	light.light_energy = 2.0
	light.omni_range = 4.0
	a.add_child(light)
	# beam of light so books can be spotted from far away
	var beam := MeshInstance3D.new()
	var cm := CylinderMesh.new()
	cm.top_radius = 0.05
	cm.bottom_radius = 0.35
	cm.height = 14.0
	beam.mesh = cm
	var bmat := _mat(Color(1.0, 0.85, 0.4, 0.12), 1.0, Color(1.0, 0.8, 0.3), 1.0)
	bmat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	bmat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	bmat.cull_mode = BaseMaterial3D.CULL_DISABLED
	beam.material_override = bmat
	beam.position.y = 6.5
	a.add_child(beam)
	a.set_meta("fact", index)
	a.body_entered.connect(_on_book_body.bind(a))
	add_child(a)


func _free(p: Vector3, margin := 0.0) -> bool:
	for b in blocked:
		var c: Vector3 = b[0]
		if Vector2(p.x - c.x, p.z - c.z).length() < b[1] + margin:
			return false
	return true


func _spawn_crates() -> void:
	var order := [2, 0, 3, 1]
	var spots := [Vector3(-16, 0, -2), Vector3(10, 0, -6), Vector3(-6, 0, 12), Vector3(16, 0, 10)]
	var label_colors := [Color(0.73, 0.11, 0.11), Color(0.11, 0.3, 0.85), Color(0.02, 0.47, 0.34), Color(0.48, 0.17, 0.07)]
	for i in 4:
		var v: int = order[i]
		var c := RigidBody3D.new()
		c.mass = 18.0
		var pm := PhysicsMaterial.new()
		pm.friction = 0.5
		c.physics_material_override = pm
		var cs := CollisionShape3D.new()
		var bs := BoxShape3D.new()
		bs.size = Vector3(1.2, 1.2, 1.2)
		cs.shape = bs
		c.add_child(cs)
		_box(Vector3(1.2, 1.2, 1.2), Vector3.ZERO, _mat(Color(0.75, 0.53, 0.3)), c, false)
		for side in 4:
			var lab := Label3D.new()
			lab.text = Content.VOLUMES[v]
			lab.font = font_bold
			lab.font_size = 160
			lab.outline_size = 0
			lab.modulate = label_colors[v]
			lab.double_sided = false
			var ang: float = side * PI / 2
			lab.rotation.y = ang
			lab.position = Vector3(sin(ang), 0, cos(ang)) * 0.61
			c.add_child(lab)
		var s: Vector3 = spots[i]
		c.position = Vector3(s.x, height_at(s.x, s.z) + 1.0, s.z)
		c.set_meta("volume", v)
		add_child(c)
		crates.append(c)


func _build_snow() -> void:
	snow = GPUParticles3D.new()
	snow.amount = 6000
	snow.lifetime = 9.0
	snow.preprocess = 9.0
	snow.visibility_aabb = AABB(Vector3(-40, -30, -40), Vector3(80, 50, 80))
	var pm := ParticleProcessMaterial.new()
	pm.emission_shape = ParticleProcessMaterial.EMISSION_SHAPE_BOX
	pm.emission_box_extents = Vector3(35, 1, 35)
	pm.direction = Vector3(0, -1, 0)
	pm.spread = 15.0
	pm.initial_velocity_min = 1.0
	pm.initial_velocity_max = 2.0
	pm.gravity = Vector3(0.4, -0.6, 0.1)
	pm.turbulence_enabled = true
	pm.turbulence_noise_strength = 0.6
	pm.collision_mode = ParticleProcessMaterial.COLLISION_HIDE_ON_CONTACT
	pm.scale_min = 0.6
	pm.scale_max = 1.3
	snow.process_material = pm
	var q := QuadMesh.new()
	q.size = Vector2(0.09, 0.09)
	var m := StandardMaterial3D.new()
	m.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	m.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	m.billboard_mode = BaseMaterial3D.BILLBOARD_PARTICLES
	m.albedo_texture = _soft_dot()
	q.material = m
	snow.draw_pass_1 = q
	snow.position = Vector3(0, 22, 0)
	add_child(snow)


# ------------------------------------------------------------------ HUD
func _build_hud() -> void:
	hud = CanvasLayer.new()
	hud.set_script(load("res://scripts/hud.gd"))
	add_child(hud)
	hud.setup(font_regular, font_bold)


func t(key: String) -> String:
	return Content.UI[lang][key]


func _update_hud() -> void:
	var lines := [
		"%s: %d/%d" % [t("books"), books_total - books_left, books_total],
		"%s: %d/4%s" % [t("crates"), next_volume, ("   (%s: %s)" % [t("next"), Content.VOLUMES[next_volume]]) if next_volume < 4 else ""],
	]
	if state == "playing":
		var secs := int(Time.get_ticks_msec() / 1000.0 - start_time)
		lines.append("%s: %d:%02d" % [t("time"), secs / 60, secs % 60])
	hud.set_status(Content.TITLE[lang], lines, lang)


func _show_intro() -> void:
	state = "intro"
	player.controls_enabled = false
	hud.show_card(Content.TITLE[lang], Content.STORY[lang] + "\n\n" + t("controls"), t("start"), lang)
	_update_hud()


# ------------------------------------------------------------------ gameplay
func _on_book_body(body: Node, area: Area3D) -> void:
	if body != player or state != "playing":
		return
	var idx: int = area.get_meta("fact")
	area.queue_free()
	books_left -= 1
	_burst(area.global_position, Color(1.0, 0.8, 0.3))
	state = "fact"
	player.controls_enabled = false
	hud.show_card(t("did_you_know"), Content.FACTS[idx][lang], t("press"), lang)
	_update_hud()


func _on_wagon_body(body: Node) -> void:
	if not (body is RigidBody3D) or not body.has_meta("volume"):
		return
	var v: int = body.get_meta("volume")
	if v != next_volume:
		# wrong volume: bounce it back out of the loading area
		body.linear_velocity = Vector3(0, 5, -6)
		hud.toast(t("wrong") % Content.VOLUMES[next_volume], lang)
		return
	next_volume += 1
	hud.toast(t("loaded") % Content.VOLUMES[v], lang)
	_burst(body.global_position, Color(0.4, 1.0, 0.5))
	# lift the crate into the wagon
	body.freeze = true
	var tw := create_tween()
	var target := Vector3(-3.6 + v * 1.5, height_at(0, TRAIN_Z) + 1.9, TRAIN_Z)
	tw.tween_property(body, "global_position", target, 0.8).set_trans(Tween.TRANS_QUAD).set_ease(Tween.EASE_OUT)
	tw.parallel().tween_property(body, "rotation", Vector3.ZERO, 0.8)
	_update_hud()
	_check_done()


func _check_done() -> void:
	if books_left <= 0 and next_volume >= 4 and state == "playing":
		state = "done"
		player.controls_enabled = false
		var secs := int(Time.get_ticks_msec() / 1000.0 - start_time)
		hud.show_card(t("done"), "%s\n%s: %d:%02d" % [t("done_sub"), t("time"), secs / 60, secs % 60], "", lang)


func _burst(pos: Vector3, color: Color) -> void:
	var p := GPUParticles3D.new()
	p.one_shot = true
	p.amount = 80
	p.lifetime = 1.2
	p.explosiveness = 0.95
	var pm := ParticleProcessMaterial.new()
	pm.direction = Vector3.UP
	pm.spread = 180.0
	pm.initial_velocity_min = 3.0
	pm.initial_velocity_max = 7.0
	pm.gravity = Vector3(0, -5, 0)
	pm.color = color
	pm.scale_min = 0.5
	pm.scale_max = 1.0
	p.process_material = pm
	var q := QuadMesh.new()
	q.size = Vector2(0.18, 0.18)
	var m := StandardMaterial3D.new()
	m.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	m.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	m.billboard_mode = BaseMaterial3D.BILLBOARD_PARTICLES
	m.vertex_color_use_as_albedo = true
	m.albedo_texture = _soft_dot()
	m.emission_enabled = true
	m.emission = color
	m.emission_energy_multiplier = 3.0
	q.material = m
	p.draw_pass_1 = q
	p.position = pos
	add_child(p)
	p.emitting = true
	get_tree().create_timer(2.0).timeout.connect(p.queue_free)


func _process(delta: float) -> void:
	# keep the snow box over the player
	if snow and player:
		snow.global_position = Vector3(player.global_position.x, player.global_position.y + 20, player.global_position.z)
	# spin the books
	for n in get_children():
		if n is Area3D and n.has_node("Book"):
			var b: Node3D = n.get_node("Book")
			b.rotation.y += delta * 1.8
			b.position.y = sin(Time.get_ticks_msec() / 400.0 + n.get_meta("fact")) * 0.15
	# a crate that fell off the world comes back
	for c in crates:
		if not c.freeze and c.global_position.y < -10:
			c.global_position = Vector3(0, height_at(0, 0) + 2, 4)
			c.linear_velocity = Vector3.ZERO
	if state == "playing" and Engine.get_process_frames() % 20 == 0:
		_update_hud()


func _unhandled_input(event: InputEvent) -> void:
	if event.is_action_pressed("toggle_lang"):
		lang = "en" if lang == "he" else "he"
		if state == "intro":
			_show_intro()
		_update_hud()
	elif event.is_action_pressed("confirm"):
		if state == "intro" or state == "fact":
			if state == "intro":
				start_time = Time.get_ticks_msec() / 1000.0
			state = "playing"
			player.controls_enabled = true
			hud.hide_card()
			_check_done()
			_update_hud()
