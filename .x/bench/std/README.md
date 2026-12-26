# The speed of the library

[Benchmarks](../README.md)

Each program here makes its input itself, does its work with
[env.std.vector](../../../lyren/std/next/vector.md),
[env.std.hash_map](../../../lyren/std/next/hash_map.md),
[env.std.text.builder](../../../lyren/std/next/builder.md),
[env.std.heap](../../../lyren/std/next/heap.md),
[env.std.deque](../../../lyren/std/next/deque.md),
[env.std.checksum](../../../lyren/std/next/checksum.md) or
[env.std.encoding](../../../lyren/std/next/encoding.md) and prints a line that depends on
every item. The report times them, alone or beside the same programs in three other languages. It
stops if two programs of one name print different lines.

| Program | Work | Lyren | Go | Rust | MoonBit |
| --- | --- | --- | --- | --- | --- |
| `sort` | 1,000,000 numbers in no order | `sort_unstable` | `slices.SortFunc` | `sort_unstable_by` | `sort_by` |
| `stable` | 500,000 records by a key that many share | `sort` | `slices.SortStableFunc` | `sort_by` | `stable_sort_by` |
| `search` | 2,000,000 searches in 100,000 numbers | `search` | `slices.BinarySearchFunc` | `binary_search_by` | `binary_search_by` |
| `sweep` | 3,000,000 numbers: keep some, turn round, rotate, drop neighbors | `retain`, `reverse`, `rotate`, `dedup` | `slices`, three `Reverse` to rotate | `Vec` | `Array`, a loop to rotate |
| `tally` | 4,000,000 counts of 500,000 numbers, 1,000,000 looks, every third key out, 1,000,000 more counts | `update`, `get`, `remove` | `map` | `HashMap` | `HashMap` |
| `names` | 3,000,000 looks for texts among 200,000 that are there and as many that are not | `insert`, `get` | `map` | `HashMap` | `HashMap` |
| `lines` | 1,500,000 lines of words and a number in one text, then a search from its end | `add`, `add_u64`, `text.cut_last` | `strings.Builder`, `strconv` | `String`, `write!` | `StringBuilder` |
| `timers` | 100,000 numbers in a heap, 2,000,000 times the first one out and a later one in, then all out | `push`, `pop` | `container/heap` | `BinaryHeap` of `Reverse` | `PriorityQueue` |
| `window` | The greatest of each 1,000 neighbors among 4,000,000 numbers, then 4,000,000 times the first of 100,000 waiting numbers to the end | `push_back`, `pop_front`, `pop_back`, `first`, `last` | a ring in a slice, written out | `VecDeque` | `Deque` |
| `sums` | The CRC-32 and the Adler-32 of 64,000,000 bytes, 4,000,000 at a time | `crc32.add`, `adler32.add` | `hash/crc32`, `hash/adler32` | loops of its own | loops of its own |
| `letters` | 3,000,000 bytes as Base64 and back, 16 times | `base64.add`, `base64.into` | `encoding/base64` | | `encoding/base64` |
| `rows` | A table of 500,000 rows with five cells as CSV, then the bytes and the numbers of all cells | `csv.add`, `csv.fold` | `encoding/csv` | | `encoding/csv` |
| `documents` | A JSON text of 100,000 objects as a value, the sum of a number in each, and the value as a text | `json.parse`, `json.member`, `json.encode` | `encoding/json` | | `json` |

All take the order or the test as a function, as programs with records do, and the
maps of the other three hash as they do by default. Run the report
from the root of the repository on Linux x86-64.

```sh
work=$(mktemp -d)
tools=$(dirname "$(cat .work/boot-path)")
bash .x/join.sh lyren/build/native/records.lyr .x/native_host.lyr \
  .x/bench/std/report.lyr | "$tools/bind" | "$tools/link" > "$work/report"
chmod 700 "$work/report"
"$work/report" "$tools/lyr" "$work" 7
```

The last number is how many times each program runs. In each round every program runs
once, and the first one in the round changes. One round more comes first and does not
count. A cell has the
lowest time in milliseconds and in brackets the median, from the start of the process to
its end.

The repository takes [no more sources](../../languages/README.md#where-it-runs) in other
languages, so the programs to compare with stand elsewhere. Give their folder behind the
number, and the names of some programs behind that, as in `7 "$others" sort stable`. The
folder has `go/sort.go`, `rust/sort.rs` and `moonbit/sort/main.mbt`, and the same for the
other names. Each has the numbers of the Lyren program, the seeds and the steps of the
generator included, and uses what the table above names. A column stays empty without a
folder, without the compiler or where the folder has no file for a name, since the library
of that language has nothing to compare. The latest table comes from `go build` of go1.27.5,
`rustc -O` 1.100.1 and `moon build --target native --release` of moon 0.1.20261218.

[core.md](../../../lyren/std/core.md#speed) has that table.
The reports tell what changed it for
[vectors](../performance.md#a-vector-in-place--2026-12-26), for
[maps](../performance.md#a-map-in-place--2026-12-26) and
[their keys](../performance.md#a-row-of-texts-in-place--2026-12-26), for
[texts](../performance.md#a-text-that-grows--2026-12-26), for
[heaps](../optimizer.md#the-first-of-many--2026-12-26), for
[deques](../optimizer.md#a-row-with-two-ends--2026-12-26) and for
[checksums and encodings](../optimizer.md#data-for-others--2026-12-26).

To add a program write it here and put its name into `program_name` in
[report.lyr](report.lyr).
