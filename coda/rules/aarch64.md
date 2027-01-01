# From a word operation to an AArch64 instruction

[Forms](../arch/aarch64/forms.lyr) chooses a literal operand.
[Operations](../arch/aarch64/operations.lyr) emits the instruction through
[encoder.lyr](../arch/aarch64/encoder.lyr). A proof about the words can cover
every input even when we test the choice and encoding on only a few inputs.

## The carry of a negative comparison

For a word of width `w` and a positive magnitude `k < 2^w`,
`negative_word` in [shorter.lyr](shorter.lyr) shows that negating k gives
exactly `2^w - k`. Then `negative_carry` shows

```text
x <u (0 - k)    iff    x + k < 2^w
```

Only the subtraction wraps. The sum on the right is the mathematical sum.
Its test says that [CMN](https://www.scs.stanford.edu/~zyedidia/arm64/cmn_adds_addsub_imm.html)
leaves carry clear, the condition LO. For k = 0 the left side is false and
the right true for every word. Keep CMP there. The
[refusal](../../tests/dependent/rules/zero_carry.lyr) asks for the missing
proof of `1 ≤ 0`. This theorem covers unsigned order. It says nothing about
the other flags, register allocation or the bits emitted.

Use the [checker recipe](README.md#check-them) with `words,shorter` in the
second brace group. On Apple M2 Max at `81293832c1` the standalone dependent
checker read the 43,510-byte unit with the proof in 353 ms median, including
startup. The original unit took 348 ms. Two warmup pairs preceded 11 pairs
in alternating order. These times include the library and the other proofs.
[Suite 66](../../tests/compiler/requests/replay.lyr) also checks both lemmas
and the refusal in its batch.

## Conditions to check

Read the destination instructions according to the Operation sections of
[Arm's A64 instruction descriptions](https://www.scs.stanford.edu/~zyedidia/arm64/)
and their [shared pseudocode](https://www.scs.stanford.edu/~zyedidia/arm64/shared_pseudocode.html).
CMN is ADDS with the result discarded. LSL and LSR here are aliases of UBFM.
All arithmetic results below are words of 32 or 64 bits. Interpret constants
at the operation width, including any extension, before matching a form.
Let k be 1 through 4095 or that many times 4096, and let `1 ≤ s < w`.

| Coda | A64 | Condition at selection |
| --- | --- | --- |
| `x + (-k)` | `SUB d,x,#k` | The literal is the word negation of k. Addition can exchange operands. |
| `x - (-k)` | `ADD d,x,#k` | The right operand is that negative word. |
| `x <u (-k)` | `CMN x,#k` then LO | x is first. Test carry before flags change. |
| `x * 2^s` | `LSL d,x,#s` | Exactly one bit is set. |
| `x * (1 + 2^s)` | `ADD d,x,x,LSL #s` | Removing the low bit leaves that single bit. |
| `x * (-2^s)` | `SUB d,zr,x,LSL #s` | The factor is even and its word negation has one bit. |
| `x * (1 - 2^s)` | `SUB d,x,x,LSL #s` | After removing the low bit, negate at width w, including the borrow. |
| `x div_u 2^s` | `LSR d,x,#s` | Unsigned division with a nonzero literal divisor. |
| `x rem_u 2^s` | `AND d,x,#(2^s-1)` | Unsigned remainder. Neither zero nor all ones is a logical immediate. |
| `x and m` | `AND d,x,#m` | No attached shift. Repeat a power-of-two field of at least two bits containing one circular run of ones and at least one zero. |

These are sufficient conditions for the identities. More than one can hold,
and earlier matches win. For example the sign bit is its own word negation.
[Patterns](../arch/aarch64/patterns.lyr) decides the last case.

## Evidence from other selectors

[Crocus §§4.3–4.4](https://cs.wellesley.edu/~avh/veri-isle-preprint.pdf)
distinguishes a rule that never fires from one that produces a wrong answer.
A negated constant can miss a small immediate if extended too early.
The paper also reports inconsistent extension of literals, confusion between
a defined guard and a true one, and incorrect extension before counting leading
sign bits. Coda has no corresponding narrow scalar CLS rule. Keep acceptance
and refusal tests for an actual conditional form instead.

- [Graph cases](../../tests/compiler/coda/graph/arithmetic.txt) include
  `wide_page_2` and `wide_page_3`. The same low half with a different high
  half can require a register. [Mutations](../../tests/compiler/coda/machine/wrong.txt)
  remove the page shift or use the literal width for a product. A change in
  the answer shows that the choice was exercised.
- [Products](../../tests/compiler/coda/graph/modules/shift_products.coda)
  include `3 * zext(-2:i32)` in 64 bits. The result is 12884901882.
  [Division and remainder](../../tests/compiler/coda/graph/modules/divmod.coda)
  include both halves of the power-of-two rule.

[Arrival §2.4](https://www.andrew.cmu.edu/user/bparno/papers/arrival.pdf#page=6)
traces a missed signed overflow trap through a comparison at the wrong
width. The source contract matters. In [Coda](../.x/spec/semantics.md),
[divide_smallest and divmod_min](../../tests/compiler/coda/graph/runs.txt)
return the signed minimum and remainder zero. Division by zero traps.
The narrow 8- and 16-bit scalar division rules in the paper have no direct
counterpart here.

## Checking what comes out

A [prototype](../../.x/bench/selection/README.md) closes the gap between a theorem and the
selected form from the other end. It lowers small functions and proves with a solver that
their words give the results and the trap of Coda for every input. Of 29,562 functions
none was wrong, and faults of each kind in the papers were found.

| Way | Covers | Trusts | Use it for |
| --- | --- | --- | --- |
| Theorem in the dependent checker | Every width and every literal of a rule | The kernel, and a reader who compares rule and code | A rule with a literal or a width in it, such as division |
| Solver on the output | All inputs of one function, with selection, registers and encoding | The model of A64, the disassembler, the solver | A new or changed condition, before review |
| Cases and [mutations](../../tests/compiler/coda/machine/wrong.txt) | The inputs listed | The [model](../../tests/compiler/coda/machine/processor.lyr) of the processor | Every build |

Use the solver for the other conditional rules. Add a shape for the rule to `shapes` in
[sel.py](../../.x/bench/selection/sel.py), one change away included, and a fault to
[seed.py](../../.x/bench/selection/seed.py) that it has to find. What it finds becomes a case
of the suites, which need no solver. Prove a rule in the checker if its literals are too many
to list.

Writing the rules in a language of their own, as Cranelift does, is not worth it for this.
Arrival needs that text, 60 meanings of its instructions and 84 of helper functions by hand.
Here the input of the check is the output of the lowerer, whatever language its rules
have. Arrival derives the meaning of A64 from Arm's own specification. That would replace
the part trusted most here, and would be the next step if the check grows to memory or flags of
floats.

## Adding a proof

For a rule that needs a theorem, start with a word identity, a refused proof and a
mutation of the actual selection condition. For a branch or a trap, include
flag updates and the exit in the statement before counting it as proved.
Then the check above connects the theorem to the selected form.
