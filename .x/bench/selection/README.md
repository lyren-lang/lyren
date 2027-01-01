# Checking the words of a lowered function

[Benchmarks](../README.md) · [Rules for AArch64](../../../coda/rules/aarch64.md) ·
[Backend](../../../coda/arch/aarch64/README.md)

The rules that choose AArch64 instructions are Lyren code, so there is no rule text to give
to a verifier. This prototype checks their output instead. It writes small functions of
Coda, lowers them with `//coda/targets:exports`, reads the words with `llvm-objdump` and asks
[Z3](https://github.com/Z3Prover/z3) whether they give the same results and the same trap as
the Coda text for **every** input
([#8275](https://github.com/lyren-lang/lyren/issues/8275)).

**Result.** Of 29,562 functions none is wrong. Z3 proves 29,531 of them in three and a half
minutes on four cores and gives up on 31, all with a product or a division. Each of the
[seeded faults](#seeded-faults) that can change an answer is found.

## What was checked

Lyren at `aba15b5007`, Z3 5.5.0, LLVM 18.1.3, four cores, 1 January 2027.

| Functions | Count | Proved | Open | Time |
| --- | ---: | ---: | ---: | ---: |
| `singles`: one operation with two inputs, or with one of 58 or 182 literals on either side | 8,562 | 8,542 | 20 | 64 s |
| `shapes`: the operands that a conditional rule looks for, and programs one change away | 10,000 | 10,000 | 0 | 99 s |
| `random`: two to six operations, some with a switch | 10,000 | 9,996 | 4 | 27 s |
| `hard`: the same with more divisions | 1,000 | 993 | 7 | 22 s |

Two ways of solving are needed. Z3 first splits words into bits. If that takes too long it
reads them as integers, which settles most divisions by a literal: `x ÷u 10` on 32 bits takes
0.01 s that way and does not end in bits. The 20 open single operations are divisions and
remainders of an `i64` by a literal whose factor needs 65 bits. [second.py](second.py) asks
cvc5, which proves the ten quotients in 0.3 s or less and gives up on the ten remainders. Those
are the same quotient, a product and a subtraction. `long_factor` in
[division.lyr](../../../coda/rules/division.lyr) states that case for every width.

Solvers err too. Z3 once gave a counterexample that was none, for a shift whose count is its
own operand. So the check puts each counterexample into both sides and drops it if they
agree. Nothing checks a proof again. Of 28 proofs over the integers, cvc5 confirmed 14 and ran
out of time on the others.

## Seeded faults

[seed.py](seed.py) puts one fault at a time into the lowerer. The kinds are those that
[Crocus](https://cs.wellesley.edu/~avh/veri-isle-preprint.pdf) and
[Arrival](https://www.andrew.cmu.edu/user/bparno/papers/arrival.pdf) report for Cranelift.
The last four columns count wrong functions.

| Kind | Fault | singles | shapes | random | hard |
| --- | --- | ---: | ---: | ---: | ---: |
| Width of a folded shift | The types of shift and reader may differ | 0 | 0 | 0 | 0 |
| | The same, and the shift may have a second reader | 0 | 9 | 0 | 0 |
| Literal extended the wrong way | The low half alone makes a negative immediate | 99 | 10 | 16 | 2 |
| | A factor is negated without the borrow | 18 | 4 | 0 | 0 |
| Input extended the wrong way | `sext` as `zext` | 1 | 73 | 69 | 14 |
| Comparison at the wrong width | The sign of an `i64` is taken at bit 31 | 1 | 5 | 0 | 0 |
| | A comparison with a literal always reads 32 bits | 246 | 16 | 23 | 2 |
| Guard that is defined but false | A mask may have two runs of ones | 1,349 | 66 | 94 | 13 |
| | The counts of a rotation need not fill the width | 0 | 18 | 0 | 0 |
| Missing trap | A divisor in a register is not tested | 976 | 0 | 0 | 54 |
| Edge of a range | The signed minimum counts as a power of two | 2 | 0 | 0 | 0 |
| | `cmn` with zero | 11 | 1 | 1 | 0 |
| Rounding | Every divisor gets the short factor | 22 | 0 | 0 | 1 |
| Order of operands | A clipped difference with its test turned around | 0 | 8 | 0 | 0 |

The first fault changes nothing. A shift of 32 bits that a wider operation reads has the
dead `zext` as a second reader, and the count of readers already refuses it. With both
conditions gone the lowerer makes the error of the
[addressing rule in Cranelift](https://cs.wellesley.edu/~avh/veri-isle-preprint.pdf)
(Crocus §4.3.1) that let Wasm leave its memory. Whoever stops counting that dead reader has to
keep the test of the types.

A rule that never fires gives no wrong answer, so this check cannot see it. Crocus found
three. Count the instructions of a run for that: `cnt` was missing here until the generator
wrote `3 × y` and not `y × 3`, the only order that
[bit_counts.lyr](../../../coda/machine/bit_counts.lyr) takes.

## What is trusted

- [a64.py](a64.py) gives about 80 instructions a meaning. It is written by hand after Arm's
  [descriptions](https://www.scs.stanford.edu/~zyedidia/arm64/), and nothing derives it from
  them. An error there shows as a wrong function, unless the lowerer errs in the same way. An
  instruction that is not listed gives `unknown`. None was in the final runs.
- `meaning` in [sel.py](sel.py) states the operations of
  [Coda](../../../coda/graph/README.md#instructions). A remainder is `x - (x / y) * y`, by
  `rem_u_left` and `rem_s_left` in [the proofs](../../../coda/rules/README.md#proved).
- The disassembler, Z3 and the script.

The functions have no memory access, call, loop, float, vector or budget. An answer holds for
all inputs of one function and for its literals only. It says nothing about the next literal.

## Run it

```sh
python3 -m venv .work/solver && . .work/solver/bin/activate
pip install z3-solver==5.5.0 cvc5
lyr=$(cat .work/boot-path)
"$lyr" build //coda/graph:coda_asm --profile release
"$lyr" build //coda/targets:exports --profile release
cd .x/bench/selection
python3 sel.py singles 1 3000
python3 sel.py shapes 1 10000 20000
python3 sel.py random 2 10000 3000
python3 sel.py hard 3 1000 3000
python3 second.py
python3 seed.py
```

`singles 40 2000` takes a second. The last command edits sources under `coda/` and puts
each back, so run it on a clean tree. It takes about ten minutes, and `seed.py 9 10` runs
two faults. An answer of `WRONG` comes with the inputs, the text and the instructions.
