## Automated smoke test (only runs when the game is started with `-- --capture=DIR`):
## starts the level, walks, collects a book, loads all crates in order, collects the rest,
## saves screenshots along the way and prints a short report, then quits.
extends Node

var out_dir := ""
var main: Node


func _ready() -> void:
	main = get_parent()
	_run.call_deferred()


func _shot(name: String) -> void:
	await RenderingServer.frame_post_draw
	var img := get_viewport().get_texture().get_image()
	img.save_png(out_dir.path_join(name + ".png"))
	print("CAPTURE ", name)


func _wait(sec: float) -> void:
	await get_tree().create_timer(sec).timeout


func _press(action: String) -> void:
	var ev := InputEventAction.new()
	ev.action = action
	ev.pressed = true
	Input.parse_input_event(ev)
	await get_tree().process_frame
	ev = InputEventAction.new()
	ev.action = action
	ev.pressed = false
	Input.parse_input_event(ev)


func _run() -> void:
	await _wait(2.0)
	await _shot("1-intro")
	await _press("confirm")
	await _wait(0.5)
	# walk forward for a bit
	Input.action_press("move_forward")
	await _wait(2.5)
	Input.action_release("move_forward")
	await _wait(0.5)
	await _shot("2-walk")
	# collect the first book by walking the player onto it
	var books := main.get_children().filter(func(n): return n is Area3D and n.has_node("Book"))
	var p: CharacterBody3D = main.player
	p.global_position = books[0].global_position + Vector3(0, -1.0, 0)
	await _wait(0.6)
	await _shot("3-fact")
	print("STATE after book: ", main.state, " books_left=", main.books_left)
	await _press("confirm")
	# wrong crate first, then all four in order
	var by_vol := {}
	for c in main.crates:
		by_vol[c.get_meta("volume")] = c
	var zone: Vector3 = main.wagon_zone.global_position
	by_vol[2].global_position = zone + Vector3(0, 1.5, 0)
	await _wait(1.2)
	await _shot("4-wrong")
	print("after wrong crate: next_volume=", main.next_volume)
	for v in 4:
		var c: RigidBody3D = by_vol[v]
		c.linear_velocity = Vector3.ZERO
		c.global_position = zone + Vector3(0, 1.5, 0)
		await _wait(1.2)
	print("after loading: next_volume=", main.next_volume)
	# view of the train from the side
	p.global_position = Vector3(-4, main.height_at(-4, 18) + 0.5, 18)
	p.cam_yaw = PI
	p.cam_pitch = -0.25
	await _wait(1.5)
	await _shot("5-train")
	for b in main.get_children().filter(func(n): return n is Area3D and n.has_node("Book")):
		p.global_position = b.global_position + Vector3(0, -1.0, 0)
		await _wait(0.5)
		await _press("confirm")
		await _wait(0.3)
	await _wait(0.5)
	await _shot("6-done")
	print("FINAL state=", main.state, " books_left=", main.books_left, " next_volume=", main.next_volume)
	get_tree().quit()
