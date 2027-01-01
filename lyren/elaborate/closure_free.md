# Code without closures

Can a program be sure, from a type and not from an optimizer, that an abstraction leaves
no closure at run time? This page compares [typed quotations](quotes.md) with a system
that makes this promise. No rule of the language changes here. The programs were
measured on 1 January 2027, on x86-64.

| Paper | Read | What it has for Lyren |
| --- | --- | --- |
| [Closure-Free Functional Programming in a Two-Level Type Theory](https://andraskovacs.github.io/pdfs/2ltt_icfp24.pdf) (Kovács, ICFP 2024) | The first nine tenths, by a tool | Monads and streams as code of a language whose functions neither take nor store functions |
| [Staged Compilation with Two-Level Type Theory](https://arxiv.org/abs/2209.09729) (Kovács, ICFP 2022) | The abstract | Staging by evaluation, with a proof that it is sound and stable |

In the paper the promise has two parts. A build removes everything of the meta level,
and a type of the object level has no function in an argument or a field. Nothing about
it depends on an optimizer. The paper shows no times.

## What Lyren does today

A build puts the code of each splice [in its place](quotes.md), before any optimizer. Two
programs of the paper are written here in three ways, as a direct program, with plain
functions, and with quotations
([state monad](../../tests/next/rules/types/code_state.lyr),
[stream with `concat_map`](../../tests/next/rules/types/code_stream.lyr)). The plain
functions take values where the quotations take code, and a `() -> u32` for the end of a
stream. The rows "as calls" are the programs with quotations as a build made them before
([#10354](https://github.com/lyren-lang/lyren/issues/10354)): `quote e` was a function and
`splice c` a call. The last row is the stream with each splice put in place by hand.

| Program | Calls of closures in Coda before the optimizer | Bytes of the program | 199,990,000 items |
| --- | --- | --- | --- |
| State, direct | 0 | 1,552 | |
| State, plain functions | 7 | 3,040 | |
| State, quotations as calls | 18 | 4,768 | |
| State, quotations | 0 | 1,552 | |
| Stream, direct | 0 | 1,444 | 78 ms |
| Stream, plain functions | 5 | 3,168 | `the call stack is full` |
| Stream, quotations as calls | 24 | 6,240 | `the call stack is full` |
| Stream, quotations | 0 | 1,444 | 77 ms |
| Stream, expanded by hand | 0 | 1,444 | 76 ms |

The times are medians of 15 runs on a virtual machine with a Xeon at 2.3 GHz.

- **Quotations cost nothing.** The state monad with them is the same file as the direct
  program, byte for byte, and the stream the same as the one expanded by hand.
- **A tail call stays one.** As calls, the records of the code are in the frame of the
  function that splices it. So `run` in the stream took a frame for each step, and already
  1,999,000 items were too many.
- **Plain functions depend on the optimizer.** It removes their closures in some programs.
  Another version of the stream with plain functions took 173 ms in an earlier
  measurement, and the one here keeps closures and fills the stack.
- **Some splices stay calls.** [The list](quotes.md) has each case, as a unit that is built
  in parts. Nothing tells the programmer about it.

## What the checker refuses

The shape of the paper's programs fits, but not in general. `bind` of the state monad
works with letters for the values, and the steps need names of their own.

| Part of the paper | In Lyren today |
| --- | --- |
| `let` before a continuation, `quote (let now := splice c; splice (k (quote now)))` | Accepted for `expr u32`, `unsupported generic` for `expr a` |
| The state of `concat_map` has a type that depends on the outer item | `unsupported generic` for a type from a function such as `bool -> type 0`. The stream has one state type for all inner streams |
| Code made by recursion | Accepted, up to [64 splices inside one another](../interpret/stages.md#code-in-its-place) |

## Where owners and effects change the translation

| Question | Answer |
| --- | --- |
| Code that gives an owner away, in two arms of one `match` | Accepted, since one arm runs |
| The same code in two places that both run | [`rejected ownership`](../../tests/soundness/ownership/code_spliced_twice.lyr) |
| The `let` above with `expr (box u32)` | Rejected: `quote now` may run once, and nothing says that `k` splices it once. An input `(x @ 1 : expr (box u32))` of `k` would say it and is `unsupported binder` |
| A continuation that gives an owner away, spliced in two arms | `unsupported generic`. The same program with plain functions is accepted |
| Code with an effect, spliced twice | Accepted, and the effect runs twice. `expr (t / e)` shows that it may, and a `let` in the quotation makes it once |
| A continuation with an effect | The makers have to name it, as `expr (u32 / diverge)` or with a letter `expr (t / e)` |
| A maker with an effect of its own | `rejected effect` for `log`, so code never depends on what a run did |

The paper's translation binds each state with a `let` and hands its name to the
continuation. That step is the one that fails for owners. It needs the count on the input
of a continuation, and then expansion may not copy the continuation. The paper's join
points, which keep a continuation in one place, become functions that run once.
Effect rows need no change: the row is on the code, so a splice has it in either way.

## What follows

**No change to [chapter 52](../.x/spec/52-comptime.md), and no lint yet.**

- **The type `expr t` says most of it.** What makes code is gone from a program, and a
  closure stays only where the code itself has a function. Lyren allows that, as
  `quote (| x -> x + splice n)` does, and the paper's object level does not. So the full
  promise also needs a check that the code in one splice has no function as a value.
- **It is no guarantee yet.** A splice may stay a call, see above. A promise has to say so
  at that splice, or the build has to read the rest of them.
- **A lint is for that time.** Its answer for plain functions would depend on the
  optimizer.
- **Use quotations where an abstraction must cost nothing.** Each splice adds its own copy
  of the code, so a large one in many places belongs in a function.
