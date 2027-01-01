# Derivatives in reverse

Import [env.std.grad](grad.lyr) with `let env.std.grad`. A declaration that gives clauses
to `grad.reverse` asks for derivatives of the one function that they call:

```lyren
let env.core.num.(f64)
let env.std.grad

let cube : f64 -> f64 :=
  | x -> x * x * x

// The third power, and its derivative by x.
let {pub} cube_grad : f64 -> (f64, f64) := grad.reverse (| x -> (cube x, 0))
```

`cube_grad 3` is `(27, 27)`. The declaration is a function like any other for its callers:
scope, signature, effects and a renamed import follow the
[ordinary rules](../../.x/spec/18-interfaces.md#derivatives-opt-in). The compiler replaces
its body, so the `0` only gives a type to the derivative.

This is a prototype. The [filters](../../../coda/grad/README.md#from-a-source) that write
the derivatives have no package yet and stand beside `lyr` by hand.

## Where it stands

`grad.reverse` takes clauses, and they are the whole value of a declaration of a module.
The function has no type parameters. A call in another place, of a name or within a
function, is refused if the program reaches it.

Only the [direct compiler](../../coda/README.md) has derivatives, for a native program that
is one unit. Everything else refuses the function instead of giving the zeros of its body:
the interpreter, `comptime`, a module of Wasm, and a program with `--generator`, `--steps`,
`--stack`, `--origins` or `--profile-generate`. A program that never reaches the function
runs everywhere.

## What the clauses say

They call one function with their own inputs, literals or constants of the module, and
nothing else. What they give beside the result of that call only gives it its type.

| Input or result | Meaning |
| --- | --- |
| A slice right behind one that goes to the function | The shadow: the derivative by each number of that slice is added to it |
| The first slice, if it does not go to the function | The [tape](#the-tape) |
| The first results | Those of the function |
| One more number for each number that goes to the function | The derivatives by these. The clauses may leave out all of them |

The function may have one number as result, or none if all of its results are in slices.
Then the shadows of these hold what to derive, and the way back uses it up. With a number
as result, the shadow of a slice that the function writes has to start with zeros, or its
numbers are derived too. Derivatives add up over calls, so clear a shadow between steps.

```lyren
let env.core.(
  array.(slice),
  effect.(fail, state),
  failure.(bounds),
  mem.(mut),
  num.(f64, u32),
)
let env.std.grad

let dot : slice f64 -> slice f64 -> u32 -> f64 -> f64 / fail bounds :=
  | _ _ 0 sum -> sum
  | a b n sum -> dot a b (n - 1) (sum + a[n - 1] * b[n - 1])

// The product. What each number of a changes is added to da.
let dot_grad : slice f64 -> mut (slice f64) -> slice f64 -> f64 / fail bounds, state :=
  grad.reverse (| a _ b -> dot a b 2 0)
```

If the function fails, so does `dot_grad`, and no shadow changes. A derivative
with a `mut` input writes to it, so its type names `state`.

## The tape

A loop overwrites values that its way back reads. Most come back without memory: a counter
by its step, others from values that are still there. The rest goes on the tape, a slice
of bytes from the caller. So the storage is visible in the signature, and two threads can
each have one.

```lyren
let env.core.(
  array.(slice),
  effect.(state),
  mem.(mut),
  num.(f64, u8, u32),
)
let env.std.grad

let power : f64 -> u32 -> f64 -> f64 :=
  | _ 0 acc -> acc
  | x n acc -> power x (n - 1) (acc * x)

let power_grad : mut (slice u8) -> f64 -> u32 -> (f64, f64) / state := grad.reverse (
  | _ x n -> (power x n 1, 0)
)
```

Without the tape the refusal names the bytes of a turn, here 8. If the tape is too short, a
function that can fail does so, and another one traps.

## Rules

`exp` works on the bits of a number, which have no derivative. A function `rule_NAME` says
what the derivative of a call of `NAME` is, and the body of `NAME` is not looked at:

```lyren
let env.core.num.(f64)

// The input, the result and the derivative of the result.
let rule_exp : f64 -> f64 -> f64 -> f64 :=
  | _ y d -> d * y
```

It takes the inputs of the function, its results and the derivative of each number among
these, and gives one for each number among the inputs. The front end drops functions that
nobody calls, so the clauses have to name the rule, for example with
`let _ := rule_exp 0 0 0;` in front of the call.

## What is refused

A derivative that would be zero without a reason is an error, not a zero:

- the bits of a number without a rule
- a number that goes through memory without a shadow
- a call of an import without a rule
- a recursion that is no tail call
- an array or a cell of its own in the function

The message is `No derivative. grad: unsupported`, the reason and the name of the
declaration. A comparison has no derivative, and neither has a rounded number. These give
zero.

The [CLI cases](../../../tests/next/grad/transcript.txt) check the ways that refuse without
the filters, and the [suite of the filters](../../../tests/compiler/coda/grad/README.md)
checks the rest.

## Examples

[The examples](../../examples/gradients/README.md) fit a curve, steer around a pillar,
train a network and race a way back that a person wrote.

## References

- Rust, [`std::autodiff`](https://doc.rust-lang.org/nightly/std/autodiff/index.html),
  only in nightly. An attribute
  [`#[autodiff_reverse(NAME, …)]`](https://doc.rust-lang.org/nightly/std/autodiff/attr.autodiff_reverse.html)
  on a function makes a second one, with one activity for each input and for the result.
- Moses and Churavy, [Instead of Rewriting Foreign Code for Machine Learning,
  Automatically Synthesize Fast Gradients](https://arxiv.org/abs/2010.01709). This is
  Enzyme, which derives LLVM IR, and which `std::autodiff`
  [runs](https://doc.rust-lang.org/nightly/unstable-book/compiler-flags/autodiff.html).

| `autodiff_reverse` | `grad.reverse` |
| --- | --- |
| `Active` for a number: its derivative is one more result | The same for each number that goes to the function |
| `Duplicated` for a reference: its shadow is the next input, and derivatives are added to it | The same for a slice |
| `Const` | A slice without a shadow behind it, a literal or a constant. The other numbers have a derivative each, or none of them has |
| `Active` for the result: one more input is its derivative | It is always 1 |
| The signature shows no storage for the way back | The caller passes the tape |
| `autodiff_forward`, and derivatives of derivatives | None |
| Needs a build with `lto="fat"` | Needs a program that is one unit |

Enzyme derives code that LLVM has optimized. On the benchmarks of its paper that is 4.5
times as fast as deriving the code before. The filters here run in front of the passes.
