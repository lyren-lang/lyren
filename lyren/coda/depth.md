# The bound of a recursion

When a native program has frames, the first request can reserve space for a
cycle whose maximum depth follows from its inputs. This implements a subset
of [chapter 31](../.x/spec/31-cost.md#depth-and-effects). It changes no
source judgments. The analysis in [frame_depth.lyr](frame_depth.lyr) runs
only for whole programs on the first native request. If a cycle cannot be
bounded, the driver can [retry with runtime checks](recursion.md).
Explicit frame allowances, Wasm commands and libraries keep their own rules.

## What shows a bound

- The measure of a function is its first input of type `u32` that an input in braces
  bounds by a numeral, as `n` in `{h @ 0 : n < 8}`. The numeral is at most 1,048,576.
- Each call inside the cycle passes the measure of its caller on as the measure of the
  function it calls: less a numeral, more a numeral, or as it is. The numeral is at most
  65,535. All calls that change the measure go the same way.
- A tail call may pass it on as it is. Another call may do so only into a function all of
  whose calls inside the cycle change it.

The checker has proved the bound of the called function at each call. So no subtraction
wraps, and the measures of the frames that nest never turn back. Each number below the
largest bound of the cycle then has one frame, or two with a call of the last kind.

```lyren
let permute :=
  | (n : u32) (s : mut state_of) {h @ 0 : n < 8} : () / state, diverge -> (
    s.count := s.count + 1;
    match n with
      | m when 1 < m -> (
        permute (m - 1) s;
        turn m (m - 1) s
      )
      | _            -> ()
  )
```

`permute` calls itself with one less, and `turn`, which has the same bound for its first
input, last and with the same number. `turn` calls `permute` with one less and itself last.
Eight frames can nest.

## What it costs

The room of the program has the frames of one function of the cycle with all that it
calls outside, and for each other frame that can nest the largest frame of the cycle.
The fixed reservation must fit in 1 MiB for the component. Each function
charges at least 64 bytes even if no values need storage. The low bit of
the edge word still marks a tail call. The remaining bits can describe
two arguments derived from the measure. Missing evidence for an edge
makes the component ineligible.

## What shows none

- A recursion over data, as the depth of a tree.
- A measure that is a second bounded input, a sum of inputs or a field.
- A call that passes another number than the measure of its caller, or one that a
  `let` of the function computes in any other way than these.
- A function without a measure on the cycle, as a closure or a function that a
  reference names.

A program without any frame keeps the stack of the machine for its recursions, with or
without a proof, and ends with `Out of stack` beyond that. A function with a measure
charges its frame only once the scan of the tree or an earlier function has shown a frame.
If the first frame of a program comes later than a cycle, the cycle has no charge and the
driver can retry as before.

[Suite 75](../../tests/compiler/coda/next/README.md) has programs for each of these in
[depth_programs.txt](../../tests/compiler/coda/next/depth_programs.txt) and in
[program_refusals.txt](../../tests/compiler/coda/next/program_refusals.txt).

For `depth_down`, six 64-byte frames give a room of 384 bytes and the
sum of 1 through 5 is 15. [Suite 75](../../tests/compiler/coda/next/replay.lyr)
also sends `PR` explicitly. It must still reserve the default 8 MiB plus
64 bytes and return 15.
