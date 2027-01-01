# What inference of borrows would accept

[Kept loans](loans.md) refuses some programs that are valid. This page sorts 32 of them
by the reason, and asks whether an inference without written regions would take them.
No rule of the language changes here. The programs were checked on 1 January 2027.

| Paper | Read | What it has for Lyren |
| --- | --- | --- |
| [Fully-automatic type inference for borrows with lifetimes](https://theory.stanford.edu/~aiken/publications/papers/oopsla26.pdf) (Brandon et al., OOPSLA 2026) | All but the last twentieth, without the appendix | An inference of owners, borrows and lifetimes for a pure language. Where a borrow does not fit, it inserts a count |
| [Pure Borrow](https://arxiv.org/abs/2604.15290) (Matsushita, Ishii, PLDI 2026) | The first five sixths | A library for Linear Haskell. Lifetimes are written as types and ended by hand, and its authors leave a checker that finds them to later work. It infers nothing that Lyren could use |

The rest of the page is about the first one. Lyren inserts
[no counts](../.x/spec/21-resources.md#placement-and-costs), so "yes" below means that
the inference types the program without a count. These answers are worked out by hand
from the rules in the paper. Its implementation was not run.

## The groups

The programs come from four places: the [open parts](loans.md#open-parts) of the checker,
the fold of [#7409](https://github.com/lyren-lang/lyren/issues/7409), the callback of
`text.split`, and attacks in [tests/soundness/ownership](../../tests/soundness/ownership),
changed so that the owner lives long enough. For example, `until kept` is
`callback_result_option` and the fold is `curried_callback_tree_kept`. A name such as
`mutable_loan` is the reason within `unsupported region`.

Here `handle` is a declared type that does not copy, `a` and `b` are handles, and
`look : ref handle -> u32`.

| Group | Programs | Typed without a count | Accepted today if it is written otherwise |
| --- | --- | --- | --- |
| [A local place changes and holds a loan](#a-local-place-changes-and-holds-a-loan) | 15 | No | Often, with a new `let` in place of a write |
| [A callback gives back the loan that it got](#a-callback-gives-back-the-loan-that-it-got) | 6 | Yes, from the bodies | Yes, with a named region. Not for texts |
| [A function with a loan goes through a type with regions](#a-function-with-a-loan-goes-through-a-type-with-regions) | 4 | Yes | One of them, with the call in place |
| [A callback gives back another loan](#a-callback-gives-back-another-loan) | 3 | Yes | Yes, with that loan outside of the callback |
| [An owner without a name behind an operand](#an-owner-without-a-name-behind-an-operand) | 2 | Yes | Yes, with a name for the owner |
| [A result keeps one of two inputs](#a-result-keeps-one-of-two-inputs) | 2 | Yes, from the bodies | Yes, with a named region. Not for texts |

### A local place changes and holds a loan

Each program writes a loan to a `cell`, a `mut` place or a `vec` of the same body, and
everything that is lent outlives the place.

| Program | Answer |
| --- | --- |
| `let c := cell (ref a); look (cell.get c)`, without any write | `mutable_loan` |
| `let c := cell (ref a); cell.set c (ref b);` | `mutable_loan` |
| The same with two places of `u32` in place of handles | `mutable_loan` |
| `let c : cell (option (ref handle)) := cell none; cell.set c (some (ref a));` | `mutable_loan` |
| `let best := mut (ref a); best := ref b;` | `unsupported expression` |
| The same with two places of `u32` | `unsupported expression` |
| The same where `larger best (ref b)` chooses | `unsupported expression` |
| `let best := mut (none : option (ref handle)); best := some (ref a);` | `mutable_loan` |
| `let best : str := mut (string.view x); best := string.view y;` | `mutable_loan` |
| `let v := mut (vec.empty () : vec (ref handle)); vec.push (ref a) v` | `unsupported region` |
| `put (ref c) (ref b)`, where `put : ref (cell (ref {q} handle)) -> ref {q} handle -> ()` | `stored_loan` |
| `exchange (ref c) (ref b)`, where `exchange : ref (cell a) -> a -> a` | `free_type` |
| `fill slot (ref b)`, where `fill : mut (option a) -> a -> ()` | `mutable_loan` |
| `let f := mut (\| (n : u32) -> n + look a); f 1` | `mutable_loan` |
| `f := match f 1 with …`, where one arm gives such a function | `mutable_loan` |

The paper does not help. Its source language is pure. For a mutable reference it says
that a read has to give an owner, since a write may free what a borrow still shows. That
is a count for each read. Contents behind a counted pointer are owned for the same
reason, so a growing array never holds borrows.

Lyren can do better, and partly does. A local cell may hold texts, and a local `vec` may
hold texts and references to numbers: the place [takes on](vec_loans.lyr) each loan that
goes into it, and a later use of the place is a use of all of them.

### A callback gives back the loan that it got

| Program | Answer |
| --- | --- |
| `visit a (\| h -> some h)`, where `visit : ref handle -> (ref handle -> a) -> a` | `free_type` |
| `until kept (ref a)`, where `until : (ref s -> option a) -> ref s -> a` | `free_type` |
| `fold_in last (ref first) (ref t)`, a fold over a tree that keeps a key | `free_type` |
| `run_kit (get := same, use := look) (ref a)`, where the callback is in a record | `rejected region` |
| `visit (string.view x) (\| s -> s)` with a text | `free_type` |
| A fold over a text that keeps a part, as `text.split` takes one | `free_type` |

The signature does not say that `visit` hands on its own input. It could lend a local,
and then the result would show what has ended. So the refusal is right as long as a
caller sees [the signature alone](../.x/spec/26-destruction.md#loans-of-results-callbacks-and-failures).
The paper sees more: it makes a copy of each function for each type and each closure, and
then reads the bodies.

A region says what is missing, and then each of the first four is accepted:

```lyren
let visit : ref {r} handle -> (ref {r} handle -> a) -> a :=
  | h f -> f h
```

The message does not say so. It asks for "a type without borrows". A `str` has no name
for its region, so the last two have no such way out.

### A function with a loan goes through a type with regions

| Program | Answer |
| --- | --- |
| `hold (go := pick b, n := 1)`, where `go : ref {z} handle -> ref {z} handle`, in `main` | `held_loan` |
| The same in a function whose two inputs have one region `r` | `held_loan` |
| `inside (wrap x) y`, where both take and give `option (ref {r} handle)` | `held_loan` |
| `again (again (some x))`, where `again : option (ref {s} t) -> option (ref {s} t)` | `held_loan` |

The types say enough, so an inference for one body is enough as well, and no signature
would depend on a body. `inside (some x) y` is accepted, since the checker
[reads the region](inner_regions.lyr) from constructors but not from calls.

### A callback gives back another loan

| Program | Answer |
| --- | --- |
| `with_handle (handle 2) (\| h -> ref a)`, where `with_handle : handle -> (ref handle -> a) -> a` | `free_type` |
| The same in a function that got `a` as `ref {r} handle` | `free_type` |
| The same with `(ref handle -> ref {r} handle)` as the type of the callback | `rejected region` |

These are valid by the signature alone, since the result cannot name the region of `h`.
What the checker lacks is the difference between a loan from the input of the callback
and one from around it.

### An owner without a name behind an operand

| Program | Answer |
| --- | --- |
| `xs[1] + look (ref (handle 1))` | `live_loan` |
| `cell.set c (look (same (ref (handle 6))))` | `live_loan` |

[Owners without a name](loans.md#owners-without-a-name) gives the reason: the owner is
lifted before the whole expression, and then it would run before the operand.

### A result keeps one of two inputs

`choose : ref handle -> ref handle -> ref handle` gives its first input. A caller that
drops the second one while it holds the result gets `rejected ownership`, also with
`str`. The paper reads from the body that only the first one is kept. In Lyren that is
`ref {r} handle -> ref handle -> ref {r} handle`, which is accepted.

## What follows

- **Nothing to adopt from the papers.** The first one answers 17 of the 32. For 8 of
  them it reads the bodies of other functions, which would make a change within a
  function break its callers. Regions in the signature already do that work, except for
  texts. The largest group is out of its reach.
- **The smallest change for the largest group** extends what Lyren has: a local `cell`,
  `mut` place or `vec` takes on every shared loan that is stored in it, as it does for
  texts ([#10334](https://github.com/lyren-lang/lyren/issues/10334)). That is for the first ten programs of the group. The three with a call need the
  same for what a [signature says](loans.md#what-a-call-stores) that the call stores.
  Functions come last, since a place would also have to know what they capture.
- **Signatures stay independent of bodies** under this change. It looks at one body and
  at the signatures of what that body calls.
- **The message** of `free_type` could name the region as the way out. That alone
  would help with four programs that are refused for a good reason.
