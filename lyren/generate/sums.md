# Sums

How the [generator](README.md) lays out a value of a declared sum. Matches and
patterns are in [lowering](lowering.md#lowering).

```lyren
let env.core.num.(u32)

let hue := (
  | red
  | green
)

let shape := (
  | dot
  | circle u32
  | rect   (u32, u32)
)

let list := (
  | nil
  | cons (shape, list)
)
```

| Sum | Value | Copies |
| --- | --- | --- |
| `hue`, whose constructors all have no payload | One word, the number of the constructor. | yes |
| `shape`, whose payloads all copy | A tag and the words of the payload. | yes |
| `list`, which names itself | The handle of a slot, which the provider gives. | no |
| `chain`, as `( \| last \| link (u32, box chain) )`, which names itself in a box or a vec only | The handle of a slot that nobody asks for. | no |
| `held`, as `( \| none_yet \| one (box u32) )`, and any other sum that holds an owner | The handle of a slot that nobody asks for. | no |

[Chapter 25](../.x/spec/25-placement.md) asks for a handle only where a sum names
itself outside a box and a vec, and the checker counts `alloc` and `fail` for the
constructors of such a sum alone. So `cons (dot, nil)` requests a slot, and `circle 3`
requests nothing, also under `no_alloc`. In a sum like `held` or `chain` the box is the
only request of `one (box 1)`, and the constructor asks for nothing. The program still keeps the value in
a slot, which no provider counts and no test prints. A program without a free slot ends
with a limit there and not with `oom`.

The collect filter [walks the payloads](sums.lyr) from each sum to see
whether it reaches itself. The [visit mark](walk/walk.lyr) occupies the
upper four bits of the declaration state. A sum can go from unseen to
waiting and from waiting to read. A second reference leaves it alone.
Finding a cycle can end the walk early, so both waiting and read can
return to unseen before the next walk. The low bits keep the layout.
[A cycle of three sums](../../tests/compiler/placement/values/owning_ring.lyr)
needs a fresh walk from each sum.

## Fields

A field is a type parameter, a declared sum, applied or not, an arrow, whose
[functions](stored.md) copy, or what a part of a tuple may be, as in
`( | dot point | named string | bits (bool, u8) )`. So a field may own a box, a cell, an
array, a vec, or a tuple, a record, an option or a result with [owners](holders.md).

## Type parameters

```lyren full
let either :=
  | a b -> (
    | left  a
    | right b
  )

let assoc :=
  | k v -> (
    | empty
    | entry ((k, v), assoc k v)
  )
```

- A sum may have several type parameters. Each may stand for a number, a bool, a
  text, a value in line of any width, a box or another sum: `either (box u32) bool`,
  `assoc u8 u64`, `list (list string)`, `list (u32 -> u32)`.
- `either u32 bool` and `either bool u32` are two sums, an instance each, with
  constructors and a layout of their own. So one lies in line where another owns a
  slot. An instance is made where the unit first names it, by
  [applied.lyr](applied.lyr), and takes a record of limit 1 for itself and one for each
  of its constructors.
- A constructor takes the instance that surrounds it: a written type, an input, a
  result, a field, the arm of a match. Where nothing does, what it carries tells, as
  `left 3` tells `a`. A parameter that neither tells is taken for a `u32`, so in
  `let v := left true; let w : either bool string := v;` the second binding is
  unsupported `expression`. The checker refuses that one too.
- A constructor that carries nothing takes what the parts beside it tell, as the first
  `leaf` of `node (leaf, "one", leaf)` does for
  `| v -> ( | leaf | node (tree v, v, tree v) )`. The parts of a payload run left to
  right, and each tells the parameters that its written type names before the next one
  runs. Before that, a part whose type shows before it runs, a numeral, a text literal,
  `true`, `false`, a local, a conversion, a field of a local, a full call of a function
  without type parameters, whose callee is typed before its arguments run, or a tuple of
  these, as `(two (), 3)`, tells the parameter that its written type is, and `some` of
  one, as `some "x"`, the `v` of a written `option v`. A written product or record that
  names a parameter takes that type part by part, so a string `a` tells the `k` of
  `node (tree k, (k, u32))` in `node (leaf, (a, 4))`, and so does a local pair of one.
  `entry (key := a, n := 4)` and `(key := a, n := 4)` tell the `k` of a field
  `entry k` in the same way, where their values show a type for each parameter of
  `entry` ([named_arguments.lyr](named_arguments.lyr) `fills_product`). So does a full
  call of a generic function whose arguments show sure types, as `same (u32 2)` in
  `node (leaf, (same (u32 2), 3), leaf)` for `same := | x -> x`: the row of the call
  takes those types, and the instance that they choose is typed before the call runs
  ([uses.lyr](uses.lyr) `template_domain`). The call still runs once, where it stands,
  and finds the same instance. A generic call of a numeral, as `same 5`, shows nothing,
  since the numeral's type is a guess. An open input can take the shape of a
  function, including the types of its captures, before the call collects their
  values. So `apply (| (n : u16) -> n + 1) (u16 7)` tells `u16` in TYP.MATCH.324.
  A call that takes an array still shows nothing.
- In `first 0.1 one` for `first : a -> a -> a`, the numeral can take the fast
  floating format of `one` from a local or a written value of the unit. The two
  input types must name the same parameter. Reading that type in
  [named_arguments.lyr](named_arguments.lyr) does not run the second argument.
- An argument that carries nothing takes, in the same way, what the arguments behind it
  tell before it runs, as `none` in `get none "seven"` for `get : option a -> a -> a`.
  One that carries a payload but tells only part of its type, as `left true` of
  `either a b` in `or_else (left true) (u16 5)` for `or_else : either a b -> b -> b`,
  takes the rest from its payload and the arguments behind it, but only where their
  types are sure: a numeral's type is a guess, so `or_else (left true) 5` guesses `b`,
  while `or_else (left true) (same (u16 7))` takes `u16` from the call.
- A type parameter that no field names takes no room, but two instances that differ in
  it are two types.

## Constructors as values

`round` in `ap round 7` is the function `| (x : u32) -> round x`, whose input has the
type that the declaration writes for the payload. `node` with two fields is
`| (x, y) -> node (x, y)`, since each field may own something, and `some` is
`| x -> some x`. The function is a declaration that the first use makes, see
[built.lyr](built.lyr). So a constructor holds nothing, and one that requests a slot does
so in the call, under the provider that serves there.

One of a sum with type parameters is a [generic function](lowering.md), so a binding
without an arrow, as `let f := full;`, is unsupported `instance`. A parameter that the
payload does not name, as `b` for `left`, is a guess as above. If what surrounds the call
asks for another type, that is unsupported `instance` too. A record or `ok` as a value is
unsupported in the checker.

## Records with type parameters

```lyren full
let env.core.(bool.(bool), text.(string))

let entry :=
  | k v -> (key : k, value : v)

let order :=
  | a -> (compare : a -> a -> bool, name : string)
```

- `entry u8 bool` and `entry bool u8` are two records, an instance each, which
  [applied.lyr](applied.lyr) makes as it makes one of a sum. An instance has the fields
  of a [plain record](README.md) at its types and the same words, so the type
  parameters cost nothing when the program runs.
- `entry (key := 4, value := true)` takes the instance that surrounds it. Where nothing
  does, [records.lyr](records.lyr) reads the values first and they tell `k` and `v`. A
  field waits for a later one if its value alone has no type, as
  `compare := | x y -> x < y` has none. An initializer that no value replaces runs last.
- `(key := k, value := v)` opens a record whose type is known, and so does
  `entry (key := k, value := v)`, which also says which record it is. A pattern with the
  name of another record is a type error, even if the labels are the same.
- A field that owns something moves as a part of a tuple does. A loan of a record that
  owns a box is unsupported, with type parameters or without.

## Sums that copy

- `circle 3` is the row `1 3 0`: the number of the constructor, counted from zero in
  the order of the sum, the words of what it carries, and zeros up to the words of the
  longest payload. The type has a record in the table of [products.lyr](products.lyr)
  with the declaration as its owner, so two sums are never one type. It passes, leaves
  a group and is printed as a [result](results.md) of the same words is.
- The collect filter finds these sums in rounds. The first round finds those whose
  payloads name no other sum, the next one those that hold them, and so on until a
  round finds none. A sum that reaches itself, by whatever types, is never found.
- A value takes 15 words at most. A sum that would need more stays in a slot, although
  it holds no owner, so a function can hold several of them.
- A tuple, a record, an option, a result, an array, a failure, a future and a function
  value may hold one. An arm may have a guard, may look into two of them at once, as
  `match (a, b) with | (dot, dot) -> 1 | _ -> 0` does, and may name the whole value.
- `ref shape` lends a copy, as `ref point` does for a record of words.
- A box holds a number of up to two words, a string or an owner and a cell one word or an
  owner, so they take an enumeration, but neither a tuple nor a sum with a payload that
  copies: `cell (circle 3)` is unsupported.

## Sums in slots

A slot has two payload words. The fields of a constructor take them one after the
other, and where they need more, a field of several words lies in a block of its own.
So does a field that owns something but no slot, as a cell, a vec or a tuple of two
boxes. Both fields may come from one value, as in `node p` for a pair `p`, whose words lie
in a row. The first word of that block is the number of its type, and `drop_row`, which the
program writes, matches on it and drops what the other words tell of.

An arm that takes an owner reads the fields and gives the slot back. Its names drop
before the parts that have none, each group from the last to the first, as the evaluator
orders them.

A constructor without a payload is an immediate tag and requests no slot. The guide to
[lowering](lowering.md) says when a value is dropped and what a match consumes. An arm
may have a guard, which runs before any arm takes something. It first asks for the heads
that its pattern names, since another constructor has other fields in its slot or none.
