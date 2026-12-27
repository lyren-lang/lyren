# How often a function runs in the next-dialect checker

What the [checker](README.md) asks of a function that consumes what it holds.
[calls.lyr](calls.lyr) follows each function to its calls, and
[limits.lyr](limits.lyr) compares the types of two functions.

A clause value that consumes a capture runs at most once, by
[chapter 28](../.x/spec/28-computation.md#functions), and so does a prefix that
holds an owner. After `let f := | () -> shut h;` a second `f ()` is an ownership
error at that call. A clause value that only reads or lends what it captured may
run again. [MEM.OWN](../.x/tests/ownership/owners/calls.lyr) shows both sides of
each rule here, and [its neighbor](../.x/tests/ownership/owners/repeats.lyr) what
the checker learns late.

## The number of a function

A function runs again or once at most. The checker keeps that beside the type
of the arrow, and no written type tells it. A function that runs once does not
copy. So a call uses it up as a move does, a second name takes it over, and what
captures it runs once too.

Three things limit a function:

- its body gives away an owner that it captured, which a call does to a function
  that itself runs once,
- it is a prefix that was given such a value, as `close h` of a function with
  two inputs, also for an input that only lends it, or
- it comes out of a call that was given one, as `later h` for
  `let later := | (x : a) -> (| () -> x)`. After `let n := later 3;` the function
  `n` may run again.

An input without a written type counts as one of a type parameter as long as nothing
tells its type, so `let later := | x -> (| () -> x)` has the same limit, see
[the inputs that nothing tells](awaited.md). [MEM.OWN.371 and
372](../.x/tests/ownership/owners/repeats.lyr) show both sides.

Under a signature each arm tells how often the result runs, and the arm with the
fewest calls counts. A body that calls its own function before all arms have told
takes the result to run again, and no arm may then give another one. Each use of an
alias of a function type, as `let step := u32 -> u32`, has a number of its own.

A shared loan of a place limits nothing here, since [kept loans](loans.md) already follow
it. An exclusive loan of a place allows repeated sequential calls when the prefix's final
result is loan-free, and limits the prefix to one call whenever that result may hold a
loan. A clause value that gives an exclusive loan of a captured place, or updates a
captured place while giving any loan, may still be called in turn on its local (typed or
untyped), where `lend_environment` checks each call, but counts as running once when
passed to an input, stored in a field or matched where the callee does not track its
environment. A new value that an input only lends is an owner that the prefix holds,
since no place has it, so its one call ends it:

```lyren full
let env.core.(mem.(ref), num.(u32))

let handle := new u32

let add : ref handle -> u32 -> u32 :=
  | (handle a) b -> a + b

let main :=
  | () -> (
    let f := add (handle 1);
    f 5
  )
```

A second `f 6` is an ownership error, and so is a use of `f` after `let g := f;`.
With `let h := handle 1;` before it, `add h` may be called again. If the input
borrows a part, as in `add (made ()).left`, the type of the whole tells. The attacks
named `lent_owner_` in [tests/soundness/ownership](../../tests/soundness/ownership)
show both sides.

An option, a result, a sum, a product, a record or an array counts by its parts.
For a record with type parameters, each field counts with the arguments in place.
In [held_record_copy](../../tests/soundness/ownership/held_record_copy.lyr),
`keep` gives a function that returns a `packet u32` twice. It can do so because
both fields copy. An owner supplied by
[the type argument](../../tests/soundness/ownership/held_record_argument.lyr) or
held in [a fixed field](../../tests/soundness/ownership/held_record_field.lyr)
limits it to one call.

## Inputs

An input that is a function has its uses counted in the body of its function. It
takes a function that runs once if each path

- calls it at most once, with all of its arguments,
- passes it once to an input that takes such a function, also to that of the
  function being checked, or
- gives it another name, which is counted in its place.

A clause value that calls the input once is counted in its place too, where a name
or such an input receives it. So `let g := | () -> f (); g ()` is one call of `f`.
As the result of a function a clause value may call several inputs. It then runs as
often as they do, so `compose f g` for `| f g -> (| n -> f (g n))` runs once if it
was given a function that runs once.

A second use on one path means that the function may run again, and so does passing
it to an input that does. Then a function that runs once is an ownership error as
the argument:

```lyren
let twice : (() -> ()) -> () :=
  | f -> (
    f ();
    f ()
  )
```

A written signature changes nothing, as the body tells. Where no body tells, the
function may be called again: the input of an input, a field of a record, the
payload of a sum, the element of an array and a
[callback of a foreign function](bindings.md#foreign-functions). There a function
that runs once is an ownership error if the type was written and unsupported
`generic` if it was inferred, since another type may fit.

## Lazy inputs

[Chapter 21](../.x/spec/21-resources.md#effects-and-handlers) lets an input wait:

```lyren
let or_zero : bool -> lazy (u32 / log) -> u32 / log :=
  | true x  -> force x
  | false _ -> 0
```

A call `or_zero ready (work ())` runs `work ()` only where the body has `force x`. The
[parse filter](lazies.lyr) writes the type as `() -> u32 / log`, the argument as
`| () -> work ()` and the force as `x ()`, and marks the arrow, since `force` uses the
computation up. So the marked arrow has the number of a function that runs once from the
start, and a second `force x` on one path is an ownership error. The effects belong to the
force, so a function that forces its input has them in its type. A local waits in the
same way, as in `let later : lazy (u32 / log) := work ();`. The name of a lazy input goes
on as it is where another function expects one.

The parse filter knows the callee by its name alone. So a function that an expression uses
in any other way than by a call with all its lazy inputs keeps the word, which is
`unsupported type`: a prefix such as `or_zero true`, a pipeline into the lazy input and
the function as a value. So is `lazy` in the type of a field or of a result.
`force` takes a name. [Programs](../../tests/next/rules/evaluation/not_demanded.lyr) and
[RUN.PROG.316–317](../.x/tests/evaluation/programs/endings.lyr) show both sides.

## What is missing

- The checker loses count of an input that is a result itself, as in `| f -> f`, or
  that goes into a type parameter, a value of another type, a guard or a clause
  value which none of the places above receives, or that is called with some of its
  arguments. After that a function that runs once is unsupported `generic` as the
  argument.
- The uses of a [polymorphic input](declarations.md#polymorphic-inputs) are not
  counted, so there a function that runs once is unsupported `generic` as well.
- A function that a call gives counts as holding all that the call was given, also
  an owner that the body dropped. So it may be rejected where it could run again.
- A function that calls itself and gives a function that runs once is unsupported
  `recursion`.
- `(f @ 1 : t -> u)`, which demands exactly one call, is [unsupported](usages.md).
- The call of a function that runs once out of a field, as `r.run ()`, is
  unsupported `expression`. A match may take it out first.
- A sum whose constructors are still being checked counts as an owner.
