# Values behind a dictionary

[55 · Laws and goals](55-laws-and-goals.md) · [Contents](README.md)

`dyn p` is a value of some type that the program no longer knows, together
with the operations `p` that it has. A list of shapes can then hold circles
and squares, and a list of callbacks functions with different captures.
This settles [#9318](https://github.com/lyren-lang/lyren/issues/9318) and
[#9428](https://github.com/lyren-lang/lyren/issues/9428). Everything here is
pending in the checker.

```lyren
let env.core.(
  effect.(fail),
  failure.(oom),
  mem.(alloc, box, ref),
  num.(u32),
)

let {pub} draw :=
  | t -> (area : ref t -> u32,)

let {pub} circle := new u32

let {pub} square := new u32

let {pub} {circles : draw circle} := (area := (| (circle r) -> r * r * 3),)

let {pub} {squares : draw square} := (area := (| (square a) -> a * a),)

let area : {d : draw t} -> ref t -> u32 :=
  | x -> d.area x

let main : () -> u32 / alloc, fail oom :=
  | () -> (
    let shapes : array (box (dyn draw)) 2 := [
      dyn draw (box (circle 2)),
      dyn draw (box (square 3)),
    ];
    area shapes[0] + area shapes[1]
  )
```

The result is 21.

## Making one

`dyn p x` is the one way to make a package, as `u64 x` is for a number. `x` is a
handle to a value of a known type `t`, which is `box t`, `ref t`, `mut t`, `rc t` or
`arc t`. The result is the same handle to `dyn p`. Nothing is packed because a type is
expected somewhere ([D61](37-decisions.md)).

* The dictionary of `p` for `t` is an [implicit binding](18-interfaces.md#implicit-bindings),
  found by its tiers, and `dyn p {d := other} x` gives one by hand. Two packages of one
  hidden type can carry different dictionaries. No rule compares them.
* The handle keeps its place. `dyn p (box x)` requests what `box x` requests and nothing
  more, and a `ref` to a local needs no storage at all. A block that is already there
  serves as well, since any handle can be packed.
* `dyn p` has no size of its own, so it stands only behind a handle. A parameter, a
  field or an element of the type `dyn p` is an error.

## Using one

The compiler gives `dyn p` the canonical dictionary of `p`, whose operations look into
the package. So a general function takes a package like any other type, as `area` above,
and no second name or form exists for the dynamic call. Nobody else may register one.

No form gives the hidden type back. A program that needs to tell the cases apart wants a
[sum](02-language.md).

An operation of `p` can be called on a package if its type names `t` exactly once, as
`ref t`, `mut t` or `box t` in an input. Refuse `dyn p` where the type is written if one
operation of `p` does not fit, and name it:

| Operation | Why it does not fit |
| --- | --- |
| `same : ref t -> ref t -> bool` | Two packages can hide two types |
| `make : () -> t` | The result has no size, and no input has a dictionary |
| `take : t -> u32` | The input has no size. Write `box t -> u32` |

Split such a protocol in two. The part that fits can be packed. The same holds for a
field that is a type, as `item`: make it a parameter, as in `dyn (source u32)`. A law of
`p` stands for the hidden type with its own dictionary and not for `dyn p`, so a protocol
with laws needs a part without them for this.

The rows of the operations are part of `p`, so each dictionary keeps to them, and a call
on a package has the row that `p` writes.

## What the type promises

`dyn p` says what every holder may rely on:

| Written | Promise |
| --- | --- |
| `dyn p` | The hidden value holds no loan and stays on its [worker](29-concurrency.md#workers) |
| `dyn {r} p` | It may hold loans of the region `r` |
| `dyn (p, send)`, `dyn (p, send, sync)` | It may [cross](21-resources.md#sharing-and-asynchronous-work). Making the package checks the hidden type |
| `dyn (p, q)` | It has the operations of both |

A package with more promises fits where one with fewer is expected only through a new
`dyn p x`. That costs nothing at run time when the fewer operations stand in the same
dictionary.

## Functions

A function type is a protocol with one operation, its call. So a package of a function
is `dyn (a -> b / e)`, with the row of the call in it:

```lyren
let env.core.(
  effect.(fail),
  failure.(oom),
  mem.(alloc, box),
  num.(u32),
  universe.(type),
)

let change : type := u32 -> u32

let step := box (dyn change)

let steps : u32 -> step / alloc, fail oom :=
  | 0 -> dyn change (box (| x -> x))
  | n -> (
    let inner := steps (n - 1);
    dyn change (box (| x -> inner (x + n)))
  )
```

A handle to a package of a function is applied as the function is. The call lends the
captures, so a function that uses one of them up cannot be packed. Keep such an owner in
an `option` and take it out.

`box (u32 -> u32)` is no package. It holds one of the functions that the program is known
to put there, in the size of the largest one. Without a package a function value cannot
hold one of its own kind, since it would have no finite size. That is an error of the
[layout](25-placement.md#finite-representation-and-costs) at the capture, like an inline
record that holds itself, and every stage reports it. `steps` without `dyn` and `box` is
such a program.

## Cost

A handle to a package is the address and one more word, which names a constant record for
the pair of type and dictionary: the destructor, the size, the alignment and the
operations. A call is one load and one indirect call. Dropping an owner runs the hidden
destructor and gives the block back with its own size. Where the compiler sees the type it
calls directly, and no record remains. [Inspection](45-inspection.md) lists the records
and the indirect calls that stay.

See the [cases](../tests/types/layout/packages.lyr).
