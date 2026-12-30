# Budget an arena

Measure how much room two boxes need even when the function that takes them never opens either one. Start with four slots, find the smallest budget that works, then track down a storage error that persists however much room you give the program.

## Run the two-box program {#run}

Open [arenas.lyr](https://github.com/lyren-lang/lyren/blob/main/lyren/compiler/examples/next/arenas.lyr) in the full dialect. With the driver from this checkout, run `lyr run --interpret lyren/compiler/examples/next/arenas.lyr` from the repository root. Keep the original for comparison and make your changes in a copy beside it.

```lyren
let env.core.(mem.(alloc, arena, box), num.(u32))

let main :=
  | () ->
    let scratch := arena 4
    with alloc scratch
      let first  := box 1
      let second := box 2
      count first second

let count : box u32 -> box u32 -> u32 :=
  | a b -> 2
```

The [transcript](https://github.com/lyren-lang/lyren/blob/main/lyren/compiler/examples/next/transcript.txt) ends this run with `value 2` and status 0. Circle the last `2` in the source. That literal supplies the answer. Change `box 2` to `box 9` in your copy and predict the result before running it. The answer stays 2 because the body of `count` never reads `a` or `b`. You need a different observation to measure storage.

## Count requests by hand {#slots}

Draw four empty squares for `scratch`. In the [reference evaluator](https://github.com/lyren-lang/lyren/blob/main/lyren/interpret/storage.md), `arena 4` supplies four slots. Each box here owns one slot and a `u32` payload. The 4 is a count of slots. Multiplying the number of boxes by the byte width of a word would answer a different question.

Read `with alloc scratch` as a choice of who supplies storage for the steps below it. Cross off one square for `box 1` and another for `box 2`. Both arguments have to exist before the function can return its constant. Two squares remain. The result is a number, so carrying it out keeps neither box alive.

## Find the first request that fails {#limit}

Restore the original payloads. Change only `arena 4` to `arena 2` and run the copy. Both requests still fit. Reduce the budget to one. The first box takes the only slot and the second request raises `oom` before `count` can return. With zero slots the first request already fails.

Check your prediction against `full_arena` in the [storage cases](https://github.com/lyren-lang/lyren/blob/main/lyren/.x/tests/evaluation/units/storage.lyr). Look for the missing log message `after`. The test catches the failure with `attempt`, so the outer computation can finish. The empty trace tells you that the second allocation never completed. A full arena has no automatic fallback to the heap.

## Reuse the same provider {#reuse}

Suppose you want to process two pairs in succession. Draw a line after the first call when its boxes have been dropped. In this evaluator you can erase zero squares. The payloads are gone, but the arena still counts both requests. A second pair from the same arena brings the total to four.

Follow `spent_slot` in the [same tests](https://github.com/lyren-lang/lyren/blob/main/lyren/.x/tests/evaluation/units/storage.lyr). Two separate `with` expressions reuse one handler with a single slot. Only `first` appears. Leaving a handler restores the previous provider. Entering it again does not renew the budget. Even a copy of the provider shares its slots.

## Diagnose a box that escapes {#lifetime}

Run `lyr check lyren/compiler/examples/next/reject/arenas.lyr`. The [rejected example](https://github.com/lyren-lang/lyren/blob/main/lyren/compiler/examples/next/reject/arenas.lyr) has room for its one request to `scratch`. Read its bindings from bottom to top to see what ends first.

```lyren
let env.core.(mem.(alloc, arena, box, cell), num.(u32))

let main :=
  | () ->
    let kept    := box (u32 0) |> cell
    let scratch := arena 4
    with alloc scratch
      box 1 |> cell.set kept
    u32 1
```

The older cell `kept` survives the younger arena. The write would leave that cell holding a box whose storage has ended. The scope itself gives only `()`, but it performs the write. Even the final `u32 1` cannot undo it. The checker points at `with` on line 9 with N30 and exits with status 1. Compare the [region rules](https://github.com/lyren-lang/lyren/blob/main/lyren/elaborate/regions.md) with the original program, where only the number leaves. To keep a count, finish consuming the boxes inside and save the number.

## Exercise — predict the last log {#exercise}

A payload logs `payload` and then produces 1. Use a fresh zero-slot arena for each trial and catch the failure outside the allocation. Which trial leaves a message, `box` or `box.init`? What changes with one free slot?

For the solution, compare `strict_payload` and `reserved_first` in the [evaluation cases](https://github.com/lyren-lang/lyren/blob/main/lyren/.x/tests/evaluation/units/storage.lyr). Ordinary `box` evaluates the payload first. You see the message even though the subsequent request fails. `box.init` requests the slot first, so failure skips the log. With one free slot either order reaches the log and completes the box. Testing only the successful case would hide the difference.
