# Formatter tests

[runner.lyr](runner.lyr) runs `lyr fmt` with the package driver and filters; the Linux bootstrap job stages it from [workspace.lyr](../../../lyren/build/tests/workspace.lyr). Expected layouts were written beforehand from the [layout rules](../../../lyren/syntax/README.md#layout), [width rules](../../../lyren/fmt/width.md), and [record rule](../../../lyren/fmt/README.md#records). Inputs end in `.in` (unformatted, may exceed 88 columns, so not `.lyr` sources) and expected outputs in `.out`.

## Fixture checks

Standard next-dialect fixtures test `<name>.in`, its layout (idempotence), and a CRLF copy against `<name>.out`, idempotence, and CRLF:
[sample.in](sample.in)/[sample.out](sample.out) (sample), [wide.in](wide.in)/[wide.out](wide.out) (width), [records.in](records.in)/[records.out](records.out) (records), [locals.in](locals.in)/[locals.out](locals.out) (locals), [blocks.in](blocks.in)/[blocks.out](blocks.out) (blocks), [scopes.in](scopes.in)/[scopes.out](scopes.out) (handler scopes), [columns.in](columns.in)/[columns.out](columns.out) (columns), [constructors.in](constructors.in)/[constructors.out](constructors.out) (constructors), [commas.in](commas.in)/[commas.out](commas.out) (last commas), [inputs.in](inputs.in)/[inputs.out](inputs.out) (inputs), [strings.in](strings.in)/[strings.out](strings.out) (strings), [expressions.in](expressions.in)/[expressions.out](expressions.out) (expressions), [symbols.in](symbols.in)/[symbols.out](symbols.out) (symbols), [imports.in](imports.in)/[imports.out](imports.out) (imports), [aligned.in](aligned.in)/[aligned.out](aligned.out) (alignment), [labels.in](labels.in)/[labels.out](labels.out) (labels), [operators.in](operators.in)/[operators.out](operators.out) (operators), [arguments.in](arguments.in)/[arguments.out](arguments.out) (applications), [overlong.in](overlong.in)/[overlong.out](overlong.out) (overlong calls/patterns no other rule breaks), and [quantified.in](quantified.in)/[quantified.out](quantified.out) (file whose first token starts the long line).

| Check | Input | Expected |
| --- | --- | --- |
| Tabbed string | Multiline string with tab-indented closing line, then its layout | Spaces replace the tab; idempotent |
| Attachment | [attached.in](attached.in) and its layout | [attached.out](attached.out), idempotent, identical `lyr docs` page |
| Recovery | [recovered.in](recovered.in), its layout, plus broken group, stray `)`, broken last decl | [recovered.out](recovered.out) and written layouts, idempotent: broken decls unchanged, others formatted, exit 0 |
| Kept | Unit with 1 broken decl, 3 broken expressions, and an S0 fixture | Every byte unchanged, exit 0 |
| Source / depth limits | 262,144 then 262,143 spaces; 20 nested groups | `lyr: FILE: Source limit at byte 262143` then spaces; `lyr: FILE: Depth limit at byte 16` |
| Layout / moved string limits | 8,441 seq elements in 14 groups (22 then 23 `ab;`); 65,531 then 65,532 top-level multiline string lines | 262,143-byte idempotent layout, then `lyr: FILE: The layout exceeds 262143 bytes` |
| Aligned layout limits & marks | 2 decls + comment at 262,143 vs 262,144 bytes, 8,191 vs 8,192 lines; 0-byte in comment, bytes 254/255 in broken decl | Aligned then unaligned layout (idempotent); unaligned layout for special bytes (idempotent) |
| Crowded line / batch | `let x := f` + 21,842 `(a)` groups (5 tokens below limit); 512 error-body decls × 2 in one `fmt_next` | Idempotent layout within fuel/width budget; layout of one twice within repair limit |
| Dialect / arguments / missing | [sample.in](sample.in) in this repository’s explicit S0 workspace + `lyr help fmt`; bad flags (`--dialect` after file, missing/extra arg, `--dialect` + `--blocks`); missing path (both dialects) + empty file | [sample.s0](sample.s0) (S0 rules) + usage; [transcript.txt](../../usage/transcript.txt) lines; `lyr: Missing source file PATH` then empty |
| S0 fixtures / bodies / blocks | First 7 [S0 layout fixtures](../tooling/layout/); [bodies.in](bodies.in) (+ layout/CRLF); [sequences.in](sequences.in) (+ layout/CRLF with `--blocks`, then without) | Matching `.out`, [bodies.out](bodies.out), [sequences.out](sequences.out) (C0 gives identical image for both) |
| S0 comment run / inline arms / matches | 20,000 comments before decl; 4,500 inline match arms; 1,024 inline matches + 1 on next line | Idempotent within fuel; 49,525 bytes (2-space arms); 1,024 sets at 4 spaces, last at 8 spaces |
| S0 gaps / step columns | Clause + 2 comments with CRLF/spaces/tabs (×2); tab after comment, lone CR, quoted/unquoted `;`, 2 bindings on one line | Clause 2 spaces in, 2nd comment +2 spaces, 1st comment spaces and trailing tab+space kept; tab/CR block opening, only unquoted `;` ends block, step-changing layout keeps source, all 5 idempotent |
| S0 indentation / page / `--write` fuel | 110 lines × 8 arms indented 230 spaces; + 2 comments; 230-space match with 890 inline arms (`--write`) | 238,936 bytes (232-space arms); 262,144-byte page + 4 bytes in order; complete layout + path on success, or unchanged file, empty stdout, stderr naming file on fuel exhaustion |

Limits and refused arguments exit 1 with empty stdout and one stderr line; the next run succeeds.

## Fixture design details

- **Recovery** ([recovered.in](recovered.in)): 6 broken decls between complete ones (bodyless arm, unclosed group after 2 parenthesized inputs, misplaced multiline string + >88-col line, stray `)`, multiline string as name, trailing S0 `=` binding). Broken decls keep bytes and leading whitespace/comments; complete ones format. Catches filters moving `open`'s multiline string or miscounting block-elided signs in `counted`/`moved`.
- **Width** ([wide.in](wide.in)): 88-col clause stays, 89-col moves body (match moves arms in; overlong aligned list drops alignment). Group bodies break 1 component/line; nested groups and callbacks follow. Long headers break before patterns (group body indented further) and result types. Single >88-col pattern stays; `explained` moves body when comment isolates arrow; 76 two-byte graphemes, trailing-comment overflow, unbreakable `+` chain, and group-only-in-string-hole stay. Before width/header passes, 6 lines were 89–121 cols and 3 headers 91–107. Trailing `raw` + next-line string stays at 79 cols, breaks at 89.
- **Records** ([records.in](records.in)): breaks record type after `new`, signed 3-line or no-trailing-comma record values, and >88-col fields; keeps already-broken records, singletons, positional/mixed products, arg records, and clause-body records on one line.
- **Locals** ([locals.in](locals.in)): retains only single blank lines inside sequences (between binding groups and before comments), never inside string-hole sequences or around parens/clauses/fields.
- **Blocks** ([blocks.in](blocks.in)): [column blocks](../../../lyren/syntax/README.md#blocks) elide signs at zero width (`fits`, two steps, `bound`'s `:=` stay at 88 cols, break at 89); `past` steps and trailing arm comments move with body; `huge`'s >88-col pattern keeps its trailing block comment; blanks, multiline strings, records, and pipeline callbacks work in blocks.
- **Columns** ([columns.in](columns.in)): aligns 8-col kana, 6-col Hangul, and `id` by display width; breaks 34-char (68-col) Han/kana string past 88 cols; keeps 80 ASCII chars. Widths: `é` (precomposed or `e`+U+0301) = 1, `か`+U+3099 = 2; U+303F, U+3248, `e`+U+FE20 = 1; U+303E, U+3250, U+FE19, U+FE30 = 2.
- **Alignment** ([aligned.in](aligned.in)): tests [alignment rules](../../../lyren/fmt/README.md#alignment) against token traps (multiline strings, holed strings with quotes/braces, backslash-ending raw strings). Aligns labels, locals, decls, arms, calls, brace/paren records, kana/Han/Greek/combining names, `≤`/`∧`/`¬` headers. Comments end label lists (not arms); typed or broken decls end lists. `setup`/`limits`/`greeted` align values after types (stops at missing value, multiline value, or >16-col type delta); `colors` (no trailing comma), `chosen` (own `;`), and `report` (varying final words) stay aligned; `fits` hits 88 cols, `passes` (89) stays unaligned; `shape` aligns payloads (wide name ends list), `term`'s `none` keeps result type adjacent; `drawn`/`laws`/`shown` align parallel calls.
- **Labels** ([labels.in](labels.in)): [rows of one shape](../../../lyren/fmt/README.md#rows-of-one-shape): `tasks` omits a field; `targets` ends at different callee, unlabeled item, or comment line (not trailing comment); `near` shifts 16 cols (`far` 17 stays); `fits` = 88 cols, `over` = 89; works across steps, operators, blanks, types, arms, bare records (`marks`, `results`), and payloads (`figure`); `areas` aligns trailing words unless label count differs; `inner`/`words` test strings with `,`/`:=`/kana; `sizes` ends 3rd column when 2nd label is absent.
- **Constructors** ([constructors.in](constructors.in)): result-annotated constructors (parsed since `dfc5ccd7`): indexed `ilist` with implicit binder, circle path constructor, commented `tm`, labeled payloads (break >88 cols), aligned arms, and inner sums.
- **Commas** ([commas.in](commas.in)): a list on one line [loses its last comma](../../../lyren/fmt/README.md#commas-at-the-end-of-a-list) in types, values, patterns, brackets and braces, and one on several lines gets it (`plain`, `listed`) but for a spread (`spread`); `one`, `field`, and `alone` keep that of a product of one, `index` that of one index, `noted` one beside a comment, and broken lists theirs. `fits` and the first list of numbers = 88 cols without it, `over` and `further` = 89.
- **Inputs** ([inputs.in](inputs.in)): [canonical input spelling](../../../lyren/.x/spec/04-typed-clauses.md#canonical-input-spelling) strips redundant single-name parens in clauses, guards, arms, callbacks, products, annotations, labels, constructor products, and single-pattern locals; preserves products, singletons, unit, annotations, usages, shared binders, nested groups, braces, literals, quantifiers, `(raw)` before strings, commented groups, body calls `f (x)`/`f ((p), q)`, multi-pattern locals, string-hole clauses, and payloads. `boundary` = 88 cols without its 8 groups (breaks at 89 in `past`). `spaced` (`( x ) ( y )`) and `crossed` verify line breaks inside stripped groups do not break blocks or idempotence.
- **Symbols** ([symbols.in](symbols.in)): converts ASCII spellings to source-profile symbols while keeping arrows, comments, strings, holes, `forall`-prefixed names, and unparsed decls intact; `boundary` = 88 cols (91 in ASCII), `past` = 89.
- **Imports** ([imports.in](imports.in)): fills 88-col lines with [import names](../../../lyren/fmt/README.md#names-of-an-import) (`tools`/`tasks` normalize identical names; `fits`=88, `wider`=89; `edge` comma at 88, `over` at 89; `last`=88 without comma; `noted` ignores comment; `alone` isolates >88-col name; renames/nested lists stay whole if fitting) and merges [adjacent imports](../../../lyren/fmt/README.md#imports-that-become-one) except across blank lines, scopes, different 2nd names, comments, single-name modules, or lists right behind `env`.
- **Strings** ([strings.in](strings.in)): [multiline strings](../../../lyren/.x/spec/03-syntax.md#literals) shift with their opening line so closing quotes sit one level in. Opening `(raw """` stays at 88 cols (`opens` breaks at 89); closing line measured at destination (`passes` breaks at 89). Record fields shift 4 cols out (6 to 2); hole clauses keep parens; multiline string in multiline hole moves with host, in ordinary string hole keeps bytes; 4 quotes enclose 3.
- **Expressions** ([expressions.in](expressions.in)): space-sensitive forms per [the syntax rules](../../../lyren/syntax/README.md) (`map .name p` vs `p.name x`, `m [2]` vs `m[0][1]`, `r?`, spreads, comparison chains, shifts, powers, handler scopes, callbacks, `new`, effect rows, and 4 >88-col breaks) not covered outside raw strings in the conformance corpus. Joining `map .name` or `m [2]` fails `check.lyr` with `tree changed`.
- **S0 bodies & sequences**: [bodies.in](bodies.in) indents continuation lines 2 spaces in (sibling clauses/comments stay; inline arms 1 level past match; last example closes and opens a group on one line so only `x` and `wide` align, leaving `seed`'s row out). [sequences.in](sequences.in) tests `--blocks` per [blocks.md](../../../lyren/fmt/blocks.md) (`noted` comments around elided signs, `main` multi-step lines).

## Representative sources

The two passes and the respaced variants all use the full reader.
To exercise a configuration as ordinary text, first copy its bytes
to the lane's plain source path. Keep the original path in diagnostics.
The [project tests](../../../lyren/build/tests/projects.lyr) check the
fixed reader used at the actual `.config.lyr` path.

[corpus.lyr](corpus.lyr) lists every tracked `.lyr` under `lyren/.x/tests`, `lyren/.x/spec`, `lyren/syntax`, `lyren/fmt`, `tests/dependent`, this directory (including `.in`), `tests/compiler/*/cases`, [tests/compiler/clauses](../clauses/) ([04-typed-clauses.md](../../../lyren/.x/spec/04-typed-clauses.md)), and [tests/cases](../../cases/). Each formats to a fixed point; [check.lyr](check.lyr) (built after syntax library) verifies the first pass without running layout:
- Same pre-resolution tree (including missing/error nodes), except single-atom groups may unwrap; complete sources stay complete.
- Identical non-whitespace tokens/comments/literals via lexer; multiline strings may shift uniformly (nonblank lines compared minus closing-line indent); comments may change LF/CRLF only; only unwrapped group parens, [handler scope](scoped.lyr) signs may be removed, and commas in front of a closing sign may come or go.
- Broken decls keep exact bytes from prior decl end (to EOF for last); recovered expressions stay byte-identical.
- [Alignment](../../../lyren/fmt/README.md#alignment) never exceeds 88 columns (any ASCII code line in a complete layout with two spaces between tokens ends <= col 88).

`check.lyr` uses one 4 MiB arena; sources > 24 KiB run idempotence only. Dense trees fit within the 96 KiB input limit (e.g., 20,992 bytes of nested brackets in [runner.lyr](runner.lyr) yield 70,150 bytes of tree text); overflows still fail, and mutating the final group reports `tree changed`.

Pre-corpus checker controls (fixing an earlier bug where [rewrite.lyr](../syntax/rewrite.lyr) misread `R215`'s trailing multiline string): `R215` + final LF passes; added space inside comment fails; `| (x) -> x // (c)` unwrapping input passes, dropping comment paren fails; `| (x y) -> x` unwrapping fails (`tree changed`); uniform 4-col multiline shift passes, single-line/closing-quote shift fails; `let g:=1` above `let f := (a` formats `g`, but altering `(a` or blank line before `let f` fails (`a broken declaration changed`), and lone `(a` cannot change; `a && !b` -> `a ∧ ¬b` passes (`a ∨ !b` fails, comment `&&` stays); 87-col arm above longer pattern cannot align arrows to col 89.

Recorded tally: `fmt: sources at a fixed point, 1216 laid out, 110 recovered, 0 kept, 1 over 24 KiB`. Recovered sources use S0/draft `=`; S0 rev 7 sources parse and lay out as next dialect.

## Respaced variants

[variants.lyr](variants.lyr) runs [respace.lyr](respace.lyr) on sources <= 24 KiB (leaving literals and comments intact) across six rewrites:

| Rewrite | Inter-token space becomes | Extra requirement |
| --- | --- | --- |
| `n` / `r` | LF / CRLF | |
| `t` | Tab (if no preceding LF in gap) | Exact source layout |
| `b` | LF + line indent + 1 space (single-space step gap, non-handler line) | Exact source layout |
| `m` | Unchanged, every name gets `_renamed` ([05-bars.md](../../../lyren/.x/spec/05-bars.md#editor-contract)) | |
| `c` | Standalone line comment | |

Each variant must settle at a `check.lyr`-accepted fixed point or hit the source/layout limit (skipping check if path+text+layout > 96 KiB). `t` and `b` preserve [block](../../../lyren/syntax/README.md#blocks) columns (leaving `->`, `:=`, and bar gaps alone) and must match source verdict and layout (verdict only if recovered).

Recorded tally: `fmt: variants at a fixed point, 1212 laid out, 110 recovered, 0 kept, 1 too large to check, 3 refused at a limit`. Fault controls caught only by variants: keeping a token on a comment's line (`c` -> `formatted text recovered`), rejecting tab whitespace (`t`), and keeping source line breaks between step tokens (`b`).

## Run on Apple silicon

Build a [package](../../../lyren/build/native_darwin.md#workspace-integration), then build `check.lyr` and `respace.lyr` after `lyren/syntax`, replacing `runner.lyr`'s `main` to take their paths as 3rd and 4th arguments. Fixtures run first (building tools), then both scans in fresh child processes (each with its own record file; tools passed by path). On Apple silicon, both scans took 64 s (547 sources), 1:56 (1,287), and 2:46 (2,190).

Each scan forks up to 4 concurrent children (lane `n mod 4` scratch files; waits for `n − 4` before forking `n` for deterministic tallies) with 8 MiB from [memory.lyr](../memory.lyr) (up from 1 MiB, which silently exhausted at 1,124 / 2,230 sources; probes 512 KiB at pass end/failure to report OOM). Splitting fixtures from scans cut per-source record-file copies from 6.10 MB to 0.24 MB. On 1,308 sources on Apple silicon, both scans dropped from 62 s serial to 23–27 s at concurrency 4.
