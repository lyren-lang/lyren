# What a core library needs

[Plan of the standard library](surface.md)

The [plan](surface.md) lists every module and what each one waits for. This page is about
the part of it that ordinary programs reach for first: what the core libraries of Go, Rust
and MoonBit have, what `lyren/std` has of that today, and in which order the rest comes.
Each step ends with programs that measure the new module against these three languages, and
what makes Lyren slow there is repaired before the next step.

Read on 2026-12-26: the standard library of go1.27.5, `core`, `alloc` and `std` of Rust
1.100.1, and `moonbitlang/core` of moon 0.1.20261218.

## Order

| Step | Module | Go | Rust | MoonBit | Why it stands there | State |
| ---: | --- | --- | --- | --- | --- | --- |
| 1 | [`vector`](next/vector.md): search, sort, retain, remove | `slices`, `sort` | `slice`, `Vec` | `array` | Every program keeps items in a row, and the steps below are built on one | done, but for [adding items that move](#what-the-language-lacks) |
| 2 | [`hash_map` and `hash_set`](next/hash_map.md) that change in place | `map` | `HashMap`, `HashSet` | `hashmap`, `hashset` | The [map](next/map.md) is a tree, so each look takes a walk of comparisons and each change new nodes | done, but for [values that are vectors](#what-the-language-lacks) |
| 3 | [`text.builder`](next/builder.md) | `strings.Builder`, `bytes.Buffer` | `String` | `StringBuilder`, `buffer` | A text of many parts copies the first ones again and again | done |
| 4 | [`heap`](next/heap.md) | `container/heap` | `BinaryHeap` | `priority_queue` | Schedulers and searches for the shortest way need the least item over and over | done |
| 5 | [`deque`](next/deque.md) | `container/ring` | `VecDeque` | `deque` | The [queue](next/queue.md) makes a cell for each item and takes from one end alone | done |
| 6 | [`checksum`](next/checksum.md), [`encoding.base64`](next/encoding.md#base64), [`encoding.csv`](next/csv.md), [`encoding.json`](next/json.md) | `encoding/...`, `hash/crc32` | none | `encoding/...`, `json` | Programs trade data with others | done |
| 7 | `num.big` | `math/big` | none | `bigint` | [Exact numbers](next/exact.md) stop at 128 bits | next |
| 8 | `testing.sample`, `testing.bench` | `testing/quick`, `testing.B` | none | `quickcheck`, `bench` | The programs that measure the steps above keep their own clocks | |

What the three have and `lyren/std` has too: options and results, orders, lists, sets and
maps in order, queues, texts with `split`, `trim` and `replace`, reading and writing of
numbers, bits, mathematics, random numbers, times, paths and files. The
[index of the modules](next/README.md) names them.

What stays out: a type of its own for shared cells (`Rc`, `Ref`), since a loan does most of
that, and `lazy`, which [functional.md](functional.md) decides.

## Speed

The [programs](../../.x/bench/std/README.md) do the same work in each language and have to
print the same line. The times are for a whole process on Linux x86-64, the lowest of 7 and
in brackets the median, in milliseconds.

| Program | Lyren | Go | Rust | MoonBit |
| --- | ---: | ---: | ---: | ---: |
| `sort`: `sort_unstable` of 1,000,000 numbers | 183.8 (225.5) | 137.7 (146.1) | 20.6 (26.9) | 105.9 (109.6) |
| `stable`: `sort` of 500,000 records by a key | 233.5 (262.8) | 133.8 (168.4) | 9.6 (10.7) | 103.3 (108.7) |
| `search`: 2,000,000 searches in 100,000 numbers | 231.6 (241.7) | 229.5 (232.8) | 33.6 (36.6) | 264.2 (272.1) |
| `sweep`: `retain`, `reverse`, `rotate` and `dedup` of 3,000,000 numbers | 64.5 (66.4) | 77.9 (83.7) | 21.6 (25.5) | 31.0 (33.4) |
| `tally`: 4,000,000 counts of 500,000 numbers in a map, then looks and removals | 339.8 (366.6) | 245.4 (274.1) | 172.9 (192.2) | 287.9 (315.6) |
| `names`: 3,000,000 looks for texts in a map of 200,000 | 868.1 (985.2) | 492.4 (522.9) | 792.5 (844.9) | 651.0 (666.2) |
| `lines`: a text of 1,500,000 lines of words and a number | 125.7 (129.8) | 180.1 (238.8) | 41.8 (42.8) | 158.7 (166.1) |
| `timers`: 2,000,000 times the first of 100,000 numbers out of a heap and a later one in | 199.7 (203.4) | 410.2 (424.2) | 94.6 (100.9) | 689.7 (714.5) |
| `window`: the greatest of each 1,000 neighbors among 4,000,000 numbers, then 4,000,000 times the first of 100,000 to the end | 131.8 (133.9) | 52.3 (56.6) | 46.6 (48.2) | 96.2 (135.7) |
| `sums`: the CRC-32 and the Adler-32 of 64,000,000 bytes | 139.9 (142.2) | 28.6 (29.9) | 159.6 (160.6) | 168.0 (169.6) |
| `letters`: 3,000,000 bytes as Base64 and back, 16 times | 180.4 (197.5) | 71.3 (73.4) | | 917.1 (945.2) |
| `rows`: a CSV table of 500,000 rows with five cells, written and read | 319.6 (338.2) | 234.7 (254.3) | | 301.0 (335.5) |
| `documents`: a JSON text of 100,000 objects, read, added up and written again | 291.8 (314.8) | 424.3 (459.7) | | 235.4 (256.5) |

The library of Rust has neither checksums nor encodings, and that of MoonBit no checksums.
Their `sums` are loops with a table of 256 numbers.

Before step 1 the first four took 1,409, 2,153, 2,297 and 276 ms. The reports on
[step 1](../../.x/bench/performance.md#a-vector-in-place--2026-12-26),
[step 2](../../.x/bench/performance.md#a-map-in-place--2026-12-26),
[step 3](../../.x/bench/performance.md#a-text-that-grows--2026-12-26),
[step 4](../../.x/bench/optimizer.md#the-first-of-many--2026-12-26),
[step 5](../../.x/bench/optimizer.md#a-row-with-two-ends--2026-12-26) and
[step 6](../../.x/bench/optimizer.md#data-for-others--2026-12-26) say what changed.

What is left, in the order of what it costs:

- Each access to the memory compares the address with its end, and a function asks whether
  the stack has room unless that [is sure](../../coda/graph/frames.md#room-that-surely-is-there).
- `deque` keeps its first slot and its size in the memory, as each record behind a `mut` is
  kept, and reads and writes both for each push and pop.
- The order is a function that the sort calls for each pair. Coda writes only functions of
  a few blocks in place of a call, and a comparison of two loans has more.
- `sort` turns neighbors round in place, where the other three merge through a second
  array.
- `heap` lets two items trade places on each level. Rust keeps the one that moves aside and
  writes it once, at its place.
- `view` of a builder reads the whole text to see that it is UTF-8, although nothing else
  can be in there. A million bytes of ASCII take 0.1 ms.
- A number from a table takes a shift, an addition and a load, where the processor has one
  instruction for all three. `sums` reads eight of them for each four bytes. Go has the
  processor multiply polynomials there.
- A hash of a text asks for each byte by its number, and each of these calls looks up where
  the text stands and how long it is.

## What the language lacks

- **A name for `alloc_error`.** `vector.push` gives an element back with its cause when
  storage is refused. A function that pushes several has no type to say so, and that keeps
  `insert`, `split_off` and an `extend` for items that move out of step 1. Items that copy
  have [`vector.append`](../elaborate/vectors.md) since step 3. The maps of step 2 drop
  what does not fit and fail with `oom`.
- **Vectors in a container.** An item that is a vector or has one in it is an `unsupported
  region`, in a vector of vectors as in `hash_map u32 (vector u32)`. The type of the
  container has [no place](../elaborate/vectors.md) for the provider that serves the inner
  one. So a program cannot group items under a key yet.
- **A letter for a loan of a box.** `texts |> by (| (x : ref string) -> string.view x)`
  orders texts, and `a` is `ref string` in it. A native program has no instance for a
  `ref (box u32)`, so an order by what a box holds has to be written out. A loan of a
  record works.
- **A `mut` loan in an option.** A pattern gives no `mut` loan of what an `option` holds, so
  `deque` has `replace` and no `update`.
- **A row of its own.** A generic function that makes an arena and a vector in it cannot
  give that vector on to another generic function, which is an `unsupported region`. So
  [json](next/encoding/json.lyr) makes the vector where the type of its items is known.
- **A constructor as a function.** `f 3` with `round` for `f`, a constructor with a payload,
  runs in the evaluator alone. A native program needs `(| n -> round n)`.
- **A text with a hole as a `str`.** `parse "${n}"` is unsupported where `parse` takes a
  `str`, since nothing would own the text. A `let` gives it a name, and `string.view` lends
  it.
- **Long programs.** A unit has at most 32,760 [nodes](../syntax/README.md#limits-and-cost),
  and `json` with all that it imports had 30,600. Since step 6 a long unit goes
  [without what it does not name](../build/next.md#modules-and-files).
- **Long chains.** The checker reads a declaration where it is first used, at most 16 within
  one another. `lyr lint` wants each function below its first caller, so a module can have
  no longer chain of calls. A check in the order of the
  [groups](../elaborate/recursion.md) would need no limit.
- **More instances.** A program has at most 192
  [instances](../generate/limits.md) of generic functions. One that sorts by many orders
  written where they are used reaches that. With its declarations they share 512 rows, of
  which JSON takes 297, and all the modules of step 6 with a map 500.
- **Truth values in a text.** `"${b}"` reads numbers and texts, but no `bool`.
