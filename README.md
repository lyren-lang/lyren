# Lyren

<p align="center">
  <img src="site/public/assets/strings.jpg" width="660"
       alt="Lyren — The fabric of computation. Ivory and blue strings frame the stars of Lyra.">
</p>

<p align="center">
  <a href="https://lyren.cc/learn/reading/">Documentation</a> ·
  <a href="https://lyren.cc/ja/learn/reading/">日本語ドキュメント</a> ·
  <a href="#get-started">Get started</a> ·
  <a href="lyren/examples/README.md">Examples</a> ·
  <a href="site/README.md">Web Playground</a> ·
  <a href="https://github.com/ubugeeei-prod/lyren/releases">Nightlies</a> ·
  <a href="lyren/.x/spec/README.md">Specification</a> ·
  <a href=".github/START_HERE.md">Contribute</a>
</p>

**Lyren is a functional language for systems programming.** Values have one owner and
can be borrowed. The type of a function names its effects. The compiler proves bounds
from the conditions of a program and compiles it to native code.

> **Pre-alpha.** Small programs run today. The full language, the dependent
> checker and the self-hosting bootstrap still have [different entry points](#what-works-today).

## A first look

The packet declares a length of 300 in its first two bytes. Give the parser the
whole header, then lend it just one byte.

```lyren full
let env.core.(
  array.(array, slice),
  mem.(ref),
  num.(u8, u16),
  option.(none, option, some),
  text.(string),
)
let env.std.io.(println)

let main :=
  | () ->
    let packet : array u8 4 := [1, 44, 7, 9]
    println (told packet[0..4])
    println (told packet[0..1])

let told : ref (slice u8) -> string :=
  | packet -> match length packet with
    | some n -> "the frame has ${n} bytes"
    | none   -> "the packet is too short"

let length : ref (slice u8) -> option u16 :=
  | xs when 2 ≤ slice.len xs -> some ((u16 xs[0] << 8) | u16 xs[1])
  | _                        -> none
```

```text
the frame has 300 bytes
the packet is too short
```

The guard proves both reads safe on the first branch. The second branch
handles the short slice. Both slices borrow the original array.

Weaken the guard by one and the compiler points to the second read.

```diff
- | xs when 2 ≤ slice.len xs -> some ((u16 xs[0] << 8) | u16 xs[1])
+ | xs when 1 ≤ slice.len xs -> some ((u16 xs[0] << 8) | u16 xs[1])
```

> `error[N30]` Nothing shows that the index 1 is below the length of xs.

[Run the parser](lyren/compiler/examples/next/frames.lyr) ·
[Read the rejected version](lyren/compiler/examples/next/reject/frames.lyr) ·
[See the compiler output](lyren/compiler/examples/next/transcript.txt)

[Syntax](#clauses) · [Effects](#effects-in-the-type) ·
[Memory](#memory-without-a-collector) · [Types and proofs](#dependent-types-and-proofs) ·
[Self-hosting](#self-hosting) · [Builds](#build-time-and-disk-use)

## Clauses

Two tasks square their arguments. Each [`spawn`](lyren/.x/spec/29-concurrency.md#spawning-a-task)
gives a future to the enclosing scope before either result is awaited.

```lyren full
let env.core.(
  effect.(log),
  num.(u32),
  task.(future, scope, spawn),
  text.(string),
)
let env.std.io.(println)

let main :=
  | () -> with scope
    let left  := spawn (future (work "left"  3))
    let right := spawn (future (work "right" 4))
    left.await + right.await

let work : string -> u32 -> u32 / log :=
  | name n ->
    println "${name} works"
    n * n
```

[This program](lyren/compiler/examples/next/tasks.lyr) returns **25**.
The `|` that introduced the two cases of `length` also introduces function
bodies, variants of a type and the cases of an effect handler. The type
of `work` says exactly which effect the caller must account for.

## Effects in the type

Whatever a function does besides returning a result appears after the slash in its type.
Here it asks for a tax rate, and the caller answers:

```lyren full
let env.core.(arith.(div), num.(u32))
let env.std.io.(println)

let main :=
  | () ->
    let japan := with taxed 10
      total 200
    let germany := with taxed 19
      total 200
    println "Japan:   ${japan}"
    println "Germany: ${germany}"

let total : u32 -> u32 / rate :=
  | net -> net + div (net * rate ()) 100

let rate : () -> u32 / rate

let taxed : u32 -> (() -> a / (rate, e)) -> a / e :=
  | percent -> (
    | (rate () k) -> k percent
    | x           -> x
  )
```

- **No hidden control flow.** Without the `/ rate` the compiler refuses `total`.
- **One mechanism.** [Failures](lyren/compiler/examples/next/failures.lyr),
  [tasks](lyren/compiler/examples/next/tasks.lyr), state and allocation stand in the same
  row. A failure needs no exception, and a task cannot outlive its scope.
- **Yours to define.** `rate` is no part of the language. A test can answer it with
  another handler and leave `total` as it is.

This is [effects.lyr](lyren/compiler/examples/next/effects.lyr), and it compiles to a
native program. [Operations and handlers](lyren/elaborate/handlers.md) has the limits.

## Memory without a collector

Here the compiler builds a four-entry Gray code table. Only the four values
`[0, 1, 3, 2]` need to survive into the program.

```lyren full
let env.core.(array.(array), num.(u32))

let codes : array u32 4 := comptime [gray 0, gray 1, gray 2, gray 3]

let gray : u32 -> u32 :=
  | n -> n ^ (n >> 1)
```

- **One owner.** A value is dropped when its owner goes out of scope, in a fixed order. There is no
  garbage collector and no reference count. A loan reads or changes the value
  meanwhile, and [using it after a move](lyren/compiler/examples/next/reject/owners.lyr)
  does not compile.
- **You say where memory comes from.** `with alloc scratch` serves each allocation of the
  block below it from [an arena](lyren/compiler/examples/next/arenas.lyr), which gives
  everything back at once.
- **What needs no memory takes none.** Tuples, records and functions held in a value
  are plain machine words. A function that ends by calling itself runs in one frame.
- **Work moves to the compiler.** `comptime` leaves [a finished
  table](lyren/compiler/examples/next/tables.lyr) in the program, and a proved bound
  leaves no check.

Still to come are updates in place for a value with one owner, and results that are built
where the caller wants them. The [plan](coda/optimizations/memory.md) compares 21 such
optimizations with LLVM, MLIR, V8, JavaScriptCore, Cranelift and Zig.

## Dependent types and proofs

A vector counts its elements in its type. Concatenate two vectors in both
orders. The implementation computes a length of `(m + n) + (n + m)`.
The result type promises `2 * (n + m)`. The dependent checker verifies
that they agree for every pair of lengths.

<p align="center">
  <img src="site/vectors.svg" width="720"
       alt="The pair 7, 8 and the singleton 9 become the six elements 7, 8, 9, 9, 7, 8.">
</p>

```lyren
let env.core.num.(nat, u32)
let env.core.universe.(type)

let doubled :
  ∀ {a : type 0} {m : nat} -> vec a m -> ∀ {n : nat} -> vec a n ->
    vec a (2 * (n + m)) :=
  | xs ys -> append (append xs ys) (append ys xs)

let pair : vec u32 2 := cons (7, cons (8, nil))

let one : vec u32 1 := cons (9, nil)

let six : vec u32 6 := doubled pair one
```

Change the final `6` to `5` and the declaration fails to type-check.
[Read the vector definition and proof](lyren/compiler/examples/dependent/numbers.lyr) ·
[See the diagram source](site/ui/vector.lyr)

The same checker accepts a polynomial identity by normalization.

```lyren
let env.core.num.(nat)
let env.core.proof.(refl)

let square : ∀ (m n : nat) -> (m + n) * (m + n) = m * m + 2 * m * n + n * n :=
  | m n -> refl
```

- **Universes.** A type is a value, so it has a type: `u32 : type 0`, `type 0 : type 1`
  and so on. One [`twice`](lyren/compiler/examples/dependent/levels.lyr) over a level `u`
  repeats a function on numbers and one on types.
- **Equality you can compute with.** Proofs of `x = y` are
  [cubical paths](lyren/compiler/examples/dependent/paths.lyr). Two functions with equal
  results are equal, and a type can have [paths of its
  own](lyren/compiler/examples/dependent/circle.lyr), as the circle has.
- **Nothing left at run time.** Proofs, levels and types [leave no
  code](lyren/compiler/dependent/polymorphism.md).

These examples use the [dependent checker](#what-works-today). For propositions
as types, start with [logic.lyr](lyren/compiler/examples/dependent/logic.lyr).

## Self-hosting

The compiler, the build system, the test runner, the formatter, the language server and
the optimizer are written in Lyren, and a boot needs no other compiler. It starts from
two small files: a 171 KB image of the compiler, and a translator to machine code, which
is 71 KB on Linux. From there it compiles the whole toolchain from the sources of your
checkout. The compiler compiles itself on the way, and that must produce [the same image
again](lyren/bootstrap/c0/core/README.md#rebuild-the-compiler), byte for byte.

## Build time and disk use

| Step | Time |
| --- | ---: |
| `./x boot` in a fresh checkout, the whole toolchain from source | 12 s |
| `lyr build` of all 63 programs of this workspace | 1.7 s |
| The same after a change in one file, or in none | 0.1 s |
| `lyr check` of the example above | 0.03 s |

Measured on 25 December 2026 on an Apple M5 Pro that had other work to do.

- **Nothing is built twice.** A product is used again if its whole input is the same,
  byte for byte and not only by a hash. All others build side by side.
- **Bounded disk use.** After those steps `.work` took 37 MB. What lyr keeps there has
  a [budget](lyren/build/README.md#budget-of-the-cache), 512 MiB unless you set another
  one, and what was not used for the longest time goes first.
- **Little memory.** Building the compiler peaks at 2.2 MB. CI has a
  [ceiling](.x/resources.lyr) for that, for the size of each tool and for the storage.
- **Small programs.** `frames` above compiles to an 85 KB native binary.

## Get started

[Linux x86-64 nightlies](https://github.com/ubugeeei-prod/lyren/releases) use
`nightly-YYYY-MM-DD.N`. The [release guide](.x/nightly/README.md) explains
how to verify a download, try the examples and identify the exact commit.

With [Nix](https://nixos.org/download/) on Apple silicon or Linux x86-64, try
`lyr` without a checkout. On a Mac install the Xcode Command Line Tools first.

```sh
lyren=tarball+https://github.com/ubugeeei-prod/lyren/archive/refs/heads/main.tar.gz
nix run "$lyren" -- new hello
cd hello
nix shell "$lyren" -c lyr check
nix shell "$lyren" -c lyr build
nix shell "$lyren" -c lyr run
nix shell "$lyren" -c lyr test
```

`lyr run` reuses the build and prints `Hello, hello!`. The default
[`dev` profile](lyren/build/README.md#native-binaries-in-new-projects) builds
a native executable. Run `lyr test` to check the two greetings in the suite.
See [the Nix guide](.x/setup.md#with-nix) to pin the compiler in another flake.

Use a checkout that you trust, since a build runs its tasks without a sandbox.

| System | Before the first boot |
| --- | --- |
| NixOS on x86-64, or Nix on Linux x86-64 and Apple silicon | `./x dev` opens the development shell |
| Mac with Apple silicon | `xcode-select --install` |
| Linux on x86-64 | Bash, Git and GNU coreutils, wherever the system keeps them |
| Windows on x86-64 | `wsl --install`, then `./x.ps1` in place of `./x` |

Build the toolchain and try the packet example from the repository root.

```sh
./x boot
lyr=$(cat .work/boot-path)
"$lyr" run lyren/compiler/examples/next/frames.lyr
"$lyr" run --interpret lyren/compiler/examples/next/frames.lyr
```

In the full dialect, `run` compiles ahead of time (AOT) and runs the native
program. The second command uses the [reference evaluator](lyren/interpret/).
Both report a 300-byte frame and a short packet. If the compiler cannot build
a program, `run` stops. Use `--interpret` explicitly to try the evaluator.

The [setup guide](.x/setup.md) has the details of each system, other linkers and what to
do if a boot fails.

## Everyday commands

| Command | What it does |
| --- | --- |
| `./x` | List all tasks |
| `./x boot` | Build the toolchain again after a pull |
| `./x check` | Run lint and tests side by side |
| `./x build` | Build every program of the workspace |
| `lyr check` | Check the project without running it |
| `lyr run` | Build and run the only binary in the current package or workspace |
| `lyr run --bin NAME` | Choose a binary by name |
| `lyr build` | Build the binaries without running them |
| `lyr test` | Run the project's tests |
| `lyr task NAME` | Run a [configured task](lyren/build/README.md#tasks) and its prerequisites |
| `lyr check FILE.lyr` | Check a file without running it |
| `lyr run FILE.lyr -- ARG` | Run a file and pass one argument to the program |
| `lyr run --interpret FILE.lyr` | Evaluate a full-dialect file |
| `lyr build FILE.lyr` | Compile a full-dialect file to a native program |
| `lyr test FILE.lyr` | Run a test suite |
| `lyr fmt --write FILE` | Format a file in place |
| `lyr fix --write FILE` | Add missing [imports](lyren/build/next.md#missing-imports) to a file |
| `lyr expand FILE` | Show what its [macros and operators](lyren/elaborate/expansions.md) stand for |
| `lyr complete LINE COLUMN FILE` | Show in-scope [completions](lyren/lsp/completion.md) for a name |
| `lyr reparse OLD NEW` | Show which declarations an [edit leaves alone](lyren/syntax/reread.md) |
| `lyr new NAME` | Start a [project](lyren/build/README.md#native-binaries-in-new-projects) |
| `lyr editor setup` | Connect [your editor](lyren/editors/README.md) |
| `lyr dap` | Let an editor [debug a full-dialect program](lyren/cli/dap.md) |

## What works today

The language arrives in three parts, which are still separate:

| Part | Try it with | Today |
| --- | --- | --- |
| The [language of the design](lyren/build/next.md), as above | `lyr new`, or `dialect := full` in a [package](lyren/build/next.md#dialects) | Checks, runs and compiles small programs. It says `Not checked yet` about the rest. |
| [Dependent types and proofs](lyren/compiler/dependent/README.md) | `check --dependent` | Checks proofs, also with cubical paths. It is not joined with the part above yet. |
| [S0](lyren/.x/spec/s0/README.md), a small subset | `dialect := s0` | Bootstraps the compiler and runs in the browser editor. |

The [template queue](lyren/compiler/macros/queue/slots.lyr),
[reactive graph](lyren/std/reactive/signal.lyr), [cache policy](lyren/std/web/policy/cache.lyr)
and [animation curves](site/core/motion.lyr) use the full dialect. The build
lowers these modules to the bootstrap representation before native and Wasm emission.

[Coverage](.x/coverage.md) counts the rules that have tests, and
[Start here](.github/START_HERE.md) lists what is missing.

## Find your way

| Folder | What is inside |
| --- | --- |
| [lyren/compiler](lyren/compiler/README.md) | The bootstrap compiler, the proof checker and the examples |
| [lyren/elaborate](lyren/elaborate/README.md) | The checker of the language: types, ownership and effects |
| [lyren/std](lyren/std/README.md) | The standard library |
| [coda](coda/README.md) | The intermediate representation, its optimizer and the machine code |
| [tono](tono/README.md) | The solver that proves bounds |
| [lyren/lsp](lyren/lsp/README.md) | The language server |
| [tests](tests/README.md) | The test corpus |

## Read more

- **The language:** [design notes](lyren/.x/spec/00-design.md),
  [specification](lyren/.x/spec/README.md), [decisions](lyren/.x/spec/37-decisions.md)
  and [open questions](lyren/.x/spec/39-open.md)
- **Speed:** [goals](.x/bench/performance.md) and [benchmarks](.x/bench/)
- **Working on Lyren:** [start here](.github/START_HERE.md),
  [contributing](.github/CONTRIBUTING.md), [principles](.github/ENGINEERING.md) and
  [workflows for people and agents](AGENTS.md#select-the-work)
- **People:** [contributors](https://lyren.cc/contributors/)
- **Security:** [private reports](.github/SECURITY.md)
- [Japanese design book](lyren/.x/book/language-design.html) (download and open locally)

The name joins *lyre* with the end of *seven*, for the seven languages it started from:
Rust, OCaml, Lean, Cubical Agda, Haskell, MoonBit and Go.

## License

Lyren is under the [Apache License 2.0](LICENSE). Data from the Unicode Character Database,
in the [tables](lyren/std/text/unicode/README.md#licence) of the standard library and in
its tests, is under the [Unicode License
V3](lyren/std/text/unicode/tables/LICENSE.txt).
