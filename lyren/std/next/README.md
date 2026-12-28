# Library modules in the full dialect

These modules use the [full dialect](../../build/next.md). Their S0 versions stay
until all callers [move](../surface.md#when-a-module-is-done). Each file ends with
the module header that gives its import path.

| File | Module |
| --- | --- |
| [function.lyr](function.lyr) | `env.std.function` |
| [option.lyr](option.lyr) | `env.std.option` |
| [result.lyr](result.lyr) | `env.std.result` |
| [container.lyr](container.lyr) | `env.std.container` |
| [io.lyr](io.lyr) | `env.std.io`, see [output](io.md) |
| [host.lyr](host.lyr) | `env.std.host`, see [the host](host.md) |
| [list.lyr](list.lyr) | `env.std.list`, see [lists](list.md) |
| [vec.lyr](vec.lyr) and [vec/fill.lyr](vec/fill.lyr) | `env.std.vec`, see [vecs of items](vec.md) |
| [slice.lyr](slice.lyr) | `env.std.slice`, see [slices](slice.md) |
| [non_empty.lyr](non_empty.lyr) | `env.std.non_empty`, see [lists that have an item](non_empty.md) |
| [queue.lyr](queue.lyr) | `env.std.queue`, see [queues](queue.md) |
| [tree.lyr](tree.lyr) | `env.std.tree`, see [trees in order](tree.md) |
| [map.lyr](map.lyr) and [set.lyr](set.lyr) | `env.std.map` and `env.std.set`, see [maps and sets](map.md) |
| [hash_map.lyr](hash_map.lyr), [hash_set.lyr](hash_set.lyr) and [table.lyr](table.lyr) | `env.std.hash_map` and `env.std.hash_set`, see [maps and sets that change in place](hash_map.md), and `env.std.table` below them |
| [sorted_map.lyr](sorted_map.lyr), [sorted_set.lyr](sorted_set.lyr), [btree.lyr](btree.lyr) and [btree_edit.lyr](btree_edit.lyr) | `env.std.sorted_map` and `env.std.sorted_set`, see [maps and sets in order that change in place](sorted_map.md), and `env.std.btree` and `env.std.btree_edit` below them |
| [memo.lyr](memo.lyr) | `env.std.memo`, see [answers that stay](map.md#answers-that-stay) |
| [heap.lyr](heap.lyr) | `env.std.heap`, see [the first of many](heap.md) |
| [deque.lyr](deque.lyr) | `env.std.deque`, see [a row with two ends](deque.md) |
| [num.lyr](num.lyr) | `env.std.num` |
| [num/u8.lyr](num/u8.lyr) and its neighbors | `env.std.num.u8` to `u64`, also for [bits](bits.md), and `env.std.num.i8` to `i64` |
| [num/arithmetic.lyr](num/arithmetic.lyr) | `env.std.num.arithmetic`, see [steps that fail](#steps-that-fail) |
| [text.lyr](text.lyr) and [five below it](text/) | `env.std.text`, and in it `ascii`, `place`, `utf8` and `utf16`, see [texts](text.md), and `builder`, see [texts that grow](builder.md) |
| [text/diff.lyr](text/diff.lyr) | `env.std.text.diff`, see [what changes between two texts](diff.md) |
| [text/scan.lyr](text/scan.lyr) | `env.std.text.scan`, see [lines and words of a file](scan.md) |
| [text/terminated.lyr](text/terminated.lyr) | `env.std.text.terminated`, see [texts for C](text.md#texts-for-c) |
| [sql.lyr](sql.lyr) | `env.std.sql`, see [statements](sql.md) |
| [regex.lyr](regex.lyr) and [six below it](regex/) | `env.std.regex`, see [searches with an expression](regex.md) |
| [parse.lyr](parse.lyr) | `env.std.parse`, see [numbers from texts](parse.md) |
| [fmt.lyr](fmt.lyr) | `env.std.fmt`, see [numbers as texts](fmt.md) |
| [fs.lyr](fs.lyr) | `env.std.fs`, see [files and directories](fs.md) |
| [fs/path.lyr](fs/path.lyr) | `env.std.fs.path`, see [paths of files](path.md) |
| [process.lyr](process.lyr) | `env.std.process`, see [programs beside the tasks](process.md) |
| [net/url.lyr](net/url.lyr) | `env.std.net.url`, see [URLs](url.md) |
| [net/tcp.lyr](net/tcp.lyr), [net/address.lyr](net/address.lyr) and [net/block.lyr](net/block.lyr) | `env.std.net.tcp`, see [connections over TCP](tcp.md), `env.std.net.address`, see [addresses of the Internet](address.md), and `env.std.net.block`, see [blocks](address.md#blocks) |
| [http.lyr](http.lyr) and [nine below it](http/) | `env.std.http`, see [programs that answer over HTTP](http.md) |
| [html.lyr](html.lyr) and [nine below it](html/) | `env.std.html`, see [pages as programs](html.md) |
| [pin.lyr](pin.lyr) | `env.std.pin`, see [values that stay in place](pin.md) |
| [ptr/device.lyr](ptr/device.lyr) | `env.std.ptr.device`, see [registers of a device](device.md) |
| [ptr/code.lyr](ptr/code.lyr) | `env.std.ptr.code`, see [addresses of machine code](code.md) |
| [channel.lyr](channel.lyr) | `env.std.channel`, see [texts between tasks](channel.md) |
| [cmp.lyr](cmp.lyr) | `env.std.cmp` |
| [algebra.lyr](algebra.lyr) | `env.std.algebra`, see [monoids](algebra.md) |
| [iter.lyr](iter.lyr) | `env.std.iter`, see [fold consumers](iter.md) |
| [num/f64.lyr](num/f64.lyr), [num/shortest.lyr](num/shortest.lyr), [num/lemire.lyr](num/lemire.lyr) and [num/exact_f64.lyr](num/exact_f64.lyr) | `env.std.num.f64`, see [floating numbers](floats.md), and below it `env.std.num.shortest`, which writes a number as a text, and `env.std.num.lemire` and `env.std.num.exact_f64`, which read one |
| [math.lyr](math.lyr) and [math/angle.lyr](math/angle.lyr) | `env.std.math` and `env.std.math.angle`, see [mathematics](math.md) |
| [num/rational.lyr](num/rational.lyr), [num/interval.lyr](num/interval.lyr) and [num/decimal.lyr](num/decimal.lyr) | `env.std.num.rational`, `env.std.num.interval` and `env.std.num.decimal`, see [exact numbers](exact.md) |
| [num/big.lyr](num/big.lyr), [num/limbs.lyr](num/limbs.lyr), [num/rows.lyr](num/rows.lyr), [num/numerals.lyr](num/numerals.lyr) and [num/u128.lyr](num/u128.lyr) | `env.std.num.big`, see [whole numbers of any length](big.md), and below it its digits, the loops over them, their texts and sizes of 128 bits, which exact numbers take too |
| [num/complex.lyr](num/complex.lyr) | `env.std.num.complex`, see [complex numbers](math.md#complex-numbers) |
| [num/vector.lyr](num/vector.lyr) and [num/matrix.lyr](num/matrix.lyr) | `env.std.num.vector`, see [vectors](math.md#vectors), and `env.std.num.matrix`, see [matrices](math.md#matrices) |
| [num/dual.lyr](num/dual.lyr) and [math/term.lyr](math/term.lyr) | `env.std.num.dual` and `env.std.math.term`, see [slopes](math.md#slopes) |
| [math/pi.lyr](math/pi.lyr) | `env.std.math.pi`, see [digits of pi](math.md#digits-of-pi) |
| [num/wide.lyr](num/wide.lyr) | `env.std.num.wide`, see [pairs](math.md#pairs) |
| [stats.lyr](stats.lyr) | `env.std.stats`, see [statistics](stats.md) |
| [hash.lyr](hash.lyr) | `env.std.hash`, see [hashes](hash.md) |
| [derive.lyr](derive.lyr) | `env.std.derive`, see [functions that fields tell](derive.md) |
| [encoding/hex.lyr](encoding/hex.lyr), [encoding/base64.lyr](encoding/base64.lyr) and [encoding/html.lyr](encoding/html.lyr) | `env.std.encoding.hex`, see [hexadecimal digits](encoding.md#hexadecimal-digits), `env.std.encoding.base64`, see [Base64](encoding.md#base64), and `env.std.encoding.html`, see [texts inside of HTML](encoding.md#texts-inside-of-html) |
| [encoding/csv.lyr](encoding/csv.lyr) and [encoding/pem.lyr](encoding/pem.lyr) | `env.std.encoding.csv`, see [tables as texts](csv.md), and `env.std.encoding.pem`, see [blocks with a label](encoding.md#blocks-with-a-label) |
| [encoding/json.lyr](encoding/json.lyr) and [json/names.lyr](encoding/json/names.lyr) | `env.std.encoding.json`, see [JSON](json.md), and `env.std.encoding.json.names` below it |
| [encoding/binary.lyr](encoding/binary.lyr) and [encoding/percent.lyr](encoding/percent.lyr) | `env.std.encoding.binary`, see [numbers in bytes](encoding.md#numbers-in-bytes), and `env.std.encoding.percent`, see [texts inside of a URL](encoding.md#texts-inside-of-a-url) |
| [time.lyr](time.lyr) | `env.std.time`, see [instants and durations](time.md#instants) and [tomorrow at the same time](time.md#tomorrow-at-the-same-time) |
| [time/calendar.lyr](time/calendar.lyr) | `env.std.time.calendar`, see [dates](time.md#the-calendar) |
| [time/clock.lyr](time/clock.lyr) | `env.std.time.clock`, see [time of day](time.md#time-of-day) |
| [time/period.lyr](time/period.lyr) | `env.std.time.period`, see [calendar steps](time/period.md) |
| [time/zone.lyr](time/zone.lyr) | `env.std.time.zone`, see [clocks that change their offset](time/zone.md) |
| [size.lyr](size.lyr) | `env.std.size`, see [sizes in bytes](size.md) |
| [color.lyr](color.lyr) | `env.std.color`, see [colors](color.md) |
| [state.lyr](state.lyr), [reader.lyr](reader.lyr) and [writer.lyr](writer.lyr) | `env.std.state`, `env.std.reader` and `env.std.writer`, see [state, readers and writers](handlers.md) |
| [testing.lyr](testing.lyr) | `env.std.testing`, see [tests](testing.md) |
| [testing/sample.lyr](testing/sample.lyr) and [testing/bench.lyr](testing/bench.lyr) | `env.std.testing.sample` and `env.std.testing.bench`, see [samples](sample.md) and [benchmarks](bench.md) |

`let env.std.sized.(len)` needs no file, since the stages have the
[general `len`](../../elaborate/slices.md#general-length).

`lyr` [finds the files](../../build/next.md#modules-and-files) of what a program imports:

```text
$ cat name.lyr
let env.std.option

let user := (
  age  : u32,
  name : string,
)

let grown : ref user -> bool :=
  | u -> 17 < u.age

let name : user -> string :=
  | u -> u.name

let shown : option user -> string :=
  | found ->
    found
      |> option.filter grown
      |> option.map name
      |> option.or_value "nobody"

let main :=
  | () -> shown (some (user (age := 30, name := "Ada")))
$ lyr exec name.lyr
value "Ada"
```

A function that takes another one passes on its effects, as the letter `e` says in
`map : (a -> b / e) -> option a -> option b / e`. So `shown` above is pure, and with a
`name` that writes to the log its type would have to say `string / log`.

A small function can stand where it is needed. It writes the type of its input
and may use the names around it, as `n` here:

```text
$ cat add.lyr
let env.std.option

let add : u32 -> option u32 -> u32 :=
  | n found ->
    found
      |> option.map (| (x : u32) -> x + n)
      |> option.or_value n

let main :=
  | () -> some 3 |> add 4
$ lyr exec add.lyr
value 7
```

## Functions

A stage of a pipeline is a function. These functions make one from the functions
that a program has. [Chapter 43](../../.x/spec/43-operations.md#functions) has the
signatures and the laws.

| Function | Answer |
| --- | --- |
| `same` | Its input |
| `map_first f` | (f x, y) |
| `map_second g` | (x, g y) |
| `bimap f g` | (f x, g y), left to right |
| `swap` | (y, x) |
| `constant x` | `x`, whatever its input is |
| `compose g f` | `g (f x)` for the input `x` |
| `flip f` | `f` with its first two inputs in the other order |
| `curry f` | `f (x, y)` for the inputs `x` and `y` |
| `uncurry f` | `f x y` for the input `(x, y)` |
| `on part f` | `f (part x) (part y)` for the inputs `x` and `y` |
| `tap look` | Its input, after `look` has read it |

```text
$ cat tea.lyr
let env.std.function.(flip, tap)

let order := (
  item  : string,
  price : u32,
)

let main :=
  | () ->
    order (item := "tea", price := 10)
      |> tap show
      |> price
      |> flip minus 3

let show : ref order -> () / log :=
  | o -> log "${o.item} for ${o.price}"

let price : order -> u32 :=
  | o -> o.price

let minus : u32 -> u32 -> u32 :=
  | x y -> x - y
$ lyr exec tea.lyr
tea for 10
value 7
```

- `flip` makes a stage of a function that takes its data first.
- `uncurry` makes one that takes a pair, as in `(10, 3) |> uncurry minus`.
  `curry` goes the other way.
- `compose` runs its last function first, so `measure |> compose weigh` measures
  and then weighs.
- `on age older` compares two people by their age. An `age` that takes a
  `ref user` leaves both with their owner.
- `same` and `constant` fill a place that asks for a function.
  `result.map_err (constant "not found")` gives every failure one cause, and
  `result.fold same recover` leaves a value as it is.
- `tap` lends its input, which may be an owner. What `look` does counts for the
  whole pipeline, so a function with a pure signature cannot hide it.

The [transcript](../../../tests/next/transcript.txt) has a run of the
[laws](../../../tests/next/function_laws.lyr) and one of a
[false law](../../../tests/next/law_broken.lyr). Then it shows the error for
`compose` in the wrong order and the one for a hidden log.

## Optional values

An option holds one value or none, and the caller has to say what happens
without one. The option comes last in every function, so a pipeline reads in the
order in which it runs. [Chapter 43](../../.x/spec/43-operations.md#optional-values)
has the signatures and the laws.

| Function | Answer |
| --- | --- |
| `fold x f` | `x` without a value, `f y` for the value `y` |
| `map f` | An option of `f y` |
| `and_then f` | `f y`, where `f` may find nothing itself |
| `flatten` | The option inside an option |
| `filter keep` | The same option if `keep` admits its value, which it only reads |
| `or_value x` | The value, or `x` without one |
| `or_else f` | The same option, or `f ()` without a value |

A function that is passed runs at most once. A value that the answer does not
hold is dropped, so an option may hold a file or another owner. An input runs
before the call, so `or_value (spare ())` runs `spare` in any case. `or_else`
takes the function itself and runs it only without a value. In
[option_effects.lyr](../../../tests/next/option_effects.lyr) the log shows which
functions ran.

No function joins two options, since a match reads both:

```lyren
let env.core.(num.(u32), option.(none, option, some))

let sum : option u32 -> option u32 -> option u32 :=
  | x y -> match (x, y) with
    | (some a, some b) -> some (a + b)
    | _                -> none
```

`map` with a function that may find nothing gives an option in an option. The
type check rejects it where one option is expected, and `and_then` is what the
program wants. The [transcript](../../../tests/next/transcript.txt) shows that
error after a run of the [laws](../../../tests/next/option_laws.lyr).

## Results

A result holds the value of a step or the cause of its failure. It comes last in
every function, as an option does. [Chapter 43](../../.x/spec/43-operations.md#results)
has the signatures and the laws.

| Function | Answer |
| --- | --- |
| `fold f g` | `f x` for the value `x`, `g cause` after a failure |
| `map f` | A result of `f x` |
| `map_err f` | The same value, or `f cause` as the cause |
| `and_then f` | `f x`, where `f` may fail itself |
| `or_else f` | The same value, or `f cause`, where `f` may find a value |
| `flatten` | The result inside a result |
| `or_value x` | The value, or `x` after a failure |
| `swap` | The value as the cause, and the cause as the value |
| `to_option` | An option of the value |
| `from_option cause` | The value of an option, or `cause` without one |
| `transpose` | A result of an option for an option of a result |

```text
$ cat shop.lyr
let env.std.(result, result.(err, ok))

let main :=
  | () -> order 2

let order : u32 -> result u32 string :=
  | shelf ->
    price shelf
      |> result.from_option "empty shelf"
      |> result.and_then affordable

let price : u32 -> option u32 :=
  | shelf -> match shelf with
    | 1 -> some 3
    | 2 -> some 12
    | _ -> none

let affordable : u32 -> result u32 string :=
  | n -> match n with
    | _ when n < 10 -> ok n
    | _             -> err "too much"
$ lyr exec shop.lyr
value err "too much"
```

`and_then` joins steps whose causes have one type, and `map_err` gives them one
first. The [transcript](../../../tests/next/transcript.txt) shows the error
without it, after a run of the [laws](../../../tests/next/result_laws.lyr).

`transpose` is for a step on a value that may be missing. After
`option.map parse` it gives `ok none` for a missing value, which is no failure,
and the cause for a value that `parse` refused. So
`(text |> option.map parse |> result.transpose)?` passes that cause on, which
`?` cannot do with an option of a result.

`swap` turns each function into its mirror, so only the two mirrors that
programs need often have a name, `map_err` and `or_else`. What a short pipeline
says has no name either:

- `fold same recover` gives the value, or the one that `recover` makes of the
  cause.
- `swap` and then `to_option` give an option of the cause.
- `from_option ()` and then `fold same make` give the value of an option or,
  without one, what `make ()` gives. Only then does `make` run.
- `fold (option.map ok) (compose some err)` is the way back from `transpose`.

## Containers

An option, a result with one cause and a list can change what they hold, and
some functions need no more than that. Such a function works for any type `f`
that takes a type, and the caller gives it the `map` of that `f`. Inside, one
call uses the `map` from `a` to `b` and the next one from `b` to `a`, so its
type has parameters of its own:

```lyren
let env.core.universe.(type)

let via : {
  f : type -> type
} -> (
  {a b : type} -> (a -> b) -> f a -> f b / e
) -> (a -> b) -> (b -> a) -> (f b -> f b / e) -> f a -> f a / e
```

| Function | Answer |
| --- | --- |
| `both move` | The pair with `move` applied to each part, which may hold different types |
| `via map there back work` | What `work` makes of the items as another type, in their own type again |
| `keeps map make` | Both sides of `map same = same` |
| `fuses map g h make` | Both sides of `compose (map g) (map h) = map (compose g h)` |
| `moves map_from map_to move h make` | Both sides of `compose move (map_from h) = compose (map_to h) move` |

```text
$ cat admit.lyr
let env.std.(container, option, result)

let user := (
  name : string,
  age  : u32,
)

let named : (string, u32) -> user :=
  | (name, age) -> user (name := name, age := age)

let plain : user -> (string, u32) :=
  | u -> (u.name, u.age)

let grown : ref user -> bool :=
  | u -> 17 < u.age

let admitted : (string, u32) -> option (string, u32) :=
  | entry -> some entry |> container.via option.map named plain (option.filter grown)

let main :=
  | () ->
    (
      admitted ("Ada", 30),
      admitted ("Bob", 9)
    ) |> container.both (result.from_option "too young")
$ lyr exec admit.lyr
value (ok ("Ada", 30), err "too young")
```

- Nobody names the `f`. The type of the data tells it, or the function that is
  passed: `result.map` tells that `f a` is `result a string`, although `a` is
  not the last argument there.
- A clause value may be the function too, as `both (| x -> (x, 1))`.
- A `map` that allocates fits as well. Its effects `e` are those of the call.
- The last three are laws. `make` gives the value that both sides start from,
  so an owner is made twice and never copied. A program compares the sides, as
  [container_laws.lyr](../../../tests/next/container_laws.lyr) does for an
  option, a result, an option in an option and a list. That finds a broken law
  and proves none.
- A function that keeps the type of its item is no `map`. The
  [transcript](../../../tests/next/transcript.txt) shows the error.

## Numbers

Each integer type has a module of its own name, so the functions of `u64` read as
`u64.gcd` beside the type. All eight have the same words. An answer is exact, or it
is a cause that names the side on which the type ends. None wraps around, fails or
allocates. [Chapter 43](../../.x/spec/43-operations.md#integers) has the signatures
and the laws.

```text
$ cat gear.lyr
let env.std.(num.(overflow, too_large), num.u64)

let ratio : u64 -> u64 -> (u64, u64) :=
  | front back -> match u64.gcd front back with
    | 0 -> (front, back)
    | n -> (div front n, div back n)

let main :=
  | () -> (
    log "${10 |> u64.clamp 12 53} teeth, root ${u64.root 2000000}";
    (ratio 48 18, u64.lcm 48 18, 10 |> u64.power 20)
  )
$ lyr exec gear.lyr
12 teeth, root 1414
value ((8, 3), ok 144, err too_large)
```

| Function | Answer |
| --- | --- |
| `lowest`, `highest` | The ends of the type |
| `least x`, `greatest x` | The smaller or the larger one of two numbers |
| `clamp a b` | The number between `a` and `b` that is nearest to the last input |
| `distance x` | How far two numbers are from each other, without a sign |
| `power n` | The last input multiplied by itself `n` times, or `overflow` |
| `gcd x`, `lcm x` | The greatest common divisor, and the least common multiple or `overflow`. Only without a sign. |
| `root` | The whole square root, rounded down. Only without a sign. |
| `digits` | How many decimal digits the number has. Only without a sign. |
| `size` | The number without its sign. Only with a sign. |

- `clamp` takes its two ends in either order, so no pair of them is wrong.
- `distance` and `size` of an `i64` are a `u64`, which has room for each of them. A
  divisor of two such numbers is one of their sizes, as in
  `u64.gcd (i64.size x) (i64.size y)`.
- Zero is a multiple of every number. So `gcd 0 x` is `x`, `lcm 0 x` is 0, and
  `gcd` gives 0 only for two zeros. A match on that 0 makes the division above
  safe, and the checker asks for it.
- `power 0` of every number is 1. The number of products grows with the bits of `n`.
- `overflow` of [num.lyr](num.lyr) is `too_large` or `too_small`. All eight modules
  share it, so steps on two types join with `result.and_then` or `?`.
- Sums, differences and products are in the prelude, as `checked.add`.
  `result.from_option too_large` gives such a sum the same cause, and
  [`arithmetic.within`](#steps-that-fail) fails with it.

The [programs](../../../tests/next/num/) call each function on the ends of its type.
Their [transcript](../../../tests/next/num/transcript.txt) has the runs in the
evaluator and as native programs, with the lines that Python's integers give. Two
more try the laws on all pairs of a `u8` and of an `i8`.

### Steps that fail

A longer calculation has many steps that may leave the type, and a match after each of
them hides what it computes. `env.std.num.arithmetic` has `plus`, `less` and `times` for
a `u32` that fail with an `overflow` instead:

```lyren
let env.core.(effect.(fail), num.(u32))

let bitmap : u32 -> u32 -> u32 / fail overflow :=
  | width height ->
    width
      |> times height
      |> times 4
      |> plus 54
```

The row says once what may go wrong. `with attempt (bitmap 640 480)` is
`ok 1228854`, and `with attempt (bitmap 40000 30000)` is `err too_large`. Without the row
the checker rejects `bitmap`. `x |> less y` is `x - y`.

`within side` does this for a step of any type: `checked.add x y |> within too_large`
is the number, or it fails with `too_large`. The
[programs](../../../tests/next/arithmetic/) try the ends of a `u32`.

## Orders

An order is a pure function that says what the first of two values is to the second:
`less`, `equal` or `greater`. `env.std.cmp` has the orders of a word, a text and a
`bool`, and makes new ones from them.

```text
$ cat winner.lyr
let env.std.cmp.(by, larger, ordering, reversed, texts, then, words)

let player := (
  name  : string,
  score : u32,
)

let main :=
  | () -> (
    let ada    := player (name := "Ada", score := 90);
    let grace  := player (name := "Grace", score := 90);
    let winner := larger rank ada grace;
    winner.name
  )

let rank : ref player -> ref player -> ordering :=
  | x y -> (words |> by score |> then (texts |> reversed |> by name)) x y

let score : ref player -> u32 :=
  | p -> p.score

let name : ref player -> str :=
  | p -> string.view p.name
$ lyr exec winner.lyr
value "Ada"
```

Both have 90 points, so `then` asks for the name. The reversed order puts `"Grace"`
first and `"Ada"` last, and `larger` gives the last one.

| Function | Answer |
| --- | --- |
| `words`, `texts`, `flags` | The order of two `u32`, two `str` or two `bool` |
| `by key order` | `order` for what `key` gives for each value |
| `reversed order` | The same order from the other end |
| `first \|> then second` | `first`, and `second` for two values that are equal there |
| `pairs first second` | The first parts of two pairs, then the second parts |
| `options order` | No value first, then `order` for two values |
| `before order x y` | Whether `x` comes before `y` |
| `smaller order x y`, `larger order x y` | One of both values |
| `min x y`, `max x y` | The smaller or larger of two `u32` values |
| `clamp a b x` | Limit `x` to the interval between `a` and `b`, in either order |

- `min`, `max` and `clamp` use the order of `u32`. For other choices the caller
  supplies the order. Players, for example, may stand by score or by name.
- `texts` compares bytes, so `"Z"` comes before `"a"` and `"10"` before `"9"`. It
  knows no language.
- `then` asks twice about the same values, and `smaller` and `larger` give back what
  they compared. So these three take orders of loans, as `by score` with a `score` that
  takes a `ref player`. For two plain numbers `env.std.num` has its own functions.
- Of two equal values `smaller` gives the first and `larger` the second. So both
  together give each value once.
- An order of floating numbers is missing. A NaN is neither less than a number nor
  equal to itself, so it has no place in one.

These laws hold for all total orders `o`, `p` and `r`, as the three of the module are.
The [orders](../../../tests/next/cmp/orders.lyr), the
[laws](../../../tests/next/cmp/laws.lyr) and the
[choices](../../../tests/next/cmp/choices.lyr) run on every pair or triple of twelve
values as native programs. [lengths.lyr](../../../tests/next/cmp/lengths.lyr) orders
texts of every length up to 16 bytes, in the evaluator and as a native program.

```text
reversed (reversed o) = o
o |> then p |> then r = o |> then (p |> then r)
reversed (o |> then p) = reversed o |> then (reversed p)
```

The lines of the [table](../../../tests/next/cmp/table.lyr) come from the order of
tuples in Python. An order of teams does not compare
[players](../../../tests/next/cmp/mixed.lyr), which the type check says.

## Still missing

- **The types themselves.** `option` and `result` are words of the prelude, and
  the modules pass them on with their constructors. `checked.add` and
  `slice.get` answer with an option and `attempt` with a result, so a sum of a
  module's own would be a second type of the same name. A type can move here
  once these answer with the declared sum, and once the cases and test programs
  that write its constructors without an import have one, as
  [chapter 17](../../.x/spec/17-library.md#discovery-and-scope) asks. About 200
  of them write `some`.
- **Functions without a type.** As an argument, the operator `(_ - _)` and the
  projection `.age` are unsupported. So is `(| x -> x + 1)` in a call such as
  `option.map (| x -> x + 1)`, where the type of the input is not known yet,
  although it is fine where a function takes a `u32 -> u32`. Write the type of
  the input, or give the function a name, as in
  `let minus : u32 -> u32 -> u32 := (_ - _)`.
- **A loan in an option.** With an `age` that takes a `ref user`, the checker
  lends `ada` in `some ada |> option.map age`. The evaluator still moves it into
  the option. A run that uses `ada` again ends with `N37`, which says that
  checker and evaluator disagree.
- **Functions that run once.** `constant file` gives up the file on its first call.
  The checker does not count calls yet, so a second call ends with `N37`.
- **Texts and truth values behind a loan.** The test of `filter` and the look of `tap`
  get a loan. An operator and a hole of a text read a number through it, as in
  `option.filter (| (n : ref u32) -> n < 10)`. They do not read a `ref string` or a
  `ref bool` yet. A field of a record reads as usual, as in `grown` above.
- **A container as a value.** The [design](../functional_focus.md) puts `map` and
  the proofs of its laws into one record over `f`. The checker reads no record
  with a parameter of the kind `type -> type`, and no field whose type has
  parameters of its own. So each call names its `map`.
- **The `map` with effects.** The parameters of an input are types, so an input
  cannot say that it holds for every effect. A `map` that is passed gets pure
  functions, as in `via`. A caller that wants effects uses `option.map` itself.
- **All causes.** `and_then` stops at the first failure. Joining causes needs a
  [semigroup](../functional.md#structures) record the checker cannot read yet.
- **Native code.** Every module here, `env.std.container` included, compiles and runs
  natively as well as in the evaluator.
