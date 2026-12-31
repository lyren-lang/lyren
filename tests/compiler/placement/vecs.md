# Programs of vecs

The [value programs](values.md) of what the generator's guide says about
[vecs](../../../lyren/generate/vecs.md), and what the checker and the evaluator
say of them. The expected events and values come from the rules of
[collection storage](../../../lyren/.x/spec/43-operations.md#collection-storage).

| Program | Shows | Observed |
| --- | --- | --- |
| vec_ambient | Two calls evaluate the unit argument once each. Growth and release use the provider selected at construction, including the heap. | `r+[1]`, `r+[2]`, `r-[1]`, `r-[2]`, `heap+[1]`, `heap-[1]` |
| vec_words | Two calls push two words each through a loan, which grows it to 1, 2 and 4, a write reads another element and a fifth push gives the capacity 8. | `r+[8]`, `r-[4]`, `log 5 of 8, 9`, `value 250263001` |
| vec_filled | Octets, halves, words and records of three words, each in an arena of 3 slots, so the third push asks for 4 and gives its value back. | `o![4]`, `h![4]`, `w![4]`, `t![4]`, `value ((202, 2, 200, 201), (60002, 2, 60000, 60001), (4000000002, 2, 4000000000, 4000000001), (9, 2, 3, 6))` |
| vec_appended | Slices of octet pairs and of records behind a buffer, which grows to what they need or to twice the slots. The third part finds no room, and the vec keeps what it has. | `r+[2]`, `r+[4]`, `r+[8]`, `q![8]`, `value ((60000, 5, 60000, 6), (0, 0, 1), pair (key 4294967299, last false), true)` |
| vec_truncated | Boxes and records with texts behind the first go, the last one first, and their slots serve the next push. A length behind the last changes nothing. | `heap-9`, `heap-8`, `heap+4`, `q![4]`, `value ((3, 1), 4, 2, (2, 4, 2), 0)` |
| vec_turned | Records of six words trade places over and over, where the shorter part fits into the space of the runtime and where it does not, and each place says how many are wrong. The last turn goes past the end and changes nothing, so 55 records are not where it would put them. | `r+[64]`, `value ((0, 0, 0), (0, 0, 0), 0, 55, true)` |
| vec_poured | A vec with three slots takes none of two trees more than it has room for, then one of them, which goes to the front. Each tree is dropped once, by the vec that has it. | `q![3]`, `q+[2]`, `s-4`, `s-1`, `s-N`, `value (false, true, 1, 1)` |
| vec_wide | Records of six words move when the buffer grows, the third push gives its record back, and a write replaces the first one. | `r![4]`, `value ((4294967299, "w", some 4), 3)` |
| vec_owned | A write drops the old leaf, a refused push drops the new one, and the end drops the rest from the last to the first. The elements come from another arena than the buffer. | `s-1`, `r![4]`, `s-5`, `s-N`, `s-3`, `s-2`, `s-4`, `r-[2]` |
| vec_moves | Vecs of cells as results, inputs, arms and values without a name, each dropped once. | each `r+[2]` has its `r-[2]`, `value 222` |
| vec_failure | An index past the end fails in a call that owns one vec and borrows another. The owned one goes, the borrowed one keeps its push. | `heap-2`, `heap-1`, `r-[2]`, `value (err bounds, 5, 6)` |
| vec_empty | A record of `()` and `fin 1` and a sum of one constructor take no slots, and an `option ()` does. | `value (0, 2, 4294967295, some (), true)` |
| vec_marks | A sum of three constructors, each with `()`, takes a slot for its tag. | `value (some (green ()), green (), blue (), 4)` |
| vec_sole | An element that has one value takes no slot, and a read and a pop give that value with its tags. | `value (((), err 0, ok 0), some ((), err 0, ok 0), none)` |
| vec_index | Indexes of 64 bits and with a sign, past the end and before the start. | `value (ok 8, err bounds, err bounds, ok 7, err bounds)` |
| vec_picked | `attempt bounds` and `attempt zero_divisor` around a call that may fail with either. | `value (ok (err bounds), err zero_divisor, err bounds, ok (err zero_divisor))` |
| vec_loop | 2,000 pushes in a loop. | `value 2001000` |
| vec_cells | Two vecs of 600 cells, each written 600 times. | `r-[1024]`, `value 1200` |
| vec_popped | A pop of records of four words and of an element that is `none` itself. A push takes the free slot again. | `value (some (entry (key 4294967299, name "c")), 1, some none, none)` |
| vec_region_deep | A chain of 30 functions that name the region of their vec, past the 24 of [limit 10](../../../lyren/generate/limits.md), called for two arenas. | `low+[4]`, `high+[4]`, `high-[4]`, `low-[4]`, `value (1, 2, 6)` |
| vec_rows | 300 turns push, refuse, lend, write, exchange, view and pop records of two texts and a word, which lie in the buffer. Three vecs of 100 of them come and go. A machine has 256 texts. | `r![4]` for each refused push, then `value (5615242, 2528680452, 4, 300)`, in parts |
| vec_dropped | 2,200 cells and a box that a discarded pop drops at once, and pops of an empty vec. | `heap-2`, `log popped`, `heap-1`, `value 10` |
| vec_kept | A local for the box that a pop gives, which finds none. | `value 0` |
| vec_viewed | The lengths of views of an empty vec, before and after a push, and of pairs. The replay has no answers of the checker, so RUN.STORE.056 to 060 read elements. | `value (0, 2, 3, 1)` |
| vec_seen | A view of boxes. | `heap+4`, `r+[1]`, `heap-4`, `r-[1]`, `heap 1`, `value 1` |
| vec_slice_array_row | Count a view of a row containing a box and an array. The box drops once. | `heap+1`, `r+[1]`, `heap-1`, `r-[1]`, `heap 1`, `value 1` |
| vec_slice_boxed_heap | Heap-style sift/swap over `mut (slice ...)` for inline two-word `(u32, box u32)` and `option (box u32)`. | `heap 0`, `value (10, 1, 0, 9, 4)`, in parts |
| vec_slice_boxed_opt | Inline two-word `option (box u32)` through push (including OOM), pop, swap_remove, truncate, `vec.view`, `mut xs[a..b]`, writes, `mem.swap`, `mem.replace`, `ref`/`mut` calls, and `slice.get`. | `heap 0`, `value (0, 10, 0, 30, 0, 0, 30, 0, 0, 30, 40, 6, 7)`, in parts |
| vec_slice_boxed_opt_small | Small-vec inline buffer (1 element, 8 bytes) of `option (box u32)` sliced, swapped, replaced, grown to 2 and 4, popped, and truncated. | `heap 0`, `value (1, 1, 2, 9, 4, 1)`, in parts |
| vec_slice_boxed_pair | Inline two-word `boxed_pair` tuples `(u32, box u32)` and records `(n : u32, b : box u32)`, plus vec-only `has_block` row `(box u32, u32)`. | `heap 0`, `value (11, 22, 33, 44, 44, 56, 134, 72, 88, 24)`, in parts |
| vec_slice_closure | A closure capturing a slice created while an unrelated local arena is open and a box from outer `r`. | `r+5`, `r-5`, `heap 0`, `value 8` |
| vec_slice_conflict | A view of `option (box u32)`, now stored inline as two words in vecs to match arrays. | `heap+4`, `r+[1]`, `heap-4`, `r-[1]`, `heap 1`, `value 1` |
| vec_slice_conflict_fin | Count a view before and after two pushes of `fin 1` elements, which take no storage. | `heap 0`, `value (0, 2)` |
| vec_slice_conflict_flat | Count a view of `(u8, array u32 3)`. | `heap 0`, `value 0` |
| vec_slice_conflict_get | Read both tags of `result string u32`, count index evaluations, pipe a view to an out-of-bounds lookup, then pop the last result. | `heap 0`, `value (2, 7, 1, 1, 7)`, in parts |
| vec_slice_conflict_result | Count a view of `result string u32` after a push. | `r+[1]`, `r-[1]`, `heap 0`, `value 1` |
| vec_slice_conflict_size | General `len` counts a view through a loan before and after each push. | `r+[1]`, `r+[2]`, `r-[1]`, `r-[2]`, `heap 0`, `value (0, 1, 2)` |
| vec_slice_conflict_texts | Count a view of a record with nine `string` fields. | `heap 0`, `value 0` |
| vec_slice_drop | Drop order and RHS `oom` failure atomicity on `s[i] := e`, plus `mem.replace` (shell drop only) and `s[i] := e` (`end_row`) on a `has_block` row. | `log rhs runs`, `r+20`, `r-10`, `small!100`, `r-40`, `r-30`, `r-50`, `heap 0`, `value (1, 20, 8, 30, 59)`, in parts |
| vec_slice_escape | Writing a box from an inner local arena through a `mut` slice whose owner outlives it. | rejected region at `s` |
| vec_slice_escape_assigned_input | Writing an inner local-arena box through a slice of an assigned `mut` input vec (`emit_records` / `read_records`). | rejected region at `s` |
| vec_slice_escape_assigned_local | Writing an inner local-arena box through a slice of an assigned local vec (`read_records`). | rejected region at `s` |
| vec_slice_escape_box_pattern | Writing an inner local-arena box through a slice of a `mut` vec bound by a `box` pattern (`lend_word`). | rejected region at `s` |
| vec_slice_escape_call | Writing an inner local-arena box through a slice returned by a call. | rejected region at `s` |
| vec_slice_escape_call_join | A callee returning either of two `mut` slice parameters propagates `region_shared`, rejecting a local-arena write through the returned slice. | rejected region at `s` |
| vec_slice_escape_elem_field | Writing an inner local-arena box through a slice of a vec field read out of a slice (`read_item_part`). | rejected region at `s` |
| vec_slice_escape_elem_vec | Writing an inner local-arena box through a slice of a vec element read out of a slice (`lower_element`). | rejected region at `s` |
| vec_slice_escape_input_box | Writing a box parameter from a different input provider into a `mut` slice parameter. | rejected region at `s` |
| vec_slice_escape_input_swap | Swapping between two different `mut` slice parameters with distinct input provider bits. | rejected region at `mem.swap` |
| vec_slice_escape_input_vec | Writing an inner local-arena box through a slice of an input vec even when the arena opens before the slice. | rejected region at `s` |
| vec_slice_escape_loan_call | Writing an inner local-arena box through a slice of a `mut` vec loan returned by a call. | rejected region at `s` |
| vec_slice_escape_loan_join | A call returning a `mut` vec loan chosen from two different-region parameters does not carry `inner`'s provider bit, rejecting a local-arena write through a slice of it. | rejected region at `s` |
| vec_slice_escape_loan_match | Writing an inner local-arena box through a slice of a `mut` vec loan landed from a `match`. | rejected region at `s` |
| vec_slice_escape_loan_part | Writing an inner local-arena box through a slice of a `mut` vec loan returned from a continuation part. | rejected region at `s` |
| vec_slice_escape_match | Writing an inner local-arena box through a slice landed from a `match`. | rejected region at `s` |
| vec_slice_escape_match_join | Joining slices from different regions sets `region_shared`, rejecting a local-arena write through the joined slice. | rejected region at `s` |
| vec_slice_escape_opt_box | Writing `option (box u32)` from an inner local arena through a `mut` slice. | rejected region at `s` |
| vec_slice_escape_opt_box_replace | `mem.replace` with `option (box u32)` from an inner local arena through a `mut` slice. | rejected region at `mem.replace` |
| vec_slice_escape_opt_box_swap | `mem.swap` with `option (box u32)` from an inner local arena through a `mut` slice. | rejected region at `mem.swap` |
| vec_slice_escape_owner_array | Writing a local-arena box through a slice of an array created after that arena when the arena is not in the array's `region_of`. | rejected region at `s` |
| vec_slice_escape_owner_replace | `mem.replace` through a slice with a local-arena box not in the vec's `region_of`. | rejected region at `mem.replace` |
| vec_slice_escape_owner_return | Returning a vec after writing a local-arena box not in the vec's `region_of` through a slice. | rejected region at `s` |
| vec_slice_escape_owner_row | Writing a `(u32, u32, box u32)` row holding a local-arena box not in the vec's `region_of` through a slice. | rejected region at `s` |
| vec_slice_escape_owner_scope | Writing a local-arena box through a slice of a vec created in a global arena after that local arena, then returning the vec from the local arena's scope. | rejected region at `s` |
| vec_slice_escape_owner_swap | `mem.swap` through a slice with a local-arena box not in the vec's `region_of`. | rejected region at `mem.swap` |
| vec_slice_escape_pair_box | Writing `(u32, box u32)` from an inner local arena through a `mut` slice. | rejected region at `s` |
| vec_slice_escape_pair_box_replace | `mem.replace` with `(u32, box u32)` from an inner local arena through a `mut` slice. | rejected region at `mem.replace` |
| vec_slice_escape_pair_box_swap | `mem.swap` with `(u32, box u32)` from an inner local arena through a `mut` slice. | rejected region at `mem.swap` |
| vec_slice_escape_param | Writing an inner local-arena box through a slice of a later input vec parameter after an earlier function opened a local arena. | rejected region at `s` |
| vec_slice_escape_part | Writing an inner local-arena box through a slice returned from a continuation part. | rejected region at `s` |
| vec_slice_escape_replace | `mem.replace` with a box from an inner local arena through a `mut` slice. | rejected region at `mem.replace` |
| vec_slice_escape_replace_row | `mem.replace` with a `has_block` row from an inner local arena through a `mut` slice. | rejected region at `mem.replace` |
| vec_slice_escape_scoped | Writing an inner local-arena box through a slice of an outer local vec even when the arena opens before the slice. | rejected region at `s` |
| vec_slice_escape_swap | `mem.swap` with a local box from an inner local arena through a `mut` slice. | rejected region at `mem.swap` |
| vec_slice_escape_swap_row | `mem.swap` with a local `has_block` row from an inner local arena through a `mut` slice. | rejected region at `mem.swap` |
| vec_slice_escape_vec_match | Writing an inner local-arena box through a slice of a vec field matched out of `vs[0]` (`index_vec`). | rejected region at `s` |
| vec_slice_flat_array | Plain-array `mut (slice flat)` over `array flat 2`: indexing, range, element write, and whole-array field write. | `heap 0`, `value (40, 70, 3, 4)` |
| vec_slice_lookup_array | Read a box and an array through `slice.get`, then read both from the vec. | `heap+5`, `r+[1]`, `heap-5`, `r-[1]`, `heap 1`, `value (8, 2, 5)` |
| vec_slice_lookup_fin | Look up a `fin 1` before the push, at index zero and past the end. | `heap 0`, `value (0, 9, 0)` |
| vec_slice_lookup_flat | Read the tag and both ends of the array in the second tuple. | `heap 0`, `value (5, 6, 8)` |
| vec_slice_lookup_texts | Borrow the first and last of nine string fields in separate lookups. | `heap 0`, `value (2, 4)` |
| vec_slice_match_never | A match with a `fail` arm and one slice-returning arm under an explicit return type stays unshared, allowing writes from the caller's local arena `q`. | `heap 0`, `value 9` |
| vec_slice_match_same | Joining slices from the same local arena keeps its region unshared, allowing writes from that arena. | `heap 0`, `value 9` |
| vec_slice_match_typed | A match returning the same slice parameter under an explicit return type stays unshared, allowing writes from the caller's local arena `q`. | `heap 0`, `value 9` |
| vec_slice_nested_ok | Valid nested slices over local containers created after arena `r` keep `r`'s bit in `region_of` through `lower_element`, `read_item_part`, and `index_vec`. | `heap 0`, `value 55`, in parts |
| vec_slice_opt_box_row | Vec-only `has_block` row containing `option (box u32)` through `vec.view`, reads, `mem.swap`, `mem.replace`, and write. | `heap 0`, `value (2, 33, 44)`, in parts |
| vec_slice_owned | `slice` and `mut (slice a)` over `box u32`, `vec u32`, `cell u32`, owned sum `in_slot`, `(u32, u32, box u32)`, and `option (entry u32 (box u32))`, including empty slices, self-swap, mixed slice/local swap, `mem.replace`, `f s[i]`, `slice.get`, and generic `swap_any`. | `heap 1`, `value (67, 5, 28, 20, 308, 20)`, in parts |
| vec_slice_param_swap | Swapping two elements of the same `mut (slice (box u32))` parameter (`heap.lyr`'s pattern). | `heap 0`, `value 73` |
| vec_slice_parts | Valid write through a slice of an older local-arena vec across continuation parts (`region_of` saved/restored/moved). | `a+10`, `a+[1]`, `a+43`, `a-10`, `a-43`, `a-[1]`, `heap 0`, `value 43`, in parts |
| vec_slice_sibling | Writing boxes from top-level arenas or from local arenas already in the owner's `region_of` into `array (option (box u32))`, `array (box u32)`, and `vec (box u32)` slices. | `heap 0`, `value (1, 9, 5)`, in parts |
| vec_slice_small | 1, 2, and 3 `box u32` elements sliced, swapped, replaced, and grown to 4 (placement replay uses a separate block per buffer; program mode uses the inline 12-byte buffer). | `heap 0`, `value (1, 2, 1, 25, 29)`, in parts |
| vec_given | A match reads the push of an owned element. | `heap-1 r-[1]`, then `value 0` |
| vec_letters | Generic functions make, take, fill, shorten and measure a `vec a`, at a `u64`, a pair and a box. | `r-[4]`, `r-[2]`, `heap-4`, `heap-3`, `r-[2]`, `value ((some 4294967299, 3, 31), 2)` |
| vec_guessed | Without the answers of the checker the literal is a `string`, and the vec holds `str`. | unsupported instance at `xs` |
| vec_counted | The general `len` of a vec that its argument makes, which goes behind the count, and of one that a local keeps. | `r-[1]`, `r-[2]` for the first before the second begins, `value (2, 2, 6, 0, 3)` |
| vec_field | A record with a vec, which goes with it. | `value 1` |
| vec_fields | Pushes and pops of `h.xs` of a `mut` input and of `p.inner.xs` of a local, where nothing writes a place. | `heap-6` for the box of the pop, at the end `r-[1] heap-5 r-[2]`, then `value (1, 2, some 7)` |
| vec_told | Vecs whose type only a call tells, where the input is a place: the callee fills it again, hands it to one that does, or calls a function value. | `heap-5 r-[1]` before `heap+6`, then `value (1, some 8, some 3)` |
| vec_told_ahead | The argument before such a vec tells its elements: a value, a function and a clause. The unit replaces a value through a place, so the inputs are places. | the buffers grow as the pushes ask, then `value (1, 2, some (some 6), some 7, none)` |
| vec_steps | Functions as elements. The buffer moves two of them, a refused push gives one back and a pop another. | `r![4]`, then `value (42, ok 20, 35, 1)` |
| vec_parts | `xs[i].b := e;` drops the old box once the new one stands there, `f xs[0].b` lends the box alone, and two elements are lent to one call, which swaps their boxes. | `heap+7`, `heap-4`, `heap+9`, `heap-2`, `value (4, 7, 9)` |
| vec_parts_failing | A callee writes the box of the element that it got and fails after that. The element has the new box, which goes with the vec. | `heap+9`, `heap-2`, `heap-9`, `fail bounds` |
| vec_lent_paused | A function pauses after it has written half of the element that it got. A push within it grows a vec in the element. | `value (50, 550, (1, 2))` |
| vec_arrays | Calls take the arrays of two elements, and one fails after its write. Such an array is written, also with a value that fails, exchanged with another one and with a local, and replaced, also in a vec in a field and in a record of the element. | each `r+` has its `r-`, `heap 0` and `value ((1303, 740, err "nine", ok 40), (2008, 709, 406, err "zero"), (204, 507, 1), (204, 303, 0))` |
| vec_arrays_reused | The old array of an exchange and copies of an element and of its array are read after later pushes have taken the memory that the writes gave back. | `heap 0` and `value ((10203, 20304, 10203, 20304), 50907, 80808, 707172)` |
| vec_array_lent | Calls take an element and a row of an array in an element and a record of an inner array, and one fails after its write. Such parts are replaced and exchanged, also behind a vec in a field, with an index that changes a number and with one past the end. Later pushes take the freed memory, and a `ref` input reads the vec. | each `r+` has its `r-`, `heap 10` and `value (((15, 8, 13, 6), err bounds, 1, (3, 9, 40594)), ((7, 70809, 5, 40508), 40506, 70809, 12122))` |
| vec_sum_lent | Calls write into a sum in a slot that an element is or has in a field, also two at once, behind a loan of the vec and in a clause. No function of the unit fills an input anew. | Six boxes, each once, then `value ((3, 221, 101), (20, 12, 13), 101, 221, (8, 9))` |
| vec_sum_failed | The second argument of such a call fails. | `heap+1 ar+[1] full!8 heap-1 ar-[1]`, then `fail oom` |
| vec_array_elements | Arrays are the elements. A push copies one of the vec, one without room gives its array back, and an exchange, a write and a pop each leave one owner. A box without room ends a call whose vec has three arrays. | `q![4]`, `z!5`, each `r+` and `q+` has its `r-` and `q-`, `heap 0` and `value (9, 1, 2, 1, 1)` |
| vec_array_named | A named array holds two vecs through repeated reads. | Both buffers drop once, then `value (1, 2, 1)` |
| vec_array_owned | A vec grows with two rows of boxes. Another vec refuses a row. | `s![1]`, `heap-6` to `heap-1`, `r-[2]`, then `value (2, 0)` |
| vec_array_parts | An element of an array in an element is written, also with a value that fails, and a row, also behind a vec in a field and beside an owner. The right sides push to another vec, and later pushes take the freed memory. Indices that change a number run once, before the right side reads it. | each `r+` has its `r-`, `heap 7` and `value (((20304, 10208, 70605), (1278, 9845, 5678)), (63, 10203, 422004), (7, 1234, 2371))` |
| vec_copied | Elements with arrays copy into locals, arguments, a result, an arm, an option and another element, also from a field, a tuple and an option. Later writes, an exchange, a pop and pushes do not reach the copies. | each `r+` has its `r-`, `heap 0` and `value ((204, 207, 507, 507, 507), (204, 103, 204, 807), (204, 207, 1), (2, 5))` |
| vec_copied_clause | A clause copies such an element and writes it after that, and another one gives a copy. The evaluator has no such capture yet, so the value comes from the rules. | `heap 0` and `value (205, 103, 107, 207)` |
| vec_copied_sum | An element that is a sum with an array is read by value. A later write of the element does not reach the copy. | `heap 0` and `value (1, 0)` |
| vec_index_once | An index that changes a number runs once in reads of an array in an element, in loans, writes and exchanges, also behind a field. One that fails has run once, and nothing is written. | each `r+` has its `r-` and `value ((15, 5, 94, 406, 6), (15, 8, 11), (7, 7), 15, (3, 6, 6))` |
| vec_named_exits | A pattern names the array of an element that owns a box, too. The copy goes once when a guard fails, when the arm or the sequence fails and when a chain of calls ends with a failure. | `heap 4` and `value (1, 2, (60, 7), (60, 7), 810)` |
| vec_named_many | 4,000 rounds copy an array for a name of a let and one of an arm. | `heap 0` and `value (8001, 1)` |
| vec_part_late | A failure of `e` in `xs[0].b := e;` leaves the old box. | `log e runs` twice, `heap-2`, `fail bounds` |
| vec_part_past | The index of `xs[i].n := e;` is past the end, so `e` never runs. | `heap-2`, `fail bounds`, no log |
| vec_inner | Vecs in a vec grow, lend two of them to one call, take a write from one another, and go whole in a write, an exchange, a replacement and a pop. The end drops the last one first. | each `r+` has its `r-`, `heap 0` and `value ((10, 27, 8, 9), 20, 2, 1, 1, 4)` |
| vec_inner_parts | A record beside a text and a box, an option and a sum bring a vec into a vec. A write in the element replaces the inner one, a pattern reads it and a truncate drops it with its neighbors. | `heap-6 r-[1]` before `log options`, `heap 2`, `value ((2, 1), (7, 1), (1, 12))` |
| vec_inner_letters | Generic functions put a vec behind others, make an empty one in place, change each one through a function value and choose between loans of two. Another argument tells what an empty vec holds. An option lends one or tells that there is none. The last vec has three levels. | `heap 0`, `value ((5, 2, 1, 9), (2, 77), 2, 1, (2, 1, 1, 6))` |
| vec_grouped | A partially applied replacement holds an empty vec. The slot supplied next gives it its element type. The old vec has one element and the new one has none. | `s-[1]` before `r-[1]`, `heap 0`, `value (1, 0)` |
| vec_later_row | The first row is empty. A push of a second row tells the type of the element read after replacement. | `s-[1]` before `r-[2]`, `heap 0`, `value (13, 0)` |
| vec_empty_rows | All rows are empty. A typed replacement supplies the element type in a direct call and in both argument orders of a partial application. Each index runs once. | `t-[1]` before `s-[1]` before `r-[1]`, `heap 0`, `value (3, 0, 0, 0, 0, 0, 0)` |
| vec_partial_rows | The third input tells what the second holds, both with an explicit type in `((put {b := u32} 2) rows[i]) empty` and when a local names `put ()`. Each index runs once. Both new rows pop empty and the first old row grows in its own arena. | `t-[1]` before `s-[1]` before `r-[1]`, `heap 0`, `value (2, none, some 7, 0, none)` |
| vec_saved_rows | A saved function holds a row when its next argument tells the element type. That argument shadows the outer vec. A final unit input remains. The index runs once at the binding. | `s-[1]` before `r-[1]`, `heap 0`, `value (1, 1, none, some 7)` |
| vec_block_rows | Two blocks return partial applications, one directly and one through a local that shadows the function. Later arguments supply the row types. Each index runs once. | `t-[1]` before `s-[1]` before `r-[1]`, `heap 0`, `value (1, 2, none, some 7, 0, none)` |
| vec_inner_failure | A push without room gives the inner vec back, whose match drops it. A call fails after it changed one element and before it makes another one. | `q![4] r-[1]`, `r+[4] r-[2] r+[1] r-[1]` before `log ends`, `value (1, false, true, 2, 3, 9)` |
| box_wide | Boxes of a `u64`, a bool, a `u8` and an `option u32`, which a slot holds in its two words. Each event shows the first one. | `r+2`, `r+1`, `r+7`, `r+2`, `r-2`, `r-7`, `r-1`, `r-2` |

The checker accepts vec_words, failure, index, picked, loop, cells, rows, given and
field. Their runs give the same values and logs, as far as they stay below limit 5,
which vec_loop and vec_cells reach, so their values come from the rules. The
verdicts of given and field are the generator's own. The checker leaves the others
unsupported: it types no vec of a record with a text behind a loan, no recursive
sum in an arena that a handler names and no match on `xs[i]`. The evaluator runs
vec_wide, moves and guessed to the same values.

A broken runtime shows in them, as these changes did:

- `vec_drop` skips the elements: vec_owned and vec_failure stop with
  `fault: a live slot has no owner`.
- `drop_elements` or the write keeps the cells: vec_cells stops without its last
  events, since a machine has 1,024 cells.
- A write drops the new element and not the old one: vec_owned stops with
  `fault: drop of a slot that is not live`.
- `store_words` writes over a text that it does not end, or `drop_texts` leaves out one
  word: vec_rows stops with `fault: text space full`.
- `vec_index` and `vec_get` let the length itself pass: vec_index and
  vec_failure stop with `fault: index past the end of an array`.
