# Temporal logic

[Proofs](../README.md) · [Actions of TLA+](../tla/README.md) · [Examples](../../../../tests/dependent/temporal/)

These modules say what a system does over time. A system is a relation `r x y`: the state `y` may come after `x`. Nothing here depends on TLA+, which is one way to write such a relation.

| Module | Holds |
| --- | --- |
| [linear.lyr](linear.lyr) | Linear temporal logic (LTL): claims about one endless row of states |
| [branching.lyr](branching.lyr) | Computation tree logic (CTL): claims about all states that can follow |
| [rules.lyr](rules.lyr) | What to check of single steps, so that a claim of CTL holds |
| [runs.lyr](runs.lyr) | Claims of CTL carried over to each run, as claims of LTL |

| LTL | Here | CTL | Here |
| --- | --- | --- | --- |
| `X F` | `next f` | `EX p`, `AX p` | `some_next r p`, `all_next r p` |
| `G F` | `always f` | `AG p` | `globally r p` |
| `F F` | `eventually f` | `EF p`, `AF p` | `possible r p`, `inevitable r p` |
| `F U G` | `until f g` | `AG (p => AF q)` | `leads r p q` |

`AF p` comes with a plan, a tree that ends where `p` holds. A state without a next one is no way out: the plan has to have a step wherever `p` does not hold yet.

## From steps to runs

| To show | Check of each step | Rule |
| --- | --- | --- |
| `AG p`, so `G p` on each run | It keeps `p` | `invariant`, `globally_always` |
| `AF p`, so `F p` on each run | It makes a number smaller, and there is one until `p` holds | `ranked`, `inevitable_eventually` |
| `AG (p => AF q)`, so `p ~> q` on each run | As for `AF q`, in each state with `p` that can be reached | `leads_leads_to` |

No rule needs the law of the excluded middle or a second system. The first row is what a [refinement with a second condition](../../../elaborate/transitions.md) asks of a write. The second row is what a recursive function that ends asks of its input.

`rests` gives the limit: a system that may stay in a state without `p` does not have `AF p` there. A specification of TLA+ may always do so. So [tla/systems.lyr](../tla/systems.lyr) concludes with `needs_fairness` that it promises nothing new without fairness.

The rules lead from CTL to LTL only. This does not say that a claim that holds along each run has a plan, and `EF` says nothing of a single run.
