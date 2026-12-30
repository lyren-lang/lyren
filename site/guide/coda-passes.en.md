# Coda optimization

Coda can remove a comparison without reversing a branch. Follow `fold` and `dead` through one function, then see when `loads` can reuse a byte from memory.

## Read the original branch {#branch}

A pass examines a module and rewrites parts of it. Start with `@is_zero` in [turned.coda](https://github.com/lyren-lang/lyren/blob/main/tests/compiler/coda/graph/modules/turned.coda). In [Coda IR](/learn/coda/), `%` names a value and `^` names a block.

```text
  @is_zero(%0: i32) → i32 {
  ^0:
    %1 := %0 = 0:i32
    ? %1 { 0 ↦ ^1(%0), _ ↦ ^2 }
  ^1(%2: i32):
    %3 := %2 + %2
    ← %3
  ^2:
    ← 7:i32
  }
```

The argument is `%0`. The comparison with the literal `0:i32` produces `%1`. The branch tests **the comparison result**.

- For input 9, `%1` is 0 (false). The case `0 ↦ ^1(%0)` passes 9 to block `^1` as `%2`. Doubling it gives 18.
- For input 0, `%1` is 1 (true). The default case `_ ↦ ^2` returns 7.

## Let the switch do the comparison {#fold}

The `fold` pass recognizes a [shorter test](https://github.com/lyren-lang/lyren/blob/main/coda/graph/shorter.md). It can branch directly on `%0` if it swaps the two destinations. Then `dead` removes the unused comparison and its zero constant. Here is the result in [turned_less.coda](https://github.com/lyren-lang/lyren/blob/main/tests/compiler/coda/graph/modules/turned_less.coda).

```text
  @is_zero(%0: i32) → i32 {
  ^0:
    ? %0 { 0 ↦ ^1, _ ↦ ^2(%0) }
  ^1:
    ← 7:i32
  ^2(%1: i32):
    %2 := %1 + %1
    ← %2
  }
```

The blocks have been renumbered. Follow what they do. Zero now goes to `^1`, which returns 7. Every other input goes to `^2`, which doubles it. If you only replaced `? %1` with `? %0` in the original, the edges would still type-check, but 9 would give 7 and 0 would give 0.

## Ask for a report and a module {#report}

Follow [Try it](https://github.com/lyren-lang/lyren/blob/main/coda/README.md#try-it) for Linux x86-64 or Apple silicon. Stay in Bash at the repository root with `P` set to the directory of tools. Assemble the Wire v2 text (`.coda`) once, then give the binary module (`.cw`) to both requests. The pass order comes from `turned` and `turned_counted` in [passes.txt](https://github.com/lyren-lang/lyren/blob/main/tests/compiler/coda/graph/passes.txt).

```text
M=tests/compiler/coda/graph/modules
D=$(mktemp -d .work/passes.XXXXXXXX)
"$P/coda_asm" < "$M/turned.coda" > "$D/turned.cw"
"$P/verify" < "$D/turned.cw"
{ echo 'report fold dead fold dead'; cat "$D/turned.cw"; } | "$P/optimize"
{ echo 'write fold dead fold dead'; cat "$D/turned.cw"; } |
  "$P/optimize" > "$D/turned_less.cw"
"$P/verify" < "$D/turned_less.cw"
"$P/coda_dis" < "$D/turned_less.cw" | cmp - "$M/turned_less.coda"
```

Look for `fold is_zero 1` and `dead is_zero 2` in the report. One branch changed and two values disappeared. The last line, `cells 492 436`, counts two-byte cells in the whole graph before and after the passes. Measuring execution speed takes a separate test.

`write` saves a new binary module. Both verifier runs and the comparison of the disassembly with `turned_less.coda` succeed silently. If assembly fails, read the diagnostic in the redirected file before trying again. If a change is missing, look for `refused` in the report. The [optimizer](https://github.com/lyren-lang/lyren/blob/main/coda/graph/optimize_main.lyr) keeps the previous function when a rewrite fails verification.

## Compare both paths {#compare}

In the same shell, run each input on the original module and the output of `write`. The interpreter reads one request line followed by the binary module. The report contains only text.

```text
for x in 9 0; do
  for module in turned turned_less; do
    { echo "200 is_zero $x"; cat "$D/$module.cw"; } | "$P/evaluate"
  done
done
```

Expect `return 18` twice, then `return 7` twice, as in [runs.txt](https://github.com/lyren-lang/lyren/blob/main/tests/compiler/coda/graph/runs.txt). These inputs catch reversed edges. To see why the rewrite works for all words, split them into zero and every other word. In each group the two versions perform the same operation on the same input.

## Find a second use {#uses}

Compare `@one_if_zero` in the same two files. Its rewritten branch is `? %0 { 0 ↦ ^2(%1), _ ↦ ^1 }`. For input zero, `^2(%1)` passes the comparison result to block `^2`. The block receives it as `%3` and returns it, so the caller gets 1.

The comparison has lost its role in choosing a destination, but it still supplies a result. This explains why the report has `fold one_if_zero 1` and no corresponding line for `dead`. Running the same passes again leaves that use intact.

## Follow a byte through memory {#loads}

Open [loads.coda](https://github.com/lyren-lang/lyren/blob/main/tests/compiler/coda/graph/modules/loads.coda) and [loads_after.coda](https://github.com/lyren-lang/lyren/blob/main/tests/compiler/coda/graph/modules/loads_after.coda). In `@forward_byte`, a store puts 65 at the given address. Two loads read it, with a `write` between them. That action sends a byte to output and leaves memory alone. The [loads pass](https://github.com/lyren-lang/lyren/blob/main/coda/graph/loads.lyr) can reuse 65 twice. At address 0 the function prints `A` and returns 130.

Now read `@trunc_byte`. The store takes 300, but only its low byte reaches memory. The first load gives 44 because 300 minus 256 is 44. Reusing 300 twice would give 600. The pass keeps the first load and uses its result twice in `%2 := %1 + %1`, giving 88.

```text
"$P/coda_asm" < "$M/loads.coda" > "$D/loads.cw"
{ echo 'report loads'; cat "$D/loads.cw"; } | "$P/optimize"
{ echo 'write loads'; cat "$D/loads.cw"; } | "$P/optimize" > "$D/loads_after.cw"
"$P/coda_dis" < "$D/loads_after.cw" | cmp - "$M/loads_after.coda"
for module in loads loads_after; do
  { echo '100 forward_byte 0'; cat "$D/$module.cw"; } | "$P/evaluate"
  { echo '100 trunc_byte 0'; cat "$D/$module.cw"; } | "$P/evaluate"
done
```

Look for `loads forward_byte 2` and `loads trunc_byte 1`. This pass tracks matching addresses and widths within one block, and into any successor block reachable only from it. A call can change memory, so the pass discards what it knew before the call.

## Exercise — remove an unused load {#exercise}

The same module reserves one page of 65,536 bytes. Its function `@unused_oob` takes an address, reads four bytes and returns the constant 7. Could `dead` safely drop the read? Try addresses 0 and 65536, then find the last address at which the read fits.

```text
  @unused_oob(%0: i32) → i32 {
  ^0:
    %1 := ld32 [%0]
    ← 7:i32
  }
```

```text
for address in 0 65536; do
  { echo "100 unused_oob $address"; cat "$D/loads.cw"; } | "$P/evaluate"
done
```

## Solution — preserve the trap {#solution}

Address 0 gives `return 7`. At 65536 the first byte already lies outside the page, so the result is `trap`. Removing the read would let that call return 7. The [action tests](https://github.com/lyren-lang/lyren/blob/main/tests/compiler/coda/graph/actions.txt) check both outcomes.

The last valid start is 65532. It spans bytes 65532 through 65535. Starting just one byte later puts the fourth byte outside the page. Under the [execution rules](https://github.com/lyren-lang/lyren/blob/main/coda/.x/spec/semantics.md), even an instruction whose result nobody reads can end the run. That is why counting uses alone cannot decide which instructions to delete.
