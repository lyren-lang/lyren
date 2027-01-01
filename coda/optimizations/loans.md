# Loans and raw pointers

[Plan](../optimizations.md) · [Facts](facts.md) · [Memory](memory.md) · [Rule](rule.md)

[F2](facts.md#f2-independent-memory-from-loans) lets a pass treat memory under
a loan as independent. Unsafe code can break that, so a language has to say
which raw accesses are valid. Rust has two models for it, [Stacked Borrows][stacked]
and [Tree Borrows][tree]. This page runs the same programs in both and in Lyren
([#8270](https://github.com/lyren-lang/lyren/issues/8270)). It changes no
language rule.

The result in short:

- Lyren stays stricter than both on purpose. An exclusive loan is active as soon
  as it exists, and [chapter 18](../../lyren/.x/spec/18-interfaces.md#raw-access-model)
  already has the tree of loans and the ranges that Tree Borrows adds.
- No row of the memory plan needs a rule from Tree Borrows. What Tree Borrows
  permits beyond Stacked Borrows is the order of two reads, and Coda can
  exchange those anyway.
- Two questions stay open in the text, [below](#what-the-text-does-not-decide).
- The evaluator refuses calls that chapter 26 permits
  ([#10311](https://github.com/lyren-lang/lyren/issues/10311)).

## The same programs in three models

`x` is a mutable local that holds a number. `p` comes from `ptr.from_mut x`
unless the row says otherwise. The Rust columns are runs of Miri (nightly of
2026-12-31) with its default and with `-Zmiri-tree-borrows`. The chapters
decide the column *Lyren*. The evaluator is `lyr run --interpret`, which checks
each access. The checker accepts every row that it can lower, because a raw
pointer keeps no loan, and the native program then runs the accesses in the
order of the source.

| Program | Stacked | Tree | Lyren | Evaluator |
| --- | --- | --- | --- | --- |
| Read `x`, then make the first write through `p` ([ptr_owner_read]) | valid | valid | invalid. Explicit loans [activate immediately][reserve]. | invalid |
| Write `p`, read `x`, read `p` ([ptr_owner_after]) | valid | valid | invalid. An active exclusive child suspends its parent. | invalid |
| Write `p`, read `x`, write `p` | valid | **invalid** | invalid, as above | invalid |
| Write `p`, then use only `x` ([ptr_last_use]) | valid | valid | [open](#what-the-text-does-not-decide) | valid |
| Lend `x` to a `mut` input that never writes, then write `p` ([ptr_unused_loan]) | invalid | **valid** | invalid. Two exclusive loans conflict [even without writes][table]. | invalid |
| `p` from `ptr.from_ref x`, `q` from `ptr.from_mut x`, read `p`, write `q` | invalid | **valid** | invalid. A shared loan refuses an exclusive one. | invalid |
| `p` from `xs[0]`, move it by one element, access `xs[1]` | invalid | **valid** | refused. [Never widen][derive] the loan of a part. `ptr.offset` fails with `bounds`. | unsupported |
| Pointers to `xs[0]` and `xs[1]`, used in turn | valid | valid | valid. The ranges are disjoint. | valid |
| Two copies of `p`, used in turn | valid | valid | valid. A copy shares its origin. | valid |
| `r` from `ptr.as_const p`, write `p`, read `r` ([ptr_narrowed]) | valid | valid | [open](#what-the-text-does-not-decide) | invalid |
| Write `x`, then read `p` | invalid | invalid | invalid | invalid |
| `p` from `ptr.from_ref x`, write `x`, read `p` | invalid | invalid | invalid | invalid |
| Write `q` from a second `ptr.from_mut x`, then write `p` | invalid | invalid | invalid | invalid |
| Use `p` inside a call that holds `x` as `mut` | invalid | invalid | invalid | invalid |
| `p` from `ptr.from_ref x`, call `add x (x + n)` or `add x (ptr.read p)` | valid | valid | valid. The loan of the input is only [reserved][reserve] until the call starts. | **invalid**, [#10311](https://github.com/lyren-lang/lyren/issues/10311) |
| Write a cell while a shared pointer to it lives | valid | valid | valid. Shared loans leave out declared cells. | unsupported |

The Rust twin of a `mut` input is a parameter `&mut u32`, and that of
`ptr.from_mut x` is `&mut x as *mut u32`. In the row with `add`, the twin is a
method call, since Rust reserves only the receiver there. Rust also lets a cast
to `*const` keep the identity of the old pointer, which explains the row with
`as_const`.

## Which rule permits which row

Each entry assumes that the accesses go through one origin with an active
exclusive loan unless it names a shared one. *Unknown code* is a call whose
accesses are not known.

| Row | Rewrite | Rule of Lyren | Tree Borrows |
| --- | --- | --- | --- |
| [M6](memory.md) | Keep a loaded value across unknown code | Shared loan: overlapping writes are [frozen][table]. Exclusive loan: no other path may write. | Same |
| M6 | Forward a store to a later load across unknown code | No other path may write while the loan is active | Same |
| M7 | Drop a store that a later one covers, across unknown code | No other path may read while the loan is active | Same, after the first write |
| M7 | Drop a last store because nobody reads afterwards | **None.** The owner may read once the loan ends. Needs the end of the storage, not of the loan. | None |
| M16 | Carry a stored value to the next iteration | As for M6, if the loan is active during the whole loop | Same |
| M16 | Move the store behind the loop | As for M7, and the loop must run at least once. A pass [may not add](../.x/spec/semantics.md) a write to a path without one. | Same |
| M19 | Two accesses are independent because their ranges are disjoint | Loans cover [projected ranges][tree18] | Same |
| M19 | Two accesses are independent because one origin is exclusive | The conflict table, over the live part of the loan only | Same, after the first write |
| M19 | Exchange two loads | None needed. Neither load changes memory. | Permitted, not under Stacked Borrows |

Chapter 18 sets the limit for all of them: disjointness holds only over the
proven ranges and active lifetimes, and a temporary loan gives
[no fact for a whole function][tree18]. The
fact must therefore name the points where the loan begins and ends. Tree
Borrows has *protectors* for loans that last as long as a call. In Lyren the
caller's loan for a `mut` or `ref` input already does, so a pass may use it
from the entry to the exit of the callee.

The stricter start of a loan gives one thing that Tree Borrows lacks. Before
the first write, Tree Borrows lets others read, so a store cannot move up across
unknown code. In Lyren it can, provided that the unknown code always returns and that the
store happens on every path after it.

## What this means for Coda

Coda has [no undefined instruction](../.x/spec/semantics.md) and no pointer that
promises not to alias. Today [loads.lyr](../graph/loads.lyr) and
[steady.lyr](../graph/steady.lyr) compare addresses and effects and use no
loan. So they stay correct for every program above, the invalid ones included.

That changes once F2 supplies facts. The checker accepts a program that keeps a
raw alias of a `mut` input, as in this callee:

```lyren full
let env.core.effect.(state)
let env.core.mem.(mut)
let env.core.num.(u32)
let env.core.ptr.(ptr, ptr_mut, unsafe)

let both : mut u32 -> ptr_mut u32 -> u32 / state, unsafe :=
  | x p -> (
    x := 13;
    ptr.write p 20;
    x + 0
  )
```

With `p` from `ptr.from_mut` of the same place, the program is invalid, and
the native code gives 20. Forwarding the store would give 13. The loan of `x` is a fact
only if the caller kept the contract of its `unsafe` block, which is
[Q10](order.md#questions). As long as the answer there is no, lowering must not
attach an F2 fact where unknown or `unsafe` code can reach the range through a
raw pointer. A function without `unsafe` is not enough, since its caller may
hold the pointer. The range must come from storage whose address no raw pointer
took.

Passes keep no record of loans, so exchanging two loads in Coda cannot turn a
valid program into an invalid one. A rewrite of Lyren source could: reading `p`
and then `x` is valid, the opposite order is not. Rewrites on source or on the
checked tree must not exchange reads of two origins.

## What the text does not decide

1. **When does the loan of a raw pointer end?** Chapter 18 suspends the parent
   until *release*, and chapter 26 keeps raw accesses out of its regions.
   No text names the release of a loan that a raw pointer holds.

   ```lyren
   let p := ptr.from_mut x;
   with unsafe
     ptr.write p 42;
   x := x + 1;
   ```

   The evaluator calls this valid: the access of the owner ends `p`, and only a
   later use of `p` is an error. If the loan lasted as long as the name `p`, the
   last line would be the error. The reading of the evaluator matches both Rust models
   and needs no new syntax.
2. **Is `ptr.as_const p` a child of `p` or a copy with fewer rights?**

   ```lyren
   let p := ptr.from_mut x;
   let r := ptr.as_const p;
   with unsafe
     ptr.write p 42;
   with unsafe
     ptr.read r
   ```

   [Chapter 23](../../lyren/.x/spec/23-provenance.md) calls the conversion
   explicit and irreversible. As a child, `r` ends with the write, which is
   what the evaluator does. As a copy it stays valid, as in Rust. No row above
   depends on the answer.

## What does not carry over

Tree Borrows delays the exclusive state until the first write because much Rust
code makes a `&mut` and only reads through it at first. The authors ran both
models on 30,000 crates, and Tree Borrows refused 54 % fewer tests. Lyren has
no such body of code, and its strict start is simpler to
check and permits more. The reason to look again would be real unsafe Lyren code that
reads through the owner while it holds a pointer that writes.

*Free to Move* ([arXiv 2510.08939](https://arxiv.org/abs/2510.08939)) tracks which
values an effect uses or ends, over reachability types. By its abstract it is
about moves and has no loans, so it does not answer the questions here. The
full text was not read.

[derive]: ../../lyren/.x/spec/23-provenance.md
[ptr_last_use]: ../../tests/compiler/execution/cases/ptr_last_use.lyr
[ptr_narrowed]: ../../tests/compiler/execution/cases/ptr_narrowed.lyr
[ptr_owner_after]: ../../tests/compiler/execution/cases/ptr_owner_after.lyr
[ptr_owner_read]: ../../tests/compiler/execution/cases/ptr_owner_read.lyr
[ptr_unused_loan]: ../../tests/compiler/execution/cases/ptr_unused_loan.lyr
[reserve]: ../../lyren/.x/spec/26-destruction.md#reservation-and-activation
[stacked]: https://plv.mpi-sws.org/rustbelt/stacked-borrows/
[table]: ../../lyren/.x/spec/26-destruction.md#borrow-checking
[tree]: https://doi.org/10.1145/3735592
[tree18]: ../../lyren/.x/spec/18-interfaces.md#raw-access-model
