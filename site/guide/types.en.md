# Dependent types

A type can refer to a value. Lyren’s separate dependent checker uses that relationship to verify a statement about a number or the length of a collection.

## A number and a proof {#section-1}

```lyren
let env.core.(num.(nat), proof.(refl))

let own_double : (n : nat, 2 * n = n) := (0, refl)
 // ^?
```

The first component names a natural number `n`. The type of the second component depends on that choice. Choose zero and the remaining goal is `2 * 0 = 0`. Both sides compute to zero, so `refl` works.

Try `(1, refl)` on paper. The second component would need to establish `2 = 1`. The first component has the correct type, yet the pair fails. Compare this with S0 where a numeric equality expression computes a Boolean.

## Lengths in the result type {#section-2}

```lyren
let env.core.num.(u32)

let pair : vec u32 2 := cons (7, cons (8, nil))

let one  : vec u32 1 := cons (9, nil)

let six  : vec u32 6 := doubled pair one
 // ^?
```

This excerpt uses the definitions in `numbers.lyr`. The function `doubled` joins the two vectors in both orders and appends the results. Its length is `2 * (n + m)`. For lengths 2 and 1, that expression reduces to 6. A declaration promising 5 cannot pass.

## Check without running {#section-3}

```sh
lyr=$(cat .work/boot-path)
"$lyr" check --dependent lyren/compiler/examples/dependent/logic.lyr
"$lyr" check --dependent lyren/compiler/examples/dependent/numbers.lyr
"$lyr" check --dependent lyren/compiler/examples/dependent/reject/logic.lyr
```

Run the commands from the repository root after boot. The first two succeed silently. The last file contains the failed proof for 1. The dependent checker is separate from the full dialect’s ordinary checking path and the browser S0 compiler.

## Reduce the expression in the type {#reduce}

For `doubled pair one`, one concatenation has length `2 + 1` and the reverse has length `1 + 2`. Joining them gives 6. Swapping the inputs preserves the length but changes the first element from 7 to 9.

Predict the type of `doubled pair pair` next. Reduce `2 * (2 + 2)` to get `vec u32 8`. A proof of length alone still leaves the order of the elements open.

## The side that chooses the number {#witness}

Compare [the pair](#section-1) with `below` in [logic.lyr](https://github.com/ubugeeei-prod/lyren/blob/main/lyren/compiler/examples/dependent/logic.lyr). In `own_double` the author supplies a number and a proof about it. Finding one suitable number completes the pair. The failure at 1 tells you why that choice matters.

In `below` the caller supplies `n`. The function promises `n < n + 1` for every natural number. At 0 the goal is `0 < 1`, and at 4 it is `4 < 5`. These checks illustrate the claim. The definition has to work with `n` still unknown.

Could you make the same promise for `2 * n = n`? A caller could supply 1 and demand a proof of `2 = 1`. The [rejected example](https://github.com/ubugeeei-prod/lyren/blob/main/lyren/compiler/examples/dependent/reject/logic.lyr) gives exactly that counterexample.

## Locate a missing element {#count-cons}

Read `pair` in [the vector example](#section-2) from the inside out. The empty vector `nil` has length 0. The inner `cons` puts 8 in front of it, giving length 1. The outer `cons` puts 7 first, giving length 2. Neither 7 nor 8 enters the length calculation.

Imagine deleting the outer `cons` and keeping `cons (8, nil)`. The first mismatch is already at `pair`, which promises 2. Changing only `six` cannot fix it. If the shorter input was intentional, give `pair` length 1 too. Now both inputs have length 1, so `doubled` produces four elements in order, `8, 9, 9, 8`.

## Check the length before choosing inputs {#symbolic-length}

Open [the definition of doubled](https://github.com/ubugeeei-prod/lyren/blob/main/lyren/compiler/examples/dependent/numbers.lyr). Call the lengths of `xs` and `ys` in that file `m` and `n`. Each `append` adds its two lengths. The outer call therefore gives `(m + n) + (n + m)`. Count the terms. There are two copies of each variable, exactly as in `2 * (n + m)`. The checker can [normalize these sums and products](https://github.com/ubugeeei-prod/lyren/blob/main/lyren/compiler/dependent/numbers.md#normal-form) before either length is known.

Try the mistaken formula `2 * m + n`. An empty second vector hides the mistake because both formulas give `2 * m`. Use [the original inputs](#reduce) instead. With `m` equal to 2 and `n` equal to 1, the shorter formula gives 5. It counts the 9 in only one of the two concatenations.

## Insert a booking into a schedule {#schedule-entry}

Represent start times in minutes and add a booking to a schedule in chronological order. For this exercise, read `le` in [insert.lyr](https://github.com/ubugeeei-prod/lyren/blob/main/lyren/compiler/examples/dependent/insert.lyr) as “the time on the left is at or before the time on the right”. The definition itself takes the relation between two `u32` values as an argument.

Bookings open at minute 10. An `entry le 10` for minute 20 pairs the number with a proof of `le 10 20`. Put that pair at the head of a `sorted le n 10` list and the lower bound for the tail becomes 20. The expression `x.0` in the type of `cons` extracts the time from the pair just placed. A second booking at 15 meets the opening time but cannot satisfy the new bound set by 20.

## Build the proofs for an insertion in the middle {#schedule-middle}

The schedule holds 20 and 40. Insert 30, starting with a proof of `le 10 30`. In `next`, the function `compare` first compares 30 with the head, 20. The branch that keeps 20 receives a proof of `le 20 30`. Use `linked` to pair 30 with this new proof. Now the recursive insertion function `r` can take it.

Comparing 30 with 40 gives the branch that inserts at the front a proof of `le 30 40`. This time 40 needs the replacement proof. The list after 40 already has 40 as its lower bound, so reuse it unchanged. Read the finished schedule from left to right. The proofs connect 10 to 20, 20 to 30 and 30 to 40.

## Recover the comparison direction from a diagnostic {#schedule-direction}

Line 38 of the [rejected example](https://github.com/ubugeeei-prod/lyren/blob/main/lyren/compiler/examples/dependent/reject/insert.lyr) keeps the head in the wrong branch. Read `x.0` as the new time and `y.0.0` as the current head. Passing the entry to `r` requires proof that the head comes at or before the new time. The proof `h` establishes the reverse.

For example, knowing 15 comes before 20 cannot justify inserting 15 after 20. The [checker transcript](https://github.com/ubugeeei-prod/lyren/blob/main/lyren/compiler/examples/dependent/transcript.txt#L113-L119) records status 0 for the original definition and status 1 with E37 pointing at that `h` for the rejected one. Swap the two branch bodies to put each proof where its direction is needed.

## Break a tie between bookings {#schedule-ties}

Add another booking at 20. Which branch should the comparison choose on a tie to keep the earlier reservation first? Can you verify that policy from the type alone?

Keep the existing head and insert into the tail. Both directions give `le 20 20`, so the opposite choice would also type check. The result type promises one more entry and ordering under the chosen relation. To guarantee arrival order too, give the comparison a way to distinguish simultaneous bookings, for example by including a reservation sequence number.

## Sources {#section-4}

:::sources
[Logic](https://github.com/ubugeeei-prod/lyren/blob/main/lyren/compiler/examples/dependent/logic.lyr) ·
[Numbers](https://github.com/ubugeeei-prod/lyren/blob/main/lyren/compiler/examples/dependent/numbers.lyr) ·
[Dependent checker](https://github.com/ubugeeei-prod/lyren/blob/main/lyren/compiler/dependent/README.md)
:::
