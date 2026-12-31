# Preparing the social artwork

The site build reads two local inputs. Only the resulting PNGs go to
the public directory. The artwork uses [Strings](../DESIGN.md),
[the palette](../ui/palette.css) and the [mark](../public/assets/mark.svg).

- `sky.bin` starts with 256 RGB colors, then 630 rows of 1200 palette
  indices, each preceded by a zero PNG filter byte. It includes the
  Bodoni Moda wordmark and the DM Mono address
  ([license](../public/fonts/OFL-DM.txt)).
- `type.bin` holds masks for the titles. The English face comes from
  [Bodoni Moda](OFL.txt), the Japanese face from the renamed Medium
  kana and common subsets of [IBM Plex Sans JP](../fonts.md). Keep
  these derived masks under the [original license](OFL-IBM.txt) and
  both copyright notices with them. Each record gives the face byte
  (0 English, 1 Japanese), Unicode scalar (two bytes), advance in pixels
  (one byte), then the byte length of the runs (two bytes). Integers are
  little-endian. Each run gives the repeat count minus one in its upper
  four bits and coverage in the lower four. Each cell is 112 pixels
  square with the baseline at (10, 84).

The [Full title module](../core/cover_text.lyr) looks up the exact face
and scalar within the loaded file length. It also scores line breaks for
the [renderer](../tools/cover.lyr). The [frame tests](../tests/frames.lyr)
reject an absent face and a character available only on the other face
before the renderer writes a PNG.

## Change the artwork or add a glyph

Serve the tracked `site` directory on localhost. Open
[prepare.html](prepare.html) in Chrome with Canvas and local fonts
enabled. Save both download links in this directory. The plate and
masks were prepared with Chrome 152 on macOS. Rasterization can vary
with the browser and platform. Only regenerate when changing the art
or character set.

For new characters, check the source font's Unicode cmap before
extending the ranges in the recipe. The broad ranges of the Japanese
rest files alone do not guarantee coverage. Keep the renamed face and
license when adding a subset. Confirm that each added glyph renders
without fallback and lies entirely inside its cell. The renderer rejects
unknown characters. Its mask buffer holds 2 MiB.

Bump the design version in [preview.lyr](../ui/preview.lyr), update
the version in the [frame](../tests/frames.lyr) and
[preview](../tests/preview.mjs) tests, then rebuild. Inspect both
languages as described in [Social previews](../README.md#social-previews).
