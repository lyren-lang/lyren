# What erasure has to keep

[Dependent checker](README.md) · [Plan for paths](cubical.md#the-erased-program) ·
[Obligations](../../.x/spec/12-kernel.md#soundness-obligations)

Obligation 4 asks for an "erasure simulation". This page says what that is for the
dependent dialect and which published proof comes closest, for
[#8273](https://github.com/ubugeeei-prod/lyren/issues/8273). Nothing here is proved by
machine. Read on 1 January 2027, by tools that gave the text in parts and not every rule
as printed:

| Paper | Result |
| --- | --- |
| [Graded theory](https://arxiv.org/abs/2603.29716) (Abel, Danielsson, Eriksson, 2026) | Theorem 6.9, in Agda. No paths of types in the paper |
| [Erased univalence](https://www.cse.chalmers.se/~nad/publications/abel-danielsson-vezzosi-erased-univalence.html) (Abel, Danielsson, Vezzosi, draft of 2021) | Corollary 4.3, on paper. It rests on Conjecture 4.1 |

No rule changes here, and the kernel needs none from them. Neither paper covers usages and
glued types that run in one theory.

## The statement

Take a unit that the kernel accepts without [grants](modules.md#assumption-audits). Its
`main` has erased inputs `e : A` and run-time inputs `x : u32`, and its result is a `u32`.
Let `M` be the normal form of its body and `|M|` the code that
[the pass](specialize.md) makes from it.

1. **Nothing erased is left.** No `e` occurs in `|M|`.
2. **The code gives the value.** For closed `a : A` and numbers `n` there is a number `m`
   with `main a n ≡ m`, and `|M|` run on `n` gives `m`.
3. **An erased input chooses nothing.** For a closed `f : ∀ (k @ 0 : A) -> nat` and closed
   `a` and `b`, `f a` and `f b` have the same value, or both stay. This is about every such
   function, also one without code.

The assumptions:

- **Canonicity.** A closed number has a numeral as its normal form, unless a
  [transport of a family with an index](cubical.md#what-computes-today) or another term of
  that kind stays in it. This belongs to obligation 2 and is open for our fragment.
- **Substitution.** Putting `a` and `n` into `M` and then computing gives what computing
  `main a n` gives, obligation 1.
- **Arithmetic.** The code computes with `u32` as the kernel does.
- **Code exists.** A term that stays, such as a transport along a variable, is E47 and has
  no code. So the statement says nothing about it.

Point 1 is no assumption about `M`. The kernel counts the uses in each normal form, and the
pass can only name inputs that it gave a register.

If nobody has an `a : A`, as with `h @ 0 : 1 ≤ 0`, point 2 is empty. A proof that uses `h`
then stays and is E47.

## Next to the two theorems

| | Graded theory, 6.9 | Erased univalence, 4.3 | Here |
| --- | --- | --- | --- |
| Claim | `t : ℕ` of usage 0 and its code reach one numeral | The same | Points 2 and 3 |
| Free variables | Erased ones, if their types are consistent | None | Erased ones and numbers |
| Erased matches | On pairs only without free variables. On the empty type if the context is consistent | Not where they decide something at run time | Only on an order that never holds |
| Code from | The term itself | The term itself. Transport does nothing at run time | The normal form |
| Glue | Absent | Only in erased code | Everywhere, if the checker computes it away |
| Canonicity | Proved | Conjecture 4.1 | Assumed |

The last rows make the difference. In the draft a transport has to be right at run time, so
glue may not reach it. Here the checker runs the transport and refuses what stays. That
allows univalence in a program and refuses more programs.

## The four measures

[cubical.md](cubical.md#the-erased-program) names what keeps an erased input from choosing
along which path a value moves:

| Measure | In the papers |
| --- | --- |
| No rule takes an erased input for irrelevant | **Both.** Equality ignores the grades in the graded theory and compares erased arguments as others. The draft refuses a function that tells two constructors apart by an erased argument |
| A type that is a value uses what it names | **The draft.** Its transport at run time needs its line of types at run time (4.1.4). Without that, its `subst1` moves a value over an erased family, our [`erased_family_moves`](../../../tests/soundness/kernel/erased_family_moves.lyr) |
| A function stays if an input with a usage says how the rest moves | **Near the draft.** Its rule for functions checks the codomain with the input erased, so the line cannot depend on it at run time. Here a function type may name the input, and so the value stays |
| A point uses the ends of its path if the dimension moves something else | **Ours alone.** In the draft no path moves a value at run time, so the ends say nothing |

So the fourth has no published argument behind it. Point 3 is what a proof would have to
show, and `both` in
[chapter 47](../../.x/spec/47-glued-types.md#erased-inputs-and-paths-between-types) is the
program that breaks it without the measure.

## Where our count differs

| Rule here | Graded theory | Why zero stays safe |
| --- | --- | --- |
| A [normal form](../../.x/spec/12-kernel.md#usage-in-a-normal-form) may have fewer uses than the source, as `(three, x).0` has | A step keeps the usage (5.4). A pair read by projections takes the meet of its parts, so `x` is not used exactly once there | Zero uses in the source are zero uses in each part. `1` reads as "at most once" here. The fragment has no owned values that could get lost |
| `x * 0` uses `x`, though it is `0` | No such equation | The source counts, so the count is only higher |
| `2 * x` is one use | No such equation | It is not zero |
| A proof of an order counts as nothing | A match on the empty type may be erased if the context is consistent | Two proofs of an order are one. Only an order that never holds gives a value of any type, and that stays without code |
| `@ q` with a name | A grade is a number of one fixed structure | Only another name can stand for `q`, so no call turns it into `0` |

These programs attack the rules: [`erased_use_lost_in_a_pair`](../../../tests/soundness/kernel/erased_use_lost_in_a_pair.lyr),
[`use_lost_in_a_product`](../../../tests/soundness/kernel/use_lost_in_a_product.lyr),
[`erased_choice_of_a_constructor`](../../../tests/soundness/kernel/erased_choice_of_a_constructor.lyr),
[`erased_element_of_nothing`](../../../tests/soundness/kernel/erased_element_of_nothing.lyr) and
[`stated_usage_by_a_name`](../../../tests/soundness/kernel/stated_usage_by_a_name.lyr). The
[native replay](../../../tests/compiler/evidence/replay.lyr) checks that a `main` with an
erased `1 ≤ 0` has no code.

## When this has to be looked at again

- **Code for a term that stays.** With a transport at run time, E47 no longer helps. Then
  the draft's rule for glue, or a proof of point 3, comes first.
- **Code under grants.** A grant is a free variable. Theorem 6.9 asks that the granted
  claims are consistent and erased.
- **`0` or `1` for a usage parameter.** Each body has to be right for every number that can
  stand there, `0` too.
