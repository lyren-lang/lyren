# Tono solver

Tono is a solver that writes a proof for its answer. In this example it gets the fact that the index `i + 1` is in range and proves that `i` is in range too.

## Turn a read into a question {#index}

Start with the four bytes in the [Lyren prover example](https://github.com/lyren-lang/lyren/blob/main/lyren/prove/README.md). The function returns the byte just after position `i`.

```lyren
let env.core.(array.(array), num.(u8, u32))

let xs : array u8 4 := [10, 20, 30, 40]

let after : u32 -> u8 :=
  | i when i < 3 -> xs[i + 1]
  | _            -> 0
```

Try `i = 2`. The guard succeeds and the read gives 40. For `i = 3` the function returns 0. Changing the guard to `i < 4` would let 3 through and ask for a fifth byte.

The guard supplies a fact in the first arm. The read creates a goal, `i + 1 < 4`. Lyren's prover follows the program to work out which facts hold at the read. Tono receives typed terms and facts, so it can answer the question without knowing what an array or a guard looks like in Lyren.

## Use the next index to bound this one {#weaken}

Suppose we also want to read `xs[i]` in the same arm. Keep the bound we just established and replace 4 by an arbitrary length `n`. This is the `weaken` problem in the [solver scenarios](https://github.com/lyren-lang/lyren/blob/main/tests/elaboration/solver.jsonl).

```text
nat
i + 1 < n
---------
i < n
```

For natural numbers, moving one place to the right always increases the index. Chain `i < i + 1` with the given fact. For a length of 4 the premise admits 0, 1 and 2. The conclusion also admits 3. This extra possibility explains the name `weaken` and why we cannot turn the argument around.

Tono records the argument in a certificate. Its first node cites the fact. Its second uses that fact once to derive the weaker bound. A client can check those two steps even if it has no idea how to find the proof.

## Read a session by hand {#session}

Here are the command words from the [standalone example](https://github.com/lyren-lang/lyren/blob/main/tono/README.md#calling-tono-from-a-checker), one command per line. This is a transcription for reading. The [session reader](https://github.com/lyren-lang/lyren/blob/main/tono/session.lyr) takes binary words.

```text
1 1 1
2 1
2 1
3 1 1
4 1 0 2
6 3 1
8 7 4
6 0 1
11 5 14 4096 0
```

The first line selects signature 1, version 1. Number the terms from zero. The two variables are `i` and `n`, terms 0 and 1. The constant 1 is term 2. Addition makes term 3 from terms 0 and 2. The first comparison makes term 4 from terms 3 and 1.

Pause at `8 7 4`. This gives fact identity 7 to the proposition in term 4. It creates no term, so the next comparison, `i < n`, is term 5. The last command asks for a proof of term 5 with rule mask 14, a budget of 4096 steps and completion order 0. Bits 1, 2 and 3 of the mask enable rules 1, 2 and 3.

The solve record begins with `11 1`. Next come the certificate length, the logical cost and the certificate itself. Keep the declarations and facts alongside it for [Tono proof replay](/learn/tono-replay/).

## Find where the argument breaks {#wrap}

The `wrap` scenario changes the arithmetic to `u8_wrapping`. Try `i = 255` and `n = 1`. Adding one gives zero, so the premise reads `0 < 1`. The goal reads `255 < 1`. This pair satisfies the premise and falsifies the goal.

A candidate counterexample only helps if you check both comparisons. For instance, `i = 1` and `n = 1` also falsify the goal, but they fail the premise too.

This matters even in the first example, where `i` has type `u32`. The [prover's arithmetic rules](https://github.com/lyren-lang/lyren/blob/main/lyren/prove/README.md#machine-numbers-and-exact-ones) require evidence that the sum fits before treating it as exact. Here `i < 3` bounds the sum by 3. Without that evidence the prover can still use the range of the result type.

## Try two array lookups locally {#try}

With the toolchain booted, run these commands in Bash at the repository root. They use the full dialect on your machine.

```text
lyr=$(cat .work/boot-path)
"$lyr" run lyren/compiler/examples/next/arrays.lyr
"$lyr" check lyren/compiler/examples/next/reject/arrays.lyr
```

The [first program](https://github.com/lyren-lang/lyren/blob/main/lyren/compiler/examples/next/arrays.lyr) logs 28 and returns 28. One lookup masks 9 with 7, giving 1. The other checks `m < 12` before reading month 1. Both reach February.

Expect the second command to exit with status 1 and N30 at `days[m]`, as in the [transcript](https://github.com/lyren-lang/lyren/blob/main/lyren/compiler/examples/next/transcript.txt). The [rejected function](https://github.com/lyren-lang/lyren/blob/main/lyren/compiler/examples/next/reject/arrays.lyr) happens to be called with 1. Its parameter still admits 12. Restore the guard and handle the other arm to give the read a bound for every call.

## Tell an open goal from a failed test {#budget}

Compare these lines of the [client report](https://github.com/lyren-lang/lyren/blob/main/tests/solver/report.txt).

```text
weaken checked 2 pass
wrap open 7 pass
rollback open 4 pass
cold open 0 pass
warm open 0 pass
```

Here the number counts logical steps. The last word says whether the observation matched the test. In `rollback` the client leaves the scope of the fact before asking again. Now even natural numbers allow `i = n = 0`.

Both `cold` and `warm` give search zero steps. A cached proof still costs its original two steps, so even a previous success cannot settle this request. Increasing the budget can help here. It cannot remove the counterexample in `wrap`. An open goal alone tells you neither that a counterexample exists nor that the opposite statement has a proof.

## Exercise — double a count {#exercise}

A buffer holds 255 bytes. Each item uses two bytes. For a natural count `n`, which guard guarantees `2 * n < 256`, `n < 128` or `n <= 128`? Find one count that distinguishes the guards. Predict the results of `double` and `endpoint` before opening the report.

## Solution — keep the last legal count {#solution}

The largest count under the strict guard is 127, which needs 254 bytes. Every smaller count fits too. The inclusive guard also admits 128, which needs exactly 256 bytes and misses the strict goal. The report gives `double checked 2 pass` and `endpoint open 6 pass`.

If the buffer can hold exactly 256 bytes, change the goal to `2 * n <= 256`. Then the inclusive guard works. The choice of comparison belongs to the caller that knows what the length means.
