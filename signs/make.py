signs = [
  ("shmulik", ["שמוליק"], "חייל בצבאות השם", "החדר של"),
  ("levik-reizel", ["לויק", "רייזל"], "חייל וחיילת בצבאות השם", "החדר של"),
]
TPL = open("template.html", encoding="utf-8").read()
for slug, names, rank, lead in signs:
    if len(names) == 1:
        nm = f'<div class="name">{names[0]}</div>'
    else:
        nm = f'<div class="name two">{names[0]} ו{names[1]}</div>'
    html = TPL.replace("{{NAMES}}", nm).replace("{{RANK}}", rank).replace("{{LEAD}}", lead)
    open(f"sign-{slug}.html", "w", encoding="utf-8").write(html)
