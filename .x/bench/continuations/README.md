# Split functions or a second stack

[Benchmarks](../README.md) · [Later features of Coda](../../../coda/.x/spec/later.md#24-control) ·
[States today](../../../lyren/coda/suspension.md#3-the-state-of-a-computation)

A computation that waits needs a place for what is live. The compiler can **split** each
function at its stops and keep a state. Or the engine gives the computation a **second
stack**, as WebAssembly stack switching (WasmFX) does. This page compares both on the same
programs for [#8269](https://github.com/lyren-lang/lyren/issues/8269).

**Result.** Keep splitting on every target. In Chromium a split turn is cheaper up to one call
deep, equal at two, and dearer from four on. In Wasmtime a second stack is always cheaper. But no host
has stack switching on by default, and a state has a finite size by a
[rule of the language](../../../lyren/.x/spec/28-computation.md#recursive-suspension), so
nothing that Lyren accepts needs an unbounded stack.

## Turns inside Wasm

`n` is the number of calls between the loop of a task and the place where it stops. All
numbers are nanoseconds for each turn. Chromium 159.0.8154.112 on four cores of a Xeon at
2.30 GHz, Linux x86-64, Lyren at `4bbf91c872`, 1 January 2027. Medians of 15 runs after
5 warmups. The quartiles of both programs are within 15 %. An earlier run agreed within 15 %.

| Program | n = 0 | 1 | 2 | 4 | 8 | 16 | 32 | 64 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| [turn](turn.lyr), split | 42 | 48 | 59 | 72 | 122 | 246 | 488 | 1,076 |
| turn, second stack | 59 | 62 | 59 | 59 | 69 | 80 | 98 | 119 |
| [once](once.lyr), split | 74 | 85 | 95 | 108 | 160 | 243 | 460 | 1,001 |
| once, second stack | 187 | 185 | 187 | 187 | 199 | 209 | 217 | 237 |

- `turn` has two tasks that take 200,000 turns each. The order changes between two and four
  calls.
- `once` makes a new task for each turn. A new stack costs about 120 ns more than a turn, so
  the order changes between 8 and 16 calls.
- The split form costs about 16 ns for each call, and 17 to 24 ns in Wasmtime. A stop returns through all of them, and the
  next turn goes down again through all of them. A second stack keeps them.
- [quiet](quiet.lyr) has functions that may stop and never do. The two forms differ by
  at most 17 ns for each round, and the split time includes the start of its driver.

Wasmtime 52.0.1 from crates.io with `--features stack-switching`, modules compiled ahead,
2,000,000 turns for each task, medians of three processes without their start:

| Program | n = 0 | 1 | 2 | 4 | 8 | 16 | 32 | 64 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| turn, split | 29 | 38 | 50 | 68 | 136 | 302 | 615 | 1,568 |
| turn, second stack | 13 | 14 | 16 | 23 | 32 | 52 | 89 | 173 |
| once, split | 55 | 68 | 77 | 100 | 147 | 294 | 640 | 1,978 |

`once` has no row for second stacks here. Each one takes about 7,500 ns, and this release
gives none back before the program ends: between 32,000 and 33,000 of them it stops with
`Cannot allocate memory`, at a `vm.max_map_count` of 65,530. The authors of the
[evaluation](https://arxiv.org/abs/2612.03634) patched Wasmtime with a pool.

## Bytes

| Module | n = 0 | 8 | 64 |
| --- | ---: | ---: | ---: |
| `turn`, split | 3,837 | 4,923 | 12,684 |
| `once`, split | 3,500 | 4,530 | 11,902 |
| `wait`, split | 30,216 | 34,147 | 61,112 |
| `wait`, JSPI | 164 | 167 | 168 |

The split form adds about 140 bytes for each function of the chain. The modules by hand have
384 and 262 bytes, but they call one function again and hold no runtime of Lyren. So their
size shows only that a second stack needs no code for each function.

## Waits for a promise

20,000 waits for an `async` callback, in the same Chromium run:

| Form | n = 0 | 8 | 64 |
| --- | ---: | ---: | ---: |
| [`--wasm-poll`](../../../lyren/build/web/poll.md), generated driver | 3,650 | 4,600 | 12,695 |
| [`--wasm-jspi`](../../../lyren/build/web/jspi.md), generated driver | 865 | 610 | 865 |
| Second stack, [by hand](wait.wat) with a loop of four lines | 385 | 485 | 280 |

The last two rows vary by a factor of two between runs. The driver and its queue are most of
the first one, so this table says what a user waits today, not what splitting costs.
The page replaces timers without a delay by messages. Otherwise a browser holds the yield of
the drivers after every 16 waits back for 4 ms, about 255,000 ns for each wait.

## Where stack switching runs

Read from 30 December 2026 to 1 January 2027. JSPI gives a second stack for waits of the host alone.

| Host | Stack switching | JSPI |
| --- | --- | --- |
| Chromium | 159 behind `--wasm-wasmfx`, [experimental](https://chromium.googlesource.com/v8/v8.git/+/roll/docs/wasm/stack-switching.md), optimizing tier alone | [From 137](https://caniuse.com/wf-wasm-jspi) |
| Firefox | Not exposed. Its JSPI [uses a subset](https://bugzilla.mozilla.org/show_bug.cgi?id=2023217) inside | From 153 |
| Safari | None found | From 27 |
| Node.js 24 | No flag in 24.24.0 (V8 13.6) | [Measured here before](../wasm_async.md#callbacks) |
| Wasmtime | [Tier 3](https://docs.wasmtime.dev/stability-wasm-proposals.html), unfinished, x86-64 Linux alone, off in the release build | No JavaScript |

The proposal is in phase 3 of 5. WASI 0.3 needs none of it, since a component can answer
its host with a callback.

## What the papers add

- Cooper et al., [Evaluating Stack Switching in WebAssembly](https://arxiv.org/abs/2612.03634):
  Asyncify wins up to 5 or 6 frames in V8 and up to 1 or 2 in Wasmtime. Our split code is
  another transformation, with the same shape. Their modules are 15 to 40 % smaller than those of Asyncify.
- Phipps-Costin et al., [Continuing WebAssembly with Effect Handlers](https://arxiv.org/abs/2308.08347):
  one tag and three instructions are enough for our tasks. [turn.wat](turn.wat) uses only these.
- Ma et al., [Zero-Overhead Lexical Effect Handlers](https://cs.uwaterloo.ca/~yizhou/papers/zero-oopsla2025.pdf):
  they search the stack at a request to make the path without one free. Our handlers are
  [links](../../../lyren/coda/suspension.md#links), which a request reaches without a
  continuation. So their problem arises here only for a stored `k`, which the checker refuses.

## When to ask again

Measure again if stack switching is on by default in two browsers, or if Wasmtime has it on
aarch64 and reuses stacks. Until then the depth is the thing to improve: a turn could go to
the innermost state at once and skip the calls above it. That would help all targets, also
those without WebAssembly. We have not tried it.

## Run it

It needs Chromium with the flag, [Binaryen](https://www.npmjs.com/package/binaryen) 134 for
`wasm-as` and Playwright. In Bash at the root of a trusted checkout:

```bash
./x boot
pnpm --dir tests/compiler/wasm/poll install
WASM_AS=/path/to/wasm-as node .x/bench/continuations/run.mjs
```

It takes about a minute. `CHROMIUM` names another browser. [run.mjs](run.mjs) writes the
chain of calls for each depth, and [page.mjs](page.mjs) checks the result of each run, the
number of callbacks and that no turn leaves Wasm. Both sides compile with the optimizing tier
in every run. With the default tiers the times of `turn` split fall
into two groups, by when the better code arrives.

For Wasmtime build the sources of `.work/continuations.*` with 2,000,000 turns and
`--wasm-poll`, and run `--invoke poll NAME.wasm 0` with `-W unknown-imports-default=y`. Call
`main` of `turn.wasm` with the turns and the depth for the other form, with
`-W stack-switching=y,function-references=y,gc=y,exceptions=y`.

Not measured: native programs, aarch64, more than two tasks at once, and memory.
V8 reserves 984 KB for each stack unless a flag says otherwise.
