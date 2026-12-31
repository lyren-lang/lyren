# Vecs of items

[Library modules of the next dialect](README.md)

`env.std.vec` works on a [vec](../../elaborate/vecs.md) in place: it searches
one, brings its items in order and throws some of them out. The operations of the
prelude, `vec.push`, `vec.append`, `vec.pop`, `vec.truncate`, `vec.len`,
`vec.view`, `vec.empty` and `vec.empty_in`, keep their names once a program imports
the module.

`vec.empty ()` keeps the current allocation provider. `vec.empty_in r ()`
selects `r`. Both start at capacity zero. To copy a slice into a new vec
use `vec.collect part` or `vec.collect_in r part`, also available from
[env.std.iter](iter.md#collecting-into-a-vec). For an unknown number of
items, [env.std.iter.pull](iter.md#pulling-one-step-at-a-time) grows the
vec as the source emits them. To use only the free slots and keep the
remaining source, [fill the vec](iter.md#filling-the-free-slots) instead.

Both execution modes run the named imports of `fixed`, `try_push`, `pop`,
`view`, `push`, `reserve`, `spare`, `write`, `put` and `finish`. See the
[element and ownership rules](../../elaborate/vecs.md#fixed-storage-and-tail-guards),
[fixed slots](../../../tests/next/vecs/storage/published.lyr),
[members](../../../tests/next/vecs/storage/members.lyr),
[elements](../../../tests/next/vecs/storage/elements.lyr),
[ranges](../../../tests/next/vecs/storage/ranges.lyr),
[pours](../../../tests/next/vecs/storage/pours.lyr) and
[loans in place](../../../tests/next/vecs/storage/loans.lyr) of a fixed vec,
[moving a tail](../../../tests/next/vecs/storage/moved.lyr) and
[two writes after reservation](../../../tests/next/vecs/storage/reserved.lyr).
Write the element type when reserving before the first insertion.

```text
$ cat guests.lyr
let env.core.(
  mem.(arena, mut, ref),
  num.(u32),
  text.(string),
)

let env.std.(
  cmp.(by, texts, words),
  io.(println),
  vec,
  vec.(found, gap),
)

let r     := arena 100000

let guest := (
  name : string,
  age  : u32,
)

let main :=
  | () -> (
    let xs := mut (vec.empty_in r ());
    let _  := vec.push (guest (name := "Mio", age := 31)) xs;
    let _  := vec.push (guest (name := "Ada", age := 17)) xs;
    let _  := vec.push (guest (name := "Leo", age := 19)) xs;
    let _  := vec.push (guest (name := "Eve", age := 31)) xs;
    vec.retain (| (g : ref guest) -> 17 < g.age) xs;
    vec.sort by_name xs;
    vec.sort by_age  xs;
    println (vec.look named "in:" xs);
    match vec.search by_age (guest (name := "Kim", age := 25)) xs with
      | found n -> println "Kim is as old as the guest behind the first ${n}"
      | gap n   -> println "Kim belongs behind the first ${n}"
  )

let named : string -> ref guest -> string :=
  | line g -> "${line} ${g.name}"

let by_name := texts |> by (| (g : ref guest) -> string.view g.name)

let by_age  := words |> by (| (g : ref guest) -> g.age)
$ lyr exec --dialect full --interpret guests.lyr
in: Leo Eve Mio
Kim belongs behind the first 1
value ()
```

| Function | Answer |
| --- | --- |
| `at n xs` | A loan of the item behind the first `n`, or `none` |
| `first xs`, `last xs` | A loan of the item at that end, or `none` |
| `look step start xs` | `start` with a loan of each item taken in by `step`, the first item first |
| `look_chunks n step start xs` | The same with slices of `n` items, the last of which has what is left |
| `look_runs same step start xs` | The same with a slice for each run of neighbors that are the same |
| `each act xs` | Runs `act` on a loan of each item |
| `position test xs` | The place of the first item that passes, or `none` |
| `any test xs`, `all test xs` | Whether some item passes, and whether none fails |
| `least order xs` | The place of the least item, the first one of several, or `none` |
| `is_sorted order xs` | Whether no item comes before its neighbor on the left |
| `bound test xs` | How many items pass, where those that do stand before those that do not |
| `search order x xs` | `found i` with the first place of an item equal to `x`, or `gap i` with the place where `x` belongs |
| `search_pure order x xs` | The same place as `search` for a pure order |

| Function | Change |
| --- | --- |
| `swap i j xs` | The items at `i` and `j` trade places |
| `reverse xs` | The last item is the first one |
| `rotate n xs` | The first `n` items go behind the others |
| `truncate n xs` | The first `n` items stay, and the last one goes first. This is the operation of the prelude |
| `retain test xs` | The items that pass stay |
| `dedup same xs` | Of neighbors that are the same, the first one stays |
| `grow n make xs` | Adds `n` items. `make i` gives the one that stands at `i` |
| `fill x n xs` | Adds `n` copies of `x`, a number or a `bool` |
| `insert n x xs` | Puts `x` behind the first `n` items, or behind all of fewer, and gives `ok ()`. Without room it gives `err x` |
| `remove n xs` | Gives the item behind the first `n`, and the others move up |
| `swap_remove n xs` | Gives that item, and the last one takes its place |
| `split_off n ys xs` | The items of `ys` behind the first `n` go to the end of `xs` |
| `extend ys xs` | The same with all items of `ys` |
| `sort order xs` | The items stand from the first in the order to the last |
| `sort_unstable order xs` | The same, but items that the order finds equal may trade places |

- The vec is the last input, so `xs |> vec.sort order` reads as the call does. A
  function of the first table takes a loan, and one of the second table changes the
  vec of its caller, which has the effect `state` where the caller can see it.
- Only `grow`, `fill`, `insert`, `split_off` and `extend` take storage, and nothing
  here gives any back. Items move, so no item is copied but the one of `fill`, and one
  that a function throws out is dropped at once. A vec keeps its capacity. Where the
  provider refuses, all but `insert` fail with `oom`, and each
  [vec has what it had](../../../tests/next/vecs/moves.lyr). If `make` fails, the
  items that it gave before stay. In [grow.lyr](../../../tests/next/vecs/grow.lyr)
  both failures give `oom` on the fifth item. The provider leaves the vec empty and a
  failing `make` leaves four items.
- Nothing stops the program. A place behind the last item gives `none` or changes
  nothing, and `truncate 9` of five items leaves all five. Slices of no items would never
  end, so `look_chunks 0` gives `start`.
- `look_chunks` and `look_runs` need items that a [slice](../../elaborate/slices.md) can
  hold: numbers and what is made of them, and texts. No slice holds vecs or boxes yet.
- `sort`, `search` and `search_pure` take an [order](README.md#orders) of loans.
  Both searches need items sorted by that order. For `bound`, the items that pass
  must come first. Otherwise each operation gives some place.
  A sort with a contradictory order still keeps each item once.
- `vec.append part xs` of the prelude adds the items of a slice, if they copy, and
  `extend` those of a vec, which gives them away. Both ask for all slots at once.
  `vec.push` gives an item back with the cause of the refusal and `insert` without it,
  since a type cannot name `alloc_error` yet.

Both searches and `bound` take at most one step per binary digit of the length
to find the boundary. If an item stands there, both searches compare it again
for equality.
`insert` and `remove` move each item behind the place by one, all in one step of the
[prelude](../../elaborate/vecs.md), `vec.turn`. `swap_remove` moves one item. For the
sorts, [steps](../../../tests/next/vecs/steps.lyr) counts how often 2,000 items are
compared. No sort can always do with less than 19,053 comparisons.

| Items | `sort` | `sort_unstable` |
| --- | ---: | ---: |
| in no order | 21,449 | 21,851 |
| in order | 2,157 | 2,000 |
| in the opposite order | 16,107 | 1,999 |
| all alike | 2,157 | 2,000 |
| of seven kinds | 16,406 | 10,086 |
| in order, but the first one stands last | 2,183 | 22,239 |
| up to the middle and down again | 11,202 | 24,889 |

- `sort_unstable` parts the items around one from the middle of three, or of nine from
  50 items on, and puts fewer than 13 items in order one after another. When a part was
  cut badly too often it goes on as a heap, so no order of the items makes it
  quadratic. One scan from the left compares each item with the pivot at the front
  and trades it with the first item that is not less. It does so whatever the answer
  is, which then only decides how far the lesser items reach. So the time does not
  depend on [guessing the answer](../../../.x/bench/containers.md#a-partition-without-a-guess).
  Where nothing is less than the pivot, a second scan gathers the items equal to it.
  They are in place then.
  [An interrupted partition](../../../tests/next/vecs/interrupted.lyr) checks
  the order of comparisons on boxes. With 60 as pivot, 20, 50, 40 and 30 gather
  behind it. The comparison with 10 fails, so 10 and the two boxes behind it stay
  where they were.
- [`sort`](vec/stable.lyr) puts runs of 256 items in order. The search for an
  insertion point halves the range up to twice per call. It probes the same
  midpoints as before and goes right on ties. One turn brings the item to
  its place behind all its equals. Then it merges the runs in
  place, as SymMerge of Kim and Kutzner does, down to two runs of fewer than 80 items
  together. To knit those, it borrows the right front while skipping left
  items that precede or tie it. Then it borrows the first remaining left item
  while scanning the right run for items strictly before it. Both loans end
  before the turn. Each scan takes up to two steps per call, testing the
  next item only when the first comparison says to continue. The
  [two scans](../../../tests/next/vecs/storage/scans.lyr) each fail on
  the second comparison with the same four boxes still waiting to turn.
  [Interrupted sorts](../../../tests/next/vecs/interrupted.lyr) show which boxes
  have moved when a comparison fails and how a second sort orders ties.
  [A run of ties](../../../tests/next/vecs/storage/ties.lyr) stops the
  left scan on the third tie. The last box stays at 63 after two turns and
  moves to 10 on retry, behind all ten earlier boxes of its key.
  Sorting in place moves items more often than merging into a second vec would.
  [Speed](../core.md#speed) has the times of both.
- A loop asks for the length once a round, since each index needs a guard. `search`
  halves its range twice in a round, and `retain` and `dedup` move no item before the
  first one that goes. `dedup` compares each new item with the last one kept.
  When a new run starts, the item goes just behind that one before the next
  comparison. An [interrupted comparison](../../../tests/next/vecs/interrupted.lyr)
  shows the swaps so far with all boxes still present. Only the final
  truncation drops the others. See the
  [measurements](../../../.x/bench/containers.md#adjacent-runs).

The lines of twelve [walks](../../../tests/next/vecs/walks.lyr), each of forty changes,
come from Python's lists. [Orders](../../../tests/next/vecs/orders.lyr) runs both sorts
on each length from 0 to 60 and checks that `sort` keeps equal items in their order,
[laws](../../../tests/next/vecs/laws.lyr) and
[moves](../../../tests/next/vecs/moves.lyr) run what
[chapter 46](../../.x/spec/46-library-laws.md#items-in-place) says about them,
[edges](../../../tests/next/vecs/edges.lyr) calls the functions on no item and on one,
[parts](../../../tests/next/vecs/parts.lyr) runs what it says about slices and `grow`,
[fill](../../../tests/next/vecs/fill.lyr) compares each clause of `fill` with `grow`,
[owned](../../../tests/next/vecs/owned.lyr) has items with a name and a box, and
[rows](../../../tests/next/vecs/rows.lyr) has vecs as items.
[Shapes](../../../tests/next/vecs/shapes.lyr) runs both sorts and a search on seven
orders of the items, as all alike or up and down, at 17 lengths up to 4,099, and
[heavy](../../../tests/next/vecs/heavy.lyr) on 700 items with a name and a box and on
600 vecs, which are long enough for `sort` to merge. The
[transcript](../../../tests/next/vecs/transcript.txt) runs them as native programs and
shows the error for an [order of another type](../../../tests/next/vecs/mixed.lyr).

## Finding the first equal item

The [Counting 2 solution](https://atcoder.jp/contests/ABC231/editorial/3085)
keeps the middle as a possible answer on equality. The
[Counting Haybales solution](https://usaco.org/current/data/sol_haybales_silver_dec16.html)
counts through the equal keys instead. That difference matters for duplicates.
The [search tests](../../../tests/next/vecs/search.lyr) count groups of three
directly at lengths just below, at and above powers of two through 1,024.

The order takes loans and can log or fail. The test shows which of the three
equal items it sees and where it stops on failure. The fixed steps of
[binary lifting](https://probablydance.com/2023/04/27/beautiful-branchless-binary-search/)
can change those calls. With eight items the first probe here is at index 4,
followed by 2 or 6. For any nonempty range of length `n`, the two possible
second probes are at offsets `n >> 2` from the start and `(n - 1) >> 2` from
just past the middle. Each needs an item in its half.

[Khuong and Morin, listing 2](https://arxiv.org/pdf/1509.05053) use a uniform
search for random queries on a sorted array. A variant that preserved our probes
used a mask to select the start and subtracted one before halving the length
only when going right. On an M2 Max at `54184becb` that took 230 ms instead
of 257 ms for [two million searches](../../../.x/bench/std/search.lyr) but
186 ms instead of 58 ms with the query modulus reduced from 300,000 to 3.

For [#3829](https://github.com/lyren-lang/lyren/issues/3829) the library
keeps the branches and computes both offsets from the original length.
At `9c3098166` on the same Mac, this took 251 ms instead of 255 ms and 54 ms
instead of 57 ms respectively. Build each version from the root with
`"$(cat .work/boot-path)" build --dialect full .x/bench/std/search.lyr --out .work/search_run`.
These are whole process medians on macOS 26.6.2, alternating the order after
one warmup pair, 15 pairs for the original input and five for the three keys.

The loop borrows a slice once and carries the start and count of the remaining
items. It still probes the upper midpoint and finally checks the candidate for
equality. For example, in the 17-item [test](../../../tests/next/vecs/search.lyr)
the gap query compares indices 8, 13, 11, 12 and 12. The last comparison is
observable. Another query fails on the third comparison, at index 6.

On an Apple M5 with macOS 26.6.2, the same build command above ran with
`fd22e759af` and with this change, both through Coda. The numbers are
whole-process medians and ranges in ms over 21 pairs with alternating
order after one warmup pair. The last column gives median instructions
in millions from nine separate pairs with `/usr/bin/time -l`. All runs
returned the same first line as the corresponding baseline.

| Query in the two million searches | Before | After | Instructions (M) |
| --- | ---: | ---: | ---: |
| Original | 145.25 (130.64–167.10) | 140.92 (126.46–177.08) | 488.9 → 439.8 |
| `rem (seed >> 8) 3` | 25.48 (22.45–52.64) | 20.82 (18.43–33.49) | 450.1 → 372.7 |
| `rem (seed >> 8) 3 + 150000` | 24.98 (22.46–48.59) | 21.98 (19.36–47.47) | 465.4 → 417.5 |
| `rem (seed >> 8) 3 + 299997` | 28.10 (24.25–62.89) | 23.13 (21.42–46.06) | 490.8 → 482.7 |
| `rem (seed >> 8) 3 + 100000` | 21.30 (18.58–40.36) | 19.33 (17.82–25.29) | 474.8 → 418.1 |
| `rem n 128 + 100000` | 20.15 (18.73–52.14) | 18.39 (16.92–54.16) | 465.1 → 410.8 |
| `rem n 300000` | 56.66 (53.59–168.55) | 49.68 (47.13–118.67) | 482.3 → 433.0 |

### Choosing a search for a pure order

Use `vec.search_pure order x xs` for unpredictable queries with a cheap, pure
order. Its order has type `ref a -> ref a -> ordering`. Both searches borrow
the key and vec, allocate nothing and return the first matching index or the
insertion place. Keep `search` for a few repeated keys or for comparisons that
[log](../../../tests/next/vecs/pure_effect.lyr) or fail. It accepts pure orders too.

For a width of `w > 0`, `search_pure` probes the lower middle at offset
`(w - 1) >> 1`. Only a smaller item moves the start past the probe. Either
way the next width is `w >> 1`. With an even width, keeping the start keeps
the probe in the range. Equality therefore never skips an earlier match.
The final check distinguishes a match from a gap, including a gap at the end.

To compare the two, build the original as above. Build this copy with the
same compiler and run the two executables in alternating order.

```bash
sed 's/vec\.search /vec.search_pure /' .x/bench/std/search.lyr > .work/search_pure.lyr
"$(cat .work/boot-path)" build --dialect full .work/search_pure.lyr --out .work/pure_run
```

On the same M5, both builds used Coda and returned the same output for each
input. Each cell gives the median and range in ms for two million queries
over 100,000 items, from 21 pairs after one warmup pair. To vary the input,
replace the expression for `x` in both copies.

| Query | `search` | `search_pure` |
| --- | ---: | ---: |
| Original | 132.71 (126.21–147.94) | 59.21 (55.71–77.97) |
| `rem (seed >> 8) 1024 + 100000` | 66.61 (63.87–79.37) | 51.55 (50.02–61.07) |
| `rem (seed >> 8) 3` | 19.19 (17.95–21.80) | 53.22 (50.56–63.89) |
| `rem n 128 + 100000` | 17.79 (16.15–23.26) | 34.05 (31.00–50.77) |

## Copies of one item

`fill x n xs` leaves `xs` as `grow n (| _ -> x) xs` does, with the same effects, and
where the provider refuses, `xs` has what it had. An `n` that would pass the greatest
length fails with `oom` as an append does, and `fill x 0` asks for nothing.

`fill` is one [overload set](../../.x/spec/04-typed-clauses.md#one-lexical-overload-set)
in [fill.lyr](vec/fill.lyr), with a clause for `u8`, `u16`, `u32`, `u64`, `i8`, `i16`,
`i32`, `i64`, `f64` and `bool`. The type of the item selects the clause, so the item
stands first. A tuple, a record or a type of a program goes through `grow`.

- A numeral does not say which number type it has, so `fill 0 n xs` is an error, as
  [numeral.lyr](../../../tests/next/vecs/numeral.lyr) shows. Write `fill (u8 0) n xs`.
  `true` and `false` need nothing.
- Native code selects a clause where the item is a literal of one clause, a conversion as
  `u8 0`, a local or a field of a local product. Bind any other item with `let` first, or
  it stops at `unsupported input`, as for `fill xs[0] n ys`.
- `xs |> vec.fill x n` is not checked yet where `xs` and `n` are both locals. Write
  `vec.fill x n xs`.

A fill asks the provider once, before it adds an item: `vec.reserve n xs` finds the room
for all of them or fails with `oom` and leaves the length and the capacity as they were.
As an [append](../../generate/vecs.md) does, it asks for `max(m + n, 2c)` slots behind
`m` items, where `c` is the capacity, and for none if the vec has the room. So fills in a
loop still double the buffer, and a fill of an empty vec takes exactly `n` slots. `grow`
pushes and asks at each doubling. An arena of 200 slots grants `fill x 100` behind one
item and refuses `grow 100`, which asks for 2, 4, 8 and so on up to 128 slots.

With room reserved, a fill of fewer than 16 items pushes them one by one.
Most longer fills append slices of a 16-item array. The concrete type of
each clause gives the reservation and the array their element type.

At 128 or more `u64` items, [the loop](vec/fill.lyr) borrows a single array of
64 words. Its 512 bytes of [local storage](../../.x/spec/21-resources.md)
start at zero. For any other value the loop fills that array once before
the first append. A shorter final slice handles the remainder. Filling
8,192 items takes 128 appends instead of 512. The [comparison with
`grow`](../../../tests/next/vecs/fill.lyr) covers 127, 128 and 129 items,
including a zero fill over previously nonzero storage.

On an M2 Max, a Full release program kept one item, truncated to that
prefix before each fill and summed the last item. For 1,000 fills of
8,192 zeros the process median fell from 10.45 to 7.20 ms. With 73 as
the item it fell from 10.78 to 7.38 ms. All 31 alternating pairs improved
in each case. At 16 items the median paired time rose 1.58%, with the
middle half spanning −4.00% to +3.84%. See the measurements for
[#9933](https://github.com/lyren-lang/lyren/issues/9933).

The following measurements precede the wider `u64` batches. The table
counts the instructions of a whole native program on x86-64 Linux with
`valgrind --tool=callgrind`, for one fill of an empty vec. An empty program takes 109.

| Items | `grow u8` | `fill u8` | `grow u64` | `fill u64` |
| ---: | ---: | ---: | ---: | ---: |
| 16 | 756 | 321 | 853 | 507 |
| 32 | 1,083 | 399 | 1,175 | 827 |
| 64 | 1,662 | 543 | 1,701 | 1,457 |
| 1,000 | 16,268 | 4,535 | 13,671 | 19,768 |
| 8,000,001 | 120.0 M | 33.0 M | 96.0 M | 154.5 M |

A long `fill u64` counts more than `grow` does there and is no slower: 31.4 ms against
34.7 ms for the last row, medians of 31 runs of the whole program.
