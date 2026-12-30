# Ownership and memory safety

An array holds two boxes. You lend a slice to a reader and give the array to another function. The order of the last read, the move and the cleanup decides whether the checker accepts the program.

## Names that can use the value {#owner}

An owner can hand a value on. After a move the old name no longer gives access to that value. A loan gives temporary access while responsibility for cleanup stays with the owner. Start with the two versions of `work` in [moved_once](https://github.com/lyren-lang/lyren/blob/main/tests/soundness/ownership/moved_once.lyr) and [moved_twice](https://github.com/lyren-lang/lyren/blob/main/tests/soundness/ownership/moved_twice.lyr).

```lyren
let env.core.num.(u32)

let one := new u32

let shut : one -> u32 :=
  | h -> 1

let work : one -> u32 :=
  | h -> shut h + 1
```

Here `one` wraps a number in an owned value. The signature of `shut` takes that value by move. Even though its body ignores the input, the call consumes it. With `work (one 1)` the expected result is 2. Replacing the final 1 with `shut h` would use the same owner again. The second file requires `rejected ownership`. A checker that simply lacked support for `new` would fail this test.

## Find the last use of the slice {#slice}

In [the array example](https://github.com/lyren-lang/lyren/blob/main/tests/soundness/ownership/array_owner_moved_under_loan.lyr), `peek` takes a `ref (box u32)` and returns the number inside. The function `eat` takes the entire array by value and adds the two numbers. Trace these lines from the body of `main`.

```lyren
let env.core.(mem.(box), num.(u32))

let main :=
  | () ->
    let xs   := [box (u32 1), box 2]
    let part := xs[0..2]
    let n    := eat xs
    n + peek part[0]
```

The range selects both elements. Neither box was copied into `part`. The last line still needs the first box, so the move at `eat xs` conflicts with a live loan. The expected verdict is `rejected ownership`.

In [the accepted twin](https://github.com/lyren-lang/lyren/blob/main/tests/soundness/ownership/array_owner_moved_under_loan_twin.lyr), the last two lines are `let n := peek part[0];` and `n + eat xs`. The number 1 survives independently of the loan. The move can now proceed and the sum is 1 + (1 + 2) = 4. The name `part` is still in scope. Its last use is what changed.

## Follow a loan through a call {#calls}

A loan can matter before the function body even starts. In [outer_reader](https://github.com/lyren-lang/lyren/blob/main/tests/compiler/destruction/cases/outer_reader.lyr), `measure stream (close stream)` first lends the stream to `measure`. Computing the second argument would move that very stream into `close`. The first argument must remain valid until the callee can use it.

[Suite 48](https://github.com/lyren-lang/lyren/blob/main/tests/compiler/destruction/README.md) deliberately runs the evaluator on ownership rejections as a separate check. The [recorded row](https://github.com/lyren-lang/lyren/blob/main/tests/compiler/destruction/rows.txt#L69) puts both `rejected ownership` and the evaluator's `invalid 6` at line 24, column 37. The evaluator stops at the move. It need not wait for a later read to go wrong.

A loan can also survive a return. In [result_kept_in_cell](https://github.com/lyren-lang/lyren/blob/main/tests/soundness/ownership/result_kept_in_cell.lyr), `make h` returns a function that borrows `h`. Passing it to `keep` puts the function in a cell. To reason about the subsequent `shut h`, follow the cell as well as the direct uses of `h`. The checker's [store_between](https://github.com/lyren-lang/lyren/blob/main/lyren/elaborate/stores.lyr#L335-L366) considers even an argument that might carry a loan.

## Check how long the storage lasts {#arena}

An arena supplies storage for other values. In [array_owner_leaves_arena](https://github.com/lyren-lang/lyren/blob/main/tests/soundness/ownership/array_owner_leaves_arena.lyr) only the second box uses the local arena.

```lyren
let env.core.(mem.(alloc, arena, box), num.(u32))

let main :=
  | () ->
    let xs :=
      let r     := arena 3
      let short := with alloc r
        box 2
      [box (u32 1), short]
    peek xs[1]
```

Moving the array out would carry the second box beyond the end of `r`. The array does not own the arena. In [the twin](https://github.com/lyren-lang/lyren/blob/main/tests/soundness/ownership/array_owner_leaves_arena_twin.lyr), the read happens inside the block and only the number 2 leaves. The [region checker](https://github.com/lyren-lang/lyren/blob/main/lyren/elaborate/regions.md) distinguishes this situation from moving a value that itself owns its arena.

Both this escape test and the cell test ask for `refused`. [Suite 70](https://github.com/lyren-lang/lyren/blob/main/tests/soundness/README.md) allows either a rejection or a relevant unsupported feature here. A parse failure, an unknown name or an exhausted limit cannot satisfy that expectation. A refusal alone leaves open which rule would protect the program once the feature is supported.

## Account for cleanup on each exit {#cleanup}

Imagine a record containing a file handle and a buffer. Under the [partial move rules](https://github.com/lyren-lang/lyren/blob/main/lyren/.x/spec/26-destruction.md), if the destructor needs the handle and the module permits taking the buffer, the caller can receive the buffer. The remaining record must still close the handle once. Dropping both original fields would also destroy the caller's buffer. Skipping cleanup for the whole record would leave the handle open.

For supported tuples and records the [generator](https://github.com/lyren-lang/lyren/blob/main/lyren/generate/owners.md) keeps one cleanup entry for the intact value. Its [drop helper](https://github.com/lyren-lang/lyren/blob/main/lyren/generate/owners.lyr#L134-L146) visits later parts first. When a pattern splits a value, the bound names take responsibility for their parts and unnamed parts still have cleanup entries. A guard only borrows, so a failed guard leaves the value available for the next arm.

These are separate kinds of evidence. The [destruction rows](https://github.com/lyren-lang/lyren/blob/main/tests/compiler/destruction/rows.txt#L26) record the order `file_stream,byte_buffer,file_handle` for `destruction_reserve`. The [list of cases without native runs](https://github.com/lyren-lang/lyren/blob/main/tests/compiler/soundness/evaluated.txt) includes `destruction_partial.lyr`. An evaluator trace by itself cannot establish the order in machine code.

## Where the guarantee ends {#limits}

The [runtime proof obligation](https://github.com/lyren-lang/lyren/blob/main/lyren/.x/spec/12-kernel.md#soundness-obligations) starts with well-typed code, a valid store and the outstanding linear obligations. Every step must preserve types, live permissions and responsibility for cleanup. A run may return, perform an admitted effect, suspend according to its protocol or diverge where allowed. A safe access getting stuck would violate that goal.

Even an address inside a buffer needs a [live origin and permission](https://github.com/lyren-lang/lyren/blob/main/lyren/.x/spec/23-provenance.md). For concurrent code the [memory model](https://github.com/lyren-lang/lyren/blob/main/lyren/.x/spec/22-memory.md) also counts ending a lifetime and reusing storage as conflicting with overlapping accesses. Seeing one thread finish first on a clock gives no synchronization edge. Excluding races requires explicit scheduler and foreign-code assumptions.

The examples exercise particular paths. The [dependent kernel](https://github.com/lyren-lang/lyren/blob/main/lyren/compiler/dependent/trusted.md#what-the-kernel-cannot-see) compares usages in types and relies on its elaborator to count uses in bodies. Its verdict supplies no general proof of the next-dialect ownership checker or of generated cleanup.

## Exercise — put a new value in a moved place {#exercise}

In [this pair of moves](https://github.com/lyren-lang/lyren/blob/main/tests/soundness/ownership/array_owner_slot_dropped_twice.lyr), the array starts with two empty options. Slot 1 receives `some (box 4)`. After `let ys := xs;`, can you bind `let zs := xs;`? What if you instead assign `xs := [none, some (box 5)];` and add the numbers in slot 1 of `ys` and `xs`?

The second move is rejected. The first move transferred the whole array, including the box added after initialization. The assignment supplies a fresh array to the old place. Now `ys` owns the 4 and `xs` owns the 5, giving [the expected 9](https://github.com/lyren-lang/lyren/blob/main/tests/soundness/ownership/array_owner_slot_dropped_twice_twin.lyr). To see how a compiler can lose a valid fact when storage changes, continue to [Compiler correctness](/learn/soundness-code/).
