# Sums and products

A value can be one of several things, and it can be several things at once. A sum type says the first and a product type says the second. Write a short tune with both. It begins as five names and ends as tunes inside tunes.

## List the names {#names}

[Run the complete example](/playground/?example=full/sounds). Keep the imports at the top and add the remaining five blocks below this one.

A small lyre has five strings. Give each its name.

```lyren
let env.core.(
  effect.(fail),
  failure.(oom),
  io.(println),
  mem.(alloc),
  num.(u32),
  text.(string),
)

let pitch := (
  | do
  | re
  | mi
  | so
  | la
)
```

`pitch` is a sum type. Each bar starts a case, and a value of the type is exactly one of them. These cases say which one and nothing more, so `mi` is already a complete value. A sum whose cases carry nothing is also called an enumeration.

A function over a sum has one clause for each case.

```lyren
let name : pitch -> string / alloc, fail oom :=
  | do -> "do"
  | re -> "re"
  | mi -> "mi"
  | so -> "so"
  | la -> "la"
```

## Let a case carry a value {#carry}

Music also needs silence, and a silence has a length. Write the type of that length behind the name of its case.

```lyren
let sound := (
  | rest u32
  | tone pitch
)
```

A `sound` is one of these: a rest with a number, or a tone with a pitch. Build one by naming the case and giving it its value, as in `rest 2` or `tone so`.

The value comes out where its case is named. A clause can also ask for one particular value, and the first clause that fits is taken.

```lyren
let spoken : sound -> string / alloc, fail oom :=
  | rest 1 -> "a short rest"
  | rest n -> "a rest of ${n}"
  | tone p -> name p
```

`n` exists only in the clause for `rest`. Nobody can ask a tone how long it rests, because no clause offers that number.

## Keep two values together {#together}

A note on a page has a pitch and a length, always both. That is a product type. Give every part a name.

```lyren
let note := (
  pitch : pitch,
  beats : u32,
)
```

Now make a note, make a longer one from it and read both parts.

```lyren
let main :=
  | () ->
    println (spoken (tone so))
    println (spoken (rest 2))
    let short : note := (pitch := mi, beats := 1)
    let long := (..short, beats := 4)
    println "${name long.pitch} for ${long.beats} beats"
```

`(..short, beats := 4)` takes every part of `short` and replaces one. These pieces are the file [sounds.lyr](https://github.com/lyren-lang/lyren/blob/main/lyren/compiler/examples/next/sounds.lyr). `lyr run lyren/compiler/examples/next/sounds.lyr` prints this:

```text
so
a rest of 2
mi for 4 beats
value ()
```

## One of these, all of these {#sum-product}

Both kinds of type put smaller types together. They differ in one word.

| | Sum | Product |
| --- | --- | --- |
| A value is | **one of** these | **all of** these |
| You write | `(\| rest u32 \| tone pitch)` | `(pitch : pitch, beats : u32)` |
| You make it by | choosing a case, `rest 2` | giving every part, `(pitch := mi, beats := 1)` |
| You read it by | a clause for each case | the name of a part, `n.beats` |
| A new line means | every function has a case to answer | every maker has a part to give |

The names come from counting. `pitch` has 5 values. Add a case without a value, as in `(| silent | tone pitch)`, and there are 1 + 5 = 6. Put two pitches together, as in `(pitch, pitch)`, and there are 5 × 5 = 25. A sum adds and a product multiplies.

So ask one question when you design a type: can both be there at once? A product with the parts `is_rest`, `pitch` and `beats` would allow a rest that has a pitch, and every function would have to wonder about it. The sum `sound` leaves no way to write one.

## Let a tune hold tunes {#tune}

Two tunes can follow each other or sound together, and the result is a tune again. Say exactly that.

[Open the second program](/playground/?example=full/tune). The following excerpts show selected definitions from this file.

```lyren
let env.core.num.(u32)

let tune := (
  | rest     u32
  | play     note
  | after    (tune, tune)
  | together (tune, tune)
)
```

`tune` is a sum. Its case `play` holds the product `note`, and the last two cases hold a pair of tunes. A type may use its own name like this, and a function that follows the type calls itself in the same places.

```lyren
let env.core.(mem.(ref), num.(u32))

let length : ref tune -> u32 :=
  | rest n          -> n
  | play n          -> n.beats
  | after (x, y)    -> length x + length y
  | together (x, y) -> longer (length x) (length y)

let longer : u32 -> u32 -> u32 :=
  | x y when x < y -> y
  | x _            -> x
```

One after the other, the lengths add up. Together, the longer one decides. `ref tune` says that `length` only reads the tune, so the caller can go on using it.

## Say that there may be none {#option}

A tune of rests has no opening note, so finding the first note returns a sum again. `option` is in the library: `none`, or `some` with a value.

```lyren
let env.core.(mem.(ref), option.(none, option, some))

let opening : ref tune -> option note :=
  | rest _          -> none
  | play n          -> some n
  | together (x, _) -> opening x
  | after (x, y) -> match opening x with
    | some n -> some n
    | none   -> opening y
```

`match` takes a value apart in the middle of a function, with the same clauses. If the first half of `after` has no note, the second half gets its turn.

## Play it {#play}

[tune.lyr](https://github.com/lyren-lang/lyren/blob/main/lyren/compiler/examples/next/tune.lyr) has all of these and a function `score` that writes a tune down.

```lyren
let env.core.(io.(println), option.(none, some))

let main :=
  | () ->
    let low  := play (pitch := do, beats := 4)
    let mid  := play (pitch := mi, beats := 1)
    let high := play (pitch := so, beats := 2)
    let song := together (after (rest 1, after (mid, high)), low)
    println (score song)
    println "${length song} beats"
    match opening song with
      | some n -> println "It opens with ${name n.pitch}."
      | none   -> println "Nobody plays."
```

```text
(rest 1, mi 1, so 2 | do 4)
4 beats
It opens with mi.
value ()
```

The upper voice takes 1 + 1 + 2 beats and the lower one takes 4, so the whole tune takes 4. Try it with `lyr run lyren/compiler/examples/next/tune.lyr`.

## Exercise — add a case {#coverage}

A refrain is played twice. Add `| twice tune` to `tune` and change nothing else. What will the checker say about `length`?

[The smaller file](https://github.com/lyren-lang/lyren/blob/main/lyren/compiler/examples/next/reject/tune.lyr) shows it:

```text
reject/tune.lyr:15:3  error[N30] Some values match nothing here, such as twice _. Add | twice _ -> and its result
  |   | rest n       -> n
  |   ^
```

The checker stops at the first function without an answer. In `length` the answer is `| twice x -> length x * 2`. Repair one function and the next one is named, here `score` and `opening`, until none is left. A last clause `| _ -> 0` would have hidden the place.

## Exercise — sum or product? {#choose}

A guest books a table for a day. Either there is a table with a number, or the guest waits at some place in the queue. Which type fits?

Both. The day is always there, so it is a part of a product. The table and the place in the queue exclude each other, so they are cases of a sum. `let seat := (| table u32 | waiting u32)` goes first, and `let booking := (day : u32, seat : seat)` holds it.
