# What soundness promises

A program that passes the checker can still fail when it runs, in the ways that its types name. This page follows a division by zero from the signature of a function to the last line of a test.

## Read the promise at the call site {#division}

Soundness asks whether the conclusions you draw from acceptance hold when the program runs. In this [next-dialect example](https://github.com/lyren-lang/lyren/blob/main/tests/soundness/numbers/divide_unhandled.lyr), read the result all the way past the slash.

```lyren
let env.core.(
  arith.(div),
  effect.(fail),
  failure.(zero_divisor),
  num.(u32),
)

let main : () -> u32 / fail zero_divisor :=
  | () -> half 0

let half : u32 -> u32 / fail zero_divisor :=
  | n -> div 1 n
```

On a normal return the caller gets a `u32`. The caller must also allow for `zero_divisor`. Substituting 0 for `n` takes that second exit. Since `main` passes the failure on, the test expects `failed zero_divisor`. Returning an arbitrary integer here would violate the division contract even if the integer fit in 32 bits.

The [unchecked version](https://github.com/lyren-lang/lyren/blob/main/tests/soundness/numbers/divide_unchecked.lyr) promises a pure `half` with the same body. Its test demands refusal. The [handled version](https://github.com/lyren-lang/lyren/blob/main/tests/soundness/numbers/divide_checked.lyr) keeps the failure in the type of `half` and uses `with attempt` in `main`. The function `given` maps `err _` to 0. Now `value 0` is the expected answer. The program chose that fallback.

## Separate four questions {#claims}

The [soundness suite](https://github.com/lyren-lang/lyren/blob/main/tests/soundness/README.md#the-promise) groups several goals under one word. Each needs its own evidence.

For proofs, the question is whether a closed term can inhabit the empty type. Consistency would rule that out under the stated assumptions. For programs, the question is whether an accepted computation can get stuck, access dead storage or perform an effect its contract excludes. [Type safety](/learn/soundness-types/) and [ownership and memory safety](/learn/soundness-memory/) describe different parts of this question.

For translation, the question is whether the evaluator, generator and Coda agree on observable behavior. For a library, the question is whether each operation keeps its specified contract for every admissible input. Even perfect agreement between two executions of the same mistaken library algorithm could leave that last question open.

## Check what the kernel received {#records}

Consider the [universe test](https://github.com/lyren-lang/lyren/blob/main/tests/soundness/kernel/universe_in_itself.lyr). Its identity function takes an argument of type `type 0`. Applying it to `type 0` itself would require that universe to be its own element. The test expects refusal. The [companion test](https://github.com/lyren-lang/lyren/blob/main/tests/soundness/kernel/universe_above.lyr) raises the input and output to `type 1`, keeps the argument `type 0` and expects acceptance. This isolates the level distinction.

In the dependent checker, [check_all](https://github.com/lyren-lang/lyren/blob/main/lyren/compiler/dependent/declarations.lyr) elaborates the source and arranges for the kernel to derive types again from records. For a call, the kernel checks the argument against the domain and the result against substitution into the result type.

Both passes share records, conversion code and a process. If the parser recorded a different argument, the kernel could correctly check the wrong statement. Counting uses in a body also rests on the elaborator. The [trusted base](https://github.com/lyren-lang/lyren/blob/main/lyren/compiler/dependent/trusted.md) lists these dependencies alongside the compiler and hardware. See [the trusted kernel](/learn/soundness-kernel/) for the boundary in detail.

## Follow a numerical proof {#replay}

The next-dialect checker has a different path for arithmetic. The [audit library](https://github.com/lyren-lang/lyren/blob/main/lyren/audit/README.md) records a mistake shared by Tono's search and first replay. They accepted this inequality.

```text
2 < 2 * (x * (x + 3) + 1)
```

Set `x` to 0. The right side becomes 2, so the claim reduces to `2 < 2`. Repeating the same arithmetic could repeat the mistake. A second implementation now reads the certificate with its own number representation and rules for evaluating polynomials. Only confirmation by both replays lets the prover use the proof. Disagreement stops checking with `internal proof`.

Both still read the same description of the goal. [Suite 73](https://github.com/lyren-lang/lyren/blob/main/tests/compiler/audit/README.md) also sends captured proofs from selected programs through the dependent kernel adapter and tests a tampered copy. That extra comparison belongs to the suite. See [proof checking and assumptions](/learn/soundness-proof/) for what the two ordinary replays depend on.

## Read a result from suite 70 {#verdicts}

The [test judge](https://github.com/lyren-lang/lyren/blob/main/tests/compiler/soundness/judge.lyr) reads the expectation in each file. A specific `rejected coverage` demands that rule. The broader `refused` can also pass when a feature is unsupported. A broken parse, an unknown name or an exhausted limit cannot satisfy this general expectation. A close positive example helps show how far the checker got.

For `value` and `failed`, the evaluator must reach the expected end. If generation succeeds, the native run must also match. The judge even expects process status zero for a correctly reported language failure and checks the failure text. The status alone cannot tell you which exit the program took.

The [comparison across other corpora](https://github.com/lyren-lang/lyren/blob/main/tests/compiler/soundness/corpora.lyr) tracks missing native runs separately. An entry in [evaluated.txt](https://github.com/lyren-lang/lyren/blob/main/tests/compiler/soundness/evaluated.txt) explains a missing comparison. It cannot excuse a native answer that disagrees.

## Tests and theorems {#obligations}

The [kernel specification](https://github.com/lyren-lang/lyren/blob/main/lyren/.x/spec/12-kernel.md#soundness-obligations) sets a higher bar for certification. For pure terms it calls for proofs about substitution, conversion and preservation, including that closed naturals and Booleans have canonical forms. For running programs it requires a step argument covering the store, permissions and cleanup under explicit scheduler and foreign assumptions.

[Compiler correctness](/learn/soundness-code/) adds another obligation. Erasure must preserve retained observations, and each lowering needs a proof or a checked translation certificate covering such matters as traces, failures, resource bounds and the calling convention. A matching final integer tests only one observation.

The specification calls for a ledger tying each statement to its semantic revision, dependencies, checker build and assumptions, with independent replay. The [evidence requirements](https://github.com/lyren-lang/lyren/blob/main/lyren/.x/spec/41-semantics.md#certification) distinguish a paper argument, finite checks and an independently checked theorem. Neither a passing suite nor a compiler that reproduces itself establishes the full claim.

## Exercise — interpret three observations {#exercise}

Suppose the unchecked division is marked `only unsupported`, the handled one gives `value 0` under `not native yet`, and the unhandled one reports the expected failure in both executions. Which observations would you cite for the effect rule and for native agreement?

The first shows that this checker kept the example out. To demonstrate the effect rule specifically, look for a rejection naming that rule and a supported companion. The second supports the evaluator's handling of that input alone. Only the third compares two executions, and there it establishes agreement on the escaping failure. A native test of recovery still needs to observe the handler turn that failure into 0.
