# Controls of the execution replay

Each of these changes made the replay fail when its cases were added.

- Letting a raise go on evaluating. The evaluator then traps on a
  failure case.
- Never dropping the failure after main. Case typed_failure then leaks
  its value and ends `invalid 3`.
- Keeping a record's initialized fields as views. Case record_failure
  then leaks the first handle.
- Before failures were delivered, every failure case stopped as an
  unsupported run without its earlier logs.
- Capturing a handle without the check. Case capture_resource then
  completes with the handle dropped by `spend`.
- Looking up captures before the clause's own bindings. Case
  capture_shadow then gives 5.
- Walking the body for every owner of the frame by its name, as before
  hidden owners were skipped. Case capture_hidden_owner then moves the
  handle that the arm's binder hides into the clause value, and
  `apply`'s frame drops it: `drops apply`.
- Not asking whether an input of the clause value spells an owner's
  name. Case capture_input_owner then moves the handle that the input
  hides into the clause value, and `give`'s frame drops it: `drops give`.
- Asking only whether an input spells it, as #1164 did, not whether
  every clause binds it. Case capture_input_owner then stops as
  `unsupported 5`.
- Before captures, the cases that use a capture stopped as
  `unsupported 1`, and capture_resource, whose clause is never called,
  completed with the handle dropped by `spend`.
- Keeping only the newest supplied argument. Case partial_chain then
  gives a partial application instead of 2.
- Ignoring the arguments left over after a call. Case over_order then
  gives a clause value instead of 5.
- Before partial application, every partial case but partial_failure
  stopped as `unsupported 2`.
- Charging each lookup a step per declaration of the unit, as before
  name buckets. Case lookup_cost then ends `limit 6`.
- Running a call in last position in a frame of its own, as before. Cases
  tail_loop, tail_mutual and tail_values then end `limit 7`.
- Taking over a frame that still owns a resource. Case tail_owner then
  ends `invalid 3`, since nobody drops the handle of hold.
- Keeping only the written type of the last call in last position. Cases
  letter_held and letter_named then stop as `unsupported 1`.
- Not counting a construction as a level. Case depth_records then ends with its
  limit later, at 339. With a limit of 31 levels and larger native frames it trapped.
- Building the chain of a record's fields from the last one back, in the
  checker or in the evaluator. Case record_wide then traps in either.
- Letting a capture share a future. Case capture_future then completes
  with `value 1`, as it did on the evaluator of #779, although the
  second call awaits the future again.
- Making a callee's value at every use. Case call_values then runs out
  of value records and ends `limit 5`, as on the evaluator before
  values were shared.
- Keeping 200,000 steps with shared values. Case call_budget then spends
  the native fuel, and the evaluator's filter exits 1 with no line.
- Taking no steps for the pairs that a walk of a whole value passes, in
  `bears_resource` or in `holds_future`. Case walk_budget then spends the native
  fuel.
- Stopping the placement of owned captures without ending the run, as
  #1160 did. Case capture_budget then leaves owners half moved, and
  the run ends `invalid 3` at the end of the program instead of `limit 6`.
- Not looking into the other inputs of a call that starts with a `mut`
  input. Case capture_kept_reader then runs to `value 0`, as before
  kept readers counted.
- Counting every capture of the resource, named in the body or not.
  Case capture_unnamed_reader then ends `invalid 6` too.
- Counting the label of a field as a use of the local that it spells. Case
  future_label then ends `invalid 6` at `h`, as before labels were told apart.
- Skipping every name that a label spells. Case future_label_use then runs on
  after `close h` and ends `invalid 5` in the awaited future.
- Taking a walk that the steps cut short for one that found no name. In case
  capture_text_budget the call then starts, and `limit 6` names its body.
- Not asking the caller's futures. Case future_kept_reader then runs to
  `value 3`, as before pending futures counted.
- Counting a future that has run. Case future_awaited_reader then ends
  `invalid 6` at `bump`, since `.await` shares a future without owned
  captures and leaves its places as they are.
- Asking only pending loans when a place moves. Case future_moved_reader
  then runs on and ends `invalid 5` where the awaited future reads the
  handle that `close` dropped.
- Treating a view like an owner when a clause value, a future or a
  partial application is made. Cases capture_view, future_view,
  cell_view and partial_view then end `unsupported 5`, as before views
  could be kept.
- Binding each supplied argument as an owner. Case partial_view then
  drops the handle in `keep` and again in `own`, and ends `invalid 2`.
- Reading a captured resource without checking that it lives. Case
  capture_dangling then completes with `value 5`.
- Using a view without checking that what it lends lives. Case
  partial_dangling then completes. Not looking inside an option, or a
  cell, for the dropped handle lets partial_option, or partial_cell,
  complete with `value 5`. The destruction replay's witnesses no longer
  reach such a read, since they stop at the move before it.
- Letting a consuming use take a captured view's handle rather than a
  loan of it. In case view_subject the match then drops the handle as it
  ends, own's frame drops it again, and the run ends `invalid 2`.
- Before loans were values, cases view_subject, loan_return,
  loan_subject and loan_cell stopped as `unsupported 3`, and
  loan_temporary completed with the handle dropped by `probe`: `same`
  had moved it out of its `ref` input.
- Stopping as before when a consuming use takes a view. Case
  loan_return then ends `unsupported 3`.
- Binding a loan argument without checking that what it lends lives.
  Case loan_temporary then completes with the handle dropped by `same`.
- Binding a lent temporary as an owner. Case loan_temporary then moves
  the handle out of `same`'s input again, and capture_temporary ends
  `unsupported 5`.
- Committing an arm whose subject is a loan. In case loan_subject the
  binder then owns the handle and drops it, own drops it again, and the
  run ends `invalid 2`.
- Not dropping a lent temporary when its call ends. Case
  capture_temporary then leaks the handle: `invalid 3`.
- Before the lending walk, cases capture_lend, lend_then_move,
  lend_escape, lend_cell, future_lend and lend_frames stopped as
  `unsupported 5`.
- Taking every argument of a declared function as a lending use. Case
  capture_resource then completes with the handle dropped by `spend`.
- Not checking the clause value's own inputs. In case lend_shadow the
  input `probe`, which is `use`, then consumes a view: `drops check
  value 1`, where the checker moved the handle into the clause.
  Without the checked move, lend_untyped still stops as `unsupported 5`.
- Ignoring a match binder lets the declared reader in lend_match keep the
  handle in check. Stopping at every binder leaves both lend_match and
  lend_match_read unsupported without the checker. The checked move in
  lend_match_part makes the component callback drop in use.
- Retaining a frame for every final group or sequence. Cases lend_nested
  and lend_prior_move then stop as `unsupported 5`. Forgetting earlier
  uses on descent loses the move to `use` in lend_prior_move.
- Walking fourteen expressions deep. Case lend_deep_sum then completes.
  At ten pending additions lend_sum_frames still fits the native stack.
- Walking with three native frames per expression, as a first draft
  did. Case lend_frames then traps natively at the depth limit, and the
  evaluator's filter exits 1 with no line.
- Before owned captures, cases capture_resource, capture_consume,
  capture_twice, capture_owner_escape, future_own, future_unawaited and
  capture_lend_consume stopped as `unsupported 5`.
- Moving the owner without an owned capture. Case capture_consume then
  lends the handle to `use`, nobody drops it, and the run ends
  `invalid 3`.
- Not moving what a running value owns into a value that its body makes.
  Case future_nested then ends `invalid 1`, and case capture_handed leaks:
  `invalid 3`.
- Not dropping what a clause value or a future owns. Cases
  capture_resource and future_unawaited then leak: `invalid 3`.
- Giving the owned handle out without leaving the capture empty. Case
  capture_twice then drops it twice: `invalid 2`.
- Before several owners could move into one clause value, case
  capture_two_owners stopped as `unsupported 5`.
- Before owned captures followed the body's first uses, case
  capture_reversed_owners stopped as `unsupported 5`: releasing them
  newest binding first would have destroyed the buffer before the file,
  though 28-computation releases the file, used last, first.
- Not taking `.await` of a captured future as a consuming use. Cases
  capture_future and future_once then stop as `unsupported 5`, as before
  futures could be owned captures.
- Before owning partial applications, cases partial_resource,
  partial_temporary, partial_owned_twice and partial_unapplied stopped
  as `unsupported 5`.
- Not dropping what a partial application owns. Case partial_unapplied
  then leaks the handle: `invalid 3`.
- Binding an owned supplied argument without leaving it empty. Case
  partial_owned_twice then drops the handle twice: `invalid 2`.
- Before the evaluator read what a letter stands for, cases letter_lend,
  letter_apart, letter_partial, letter_dangling, letter_clause, letter_held,
  letter_call and letter_empty ended `invalid 1`, since the call took the
  handle. letter_untold and letter_shadow completed, but dropped it in the
  wrong frame.
- Taking all letters for one, or any input of a function type for the letter.
  Case letter_apart then drops both handles in own's frame.
- Searching the first argument only, or the first input of a function type
  only. Case letter_partial then ends `invalid 1`.
- Forgetting which inputs of a partial application lend, or reading them in
  the other order. Case letter_partial then ends `invalid 1` too.
- Charging no step for an argument that the search reads. Case letter_inputs
  then runs out of B0's fuel, and the evaluator's filter exits 1 with no line.
  So does letter_types without a step for each input of a function type.
- Reading only declared functions in the walk. Case letter_clause then ends
  `unsupported 5`. Reading no loan that is given for the letter ends it
  `invalid 1`, and letter_lend too.
- Reading no loan of a temporary, none in a capture, or a function with some
  arguments as one without them. Case letter_held then ends `invalid 1`.
- Reading an owner beside the handle as a loan. Case letter_made then drops a
  handle in own's frame. It ends `unsupported 5` when a constructor counts as
  a function that the walk does not know.
- Not asking whether a pattern of the body binds the function's name. In
  letter_local the frame of own then drops the handle that `close` takes.
  Without the checked move the walk alone follows at most 32 aliases.
  Then letter_chain completes but letter_past and letter_computed stop
  as `unsupported 5`. With it all three drop once in close.
- Before the checker marked a name that a letter lends for reading, cases
  letter_untold, letter_call, letter_empty, letter_shadow and letter_given stopped
  as `unsupported 5`.
- Taking the handle where the walk cannot tell. Cases letter_untold,
  letter_call and letter_empty then complete with it dropped in the wrong
  frame, or end `invalid 1`.
- Reading only letters as type parameters. Case letter_named then ends `invalid 1`,
  or `unsupported 5` when braces count as arguments of the call.
- Discarding every local function stops letter_hidden with `unsupported 2`.
  Requiring a declaration also stops letter_closing and letter_changed
  even though neither closure owns a resource.
- Caching the first callback's tag across calls admits letter_owning
  despite its captured owner. Treating every remaining input like the first
  accepts letter_distinct
  without knowing how to pass the second type parameter.
- Before overload sets ran, every set case stopped as `unsupported 2`,
  set_failure before its argument failed, and so did set_constructor,
  since no input took an option.
- Running the first candidate of a set. Case set_order then logs
  `meters` and gives 1, and the inference replay's dispatch gives
  `value 1`.
- Reading an alias in a candidate's input as a type the evaluator does
  not read. Case set_alias then stops at its seconds call as
  `unsupported 2`.
- Telling a u8 input from a u32 one by the value's kind. Case set_widths
  then guesses the u32 candidate and gives 2, where the checker chose
  the u8 one.
- Before the checker told the clause of each use, set_modes and set_slice stopped as
  `unsupported 2` and capture_set_modes as `unsupported 5`.
- Before groups ran, every group case stopped as `unsupported 2`, since
  two clauses of one head both take the argument.
- Running a group's first clause without its guard. Case group_hit then
  records no entry.
- Naming the argument after the first clause's binder alone. In case
  group_fallback the second clause's `y` then names nothing, and the run
  stops as unsupported.
- Running a guard without a level of its own. Case group_frames then completes.
  With larger native frames it trapped.
- Counting a clause as its group's only when its head reads as one, as
  a first draft did. Case group_implicit then does not complete, nor
  does the guard replay's poly, whose apply starts with an implicit
  input.
- Before the lending walk read sets, case capture_set stopped as
  `unsupported 5`.
- Before a call of several clauses gave a width, cases add_set_result
  and add_group_result stopped as `unsupported 1`.
- Taking the first clause's width without the others'. Case
  add_set_mixed then completes with `value 0`, where the checker's u32
  addition gives 256.
- Reading a result annotation without passing its effects. Case
  add_set_result then stops as `unsupported 1`.
- Before a local's call gave a width, cases add_local_call,
  add_local_wide, add_local_curried and add_local_effects stopped as
  `unsupported 1`.
- Reading an arrow's domain instead of its result. Case add_local_wide
  then gives 0, not 256.
- Reading one arrow whatever the arguments. Case add_local_curried then
  stops as `unsupported 1`.
- Reading an arrow's result without passing its effects. Case
  add_local_effects then stops as `unsupported 1`.
- Before numbers carried their width, cases set_widths and group_widths
  stopped as `unsupported 2`, and add_set_mixed, add_local_untyped,
  add_match and add_sequence as `unsupported 1`.
- Not recording the width that `u8 n` or `u32 n` gives, or reading only
  the widths written in the source. Case add_set_mixed then stops as
  `unsupported 1`.
- Selecting a number's candidate by its class alone. Case set_widths
  then stops as `unsupported 2`.
- Making a sum that carries no width. Case add_local_untyped then stops
  as `unsupported 1` at its outer addition.
- Before a call's value took the width of the result type that the clause
  it ran writes, cases result_arm, result_overload, result_awaited and
  add_relayed stopped as `unsupported 1`, and set_result as
  `unsupported 2`.
- Reading the result type of the callee's first clause, not of the one
  that ran. Case result_overload then gives 0, an octet.
- Making a new record for each such value instead of writing the width
  into it. Case call_values then ends with `limit 5`.
- Before an input's written scalar gave its argument a width, cases
  input_relay, input_wide and input_partial stopped as `unsupported 1`,
  and set_relayed as `unsupported 2`.
- Before a sequence bound locals, every `bound_` case stopped as
  `unsupported 1`.
- Never dropping a sequence's locals at its end. Case bound_scope then
  gives 10, and binding_unwound of the destruction suite destroys
  `reason` first.
- Keeping `let _ := e;` as a binding. Case bound_cancelled then ends
  `invalid 6`, and binding_discarded destroys `second` first.
- Sharing a future between places as before. Case bound_cancelled then
  ends `invalid 6`.
- Naming each explicit field as soon as it ran, as before. Cases
  bound_fields and input_fields then give 7.
- Letting lookups pass locals without a step. Case bound_budget then
  spends the native fuel and prints nothing.
- Asking only whether a clause value spells the name. Case bound_beside
  then ends `invalid 6`.
- Hiding the handle in the local's own initializer. Case bound_reader
  then misses the conflict and returns 1.
- Ending the walk outside the scope that binds the local too. Case
  bound_after then returns 5 instead of reporting the conflict.
- Letting the lending walk go on behind a local of the owner's name. Case
  bound_hiding then moves the outer handle and ends `invalid 1`.
- Checking a loan where it is bound. Case bound_unread then ends
  `invalid 5`.
- Falling back to the heap when an arena is full. Case box_full then logs
  `after`.
- Ending an arena without asking for the boxes that it still holds. Cases
  box_escape and box_escape_cell then complete.
- Never marking an arena as ended. Case box_outlived_tree then gives 1.
- Letting one place no longer own the arena made for its value. Case
  box_local_escape then completes for a local, box_match_escape for a match,
  box_clause_escape for a constructor clause, box_scope_escape for a scope,
  and box_arm_escape and box_result_escape for an input.
- Finding no request behind a letter. Cases box_letter_escape and
  box_letter_store are then accepted.
- Counting only a local's name as a callee that captured a cell. Case
  box_chosen_store is then accepted.
- Ending the arenas of a value that moves. RUN.STORE.047 then ends
  `invalid 5`.
- Not looking for a node of an ended arena in a box, or in main's failure.
  Case box_held_node then gives `box (leaf 1)`, and box_failed_node ends
  `failed leaf 1`.
- Counting no level through a cell, or for a partial application. Cases
  box_levels and partial_levels then complete.
- Consuming the place that the body of an `alloc` scope names, as `attempt`
  does. RUN.STORE.041 and 044 then end `invalid 1`, and 042 and 043
  `invalid 3`.
- Passing `attempt` as such a scope. RUN.STORE.045 then ends `invalid 3`.
- Skipping boxes when applying a written result type. Case box_float
  then stops with `unsupported 1`. Skipping the final check for unrounded
  numbers instead lets box_nested_format print `box other`.
- Ignoring the other input of a repeated type variable. Cases box_unsized
  and stage_unrounded then stop with `unsupported 1`. Taking the format of
  an unrelated input rounds 16777217 down in box_unrelated and the exact
  1/10 to double precision in stage_unrelated.
- Not restoring the surrounding provider after an `alloc` scope.
  RUN.STORE.006, 007 and 011 then fail with `oom`.
- Before options printed, cases option_wide, option_nested and
  option_none reported `value other`.
- Printing a payload without its parentheses. Case option_nested then
  reports `value some some 255`.
- Giving the values at build time 39,000 steps instead of 20,000. Case
  stage_budget then completes.
- Reading a place by value without a copy. RUN.PTR.002 then gives
  `(7, (7, 1))`.
- Ending no origin on a conflicting access. Cases ptr_stale_shared,
  ptr_owner_read, ptr_callee_write and ptr_kept_loan then complete.
- Deriving a loan from the value alone loses its path. Case ptr_element_changed
  then stops as `unsupported 3` before the conflicting pointer read.
- Not asking whether the storage lives. Cases ptr_ended_input, ptr_new_input,
  ptr_ended_write and ptr_left_temporary then complete.
- Giving the pointer at the start of the place for every address. Cases ptr_past_read
  and ptr_past_write then complete. Without the size of a half, ptr_half_end
  stops at the address with `unsupported 2` before it can report `invalid 10`.
- Not asking whether the running task or cleanup holds the place. Cases
  ptr_child_captured and ptr_child_cleanup then complete.
- Not recording conflicting outer accesses per local join/race slot across flat
  and nested groups. Cases ptr_child_writes, ptr_child_read_write and
  ptr_child_nested then complete.
- Asking only for writes of siblings that come before a write. Case
  ptr_child_third_reads then completes.
- Asking the innermost join alone. Case ptr_child_outer_first then completes.
- Not marking the entry of a child that read a place once it writes there. Case
  ptr_child_upgraded then completes.
- Clearing the accesses of a join before each of its rounds. Case
  ptr_child_across_turn then completes.
- Dropping what a cancelled child holds as part of its parent. Case ptr_child_cleanup
  then completes.
- Dropping the result of a child that is done as part of its parent. Cases ptr_child_held
  and ptr_child_beside then complete.
- Marking the origins of each place that a pause takes away, also of one that moved.
  Case ptr_child_moved then stops as `unsupported 5`.
- Not marking the origins of a place that a pause takes away. Cases ptr_child_paused
  and ptr_child_narrowed then end `invalid 8`, and the second one alone if only the
  origin itself is asked and none above it.
- Keeping that mark once the bindings are back. Case ptr_child_cancelled then stops as
  `unsupported 5`.
- Not giving a paused binding its permission back. MEM.SHARE.606 then stops as
  `unsupported 3`.
- Leaving the bindings of a child behind as the limit of its parent. MEM.SHARE.608 and
  611 then stop as `unsupported 5`.
