## On-screen UI: chapter status, message cards and short toasts. Supports right-to-left Hebrew.
extends CanvasLayer

var font_r: Font
var font_b: Font
var status_panel: PanelContainer
var status_title: Label
var status_lines: Label
var card: PanelContainer
var card_title: Label
var card_body: Label
var card_hint: Label
var toast_label: Label
var _toast_tween: Tween


func _style(bg: Color, radius := 18) -> StyleBoxFlat:
	var s := StyleBoxFlat.new()
	s.bg_color = bg
	s.set_corner_radius_all(radius)
	s.content_margin_left = 18
	s.content_margin_right = 18
	s.content_margin_top = 12
	s.content_margin_bottom = 12
	s.shadow_color = Color(0, 0, 0, 0.25)
	s.shadow_size = 8
	return s


func _label(font: Font, size: int, color := Color.WHITE, wrap_width := 0) -> Label:
	var l := Label.new()
	l.add_theme_font_override("font", font)
	l.add_theme_font_size_override("font_size", size)
	l.add_theme_color_override("font_color", color)
	if wrap_width > 0:
		# wrapping labels need a width, or they break after every letter
		l.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		l.custom_minimum_size.x = wrap_width
	return l


func setup(regular: Font, bold: Font) -> void:
	font_r = regular
	font_b = bold
	var root := Control.new()
	root.set_anchors_preset(Control.PRESET_FULL_RECT)
	root.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(root)

	status_panel = PanelContainer.new()
	status_panel.add_theme_stylebox_override("panel", _style(Color(0, 0, 0, 0.5)))
	status_panel.position = Vector2(20, 20)
	status_panel.mouse_filter = Control.MOUSE_FILTER_IGNORE
	var vb := VBoxContainer.new()
	status_panel.add_child(vb)
	status_title = _label(font_r, 18, Color(1, 1, 1, 0.75))
	status_lines = _label(font_b, 24)
	vb.add_child(status_title)
	vb.add_child(status_lines)
	root.add_child(status_panel)

	card = PanelContainer.new()
	card.add_theme_stylebox_override("panel", _style(Color(0.99, 0.98, 0.96, 0.96), 28))
	card.set_anchors_preset(Control.PRESET_CENTER)
	card.custom_minimum_size = Vector2(640, 0)
	var cv := VBoxContainer.new()
	cv.add_theme_constant_override("separation", 14)
	card.add_child(cv)
	card_title = _label(font_b, 40, Color(0.45, 0.25, 0.05), 600)
	card_body = _label(font_r, 24, Color(0.12, 0.1, 0.08), 600)
	card_hint = _label(font_b, 22, Color(0.3, 0.33, 0.85), 600)
	for l in [card_title, card_body, card_hint]:
		l.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		cv.add_child(l)
	root.add_child(card)

	toast_label = _label(font_b, 28)
	toast_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	toast_label.add_theme_color_override("font_outline_color", Color(0, 0, 0, 0.8))
	toast_label.add_theme_constant_override("outline_size", 10)
	toast_label.set_anchors_preset(Control.PRESET_CENTER_TOP)
	toast_label.position.y = 90
	toast_label.modulate.a = 0.0
	root.add_child(toast_label)


func _dir(l: Control, lang: String) -> void:
	l.text_direction = Control.TEXT_DIRECTION_RTL if lang == "he" else Control.TEXT_DIRECTION_LTR


func set_status(title: String, lines: Array, lang: String) -> void:
	status_title.text = title
	status_lines.text = "\n".join(lines)
	_dir(status_title, lang)
	_dir(status_lines, lang)
	var align := HORIZONTAL_ALIGNMENT_RIGHT if lang == "he" else HORIZONTAL_ALIGNMENT_LEFT
	status_title.horizontal_alignment = align
	status_lines.horizontal_alignment = align
	# Hebrew panel sits top-right, English top-left
	var vp := get_viewport().get_visible_rect().size
	status_panel.reset_size()
	status_panel.position = Vector2(vp.x - status_panel.size.x - 20 if lang == "he" else 20, 20)


func show_card(title: String, body: String, hint: String, lang: String) -> void:
	card_title.text = title
	card_body.text = body
	card_hint.text = hint
	card_hint.visible = hint != ""
	for l in [card_title, card_body, card_hint]:
		_dir(l, lang)
	card.visible = true
	card.reset_size()
	card.position = (get_viewport().get_visible_rect().size - card.size) / 2


func hide_card() -> void:
	card.visible = false


func toast(text: String, lang: String) -> void:
	toast_label.text = text
	_dir(toast_label, lang)
	var vp := get_viewport().get_visible_rect().size
	toast_label.reset_size()
	toast_label.position.x = (vp.x - toast_label.size.x) / 2
	if _toast_tween:
		_toast_tween.kill()
	toast_label.modulate.a = 1.0
	_toast_tween = create_tween()
	_toast_tween.tween_interval(2.0)
	_toast_tween.tween_property(toast_label, "modulate:a", 0.0, 0.6)
