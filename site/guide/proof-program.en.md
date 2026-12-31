# Types with a condition in a program

The program on this page shares twelve coins among some people. The division has no result for zero people. The program tests the number once, and the type of the number keeps a proof of the test. Functions called after the test divide without checking again.

## The program {#program}

```lyren
let env.core.(
  arith.(div),
  effect.(fail, log),
  failure.(oom),
  io.(println),
  mem.(alloc),
  num.(u32),
  option.(none, option, some),
  proof.(refine),
)

// A number with a proof that it is above 0.
let positive := refine u32 (| n -> 0 < n)

let each : u32 -> positive -> u32 :=
  | coins people -> div coins people

// This function tests the number of people.
let share : u32 -> u32 -> option u32 :=
  | coins people when 0 < people -> some (each coins people)
  | _ _ -> none

let answer : u32 -> u32 -> () / log, alloc, fail oom :=
  | coins people -> match share coins people with
    | some n -> println "${coins} coins for ${people}: ${n} each"
    | none   -> println "${coins} coins for ${people}: nobody is there"

let main :=
  | () -> (
    answer 12 4;
    answer 12 0
  )
```

```sh
lyr run share.lyr
```

```text
12 coins for 4: 3 each
12 coins for 0: nobody is there
value ()
```

`lyr run` compiles the program first. The reference evaluator gives the same output with `lyr run --interpret share.lyr`.

## `refine`, a type with a condition {#type}

The earlier pages wrote a number and its proof as a pair. `refine` is the short form of such a pair in programs. `positive` is `u32` with the condition `0 < n`, and every value of this type comes with a proof of that condition. `each` divides by a `positive`, so its divisor is never 0. It has no test and cannot fail. Its type shows this, since the result does not have the `fail` effect.

## A proof from a test {#guard}

The program does not write the proof. `share` tests `0 < people`, and the checker uses this condition in the body of that clause. It proves what `positive` needs. The last clause has no such condition, and it returns `none`.

Without the test, the checker cannot prove the condition.

```lyren
// This function does not test the number of people.
let share : u32 -> u32 -> option u32 :=
  | coins people -> some (each coins people)

let answer : u32 -> u32 -> () / log :=
  | coins people -> match share coins people with
    | some n -> println "${coins} coins for ${people}: ${n} each"
    | none   -> println "${coins} coins for ${people}: nobody is there"

let main :=
  | () -> (
    answer 12 4;
    answer 12 0
  )
```

```text
open.lyr:18:38  warning[N31] Nothing proves that this value meets the condition of its type
  |   | coins people -> some (each coins people)
  |                                      ^
```

A number that violates the condition causes a compile-time error.

```lyren
let main :=
  | () -> println "${each 12 0} each"
```

```text
nobody.lyr:15:30  error[N30] This value does not meet the condition of its type
  |   | () -> println "${each 12 0} each"
  |                              ^
```

## The compiled program {#erased}

Only the checker uses the proof. The compiled program holds a plain `u32`, and `each` contains no test. A second version of the program without `positive`, with the division directly after the test in `share`, compiles to the same bytes.

## `lyr check` and `lyr check --dependent` {#styles}

`share.lyr` is an ordinary program, which is checked with `lyr check` and run with `lyr run`. In such a program the checker finds the proofs itself, from tests, types and arithmetic. The other pages of this series use `lyr check --dependent`. Their programs contain the proofs, and they can state more, such as [a sorted list](/learn/proof-sorted/) or [a formula for every number](/learn/proof-induction/).

## Sources {#sources}

:::sources
[share.lyr](https://github.com/lyren-lang/lyren/blob/main/site/guide/examples/proofs/share.lyr) ·
[Refinements](https://github.com/lyren-lang/lyren/blob/main/lyren/elaborate/refinements.md) ·
[The prover](https://github.com/lyren-lang/lyren/blob/main/lyren/prove/README.md)
:::
