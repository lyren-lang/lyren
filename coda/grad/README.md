# Derivatives

[Coda](../README.md) · [Coda graphs](../graph/README.md) · [Text of Wire v2](../graph/asm.md)

Three filters give functions of a module their derivatives in reverse, before the passes
run. A source says what it wants with a function that has a body of its own only until
then, a stub:

```lyren
let power : f64 -> u32 -> f64 -> f64 :=
  | _ 0 acc -> acc
  | x n acc -> power x (n - 1) (acc * x)

// The power, and its derivative by x.
let grad_power : mut (slice u8) -> f64 -> u32 -> (f64, f64) :=
  | _ x n -> (power x n 1, 0)
```

This is a prototype. `lyr build --grad` and `lyr run --grad` start it, and the source has
no syntax for it. Without the option a stub is a function like any other.

## From a source

No boot builds the filters yet, so `lyr --help` does not list the option. `lyr` looks for
them and for `coda_dis` and `coda_asm` beside itself:

```sh
lyr=$(cat .work/boot-path)
beside=$(dirname "$(readlink "$lyr" || echo "$lyr")")
for stage in flatten derive settle; do
  "$lyr" build coda/grad/${stage}_main.lyr --out "$beside/grad_$stage"
done
"$lyr" build //coda/graph:coda_dis
"$lyr" build //coda/graph:coda_asm
cp .work/dev/coda+graph/coda_dis .work/dev/coda+graph/coda_asm "$beside"
"$lyr" run --dialect full --grad tests/compiler/coda/grad/programs/loss.lyr
```

The last line prints `value ok (36, 36, 24)`. The next boot has a directory of its own, so
they go there again. The key of a program has the digests of all five.

The derivatives need the [direct compiler](../../lyren/coda/README.md). A unit that it
refuses gets no program, and neither does one with `--steps`, `--generator`, `--origins` or
a target of Wasm, nor a large unit of several files that is
[compiled in parts](../../lyren/cli/separate.lyr).

Stubs belong in the last file of the unit, the one with `main`. Coda has no names for the
functions of the others, so `lyr` refuses a `grad_NAME` there, and a unit without any.

## Stubs

A stub is a function whose name starts with `grad_`. It calls one function with its own
inputs or literals, and nothing else. What it returns beside the result of that call only
gives it its type.

| Input or result of the stub | Meaning |
| --- | --- |
| A slice right behind one that it passes on | The shadow: the derivative by each number of that slice is added to it |
| The first slice, if it does not pass it on | The [tape](#the-tape) |
| The first results | Those of the function. A status comes first if the function can fail, or if only the stub has one |
| One more number for each number that it passes on | The derivatives by these. A stub may leave out all of them |

The function may have one number as result, or none if all of its results are in slices.
Then the shadows of these hold what to derive, and the way back uses it up.

If the function fails, no shadow changes. In Coda a status is a word like any other, and
`(true, 0)` looks like a failure. The stub tells them apart: the front end lets it ask for
a status before it uses the other results. A tail call leaves no such question, so name the
result:

```lyren
let grad_loss :
  slice f64 -> mut (slice f64) -> mut (slice f64) -> mut (slice f64) ->
    f64 / fail bounds, state :=
  | w _ h _ -> (
    let l := loss w h;
    l
  )
```

A tail call is refused if the answer depends on this, which is so with a tape and with
stores into a slice that has a shadow.

## The tape

A loop overwrites values that its way back reads. Most come back without memory: a counter
by its step, others from values that are still there. The rest goes on the tape, a slice
of bytes from the caller. So the storage is visible in the signature, and two threads can
each have one. `grad_derive` names the bytes of a turn when it refuses a stub without a
tape. If the tape is too short, a stub with a status fails with that, and another one traps.

## Rules

`exp` works on the bits of a number, which have no derivative. A function `rule_NAME` says
what the derivative of a call of `NAME` is, and its body is not looked at:

```lyren
// The input, the result and the derivative of the result.
let rule_exp : f64 -> f64 -> f64 -> f64 :=
  | _ y d -> d * y
```

It takes the inputs of the function, its results and the derivative of each number among
these, and gives one for each number among the inputs. The front end drops functions that
nobody calls, so the stub has to name its rules:

```lyren
let _ := rule_exp 0 0 0;
```

## What is refused

A derivative that would be zero without a reason is an error, not a zero. The filter that
finds it says `grad: unsupported` with the reason and ends with 1. This holds for

- the bits of a number without a rule
- a number that goes through memory without a shadow
- a call of an import without a rule
- a recursion that is no tail call
- an array or a cell of its own in the function
- a status that a tail call hides, see [stubs](#stubs)

A comparison has no derivative, and neither has a rounded number. These give zero.

## The stages

With the programs of [above](#from-a-source), a module goes through them by hand so:

```sh
T=$beside
$T/coda_asm < tests/compiler/coda/grad/modules/pure.coda > .work/before.cw
$T/coda_dis < .work/before.cw | $T/grad_flatten | $T/grad_settle |
    $T/grad_derive | $T/grad_settle | $T/coda_asm > .work/after.cw
```

| Program | What it makes of a module |
| --- | --- |
| [grad_flatten](flatten_main.lyr) | Adds `@flat_grad_NAME` for each stub: the function that it calls, with all helpers in one body. A way on which a helper failed leads straight to the end. This text can set a value more than once |
| [grad_settle](settle_main.lyr) | Lets each variable be set once, and drops inputs of blocks that only pass a value on. The result is Coda that does what the module did |
| [grad_derive](derive_main.lyr) | Gives each stub the function and the way back. This text sets variables again and again, and has `gather` and `scale` for sums and products of derivatives, where a zero may be dropped |
| [grad_settle](settle_main.lyr) | Turns that into Coda |

The programs are three because one would have more nodes than a
[unit](../../lyren/build/next.md) can. `grad_derive` is close to the limits of the
checker: a build by file passes, and one by label runs out of steps. So the package is not
in [coda/.config.lyr](../.config.lyr).

| Files | Subject |
| --- | --- |
| [words](words.lyr), [graph](graph.lyr), [order](order.lyr), [read](read.lyr), [write](write.lyr) | Functions as blocks over numbers, and their text |
| [stub](stub.lyr), [filter](filter.lyr) | What a stub asks for, and what the programs share |
| [flat](flat.lyr), [depth](depth.lyr), [thread](thread.lyr) | One body, without the count of the stack and without questions that a way has decided |
| [shape](shape.lyr), [canon](canon.lyr), [counters](counters.lyr) | Loops |
| [plan](plan.lyr), [returns](returns.lyr), [active](active.lyr), [needs](needs.lyr), [keeps](keeps.lyr), [frames](frames.lyr) | Which ways come back, which values have a derivative, and how the way back gets what it reads |
| [state](state.lyr), [code](code.lyr), [ahead](ahead.lyr), [back](back.lyr), [undo](undo.lyr), [derive](derive.lyr) | The code of both ways |
| [settle](settle.lyr), [tidy](tidy.lyr) | Variables that are set once |

[Tests](../../tests/compiler/coda/grad/README.md)
