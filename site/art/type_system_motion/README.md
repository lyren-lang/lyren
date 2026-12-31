# Type system motion graphic

An 84-second film in Japanese about universe levels, effects in function types,
dependent types, paths, higher inductive types, cubes and univalence. A value is
a star and a path is a string.

- `modules/` holds the source: one `scene-<id>.js` per scene, the shared drawings,
  the score, the styles and `scenes.json` with the order and the lengths.
- `stills/` holds six frames at 1920 by 1080.

The modules run in the player of a Motion artifact on claude.ai, which also exports
the MP4. They do not play on their own. The film loads two fonts under these names:

| Name in the film | File |
| --- | --- |
| `LyrenMono.ttf` | [DMMono_400Regular.ttf](../../public/fonts/DMMono_400Regular.ttf) |
| `LyrenDisplay.ttf` | [BodoniModa_400Regular.ttf](../../public/fonts/BodoniModa_400Regular.ttf) |

The code on screen comes from [tasks.lyr](../../../lyren/compiler/examples/next/tasks.lyr)
in the full dialect and from [numbers, circle, paths, carry and
levels](../../../lyren/compiler/examples/dependent/) for the dependent checker. Some lines
are shortened, and `p i`, `s : p = q` and `| i j k -> …` are notation for the pictures.
