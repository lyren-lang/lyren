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
out as functions, and the checks read nothing else:

| Source | Behind the parse |
| --- | --- |
| `expr t` | `* -> t` |
| `quote e` | `(\| * -> e)` |
| `splice c` | `(c) *` |

The sign `*` stands for a `()` with a mark. With it the names keep their meaning without
a renaming, since the scopes are those of functions. `lyr exec --interpret` runs code as
it runs any function.

**A build puts the code in its place.** Once the unit has passed the checks, the
[evaluator](../interpret/stages.md#code-in-its-place) computes the code of each splice of
the program and writes the tree with that code where the splice was. So `main` above is
`let x := u32 9; (let x@1 := u32 2; x * u32 10 + x@1)`, and neither the generator nor Coda
sees a function of it. [The driver](../cli/spliced.lyr) then checks that tree as if somebody had
written it. Nobody can tell the difference by a value or an effect, but a tail call in a
quotation is one for the function that splices it, and code may be made by recursion.
[Code without closures](closure_free.md) measures both ways.

The program calls its code as the evaluator does where the build leaves a splice alone:

| Where | Why |
| --- | --- |
| A unit that is [built in parts](../build/next.md) | A part does not have the code of the others |
| A splice whose code holds a value of the build that is no number, truth value, character or text | The filter writes no literal for it |
| A splice whose code needs the type of a number that no program can write | The number could get another type in its new place |
| A splice that takes an owner which its code does not name | The call ends the owner, and the code alone would keep it |
| A program that the checks or Coda refuse once the code is in place | They have limits for how deep an expression may be |

The last row is about a program. With `--world`, `--wasm-core`, `--wasm-poll` and
`--origins` a build tries no calls after Coda and shows its refusal.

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
- A function may make code by recursion, as `power` in chapter 40. A build stops at
  [64 splices inside one another](../interpret/stages.md#code-in-its-place), at 32,768
  nodes of the tree for one splice and at the steps of an evaluation. The message names
  the splice. Where a splice stays a call, the generator has no such recursion through
  functions and gives `unsupported recursion`.
- `fail` in what computes the code is `unsupported effects`. The
  [full profile](../.x/spec/52-comptime.md#effects-and-private-storage)
  allows recovery in the build and stops on unhandled failure.

[Typed macros](notation.md) are the other way to write code for a build. They take tokens
of a call and work on numbers.
