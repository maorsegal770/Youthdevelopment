## Third-person hero: CharacterBody3D + animated Kenney character + orbit camera.
extends CharacterBody3D

signal moved

const WALK := 4.5
const RUN := 7.5
const JUMP := 6.5
const GRAVITY := 18.0
const PUSH := 2.2

var model: Node3D
var anim: AnimationPlayer
var cam_yaw := 0.0
var cam_pitch := -0.35
var cam_dist := 7.0
var spring: SpringArm3D
var camera: Camera3D
var controls_enabled := false
var _current := ""
var _dragging := false


func setup(model_path: String) -> void:
	var col := CollisionShape3D.new()
	var cap := CapsuleShape3D.new()
	cap.radius = 0.35
	cap.height = 1.5
	col.shape = cap
	col.position.y = 0.75
	add_child(col)

	model = load(model_path).instantiate()
	model.scale = Vector3.ONE * 2.2
	add_child(model)
	anim = model.find_child("AnimationPlayer", true, false)
	for a in ["idle", "walk", "sprint", "holding-both"]:
		if anim.has_animation(a):
			anim.get_animation(a).loop_mode = Animation.LOOP_LINEAR
	_play("idle")

	# orbit camera on a spring arm (pulls in when a wall is behind the hero)
	var pivot := Node3D.new()
	pivot.name = "CamPivot"
	pivot.position.y = 1.4
	add_child(pivot)
	spring = SpringArm3D.new()
	spring.spring_length = cam_dist
	spring.margin = 0.3
	spring.add_excluded_object(get_rid())
	pivot.add_child(spring)
	camera = Camera3D.new()
	camera.fov = 60
	camera.far = 600
	spring.add_child(camera)
	camera.current = true


func _play(name: String, blend := 0.2, speed := 1.0) -> void:
	if anim == null or not anim.has_animation(name):
		return
	if _current != name:
		anim.play(name, blend)
		_current = name
	anim.speed_scale = speed


func _unhandled_input(event: InputEvent) -> void:
	if event is InputEventMouseButton and (event.button_index == MOUSE_BUTTON_LEFT or event.button_index == MOUSE_BUTTON_RIGHT):
		_dragging = event.pressed
	elif event is InputEventMouseButton and event.pressed and event.button_index == MOUSE_BUTTON_WHEEL_UP:
		cam_dist = max(3.5, cam_dist - 0.6)
	elif event is InputEventMouseButton and event.pressed and event.button_index == MOUSE_BUTTON_WHEEL_DOWN:
		cam_dist = min(14.0, cam_dist + 0.6)
	elif event is InputEventMouseMotion and _dragging:
		cam_yaw -= event.relative.x * 0.006
		cam_pitch = clamp(cam_pitch - event.relative.y * 0.004, -1.2, 0.2)


func _physics_process(delta: float) -> void:
	var input := Vector2.ZERO
	if controls_enabled:
		input = Input.get_vector("move_left", "move_right", "move_forward", "move_back")
		cam_yaw += (Input.get_action_strength("cam_left") - Input.get_action_strength("cam_right")) * delta * 2.0
	var basis_y := Basis(Vector3.UP, cam_yaw)
	var dir := basis_y * Vector3(input.x, 0, input.y)
	var speed := RUN if Input.is_action_pressed("run") else WALK
	var target := dir * speed
	var accel := 12.0 if is_on_floor() else 4.0
	velocity.x = move_toward(velocity.x, target.x, accel * speed * delta)
	velocity.z = move_toward(velocity.z, target.z, accel * speed * delta)
	if not is_on_floor():
		velocity.y -= GRAVITY * delta
	elif controls_enabled and Input.is_action_just_pressed("jump"):
		velocity.y = JUMP
	move_and_slide()

	# push crates and other rigid bodies we walk into
	for i in get_slide_collision_count():
		var c := get_slide_collision(i)
		var body := c.get_collider()
		if body is RigidBody3D:
			var push_dir := -c.get_normal()
			push_dir.y = 0
			body.apply_central_impulse(push_dir.normalized() * PUSH * delta * 60.0 * 0.12)

	# face the movement direction and pick an animation
	var flat := Vector2(velocity.x, velocity.z)
	if flat.length() > 0.3:
		var yaw := atan2(velocity.x, velocity.z)
		model.rotation.y = lerp_angle(model.rotation.y, yaw, min(1.0, delta * 12.0))
	if not is_on_floor():
		_play("jump" if velocity.y > 0.5 else "fall", 0.15)
	elif flat.length() > RUN * 0.8:
		_play("sprint", 0.15, flat.length() / RUN)
	elif flat.length() > 0.4:
		_play("walk", 0.15, max(0.7, flat.length() / WALK))
	else:
		_play("idle", 0.25)

	# camera
	var pivot: Node3D = $CamPivot
	pivot.rotation = Vector3(cam_pitch, cam_yaw, 0)
	spring.spring_length = lerp(spring.spring_length, cam_dist, min(1.0, delta * 6.0))
	if flat.length() > 0.1:
		moved.emit()
