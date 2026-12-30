# Type safety

Type safety has two parts. Preservation says that a step of a calculation keeps the type of the expression. Progress says that an expression with a type is a value or can take another step.

## Take one step {#step}

Start with the [first proof target](https://github.com/lyren-lang/lyren/blob/main/lyren/.x/spec/41-semantics.md#first-proof-target). This tiny language has Booleans, octets, choice and wrapping addition. Here is a calculation in mathematical shorthand.

```text
choose(true, 255 + 1, 7)
→ 255 + 1
→ 0
```

Both alternatives have sort octet. Selecting the first preserves that sort. Addition reduces 256 modulo 256, so the result is again an octet. Writing 256 as an octet literal would fail the range check. The arithmetic rule determines when wrapping happens.

Progress follows from the possible shapes of values. A Boolean value must be a flag, so choice can select an arm. An octet value must be a literal, so addition can compute once both operands are values. Until then it steps the left operand first and then the right. The final 0 needs no step.

## Measure the scope of the argument {#scope}

The [finite model](https://github.com/lyren-lang/lyren/blob/main/lyren/.x/tests/judgments.lyr) includes rejection alongside the two sorts. Its 39 rows cover three boundary calculations, nine pairs for addition and 27 triples for choice. This checks local combinations. The specification gives a paper argument by induction over trees and leaves machine-checked induction as a separate obligation.

In this fragment each step removes constructors. That termination argument does not extend to arbitrary recursion. The [runtime obligation](https://github.com/lyren-lang/lyren/blob/main/lyren/.x/spec/12-kernel.md#soundness-obligations) starts with a well-typed state and valid store. Each step must preserve typing, live permissions and responsibility for cleanup. A run may return, emit an admitted effect, suspend according to its protocol or diverge where allowed. Progress rules out getting stuck for lack of a legal next action.

## Find the missing input {#coverage}

This [next-dialect test](https://github.com/lyren-lang/lyren/blob/main/tests/soundness/types/cover_guarded_payload.lyr) expects `rejected coverage`. Both constructors appear. Follow the payload.

```lyren
let env.core.(num.(u32), option.(none, option, some))

let below : option u32 -> u32 :=
  | some n when n < 9 -> n
  | none              -> 0
```

For `some 8` the guard succeeds. For `some 9` it fails, and the input cannot match `none`. No arm gives the next step. The [coverage checker](https://github.com/lyren-lang/lyren/blob/main/lyren/elaborate/coverage.lyr) skips guarded arms when establishing unconditional coverage. The [companion](https://github.com/lyren-lang/lyren/blob/main/tests/soundness/types/cover_guarded_payload_twin.lyr) inserts `| some n -> n` after the guard and expects `value 9`.

## Check the result of every arm {#arms}

The [two-type test](https://github.com/lyren-lang/lyren/blob/main/tests/soundness/types/arms_of_two_types.lyr) matches `true` with arms returning 1 and `"one"`. Every Boolean has a case. Yet the declared result is `u32` and the second arm returns text. The expectation is `rejected type`, even though evaluating this particular condition would select 1.

Coverage asks whether there is an arm to take. Checking each result lets a caller keep using the same result type after the choice. The [formal judgments](https://github.com/lyren-lang/lyren/blob/main/lyren/.x/spec/41-semantics.md#one-checking-boundary) also track permissions and pending cleanup per exit. Only normal exits proceed directly to the next expression.

## Locate the effect on the arrow {#arrows}

The [effect rules](https://github.com/lyren-lang/lyren/blob/main/lyren/elaborate/effects.md) charge a call for the arrow it finishes applying. In this [partial application](https://github.com/lyren-lang/lyren/blob/main/tests/soundness/effects/effect_of_partial_call_twin.lyr), count the arguments before the log can occur.

```lyren full
let env.core.(effect.(log), num.(u32))
let env.std.io.(println)

let late : u32 -> u32 -> u32 / log :=
  | n m -> (
    println "late";
    n + m
  )

let main : () -> u32 :=
  | () -> (
    let _ := late 1;
    3
  )
```

`late 1` still waits for `m`. Discarding the function leaves `main` pure and the test expects 3. In the [first-arrow example](https://github.com/lyren-lang/lyren/blob/main/tests/soundness/effects/effect_of_first_arrow.lyr), `u32 -> (u32 -> u32) / log` permits logging while producing the function. A caller that supplies one argument and discards the result could already observe the log.

## Combine possible effects {#joins}

An effect row bounds what may happen. In [arm_hides_effect](https://github.com/lyren-lang/lyren/blob/main/tests/soundness/effects/arm_hides_effect.lyr), `pick true` returns a logging function and `pick false` a pure one. Merely choosing a function runs neither body. Calling the result must allow for both possibilities, even though this `main` calls `(pick false) 1`. Its pure signature earns `rejected effect`.

For matching function inputs, [joins.lyr](https://github.com/lyren-lang/lyren/blob/main/lyren/elaborate/joins.lyr) lets the inferred result row grow as alternatives arrive. Reversing the arms cannot hide `log`. A written pure result type instead constrains the arms themselves. This inference has limits. It does not freely widen rows inside mutable cells or function inputs.

## Read the diagnostic at the operation {#diagnostics}

The [rejected calendar](https://github.com/lyren-lang/lyren/blob/main/lyren/compiler/examples/next/reject/arrays.lyr) calls `in_month 1`. The [transcript](https://github.com/lyren-lang/lyren/blob/main/lyren/compiler/examples/next/transcript.txt) nevertheless shows N30 at `m` in `days[m]` on line 11. The function accepts every `u32`, while the array ends at index 11. The message identifies the missing fact `m < 12`.

The [working calendar](https://github.com/lyren-lang/lyren/blob/main/lyren/compiler/examples/next/arrays.lyr) guards the read and returns `none` otherwise. Declaring `/ fail bounds` would give callers a different contract. Read the message as well as N30, which also appears for missing cases. The [checker verdicts](https://github.com/lyren-lang/lyren/blob/main/lyren/elaborate/README.md#verdicts) distinguish a violated rule from an unsupported feature or exhausted limit.

## Exercise — test the boundary {#exercise}

Would `m ≤ 12` suffice? Would replacing the index with `m & 7` implement the same calendar?

At 12 the first guard admits a thirteenth position. The mask always produces a safe index from 0 through 7, but October at index 9 becomes February at index 1. The read is safe and the answer is wrong. This is the distinction between type safety and the library contract in [what soundness promises](/learn/soundness/).
