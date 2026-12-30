# Are We Fast Yet

[Benchmarks](../README.md)

[Are We Fast Yet](https://github.com/smarr/are-we-fast-yet) of Stefan Marr compares
compilers by programs that do the same work in the same way in each language. These are
12 of its 14 benchmarks in Lyren, after the JavaScript of commit `18be356`. DeltaBlue and
Richards are not here, since no open license for them was found. Each program runs as many
iterations as the `rebench.conf` of the original asks for, checks the answers as that does
and prints a line that depends on them.

| Program | Work | Iterations |
| --- | --- | ---: |
| `json` | A reader of JSON for the 25,820 bytes of [request.json](request.json) | 100 |
| `cd` | Collisions among aircraft, with [red-black trees](red_black.lyr) | 250 |
| `havlak` | The loops of a control flow graph, with a [dictionary](numbers.lyr) | 1,500 |
| `bounce` | Balls in a box | 1,500 |
| `list` | Recursion on linked lists | 1,500 |
| `mandelbrot` | Floating numbers in a loop | 500 |
| `nbody` | Floating numbers in records | 250,000 |
| `permute` | The orders of seven numbers | 1,000 |
| `queens` | Eight queens on a board | 1,000 |
| `sieve` | Prime numbers | 3,000 |
| `storage` | A tree of arrays | 1,000 |
| `towers` | The towers of Hanoi | 600 |

[som.lyr](som.lyr) is what they need of the small library of collections that the original
brings along, since a comparison of compilers leaves out the libraries of the languages.

## Run them

The [package](.config.lyr) selects Full for the programs and their local
libraries. [report.lyr](report.lyr) supplies the build arguments and version
windows. The [native host](../awfy_host.lyr) still uses S0 for the clock,
record storage and separate process streams. From the root of the repository
on Linux x86-64, after `./x boot`, run:

```sh
work=$(mktemp -d)
tools=$(dirname "$(cat .work/boot-path)")
bash .x/join.sh --tools "$tools/workspace-tools" -- \
  .x/bench/report_imports.lyr .x/bench/awfy_imports.lyr \
  lyren/build/native/records.lyr .x/native_host.lyr \
  .x/bench/record_answer.lyr .x/bench/awfy_host.lyr |
  "$tools/bind" | "$tools/link" > "$work/report"
chmod 700 "$work/report"
"$work/report" "$tools/lyr" "$work" 5
```

The last number is how many times each program runs. The report stops at a wrong answer.
Check a program directly with `"$tools/lyr" check .x/bench/awfy/json.lyr`.
Run `"$tools/lyr" exec --native .x/bench/awfy/check_report.lyr` and repeat
with `--interpret` to check the version windows, including a failed command.

To check that a round still does all its work, try these changes in separate
scratch copies and build each with `lyr build --dialect full`.

- In [sieve.lyr](sieve.lyr), change the 125 batches of 40 flags to 124 or 126.
  Both must print `Sieve 0`. An extra batch leaves the first 5,000 flags and the
  count of 669 primes unchanged.
- Copy [som.lyr](som.lyr) beside [json.lyr](json.lyr). In `benchmark`, give
  `letters` alone a separate `arena 256`. With [request.json](request.json) on
  standard input, expect `Json 0`. The reader can still count 156 operations
  when the arena refuses to store part of a string.

The other languages stand beside these programs if you build them first. Take those whose
compiler you have. A column stays empty without its program.

```sh
git clone https://github.com/smarr/are-we-fast-yet "$work/original"
git -C "$work/original" checkout 18be3568b637d26f84fb6b2d2aa108436cd7cfb9
CXX=g++ OPT=-O3 bash "$work/original/benchmarks/C++/build.sh"

git clone --depth 1 --branch v1.0.0 \
  https://github.com/wogikaze/are-we-fast-yet-ports "$work/ports"
for language in rust go zig moonbit; do sh "$work/ports/$language/build.sh"; done

"$work/report" "$tools/lyr" "$work" 5 "$work/original" "$work/ports"
```

The report starts with the version of each compiler and each checkout. That of C++ is the
`g++` in `PATH`.

The original brings C++ and the JavaScript that `node` runs. It has no Rust, Go, Zig or
MoonBit, so we [translated](https://github.com/wogikaze/are-we-fast-yet-ports) the same 12
programs. They have a repository of their own, since this one takes no more sources in
other languages.

The [column selector](../core/programs.lyr) chooses the checkout for both
the harness and its version. Without the ports checkout the four port
columns stay empty. Check the column order and missing checkouts with
`"$(cat .work/boot-path)" exec --dialect full .x/bench/core/check_programs.lyr`.

A cell has the lowest time in milliseconds and in brackets the median. That of Lyren goes
from the start of the process to its end. The others measure their benchmark alone, so the
start of Node does not count. Each process runs the benchmark once, which gives a compiler
that works while the program runs little time to warm up.

These are the medians of five runs on 2026-12-27 under WSL2, with g++ 11.4 `-O3`, rustc 1.90
`-C opt-level=3`, Go 1.27.5, Zig 0.17.1 `-O ReleaseFast`, moon 0.1.20261218 `--release` for
native code and Node 26.12.1. C++ and Zig check no bounds this way, and the others do:

| Benchmark | Lyren | C++ | Rust | Go | Zig | MoonBit | Node |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| `json` | 436.5 | 123.0 | 20.8 | 25.7 | 23.3 | 15.9 | 57.0 |
| `cd` | 1120.0 | 33.3 | 29.8 | 70.7 | 27.6 | 80.2 | 115.3 |
| `havlak` | 212.6 | 102.8 | 49.4 | 141.8 | 33.8 | 168.3 | 228.6 |
| `bounce` | 175.3 | 10.8 | 12.2 | 27.9 | 12.5 | 19.2 | 41.7 |
| `list` | 85.4 | 18.5 | 22.8 | 19.1 | 20.6 | 95.7 | 46.5 |
| `mandelbrot` | 869.6 | 34.0 | 34.2 | 34.3 | 34.2 | 34.7 | 40.7 |
| `nbody` | 5615.9 | 27.2 | 10.5 | 18.4 | 9.7 | 16.5 | 28.1 |
| `permute` | 54.8 | 21.5 | 23.5 | 25.7 | 21.3 | 25.7 | 51.2 |
| `queens` | 49.9 | 11.9 | 10.5 | 14.5 | 5.1 | 13.1 | 35.8 |
| `sieve` | 81.2 | 19.6 | 15.7 | 33.3 | 16.8 | 28.8 | 65.3 |
| `storage` | 413.4 | 196.7 | 244.5 | 294.8 | 79.6 | 146.0 | 101.5 |
| `towers` | 152.5 | 10.9 | 18.1 | 17.9 | 9.9 | 44.6 | 46.5 |

`mandelbrot`, `nbody` and `cd` computed in software at the time of this table. They have
[instructions of the machine](../../../coda/lift/README.md#floating-numbers) since
[then](../native.md#floating-numbers-in-hardware--2026-12-27). The square root in
`nbody` and `cd` is still
[a function of the library](../../../lyren/std/next/math.md#cost).

## Where they differ

The structure of a program and the order of its arithmetic are those of the original. Lyren
asks for some differences, and a comparison should know them:

- Objects that name each other are rows of a vec, and a name is a place in it. No item
  of a vec could hold another vec when these programs came here, so the lists of a
  program share one vec of words.
- Havlak and CD keep one finder and one radar and empty them, where the original makes new
  ones each time.
- Havlak numbers its blocks with a path of its own, where the original calls itself. About
  [1,900 calls](../../../lyren/build/next.md#native-programs) can wait for one another here.
- The vecs of `sieve` and `storage` get their items by `vec.append`: 40 at a time in
  `sieve`, and in `storage` all of a leaf at once. The original asks for the whole array.
  `permute`, `queens`, `towers` and `nbody` have arrays of the lengths that the original
  gives them.
- The functions of `permute`, `queens` and `towers` ask for
  [proofs](../../../lyren/elaborate/propositions.md) that their numbers are below these
  lengths, as in `{h @ 0 : c < 8}`. The checker finds them at each call, so no such access
  has a check when the program runs. In `sieve` and `nbody` the comparison that ends a loop
  is the proof for the access behind it. `sieve` counts places for that and not numbers. An
  access in Go or in safe Rust has a check unless their compilers find the same.
- The same proofs bound how many calls of `permute`, `queens` and `move_disks` of
  `towers` nest. See [fixed frame bounds](../../../lyren/coda/depth.md).
  `towers` counts the height of a pile along its calls, where the port first added one
  behind each call. The original has no such function.
- `json` appends a part of its text to a string at once, as the original does.
- `sieve` and `bounce` lend their arrays as slices for the whole run, and `json` lends its
  text. An array of C++ or a slice of Rust says the same: nothing in the run
  makes it longer or puts it elsewhere. A slice is an address and a length in registers. Those
  of a vec are in the memory, and each store into an item could have changed them.
- `json` reads its text from the standard input before it starts. As a literal in the
  source it is longer than what Coda takes, `G9` in
  [its limits](../../../coda/graph/README.md), and `lyr build` would go on without Coda.
- The tree of CD cannot take a key out, since no aircraft ever leaves.

To add a program write it here and put its name, its call and its answer into
[report.lyr](report.lyr). The checker nests the check of a function inside that of its
caller, down to a limit. CD reaches it, so its [geometry](geometry.lyr) is a module of its
own, which is checked before.

## License

These are translations, and [LICENSE.txt](LICENSE.txt) has the notices of the originals.
