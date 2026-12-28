# Wire v2 measurements and migration roadmap

[Contents](README.md) · [Binary format](wire-v2-binary.md) ·
[Records](wire-v2-records.md) · [Text notation](wire-v2-text.md) ·
[Decisions](decisions.md#adr-084)

Status: approved. Phases 1 and 2 are on `main`, and phases 3 to 6 have begun, see
[section 4](#4-phased-migration-plan). This page supplies the measurements, first user, and
Wire v1-to-v2 migration plan of [ADR-084](decisions.md#adr-084). Maintainer wogikaze
[approved](https://github.com/ubugeeei-prod/lyren/pull/3725#issuecomment-8118319031)
them at `6c2b085f7`. ubugeeei, the owner, has recorded no approval. The gates of section 4
were settled after that commit.
Wire v1 and its [extension contracts](extensions.md) remain in effect on `main` until the
phases below replace them.

## 1. Measurements

All numbers below were collected on Linux x86-64 using the workspace's bootstrapped
native tools (`lsp_parse`, `lsp_check`, `lsp_settle`, `next_coda`, `c0`, `c0_wide`,
`lift`, `optimize`, `x64_linux`) and release `//coda/graph:verify` on this revision.
Canonical `.cw` sizes (without `0x80 NAMES`, matching Wire v1's unnamed values/blocks)
were computed by an exact encoder validated byte-for-byte against
[CW01 (232 B)](../tests/wire-v2.md#cw01-return-a-constant).

### 1.1 Wire size: Wire v1 JSON vs. canonical `.cw`

| Module | Source | Raw JSON | Raw `.cw` | Saved | Opt JSON | Opt `.cw` | Opt saved |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| `coda/examples/sum.json` | example (1 fn) | 376 B | 268 B | 28.7% | 376 B | 268 B | 28.7% |
| `coda/examples/reverse.json` | example (1 fn) | 545 B | 316 B | 42.0% | 545 B | 316 B | 42.0% |
| `tests/next/bindings.lyr` (`P`) | `next_coda` (3 fns) | 2,319 B | 760 B | 67.2% | 720 B | 376 B | 47.8% |
| `tests/next/total.lyr` | `next_coda` (7 fns) | 5,925 B | 1,412 B | 76.2% | 5,283 B | 1,312 B | 75.2% |
| `tests/next/text/chosen.lyr` | `next_coda` (11 fns) | 20,831 B | 3,388 B | 83.7% | 21,355 B | 4,096 B | 80.8% |
| `lower.lyr` | `c0` → `lift` (65 fns) | 53,368 B | 10,856 B | 79.7% | 68,374 B | 12,736 B | 81.4% |
| `filter.lyr` | `c0` → `lift` (188 fns) | 181,317 B | 35,476 B | 80.4% | 227,968 B | 41,288 B | 81.9% |
| `bind.lyr` | `c0` → `lift` (345 fns) | 425,109 B | 79,404 B | 81.3% | 425,077 B | 77,040 B | 81.9% |
| `next_module.lyr` | `c0_wide` → `lift` (406 fns) | 546,614 B | 100,708 B | 81.6% | 561,351 B | 100,700 B | 82.1% |
| `optimize.lyr` | `c0_wide` → `lift` (1,145 fns) | 1,022,170 B | 207,992 B | 79.7% | 1,283,455 B | 238,400 B | 81.4% |

- **Fixture corpus aggregate:** across 182 valid Wire v1 JSON modules in
  `coda/examples/` and `tests/compiler/coda/graph/modules/` (excluding fixtures with
  `call_ref` or F0 flat-range imports not handled by the minimal encoder script), total
  size drops from **383,693 B** to **149,020 B** (**61.2% smaller**).
- **Realistic modules (`>= 20 KiB` JSON):** `.cw` saves **79.7%–83.7%** (**4.9×–6.2×**
  smaller). On `optimize.lyr` after passes, a single module shrinks by **1,045,055 B**
  (~1.00 MiB).
- **Small-module floor:** tiny 1-function modules (`sum.json`) pay fixed framing
  (`16 B` header + `127 B` `0xFF TRAILER`), so savings start around 29% and cross 67% by
  3 functions.

### 1.2 Pipeline time: JSON reading, verification, and printing

Medians over 5–7 runs (3 runs for `next_module.lyr` and `optimize.lyr`).
`verify` runs Wire v1 JSON parsing (`reader.lyr`) plus graph verification (`check.lyr`).
`opt write` runs `optimize` with an empty pass list (`write\n<module>`), so
`opt write - verify` isolates pure JSON printing (`print.lyr`).
Because `optimize all` splits large modules into multiple `some` turns
(`lyren/build/optimize.lyr`) and `x64_linux` re-reads the module on each lowering turn,
the table also reports the turn counts and the combined read+verify+print floor across
those turns.

| Module | `lift` / `next_coda` | `verify` (raw / opt) | Pure JSON print (raw / opt) | `optimize all` (turns) | `x64_linux` (turns) | Read+Verify+Print share of `opt+x64` |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| `bindings.lyr` (`P`) | 0.87 ms | 0.85 / 0.57 ms | 0.01 / 0.17 ms | 1.01 ms (1) | 0.96 ms (1) | 1.58 ms (80.4%, spawn-bound) |
| `text/chosen.lyr` | 1.05 ms | 1.14 / 0.94 ms | 0.16 / 0.12 ms | 4.37 ms (1) | n/a (lib) | 1.26 ms (28.7% of `opt`) |
| `lower.lyr` | 1.65 ms | 1.48 / 1.57 ms | 0.23 / 0.65 ms | 15.86 ms (1) | 5.89 ms (1) | 3.70 ms (17.0%) |
| `filter.lyr` | 5.20 ms | 2.84 / 2.77 ms | 0.98 / 1.60 ms | 49.68 ms (1) | 10.04 ms (1) | 7.20 ms (12.1%) |
| `bind.lyr` | 10.58 ms | 4.81 / 5.14 ms | 2.39 / 1.65 ms | 99.47 ms (2) | 23.61 ms (1) | 18.39 ms (14.9%) |
| `next_module.lyr` | 13.28 ms | 5.47 / 6.82 ms | 3.26 / 3.00 ms | 119.36 ms (2) | 37.70 ms (1) | 25.11 ms (16.0%) |
| `optimize.lyr` | 26.07 ms | 11.34 / 16.31 ms | 5.73 / 7.55 ms | 283.17 ms (4) | 88.84 ms (1) | 106.76 ms (28.7%) |

**Interpretation and limits of the measurement:**

- On tiny modules (`<= 20 KiB`), `~0.6–0.9 ms` per call is process startup, not JSON
  parsing. On `bindings.lyr`, front-end stages take `parse 0.94 ms`, `check 1.02 ms`,
  `settle 0.81 ms`, `next_coda 0.87 ms`.
- On large compiler modules, multi-turn `optimize all` amplifies serialization cost:
  `optimize.lyr` parses and verifies ~1.0–1.3 MiB of JSON **5 times** (4 `optimize`
  turns + 1 `x64_linux` turn) and prints it **4 times** (plus `lift`'s initial emission),
  spending **106.8 ms (28.7%)** of `optimize + x64_linux` in read+verify+print.
- `verify` bundles JSON lexing/parsing (`reader.lyr`) with graph checking (`check.lyr`);
  `.cw` eliminates text lexing, decimal integer parsing, and JSON printing (cutting pipe
  and cache volume ~5×), while graph verification itself stays required by Zero-Trust
  (`ADR-053`). Reducing the number of process turns (or fusing stages in memory) is an
  orthogonal optimization that does not require a new wire format.

### 1.3 Reproducing the timing checks

```sh
lyr=$(cat .work/boot-path)
tools=$(dirname "$lyr")/workspace-tools
coda=$(dirname "$lyr")/coda
"$lyr" build //coda/graph:verify --profile release

# Produce a real lifted module (example: bind.lyr)
"$tools/c0" < "$(dirname "$lyr")/bind.lyr" | "$coda/lift" > /tmp/bind.json

# Measure JSON read+verify vs read+verify+print (0 passes) vs full optimize
hyperfine ".work/release/coda+graph/verify < /tmp/bind.json"
hyperfine "{ echo write; cat /tmp/bind.json; } | $coda/optimize > /dev/null"
```

## 2. First user: `lyren` → `next_coda`

[ADR-037](decisions-old.md#adr-037) held a canonical binary form "until an artifact needs
it." The first user is the full-dialect lowering path **`lyren` → `next_coda`**
([lyren/coda/README.md](../../../lyren/coda/README.md)):

1. **Active direct-compilation path.** `lyr build FILE...` (Program mode `2P`) and
   `lyr build --world WIT FILE...` (World mode `2W`) already route full-dialect units
   straight through `next_coda` → `optimize` → host target (`x64_linux`, `aarch64_macos`,
   `compile_wasi`, `compile_component`) without S0 or B0.
2. **Where F2, F4, and cached IR artifacts land first.** `next_coda` already emits F0
   `data`/imports, F1 floats, P2 function references, and Flat F3 atomics, and is the
   producer slated to lower full-dialect ownership, multi-outcome calls, and recursive
   shapes (P3/F2/F4). Persisting its lowered module as stripped `.cw` (without
   `0x80 NAMES`) in `.work/next/.cache/` and LYRA Kind 4 gives a concrete, canonical
   artifact identity (`ADR-046`) ~4–6× smaller than Wire v1 JSON. It comes
   [later](#when-is-a-module-kept).
3. **Low blast radius for bootstrap.** Starting with `next_coda` keeps the S0/B0
   bootstrap path (`coda/lift`) untouched until the `.cw` reader, optimizer, and native
   lowerers are proven across [Suite 75](../../../tests/compiler/coda/next/README.md) and
   [Suite 84](../../../tests/compiler/coda/api/README.md).

## 3. Inventory of Wire v1 on `main`

### 3.1 Code surface

| Layer | Files / tools | Role |
| --- | --- | --- |
| Shared reader & printer | `coda/graph/{reader,parts,text,types,imports,boundary,print}.lyr` | Single parser/printer shared by **17 binaries**: 6 in `coda/graph` (`verify`, `evaluate`, `compile`, `compile_wasi`, `optimize`, `narrow`), 1 in `coda/component` (`compile_component`), and 10 in `coda/targets` (8 targets + `exports` + `spots`) |
| Producers (2) | `lyren/coda/{output,func_print}.lyr` (`next_coda`), `coda/lift/*.lyr` (`lift`) | Emit Wire v1 JSON directly |
| Build/CLI glue | `lyren/build/optimize.lyr` (`all_improved`, `all_written`), `lyren/cli/{program,world}.lyr` | Detects JSON via leading `"{"` |

### 3.2 Tracked files containing `"version":1` (275 files)

| Area | Count | Migration action |
| --- | ---: | --- |
| `tests/compiler/coda/` | 255 | Keep on v1 through Phases 1–4; convert to `.coda`/`.cw` in Phase 5 |
| `coda/graph/*.md` | 7 | Update format docs when v1 retires in Phase 5 |
| `coda/.x/spec/` | 6 | Update status as phases land |
| `coda/examples/*.json` | 4 | Add `.coda` equivalents in Phase 1; replace `.json` in Phase 5 |
| `site/guide/coda.{en,ja}.md` | 2 | Update user guide examples in Phase 5 |
| `lyren/build/tests/` | 1 | Switch driver smoke checks alongside Phase 2/3 |

## 4. Phased migration plan

Because 17 downstream tools share `coda/graph`, adding a Wire v2 reader there unlocks the
entire consumer side in one place. Following
[breaking changes during pre-alpha](../../../.github/CONTRIBUTING.md#breaking-changes-during-pre-alpha),
Wire v1 and Wire v2 coexist only during phases 1 to 5 below, and Wire v1 is
removed once all in-tree producers and suites cut over—preserving
[ADR-069](decisions.md#adr-069)'s invariant that the repository does not maintain two
formats permanently.

| Phase | Owner / entry point | Concrete deliverable | Exit gate |
| --- | --- | --- | --- |
| **0. Decision** (done) | Maintainer (`wogikaze`) | Review decision on [ADR-084](decisions.md#adr-084) | [Approval](https://github.com/ubugeeei-prod/lyren/pull/3725#issuecomment-8118319031) of `6c2b085f7` recorded on PR #3725; `ubugeeei` has recorded none |
| **1. Core reader + tools** (done) | `coda/graph` | Add `.cw` reader (format-detected on byte 0: `0x43` `"CODA\r\n\x1a\n"` vs `0x7B` `"{"`) and `.cw` writer in `coda/graph`, plus `coda_asm` and `coda_dis`, for the profiles that `coda/graph` has, with [constants in the graph](wire-v2-binary.md#constants-in-a-graph). F2, F3 owned sync, F4, F5, `wait` and `wake` answered `unsupported` in this phase. All 17 downstream tools inherit `.cw` input automatically | [CW01, CW03, CW05–CW12, CW15–CW19 and CW21](../tests/wire-v2.md) pass; `coda_asm`/`coda_dis` round-trip byte-identical; all existing Wire v1 suites stay green |
| **2. First user (`next_coda`)** (done) | `lyren/coda`, `lyren/build/optimize.lyr`, `lyren/cli/{program,world}.lyr` | Switch `next_coda` to emit `.cw`; update driver turn detection (`0x43` vs `"["`/`"some"`), still taking JSON from `lift`. Up to 0.3 ms more for a small program is accepted, a [second run](../../../lyren/coda/README.md#wire-v2) for a refusal is not | Suite 75, Suite 84, and `coda_native` pass on Linux and Apple silicon (`mac.yml`) over `.cw` |
| **3. Bootstrap producer (`lift`)** | `coda/lift` | Emit `.cw` from `lift`, which it does [on request](../../lift/README.md#wire-v2). `./x boot`, `lyr build` and `coda_tools.lyr` ask for it, with JSON for what a tool refuses | Bit-identical or differentially verified native/Wasm outputs across all compiler filters and drawn programs |
| **4. F2/F4 & LYRA Kind 4** | `coda/graph`, `coda/ownership`, `lyren/std/artifact` | Fold F2 owned-memory verification into the single `coda/graph` Wire v2 verifier, with F3 owned sync and F4; a stripped `.cw` in LYRA Kind 4 and `.work/next/.cache/` [waits](#when-is-a-module-kept) | CW14 and CW20 pass; `coda/ownership` standalone reader retired. F2 and owned F3 are [done](../../graph/owned.md), so CW20 passes and that reader is gone. `verify` also has [F4](../../graph/roots.md), so CW14 passes there. The interpreter, `convert`, `coda_dis` and `coda_asm` still lack F4 |
| **5. Retire Wire v1** | `coda/graph`, `tests/compiler/coda/`, docs | Convert the 255 test fixtures and 4 examples to `.coda`/`.cw` via `coda_dis`/`coda_asm`; update remaining 18 doc/guide files; delete Wire v1 JSON reader/printer from `coda/graph` | Zero `"version":1` producers or readers remain in-tree; full CI (`check.yml` + `mac.yml`) passes with one verifier and one exchange format |
| **6. F5, `wait` and `wake`** | `coda/graph` | The F5 forms are done, and so are [`wait` and `wake`](../../graph/threads.md#sleep), which Wire v1 lacks. No compiler or lowerer has threads yet | [CW22 to CW25](../tests/wire-v2.md#cw22-vectors-beside-the-other-flat-profiles) pass. `verify` answers CW02, CW04 and CW13 as stated. `evaluate` runs CW02. To go through its text, the other tools need F4 from phase 4 |

### The order of phase 5

1. **Fixtures**, one suite at a time. While Wire v1 is there, a suite assembles its `.coda`
   and works on what `convert` makes of it, so each tool still answers for both formats.
   The valid modules of [suite 82](../../../tests/compiler/coda/ownership/README.md) are done,
   and eight of the graph suites that only [suite 83](../../../tests/compiler/coda/component/README.md)
   names.
2. **Documents**, once the files that they name have moved.
3. **The reader and the printer**, last, with the requests and the way back in the drivers.

A fixture waits if its suite needs the text of Wire v1 or if the module is wrong: every
tool that writes Wire v2 verifies first. [#3819](https://github.com/ubugeeei-prod/lyren/issues/3819)
has the list of what is left and what holds it up.

### When is a module kept?

Once one module can serve several programs, as when `next_coda` makes one for each library
module or for each unit of a workspace. An unchanged part then hits after every ordinary
edit. [Items 54 to 59 of #3819](https://github.com/ubugeeei-prod/lyren/issues/3819#issuecomment-8130591299)
stay the design for how: a bare `.cw` before `optimize`, without a target, whose key has the
source and the tools up to `next_coda`, and the container only once Kind 1 has a codec.

With one module for each program it does not pay. [#4184](https://github.com/ubugeeei-prod/lyren/pull/4184)
measured 3 ms saved per program, and only after a change of `optimize` or a lowerer. A pass
that changes code widely changes the tools in the key too, so then nothing hits. The
implementation is on the branch
[feat/kept-coda-modules](https://github.com/ubugeeei-prod/lyren/tree/feat/kept-coda-modules).

### When does Wire v1 end?

Wire v1 ends at the completion of **Phase 5**, immediately after Phases 2–4 have passed
Linux and Apple silicon CI cleanly with both `next_coda` and `lift` emitting `.cw`. There
is no permanent dual-format support period.
