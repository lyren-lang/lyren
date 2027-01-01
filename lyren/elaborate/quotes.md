# Typed quotations

What the [checker](README.md) and the filters around it make of `expr t`,
`quote e` and `splice c`. Chapter 40 has [the rules](../.x/spec/40-reflection.md#typed-quotations).

```lyren
let env.core.syntax.(expr, quote, splice)

let shadow : expr u32 -> expr u32 :=
  | code -> quote (
    let x := 2;
    splice code * 10 + x
  )

let main :=
  | () -> (
    let x := 9;
    splice (shadow (quote x))
  )
```

The result is 92. The `x` of `main` is 9 also in the quotation of `shadow`, which has an
`x` of its own.

**Code is a computation that waits.** The [parse pass](quotes.lyr) writes the three words
out as functions, and no later stage reads them:

| Source | Behind the parse |
| --- | --- |
| `expr t` | `* -> t` |
| `quote e` | `(\| * -> e)` |
| `splice c` | `(c) *` |

The sign `*` stands for a `()` with a mark. With it the names keep their meaning without
a renaming, since the scopes are those of functions. The evaluator and the generator run
code as they run any function.

**The direct compiler puts code in its place.** Behind all checks
[request `X`](../coda/splices/README.md) computes what each splice stands for and writes the
expression there, with a new name for each local. The new tree is checked like any source.
So a tail call in a quotation is one of the function that splices it, makers by recursion
work in a native program, and no closure is left for the optimizer. Code that holds an
owner stays a function, and so does code of a maker that takes sums or records apart
([what stays](../coda/splices/README.md#what-stays-a-function)). Code over the limit of a
build does too, and `N39` names it.
[Code without closures](closure_free.md) measures it.

| Filter | Its part |
| --- | --- |
| parse | [quotes.lyr](quotes.lyr) writes the words out |
| group | [phases.lyr](phases.lyr) counts the stages: one more in a quotation and one less in the argument of a splice. A name used below the stage that bound it is `rejected stage` |
| checker | [code_types.lyr](code_types.lyr) gives `*` a type of its own, so `expr t` meets no function type. No clause takes a `*`, as `\| _ -> 3` would for `expr u32`, and no letter or unknown stands for its type, or a generic function could [make code by hand](../../tests/soundness/types/code_by_letter.lyr). [constants.lyr](constants.lyr) asks that the argument of a splice has no effect: `log` and entropy are `rejected effect`, and others are `unsupported effects` |
| settling | [code_spelling.lyr](code_spelling.lyr) writes the type as `expr t` in a message |

The [rules for calls](calls.md) count what is in a quotation. So code that gives an owner
away may be spliced once, and `quote (splice c + splice c)` rejects it, as
[this attack](../../tests/soundness/ownership/code_spliced_twice.lyr) shows.

- A word stands before exactly one argument. A declaration that uses one in another way,
  as `map quote xs` or `quote f x`, keeps all of them, and the names are then
  `rejected scope`. `quote (f x)` is the code of a call.
- A module that declares one of the words has its own meaning of it, and the modules
  beside it keep the word.
- A local of a program holds no code for a splice in the same program:
  `let c := quote 3; splice c` is `rejected stage`, since a build has no locals of a run.
  A declaration `let c := quote 3` outside of it works.
- An input for code needs its type, as `(c : expr u32)` or in a signature. Without one,
  `splice c` tells nothing about `c`.
- A function that makes code by recursion, as `power` in chapter 40, runs in the
  evaluator and in a program of the direct compiler. The generator has no such recursion
  through functions yet and gives `unsupported recursion`.
- `fail` in what computes the code is `unsupported effects`. The
  [full profile](../.x/spec/52-comptime.md#effects-and-private-storage)
  allows recovery in the build and stops on unhandled failure.

[Typed macros](notation.md) are the other way to write code for a build. They take tokens
of a call and work on numbers.
