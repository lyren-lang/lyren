# Results and failures

A failure may carry a value. [Chapter 21](../.x/spec/21-resources.md) gives
`fail e`, `attempt` and `x?`, and `result t e` is the type of what an attempt
gives:

```lyren full
let env.core.(
  effect.(attempt, fail),
  failure.(oom),
  mem.(alloc),
  num.(u32),
  result.(err, ok, result),
  text.(string),
)

let checked : u32 -> result u32 string / alloc, fail oom :=
  | n -> match n with
    | 0 -> err "zero"
    | _ -> ok (n * 2)

let twice : u32 -> u32 / fail string, alloc, fail oom :=
  | n -> (checked n)? + 1

let main :=
  | () ->
    let four := with attempt
      twice 4
    let none := with attempt
      twice 0
    (four, none)
```

`main` gives `(ok 9, err "zero")`.

## Results

- `t` and `e` are of a type that copies and that a program prints: a number, a
  `fin`, `bool`, `()`, `str`, `string` or an option, a result, a tuple, a record or a
  [sum that copies](sums.md) of these. `e` may be `never`. One that holds an
  owner, as a list, a box, an array or a cell, has [a page of its own](holders.md).
  One that holds a function is unsupported.
- Either arm can carry a slice of a block by storing its block, offset and length.
  Matching the result gives `slice.get` and `slice.at` access to the same elements.
  Writes through a mutable slice update the block. See the
  [range cases](../.x/tests/types/slice/results.lyr).
  Printing a result with such a slice as a payload is unsupported.
- A result copies when both payload types copy. It takes one word for its tag and
  enough words for the larger payload, up to 40 words in all. The tag is 0 for `ok`
  and 1 for `err`. Unused words are zero. The result needs no slot of its own.
- Its type has a record in the table of [products.lyr](products.lyr), so equal types
  are equal words. A result goes wherever an option of that length goes.
- `ok x` and `err x` take the type that is expected where they stand and tell `x`
  its side of it. A `let` and the subject of a match can get the type from
  [later uses](#types-that-a-let-leaves-open). A direct argument to a
  [clause](../.x/tests/types/clauses/types.lyr) can also get both sides
  from its parameter. The checker records that type under the constructor
  occurrence. A different call can have a different payload type. Without
  a type the constructor is unsupported `expression`.
- A match takes `ok` and `err` with a pattern for what they carry, and guards. The
  arms must cover both, but for the side of a `never`.

- A [sum without a name](../elaborate/results.md#sums-without-a-name), `(a | b)`, has the
  words of a result, with the tag 0 for `inl` and 1 for `inr`. All of the above holds for
  it, also with owners inside. It is a type of its own.

## Types that a let leaves open

`let r := ok ();` does not say what `r` may fail with, and a later use may. The arms of
a match may each tell a part, as `| 0 -> none` and `| _ -> some (u64 5)` do. The
generator lowers a value before it reads its uses, so the checker hands over the whole
type of such a `let`, see `bind_unwritten` in
[local_types.lyr](../elaborate/local_types.lyr). It stands in [told.lyr](told.lyr) under
the name that the `let` binds, and `bind_value` expects it as it would a written one.
A declaration of the unit without a written type hands over its type the same way, see
`tell_unit_value`, and `unit_value` expects it. Without it a function in a generic
record, as `empty` in `monoid (empty := | () -> 0, ...)`, would meet `() -> a` with
nothing to fill `a`.

In `match ok 255 with | ok r -> r + 1 | err _ -> u8 0`, the second arm makes
`r` a byte. The checker records the type of the subject under this occurrence
of `ok`. The generator reads it before lowering the payload, so the sum wraps
to zero. With `0` in the second arm, the literal instead bounds the exact sum,
which gives 256. See the [payload cases](../.x/tests/evaluation/numbers/payloads.lyr).
A loop cannot use that bound because its next state may hold a larger number.

A part that nothing settles is a `u32` here: a numeral has that type then, and no other
value of the part is ever made. A type that has no form here tells nothing, as that of a
loan, and neither does a row behind the first 4,096 words of them. Then a constructor
without a type stays unsupported.

## Raising

- `fail e` keeps the words of `e` and its type in the machine and gives the status 1. All that
  the function holds is dropped after that, newest first, and nothing on the way
  out keeps other words. So a call that passes the failure on does nothing for it.
  An owned string stays live across [delayed cleanup](turns.md#children-that-pause).
  [RUN.UNIT.810–813](../.x/tests/evaluation/units/deferred_owners.lyr)
  distinguish the error of the body from the error of another child.
- A failure can also take a box whose payload fits its slot and prints
  directly. The slot moves to the error, including through a mark after
  another turn. A discarded attempt drops it only for that failure type.
  [RUN.UNIT.816–828](../.x/tests/evaluation/units/boxed_failures.lyr) check
  both directions of the move, including a task and a local future in a
  join or race. If the failure reaches [main](../../tests/compiler/placement/values/result_box.lyr),
  the test runtime claims the slot for the report as it does for a result.
- `x?` gives what `ok` carries and raises what `err` carries. An `x` of another type
  is a type error.
- Neither the row nor the signature has to name the failure. A row that does, as
  `u32 / fail u8`, gives the type to the numerals of each `fail` in the body. With
  several failures the only number among them does so, and a tuple takes the only one
  of its length.
- A function may fail with any number of types. [raised.lyr](raised.lyr) keeps them
  as an ordered list in the table of the products, so equal sets are equal words.
- An expression that never gives a value, as `fail e`, may be an arm, the end of a
  sequence and the body of a function or of an attempt. An operand that fails ends
  the operation. In `fail "x" + n` the right operand never runs. In `n + fail "x"`
  the left one has already run. A temporary text on the left of a comparison is
  dropped on the failure path. A failing argument ends a call, as in
  `grow (fail "x")`. A failing field or payload is unsupported.
- A `main` that fails prints `main failed with` and the value, or `fail` and the
  value in a test.

## Attempts

- An attempt that a sequence discards drops what its body gave. The body may give
  and raise anything there.
- Any other attempt is a value of type `result t e`: `t` is the type of its body and
  `e` that of the failures in it, or `never` without one.
- `with (attempt e) (body)` gives `result t e`. If the body failed with another
  type, what is around the scope fails with the same value, which never left the
  machine. The test is one comparison with the type that the machine noted, and it
  is left out where the body can fail with nothing else.
- `attempt e` is a value too, a handler whose type keeps `e`, see
  [handlers.lyr](handlers.lyr). It holds nothing, so a local, an arm, a copy and the
  result of a function carry it, also of `| (x : a) -> attempt a`, and `with h (body)`
  takes the failures of type `e` as above. `e` is a number, a bool, a text or one of
  the five failures below there, and each type has a code of its own, so a handler of
  one never takes another. Such a handler and `attempt` reach no provider either, so a
  part of a tuple or a record and what a clause value captures may be one.
- `oom`, `zero_divisor` and the other three failures of the language are types without
  a word. The machine notes which one a step raised, and `err` keeps none. `box`
  and the constructors of a sum that holds itself ask for storage in the type of the
  program, so an attempt around them has `oom` for `e`.
- The checker proves the divisors of a function whose signature or row does not name
  `fail zero_divisor`, so an attempt around a call of it has no such failure. A row with
  a letter, as `u32 / e`, passes on what the divisions in it and in its calls do.
- An index that the checker did not prove fails with `bounds`, and `with attempt (at 9)`
  is `err bounds` then. So the count of a shift fails with `invalid_shift` and a
  conversion with `out_of_range`.
- Any other sum in a slot asks for none, see [sums](sums.md).
- Around [failures of several types](../elaborate/results.md#several-failures) `e` is a
  sum, whose order the checker hands over, see [captures.lyr](captures.lyr). The machine
  noted which failure it kept, so one comparison with each type but the last chooses the
  tags, and the words of the payload follow them. When a
  [cleanup](../elaborate/results.md#delayed-cleanup) re-raises the error,
  the tags select the original failure code and the words to pass on.
- Any other division counts as a failure, even where the program excluded a divisor of
  zero. Beside a failure with a value it is left out, since the checker keeps no
  attempt that can fail in both ways.

## What is missing

A `fail` or `x?` that raises an owner beyond texts and the boxes above,
a kept attempt that gives a loan,
a bare `fail` in a row, an initializer of a field that raises, and a kept attempt
around a call of the function that it is in where no row tells the type. A kept attempt
right around a division counts its divisor as one that may be zero, also where the
checker proved it, and so does a call of a function without a signature. A handler
`attempt e` of another `e`, as `attempt (ref t)` or `attempt (option u32)`.
