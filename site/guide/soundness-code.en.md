# Compiler correctness

A product with zero is zero, but the compiler must not skip the other operand if that has an effect. This page follows a test of that rule from its source to native execution, and then a separate test of the optimizer of Coda.

## Behavior that translation must keep {#observations}

In [product_with_zero_runs](https://github.com/ubugeeei-prod/lyren/blob/main/tests/soundness/code/product_with_zero_runs.lyr), `bump xs n` adds `n` to the first element and returns `n`. The element starts at zero. Work out the four components of the result separately.

```lyren
let a := 0 * bump xs 1;
let b := bump xs 10 & 0;
let c := bump xs 100 - bump xs 100;
let _ := bump xs 1000;
(a, b, c, xs[0])
```

The multiplication, bitwise AND and subtraction all give zero. The counter goes through 1, 11, 111, 211 and 1211. Reusing the first call with 100 for the second would give the right difference and the wrong counter, 1111. The expected tuple `(0, 0, 0, 1211)` makes that error visible.

The [soundness obligations](https://github.com/ubugeeei-prod/lyren/blob/main/lyren/.x/spec/12-kernel.md#soundness-obligations) call for a simulation relating execution before and after erasure, then a proof of each lowering pass or a checked translation certificate. Observations include traces, failure, resource bounds and the calling convention at binary boundaries. Unsafe imports and device behavior need explicit assumptions. This is the standard for certification. A finite test suite or a compiler reproducing itself cannot meet it alone.

## Follow one source down two paths {#paths}

The [suite 70 driver](https://github.com/ubugeeei-prod/lyren/blob/main/tests/compiler/soundness/judge.lyr) parses a next-dialect case, checks declaration groups and settles the checker's result. For an accepted case with a specified result it obtains an evaluator observation and tries to produce a native program.

```text
evaluator     tree + settled information -> evaluation -> observation
generator     tree + declarations + settled information -> S0 -> B0 -> native
```

The [generator](https://github.com/ubugeeei-prod/lyren/blob/main/lyren/generate/README.md) collects declarations before emitting S0. C0 compiles that source to B0 for native lowering. The two paths share a parse tree. For compile-time expressions the native path can even use values supplied by the evaluator. Agreement can miss a shared mistake. Computing 1211 directly from the source supplies a third point of comparison.

The [trusted base](https://github.com/ubugeeei-prod/lyren/blob/main/lyren/compiler/dependent/trusted.md#what-else-has-to-hold) illustrates the same dependency for the dependent checker itself. Its executable relies on C0 and the lowerer from the pinned boot image. Rechecking a proof term does not compare that machine code with its source.

## Ask when a bound was true {#bounds}

In [proved_index_then_cut](https://github.com/ubugeeei-prod/lyren/blob/main/tests/soundness/code/proved_index_then_cut.lyr), the vec holds 1 and 2 and the index is 1. The first arm wins because 1 is less than 2.

```lyren
let env.core.(
  array.(vec),
  effect.(fail, state),
  failure.(bounds),
  mem.(mut),
  num.(u32),
)

let f : mut (vec u32) -> u32 -> u32 / state, fail bounds :=
  | xs i when i < vec.len xs -> (
    let _ := cut xs;
    xs[i]
  )
  | _ _ -> 77
```

`cut` pops twice and returns 7. The length is now zero. The guard has already selected the arm, so there is no return to 77. The read requests `fail bounds` and the caller's `with attempt` catches it. The expected end is `value err bounds`. In [the twin](https://github.com/ubugeeei-prod/lyren/blob/main/tests/soundness/code/proved_index_then_cut_twin.lyr) the read saves 2 before the call, then adds 7, giving `value ok 9`.

The checker [forgets length facts](https://github.com/ubugeeei-prod/lyren/blob/main/lyren/elaborate/sized.lyr) when a mutable vec escapes the uses known to preserve its length. The [generated read](https://github.com/ubugeeei-prod/lyren/blob/main/lyren/generate/vecs.md) compares the index with the current length when it lacks a proof. The [ownership rules](/learn/soundness-memory/) help explain why changing a distinct exclusively borrowed vec need not invalidate this bound.

## Read the comparison precisely {#comparison}

For a case with an explicit expectation, [ended](https://github.com/ubugeeei-prod/lyren/blob/main/tests/compiler/soundness/judge.lyr#L183-L213) checks the evaluator's ending and, when available, the native output suffix and process status. Even an expected uncaught failure needs status zero in this harness. The failure payload is compared after stripping the evaluator's source position. A process crash cannot stand in for the failure. An evaluator-only result gives no native evidence.

For [other corpora](https://github.com/ubugeeei-prod/lyren/blob/main/tests/compiler/soundness/corpora.lyr#L60-L123), the evaluator supplies the reference ending. The comparator also checks logs, with a qualification. If the evaluator line contains `other`, the log comparison is skipped. In a value, one `other` can match one entire piece while surrounding pieces must agree. The comparator's own tests include missing and extra pieces. The [exception list](https://github.com/ubugeeei-prod/lyren/blob/main/tests/compiler/soundness/evaluated.txt) records gaps such as unsupported expressions. A listed gap contributes no agreement.

## Loads that can be removed {#loads}

Look separately at Coda's [loads pass](https://github.com/ubugeeei-prod/lyren/blob/main/coda/graph/loads.lyr). Within one basic block it remembers an address, access width and value. A matching earlier access establishes that the same bytes fit in fixed memory. A call can change memory, so it clears the facts. A store discards earlier facts even when the address has a different name.

In [alias_clobber](https://github.com/ubugeeei-prod/lyren/blob/main/tests/compiler/coda/graph/modules/loads.coda#L20-L22), store 11 at address 0, store 22 at a second address, then read a word at 0. The [action cases](https://github.com/ubugeeei-prod/lyren/blob/main/tests/compiler/coda/graph/actions.txt#L192-L198) expect 22 when the second address is 0 and 11 when it is 4. The [expected rewrite](https://github.com/ubugeeei-prod/lyren/blob/main/tests/compiler/coda/graph/modules/loads_after.coda#L20-L22) keeps the load. Replacing it with 11 would pass the disjoint case alone.

## Check the rewrite and its behavior {#evidence}

For a local rewrite the [optimizer](https://github.com/ubugeeei-prod/lyren/blob/main/coda/graph/way.lyr#L214-L236) checks the new function and keeps the earlier version on refusal. A constant 11 can still have the right type. To test the meaning of the change, [suite 52](https://github.com/ubugeeei-prod/lyren/blob/main/tests/compiler/coda/graph/passes.lyr) checks expected rewrites and compares executions before and after passes, including output and units spent for terminating cases.

The [operation sweep](https://github.com/ubugeeei-prod/lyren/blob/main/tests/compiler/coda/graph/README.md#L505-L509) compares an operation on a literal with the same operation on an input. It ranges over byte values with selected partners. A deliberately different input must expose a difference. This checks the comparison itself while leaving most wider operands unexplored.

In [A compiler with a proof](/learn/ex-compiler/#kernel), check a theorem about every initial stack with Lyren’s dependent checker. Then trace where it rejects the claim with reversed operands.

## Exercise — one address, two widths {#exercise}

In [narrow_to_wide](https://github.com/ubugeeei-prod/lyren/blob/main/tests/compiler/coda/graph/modules/loads.coda#L32-L34), a byte load and a four-byte load start at the same address in a 65536-byte memory. If the first succeeds at 65535, may the optimizer assume the second succeeds? What is the last start where both fit?

The byte consumes the last available position. The word would also need positions 65536 through 65538, so the [expected outcome](https://github.com/ubugeeei-prod/lyren/blob/main/tests/compiler/coda/graph/actions.txt#L195-L198) is a trap. Both fit at 65532. Even there, one byte tells us nothing about the other three. A proof of access and a proof of equal values answer different questions. Continue with [The trusted kernel](/learn/soundness-kernel/) to see which judgments get checked again.
