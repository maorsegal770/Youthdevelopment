# מסע הספרים – Godot (גרסת מחשב)

Desktop edition of "ה' טבת – מסע הספרים", built in **Godot 4.6** (Forward+ renderer).
This first step is a vertical slice of one chapter – **Riga & Otwock** – with the
high-end look: snowy terrain with a sparkle shader, warm-lit houses with chimney smoke,
a steam train, 6,000 falling snowflakes that settle on the ground, volumetric fog,
soft shadows, SSAO and glow.

## Run it

1. Download Godot 4.6 (standard, not .NET): https://godotengine.org/download
2. Open Godot → **Import** → choose this folder's `project.godot`.
3. Press **F5** (Play).

Controls: WASD / arrows – walk · Space – jump · Shift – run · drag the mouse – camera ·
mouse wheel – zoom · Q/E – turn camera · Enter – continue · L – Hebrew/English.
A gamepad works too.

## Gameplay (this chapter)

- Collect the 5 glowing books; each one shows a fact from the story.
- Push the 4 crates (volume letters א–ד) into the glowing area in front of the train wagon,
  **in order**. A crate out of order bounces back.

## Plugins for the next step

These need to be installed on your computer (from Godot's **AssetLib** tab, inside the
editor) and then wired in with Claude Code running on your machine, so it can test them:

| Plugin | What it will add |
| --- | --- |
| **Terrain3D** | Large sculpted terrain with painted textures (rock, snow, mud), foliage instancing |
| **EffekseerForGodot4** | Professional particle effects (book pickup, steam, magic sparkles) |
| **godot_voxel** | Optional: destructible/buildable worlds – probably not needed for this game |

## Project layout

- `scripts/main.gd` – builds the level (terrain, town, train, forest, books, crates, snow)
- `scripts/player.gd` – third-person hero, animations, orbit camera, pushing crates
- `scripts/hud.gd` – Hebrew/English HUD (right-to-left), cards and toasts
- `scripts/content.gd` – texts and facts
- `scripts/dev_capture.gd` – automated smoke test:
  `godot --path . -- --capture=/tmp/shots` plays the chapter and saves screenshots
- `assets/models` – CC0 models (Kenney, Quaternius), decoded for Godot with `tools/decode-models.mjs`
- `assets/fonts` – Heebo (SIL Open Font License) for Hebrew text
