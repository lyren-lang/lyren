# Changing the usage of an input

The kernel enforces a [usage rule](../../../lyren/.x/spec/12-kernel.md#usage-in-a-normal-form) on stated input usages. Since the checker counts first and reports `E49`, the [kernel probe](mutations.md) checks a program before mutating it. Rows 0–167 add a usage to an unrestricted input of the last function and its stated type; later rows mutate [source counts](#source-counts) and [individual uses](#individual-uses).

Rows 0–167 in [cases.uses.lyr](../../../lyren/compiler/dependent/tests/cases.uses.lyr) use 35 programs (`a`–`z`, `A`–`I`). Each row has three characters: program letter, input slot after `(q : usage) (z : forall (v @ 0 : nat) -> nat)`, and new usage (`0`, `1`, or `2` for `q`). The byte is the row number. The kernel accepts bytes 0–56 (`accepted`) and refuses bytes 57–167 (`refused`) with `E38@418` (the last two concern a sum and fail at its name, `E38@4`). Special slot letters:
- `n`: last input with a key younger than its enclosing call.
- `c`: input of an already-computed call, not the function itself.
- `w`: erased input passed through two calls of a function whose own input has usage `2^16` or `10^9` (unreachable from source).
- `s`: parameter of the sum `t`.

| Rule part | Rows |
| --- | --- |
| Single use at `1` and `q`; two uses rejected | `a00`, `a11`, `n22`, `n32`; `m21`, `m41`, `n62`, `o01` |
| Sums/products count both sides; sum takes max | `a00`–`a40`, `m41`, `r01` |
| Inputs, results, carriers, and ends of value-level types at any multiplier | `b00`–`b61` |
| Inner input in scope with its usage | `v00`, `on1` |
| Path induction motive vs. method and path once | `c20`, `c21`, `c31`, `c41` |
| Induction methods/element many times; motive only on sums with paths | `d00`–`d21`, `e10`–`e21`, `f10`–`f31`; `e00`, `e01`, `x00` vs. `f00`, `x10`, `x11` |
| Paths/points; projection (erased only); varying transport line | `g20`, `h30`, `s20`; `g30`, `s30` vs. `s31`; `h20`, `h30`, `s20` vs. `t31`, `t41`, `u41`, `u51` |
| Transport element, composition sides/base; nothing moving for other inputs | `h40`, `i10`, `i40`, `i50`; `h31`, `t31` |
| Glued type map/proofs (not its two types), and mapping to base | `j20`–`j60` vs. `j00`, `j10`; `l20`–`l60` vs. `l00`, `l10` |
| Glued element base/points and ungluing | `k70`, `k80`, `k90`, `l90` |
| Path ends whose dimension moves another path, enclosing clause, or face | `A10`, `A20`, `A11`, `G10`, `H10`; `B10`, `B20`, `D80` |
| One path at two places (also two records); composition sides with faces | `C10`, `C20`, `I10`, `I20`; `i11`, `i20`, `i30` |
| Glued types moving with dimension; ends at `@ 1` under path/projection | `E30`, `F30` vs. `D00`, `D10`, `j00`; `G11`, `H11` vs. `h31`, `s31`, `t31` |
| Callee input usage; no proof of order; sum params vs. constructor payload | `m31`, `n31`, `n42`, `q00` vs. `n22`, `n32`, `n51`; `p00`, `p10`, `p20`, `p21`; `y00`, `y01` vs. `y10`, `y11` |
| Key-order independence (byte 25); computed call; multiplier wrap; sum param; two-multiplier record | `on0`; `wc1`; `ow0`, `ow1` (only `0`/`1` numerals, since products wrap to `0`); `ys0`, `ys1`; `z01` |

Program `r` is `x * (y + 1) + w + w` (normal form `x * y + x + 2 * w`), so the kernel accepts `r01` (reduction copies `x`) and `r21` (`w` appears twice in source, originally unrestricted). These rows borrow the numeral in `z`'s domain so changing it preserves clause source obligations.

## Source counts

Rows 168–184 start with a restricted input. Preparation checks each local entry against its key; mismatches give `E38@0` before any declaration supplies an offset, and unchanged controls give `K`.

| Byte | Change or control |
| --- | --- |
| 168, 169 | Keep a single use in `x * 0` and `x * (y + 1)` |
| 170, 171 | Keep a use under a signature and one at multiplier `q` |
| 172, 173 | Replace the count of `1` in 168 with `0` or `2` |
| 174, 175, 176 | Lose count in 170; record `1` use of erased input; substitute `1` for `q` in 171 |
| 177, 178 | Change usage of 168 to `0` or remove it |
| 179–181 | Out-of-range word in count, key, or usage |
| 182; 183, 184 | Keep unused order proof; keep or lose use of signature-supplied implicit input |

## Individual uses

Rows 185–200 keep the local count; the kernel checks [occurrence records](../../../lyren/compiler/dependent/trusted.md#source-demand) bidirectionally. Four unchanged controls give `K`; all others give `E38@0` during preparation.

| Byte | Change or control |
| --- | --- |
| 185, 186 | Add second use of `x` in body reducing to `0`; remove both use and local link |
| 187, 188 | Give single use unrestricted multiplier; record `y`'s key for `x` (same domain/usage) |
| 189, 190, 191 | Owner pointer outside arena; link erased input to runtime use; out-of-range local link |
| 192; 193, 194 | Remove mark from local alone; keep or erase multiplier on inserted type `t` in `k v` |
| 195, 196 | Keep two same-named inputs with distinct keys; pass erased input to erased input |
| 197, 198 | Replace symbolic `q` with `1` on use alone; change use tag while local links it |
| 199, 200 | Keep multiplier `q` or substitute the other usage parameter `r` |

## Runtime lookups and argument products

Rows 201–208 keep the normal form; 209–212 pass a wrong product directly to the pre-use check. Rows 204–207 give `K`; the other eight give `E38@0`.

| Byte | Change or control |
| --- | --- |
| 201; 202, 203 | Strip event, link, and count for `x` in `x * 0` and set usage to `0`; report `0` or `2` runtime lookups for one use |
| 204, 205 | Keep unused erased input; apply `f` twice in `f (f x)` at symbolic usage `q` |
| 206, 207 | Pass `f x` to erased input (`f` takes unrestricted arg); pass erased input to inferred-zero input |
| 208; 209, 210 | Drop lookup mark for row 193's inserted type; claim `0` for `1 * 1` or `1` for `0 * 1` |
| 211, 212 | Give `1 * q` parameter `r`; give `r * q` parameter `q` instead of unrestricted |

## Lexical scope and nested multipliers

Rows 213–235 test [checks during elaboration](../../../lyren/compiler/dependent/trusted.md#source-demand). Name tests use `x`'s spelling with `y`'s hash (same type and usage). Controls give `K`; faults give `E38@0`.

| Byte | Change or control |
| --- | --- |
| 213; 214–217 | Enter erased arg from `q` and restore `q`; change inner `0` to `q`/`1` (214–215) or restored `q` to `0`/`1` (216–217) |
| 218; 219, 220 | Find `x` behind `y` despite wrong hash; miss `x` or supply `y` instead |
| 221, 222; 223, 224 | Supply hidden or nearer `x`; find or miss original key in inserted term |
| 225, 226 | Miss y twice, find x with the hash of y, then find y in an inner scope. Back outside, report no local y or incorrectly supply x. |
| 227, 228 | After looking up y and x, return x or y for x. |
| 229–232 | Extend with nearer `x` and supply new/old (229–230); find original key through new binding (231); find `y` again after `x` (232) |
| 233; 234, 235 | Enter `r` context from `q` and restore `q`; use `q` inside `r` or leave `r` after return |

Fault-injection controls (both give `E38@0`; unmodified gives `E49` at binder):
- Replace `terms.lookup b env 0 term` in `synthesize` with `0` on `let x : nat := 3 let main := | (x @ 0 : nat) -> x * 0`.
- Make `pop` store `0` on `let main := | (x @ 0 : nat) -> (| (v @ 0 : nat) : nat -> 0) x + x * 0`.

## Bindings and visits

Rows 236–254 test [source checks](../../../lyren/compiler/dependent/trusted.md#source-demand). Rows 236, 242, 244, and 249 give `K`; all others give `E38@0`.

| Byte | Change or control |
| --- | --- |
| 236; 237–240 | Extend `x`'s scope with `y`; omit cell or name it `x` (237–238); wrong local or previous scope (239–240) |
| 241; 242, 243 | Name cell `x` with `y`'s local key; keep scope for unnamed arrow; use local entry itself as cell |
| 244; 245, 246 | Visit both product operands; visit right twice and omit left; check once then skip left on second check |
| 247, 248; 249 | Omit right operand of sum or pair; visit both components of pair with label on last |
| 250–254 | Omit right operand of order/equality (250–251); skip projection operand/call head (252–253); skip body after result annotation (254) |

Separate test-build faults (unmodified checker gives `E49` at `x`; damaged build must give `E38@0`):
- `bound`: return `env` for a named binder; check `let x : nat := 3 let main := | (x @ 0 : nat) -> x * 0`.
- `computed`: read second operand twice; check `let main := | (x @ 0 : nat) -> (x + 1) * 0`.
- `plain`: infer first component twice; check `let main := | (x @ 0 : nat) -> (3, x).0`.
- `term_under` (`is_whole` branch): pass `second b term` to `check.checked`; check `let main : forall (x @ 0 : nat) -> nat := | x -> x * 0`.
- `argument`: pass `second b value` instead of `value` to `checked`; check `let k := | (v @ 1 : nat) -> v * 0` + `let main := | (x @ 0 : nat) -> k (x * 0)`.

## Active scope and call arguments

The [scopes probe](../../../lyren/compiler/dependent/tests/cases.scopes.lyr) resets numbering. It checks a declaration with inputs `x`, `y` (preceded in bytes 0–25 by a sum using both parameters). Controls `0, 9, 15, 17, 19, 20, 22, 23, 200` give `K`; all other mutations give `E38@0`.

| Byte | Change or control |
| --- | --- |
| 0; 1, 2; 3 | Visit literal under both names and after leaving `y`; under `x` alone or no name; substitute distinct cell with same fields |
| 4, 5; 6, 7; 8 | Observe `x` under outer scope or spend in empty scope; enter/leave binder from wrong scope; restore empty scope instead of `x` |
| 9; 10–14 | Copy locals and append inserted level; omit level/first local (10–11); substitute first cell's entry/name (12–13); alter scope with no level inserted (14) |
| 15–18 | Visit/skip positional arg (15–16); visit named value or another literal with same value (17–18) |
| 19–22 | Leave explicit level/dimension to own reader (19–20); skip `elim` motive (21); supply named level (22) |
| 23–25; 200, 201 | Skip implicit level and visit/omit supplied type (23–24); omit type under pair's last label (25); spend `x` at `0` under active/outer scope (200–201) |

Test-build faults (healthy gives `E49` at `x`; faulty must give `E38@0`):
- In `bound`, pass outer `env` to `clause_body` on `let x : nat := 3 let main := | (x @ 0 : nat) -> x * 0` (uses global).
- In `inferred_call`, infer `second b arg` instead of `arg` on `let k := | {a : type 0} (v @ 1 : a) -> v` + `let main := | (x @ 0 : nat) -> k (x * 0)`.

## Inferred erasure

In [cases.scopes.lyr](../../../lyren/compiler/dependent/tests/cases.scopes.lyr), even bytes 26–60 keep original evidence (`K`); odd bytes 27–61 mutate it (`E38@0`).

| Bytes | Change in the second run |
| --- | --- |
| 26–27; 28–29; 30–31 | Infer `0` for `x` in `x * 0`, `(3, x).0`, or `x * 0` under declared signature |
| 32–33; 34–35; 36–37 | Infer `0` for implicit `x` in `x * 0`, after two disappearing uses, or for an inserted type arg |
| 38–39; 40–41; 42–43 | Mark written `@ 1` as inferred `0`; nonzero count for `x` passed only to erased input or named only in domain |
| 44–45; 46–49 | Restore left arm's `0` when right arm needs `x`; clear count of `x` in `x * 0` (46–47) and also infer `0` (48–49) |
| 50–51; 52–53; 54–55 | Infer `0` for shared-dimension path endpoint; alter left arm only at dispatch before replay; charge endpoint when only one path takes dimension |
| 56–57; 58–59; 60–61 | Add inferred `0` while copying used input; lose inferred `0` on fresh implicit key; lose braces while keeping inferred `0` |

Test-build faults (healthy gives `E49` at `x`; faulty gives `E38@0`):
- `bound`: replace `usage + third b local = 0` with `usage = 0` on `let main := | (x @ 0 : nat) -> (| (v : nat) : nat -> v * 0) x` (with `0` for `v * 0`, both accept).
- `split_input`: omit `shared_zero` (the [check at dispatch](../../../lyren/compiler/dependent/trusted.md#inferred-erasure) matters because the overload disappears) using body `(| (v : nat) (u : u32) : nat -> 0 | (v : nat) (b : bool) -> v * 0) x true`.
- `fresh_key` (partial application): write `braces b old + 2` using body `(| (n v : nat) : nat -> v * 0) 3 x` (with `0` inner body, both pass).

## Written quantities

In [cases.scopes.lyr](../../../lyren/compiler/dependent/tests/cases.scopes.lyr), `(x @ (0) y @ 1 z : nat)` shares a type, only `y` occurs in `y * 0`, and `f : forall (v @ q : nat) -> nat` follows. The probe calls [`verify_written`](../../../lyren/compiler/dependent/trusted.md#written-quantities) on the binders and (from byte 80) copies keys with `kernel_uses.fresh_key`. Even bytes give `K`; odd bytes give `E38@0`.

| Bytes | Change in the second run |
| --- | --- |
| 62–63; 64–65; 66–69 | Drop `(0)` on `x`; drop `1` on `y`; give `x` the `1` from `y` (66–67) or `z` the `0` from `x` (68–69) |
| 70–71; 72–73; 74–75 | Use `r` for `v`; with `r` named `q` in nearer cell, keep outer `q`; give nearer `q` type `nat` and keep value |
| 76–77; 78–79 | Drop usage on `v`; keep key of `q` but remove from scope |
| 80–83; 84–87; 88–89 | Swap `1`/`0` when copying `y` (80–81) or `x` (82–83); add `0` on `z` (84–85) or drop `0` on `x` (86–87); drop `q` instead of fresh param (88–89) |

Test-build faults:
- `terms.usage_of` numeral arm returning `0`: on `let main := | (x @ 0 : nat) : nat -> x * 0` and `@ 1` with `0` or `x * 0 + x * 0`, healthy gives `E49@15`, faulty gives `E38@0` (including valid `0` at `@ 0` and `x * 0` at `@ 1`); omitting `@ 0` passes both.
- Type-35 arm returning `first b (second b env)` instead of `first b entry`: on `let main := | (q r : usage) (f : forall (v @ q : nat) -> nat) -> 0` (chooses `r`), healthy accepts, faulty gives `E38@0`; `@ r` passes both.
- `fresh_key` writing numeral `0` for any numeral usage: on `let main := | (x @ 0 : nat) -> (| (n : nat) (v @ 1 : nat) : nat -> v * 0) 3 x`, healthy gives `E49@15`, faulty gives `E38@0`; removing `(n : nat)` and `3` gives `E49@15` in both.

## Renewing an input

The [scope probes](../../../lyren/compiler/dependent/tests/assigned.lyr)
substitute a new domain and inspect the body under the fresh key.
Each must give `K`. Cases 221–224 leave room for only two records, the key
and its binder. Then open the original binder at a fresh argument with
no room left. A redundant binding in either operation gives `E39@94`.
Cases 225–228 also check that opening replaces the input in the proper
field, including when its projection comes first.

| Byte | What must happen to the body |
| --- | --- |
| 221, 222 | Project the outer pair, whether the projection precedes or follows the key. |
| 223 | Apply the outer identity function to recover the argument. |
| 224 | Keep the universe of a constant level. |
| 225 | Project the fresh input. |
| 226, 227 | Replace the input in the argument or the head of a call. |
| 228 | Follow the new input even though the projection now precedes the key it uses. |

## Delaying a domain

[Scope cases](../../../lyren/compiler/dependent/tests/assigned.lyr) 229–231
substitute a function for `f` in `f t y`. The function takes a type `a`,
then an input `x`, and returns `x`.

| Byte | Type of `x` | Argument `t` | Required result |
| --- | --- | --- | --- |
| 229 | `a -> a` | `nat` | `y` with room for two bindings |
| 230 | `(a, a)` | `nat` | `y` with room for two bindings |
| 231 | `a` | `0 <= 0` | A proof of that order with evidence `y` |

All three must reply `K`. Opening both wide domains gave `E39@94` in
229 and 230. Delaying every domain loses the proof in 231.

[Suite 35](usages.lyr) defines `fn a` with 128 arrows and `pr a` with
129 fields. The application `use call f p x` opens `call nat f p x`.
All 132 declarations must prove that the result equals `x`. Changing
only the final claim to `x+1` must reach the proof and give `E38@13691`.
The [numeric label cases](proofs.lyr) stay in suite 96 so that the
plain binder has room for the generated test in suite 35.

## Probing a long environment

[Scope cases](../../../lyren/compiler/dependent/tests/assigned.lyr)
232–237 put 33 bindings for a newer key in front of the tail below.
A reuse probe has 32 steps. For 232 and 233 a lower bound strictly
above `w` proves that `w -> w` can stay in a full arena. The other
cases need a substitution and must return `nat -> nat`.

| Byte | Tail |
| --- | --- |
| 232 | Empty. |
| 233 | A saved call on a newer key. |
| 234 | An argument binding for `w`, equal to the lower bound. |
| 235 | A plain binding for `w`, with zero as the bound. |
| 236 | A saved call binding `w`. |
| 237 | `w` then an older key. Only the codomain of `nat -> w` needs it. |

Cases 238 and 239 have only the binding for `w`. In `nat -> (nat = w)`
and `nat -> (w = nat)`, each endpoint must become `nat`. A scan can
stop as soon as one child needs substitution. It must visit the last
child if every preceding child is unchanged.

All eight reply `K`. Treating an exhausted search as a miss loses the
substitutions in 234–237. Excluding the key at the bound loses 234 and
236.

## Scanning an older domain

[Case 254](../../../lyren/compiler/dependent/tests/assigned.lyr) builds
seven levels of `f t t` over `nat`, sharing the two occurrences of `t`.
The key comes after this domain and before the arrow. Visiting each copy
separately exhausts the 256 visits of the binder scan. With no free
record, rebuilding the arrow then gives `E39@94`. Counting the older
domain once keeps the arrow and gives `K`.

Case 255 changes the last argument of `f nat nat` to the newer key and
sets byte 25. The result has to be `f nat usage`. Ignoring the forward
reference leaves the key in place. Case 234 above catches skipping a
key equal to the bound.

## Substituting a projection

[Scope cases](../../../lyren/compiler/dependent/tests/assigned.lyr)
240–248 substitute into `p.0`, `p.1` or `p.1.0`. Each must answer `K`.

| Byte | Substitution and expected result |
| --- | --- |
| 240–241 | Only `q` changes. Both projections on `p` fit in a full arena. |
| 242–243 | Replacing `p` with `(nat, usage)` yields `nat` and `usage` in turn. |
| 244 | Replacing `p` with `q` yields `q.0`. |
| 245–247 | Rebuild a record with a position, a flag or a nonzero third field. |
| 248 | Replacing `p` with `(nat, (nat, usage))` reduces `p.1.0` to `nat`. |

Before reuse, cases 240 and 241 gave `E39@94`. Returning every unchanged
projection would keep the extra data in 245–247. The [theorem
replay](path_theorems.lyr) also checks thirty extra uses of `product_kept`
under one budget and rejects a copy with the wrong second projection.

## Looking up a variable

[Scope cases 249–253](../../../lyren/compiler/dependent/tests/assigned.lyr)
check the first binding of a key. A miss keeps the variable (249) or the
level based on it (251). Reading the value field of a null binding
would read bytes 12–15 of the arena header. A zero in a matching cell also
keeps the variable (250) or level (252), even when an older binding has
a nonzero value. Without that shadow, the older value replaces the level
with offset zero (253). All five cases return `K`.

## Symbolic substitution

In [assigned.lyr](../../../lyren/compiler/dependent/tests/assigned.lyr),
`q` and `r` are `usage` parameters and fresh `p` shares `q`'s spelling.
Each run checks `subst`, then even bytes pass the expected key to
[`fresh_key`](../../../lyren/compiler/dependent/trusted.md#symbolic-substitution)
(`K`) and odd bytes pass the wrong key (`E38@0`). Discard synthetic calls
before replay. Look up `q` except in 219–220.

| Bytes | Environment in search order | Expected | Wrong |
| --- | --- | --- | --- |
| 88–89; 90–91 | `q -> p`; empty | `p`; `q` | Absent; literal `0` |
| 92–93; 94–95 | `q -> r` | `r`; `r` | `q`; literal `0` |
| 96–97; 98–99 | Only `r -> p`; `q -> p` before `q -> r` | `q`; `p` | `p`; `r` |
| 100–101; 102–103 | `q -> r` and `r -> p`; call binding `q -> r` | `r`; `r` | `p`; `q` |
| 104–105; 106–107 | Call `r -> p` with `q` in evidence slot; `r -> p` before call `q -> r` | `q`; `r` | `r`; `p` |
| 108–109 | Three other bindings before `q -> r` | `r` | `q` |

Cases 205–220 start with `p -> q`, then `r -> q`, where `q < r < p` in
allocation order. Each row gives the rest of the environment.

| Bytes | Tail in search order | Expected | Wrong |
| --- | --- | --- | --- |
| 205–206 | `q -> r` at the end of a decreasing run | `r` | `q` |
| 207–208 | Plain `q -> p` before `q -> r` | `p` | `r` |
| 209–210 | Call binding `q -> r` | `r` | `q` |
| 211–212 | Call binding `r -> p` with `q` in its evidence slot | `q` | `r` |
| 213–214 | `q -> p`, then `p -> r`, then `q -> r` | `p` | `r` |
| 215–216 | Plain `r -> q` and `q -> p` in reused records before `q -> r` | `p` | `q` |
| 217–218 | `q -> p` across 256 intervening records, then `q -> r` | `p` | `q` |
| 219–220 | `q -> r`. Look up the interior key `r` | `q` | `r` |

After substitution the test raises the [lower bound](../../../lyren/compiler/dependent/trusted.md#symbolic-substitution)
on the `q -> r` cell to `p`, a newer key. The independent lookup must still find
`q`. A fault that trusts this bound rejects valid cases 92, 94 and 108 and
accepts the wrong usage in 93 and 109.

Fault build (`substitution.rebind`: set `usage` to `node b 2 0 0 0 0` when `tag_of b raw = 1`): on `let main := | (q : usage) (f : forall (p : usage) (v @ p : nat) -> nat) (x @ 0 : nat) -> f q x`, healthy gives `E49@73` and accepts `x @ q`; faulty gives `E38@0` for both; `x @ 0` with `v @ 0` passes both.

## Argument bindings

In [cases.scopes.lyr](../../../lyren/compiler/dependent/tests/cases.scopes.lyr), `q` binds to `r`. Even bytes 110–130 give `K`; odd bytes mutate one field before [`verify_argument` or `verify_call`](../../../lyren/compiler/dependent/trusted.md#argument-bindings) (`E38@0`), restoring the cursor before replay.

| Bytes | Change in the second run |
| --- | --- |
| 110–113 | Literal `0` instead of `r` (110–111); fresh key with `q`'s spelling (112–113) |
| 114–117 | Lose previous binding (114–115); attach extra binding (116–117) |
| 118–121 | Mark binding as call (118–119); omit entire binding (120–121) |
| 122–125 | Save call with `0` for `r` (122–123); save next lambda as head (124–125) |
| 126–131 | Fill result slot before substitution (126–127); mark call as binding (128–129); drop delayed-call prefix (130–131) |

Bytes 132–134 leave zero arena space when opening a function type with `q` and argument `r`: results `nat` and `usage` preserve identity (`K`), while `forall (v @ q : nat) -> nat` needs a binding (`E39@94`).

Fault build (`kernel_calls.bind_argument`: for domain tag 35, write `node b 2 0 0 0 0` into tag-25 cell while verifying original `arg`): on `let main := | (q : usage) (f : forall (p : usage) (v @ p : nat) -> nat) (x @ 0 : nat) -> f q x`, healthy gives `E49@73` and accepts `x @ q`, while faulty gives `E38@0` for `x @ 0`, `x @ q`, and unused `v @ 0`.

## Renaming under a binder

In [cases.scopes.lyr](../../../lyren/compiler/dependent/tests/cases.scopes.lyr), opening `forall (r q : usage) (v @ q : nat) -> nat` at `0`: byte 135 leaves room only for `r`'s binding and `q`'s fresh key (`E39@94`); byte 136 leaves 6 records (2 bindings, 2 fresh keys, 2 function types) and requires `v`'s usage to be the new `q` (`K`).

Bytes 137–149 check [the replacement for `q`](../../../lyren/compiler/dependent/trusted.md#renaming-under-a-binder) (even = `K`, odd = `E38@0`):

| Bytes | Domain | Correct value | Wrong value |
| --- | --- | --- | --- |
| 137–141 | `usage` | Fresh key | `0`, old key, or a level |
| 142–149 | `level` | Fresh key at offset `0` | Bare key, old base, offset `1`, or nonempty last field |

Fault build (`substitution.rebind`: pass `node b 2 0 0 0 0` instead of `parameter b key domain` to `rebind_body` for tag 35): on `let main := | (q : usage) (f : forall (n : nat) (p : usage) (v @ p : nat) -> nat) (x @ 0 : nat) -> f 1 q x` and with `x @ q`, healthy gives `E49@83` then accepts, faulty gives `E38@0` twice; removing `(n : nat) ` and `1 ` bypasses renaming (`E49@73` then accept in both). For stack depth, replacing `(n : nat) ` with 180 inputs `(a0 : nat)`..`(a179 : nat)` and 180 `1` arguments gives `E39@4` under request `D` (or at unit end if the limit moves to the kernel).

## Comparing two binders

In [cases.scopes.lyr](../../../lyren/compiler/dependent/tests/cases.scopes.lyr), renaming `q` (left) and `r` (right) to one fresh key when each side already maps the other to `0`: byte 150 leaves 2 records (`K`), byte 152 leaves room only for left (`E39@94`), and bytes 151/153 pass `0` or a distinct fresh key (`E38@0`).

Source check (single line, no trailing LF):
`let main := | (f : forall (p : usage) (v @ p : nat) -> nat) (g : (forall (q : usage) (w @ 0 : nat) -> nat) -> nat) -> g f`

Request `D` gives `E37@120`; `w @ q` passes; then `v @ 0` gives `E37@120`. In `substitution.compare_bodies`, setting `arg` to `node b 2 0 0 0 0` for tag 35 (keeping saved cursor) passes all three without the [comparison check](../../../lyren/compiler/dependent/trusted.md#comparing-two-binders) and gives `E38@0` for all three with it. Replacing only left or right cell's arg in `kernel_calls.bind_both` also gives `E38@0`.

### A variable from outside

Bytes 174–179 mutate the key (even = `K`; reusing `q`/`r` at 175/177 or numeral at saved cursor at 179 = `E38@0`). Source:
`let main := | (r : usage) (f : forall (p : usage) (v @ p : nat) -> nat) (g : (forall (q : usage) (w @ r : nat) -> nat) -> nat) -> g f`
Expect `E37@132` at `f`; changing `w @ r` to `w @ q` or `v @ p` to `v @ r` passes (see `TYP.USAGE.037` in [annotations](../../../lyren/.x/tests/types/usage/annotations.lyr) and `TYP.USAGE.038`–`039` in [rejections](../../../lyren/.x/tests/types/usage/rejections.lyr)). In `substitution.compare_bodies` (tag 35), replacing `fresh b` with `second b (first b (third b y))` uses `r` (predating saved cursor) and must give `E38@0`; repeat with `x` and `v @ r`/`w @ q`.

### Comparing with a full arena

Bytes 180–187 leave no room for a key (`K` when comparison matches expected, except allocation failure): `180` each returns own input (equal); `181–182` separate records for `nat`/`usage` (equal); `183` `x` bound left, free right (`E39@94`); `184–185` `nat` vs. `usage` either order (unequal); `186–187` same result, differing usages or domains (unequal). Byte `202` compares two `nat`-input functions sharing earlier `nat -> nat` (`K`); `203` sets unordered-graph flag (`E39@30`); `204` reverses `183` with space (`K` only if distinguished).

### Repeated type parameters

[Record case 64](../../../lyren/compiler/dependent/tests/cases.records.lyr) compares `forall (p : type 0) -> p -> p -> p` with a `q`-bound copy in a full arena (equal). Cases 65–69 allow space and expect inequality: `65–66` free `p` in last input or result; `67–68` braces or written usage on last input; `69` last input keyed `q` capturing result. Case `70` compares `(p, p, p)` and `(q, q, q)` in a full arena; cases 71–79 expect inequality with space: `71–72` label middle/last component; `73–74` free `p` in middle/last; `75` inner pair keyed `q` capturing last use; `76–78` arrow inside pair, omitted component, or two arrows; `79` inner key with braces. Case `80` compares `p -> (nat, p -> bool)` with a `q`-bound copy in a full arena (each step same form; each leaf refers to its own parameter or the same primitive); cases `81–88` allow space and expect inequality (one change each): `81` pair->arrow; `82` first component `nat`->`usage`; `83` free `p` as last input; `84` result `bool`->`u32`; `85–86` capture `q` in pair or label its first component; `87` first input `q`->`bool`; `88` write usage on last input. Case `89` compares `p -> (p, p)` with a `q`-copy in a full arena (equal); case `90` keys the pair with `q`, capturing the final component (unequal). Case `91` compares `{x : p} -> (l : p, r : p)` with a `q`-copy in a full arena (renaming `x` stays equal); cases `92–95` change/drop the first or last label, and `96–98` remove braces, write a usage, or leave `p` free in the result (all unequal). Case `99` compares `{x @ 0 : p} -> (y @ 1 : p) -> p` with a `q`-copy in a full arena (equal); cases `100–105` omit, flip, or replace either usage with a variable, and `106` leaves `p` free (all unequal).

Case `107` compares `forall (p : usage) -> forall (a : type 0) -> a -> (x @ p : a) -> a`
with a renamed copy. Three records suffice to open the usage on both sides.
Cases `108–112` allow space and expect inequality. The type parameter or the first
input captures the renamed usage in `108–109`. In `110–112` the second input uses
the free key `p`, an unrelated variable, or the literal zero.

Larger check:

```lyren
let step :=
  | (a : type 0) (b : type 0) : type 0 -> (a -> b)

let twice :=
  | (g : type 0 -> type 0) (a : type 0) : type 0 -> g (g a)
```

Define `grow a` as 8 nested applications of `twice` to `(step a)`, expand in `let left := forall (a : type 0) -> grow a (grow a a)` and `let right := forall (b : type 0) -> twice (grow b) b` (512 inputs each), and append `let f0 := | (x : left) : right -> x` through `f159`. Request `D` succeeds; replacing the final `b` in `right` with `bool` gives `E38` at `f0`'s returned `x`. Replacing `(a -> b)` with `(a, b)` (513-component pair) yields the same verdicts. For 256 arrows alternating with 256 pairs, use `(a -> (a, b))` in `step`, 7 applications of `twice` in `grow`, and `bool` as the final argument of both types in place of `a` and `b`: all 160 declarations check and export, and changing only the right result to `u32` gives `E38` at `f0`'s returned `x`. Repeating with `({x : a} -> (l : a, r : b))` or `((x @ 1 : a) -> (y @ 0 : a) -> b)` in `step` keeps both verdicts.

To repeat a bound usage, keep `twice` and use this step:

```lyren
let step :=
  | (q : usage) (a : type 0) (b : type 0) : type 0 -> ((x @ q : a) -> b)
```

Expand `grow q a` as eight nested applications of `twice` to `(step q a)` in
`let left := forall (q : usage) -> forall (a : type 0) -> grow q a (grow q a bool)`.
Use the same expansion with renamed parameters in
`let right := forall (r : usage) -> forall (b : type 0) -> twice (grow r b) bool`.
Declarations `f0` through `f159` check and export. Changing only the right result
to `u32` gives `E38`. Binding `q t` and `r s` instead and using `grow s b` on the
right also gives `E38`, since the two usages refer to different parameters.
Keep both binders and use `grow r b` to refer past `s`. All 256 declarations
through `f255` now check and export. Replacing only the right result with
`u32` still gives `E38`.

[Kernel cases 191–195](../../../lyren/compiler/dependent/tests/cases.kernel.lyr)
compare `forall (p t : usage) -> forall (a : type 0) -> (x @ p : a) -> (y @ p : a) -> a`
with a renamed copy. Six records suffice to open the two usage binders in
case `191`. Cases `192–193` change the first or second usage to the nearer key.
Case `194` gives both right binders the same key, so the nearer one wins.
Case `195` leaves `p` free in the right copy. All four require inequality.

Cases `196–204` alternate the usages in
`(x @ p : a) -> a -> (y @ t : a) -> (z @ p : a) -> a`.
Case `196` renames both usages and has room for just the same six records.
Cases `197–200` repeat the first usage, swap the two, leave the second
free or replace it with zero. Cases `201–202` capture the second key
with the type parameter or the unmarked input before its first use.
Case `203` changes the last mark. Case `204` ends in `bool` on the left
and `nat` on the right. Those primitives differ even with no space left
after opening the two usage binders.

Cases `205–210` also have just six records. The last input takes the
parameter on the left and `nat` on the right in `205`, `bool` and the
parameter in `206`, and `bool` and `nat` in `207`. Cases `208–209`
move the first two differences to the result. Only `210`, with `bool`
as the last input on both sides, compares equal. Opening a type
parameter gives a fresh variable distinct from every primitive. A free
key may still need substitution.

Cases `211–214` change the last usage to the second variable, zero,
one or unrestricted. Each differs from the first variable even with
only six records available. Case `215` repeats the change of variable
from `211` with both pairs of keys bound to the same fresh variable.
It allows ordinary conversion and requires equality.
Cases `216–217` compare the two usages in `196` against three
occurrences of the first one. Both orders must give inequality
with the same six records, even when only one side uses the second
variable. Cases `218–219` prepend a fresh usage on each side and
change just the final mark on one side to this outermost variable.
Nine records suffice for the three binders in either direction.

For the larger check use
`let step := | (q t : usage) (a : type 0) (b : type 0) : type 0 -> ((x @ q : a) -> (y @ t : a) -> b)`.
With the eight applications of `twice` around `(step q t a)` and
`(step r s b)`, the same 256 declarations compare 1,024 marked inputs
each. The export ends at `end 5457 260`. Changing the right result
from `bool` to `u32` gives E38, as does replacing `r s` with `r r`.
The checker compares the opened variables as it visits each mark.
The first pass keeps the variable keys of the first two inputs and
their opened values inline. On a miss it checks the chain again with
the original environments, including binders before the first use of
a new key. The nearest binding wins. A possible capture, a free key
or a value that may still reduce leaves the comparison to ordinary
conversion.

Replace the final `bool` in the left and right types with
`((z @ q : a) -> bool)` and `((w @ r : nat) -> bool)` respectively.
The first mismatch is now at input 1,028. Both check and export give
`At input 1028, expected nat, found type parameter a.`
Using `b` in place of `nat` restores agreement.
Keep `b` and change just the last `@ r` to `@ s`, `@ 0`, `@ 1` or
omit it. Both check and export give E38 on the first declaration
even with 256 declarations. The two variables must open to distinct
keys before a change from one to the other proves inequality.

With `@ s`, both previews end before the differing usage. When the
input types agree, the checker can show both binding positions:
`At input 1028, expected @ s (input 2), found @ q (input 1).`
Positions count from the start of each type, including usage and type
parameters. Even identical spellings can refer to different inputs.
An omitted mark is unrestricted usage. A visible difference or an
uncertain binding keeps the two type previews.

Use `@ q` on both inputs to `step` and keep `@ s` on the last input
of the right type. The second usage parameter now occurs only there.
The same diagnostic identifies it. Both sides must still refer to
bound variables for the checker to show their positions.

Return to alternating inputs and extend the leading usage binders to
`(q t i : usage)` and `(r s h : usage)`. The last input compares
`@ q` with `@ h`, the first use of the third variable on either side.
Even with 256 declarations the checker now locates the difference at
input 1,029. Replacing `@ q` with `@ i` on just that last input checks
and exports successfully.

[The long prefix test](library.lyr) gives each side 32, 128, 200, 224 or 256 usage
parameters before the type parameter and 1,025 marked inputs. Changing
the last mark from the first parameter to the third gives
`E38@816 At input 1058, expected @ i (input 3), found @ q (input 1).`
The two binding positions stay the same as the prefix grows.

| Usage parameters | Input at the difference | Byte offset of E38 |
| --- | --- | --- |
| 32 | 1,058 | 816 |
| 128 | 1,154 | 1,636 |
| 200 | 1,226 | 2,356 |
| 224 | 1,250 | 2,596 |
| 256 | 1,282 | 2,916 |

[Suite 20](replay.lyr) also sends the [four longest pairs](marked.lyr)
to the [renderer](../../../lyren/lsp/render.lyr). The matching 128-parameter
source used to exhaust its 20 billion steps during replay. At 200 both
tools ran out of stack checking the right type. The renderer must publish
an empty diagnostics array for matching marks and the complete result
mismatch for the other source.

[Stack space](../../../lyren/.x/spec/s0/nested-calls.md#what-slack-answers)
depends on both the frames waiting for a body and the largest frame in
the program. Building the type of the result in a tail call reduces the
first cost. At 224 parameters substitution used to stop at the right
type. [`fresh_binder`](../../../lyren/compiler/dependent/substitution.lyr)
now leaves the tag read and reconstruction to a tail call after the
body returns. Reading the tag inside the waiting function still charges
its frame for the pending operands. At 256 parameters the outer inputs
also needed smaller frames. [`bound_body`](../../../lyren/compiler/dependent/check.lyr)
still checks for a conflicting annotation first. Its tail call now
restores the scope and checks usage before constructing the result.
Preparing lint titles before calling
`lint_rows` reduces the second cost, even without lint findings.

### Nested function types

Bytes 188–191 leave 3 records (common var + 2 bindings): `188–189` use outer input as next usage; `190–191` as next domain; odd bytes refer to a free var on the right (`K` on all four, equality on even only). Byte `192` repeats `188` with 2 records (`E39@94`).

Longer check (single line, no trailing LF, extend `p0`..`p127` and `q0`..`q127` with single spaces):
`let main := | (r : usage) (f : forall (p0 p1 : usage) (v @ p0 : nat) -> nat) (g : (forall (q0 q1 : usage) (w @ q0 : nat) -> nat) -> nat) -> g f`
Checks cleanly; changing `w @ q0` to `w @ q1` gives `E37@1190` at `f`. Count allocations by emitting the tag per successful [`node`](../../../lyren/compiler/dependent/arena.lyr) call (includes elaboration and kernel checks).

### Nested pair types

Bytes 193–199 compare two copies of `(x : type 0, q : x, r : nat)` with distinct `x` keys: `193` fills the arena and `194–199` leave 3 records (all give `K` on agreement, only `193` and `194` equal: `195–196` rename `q`/`r`, `197–198` drop a label, `199` uses free type for `q`). See [PRF.PAIR.027–029](../../../lyren/.x/tests/evidence/pairs/structures.lyr).

Longer check (extend `x0`..`x127`, comma + space, no trailing LF):
`let main := | (t : type 0) (v : (a : type 0, x0 : a, x1 : a, z : a)) (g : (a : type 0, x0 : a, x1 : a, z : a) -> nat) -> g v`
Checks cleanly; changing only `z : a` to `z : t` gives `E37` at `v`. Count allocations as in [Nested function types](#nested-function-types).

## Function eta

In [cases.scopes.lyr](../../../lyren/compiler/dependent/tests/cases.scopes.lyr) with zero arena space: `154`, `156` compare `| x -> f x` with `f` in both orders (`K`); `155`, `157` change head/arg, `158` uses a partial application, `159` uses `x` (all need a fresh key: `E39@94`).

Bytes 160–173 check [the two uses of the new input](../../../lyren/compiler/dependent/trusted.md#function-eta) (even = `K` with nonempty application cache field, odd = `E38@0`): `160–161` `0` on both sides; `162–163` `0` on application only; `164–165` different function; `166–167` binding as application; `168–169` `0` in clause binding alone; `170–171` reuse clause's old variable; `172–173` allocate numeral at new variable's address.

Single-line source checks (no trailing LF; see also [eta.lyr](../../../lyren/.x/tests/evidence/functions/eta.lyr)):
- `let main := | (f : nat -> nat) : (| (x : nat) -> f 0) = f -> refl` gives `E38@61` (`f x` passes). Fault build (`kernel_calls.same_at_input`: `arg = node b 2 0 0 0 0`): first gives `E38@0`, second still passes without making an argument.
- `let main := | (f : nat -> nat -> nat) (n : nat) : f n = (| (x : nat) -> f n n) -> refl` gives `E38@82` (`f n x` passes). Fault build (`second b fn` for `fresh b` when `fn` has tag 10): both give `E38@0`, including with sides swapped.

## Normal form sharing

The kernel memoizes part counts in a cell keyed by `(term, scope, multiplier)`. Without cells, the 40 levels of `shared_counts` in [shared.lyr](shared.lyr) exhaust fuel; collapsing all cells into one slot lets these rows detect any missing key comparison.

Four unexercised parts have no row: skipping terms older than the input (pure optimization), rejecting table slots pointing to freed records (unreachable by rows), taking arguments at any multiplier when call head type is unknown (impossible after earlier checks), and using path ends at an outer dimension whose clause is unseen.

To hunt for sound programs refused by the kernel, compare it against a kernel without the rule on generated programs (including parameterized/indexed sums, type paths, and opaque functions) using the strictest checker-accepted usage per input; program `y`'s parameter came from [erasure.lyr](erasure.lyr) rather than early random draws.
